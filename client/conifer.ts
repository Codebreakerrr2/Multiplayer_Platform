import type { Scenery } from './scenery'
type Point = [number, number, number]

// Keep a tree's silhouette stable across map loads and clients.
export function conifer(
  g: Scenery,
  x: number,
  z: number,
  h: number,
  winter: boolean,
  near: boolean,
  seed = 0,
) {
  let state =
    (Math.imul(Math.round(x * 101), 73856093) ^
      Math.imul(Math.round(z * 101), 19349663) ^
      seed ^
      0x6749d5) >>>
    0
  function rand() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const tau = Math.PI * 2
  const spread = h * (0.198 + 0.068 * rand()),
    base = 0.23 + rand() * 0.1,
    load = 0.48 + 0.34 * rand()
  const lean = (rand() - 0.5) * h * 0.082,
    leanZ = (rand() - 0.5) * h * 0.063
  const trunk = (u: number): Point => [x + lean * u * u, h * u, z + leanZ * u * u]
  const radius = h * (near ? 0.032 : 0.019)
  if (near) {
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9
      const ring = (u: number, r: number, b: number): Point => {
        const c = trunk(u)
        return [c[0] + radius * r * Math.cos(b), c[1], c[2] + radius * r * Math.sin(b)]
      }
      const b = a + tau / 9
      const bark = [0x4c3730, 0x684638, 0x352d2b, 0x785542][i % 4]
      g.face(bark, [ring(0, 1.35, a), ring(0.38, 0.72, a), ring(0.38, 0.72, b), ring(0, 1.35, b)])
      g.face(bark, [ring(0.38, 0.72, a), ring(0.98, 0.07, a), ring(0.98, 0.07, b), ring(0.38, 0.72, b)])
      const foot = ring(0, 1.7 + rand() * 1.7, a)
      g.face(bark, [ring(0, 1.35, a), ring(0.11, 1, a + 0.28), foot])
      g.face(0x392c27, [foot, ring(0.11, 1, a + 0.28), ring(0, 1.35, b)])
      if (winter) g.taper(foot[0], -0.04, foot[2], 0.1 + 0.12 * rand(), 0.32, 0.08, 0xb7d2df, 6)
    }
  } else g.taper(x, -0.25, z, h * 0.93, radius, 0.045, 0x44332f, 5)
  const green = winter ? [0x173633, 0x254942, 0x335748, 0x22423e] : [0x172b27, 0x243b2c, 0x304737, 0x1e3329]
  const count = near ? 76 : 48
  const start = rand() * tau
  for (let i = 0; i < count; i++) {
    const t = (i + rand() * 0.65) / count
    const u = base + t * (1 - base)
    const a = start + i * 2.39996 + (rand() - 0.5) * 0.49
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const anchor = near ? trunk(u) : [x, h * u, z]
    const len = spread * (0.77 + 0.37 * rand()) * Math.pow(1 - t, near ? 0.62 : 0.52)
    const sag = (0.39 + rand() * 0.32) * (1 - 0.73 * t)
    const bend = (rand() - 0.5) * 0.32
    // A branch hangs under its snow load, then its outer shoots turn upwards.
    const at = (d: number, s: number, y: number): Point => {
      const w = s + bend * d * d
      return [
        anchor[0] + len * (d * dx - w * dz),
        anchor[1] + len * (y - sag * d * (1.55 - 0.69 * d) + 0.32 * t * d),
        anchor[2] + len * (d * dz + w * dx),
      ]
    }
    const tone = green[Math.floor(rand() * green.length)]
    const snowy = winter && rand() < load + 0.14 * t
    const width = 0.22 + 0.14 * rand()
    if (!near) {
      const tip = at(1, 0, -0.12),
        ridge = at(0.43, 0, 0.13)
      for (const s of [-1, 1]) {
        const edge = at(0.67, s * width * 1.82, -0.32)
        g.face(tone, [at(0, 0, 0), edge, tip, ridge])
        g.face(tone, [at(0.04, 0, 0.03), at(0.37, s * width, -0.49), edge], 0.78)
        if (snowy)
          g.face(
            0xc3dcea,
            [at(0.04, 0, 0.04), at(0.57, s * width * 1.32, -0.13), at(0.91, 0, 0.005), at(0.43, 0, 0.155)],
            0.73 + 0.26 * rand(),
          )
      }
      continue
    }
    if (t < 0.69) g.beam(at(0, 0, 0), at(0.62, 0, -0.035), 0.025 + len * 0.038, 0x523c30)
    for (const s of [-1, 1]) {
      const root = at(0, 0, 0),
        ridge = at(0.48, 0, 0.105),
        tip = at(1, 0, -0.045)
      const edge = at(0.51, s * width, -0.18)
      g.face(tone, [root, edge, ridge], 0.78)
      g.face(tone, [ridge, edge, tip])
      for (let j = 0; j < 5; j++) {
        const d = 0.05 + j * 0.153,
          reach = 0.26 + rand() * 0.18
        const w = s * width * (1.24 - 0.15 * j) * (0.84 + 0.4 * rand())
        const shoulder = at(d + 0.12, w * 0.66, -0.08)
        const end = at(d + reach, w, -0.18 - 0.17 * rand())
        const mid = at(d + 0.19, 0, 0.044)
        g.face(tone, [at(d, 0, 0.02), shoulder, end, mid], 0.71 + rand() * 0.38)
        g.face(tone, [mid, end, at(d + 0.36, w * 0.41, -0.09)], 0.83)
        if (snowy && rand() > 0.14) {
          const snow = rand() < 0.48 ? 0xc0d9eb : 0xe5f2f4
          g.face(
            snow,
            [
              at(d, 0, 0.077),
              at(d + 0.13, w * 0.62, -0.016),
              at(d + reach * 0.86, w * 0.79, -0.117),
              at(d + 0.21, 0, 0.092),
            ],
            0.77 + rand() * 0.21,
          )
        }
      }
      if (snowy)
        g.face(0xcde4ee, [
          at(0, 0, 0.038),
          at(0.48, s * width * 0.69, -0.016),
          at(0.94, 0, 0.036),
          at(0.48, 0, 0.153),
        ])
    }
  }
}
