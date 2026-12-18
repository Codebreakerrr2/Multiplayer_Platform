import { randomInt } from 'node:crypto'
import { nearbyShrine, price } from '../shared/shrines'
import { HZ, type Snapshot, type Player } from '../shared/game'
import {
  cards,
  choiceSeconds,
  eligible,
  defaultSlot,
  thresholds,
  type CardId,
  type Active,
  type Progress,
  type ProgressAction,
} from '../shared/progression'
import type { CrewRole } from '../shared/crew'

export const xpFor: Record<CrewRole, number> = {
  driver: 12,
  runner: 16,
  heavy: 28,
  spitter: 30,
  frostMage: 34,
  fireMage: 34,
  hammerBoss: 125,
}
const completion = [40, 54, 76, 90, 120]
const pool = Object.keys(cards) as CardId[]
function draw(p: Progress) {
  // Roll rarity once per eligible card, including for the fallback draw.
  const allowed = pool.filter((id) => {
    if (id === 'ward' || id === 'veins' || !eligible(p, id)) return false
    if (id === 'black') return randomInt(3) === 0
    return cards[id].kind !== 'evolution' || randomInt(3) !== 0
  })
  const options: CardId[] = []
  const take = (subset: CardId[]) => {
    const candidates = subset.filter((id) => allowed.includes(id) && !options.includes(id))
    if (options.length < 3 && candidates.length) options.push(candidates[randomInt(candidates.length)])
  }
  const newPowers = allowed.filter((id) => cards[id].kind === 'unlock')
  // First choose a play style. On the second draft always offer a stronger basic skill.
  if (p.level === 2) take(['pull'])
  if (p.level === 2) take(['lightning', 'fire'])
  // Four drafts per run. Offer the missing counterpart and surface an evolution once it is legal.
  if (p.level === 3) take(['force'])
  take(['black'])
  if (p.owned.includes('black') && !p.owned.includes('pull')) take(['pull'])
  if (p.owned.includes('pull') && !p.owned.includes('fire')) take(['fire'])
  if (p.owned.includes('black')) {
    take(['eclipse'])
    take(['cinder'])
    take(['core'])
  }
  if (p.owned.includes('lightning') && !p.owned.includes('core')) take(['core'])
  else if (p.owned.includes('core') && !p.owned.includes('lightning')) take(['lightning'])
  else take(newPowers)
  if (options.length < 3) take(['tempest', 'inferno'])
  if (options.length < 3) take(['hellfire', 'spread', 'overload', 'chain'])
  while (options.length < 3 && options.length < allowed.length) take(allowed)
  for (let i = options.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[options[i], options[j]] = [options[j], options[i]]
  }
  return options
}
export function runeDraft(p: Progress, tick: number, id: number) {
  if (p.draft || p.pendingLevel) return false
  const choices = draw(p)
  if (!choices.length) return false
  // Separate tokens keep stale pickup confirmations out of regular level drafts.
  p.draft = { rune: true, level: -id, choices, ends: tick + choiceSeconds * HZ }
  return true
}
export function waveXP(player: Player, wave: number, tick: number, solo: boolean, freeLevelCards = true) {
  const levels = thresholds(solo)
  const p = player.progress!
  p.xp += completion[Math.min(5, wave) - 1]
  // Even an uncredited support player gets the first decision.
  if (wave === 1) p.xp = Math.max(levels[1], p.xp)
  if (!player.hp || p.level >= levels.length || p.xp < levels[p.level]) return
  p.level++
  if (!freeLevelCards) return
  if (p.draft) {
    p.pendingLevel = p.level
    return
  }
  const choices = draw(p)
  if (choices.length) p.draft = { level: p.level, choices, ends: tick + choiceSeconds * HZ }
}
const validSlot = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < 3
function bind(p: Progress, power: Active, slot: number) {
  const prev = p.slots.indexOf(power)
  if (prev !== -1) p.slots[prev] = p.slots[slot]
  p.slots[slot] = power
}
function pick(p: Progress, id: CardId, slot?: number) {
  if (!p.draft?.choices.includes(id) || !eligible(p, id)) return
  const card = cards[id]
  if (card.kind === 'unlock') {
    const dest = slot === undefined ? defaultSlot(p, card.power) : slot
    if (!validSlot(dest)) {
      if (slot !== undefined) return
      // Additional powers keep their direct key without replacing a combo slot.
      p.owned.push(id)
      delete p.draft
      return
    }
    // Preserve all equipped powers if a free slot still exists.
    const available = p.slots.indexOf(null)
    if (available !== -1 && p.slots[dest]) p.slots[available] = p.slots[dest]
    bind(p, card.power, dest)
  } else if (slot !== undefined) return
  p.owned.push(id)
  delete p.draft
}
export function applyProgress(p: Progress, action: ProgressAction, tick: number) {
  if (action.kind === 'pick') {
    if (!p.draft || action.level !== p.draft.level || tick >= p.draft.ends) return
    pick(p, action.card, action.slot)
  } else if (
    action.kind === 'bind' &&
    !p.draft &&
    validSlot(action.slot) &&
    p.owned.some((id) => {
      const c = cards[id]
      return c.kind === 'unlock' && c.power === action.power
    })
  ) {
    bind(p, action.power, action.slot)
  }
}
export function expireProgress(p: Progress, tick: number) {
  if (p.draft && tick >= p.draft.ends) {
    const first = p.draft.choices[0]
    pick(p, first)
  }
  if (!p.draft && p.pendingLevel) {
    const choices = draw(p)
    if (choices.length) p.draft = { level: p.pendingLevel, choices, ends: tick + choiceSeconds * HZ }
    delete p.pendingLevel
  }
}

export function buyPower(s: Snapshot, p: Player, id: CardId) {
  const w = p.wallet,
    b = p.progress
  if (
    !s.run ||
    s.practice ||
    s.phase !== 'playing' ||
    s.run.bus?.departure ||
    !w ||
    !b ||
    p.frozenTicks ||
    !p.grounded ||
    p.downed
  )
    return false
  const site = nearbyShrine(p, s.run.wave)
  if (!site?.stock.includes(id) || !eligible(b, id) || w.marks < price(id)) return false
  const card = cards[id]
  if (card.kind === 'unlock') {
    const slot = defaultSlot(b, card.power)
    if (slot >= 0) bind(b, card.power, slot)
  }
  b.owned.push(id)
  w.marks -= price(id)
  return true
}
