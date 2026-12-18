import { pilot, armoryIcon } from './combatIcons'
import { uniforms } from './team'
import {
  directKeys,
  unlocked,
  vortexReady,
  bindings,
  thresholds,
  type Active,
  preferred,
} from '../shared/progression'
import { runHud } from './runHud'
import {
  canRevive,
  reviveTicks,
  rageRules,
  guns,
  vortex,
  drills,
  HZ,
  POWERS,
  type Snapshot,
  type Player,
  type Power,
} from '../shared/game'
import { icon } from './icons'
import './hud.css'
import './combatHud.css'

export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}

const keys = {
  blood: 'Q',
  black: 'Q',
  fire: 'E',
  lightning: 'Q',
  pull: 'RMT',
  push: 'F',
  core: 'Q',
  cut: 'E',
  dash: 'Strg',
}
type Ability = Power | 'dash'
const slots = Object.keys(keys) as Ability[]
const quick = document.createElement('div')
quick.id = 'quickPowers'
el('powerXp').append(quick)
function seatColors(node: HTMLElement, seat: number) {
  node.style.setProperty('--scarf', '#' + uniforms[seat].scarf.toString(16).padStart(6, '0'))
  node.style.setProperty('--hair', seat % 2 ? '#a6958a' : '#171724')
  node.style.setProperty('--sheen', seat % 2 ? '#f0d9bb' : '#354461')
}
el('portrait').innerHTML = pilot
el('skills').innerHTML = slots
  .map(
    (k) =>
      `<div id="skill-${k}" class="skill"><div class="glyph">${icon(k)}</div>
  <div><b>${k === 'dash' ? 'Dash' : POWERS[k].label}</b><small id="cooldown-${k}"></small></div>
  <kbd>${keys[k]}</kbd></div>`,
  )
  .join('')

function display(id: string, text: string) {
  const node = el(id)
  if (node.textContent !== text) node.textContent = text
}

const teammateRows = uniforms.map(({ accent }, seat) => {
  const row = document.createElement('div')
  row.style.setProperty('--bar', accent)
  seatColors(row, seat)
  row.innerHTML =
    pilot +
    '<b>S' +
    (seat + 1) +
    '</b><meter aria-label="Lebenspunkte Spieler ' +
    (seat + 1) +
    '"></meter><span></span>'
  el('ally').append(row)
  return { row, meter: row.querySelector('meter')!, value: row.querySelector('span')! }
})
let rageNoticeUntil: number | undefined

export function updateHud(state: Snapshot, me: Player, watching: Player) {
  el('hud').classList.toggle('spectate', me.hp <= 0)
  const help =
    state.players.find((p) => p.revival?.by === me.id) ?? state.players.find((p) => canRevive(me, p))
  const fallen = state.players.find((p) => p.downed && p.id !== me.id)
  const watch = el('watch')
  watch.hidden = !!me.hp && !fallen && !me.frozenTicks
  const saving = me.downed ? me.revival : help?.revival
  const percent = saving ? Math.min(100, Math.floor((saving.ticks * 100) / reviveTicks)) : 0
  if (me.frozenTicks) display('watch', '❄  EINGEFROREN   ·   ' + (me.frozenTicks / HZ).toFixed(1) + ' s')
  else if (me.downed)
    display(
      'watch',
      saving
        ? 'S' +
            ((state.players.find((p) => p.id === saving.by)?.seat ?? 0) + 1) +
            ' hilft dir · ' +
            percent +
            ' %'
        : 'Am Boden · Mit WASD zum Team kriechen',
    )
  else if (help)
    display(
      'watch',
      saving && saving.by !== me.id
        ? 'Wiederbelebung läuft · ' + percent + ' %'
        : '[T] halten · S' + (help.seat + 1) + ' wiederbeleben · ' + percent + ' %',
    )
  else if (fallen)
    display(
      'watch',
      '✚ S' +
        (fallen.seat + 1) +
        ' am Boden · ' +
        Math.round(Math.hypot(me.x - fallen.x, me.z - fallen.z)) +
        ' m · [T] helfen',
    )

  runHud(state, me)
  const meter = el('rage')
  meter.hidden = !me.hp || !state.run
  const active = me.rageTicks ?? 0,
    kills = me.rageKills ?? 0
  const ready = !!state.run && !active && kills === rageRules.kills
  const available =
    ready && me.hp > 0 && !me.downed && !me.frozenTicks && !me.progress?.draft && !state.run?.bus?.departure
  if (!ready) rageNoticeUntil = undefined
  if (available) rageNoticeUntil ??= state.tick + 2 * HZ
  el('ragePrompt').hidden = !available || state.tick >= (rageNoticeUntil ?? 0)
  meter.classList.toggle('ready', ready)
  const left = active ? active / rageRules.duration : kills / rageRules.kills
  meter.classList.toggle('active', active > 0)
  meter.style.setProperty('--remaining', String(left))
  display(
    'rageLabel',
    active
      ? Math.ceil(active / HZ) + ' s   ·   +25 % Tempo   +30 % Waffen   ·   Kräfte frei'
      : ready
        ? 'Bereit   ·   [Z] Aktivieren'
        : kills + ' / ' + rageRules.kills + ' Kills',
  )
  if (!state.run) {
    const secs = Math.ceil(state.left / HZ)
    display('clock', secs === 60 ? '01:00' : '00:' + String(secs).padStart(2, '0'))
    el('clock').classList.toggle('last', secs <= 10)
    display('wave', 'Flut 0' + (1 + Math.floor((60 - secs) / 20)))
  }
  display('kills', String(state.kills))
  const w = me.weapon,
    gun = w !== 'katana' ? me.ammo[w] : null
  display(
    'weapon',
    w === 'katana'
      ? active
        ? 'Feuerfäuste'
        : 'Katana'
      : w === 'pistol'
        ? 'Pistole'
        : w === 'mg'
          ? 'MG'
          : w === 'rifle'
            ? 'Gewehr'
            : 'Schrotflinte',
  )
  display(
    'combo',
    gun
      ? me.reload
        ? 'Nachladen …'
        : !gun.loaded && !gun.reserve
          ? 'Keine Munition'
          : !gun.reserve
            ? 'Keine Reserve'
            : w !== 'katana' && gun.loaded === guns[w].capacity
              ? 'Magazin voll'
              : '[R] Nachladen'
      : active
        ? 'LMT halten'
        : !me.grounded
          ? 'Luftschnitt'
          : me.combo
            ? me.combo + ' / 6'
            : 'Bereit',
  )
  el('ammoRune').hidden = w === 'katana' || !me.wallet?.runes?.[w]
  const art = w === 'katana' && active ? 'fist' : w
  const armory = el('armory')
  if (armory.dataset.art !== art) {
    armory.dataset.art = art
    el('weaponArt').innerHTML = armoryIcon(art)
  }
  const spec = w === 'katana' ? null : guns[w]
  const low = !!gun && !!spec && gun.loaded <= Math.max(1, Math.floor(spec.capacity * 0.2))
  armory.classList.toggle('low', low && !me.reload)
  armory.classList.toggle('loading', !!me.reload)
  el('rounds').hidden = !gun
  const track = el('magTrack')
  const count = spec ? spec.capacity : active ? 1 : 6
  const fill =
    gun && spec
      ? me.reload
        ? 1 - me.reload / spec.reload
        : gun.loaded / spec.capacity
      : active
        ? active / rageRules.duration
        : me.combo / 6
  track.style.setProperty('--cells', String(count))
  track.style.setProperty('--fill', String(Math.max(0, Math.min(1, fill))))
  if (gun) {
    display('mag', String(gun.loaded))
    display('reserve', '/ ' + gun.reserve)
  }
  const swap = gun
    ? '[1] Katana'
    : active
      ? 'Feuerdruckwelle'
      : me.wallet
        ? '[2] ' + { mg: 'MG', pistol: 'Pistole', shotgun: 'Schrotflinte', rifle: 'Gewehr' }[me.wallet.gun]
        : '[2–5] Waffen'
  display('loadout', swap + (me.wallet ? '    [X] Granate × ' + me.grenades : ''))
  el('hud').dataset.weapon = w

  el('skill-blade').classList.toggle('chain', me.combo > 0)
  display('hp', String(me.hp))
  display('ep', String(me.energy))
  const cap = me.wallet?.heart ? 150 : 100
  const vitals = el('vitals')
  if (vitals.dataset.seat !== String(me.seat)) {
    vitals.dataset.seat = String(me.seat)
    seatColors(vitals, me.seat)
  }
  vitals.classList.toggle('critical', me.hp <= cap / 3)
  vitals.classList.toggle('rageReady', available)
  vitals.classList.toggle('enraged', !!active)
  vitals.style.setProperty('--life', String((79 * me.hp) / cap))
  display('maxHp', '/ ' + cap)
  el<HTMLMeterElement>('health').max = cap
  el<HTMLMeterElement>('health').value = me.hp
  el<HTMLMeterElement>('energy').value = me.energy
  el('ally').hidden = state.solo
  if (!me.hp && !me.downed) display('watch', 'Du siehst Spieler ' + (watching.seat + 1) + ' zu')
  if (!state.solo)
    teammateRows.forEach(({ row, meter, value }, seat) => {
      const p = state.players.find((player) => player.seat === seat)
      row.hidden = !p || p === me
      if (row.hidden || !p) return
      meter.max = p.wallet?.heart ? 150 : 100
      meter.value = p.hp
      row.style.setProperty('--life', String((79 * p.hp) / meter.max))
      row.classList.toggle('out', !p.hp)
      const text = p.hp ? String(p.hp) : p.downed ? '✚' : 'Aus'
      if (value.textContent !== text) value.textContent = text
    })
  const evolved = vortexReady(me, state.practice)
  const p = me.progress
  const label = el('skill-pull').querySelector('b')!
  const title = evolved ? 'Schwarzsog' : POWERS.pull.label
  if (label.textContent !== title) label.textContent = title
  el('lab').hidden = !state.practice
  el('powerXp').hidden = !!state.practice || !p || !me.hp
  if (state.practice) {
    if (!state.practice.waves) {
      el('runHud').hidden = true
      display('clock', 'Testmodus')
      display('wave', drills[state.practice.drill] + ' · ' + state.enemies.length)
    }
    if (!state.practice.waves && state.practice.drill === 5)
      display('loadout', 'Eis abwehren · Katana / Stoß / Raumriss')
  }
  if (p) {
    const levels = thresholds(state.solo),
      next = levels[p.level],
      start = levels[p.level - 1]
    display('level', 'Kraftlevel ' + p.level)
    display('xp', next ? p.xp + ' / ' + next + ' XP' : p.xp + ' XP')
    el('powerXp').querySelector('i')!.style.transform =
      'scaleX(' + (next ? Math.min(1, (p.xp - start) / (next - start)) : 1) + ')'
    display(
      'buildHint',
      evolved
        ? 'Schwarzflammen-Sog aktiv'
        : next && p.xp >= next
          ? 'Aufstieg nach der Welle'
          : '[K] Kräfte belegen',
    )
  }
  const extra: string[] = []
  const activeUntil = (me.guardian?.until ?? 0) - state.tick
  const wait = (me.guardian?.ready ?? 0) - state.tick
  const guard =
    activeUntil > 0
      ? 'Aktiv ' + Math.ceil(activeUntil / HZ) + ' s'
      : !state.practice && !me.rageTicks && wait > 0
        ? Math.ceil(wait / HZ) + ' s'
        : !state.practice && !me.rageTicks && me.energy < 40
          ? '40 Energie'
          : 'Bereit'
  if (state.practice)
    display('boost', '[9] Glutwächter · ' + guard + (state.practice.enhanced ? ' · Schwarzsog' : ''))
  else if (p?.owned.includes('guardian'))
    extra.push('<div><kbd>9</kbd>Glutwächter<span>' + guard + '</span></div>')
  const empty = [0, 1, 2].filter((i) => !p?.slots[i])
  for (const key of slots) {
    const active = key !== 'dash' && key !== 'push'
    const slot = active && p ? p.slots.indexOf(key) : -1
    const locked = !!(p && active && slot < 0)
    const box = el('skill-' + key)
    box.hidden =
      active &&
      slot < 0 &&
      (key === 'blood' ||
        key === 'black' ||
        key === 'fire' ||
        key === 'lightning' ||
        (!!p && unlocked(p, key)) ||
        (locked && !empty.length))
    if (box.hidden) {
      if (p && active && !state.practice && unlocked(p, key)) {
        const cooldown = me.rageTicks
          ? key === 'core'
            ? (state.cores.find((c) => c.owner === me.id)?.life ?? 0)
            : 0
          : me.cooldowns[key]
        const missing = me.rageTicks ? 0 : POWERS[key].cost - me.energy
        const status =
          cooldown > 0
            ? Math.ceil(cooldown / HZ) + ' s'
            : missing > 0
              ? '−' + Math.ceil(missing) + ' Energie'
              : 'Bereit'
        extra.push(`<div><kbd>${directKeys[key]}</kbd>${POWERS[key].label}<span>${status}</span></div>`)
      }
      continue
    }
    const position = active ? (p ? (locked ? empty.shift()! : slot) : preferred[key as Active]) : 0
    const ticks =
      key === 'dash'
        ? me.dashCooldown
        : me.rageTicks
          ? key === 'core'
            ? (state.cores.find((c) => c.owner === me.id)?.life ?? 0)
            : 0
          : me.cooldowns[key]
    const cost =
      key === 'dash' || me.rageTicks ? 0 : key === 'pull' && evolved ? vortex.cost : POWERS[key].cost
    box.style.order = String(key === 'push' ? 1 : key === 'dash' ? 5 : position + 2)
    box.classList.toggle('locked', locked)
    box.querySelector('kbd')!.textContent = active ? bindings[position] : keys[key]
    box.classList.toggle('spent', !!ticks || me.energy < cost)
    const upgraded = p?.owned.some(
      (id) =>
        ({
          blood: '',
          black: 'eclipse',
          fire: 'spread',
          lightning: 'chain',
          push: 'force',
          core: 'orbit',
          cut: 'rift',
          pull: 'reach',
          dash: '',
        })[key] === id ||
        (key === 'lightning' && id === 'overload') ||
        (key === 'fire' && id === 'hellfire') ||
        (key === 'core' && id === 'tempest') ||
        (key === 'core' && id === 'eclipse') ||
        ((key === 'black' || key === 'push') && id === 'cinder') ||
        (key === 'push' && id === 'inferno'),
    )
    box.classList.toggle('enhanced', !!upgraded || (key === 'pull' && evolved))
    if (locked) {
      display('cooldown-' + key, 'Gesperrt')
      continue
    }
    display(
      'cooldown-' + key,
      ticks
        ? (Math.ceil((ticks * 10) / HZ) / 10).toFixed(1).replace('.', ',') + ' s'
        : me.energy < cost
          ? 'Fehlen ' + (cost - me.energy)
          : 'Bereit',
    )
  }
  const html = extra.join('')
  if (quick.dataset.content !== html) {
    quick.dataset.content = html
    quick.innerHTML = html
  }
}

export function feedback(kind: 'hit' | 'kill' | 'hurt') {
  const item = el(kind === 'hurt' ? 'hurt' : 'hit')
  item.style.color = kind === 'kill' ? '#ff6530' : '#abfff0'
  item.animate([{ opacity: 1 }, { opacity: 0 }], kind === 'hurt' ? 210 : 240)
}
