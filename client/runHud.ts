import { shrineCard } from './shrineCard'
import { onBoard } from '../shared/coach'
import { valleyMap, closeMap } from './valleyMap'
import { district, doors } from '../shared/valley'
import { distance, HZ, type Player, type Snapshot } from '../shared/game'
import {
  services,
  atService,
  serviceBlock,
  trialReward,
  trialSeconds,
  arcZone,
  atGate,
  offers,
  nearby,
  available,
  type Offer,
} from '../shared/survival'

export function runHud(s: Snapshot, p: Player) {
  const hud = document.getElementById('runHud')!
  const run = s.run,
    w = p.wallet
  hud.hidden = !run || !w || !p.hp
  if (!run || !w || !p.hp) return closeMap()
  valleyMap(s, p)
  shrineCard(s, p, hud)
  const balance = document.getElementById('markCount')!,
    route = document.getElementById('route')!,
    offer = document.getElementById('offer')!
  const money = w.marks.toLocaleString('de-DE')
  if (balance.textContent !== money) {
    const spent = w.marks < Number(balance.textContent?.replaceAll('.', ''))
    balance.textContent = money
    balance.animate(
      [
        { color: spent ? '#ff926b' : '#fff', transform: 'scale(1.16)' },
        { color: '#ffe492', transform: 'scale(1)' },
      ],
      430,
    )
  }
  let prompt = ''
  function label(id: Offer, key: string) {
    const o = offers[id]
    if (!available(run!, p, id)) return o.name + '  ✓'
    return '[' + key + ']  ' + o.name + '   ' + o.price.toLocaleString('de-DE') + ' ◆'
  }
  const gate = atGate(p),
    service = atService(p)
  const details = {
    ammo: 'Reserve komplett auffüllen',
    generator: 'Strom für das ganze Team',
    forge: 'Rune   +60 % Schaden',
    fence: arcZone.duration + ' s aktiv   ·   ' + arcZone.cooldown + ' s Abklingzeit',
    bell: 'Eisenrichter   ·   ' + trialSeconds + ' s   ·   +' + trialReward + ' ◆ pro Person',
  }
  if (gate && !run.unlocked?.[gate.id]) prompt = label(gate.id, 'G') + '   ·   Öffnet für alle'
  else if (nearby(p, 'heart') && (run.opened || run.wave > 5) && !w.heart)
    prompt = label('heart', 'G') + '   ·   150 LP & Heilung'
  else if (service) {
    const o = services[service],
      reason = serviceBlock(run, p, service, s.tick)
    prompt = reason
      ? o.name + '   ·   ' + reason
      : '[G]  ' +
        o.name +
        (o.price ? '    ' + o.price + ' ◆' : '') +
        '   ·   ' +
        (w.marks < o.price ? 'Es fehlen ' + (o.price - w.marks) + ' ◆' : details[service])
  } else if (nearby(p, 'shotgun'))
    prompt = label('shotgun', 'G') + '     /     ' + label('rifle', 'B') + '   /   ' + label('mg', 'H')

  const bearing = (id: Offer) => {
    const o = offers[id],
      a = Math.atan2(o.x - p.x, o.z - p.z) - p.yaw
    return (
      ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][((Math.round((a * 4) / Math.PI) % 8) + 8) % 8] +
      '  ' +
      o.name +
      '  ' +
      Math.round(distance(o, p)) +
      ' m'
    )
  }
  const nearest = doors
    .filter((g) => !run.unlocked?.[g.id])
    .sort((a, b) => distance(a, p) - distance(b, p))[0]
  const local = (Object.keys(services) as (keyof typeof services)[])
    .filter((id) => distance(p, services[id]) < 37 && !(id === 'generator' && run.powered))
    .sort((a, b) => distance(p, services[a]) - distance(p, services[b]))[0]
  const ride = run.bus
  const info = ride
    ? ride.departure
      ? 'FROSTPASS   ·   Fahrt zur Frostwacht'
      : 'BUSDEPOT   ·   Westtor  ' +
        ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
          (Math.round(((Math.atan2(-10 - p.x, -60 - p.z) - p.yaw) * 4) / Math.PI) + 8) % 8
        ] +
        '  ' +
        Math.round(distance(p, { x: -10, z: -60 })) +
        ' m'
    : run.wave > 5
      ? district(p.x, p.z) + '   ·   [M] Karte'
      : [
          district(p.x, p.z) + '   [M] Karte',
          gate && run.unlocked?.[gate.id] && !(p.passages! & gate.bit)
            ? 'Tor öffnet ...'
            : nearest
              ? bearing(nearest.id) + '  ·  ' + nearest.price.toLocaleString('de-DE') + ' ◆'
              : 'Alle Tore offen',
          local
            ? bearing(local)
            : !w.heart && distance(p, offers.heart) < 30
              ? bearing('heart') + '  ·  1.200 ◆'
              : w.gun === 'pistol'
                ? bearing('shotgun').replace('Schrotflinte', 'Waffenstand') +
                  '  ·  ab ' +
                  offers.shotgun.price.toLocaleString('de-DE') +
                  ' ◆'
                : '',
        ]
          .filter(Boolean)
          .join('\n')
  if (route.textContent !== info) route.textContent = info
  const clock = document.getElementById('clock')!,
    wave = document.getElementById('wave')!
  const text =
    run.nextWave && run.trial?.status !== 'active'
      ? 'Pause  ' + Math.max(0, Math.ceil((run.nextWave - s.tick) / HZ)) + ' s'
      : 'Welle ' + run.wave
  if (ride)
    prompt = ride.departure
      ? 'Nächster Halt   ·   Frostwacht'
      : s.tick - ride.arrival < 5 * HZ
        ? 'Westtor offen   ·   Bus fährt vor'
        : s.players.some((p) => !p.hp)
          ? 'Erst alle wiederbeleben'
          : 'Hinten einsteigen   ·   ' +
            s.players.filter(onBoard).length +
            ' / ' +
            s.players.length +
            ' an Bord'
  if (offer.textContent !== prompt) offer.textContent = prompt
  const sub =
    run.trial?.status === 'active'
      ? 'Windhof   /   Prüfung'
      : run.nextWave
        ? 'Nächste Welle  ' + (run.wave + 1)
        : run.director
          ? run.director.defeated + ' / ' + run.director.budget + ' besiegt'
          : s.enemies.length + ' Gegner'
  if (clock.textContent !== text) clock.textContent = text
  if (wave.textContent !== sub) wave.textContent = sub
}
