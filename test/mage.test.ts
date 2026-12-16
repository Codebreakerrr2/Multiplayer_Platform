import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { budgets, waves } from '../shared/survival'
import { type Power } from '../shared/game'
import { fireball, type SpellKind } from '../shared/magic'
function setup(duo = false) {
  const sim = new Simulation(!duo, false, false, true)
  for (const id of duo ? ['a', 'b'] : ['a']) {
    sim.add(id)
    sim.ready(id)
  }
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.director!.next = 1e5
  s.players.forEach((v, i) => Object.assign(v, { x: 73, z: -65 + i * 2 }))
  const e = sim['spawn'](79, -65, 'fireMage')
  const b = sim['brains'].get(e.id)!
  b.recovery = 0
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) sim.step()
  }
  return { sim, s, p, e, b, advance }
}
test('The mage enters the existing wave budgets in wave four', () => {
  assert.deepEqual(budgets, [30, 90, 270, 810, 2430])
  for (let i = 0; i < waves.length; i++) assert.equal(waves[i].includes('fireMage'), i >= 3)
  for (const wave of [3, 4, 5]) {
    const { sim, s } = setup()
    s.enemies = []
    const d = s.run!.director!
    s.run!.wave = wave
    d.budget = budgets[wave - 1]
    d.spawned = wave === 5 ? 26 : 54
    d.next = 0
    d.queued = d.budget - d.spawned
    sim.step()
    assert.equal(
      s.enemies.some((e) => e.kind === 'fireMage'),
      wave >= 4,
    )
    assert.equal(d.spawned + d.queued, d.budget)
  }
})
test('All three spells lock at windup, warn before damage and allow a sidestep', () => {
  for (const [i, kind] of (['bolt', 'eruption', 'wall'] as SpellKind[]).entries()) {
    for (const dodge of [true, false]) {
      const { s, p, e, b, advance } = setup()
      b.pattern = i
      advance(1)
      const a = e.spell!
      assert.equal(a.kind, kind)
      assert.equal(p.hp, 100)
      if (dodge) p.x -= 3.4
      advance(a.release - s.tick - 1)
      assert.equal(p.hp, 100)
      advance(1)
      assert.equal(s.spells?.[0].kind, kind)
      assert.equal(a.to.x, 73)
      if (kind === 'bolt') {
        const q = fireball(a, a.release + 2)
        assert.ok(q.x < a.from.x && q.x > a.to.x)
      }
      advance(kind === 'wall' ? 14 : a.end - s.tick + 1)
      assert.equal(p.hp, dodge ? 100 : [76, 66, 88][i])
    }
  }
})
test('Push, pull, cut and lightning interrupt a mage before release', () => {
  for (const power of ['push', 'pull', 'cut', 'lightning'] as Power[]) {
    const { sim, s, p, e, advance } = setup()
    advance(1)
    assert.ok(e.spell)
    if (power !== 'push') {
      p.progress!.owned.push(power)
      p.progress!.slots[0] = power
    }
    sim.input(p.id, {
      round: s.round,
      seq: 1,
      yaw: Math.PI / 2,
      pitch: 0.08,
      sprint: false,
      jump: false,
      dash: false,
      forward: 0,
      right: 0,
      power,
      melee: false,
    })
    advance(14)
    assert.equal(e.spell, undefined)
    assert.ok(e.hp < 142)
    advance(21)
    assert.equal(s.spells?.length ?? 0, 0)
  }
})
test('A cooperative caster changes targets, moves between casts and resists burns', () => {
  const { s, p, e, advance, sim } = setup(true)
  advance(1)
  assert.equal(e.spell!.to.z, p.z)
  const start = e.z
  advance(84)
  assert.notEqual(start, e.z)
  assert.equal(e.spell!.to.z, s.players[1].z)
  const hp = e.hp
  sim['damage'](e, p.id, 'fire', 54, 0)
  assert.equal(hp - e.hp, 23)
})
