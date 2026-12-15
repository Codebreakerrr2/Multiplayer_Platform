import { terminal, townFront } from './outskirts'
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
  terminal(sector, halos)
  const grille = new Scenery()
  for (const s of [-1, 1]) {
    grille.beam([gateX - 0.15, 0.42, 3.88 * s], [gateX - 0.15, 3.8, 0], 0.22, bronze)
    grille.beam([gateX - 0.15, 5.72, 3.88 * s], [gateX - 0.15, 2.2, 0], 0.22, bronze)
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
    townFront(m, x, z, hx, hz, h, i, halos)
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
  return (run: Run | undefined, tick: number) => {
    const t = run ? (run.opened ? Math.max(0, Math.min(1, (tick - run.opened) / openingTicks)) : 0) : 1
    door.position.y = 8 * t * t * (3 - 2 * t)
    door.setEnabled(t < 1)
  }
}

export function stations(sector: Batch, halos: Halos) {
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
}
