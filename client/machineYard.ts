import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder'
import { HZ } from '../shared/game'
import { fixtures } from '../shared/valley'
import { arcZone, type Run } from '../shared/survival'
import { Scenery } from './scenery'
import type { Halos } from './halos'
import { wire } from './outskirts'
const iron = 0x302d30,
  steel = 0x66544a,
  gold = 0xffbb60,
  blue = 0x4deaff,
  oak = 0x694332
type P = [number, number, number]
export function machineYard(scene: Scene, paint: ShaderMaterial, halos: Halos) {
  const { generator, ammo, forge, fence, bell } = fixtures
  const power = new Scenery(),
    yard = new Scenery()
  function plinth(g: Scenery, o: typeof generator) {
    const { x, z, hx, hz } = o
    g.box(x, 0.13, z, 2 * hx, 0.26, 2 * hz, iron)
    for (const s of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        const u = x + i * hx * 0.253,
          v = z + s * hz
        g.beam([u - 0.055, 0.053, v], [u + 0.055, 0.203, v], 0.085, i % 2 ? 0xc88937 : steel)
      }
    }
  }
  const supply = new Scenery()
  plinth(supply, ammo)
  for (const x of [ammo.x - 0.94, ammo.x, ammo.x + 0.94]) {
    supply.box(x, 1.66, ammo.z, 0.62, 0.074, 0.11, gold)
    supply.box(x, 1.65, ammo.z + 0.46, 0.49, 0.063, 0.071, gold)
  }
  halos.add(ammo.x, 0.92, ammo.z + 0.8, 'cyan')
  supply.finish(scene, paint, 'Depotleuchten').freezeWorldMatrix()
  plinth(yard, generator)
  plinth(yard, forge)
  plinth(yard, fence)
  for (const o of [generator, forge, fence]) {
    const { x, z, hx, hz } = o
    const y = o === forge ? 2.89 : o === fence ? 2.18 : 1.75
    for (const s of [-1, 1]) {
      const u = x + s * (hx - 0.17)
      yard.taper(u, 0.25, z, y, 0.115, 0.096, iron, 9)
      for (let i = 0; i < 5; i++) yard.taper(u, y - 0.29 + i * 0.11, z, 0.067, 0.166, 0.152, steel, 10)
      power.taper(u, y + 0.19, z, 0.175, 0.1, 0.118, blue, 10)
      for (const side of [-1, 1]) power.box(x, 0.285, z + side * hz, hx * 1.72, 0.067, 0.1, blue)
    }
    yard.beam([x - hx * 0.82, y + 0.38, z], [x + hx * 0.82, y + 0.38, z], 0.095, iron)
  }
  // Copper rune wheel surrounding the armature.
  for (let i = 0; i < 28; i++) {
    const at = (k: number, r: number): P => [
      forge.x + r * Math.cos((k * Math.PI) / 14),
      2.69 + r * Math.sin((k * Math.PI) / 14),
      forge.z - 0.23,
    ]
    yard.beam(at(i, 1.44), at(i + 1, 1.44), 0.27, steel)
    power.beam(at(i, 1.27), at(i + 1, 1.27), 0.075, blue)
    if (i % 2 === 0) yard.beam(at(i, 1.33), at(i, 1.57), 0.158, iron)
  }
  for (const s of [-1, 1]) {
    power.beam([forge.x, 3.8, forge.z - 0.38], [forge.x + s * 0.55, 3.12, forge.z - 0.38], 0.096, blue)
    power.beam([forge.x, 2.44, forge.z - 0.38], [forge.x + s * 0.55, 3.12, forge.z - 0.38], 0.096, blue)
  }
  for (const x of [generator.x, forge.x])
    wire(yard, [x, 0.28, 0.35 - 60], [x + 3, 0.14, 0.56 - 60], 0.07, 0.086)
  yard.taper(fence.x, 0.24, fence.z, 1.84, 0.49, 0.24, iron, 12)
  for (let i = 0; i < 9; i++) yard.taper(fence.x, 0.78 + 0.134 * i, fence.z, 0.074, 0.39, 0.45, steel, 12)
  for (let i = 0; i < 5; i++)
    yard.taper(
      fence.x,
      2 + i * 0.11,
      fence.z,
      0.13,
      0.53 - Math.abs(2 - i) * 0.084,
      0.53 - Math.abs(i - 2) * 0.084,
      iron,
      16,
    )
  // Broken caution stripes enclose the exact gameplay radius.
  const active = new Scenery()
  for (let i = 0; i < 72; i++) {
    const at = (k: number, y: number): P => [
      arcZone.x + arcZone.radius * Math.sin((k * Math.PI) / 36),
      y,
      arcZone.z + arcZone.radius * Math.cos((k * Math.PI) / 36),
    ]
    yard.beam(at(i, 0.033), at(i + 0.68, 0.033), 0.107, i % 2 ? 0xd39b4e : iron)
    active.beam(at(i, 0.108), at(i + 1, 0.108), 0.107, blue)
  }
  yard.finish(scene, paint, 'Umspannhof').freezeWorldMatrix()
  const live = power.finish(scene, paint, 'Runenstrom'),
    field = active.finish(scene, paint, 'Lichtbogen')
  const frame = new Scenery()
  const { x, z } = bell
  for (const s of [-1, 1]) {
    const u = x + s * 1.04
    frame.box(u, 1.91, z, 0.29, 3.82, 0.38, oak)
    for (const h of [0.3, 0.84, 3.16, 3.64]) frame.box(u, h, z, 0.35, 0.151, 0.42, iron)
    for (const j of [-1, 1]) frame.beam([u, 0.12, z + j * 0.62], [u, 1.35, z], 0.2, oak)
    frame.beam([u, 2.61, z], [x + s * 0.21, 3.65, z], 0.16, oak)
    frame.box(u, 3.98, z, 0.13, 0.37, 0.13, gold)
    halos.add(u, 3.95, z)
  }
  frame.box(x, 3.71, z, 2.84, 0.28, 0.42, oak)
  frame.taper(x, 3.26, z, 0.47, 0.128, 0.13, iron, 9)
  frame.taper(x, 0, z, 0.17, 1.26, 1.19, iron, 14, 0.91)
  frame.finish(scene, paint, 'Richterstuhl').freezeWorldMatrix()
  const lines = Array.from({ length: 14 }, () => Array.from({ length: 13 }, () => Vector3.Zero()))
  const arcs = CreateLineSystem('Entladung', { lines, updatable: true }, scene)
  arcs.color = new Color3(0.42, 0.93, 1)
  arcs.isPickable = false
  let prev = -1
  return (run: Run | undefined, tick: number) => {
    live.setEnabled(!!run?.powered)
    const on = !!run?.arc && tick - run.arc.start < arcZone.duration * HZ
    field.setEnabled(on)
    arcs.setEnabled(on)
    const step = Math.floor(tick / 2)
    if (!on || step === prev) return
    prev = step
    lines.forEach((line, i) => {
      const a = i * 2.4 + step * 0.27
      const r = arcZone.radius * (0.66 + 0.34 * Math.sin(i + step))
      line.forEach((v, j) => {
        const t = j / 12,
          d = 0.32 * Math.sin(t * Math.PI),
          k = step * 34 + j * 45 + i * 7
        v.set(
          fence.x + Math.sin(a) * r * t + d * Math.sin(k),
          2.58 * (1 - t) + d * Math.cos(k * 11),
          fence.z + (arcZone.z - fence.z + Math.cos(a) * r) * t + d * Math.sin(k * 14),
        )
      })
    })
    CreateLineSystem('Entladung', { lines, instance: arcs }, scene)
  }
}
