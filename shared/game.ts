// Fixed server steps. Distances are in metres, all timers are in ticks.
export const HZ = 30
export const MATCH = HZ * 60
export const DURATION = 3 * HZ
export const RADIUS = 5.5
export const MAX_TARGETS = 10
export const HALF_X = 18
export const HALF_Z = 11
export const BODY = 0.4
export const DASH_TICKS = 6
export const DASH_COOLDOWN = 42
export const BLOCKS = [
  { x: 0, z: 0, hx: 6, hz: 3 },
  { x: 11, z: -4, hx: 0.65, hz: 2.8 },
  { x: 15.5, z: 0.5, hx: 2.5, hz: 0.6 },
]

export const POWERS = {
  push: { cost: 0, cooldown: 26, windup: 3, range: 8, label: 'Stoß' },
  pull: { cost: 12, cooldown: 75, windup: 4, range: 13, label: 'Sog' },
  cut: { cost: 22, cooldown: 93, windup: 7, range: 16, label: 'Raumriss' },
  core: { cost: 38, cooldown: 240, windup: 8, range: 12, label: 'Tiefpunkt' },
}
export type Power = keyof typeof POWERS
export type Point = { x: number; z: number }
export interface Motion extends Point {
  dashLeft: number
  dashYaw: number
  dashCooldown: number
}
export interface Player extends Motion {
  id: string
  yaw: number
  pitch: number
  hp: number
  energy: number
  cooldowns: Record<Power, number>
  ack: number
  ready: boolean
}
export interface Enemy extends Point {
  id: number
  kind: 'driver' | 'runner'
  yaw: number
  hp: number
  attacking: boolean
  pulled: boolean
  height: number
  stagger: number
  leaping: boolean
}
export interface Core extends Point {
  owner: string
  life: number
}
export interface Snapshot {
  tick: number
  round: number
  phase: 'lobby' | 'playing' | 'won' | 'lost'
  disconnected: boolean
  solo: boolean
  left: number
  kills: number
  players: Player[]
  enemies: Enemy[]
  cores: Core[]
}
export interface Input {
  seq: number
  round: number
  forward: number
  right: number
  yaw: number
  pitch: number
  sprint: boolean
  dash: boolean
  power: Power | null
}
export type DamageSource = Exclude<Power, 'core'> | 'collapse' | 'wall'
export type GameEvent = Point &
  (
    | { type: 'windup' | 'cast'; player: string; power: Power; yaw: number; range: number }
    | {
        type: 'hit'
        player: string
        enemy: number
        source: DamageSource
        kill: boolean
        damage: number
        yaw: number
      }
    | { type: 'hurt'; player: string }
    | { type: 'attack'; enemy: number }
    | { type: 'dash'; player: string; yaw: number }
    | { type: 'collapse'; player: string }
  )
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function walkable(p: Point, padding = BODY) {
  return (
    Math.abs(p.x) <= HALF_X - padding &&
    Math.abs(p.z) <= HALF_Z - padding &&
    !BLOCKS.some((b) => Math.abs(p.x - b.x) < b.hx + padding && Math.abs(p.z - b.z) < b.hz + padding)
  )
}

// Segment versus expanded boxes. Parallel rays are handled without dividing by zero.
export function clear(a: Point, b: Point, padding = 0) {
  for (const box of BLOCKS) {
    let low = 0,
      high = 1
    for (const axis of ['x', 'z'] as const) {
      const along = b[axis] - a[axis]
      const extent = (axis === 'x' ? box.hx : box.hz) + padding
      const center = box[axis] - a[axis]
      if (Math.abs(along) < 1e-8) {
        if (Math.abs(center) > extent) low = 2
      } else {
        const first = (center - extent) / along
        const last = (center + extent) / along
        low = Math.max(low, Math.min(first, last))
        high = Math.min(high, Math.max(first, last))
      }
    }
    if (low <= high) return false
  }
  return true
}

export function direction(i: Input) {
  return i.yaw + Math.atan2(i.right, i.forward)
}

export function stride(p: Point, yaw: number, length: number) {
  const x = p.x + Math.sin(yaw) * length
  const z = p.z + Math.cos(yaw) * length
  if (walkable({ x, z: p.z })) p.x = x
  if (walkable({ x: p.x, z })) p.z = z
}

// A dash locks one direction for six steps. Splitting each step prevents
// tunnelling, and keeps both prediction and authoritative collision identical.
export function move(p: Motion, i?: Input) {
  if (p.dashCooldown) p.dashCooldown--
  const start = !!i?.dash && !p.dashCooldown
  if (start) {
    p.dashLeft = DASH_TICKS
    p.dashYaw = direction(i)
    p.dashCooldown = DASH_COOLDOWN
  }
  if (p.dashLeft) {
    p.dashLeft--
    for (let j = 0; j < 3; j++) stride(p, p.dashYaw, 0.24)
  } else if (i && (i.forward || i.right)) {
    stride(p, direction(i), (i.sprint ? 7.65 : 5.25) / HZ)
  }
  return start
}

export function aimPoint(p: Point, yaw: number, range: number, padding = BODY) {
  const target = { x: p.x, z: p.z }
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw)
  for (let i = 1; i <= Math.round(range * 10); i++) {
    const next = { x: p.x + (dx * i) / 10, z: p.z + (dz * i) / 10 }
    if (!walkable(next, padding) || !clear(p, next, padding - 0.001)) break
    target.x = next.x
    target.z = next.z
  }
  return target
}

export function coreTarget(p: Pick<Player, 'x' | 'z' | 'pitch' | 'yaw'>) {
  return aimPoint(p, p.yaw, Math.min(POWERS.core.range, Math.max(2, 11 - 12 * p.pitch)))
}
