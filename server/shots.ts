import { BLOCKS, groundAt, guns, RUN, type Enemy, type Player, type Position, type Gun } from '../shared/game'

import { armLength, cameraReach, framing } from '../shared/camera'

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
export type Impact = { damage: number; zone: 'head' | 'body'; pellets: number; impact: Position }
export function trace(p: Player, gun: Gun, enemies: Enemy[]) {
  const sprint = p.grounded && !p.dashLeft && Math.hypot(p.vx, p.vz) > RUN + 0.7
  const arm = armLength(p, p.yaw, p.pitch, cameraReach(p.pitch, Number(sprint)))
  const frame = framing(arm, p.pitch)
  // Start at the player plane. Geometry behind the character cannot block a shot.
  const spec = guns[gun],
    o = { x: p.x, z: p.z, y: p.y + frame.y - arm * Math.tan(frame.pitch) },
    hits = new Map<Enemy, Impact>()
  const sx = Math.sin(p.yaw),
    sz = Math.cos(p.yaw),
    up = -Math.sin(frame.pitch),
    flat = Math.cos(frame.pitch)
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
    let limit = spec.range as number
    for (const b of BLOCKS)
      if (b.height) limit = Math.min(limit, box(o, d, b.x, b.height / 2, b.z, b.hx, b.height / 2, b.hz))
    let target: Enemy | undefined,
      head = false
    for (const e of enemies) {
      if (!e.hp) continue
      const base = e.y + e.height,
        scale = e.kind === 'runner' ? 0.94 : 1
      const body = box(o, d, e.x, base + 0.706 * scale, e.z, 0.315 * scale, 0.706 * scale, 0.29 * scale)
      const x = e.x - o.x,
        y = base + 1.614 * scale - o.y,
        z = e.z - o.z
      const along = x * d.x + y * d.y + z * d.z
      const disc = 0.223 ** 2 - (x * x + y * y + z * z - along * along)
      const skull = disc >= 0 && along >= 0 ? Math.max(0, along - Math.sqrt(disc)) : Infinity
      if (Math.min(body, skull) >= limit) continue
      limit = Math.min(body, skull)
      target = e
      head = skull <= body
    }
    if (!target) continue
    // Walkable ramps and parapets are not in the solid obstacle list.
    let blocked = false
    for (let t = 0; t < limit; t += 0.1)
      if (o.y + t * d.y < groundAt(o.x + t * d.x, o.z + t * d.z)) {
        blocked = true
        break
      }
    if (blocked) continue
    const contact = { x: o.x + limit * d.x, y: o.y + limit * d.y, z: o.z + limit * d.z }
    const hit = hits.get(target) ?? { damage: 0, pellets: 0, zone: 'body', impact: contact }
    const falloff =
      gun === 'rifle'
        ? Math.max(0.72, 1 - Math.max(0, limit - 25) * 0.012)
        : gun === 'pistol'
          ? Math.max(0.65, 1 - Math.max(0, limit - 18) * 0.015)
          : Math.max(0.18, 1 - Math.max(0, limit - 4) * 0.078)
    const damage = gun === 'rifle' ? (head ? 78 : 25) : gun === 'pistol' ? (head ? 110 : 34) : head ? 36 : 20
    hit.damage += Math.round(damage * falloff)
    hit.pellets++
    if (head) {
      hit.zone = 'head'
      hit.impact = contact
    }
    hits.set(target, hit)
  }
  return hits
}
