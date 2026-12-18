import type { Bone } from '@babylonjs/core/Bones/bone'
import { fireFist, HZ } from '../shared/game'
import { ease, mix } from './motionClips'
import type { Gait } from './heroMotion'

// One arm cycle, starting at heel strike on the same side. The elbow
// folds on the way up; the wrist turns over later than the shoulder.
// prettier-ignore
const rush = [
  // shoulder pitch, spread, elbow, wrist, chest twist, lean, bank
  [ 1.06, .48, -.54,  .91,  .43, .49, -.13],
  [  .59, .66, -.83, 1.05,  .24, .58, -.08],
  [ -.43, .53,-1.23,  .49, -.08, .51,  .03],
  [-1.34, .27,-1.67, -.18, -.35, .43,  .11],
  [-1.68, .18,-1.58, -.52, -.43, .49,  .13],
  [-1.19, .29,-1.81, -.12, -.24, .58,  .08],
  [ -.19, .54,-1.36,  .52,  .08, .51, -.03],
  [  .78, .62, -.69,  .78,  .35, .43, -.11],
]

function runKey(phase: number, channel: number) {
  const n = Math.floor(phase)
  const u = phase - n
  const a = rush[(n + 7) % 8][channel],
    b = rush[n % 8][channel]
  const c = rush[(n + 1) % 8][channel],
    d = rush[(n + 2) % 8][channel]
  return mix(b, c, ease(u)) + 0.5 * u * (1 - u) * ((1 - u) * (c - a) - u * (d - b))
}

// One clip for each link. Angles are authored for the right side and reflected
// for the lead hand. Times are relative to the authoritative contact tick.
type Key = [
  hips: number,
  lateral: number,
  forward: number,
  dip: number,
  twist: number,
  lean: number,
  bank: number,
  shoulderYaw: number,
  pitch: number,
  spread: number,
  elbow: number,
  forearmYaw: number,
  pronation: number,
]
const guard: Key = [0, 0, 0, 0.057, 0, 0.13, 0, -0.12, -0.83, 0.24, -2.29, -0.34, 0.42]
// prettier-ignore
const clips: [Key,Key,Key,Key][] = [
  // Lead jab. Step into the line, turn the knuckles over, snap back.
  [
    [ .10,.035,-.03,.04,  .14,.22,-.09, -.12,-.48,.29, -2.46,-.35,.32],
    [-.24,-.05,.11,.057, -.42,.23,-.09,  .41,-1.77,.12, -.19,-.07,1.35],
    [-.29,-.06,.14,.067, -.47,.27,-.11,  .45,-1.79,.11, -.09,-.05,1.51],
    [-.13,-.04,.04,.063, -.17,.17, .03,  .09,-1.17,.23,-1.92,-.38,.66],
  ],
  // Rear cross. Drive off the rear leg, carry the right shoulder past centre.
  [
    [ .25,.069,-.051,.095, .33,.21,-.16, -.09,-.23,.42,-2.36,-.45,.24],
    [-.39,-.06,.142,.077, -.59,.31,-.15,  .75,-1.88,.16,-.18,-.12,1.39],
    [-.44,-.08,.168,.093, -.72,.38,-.16,  .74,-1.94,.13,-.12,-.1,1.58],
    [-.19,-.06,.053,.13,  -.26,.34,.08,   .11,-1.13,.37,-1.62,-.3,.73],
  ],
  // Lead hook. Lift the elbow, sweep horizontally and roll underneath.
  [
    [ .27,.095,-.018,.14, .43,.32,-.21,  .32,-.78,1.18,-1.55,-.41,.63],
    [-.34,-.03,.097,.092,-.54,.21, .19,  .48,-1.51,1.17,-1.26,-.59,1.41],
    [-.49,-.10,.096,.073,-.89,.23, .23,  .24,-1.63,.88,-1.42,-.57,1.47],
    [-.26,-.07,.024,.15, -.41,.35, .08, -.04,-1.17,.36,-2.08,-.41,.51],
  ],
  // Rear uppercut. Load down to the ribs and rise through the target.
  [
    [ .29,.086,-.073,.204, .39,.39,-.31, .12,.29,.43,-1.67,-.32,-.29],
    [-.27,-.052,.124,.065,-.43,.04,.11,  .51,-1.24,.15,-1.08,-.21,-.87],
    [-.42,-.087,.105,-.023,-.59,-.19,.18,.53,-1.97,.1,-.89,-.29,-1.12],
    [-.23,-.042,.046,.033,-.31,-.08,.11, .13,-1.64,.21,-1.54,-.27,-.51],
  ],
]

const contact = fireFist.windup / HZ
const times = [0, contact * 0.47, contact, contact + 0.046, 0.205, fireFist.recovery / HZ]
const tracks = clips.map((clip) => {
  const keys = [guard, ...clip, guard]
  // Preserve velocity through contact without overshooting bent elbows.
  const slopes = keys.map((key, i) =>
    key.map((v, j) => {
      if (!i || i === keys.length - 1) return 0
      const a = (v - keys[i - 1][j]) / (times[i] - times[i - 1])
      const b = (keys[i + 1][j] - v) / (times[i + 1] - times[i])
      return a * b > 0 ? (2 * a * b) / (a + b) : 0
    }),
  )
  return { keys, slopes }
})

export class RageBoxing {
  private frame = [...guard]
  private age = Infinity
  private index = -1
  private drive = 0
  side = 1
  yaw = 0
  x = 0
  z = 0
  dip = 0
  // Ankle targets relative to the guard stance. The opposite foot carries
  // the weight while this foot steps in, catches the strike and pushes back.
  stepForward = 0
  stepOut = 0
  stepUp = 0
  stepToe = 0

  get striking() {
    return this.age < fireFist.recovery / HZ
  }
  get trailing() {
    return this.age < 0.185
  }
  get interruptedEntry() {
    return this.index >= 0
  }

  reset() {
    this.index = -1
    this.age = Infinity
    this.drive = this.yaw = this.x = this.z = this.dip = 0
  }

  punch(step: number, hit: boolean) {
    // Advance only on a new swing. A second packet for that swing just aligns contact.
    const side = step === 1 ? -1 : 1
    if (!hit || this.side !== side || !this.striking) {
      this.index = this.index < 0 || this.side === side ? step - 1 : (this.index + 1) % 4
      this.side = side
    }
    this.age = hit ? contact : 0
  }

  sample() {
    if (!this.striking) {
      this.drive = this.yaw = this.x = this.z = this.dip = 0
      return
    }
    const { keys, slopes } = tracks[this.index]
    const f = this.frame
    let i = 0
    while (this.age > times[i + 1]) i++
    const span = times[i + 1] - times[i]
    const u = (this.age - times[i]) / span
    const w = ease(u)
    for (let j = 0; j < f.length; j++) {
      f[j] =
        keys[i][j] * (1 - w) +
        keys[i + 1][j] * w +
        span * u * (1 - u) * ((1 - u) * slopes[i][j] - u * slopes[i + 1][j])
    }
    this.yaw = this.side * f[0]
    this.x = this.side * f[1]
    this.z = f[2]
    this.dip = f[3]
    this.drive = ease(this.age / contact) * (1 - ease((this.age - contact - 0.04) / 0.16))
    const advance = ease(this.age / (contact + 0.035))
    const recover = ease((this.age - 0.155) / (fireFist.recovery / HZ - 0.155))
    const stride = advance - recover
    const lift = Math.sin(Math.PI * advance)
    const retreat = Math.sin(Math.PI * recover)
    const hook = this.index === 2
    const uppercut = this.index === 3
    this.stepForward = stride * (hook ? 0.13 : uppercut ? 0.32 : this.side < 0 ? 0.25 : 0.27)
    this.stepOut = stride * (hook ? 0.21 : this.side < 0 ? 0.071 : 0.11)
    this.stepUp = lift * (uppercut ? 0.19 : 0.139) + retreat * 0.112
    this.stepToe = 0.32 * retreat - 0.21 * lift
  }

  pose(b: Bone[], pitch: number, dt: number, time: number, gait: Gait) {
    const f = this.striking ? this.frame : guard
    const s = this.side
    const bob = 0.033 * Math.sin(time * 8) * (1 - this.drive)
    const phase = gait.stridePhase * 8 + (gait.forward < -0.2 ? 4 : 0)
    const run =
      gait.rageRun * (this.striking ? 1 - ease(this.age / 0.034) + ease((this.age - 0.17) / 0.13) : 1)
    const twist = mix(s * f[4], -runKey(phase, 4) + 0.17 * gait.turn, run)
    const lean = mix(f[5] + bob, runKey(phase, 5) * (0.55 + 0.45 * Math.max(0, gait.forward)), run)
    const bank = mix(s * f[6], runKey(phase, 6) - 0.22 * gait.side - 0.12 * gait.turn, run)
    b[1].setYawPitchRoll(twist, lean, bank)
    b[2].setYawPitchRoll(-0.82 * (twist + this.yaw), pitch * 0.49 - lean * 0.76 + 0.08, -bank * 0.7)
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1
      const a = 3 + 3 * k
      const active = side === s
      const arm = active ? f : guard
      const stroke = phase + 4 * k
      // The guard hand stays at the cheek, countering the rotation of the chest.
      b[a].setYawPitchRoll(
        mix(side * arm[7] - (active ? 0 : twist * 0.44), -0.56 * twist + side * 0.12, run),
        mix(arm[8] + pitch * 0.36 + bob, runKey(stroke, 0), run),
        side * mix(arm[9] + (active ? 0 : 0.18 * this.drive), runKey(stroke, 1), run),
      )
      b[a + 1].setYawPitchRoll(
        side * mix(arm[11], -0.21, run),
        mix(arm[10] - (active ? 0 : 0.19 * this.drive), runKey(stroke, 2), run),
        0,
      )
      b[a + 2].setYawPitchRoll(0, 0.1 * (1 - this.drive), side * mix(arm[12], runKey(stroke, 3), run))
      b[15 + k * 2].setYawPitchRoll(
        -0.69 * twist + side * 0.17,
        0.15 + 0.68 * this.drive + 0.37 * run,
        side * 0.19,
      )
    }
    this.age += dt
  }
}
