import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { HZ } from '../shared/game'
for (const solo of [true, false])
  test('Storm warning, trio, shared bounty and replenishment ' + (solo ? 'solo' : 'duo'), () => {
    const sim = new Simulation(solo, false, false, true)
    for (const id of solo ? ['a'] : ['a', 'b']) {
      sim.add(id)
      sim.ready(id)
    }
    const s = sim.state,
      r = s.run!
    s.enemies = []
    r.wave = 3
    r.nextWave = s.tick + 1
    const step = () => {
      for (const p of s.players) p.hp = 100
      sim.step()
    }
    step()
    for (let n = 0; n < 8 * HZ; n++) step()
    assert.equal(r.tempest?.at, s.tick)
    assert(!s.enemies.some((e) => e.storm))
    for (let n = 0; n < HZ; n++) step()
    const giants = s.enemies.filter((e) => e.storm)
    assert.equal(giants.length, 3)
    while (giants.some((e) => e.rise?.hidden)) step()
    const initial = r.director!.spawned
    const e = giants[0]
    sim['damage'](e, 'a', 'arc', 5000, 0)
    sim['damage'](e, 'a', 'arc', 5000, 0)
    step()
    for (const p of s.players) assert.equal(p.wallet!.marks, 240)
    assert.equal(r.director!.defeated, 1)
    for (let n = 0; n < 2 * HZ; n++) step()
    assert(r.director!.spawned > initial)
    assert.equal(s.enemies.filter((e) => e.storm).length, 2)
  })
