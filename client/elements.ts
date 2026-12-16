import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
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
  private hands = new Map<string, number>()
  constructor(scene: Scene) {
    this.lines = new Trails(scene)
    this.light = new PointLight('Impulslicht', new Vector3(), scene)
    this.light.range = 7
    this.light.intensity = 0
  }
  reset() {
    this.arcs = []
    this.hands.clear()
    this.light.intensity = 0
    this.lines.begin()
    this.lines.finish()
  }
  charge(player: string) {
    this.hands.set(player, 0)
  }
  strike(player: string, start: Position, chain: Position[]) {
    this.hands.delete(player)
    if (this.arcs.length === 8) this.arcs.shift()
    this.arcs.push({ start: { x: start.x, y: start.y, z: start.z }, chain, age: 0 })
  }
  private flash(p: Position, strength: number) {
    if (strength <= this.light.intensity) return
    this.light.position.copyFromFloats(p.x, p.y, p.z)
    this.light.diffuse.set(0.31, 0.44, 1)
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
  update(t: number, dt: number, s: Snapshot, palm: (id: string) => Position | undefined) {
    const frame = Math.floor(t * 22)
    this.light.intensity = 0
    this.lines.begin()
    this.lines.origin({ x: 0, y: 0, z: 0 })
    for (const [id, age] of this.hands) {
      const p = palm(id)
      if (!p || age > 0.65) {
        this.hands.delete(id)
        continue
      }
      this.hands.set(id, age + dt)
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
