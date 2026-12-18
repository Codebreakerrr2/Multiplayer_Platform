import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { createHero } from '../client/hero'
import { Simulation } from '../server/simulation'
import { HZ, fireFist, rageRules } from '../shared/game'

test('Rage aura follows only the enraged avatar and clears on expiry or reuse', (t) => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => engine.dispose())
  const sim = new Simulation(false, false, false, true)
  for (const id of ['one', 'two']) {
    sim.add(id)
    sim.ready(id)
  }
  const [a, b] = sim.state.players
  const owner = createHero(scene, 0)
  const ally = createHero(scene, 1)
  const aura = (hero: typeof owner) =>
    hero.root.getChildMeshes().find((mesh) => mesh.name === 'Rage · Sternenfeuer')!
  const initial = scene.meshes.length
  a.rageTicks = rageRules.duration
  owner.arm(a, 0, 1 / 30, null)
  ally.arm(b, 0, 1 / 30, null)
  assert.ok(aura(owner).isEnabled())
  assert.ok(!aura(ally).isEnabled())
  delete a.rageTicks
  owner.arm(a, 0, 1 / 30, null)
  assert.ok(!aura(owner).isEnabled())
  b.rageTicks = 5
  ally.arm(b, 0, 1 / 30, null)
  assert.ok(aura(ally).isEnabled())
  ally.reset()
  assert.ok(!aura(ally).isEnabled())
  assert.equal(scene.meshes.length, initial)
})

test('Rage steps into four punches, keeps a planted support foot and returns to guard', (t) => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => engine.dispose())
  const sim = new Simulation(true, false, false, true)
  sim.add('one')
  sim.ready('one')
  const p = sim.state.players[0]
  const hero = createHero(scene, 0)
  const skeleton = scene.skeletons[0]
  const frames = Array.from({ length: 78 }, (_, i) => {
    const j = i - 35
    const step = 1 + (Math.floor(j / fireFist.recovery) % 2)
    p.rageTicks = rageRules.duration - i
    if (j >= 0 && j < fireFist.recovery * 4) {
      if (j % fireFist.recovery === 0) hero.punch(step, false)
      if (j % fireFist.recovery === fireFist.windup) hero.punch(step, true)
    }
    hero.update(i / HZ, 1 / HZ, 0, null, 0, {
      grounded: true,
      vy: 0,
      turn: 0,
      brake: 0,
      forward: 0,
      right: 0,
      boxing: true,
      rageAge: i / HZ,
    })
    hero.arm(p, 0, 1 / HZ, null)
    skeleton.computeAbsoluteMatrices(true)
    const point = (index: number) => skeleton.bones[index].getAbsolutePosition().clone()
    return {
      hip: point(0),
      left: point(5),
      right: point(8),
      feet: [point(11), point(14)],
      trail: hero.knuckle(),
    }
  })
  assert.ok(frames[9].hip.y < frames[0].hip.y - 0.17)
  assert.ok(frames[16].right.x - frames[16].left.x > 1.1)
  for (let strike = 0; strike < 4; strike++) {
    const start = 35 + fireFist.recovery * strike
    const lead = strike % 2,
      support = 1 - lead
    const origin = frames[start].feet[lead]
    assert.ok(frames[start + 2].feet[lead].y > origin.y + 0.09)
    assert.ok(frames[start + 3].feet[lead].z > origin.z + 0.1)
    assert.ok(frames[start + 7].feet[lead].y > origin.y + 0.08)
    assert.ok(frames[start + fireFist.recovery].feet[lead].subtract(origin).length() < 0.008)
    for (const frame of frames.slice(start, start + fireFist.recovery))
      assert.ok(frame.feet[support].subtract(frames[0].feet[support]).length() < 0.008)
  }
  assert.ok(frames[56].feet[0].x < frames[53].feet[0].x - 0.16)
  assert.ok(frames[37].left.z > 0.7 && frames[46].right.z > 0.75)
  assert.ok(frames[56].left.x - frames[54].left.x > 0.95)
  assert.ok(frames[65].right.y - frames[63].right.y > 0.85)
  assert.ok(frames[65].trail && !frames[77].trail)
})

test('Rage sprint pumps both fists on opposite strides and folds back into guard', (t) => {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  t.after(() => engine.dispose())
  const sim = new Simulation(true, false, false, true)
  sim.add('one')
  sim.ready('one')
  const p = sim.state.players[0]
  const hero = createHero(scene, 0)
  const skeleton = scene.skeletons[0]
  const reach: number[] = []
  p.rageTicks = 160
  for (let i = 0; i < 95; i++) {
    const speed = i < 75 ? 9 : 0
    hero.root.position.z += speed / HZ
    hero.update(i / HZ, 1 / HZ, speed, null, 0, {
      grounded: true,
      vy: 0,
      turn: 0,
      brake: 0,
      forward: 1,
      right: 0,
      boxing: true,
      rageAge: 2 + i / HZ,
    })
    hero.arm(p, 0, 1 / HZ, null)
    skeleton.computeAbsoluteMatrices(true)
    const [left, right] = [5, 8].map((n) => skeleton.bones[n].getAbsolutePosition().z)
    if (i > 10 && speed) reach.push(left - right)
    if (i === 94) assert.ok(Math.abs(left - right) < 0.2)
  }
  assert.ok(Math.max(...reach) > 0.65 && Math.min(...reach) < -0.65)
  assert.ok(reach.filter((v, i) => v > 0 && reach[i - 1] < 0).length >= 3)
})
