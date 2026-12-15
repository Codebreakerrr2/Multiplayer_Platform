import { isViolet } from './art'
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

// Shards and their contact shadows use the same positions. Keep the highest
// bits against existing walls and the main lane clear for foot placement.
export const rubble = (() => {
  const shards: { x: number; z: number; radius: number; angle: number; stone: boolean }[] = []
  let seed = 812
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [x, z, r, stone] of [
    [-16.6, -4.5, 1.52, 1],
    [-12.02, 1.29, 0.88, 1],
    [-6.84, 2.77, 0.91, 1],
    [-0.81, 2.55, 0.97, 0],
    [5.41, 2.58, 1.1, 1],
    [4.4, 11.87, 1.53, 0],
    [1.32, 12.04, 0.91, 1],
    [-5, 11.63, 0.88, 0],
    [9.63, 3.8, 0.89, 1],
    [15.32, -5.51, 1.16, 1],
    [11.3, -7.15, 0.85, 1],
    [-7.6, -7.05, 0.72, 1],
    [4.67, -6.92, 0.76, 1],
    [-4.8, 2.4, 0.48, 0],
    [-13.43, 0.97, 0.72, 1],
  ]) {
    for (let i = 0; i < 17; i++) {
      const a = rand() * Math.PI * 2,
        d = r * rand() ** 1.5
      const u = x + Math.sin(a) * d,
        v = z + Math.cos(a) * d
      if (groundAt(u, v) > 0 || BLOCKS.some((b) => Math.abs(u - b.x) < b.hx && Math.abs(v - b.z) < b.hz)) continue
      shards.push({
        x: u,
        z: v,
        radius: (0.049 + rand() ** 2 * 0.217) * (1 - (0.67 * d) / r),
        angle: rand() * Math.PI * 2,
        stone: !!stone,
      })
    }
  }
  return shards
})()

// Bake the surface in metres, once. Grime, plank grain, debris and wall
// shadows share one texture. The live shader only has to animate the water.
export function paving(scene: Scene, lamps: readonly [number, number, number][] = []) {
  const size = 2048
  const tex = new DynamicTexture('Fährterminal', size, scene, true)
  const c = tex.getContext() as CanvasRenderingContext2D
  c.scale(size / (HALF_X * 2), size / (HALF_Z * 2))
  c.translate(HALF_X, HALF_Z)
  let seed = 164
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (colors: string[]) => colors[Math.floor(random() * colors.length)]
  const ink = isViolet ? '#211e2c' : '#242121',
    edge = isViolet ? '#b4aab2' : '#b8aa96'
  function line(color: string, width: number, ...points: number[]) {
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function polygon(fill: string, ...points: number[]) {
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.fillStyle = fill
    c.fill()
  }
  function wash(x: number, z: number, r: number, color: string, scale = 1) {
    c.save()
    c.translate(x, z)
    c.scale(1, scale)
    const light = c.createRadialGradient(0, 0, 0, 0, 0, r)
    light.addColorStop(0, color)
    light.addColorStop(1, color.slice(0, 7) + '00')
    c.fillStyle = light
    c.fillRect(-r, -r, r * 2, r * 2)
    c.restore()
  }

  // Branching fractures have one chipped lip and a dark recess.
  function crack(x: number, z: number, angle: number, n: number, width: number) {
    for (let k = 0; k < n; k++) {
      const a = angle + random() * 1.82 - 0.91,
        length = 0.1 + random() * 0.43
      const u = x + Math.cos(a) * length,
        v = z + Math.sin(a) * length
      const stroke = width * (1 - k / n)
      line(edge, stroke * 1.25, x, z, u, v)
      line(ink, stroke, x + 0.009, z + 0.009, u + 0.009, v + 0.009)
      if (random() < 0.54) polygon('#493e39', x, z, u, v, x + stroke * 1.91, z - stroke * 1.42)
      if (k % 5 === 1 && width > 0.03) crack(x, z, a + 1.23, Math.floor(n / 3), width * 0.44)
      x = u
      z = v
    }
  }

  const slabColors = isViolet
    ? ['#67616a', '#625e67', '#716971', '#666068', '#68636b']
    : ['#756f66', '#6b655f', '#716a64', '#716d68', '#6f6963']
  c.fillStyle = ink
  c.fillRect(-HALF_X, -HALF_Z, HALF_X * 2, HALF_Z * 2)
  for (let z = -HALF_Z; z < HALF_Z; z += 2.4) {
    for (let x = -HALF_X - random() * 2.2; x < HALF_X;) {
      const len = 2.3 + random() * 1.94
      c.fillStyle = pick(slabColors)
      c.fillRect(x, z, len, 2.4)
      line('#2d2929', 0.039, x, z + 2.4, x, z, x + len, z)
      line(edge + '87', 0.025, x + 0.037, z + 2.4, x + 0.037, z + 0.037, x + len, z + 0.037)
      wash(x + 0.03, z, 1.42, '#30231d45', 0.45)
      for (let j = 0; j < 7; j++) {
        const a = x + random() * len,
          v = random() ** 3 * 0.13
        polygon('#3c363462', a, z, a + random() * 0.23, z, a + v * 0.45, z + v)
      }
      if (random() < 0.44) crack(x, z, random(), 5, 0.033)
      x += len
    }
  }
  // Old oil stains and tyre arcs, under what remains of the boarding paint.
  for (let i = 0; i < 86; i++) {
    const x = (random() * 2 - 1) * HALF_X,
      z = (random() * 2 - 1) * HALF_Z,
      r = 0.32 + random() * 1.67
    wash(x, z, r, i % 4 ? '#36231c48' : '#27232965', 0.38 + random() * 0.71)
    for (let j = 0; j < 6; j++) {
      const a = x + random() * r - r / 2,
        b = z + random() * r - r / 2
      wash(a, b, 0.12 + random() * 0.44, '#3926223c')
    }
  }
  for (const radius of [10.35, 12.05]) {
    c.strokeStyle = '#15141b31'
    c.lineWidth = 0.21
    c.beginPath()
    c.arc(6, 7.88, radius, Math.PI * 1.15, Math.PI * 1.69)
    c.stroke()
  }
  c.save()
  c.globalAlpha = 0.74
  for (const z of [-5.7, -1.7]) {
    line('#cdc0a3', 0.078, -17, z, 20, z)
    c.setLineDash([1.13, 0.37])
    line('#bfb39f', 0.05, -17, z + 0.21, 20, z + 0.21)
    c.setLineDash([])
    for (let i = 0; i < 580; i++) {
      const x = -17 + random() * 37
      c.fillStyle = pick(slabColors)
      c.fillRect(x, z - 0.066 + random() * 0.28, 0.02 + random() ** 3 * 0.38, 0.015 + random() * 0.063)
    }
  }
  c.translate(-3.71, -3.69)
  c.rotate(-Math.PI / 2)
  c.font = '900 1.48px sans-serif'
  c.fillStyle = '#b9aa89'
  c.fillText('07', -0.84, 0.45)
  for (const dy of [-1.02, -0.75]) line('#d6a461', 0.093, -0.78, dy + 0.31, 0, dy, 0.78, dy + 0.31)
  c.restore()

  for (const [x, z, a] of [
    [-18, -4, 0.06],
    [-16, -11, 1.24],
    [4, -7, 0.93],
    [11, 4, 1.73],
    [14, 11, 3.83],
    [-9, 9, 4.7],
    [-0.81, 2.57, 4.13],
    [13, -6.8, 2.84],
  ]) {
    wash(x, z, 2.5, '#2d25247c')
    for (let i = 0; i < 4; i++) crack(x, z, a + random() - 0.5, 15 + i * 3, 0.054 + random() * 0.105)
  }
  // Drainage grates along the loading lane.
  for (const x of [-10.2, 1.4, 7.7, 14.4]) {
    c.fillStyle = '#312d2c'
    c.fillRect(x, -1.15, 1.83, 0.56)
    c.strokeStyle = '#84766a'
    c.lineWidth = 0.042
    c.strokeRect(x, -1.15, 1.83, 0.56)
    for (let j = 0; j < 18; j++) line('#736660', 0.046, x + 0.074 + j * 0.099, -1.12, x + 0.074 + j * 0.099, -0.63)
    wash(x + 0.2, -0.91, 1.04, '#3b1a075f')
  }

  // The salvage crew patched the pier with old sleepers. Paint individual
  // grain lines, warped knots, splinters and rusty nail heads in plank space.
  function timber(x: number, z: number, d: number, length: number) {
    c.save()
    c.translate(x, z)
    const warm = ['#785a43', '#856b55', '#685444', '#755c4c', '#625348']
    const cool = ['#685553', '#5c5050', '#756464', '#715f55', '#645454']
    c.fillStyle = pick(isViolet ? cool : warm)
    c.fillRect(0, 0, d, length)
    line('#241c19', 0.052, 0, length, 0, 0, d, 0)
    line('#b89a798b', 0.025, 0.041, length, 0.041, 0.046, d, 0.046)
    const knotX = 0.13 + random() * (d - 0.22),
      knotY = 0.43 + random() * (length - 0.85)
    for (let i = 0; i < 18; i++) {
      const at = 0.04 + random() * (d - 0.065)
      const start = random() * length,
        end = Math.min(length, start + random() * 1.71 + 0.28)
      c.beginPath()
      c.moveTo(at, start)
      const bend = (at < knotX ? -1 : 1) * 0.025
      c.bezierCurveTo(at + bend, start + 0.17, at + 0.013, end - 0.19, at, end)
      c.strokeStyle = i % 3 ? '#1f130f54' : '#f3d9b034'
      c.lineWidth = 0.011 + random() * 0.014
      c.stroke()
    }
    for (const rad of [0.071, 0.044, 0.023]) {
      c.beginPath()
      c.ellipse(knotX, knotY, rad, rad * 2.7, 0.03, 0, Math.PI * 2)
      c.strokeStyle = '#26170e69'
      c.lineWidth = 0.014
      c.stroke()
    }
    for (const s of [-1, 1]) {
      const end = s === -1 ? length : 0
      const u = 0.05 + random() * (d - 0.14)
      polygon('#231d1a', u, end, u + 0.068, end, u + 0.033, end + s * (0.12 + random() * 0.39))
      for (const v of [0.092, d - 0.093]) {
        const a = end + s * (0.18 + random() * 0.08)
        wash(v, a, 0.093, '#632e1986', 1.64)
        line(ink, 0.053, v - 0.023, a, v + 0.023, a)
        line('#beaa90', 0.014, v - 0.016, a - 0.021, v + 0.016, a - 0.021)
      }
    }
    c.restore()
  }
  c.save()
  c.beginPath()
  c.rect(-HALF_X, -HALF_Z, HALF_X * 2, HALF_Z + w.near)
  c.rect(-HALF_X, w.near, HALF_X + w.left - w.ramp, w.far - w.near)
  c.clip()
  for (let x = -HALF_X; x < HALF_X; x += 0.42) {
    const len = 2.96 + random() * 1.57
    timber(x, -HALF_Z, 0.42, len)
    timber(x, -HALF_Z + len, 0.42, HALF_Z + w.far - len)
  }
  c.restore()
  const start = w.left - w.ramp,
    end = w.right + w.ramp
  for (let x = start; x < end; x += 0.5) {
    timber(x, w.near, 0.5, w.far - w.near)
    if (x >= w.left && x < w.right) continue
    const tip = x + (x < w.left ? 0.39 : 0.09)
    line('#1f1b1b8c', 0.09, x + 0.25, w.near + 0.59, tip, (w.near + w.far) / 2, x + 0.25, w.far - 0.59)
    line('#a1876c', 0.031, x + 0.23, w.near + 0.59, tip - 0.02, (w.near + w.far) / 2, x + 0.23, w.far - 0.59)
  }
  for (const z of [w.near + 0.22, w.far - 0.22]) {
    line('#392f29', 0.24, start, z, end, z)
    c.setLineDash([0.46, 0.21])
    line('#b88a4e', 0.085, start, z, end, z)
    c.setLineDash([])
    line('#796352', 0.032, start, z + 0.14, end, z + 0.14)
  }

  for (const edge of rim) {
    c.save()
    c.translate(edge.horizontal ? edge.start : edge.at, edge.horizontal ? edge.at : edge.start)
    if (!edge.horizontal) c.transform(0, 1, 1, 0, 0, 0)
    c.scale(1, -edge.outward)
    const len = edge.end - edge.start
    line('#292529', 0.37, 0, 0.19, len, 0.19)
    line('#b69766', 0.061, 0, 0.41, len, 0.41)
    for (let i = 0.1; i < len - 0.18; i += 0.51) line('#a67b47', 0.17, i, 0.07, i + 0.18, 0.29)
    c.restore()
  }

  // Multiscale grain and chipped paint. Generate only one small noise tile.
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const grain = tile.getContext('2d')!
  const pixels = grain.createImageData(tile.width, tile.height)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = Math.floor(random() * 255)
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v
    pixels.data[i + 3] = 255
  }
  grain.putImageData(pixels, 0, 0)
  c.save()
  c.resetTransform()
  c.globalCompositeOperation = 'overlay'
  c.globalAlpha = 0.13
  c.drawImage(tile, 0, 0, size, size)
  c.globalAlpha = 0.085
  c.fillStyle = c.createPattern(tile, 'repeat')!
  c.fillRect(0, 0, size, size)
  c.restore()
  for (let i = 0; i < 5300; i++) {
    const x = (random() * 2 - 1) * HALF_X,
      z = (random() * 2 - 1) * HALF_Z
    c.fillStyle = random() < 0.45 ? '#1c151346' : '#d6cab636'
    c.fillRect(x, z, 0.013 + random() * 0.078, 0.012 + random() * 0.036)
  }

  // Low sunlight from the wreck. Draw the shadow silhouettes independently
  // of the ambient occlusion so the corners read even under broken roofs.
  const shade = isViolet ? '#191529' : '#251e23'
  const h = HALL
  c.fillStyle = shade + '76'
  c.fillRect(h.west, h.front, h.east - h.west, h.rear - h.front)
  for (const z of [h.front + 0.42, h.rear - 1.11, h.rear - 2.52]) line(shade + '63', 0.33, h.west, z, h.east, z + 0.47)
  line(shade + '91', 0.58, h.west, h.front + 0.99, h.west + 6, h.rear)
  line(shade + '85', 0.24, h.east, h.front, h.east - 4, h.rear)
  for (const x of [-3.4, 3.55]) {
    c.setLineDash([0.62, 0.29])
    line('#92704c', 0.075, x, h.front - 0.9, x, h.rear - 0.72)
    c.setLineDash([])
  }

  // Raised walk and ramps. The truss projects away from the deck itself.
  const shadow = c.createLinearGradient(0, w.near, 0, w.near - 0.9)
  shadow.addColorStop(0, shade + 'dd')
  shadow.addColorStop(1, shade + '00')
  c.fillStyle = shadow
  c.fillRect(start, w.near - 0.9, end - start, 0.9)
  const contact = c.createLinearGradient(0, w.far, 0, w.far + 0.66)
  contact.addColorStop(0, shade + 'ee')
  contact.addColorStop(1, shade + '00')
  c.fillStyle = contact
  c.fillRect(start, w.far, end - start, 0.66)
  for (const b of BLOCKS) {
    if (b.kind === 'breach') continue
    const x = b.x - b.hx,
      u = b.x + b.hx,
      z = b.z - b.hz,
      v = b.z + b.hz
    const dx = b.height * 1.45,
      dz = -b.height * 0.5
    polygon(shade + (b.kind === 'hall' ? '54' : '83'), x, z, x + dx, z + dz, u + dx, z + dz, u + dx, v + dz, u, v, x, v)
    if (b.kind === 'hall') {
      for (let q = x + 0.1; q < u; q += 0.76) line(shade + '48', 0.097, q, z, q + dx, z + dz)
    }
    c.shadowBlur = 42
    c.shadowColor = '#080509'
    c.fillStyle = '#130f138d'
    c.fillRect(x, z, b.hx * 2, b.hz * 2)
    c.shadowBlur = 0
    line(shade + '72', 0.124, x, z, u, z, u, v, x, v, x, z)
    for (const a of [x, u]) for (const d of [z, v]) wash(a, d, 0.71, shade + '84')
  }
  for (const [x, , z] of lamps) wash(x, z - 0.22, 2.2, isViolet ? '#ff9b442e' : '#ffb15942', 0.87)
  for (const stone of rubble) {
    const { x, z, radius: r } = stone
    wash(x + r * 0.51, z - r * 0.18, r * 1.92, '#110e0eda', 0.61)
  }
  tex.update(false)
  tex.anisotropicFilteringLevel = 4
  return tex
}
