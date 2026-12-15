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
  const size = 4096
  const tex = new DynamicTexture('Fährterminal', { width: size, height: 1536 }, scene, true)
  const c = tex.getContext() as CanvasRenderingContext2D
  c.scale(size / (HALF_X * 2), 1536 / (HALF_Z * 2))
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

  const slate = ['#62605d', '#585859', '#666561', '#595858', '#545457', '#655f59']
  c.fillStyle = '#242123'
  c.fillRect(-HALF_X, -HALF_Z, 2 * HALF_X, 2 * HALF_Z)
  for (let z = -HALF_Z; z < HALF_Z; z += 0.42) {
    for (let x = -HALF_X - random(); x < HALF_X; ) {
      const w = 0.5 + random() * 0.5
      c.fillStyle = pick(slate)
      c.fillRect(x + 0.018, z + 0.015, w - 0.03, 0.394)
      line('#beb2a353', 0.035, x + 0.045, z + 0.35, x + 0.045, z + 0.04, x + w - 0.08, z + 0.04)
      if (random() < 0.055) crack(x, z, random() * 3, 3, 0.025)
      x += w
    }
  }
  // Muddy wheel ruts split around the burial pool.
  for (const side of [-1, 1]) {
    for (const [offset, width, color] of [
      [0, 3.1, '#36271f87'],
      [-0.74, 0.2, '#221b19b0'],
      [0.74, 0.2, '#221b19b0'],
    ] as const) {
      c.beginPath()
      c.moveTo(-HALF_X, -3 + offset)
      c.lineTo(-21, -3 + offset)
      c.bezierCurveTo(-15, -3 + offset + side * 6, -8, -3 + offset + side * 6, 1, -3 + offset)
      c.quadraticCurveTo(13, -3 + offset, 18, offset)
      c.lineTo(HALF_X, offset)
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    }
  }
  for (let n = 0; n < 460; n++)
    wash((random() * 2 - 1) * HALF_X, (random() * 2 - 1) * HALF_Z, 0.3 + random() * 2.2, '#1c151456', 0.65)
  for (const w of TERRACES) {
    for (const start of [w.left - w.ramp, w.right])
      for (let x = start; x < start + w.ramp; x += 0.34) {
        line('#171518', 0.066, x, w.near, x, w.far)
        line('#d0bfa4aa', 0.048, x + 0.06, w.near, x + 0.06, w.far)
      }
    for (const z of [w.near + 0.12, w.far - 0.12])
      line('#baad94', 0.2, w.left - w.ramp, z, w.right + w.ramp, z)
  }
  for (let i = 0; i < 110; i++) {
    const a = random() * Math.PI * 2,
      r = 2.7 + random() * 1.08
    wash(-10 + r * Math.cos(a), -3.75 + r * Math.sin(a), 0.24 + random() * 0.54, '#501f1acf')
  }
  // Paint the route once, underneath the static occlusion pass.
  c.save()
  c.fillStyle = '#483c31'
  c.fillRect(85, -28, HALF_X - 85, 56)
  for (let i = 0; i < 2900; i++) {
    const x = 85 + random() * (HALF_X - 85),
      z = random() * 56 - 28
    wash(x, z, 0.15 + random() * 1.5, i % 2 ? '#201b1a99' : '#80734c70', 0.72)
  }
  function road(side: number, offset: number, width: number, colour: string, dash: number[] = []) {
    c.beginPath()
    c.moveTo(20, offset)
    c.bezierCurveTo(32, offset - 1, 39, offset, 52, offset)
    c.bezierCurveTo(63, offset, 65, offset + side * 5.8, 73, offset + side * 6.2)
    c.bezierCurveTo(78, offset + side * 6.2, 81, offset + side * 12, 87, offset + side * 12)
    c.lineTo(103, offset + side * 12)
    c.bezierCurveTo(109, offset + side * 12, 111, offset + side * 1.5, 119, offset)
    c.lineTo(119.3, offset)
    c.lineWidth = width
    c.setLineDash(dash)
    c.strokeStyle = colour
    c.stroke()
  }
  for (const [width, col] of [
    [8.9, '#292425'],
    [8.47, '#796c5d'],
    [8.27, '#27272c'],
    [7.94, '#39393e'],
  ] as const)
    for (const side of [-1, 1]) road(side, 0, width, col)
  for (const side of [-1, 1]) {
    for (const o of [-2.4, -1.38, 1.38, 2.4]) road(side, o, 0.35, '#17182060')
    road(side, 3.68 * side, 0.088, '#978668')
    road(side, 0.125 * side, 0.106, '#bf873f', [2.1, 1.76])
  }
  c.setLineDash([])
  for (let i = -5; i <= 5; i++) (c.fillStyle = '#b8aa8a99'), c.fillRect(42.1, i * 0.67, 1.56, 0.31)
  for (let i = 0; i < 2400; i++) {
    const x = 18 + random() * 124,
      z = random() * 35 - 17.5
    wash(x, z, 0.11 + random() * 0.86, i % 3 ? '#13131a77' : '#a597783d', 0.5)
  }
  for (let i = 0; i < 130; i++)
    crack(
      21 + random() * 105,
      random() * 24 - 12,
      random() * 6,
      3 + Math.floor(random() * 4),
      0.02 + random() * 0.065,
    )
  c.restore()

  for (let j = 0; j < 1250; j++) {
    const x = 103 + random() * 39,
      z = random() * 56 - 28
    wash(x, z, 0.29 + random() * 2.2, '#48342999', 0.67)
  }
  for (let i = 0; i < 44; i++) {
    const x = 121 + 0.317 * i
    c.fillStyle = i % 3 ? '#443129' : '#523a2f'
    c.fillRect(x, -7, 0.314, 14)
    for (const z of [-4.7, -1.3, 1.3, 4.7]) line('#140e0c96', 0.026, x, z, x + 0.32, z)
  }
  const shade = '#1b1519'
  for (const b of BLOCKS) {
    if (b.kind === 'breach' || b.kind === 'pit') continue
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
