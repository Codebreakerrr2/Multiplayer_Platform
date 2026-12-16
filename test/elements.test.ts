import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { chainTargets, shock } from '../server/elements'
import { applyProgress } from '../server/progression'
import { POWERS, type Power } from '../shared/game'
import { type CardId } from '../shared/progression'

function arena() {
  const sim = new Simulation(true, false, false, true)
  sim.add('one')
  sim.ready('one')
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.director!.next = 10000
  Object.assign(p, { x: 73, z: -66 })
  for (let i = 0; i < 9; i++) sim['spawn'](78 + Math.floor(i / 3) * 1.6, -66 + ((i % 3) - 1) * 1.6, 'driver')
  return { sim, s, p }
}
function cast(sim: Simulation, power: Power, cards: CardId[] = []) {
  const p = sim.state.players[0]
  p.progress!.owned.push(...cards)
  if (power !== 'push') p.progress!.slots[0] = power
  sim.input(p.id, {
    round: sim.state.round,
    seq: p.ack + 1,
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
  return Array.from({ length: POWERS[power].windup + 1 }, () => sim.step()).flat()
}
test('An invented binding cannot grant lightning. A chain strikes unique visible targets once', () => {
  const { sim, s, p } = arena()
  assert.equal(cast(sim, 'lightning').length, 0)
  const results = cast(sim, 'lightning', ['lightning', 'overload'])
  const hits = results.filter((e) => e.type === 'hit')
  assert.equal(hits.length, 6)
  assert.equal(new Set(hits.map((e) => e.enemy)).size, 6)
  const shocked = s.enemies.filter((e) => e.shocked)
  assert.equal(shocked.length, 6)
  assert.ok(shocked.every((e) => e.shocked?.amplified))
  p.progress!.owned.push('chain')
  assert.equal(chainTargets(s, p, Math.PI / 2, 0.08).length, 8)
  assert.equal(chainTargets(s, p, -Math.PI / 2, 0).length, 0)
  for (let i = 0; i < 45; i++) sim.step()
  assert.ok(!s.enemies.some((e) => e.shocked))
})
test('Resistance and overload use one bounded status per enemy', () => {
  const { s } = arena()
  for (const [i, kind] of (['driver', 'heavy', 'hammerBoss'] as const).entries()) {
    const e = s.enemies[i]
    e.kind = kind
    shock(e, 1, true)
    shock(e, 1)
    assert.deepEqual(e.shocked, { until: 46, stunUntil: 1 + [20, 7, 0][i], amplified: true })
  }
})
test('A fourth power goes into reserve and can be rebound without adding slots', () => {
  const b = arena().p.progress!
  b.owned = ['pull', 'core', 'cut']
  b.slots = ['pull', 'core', 'cut']
  b.draft = { level: 5, ends: 100, choices: ['lightning'] }
  applyProgress(b, { kind: 'pick', level: 5, card: 'lightning' }, 1)
  assert.deepEqual(b.slots, ['pull', 'core', 'cut'])
  applyProgress(b, { kind: 'bind', power: 'lightning', slot: 1 }, 2)
  assert.deepEqual(b.slots, ['pull', 'lightning', 'cut'])
})
