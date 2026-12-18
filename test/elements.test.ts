import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { igniteBlack, chainTargets, shock, ignite, tickBurns } from '../server/elements'
import { applyProgress } from '../server/progression'
import { POWERS, type Power } from '../shared/game'
import { eligible, type CardId } from '../shared/progression'

function arena() {
  const sim = new Simulation(true, false, false, true)
  sim.add('one')
  sim.ready('one')
  const s = sim.state,
    p = s.players[0]
  s.enemies = []
  s.run!.director!.next = 10000
  Object.assign(p, { x: 73, z: -66 })
  for (let i = 0; i < 9; i++) sim['spawn'](78 + Math.floor(i / 3) * 1.6, -66 + ((i % 3) - 1) * 1.6, 'driver')
  return { sim, s, p }
}
function cast(sim: Simulation, power: Power, cards: CardId[] = [], bind = true) {
  const p = sim.state.players[0]
  p.progress!.owned.push(...cards)
  if (bind && power !== 'push') p.progress!.slots[0] = power
  sim.input(p.id, {
    round: sim.state.round,
    seq: p.ack + 1,
    yaw: Math.PI / 2,
    pitch: power === 'black' ? 0.16 : 0.08,
    sprint: false,
    jump: false,
    dash: false,
    forward: 0,
    right: 0,
    power,
    melee: false,
  })
  return Array.from({ length: POWERS[power].windup + 1 }, () => sim.step()).flat()
}
test('An invented binding cannot grant lightning. A chain strikes unique visible targets once', () => {
  const { sim, s, p } = arena()
  assert.equal(cast(sim, 'lightning').length, 0)
  const results = cast(sim, 'lightning', ['lightning', 'overload'])
  const hits = results.filter((e) => e.type === 'hit')
  assert.equal(hits.length, 6)
  assert.equal(new Set(hits.map((e) => e.enemy)).size, 6)
  const shocked = s.enemies.filter((e) => e.shocked)
  assert.equal(shocked.length, 6)
  assert.ok(shocked.every((e) => e.shocked?.amplified))
  p.progress!.owned.push('chain')
  assert.equal(chainTargets(s, p, Math.PI / 2, 0.08).length, 8)
  assert.equal(chainTargets(s, p, -Math.PI / 2, 0).length, 0)
  for (let i = 0; i < 45; i++) sim.step()
  assert.ok(!s.enemies.some((e) => e.shocked))
})
test('Resistance and overload use one bounded status per enemy', () => {
  const { s } = arena()
  for (const [i, kind] of (['driver', 'heavy', 'hammerBoss'] as const).entries()) {
    const e = s.enemies[i]
    e.kind = kind
    shock(e, 1, true)
    shock(e, 1)
    assert.deepEqual(e.shocked, { until: 46, stunUntil: 1 + [20, 7, 0][i], amplified: true })
  }
})
test('A fourth power goes into reserve and can be rebound without adding slots', () => {
  const b = arena().p.progress!
  b.owned = ['pull', 'core', 'cut']
  b.slots = ['pull', 'core', 'cut']
  b.draft = { level: 5, ends: 100, choices: ['lightning'] }
  applyProgress(b, { kind: 'pick', level: 5, card: 'lightning' }, 1)
  assert.deepEqual(b.slots, ['pull', 'core', 'cut'])
  applyProgress(b, { kind: 'bind', power: 'lightning', slot: 1 }, 2)
  assert.deepEqual(b.slots, ['pull', 'lightning', 'cut'])
})

test('Fire cone rejects rear targets, burns without immobilizing, and respects the equipped slot', () => {
  const { sim, s, p } = arena()
  assert.equal(cast(sim, 'fire').length, 0)
  const rear = sim['spawn'](69, -66, 'driver')
  cast(sim, 'fire', ['fire', 'hellfire'])
  const hot = s.enemies[0],
    x = hot.x
  assert.ok(hot.burning)
  assert.equal(hot.burning.until, s.tick + 150)
  assert.equal(rear.burning, undefined)
  assert.equal(hot.hp, 41)
  for (let i = 0; i < 15; i++) sim.step()
  assert.equal(hot.hp, 31)
  assert.ok(hot.x < x)
  assert.equal(p.progress!.slots.length, 3)
})
test('Reigniting preserves the damage clock. A secondary burn cannot propagate', () => {
  const { s, p } = arena()
  p.progress!.owned = ['fire', 'spread']
  const [a, b, c] = s.enemies
  s.enemies = [a, b, c]
  ignite(a, p, 0)
  ignite(a, p, 12)
  const hit: number[] = []
  for (let i = 1; i <= 102; i++) {
    s.tick = i
    tickBurns(s, (e) => hit.push(e.id))
  }
  assert.equal(hit.filter((id) => id === a.id).length, 6)
  assert.equal(a.burning, undefined)
  assert.equal(b.burning?.spread, false)
  assert.equal(c.burning, undefined)
})
test('Inferno and Tempest require their component powers and an evolution card', () => {
  for (const evolved of [false, true]) {
    const { sim, s } = arena()
    cast(sim, 'push', evolved ? ['fire', 'inferno'] : ['fire'])
    assert.equal(!!s.enemies[0].burning, evolved)
    assert.ok(s.enemies[0].stagger)
    const storm = arena()
    cast(storm.sim, 'core', evolved ? ['core', 'lightning', 'tempest'] : ['core', 'lightning'])
    assert.equal(!!storm.s.cores[0].electric, evolved)
    for (let i = 0; i < 31; i++) storm.sim.step()
    assert.equal(
      storm.s.enemies.some((e) => !!e.shocked && e.hp < 95),
      evolved,
    )
  }
})

test('Black fire requires fire, ownership, energy and an unobstructed target', () => {
  for (const failure of ['locked', 'energy', 'range', 'behind', 'wall', 'noFire']) {
    const { sim, p, s } = arena()
    const pr = p.progress!
    assert.ok(!eligible(pr, 'black'))
    pr.owned = ['fire']
    assert.ok(eligible(pr, 'black'))
    if (failure !== 'locked') pr.owned.push('black')
    if (failure === 'energy') p.energy = 1
    if (failure === 'range' || failure === 'behind')
      for (const e of s.enemies) e.x = failure === 'range' ? 98 : 65
    if (failure === 'wall') {
      p.z = -60
      for (const e of s.enemies) {
        e.z = -60
        e.x = 86
      }
    }
    if (failure === 'noFire') pr.owned = ['black']
    const events = cast(sim, 'black')
    assert.equal(
      events.some((e) => e.type === 'windup'),
      false,
      failure,
    )
    assert.equal(p.cooldowns.black, 0)
  }
})
test('Owned black fire can be cast directly outside the three main slots', () => {
  const { sim } = arena()
  const events = cast(sim, 'black', ['fire', 'black'], false)
  assert.ok(events.some((e) => e.type === 'cast' && e.power === 'black'))
})
test('Black fire locks one moving body and deals its first tick after ignition', () => {
  const { sim, s, p } = arena()
  const events = cast(sim, 'black', ['fire', 'black'])
  const locked = s.enemies.filter((e) => e.blackBurning)
  assert.equal(locked.length, 1)
  assert.equal(events.filter((e) => e.type === 'cast' && e.target === locked[0].id).length, 1)
  assert.equal(p.cooldowns.black, 300 - 17)
  const x = locked[0].x
  for (let i = 0; i < 12; i++) sim.step()
  assert.ok(locked[0].x < x)
  assert.equal(locked[0].hp, 71)
})
test('One four-second clock per victim in rain, including resistant bosses and mages', () => {
  const { s } = arena()
  s.run!.wave = 4
  const kinds = ['driver', 'heavy', 'hammerBoss', 'fireMage'] as const
  const totals = [0, 0, 0, 0]
  for (const [i, kind] of kinds.entries()) {
    const e = s.enemies[i]
    e.kind = kind
    assert.ok(igniteBlack(e, 'one', 0))
    assert.ok(!igniteBlack(e, 'two', 2))
  }
  for (let i = 1; i <= 180; i++) {
    s.tick = i
    tickBurns(s, (e, owner, n, source) => {
      assert.equal(owner, 'one')
      assert.equal(source, 'black')
      totals[s.enemies.indexOf(e)] += n
    })
  }
  assert.deepEqual(totals, [240, 190, 140, 240])
  assert.ok(!s.enemies.some((e) => e.blackBurning))
})
test('Eclipse lights captured enemies and spreads once to at most three at collapse', () => {
  const { sim, s } = arena()
  cast(sim, 'core', ['fire', 'black', 'core', 'eclipse'])
  assert.ok(s.enemies.some((e) => e.capturedBy && e.blackBurning))
  while (s.cores[0].life > 1) sim.step()
  const core = s.cores[0]
  const near = Array.from({ length: 5 }, (_, i) => sim['spawn'](core.x - 11, core.z + i * 0.35, 'driver'))
  sim.step()
  sim.step()
  assert.equal(near.filter((e) => e.blackBurning).length, 3)
})
test('Only an evolved push spreads on hard landing', () => {
  for (const evolved of [false, true]) {
    const { sim, s } = arena()
    const e = s.enemies[1]
    s.enemies = [e]
    e.hp = 300
    igniteBlack(e, 'one', s.tick)
    const neighbor = sim['spawn'](85, -66, 'driver')
    cast(sim, 'push', evolved ? ['fire', 'black', 'cinder'] : ['fire', 'black'])
    assert.ok(!neighbor.blackBurning)
    for (let i = 0; i < 22; i++) sim.step()
    assert.equal(!!neighbor.blackBurning, evolved)
  }
})
test('Four casters in a horde share one ignition, including simultaneous casts on the same target', () => {
  const sim = new Simulation(false, false, false, true)
  const ids = ['a', 'b', 'c', 'd']
  for (const id of ids) sim.add(id)
  for (const id of ids) sim.ready(id)
  const s = sim.state
  s.enemies = []
  s.run!.director!.next = 10000
  for (let j = 0; j < 48; j++)
    sim['spawn'](79 + Math.floor(j / 7) * 1.45, -66 + ((j % 7) - 3) * 1.24, 'heavy')
  for (const [i, p] of s.players.entries()) {
    Object.assign(p, { x: 73, z: -66 })
    const power = (['black', 'black', 'lightning', 'fire'] as const)[i]
    p.progress!.owned = ['fire', 'black', 'lightning']
    p.progress!.slots = ['fire', 'black', 'lightning']
    sim.input(p.id, {
      round: s.round,
      seq: 1,
      yaw: Math.PI / 2,
      pitch: 0.14,
      sprint: false,
      jump: false,
      dash: false,
      forward: 0,
      right: 0,
      power,
      melee: false,
    })
  }
  const events = Array.from({ length: 31 }, () => sim.step()).flat()
  for (const power of ['black', 'lightning', 'fire'])
    assert.equal(events.filter((e) => e.type === 'cast' && e.power === power).length, 1, power)
  assert.equal(events.filter((e) => e.type === 'hit' && e.source === 'black').length, 1)
})
test('Losing the original target during windup never ignites the next in line', () => {
  const { sim, s, p } = arena()
  p.progress!.owned = ['fire', 'black']
  p.progress!.slots[1] = 'black'
  sim.input(p.id, {
    round: s.round,
    seq: 1,
    yaw: Math.PI / 2,
    pitch: 0.16,
    sprint: false,
    jump: false,
    dash: false,
    forward: 0,
    right: 0,
    power: 'black',
    melee: false,
  })
  assert.ok(sim.step().some((e) => e.type === 'windup'))
  s.enemies.splice(1, 1)
  for (let i = 0; i < 18; i++) sim.step()
  assert.ok(!s.enemies.some((e) => e.blackBurning))
})

for (const power of ['fire', 'lightning'] as const) {
  test(power + ' reaches an airborne target above the street without hitting bystanders below', () => {
    const { sim, s, p } = arena()
    const high = sim['spawn'](85, -66, 'heavy')
    high.height = 13
    sim['resolve'](p, power, Math.PI / 2, -Math.PI / 4)
    assert.ok(power === 'fire' ? high.burning : high.shocked)
    assert.ok(s.enemies.every((e) => e === high || (!e.burning && !e.shocked)))
  })
  test(power + ' sends the upward trajectory to clients even on a miss', () => {
    const { sim, s, p } = arena()
    p.progress!.owned = [power]
    p.progress!.slots[0] = power
    sim.input(p.id, {
      round: s.round,
      seq: 1,
      yaw: Math.PI / 2,
      pitch: -1,
      sprint: false,
      jump: false,
      dash: false,
      forward: 0,
      right: 0,
      power,
      melee: false,
    })
    const events = Array.from({ length: POWERS[power].windup + 1 }, () => sim.step()).flat()
    const event = events.find((e) => e.type === 'cast' && e.power === power)
    assert.ok(event?.type === 'cast' && event.elementEnd && event.elementEnd.y > p.y + 15)
    assert.ok(!events.some((e) => e.type === 'hit'))
  })
}

test('The city facade clips both aerial casts before the elevated target', () => {
  for (const power of ['fire', 'lightning'] as const) {
    const { sim, p, s } = arena()
    p.x = 77
    const high = sim['spawn'](77, -48, 'heavy')
    high.height = 8
    sim['resolve'](p, power, 0, -0.38)
    const cast = sim['events'].find((e) => e.type === 'cast' && e.power === power)
    assert.ok(cast?.type === 'cast' && cast.elementEnd && cast.elementEnd.z <= -55)
    assert.ok(s.enemies.every((e) => !e.burning && !e.shocked))
  }
})
