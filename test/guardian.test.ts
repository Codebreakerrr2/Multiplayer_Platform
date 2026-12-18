import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { HZ } from '../shared/game'
import { buyPower } from '../server/progression'

test('Guardian blocks every hit only for its owner until the exact expiry tick', () => {
  const sim = new Simulation(false, false, false, true)
  for (const id of ['one', 'two']) {
    sim.add(id)
    sim.ready(id)
  }
  const s = sim.state,
    [p, other] = s.players
  s.enemies = []
  s.run!.director!.next = 10000
  const summon = () => {
    sim.input(p.id, {
      round: s.round,
      seq: p.ack + 1,
      forward: 0,
      right: 0,
      yaw: 0,
      pitch: 0,
      jump: false,
      sprint: false,
      dash: false,
      power: null,
      melee: false,
      summon: true,
    })
    sim.step()
  }
  summon()
  assert.ok(!p.guardian)
  Object.assign(p, { x: 89, z: -116 })
  p.wallet!.marks = 1250
  assert.ok(buyPower(s, p, 'guardian'))
  p.energy = 1
  summon()
  assert.ok(!p.guardian)
  p.energy = 100
  summon()
  const currentForm = () => s.players[0].guardian?.form
  const form = currentForm()
  assert.ok(form === 'samurai' || form === 'bones')
  const until = s.tick + 12 * HZ
  assert.equal(p.energy, 60)
  s.tick = until - 2
  summon()
  const hp = p.hp
  assert.equal(sim['hurt'](p, 999), false)
  assert.equal(p.hp, hp)
  assert.equal(sim['hurt'](other, 8), true)
  s.tick = until
  assert.equal(sim['hurt'](p, 20), true)
  assert.equal(p.hp, hp - 20)
  p.energy = 100
  summon()
  assert.equal(p.energy, 100)
  assert.equal(currentForm(), form)
  s.tick = until + 23 * HZ
  summon()
  assert.equal(currentForm(), form === 'bones' ? 'samurai' : 'bones')
  assert.equal(sim['hurt'](p, 999), false)
  assert.equal(p.hp, hp - 20)
})
