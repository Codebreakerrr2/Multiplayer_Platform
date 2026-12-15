import type { Bone } from '@babylonjs/core/Bones/bone'
import { Quaternion } from '@babylonjs/core/Maths/math.vector'
import { HZ, POWERS, SLASHES, type Strike } from '../shared/game'
import { clamp, ease, mix, type Gait } from './heroMotion'

export type Slash = `slash${Strike}`
type Technique = Slash | 'cut'
// Authored local-space keys for the tidal light blade. The centre pose of
// each clip corresponds to the impact event, not to the start of the cast.
type Pose = [
  yaw: number,
  pitch: number,
  roll: number,
  twist: number,
  lean: number,
  armYaw: number,
  shoulder: number,
  elbow: number,
  open: number,
  freeArm: number,
]
type Clip = {
  windup: number
  duration: number
  halfArc: number
  keys: [Pose, Pose, Pose]
}
const clips: Record<Technique, Clip> = {
  slash1: {
    ...SLASHES[1],
    halfArc: 1.75,
    keys: [
      [1.73, 0.11, -0.36, 0.44, 0.05, 0.69, -1.15, -0.7, 0.32, -0.33],
      [-0.06, 0.02, -0.6, -0.25, 0.19, -0.15, -1.59, -0.23, 0.12, 0.31],
      [-1.57, 0.09, -0.4, -0.94, 0.17, -0.59, -1.55, -0.33, 0.02, 0.72],
    ],
  },
  slash2: {
    ...SLASHES[2],
    halfArc: 2.1,
    keys: [
      [-1.27, 0.47, 0.13, -0.81, 0.25, -0.61, -1.26, -0.32, 0.04, 0.68],
      [-0.04, 0.01, -0.27, -0.14, 0.13, -0.39, -1.55, -0.22, 0.16, 0.29],
      [1.58, -0.71, -0.51, 0.58, -0.08, 0.48, -1.85, -0.46, 0.38, -0.31],
    ],
  },
  slash3: {
    ...SLASHES[3],
    halfArc: 2.7,
    keys: [
      [0.72, -1.54, -0.54, 0.32, -0.19, 0.13, -2.62, -0.52, 0.38, -1.16],
      [-0.08, -0.01, 0.02, -0.18, 0.23, -0.27, -1.69, -0.27, 0.28, -0.48],
      [-0.71, 0.57, 0.42, -0.56, 0.48, -0.41, -1.59, -0.16, 0.09, 0.63],
    ],
  },
  cut: {
    windup: POWERS.cut.windup,
    duration: 18,
    halfArc: 1.42,
    keys: [
      [-1.58, 0.29, 0.12, -0.93, 0.29, -0.73, -1.22, -0.69, 0.06, 0.47],
      [-0.05, 0.03, 0.43, -0.18, 0.14, -0.38, -1.61, -0.3, 0.14, 0.12],
      [1.83, -0.63, 0.19, 0.87, 0.02, 0.65, -1.91, -0.26, 0.44, 0.74],
    ],
  },
}

export function halfArc(move: Technique) {
  return clips[move].halfArc
}

export class BladeAnimation {
  private arm = Quaternion.Identity()
  private wrist = Quaternion.Identity()
  private local = Quaternion.Identity()
  private previous: Technique | null = null
  private previousWeight = 0
  private start = new Float32Array(10)
  private pose = new Float32Array(10)
  weight = 0
  anticipation = 0
  impact = 0
  get twist() {
    return this.pose[3] * this.weight
  }
  get lean() {
    return this.pose[4] * this.weight
  }

  sample(move: Technique | null, age: number) {
    if (move !== this.previous) {
      this.previous = move
      this.previousWeight = this.weight
      this.start.set(this.pose)
    }
    if (!move) {
      this.weight = this.anticipation = this.impact = 0
      return
    }
    const { windup, duration, halfArc, keys } = clips[move]
    const tick = age * HZ
    const swing = clamp(0.5 + ((tick - windup) * 0.5) / halfArc)
    const enter = ease(tick / Math.min(3, windup - halfArc))
    // Let the first two attacks linger until the next buffered clip takes
    // over. A single attack can still follow through into an idle transition.
    const chained = move === 'slash1' || move === 'slash2'
    const recover = ease((tick - duration + (chained ? 1 : 4)) / (chained ? 5 : 4))
    this.weight = mix(this.previousWeight, 1, enter) * (1 - recover)
    const t = ease(swing)
    this.anticipation = this.weight * (1 - t)
    this.impact = this.weight * t
    for (let i = 0; i < keys[0].length; i++) {
      // Quadratic interpolation through all three keys. Keep angular velocity
      // continuous at contact and blend out from the preceding strike's pose.
      const centre = 2 * keys[1][i] - 0.5 * (keys[0][i] + keys[2][i])
      const key = mix(mix(keys[0][i], centre, t), mix(centre, keys[2][i], t), t)
      this.pose[i] = mix(this.start[i], key, this.previousWeight ? enter : 1)
    }
  }

  armPose(b: Bone[], k: number, shoulder: number, elbow: number, spread: number, swing: number) {
    const index = 3 + 3 * k,
      sign = k ? 1 : -1
    const key = this.pose
    b[index].setYawPitchRoll(
      mix(swing, k ? key[5] : -0.27, this.weight),
      mix(shoulder, k ? key[6] : key[9], this.weight),
      sign * mix(spread, k ? key[8] : 0.66, this.weight),
    )
    b[index + 1].setYawPitchRoll(0, mix(elbow, k ? key[7] : -0.83, this.weight), 0)
  }

  // The prop is weighted entirely to the glove. Cancel accumulated parent
  // rotations at the wrist so driving a knee or banking cannot skew its arc.
  grip(b: Bone[], gait: Gait, breath: number, dash: number, dead: number) {
    const { drive, wave, sprint, air, fall, land, turn, side } = gait
    const rush = drive * sprint
    const yaw = 1.98 + 0.05 * breath + 0.45 * rush + 0.24 * wave + 0.19 * air + 0.31 * dash - 0.18 * side
    const pitch =
      0.41 -
      0.17 * drive -
      0.12 * rush +
      0.085 * wave -
      0.37 * air -
      0.22 * fall -
      0.22 * land -
      0.23 * dash -
      0.47 * dead
    const roll = -0.19 + 0.23 * turn - 0.38 * dash
    const tilt = this.pose[1] - 0.12 * land - 0.08 * rush
    Quaternion.RotationYawPitchRollToRef(
      mix(yaw, this.pose[0], this.weight),
      mix(pitch, tilt, this.weight),
      mix(roll, this.pose[2], this.weight),
      this.wrist,
    )
    b[0].rotationQuaternion.multiplyToRef(b[1].rotationQuaternion, this.arm)
    this.arm.multiplyToRef(b[6].rotationQuaternion, this.local)
    this.local.multiplyToRef(b[7].rotationQuaternion, this.arm)
    this.arm.conjugateInPlace().multiplyToRef(this.wrist, this.local)
    b[8].setRotationQuaternion(this.local)
  }
}
