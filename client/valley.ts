import { frostPass } from './frostPass'
import { buildShrines } from './shrines'
import { machineYard } from './machineYard'
import { buildFrontage } from './frontage'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import {
  doors,
  gateClearance,
  ridgeHeight,
  barnEaves,
  wrecks,
  plots,
  ridges,
  fieldBeds,
  servicePoles,
  tanks,
  pumps,
  platform,
  farmOffset,
} from '../shared/valley'
import { openingTicks, type Run } from '../shared/survival'
import { Scenery } from './scenery'
import { Halos } from './halos'
import { sign, terminal, wreck, light, wire, barn, pine, coveredBridge, tunnelVault } from './outskirts'
import { stations } from './market'

type P = [number, number, number]
type Transform = (p: P) => P
const local: Transform = ([x, y, z]) => [x, y, z + platform]
const iron = 0x23252b,
  brass = 0xb47c43,
  rim = 0x92816d,
  amber = 0xffb954,
  red = 0x9b3422
class Batch extends Scenery {
  constructor(private map: Transform) {
    super()
  }
  override face(c: number, points: P[], light = 1) {
    super.face(c, points.map(this.map), light)
  }
}
class Lights extends Halos {
  constructor(
    private target: Halos,
    private map: Transform,
  ) {
    super()
  }
  override add(x: number, y: number, z: number, green: boolean | 'cyan' = false) {
    this.target.add(...this.map([x, y, z]), green)
  }
}

function barriers(scene: Scene, paint: ShaderMaterial, make: (map?: Transform) => Batch, h: Halos) {
  const panels = doors.map((d) => {
    const map: Transform = ([u, y, v]) => [d.x + (d.alongX ? u : v), y, d.z + (d.alongX ? v : u)]
    const post = make(map),
      panel = new Batch(map)
    // The rolling steel shutter and lintel form one uninterrupted sight barrier.
    panel.box(0, gateClearance / 2, 0, 0.135, gateClearance, 8.04, 0x263236)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 14; j++) {
        const y = 0.17 + j * 0.334
        panel.box(side * 0.076, y, 0, 0.025, 0.298, 8, j % 3 === 0 ? 0x424749 : 0x394244)
        for (const s of [-1, 1]) panel.box(side * 0.093, y, 3.54 * s, 0.046, 0.069, 0.069, brass)
      }
      for (const s of [-1, 1])
        panel.beam([side * 0.18, 0.41, s * 0.12], [side * 0.18, 4.24, s * 3.86], 0.14, 0x705344)
    }
    const crown = d.id === 'gate' ? 6.14 : d.height
    post.box(0, (crown + gateClearance) / 2, 0, 0.83, crown - gateClearance, 8.26, 0x574c45)
    if (d.id !== 'gate' && d.id !== 'tunnel') {
      for (const s of [-1, 1]) {
        post.box(0, crown * 0.5, s * 4.55, 1.52, crown, 1.11, 0x63554a)
        post.taper(0, crown, s * 4.55, 0.61, 1.14, 0.79, iron, 8)
        for (const y of [0.5, 4.78, crown - 0.58]) post.box(0, y, s * 4.55, 1.78, 0.31, 1.38, rim)
        post.box(0, crown - 0.35, 0, 1.33, 0.4, 9.21, iron)
        post.box(0.46 * s, 7.21, 0, 0.16, 2.38, 6.1, iron)
        for (let j = 0; j < 11; j++) post.box(0.59 * s, 6.25 + j * 0.19, 0, 0.22, 0.11, 5.81, 0x554c44)
        for (const u of [-2.88, -1.47, 0, 1.47, 2.88]) post.box(s * 0.71, 7.23, u, 0.11, 2.37, 0.13, brass)
        for (const u of [-3.23, 3.23]) {
          post.box(0.59 * s, 5.6, u, 0.17, 0.13, 1.02, amber)
          h.add(...map([0.72 * s, 5.6, u]))
        }
      }
      for (let j = 0; j < 6; j++)
        post.box(0, crown + 0.04 + j * 0.25, 0, 1.34, 0.26, 6.68 - j * 0.85, 0x494142)
    }
    for (const s of [-1, 1]) {
      post.box(0, 2.6, 4.24 * s, 0.84, 5.2, 0.52, iron)
      for (const y of [0.35, 1.11, 4.56, 5.05]) post.box(0, y, 4.24 * s, 0.91, 0.16, 0.62, brass)
      for (const side of [-1, 1]) {
        post.box(0.46 * side, 3.5, 4.24 * s, 0.15, 0.57, 0.21, amber)
        h.add(...map([0.56 * side, 3.5, 4.24 * s]))
        panel.beam([0.155 * side, 0.36, 3.87 * s], [0.155 * side, 3.93, 0], 0.18, brass)
      }
    }
    post.box(0, gateClearance + 0.24, 0, 1.01, 0.48, 8.9, iron)
    for (let j = -9; j <= 9; j++) panel.box(0, 2.36, j * 0.422, 0.19, 4.68, 0.125, iron)
    for (const y of [0.27, 1.38, 1.89, 4.41]) panel.box(0, y, 0, 0.32, 0.2, 8, iron)
    panel.box(0, 1.64, 0, 0.28, 0.39, 8, 0x42322b)
    for (let j = -8; j <= 8; j++)
      panel.beam([0, 1.43, j * 0.45 - 0.1], [0, 1.84, j * 0.45 + 0.1], 0.32, j % 2 ? brass : 0x5c4232)
    for (const side of [-1, 1]) {
      panel.box(0.24 * side, 2.42, 0, 0.14, 1.36, 1.48, iron)
      for (const s of [-1, 1]) {
        panel.beam([0.34 * side, 2.42 + 0.5 * s, 0], [0.34 * side, 2.42, 0.51], 0.089, amber)
        panel.beam([0.34 * side, 2.42 + 0.5 * s, 0], [0.34 * side, 2.42, -0.51], 0.089, amber)
      }
    }
    return { id: d.id, mesh: panel.finish(scene, paint, d.name) }
  })
  return (run: Run | undefined, tick: number) => {
    for (const { id, mesh } of panels) {
      const opened = run?.unlocked?.[id]
      const t = opened === undefined ? 0 : Math.min(1, Math.max(0, (tick - opened) / openingTicks))
      mesh.position.y = t * t * (3 - 2 * t) * 4.85
      mesh.setEnabled(t < 1)
    }
  }
}

export function buildValley(scene: Scene, paint: ShaderMaterial) {
  const batches: Scenery[] = [],
    halos = new Halos(),
    h = new Lights(halos, local)
  const make = (map: Transform = local) => {
    const g = new Batch(map)
    batches.push(g)
    return g
  }
  function place(map: Transform, draw: (g: Batch, h: Lights) => void) {
    draw(make(map), new Lights(halos, map))
  }
  place(
    ([x, y, z]) =>
      local([
        x,
        y + Math.max(0, Math.min(2.15, (y - 6.1) * 2.65)),
        Math.sign(z) * (Math.abs(z) <= 8 ? Math.abs(z) : 8 + (Math.abs(z) - 8) * (z > 0 ? 0.7 : 0.5)),
      ]),
    (g, l) => terminal(() => g, l),
  )
  place(
    ([x, y, z]) => local([49 + ((x - 87) * 20) / 17, y, z - 12]),
    (g, l) => coveredBridge(() => g, l),
  )
  place(
    ([x, y, z]) => local([-18 + z + 12, y, -9 - ((x - 87) * 46) / 17]),
    (g, l) => tunnelVault(g, l),
  )
  place(
    ([x, y, z]) =>
      local([
        x + farmOffset[0],
        Math.abs(z) < 7.8 && x > 119.9 && x < 136.2
          ? y + Math.max(0, Math.min(1, (y - 4.79) / 0.13)) * (barnEaves - 6.18)
          : z <= -15.75 && x > 117 && x < 133
            ? (y * 9.6) / 5.52
            : y,
        z + farmOffset[1],
      ]),
    (g, l) => barn(() => g, l),
  )
  const loft = make()
  for (const side of [-1, 1]) {
    const x = 155 + side * 7.26
    for (const z of [-70.95, -68.05, -61.95, -59.05]) loft.box(x, 6.45, z, 0.12, 3.54, 0.15, 0x9a8161)
    for (const s of [-1, 1]) {
      loft.beam([x, 4.85, -65 + s * 3.06], [x, 8.48, -65 + s * 5.96], 0.17, 0x9a8161)
      loft.beam([x, 8.48, -65 + s * 3.06], [x, 4.85, -65 + s * 5.96], 0.17, 0x9a8161)
    }
    loft.box(x, 6.62, -65, 0.14, 3.42, 5.63, iron)
    for (let i = 0; i < 16; i++)
      loft.box(x + side * 0.12, 6.63, -67.61 + i * 0.35, 0.14, 3.31, 0.32, i % 3 ? 0x733125 : 0x5b2b21)
    for (const z of [-67.58, -65, -62.42]) loft.box(x + side * 0.25, 6.62, z, 0.18, 3.53, 0.145, 0xb09e83)
    for (const y of [5.06, 8.24]) loft.box(x + side * 0.25, y, -65, 0.18, 0.17, 5.71, 0xb09e83)
    loft.box(x + side * 0.28, 4.95, -65, 0.95, 0.18, 6.03, 0x3e3029)
  }
  for (const [u, v] of wrecks) wreck(make(([x, y, z]) => local([x - 40 + u, y, z + 3 + v])))
  const shops = make((p) => p)
  stations(() => shops, halos, scene)
  const imported = scene.getMeshByName('valley-diner') !== null
  for (const [i, p] of plots.entries()) {
    if (imported && (p.style === 'diner' || p.style === 'gas')) continue
    buildFrontage(make(), h, p, i)
  }
  if (imported) {
    const g = make()
    // Reclaimed sheet metal, a double neon border and the enamel coffee cup.
    const board = (word: string, x: number, y: number, z: number, size: number) => {
      const w = (word.length * 1.17 + 0.54) * size
      g.box(x, y, z, w, 1.52 * size, 0.29, iron)
      const neon = make(([u, v, k]) => local([x + k, v, z + 0.18 - u]))
      sign(neon, word, 0, y, 0, size, 0x4deaff)
      for (const s of [-1, 1]) {
        g.box(x, y + s * size * 0.735, z + 0.155, w + 0.09, 0.052, 0.09, amber)
        g.box(x + s * w * 0.5, y, z + 0.155, 0.056, size * 1.51, 0.09, amber)
      }
      h.add(x, y, z + 0.22, 'cyan')
    }
    board('DINER', 7, 5.83, -72.12, 1.05)
    // The bakery shell has opaque glass. Fit the existing arched reveals
    // with mullions, torn shades and boarded panes on the abandoned side.
    for (const [i, x] of [1.58, 8.85, 12.56].entries()) {
      const z = -72.869
      g.box(x, 1.96, z, 2.27, 2.12, 0.071, iron)
      for (const side of [-1, 1]) {
        for (const half of [-1, 1]) {
          const u = x + side * 0.543,
            v = 1.96 + half * 0.505
          const lit = i === 1 || (i === 2 && half > 0)
          g.box(u, v, z + 0.052, 1.014, 0.939, 0.035, lit ? 0xffaf55 : 0x233141)
          if (lit) {
            for (let j = 0; j < 6; j++)
              g.box(u, v + 0.408 - j * 0.147, z + 0.079, 1.024, 0.032, 0.039, 0x775045)
          } else {
            g.face(0x374052, [
              [u - 0.49, v + 0.44, z + 0.076],
              [u - 0.49, v - 0.25, z + 0.076],
              [u + 0.31, v + 0.44, z + 0.076],
            ])
          }
        }
      }
      if (i === 1) h.add(x, 2.25, z + 0.14)
      else
        for (const j of [0, 1]) {
          const v = 1.43 + j * 0.55,
            r = j ? -0.21 : 0.34
          for (const d of [-0.055, 0.055])
            g.beam(
              [x - 1.29, v - r + d, z + 0.14 + j * 0.13],
              [x + 1.23, v + r + d, z + 0.14 + j * 0.13],
              0.154,
              d > 0 ? 0x62412d : 0x795337,
            )
        }
    }
    for (const x of [3.95, 10.05]) g.box(x, 5.69, -72.55, 0.15, 1.89, 0.94, iron)
    for (const x of [0, 14]) light(g, h, x, 3.54, -72.68)
    wire(g, [0.4, 6.52, -72.56], [14.5, 6.1, -72.62], 0.64, 0.045)
    for (let i = 0; i < 14; i++) {
      const t = i / 13,
        x = 0.4 + 14.1 * t,
        y = 6.52 - 0.42 * t - 2.56 * t * (1 - t)
      g.box(x, y - 0.07, -72.59, 0.065, 0.18, 0.065, iron)
      g.taper(x, y - 0.23, -72.59, 0.12, 0.064, 0.043, i === 3 || i === 10 ? iron : amber, 6)
      if (i % 3 === 0) h.add(x, y - 0.22, -72.52)
    }
    for (const x of [26, 35]) {
      g.box(x, 4.75, -77.7, 0.22, 6.5, 0.19, iron)
      light(g, h, x, 4.28, -76.56)
    }
    board('GAS', 31.55, 5.47, -68.58, 0.81)
    for (const x of [30.44, 32.66]) g.box(x, 5.51, -68.97, 0.16, 1.34, 0.86, iron)
    for (const x of [25.5, 34.5]) {
      g.box(x, 4.51, -71.55, 2.11, 0.065, 0.19, amber)
      h.add(x, 4.41, -71.55)
    }
  } else {
    const gas = make()
    gas.box(30, 4.44, -72, 16, 0.47, 5.6, iron)
    for (const y of [4.32, 4.61]) gas.box(30, y, -72, 16.1, 0.1, 5.68, amber)
    for (const [a, b, d, e] of pumps) {
      const x = (a + b) / 2,
        z = (d + e) / 2
      gas.box(x, 0.2, z, b - a, 0.4, e - d, rim)
      gas.box(x, 2.13, z, 0.45, 4.26, 0.45, iron)
      for (const s of [-1, 1]) {
        gas.box(x + 0.54 * s, 0.88, z, 0.7, 1.45, 0.63, red)
        gas.box(x + 0.54 * s, 1.67, z, 0.73, 0.77, 0.71, rim)
        gas.box(x + 0.54 * s, 1.69, z + 0.36, 0.59, 0.38, 0.034, iron)
        gas.box(x + 0.54 * s, 1.75, z + 0.39, 0.51, 0.1, 0.041, amber)
      }
      light(gas, h, x, 4.13, z + 0.87)
    }
  }
  const works = make()
  for (const [a, b, d, e] of tanks) {
    const x = (a + b) / 2,
      z = (d + e) / 2
    works.box(x, 0.35, z, b - a, 0.7, e - d, 0x706b61)
    works.taper(x, 0.7, z, 3.58, 1.84, 1.84, 0x525354, 16)
    for (const y of [1, 2.8, 4.1]) works.taper(x, y, z, 0.2, 1.93, 1.93, iron, 16)
    for (const s of [-1, 0, 1]) {
      works.taper(x + s * 0.87, 4.26, z, 0.95, 0.18, 0.18, brass, 8)
      for (let i = 0; i < 5; i++) works.taper(x + s * 0.87, 4.42 + i * 0.14, z, 0.077, 0.29, 0.29, iron, 8)
    }
  }
  for (const [a, b, d, e] of fieldBeds) {
    const field = make()
    for (let x = a; x < b; x += 0.74)
      for (let z = d; z < e; z += 0.52) {
        const n = x * 53 + z * 13,
          u = x + 0.14 * Math.sin(n),
          v = z + 0.16 * Math.cos(n),
          k = 1.54 + 0.42 * Math.cos(n * 16)
        field.face(0x958053, [
          [u - 0.042, 0, v],
          [u + 0.04, 0, v],
          [u + 0.05, k + 0.3, v + 0.08],
        ])
        for (let j = 0; j < 5; j++) {
          const t = j * 2.35 + n,
            y = k * (0.28 + 0.134 * j),
            dx = 0.43 * Math.sin(t),
            dz = 0.43 * Math.cos(t)
          field.face(j > 3 ? 0x98904b : 0x5a6c38, [
            [u, y, v],
            [u + dx * 0.5 + 0.09, y + 0.46, v + dz * 0.5],
            [u + dx, y + 0.29, v + dz],
            [u + dx * 0.5 - 0.09, y + 0.35, v + dz * 0.5],
          ])
        }
      }
  }
  const poles = make()
  servicePoles.forEach(([x, z], i) => {
    poles.taper(x, 0, z, 7.56, 0.156, 0.124, 0x47312b, 8)
    poles.box(x, 7, z, 0.17, 0.18, 2.39, iron)
    if (i === 0 || i === 1 || i === 4 || i === 14) return
    const [u, v] = servicePoles[i - 1]
    for (const s of [-1, 1]) wire(poles, [u, 7, v + s], [x, 7, z + s], 1.28)
  })
  const transit = frostPass(scene, paint)
  const shrines = buildShrines(scene, paint)
  landscape(make)
  const barriersUpdate = barriers(scene, paint, make, halos)
  const machines = imported ? machineYard(scene, paint, halos) : undefined
  const gateMotion = (run: Run | undefined, tick: number) => {
    transit(run, tick)
    shrines(tick)
    barriersUpdate(run, tick)
    machines?.(run, tick)
  }
  for (const g of batches) g.finish(scene, paint, 'Aschental').freezeWorldMatrix()
  return { halos: halos.finish(scene), gateMotion }
}

function landscape(make: (map?: Transform) => Batch) {
  let seed = 3412
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  function rail(g: Batch, x: number, z: number, u: number, v: number, tall = false) {
    const n = Math.ceil(Math.hypot(u - x, v - z) / 2.95)
    const height = tall ? 2.36 : 1.04
    const pos = (i: number, y: number): P => [x + ((u - x) * i) / n, y, z + ((v - z) * i) / n]
    for (let i = 0; i <= n; i++) {
      const [px, , pz] = pos(i, 0)
      g.box(px, height * 0.51, pz, 0.16, height * 1.08, 0.16, iron)
      if (tall && i < n) {
        g.beam(pos(i, 0.1), pos(i + 1, height), 0.066, 0x645953)
        g.beam(pos(i, height), pos(i + 1, 0.1), 0.066, 0x645953)
      }
    }
    for (const y of [0.23, height * 0.62, height]) g.beam([x, y, z], [u, y, v], 0.11, rim)
  }
  const shore = make()
  // Only the exposed bank receives a railing. The timber bridge supplies its own.
  for (const [x, z, u, v] of [
    [69, 4, 69, 11],
    [69, -4, 69, -17],
    [69, -17, 61, -17],
    [61, -17, 61, -22],
    [61, -22, 55, -22],
    [55, -22, 55, -32],
    [55, -32, 48, -32],
    [48, -32, 48, -21],
  ])
    rail(shore, x, z, u, v)
  for (const [x, z, u, v] of [
    [-34, 22, 180, 22],
    [180, 22, 180, -88],
    [180, -88, -34, -88],
    [-34, -88, -34, -4],
    [-34, 4, -34, 22],
  ])
    rail(shore, x, z, u, v, true)
  for (const rect of ridges) {
    const [a, b, d, e] = rect,
      g = make(),
      w = b - a,
      l = e - d,
      H = ridgeHeight(rect)
    if (a === 106 && b === 110) {
      // The old power station retaining wall runs the length of the eastern slope.
      g.box(108, H * 0.5, (d + e) / 2, 3.54, H, l, 0x64554c)
      for (const y of [0.37, 3.48, 8.52, H - 0.46]) g.box(108, y, (d + e) / 2, 3.98, 0.37, l, 0x897362)
      const count = Math.ceil(l / 5.6)
      for (let i = 0; i < count; i++) {
        const span = l / count,
          z = d + (i + 0.5) * span
        for (const s of [-1, 1]) {
          const x = 108 + s * 1.79
          const at = (t: number, r: number): P => [x + s * 0.094, 5.75 + r * Math.sin(t), z + r * Math.cos(t)]
          const r = span * 0.37
          g.box(x, 3.14, z, 0.045, 5.23, r * 2, 0x383335)
          for (let j = 0; j < 12; j++) {
            const t = (j * Math.PI) / 12,
              u = ((j + 1) * Math.PI) / 12
            g.face(0x383335, [[x, 5.74, z], at(t, r), at(u, r)])
            g.face(j % 2 ? 0x917d69 : 0x736353, [at(t, r), at(t, r + 0.28), at(u, r + 0.28), at(u, r)])
          }
          for (const v of [-1, 1]) g.box(x, 3.14, z + v * (r + 0.14), 0.32, 5.28, 0.28, 0x837060)
          for (let j = -2; j <= 2; j++) g.box(x + s * 0.16, 3.27, z + j * r * 0.37, 0.12, 5.65, 0.084, iron)
          g.box(x, 5.93, z - span * 0.5 + 0.22, 0.41, 11.86, 0.45, 0x574e48)
          for (let j = -2; j <= 2; j++)
            g.box(x + s * 0.05, 10.22, z + j * 0.56, 0.13, 1.53, 0.39, (i + j) % 5 === 0 ? amber : iron)
        }
      }
      for (const s of [-1, 1]) g.beam([108 + s, H + 0.4, d], [108 + s, H + 0.4, e], 0.81, 0x713b29)
      continue
    }
    const cols = Math.max(2, Math.ceil(w / 2.63)),
      rows = Math.max(2, Math.ceil(l / 2.63))
    const points: P[][] = []
    for (let i = 0; i <= cols; i++) {
      const row: P[] = []
      for (let j = 0; j <= rows; j++) {
        const edge = Math.min(i, j, cols - i, rows - j)
        const u = a + (i * w) / cols + (i && i < cols ? (((rnd() - 0.5) * w) / cols) * 0.74 : 0),
          v = d + (j * l) / rows + (j && j < rows ? (((rnd() - 0.5) * l) / rows) * 0.74 : 0)
        const rise = 1.6 * Math.sin(0.28 * u + 0.17 * v) + 1.2 * Math.cos(0.51 * v - 0.08 * u)
        const y = H + (edge === 0 ? Math.max(-0.69, 0.55 * rise) + rnd() * 1.34 : 2.17 + rise + rnd() * 2.49)
        row.push([u, y, v])
        if (edge && rnd() < (b <= 25 ? 0.69 : 0.36))
          pine(makeTreeBase(g, y), u, v, 4.2 + rnd() * 8.6, Math.floor(rnd() * 500))
      }
      points.push(row)
    }
    // A continuous skirt seals the boundary. Split basalt strata, scree and roots
    // are inset into the footprint, with vegetation above the collision line.
    function slope(p: P, q: P, nx: number, nz: number) {
      if ((p[0] === -22 && q[0] === -22 && nx < 0) || (p[0] === -14 && q[0] === -14 && nx > 0)) return
      const top = (t: P, s: number): P => [t[0] + s * nx, t[1], t[2] + s * nz]
      const base = (t: P): P => [t[0], -0.12, t[2]]
      g.face(0x302a2b, [base(p), base(q), q, p], 0.83)
      // Irregular vertical fractures, with ledges that remain inside the ridge at foot level.
      const colors = [0x483432, 0x443335, 0x423435, 0x523c35, 0x363039, 0x3d3333]
      const depth = 0.11 + rnd() * 0.175
      const section = (frac: number) => {
        const lean = (rnd() - 0.5) * 0.24
        return [0, 0.16 + rnd() * 0.12, 0.69 + rnd() * 0.09, 1].map((t, j): P => {
          const f = t + lean * frac,
            off = j === 0 || j === 3 ? 0.015 : depth * (0.65 + rnd() * 0.38)
          return [
            p[0] + (q[0] - p[0]) * f - nx * off,
            (p[1] + (q[1] - p[1]) * f) * frac - 0.09,
            p[2] + (q[2] - p[2]) * f - nz * off,
          ]
        })
      }
      let lower = section(0)
      const n = 2 + Math.floor(rnd() * 3)
      for (let k = 1; k <= n; k++) {
        const upper = section(k === n ? 1 : (k + rnd() * 0.74 - 0.37) / n)
        const c = colors[Math.floor(rnd() * colors.length)]
        for (let j = 0; j < 3; j++) {
          const dim = [0.83, 1, 0.65][j]
          g.face(c, [lower[j], lower[j + 1], upper[j + 1]], dim)
          g.face(c, [lower[j], upper[j + 1], upper[j]], dim * (0.9 + rnd() * 0.18))
        }
        if (k < n && rnd() > 0.42) g.beam(upper[1], upper[2], 0.067, 0x292329)
        lower = upper
      }
      if (rnd() > 0.48) {
        const start = top(p, -0.13)
        let end = start
        for (let j = 0; j < 4; j++) {
          const next: P = [
            end[0] + nz * (rnd() - 0.5) * 0.8,
            end[1] - 0.57 - rnd() * 0.81,
            end[2] - nx * (rnd() - 0.5) * 0.8,
          ]
          g.beam(end, next, 0.14 - 0.025 * j, 0x312a25)
          end = next
        }
      }
      for (let j = 0; j < 4; j++) {
        const f = rnd(),
          x = p[0] + (q[0] - p[0]) * f,
          z = p[2] + (q[2] - p[2]) * f
        const size = 0.21 + rnd() * 0.58
        g.taper(
          x + nx * (size - 0.12),
          -0.15,
          z + nz * (size - 0.12),
          0.34 + rnd() * 1.48,
          size,
          size * 0.46,
          0x60524a,
          6,
        )
      }
    }
    for (let i = 0; i <= cols; i++)
      for (let j = 0; j <= rows; j++) {
        const p = points[i][j]
        if (i && j) {
          const q = points[i - 1][j - 1],
            r = points[i][j - 1],
            s = points[i - 1][j]
          g.face(0x454239, [p, q, r], 0.74 + 0.33 * rnd())
          g.face(0x383b33, [p, s, q], 0.86 + 0.44 * rnd())
        }
        if (i && (j === 0 || j === rows)) slope(p, points[i - 1][j], 0, j === 0 ? 1 : -1)
        if (j && (i === 0 || i === cols)) slope(p, points[i][j - 1], i === 0 ? 1 : -1, 0)
      }
  }

  // Continue the forest above the arched tunnel lining.
  const crest = make()
  crest.box(-18, 9.18, -32, 8.2, 3.32, 46, 0x413b39)
  for (let i = 0; i < 20; i++)
    pine(makeTreeBase(crest, 10.74), -21 + rnd() * 6, -10 - rnd() * 43, 5 + rnd() * 6, i)
  for (let side = 0; side < 4; side++) {
    const g = make()
    for (let i = 0; i < 48; i++) {
      const x = side < 2 ? -43 + rnd() * 239 : side === 2 ? -38 - rnd() * 14 : 184 + rnd() * 14
      const z = side < 2 ? (side === 0 ? 26 + rnd() * 18 : -92 - rnd() * 18) : -94 + rnd() * 124
      if (side === 2 && Math.abs(z) < 18) continue
      g.taper(x, -8, z, 10 + rnd() * 13, 10 + rnd() * 9, 1 + rnd() * 4, side < 2 ? 0x39383f : 0x34323a, 7)
    }
  }
}
// Keep the trees in their terrain batch to avoid one draw call per pine.
function makeTreeBase(g: Batch, y: number) {
  return new (class extends Scenery {
    override face(c: number, points: P[], light = 1) {
      g.face(
        c,
        points.map(([x, v, z]): P => [x, v + y - 1, z]),
        light,
      )
    }
  })()
}
