import {
  BLOCKS, BODY, COOLDOWN, COST, DURATION, EYE, FIRE_INTERVAL, HZ, MAG,
  MAX_TARGETS, RADIUS, RELOAD, clear, coreTarget, distance, move, walkable,
  type Enemy, type GameEvent, type Input, type Player, type Point, type Snapshot,
} from '../shared/game'

const WAVE_SIZE = 18
const MAX_ALIVE = 10
const STRIKE_RANGE = 1.55
const WINDUP = 12
const RECOVERY = 24
const SPEED = 2.25
const SPAWNS: Point[] = [
  { x: -15.5, z: -7.6 }, { x: 15.5, z: -7.6 },
  { x: -16, z: -9.5 }, { x: 16, z: -9.5 },
  { x: -12, z: 9 }, { x: 12, z: 9 },
]

function newPlayer(id: string, side: number): Player {
  return {
    id, x: side * 2, z: -7.6, yaw: side * Math.PI / 2, pitch: 0,
    hp: 100, energy: COST, ammo: MAG, reload: 0, cooldown: 0, ack: 0, ready: false,
  }
}

function valid(i: Input) {
  return i && Number.isSafeInteger(i.seq) && i.seq > 0 &&
    Number.isFinite(i.forward) && Math.abs(i.forward) <= 1 &&
    Number.isFinite(i.right) && Math.abs(i.right) <= 1 &&
    Number.isFinite(i.yaw) && Number.isFinite(i.pitch) && Math.abs(i.pitch) <= Math.PI / 2 &&
    typeof i.sprint === 'boolean' && typeof i.fire === 'boolean' &&
    typeof i.cast === 'boolean' && typeof i.reload === 'boolean'
}

// Visibility graph of the expanded kiosk and barriers. Precompute distances once.
// A small tolerance lets an actor walk away from a wall it is touching.
const visiblePath = (a: Point, b: Point) => clear(a, b, BODY - 0.0001)
const corners: Point[] = []
for (const b of BLOCKS) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = { x: b.x + sx * (b.hx + BODY + 0.04), z: b.z + sz * (b.hz + BODY + 0.04) }
    if (walkable(p)) corners.push(p)
  }
}
const costs = corners.map(a => corners.map(b => visiblePath(a, b) ? distance(a, b) : Infinity))
for (const k of costs.keys()) for (const row of costs) for (const j of costs.keys()) {
  row[j] = Math.min(row[j], row[k] + costs[k][j])
}

// The shortest route to any living player, measured from each corner.
function routes(players: Player[]) {
  const direct = corners.map(a => Math.min(...players.map(p => visiblePath(a, p) ? distance(a, p) : Infinity)))
  return costs.map(row => Math.min(...row.map((d, j) => d + direct[j])))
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
  for (let i = 0; i < enemies.length; i++) for (let j = 0; j < i; j++) {
    const a = enemies[i], b = enemies[j]
    const d = distance(a, b)
    const gap = a.pulled && b.pulled ? 0.55 : 0.9
    if (d >= gap) continue
    const force = Math.min(0.03, (gap - d) / 2)
    const dx = force * (d ? (a.x - b.x) / d : 1)
    const dz = force * (d ? (a.z - b.z) / d : 0)
    const left = { x: a.x + dx, z: a.z + dz }, right = { x: b.x - dx, z: b.z - dz }
    if (walkable(left)) Object.assign(a, left)
    if (walkable(right)) Object.assign(b, right)
  }
}

// Intersect the aim ray with upright enemy cylinders, keeping only the nearest visible hit.
function aim(p: Player, enemies: Enemy[]) {
  const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw)
  const slope = Math.tan(p.pitch)
  let hit: { enemy: Enemy; x: number; y: number; z: number } | undefined
  let closest = Infinity
  for (const e of enemies) {
    const dx = e.x - p.x, dz = e.z - p.z
    const forward = dx * sin + dz * cos
    const side = dx * cos - dz * sin
    const chord2 = 0.48 ** 2 - side ** 2
    if (chord2 < 0) continue
    const chord = Math.sqrt(chord2)
    const d = Math.max(0, forward - chord)
    if (d > forward + chord || d >= closest) continue
    const y = EYE - slope * d
    if (y < 0 || y > 2.05) continue
    const x = p.x + sin * d, z = p.z + cos * d
    if (!clear(p, { x, z }) || !clear(p, e)) continue
    closest = d
    hit = { enemy: e, x, y, z }
  }
  return hit
}

interface Controls {
  queue: Input[]
  nextShot: number
  nextEnergy: number
}

export class Simulation {
  readonly state: Snapshot = {
    tick: 0, round: 0, phase: 'lobby', disconnected: false,
    remaining: WAVE_SIZE, players: [], enemies: [], cores: [],
  }

  private controls = new Map<string, Controls>()
  private strikes = new Map<number, { target: string; tick: number }>()
  private spawned = 0
  private nextGroup = 0

  add(id: string) {
    const s = this.state
    if (s.players.length >= 2 || s.players.some(p => p.id === id)) return
    s.players.push(newPlayer(id, s.players.length ? 1 : -1))
  }

  remove(id: string) {
    const s = this.state
    if (!s.players.some(p => p.id === id)) return
    s.players = s.players.filter(p => p.id !== id).map(p => newPlayer(p.id, -1))
    s.phase = 'lobby'
    s.disconnected = true
    s.remaining = WAVE_SIZE
    s.enemies = []
    s.cores = []
    this.controls.clear()
    this.strikes.clear()
  }

  ready(id: string) {
    const s = this.state
    const player = s.players.find(p => p.id === id)
    if (!player || s.phase === 'playing') return
    player.ready = true
    if (s.players.length !== 2 || !s.players.every(p => p.ready)) return
    s.players = s.players.map((p, index) => newPlayer(p.id, index ? 1 : -1))
    for (const p of s.players) this.controls.set(p.id, { queue: [], nextShot: 0, nextEnergy: 0 })
    s.phase = 'playing'
    s.disconnected = false
    s.round++
    s.remaining = WAVE_SIZE
    s.enemies = []
    s.cores = []
    this.strikes.clear()
    this.spawned = 0
    this.spawn()
  }

  input(id: string, i: Input) {
    const s = this.state
    if (s.phase !== 'playing' || !valid(i) || i.round !== s.round) return
    const p = s.players.find(p => p.id === id)
    const queue = this.controls.get(id)?.queue
    if (!p || p.hp <= 0 || !queue || i.seq <= (queue.at(-1)?.seq ?? p.ack)) return
    // Do not simulate extra ticks for bursts of input, or replay long queues after a stall.
    if (queue.length === 6) queue.shift()
    queue.push(i)
  }

  private spawn() {
    const s = this.state
    for (const point of SPAWNS) {
      if (s.enemies.length >= MAX_ALIVE || this.spawned >= WAVE_SIZE) break
      if (s.players.some(p => p.hp > 0 && distance(p, point) < 4) ||
          s.enemies.some(e => distance(e, point) < 1)) continue
      s.enemies.push({
        ...point, id: ++this.spawned, yaw: Math.atan2(-point.x, -7.6 - point.z),
        hp: 90, attacking: false, pulled: false,
      })
    }
    this.nextGroup = s.tick + 12 * HZ
  }

  private updatePlayer(p: Player, events: GameEvent[]) {
    const s = this.state
    if (p.hp <= 0) return
    if (p.cooldown > 0) p.cooldown--
    if (p.reload > 0 && --p.reload === 0) p.ammo = MAG
    const controls = this.controls.get(p.id)!
    const i = controls.queue.shift()
    if (!i) return
    p.ack = i.seq
    p.yaw = i.yaw
    p.pitch = i.pitch
    move(p, i)

    if (i.cast && p.cooldown === 0 && p.energy >= COST) {
      s.cores.push({ ...coreTarget(p), owner: p.id, life: DURATION })
      p.cooldown = COOLDOWN
      p.energy -= COST
      events.push({ type: 'cast', player: p.id })
    }
    if (p.reload) return
    if (i.reload && p.ammo < MAG) {
      p.reload = RELOAD
      events.push({ type: 'reload', player: p.id })
      return
    }
    if (!i.fire || p.ammo === 0 || s.tick < controls.nextShot) return
    p.ammo--
    controls.nextShot = s.tick + FIRE_INTERVAL
    events.push({ type: 'shot', player: p.id })
    const hit = aim(p, s.enemies)
    if (!hit) return
    const { enemy, x, y, z } = hit
    enemy.hp -= 30
    if (s.tick >= controls.nextEnergy) {
      p.energy = Math.min(100, p.energy + 5)
      controls.nextEnergy = s.tick + HZ / 2
    }
    const kill = enemy.hp <= 0
    events.push({ type: 'hit', player: p.id, enemy: enemy.id, x, y, z, kill })
    if (kill) {
      s.remaining--
      s.enemies.splice(s.enemies.indexOf(enemy), 1)
      this.strikes.delete(enemy.id)
    }
  }

  private pull() {
    const s = this.state
    for (const e of s.enemies) e.pulled = false
    for (const core of s.cores) {
      const targets = s.enemies.filter(e => !e.pulled && distance(e, core) <= RADIUS && visiblePath(e, core))
        .sort((a, b) => distance(a, core) - distance(b, core)).slice(0, MAX_TARGETS)
      for (const e of targets) {
        e.pulled = true
        e.attacking = false
        this.strikes.delete(e.id)
        approach(e, core, Math.min(6, distance(e, core) * 2))
      }
    }
  }

  private pursue(e: Enemy, alive: Player[], via: number[], events: GameEvent[]) {
    const s = this.state
    const strike = this.strikes.get(e.id)
    if (e.attacking && strike) {
      if (s.tick < strike.tick) return
      const victim = alive.find(p => p.id === strike.target && p.hp > 0)
      if (victim && distance(victim, e) <= STRIKE_RANGE && clear(victim, e)) {
        victim.hp = Math.max(0, victim.hp - 20)
        events.push({ type: 'hurt', player: victim.id })
      }
      e.attacking = false
      strike.tick = s.tick + RECOVERY
    }
    const target = waypoint(e, alive, via)
    if (!target) return
    if ('id' in target && distance(e, target) < 1.25) {
      e.yaw = Math.atan2(target.x - e.x, target.z - e.z)
      if (!strike || s.tick >= strike.tick) {
        e.attacking = true
        this.strikes.set(e.id, { target: target.id, tick: s.tick + WINDUP })
      }
      return
    }
    approach(e, target, SPEED)
  }

  step(): GameEvent[] {
    const s = this.state
    const events: GameEvent[] = []
    s.tick++
    if (s.phase !== 'playing') return events
    s.cores = s.cores.filter(c => --c.life > 0)
    if (this.spawned < WAVE_SIZE && (s.tick >= this.nextGroup || !s.enemies.length)) this.spawn()
    for (const p of s.players) this.updatePlayer(p, events)
    this.pull()
    const alive = s.players.filter(p => p.hp > 0)
    const via = routes(alive)
    for (const e of s.enemies) if (!e.pulled) this.pursue(e, alive, via, events)
    separate(s.enemies)
    if (!s.remaining) s.phase = 'won'
    else if (!s.players.some(p => p.hp > 0)) s.phase = 'lost'
    return events
  }
}
