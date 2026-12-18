import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { payKill } from '../server/survival'
import { HZ, MATCH, type Input } from '../shared/game'
import { offers, openingTicks, waves } from '../shared/survival'
import { walkable } from '../shared/game'
import { armLength } from '../shared/camera'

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

test('Five cleared waves bring the coach, including a boss, independent of the old clock', () => {
  const sim = start(),
    s = sim.state
  s.tick += MATCH
  s.run!.director!.next += MATCH
  sim.step()
  assert.equal(s.phase, 'playing')
  assert.equal(s.run!.wave, 1)
  for (let i = 0; i < waves.length; i++) {
    assert.equal(s.run!.wave, i + 1)
    assert.deepEqual(
      s.enemies.map((e) => e.kind),
      waves[i],
    )
    assert.ok(s.enemies.every((e) => e.x < 48))
    Object.assign(s.run!.director!, {
      queued: 0,
      spawned: s.run!.director!.budget,
      defeated: s.run!.director!.budget,
    })
    s.enemies = []
    sim.step()
    if (i < 4) {
      const bank = s.players[0].wallet!.marks
      advance(sim, 10 * HZ - 1)
      assert.equal(s.players[0].wallet!.marks, bank)
      assert.equal(s.enemies.length, 0)
      sim.step()
    }
  }
  assert.equal(s.phase, 'playing')
  assert.ok(s.run!.bus)
  advance(sim, 5 * HZ)
  Object.assign(s.players[0], { x: -14, z: -60 })
  advance(sim, 16 * HZ + 1)
  assert.equal(s.run!.wave, 6)
  assert.ok(s.enemies.some((e) => e.kind === 'frostMage'))
  assert.equal(s.enemies.filter((e) => e.fang).length, 1)
  assert.ok(s.players[0].x < -200)
  assert.ok(s.enemies.length)
  for (const wave of [6, 7, 8, 9, 10, 11]) {
    assert.equal(s.run!.wave, wave)
    const d = s.run!.director!
    Object.assign(d, { queued: 0, spawned: d.budget, defeated: d.budget })
    s.enemies = []
    sim.step()
    advance(sim, 10 * HZ)
    assert.ok(Number.isFinite(s.players[0].progress!.xp))
    assert.ok(s.enemies.length)
  }
  s.players[0].hp = 0
  sim.step()
  assert.equal(s.phase, 'lost')
  const player = s.players[0]
  player.wallet!.heart = true
  s.run!.opened = 42
  sim.ready('a')
  assert.equal(s.run!.opened, 0)
  assert.equal(s.players[0].gateLocked, true)
  assert.equal(s.players[0].wallet!.marks, 0)
  assert.equal(s.players[0].wallet!.heart, false)
  assert.equal(s.players[0].hp, 100)
  assert.equal(s.run!.wave, 1)
  assert.equal(s.round, 2)
})

test('Station checks range, ownership, balance and input sequence on server', () => {
  const sim = start(),
    p = sim.state.players[0],
    w = p.wallet!
  send(sim, { equip: 'shotgun' })
  sim.step()
  assert.equal(p.weapon, 'katana')
  w.marks = 2000
  send(sim, { buy: 'shotgun' })
  sim.step()
  assert.equal(w.marks, 2000)
  p.x = 36
  send(sim, { buy: 'shotgun' })
  sim.step()
  send(sim, { buy: 'shotgun' })
  sim.step()
  assert.equal(w.marks, 1300)
  assert.equal(p.weapon, 'shotgun')
  send(sim, { buy: 'rifle', seq: p.ack })
  sim.step()
  assert.equal(w.gun, 'shotgun')
  send(sim, { buy: 'rifle' })
  sim.step()
  assert.equal(w.gun, 'rifle')
  assert.equal(w.marks, 200)
  send(sim, { buy: 'shotgun' })
  sim.step()
  assert.equal(w.gun, 'rifle')
})

test('Duo pays once, collision lasts through opening, Titanherz is personal', () => {
  const sim = start(false),
    s = sim.state
  Object.assign(s.run!.director!, {
    queued: 0,
    spawned: s.run!.director!.budget,
    defeated: s.run!.director!.budget,
  })
  s.enemies = []
  const [a, b] = s.players
  for (const p of s.players) {
    p.x = 47
    p.wallet!.marks = 3000
  }
  assert.ok(armLength(a, -Math.PI / 2, 0, 4) < 1)
  send(sim, { forward: 1, dash: true, jump: true })
  advance(sim, 8)
  assert.ok(a.x < 48)
  advance(sim, 22)
  for (const [index, p] of s.players.entries()) {
    assert.equal(p.progress!.draft, undefined)
  }
  sim.step()
  const total = a.wallet!.marks + b.wallet!.marks
  send(sim, { buy: 'gate' }, 1)
  send(sim, { buy: 'gate' })
  sim.step()
  assert.ok(s.run!.opened)
  assert.equal(a.wallet!.marks + b.wallet!.marks, total - offers.gate.price)
  advance(sim, openingTicks - 1)
  assert.ok(s.players.every((p) => p.gateLocked))
  sim.step()
  assert.ok(s.players.every((p) => !p.gateLocked))
  assert.equal(armLength(a, -Math.PI / 2, 0, 4), 4)
  for (let i = 0; i < 55; i++) {
    send(sim, { forward: 1 })
    send(sim, { forward: 1 }, 1)
    sim.step()
  }
  assert.ok(s.players.every((p) => p.x > 55))
  a.x = offers.heart.x
  a.z = offers.heart.z + 2
  a.hp = 35
  const money = a.wallet!.marks
  send(sim, { buy: 'heart' })
  sim.step()
  send(sim, { buy: 'heart' })
  sim.step()
  assert.equal(a.hp, 150)
  assert.equal(a.wallet!.marks, money - offers.heart.price)
  assert.equal(b.hp, 100)
  assert.equal(b.wallet!.heart, false)
})

test('Cooperative assists and headshot bonuses credit only contributors', () => {
  const sim = start(false),
    s = sim.state
  const [a, b] = s.players
  payKill(s, s.enemies[0], a.id, new Set([a.id, b.id]), true)
  assert.equal(a.wallet!.marks, 135)
  assert.equal(b.wallet!.marks, 60)
  payKill(s, s.enemies[1], b.id, new Set([b.id]), false)
  assert.equal(a.wallet!.marks, 135)
  assert.equal(b.wallet!.earned, 160)
})

test('An enemy pursues a player into the market after unlocking', () => {
  const sim = start(),
    s = sim.state,
    p = s.players[0]
  s.enemies = s.enemies.slice(0, 1)
  Object.assign(s.enemies[0], { rise: undefined, x: 42, z: offers.gate.z, passages: 1 })
  Object.assign(p, { x: 58, z: offers.gate.z, passages: 1, gateLocked: false })
  s.run!.opened = 1
  s.run!.unlocked = { gate: 1 }
  advance(sim, 135)
  assert.ok(s.enemies[0].x > 48)
})

test('Bus waits for everyone including downed players and transports the party together', () => {
  const sim = start(false),
    s = sim.state
  s.enemies = []
  s.run!.wave = 5
  s.run!.bus = { arrival: s.tick }
  advance(sim, 5 * HZ)
  const [a, b] = s.players
  Object.assign(a, { x: -14, z: -60 })
  advance(sim, 10 * HZ)
  assert.equal(s.run!.bus.departure, undefined)
  Object.assign(b, { x: -16, z: -60, hp: 0, downed: true })
  sim.step()
  assert.equal(s.run!.bus.departure, undefined)
  Object.assign(b, { hp: 50, downed: false })
  sim.step()
  assert.ok(s.run!.bus.departure)
  advance(sim, 8 * HZ)
  assert.ok(s.players.every((p) => p.x < -90 && p.x > -160))
  advance(sim, 8 * HZ)
  assert.equal(s.run!.wave, 6)
  assert.ok(s.enemies.some((e) => e.kind === 'frostMage'))
  assert.equal(s.enemies.filter((e) => e.fang).length, 1)
  assert.ok(s.players.every((p) => p.x < -200))
})

test('West exit opens after five, four players enter through the aisle with movement inputs', () => {
  const sim = new Simulation(false, false, false, true),
    s = sim.state
  for (const id of ['a', 'b', 'c', 'd']) sim.add(id)
  for (const p of s.players) sim.ready(p.id)
  assert.equal(walkable({ x: -27, z: -60, passages: 127 }), false)
  s.enemies = []
  s.run!.wave = 5
  const d = s.run!.director!
  Object.assign(d, { queued: 0, defeated: d.budget, spawned: d.budget })
  for (const p of s.players) Object.assign(p, { x: -6, z: -60 })
  sim.step()
  advance(sim, 5 * HZ)
  assert.ok(walkable({ x: -27, z: -60, passages: s.players[0].passages }))
  assert.ok(!walkable({ x: -15, z: -61.5, passages: s.players[0].passages }))
  advance(sim, 15 * HZ)
  for (let i = 0; i < 4; i++) {
    assert.equal(s.run!.bus!.departure, undefined)
    for (let k = 0; k < 65 && !s.run!.bus!.departure; k++) {
      send(sim, { yaw: -Math.PI / 2, forward: 1 }, i)
      sim.step()
    }
  }
  assert.ok(s.run!.bus!.departure)
  advance(sim, 16 * HZ)
  assert.equal(s.run!.wave, 6)
  assert.ok(s.enemies.some((e) => e.kind === 'frostMage'))
  assert.equal(s.enemies.filter((e) => e.fang).length, 1)
  assert.equal(new Set(s.players.map((p) => p.z)).size, 4)
  assert.ok(s.players.every((p) => walkable(p)))
  assert.ok(s.enemies.every((e) => walkable(e)))
})
