import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clear, coreTarget, move, distance, walkable, HZ, type Input } from '../shared/game'

test('diagonal sprint is normalized and slides along the kiosk', () => {
  const pos = { x: 0, z: -5 }
  const input: Input = { right: 1, forward: 1, sprint: true, yaw: 0, pitch: 0,
    round: 1, seq: 1, cast: false, reload: false, fire: false }
  move(pos, input)
  assert.ok(Math.abs(distance(pos, {x: 0, z: -5}) - 7.5 / HZ) < 1e-6)
  for (let i = 1; i < HZ; i++) move(pos, input)
  assert.ok(pos.x > 5 && pos.z < -3 && walkable(pos))
})

test('placement stays on the visible quay and stops at thin obstacles', () => {
  const p = { x: 8, z: -4, yaw: Math.PI / 2, pitch: 0 }
  assert.ok(coreTarget(p).x < 10.35)
  assert.ok(!clear(p, { x: 16, z: -4 }))
  const open = { ...p, z: -8 }
  assert.ok(coreTarget(open).x <= 17.6)
  assert.ok(Math.abs(coreTarget({...open, pitch: Math.PI / 4}).x - 9.6) < 0.001)
})
