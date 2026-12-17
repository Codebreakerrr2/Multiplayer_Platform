import type { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreatePolyhedron } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Trails } from './ribbons'
import { distance, type Snapshot, type LootKind, type Point } from '../shared/game'

const tones = { heal: 0x61ffc0, ammo: 0xffbc53, spark: 0x66cdff, rune: 0xdb87ff }
export const lootName = {
  heal: 'Heilpack',
  ammo: 'Munitionskiste',
  spark: 'Kraftfunke',
  rune: 'Runensplitter',
}
export function emergence(scene: Scene) {
  const dirt = new Trails(scene, true),
    light = new Trails(scene)
  const materials = new Map<number, StandardMaterial>()
  function paint(rgb: number) {
    let m = materials.get(rgb)
    if (!m) {
      m = new StandardMaterial('Fundstück', scene)
      m.diffuseColor = Color3.FromInts(rgb >> 16, (rgb >> 8) & 255, rgb & 255)
      m.emissiveColor = m.diffuseColor.scale(rgb === 0x222531 ? 0.32 : 0.93)
      materials.set(rgb, m)
    }
    return m
  }
  const pools: Record<LootKind, TransformNode[]> = { heal: [], ammo: [], spark: [], rune: [] }
  function build(kind: LootKind) {
    const node = new TransformNode(kind, scene)
    const tone = tones[kind]
    function box(
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      depth: number,
      color = tone,
    ) {
      const m = CreateBox(kind, { width, height, depth }, scene)
      m.material = paint(color)
      m.parent = node
      m.position.set(x, y, z)
      m.isPickable = false
      return m
    }
    if (kind === 'ammo' || kind === 'heal') {
      box(0, 0, 0, 0.62, 0.4, 0.36, 0x222531)
      box(0, 0.17, 0, 0.65, 0.065, 0.38)
      box(0, 0.26, 0, 0.23, 0.09, 0.07, 0x546072)
      for (const sign of [-1, 1]) {
        box(0.26 * sign, -0.018, 0, 0.042, 0.32, 0.38, 0x536273)
        if (kind === 'heal') {
          box(0, -0.015, 0.19 * sign, 0.25, 0.07, 0.02)
          box(0, -0.015, 0.19 * sign, 0.07, 0.25, 0.02)
        } else for (let j = -1; j <= 1; j++) box(j * 0.108, -0.016, 0.19 * sign, 0.059, 0.19, 0.02)
      }
    } else {
      const gem = CreatePolyhedron(kind, { type: 1, size: 0.21 }, scene)
      gem.parent = node
      gem.material = paint(tone)
      gem.scaling.y = 1.64
      gem.isPickable = false
      if (kind === 'rune')
        for (const i of [-1, 1])
          for (const j of [-1, 1]) box(0.17 * i, 0.21 * j, 0, 0.045, 0.58, 0.045).rotation.z = i * j * 0.67
      else for (const i of [-1, 1]) box(i * 0.09, i * 0.23, 0, 0.087, 0.43, 0.09).rotation.z = -0.62
    }
    return node
  }
  const used = { heal: 0, ammo: 0, spark: 0, rune: 0 }
  function reset() {
    for (const pool of Object.values(pools)) for (const n of pool) n.setEnabled(false)
    for (const f of [dirt, light]) {
      f.begin()
      f.finish()
    }
  }
  function update(s: Snapshot, tick: number, eye: Point) {
    const t = tick / 30
    dirt.begin()
    light.begin()
    let detailed = 0
    for (const e of s.enemies) {
      const r = e.rise
      if (!r || tick < r.start) continue
      const u = Math.min(1, (tick - r.start) / (r.end - r.start)),
        fade = Math.min(1, (1 - u) * 5)
      const size =
        (e.kind === 'hammerBoss' ? 1.65 : e.kind === 'heavy' ? 1.26 : 1) * Math.min(1, 0.32 + u * 4)
      const soil = r.surface === 'soil',
        dust = soil ? 0xad7851 : r.surface === 'road' ? 0x777481 : 0xbcbab1
      dirt.origin(e, e.id * 2.39)
      light.origin(e)
      dirt.stain(0, 0, 0.49 * size, soil ? 0x402419 : 0x13121b, fade)
      if (distance(eye, e) > 26 || detailed++ >= 8) continue
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + e.id,
          dx = Math.sin(a),
          dz = Math.cos(a)
        if (!soil)
          for (let k = 0; k < 6; k++) {
            const rad = (0.22 + k * 0.22) * size,
              off = Math.sin(i + k * 7.7) * 0.115
            dirt.surface(
              dx * rad + dz * off,
              0.03,
              dz * rad - dx * off,
              k === 0 || k === 5 ? 0 : (6 - k) * 0.009,
              0x090811,
              fade,
            )
          }
        const v = Math.max(0, Math.min(1, (u - (i % 3) * 0.18) * 2.1))
        const rad = (0.3 + v * (0.59 + 0.08 * i)) * size
        const y = 0.035 + v * (1 - v) * (1.2 + 0.22 * i) * size
        dirt.point(dx * rad, y - 0.056, dz * rad, 0, dust, 0)
        dirt.point(dx * rad, y, dz * rad, 0.065 * size, dust, fade, true)
        dirt.point(dx * rad + 0.055, y + 0.075, dz * rad, 0, dust, 0)
        light.puff(dx * rad, 0.15 + v * 0.78, dz * rad, (0.21 + 0.46 * v) * size, dust, 0.4 * (1 - v) * fade)
      }
    }
    used.heal = used.ammo = used.spark = used.rune = 0
    for (const item of s.run?.loot ?? []) {
      const kind = item.kind,
        pool = pools[kind],
        index = used[kind]++
      const node = (pool[index] ??= build(kind))
      node.setEnabled(true)
      const a = t * 2 + item.id,
        h = 0.52 + 0.064 * Math.sin(a * 1.7)
      node.position.set(item.x, item.y + h, item.z)
      node.rotation.y = a * 0.68
      node.scaling.setAll(Math.min(1, (item.expires - tick) / 12))
      const color = tones[kind]
      light.origin(item)
      light.puff(0, h, 0, 0.65, color, 0.26)
      light.spark(0, 0, 0, 0, 1.3, 0, 0.064, color, 0.5)
      for (let i = 0; i < 6; i++)
        light.spark(
          Math.sin(i + a) * 0.34,
          (i * 0.17 + t * 0.62) % 1.1,
          Math.cos(i + a) * 0.34,
          0,
          0.12,
          0,
          0.022,
          color,
          0.85,
        )
    }
    for (const kind of Object.keys(used) as LootKind[])
      for (let i = used[kind]; i < pools[kind].length; i++) pools[kind][i].setEnabled(false)
    for (const p of s.players) {
      const v = (tick - Math.max(p.healedAt ?? -100, p.pickup?.tick ?? -100)) / 29
      if (v < 0 || v >= 1) continue
      const color = (p.healedAt ?? -1) >= (p.pickup?.tick ?? -1) ? tones.heal : tones[p.pickup!.kind]
      light.origin(p)
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4 + v * 2,
          x = Math.sin(a) * 0.64,
          z = Math.cos(a) * 0.64,
          y = 0.19 + v * 1.92 + (i % 3) * 0.19
        light.spark(x, y, z, 0, 0.32, 0, 0.052, color, 1 - v)
        light.spark(x - 0.11, y + 0.21, z, 0.22, 0, 0, 0.048, color, 1 - v)
      }
    }
    dirt.finish()
    light.finish()
  }
  return { reset, update }
}
