import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import type { Scene } from '@babylonjs/core/scene'
import type { Scenery } from './scenery'
import type { Halos } from './halos'
import { offers } from '../shared/survival'

// All four faces share a single illuminated catalogue.
export function armory(scene: Scene, m: Scenery, halos: Halos) {
  const { x, z } = offers.shotgun
  m.box(x, 1.34, z, 1.21, 2.68, 1.21, 0x231e21)
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      const u = x + 0.6 * side,
        v = z + 0.6 * end
      m.box(u, 1.4, v, 0.13, 2.8, 0.13, 0x834326)
      m.box(u, 1.51, v, 0.14, 1.91, 0.14, 0xff9836)
    }
  for (const y of [0.14, 0.27, 2.68, 2.81])
    m.box(x, y, z, 1.36, 0.115, 1.36, y === 2.68 ? 0xffbe53 : 0x493935)
  // Crossed long guns on a riveted, backlit crown.
  m.taper(x, 2.83, z, 0.39, 0.61, 0.41, 0x453132, 8)
  for (const s of [-1, 1]) {
    m.beam([x, 3.04, z - 0.56 * s], [x, 4.24, z + 0.59 * s], 0.105, 0xffcc66)
    m.beam([x, 3.02, z - 0.58 * s], [x, 3.41, z - 0.23 * s], 0.24, 0xff9434)
    m.beam([x, 3.59, z - 0.04 * s], [x, 3.94, z + 0.31 * s], 0.19, 0xffb93c)
    m.beam([x, 3.6, z + 0.04 * s], [x, 3.46, z + 0.21 * s], 0.11, 0xffb93c)
    halos.add(x, 3.73, z + 0.22 * s)
  }
  // The headless geometry engine has no canvas. Keep the physical casing in both environments.
  if (typeof document === 'undefined') return
  const tex = new DynamicTexture('Depot · Waffen', { width: 512, height: 1024 }, scene, true)
  const g = tex.getContext() as CanvasRenderingContext2D
  g.fillStyle = '#11151a'
  g.fillRect(0, 0, 512, 1024)
  g.textAlign = 'center'
  const text = (s: string, y: number, size: number, color: string, cx = 256) => {
    g.fillStyle = color
    g.font = '900 ' + size + 'px Arial'
    g.fillText(s, cx, y, 477)
  }
  const orange = '#ff6328',
    gold = '#ffd485'
  g.fillStyle = '#601c11'
  g.fillRect(0, 0, 512, 211)
  g.shadowColor = orange
  g.shadowBlur = 22
  g.strokeStyle = orange
  g.lineWidth = 9
  g.strokeRect(10, 10, 492, 191)
  text('★   D E P O T   0 1   ★', 61, 33, gold)
  text('WAFFEN', 164, 108, '#fff6b8')
  g.shadowBlur = 0
  for (let i = 0; i < 3; i++) {
    const y = 228 + i * 231
    const id = (['shotgun', 'rifle', 'mg'] as const)[i]
    const grad = g.createLinearGradient(0, y, 0, y + 208)
    grad.addColorStop(0, '#70442a')
    grad.addColorStop(0.52, '#312a25')
    grad.addColorStop(1, '#111419')
    g.fillStyle = grad
    g.fillRect(15, y, 482, 211)
    g.fillStyle = '#171515'
    for (let u = 25; u < 495; u += 19) for (let v = 12; v < 156; v += 19) g.fillRect(u, y + v, 5, 5)
    g.fillStyle = gold
    g.fillRect(25, y, 462, 5)
    g.save()
    g.translate(255, y + 86)
    g.rotate(-0.16)
    g.shadowColor = '#ff993c'
    g.shadowBlur = 14
    g.fillStyle = '#100f0f'
    const path = new Path2D(
      'M-212 -19 L-130 -19 -95 -28 67 -28 67 -20 155 -20 155 -13 218 -13 218 0 49 0 27 15 -65 15 -79 49 -105 49 -99 9 -125 6 -207 32Z',
    )
    g.fill(path)
    g.shadowBlur = 0
    g.strokeStyle = '#ffcb76'
    g.lineWidth = 3
    g.stroke(path)
    g.fillStyle = '#a85627'
    g.fillRect(-194, -12, 69, 16)
    g.fillRect(63, -16, 83, 12)
    g.fillStyle = '#d2c3ab'
    g.fillRect(-75, -21, 124, 5)
    if (i === 0) {
      g.fillStyle = '#b35f25'
      g.fillRect(40, 2, 91, 15)
    } else {
      g.fillStyle = '#0c1012'
      g.fillRect(-55, -43, 67, 16)
      g.fillRect(-21, 9, i === 2 ? 74 : 31, 48)
      g.fillStyle = '#b49160'
      g.fillRect(-16, 14, i === 2 ? 64 : 21, 5)
      if (i === 2) for (let j = 0; j < 7; j++) g.fillRect(52 + j * 9, -24, 5, 14)
    }
    g.restore()
    g.fillStyle = orange
    g.fillRect(23, y + 151, 56, 52)
    text(['G', 'B', 'H'][i], y + 191, 41, '#171113', 51)
    text(['SCHROT', 'GEWEHR', 'MG'][i], y + 191, 37, '#ffecce', 201)
    text(String(offers[id].price), y + 191, 43, gold, 419)
  }
  g.fillStyle = '#ff852e'
  for (let j = 0; j < 10; j++) {
    g.beginPath()
    g.moveTo(51 * j, 947)
    g.lineTo(51 * j + 23, 947)
    g.lineTo(51 * j + 43, 989)
    g.lineTo(51 * j + 20, 989)
    g.fill()
  }
  tex.update()
  const mat = new StandardMaterial('Leuchtreklame', scene)
  mat.disableLighting = true
  mat.emissiveTexture = tex
  mat.backFaceCulling = true
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      dx = Math.sin(a),
      dz = Math.cos(a)
    const panel = CreatePlane('Waffenverkauf', { width: 1.09, height: 2.29 }, scene)
    panel.position.set(x - 0.616 * dx, 1.475, z - 0.616 * dz)
    panel.rotation.y = a
    panel.material = mat
    panel.isPickable = false
    panel.freezeWorldMatrix()
  }
}
