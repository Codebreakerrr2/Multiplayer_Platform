import type { Bone } from '@babylonjs/core/Bones/bone'
import { compression as rageCompression } from './rageEntry'
import type { RageBoxing } from './rageBoxing'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { JUMP, RUN, SPRINT, groundAt } from '../shared/game'
import { Channel as C, Tracks, clamp, ease, mix } from './motionClips'
export { clamp, ease, mix } from './motionClips'

export type HeroMotion = {
  grounded: boolean
  vy: number
  forward: number
  right: number
  turn: number
  brake: number
  height?: number
  boostTicks?: number
  stroke?: string
  spin?: number
  rageAge?: number
  boxing?: boolean
  fist?: RageBoxing
}

const femur = Math.hypot(0.42, 0.015),
  shin = Math.hypot(0.41, 0.015)
const hipAngle = Math.atan2(0.015, 0.42),
  kneeAngle = hipAngle + Math.atan2(0.015, 0.41)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

class Leg {
  planted = false
  readonly anchor = Vector3.Zero()
  private heading = 0
  private plane = Quaternion.Identity()
  private rotation = Quaternion.Identity()
  private shinWorld = Quaternion.Identity()
  private ankle = Quaternion.Identity()
  private hip = new Vector3()
  private offset: Vector3
  private residual = Vector3.Zero()
  private release = 1
  private stepping = false
  private x = 0
  private y = 0
  private z = 0
  private yaw = 0
  private toe = 0
  private slope = 0

  constructor(
    private index: number,
    side: number,
  ) {
    this.offset = new Vector3(0.099 * side, 0, 0)
  }

  // Capture an ankle in world space at heel strike. Roll the other foot
  // through the air. At a sharp pivot release a grip before the knee twists
  // behind the hip. Never modify the root supplied by the network.
  target(
    root: TransformNode,
    rotation: Quaternion,
    pelvis: Vector3,
    contact: boolean,
    x: number,
    y: number,
    z: number,
    yaw: number,
    toe: number,
    grounded: boolean,
    touchdown: boolean,
    dt: number,
    boxingStep: boolean,
  ) {
    const angle = root.rotation.y
    const co = Math.cos(angle),
      si = Math.sin(angle)
    const p = root.position
    // A deliberately lifted boot must be free of the old idle anchor, even
    // when a slow frame skips directly to the new contact or back to guard.
    const wasPlanted = this.planted && !boxingStep && !this.stepping
    if (boxingStep || this.stepping) {
      this.release = 1
      this.planted = false
    }
    this.stepping = boxingStep
    if (touchdown && contact) {
      // Catch the body where the boots actually arrive. A mid-air stop
      // can leave the next run key far from the final airborne pose.
      const distance = Math.hypot(x - this.x, z - this.z)
      const reach = Math.min(1, (4 * dt) / Math.max(distance * root.scaling.x, 0.0001))
      x = mix(this.x, x, reach)
      z = mix(this.z, z, reach)
      yaw = mix(this.yaw, yaw, reach)
    }
    if (contact && wasPlanted) {
      const dx = this.anchor.x - p.x,
        dz = this.anchor.z - p.z
      const px = (dx * co - dz * si) / root.scaling.x,
        pz = (dx * si + dz * co) / root.scaling.z
      const localYaw = wrap(this.heading - angle)
      if (
        Math.hypot(px - this.offset.x, pz) < 0.53 &&
        Math.abs(localYaw) < 1.02 &&
        Math.hypot(px - x, pz - z) < 0.46
      ) {
        x = px
        z = pz
        yaw = localYaw
      } else {
        contact = false
      }
    }
    // When leaving an authored contact early, blend out only the error
    // between our world-space lock and the new clip. Keep the next strike sharp.
    if (wasPlanted && !contact) {
      this.residual.set(this.x - x, this.y - y, this.z - z)
      this.release = 0
    }
    if (contact) this.release = 1
    if (this.release < 1) {
      this.release += dt / 0.095
      const decay = 1 - ease(this.release)
      x += this.residual.x * decay
      z += this.residual.z * decay
      yaw = mix(yaw, this.yaw, decay)
      if (!grounded) y += this.residual.y * decay
    }
    const wx = p.x + x * co * root.scaling.x + z * si * root.scaling.z,
      wz = p.z + z * co * root.scaling.z - x * si * root.scaling.x
    const floor = groundAt(wx, wz)
    if (contact && !this.planted) {
      this.anchor.set(wx, floor, wz)
      this.heading = angle + yaw
    }
    this.planted = contact
    this.x = x
    this.z = z
    this.y = y
    this.yaw = yaw
    this.toe = toe
    this.slope = 0
    if (grounded) {
      // Ignore the drop beyond the edge of a raised deck.
      const offset = floor - p.y
      if (Math.abs(offset) < 0.26) {
        this.y += offset / root.scaling.y
        const rise = (groundAt(wx + 0.07, wz) - groundAt(wx - 0.07, wz)) / 0.14
        if (Math.abs(rise) < 0.5) this.slope = rise
      }
    }
    this.offset.rotateByQuaternionToRef(rotation, this.hip)
    // Share one pelvis correction between the two independent leg chains.
    // Without this bound, a nominally locked foot drifts at full extension.
    const radial = (x - this.hip.x - pelvis.x) ** 2 + (z - this.hip.z - pelvis.z) ** 2
    return contact ? this.y - this.hip.y + Math.sqrt(Math.max(0.12, 0.828 ** 2 - radial)) : Infinity
  }

  solve(b: Bone[], root: TransformNode, pelvis: Vector3, rotation: Quaternion, pivot: number) {
    const { toe, slope } = this
    const yaw = this.yaw + pivot
    const x = this.x - this.hip.x - pelvis.x
    const y = this.hip.y + pelvis.y - this.y
    const z = this.z - this.hip.z - pelvis.z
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

// One instance per avatar, including the interpolated partner. The shared
// phase is measured in strides, so changing clips doesn't switch support legs.
export class Gait {
  readonly tracks = new Tracks()
  private phase = 0
  private clock = 0
  private pace = 0
  private sustained = 0
  private airborne = 0
  private landing = 1
  private guardTime = 0
  private previous = Vector3.Zero()
  private first = true
  private legs = [new Leg(9, -1), new Leg(12, 1)]
  private pelvis = Vector3.Zero()
  private rotation = Quaternion.Identity()
  step: Vector3 | null = null
  stridePhase = 0
  rageRun = 0
  wave = 0
  drive = 0
  lean = 0
  roll = 0
  turn = 0
  twist = 0
  brake = 0
  sprint = 0
  ninja = 0
  air = 0
  rise = 0
  fall = 0
  land = 0
  side = 0
  forward = 0
  slope = 0

  pose(
    b: Bone[],
    root: TransformNode,
    dt: number,
    speed: number,
    input: HeroMotion | undefined,
    dash: number,
    dead: number,
    windup: number,
    impact: number,
    hurtAge: number,
  ) {
    const p = root.position
    const distance = this.first
      ? 0
      : Math.hypot(p.x - this.previous.x, p.z - this.previous.z) / root.scaling.x
    this.previous.copyFrom(p)
    this.first = false
    this.clock += dt
    const grounded = input?.grounded ?? true
    const vy = input?.vy ?? 0
    const actual = Math.min(SPRINT, speed) * (1 - dead)
    const follow = 1 - Math.exp(-dt * 17)
    const moving = actual > 0.08
    const launch = clamp((actual - this.pace) / 4)
    this.brake =
      mix(this.brake, Math.max(input?.brake ?? 0, clamp((this.pace - actual) / 4)), 1 - Math.exp(-dt * 26)) *
      (1 - dash)
    this.pace = mix(this.pace, actual, follow)
    this.sprint = ease((this.pace - RUN) / (SPRINT - RUN))
    const jog = ease((this.pace - 1.85) / 2.75)
    const activity = ease(this.pace / 1.65)
    const directionBlend = 1 - Math.exp(-dt * 26)
    this.side = mix(this.side, moving ? (input?.right ?? 0) : 0, directionBlend)
    this.forward = mix(this.forward, moving ? (input?.forward ?? 1) : 0, directionBlend)
    this.turn = mix(this.turn, input?.turn ?? 0, follow)
    const { side, forward, brake, turn, sprint } = this
    const lateral = Math.abs(side)
    if (actual > RUN + 1.6 && grounded && !dash && forward > 0.62)
      this.sustained = Math.min(0.36, this.sustained + dt)
    else this.sustained = Math.max(0, this.sustained - 2.2 * dt)
    this.ninja = ease((this.sustained - 0.075) / 0.255) * sprint * (1 - dash)
    const ninja = this.ninja

    const touchdown = grounded && this.airborne > 0
    if (touchdown) this.landing = 0
    else this.landing += dt
    this.airborne = grounded ? 0 : this.airborne + dt
    this.air = grounded ? 0 : ease(this.airborne / 0.11)
    this.rise = clamp(vy / JUMP) * this.air
    // A remote vertical velocity can already be interpolating towards zero
    // while grounded is still false. Keep extending the legs until contact.
    this.fall = grounded || vy >= 0 ? 0 : Math.max(this.fall, clamp(-vy / JUMP) * this.air)
    this.land = (1 - ease((this.landing - 0.08) / 0.24)) * (grounded ? 1 : 0)
    this.drive = activity * (1 - this.air) * (1 - dash)
    const { air, land, drive } = this
    this.slope = (groundAt(p.x + 0.34, p.z) - groundAt(p.x - 0.34, p.z)) / 0.68
    if (Math.abs(this.slope) > 0.5) this.slope = 0
    const stride = mix(1.54, mix(2.94, 4.12, sprint), jog) * (1 - 0.18 * lateral)
    const previous = this.phase
    if (grounded && !touchdown && dash < 0.12 && distance < 1.8) this.phase += distance / stride
    const phase = this.phase % 1
    this.stridePhase = phase
    this.rageRun = input?.boxing ? drive * (0.65 + 0.23 * jog + 0.12 * sprint) * (1 - dead) : 0
    const footsteps = Math.floor(2 * this.phase) - Math.floor(2 * previous)
    this.step = null

    const layers = this.tracks
    layers.sample('idle', (this.clock / 2.5) % 1)
    layers.sample('walk', phase, activity)
    // The jog clip's heel arrives one source frame after the loop point.
    layers.sample('jog', (phase + 1 / 22) % 1, activity * jog)
    layers.sample('sprint', phase, activity * sprint)
    const prepare = ease(this.fall / 0.78) * (1 - ease((input?.height ?? 1) / 1.18))
    if (air > 0) {
      // Follow the vertical speed and the actual distance to the floor.
      // Launch, hang and prepare-to-land still line up on the raised deck.
      const arc = clamp((JUMP - vy) / (JUMP * 2))
      layers.sample('jump', 0.054 + 0.94 * ease(arc * 1.7), air)
      layers.sample('float', clamp(this.airborne / 2.5), ease((arc - 0.37) / 0.24) * air)
      layers.sample('land', 0, prepare)
    }
    if (land > 0) layers.sample('land', clamp(this.landing * 2.15), land * (1 - 0.45 * activity))
    if (hurtAge >= 0)
      layers.sample('hurt', hurtAge * 3, ease(hurtAge / 0.044) * (1 - ease((hurtAge - 0.09) / 0.22)) * 0.75)
    const frame = layers.values
    this.wave = clamp(0.5 + (frame[C.LeftFoot + 2] - frame[C.RightFoot + 2]) * 0.48) * 2 * drive - drive
    const wave = this.wave
    const shift = 0.055 * side * activity - 0.045 * turn
    const second = (input?.boostTicks ?? 0) / 30
    const coil = ease(second / 0.14) * (1 - ease((second - 0.31) / 0.15)) * air
    const extend = ease((second - 0.33) / 0.13) * (1 - ease((second - 0.46) / 0.14)) * air
    const spin = Math.sin(Math.PI * (input?.spin ?? 0))
    const liftStrike = input?.stroke === 'slash5',
      slam = input?.stroke === 'slash6',
      dive = input?.stroke === 'slash7'
    const torque = liftStrike
      ? 0.32
      : slam
        ? 0.17
        : dive
          ? 0.4
          : input?.stroke === 'slash2'
            ? -0.19
            : input?.stroke === 'slash1'
              ? 0.21
              : 0.12
    const fist = input?.fist
    const entry = input?.rageAge ?? Infinity
    const guard = input?.boxing ? ease((entry - .74) / .34) : 0
    // Bounce on alternate feet between combinations. Start at double support
    // so the last recovery step can settle before the next weight transfer.
    const shuffle = guard > 0 && !fist && grounded && !moving && !dead && !dash && !touchdown
    this.guardTime = shuffle ? this.guardTime + dt : 0
    const bounce = (this.guardTime / .68) % 1
    const transfer = guard * Math.sin(bounce * Math.PI * 2)
    const weight = grounded ? 1 - .55 * drive : 0
    const hipYaw =
      (fist?.yaw ?? 0) +
      (input?.stroke?.startsWith('slash') ? torque : 0) * (windup - impact) +
      0.18 * coil +
      frame[C.HipYaw] * (1 - 0.72 * air) +
      0.08 * wave +
      0.15 * side +
      0.14 * turn
    Quaternion.RotationYawPitchRollToRef(hipYaw, 0, frame[C.HipRoll] * 0.72 - 0.075 * turn, this.rotation)
    const compression = land * clamp((0.9 - frame[C.HipY]) * 2.4)
    const dip =
      (fist ? fist.dip : .21 * rageCompression(entry) + guard * (.066 - .033 * transfer * transfer)) * weight +
      (liftStrike ? 0.14 * windup : slam ? 0.15 * impact : 0) +
      0.07 * coil -
      0.062 * extend +
      0.045 * launch +
      0.085 * brake +
      0.11 * dash +
      0.42 * dead +
      0.062 * windup +
      0.043 * impact +
      0.045 * ninja +
      0.045 * Math.abs(turn)
    const centre = mix(0.89, 0.82, jog)
    const height = mix(centre + 0.62 * (frame[C.HipY] - centre), frame[C.HipY], air)
    this.pelvis.set(frame[C.HipX] + shift, height - dip, frame[C.HipZ] + 0.047 * (launch - brake) * forward)
    if (fist) {
      this.pelvis.x += fist.x * weight
      this.pelvis.z += fist.z * weight
    } else if (shuffle) {
      this.pelvis.x += .048 * transfer
      this.pelvis.z -= .04 * transfer
    }
    this.twist = frame[C.Twist] * mix(0.62, 0.24, ninja) - 0.19 * side + 0.22 * turn
    this.lean =
      0.31 * coil -
      0.21 * extend +
      frame[C.Lean] *
        (1 - 0.67 * land) *
        (1 - 0.47 * brake) *
        (0.42 + 0.58 * Math.max(0, forward) + 0.58 * (1 - activity)) +
      0.24 * ninja +
      0.2 * launch -
      0.36 * brake * forward +
      0.29 * compression +
      0.46 * dash * forward
    this.roll =
      frame[C.Bank] * 0.56 - 0.19 * side * activity - 0.26 * turn - 0.44 * dash * side + 0.15 * side * brake

    const support = mix(0.39, 0.72 / stride, jog) * (1 - 0.26 * lateral)
    const sweep = stride * support
    let ceiling = Infinity
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1
      const cycle = (phase + 0.5 * k) % 1
      const i = k ? C.RightFoot : C.LeftFoot
      const leg = this.legs[k]
      let contact =
        grounded && !dead && dash < 0.04 && ((!moving && activity < 0.35) || cycle < support || touchdown)
      const recovery = clamp((cycle - support) / (1 - support))
      const weight = ease(recovery * 5) * ease((1 - recovery) * 5)
      const stroke = mix(sweep * (clamp(cycle / support) * -1 + 0.5), sweep * 0.5, ease(recovery))
      // Preserve source lift and follow-through between the locked intervals.
      const reach = mix(stroke, frame[i + 2] * (1 - 0.24 * lateral), weight)
      const width = 0.17 - 0.056 * activity + 0.04 * land + 0.072 * (windup + impact) + 0.075 * brake
      let x = width * s + reach * side * activity + 0.3 * (frame[i] - 0.09 * s) * drive
      let z = (0.14 * (1 - activity) + 0.15 * lateral + 0.093 * windup) * -s + reach * forward * activity
      // Both feet take weight on touchdown, even if the suspended run
      // cycle is halfway through a high swing. Resume lift on the next step.
      const lift = drive * weight * (1 - land)
      let y = 0.1 + Math.max(0, frame[i + 1] - 0.1) * lift
      let toe = clamp(frame[i + 4] / 1.24) * 1.24 * lift
      // More heel recovery, then drive the knee through. Leave the support foot locked.
      const bound = this.rageRun * lift
      y += bound * (.1 + .065 * (1 - recovery))
      toe += .33 * bound * (1 - recovery)
      z += bound * .095 * forward * (2 * recovery - 1)
      // Reach towards the next stride before touching the floor, especially
      // when the jump started at speed and the player released the keys.
      const tucked = air * (1 - prepare)
      x = mix(x, frame[i] + side * 0.12, tucked)
      z = mix(z, frame[i + 2] + (k ? -0.14 : 0.23) * (1 - this.fall), tucked)
      y = mix(y, Math.max(0.102, frame[i + 1]), tucked)
      toe = mix(toe, frame[i + 4], tucked)
      y += coil * (k ? 0.38 : 0.32) + spin * (k ? 0.14 : 0.03) + (dive && k ? 0.21 * windup : 0)
      z += coil * (k ? 0.24 : 0.16) - extend * 0.14 + (slam ? -0.11 * s * impact : 0)
      y = mix(y, 0.13, extend * 0.88)
      toe += 0.45 * extend
      x = mix(x, s * (0.19 + 0.23 * lateral), dash)
      z = mix(z, -s * (0.28 - 0.16 * lateral), dash)
      y += 0.16 * dash * (s * (side || forward) < 0 ? 1 : 0)
      z = mix(z, -0.26 + s * 0.082, dead)
      // Running, jumping and dodging retain their normal gait and hitbox.
      const step = grounded && !moving && !dead && !dash && !touchdown && fist?.side === s
      const skip = shuffle ? Math.max(0, -s * transfer) ** 2 : 0
      if (step && fist) {
        x += s * fist.stepOut
        z += fist.stepForward
        y += fist.stepUp
        toe += fist.stepToe
        contact = fist.stepUp < .003
      } else if (skip > .001) {
        y += .068 * skip
        z -= s * .06 * skip
        toe += .21 * skip
        contact = false
      }
      const yaw = 0.1 * s + 0.28 * side + 0.12 * turn + 0.24 * Math.min(0.5, Math.max(-0.5, frame[i + 3]))
      const cap = leg.target(
        root,
        this.rotation,
        this.pelvis,
        contact,
        x,
        y,
        z,
        yaw,
        toe + 2.34 * dead,
        grounded,
        touchdown,
        dt,
        step || skip > .001,
      )
      ceiling = Math.min(cap, ceiling)
      if (
        footsteps &&
        (phase < 0.5 ? 0 : 1) === k &&
        actual > 1 &&
        !touchdown &&
        this.landing > 0.12 &&
        grounded &&
        !dash
      ) {
        this.step = leg.planted ? leg.anchor : p
      }
      // Free hand counterbalances the blade. Keep the elbow behind the
      // waist during a sustained ninja sprint. Open both arms on a skid.
      if (k) layers.arm(k, 0.08, 0.28 + 0.26 * wave, 0.36, -0.72 + 0.17 * wave, 0.47 * drive)
      layers.arm(k, s * 0.12, 0.91 + 0.11 * s * wave, 0.34 * s, -0.25 - 0.09 * s * wave, ninja)
      layers.arm(
        k,
        -s * 0.18,
        -0.34 + s * 0.29 * turn,
        s * (0.6 + 0.16 * Math.abs(turn)),
        -0.69,
        clamp(0.7 * brake + 0.47 * Math.abs(turn)),
      )
      layers.arm(k, -s * 0.15, 0.74 * forward - s * 0.91 * side, s * (0.49 + 0.32 * lateral), -0.24, dash)
      layers.arm(k, s * 0.28, -1.37, s * 0.61, -1.32, coil)
      layers.arm(k, -s * 0.16, 0.54, s * 0.86, -0.28, extend)
      layers.arm(k, 0, -0.8, 0.45 * s, -0.27, dead)
    }
    this.pelvis.y = Math.min(ceiling, this.pelvis.y)
    b[0].setPosition(this.pelvis)
    b[0].setRotationQuaternion(this.rotation)
    for (let k = 0; k < 2; k++) {
      // Pivot the driving foot without changing its planted anchor.
      const pivot = fist && fist.yaw * (k ? 1 : -1) < 0 ? fist.yaw * .78 * weight : 0
      this.legs[k].solve(b, root, this.pelvis, this.rotation, pivot)
    }
  }
}
