import { acidSpills } from './acidSpills'
import type { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { ACID_RADIUS, ACID_LIFE, acidPoint, groundAt, type Snapshot } from '../shared/game'

export function hazards(scene: Scene) {
  function paint(hex: string, alpha = 1) {
    const mat = new StandardMaterial(hex, scene)
    mat.disableLighting = true
    mat.emissiveColor = Color3.FromHexString(hex)
    mat.alpha = alpha
    return mat
  }
  const spills = acidSpills(scene)
  const panel = document.createElement('div')
  panel.id = 'judge'
  panel.hidden = true
  const title = document.createElement('strong'),
    caption = document.createElement('span'),
    bar = document.createElement('div')
  title.textContent = 'EISENRICHTER'
  panel.append(title, caption, bar)
  document.getElementById('hud')!.append(panel)
  const bile = paint('#d7ff48'),
    rim = paint('#b6ed35', 0.86)
  const seed = CreateSphere('droplet', { segments: 5, diameter: 2 }, scene)
  const hoop = CreateTorus('warning', { diameter: 2, thickness: 0.035, tessellation: 64 }, scene)
  for (const m of [seed, hoop]) {
    m.setEnabled(false)
    m.isPickable = false
  }
  const beads: (typeof seed)[] = [],
    rings: (typeof hoop)[] = []
  let dots = 0,
    lines = 0
  function mark(ring: boolean, x: number, y: number, z: number, r: number, h: number, mat: StandardMaterial) {
    const list = ring ? rings : beads,
      i = ring ? lines++ : dots++
    const mesh = (list[i] ??= (ring ? hoop : seed).clone('hazard'))
    mesh.rotation.setAll(0)
    mesh.setEnabled(true)
    mesh.material = mat
    mesh.position.set(x, y, z)
    mesh.scaling.set(r, h, r)
    return mesh
  }
  function finish() {
    for (let i = dots; i < beads.length; i++) beads[i].setEnabled(false)
    for (let i = lines; i < rings.length; i++) rings[i].setEnabled(false)
  }
  return {
    reset() {
      spills.reset()
      panel.hidden = true
      dots = lines = 0
      finish()
    },
    update(s: Snapshot, tick: number) {
      dots = lines = 0
      const judge = s.enemies.find((e) => e.kind === 'hammerBoss' && !e.storm)
      panel.hidden = !judge
      if (judge) {
        title.textContent = judge.fang ? 'REISSZAHN  �  FROSTWACHT' : 'EISENRICHTER'
        const e = judge
        const exposed = (e.exposedUntil ?? 0) > tick
        const msg = exposed ? 'VERWUNDBAR' : ''
        if (caption.textContent !== msg) caption.textContent = msg
        bar.style.transform = 'scaleX(' + e.hp / e.maxHp! + ')'
        bar.style.background = exposed ? '#ffd386' : e.fang ? '#61dbff' : '#ee633b'
      }
      for (const e of s.enemies) {
        if (e.kind !== 'spitter' || !e.aim) continue
        const u = Math.min(1, (tick - e.attackStart!) / e.attackTicks!)
        const x = e.x + Math.sin(e.yaw) * 0.54,
          z = e.z + Math.cos(e.yaw) * 0.54
        mark(false, x, e.y + 1.68 + u * 0.36, z, 0.07 + u * 0.18, 0.08 + u * 0.16, bile)
        mark(true, e.aim.x, e.aim.y + 0.055, e.aim.z, ACID_RADIUS, 1, rim)
        mark(true, e.aim.x, e.aim.y + 0.056, e.aim.z, ACID_RADIUS * (1 - u), 0.8, rim)
      }
      spills.update(s, tick)
      for (const a of s.acid ?? []) {
        const age = tick - a.start - a.duration
        const { x, y, z } = a.to
        if (age < 0) {
          for (let j = 0; j < 7; j++) {
            const q = acidPoint(a, tick - j * 0.54),
              r = 0.22 - j * 0.029
            mark(false, q.x, q.y + 0.075, q.z, r, r, j === 0 ? bile : rim)
          }
          mark(true, x, y + 0.05, z, ACID_RADIUS, 1, rim)
          continue
        }
        const radius = ACID_RADIUS * Math.min(1, Math.max(0, ACID_LIFE - age) / 7)
        // Ballistic droplets escape the perimeter; their stains are purely cosmetic.
        for (let j = 0; j < 24; j++) {
          const seed = a.start * 0.76 + j * 2.39996
          const t = Math.min(1, age / (9 + (j % 8)))
          const d = radius * (0.72 + 0.68 * ((j * 0.618) % 1)) * t
          const u = x + Math.sin(seed) * d,
            v = z + Math.cos(seed) * d
          const ground = groundAt(u, v)
          if (Math.abs(ground - y) > 0.18) continue
          const r = 0.038 + 0.076 * ((j * 0.37) % 1)
          const drop = mark(
            false,
            u,
            ground + 0.036 + t * (1 - t) * (1.7 + (j % 5) * 0.53),
            v,
            r,
            t < 1 ? r * 1.35 : 0.016,
            t < 1 ? bile : rim,
          )
          drop.rotation.y = seed
          drop.scaling.z = r * (t < 1 ? 1 : 1.75)
        }
        for (let j = 0; j < 18; j++) {
          const t = (age / 22 + j * 0.381966) % 1,
            d = radius * Math.min(1, age / 8) * (0.21 + 0.59 * ((j * 0.73) % 1))
          const u = x + Math.sin(j * 4) * d,
            v = z + Math.cos(j * 4) * d
          if (Math.abs(groundAt(u, v) - y) > 0.23) continue
          const r = 0.022 + 0.086 * (1 - t)
          mark(false, u, y + 0.066 + t * (age < 10 ? 0.85 : 0.22), v, r, r, j % 3 ? rim : bile)
        }
      }
      finish()
    },
  }
}
