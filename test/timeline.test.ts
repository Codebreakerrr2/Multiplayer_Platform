import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Prediction, Timeline, blend, blendPlayer } from '../client/timeline'
import { HZ, type Input, type Snapshot } from '../shared/game'
import { Simulation } from '../server/simulation'

test('local camera replays only unacknowledged movement after a correction', () => {
  const local = new Prediction()
  const sim = new Simulation()
  sim.add('me')
  const player = sim.state.players[0]
  local.reconcile(player)
  const input: Input = {
    round: 1,
    seq: 1,
    right: 1,
    forward: 0,
    yaw: 0,
    pitch: 0,
    sprint: true,
    dash: false,
    jump: false,
    melee: false,
    power: null,
  }
  local.push(input)
  local.push({ ...input, seq: 2 })
  const corrected = { ...player, x: -3, ack: 1 }
  local.reconcile(corrected)
  assert.equal(local.position.x, -2.94)
  assert.equal(local.sample(input, 0.5).x, -2.88)
  assert.equal(local.position.x, -2.94)
  local.reconcile({ ...corrected, hp: 0 })
  assert.equal(local.position.x, -3)
})

test('interpolation moves forward, stops at the last packet and takes the short rotation', () => {
  const timeline = new Timeline()
  const state: Snapshot = new Simulation().state
  for (const tick of [0, 2, 4, 6]) timeline.push({ ...state, tick })
  let last = -Infinity
  for (let frame = 0; frame < 60; frame++) {
    const { a, b, alpha } = timeline.sample(0.5 / HZ)
    const at = a.tick + alpha * (b.tick - a.tick)
    assert.ok(at >= last && at <= 6)
    last = at
  }
  assert.equal(last, 6)
  const middle = blend({ x: 0, y: 0, z: 0, yaw: 3 }, { x: 1, y: 1.6, z: 2, yaw: -3 }, 0.5)
  assert.equal(middle.x, 0.5)
  assert.equal(middle.y, 0.8)
  assert.ok(Math.abs(middle.yaw - Math.PI) < 1e-8)
})

test('Die Partnerpose interpoliert Höhe und Geschwindigkeit ohne den Serverzustand zu ändern', () => {
  const sim = new Simulation()
  sim.add('a')
  const p = sim.state.players[0]
  const halfway = blendPlayer(p, { ...p, y: 1, vy: 6, vx: -4, vz: 3 }, 0.5)
  assert.deepEqual([halfway.y, halfway.vy, halfway.vx, halfway.vz], [0.5, 3, -2, 1.5])
  assert.deepEqual([p.y, p.vy, p.vx, p.vz], [0, 0, 0, 0])
})
