import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { vortex, type Input } from '../shared/game'

function setup(count = 1) {
  const sim = new Simulation(count === 1, false, false, true)
  const ids = ['a', 'b', 'c'].slice(0, count)
  for (const id of ids) sim.add(id)
  for (const id of ids) sim.ready(id)
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.director!.next = 10000
  for (const player of s.players) {
    Object.assign(player, { x: 73, z: -66, yaw: Math.PI / 2 })
    player.progress!.owned = ['pull', 'fire', 'black']
    player.progress!.slots = ['pull', 'black', 'fire']
  }
  function send(extra: Partial<Input> = {}, player = p) {
    sim.input(player.id, {
      seq: player.ack + 1,
      round: s.round,
      yaw: p.yaw,
      pitch: 0.1,
      sprint: false,
      dash: false,
      jump: false,
      forward: 0,
      right: 0,
      power: null,
      melee: false,
      ...extra,
    })
  }
  return { sim, s, p, send, spawn: sim['spawn'].bind(sim) }
}
test('Pull follows the caster, interrupts contact from all sides and ignites the group once', () => {
  const { sim, s, p, send, spawn } = setup()
  const group = Array.from({ length: 12 }, (_, i) =>
    spawn(i === 0 ? 72 : 77 + i * 0.5, -66 + (i % 3) - 1, i % 3 ? 'driver' : 'runner'),
  )
  const boss = spawn(74, -66, 'hammerBoss')
  for (const e of [...group, boss]) {
    e.attacking = true
    e.attackStart = 0
    e.attackTicks = 1
  }
  const hp = group[1].hp
  for (let i = 0; i < vortex.draw + vortex.hold; i++) {
    send({ power: 'pull', forward: i < 7 ? 1 : 0 })
    sim.step()
    assert.equal(p.hp, 100)
    assert.ok(s.enemies.every((e) => e.suction && !e.attacking && !e.blackBurning))
  }
  assert.ok(p.x > 73)
  const events = sim.step()
  assert.equal(events.filter((e) => e.type === 'cast' && e.vortex === 'burst').length, 1)
  assert.equal(p.vortex?.origin?.x, p.x)
  assert.equal(hp - group[1].hp, 45)
  assert.ok(group.every((e) => !e.suction && e.blackBurning?.owner === p.id))
  const x = p.vortex!.origin!.x
  for (let i = 0; i < 12; i++) {
    send({ forward: 1 })
    sim.step()
  }
  assert.equal(p.vortex?.origin?.x, x)
  assert.equal(hp - group[1].hp, 69)
})
test('Resistance limits displacement, impact and burn duration. Distant targets remain free', () => {
  const { sim, p, send, spawn } = setup()
  const enemies = (['driver', 'heavy', 'hammerBoss'] as const).map((kind) => spawn(82, -66, kind))
  const far = spawn(93, -66, 'driver')
  const before = enemies.map((e) => e.hp)
  send({ power: 'pull' })
  for (let i = 0; i < vortex.draw + vortex.hold; i++) sim.step()
  assert.ok(enemies[0].x < enemies[1].x && enemies[1].x < enemies[2].x)
  assert.ok(enemies[2].x > 79)
  sim.step()
  assert.deepEqual(
    enemies.map((e, i) => before[i] - e.hp),
    [45, 32, 20],
  )
  assert.deepEqual(
    enemies.map((e) => e.blackBurning!.until - p.vortex!.burst),
    [120, 72, 48],
  )
  assert.ok(!far.suction && !far.blackBurning)
})
test('All three unlocks and bindings are required for an evolved Pull', () => {
  for (const owned of [false, true]) {
    const { sim, p, send } = setup()
    if (owned) p.progress!.slots[2] = null
    else p.progress!.owned = ['black', 'pull']
    send({ power: 'pull' })
    assert.ok(sim.step().some((e) => e.type === 'windup' && e.power === 'pull'))
    assert.equal(p.vortex, undefined)
  }
})
test('Co-op draws have one owner per enemy and release on disconnect', () => {
  const { sim, s, p, send, spawn } = setup(3)
  const e = spawn(80, -66, 'heavy')
  send({ power: 'pull' })
  send({ power: 'pull' }, s.players[1])
  sim.step()
  assert.equal(e.suction?.owner, p.id)
  sim.remove(p.id)
  sim.step()
  assert.equal(e.suction?.owner, 'b')
  const hp = e.hp
  for (let i = 1; i < vortex.draw + vortex.hold; i++) sim.step()
  assert.equal(hp - e.hp, 32)
  assert.equal(e.blackBurning?.owner, 'b')
})
