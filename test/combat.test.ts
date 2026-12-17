import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { POWERS, SLASHES, type Input, type GameEvent } from '../shared/game'

function duel() {
  const sim = new Simulation(true)
  sim.add('a')
  sim.ready('a')
  const s = sim.state,
    p = s.players[0]
  s.enemies.length = 2
  for (const [n, e] of s.enemies.entries()) Object.assign(e, { x: p.x - 2.1, z: p.z + (n ? -0.5 : 0.5) })
  const targets = [...s.enemies]
  const events: GameEvent[] = []
  function tick(patch: Partial<Input> = {}) {
    sim.input('a', {
      seq: s.tick + 1,
      round: s.round,
      power: null,
      dash: false,
      sprint: false,
      forward: 0,
      right: 0,
      melee: false,
      jump: false,
      pitch: p.pitch,
      yaw: p.yaw,
      ...patch,
    })
    const replies = sim.step()
    events.push(...replies)
    return replies
  }
  return { sim, s, p, tick, targets, events }
}

test('Drei schnelle Klicks erzeugen drei getrennte Trefferfenster mit je einem Treffer pro Ziel', () => {
  const { s, tick, events, targets, p } = duel()
  const windows: number[] = []
  for (let n = 0; n < 36; n++) {
    const reply = tick({ melee: n < 3 })
    if (reply.some((e) => e.type === 'slash')) {
      windows.push(n)
      const hits = reply.filter((e) => e.type === 'hit')
      assert.deepEqual(
        hits.map((e) => e.enemy),
        targets.map((e) => e.id),
      )
      assert.ok(
        hits.every(
          (e) =>
            e.blade?.step === windows.length &&
            e.blade.reaction === ['light', 'heavy', 'diagonal'][windows.length - 1],
        ),
      )
      assert.ok(hits.every((e) => Math.sign(Math.sin(e.yaw - p.yaw)) === (windows.length === 2 ? 1 : -1)))
      assert.ok(hits.every((e) => e.source === 'katana' && e.kill === (n === 27)))
    } else assert.ok(!reply.some((e) => e.type === 'hit'))
  }
  assert.deepEqual(windows, [3, 14, 27])
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'swing' ? [e.step] : [])),
    [1, 2, 3],
  )
  assert.equal(s.kills, 2)
})

test('Das Ausweichen bricht den noch nicht bestätigten Schwung und die vorgemerkte Kombo ab', () => {
  const { tick, events, p } = duel()
  tick({ melee: true })
  tick({ melee: true })
  tick({ dash: true, right: 1 })
  for (let n = 0; n < 24; n++) tick()
  assert.ok(!events.some((e) => e.type === 'slash'))
  assert.equal(p.combo, 0)
})

test('Eine Pause startet wieder mit Stufe 1, während eines Angriffs bleibt Bewegung möglich', () => {
  const { tick, p, events } = duel()
  const start = p.x
  tick({ melee: true, forward: 1 })
  tick({ forward: 1 })
  tick({ forward: 1 })
  assert.ok(p.x < start)
  for (let n = 0; n < 24; n++) tick()
  assert.equal(p.combo, 0)
  tick({ melee: true })
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'swing' ? [e.step] : [])),
    [1, 1],
  )
})

test('Hallenwand und Höhenabstand sperren Treffer. Der Client kann keine Treffer oder Stufen vorgeben.', () => {
  const { tick, p, events, targets } = duel()
  Object.assign(p, { x: 0, z: 2.55, yaw: 0 })
  Object.assign(targets[0], { x: 0, z: 4.1 })
  Object.assign(targets[1], { x: 1, z: 2.4, height: 3, stagger: 12 })
  const forged = { melee: true, step: 3, damage: 10000 }
  tick(forged)
  for (let n = 0; n < SLASHES[1].windup; n++) tick()
  assert.ok(events.some((e) => e.type === 'slash' && e.step === 1))
  assert.ok(targets.every((e) => e.hp === 95))
})

test('Auch gehaltenes F blockiert die gepufferten Katanaschnitte nicht', () => {
  const { tick, events } = duel()
  for (let n = 0; n < 32; n++) tick({ power: 'push', melee: n < 3 })
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'slash' ? [e.step] : [])),
    [1, 2, 3],
  )
  assert.ok(events.some((e) => e.type === 'windup' && e.power === 'push'))
})

test('Raumriss trifft nach dem Aufladen und lässt Bewegung vor und nach dem Kontakt zu', () => {
  const { tick, events, p, targets } = duel()
  const x = p.x
  tick({ power: 'cut', forward: 1 })
  for (let n = 1; n < POWERS.cut.windup; n++) tick({ forward: 1 })
  assert.ok(p.x < x)
  assert.ok(events.some((e) => e.type === 'windup' && e.power === 'cut'))
  assert.ok(!events.some((e) => e.type === 'hit'))
  const hit = tick({ forward: 1 })
  assert.deepEqual(
    hit.flatMap((e) => (e.type === 'hit' && e.source === 'cut' ? [e.enemy] : [])),
    targets.map((t) => t.id),
  )
  const cuts = hit.filter((e) => e.type === 'hit')
  assert.ok(cuts.every((e) => e.kill && e.blade?.step === 'cut' && e.blade.reaction === 'diagonal'))
  const contact = p.x
  tick({ forward: 1 })
  assert.ok(p.x < contact)
})

test('A lethal first contact and a surviving first contact can share one swing', () => {
  const { tick, targets } = duel()
  targets[0].hp = 1
  tick({ melee: true })
  for (let i = 1; i < SLASHES[1].windup; i++) tick()
  const hits = tick().filter((e) => e.type === 'hit')
  assert.deepEqual(
    hits.map((e) => e.blade?.reaction),
    ['diagonal', 'light'],
  )
  assert.deepEqual(
    hits.map((e) => e.kill),
    [true, false],
  )
})

test('Six buffered strikes, a single hit per spin target, launch, finisher and wraparound', () => {
  const { tick, events, sim, p, s } = duel()
  s.enemies = []
  const front = sim['spawn'](p.x - 1.6, p.z, 'driver'),
    rear = sim['spawn'](p.x + 2, p.z, 'driver')
  front.hp = rear.hp = 999
  let peak = 0
  for (let n = 0; n < 93; n++) {
    const reply = tick({ melee: [0, 7, 18, 33, 49, 61, 79].includes(n) })
    peak = Math.max(peak, front.height)
    if (n === 60) assert.ok(front.height > 0)
    if (n === 73) assert.ok(reply.some((e) => e.type === 'hit' && e.blade?.step === 6))
  }
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'slash' ? [e.step] : [])),
    [1, 2, 3, 4, 5, 6, 1],
  )
  const spin = events.flatMap((e) => (e.type === 'hit' && e.blade?.step === 4 ? [e.enemy] : []))
  assert.deepEqual(spin.sort(), [front.id, rear.id].sort())
  assert.ok(peak > 1)
})
test('One click during ascent is one air cut. Landing leaves the ground sequence independent', () => {
  const { tick, events, p } = duel()
  for (let n = 0; n < 28; n++) tick({ jump: n === 0, melee: n === 2 })
  assert.ok(p.grounded && p.combo === 0)
  assert.deepEqual(
    events.flatMap((e) => (e.type === 'slash' ? [e.step] : [])),
    [7],
  )
  assert.equal(events.filter((e) => e.type === 'hit' && e.blade?.step === 7).length, 2)
  assert.ok(tick({ melee: true }).some((e) => e.type === 'swing' && e.step === 1))
})

test('The air cut cannot reach the street at the top of a double jump', () => {
  const { tick, events, p } = duel()
  for (let n = 0; n < 23; n++) tick({ jump: n === 0 || n === 11, melee: n === 17 })
  assert.ok(p.y > 2.65)
  assert.ok(events.some((e) => e.type === 'slash' && e.step === 7))
  assert.ok(!events.some((e) => e.type === 'hit' && e.source === 'katana'))
})
test('The rising cut lifts light bodies while a heavy stays grounded', () => {
  const { tick, p, sim, s } = duel()
  s.enemies = []
  const driver = sim['spawn'](p.x - 1.6, p.z, 'driver'),
    heavy = sim['spawn'](p.x - 1.6, p.z + 0.5, 'heavy')
  heavy.hp = driver.hp = 999
  for (let n = 0; n < 62; n++) tick({ melee: [0, 7, 18, 33, 49].includes(n) })
  assert.ok(driver.height > 0.6)
  assert.equal(heavy.height, 0)
  assert.ok(heavy.hp < 999)
})
