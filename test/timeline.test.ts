import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Prediction, Timeline, blend } from '../client/timeline'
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
    power: null,
  }
  local.push(input)
  local.push({ ...input, seq: 2 })
  const corrected = { ...player, x: -3, ack: 1 }
  local.reconcile(corrected)
  assert.equal(local.position.x, -2.745)
  assert.equal(local.sample(input, 0.5).x, -2.6175)
  assert.equal(local.position.x, -2.745)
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
  const middle = blend({ x: 0, z: 0, yaw: 3 }, { x: 1, z: 2, yaw: -3 }, 0.5)
  assert.equal(middle.x, 0.5)
  assert.ok(Math.abs(middle.yaw - Math.PI) < 1e-8)
})
