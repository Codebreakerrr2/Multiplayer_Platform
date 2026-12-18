import type { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { HZ, type Player } from '../shared/game'

type P = [number, number, number]
// Faceted armour, inlaid edges and crown spikes share one vertex buffer per joint.
function forge(scene: Scene, parent: TransformNode, material: ShaderMaterial) {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = []
  function tri(a: P, b: P, c: P, heat: number) {
    const n = positions.length / 3
    positions.push(...a, ...b, ...c)
    indices.push(n, n + 1, n + 2)
    for (let i = 0; i < 3; i++) colors.push(heat, 0, 0, 1)
  }
  function lance(a: P, b: P, r: number, h = 0.5) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const len = Math.hypot(dx, dy, dz),
      l = Math.hypot(dx, dy)
    const u = l ? dy / l : 1,
      v = l ? -dx / l : 0
    const ring = Array.from({ length: 6 }, (_, i): P => {
      const c = r * Math.cos((i * Math.PI) / 3),
        s = r * Math.sin((i * Math.PI) / 3)
      return [
        a[0] + dx * 0.32 + c * u - (s * v * dz) / len,
        a[1] + dy * 0.32 + c * v + (s * u * dz) / len,
        a[2] + dz * 0.32 + (s * (dx * v - dy * u)) / len,
      ]
    })
    ring.forEach((q, i) => {
      const j = ring[(i + 1) % 6]
      tri(a, q, j, h * 0.7)
      tri(b, q, j, h + i * 0.035)
    })
  }
  function plate(points: P[], peak: P, h = 0.35) {
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      tri(a, b, peak, h + 0.08 * (i % 3))
      lance(a, b, 0.017, 1.3)
    })
  }
  function finish() {
    const m = new Mesh('Glutpanzer', scene),
      data = new VertexData()
    data.positions = positions
    data.indices = indices
    data.colors = colors
    data.applyToMesh(m)
    m.parent = parent
    m.material = material
    m.isPickable = false
  }
  return { plate, lance, finish }
}
function create(scene: Scene) {
  const root = new TransformNode('Glutwächter', scene)
  const mat = new ShaderMaterial(
    'Glutseide',
    scene,
    {
      vertexSource: `precision highp float;attribute vec3 position;attribute vec4 color;uniform mat4 worldViewProjection;varying vec3 p;varying float h;
    void main(){p=position;h=color.r;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;varying vec3 p;varying float h;uniform float time;uniform float fade;
    void main(){
      float a=sin(9.*p.x+sin(p.y*6.-time*5.+4.*p.z)*1.5+2.*p.y);
      float b=.5+.5*sin(p.y*13.-time*8.+a*2.+p.z*8.);
      float f=h+.16*a+.11*b;
      vec3 c=mix(vec3(.32,.016,.07),vec3(1.,.19,.018),smoothstep(.18,.92,f));
      c=mix(c,vec3(1.,.84,.32),smoothstep(.95,1.7,f));
      gl_FragColor=vec4(c,fade*min(.98,.24+.35*h+.13*b));
    }`,
    },
    {
      attributes: ['position', 'color'],
      uniforms: ['worldViewProjection', 'time', 'fade'],
      needAlphaBlending: true,
    },
  )
  mat.backFaceCulling = false
  const body = forge(scene, root, mat)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const y = 2.94 - i * 0.31,
        w = 1.13 - i * 0.12
      body.plate(
        [
          [0, y, -0.44],
          [s * w, y + 0.28, 0],
          [s * w * 0.84, y - 0.08, 0.37],
          [0, y - 0.33, -0.36],
        ],
        [s * w * 0.67, y, -0.58],
        0.34,
      )
      body.lance([s * w * 0.8, y, 0.23], [s * 0.14, y - 0.35, 0.45], 0.13, 0.77)
    }
    for (let i = 0; i < 4; i++) {
      const y = 3.67 - i * 0.21,
        x = s * (1.15 + 0.09 * i)
      body.plate(
        [
          [s * 0.78, y, -0.17],
          [x, y + 0.17, -0.42],
          [x + s * 0.74, y - 0.07, -0.24],
          [x + s * 0.58, y - 0.41, 0.04],
          [s * 0.87, y - 0.22, 0.39],
        ],
        [x, y - 0.08, -0.64],
        0.45,
      )
    }
    for (let i = 0; i < 7; i++) {
      const x = s * (2.45 + 0.22 * i),
        y = 5.52 - 0.44 * i
      body.plate(
        [
          [s * 0.84, 3.21, -0.1],
          [s * 1.95, 3.94 - i * 0.16, -0.32],
          [x, y, -0.52],
          [s * 2.18, 3.47 - i * 0.19, -0.4],
        ],
        [s * 1.7, 3.48 - i * 0.12, -0.77],
        0.21,
      )
    }
    body.lance([s * 1.32, 3.1, 0], [s * 1.89, 1.74, 0.44], 0.48)
    body.lance([s * 1.86, 1.97, 0.36], [s * 1.41, 1.34, 1.53], 0.41, 0.7)
    for (let i = 0; i < 4; i++)
      body.lance([s * (1.28 + i * 0.1), 1.54, 1.34], [s * (1.23 + i * 0.11), 1.11, 1.72], 0.096, 0.85)
    body.lance([s * 0.28, 3.89, 0], [s * 0.83, 4.96, -0.24], 0.16, 0.85)
    for (const d of [-1, 1]) {
      const z = d * 0.45
      body.plate(
        [
          [0, 4.53, 0],
          [s * 0.45, 4.28, z * 0.54],
          [s * 0.53, 3.96, z * 0.57],
          [s * 0.24, 3.45, z * 0.72],
          [0, 3.35, z],
        ],
        [s * 0.29, 3.95, z * 1.13],
        0.22,
      )
      body.plate(
        [
          [0, 4.43, z * 0.91],
          [s * 0.59, 4.3, z * 0.55],
          [s * 0.43, 4.04, z],
          [0, 3.94, z * 1.25],
        ],
        [s * 0.17, 4.21, z * 1.22],
        0.62,
      )
      body.lance([s * 0.06, 3.89, z * 1.29], [s * 0.43, 4, z * 1.14], 0.059, 2)
      body.lance([s * 0.29, 3.82, z * 1.12], [s * 0.11, 3.39, z * 1.28], 0.074, 1.05)
    }
    for (let i = 0; i < 9; i++) {
      const x = s * (0.38 + i * 0.12)
      body.lance(
        [x, 0.06, 0.35 * Math.sin(i)],
        [x * 1.22, 0.65 + (i % 4) * 0.36, 0.37 * Math.cos(i)],
        0.076,
        0.65,
      )
    }
  }
  body.lance([0, 3.88, -0.56], [0, 4.94, -0.44], 0.135, 1.13)
  body.lance([0, 2.52, -0.65], [0, 3.42, -0.65], 0.17, 1.64)
  body.finish()
  const pivot = new TransformNode('Geisterklinge', scene)
  pivot.parent = root
  pivot.position.set(1.43, 1.42, 1.48)
  const sword = forge(scene, pivot, mat)
  sword.lance([0, 0, -0.64], [0, 0, 0.49], 0.093, 1)
  sword.lance([0, -0.51, 0.27], [0, 0.51, 0.27], 0.11, 1.75)
  sword.plate(
    [
      [0, -0.17, 0.36],
      [0, -0.13, 3.9],
      [0, 0.2, 4.93],
      [0, 0.19, 0.36],
    ],
    [0.1, 0, 2.47],
    1.22,
  )
  sword.lance([0, -0.17, 0.36], [0, 0.2, 4.93], 0.044, 2.1)
  sword.finish()
  return { root, pivot, mat }
}
export function guardians(scene: Scene) {
  const pool: ReturnType<typeof create>[] = []
  let count = 0
  return {
    begin() {
      count = 0
    },
    pose(p: Player, at: { x: number; y: number; z: number }, yaw: number, tick: number) {
      const g = p.guardian
      if (!p.hp || !g || g.until <= tick) return
      const { root, pivot, mat } = pool[count] ?? (pool[count] = create(scene))
      count++
      root.setEnabled(true)
      const t = tick / HZ,
        age = tick - g.until + 12 * HZ
      const fade = Math.max(0, Math.min(1, age / 10, (g.until - tick) / 14))
      const phase = tick - (g.strike ?? -100)
      const swing = Math.max(0, Math.min(1, (phase + 4) / 9))
      const strike = Math.sin(swing * Math.PI)
      root.position.set(
        at.x + Math.sin(yaw) * 0.52,
        at.y + 0.08 * Math.sin(t * 3),
        at.z + Math.cos(yaw) * 0.52,
      )
      root.rotation.y = yaw - 0.37 * strike
      root.scaling.set(1, 0.52 + 0.48 * fade, 1)
      pivot.rotation.y = 1.12 - 2.95 * strike
      pivot.rotation.x = -0.83 + 0.92 * strike
      mat.setFloat('time', t)
      mat.setFloat('fade', fade)
    },
    end() {
      for (let i = count; i < pool.length; i++) pool[i].root.setEnabled(false)
    },
  }
}
