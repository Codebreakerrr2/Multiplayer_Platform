import { distance, HZ, type Player, type Snapshot } from '../shared/game'
import { gateX, offers, nearby, available, waves, type Offer } from '../shared/survival'

export function runHud(s: Snapshot, p: Player) {
  const hud = document.getElementById('runHud')!
  const run = s.run,
    w = p.wallet
  hud.hidden = !run || !w || !p.hp
  if (!run || !w || !p.hp) return
  const balance = document.getElementById('balance')!,
    route = document.getElementById('route')!,
    offer = document.getElementById('offer')!
  const money = w.marks.toLocaleString('de-DE') + '  FLUTMARKEN'
  if (balance.textContent !== money) {
    balance.textContent = money
    balance.animate(
      [
        { color: '#fff', transform: 'translateY(-3px)' },
        { color: '#ffd892', transform: 'translateY(0)' },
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
  if (nearby(p, 'gate') && !run.opened) prompt = label('gate', 'G') + '   ·   Öffnet für alle'
  else if (nearby(p, 'heart') && run.opened && !w.heart)
    prompt = label('heart', 'G') + '   ·   150 LP & Heilung'
  else if (nearby(p, 'shotgun')) prompt = label('shotgun', 'G') + '     /     ' + label('rifle', 'B')
  if (offer.textContent !== prompt) offer.textContent = prompt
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
  const info = [
    p.x > 104
      ? 'WINDHOF'
      : p.x > 87
        ? p.z > 0
          ? 'NORDSTEG'
          : 'STOLLEN 07'
        : p.x > gateX
          ? 'ALTMARKT'
          : 'ASCHENHOF',
    !run.opened
      ? bearing('gate') + '  ·  ' + offers.gate.price.toLocaleString('de-DE') + ' ◆'
      : p.gateLocked
        ? 'Tor öffnet …'
        : w.heart
          ? '♥  Titanherz  ·  150 LP'
          : bearing('heart') + '  ·  ' + offers.heart.price.toLocaleString('de-DE') + ' ◆',
    w.gun === 'pistol'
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
  const text = run.nextWave
    ? 'Pause  ' + Math.max(0, Math.ceil((run.nextWave - s.tick) / HZ)) + ' s'
    : 'Welle ' + run.wave + ' / ' + waves.length
  const sub = run.nextWave ? 'Nächste Welle  ' + (run.wave + 1) : s.enemies.length + ' Gegner'
  if (clock.textContent !== text) clock.textContent = text
  if (wave.textContent !== sub) wave.textContent = sub
}
