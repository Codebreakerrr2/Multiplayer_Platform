import type { Scene } from '@babylonjs/core/scene'
import { HZ, POWERS, RADIUS, type Core, type Point, type Power } from '../shared/game'
import { Trails } from './ribbons'
import { contour, singularity } from './singularity'

const tau = 2 * Math.PI
const orange = 0xff5212, amber = 0xffbd36, aqua = 0x02ffd9, blue = 0x188dff
const pink = 0xff35c5, violet = 0x812dff, ice = 0xabffff
const tones = { push: orange, pull: aqua, cut: pink, core: blue }
const duration = { push: .42, pull: .55, cut: .64, dash: .33, hit: .23, wall: .37, kill: .55, collapse: .56 }
type Burst = keyof typeof duration
type Pulse = Point & {
  kind: Burst | 'windup'
  color: number
  y: number
  yaw: number
  range: number
  age: number
  duration: number
}

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const bell = (u: number) => Math.sin(Math.PI * u)

// Broken, tapered arcs suggest the direction of rotation even without motion.
function orbit(lines: Trails, y: number, radius: number, slope: number, angle: number,
               length: number, width: number, color: number, alpha: number) {
  const count = 24
  for (let i = 0; i <= count; i++) {
    const u = i/count, a = angle + length*u
    const x = radius*Math.cos(a)
    lines.point(x, y + x*slope, radius*Math.sin(a), width*bell(u), color, alpha)
  }
}

function charge(lines: Trails, u: number, color: number) {
  const radius = 1.35 - .85*u
  for (let j = 0; j < 3; j++) {
    orbit(lines, 1 + .19*j, radius, j*.38-.44, j*tau/3 + 3*u,
      1.88, .073 + .135*u, color, .95)
  }
  for (let i = 0; i < 13; i++) {
    const a = i*tau/13, r = (2-u)*radius
    const x = Math.cos(a)*r, z = Math.sin(a)*r
    lines.spark(x, 1.18 + .6*Math.sin(a*4), z, -.72*x, .13, -.72*z, .06, color, .84)
  }
}

function wave(lines: Trails, u: number, range: number, pull: boolean) {
  const primary = pull ? aqua : orange
  const secondary = pull ? blue : amber
  const front = 1 - (1-u)**3
  const focus = Math.min(2.7,range)
  const r = pull ? focus + (range-focus)*(1-front) : .6 + (range-.6)*front
  const fade = clamp((1-u)*2)
  const twist = pull ? -1 : 1
  // Main pressure front and staggered backwash, swept over the attack cone.
  for (let j = -1; j < 5; j++) {
    const amount = j > 0 ? .94 : 2.13
    const offset = (j%2 ? .11 : -1.05) + .08 * Math.sin(j)
    for (let i = 0; i <= 32; i++) {
      const t = i/32, a = (j > 0 ? offset : -1.065) + t*amount
      const spread = pull ? 1 - front*.87 : 1
      const radius = Math.max(.22, r - twist * (.26*j + (j > 0 ? .65*(1-t) : 0)))
      const x = radius*Math.sin(a*spread)
      const z = radius*Math.cos(a*spread)
      // Broad translucent air behind the crest, thin paint strokes at its edge.
      const y = j < 0 ? .92 : j ? .26 + j*.32 + .38*Math.cos(a*3+u*5+j) : .16
      const w = (j < 0 ? 1.4 : j ? .33 : .41) * bell(t) * fade
      lines.point(x, y, z, w, j > 2 ? secondary : primary, j < 0 ? fade*.32 : fade)
    }
  }
  // Trajectories are advanced along the actual caster axis, not the camera axis.
  for (let i = 0; i < 32; i++) {
    const a = 1.05*Math.sin(i*17.78)
    const v = clamp(u * 1.6 - .5*(i%7)/6)
    if (!v || v === 1) continue
    const scale = pull ? (1-v)**2 : v
    const x = Math.sin(a)*range, z = Math.cos(a)*range
    const sx = pull ? 0 : .15*Math.sin(i)
    const sz = pull ? focus : .55
    const y = .18 + Math.abs(Math.sin(i*4.27)) * (pull ? 1.9 : 2.5*v)
    lines.spark(sx + x*scale, y, sz + (z-sz)*scale,
      x*.21*twist, .36*twist, (z-sz)*.21*twist, .153*bell(v), i%3 ? primary : secondary, bell(v))
  }
  // A spiralling intake closes around the actual gathering point.
  if (pull) {
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i <= 28; i++) {
        const t = i/28, a = 9*u + j*tau/3 + t*4.8
        const w = (.5 + (1-t)*(1-t)*3.2) * (1.3-.85*u)
        lines.point(w*Math.cos(a), .16+1.68*t, focus+w*Math.sin(a), .248*bell(t), j ? aqua : blue, fade)
      }
    }
  } else {
    orbit(lines, .13, .4 + front*2, 0, -.54, tau, .15*fade, amber, fade)
  }
}

function rupture(lines: Trails, u: number, range: number) {
  const open = Math.min(1, u*9 + .32)
  const fade = clamp((1-u)*1.75)
  const span = range * open
  // The cut leaves a widening fracture and two painted edges in the floor.
  for (let j = -1; j <= 1; j++) {
    for (let i = 0; i <= 32; i++) {
      const v = i/32, envelope = bell(v)
      const rough = Math.sin(i*17.3)*.07
      const x = j * (.72 * envelope * fade + .11) + rough
      lines.point(x, .12, v*span, (j ? .072 : .78 + rough) * envelope * fade,
        j ? violet : pink, j ? fade : -fade)
    }
  }
  // Tilted slits expand down the lane. The dark centre reads against sky or water.
  for (let j = 0; j < 3; j++) {
    const v = clamp(u*1.52 - j*.09)
    if (v === 1 || j && !v) continue
    const z = Math.min(span, 1.2 + j*(range-1.2)*.36 + range*.42*v)
    const start = -1.04 + .92*v
    const end = clamp(.95 + 2.8*v)
    for (let i = 0; i <= 32; i++) {
      const t = i/32, x = (start + (end-start)*t)*2.6
      const y = 1.17 + .53*x + .065*Math.sin(t*23+j)
      const width = (.26 + .19*Math.sin(v*Math.PI))*bell(t)*(1-v)
      lines.point(x, y, z - .36*x*x, width, j%2 ? violet : pink, -(1-v*v))
    }
  }
  for (let i = 0; i < 42; i++) {
    const v = clamp(u*1.6 - (i%10)*.055)
    if (v <= 0 || v >= 1) continue
    const x = Math.sin(i*46.97), y = .25 + 2.3*Math.abs(Math.cos(i*17))
    const z = span * (i*.618034 % 1)
    lines.spark(x*v*3.1, y*v, z, .45*x, .32, .62, (.04+.098*(i%3))*bell(v), i%3 ? pink : violet, -bell(v))
  }
}

function dash(lines: Trails, u: number, range: number) {
  const z = Math.min(1, 1.6*u) * range
  for (let i = 0; i < 14; i++) {
    const a = i*2.39
    const x = Math.cos(a)*.58, y = .95 + Math.sin(a)*.85
    const length = (.44 + .05*(i%7))*range
    lines.spark(x, y, z-length, -.24*x, -.06, length, .135*(1-u), i%2 ? aqua : ice, 1-u)
  }
  orbit(lines, .085, .28+u*.88, 0, 0, tau, .10, ice, 1-u)
}

function impact(lines: Trails, u: number, y: number, kind: Burst) {
  const big = kind === 'collapse', wall = kind === 'wall', death = kind === 'kill'
  const color = big ? aqua : wall ? orange : death ? blue : amber
  const speed = 1 - (1-u)**2
  const size = big ? RADIUS : wall ? 1.6 : death ? 1.36 : .84
  const count = big ? 48 : death || wall ? 19 : 10
  // A star at contact, followed by fragments that keep moving as it fades.
  const flash = clamp(1 - 2.35*u)
  if (flash) {
    const length = size * .72 * (.7 + flash)
    for (let j = 0; j < 3; j++) {
      const dx = j === 0 ? length : 0
      const dy = j === 1 ? length*.89 : 0
      const dz = j === 2 ? length : 0
      lines.point(-dx, y-dy, -dz, 0, color)
      lines.point(0, y, 0, size * .34 * flash, color, flash)
      lines.point(dx, y+dy, dz, 0, color)
    }
  }
  if (big) {
    const r = size * speed
    for (let j = 0; j < 4; j++) {
      orbit(lines, .14+j*.48, r, .18*Math.sin(j), j*2+u, tau,
        .42*(1-u), j%2 ? blue : aqua, 1-u)
    }
  }
  for (let i = 0; i < count; i++) {
    const a = i*2.39996
    const dy = Math.sin(17*i+9) + (death || wall ? .5 : 0)
    const dx = Math.cos(a), dz = Math.sin(a)
    const r = (.5+.5*(i%5)/4)*size*speed
    const d = size*(.72-.65*u)
    const h = big ? .38 : 1
    lines.spark(dx*r, y + h*dy*r - (wall || death ? u*u : 0), dz*r,
      d*dx, d*dy*h, d*dz, (1-u)*.255, i%3 ? color : ice, 1-u*u)
  }
}

export function createEffects(scene: Scene) {
  const lines = new Trails(scene)
  const fields = [singularity(scene), singularity(scene)]
  const outline = contour()
  let target: Point | null = null
  let previewTime = 0
  const pulses: Pulse[] = []

  function enqueue(kind: Pulse['kind'], point: Point & {y?:number}, yaw: number, range: number,
                   color: number, duration: number) {
    // Drop the oldest minor sparks first if several large groups die at once.
    if (pulses.length >= 40) {
      const i = pulses.findIndex(p => p.kind === 'hit' || p.kind === 'kill' || p.kind === 'wall')
      pulses.splice(Math.max(i,0), 1)
    }
    pulses.push({ kind, x: point.x, y: point.y ?? 1.04, z: point.z, yaw, range, age: 0, color, duration })
  }

  return {
    burst(kind: Burst, point: Point & {y?:number}, yaw: number, range: number) {
      enqueue(kind, point, yaw, range, 0, duration[kind])
    },
    windup(kind: Power, point: Point, yaw: number) {
      enqueue('windup', point, yaw, 0, tones[kind], POWERS[kind].windup / HZ)
    },
    preview(point: Point | null) {
      target = point
      // Expire the prediction even if the server rejects an overlapping cast.
      previewTime = .85
    },
    update(t: number, dt: number, cores: readonly Core[]) {
      lines.begin()
      if (target) {
        outline(lines, target, true)
        orbit(lines, .07, .48, 0, t * 5, tau, .12, ice, 1)
        previewTime -= dt
        if (previewTime <= 0) target = null
      }
      for (let i = 0; i < fields.length; i++) fields[i](lines, t, cores[i])
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i]
        if (p.age >= p.duration) {
          pulses.splice(i,1)
          continue
        }
        // Keep the first flash visible even if the previous frame took longer than the cue.
        const u = Math.min(1, (p.age + Math.min(dt, .022)) / p.duration)
        p.age += dt
        lines.origin(p, p.yaw)
        switch (p.kind) {
          case 'windup': charge(lines, u, p.color); break
          case 'push': case 'pull': wave(lines, u, p.range, p.kind === 'pull'); break
          case 'cut': rupture(lines, u, p.range); break
          case 'dash': dash(lines, u, p.range); break
          default: impact(lines, u, p.y, p.kind)
        }
      }
      lines.finish()
    },
    reset() {
      pulses.length = 0
      target = null
      lines.begin()
      for (const field of fields) field(lines, 0)
      lines.finish()
    },
  }
}
