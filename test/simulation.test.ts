import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import {
  COOLDOWN, COST, DURATION, FIRE_INTERVAL, HZ, MAG, RELOAD, clear, distance,
  walkable, type Input,
} from '../shared/game'

function game() {
  const sim = new Simulation()
  sim.add('west')
  sim.add('east')
  sim.ready('west')
  sim.ready('east')
  return sim
}

function input(seq: number, patch: Partial<Input> = {}): Input {
  return {
    seq, round: 1, forward: 0, right: 0, yaw: -Math.PI / 2, pitch: 0,
    sprint: false, fire: false, reload: false, cast: false, ...patch,
  }
}

function advance(sim: Simulation, ticks: number) {
  for (let n = 0; n < ticks; n++) sim.step()
}

test('Treiber umgehen den Kiosk, holen aus und treffen erst in Reichweite', () => {
  const sim = game()
  const s = sim.state
  const p = s.players[0]
  s.players[1].hp = 0
  const e = s.enemies[0]
  s.enemies = [e]
  Object.assign(e, { x: p.x, z: 7 })
  assert.ok(!clear(e, p))
  let windup = false
  for (let n = 0; n < HZ * 12 && p.hp === 100; n++) {
    sim.step()
    assert.ok(walkable(e))
    if (e.attacking && p.hp === 100) windup = true
  }
  assert.ok(windup)
  assert.equal(p.hp, 80)
  assert.ok(clear(e, p) && distance(e, p) < 1.6)
})

test('Ungültige, alte und fremde Eingaben werden verworfen. Ein Paketstau erhöht das Tempo nicht.', () => {
  const sim = game()
  const p = sim.state.players[0]
  const start = { ...p }
  for (const patch of [{ yaw: NaN }, { sprint: 1 }, { seq: 0 }, { round: 2 }, { forward: Infinity }]) {
    sim.input(p.id, { ...input(1, { fire: true }), ...patch } as Input)
  }
  sim.input('guest', input(1))
  sim.step()
  assert.deepEqual(p, start)

  for (let seq = 1; seq <= 60; seq++) sim.input(p.id, input(seq, { forward: 1, right: 1, sprint: true }))
  sim.step()
  assert.ok(Math.abs(distance(p, start) - 7.5 / HZ) < 1e-6)
  advance(sim, 10)
  const stopped = { ...p }
  assert.equal(p.ack, 60)
  sim.input(p.id, input(60, { forward: 1 }))
  sim.step()
  assert.deepEqual(p, stopped)
})

test('Kiosk blockiert Bewegung, Treffer und Kernplatzierung', () => {
  const sim = game()
  const s = sim.state
  const p = s.players[0]
  const e = s.enemies[0]
  Object.assign(e, { x: p.x, z: 6 })
  s.enemies = [e]
  for (let seq = 1; seq <= HZ; seq++) {
    sim.input(p.id, input(seq, { yaw: 0, forward: 1, sprint: true, fire: true, cast: seq === 1 }))
    assert.ok(!sim.step().some(ev => ev.type === 'hit'))
    assert.ok(walkable(p) && p.z < -3)
  }
  assert.ok(s.cores[0].z < -3 && s.cores[0].z > -4)
  assert.equal(p.energy, 0)
})

test('Takt trifft das vordere Ziel. Schaden, Feuerrate, Energie und Nachladen bestimmt die Simulation.', () => {
  const sim = game()
  const s = sim.state
  const p = s.players[0]
  const first = s.enemies[0]
  const second = s.enemies[2]
  Object.assign(second, { x: -17, z: first.z })
  s.enemies = [second, first]
  const shots = []
  for (let seq = 1; seq <= 1 + FIRE_INTERVAL * 3; seq++) {
    sim.input(p.id, input(seq, { fire: true }))
    shots.push(...sim.step().filter(e => e.type === 'hit'))
  }
  assert.deepEqual(shots.map(e => e.enemy), [first.id, first.id, first.id, second.id])
  assert.deepEqual(shots.map(e => e.kill), [false, false, true, false])
  assert.equal(s.remaining, 17)
  assert.equal(s.enemies.length, 1)
  assert.equal(second.hp, 60)
  assert.equal(p.energy, COST + 10)
  assert.equal(p.ammo, MAG - 4)
  sim.input(p.id, input(100, { reload: true }))
  sim.step()
  assert.equal(p.reload, RELOAD)
  advance(sim, RELOAD - 2)
  sim.input(p.id, input(101, { fire: true }))
  assert.deepEqual(sim.step(), [])
  assert.equal(p.ammo, MAG - 4)
  sim.step()
  assert.equal(p.ammo, MAG)
})

test('Tiefpunkt zieht höchstens acht sichtbare Gegner für drei Sekunden. Wände schützen.', () => {
  const sim = game()
  const s = sim.state
  const p = s.players[0]
  Object.assign(p, { x: 8.5, z: -4 })
  const sample = s.enemies[0]
  s.enemies = Array.from({ length: 9 }, (_, i) =>
    ({ ...sample, id: i + 1, x: p.x - i % 3, z: p.z - 1 - Math.floor(i / 3) }))
  const blocked = { ...sample, id: 10, x: 12.4, z: -4 }
  const far = { ...sample, id: 11, x: 8, z: 2 }
  s.enemies.push(blocked, far)
  sim.input(p.id, input(1, { cast: true, pitch: Math.PI / 2 }))
  sim.step()
  assert.equal(s.enemies.filter(e => e.pulled).length, 8)
  assert.equal(blocked.pulled, false)
  assert.equal(far.pulled, false)
  assert.equal(p.energy, 0)
  assert.equal(p.cooldown, COOLDOWN)
  assert.equal(s.cores[0].life, 3 * HZ)
  assert.ok(distance(s.enemies[0], p) < 1)

  p.energy = 100
  sim.input(p.id, input(2, { cast: true }))
  sim.step()
  assert.equal(p.energy, 100)
  advance(sim, DURATION - 2)
  assert.equal(s.cores[0].life, 1)
  sim.step()
  assert.equal(s.cores.length, 0)
  assert.ok(s.enemies.every(e => !e.pulled))
  p.energy = COST - 1
  p.cooldown = 0
  sim.input(p.id, input(3, { cast: true }))
  sim.step()
  assert.equal(s.cores.length, 0)
})

test('Das Duo kann alle 18 Treiber besiegen und gemeinsam mit frischen Werten neu starten', () => {
  const sim = game()
  const s = sim.state
  const initial = structuredClone(s.players)
  const kills = new Set<number>()
  for (let seq = 1; seq <= HZ * 60 && s.phase === 'playing'; seq++) {
    for (const p of s.players) {
      const target = s.enemies.filter(e => clear(p, e)).sort((a, b) => distance(p, a) - distance(p, b))[0]
      if (!target) continue
      sim.input(p.id, input(seq, {
        yaw: Math.atan2(target.x - p.x, target.z - p.z),
        fire: true, reload: p.ammo === 0,
      }))
    }
    for (const e of sim.step()) if (e.type === 'hit' && e.kill) kills.add(e.enemy)
    assert.ok(s.enemies.length <= 10)
  }
  assert.equal(s.phase, 'won')
  assert.equal(kills.size, 18)
  assert.equal(s.remaining, 0)
  sim.ready('west')
  assert.equal(s.phase, 'won')
  sim.ready('east')
  assert.equal(s.round, 2)
  assert.equal(s.phase, 'playing')
  assert.equal(s.remaining, 18)
  assert.deepEqual(s.players, initial)
})

test('Niederlage, Neustart und Abbruch lassen keine Eingaben aus der alten Partie zu', () => {
  const sim = game()
  const s = sim.state
  advance(sim, HZ * 30)
  assert.equal(s.phase, 'lost')
  assert.ok(s.players.every(p => p.hp === 0))
  sim.ready('west')
  sim.ready('east')
  sim.input('west', input(1, { fire: true, cast: true }))
  assert.deepEqual(sim.step(), [])
  assert.equal(s.round, 2)
  assert.equal(s.players[0].ammo, MAG)
  sim.remove('west')
  assert.equal(s.phase, 'lobby')
  assert.equal(s.disconnected, true)
  assert.equal(s.players.length, 1)
  sim.ready('east')
  sim.add('new')
  assert.equal(s.phase, 'lobby')
  sim.ready('new')
  assert.equal(s.phase, 'playing')
  assert.equal(s.round, 3)
  assert.equal(s.disconnected, false)
})
