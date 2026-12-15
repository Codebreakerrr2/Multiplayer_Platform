import { verdicts } from '../shared/crew'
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
  const fire = paint('#ff713c', 0.94),
    warning = paint('#ff502a', 0.19),
    spark = paint('#ffd585')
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
      const judge = s.enemies.find((e) => e.kind === 'hammerBoss')
      panel.hidden = !judge
      if (judge) {
        const e = judge,
          mode = e.verdict,
          exposed = (e.exposedUntil ?? 0) > tick
        const msg = exposed
          ? 'VERWUNDBAR'
          : e.attacking && mode
            ? { slam: 'BODENSCHLAG', sweep: 'SCHWUNG', rush: 'STURM' }[mode]
            : ''
        if (caption.textContent !== msg) caption.textContent = msg
        bar.style.transform = 'scaleX(' + e.hp / e.maxHp! + ')'
        bar.style.background = exposed ? '#ffd386' : '#ee633b'
        if (mode && e.aim) {
          const spec = verdicts[mode],
            r = spec.radius
          const u = Math.min(1, Math.max(0, (tick - e.attackStart!) / spec.windup))
          const age = tick - (e.impactTick ?? -100)
          if (mode === 'slam' && e.attacking) {
            const { x, y, z } = e.aim
            mark(false, x, y + 0.033, z, r, 0.026, warning)
            mark(true, x, y + 0.07, z, r, 1, fire)
            mark(true, x, y + 0.071, z, r * u, 1, spark)
          } else if (mode === 'slam' && age >= 0 && age < 14) {
            const { x, y, z } = e.aim
            mark(true, x, y + 0.11, z, r * Math.sqrt(age / 14), 2, fire)
            for (let j = 0; j < 23; j++) {
              const d = r * (age / 14) ** 0.64,
                h = 0.05 + 0.85 * Math.sin((age * Math.PI) / 14)
              mark(
                false,
                x + d * Math.sin(j * 2.4),
                y + h * (0.37 + (j % 5) / 6),
                z + d * Math.cos(j * 2.4),
                0.065,
                0.16,
                j % 2 ? spark : fire,
              )
            }
          } else if (mode === 'sweep' && (e.attacking || age < 7)) {
            for (let i = 0; i < 39; i++) {
              const a = e.yaw + (i / 38 - 0.5) * 3.44
              const d = e.attacking ? r : r * 0.86
              mark(
                false,
                e.x + Math.sin(a) * d,
                e.y + (e.attacking ? 0.09 : 1.04),
                e.z + Math.cos(a) * d,
                0.12,
                0.064,
                e.attacking && i > 38 * u ? fire : spark,
              )
            }
          } else if (mode === 'rush' && e.attacking) {
            const length = Math.hypot(e.x - e.aim.x, e.z - e.aim.z)
            for (const sign of [-1, 1])
              for (let i = 0; i < length; i += 0.42) {
                const x = e.x + Math.sin(e.yaw) * i + sign * r * Math.cos(e.yaw)
                const z = e.z + Math.cos(e.yaw) * i - sign * r * Math.sin(e.yaw)
                mark(false, x, groundAt(x, z) + 0.07, z, 0.093, 0.055, i < length * u ? spark : fire)
              }
          }
        }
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
