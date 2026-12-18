import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { createHero } from '../client/hero'
import { Simulation } from '../server/simulation'
import { rageRules } from '../shared/game'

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
