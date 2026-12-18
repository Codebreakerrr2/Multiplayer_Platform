import { alongWall, fireball, spells, wallHalf, type MageSpell } from '../shared/magic'
import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Field } from './lens'
import { vortex, groundAt, clear, grenadePoint, blastRadius } from '../shared/game'
import { coreField } from './singularity'
import type { Core, Position, Snapshot } from '../shared/game'
import { Trails } from './ribbons'

type Arc = { player: string; start: Position; chain: Position[]; age: number }
const noise = (i: number) => {
  const a = Math.sin(i * 12.9898) * 43758.5453
  return a - Math.floor(a) - 0.5
}
export class ElementFX {
  private knots: { owner: string; point: Position; age: number }[] = []
  bind(owner: string, point: Position) {
    if (this.knots.length >= 4) this.knots.shift()
    this.knots.push({ owner, point, age: 0 })
  }
  private soot: Trails
  private lines: Trails
  private light: PointLight
  private ignitions: (Position & { age: number })[] = []
  private arcs: Arc[] = []
  private blasts: (Position & { age: number })[] = []
  private impacts: (Position & { age: number; ice: boolean })[] = []
  private hands = new Map<string, { age: number; power: 'black' | 'fire' | 'lightning' }>()
  readonly heat: Field[] = []
  private fistTrails = new Map<string, { point: Position; age: number }[]>()
  private fists: (Position & {yaw:number;range:number;side:number;age:number})[]=[]
  private waves: (Position & {
    age: number
    yaw: number
    range: number
    end?: Position
    inferno: boolean
  })[] = []
  constructor(scene: Scene) {
    this.soot = new Trails(scene, true)
    this.lines = new Trails(scene)
    this.light = new PointLight('Impulslicht', new Vector3(), scene)
    this.light.range = 7
    this.light.intensity = 0
  }
  reset() {
    this.soot.begin()
    this.soot.finish()
    this.knots = []
    this.ignitions = []
    this.arcs = []
    this.blasts = []
    this.impacts = []
    this.waves = []
    this.fists = []
    this.fistTrails.clear()
    this.heat.length = 0
    this.hands.clear()
    this.light.intensity = 0
    this.lines.begin()
    this.lines.finish()
  }
  charge(player: string, power: 'black' | 'fire' | 'lightning') {
    this.hands.set(player, { age: 0, power })
  }
  strike(player: string, start: Position, chain: Position[]) {
    this.hands.delete(player)
    if (this.arcs.length === 8) this.arcs.shift()
    this.arcs.push({ player, start: { x: start.x, y: start.y, z: start.z }, chain, age: 0 })
  }
  wave(
    player: string,
    p: Position,
    yaw: number,
    range: number,
    inferno: boolean,
    passages?: number,
    end?: Position,
  ) {
    this.hands.delete(player)
    if (this.waves.length >= 6) this.waves.shift()
    this.waves.push({ x: p.x, y: p.y, z: p.z, age: 0, yaw, range, inferno, passages, end })
  }
  explode(p: Position) {
    if (this.blasts.length >= 4) this.blasts.shift()
    this.blasts.push({ ...p, age: 0 })
  }
  private drawBlasts(s: Snapshot, tick: number, t: number, dt: number) {
    const l = this.lines
    for (const g of s.grenades ?? []) {
      const p = grenadePoint(g, tick)
      l.puff(p.x, p.y, p.z, 0.195, 0x231e21, 1)
      l.puff(p.x, p.y + 0.1, p.z, 0.12, 0xff6826, 0.98)
      for (let j = 0; j < 12; j++) {
        const a = grenadePoint(g, tick - j * 0.47)
        l.point(a.x, a.y, a.z, j === 0 || j === 11 ? 0 : 0.062, 0xffbe5f, 1 - j / 12)
      }
    }
    this.blasts = this.blasts.filter((b) => b.age < 1.02)
    for (const b of this.blasts) {
      b.age += dt
      const u = Math.min(1, b.age / 1.02),
        r = blastRadius * (1 - (1 - u) ** 5)
      const fade = Math.max(0, 1 - u * 1.65)
      this.flash({ x: b.x, y: b.y + 1, z: b.z }, 2.4 * fade * fade, true)
      this.heat.push({ ...b, y: b.y + 1, radius: 1.55, compression: 0, wave: u })
      for (let i = 0; i <= 60; i++) {
        const a = (i * Math.PI) / 30,
          x = b.x + Math.sin(a) * r,
          z = b.z + Math.cos(a) * r
        l.point(x, b.y + 0.08, z, i === 0 || i === 60 ? 0 : 0.31 * fade, 0xff9632, fade)
      }
      for (let i = 0; i < 32; i++) {
        const a = i * 2.4,
          d = r * (0.62 + noise(i) * 0.78),
          dx = Math.sin(a) * d,
          dz = Math.cos(a) * d
        const y = b.y + u * (8 + noise(i + 9) * 9) - 10 * u * u
        if (y > b.y) l.spark(b.x + dx, y, b.z + dz, dx * 0.24, 0.44 - u, dz * 0.24, 0.078, 0xffc448, 1 - u)
        if (i < 11) {
          if (fade)
            this.blaze(b.x + dx * 0.61, b.y, b.z + dz * 0.61, (3.7 + noise(i) * 3) * fade, t + i, 5, fade)
          l.puff(
            b.x + dx * 0.56,
            b.y + 0.54 + u * (2.5 + noise(i + 5) * 3),
            b.z + dz * 0.56,
            0.45 + u * 1.5,
            0x302a31,
            Math.sin(u * Math.PI) * 0.58,
          )
        }
      }
    }
  }
  impact(p: Position, ice = false) {
    if (this.impacts.length === 4) this.impacts.shift()
    this.impacts.push({ ice, x: p.x, y: p.y, z: p.z, age: 0 })
  }
  private flash(p: Position, strength: number, hot: boolean | 'black' = false) {
    if (strength <= this.light.intensity) return
    this.light.position.copyFromFloats(p.x, p.y, p.z)
    if (hot === 'black') this.light.diffuse.set(0.68, 0.109, 0.032)
    else if (hot) this.light.diffuse.set(1, 0.24, 0.055)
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
        fork ? 0x287eff : 0x6fdfff,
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
  blackCast(player: string, p: Position) {
    this.hands.delete(player)
    this.ignitions.push({ x: p.x, y: p.y, z: p.z, age: 0 })
  }
  // Spiral in the same angular direction as the captured bodies. Both
  // ends are anchored in world space, including during the final squeeze.
  private spiral(
    c: ReturnType<typeof coreField>,
    angle: number,
    distance: number,
    height: number,
    seed: number,
    t: number,
    fromBody: boolean,
  ) {
    const r = c.radius,
      k = c.compression
    const turns = (fromBody ? 1.34 : 2.48) + k * 1.1
    const width = fromBody ? 0.32 : r * 0.26
    const phase = t * 8 + seed * 3.71
    const tint = seed % 4 === 0 ? 0xa6370d : seed % 2 ? 0x554843 : 0x322d2c
    for (let j = 0; j <= 18; j++) {
      const u = j / 18,
        crest = Math.sin(Math.PI * u)
      const ripple = Math.sin(phase - u * 12 + Math.sin(phase * 0.56 + u * 7))
      const a = angle + u * turns + 0.09 * crest * ripple
      const d = r * 0.91 + (distance - r * 0.91) * (1 - u) ** 1.4 + 0.12 * r * crest * ripple
      const y = height * (1 - u) ** 2 + r * crest * (0.27 * Math.sin(a * 2 + seed) + 0.12 * ripple)
      const w = j === 0 || j === 18 ? 0 : width * crest ** 0.48 * (1.46 - u) * (0.87 + 0.22 * ripple)
      this.lines.point(c.x + d * Math.sin(a), c.y + y, c.z + d * Math.cos(a), w, tint, 0.96, 'black')
    }
  }
  private shadowFire(x: number, y: number, z: number, size: number, t: number, count: number, fade: number) {
    const l = this.lines
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + t * 1.7,
        u = (t * (1.15 + 0.4 * noise(i)) + i * 0.618) % 1
      const base = y + size * (i % 3) * 0.33,
        h = size * (0.87 + 0.54 * Math.sin(u * Math.PI))
      const tint = i % 4 === 0 ? 0x9b2b0b : i % 2 ? 0x454441 : 0x696560
      for (let j = 0; j <= 6; j++) {
        const v = j / 6,
          twist = a + v * 1.9 + 0.38 * Math.sin(13 * t + v * 6 + i)
        const r = size * (0.31 + 0.096 * Math.sin(v * 8 + a))
        const w = j === 0 || j === 6 ? 0 : size * (0.35 - 0.26 * v) * (0.9 + 0.16 * Math.cos(a + v * 8))
        l.point(x + r * Math.sin(twist), base + v * h, z + r * Math.cos(twist), w, tint, fade, 'black')
      }
      const dx = Math.sin(a) * size,
        dz = Math.cos(a) * size
      l.spark(
        x + dx * (0.37 + u * 0.36),
        base + u * h * 1.64,
        z + dz * 0.53,
        dx * 0.038,
        0.13 * size,
        dz * 0.04,
        0.022 * size,
        tint,
        (1 - u) * fade,
      )
      if (i % 3 === 0)
        l.puff(
          x + dx * 0.33,
          base + size * (1.15 + u * 1.46),
          z + dz * 0.33,
          size * (0.21 + u * 0.48),
          0x181818,
          (1 - u) * fade * 0.62,
        )
    }
  }
  private drawVortices(s: Snapshot, tick: number) {
    const l = this.lines,
      ground = this.soot
    ground.begin()
    for (const p of s.players) {
      const v = p.vortex
      if (!v) continue
      const q = v.origin ?? p,
        x = q.x,
        y = q.y,
        z = q.z
      const dt = (tick - v.burst) / 30,
        t = tick / 30
      if (!v.origin) {
        const u = Math.min(1, Math.max(0, (tick - v.start) / vortex.draw))
        this.heat.push({ x, y: y + 1, z, radius: 0.39 + 0.23 * u, compression: -0.93 + 0.21 * u })
        // Winding streamers collapse into the caster. Their trailing ends skim the street.
        for (let i = 0; i < 18; i++) {
          const phase = (u * 0.92 + i * 0.071) % 1
          for (let j = 0; j <= 10; j++) {
            const h = j / 10,
              r = 0.48 + vortex.radius * (1 - 0.83 * u) * (1 - 0.66 * phase) * (1 - h * 0.94)
            const a = i * 2.4 + t * 2.3 + h * h * 1.25
            const w = Math.sin(h * Math.PI) * (0.09 + 0.11 * u)
            l.point(
              x + Math.sin(a) * r,
              y + 0.12 + h * (0.68 + 0.54 * Math.sin(i + u * 5)) + 0.19 * Math.sin(h * 3.14),
              z + Math.cos(a) * r,
              w,
              i % 6 === 0 ? 0x863415 : 0x696862,
              0.84,
              'black',
            )
          }
        }
        this.shadowFire(x, y + 0.09, z, 0.5 + 0.74 * u, t, 7, 0.82)
        continue
      }
      if (dt < 0) continue
      const u = Math.min(1, dt / 0.63),
        radius = 0.38 + vortex.blastRadius * (1 - (1 - u) ** 3)
      const fade = Math.min(1, Math.max(0, (2.75 - dt) * 0.85))
      ground.origin(q)
      ground.stain(0, 0, Math.min(3.9, radius), 0x0b0908, 0.72 * fade)
      for (let i = 0; i < 32; i++) {
        const a = i * 2.39996,
          dx = Math.sin(a),
          dz = Math.cos(a),
          r = Math.min(radius, 3.8 + 0.51 * Math.sin(i * 37))
        ground.stain(
          dx * r,
          dz * r,
          0.38 + 0.29 * Math.sin(i * 5),
          i % 7 === 0 ? 0x752008 : 0x121110,
          0.87 * fade,
        )
      }
      if (dt > 1.55) continue
      if (u < 1) {
        this.flash({ x, y: y + 1, z }, 2.75 * (1 - u) ** 2, 'black')
        this.heat.push({ x, y: y + 0.87, z, radius: 1.55, compression: 0.78, wave: 0.06 + 0.9 * u })
        this.shadowFire(x, y + 0.12, z, 2.1 - u, t, 10, 1 - u)
        // Two torn fronts, a low soot skirt and a higher rolling crest.
        for (let k = 0; k < 2; k++)
          for (let j = 0; j <= 72; j++) {
            const a = (j * Math.PI) / 36,
              r = radius * (1 - 0.16 * k) + 0.1 * Math.sin(a * 7 + t * 16)
            const w = j === 0 || j === 72 ? 0 : (0.39 - 0.13 * k) * (1 - u * u)
            l.point(
              x + r * Math.sin(a),
              y + 0.21 + k * (0.46 + 0.18 * Math.cos(9 * a)),
              z + r * Math.cos(a),
              w,
              k ? 0x65625b : 0x8e2d0b,
              0.95 * (1 - u * u),
              'black',
            )
          }
      }
      for (let i = 0; i < 28; i++) {
        const a = i * 2.4,
          dx = Math.sin(a),
          dz = Math.cos(a)
        const life = Math.min(1, dt / (0.82 + 0.31 * Math.cos(i)))
        const r = 0.29 + (2.97 + 1.91 * Math.sin(13 * i)) * (1 - (1 - life) ** 3)
        const h = (1.87 + 1.21 * Math.sin(i * 7.38)) * Math.sin(life * Math.PI)
        if (life < 1)
          for (let j = 0; j <= 7; j++) {
            const f = j / 7,
              bend = 0.32 * Math.sin(i + f * 7 + t * 9) * f
            const d = r * (0.53 + f * 0.7)
            const w = j === 0 || j === 7 ? 0 : (0.64 - 0.46 * f) * (1 - life * life)
            l.point(
              x + d * dx + dz * bend,
              y + 0.14 + f * h,
              z + d * dz - dx * bend,
              w,
              i % 5 === 0 ? 0x96310e : 0x484744,
              1 - life ** 3,
              'black',
            )
          }
        const smoke = dt / 1.55
        l.puff(
          x + r * dx,
          y + 0.41 + smoke * (1.9 + Math.sin(i)),
          z + r * dz,
          0.48 + smoke * 0.96,
          0x151514,
          (1 - smoke) * 0.66,
        )
        for (let j = 0; j < 2; j++) {
          const d = smoke * (4 + 2.7 * Math.cos(i + j)),
            up = 0.25 + smoke * (4 + 1.9 * Math.sin(i + j)) - smoke * smoke * 2
          l.spark(
            x + dx * d,
            y + up,
            z + dz * d,
            dx * 0.14,
            0.12,
            dz * 0.14,
            0.031,
            i % 5 ? 0x9b9589 : 0xe45816,
            1 - smoke,
          )
        }
      }
    }
    ground.finish()
  }
  punch(p: Position, yaw:number, range:number, side:number){
    if (this.fists.length >= 8) this.fists.shift()
    this.fists.push({x:p.x,y:p.y+1.42,z:p.z,yaw,range,side,age:0})
  }
  private drawFists(dt:number){
    for(let i=this.fists.length-1;i>=0;i--){
      const w=this.fists[i]
      const u=Math.min(1,w.age/.34)
      w.age+=dt
      if(u>=1){this.fists.splice(i,1);continue}
      const dx=Math.sin(w.yaw),dz=Math.cos(w.yaw)
      const reach=Math.min(w.range,.65+(w.range-.65)*(1-(1-u)**3))
      const fade=1-u*u
      const x=w.x+dx*reach+dz*w.side*.21*(1-u),z=w.z+dz*reach-dx*w.side*.21*(1-u)
      const radius=.24+reach*.34
      this.flash({x,y:w.y,z},4.6*fade,true)
      this.heat.push({x,y:w.y,z,radius,compression:0,wave:-1-u*9})
      for(let layer=0;layer<3;layer++){
        for(let j=0;j<=50;j++){
          const a=j*Math.PI/24+w.side*u*1.6
          const r=radius*(1-.09*layer+.075*noise(j+layer*11))
          const h=Math.sin(a)*r*.59
          const side=Math.cos(a)*r
          const back=layer*.15+Math.min(.33,reach*.21)*noise(j)
          const px=x+dz*side-dx*back,pz=z-dx*side-dz*back
          const width=j===0||j===50?0:layer===0?.37:layer===1?.13:.052
          this.lines.point(px,w.y+h,pz,width,layer===0?0xff2600:layer===1?0xff9709:0xfff490,fade,layer===0?'flame':false)
        }
      }
      for(let j=0;j<21;j++){
        const a=j*2.4,side=radius*Math.cos(a),h=radius*Math.sin(a)*.59
        const len=Math.min(reach,(1.6+noise(j)*2.5)*(.65+u))
        for(let k=0;k<=5;k++){
          const v=k/5,curve=(1-v*.58),d=reach-len*v
          this.lines.point(w.x+dx*d+dz*side*curve,w.y+h*curve+v*v*.51,w.z+dz*d-dx*side*curve,
            k===0||k===5?0:.14*(1-v),j%3?0xff4806:0xffce42,fade,'flame')
        }
        this.lines.spark(x+side*dz,w.y+h,z-side*dx,side*.28*dz-dx*.42,h*.32+.14,-side*.28*dx-dz*.42,.046,0xffd867,fade)
      }
    }
  }
  private drawWaves(t: number, dt: number) {
    this.drawFists(dt)
    this.waves = this.waves.filter((w) => w.age < 0.84)
    for (const w of this.waves) {
      w.age += dt
      const u = Math.min(1, w.age / 0.58),
        reach = w.range * (1 - (1 - u) ** 2),
        alpha = Math.min(1, Math.max(0, (0.84 - w.age) * 3.2))
      if (!w.inferno) {
        // A sweeping cutting edge with trailing tongues of fire. Its centre travels
        // from the animated blade to the server's wall-clipped aim point.
        const sx = Math.sin(w.yaw),
          sz = Math.cos(w.yaw)
        const end = w.end ?? { x: w.x + sx * w.range, y: w.y, z: w.z + sz * w.range }
        const dx = end.x - w.x,
          dy = end.y - w.y,
          dz = end.z - w.z
        const len = Math.hypot(dx, dy, dz) || 1
        const tilt = dy / len,
          flat = Math.hypot(dx, dz) / len
        const front = 1 - (1 - Math.min(1, w.age / 0.39)) ** 2
        const width = Math.min(w.end ? 4.2 : 7, w.range * (w.end ? 0.24 : 0.6)) * front
        const taper = 0.36 + 0.64 * front
        for (let layer = 0; layer < 2; layer++) {
          for (let i = -22; i <= 22; i++) {
            const h = i / 22,
              edge = 1 - h * h
            const side = h * width,
              up = side * 0.25 + 0.1 * Math.sin(t * 23 + h * 11)
            const v = front * (1 - 0.23 * h * h) - layer * 0.016
            const x = w.x + dx * v + sz * side - tilt * sx * up,
              z = w.z + dz * v - sx * side - tilt * sz * up
            const y = w.end
              ? w.y + dy * v + up * flat
              : w.y + (groundAt(x, z) + 1 - w.y) * Math.min(1, front * 2) + up * 0.48
            if (!w.end && !clear(w, { x, z })) continue
            this.lines.point(
              x,
              y,
              z,
              edge ** 0.47 * taper * (layer ? 0.19 : 0.85),
              layer ? 0xffdb63 : 0xff3704,
              alpha,
              layer ? false : 'flame',
            )
            if (layer || i % 2 !== 0) continue
            if (i === 0) {
              this.flash({ x, y, z }, 3.4 * alpha, true)
              this.heat.push({ x, y, z, radius: 2.4, compression: 0, wave: -1 - t * 23 })
            }
            const tail = Math.min(v, (1.8 + noise(i) * 2.1) / len)
            for (let j = 0; j <= 7; j++) {
              const a = j / 7,
                bend = Math.sin(t * 16 + i + a * 6) * a * 0.31
              this.lines.point(
                x - dx * tail * a + sz * bend,
                y - dy * tail * a + a * a * (1 + noise(i) * 1.6),
                z - dz * tail * a - sx * bend,
                j === 0 || j === 7 ? 0 : (1 - a) * 0.64 * taper,
                0xff4809,
                alpha,
                'flame',
              )
            }
            this.lines.spark(
              x,
              y + 0.28 + noise(i) * front,
              z,
              -dx * 0.04,
              0.26 - dy * 0.04,
              -dz * 0.04,
              0.065,
              0xffb025,
              alpha,
            )
            if (front > 0.75 && i % 4 === 0) this.blaze(x, y - 0.42, z, 1.3 + edge, t + i, 3, alpha)
          }
        }
        continue
      }
      for (let i = -13; i <= 13; i++) {
        const a = w.yaw + (i * 1.06) / 13,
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
  private warning(a: MageSpell, u: number) {
    const l = this.lines
    const radius = spells[a.kind].radius
    const hot = a.kind === 'eruption' ? 0xff2808 : 0xff7817
    if (a.kind === 'wall') {
      for (const side of [-1, 1]) {
        for (let i = 0; i <= 24; i++) {
          const p = alongWall(a, (i / 12 - 1) * wallHalf)
          const x = p.x + Math.sin(a.yaw) * radius * side,
            z = p.z + Math.cos(a.yaw) * radius * side
          l.point(x, groundAt(x, z) + 0.078, z, i === 0 || i === 24 ? 0 : 0.1 + u * 0.06, hot)
        }
      }
      return
    }
    const { x, y, z } = a.to
    for (let i = 0; i <= 64; i++) {
      const v = (i * Math.PI) / 32,
        dx = Math.sin(v),
        dz = Math.cos(v)
      l.point(
        x + dx * radius,
        y + 0.067,
        z + dz * radius,
        i === 0 || i === 64 ? 0 : 0.11 + 0.06 * u,
        hot,
        0.85,
      )
    }
    for (let j = 0; j < 12; j++) {
      const v = (j * Math.PI) / 6,
        dx = Math.sin(v),
        dz = Math.cos(v)
      if (a.kind === 'eruption') {
        const r = radius * (0.63 + 0.2 * noise(j)),
          rise = 0.35 + u * (1 + noise(j))
        l.spark(x + dx * r, y + 0.07, z + dz * r, dx * 0.14, rise, dz * 0.14, 0.065, 0xff4617, u)
      }
      l.spark(
        x + dx * radius,
        y + 0.075,
        z + dz * radius,
        -dx * radius * u * 0.79,
        0.01,
        -dz * radius * u * 0.79,
        0.093,
        0xff9a22,
        0.89,
      )
    }
  }
  private iceShard(p: Position, size: number, phase: number) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + phase,
        dx = Math.sin(a) * size,
        dz = Math.cos(a) * size
      for (const sign of [-1, 1])
        this.lines.spark(
          p.x + dx,
          p.y,
          p.z + dz,
          -dx,
          sign * size * 1.6,
          -dz,
          size * 0.26,
          i % 2 ? 0xa9faff : 0x369cef,
          0.96,
        )
    }
  }
  private drawMagic(s: Snapshot, tick: number, t: number) {
    for (const p of s.players)
      if (p.frozenTicks) {
        const size = Math.min(1, p.frozenTicks / 7)
        for (let j = 0; j < 9; j++) {
          const a = j * 2.4,
            r = 0.5 + Math.sin(j) * 0.11,
            h = (0.92 + (j % 3) * 0.51) * size
          const x = p.x + Math.sin(a) * r,
            z = p.z + Math.cos(a) * r
          this.lines.spark(
            x,
            p.y,
            z,
            0.13 * Math.sin(a),
            h,
            0.13 * Math.cos(a),
            0.34,
            j % 2 ? 0x2a97e8 : 0x84e8ff,
            0.78,
          )
          this.lines.spark(x, p.y, z, 0.13 * Math.sin(a), h, 0.13 * Math.cos(a), 0.061, 0xf0ffff, 1)
        }
      }
    for (const e of s.enemies) {
      const a = e.spell
      if (!a) continue
      const u = Math.min(1, (tick - a.start) / (a.release - a.start))
      if (a.frost) {
        this.iceShard(a.from, 0.16 + u * 0.36, t * 4)
        this.flash(a.from, 0.4 + u)
        for (let i = 0; i < 12; i++) {
          const angle = (i * Math.PI) / 6 + t * 2
          this.lines.spark(
            a.to.x + Math.cos(angle) * 0.7,
            a.to.y + 0.08,
            a.to.z + Math.sin(angle) * 0.7,
            -0.21 * Math.sin(angle),
            0,
            0.21 * Math.cos(angle),
            0.065,
            0x68edff,
            0.95,
          )
        }
        continue
      }
      this.warning(a, u)
      const x = e.x + Math.sin(e.yaw) * 0.55,
        z = e.z + Math.cos(e.yaw) * 0.55,
        y = e.y + 1.6 + u * 1.14
      this.blaze(x, y, z, 0.45 + u * 0.86, t, 7, 1)
      this.flash({ x, y, z }, 0.22 + u * 0.71, true)
      for (let j = 0; j < 6; j++) {
        const theta = (j * Math.PI) / 3 + t * 4
        this.lines.spark(
          x + 0.5 * Math.sin(theta),
          y + 0.22,
          z + 0.5 * Math.cos(theta),
          -0.43 * Math.sin(theta),
          0.4,
          -0.43 * Math.cos(theta),
          0.05,
          0xff983a,
          u,
        )
      }
    }
    for (const a of s.spells ?? []) {
      const life = (tick - a.release) / (a.end - a.release)
      if (a.kind === 'bolt') {
        const p = fireball(a, tick)
        if (a.frost) {
          this.iceShard(p, 0.32, t * 8)
          this.flash(p, 1.3)
          for (let j = 1; j <= 6; j++) {
            const q = fireball(a, tick - j * 0.85)
            this.lines.spark(
              q.x,
              q.y,
              q.z,
              p.x - q.x,
              p.y - q.y,
              p.z - q.z,
              0.24 - j * 0.028,
              j === 1 ? 0xf4ffff : 0x419fff,
              1 - j * 0.12,
            )
          }
          continue
        }
        this.warning(a, 1)
        for (let j = 0; j < 6; j++) {
          const q = fireball(a, tick - j * 1.27)
          this.blaze(q.x, q.y - 0.24, q.z, 0.94 - j * 0.107, t + j * 4, 4, 1 - j * 0.12)
          this.lines.spark(q.x, q.y, q.z, p.x - q.x, p.y - q.y + 0.1, p.z - q.z, 0.16, 0xff6a12, 0.8)
        }
        this.flash(p, 1.13, true)
      } else if (a.kind === 'eruption') {
        const { x, y, z } = a.to
        const rise = Math.sin(Math.min(1, 0.08 + life) * Math.PI)
        for (let i = 0; i < 13; i++) {
          const k = i * 2.4,
            r = Math.sqrt(i) * 0.56
          this.blaze(
            x + Math.sin(k) * r,
            y,
            z + Math.cos(k) * r,
            1 + rise * (3.92 - r),
            t + 17 * i,
            4,
            1 - life,
          )
        }
        this.flash({ x, y: y + 1, z }, 1.7 * rise, true)
        this.heat.push({ x, y: y + 1, z, radius: 2.4, compression: 0, wave: -1 - t * 17 })
      } else {
        for (let i = -8; i <= 8; i++) {
          const q = alongWall(a, (i * wallHalf) / 8)
          this.blaze(
            q.x,
            groundAt(q.x, q.z),
            q.z,
            1.86 + noise(i),
            t + 12 + i,
            3,
            Math.min(1, (1 - life) * 7),
          )
        }
        this.heat.push({ ...a.to, y: a.to.y + 0.95, radius: 2.1, compression: 0, wave: -1 - t * 14 })
      }
    }
  }
  private drawGloves(dt: number, players: Snapshot['players'], anchor: (id: string) => Position | undefined) {
    for (const [id, path] of this.fistTrails) {
      for (const sample of path) sample.age += dt
      while (path.length && path[0].age > .105) path.shift()
      if (!path.length) this.fistTrails.delete(id)
    }
    for (const p of players) {
      const point = anchor(p.id)
      if (!point) continue
      let path = this.fistTrails.get(p.id)
      if (!path) this.fistTrails.set(p.id, path = [])
      if (path.length >= 16) path.shift()
      path.push({ point, age: 0 })
      this.flash(point, 1.65, true)
      for (let i=0; i<6; i++) {
        const a = i * Math.PI / 3
        this.lines.spark(point.x,point.y,point.z,.14*Math.cos(a),.16*Math.sin(a),.06,.046,0xff9d26,.95)
      }
    }
    for (const path of this.fistTrails.values()) {
      if (path.length < 2) continue
      for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i <= path.length; i++) {
          const { point, age } = path[Math.min(i, path.length - 1)]
          const alpha = 1 - age / .105
          const width = i && i < path.length ? alpha * (layer ? .073 : .19) : 0
          this.lines.point(point.x, point.y, point.z, width, layer ? 0xffdc62 : 0xff3d06, alpha, layer ? false : 'flame')
        }
      }
    }
  }
  update(
    t: number,
    dt: number,
    s: Snapshot,
    anchor: (id: string, blade: boolean, grip?: boolean) => Position | undefined,
    tick = s.tick,
    cores: readonly Core[] = s.cores,
    next: Snapshot = s,
    alpha = 0,
    knuckle?: (id: string) => Position | undefined,
  ) {
    const frame = Math.floor(t * 22)
    this.light.intensity = 0
    this.lines.begin()
    this.lines.origin({ x: 0, y: 0, z: 0 })
    this.heat.length = 0
    if (knuckle) this.drawGloves(dt, s.players, knuckle)
    this.drawVortices(s, tick)
    this.knots = this.knots.filter((k) => k.age < 1.12)
    for (const k of this.knots) {
      k.age += dt
      const palm = anchor(k.owner, false)
      if (!palm) continue
      const q = k.point,
        age = k.age,
        alpha = Math.min(1, Math.max(0, (1.12 - age) * 2.5))
      this.flash(palm, alpha * 1.35, 'black')
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4 + age * 3
        for (let j = 0; j <= 22; j++) {
          const u = j / 22,
            v = u * Math.min(1, age * 6)
          const bend = Math.sin(v * Math.PI) * (1.3 + 0.82 * Math.sin(i + age * 6)) * (1 - 0.63 * age)
          const r = a + v * 3.4 + 0.3 * Math.sin(v * 12 + age * 9)
          const width =
            j === 0 || j === 22 ? 0 : 0.036 + 0.061 * (1 - u) + 0.022 * Math.sin(v * 9 - age * 16 + i)
          this.lines.point(
            palm.x + (q.x - palm.x) * v + Math.cos(r) * bend,
            palm.y + (q.y + 1.3 - palm.y) * v + Math.sin(r) * bend,
            q.z * v + palm.z * (1 - v) + Math.cos(r + 1.2) * bend,
            width,
            i % 3 ? 0xee001c : 0x9a0010,
            alpha,
            'thread',
          )
        }
      }
    }
    let countBound = 0
    for (const e of s.enemies) {
      const k = e.bind
      if (!k || !e.hp) continue
      const detail = ++countBound <= 36
      const age = Math.max(0, (tick - k.start) / 30),
        fade = Math.max(0, Math.min(1, (k.until - tick) / 12))
      const size = e.kind === 'hammerBoss' ? 2.17 : e.kind === 'heavy' ? 1.32 : 1
      const y = e.y + e.height,
        phase = e.id * 2.4,
        taut = Math.min(1, age * 1.6)
      const originY = groundAt(k.x, k.z) + 1.2
      const pulse = 0.5 + 0.5 * Math.sin(phase + t * 4)
      for (let j = 0; j <= 12; j++) {
        const u = j / 12,
          bow = Math.sin(u * Math.PI)
        this.lines.point(
          e.x + (k.x - e.x) * u + bow * Math.sin(phase) * (0.22 + 1 - taut),
          y + size * 1.38 + (originY - y - size * 1.38) * u + bow * ((1 - taut) * 1.5 - 0.22 + pulse * 0.18),
          e.z + (k.z - e.z) * u + bow * Math.cos(phase) * (0.22 + 1 - taut),
          j === 0 || j === 12 ? 0 : 0.028 + 0.017 * pulse + 0.034 * (1 - taut),
          0xed001c,
          fade,
          'thread',
        )
      }
      if (!detail) continue
      // Two opposing coils cinch down on the chest and wrists.
      for (const side of [-1, 1]) {
        for (let j = 0; j <= 26; j++) {
          const u = j / 26,
            a = phase + side * u * 8.6 + Math.min(age, 1) * 4 + 0.08 * Math.sin(t * 5 + phase)
          const r = size * (0.55 + 0.24 * (1 - taut) + 0.063 * Math.cos(u * 6))
          this.lines.point(
            e.x + r * Math.sin(a),
            y + size * (0.57 + u * 1.04 + 0.11 * Math.cos(a)),
            e.z + r * Math.cos(a),
            j === 0 || j === 26 ? 0 : (0.031 + 0.011 * pulse + 0.021 * (1 - taut)) * size,
            side > 0 ? 0xfd001d : 0xc90013,
            fade,
            'thread',
          )
        }
      }
      for (let i = 0; i < 3; i++) {
        const f = (t * 0.83 + i * 0.33 + e.id * 0.49) % 1,
          a = phase + i * 2.1
        this.lines.point(
          e.x + 0.58 * size * Math.sin(a),
          y + size * (1.55 - f),
          e.z + 0.58 * size * Math.cos(a),
          0,
          0xff0011,
          0,
          'thread',
        )
        this.lines.point(
          e.x + 0.58 * size * Math.sin(a),
          y + size * (1.43 - f),
          e.z + 0.58 * size * Math.cos(a),
          0.048,
          0xe80011,
          (1 - f) * fade,
          'thread',
        )
        this.lines.point(
          e.x + 0.58 * size * Math.sin(a),
          y + size * (1.39 - f),
          e.z + 0.58 * size * Math.cos(a),
          0,
          0xff0011,
          0,
          'thread',
        )
      }
    }
    this.drawMagic(s, tick, t)
    this.drawBlasts(s, tick, t, dt)
    this.impacts = this.impacts.filter((p) => p.age < 0.38)
    for (const p of this.impacts) {
      const u = p.age / 0.38
      if (p.ice) {
        for (let i = 0; i < 24; i++) {
          const a = i * 2.4,
            dx = Math.sin(a),
            dz = Math.cos(a),
            r = (0.8 + noise(i)) * u
          this.lines.spark(
            p.x + dx * r,
            p.y + u * (noise(i + 2) * 2.5 - u * 1.8),
            p.z + dz * r,
            dx * 0.26,
            0.16 - u * 0.4,
            dz * 0.26,
            0.09,
            i % 2 ? 0xeaffff : 0x42caff,
            1 - u,
          )
        }
        this.flash(p, 1.9 * (1 - u))
        p.age += dt
        continue
      }
      for (let j = 0; j < 9; j++) {
        const a = j * 2.4,
          r = 0.35 + noise(j) * 0.25 + u
        this.blaze(p.x + Math.sin(a) * r, p.y - 0.32, p.z + Math.cos(a) * r, 1.12 - u * 0.43, t + j, 3, 1 - u)
      }
      this.flash(p, 1.4 * (1 - u), true)
      p.age += dt
    }
    for (const [id, hand] of this.hands) {
      const { age, power } = hand
      const p = anchor(id, power !== 'black')
      if (!p || age > 0.65) {
        this.hands.delete(id)
        continue
      }
      hand.age += dt
      if (power === 'black') {
        this.shadowFire(p.x, p.y - 0.15, p.z, 0.19 + age * 0.53, t, 6, 1)
        this.flash(p, 0.45 + age * 2, 'black')
        continue
      }
      const guard = anchor(id, true, true)
      if (guard) {
        const fire = power === 'fire'
        const charge = Math.min(1, age * 3)
        for (let j = 0; j <= 12; j++) {
          const u = j / 12,
            flare = Math.sin(Math.PI * u)
          const x = guard.x + (p.x - guard.x) * u,
            y = guard.y + (p.y - guard.y) * u,
            z = guard.z + (p.z - guard.z) * u
          this.lines.point(x, y, z, flare * (0.12 + charge * 0.19), fire ? 0xff6509 : 0x32caff, 0.97)
        }
        if (!fire) this.bolt(guard, p, frame, 0.18, 0.94, false)
        for (let i = 0; i < 10; i++) {
          const u = (i * 0.618 + t * 1.7) % 1,
            a = i * 2.4 + t * 8,
            r = (1 - u) * 0.55
          this.lines.spark(
            guard.x + (p.x - guard.x) * u + r * Math.cos(a),
            guard.y + (p.y - guard.y) * u + r * Math.sin(a),
            guard.z + (p.z - guard.z) * u,
            (p.x - guard.x) * 0.18,
            (p.y - guard.y) * 0.18,
            (p.z - guard.z) * 0.18,
            0.042,
            fire ? 0xffae22 : 0x77edff,
            0.94,
          )
        }
      }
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
      // Follow the blade through contact, then detach the fading afterimage.
      if (arc.age < 0.25) {
        const tip = anchor(arc.player, true)
        if (tip) arc.start = { x: tip.x, y: tip.y, z: tip.z }
      }
      this.corona(arc.start, frame, 1.3 * fade)
      this.flash(arc.chain[0] ?? arc.start, fade * 1.35)
      let a = arc.start
      for (const [i, b] of arc.chain.entries()) {
        const age = arc.age - 0.021 * i
        if (age < 0) break
        const seed = Math.floor(age * 24) + i * 99
        const pulse = 0.5 + 0.5 * Math.cos(age * 46)
        this.bolt(a, b, seed, (i === 0 ? 0.52 : 0.28) + pulse * 0.19, Math.min(1, fade * 2))
        // Perpendicular axes keep the discharge round even on vertical casts.
        const dx = b.x - a.x,
          dy = b.y - a.y,
          dz = b.z - a.z
        const d = Math.hypot(dx, dy, dz) || 1,
          yaw = Math.atan2(dx, dz)
        const rx = Math.cos(yaw),
          rz = -Math.sin(yaw)
        const ux = (dy * rz) / d,
          uy = Math.hypot(dx, dz) / d,
          uz = (-dy * rx) / d
        if (i === 0) {
          const r = 2.1 * (1 - fade ** 3) + 0.12
          this.heat.push({ ...b, radius: 1.15, compression: 0, wave: Math.max(0.01, 1 - fade) })
          for (let k = 0; k <= 40; k++) {
            const angle = (k * Math.PI) / 20,
              side = Math.cos(angle) * r,
              up = Math.sin(angle) * r
            this.lines.point(
              b.x + side * rx + up * ux,
              b.y + up * uy,
              b.z + side * rz + up * uz,
              k === 0 || k === 40 ? 0 : 0.19 * fade,
              0x52dfff,
              fade,
            )
          }
          for (let k = 0; k < 6; k++) {
            const angle = (k * Math.PI) / 3 + seed * 0.14,
              side = Math.cos(angle) * r,
              up = Math.sin(angle) * r
            this.bolt(
              b,
              { x: b.x + side * rx + up * ux, y: b.y + up * uy, z: b.z + side * rz + up * uz },
              seed + 43 * k,
              0.19,
              fade,
              false,
            )
          }
        }
        // Two counter-wound streamers snap around the main discharge.
        for (const sign of [-1, 1]) {
          for (let j = 0; j <= 16; j++) {
            const v = j / 16,
              theta = v * 9 + age * 32,
              rad = Math.sin(v * Math.PI) * sign * (0.16 + 0.25 * pulse)
            this.lines.point(
              a.x + dx * v + (rx * Math.cos(theta) + ux * Math.sin(theta)) * rad,
              a.y + dy * v + uy * Math.sin(theta) * rad,
              a.z + dz * v + (rz * Math.cos(theta) + uz * Math.sin(theta)) * rad,
              j === 0 || j === 16 ? 0 : 0.074,
              sign > 0 ? 0x43eaff : 0x2860ff,
              fade,
            )
          }
        }
        for (let j = 0; j < 9; j++) {
          const r = j * 2.4 + i,
            dx = Math.sin(r),
            dz = Math.cos(r)
          this.lines.spark(
            b.x + dx * age * 3,
            b.y + age * (2 + noise(j) * 5) - age * age * 6,
            b.z + dz * age * 3,
            dx * 0.33,
            0.18 - age,
            dz * 0.33,
            0.052,
            0x85ecff,
            fade,
          )
        }
        this.bolt(a, b, seed + 341, 0.114, fade * 0.9, false)
        this.corona(b, seed, 2 * fade)
        a = b
      }
    }
    const fields = cores.map(coreField)
    for (const c of fields) {
      if (c.eclipse) {
        const k = c.compression
        for (let i = 0; i < 15; i++) {
          const a = i * 2.4 + t * (1.63 + 0.21 * (i % 3)) + k * k * 4
          const d = c.radius * (1 + (1 - k) * (0.92 + 0.36 * Math.sin(i * 7 + t * 3)))
          this.spiral(c, a, d, c.radius * (1 - k) * 0.63 * Math.sin(a + i), i, t, false)
        }
      }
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
    this.ignitions = this.ignitions.filter((p) => p.age < 0.33)
    for (const p of this.ignitions) {
      const fade = 1 - p.age / 0.33
      this.flash(p, 3.8 * fade, 'black')
      this.shadowFire(p.x, p.y - 0.85, p.z, 1.9 - fade * 0.62, t, 13, fade)
      p.age += dt
    }
    let dark = 0
    for (const e of s.enemies) {
      if (!e.blackBurning) continue
      if (e.capturedBy) {
        const c = fields.find((field) => field.owner === e.capturedBy)
        if (!c) continue
        const n = next.enemies.find((v) => v.id === e.id) ?? e
        const x = e.x + (n.x - e.x) * alpha - c.x,
          z = e.z + (n.z - e.z) * alpha - c.z
        const y = e.y + e.height + 1.12 + (n.y + n.height - e.y - e.height) * alpha - c.y
        const a = Math.atan2(x, z),
          d = Math.hypot(x, z)
        this.spiral(c, a, d, y, e.id, t, true)
        if (dark++ < 12) this.spiral(c, a + 0.13, d + 0.25, y + 0.43, e.id + 3, t, true)
        continue
      }
      const scale = e.kind === 'hammerBoss' ? 2.17 : e.kind === 'heavy' ? 1.39 : 1.13
      this.shadowFire(
        e.x,
        e.y + e.height + 0.24,
        e.z,
        scale,
        t + e.id * 0.87,
        dark++ < 12 ? 10 : 3,
        Math.min(1, (e.blackBurning.until - s.tick) / 6),
      )
    }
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
