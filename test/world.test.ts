import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { buy, payKill } from '../server/survival'
import { HZ, atRest, walkable, clear, BODY, type Input } from '../shared/game'
import { offers, arcZone, trialSeconds, trialReward, reserves, type Service } from '../shared/survival'
import { fixtures, allOpen, platform } from '../shared/valley'

function start(solo = true) {
  const sim = new Simulation(solo, false, false, true)
  for (const id of solo ? ['a'] : ['a', 'b']) {
    sim.add(id)
    sim.ready(id)
  }
  return sim
}
function send(sim: Simulation, fields: Partial<Input>, index = 0) {
  const p = sim.state.players[index]
  sim.input(p.id, {
    round: sim.state.round,
    seq: p.ack + 1,
    yaw: Math.PI / 2,
    pitch: 0.16,
    sprint: false,
    jump: false,
    dash: false,
    forward: 0,
    right: 0,
    power: null,
    melee: false,
    ...fields,
  })
}
function advance(sim: Simulation, n: number) {
  for (let i = 0; i < n; i++) sim.step()
}

function stand(sim: Simulation, id: Service, index = 0) {
  const p = sim.state.players[index],
    o = offers[id]
  Object.assign(p, atRest(o.x, o.z + (id === 'generator' || id === 'forge' || id === 'bell' ? -2.65 : 2.5)))
  assert.ok(walkable(p))
  p.weapon = 'pistol'
  return p
}
test('Supply requires location, missing reserve, equipped gun and sufficient marks', () => {
  const sim = start(),
    s = sim.state,
    p = s.players[0],
    w = p.wallet!
  w.marks = 1000
  for (const gun of ['pistol', 'shotgun', 'rifle'] as const) {
    stand(sim, 'ammo')
    w.marks = 250
    p.weapon = w.gun = gun
    buy(s, p, 'ammo')
    assert.equal(w.marks, 250)
    p.ammo[gun].reserve = 4
    p.x += 10
    buy(s, p, 'ammo')
    p.x -= 10
    p.weapon = 'katana'
    buy(s, p, 'ammo')
    assert.equal(w.marks, 250)
    p.weapon = gun
    w.marks = 249
    buy(s, p, 'ammo')
    assert.equal(p.ammo[gun].reserve, 4)
    w.marks = 500
    buy(s, p, 'ammo')
    buy(s, p, 'ammo')
    assert.equal(w.marks, 250)
    assert.equal(p.ammo[gun].reserve, reserves[gun])
  }
  assert.equal(w.refills, 3)
})
test('Generator is shared. A rune is personal, changes damage and survives re-equipping', () => {
  const sim = start(false),
    s = sim.state,
    a = stand(sim, 'forge'),
    b = stand(sim, 'generator', 1)
  a.wallet!.marks = 3000
  buy(s, a, 'forge')
  assert.equal(a.wallet!.marks, 3000)
  buy(s, b, 'generator')
  assert.ok(s.run!.powered)
  buy(s, a, 'forge')
  buy(s, a, 'forge')
  assert.equal(a.wallet!.marks, 1650)
  assert.deepEqual(a.wallet!.runes, { pistol: true })
  assert.equal(b.wallet!.runes, undefined)
  Object.assign(a, atRest(32, platform))
  buy(s, a, 'fence')
  assert.equal(Boolean(s.run!.arc), false)
  a.x = 36
  buy(s, a, 'shotgun')
  assert.equal(a.weapon, 'shotgun')
  assert.ok(a.wallet!.runes?.pistol)
  // Return to the sidearm for a controlled body hit.
  a.weapon = a.wallet!.gun = 'pistol'
  a.x = 32
  const e = s.enemies[0]
  s.enemies = [e]
  Object.assign(e, { rise: undefined, x: 38, z: platform, hp: 300 })
  send(sim, { melee: true, pitch: 0.16 })
  sim.step()
  assert.equal(e.hp, 300 - Math.round(34 * 1.6))
})
test('The fence is authoritative, deals area damage only to zombies and charges just one player', () => {
  const sim = start(false),
    s = sim.state,
    a = stand(sim, 'fence'),
    b = stand(sim, 'fence', 1)
  a.z = b.z = fixtures.fence.z - 2.45
  a.wallet!.marks = b.wallet!.marks = 700
  buy(s, a, 'fence')
  assert.equal(Boolean(s.run!.arc), false)
  s.run!.powered = true
  for (const [i, e] of s.enemies.entries())
    Object.assign(e, { rise: undefined, x: arcZone.x - 5 + i, z: arcZone.z - 0.3 })
  const outside = s.enemies.at(-1)!
  outside.x = arcZone.x + 12
  for (const i of [0, 1]) send(sim, { buy: 'fence' }, i)
  const hits = sim.step().filter((e) => e.type === 'hit' && e.source === 'arc')
  assert.equal(hits.length, 8)
  assert.equal(a.wallet!.marks + b.wallet!.marks, 1050)
  assert.equal(s.run!.arc?.owner, a.id)
  assert.equal(outside.hp, 95)
  advance(sim, HZ / 2)
  assert.equal(s.enemies.length, 1)
  assert.deepEqual(
    s.players.map((p) => p.hp),
    [100, 100],
  )
  const bank = b.wallet!.marks
  buy(s, b, 'fence')
  assert.equal(b.wallet!.marks, bank)
  s.tick = s.run!.arc!.start + arcZone.cooldown * HZ
  buy(s, b, 'fence')
  assert.equal(b.wallet!.marks, bank - 350)
})
function ring() {
  const sim = start(false),
    s = sim.state
  stand(sim, 'bell', 0)
  stand(sim, 'bell', 1)
  s.run!.nextWave = s.tick + 90
  s.run!.wave = 4
  s.enemies = []
  for (const i of [0, 1]) send(sim, { buy: 'bell' }, i)
  sim.step()
  assert.equal(s.enemies.length, 1)
  assert.equal(s.enemies[0].kind, 'hammerBoss')
  assert.equal(s.run!.trial?.status, 'active')
  return sim
}
test('One optional judge, one payout per player, then an independent wave-five boss', () => {
  const sim = ring(),
    s = sim.state,
    e = s.enemies[0]
  const p = s.players[0]
  Object.assign(e, { rise: undefined, x: p.x + 5, z: p.z, hp: 1 })
  send(sim, { melee: true, pitch: 0 })
  sim.step()
  assert.equal(s.run!.trial!.status, 'won')
  payKill(s, e, p.id, new Set(), false)
  assert.deepEqual(
    s.players.map((a) => a.wallet!.marks),
    [trialReward, trialReward],
  )
  send(sim, { buy: 'bell' })
  sim.step()
  assert.equal(s.enemies.length, 0)
  advance(sim, s.run!.nextWave - s.tick)
  assert.equal(s.run!.wave, 5)
  assert.equal(s.enemies.filter((e) => e.kind === 'hammerBoss').length, 1)
  assert.notEqual(s.enemies.find((e) => e.kind === 'hammerBoss')!.id, e.id)
})
test('Timed out bell is spent. No reward, stuck intermission or second attempt', () => {
  const sim = ring(),
    s = sim.state
  s.tick += trialSeconds * HZ
  sim.step()
  assert.equal(s.run!.trial?.status, 'failed')
  assert.equal(s.players[0].wallet!.earned, 0)
  assert.equal(s.run!.wave, 5)
  send(sim, { buy: 'bell' })
  sim.step()
  assert.equal(s.enemies.filter((e) => e.kind === 'hammerBoss').length, 1)
})
test('Every fixture has a solid core and is reachable on foot from the depot', () => {
  const queue = [{ x: 32, z: platform, passages: allOpen }],
    seen = new Set<string>()
  const pending = new Set(Object.keys(fixtures) as Service[])
  for (const id of pending) assert.ok(!walkable(fixtures[id]))
  for (let i = 0; i < queue.length && pending.size; i++) {
    const p = queue[i]
    for (const id of pending) {
      const f = fixtures[id]
      if (Math.hypot(p.x - f.x, p.z - f.z) < 3) pending.delete(id)
    }
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const q = { x: p.x + dx, z: p.z + dz, passages: allOpen },
        k = q.x + ',' + q.z
      if (!seen.has(k) && walkable(q) && clear(p, q, BODY)) {
        seen.add(k)
        queue.push(q)
      }
    }
  }
  assert.deepEqual([...pending], [])
})
