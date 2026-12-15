import { Client } from '@colyseus/sdk'
import assert from 'node:assert/strict'
import {
  clear,
  distance,
  HZ,
  MATCH,
  POWERS,
  type GameEvent,
  type Input,
  type Power,
  type Snapshot,
} from '../shared/game'

// Long-running acceptance check. The client can only see snapshots and send
// normal inputs. Instant target selection gives this bot a humanly unfair edge.
const url = process.argv[2] ?? 'http://127.0.0.1:3000'
const room = await new Client(url).create('kai', { solo: true, classic: true })
room.reconnection.enabled = false
let frame: Snapshot | undefined
let seq = 0
let first = 0
let wave = 0
let busyUntil = 0
let meleeHits = 0
room.onMessage<Snapshot>('snapshot', (s) => {
  frame = s
  if (s.phase !== 'playing') return
  first ||= performance.now()
  const stage = 1 + Math.floor((MATCH - s.left) / (20 * HZ))
  if (stage !== wave) {
    wave = stage
    console.log('Flut', wave, 'HP', s.players[0].hp, 'Besiegt', s.kills)
  }
})
room.onMessage<GameEvent>('event', (e) => {
  if (e.type === 'hit' && e.source === 'katana') meleeHits++
})
const started = performance.now()
room.send('ready')
const timer = setInterval(() => {
  if (!frame || frame.phase !== 'playing') return
  const p = frame.players[0]
  const target = frame.enemies.filter((e) => clear(p, e)).sort((a, b) => distance(a, p) - distance(b, p))[0]
  if (!target) return
  const range = distance(p, target)
  let power: Power | null = null
  if (seq >= busyUntil) {
    for (const k of ['cut', 'core', 'push', 'pull'] as const) {
      if (p.cooldowns[k] || p.energy < POWERS[k].cost || range > POWERS[k].range) continue
      power = k
      busyUntil = seq + POWERS[k].windup + 2
      break
    }
  }
  const melee = seq >= busyUntil && range <= 3
  if (melee) busyUntil = seq + 8
  room.send('input', {
    seq: ++seq,
    round: frame.round,
    yaw: Math.atan2(target.x - p.x, target.z - p.z),
    pitch: Math.max(-0.1, Math.min(0.94, (11 - range) / 12)),
    forward: 0,
    right: 0,
    dash: false,
    jump: false,
    melee,
    sprint: false,
    power,
  } satisfies Input)
}, 1000 / HZ)
try {
  while (performance.now() - started < 80000 && frame?.phase !== 'won' && frame?.phase !== 'lost')
    await new Promise((resolve) => setTimeout(resolve, 100))
  console.log(
    frame?.phase,
    'HP',
    frame?.players[0].hp,
    'Besiegt',
    frame?.kills,
    'Katana-Treffer',
    meleeHits,
    'Sekunden',
    (performance.now() - first) / 1000,
  )
  assert.equal(frame?.phase, 'won')
  assert.equal(frame.left, 0)
  assert.ok(frame.players[0].hp > 0 && frame.kills > 0 && wave === 3)
} finally {
  clearInterval(timer)
  await room.leave()
}
