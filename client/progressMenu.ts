import { HZ, type Player, type Snapshot } from '../shared/game'
import {
  bindings,
  directKeys,
  cards,
  choiceSeconds,
  defaultSlot,
  type Active,
  type CardId,
  type Progress,
  type ProgressAction,
} from '../shared/progression'
import type { Controls } from './input'
import { icon } from './icons'
import { closeMap } from './valleyMap'
import './powers.css'

const tones = {
  blood: '#ff3046',
  black: '#d886ff',
  fire: '#ff8a4c',
  lightning: '#91bcff',
  pull: '#68e0ce',
  core: '#a8bcff',
  cut: '#dbacff',
  push: '#ffac71',
  bolt: '#f9ce82',
  dash: '#f9ce82',
  blade: '#f9ce82',
}
const categories = { evolution: 'Evolution', unlock: 'Neue Kraft', upgrade: 'Verstärkung', passive: 'Passiv' }
export function art(id: CardId) {
  const { icon: glyph } = cards[id]
  const strokes = Array.from({ length: 24 }, (_, j) => {
    const length = j % 6 === 0 ? 18 : j % 2 ? 4 : 9
    return '<path transform="rotate(' + j * 15 + ' 100 80)" d="M100 18v' + length + '"/>'
  }).join('')
  return `<span class="sigil"><svg viewBox="0 0 200 160" fill="none" stroke="currentColor" aria-hidden="true">
 <circle cx="100" cy="80" r="52" stroke-opacity=".4"/><circle cx="100" cy="80" r="63" stroke-dasharray="36 9 2 4" stroke-opacity=".45"/>
 <path d="M26 80L100 6l74 74-74 74z" opacity=".42"/><g opacity=".78">${strokes}</g>
 <path d="M6 80h25m138 0h25M100 1v12m0 134v12"/><path d="M100 33l47 47-47 47-47-47z" fill="#121720" stroke-width="1.5"/>
 </svg>${icon(glyph)}</span>`
}
function card(id: CardId, index: number, p: Progress) {
  const data = cards[id]
  let detail = data.kind === 'passive' ? 'Immer aktiv' : 'Sofort wirksam'
  if (data.kind === 'unlock') {
    const slot = defaultSlot(p, data.power)
    detail = slot < 0 ? 'Platz ersetzen' : 'Platz ' + (slot + 1) + '   ·   ' + bindings[slot]
  }
  return `<button class="powerCard" data-card="${id}" data-index="${index}" style="--shine:${tones[data.icon]}">
 <span class="kind"><kbd>${index + 1}</kbd>${id === 'black' || data.kind === 'evolution' ? 'Seltene Evolution' : categories[data.kind]}</span>
 ${art(id)}
 <strong>${data.name}</strong><span class="effect">${data.effect}</span><span class="bind">${detail}</span></button>`
}
export class ProgressMenu {
  private panel = document.getElementById('powers')!
  private build?: Progress
  private mode: 'draft' | 'layout' | null = null
  private source?: Active
  private replace?: CardId
  private waiting = false
  private acceptAfter = 0
  private wasActive = false
  constructor(private controls: Controls) {
    this.panel.addEventListener('contextmenu', (e) => e.preventDefault())
    this.panel.addEventListener('click', (e) => {
      const target = (e.target as Element).closest('button')
      if (!target) return
      if (target.hasAttribute('data-close')) this.close(true)
      else if (target.dataset.reserve && this.mode === 'layout' && !this.waiting) {
        this.source = target.dataset.reserve as Active
        this.render()
      } else this.choose(Number(target.dataset.index))
    })
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.build || e.repeat) return
        if (e.code === 'KeyK' && this.mode !== 'draft') {
          if (this.mode === 'layout') this.close(true)
          else if (controls.active) this.open('layout')
          return
        }
        if (!this.mode) return
        if (e.code === 'Escape' && this.mode === 'layout') {
          this.close(true)
          return
        }
        if (/^Digit[123]$/.test(e.code)) {
          e.preventDefault()
          e.stopImmediatePropagation()
          this.choose(Number(e.code.slice(-1)) - 1)
        }
      },
      true,
    )
  }
  reset() {
    this.controls.layout = this.build = undefined
    this.controls.decision = undefined
    this.controls.modal = false
    this.panel.hidden = true
    this.mode = null
    this.waiting = false
  }
  private open(mode: 'draft' | 'layout') {
    closeMap()
    if (!this.mode) this.wasActive = this.controls.active
    this.acceptAfter = performance.now() + (mode === 'draft' ? 450 : 0)
    this.mode = mode
    this.waiting = false
    this.source = this.replace = undefined
    this.controls.modal = true
    this.controls.release()
    this.panel.hidden = false
    this.render()
  }
  private close(gesture: boolean) {
    this.controls.guardClick()
    this.mode = null
    this.panel.hidden = true
    this.controls.modal = false
    if (gesture && !this.controls.active) void this.controls.capture()
    else if (this.wasActive && !this.waiting) this.controls.resumeDrag()
    this.waiting = false
  }
  private submit(action: ProgressAction) {
    this.waiting = true
    this.controls.decision = action
    this.panel.classList.add('pending')
    // Only an explicit user gesture can re-acquire pointer lock. Stay input-muted until acknowledged.
    void this.controls.capture()
  }
  private choose(index: number) {
    const p = this.build
    if (!p || performance.now() < this.acceptAfter || this.waiting || index < 0 || index >= 3) return
    if (this.mode === 'draft' && p.draft) {
      const id = this.replace ?? p.draft.choices[index]
      const data = cards[id]
      if (!this.replace && data.kind === 'unlock' && defaultSlot(p, data.power) < 0) {
        this.replace = id
        this.render()
        return
      }
      this.submit({ kind: 'pick', level: p.draft.level, card: id, slot: this.replace ? index : undefined })
    } else if (this.mode === 'layout') {
      if (this.source === undefined) {
        if (p.slots[index]) {
          this.source = p.slots[index]!
          this.render()
        }
        return
      }
      if (p.slots[index] === this.source) {
        this.source = undefined
        this.render()
        return
      }
      const power = this.source
      if (power) this.submit({ kind: 'bind', power, slot: index })
    }
  }
  private render() {
    const p = this.build!,
      draft = this.mode === 'draft',
      slots = !draft || this.replace
    this.panel.classList.remove('pending')
    const title = this.replace
      ? 'Welche Kraft weicht?'
      : draft
        ? 'Wähle deine Kraft'
        : this.source === undefined
          ? 'Wähle eine Kraft'
          : 'Wähle den Zielplatz'
    const choices = slots
      ? bindings
          .map((key, i) => {
            const power = p.slots[i]
            return `<button class="powerCard slotCard" data-index="${i}" style="--shine:${power ? tones[power] : '#a8a6a4'}" aria-pressed="${this.source === power}" ${!power && this.source === undefined && !this.replace ? 'disabled' : ''}>
   <span class="kind"><kbd>${i + 1}</kbd>Platz ${i + 1} · ${key}</span>
   ${power ? art(power) : '<span class="sigil emptySlot">+</span>'}<strong>${power ? cards[power].name : 'Frei'}</strong>
   <span class="bind">${this.source === power ? 'Ausgewählt' : this.source === undefined ? 'Zuweisung' : power ? 'Tauschen' : 'Hier ablegen'}</span></button>`
          })
          .join('')
      : p.draft!.choices.map((id, i) => card(id, i, p)).join('')
    this.panel.innerHTML = `<section class="powerSheet">
  <div class="powerKicker">${draft ? (p.draft?.rune ? 'Runensplitter' : 'Levelaufstieg') : 'Kräfte'} &nbsp; / &nbsp; Stufe ${p.level}</div>
  <h2 id="powerTitle">${title}</h2><div class="powerCards">${choices}</div>
  ${
    draft
      ? `<div class="pickClock"><i></i></div><div class="powerFoot"><span>Klick oder Taste 1 – 3</span><span>Automatisch &nbsp; · &nbsp; <b>${cards[p.draft!.choices[0]].name}</b> in <b id="pickTime"></b></span></div>`
      : `<div class="reserve">${p.owned
          .map((id) => cards[id])
          .filter((c) => c.kind === 'unlock' && !p.slots.includes(c.power))
          .map((c) =>
            c.kind === 'unlock'
              ? `<button data-reserve="${c.power}" aria-pressed="${this.source === c.power}">[${directKeys[c.power]}] · ${c.name}</button>`
              : '',
          )
          .join('')}</div><div class="powerFoot"><span>F · Almighty Push &nbsp; / &nbsp; ${
          p.owned
            .filter((id) => cards[id].kind !== 'unlock')
            .map((id) => cards[id].name)
            .join(' · ') || 'Noch keine Verbesserungen'
        }</span>
   <button data-close>Zurück &nbsp; [K]</button></div><p>Die Welle läuft weiter.</p>`
  }
  </section>`
  }
  update(state: Snapshot, me: Player) {
    const before = this.build
    this.controls.layout = me.progress
    this.controls.practice = !!state.practice
    this.build = me.hp && !state.practice ? me.progress : undefined
    const p = this.build
    if (p?.draft) {
      if (this.mode !== 'draft' || before?.draft?.level !== p.draft.level) this.open('draft')
      const left = Math.max(0, (p.draft.ends - state.tick) / HZ)
      this.panel.querySelector<HTMLElement>('.pickClock i')!.style.transform =
        'scaleX(' + left / choiceSeconds + ')'
      document.getElementById('pickTime')!.textContent = Math.ceil(left) + ' s'
    } else if (
      this.mode === 'draft' ||
      (this.mode === 'layout' && (!p || before?.slots.some((v, i) => v !== p.slots[i])))
    )
      this.close(false)
  }
}
