import { Quaternion } from '@babylonjs/core/Maths/math.vector'
import base from './locomotion.json'
import crew from './crewClips.json'
const clips = { ...base, ...crew }

// tools/retarget.py exports millimetres, milliradians and unit quaternions
// scaled by 1000. All movement cycles start on the left foot.
export const enum Channel {
  HipX,
  HipY,
  HipZ,
  HipYaw,
  HipRoll,
  Twist,
  Lean,
  Bank,
  HeadYaw,
  HeadPitch,
  HeadRoll,
  LeftArm,
  LeftElbow = 15,
  RightArm,
  RightElbow = 20,
  LeftFoot,
  RightFoot = 26,
  Count = 31,
}

export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(t: number) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}

// Sample neighbouring keys, then crossfade into the pose already built.
// Shoulder twist needs shortest-arc blending. The other angles are bounded
// joint angles well away from a wrap; lower limbs are position targets.
export class Tracks {
  readonly values = new Float32Array(Channel.Count)
  readonly arms = [Quaternion.Identity(), Quaternion.Identity()]
  private a = Quaternion.Identity()
  private b = Quaternion.Identity()
  private q = Quaternion.Identity()

  sample(id: keyof typeof clips, progress: number, weight = 1) {
    if (weight <= 0) return
    const frames = clips[id]
    const frame = clamp(progress) * (frames.length - 1)
    const start = Math.min(frames.length - 2, Math.floor(frame))
    const a = frames[start],
      b = frames[start + 1],
      t = frame - start
    const out = this.values
    for (let i = 0; i < out.length; i++) {
      if (i === Channel.LeftArm || i === Channel.RightArm) {
        const to = this.arms[i === Channel.LeftArm ? 0 : 1]
        this.a.set(a[i], a[i + 1], a[i + 2], a[i + 3]).normalize()
        this.b.set(b[i], b[i + 1], b[i + 2], b[i + 3]).normalize()
        Quaternion.SlerpToRef(this.a, this.b, t, this.q)
        Quaternion.SlerpToRef(to, this.q, weight, to)
        i += 3
      } else {
        out[i] = mix(out[i], mix(a[i], b[i], t) * 0.001, weight)
      }
    }
  }

  arm(side: number, yaw: number, pitch: number, roll: number, elbow: number, weight: number) {
    if (weight <= 0) return
    const target = this.arms[side]
    Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, this.q)
    Quaternion.SlerpToRef(target, this.q, weight, target)
    const i = side ? Channel.RightElbow : Channel.LeftElbow
    this.values[i] = mix(this.values[i], elbow, weight)
  }
}
