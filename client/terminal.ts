import { BLOCKS, HALL, WALKWAY, groundAt, type Obstacle } from '../shared/level'
import type { Scenery } from './world'
import { lamp, ticketOffice } from './cartoon'
import { rim } from './terminalSurface'

type P = [number, number, number]
const ink = 0x10182d,
  blue = 0x1b2b44,
  steel = 0x365568,
  green = 0x285e65,
  rust = 0xad4733
const cream = 0xecc696,
  yellow = 0xffaa47,
  gold = 0xc28247,
  mint = 0x6dfdee

// Build along the long axis of each server obstacle. The local outward
// direction is reversible, so both faces get mullions, seams and reveals.
function frame(g: Scenery, b: Obstacle) {
  const horizontal = b.hx > b.hz
  const half = Math.max(b.hx, b.hz),
    depth = Math.min(b.hx, b.hz)
  function p(u: number, y: number, v: number): P {
    return horizontal ? [b.x + u, y, b.z + v] : [b.x + v, y, b.z + u]
  }
  function panel(u: number, y: number, v: number, w: number, h: number, d: number, color: number) {
    g.box(...p(u, y, v), horizontal ? w : d, h, horizontal ? d : w, color)
  }
  return { p, panel, half, depth }
}

function hallWall(g: Scenery, b: Obstacle) {
  const { p, panel, half, depth } = frame(g, b)
  const h = b.height,
    len = half * 2
  const rear = b.z > HALL.rear - 1,
    front = b.z < HALL.front + 1
  const inner = rear ? -1 : front ? 1 : -Math.sign(b.x)
  const seed = Math.floor(Math.abs(b.x * 173 + 31 * b.z))
  panel(0, 0.63, 0, len, 1.26, depth * 2, blue)
  panel(0, 1.26, 0, len, 0.11, depth * 2 + 0.05, gold)
  panel(0, 1.44, 0, len, 0.24, depth * 2 + 0.02, steel)
  panel(0, h - 0.3, 0, len, 0.62, depth * 2, green)
  panel(0, h - 0.29, 0, len + 0.02, 0.08, depth * 2 + 0.06, cream)
  const count = Math.max(1, Math.round(len / 0.76))
  const width = (len - 0.1) / count
  const y = 1.5,
    top = h - 0.6,
    cap = y + (top - y) * 0.68
  for (let i = 0; i < count; i++) {
    const u = -half + 0.05 + (i + 0.5) * width
    const broken = rear ? ![1, 2, 7, 10, 12].includes(i) : (i + seed) % 4 === 1 || (!front && i === 2)
    const tint = broken ? 0x25445b : i % 5 === 1 ? 0xef8d4a : 0xffc971
    panel(u, (top + y) / 2, 0, width - 0.05, top - y, 0.12, ink)
    for (const s of [-1, 1]) {
      const glass = (a: number, height: number, d = 0.073) => p(u + a * width, height, s * d)
      const pane = (bottom: number, high: number, color: number) => {
        g.face(color, [glass(-0.43, bottom), glass(0.43, bottom), glass(0.43, high), glass(-0.43, high)])
      }
      const dim = s === inner && !rear && i % 3 !== 0
      pane(y + 0.08, cap, broken ? 0x171d36 : dim ? 0x563444 : 0x9e4935)
      pane(cap, top - 0.11, dim ? 0x744452 : tint)
      if (!broken) {
        g.face(dim ? 0x875151 : 0xffad59, [
          glass(-0.43, y + 0.43, 0.089),
          glass(0.43, y + 0.7, 0.089),
          glass(0.43, cap, 0.089),
          glass(-0.43, cap, 0.089),
        ])
        g.face(dim ? 0xec9e58 : 0xffda8b, [
          glass(-0.43, cap - 0.33, 0.11),
          glass(0.43, cap - 0.57, 0.11),
          glass(0.43, cap, 0.11),
          glass(-0.43, cap, 0.11),
        ])
      } else {
        const shard = (a: number, v: number) => p(u + a * width, v, s * 0.094)
        const jagged = 0.46 * Math.sin(i * 31.42 + seed * 0.5 + i)
        g.face(0x5b859c, [shard(-0.43, cap), shard(0.19, cap), shard(-0.23 + jagged * 0.34, cap - 0.78 + jagged)])
        g.face(0x92b0b7, [shard(0.42, cap), shard(0.22, cap), shard(0.31, cap - 0.35 - jagged * 0.57)])
        g.face(0x527484, [shard(-0.43, y + 0.08), shard(0.07, y + 0.08), shard(-0.43, y + 0.56 + jagged)])
        g.face(0x233d55, [shard(0.43, y + 0.08), shard(0.08, y + 0.08), shard(0.43, y + 1.12 - jagged)])
        if ((i + seed) % 2) g.beam(glass(-0.4, y + 0.88, 0.18), glass(0.44, cap - 0.29, 0.18), 0.108, steel)
      }
    }
    panel(u - width / 2, (y + top) / 2, 0, 0.082, top - y, 0.44, ink)
    panel(u - width / 2 + 0.033, (y + top) / 2, 0, 0.035, top - y, 0.46, steel)
  }
  panel(0, cap, 0, len, 0.086, 0.39, blue)
  panel(0, 1.51, 0, len, 0.09, depth * 2 + 0.14, steel)
  for (const s of [-1, 1]) {
    panel(s * (half - 0.086), h / 2, 0, 0.19, h, 0.56, blue)
    panel(s * (half - 0.035), h / 2, 0, 0.059, h, 0.59, ticketOffice.accent)
    for (const level of [0.19, 1.35, h - 0.64]) panel(s * (half - 0.09), level, 0, 0.24, 0.14, 0.62, gold)
  }
  // Splayed torn panels above the waterline, with a folded edge.
  const teeth = Math.ceil((len - 0.25) / 0.45)
  for (let i = 0; i < teeth; i++) {
    const u = -half + 0.11 + ((len - 0.22) * i) / teeth,
      v = u + (len - 0.22) / teeth
    const rise = 0.28 + 0.38 * (1 + Math.sin(i * 1.1 + seed)) + 0.74 * ((i * 17) % 3 === 0 ? 1 : 0)
    const a = p(u, 1.53, inner * 0.201),
      c = p(v, 1.53, inner * 0.201)
    const j = p(v, 1.54 + rise * 0.83, inner * 0.34),
      k = p(u, 1.51 + rise, inner * 0.34)
    g.face(i % 3 === 0 ? ticketOffice.accent : blue, [a, c, j, k])
    g.face(steel, [k, j, p(u + 0.05, 1.55 + rise, inner * 0.31)])
    g.beam(a, k, 0.049, ink)
  }
  if (len < 1.6) return
  // Cables hang on surviving columns and broken frames. Keep all lower
  // attachments within the camera padding along each collision face.
  const cable = (left: number, right: number, start: number, finish: number, sag: number, d: number) => {
    const point = (t: number) =>
      p(left + (right - left) * t, start + (finish - start) * t - sag * 4 * t * (1 - t), inner * d)
    for (let i = 0; i < 12; i++) g.beam(point(i / 12), point((i + 1) / 12), 0.046, 0x0b1021)
  }
  cable(0.1 - half, half - 0.1, h - 0.23, h - 0.63, 0.44 + 0.16 * len, 0.385)
  cable(0.1 - half, half * 0.44, h - 0.51, h - 0.75, 0.7 + 0.1 * len, 0.412)
  if (rear) {
    cable(-half + 0.5, 1.26, h - 0.39, 3.8, 1.76, 0.46)
    for (const u of [-4.3, 0.82, 3.38]) {
      panel(u, h / 2, -0.33, 0.19, h, 0.14, ink)
      panel(u, h / 2, -0.421, 0.075, h, 0.071, green)
      for (const s of [-1, 1]) g.beam(p(u, 3.28, -0.38), p(u + s * 0.84, 4.98, -0.38), 0.106, blue)
    }
    // A fallen cross member, hanging by a single cable.
    g.beam(p(-2.39, 4.95, -0.46), p(-0.36, 1.22, -0.46), 0.16, ink)
    g.beam(p(-2.39, 4.95, -0.51), p(-0.36, 1.22, -0.51), 0.052, rust)
    g.beam(p(-1.43, 3.21, -0.51), p(-1.51, 5.22, -0.51), 0.056, ink)
  }
}

// Surviving barrel-vault ribs are high enough to leave the camera arm clear.
// Most of the roof is open, with torn tongues of sheet metal on the west end.
export function vault(g: Scenery) {
  const h = HALL,
    mid = (h.west + h.east) / 2,
    span = (h.east - h.west) / 2 - 0.23
  const arch = (a: number, z: number, r = 0): P => [mid + Math.cos(a) * (span + r), 6.95 + Math.sin(a) * (2.91 + r), z]
  const steps = 16
  const sections = [h.front + 0.28, h.front + 2.35, h.rear - 1.95, h.rear - 0.31]
  for (const [index, z] of sections.entries()) {
    for (const side of [-1, 1]) {
      const x = mid + span * side
      g.box(x, 6.18, z, 0.29, 1.49, 0.33, blue)
      g.box(x, 6.87, z, 0.46, 0.21, 0.46, gold)
    }
    if (index === 0 || index === sections.length - 1) {
      g.box(mid, 6.98, z, span * 2, 0.31, 0.23, ink)
      g.box(mid, 6.87, z, span * 2, 0.057, 0.26, yellow)
    }
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI,
        b = ((i + 1) / steps) * Math.PI
      if (index === 1 && i > 2 && i < 11) continue
      g.beam(arch(a, z), arch(b, z), 0.31, ink)
      g.beam(arch(a, z, 0.27), arch(b, z, 0.27), 0.15, ticketOffice.accent)
      g.beam(arch(a, z), arch(b, z, 0.27), 0.071, gold)
      if (index === 0 || index === 3) {
        if (i % 2 === 0) g.beam(arch(a, z), [arch(a, z)[0], 7, z], 0.085, steel)
        if ((i + index) % 5 === 0) continue
        const base = (angle: number): P => [arch(angle, z)[0], 7.04, z]
        const pane = (angle: number) => arch(angle, z, -0.11)
        g.face(i % 3 === 0 ? 0x385c72 : 0x26415d, [base(a), base(b), pane(b), pane(a)])
      }
      if (index === 0 || index === 3) continue
      const start = index === 1 ? sections[0] : sections[3]
      const torn = start + (z - start) * (i % 3 === 0 ? 0.73 : 0.97)
      if (i < 2 || i > 10) {
        const edge = index === 1 ? -0.12 : 0.12
        g.face(i % 2 ? steel : green, [
          arch(a, start, 0.22),
          arch(b, start, 0.22),
          arch(b, torn, 0.22),
          arch(a, torn + edge, 0.22),
        ])
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = mid + span * side
    for (const [index, z] of sections.entries()) {
      if (index === sections.length - 1) continue
      const next = sections[index + 1]
      const point = (u: number): P => [x, 7.41 - 0.42 * 4 * u * (1 - u), z + (next - z) * u]
      for (let j = 0; j < 8; j++) g.beam(point(j / 8), point((j + 1) / 8), 0.05, ink)
    }
  }
  for (const a of [0, 0.28, 2.1, 2.86, Math.PI])
    g.beam(arch(a, sections[0], 0.22), arch(a, sections[3], 0.22), 0.16, steel)
  // Two convex, illuminated station clocks, readable from the plaza and rear.
  for (const side of [-1, 1]) {
    const point = (a: number, r: number, d = 0.0): P => [
      mid + Math.sin(a) * r,
      8.35 + Math.cos(a) * r,
      (side < 0 ? sections[0] : sections[3]) + side * (0.24 + d),
    ]
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        b = ((i + 1) * Math.PI) / 16
      g.face(0xffd186, [point(0, 0), point(a, 0.79), point(b, 0.79)])
      g.face(gold, [point(a, 0.79), point(b, 0.79), point(b, 0.93), point(a, 0.93)])
      if (i % 2 === 0) g.beam(point(a, 0.65, 0.025), point(a, 0.78, 0.025), 0.067, ink)
    }
    g.beam(point(0, 0, 0.047), point(5.42, 0.51, 0.047), 0.093, ink)
    g.beam(point(0, 0, 0.047), point(1.41, 0.63, 0.047), 0.077, ink)
  }
}

function cargo(g: Scenery, b: Obstacle) {
  const { p, panel, half, depth } = frame(g, b)
  const h = b.height
  const tint = b.z < 0 ? 0x286070 : rust
  panel(0, h / 2, 0, 2 * half - 0.032, h - 0.06, 2 * depth, tint)
  for (const z of [-depth, depth]) {
    for (let u = -half + 0.21; u < half - 0.16; u += 0.31)
      panel(u, h / 2, z, 0.088, h - 0.22, 0.085, b.z < 0 ? 0x488ba2 : 0xde7142)
    for (const u of [-half + 0.081, half - 0.081]) {
      panel(u, h / 2, z, 0.16, h, 0.137, ink)
      panel(u, h - 0.4, z, 0.15, 0.17, 0.145, yellow)
    }
    panel(0, h * 0.25, z, 2 * half - 0.32, 0.093, 0.132, cream)
  }
  for (const y of [0.087, h - 0.083]) panel(0, y, 0, 2 * half + 0.017, 0.168, depth * 2 + 0.04, blue)
  for (const s of [-1, 1]) {
    for (const v of [-depth + 0.11, -depth * 0.34, depth * 0.34, depth - 0.11]) {
      panel(half * s, h / 2, v, 0.093, h - 0.27, 0.046, ink)
      panel(half * s, h * 0.46, v, 0.111, 0.14, 0.091, cream)
    }
    for (const level of [0.24, h - 0.21]) panel(half * s, level, 0, 0.088, 0.054, 2 * depth - 0.11, steel)
    panel(half * s, h - 0.53, 0.11, 0.08, 0.28, 0.42, cream)
    if (b.z < 0) continue
    for (const angle of [-1, 1])
      g.beam(p(half * s, h * 0.18, angle * depth * 0.83), p(half * s, h * 0.82, -angle * depth * 0.83), 0.097, gold)
  }
}

// Ruined entry pylons, sheared off at different levels. The widest foot
// fills the obstacle and its external corners carry the bent roof members.
function ruin(g: Scenery, b: Obstacle) {
  const { p, panel, half, depth } = frame(g, b)
  const h = b.height
  panel(0, 0.51, 0, 2 * half, 1.02, 2 * depth, blue)
  panel(0, 1.05, 0, 2 * half, 0.14, 2 * depth + 0.03, ticketOffice.color)
  const profile = [1, 0.94, 0.87, 0.99, 0.69, 0.76, 0.58, 0.52, 0.71, 0.64, 0.59, 0.78, 0.76]
  const at = (i: number, v: number) => p(-half + (i * half) / 6, h * profile[i], v)
  for (let i = 0; i < 12; i++) {
    const u = -half + (i * half) / 6,
      v = u + half / 6
    g.face(steel, [at(i, -depth), at(i + 1, -depth), at(i + 1, depth), at(i, depth)])
    if (i % 3 === 1) g.beam(at(i, 0), p(u + 0.06, h, -depth * 0.37), 0.064, ink)
    for (const s of [-1, 1]) {
      const a = at(i, depth * s),
        c = at(i + 1, depth * s)
      g.face(i % 2 ? 0x465269 : 0x3e5164, [p(u, 1, depth * s), p(v, 1, depth * s), c, a])
      g.face(i % 2 ? 0x52667a : ticketOffice.accent, [
        p(u, 1, s * (depth + 0.009)),
        p(v, 1, s * (depth + 0.009)),
        p(v, c[1] - 0.23, s * (depth + 0.009)),
        p(u, a[1] - 0.37, s * (depth + 0.009)),
      ])
    }
  }
  for (const s of [-1, 1]) {
    panel(-half + 0.16, h * 0.5, s * (depth - 0.12), 0.3, h, 0.24, blue)
    panel(-half + 0.16, h * 0.5, s * depth, 0.095, h, 0.056, cream)
    g.beam(p(-half + 0.28, h - 0.33, s * depth), p(half - 0.16, 0.87, s * depth), 0.19, ink)
    const x = s * half,
      k = s > 0 ? 12 : 0
    g.face(blue, [p(x, 1, -depth), p(x, 1, depth), at(k, depth), at(k, -depth)])
    for (const v of [-0.61, -0.36, -0.11, 0.14, 0.39, 0.64]) panel(x, 1.63, v, 0.027, 0.88, 0.083, steel)
    panel(x, 1.74, 0, 0.084, 0.12, 1.29, yellow)
    g.beam(p(x, 1, -0.66), p(x, 0.39, 0.72), 0.156, rust)
  }
}

function wreckage(g: Scenery, b: Obstacle) {
  // A crushed pod protrudes from the hull. Its waterline meets the western
  // edge where the double hull has peeled back, exposing a stalled turbine.
  const { p, panel, half, depth } = frame(g, b)
  panel(0, 0.35, 0, half * 2, 0.7, depth * 2, ink)
  const contour = [0.79, 0.85, 0.58, 0.67, 0.43, 0.38, 0.45, 0.6, 0.87, 0.91, 0.72]
  function plate(i: number): P {
    return p(-half + (i * half) / 5, b.height * contour[i], depth * (0.41 + 0.36 * Math.sin(i * 2)))
  }
  for (let i = 0; i < 10; i++) {
    const u = -half + (i * half) / 5,
      v = u + half / 5
    const a = plate(i),
      c = plate(i + 1)
    g.face(i % 2 ? 0x283650 : 0x1e4557, [p(u, 0.46, depth), p(v, 0.46, depth), c, a])
    g.face(blue, [a, c, p(v, 0.79, -depth), p(u, 0.79, -depth)])
    g.beam(a, c, 0.15, i % 3 ? rust : gold)
    g.beam(p(u, 0.57, depth), a, 0.11, ink)
    if (i === 2 || i === 8) g.beam(a, p(v, 2.8, -depth * 3), 0.19, gold)
  }
  for (const [i, s] of [
    [0, -half],
    [10, half],
  ])
    g.face(0x2d233b, [p(s, 0.66, depth), plate(i), p(s, 0.65, -depth)])
  const wheel = (a: number, r: number, d = 0) => p(1.48 + Math.cos(a) * r, 1.54 + Math.sin(a) * r, depth - 0.08 + d)
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14,
      c = ((i + 1) * Math.PI) / 14
    g.face(ink, [wheel(a, 0), wheel(a, 1.1), wheel(c, 1.1)])
    g.face(i % 4 === 0 ? cream : rust, [wheel(a, 1.1), wheel(a, 1.28), wheel(c, 1.28), wheel(c, 1.1)])
    g.face(steel, [wheel(a, 1.28), wheel(c, 1.28), wheel(c, 1.28, -0.87), wheel(a, 1.28, -0.87)])
    if (i % 4 === 0)
      g.face(0x547b81, [
        wheel(a, 0.22, 0.07),
        wheel(a + 0.37, 1, 0.05),
        wheel(a + 0.65, 0.96, 0.04),
        wheel(a + 0.57, 0.22, 0.07),
      ])
    g.face(gold, [wheel(0, 0, 0.14), wheel(a, 0.25, 0.13), wheel(c, 0.25, 0.13)])
  }
  for (let j = 0; j < 3; j++) {
    const u = -half + 0.25 + j * 0.89
    g.beam(p(u, 0.54, depth), p(u + 0.61, 2.8, -depth * 0.45), 0.23, rust)
    g.beam(p(u + 0.61, 2.8, -depth * 0.45), p(u + 0.68, 2.42, -depth), 0.2, cream)
  }
  g.beam(p(-half, 1.37, depth), p(-0.36, 0.21, depth), 0.22, steel)
  g.beam(p(-half, 0.14, depth), p(-0.69, 0.99, depth), 0.18, cream)
}

function catwalk(g: Scenery) {
  const w = WALKWAY,
    start = w.left - w.ramp,
    end = w.right + w.ramp
  for (const z of [w.near, w.far]) {
    const y = (x: number) => groundAt(x, z)
    for (const [a, b] of [
      [start, w.left],
      [w.left, w.right],
      [w.right, end],
    ]) {
      const offset = z === w.near ? -0.032 : 0.032
      g.face(ink, [
        [a, 0, z],
        [b, 0, z],
        [b, y(b), z],
        [a, y(a), z],
      ])
      g.beam([a, y(a) - 0.11, z], [b, y(b) - 0.11, z], 0.21, green)
      g.beam([a, y(a) - 0.018, z + offset], [b, y(b) - 0.018, z + offset], 0.052, gold)
      const n = Math.ceil((b - a) / 1.44)
      for (let i = 0; i < n; i++) {
        const u = a + ((b - a) * i) / n,
          v = a + ((b - a) * (i + 1)) / n
        g.beam([u, 0.03, z + offset], [v, y(v) - 0.1, z + offset], 0.144, steel)
        g.beam([v, 0.03, z + offset], [u, y(u) - 0.1, z + offset], 0.117, blue)
        if (i % 2 === 0)
          g.beam([u, y(u) - 0.1, z + offset * 3.5], [u + 0.59, y(u + 0.59) - 0.1, z + offset * 3.5], 0.087, mint)
      }
    }
  }
}

function perimeter(g: Scenery) {
  for (const edge of rim) {
    const { at, start, end, horizontal, outward } = edge
    const point = (u: number, y: number, d = 0): P => (horizontal ? [u, y, at + d * outward] : [at + d * outward, y, u])
    const strip = (y: number, h: number, d: number, color: number) => {
      const len = end - start
      g.box(...point((start + end) / 2, y, d / 2), horizontal ? len : d, h, horizontal ? d : len, color)
    }
    strip(-0.72, 1.39, 0.12, blue)
    strip(-0.16, 0.135, 0.17, gold)
    strip(-0.38, 0.165, 0.19, green)
    const n = Math.ceil((end - start) / 3.3)
    const span = (end - start) / n
    for (let i = 0; i < n; i++) {
      const u = start + span * i
      g.taper(...point(u, -1.23, 0.062), 2.02, 0.089, 0.073, lamp.color, 7)
      g.taper(...point(u, 0.62, 0.062), 0.14, 0.095, 0.095, lamp.accent, 7)
      if (i % 2 === 0) {
        g.taper(...point(u, 0.76, 0.062), 0.074, 0.089, 0.089, yellow, 7)
        g.taper(...point(u, -1.2, 0.062), 1.07, 0.26, 0.23, ink, 8)
      }
      for (let j = 0; j < 4; j++) {
        const p = (s: number) => point(u + s * span, 0.69 - 0.21 * Math.sin(Math.PI * s), 0.062)
        g.beam(p(j / 4), p((j + 1) / 4), 0.042, ticketOffice.color)
      }
    }
  }
}

export function terminal(g: Scenery) {
  for (const b of BLOCKS) {
    if (b.kind === 'hall') hallWall(g, b)
    if (b.kind === 'freight') cargo(g, b)
    if (b.kind === 'ruin') ruin(g, b)
    if (b.kind === 'wreck') wreckage(g, b)
  }
  catwalk(g)
  perimeter(g)
}
