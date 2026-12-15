import { HALF_X, HALF_Z, groundAt, BLOCKS, type Point } from './game'

// Clip the camera arm at the first padded building face. When backed into
// a corner, lift above the hero instead of passing through her head.
export type Focus = Point & { y?: number }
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

export function cameraReach(pitch: number, rush: number) {
  return (5.15 + 0.68 * rush) * Math.cos(pitch)
}

// Center ray for the normal third-person camera, including compressed views near walls.
export function framing(arm: number, pitch: number, riseDelta = 0) {
  const close = Math.max(0, 1 - arm / 3.5)
  const y = Math.max(1.44, 1.92 + Math.tan(pitch) * arm) + close * 3.8
  // A compressed boom would put the feet behind the ability row.
  const bottom = Math.atan2(y + riseDelta, arm) - 0.335
  const focus = Math.atan2(y - (1.92 - 0.42 * close), Math.max(0.05, arm))
  return { y, pitch: Math.max(bottom, Math.min(1.335, focus)) }
}
