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
  [-5.85, 3.3, 2.77],
  [0.92, 3.1, 2.77],
  [5.53, 3.3, 2.77],
  [-20.8, 3, -1.23],
  [22, 3, -11.77],
]
const iron = 0x332f30,
  trim = 0xb19a79,
  soot = 0x211e21,
  brick = 0x874838,
  amber = 0xffac54
const plaster = [0x9b7662, 0x806557, 0x917d69, 0x766c61, 0x945344]

function building(g: Scenery, b: Obstacle, i: number) {
  const { x, z, hx, hz, height: h } = b
  const factory = b.kind === 'works',
    color = factory ? 0x824638 : plaster[i % plaster.length]
  g.box(x, h / 2, z, hx * 2, h, hz * 2, color)
  g.box(x, 0.37, z, hx * 2 + 0.18, 0.74, hz * 2 + 0.18, 0x554d49)
  g.box(x, h - 0.16, z, hx * 2 + 0.35, 0.32, hz * 2 + 0.35, iron)
  for (let y = 3; y < h - 0.5; y += 3) g.box(x, y, z, 2 * hx + 0.2, 0.15, 2 * hz + 0.2, trim)
  // Local facade coordinates let every elevation use the same inset window bays.
  for (const side of [-1, 1])
    for (const across of [false, true]) {
      const span = across ? hz : hx
      const part = (u: number, y: number, d: number, w: number, v: number, t: number, c: number) =>
        across
          ? g.box(x + side * (hx + d), y, z + u, t, v, w, c)
          : g.box(x + u, y, z + side * (hz + d), w, v, t, c)
      const n = Math.max(2, Math.floor((span * 2) / 2.1))
      for (let j = 0; j < n; j++) {
        const u = (((j + 0.5) / n) * 2 - 1) * span
        for (let k = 0; k * 3 + 2.55 < h; k++) {
          const y = 1.77 + k * 3,
            seed = j * 31 + i * 17 + k * 13 + side * 7 + (across ? 5 : 0)
          const door = k === 0 && j === 0
          const w = factory ? 1.82 : 1.13
          part(u, door ? 1.25 : y, 0.045, w + 0.22, door ? 2.5 : 1.65, 0.1, iron)
          part(u, y, 0.105, w, 1.35, 0.04, seed % 7 === 0 ? amber : seed % 3 === 0 ? 0x514342 : soot)
          part(u, y, 0.14, 0.075, 1.42, 0.05, iron)
          part(u, y + 0.19, 0.14, w, 0.08, 0.05, iron)
          part(u, y + 0.87, 0.13, w + 0.32, 0.14, 0.24, trim)
          if (!door) part(u, y - 0.8, 0.12, w + 0.25, 0.13, 0.28, trim)
          if (seed % 5 === 0) part(u, y - 0.26, 0.18, w + 0.16, 0.23, 0.09, 0x75503a)
          if (k === 1 && !factory && seed % 4 === 0) {
            part(u, y - 1.6, 0.4, 2, 0.15, 0.85, iron)
            part(u, y - 0.72, 0.8, 2, 0.08, 0.08, iron)
            for (let t = -0.9; t <= 0.95; t += 0.3) part(u + t, y - 1.16, 0.8, 0.046, 0.88, 0.046, iron)
          }
        }
      }
      // Gouged plaster, exposed masonry and diagonal fracture lines.
      for (let j = 0; j < 3; j++) {
        const u = Math.sin(i * 7 + j * 3 + side) * span * 0.63,
          y = 1 + (h - 3) * (0.5 + 0.48 * Math.cos(i + j * 8))
        for (let k = 0; k < 5; k++)
          part(
            u + Math.sin(k * 4) * 0.16,
            y + k * 0.19,
            0.027,
            0.32 + 0.43 * Math.abs(Math.sin(k * 6 + i)),
            0.164,
            0.06,
            0x603e33,
          )
        const point = (k: number): [number, number, number] => {
          const v = u + 0.32 * Math.sin(k * 2) + k * 0.13
          return across
            ? [x + side * (hx + 0.04), y + k * 0.34, z + v]
            : [x + v, y + k * 0.34, z + side * (hz + 0.04)]
        }
        for (let k = 1; k < 6; k++) g.beam(point(k - 1), point(k), 0.045, soot)
      }
      for (let j = 0; j < span * 2; j++) {
        const v = ((j * 19 + i * 7) % 11) / 10
        if (v > 0.25) part(j - span + 0.5, h + v * 0.45, -0.18, 0.98, v * 0.9, 0.4, color)
      }
    }
  if (factory) {
    for (const a of [-1, 1]) {
      const u = x + a * hx * 0.54
      g.taper(u, h, z, 8 + a * 2, 1.02, 0.68, brick, 12)
      for (let y = 2; y < 8 + a * 2; y += 2)
        g.taper(u, h + y, z, 0.28, 1 - y * 0.025, 1 - y * 0.025, iron, 12)
      g.taper(u, h + 8 + a * 2, z, 0.36, 0.83, 0.83, soot, 12)
    }
    for (const side of [-1, 1])
      for (let y = 4.5; y < 6; y += 0.56) g.box(x, y, z + side * (hz + 0.23), hx * 2, 0.36, 0.4, 0x613929)
  } else {
    // Broken slate hip roof, chimney and exposed rafters.
    const a: [number, number, number] = [x - hx * 0.72, h + 2, z],
      d: [number, number, number] = [x + hx * 0.62, h + 2, z]
    for (const s of [-1, 1]) {
      g.face(0x483a39, [[x - hx, h, z + s * hz], [x + hx, h, z + s * hz], d, a])
      g.face(iron, [[x + s * hx, h, z - hz], [x + s * hx, h, z + hz], s < 0 ? a : d])
    }
    g.box(x + 1, h + 1.6, z, 0.74, 3.2, 0.83, brick)
    g.box(x + 1, h + 3.2, z, 0.95, 0.23, 1, iron)
  }
}

function prop(g: Scenery, b: Obstacle, i: number) {
  const { x, z, hx, hz, kind } = b
  const h = kind === 'boiler' ? 2 : b.height
  if (kind === 'house' || kind === 'works') return building(g, b, i)
  if (kind === 'well') {
    for (const [y, v, r, t, c] of [
      [0, 0.32, 1.5, 1.5, iron],
      [0.32, 0.68, 1.32, 1.45, 0x847463],
      [1, 0.15, 1.5, 1.5, trim],
      [1.15, 0.06, 1.31, 1.31, soot],
      [1.21, 1.45, 0.53, 0.27, 0x776551],
      [2.66, 0.35, 0.47, 0.94, trim],
      [3.01, 0.14, 0.97, 0.97, iron],
      [3.15, 0.65, 0.31, 0.06, amber],
    ])
      g.taper(x, y, z, v, r, t, c, 12)
    return
  }
  const cargo = kind === 'freight'
  const color = cargo ? (i % 2 ? 0xa64a2e : 0x485858) : kind === 'hall' ? 0x93806a : brick
  g.box(x, h / 2, z, hx * 2, h, hz * 2, color)
  for (const y of [0.16, h - 0.16]) g.box(x, y, z, hx * 2 + 0.14, 0.26, hz * 2 + 0.14, iron)
  for (const s of [-1, 1]) {
    if (cargo) {
      for (let u = -hx + 0.12; u < hx; u += 0.34)
        g.box(x + u, h / 2, z + s * hz, 0.094, h - 0.32, 0.11, color)
      for (let u = -hz + 0.12; u < hz; u += 0.34)
        g.box(x + s * hx, h / 2, z + u, 0.11, h - 0.32, 0.094, color)
    } else {
      for (let y = 0.6; y < h; y += 0.42) {
        const u = Math.sin(i + y * 5) * 0.8
        g.box(x + u * hx, y, z + s * hz, Math.min(0.55, hx), 0.18, 0.05, 0x624638)
        g.box(x + s * hx, y, z + u * hz, 0.05, 0.18, Math.min(0.55, hz), 0x624638)
      }
      for (const t of [-1, 1]) g.box(x + s * (hx - 0.1), h / 2, z + t * (hz - 0.1), 0.37, h, 0.37, 0x5d5149)
      for (let u = -hx + 0.2; u < hx; u += 0.46)
        g.box(x + u, h, z + s * (hz - 0.14), 0.44, 0.2 + Math.abs(Math.sin(u * 4)) * 0.74, 0.29, color)
    }
  }
}

export function buildCity(scene: Scene, paint: ShaderMaterial) {
  // Static batches share one shader, but each street block can be culled separately.
  const chunks = new Map<string, Scenery>()
  function sector(x: number, z: number) {
    const key = Math.floor(x / 16) + '/' + Math.floor(z / 16)
    if (!chunks.has(key)) chunks.set(key, new Scenery())
    return chunks.get(key)!
  }
  BLOCKS.forEach((b, i) => prop(sector(b.x, b.z), b, i))
  for (const w of TERRACES) {
    const g = sector(w.left, w.near)
    for (const z of [w.near, w.far]) {
      const l = w.left,
        r = w.right,
        h = w.height
      g.face(0x72594a, [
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
    g.box(x, y, z, 0.32, 0.49, 0.35, amber)
    g.box(x, y + 0.35, z, 0.64, 0.12, 0.57, soot)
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
  // Boiler manifold on the factory side of the eastern barricade.
  for (const b of BLOCKS.filter((b) => b.kind === 'boiler'))
    for (const x of [b.x - 0.9, b.x, b.x + 0.9]) {
      const g = sector(x, b.z)
      g.taper(x, 2, b.z, 1, 0.41, 0.41, iron, 10)
      g.taper(x, 3, b.z, 0.22, 0.41, 0.18, 0xa46738, 10)
      g.taper(x, 2.5, b.z, 0.12, 0.45, 0.45, trim, 10)
    }

  // Torn trusses leave the market and the walk-through tenement open to the camera.
  for (const x of [-6.7, 5.7])
    for (const z of [4, 11.8]) sector(x, z).beam([x, 5, z], [x * 0.45, 6.6, z], 0.23, iron)
  for (const x of [-23.7, -20.3]) sector(x, 0).beam([x, 4, 0], [-22, 5.3, 1], 0.18, iron)
  // Perimeter retaining walls and distant roof silhouettes.
  for (const side of [-1, 1]) {
    for (const across of [true, false]) {
      const end = across ? HALF_Z : HALF_X
      for (let u = -end + 4; u < end; u += 8) {
        const x = across ? side * (HALF_X + 1) : u,
          z = across ? u : side * (HALF_Z + 1),
          g = sector(x, z)
        g.box(x, 1.25, z, across ? 2 : 8, 2.5, across ? 8 : 2, 0x584d46)
        g.box(x, 2.47, z, across ? 2 : 8, 0.22, across ? 8 : 2, iron)
        const h = 10 + 6 * Math.sin(u * 13 + side) + 3 * Math.cos(u)
        const a = across ? x + side * 7 : x,
          b = across ? z : z + side * 7
        g.box(a, h / 2, b, 7.8, h, 7.8, 0x52484a)
        g.box(a, h, b, 8, 0.35, 8, iron)
        for (let y = 2; y < h; y += 2.6)
          for (let k = -2; k <= 2; k += 2)
            g.box(
              across ? a - side * 3.92 : a + k,
              y,
              across ? b + k : b - side * 3.92,
              across ? 0.1 : 1,
              1.42,
              across ? 1 : 0.1,
              (k + y + u) % 9 === 0 ? amber : soot,
            )
      }
    }
  }
  for (const [key, g] of chunks) g.finish(scene, paint, 'Aschenstadt ' + key).freezeWorldMatrix()
}
