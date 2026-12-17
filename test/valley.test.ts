import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from '../server/simulation'
import { atRest, walkable, clear, move, BODY, distance, HZ, type Point } from '../shared/game'
import { doors, allOpen, platform, plots, roads, barnWalls, solid, tanks, pumps } from '../shared/valley'
import { openingTicks } from '../shared/survival'
import { buy, updateRun } from '../server/survival'
import { armLength } from '../shared/camera'
function play() {
  const sim = new Simulation(false, false, false, true)
  for (const id of ['a', 'b']) {
    sim.add(id)
    sim.ready(id)
  }
  return sim
}
function walk(p: ReturnType<typeof atRest>, yaw: number, dash = false, jump = dash) {
  move(p, {
    yaw,
    forward: 1,
    right: 0,
    pitch: 0,
    jump,
    dash,
    melee: false,
    power: null,
    sprint: true,
    seq: 1,
    round: 1,
  })
}
for (const g of doors)
  test(g.id + ' blocks both sides, opens for the group and keeps both jambs solid', () => {
    const sim = play(),
      s = sim.state
    s.tick = 100
    const yaw = g.alongX ? Math.PI / 2 : 0
    for (const [i, p] of s.players.entries()) {
      const sign = i ? -1 : 1
      Object.assign(p, atRest(g.x - sign * Math.sin(yaw) * 2, g.z - sign * Math.cos(yaw) * 2))
      p.wallet!.marks = 2000
      assert.ok(walkable(p))
      assert.ok(armLength(p, yaw + (1 - i) * Math.PI, 0, 4) < 2)
      for (let t = 0; t < 42; t++) {
        walk(p, yaw + i * Math.PI, t === 9, t === 0 || t === 9)
        assert.ok((g.alongX ? g.x - p.x : g.z - p.z) * sign >= BODY + 0.18)
      }
      assert.ok(p.grounded)
      assert.ok(distance(p, g) >= BODY + 0.18)
    }
    for (const p of s.players) {
      p.y = 0
      buy(s, p, g.id)
    }
    assert.equal(
      s.players.reduce((n, p) => n + p.wallet!.marks, 0),
      4000 - g.price,
    )
    s.tick += openingTicks - 1
    updateRun(s, () => {})
    assert.ok(!clear(s.players[0], s.players[1]))
    s.tick++
    updateRun(s, () => {})
    for (const p of [...s.players, ...s.enemies]) assert.equal(p.passages, g.bit)
    assert.ok(clear(s.players[0], s.players[1]))
    for (const sign of [-1, 1]) {
      const point = {
        x: g.x + (g.alongX ? 0 : 4.15 * sign),
        z: g.z + (g.alongX ? 4.15 * sign : 0),
        passages: allOpen,
      }
      assert.ok(!walkable(point), 'unsealed gate edge')
    }
    for (let i = 0; i < 2; i++) {
      const p = s.players[i]
      for (let j = 0; j < 20; j++) walk(p, yaw + i * Math.PI)
      assert.ok((g.alongX ? p.x - g.x : p.z - g.z) * (i ? -1 : 1) > 1)
    }
  })
test('Every building facade, barn wall, transformer and fuel pump obstructs movement and sight', () => {
  for (const r of [...plots.map((p) => p.rect), ...barnWalls, ...tanks, ...pumps]) {
    const { x, z, hx, hz } = solid(r, 1)
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const q = { x: x + dx * (hx + 0.2), z: z + dz * (hz + 0.2) }
      assert.ok(!walkable(q))
      assert.ok(!clear(q, { x, z }))
      const outside = { x: x + dx * (hx + 0.93), z: z + dz * (hz + 0.93) }
      if (!walkable(outside)) continue
      const p = atRest(outside.x, outside.z)
      for (let j = 0; j < 10; j++) walk(p, Math.atan2(-dx, -dz), j === 0)
      assert.ok(walkable(p) && distance(p, { x, z }) >= (dx ? hx : hz) + BODY - 0.0001)
    }
  }
})
test('All highway segments are traversable with open gates', () => {
  const errors: string[] = []
  for (const path of roads) {
    const points = path.map(([x, z]) => ({ x, z: z + platform, passages: allOpen }))
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      if (!clear(a, b, BODY)) errors.push(path[i - 1] + ' to ' + path[i])
    }
  }
  assert.deepEqual(errors, [])
})
test('No hidden shortcut between districts with closed gates', () => {
  const seen = new Set<string>(),
    queue: Point[] = [{ x: 32, z: platform }]
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i]
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const q = { x: p.x + dx, z: p.z + dz, passages: 0 },
        k = q.x + ',' + q.z
      if (!seen.has(k) && walkable(q) && clear(p, q, BODY)) {
        seen.add(k)
        queue.push(q)
      }
    }
  }
  assert.ok(
    queue.every((q) => q.x < 48 && q.z > platform - 19),
    JSON.stringify(queue.find((q) => q.x > 48 || q.z < platform - 19)),
  )
})
test('Pursuit respects a locked tunnel and follows its exit once paid', () => {
  const sim = play(),
    s = sim.state,
    e = s.enemies[0],
    p = s.players[0]
  s.enemies = [e]
  s.players = [p]
  Object.assign(e, { x: -18, z: platform - 13 })
  Object.assign(p, atRest(-8, platform - 65))
  for (let i = 0; i < HZ; i++) sim.step()
  assert.ok(e.z > platform - 19)
  s.run!.unlocked = { tunnel: 1 }
  for (let i = 0; i < 35 * HZ && p.hp === 100; i++) sim.step()
  assert.ok(p.hp < 100, JSON.stringify([e.x, e.z - platform]))
})

test('The player can sprint the complete loop, including the barn, in both directions', () => {
  for (const reverse of [false, true]) {
    for (const road of roads) {
      const path = reverse ? [...road].reverse() : road
      const p = { ...atRest(path[0][0], platform + path[0][1]), passages: allOpen }
      for (const [x, localZ] of path.slice(1)) {
        const z = platform + localZ
        for (let i = 0; i < HZ * 10 && distance(p, { x, z }) > 0.45; i++) {
          walk(p, Math.atan2(x - p.x, z - p.z))
          assert.ok(walkable(p))
        }
        assert.ok(
          distance(p, { x, z }) <= 0.45,
          'Blocked at ' + [p.x, p.z - platform] + ' going to ' + [x, localZ],
        )
      }
    }
  }
})
test('Every district is sealed until at least one of its entry gates opens', () => {
  // Flood each closed region from a known spawn, then check both banks of every gate.
  const regions = new Map<string, number>()
  const seeds = [
    [32, 0],
    [7, -66],
    [90, -31],
    [126, -10],
    [150, -65],
  ]
  for (const [id, [x, z]] of seeds.entries()) {
    const queue = [{ x, z: z + platform, passages: 0 }]
    for (let i = 0; i < queue.length; i++) {
      const a = queue[i]
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const b = { x: a.x + dx, z: a.z + dz, passages: 0 }
        const key = b.x + ',' + b.z
        if (regions.get(key) === id || !walkable(b) || !clear(a, b, BODY)) continue
        assert.equal(regions.has(key), false, 'unexpected connection to area ' + id + ' at ' + key)
        regions.set(key, id)
        queue.push(b)
      }
    }
  }
  for (const d of doors) {
    const zones = [-1, 1].map((s) => regions.get(d.x + (d.alongX ? s : 0) + ',' + (d.z + (d.alongX ? 0 : s))))
    assert.ok(zones.every((z) => z !== undefined) && zones[0] !== zones[1], d.id + ' ' + zones)
  }
})

test('The final wave includes its boss even in narrow alleys and behind the depot', () => {
  const s = play().state
  for (const [x, z] of [
    [73, 9],
    [76, -42],
    [79, -42],
    [151, -65],
    [-18, -20],
  ]) {
    s.tick = 999
    s.run!.wave = 4
    s.run!.nextWave = 999
    for (const p of s.players) Object.assign(p, atRest(x, z + platform))
    const roles: string[] = []
    updateRun(s, (x, z, kind) => {
      assert.ok(walkable({ x, z, passages: 0 }, 0.82))
      assert.ok(s.players.every((p) => distance(p, { x, z }) > 6))
      roles.push(kind)
    })
    assert.equal(roles.length, 12)
    assert.ok(roles.includes('hammerBoss'))
  }
})
