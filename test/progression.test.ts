import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { payKill } from '../server/survival'
import { applyProgress, waveXP } from '../server/progression'
import { HZ, DURATION, POWERS, type Input, type Power } from '../shared/game'
import {
  cards,
  eligible,
  freshProgress,
  thresholds,
  type CardId,
  type ProgressAction,
} from '../shared/progression'

function start(solo = true) {
  const sim = new Simulation(solo, false, false, true)
  for (const id of solo ? ['a'] : ['a', 'b']) {
    sim.add(id)
    sim.ready(id)
  }
  // Legacy draft mode is retained for these regression tests only.
  sim.state.run!.freeLevelCards = true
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

test('Ashen Valley only accepts equipped server-owned powers, even from a crafted client', () => {
  const sim = start(),
    s = sim.state,
    p = s.players[0]
  assert.deepEqual(p.progress, freshProgress())
  for (const power of ['core', 'pull', 'cut'] as const) {
    send(sim, { power })
    assert.deepEqual(
      sim.step().filter((e) => e.type === 'windup'),
      [],
    )
    assert.equal(p.cooldowns[power], 0)
  }
  advance(sim, 25)
  assert.equal(p.energy, 100)
  assert.equal(s.cores.length, 0)
  send(sim, { power: 'push' })
  assert.ok(sim.step().some((e) => e.type === 'windup' && e.power === 'push'))
})

test('Unlisted, stale, malformed or repeated choices cannot grant a card or trigger combat', () => {
  const sim = start(),
    s = sim.state,
    p = s.players[0],
    build = p.progress!
  Object.assign(s.run!.director!, {
    queued: 0,
    spawned: s.run!.director!.budget,
    defeated: s.run!.director!.budget,
  })
  s.enemies = []
  sim.step()
  const draft = structuredClone(build.draft!)
  for (const action of [
    { kind: 'pick', level: 2, card: 'orbit' },
    { kind: 'pick', level: 2, card: '__proto__' },
    { kind: 'pick', level: 3, card: 'pull' },
    { kind: 'pick', level: 2, card: 'pull', slot: 3 },
    { kind: 'pick', level: 2, card: 'pull', slot: -1 },
    { kind: 'pick', level: 2, card: 'pull', slot: 0.5 },
    { kind: 'bind', power: 'core', slot: 1 },
    { kind: 'pick', level: 2, card: ['pull'] },
  ]) {
    send(sim, { progress: action as ProgressAction, melee: true, power: 'push' })
    assert.deepEqual(sim.step(), [])
    assert.deepEqual(build.draft, draft)
    assert.deepEqual(build.owned, [])
  }
  const progress: ProgressAction = { kind: 'pick', level: 2, card: 'pull' }
  send(sim, { progress, round: s.round - 1 })
  sim.step()
  assert.ok(build.draft)
  send(sim, { progress, melee: true, power: 'pull', equip: 'pistol' })
  assert.deepEqual(sim.step(), [])
  assert.equal(p.weapon, 'katana')
  send(sim, { progress })
  sim.step()
  assert.deepEqual(build.owned, ['pull'])
  assert.deepEqual(build.slots, ['pull', null, null])
  assert.equal(p.energy, 100)
  send(sim, { power: 'pull' })
  assert.ok(sim.step().some((e) => e.type === 'windup' && e.power === 'pull'))
})

test('Distinct, prerequisite-safe drafts and at most one decision per intermission', () => {
  const p = start().state.players[0]
  for (let pass = 0; pass < 72; pass++) {
    const b = (p.progress = freshProgress())
    for (let wave = 1; wave <= 4; wave++) {
      b.xp = thresholds(true)[wave]
      waveXP(p, wave, 10, true)
      const { choices, level } = b.draft!
      assert.equal(level, wave + 1)
      assert.equal(new Set(choices).size, 3)
      assert.ok(choices.every((id) => eligible(b, id)))
      if (wave === 1) {
        assert.ok(choices.includes('pull'))
        assert.ok(choices.filter((id) => cards[id].kind === 'unlock').length >= 2)
      }
      if (wave === 2 && !b.owned.includes('force')) assert.ok(choices.includes('force'))
      applyProgress(b, { kind: 'pick', card: choices[pass % 3], level }, 11)
      assert.equal(b.owned.length, wave)
    }
    waveXP(p, 5, 12, true)
    assert.equal(b.level, 5)
    assert.equal(b.draft, undefined)
  }
})

test('Co-op grants separate credit for kills and assists, including elites and boss', () => {
  const sim = start(false),
    s = sim.state,
    [a, b] = s.players,
    e = s.enemies[0]
  for (const kind of ['driver', 'heavy', 'spitter', 'hammerBoss'] as const) {
    payKill(s, { ...e, kind }, a.id, new Set([a.id, b.id]), true)
  }
  assert.equal(a.progress!.xp, 12 + 28 + 30 + 125)
  assert.equal(b.progress!.xp, 9 + 21 + 23 + 94)
  assert.notEqual(a.wallet!.marks, a.progress!.xp)
  payKill(s, e, b.id, new Set(), false)
  assert.equal(a.progress!.xp, 195)
  assert.equal(b.progress!.xp, 159)
  const marks = b.wallet!.marks
  payKill(s, e, a.id, new Set(), false, b.id)
  assert.equal(b.progress!.xp, 168)
  assert.equal(b.wallet!.marks, marks)
})

test('One player can act while their partner waits. Timeout takes card one before the next wave', () => {
  const sim = start(false),
    s = sim.state,
    [a, b] = s.players
  Object.assign(s.run!.director!, {
    queued: 0,
    spawned: s.run!.director!.budget,
    defeated: s.run!.director!.budget,
  })
  s.enemies = []
  sim.step()
  const first = b.progress!.draft!.choices[0]
  assert.equal(b.progress!.xp, 100)
  send(sim, { progress: { kind: 'pick', level: 2, card: 'pull' } })
  sim.step()
  send(sim, { power: 'pull' })
  assert.ok(sim.step().some((e) => e.type === 'windup' && e.player === a.id))
  advance(sim, b.progress!.draft!.ends - s.tick - 1)
  assert.ok(b.progress!.draft)
  sim.step()
  assert.deepEqual(b.progress!.owned, [first])
  assert.equal(b.progress!.draft, undefined)
  assert.deepEqual(a.progress!.owned, ['pull'])
  advance(sim, s.run!.nextWave - s.tick)
  assert.equal(s.run!.wave, 2)
})

test('Binding swaps slots, keeps push fixed, rejects unowned powers, resets on rematch', () => {
  const sim = start(),
    s = sim.state,
    p = s.players[0],
    b = p.progress!
  b.owned = ['pull', 'core']
  b.slots = ['pull', 'core', null]
  for (const [power, slot] of [
    ['pull', 1],
    ['core', 2],
    ['cut', 1],
    ['push', 2],
    ['pull', 99],
  ] as const) {
    send(sim, { progress: { kind: 'bind', power, slot } as ProgressAction })
    sim.step()
  }
  assert.deepEqual(b.slots, [null, 'pull', 'core'])
  p.hp = 0
  sim.step()
  sim.ready('a')
  assert.deepEqual(s.players[0].progress, freshProgress())
})

function fight(power: Power | null, upgrades: CardId[], d = 4) {
  const sim = start(),
    s = sim.state,
    p = s.players[0],
    e = s.enemies[0]
  s.enemies = [e]
  Object.assign(e, { rise: undefined, x: p.x + d, z: p.z, hp: 500 })
  p.energy = 60
  if (power && power !== 'push') {
    p.progress!.owned.push(power)
    p.progress!.slots[0] = power
  }
  p.progress!.owned.push(...upgrades)
  send(sim, { power, melee: !power })
  advance(sim, 1 + (power ? POWERS[power].windup : 3))
  return { p, e, s }
}

test('Power upgrades change push displacement, pull reach, cut damage and core lifetime', () => {
  assert.ok(fight('push', ['force']).e.x > fight('push', []).e.x)
  assert.equal(fight('pull', [], 15).e.hp, 500)
  assert.equal(fight('pull', ['reach'], 15).e.hp, 488)
  assert.equal(fight('cut', []).e.hp, 400)
  assert.equal(fight('cut', ['rift']).e.hp, 365)
  assert.equal(fight('core', []).s.cores[0].life, DURATION)
  assert.equal(fight('core', ['orbit']).s.cores[0].life, DURATION + HZ)
})

test('Passives change only the owner’s energy, blade refunds and cooldowns', () => {
  assert.equal(fight(null, ['blade'], 2).p.energy - fight(null, [], 2).p.energy, 3)
  assert.equal(
    fight('push', ['haste']).p.cooldowns.push,
    Math.round(POWERS.push.cooldown * 0.8) - POWERS.push.windup,
  )
  const sim = start(false),
    [a, b] = sim.state.players
  a.energy = b.energy = 0
  a.progress!.owned.push('flow')
  advance(sim, HZ)
  assert.deepEqual([a.energy, b.energy], [15, 10])
})
test('Equal contributions without assists give both teammates four decisions before the boss', () => {
  const sim = start(false),
    s = sim.state,
    [a, b] = s.players
  for (let wave = 1; wave <= 4; wave++) {
    const crew = Array.from({ length: s.run!.director!.budget }, (_, i) => s.enemies[i % s.enemies.length])
    for (const [i, e] of crew.entries()) payKill(s, e, (i % 2 ? a : b).id, new Set(), false)
    Object.assign(s.run!.director!, {
      queued: 0,
      spawned: s.run!.director!.budget,
      defeated: s.run!.director!.budget,
    })
    s.enemies = []
    sim.step()
    for (const p of s.players) assert.equal(p.progress!.draft?.level, wave + 1)
    advance(sim, s.run!.nextWave - s.tick)
  }
  assert.equal(s.run!.wave, 5)
  for (const p of s.players) assert.equal(p.progress!.owned.length, 4)
})
