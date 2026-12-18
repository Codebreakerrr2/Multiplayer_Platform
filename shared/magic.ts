import type { Position } from './game'
export const spells = {
  bolt: { windup: 32, damage: 24, radius: 1.55 },
  eruption: { windup: 47, damage: 34, radius: 2.35 },
  wall: { windup: 39, damage: 12, radius: 0.72 },
} as const
export const freezeDuration = 36
export const wallHalf = 2.65
export type SpellKind = keyof typeof spells
export interface MageSpell {
  frost?: boolean
  enemy: number
  kind: SpellKind
  from: Position
  to: Position
  yaw: number
  start: number
  release: number
  end: number
}
export function fireball(a: MageSpell, tick: number): Position {
  const u = Math.min(1, Math.max(0, (tick - a.release) / (a.end - a.release)))
  return {
    x: a.from.x + (a.to.x - a.from.x) * u,
    y:
      a.from.y +
      (a.to.y + (a.frost ? 1.06 : 0.52) - a.from.y) * u +
      Math.sin(u * Math.PI) * (a.frost ? 0.12 : 0.52),
    z: a.from.z + (a.to.z - a.from.z) * u,
  }
}
export function alongWall(a: MageSpell, offset: number) {
  return {
    x: a.to.x + Math.cos(a.yaw) * offset,
    z: a.to.z - Math.sin(a.yaw) * offset,
    passages: a.to.passages,
  }
}
