import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { atRest, distance, HZ, walkable, type Input } from '../shared/game'
import { GATES, TERRACES, groundAt } from '../shared/level'

function start() {
  const sim = new Simulation(true)
  sim.add('a')
  sim.ready('a')
  return sim
}
test('Alle Stadteingänge und Rampen sind frei', () => {
  for (const [x, z] of GATES) assert.ok(walkable({ x, z }) && !groundAt(x, z), [x, z].join())
  for (const w of TERRACES)
    for (const z of [w.near, w.far])
      for (let x = w.left - w.ramp; x <= w.right + w.ramp; x += 0.1)
        assert.ok(walkable({ x, z: Math.max(z, -23.6) }), [x, z].join())
})
test('Verfolgung durch den Westtor, auf die Bastion und zum Wehrgang', () => {
  for (const [x, z, u, v] of [
    [-21, -4, -22, -2],
    [-16, -13, -11, -22],
    [26, -10, 11, -22],
    [-37, -5, -33, 1],
    [-28, 6, -33, 1],
    [25, 8, 27, 13],
    [36, 10, 27, 13],
    [26, -10, -22, -2],
  ]) {
    const sim = start(),
      s = sim.state,
      p = s.players[0],
      e = s.enemies[0]
    Object.assign(p, atRest(u, v))
    Object.assign(e, { x, z })
    for (let n = 0; n < 40 * HZ && p.hp === 100; n++) {
      s.enemies = [e]
      sim.step()
      assert.ok(walkable(e))
    }
    assert.ok(p.hp < 100, 'Verfolgung ab ' + [x, z] + ' endet bei ' + [e.x, e.z])
  }
})
test('Aschenhof, Westtor, Bastion, Gräberfeld und zurück in einer Runde', () => {
  const sim = start(),
    s = sim.state,
    p = s.players[0]
  const actions = new Set<string>()
  let peak = 0,
    group = 0
  function tick(x: number, z: number, buttons: Partial<Input> = {}) {
    const i: Input = {
      seq: s.tick + 1,
      round: 1,
      yaw: Math.atan2(x - p.x, z - p.z),
      pitch: 0.23,
      forward: 1,
      right: 0,
      sprint: true,
      dash: false,
      melee: false,
      jump: false,
      power: null,
      ...buttons,
    }
    sim.input(p.id, i)
    for (const ev of sim.step()) actions.add(ev.type === 'cast' ? ev.power : ev.type)
    peak = Math.max(peak, p.y)
    if (p.x > 23) group = Math.max(group, s.enemies.filter((e) => distance(e, p) < 11).length)
    assert.ok(p.hp > 0 && walkable(p))
  }
  function run(x: number, z: number, buttons: Partial<Input> = {}) {
    for (let n = 0; n < 6 * HZ && distance(p, { x, z }) > 0.56; n++) tick(x, z, n ? {} : buttons)
    assert.ok(distance(p, { x, z }) <= 0.56, 'Ziel ' + [x, z] + ' von ' + [p.x, p.z])
  }
  run(-6, 0)
  run(-13, 0, { dash: true })
  run(-13.4, -3)
  run(-18, -4, { melee: true })
  run(-25, -4)
  run(-25, 1, { jump: true })
  run(-33, 1)
  run(-33, 5, { jump: true })
  run(-30.5, 6)
  run(-30.5, 15)
  run(18.8, 14.4)
  run(18.8, 1)
  run(28, 1)
  for (let n = 0; n < 3 * HZ; n++)
    tick(24, 0, { forward: 0, power: n === 25 ? 'core' : null, melee: n % 15 === 0 })
  run(13, 0)
  run(8, -4)
  assert.ok(peak > 4 && group >= 2, JSON.stringify({ peak, group }))
  for (const a of ['dash', 'slash', 'core']) assert.ok(actions.has(a), a)
})
