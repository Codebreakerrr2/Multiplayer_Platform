import { winterProps, winterHouses } from '../shared/valley'
import type { Scenery } from './scenery'
type V = [number, number, number]
const snow = 0xdce9ee,
  oak = 0x875239,
  wood = 0xb17a4a,
  iron = 0x222539,
  stone = 0x526275,
  fire = 0xffaa44
export function winterClutter(g: Scenery, pine: (x: number, z: number, h: number) => void) {
  function crate(x: number, y: number, z: number) {
    g.box(x, y + 0.46, z, 0.96, 0.92, 0.95, oak)
    for (const s of [-1, 1]) {
      const v = z + s * 0.48
      for (const h of [0.09, 0.84]) g.box(x, y + h, z, 1.04, 0.13, 1.03, wood)
      g.beam([x - 0.43, y + 0.14, v], [x + 0.43, y + 0.79, v], 0.098, wood)
      g.box(x + s * 0.43, y + 0.46, z, 0.094, 0.92, 1.01, iron)
    }
    g.box(x, y + 0.96, z, 1.03, 0.09, 1, snow)
  }
  function cask(x: number, y: number, z: number) {
    g.taper(x, y, z, 0.59, 0.39, 0.5, oak, 10)
    g.taper(x, y + 0.59, z, 0.59, 0.5, 0.39, oak, 10)
    for (const h of [0.13, 0.6, 1.04])
      g.taper(x, y + h, z, 0.09, h === 0.6 ? 0.51 : 0.44, h === 0.6 ? 0.51 : 0.44, iron, 10)
    g.taper(x, y + 1.18, z, 0.09, 0.41, 0.35, snow, 10)
  }
  function lantern(x: number, y: number, z: number) {
    g.box(x, y, z, 0.31, 0.44, 0.31, fire)
    for (const s of [-1, 1]) g.box(x, y + s * 0.25, z, 0.4, 0.07, 0.4, iron)
    g.taper(x, y + 0.29, z, 0.2, 0.29, 0.05, iron, 4)
  }
  for (const [i, b] of winterProps.entries()) {
    const { x, z, kind } = b
    const shade = i % 2 ? 0x982e30 : 0x226172
    g.taper(x, 0.024, z, 0.015, b.hz * 1.29, b.hz * 1.27, 0x75889a, 9, b.hx / b.hz)
    switch (kind) {
      case 'pine':
        pine(x, z, 5.6 + (i % 4))
        break
      case 'cargo':
        crate(x - 1, 0, z)
        crate(x, 0, z)
        crate(x - 0.5, 1, z)
        cask(x + 1.04, 0, z)
        break
      case 'stall':
        for (const s of [-1, 1]) {
          g.box(x + s * 1.89, 1.45, z, 0.15, 2.9, 0.15, oak)
          g.beam([x + s * 1.89, 1.8, z], [x + s * 1.89, 2.38, z - 0.98], 0.11, wood)
        }
        g.box(x, 0.46, z, 3.98, 0.92, 1.47, oak)
        g.box(x, 0.95, z, 4.2, 0.15, 1.71, wood)
        for (let j = 0; j < 10; j++) {
          const u = x - 2.2 + j * 0.44,
            col = j % 2 ? shade : 0xd9bb8d
          for (const s of [-1, 1]) {
            const v = z + s * 1.24
            g.face(col, [
              [u, 3.15, z],
              [u + 0.44, 3.15, z],
              [u + 0.44, 2.47, v],
              [u, 2.47, v],
            ])
            g.face(col, [
              [u, 2.47, v],
              [u + 0.44, 2.47, v],
              [u + 0.44, 2.22, v],
              [u + 0.22, 2.09, v],
              [u, 2.22, v],
            ])
          }
          g.box(u + 0.22, 0.47, z, 0.037, 0.89, 1.49, iron)
        }
        g.box(x, 3.16, z, 4.47, 0.12, 0.33, snow)
        lantern(x - 1.6, 1.33, z)
        for (let k = 0; k < 3; k++) {
          const u = x - 1 + k * 1.13
          g.box(u, 1.11, z, 0.95, 0.18, 0.91, oak)
          for (let j = 0; j < 6; j++)
            g.taper(
              u + ((j % 3) - 1) * 0.27,
              1.18,
              z + (j < 3 ? -0.17 : 0.17),
              0.22,
              0.16,
              0.09,
              [0xb73624, 0xdf9137, 0x849953][k],
              6,
            )
        }
        break
      case 'cart':
        g.box(x, 0.64, z, 3.6, 0.18, 1.45, oak)
        for (const s of [-1, 1]) {
          const v = z + s * 0.89
          for (let j = 0; j < 3; j++) g.box(x, 0.82 + j * 0.22, z + s * 0.7, 3.61, 0.17, 0.1, wood)
          for (const u of [-1.56, 1.56]) g.box(x + u, 1, z + s * 0.74, 0.11, 0.86, 0.12, iron)
          for (const u of [-1.08, 1.08]) {
            const at = (j: number): V => [
              x + u + 0.58 * Math.cos((j * Math.PI) / 6),
              0.61 + 0.58 * Math.sin((j * Math.PI) / 6),
              v,
            ]
            for (let j = 0; j < 12; j++) {
              g.beam(at(j), at(j + 1), 0.115, iron)
              if (j % 2 === 0) g.beam(at(j), [x + u, 0.61, v], 0.062, wood)
            }
          }
        }
        crate(x - 0.99, 0.73, z)
        cask(x + 0.26, 0.73, z)
        lantern(x + 1.36, 1.53, z)
        break
      case 'pyre':
        g.taper(x, 0, z, 0.34, 0.78, 0.62, stone, 8)
        g.taper(x, 0.34, z, 0.65, 0.38, 0.55, iron, 8)
        g.taper(x, 0.99, z, 0.35, 0.55, 0.81, iron, 9)
        for (let j = 0; j < 8; j++) {
          const a = j * 2.4,
            u = x + Math.sin(a) * 0.46,
            v = z + Math.cos(a) * 0.46
          g.taper(u, 1.33, v, 0.46 + 0.45 * Math.sin(j * 5 + i), 0.24, 0.01, 0xff8822, 5)
          g.beam([u, 1.16, v], [x + Math.sin(a) * 0.8, 1.56, z + Math.cos(a) * 0.8], 0.07, iron)
        }
        g.taper(x, 1.32, z, 1.03, 0.38, 0.01, 0xffcf61, 6)
        break
      case 'timber':
        for (let j = 0; j < 3; j++)
          for (let k = 0; k < 3 - j; k++) {
            const y = 0.23 + j * 0.42,
              v = z + (k - 1 + j * 0.5) * 0.49
            g.beam([x - 1.8, y, v], [x + 1.8, y, v], 0.45, oak)
            for (const s of [-1, 1]) g.box(x + s * 1.81, y, v, 0.04, 0.34, 0.34, wood)
          }
        g.box(x, 1.34, z, 3.64, 0.13, 0.54, snow)
        break
      case 'grave':
        g.box(x, 0.18, z, 1.21, 0.36, 0.83, stone)
        g.box(x, 0.93, z, 0.77, 1.38, 0.42, stone)
        g.taper(x, 1.61, z, 0.38, 0.45, 0.16, snow, 6)
        for (const s of [-1, 1]) {
          g.box(x, 1.13, z + s * 0.22, 0.09, 0.74, 0.05, iron)
          g.box(x, 1.24, z + s * 0.22, 0.48, 0.085, 0.05, iron)
        }
        if (i % 3 === 0) lantern(x + 0.39, 0.6, z - 0.27)
    }
  }
  // Cloth pennants and lit doorways break up the long rows of façades.
  for (const [i, b] of winterHouses.entries())
    for (const s of [-1, 1]) {
      const x = b.x + s * (b.hx - 0.94),
        z = b.z + s * (b.hz + 0.29),
        y = b.height - 0.32
      g.box(x, y, z, 1.66, 0.13, 0.16, iron)
      g.face(i % 3 ? 0x862d35 : 0x185465, [
        [x - 0.64, y, z],
        [x + 0.64, y, z],
        [x + 0.64, y - 2.15, z],
        [x, y - 2.76, z],
        [x - 0.64, y - 2.15, z],
      ])
      const v = z + s * 0.03
      g.face(0xe4b970, [
        [x, y - 0.45, v],
        [x + 0.34, y - 1.28, v],
        [x, y - 2.1, v],
        [x - 0.34, y - 1.28, v],
      ])
      lantern(b.x + 1.48, 2.64, z)
    }
}
