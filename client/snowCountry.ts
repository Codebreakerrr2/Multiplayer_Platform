import { conifer } from './conifer'
import type { WinterFire } from './winterFire'
import { winterClutter } from './winterClutter'
import {
  frostX as X,
  platform as Z,
  winterRoads,
  fortWalls,
  winterStations,
  winterHouses,
  winterRocks,
} from '../shared/valley'
import type { Scenery } from './scenery'
const white = 0xcde1ed,
  iron = 0x202e41,
  slate = 0x485870,
  oak = 0x603e32,
  gold = 0xffb662,
  cyan = 0x4deaff
type V = [number, number, number]
// Bake proximity once per level, not per pixel. The shader breaks up the
// footprint in world space, so camera motion never shifts the snow pattern.
function snowCover(g: Scenery) {
  const width = 210,
    depth = 112,
    left = X - 179,
    bottom = Z - 85
  const packed = new Float32Array((width + 1) * (depth + 1)),
    shade = new Float32Array(packed.length)
  function stamp(
    field: Float32Array,
    x: number,
    z: number,
    hx: number,
    hz: number,
    value: (x: number, z: number) => number,
  ) {
    for (let j = Math.max(0, Math.floor(z - hz - bottom)); j <= Math.min(depth, z + hz - bottom); j++)
      for (let i = Math.max(0, Math.floor(x - hx - left)); i <= Math.min(width, x + hx - left); i++) {
        const k = j * (width + 1) + i
        field[k] = Math.max(field[k], value(left + i - x, bottom + j - z))
      }
  }
  for (const path of [
    ...winterRoads,
    [
      [24, 0],
      [1, 0],
      [0, 16],
    ],
    [
      [1, 0],
      [-4, -13],
      [-9, -17],
    ],
  ]) {
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        dx = path[i][0] - x,
        dz = path[i][1] - z
      stamp(packed, X + x + dx / 2, Z + z + dz / 2, Math.abs(dx) / 2 + 6, Math.abs(dz) / 2 + 6, (u, v) => {
        const t = Math.max(-0.5, Math.min(0.5, (u * dx + v * dz) / (dx * dx + dz * dz)))
        return 1 - Math.hypot(u - t * dx, v - t * dz) / 5.5
      })
    }
  }
  for (const b of fortWalls)
    stamp(shade, b.x, b.z, b.hx + 3, b.hz + 3, (u, v) =>
      Math.exp(-1.28 * Math.hypot(Math.max(0, Math.abs(u) - b.hx), Math.max(0, Math.abs(v) - b.hz))),
    )
  g.snowPatch(left, bottom, width, depth, packed, shade)
}
export function snowCountry(g: Scenery, fire: WinterFire) {
  snowCover(g)
  winterClutter(g, fire, (x, z, h) => conifer(g, x, z, h * 1.18, true, true))
  // Forested shoulders frame the valley, leaving the bus corridor clear.
  for (let i = 0; i < 108; i++) {
    const side = i % 2 ? 1 : -1
    const x = X + (i < 72 ? -182 + Math.floor(i / 2) * 6 : side === 1 ? 46 : -194),
      z = Z + (i < 72 ? (side === 1 ? 42 : -100) : -91 + Math.floor((i - 72) / 2) * 7)
    if (x > X + 28 && Math.abs(z - Z) < 22) continue
    const h = 14 + 9 * Math.sin(i * 37) + (i % 8)
    g.taper(x, -4, z, h + 4, 15, 5, slate, 7)
    g.taper(x, h, z, h * 0.64, 5, 0.15, white, 7)
    for (let j = 0; j < 3; j++) {
      const seed = i * 3 + j
      const along = j * 2 + Math.sin(seed * 17.82) * 1.3,
        inset = 12 + Math.cos(seed * 9.39) * 2.1
      conifer(
        g,
        i < 72 ? x + along : x - side * inset,
        i < 72 ? z - side * inset : z + along,
        7 + 3.1 * Math.sin(seed * 8.74) + j,
        true,
        false,
      )
    }
  }
  for (const [i, b] of winterRocks.entries()) {
    const { x, z, hx, hz, height: h } = b
    g.box(x, h * 0.24, z, 2 * hx, h * 0.48, hz * 2, slate)
    const n = Math.ceil(Math.max(hx, hz) / 2.3)
    for (let j = 0; j < n; j++) {
      const t = ((j + 0.5) / n) * 2 - 1,
        u = x + (hx > hz ? t * hx : 0),
        v = z + (hx > hz ? 0 : t * hz),
        a = h * (0.72 + 0.35 * Math.sin(j * 3.8 + i))
      g.taper(u, 0, v, a, Math.min(hz, 3.8), 2, 0x586982, 7, Math.min(hx, 4) / Math.min(hz, 3.8))
      g.taper(u, a, v, 1.6, 2.1, 0.55, white, 7)
      if (j % 2 === 0) conifer(g, u, v, a + 7, true, false)
    }
  }
  // Two distinct crossings over the blue ice seam.
  for (const b of [-20, -67]) {
    const z = Z + b
    for (let j = -15; j <= 15; j++)
      g.box(X - 92 + j * 0.49, 0.04, z, 0.46, 0.05, 9.9, j % 2 ? 0x594740 : 0x73594a)
    for (const s of [-1, 1]) {
      const v = z + s * 4.94
      for (let k = -8; k <= 8; k += 4) {
        const x = X - 92 + k
        g.box(x, 1, v, 0.36, 2, 0.36, iron)
        fire.bowl(g, x, 2.21, v, 0.375, 0.073)
        if (k < 8)
          for (let j = 0; j < 6; j++) {
            const f = (t: number): V => [x + t * 4, 1.5 - 0.55 * Math.sin(t * Math.PI), v]
            g.beam(f(j / 6), f((j + 1) / 6), 0.115, iron)
          }
      }
      if (b === -20) {
        for (const k of [-7, 7]) g.box(X - 92 + k, 3, v, 0.55, 6, 0.45, slate)
        g.beam([X - 100, 5.9, v], [X - 84, 5.9, v], 0.5, oak)
        g.face(white, [
          [X - 101, 6, v],
          [X - 83, 6, v],
          [X - 83, 8, z],
          [X - 101, 8, z],
        ])
      }
    }
  }
  for (const [i, b] of winterHouses.entries()) {
    const { x, z, hx: a, hz: d, height: h } = b
    const abbey = i >= 6 && i <= 8,
      hot = i === 15 || i === 16
    const wall = abbey ? 0x65738a : hot ? 0x49383b : [0x835849, 0x63463a, 0x795044][i % 3]
    const peak = h + (abbey ? 7 : 4)
    g.box(x, h / 2, z, a * 2, h, d * 2, wall)
    g.box(x, 0.57, z, a * 2 + 0.15, 1.14, d * 2 + 0.15, slate)
    for (const side of [-1, 1]) {
      const v = z + side * (d + 0.02),
        edge = x + side * a
      g.face(wall, [
        [x - a, h, v],
        [x + a, h, v],
        [x, peak, v],
      ])
      g.face(white, [
        [edge + side * 0.8, h - 0.22, z - d - 0.84],
        [edge + side * 0.8, h - 0.22, z + d + 0.84],
        [x, peak + 0.25, z + d + 0.84],
        [x, peak + 0.25, z - d - 0.84],
      ])
      for (const t of [-1, 1])
        g.beam(
          [edge + side * 0.8, h - 0.29, z + t * (d + 0.84)],
          [x, peak + 0.18, z + t * (d + 0.84)],
          0.32,
          iron,
        )
      g.box(x, 1.67, v, 2.1, 3.34, 0.27, iron)
      g.box(x, 3.45, v, 2.34, 0.22, 0.46, iron)
      for (const t of [-1, 1]) {
        g.box(x + t * (a - 0.16), h / 2, v, 0.35, h, 0.4, iron)
        g.beam([x + t * 1.25, 3.7, v], [x + t * (a - 0.24), h - 0.15, v], 0.22, iron)
      }
      for (let y = 2.3; y < h; y += 3.4) {
        for (const t of [-1, 1]) {
          const u = x + t * a * 0.6
          g.box(u, y, v, 1.55, 2, 0.19, iron)
          g.box(u, y, v, 1.24, 1.65, 0.21, abbey ? cyan : gold)
          g.box(u, y, v, 0.11, 1.76, 0.25, iron)
          g.box(u, y, v, 1.42, 0.12, 0.25, iron)
        }
        g.box(x, y + 1.24, v, 2 * a, 0.18, 0.24, iron)
        for (let j = -d + 2; j < d; j += 3) {
          g.box(edge, y, z + j, 0.2, 1.77, 1.35, iron)
          g.box(edge, y, z + j, 0.24, 1.46, 1.05, hot ? 0xff7d35 : gold)
          g.box(edge, y, z + j, 0.27, 1.53, 0.1, iron)
        }
      }
      for (let j = 0; j < 13; j++)
        g.taper(
          edge + side * 0.7,
          h - 0.95 - (j % 4) * 0.17,
          z - d + (j * d) / 6,
          0.74 + (j % 4) * 0.17,
          0.01,
          0.14,
          white,
          5,
        )
    }
    if (abbey) {
      g.taper(x, peak - 2, z, 7, 2.4, 0.08, iron, 8)
      g.taper(x, peak + 5, z, 1.7, 0.26, 0, cyan, 6)
    } else if (hot) {
      for (const s of [-1, 1]) {
        g.taper(x + s * 3, h, z, 9, 1.24, 0.85, iron, 10)
        for (let j = 0; j < 3; j++) g.taper(x + s * 3, h + 6 + j, z, 0.29, 1, 1, 0xff9634, 10)
      }
    } else g.box(x + a * 0.35, peak - 1, z + 1, 1.2, 4, 1.1, slate)
    if (i === 12) {
      const v = z - d - 0.98
      for (let k = 0; k < 4; k++) {
        const angle = (k * Math.PI) / 2 + 0.46
        const at = (r: number, w: number): V => [
          x + r * Math.cos(angle) - w * Math.sin(angle),
          9 + r * Math.sin(angle) + w * Math.cos(angle),
          v,
        ]
        g.beam(at(0, 0), at(8, 0), 0.32, oak)
        g.face(0xcaaa7e, [at(2, 0), at(2, 1), at(8, 1.8), at(8, 0)])
        for (let j = 2; j <= 8; j++) g.beam(at(j, 0), at(j, 1 + j * 0.1), 0.093, iron)
      }
    }
  }
  // A warm lantern and a timber arch mark each exit from the keep.
  for (const side of [-1, 1]) {
    g.box(X - 31, 3, Z - 22 + side * 4.1, 2.4, 6, 0.45, iron)
    g.box(X - 32.44, 2.28, Z - 22 + side * 4.1, 1, 0.21, 0.23, iron)
    fire.bowl(g, X - 32.86, 2.78, Z - 22 + side * 4.1, 0.52)
    g.box(X - 1 + side * 5, 3, Z - 31, 0.42, 6, 2.35, iron)
    g.box(X - 1 + side * 5, 2.28, Z - 32.44, 0.23, 0.21, 1, iron)
    fire.bowl(g, X - 1 + side * 5, 2.78, Z - 32.86, 0.52)
  }
  g.box(X - 31, 7, Z - 22, 2, 2, 8, slate)
  g.box(X - 1, 7, Z - 31, 10, 2, 2, slate)
  g.box(X - 31, 8.1, Z - 22, 2.4, 0.28, 8, white)
  g.box(X - 1, 8.1, Z - 31, 10, 0.28, 2.4, white)
  // Icebound quay with a moored longboat and rigging.
  for (let i = 0; i < 23; i++) g.box(X - 19 + i * 0.78, 0.02, Z - 78, 0.75, 0.07, 10, oak)
  for (const t of [-1, 1]) {
    const x = X - 16 + t * 2
    g.beam([x, 0.1, Z - 81], [x, 1.6, Z - 75], 0.32, iron)
    g.face(0x513933, [
      [x, 0.12, Z - 81],
      [x, 1.5, Z - 81],
      [x, 1.8, Z - 75],
      [x, 0.1, Z - 75],
    ])
  }
  g.box(X - 16, 4, Z - 78, 0.26, 8, 0.26, oak)
  g.face(0x973737, [
    [X - 16, 8, Z - 78],
    [X - 16, 2, Z - 78],
    [X - 16, 2, Z - 73],
  ])
  for (const [id, b] of Object.entries(winterStations)) {
    const { x, z } = b,
      col = id === 'heart' ? 0xaaffc0 : id === 'generator' ? cyan : gold
    g.taper(x, 0, z, 0.45, 1.16, 0.94, iron, 8)
    g.taper(x, 0.45, z, 1.1, 0.85, 0.85, oak, 8)
    for (const h of [0.48, 1.4]) g.taper(x, h, z, 0.1, 0.91, 0.91, col, 8)
    for (const s of [-1, 1]) g.box(x + s * 0.88, 1.55, z, 0.19, 3, 0.22, iron)
    g.box(x, 3, z, 2.12, 0.25, 0.5, white)
    if (id === 'heart') {
      for (const s of [-1, 1]) g.beam([x, 1.75, z], [x + s * 0.46, 2.35, z], 0.49, col)
    } else if (id === 'shotgun' || id === 'ammo') {
      for (let j = -1; j < 2; j++) {
        if (id === 'ammo') {
          g.taper(x + j * 0.43, 1.56, z, 0.69, 0.15, 0.15, gold, 8)
          g.taper(x + j * 0.43, 2.25, z, 0.3, 0.15, 0.02, gold, 8)
        } else {
          g.box(x, 2.2 + j * 0.39, z, 1.5, 0.15, 0.19, col)
          g.box(x - 0.28, 2.07 + j * 0.39, z, 0.17, 0.23, 0.17, col)
        }
      }
    } else if (id === 'forge') {
      g.box(x, 1.96, z, 0.6, 0.78, 0.62, iron)
      g.box(x, 2.37, z, 1.55, 0.36, 0.78, gold)
      g.taper(x, 1.55, z, 0.27, 0.68, 0.37, gold, 8)
    } else for (let j = 0; j < 6; j++) g.taper(x, 1.6 + j * 0.19, z, 0.11, 0.44, 0.44, cyan, 10)
  }
}
