import { platform } from '../shared/valley'
import { EYE_HEIGHT } from '../shared/camera'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, ErrorCode, type Room } from '@colyseus/sdk'
import { HZ, MATCH, RUN, distance, type GameEvent, type Input, type Snapshot } from '../shared/game'
import { WALKWAY } from '../shared/level'

// Run against a normal server. Both clients see only messages sent over the wire.
const endpoint = process.argv[2] ?? 'http://127.0.0.1:3014'
const connections: Room[] = []

function observe(room: Room) {
  connections.push(room)
  room.reconnection.enabled = false
  const frames = new Map<number, Snapshot>()
  const events: GameEvent[] = []
  room.onMessage<Snapshot>('snapshot', (frame) => frames.set(frame.tick, frame))
  room.onMessage<GameEvent>('event', (event) => events.push(event))
  return { room, frames, events }
}

async function until(label: string, matches: () => boolean, timeout = 5000) {
  const end = Date.now() + timeout
  while (!matches()) {
    if (Date.now() >= end) throw new Error('Zeitüberschreitung bei ' + label)
    await sleep(12)
  }
  console.log('✓', label)
}

async function checkSolo() {
  const a = observe(await new Client(endpoint).create('kai', { solo: true, classic: true }))
  a.room.send('ready')
  await until('Solostart ohne zweiten Spieler', () =>
    Array.from(a.frames.values()).some(
      (s) =>
        s.solo &&
        s.phase === 'playing' &&
        s.players.length === 1 &&
        s.enemies.length > 0 &&
        s.left > MATCH - HZ,
    ),
  )
  await assert.rejects(new Client(endpoint).joinById(a.room.roomId).then(observe), {
    code: ErrorCode.MATCHMAKE_INVALID_ROOM_ID,
  })
  await a.room.leave()
}

async function checkSquad() {
  const host = observe(await new Client(endpoint).create('kai', {}))
  const id = host.room.roomId
  const peers = [host]
  for (let i = 1; i < 4; i++) peers.push(observe(await new Client(endpoint).joinById(id)))
  const latest = () => Array.from(host.frames.values()).at(-1)!
  const locked = async () =>
    assert.rejects(new Client(endpoint).joinById(id).then(observe), {
      code: ErrorCode.MATCHMAKE_INVALID_ROOM_ID,
    })
  await until('Vier Plätze in der Koop-Lobby', () => latest()?.players.length === 4)
  await locked()
  for (const peer of peers.slice(0, 3)) peer.room.send('ready')
  await until(
    'Drei bereit, die Lobby wartet auf die vierte Person',
    () => latest().phase === 'lobby' && latest().players.filter((p) => p.ready).length === 3,
  )
  peers[3].room.send('ready')
  await until('Alle vier starten im Busdepot', () =>
    peers.every((p) => Array.from(p.frames.values()).some((s) => s.phase === 'playing' && s.run?.wave === 1)),
  )
  for (const [i, p] of peers.entries())
    p.room.send('input', {
      seq: 1,
      round: latest().round,
      forward: 0,
      right: 0,
      yaw: Math.PI / 2 + i * 0.05,
      pitch: 0,
      sprint: false,
      jump: false,
      dash: false,
      power: 'push',
      melee: false,
    } satisfies Input)
  await until('Vier getrennte Eingaben und vier bestätigte Stöße auf allen Clients', () =>
    peers.every(
      (p) =>
        new Set(
          p.events
            .filter((e) => e.type === 'cast' && e.power === 'push')
            .map((e) => ('player' in e ? e.player : '')),
        ).size === 4,
    ),
  )
  const frame = latest()
  await until('Identischer Spielzustand bei vier Clients', () => peers.every((p) => p.frames.has(frame.tick)))
  for (const peer of peers) assert.deepEqual(peer.frames.get(frame.tick), frame)
  assert(frame.players.every((p, i) => p.seat === i && p.ack === 1 && p.id === peers[i].room.sessionId))
  await peers[1].room.leave()
  await until(
    'Nach Ausstieg zu dritt in derselben Welle',
    () =>
      latest().phase === 'playing' &&
      latest().players.length === 3 &&
      latest().run?.started === frame.run?.started,
  )
  await locked()
  await peers[2].room.leave()
  await until(
    'Weiter zu zweit mit den ursprünglichen Plätzen',
    () =>
      latest().phase === 'playing' &&
      latest()
        .players.map((p) => p.seat)
        .join() === '0,3',
  )
  await peers[3].room.leave()
  await until(
    'Letzter Spieler zurück in offener Lobby',
    () => latest().phase === 'lobby' && latest().players.length === 1,
  )
  const guest = observe(await new Client(endpoint).joinById(id))
  await until('Erneute Einladung über denselben Code', () => latest().players.length === 2)
  await Promise.all([guest.room.leave(), host.room.leave()])
}

async function checkDuo() {
  const a = observe(await new Client(endpoint).create('kai', { classic: true }))
  const id = a.room.roomId
  await assert.rejects(new Client(endpoint).join('kai').then(observe), {
    code: ErrorCode.MATCHMAKE_INVALID_CRITERIA,
  })
  let b = observe(await new Client(endpoint).joinById(id))
  assert.notEqual(a.room.sessionId, b.room.sessionId)

  // Compare matching simulation ticks, independent of delivery time on each socket.
  const owner = a.room.sessionId
  const me = (s: Snapshot) => s.players.find((p) => p.id === owner)!
  let tick = -1
  async function both(label: string, match: (s: Snapshot) => boolean, timeout?: number) {
    let frame: Snapshot | undefined
    await until(
      label,
      () => {
        for (const [t, s] of a.frames) {
          if (t <= tick || !b.frames.has(t) || !match(s)) continue
          assert.deepEqual(b.frames.get(t), s, label)
          frame = s
          tick = t
          return true
        }
        return false
      },
      timeout,
    )
    return frame!
  }

  a.room.send('ready')
  await both(
    'Zwei Spieler in der privaten Lobby',
    (s) => s.phase === 'lobby' && s.players.length === 2 && me(s).ready,
  )
  b.room.send('ready')
  const start = await both('Gemeinsamer Start', (s) => s.phase === 'playing' && s.enemies.length > 0)

  await assert.rejects(new Client(endpoint).joinById(id).then(observe), {
    code: ErrorCode.MATCHMAKE_INVALID_ROOM_ID,
  })
  function control(peer: typeof a, state: Snapshot = start) {
    let seq = 0
    const player = state.players.find((p) => p.id === peer.room.sessionId)!
    return (changes: Partial<Input>) =>
      peer.room.send('input', {
        seq: ++seq,
        round: state.round,
        forward: 0,
        right: 0,
        yaw: player.yaw,
        pitch: player.pitch,
        sprint: false,
        dash: false,
        jump: false,
        melee: false,
        power: null,
        ...changes,
      } satisfies Input)
  }
  const input = control(a),
    partner = control(b)
  for (let i = 0; i < 7; i++) {
    input({ forward: 1, sprint: true })
    await sleep(1000 / HZ)
  }
  const moved = await both('Sprint', (s) => me(s).ack >= 5 && -me(s).vx > RUN)
  assert.ok(distance(me(moved), me(start)) > 0.6)
  input({ power: 'pull' })
  await both(
    'Energieverbrauch während der Vorbereitung',
    (s) => me(s).cooldowns.pull > 0 && me(s).energy < 100,
  )
  await both(
    'Pull bewegt die Gruppe',
    (s) =>
      s.enemies.filter((e) =>
        start.enemies.some((from) => e.id === from.id && distance(e, me(s)) + 2 < distance(from, me(s))),
      ).length >= 2,
  )
  await sleep(350)
  input({ power: 'push' })
  await both(
    'Push schleudert Gegner hoch',
    (s) => me(s).cooldowns.push > 0 && s.enemies.some((e) => e.height > 0.4),
  )
  const ally = start.players.find((p) => p.id === b.room.sessionId)!
  partner({ power: 'core', yaw: Math.atan2(-8, me(moved).z - ally.z) })
  await both(
    'Identische Gruppe im Sog des Partners',
    (s) => s.cores[0]?.owner === b.room.sessionId && s.enemies.filter((e) => e.pulled).length >= 2,
  )
  input({ power: 'cut' })
  await both('Bestätigter Tod auf beiden Seiten', (s) => me(s).cooldowns.cut > 0 && s.kills > 0)
  input({ dash: true, forward: 1 })
  await both('Dash mit Ortswechsel', (s) => me(s).dashCooldown > 0 && distance(me(s), me(moved)) > 2)
  await both('Gemeinsamer Scheitelpunkt auf 14 m', (s) => s.cores.some((c) => c.y === 14 && c.vy === 0))
  await both('Gemeinsamer Kollaps', (s) => s.cores.length === 0)
  await both('Niederlage', (s) => s.phase === 'lost' && s.players.every((p) => p.hp === 0), 45000)
  assert.deepEqual(a.events, b.events)
  for (const power of ['pull', 'push', 'core', 'cut']) {
    const windup = a.events.findIndex((e) => e.type === 'windup' && e.power === power)
    assert.ok(windup >= 0 && a.events.findIndex((e) => e.type === 'cast' && e.power === power) > windup)
  }
  assert.ok(a.events.some((e) => e.type === 'collapse'))
  const cuts = (peer: typeof a) => peer.events.filter((e) => e.type === 'hit' && e.source === 'cut')
  assert.ok(cuts(a).length >= 2)
  assert.deepEqual(cuts(a), cuts(b))
  assert.ok(
    cuts(a).every((e) => e.type === 'hit' && e.blade?.step === 'cut' && e.blade.reaction === 'diagonal'),
  )
  assert.ok(a.events.some((e) => e.type === 'hit' && e.kill))
  console.log('✓ Beide sehen dieselben Kräfte, Treffer und Todesfälle')

  a.room.send('ready')
  await both('Einzelne Stimme startet keine Revanche', (s) => s.phase === 'lost' && me(s).ready)
  b.room.send('ready')
  const fresh = await both('Gemeinsamer Neustart', (s) => s.phase === 'playing' && s.round > start.round)
  assert.ok(
    fresh.players.every(
      (p) => p.hp === 100 && p.energy === 100 && Object.values(p.cooldowns).every((cd) => cd === 0),
    ),
  )
  assert.equal(fresh.kills, 0)
  assert.equal(fresh.cores.length, 0)
  assert.ok(fresh.players.every((p) => p.combo === 0 && p.grounded && p.vy === 0))

  // Move left from the plaza, clear the ledge, then run back down towards the group.
  const run = control(a, fresh)
  for (let i = 0; i < 16; i++) {
    // Release strafe early: the extra airtime otherwise carries us past the far edge.
    run({ right: i < 8 ? -1 : 0, sprint: true, jump: i === 3 || i === 13 })
    // Keep a small input buffer across OS timer jitter during takeoff.
    await sleep(1000 / HZ - 4)
  }
  await both('Absprung', (s) => !me(s).grounded && me(s).vy > 0 && me(s).y > 0)
  await both('Doppelsprung auf beiden Clients', (s) => !!me(s).boostTicks && me(s).vy > 0)
  await both('Sinkflug', (s) => me(s).vy < 0 && me(s).y > WALKWAY.height)
  await both('Landung auf dem Laufweg', (s) => me(s).grounded && Math.abs(me(s).y - WALKWAY.height) < 0.001)
  for (let i = 0; i < 16; i++) {
    run({ right: 1, sprint: true })
    await sleep(1000 / HZ)
  }
  await both('Zurück auf dem Terminal', (s) => me(s).grounded && me(s).y === 0)
  run({ power: 'pull' })
  await both(
    'Gruppe in Nahkampfreichweite',
    (s) => me(s).cooldowns.pull > 0 && s.enemies.filter((e) => distance(e, me(s)) < 3).length >= 2,
  )
  for (const step of [1, 2, 3, 4, 5, 6]) {
    await sleep(150)
    run({ melee: true })
    await both('Katana-Stufe ' + step, (s) => me(s).combo === step)
  }
  await until('Sechster Schnitt für beide', () =>
    [a, b].every((peer) => peer.events.some((e) => e.type === 'slash' && e.step === 6)),
  )
  run({ dash: true, right: 1 })
  await both('Seitlicher Dash nach der Kombo', (s) => me(s).dashCooldown > 0 && me(s).vz > RUN)
  const sword = (peer: typeof a) =>
    peer.events.filter(
      (e) => e.type === 'swing' || e.type === 'slash' || (e.type === 'hit' && e.source === 'katana'),
    )
  const events = sword(a)
  assert.deepEqual(sword(b), events)
  const phases: string[] = []
  const hits: Set<number>[] = []
  for (const event of events) {
    if (event.type === 'swing' || event.type === 'slash') phases.push(event.type + event.step)
    if (event.type === 'slash') hits.push(new Set())
    if (event.type === 'hit') {
      const targets = hits.at(-1)
      assert.equal(event.player, owner)
      assert.equal(event.blade?.step, hits.length)
      assert.equal(event.blade?.reaction, event.kill ? 'diagonal' : hits.length === 1 ? 'light' : 'heavy')
      assert.equal(phases.at(-1), 'slash' + hits.length)
      assert.ok(targets && event.damage > 0 && !targets.has(event.enemy))
      targets.add(event.enemy)
    }
  }
  assert.deepEqual(
    phases,
    [1, 2, 3, 4, 5, 6].flatMap((n) => ['swing' + n, 'slash' + n]),
  )
  assert.ok(hits.slice(0, 3).every((targets) => targets.size > 0) && hits.some((targets) => targets.size > 1))
  console.log('✓ Sechs synchronisierte Schnitte, mehrere Ziele und kein Doppeltreffer pro Schwung')

  await b.room.leave(false)
  await until('Verbindungsabbruch und Rückkehr in die Lobby', () =>
    Array.from(a.frames.values()).some(
      (s) => s.tick > tick && s.phase === 'lobby' && s.disconnected && s.players.length === 1 && !me(s).ready,
    ),
  )
  b = observe(await new Client(endpoint).joinById(id))
  await both(
    'Erneuter Beitritt mit demselben Code',
    (s) => s.phase === 'lobby' && s.players.length === 2 && s.players.every((p) => !p.ready),
  )
}

async function checkGuns() {
  const a = observe(await new Client(endpoint).create('kai', { classic: true }))
  const b = observe(await new Client(endpoint).joinById(a.room.roomId))
  a.room.send('ready')
  b.room.send('ready')
  const pair = [a, b]
  await until('Koop mit Testausrüstung', () =>
    pair.every((peer) => Array.from(peer.frames.values()).some((s) => s.phase === 'playing')),
  )
  const click: Input = {
    seq: 1,
    round: 1,
    yaw: -Math.PI / 2 - 0.041,
    pitch: 0.11,
    forward: 0,
    right: 0,
    jump: false,
    sprint: false,
    dash: false,
    power: null,
    equip: 'pistol',
    melee: true,
  }
  for (let i = 0; i < 3; i++) a.room.send('input', click)
  await until('Beide Clients sehen den gleichen Treffer', () =>
    pair.every((peer) => peer.events.some((e) => e.type === 'hit' && e.source === 'pistol')),
  )
  b.room.send('input', { ...click, equip: 'shotgun', yaw: -Math.PI / 2 - 0.08 })
  await until('Munition beider Spieler synchron', () =>
    pair.every((peer) =>
      Array.from(peer.frames.values()).some((s) =>
        s.players.every((p) =>
          p.id === a.room.sessionId ? p.ammo.pistol.loaded === 11 : p.ammo.shotgun.loaded === 4,
        ),
      ),
    ),
  )
  const combat = (peer: typeof a) => peer.events.filter((e) => e.type === 'shot' || e.type === 'hit')
  assert.deepEqual(combat(a), combat(b))
  assert.equal(combat(a).filter((e) => e.type === 'shot').length, 2)
  assert.ok(combat(a).some((e) => e.type === 'hit' && e.source === 'shotgun'))
  await until('Pistole bereit zum Wechsel', () =>
    Array.from(a.frames.values()).some((s) =>
      s.players.some((p) => p.id === a.room.sessionId && p.ack === 1 && !p.delay),
    ),
  )
  for (let seq = 2; seq <= 11; seq++) {
    a.room.send('input', { ...click, seq, equip: 'rifle', melee: seq === 2, held: seq < 11 })
    await sleep(1000 / HZ)
  }
  await until('Beide Clients sehen dieselbe Gewehrserie und 27 Schuss', () =>
    pair.every((peer) =>
      Array.from(peer.frames.values()).some((s) =>
        s.players.some((p) => p.id === a.room.sessionId && p.ack === 11 && p.ammo.rifle.loaded === 27),
      ),
    ),
  )
  assert.deepEqual(combat(a), combat(b))
  assert.equal(combat(a).filter((e) => e.type === 'shot' && e.gun === 'rifle').length, 3)
  await Promise.all(pair.map((peer) => peer.room.leave()))
}

async function checkAirCut() {
  const a = observe(await new Client(endpoint).create('kai', { classic: true }))
  const b = observe(await new Client(endpoint).joinById(a.room.roomId))
  const pair = [a, b]
  for (const peer of pair) peer.room.send('ready')
  await until('Koop-Start für den Luftschnitt', () =>
    pair.every((peer) => Array.from(peer.frames.values()).some((s) => s.phase === 'playing')),
  )
  const input: Input = {
    seq: 1,
    round: 1,
    yaw: -Math.PI / 2,
    pitch: 0.23,
    forward: 0,
    right: 0,
    jump: false,
    sprint: false,
    dash: false,
    melee: false,
    power: 'core',
  }
  a.room.send('input', input)
  await until('Schwarzes Loch erreicht den oberen Bereich', () =>
    Array.from(b.frames.values()).some((s) => s.cores.some((c) => c.life <= 21)),
  )
  const state = Array.from(b.frames.values()).at(-1)!
  const partner = state.players.find((p) => p.id === b.room.sessionId)!
  const core = state.cores[0]
  b.room.send('input', {
    ...input,
    power: 'cut',
    yaw: Math.atan2(core.x - partner.x, core.z - partner.z),
    pitch: -Math.atan2(14 - EYE_HEIGHT, distance(partner, core)),
  })
  const cuts = (peer: typeof a) =>
    peer.events.filter(
      (e) => (e.type === 'cast' && e.power === 'cut') || (e.type === 'hit' && e.source === 'cut'),
    )
  await until('Beide Clients sehen den Luftschnitt des Partners', () =>
    pair.every((peer) => peer.events.some((e) => e.type === 'collapse')),
  )
  assert.deepEqual(cuts(a), cuts(b))
  assert.ok(cuts(a).some((e) => e.type === 'cast' && e.airCut?.coreDistance))
  assert.ok(
    cuts(a).filter((e) => e.type === 'hit' && e.y > 8 && e.kill && e.player === b.room.sessionId).length >= 3,
  )
  await Promise.all(pair.map((peer) => peer.room.leave()))
}

async function checkJudge() {
  const a = observe(await new Client(endpoint).create('kai', { boss: true }))
  const b = observe(await new Client(endpoint).joinById(a.room.roomId))
  for (const peer of [a, b]) peer.room.send('ready')
  const cues = (peer: typeof a) => peer.events.filter((e) => e.type === 'attack' && e.cue)
  await until(
    'Eisenrichter greift in beiden Ansichten an',
    () => [a, b].every((p) => cues(p).some((e) => e.type === 'attack' && e.cue === 'stampede')),
    13000,
  )
  assert.deepEqual(cues(a), cues(b))
  const state = Array.from(a.frames.values()).find(
    (s) => s.enemies.some((e) => e.verdict === 'sweep' && e.attacking) && b.frames.has(s.tick),
  )!
  assert.deepEqual(state.enemies, b.frames.get(state.tick)!.enemies)
  assert.equal(state.enemies[0].hp, 1100)
  await Promise.all([a, b].map((peer) => peer.room.leave()))
}
async function checkAcid() {
  const a = observe(await new Client(endpoint).create('kai', { classic: true }))
  const b = observe(await new Client(endpoint).joinById(a.room.roomId))
  for (const peer of [a, b]) peer.room.send('ready')
  await until('Identischer Saeureflug und Einschlag', () =>
    [a, b].every((p) => p.events.some((e) => e.type === 'attack' && e.cue === 'sizzle')),
  )
  const s = Array.from(a.frames.values()).find((f) => f.acid?.length && b.frames.has(f.tick))!
  assert.deepEqual(s.acid, b.frames.get(s.tick)!.acid)
  assert.deepEqual(
    a.events.filter((e) => e.type === 'attack' && e.cue),
    b.events.filter((e) => e.type === 'attack' && e.cue),
  )
  await Promise.all([a, b].map((peer) => peer.room.leave()))
}
async function checkHorde() {
  const a = observe(await new Client(endpoint).create('kai', { horde: true }))
  const b = observe(await new Client(endpoint).joinById(a.room.roomId))
  for (const peer of [a, b]) peer.room.send('ready')
  await until('Zehn Gegner und Angriffstakt auf beiden Clients', () =>
    Array.from(a.frames.values()).some(
      (s) =>
        s.enemies.length === 10 &&
        s.enemies.some((e) => e.attackTicks && e.attackStart) &&
        b.frames.has(s.tick),
    ),
  )
  const frame = Array.from(a.frames.values()).find(
    (s) =>
      s.enemies.length === 10 &&
      s.enemies.some((e) => e.attackTicks && e.attackStart) &&
      b.frames.has(s.tick),
  )!
  assert.deepEqual(frame.enemies, b.frames.get(frame.tick)!.enemies)
  assert.equal(frame.enemies.filter((e) => e.kind === 'heavy').length, 2)
  assert.ok(frame.enemies.every((e) => e.travel! > 0))
  const input: Input = {
    seq: 1,
    round: 1,
    yaw: -Math.PI / 2,
    pitch: 0.23,
    forward: 0,
    right: 0,
    jump: false,
    sprint: false,
    dash: false,
    melee: false,
    power: 'pull',
  }
  for (const power of ['pull', 'push'] as const) {
    a.room.send('input', { ...input, power, seq: power === 'pull' ? 1 : 2 })
    const hits = (peer: typeof a) => peer.events.filter((e) => e.type === 'hit' && e.source === power)
    await until(power + ' gegen die Testgruppe', () => [a, b].every((peer) => hits(peer).length === 10))
    assert.deepEqual(hits(a), hits(b))
    await sleep(350)
  }
  await Promise.all([a, b].map((peer) => peer.room.leave()))
}
async function checkSurvivalDuo() {
  const a = observe(await new Client(endpoint).create('kai', {}))
  const b = observe(await new Client(endpoint).joinById(a.room.roomId))
  const peers = [a, b]
  const latest = () => Array.from(a.frames.values()).at(-1)!
  for (const peer of peers) peer.room.send('ready')
  await until(
    'Gemeinsamer Start in Welle 1',
    () => latest()?.run?.wave === 1 && latest().enemies.length === 9,
  )
  const sequences = [0, 0]
  function send(index: number, fields: Partial<Input>) {
    const input: Input = {
      seq: ++sequences[index],
      round: 1,
      yaw: Math.PI / 2,
      pitch: 0.16,
      forward: 0,
      right: 0,
      jump: false,
      sprint: false,
      dash: false,
      melee: false,
      power: null,
      ...fields,
    }
    const bonus = latest().players[index].progress?.draft
    if (bonus?.rune && !input.progress)
      input.progress = {
        kind: 'pick',
        level: bonus.level,
        card: bonus.choices.find((c) => c !== 'pull') ?? bonus.choices[0],
      }
    peers[index].room.send('input', input)
  }
  for (const i of [0, 1]) {
    assert.deepEqual(latest().players[i].progress?.slots, [null, null, null])
    for (const power of ['core', 'cut', 'pull'] as const) send(i, { power })
  }
  await until('Gesperrte Kräfte verworfen', () => latest().players.every((p) => p.ack >= 3))
  assert.ok(
    latest().players.every((p) => p.energy === 100 && Object.values(p.cooldowns).every((n) => n === 0)),
  )
  assert.equal(latest().cores.length, 0)
  // Both players contribute to the first wave using live snapshots only.
  const stop = Date.now() + 45000
  while (!latest().run!.nextWave && Date.now() < stop) {
    const s = latest()
    for (const [i, p] of s.players.entries()) {
      const targets = s.enemies.filter((e) => !e.rise).sort((x, y) => distance(p, x) - distance(p, y))
      const e = targets[i] ?? targets[0]
      if (!e) continue
      send(i, {
        equip: 'pistol',
        yaw: Math.atan2(e.x - p.x, e.z - p.z),
        pitch: Math.atan2(EYE_HEIGHT - e.y - e.height - 1.84, distance(p, e)),
        melee: true,
      })
    }
    await sleep(54)
  }
  assert.ok(latest().run!.nextWave)
  const clear = latest()
  await until('Beide Clients sehen dieselben Abschüsse und individuellen Guthaben', () =>
    b.frames.has(clear.tick),
  )
  assert.deepEqual(clear, b.frames.get(clear.tick))
  assert.equal(clear.kills, 30)
  assert.ok(clear.players.every((p) => p.wallet!.marks > 400))
  const payer = clear.players[0].wallet!.marks >= clear.players[1].wallet!.marks ? 0 : 1
  assert.ok(clear.players[payer].wallet!.marks >= 950)
  // Powers are bought at shrines. Only an actual rune pickup can offer a draft.
  assert.equal(clear.players.reduce((n, p) => n + (p.rageKills ?? 0), 0), clear.kills)
  for (const [i, p] of clear.players.entries()) {
    const draft = p.progress!.draft
    if (draft) assert.ok(draft.rune)
    send(i, { activateRage: true })
  }
  const requested = [...sequences]
  await until('Runen gewählt, keine Gratis-Karten oder vorzeitige Rage', () =>
    latest().players.every((p, i) => p.ack >= requested[i] && !p.progress?.draft),
  )
  for (const [i, p] of latest().players.entries()) {
    assert.ok(!p.rageTicks)
    assert.equal(p.rageKills, clear.players[i].rageKills)
    assert.equal(p.progress!.owned.length, clear.players[i].progress!.owned.length + Number(!!clear.players[i].progress?.draft))
  }
  const limit = Date.now() + 6400
  while (latest().players.some((p) => p.x < 54) && Date.now() < limit) {
    const s = latest()
    for (const [i, p] of s.players.entries()) {
      if (p.x < 54)
        send(i, {
          forward: 1,
          right: p.z < platform - 0.45 ? -0.45 : 0,
          sprint: true,
          buy: i === payer && p.x > 44 && !s.run!.opened ? 'gate' : undefined,
        })
    }
    await sleep(34)
  }
  const crossed = latest()
  await until('Gemeinsamer Torzustand auf der Holzbrücke', () => b.frames.has(crossed.tick))
  assert.deepEqual(crossed, b.frames.get(crossed.tick))
  assert.ok(crossed.run!.opened)
  for (const [i, p] of crossed.players.entries()) {
    assert.ok(p.x > 48 && !p.gateLocked)
    assert.equal(p.wallet!.marks, clear.players[i].wallet!.marks - (i === payer ? 950 : 0))
  }
  for (const i of [0, 1]) send(i, { reload: true })
  await until(
    'Gemeinsame zweite Welle im neuen Viertel',
    () => latest().run?.wave === 2 && latest().enemies.length === 11,
    10000,
  )
  // Keep the same two clients for a legitimate plant visit. No injected state.
  const second = Date.now() + 90000
  while (!latest().run!.nextWave && Date.now() < second) {
    const s = latest()
    for (const [i, p] of s.players.entries()) {
      const targets = s.enemies.filter((e) => !e.rise).sort((x, y) => distance(p, x) - distance(p, y))
      const e = targets[i] ?? targets[0]
      if (e)
        send(i, {
          equip: p.ammo.pistol.loaded || p.ammo.pistol.reserve ? 'pistol' : 'katana',
          yaw: Math.atan2(e.x - p.x, e.z - p.z),
          pitch: Math.atan2(
            EYE_HEIGHT - e.y - e.height - (e.kind === 'runner' ? 1.65 : 1.84),
            distance(p, e),
          ),
          melee: true,
        })
    }
    await sleep(50)
  }
  assert.ok(latest().run!.nextWave)
  for (const [i, p] of latest().players.entries()) {
    const d = p.progress?.draft
    if (d) send(i, { progress: { kind: 'pick', level: d.level, card: d.choices[0] } })
  }
  await until('Zweite Welle gemeinsam beendet', () => latest().players.every((p) => !p.progress?.draft))
  const funds = (i: number) => latest().players[i].wallet!.marks
  const rich = funds(0) > funds(1) ? 0 : 1
  const opener = funds(1 - rich) >= 900 ? 1 - rich : rich
  async function travel(x: number, z: number) {
    const dest = { x, z: platform + z },
      end = Date.now() + 6000
    while (latest().players.some((p) => distance(p, dest) > 1.05) && Date.now() < end) {
      for (const [i, p] of latest().players.entries()) {
        const d = distance(p, dest)
        send(i, {
          yaw: Math.atan2(x - p.x, dest.z - p.z),
          sprint: d > 2,
          forward: d > 1 ? 1 : 0,
          dash: d > 8 && !p.dashCooldown,
        })
      }
      await sleep(31)
    }
    assert.ok(
      latest().players.every((p) => distance(p, dest) < 2),
      JSON.stringify(latest().players.map((p) => [p.x, p.z])),
    )
  }
  await travel(70, 0)
  await travel(105, -4)
  send(opener, { buy: 'plant' })
  await until('Beide erreichen das Kraftwerk', () => latest().players.every((p) => !!(p.passages! & 16)))
  await travel(115, -3.15)
  send(0, { buy: 'generator' })
  await until('Gemeinsamer Strom', () => !!latest().run?.powered)
  await travel(121.5, -2.8)
  const smith = funds(0) > funds(1) ? 0 : 1,
    prior = funds(smith)
  send(smith, { equip: 'pistol', buy: 'forge' })
  send(smith, { equip: 'pistol', buy: 'forge' })
  await until('Einmalige Rune', () => !!latest().players[smith].wallet!.runes?.pistol)
  assert.equal(funds(smith), prior - 1350)
  await travel(125.5, -5.7)
  const operator = funds(0) > funds(1) ? 0 : 1
  send(operator, { buy: 'fence' })
  await until('Stromfalle in beiden Ansichten', () => !!latest().run?.arc)
  const snap = latest()
  await until('Gleiche Abrechnung und Effekte', () => b.frames.has(snap.tick))
  assert.deepEqual(snap, b.frames.get(snap.tick))

  await Promise.all(peers.map((peer) => peer.room.leave()))
}

try {
  await checkSquad()
  await checkSurvivalDuo()
  await checkJudge()
  await checkAcid()
  await checkHorde()
  await checkAirCut()
  await checkGuns()
  await checkSolo()
  await checkDuo()
} finally {
  await Promise.allSettled(connections.map((room) => room.leave()))
}
