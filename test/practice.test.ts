import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { POWERS, type Power, type Input } from '../shared/game'
import { cards } from '../shared/progression'

function setup(solo = true, practice = true) {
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
  return { sim, s, p, send }
}
test('Practice starts with every card, all seven bindings work immediately and reset clears ongoing casts', () => {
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
