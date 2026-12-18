import type { Progress, ProgressAction } from './progression'
import { winterBounds, frostX, fortWalls, inValley, valleyWalls, allOpen, bounds, platform } from './valley'
import { gateX, type Wallet, type Run, type Offer } from './survival'
// Fixed server steps. Distances are in metres, all timers are in ticks.
export const MAX_PLAYERS = 4
export const MIN_COOP = 2
export const HZ = 30
export const MATCH = HZ * 60
export const DURATION = 3 * HZ
export const RADIUS = 5.5
export const GROUND_REACH = 10
export const fireFist = { windup: 2, recovery: 9, range: 7.5, damage: 185, bossDamage: 88 } as const
export const rageRules = { kills: 40, duration: 8 * HZ, speed: 1.25, damage: 1.3 } as const
export const RUN = 5.4
export const SPRINT = 9.5
export const GRAVITY = 24
export const JUMP = 9.1
export const DASH_COOLDOWN = 36
// Short launch, fast middle, planted exit. The displacement is per simulation tick.
const dashSteps = [0.48, 0.82, 0.96, 0.91, 0.72, 0.5, 0.28]
export const DASH_TICKS = dashSteps.length
export const DASH_RANGE = dashSteps.reduce((sum, d) => sum + d, 0)
export const COYOTE = 3
const JUMP_BUFFER = 5
import { WEST, HALF_X, HALF_Z, BLOCKS, BODY, groundAt } from './level'
export { HALF_X, HALF_Z, BLOCKS, BODY, groundAt }

export const vortex = { radius: 11, draw: 23, hold: 6, cost: 44, cooldown: 210, blastRadius: 5.5 } as const
export const POWERS = {
  blood: { cost: 46, cooldown: 900, windup: 11, range: 14, label: 'Blutfäden' },
  black: { cost: 52, cooldown: 300, windup: 17, range: 21, label: 'Schwarzbrand' },
  fire: { cost: 32, cooldown: 135, windup: 12, range: 11, label: 'Feuerschnitt' },
  lightning: { cost: 28, cooldown: 110, windup: 10, range: 18, label: 'Blitzkette' },
  push: { cost: 0, cooldown: 26, windup: 3, range: 8, label: 'Stoß' },
  pull: { cost: 12, cooldown: 75, windup: 4, range: 13, label: 'Sog' },
  cut: { cost: 22, cooldown: 93, windup: 7, range: 16, label: 'Raumriss' },
  core: { cost: 38, cooldown: 240, windup: 21, range: 12, label: 'Tiefpunkt' },
}
export const AIR_STRIKE = 7
export const COMBO_SIZE = 6
export const SPIN_TICKS = 9
export const SLASHES = {
  1: { windup: 3, duration: 10, range: 3.15, damage: 26 },
  2: { windup: 4, duration: 11, range: 3.3, damage: 28 },
  3: { windup: 6, duration: 16, range: 3.65, damage: 49 },
  4: { windup: 4, duration: 16, range: 3.85, damage: 37 },
  5: { windup: 5, duration: 12, range: 3.35, damage: 35 },
  6: { windup: 8, duration: 19, range: 3.75, damage: 86 },
  [AIR_STRIKE]: { windup: 3, duration: 12, range: 3.15, damage: 46 },
} as const
export type Strike = keyof typeof SLASHES
export type Power = keyof typeof POWERS
export type Point = { x: number; z: number; passages?: number }
export interface Position extends Point {
  y: number
}
export const reviveTicks = 3 * HZ
export function canRevive(helper: Player, target: Player) {
  return (
    !!helper.hp &&
    !!target.downed &&
    helper.grounded &&
    target.grounded &&
    Math.abs(helper.y - target.y) < 1 &&
    distance(helper, target) <= 2.4 &&
    clear(helper, target, 0.15)
  )
}
export interface Motion extends Position {
  downed?: boolean
  frozenTicks?: number
  guardian?: { until: number; ready: number; strike?: number }
  rageTicks?: number
  vx: number
  vz: number
  vy: number
  grounded: boolean
  coyote: number
  jumpBuffer: number
  jumped?: boolean
  boostTicks?: number
  gateLocked?: boolean
  dashLeft: number
  dashYaw: number
  dashCooldown: number
}
export function atRest(x: number, z: number): Motion {
  return {
    x,
    z,
    y: groundAt(x, z),
    vx: 0,
    vz: 0,
    vy: 0,
    grounded: true,
    coyote: COYOTE,
    jumpBuffer: 0,
    jumped: false,
    boostTicks: 0,
    dashLeft: 0,
    dashYaw: 0,
    dashCooldown: 0,
  }
}

export const guns = {
  mg: { capacity: 80, reload: 86, delay: 2, range: 49, pellets: 1 },
  pistol: { capacity: 12, reload: 39, delay: 7, range: 42, pellets: 1 },
  rifle: { capacity: 30, reload: 47, delay: 4, range: 55, pellets: 1 },
  shotgun: { capacity: 5, reload: 18, delay: 26, range: 18, pellets: 18 },
}
export type Gun = keyof typeof guns
export type Weapon = Gun | 'katana'
export type LootKind = 'heal' | 'ammo' | 'spark' | 'rune'
export type Loot = Position & { id: number; kind: LootKind; expires: number }
export interface Player extends Motion {
  thawTick?: number
  revival?: { by: string; ticks: number }
  rageKills?: number
  vortex?: { start: number; burst: number; origin?: Position }
  healedAt?: number
  pickup?: { kind: LootKind; tick: number; id: number }
  grenades: number
  seat: number
  wallet?: Wallet
  progress?: Progress
  id: string
  yaw: number
  pitch: number
  hp: number
  energy: number
  cooldowns: Record<Power, number>
  ack: number
  ready: boolean
  weapon: Weapon
  ammo: Record<Gun, { loaded: number; reserve: number }>
  reload: number
  delay: number
  combo: 0 | Exclude<Strike, typeof AIR_STRIKE>
}
export interface Enemy extends Position {
  bind?: { owner: string; start: number; until: number; x: number; z: number; rank: number }
  suction?: { owner: string; start: number }
  scorchedAt?: number
  rise?: {
    depth?: number
    start: number
    end: number
    hidden: boolean
    surface: 'soil' | 'road' | 'concrete'
  }
  spell?: import('./magic').MageSpell
  blackBurning?: { owner: string; until: number; next: number }
  burning?: { owner: string; until: number; next: number; spread: boolean }
  shocked?: { until: number; stunUntil: number; amplified: boolean }
  fang?: boolean
  storm?: boolean
  id: number
  kind: import('./crew').CrewRole
  travel?: number
  catchCycles?: number
  verdict?: import('./crew').Verdict
  charge?: number
  exposedUntil?: number
  impactTick?: number
  maxHp?: number
  aim?: Position
  attackStart?: number
  attackTicks?: number
  yaw: number
  hp: number
  attacking: boolean
  falling?: boolean
  capturedBy?: string
  pulled: boolean
  height: number
  stagger: number
  leaping: boolean
}
export const LIFT_DELAY = 15
export const ASCENT = 60
export const ALTITUDE = 14
export interface Core extends Position {
  eclipse?: boolean
  electric?: boolean
  origin: Position
  target: Point
  vx: number
  vy: number
  vz: number
  owner: string
  life: number
  duration?: number
}
// The rising core continues to pull along the full path it swept over the ground.
export function inCorePath(e: Point, core: Core) {
  const dx = core.x - core.origin.x,
    dz = core.z - core.origin.z
  const x = e.x - core.origin.x,
    z = e.z - core.origin.z
  const f = Math.min(1, Math.max(0, (x * dx + z * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - f * dx, z - f * dz) <= GROUND_REACH && clear(e, core, BODY - 0.0001)
}

export type Grenade = { from: Position; to: Position; start: number; owner: string }
export const fuse = 26,
  blastRadius = 5.6
export function grenadePoint(g: Grenade, tick: number) {
  const u = Math.min(1, Math.max(0, (tick - g.start) / 19))
  return {
    x: g.from.x + (g.to.x - g.from.x) * u,
    y: g.from.y + (g.to.y - g.from.y) * u + 8 * u * (1 - u),
    z: g.from.z + (g.to.z - g.from.z) * u,
  }
}
export const drills = [
  'Zielgruppe',
  'Horde',
  'Aschenmagier',
  'Eisenrichter',
  'Klingenprobe',
  'Frostmagier',
] as const
export interface Snapshot {
  practice?: { waves: boolean; drill: number; enhanced: boolean; reset: number }
  grenades?: Grenade[]
  spells?: import('./magic').MageSpell[]
  run?: Run
  tick: number
  round: number
  phase: 'lobby' | 'playing' | 'won' | 'lost'
  disconnected: boolean
  solo: boolean
  left: number
  kills: number
  players: Player[]
  enemies: Enemy[]
  acid?: Acid[]
  cores: Core[]
}
export type Acid = { enemy: number; start: number; duration: number; from: Position; to: Position }
export const ACID_RADIUS = 1.85
export const ACID_LIFE = 4 * HZ
export function acidPoint(a: Acid, tick: number) {
  const u = Math.min(1, Math.max(0, (tick - a.start) / a.duration))
  return {
    x: a.from.x + (a.to.x - a.from.x) * u,
    z: a.from.z + (a.to.z - a.from.z) * u,
    y: a.from.y + (a.to.y - a.from.y) * u + 6 * u * (1 - u),
  }
}
export interface Input {
  revive?: boolean
  practice?: 'next' | 'reset' | 'upgrade' | 'valley' | 'snow'
  seq: number
  round: number
  forward: number
  right: number
  yaw: number
  pitch: number
  sprint: boolean
  dash: boolean
  jump: boolean
  summon?: boolean
  activateRage?: boolean
  grenade?: boolean
  shrineCard?: import('./progression').CardId
  buy?: Offer
  progress?: ProgressAction
  equip?: Weapon
  reload?: boolean
  held?: boolean
  melee: boolean
  power: Power | null
}
export type DamageSource = Exclude<Power, 'core'> | 'collapse' | 'grenade' | 'arc' | 'wall' | 'katana' | 'punch' | Gun
export type AirCut = { pitch: number; coreDistance?: number }
export type GameEvent = Position &
  (
    | { type: 'shot' | 'reload'; player: string; gun: Gun }
    | { type: 'swing' | 'slash'; punch?: boolean; player: string; step: Strike; yaw: number; range: number }
    | {
        type: 'windup' | 'cast'
        player: string
        power: Power
        yaw: number
        range: number
        airCut?: AirCut
        elementEnd?: Position
        knot?: Position
        chain?: Position[]
        target?: number
        vortex?: 'draw' | 'burst'
        inferno?: boolean
      }
    | {
        type: 'hit'
        player: string
        enemy: number
        source: DamageSource
        kill: boolean
        blade?: { step: Strike | 'cut'; reaction: 'light' | 'heavy' | 'diagonal' }
        zone?: 'head' | 'body' | 'heart'
        pellets?: number
        impact?: Position
        damage: number
        yaw: number
      }
    | { type: 'hurt'; player: string }
    | {
        type: 'attack'
        enemy: number
        cue?:
          | 'blast'
          | 'iceBreak'
          | 'detonate'
          | 'conjure'
          | 'gurgle'
          | 'spit'
          | 'sizzle'
          | 'bell'
          | 'quake'
          | 'swoop'
          | 'stampede'
          | 'break'
      }
    | { type: 'dash'; player: string; yaw: number }
    | { type: 'collapse'; player: string }
  )
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function obstacles(p: Point) {
  if (p.x < -150) return fortWalls
  return inValley(p.z) ? valleyWalls(p.passages ?? allOpen) : BLOCKS
}
export function walkable(p: Point, padding = BODY) {
  if (inValley(p.z))
    return (
      (p.x < -150
        ? p.x >= frostX + winterBounds.west + padding &&
          p.x <= frostX + winterBounds.east - padding &&
          p.z >= platform + winterBounds.south + padding &&
          p.z <= platform + winterBounds.north - padding
        : p.x >= bounds.west + padding &&
          p.x <= bounds.east - padding &&
          p.z >= platform + bounds.south + padding &&
          p.z <= platform + bounds.north - padding) &&
      !obstacles(p).some((b) => Math.abs(p.x - b.x) < b.hx + padding && Math.abs(p.z - b.z) < b.hz + padding)
    )
  return (
    p.x >= WEST + padding &&
    p.x <= HALF_X - padding &&
    Math.abs(p.z) <= HALF_Z - padding &&
    !BLOCKS.some((b) => Math.abs(p.x - b.x) < b.hx + padding && Math.abs(p.z - b.z) < b.hz + padding)
  )
}

// Separating axes for a segment and a padded rectangle. The two box axes
// discard distant obstacles, then check the normal of the segment itself.
// No per-block arrays, divisions or special case for parallel edges.
export function clear(a: Point, b: Point, padding = 0) {
  const dx = b.x - a.x,
    dz = b.z - a.z
  const minX = Math.min(a.x, b.x) - padding,
    maxX = Math.max(a.x, b.x) + padding
  const minZ = Math.min(a.z, b.z) - padding,
    maxZ = Math.max(a.z, b.z) + padding
  for (const box of obstacles(a.passages === undefined && b.passages !== undefined ? b : a)) {
    if (box.x + box.hx < minX || box.x - box.hx > maxX || box.z + box.hz < minZ || box.z - box.hz > maxZ)
      continue
    const cross = (box.x - a.x) * dz - (box.z - a.z) * dx
    if (Math.abs(cross) <= Math.abs(dz) * (box.hx + padding) + Math.abs(dx) * (box.hz + padding)) return false
  }
  return true
}

export function direction(i: Input) {
  return i.yaw + Math.atan2(i.right, i.forward)
}

export function stride(p: Point, yaw: number, length: number) {
  const x = p.x + Math.sin(yaw) * length
  const z = p.z + Math.cos(yaw) * length
  if (walkable({ x, z: p.z, passages: p.passages })) p.x = x
  if (walkable({ x: p.x, z, passages: p.passages })) p.z = z
}

// Walking up the short ends is continuous. The long sides are vertical
// ledges: a jump must clear them, even if a dash crosses an edge mid-step.
function canStep(p: Motion, x: number, z: number) {
  if (inValley(p.z)) return walkable({ x, z, passages: p.passages })
  if (p.gateLocked && x > gateX - BODY - 0.18) return false
  if (!walkable({ x, z })) return false
  const support = groundAt(x, z)
  if (support <= p.y + 0.001) return true
  const rise = support - groundAt(p.x, p.z)
  return rise <= (p.grounded ? 0.075 : 0)
}

function translate(p: Motion, dx: number, dz: number) {
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.14))
  for (let n = 0; n < count; n++) {
    if (canStep(p, p.x + dx / count, p.z)) p.x += dx / count
    else p.vx = 0
    if (canStep(p, p.x, p.z + dz / count)) p.z += dz / count
    else p.vz = 0
    if (p.grounded) {
      const floor = groundAt(p.x, p.z)
      if (p.y - floor > 0.08) p.grounded = false
      else p.y = floor
    }
  }
}

function takeOff(p: Motion) {
  p.jumped = true
  p.vy = JUMP
  p.grounded = false
  p.coyote = p.jumpBuffer = 0
}

export function move(p: Motion, i?: Input) {
  if (p.frozenTicks) {
    if (!--p.frozenTicks) delete p.frozenTicks
    p.dashLeft = p.jumpBuffer = p.vx = p.vz = 0
    i = undefined
  }
  if (p.downed) {
    p.dashLeft = p.jumpBuffer = 0
    if (i) i = { ...i, sprint: false, jump: false, dash: false }
  }
  if (p.rageTicks && --p.rageTicks === 0) delete p.rageTicks
  if (p.dashCooldown) p.dashCooldown--
  if (p.boostTicks) p.boostTicks++
  if (i?.jump) {
    if (p.grounded || !p.jumped) p.jumpBuffer = JUMP_BUFFER
    else if (!p.boostTicks) {
      p.vy = JUMP * 0.83
      p.boostTicks = 1
    }
  }
  if (p.jumpBuffer && (p.grounded || p.coyote > 0)) takeOff(p)
  if (!p.grounded) {
    // Exact ballistic displacement per tick. Resolve landing after translation.
    p.y += (p.vy - GRAVITY / (2 * HZ)) / HZ
    p.vy -= GRAVITY / HZ
    if (p.coyote) p.coyote--
  }
  const start = !!i?.dash && !p.dashCooldown
  if (start && i) {
    p.dashLeft = DASH_TICKS
    p.dashYaw = direction(i)
    p.dashCooldown = DASH_COOLDOWN
  }
  if (p.dashLeft) {
    const speed = dashSteps[DASH_TICKS - p.dashLeft--] * HZ
    p.vx = Math.sin(p.dashYaw) * speed
    p.vz = Math.cos(p.dashYaw) * speed
  } else {
    const amount = i ? Math.min(1, Math.hypot(i.forward, i.right)) : 0
    const heading = i ? direction(i) : 0
    const speed = amount * (p.downed ? 1.28 : i?.sprint ? SPRINT : RUN) * (p.rageTicks ? rageRules.speed : 1)
    const vx = Math.sin(heading) * speed,
      vz = Math.cos(heading) * speed
    // Approach the target velocity as one vector. Reversals get extra grip,
    // while airborne movement retains some of the launch momentum.
    const reverse = p.vx * vx + p.vz * vz < 0
    const acceleration = p.grounded ? (!amount ? 58 : reverse ? 83 : 54) : amount ? 25 : 10
    const mix = Math.min(1, acceleration / HZ / Math.max(0.0001, Math.hypot(vx - p.vx, vz - p.vz)))
    p.vx += (vx - p.vx) * mix
    p.vz += (vz - p.vz) * mix
  }
  translate(p, p.vx / HZ, p.vz / HZ)
  const floor = groundAt(p.x, p.z)
  if (!p.grounded && p.y <= floor && p.vy <= 0) {
    p.y = floor
    p.vy = 0
    p.grounded = true
    delete p.boostTicks
    delete p.jumped
    if (p.jumpBuffer) takeOff(p)
  }
  if (p.grounded) p.coyote = COYOTE
  if (p.jumpBuffer) p.jumpBuffer--
  return start
}

export function aimPoint(p: Point & { gateLocked?: boolean }, yaw: number, range: number, padding = BODY) {
  const target = { x: p.x, z: p.z }
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw)
  for (let i = 1; i <= Math.round(range * 10); i++) {
    const next = { x: p.x + (dx * i) / 10, z: p.z + (dz * i) / 10 }
    if (
      (!inValley(p.z) && p.gateLocked && next.x > gateX - padding - 0.18) ||
      !walkable(next, padding) ||
      !clear(p, next, padding - 0.001)
    )
      break
    target.x = next.x
    target.z = next.z
  }
  return target
}

export function coreTarget(p: Pick<Player, 'x' | 'z' | 'pitch' | 'yaw'>) {
  const point = aimPoint(p, p.yaw, Math.min(POWERS.core.range, Math.max(2, 11 - 12 * p.pitch)))
  return { ...point, y: groundAt(point.x, point.z) }
}
