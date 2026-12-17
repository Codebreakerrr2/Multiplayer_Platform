import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { HZ, move, RUN, type Input } from '../shared/game'
import { Prediction } from '../client/timeline'
test('Rage counts personal kills across waves and applies eight seconds of weapon and movement bonuses', () => {
  const sim = new Simulation(false, false, false, true)
  for (const id of ['a', 'b']) sim.add(id)
  for (const id of ['a', 'b']) sim.ready(id)
  const s = sim.state,
    [p, q] = s.players
  const kill = () => sim['damage'](sim['spawn'](79, -66, 'driver'), p.id, 'katana', 999, 0)
  for (let i = 0; i < 39; i++) kill()
  assert.equal(p.rageKills, 39)
  assert.ok(!p.rageTicks)
  s.tick += HZ * 40
  s.run!.wave++
  kill()
  assert.equal(p.rageTicks, 8 * HZ)
  assert.ok(!q.rageTicks && !q.rageKills)
  const e = sim['spawn'](81, -66, 'heavy'),
    hp = e.hp
  sim['damage'](e, p.id, 'rifle', 40, 0)
  assert.equal(hp - e.hp, 52)
  kill()
  assert.equal(p.rageKills, 1)
  const prediction = new Prediction()
  prediction.reconcile(p)
  for (let i = 0; i < 8; i++) {
    const input = { seq: i + 1, forward: 1, right: 0, yaw: Math.PI / 2 } as Input
    prediction.push(input)
    move(p, input)
  }
  assert.equal(p.vx, RUN * 1.25)
  assert.equal(prediction.position.x, p.x)
  for (let i = 8; i < 8 * HZ; i++) move(p)
  assert.ok(!p.rageTicks)
  sim['damage'](e, p.id, 'katana', 40, 0)
  assert.equal(hp - e.hp, 92)
})
