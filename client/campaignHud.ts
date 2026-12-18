import { campaignObjective, campaignTarget, defenceBudget, generators } from '../shared/campaign'
import { distance, HZ, type Player, type Snapshot } from '../shared/game'

function set(id: string, value: string) {
  const e = document.getElementById(id)!
  if (e.textContent !== value) e.textContent = value
}

export function campaignHud(s: Snapshot, me: Player) {
  const c = s.campaign
  if (!c) return
  document.getElementById('runHud')!.hidden = !me.hp
  if (!me.hp) return
  set('balance', 'KAMPAGNE 01  ·  BLACK RAIN')
  const target = campaignTarget(c)
  const remaining = c.generators.filter((active) => !active).length
  const status =
    c.phase === 'generators' ? (3 - remaining) + ' / 3 Generatoren aktiv' :
    c.phase === 'defend' ? c.spawned + ' / ' + defenceBudget + ' Angreifer erschienen' :
    c.phase === 'boss' ? 'Bosskampf' :
    c.phase === 'complete' ? 'Geschafft!' : 'Notsignal empfangen'
  let route = 'Aschenstadt  /  Feldlazarett\n' + status
  if (target) route += '\nZiel  ·  ' + Math.round(distance(me, target)) + ' m'
  set('route', route)
  const near = c.phase === 'generators' && generators.findIndex(
    (point, i) => !c.generators[i] && distance(me, point) <= 2.8,
  )
  set('offer', near !== false && near !== undefined && near >= 0 ? '[G]  Generator einschalten' : '')
  set('clock', campaignObjective(c))
  set('wave', c.phase === 'defend' ? 'Welle abwehren' : Math.floor((s.tick - c.started) / HZ) + ' s  ·  ' + status)
}
