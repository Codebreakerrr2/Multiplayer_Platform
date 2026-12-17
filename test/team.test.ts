import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { distance, DURATION, HZ, walkable, type Input } from '../shared/game'
import { offers, openingTicks } from '../shared/survival'
import { platform } from '../shared/valley'

function team(count = 4, survival = true) {
  const sim = new Simulation(false, false, false, survival)
  const ids = ['a', 'b', 'c', 'd'].slice(0, count)
  for (const id of ids) assert.equal(sim.add(id), true)
  for (const id of ids) {
    assert.equal(sim.state.phase, 'lobby')
    sim.ready(id)
  }
  assert.equal(sim.state.phase, 'playing')
  return sim
}
function send(sim: Simulation, id: string, fields: Partial<Input>) {
  const p = sim.state.players.find((p) => p.id === id)!
  sim.input(id, {
    seq: p.ack + 1,
    round: sim.state.round,
    forward: 0,
    right: 0,
    yaw: p.yaw,
    pitch: p.pitch,
    sprint: false,
    dash: false,
    jump: false,
    melee: false,
    power: null,
    ...fields,
  })
}
for (const count of [2, 3, 4])
  test('Start and rematch with ' + count + ' players', () => {
    const sim = team(count),
      s = sim.state
    assert.equal(s.run!.director!.budget, 30)
    assert.equal(sim.add('late'), false)
    assert.deepEqual(
      s.players.map((p) => p.seat),
      Array.from({ length: count }, (_, i) => i),
    )
    for (const p of s.players) {
      assert(walkable(p, 0.6))
      assert(s.players.every((other) => other === p || distance(p, other) > 1.4))
      p.hp = 0
    }
    sim.step()
    assert.equal(s.phase, 'lost')
    for (const p of [...s.players].reverse()) {
      assert.equal(s.phase, 'lost')
      sim.ready(p.id)
    }
    assert.equal(s.round, 2)
    assert(s.players.every((p) => p.hp === 100 && !p.ready && p.wallet?.marks === 0))
  })
test('Four seats, replacement, drop during combat and return to lobby', () => {
  const sim = new Simulation(false, false, false, true),
    s = sim.state
  for (const id of ['a', 'b', 'c', 'd']) sim.add(id)
  assert(!sim.add('e'))
  assert(!sim.add('b'))
  sim.ready('d')
  sim.remove('b')
  assert(s.players.every((p) => !p.ready))
  assert(sim.add('e'))
  assert.deepEqual(
    s.players.map((p) => p.id),
    ['a', 'e', 'c', 'd'],
  )
  for (const id of ['a', 'e', 'c', 'd']) sim.ready(id)
  const run = s.run
  const fourth = s.players[3]
  fourth.wallet!.marks = 1800
  sim.remove('e')
  sim.remove('a')
  sim.step()
  assert.equal(s.phase, 'playing')
  assert.equal(s.run, run)
  assert.equal(s.players[1], fourth)
  assert.equal(fourth.seat, 3)
  assert.equal(fourth.wallet!.marks, 1800)
  assert.equal(sim.add('e'), false)
  sim.remove('c')
  assert.equal(s.phase, 'lobby')
  assert.equal(s.run, undefined)
  assert.equal(s.players[0].ready, false)
})
test('Fourth seat can open a gate for everyone, no duplicate payment', () => {
  const sim = team(),
    s = sim.state
  for (const p of s.players) Object.assign(p, { x: 46, z: platform })
  const p = s.players[3]
  p.wallet!.marks = offers.gate.price
  send(sim, 'd', { buy: 'gate' })
  sim.step()
  assert.equal(p.wallet!.marks, 0)
  assert(s.run!.opened)
  for (let i = 0; i < openingTicks; i++) sim.step()
  assert(s.players.every((p) => !p.gateLocked))
})
test('Facing outwards cannot block reinforcements, including the final judge', () => {
  const sim = team(),
    s = sim.state
  for (const [i, p] of s.players.entries()) {
    const yaw = (i * Math.PI) / 2
    Object.assign(p, { x: 24 + Math.sin(yaw), z: platform + Math.cos(yaw), yaw })
  }
  while (s.enemies.some((e) => e.rise?.hidden)) sim.step()
  for (const e of s.enemies) sim['damage'](e, 'a', 'arc', 5000, 0)
  s.run!.director!.next = s.tick + 1
  sim.step()
  assert(s.enemies.length > 0)
  for (const e of s.enemies) assert(s.players.every((p) => distance(p, e) > 6))
  s.enemies = []
  s.run!.wave = 4
  s.run!.nextWave = s.tick + 1
  sim.step()
  assert.equal(s.enemies.filter((e) => e.kind === 'hammerBoss').length, 1)
})

test('Four simultaneous cores retain separate owners through collapse', () => {
  const sim = team(4, false),
    s = sim.state
  for (const p of s.players) send(sim, p.id, { power: 'core' })
  const owners = new Set<string>(),
    collapsed: string[] = []
  for (let i = 0; i < DURATION + HZ; i++) {
    for (const p of s.players) p.hp = 100
    for (const e of sim.step()) if (e.type === 'collapse') collapsed.push(e.player)
    for (const c of s.cores) owners.add(c.owner)
  }
  assert.equal(owners.size, 4)
  assert.deepEqual(collapsed.sort(), ['a', 'b', 'c', 'd'])
})
