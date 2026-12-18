import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Scenery } from './scenery'
import { platform as z0, frostX as X, fortBuildings, fortArchitecture } from '../shared/valley'
import { busX } from '../shared/coach'
import type { Run } from '../shared/survival'
import { HZ } from '../shared/game'

const iron = 0x202935,
  stone = 0x526074,
  snow = 0xd4e7f2,
  brass = 0xb58a55,
  amber = 0xffb865,
  blue = 0x4deaff
type P = [number, number, number]
function coach() {
  const g = new Scenery(),
    red = 0x973b26,
    cream = 0xead6ac
  g.box(0, 0.01, 0, 10, 0.12, 3.55, iron)
  g.box(0, 3.06, 0, 10.18, 0.19, 3.69, cream)
  g.box(0, 3.23, 0, 8.9, 0.18, 2.96, iron)
  g.box(-4.96, 0.68, 0, 0.15, 1.34, 3.53, red)
  g.box(-4.65, 1.12, 0, 0.55, 0.17, 3.4, iron)
  g.box(-5.09, 0.22, 0, 0.22, 0.21, 3.64, iron)
  for (let i = -5; i <= 5; i++) g.box(-5.06, 0.7, 0.14 * i, 0.07, 0.5, 0.073, iron)
  for (const s of [-1, 1]) {
    const z = s * 1.73
    g.box(0, 0.68, z, 10, 1.23, 0.12, red)
    g.box(0, 1.15, z, 10, 0.32, 0.16, cream)
    g.box(0, 2.81, z, 10, 0.36, 0.15, red)
    g.box(0, 2.61, z, 10, 0.05, 0.19, brass)
    g.box(0, 2.7, s * 0.64, 9.7, 0.056, 0.055, brass)
    g.box(-5.07, 0.82, s * 1.23, 0.08, 0.28, 0.46, amber)
    g.box(4.95, 1.38, s * 1.26, 0.14, 2.76, 0.99, red)
    g.box(5.05, 2.01, s * 1.25, 0.075, 1.09, 0.73, iron)
    g.box(5.1, 2.01, s * 1.25, 0.04, 0.94, 0.62, 0x354960)
    g.box(5.06, 0.31, s * 1.25, 0.18, 0.21, 1, iron)
    for (const y of [0.64, 0.87, 2.72]) g.box(5.07, y, s * 1.46, 0.08, 0.105, 0.32, amber)
    for (let j = 0; j < 4; j++) g.box(5.05, 1.09 + j * 0.076, s * 1.21, 0.05, 0.033, 0.47, iron)
    g.box(5.04, 1.53, s * 0.76, 0.05, 2.85, 0.05, blue)
    for (let i = 0; i <= 8; i++) g.box(-4.94 + i * 1.235, 2, z, 0.111, 1.51, 0.13, iron)
    for (let i = 0; i < 6; i++) {
      const x = -3.3 + i * 1.38
      g.box(x, 0.55, s * 1.16, 0.83, 0.21, 0.87, 0x346065)
      g.box(x + 0.37, 1.01, s * 1.16, 0.17, 1.02, 0.87, 0x234348)
      g.box(x + 0.37, 1.56, s * 1.16, 0.17, 0.08, 0.89, brass)
      g.box(x, 0.29, s * 1.16, 0.31, 0.52, 0.33, iron)
      if (i % 2 === 0) g.box(x + 0.47, 1.39, s * 0.68, 0.055, 2.71, 0.055, brass)
    }
    for (const x of [-3.32, 3.22]) {
      for (let j = 0; j < 20; j++) {
        const a = (j * Math.PI) / 10,
          b = a + Math.PI / 10
        for (const [r, c] of [
          [0.63, 0x11151c],
          [0.36, 0x747976],
          [0.18, iron],
        ]) {
          const y = 0.6,
            k = z + s * (0.25 - r * 0.22)
          g.face(c, [
            [x, y, k],
            [x + r * Math.cos(a), y + r * Math.sin(a), k],
            [x + r * Math.cos(b), y + r * Math.sin(b), k],
          ])
        }
      }
    }
  }
  for (let i = -4; i <= 4; i += 2) g.box(i, 2.94, 0, 0.95, 0.05, 0.23, amber)
  g.box(-4.97, 2.81, 0, 0.15, 0.36, 3.54, red)
  g.box(-4.97, 2, 0, 0.08, 1.63, 0.085, iron)
  return g
}
function fortress() {
  const g = new Scenery()
  g.box(X, -0.23, z0, 70, 0.44, 70, 0x9cadbe)
  for (const b of fortBuildings) {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      g.taper(
        b.x + Math.cos(a) * b.hx,
        -0.03,
        b.z + Math.sin(a) * b.hz,
        0.32 + 0.14 * Math.cos(i * 3),
        1.8,
        0.22,
        snow,
        12,
      )
    }
  }
  for (const [i, b] of fortArchitecture.entries()) {
    const { x, z, hx, hz, height: h } = b
    const w = hx * 2,
      d = hz * 2
    if (i >= fortBuildings.length + 4) {
      g.box(x, h / 2, z, w, h, d, iron)
      g.box(x, h, z, w + 0.25, 0.22, d + 0.25, snow)
      for (const y of [0.23, h - 0.38]) g.box(x, y, z, w + 0.11, 0.16, d + 0.11, brass)
      continue
    }
    if (i >= fortBuildings.length && x > X + 30) {
      for (const s of [-1, 1]) g.box(x, h / 2, z + s * 18, w, h, 28, stone)
      g.box(x, 7, z, w, 4, 8, stone)
      continue
    }
    const tower = i >= 5 && i < 9
    if (tower) {
      g.taper(x, 0, z, h, 2.32, 2.08, stone, 8)
      for (const y of [1, 11, 14, 16]) g.taper(x, y, z, 0.35, 2.29, 2.48, iron, 8)
      g.taper(x, h, z, 6, 2.92, 0.1, snow, 8)
      for (let j = 0; j < 8; j++)
        g.box(x + 2.06 * Math.sin(j * 0.7854), 13, z + 2.06 * Math.cos(j * 0.7854), 0.28, 1.67, 0.24, amber)
      continue
    }
    g.box(x, h / 2, z, w, h, d, stone)
    for (const y of [0.61, h * 0.57, h - 0.4]) g.box(x, y, z, w + 0.39, 0.34, d + 0.39, iron)
    g.box(x, h, z, w + 0.55, 0.31, d + 0.55, snow)
    if (i >= fortBuildings.length) {
      const n = Math.max(w, d) / 2
      for (let k = 0; k < n; k++) {
        const cx = x + (w > d ? 2 * k + 1 - hx : 0),
          cz = z + (d > w ? 2 * k + 1 - hz : 0)
        g.box(cx, h + 0.61, cz, 1.14, 1.15, 1.14, stone)
        g.box(cx, h + 1.23, cz, 1.28, 0.17, 1.28, snow)
      }
      continue
    }
    for (const s of [-1, 1]) {
      const edge = z + s * (hz + 0.23)
      g.face(stone, [
        [x - hx, h, edge],
        [x, h + 6, edge],
        [x + hx, h, edge],
      ])
      g.face(snow, [
        [x, h + 6.32, z - hz - 0.8],
        [x, h + 6.32, z + hz + 0.8],
        [x + s * (hx + 0.9), h, z + hz + 0.8],
        [x + s * (hx + 0.9), h, z - hz - 0.8],
      ])
      g.beam([x, h + 6.2, edge], [x + s * (hx + 0.88), h, edge], 0.44, iron)
      for (let j = -hx + 1; j < hx; j += 2) {
        g.box(x + j, h * 0.36, edge, 0.41, h * 0.75, 0.6, 0x424c5c)
        g.box(x + j, h * 0.76, edge, 0.88, 2.63, 0.13, iron)
        g.box(x + j, h * 0.76, edge + s * 0.09, 0.53, 2.29, 0.1, i === 0 ? blue : amber)
        g.box(x + j, h * 0.76, edge + s * 0.18, 0.83, 0.14, 0.12, iron)
      }
    }
  }
  // Vaults open into the sheltered western arcade.
  for (const z of [-10, -3, 4]) {
    const at = (a: number, r: number): P => [X - 13, 2.55 + Math.sin(a) * r, z + 3.5 + Math.cos(a) * r]
    for (let j = 0; j < 16; j++) {
      const a = (j * Math.PI) / 16,
        b = a + Math.PI / 16
      g.beam(at(a, 2.94), at(b, 2.94), 0.87, j % 2 ? stone : 0x75849a)
    }
    g.box(X - 16.5, 5.98, z + 3.5, 8, 0.49, 7, snow)
    g.box(X - 19.8, 2.55, z + 3.5, 0.6, 2, 0.48, amber)
  }
  for (let j = -11; j <= 12; j++) g.box(X - 12.5, 6.8, z0 + j, 0.084, 1.36, 0.083, iron)
  g.box(X - 12.5, 7.44, z0, 0.17, 0.13, 24, iron)
  // Pointed entrance, rose window and buttresses.
  for (const s of [-1, 1]) {
    g.box(X + s * 2, 2.62, z0 + 19.36, 4, 5.24, 0.46, 0x35252a)
    g.beam([X + s * 4, 5, z0 + 19], [X, 8.2, z0 + 19], 0.65, iron)
    g.box(X + s * 4, 2.56, z0 + 19, 0.71, 5.12, 0.73, iron)
    g.box(X + s * 5, 3.81, z0 + 19, 0.46, 1.2, 0.46, amber)
  }
  for (let j = 0; j < 24; j++) {
    const at = (i: number, r: number): P => [
      X + Math.cos((i * Math.PI) / 12) * r,
      15.46 + Math.sin((i * Math.PI) / 12) * r,
      z0 + 19.44,
    ]
    g.face(j % 2 ? blue : 0x286689, [at(j, 0), at(j, 1.67), at(j + 1, 1.67)])
    g.beam(at(j, 1.73), at(j + 1, 1.73), 0.23, iron)
  }
  return g
}
export function frostPass(scene: Scene, paint: ShaderMaterial) {
  const road = new Scenery(),
    gate = new Scenery()
  road.box(-127, -0.19, z0, 207, 0.38, 9, 0x383c46)
  for (let i = 0; i < 41; i++) {
    const x = -26 - i * 5
    road.box(x, 0.023, z0, 2.44, 0.031, 0.12, brass)
    for (const s of [-1, 1]) {
      road.box(x, 0.48, z0 + s * 4.33, 5, 0.24, 0.21, iron)
      road.box(x, 0.42, z0 + s * 4.33, 0.16, 0.91, 0.16, stone)
      road.box(x, 0.97, z0 + s * 4.33, 0.15, 0.18, 0.17, amber)
      const h = 10 + 7 * Math.sin(i * 4 + s)
      road.taper(x, -4, z0 + s * 15, h + 4, 10, 3, stone, 7)
      road.taper(x, h, z0 + s * 15, h * 0.63, 3.01, 0.04, snow, 7)
    }
  }
  for (let j = 0; j < 36; j++) {
    const x = X + 61 * Math.cos(j * 2.4),
      z = z0 + 61 * Math.sin(j * 2.4),
      h = 19 + (j % 7) * 4
    // Keep the entire footprint of each peak outside the pass, including the shoulders.
    if (x + 18 > X + 24 && Math.abs(z - z0) < 18 + 5) continue
    road.taper(x, -6, z, h, 18, 6, stone, 7)
    road.taper(x, h - 6, z, h * 0.45, 6, 0.02, snow, 7)
  }
  for (const s of [-1, 1]) road.box(-24, 4, z0 + s * 4.52, 1.63, 8, 1.2, iron)
  road.box(-24, 7.6, z0, 1.64, 1.32, 10, stone)
  for (let i = 0; i < 14; i++) gate.box(-24, 0.25 + i * 0.5, z0, 0.32, 0.47, 8, iron)
  for (const s of [-1, 1]) gate.beam([-23.76, 1, z0 + s * 3.6], [-23.76, 5.6, z0 - s * 3.6], 0.18, amber)
  road.finish(scene, paint, 'Frostpass').freezeWorldMatrix()
  const shutter = gate.finish(scene, paint, 'Westtor'),
    bus = coach().finish(scene, paint, 'Nachtbus')
  const portcullis = new Scenery()
  for (let i = -9; i <= 9; i++) portcullis.box(X + 30, 2.5, z0 + i * 0.43, 0.21, 5, 0.15, iron)
  for (const y of [0.42, 2.7, 4.7]) portcullis.box(X + 30, y, z0, 0.3, 0.2, 8.1, brass)
  const eastGate = portcullis.finish(scene, paint, 'Fallgitter')
  const door = new Scenery()
  door.box(5, 1.41, 0, 0.09, 2.8, 1.53, iron)
  door.box(4.93, 1.88, 0, 0.06, 1.16, 1.3, 0x354960)
  const rear = door.finish(scene, paint, 'Hecktür')
  let fort: ReturnType<Scenery['finish']> | undefined
  return (run: Run | undefined, tick: number) => {
    const ride = run?.bus
    shutter.position.y = ride ? Math.min(8, Math.max(0, ((tick - ride.arrival) * 8) / HZ)) : 0
    eastGate.setEnabled((run?.wave ?? 0) > 5)
    rear.setEnabled(!!ride?.departure)
    if (ride?.departure) rear.position.set(busX(ride, tick), 0, z0)
    bus.setEnabled(!!ride)
    if (ride) bus.position.set(busX(ride, tick), 0, z0)
    if ((ride || (run?.wave ?? 0) > 5) && !fort) fort = fortress().finish(scene, paint, 'Frostwacht')
  }
}
