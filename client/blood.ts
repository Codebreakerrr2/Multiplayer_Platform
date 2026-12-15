import type { CrewHit } from './crewMotion'
import type { Trails } from './ribbons'

type Spray = { hit: CrewHit; age: number }
const drops = Array.from({ length: 18 }, (_, i) => ({
  spread: Math.sin(i * 4.137),
  speed: 2.2 + 3.45 * ((i * 0.61803) % 1),
  rise: 0.6 + 2.35 * Math.cos(i * 2.39),
  width: 0.035 + 0.034 * ((i * 0.75488) % 1),
  color: [0x960c1d, 0xd72532, 0x720819, 0xb11225][i % 4],
}))

// Particle paths are sampled from event time. No random state, per-drop
// meshes or timers survive a round. Local +Z follows the server impulse.
export class Blood {
  private sprays: Spray[] = []

  hit = (hit: CrewHit) => {
    if (!hit.kill && hit.source !== 'katana') return
    if (this.sprays.length >= 32) this.sprays.shift()
    this.sprays.push({ hit, age: 0 })
  }

  reset() {
    this.sprays.length = 0
  }

  draw(lines: Pick<Trails, 'origin' | 'point' | 'groundY' | 'stain'>, dt: number) {
    for (let n = this.sprays.length - 1; n >= 0; n--) {
      const spray = this.sprays[n]
      const { hit } = spray
      const t = spray.age + Math.min(dt, 0.02)
      spray.age += dt
      const duration = hit.kill ? 2.45 : 0.51
      if (t >= duration) {
        this.sprays.splice(n, 1)
        continue
      }
      const radial = hit.source === 'collapse'
      const wall = hit.source === 'wall'
      const scale = hit.kill ? 1 : hit.blade?.step === 1 ? 0.82 : 0.92
      const count = hit.kill ? 18 : hit.blade?.step === 1 ? 9 : 12
      lines.origin({ x: hit.x, y: hit.y + 1.09, z: hit.z }, hit.yaw + (wall ? Math.PI : 0))
      const fade = Math.min(1, (duration - t) * 5)
      const drag = Math.exp(-2.2 * t)
      const travel = (1 - drag) / 2.2
      const tail = Math.min(0.14, t + 0.085) * Math.exp(-4 * t) + 0.02
      for (let i = 0; i < count; i++) {
        if (t > 1.75 && i >= 7) break
        const d = drops[(i + hit.enemy * 5) % drops.length]
        const angle = radial ? i * 2.4 : d.spread * (wall ? 1.42 : 0.76)
        const speed = d.speed * scale * (radial ? 1.45 : 1)
        const vx = Math.sin(angle) * speed,
          vz = Math.cos(angle) * speed
        const vy = d.rise + (hit.blade?.step === 2 ? 0.88 : 0)
        const r = d.width * scale
        // Drag shortens the initial streak into a falling droplet.
        const x = vx * travel,
          z = vz * travel,
          y = vy * t - 8 * t * t
        if (y <= lines.groundY(x, z)) {
          if (!hit.kill || i >= 7) continue
          const floor = lines.groundY(x, z)
          const impact = (vy + Math.sqrt(Math.max(0, vy * vy - 32 * floor))) / 16
          const reach = (1 - Math.exp(-2.2 * impact)) / 2.2
          lines.stain(vx * reach, vz * reach, r * (i === 0 ? 3.5 : 1.23), 0x570b17, 0.85 * fade)
          if (i === 0) {
            lines.stain(vx * reach + r * 2, vz * reach - r * 1.6, r * 2.15, 0x4c0913, 0.78 * fade)
            lines.stain(vx * reach - r * 3.1, vz * reach + r * 2.1, r * 1.28, 0x670e19, 0.78 * fade)
          }
          continue
        }
        const dx = vx * drag * tail,
          dy = (vy - 16 * t) * tail,
          dz = vz * drag * tail
        const alpha = fade * Math.min(1, Math.max(0, (radial ? 1.45 : 0.85) - t) * 5)
        // The soft-edged ribbon mode has no emissive white core.
        lines.point(x - dx, y - dy, z - dz, 0, d.color, 0, true)
        lines.point(x - dx * 0.36, y - dy * 0.36, z - dz * 0.36, r * 0.63, d.color, alpha, true)
        lines.point(x, y, z, r, d.color, alpha, true)
        lines.point(x + dx * 0.2, y + dy * 0.2, z + dz * 0.2, 0, d.color, 0, true)
      }
    }
  }
}
