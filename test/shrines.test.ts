import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { buyPower } from '../server/progression'
import { collectLoot } from '../server/loot'
import { allOpen, frostX, platform } from '../shared/valley'
import { BODY, clear, walkable } from '../shared/game'
import { cards, equipped, powerKey, type CardId } from '../shared/progression'
import { shrines, price, nearbyShrine } from '../shared/shrines'

function setup() {
  const sim = new Simulation(false, false, false, true)
  for (const id of ['a', 'b']) {
    sim.add(id)
    sim.ready(id)
  }
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.director!.next = 10000
  p.wallet!.marks = 20000
  return { sim, s, p }
}
test('Both regions have reachable, solid shrines. All cards available at the fort, cut only there', () => {
  const castle = shrines.filter((a) => a.fort).flatMap((a) => a.stock)
  assert.deepEqual(new Set(castle), new Set(Object.keys(cards)))
  assert.ok(!shrines.some((a) => !a.fort && a.stock.includes('cut')))
  for (const fort of [false, true]) {
    const sites = shrines.filter((a) => a.fort === fort)
    const missing = new Set(sites)
    const q = [{ x: fort ? frostX + 14 : 32, z: platform, passages: allOpen }]
    const seen = new Set<string>()
    for (const a of sites) assert.ok(!walkable(a))
    for (let i = 0; i < q.length && missing.size; i++) {
      const p = q[i]
      for (const a of missing) if (Math.hypot(a.x - p.x, a.z - p.z) < 3) missing.delete(a)
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const b = { x: p.x + dx, z: p.z + dz, passages: allOpen },
          k = b.x + ',' + b.z
        if (!seen.has(k) && walkable(b) && clear(p, b, BODY)) {
          q.push(b)
          seen.add(k)
        }
      }
    }
    assert.deepEqual([...missing], [])
  }
})
test('Purchase input charges once, never other players, requires funds, prerequisites and correct location', () => {
  const { s, p, sim } = setup()
  const send = (shrineCard: CardId) => {
    sim.input('a', {
      round: s.round,
      seq: p.ack + 1,
      forward: 0,
      right: 0,
      yaw: 0,
      pitch: 0,
      jump: false,
      sprint: false,
      dash: false,
      power: null,
      melee: false,
      shrineCard,
    })
    sim.step()
  }
  const move = (order: string) => {
    const a = shrines.find((a) => a.order === order)!
    Object.assign(p, { x: a.x, z: a.z - 2.6 })
    if (!a.fort) assert.equal(nearbyShrine(p, s.run!.wave), a)
  }
  send('fire')
  move('black')
  send('black')
  move('fire')
  send('core')
  assert.equal(p.wallet!.marks, 20000)
  p.wallet!.marks = price('fire') - 1
  send('fire')
  assert.equal(p.progress!.owned.length, 0)
  p.wallet!.marks = 20000
  send('fire')
  send('fire')
  assert.equal(p.wallet!.marks, 20000 - price('fire'))
  assert.equal(p.progress!.slots[2], 'fire')
  move('black')
  send('black')
  assert.ok(p.progress!.owned.includes('black'))
  assert.deepEqual(s.players[1].progress!.owned, [])
  move('core')
  send('core')
  const previous = [...p.progress!.slots]
  move('cut')
  assert.equal(buyPower(s, p, 'cut'), false)
  s.run!.wave = 6
  assert.equal(buyPower(s, p, 'cut'), true)
  assert.deepEqual(p.progress!.slots, previous)
  assert.ok(p.progress!.owned.includes('cut'))
  assert.equal(powerKey(p.progress!, 'fire'), 'E')
  assert.equal(powerKey(p.progress!, 'cut'), '6')
  assert.ok(equipped(p, 'cut'))
  assert.ok(!equipped(s.players[1], 'cut'))
  for (const power of ['cut', 'fire'] as const) {
    sim.input('a', {
      round: s.round, seq: p.ack + 1, forward: 0, right: 0, yaw: 0, pitch: 0,
      jump: false, sprint: false, dash: false, power, melee: false,
    })
    assert.ok(sim.step().some((e) => e.type === 'windup' && e.power === power))
    for (let i = 0; i < 50; i++) sim.step()
  }
})
test('No level draft in live runs, rune pickups still open a draft and suspend shopping', () => {
  const { s, p, sim } = setup()
  const d = s.run!.director!
  d.queued = 0
  d.defeated = d.spawned = d.budget
  sim.step()
  assert.equal(!!p.progress!.draft, false)
  assert.equal(p.progress!.level, 2)
  Object.assign(p, { x: 12, z: -56 })
  s.run!.loot = [{ id: 222, x: p.x, y: 0, z: p.z, expires: 1000, kind: 'rune' }]
  collectLoot(s)
  assert.ok(p.progress!.draft?.rune)
  assert.equal(buyPower(s, p, 'fire'), false)
})
