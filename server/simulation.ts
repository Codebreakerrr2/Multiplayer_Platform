import { collectLoot, dropLoot } from './loot'
import { fireball, freezeDuration } from '../shared/magic'
import { castMagic, interrupt, tickMagic } from './mage'
import { igniteBlack, spreadBlack, chainTargets, shock, statusRules, ignite, tickBurns } from './elements'
import { applyProgress } from './progression'
import { cards, type CardId, has, equipped, powerRange, vortexReady } from '../shared/progression'
import { ValleyRoutes } from './valleyRoutes'
import { buyPower } from './progression'
import { beginRun, updateRun, buy, payKill } from './survival'
import { gateX, offers, arcZone } from '../shared/survival'
import { verdicts, builds, catchStride, type CrewRole } from '../shared/crew'
import { TERRACES, GATES as gates } from '../shared/level'
import {
  reviveTicks,
  canRevive,
  rageRules,
  fireFist,
  vortex,
  drills,
  fuse,
  blastRadius,
  MAX_PLAYERS,
  MIN_COOP,
  BLOCKS,
  SLASHES,
  AIR_STRIKE,
  SPIN_TICKS,
  COMBO_SIZE,
  type Strike,
  groundAt,
  atRest,
  type Position,
  BODY,
  DURATION,
  ASCENT,
  ALTITUDE,
  HZ,
  MATCH,
  LIFT_DELAY,
  POWERS,
  GROUND_REACH,
  inCorePath,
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

import { guns, type Gun } from '../shared/game'
import { ACID_RADIUS, ACID_LIFE, acidPoint } from '../shared/game'
import { EYE_HEIGHT } from '../shared/camera'
import { sightRay, trace, wallDistance, type Impact } from './shots'
const powers = Object.keys(POWERS) as Power[]
const towards = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)
const at = (p: Position) => ({ x: p.x, y: p.y, z: p.z })
function newPlayer(id: string, index: number): Player {
  return {
    id,
    grenades: 2,
    seat: index,
    ...atRest(8, -4 + index * 1.8),
    weapon: 'katana',
    ammo: {
      mg: { loaded: 80, reserve: 160 },
      rifle: { loaded: 30, reserve: 90 },
      pistol: { loaded: 12, reserve: 60 },
      shotgun: { loaded: 5, reserve: 15 },
    },
    delay: 0,
    reload: 0,
    combo: 0,
    yaw: -Math.PI / 2,
    pitch: 0.23,
    hp: 100,
    energy: 100,
    cooldowns: { blood: 0, black: 0, fire: 0, lightning: 0, push: 0, pull: 0, core: 0, cut: 0 },
    ack: 0,
    ready: false,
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
    (i.revive === undefined || typeof i.revive === 'boolean') &&
    typeof i.sprint === 'boolean' &&
    typeof i.dash === 'boolean' &&
    typeof i.jump === 'boolean' &&
    (i.shrineCard === undefined ||
      (typeof i.shrineCard === 'string' && Object.hasOwn(cards, i.shrineCard) && !i.buy)) &&
    (i.buy === undefined || (typeof i.buy === 'string' && Object.hasOwn(offers, i.buy))) &&
    (i.equip === undefined ||
      i.equip === 'katana' ||
      i.equip === 'pistol' ||
      i.equip === 'shotgun' ||
      i.equip === 'mg' ||
      i.equip === 'rifle') &&
    (i.held === undefined || typeof i.held === 'boolean') &&
    (i.reload === undefined || typeof i.reload === 'boolean') &&
    (i.summon === undefined || typeof i.summon === 'boolean') &&
    (i.activateRage === undefined || typeof i.activateRage === 'boolean') &&
    typeof i.melee === 'boolean' &&
    (i.power === null || powers.includes(i.power))
  )
}

// Visibility graph of the expanded city walls, ramps and collapsed sections. Precompute distances once.
// A small tolerance lets an actor walk away from a wall it is touching.
const visiblePath = (a: Point, b: Point) => clear(a, b, BODY - 0.0001)
// Crossing a vertical side would instantly lift a pursuer. Both ramps are
// part of the navigation graph and must be reachable from the wet quay.

function traverse(a: Point, b: Point) {
  for (const w of TERRACES) {
    if (a.z < w.near !== b.z < w.near && crossesLedge(a, b, w, w.near)) return false
    if (a.z > w.far !== b.z > w.far && crossesLedge(a, b, w, w.far)) return false
  }
  return visiblePath(a, b)
}

function crossesLedge(a: Point, b: Point, w: (typeof TERRACES)[number], z: number) {
  const x = a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)
  return x > w.left - w.ramp && x < w.right + w.ramp
}

const corners: Point[] = []
for (const w of TERRACES)
  for (const x of [w.left - w.ramp - 0.1, w.right + w.ramp + 0.1]) {
    for (const z of [w.near - 0.1, w.near + 0.1, w.far - 0.1, w.far + 0.1])
      if (walkable({ x, z })) corners.push({ x, z })
  }
for (const b of BLOCKS) {
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = { x: b.x + sx * (b.hx + BODY + 0.04), z: b.z + sz * (b.hz + BODY + 0.04) }
      if (walkable(p)) corners.push(p)
    }
}
const costs = corners.map((a) => corners.map((b) => (traverse(a, b) ? distance(a, b) : Infinity)))
for (const k of costs.keys())
  for (const row of costs)
    for (const j of costs.keys()) {
      row[j] = Math.min(row[j], row[k] + costs[k][j])
    }

// The shortest route to any living player, measured from each corner.
function routes(players: Player[], direct: Float64Array, via: Float64Array) {
  direct.fill(Infinity)
  via.fill(Infinity)
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]
    if (players[0]?.gateLocked && a.x > gateX) continue
    for (const p of players) if (traverse(a, p)) direct[i] = Math.min(direct[i], distance(a, p))
  }
  for (let i = 0; i < costs.length; i++) {
    if (players[0]?.gateLocked && corners[i].x > gateX) continue
    const row = costs[i]
    let best = Infinity
    for (let j = 0; j < row.length; j++) best = Math.min(best, row[j] + direct[j])
    via[i] = best
  }
}

function waypoint(e: Enemy, players: Player[], via: Float64Array, valley: ValleyRoutes) {
  let nearest = Infinity
  let next: Point | Player | undefined
  for (const p of players) {
    const d = distance(e, p)
    if (p.hp > 0 && d < nearest && traverse(e, p)) {
      nearest = d
      next = p
    }
  }
  if (next) return next
  if (e.passages !== undefined) return valley.next(e)
  for (let j = 0; j < corners.length; j++) {
    const d = distance(e, corners[j])
    // At a corner, take the next visible edge instead of selecting the same node again.
    if (d > 0.001 && d + via[j] < nearest && traverse(e, corners[j])) {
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
  if (walkable(next) && traverse(e, next)) Object.assign(e, next)
}

// Commit to the approach direction at windup. A sidestep must not steer
// the attacker, and a blocked step must never reach through terrain.
function strikeStep(e: Enemy, amount: number) {
  const next = { x: e.x + Math.sin(e.yaw) * amount, z: e.z + Math.cos(e.yaw) * amount }
  if (!walkable(next, e.kind === 'hammerBoss' ? 0.73 : BODY) || !traverse(e, next)) return
  Object.assign(e, next)
  e.travel = (e.travel ?? 0) + amount
  e.y = groundAt(e.x, e.z)
}

const meleeGrace = 3
const strideSpeed = (e: Enemy) => builds[e.kind].speed * (e.kind === 'hammerBoss' ? 1 : 1.45)

function closeGap(e: Enemy, b: Brain) {
  if (!b.advanceLeft) return
  const step = Math.min(b.advanceLeft, strideSpeed(e) / HZ)
  strikeStep(e, step)
  b.advanceLeft -= step
}

function inContact(e: Enemy, players: Player[], reach: number) {
  return players.some(
    (p) =>
      p.hp > 0 && distance(p, e) <= reach && Math.abs(p.y - groundAt(e.x, e.z)) <= 1.18 && traverse(e, p),
  )
}

// Small local repulsion keeps the group readable while allowing it to funnel through doors.
function separate(enemies: Enemy[]) {
  for (let i = 0; i < enemies.length; i++)
    for (let j = 0; j < i; j++) {
      const a = enemies[i],
        b = enemies[j]
      if (a.rise || b.rise) continue
      if (Math.abs(a.y + a.height - b.y - b.height) > 1.65) continue
      const d = distance(a, b)
      const gap = a.pulled && b.pulled ? 0.55 : 0.9
      if (d >= gap) continue
      const force = Math.min(0.03, (gap - d) / 2)
      const dx = force * (d ? (a.x - b.x) / d : 1)
      const dz = force * (d ? (a.z - b.z) / d : 0)
      const left = { x: a.x + dx, z: a.z + dz },
        right = { x: b.x - dx, z: b.z - dz }
      if (!a.bind && walkable(left) && traverse(a, left)) Object.assign(a, left)
      if (!b.bind && walkable(right) && traverse(b, right)) Object.assign(b, right)
    }
}

interface Controls {
  rescue?: number
  queue: Input[]
  taps: number[]
  swing?: { punch?: boolean; due: number; step: Strike; yaw: number; struck?: Set<number>; energy?: number }
  recover: number
  comboUntil: number
  invulnerable: number
  cast?: { target?: number; power: Power; due: number; yaw: number; pitch: number }
  buffer?: { power: Power; until: number }
}

// Private transient physics and AI data never travel over the network.
interface Brain {
  blackImpact?: boolean
  vx: number
  vz: number
  vy: number
  recovery: number
  strike: number
  advanceLeft?: number
  jump: boolean
  owner: string
  orbit?: number
  pattern?: number
  sprintReady?: number
  sprintStart?: number
  contacts?: Set<string>
  helpers?: Set<string>
  captor?: string
  touchHits?: Map<string, number>
  nudge?: { ticks: number; dx: number; dz: number }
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
  private direct = new Float64Array(corners.length)
  private valley = new ValleyRoutes()
  private via = new Float64Array(corners.length)
  private serial = 0
  private gate = 0
  private nextGroup = 0
  private victoryAt = 0
  private events: GameEvent[] = []

  constructor(
    solo = false,
    private readonly horde = false,
    private readonly duel = false,
    private readonly survival = false,
    practice = false,
  ) {
    this.state.solo = solo
    if (practice && solo && survival)
      this.state.practice = { waves: true, drill: 0, enhanced: true, reset: 0 }
  }

  add(id: string) {
    const s = this.state
    if (
      s.phase === 'playing' ||
      s.players.length >= (s.solo ? 1 : MAX_PLAYERS) ||
      s.players.some((p) => p.id === id)
    )
      return false
    if (s.phase !== 'lobby') this.returnToLobby()
    let seat = 0
    while (s.players.some((p) => p.seat === seat)) seat++
    s.players.push(newPlayer(id, seat))
    s.players.sort((a, b) => a.seat - b.seat)
    s.disconnected = false
    return true
  }

  private clearWave() {
    Object.assign(this.state, {
      enemies: [],
      cores: [],
      acid: [],
      spells: [],
      grenades: [],
      left: MATCH,
      kills: 0,
    })
    delete this.state.run
    this.brains.clear()
    this.controls.clear()
    this.victoryAt = this.serial = this.gate = 0
  }

  remove(id: string) {
    const s = this.state
    if (!s.players.some((p) => p.id === id)) return
    s.players = s.players.filter((p) => p.id !== id)
    this.controls.delete(id)
    // Keep the remaining team's positions, drafts and ongoing environmental effects.
    if (s.phase === 'playing' && s.players.length >= MIN_COOP) return
    this.returnToLobby()
    s.disconnected = true
  }

  private returnToLobby() {
    const s = this.state
    s.players = s.players.map((p) => newPlayer(p.id, p.seat))
    s.phase = 'lobby'
    this.clearWave()
  }

  ready(id: string) {
    const s = this.state
    const player = s.players.find((p) => p.id === id)
    if (!player || s.phase === 'playing') return
    player.ready = true
    if (s.players.length < (s.solo ? 1 : MIN_COOP) || !s.players.every((p) => p.ready)) return
    this.clearWave()
    s.players = s.players.map((p) => newPlayer(p.id, p.seat))
    for (const p of s.players)
      this.controls.set(p.id, { queue: [], taps: [], recover: 0, comboUntil: 0, invulnerable: 0 })
    s.phase = 'playing'
    s.disconnected = false
    s.round++
    if (this.survival) {
      if (s.practice) this.resetPractice(s.players[0])
      else beginRun(s, this.spawn.bind(this))
      return
    }
    // A fan of targets in front of the camera lets the very first pull connect.
    if (this.duel) this.spawn(-2, -4, 'hammerBoss')
    else if (this.horde) {
      // The mixed test formation uses ordinary AI, hit tests and server physics.
      const roles: CrewRole[] = [
        'driver',
        'heavy',
        'driver',
        'heavy',
        'driver',
        'runner',
        'driver',
        'driver',
        'driver',
        'runner',
      ]
      roles.forEach((role, i) =>
        this.spawn(i < 5 ? 1.65 : -1.65, -6.85 + (i % 5) * 1.48 + (i < 5 ? 0 : 0.57), role),
      )
    } else
      for (let n = 0; n < (s.solo ? 6 : 8); n++) {
        this.spawn(
          1 - (n % 3) * 1.6 - Math.floor(n / 3) * 1.25,
          -6.5 + (n % 3) * 2.15 + Math.floor(n / 3) * 0.65,
          n === 2 ? 'spitter' : 'driver',
        )
      }
    this.nextGroup = s.tick + 5 * HZ
  }

  input(id: string, i: Input) {
    const s = this.state
    if (s.phase !== 'playing' || !valid(i) || i.round !== s.round) return
    const p = s.players.find((p) => p.id === id)
    const queue = this.controls.get(id)?.queue
    if (!p || (!p.hp && !p.downed) || !queue || i.seq <= (queue.at(-1)?.seq ?? p.ack)) return
    if (queue.length === 6) queue.shift()
    if (i.power && !s.practice && !equipped(p, i.power)) i = { ...i, power: null }
    queue.push(i)
  }

  private practiceBuild(p: Player) {
    const pr = p.progress!
    pr.slots = ['pull', 'core', 'cut']
    pr.owned = (Object.keys(cards) as CardId[]).filter(
      (id) => this.state.practice!.enhanced || cards[id].kind === 'unlock',
    )
  }
  private resetPractice(p: Player, snow = false) {
    const s = this.state,
      lab = s.practice!
    delete p.rageTicks
    delete p.guardian
    delete p.frozenTicks
    delete p.thawTick
    delete p.rageKills
    delete p.vortex
    lab.reset++
    Object.assign(p, newPlayer(p.id, p.seat), { ack: p.ack, ready: true })
    this.controls.set(p.id, { queue: [], taps: [], recover: 0, comboUntil: 0, invulnerable: 0 })
    this.brains.clear()
    s.enemies = []
    s.cores = []
    s.spells = []
    s.acid = []
    s.grenades = []
    s.kills = 0
    delete p.pickup
    beginRun(s, this.spawn.bind(this), snow)
    this.practiceBuild(p)
    if (lab.waves) return
    Object.assign(p, atRest(73, -66), { yaw: Math.PI / 2, pitch: 0.1 })
    if (lab.drill === 4) {
      for (const [x, z] of [
        [2, -0.68],
        [2, 0.68],
        [-2.35, 0],
        [-1.85, 1.66],
        [-1.85, -1.66],
        [0, 2.38],
        [0, -2.38],
        [3.77, 0],
        [4.5, -1],
        [4.5, 1],
      ])
        this.spawn(73 + x, -66 + z, 'driver')
      this.spawn(78.1, -66, 'heavy')
    } else if (lab.drill === 3) this.spawn(84, -66, 'hammerBoss')
    else if (lab.drill === 5) this.spawn(85, -66, 'frostMage')
    else if (lab.drill === 2) this.spawn(86, -66, 'fireMage')
    else
      for (let j = 0; j < (lab.drill === 0 ? 12 : 24); j++) {
        const row = Math.floor(j / 3)
        this.spawn(
          79 + row * 1.6,
          -66 + ((j % 3) - 1) * 2,
          j % 5 === 0 ? 'heavy' : j % 4 === 0 ? 'runner' : 'driver',
        )
      }
  }
  private spawn(x: number, z: number, kind: CrewRole) {
    const e: Enemy = {
      passages: this.state.players[0]?.passages,
      x,
      z,
      y: groundAt(x, z),
      id: ++this.serial,
      kind,
      travel: 0,
      yaw: towards({ x, z }, this.state.players[0]),
      hp: builds[kind].hp,
      height: 0,
      stagger: 0,
      attacking: false,
      leaping: false,
      pulled: false,
    }
    if (kind === 'hammerBoss') {
      if ((this.state.run?.wave ?? 0) >= 6) {
        e.fang = true
        e.hp = e.maxHp = 1180 + 520 * Math.max(0, this.state.players.length - 1)
      } else e.hp = e.maxHp = this.state.solo ? builds.hammerBoss.hp : 1100
      this.events.push({ type: 'attack', enemy: e.id, cue: 'bell', ...at(e) })
    }
    this.state.enemies.push(e)
    this.brains.set(e.id, {
      vx: 0,
      vz: 0,
      vy: 0,
      sprintReady: kind === 'hammerBoss' ? this.state.tick + 24 : undefined,
      recovery: kind === 'spitter' ? 16 : kind === 'fireMage' || kind === 'frostMage' ? 30 : 0,
      strike: 0,
      jump: false,
      owner: '',
    })
    return e
  }

  private reinforce() {
    const s = this.state
    if (this.duel) return
    if (!this.horde && s.left === MATCH - 7 * HZ) {
      const p = s.players.find((p) => p.hp) ?? s.players[0]
      const spot = [{ x: -2, z: -4 }, ...gates.map(([x, z]) => ({ x, z }))].find(
        (q) => distance(p, q) > 6 && distance(p, q) < 16 && walkable(q) && traverse(q, p),
      )
      this.spawn(spot?.x ?? -2, spot?.z ?? -4, 'hammerBoss')
    }
    if (s.tick < this.nextGroup && s.enemies.length) return
    const stage = Math.floor((MATCH - s.left) / (20 * HZ))
    const count = Math.min((s.solo ? 4 : 6) + stage, (s.solo ? 16 : 22) - s.enemies.length)
    let added = 0
    for (let i = 0; i < gates.length && added < count; i++) {
      const [x, z] = gates[this.gate++ % gates.length]
      if (
        !s.players.some((p) => p.hp > 0 && distance(p, { x, z }) <= 23) ||
        s.players.some((p) => distance(p, { x, z }) < 6) ||
        s.enemies.some((e) => distance(e, { x, z }) < 1)
      )
        continue
      this.spawn(
        x,
        z,
        added === 1 && !this.horde && !s.enemies.some((e) => e.kind === 'spitter')
          ? 'spitter'
          : added === 0 || (stage > 0 && added % 3 === 0)
            ? 'runner'
            : 'driver',
      )
      added++
    }
    this.nextGroup = s.tick + (5 - stage) * HZ
  }

  private updatePlayer(p: Player) {
    if (!p.hp && !p.downed) return
    const s = this.state
    const c = this.controls.get(p.id)!
    let i = c.queue.shift()
    if (i) c.rescue = undefined
    if (p.downed) {
      if (i) {
        p.yaw = i.yaw
        p.pitch = i.pitch
        p.ack = i.seq
      }
      move(p, i)
      return
    }
    if (s.practice && i) {
      if (
        i.practice === 'next' ||
        i.practice === 'reset' ||
        i.practice === 'valley' ||
        i.practice === 'snow'
      ) {
        p.ack = i.seq
        if (i.practice === 'next') {
          s.practice.drill = s.practice.waves ? 0 : (s.practice.drill + 1) % drills.length
          s.practice.waves = false
        } else if (i.practice !== 'reset') s.practice.waves = true
        this.resetPractice(
          p,
          i.practice === 'snow' || (i.practice === 'reset' && s.practice.waves && s.run!.wave >= 6),
        )
        return
      }
      if (i.practice === 'upgrade') {
        s.practice.enhanced = !s.practice.enhanced
        this.practiceBuild(p)
      }
      i = { ...i, progress: undefined, buy: s.practice.waves ? i.buy : undefined }
    }
    if (p.frozenTicks) {
      if (i) {
        p.ack = i.seq
        p.yaw = i.yaw
        p.pitch = i.pitch
      }
      move(p)
      return
    }
    if (p.progress && (p.progress.draft || i?.progress)) {
      if (i?.progress) applyProgress(p.progress, i.progress, s.tick)
      // No attack, held input or follow-through can leak out of a card confirmation.
      c.taps.length = 0
      c.buffer = undefined
      if (i) {
        p.ack = i.seq
        i = undefined
      }
    }
    if (i?.revive && s.run && !s.solo && !p.dashLeft && !c.cast && !c.swing) {
      c.rescue = s.tick
      c.taps.length = 0
      c.buffer = undefined
      i = {
        ...i,
        power: null,
        melee: false,
        held: false,
        dash: false,
        jump: false,
        summon: false,
        activateRage: false,
        grenade: false,
        buy: undefined,
        equip: undefined,
        reload: false,
        sprint: false,
      }
    }
    if (i?.activateRage && s.run && !s.run.bus?.departure && !p.rageTicks && p.rageKills === rageRules.kills) {
      delete p.rageKills
      // move() consumes the current tick below. Leave eight full seconds on the clock.
      p.rageTicks = rageRules.duration + 1
      p.combo = c.comboUntil = 0
    }
    for (const key of powers)
      if (p.rageTicks) p.cooldowns[key] = 0
      else if (p.cooldowns[key]) p.cooldowns[key]--
    if (s.tick % (has(p, 'flow') ? 2 : 3) === 0) p.energy = Math.min(100, p.energy + 1)
    if (s.tick > c.comboUntil) p.combo = 0
    if (i) {
      if (
        !(p.vortex && !p.vortex.origin) &&
        i.grenade === true &&
        s.run &&
        p.grenades > 0 &&
        !c.cast &&
        !c.swing &&
        !s.grenades?.some((g) => g.owner === p.id)
      ) {
        const q = aimPoint(p, i.yaw, Math.max(2, Math.min(15, 9 - i.pitch * 14)), 0.18)
        const list = (s.grenades ??= [])
        list.push({
          owner: p.id,
          start: s.tick,
          from: { x: p.x, y: p.y + 1.55, z: p.z },
          to: { ...q, y: groundAt(q.x, q.z) + 0.16, passages: p.passages },
        })
        p.grenades--
      }
      if (i.summon && !s.run?.bus?.departure && (s.practice || has(p, 'guardian')) &&
          (p.guardian?.until ?? 0) <= s.tick &&
          (s.practice || p.rageTicks || (p.energy >= 40 && (p.guardian?.ready ?? 0) <= s.tick))) {
        if (!s.practice && !p.rageTicks) p.energy -= 40
        p.guardian = { until: s.tick + 12 * HZ, ready: s.tick + 35 * HZ }
      }
      if (i.shrineCard && !c.swing && !c.cast && !i.revive) buyPower(s, p, i.shrineCard)
      if (i.buy && !c.swing && !c.cast) buy(s, p, i.buy, this.spawn.bind(this))
      if (
        i.equip &&
        i.equip !== p.weapon &&
        (!p.wallet || i.equip === 'katana' || i.equip === p.wallet.gun)
      ) {
        p.weapon = i.equip
        p.reload = p.combo = c.taps.length = 0
      }
      if (i.melee && p.weapon === 'katana') {
        if (c.taps.length < 2) c.taps.push(s.tick + 26)
        // Held F may request another push each tick. Don't let it starve clicks.
        if (c.buffer?.power === 'push') c.buffer = undefined
      }
      p.ack = i.seq
      p.yaw = i.yaw
      p.pitch = i.pitch
      if (
        i.power &&
        (s.practice || equipped(p, i.power)) &&
        (i.power !== 'push' || (!c.buffer && !c.taps.length && !c.swing))
      )
        c.buffer = { power: i.power, until: s.tick + 7 }
    }
    if (p.delay) p.delay--
    if (p.rageTicks === 1) {
      c.taps.length = p.combo = 0
      c.comboUntil = 0
    }
    if (move(p, i)) {
      p.reload = 0
      // A dodge cancels pending contact and any buffered follow-through.
      c.taps.length = 0
      c.swing = undefined
      c.recover = c.comboUntil = 0
      p.combo = 0
      c.invulnerable = Math.max(c.invulnerable, s.tick + 7)
      this.events.push({ type: 'dash', player: p.id, yaw: p.dashYaw, ...at(p) })
    }

    if (c.swing && c.swing.due <= s.tick) {
      const swing = c.swing,
        phase = s.tick - swing.due
      if (swing.punch) this.punch(p, swing.step, swing.yaw)
      else this.slash(p, swing, phase)
      if (swing.step !== 4 || phase >= SPIN_TICKS) c.swing = undefined
    }
    if (c.cast && c.cast.due <= s.tick) {
      if (s.practice || equipped(p, c.cast.power))
        this.resolve(p, c.cast.power, c.cast.yaw, c.cast.pitch, c.cast.target)
      c.cast = undefined
    }
    if (p.vortex && !p.vortex.origin && !p.rageTicks) {
      c.buffer = undefined
      c.taps.length = 0
      return
    }
    if (c.cast || c.swing) return
    if (c.buffer && s.tick > c.buffer.until) c.buffer = undefined
    while (c.taps.length && c.taps[0] < s.tick) c.taps.shift()
    // Rage uses the same server recovery gate for taps and continuous boxing.
    if (p.rageTicks && p.weapon === 'katana' && (c.taps.length || i?.held) && !p.dashLeft && !c.buffer) {
      if (s.tick < c.recover || p.rageTicks <= fireFist.windup) return
      c.taps.shift()
      const step = p.combo === 1 ? 2 : 1
      p.combo = step
      c.recover = s.tick + fireFist.recovery
      c.comboUntil = c.recover + 12
      c.swing = { punch: true, step, due: s.tick + fireFist.windup, yaw: p.yaw }
      this.events.push({ type: 'swing', punch: true, player: p.id, step, yaw: p.yaw, range: fireFist.range, ...at(p) })
      return
    }
    // One active swing, two buffered presses. Movement is never locked.
    if (c.taps.length && s.tick >= c.recover && !p.dashLeft && !c.buffer) {
      c.taps.shift()
      const step: Strike = p.grounded
        ? (((p.combo % COMBO_SIZE) + 1) as Player['combo'] & Strike)
        : AIR_STRIKE
      const { windup, duration, range } = SLASHES[step]
      c.recover = s.tick + duration
      if (step !== AIR_STRIKE) {
        p.combo = step
        c.comboUntil = c.recover + 12
      }
      if (p.guardian && p.guardian.until > s.tick + windup) p.guardian.strike = s.tick + windup
      c.swing = { step, due: s.tick + windup, yaw: p.yaw }
      this.events.push({ type: 'swing', player: p.id, step, yaw: p.yaw, range: p.guardian?.strike === s.tick + windup ? range * 2 : range, ...at(p) })
      return
    }
    if (p.weapon !== 'katana' && !p.dashLeft && s.tick >= c.recover && !c.buffer) {
      this.firearm(p, p.weapon, i)
    }
    if (!c.buffer) return
    const key = c.buffer.power
    if (key === 'core' && s.cores.some((c) => c.owner === p.id)) {
      c.buffer = undefined
      return
    }
    if (!s.practice && !equipped(p, key)) {
      c.buffer = undefined
      return
    }
    const evolved = key === 'pull' && vortexReady(p, s.practice)
    const spec = evolved ? { ...POWERS.pull, ...vortex } : POWERS[key]
    if (evolved && p.vortex && !p.vortex.origin) {
      c.buffer = undefined
      return
    }
    if (!p.rageTicks && (p.cooldowns[key] || p.energy < spec.cost)) return
    c.buffer = undefined
    let target: number | undefined
    if (key === 'black') {
      const flat = Math.cos(p.pitch)
      const ray = sightRay(
        { ...p, y: p.y + EYE_HEIGHT },
        { x: Math.sin(p.yaw) * flat, y: -Math.sin(p.pitch), z: Math.cos(p.yaw) * flat },
        s.enemies,
        spec.range,
      )
      if (!ray || ray.target.blackBurning || !this.canIgnite(p, ray.target)) return
      target = ray.target.id
    }
    c.comboUntil = c.recover = p.combo = 0
    p.reload = 0
    if (!p.rageTicks) {
      p.cooldowns[key] = has(p, 'haste') ? Math.round(spec.cooldown * 0.8) : spec.cooldown
      p.energy -= spec.cost
    }
    if (evolved) {
      p.vortex = { start: s.tick, burst: s.tick + vortex.draw + vortex.hold }
      this.events.push({
        type: 'cast',
        power: 'pull',
        vortex: 'draw',
        player: p.id,
        yaw: p.yaw,
        range: vortex.radius,
        ...at(p),
      })
      return
    }
    if (!p.rageTicks) c.cast = { target, power: key, due: s.tick + spec.windup, yaw: p.yaw, pitch: p.pitch }
    this.events.push({
      type: 'windup',
      player: p.id,
      power: key,
      yaw: p.yaw,
      range: powerRange(p, key, spec.range),
      ...at(p),
    })
    if (p.rageTicks) this.resolve(p, key, p.yaw, p.pitch, target)
  }

  private punch(p: Player, step: Strike, yaw: number) {
    const range = distance(p, aimPoint(p, yaw, fireFist.range, 0))
    this.events.push({ type: 'slash', punch: true, player: p.id, step, yaw, range, ...at(p) })
    this.breakIce(p, yaw, range, 'push')
    const dx = Math.sin(yaw), dz = Math.cos(yaw)
    for (const e of this.state.enemies) {
      if (!e.hp || e.rise?.hidden || Math.abs(e.y + e.height - p.y) > 2.2) continue
      const x = e.x - p.x, z = e.z - p.z
      const ahead = x * dx + z * dz
      if (ahead < 0 || ahead > range || Math.abs(x * dz - z * dx) > .95 + ahead * .34 || !clear(p,e)) continue
      const angle = towards(p, e)
      if (!e.capturedBy && !e.pulled) this.launch(e,p.id,angle,17*builds[e.kind].push,4.8*builds[e.kind].lift,18)
      this.damage(e,p.id,'punch',e.kind === 'hammerBoss' ? fireFist.bossDamage : fireFist.damage,angle)
    }
  }

  // One authoritative overlap pass at the contact tick, using the current
  // position and committed facing. No enemy ID can be dealt damage twice.
  private slash(
    p: Player,
    swing: { step: Strike; yaw: number; struck?: Set<number>; energy?: number },
    phase: number,
  ) {
    const { step, yaw } = swing
    const spin = step === 4,
      air = step === AIR_STRIKE
    const heading = spin ? yaw + (phase * 2 * Math.PI) / SPIN_TICKS : yaw
    const base = SLASHES[step]
    const empowered = p.guardian && p.guardian.until > this.state.tick
    const spec = empowered ? { ...base, range: base.range * 2, damage: base.damage * 2 } : base
    this.breakIce(p, heading, spec.range, 'blade')
    if (!phase)
      this.events.push({
        type: 'slash',
        player: p.id,
        step,
        yaw,
        range: spin ? spec.range : distance(p, aimPoint(p, yaw, spec.range, 0)),
        ...at(p),
      })
    const dx = Math.sin(heading),
      dz = Math.cos(heading)
    let hits = 0
    for (const e of this.state.enemies) {
      const drop = p.y - e.y - e.height
      if (
        e.rise?.hidden ||
        !e.hp ||
        swing.struck?.has(e.id) ||
        drop < -1.45 ||
        drop > (air ? 2.12 : 1.45) ||
        !clear(p, e)
      )
        continue
      const d = distance(p, e)
      const ahead = (e.x - p.x) * dx + (e.z - p.z) * dz
      const cone = spin
        ? 0.88
        : step === 5
          ? 0.56
          : step === 6
            ? 0.39
            : air
              ? 0.28
              : step === 3
                ? -0.12
                : 0.12
      if (
        d > spec.range ||
        ahead < d * cone - (spin ? 0 : 0.4) ||
        (air && Math.hypot(d, Math.max(0, drop - 0.75)) > spec.range)
      )
        continue
      if (spin) (swing.struck ??= new Set()).add(e.id)
      const light = e.kind === 'runner' || e.kind === 'driver'
      const angle = spin ? towards(p, e) + 0.7 : yaw + [0, -1.35, 1.29, -0.83, 0, 0.12, -0.14, 1.02][step]
      const force = [0, 0.95, 1.85, 3.4, 2.25, 1.6, 14, 5][step]
      this.launch(
        e,
        p.id,
        angle,
        force,
        step === 5 && light ? 7.4 : step === 6 ? 3.9 : 0,
        step === 5 && light ? 23 : step === 6 ? 20 : step === 1 ? 7 : 12,
      )
      this.damage(e, p.id, 'katana', spec.damage, angle, step)
      hits++
    }
    const reward = Math.min(10 - (swing.energy ?? 0), hits * 3)
    swing.energy = (swing.energy ?? 0) + reward
    p.energy = Math.min(100, p.energy + reward * (has(p, 'blade') ? 2 : 1))
  }

  private firearm(p: Player, gun: Gun, i?: Input) {
    const spec = guns[gun],
      ammo = p.ammo[gun]
    const reload = () => {
      p.reload = spec.reload
      this.events.push({ type: 'reload', player: p.id, gun, ...at(p) })
    }
    if (p.reload && !--p.reload) {
      const n = Math.min(ammo.reserve, gun === 'shotgun' ? 1 : spec.capacity - ammo.loaded)
      ammo.loaded += n
      ammo.reserve -= n
      if (gun === 'shotgun' && ammo.reserve && ammo.loaded < spec.capacity && !i?.melee) reload()
    }
    if (p.delay && !i?.reload) return
    // Continuous fire requires a fresh input for every tick. A dropped
    // connection or an empty input queue can never keep shooting.
    const trigger = i?.melee || ((gun === 'rifle' || gun === 'mg') && i?.held && !i.reload)
    if (!p.delay && trigger && ammo.loaded && (!p.reload || gun === 'shotgun')) {
      p.reload = 0
      p.delay = spec.delay
      ammo.loaded--
      this.events.push({ type: 'shot', player: p.id, gun, ...at(p) })
      for (const [e, hit] of trace(p, gun, this.state.enemies)) {
        const heavy = gun === 'shotgun' && hit.damage >= 35
        this.launch(e, p.id, p.yaw, heavy ? 10 : 1.55, heavy ? 1.8 : 0, heavy ? 15 : 6)
        if (p.wallet?.runes?.[gun]) hit.damage = Math.round(hit.damage * 1.6)
        this.damage(e, p.id, gun, hit.damage, p.yaw, undefined, hit)
      }
    } else if (
      !p.reload &&
      ammo.reserve &&
      ammo.loaded < spec.capacity &&
      (i?.reload || (trigger && !ammo.loaded))
    )
      reload()
  }

  private damage(
    e: Enemy,
    owner: string,
    source: DamageSource,
    damage: number,
    yaw: number,
    step?: Strike | 'cut',
    hit?: Impact,
    passive = false,
  ) {
    if (!e.hp || e.rise?.hidden) return
    const attacker = this.state.players.find((p) => p.id === owner)
    if (attacker?.rageTicks && (source === 'katana' || source in guns))
      damage = Math.round(damage * rageRules.damage)
    if (e.kind === 'fireMage' || e.kind === 'frostMage') {
      if (source === 'fire' && e.kind === 'fireMage') damage = Math.max(1, Math.round(damage * 0.42))
      if (source === 'lightning' || source === 'pull' || source === 'push' || source === 'cut')
        interrupt(e, this.brains.get(e.id)!)
    }
    if (e.kind === 'hammerBoss') {
      const b = this.brains.get(e.id)!
      if (
        source === 'push' &&
        e.attacking &&
        !e.charge &&
        this.state.tick - e.attackStart! < e.attackTicks! * 0.65
      ) {
        this.endVerdict(e, b, true)
        this.events.push({ type: 'attack', enemy: e.id, cue: 'break', ...at(e) })
      }
      if (!e.charge && (source === 'push' || source === 'pull')) {
        const step = source === 'push' ? 0.078 : 0.048
        b.nudge = { ticks: 6, dx: Math.sin(yaw) * step, dz: Math.cos(yaw) * step }
      }
      if (source === 'cut') damage = Math.round(damage * 1.25)
      if ((e.exposedUntil ?? 0) > this.state.tick) damage = Math.round(damage * 1.35)
    }
    if (e.shocked?.amplified && this.state.tick < e.shocked.until)
      damage = Math.round(damage * statusRules.shocked.bonus)
    // Passive damage must leave the captive in orbit for the terminal blast.
    // Keep deliberate attacks (notably a mid-air rift) lethal.
    if (e.capturedBy && passive) {
      damage = Math.min(damage, e.hp - 1)
      if (damage <= 0) return
    }
    e.hp = Math.max(0, e.hp - damage)
    if (this.state.run && (!this.state.practice || this.state.practice.waves)) {
      const brain = this.brains.get(e.id)!
      const helpers = (brain.helpers ??= new Set<string>())
      helpers.add(owner)
      if (!e.hp) {
        payKill(this.state, e, owner, helpers, hit?.zone === 'head', brain.captor)
        if (!this.state.practice) dropLoot(this.state, e)
      }
    }
    if (!e.hp) {
      this.state.kills++
      if (this.state.run && attacker?.hp) {
        // Bank one full charge until its owner explicitly activates it.
        attacker.rageKills = Math.min(rageRules.kills, (attacker.rageKills ?? 0) + 1)
      }
    }
    this.events.push({
      type: 'hit',
      ...hit,
      ...(step && {
        blade: {
          step,
          reaction:
            !e.hp && e.kind !== 'hammerBoss'
              ? ('diagonal' as const)
              : step === 1
                ? ('light' as const)
                : ('heavy' as const),
        },
      }),
      player: owner,
      enemy: e.id,
      source,
      damage,
      yaw,
      kill: e.hp === 0,
      ...at(e),
      // A fatal hit can outlive the last snapshot of an airborne enemy.
      y: e.y + e.height,
    })
  }

  private launch(e: Enemy, owner: string, yaw: number, speed: number, lift: number, ticks: number) {
    if (e.rise || e.suction || e.bind) return
    const b = this.brains.get(e.id)!
    if (e.kind === 'hammerBoss') return
    interrupt(e, b)
    e.aim = undefined
    e.falling = false
    e.capturedBy = undefined
    b.blackImpact = false
    e.stagger = ticks
    e.attackStart = e.attackTicks = undefined
    e.attacking = e.leaping = e.pulled = false
    Object.assign(b, { owner, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, vy: lift, strike: 0 })
  }

  private directedCast(p: Player, yaw: number, pitch: number, key: 'cut' | 'fire' | 'lightning') {
    const origin = { x: p.x, y: p.y + EYE_HEIGHT, z: p.z, passages: p.passages }
    const flat = Math.cos(pitch)
    const dir = { x: Math.sin(yaw) * flat, y: -Math.sin(pitch), z: Math.cos(yaw) * flat }
    // A diagonal through the apex needs more travel than the ground lane.
    const range = wallDistance(
      origin,
      dir,
      key === 'lightning' && pitch >= -0.035 ? POWERS.lightning.range : 22,
    )
    const elementEnd = {
      x: origin.x + dir.x * range,
      y: origin.y + dir.y * range,
      z: origin.z + dir.z * range,
    }
    if (key === 'lightning') {
      const targets = chainTargets(this.state, p, yaw, pitch)
      this.events.push({
        type: 'cast',
        power: key,
        player: p.id,
        yaw,
        range,
        ...at(p),
        elementEnd,
        chain: targets.map(({ point }) => point),
      })
      for (const [i, { enemy }] of targets.entries()) {
        this.damage(enemy, p.id, key, 88 - 5 * i, towards(p, enemy))
        if (enemy.hp) shock(enemy, this.state.tick, has(p, 'overload'))
      }
      return
    }
    const project = (q: Position) => {
      const x = q.x - origin.x,
        y = q.y - origin.y,
        z = q.z - origin.z
      const along = x * dir.x + y * dir.y + z * dir.z
      return { along, offset: Math.hypot(x - along * dir.x, y - along * dir.y, z - along * dir.z) }
    }
    // Widen the seam locally when it actually intersects a gravity core.
    // Looking past a core never selects its victims automatically.
    let coreDistance: number | undefined
    for (const core of this.state.cores) {
      const { along, offset } = project(core)
      if (along > 0 && along < range && offset <= 1.85 && along < (coreDistance ?? Infinity))
        coreDistance = along
    }
    this.events.push({
      type: 'cast',
      power: key,
      player: p.id,
      yaw,
      range,
      ...at(p),
      ...(key === 'cut' ? { airCut: { pitch, coreDistance } } : { elementEnd }),
    })
    for (const e of this.state.enemies) {
      if (e.rise?.hidden || !e.hp) continue
      const q = { x: e.x, y: e.y + e.height + 1.05, z: e.z }
      const { along, offset } = project(q)
      if (along < 0 || along > range) continue
      const widened = coreDistance !== undefined && Math.abs(along - coreDistance) < 4
      const width = key === 'fire' ? Math.min(4.2, 1.05 + 0.19 * along) : 1.85
      if (offset > (widened ? Math.max(3.9, width) : width)) continue
      const length = Math.hypot(q.x - origin.x, q.y - origin.y, q.z - origin.z)
      if (length < 0.001) continue
      const toward = {
        x: (q.x - origin.x) / length,
        y: (q.y - origin.y) / length,
        z: (q.z - origin.z) / length,
      }
      if (wallDistance(origin, toward, length) < length) continue
      if (key === 'fire') {
        this.damage(e, p.id, key, 54, towards(p, e))
        if (e.hp) ignite(e, p, this.state.tick)
        continue
      }
      this.launch(e, p.id, yaw, 5, 3, 14)
      this.damage(e, p.id, 'cut', has(p, 'rift') ? 135 : 100, yaw + 1.19, 'cut')
    }
  }

  private canIgnite(p: Player, e: Enemy) {
    const o = { x: p.x, y: p.y + EYE_HEIGHT, z: p.z, passages: p.passages }
    const x = e.x - o.x,
      y = e.y + e.height + builds[e.kind].scale[1] - o.y,
      z = e.z - o.z
    const d = Math.hypot(x, y, z)
    return (
      e.hp > 0 &&
      d <= POWERS.black.range &&
      clear(p, e) &&
      (!d || wallDistance(o, { x: x / d, y: y / d, z: z / d }, d) >= d)
    )
  }
  private breakIce(p: Player, yaw: number, range: number, action: 'blade' | 'cut' | 'push', pitch = 0) {
    const s = this.state
    if (!s.spells?.length) return
    s.spells = s.spells.filter((a) => {
      if (!a.frost || s.tick < a.release || s.tick > a.end) return true
      const q = fireball(a, s.tick),
        d = distance(p, q)
      const forward = (q.x - p.x) * Math.sin(yaw) + (q.z - p.z) * Math.cos(yaw)
      const side = (q.x - p.x) * Math.cos(yaw) - (q.z - p.z) * Math.sin(yaw)
      if (d > range || forward < 0 || !clear(p, q)) return true
      if (
        action === 'cut'
          ? Math.abs(side) > 1.65 || Math.abs(q.y - p.y - 1.3 + Math.tan(Math.min(pitch, 0)) * forward) > 1.5
          : forward < d * (action === 'push' ? 0.48 : 0.23) || Math.abs(q.y - p.y - 1.2) > 1.55
      )
        return true
      this.events.push({ type: 'attack', enemy: a.enemy, cue: 'iceBreak', ...at(q) })
      return false
    })
  }
  private resolve(p: Player, key: Power, yaw: number, pitch: number, target?: number) {
    if (key === 'push' || key === 'cut')
      this.breakIce(p, yaw, powerRange(p, key, POWERS[key].range), key, pitch)
    if (key === 'blood') {
      const s = this.state
      const point = aimPoint(p, yaw, Math.max(2, Math.min(POWERS.blood.range, 10 - 12 * pitch)))
      const knot = { ...point, y: groundAt(point.x, point.z) }
      this.events.push({
        type: 'cast',
        power: key,
        player: p.id,
        yaw,
        range: distance(p, knot),
        ...at(p),
        knot,
      })
      const targets = s.enemies
        .filter(
          (e) =>
            e.hp &&
            !e.bind &&
            !e.rise &&
            !e.pulled &&
            !e.capturedBy &&
            !e.suction &&
            !e.falling &&
            e.height < 0.5 &&
            distance(e, knot) <= (has(p, 'veins') ? 11 : 8) &&
            Math.abs(e.y - knot.y) < 2.5 &&
            clear(e, knot, 0.1) &&
            clear(p, e),
        )
        .sort((a, b) => distance(a, knot) - distance(b, knot) || a.id - b.id)
        .slice(0, has(p, 'veins') ? 24 : 18)
      for (const [rank, e] of targets.entries()) {
        const b = this.brains.get(e.id)!
        interrupt(e, b)
        e.attackStart = e.attackTicks = e.charge = e.aim = undefined
        e.attacking = e.leaping = false
        e.stagger = e.height = 0
        b.strike = b.vx = b.vy = b.vz = 0
        b.advanceLeft = b.nudge = b.sprintStart = undefined
        b.jump = b.blackImpact = false
        b.contacts?.clear()
        b.recovery = 10
        if (s.run && !s.practice) (b.helpers ??= new Set<string>()).add(p.id)
        const seconds = e.kind === 'hammerBoss' ? 4 : e.kind === 'heavy' ? 20 : 120
        e.bind = { ...point, owner: p.id, start: s.tick, until: s.tick + seconds * HZ, rank }
      }
      return
    }
    if (key === 'lightning' || ((key === 'cut' || key === 'fire') && pitch < -0.035))
      return this.directedCast(p, yaw, pitch, key)
    const s = this.state
    const range = powerRange(p, key, POWERS[key].range)
    if (key === 'black') {
      const e = s.enemies.find((e) => e.id === target)
      if (e && this.canIgnite(p, e) && igniteBlack(e, p.id, s.tick))
        this.events.push({
          type: 'cast',
          power: key,
          target,
          player: p.id,
          yaw,
          range,
          ...at(e),
          y: e.y + e.height + builds[e.kind].scale[1],
        })
      return
    }
    const end = key === 'core' ? coreTarget({ ...p, yaw, pitch }) : aimPoint(p, yaw, range, 0)
    const inferno = key === 'push' && has(p, 'fire') && has(p, 'inferno')
    this.events.push({
      type: 'cast',
      player: p.id,
      power: key,
      yaw,
      range: distance(p, end),
      ...at(p),
      ...(inferno && { inferno }),
    })
    if (key === 'core') {
      const origin = { ...aimPoint(p, yaw, 0.5), y: p.y + 2.06 }
      const duration = DURATION + (has(p, 'orbit') ? HZ : 0)
      s.cores.push({
        ...(has(p, 'eclipse') && has(p, 'black') && { eclipse: true }),
        ...(has(p, 'tempest') && has(p, 'lightning') && { electric: true }),
        ...origin,
        origin,
        target: { x: end.x, z: end.z },
        vx: 0,
        vy: 0,
        vz: 0,
        owner: p.id,
        life: duration,
        duration,
      })
      return
    }
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    const focus = aimPoint(p, yaw, 2.45)
    let hits = 0
    for (const e of s.enemies) {
      if (e.rise?.hidden || !e.hp || e.height + e.y > p.y + 2.5 || !clear(p, e)) continue
      const d = distance(p, e)
      const forward = dx * (e.x - p.x) + dz * (e.z - p.z)
      const side = dz * (e.x - p.x) - dx * (e.z - p.z)
      if (key === 'fire') {
        if (d > range || forward < d * 0.8 || Math.abs(e.y + e.height - p.y) > 2.5) continue
        this.damage(e, p.id, 'fire', 54, towards(p, e))
        if (e.hp) ignite(e, p, s.tick)
      } else if (key === 'cut') {
        if (forward < -0.65 || forward > distance(p, end) + 0.2 || Math.abs(side) > 1.85) continue
        this.launch(e, p.id, yaw, 5, 3, 14)
        this.damage(e, p.id, key, has(p, 'rift') ? 135 : 100, yaw + 1.19, 'cut')
      } else {
        if (d > range || (forward < d * 0.48 && d > (key === 'push' ? 2.4 : 1.6))) continue
        if (key === 'pull') {
          if (!visiblePath(e, focus)) continue
          // Scale the impulse by distance so light enemies converge while heavies brace.
          const angle = towards(e, focus)
          const build = builds[e.kind]
          this.launch(e, p.id, angle, distance(e, focus) * 4.65 * build.pull, 2.3 * build.lift, 18)
          this.damage(e, p.id, key, 12, angle)
        } else {
          const angle = towards(p, e)
          const build = builds[e.kind]
          this.launch(
            e,
            p.id,
            angle,
            (has(p, 'force') ? 36 : 24) * (inferno ? 1.32 : 1) * build.push,
            6.1 * build.lift,
            e.kind === 'runner' ? 25 : 22,
          )
          if (e.blackBurning && has(p, 'cinder') && has(p, 'black')) this.brains.get(e.id)!.blackImpact = true
          this.damage(e, p.id, key, 44, angle)
          if (inferno && e.hp) ignite(e, p, s.tick)
        }
      }
      hits++
    }
    if (hits) p.energy = Math.min(100, p.energy + Math.min(12, 3 * hits))
  }

  private vortices() {
    const s = this.state
    // An enemy belongs to one draw at a time. Release it if its caster dies or disconnects.
    for (const e of s.enemies) {
      if (
        e.suction &&
        !s.players.some((p) => p.hp && p.id === e.suction!.owner && p.vortex && !p.vortex.origin)
      ) {
        delete e.suction
        e.height = 0
      }
      if (e.scorchedAt !== undefined && s.tick - e.scorchedAt > 18) delete e.scorchedAt
    }
    for (const p of s.players) {
      const v = p.vortex
      if (!v) continue
      if (!p.hp || s.tick - v.burst > 85) {
        delete p.vortex
        continue
      }
      if (v.origin) continue
      const age = s.tick - v.start,
        burst = s.tick >= v.burst
      if (burst) {
        v.origin = at(p)
        this.events.push({
          type: 'cast',
          power: 'pull',
          vortex: 'burst',
          player: p.id,
          range: vortex.blastRadius,
          yaw: p.yaw,
          ...v.origin,
        })
      }
      for (const e of s.enemies) {
        if (
          !e.hp ||
          e.pulled ||
          e.rise ||
          e.falling ||
          e.capturedBy ||
          (e.suction && e.suction.owner !== p.id)
        )
          continue
        const d = distance(e, p),
          boss = e.kind === 'hammerBoss',
          heavy = e.kind === 'heavy'
        if (!e.suction && d > (burst ? vortex.blastRadius : age < vortex.draw ? vortex.radius : 0)) continue
        if (d > vortex.radius + 1 || Math.abs(e.y + e.height - p.y) > 3 || !clear(e, p, 0.15)) {
          if (e.suction) {
            delete e.suction
            e.height = 0
          }
          continue
        }
        const b = this.brains.get(e.id)!
        if (!e.suction) {
          if (e.scorchedAt === s.tick) continue
          interrupt(e, b)
          delete e.bind
          e.suction = { owner: p.id, start: s.tick }
          e.attackStart = e.attackTicks = e.charge = e.aim = undefined
          e.attacking = e.leaping = false
          e.stagger = 0
          b.strike = b.vx = b.vy = b.vz = 0
          b.advanceLeft = b.nudge = b.sprintStart = undefined
          b.jump = b.blackImpact = false
          b.contacts?.clear()
          b.recovery = Math.max(9, b.recovery)
        }
        e.height = Math.max(0, e.height - 0.18)
        if (!burst) {
          const stop = boss ? 3.3 : heavy ? 2.75 : 1.75 + (e.id % 4) * 0.21
          const speed = boss ? 2.6 : heavy ? 7.4 : 17.5
          if (d > stop)
            approach(e, p, Math.min((d - stop) * HZ, speed * (0.35 + 0.65 * Math.min(1, age / 6))))
          continue
        }
        delete e.suction
        e.scorchedAt = s.tick
        const yaw = towards(p, e)
        this.damage(e, p.id, 'black', boss ? 20 : heavy ? 32 : 45, yaw)
        if (!e.hp) continue
        if (igniteBlack(e, p.id, s.tick) && (boss || heavy)) e.blackBurning!.until = s.tick + (boss ? 48 : 72)
        if (!boss) this.launch(e, p.id, yaw, heavy ? 4 : 9 + (e.id % 4), heavy ? 1.2 : 3.1, 13)
      }
    }
  }
  private gravity() {
    const s = this.state
    for (const core of s.cores) {
      const old = at(core),
        age = (core.duration ?? DURATION) - core.life
      const u = Math.min(1, Math.max(0, age - LIFT_DELAY) / ASCENT),
        v = Math.min(1, age / 30)
      const travel = v * v * (3 - 2 * v)
      core.x = core.origin.x + (core.target.x - core.origin.x) * travel
      core.z = core.origin.z + (core.target.z - core.origin.z) * travel
      core.y = core.origin.y + (ALTITUDE - 2.06) * u * u * (3 - 2 * u)
      core.vx = (core.x - old.x) * HZ
      core.vy = (core.y - old.y) * HZ
      core.vz = (core.z - old.z) * HZ

      const held = s.enemies.filter((e) => e.hp && e.capturedBy === core.owner)
      if (!core.life) {
        // Project the implosion onto the street, just beyond the capture radius.
        if (core.eclipse)
          spreadBlack(s, { ...core, y: groundAt(core.x, core.z) }, core.owner, GROUND_REACH + 3)
        for (const e of s.enemies)
          if (e.kind === 'hammerBoss' && distance(e, core) <= GROUND_REACH && visiblePath(e, core))
            this.damage(e, core.owner, 'collapse', 76, towards(core, e))
      }
      if (core.life) {
        for (const e of s.enemies) {
          if (e.suction || e.rise || !e.hp || e.capturedBy || e.falling) continue
          if (!inCorePath(e, core)) continue
          delete e.bind
          const b = this.brains.get(e.id)!
          if (e.kind === 'hammerBoss') {
            if (!e.charge && !e.attacking) {
              const angle = e.yaw
              approach(e, core, 1.45)
              e.yaw = angle
            }
            continue
          }
          interrupt(e, b)
          b.orbit = towards(core, e) + e.id * 2.399963
          e.falling = false
          if (!e.stagger) b.vx = b.vy = b.vz = 0
          e.aim = undefined
          // Control assists earn power XP even if the partner kills before collapse.
          b.blackImpact = false
          if (core.eclipse) igniteBlack(e, core.owner, s.tick)
          b.captor = core.owner
          e.capturedBy = core.owner
          e.pulled = true
          e.attackStart = e.attackTicks = undefined
          e.attacking = e.leaping = false
          e.stagger = b.strike = 0
          held.push(e)
        }
      }
      for (const e of held) {
        const b = this.brains.get(e.id)!
        if (!core.life) {
          const yaw = towards(core, e)
          this.launch(e, core.owner, yaw, 12 + (e.id % 4), 2 + (e.id % 3), 1)
          e.falling = true
          this.damage(e, core.owner, 'collapse', 76, yaw)
          continue
        }
        if (core.electric && age > 0 && age % 15 === 0) {
          this.damage(e, core.owner, 'lightning', 14, towards(core, e), undefined, undefined, true)
          if (e.rise?.hidden || !e.hp) continue
          shock(e, s.tick, !!s.players.find((p) => p.id === core.owner)?.progress?.owned.includes('overload'))
        }
        const angle = (b.orbit = (b.orbit ?? 0) + (0.046 + 0.007 * (e.id % 4)))
        const radius =
          (1.86 + 0.44 * (e.id % 5)) * Math.min(1, 0.65 + core.life / 30) * Math.min(1, 0.3 + age / 34)
        const tx = core.x + Math.sin(angle) * radius,
          tz = core.z + Math.cos(angle) * radius
        const ty = core.y - 1.6 + Math.sin(angle * 1.6 + e.id) * Math.min(1.6, u * 2)
        // Damped spring with velocity feed-forward. Reject crossings of solid walls.
        b.vx += ((tx - e.x) * 36 + core.vx * 5 - 10 * b.vx) / HZ
        b.vz += ((tz - e.z) * 36 + core.vz * 5 - 10 * b.vz) / HZ
        b.vy += ((ty - e.y - e.height) * 40 + core.vy * 10 - 11 * b.vy) / HZ
        // Late arrivals should rise smoothly even when the core is at its apex.
        b.vy = Math.min(b.vy, 20)
        const next = { x: e.x + b.vx / HZ, z: e.z + b.vz / HZ }
        const worldY = e.y + e.height + b.vy / HZ
        if (walkable(next) && visiblePath(e, next) && groundAt(next.x, next.z) <= worldY + 0.08)
          Object.assign(e, next)
        else b.vx = b.vz = 0
        e.y = groundAt(e.x, e.z)
        e.height = Math.max(0, worldY - e.y)
        e.yaw += 0.056 + 0.014 * (e.id % 4)
      }
      if (!core.life) this.events.push({ type: 'collapse', player: core.owner, ...at(core) })
    }
    s.cores = s.cores.filter((c) => c.life > 0)
  }

  private blackImpact(e: Enemy, b: Brain) {
    if (!b.blackImpact) return
    b.blackImpact = false
    if (e.blackBurning) spreadBlack(this.state, e, b.owner)
  }
  private impulse(e: Enemy, b: Brain) {
    const to = { x: e.x + b.vx / HZ, z: e.z + b.vz / HZ }
    e.height = Math.max(0, e.height + b.vy / HZ)
    b.vy -= 22 / HZ
    if (walkable(to) && traverse(e, to)) {
      if (e.falling) e.height = Math.max(0, e.height + e.y - groundAt(to.x, to.z))
      if (e.kind === 'heavy' && e.height < 0.065)
        e.catchCycles = (e.catchCycles ?? 0) + distance(e, to) / catchStride
      Object.assign(e, to)
      b.vx *= e.falling ? 0.964 : 0.86
      b.vz *= e.falling ? 0.964 : 0.86
    } else {
      if (!e.falling && !visiblePath(e, to) && Math.hypot(b.vx, b.vz) > 6) {
        this.blackImpact(e, b)
        this.damage(e, b.owner, 'wall', 55, Math.atan2(b.vx, b.vz))
        e.stagger = 19
      }
      b.vx = b.vz = 0
    }
    if (!e.height && b.vy < -3) this.blackImpact(e, b)
    if (e.falling) {
      if (!e.height && b.vy < 0) {
        e.falling = false
        e.stagger = 8
        b.vx = b.vz = b.vy = 0
      }
    } else if (!--e.stagger) e.height = 0
  }

  private endVerdict(e: Enemy, b: Brain, miss: boolean) {
    e.attacking = false
    e.attackStart = e.attackTicks = e.charge = undefined
    b.recovery = e.storm ? 36 : miss ? builds.hammerBoss.missRecovery : builds.hammerBoss.recovery
    e.exposedUntil = miss || e.storm ? this.state.tick + b.recovery : undefined
    b.strike = 0
  }

  private resolveJudgeStrike(e: Enemy, b: Brain, players: Player[]) {
    const s = this.state
    const mode = e.verdict!,
      spec = verdicts[mode]
    if (mode === 'rush') {
      e.charge = Math.ceil(distance(e, e.aim!) / (e.storm ? 0.21 : 0.4))
      b.contacts = new Set()
      this.events.push({ type: 'attack', enemy: e.id, cue: 'stampede', ...at(e) })
      return
    }
    const slam = mode === 'slam'
    // The hammer lands relative to the actual feet, including any knockback.
    if (slam) {
      const reach = Math.min(2.4, distance(e, e.aim!))
      const x = e.x + Math.sin(e.yaw) * reach,
        z = e.z + Math.cos(e.yaw) * reach
      e.aim = { x, z, y: groundAt(x, z) }
    }
    const centre = slam ? e.aim! : e
    let landed = false
    for (const p of players) {
      if (
        !clear(e, p) ||
        distance(centre, p) > spec.radius ||
        Math.abs(p.y - centre.y) > (slam ? 0.53 : 1.65)
      )
        continue
      if (!slam && Math.cos(towards(e, p) - e.yaw) < -0.15) continue
      if (this.meleeHit(e, b, p, spec.damage)) landed = true
    }
    e.impactTick = s.tick
    this.events.push({ type: 'attack', cue: slam ? 'quake' : 'swoop', enemy: e.id, ...at(centre) })
    this.endVerdict(e, b, !landed)
  }

  private hunt(e: Enemy, b: Brain, players: Player[]) {
    const tick = this.state.tick
    if (e.charge) {
      const x = e.x,
        z = e.z
      strikeStep(e, 0.51)
      if (--e.charge === 0 || (x === e.x && z === e.z)) {
        e.impactTick = tick
        let hit = false
        for (const p of players)
          if (distance(e, p) < 3.15 && clear(e, p) && Math.abs(e.y - p.y) < 1.55)
            hit = this.meleeHit(e, b, p, 39) || hit
        this.events.push({ type: 'attack', enemy: e.id, cue: 'quake', ...at(e) })
        this.endVerdict(e, b, !hit)
        b.recovery = hit ? 13 : 24
        if (!hit) e.exposedUntil = tick + 24
      }
      return
    }
    if (e.attacking) {
      if (--b.strike > 0) return
      if (e.verdict === 'rush') {
        e.charge = Math.max(1, Math.round(distance(e, e.aim!) / 0.51))
        this.events.push({ type: 'attack', enemy: e.id, cue: 'stampede', ...at(e) })
      } else {
        let hit = false
        for (const p of players)
          if (
            distance(e, p) < 3.1 &&
            clear(e, p) &&
            Math.abs(e.y - p.y) < 1.7 &&
            Math.cos(towards(e, p) - e.yaw) > -0.1
          )
            hit = this.meleeHit(e, b, p, 28) || hit
        e.impactTick = tick
        this.events.push({ type: 'attack', enemy: e.id, cue: 'swoop', ...at(e) })
        this.endVerdict(e, b, !hit)
      }
      return
    }
    if (b.recovery) {
      b.recovery--
      return
    }
    const q = waypoint(e, players, this.via, this.valley)
    if (!q) return
    const d = distance(e, q)
    e.yaw = towards(e, q)
    const leap = d > 5 && d <= 12 && tick >= (b.sprintReady ?? 0)
    if ('id' in q && (leap || d <= 2.75)) {
      e.verdict = leap ? 'rush' : 'sweep'
      e.aim = { x: q.x, z: q.z, y: groundAt(q.x, q.z) }
      e.attacking = true
      e.attackStart = tick
      e.attackTicks = b.strike = leap ? 13 : 6
      if (leap) b.sprintReady = tick + 95
      return
    }
    const before = { x: e.x, z: e.z }
    approach(e, q, e.hp < e.maxHp! * 0.45 ? 9.6 : 7.8)
    e.travel = (e.travel ?? 0) + distance(before, e)
  }

  private judge(e: Enemy, b: Brain, players: Player[]) {
    const s = this.state
    if (b.nudge) {
      const to = { x: e.x + b.nudge.dx, z: e.z + b.nudge.dz }
      if (walkable(to, 0.72) && traverse(e, to)) Object.assign(e, to)
      if (--b.nudge.ticks === 0) b.nudge = undefined
    }
    if (e.charge) {
      const x = e.x,
        z = e.z
      const pace = e.storm ? 0.21 : 0.4
      const next = { x: x + Math.sin(e.yaw) * pace, z: z + Math.cos(e.yaw) * pace }
      if (walkable(next, 0.73) && traverse(e, next)) {
        Object.assign(e, next)
        e.travel! += pace
      } else e.charge = 1
      for (const p of players)
        if (
          !b.contacts!.has(p.id) &&
          distance(p, e) < verdicts.rush.radius &&
          Math.abs(p.y - e.y) < 1.6 &&
          clear(e, p) &&
          this.meleeHit(e, b, p, verdicts.rush.damage)
        )
          b.contacts!.add(p.id)
      if (--e.charge <= 0) this.endVerdict(e, b, !b.contacts!.size)
      return
    }
    if (e.attacking) {
      closeGap(e, b)
      if (--b.strike > 0 && (e.storm || e.verdict === 'rush' || !inContact(e, players, 2.2))) return
      this.resolveJudgeStrike(e, b, players)
      return
    }
    if (b.recovery) {
      b.recovery--
      return
    }
    const target = waypoint(e, players, this.via, this.valley)
    if (!target) return
    const d = distance(e, target),
      pattern = ['slam', 'sweep', 'rush'] as const
    const mode = pattern[(b.pattern ?? 0) % 3],
      spec = verdicts[mode]
    const lead = mode === 'rush' ? 0 : (builds.hammerBoss.speed * spec.windup) / HZ
    if ('id' in target && d <= spec.reach + lead) {
      b.sprintStart = undefined
      e.yaw = towards(e, target)
      b.pattern = (b.pattern ?? 0) + 1
      e.verdict = mode
      e.attacking = true
      e.attackStart = s.tick
      b.strike = e.attackTicks = e.storm ? (mode === 'rush' ? 36 : 27) : spec.windup
      b.advanceLeft = mode === 'rush' ? 0 : Math.max(0, d - spec.reach)
      const length =
        mode === 'rush' ? Math.min(13, d + 2.4) : mode === 'slam' ? Math.min(d, 2.4 + b.advanceLeft) : 0
      const dest = { x: e.x + Math.sin(e.yaw) * length, z: e.z + Math.cos(e.yaw) * length }
      e.aim = { ...dest, y: groundAt(dest.x, dest.z) }
      this.events.push({ type: 'attack', enemy: e.id, cue: 'bell', ...at(e) })
      if (!e.storm && mode !== 'rush' && d <= 2.2) this.resolveJudgeStrike(e, b, players)
    } else {
      const x = e.x,
        z = e.z
      // Pursuit can turn with a visible player. Only the telegraphed rush
      // locks its heading and deals contact damage.
      const direct = 'id' in target
      if (!direct || b.nudge || d < 4.9) b.sprintStart = undefined
      else if (d >= 7 && s.tick >= b.sprintReady!) {
        b.sprintStart = s.tick
        b.sprintReady = s.tick + 6 * HZ
      }
      const elapsed = b.sprintStart === undefined ? Infinity : s.tick - b.sprintStart
      const burst = Math.max(0, Math.min(1, (elapsed + 1) / 6, (39 - elapsed) / 8, (d - 4.9) / 1.1))
      approach(e, target, e.storm ? 2.12 : builds.hammerBoss.speed + 3.25 * burst)
      e.travel! += distance(e, { x, z })
    }
  }

  // A missed swing must not protect someone who runs through the attacker.
  // Only a confirmed hit consumes this enemy's cooldown against that player.
  private meleeHit(e: Enemy, b: Brain, p: Player, amount: number) {
    if ((b.touchHits?.get(p.id) ?? 0) > this.state.tick || !this.hurt(p, amount, meleeGrace)) return false
    const delay =
      e.kind === 'spitter'
        ? builds.driver.recovery
        : e.kind === 'hammerBoss'
          ? builds.hammerBoss.recovery + 1
          : builds[e.kind].recovery
    b.touchHits ??= new Map()
    b.touchHits.set(p.id, this.state.tick + delay)
    return true
  }

  private contact(e: Enemy, b: Brain, players: Player[]) {
    const boss = e.kind === 'hammerBoss'
    const radius = boss ? 2.2 : 1.26
    for (const p of players) {
      if (!p.hp || distance(e, p) > radius || Math.abs(p.y - e.y) > 1.18 || !traverse(e, p)) continue
      if (!this.meleeHit(e, b, p, boss ? verdicts.sweep.damage : e.kind === 'runner' ? 14 : 11)) continue
      if (!e.attacking) {
        e.yaw = towards(e, p)
        e.impactTick = this.state.tick
        if (boss) e.verdict = 'sweep'
        this.events.push({ type: 'attack', enemy: e.id, ...at(e) })
      }
    }
  }

  private rescues() {
    const s = this.state
    const used = new Set<string>()
    for (const target of s.players) {
      if (!target.downed) continue
      const valid = (p: Player) =>
        !used.has(p.id) && (this.controls.get(p.id)?.rescue ?? -10) >= s.tick - 5 && canRevive(p, target)
      const helper = s.players.find((p) => p.id === target.revival?.by && valid(p)) ?? s.players.find(valid)
      if (!helper) {
        delete target.revival
        continue
      }
      used.add(helper.id)
      if (target.revival?.by !== helper.id) target.revival = { by: helper.id, ticks: 0 }
      // Short network gaps pause progress. A released key cancels immediately.
      if (this.controls.get(helper.id)?.rescue !== s.tick || ++target.revival.ticks < reviveTicks) continue
      delete target.revival
      delete target.downed
      target.hp = target.wallet?.heart ? 75 : 50
      target.healedAt = s.tick
      target.vx = target.vz = 0
      this.controls.set(target.id, {
        queue: [],
        taps: [],
        recover: 0,
        comboUntil: 0,
        invulnerable: s.tick + 2 * HZ,
      })
    }
  }
  private hurt(p: Player, amount: number, grace = 12) {
    const c = this.controls.get(p.id)!
    if (this.state.practice || p.progress?.draft?.rune || !p.hp || c.invulnerable > this.state.tick)
      return false
    if (p.guardian && p.guardian.until > this.state.tick) return false
    p.hp = Math.max(0, p.hp - amount)
    if (!p.hp) {
      delete p.frozenTicks
      delete p.rageTicks
      delete p.guardian
      if (this.state.run && !this.state.solo) {
        p.downed = true
        p.vx = p.vz = p.dashLeft = p.jumpBuffer = p.combo = p.reload = 0
        delete p.boostTicks
        delete p.vortex
        this.controls.set(p.id, { queue: [], taps: [], recover: 0, comboUntil: 0, invulnerable: 0 })
      }
    }
    c.invulnerable = this.state.tick + grace
    this.events.push({ type: 'hurt', player: p.id, ...at(p) })
    return true
  }

  private spitter(e: Enemy, b: Brain, target: Point | Player | undefined) {
    const s = this.state,
      spec = builds.spitter
    if (e.aim) {
      if (--b.strike > 0) return
      const from = { x: e.x + Math.sin(e.yaw) * 0.5, y: e.y + 1.82, z: e.z + Math.cos(e.yaw) * 0.5 },
        to = e.aim
      // Only a clear line at release may create a projectile. Never retarget in flight.
      if (clear(e, to, 0)) {
        s.acid!.push({
          enemy: e.id,
          start: s.tick,
          duration: Math.max(16, Math.ceil(distance(from, to) * 2.65)),
          from,
          to,
        })
        this.events.push({ type: 'attack', enemy: e.id, cue: 'spit', ...from })
      }
      e.attacking = false
      e.aim = e.attackStart = e.attackTicks = undefined
      b.recovery = spec.recovery
      return
    }
    if (b.recovery) b.recovery--
    if (!target) return
    const d = distance(e, target),
      x = e.x,
      z = e.z
    if ('id' in target && d <= 13) {
      e.yaw = towards(e, target)
      if (!b.recovery) {
        e.aim = { x: target.x, z: target.z, y: groundAt(target.x, target.z) }
        e.attackStart = s.tick
        e.attackTicks = b.strike = spec.strike
        e.attacking = true
        this.events.push({ type: 'attack', enemy: e.id, cue: 'gurgle', ...at(e) })
      } else if (d < 5.4) approach(e, target, -spec.speed * 0.76)
      else if (d > 9) approach(e, target, spec.speed)
    } else approach(e, target, spec.speed)
    e.travel = (e.travel ?? 0) + distance(e, { x, z })
  }

  private tickAcid() {
    const s = this.state
    for (const a of s.acid!) {
      const age = s.tick - a.start - a.duration
      if (age < 0) continue
      if (age === 0)
        this.events.push({ type: 'attack', enemy: a.enemy, cue: 'sizzle', ...acidPoint(a, s.tick) })
      if (age < ACID_LIFE && age % 15 === 0)
        for (const p of s.players)
          if (distance(p, a.to) <= ACID_RADIUS && Math.abs(p.y - a.to.y) < 0.58 && clear(p, a.to, 0))
            this.hurt(p, age ? 6 : 14)
    }
    s.acid = s.acid!.filter((a) => s.tick - a.start - a.duration < ACID_LIFE)
  }

  private pursue(e: Enemy, b: Brain, alive: Player[], via: Float64Array) {
    const fast = e.kind === 'runner'
    const contact = 1.26
    const spec = builds[e.kind]
    if (!b.strike) {
      if (b.recovery) b.recovery--
      const target = waypoint(e, alive, via, this.valley)
      if (!target) return
      const d = distance(e, target)
      const start = fast ? 4 : contact + (spec.speed * spec.strike) / HZ
      if ('id' in target && d <= start && !b.recovery) {
        e.yaw = towards(e, target)
        b.jump = fast && d > 2.1
        b.advanceLeft = Math.max(0, d - contact)
        b.strike = b.jump ? 17 : Math.ceil((b.advanceLeft * HZ) / strideSpeed(e))
        e.attackStart = this.state.tick
        e.attackTicks = Math.max(1, b.strike)
        e.attacking = true
        this.events.push({ type: 'attack', enemy: e.id, ...at(e) })
        if (b.strike) return
      } else {
        if (d > 1.05 || !('id' in target)) {
          const x = e.x,
            z = e.z
          approach(e, target, spec.speed)
          e.travel = (e.travel ?? 0) + Math.hypot(e.x - x, e.z - z)
        }
        return
      }
    } else {
      if (b.jump && b.strike <= 8) {
        e.leaping = true
        strikeStep(e, Math.min(0.34, b.advanceLeft!))
        b.advanceLeft = Math.max(0, b.advanceLeft! - 0.34)
        e.height = 0.7 * Math.sin((Math.PI * b.strike) / 8)
      } else if (!b.jump) closeGap(e, b)
      if (--b.strike && !inContact(e, alive, contact)) return
    }
    b.strike = 0
    e.impactTick = this.state.tick
    for (const p of alive) {
      if (distance(p, e) <= 1.7 && Math.abs(p.y - groundAt(e.x, e.z)) <= 1.18 && traverse(p, e))
        this.meleeHit(e, b, p, fast ? 14 : 11)
    }
    e.attacking = e.leaping = false
    e.height = 0
    e.attackStart = e.attackTicks = undefined
    b.recovery = spec.recovery
  }

  step(): GameEvent[] {
    const s = this.state
    s.tick++
    this.events = []
    if (s.phase !== 'playing') return this.events
    if (s.run?.bus?.departure) {
      for (const p of s.players) {
        const q = this.controls.get(p.id)!.queue
        p.ack = q.at(-1)?.seq ?? p.ack
        q.length = 0
      }
      updateRun(s, this.spawn.bind(this))
      return this.events
    }
    for (const e of s.enemies) {
      const r = e.rise
      if (!r) continue
      if (s.tick >= r.end) delete e.rise
      else {
        const t = (s.tick - r.start) / (r.end - r.start)
        r.hidden = t < 0.43
        r.depth = Math.max(0, t < 0.56 ? 2.36 - 3.1 * t : 1.55 - 1.67 * t)
      }
    }
    const trial = s.run?.trial
    if (trial?.status === 'active' && s.tick >= trial.end) {
      trial.status = 'failed'
      s.enemies = s.enemies.filter((e) => e.id !== trial.boss)
      this.brains.delete(trial.boss)
    }
    for (const e of s.enemies) if (e.shocked && e.shocked.until <= s.tick) delete e.shocked
    tickBurns(s, (e, owner, amount, source) =>
      this.damage(e, owner, source, amount, e.yaw + Math.PI, undefined, undefined, true),
    )
    for (const core of s.cores) core.life--
    if (!s.run) this.reinforce()
    for (const p of s.players) this.updatePlayer(p)
    if (s.grenades?.length)
      s.grenades = s.grenades.filter((g) => {
        if (s.tick - g.start < fuse) return true
        this.events.push({ type: 'attack', enemy: 0, cue: 'blast', ...g.to })
        for (const e of s.enemies) {
          const d = Math.hypot(distance(g.to, e), e.y + e.height - g.to.y)
          if (!e.hp || d > blastRadius || !clear(e, g.to)) continue
          const yaw = towards(g.to, e),
            k = 1 - d / blastRadius
          if (!e.pulled)
            this.launch(e, g.owner, yaw, (7 + 12 * k) * builds[e.kind].push, 5 * builds[e.kind].lift, 18)
          this.damage(e, g.owner, 'grenade', Math.round(65 + 125 * k), yaw)
        }
        return false
      })
    const arc = s.run?.arc
    if (arc && s.tick - arc.start < arcZone.duration * HZ && (s.tick - arc.start) % (HZ / 2) === 0) {
      for (const e of s.enemies) {
        if (e.hp && e.height < 3 && distance(e, arcZone) <= arcZone.radius && clear(e, arcZone)) {
          this.damage(e, arc.owner, 'arc', e.kind === 'hammerBoss' ? 12 : 48, towards(arcZone, e))
        }
      }
    }
    for (const e of s.enemies) {
      const k = e.bind
      if (!k) continue
      if (s.tick >= k.until) {
        delete e.bind
        continue
      }
      if (s.tick - k.start < 36) {
        const r = 0.52 * Math.sqrt(k.rank + 0.3),
          a = k.rank * 2.399963
        const slot = { x: k.x + r * Math.sin(a), z: k.z + r * Math.cos(a) }
        approach(e, clear(e, slot, 0.1) ? slot : k, e.kind === 'hammerBoss' ? 2 : e.kind === 'heavy' ? 6 : 12)
      }
    }
    this.vortices()
    this.gravity()
    this.tickAcid()
    const alive = s.players.filter((p) => p.hp > 0)
    if (s.run) this.valley.update(alive)
    else routes(alive, this.direct, this.via)
    for (const e of s.enemies) {
      if (
        e.rise ||
        e.bind ||
        e.suction ||
        !e.hp ||
        e.pulled ||
        (e.kind === 'hammerBoss' && e.scorchedAt !== undefined && s.tick - e.scorchedAt < 5)
      )
        continue
      const b = this.brains.get(e.id)!
      if (e.stagger) {
        this.impulse(e, b)
        continue
      }
      if (s.practice && !s.practice.waves && (s.practice.drill === 0 || s.practice.drill === 4)) continue
      if (e.shocked && s.tick < e.shocked.stunUntil && !e.height) continue
      if (e.kind === 'fireMage' || e.kind === 'frostMage') {
        if (castMagic(e, b, s, alive, () => waypoint(e, alive, this.via, this.valley), approach))
          this.events.push({ type: 'attack', enemy: e.id, cue: 'conjure', ...at(e) })
        continue
      }
      if (e.fang) this.hunt(e, b, alive)
      else if (e.kind === 'hammerBoss') this.judge(e, b, alive)
      else if (e.kind === 'spitter') this.spitter(e, b, waypoint(e, alive, this.via, this.valley))
      else this.pursue(e, b, alive, this.via)
      if (!e.fang && !e.storm && !e.falling && !e.height && !e.charge) this.contact(e, b, alive)
    }
    tickMagic(
      s,
      (p, damage) => this.hurt(p, has(p, 'ward') ? Math.ceil(damage / 2) : damage),
      (p, enemy) => this.events.push({ type: 'attack', enemy, cue: 'detonate', ...at(p) }),
      (p, q, enemy) => {
        this.events.push({ type: 'attack', enemy, cue: 'iceBreak', ...at(q) })
        if (!p || (!s.practice && !this.hurt(p, 16)) || !p.hp || (p.thawTick ?? 0) > s.tick) return
        p.frozenTicks = freezeDuration
        p.thawTick = s.tick + freezeDuration + 90
        p.vx = p.vz = p.dashLeft = p.jumpBuffer = 0
        const c = this.controls.get(p.id)!
        c.taps.length = c.queue.length = 0
        c.cast = c.swing = c.buffer = c.rescue = undefined
      },
    )
    s.enemies = s.enemies.filter((e) => {
      if (e.hp) return true
      this.brains.delete(e.id)
      return false
    })
    separate(s.enemies)
    for (const e of s.enemies) {
      e.y = groundAt(e.x, e.z)
    }
    if (s.practice) {
      const p = s.players[0]
      p.energy = 100
      for (const key of powers) p.cooldowns[key] = key === 'core' ? (s.cores[0]?.life ?? 0) : 0
      if (!s.practice.waves) return this.events
    }
    if (s.run) {
      if (!s.players.some((p) => p.hp)) s.phase = 'lost'
      else {
        if (!s.solo) this.rescues()
        updateRun(s, this.spawn.bind(this))
        if (s.phase === 'playing') collectLoot(s)
      }
      return this.events
    }
    s.left--
    if (!s.players.some((p) => p.hp)) s.phase = 'lost'
    else if (this.duel && !s.enemies.length) {
      this.victoryAt ||= s.tick + 72
      if (s.tick >= this.victoryAt) s.phase = 'won'
    } else if (!s.left) s.phase = this.duel ? 'lost' : 'won'
    return this.events
  }
}
