import { passages, doors, platform, type Passage } from './valley'
import type { Player, Point, Gun } from './game'
import type { CrewRole } from './crew'

export const gateX = 48
export const openingTicks = 30
export const offers = {
  shotgun: { x: 36, z: platform + 2.35, price: 700, name: 'Schrotflinte' },
  rifle: { x: 36, z: platform + 2.35, price: 1100, name: 'Sturmgewehr' },
  ...passages,
  heart: { x: 72, z: platform + 3.8, price: 1200, name: 'Titanherz' },
} as const
export type Offer = keyof typeof offers
export interface Wallet {
  marks: number
  earned: number
  gun: Gun
  heart: boolean
}
export interface Run {
  wave: number
  started: number
  nextWave: number
  unlocked?: Partial<Record<Passage, number>>
  opened: number
}
export const waves: readonly (readonly CrewRole[])[] = [
  ['driver', 'driver', 'driver', 'driver', 'driver', 'driver'],
  ['driver', 'driver', 'runner', 'driver', 'driver', 'runner', 'driver', 'driver'],
  ['driver', 'runner', 'driver', 'heavy', 'driver', 'runner', 'driver', 'spitter', 'driver'],
  [
    'heavy',
    'driver',
    'runner',
    'driver',
    'driver',
    'runner',
    'heavy',
    'driver',
    'runner',
    'spitter',
    'driver',
  ],
  ['driver', 'runner', 'driver', 'driver', 'runner', 'driver', 'heavy', 'driver', 'hammerBoss'],
]
export const rewards: Record<CrewRole, number> = {
  driver: 100,
  runner: 130,
  heavy: 220,
  spitter: 160,
  hammerBoss: 1500,
}
export function isDoor(id: Offer): id is Passage {
  return Object.hasOwn(passages, id)
}
export function available(run: Run, p: Player, id: Offer) {
  if (isDoor(id)) return !run.unlocked?.[id]
  return id === 'heart' ? !p.wallet?.heart : p.wallet?.gun !== id
}
export function nearby(p: Point, id: Offer) {
  const o = offers[id]
  const x = Math.abs(p.x - o.x),
    z = Math.abs(p.z - o.z)
  if ('alongX' in o) return o.alongX ? x <= 4.3 && z < 4 : z <= 4.3 && x < 4
  return Math.hypot(x, z) <= 3.65
}
export function atGate(p: Point) {
  return doors.find((g) => nearby(p, g.id))
}
