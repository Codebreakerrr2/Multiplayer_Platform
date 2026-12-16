import { Simulation } from '../server/simulation'
import { HZ } from '../shared/game'
import assert from 'node:assert/strict'
for (const count of process.argv.includes('--squad') ? [4] : [1, 2]) {
  const sim = new Simulation(count === 1, false, false, true)
  const ids = ['a', 'b', 'c', 'd'].slice(0, count)
  for (const id of ids) sim.add(id)
  for (const id of ids) sim.ready(id)
  const s = sim.state,
    seen = new Set<number>()
  let giants = 0,
    judges = 0
  let peak = 0,
    ms: number[] = [],
    last = 0
  for (let i = 0; i < 120000 && s.phase === 'playing'; i++) {
    const d = s.run!.director!
    const t = performance.now()
    for (const p of s.players) p.hp = 100
    if (s.tick - d.start > 900 && i % 10 === 0 && s.enemies.length) {
      const e = s.enemies[0]
      assert(!seen.has(e.id))
      seen.add(e.id)
      if (e.storm) giants++
      else if (e.kind === 'hammerBoss') judges++
      sim['damage'](e, count === 4 ? ids[seen.size % count] : 'a', 'arc', 5000, 0)
    }
    sim.step()
    ms.push(performance.now() - t)
    peak = Math.max(peak, s.enemies.length)
    assert.equal(d.alive + d.defeated, d.spawned)
    assert.equal(d.queued + d.spawned, d.budget)
    assert(d.alive <= d.cap)
    if (d.defeated === d.budget && last !== d.budget) {
      last = d.budget
      console.log({
        players: count,
        last,
        peak,
        seconds: (s.tick - d.start) / HZ,
        p95: ms.sort((a, b) => a - b)[Math.floor(0.95 * ms.length)],
      })
      peak = 0
      ms = []
    }
  }
  assert.equal(s.phase, 'won')
  assert.equal(seen.size, 3630)
  assert.equal(giants, 18)
  assert.equal(judges, 1)
}
