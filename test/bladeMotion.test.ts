import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { createHero } from '../client/hero'
import { BladeAnimation, type Slash } from '../client/heroBlade'
import { bladeTrail } from '../client/bladeTrails'
import { Trails } from '../client/ribbons'
import { Tracks, Channel } from '../client/motionClips'
import { HZ, POWERS, SLASHES, SPRINT } from '../shared/game'

function rig(t: TestContext) {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const hero = createHero(scene, false)
  const mesh = hero.root.getChildMeshes().find((m) => m.skeleton)!
  const skeleton = mesh.skeleton!
  const bones = skeleton.bones
  // In the bind pose the most forward vertex weighted to the right glove is
  // the tip. Read the actual skinned geometry rather than another curve.
  const xyz = mesh.getVerticesData('position')!
  const joints = mesh.getVerticesData('matricesIndices')!
  const trail = new Trails(scene)
  const tip = new Vector3()
  for (let i = 0; i < xyz.length / 3; i++) {
    if (joints[4 * i] === 8 && xyz[3 * i + 2] > tip.z) tip.set(xyz[3 * i], xyz[3 * i + 1], xyz[3 * i + 2])
  }
  assert.ok(tip.z > 1)
  tip.subtractInPlace(bones[8].getAbsolutePosition())
  let time = 0
  t.after(() => {
    hero.dispose()
    scene.dispose()
    engine.dispose()
  })
  return {
    bones,
    trail,
    pose(move: Slash | 'cut' | null, ticks: number, dt: number, speed: number) {
      time += dt
      hero.root.position.z += dt * speed
      hero.update(time, dt, speed, move, ticks / HZ)
      skeleton.prepare(true)
      return Vector3.TransformCoordinates(tip, bones[8].getFinalMatrix())
    },
  }
}

function crest(trail: Trails, action: Slash | 'cut', range: number, time = 0) {
  const points: Vector3[] = []
  trail.point = (x, y, z) => {
    points.push(new Vector3(x, y, z))
  }
  trail.spark = trail.surface = () => {}
  bladeTrail(trail, action, time, range)
  // Three parallel ribbons. The middle one is centred over the blade.
  return points[(points.length * 2) / 3 - 1]
}

test('Die animierte Klinge kreuzt die Mitte der Lichtspur zur Serverzeit', (t) => {
  const { pose, trail } = rig(t)
  for (const fps of [30, 60, 120])
    for (const speed of [0, SPRINT]) {
      const dt = 1 / fps
      for (let i = 0; i < fps; i++) pose(null, 0, dt, speed)
      for (const [action, timing] of [
        ['slash1', SLASHES[1]],
        ['slash2', SLASHES[2]],
        ['slash3', SLASHES[3]],
        ['cut', { ...POWERS.cut, duration: 20 }],
      ] as const) {
        const contact = (timing.windup * fps) / HZ
        const trace: Vector3[] = []
        for (let f = 0; f < (timing.duration * fps) / HZ; f++)
          trace.push(pose(action, (f * HZ) / fps, dt, speed))
        const here = trace[contact]
        const before = trace[contact - fps / HZ],
          after = trace[contact + fps / HZ]
        const label = action + ' bei ' + fps + ' Hz und ' + speed + ' m/s'
        assert.ok(
          Vector3.Distance(here, crest(trail, action, timing.range)) < 0.32,
          label + ' am Kontaktpunkt',
        )
        const sweep = after.subtract(before).normalize()
        const light = crest(trail, action, timing.range, 1 / HZ)
          .subtract(crest(trail, action, timing.range, -1 / HZ))
          .normalize()
        assert.ok(Vector3.Dot(sweep, light) > 0.93, label + ' in Bewegungsrichtung')
        if (action === 'slash1')
          assert.ok(before.x > here.x && after.x < here.x && Math.abs(after.y - before.y) < 0.45, label)
        else if (action === 'slash3') assert.ok(before.y > here.y + 0.4 && after.y < here.y - 0.4, label)
        else assert.ok(before.x < here.x && after.x > here.x && before.y < after.y, label)
      }
    }
})

test('Kombowechsel übernehmen die vorige Pose und blenden nach Unterbrechung aus', () => {
  const blade = new BladeAnimation()
  const state = () => [blade.weight, blade.twist, blade.roll, blade.lean, blade.anticipation, blade.impact]
  for (const fps of [30, 60, 120]) {
    const dt = 1 / fps
    for (const [move, timing] of [
      ['slash1', SLASHES[1]],
      ['slash2', SLASHES[2]],
      ['slash3', SLASHES[3]],
      ['slash4', SLASHES[4]],
      ['slash5', SLASHES[5]],
      ['slash6', SLASHES[6]],
    ] as const) {
      const before = state()
      blade.sample(move, 0, dt)
      state().forEach((value, i) => assert.ok(Math.abs(value - before[i]) < 1e-5))
      for (let f = 1; f < (timing.duration * fps) / HZ; f++) {
        blade.sample(move, f * dt, dt)
        assert.ok(blade.weight >= 0 && blade.weight <= 1)
      }
    }
    const last = blade.weight
    blade.sample(null, 0, dt)
    assert.ok(blade.weight > 0 && blade.weight < last)
    for (let f = 1; f < 0.2 * fps; f++) blade.sample(null, f * dt, dt)
    assert.equal(blade.weight, 0)
  }
})

test('Die Oberarme blenden auf dem kürzesten Bogen in die Laufanimation zurück', (t) => {
  const { bones } = rig(t)
  const blade = new BladeAnimation()
  const track = new Tracks()
  let time = 0
  let previous: Quaternion | undefined
  for (const step of [1, 2, 3, 4, 5, 6, 7] as const) {
    const move = `slash${step}` as const
    for (let f = 0; f <= (SLASHES[step].duration + 8) * 4; f++) {
      time += 1 / 120
      track.sample('sprint', (time * 2.35) % 1)
      const source = track.arms[1],
        flex = track.values[Channel.RightElbow]
      blade.sample(move, f / 120, 1 / 120)
      blade.armPose(bones, 1, 0, flex, 0, 0, source)
      const right = bones[6].rotationQuaternion.clone()
      if (previous) assert.ok(Math.abs(Quaternion.Dot(previous, right)) > Math.cos(0.35))
      previous = right
      blade.armPose(bones, 1, 0, flex, 0, 0, source.scale(-1))
      assert.ok(Math.abs(Quaternion.Dot(right, bones[6].rotationQuaternion)) > 0.99999)
      const elbow = bones[7].rotationQuaternion.toEulerAngles().x
      assert.ok(elbow < -0.1 && elbow > -2.2)
    }
    assert.equal(blade.weight, 0)
    assert.ok(Math.abs(Quaternion.Dot(track.arms[1], bones[6].rotationQuaternion)) > 0.99999)
  }
})

test('Only the double jump turns the visual rig backwards and it straightens before landing', (t) => {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    hero = createHero(scene, 0)
  t.after(() => {
    hero.dispose()
    scene.dispose()
    engine.dispose()
  })
  const mesh = hero.root.getChildMeshes().find((m) => m.skeleton)!
  function sample(boostTicks: number) {
    hero.update(1, 1 / 60, 0, null, 0, {
      grounded: false,
      vy: 1,
      height: 2,
      forward: 0,
      right: 0,
      turn: 0,
      brake: 0,
      boostTicks,
    })
    hero.root.computeWorldMatrix(true)
    mesh.parent!.computeWorldMatrix(true)
    const world = mesh.computeWorldMatrix(true)
    assert.equal(hero.root.rotation.x, 0)
    return Vector3.TransformNormal(Vector3.Up(), world).normalize()
  }
  assert.ok(sample(0).y > 0.99)
  assert.ok(sample(6).z < -0.7)
  assert.ok(sample(1 + 0.55 * HZ / 2).y < -0.999)
  assert.ok(sample(18).y > 0.99)
})
