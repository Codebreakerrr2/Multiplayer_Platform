import { clear, POWERS, type Enemy, type Position, type Player, type Snapshot } from '../shared/game'
import { has } from '../shared/progression'

export const statusRules = {
  shocked: { duration: 45, stun: 20, resist: { heavy: 7, hammerBoss: 0 }, bonus: 1.3 },
} as const
export function shock(e: Enemy, tick: number, amplified = false) {
  const r = statusRules.shocked
  const stun = e.kind === 'hammerBoss' || e.kind === 'heavy' ? r.resist[e.kind] : r.stun
  e.shocked = {
    until: tick + r.duration,
    stunUntil: tick + stun,
    amplified: amplified || !!e.shocked?.amplified,
  }
}
const gap = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
// Weather modifiers can change the discharge budget here without changing targeting or the wire format.
function dischargeBudget(p: Player, _run: Snapshot['run']) {
  return has(p, 'chain') ? 8 : 6
}
export function chainTargets(s: Snapshot, p: Player, yaw: number, pitch: number) {
  const pool = s.enemies
    .filter((e) => e.hp > 0)
    .map((enemy) => ({
      enemy,
      point: {
        x: enemy.x,
        y: enemy.y + enemy.height + (enemy.kind === 'hammerBoss' ? 2.45 : 1.35),
        z: enemy.z,
      },
    }))
  const start = { x: p.x, y: p.y + 1.85, z: p.z },
    out: typeof pool = []
  const dx = Math.sin(yaw) * Math.cos(pitch),
    dy = -Math.sin(pitch),
    dz = Math.cos(yaw) * Math.cos(pitch)
  for (let n = 0; n < dischargeBudget(p, s.run); n++) {
    const from = out.at(-1)?.point ?? start
    let best = -1,
      score = Infinity
    for (const [i, { point: q }] of pool.entries()) {
      const d = gap(from, q)
      if (d > (n ? 5.8 : POWERS.lightning.range)) continue
      let cost = d
      if (!n) {
        const along = (q.x - from.x) * dx + (q.y - from.y) * dy + (q.z - from.z) * dz
        const miss = Math.sqrt(Math.max(0, d * d - along * along))
        if (along <= 0 || miss > 1.05 + d * 0.15) continue
        cost = miss / (d + 2) + d * 0.002
      }
      if (cost < score && clear(from, q)) {
        best = i
        score = cost
      }
    }
    if (best < 0) break
    out.push(pool.splice(best, 1)[0])
  }
  return out
}
