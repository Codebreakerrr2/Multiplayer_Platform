import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { guardians } from '../client/guardian'
import { Simulation } from '../server/simulation'

test('Guardian eyes face the player heading even when the shoulders turn to attack', (t) => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => engine.dispose())
  const spirits = guardians(scene)
  const sim = new Simulation(true, false, false, true)
  sim.add('one')
  sim.ready('one')
  const p = sim.state.players[0]
  p.guardian = { until: 360, ready: 1050, strike: 120 }
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    for (const tick of [90, 120, 124]) {
      spirits.begin()
      spirits.pose(p, p, yaw, tick)
      spirits.end()
      const head = scene.getMeshByName('Wächterschädel')!
      const matrix = head.computeWorldMatrix(true)
      const points = head.getVerticesData('position')!
      const color = head.getVerticesData('color')!
      const aim = new Vector3(Math.sin(yaw), 0, Math.cos(yaw))
      let eyes = 0
      for (let i = 0; i < points.length / 3; i++) {
        if (color[i * 4] !== 8) continue
        const local = Vector3.FromArray(points, i * 3)
        const offset = Vector3.TransformNormal(local, matrix)
        assert.ok(Vector3.Dot(offset, aim) > 0.3)
        eyes++
      }
      assert.ok(eyes > 0)
    }
  }
})
test('Guardian bends its elbow and swings the gripped sword without stretching either bone', (t) => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => engine.dispose())
  const spirits = guardians(scene)
  const sim = new Simulation(true, false, false, true)
  sim.add('one')
  sim.ready('one')
  const p = sim.state.players[0]
  p.guardian = { until: 360, ready: 1050, strike: 120 }
  const point = (name: string) => {
    const node = scene.getTransformNodeByName(name)!
    node.computeWorldMatrix(true)
    return node.getAbsolutePosition().clone()
  }
  const poses = [110, 117.5, 120, 124, 132].map((tick) => {
    spirits.begin()
    spirits.pose(p, p, 0, tick)
    spirits.end()
    const shoulder = point('Oberarm'),
      elbow = point('Ellbogen'),
      hand = point('Handgelenk')
    assert.ok(Math.abs(Vector3.Distance(shoulder, elbow) - 1.3) < 0.001)
    assert.ok(Math.abs(Vector3.Distance(elbow, hand) - 1.26) < 0.001)
    return { hand: hand.subtract(point('Glutwächter')), elbow }
  })
  assert.ok(poses[1].hand.y - poses[0].hand.y > 0.7)
  assert.ok(poses[0].hand.x - poses[3].hand.x > 1.4)
  assert.ok(Vector3.Distance(poses[0].elbow, poses[2].elbow) > 0.3)
  assert.ok(Vector3.Distance(poses[0].hand, poses[4].hand) < 0.01)
})
