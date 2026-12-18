import { inValley, lintels } from '../shared/valley'
import { obstacles, groundAt, guns, type Enemy, type Player, type Position, type Gun } from '../shared/game'

import { builds, fangShape, CREW_SCALE, stormScale } from '../shared/crew'
import { EYE_HEIGHT } from '../shared/camera'

// Intersection distance along a unit ray. Parallel rays outside a slab miss.
function box(o: Position, d: Position, x: number, y: number, z: number, w: number, h: number, l: number) {
  let near = 0,
    far = Infinity
  function slab(a: number, b: number, r: number) {
    if (Math.abs(b) < 1e-8) {
      if (Math.abs(a) > r) far = -1
      return
    }
    const t = a / b,
      span = r / Math.abs(b)
    near = Math.max(near, t - span)
    far = Math.min(far, t + span)
  }
  slab(x - o.x, d.x, w)
  slab(y - o.y, d.y, h)
  slab(z - o.z, d.z, l)
  return near <= far ? near : Infinity
}
export function wallDistance(o: Position, d: Position, range: number) {
  let limit = range
  for (const b of obstacles(o))
    if (b.height) limit = Math.min(limit, box(o, d, b.x, b.height / 2, b.z, b.hx, b.height / 2, b.hz))
  if (inValley(o.z))
    for (const b of lintels) {
      const half = (b.top - b.bottom) / 2
      limit = Math.min(limit, box(o, d, b.x, b.bottom + half, b.z, b.hx, half, b.hz))
    }
  return limit
}

export function sightRay(o: Position & { passages?: number }, d: Position, enemies: Enemy[], range: number) {
  let limit = wallDistance(o, d, range)
  let target: Enemy | undefined,
    head = false
  for (const e of enemies) {
    if (!e.hp || e.rise?.hidden) continue
    const scale = e.storm ? stormScale[1] : builds[e.kind].scale[1],
      base = e.y + e.height - (e.rise?.depth ?? 0) * scale
    const body = e.fang
      ? box(
          o,
          d,
          e.x,
          base + 1.22 * fangShape.height,
          e.z,
          0.76 * fangShape.width,
          1.22 * fangShape.height,
          0.62,
        )
      : box(o, d, e.x, base + 0.706 * scale, e.z, 0.315 * scale, 0.706 * scale, 0.29 * scale)
    const x = e.x - o.x,
      y = base + (e.fang ? 2.64 * fangShape.height : 1.614 * scale) - o.y,
      z = e.z - o.z
    const along = x * d.x + y * d.y + z * d.z
    const disc =
      ((e.kind === 'hammerBoss' ? 0.427 : e.kind === 'heavy' ? 0.27 : 0.223) * CREW_SCALE) ** 2 -
      (x * x + y * y + z * z - along * along)
    const skull = disc >= 0 && along >= 0 ? Math.max(0, along - Math.sqrt(disc)) : Infinity
    if (Math.min(body, skull) >= limit) continue
    limit = Math.min(body, skull)
    target = e
    head = skull <= body
  }
  if (!target) return
  // Walkable ramps and parapets are not in the solid obstacle list.
  let blocked = false
  for (let t = 0; t < limit; t += 0.1)
    if (o.y + t * d.y < groundAt(o.x + t * d.x, o.z + t * d.z)) {
      blocked = true
      break
    }
  if (blocked) return
  return { target, head, limit }
}
export type Impact = { damage: number; zone: 'head' | 'body' | 'heart'; pellets: number; impact: Position }
export function trace(p: Player, gun: Gun, enemies: Enemy[]) {
  // Start at the player plane. Geometry behind the character cannot block a shot.
  const spec = guns[gun],
    o = { x: p.x, z: p.z, y: p.y + EYE_HEIGHT, passages: p.passages },
    hits = new Map<Enemy, Impact>()
  const sx = Math.sin(p.yaw),
    sz = Math.cos(p.yaw),
    up = -Math.sin(p.pitch),
    flat = Math.cos(p.pitch)
  for (let i = 0; i < spec.pellets; i++) {
    const a = i * 2.399963,
      r = 0.205 * Math.sqrt(i / spec.pellets),
      u = r * Math.cos(a),
      v = 0.66 * r * Math.sin(a)
    const len = Math.hypot(1, u, v)
    const d = {
      x: ((flat - up * v) * sx + u * sz) / len,
      y: (up + flat * v) / len,
      z: ((flat - up * v) * sz - u * sx) / len,
    }
    const hitRay = sightRay(o, d, enemies, spec.range)
    if (!hitRay) continue
    const { target, head, limit } = hitRay
    const contact = { x: o.x + limit * d.x, y: o.y + limit * d.y, z: o.z + limit * d.z }
    const hit = hits.get(target) ?? { damage: 0, pellets: 0, zone: 'body', impact: contact }
    const falloff =
      gun === 'rifle' || gun === 'mg'
        ? Math.max(0.72, 1 - Math.max(0, limit - 25) * 0.012)
        : gun === 'pistol'
          ? Math.max(0.65, 1 - Math.max(0, limit - 18) * 0.015)
          : Math.max(0.18, 1 - Math.max(0, limit - 4) * 0.078)
    const damage =
      gun === 'mg'
        ? head
          ? 70
          : 23
        : gun === 'rifle'
          ? head
            ? 78
            : 25
          : gun === 'pistol'
            ? head
              ? 110
              : 34
            : head
              ? 36
              : 20
    const heart =
      target.kind === 'hammerBoss' &&
      !target.storm &&
      !head &&
      Math.abs(
        contact.y - target.y - (target.fang ? 2.07 * fangShape.height : 1.196 * builds.hammerBoss.scale[1]),
      ) < 0.32 &&
      Math.abs(
        (contact.x - target.x) * Math.cos(target.yaw) - (contact.z - target.z) * Math.sin(target.yaw),
      ) < 0.32 &&
      (contact.x - target.x) * Math.sin(target.yaw) + (contact.z - target.z) * Math.cos(target.yaw) > 0
    if (heart && hit.zone === 'body') {
      hit.zone = 'heart'
      hit.impact = contact
    }
    hit.damage += Math.round(damage * falloff * (heart ? 1.65 : 1))
    hit.pellets++
    if (head) {
      hit.zone = 'head'
      hit.impact = contact
    }
    hits.set(target, hit)
  }
  return hits
}
