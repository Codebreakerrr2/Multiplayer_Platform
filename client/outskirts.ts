import { crossing, farm } from '../shared/level'
import type { Scenery } from './scenery'
import type { Halos } from './halos'
type Batch = (x: number, z: number) => Scenery
type P = [number, number, number]
const iron = 0x23252b,
  dark = 0x10151c,
  rim = 0x877566,
  brass = 0xb58450,
  blue = 0x4deaff,
  glow = 0xffc270,
  wood = 0x653a2e
const tau = 2 * Math.PI
const rand = (i: number) => {
  const v = Math.sin(i * 12.963 + 533.1) * 4358.021
  return v - Math.floor(v)
}
// Hand-bent tube lettering on the west faces. The local horizontal axis points south.
const letters: Record<string, string> = {
  P: '06003041423303',
  G: '401001051636454323',
  N: '06004640',
  O: '100105163645413010',
  R: '06003041423303 2346',
  D: '06003041453606',
  K: '0006 400346',
  A: '06103046 1333',
  I: '0040 2026 0646',
  T: '0040 2026',
  E: '40000646 0333',
  L: '000646',
  M: '0600234046',
  U: '000516364540',
  S: '40100102133344453606',
  H: '0006 0343 4046',
  F: '060040 0333',
  '0': '100105163645413010',
  '7': '004016',
  W: '0006133640',
}
export function sign(g: Scenery, text: string, x: number, y: number, z: number, size: number, color: number) {
  for (let i = 0; i < text.length; i++)
    for (const stroke of letters[text[i]]?.split(' ') ?? []) {
      const at = (k: number): P => [
        x,
        y + (size * (3 - Number(stroke[k + 1]))) / 6,
        z - size * ((i - (text.length - 1) / 2) * 1.17 + (Number(stroke[k]) - 2) / 6),
      ]
      for (let j = 2; j < stroke.length; j += 2) g.beam(at(j - 2), at(j), size * 0.105, color)
    }
}
export function wire(g: Scenery, a: P, b: P, dip: number, w = 0.04) {
  const point = (t: number): P => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * dip,
    a[2] + (b[2] - a[2]) * t,
  ]
  for (let i = 0; i < 12; i++) g.beam(point(i / 12), point((i + 1) / 12), w, dark)
}
export function light(g: Scenery, h: Halos, x: number, y: number, z: number) {
  g.taper(x, y, z, 0.23, 0.26, 0.1, iron, 10)
  g.taper(x, y - 0.14, z, 0.14, 0.12, 0.17, glow, 10)
  h.add(x, y - 0.11, z)
}
function wheel(g: Scenery, x: number, y: number, z: number, r: number, side: number) {
  for (let i = 0; i < 12; i++) {
    const p = (j: number, k: number, d: number): P => [
      x + r * k * Math.cos((j * tau) / 12),
      y + r * k * Math.sin((j * tau) / 12),
      z + side * d,
    ]
    g.face(dark, [p(i, 1, 0), p(i + 1, 1, 0), p(i + 1, 1, 0.28), p(i, 1, 0.28)])
    for (const [k, c] of [
      [1, 0x151317],
      [0.55, 0x685950],
      [0.32, iron],
    ])
      g.face(c, [p(i, k, 0.31 - 0.025 * k), p(i + 1, k, 0.31 - 0.025 * k), p(i, 0, 0.31 - 0.025 * k)])
  }
}
function coach(g: Scenery) {
  const z = 6.35
  g.box(41, 1.76, z, 7.94, 2.52, 2.53, 0x95442b)
  g.box(41, 2.4, z, 7.99, 1.18, 2.56, 0x12212a)
  g.box(41, 3.04, z, 8.05, 0.17, 2.69, 0xb1a58d)
  g.box(41, 3.26, z, 2.54, 0.33, 1.67, 0x434342)
  for (const s of [-1, 1]) {
    const a = z + 1.31 * s
    for (let j = 0; j < 9; j++) {
      const x = 37.16 + j * 0.96
      g.box(x, 2.39, a, 0.068, 1.19, 0.084, iron)
      if (j === 8) continue
      g.box(x + 0.46, 2.72, a, 0.86, 0.39, 0.04, j % 3 ? 0x2d4144 : 0x49332b)
      if (j % 3 === 0) g.beam([x, 1.9, a + s * 0.04], [x + 0.72, 2.8, a + s * 0.04], 0.075, rim)
    }
    for (const y of [0.76, 1.58, 1.72]) g.box(41, y, a, 8, 0.071, 0.089, y < 1 ? iron : rim)
    for (const x of [38.53, 43.74]) wheel(g, x, 0.59, z + s * 1.08, 0.61, s)
    for (let j = 0; j < 6; j++) g.box(37.1 + j * 0.12, 1.19, a, 0.065, 0.51, 0.07, iron)
    g.box(36.98, 2.33, z + s * 0.57, 0.09, 1.02, 1.05, 0x283a42)
    g.box(36.92, 1.1, z + s * 0.88, 0.15, 0.25, 0.38, s > 0 ? glow : rim)
  }
  g.box(36.89, 0.71, z, 0.28, 0.21, 2.76, iron)
  for (let i = 0; i < 6; i++) g.box(36.94, 0.97 + i * 0.077, z, 0.14, 0.052, 1.18, dark)
}
export function wreck(g: Scenery) {
  // Bent hood, sloping windscreen and the missing passenger door.
  const body = 0x79432b
  g.box(40, 0.59, -3, 1.92, 0.52, 3.98, body)
  g.box(40, 0.881, -3, 1.91, 0.083, 3.88, 0x542a20)
  const panel = (y: number, z: number, r: number): P[] => [
    [40 - r, y, z],
    [40 + r, y, z],
  ]
  const slices = [
    panel(0.89, -4.18, 0.92),
    panel(1.48, -3.69, 0.75),
    panel(1.47, -2.61, 0.74),
    panel(0.89, -1.87, 0.93),
  ]
  for (let i = 0; i < 3; i++) {
    const a = slices[i],
      b = slices[i + 1]
    g.face(i === 1 ? body : 0x18272b, [a[0], a[1], b[1], b[0]])
    for (const s of [0, 1]) {
      g.beam(a[s], b[s], 0.081, body)
      if (i !== 1) g.beam(a[0], a[1], 0.066, body)
    }
  }
  for (const s of [-1, 1]) {
    const x = 40 + 0.96 * s,
      j = s < 0 ? 0 : 1
    g.face(0x182029, [slices[0][j], slices[1][j], slices[2][j], slices[3][j]])
    g.beam([x, 0.88, -3.29], [40 + 0.75 * s, 1.48, -3.24], 0.087, body)
    for (const z of [-4.25, -1.76]) {
      const at = (i: number, r: number): P => [
        x + s * (0.063 - 0.08 * r),
        0.4 + r * Math.sin((tau * i) / 12),
        z + r * Math.cos((tau * i) / 12),
      ]
      for (let i = 0; i < 12; i++) {
        g.face(0x101116, [at(i, 0.4), at(i + 1, 0.4), at(i, 0)])
        g.face(0x484043, [at(i, 0.207), at(i + 1, 0.207), at(i, 0)])
      }
      g.box(40, 0.31, z, 1.87, 0.52, 0.62, dark)
    }
    g.box(x, 0.782, -2.84, 0.045, 0.053, 0.29, brass)
    g.box(x, 0.531, -2.97, 0.055, 0.057, 1.76, iron)
    g.box(40 + s * 0.734, 0.71, -0.99, 0.34, 0.18, 0.081, s > 0 ? glow : iron)
    g.box(40 + s * 0.69, 0.69, -5.01, 0.44, 0.17, 0.061, 0x84261f)
    for (const z of [-3.88, -3.26, -2.98]) g.box(x, 0.64, z, 0.026, 0.29, 0.037, 0x382927)
  }
  g.box(40, 0.39, -1.02, 2.07, 0.15, 0.17, iron)
  g.box(40, 0.68, -0.985, 0.99, 0.22, 0.038, iron)
  g.box(40, 0.52, -0.934, 0.48, 0.116, 0.048, rim)
  g.beam([39.06, 1.08, -2.14], [38.83, 1.11, -2.15], 0.125, body)
  for (let i = 0; i < 5; i++) g.box(40, 0.608 + i * 0.037, -0.953, 0.95, 0.018, 0.024, rim)
}

export function terminal(sector: Batch, halos: Halos) {
  const g = sector(48, 0)
  coach(sector(41, 6))
  wreck(g)
  g.box(48, 7.13, 0, 1.2, 2.64, 56, 0x564f48)
  for (const s of [-1, 1]) {
    const z = s * 16
    g.box(48, 3.02, z, 1.2, 6.04, 24, 0x36383c)
    for (const y of [0.38, 1.05, 4.87, 5.29, 7.2, 8.41]) g.box(48, y, z, 1.64, 0.21, 24, rim)
    for (let j = 0; j < 5; j++) {
      const a = s * (6.4 + j * 4.8)
      g.box(48, 2.92, a, 1.42, 3.52, 4.44, iron)
      for (let u = 0; u < 8; u++)
        for (let v = 0; v < 6; v++) {
          const n = rand(j * 79 + u * 7 + v + s * 320)
          const c =
            n < 0.1 ? dark : n < 0.19 ? 0x203337 : n < 0.35 ? 0x36505a : n < 0.67 ? 0x365e66 : 0x49717a
          g.box(48, 1.49 + v * 0.551, a + (u - 3.5) * 0.54, 1.49, 0.513, 0.507, c)
          if (n > 0.52) g.box(47.24, 1.68 + v * 0.551, a + (u - 3.5) * 0.54, 0.034, 0.044, 0.39, 0x82a7a5)
        }
      for (const side of [-1, 1]) g.box(48, 3.18, a + side * 2.26, 1.95, 6.36, 0.27, 0x44434a)
      if (j !== 2 || s < 0) g.box(47.03, 5.17, a, 0.095, 0.089, 4.74, blue)
      for (let i = 0; i < 3; i++) g.box(47.19, 6.01 + i * 0.26, a, 0.59, 0.12, 4.68, 0x766963)
      if (j % 2 === 0) halos.add(46.92, 5.16, a, 'cyan')
    }
    g.box(48, 3.01, s * 4.32, 2.36, 6.02, 0.64, iron)
    for (const x of [46.76, 49.24]) g.box(x, 2.79, s * 4.32, 0.1, 4.4, 0.083, blue)
    g.box(48, 8.8, s * 9, 2, 1.07, 6.7, 0x454246)
    for (let j = 0; j < 4; j++)
      g.box(48, 9.3 + j * 0.37, s * (8 + j * 0.7), 1.85, 0.37, 4 - j * 0.75, 0x343038)
    for (let j = 0; j < 8; j++) g.box(46.73, 2.61 + j * 0.17, s * 4.85, 0.32, 0.073, 0.53, brass)
  }
  // Deep marquee with a ribbed underside, stepped brake-metal fascia and radiused corners.
  g.box(45.92, 5.52, 0, 5.51, 1.21, 11.38, iron)
  for (let j = 0; j < 31; j++) g.box(45.75, 4.88, (j - 15) * 0.358, 5.02, 0.1, 0.085, 0x483e3a)
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) light(g, halos, 44 + j * 1.41, 4.78, s * 3.23)
  for (const [y, c, w] of [
    [4.92, brass, 0.135],
    [5.06, blue, 0.073],
    [5.98, blue, 0.093],
    [6.17, rim, 0.15],
  ]) {
    g.box(43.11, y, 0, 0.19, w, 10, c)
    for (const s of [-1, 1]) {
      const at = (i: number): P => [
        44.01 - 0.92 * Math.cos((i * tau) / 36),
        y,
        s * (5 + 0.92 * Math.sin((i * tau) / 36)),
      ]
      for (let i = 0; i < 9; i++) g.beam(at(i), at(i + 1), w * 1.55, c)
      g.box(45.72, y, s * 5.91, 3.45, w, 0.15, c)
    }
  }
  sign(g, 'NORDKAI', 42.98, 5.53, 0, 0.69, glow)
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) g.box(43, 5.32 + i * 0.18, s * 3.92, 0.1, 0.071, 1.82 - 0.24 * i, brass)
  for (let i = -1; i <= 1; i++) halos.add(42.97, 5.98, 3.84 * i, 'cyan')
  // The broken tide-clock is visible from both approaches.
  for (let i = -3; i <= 3; i++) g.box(47, 8.2, i * 0.69, 0.92, 6.2 - Math.abs(i) * 0.78, 0.65, 0x30363a)
  for (const x of [46.41, 49.1]) {
    for (let i = 0; i < 40; i++) {
      const at = (j: number, r: number): P => [
        x,
        8.94 + Math.sin((j * tau) / 40) * r,
        Math.cos((j * tau) / 40) * r,
      ]
      for (const [r, c] of [
        [1.75, iron],
        [1.63, blue],
        [1.43, brass],
      ])
        g.beam(at(i, r), at(i + 1, r), r === 1.75 ? 0.39 : 0.098, c)
      if (i % 5 === 0) g.beam(at(i, 1.04), at(i, 1.34), 0.091, glow)
    }
    for (const s of [-1, 1]) g.beam([x, 8.94, 0], [x, 9.5 + s * 0.38, s * 0.72], 0.13, glow)
  }
  for (const s of [-1, 1]) {
    wire(g, [47, 9, s * 10], [28, 7, s * 7], 1.45)
    for (let i = 0; i < 32; i++) {
      const x = 43 + rand(i + 8) * 4,
        z = s * (4.5 + rand(i + 40) * 8),
        r = 0.053 + rand(i + 39) * 0.26
      g.box(x, r * 0.29, z, r * 1.41, 0.63 * r, r, i % 2 ? 0x655149 : 0x302b2d, rand(i) * 6)
    }
    for (const z of [8.8, 12.9, 17.6]) {
      g.box(47.06, 3.58, s * z, 0.31, 3.08, 0.23, iron)
      for (let i = 0; i < 8; i++) g.box(46.91, 2.17 + i * 0.38, s * z, 0.081, 0.047, 0.39, brass)
    }
  }
}
export function townFront(
  g: Scenery,
  x: number,
  z: number,
  hx: number,
  hz: number,
  h: number,
  i: number,
  halos: Halos,
) {
  const wall = [0x67493e, 0x796354, 0x5e5955, 0x473b3a, 0x4a4748, 0x77574a][i]
  g.box(x, h / 2, z, hx * 2, h, hz * 2, wall)
  for (const y of [0.35, 3.18, h - 0.59, h])
    g.box(x, y, z, 2 * hx + 0.36, 0.26, 2 * hz + 0.36, y < 1 ? iron : rim)
  for (const s of [-1, 1])
    for (const across of [false, true]) {
      const len = across ? hz : hx
      const part = (u: number, y: number, v: number, w: number, k: number, t: number, c: number) =>
        across ? g.box(x + s * (hx + v), y, z + u, t, k, w, c) : g.box(x + u, y, z + s * (hz + v), w, k, t, c)
      const count = Math.floor(len * 1.06)
      for (let j = 0; j < count; j++) {
        const u = ((j + 0.5) * 2 * len) / count - len
        for (let y = 1.61; y < h - 1; y += 2.79) {
          const lit = rand(i * 102 + j * 83 + s * 56 + y) > 0.74
          part(u, y, 0.08, 1.49, 2.06, 0.18, 0x292527)
          part(u, y, 0.18, 1.18, 1.71, 0.045, lit ? glow : 0x16222a)
          part(u, y, 0.22, 0.077, 1.82, 0.06, iron)
          part(u, y + 0.18, 0.22, 1.29, 0.085, 0.06, iron)
          part(u, y - 1.05, 0.18, 1.63, 0.133, 0.46, rim)
          if (y < 2 && j % 2)
            for (let k = 0; k < 3; k++) part(u, y - 0.62 + k * 0.38, 0.25, 1.53, 0.235, 0.12, wood)
        }
      }
      part(len - 0.23, h * 0.47, 0.15, 0.137, h * 0.94, 0.17, iron)
    }
  g.box(x, h + 1, z, 2.78, 1.96, 2.21, 0x433f40)
  for (let j = 0; j < 7; j++) g.box(x - hx * 0.6 + j * 0.29, h + 0.47, z, 0.11, 0.93, 2.14, rim)
  for (const s of [-1, 1]) g.box(x + s * hx, h + 0.41, z, 0.35, 0.82, 2 * hz + 0.27, wall)
  if (i === 1 || i === 4) {
    g.box(x - hx - 0.42, 4.02, z, 0.96, 1.24, 5.21, iron)
    sign(g, i === 1 ? 'KINO' : 'OST', x - hx - 0.99, 4, z, 0.75, i === 1 ? glow : blue)
    for (const y of [3.38, 4.65]) g.box(x - hx - 0.97, y, z, 0.11, 0.079, 5.34, blue)
    halos.add(x - hx - 1, 4.65, z, 'cyan')
  }
}
export function roof(
  g: Scenery,
  x: number,
  end: number,
  z: number,
  r: number,
  y: number,
  peak: number,
  color: number,
) {
  for (const s of [-1, 1]) {
    const at = (u: number, k: number): P => [u, peak + (y - peak) * k, z + s * r * k]
    g.face(color, [at(x, 0), at(x, 1), at(end, 1), at(end, 0)], s > 0 ? 1 : 0.79)
    for (let u = x; u <= end; u += 0.48) g.beam(at(u, 0), at(u, 1), 0.065, iron)
    g.beam(at(x, 1), at(end, 1), 0.26, iron)
    for (const u of [x, end]) g.beam(at(u, 0), at(u, 1), 0.26, rim)
  }
  g.beam([x, peak, z], [end, peak, z], 0.24, rim)
}
export function coveredBridge(sector: Batch, halos: Halos) {
  const { west: l, east: r, tunnel: t, bridge: z, half: k } = crossing
  const g = sector(95, z)
  roof(g, l - 0.79, r + 0.79, z, k + 0.68, 5.75, 8.48, 0x552f29)
  for (let i = 0; i <= 5; i++) {
    const x = l + (i * (r - l)) / 5
    g.box(x, 5.71, z, 0.28, 0.35, 8.47, wood)
    for (const s of [-1, 1]) {
      const u = z + s * 4.12
      g.box(x, 2.95, u, 0.33, 5.9, 0.36, wood)
      g.beam([x, 3.8, u], [x, 5.77, z + s * 2.45], 0.31, wood)
      g.beam([x, 5.72, u], [x, 8.41, z], 0.22, iron)
      if (i < 5)
        for (const e of [0, 1]) g.beam([x, 0.92 + e * 4.72, u], [x + 3.4, 5.64 - e * 4.72, u], 0.23, wood)
    }
    if (i % 2 === 0) light(g, halos, x, 5.5, z)
  }
  for (const s of [-1, 1]) {
    for (const y of [0.22, 0.6, 1.02, 4.95, 5.38]) g.box(95.5, y, z + s * 4.15, 17.4, 0.33, 0.23, wood)
    for (const x of [l, r]) g.box(x, 2.68, z + s * 4.06, 0.38, 0.09, 0.38, glow)
  }
  for (let i = 0; i < 48; i++)
    g.box(87.16 + i * 0.354, 0.008, z, 0.342, 0.024, 8.12, i % 3 ? 0x51413a : 0x604a3b)
  g.box(l - 0.32, 6.52, z, 0.23, 1.07, 5.83, iron)
  sign(g, 'NORDSTEG', l - 0.52, 6.49, z, 0.55, glow)
}
export function tunnelVault(q: Scenery, halos: Halos) {
  const { west: l, east: r, tunnel: t } = crossing
  for (const s of [-1, 1]) {
    q.box(95.5, 2.7, t + 4.4 * s, 17, 5.4, 0.8, 0x403e40)
    for (const y of [0.25, 0.47, 1.37, 3.32])
      q.box(95.5, y, t + 4.02 * s, 17, 0.084, 0.2, y === 1.37 ? brass : iron)
  }
  for (let j = 0; j < 20; j++) {
    const at = (x: number, i: number, v: number): P => [
      x,
      3.5 + Math.sin((i * Math.PI) / 20) * v,
      t + Math.cos((i * Math.PI) / 20) * v,
    ]
    q.face(iron, [at(l, j, 4), at(l, j + 1, 4), at(r, j + 1, 4), at(r, j, 4)])
    for (const x of [l, r, l + 4, l + 8.5, l + 13]) {
      q.face(j % 2 ? 0x71675e : 0x5b5757, [
        at(x, j, 3.96),
        at(x, j + 1, 3.96),
        at(x, j + 1, 4.65),
        at(x, j, 4.65),
      ])
      q.beam(at(x, j, 3.99), at(x, j + 1, 3.99), 0.19, rim)
    }
  }
  for (const x of [l, r]) {
    for (const s of [-1, 1]) q.box(x, 1.9, t + s * 4.37, 0.56, 3.8, 0.74, rim)
    q.box(x, 7.99, t, 0.52, 1.06, 5, iron)
  }
  sign(q, '07', l - 0.33, 8, t, 0.77, glow)
  for (let i = 0; i < 5; i++) {
    for (const s of [-1, 1]) {
      const x = 88 + i * 3.75,
        u = t + 3.91 * s
      q.box(x, 2.78, u, 1.19, 0.13, 0.12, glow)
      halos.add(x, 2.78, u)
    }
  }
}
function crossings(sector: Batch, halos: Halos) {
  const { west: l, east: r, tunnel: t, bridge: z } = crossing
  coveredBridge(sector, halos)
  const g = sector(95, z),
    q = sector(95, t)
  tunnelVault(q, halos)
  q.box(95.5, 4.38, -22.2, 17, 8.76, 11.6, 0x393336)
  for (const [a, b] of [
    [-7.62, 8],
    [16, 28],
  ]) {
    for (const x of [l, r]) {
      for (let z = a; z < b; z += 2.5) g.box(x, 0.61, z, 0.21, 1.22, 0.21, iron)
      for (const y of [0.46, 1.09]) g.box(x, y, (a + b) / 2, 0.13, 0.14, b - a, iron)
    }
  }
  for (let i = 0; i < 20; i++) {
    const z = -7.55 + rand(i + 9) * 2.9,
      x = 88 + rand(i + 25) * 14
    q.taper(x, 0, z, 2 + rand(i + 71) * 6, 1.23, 0.7, 0x494447, 6)
  }
}
export function barn(sector: Batch, h: Halos) {
  const { west: l, east: r, half: k, door: v } = farm
  const g = sector(l, 0)
  const red = 0x822f23,
    pale = 0xc0ad8e
  roof(g, l - 0.8, r + 0.8, 0, k + 0.63, 6.1, 10.87, 0x302b2d)
  for (const s of [-1, 1]) {
    g.box(128, 3.09, s * 6.8, 14, 6.18, 0.4, red)
    for (let i = 0; i < 46; i++) {
      const x = 121.15 + i * 0.303
      g.box(x, 3.16, s * 7.04, 0.268, 6.14, 0.11, rand(i + 22) > 0.43 ? 0x953929 : 0x772d26)
    }
    for (const y of [0.35, 3.96, 6.05]) g.box(128, y, s * 7.08, 14.22, 0.16, 0.16, pale)
    for (const x of [l, 124.5, 128, 131.5, r]) {
      g.box(x, 3.03, s * 6.62, 0.24, 6.06, 0.24, wood)
      g.beam([x, 4.17, s * 6.59], [x, 6.11, s * 4.55], 0.32, wood)
      g.box(x, 6.17, 0, 0.26, 0.29, 14, wood)
      g.beam([x, 6.23, s * 7], [x, 10.8, 0], 0.25, wood)
    }
  }
  for (const side of [-1, 1]) {
    const x = side < 0 ? l : r
    for (let i = -22; i <= 22; i++) {
      const z = i * 0.31,
        top = 10.72 - 0.613 * Math.abs(z),
        bottom = Math.abs(z) < v ? 4.7 : 0
      g.box(
        x - side * 0.16,
        (top + bottom) / 2,
        z,
        0.33,
        top - bottom,
        0.302,
        rand(i + 7) > 0.49 ? red : 0x702d25,
      )
    }
    for (const s of [-1, 1]) {
      for (const z of [v, 6.97]) g.box(x + side * 0.09, 3.19, z * s, 0.28, 6.38, 0.22, pale)
      for (const c of [-1, 1])
        g.beam(
          [x + side * 0.14, 0.16, s * (4.95 + c * 1.76)],
          [x + side * 0.14, 4.52, s * (4.95 - c * 1.76)],
          0.18,
          pale,
        )
      g.beam([x + side * 0.09, 6.19, s * 7], [x + side * 0.09, 10.66, 0], 0.19, pale)
      g.box(x + side * 0.12, 5.48, 4.91 * s, 0.13, 1.2, 1.64, iron)
      for (const u of [-1, 0, 1])
        for (const w of [-1, 1])
          g.box(
            x + side * 0.2,
            5.49 + 0.24 * w,
            4.91 * s + 0.46 * u,
            0.066,
            0.404,
            0.397,
            w === 1 && u !== 0 ? glow : 0x69513a,
          )
      light(g, h, x + side * 0.5, 4.12, s * 3.36)
    }
    for (const y of [4.67, 6.29]) g.box(x + side * 0.17, y, 0, 0.23, 0.213, 14.31, pale)
    g.box(x + side * 0.13, 7.87, 0, 0.33, 2.56, 2.21, iron)
    for (let i = 0; i < 9; i++) g.box(x + side * 0.33, 6.86 + i * 0.25, 0, 0.13, 0.11, 2.17, wood)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 15; i++) g.box(121.4 + i * 0.94, 2.81, s * 6.51, 0.059, 5.51, 0.14, wood)
    for (const y of [0.53, 2.1, 4.7]) g.box(128, y, s * 6.54, 14, 0.18, 0.18, 0x3e2723)
    for (const x of [123.6, 132.4]) light(g, h, x, 3.64, s * 6.21)
    for (let i = 0; i < 8; i++) {
      const a = rand(i + 114) * 0.6 + 0.1
      g.box(121.45 + 1.79 * i, a / 2, 6.31 * s, 0.94, a, 0.48, 0x775538)
    }
  }
  light(g, h, 128, 5.98, 0)
  // Windpump on a tapered lattice mast.
  const x = 115.5,
    z = -7.5
  for (const s of [-1, 1])
    for (const u of [-1, 1]) {
      g.beam([x + s * 1.49, 0, z + u * 1.49], [x + s * 0.21, 11, z + u * 0.21], 0.18, iron)
      for (let i = 0; i < 4; i++) {
        const r = 1.48 - i * 0.29
        g.beam(
          [x + s * r, i * 2.5, z + u * r],
          [x + s * (r - 0.29), i * 2.5 + 2.5, z - u * (r - 0.29)],
          0.073,
          rim,
        )
      }
    }
  for (let j = 0; j < 16; j++) {
    const at = (a: number, r: number, o = 0): P => [
      x - 0.56 + o,
      11 + r * Math.sin((a * tau) / 16),
      z + r * Math.cos((a * tau) / 16),
    ]
    g.beam([x - 0.56, 11, z], at(j, 2.96), 0.065, iron)
    g.beam(at(j, 1.74), at(j + 1, 1.74), 0.061, rim)
    if (j !== 4 && j !== 13)
      g.face(j % 2 ? rim : 0x82594b, [
        at(j, 1.48),
        at(j, 3.18),
        at(j + 0.72, 3.18, 0.21),
        at(j + 0.6, 1.48, 0.21),
      ])
  }
  g.box(x, 11, z, 1.42, 0.51, 0.51, iron)
  g.taper(126.5, 0, 16.5, 9.97, 2.5, 2.5, 0x827973, 20)
  g.taper(126.5, 9.97, 16.5, 2.06, 2.71, 0.12, iron, 20)
  for (let i = 0; i < 9; i++) g.taper(126.5, 0.4 + i * 1.17, 16.5, 0.1, 2.56, 2.56, 0x484145, 20)
  g.box(125.5, 2.76, -19.5, 13, 5.52, 7, 0x733125)
  roof(g, 118.4, 132.6, -19.5, 4, 5.5, 7.7, iron)
  for (let i = 0; i < 5; i++)
    g.box(120.5 + i * 2.51, 2.35, -15.97, 2.24, 4.64, 0.15, i === 3 ? 0x51453a : 0x28232a)
  for (const [x, z, n] of [
    [110, 5, 2],
    [106, 17, 4],
    [135, -15, 3],
  ]) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 2; j++) {
        const u = x + 0.79 + i * 1.57,
          v = z + 0.79 + j * 1.48
        g.box(u, 0.72, v, 1.55, 1.44, 1.45, 0x906736)
        for (const s of [-1, 1]) g.box(u + s * 0.43, 0.72, v, 0.055, 1.49, 1.48, 0x492f1f)
      }
  }
}
export function pine(g: Scenery, x: number, z: number, h: number, n: number) {
  g.taper(x, -0.3, z, h * 0.81, h * 0.022, 0.06, 0x31282a, 6)
  for (let j = 0; j < 7; j++) {
    const y = h * (0.14 + 0.111 * j),
      r = h * (0.2 - 0.022 * j)
    const at = (k: number): P => [
      x + Math.cos((k * tau) / 10 + j) * r * (0.8 + 0.38 * rand(n + k + j)),
      y + rand(k + n) * h * 0.098,
      z + Math.sin((k * tau) / 10 + j) * r,
    ]
    for (let i = 0; i < 10; i++)
      g.face([0x1c2929, 0x18262b, 0x263531, 0x233030][(i + j + n) % 4], [
        [x, y + h * (0.34 - j * 0.015), z],
        at(i),
        at((i + 1) % 10),
      ])
  }
}
export function outskirts(sector: Batch, h: Halos) {
  const route = sector(70, 0)
  route.box(68, 3.29, 0, 0.24, 0.89, 3.96, iron)
  route.box(68, 2.11, 0, 0.115, 2.76, 0.115, brass)
  sign(route, 'HOF', 67.81, 3.29, 0, 0.57, glow)
  for (const s of [-1, 1])
    for (const j of [-1, 1])
      route.beam([67.82, 3.3, 1.77 * s], [67.82, 3.3 + j * 0.24, 1.41 * s], 0.088, blue)
  crossings(sector, h)
  barn(sector, h)
  sector(140, 0).box(155, -0.38, 0, 28, 0.66, 65, 0x252326)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 55; i++) {
      const x = 83 + rand(i + 211 * s) * 82,
        z = s * (29 + rand(104 + i) * 18)
      pine(sector(x, z), x, z, 6 + rand(i + 39) * 15, i)
    }
    for (let i = 0; i < 14; i++) {
      const x = 144 + rand(i + 111) * 13,
        z = s * (1 + rand(107 + i) * 30)
      pine(sector(x, z), x, z, 8 + rand(i + 68) * 9, i)
    }
  }
  // Fences follow the playable edge, with trees and hillside silhouettes beyond it.
  for (const s of [-1, 1])
    for (let i = 0; i < 24; i++) {
      const x = 83 + 2.5 * i,
        z = s * 27.94,
        g = sector(x, z)
      g.box(x, 0.95, z, 0.15, 1.9, 0.15, wood)
      for (const y of [0.58, 1.43]) g.box(x + 1.25, y, z, 2.55, 0.18, 0.12, wood)
      g.taper(x, -1, s * 37, 4 + rand(i + 6) * 4, 9, 2, 0x393336, 8)
    }
  for (let i = -11; i < 12; i++) {
    const g = sector(142, i * 2.5)
    g.box(142, 1, i * 2.5, 0.16, 2, 0.16, wood)
    for (const y of [0.58, 1.43]) g.box(142, y, i * 2.5, 0.15, 0.18, 2.52, wood)
  }
  for (const s of [-1, 1]) {
    let last: P | undefined
    for (const x of [28, 47, 63, 76, 86, 105, 117, 134]) {
      const z = s * (x < 50 ? 7 : x < 75 ? 7.2 : x < 106 ? 16.44 : 13.9)
      const g = sector(x, z),
        y = 7 + rand(x) * 1.6
      if (x !== 47) {
        g.taper(x, 0, z, y, 0.14, 0.088, wood, 7)
        g.box(x, y - 0.22, z, 0.18, 0.18, 2.6, wood)
        for (const k of [-1, 0, 1]) g.taper(x, y - 0.19, z + k, 0.29, 0.097, 0.083, iron, 6)
        if (s > 0 || x > 86) light(g, h, x, y - 0.5, z - 0.41 * s)
      }
      if (last)
        for (const k of [-1, 1])
          wire(g, [last[0], last[1], last[2] + k], [x, y, z + k], 1.18 + k * 0.14, 0.046)
      last = [x, y, z]
    }
  }
  // Stubble in clumps leaves the roads and the barn floor legible.
  for (let i = 0; i < 1650; i++) {
    const x = 104 + rand(i + 88) * 38,
      z = (rand(i + 471) - 0.5) * 55
    if (Math.abs(z) < 9 || (Math.abs(z) < 16 && x < 118)) continue
    const g = sector(x, z)
    for (let j = 0; j < 4; j++) {
      const u = x + rand(i + j) * 0.31,
        v = z + rand(i * 3 + j) * 0.28
      g.face(j % 2 ? 0x6a5632 : 0x59472e, [
        [u - 0.09, 0, v],
        [u + 0.09, 0, v + 0.08],
        [u + 0.16, 0.23 + 0.56 * rand(i + j * 8), v - 0.19],
      ])
    }
  }
}
