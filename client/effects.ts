import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Constants } from '@babylonjs/core/Engines/constants'
import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import {
  DURATION, HZ, MAG, RADIUS, RELOAD, clear, walkable,
  type Core, type Player, type Point,
} from '../shared/game'

const tau = Math.PI * 2
const cyan = '#49ffef'
const ice = '#e9ffff'
const ink = '#102235'
const orange = '#ff5323'

function palette(scene: Scene) {
  const materials = new Map<string, StandardMaterial>()
  return (hex: string, luminous = false) => {
    const key = hex + luminous
    const cached = materials.get(key)
    if (cached) return cached
    const material = new StandardMaterial(key, scene)
    const color = Color3.FromHexString(hex)
    material.disableLighting = luminous
    material.emissiveColor = color.scale(luminous ? 1 : 0.26)
    material.diffuseColor = luminous ? Color3.Black() : color.scale(0.87)
    material.specularColor.setAll(0.16)
    material.fogEnabled = !luminous
    if (luminous) material.backFaceCulling = false
    materials.set(key, material)
    return material
  }
}

// A radial falloff for local glow without a full scene post-processing pass.
function glows(scene: Scene) {
  const pixels = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 64 * 64; i++) {
    const d = Math.hypot(i % 64 - 31.5, (i >> 6) - 31.5) / 32
    pixels.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 2.8], i * 4)
  }
  const glow = new StandardMaterial('Gischt', scene)
  glow.opacityTexture = RawTexture.CreateRGBATexture(pixels, 64, 64, scene)
  glow.emissiveColor = Color3.FromHexString(cyan)
  glow.disableLighting = true
  glow.alphaMode = Constants.ALPHA_ADD
  glow.backFaceCulling = false
  return (parent: TransformNode, size: number) => {
    const plane = CreatePlane('Licht', { size }, scene)
    plane.material = glow
    plane.parent = parent
    plane.billboardMode = Mesh.BILLBOARDMODE_ALL
    plane.isPickable = false
    return plane
  }
}

type Paint = ReturnType<typeof palette>
type Light = ReturnType<typeof glows>

function takt(scene: Scene, camera: FreeCamera, paint: Paint, light: Light) {
  const hand = new TransformNode('Takt', scene)
  const pieces = new Map<StandardMaterial, Mesh[]>()
  function part(m: Mesh, hex: string, x: number, y: number, z: number) {
    const mat = paint(hex, hex === cyan || hex === ice)
    m.position.set(x, y, z)
    m.material = mat
    if (!pieces.has(mat)) pieces.set(mat, [])
    pieces.get(mat)!.push(m)
    return m
  }
  function block(color: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    return part(CreateBox('', { width: w, height: h, depth: d }, scene), color, x, y, z)
  }
  function tube(color: string, x: number, y: number, z: number, r: number, length: number, facets = 24) {
    const m = part(CreateCylinder('', { diameter: r * 2, height: length, tessellation: facets }, scene), color, x, y, z)
    m.rotation.x = Math.PI / 2
    return m
  }

  const white = '#f9eed1', slate = '#345266'
  // Painted shells, floating light bands and inset gauges.
  tube(ink, 0, 0, 0.08, 0.071, 0.44, 12)
  tube(orange, 0, 0, -0.07, 0.079, 0.13)
  tube(slate, 0, 0, -0.11, 0.081, 0.017)
  tube(ink, 0, 0, -0.14, 0.073, 0.024)
  tube(cyan, 0, 0, -0.154, 0.047, 0.004)
  tube(ink, 0, 0, -0.157, 0.041, 0.004)
  tube(white, 0, 0, -0.084, 0.0795, 0.013)
  block(ink, 0, 0.057, -0.012, 0.083, 0.057, 0.203)
  block(slate, 0, 0.086, -0.012, 0.07, 0.006, 0.186)
  for (let i = 1; i < 6; i++) {
    block(ink, 0, 0.092, -0.09 + i * 0.155 / 6, 0.043, 0.002, 0.005)
  }
  for (const side of [-1, 1]) {
    block(ink, side * 0.03, 0.09, -0.012, 0.007, 0.007, 0.165)
    block(ice, side * 0.03, 0.094, -0.077, 0.004, 0.001, 0.026)
    const shell = block(white, side * 0.052, 0.034, 0.116, 0.041, 0.071, 0.216)
    shell.rotation.z = side * 0.48
    block(ink, side * 0.075, 0.033, 0.091, 0.005, 0.02, 0.143).rotation.z = side * 0.48
    block(cyan, side * 0.078, 0.034, 0.098, 0.002, 0.009, 0.107).rotation.z = side * 0.48
    for (let n = 0; n < 3; n++) {
      const chevron = block(orange, side * 0.05, 0.061, 0.14 + n * 0.023, 0.036, 0.034, 0.011)
      chevron.rotation.z = side * 0.48
    }
  }
  tube(slate, 0, 0, 0.224, 0.076, 0.03, 12)
  tube(cyan, 0, 0, 0.25, 0.066, 0.024)
  tube(ink, 0, 0, 0.273, 0.071, 0.023)
  tube(orange, 0, 0, 0.311, 0.067, 0.05, 12)
  tube(ice, 0, 0, 0.344, 0.063, 0.011)
  tube(ink, 0, 0, 0.363, 0.064, 0.024)
  // Sleeve and buoyant wrist ring follow the hand during the reload gesture.
  for (const [t, r, len, col] of [
    [-0.09, 0.073, 0.5, orange], [0.09, 0.074, 0.034, white], [0.16, 0.066, 0.057, ink],
    [0.181, 0.068, 0.013, cyan], [0.214, 0.054, 0.063, slate],
  ] as const) {
    const sleeve = tube(col, -0.129 + 0.319 * t, -0.172 + 0.367 * t, -0.04 + t * 0.875, r, len)
    sleeve.rotation.set(1.195, 0.35, 0)
  }
  const palm = part(CreateSphere('', { diameterX: 0.102, diameterY: 0.1, diameterZ: 0.13, segments: 8 }, scene), ink, -0.044, -0.075, 0.185)
  palm.rotation.x = -0.5
  for (let f = 0; f < 4; f++) {
    const finger = part(CreateSphere('', {diameterX: 0.044, diameterY: 0.085, diameterZ: 0.028, segments: 8}, scene), ink, -0.072, -0.044, 0.136 + f * 0.028)
    finger.rotation.z = 0.2
  }
  for (const group of pieces.values()) {
    const m = Mesh.MergeMeshes(group, true)!
    m.parent = hand
    m.renderingGroupId = 2
    m.isPickable = false
  }
  const charge = CreateBox('Leuchtband', {width: 0.041, depth: 0.155, height: 0.004}, scene)
  charge.parent = hand
  charge.renderingGroupId = 2
  charge.material = paint(cyan, true)
  charge.isPickable = false
  const flash = light(hand, 0.55)
  flash.billboardMode = 0
  flash.position.z = 0.406
  flash.renderingGroupId = 2
  const spark = CreateSphere('Impuls', { diameter: 0.137, segments: 8 }, scene)
  spark.parent = hand
  spark.material = paint(ice, true)
  spark.position.z = 0.425
  spark.renderingGroupId = 2
  spark.isPickable = false
  hand.parent = camera
  hand.setEnabled(false)
  let kick = 0, phase = 0, stride = 0
  return {
    fire() { kick = 1 },
    reset() { hand.setEnabled(false); kick = stride = 0 },
    update(dt: number, player: Player, moving: boolean, sprint: boolean) {
      hand.setEnabled(player.hp > 0)
      stride += ((moving ? (sprint ? 1 : 0.55) : 0) - stride) * Math.min(dt * 14, 1)
      phase += dt * (1.7 + 10 * stride)
      const tilt = Math.sin(Math.PI * player.reload / RELOAD)
      const recoil = kick ** 2
      hand.position.set(0.185 + 0.012 * Math.sin(phase) * stride - 0.075 * tilt,
        -0.195 + 0.003 * Math.sin(phase) + 0.006 * Math.cos(2 * phase) * stride - 0.064 * tilt + 0.009 * recoil,
        0.425 - 0.04 * recoil)
      hand.rotation.set(-0.034 - 0.11 * recoil - 0.28 * tilt, -0.088 + 0.34 * tilt, -0.048 + 0.031 * stride * Math.sin(phase) - tilt)
      const ratio = player.ammo / MAG
      charge.setEnabled(ratio > 0)
      charge.scaling.z = ratio
      charge.position.set(0, 0.09, -0.09 + 0.0775 * ratio)
      flash.setEnabled(kick > 0.36)
      spark.setEnabled(kick > 0.36)
      flash.scaling.setAll(kick)
      spark.scaling.setAll(kick)
      kick = Math.max(0, kick - dt * 7.5)
    },
  }
}

// Restrict the floor outline to walkable points in sight of the centre.
// Preview and active fields share this shape, the simulation decides who is pulled.
function floorRing(scene: Scene, paint: Paint, preview: boolean) {
  const ring = new Mesh('Sogbereich', scene)
  ring.material = paint(cyan, true)
  ring.isPickable = false
  ring.setEnabled(false)
  const segments = 144
  const indices: number[] = []
  const vertices = new Float32Array(9 * (segments + 1))
  for (let i = 0; i < segments; i++) {
    if (preview && i % 4 >= 2) continue
    const a = i * 3
    indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
    if (!preview && i % 4 === 0) indices.push(a, a + 2, a + 3)
  }
  ring.setVerticesData(VertexBuffer.PositionKind, vertices, true)
  ring.setIndices(indices)
  let last: Point | undefined
  return (point: Point | null) => {
    ring.setEnabled(!!point)
    if (!point || (last && last.x === point.x && last.z === point.z)) return
    last = { x: point.x, z: point.z }
    for (let i = 0; i <= segments; i++) {
      const angle = tau * i / segments
      const x = Math.cos(angle), z = Math.sin(angle)
      const valid = (r: number) => {
        const p = { x: point.x + r * x, z: point.z + r * z }
        return walkable(p, 0) && clear(point, p)
      }
      let r = RADIUS
      if (!valid(r)) {
        let low = 0, high = r
        for (let j = 0; j < 8; j++) {
          const mid = (low + high) / 2
          if (valid(mid)) low = mid
          else high = mid
        }
        r = low
      }
      const inner = r - (preview ? 0.075 : 0.106)
      vertices.set([x*r, 0, z*r, x*inner, 0, z*inner, x*r, 0.148, z*r], i * 9)
    }
    ring.position.set(point.x, 0.032, point.z)
    ring.updateVerticesData(VertexBuffer.PositionKind, vertices, true)
  }
}

// One dynamic buffer for a whole shower of triangular streaks.
function streaks(scene: Scene, count: number, material: StandardMaterial) {
  const mesh = new Mesh('Funken', scene)
  const data = new Float32Array(9 * count)
  mesh.setVerticesData(VertexBuffer.PositionKind, data, true)
  mesh.setIndices(Array.from({ length: 3 * count }, (_, n) => n))
  mesh.isPickable = false
  mesh.material = material
  return { mesh, data, refresh: () => mesh.updateVerticesData(VertexBuffer.PositionKind, data, true) }
}

function vortex(scene: Scene, paint: Paint, light: Light) {
  const root = new TransformNode('Tiefpunkt', scene)
  const ring = floorRing(scene, paint, false)
  const orb = CreateSphere('Kern', { diameter: 0.81, segments: 18 }, scene)
  orb.parent = root
  orb.material = paint('#000507', true)
  const rim = CreateSphere('Korona', { diameter: 0.85, segments: 18, sideOrientation: Mesh.BACKSIDE }, scene)
  rim.parent = root
  rim.material = paint(cyan, true).clone('Korona')
  rim.material!.backFaceCulling = true
  const orbit = CreateTorus('Umlaufbahn', {diameter: 1.94, thickness: 0.025, tessellation: 56}, scene)
  orbit.parent = root
  orbit.material = paint(ice, true)
  const halo = light(root, 4.2)
  const ticks = Array.from({ length: 3 }, (_, i) => {
    const m = CreateBox('Zeit', {width: 0.055, height: 0.15, depth: 0.055}, scene)
    m.position.set((i - 1) * 0.105, 0.61, 0)
    m.material = paint(ice, true)
    m.parent = root
    return m
  })
  const lamp = new PointLight('Flutlicht', new Vector3(), scene)
  lamp.diffuse = Color3.FromHexString(cyan)
  lamp.range = RADIUS
  lamp.intensity = 0
  root.setEnabled(false)
  const count = 44
  const mist = streaks(scene, count, paint(cyan, true))
  mist.mesh.parent = root
  // Leave the light attached so the ground shader does not need recompiling on cast.
  return (core: Core | undefined, t: number) => {
    ring(core ?? null)
    root.setEnabled(!!core)
    if (!core) { lamp.intensity = 0; return }
    const age = DURATION - core.life
    const size = Math.min(1, (age + 1) / 5, core.life / 5)
    root.position.set(core.x, 1 + 0.07 * Math.sin(t * 6), core.z)
    root.scaling.setAll(size)
    root.rotation.y = Math.atan2(scene.activeCamera!.position.x - core.x, scene.activeCamera!.position.z - core.z)
    lamp.position.copyFrom(root.position)
    lamp.intensity = size * (1.65 + Math.sin(t * 8) * 0.25)
    orbit.rotation.set(0.26 * Math.cos(t * 2.4), 0, 0.42 + Math.sin(t * 3) * 0.14)
    halo.scaling.setAll(1 + 0.08 * Math.sin(t * 8))
    ticks.forEach((m, i) => m.setEnabled(core.life > i * HZ))
    for (let i = 0; i < count; i++) {
      const u = (t * 0.93 + i * 0.618) % 1
      const a = i * 8.13 + u * 4.7
      const r = 0.46 + (1 - u) ** 2 * 3.8
      const y = Math.sin(i * 42) * (1 - u) * 0.84
      const x = r * Math.cos(a), z = r * Math.sin(a)
      const width = 0.055 * Math.sin(u * Math.PI)
      mist.data.set([x, y, z, x, y + width, z, (r + 0.16) * Math.cos(a - 0.11), y + 0.023, (r + 0.16) * Math.sin(a - 0.11)], i * 9)
    }
    mist.refresh()
  }
}

function hitBurst(scene: Scene, paint: Paint, light: Light) {
  const count = 13
  const burst = streaks(scene, count, paint(ice, true))
  const halo = light(burst.mesh, 1.3)
  burst.mesh.setEnabled(false)
  let age = 1, size = 1
  return {
    show(x: number, y: number, z: number, kill: boolean) {
      burst.mesh.position.set(x, y, z)
      burst.mesh.material = paint(kill ? '#ffb556' : ice, true)
      burst.mesh.setEnabled(true)
      size = kill ? 1.6 : 1
      age = 0
    },
    reset() { burst.mesh.setEnabled(false); age = 1 },
    update(dt: number) {
      if (age >= 1) return
      age = Math.min(1, age + 4 * dt)
      burst.mesh.setEnabled(age < 1)
      halo.scaling.setAll(size * (1 - age) ** 3)
      for (let i = 0; i < count; i++) {
        const a = i * tau / count
        const x = Math.sin(a), y = Math.cos(a), z = Math.sin(i * 4.12) - 0.25
        const r = (0.03 + age * (0.23 + i * 0.028)) * size
        const length = r + size * (1 - age) * 0.19
        const w = size * (1 - age) * 0.041
        burst.data.set([x*r, y*r, z*r, x*r + w*y, y*r - w*x, z*r, x*length, y*length, z*length], i * 9)
      }
      burst.refresh()
    },
  }
}

export function createEffects(scene: Scene, camera: FreeCamera) {
  const paint = palette(scene)
  const glow = glows(scene)
  const model = takt(scene, camera, paint, glow)
  const fields = [vortex(scene, paint, glow), vortex(scene, paint, glow)]
  const outline = floorRing(scene, paint, true)
  const marker = CreateTorus('Ziel', { diameter: 0.76, thickness: 0.055, tessellation: 32 }, scene)
  marker.material = paint(ice, true)
  marker.setEnabled(false)
  const bursts = Array.from({ length: 6 }, () => hitBurst(scene, paint, glow))
  let next = 0
  return {
    fire: model.fire,
    impact(x: number, y: number, z: number, kill: boolean) {
      bursts[next].show(x, y, z, kill)
      next = (next + 1) % bursts.length
    },
    preview(point: Point | null) {
      outline(point)
      marker.setEnabled(!!point)
      if (point) marker.position.set(point.x, 0.064, point.z)
    },
    update(t: number, dt: number, player: Player, cores: readonly Core[], moving: boolean, sprinting: boolean) {
      model.update(dt, player, moving, sprinting)
      fields.forEach((field, i) => field(cores[i], t))
      bursts.forEach(b => b.update(dt))
    },
    reset() {
      model.reset()
      outline(null)
      marker.setEnabled(false)
      fields.forEach(field => field(undefined, 0))
      bursts.forEach(b => b.reset())
    },
  }
}
