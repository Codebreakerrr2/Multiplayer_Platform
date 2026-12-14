import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { Client, ErrorCode, type Room } from '@colyseus/sdk'
import { COST, EYE, HZ, MAG, distance, type GameEvent, type Input, type Snapshot } from '../shared/game'

// Run against a normal server. Both clients see only messages sent over the wire.
const endpoint = process.argv[2] ?? 'http://127.0.0.1:3000'
const connections: Room[] = []

function observe(room: Room) {
  connections.push(room)
  room.reconnection.enabled = false
  const frames = new Map<number, Snapshot>()
  const events: GameEvent[] = []
  room.onMessage<Snapshot>('snapshot', frame => frames.set(frame.tick, frame))
  room.onMessage<GameEvent>('event', event => events.push(event))
  return { room, frames, events }
}

async function until(label: string, matches: () => boolean, timeout = 5000) {
  const end = Date.now() + timeout
  while (!matches()) {
    if (Date.now() >= end) throw new Error('Zeitüberschreitung bei ' + label)
    await sleep(12)
  }
}

async function check() {
  const a = observe(await new Client(endpoint).create('kai'))
  const id = a.room.roomId
  await assert.rejects(new Client(endpoint).join('kai').then(observe), { code: ErrorCode.MATCHMAKE_INVALID_CRITERIA })
  let b = observe(await new Client(endpoint).joinById(id))
  await assert.rejects(new Client(endpoint).joinById(id).then(observe), { code: ErrorCode.MATCHMAKE_INVALID_ROOM_ID })
  assert.notEqual(a.room.sessionId, b.room.sessionId)

  // Compare matching simulation ticks, independent of delivery time on each socket.
  const owner = a.room.sessionId
  const me = (s: Snapshot) => s.players.find(p => p.id === owner)!
  let tick = -1
  async function both(label: string, match: (s: Snapshot) => boolean, timeout?: number) {
    let frame: Snapshot | undefined
    await until(label, () => {
      for (const [t, s] of a.frames) {
        if (t <= tick || !b.frames.has(t) || !match(s)) continue
        assert.deepEqual(b.frames.get(t), s, label)
        frame = s
        tick = t
        return true
      }
      return false
    }, timeout)
    console.log('✓', label)
    return frame!
  }

  a.room.send('ready')
  await both('Privater Raum mit zwei Plätzen', s => s.phase === 'lobby' && s.players.length === 2 && me(s).ready)
  b.room.send('ready')
  const start = await both('Gemeinsamer Start', s => s.phase === 'playing' && s.enemies.length > 0)

  let seq = 0
  function input(changes: Partial<Input>) {
    a.room.send('input', {
      seq: ++seq, round: start.round, forward: 0, right: 0, yaw: me(start).yaw, pitch: 0,
      sprint: false, cast: false, reload: false, fire: false, ...changes,
    } satisfies Input)
  }

  for (let i = 0; i < 4; i++) {
    input({ forward: 1, sprint: true })
    await sleep(1000 / HZ)
  }
  const moved = await both('Bewegung', s => me(s).ack >= seq)
  assert.ok(distance(me(moved), me(start)) > 0.6)
  const p = me(moved)
  const target = moved.enemies.filter(e => (e.x - p.x) * Math.sin(p.yaw) > 0)
    .sort((x, y) => distance(p, x) - distance(p, y))[0]
  assert.ok(target)
  input({ cast: true, yaw: Math.atan2(target.x - p.x, target.z - p.z), pitch: Math.atan2(EYE, distance(p, target)) })
  const pulled = await both('Identische Gegner im Sog', s => s.cores.length === 1 && s.enemies.some(e => e.pulled))
  assert.equal(me(pulled).energy, p.energy - COST)
  assert.ok(me(pulled).cooldown > 0)

  // Keep the first player on the moving target. The partner covers the other side.
  const kills = (peer: typeof a) => peer.events.filter(e => e.type === 'hit' && e.kill)
  const killed = (player: string) => kills(a).some(e => e.player === player)
  const partner = start.players.find(player => player.id === b.room.sessionId)!
  for (let i = 0; i < HZ * 2 && !(killed(owner) && killed(partner.id)); i++) {
    const s = Array.from(a.frames.values()).at(-1)!
    const enemy = s.enemies.find(e => e.id === target.id)
    if (enemy && !killed(owner)) {
      input({ fire: true, yaw: Math.atan2(enemy.x - me(s).x, enemy.z - me(s).z) })
    }
    if (!killed(partner.id)) {
      b.room.send('input', {
        seq: i + 1, round: start.round, forward: 0, right: 0, yaw: partner.yaw, pitch: 0,
        sprint: false, cast: false, reload: false, fire: true,
      } satisfies Input)
    }
    await sleep(1000 / HZ)
  }
  await until('Treffer und Tod', () => killed(owner) && killed(partner.id) && kills(b).length >= 2)
  const dead = await both('Bestätigter Tod auf beiden Seiten', s => s.remaining <= start.remaining - 2 && !s.enemies.some(e => e.id === target.id))
  assert.ok(me(dead).ammo < MAG && me(dead).energy > me(pulled).energy)
  input({ reload: true })
  await both('Nachladen begonnen', s => me(s).reload > 0)
  await both('Nachladen beendet', s => me(s).reload === 0 && me(s).ammo === MAG)
  assert.deepEqual(a.events.filter(e => e.type === 'hit'), b.events.filter(e => e.type === 'hit'))
  await both('Niederlage', s => s.phase === 'lost' && s.players.every(p => p.hp === 0), 30000)
  a.room.send('ready')
  await both('Einzelne Stimme startet keine Revanche', s => s.phase === 'lost' && me(s).ready)
  b.room.send('ready')
  const fresh = await both('Gemeinsamer Neustart', s => s.phase === 'playing' && s.round > start.round)
  assert.ok(fresh.players.every(p => p.hp === 100 && p.energy === COST && p.ammo === MAG && !p.cooldown))
  assert.equal(fresh.remaining, start.remaining)
  assert.equal(fresh.cores.length, 0)
  await b.room.leave(false)
  await until('Verbindungsabbruch', () => Array.from(a.frames.values()).some(s =>
    s.tick > tick && s.phase === 'lobby' && s.disconnected && s.players.length === 1 && !me(s).ready))
  console.log('✓ Nach Abbruch wieder in der Lobby')
  b = observe(await new Client(endpoint).joinById(id))
  await both('Erneuter Beitritt mit demselben Code', s =>
    s.phase === 'lobby' && s.players.length === 2 && s.players.every(p => !p.ready))
}

try {
  await check()
} finally {
  await Promise.allSettled(connections.map(room => room.leave()))
}
