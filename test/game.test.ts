import { EYE_HEIGHT } from '../shared/camera'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { armLength, Boom, visibility } from '../client/camera'
import { atRest, BLOCKS, HZ, clear, coreTarget, move, distance, walkable, type Input } from '../shared/game'

test('diagonal sprint is normalized and slides along the freight hall', () => {
  const pos = atRest(-1, 0)
  const input: Input = {
    right: 1,
    forward: 1,
    sprint: true,
    yaw: 0,
    pitch: 0,
    round: 1,
    seq: 1,
    dash: false,
    jump: false,
    melee: false,
    power: null,
  }
  move(pos, input)
  assert.ok(Math.abs(distance(pos, { x: -1, z: 0 }) - 54 / (HZ * HZ)) < 1e-6)
  for (let n = 1; n < 18; n++) move(pos, input)
  assert.ok(pos.x > 2.45 && pos.z < 2.61 && walkable(pos))
})

test('camera retracts at every face, eases out and preserves mouse pitch', () => {
  const boom = new Boom()
  for (const b of BLOCKS.filter((b) => b.height > 0 && b.z === 3.275)) {
    const p = { x: b.x, z: b.z - b.hz - 0.41 }
    assert.ok(armLength(p, Math.PI, 0.2, 5) < 0.1)
    const view = boom.pose(p, Math.PI, 0.2, false, 0.016, 0)
    assert.ok(view.y < EYE_HEIGHT + 0.02 && view.pitch === 0.2 && clear(p, view, 0.32))
    assert.ok(distance(p, boom.pose(p, 0, 0.2, false, 0.016, 1)) < 2)
  }
  const open = boom.pose({ x: 0, z: -7 }, Math.PI / 2, 0.2, false, 1, 1)
  assert.ok(distance(open, { x: 0, z: -7 }) > 4.9)
})

test('placement stays on the visible quay and stops at thin obstacles', () => {
  const p = { x: 14, z: -4, yaw: Math.PI / 2, pitch: 0 }
  assert.ok(coreTarget(p).x < 15.8)
  assert.ok(!clear(p, { x: 16, z: -4 }))
  assert.ok(coreTarget({ ...p, z: -8 }).x <= 21.6)
  assert.ok(coreTarget({ ...p, z: -8, pitch: 0.85 }).x <= 16.01)
})

test('wall, floor and sprint change distance without moving the reticle off the shot ray', () => {
  const boom = new Boom()
  for (const pitch of [-1.42, -1.1, -0.5, 0, 0.23, 0.94]) {
    for (let i = 0; i < 60; i++) {
      const hero = atRest(0, 2.59 - i / 10)
      const pose = boom.pose(hero, Math.PI, pitch, i % 2 === 0, 0.016, i / 60)
      assert.equal(pose.pitch, pitch)
      assert.ok(Math.abs(pose.y - distance(hero, pose) * Math.tan(pitch) - hero.y - EYE_HEIGHT) < 1e-6)
      assert.ok(pose.y >= 0.269)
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
