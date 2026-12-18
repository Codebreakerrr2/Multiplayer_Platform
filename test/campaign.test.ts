import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { defenceBudget, generators, hospital } from '../shared/campaign'
import { type Input } from '../shared/game'

function start(coop = false) {
  const sim = new Simulation(!coop, false, false, false, false, true)
  for (const id of coop ? ['alice', 'bob'] : ['alice']) {
    assert.equal(sim.add(id), true)
    sim.ready(id)
  }
  assert.equal(sim.state.phase, 'playing')
  return sim
}
function interact(sim: Simulation, playerIndex = 0) {
  const p = sim.state.players[playerIndex]
  const input: Input = {
    round: sim.state.round, seq: p.ack + 1,
    forward: 0, right: 0, yaw: p.yaw, pitch: p.pitch,
    sprint: false, dash: false, jump: false, melee: false, power: null, interact: true,
  }
  sim.input(p.id, input)
  sim.step()
}
test('Campaign uses shared progression while leaving the survival run untouched', () => {
  const sim = start(true)
  assert.equal(sim.state.campaign?.phase, 'approach')
  assert.equal(sim.state.run, undefined)
  assert.equal(sim.state.players.length, 2)
  const [a, b] = sim.state.players
  a.x = hospital.x
  a.z = hospital.z
  sim.step()
  assert.equal(sim.state.campaign?.phase, 'generators')
  b.x = generators[0].x
  b.z = generators[0].z
  interact(sim, 1)
  assert.deepEqual(sim.state.campaign?.generators, [true, false, false])
  assert.equal(sim.state.campaign?.phase, 'generators')
  for (let i = 1; i < generators.length; i++) {
    a.x = generators[i].x
    a.z = generators[i].z
    interact(sim)
  }
  assert.equal(sim.state.campaign?.phase, 'defend')
  assert.deepEqual(sim.state.campaign?.generators, [true, true, true])
})
test('Generator interaction is rejected before arrival and outside server-authorized range', () => {
  const sim = start()
  interact(sim)
  assert.equal(sim.state.campaign?.phase, 'approach')
  const p = sim.state.players[0]
  p.x = hospital.x
  p.z = hospital.z
  sim.step()
  interact(sim)
  assert.deepEqual(sim.state.campaign?.generators, [false, false, false])
})
test('After defending the station, one boss kill ends the mission', () => {
  const sim = start()
  const c = sim.state.campaign!
  c.phase = 'defend'
  c.spawned = defenceBudget
  sim.state.enemies = []
  sim.step()
  assert.equal(c.phase, 'boss')
  assert.ok(c.bossId)
  assert.equal(sim.state.enemies.length, 1)
  sim.state.enemies = []
  sim.step()
  assert.equal(c.phase, 'complete')
  assert.equal(sim.state.phase, 'won')
  sim.ready('alice')
  assert.equal(sim.state.campaign?.phase, 'approach')
  assert.equal(sim.state.campaign?.generators.filter(Boolean).length, 0)
})
