import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { fuse, type Input } from '../shared/game'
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
test('A downed player can only crawl and must be helped in place even across waves', () => {
  const { sim, s, p, send } = team(4)
  p.wallet!.heart = true
  p.wallet!.gun = 'mg'
  sim['hurt'](p, 200)
  const x = p.x
  send({ forward: 1, sprint: true, dash: true, jump: true, power: 'push', melee: true, grenade: true })
  const events = sim.step()
  assert.ok(p.downed && p.x > x && p.vx <= 1.28 && p.grounded && !p.dashLeft)
  assert.ok(!events.some((e) => ['cast', 'swing', 'shot', 'dash'].includes(e.type)))
  s.enemies = []
  const d = s.run!.director!
  d.queued = 0
  d.defeated = d.spawned = d.budget
  sim.step()
  assert.ok(!p.hp && p.downed && p.grenades === 2)
  const helper = s.players[1]
  delete helper.progress!.draft
  const help = (revive = true) => {
    sim.input(helper.id, {
      seq: helper.ack + 1,
      round: s.round,
      yaw: 0,
      pitch: 0,
      forward: 0,
      right: 0,
      dash: false,
      sprint: false,
      jump: false,
      melee: false,
      power: null,
      revive,
    })
    sim.step()
  }
  for (let i = 0; i < 30; i++) help()
  assert.equal(p.revival?.ticks, 30)
  help(false)
  assert.ok(!p.revival)
  helper.x += 5
  help()
  assert.ok(!p.revival)
  helper.x -= 5
  for (let i = 0; i < 89; i++) help()
  assert.ok(p.downed)
  help()
  assert.equal(p.hp, 75)
  assert.ok(!p.downed && !p.revival)
  assert.equal(p.wallet!.gun, 'mg')
  assert.equal(p.x, x + 1.28 / 30)
  assert.equal(sim['hurt'](p, 50), false)
})
test('A full squad wipe still ends the run', () => {
  const { sim, s } = team()
  for (const p of s.players) sim['hurt'](p, 150)
  sim.step()
  assert.equal(s.phase, 'lost')
})
test('Rage chains equipped powers on consecutive ticks without energy or duplicate cores', () => {
  const { sim, s, p, send } = team()
  p.progress!.owned = ['fire', 'lightning', 'core']
  p.progress!.slots = ['fire', 'lightning', 'core']
  p.rageTicks = 90
  p.energy = 0
  p.cooldowns.fire = 66
  for (const power of ['fire', 'lightning', 'fire', 'core'] as const) {
    send({ power })
    assert.ok(sim.step().some((e) => e.type === 'cast' && e.power === power))
    assert.equal(p.cooldowns[power], 0)
  }
  send({ power: 'core' })
  sim.step()
  assert.equal(s.cores.length, 1)
  assert.ok(p.energy < 5)
  p.rageTicks = 0
  send({ power: 'fire' })
  assert.ok(!sim.step().some((e) => e.type === 'windup'))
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
