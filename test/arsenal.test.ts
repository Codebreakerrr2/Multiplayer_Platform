import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { clear, distance, fuse, walkable, type Input } from '../shared/game'
import { offers } from '../shared/survival'
function team(n = 2) {
  const sim = new Simulation(false, false, false, true)
  for (let i = 0; i < n; i++) sim.add(String(i))
  for (let i = 0; i < n; i++) sim.ready(String(i))
  const s = sim.state,
    [p] = s.players
  const send = (fields: Partial<Input>) =>
    sim.input(p.id, {
      round: s.round,
      seq: p.ack + 1,
      yaw: Math.PI / 2,
      pitch: 0,
      forward: 0,
      right: 0,
      jump: false,
      sprint: false,
      dash: false,
      power: null,
      melee: false,
      ...fields,
    })
  return { sim, s, p, send }
}
test('Three fallen teammates return at intermission with gear and a draft, then can move', () => {
  const { sim, s, p, send } = team(4)
  const anchor = s.players[3]
  for (const v of s.players.slice(0, 3)) v.hp = 0
  p.wallet!.heart = true
  p.wallet!.gun = 'mg'
  p.grenades = 0
  sim.step()
  assert.equal(p.hp, 0)
  s.enemies = []
  const d = s.run!.director!
  d.queued = 0
  d.defeated = d.spawned = d.budget
  sim.step()
  assert.equal(p.hp, 150)
  assert.equal(p.wallet!.gun, 'mg')
  assert.equal(p.grenades, 2)
  for (const v of s.players) {
    assert.ok(v.hp && v.progress?.draft && walkable(v) && clear(v, anchor) && distance(v, anchor) < 2)
  }
  send({ progress: { kind: 'pick', card: 'pull', level: 2 } })
  sim.step()
  const x = p.x
  send({ forward: 1 })
  sim.step()
  assert.ok(p.x > x)
})
test('Grenade consumes one charge, explodes once, damages a group and spares teammates', () => {
  const { sim, s, p, send } = team()
  s.enemies = []
  Object.assign(p, { x: 73, z: -66 })
  const a = sim['spawn'](82, -66, 'heavy'),
    b = sim['spawn'](83, -65, 'heavy')
  Object.assign(s.players[1], { x: 82, z: -66 })
  send({ grenade: true })
  sim.step()
  send({ grenade: true })
  const events = Array.from({ length: fuse + 3 }, () => sim.step()).flat()
  assert.equal(p.grenades, 1)
  assert.equal(events.filter((e) => e.type === 'attack' && e.cue === 'blast').length, 1)
  assert.equal(events.filter((e) => e.type === 'hit' && e.source === 'grenade').length, 2)
  assert.ok(a.hp < 155 && b.hp < 155)
  assert.equal(s.grenades?.length, 0)
  assert.equal(events.filter((e) => e.type === 'hurt' && e.player === p.id).length, 0)
})
test('MG requires purchase, charges once and fires automatically', () => {
  const { sim, p, send } = team()
  send({ equip: 'mg' })
  sim.step()
  assert.equal(p.weapon, 'katana')
  p.x = offers.mg.x - 1
  p.z = offers.mg.z
  p.wallet!.marks = 3000
  for (let i = 0; i < 8; i++) {
    send({ buy: 'mg', held: true })
    sim.step()
  }
  assert.equal(p.wallet!.marks, 1500)
  assert.equal(p.weapon, 'mg')
  assert.equal(p.ammo.mg.loaded, 76)
})
