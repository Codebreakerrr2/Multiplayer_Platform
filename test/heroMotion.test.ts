import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Prediction } from '../client/timeline'
import { createHero } from '../client/hero'
import { atRest, DASH_TICKS, groundAt, HZ, RUN, SPRINT } from '../shared/game'
import { WALKWAY } from '../shared/level'

const rates = [30, 60, 120]

function rig(t: TestContext) {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const hero = createHero(scene, false)
  const mesh = hero.root.getChildMeshes().find((m) => m.skeleton)!
  const skeleton = mesh.skeleton!
  const xyz = mesh.getVerticesData('position')!
  const joints = mesh.getVerticesData('matricesIndices')!
  const weights = mesh.getVerticesData('matricesWeights')!
  // Measure the rendered soles, independently of the IK solver's targets.
  // Choose the first bottom vertex fully bound to each boot (near its centre).
  const boots = [11, 14].map((joint) => {
    for (let i = 0; i < xyz.length / 3; i++) {
      if (joints[i * 4] === joint && weights[i * 4] === 1 && xyz[i * 3 + 1] < 0.005)
        return { joint, vertex: Vector3.FromArray(xyz, i * 3) }
    }
    throw new Error('Keine Sohle für Gelenk ' + joint)
  })
  t.after(() => {
    hero.dispose()
    scene.dispose()
    engine.dispose()
  })
  let time = 0
  return {
    reset: hero.reset,
    pose(
      fps: number,
      speed: number,
      x: number,
      z: number,
      height = 0,
      vy = 0,
      dash: number | null = null,
      brake = 0,
      grounded = true,
    ) {
      hero.root.position.set(x, groundAt(x, z) + height, z)
      hero.root.rotation.y = Math.PI / 2
      time += 1 / fps
      hero.update(time, 1 / fps, speed, dash === null ? null : 'dash', dash ?? 0, {
        grounded,
        vy,
        height,
        forward: speed > 0.25 ? 1 : 0,
        right: 0,
        turn: 0,
        brake,
      })
      hero.root.computeWorldMatrix(true)
      const world = mesh.computeWorldMatrix(true)
      skeleton.prepare(true)
      const skin = skeleton.getTransformMatrices(mesh)
      const soles = boots.map(({ joint, vertex }) => {
        const local = Vector3.TransformCoordinates(vertex, Matrix.FromArray(skin, 16 * joint))
        return Vector3.TransformCoordinates(local, world)
      })
      const hip = skeleton.bones[0].getAbsolutePosition(mesh)
      return { soles, hip, step: hero.step?.clone(), ninja: hero.ninja }
    },
  }
}

test('Die Stützsohle steht beim Gehen, Laufen und Sprinten auf beiden Rampen und dem Laufweg still', (t) => {
  const { reset, pose } = rig(t)
  const w = WALKWAY,
    z = (w.near + w.far) / 2
  for (const fps of rates)
    for (const speed of [1.5, RUN, SPRINT]) {
      reset()
      const label = speed + ' m/s bei ' + fps + ' Hz'
      const dx = speed / fps
      let previous: Vector3 | undefined,
        foot = -1,
        start = 0,
        drift = 0,
        clearance = 0
      const samples = [0, 0, 0]
      for (let f = 0; f * dx < 36; f++) {
        const x = -18 + f * dx
        const { soles, step } = pose(fps, speed, x, z)
        if (step) {
          const index = Vector3.Distance(step, soles[0]) < Vector3.Distance(step, soles[1]) ? 0 : 1
          assert.notEqual(index, foot, label + ' wechselt den Fuß')
          foot = index
          previous = soles[foot]
          start = x
          assert.ok(Vector3.Distance(previous, step) < 0.1, label + ' Schritt am Fuß')
          continue
        }
        // Walk supports 60 cm, faster strides 72 cm. Reserve a frame for the
        // unknown instant of heel strike between two successive samples.
        if (!previous || x - start + dx > (speed < RUN ? 0.6 : 0.72) + 1e-6) continue
        const p = soles[foot]
        const floor = groundAt(p.x, p.z)
        const surface = floor > 0 && floor < w.height ? (p.x < w.left ? 0 : 2) : 1
        samples[surface]++
        drift = Math.max(drift, Vector3.Distance(previous, p))
        clearance = Math.max(clearance, Math.abs(p.y - floor))
        previous = p
      }
      assert.ok(
        samples.every((n) => n > 0),
        label + ' Messungen bergauf, eben und bergab ' + samples,
      )
      assert.ok(drift < 0.001, label + ' maximale Drift ' + drift + ' m')
      assert.ok(clearance < 0.015, label + ' Bodenabstand ' + clearance + ' m')
      t.diagnostic(label + ' maximale Drift ' + (drift * 1000).toFixed(4) + ' mm')
    }
})

test('Sprintstart, Abbremsen, Landung und Dash führen wieder in einen stabilen Stand', (t) => {
  const { reset, pose } = rig(t)
  for (const fps of rates)
    for (const mode of ['sprint', 'jump', 'dash', 'sprintJump']) {
      reset()
      const label = mode + ' bei ' + fps + ' Hz'
      const prediction = new Prediction()
      prediction.position = atRest(-12, -7.15)
      const p = prediction.position
      let last = pose(fps, 0, p.x, p.z)
      const stance = last.soles[0].x - last.soles[1].x
      assert.ok(stance > 0.22 && stance < 0.35, label + ' Standbreite nach Reset')
      let lastX = p.x,
        maxStride = 0,
        landing = 1,
        grounded = true
      let speed = 0,
        brake = 0,
        land = 0,
        steps = 0,
        ninja = 0,
        high = 0,
        low = 1,
        exitSlip = 0
      const frames = fps / HZ
      for (let tick = -25; tick < 60; tick++) {
        const input = {
          seq: tick + 26,
          round: 0,
          yaw: Math.PI / 2,
          pitch: 0,
          right: 0,
          forward:
            (mode === 'sprint' && tick >= 0 && tick < 28) || (mode === 'sprintJump' && tick < 7) ? 1 : 0,
          sprint: true,
          jump: (mode === 'jump' || mode === 'sprintJump') && tick === 0,
          dash: mode === 'dash' && tick === 0,
          melee: false,
          power: null,
        }
        for (let f = 0; f < frames; f++) {
          const frame = prediction.sample(input, f / frames)
          const age = (tick + f / frames) / HZ
          const current = frame.vx
          if (current < speed - 0.3 && !frame.dashLeft)
            brake = Math.max(brake, Math.min(1, (speed - current) / 2))
          const touchdown = !grounded && frame.grounded
          if (touchdown) land = 1
          grounded = frame.grounded
          const dash = mode === 'dash' && age >= 0 && age < 0.65 ? age : null
          const { x, z, y, vy } = frame
          const sample = pose(fps, current, x, z, y, vy, dash, brake, grounded)
          for (const [k, sole] of sample.soles.entries()) {
            const dx = Math.abs(sole.x - x - (last.soles[k].x - lastX))
            if (touchdown) {
              assert.ok(dx * fps < 5, label + ' Fußversatz bei Landung ' + dx + ' m')
              assert.ok(Math.abs(sole.y) < 0.01, label + ' voller Bodenkontakt bei Landung')
            }
            maxStride = Math.max(maxStride, dx)
          }
          lastX = x
          if (land > 0) landing = Math.min(landing, sample.hip.y)
          if (sample.step) {
            assert.ok(
              grounded && (dash === null || age >= DASH_TICKS / HZ),
              label + ' Schritt ohne Bodenkontakt',
            )
            steps++
          }
          high = Math.max(high, sample.hip.y)
          low = Math.min(low, sample.hip.y)
          ninja = Math.max(ninja, sample.ninja)
          if (tick > 50)
            for (const [k, sole] of sample.soles.entries()) {
              exitSlip = Math.max(exitSlip, Vector3.Distance(last.soles[k], sole))
              assert.ok(Math.abs(sole.y) < 0.01, label + ' Sohle am Boden')
            }
          last = sample
          speed = current
          brake = Math.max(0, brake - 5.6 / fps)
          land = Math.max(0, land - 4.8 / fps)
        }
        prediction.push(input)
      }
      // A swinging boot can overtake the body. Bound its local speed so a
      // discontinuous jump cannot hide between high-refresh frames.
      assert.ok(maxStride * fps < 3 * SPRINT, label + ' Sprung der Sohle um ' + maxStride + ' m')
      if (mode === 'sprint') assert.ok(ninja > 0.95 && steps >= 3, label + ' Sprintpose und Schritte')
      if (mode === 'jump' || mode === 'sprintJump')
        assert.ok(high > 2.3 && landing < 0.8, label + ' Sprung und Abfedern')
      if (mode === 'dash') assert.ok(low < 0.8 && ninja < 0.1, label + ' abgesenkte Dashpose')
      assert.ok(last.ninja === 0 && last.hip.y > 0.8 && exitSlip < 0.001, label + ' ruhiger Stand')
    }
})
