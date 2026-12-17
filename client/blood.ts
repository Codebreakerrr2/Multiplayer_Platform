import type { CrewHit } from './crewMotion'
import type { Trails } from './ribbons'

type Brush = Pick<Trails, 'origin' | 'point' | 'groundY' | 'stain'>
type Spray = { hit: CrewHit; age: number }
const drops = Array.from({ length: 38 }, (_, i) => ({
  spread: Math.sin(i * 4.137),
  speed: 2.3 + 5.4 * ((i * 0.61803) % 1),
  rise: 1.14 + 3.26 * Math.cos(i * 2.39),
  width: 0.038 + 0.055 * ((i * 0.75488) % 1),
  color: [0xb00919, 0xee1b26, 0x850618, 0xd81021][i % 4],
}))

// A sheet of liquid stretches in the first few frames, then tears into
// narrow curved streamers. Each strip tapers to zero at both ends.
function jets(lines: Brush, hit: CrewHit, t: number, scale: number) {
  const u = t / (hit.kill ? 0.39 : 0.27)
  if (u >= 1) return
  const radial = hit.source === 'collapse'
  const count = radial ? 9 : hit.kill ? 6 : 3
  const seed = hit.enemy * 2.39
  const sweep = hit.blade?.step === 2 || hit.source === 'cut' ? 0.49 : hit.blade?.step === 3 ? -0.32 : 0.12
  for (let i = 0; i < count; i++) {
    const angle = radial ? i * 2.4 + seed : i === 1 ? Math.PI + 0.32 : 0.83 * Math.sin(i * 2.5 + seed)
    const length = scale * (i === 0 ? 2.45 : 1.55 + 0.5 * Math.sin(i * 4.4 + seed)) * (radial ? 1.32 : 1)
    const lift = sweep + 0.46 * Math.cos(i * 2.17 + seed)
    const reach = length * (1 - (1 - u) ** 3)
    const start = u * u * 0.94
    for (let j = 0; j <= 9; j++) {
      const v = j / 9,
        k = start + (1 - start) * v
      const d = k * reach
      const x = Math.sin(angle) * d + 0.14 * Math.sin(k * 4 + i) * k
      const z = Math.cos(angle) * d
      const y = lift * d + 0.22 * Math.sin(k * Math.PI) - 5 * t * t * k
      const width =
        j === 0 || j === 9
          ? 0
          : scale *
            (i === 0 ? 0.165 : 0.095) *
            Math.sin(v * Math.PI) ** 0.64 *
            (1 - u) ** 0.68 *
            (1 + 0.3 * Math.sin(j * 4 + seed + i))
      lines.point(
        x,
        Math.max(y, lines.groundY(x, z) + 0.03),
        z,
        width,
        i % 2 ? 0xa10719 : 0xe11423,
        1 - u * u,
        true,
      )
    }
  }
}

// Particle paths are sampled from event time. No random state, per-drop
// meshes or timers survive a round. Local +Z follows the server impulse.
export class Blood {
  private sprays: Spray[] = []

  hit = (hit: CrewHit) => {
    if (!hit.kill && !hit.zone && hit.source !== 'katana') return
    if (this.sprays.length >= 32) this.sprays.shift()
    this.sprays.push({ hit, age: 0 })
  }

  reset() {
    this.sprays.length = 0
  }

  draw(lines: Brush, dt: number) {
    for (let n = this.sprays.length - 1; n >= 0; n--) {
      const spray = this.sprays[n]
      const { hit } = spray
      const t = spray.age + Math.min(dt, 0.02)
      spray.age += dt
      const duration = hit.kill ? 6.5 : 0.72
      if (t >= duration) {
        this.sprays.splice(n, 1)
        continue
      }
      const radial = hit.source === 'collapse'
      const wall = hit.source === 'wall'
      const scale = hit.kill ? 1 : hit.blade?.step === 1 ? 0.82 : 0.92
      const count = hit.kill ? 38 : hit.blade?.step === 1 ? 17 : 23
      lines.origin(hit.impact ?? { x: hit.x, y: hit.y + 1.09, z: hit.z }, hit.yaw + (wall ? Math.PI : 0))
      const fade = Math.min(1, (duration - t) * (hit.kill ? 0.85 : 5))
      jets(lines, hit, t, scale)
      // Let the central stain spread only after the fall from the actual
      // contact height. Keep a dark wet edge and smaller satellite spots.
      const landed = t - Math.sqrt(Math.max(0, -lines.groundY(0, 0)) / 8)
      if (hit.kill && landed > 0) {
        const radius = (0.39 + 0.08 * Math.sin(hit.enemy * 5)) * (1 - Math.exp(-5 * landed))
        lines.stain(0, 0.12, radius, 0x6f0713, fade * 0.92)
        lines.stain(radius * 0.72, 0.11 + radius * 0.52, radius * 0.67, 0x85091a, fade * 0.84)
        lines.stain(-radius * 0.9, 0.15 - radius * 0.52, radius * 0.47, 0x570516, fade * 0.9)
      }
      const drag = Math.exp(-2.2 * t)
      const travel = (1 - drag) / 2.2
      const tail = Math.min(0.14, t + 0.055) * Math.exp(-5 * t) + 0.02
      for (let i = 0; i < count; i++) {
        if (t > 1.75 && i >= 12) break
        const d = drops[(i + hit.enemy * 5) % drops.length]
        const angle = radial
          ? i * 2.4 + hit.enemy
          : d.spread * (wall ? 1.42 : 0.83) + 0.21 * Math.sin(hit.enemy * 5 + i)
        const speed = d.speed * scale * (radial ? 1.33 : 1)
        const vx = Math.sin(angle) * speed,
          vz = Math.cos(angle) * speed
        const vy = d.rise + (hit.blade?.step === 5 ? 2.3 : hit.blade?.step === 2 ? 0.88 : 0)
        const r = d.width * scale
        // Drag shortens the initial streak into a falling droplet.
        const x = vx * travel,
          z = vz * travel,
          y = vy * t - 8 * t * t
        if (y <= lines.groundY(x, z)) {
          if (!hit.kill || i >= 12) continue
          const floor = lines.groundY(x, z)
          const impact = (vy + Math.sqrt(Math.max(0, vy * vy - 32 * floor))) / 16
          const reach = (1 - Math.exp(-2.2 * impact)) / 2.2
          const splash = t - impact
          if (splash < 0) continue
          if (splash < 0.2 && i % 2 === 0) {
            const h = splash * (1.9 - 9.5 * splash)
            const a = vx * reach + vx * splash * 0.17,
              b = vz * reach + vz * splash * 0.17
            lines.point(a, floor + 0.01, b, 0, d.color, 0, true)
            lines.point(a, floor + h, b, r * 0.62, d.color, fade, true)
            lines.point(a, floor + h + 0.06, b, 0, d.color, 0, true)
          }
          lines.stain(vx * reach, vz * reach, r * (i === 0 ? 3.1 : 1.38), 0x8e0b17, 0.9 * fade)
          if (i === 0) {
            lines.stain(vx * reach + r * 2, vz * reach - r * 1.6, r * 2.15, 0x4c0913, 0.78 * fade)
            lines.stain(vx * reach - r * 3.1, vz * reach + r * 2.1, r * 1.28, 0x670e19, 0.78 * fade)
          }
          continue
        }
        const stretch = Math.max(
          (r * 1.6) / Math.hypot(speed * drag, vy - 16 * t),
          tail * (i % 3 === 0 ? 1 : 0.54),
        )
        const dx = vx * drag * stretch,
          dy = (vy - 16 * t) * stretch,
          dz = vz * drag * stretch
        const alpha = fade * Math.min(1, Math.max(0, (radial ? 1.45 : 0.85) - t) * 5)
        // A rounded leading bead with a tapered wake.
        lines.point(x - dx, y - dy, z - dz, 0, d.color, 0, true)
        lines.point(x - dx * 0.36, y - dy * 0.36, z - dz * 0.36, r * 0.63, d.color, alpha, true)
        lines.point(x, y, z, r, d.color, alpha, true)
        lines.point(x + dx * 0.19, y + dy * 0.19, z + dz * 0.19, r * 0.78, d.color, alpha, true)
        lines.point(x + dx * 0.34, y + dy * 0.34, z + dz * 0.34, 0, d.color, alpha, true)
      }
    }
  }
}
