import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { collectLoot, dropLoot, dropRules, rollLoot } from '../server/loot'
import { applyProgress, expireProgress } from '../server/progression'
import { eligible } from '../shared/progression'
import { distance, walkable } from '../shared/game'
import { budgets } from '../shared/survival'
function start(duo = false) {
  const sim = new Simulation(!duo, false, false, true)
  for (const id of duo ? ['a', 'b'] : ['a']) {
    sim.add(id)
    sim.ready(id)
  }
  sim.state.run!.freeLevelCards = true
  const s = sim.state,
    r = s.run!,
    d = r.director!,
    [p, q] = s.players
  return { sim, s, p, q, r, d }
}
test('Drop thresholds match wave budgets, ordered rarity, no-drop outcome and bounded lifetime', () => {
  for (let i = 0; i < budgets.length; i++) {
    const counts = { heal: 0, ammo: 0, spark: 0, rune: 0 }
    for (let k = 0; k < 100000; k++) {
      const kind = rollLoot(i + 1, (k + 0.5) / 100000)
      if (kind) counts[kind]++
    }
    for (const kind of Object.keys(counts) as (keyof typeof counts)[])
      assert.equal(counts[kind], Math.round(dropRules.chance[i] * 1000 * dropRules.weights[kind]))
  }
  const { s, r } = start()
  for (const e of s.enemies) dropLoot(s, e, 0)
  assert.equal(r.loot!.length, 6)
  assert.equal(new Set(r.loot!.map((e) => e.id)).size, 6)
  assert.ok(r.loot!.every((e) => walkable(e)))
  s.tick += dropRules.lifetime
  collectLoot(s)
  assert.equal(r.loot!.length, 0)
  dropLoot(s, s.enemies[0], 0)
  assert.equal(r.loot!.length, 0)
})
test('Shared pickups skip full players, clamp healing, replenish only the current gun and clear cooldowns once', () => {
  const { s, r, p, q } = start(true)
  q.x = p.x
  q.z = p.z
  const item = { x: p.x, y: p.y, z: p.z, id: 123, expires: 500 }
  r.loot = [{ ...item, kind: 'heal' }]
  collectLoot(s)
  assert.equal(r.loot.length, 1)
  p.wallet!.heart = true
  p.hp = 113
  q.hp = 20
  collectLoot(s)
  collectLoot(s)
  assert.equal(p.hp, 150)
  assert.equal(q.hp, 20)
  s.tick += 7
  r.loot = [{ ...item, id: 124, kind: 'ammo' }]
  p.weapon = 'pistol'
  p.ammo.pistol.reserve = 60
  collectLoot(s)
  assert.equal(r.loot.length, 1)
  p.ammo.pistol.reserve = 2
  collectLoot(s)
  assert.equal(p.ammo.pistol.reserve, 60)
  s.tick += 7
  r.loot = [{ ...item, id: 125, kind: 'spark' }]
  p.energy = 3
  p.cooldowns.core = 100
  collectLoot(s)
  assert.equal(p.energy, 100)
  assert.equal(p.cooldowns.core, 0)
})
test('A rune needs a legal card choice and preserves an overlapping level-up', () => {
  const { sim, s, r, p, d } = start()
  r.loot = [{ x: p.x, y: p.y, z: p.z, id: 678, kind: 'rune', expires: 500 }]
  collectLoot(s)
  const pr = p.progress!,
    draft = pr.draft!
  assert.ok(draft.rune && draft.choices.every((c) => eligible(pr, c)))
  assert.equal(sim['hurt'](p, 50), false)
  applyProgress(pr, { kind: 'pick', card: 'black', level: draft.level }, s.tick)
  assert.deepEqual(pr.owned, [])
  s.enemies = []
  d.queued = 0
  d.defeated = d.spawned = d.budget
  sim.step()
  assert.equal(pr.pendingLevel, 2)
  applyProgress(pr, { kind: 'pick', card: draft.choices[0], level: draft.level }, s.tick)
  expireProgress(pr, s.tick)
  assert.equal(pr.owned.length, 1)
  assert.equal(pr.draft!.level, 2)
  assert.ok(!pr.draft!.choices.includes(draft.choices[0]))
})
test('A wave heals once, respects Titanherz and cannot rescue a wiped party', () => {
  for (const wiped of [false, true]) {
    const { sim, s, d, p, q } = start(true)
    p.hp = wiped ? 0 : 1
    q.hp = wiped ? 0 : 20
    q.wallet!.heart = true
    s.enemies = []
    d.queued = 0
    d.defeated = d.spawned = d.budget
    sim.step()
    if (wiped) {
      assert.equal(s.phase, 'lost')
      assert.equal(p.hp, 0)
      continue
    }
    assert.equal(p.hp, 100)
    assert.equal(q.hp, 150)
    p.hp = 44
    sim.step()
    assert.equal(p.hp, 44)
  }
})
test('Emergence reserves a slot and blocks damage until the torso appears, then allows a kill before pursuit', () => {
  const { sim, s, d, p } = start()
  assert.ok(s.enemies.every((e) => walkable(e) && distance(e, p) > 6))
  const e = s.enemies[0],
    x = e.x,
    z = e.z
  s.enemies = [e]
  d.queued = 0
  d.defeated = d.budget - 1
  d.spawned = d.budget
  sim['damage'](e, p.id, 'arc', 999, 0)
  assert.equal(e.hp, 95)
  while (e.rise?.hidden) sim.step()
  assert.equal(d.spawning, 1)
  assert.equal(d.active, 0)
  assert.equal(s.run!.nextWave, 0)
  assert.equal(e.x, x)
  assert.equal(e.z, z)
  assert.ok(!e.attacking)
  sim['damage'](e, p.id, 'arc', 999, 0)
  sim.step()
  assert.equal(d.spawning, 0)
  assert.ok(s.run!.nextWave)
})

test('Four-player director counts each underground, active and defeated enemy exactly once', () => {
  const sim = new Simulation(false, false, false, true)
  for (const id of ['a', 'b', 'c', 'd']) sim.add(id)
  for (const id of ['a', 'b', 'c', 'd']) sim.ready(id)
  const s = sim.state
  s.enemies = []
  s.run!.wave = 2
  s.run!.nextWave = s.tick + 1
  sim.step()
  const d = s.run!.director!
  const runner = s.enemies.find((e) => e.kind === 'runner')!,
    heavy = s.enemies.find((e) => e.kind === 'heavy')!
  assert.ok(runner.rise!.end - runner.rise!.start < heavy.rise!.end - heavy.rise!.start)
  const end = heavy.rise!.end
  const first = { ...heavy }
  while (s.tick < end) {
    assert.ok(!heavy.attacking && !heavy.leaping)
    assert.equal(distance(first, heavy), 0)
    assert.equal(d.alive, d.spawning! + d.active!)
    assert.equal(d.budget, d.alive + d.queued + d.defeated)
    assert.ok(d.alive <= d.cap)
    sim.step()
  }
  assert.equal(heavy.rise, undefined)
  assert.ok(runner.travel! > 0)
})
