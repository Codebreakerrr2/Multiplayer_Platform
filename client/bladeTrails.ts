import { HZ, SLASHES, SPIN_TICKS } from '../shared/game'
import { halfArc, type Slash } from './heroBlade'
import { clamp, ease } from './heroMotion'
import type { Trails } from './ribbons'

export function isSlash(action: string): action is Slash {
  return Object.hasOwn(strikes, action)
}
export const strikes = {
  slash1: SLASHES[1],
  slash2: SLASHES[2],
  slash3: SLASHES[3],
  slash4: SLASHES[4],
  slash5: SLASHES[5],
  slash6: SLASHES[6],
  slash7: SLASHES[7],
}
const hues = {
  slash1: [0x41ffff, 0x1272ff],
  slash2: [0xafffff, 0x4c46ff],
  slash3: [0xffe989, 0xff5414],
  slash4: [0xcaffff, 0x04dfa5],
  slash5: [0xfffbab, 0xff7900],
  slash6: [0xffdb94, 0xff2109],
  slash7: [0xe2fcff, 0x428cff],
  cut: [0xe8ffff, 0x7857ff],
}

/** Mirror the actor's authored paths. Time zero is the impact tick.
 * The crest follows the tip through the centre, then peels away into a
 * short wave that traces the reach of this attack. */
export function bladeTrail(lines: Trails, kind: Slash | 'cut', time: number, range: number) {
  const special = kind === 'cut',
    heavy = kind === 'slash3'
  const first = kind === 'slash1'
  const [edge, glow] = hues[kind]
  if (kind === 'slash4') {
    if (time < 0) return
    const u = (time * HZ) / SPIN_TICKS
    const fade = 1 - ease((u - 1) / 0.4)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i <= 48; i++) {
        const h = i / 48,
          a = Math.max(0, Math.min(1, u) - 0.64 * (1 - h)) * Math.PI * 2
        const radius = 1.94 + (range - 1.94) * (1 - h) * 0.87 + j * 0.14
        const y = 1.14 + 0.24 * Math.cos(a) + 0.11 * j
        lines.point(
          Math.sin(a) * radius,
          y,
          Math.cos(a) * radius,
          Math.sin(h * Math.PI) * (j === 1 ? 0.18 : 0.36) * fade,
          j === 1 ? edge : glow,
          fade * (j === 1 ? 1 : 0.56),
        )
      }
    return
  }
  const half = halfArc(kind) / HZ
  const head = ease(0.5 + time / (2 * half))
  if (!head) return
  const fade = 1 - ease((time - half * 0.45) / (heavy ? 0.225 : 0.154))
  if (fade <= 0) return
  if (kind === 'slash5' || kind === 'slash6' || kind === 'slash7') {
    const rising = kind === 'slash5',
      slam = kind === 'slash6'
    for (let j = 0; j < 3; j++)
      for (let i = 0; i <= 36; i++) {
        const h = i / 36,
          phase = head * (1 - fade * (1 - h))
        const a = (phase - 0.5) * 2.5
        const r = 1.94 + (range - 1.94) * ease(time / 0.16) * (1 - h) + (j - 1) * 0.14
        const x = slam ? -0.24 * a : r * Math.sin(-a) * (rising ? 0.36 : 0.92)
        const y = rising
          ? 1.39 + 1.39 * Math.sin(a)
          : slam
            ? 1.9 - 1.86 * Math.sin(a)
            : 0.56 - 1.27 * Math.sin(a)
        lines.point(
          x,
          y,
          0.23 + r * Math.cos(a),
          Math.sin(h * Math.PI) * fade * (j === 1 ? 0.15 : slam ? 0.62 : 0.39),
          j === 1 ? edge : glow,
          fade * (j === 1 ? 1 : 0.62),
        )
      }
    if (time > 0)
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4,
          v = ease(time / 0.21),
          dx = Math.sin(a),
          dz = Math.cos(a)
        lines.spark(
          dx * v * (slam ? 1.9 : 0.76),
          rising ? 0.4 + v * (2.3 + dz) : 0.16 + v * (1 - v) * 2,
          2 + dz * v,
          dx * 0.34,
          rising ? 0.65 : 0.27,
          dz * 0.32,
          0.09,
          edge,
          fade,
        )
      }
    return
  }
  const tail = (1 - fade) * 0.84
  const travel = ease(time / (heavy ? 0.18 : 0.14))
  const reach = special ? 2.45 : Math.max(0.45, range)

  // Soft body, sharp outer rim and a separated fine brush stroke.
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i <= 32; i++) {
      const t = i / 32,
        p = tail + (head - tail) * t
      const angle = (2 * p - 1) * (heavy ? 1.12 : 1.46)
      // Keep the leading end near the animated blade as the wave peels off.
      const radius = 1.85 + (reach - 1.85) * travel * (1 - 0.63 * t * t) + (j - 1) * 0.19
      const x = Math.sin(angle) * radius * (first ? -1 : heavy ? -0.28 : 1)
      const y = heavy ? 1.47 - 1.31 * Math.sin(angle) : 1.15 + (first ? -0.02 : 0.45) * x
      const z = 0.08 + Math.cos(angle) * radius
      const w = Math.sin(Math.PI * t) * Math.min(1, head * 3) * (heavy ? 1.4 : 1)
      const width = w * (j === 0 ? 0.43 : j === 1 ? 0.168 : 0.063) * fade
      lines.point(x, y, z, width, j === 1 ? edge : glow, (j === 0 ? 0.5 : 1) * fade)
    }
  }
  if (time < 0) return
  // The finisher strikes down and spreads across the floor. Lighter strokes
  // release smaller shards tangentially in the direction of the swing.
  const scatter = clamp(time / (heavy ? 0.27 : 0.19))
  const scale = 1 - (1 - scatter) ** 2
  if (heavy) {
    // Two hooked brush marks where the downward stroke meets the ground.
    const fall = clamp((time - half * 0.54) * 6)
    if (fall > 0)
      for (let sign = -1; sign <= 1; sign += 2) {
        for (let i = 0; i <= 18; i++) {
          const t = i / 18
          const x = sign * 1.52 * t * fall
          const z = Math.min(reach, 1.52 + fall * (1.85 - 1.5 * t * t))
          lines.surface(x, 0.09, z, 0.26 * Math.sin(Math.PI * t) * fade, glow, fade)
        }
      }
  }
  for (let i = 0; i < (heavy ? 24 : 13); i++) {
    const a = i * 2.4
    const s = Math.sin(a)
    const z = 1.66 + Math.cos(a) * scale * (heavy ? 1.48 : 0.76)
    const dx = heavy ? s : first ? -0.74 : 0.74
    const x = (heavy ? 0 : s * 1.35) + dx * scale * 1.32
    const y = heavy
      ? 0.14 + Math.abs(s) * 1.38 * 4 * scatter * (1 - scatter)
      : 1.18 + (first ? 0.28 * Math.cos(a * 4) : 0.45 * x)
    const w = (heavy ? 0.119 : 0.073) * Math.sin(Math.PI * scatter)
    lines.spark(
      x,
      y,
      z,
      dx * 0.46,
      heavy ? 0.45 - scatter : first ? 0 : 0.18,
      0.46 * Math.cos(a),
      w,
      i % 3 ? edge : glow,
      1 - scatter,
    )
  }
}
