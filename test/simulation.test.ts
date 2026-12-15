import { EYE_HEIGHT } from '../shared/camera'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trace } from '../server/shots'
import { Simulation } from '../server/simulation'
import {
  DURATION,
  HZ,
  MATCH,
  POWERS,
  RADIUS,
  clear,
  distance,
  groundAt,
  walkable,
  type GameEvent,
  type Input,
} from '../shared/game'

function game(solo = true) {
  const sim = new Simulation(solo)
  sim.add('west')
  sim.ready('west')
  if (!solo) {
    sim.add('east')
    sim.ready('east')
  }
  return sim
}

// Keep the real enemy IDs and their matching server-side AI state.
function arena(...positions: [number, number][]) {
  const sim = game()
  const s = sim.state
  s.enemies = positions.map(([x, z], i) => Object.assign(s.enemies[i], { x, z }))
  Object.assign(s.players[0], { x: 4, z: -7 })
  return { sim, s, p: s.players[0], targets: [...s.enemies] }
}

function input(seq: number, patch: Partial<Input> = {}): Input {
  return {
    seq,
    round: 1,
    forward: 0,
    right: 0,
    yaw: -Math.PI / 2,
    pitch: 0,
    sprint: false,
    dash: false,
    jump: false,
    melee: false,
    power: null,
    ...patch,
  }
}

function advance(sim: Simulation, ticks: number) {
  const events: GameEvent[] = []
  for (let n = 0; n < ticks; n++) events.push(...sim.step())
  return events
}

test('Ungültige, alte und fremde Eingaben werden verworfen. Ein Paketstau erhöht das Tempo nicht.', () => {
  const sim = game()
  const p = sim.state.players[0]
  const start = structuredClone(p)
  for (const patch of [
    { yaw: NaN },
    { sprint: 1 },
    { seq: 0 },
    { round: 2 },
    { forward: Infinity },
    { right: 1.1 },
    { pitch: Math.PI },
    { dash: 'yes' },
    { power: 'unknown' },
  ]) {
    sim.input(p.id, { ...input(1, { power: 'cut' }), ...patch } as Input)
  }
  sim.input('guest', input(1, { dash: true }))
  assert.deepEqual(sim.step(), [])
  assert.deepEqual(p, start)

  for (let seq = 1; seq <= 60; seq++) sim.input(p.id, input(seq, { forward: 1, right: 1, sprint: true }))
  sim.step()
  assert.ok(Math.abs(distance(p, start) - 54 / HZ ** 2) < 1e-6)
  advance(sim, 10)
  assert.equal(p.ack, 60)
  const stopped = structuredClone(p)
  sim.input(p.id, input(60, { dash: true }))
  sim.step()
  assert.deepEqual(p, stopped)
})

test('Sog kostet beim Ausholen Energie und belohnt den Treffer erst beim Auslösen', () => {
  const {
    sim,
    p,
    targets: [e],
  } = arena([-5, -7])
  const spec = POWERS.pull
  p.energy = spec.cost
  sim.input(p.id, input(1, { power: 'pull' }))
  assert.deepEqual(
    sim.step().map((ev) => ev.type),
    ['windup'],
  )
  assert.equal(p.energy, 0)
  assert.equal(p.cooldowns.pull, spec.cooldown)
  assert.deepEqual(advance(sim, spec.windup - 1), [])
  assert.equal(e.hp, 95)
  const before = distance(e, p)
  const events = sim.step()
  assert.deepEqual(
    events.map((ev) => ev.type),
    ['cast', 'hit'],
  )
  assert.equal(e.hp, 83)
  assert.equal(p.energy, Math.floor(sim.state.tick / 3) + 3)
  assert.ok(e.height > 0 && e.stagger > 0)

  p.energy = 100
  sim.input(p.id, input(2, { power: 'pull' }))
  assert.deepEqual(advance(sim, 10), [])
  assert.ok(distance(e, p) < before - 4)
  assert.equal(p.energy, 100)
  assert.equal(p.cooldowns.pull, spec.cooldown - spec.windup - 10)
})

test('Zu wenig Energie verhindert Tiefpunkt auch nach Ablauf des Eingabepuffers', () => {
  const { sim, s, p } = arena([-9, -7])
  p.energy = 0
  sim.input(p.id, input(1, { power: 'core' }))
  assert.deepEqual(advance(sim, 9), [])
  assert.equal(p.energy, 3)
  p.energy = POWERS.core.cost
  assert.deepEqual(advance(sim, POWERS.core.windup + 1), [])
  assert.equal(s.cores.length, 0)
  assert.equal(p.cooldowns.core, 0)
})

test('Stoß schleudert den Treiber gegen die Lagerhalle. Erst der Aufprall tötet ihn.', () => {
  const {
    sim,
    s,
    p,
    targets: [e],
  } = arena([0, 1.5])
  Object.assign(p, { x: 0, z: -1 })
  sim.input(p.id, input(1, { power: 'push', yaw: 0 }))
  const events = advance(sim, POWERS.push.windup + 1)
  const hits = events.filter((ev) => ev.type === 'hit')
  assert.deepEqual(
    hits.map((ev) => [ev.enemy, ev.source, ev.kill]),
    [[e.id, 'push', false]],
  )
  assert.ok(e.z > 1.5 && e.height > 0 && e.stagger > 0)
  const impact = sim.step().filter((ev) => ev.type === 'hit')
  assert.ok(impact[0].y > 0)
  assert.deepEqual(
    impact.map((ev) => [ev.player, ev.enemy, ev.source, ev.kill]),
    [[p.id, e.id, 'wall', true]],
  )
  assert.ok(walkable(e))
  assert.equal(s.enemies.length, 0)
  assert.equal(s.kills, 1)
})

test('Raumriss trifft mehrere Gegner entlang der gewählten Bahn und verschont Ziele außerhalb', () => {
  const { sim, s, p, targets } = arena([1, -7], [-4, -6], [-10, -7.05], [-3, -4], [8, -7], [-15, -7])
  sim.input(p.id, input(1, { power: 'cut' }))
  sim.input(p.id, input(2, { yaw: 0 }))
  const windup = advance(sim, POWERS.cut.windup)
  assert.deepEqual(
    windup.map((ev) => ev.type),
    ['windup'],
  )
  assert.equal(s.kills, 0)
  const hits = sim.step().filter((ev) => ev.type === 'hit')
  assert.deepEqual(
    hits.map((ev) => ev.enemy),
    targets.slice(0, 3).map((e) => e.id),
  )
  assert.ok(hits.every((hit) => hit.source === 'cut' && hit.kill && hit.player === p.id))
  assert.deepEqual(s.enemies, targets.slice(3))
  assert.equal(s.kills, 3)
})

test('Die Hafensperre stoppt Dash, Schnitt und Kern. Der Sog reicht nicht durch die Wand.', () => {
  const {
    sim,
    s,
    p,
    targets: [e],
  } = arena([18.7, -4])
  Object.assign(p, { x: 13.8, z: -4 })
  const yaw = Math.PI / 2
  sim.input(p.id, input(1, { yaw, dash: true, power: 'cut' }))
  sim.input(p.id, input(2, { yaw, power: 'core' }))
  const events = advance(sim, 1 + POWERS.cut.windup + POWERS.core.windup)
  assert.deepEqual(
    events.flatMap((ev) => (ev.type === 'cast' ? [ev.power] : [])),
    ['cut', 'core'],
  )
  assert.ok(walkable(p) && p.x < 15.8)
  const core = s.cores[0]
  assert.ok(walkable(core) && core.x < 15.8)
  assert.ok(distance(e, core) < RADIUS && !clear(core, e))
  assert.equal(e.hp, 95)
  assert.equal(e.pulled, false)
})

test('Tiefpunkt zieht auch Gruppen mit mehr als zehn sichtbaren Gegnern an', () => {
  const sim = game(false)
  const s = sim.state
  // Isolate capture capacity from damage taken while waiting for reinforcements.
  for (const player of s.players) player.hp = 300
  advance(sim, 5 * HZ) // Wait for the first reinforcements, with real AI state.
  const p = s.players[0]
  Object.assign(p, { x: 8, z: -6 })
  sim.input(p.id, input(1, { power: 'core', pitch: Math.PI / 2, yaw: 0 }))
  advance(sim, POWERS.core.windup)
  assert.ok(s.enemies.length > 10)
  s.enemies.forEach((e, i) => Object.assign(e, { x: 7 + (i % 3), z: -3 - Math.floor(i / 3) }))
  sim.step()
  assert.ok(s.enemies.every((e) => e.pulled))
})

test('Tiefpunkt hält drei Sekunden, hebt Gegner an und schleudert sie beim Kollaps einmalig weg', () => {
  const {
    sim,
    s,
    p,
    targets: [e, far],
  } = arena([-1, -7], [15, 8])
  sim.input(p.id, input(1, { power: 'core', pitch: 0.25 }))
  advance(sim, POWERS.core.windup + 1)
  const core = s.cores[0]
  assert.equal(core.life, 3 * HZ)
  assert.ok(e.pulled && e.height > 0 && !far.pulled)
  const start = distance(e, core)
  advance(sim, DURATION - 1)
  assert.equal(core.life, 1)
  assert.ok(distance(e, core) < start && e.pulled)
  const before = distance(e, core)
  const events = sim.step()
  assert.deepEqual(
    events.filter((ev) => ev.type === 'collapse').map((ev) => ev.player),
    [p.id],
  )
  assert.deepEqual(
    events.filter((ev) => ev.type === 'hit').map((ev) => [ev.enemy, ev.source]),
    [[e.id, 'collapse']],
  )
  assert.ok(!e.pulled && e.stagger > 0 && distance(e, core) > before)
  assert.equal(e.hp, 19)
  assert.equal(s.cores.length, 0)
  assert.deepEqual(sim.step(), [])
})

test('Treiber umgehen die Hallenwand, holen aus und treffen erst in Reichweite', () => {
  const {
    sim,
    s,
    p,
    targets: [e],
  } = arena([0, 7])
  Object.assign(p, { x: 0, z: -3 })
  assert.ok(!clear(e, p))
  let windup = false
  for (let n = 0; n < HZ * 12 && p.hp === 100; n++) {
    s.enemies = [e] // Isolate this route from later waves.
    sim.step()
    assert.ok(walkable(e))
    if (e.attacking && p.hp === 100) windup = true
  }
  assert.ok(windup)
  assert.equal(p.hp, 89)
  assert.ok(clear(e, p) && distance(e, p) < 1.6)
})

test('Ground attackers wind up on the move and hit on the first contact tick', () => {
  for (const kind of ['driver', 'heavy', 'runner'] as const) {
    const {
      sim,
      p,
      targets: [e],
    } = arena([2, -7])
    e.kind = kind
    sim.step()
    assert.ok(e.attacking && distance(e, p) > 1.26)
    for (let i = 0; i < 30 && p.hp === 100; i++) {
      const before = e.x
      sim.step()
      assert.ok(e.x > before)
      assert.equal(p.hp < 100, distance(e, p) <= 1.26001)
    }
    assert.equal(p.hp, kind === 'runner' ? 86 : 89)
  }
})

test('A blocked swing retries on contact after three ticks, once per attacker', () => {
  const { sim, p } = arena([3, -7], [5, -7])
  assert.equal(sim.step().filter((event) => event.type === 'hurt').length, 1)
  assert.equal(p.hp, 89)
  assert.ok(!advance(sim, 2).some((event) => event.type === 'hurt'))
  assert.equal(sim.step().filter((event) => event.type === 'hurt').length, 1)
  assert.equal(p.hp, 78)
  assert.ok(!advance(sim, 9).some((event) => event.type === 'hurt'))
})

test('Sprinting straight through a zombie hits on entry, a dash still evades', () => {
  for (const dash of [false, true]) {
    const {
      sim,
      p,
      targets: [e],
    } = arena([2, -7])
    for (let seq = 1; seq <= 10; seq++) {
      sim.input(p.id, input(seq, { forward: 1, sprint: true, dash: dash && seq === 1 }))
      sim.step()
      if (!dash && distance(p, e) <= 1.26) assert.equal(p.hp, 89)
    }
    assert.ok(p.x < e.x)
    assert.equal(p.hp, dash ? 100 : 89)
  }
})

test('Closing into a ready giant triggers a single immediate impact', () => {
  const sim = duel(),
    e = sim.state.enemies[0],
    p = sim.state.players[0]
  e.x = p.x - 2
  const events = sim.step()
  assert.equal(p.hp, 68)
  assert.equal(events.filter((event) => event.type === 'hurt').length, 1)
  assert.equal(e.impactTick, sim.state.tick)
  assert.ok(!advance(sim, 8).some((event) => event.type === 'hurt'))
})

test('Der Läufer schlägt im Nahbereich zu, ohne über sein Ziel hinwegzuspringen', () => {
  const {
    sim,
    p,
    targets: [e],
  } = arena([3, -7])
  e.kind = 'runner'
  const events = sim.step()
  assert.deepEqual(
    events.map((event) => event.type),
    ['attack', 'hurt'],
  )
  assert.ok(!e.attacking && !e.leaping && !e.height)
  assert.equal(e.x, 3)
  assert.equal(p.hp, 86)
  assert.ok(!advance(sim, 14).some((event) => event.type === 'hurt'))
})

test('Der angekündigte Sprung trifft ein stehendes Ziel. Ein seitlicher Dash weicht ihm aus.', () => {
  for (const dash of [false, true]) {
    const {
      sim,
      p,
      targets: [e],
    } = arena([1, -7])
    e.kind = 'runner'
    assert.equal(sim.step()[0]?.type, 'attack')
    advance(sim, 11)
    assert.ok(e.leaping && e.height > 0 && p.hp === 100)
    if (dash) sim.input(p.id, input(1, { dash, yaw: 0 }))
    const events = advance(sim, 6)
    assert.equal(
      events.some((ev) => ev.type === 'hurt'),
      !dash,
    )
    assert.equal(p.hp, dash ? 100 : 86)
    assert.equal(e.z, -7)
    assert.ok(!e.leaping && !e.attacking)
  }
})

test('Eine Minute Überleben beendet die Runde auch bei verbleibenden Gegnern', () => {
  const sim = game()
  const s = sim.state
  assert.equal(MATCH, 60 * HZ)
  let runner = false
  for (let tick = 1; tick <= MATCH; tick++) {
    // Control health to isolate the timer from difficulty and player skill.
    s.players[0].hp = 100
    sim.step()
    runner ||= s.enemies.some((e) => e.kind === 'runner')
    assert.ok(s.enemies.length <= 16)
    assert.equal(s.left, MATCH - tick)
    assert.equal(s.phase, tick === MATCH ? 'won' : 'playing')
  }
  assert.ok(runner && s.enemies.length > 0)
  assert.deepEqual(sim.step(), [])
  assert.equal(s.left, 0)
})

test('Nach Niederlage warten beide auf den Neustart. Alte Pakete und abgebrochene Partien werden verworfen.', () => {
  const sim = game(false)
  const s = sim.state
  const initial = structuredClone(s.players)
  sim.input('west', input(1, { power: 'cut' }))
  advance(sim, MATCH)
  assert.equal(s.phase, 'lost')
  assert.ok(s.kills > 0 && s.players.every((p) => p.hp === 0))
  sim.ready('west')
  assert.equal(s.phase, 'lost')
  sim.ready('east')
  assert.equal(s.round, 2)
  assert.equal(s.phase, 'playing')
  assert.equal(s.left, MATCH)
  assert.equal(s.kills, 0)
  sim.input('west', input(2, { power: 'core', dash: true }))
  assert.deepEqual(sim.step(), [])
  assert.deepEqual(s.players, initial)
  sim.remove('west')
  assert.equal(s.phase, 'lobby')
  assert.equal(s.disconnected, true)
  assert.equal(s.enemies.length, 0)
  sim.ready('east')
  sim.add('new')
  assert.equal(s.phase, 'lobby')
  sim.ready('new')
  assert.equal(s.phase, 'playing')
  assert.equal(s.round, 3)
  assert.equal(s.disconnected, false)
})

test('Aufstieg erfasst später erreichte Ziele, hält sie oben und lässt sie ballistisch landen', () => {
  const {
    sim,
    s,
    p,
    targets: [e],
  } = arena([-5, -5])
  Object.assign(p, { x: 8, z: -4 })
  sim.input(p.id, input(1, { power: 'core', pitch: 0.19 }))
  advance(sim, POWERS.core.windup + 1)
  const core = s.cores[0]
  assert.ok(!e.pulled && core.y > 1.8 && distance(p, core) < 1)
  let previous = e.height,
    peak = 0,
    capture = 0
  for (let n = 1; n <= DURATION; n++) {
    sim.step()
    if (e.pulled && !capture) capture = n
    peak = Math.max(peak, e.height)
    assert.ok(Math.abs(e.height - previous) < 0.75)
    previous = e.height
    if (n === 76) assert.ok(core.y === 14 && core.vy === 0 && e.pulled)
  }
  assert.ok(capture > 1 && capture < 30 && peak > 10)
  assert.ok(e.falling && !e.pulled && e.height > 9)
  const pos = { x: e.x, z: e.z }
  advance(sim, 8)
  assert.ok(distance(pos, e) > 1 && e.height > 6)
  advance(sim, 45)
  assert.ok(!e.falling && e.height === 0)
})

test('Zwei gleichzeitige Kerne teilen sich kein Opfer und kollabieren genau einmal je Besitzer', () => {
  const sim = game(false),
    s = sim.state
  for (const p of s.players) sim.input(p.id, input(1, { power: 'core', pitch: 0.23 }))
  const events = advance(sim, POWERS.core.windup + 1)
  assert.equal(s.cores.length, 2)
  const owners = new Map<number, string>()
  for (let n = 0; n < DURATION; n++) {
    for (const e of s.enemies) {
      if (!e.capturedBy) continue
      if (owners.has(e.id)) assert.equal(e.capturedBy, owners.get(e.id))
      owners.set(e.id, e.capturedBy)
    }
    events.push(...sim.step())
  }
  assert.ok(owners.size >= 6)
  assert.equal(events.filter((e) => e.type === 'collapse').length, 2)
  const hits = events.filter((e) => e.type === 'hit' && e.source === 'collapse')
  assert.equal(hits.length, owners.size)
  for (const hit of hits) if (hit.type === 'hit') assert.equal(hit.player, owners.get(hit.enemy))
  assert.equal(s.cores.length, 0)
})

test('Der Sog erfasst auch am Gipfel neue Bodenziele entlang der Flugbahn', () => {
  const {
    sim,
    s,
    p,
    targets: [e],
  } = arena([30, 12])
  Object.assign(p, { x: 8, z: -4 })
  sim.input(p.id, input(1, { power: 'core', pitch: 0.19 }))
  advance(sim, POWERS.core.windup + 1 + 75)
  const core = s.cores[0]
  assert.equal(core.y, 14)
  assert.ok(!e.pulled)
  Object.assign(e, { x: 7, z: -11, y: groundAt(7, -11), height: 0 })
  assert.ok(distance(e, core) > RADIUS)
  sim.step()
  assert.ok(e.pulled && e.height > 0 && e.height < 0.75)
  advance(sim, 12)
  assert.ok(e.height > 6)
})

test('A lethal collapse reports the airborne contact even after the enemy is removed', () => {
  const {
    sim,
    s,
    p,
    targets: [e],
  } = arena([-1, -7])
  e.hp = 70
  sim.input(p.id, input(1, { power: 'core', pitch: 0.25 }))
  const events = advance(sim, POWERS.core.windup + 1 + DURATION)
  const hit = events.find((ev) => ev.type === 'hit' && ev.enemy === e.id)
  assert.ok(hit?.type === 'hit' && hit.source === 'collapse' && hit.kill)
  assert.ok(hit.y > 9 && !s.enemies.includes(e))
})

test('Gun clicks are unique, cooldown and reserve are authoritative', () => {
  const { sim, p } = arena([0, -7])
  const click = input(1, { equip: 'pistol', melee: true, pitch: 0.22 })
  sim.input(p.id, click)
  sim.input(p.id, click)
  const first = advance(sim, 1)
  assert.equal(first.filter((e) => e.type === 'shot').length, 1)
  assert.ok(first.some((e) => e.type === 'hit' && e.zone === 'body' && e.damage === 34 && !e.kill))
  sim.input(p.id, click)
  sim.input(p.id, { ...click, seq: 2 })
  assert.equal(advance(sim, 7).filter((e) => e.type === 'shot').length, 0)
  assert.equal(p.ammo.pistol.loaded, 11)
  sim.input(p.id, input(3, { reload: true }))
  advance(sim, 39)
  assert.equal(p.ammo.pistol.loaded, 11)
  advance(sim, 1)
  assert.deepEqual(p.ammo.pistol, { loaded: 12, reserve: 59 })
})
test('Pistol headshot stops at the nearest skull', () => {
  const { sim, p } = arena([0, -7], [-1, -7])
  sim.input(p.id, input(1, { equip: 'pistol', melee: true, pitch: 0.076 }))
  const hits = sim.step().filter((e) => e.type === 'hit')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].zone, 'head')
  assert.ok(hits[0].kill)
})
test('Shotgun aggregates pellets per target and inserts only one shell before switching', () => {
  const { sim, p } = arena([0, -7], [0, -6.31], [0, -7.69])
  sim.input(p.id, input(1, { equip: 'shotgun', melee: true, pitch: 0.21 }))
  const hits = sim.step().filter((e) => e.type === 'hit')
  assert.ok(hits.length >= 2)
  assert.equal(new Set(hits.map((h) => h.enemy)).size, hits.length)
  assert.ok(hits.reduce((n, h) => n + h.pellets!, 0) <= 18)
  advance(sim, 26)
  p.ammo.shotgun.loaded = 2
  sim.input(p.id, input(2, { reload: true }))
  advance(sim, 19)
  assert.deepEqual(p.ammo.shotgun, { loaded: 3, reserve: 14 })
  sim.input(p.id, input(3, { equip: 'katana' }))
  advance(sim, 24)
  assert.equal(p.reload, 0)
  assert.equal(p.ammo.shotgun.loaded, 3)
})

test('Gun rays respect cover, range, falloff and airborne targets', () => {
  const { p, targets } = arena([0, 5])
  Object.assign(p, { x: 0, z: 1, yaw: 0, pitch: 0 })
  const e = targets[0]
  assert.equal(trace(p, 'pistol', targets).size, 0)
  Object.assign(p, { x: 9, z: -4, yaw: -Math.PI / 2, pitch: 0.09 })
  Object.assign(e, { x: 5, z: -4 })
  const near = trace(p, 'shotgun', targets).get(e)!
  e.x = -3
  const far = trace(p, 'shotgun', targets).get(e)!
  assert.ok(near.damage > far.damage && far.damage > 0)
  e.x = -10
  assert.equal(trace(p, 'shotgun', targets).size, 0)
  e.x = 5
  e.height = 3
  assert.equal(trace(p, 'pistol', targets).size, 0)
  assert.equal(trace({ ...p, pitch: -0.1 }, 'pistol', targets).size, 0)
  assert.equal(trace({ ...p, pitch: -Math.atan2(2.2, 4) }, 'pistol', targets).get(e)?.zone, 'body')
  e.height = 0.6
  e.x = 1
  assert.equal(trace(p, 'pistol', targets).get(e)?.zone, 'body')
  p.pitch = -Math.atan2(0.294, 8)
  assert.equal(trace(p, 'pistol', targets).get(e)?.zone, 'head')
})

test('Empty weapons cannot fire or replenish without reserve', () => {
  const { sim, p } = arena([0, -7])
  p.ammo.pistol = { loaded: 0, reserve: 0 }
  sim.input(p.id, input(1, { equip: 'pistol', melee: true }))
  sim.input(p.id, input(2, { reload: true }))
  assert.ok(advance(sim, 45).every((e) => e.type !== 'shot' && e.type !== 'reload'))
  assert.deepEqual(p.ammo.pistol, { loaded: 0, reserve: 0 })
})

test('Held fire is rifle-only, rate limited and stops on release or absent input', () => {
  for (const equip of ['pistol', 'shotgun', 'rifle'] as const) {
    const { sim, p } = arena([0, -7])
    const events: GameEvent[] = []
    for (let seq = 1; seq <= 14; seq++) {
      const packet = input(seq, { equip, melee: seq === 1, held: true, pitch: 0.6 })
      sim.input(p.id, packet)
      sim.input(p.id, packet)
      events.push(...sim.step())
    }
    assert.equal(events.filter((e) => e.type === 'shot').length, equip === 'rifle' ? 4 : 1)
    sim.input(p.id, input(15, { held: false }))
    assert.equal(advance(sim, 12).filter((e) => e.type === 'shot').length, 0)
    if (equip === 'rifle') {
      assert.equal(p.ammo.rifle.loaded, 26)
      sim.input(p.id, input(16, { reload: true }))
      advance(sim, 48)
      assert.deepEqual(p.ammo.rifle, { loaded: 30, reserve: 86 })
    }
  }
})

test('Shots remain centered with the player backed against the eastern ruin', () => {
  const { p, targets } = arena([9.39, -4])
  Object.assign(p, { x: 15.39, z: -4, yaw: -Math.PI / 2, pitch: Math.atan2(0.82, 6) })
  assert.equal(trace(p, 'pistol', targets).get(targets[0])?.zone, 'body')
  p.pitch = Math.atan2(0.306, 6)
  assert.equal(trace(p, 'rifle', targets).get(targets[0])?.zone, 'head')
  p.yaw = Math.PI / 2
  targets[0].x = 20
  assert.equal(trace(p, 'pistol', targets).size, 0)
})

test('An aimed rift crosses the apex, severs captured enemies once and leaves the core alive', () => {
  const sim = game()
  const p = sim.state.players[0]
  sim.input(p.id, input(1, { power: 'core', pitch: 0.23 }))
  advance(sim, 1 + POWERS.core.windup + 73)
  const core = sim.state.cores[0]
  const pitch = -Math.atan2(14 - EYE_HEIGHT, distance(p, core))
  sim.input(p.id, input(2, { power: 'cut', pitch }))
  sim.input(p.id, input(3, { yaw: 0, pitch: 0.5 }))
  const events = advance(sim, 1 + POWERS.cut.windup)
  const cast = events.find((e) => e.type === 'cast' && e.power === 'cut')
  assert.ok(cast?.type === 'cast' && cast.airCut?.pitch === pitch && cast.airCut.coreDistance)
  const hits = events.filter((e) => e.type === 'hit' && e.source === 'cut')
  assert.ok(hits.length >= 3)
  assert.ok(hits.every((e) => e.type === 'hit' && e.kill && e.y > 8 && e.blade?.reaction === 'diagonal'))
  assert.equal(sim.state.cores.length, 1)
  const ids = new Set(hits.map((e) => e.type === 'hit' && e.enemy))
  assert.equal(ids.size, hits.length)
  assert.ok(!advance(sim, 15).some((e) => e.type === 'hit' && ids.has(e.enemy)))
})

test('Upward rifts miss the ground lane and stop at solid cover', () => {
  const { sim, p } = arena([0, -7], [-4, -7])
  sim.input(p.id, input(1, { power: 'cut', pitch: -0.96 }))
  assert.ok(!advance(sim, 1 + POWERS.cut.windup).some((e) => e.type === 'hit'))
  const blocked = arena([0, 5])
  Object.assign(blocked.p, { x: 0, z: 1 })
  blocked.sim.input(blocked.p.id, input(1, { power: 'cut', pitch: -0.12, yaw: 0 }))
  const events = advance(blocked.sim, 1 + POWERS.cut.windup)
  assert.ok(events.some((e) => e.type === 'cast' && e.range < 2.1))
  assert.ok(!events.some((e) => e.type === 'hit'))
})

test('Spitter commits to a location, leaves a finite damaging pool and respects escape', () => {
  const sim = game(),
    s = sim.state,
    p = s.players[0]
  const e = s.enemies.find((e) => e.kind === 'spitter')!
  s.enemies = [e]
  advance(sim, 22)
  assert.ok(e.attacking && e.aim)
  const locked = { ...e.aim }
  p.z += 3
  advance(sim, 36)
  const a = s.acid![0]
  assert.deepEqual(a.to, locked)
  advance(sim, a.start + a.duration - s.tick)
  assert.equal(p.hp, 100)
  p.z = locked.z
  advance(sim, 15)
  assert.equal(p.hp, 94)
  p.z += 3
  advance(sim, 16)
  assert.equal(p.hp, 94)
  advance(sim, 90)
  assert.ok(!s.acid!.includes(a))
})
test('Both impulses cancel a committed spit before release', () => {
  for (const power of ['pull', 'push'] as const) {
    const sim = game(),
      s = sim.state,
      e = s.enemies.find((e) => e.kind === 'spitter')!
    s.enemies = [e]
    e.x = 2
    advance(sim, 25)
    assert.ok(e.aim)
    sim.input('west', input(1, { power }))
    advance(sim, 8)
    assert.ok(e.stagger && !e.aim && !e.attacking)
    advance(sim, 25)
    assert.equal(s.acid!.length, 0)
  }
})

function duel() {
  const sim = new Simulation(true, false, true)
  sim.add('west')
  sim.ready('west')
  return sim
}
test('Both special roles appear in a standard round without room flags', () => {
  const sim = game()
  assert.ok(sim.state.enemies.some((e) => e.kind === 'spitter'))
  // Keep the idle target alive until the scheduled reinforcement.
  sim.state.players[0].hp = 200
  advance(sim, 7 * HZ + 1)
  assert.equal(sim.state.enemies.filter((e) => e.kind === 'hammerBoss').length, 1)
})
test('Eisenrichter alternates walking and short pursuit without contact damage', () => {
  const sim = duel(),
    e = sim.state.enemies[0],
    player = sim.state.players[0]
  const speeds: number[] = []
  for (let i = 0; i < 8 * HZ; i++) {
    // Stay ten metres ahead on a clear lane while measuring the server speed.
    e.x = player.x - 10
    const start = e.x
    sim.step()
    speeds.push((e.x - start) * HZ)
    assert.ok(!e.attacking && !e.charge)
  }
  assert.ok(speeds[10] < 3 && speeds[32] > 5)
  assert.ok(speeds.slice(65, 200).every((speed) => speed < 3))
  assert.ok(speeds[215] > 5)
  assert.equal(player.hp, 100)
})

test('Eisenrichter chains fast strikes while preserving the windup before damage', () => {
  const sim = duel()
  const e = sim.state.enemies[0]
  const p = sim.state.players[0]
  for (let i = 0; i < 90 && !e.attacking; i++) sim.step()
  assert.equal(e.verdict, 'slam')
  advance(sim, 17)
  assert.equal(p.hp, 100)
  sim.step()
  assert.equal(p.hp, 68)
  advance(sim, 8)
  assert.equal(e.attacking, false)
  for (let i = 0; i < 10 && !e.attacking; i++) sim.step()
  assert.equal(e.verdict, 'sweep')
  advance(sim, 11)
  assert.equal(p.hp, 68)
  sim.step()
  assert.equal(p.hp, 44)
})

test('Eisenrichter telegraphs three attacks, locks charge heading and recovers after a miss', () => {
  const sim = duel(),
    s = sim.state,
    e = s.enemies[0],
    p = s.players[0]
  const seen = new Set()
  for (let i = 0; i < 420; i++) {
    sim.step()
    if (e.attacking) seen.add(e.verdict)
    if (e.verdict === 'rush' && e.attacking) p.z = -1
    if (e.verdict === 'rush' && !e.attacking && e.exposedUntil) {
      assert.deepEqual([...seen], ['slam', 'sweep', 'rush'])
      assert.equal(p.hp, 100 - 32 - 24)
      assert.ok(e.exposedUntil > s.tick && e.x > p.x && Math.abs(e.z + 4) < 0.01)
      return
    }
  }
  assert.fail('missing recovery')
})
test('Early push breaks the windup, late push and pull preserve the strike; no launch', () => {
  for (const [power, delay, interrupt] of [
    ['push', 6, true],
    ['push', 9, false],
    ['pull', 5, false],
  ] as const) {
    const sim = duel(),
      s = sim.state,
      e = s.enemies[0]
    for (let i = 0; i < 90 && !e.attacking; i++) sim.step()
    assert.ok(e.attacking)
    advance(sim, delay)
    assert.equal(e.verdict, 'slam')
    const start = { ...e }
    sim.input('west', input(1, { power }))
    advance(sim, 8)
    assert.equal(e.attacking, !interrupt)
    // Isolate the impulse from the forward stride during the windup.
    const impulse = e.x - start.x - (e.travel! - start.travel!)
    assert.ok(power === 'push' ? impulse < -0.12 : impulse > 0.12)
    assert.ok(Math.abs(impulse) < 0.52)
    assert.equal(e.height, 0)
  }
})
test('Gravity can drag a judge without taking away his attack or lifting him', () => {
  const sim = duel(),
    s = sim.state,
    e = s.enemies[0]
  sim.input('west', input(1, { power: 'core', pitch: 0.35 }))
  const events = advance(sim, POWERS.core.windup + DURATION + 1)
  assert.ok(!e.pulled && !e.height && !e.capturedBy)
  assert.ok(events.some((e) => e.type === 'hit' && e.source === 'collapse'))
  assert.ok(events.some((e) => e.type === 'attack' && e.cue === 'bell'))
})
test('The large rig has distinct frontal heart, head and body hits', () => {
  const sim = duel(),
    s = sim.state,
    e = s.enemies[0],
    p = s.players[0]
  const hit = (y: number) => trace({ ...p, pitch: Math.atan2(EYE_HEIGHT - y, 10) }, 'pistol', [e]).get(e)!
  const head = hit(3.54),
    heart = hit(2.64),
    body = hit(1.33)
  assert.equal(heart.zone, 'heart')
  assert.equal(head.zone, 'head')
  assert.equal(body.zone, 'body')
  assert.ok(head.damage > heart.damage && heart.damage > body.damage)
})
