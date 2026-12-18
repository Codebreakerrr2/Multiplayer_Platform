import { randomInt } from 'node:crypto'
import {
  HZ,
  clear,
  walkable,
  groundAt,
  distance,
  type Player,
  type Snapshot,
  type Enemy,
  type LootKind,
} from '../shared/game'
import { reserves } from '../shared/survival'
import { runeDraft } from './progression'

export const dropRules = {
  chance: [0.15, 0.11, 0.08, 0.055, 0.04],
  limit: [6, 8, 12, 16, 22],
  weights: { heal: 42, ammo: 36, spark: 17, rune: 5 },
  visible: 6,
  lifetime: 18 * HZ,
}
export function rollLoot(wave: number, roll: number) {
  const chance = dropRules.chance[Math.min(5, wave) - 1]
  if (roll >= chance) return
  let n = (roll / chance) * Object.values(dropRules.weights).reduce((a, b) => a + b, 0)
  for (const kind of Object.keys(dropRules.weights) as LootKind[]) {
    n -= dropRules.weights[kind]
    if (n < 0) return kind
  }
}
export function dropLoot(s: Snapshot, e: Enemy, roll = randomInt(1000000) / 1000000) {
  const r = s.run!
  const items = (r.loot ??= [])
  if (items.length >= dropRules.visible || (r.drops ?? 0) >= dropRules.limit[Math.min(5, r.wave) - 1]) return
  const kind = rollLoot(r.wave, roll)
  if (!kind) return
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4,
      radius = i === 0 ? 0 : i <= 8 ? 0.74 : 1.42
    const q = { x: e.x + Math.sin(a) * radius, z: e.z + Math.cos(a) * radius, passages: e.passages }
    if (!walkable(q, 0.48) || !clear(e, q) || items.some((m) => distance(m, q) < 0.78)) continue
    items.push({
      id: e.id,
      kind,
      x: q.x,
      y: groundAt(q.x, q.z),
      z: q.z,
      expires: s.tick + dropRules.lifetime,
    })
    r.drops = (r.drops ?? 0) + 1
    return
  }
}
export function heal(p: Player, tick: number, amount = 150) {
  const cap = p.wallet?.heart ? 150 : 100
  if (!p.hp || p.hp >= cap) return false
  p.hp = Math.min(cap, p.hp + amount)
  p.healedAt = tick
  return true
}
function take(p: Player, kind: LootKind, tick: number, id: number) {
  switch (kind) {
    case 'heal':
      return heal(p, tick, 50)
    case 'ammo': {
      const g = p.weapon
      if (g === 'katana' || p.ammo[g].reserve >= reserves[g]) return false
      p.ammo[g].reserve = reserves[g]
      return true
    }
    case 'spark':
      if (p.energy >= 100 && !Object.values(p.cooldowns).some(Boolean)) return false
      p.energy = 100
      for (const key of Object.keys(p.cooldowns) as (keyof Player['cooldowns'])[]) p.cooldowns[key] = 0
      return true
    case 'rune':
      return runeDraft(p.progress!, tick, id)
  }
}
export function collectLoot(s: Snapshot) {
  const r = s.run!
  if (!r.loot?.length) return
  r.loot = r.loot.filter((item) => {
    if (s.tick >= item.expires) return false
    for (const p of s.players) {
      if (
        !p.hp ||
        p.progress?.draft ||
        distance(p, item) > 1.38 ||
        Math.abs(p.y - item.y) > 1.5 ||
        !clear(p, item) ||
        (p.pickup && s.tick - p.pickup.tick < 6)
      )
        continue
      if (take(p, item.kind, s.tick, item.id)) {
        p.pickup = { id: item.id, tick: s.tick, kind: item.kind }
        return false
      }
    }
    return true
  })
}
