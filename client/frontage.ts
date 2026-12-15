import type { plots } from '../shared/valley'
import { Scenery } from './scenery'
import type { Halos } from './halos'
import { light, roof, sign, wire } from './outskirts'
type P = [number, number, number]
type Plot = (typeof plots)[number]
const iron = 0x21232a,
  shadow = 0x14151a,
  brass = 0xb17c48,
  cream = 0xb49b7c,
  blue = 0x4deaff,
  gold = 0xffbc66
const noise = (k: number) => {
  const a = Math.sin(k * 57.31 + 12.84) * 38715.36
  return a - Math.floor(a)
}

// Chamfered courses keep the corners continuous around masonry, flashing and eaves.
function course(g: Scenery, o: Plot, y: number, top: number, pad: number, lip: number, r: number, c: number) {
  const [a, b, d, e] = o.rect
  function ring(h: number, t: number): P[] {
    const l = a - t,
      k = b + t,
      m = d - t,
      n = e + t
    const bevel = Math.max(0.08, r + t * 0.55)
    return [
      [l + bevel, h, m],
      [k - bevel, h, m],
      [k, h, m + bevel],
      [k, h, n - bevel],
      [k - bevel, h, n],
      [l + bevel, h, n],
      [l, h, n - bevel],
      [l, h, m + bevel],
    ]
  }
  const lo = ring(y, pad),
    hi = ring(top, lip)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    g.face(c, [lo[i], lo[j], hi[j], hi[i]], [0.85, 0.78, 0.72, 0.91, 1, 0.95, 1.05, 0.95][i])
  }
  g.face(c, hi, 1.1)
  g.face(c, lo, 0.62)
}

// Local coordinates on a facade are horizontal distance, height and outward relief.
class Bay extends Scenery {
  constructor(
    private target: Scenery,
    readonly at: (u: number, y: number, v: number) => P,
  ) {
    super()
  }
  override face(c: number, points: P[], light = 1) {
    this.target.face(
      c,
      points.map((p) => this.at(...p)),
      light,
    )
  }
}
function opening(
  g: Bay,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  door: boolean,
  arch: boolean,
  works: boolean,
  wall: number,
) {
  const r = w * 0.5,
    curve = arch ? Math.min(r * 0.86, h * 0.34) : 0
  const spring = y + h - curve,
    depth = -0.38
  const lit = !door && noise(seed) > 0.72,
    ruined = !lit && !door && noise(seed + 11) > 0.59
  const glass = lit ? (noise(seed + 5) > 0.54 ? 0xffab5b : 0xc28448) : ruined ? 0x101419 : 0x233440
  const at = (u: number, v: number, k: number): P => [x + u, v, k]
  const panel = (a: number, b: number, l: number, t: number, k: number, c: number) =>
    g.face(c, [at(a, l, k), at(b, l, k), at(b, t, k), at(a, t, k)])
  panel(-r, r, y, spring, depth, door ? 0x322928 : glass)
  for (const s of [-1, 1]) {
    const u = s * r
    g.face(wall, [at(u, y, 0), at(u, y, depth), at(u, spring, depth), at(u, spring, 0)], s < 0 ? 0.46 : 0.64)
    g.box(x + u, (spring + y) * 0.5, -0.05, 0.135, spring - y, 0.21, door ? cream : iron)
  }
  g.face(iron, [at(-r, y, 0), at(r, y, 0), at(r, y, depth), at(-r, y, depth)])
  if (arch) {
    const p = (n: number, rise: number, v: number): P =>
      at((r + rise) * Math.cos((n * Math.PI) / 10), spring + (curve + rise) * Math.sin((n * Math.PI) / 10), v)
    for (let n = 0; n < 10; n++) {
      const a = p(n, 0, 0),
        b = p(n + 1, 0, 0)
      g.face(glass, [at(0, spring, depth), p(n, 0, depth), p(n + 1, 0, depth)])
      g.face(iron, [a, b, p(n + 1, 0, depth), p(n, 0, depth)])
      g.face(wall, [a, b, [b[0], y + h, 0], [a[0], y + h, 0]])
      g.face(n % 2 ? 0x88715c : 0x9c856f, [
        p(n, 0, 0.03),
        p(n + 1, 0, 0.03),
        p(n + 1, 0.16, 0.07),
        p(n, 0.16, 0.07),
      ])
      if (n % 2 === 0) g.beam(at(0, spring, -0.22), p(n, 0, -0.22), 0.05, iron)
    }
    g.box(x, y + h + 0.04, 0.07, 0.19, 0.33, 0.15, cream)
  } else {
    g.face(iron, [at(-r, spring, 0), at(r, spring, 0), at(r, spring, depth), at(-r, spring, depth)])
    g.box(x, spring + 0.035, 0.015, w + 0.25, 0.14, 0.18, 0x806f60)
  }
  g.box(x, spring, -0.18, w, 0.095, 0.24, iron)
  if (door) {
    for (let n = 0; n < 9; n++)
      g.box(x + ((n - 4) * w) / 9, (y + spring) / 2, -0.31, w / 9 - 0.015, spring - y, 0.085, 0x49332b)
    for (const level of [0.31, spring - 0.32]) g.box(x, level, -0.24, w, 0.12, 0.08, iron)
    g.box(x, spring * 0.5, -0.17, 0.085, spring, 0.1, iron)
    for (const side of [-1, 1]) g.box(x + side * 0.13, 1.35, -0.1, 0.051, 0.37, 0.11, brass)
  } else {
    g.box(x, y - 0.04, -0.06, w + 0.34, 0.15, 0.46, cream)
    const rows = works ? 4 : 2,
      cols = works ? 3 : 2
    for (let j = 1; j < rows; j++) g.box(x, y + (j * (spring - y)) / rows, -0.2, w, 0.066, 0.09, iron)
    for (let j = 1; j < cols; j++)
      g.box(x - r + (w * j) / cols, (spring + y) * 0.5, -0.21, 0.067, spring - y, 0.11, iron)
    if (ruined) {
      for (let j = 0; j < 4; j++) {
        const u = (j / 4 - 0.5) * w
        g.face(0x506365, [
          at(u, spring, -0.33),
          at(u + w * 0.23, spring, -0.33),
          at(u + w * 0.12, spring - 0.51 * noise(seed + j), -0.33),
        ])
      }
      if (y < 3)
        for (let k = 0; k < 3; k++) {
          const v = y + 0.42 + k * 0.43,
            slant = noise(seed + k) * 0.65 - 0.31
          g.beam(
            at(-r - 0.12, v - slant, 0.055),
            at(r + 0.12, v + slant, 0.055),
            0.16,
            k === 1 ? 0x9a6b45 : 0x60432f,
          )
        }
    }
  }
}

function facade(g: Bay, width: number, o: Plot, i: number, side: number, wall: number) {
  const works = o.style === 'works',
    city = o.style === 'city',
    retro = o.style === 'diner' || o.style === 'gas'
  const floors = Math.max(2, Math.round(o.h / (works ? 4.7 : 3.58)))
  const count = Math.max(1, Math.floor(width / (works ? 3.5 : 2.52)))
  const pitch = width / count,
    level = o.h / floors
  for (let j = 0; j < count; j++) {
    const x = (j + 0.5) * pitch - width / 2,
      seed = i * 73 + j * 31 + side * 19
    for (let n = 0; n < floors; n++) {
      const door = n === 0 && j === Math.floor(count / 2) && side % 2 === 0
      const base = n * level,
        top = base + level,
        y = base + (door ? 0 : level * 0.19),
        height = top - y - level * 0.19
      const w = pitch * (door ? 0.79 : retro ? 0.81 : works ? 0.7 : 0.61)
      const face = (a: number, b: number, l: number, t: number) => {
        if (t > l)
          g.face(
            wall,
            [
              [x + a, l, 0],
              [x + b, l, 0],
              [x + b, t, 0],
              [x + a, t, 0],
            ],
            0.91 + noise(seed + 3) * 0.14,
          )
      }
      face(-pitch / 2, -w / 2, base, top)
      face(w / 2, pitch / 2, base, top)
      face(-w / 2, w / 2, base, y)
      face(-w / 2, w / 2, y + height, top)
      opening(
        g,
        x,
        y,
        w,
        height,
        seed + n * 13,
        door,
        city && (n === 0 || n === floors - 1 || i % 3 === 0),
        works,
        wall,
      )
      if (city && n === 1 && side === 0 && i % 2 === 1) {
        g.box(x, base + 0.24, 0.29, pitch - 0.22, 0.19, 1.02, 0x7d6856)
        for (let k = -3; k <= 3; k++) g.box(x + (k * pitch) / 7, base + 0.8, 0.78, 0.052, 1.05, 0.054, iron)
        for (const v of [0.45, 1.28]) g.box(x, base + v, 0.78, pitch - 0.16, 0.075, 0.08, iron)
        for (const s of [-1, 1])
          g.beam(
            [x + s * pitch * 0.41, base - 0.5, 0.02],
            [x + s * pitch * 0.41, base + 0.24, 0.78],
            0.13,
            iron,
          )
      }
    }
    if (j && works) g.box(x - pitch * 0.5, o.h * 0.5, 0.014, 0.32, o.h, 0.25, 0x988b76)
  }
  // A scalloped canvas shop awning, with a torn hem on one end.
  if ((retro || (city && i % 3 === 2)) && side === 0) {
    const span = width * 0.92,
      N = Math.ceil(span / 0.47)
    for (let n = 0; n < N; n++) {
      const u = span * (n / N - 0.5),
        v = u + span / N
      const color = n % 2 ? 0xb5916c : retro ? 0x8c3324 : 0x2d5753
      const y = Math.max(4.09, level - 0.11),
        tip = n === N - 1 ? 1.06 : 1.41
      g.face(color, [
        [u, y, 0.02],
        [v, y, 0.02],
        [v, y - 0.55, tip],
        [u, y - 0.55, 1.41],
      ])
      g.face(
        color,
        [
          [u, y - 0.55, 1.41],
          [v, y - 0.55, tip],
          [v, y - 0.77, tip],
          [(u + v) / 2, y - 0.86, tip],
          [u, y - 0.77, 1.41],
        ],
        0.76,
      )
    }
  }
  if (!retro)
    for (const s of [-1, 1]) {
      const u = s * (width * 0.5 - 0.13)
      g.taper(u, 0.2, 0.04, o.h - 0.36, 0.084, 0.084, 0x3e3734, 7)
      for (let v = 0.42; v < o.h; v += 2.77) g.taper(u, v, 0.04, 0.1, 0.11, 0.11, brass, 7)
    }
}
export function buildFrontage(g: Scenery, h: Halos, o: Plot, i: number) {
  const {
    rect: [a, b, d, e],
    h: H,
    style,
  } = o
  const x = (a + b) / 2,
    z = (d + e) / 2,
    w = b - a,
    l = e - d
  const works = style === 'works',
    retro = style === 'diner' || style === 'gas',
    city = style === 'city'
  const wall = works ? 0x81786b : retro ? 0x98513b : [0x805046, 0x7b7062, 0x715649, 0x625e61, 0x78493c][i % 5]
  const r = retro ? 0.78 : 0.42
  course(g, o, 0, H, -0.46, -0.46, r, shadow)
  // Connect chamfered corners between four recessed facades.
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const point = (k: number, y: number): P => [x + s * (w / 2 - k * r), y, z + t * (l / 2 - (1 - k) * r)]
      g.face(wall, [point(0, 0), point(1, 0), point(1, H), point(0, H)], 0.8)
      for (let v = 0.3; v < H; v += 0.56) g.beam(point(0, v), point(1, v), 0.078, 0x8d7863)
    }
  const faces = [
    new Bay(g, (u, y, v) => [x - u, y, e + v]),
    new Bay(g, (u, y, v) => [b + v, y, z + u]),
    new Bay(g, (u, y, v) => [x + u, y, d - v]),
    new Bay(g, (u, y, v) => [a - v, y, z - u]),
  ]
  faces.forEach((face, j) => facade(face, (j % 2 ? l : w) - 2 * r, o, i, j, wall))
  const floors = Math.max(2, Math.round(H / (works ? 4.7 : 3.58)))
  for (let j = 1; j < floors; j++) {
    const y = (j * H) / floors
    course(g, o, y - 0.19, y - 0.04, 0.025, 0.165, r, 0x716359)
    course(g, o, y - 0.04, y + 0.095, 0.165, 0.075, r, 0x98806b)
  }
  course(g, o, 0, 0.26, 0.12, 0.03, r, 0x433d3a)
  course(g, o, H - 0.4, H - 0.13, 0.03, 0.35, r, 0x88725d)
  course(g, o, H - 0.13, H + 0.14, 0.37, 0.34, r, iron)
  if (works) {
    // Sawtooth northlights and ribbed furnace stacks.
    const n = Math.max(2, Math.floor(w / 4))
    for (let j = 0; j < n; j++) {
      const u = a + (j * w) / n,
        v = u + w / n
      g.face(0x41404a, [
        [u, H, d],
        [u, H, e],
        [v, H + 2.32, e],
        [v, H + 2.32, d],
      ])
      g.face(0x34505a, [
        [v, H, d],
        [v, H + 2.32, d],
        [v, H + 2.32, e],
        [v, H, e],
      ])
      for (const t of [d, e])
        g.face(wall, [
          [u, H, t],
          [v, H, t],
          [v, H + 2.32, t],
        ])
    }
    for (const s of [-1, 1]) {
      const u = x + s * w * 0.23
      for (let j = 0; j < 6; j++) {
        const y = H + j * 2.08
        g.taper(u, y, z, 2.08, 1.22 - j * 0.11, 1.11 - j * 0.11, j % 2 ? 0xa64a35 : 0xbba990, 16)
        g.taper(u, y + 0.13, z, 0.13, 1.27 - j * 0.11, 1.27 - j * 0.11, iron, 16)
      }
      g.taper(u, H + 12.46, z, 0.21, 0.76, 0.76, iron, 16)
      g.box(u, H + 12.84, z, 0.21, 0.4, 0.21, gold)
    }
  } else if (!city || i % 3 === 0) {
    const peak = H + Math.min(3.85, l * 0.4)
    roof(g, a - 0.48, b + 0.48, z, l * 0.5 + 0.47, H + 0.1, peak, retro ? 0x7d2c20 : 0x38363c)
    for (const u of [a, b])
      g.face(wall, [
        [u, H, d],
        [u, H, e],
        [u, peak, z],
      ])
  } else {
    // Uneven parapet, exposed rafters, collapsed roof section and chimney pots.
    for (let j = 0; j < Math.ceil(w * 2); j++) {
      const k = noise(i * 42 + j),
        u = a + j * 0.5 + 0.25,
        level = 0.22 + Math.min(1, Math.abs(j - w * 0.67) * 0.32) * (0.76 + k * 0.9)
      g.box(u, H + level * 0.5, e - 0.22, 0.51, level, 0.4, wall)
      if (k > 0.48) g.beam([u, H + 0.1, e - 0.3], [u + 0.18, H + level + 0.61, e - 0.63], 0.06, iron)
    }
    for (let j = 0; j < 4; j++)
      g.beam(
        [a + 0.6, H + 0.21, d + 0.7 + j],
        [b - 0.6, H + 0.44 + noise(i + j) * 1.6, d + 0.48 + j],
        0.21,
        0x553832,
      )
    if (i % 2) {
      g.taper(x, H + 0.13, z, 2.85, 1.48, 1.36, 0x644539, 14)
      for (const v of [0.35, 1.73, 2.73]) g.taper(x, H + v, z, 0.13, 1.52, 1.52, iron, 14)
      g.taper(x, H + 2.98, z, 1.14, 1.61, 0.12, 0x383238, 14)
    }
  }
  if (!works) {
    g.box(a + 1.23, H + 1.18, d + 1.38, 0.96, 2.35, 1.04, wall)
    for (const u of [a + 1.02, a + 1.51]) g.taper(u, H + 2.32, d + 1.38, 0.85, 0.23, 0.18, 0x6a483d, 8)
  }
  const title = retro
    ? style === 'gas'
      ? 'GAS'
      : 'DINER'
    : style === 'depot'
      ? 'DEPOT'
      : city
        ? ['KONTOR', 'OST', 'KINO', 'HOTEL', '', 'MARKT', 'HAFEN', ''][i - 2]
        : works
          ? 'WERK'
          : ''
  if (title) {
    const side = city ? 3 : 0
    const face = faces[side],
      size = Math.min(0.94, ((side ? l : w) - 0.9) / (title.length * 1.17 + 0.84))
    const y = H / floors + (retro ? 1.12 : 0.52),
      U = (title.length * 1.17 + 0.76) * size
    face.box(0, y, 0.27, U, 1.55 * size, 0.65, iron)
    for (const s of [-1, 1])
      face.box(0, y + s * 0.75 * size, 0.61, U + 0.14, 0.074, 0.11, retro ? blue : brass)
    const letters = new Bay(g, (u, v, k) => face.at(-k, v, 0.68 - u))
    sign(letters, title, 0, y, 0, size, retro || i % 2 ? blue : gold)
    const [u, v, t] = face.at(0, y, 0.8)
    h.add(u, v, t, retro || i % 2 ? 'cyan' : false)
  }
  for (const u of [a + 0.72, b - 0.72]) light(g, h, u, 3.38, e + 0.25)
  if (city || works) wire(g, [a + 0.51, 6.51, e + 0.19], [b - 0.44, 7.36, e + 0.22], 1.22, 0.046)
}
