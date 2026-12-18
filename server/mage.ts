import { builds } from '../shared/crew'
import {
  clear,
  walkable,
  groundAt,
  distance,
  type Position,
  type Player,
  type Enemy,
  type Point,
  type Snapshot,
} from '../shared/game'
import { fireball, spells, alongWall, wallHalf, type MageSpell, type SpellKind } from '../shared/magic'
interface Caster {
  recovery: number
  pattern?: number
  lastTarget?: string
  strafe?: number
}
const cycle: SpellKind[] = ['bolt', 'eruption', 'wall']

export function interrupt(e: Enemy, b: Caster) {
  if (!e.spell) return
  delete e.spell
  e.attacking = false
  e.attackStart = e.attackTicks = undefined
  b.recovery = 24
}
function canEscape(a: MageSpell) {
  // Both ends must have a body-width route past the fire. Use an eruption in a corridor.
  return [-1, 1].every((sign) => {
    const q = alongWall(a, sign * (wallHalf + 1.55))
    return walkable(q) && clear(a.to, q, 0.46)
  })
}
export function castMagic(
  e: Enemy,
  b: Caster,
  s: Snapshot,
  alive: Player[],
  route: () => Point | undefined,
  move: (e: Enemy, p: Point, speed: number) => void,
) {
  const frost = e.kind === 'frostMage'
  const spec = frost ? builds.frostMage : builds.fireMage
  if (e.spell) {
    const a = e.spell
    if (s.tick < a.release) return
    interrupt(e, b)
    b.recovery = spec.recovery
    e.impactTick = s.tick
    if (clear(e, a.to)) {
      ;(s.spells ??= []).push(a)
      b.pattern = ((b.pattern ?? 0) + 1) % cycle.length
      return true
    }
    return false
  }
  if (b.recovery > 0) b.recovery--
  // Prefer a new visible player after a cast. The locked destination never follows a dodge.
  const visible = alive.filter((p) => distance(e, p) < 18 && clear(e, p, 0.15))
  const score = (p: Player) => distance(e, p) + (b.lastTarget === p.id ? 11 : 0)
  const target = visible.sort((a, b) => score(a) - score(b))[0]
  const travel = (q: Point) => {
    const x = e.x,
      z = e.z
    move(e, q, spec.speed)
    e.y = groundAt(e.x, e.z)
    e.travel = (e.travel ?? 0) + Math.hypot(x - e.x, z - e.z)
  }
  if (!target) {
    const q = route()
    if (q) travel(q)
    return
  }
  const d = distance(e, target),
    yaw = Math.atan2(target.x - e.x, target.z - e.z)
  if (d > 13.5 || b.recovery) {
    const toward = d > 11 ? 1 : d < 6 ? -1 : 0
    const side = (b.strafe ??= e.id % 2 ? 1 : -1) * (toward ? 0.32 : 1)
    const q = {
      x: e.x + Math.sin(yaw) * toward + Math.cos(yaw) * side,
      z: e.z + Math.cos(yaw) * toward - Math.sin(yaw) * side,
      passages: e.passages,
    }
    if (walkable(q) && clear(e, q, 0.38) && clear(q, target)) {
      travel(q)
    } else {
      b.strafe = -b.strafe
      if (d > 11) travel(target)
    }
    return
  }
  const kind = frost ? 'bolt' : cycle[b.pattern ?? 0]
  const a: MageSpell = {
    ...(frost ? { frost: true } : {}),
    enemy: e.id,
    kind,
    yaw,
    start: s.tick,
    release: 0,
    end: 0,
    from: { x: e.x + Math.sin(yaw) * 0.52, y: e.y + 1.95, z: e.z + Math.cos(yaw) * 0.52 },
    to: { x: target.x, y: groundAt(target.x, target.z), z: target.z, passages: e.passages },
  }
  if (kind === 'wall' && !canEscape(a)) a.kind = 'eruption'
  e.yaw = yaw
  e.attacking = true
  e.attackStart = s.tick
  e.attackTicks = frost ? spec.strike : spells[a.kind].windup
  a.release = s.tick + e.attackTicks
  a.end =
    a.release +
    (a.kind === 'bolt'
      ? frost
        ? Math.max(10, Math.ceil(d * 1.72))
        : Math.max(10, Math.ceil(d * 2.7))
      : a.kind === 'wall'
        ? 108
        : 12)
  e.spell = a
  b.lastTarget = target.id
}
export function tickMagic(
  s: Snapshot,
  hurt: (p: Player, amount: number) => void,
  impact: (p: Position, enemy: number) => void,
  iceHit: (p: Player | undefined, q: Position, enemy: number) => void,
) {
  if (!s.spells?.length) return
  s.spells = s.spells.filter((a) => {
    if (s.tick > a.end) return false
    const spec = spells[a.kind],
      bolt = a.kind === 'bolt'
    const q = bolt ? fireball(a, s.tick) : a.to
    if (
      bolt &&
      s.tick < a.end &&
      !s.players.some((p) => p.hp && distance(p, q) < 0.64 && q.y > p.y && q.y < p.y + 2.25)
    )
      return true
    if (a.frost) {
      const target = s.players.find(
        (p) => p.hp && distance(p, q) < 0.64 && q.y > p.y && q.y < p.y + 2.25 && clear(p, q),
      )
      iceHit(target, q, a.enemy)
      return false
    }
    if (a.kind === 'eruption' && s.tick !== a.release) return true
    if (a.kind === 'wall' && (s.tick - a.release) % 15 !== 0) return true
    if (bolt) impact(q, a.enemy)
    for (const p of s.players) {
      const along = (p.x - q.x) * Math.cos(a.yaw) - (p.z - q.z) * Math.sin(a.yaw)
      const nearest = a.kind === 'wall' ? alongWall(a, Math.max(-wallHalf, Math.min(wallHalf, along))) : q
      if (distance(p, nearest) <= spec.radius && Math.abs(q.y - p.y - 0.85) < 1.9 && clear(p, nearest))
        hurt(p, spec.damage)
    }
    return !bolt
  })
}
