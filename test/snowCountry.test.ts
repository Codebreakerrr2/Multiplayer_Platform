import { sightRay } from '../server/shots'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { buy } from '../server/survival'
import { winterProps, fortWalls, winterStations, frostX, platform } from '../shared/valley'
import { clear, walkable, BODY, distance } from '../shared/game'
import { reserves } from '../shared/survival'

function snow() {
  const sim = new Simulation(true, false, false, true)
  sim.add('a')
  sim.ready('a')
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.wave = 6
  s.run!.director!.next = 10000
  p.wallet!.marks = 20000
  return { sim, s, p }
}
test('Snow vendors use the original wallet, power and rune rules', () => {
  const { s, p } = snow()
  for (const id of ['shotgun', 'ammo', 'generator', 'forge', 'heart'] as const) {
    const b = winterStations[id]
    Object.assign(p, { x: b.x, z: b.z - 2.5 })
    assert.ok(walkable(p), id)
    assert.ok(!walkable(b))
    if (id === 'ammo') p.ammo.shotgun.reserve = 0
    buy(s, p, id)
  }
  assert.equal(p.weapon, 'shotgun')
  assert.equal(p.ammo.shotgun.reserve, reserves.shotgun)
  assert.ok(s.run!.powered && p.wallet!.runes?.shotgun && p.wallet!.heart)
  assert.equal(p.wallet!.marks, 16500)
})
test('Both crossings are passable; winter vendors reachable from bus on foot', () => {
  const remaining = new Set(Object.values(winterStations))
  const q = [{ x: frostX + 14, z: platform }],
    seen = new Set<string>()
  for (let i = 0; i < q.length && remaining.size; i++) {
    const a = q[i]
    for (const b of remaining) if (distance(a, b) < 3) remaining.delete(b)
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const b = { x: a.x + x, z: a.z + z },
        key = JSON.stringify(b)
      if (!seen.has(key) && walkable(b) && clear(a, b, BODY)) {
        q.push(b)
        seen.add(key)
      }
    }
  }
  assert.equal(remaining.size, 0)
  for (const z of [-20, -67])
    assert.ok(clear({ x: frostX - 101, z: platform + z }, { x: frostX - 83, z: platform + z }, 0.82))
  assert.ok(!walkable({ x: frostX - 92, z: platform - 40 }))
})
test('A runner can pursue from Tannmarkt through the bridge into the abbey', () => {
  const { sim, p } = snow()
  Object.assign(p, { x: frostX - 131, z: platform + 1 })
  const e = sim['spawn'](frostX - 61, platform - 19, 'runner')
  for (let i = 0; i < 590 && distance(e, p) > 3; i++) sim.step()
  assert.ok(distance(e, p) < 3, JSON.stringify(e))
})
test('Winter props are solid and leave other fixtures clear', () => {
  for (const a of winterProps) {
    assert.ok(!walkable(a))
    for (const b of fortWalls) {
      if (a === b) continue
      assert.ok(
        Math.abs(a.x - b.x) >= a.hx + b.hx || Math.abs(a.z - b.z) >= a.hz + b.hz,
        JSON.stringify([a, b]),
      )
    }
  }
})
test('Fang has a smaller torso and head shots track his own rig', () => {
  const { sim } = snow()
  const e = sim['spawn'](frostX, platform, 'hammerBoss')
  const aim = (offset: number, y: number) =>
    sightRay({ x: frostX + offset, y, z: platform - 5 }, { x: 0, y: 0, z: 1 }, [e], 12)
  assert.equal(aim(0, 3.06)?.head, true)
  assert.equal(aim(0.6, 2)?.head, false)
  assert.equal(aim(0.68, 2), undefined)
})
