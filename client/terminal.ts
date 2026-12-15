import { BLOCKS, HALL, WALKWAY, groundAt, type Obstacle } from '../shared/level'
import type { Scenery } from './scenery'
import { lamp, ticketOffice } from './cartoon'
import { rim, rubble } from './terminalSurface'
import { isViolet } from './art'

type P = [number, number, number]
// Centre of each surviving caged lamp, shared with the lighting pass.
export const lamps: [number, number, number][] = [
  [-5.85, 3.3, HALL.front - 0.23],
  [0.92, 3.1, HALL.front - 0.23],
  [5.53, 3.3, HALL.front - 0.23],
  [-5.08, 3.24, HALL.rear - 0.88],
  [2.76, 3.24, HALL.rear - 0.88],
]

const ink = isViolet ? 0x221f2c : 0x252327,
  iron = isViolet ? 0x454451 : 0x484742,
  steel = isViolet ? 0x68626e : 0x706b62,
  enamel = isViolet ? 0x494656 : 0x5b574c,
  rust = isViolet ? 0x794738 : 0x914932,
  cream = 0xc6b28f,
  ochre = 0xc48e51,
  gold = 0x9d6943,
  timber = isViolet ? 0x644d44 : 0x705342,
  wood = isViolet ? 0x866952 : 0x986944,
  glassPale = isViolet ? 0x8c8499 : 0x969184,
  glassGrey = isViolet ? 0x575361 : 0x575857,
  glassDark = isViolet ? 0x35323e : 0x373738,
  voidColor = isViolet ? 0x14121b : 0x171719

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

// Small hardware is drawn as flush facets. It shares the main scenery batch.
function rivet(g: Scenery, point: (u: number, v: number) => P, r = 0.038) {
  g.face(ink, [point(-r, 0), point(-r * 0.53, -r), point(r * 0.53, -r), point(r, 0)])
  g.face(cream, [point(-r, 0), point(r, 0), point(r * 0.53, r), point(-r * 0.53, r)])
}

// Mortar, exposed brick and a rust drip mark the flood line above the apron.
function spalling(g: Scenery, b: Obstacle) {
  const { p, half, depth } = frame(g, b)
  for (const s of [-1, 1]) {
    const a = half * 0.62 * Math.sin(3.21 * b.x + b.z)
    const point = (u: number, y: number, d = 0.012) => p(u, y, s * (depth + d))
    const end = Math.min(0.57, half * 0.29)
    const drop = 0.13 * Math.sin(b.z + s * 2.7 + b.x)
    const x0 = a - end,
      x1 = a + end
    g.face(ink, [
      point(x0, 0.28),
      point(x0 - 0.037, 0.53),
      point(a, 0.88 + drop),
      point(x1, 0.91 - drop),
      point(x1, 0.36),
    ])
    const scar = (u: number, v: number) => point(u, v, 0.032)
    g.face(ink, [scar(a, 0.73), scar(a + 0.049, 0.84), scar(a - 0.161, 1.04)])
    g.face(ink, [scar(a - 0.161, 1.04), scar(a - 0.101, 1.02), scar(a + 0.011, 1.22)])
    for (let i = 0; i < 4; i++) {
      const left = Math.max(x0 + (i % 2 ? 0.02 : 0.06), x0 + 0.044 * i + drop * i * 0.24)
      const right = x1 - 0.091 * Math.sin(i * 0.81)
      const y = 0.32 + i * 0.127
      if (right - left < 0.08) continue
      const t = left + (right - left) * (i % 2 ? 0.63 : 0.36)
      for (const [u, v] of [
        [left, t - 0.016],
        [t + 0.014, right],
      ]) {
        g.face(i % 2 ? 0x805242 : 0x674537, [
          point(u, y, 0.024),
          point(v, y, 0.024),
          point(v, y + 0.098, 0.024),
          point(u, y + 0.099, 0.024),
        ])
      }
    }
    for (let j = 0; j < 4; j++) {
      const t = half * 0.73 * Math.cos(4 * j + b.z)
      const y = 1.21 - 0.56 * Math.abs(Math.sin(j + b.x))
      g.face(j % 2 ? rust : 0x705044, [
        point(t - 0.084, 1.22, 0.043),
        point(t + 0.045, 1.21, 0.043),
        point(t + 0.018, y, 0.043),
      ])
    }
    for (const t of [half - 0.095, -half + 0.095]) {
      const face = (u: number, v: number) => p(t + u, 0.23 + v, s * 0.325)
      rivet(g, face, 0.046)
      rivet(g, (u, v) => face(u, v + 1.12), 0.046)
    }
  }
}

function sconces(g: Scenery) {
  for (const [x, y, z] of lamps) {
    // Folded reflector, rusted backplate and a warm, caged bulb.
    g.box(x, y, z + 0.092, 0.32, 0.6, 0.095, ink)
    g.box(x, y + 0.284, z + 0.014, 0.56, 0.056, 0.152, rust)
    g.box(x, y - 0.251, z + 0.014, 0.39, 0.066, 0.136, iron)
    g.box(x, y, z, 0.281, 0.37, 0.09, 0xffac54)
    g.face(0xffd685, [
      [x - 0.073, y - 0.141, z - 0.052],
      [x + 0.069, y - 0.141, z - 0.052],
      [x + 0.069, y + 0.14, z - 0.052],
      [x - 0.073, y + 0.14, z - 0.052],
    ])
    for (const s of [-1, 1]) {
      g.box(x + 0.124 * s, y, z - 0.063, 0.026, 0.51, 0.035, ink)
      g.box(x, y + 0.088 * s, z - 0.062, 0.344, 0.024, 0.038, ink)
    }
  }
}

// Rubble never contributes to the collision shell; even the largest pieces
// are below ankle height. Stained glass fragments lie flat on the floor.
function fragments(g: Scenery) {
  for (const { x, z, radius: r, angle, stone } of rubble) {
    const y = 0.007
    const tip: P = [x + r * 0.17, y + r * (stone ? 0.43 : 0.077), z - r * 0.16]
    const edge = (a: number): P => [x + Math.sin(angle + a) * r, y, z + Math.cos(angle + a) * r * 0.71]
    const a = edge(0),
      b = edge(1.34),
      c = edge(3.52),
      d = edge(5.04)
    g.face(stone ? 0x9a8b7c : glassPale, [a, b, tip])
    g.face(stone ? 0x574e48 : glassDark, [b, c, tip])
    g.face(stone ? 0x726760 : glassGrey, [c, d, tip])
    g.face(stone ? 0x3e3735 : glassDark, [d, a, tip])
  }
}

function hallWall(g: Scenery, b: Obstacle) {
  const { p, panel, half, depth } = frame(g, b)
  const h = b.height,
    len = half * 2
  const rear = b.z > HALL.rear - 1,
    front = b.z < HALL.front + 1
  const inner = rear ? -1 : front ? 1 : -Math.sign(b.x)
  const seed = Math.floor(Math.abs(b.x * 173 + 31 * b.z))
  panel(0, 0.63, 0, len, 1.26, depth * 2, steel)
  panel(0, 0.15, 0, len, 0.29, depth * 2 + 0.018, iron)
  spalling(g, b)
  panel(0, 1.26, 0, len, 0.11, depth * 2 + 0.05, gold)
  panel(0, 1.44, 0, len, 0.24, depth * 2 + 0.02, steel)
  panel(0, h - 0.3, 0, len, 0.62, depth * 2, enamel)
  panel(0, h - 0.29, 0, len + 0.02, 0.08, depth * 2 + 0.06, cream)
  const count = Math.max(1, Math.round(len / 0.76))
  const width = (len - 0.1) / count
  const y = 1.5,
    top = h - 0.6,
    cap = y + (top - y) * 0.68
  for (let i = 0; i < count; i++) {
    const u = -half + 0.05 + (i + 0.5) * width
    const lit = rear ? i === 1 || i === 10 : front ? i === Math.floor(count * 0.5) : false
    const broken = !lit && ((i + seed) % 4 !== 2 || rear)
    const tint = broken ? glassDark : glassGrey
    panel(u, (top + y) / 2, 0, width - 0.05, top - y, 0.12, ink)
    for (const s of [-1, 1]) {
      const glass = (a: number, height: number, d = 0.073) => p(u + a * width, height, s * d)
      const pane = (bottom: number, high: number, color: number) => {
        g.face(color, [glass(-0.43, bottom), glass(0.43, bottom), glass(0.43, high), glass(-0.43, high)])
      }
      pane(y + 0.08, cap, lit ? 0x865037 : broken ? voidColor : tint)
      pane(cap, top - 0.11, lit ? 0xb77741 : tint)
      const shard = (a: number, v: number) => glass(a, v, 0.094)
      const cut = (a: number, v: number) => glass(a, v, 0.115)
      if (!broken) {
        g.face(lit ? 0xed994e : glassGrey, [
          shard(-0.43, y + 0.43),
          shard(0.43, y + 0.7),
          shard(0.43, cap),
          shard(-0.43, cap),
        ])
        g.face(lit ? 0xffc47a : glassPale, [
          cut(-0.43, cap - 0.33),
          cut(0.43, cap - 0.57),
          cut(0.43, cap),
          cut(-0.43, cap),
        ])
        if (lit) {
          // A few strips of light through the last unbroken panes.
          g.face(0xffaf55, [
            cut(-0.43, cap - 0.58),
            cut(0.43, cap - 0.82),
            cut(0.43, cap - 0.62),
            cut(-0.43, cap - 0.38),
          ])
          g.beam(glass(-0.44, cap - 0.62, 0.126), glass(0.44, cap - 0.62, 0.126), 0.047, ink)
        }
      } else {
        const d = Math.sin(i * 28.3 + seed * 0.5)
        const v = cap - 0.72 + 0.43 * d
        g.face(glassGrey, [shard(-0.43, cap), shard(0.19, cap), shard(-0.28 + d * 0.12, v)])
        g.face(glassPale, [cut(-0.28 + d * 0.12, v), cut(0.19, cap), cut(0.13, cap)])
        g.face(glassPale, [shard(0.42, cap), shard(0.22, cap), shard(0.31, cap - 0.55 - d * 0.22)])
        g.face(glassGrey, [shard(-0.43, y + 0.08), shard(0.07, y + 0.08), shard(-0.43, y + 0.56 + d * 0.42)])
        g.face(glassDark, [shard(0.43, y + 0.08), shard(0.08, y + 0.08), shard(0.43, y + 1.12 - d * 0.51)])
        // Boards and salt-stained edges over selected breaches.
        if ((i + seed) % 3 === 1) {
          const a = glass(-0.51, y + 0.68, 0.21),
            b = glass(0.51, cap - 0.31, 0.21)
          g.beam(a, b, 0.19, wood)
          g.beam(glass(-0.5, y + 0.75, 0.26), glass(0.5, cap - 0.26, 0.26), 0.022, cream)
        }
      }
      if ((i + seed) % 2) {
        g.face(glassPale, [
          glass(-0.39, top - 0.21, 0.086),
          glass(0.38, top - 0.42, 0.086),
          glass(0.38, top - 0.5, 0.086),
        ])
        g.face(ink, [glass(-0.16, top - 0.12, 0.105), glass(-0.06, top - 0.11, 0.105), glass(0.084, top - 0.67, 0.105)])
      }
    }
    panel(u - width / 2, (y + top) / 2, 0, 0.082, top - y, 0.44, ink)
    panel(u - width / 2 + 0.033, (y + top) / 2, 0, 0.035, top - y, 0.46, steel)
  }
  panel(0, cap, 0, len, 0.086, 0.39, iron)
  panel(0, 1.51, 0, len, 0.09, depth * 2 + 0.14, steel)
  for (const s of [-1, 1]) {
    panel(s * (half - 0.086), h / 2, 0, 0.19, h, 0.56, iron)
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
    g.face(i % 3 === 0 ? ticketOffice.accent : iron, [a, c, j, k])
    g.face(steel, [k, j, p(u + 0.05, 1.55 + rise, inner * 0.31)])
    g.beam(a, k, 0.049, ink)
  }
  if (len < 1.6) return
  // Cables hang on surviving columns and broken frames. Keep all lower
  // attachments within the camera padding along each collision face.
  const cable = (left: number, right: number, start: number, finish: number, sag: number, d: number) => {
    const point = (t: number) =>
      p(left + (right - left) * t, start + (finish - start) * t - sag * 4 * t * (1 - t), inner * d)
    for (let i = 0; i < 12; i++) g.beam(point(i / 12), point((i + 1) / 12), 0.046, 0x171216)
  }
  cable(0.1 - half, half - 0.1, h - 0.23, h - 0.63, 0.44 + 0.16 * len, 0.385)
  cable(0.1 - half, half * 0.44, h - 0.51, h - 0.75, 0.7 + 0.1 * len, 0.412)
  if (rear) {
    cable(-half + 0.5, 1.26, h - 0.39, 3.8, 1.76, 0.46)
    for (const u of [-4.3, 0.82, 3.38]) {
      panel(u, h / 2, -0.33, 0.19, h, 0.14, ink)
      panel(u, h / 2, -0.421, 0.075, h, 0.071, enamel)
      for (const s of [-1, 1]) g.beam(p(u, 3.28, -0.38), p(u + s * 0.84, 4.98, -0.38), 0.106, iron)
    }
    // A fallen cross member, hanging by a single cable.
    g.beam(p(-2.39, 4.95, -0.46), p(-0.36, 1.22, -0.46), 0.16, ink)
    g.beam(p(-2.39, 4.95, -0.55), p(-0.36, 1.22, -0.55), 0.052, rust)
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
      g.box(x, 6.18, z, 0.29, 1.49, 0.33, iron)
      g.box(x, 6.87, z, 0.46, 0.21, 0.46, gold)
    }
    if (index === 0 || index === sections.length - 1) {
      g.box(mid, 6.98, z, span * 2, 0.31, 0.23, ink)
      g.box(mid, 6.87, z, span * 2, 0.057, 0.26, ochre)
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
        const base = (angle: number): P => [arch(angle, z)[0], 7.04, z]
        const pane = (angle: number) => arch(angle, z, -0.11)
        if ((i + index) % 4 === 0) {
          const tip: P = [arch(a, z)[0] - 0.08, pane(a)[1] - 0.51, z]
          g.face(glassGrey, [pane(a), pane(b), tip])
          g.beam(pane(b), tip, 0.03, cream)
        } else {
          g.face(i % 3 === 0 ? glassGrey : glassDark, [base(a), base(b), pane(b), pane(a)])
        }
      }
      if (index === 0 || index === 3) continue
      const start = index === 1 ? sections[0] : sections[3]
      const torn = start + (z - start) * (i % 3 === 0 ? 0.73 : 0.97)
      if (i < 2 || i > 10) {
        const edge = index === 1 ? -0.12 : 0.12
        g.face(i % 2 ? steel : enamel, [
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
  const tint = b.z < 0 ? enamel : rust
  panel(0, h / 2, 0, 2 * half - 0.032, h - 0.06, 2 * depth, tint)
  for (const z of [-depth, depth]) {
    for (let u = -half + 0.21; u < half - 0.16; u += 0.31)
      panel(u, h / 2, z, 0.088, h - 0.22, 0.085, b.z < 0 ? steel : 0xb45d3f)
    for (let i = 0; i < 14; i++) {
      const a = 0.58 * Math.sin(i * 9.3) + 0.27 * Math.cos(i * 5.1)
      const u = a * half,
        y = h - 0.16
      const w = 0.026 + 0.019 * Math.cos(i * 0.11)
      const point = (x: number, v: number) => p(u + x, y - v, z + Math.sign(z) * 0.013)
      g.face(i % 2 ? 0x56352b : 0x703625, [point(-w, 0), point(w, 0), point(w * 0.5, 0.34 + a * 0.29)])
    }
    for (const u of [-half + 0.081, half - 0.081]) {
      panel(u, h / 2, z, 0.16, h, 0.137, ink)
      panel(u, h - 0.4, z, 0.15, 0.17, 0.145, ochre)
    }
    panel(0, h * 0.25, z, 2 * half - 0.32, 0.093, 0.132, cream)
  }
  for (const y of [0.087, h - 0.083]) panel(0, y, 0, 2 * half + 0.017, 0.168, depth * 2 + 0.04, iron)
  for (const s of [-1, 1]) {
    for (const v of [-depth + 0.11, -depth * 0.34, depth * 0.34, depth - 0.11]) {
      panel(half * s, h / 2, v, 0.093, h - 0.27, 0.046, ink)
      panel(half * s, h * 0.46, v, 0.111, 0.14, 0.091, cream)
    }
    for (const level of [0.24, h - 0.21]) panel(half * s, level, 0, 0.088, 0.054, 2 * depth - 0.11, steel)
    panel(half * s, h - 0.53, 0.11, 0.08, 0.28, 0.42, cream)
    for (const [rise, width] of [
      [-0.058, 0.28],
      [0, 0.16],
      [0.056, 0.24],
    ]) {
      const field = (u: number, v: number) => p(half * s + 0.051 * s, h - 0.53 + rise + v, u)
      g.face(ink, [field(-0.045, 0), field(width, 0), field(width, 0.022), field(-0.045, 0.022)])
    }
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
  panel(0, 0.51, 0, 2 * half, 1.02, 2 * depth, iron)
  panel(0, 1.05, 0, 2 * half, 0.14, 2 * depth + 0.03, ticketOffice.color)
  const profile = [1, 0.94, 0.87, 0.99, 0.69, 0.76, 0.58, 0.52, 0.71, 0.64, 0.59, 0.78, 0.76]
  const at = (i: number, v: number) => p(-half + (i * half) / 6, h * profile[i], v)
  for (let i = 0; i < 12; i++) {
    const u = -half + (i * half) / 6,
      v = u + half / 6
    g.face(steel, [at(i, -depth), at(i + 1, -depth), at(i + 1, depth), at(i, depth)])
    if (i % 3 === 1) {
      const elbow = p(u + 0.06, h - 0.27, -depth * 0.23)
      g.beam(at(i, 0), elbow, 0.064, ink)
      g.beam(elbow, p(u + 0.21, h, -depth * 0.37), 0.055, rust)
    }
    // A speckled edge of exposed aggregate and one loose course of masonry.
    for (let j = 0; j < 4; j++) {
      const s = j % 2 ? 1 : -1
      const x = u + (v - u) * (0.15 + 0.18 * j)
      const y = h * profile[i] - 0.07 - 0.04 * j
      const chips = (a: number, b: number) => p(x + a, y + b, s * (depth + 0.019))
      g.face(j === 0 ? ticketOffice.color : iron, [chips(-0.03, 0.026), chips(0.034, 0), chips(0.003, -0.04)])
    }
    for (const s of [-1, 1]) {
      const a = at(i, depth * s),
        c = at(i + 1, depth * s)
      g.face(i % 2 ? 0x6a615a : 0x574f49, [p(u, 1, depth * s), p(v, 1, depth * s), c, a])
      g.face(i % 2 ? 0x746e64 : 0x80766b, [
        p(u, 1, s * (depth + 0.009)),
        p(v, 1, s * (depth + 0.009)),
        p(v, c[1] - 0.23, s * (depth + 0.009)),
        p(u, a[1] - 0.37, s * (depth + 0.009)),
      ])
    }
  }
  for (const s of [-1, 1]) {
    panel(-half + 0.16, h * 0.5, s * (depth - 0.12), 0.3, h, 0.24, iron)
    panel(-half + 0.16, h * 0.5, s * depth, 0.095, h, 0.056, cream)
    g.beam(p(-half + 0.28, h - 0.33, s * depth), p(half - 0.16, 0.87, s * depth), 0.19, ink)
    const x = s * half,
      k = s > 0 ? 12 : 0
    g.face(iron, [p(x, 1, -depth), p(x, 1, depth), at(k, depth), at(k, -depth)])
    for (const v of [-0.61, -0.36, -0.11, 0.14, 0.39, 0.64]) panel(x, 1.63, v, 0.027, 0.88, 0.083, steel)
    panel(x, 1.74, 0, 0.084, 0.12, 1.29, ochre)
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
    g.face(i % 2 ? iron : 0x514b44, [p(u, 0.46, depth), p(v, 0.46, depth), c, a])
    g.face(iron, [a, c, p(v, 0.79, -depth), p(u, 0.79, -depth)])
    g.beam(a, c, 0.15, i % 3 ? rust : gold)
    g.beam(p(u, 0.57, depth), a, 0.11, ink)
    if (i === 2 || i === 8) g.beam(a, p(v, 2.8, -depth * 3), 0.19, gold)
  }
  for (const [i, s] of [
    [0, -half],
    [10, half],
  ])
    g.face(0x382d2d, [p(s, 0.66, depth), plate(i), p(s, 0.65, -depth)])
  const wheel = (a: number, r: number, d = 0) => p(1.48 + Math.cos(a) * r, 1.54 + Math.sin(a) * r, depth - 0.08 + d)
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14,
      c = ((i + 1) * Math.PI) / 14
    g.face(ink, [wheel(a, 0), wheel(a, 1.1), wheel(c, 1.1)])
    g.face(i % 4 === 0 ? cream : rust, [wheel(a, 1.1), wheel(a, 1.28), wheel(c, 1.28), wheel(c, 1.1)])
    g.face(steel, [wheel(a, 1.28), wheel(c, 1.28), wheel(c, 1.28, -0.87), wheel(a, 1.28, -0.87)])
    if (i % 4 === 0)
      g.face(0x897563, [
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
      g.beam([a, y(a) - 0.11, z], [b, y(b) - 0.11, z], 0.21, enamel)
      g.beam([a, y(a) - 0.018, z + offset], [b, y(b) - 0.018, z + offset], 0.052, gold)
      const n = Math.ceil((b - a) / 1.44)
      for (let i = 0; i < n; i++) {
        const u = a + ((b - a) * i) / n,
          v = a + ((b - a) * (i + 1)) / n
        const mid = (u + v) * 0.5
        const y0 = y(u),
          y1 = y(v)
        const broken = i % 5 === 1 && y(mid) === w.height
        const heel: P = [u, 0.03, z + offset],
          crown: P = [v, y1 - 0.1, z + offset]
        if (broken) {
          g.beam(heel, [mid - 0.22, 0.32, z + 2 * offset], 0.163, rust)
          g.beam(crown, [mid + 0.14, 0.97, z + 3 * offset], 0.138, steel)
        } else g.beam(heel, crown, 0.144, i % 3 ? steel : rust)
        g.beam([v, 0.03, z + offset * 2], [u, y0 - 0.1, z + offset * 2], 0.131, iron)
        // Each socket has two fastening heads and weather streaks.
        if (y0 > 0.32) {
          const plate = (dx: number, dy: number, d = 4): P => [u + dx, y0 - 0.19 + dy, z + d * offset]
          g.face(i % 3 === 0 ? rust : steel, [
            plate(-0.112, -0.139),
            plate(0.116, -0.162),
            plate(0.116, 0.141),
            plate(-0.112, 0.141),
          ])
          for (const j of [-0.081, 0.081]) rivet(g, (x, y) => plate(x, y + j, 4.55), 0.04)
          g.face(0x613827, [plate(-0.069, 0.069, 4.25), plate(-0.021, 0.067, 4.25), plate(-0.052, -0.14, 4.25)])
        }
        // Split plank ends and torn paint at the edge of the tread.
        for (let j = 0; j < 3; j++) {
          const a = u + ((v - u) * j) / 3,
            b = u + ((v - u) * (j + 1)) / 3 - 0.023
          const point = (x: number, dy: number): P => [x, y(x) - dy, z + offset * 3.1]
          g.face((i + j) % 3 ? timber : wood, [point(a, 0.124), point(b, 0.121), point(b, 0.013), point(a, 0.013)])
          if ((i + j) % 4 === 1)
            g.face(ink, [
              [a, y(a) - 0.02, z + offset * 3.4],
              [a + 0.09, y(a + 0.09) - 0.086, z + offset * 3.4],
              [a + 0.29, y(a + 0.29) - 0.067, z + offset * 3.4],
            ])
        }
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
    strip(-0.72, 1.39, 0.12, iron)
    strip(-0.16, 0.135, 0.17, gold)
    strip(-0.38, 0.165, 0.19, enamel)
    const n = Math.ceil((end - start) / 3.3)
    const span = (end - start) / n
    for (let i = 0; i < n; i++) {
      const u = start + span * i
      g.taper(...point(u, -1.23, 0.062), 2.02, 0.089, 0.073, i % 3 === 0 ? timber : lamp.color, 7)
      g.taper(...point(u, 0.62, 0.062), 0.14, 0.095, 0.095, lamp.accent, 7)
      if (i % 2 === 0) {
        g.taper(...point(u, 0.76, 0.062), 0.074, 0.089, 0.089, ochre, 7)
        g.taper(...point(u, -1.2, 0.062), 1.07, 0.26, 0.23, ink, 8)
      }
      for (let j = 0; j < 4; j++) {
        const p = (s: number) =>
          point(u + s * span, 0.69 - (0.25 + 0.09 * Math.sin(u * 2.7)) * Math.sin(Math.PI * s), 0.062)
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
  sconces(g)
  fragments(g)
}
