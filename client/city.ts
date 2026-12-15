import { outskirts } from './outskirts'
import { marketWard } from './market'
import { WEST } from '../shared/level'
import { Halos } from './halos'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { BLOCKS, TERRACES, HALF_X, HALF_Z, type Obstacle } from '../shared/level'
import { rubble } from './terminalSurface'
import { Scenery } from './scenery'

export const lamps: [number, number, number][] = [
  [-5.85, 2.85, 2.68],
  [0.65, 2.85, 2.68],
  [5.53, 2.85, 2.68],
  [-17.96, 2.7, -10],
  [-17.96, 2.7, 4.1],
  [-9, 2.55, -15.72],
  [16.9, 2.45, -2.36],
  [26, 2.8, -14.72],
]
type P = [number, number, number]
const iron = 0x2b2827,
  trim = 0x928979,
  soot = 0x1a191b,
  amber = 0xffac54
const rock = [0x625e59, 0x535154, 0x696662, 0x595557, 0x74716a]
const turn = 2 * Math.PI
const stone = (n: number) => rock[Math.abs(Math.floor(n * 137)) % rock.length]

function tree(g: Scenery, x: number, z: number, halos: Halos) {
  // Each fork tapers from its parent. A second ridge twists around the trunk.
  function limb(a: P, b: P, r: number, t: number) {
    const axis = Vector3.FromArray(b).subtract(Vector3.FromArray(a)).normalize()
    const u = Vector3.Cross(axis, Math.abs(axis.y) > 0.9 ? Vector3.Right() : Vector3.Up()).normalize()
    const v = Vector3.Cross(axis, u)
    function ring(p: P, radius: number) {
      return Array.from({ length: 7 }, (_, i): P => {
        const d = u.scale(Math.cos((turn * i) / 7) * radius).add(v.scale(Math.sin((turn * i) / 7) * radius))
        return [p[0] + d.x, p[1] + d.y, p[2] + d.z]
      })
    }
    const lo = ring(a, r),
      hi = ring(b, t)
    for (let i = 0; i < 7; i++) {
      const j = (i + 1) % 7
      g.face([0x30292a, 0x423736, 0x211e22][i % 3], [lo[i], lo[j], hi[j], hi[i]])
    }
    g.face(iron, hi)
  }
  const point = (a: number, r: number, y: number): P => [x + Math.cos(a) * r, y, z + Math.sin(a) * r]
  const trunk: P[] = [
    [x, 0, z],
    [x + 0.43, 1.8, z - 0.28],
    [x - 0.25, 3.55, z + 0.18],
    [x + 0.48, 5.13, z + 0.52],
    [x - 0.21, 6.6, z + 0.21],
    [x - 0.98, 8.5, z + 0.65],
  ]
  for (let i = 1; i < trunk.length; i++) limb(trunk[i - 1], trunk[i], 1.45 - i * 0.222, 1.25 - i * 0.225)
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4
    const root = point(a, 1.4, 0.33)
    limb(trunk[1], root, 0.53, 0.34)
    limb(root, point(a + 0.3, 2.7 + Math.sin(i) * 0.78, 0.02), 0.38, 0.025)
    const h = 4.5 + (i % 4) * 0.95
    const b = point(a - 0.36, 1.96, h - 0.72),
      c = point(a, 3.45, h),
      d = point(a + 0.24, 4.7, h + 0.13),
      e = point(a + 0.22, 5.7, h + 1.25)
    limb(trunk[2 + (i % 2)], b, 0.47, 0.29)
    limb(b, c, 0.32, 0.23)
    limb(c, d, 0.24, 0.135)
    limb(d, e, 0.15, 0.035)
    for (const s of [-1, 1]) {
      const f = point(a + s * 0.37, 3.98, h + 1.3)
      limb(c, f, 0.16, 0.085)
      limb(f, point(a + s * 0.57, 4.79, h + 1.78), 0.1, 0.012)
      limb(f, point(a + s * 0.29, 4.4, h + 2.42), 0.075, 0.01)
      limb(d, point(a + 0.31 * s, 5.45, h + 0.64), 0.09, 0.015)
    }
    for (const p of i % 2 ? [d] : [c, d]) {
      const [u, y, v] = p,
        L = 0.64 + 0.24 * Math.cos(i)
      g.box(u, y - L / 2, v, 0.035, L, 0.035, iron)
      g.taper(u, y - L - 0.12, v, 0.18, 0.27, 0.08, iron, 6)
      halos.add(u, y - L - 0.34, v, true)
      g.taper(u, y - L - 0.56, v, 0.44, 0.177, 0.212, 0xaaffc0, 6)
      g.taper(u, y - L - 0.65, v, 0.1, 0.19, 0.24, iron, 6)
      for (let j = 0; j < 4; j++)
        g.box(
          u + 0.19 * Math.cos(j * 1.57),
          y - L - 0.34,
          v + 0.19 * Math.sin(j * 1.57),
          0.032,
          0.5,
          0.032,
          iron,
        )
    }
  }
}
function tower(g: Scenery, x: number, z: number, r: number, h: number) {
  g.taper(x, 0, z, h, r - 0.15, r - 0.18, 0x373537, 24)
  const rows = Math.ceil(h / 0.44)
  for (let row = 0; row < rows; row++) {
    const y = (row * h) / rows
    for (let n = 0; n < 21; n++) {
      const a = (turn * (n + 0.5 * (row % 2))) / 21
      const radius = r - 0.13 - (0.08 * y) / h + 0.033 * Math.sin(n * 17 + row * 71)
      g.box(
        x + radius * Math.sin(a),
        y + (0.5 * h) / rows,
        z + radius * Math.cos(a),
        r * 0.288,
        h / rows - 0.021,
        0.24,
        stone(n * 3 + row * 7),
        a,
      )
    }
  }
  for (const y of [0.22, h * 0.46, h - 0.8, h - 0.25]) g.taper(x, y, z, 0.22, r + 0.09, r + 0.13, trim, 24)
  for (let i = 0; i < 16; i++) {
    const a = (turn * i) / 16,
      at = (r: number) => [x + r * Math.sin(a), z + r * Math.cos(a)]
    const [u, v] = at(r - 0.15)
    g.box(u, h + 0.35, v, 0.7, 0.95, 0.6, stone(i), a)
    if (i % 2) continue
    const [l, k] = at(r - 0.045)
    g.box(l, h * 0.67, k, 0.3, 1.33, 0.16, soot, a)
    g.box(l, h * 0.67 + 0.73, k, 0.69, 0.19, 0.32, trim, a)
  }
  g.taper(x, h, z, 0.08, r * 0.58, r * 0.58, soot, 16)
  for (let j = -4; j <= 4; j++)
    g.box(x + j * 0.31, h + 0.1, z, 0.055, 0.06, 2 * Math.sqrt((r * 0.58) ** 2 - (j * 0.31) ** 2), iron)
}
function prop(g: Scenery, b: Obstacle, i: number, halos: Halos) {
  const { x, z, hx, hz, height: h, kind } = b
  if (kind === 'tree') return tree(g, x, z, halos)
  if (kind === 'tower') return tower(g, x, z, Math.min(hx, hz), h)
  if (kind === 'pit') {
    if (hx <= hz) return
    for (let j = 0; j < 41; j++) {
      const a = (j * turn) / 41,
        r = 2.84 + 0.13 * Math.sin(j * 12.3)
      const u = x + r * Math.sin(a),
        v = z + r * Math.cos(a)
      g.box(u, 0.17, v, 0.54, 0.41 + 0.26 * Math.cos(17 * j), 0.65, stone(j), a)
      if (j % 3 === 0) {
        g.taper(u, 0.31, v, 0.23, 0.13, 0.11, 0xb19e83, 7)
        if (j % 2 === 0) g.taper(u, 0.54, v, 0.18, 0.052, 0, amber, 6)
        for (const s of [-1, 1]) g.box(u + s * 0.066, 0.54, v + 0.12, 0.068, 0.075, 0.075, soot)
        g.beam([u - 0.34, 0.43, v - 0.24], [u + 0.25, 0.38, v + 0.23], 0.072, trim)
      }
    }
    return
  }
  if (kind === 'tomb' || kind === 'freight') {
    g.box(x, 0.24, z, hx * 2, 0.48, hz * 2, iron)
    g.box(x, h * 0.48, z, hx * 1.84, h * 0.68, hz * 1.84, stone(i))
    g.box(x, h * 0.86, z, hx * 2, 0.22, hz * 2, trim)
    g.box(x, h * 0.96, z, hx * 1.67, 0.16, hz * 1.67, stone(i + 1))
    g.box(x, h + 0.07, z, 0.22, 0.11, hz * 1.35, iron)
    g.box(x, h + 0.07, z, hx, 0.12, 0.19, iron)
    return
  }
  if (kind === 'cart' || kind === 'cage') {
    const cart = kind === 'cart',
      base = cart ? 0.52 : 0.1
    g.box(x, base, z, 2 * hx, 0.19, 2 * hz, 0x503929)
    for (const s of [-1, 1]) {
      for (let a = -hx; a <= hx + 0.01; a += 0.25)
        g.box(x + a, h * 0.48, z + s * hz, 0.052, h * 0.88, 0.06, iron)
      for (let a = -hz; a <= hz + 0.01; a += 0.25)
        g.box(x + s * hx, h * 0.48, z + a, 0.06, h * 0.88, 0.052, iron)
      for (const y of [base + 0.18, h * 0.79]) {
        g.box(x, y, z + s * hz, 2 * hx, 0.105, 0.1, 0x734731)
        g.box(x + s * hx, y, z, 0.1, 0.105, 2 * hz, 0x734731)
      }
      for (const t of [-1, 1]) {
        g.beam([x + s * hx, h * 0.83, z + t * hz], [x, h, z + t * hz], 0.1, iron)
        if (cart) {
          const u = x + s * hx * 0.59,
            v = z + t * (hz + 0.09)
          for (let k = 0; k < 12; k++) {
            const pt = (j: number): P => [
              u + 0.49 * Math.cos((turn * j) / 12),
              0.51 + 0.49 * Math.sin((turn * j) / 12),
              v,
            ]
            g.beam(pt(k), pt(k + 1), 0.115, iron)
            g.beam([u, 0.51, v], pt(k), 0.044, trim)
          }
        }
      }
      if (cart)
        g.face(0x515352, [
          [x + s * hx, h * 0.83, z - hz],
          [x, h, z - hz],
          [x, h, z + hz],
          [x + s * hx, h * 0.83, z + hz],
        ])
    }
    return
  }
  g.box(x, h / 2, z, hx * 2, h, hz * 2, stone(i))
  for (const y of [0.18, h - 0.22]) g.box(x, y, z, hx * 2 + 0.18, 0.36, hz * 2 + 0.18, trim)
  const long = hx > hz,
    n = Math.max(1, Math.floor(Math.max(hx, hz) * 1.6))
  for (let j = 0; j < n; j++) {
    const a = ((j + 0.5) / n) * 2 - 1
    g.box(
      x + (long ? a * hx : 0),
      h + 0.3,
      z + (long ? 0 : a * hz),
      long ? 0.72 : hx * 2,
      0.72,
      long ? hz * 2 : 0.72,
      stone(i + j),
    )
  }
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const u = x + s * (hx - 0.16),
        v = z + t * (hz - 0.16)
      g.box(u, h / 2, v, 0.51, h, 0.51, 0x706a63)
      g.box(u, 0.57, v, 0.68, 1.14, 0.68, stone(i))
    }
}

export function buildCity(scene: Scene, paint: ShaderMaterial) {
  // Static batches share one shader, but each street block can be culled separately.
  const halos = new Halos()
  const chunks = new Map<string, Scenery>()
  function sector(x: number, z: number) {
    const key = Math.floor(x / 16) + '/' + Math.floor(z / 16)
    if (!chunks.has(key)) chunks.set(key, new Scenery())
    return chunks.get(key)!
  }
  BLOCKS.forEach((b, i) => {
    if (b.kind !== 'market') prop(sector(b.x, b.z), b, i, halos)
  })
  outskirts(sector, halos)
  const gateMotion = marketWard(scene, paint, sector, halos)
  for (const w of TERRACES) {
    const g = sector(w.left, w.near)
    // Shallow steps over a continuous collision slope, for smooth dash travel.
    if (w.near === -HALF_Z) {
      for (const side of [-1, 1])
        for (let i = 0; i < 20; i++) {
          const x = (side < 0 ? w.left : w.right) + (side * (i + 0.5) * w.ramp) / 20
          const height = w.height * (1 - i / 20)
          g.box(x, height - 0.085, (w.near + w.far) / 2, w.ramp / 20, 0.17, w.far - w.near, stone(i))
        }
    }
    for (const z of [w.near, w.far]) {
      const l = w.left,
        r = w.right,
        h = w.height
      g.face(0x625e59, [
        [l - w.ramp, 0, z],
        [l, h, z],
        [r, h, z],
        [r + w.ramp, 0, z],
      ])
      if (h > 2) {
        for (let x = l + 0.85; x < r; x += 1.65) {
          g.box(x, 1.38, z, 1.18, 1.43, 0.09, soot)
          g.box(x, 1.38, z, 0.085, 1.43, 0.15, trim)
          g.box(x, 1.59, z, 1.18, 0.08, 0.15, trim)
          g.box(x, 0.65, z, 1.35, 0.12, 0.24, iron)
        }
        g.box((l + r) / 2, h - 0.39, z, r - l, 0.16, 0.28, iron)
      }
      g.box((l + r) / 2, h - 0.12, z, r - l, 0.23, 0.12, trim)
      for (let x = l + 0.25; x < r; x += 1.36) g.box(x, h / 2, z, 0.18, h, 0.16, iron)
      for (const x of [l, r]) g.beam([x, h - 0.06, z], [x + (x === l ? -1 : 1) * w.ramp, 0, z], 0.11, trim)
    }
  }
  for (const [x, y, z] of lamps) {
    const g = sector(x, z)
    g.box(x, y, z, 0.42, 0.68, 0.32, iron)
    halos.add(x, y + 0.38, z)
    g.taper(x, y + 0.13, z, 0.46, 0.165, 0.045, amber, 7)
    for (const s of [-1, 1])
      g.beam([x, y + 0.2, z], [x + 0.12 * s, y + 0.55 + 0.13 * s, z + 0.05], 0.085, amber)
    g.taper(x, y - 0.13, z, 0.29, 0.12, 0.29, iron, 8)
  }
  // Reuse two GPU meshes for the scattered masonry.
  for (const stone of [true, false]) {
    const mesh = CreateBox('Mauerbruch', { size: 1 }, scene)
    const mat = new StandardMaterial('Schutt', scene)
    mat.diffuseColor = Color3.FromHexString(stone ? '#716354' : '#804434')
    mat.specularColor = Color3.Black()
    mesh.material = mat
    mesh.isPickable = false
    const matrices = rubble
      .filter((r) => r.stone === stone)
      .map(({ x, z, radius: r, angle }) =>
        Matrix.Compose(
          new Vector3(1.6 * r, 0.58 * r, r),
          Quaternion.RotationYawPitchRoll(angle, 0.18, 0.11),
          new Vector3(x, 0.24 * r, z),
        ),
      )
    mesh.thinInstanceAdd(matrices)
  }
  // Sunken burial plots, small enough to cross without breaking a sprint.
  for (const [x, z] of [
    [-43, 21],
    [-40, 21],
    [-37, 21],
    [14, 24],
    [17, 24],
    [20, 24],
    [23, 24],
    [34, -25],
    [31, -25],
    [28, -25],
    [-16, -14],
    [-13, -16],
    [-6, -15],
    [-2, -16],
    [2, -16],
    [7, -16],
    [10, -16],
    [-16, 14],
    [-11, 14],
    [24, -11],
    [28, -11],
    [32, -11],
    [35, -11],
    [36, 14],
    [39, 14],
    [41, 14],
  ]) {
    const g = sector(x, z)
    g.box(x, 0.014, z, 1.28, 0.03, 2.42, 0x302525)
    for (const s of [-1, 1]) g.box(x + s * 0.66, 0.057, z, 0.13, 0.115, 2.51, stone(x))
    for (let j = 0; j < 5; j++)
      g.box(
        x + 0.15 * Math.sin(j),
        0.068,
        z - 0.55 + j * 0.27,
        0.86,
        0.072,
        0.16,
        0x624838,
        0.24 * Math.sin(x + j),
      )
  }
  for (const b of BLOCKS) {
    if (b.kind !== 'hall' && b.kind !== 'tower' && b.kind !== 'brick') continue
    const g = sector(b.x, b.z)
    for (let i = 0; i < 8; i++) {
      const a = i * 1.72 + b.x
      const u = b.x + Math.sin(a) * b.hx,
        v = b.z + Math.cos(a) * b.hz
      for (let j = 0; j < 5; j++)
        g.box(
          u + 0.08 * Math.sin(j),
          b.height - 0.27 * j,
          v + 0.1 * Math.cos(j),
          0.22,
          0.39,
          0.2,
          j % 2 ? 0x39402b : 0x303828,
          a + j,
        )
    }
  }
  // The western gate is open beneath a segmented stone arch.
  const gate = sector(-21, -3)
  for (let i = 0; i < 19; i++) {
    const a = (i * Math.PI) / 19,
      b = ((i + 1) * Math.PI) / 19
    const at = (x: number, r: number, t: number): P => [x, 4.35 + r * Math.sin(t), -2.95 + r * Math.cos(t)]
    for (const x of [-21.7, -20.3])
      gate.face(stone(i), [at(x, 4.18, a), at(x, 4.95, a), at(x, 4.95, b), at(x, 4.18, b)])
    // Raised archivolts frame the open passage on both faces.
    for (const x of [-21.76, -20.24]) {
      for (const r of [4.18, 4.83])
        gate.face(trim, [at(x, r, a), at(x, r + 0.12, a), at(x, r + 0.12, b), at(x, r, b)])
      gate.face(soot, [at(x, 4.3, a), at(x, 4.83, a), at(x, 4.83, a + 0.01), at(x, 4.3, a + 0.01)])
    }
    for (const r of [4.18, 4.95])
      gate.face(rock[1], [at(-21.7, r, a), at(-20.3, r, a), at(-20.3, r, b), at(-21.7, r, b)])
  }
  // The keystone carries the weight of the gallery above the gate.
  gate.box(-21, 9.02, -2.95, 1.96, 1.42, 0.84, trim)
  gate.box(-21, 9.69, -2.95, 2.13, 0.24, 1.13, rock[2])
  for (const z of [-6.87, 1]) {
    gate.box(-21, 2.25, z, 1.58, 4.5, 0.62, trim)
    gate.box(-21, 4.45, z, 1.81, 0.32, 0.94, rock[1])
  }
  // The roofline beyond the playable ramparts breaks up the square horizon.
  // Keep the distant buildings in the wall batches, outside all movement paths.
  for (const side of [-1, 1])
    for (const across of [true, false]) {
      const end = across ? HALF_Z : HALF_X
      for (let i = 0, u = (across ? -end : WEST) + 3; u < end; u += 7, i++) {
        if ((across && side > 0) || (!across && u > 80)) continue
        const n = (i * 17 + (across ? 3 : 6) + side * 2 + 19) % 13
        const d = (across ? (side < 0 ? -WEST : HALF_X) : HALF_Z) + 8 + (n % 4) * 2
        const x = across ? side * d : u,
          z = across ? u : side * d
        const g = sector(
          across ? side * ((side < 0 ? -WEST : HALF_X) + 1) : u,
          across ? u : side * (HALF_Z + 1),
        )
        const h = 7.8 + n * 0.56,
          r = 2.7 + (n % 3) * 0.42
        const facade = n % 2 ? 0x38333a : 0x443f42
        g.box(x, h / 2, z, 2 * r, h, 2 * r, facade)
        g.box(x, h, z, 2 * r + 0.4, 0.42, 2 * r + 0.4, 0x514b49)
        const spire = n % 4 === 0
        if (spire) {
          g.taper(x, h, z, 3.8, r * 0.87, r * 0.84, facade, 8)
          g.taper(x, h + 3.8, z, 0.35, r, r, 0x625754, 8)
          g.taper(x, h + 4.15, z, 6 + n * 0.36, r, 0.08, 0x25232b, 8)
          g.taper(x, h + 10 + n * 0.36, z, 1.9, 0.13, 0.025, iron, 6)
        } else {
          const e = r + 0.23,
            top = h + 2.6 + n * 0.18
          for (const slope of [-1, 1]) {
            g.face(0x292831, [
              [x - e, h + 0.21, z + slope * e],
              [x + e, h + 0.21, z + slope * e],
              [x + r * 0.62, top, z],
              [x - r * 0.62, top, z],
            ])
            g.face(0x343038, [
              [x + slope * e, h + 0.21, z - e],
              [x + slope * e, h + 0.21, z + e],
              [x + slope * r * 0.62, top, z],
            ])
          }
          g.box(x + 1.6, h + 1.6, z + 0.7, 0.64, 3.7, 0.76, facade)
        }
        for (const offset of [-1.4, 0, 1.4]) {
          const a = across ? x - side * (r + 0.04) : x + offset
          const b = across ? z + offset : z - side * (r + 0.04)
          g.box(
            a,
            h - 1.6,
            b,
            across ? 0.13 : 0.49,
            1.65,
            across ? 0.49 : 0.13,
            offset === 0 && n % 3 === 0 ? 0xffac54 : soot,
          )
        }
      }
    }
  // Crenellated curtain wall with buttresses and recessed iron grilles.
  for (const side of [-1, 1])
    for (const across of [true, false]) {
      const end = across ? HALF_Z : HALF_X
      for (let u = (across ? -end : WEST) + 4; u < end; u += 8) {
        if ((across && side > 0) || (!across && u > 80)) continue
        const x = across ? side * ((side < 0 ? -WEST : HALF_X) + 1) : u,
          z = across ? u : side * (HALF_Z + 1),
          g = sector(x, z)
        const part = (a: number, y: number, d: number, w: number, h: number, t: number, c: number) =>
          across ? g.box(x - side * d, y, z + a, t, h, w, c) : g.box(x + a, y, z - side * d, w, h, t, c)
        part(0, 3.5, 0, 8, 7, 2, rock[1])
        for (const y of [0.5, 6.25, 6.95]) part(0, y, 0, 8, 0.28, 2.23, trim)
        for (let j = 0; j < 6; j++) part(-3.33 + j * 1.333, 7.4, 0, 0.81, 0.94, 1.6, stone(j))
        part(0, 3.35, 0.96, 0.8, 6.7, 0.54, rock[3])
        for (const s of [-1, 1]) {
          part(s * 2.35, 4.55, 1, 0.42, 2.15, 0.08, soot)
          part(s * 2.35, 5.68, 1, 0.75, 0.19, 0.27, trim)
        }
        if ((u + end) % 16 === 4) {
          const a = across ? x - side * 1.55 : x,
            b = across ? z : z - side * 1.55
          g.taper(a, 2.25, b, 0.46, 0.08, 0.23, iron, 7)
          halos.add(a, 2.94, b)
          g.taper(a, 2.71, b, 0.55, 0.18, 0.01, amber, 7)
        }
      }
    }
  for (const x of [WEST])
    for (const z of [-HALF_Z, HALF_Z])
      tower(sector(x, z), x + Math.sign(x) * 2, z + Math.sign(z) * 2, 3.3, 12)
  for (const [key, g] of chunks) g.finish(scene, paint, 'Aschenstadt ' + key).freezeWorldMatrix()
  return { halos: halos.finish(scene), gateMotion }
}
