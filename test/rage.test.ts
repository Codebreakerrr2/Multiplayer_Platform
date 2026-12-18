import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { HZ, move, RUN, type Input } from '../shared/game'
import { Prediction } from '../client/timeline'
test('Rage banks 40 personal kills until requested and applies eight seconds of bonuses', () => {
  const sim = new Simulation(false, false, false, true)
  for (const id of ['a', 'b']) sim.add(id)
  for (const id of ['a', 'b']) sim.ready(id)
  const s = sim.state,
    [p, q] = s.players
  const kill = () => sim['damage'](sim['spawn'](79, -66, 'driver'), p.id, 'katana', 999, 0)
  const activate = (id: string, seq: number) =>
    sim.input(id, {
      round: s.round,
      seq,
      yaw: 0,
      pitch: 0,
      forward: 0,
      right: 0,
      jump: false,
      sprint: false,
      melee: false,
      dash: false,
      power: null,
      activateRage: true,
    })
  for (let i = 0; i < 39; i++) kill()
  assert.equal(p.rageKills, 39)
  activate(p.id, 1)
  sim.step()
  assert.ok(!p.rageTicks)
  s.tick += HZ * 40
  s.run!.wave++
  kill()
  assert.equal(p.rageKills, 40)
  kill()
  activate(q.id, 1)
  sim.step()
  assert.equal(p.rageKills, 40)
  assert.ok(!p.rageTicks && !q.rageTicks)
  s.tick += 10 * HZ
  activate(p.id, 2)
  sim.step()
  assert.equal(p.rageTicks, 8 * HZ)
  assert.ok(!p.rageKills)
  assert.ok(!q.rageTicks && !q.rageKills)
  const e = sim['spawn'](81, -66, 'heavy'),
    hp = e.hp
  sim['damage'](e, p.id, 'rifle', 40, 0)
  assert.equal(hp - e.hp, 52)
  kill()
  assert.equal(p.rageKills, 1)
  activate(p.id, 3)
  sim.step()
  assert.equal(p.rageTicks, 8 * HZ - 1)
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
  for (let i = 9; i < 8 * HZ; i++) move(p)
  assert.ok(!p.rageTicks)
  sim['damage'](e, p.id, 'katana', 40, 0)
  assert.equal(hp - e.hp, 92)
})
