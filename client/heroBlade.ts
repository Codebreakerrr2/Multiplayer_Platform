import type { Bone } from '@babylonjs/core/Bones/bone'
import { Quaternion } from '@babylonjs/core/Maths/math.vector'
import { HZ, POWERS, SLASHES, type Strike } from '../shared/game'
import { clamp, ease, mix, type Gait } from './heroMotion'

export type Slash = `slash${Strike}`
type Technique = Slash | 'cut'

// Angular channels in radians. Wrist orientation is relative to the avatar,
// torso and arms are relative to their parent joints.
type Pose = [
  yaw: number,
  pitch: number,
  roll: number,
  twist: number,
  lean: number,
  bank: number,
  armYaw: number,
  shoulder: number,
  elbow: number,
  spread: number,
  freeYaw: number,
  freeShoulder: number,
  freeElbow: number,
  freeSpread: number,
]

function clip(
  timing: { windup: number; duration: number },
  halfArc: number,
  release: number,
  keys: [Pose, Pose, Pose, Pose, Pose, Pose],
) {
  const { windup, duration } = timing
  const end = windup + halfArc
  const times = [0, windup - halfArc, windup, end, (end + duration) / 2, duration]
  // Monotone cubic tangents: move through contact at full speed, but don't
  // overshoot joint angles where the animation reverses. Precompute once.
  const velocities = keys.map((pose, i) =>
    pose.map((value, j) => {
      if (!i || i === keys.length - 1) return 0
      const a = (value - keys[i - 1][j]) / (times[i] - times[i - 1])
      const b = (keys[i + 1][j] - value) / (times[i + 1] - times[i])
      return a * b <= 0 ? 0 : ((i === 2 ? 2.85 : 2) * a * b) / (a + b)
    }),
  )
  return { windup, halfArc, release, times, keys, velocities }
}

// Entry, anticipation, contact, extension, recoil and link to the next
// attack. Arm and torso lead at different times in each silhouette.
// prettier-ignore
const clips = {
  slash1: clip(SLASHES[1], 1.75, 6.3, [
    [ 2.03, .24,-.15,   .21, .22, .08,   .14, .26,-.96,.41,   .22,-.57,-1.08,.32],
    [ 1.61, .10,-.27,   .54, .12, .15,   .72,-.72,-.99,.64,   .39,-.74,-1.35,.35],
    [-.06, .02,-.58,  -.22, .18,-.04,  -.16,-1.52,-.37,.13,  -.16, .15, -.88,.57],
    [-1.57,.06,-.45,  -.96, .23,-.21,  -.61,-1.52,-.45,.04,  -.53, .78, -.55,.73],
    [-1.44,.22,-.18,  -.83, .21,-.13,  -.68,-1.22,-.77,.03,  -.32, .64, -.71,.54],
    [-1.26,.39, .03,  -.67, .21,-.08,  -.62,-1.05,-.91,.07,  -.14, .39, -.92,.41],
  ]),
  slash2: clip(SLASHES[2], 2.1, 5.7, [
    [-1.26,.39, .03,  -.67, .21,-.08,  -.62,-1.05,-.91,.07,  -.14, .39, -.92,.41],
    [-1.34,.49, .15,  -.88, .29,-.19,  -.64,-1.21,-.48,.06,  -.36, .76, -.81,.55],
    [-.04, .01,-.24,  -.14, .14, .02,  -.39,-1.49,-.37,.16,  -.28, .29, -.95,.65],
    [1.53,-.57,-.61,   .63,-.06, .16,   .55,-1.91,-.44,.35,   .18,-.51,-1.15,.42],
    [1.73,-.84,-.48,   .46,-.08, .11,   .38,-1.96,-.73,.46,   .39,-.78,-1.27,.28],
    [1.21,-.94,-.35,   .28, .02, .04,   .26,-1.88,-.96,.44,   .31,-.85,-1.03,.31],
  ]),
  slash3: clip(SLASHES[3], 2.7, 6.1, [
    [1.21,-.94,-.35,   .28, .02, .04,   .26,-1.88,-.96,.44,   .31,-.85,-1.03,.31],
    [ .54,-1.3,-.48,   .42,-.19, .16,   .15,-2.61,-.59,.41,   .47,-1.16,-.71,.32],
    [-.08,-.13, .02,  -.18, .19,-.04,  -.26,-1.72,-.36,.27,   .01,-.43,-.86,.48],
    [-.4,  .57, .41,  -.54, .55,-.25,  -.36,-1.51,-.32,.08,  -.58, .69,-.39,.76],
    [-.53, .39, .27,  -.49, .37,-.17,  -.44,-1.22,-.68,.22,  -.42, .41,-.64,.52],
    [ .81, .22,-.08,   .07, .16, .04,   .04,-.47,-1.07,.31,   .07,-.12,-.91,.34],
  ]),
  // Pivot on the lead foot with the blade extended. The mesh rotates around
  // its vertical axis, independently of camera heading and locomotion.
  slash4: clip(SLASHES[4],2.2,6,[
    [.81,.22,-.08,.07,.16,.04,.04,-.47,-1.07,.31,.07,-.12,-.91,.34],
    [-.86,.34,.36,-.77,.32,-.21,-.57,-1.12,-.9,.26,-.32,-.62,-1.24,.23],
    [0,.02,-.31,-.23,.17,.07,-.24,-1.51,-.25,.18,-.21,.56,-.63,.65],
    [.09,.04,-.45,-.04,.21,.17,-.05,-1.48,-.18,.21,-.15,.84,-.35,.8],
    [.04,.15,-.6,.15,.29,.12,.02,-1.45,-.24,.18,.16,.58,-.54,.72],
    [.98,.84,-.49,.62,.34,.17,.46,-.69,-.73,.54,.27,-.8,-1.03,.34],
  ]),
  slash5: clip(SLASHES[5],2.25,6.3,[
    [.98,.84,-.49,.62,.34,.17,.46,-.69,-.73,.54,.27,-.8,-1.03,.34],
    [.64,1.08,-.32,.56,.52,.33,.41,-.49,-.53,.39,.33,-.91,-1.52,.46],
    [.03,.19,.07,-.16,.11,.08,-.28,-1.29,-.39,.14,-.38,.22,-.84,.5],
    [-.46,-1.31,.48,-.59,-.3,-.24,-.39,-2.62,-.25,.28,-.48,.63,-.43,.68],
    [-.72,-1.52,.31,-.46,-.19,-.18,-.23,-2.69,-.62,.39,-.07,.21,-.8,.47],
    [-.24,-1.27,.02,.08,-.07,.04,.08,-2.45,-.72,.35,.29,-.9,-1.22,.25],
  ]),
  slash6: clip(SLASHES[6],2.4,3.8,[
    [-.24,-1.27,.02,.08,-.07,.04,.08,-2.45,-.72,.35,.29,-.9,-1.22,.25],
    [.12,-2.34,.12,.32,-.35,.02,.12,-2.96,-1.11,.29,.42,-2.48,-.98,.12],
    [0,-.04,0,-.16,.34,-.03,-.31,-1.91,-.26,.11,.32,-1.73,-.6,.12],
    [-.11,.94,.06,-.44,.81,-.14,-.32,-1.09,-.24,.14,.27,-1.02,-.51,.18],
    [-.16,.75,.19,-.3,.68,-.08,-.21,-.94,-.44,.22,.11,-.39,-.65,.42],
    [1.32,.32,-.12,.13,.24,.05,.22,-.24,-.8,.37,.09,-.4,-.79,.31],
  ]),
  slash7: clip(SLASHES[7],1.85,3,[
    [1.61,.14,-.41,.2,.11,.15,.54,-.74,-.88,.55,-.25,-.6,-1,.6],
    [1.48,-.77,-.7,.78,-.18,.43,.78,-1.95,-.61,.69,-.31,-1.46,-.42,.84],
    [.02,.57,-.52,-.19,.47,-.22,-.2,-1.38,-.31,.16,-.51,-.38,-.46,1.14],
    [-1.22,.89,-.21,-.91,.56,-.44,-.68,-1.07,-.42,.1,-.38,.54,-.17,.98],
    [-1.51,.41,.13,-.78,.41,-.21,-.54,-1.02,-.71,.19,-.41,.34,-.68,.74],
    [.86,.13,-.16,.12,.21,.08,.28,-.58,-.8,.47,.12,-.55,-.83,.43],
  ]),
  cut: clip({windup: POWERS.cut.windup, duration: 17}, 1.42, 1.4, [
    [ .72, .29,-.21,  -.22, .15,-.02,  -.34,-.81,-1.17,.23,  -.08,-.18,-.65,.42],
    [-1.49,.42, .07,  -.99, .42,-.22,  -.78,-1.15,-.87,.08,  -.34, .55,-.73,.72],
    [-.05, .02, .31,  -.19, .14, .01,  -.39,-1.57,-.38,.14,  -.25, .02,-1.04,.46],
    [1.65,-.61, .28,   .89,-.06, .19,   .63,-1.93,-.33,.41,   .29,-.48,-1.31,.48],
    [1.97,-.77, .05,   .63, .01, .09,   .43,-1.81,-.57,.52,   .12,-.27,-1.15,.39],
    [2.12,-.18,-.19,   .35, .11, .04,   .22,-.35,-1.13,.37,  -.16, .11,-.77,.32],
  ]),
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
  private previousWind = 0
  private exit = 0
  private start = new Float32Array(14)
  private pose = new Float32Array(14)
  private carry = new Float32Array([1.98, 0.41, -0.19])
  private follow = 1
  weight = 0
  anticipation = 0
  impact = 0
  get twist() {
    return this.pose[3] * this.weight
  }
  get lean() {
    return this.pose[4] * this.weight
  }
  get roll() {
    return this.pose[5] * this.weight
  }

  sample(move: Technique | null, age: number, dt = 1 / 60) {
    this.follow = 1 - Math.exp(-dt * 22)
    if (move !== this.previous) {
      this.previous = move
      this.previousWeight = this.weight
      this.previousWind = this.anticipation
      this.start.set(this.pose)
      this.exit = 0
    }
    if (!move) {
      // A dodge or hit can interrupt a clip at any point in its arc.
      this.exit += dt
      const remaining = 1 - ease(this.exit / 0.115)
      this.anticipation = this.previousWind * remaining
      this.weight = this.previousWeight * remaining
      this.impact = this.weight - this.anticipation
      return
    }

    const { windup, halfArc, release, times, keys, velocities } = clips[move]
    const tick = Math.max(0, age * HZ)
    const duration = times[times.length - 1]
    const enter = ease(tick / Math.min(windup - 0.55, times[1] + 0.58))
    const swing = ease(0.5 + (tick - windup) / (2 * halfArc))
    // Preserve the ending pose for a buffered continuation. When no follow-up
    // arrives the live locomotion layer takes over, including its stride phase.
    const recover = ease((tick - (duration + release - 7.5)) / 7.5)
    const old = this.previousWeight * (1 - enter)
    const blend = enter / Math.max(1e-6, old + enter)
    this.weight = (old + enter) * (1 - recover)
    this.anticipation = (this.previousWind * (1 - enter) + enter * (1 - swing)) * (1 - recover)
    this.impact = this.weight - this.anticipation

    let i = 0
    while (i + 2 < keys.length && tick > times[i + 1]) i++
    const span = times[i + 1] - times[i]
    const u = clamp((tick - times[i]) / span)
    const t = ease(u)
    const a = span * u * (1 - u) * (1 - u)
    const b = span * u * u * (u - 1)
    for (let j = 0; j < this.pose.length; j++) {
      const curve = mix(keys[i][j], keys[i + 1][j], t) + a * velocities[i][j] + b * velocities[i + 1][j]
      this.pose[j] = mix(this.start[j], curve, blend)
    }
  }

  armPose(
    b: Bone[],
    k: number,
    shoulder: number,
    elbow: number,
    spread: number,
    swing: number,
    source?: Quaternion,
  ) {
    const index = 3 + 3 * k,
      offset = k ? 6 : 10
    const key = this.pose
    const side = k ? 1 : -1
    // Keep imported upper-arm rotations intact. Babylon picks the shortest
    // arc even when equivalent keys have opposite quaternion signs.
    if (!source) Quaternion.RotationYawPitchRollToRef(swing, shoulder, side * spread, this.arm)
    Quaternion.RotationYawPitchRollToRef(key[offset], key[offset + 1], side * key[offset + 3], this.wrist)
    Quaternion.SlerpToRef(source ?? this.arm, this.wrist, this.weight, this.local)
    b[index].setRotationQuaternion(this.local)
    b[index + 1].setYawPitchRoll(0, mix(elbow, key[offset + 2], this.weight), 0)
  }

  // The sleeve follows the stride while the carry pose lags slightly behind
  // changes in pace. Never filter the contact pose or the VFX will outrun it.
  grip(b: Bone[], gait: Gait, breath: number, dash: number, dead: number) {
    const { drive, wave, sprint, air, fall, land, turn, side } = gait
    const rush = drive * sprint
    const yaw = 1.98 + 0.05 * breath + 0.34 * rush + 0.18 * wave + 0.19 * air + 0.31 * dash - 0.18 * side
    const pitch =
      0.41 -
      0.17 * drive -
      0.12 * rush +
      0.07 * wave -
      0.37 * air -
      0.22 * fall -
      0.22 * land -
      0.23 * dash -
      0.47 * dead
    const roll = -0.19 + 0.23 * turn - 0.38 * dash - 0.18 * rush
    const carry = this.carry
    carry[0] = mix(carry[0], yaw, this.follow)
    carry[1] = mix(carry[1], pitch, this.follow)
    carry[2] = mix(carry[2], roll, this.follow)
    const tilt = this.pose[1] - 0.12 * land - 0.065 * rush
    Quaternion.RotationYawPitchRollToRef(
      mix(carry[0], this.pose[0], this.weight),
      mix(carry[1], tilt, this.weight),
      mix(carry[2], this.pose[2], this.weight),
      this.wrist,
    )
    b[0].rotationQuaternion.multiplyToRef(b[1].rotationQuaternion, this.arm)
    this.arm.multiplyToRef(b[6].rotationQuaternion, this.local)
    this.local.multiplyToRef(b[7].rotationQuaternion, this.arm)
    this.arm.conjugateInPlace().multiplyToRef(this.wrist, this.local)
    b[8].setRotationQuaternion(this.local)
  }
}
