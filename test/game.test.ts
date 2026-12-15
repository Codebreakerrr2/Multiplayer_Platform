import { test } from 'node:test'
import assert from 'node:assert/strict'
import { armLength, Boom, visibility } from '../client/camera'
import { BLOCKS, HZ, clear, coreTarget, move, distance, walkable, type Input } from '../shared/game'

test('diagonal sprint is normalized and slides along the kiosk', () => {
  const pos = { x: 0, z: -5, dashLeft: 0, dashYaw: 0, dashCooldown: 0 }
  const input: Input = {
    right: 1,
    forward: 1,
    sprint: true,
    yaw: 0,
    pitch: 0,
    round: 1,
    seq: 1,
    dash: false,
    power: null,
  }
  move(pos, input)
  assert.ok(Math.abs(distance(pos, { x: 0, z: -5 }) - 7.65 / HZ) < 1e-6)
  for (let n = 1; n < HZ; n++) move(pos, input)
  assert.ok(pos.x > 5 && pos.z < -3 && walkable(pos))
})

test('camera retracts at every face, eases out and leaves room above the hero', () => {
  const boom = new Boom()
  for (const b of BLOCKS) {
    const p = { x: b.x, z: b.z - b.hz - 0.41 }
    assert.ok(armLength(p, Math.PI, 0.2, 5) < 0.1)
    const view = boom.pose(p, Math.PI, 0.2, false, 0.016, 0)
    assert.ok(view.y > 5 && view.pitch <= 1.335 && clear(p, view, 0.32))
    assert.ok(distance(p, boom.pose(p, 0, 0.2, false, 0.016, 1)) < 2)
  }
  const open = boom.pose({ x: 0, z: -7 }, Math.PI / 2, 0.2, false, 1, 1)
  assert.ok(distance(open, { x: 0, z: -7 }) > 4.9)
})

test('placement stays on the visible quay and stops at thin obstacles', () => {
  const p = { x: 8, z: -4, yaw: Math.PI / 2, pitch: 0 }
  assert.ok(coreTarget(p).x < 10.35)
  assert.ok(!clear(p, { x: 16, z: -4 }))
  assert.ok(coreTarget({ ...p, z: -8 }).x <= 17.6)
  assert.ok(coreTarget({ ...p, z: -8, pitch: 0.85 }).x <= 10.01)
})

test('feet stay above the ability row as the camera slides against cover', () => {
  const boom = new Boom()
  for (const pitch of [-0.1, 0, 0.23, 0.7, 0.94]) {
    for (let i = 0; i < 60; i++) {
      const hero = { x: 0, z: -3.41 - i / 10 }
      const pose = boom.pose(hero, Math.PI, pitch, false, 0.016, i / 60)
      const footAngle = Math.atan2(pose.y, distance(hero, pose)) - pose.pitch
      const screen = 0.5 + (0.5 * Math.tan(footAngle)) / Math.tan(1.02 / 2)
      assert.ok(screen < 0.82)
    }
  }
})

test('only bodies between the camera and player fade', () => {
  const hero = { x: 1, z: 0 },
    camera = { x: 5, z: 0 }
  assert.ok(visibility({ x: 2, z: 0 }, hero, camera) < 0.25)
  for (const p of [
    { x: -1, z: 0 },
    { x: 7, z: 0 },
    { x: 3, z: -1 },
  ]) {
    assert.equal(visibility(p, hero, camera), 1)
  }
})
