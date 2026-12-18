import type { Bone } from '@babylonjs/core/Bones/bone'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { HZ, groundAt, type Enemy, type GameEvent } from '../shared/game'

import { builds, catchStride, type CrewRole } from '../shared/crew'
import { crewStyle } from './crewStyle'
import { Tracks, Channel as C } from './motionClips'

export type CrewHit = Extract<GameEvent, { type: 'hit' }>
export const fallTime = 0.88

// Original local-space clips. Root offsets are metres, rotations radians.
// Keys in the two gaits are spaced by distance; action keys are seconds or
// fractions of the server's wind-up. The last strike keys provide follow-through.
type Pose = [
  at: number,
  shift: number,
  dip: number,
  pitch: number,
  roll: number,
  twist: number,
  nod: number,
  leftShoulder: number,
  leftElbow: number,
  rightShoulder: number,
  rightElbow: number,
  spread: number,
]
// The conjurer gathers the cinder to the breast, lifts it, then snaps both wrists forward.
const summon: Pose[] = [
  [0, 0, 0, 0.03, 0, 0, -0.05, -0.36, -0.87, -0.42, -0.8, 0.45],
  [0.34, 0.042, -0.053, 0.21, 0.03, 0.24, 0.14, -0.84, -1.62, -0.54, -1.53, 0.14],
  [0.72, -0.03, 0.024, -0.23, -0.08, -0.28, -0.14, -1.96, -0.73, -2.14, -0.63, 0.69],
  [0.9, -0.04, 0.037, -0.28, -0.12, -0.33, -0.18, -2.24, -0.64, -2.39, -0.56, 0.54],
  [1, 0, -0.063, 0.31, 0.06, 0.21, 0.08, -1.63, -0.14, -1.68, -0.08, 0.22],
  [1.32, 0.014, -0.04, 0.25, 0.02, 0.08, 0.08, -1.26, -0.28, -1.14, -0.14, 0.42],
  [1.62, 0, 0, 0.08, 0, 0, 0, -0.45, -0.8, -0.4, -0.78, 0.42],
]
const idle: Pose[] = [
  [0, -0.017, 0.044, 0.15, 0.062, -0.06, 0.02, -0.48, -0.41, -0.28, -0.35, 0.105],
  [0.26, 0.017, 0.024, 0.094, -0.054, 0.02, -0.074, -0.57, -0.33, -0.37, -0.29, 0.135],
  [0.46, 0.026, 0.041, 0.14, -0.066, 0.093, -0.035, -0.66, -0.3, -0.25, -0.28, 0.116],
  [0.72, -0.004, 0.065, 0.187, 0.014, 0.026, 0.114, -0.42, -0.33, -0.23, -0.27, 0.086],
  [1, -0.017, 0.044, 0.15, 0.062, -0.06, 0.02, -0.48, -0.41, -0.28, -0.35, 0.105],
]
// Heel plant, compression, passing, toe off. The crew drags one shoulder.
const trudge: Pose[] = [
  [0, -0.013, 0.09, 0.207, -0.05, -0.21, 0.04, -0.25, -0.31, -0.87, -0.47, 0.167],
  [0.09, -0.054, 0.117, 0.274, 0.022, -0.164, 0.097, -0.31, -0.39, -0.95, -0.31, 0.191],
  [0.24, -0.05, 0.053, 0.194, 0.113, 0.025, 0.013, -0.67, -0.49, -0.56, -0.29, 0.109],
  [0.4, -0.014, 0.079, 0.12, 0.099, 0.201, -0.072, -0.98, -0.38, -0.16, -0.32, 0.154],
  [0.5, 0.013, 0.087, 0.153, 0.036, 0.246, -0.046, -1.03, -0.31, -0.08, -0.41, 0.167],
  [0.59, 0.046, 0.128, 0.249, -0.015, 0.171, 0.09, -0.97, -0.25, -0.14, -0.48, 0.21],
  [0.73, 0.052, 0.054, 0.21, -0.117, -0.055, 0.052, -0.79, -0.29, -0.49, -0.51, 0.114],
  [0.91, 0.017, 0.074, 0.171, -0.104, -0.209, -0.042, -0.38, -0.29, -0.81, -0.55, 0.144],
  [1, -0.013, 0.09, 0.207, -0.05, -0.21, 0.04, -0.25, -0.31, -0.87, -0.47, 0.167],
]
const chase: Pose[] = [
  [0, -0.005, 0.117, 0.441, -0.069, -0.269, -0.036, 0.49, -0.98, -1.03, -1.07, 0.15],
  [0.077, -0.029, 0.184, 0.546, 0.038, -0.18, 0.047, 0.38, -1.11, -0.92, -1.35, 0.216],
  [0.19, -0.036, 0.093, 0.438, 0.104, 0.047, 0.001, -0.07, -1.13, -0.29, -1.35, 0.19],
  [0.31, -0.016, 0.046, 0.368, 0.104, 0.228, -0.071, -0.83, -1.18, 0.279, -1.01, 0.185],
  [0.44, -0.004, 0.07, 0.387, 0.089, 0.29, -0.048, -1.18, -0.89, 0.57, -0.8, 0.145],
  [0.5, 0.005, 0.117, 0.441, 0.067, 0.269, -0.036, -1.03, -1.07, 0.49, -0.98, 0.15],
  [0.577, 0.029, 0.184, 0.546, -0.033, 0.18, 0.047, -0.92, -1.35, 0.38, -1.11, 0.216],
  [0.69, 0.036, 0.093, 0.438, -0.099, -0.047, 0.001, -0.29, -1.35, -0.07, -1.13, 0.19],
  [0.81, 0.016, 0.046, 0.368, -0.104, -0.228, -0.071, 0.279, -1.01, -0.83, -1.18, 0.185],
  [0.94, 0.004, 0.07, 0.387, -0.089, -0.29, -0.048, 0.57, -0.8, -1.18, -0.89, 0.145],
  [1, -0.005, 0.117, 0.441, -0.069, -0.269, -0.036, 0.49, -0.98, -1.03, -1.07, 0.15],
]
// The standing driver winds across the body and snaps its right arm through.
// The sprinter compresses, springs off the lead foot and reaches with both.
const swipe: Pose[] = [
  [0, 0, 0.063, 0.17, 0, 0.05, 0.01, -0.73, -0.37, -0.32, -0.27, 0.112],
  [0.32, -0.054, 0.13, -0.119, -0.145, 0.466, -0.053, -0.85, -0.46, 0.018, -1.08, 0.7],
  [0.62, -0.062, 0.17, -0.16, -0.179, 0.576, -0.074, -1.17, -0.24, -0.39, -1.41, 0.94],
  [0.8, -0.012, 0.107, 0.166, -0.05, 0.147, 0.117, -0.4, -0.59, -1.58, -0.59, 0.48],
  [1, 0.048, 0.161, 0.55, 0.183, -0.441, 0.144, -0.05, -0.45, -2.16, -0.13, 0.027],
  [1.16, 0.058, 0.19, 0.638, 0.25, -0.66, 0.196, 0.183, -0.26, -1.94, -0.23, 0.113],
  [1.62, 0, 0.081, 0.29, 0.12, -0.074, 0.042, -0.56, -0.35, -0.92, -0.39, 0.24],
]
const pounce: Pose[] = [
  [0, 0, 0.106, 0.37, -0.028, 0.15, 0.05, -0.69, -0.61, -0.94, -0.61, 0.3],
  [0.28, 0.018, 0.272, 0.62, -0.074, 0.275, -0.047, 0.08, -1.11, 0.37, -1.4, 0.51],
  [0.52, 0.035, 0.231, 0.393, -0.14, 0.239, -0.135, 0.646, -0.74, 0.34, -1.04, 0.8],
  [0.69, 0.012, 0.08, 0.51, -0.029, -0.055, -0.047, -1.47, -0.61, -1.31, -0.88, 0.411],
  [0.96, -0.032, 0.13, 0.766, 0.052, -0.15, 0.095, -2.36, -0.23, -2.28, -0.17, 0.094],
  [1.13, -0.018, 0.297, 0.89, 0.124, -0.237, 0.221, -1.66, -0.51, -1.741, -0.36, 0.3],
  [1.62, 0.02, 0.14, 0.372, 0.03, 0.046, 0.013, -0.5, -0.83, -0.76, -0.77, 0.274],
]

const cleave: Pose[] = [
  [0, 0, 0.09, 0.19, 0, 0, 0, -0.55, -0.33, -0.36, -0.84, 0.23],
  [0.34, 0.067, 0.2, 0.39, -0.18, 0.81, -0.13, -1.34, -0.67, 0.43, -0.54, 0.72],
  [0.78, 0.09, 0.21, 0.33, -0.21, 1.08, -0.14, -1.48, -0.77, 0.16, -0.37, 1.04],
  [1, -0.04, 0.16, 0.3, 0.04, -0.35, 0.04, -0.16, -0.52, -1.72, -0.21, 0.36],
  [1.2, -0.08, 0.22, 0.5, 0.16, -1.07, 0.15, 0.23, -0.33, -1.52, -0.35, 0.31],
  [1.62, 0, 0.13, 0.29, 0, -0.16, 0.06, -0.44, -0.36, -0.55, -0.63, 0.32],
]
const bull: Pose[] = [
  [0, 0, 0.08, 0.19, 0, 0, 0, -0.65, -0.42, -0.33, -0.71, 0.31],
  [0.47, 0.05, 0.22, 0.52, -0.12, 0.45, -0.17, -1.38, -1.04, 0.52, -0.71, 0.37],
  [0.82, 0.08, 0.26, 0.72, -0.13, 0.61, -0.23, -1.67, -1.22, 0.64, -0.91, 0.54],
  [1, 0, 0.15, 0.63, 0.03, 0.3, -0.25, -1.88, -1.34, 0.54, -0.54, 0.4],
  [1.62, 0, 0.19, 0.49, 0, 0, 0.16, -0.8, -0.4, -0.14, -0.27, 0.36],
]
const spit: Pose[] = [
  [0, 0, 0.1, 0.42, 0.1, 0.1, 0.02, -0.25, -0.68, -0.46, -0.42, 0.51],
  [0.34, -0.03, 0.22, 0.61, -0.06, -0.12, 0.15, -0.94, -1.23, -0.83, -1.21, 0.2],
  [0.79, 0.01, 0.04, -0.24, 0.05, 0.1, -0.38, 0.22, -0.92, 0.17, -1, 0.87],
  [0.91, 0.01, 0.05, -0.21, 0.03, 0.04, -0.28, 0.26, -0.98, 0.14, -1.1, 0.98],
  [1, 0, 0.18, 0.59, 0, 0, 0.1, 0.6, -0.41, 0.62, -0.48, 0.63],
  [1.21, 0, 0.2, 0.77, 0.1, 0.12, 0.14, 0.12, -0.63, 0.02, -0.58, 0.49],
  [1.62, 0, 0.1, 0.44, 0.07, 0.05, 0.07, -0.2, -0.71, -0.37, -0.52, 0.47],
]
const heave: Pose[] = [
  [0, 0, 0.08, 0.28, 0, 0, 0, -0.8, -0.4, -0.8, -0.4, 0.24],
  [0.32, -0.06, 0.22, 0.46, 0.13, 0.32, -0.1, -1.34, -1, -1.63, -1, 0.59],
  [0.7, -0.05, 0.05, -0.21, 0.07, 0.29, -0.16, -2.61, -0.56, -2.74, -0.45, 0.36],
  [1, 0.04, 0.24, 0.79, -0.08, -0.24, 0.19, -1.91, -0.14, -1.89, -0.11, 0.12],
  [1.18, 0.06, 0.29, 0.88, -0.11, -0.29, 0.21, -1.12, -0.22, -1.04, -0.23, 0.14],
  [1.62, 0, 0.1, 0.31, 0, 0, 0, -0.8, -0.4, -0.8, -0.4, 0.24],
]
const tumble: Pose[] = [
  [0, 0, 0.05, -0.35, 0.33, 0.23, 0.18, -1.37, -0.43, 0.25, -0.89, 1.14],
  [0.22, 0, 0.13, 0.17, 0.48, -0.17, -0.18, -0.21, -0.97, -0.46, -0.25, 0.84],
  [0.57, 0, 0.04, -0.2, -0.38, -0.39, 0.31, 0.31, -0.27, -1.72, -0.61, 1.32],
  [0.82, 0, 0.08, -0.54, -0.22, 0.13, 0.14, -0.94, -1, -0.38, -1.21, 0.97],
  [1, 0, 0.05, -0.35, 0.33, 0.23, 0.18, -1.37, -0.43, 0.25, -0.89, 1.14],
]
const clamp = (x: number) => Math.min(1, Math.max(0, x))
function ease(u: number) {
  u = clamp(u)
  return u * u * (3 - 2 * u)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Cubic Hermite with a zero tangent at local extrema so elbows never
// overextend. Wrap tangents across the contact seam for cycling clips.
function sample(keys: readonly number[][], t: number, out: Float32Array, loop = false) {
  const n = keys.length - 1
  let i = 0
  while (i < n - 1 && t > keys[i + 1][0]) i++
  const a = keys[i],
    b = keys[i + 1],
    before = keys[i - 1] ?? (loop ? keys[n - 1] : a),
    after = keys[i + 2] ?? (loop ? keys[1] : b)
  const span = b[0] - a[0],
    u = clamp((t - a[0]) / span),
    s = u * u * (3 - 2 * u)
  const start = (span * (1 - u) * (1 - u) * u) / (b[0] - before[0] + (loop && i === 0 ? 1 : 0))
  const end = (span * (u - 1) * u * u) / (after[0] - a[0] + (loop && i === n - 1 ? 1 : 0))
  for (let k = 1; k < a.length; k++) {
    const d = b[k] - a[k]
    out[k] =
      a[k] +
      s * d +
      ((a[k] - before[k]) * d > 0 ? start * (b[k] - before[k]) : 0) +
      ((after[k] - b[k]) * d > 0 ? end * (after[k] - a[k]) : 0)
  }
}
function layer(pose: Float32Array, clip: Float32Array, weight: number) {
  for (let k = 1; k < pose.length; k++) pose[k] = mix(pose[k], clip[k], weight)
}

// Toe-off, foot passing the planted ankle and heel presentation. Swing
// is timed over the unplanted portion of each stride.
const shuffle = [
  [0, -1, 0, 0, 0],
  [0.128, -1.08, 0.083, 0.237, 0.02],
  [0.45, -0.36, 0.143, 0.32, 0.044],
  [0.76, 0.77, 0.081, 0.016, 0.009],
  [0.928, 1.05, 0.031, -0.16, -0.007],
  [1, 1, 0, 0, 0],
]
const bound = [
  [0, -1, 0, 0, 0],
  [0.18, -1.58, 0.22, 0.746, 0.018],
  [0.36, -1.26, 0.381, 1.12, 0.033],
  [0.61, 0.41, 0.281, 0.371, 0.008],
  [0.79, 1.46, 0.158, -0.047, -0.026],
  [0.93, 1.24, 0.037, -0.159, -0.008],
  [1, 1, 0, 0, 0],
]
const thigh = 0.38,
  shin = 0.36,
  ankle = 0.1
const maxReach = thigh + shin - 0.001

class Boot {
  private anchor = Vector3.Zero()
  private planted = false
  private facing = 0
  private target = new Float32Array(5)
  private plane = Quaternion.Identity()
  private joint = Quaternion.Identity()
  private world = Quaternion.Identity()
  private sole = Quaternion.Identity()
  private x = 0
  private y = 0
  private z = 0
  private pitch = 0
  private slope = 0
  private yaw = 0

  constructor(
    private index: number,
    private side: number,
  ) {}

  aim(
    p: Enemy,
    mesh: Mesh,
    phase: number,
    stride: number,
    drive: number,
    shift: number,
    air: number,
    fold: number,
    dead: number,
  ) {
    const s = this.side,
      fast = p.kind === 'runner',
      stance = fast ? 0.277 : 0.424
    const scale = mesh.scaling
    const u = (phase + (s > 0 ? 0.5 : 0)) % 1
    sample(fast ? bound : shuffle, (u - stance) / (1 - stance), this.target)
    const length = Math.abs(stride) * stance * 0.5
    const reverse = stride < 0
    const push = (u <= stance ? length - Math.abs(stride) * u : length * this.target[1]) * (reverse ? -1 : 1)
    const co = Math.cos(p.yaw),
      si = Math.sin(p.yaw)
    const x = s * ((p.kind === 'heavy' ? 0.183 : 0.147) + this.target[4] * drive) * scale.x
    const z = mix(s * 0.077, push, drive)
    const dx = this.anchor.x - p.x,
      dz = this.anchor.z - p.z
    const px = dx * co - dz * si,
      pz = dx * si + dz * co
    const contact = air < 0.015 && dead <= 0 && (u <= stance || drive < 0.025)
    // Anchors live in world space, including when a turn shifts the pelvis.
    // Replant if a large network correction makes the old pose unreachable.
    if (contact && (!this.planted || Math.hypot(px - x, pz - z) > 0.158)) {
      this.anchor.set(p.x + x * co + z * si, 0, p.z + z * co - x * si)
      this.facing = p.yaw + s * 0.078
    }
    this.planted = contact
    const wx = contact ? this.anchor.x - p.x : x * co + z * si
    const wz = contact ? this.anchor.z - p.z : z * co - x * si
    this.x = (wx * co - wz * si) / scale.x - s * 0.135 - shift
    this.z = (wx * si + wz * co) / scale.z
    const toeHeight = groundAt(p.x + wx, p.z + wz) - p.y
    const delta = Math.abs(toeHeight) > 0.25 ? 0 : toeHeight
    const slope = groundAt(p.x + wx + 0.15, p.z + wz) - groundAt(p.x + wx - 0.15, p.z + wz)
    this.slope = Math.abs(slope) > 0.15 ? 0 : slope / 0.3
    this.y = ankle + delta / scale.y + this.target[2] * drive
    this.pitch = this.target[3] * drive
    this.yaw = contact ? Math.atan2(Math.sin(this.facing - p.yaw), Math.cos(this.facing - p.yaw)) : s * 0.078
    this.z = mix(this.z, (s < 0 ? 0.134 : -0.3) - 0.22 * fold, air)
    this.y = mix(this.y, ankle + 0.19 + (s < 0 ? 0.12 : 0.03) + 0.097 * fold, air)
    if (p.pulled || p.height > 1.5) {
      const flail = Math.sin(p.yaw * 4 + p.height * 0.48 + s * 1.35)
      this.z += air * flail * 0.19
      this.y += air * (0.095 + 0.085 * flail)
    }
    this.pitch = mix(this.pitch, s < 0 ? 0.21 : 0.7, air)
    this.x = mix(this.x, s * 0.152, dead)
    this.z = mix(this.z, s < 0 ? 0.137 : -0.088, dead)
    this.y = mix(this.y, ankle + (s < 0 ? 0.122 : 0.029), dead)
    this.pitch = mix(this.pitch, s < 0 ? 0.32 : 0.044, dead)
    const horizontal = this.x * this.x + this.z * this.z
    return this.y + Math.sqrt(Math.max(0.02, maxReach * maxReach - horizontal))
  }

  solve(bones: Bone[], hipHeight: number, heading: number) {
    const down = Math.max(0.08, hipHeight - this.y)
    const reach = Math.min(maxReach, Math.hypot(this.x, this.z, down))
    const knee = Math.acos((reach * reach - thigh * thigh - shin * shin) / (2 * thigh * shin))
    const pitch =
      -Math.atan2(this.z, Math.hypot(down, this.x)) -
      Math.atan2(shin * Math.sin(knee), thigh + shin * Math.cos(knee))
    Quaternion.RotationYawPitchRollToRef(0, 0, Math.atan2(this.x, down), this.plane)
    Quaternion.RotationYawPitchRollToRef(0, pitch, 0, this.joint)
    this.plane.multiplyToRef(this.joint, this.world)
    bones[this.index].setRotationQuaternion(this.world)
    bones[this.index + 1].setYawPitchRoll(0, knee, 0)
    Quaternion.RotationYawPitchRollToRef(0, knee, 0, this.joint)
    this.world.multiplyToRef(this.joint, this.plane)
    const facing = heading + this.yaw
    Quaternion.RotationYawPitchRollToRef(
      this.yaw,
      this.pitch - this.slope * Math.sin(facing),
      this.slope * Math.cos(facing),
      this.joint,
    )
    this.plane.conjugateInPlace().multiplyToRef(this.joint, this.sole)
    bones[this.side < 0 ? 10 : 11].setRotationQuaternion(this.sole)
  }
}

// Seconds after a confirmed contact. The shoulders snap first, the
// head follows, then the weight sinks over the catching foot.
const flinch = [
  [0, 0.48, 0.13, 0.0, 0.08],
  [0.058, 1, 0.65, 0.053, 0.31],
  [0.118, 0.7, 1, 0.089, 0.51],
  [0.201, 0.025, 0.27, 0.15, 0.23],
  [0.286, -0.174, -0.11, 0.072, 0.062],
  [0.39, 0, 0, 0, 0],
]
// Flight and landing around the pelvis. Recoil into a crumple, settle,
// turn onto the shoulder. The mesh remains at full scale throughout.
const fall = [
  [0, 0, 0, 0, 0],
  [0.15, 0.095, 0.21, 0.036, 0.36],
  [0.36, 0.51, 1.08, -0.13, 0.64],
  [0.544, 1.01, 1.59, -0.355, 0.812],
  [0.64, 0.864, 1.455, -0.215, 0.71],
  [0.757, 1, 1.569, -0.202, 0.92],
  [fallTime, 1, 1.568, -0.197, 1],
]

export function thrown(hit: CrewHit) {
  return hit.source === 'push' || hit.source === 'collapse'
}

// Phase, hip offset, spine pitch, twist, lead shoulder/elbow, brace shoulder/elbow,
// lead hip/knee, trailing hip/knee. The floor hides the submerged parts of the rig.
const excavation = [
  [0, -2.16, 0.16, 0.12, -2.15, -0.9, -0.6, -1.2, -0.4, 0.8, -0.25, 0.4],
  [0.15, -1.87, 0.08, 0.23, -3.15, -0.12, -1.1, -0.8, -0.65, 1.1, -0.33, 0.81],
  [0.29, -1.54, 0.18, 0.38, -2.71, -0.34, -2.98, -0.31, -0.92, 1.4, -0.33, 0.77],
  [0.43, -1.02, 0.52, -0.24, -2.06, -0.72, -2.45, -0.66, -1.14, 1.82, -0.24, 0.82],
  [0.56, -0.63, 0.88, -0.36, -1.92, -0.55, -1.48, -1.16, -1.48, 2.1, -0.09, 0.98],
  [0.68, -0.46, 1.04, 0.17, -1.52, -0.27, -1.39, -0.56, -1.62, 1.94, 0.04, 1.32],
  [0.79, -0.32, 0.81, 0.31, -1.1, -0.55, -1.62, -0.32, -1.16, 1.49, -0.47, 1.56],
  [0.91, -0.085, 0.42, -0.13, -0.65, -0.88, -1.14, -0.59, -0.41, 0.63, -0.26, 0.56],
  [1, 0, 0.15, 0, -0.8, -0.56, -0.8, -0.56, -0.16, 0.28, -0.16, 0.28],
]
export class CrewMotion {
  private climb = new Float32Array(13)
  private liftJoint = Quaternion.Identity()
  private mixJoint(bone: Bone, pitch: number, roll: number, weight: number) {
    Quaternion.RotationYawPitchRollToRef(0, pitch, roll, this.liftJoint)
    Quaternion.SlerpToRef(bone.rotationQuaternion, this.liftJoint, weight, this.shoulder)
    bone.setRotationQuaternion(this.shoulder)
  }
  private left = new Boot(6, -1)
  private right = new Boot(8, 1)
  private phase: number
  private lastX?: number
  private lastZ = 0
  private drive = 0
  private hover = 0
  private air = 0
  private windup?: number
  private jump = false
  private recovery?: number
  private interrupted?: Float32Array
  private reaction = Infinity
  private impulseAngle = 0
  private power = 0
  private twist = 0
  private head = false
  private heavy = false
  private pose = new Float32Array(12)
  private clip = new Float32Array(12)
  private impact = new Float32Array(5)
  private drop = new Float32Array(5)
  private axis = new Vector3()
  private rotation = Quaternion.Identity()
  private pivot = new Vector3()
  private offset = new Vector3()
  private readonly style
  private readonly neckTilt: number
  private tracks = new Tracks()
  private wrist = Quaternion.Identity()
  private support?: { left: Vector3; right: Vector3; grip: Quaternion }
  private maul = Quaternion.Identity()
  private shoulder = Quaternion.Identity()
  private source?: CrewHit['source']
  coreAngle?: number
  private resistance = 0
  private pullDirection = 0
  private run = 0

  constructor(id: number, role: CrewRole) {
    if (role === 'hammerBoss')
      this.support = { left: new Vector3(), right: new Vector3(), grip: Quaternion.Identity() }
    this.neckTilt =
      role === 'driver' || role === 'runner'
        ? [0.37, -0.23, -0.41, 0.28, 0.08, -0.14, 0.2, 0.04][(id - 1) & 7]
        : 0
    this.style = crewStyle(id, role)
    this.phase = this.style.phase
  }

  hit(e: CrewHit) {
    // Blend a committed wind-up into the impact instead of snapping to idle.
    if (this.windup !== undefined || this.recovery !== undefined) this.interrupted = this.pose.slice()
    this.source = e.source
    this.reaction = 0
    this.impulseAngle = e.yaw + (e.source === 'wall' ? Math.PI : 0)
    this.power = this.style.recoil * (thrown(e) ? 1.46 : e.source === 'pull' ? 0.73 : 1)
    this.head = e.zone === 'head'
    this.heavy =
      (e.source === 'shotgun' && e.damage >= 35) || (e.source === 'katana' && e.blade?.reaction === 'heavy')
    this.twist = e.blade ? (e.blade.step === 2 ? -1 : 1) : this.style.lead
    this.windup = this.recovery = undefined
  }

  // Attack start and follow-through follow the interpolated simulation clock,
  // independent of refresh rate. Contact is defined by the falling edge of
  // attacking. Interruptions cancel the swing instead of finishing it.
  private attack(p: Enemy, tick: number, longJump: boolean) {
    if (p.pulled || p.stagger || (p.kind !== 'hammerBoss' && this.reaction < 0.18)) {
      this.windup = this.recovery = undefined
      return 0
    }
    const fast = p.kind === 'runner'
    if (p.attacking) {
      if (this.windup === undefined) {
        this.windup = p.attackStart ?? tick
        this.jump = fast && longJump
        this.recovery = undefined
      }
      this.jump ||= p.leaping
      const length = p.attackTicks ?? (this.jump ? 17 : builds[p.kind].strike)
      return clamp((tick - this.windup + 1) / length)
    }
    // A point-blank hit may start and finish between two snapshots.
    if (p.impactTick !== undefined && tick >= p.impactTick && tick - p.impactTick < HZ * 0.33) {
      this.recovery = p.impactTick
      this.windup = undefined
    } else if (this.windup !== undefined) {
      this.recovery = tick
      this.windup = undefined
    }
    if (this.recovery === undefined) return 0
    const elapsed = (tick - this.recovery) / HZ
    if (elapsed >= 0.33) {
      this.recovery = undefined
      return 0
    }
    return 1 + (0.62 * elapsed) / 0.33
  }

  update(
    p: Enemy,
    tick: number,
    dt: number,
    mesh: Mesh,
    bones: Bone[],
    longJump = false,
    death?: CrewHit,
    age = 0,
  ) {
    const fast = p.kind === 'runner'
    const step = this.lastX === undefined ? 0 : Math.hypot(p.x - this.lastX, p.z - this.lastZ)
    this.lastX = p.x
    this.lastZ = p.z
    const free =
      !p.pulled &&
      (!p.attacking || !!p.charge || (!p.leaping && p.kind !== 'spitter')) &&
      !p.stagger &&
      !death &&
      this.reaction > 0.15
    const distance = free && step < 1.6 ? step : 0
    const style = this.style,
      tracks = this.tracks,
      big = p.kind === 'heavy'
    const stride = style.stride
    this.phase =
      p.travel === undefined
        ? (this.phase + distance / stride) % 1
        : (style.phase + p.travel / stride + (p.catchCycles ?? 0)) % 1
    if (distance > 0)
      this.run = mix(this.run, ease((distance / Math.max(0.001, dt) - 2.65) / 1.3), 1 - Math.exp(-dt * 17))
    // A grounded heavy takes short catching steps under impulse.
    const catching = big && !!p.stagger && !p.pulled && !death && p.height < 0.065 && step < 1.6
    const moving = distance > dt * 0.1 || (catching && step > dt * 0.15)
    this.drive = mix(this.drive, +moving, 1 - Math.exp(-dt * (moving ? 19 : 14)))
    this.hover = mix(this.hover, +p.pulled, 1 - Math.exp(-dt * 12))
    this.air = mix(this.air, ease(p.height * 5), 1 - Math.exp(-dt * 24))

    const pose = this.pose,
      clip = this.clip
    const rest = (((tick / HZ) * style.tempo) / 2.31 + style.phase) % 1
    sample(idle, rest, pose, true)
    tracks.sample(style.idle, rest)
    tracks.sample(style.walk, this.phase, this.drive)
    tracks.sample(style.run, this.phase, this.drive * this.run)
    if (fast) {
      pose[2] += 0.073
      pose[3] += 0.219
      pose[8] -= 0.31
      pose[10] -= 0.45
    }
    sample(fast ? chase : trudge, this.phase, clip, true)
    layer(pose, clip, this.drive)
    pose[3] += style.lean
    pose[4] += style.lead * style.reach * 0.18
    pose[style.lead > 0 ? 7 : 9] -= style.reach
    pose[6] += style.lean * 0.47
    if (big) {
      pose[2] += 0.047
      pose[11] += 0.23
    }
    const boss = p.kind === 'hammerBoss'
    const acid = p.kind === 'spitter'
    const mage = p.kind === 'fireMage' || p.kind === 'frostMage'
    if (mage) {
      pose[3] = pose[3] * 0.28 - 0.06
      pose[5] *= 0.4
      pose[7] = -0.48 + 0.12 * pose[7]
      pose[8] = -1.07
      pose[9] = -0.6 + 0.12 * pose[9]
      pose[10] = -0.89
      pose[11] = 0.47
      bones[12].setYawPitchRoll(
        pose[5] * -0.7,
        0.12 + this.drive * 0.31 + 0.06 * Math.sin(rest * Math.PI * 2),
        pose[4] * -0.8,
      )
    }
    if (boss) {
      pose[2] += 0.012
      // Keep the side carry through idle, marching and pursuit. Let the
      // legs drive the stride without swinging the wrists independently.
      pose[3] = 0.23 + 0.65 * pose[3] + 0.16 * this.drive * this.run
      pose[4] *= 0.68
      pose[6] += 0.26
      pose[7] = -0.62
      pose[8] = -0.89
      pose[9] = -0.68
      pose[10] = -0.85
      pose[11] = -0.185
      pose[5] *= 0.48
    }
    if (acid) {
      pose[3] += 0.09 + 0.11 * pose[6]
      pose[11] += 0.38
      pose[7] += 0.45
      pose[9] += 0.37
      pose[5] += pose[4] * 0.78
    }
    let armWeight = mage ? 0.045 : boss ? 0 : big ? 0.34 : 0.46
    let attacking = 0
    const attack = death ? 0 : this.attack(p, tick, longJump)
    const exposed =
      boss && p.exposedUntil
        ? ease((p.exposedUntil - tick) / 6) *
          ease((tick - p.exposedUntil + builds.hammerBoss.missRecovery) / 8)
        : 0
    if (mage && attack) {
      sample(summon, attack, clip)
      if (p.spell?.kind === 'wall') clip[11] += 0.59 * ease(attack / 0.62)
      if (p.spell?.kind === 'eruption') clip[7] -= 0.52 * ease(attack / 0.68)
      layer(pose, clip, ease(attack / 0.24) * (1 - ease((attack - 1.25) / 0.37)))
      armWeight = 0
    } else if (attack) {
      sample(
        boss
          ? p.verdict === 'rush'
            ? bull
            : p.verdict === 'sweep'
              ? cleave
              : heave
          : acid
            ? spit
            : big
              ? heave
              : fast
                ? pounce
                : swipe,
        attack,
        clip,
      )
      const weight = ease(attack / 0.29) * (1 - ease((attack - 1.18) / 0.44))
      attacking = weight
      const contact = style.attack === 'jab' ? 0.3 : 10 / 24
      const frame = attack <= 1 ? contact * attack : contact + ((1 - contact) * (attack - 1)) / 0.62
      tracks.sample(style.attack, frame, weight)
      if (!boss) clip[5] *= style.attack === 'jab' ? 0.56 : 1.16
      clip[7] += (style.attack === 'jab' ? 0.36 : -0.18) * weight
      if (boss && p.verdict === 'slam') {
        // Draw the free forearm across the face before throwing it back for balance.
        clip[7] += 0.83 * ease(attack / 0.48)
        clip[8] -= 0.44
      }
      layer(pose, clip, weight)
      armWeight = mix(armWeight, boss ? 0.04 : acid ? 0.09 : big ? 0.16 : fast ? 0.25 : 0.52, weight)
    }

    if (boss) {
      const resisting = this.coreAngle !== undefined && !death
      if (this.coreAngle !== undefined) this.pullDirection = this.coreAngle
      this.resistance = mix(this.resistance, +resisting, 1 - Math.exp(-dt * 13))
      const weight = this.resistance * (1 - 0.62 * attacking)
      if (weight > 0.001) {
        const time = tick / HZ
        const rock = Math.sin(time * 12 + style.phase) + 0.36 * Math.sin(time * 27)
        const strain = Math.sin(time * 33 + style.phase)
        tracks.sample('brace', (time * 1.4 + style.phase) % 1, weight)
        pose[2] += weight * (0.067 + 0.024 * rock)
        pose[3] += weight * (0.18 * Math.cos(this.pullDirection) + 0.065 * rock)
        pose[4] += weight * (-0.17 * Math.sin(this.pullDirection) + 0.09 * rock)
        pose[5] += weight * (0.105 * rock + 0.035 * strain)
        pose[6] -= weight * (0.25 + 0.1 * strain)
      }
      pose[3] += exposed * 0.47
      pose[2] += exposed * 0.17
      pose[6] += exposed * 0.31
      pose[9] += exposed * 0.38
    }
    if (this.interrupted) {
      layer(pose, this.interrupted, 1 - ease(this.reaction / 0.127))
      if (this.reaction >= 0.127) this.interrupted = undefined
    }

    const cycle = ((tick / HZ) * style.tempo + style.phase) % 1
    const lift = ease(p.height / 1.1)
    const airborne = Math.max(this.hover, this.air * Number(!p.leaping))
    sample(tumble, cycle, clip, true)
    clip[4] *= style.recoil
    clip[3] += p.falling ? 0.6 * lift : 0
    layer(pose, clip, airborne)
    tracks.sample('float', cycle, airborne)
    const shove = this.source === 'push',
      tug = this.source === 'pull'
    const strain = shove || tug ? ease(this.reaction / 0.075) * (1 - ease((this.reaction - 0.23) / 0.41)) : 0
    const brace = Math.max(this.hover * (1 - lift), strain) * (big ? 1 : fast ? 0.12 : 0.35)
    tracks.sample('brace', cycle, brace)
    pose[2] += 0.16 * brace
    pose[3] = mix(pose[3], shove && !p.pulled ? 0.58 : -0.43, brace)
    pose[11] += 0.32 * brace
    armWeight = mix(armWeight, 0.78, brace)
    const local = this.impulseAngle - p.yaw
    const side = Math.sin(local),
      forward = Math.cos(local)
    const impact = this.impact
    const hitTime = this.reaction * (big ? 0.83 : fast ? 1.18 : 1)
    sample(flinch, Math.min(0.39, hitTime), impact)
    const hurt = 1 - ease(hitTime / 0.39)
    tracks.sample(this.head ? 'headHit' : 'hurt', hitTime / 0.46, hurt * (1 - brace))
    pose[4] += style.lead * hurt * 0.13
    pose[2] += hurt * style.reach * 0.09
    const recoil = impact[1] * this.power,
      follow = impact[2] * this.power
    const launch = clamp(p.height * 2.7) * Number(p.stagger > 0 && !p.pulled)
    pose[1] += 0.054 * side * recoil
    pose[2] += impact[3]
    pose[3] += forward * (0.47 * recoil + 0.34 * launch)
    pose[4] -= 0.53 * side * recoil + 0.25 * side * launch
    pose[5] += recoil * (0.423 * this.twist + 0.21 * side)
    pose[6] += forward * 0.286 * follow
    pose[7] += 0.39 * follow * this.twist
    pose[9] -= 0.39 * follow * this.twist
    pose[11] += impact[4] * this.power + 0.42 * launch

    if (acid) {
      pose[3] += 0.36 * follow
      pose[4] += style.lead * 0.32 * recoil
      pose[6] -= 0.4 * recoil
    }
    if (boss) {
      const breakGuard = this.source === 'cut' ? 1.1 : this.source === 'shotgun' ? 0.68 : 0.33
      pose[5] += follow * breakGuard
      pose[3] -= hurt * breakGuard * 0.43
      pose[6] -= follow * 0.48
    }
    if (this.heavy) {
      // The shoulders turn first. Weight follows onto the catching leg.
      const catchStep = ease(this.reaction / 0.16) * (1 - ease((this.reaction - 0.18) / 0.27))
      pose[1] += side * 0.17 * catchStep
      pose[2] += 0.105 * catchStep
      pose[3] += 0.27 * catchStep
      pose[4] -= side * 0.26 * catchStep
      pose[5] += this.twist * (0.54 * recoil + 0.31 * catchStep)
      pose[6] -= 0.26 * follow
      pose[11] += 0.24 * catchStep
    }

    const drop = this.drop
    const collapse = clamp(age / fallTime)
    const fallAge = boss
      ? age * 0.44 + 0.56 * fallTime * ease((age - 0.19) / 0.58)
      : age + (big ? -0.1 : fast ? 0.065 : 0) * 4 * collapse * (1 - collapse)
    sample(fall, fallAge, drop)
    if (death) {
      const folding = ease(fallAge / 0.26) * (1 - ease((fallAge - 0.35) / 0.42))
      tracks.sample('collapse', collapse, ease(age / 0.19))
      armWeight = mix(armWeight, style.crumple ? 0.78 : 0.38, ease(age / 0.24))
      if (boss) {
        const kneel = ease(age / 0.23) * (1 - ease((age - 0.33) / 0.31))
        pose[2] += 0.35 * kneel
        pose[3] += 0.58 * kneel
        pose[5] -= 0.37 * kneel
        pose[6] += 0.43 * kneel
        pose[9] = mix(pose[9], -0.34, kneel)
        pose[10] = mix(pose[10], -0.29, kneel)
        armWeight *= 0.24
      } else if (mage) {
        // The spell collapses inward before the shoulders drop.
        pose[2] += 0.51 * folding
        pose[3] -= 0.37 * folding
        pose[5] -= 0.57 * folding
        pose[6] += 0.57 * folding
        armWeight *= 1 - 0.8 * folding
      } else if (style.crumple || acid) {
        pose[2] += 0.24 * folding
        pose[3] += 0.54 * folding
        pose[5] += style.lead * 0.56 * folding
        drop[2] *= 1 - 0.29 * folding
      }
    }
    const dead = death ? ease(age / 0.6) : 0
    pose[1] *= 1 - dead
    pose[2] *= 1 - dead
    pose[3] = mix(pose[3], drop[3] * forward, dead)
    pose[4] = mix(pose[4], -drop[3] * side, dead)
    pose[5] = mix(pose[5], 0.26 * this.twist, dead)
    pose[7] = mix(pose[7], -0.21, dead)
    pose[8] = mix(pose[8], -0.57, dead)
    pose[9] = mix(pose[9], -0.106, dead)
    pose[10] = mix(pose[10], -0.165, dead)
    pose[11] = mix(pose[11], drop[4], dead)

    if (boss && death) {
      // Knees buckle first. Both arms then settle out to the sides with the haft parallel to the street.
      pose[3] *= 1 - dead
      pose[4] *= 1 - dead
      pose[5] *= 1 - dead
      pose[9] *= 1 - dead
      pose[10] *= 1 - dead
      pose[11] = mix(pose[11], 1.22, dead)
      armWeight *= 1 - dead
    }
    const footing = catching ? (shove ? -catchStride : catchStride) : stride
    const maxLeft = this.left.aim(p, mesh, this.phase, footing, this.drive, pose[1], this.air, launch, dead)
    const maxRight = this.right.aim(p, mesh, this.phase, footing, this.drive, pose[1], this.air, launch, dead)
    const pelvis = Math.min(0.84 - pose[2], maxLeft, maxRight)
    this.left.solve(bones, pelvis, p.yaw)
    this.right.solve(bones, pelvis, p.yaw)
    mesh.position.set(pose[1] * mesh.scaling.x, p.height + (pelvis - 0.84) * mesh.scaling.y, 0)
    if (death) {
      const angle = death.zone === 'head' ? drop[2] + 0.42 * Math.sin(Math.PI * clamp(age / 0.48)) : drop[2]
      this.axis.set(boss ? -1 : forward, 0, boss ? 0 : -side)
      Quaternion.RotationAxisToRef(this.axis, angle, this.rotation)
      mesh.rotationQuaternion = this.rotation
      this.pivot.set(0, 0.84 * mesh.scaling.y, 0)
      this.pivot.rotateByQuaternionToRef(this.rotation, this.offset)
      const flight = !boss && thrown(death) ? Math.max(0, age * (4.83 - 9.2 * age)) : 0
      mesh.position.x -= this.offset.x
      mesh.position.z = -this.offset.z
      const descent = death.source === 'collapse' && p.height > 1 ? clamp((age / 0.77) ** 2) : drop[1]
      mesh.position.y =
        mix(pelvis * mesh.scaling.y + p.height, 0.272 * mesh.scaling.z, descent) + flight - this.offset.y
    }

    if (this.head) {
      const snap = Math.exp(-this.reaction * 7)
      pose[6] -= 1.05 * snap
      pose[3] -= 0.33 * snap
      pose[11] += 0.6 * snap
    }
    const values = tracks.values
    if (p.shocked && tick < p.shocked.until && !death) {
      const jolt = Math.sin(tick * 2.7) * Math.min(1, (p.shocked.until - tick) / 22)
      pose[3] += 0.11 * jolt
      pose[4] += 0.062 * jolt
      pose[7] -= 0.23 * jolt
      pose[9] += 0.27 * jolt
    }
    if (p.storm && !death) {
      const lift = ease(attack / 0.58) * (1 - ease((attack - 0.74) / 0.26)) * attacking
      pose[3] += 0.19 + exposed * 0.32 - lift * 0.45
      pose[4] += 0.14 * follow * side
      pose[7] = -0.46 - 2.37 * lift + 0.23 * pose[5]
      pose[9] = -0.48 - 2.37 * lift - 0.23 * pose[5]
      pose[8] = pose[10] = -0.36 - 0.39 * lift
      pose[11] = 0.31 + lift * 0.27
    }
    const restraint = p.bind ?? p.suction
    if (!death && (restraint || p.scorchedAt !== undefined)) {
      const caught = !!restraint
      const u = caught ? ease((tick - restraint!.start) / 6) : 1 - ease((tick - p.scorchedAt!) / 16)
      const dir = p.id % 2 ? 1 : -1
      const weight = (boss ? 0.38 : big ? 0.72 : 1) * u
      const twist = Math.sin((tick + p.id * 4) * 0.43)
      tracks.sample('brace', ((tick + p.id * 9) % 25) / 25, weight)
      armWeight *= 1 - weight
      pose[3] += weight * (caught ? 0.51 : -0.49)
      pose[4] += weight * dir * (0.16 + 0.1 * twist)
      pose[5] += weight * (dir * 0.31 + 0.12 * twist)
      pose[6] -= weight * 0.32
      pose[2] += weight * 0.09
      if (!boss) {
        pose[7] = mix(pose[7], caught ? 0.38 + 0.21 * twist : -2.76 + 0.31 * dir, weight)
        pose[9] = mix(pose[9], caught ? -0.25 + 0.28 * dir : -2.34 - 0.36 * dir, weight)
        pose[11] = mix(pose[11], 0.73 + 0.24 * twist, weight)
      }
    }
    if (p.rise && !death) {
      const u = clamp((tick - p.rise.start) / (p.rise.end - p.rise.start))
      const w = 1 - ease((u - 0.83) / 0.17),
        lead = p.id % 2,
        side = lead ? 1 : -1
      const v = this.climb
      sample(excavation, u, v)
      const effort = Math.sin(Math.PI * clamp((u - 0.45) / 0.45))
      const weight = big || boss ? 1.32 : fast ? 0.74 : 1
      mesh.position.y = mix(mesh.position.y, (v[1] - 0.065 * effort * weight) * mesh.scaling.y, w)
      mesh.position.x += side * v[3] * 0.32 * mesh.scaling.x * w
      mesh.position.z = effort * (fast ? 0.36 : 0.19) * mesh.scaling.z
      pose[3] = mix(pose[3], v[2] * weight, w)
      pose[4] = mix(pose[4], side * 0.19 * effort, w)
      pose[5] = mix(pose[5], side * v[3], w)
      pose[6] = mix(pose[6], -0.22 * effort, w)
      pose[11] = mix(pose[11], 0.27 + 0.23 * effort, w)
      armWeight *= 1 - w
      for (let i = 0; i < 2; i++) {
        const j = lead === i ? 0 : 2
        pose[7 + i * 2] = mix(pose[7 + i * 2], v[4 + j], w)
        pose[8 + i * 2] = mix(pose[8 + i * 2], v[5 + j], w)
        this.mixJoint(bones[6 + i * 2], v[8 + j], (i ? 1 : -1) * 0.23 * effort, w)
        this.mixJoint(bones[7 + i * 2], v[9 + j], 0, w)
        this.mixJoint(bones[10 + i], -0.45 * effort, 0, w)
      }
    }
    const baseWeight = (boss ? 0.23 : 0.32) * (1 - dead) * (1 - attacking)
    bones[0].setYawPitchRoll(
      pose[5] + baseWeight * values[C.Twist],
      pose[3] + baseWeight * values[C.Lean],
      pose[4] + baseWeight * values[C.Bank],
    )
    bones[1].setYawPitchRoll(
      -0.77 * pose[5] + baseWeight * values[C.HeadYaw],
      -0.89 * pose[3] + pose[6],
      this.neckTilt * (1 - attacking) * (1 - follow) +
        -0.48 * pose[4] +
        (fast ? -0.064 : 0.101) -
        side * follow * 0.27,
    )
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1
      const joint = 2 + 2 * i
      const sweep = Math.max(0, -pose[7 + i * 2] - 1.56)
      bones[joint].setYawPitchRoll(-sign * (0.104 + 0.36 * sweep), pose[7 + i * 2], sign * pose[11])
      Quaternion.SlerpToRef(bones[joint].rotationQuaternion, tracks.arms[i], armWeight, this.shoulder)
      bones[joint].setRotationQuaternion(this.shoulder)
      bones[joint + 1].setYawPitchRoll(
        0,
        mix(pose[8 + i * 2], values[i ? C.RightElbow : C.LeftElbow], armWeight),
        -sign * 0.093,
      )
    }
    if (boss) {
      // Wrist is parented to the forearm. Counter-rotate the animated chain so
      // the maul follows the authored arc even while its owner is leaning.
      const sweep = p.verdict === 'sweep',
        rush = p.verdict === 'rush'
      const swing = ease((attack - 0.76) / 0.26)
      const pitch = rush ? -1.27 : sweep ? 1.54 : -0.54 + 2.94 * swing
      const roll = sweep ? -1.37 + 2.71 * swing : -0.24
      const lower = Math.max(exposed, death ? ease(age / 0.26) : dead)
      Quaternion.RotationYawPitchRollToRef(
        sweep ? (1.5 - 3 * swing) * attacking : 0,
        mix(mix(0.035, pitch, attacking), death ? 0 : 1.85, lower),
        mix(mix(-1.32, roll, attacking), death ? -Math.PI / 2 : -0.93, lower),
        this.maul,
      )
      // The leading fist carries the pivot. Align the haft with the other palm
      // until the support hand releases for the swing, then catch it again.
      const support = this.support!
      const release = Math.max(lower, ease(attack / 0.58) * (1 - ease((attack - 1.22) / 0.4)))
      if (release < 1) {
        bones[0].computeAbsoluteMatrices()
        const { left, right, grip } = support
        Vector3.TransformCoordinatesFromFloatsToRef(-0.13, -0.39, 0.015, bones[3].getAbsoluteMatrix(), left)
        Vector3.TransformCoordinatesFromFloatsToRef(0.13, -0.39, 0.015, bones[5].getAbsoluteMatrix(), right)
        right.subtractInPlace(left).normalize()
        Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, right, grip)
        Quaternion.SlerpToRef(grip, this.maul, release, this.maul)
      }
      bones[0].rotationQuaternion.multiplyToRef(bones[4].rotationQuaternion, this.wrist)
      this.wrist.multiplyToRef(bones[5].rotationQuaternion, this.shoulder)
      this.shoulder.conjugateInPlace().multiplyToRef(this.maul, this.wrist)
      bones[12].setRotationQuaternion(this.wrist)
    }
    const flash = this.reaction < 0.055
    this.reaction += dt
    return flash
  }
}
