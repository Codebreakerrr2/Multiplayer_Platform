import { wallDistance } from '../server/shots'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Ray } from '@babylonjs/core/Culling/ray'
import { buildValley } from '../client/valley'
import { doors, platform, plots, ridges, allOpen, gateClearance } from '../shared/valley'
import { JUMP, GRAVITY } from '../shared/game'
import { armLength, EYE_HEIGHT, cameraReach, MAX_PITCH } from '../shared/camera'
import { openingTicks } from '../shared/survival'

const jump = JUMP ** 2 / (2 * GRAVITY)
const high = EYE_HEIGHT + jump + cameraReach(MAX_PITCH, 1) * Math.tan(MAX_PITCH)
test('Actual valley geometry blocks sight through every closed gate and above all district boundaries', () => {
  const engine = new NullEngine()
  try {
    const scene = new Scene(engine),
      paint = new ShaderMaterial('test', scene, 'test', {})
    const { gateMotion } = buildValley(scene, paint)
    const meshes = scene.meshes.filter((m) => m.material === paint)
    for (const m of meshes) m.computeWorldMatrix(true)
    function blocked(x: number, y: number, z: number, alongX: boolean, reach: number) {
      const origin = alongX ? new Vector3(x - reach, y, z) : new Vector3(x, y, z - reach)
      const ray = new Ray(origin, alongX ? Vector3.Right() : Vector3.Forward(), 2 * reach)
      return meshes.some((m) => m.isEnabled() && ray.intersectsMesh(m, true).hit)
    }
    const run = {
      wave: 1,
      started: 0,
      nextWave: 0,
      opened: 1,
      unlocked: Object.fromEntries(doors.map((g) => [g.id, 1])),
    }
    gateMotion(run, 1)
    for (const g of doors) {
      for (const y of [
        0.12,
        EYE_HEIGHT,
        EYE_HEIGHT + jump,
        gateClearance - 0.05,
        gateClearance + 0.05,
        6.2,
        high,
      ]) {
        for (const offset of [-3.88, -2.14, -0.91, 0.054, 2.77, 3.83]) {
          assert.ok(
            blocked(g.x + (g.alongX ? 0 : offset), y, g.z + (g.alongX ? offset : 0), g.alongX, 1.3),
            g.name + ' sight gap at ' + [offset, y],
          )
        }
      }
    }
    for (const [a, b, d, e] of [...ridges, ...plots.map((p) => p.rect)]) {
      const x = (a + b) / 2,
        z = platform + (d + e) / 2
      for (const y of [EYE_HEIGHT, high]) {
        assert.ok(blocked(x, y, z, true, (b - a) / 2 + 0.2), 'east-west gap at ' + [x, y, z])
        assert.ok(blocked(x, y, z, false, (e - d) / 2 + 0.2), 'north-south gap at ' + [x, y, z])
      }
    }
    gateMotion(run, openingTicks + 1)
    for (const g of doors) {
      assert.equal(blocked(g.x, EYE_HEIGHT, g.z, g.alongX, 1.3), false, g.name + ' still covered')
      assert.ok(blocked(g.x, gateClearance + 0.2, g.z, g.alongX, 1.3), g.name + ' lost its lintel')
    }
  } finally {
    engine.dispose()
  }
})
test('Sprint jumps cannot move the camera through a lintel, while a level view remains free', () => {
  for (const g of doors)
    for (const side of [-1, 1]) {
      const p = {
        x: g.x + (g.alongX ? side * 1.9 : 0),
        z: g.z + (g.alongX ? 0 : side * 1.9),
        y: jump,
        passages: allOpen,
      }
      const yaw = Math.atan2(p.x - g.x, p.z - g.z)
      assert.ok(armLength(p, yaw, MAX_PITCH, cameraReach(MAX_PITCH, 1)) < 1.9, g.name)
      assert.equal(armLength(p, yaw, 0, 3.8), 3.8, g.name)
      const direction = { x: g.alongX ? -side : 0, z: g.alongX ? 0 : -side, y: 0 }
      assert.equal(wallDistance({ ...p, y: EYE_HEIGHT }, direction, 3.8), 3.8, g.name)
      assert.ok(wallDistance({ ...p, y: gateClearance + 0.2 }, direction, 3.8) < 1.9, g.name)
    }
})
