import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import { EYE_HEIGHT } from '../shared/camera'
import { type AirCut, HZ, POWERS, RADIUS, type Core, type Point, type Power } from '../shared/game'
import { groundAt } from '../shared/level'
import { Blood } from './blood'
import { Trails } from './ribbons'
import { dodge, footfall } from './footprints'
import { isSlash, bladeTrail, strikes } from './bladeTrails'
import type { Slash } from './heroBlade'
import { createLens, type Rift, type Field } from './lens'
import { DURATION, MAX_PLAYERS } from '../shared/game'
import { contour, singularity, pressureWave } from './singularity'

const tau = 2 * Math.PI
const orange = 0xff733e,
  amber = 0xffce73,
  aqua = 0x35edd1,
  blue = 0x588eff
const cyan = 0x45ebff,
  violet = 0x9166ff,
  ice = 0xd4faff
const tones = {
  black: 0xbd42ff,
  fire: 0xff5818,
  blood: 0xe30928,
  lightning: 0x7867ff,
  push: orange,
  pull: aqua,
  core: violet,
  cut: cyan,
}
const duration = {
  push: 0.42,
  pull: 0.55,
  cut: 0.64,
  dash: 0.3,
  hit: 0.18,
  wall: 0.37,
  kill: 0.36,
  collapse: 0.56,
  jump: 0.34,
  land: 0.4,
  step: 0.28,
  splash: 0.31,
  slash1: 0.19,
  slash2: 0.19,
  slash3: 0.27,
  slash4: 0.43,
  slash5: 0.29,
  slash6: 0.34,
  slash7: 0.28,
  boost: 0.29,
}
type Burst = keyof typeof duration
type Contact = Point & { y?: number; airCut?: AirCut }
type Cue =
  | { kind: 'edge'; tip: Vector3; step: number }
  | { kind: Burst; anchor?: Contact }
  | { kind: 'windup'; action: Power | Slash; follow: Contact }
type Pulse = Point &
  Cue & {
    y: number
    yaw: number
    range: number
    age: number
    duration: number
    airCut?: AirCut
  }

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const bell = (u: number) => Math.sin(Math.PI * u)

// Broken, tapered arcs suggest the direction of rotation even without motion.
function orbit(
  lines: Trails,
  y: number,
  radius: number,
  slope: number,
  angle: number,
  length: number,
  width: number,
  color: number,
  alpha: number,
  onFloor = false,
) {
  const count = 24
  for (let i = 0; i <= count; i++) {
    const u = i / count,
      a = angle + length * u
    const x = radius * Math.cos(a),
      z = radius * Math.sin(a)
    if (onFloor) lines.surface(x, y, z, width * bell(u), color, alpha)
    else lines.point(x, y + x * slope, z, width * bell(u), color, alpha)
  }
}

function charge(lines: Trails, u: number, color: number) {
  const radius = 1.35 - 0.85 * u
  for (let j = 0; j < 3; j++) {
    orbit(
      lines,
      1 + 0.19 * j,
      radius,
      j * 0.38 - 0.44,
      (j * tau) / 3 + 3 * u,
      1.88,
      0.055 + 0.1 * u,
      color,
      0.77,
    )
  }
  for (let i = 0; i < 13; i++) {
    const a = (i * tau) / 13,
      r = (2 - u) * radius
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    lines.spark(x, 1.18 + 0.6 * Math.sin(a * 4), z, -0.72 * x, 0.13, -0.72 * z, 0.06, color, 0.84)
  }
}

function wave(lines: Trails, u: number, range: number, pull: boolean) {
  const primary = pull ? aqua : orange
  const secondary = pull ? blue : amber
  const front = 1 - (1 - u) ** 3
  const focus = Math.min(2.7, range)
  const r = pull ? focus + (range - focus) * (1 - front) : 0.6 + (range - 0.6) * front
  // Only the ground stroke should break at ledges. The airborne ribbons
  // travel smoothly between the source and destination elevations.
  const endY = lines.groundY(0, range)
  const focusY = pull ? lines.groundY(0, focus) : 0
  const waveY = pull ? endY + (focusY - endY) * front : endY * front
  const fade = clamp((1 - u) * 2)
  const twist = pull ? -1 : 1
  // Main pressure front and staggered backwash, swept over the attack cone.
  for (let j = -1; j < 5; j++) {
    const amount = j > 0 ? 0.94 : 2.13
    const offset = (j % 2 ? 0.11 : -1.05) + 0.08 * Math.sin(j)
    for (let i = 0; i <= 32; i++) {
      const t = i / 32,
        a = (j > 0 ? offset : -1.065) + t * amount
      const spread = pull ? 1 - front * 0.87 : 1
      const radius = Math.max(0.22, r - twist * (0.26 * j + (j > 0 ? 0.65 * (1 - t) : 0)))
      const x = radius * Math.sin(a * spread)
      const z = radius * Math.cos(a * spread)
      // Broad translucent air behind the crest, thin paint strokes at its edge.
      const y = j < 0 ? 0.92 : j ? 0.26 + j * 0.32 + 0.38 * Math.cos(a * 3 + u * 5 + j) : 0.16
      const w = (j < 0 ? 0.95 : j ? 0.24 : 0.31) * bell(t) * fade
      if (j === 0) lines.surface(x, y, z, w, primary, fade * 0.92)
      else lines.point(x, y + waveY, z, w, j > 2 ? secondary : primary, fade * (j < 0 ? 0.14 : 0.72))
    }
  }
  // Trajectories are advanced along the actual caster axis, not the camera axis.
  for (let i = 0; i < 32; i++) {
    const a = 1.05 * Math.sin(i * 17.78)
    const v = clamp(u * 1.6 - (0.5 * (i % 7)) / 6)
    if (!v || v === 1) continue
    const scale = pull ? (1 - v) ** 2 : v
    const x = Math.sin(a) * range,
      z = Math.cos(a) * range
    const sx = pull ? 0 : 0.15 * Math.sin(i)
    const sz = pull ? focus : 0.55
    const y = 0.18 + Math.abs(Math.sin(i * 4.27)) * (pull ? 1.9 : 2.5 * v)
    const px = sx + x * scale,
      pz = sz + (z - sz) * scale
    lines.spark(
      px,
      y + lines.groundY(px, pz),
      pz,
      x * 0.21 * twist,
      0.36 * twist,
      (z - sz) * 0.21 * twist,
      0.117 * bell(v),
      i % 3 ? primary : secondary,
      0.8 * bell(v),
    )
  }
  // A spiralling intake closes around the actual gathering point.
  if (pull) {
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i <= 28; i++) {
        const t = i / 28,
          a = 9 * u + (j * tau) / 3 + t * 4.8
        const w = (0.5 + (1 - t) * (1 - t) * 3.2) * (1.3 - 0.85 * u)
        const x = w * Math.cos(a),
          z = focus + w * Math.sin(a)
        lines.point(x, 0.16 + 1.68 * t + focusY, z, 0.19 * bell(t), j ? aqua : blue, fade * 0.82)
      }
    }
  } else {
    orbit(lines, 0.13, 0.4 + front * 2, 0, -0.54, tau, 0.15 * fade, amber, fade, true)
  }
}

// Draw in the plane normal to the aimed ray. Both the painted edge and
// the post-process distortion use the same tilted world-space endpoints.
function skyRift(lines: Trails, u: number, p: Pulse, cut: AirCut, seams: Rift[]) {
  const up = -Math.sin(cut.pitch),
    flat = Math.cos(cut.pitch)
  const sin = Math.sin(p.yaw),
    cos = Math.cos(p.yaw)
  const focus = cut.coreDistance ?? p.range * 0.73
  const fade = (1 - u) ** 1.4
  const edge = (x: number, y: number, d: number) => {
    const z = d * flat - y * up
    return new Vector3(p.x + x * cos + z * sin, p.y + EYE_HEIGHT + d * up + y * flat, p.z + z * cos - x * sin)
  }
  for (let j = 0; j < 3; j++) {
    const t = clamp((u - 0.075 * j) * 1.25)
    if (!t || t >= 1) continue
    const center = j === 0 ? focus : Math.min(p.range, focus * (j === 1 ? 0.35 : 0.68) + t * p.range * 0.34)
    const width = (j === 0 && cut.coreDistance !== undefined ? 4.3 : 2.55) * Math.min(1, t * 8)
    const slope = j === 1 ? -0.42 : 0.48
    const depth = (x: number) => Math.max(0, center - 0.072 * x * x)
    const start = edge(-width, -width * slope, depth(width)),
      end = edge(width, width * slope, depth(width))
    seams.push({ start, end, force: fade * (j ? 0.72 : 1.32) })
    for (let i = 0; i <= 40; i++) {
      const v = i / 40,
        x = (2 * v - 1) * width,
        d = depth(x)
      const y = x * slope + Math.sin(v * 28 + j) * 0.046 * bell(v)
      lines.point(
        x,
        EYE_HEIGHT + d * up + y * flat,
        d * flat - y * up,
        (j ? 0.32 : 0.56) * bell(v) * fade,
        j === 1 ? ice : cyan,
        -fade,
      )
    }
  }
  for (let i = 0; i < 38; i++) {
    const t = clamp(u * 1.6 - (i % 8) * 0.055)
    if (!t || t >= 1) continue
    const x = Math.sin(i * 47) * t * 3.7,
      y = Math.cos(i * 13.4) * t * 2.7
    const d = Math.min(p.range, focus * (0.78 + 0.22 * Math.sin(i) + t * 0.29))
    lines.spark(
      x,
      EYE_HEIGHT + d * up + y * flat,
      d * flat - y * up,
      x * 0.18,
      up * 0.55 + y * 0.16 * flat,
      flat * 0.55 - y * 0.16 * up,
      0.11 * bell(t),
      i % 2 ? cyan : violet,
      bell(t),
    )
  }
}

// A travelling diagonal tear opens across the attack axis, followed by two refracted afterimages.
function fracture(lines: Trails, u: number, p: Pulse) {
  const pitch = p.airCut?.pitch ?? 0,
    up = -Math.sin(pitch),
    flat = Math.cos(pitch)
  for (let j = 0; j < 3; j++) {
    const k = clamp((u - 0.078 * j) * 1.6)
    if (!k || k >= 1) continue
    const d = p.range * (0.13 + 0.84 * (1 - (1 - k) ** 4)),
      w = (j ? 1.85 : 2.55) * Math.min(1, k * 8),
      fade = 1 - k * k
    for (let i = 0; i <= 40; i++) {
      const v = i / 40,
        x = (v * 2 - 1) * w,
        h = x * (j === 1 ? -0.43 : 0.46) + Math.sin(v * Math.PI) * 0.3
      const y = (p.airCut ? EYE_HEIGHT : 1.27) + d * up + h * flat,
        z = d * flat - h * up
      lines.point(x, y, z, Math.sin(v * Math.PI) * (0.16 + 0.48 * fade), j ? 0xb46aff : cyan, -fade)
    }
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4 + j,
        x = Math.sin(a) * w,
        h = x * 0.4 + Math.cos(a) * k * 1.6
      lines.spark(
        x,
        1.42 + d * up + h * flat,
        d * flat - h * up,
        -x * 0.17,
        0.12,
        -0.38 - k,
        0.052,
        i % 2 ? cyan : violet,
        fade,
      )
    }
  }
}
function rupture(lines: Trails, u: number, p: Pulse, seams: Rift[]) {
  const { range, yaw } = p
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const open = Math.min(1, u * 9 + 0.32)
  const fade = clamp((1 - u) * 1.75)
  const span = range * open
  // The cut leaves a widening fracture and two painted edges in the floor.
  for (let j = -1; j <= 1; j++) {
    for (let i = 0; i <= 32; i++) {
      const v = i / 32,
        envelope = bell(v)
      const rough = Math.sin(i * 17.3) * 0.07
      const x = j * (0.72 * envelope * fade + 0.11) + rough
      lines.surface(
        x,
        0.12,
        v * span,
        (j ? 0.072 : 0.78 + rough) * envelope * fade,
        j ? violet : cyan,
        j ? fade : -fade,
      )
    }
  }
  // Tilted slits expand down the lane. The dark centre reads against sky or water.
  for (let j = 0; j < 3; j++) {
    const v = clamp(u * 1.52 - j * 0.09)
    if (v === 1 || (j && !v)) continue
    const z = Math.min(span, 1.2 + j * (range - 1.2) * 0.36 + range * 0.42 * v)
    const start = -1.04 + 0.92 * v,
      ground = lines.groundY(0, z)
    const end = clamp(0.95 + 2.8 * v)
    const endpoint = (x: number) => {
      const depth = Math.max(0.16, z - 0.19 * x * x)
      return new Vector3(
        p.x + x * cos + depth * sin,
        p.y + ground + 1.17 + 0.53 * x,
        p.z + depth * cos - x * sin,
      )
    }
    seams.push({ start: endpoint(start * 2.6), end: endpoint(end * 2.6), force: (1 - v * v) * fade })
    for (let i = 0; i <= 32; i++) {
      const t = i / 32,
        x = (start + (end - start) * t) * 2.6
      const y = ground + 1.17 + 0.53 * x + 0.065 * Math.sin(t * 23 + j)
      const width = (0.26 + 0.19 * Math.sin(v * Math.PI)) * bell(t) * (1 - v)
      lines.point(x, y, Math.max(0.16, z - 0.19 * x * x), width, j % 2 ? ice : cyan, -(1 - v * v))
    }
  }
  for (let i = 0; i < 42; i++) {
    const v = clamp(u * 1.6 - (i % 10) * 0.055)
    if (v <= 0 || v >= 1) continue
    const x = Math.sin(i * 46.97),
      y = 0.25 + 2.3 * Math.abs(Math.cos(i * 17))
    const z = span * ((i * 0.618034) % 1)
    lines.spark(
      x * v * 3.1,
      lines.groundY(0, z) + y * v,
      z,
      0.45 * x,
      0.32,
      0.62,
      (0.035 + 0.078 * (i % 3)) * bell(v),
      i % 3 ? cyan : violet,
      (i % 3 === 2 ? -1 : 0.85) * bell(v),
    )
  }
}

function impact(lines: Trails, u: number, y: number, kind: Burst) {
  const big = kind === 'collapse',
    wall = kind === 'wall',
    death = kind === 'kill'
  const color = big ? cyan : wall ? orange : death ? blue : amber
  const speed = 1 - (1 - u) ** 2
  const size = big ? RADIUS * 1.65 : wall ? 1.35 : death ? 0.96 : 0.7
  const count = big ? 40 : wall ? 15 : death ? 11 : 7
  // Keep the contact flash narrow and short, even on group hits. The blade
  // remains readable as the sparks leave the middle of the stroke.
  const flash = clamp(1 - (big ? 3 : death ? 7 : 4.5) * u)
  if (flash) {
    const length = size * (big ? 0.61 : 0.37) * (0.7 + flash)
    const width = size * (big ? 0.21 : 0.11) * flash
    for (let j = 0; j < 3; j++) {
      const dx = j === 0 ? length : 0
      const dy = j === 1 ? length * 0.89 : 0
      const dz = j === 2 ? length : 0
      lines.point(-dx, y - dy, -dz, 0, color)
      lines.point(0, y, 0, width, color, flash * 0.84)
      lines.point(dx, y + dy, dz, 0, color)
    }
  }
  if (big) {
    const r = size * speed
    for (let j = 0; j < 2; j++) {
      orbit(
        lines,
        j * 0.34,
        r,
        0.18 * Math.sin(j),
        j * 2 + u,
        tau,
        0.42 * (1 - u),
        j % 2 ? violet : cyan,
        1 - u,
        false,
      )
    }
  }
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996
    const dy = Math.sin(17 * i + 9) + (death || wall ? 0.5 : 0)
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const r = (0.5 + (0.5 * (i % 5)) / 4) * size * (big ? speed : 0.23 + 0.77 * speed)
    const d = size * (big ? 0.72 - 0.65 * u : 0.58 - 0.49 * u)
    const h = big ? 0.38 : 1
    lines.spark(
      dx * r,
      y + h * dy * r - (wall || death ? u * u : 0),
      dz * r,
      d * dx,
      d * dy * h,
      d * dz,
      (1 - u) * (big ? 0.21 : 0.11),
      i % 3 ? color : death ? violet : ice,
      (1 - u * u) * (big ? 0.9 : 0.76),
    )
  }
}

export function createEffects(scene: Scene) {
  const lines = new Trails(scene)
  const blood = new Blood()
  const spray = new Trails(scene, true)
  const lens = createLens(scene)
  const shells = Array.from({ length: MAX_PLAYERS }, () => pressureWave(scene))
  const fields = Array.from({ length: MAX_PLAYERS }, () => singularity(scene))
  const impulse = new PointLight('Impulslicht', new Vector3(), scene)
  impulse.range = 5.2
  impulse.intensity = 0
  const outline = contour()
  let target: Contact | null = null
  let previewTime = 0
  const pulses: Pulse[] = []

  // Only the strongest current pulse lights the deck. Sharing the light keeps
  // the shader cost fixed when multiple players cast at the same time.
  function illuminate(kind: 'cut' | 'push' | 'pull', p: Pulse) {
    const fade = clamp(1 - p.age / 0.3)
    const intensity = (kind === 'cut' ? 1.1 : 0.92) * fade * fade
    if (intensity <= impulse.intensity) return
    const reach = kind === 'pull' ? 2.7 + 1.9 * fade : 1.2 + (kind === 'cut' ? 7 : 4) * (1 - fade)
    const distance = Math.min(p.range, reach) * Math.cos(p.airCut?.pitch ?? 0)
    const x = p.x + Math.sin(p.yaw) * distance
    const z = p.z + Math.cos(p.yaw) * distance
    impulse.position.set(
      x,
      p.airCut
        ? p.y + EYE_HEIGHT - Math.sin(p.airCut.pitch) * Math.min(p.range, reach)
        : groundAt(x, z) + 1.1,
      z,
    )
    const tint = tones[kind]
    impulse.diffuse.set((tint >> 16) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255)
    impulse.intensity = intensity
  }

  function enqueue(cue: Cue, point: Contact, yaw: number, range: number, duration: number) {
    // Drop the oldest minor sparks first if several large groups die at once.
    if (pulses.length >= 40) {
      const i = pulses.findIndex(
        (p) =>
          p.kind === 'hit' ||
          p.kind === 'kill' ||
          p.kind === 'wall' ||
          p.kind === 'step' ||
          p.kind === 'splash',
      )
      pulses.splice(Math.max(i, 0), 1)
    }
    const contact = cue.kind === 'hit' || cue.kind === 'wall' || cue.kind === 'kill'
    const y = point.y ?? groundAt(point.x, point.z) + (contact ? 1.04 : 0)
    pulses.push({ ...cue, airCut: point.airCut, x: point.x, y, z: point.z, yaw, range, age: 0, duration })
  }

  return {
    blood: blood.hit,
    cancelBlade(anchor: Contact) {
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i]
        if (
          (p.kind === 'windup' && p.follow === anchor && isSlash(p.action)) ||
          (p.kind === 'slash4' && p.anchor === anchor)
        )
          pulses.splice(i, 1)
      }
    },
    edge(tip: Vector3, hit: Point & { y: number; yaw: number }, step: number) {
      enqueue({ kind: 'edge', tip, step }, { ...hit, y: hit.y + 1.09 }, 0, 0, 0.105)
    },
    burst(kind: Burst, point: Contact, yaw: number, range: number, anchor?: Contact) {
      enqueue({ kind, anchor }, point, yaw, range, duration[kind])
    },
    windup(action: Power | Slash, point: Contact, yaw: number) {
      if (action === 'core') return
      const move = isSlash(action) ? strikes[action] : POWERS[action]
      enqueue({ kind: 'windup', action, follow: point }, point, yaw, move.range, move.windup / HZ)
    },
    preview(point: Contact | null) {
      target = point
      // Expire the prediction even if the server rejects an overlapping cast.
      previewTime = 0.85
    },
    update(t: number, dt: number, cores: readonly Core[], hands: Field[] = [], heat: Field[] = []) {
      lines.begin()
      impulse.intensity = 0
      if (target) {
        outline(lines, target, true)
        orbit(lines, 0.07, 0.48, 0, t * 5, tau, 0.12, ice, 1, true)
        previewTime -= dt
        if (previewTime <= 0) target = null
      }
      const live: Field[] = cores.map((c) => {
        const compression = Math.max(0, 1 - c.life / 17)
        return {
          ...c,
          compression,
          radius:
            (0.23 + 1.21 * Math.min(1, ((c.duration ?? DURATION) - c.life) / 46)) *
            (1 - 0.62 * compression ** 3),
        }
      })
      live.push(...hands)
      for (const p of pulses)
        if (p.kind === 'boost' && p.age < p.duration)
          heat.push({ ...p, radius: 0.52, compression: 0, wave: Math.max(0.01, p.age / p.duration) })
      for (let i = 0; i < fields.length; i++) fields[i](lines, t, live[i])
      const waves = pulses
        .filter((p) => p.kind === 'collapse' && p.age < p.duration)
        .map((p) => ({ ...p, radius: 1.75, compression: 0, wave: Math.max(0.001, p.age / p.duration) }))
      shells.forEach((show, i) => show(waves[i]))
      const seams: Rift[] = []
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i]
        if (p.age >= p.duration) {
          pulses.splice(i, 1)
          continue
        }
        // Keep the first flash visible even if the previous frame took longer than the cue.
        const u = Math.min(1, (p.age + Math.min(dt, 0.022)) / p.duration)
        // Preparation moves with the avatar. Released effects keep the impact origin.
        lines.origin(p.kind === 'windup' ? p.follow : p.kind === 'slash4' && p.anchor ? p.anchor : p, p.yaw)
        switch (p.kind) {
          case 'edge': {
            // Carry the existing light trail from the posed tip to the first
            // confirmed contact, including targets at the edge of the arc.
            const dx = p.tip.x - p.x,
              dy = p.tip.y - p.y,
              dz = p.tip.z - p.z
            const color = p.step === 3 ? orange : cyan
            const w = (1 - u) ** 2 * 0.15
            lines.point(dx, dy, dz, 0, color)
            lines.point(dx * 0.67, dy * 0.67 + 0.035, dz * 0.67, w * 0.68, color)
            lines.point(0, 0, 0, w, color)
            lines.point(-dx * 0.18, -dy * 0.18, -dz * 0.18, 0, color)
            break
          }
          case 'windup': {
            const action = p.action
            if (isSlash(action) || action === 'cut') {
              bladeTrail(lines, action, (u - 1) * p.duration, p.range)
              if (action === 'cut') charge(lines, u, violet)
            } else charge(lines, u, tones[action])
            break
          }
          case 'slash1':
          case 'slash2':
          case 'slash3':
          case 'slash4':
          case 'slash5':
          case 'slash6':
          case 'slash7':
            bladeTrail(lines, p.kind, u * p.duration, p.range)
            break
          case 'push':
          case 'pull':
            illuminate(p.kind, p)
            wave(lines, u, p.range, p.kind === 'pull')
            break
          case 'cut':
            illuminate(p.kind, p)
            bladeTrail(lines, p.kind, u * p.duration, p.range)
            fracture(lines, u, p)
            if (p.airCut) skyRift(lines, u, p, p.airCut, seams)
            else rupture(lines, u, p, seams)
            break
          case 'dash':
            dodge(lines, u, p.range)
            break
          case 'boost':
            orbit(lines, -0.22 * u, 0.22 + u * 1.11, 0.04, 0, tau, 0.15 * (1 - u), cyan, 1 - u)
            for (let i = 0; i < 12; i++) {
              const a = i * 2.4,
                r = 0.22 + 0.76 * u
              lines.spark(
                Math.sin(a) * r,
                -u * 0.48,
                Math.cos(a) * r,
                0.08 * Math.sin(a),
                -0.33,
                0.08 * Math.cos(a),
                0.067,
                ice,
                1 - u,
              )
            }
            break
          case 'jump':
          case 'land':
          case 'step':
          case 'splash':
            footfall(lines, p.kind, p, u, p.range)
            break
          default:
            impact(lines, u, 0, p.kind)
        }
        p.age += dt
      }
      spray.begin()
      blood.draw(spray, dt)
      spray.finish()
      lens([...live, ...waves, ...heat], seams)
      lines.finish()
    },
    reset() {
      shells.forEach((show) => show())
      lens([])
      blood.reset()
      spray.begin()
      spray.finish()
      pulses.length = 0
      impulse.intensity = 0
      target = null
      lines.begin()
      for (const field of fields) field(lines, 0)
      lines.finish()
    },
  }
}
