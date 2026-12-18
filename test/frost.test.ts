import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { frostPass } from '../client/frostPass'
import { platform, stopX, frostX } from '../shared/valley'
import { Simulation } from '../server/simulation'
import { freezeDuration } from '../shared/magic'
import { builds } from '../shared/crew'

test('Entire swept bus volume clears all pass and fortress triangles, including mountain skirts', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  try {
    const update = frostPass(scene, new ShaderMaterial('test', scene, {}, {}))
    const sim = new Simulation(true, false, false, true)
    sim.add('a')
    sim.ready('a')
    sim.state.run!.bus = { arrival: 1, departure: 200 }
    update(sim.state.run, 250)
    const bus = scene.getMeshByName('Nachtbus')!.getBoundingInfo().boundingBox
    for (const name of ['Frostpass', 'Frostwacht', 'Westtor']) {
      const mesh = scene.getMeshByName(name)!
      const v = mesh.getVerticesData('position')!,
        idx = mesh.getIndices()!
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3,
          b = idx[i + 1] * 3,
          c = idx[i + 2] * 3
        if (
          Math.max(v[a], v[b], v[c]) < frostX + 25 + bus.minimum.x ||
          Math.min(v[a], v[b], v[c]) > stopX + bus.maximum.x
        )
          continue
        if (
          Math.min(v[a + 1], v[b + 1], v[c + 1]) + mesh.position.y > bus.maximum.y + 0.2 ||
          Math.max(v[a + 1], v[b + 1], v[c + 1]) + mesh.position.y < 0.08
        )
          continue
        assert.ok(
          Math.max(v[a + 2], v[b + 2], v[c + 2]) < platform + bus.minimum.z - 0.2 ||
            Math.min(v[a + 2], v[b + 2], v[c + 2]) > platform + bus.maximum.z + 0.2,
          name + ' triangle ' + i / 3 + ' at ' + [v[a], v[a + 1], v[a + 2]],
        )
      }
    }
  } finally {
    engine.dispose()
  }
})

function duel(coop = false) {
  const sim = new Simulation(!coop, false, false, true)
  sim.add('a')
  if (coop) sim.add('b')
  sim.ready('a')
  if (coop) sim.ready('b')
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.director!.next = 10000
  Object.assign(p, { x: frostX, z: platform, weapon: 'katana' })
  if (coop) Object.assign(s.players[1], { x: frostX, z: platform + 2 })
  const e = sim['spawn'](p.x + 10, p.z, 'frostMage')
  sim['brains'].get(e.id)!.recovery = 0
  sim.step()
  const a = e.spell!
  assert.ok(a.frost)
  assert.ok(a.end - a.release < 27 && builds.frostMage.speed > builds.fireMage.speed)
  const until = (tick: number) => {
    while (s.tick < tick) sim.step()
  }
  until(a.release)
  const send = (melee = false, power: 'push' | 'cut' | null = null, yaw = Math.PI / 2) =>
    sim.input(p.id, {
      round: s.round,
      seq: p.ack + 1,
      yaw,
      pitch: 0,
      sprint: false,
      jump: false,
      dash: false,
      forward: 0,
      right: 0,
      power,
      melee,
    })
  return { sim, s, p, e, a, until, send }
}
test('Direct ice hit freezes, suppresses attacks and thaws; a missed shot cannot freeze', () => {
  const { sim, s, p, a, until, send } = duel()
  until(a.end)
  assert.equal(p.hp, 84)
  assert.ok(p.frozenTicks)
  send(true)
  assert.ok(!sim.step().some((e) => e.type === 'swing'))
  until(a.end + freezeDuration)
  assert.equal(p.frozenTicks, undefined)
  const dodge = duel()
  dodge.p.z += 2
  dodge.until(dodge.a.end)
  assert.equal(dodge.p.hp, 100)
  assert.equal(dodge.p.frozenTicks, undefined)
})
for (const method of ['push', 'cut', 'katana', 'backwards'] as const)
  test('Ice projectile defence: ' + method, () => {
    const { s, p, a, until, send } = duel()
    if (method === 'cut') {
      p.progress!.owned.push('cut')
      p.progress!.slots[0] = 'cut'
    }
    if (method === 'katana') until(a.end - 8)
    send(
      method === 'katana',
      method === 'katana' ? null : method === 'cut' ? 'cut' : 'push',
      method === 'backwards' ? -Math.PI / 2 : Math.PI / 2,
    )
    until(a.end + 1)
    assert.equal(p.hp, method === 'backwards' ? 84 : 100)
    assert.equal(!!p.frozenTicks, method === 'backwards')
    assert.equal(s.spells?.length, 0)
  })

test('Co-op partner can intercept a bolt aimed at another player exactly once', () => {
  const { sim, s, a } = duel(true)
  assert.equal(a.to.z, platform)
  sim.input('b', {
    round: s.round,
    seq: 1,
    yaw: Math.PI / 2,
    pitch: 0,
    forward: 0,
    right: 0,
    sprint: false,
    jump: false,
    dash: false,
    melee: false,
    power: 'push',
  })
  let breaks = 0
  while (s.tick <= a.end) {
    breaks += sim.step().filter((e) => e.type === 'attack' && e.cue === 'iceBreak').length
  }
  assert.equal(breaks, 1)
  assert.ok(s.players.every((p) => p.hp === 100 && !p.frozenTicks))
})
test('Reisszahn commits to a leap and can miss', () => {
  for (const dodge of [false, true]) {
    const sim = new Simulation(true, false, false, true)
    sim.add('a')
    sim.ready('a')
    const s = sim.state,
      p = s.players[0]
    s.enemies = []
    s.run!.wave = 6
    s.run!.director!.next = 10000
    Object.assign(p, { x: -257, z: -68 })
    const e = sim['spawn'](p.x + 10 * Math.sin(-0.61), p.z + 10 * Math.cos(-0.61), 'hammerBoss')
    assert.ok(e.fang && e.hp > builds.hammerBoss.hp)
    sim['brains'].get(e.id)!.sprintReady = 0
    sim.step()
    assert.equal(e.verdict, 'rush')
    if (dodge) p.z -= 5
    for (let i = 0; i < 36; i++) sim.step()
    assert.equal(p.hp, dodge ? 100 : 61)
    if (dodge) assert.ok(e.exposedUntil! > s.tick)
  }
})
