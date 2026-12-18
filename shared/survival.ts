import { winterStations, fixtures, passages, doors, platform, type Passage } from './valley'
import { HZ, type Player, type Point, type Gun } from './game'
import type { CrewRole } from './crew'

export const gateX = 48
export const openingTicks = 30
export const services = {
  ammo: { ...fixtures.ammo, price: 250, name: 'Munitionsdepot' },
  generator: { ...fixtures.generator, price: 0, name: 'Generator' },
  forge: { ...fixtures.forge, price: 1350, name: 'Runenschmiede' },
  fence: { ...fixtures.fence, price: 350, name: 'Stromfalle' },
  bell: { ...fixtures.bell, price: 0, name: 'Richterglocke' },
} as const
export type Service = keyof typeof services
export const reserves: Record<Gun, number> = { mg: 160, pistol: 60, rifle: 90, shotgun: 35 }
export const arcZone = { x: 125.5, z: platform - 4, radius: 8, duration: 6, cooldown: 22 }
export const trialSeconds = 42,
  trialReward = 900
export const offers = {
  ...services,
  shotgun: { x: 36, z: platform + 2.35, price: 700, name: 'Schrotflinte' },
  mg: { x: 36, z: platform + 2.35, price: 1500, name: 'Maschinengewehr' },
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
  runes?: Partial<Record<Gun, true>>
  refills?: number
  xpRemainder?: number
}
export const budgets = [30, 60, 120, 240, 480]
export interface Run {
  freeLevelCards?: boolean
  bus?: { arrival: number; departure?: number }
  loot?: import('./game').Loot[]
  drops?: number
  tempest?: { at: number; x: number; z: number; remaining: number; group: number }
  bountyUntil?: number
  director?: {
    budget: number
    spawned: number
    spawning?: number
    active?: number
    alive: number
    defeated: number
    queued: number
    cap: number
    next: number
    start: number
    interval: number
  }
  wave: number
  started: number
  nextWave: number
  unlocked?: Partial<Record<Passage, number>>
  opened: number
  powered?: boolean
  arc?: { owner: string; start: number }
  trial?: { status: 'active' | 'won' | 'failed'; end: number; boss: number }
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
    'fireMage',
  ],
  ['driver', 'runner', 'driver', 'fireMage', 'runner', 'driver', 'heavy', 'driver', 'hammerBoss'],
]
export const rewards: Record<CrewRole, number> = {
  driver: 100,
  runner: 130,
  heavy: 220,
  spitter: 160,
  frostMage: 220,
  fireMage: 220,
  hammerBoss: 1500,
}
export function isDoor(id: Offer): id is Passage {
  return Object.hasOwn(passages, id)
}
export function isService(id: Offer): id is Service {
  return Object.hasOwn(services, id)
}
export function atService(p: Point) {
  return (Object.keys(services) as Service[]).find((id) => nearby(p, id))
}
export function serviceBlock(run: Run, p: Player, id: Service, tick: number) {
  const gun = p.weapon
  switch (id) {
    case 'ammo':
      return gun === 'katana'
        ? 'Schusswaffe ziehen'
        : p.ammo[gun].reserve >= reserves[gun]
          ? 'Vorrat voll'
          : ''
    case 'generator':
      return run.powered ? 'Generator aktiv' : ''
    case 'forge':
      return !run.powered
        ? 'Zuerst Generator starten'
        : gun === 'katana'
          ? 'Schusswaffe ziehen'
          : p.wallet?.runes?.[gun]
            ? 'Rune bereits aktiv'
            : ''
    case 'fence': {
      if (!run.powered) return 'Zuerst Generator starten'
      const age = run.arc ? (tick - run.arc.start) / HZ : Infinity
      return age < arcZone.duration
        ? 'Stromfalle aktiv'
        : age < arcZone.cooldown
          ? 'Bereit in ' + Math.ceil(arcZone.cooldown - age) + ' s'
          : ''
    }
    case 'bell':
      return run.trial
        ? run.trial.status === 'won'
          ? 'Prüfung bestanden'
          : run.trial.status === 'failed'
            ? 'Prüfung abgelaufen'
            : 'Prüfung läuft'
        : run.wave >= 5
          ? 'Nur vor Welle 5'
          : ''
  }
}
export function available(run: Run, p: Player, id: Offer, tick = 0) {
  if (isService(id)) return !serviceBlock(run, p, id, tick)
  if (isDoor(id)) return !run.unlocked?.[id]
  return id === 'heart' ? !p.wallet?.heart : p.wallet?.gun !== id
}
export function winterStation(id: Offer) {
  if (id === 'rifle' || id === 'mg') return winterStations.shotgun
  return Object.hasOwn(winterStations, id) ? winterStations[id as keyof typeof winterStations] : undefined
}
export function nearby(p: Point, id: Offer) {
  const o = p.x < -150 ? winterStation(id) : offers[id]
  if (!o) return false
  const x = Math.abs(p.x - o.x),
    z = Math.abs(p.z - o.z)
  if ('alongX' in o) return o.alongX ? x <= 4.3 && z < 4 : z <= 4.3 && x < 4
  return Math.hypot(x, z) <= 3.65
}
export function atGate(p: Point) {
  return doors.find((g) => nearby(p, g.id))
}
