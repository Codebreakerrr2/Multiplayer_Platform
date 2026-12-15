import type { Point } from '../shared/game'
import { armLength, cameraReach, framing, type Focus } from '../shared/camera'
export { armLength } from '../shared/camera'

export class Boom {
  private arm = 5
  private pulse = 0
  private rise = 0
  private rush = 0

  impact(amount: number) {
    this.pulse = Math.max(this.pulse, amount)
  }

  pose(p: Focus, yaw: number, pitch: number, sprint: boolean, dt: number, t: number) {
    const height = p.y ?? 0
    this.rise += (height - this.rise) * (1 - Math.exp(-14 * dt))
    this.rise = Math.min(height + 0.28, Math.max(height - 0.28, this.rise))
    this.rush += (Number(sprint) - this.rush) * (1 - Math.exp(-8 * dt))
    const target = armLength({ ...p, y: this.rise }, yaw, pitch, cameraReach(pitch, this.rush))
    this.arm = Math.min(target, this.arm + (target - this.arm) * (1 - Math.exp(-11 * dt)))
    const frame = framing(this.arm, pitch, this.rise - height)
    this.pulse *= Math.exp(-13 * dt)
    return {
      x: p.x - Math.sin(yaw) * this.arm,
      y: frame.y + this.rise,
      fov: 1.02 + 0.075 * this.rush,
      z: p.z - Math.cos(yaw) * this.arm,
      pitch: frame.pitch + Math.sin(t * 68) * this.pulse,
      roll: Math.sin(t * 51) * this.pulse * 0.55,
    }
  }
}

// Fade bodies between the camera and hero, with a soft edge so enemies
// crossing the sight line stay readable without hiding the player.
export function visibility(body: Point, hero: Point, camera: Point) {
  const x = camera.x - hero.x,
    z = camera.z - hero.z
  const length = Math.hypot(x, z)
  if (length < 0.5) return 1
  const dx = body.x - hero.x,
    dz = body.z - hero.z
  const along = (x * dx + z * dz) / length
  if (along < 0 || along > length) return 1
  const side = Math.abs(dx * z - dz * x) / length
  return 1 - 0.82 * Math.min(1, along * 4) * Math.max(0, Math.min(1, (0.82 - side) * 3))
}
