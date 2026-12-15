import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import { BLOCKS, HALF_X, HALF_Z, HALL, WALKWAY, groundAt } from '../shared/level'

// Partition at the server's land/water boundaries. Coalescing adjacent exposed
// sides gives the rails, fascia and paint exactly the same outline as the floor.
const breaches = BLOCKS.filter((b) => b.kind === 'breach')
const w = WALKWAY
const split = (n: number[]) => [...new Set(n)].sort((a, b) => a - b)
const xs = split([
  -HALF_X,
  HALF_X,
  w.left - w.ramp,
  w.left,
  w.right,
  w.right + w.ramp,
  ...breaches.flatMap((b) => [b.x - b.hx, b.x + b.hx]),
])
const zs = split([-HALF_Z, HALF_Z, w.near, w.far, ...breaches.flatMap((b) => [b.z - b.hz, b.z + b.hz])])

export interface Rim {
  horizontal: boolean
  at: number
  start: number
  end: number
  outward: number
}
export const rim: Rim[] = []

function land(x: number, z: number) {
  return (
    Math.abs(x) < HALF_X &&
    Math.abs(z) < HALF_Z &&
    !breaches.some((b) => Math.abs(x - b.x) < b.hx && Math.abs(z - b.z) < b.hz)
  )
}

for (const horizontal of [false, true]) {
  const limits = horizontal ? xs : zs
  for (const at of horizontal ? zs : xs) {
    for (let i = 1; i < limits.length; i++) {
      const start = limits[i - 1],
        end = limits[i],
        mid = (start + end) / 2
      const inside = (d: number) => +(horizontal ? land(mid, at + d) : land(at + d, mid))
      const outward = inside(-0.01) - inside(0.01)
      if (!outward) continue
      const last = rim.at(-1)
      if (last && last.horizontal === horizontal && last.at === at && last.outward === outward && last.end === start)
        last.end = end
      else rim.push({ horizontal, at, start, end, outward })
    }
  }
}

export function pierMesh(scene: Scene) {
  const positions: number[] = [],
    indices: number[] = []
  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < zs.length; j++) {
      const a = xs[i - 1],
        b = xs[i],
        c = zs[j - 1],
        d = zs[j]
      const x = (a + b) / 2,
        z = (c + d) / 2
      if (!land(x, z)) continue
      const raised = groundAt(x, z) > 0
      const h = (u: number) => (raised ? groundAt(u, z) : 0)
      const n = positions.length / 3
      positions.push(a, h(a), c, b, h(b), c, b, h(b), d, a, h(a), d)
      indices.push(n, n + 2, n + 1, n, n + 3, n + 2)
    }
  }
  const mesh = new Mesh('Flutbruch', scene),
    data = new VertexData()
  data.positions = positions
  data.indices = indices
  data.applyToMesh(mesh)
  return mesh
}

// A single baked map holds the worn lane markings, broken concrete joints,
// static shadows and warm pools under the lamps. All drawing uses level metres.
export function paving(scene: Scene) {
  const size = 2048
  const tex = new DynamicTexture('Fährterminal', size, scene, true)
  const c = tex.getContext() as CanvasRenderingContext2D
  c.scale(size / (HALF_X * 2), size / (HALF_Z * 2))
  c.translate(HALF_X, HALF_Z)
  let seed = 164
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function line(color: string, width: number, ...points: number[]) {
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function patch(x: number, z: number, r: number, rgb: string) {
    const light = c.createRadialGradient(x, z, 0, x, z, r)
    light.addColorStop(0, 'rgba(' + rgb + ',.81)')
    light.addColorStop(1, 'rgba(' + rgb + ',0)')
    c.fillStyle = light
    c.fillRect(x - r, z - r, 2 * r, 2 * r)
  }
  function crack(x: number, z: number, angle: number, n: number, width: number) {
    for (let k = 0; k < n; k++) {
      const a = angle + random() * 1.7 - 0.85,
        length = 0.12 + random() * 0.42
      const u = x + Math.cos(a) * length,
        v = z + Math.sin(a) * length
      const stroke = width * (1 - k / n)
      line('#759996', stroke * 1.35, x, z, u, v)
      line('#0b1528', stroke, x + 0.009, z + 0.009, u + 0.009, v + 0.009)
      if (k % 5 === 1 && width > 0.03) crack(x, z, a + 1.23, Math.floor(n / 3), width * 0.44)
      x = u
      z = v
    }
  }
  // The concrete apron, a flooded boardwalk and an inset steel loading lane.
  c.fillStyle = '#28354b'
  c.fillRect(-HALF_X, -HALF_Z, HALF_X * 2, HALF_Z * 2)
  for (let z = -HALF_Z; z < HALF_Z; z += 2) {
    for (let x = -HALF_X - 1; x < HALF_X; x += 3) {
      const offset = x + (z % 4 ? 0.93 : 0)
      c.fillStyle = ['#294455', '#324357', '#3a4d5e', '#334c5a', '#2e4454'][Math.floor(random() * 5)]
      c.fillRect(offset, z, 3, 2)
      line('#172237', 0.045, offset, z + 2, offset, z, offset + 3, z)
      line('#607b81', 0.021, offset + 0.034, z + 2, offset + 0.034, z + 0.034, offset + 3, z + 0.034)
      if (random() < 0.33) crack(offset, z, random(), 5, 0.031)
    }
  }
  c.save()
  c.beginPath()
  c.rect(-HALF_X, -HALF_Z, HALF_X * 2, HALF_Z + w.near)
  c.rect(-HALF_X, w.near, HALF_X + w.left - w.ramp, w.far - w.near)
  c.clip()
  for (let x = -HALF_X; x < HALF_X; x += 0.4) {
    c.fillStyle = random() > 0.5 ? '#254150' : '#29384b'
    c.fillRect(x, -HALF_Z, 0.4, HALF_Z + w.far)
    line('#101e2d', 0.045, x, -HALF_Z, x, w.far)
    line('#548c91', 0.023, x + 0.036, -HALF_Z, x + 0.036, w.far)
  }
  c.restore()

  c.font = '900 1.05px sans-serif'
  for (const z of [-5.7, -1.7]) {
    line('#c4beb0', 0.092, -17, z, 20, z)
    c.setLineDash([1.13, 0.37])
    line('#9ba8a5', 0.045, -17, z + 0.21, 20, z + 0.21)
    c.setLineDash([])
  }
  for (const x of [-14, -5, 4, 13]) {
    c.save()
    c.translate(x, -3.69)
    c.rotate(Math.PI / 2)
    c.fillStyle = '#a89f7c'
    c.fillText('07', -0.69, 0.41)
    for (const dy of [-1.4, -1]) line('#d6a461', 0.14, -0.68, dy + 0.31, 0, dy, 0.68, dy + 0.31)
    c.restore()
  }

  const h = HALL
  c.fillStyle = '#131b30a8'
  c.fillRect(h.west, h.front, h.east - h.west, h.rear - h.front)
  for (let x = h.west; x < h.east; x += 1.36) line('#090e1e44', 0.25, x, h.front, x + 0.8, h.rear)
  for (const x of [-3.4, 3.55]) {
    c.setLineDash([0.62, 0.29])
    line('#9a693e', 0.085, x, h.front - 0.9, x, h.rear - 0.72)
    c.setLineDash([])
    patch(x, h.rear - 1, 4.3, '188,85,40')
    patch(x, h.front + 0.57, 2.1, '76,141,148')
  }
  for (const b of BLOCKS) {
    if (b.kind === 'breach') continue
    c.shadowBlur = 29
    c.shadowColor = '#03081a'
    c.fillStyle = '#09152877'
    c.fillRect(b.x - b.hx, b.z - b.hz, b.hx * 2, b.hz * 2)
    c.shadowBlur = 0
    if (b.kind === 'hall') continue
    c.beginPath()
    c.moveTo(b.x - b.hx, b.z - b.hz)
    c.lineTo(b.x + b.hx, b.z - b.hz)
    c.lineTo(b.x + b.hx + b.height * 0.91, b.z - b.hz + b.height * 0.41)
    c.lineTo(b.x + b.hx + b.height * 0.91, b.z + b.hz + b.height * 0.41)
    c.lineTo(b.x - b.hx + b.height * 0.91, b.z + b.hz + b.height * 0.41)
    c.lineTo(b.x - b.hx, b.z + b.hz)
    c.fillStyle = '#0808236b'
    c.fill()
    patch(b.x - b.hx, b.z - b.hz, 2.9, '184,101,45')
  }

  for (const edge of rim) {
    c.save()
    c.translate(edge.horizontal ? edge.start : edge.at, edge.horizontal ? edge.at : edge.start)
    if (!edge.horizontal) c.transform(0, 1, 1, 0, 0, 0)
    c.scale(1, -edge.outward)
    const len = edge.end - edge.start
    line('#101b27', 0.37, 0, 0.19, len, 0.19)
    line('#f3b361', 0.08, 0, 0.41, len, 0.41)
    for (let i = 0.1; i < len - 0.18; i += 0.51) line('#c68f52', 0.17, i, 0.07, i + 0.18, 0.29)
    c.restore()
  }
  for (const [x, z, a] of [
    [-18, -4, 0.06],
    [-16, -11, 1.24],
    [4, -7, 0.93],
    [11, 4, 1.73],
    [14, 11, 3.83],
    [-9, 9, 4.7],
  ]) {
    patch(x, z, 3, '17,24,46')
    for (let i = 0; i < 4; i++) crack(x, z, a + random() - 0.5, 15 + i * 3, 0.054 + random() * 0.1)
  }

  const start = w.left - w.ramp,
    end = w.right + w.ramp
  const shade = c.createLinearGradient(0, w.far, 0, w.far + 1.38)
  shade.addColorStop(0, '#040c23c1')
  shade.addColorStop(1, '#080e1900')
  c.fillStyle = shade
  c.fillRect(start, w.far, end - start, 1.38)
  c.fillStyle = '#1b2b40'
  c.fillRect(start, w.near, end - start, w.far - w.near)
  for (let x = start; x < end; x += 0.5) {
    c.fillStyle = x < w.left || x >= w.right ? '#425363' : '#354159'
    c.fillRect(x + 0.03, w.near, 0.467, w.far - w.near)
    line('#7e9092', 0.025, x + 0.04, w.near, x + 0.04, w.far)
    if (x >= w.left && x < w.right) continue
    const tip = x + (x < w.left ? 0.39 : 0.09)
    line('#c9a264', 0.08, x + 0.25, w.near + 0.59, tip, (w.near + w.far) / 2, x + 0.25, w.far - 0.59)
  }
  for (const z of [w.near + 0.22, w.far - 0.22]) {
    line('#101c31', 0.39, start, z, end, z)
    c.setLineDash([0.49, 0.18])
    line('#efb764', 0.14, start, z, end, z)
    c.setLineDash([])
    line('#88e4e6', 0.033, start, z + 0.14, end, z + 0.14)
  }

  // Chips and salt on concrete, scratched paint on the steel walkway.
  for (let i = 0; i < 12600; i++) {
    const x = (random() * 2 - 1) * HALF_X,
      z = (random() * 2 - 1) * HALF_Z
    c.fillStyle = random() < 0.45 ? '#0c142e4f' : '#a9bacc37'
    c.fillRect(x, z, 0.02 + random() * 0.21, 0.014 + random() * 0.051)
  }
  tex.update(false)
  tex.anisotropicFilteringLevel = 4
  return tex
}
