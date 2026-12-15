import { Simulation } from '../server/simulation'
import { HZ, MATCH, type Power } from '../shared/game'

// Deliberate stress case: prevent early deaths, alternate mass casts and
// intervals without attacking so the match reaches its live enemy limit.
for (const solo of [true, false]) {
  const sim = new Simulation(solo)
  const { state: s } = sim
  const samples: number[] = []
  let peak = 0,
    full = 0,
    finishers = 0
  sim.add('a')
  if (!solo) sim.add('b')
  const cycle: Power[] = ['pull', 'push', 'core', 'cut']
  for (let round = 0; round <= 10; round++) {
    for (const p of s.players) sim.ready(p.id)
    for (let i = 0; i < MATCH; i++) {
      for (const p of s.players) {
        p.hp = 100
        const attacking = i % 480 < 240
        const beat = i % 60
        const power = attacking && !beat ? cycle[(i / 60) % 4] : null
        sim.input(p.id, {
          round: s.round,
          seq: i + 1,
          sprint: i % 180 < 90,
          jump: i % 73 === 15,
          dash: i % 103 === 0,
          melee: attacking && (beat === 13 || beat === 22 || beat === 31),
          power,
          yaw: i * 0.008,
          pitch: 0.3,
          right: 0,
          forward: 1,
        })
      }
      const start = performance.now()
      const events = sim.step()
      if (round) {
        samples.push(performance.now() - start)
        for (const e of events) if (e.type === 'slash' && e.step === 3) finishers++
        peak = Math.max(peak, s.enemies.length)
        if (s.enemies.length === (solo ? 16 : 22)) full++
      }
    }
  }
  samples.sort((a, b) => a - b)
  const percentile = (q: number) => samples[Math.floor(samples.length * q)].toFixed(3)
  console.log({
    solo,
    ticks: samples.length,
    peak,
    full,
    finishers,
    p50: percentile(0.5),
    p95: percentile(0.95),
    p99: percentile(0.99),
    budget: 1000 / HZ,
  })
}
