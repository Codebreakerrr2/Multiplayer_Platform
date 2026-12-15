import { isViolet } from './art'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import { BLOCKS, HALF_X, HALF_Z, TERRACES, groundAt } from '../shared/level'

// Partition at the server's land/water boundaries. Coalescing adjacent exposed
// sides gives the rails, fascia and paint exactly the same outline as the floor.
const breaches = BLOCKS.filter((b) => b.kind === 'breach')
const split = (n: number[]) => [...new Set(n)].sort((a, b) => a - b)
const xs = split([
  -HALF_X,
  HALF_X,
  ...TERRACES.flatMap((w) => [w.left - w.ramp, w.left, w.right, w.right + w.ramp]),
  ...breaches.flatMap((b) => [b.x - b.hx, b.x + b.hx]),
])
const zs = split([
  -HALF_Z,
  HALF_Z,
  ...TERRACES.flatMap((w) => [w.near, w.far]),
  ...breaches.flatMap((b) => [b.z - b.hz, b.z + b.hz]),
])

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
      if (
        last &&
        last.horizontal === horizontal &&
        last.at === at &&
        last.outward === outward &&
        last.end === start
      )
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
  const mesh = new Mesh('Aschenstadt', scene),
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
    [-25, -1, 1.8, 1],
    [-29, 8, 1.6, 0],
    [-34, -6.8, 1.4, 1],
    [-36, 4, 1.7, 1],
    [23.4, -3, 1.4, 0],
    [32, 7.2, 1.9, 1],
    [37, 4, 1.3, 1],
    [29, -11.8, 1.7, 0],
    [11, 10.2, 1.9, 1],
    [-11, 16.9, 2, 1],
    [-9, -14, 2, 0],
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
      if (groundAt(u, v) > 0 || BLOCKS.some((b) => Math.abs(u - b.x) < b.hx && Math.abs(v - b.z) < b.hz))
        continue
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
  // Quarter-specific street surfaces and worn foundry markings.
  for (let z = -24; z < 24; z += 0.55)
    for (let x = -44 + (Math.round(z / 0.55) % 2) * 0.44; x < 18; x += 0.92) {
      if (Math.abs(z - 15) < 1.9 || Math.abs(z + 12.6) < 1.4) continue
      line('#231b1852', 0.044, x, z, x + 0.92, z, x + 0.92, z + 0.55)
    }
  for (const z of [15, -12.6]) {
    c.fillStyle = '#2523295e'
    c.fillRect(-44, z - 1.42, 88, 2.84)
    for (let x = -44; x < 44; x += 3) line('#caa97780', 0.1, x, z, x + 1.6, z)
  }
  for (let x = 19; x < 44; x += 1.2) line('#e1a34b99', 0.24, x, 9, x + 0.65, 9.7)
  for (const r of [2.4, 2.62, 4.3]) {
    c.beginPath()
    c.arc(-9.5, -4, r, 0, Math.PI * 2)
    c.strokeStyle = '#c9ac82'
    c.lineWidth = 0.11
    c.stroke()
  }
  for (const w of TERRACES) {
    const l = w.left - w.ramp,
      r = w.right + w.ramp
    c.fillStyle = '#51473e'
    c.fillRect(l, w.near, r - l, w.far - w.near)
    for (let x = l; x < r; x += 0.38) line('#baa48c85', 0.046, x, w.near, x, w.far)
    for (const z of [w.near + 0.1, w.far - 0.1]) line('#e9b568', 0.14, l, z, r, z)
  }
  const shade = '#1b1519'
  for (const b of BLOCKS) {
    if (b.kind === 'breach') continue
    const x = b.x - b.hx,
      u = b.x + b.hx,
      z = b.z - b.hz,
      v = b.z + b.hz
    const dx = b.height * 1.45,
      dz = -b.height * 0.5
    polygon(
      shade + (b.kind === 'hall' ? '54' : '83'),
      x,
      z,
      x + dx,
      z + dz,
      u + dx,
      z + dz,
      u + dx,
      v + dz,
      u,
      v,
      x,
      v,
    )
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
