import {
  BLOCKS,
  BODY,
  DURATION,
  HZ,
  MATCH,
  MAX_TARGETS,
  POWERS,
  RADIUS,
  aimPoint,
  clear,
  coreTarget,
  distance,
  move,
  walkable,
  type DamageSource,
  type Enemy,
  type GameEvent,
  type Input,
  type Player,
  type Point,
  type Power,
  type Snapshot,
} from '../shared/game'

const powers = Object.keys(POWERS) as Power[]
const towards = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)
const at = (p: Point) => ({ x: p.x, z: p.z })
const gates = [
  [-16, -8],
  [-14, -5],
  [-15, -10],
  [-12, -7],
  [16, -8],
  [13, 9],
  [0, 9],
  [-14, 9],
  [15, -4],
]

function newPlayer(id: string, index: number): Player {
  return {
    id,
    x: 4,
    z: -7 + index * 1.8,
    yaw: -Math.PI / 2,
    pitch: 0.23,
    hp: 100,
    energy: 100,
    cooldowns: { push: 0, pull: 0, core: 0, cut: 0 },
    ack: 0,
    ready: false,
    dashLeft: 0,
    dashCooldown: 0,
    dashYaw: 0,
  }
}

function valid(i: Input) {
  return (
    i &&
    Number.isSafeInteger(i.seq) &&
    i.seq > 0 &&
    Number.isFinite(i.forward) &&
    Math.abs(i.forward) <= 1 &&
    Number.isFinite(i.right) &&
    Math.abs(i.right) <= 1 &&
    Number.isFinite(i.yaw) &&
    Number.isFinite(i.pitch) &&
    Math.abs(i.pitch) <= Math.PI / 2 &&
    typeof i.sprint === 'boolean' &&
    typeof i.dash === 'boolean' &&
    (i.power === null || powers.includes(i.power))
  )
}

// Visibility graph of the expanded kiosk and barriers. Precompute distances once.
// A small tolerance lets an actor walk away from a wall it is touching.
const visiblePath = (a: Point, b: Point) => clear(a, b, BODY - 0.0001)
const corners: Point[] = []
for (const b of BLOCKS) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = { x: b.x + sx * (b.hx + BODY + 0.04), z: b.z + sz * (b.hz + BODY + 0.04) }
      if (walkable(p)) corners.push(p)
    }
}
const costs = corners.map((a) => corners.map((b) => (visiblePath(a, b) ? distance(a, b) : Infinity)))
for (const k of costs.keys())
  for (const row of costs)
    for (const j of costs.keys()) {
      row[j] = Math.min(row[j], row[k] + costs[k][j])
    }

// The shortest route to any living player, measured from each corner.
function routes(players: Player[]) {
  const direct = corners.map((a) =>
    Math.min(...players.map((p) => (visiblePath(a, p) ? distance(a, p) : Infinity))),
  )
  return costs.map((row) => Math.min(...row.map((d, j) => d + direct[j])))
}

function waypoint(e: Enemy, players: Player[], via: number[]) {
  let nearest = Infinity
  let next: Point | Player | undefined
  for (const p of players) {
    const d = distance(e, p)
    if (p.hp > 0 && d < nearest && visiblePath(e, p)) {
      nearest = d
      next = p
    }
  }
  for (let j = 0; j < corners.length; j++) {
    const d = distance(e, corners[j])
    // At a corner, take the next visible edge instead of selecting the same node again.
    if (d > 0.001 && d + via[j] < nearest && visiblePath(e, corners[j])) {
      nearest = d + via[j]
      next = corners[j]
    }
  }
  return next
}

function approach(e: Enemy, target: Point, speed: number) {
  const d = distance(e, target)
  if (d === 0) return
  const factor = Math.min(1, speed / (HZ * d))
  e.yaw = Math.atan2(target.x - e.x, target.z - e.z)
  const next = { x: e.x + factor * (target.x - e.x), z: e.z + factor * (target.z - e.z) }
  if (walkable(next)) Object.assign(e, next)
}

// Small local repulsion keeps the group readable while allowing it to funnel through doors.
function separate(enemies: Enemy[]) {
  for (let i = 0; i < enemies.length; i++)
    for (let j = 0; j < i; j++) {
      const a = enemies[i],
        b = enemies[j]
      const d = distance(a, b)
      const gap = a.pulled && b.pulled ? 0.55 : 0.9
      if (d >= gap) continue
      const force = Math.min(0.03, (gap - d) / 2)
      const dx = force * (d ? (a.x - b.x) / d : 1)
      const dz = force * (d ? (a.z - b.z) / d : 0)
      const left = { x: a.x + dx, z: a.z + dz },
        right = { x: b.x - dx, z: b.z - dz }
      if (walkable(left)) Object.assign(a, left)
      if (walkable(right)) Object.assign(b, right)
    }
}

interface Controls {
  queue: Input[]
  invulnerable: number
  cast?: { power: Power; due: number; yaw: number; pitch: number }
  buffer?: { power: Power; until: number }
}

// Private transient physics and AI data never travel over the network.
interface Brain {
  vx: number
  vz: number
  vy: number
  recovery: number
  strike: number
  jump: boolean
  owner: string
}

export class Simulation {
  readonly state: Snapshot = {
    tick: 0,
    round: 0,
    phase: 'lobby',
    disconnected: false,
    solo: false,
    left: MATCH,
    kills: 0,
    players: [],
    enemies: [],
    cores: [],
  }
  private controls = new Map<string, Controls>()
  private brains = new Map<number, Brain>()
  private serial = 0
  private gate = 0
  private nextGroup = 0
  private events: GameEvent[] = []

  constructor(solo = false) {
    this.state.solo = solo
  }

  add(id: string) {
    const s = this.state
    if (s.players.length >= (s.solo ? 1 : 2) || s.players.some((p) => p.id === id)) return
    s.players.push(newPlayer(id, s.players.length))
  }

  private clearWave() {
    Object.assign(this.state, { enemies: [], cores: [], left: MATCH, kills: 0 })
    this.brains.clear()
    this.controls.clear()
    this.serial = this.gate = 0
  }

  remove(id: string) {
    const s = this.state
    if (!s.players.some((p) => p.id === id)) return
    s.players = s.players.filter((p) => p.id !== id).map((p, index) => newPlayer(p.id, index))
    s.phase = 'lobby'
    s.disconnected = true
    this.clearWave()
  }

  ready(id: string) {
    const s = this.state
    const player = s.players.find((p) => p.id === id)
    if (!player || s.phase === 'playing') return
    player.ready = true
    if (s.players.length !== (s.solo ? 1 : 2) || !s.players.every((p) => p.ready)) return
    this.clearWave()
    s.players = s.players.map((p, index) => newPlayer(p.id, index))
    for (const p of s.players) this.controls.set(p.id, { queue: [], invulnerable: 0 })
    s.phase = 'playing'
    s.disconnected = false
    s.round++
    // A fan of targets in front of the camera lets the very first pull connect.
    for (let n = 0; n < (s.solo ? 6 : 8); n++) {
      this.spawn(
        -3 - (n % 3) * 1.9 - Math.floor(n / 3),
        -9.5 + (n % 3) * 2.45 + Math.floor(n / 3) * 0.65,
        false,
      )
    }
    this.nextGroup = s.tick + 5 * HZ
  }

  input(id: string, i: Input) {
    const s = this.state
    if (s.phase !== 'playing' || !valid(i) || i.round !== s.round) return
    const p = s.players.find((p) => p.id === id)
    const queue = this.controls.get(id)?.queue
    if (!p || p.hp <= 0 || !queue || i.seq <= (queue.at(-1)?.seq ?? p.ack)) return
    if (queue.length === 6) queue.shift()
    queue.push(i)
  }

  private spawn(x: number, z: number, fast: boolean) {
    const e: Enemy = {
      x,
      z,
      id: ++this.serial,
      kind: fast ? 'runner' : 'driver',
      yaw: towards({ x, z }, this.state.players[0]),
      hp: fast ? 62 : 95,
      height: 0,
      stagger: 0,
      attacking: false,
      leaping: false,
      pulled: false,
    }
    this.state.enemies.push(e)
    this.brains.set(e.id, { vx: 0, vz: 0, vy: 0, recovery: 0, strike: 0, jump: false, owner: '' })
  }

  private reinforce() {
    const s = this.state
    if (s.tick < this.nextGroup && s.enemies.length) return
    const stage = Math.floor((MATCH - s.left) / (20 * HZ))
    const count = Math.min((s.solo ? 4 : 6) + stage, (s.solo ? 16 : 22) - s.enemies.length)
    let added = 0
    for (let i = 0; i < gates.length && added < count; i++) {
      const [x, z] = gates[this.gate++ % gates.length]
      if (
        s.players.some((p) => distance(p, { x, z }) < 6) ||
        s.enemies.some((e) => distance(e, { x, z }) < 1)
      )
        continue
      this.spawn(x, z, added === 0 || (stage > 0 && added % 3 === 0))
      added++
    }
    this.nextGroup = s.tick + (5 - stage) * HZ
  }

  private updatePlayer(p: Player) {
    if (p.hp <= 0) return
    const s = this.state
    const c = this.controls.get(p.id)!
    const i = c.queue.shift()
    for (const key of powers) if (p.cooldowns[key]) p.cooldowns[key]--
    if (s.tick % 3 === 0) p.energy = Math.min(100, p.energy + 1)
    if (i) {
      p.ack = i.seq
      p.yaw = i.yaw
      p.pitch = i.pitch
      if (i.power && (!c.buffer || i.power !== 'push')) c.buffer = { power: i.power, until: s.tick + 7 }
    }
    if (move(p, i)) {
      c.invulnerable = Math.max(c.invulnerable, s.tick + 7)
      this.events.push({ type: 'dash', player: p.id, yaw: p.dashYaw, ...at(p) })
    }

    if (c.cast && c.cast.due <= s.tick) {
      this.resolve(p, c.cast.power, c.cast.yaw, c.cast.pitch)
      c.cast = undefined
    }
    if (c.cast || !c.buffer) return
    if (s.tick > c.buffer.until) {
      c.buffer = undefined
      return
    }
    const key = c.buffer.power
    const spec = POWERS[key]
    if (p.cooldowns[key] || p.energy < spec.cost) return
    c.buffer = undefined
    p.cooldowns[key] = spec.cooldown
    p.energy -= spec.cost
    c.cast = { power: key, due: s.tick + spec.windup, yaw: p.yaw, pitch: p.pitch }
    this.events.push({ type: 'windup', player: p.id, power: key, yaw: p.yaw, range: spec.range, ...at(p) })
  }

  private damage(e: Enemy, owner: string, source: DamageSource, damage: number, yaw: number) {
    if (!e.hp) return
    e.hp = Math.max(0, e.hp - damage)
    if (!e.hp) this.state.kills++
    this.events.push({
      type: 'hit',
      player: owner,
      enemy: e.id,
      source,
      damage,
      yaw,
      kill: e.hp === 0,
      ...at(e),
    })
  }

  private launch(e: Enemy, owner: string, yaw: number, speed: number, lift: number, ticks: number) {
    const b = this.brains.get(e.id)!
    e.stagger = ticks
    e.attacking = e.leaping = e.pulled = false
    Object.assign(b, { owner, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, vy: lift, strike: 0 })
  }

  private resolve(p: Player, key: Power, yaw: number, pitch: number) {
    const s = this.state
    const range = POWERS[key].range
    const end = key === 'core' ? coreTarget({ ...p, yaw, pitch }) : aimPoint(p, yaw, range, 0)
    this.events.push({ type: 'cast', player: p.id, power: key, yaw, range: distance(p, end), ...at(p) })
    if (key === 'core') {
      s.cores.push({ ...end, owner: p.id, life: DURATION })
      return
    }
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    const focus = aimPoint(p, yaw, 2.7)
    let hits = 0
    for (const e of s.enemies) {
      if (!e.hp || !clear(p, e)) continue
      const d = distance(p, e)
      const forward = dx * (e.x - p.x) + dz * (e.z - p.z)
      const side = dz * (e.x - p.x) - dx * (e.z - p.z)
      if (key === 'cut') {
        if (forward < -0.65 || forward > distance(p, end) + 0.2 || Math.abs(side) > 1.85) continue
        this.launch(e, p.id, yaw, 5, 3, 14)
        this.damage(e, p.id, key, 100, yaw)
      } else {
        if (d > range || (forward < d * 0.48 && d > (key === 'push' ? 2.4 : 1.6))) continue
        if (key === 'pull') {
          if (!visiblePath(e, focus)) continue
          // The damped impulse converges near the same focal point regardless of starting distance.
          const angle = towards(e, focus)
          this.launch(e, p.id, angle, distance(e, focus) * 4.65, 2.3, 18)
          this.damage(e, p.id, key, 12, angle)
        } else {
          const angle = towards(p, e)
          this.launch(e, p.id, angle, 24, 6.1, 22)
          this.damage(e, p.id, key, 44, angle)
        }
      }
      hits++
    }
    if (hits) p.energy = Math.min(100, p.energy + Math.min(12, 3 * hits))
  }

  private gravity() {
    const s = this.state
    for (const e of s.enemies) e.pulled = false
    for (const core of s.cores) {
      const targets = s.enemies
        .filter((e) => e.hp && !e.pulled && distance(e, core) <= RADIUS && visiblePath(e, core))
        .sort((a, b) => distance(a, core) - distance(b, core))
        .slice(0, MAX_TARGETS)
      for (const e of targets) {
        if (!core.life) {
          const yaw = towards(core, e)
          this.launch(e, core.owner, yaw, 17, 5, 20)
          this.damage(e, core.owner, 'collapse', 76, yaw)
          continue
        }
        const b = this.brains.get(e.id)!
        if (e.stagger > 14 && Math.hypot(b.vx, b.vz) > 8) continue
        e.pulled = true
        e.attacking = e.leaping = false
        e.stagger = b.strike = b.vx = b.vz = b.vy = 0
        e.height += (0.43 + 0.19 * Math.sin(s.tick * 0.19 + e.id) - e.height) * 0.24
        const d = distance(e, core),
          a = towards(core, e) + 0.13
        const r = Math.max(0.56, d * 0.86)
        const dest = { x: core.x + Math.sin(a) * r, z: core.z + Math.cos(a) * r }
        approach(e, walkable(dest) && visiblePath(e, dest) ? dest : core, 10)
      }
      if (!core.life) this.events.push({ type: 'collapse', player: core.owner, ...at(core) })
    }
    s.cores = s.cores.filter((c) => c.life > 0)
  }

  private impulse(e: Enemy, b: Brain) {
    const to = { x: e.x + b.vx / HZ, z: e.z + b.vz / HZ }
    e.height = Math.max(0, e.height + b.vy / HZ)
    b.vy -= 22 / HZ
    if (walkable(to) && visiblePath(e, to)) {
      Object.assign(e, to)
      b.vx *= 0.86
      b.vz *= 0.86
    } else {
      if (Math.hypot(b.vx, b.vz) > 6) {
        this.damage(e, b.owner, 'wall', 55, Math.atan2(b.vx, b.vz))
        e.stagger = 19
      }
      b.vx = b.vz = 0
    }
    if (!--e.stagger) e.height = 0
  }

  private pursue(e: Enemy, b: Brain, alive: Player[], via: number[]) {
    const fast = e.kind === 'runner'
    if (b.strike) {
      // The lunge follows the telegraphed direction, so a sidestep really evades it.
      if (b.jump && b.strike <= 8) {
        e.leaping = true
        const to = { x: e.x + Math.sin(e.yaw) * 0.34, z: e.z + Math.cos(e.yaw) * 0.34 }
        if (walkable(to) && visiblePath(e, to)) Object.assign(e, to)
        e.height = 0.7 * Math.sin((Math.PI * b.strike) / 8)
      }
      if (--b.strike) return
      for (const p of alive) {
        const c = this.controls.get(p.id)!
        if (!p.hp || c.invulnerable > this.state.tick || distance(p, e) > 1.7 || !clear(p, e)) continue
        p.hp = Math.max(0, p.hp - (fast ? 14 : 11))
        c.invulnerable = this.state.tick + 16
        this.events.push({ type: 'hurt', player: p.id, ...at(p) })
      }
      e.attacking = e.leaping = false
      e.height = 0
      b.recovery = fast ? 32 : 24
      return
    }
    if (b.recovery) b.recovery--
    const target = waypoint(e, alive, via)
    if (!target) return
    const d = distance(e, target)
    if ('id' in target && d < (fast ? 4 : 1.26) && !b.recovery) {
      e.yaw = towards(e, target)
      b.jump = fast && d > 2.1
      b.strike = b.jump ? 17 : fast ? 10 : 14
      e.attacking = true
      this.events.push({ type: 'attack', enemy: e.id, ...at(e) })
    } else if (d > 1.05 || !('id' in target)) approach(e, target, fast ? 4.65 : 2.1)
  }

  step(): GameEvent[] {
    const s = this.state
    s.tick++
    this.events = []
    if (s.phase !== 'playing') return this.events
    for (const core of s.cores) core.life--
    this.reinforce()
    for (const p of s.players) this.updatePlayer(p)
    this.gravity()
    const alive = s.players.filter((p) => p.hp > 0)
    const via = routes(alive)
    for (const e of s.enemies) {
      if (!e.hp || e.pulled) continue
      const b = this.brains.get(e.id)!
      if (e.stagger) this.impulse(e, b)
      else this.pursue(e, b, alive, via)
    }
    s.enemies = s.enemies.filter((e) => {
      if (e.hp) return true
      this.brains.delete(e.id)
      return false
    })
    separate(s.enemies)
    s.left--
    if (!s.players.some((p) => p.hp)) s.phase = 'lost'
    else if (!s.left) s.phase = 'won'
    return this.events
  }
}
