import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atRest, COYOTE, DASH_TICKS, HZ, move, RUN, SPRINT, type Input } from '../shared/game'
import { WALKWAY, groundAt } from '../shared/level'
import { Simulation } from '../server/simulation'
import { Prediction } from '../client/timeline'

const go: Input = {
  seq: 1,
  round: 1,
  yaw: 0,
  pitch: 0.23,
  forward: 1,
  right: 0,
  jump: false,
  sprint: true,
  dash: false,
  melee: false,
  power: null,
}

test('Bewegung beschleunigt, wechselt die Richtung und bremst bis zum Stillstand', () => {
  const p = atRest(8, -4)
  move(p, go)
  assert.ok(p.vz > 0 && p.vz < RUN)
  for (let n = 0; n < 5; n++) move(p, go)
  assert.equal(p.vz, SPRINT)
  move(p, { ...go, forward: -1 })
  assert.ok(p.vz > 0 && p.vz < SPRINT)
  for (let n = 0; n < 4; n++) move(p, { ...go, forward: -1 })
  assert.ok(p.vz < 0)
  for (let n = 0; n < 6; n++) move(p)
  assert.equal(p.vz, 0)
})

test('Sprint und Sprung auf den Laufweg landen auch nach Vorhersagekorrektur exakt auf dem Serverboden', () => {
  const sim = new Simulation(true)
  sim.add('a')
  sim.ready('a')
  const p = sim.state.players[0]
  const local = new Prediction()
  local.reconcile(p)
  const delayed = []
  let peak = 0,
    landed = false
  for (let n = 1; n < 40; n++) {
    const i = { ...go, seq: n, jump: n === 5, forward: 0, right: n <= 14 ? -1 : 0, yaw: p.yaw }
    sim.input(p.id, i)
    local.push(i)
    sim.step()
    delayed.push(structuredClone(p))
    if (n % 2 === 0 && n > 3) local.reconcile(delayed[n - 4])
    const q = local.position
    assert.deepEqual([q.x, q.y, q.z, q.vy, q.grounded], [p.x, p.y, p.z, p.vy, p.grounded])
    peak = Math.max(peak, p.y)
    if (p.grounded && p.y === WALKWAY.height) landed = true
  }
  assert.ok(peak > 1.65 && peak < 1.8)
  assert.ok(landed)
})

test('Seitlicher Dash bleibt an der Kante hängen. Beide Rampen führen bis nach oben.', () => {
  const p = atRest(0, -6.8)
  for (let n = 0; n < DASH_TICKS; n++) move(p, { ...go, forward: -1, dash: true })
  assert.ok(p.z > WALKWAY.far && p.y === 0)
  for (const sign of [-1, 1]) {
    const ramp = atRest(-15 * sign, -9)
    for (let n = 0; n < HZ; n++) move(ramp, { ...go, forward: 0, right: sign })
    assert.equal(ramp.y, WALKWAY.height)
    assert.ok(ramp.grounded)
  }
})

test('Kurzes Absprungfenster an der Kante, zweiter Absprung und frühe Eingabe vor dem Aufsetzen', () => {
  const p = atRest(7, -7.51)
  move(p, go)
  assert.ok(!p.grounded && p.coyote === COYOTE)
  move(p, { ...go, jump: true })
  const vy = p.vy
  assert.ok(vy > 8)
  move(p, { ...go, jump: true })
  assert.ok(p.vy < vy)
  const fall = atRest(8, -7.51)
  move(fall, go)
  for (let n = 0; n < COYOTE; n++) move(fall)
  move(fall, { ...go, jump: true })
  assert.ok(fall.vy < 0)
  for (let n = 0; n < 5; n++) move(fall)
  assert.ok(fall.vy < 0)
  move(fall, { ...go, jump: true })
  for (let n = 0; n < 2; n++) move(fall)
  assert.ok(fall.vy > 0)
})

test('Treiber finden von beiden Seiten der erhöhten Plattform eine Rampe bis zum Spieler', () => {
  for (const z of [-5, -12.5]) {
    const sim = new Simulation(true)
    sim.add('a')
    sim.ready('a')
    const s = sim.state,
      p = s.players[0],
      e = s.enemies[0]
    Object.assign(p, atRest(0, -9))
    Object.assign(e, { x: 0, z })
    let ramp = false
    for (let n = 0; n < 22 * HZ && p.hp === 100; n++) {
      s.enemies = [e]
      sim.step()
      if (e.y > 0 && e.y < WALKWAY.height) ramp = true
      assert.equal(e.y, groundAt(e.x, e.z))
    }
    assert.ok(ramp && p.hp < 100 && e.y === WALKWAY.height)
  }
})

test('Double jump survives replay, dash and a rejected third tap until landing', () => {
  const sim = new Simulation(true)
  sim.add('a')
  sim.ready('a')
  const p = sim.state.players[0],
    local = new Prediction()
  local.reconcile(p)
  let peak = 0
  for (let seq = 1; seq <= 44; seq++) {
    const i = { ...go, seq, forward: 0, jump: [1, 12, 16, 29, 44].includes(seq), dash: seq === 15 }
    const before = p.y,
      vy = p.vy
    sim.input('a', i)
    sim.step()
    local.push(i)
    assert.ok(Math.abs(before - p.y) < 0.45)
    if (seq === 12) assert.ok(Math.abs(p.vy + 24 / HZ - 9.1 * 0.83) < 0.001)
    if (seq === 16 || seq === 29) assert.ok(p.vy < vy)
    if (seq === 43) assert.ok(p.grounded && !p.boostTicks)
    if (seq === 44) assert.ok(p.vy > 8)
    peak = Math.max(peak, p.y)
    assert.deepEqual(
      [p.y, p.vy, p.boostTicks],
      [local.position.y, local.position.vy, local.position.boostTicks],
    )
    if (seq % 3 === 0) local.reconcile(p)
  }
  assert.ok(peak > 2.8 && peak < 3)
})
