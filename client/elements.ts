import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Field } from './lens'
import { groundAt, clear } from '../shared/game'
import type { Position, Snapshot } from '../shared/game'
import { Trails } from './ribbons'

type Arc = { start: Position; chain: Position[]; age: number }
const noise = (i: number) => {
  const a = Math.sin(i * 12.9898) * 43758.5453
  return a - Math.floor(a) - 0.5
}
export class ElementFX {
  private lines: Trails
  private light: PointLight
  private arcs: Arc[] = []
  private hands = new Map<string, { age: number; power: 'fire' | 'lightning' }>()
  readonly heat: Field[] = []
  private waves: (Position & { age: number; yaw: number; range: number; inferno: boolean })[] = []
  constructor(scene: Scene) {
    this.lines = new Trails(scene)
    this.light = new PointLight('Impulslicht', new Vector3(), scene)
    this.light.range = 7
    this.light.intensity = 0
  }
  reset() {
    this.arcs = []
    this.waves = []
    this.heat.length = 0
    this.hands.clear()
    this.light.intensity = 0
    this.lines.begin()
    this.lines.finish()
  }
  charge(player: string, power: 'fire' | 'lightning') {
    this.hands.set(player, { age: 0, power })
  }
  strike(player: string, start: Position, chain: Position[]) {
    this.hands.delete(player)
    if (this.arcs.length === 8) this.arcs.shift()
    this.arcs.push({ start: { x: start.x, y: start.y, z: start.z }, chain, age: 0 })
  }
  wave(player: string, p: Position, yaw: number, range: number, inferno: boolean) {
    this.hands.delete(player)
    if (this.waves.length >= 6) this.waves.shift()
    this.waves.push({ x: p.x, y: p.y, z: p.z, age: 0, yaw, range, inferno })
  }
  private flash(p: Position, strength: number, hot = false) {
    if (strength <= this.light.intensity) return
    this.light.position.copyFromFloats(p.x, p.y, p.z)
    if (hot) this.light.diffuse.set(1, 0.24, 0.055)
    else this.light.diffuse.set(0.31, 0.44, 1)
    this.light.intensity = strength
  }
  private bolt(a: Position, b: Position, seed: number, w: number, alpha: number, fork = true) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z
    const d = Math.hypot(dx, dy, dz),
      n = Math.min(48, 4 + Math.floor(d * 4)),
      s = Math.min(0.76, d * 0.29)
    const lines = this.lines
    for (let k = 0; k <= n; k++) {
      const u = k / n,
        j = seed + k * 7,
        f = s * Math.sin(u * Math.PI) ** 0.45
      const x = a.x + dx * u + noise(j) * f,
        y = a.y + dy * u + noise(j + 1) * f,
        z = a.z + dz * u + noise(j + 2) * f
      lines.point(
        x,
        y,
        z,
        k === 0 || k === n ? 0 : w * (1 - 0.38 * u + noise(j + 3) * 0.33),
        fork ? 0x5586ff : 0x9951ff,
        alpha,
      )
    }
    if (!fork) return
    for (let i = 1; i <= 3; i++) {
      const k = Math.floor((n * i) / 4),
        u = k / n,
        j = seed + 7 * k,
        f = s * Math.sin(u * Math.PI) ** 0.45
      const x = a.x + dx * u + noise(j) * f,
        y = a.y + dy * u + noise(j + 1) * f,
        z = a.z + dz * u + noise(j + 2) * f
      this.bolt(
        { x, y, z },
        {
          x: x + dx * 0.13 + noise(j + 4) * 1.6,
          y: y + noise(j + 5) * 2,
          z: z + dz * 0.13 + noise(j + 6) * 1.6,
        },
        j + 68,
        w * 0.43,
        alpha * 0.85,
        false,
      )
    }
  }
  private corona(p: Position, seed: number, size: number) {
    for (let i = 0; i < 7; i++) {
      const j = seed + i * 3
      this.bolt(
        p,
        { x: p.x + noise(j) * size, y: p.y + noise(j + 1) * size, z: p.z + noise(j + 2) * size },
        j,
        0.063,
        0.95,
        false,
      )
    }
  }
  // The coal bed, yellow cores, smoke and embers share one camera-facing ribbon stream.
  private blaze(x: number, y: number, z: number, size: number, t: number, count: number, fade: number) {
    const l = this.lines
    for (let i = 0; i < count; i++) {
      const k = i * 2.4 + t * 0.6,
        phase = (t * (1.9 + noise(i) * 0.76) + i * 0.618 + 1000) % 1
      const bx = x + Math.sin(k) * size * 0.205,
        bz = z + Math.cos(k) * size * 0.2
      const h = size * (0.52 + 0.39 * Math.sin(phase * Math.PI) + 0.3 * noise(i + 2))
      const sway = phase * 5 + k
      const dx = Math.cos(sway) * 0.18 * size,
        dz = Math.sin(sway) * 0.15 * size
      const w = size * (0.13 + 0.075 * Math.sin(Math.PI * phase))
      l.point(bx, y, bz, 0, 0x972009, 0, 'flame')
      l.point(bx, y + h * 0.13, bz, w, 0xfc340a, 0.82 * fade, 'flame')
      l.point(bx + dx * 0.6, y + h * 0.48, bz + dz * 0.65, w * 0.74, 0xff7210, 0.93 * fade, 'flame')
      l.point(bx - dx * 0.22, y + h * 0.77, bz - dz * 0.2, w * 0.39, 0xfe3505, 0.74 * fade, 'flame')
      l.point(bx + dx * 0.4, y + h, bz + dz, 0, 0x790907, 0, 'flame')
      l.spark(bx, y + h * 0.04, bz, dx * 0.4, h * 0.72, dz * 0.4, w * 0.91, 0xffbd36, 0.94 * fade)
      l.spark(
        bx + dx * phase * 2,
        y + phase * size * 1.42,
        bz + dz * phase * 2,
        dx * 0.24,
        size * 0.096,
        dz * 0.3,
        0.024 * size,
        0xff991c,
        (1 - phase) * fade,
      )
      if (i % 3 === 0)
        l.puff(
          bx + dx * 2,
          y + size * (0.61 + phase * 0.85),
          bz + dz * 2,
          size * (0.21 + phase * 0.28),
          0x382934,
          (1 - phase) * 0.37 * fade,
        )
    }
  }
  private drawWaves(t: number, dt: number) {
    this.waves = this.waves.filter((w) => w.age < 0.84)
    for (const w of this.waves) {
      w.age += dt
      const u = Math.min(1, w.age / 0.58),
        reach = w.range * (1 - (1 - u) ** 2),
        alpha = Math.min(1, Math.max(0, (0.84 - w.age) * 3.2))
      for (let i = -13; i <= 13; i++) {
        const a = w.yaw + (i * (w.inferno ? 1.06 : 0.64)) / 13,
          d = reach * (0.92 + 0.135 * noise(i))
        const x = w.x + Math.sin(a) * d,
          z = w.z + Math.cos(a) * d
        if (!clear(w, { x, z })) continue
        const base = groundAt(x, z) + 0.11
        const y = w.y + (base - w.y) * Math.min(1, u * 2.7)
        const height = (0.85 + 1.55 * Math.sin(u * 2.55)) * (1 + 0.47 * noise(i + 44))
        this.blaze(x, y, z, height, t + i + 14, 4, alpha)
        if (i === 0) {
          this.flash({ x, y: y + 1, z }, 1.6 * alpha, true)
          this.heat.push({ x, y: y + 1, z, radius: 3.3, compression: 0, wave: -1 - t * 23 })
        }
      }
    }
  }
  update(t: number, dt: number, s: Snapshot, palm: (id: string) => Position | undefined) {
    const frame = Math.floor(t * 22)
    this.light.intensity = 0
    this.lines.begin()
    this.lines.origin({ x: 0, y: 0, z: 0 })
    this.heat.length = 0
    for (const [id, hand] of this.hands) {
      const { age, power } = hand
      const p = palm(id)
      if (!p || age > 0.65) {
        this.hands.delete(id)
        continue
      }
      hand.age += dt
      if (power === 'fire') {
        this.blaze(p.x, p.y - 0.15, p.z, 0.42 + age * 1.52, t, 4, 1)
        this.flash(p, 0.45 + age * 1.8, true)
        continue
      }
      this.corona(p, frame, 0.45 + 1.5 * age)
      this.flash(p, 0.18 + age * 1.65)
    }
    this.arcs = this.arcs.filter((a) => a.age < 0.5)
    for (const arc of this.arcs) {
      arc.age += dt
      const fade = Math.max(0, 1 - arc.age * 2)
      this.corona(arc.start, frame, 1.3 * fade)
      this.flash(arc.chain[0] ?? arc.start, fade * 1.35)
      let a = arc.start
      for (const [i, b] of arc.chain.entries()) {
        const age = arc.age - 0.021 * i
        if (age < 0) break
        const seed = Math.floor(age * 24) + i * 99
        this.bolt(a, b, seed, 0.33, Math.min(1, fade * 2))
        this.bolt(a, b, seed + 341, 0.114, fade * 0.9, false)
        this.corona(b, seed, 2 * fade)
        a = b
      }
    }
    for (const c of s.cores) {
      if (!c.electric) continue
      this.corona(c, frame, 5)
      const n = (c.duration! - c.life) % 15
      if (n > 7) continue
      let i = 0
      for (const e of s.enemies) {
        if (e.capturedBy !== c.owner || ++i > 8) continue
        this.bolt(c, { x: e.x, y: e.y + e.height + 1, z: e.z }, frame * 7 + e.id, 0.23, 1 - n / 9)
      }
      this.flash(c, 0.9)
    }
    this.drawWaves(t, dt)
    let fires = 0
    for (const e of s.enemies) {
      if (!e.burning || fires++ >= 30) continue
      const y = e.y + e.height
      const size = e.kind === 'hammerBoss' ? 2.1 : 1.15
      this.blaze(
        e.x,
        y + size * 0.48,
        e.z,
        1.75 * size,
        t + e.id * 12.01,
        fires <= 12 ? 6 : 3,
        Math.min(1, (e.burning.until - s.tick) / 8),
      )
      if (fires <= 3)
        this.heat.push({ x: e.x, y: y + 1.6, z: e.z, radius: 1.05, compression: 0, wave: -1 - t * 15 })
    }
    let count = 0
    for (const e of s.enemies) {
      if (!e.shocked || count >= 32) continue
      count++
      const x = e.x,
        y = e.y + e.height + 1.1,
        z = e.z,
        k = e.id * 7 + frame
      const r = noise(k) * 6.28,
        dx = 0.44 * Math.cos(r),
        dz = 0.44 * Math.sin(r)
      this.bolt(
        { x: x + dx, y: y + 0.73, z: z + dz },
        { x: x - dz, y: y - 0.58, z: z + dx },
        k,
        0.095,
        Math.min(0.95, (e.shocked.until - s.tick) / 10),
        false,
      )
    }
    this.lines.finish()
  }
}
