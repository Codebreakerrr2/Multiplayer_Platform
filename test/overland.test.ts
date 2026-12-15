import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { atRest, distance, HZ, move, walkable } from '../shared/game'
import { crossing } from '../shared/level'
import { armLength } from '../shared/camera'

test('From the open Nordkai through the barn and back through the tunnel', () => {
  const p = atRest(46, 0)
  let seq = 0
  const route = [
    [60, 0],
    [69, 5.6],
    [75, 6.6],
    [84, 12],
    [105, 12],
    [117, 1],
    [124, 0],
    [138, 0],
    [128, 0],
    [118, 0],
    [111, -4],
    [107, -12],
    [85, -12],
    [74, -6],
    [68, -5],
    [59, 0],
    [46, 0],
  ]
  for (const [x, z] of route) {
    for (let n = 0; n < 6 * HZ && distance(p, { x, z }) > 0.53; n++) {
      move(p, {
        seq: ++seq,
        round: 1,
        yaw: Math.atan2(x - p.x, z - p.z),
        pitch: 0,
        forward: 1,
        right: 0,
        sprint: true,
        dash: false,
        jump: false,
        melee: false,
        power: null,
      })
      assert.ok(walkable(p))
    }
    assert.ok(distance(p, { x, z }) <= 0.53, 'Blocked at ' + [p.x, p.z] + ' heading to ' + [x, z])
  }
  assert.equal(walkable({ x: 95, z: 0 }), false)
})

for (const z of [crossing.bridge, crossing.tunnel]) {
  test('Pursuit through crossing at z=' + z + ' and into the barn', () => {
    const sim = new Simulation(true, false, false, true)
    sim.add('a')
    sim.ready('a')
    const s = sim.state,
      p = s.players[0],
      e = s.enemies[0]
    Object.assign(p, atRest(128, 0), { gateLocked: false })
    s.run!.opened = 1
    Object.assign(e, { x: 85, z })
    s.enemies = [e]
    for (let i = 0; i < 36 * HZ && p.hp === 100; i++) sim.step()
    assert.ok(p.hp < 100, 'Enemy stopped at ' + [e.x, e.z])
    const reach = armLength({ x: 94, z }, Math.PI / 2, 0.83, 5)
    assert.ok(reach > 1 && reach < 5)
  })
}
