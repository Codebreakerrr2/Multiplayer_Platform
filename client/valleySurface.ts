import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import { bounds, roads, staticWalls, plots, platform, river, fieldBeds } from '../shared/valley'
const { west, east, south, north } = bounds
export function valleyMesh(scene: Scene) {
  const mesh = new Mesh('Aschental', scene),
    data = new VertexData()
  data.positions = [
    west,
    0,
    south + platform,
    east,
    0,
    south + platform,
    east,
    0,
    north + platform,
    west,
    0,
    north + platform,
  ]
  data.indices = [0, 1, 2, 0, 2, 3]
  data.applyToMesh(mesh)
  return mesh
}
export function highways(c: CanvasRenderingContext2D) {
  c.beginPath()
  for (const path of roads) {
    c.moveTo(...path[0])
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 2] ?? path[0],
        b = path[i - 1],
        d = path[i],
        e = path[i + 1] ?? d
      c.bezierCurveTo(
        b[0] + (d[0] - a[0]) / 6,
        b[1] + (d[1] - a[1]) / 6,
        d[0] - (e[0] - b[0]) / 6,
        d[1] - (e[1] - b[1]) / 6,
        ...d,
      )
    }
  }
  c.lineJoin = c.lineCap = 'round'
}
export function valleyPaving(scene: Scene) {
  const tex = new DynamicTexture('Passstrassen', { width: 4096, height: 2048 }, scene, true)
  const c = tex.getContext() as CanvasRenderingContext2D
  c.scale(4096 / (east - west), 2048 / (north - south))
  c.translate(-west, -south)
  let seed = 762
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  c.fillStyle = '#594738'
  c.fillRect(west, south, east - west, north - south)
  for (const {
    rect: [a, b, d, e],
  } of plots) {
    c.fillStyle = '#766052'
    c.fillRect(a - 1.6, d - 1.6, b - a + 3.2, e - d + 3.2)
    c.fillStyle = '#504540'
    c.fillRect(a - 1.4, d - 1.4, b - a + 2.8, e - d + 2.8)
  }
  highways(c)
  for (const [w, color] of [
    [11, '#443933'],
    [9.9, '#645146'],
    [8.65, '#302d2e'],
    [8.18, '#48454a'],
    [7.48, '#897866'],
    [7.3, '#454346'],
  ] as const) {
    c.lineWidth = w
    c.strokeStyle = color
    c.stroke()
  }
  c.lineWidth = 0.14
  c.setLineDash([2.35, 2.4])
  c.strokeStyle = '#c39658'
  c.stroke()
  c.setLineDash([])
  for (const [a, b, d, e] of fieldBeds)
    for (let x = a; x < b; x += 0.74) {
      c.fillStyle = '#302322'
      c.fillRect(x, d, 0.5, e - d)
    }
  for (let i = 0; i < 36000; i++) {
    const x = west + random() * 214,
      z = south + random() * 110,
      r = random() ** 5
    c.fillStyle = i % 4 ? '#100f1261' : '#bc9c794f'
    c.fillRect(x, z, 0.07 + r * 0.28, 0.033 + r * 0.12)
    if (i % 9) continue
    c.beginPath()
    c.moveTo(x, z)
    let u = x,
      v = z
    for (let j = 0; j < 7; j++) {
      u += random() * 0.66 - 0.15
      v += random() * 0.78 - 0.37
      c.lineTo(u, v)
    }
    c.lineWidth = 0.024 + random() * 0.063
    c.strokeStyle = '#17111894'
    c.stroke()
  }
  for (const { x, z, hx, hz, height } of staticWalls) {
    const a = x - hx,
      b = x + hx,
      d = z - platform - hz,
      e = z - platform + hz,
      h = height * 0.55
    c.beginPath()
    c.moveTo(a, d)
    c.lineTo(a + h, d - h * 0.38)
    c.lineTo(b + h, d - h * 0.38)
    c.lineTo(b + h, e - h * 0.38)
    c.lineTo(b, e)
    c.lineTo(a, e)
    c.closePath()
    c.fillStyle = '#0809166b'
    c.fill()
  }
  for (const [a, b, d, e] of river) {
    c.fillStyle = '#193649'
    c.fillRect(a, d, b - a, e - d)
  }
  tex.update(false)
  tex.anisotropicFilteringLevel = 4
  return tex
}
