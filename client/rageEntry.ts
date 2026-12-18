import type { Bone } from '@babylonjs/core/Bones/bone'
import { Quaternion } from '@babylonjs/core/Maths/math.vector'
import { HZ, rageRules } from '../shared/game'
import { ease } from './motionClips'

export const ignition = 0.4
export const rageAge = (ticks?: number) => (ticks ? (rageRules.duration - ticks) / HZ : Infinity)

// Drive both the planted-leg solver and the upper body from the server countdown.
export function compression(age: number) {
  return ease(age / 0.32) * (1 - ease((age - ignition + 0.05) / 0.14))
}

export class RageEntry {
  private target = new Quaternion()
  private result = new Quaternion()

  private blend(bone: Bone, weight: number, yaw: number, pitch: number, roll: number) {
    Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, this.target)
    Quaternion.SlerpToRef(bone.rotationQuaternion, this.target, weight, this.result)
    bone.setRotationQuaternion(this.result)
  }

  pose(b: Bone[], age: number) {
    if (age >= 1.08) return
    const weight = ease(age / 0.18) * (1 - ease((age - 0.74) / 0.34))
    const coil = compression(age)
    const release = ease((age - ignition + 0.025) / 0.13)
    const kick = release * (1 - ease((age - 0.54) / 0.25))
    // Tuck the chin, bring the fists together, then throw the elbows out and arch back.
    this.blend(b[1], weight, 0, 0.46 * coil - 0.15 * release - 0.15 * kick, 0)
    this.blend(b[2], weight, 0, 0.34 * coil - 0.34 * release - 0.15 * kick, 0)
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1
      const a = 3 + 3 * k
      this.blend(
        b[a],
        weight,
        s * (-0.42 * coil + 0.14 * release),
        -0.66 - 0.29 * coil + 0.91 * release,
        s * (0.17 + 0.49 * release + 0.44 * kick),
      )
      this.blend(b[a + 1], weight, -s * 0.32 * coil, -2.05 + 1.32 * release + 0.41 * kick, 0)
      this.blend(b[a + 2], weight, 0, 0.16, s * (0.7 - 0.35 * release))
      this.blend(b[15 + k * 2], weight, 0.17 * s, -0.32 * coil + 1.14 * kick, s * 0.23)
    }
  }
}
