import { COST, HZ, type Snapshot, type Player } from '../shared/game'
import './hud.css'

export function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}

export function updateHud(state: Snapshot, me: Player, ally: Player) {
  el('hud').classList.toggle('spectate', me.hp <= 0)
  el('watch').hidden = me.hp > 0
  el('remaining').textContent = state.remaining + ' Treiber'
  el('hp').textContent = String(me.hp)
  el('ep').textContent = String(me.energy)
  el('ammo').textContent = String(me.ammo)
  el<HTMLMeterElement>('health').value = me.hp
  el<HTMLMeterElement>('health').style.setProperty('--bar', me.hp <= 40 ? '#ff7042' : '#fff6e3')
  el<HTMLMeterElement>('allyHealth').value = ally.hp
  el<HTMLMeterElement>('energy').value = me.energy
  el('ally').children[1].textContent = ally.hp > 0 ? 'Partner' : 'Ausgeschieden'
  el('ability').classList.toggle('spent', !!me.cooldown || me.energy < COST)
  el('cooldown').textContent = me.cooldown ? Math.ceil(me.cooldown / HZ) + ' s verbleibend'
    : me.energy >= COST ? 'Bereit · 40 Energie' : 'Noch ' + (COST - me.energy) + ' Energie'
}

export function feedback(kind: 'hit'|'kill'|'hurt') {
  const item = el(kind === 'hurt' ? 'hurt' : 'hit')
  item.style.color = kind === 'kill' ? '#ff6530' : '#abfff0'
  item.animate([{ opacity: 1 }, { opacity: 0 }], kind === 'hurt' ? 480 : 240)
}
