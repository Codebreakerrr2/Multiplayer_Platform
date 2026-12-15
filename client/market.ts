import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { market } from '../shared/level'
import { gateX, offers, openingTicks, type Run } from '../shared/survival'
import { Scenery } from './scenery'
import type { Halos } from './halos'

const bronze = 0xb4804b,
  iron = 0x28252b,
  ash = 0x50494a,
  stone = 0x877768,
  gold = 0xffbb60,
  jade = 0xaaffc0
type Batch = (x: number, z: number) => Scenery

export function marketWard(scene: Scene, paint: ShaderMaterial, sector: Batch, halos: Halos) {
  const g = sector(gateX, 0)
  const grille = new Scenery()
  for (const s of [-1, 1]) {
    const z = s * 16
    g.box(gateX, 3.8, z, 1.2, 7.6, 24, ash)
    for (const y of [0.5, 6.9, 7.6]) g.box(gateX, y, z, 1.56, 0.31, 24, stone)
    for (let n = 0; n < 12; n++) {
      const u = s * (5 + 2 * n)
      g.box(gateX, 8.05, u, 1.3, 1, 1.02, ash)
      if (n % 3 === 0) {
        g.box(gateX, 3.6, u, 2.1, 7.2, 1.04, iron)
        g.box(gateX, 6.82, u, 2.5, 0.4, 1.4, stone)
      }
    }
    g.box(gateX, 5, s * 4.85, 3, 10, 1.8, ash)
    for (const y of [0.6, 4.7, 8.6, 9.7]) g.box(gateX, y, 4.85 * s, 3.35, 0.35, 2.12, stone)
    g.taper(gateX, 10, s * 4.85, 3.8, 1.7, 0.08, iron, 8)
    for (const f of [-1, 1]) {
      const x = gateX + f * 1.6
      g.box(x, 6.65, 4.85 * s, 0.1, 3.25, 1.13, 0x812d27)
      g.beam([x + f * 0.08, 6.8, 4.5 * s], [x + f * 0.08, 5.9, 4.85 * s], 0.078, bronze)
      g.beam([x + f * 0.08, 6.8, 5.2 * s], [x + f * 0.08, 5.9, 4.85 * s], 0.078, bronze)
      g.taper(x, 2.55, 4.85 * s, 0.5, 0.16, 0.43, iron)
      g.taper(x, 3.05, 4.85 * s, 0.78, 0.27, 0.03, gold)
      halos.add(x, 3.4, 4.85 * s)
    }
    grille.beam([gateX - 0.15, 0.42, 3.88 * s], [gateX - 0.15, 3.8, 0], 0.22, bronze)
    grille.beam([gateX - 0.15, 5.72, 3.88 * s], [gateX - 0.15, 2.2, 0], 0.22, bronze)
  }
  g.box(gateX, 8.12, 0, 2.1, 2.65, 8.2, ash)
  for (let i = 0; i < 17; i++) {
    const a = (i * Math.PI) / 17,
      b = ((i + 1) * Math.PI) / 17
    const y = 4.2 + 3.16 * Math.sin((a + b) / 2)
    g.box(gateX, (8.1 + y) / 2, 4 * Math.cos((a + b) / 2), 1.9, 8.1 - y, 0.76, ash)
    for (const f of [-1, 1])
      g.beam(
        [gateX + 1.08 * f, 4.2 + 3.16 * Math.sin(a), 4 * Math.cos(a)],
        [gateX + 1.08 * f, 4.2 + 3.16 * Math.sin(b), 4 * Math.cos(b)],
        0.5,
        i % 2 ? stone : bronze,
      )
  }
  for (let i = -8; i <= 8; i++) {
    grille.box(gateX, 3.95, i * 0.47, 0.25, 7.3, 0.14, iron)
    grille.taper(gateX, 0, i * 0.47, 0.57, 0.01, 0.17, bronze, 5)
  }
  for (const y of [0.65, 2.97, 5.61, 7.18]) grille.box(gateX, y, 0, 0.32, 0.2, 8, iron)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      b = a + Math.PI / 4
    grille.beam(
      [gateX - 0.34, 3 + Math.sin(a) * 0.78, Math.cos(a) * 0.78],
      [gateX - 0.34, 3 + Math.sin(b) * 0.78, Math.cos(b) * 0.78],
      0.11,
      gold,
    )
  }
  const door = grille.finish(scene, paint, 'Fallgitter · Altstadt')
  for (const [i, b] of market.slice(2, 8).entries()) {
    const { x, z, hx, hz, height: h } = b,
      m = sector(x, z)
    const plaster = [0x895347, 0x978064, 0x69565a, 0x57716e, 0x805047, 0x847464][i]
    const r = hx + 0.45,
      d = hz + 0.45
    m.box(x, h / 2, z, hx * 2, h, hz * 2, plaster)
    m.box(x, 1.48, z, hx * 2 + 0.08, 2.96, hz * 2 + 0.08, ash)
    for (const y of [0.43, 3.02, h - 3, h]) m.box(x, y, z, 2 * r - 0.4, 0.24, 2 * d - 0.4, iron)
    for (const sign of [-1, 1]) {
      m.face(0x342d35, [
        [x - r, h, z + sign * d],
        [x + r, h, z + sign * d],
        [x + r, h + 3.5, z],
        [x - r, h + 3.5, z],
      ])
      m.face(plaster, [
        [x + sign * hx, h, z - d],
        [x + sign * hx, h, z + d],
        [x + sign * hx, h + 3.5, z],
      ])
      m.beam([x - r, h, z + d * sign], [x + r, h, z + d * sign], 0.23, bronze)
      for (const across of [false, true]) {
        const len = across ? hz : hx
        const part = (u: number, y: number, v: number, w: number, k: number, t: number, c: number) =>
          across
            ? m.box(x + sign * (hx + v), y, z + u, t, k, w, c)
            : m.box(x + u, y, z + sign * (hz + v), w, k, t, c)
        const n = Math.max(2, Math.round(len * 0.82))
        for (let j = 0; j < n; j++) {
          const u = ((j + 0.5) * 2 * len) / n - len
          part(u - len / n, h / 2, 0.095, 0.16, h, 0.21, iron)
          for (const y of [1.67, h - 1.6, ...(h > 9 ? [4.65] : [])]) {
            const lit = (j + i + Math.round(y) + sign) % 3 === 0
            part(u, y, 0.08, 1.32, 1.86, 0.18, iron)
            part(u, y, 0.19, 0.95, 1.52, 0.07, lit ? gold : 0x241e26)
            part(u, y, 0.24, 0.1, 1.61, 0.12, ash)
            part(u, y + 0.19, 0.24, 1.03, 0.095, 0.12, ash)
            part(u, y - 0.92, 0.25, 1.48, 0.16, 0.48, stone)
          }
        }
        if (!across && sign * z < 0) {
          for (let j = 0; j < 12; j++) {
            const u = ((j - 5.5) * len) / 6
            part(u, 3.04, 0.78, len / 6, 0.14, 1.62, j % 2 ? 0xa38d6e : 0x7f3531)
            part(u, 2.82, 1.56, len / 6, 0.39, 0.09, j % 2 ? 0x967f63 : 0x642923)
          }
        }
      }
    }
    m.box(x + hx * 0.47, h + 2.7, z + 0.7, 0.88, 4.2, 0.95, ash)
    m.box(x + hx * 0.47, h + 4.8, z + 0.7, 1.15, 0.28, 1.14, iron)
  }
  // Tiered fountain on the square, canvas stalls and the raised southern gallery.
  const f = sector(70, 0)
  for (const [y, h, r, t, c] of [
    [0, 0.36, 2.35, 2.21, stone],
    [0.36, 0.41, 2.05, 2.24, ash],
    [0.77, 0.1, 2.22, 2.2, 0x427674],
    [0.85, 1.2, 0.54, 0.27, bronze],
    [2.05, 0.42, 0.4, 1.2, stone],
    [2.47, 0.18, 1.23, 1.21, bronze],
    [2.65, 1.42, 0.27, 0.028, jade],
  ])
    f.taper(70, y, 0, h, r, t, c)
  halos.add(70, 3.1, 0, true)
  for (const b of market.slice(9, 11)) {
    const { x, z } = b,
      m = sector(x, z)
    m.box(x, 0.57, z, 3, 1.14, 2, 0x654331)
    for (const s of [-1, 1])
      for (const t of [-1, 1]) m.box(x + s * 1.39, 1.39, z + t * 0.9, 0.12, 2.78, 0.12, iron)
    for (let i = -3; i <= 3; i++)
      for (const s of [-1, 1]) {
        const a = x + i * 0.5
        m.face(i % 2 ? 0x914435 : 0xbba789, [
          [a - 0.25, 3, z],
          [a + 0.25, 3, z],
          [a + 0.25, 2.5, z + 1.32 * s],
          [a - 0.25, 2.5, z + 1.32 * s],
        ])
      }
    for (const t of [-1, 0, 1]) m.box(x + t, 1.34, z, 0.86, 0.46, 1.13, 0x91663f)
  }
  for (const item of [offers.shotgun, offers.heart]) {
    const { x, z } = item,
      m = sector(x, z),
      heart = item === offers.heart,
      c = heart ? jade : gold
    for (const [y, h, r, t] of [
      [0, 0.24, 0.86, 0.75],
      [0.24, 0.53, 0.6, 0.44],
      [0.77, 0.16, 0.69, 0.66],
      [0.93, 1.15, 0.41, 0.41],
      [2.08, 0.24, 0.58, 0.42],
    ])
      m.taper(x, y, z, h, r, t, iron, 8)
    for (const y of [0.26, 0.82, 2.14]) m.taper(x, y, z, 0.086, 0.64, 0.64, bronze, 8)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      m.box(x + 0.414 * Math.cos(a), 1.49, z + 0.414 * Math.sin(a), 0.096, 0.93, 0.096, c)
    }
    if (heart) {
      for (const side of [-1, 1]) {
        m.taper(x, 2.88, z + side * 0.24, 0.25, 0.3, 0.22, c, 8)
        m.beam([x, 2.91, z + side * 0.33], [x, 2.5, z], 0.33, c)
      }
      m.taper(x, 2.32, z, 0.55, 0.01, 0.46, c, 8)
    } else {
      for (const sign of [-1, 1]) m.beam([x, 2.31, z - 0.36 * sign], [x, 3.24, z + 0.42 * sign], 0.125, c)
      m.box(x, 2.74, z, 0.15, 0.115, 0.81, bronze)
    }
    halos.add(x, 2.75, z, heart)
  }
  return (run: Run | undefined, tick: number) => {
    const t = run ? (run.opened ? Math.max(0, Math.min(1, (tick - run.opened) / openingTicks)) : 0) : 1
    door.position.y = 8 * t * t * (3 - 2 * t)
    door.setEnabled(t < 1)
  }
}
