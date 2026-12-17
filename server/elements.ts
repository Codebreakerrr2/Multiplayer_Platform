import { wallDistance } from './shots'
import { EYE_HEIGHT } from '../shared/camera'
import { clear, POWERS, type Enemy, type Position, type Player, type Snapshot } from '../shared/game'
import { has } from '../shared/progression'

export const statusRules = {
  blackBurning: { duration: 120, period: 12, damage: 24, heavy: 19, hammerBoss: 14 },
  burning: { duration: 90, extended: 150, period: 15, damage: 10, radius: 2.6 },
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
    .filter((e) => !e.rise?.hidden && e.hp > 0)
    .map((enemy) => ({
      enemy,
      point: {
        x: enemy.x,
        y: enemy.y + enemy.height + (enemy.kind === 'hammerBoss' ? 2.45 : 1.35),
        z: enemy.z,
      },
    }))
  const start = { x: p.x, y: p.y + EYE_HEIGHT, z: p.z },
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
      if (d > (n ? 5.8 : pitch < -0.035 ? 22 : POWERS.lightning.range)) continue
      let cost = d
      if (!n) {
        const along = (q.x - from.x) * dx + (q.y - from.y) * dy + (q.z - from.z) * dz
        const miss = Math.sqrt(Math.max(0, d * d - along * along))
        if (along <= 0 || miss > 1.05 + d * 0.15) continue
        cost = miss / (d + 2) + d * 0.002
      }
      if (cost >= score) continue
      const origin = { ...from, passages: p.passages }
      if (
        d < 0.001 ||
        (pitch < -0.035
          ? wallDistance(
              origin,
              { x: (q.x - from.x) / d, y: (q.y - from.y) / d, z: (q.z - from.z) / d },
              d,
            ) >= d
          : clear(origin, q))
      ) {
        best = i
        score = cost
      }
    }
    if (best < 0) break
    out.push(pool.splice(best, 1)[0])
  }
  return out
}

export function ignite(e: Enemy, p: Player, tick: number, secondary = false) {
  const r = statusRules.burning,
    old = e.burning
  // Refresh lifetime, never stack a second damage clock or postpone the next tick.
  e.burning = {
    owner: p.id,
    until: Math.max(old?.until ?? 0, tick + (has(p, 'hellfire') ? r.extended : r.duration)),
    next: old?.next ?? tick + r.period,
    spread: !secondary && has(p, 'spread'),
  }
}
export function igniteBlack(e: Enemy, owner: string, tick: number) {
  if (!e.hp || e.blackBurning) return false
  const r = statusRules.blackBurning
  e.blackBurning = { owner, next: tick + r.period, until: tick + r.duration }
  return true
}
export function spreadBlack(s: Snapshot, from: Position, owner: string, radius = 4.5) {
  const near = s.enemies.filter(
    (e) =>
      !e.rise?.hidden &&
      e.hp &&
      !e.blackBurning &&
      !e.capturedBy &&
      gap(from, { ...e, y: e.y + e.height }) <= radius &&
      clear(from, e),
  )
  near.sort((a, b) => gap(from, a) - gap(from, b) || a.id - b.id)
  for (const e of near.slice(0, 3)) igniteBlack(e, owner, s.tick)
}
export function tickBurns(
  s: Snapshot,
  damage: (e: Enemy, owner: string, amount: number, source: 'black' | 'fire') => void,
) {
  const r = statusRules.burning
  for (const e of s.enemies) {
    const dark = e.blackBurning,
      rules = statusRules.blackBurning
    if (dark && e.hp) {
      if (s.tick >= dark.next && dark.next <= dark.until) {
        dark.next += rules.period
        const amount = e.kind === 'heavy' || e.kind === 'hammerBoss' ? rules[e.kind] : rules.damage
        // Suspended victims smoulder until the core releases them.
        damage(e, dark.owner, e.capturedBy ? Math.ceil(amount / 4) : amount, 'black')
      }
      if (s.tick >= dark.until) delete e.blackBurning
    }
    const b = e.burning
    if (!e.hp || !b) continue
    if (s.tick >= b.next) {
      b.next += r.period
      damage(e, b.owner, r.damage, 'fire')
      if (b.spread) {
        const p = s.players.find((p) => p.id === b.owner)
        const next = s.enemies.find(
          (n) =>
            !n.rise?.hidden &&
            n.hp &&
            !n.burning &&
            gap({ ...e, y: e.y + e.height }, { ...n, y: n.y + n.height }) <= r.radius &&
            clear(e, n),
        )
        if (next && p) {
          b.spread = false
          ignite(next, p, s.tick, true)
        }
      }
    }
    if (s.tick >= b.until) delete e.burning
  }
}
