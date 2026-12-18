import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { POWERS, type Power, type Input } from '../shared/game'
import { cards } from '../shared/progression'

function setup(solo = true, practice = true, drill = true) {
  const sim = new Simulation(solo, false, false, true, practice)
  sim.add('one')
  if (!solo) sim.add('two')
  sim.ready('one')
  if (!solo) sim.ready('two')
  const s = sim.state,
    p = s.players[0]
  const send = (extra: Partial<Input>) => {
    sim.input('one', {
      seq: p.ack + 1,
      round: s.round,
      yaw: p.yaw,
      pitch: p.pitch,
      forward: 0,
      right: 0,
      dash: false,
      sprint: false,
      jump: false,
      melee: false,
      power: null,
      ...extra,
    })
    return sim.step()
  }
  if (s.practice && drill) send({ practice: 'next' })
  return { sim, s, p, send }
}
test('Practice starts with every card, all eight bindings work immediately and reset clears ongoing casts', () => {
  const { sim, s, p, send } = setup()
  assert.equal(p.progress!.owned.length, Object.keys(cards).length)
  for (const power of Object.keys(POWERS) as Power[]) {
    send({ practice: 'reset' })
    assert.equal(s.cores.length, 0)
    assert.equal(s.enemies.length, 12)
    const events = send({ power })
    for (let i = 0; i < POWERS[power].windup; i++) events.push(...sim.step())
    assert.ok(
      events.some((e) => e.type === 'cast' && e.power === power),
      power,
    )
    assert.equal(p.energy, 100)
    if (power === 'core') assert.ok(s.cores[0].electric && s.cores[0].eclipse)
    else assert.equal(p.cooldowns[power], 0)
  }
  send({ practice: 'upgrade' })
  assert.ok(!p.progress!.owned.includes('inferno') && p.progress!.owned.includes('black'))
  send({ practice: 'next' })
  assert.equal(s.enemies.length, 24)
  send({ practice: 'next' })
  assert.equal(s.enemies[0].kind, 'fireMage')
  send({ practice: 'next' })
  assert.equal(s.enemies[0].kind, 'hammerBoss')
  for (let i = 0; i < 600; i++) sim.step()
  assert.equal(p.hp, 100)
  assert.equal(s.phase, 'playing')
  send({ practice: 'next' })
  assert.equal(s.practice!.drill, 4)
  send({ practice: 'next' })
  assert.equal(s.enemies[0].kind, 'frostMage')
  for (let i = 0; i < 180 && !p.frozenTicks; i++) sim.step()
  assert.ok(p.frozenTicks)
  assert.equal(p.hp, 100)
  send({ practice: 'next' })
  assert.equal(s.practice!.drill, 0)
})
test('Normal solo and multiplayer rooms reject practice shortcuts and grant no powers', () => {
  for (const solo of [true, false]) {
    const { s, p, send } = setup(solo, !solo)
    assert.equal(s.practice, undefined)
    const ids = s.enemies.map((e) => e.id)
    assert.ok(!send({ practice: 'next', power: 'black' }).some((e) => e.type === 'windup'))
    send({ practice: 'upgrade' })
    assert.deepEqual(p.progress!.owned, [])
    assert.deepEqual(
      s.enemies.map((e) => e.id),
      ids,
    )
  }
})

test('Blood threads gather the drill and release enemies after their resistance timer', () => {
  const { sim, s, send } = setup()
  send({ power: 'blood' })
  for (let i = 0; i < POWERS.blood.windup; i++) sim.step()
  assert.equal(s.enemies.filter((e) => e.bind).length, 12)
  const start = s.tick
  for (let i = 0; i < 40; i++) sim.step()
  for (const e of s.enemies) {
    assert.ok(e.bind)
    assert.ok(Math.hypot(e.x - e.bind.x, e.z - e.bind.z) < 2.1)
  }
  s.tick = start + 599
  sim.step()
  assert.ok(s.enemies.every((e) => !!e.bind === (e.kind !== 'heavy')))
  s.tick = start + 3599
  sim.step()
  assert.ok(s.enemies.every((e) => !e.bind))
})
test('Blood threads interrupt attacks, cannot stack and leave the group vulnerable in co-op', () => {
  const { sim, s, p } = setup(false, false)
  s.enemies = []
  s.run!.director!.next = 10000
  Object.assign(p, { x: 73, z: -66 })
  const boss = sim['spawn'](77.5, -66, 'hammerBoss')
  boss.attacking = true
  boss.attackStart = 0
  boss.attackTicks = 1
  for (let i = 0; i < 22; i++) sim['spawn'](77 + i * 0.2, -65, 'driver')
  sim['resolve'](p, 'blood', Math.PI / 2, 0.45)
  assert.equal(s.enemies.filter((e) => e.bind).length, 18)
  assert.ok(!boss.attacking && boss.bind)
  assert.equal(boss.bind.until - s.tick, 120)
  const until = boss.bind.until
  for (let i = 0; i < 20; i++) sim.step()
  assert.equal(p.hp, 100)
  sim['resolve'](p, 'blood', Math.PI / 2, 0.45)
  assert.equal(boss.bind.until, until)
  const hp = boss.hp
  Object.assign(s.players[1], { x: 73, z: -66 })
  sim['resolve'](s.players[1], 'fire', Math.PI / 2, 0)
  assert.ok(boss.hp < hp)
})

test('Eclipse and Tempest hold the entire drill until the blast, even at one HP', () => {
  const { sim, s, send } = setup()
  send({ power: 'core' })
  for (let i = 0; i < POWERS.core.windup; i++) sim.step()
  const core = s.cores[0]
  assert.ok(core.eclipse && core.electric)
  const group = s.enemies.slice()
  const held = new Set<number>()
  while (core.life > 1) {
    for (const e of group)
      if (e.capturedBy) {
        held.add(e.id)
        e.hp = 1
      }
    const events = sim.step()
    assert.ok(!events.some((e) => e.type === 'hit' && e.kill))
    assert.ok(group.every((e) => !held.has(e.id) || (e.capturedBy === core.owner && e.hp === 1)))
  }
  assert.equal(held.size, 12)
  const events = sim.step()
  assert.equal(events.filter((e) => e.type === 'collapse').length, 1)
  const kills = events.filter((e) => e.type === 'hit' && e.source === 'collapse' && e.kill)
  assert.equal(kills.length, 12)
  assert.ok(kills.every((e) => e.type === 'hit' && e.y > 9))
  assert.equal(s.kills, 12)
})
test('Field practice has live waves, working resets and direct access to the winter boss', () => {
  const { sim, p, s, send } = setup(true, true, false)
  assert.ok(s.practice?.waves)
  assert.equal(s.run!.director!.budget, 30)
  assert.ok(s.enemies.every((e) => e.rise))
  for (let i = 0; i < 950 && s.run!.wave === 1; i++) {
    for (const e of s.enemies) if (!e.rise) sim['damage'](e, p.id, 'cut', 9999, 0)
    sim.step()
  }
  assert.equal(s.run!.wave, 2)
  assert.equal(s.kills, 30)
  send({ practice: 'snow' })
  assert.equal(s.run!.wave, 6)
  assert.ok(p.x < -200 && s.enemies.some((e) => e.fang && e.rise))
  assert.ok(s.enemies.some((e) => e.kind === 'frostMage'))
  const n = s.run!.director!.spawned
  for (let j = 0; j < 125; j++) sim.step()
  assert.ok(s.run!.director!.spawned > n)
  assert.equal(p.hp, 100)
  send({ practice: 'reset' })
  assert.equal(s.run!.wave, 6)
  send({ practice: 'next' })
  assert.equal(s.enemies.length, 12)
  assert.equal(s.practice!.waves, false)
  send({ practice: 'valley' })
  assert.equal(s.run!.wave, 1)
  assert.equal(p.passages, 127)
  assert.equal(p.progress!.owned.length, Object.keys(cards).length)
})
