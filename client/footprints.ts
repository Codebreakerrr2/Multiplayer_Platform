import { wet } from '../shared/level'
import type { Point } from '../shared/game'
import type { Trails } from './ribbons'

const tau = Math.PI * 2
const mist = 0xb5c9d6
const foam = 0xb2fdff

/** Footfall, lift-off and landing all start from the avatar's contact point.
 * The splash has a crown, ballistic droplets and a pair of receding ripples.
 * On concrete, softer clumps drift out and dissolve around a few grit flecks. */
export function footfall(
  lines: Trails,
  kind: 'jump' | 'land' | 'step' | 'splash',
  at: Point,
  u: number,
  strength: number,
) {
  const step = kind === 'step' || kind === 'splash'
  const water = step ? kind === 'splash' : wet(at.x, at.z)
  const size = step ? 0.62 * Math.max(0.45, Math.min(strength, 1.12)) : kind === 'land' ? 1.28 : 0.95
  const spread = 1 - (1 - u) ** 2
  const fade = 1 - u
  const seed = at.x * 17 + at.z * 13
  const count = step ? 7 : 16
  for (let i = 0; i < count; i++) {
    const angle = 2.4 * i + seed
    const radius = (0.45 + (i % 5) * 0.117) * size
    const dx = Math.cos(angle) * radius
    const dz = Math.sin(angle) * radius - (step ? 0.74 * size : 0)
    const x = dx * spread,
      z = dz * spread
    const h = size * (0.33 + (i % 4) * 0.17) * 4 * u * fade
    if (water) {
      // Spray stretches along the tangent of each droplet's parabolic path.
      lines.spark(
        x,
        h + 0.04,
        z,
        0.18 * dx * fade,
        0.21 * (1 - 2 * u) * size,
        0.18 * dz * fade,
        0.079 * size,
        i % 3 ? foam : 0x58cdfc,
        1 - u * u,
      )
      if (i % 2 === 0) lines.puff(x * 0.64, h * 0.52 + 0.06, z * 0.64, 0.074 * size * fade, foam, 0.95)
    } else {
      const r = (0.12 + (i % 3) * 0.06) * (0.44 + spread) * size
      const slope = lines.groundY(x, z)
      if (Math.abs(slope) < 0.41) {
        lines.puff(x, slope + 0.05 + r * 0.69 + u * 0.12, z, r, i % 2 ? 0xf0dfcb : mist, 0.56 * fade)
      }
      if (i % 2) lines.puff(x * 1.1, h * 0.71 + 0.02, z * 1.1, 0.034 * size, 0xdec7ab, fade)
    }
  }
  if (!water) return
  for (let j = 0; j < 2; j++) {
    const radius = size * (0.2 + spread * (0.9 - 0.28 * j))
    for (let i = 0; i <= 28; i++) {
      const a = (i * tau) / 28
      const w = i && i < 28 ? size * (0.044 + 0.022 * Math.cos(8 * a + seed)) * fade : 0
      lines.surface(Math.cos(a) * radius, 0.048, Math.sin(a) * radius, w, foam, fade)
    }
  }
}

/** Trail grows from the starting point, then the tail catches up.
 * Keep just a few separated strokes so the dodge pose is readable. */
export function dodge(lines: Trails, u: number, range: number) {
  const front = Math.min(1, u * 1.52)
  const tail = Math.max(0, (u - 0.16) / 0.84) ** 1.6
  const fade = Math.sin(Math.PI * u)
  const grounded = Math.abs(lines.groundY(0, 0)) < 0.07
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39
    const x = Math.cos(a) * 0.51,
      y = 0.89 + Math.sin(a) * 0.71
    const z = range * (tail + 0.042 * (i % 4) * (front - tail))
    const length = (range * front - z) * (0.68 + 0.065 * (i % 6))
    const start = grounded ? lines.groundY(0, z) : 0
    const end = grounded ? lines.groundY(0, z + length) : 0
    lines.spark(
      x * 1.3,
      y + start,
      z,
      -0.23 * x,
      end - start - 0.09,
      length,
      0.093 * fade,
      i % 2 ? 0x39e9fa : foam,
      fade,
    )
  }
  // Release a wake on both sides of the launch point.
  for (const sign of [-1, 1]) {
    const r = 0.35 + 0.52 * u
    lines.spark(0.28 * sign, 0.11, -0.05, sign * r, 0.22 * u, -0.85 * fade, 0.12 * fade, foam, 1 - u)
  }
}
