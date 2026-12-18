import type { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { HZ, type Player } from '../shared/game'
import { grain } from './harborLight'
import { skeletonBody, skeletalArm } from './guardianBones'
import { fireBlade } from './guardianFire'

type Point = [number, number, number]
type Ring = [height: number, width: number, depth: number, offsetX?: number, offsetZ?: number]
const iron = 0,
  lacquer = 1,
  brass = 2,
  ember = 3,
  ivory = 4,
  silk = 5
// Loft the curved lames and assemble the ornaments in one batch per moving joint.
export function forge(scene: Scene, parent: TransformNode, material: ShaderMaterial) {
  const pos: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    normals: number[] = []
  function band(count: number, rows: number, metal: number, point: (i: number, a: number) => [Point, Point]) {
    const start = pos.length / 3
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < count; j++) {
        const [v, n] = point(i, (2 * Math.PI * j) / count)
        pos.push(...v)
        normals.push(...n)
        colors.push(metal, 0, 0, 1)
        if (!i) continue
        const k = start + i * count + j,
          l = start + i * count + ((j + 1) % count)
        indices.push(k - count, k, l, l, l - count, k - count)
      }
  }
  function shell(rows: Ring[], metal: number, dip = 0) {
    band(28, rows.length, metal, (i, a) => {
      const [y, w, d, x = 0, z = 0] = rows[i],
        s = Math.sin(a),
        c = Math.cos(a)
      const prev = rows[Math.max(i - 1, 0)],
        next = rows[Math.min(i + 1, rows.length - 1)]
      const slope = (prev[1] - next[1]) / Math.max(0.02, next[0] - prev[0])
      return [
        [x + s * w, y - dip * c * c, z + c * d],
        [s, slope, c],
      ]
    })
  }
  function tube(path: [...Point, number][], metal: number) {
    let u = new Vector3(0, 0, 1)
    const basis = path.map((_, i) => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(i + 1, path.length - 1)]
      const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      if (Math.abs(Vector3.Dot(dir, u)) > 0.98) u = new Vector3(1, 0, 0)
      const v = Vector3.Cross(dir, u).normalize()
      u = Vector3.Cross(v, dir).normalize()
      return [u, v]
    })
    band(10, path.length, metal, (i, a) => {
      const [x, y, z, r] = path[i],
        [u, v] = basis[i]
      const n = u.scale(Math.cos(a)).addInPlace(v.scale(Math.sin(a)))
      return [
        [x + r * n.x, y + r * n.y, z + r * n.z],
        [n.x, n.y, n.z],
      ]
    })
  }
  function finish() {
    const m = new Mesh(parent.name + ' · Panzer', scene),
      data = new VertexData()
    data.positions = pos
    data.indices = indices
    data.colors = colors
    data.normals = normals
    data.applyToMesh(m)
    m.parent = parent
    m.material = material
    m.isPickable = false
  }
  return { shell, tube, finish }
}

function create(scene: Scene, bones: boolean) {
  const root = new TransformNode('Glutwächter', scene)
  const mat = new ShaderMaterial(
    'Rußeisen',
    scene,
    {
      vertexSource: `precision highp float;
    attribute vec3 position,normal;attribute vec4 color;
    uniform mat4 worldView,projection;
    varying vec3 p,n,eye;varying float h;
    void main(){
      p=position;h=color.r;
      vec4 v=worldView*vec4(position,1.);
      n=mat3(worldView)*normalize(normal);eye=-v.xyz;
      gl_Position=projection*v;
    }`,
      fragmentSource: `precision highp float;
    ${grain}
    varying vec3 p,n,eye;varying float h;
    uniform float time,fade,heat;
    void main(){
      vec3 N=normalize(n),V=normalize(eye);
      float rim=pow(1.-clamp(abs(dot(N,V)),0.,1.),2.);
      float l=clamp(dot(N,normalize(vec3(-.6,.85,-.54))),0.,1.);
      float spec=pow(max(0.,dot(N,normalize(vec3(-.32,.41,-.92)))),14.);
      float patina=noise2(p.xy*13.+p.z*8.)*.23+noise2(p.xy*81.)*.12;
      float flow=noise2(vec2(p.x*4.+p.z,p.y*3.-time*2.7));
      vec3 base=h<.5?vec3(.105,.119,.16):h<1.5?vec3(.43,.066,.046):h<2.5?vec3(.88,.49,.18):vec3(.65,.042,.016);
      vec3 c=base*(.55+l*.75+patina)+vec3(.82,.66,.42)*spec*.67;
      c+=vec3(.92,.165,.025)*(rim*(.48+flow*.7)+(.08+.27*heat)*(.5+N.x*.5));
      if(h>2.5&&h<4.5)c=h>3.5?vec3(1.,.96,.6):vec3(1.,.22+.42*flow,.028);
      float opacity=h>2.5?.92:.69;
      if(h>5.5) {
        float shine=pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
        c=mix(vec3(.21,.105,.39),vec3(.69,.46,.96),.17+.54*l+.36*flow);
        c+=vec3(.58,.51,.76)*shine+vec3(.22,.15,.22)*spec+vec3(.24,.065,.016)*heat;
        opacity=.59+.22*shine;
        if(h>6.5){c=vec3(.055,.016,.097);opacity=.95;}
        if(h>7.5){c=vec3(1.,.91+.08*flow,.39+.32*l);opacity=1.;}
        if(h>8.5){c=vec3(.85,.69,1.);opacity=.86;}
      }
      float clearCentre=smoothstep(.33,1.22,abs(eye.x)+max(0.,-eye.y-.33)*1.3);
      gl_FragColor=vec4(c,fade*opacity*mix(.085,1.,clearCentre)*smoothstep(.35,2.1,-eye.z));
    }`,
    },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: ['worldView', 'projection', 'time', 'fade', 'heat'],
      needAlphaBlending: true,
    },
  )
  mat.backFaceCulling = false
  const torso = new TransformNode('Brustharnisch', scene)
  torso.parent = root
  const body = forge(scene, torso, mat)
  if (bones) skeletonBody(body)
  else {
    // Overlapping breastplate with fire showing between the ribs.
    for (let i = 0; i < 5; i++) {
      const y = 1.94 + i * 0.24,
        w = 0.61 + i * 0.12,
        d = 0.39 + i * 0.045
      body.shell(
        [
          [y, w, d],
          [y + 0.06, w + 0.025, d + 0.035],
          [y + 0.29, w + 0.15, d + 0.06],
        ],
        iron,
        0.25,
      )
      body.shell(
        [
          [y, w + 0.01, d + 0.01],
          [y + 0.032, w + 0.027, d + 0.03],
        ],
        brass,
        0.25,
      )
      body.shell(
        [
          [y + 0.035, w + 0.03, d + 0.035],
          [y + 0.054, w + 0.03, d + 0.037],
        ],
        ember,
        0.25,
      )
    }
    body.shell(
      [
        [2.96, 1.08, 0.56],
        [3.25, 0.84, 0.55],
        [3.37, 0.44, 0.38],
      ],
      silk,
      0.03,
    )
    body.shell(
      [
        [3.28, 0.34, 0.36],
        [3.55, 0.47, 0.45],
        [3.98, 0.44, 0.45],
        [4.13, 0.3, 0.27],
      ],
      iron,
    )
    // Kabuto brim, padded neck guard and a crescent crest.
    body.shell(
      [
        [3.86, 0.68, 0.58],
        [3.94, 0.56, 0.52],
        [4.12, 0.44, 0.43],
        [4.25, 0.29, 0.28],
        [4.31, 0.055, 0.05],
      ],
      lacquer,
      -0.05,
    )
    body.shell(
      [
        [3.85, 0.68, 0.58],
        [3.89, 0.68, 0.58],
      ],
      brass,
      -0.05,
    )
    body.shell(
      [
        [3.47, 0.36, 0.38],
        [3.72, 0.47, 0.47],
        [3.89, 0.45, 0.46],
      ],
      iron,
      0.1,
    )
    for (const s of [-1, 1]) {
      body.tube(
        [
          [s * 0.04, 3.98, -0.59, 0.07],
          [s * 0.33, 4.04, -0.57, 0.108],
          [s * 0.59, 4.17, -0.46, 0.096],
          [s * 0.8, 4.35, -0.32, 0.065],
          [s * 0.94, 4.62, -0.13, 0.004],
        ],
        brass,
      )
      body.tube(
        [
          [s * 0.03, 3.73, -0.49, 0.018],
          [s * 0.18, 3.76, -0.47, 0.05],
          [s * 0.36, 3.82, -0.34, 0.009],
        ],
        ivory,
      )
      body.tube(
        [
          [s * 0.035, 3.78, -0.51, 0.045],
          [s * 0.26, 3.85, -0.44, 0.064],
          [s * 0.54, 3.89, -0.32, 0.01],
        ],
        brass,
      )
      body.tube(
        [
          [s * 0.42, 3.72, -0.22, 0.095],
          [s * 0.29, 3.55, -0.37, 0.085],
          [s * 0.13, 3.37, -0.43, 0.04],
          [0, 3.32, -0.4, 0.02],
        ],
        lacquer,
      )
      body.tube(
        [
          [s * 0.22, 3.58, -0.44, 0.048],
          [s * 0.19, 3.49, -0.5, 0.034],
          [s * 0.14, 3.42, -0.49, 0.002],
        ],
        ivory,
      )
      for (let i = 0; i < 3; i++) {
        const y = 3.67 - i * 0.136
        body.shell(
          [
            [y, 0.152, 0.33, s * (0.49 + i * 0.043), 0.02],
            [y + 0.17, 0.124, 0.31, s * (0.45 + i * 0.042), 0.02],
          ],
          lacquer,
          0.03,
        )
      }
      const shoulder = s * 1.25
      body.tube(
        [
          [s * 0.86, 3.13, 0, 0.37],
          [shoulder, 3.02, 0, 0.4],
          [s * 1.7, 2.08, 0.13, 0.29],
        ],
        iron,
      )
      for (let i = 0; i < 4; i++) {
        const y = 3.38 - i * 0.187,
          x = shoulder + s * i * 0.092,
          w = 0.48 + i * 0.02
        body.shell(
          [
            [y, w, 0.54, x],
            [y + 0.095, w - 0.01, 0.535, x],
            [y + 0.23, w - 0.14, 0.39, x - s * 0.065],
          ],
          i % 2 ? iron : lacquer,
          0.14,
        )
        body.shell(
          [
            [y - 0.03, w, 0.54, x],
            [y + 0.01, w + 0.01, 0.55, x],
          ],
          brass,
          0.14,
        )
        for (const off of [-0.24, 0, 0.24])
          body.tube(
            [
              [x + off, y - 0.045, -0.45, 0.031],
              [x + off, y - 0.05, -0.54, 0.034],
            ],
            brass,
          )
      }
      body.shell(
        [
          [3.56, 0.36, 0.4, shoulder - s * 0.08],
          [3.65, 0.21, 0.2, shoulder - s * 0.13],
          [3.68, 0.005, 0.01, shoulder - s * 0.17],
        ],
        iron,
        0.09,
      )
      body.tube(
        [
          [s * 0.03, 2.91, -0.64, 0.025],
          [s * 0.42, 3.16, -0.54, 0.064],
          [s * 0.89, 3.24, -0.31, 0.024],
        ],
        brass,
      )
    }
    body.tube(
      [
        [0, 3.06, -0.66, 0],
        [0, 3.21, -0.66, 0.111],
        [0, 3.36, -0.66, 0],
      ],
      ember,
    )
    body.tube(
      [
        [-1.69, 2.09, 0.12, 0.28],
        [-1.81, 1.68, 0.52, 0.33],
        [-1.48, 1.38, 1.13, 0.21],
      ],
      lacquer,
    )
    for (let j = 0; j < 4; j++)
      body.tube(
        [
          [-1.62 + j * 0.104, 1.48, 1.07, 0.08],
          [-1.58 + j * 0.104, 1.27, 1.27, 0.09],
          [-1.54 + j * 0.104, 1.19, 1.2, 0.045],
        ],
        brass,
      )
  }
  body.finish()

  const arm = new TransformNode('Schwertarm', scene)
  arm.parent = root
  const sleeve = forge(scene, arm, mat)
  if (bones) skeletalArm(sleeve)
  else {
    sleeve.shell(
      [
        [0, 0.246, 0.246],
        [0.25, 0.342, 0.342],
        [0.88, 0.21, 0.21],
        [1, 0.196, 0.196],
      ],
      iron,
    )
    for (let i = 0; i < 4; i++) {
      const y = 0.18 + 0.17 * i,
        r = 0.36 - 0.038 * i
      sleeve.shell(
        [
          [y, r, r],
          [y + 0.13, r - 0.03, r - 0.03],
        ],
        lacquer,
      )
      sleeve.shell(
        [
          [y, r + 0.006, r + 0.006],
          [y + 0.025, r, r],
        ],
        brass,
      )
    }
  }
  sleeve.finish()
  const grip = new TransformNode('Feuerkatana', scene)
  grip.parent = root
  const sword = forge(scene, grip, mat)
  sword.tube(
    [
      [0, 0, -0.8, 0.08],
      [0, 0, 0.46, 0.086],
    ],
    iron,
  )
  for (let i = 0; i < 12; i++) {
    const z = -0.81 + i * 0.096
    sword.tube(
      [
        [0, 0, z, 0.092],
        [0, 0, z + 0.029, 0.093],
      ],
      i === 0 ? brass : lacquer,
    )
  }
  for (let i = 0; i < 4; i++) {
    const z = i * 0.11 - 0.17
    sword.tube(
      [
        [-0.17, 0.12, z, 0.086],
        [-0.18, -0.07, z, 0.077],
        [0.04, -0.16, z, 0.073],
        [0.16, -0.02, z, 0.054],
      ],
      bones ? 6 : iron,
    )
  }
  sword.tube(
    [
      [0, 0, 0.24, 0.1],
      [0, 0, 0.35, 0.36],
      [0, 0, 0.41, 0.315],
      [0, 0, 0.45, 0.145],
    ],
    brass,
  )
  for (const s of [-1, 1])
    sword.tube(
      [
        [0, 0, 0.33, 0.083],
        [0, 0.46 * s, 0.35, 0.067],
        [0, 0.62 * s, 0.55, 0.005],
      ],
      ember,
    )
  sword.finish()
  return { root, torso, arm, grip, mat, flame: fireBlade(scene, grip, root) }
}
export function guardians(scene: Scene) {
  type Spirit = ReturnType<typeof create>
  const pools: Record<'samurai' | 'bones', Spirit[]> = { samurai: [], bones: [] }
  const counts = { samurai: 0, bones: 0 }
  return {
    begin() {
      counts.samurai = counts.bones = 0
    },
    pose(p: Player, at: { x: number; y: number; z: number }, yaw: number, tick: number) {
      const g = p.guardian
      if (!p.hp || !g || g.until <= tick) return
      const form = g.form ?? 'samurai'
      const pool = pools[form]
      const count = counts[form]++
      const { root, torso, arm, grip, mat, flame } =
        pool[count] ?? (pool[count] = create(scene, form === 'bones'))
      root.setEnabled(true)
      const t = tick / HZ,
        age = tick - g.until + 12 * HZ
      const fade = Math.max(0, Math.min(1, age / 10, (g.until - tick) / 14))
      const phase = tick - (g.strike ?? -100)
      const swing = Math.max(0, (phase + 3) / 6)
      const f = Math.min(1, swing) * Math.max(0, Math.min(1, (14 - phase) / 9))
      const lift = Math.sin(f * Math.PI)
      root.position.set(
        at.x + Math.sin(yaw) * 0.52,
        at.y + 0.046 * Math.sin(t * 3),
        at.z + Math.cos(yaw) * 0.52,
      )
      root.rotation.y = yaw
      root.scaling.set(1, 0.52 + 0.48 * fade, 1)
      // Keep the elbow attached to the pauldron as the shoulder drives the cut.
      const turn = -0.77 * f + 0.044 * Math.sin(t * 2.1)
      torso.rotation.y = turn
      arm.position.set(
        1.7 * Math.cos(turn) + 0.13 * Math.sin(turn),
        2.08,
        0.13 * Math.cos(turn) - 1.7 * Math.sin(turn),
      )
      grip.position.set(1.63 - 1.6 * f, 1.15 + 0.45 * lift, 1.2 + 0.55 * lift)
      grip.rotation.set(-0.71 + 0.98 * f, 1.19 - 2.65 * f, 0)
      const x = grip.position.x - arm.position.x,
        y = grip.position.y - arm.position.y,
        z = grip.position.z - arm.position.z
      arm.scaling.y = Math.hypot(x, y, z)
      arm.rotation.set(Math.atan2(Math.hypot(x, z), y), Math.atan2(x, z), 0)
      mat.setFloat('time', t)
      mat.setFloat('fade', fade)
      mat.setFloat('heat', lift)
      flame(t, fade, swing)
    },
    end() {
      for (const form of ['samurai', 'bones'] as const) {
        const pool = pools[form]
        for (let i = counts[form]; i < pool.length; i++) pool[i].root.setEnabled(false)
      }
    },
  }
}
