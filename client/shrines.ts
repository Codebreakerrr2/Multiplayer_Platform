import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import { orders, shrines, type Order } from '../shared/shrines'
import { paths } from './icons'
import { Scenery } from './scenery'

type P = [number, number, number]
const iron = 0x20232b,
  bronze = 0x96673f,
  gold = 0xc99c62,
  dark = 0x120e18
const turn = Math.PI * 2

function emblem(scene: Scene, order: Order) {
  const [name, color] = orders[order]
  if (typeof document === 'undefined') return new ShaderMaterial(name, scene, 'test', {})
  const tex = new DynamicTexture(name, 512, scene, true)
  const c = tex.getContext() as CanvasRenderingContext2D
  c.translate(256, 256)
  const glow = c.createRadialGradient(0, 0, 34, 0, 0, 254)
  glow.addColorStop(0, color + 'c0')
  glow.addColorStop(0.58, color + '40')
  glow.addColorStop(1, color + '00')
  c.fillStyle = glow
  c.fillRect(-256, -256, 512, 512)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  function arc(r: number, a: number, b: number, w: number, ink: string) {
    c.strokeStyle = ink
    c.lineWidth = w
    c.beginPath()
    c.arc(0, 0, r, a, b)
    c.stroke()
  }
  c.shadowBlur = 15
  c.shadowColor = color
  if (order === 'core') {
    c.fillStyle = '#0c0826'
    c.beginPath()
    c.arc(0, 0, 176, 0, turn)
    c.fill()
    for (let i = 0; i < 620; i++) {
      const a = i * 2.4,
        r = 170 * Math.sqrt((i * 0.617) % 1),
        h = i % 17 === 0 ? 3 : 1.3
      c.fillStyle = i % 4 ? '#fcfcff' : '#8fa2ff'
      c.fillRect(Math.cos(a) * r, Math.sin(a) * r, h, h)
    }
    c.rotate(-0.29)
    for (let j = 0; j < 34; j++) {
      c.beginPath()
      c.ellipse(0, 0, 115 + j * 2.62, 20 + j * 0.7, 0, 0, turn)
      c.strokeStyle = j % 4 ? '#9169ec94' : '#e7d5ff'
      c.lineWidth = 1.6
      c.stroke()
    }
    c.fillStyle = '#020107'
    c.beginPath()
    c.arc(0, 0, 78, 0, turn)
    c.fill()
    arc(80, 0, turn, 8, '#f4ecff')
    c.scale(1, 0.24)
    arc(175, 0, Math.PI, 12, 'white')
  } else {
    c.fillStyle = order === 'black' ? '#060509' : '#090f19ed'
    c.beginPath()
    c.arc(0, 0, 124, 0, turn)
    c.fill()
    for (let i = 0; i < 12; i++) {
      const a = (i * turn) / 12
      arc(146, a + 0.025, a + 0.46, i % 3 ? 3 : 7, color)
      arc(160, a + 0.045, a + 0.22, 2, '#fff3da')
      c.save()
      c.rotate(a)
      c.beginPath()
      c.moveTo(132, 0)
      c.lineTo(i % 3 ? 153 : 185, 0)
      c.stroke()
      c.restore()
    }
    arc(123, 0, turn, 3, color)
    c.scale(8.7, 8.7)
    c.translate(-12, -12)
    const sigil = new Path2D(paths[order])
    c.strokeStyle = color
    c.lineWidth = 2.1
    c.stroke(sigil)
    c.strokeStyle = '#fff9eb'
    c.lineWidth = 0.68
    c.stroke(sigil)
  }
  tex.update()
  const mat = new ShaderMaterial(
    name,
    scene,
    {
      vertexSource: `precision highp float; attribute vec3 position;attribute vec2 uv;
 uniform mat4 worldViewProjection;varying vec2 v;
 void main(){v=uv;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;varying vec2 v;uniform sampler2D disk;uniform float clock;uniform float orbit;
 void main(){
 vec2 p=v-.5;
 float r=length(p);
 float a=orbit*.045*sin(clock*1.7)+smoothstep(.247,.29,r)*(1.-orbit)*clock*.29;
 vec4 ink=texture2D(disk,mat2(cos(a),-sin(a),sin(a),cos(a))*p+.5);
 gl_FragColor=vec4(ink.rgb*(1.+.09*sin(clock*3.-r*24.)),ink.a);
 }`,
    },
    {
      attributes: ['position', 'uv'],
      uniforms: ['worldViewProjection', 'clock', 'orbit'],
      samplers: ['disk'],
      needAlphaBlending: true,
    },
  )
  mat.setTexture('disk', tex)
  mat.setFloat('orbit', order === 'core' ? 1 : 0)
  mat.backFaceCulling = false
  return mat
}

function monument(order: Order) {
  const g = new Scenery(),
    rotor = new Scenery()
  const hot = order === 'fire' || order === 'black' || order === 'push' || order === 'blade'
  const light = hot ? 0xffab42 : order === 'bolt' || order === 'pull' ? 0xaaffc0 : 0x4deaff
  const point = (a: number, r: number, y: number): P => [Math.cos(a) * r, y, Math.sin(a) * r]
  for (const [y, h, r, d, color] of [
    [0, 0.18, 1.2, 1.14, iron],
    [0.18, 0.08, 1.1, 1.1, gold],
    [0.26, 0.32, 1, 0.76, 0x443946],
    [0.58, 0.08, 0.8, 0.86, light],
    [0.66, 0.35, 0.82, 1.12, iron],
    [1.01, 0.07, 1.14, 1.14, bronze],
  ]) {
    g.taper(0, y, 0, h, r, d, color, 12)
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * turn) / 12,
      b = a + turn / 12
    g.beam(point(a, 1.02, 0.91), point(b, 1.02, 0.91), 0.072, gold)
    const [x, , z] = point(a, 0.96, 0.2)
    g.taper(x, 0.25, z, 0.58, 0.135, 0.06, i % 2 ? bronze : iron, 5)
    rotor.taper(x, 1.3 + ((i * 1.73) % 1.83), z, 0.07, 0.029, 0, light, 4)
  }
  if (order === 'fire' || order === 'black' || order === 'blood') {
    const liquid = order === 'blood' ? 0xa90829 : order === 'black' ? 0x0b0710 : 0xff9a28
    g.taper(0, 1.08, 0, 0.065, 1.035, 1, liquid, 32)
    g.taper(0, 1.13, 0, 0.59, 0.28, 0.14, bronze, 10)
    g.taper(0, 1.72, 0, 0.18, 0.18, 0.53, iron, 12)
    g.taper(0, 1.9, 0, 0.06, 0.5, 0.5, liquid, 20)
    for (let j = 0; j < 8; j++) {
      const a = (j * turn) / 8
      for (let i = 0; i < 9; i++) {
        const flow = (u: number) => point(a, 0.42 + 0.45 * u, 1.98 + 0.32 * u - 1.17 * u * u)
        g.beam(flow(i / 9), flow((i + 1) / 9), 0.073 + (j % 3) * 0.024, liquid)
      }
      const [x, , z] = point(a, 1.065, 1)
      g.taper(x, 1.04, z, 0.39 + (j % 2) * 0.24, 0.11, 0.015, dark, 5)
      if (order === 'fire') g.beam([x, 1.12, z], [x * 1.023, 0.35 + (j % 3) * 0.17, z * 1.023], 0.085, liquid)
      if (order === 'black') rotor.taper(x * 0.7, 1.2, z * 0.7, 0.7 + (j % 3) * 0.23, 0.23, 0, dark, 6)
    }
  } else if (order === 'core' || order === 'pull') {
    for (let j = 0; j < 3; j++) {
      const loop = (a: number): P => [
        1.16 * Math.sin(a),
        1.91 + 0.79 * Math.cos(a + j * 2.1),
        1.16 * Math.cos(a),
      ]
      for (let i = 0; i < 32; i++)
        rotor.beam(loop((i * turn) / 32), loop(((i + 1) * turn) / 32), 0.041, i % 8 ? bronze : light)
      rotor.taper(...loop(1.7 * j), 0.18, 0.11, 0.04, light, 8)
    }
  } else {
    const n = order === 'lightning' ? 3 : order === 'cut' ? 2 : order === 'blade' ? 5 : 4
    for (let i = 0; i < n; i++) {
      const a = (turn * i) / n
      const high = order === 'cut' ? 3.57 : order === 'lightning' ? 2.78 : 1.95 + (i % 2) * 0.54
      const tip = point(a + 0.38, 1.29, high)
      g.beam(point(a, 0.86, 1), tip, 0.18, iron)
      g.beam(point(a, 0.92, 1.1), point(a + 0.38, 1.36, high), 0.054, light)
      g.taper(...tip, 0.4, 0.14, 0, gold, 5)
      if (order === 'blade')
        g.beam(point(a + 0.25, 0.79, high - 0.35), point(a + 0.32, 1.7, high - 0.35), 0.11, gold)
      if (order === 'lightning') {
        const q = point(a, 1.35, 2.1)
        rotor.beam(tip, q, 0.05, light)
        rotor.beam(q, point(a + 0.5, 0.8, 1.3), 0.06, light)
      }
    }
  }
  return { g, rotor }
}
export function buildShrines(scene: Scene, paint: ShaderMaterial) {
  const templates = new Map<Order, { base: Mesh; rotor: Mesh; seal: Mesh }>()
  const instances = shrines.map(({ x, z, order }) => {
    const model = templates.get(order)
    let base: Mesh, rotor: Mesh, seal: Mesh
    if (model) {
      base = model.base.clone(order)
      rotor = model.rotor.clone(order)
      seal = model.seal.clone(order)
    } else {
      const geo = monument(order)
      base = geo.g.finish(scene, paint, order)
      rotor = geo.rotor.finish(scene, paint, order + '-orbit')
      seal = CreatePlane(order + '-sigil', { size: order === 'core' ? 3.25 : 2.55 }, scene)
      seal.material = emblem(scene, order)
      seal.isPickable = false
      seal.billboardMode = Mesh.BILLBOARDMODE_ALL
      templates.set(order, { base, rotor, seal })
    }
    base.position.set(x, 0, z)
    base.freezeWorldMatrix()
    rotor.position.set(x, 0, z)
    seal.position.set(x, 3, z)
    return { x, z, base, rotor, seal }
  })
  return (tick: number) => {
    const eye = scene.activeCamera?.position
    if (!eye) return
    const t = tick / 30
    for (const { seal } of templates.values()) (seal.material as ShaderMaterial).setFloat('clock', t)
    for (const { x, z, base, rotor, seal } of instances) {
      const near = (x - eye.x) ** 2 + (z - eye.z) ** 2 < 65 ** 2
      if (near !== seal.isEnabled()) {
        base.setEnabled(near)
        rotor.setEnabled(near)
        seal.setEnabled(near)
      }
      if (!near) continue
      rotor.rotation.y = t * 0.68
      seal.position.y = 3.14 + 0.11 * Math.sin(t * 2 + x)
    }
  }
}
