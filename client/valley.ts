import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import {
  doors,
  wrecks,
  plots,
  ridges,
  fieldBeds,
  servicePoles,
  tanks,
  pumps,
  platform,
  farmOffset,
} from '../shared/valley'
import { openingTicks, type Run } from '../shared/survival'
import { Scenery } from './scenery'
import { Halos } from './halos'
import {
  terminal,
  wreck,
  sign,
  light,
  wire,
  barn,
  roof,
  pine,
  townFront,
  coveredBridge,
  tunnelVault,
} from './outskirts'
import { stations } from './market'

type P = [number, number, number]
type Transform = (p: P) => P
const local: Transform = ([x, y, z]) => [x, y, z + platform]
const iron = 0x23252b,
  brass = 0xb47c43,
  rim = 0x92816d,
  amber = 0xffb954,
  cyan = 0x4deaff,
  red = 0x9b3422
class Batch extends Scenery {
  constructor(private map: Transform) {
    super()
  }
  override face(c: number, points: P[], light = 1) {
    super.face(c, points.map(this.map), light)
  }
}
class Lights extends Halos {
  constructor(
    private target: Halos,
    private map: Transform,
  ) {
    super()
  }
  override add(x: number, y: number, z: number, green: boolean | 'cyan' = false) {
    this.target.add(...this.map([x, y, z]), green)
  }
}

function block(
  g: Scenery,
  h: Halos,
  { rect: [a, b, d, e], h: height, style }: (typeof plots)[number],
  i: number,
) {
  const x = (a + b) / 2,
    z = (d + e) / 2,
    w = b - a,
    l = e - d
  if (style === 'city') {
    townFront(g, x, z, w / 2 - 0.17, l / 2 - 0.17, height, i % 6, h)
    if (i % 2 === 0)
      for (let j = 0; j < 4; j++) g.box(a + 0.46 + j * 0.86, height + 0.37, z, 0.71, 0.83, l - 0.3, 0x694139)
    return
  }
  const plant = style === 'works',
    retro = style === 'diner' || style === 'gas'
  const color = plant ? 0x777269 : retro ? 0x944537 : 0x594d48
  g.box(x, height / 2, z, w - 0.3, height, l - 0.3, color)
  for (const y of [0.35, height - 0.5, height]) g.box(x, y, z, w, 0.27, l, y < 1 ? iron : rim)
  if (plant) {
    for (let j = 0; j < 2; j++) {
      const u = x + (j - 0.5) * w * 0.45
      g.taper(u, height, z, 1.9, 1.3, 1.25, iron, 14)
      for (let k = 0; k < 6; k++)
        g.taper(
          u,
          height + 1.9 + k * 1.83,
          z,
          1.84,
          1.16 - k * 0.1,
          1.06 - k * 0.1,
          k % 2 ? 0xa6543d : 0xc2b39c,
          14,
        )
      g.taper(u, height + 12.9, z, 0.19, 0.72, 0.72, iron, 14)
      g.box(u, height + 13.2, z, 0.2, 0.3, 0.2, amber)
    }
  }
  for (const s of [-1, 1]) {
    const front = z + s * (l / 2 - 0.05)
    for (let j = 0; j < w - 1; j += 1.55) {
      const u = a + 0.9 + j
      for (let y = 2; y < height - 0.65; y += 3) {
        g.box(u, y, front, 1.46, 2.1, 0.14, iron)
        g.box(u, y, front + 0.075 * s, 1.19, 1.72, 0.05, (j + y) % 5 < 1.6 ? amber : 0x24414b)
        for (const k of [-0.51, 0, 0.51]) g.box(u, y + k, front + 0.1 * s, 1.34, 0.057, 0.06, iron)
        g.box(u, y, front + 0.1 * s, 0.058, 1.8, 0.06, iron)
      }
    }
    for (let j = 0; j < l; j += 0.55)
      g.box(x + s * (w / 2 - 0.08), height / 2, d + j, 0.14, height, 0.065, 0x372e30)
    for (let j = 0; j < w - 1; j += 4.65) g.box(a + 0.23 + j, height / 2, front, 0.26, height, 0.19, rim)
    g.box(x, 1.42, front + 0.1 * s, 2.35, 2.84, 0.12, iron)
    for (let j = 0; j < 11; j++) g.box(x, 0.13 + j * 0.245, front + 0.17 * s, 2.17, 0.196, 0.05, 0x514849)
    light(g, h, x, 3.04, front + 0.36 * s)
  }
  if (retro) {
    const gas = style === 'gas'
    g.box(x, height + 0.25, z, w + 0.52, 0.57, l + 0.42, red)
    for (const y of [height - 0.75, height + 0.5])
      g.box(x, y, z, w + 0.68, 0.09, l + 0.54, gas ? amber : cyan)
    if (!gas) roof(g, a - 0.4, b + 0.4, z, l / 2 + 0.24, height + 0.57, height + 1.79, 0x7d2c20)
    g.box(x, height + 0.74, e + 0.31, 9, 1.9, 0.45, iron)
    const letters = new Batch(([u, v, k]) => local([x + k, v, e + 0.6 - u]))
    sign(letters, gas ? 'GAS' : 'DINER', 0, height + 0.74, 0, 1.04, gas ? amber : cyan)
    return letters
  }
}

function barriers(scene: Scene, paint: ShaderMaterial, make: (map?: Transform) => Batch, h: Halos) {
  const panels = doors.map((d) => {
    const map: Transform = ([u, y, v]) => [d.x + (d.alongX ? u : v), y, d.z + (d.alongX ? v : u)]
    const post = make(map),
      panel = new Batch(map)
    for (const s of [-1, 1]) {
      post.box(0, 2.6, 4.24 * s, 0.84, 5.2, 0.52, iron)
      for (const y of [0.35, 1.11, 4.56, 5.05]) post.box(0, y, 4.24 * s, 0.91, 0.16, 0.62, brass)
      for (const side of [-1, 1]) {
        post.box(0.46 * side, 3.5, 4.24 * s, 0.15, 0.57, 0.21, amber)
        h.add(...map([0.56 * side, 3.5, 4.24 * s]))
        panel.beam([0.155 * side, 0.36, 3.87 * s], [0.155 * side, 3.93, 0], 0.18, brass)
      }
    }
    post.box(0, 4.92, 0, 0.73, 0.49, 8.9, iron)
    for (let j = -9; j <= 9; j++) panel.box(0, 2.36, j * 0.422, 0.19, 4.68, 0.125, iron)
    for (const y of [0.27, 1.38, 1.89, 4.41]) panel.box(0, y, 0, 0.32, 0.2, 8, iron)
    panel.box(0, 1.64, 0, 0.28, 0.39, 8, 0x42322b)
    for (let j = -8; j <= 8; j++)
      panel.beam([0, 1.43, j * 0.45 - 0.1], [0, 1.84, j * 0.45 + 0.1], 0.32, j % 2 ? brass : 0x5c4232)
    for (const side of [-1, 1]) {
      panel.box(0.18 * side, 2.42, 0, 0.14, 1.36, 1.48, iron)
      for (const s of [-1, 1]) {
        panel.beam([0.28 * side, 2.42 + 0.5 * s, 0], [0.28 * side, 2.42, 0.51], 0.089, amber)
        panel.beam([0.28 * side, 2.42 + 0.5 * s, 0], [0.28 * side, 2.42, -0.51], 0.089, amber)
      }
    }
    return { id: d.id, mesh: panel.finish(scene, paint, d.name) }
  })
  return (run: Run | undefined, tick: number) => {
    for (const { id, mesh } of panels) {
      const opened = run?.unlocked?.[id]
      const t = opened === undefined ? 0 : Math.min(1, Math.max(0, (tick - opened) / openingTicks))
      mesh.position.y = t * t * (3 - 2 * t) * 4.85
      mesh.setEnabled(t < 1)
    }
  }
}

export function buildValley(scene: Scene, paint: ShaderMaterial) {
  const batches: Scenery[] = [],
    halos = new Halos(),
    h = new Lights(halos, local)
  const make = (map: Transform = local) => {
    const g = new Batch(map)
    batches.push(g)
    return g
  }
  function place(map: Transform, draw: (g: Batch, h: Lights) => void) {
    draw(make(map), new Lights(halos, map))
  }
  place(
    ([x, y, z]) =>
      local([
        x,
        y,
        Math.sign(z) * (Math.abs(z) <= 8 ? Math.abs(z) : 8 + (Math.abs(z) - 8) * (z > 0 ? 0.7 : 0.5)),
      ]),
    (g, l) => terminal(() => g, l),
  )
  place(
    ([x, y, z]) => local([49 + ((x - 87) * 20) / 17, y, z - 12]),
    (g, l) => coveredBridge(() => g, l),
  )
  place(
    ([x, y, z]) => local([-18 + z + 12, y, -9 - ((x - 87) * 46) / 17]),
    (g, l) => tunnelVault(g, l),
  )
  place(
    ([x, y, z]) => local([x + farmOffset[0], y, z + farmOffset[1]]),
    (g, l) => barn(() => g, l),
  )
  for (const [u, v] of wrecks) wreck(make(([x, y, z]) => local([x - 40 + u, y, z + 3 + v])))
  const shops = make((p) => p)
  stations(() => shops, halos)
  for (const [i, p] of plots.entries()) {
    const letters = block(make(), h, p, i)
    if (letters) batches.push(letters)
  }
  const gas = make()
  gas.box(30, 4.44, -72, 16, 0.47, 5.6, iron)
  for (const y of [4.32, 4.61]) gas.box(30, y, -72, 16.1, 0.1, 5.68, amber)
  for (const [a, b, d, e] of pumps) {
    const x = (a + b) / 2,
      z = (d + e) / 2
    gas.box(x, 0.2, z, b - a, 0.4, e - d, rim)
    gas.box(x, 2.13, z, 0.45, 4.26, 0.45, iron)
    for (const s of [-1, 1]) {
      gas.box(x + 0.54 * s, 0.88, z, 0.7, 1.45, 0.63, red)
      gas.box(x + 0.54 * s, 1.67, z, 0.73, 0.77, 0.71, rim)
      gas.box(x + 0.54 * s, 1.69, z + 0.36, 0.59, 0.38, 0.034, iron)
      gas.box(x + 0.54 * s, 1.75, z + 0.39, 0.51, 0.1, 0.041, amber)
    }
    light(gas, h, x, 4.13, z + 0.87)
  }
  const works = make()
  for (const [a, b, d, e] of tanks) {
    const x = (a + b) / 2,
      z = (d + e) / 2
    works.box(x, 0.35, z, b - a, 0.7, e - d, 0x706b61)
    works.taper(x, 0.7, z, 3.58, 1.84, 1.84, 0x525354, 16)
    for (const y of [1, 2.8, 4.1]) works.taper(x, y, z, 0.2, 1.93, 1.93, iron, 16)
    for (const s of [-1, 0, 1]) {
      works.taper(x + s * 0.87, 4.26, z, 0.95, 0.18, 0.18, brass, 8)
      for (let i = 0; i < 5; i++) works.taper(x + s * 0.87, 4.42 + i * 0.14, z, 0.077, 0.29, 0.29, iron, 8)
    }
  }
  for (const [a, b, d, e] of fieldBeds) {
    const field = make()
    for (let x = a; x < b; x += 0.74)
      for (let z = d; z < e; z += 0.52) {
        const n = x * 53 + z * 13,
          u = x + 0.14 * Math.sin(n),
          v = z + 0.16 * Math.cos(n),
          k = 1.54 + 0.42 * Math.cos(n * 16)
        field.face(0x958053, [
          [u - 0.042, 0, v],
          [u + 0.04, 0, v],
          [u + 0.05, k + 0.3, v + 0.08],
        ])
        for (let j = 0; j < 5; j++) {
          const t = j * 2.35 + n,
            y = k * (0.28 + 0.134 * j),
            dx = 0.43 * Math.sin(t),
            dz = 0.43 * Math.cos(t)
          field.face(j > 3 ? 0x98904b : 0x5a6c38, [
            [u, y, v],
            [u + dx * 0.5 + 0.09, y + 0.46, v + dz * 0.5],
            [u + dx, y + 0.29, v + dz],
            [u + dx * 0.5 - 0.09, y + 0.35, v + dz * 0.5],
          ])
        }
      }
  }
  const poles = make()
  servicePoles.forEach(([x, z], i) => {
    poles.taper(x, 0, z, 7.56, 0.156, 0.124, 0x47312b, 8)
    poles.box(x, 7, z, 0.17, 0.18, 2.39, iron)
    if (i === 0 || i === 1 || i === 4 || i === 14) return
    const [u, v] = servicePoles[i - 1]
    for (const s of [-1, 1]) wire(poles, [u, 7, v + s], [x, 7, z + s], 1.28)
  })
  landscape(make)
  const gateMotion = barriers(scene, paint, make, halos)
  for (const g of batches) g.finish(scene, paint, 'Aschental').freezeWorldMatrix()
  return { halos: halos.finish(scene), gateMotion }
}

function landscape(make: (map?: Transform) => Batch) {
  let seed = 3412
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function rail(g: Batch, x: number, z: number, u: number, v: number, tall = false) {
    const n = Math.ceil(Math.hypot(u - x, v - z) / 2.95)
    const height = tall ? 2.36 : 1.04
    const pos = (i: number, y: number): P => [x + ((u - x) * i) / n, y, z + ((v - z) * i) / n]
    for (let i = 0; i <= n; i++) {
      const [px, , pz] = pos(i, 0)
      g.box(px, height * 0.51, pz, 0.16, height * 1.08, 0.16, iron)
      if (tall && i < n) {
        g.beam(pos(i, 0.1), pos(i + 1, height), 0.066, 0x645953)
        g.beam(pos(i, height), pos(i + 1, 0.1), 0.066, 0x645953)
      }
    }
    for (const y of [0.23, height * 0.62, height]) g.beam([x, y, z], [u, y, v], 0.11, rim)
  }
  const shore = make()
  // Only the exposed bank receives a railing. The timber bridge supplies its own.
  for (const [x, z, u, v] of [
    [69, 4, 69, 11],
    [69, -4, 69, -17],
    [69, -17, 61, -17],
    [61, -17, 61, -22],
    [61, -22, 55, -22],
    [55, -22, 55, -32],
    [55, -32, 48, -32],
    [48, -32, 48, -21],
  ])
    rail(shore, x, z, u, v)
  for (const [x, z, u, v] of [
    [-34, 22, 180, 22],
    [180, 22, 180, -88],
    [180, -88, -34, -88],
    [-34, -88, -34, 22],
  ])
    rail(shore, x, z, u, v, true)
  for (const [a, b, d, e] of ridges) {
    const g = make(),
      w = b - a,
      l = e - d
    const thin = Math.min(w, l) <= 4
    if (thin) {
      // Industrial security strips leave the sights through the fence readable.
      const x = w < l ? a : b,
        z = d
      rail(g, a, d, x, w < l ? e : z, true)
      rail(g, b, e, w < l ? b : a, w < l ? d : e, true)
      rail(g, a, d, w < l ? b : a, w < l ? d : e, true)
      rail(g, b, e, w < l ? a : b, w < l ? e : d, true)
      for (let i = 0; i < Math.max(w, l) / 3; i++) {
        const u = a + 0.9 + rnd() * (w - 1.8),
          v = d + 0.9 + rnd() * (l - 1.8)
        g.taper(u, 0, v, 0.9 + rnd() * 1.7, 0.96, 0.58, 0x443c3a, 6)
      }
      continue
    }
    const peak = (b <= 20 ? 6 : 3) + rnd() * 2.2
    const cols = Math.ceil(w / 2.95),
      rows = Math.ceil(l / 2.95)
    const points: P[][] = []
    for (let i = 0; i <= cols; i++) {
      const row: P[] = []
      for (let j = 0; j <= rows; j++) {
        const edge = Math.min(i, j, cols - i, rows - j)
        const y = edge === 0 ? 1.1 + rnd() * 1.13 : peak * (0.64 + rnd() * 0.46)
        const u = a + (i * w) / cols,
          v = d + (j * l) / rows
        row.push([u, y, v])
        if (edge && rnd() < (b <= 25 ? 0.76 : 0.43)) {
          const tree = makeTreeBase(g, y)
          pine(tree, u, v, 5 + rnd() * 8.9, Math.floor(rnd() * 500))
        }
      }
      points.push(row)
    }
    for (let i = 0; i <= cols; i++)
      for (let j = 0; j <= rows; j++) {
        const p = points[i][j]
        if (i && j) {
          const q = points[i - 1][j - 1],
            r = points[i][j - 1],
            s = points[i - 1][j]
          g.face(0x454239, [p, q, r], 0.74 + 0.33 * rnd())
          g.face(0x383b33, [p, s, q], 0.86 + 0.44 * rnd())
        }
        function cliff(t: P) {
          g.face(0x483e39, [p, t, [t[0], -0.15, t[2]], [p[0], -0.15, p[2]]], 0.63 + rnd() * 0.45)
          for (let n = 0; n < 3; n++) {
            const f = rnd(),
              u = p[0] + (t[0] - p[0]) * f,
              v = p[2] + (t[2] - p[2]) * f
            g.taper(
              Math.min(b - 0.56, Math.max(a + 0.56, u)),
              0,
              Math.min(e - 0.56, Math.max(d + 0.56, v)),
              1 + rnd() * 1.54,
              0.66,
              0.28 + rnd() * 0.28,
              0x544943,
              6,
            )
          }
        }
        if (i && (j === 0 || j === rows)) cliff(points[i - 1][j])
        if (j && (i === 0 || i === cols)) cliff(points[i][j - 1])
      }
  }
  // Continue the forest above the arched tunnel lining.
  const crest = make()
  crest.box(-18, 7.83, -32, 8.2, 0.56, 46, 0x343032)
  for (let i = 0; i < 20; i++)
    pine(makeTreeBase(crest, 8), -21 + rnd() * 6, -10 - rnd() * 43, 5 + rnd() * 6, i)
  for (let side = 0; side < 4; side++) {
    const g = make()
    for (let i = 0; i < 48; i++) {
      const x = side < 2 ? -43 + rnd() * 239 : side === 2 ? -38 - rnd() * 14 : 184 + rnd() * 14
      const z = side < 2 ? (side === 0 ? 26 + rnd() * 18 : -92 - rnd() * 18) : -94 + rnd() * 124
      g.taper(x, -8, z, 10 + rnd() * 13, 10 + rnd() * 9, 1 + rnd() * 4, side < 2 ? 0x39383f : 0x34323a, 7)
    }
  }
}
// Keep the trees in their terrain batch to avoid one draw call per pine.
function makeTreeBase(g: Batch, y: number) {
  return new (class extends Scenery {
    override face(c: number, points: P[], light = 1) {
      g.face(
        c,
        points.map(([x, v, z]): P => [x, v + y - 1, z]),
        light,
      )
    }
  })()
}
