import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { fireFist, HZ } from '../shared/game'

test('Rage punches alternate, hit the group once per wave and restore the katana on expiry', () => {
  const sim = new Simulation(true, false, false, true)
  sim.add('one')
  sim.ready('one')
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.director!.next = 10000
  Object.assign(p, { x: 73, z: -66, rageTicks: HZ })
  const front = [sim['spawn'](76, -66, 'driver'), sim['spawn'](78, -65, 'runner')]
  const back = sim['spawn'](70, -66, 'driver')
  const tick = (held: boolean, melee = false) => {
    sim.input(p.id, {
      round: s.round,
      seq: p.ack + 1,
      forward: 0,
      right: 0,
      yaw: Math.PI / 2,
      pitch: 0,
      jump: false,
      sprint: false,
      dash: false,
      power: null,
      melee,
      held,
    })
    return sim.step()
  }
  const events = Array.from({ length: HZ }, () => tick(true)).flat()
  const strikes = events.filter((e) => e.type === 'slash' && e.punch).map((e) => ('step' in e ? e.step : 0))
  assert.deepEqual(strikes, [1, 2, 1])
  for (const enemy of front) {
    const hits = events.filter((e) => e.type === 'hit' && e.enemy === enemy.id && e.source === 'punch')
    assert.equal(hits.length, 1)
    assert.ok(hits[0].type === 'hit' && !hits[0].blade && hits[0].damage === fireFist.damage)
  }
  assert.ok(back.hp > 0)
  assert.ok(!p.rageTicks)
  assert.ok(tick(false, true).some((e) => e.type === 'swing' && !e.punch && e.step === 1))
})
