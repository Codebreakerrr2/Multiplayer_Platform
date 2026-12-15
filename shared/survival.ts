import type { Player, Point, Gun } from './game'
import type { CrewRole } from './crew'

export const gateX = 48
export const openingTicks = 30
export const offers = {
  shotgun: { x: 36, z: 2.35, price: 700, name: 'Schrotflinte' },
  rifle: { x: 36, z: 2.35, price: 1100, name: 'Sturmgewehr' },
  gate: { x: gateX, z: 0, price: 950, name: 'Altstadttor' },
  heart: { x: 57, z: 2.35, price: 1200, name: 'Titanherz' },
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
export function available(run: Run, p: Player, id: Offer) {
  return id === 'gate'
    ? !run.opened
    : id === 'heart'
      ? !!run.opened && !p.wallet?.heart
      : p.wallet?.gun !== id
}
export function nearby(p: Point, id: Offer) {
  const o = offers[id]
  return Math.hypot(p.x - o.x, p.z - o.z) <= (id === 'gate' ? 4.3 : 3.65)
}
