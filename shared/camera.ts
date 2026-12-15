import { inValley, platform, lintels, gateClearance } from './valley'
import { gateX } from './survival'
import { WEST, crossing, farm } from './level'
import { HALF_X, HALF_Z, groundAt, obstacles, type Point } from './game'

// The camera and the server ray share a fixed pivot. Collision may
// shorten the distance behind it but never rotates the player's aim.
export const HERO_SCALE = 1.1
export const EYE_HEIGHT = 1.92 * HERO_SCALE
export const MIN_PITCH = -1.42
export const MAX_PITCH = 0.94
export type Focus = Point & { y?: number; gateLocked?: boolean }
export function armLength(p: Focus, yaw: number, pitch: number, length: number) {
  const height = (p.y ?? 0) + EYE_HEIGHT
  const slope = Math.tan(pitch)
  const x = -Math.sin(yaw),
    z = -Math.cos(yaw)
  for (const b of obstacles(p)) {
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
    const far = Math.min(farX, farZ, length)
    if (near > far) continue
    const top = b.height + 0.25
    if (height + near * slope <= top) length = near
    // Looking up can put the camera through the top of a low wall.
    else if (slope < 0 && height + far * slope <= top) length = (top - height) / slope
  }
  // Sample the endpoint too. Shorten steps at steep angles to keep the
  // near plane clear of the ground, including when looking almost straight up.
  const steps = Math.ceil((length * Math.hypot(1, slope)) / 0.1)
  for (let i = 1; i <= steps; i++) {
    const d = (length * i) / steps
    const u = p.x + d * x,
      v = p.z + d * z
    if (inValley(p.z)) {
      const z = v - platform
      const ceiling =
        u > 42.85 && u < 49.5 && Math.abs(z) < 5.96
          ? 4.56
          : u > 48 && u < 70 && Math.abs(z) < 4.4
            ? 5.39
            : z < -8 && z > -56 && Math.abs(u + 18) < 4.2
              ? 3.15 + Math.sqrt(Math.max(0, 15.2 - (u + 18) ** 2))
              : u > 147.5 && u < 162.5 && Math.abs(z + 65) < 7
                ? 4.51
                : u > 22 && u < 38 && z > -75 && z < -70
                  ? 4.1
                  : Infinity
      const y = height + d * slope
      if (
        y > ceiling ||
        y < 0.27 ||
        (y > gateClearance - 0.24 &&
          lintels.some((g) => Math.abs(g.x - u) < g.hx + 0.25 && Math.abs(g.z - v) < g.hz + 0.25))
      )
        return (length * (i - 1)) / steps
      continue
    }
    const floor = groundAt(u, v)
    // Keep an elevated boom under the beams at the portals without changing aim.
    if (height + d * slope > 4.5) {
      const inCrossing = u > crossing.west - 0.9 && u < crossing.east + 0.9
      const ceiling =
        u > 42.85 && u < 49.5 && Math.abs(v) < 5.96
          ? 4.56
          : inCrossing && Math.abs(v - crossing.bridge) < 4.4
            ? 5.39
            : inCrossing && Math.abs(v - crossing.tunnel) < 4.1
              ? 3.25 + Math.sqrt(Math.max(0, 15.2 - (v - crossing.tunnel) ** 2))
              : u > farm.west - 0.5 && u < farm.east + 0.5 && Math.abs(v) < farm.half
                ? 4.51
                : Infinity
      if (height + d * slope >= ceiling) return (length * (i - 1)) / steps
    }
    if (
      (p.gateLocked && p.x + d * x > gateX - 0.5) ||
      p.x + d * x < WEST + 0.15 ||
      p.x + d * x > HALF_X - 0.15 ||
      Math.abs(p.z + d * z) > HALF_Z - 0.15 ||
      floor + 0.27 > height + d * slope
    ) {
      const previous = (length * (i - 1)) / steps
      if (slope < 0 && floor + 0.27 > height + d * slope)
        return Math.max(previous, (floor + 0.27 - height) / slope)
      return previous
    }
  }
  return length
}

export function cameraReach(pitch: number, rush: number) {
  return (5.32 + 0.68 * rush) * Math.cos(pitch)
}
