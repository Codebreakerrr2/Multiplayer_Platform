import { orders, shrines } from '../shared/shrines'
import { frostX, fortWalls, winterRoads, winterPlaces, winterStations } from '../shared/valley'
import { paths } from './icons'
import { uniforms } from './team'
import type { Snapshot, Player } from '../shared/game'
import { doors, platform, ridges, plots, river, fieldBeds, barnWalls, tanks } from '../shared/valley'
import { highways } from './valleySurface'

let shown = false
const canvas = document.createElement('canvas')
canvas.id = 'valleyMap'
canvas.width = 1440
canvas.height = 826
canvas.setAttribute('aria-label', 'Aschental – Straßen, Gruppenposition und Tore')
canvas.hidden = true
window.addEventListener('keydown', (e) => {
  if (
    !document.querySelector('#powers:not([hidden])') &&
    e.code === 'KeyM' &&
    !e.repeat &&
    !document.getElementById('hud')?.hidden
  )
    shown = !shown
})
window.addEventListener('blur', () => (shown = false))
export function closeMap() {
  shown = false
  canvas.hidden = true
}
export function valleyMap(s: Snapshot, self: Player) {
  if (!canvas.parentNode) document.getElementById('runHud')!.append(canvas)
  canvas.hidden = !shown
  if (!shown) return
  const c = canvas.getContext('2d')!
  c.fillStyle = '#11151b'
  c.fillRect(0, 0, 1440, 826)
  const fort = s.run!.wave > 5
  canvas.setAttribute(
    'aria-label',
    fort ? 'Schneeland – Wege, Kaufstellen und Gruppe' : 'Aschental – Straßen, Gruppenposition und Tore',
  )
  const x = (a: number) => (fort ? 907 + (a - frostX) * 4.85 : 282 + a * 6),
    z = (a: number) => (fort ? 259 - a * 4.85 : 207 - a * 6)
  if (fort) {
    c.fillStyle = '#33475f'
    c.fillRect(x(frostX - 178), z(26), 208 * 4.85, 110 * 4.85)
    c.lineWidth = 28
    c.strokeStyle = '#8197ac'
    c.lineJoin = 'round'
    for (const path of winterRoads) {
      c.beginPath()
      for (const [a, b] of path) c.lineTo(x(frostX + a), z(b))
      c.stroke()
    }
    c.lineWidth = 1
    c.strokeStyle = '#6584a4'
    c.fillStyle = '#121d2c'
    for (const b of fortWalls) {
      c.fillRect(x(b.x - b.hx), z(b.z - platform + b.hz), b.hx * 9.7, b.hz * 9.7)
      c.strokeRect(x(b.x - b.hx), z(b.z - platform + b.hz), b.hx * 9.7, b.hz * 9.7)
    }
  } else {
    c.save()
    c.translate(x(0), z(0))
    c.scale(6, -6)
    c.fillStyle = '#453a31'
    c.fillRect(-34, -88, 214, 110)
    for (const [list, color] of [
      [ridges, '#20292a'],
      [river, '#255062'],
      [fieldBeds, '#756135'],
    ] as const) {
      c.fillStyle = color
      for (const [a, b, d, e] of list) c.fillRect(a, d, b - a, e - d)
    }
    highways(c)
    for (const [w, color] of [
      [8, '#251f21'],
      [6.1, '#968578'],
      [0.47, '#ecc587'],
    ] as const) {
      c.lineWidth = w
      c.strokeStyle = color
      c.stroke()
    }
    c.fillStyle = '#171d22'
    c.strokeStyle = '#c09973'
    c.lineWidth = 0.27
    for (const [a, b, d, e] of [...plots.map((p) => p.rect), ...barnWalls, ...tanks]) {
      c.fillRect(a, d, b - a, e - d)
      c.strokeRect(a, d, b - a, e - d)
    }
    c.restore()
  }
  c.textAlign = 'center'
  c.lineJoin = 'round'
  function label(title: string, u: number, v: number, size = 22, color = '#ffe1b3') {
    c.font = 'bold ' + size + 'px Arial'
    c.strokeStyle = '#14161b'
    c.lineWidth = 7
    c.strokeText(title, u, v)
    c.fillStyle = color
    c.fillText(title, u, v)
  }
  if (!fort) {
    for (const [title, u, v] of [
      ['BUSDEPOT', 29, 12],
      ['WALDTUNNEL', -8, -40],
      ['BRÜCKE', 59, 9],
      ['ASCHENSTADT', 83, -24],
      ['KRAFTWERK  /  RUNENSCHMIEDE', 134, 12],
      ['MAISFELD', 139, -23],
      ['WINDHOF  /  RICHTERGLOCKE', 152, -77],
      ['DINER  /  MUNITION', 5, -79],
      ['TANKSTELLE', 32, -79],
    ] as const)
      label(title, x(u), z(v))
    for (const [text, u, v] of [
      ['Generator', 115, 3],
      ['Stromfalle', 126, -10],
      ['Munition', 12, -71],
      ['Glocke', 142, -57],
      ['Schmiede', 124, -2],
    ] as const) {
      const px = x(u),
        py = z(v)
      c.fillStyle = '#ffcb74'
      c.fillRect(px - 4, py - 4, 8, 8)
      label(text, px, py - 14, 16, '#ffe9b7')
    }
    for (const g of doors) {
      const u = x(g.x),
        v = z(g.z - platform),
        open = !!((self.passages ?? 0) & g.bit)
      c.save()
      c.translate(u, v)
      c.rotate(g.alongX ? 0 : Math.PI / 2)
      c.fillStyle = '#101418'
      c.fillRect(-9, -27, 18, 54)
      c.fillStyle = open ? '#70ecc4' : '#ff884a'
      c.fillRect(-5, -24, 10, open ? 9 : 48)
      c.fillRect(-5, 15, 10, 9)
      c.restore()
      if (!open) label(String(g.price), u + (g.alongX ? 0 : 55), v + (g.alongX ? 49 : 6), 21, '#ffb875')
    }
  }
  function seal(u: number, v: number, order: keyof typeof orders) {
    c.save()
    c.translate(u, v)
    c.beginPath()
    c.arc(0, 0, 17, 0, 2 * Math.PI)
    c.fillStyle = '#0a1018'
    c.fill()
    c.strokeStyle = orders[order][1]
    c.lineWidth = 2
    c.stroke()
    c.translate(-12, -12)
    c.stroke(new Path2D(paths[order]))
    c.restore()
  }
  if (fort) {
    for (const [name, a, b] of winterPlaces) label(name, x(frostX + a), z(b), 17)
    for (const [i, o] of Object.values(winterStations).entries())
      label(
        ['Waffen', 'Munition', 'Generator', 'Schmiede', 'Titanherz'][i],
        x(o.x) + (i === 4 ? -23 : 0),
        z(o.z - platform) + 9,
        15,
        '#96ffd7',
      )
    label('Kronenbrücke', x(frostX - 92), z(-20), 14)
    label('Kettensteg', x(frostX - 92), z(-67), 14)
  }
  const sites = shrines.filter((a) => a.fort === fort)
  for (const [i, site] of sites.entries()) {
    const u = x(site.x),
      v = z(site.z - platform)
    seal(u, v, site.order)
    if (fort) {
      const y = 114 + i * 56
      seal(1102, y, site.order)
      c.textAlign = 'left'
      label(orders[site.order][0], 1134, y + 7, 22, orders[site.order][1])
      c.textAlign = 'center'
    } else label(orders[site.order][0], u, v + 32, 15, orders[site.order][1])
  }
  for (const p of [...s.players.filter((p) => p !== self), self]) {
    if (!p.hp) continue
    c.save()
    c.translate(x(p.x), z(p.z - platform))
    c.rotate(p.yaw)
    c.fillStyle = p.id === self.id ? '#71faff' : uniforms[p.seat].accent
    c.strokeStyle = '#09121b'
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(0, -21)
    c.lineTo(13, 13)
    c.lineTo(0, 8)
    c.lineTo(-13, 13)
    c.closePath()
    c.stroke()
    c.fill()
    c.restore()
    if (p !== self) label('S' + (p.seat + 1), x(p.x), z(p.z - platform) - 29, 18, uniforms[p.seat].accent)
  }
  label(fort ? 'SCHNEELAND' : 'ASCHENTAL', 155, 50, 29)
  label('M   SCHLIESSEN', 1254, 49, 21)
  label('▲   Du', 137, 792, 23, '#71faff')
  if (fort) {
    label('G   Kaufen      ·      V   Karte wechseln      ·      K   Kräfte auf Tasten legen', 790, 792)
    return
  }
  label('Torpreis in Flutmarken', 438, 792, 22, '#ffb875')
  label('Geöffnet', 755, 792, 22, '#70ecc4')
  label('G   Tor vor Ort öffnen', 1160, 792)
}
