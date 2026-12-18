import { HZ, type Player } from './game'
import { platform, stopX, frostX } from './valley'
import type { Run } from './survival'
export function onBoard(p: Player) {
  return !!p.hp && p.grounded && p.x < stopX + 4.4 && p.x > stopX - 5 && Math.abs(p.z - platform) < 0.72
}
export function busX(bus: NonNullable<Run['bus']>, tick: number) {
  const smooth = (v: number) => {
    const u = Math.max(0, Math.min(1, v))
    return u * u * (3 - 2 * u)
  }
  return bus.departure
    ? stopX + (frostX + 25 - stopX) * smooth((tick - bus.departure) / (16 * HZ))
    : stopX - 42 * (1 - smooth(((tick - bus.arrival) / HZ - 1) / 4))
}
