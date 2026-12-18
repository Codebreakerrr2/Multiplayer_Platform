import type { Player, Snapshot } from '../shared/game'
import {
  cards,
  eligible,
  defaultSlot,
  bindings,
  directKeys,
  powerKey,
  type CardId,
} from '../shared/progression'
import { price, orders, nearbyShrine, firstCard, type Shrine } from '../shared/shrines'
import { art } from './progressMenu'
import './shrine.css'

let current: Shrine | undefined
let selected: CardId | undefined
let purchase = '',
  until = 0
let owned = 0
let shown: CardId | undefined
let key = ''
const panel = document.createElement('aside')
panel.id = 'shrineCard'
panel.hidden = true
window.addEventListener('keydown', (e) => {
  if (
    e.code !== 'KeyV' ||
    e.repeat ||
    panel.hidden ||
    !current ||
    !selected ||
    document.querySelector('#powers:not([hidden])')
  )
    return
  selected = current.stock[(current.stock.indexOf(selected) + 1) % current.stock.length]
  until = 0
})
export function selectedPower(p: Player, s: Snapshot) {
  if (!s.run || s.practice || !current || panel.hidden || nearbyShrine(p, s.run.wave) !== current) return
  return shown
}
export function shrineCard(s: Snapshot, p: Player, hud: HTMLElement) {
  if (!panel.parentElement) hud.append(panel)
  const site = s.practice || s.run?.bus?.departure ? undefined : nearbyShrine(p, s.run!.wave)
  const build = p.progress!
  if (!site) {
    panel.hidden = true
    current = undefined
    key = ''
    return
  }
  if (site !== current || !selected) {
    selected = firstCard(site, build)
    current = site
    until = 0
  } else if (build.owned.length > owned && build.owned.includes(selected)) {
    const bought = cards[selected]
    purchase = bought.name + (bought.kind === 'unlock' ? ' · ' + powerKey(build, bought.power) : '')
    until = s.tick + 52
    selected = firstCard(site, build)
  }
  owned = build.owned.length
  shown = selected
  const id = selected,
    data = cards[id],
    cost = price(id),
    balance = p.wallet!.marks
  const paid = build.owned.includes(id),
    ready = eligible(build, id)
  const [name, color] = orders[site.order]
  const last = s.tick < until ? purchase : ''
  const next = [name, id, owned, build.slots.join(), balance, last, p.grounded, p.frozenTicks ? 1 : 0].join(
    '/',
  )
  if (key === next) return
  key = next
  const missing = (data.requires as readonly CardId[])
    .filter((req) => !build.owned.includes(req))
    .map((req) => cards[req].name)
  const slot = data.kind === 'unlock' ? defaultSlot(build, data.power) : -1
  const hint = paid
    ? data.kind === 'unlock'
      ? 'Taste ' + powerKey(build, data.power)
      : 'Bereits freigeschaltet'
    : !ready
      ? 'Benötigt ' + missing.join(' + ')
      : balance < cost
        ? 'Es fehlen ' + (cost - balance) + ' ◆'
        : !p.grounded || p.frozenTicks
          ? 'Am Boden kaufen'
          : '<kbd>G</kbd> Kaufen'
  const detail =
    data.kind === 'unlock'
      ? slot < 0
        ? 'Direkt auf ' + directKeys[data.power]
        : 'Aktiv auf ' + bindings[slot]
      : data.kind === 'passive'
        ? 'Passiv'
        : data.kind === 'evolution'
          ? 'Evolution'
          : 'Verbesserung'
  panel.style.setProperty('--shine', color)
  panel.hidden = false
  panel.innerHTML = `<header>${name} <span>${site.stock.indexOf(id) + 1} / ${site.stock.length}</span></header>
 ${art(id)}
 <small>${paid ? 'Im Besitz' : detail}</small>
 <strong>${data.name}</strong><p>${data.effect}</p>
 <footer><b>${paid ? '✓' : cost + ' ◆'}</b><span>${hint}</span></footer>
 ${site.stock.length > 1 ? '<div><kbd>V</kbd> Nächste Karte</div>' : ''}
 ${last ? '<em>✓ ' + last + '</em>' : ''}`
}
