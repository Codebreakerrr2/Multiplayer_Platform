import { cards, eligible, type CardId, type Progress } from './progression'
import type { Player } from './game'

export const orders = {
  fire: ['Lavabrunnen', '#ff8840'],
  black: ['Schwarze Flamme', '#ff4842'],
  core: ['Sternentor', '#a49fff'],
  pull: ['Gezeitenstrudel', '#42ffe0'],
  lightning: ['Blitzturm', '#60cdff'],
  blood: ['Blutkelch', '#ff345e'],
  cut: ['Spalttor', '#d095ff'],
  push: ['Stoßaltar', '#ffc46b'],
  blade: ['Klingenaltar', '#ffe59e'],
  bolt: ['Lebensquelle', '#a4ff91'],
  dash: ['Windschrein', '#a8f4ff'],
} as const
export type Order = keyof typeof orders
export interface Shrine {
  order: Order
  x: number
  z: number
  stock: CardId[]
  fort: boolean
}
function site(order: Order, x: number, z: number, ...stock: CardId[]): Shrine {
  return { order, x, z, stock, fort: x < -150 }
}
const flame: CardId[] = ['fire', 'ward', 'hellfire', 'spread', 'inferno']
const ash: CardId[] = ['black', 'cinder', 'eclipse']
const sky: CardId[] = ['lightning', 'chain', 'overload', 'tempest']
export const shrines = [
  site('fire', 12, -53, ...flame),
  site('pull', 31, -73, 'pull', 'reach'),
  site('black', 21, -121, ...ash),
  site('core', 98, -66, 'core', 'orbit'),
  site('lightning', 132, -70, ...sky),
  site('blood', 158, -102, 'blood', 'veins'),
  site('push', 64, -96, 'force'),
  site('blade', 89, -113, 'blade', 'guardian'),
  site('bolt', -7, -129, 'flow'),
  site('dash', 167, -129, 'haste'),
  site('cut', -260, -44, 'cut', 'rift'),
  site('fire', -322, -114, ...flame),
  site('black', -330, -134, ...ash),
  site('core', -391, -55, 'core', 'orbit'),
  site('lightning', -412, -122, ...sky),
  site('blood', -417, -78, 'blood', 'veins'),
  site('pull', -269, -130, 'pull', 'reach'),
  site('push', -375, -81, 'force'),
  site('blade', -304, -85, 'blade', 'guardian'),
  site('bolt', -243, -114, 'flow'),
  site('dash', -312, -56, 'haste'),
]
export const shrineBlocks = (fort: boolean) =>
  shrines.filter((s) => s.fort === fort).map(({ x, z }) => ({ x, z, hx: 1.04, hz: 1.04, height: 1.25 }))
export function nearbyShrine(p: Player, wave: number) {
  if (!p.hp || !p.wallet || !p.progress || p.progress.draft || p.y > 1.3) return
  return shrines.find((s) => s.fort === wave >= 6 && Math.hypot(s.x - p.x, s.z - p.z) <= 3.95)
}
export function firstCard(site: Shrine, build: Progress) {
  return (
    site.stock.find((id) => eligible(build, id)) ??
    site.stock.find((id) => !build.owned.includes(id)) ??
    site.stock[0]
  )
}
export function price(id: CardId) {
  if (id === 'core' || id === 'black' || id === 'cut') return 1450
  return { unlock: 850, passive: 750, upgrade: 950, evolution: 1250 }[cards[id].kind]
}
