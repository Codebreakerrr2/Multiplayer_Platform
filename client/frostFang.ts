import { fangShape } from '../shared/crew'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { Scene } from '@babylonjs/core/scene'
import type { Enemy } from '../shared/game'
import { fallTime, type CrewHit } from './crewMotion'

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const snow = 0xeafaff,
  ice = 0x9dbbd1,
  shadow = 0x506784,
  skin = 0x182439,
  horn = 0x273446
export function frostFang(scene: Scene) {
  const root = new TransformNode('Reisszahn', scene)
  root.scaling.set(fangShape.width, fangShape.height, 1)
  const mat = new StandardMaterial('winter coat', scene)
  mat.backFaceCulling = false
  mat.specularColor.setAll(0.09)
  mat.emissiveColor.setAll(0.29)
  const glow = new StandardMaterial('glacier eyes', scene)
  glow.emissiveColor = new Color3(0.08, 1, 1.9)
  const parts: Mesh[] = []
  // Each joint batches its own interlocking fur tufts, hide and bone.
  function joint(
    parent: TransformNode,
    x: number,
    y: number,
    z: number,
    build: (
      part: (
        color: number,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        tilt?: number,
        lean?: number,
        taper?: number,
      ) => void,
    ) => void,
  ) {
    const m = new Mesh('fang', scene)
    m.parent = parent
    m.position.set(x, y, z)
    m.material = mat
    parts.push(m)
    const positions: number[] = [],
      indices: number[] = [],
      colors: number[] = [],
      normals: number[] = []
    build((c, x, y, z, w, h, d, r = 0, a = 0, t = 0) => {
      const start = positions.length / 3,
        N = t ? 7 : 12,
        L = t ? 5 : 9
      for (let j = 0; j <= L; j++) {
        const v = Math.cos((Math.PI * j) / L),
          s = Math.sin((Math.PI * j) / L) * (1 + v * t)
        for (let k = 0; k < N; k++) {
          const angle = (k * 2 * Math.PI) / N,
            X = w * s * Math.cos(angle),
            Y = h * v,
            Z = d * s * Math.sin(angle)
          const b = Y * Math.cos(r) - Z * Math.sin(r)
          positions.push(
            x + X * Math.cos(a) - b * Math.sin(a),
            y + b * Math.cos(a) + X * Math.sin(a),
            z + Y * Math.sin(r) + Z * Math.cos(r),
          )
          const shade = 0.83 + 0.17 * v
          colors.push(
            ((c >> 16) * shade) / 255,
            (((c >> 8) & 255) * shade) / 255,
            ((c & 255) * shade) / 255,
            1,
          )
          if (j) {
            const i = start + j * N + k,
              l = start + j * N + ((k + 1) % N)
            indices.push(i - N, i, l, l, l - N, i - N)
          }
        }
      }
    })
    const data = new VertexData()
    VertexData.ComputeNormals(positions, indices, normals)
    data.positions = positions
    data.indices = indices
    data.normals = normals
    data.colors = colors
    data.applyToMesh(m)
    return m
  }
  const body = joint(root, 0, 1.48, 0, (p) => {
    p(ice, 0, 0.39, 0, 0.73, 0.85, 0.58)
    p(snow, 0, 1, 0.05, 1.12, 0.81, 0.74)
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4
      p(
        [ice, snow, 0xc3d7e8][i % 3],
        0.93 * Math.sin(a),
        1.1 - (i % 4) * 0.123,
        0.64 * Math.cos(a),
        0.24,
        0.5 + (i % 3) * 0.07,
        0.23,
        -0.52 * Math.cos(a),
        0.58 * Math.sin(a),
        0.93,
      )
    }
  })
  const head = joint(body, 0, 1.24, 0.68, (p) => {
    p(shadow, 0, 0.06, 0, 0.55, 0.56, 0.47)
    p(skin, 0, -0.17, 0.29, 0.39, 0.45, 0.28)
    p(0x080914, 0, -0.29, 0.49, 0.28, 0.31, 0.12)
    p(horn, 0, 0.01, 0.55, 0.18, 0.11, 0.13)
    for (const h of [-1, 1]) {
      for (let i = 0; i < 8; i++)
        p(
          i % 2 ? ice : snow,
          h * (0.42 + 0.04 * (i % 3)),
          0.28 - i * 0.09,
          0.13,
          0.17,
          0.43,
          0.22,
          0.35,
          h * 0.68,
          0.95,
        )
      p(horn, h * 0.5, 0.48, -0.04, 0.18, 0.38, 0.18, 0.24, -h * 0.64)
      p(skin, h * 0.65, 0.82, 0.04, 0.113, 0.34, 0.13, Math.PI + 0.3, -h * 0.24, 0.92)
      p(ice, h * 0.22, 0.24, 0.4, 0.32, 0.115, 0.15, 0, h * 0.4)
      p(snow, h * 0.19, -0.17, 0.59, 0.056, 0.18, 0.06, 0, -h * 0.17, 0.9)
      for (let i = 0; i < 3; i++)
        p(
          snow,
          h * (0.046 + i * 0.07),
          -0.52 + i * 0.022,
          0.575,
          0.039,
          0.079 + i * 0.021,
          0.035,
          Math.PI,
          0,
          0.85,
        )
    }
  })
  joint(head, 0, 0, 0, (p) => {
    for (const h of [-1, 1]) p(0xffffff, h * 0.19, 0.112, 0.498, 0.097, 0.043, 0.05, 0, h * 0.35)
  }).material = glow
  const limbs = [-1, 1].map((h) => {
    const arm = joint(body, h * 1.04, 1.04, 0, (p) => {
      p(snow, 0, -0.39, 0, 0.48, 0.8, 0.5)
      for (let i = 0; i < 10; i++)
        p(
          i % 2 ? ice : snow,
          h * 0.34,
          -0.1 - i * 0.068,
          0.31 * Math.cos(i * 2.4),
          0.18,
          0.43,
          0.19,
          0.3,
          h * 0.61,
          0.94,
        )
    })
    const fist = joint(arm, 0, -0.94, 0, (p) => {
      p(ice, 0, -0.42, 0, 0.43, 0.69, 0.45)
      p(skin, 0, -1, 0, 0.35, 0.32, 0.34)
      for (let i = 0; i < 11; i++)
        p(
          i % 2 ? snow : ice,
          0.36 * Math.sin(i * 2.4),
          -0.34 - i * 0.034,
          0.36 * Math.cos(i * 2.4),
          0.14,
          0.37,
          0.14,
          0.27,
          0.25 * Math.sin(i * 2.4),
          0.88,
        )
      for (let i = -1; i <= 2; i++)
        p(horn, (i - 0.5) * 0.136, -1.23, 0.17, 0.078, 0.28, 0.1, -0.38, -h * 0.28, 0.86)
    })
    const leg = joint(body, h * 0.43, 0, 0, (p) => p(ice, 0, -0.32, 0, 0.39, 0.56, 0.45))
    const shin = joint(leg, 0, -0.7, 0, (p) => {
      p(shadow, 0, -0.33, 0, 0.28, 0.43, 0.32)
      p(ice, 0, -0.16, 0, 0.34, 0.35, 0.37, 0, 0, 0.68)
      p(skin, 0, -0.65, 0.11, 0.32, 0.17, 0.43)
      for (let i = -1; i <= 1; i++) p(horn, i * 0.16, -0.68, 0.46, 0.092, 0.2, 0.1, -1.4, 0, 0.84)
    })
    return { h, arm, fist, leg, shin }
  })
  let last = 0,
    speed = 0,
    hit = 0,
    swipe = 0
  return {
    root,
    react() {
      hit = 1
    },
    resistCore() {},
    split() {
      return () => {}
    },
    detachHead() {
      return () => {}
    },
    update(e: Enemy, tick: number, dt: number, opacity: number, _jump = false, death?: CrewHit, age = 0) {
      const travel = e.travel ?? 0,
        phase = travel * 1.64
      speed += (Number(travel > last && !e.attacking) - speed) * (1 - Math.exp(-dt * 15))
      last = travel
      const wind = e.attacking ? clamp((tick - e.attackStart!) / e.attackTicks!) : 0
      const leap = e.charge
        ? Math.sin(Math.PI * clamp((tick - e.attackStart! - 13) / (tick - e.attackStart! - 13 + e.charge)))
        : 0
      const crouch = e.verdict === 'rush' && !e.charge ? wind : 0
      const fall = death ? clamp(age / 0.59) : 0
      const rise = e.rise ? clamp((e.rise.end - tick) / (e.rise.end - e.rise.start)) : 0
      const strike = e.impactTick === undefined ? 0 : clamp(1 - (tick - e.impactTick) / 10)
      swipe += ((e.verdict === 'sweep' ? wind : 0) - swipe) * (1 - Math.exp(-dt * 26))
      hit *= Math.exp(-dt * 9)
      body.position.y =
        1.48 +
        e.height / fangShape.height -
        3.8 * rise -
        0.48 * crouch +
        1.25 * leap -
        0.76 * fall -
        0.16 * strike +
        0.045 * Math.sin(tick * 0.14) +
        speed * (0.13 * Math.cos(phase * 2) - 0.13)
      body.rotation.x = 0.13 + 0.33 * speed + 0.55 * crouch + 0.48 * leap + fall * 1.37 - 0.24 * hit
      body.rotation.y = 0.22 * speed * Math.sin(phase) + 0.8 * swipe - 0.97 * strike
      head.rotation.x = -body.rotation.x * 0.72 - 0.24 * strike
      head.rotation.z = hit * 0.32 + 0.08 * Math.sin(tick * 0.09)
      for (const { h, arm, fist, leg, shin } of limbs) {
        const step = h * Math.sin(phase) * speed,
          lift = Math.max(0, h * Math.cos(phase)) * speed
        arm.rotation.z = h * (0.37 + 0.27 * wind + 0.64 * fall)
        arm.rotation.x =
          0.01 + 0.87 * step - 0.65 * speed - 1.6 * leap + (h === 1 ? 1.12 * swipe - 1.86 * strike : 0)
        fist.rotation.x = -0.48 - 0.55 * lift - 0.44 * crouch
        leg.rotation.x = -0.44 - 0.72 * step - 0.45 * lift - 0.9 * crouch + 0.69 * leap
        shin.rotation.x = 0.63 + 0.85 * lift + 0.85 * crouch
      }
      for (const m of parts) m.visibility = opacity * (death ? clamp((fallTime - age) / 0.18) : 1)
    },
    dispose() {
      root.dispose()
      mat.dispose()
      glow.dispose()
    },
  }
}
