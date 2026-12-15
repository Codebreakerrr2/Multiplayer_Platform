import type { Bone } from '@babylonjs/core/Bones/bone'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { run } from './cartoon'
import { RUN, SPRINT, groundAt } from '../shared/game'

export type HeroMotion = {
  grounded: boolean
  vy: number
  land: number
  forward: number
  right: number
  turn: number
  brake: number
  height?: number
}

const tau = Math.PI * 2
const femur = Math.hypot(0.42, 0.015),
  shin = Math.hypot(0.41, 0.015)
const hipAngle = Math.atan2(0.015, 0.42),
  kneeAngle = hipAngle + Math.atan2(0.015, 0.41)

export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ease(t: number) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}

// The planted foot stays at a fixed point in the world. The short reach limit
// releases it early on course changes, corrections and camera-relative pivots.
class Leg {
  private planted = false
  private anchor = Vector3.Zero()
  private plane = Quaternion.Identity()
  private rotation = Quaternion.Identity()
  private shinWorld = Quaternion.Identity()
  private ankle = Quaternion.Identity()
  private hip = new Vector3()
  private offset: Vector3
  constructor(
    private index: number,
    side: number,
  ) {
    this.offset = new Vector3(0.099 * side, 0, 0)
  }

  solve(
    b: Bone[],
    root: TransformNode,
    pelvis: Vector3,
    rotation: Quaternion,
    contact: boolean,
    x: number,
    y: number,
    z: number,
    yaw: number,
    toe: number,
    slope: number,
  ) {
    const co = Math.cos(root.rotation.y),
      si = Math.sin(root.rotation.y)
    const dx = this.anchor.x - root.position.x,
      dz = this.anchor.z - root.position.z
    const px = dx * co - dz * si,
      pz = dx * si + dz * co
    if (contact && this.planted && Math.hypot(x - px, z - pz) < 0.155) {
      x = px
      z = pz
    } else if (contact) {
      this.anchor.set(root.position.x + x * co + z * si, 0, root.position.z + z * co - x * si)
    }
    this.planted = contact
    // Both terminal ramps rise along world X, even when the actor strafes.
    y += slope * (x * co + z * si)

    // Solve the knee in the plane containing the target and the foot's
    // heading. Undo pelvis twist before applying the solution to the hip.
    this.offset.rotateByQuaternionToRef(rotation, this.hip)
    this.hip.addInPlace(pelvis)
    x -= this.hip.x
    y = this.hip.y - y
    z -= this.hip.z
    const side = x * Math.cos(yaw) - z * Math.sin(yaw)
    const front = x * Math.sin(yaw) + z * Math.cos(yaw)
    const down = Math.hypot(y, side)
    const reach = Math.min(0.829, Math.max(0.05, Math.hypot(down, front)))
    const angle = Math.acos((reach * reach - femur * femur - shin * shin) / (2 * femur * shin))
    const bend = angle - kneeAngle
    const thigh =
      hipAngle - Math.atan2(front, down) - Math.atan2(shin * Math.sin(angle), femur + shin * Math.cos(angle))
    Quaternion.RotationYawPitchRollToRef(yaw, 0, Math.atan2(side, y), this.plane)
    Quaternion.RotationYawPitchRollToRef(0, thigh, 0, this.rotation)
    this.plane.multiplyToRef(this.rotation, this.shinWorld)
    rotation.conjugateToRef(this.plane)
    this.plane.multiplyToRef(this.shinWorld, this.rotation)
    b[this.index].setRotationQuaternion(this.rotation)
    b[this.index + 1].setYawPitchRoll(0, bend, 0)
    Quaternion.RotationYawPitchRollToRef(0, bend, 0, this.rotation)
    this.shinWorld.multiplyToRef(this.rotation, this.plane)
    const facing = root.rotation.y + yaw
    Quaternion.RotationYawPitchRollToRef(
      yaw,
      toe - slope * Math.sin(facing),
      slope * Math.cos(facing),
      this.rotation,
    )
    this.plane.conjugateInPlace().multiplyToRef(this.rotation, this.ankle)
    b[this.index + 2].setRotationQuaternion(this.ankle)
  }
}

export class Gait {
  private phase = 0
  private pace = 0
  private lead = 1
  private vx = 0
  private vz = 0
  private legs = [new Leg(9, -1), new Leg(12, 1)]
  private pelvis = Vector3.Zero()
  private rotation = Quaternion.Identity()
  wave = 0
  drive = 0
  lean = 0
  roll = 0
  turn = 0
  twist = 0
  brake = 0
  sprint = 0
  air = 0
  rise = 0
  fall = 0
  land = 0
  side = 0
  forward = 1
  slope = 0

  pose(
    b: Bone[],
    root: TransformNode,
    dt: number,
    speed: number,
    input: HeroMotion | undefined,
    breath: number,
    dash: number,
    dead: number,
    windup: number,
    impact: number,
  ) {
    const grounded = input?.grounded ?? true
    const vy = input?.vy ?? 0
    const blend = 1 - Math.exp(-dt * 17)
    const actual = Math.min(SPRINT, speed) * (1 - dead)
    const surge = clamp((actual - this.pace) / 3)
    this.brake = Math.max(input?.brake ?? 0, clamp((this.pace - actual) / 4)) * (1 - dash)
    this.pace = mix(this.pace, actual, blend)
    this.sprint = ease((this.pace - RUN) / (SPRINT - RUN))
    this.turn = mix(this.turn, input?.turn ?? 0, blend)
    this.air = grounded ? 0 : mix(this.air, 1, 1 - Math.exp(-dt * 29))
    this.rise = clamp(vy / 8) * this.air
    this.fall = clamp(-vy / 7) * this.air
    this.land = input?.land ?? 0
    const moving = actual > 0.01 || dash > 0
    this.vx = mix(this.vx, moving ? (input?.right ?? 0) : 0, blend)
    this.vz = mix(this.vz, moving ? (input?.forward ?? 1) : 0, blend)
    const norm = Math.max(1, Math.hypot(this.vx, this.vz))
    this.side = this.vx / norm
    this.forward = this.vz / norm

    const { side, forward, air, sprint, brake, fall, rise, land, turn } = this
    const p = root.position
    this.slope = (groundAt(p.x + 0.34, p.z) - groundAt(p.x - 0.34, p.z)) / 0.68
    const incline = Math.abs(this.slope) * (1 - air)
    const activity = clamp(this.pace / 2.5)
    const frequency = run.pace + 0.106 * this.pace
    this.drive = activity * (1 - air) * (1 - dash)
    this.phase = (this.phase + dt * frequency * this.drive) % 1
    if (grounded) this.lead = this.phase < 0.5 ? -1 : 1
    this.wave = Math.cos(tau * (this.phase - 0.088)) * this.drive
    const lateral = Math.abs(side)
    const bob = -0.035 * this.drive * Math.cos(tau * 2 * (this.phase - 0.075))
    const dip =
      0.023 +
      (0.088 + 0.03 * sprint + 0.16 * incline) * this.drive +
      0.12 * dash +
      0.411 * dead +
      Math.max(0.19 * land, 0.068 * brake, 0.041 * surge) +
      0.078 * windup +
      0.043 * impact
    const weight = 0.024 * this.wave + 0.018 * (1 - activity) + 0.044 * side * activity
    this.pelvis.set(weight, 0.93 - dip + bob + 0.005 * breath, 0.043 * (surge - brake) * forward)
    const hipYaw = 0.094 * this.wave + 0.21 * side + 0.047 * turn
    Quaternion.RotationYawPitchRollToRef(hipYaw, 0, -0.045 * this.wave - 0.045 * turn, this.rotation)
    b[0].setPosition(this.pelvis)
    b[0].setRotationQuaternion(this.rotation)

    // At sprint the upper body drops into a low, trailing-arm silhouette.
    // Braking moves the hips ahead of the chest while the knees absorb speed.
    this.lean =
      activity * (run.lean + 0.37 * sprint) * (0.42 + 0.58 * forward) +
      0.13 * surge -
      0.27 * brake * forward +
      0.28 * land +
      0.13 * air -
      0.22 * rise +
      0.1 * fall +
      0.44 * dash * forward
    this.roll = -0.19 * side * activity - 0.19 * turn - 0.37 * dash * side + 0.13 * side * brake
    this.twist = -0.25 * this.wave - 0.29 * side + 0.16 * turn
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1
      const cycle = (this.phase + k * 0.5) % 1
      // Adjust the planted interval to actual travel. Shorten lateral
      // strides and stagger the feet front-to-back for crossing steps.
      const distance = run.stride * (0.92 + 0.19 * sprint) * (1 - 0.42 * lateral) * (1 - 0.62 * incline)
      const travel = Math.min(distance, (this.pace * run.support) / frequency)
      const support = Math.min(run.support, (travel * frequency) / Math.max(0.01, this.pace))
      const recovery = clamp((cycle - support) / (1 - support))
      const lift = Math.sin(recovery * Math.PI)
      const sweep =
        travel *
        (0.5 -
          clamp(cycle / Math.max(0.01, support)) +
          ease(recovery) +
          (0.17 + 0.16 * sprint) * (2 * recovery - 1) * lift)
      const width = 0.172 - 0.057 * activity + 0.079 * land + 0.077 * windup + 0.083 * impact + 0.044 * brake
      let x = width * s + sweep * side
      let z = (0.1 * (1 - activity) + 0.13 * lateral + 0.097 * land + 0.081 * windup) * s + sweep * forward
      let y = 0.097 + run.lift * (1.63 + 0.9 * sprint) * lift * activity
      let toe = (0.75 + 0.42 * sprint) * lift * (1 - recovery) * activity
      const lead = s === this.lead
      // A driving knee at take-off, a compact apex and an extending leg
      // before touchdown. Keep the lead leg fixed for the entire jump.
      x = mix(x, s * 0.2 + side * (lead ? 0.17 : -0.19), air)
      y = mix(y, lead ? 0.39 - 0.22 * fall : 0.29 + 0.14 * rise - 0.055 * fall, air)
      z = mix(z, lead ? 0.39 - 0.19 * fall : -0.27 - 0.13 * rise, air)
      toe = mix(toe, lead ? 0.41 - 0.29 * fall : 1.04 - 0.25 * fall, air)
      x = mix(x, s * (0.17 + 0.19 * lateral), dash)
      z = mix(z, s * (0.27 - 0.12 * lateral), dash)
      y += 0.115 * dash * (s * (side || forward) < 0 ? 1 : 0)
      z = mix(z, -0.26 + s * 0.082, dead)
      const contact = grounded && cycle < support && !dash && !dead
      const yaw = s * (0.12 - 0.057 * activity) + 0.38 * side + 0.14 * turn
      this.legs[k].solve(
        b,
        root,
        this.pelvis,
        this.rotation,
        contact,
        x,
        y,
        z,
        yaw,
        toe + 2.34 * dead,
        this.slope * (1 - air),
      )
    }
  }
}
