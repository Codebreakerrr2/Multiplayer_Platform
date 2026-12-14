// Distances in metres, all simulation timers in fixed server ticks.
export const HZ = 30
export const MAG = 18
export const RELOAD = 45
export const FIRE_INTERVAL = 5
export const COOLDOWN = 14 * HZ
export const COST = 40
export const DURATION = 3 * HZ
export const RADIUS = 5
export const MAX_TARGETS = 8
export const EYE = 1.6
export const HALF_X = 18
export const HALF_Z = 11
export const BODY = 0.4
export const BLOCKS = [
  { x: 0, z: 0, hx: 6, hz: 3 },
  { x: 11, z: -4, hx: 0.65, hz: 2.8 },
  { x: 15.5, z: 0.5, hx: 2.5, hz: 0.6 },
]

export type Point = { x: number; z: number }
export interface Player extends Point {
  id: string
  yaw: number
  pitch: number
  hp: number
  energy: number
  ammo: number
  reload: number
  cooldown: number
  ack: number
  ready: boolean
}
export interface Enemy extends Point {
  id: number
  yaw: number
  hp: number
  attacking: boolean
  pulled: boolean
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
  remaining: number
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
  fire: boolean
  reload: boolean
  cast: boolean
}
export type GameEvent =
  | { type: 'shot'; player: string }
  | { type: 'hit'; player: string; enemy: number; x: number; y: number; z: number; kill: boolean }
  | { type: 'hurt'; player: string }
  | { type: 'cast'; player: string }
  | { type: 'reload'; player: string }

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export function walkable(p: Point, padding = BODY) {
  return Math.abs(p.x) <= HALF_X - padding && Math.abs(p.z) <= HALF_Z - padding &&
    !BLOCKS.some(b => Math.abs(p.x - b.x) < b.hx + padding && Math.abs(p.z - b.z) < b.hz + padding)
}

// Segment versus expanded boxes. Parallel rays are handled without dividing by zero.
export function clear(a: Point, b: Point, padding = 0) {
  for (const box of BLOCKS) {
    let low = 0, high = 1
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

export function move(p: Point, i: Input, speed = i.sprint ? 7.5 : 4.7) {
  const scale = speed / HZ / Math.max(1, Math.hypot(i.forward, i.right))
  const s = Math.sin(i.yaw), c = Math.cos(i.yaw)
  const x = p.x + (i.forward * s + i.right * c) * scale
  const z = p.z + (i.forward * c - i.right * s) * scale
  if (walkable({ x, z: p.z })) p.x = x
  if (walkable({ x: p.x, z })) p.z = z
}

// Aim down for a shorter throw. Level views reach at most 12 m.
// Scan from the player so a valid destination cannot skip over the kiosk.
export function coreTarget(p: Pick<Player, 'x' | 'z' | 'yaw' | 'pitch'>): Point {
  const range = p.pitch <= 0 ? 12 : Math.min(12, EYE / Math.tan(p.pitch))
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw)
  let target = { x: p.x, z: p.z }
  for (let d = 0.1; d <= range + 1e-6; d += 0.1) {
    const next = { x: p.x + s * d, z: p.z + c * d }
    if (!walkable(next) || !clear(p, next, BODY - 0.001)) break
    target = next
  }
  return target
}
