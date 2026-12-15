import { sight, type Position, HALF_X, HALF_Z, groundAt, BLOCKS, type Point } from '../shared/game'

// Clip the camera arm at the first padded building face. When backed into
// a corner, lift above the hero instead of passing through her head.
type Focus = Point & { y?: number }
export function armLength(p: Focus, yaw: number, pitch: number, length: number) {
  const x = -Math.sin(yaw),
    z = -Math.cos(yaw)
  for (const b of BLOCKS) {
    if (!b.height) continue
    const rx = b.hx + 0.36,
      rz = b.hz + 0.36
    const sx = b.x - p.x,
      sz = b.z - p.z
    if ((Math.abs(x) < 1e-6 && Math.abs(sx) > rx) || (Math.abs(z) < 1e-6 && Math.abs(sz) > rz)) continue
    const nearX = Math.abs(x) < 1e-6 ? -Infinity : (sx - Math.sign(x) * rx) / x
    const nearZ = Math.abs(z) < 1e-6 ? -Infinity : (sz - Math.sign(z) * rz) / z
    const farX = Math.abs(x) < 1e-6 ? Infinity : (sx + Math.sign(x) * rx) / x
    const farZ = Math.abs(z) < 1e-6 ? Infinity : (sz + Math.sign(z) * rz) / z
    const near = Math.max(0, nearX, nearZ)
    if (near > Math.min(farX, farZ, length)) continue
    const surface = Math.max(0, Math.min(near, length))
    const y = (p.y ?? 0) + 1.92 + surface * Math.tan(pitch)
    if (y <= b.height + 0.25) length = near
  }
  // Clip against the raised battery and parapet as well as solid walls.
  for (let d = 0.12; d < length; d += 0.12) {
    if (
      Math.abs(p.x + d * x) > HALF_X - 0.15 ||
      Math.abs(p.z + d * z) > HALF_Z - 0.15 ||
      groundAt(p.x + d * x, p.z + d * z) > (p.y ?? 0) + 1.55 + d * Math.tan(pitch)
    )
      return d - 0.12
  }
  return length
}

export class Boom {
  private arm = 5
  private pulse = 0
  private rise = 0
  private rush = 0

  impact(amount: number) {
    this.pulse = Math.max(this.pulse, amount)
  }

  aim(p: Position, yaw: number, pitch: number) {
    const target = sight(p, yaw)
    const arm = armLength({ ...target, y: target.y - 1.92 }, yaw, pitch, 2.18 * Math.cos(pitch))
    this.pulse = 0
    return {
      x: target.x - Math.sin(yaw) * arm,
      z: target.z - Math.cos(yaw) * arm,
      y: target.y + Math.tan(pitch) * arm,
      pitch,
      roll: 0,
      fov: 0.83,
    }
  }

  pose(p: Focus, yaw: number, pitch: number, sprint: boolean, dt: number, t: number) {
    const height = p.y ?? 0
    this.rise += (height - this.rise) * (1 - Math.exp(-14 * dt))
    this.rise = Math.min(height + 0.28, Math.max(height - 0.28, this.rise))
    this.rush += (Number(sprint) - this.rush) * (1 - Math.exp(-8 * dt))
    const target = armLength({ ...p, y: this.rise }, yaw, pitch, (5.15 + 0.68 * this.rush) * Math.cos(pitch))
    this.arm = Math.min(target, this.arm + (target - this.arm) * (1 - Math.exp(-11 * dt)))
    const close = Math.max(0, 1 - this.arm / 3.5)
    const y = Math.max(1.44, 1.92 + Math.tan(pitch) * this.arm) + close * 3.8
    // A compressed boom would put the feet behind the ability row.
    const bottom = Math.atan2(y + this.rise - height, this.arm) - 0.335
    const focus = Math.atan2(y - (1.92 - 0.42 * close), Math.max(0.05, this.arm))
    this.pulse *= Math.exp(-13 * dt)
    return {
      x: p.x - Math.sin(yaw) * this.arm,
      y: y + this.rise,
      fov: 1.02 + 0.075 * this.rush,
      z: p.z - Math.cos(yaw) * this.arm,
      pitch: Math.max(bottom, Math.min(1.335, focus)) + Math.sin(t * 68) * this.pulse,
      roll: Math.sin(t * 51) * this.pulse * 0.55,
    }
  }
}

// Fade bodies between the camera and hero, with a soft edge so enemies
// crossing the sight line stay readable without hiding the player.
export function visibility(body: Point, hero: Point, camera: Point) {
  const x = camera.x - hero.x,
    z = camera.z - hero.z
  const length = Math.hypot(x, z)
  if (length < 0.5) return 1
  const dx = body.x - hero.x,
    dz = body.z - hero.z
  const along = (x * dx + z * dz) / length
  if (along < 0 || along > length) return 1
  const side = Math.abs(dx * z - dz * x) / length
  return 1 - 0.82 * Math.min(1, along * 4) * Math.max(0, Math.min(1, (0.82 - side) * 3))
}
