import { Bone } from '@babylonjs/core/Bones/bone'
import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import '@babylonjs/core/Shaders/ShadersInclude/bonesDeclaration'
import '@babylonjs/core/Shaders/ShadersInclude/bonesVertex'
import type { Scene } from '@babylonjs/core/scene'
import { DASH_TICKS, HZ, POWERS, type Power } from '../shared/game'
import { rescue, run } from './cartoon'
import { Gait, ease, mix, type HeroMotion } from './heroMotion'
import { BladeAnimation, type Slash } from './heroBlade'

type Action = Slash | Power | 'dash' | 'hurt' | 'dead' | null
type XYZ = [x: number, y: number, z: number]
type Node = [parent: number, ...XYZ]
type Section = [height: number, radiusX: number, radiusZ: number, offsetZ?: number, offsetX?: number]
type PathPoint = [...XYZ, width: number]
type Joint = number | [a: number, b: number, mix: number]
const TAU = Math.PI * 2

// Absolute bind-pose pivots in metres. The hand, foot, scarf and hair joints
// move independently from the body without extra meshes per accessory.
const pivots: Node[] = [
  // Pelvis, waist, neck. Then shoulder, elbow and wrist on each side.
  [-1, 0, 0.93, 0],
  [0, 0, 1.04, 0],
  [1, 0, 1.49, 0.015],
  [1, -0.204, 1.365, 0],
  [3, -0.204, 1.07, 0],
  [4, -0.204, 0.83, 0],
  [1, 0.204, 1.365, 0],
  [6, 0.204, 1.07, 0],
  [7, 0.204, 0.83, 0],
  // Hips, knees, ankles.
  [0, -0.099, 0.93, 0],
  [9, -0.099, 0.51, 0.015],
  [10, -0.099, 0.1, 0],
  [0, 0.099, 0.93, 0],
  [12, 0.099, 0.51, 0.015],
  [13, 0.099, 0.1, 0],
  // Free ends of the scarf, hair, power rings, eyes and eyelids.
  [1, -0.174, 1.44, -0.088],
  [15, -0.306, 1.279, -0.322],
  [1, -0.175, 1.44, -0.088],
  [17, -0.352, 1.257, -0.237],
  [2, 0, 1.68, -0.08],
  [4, -0.204, 0.888, 0],
  [7, 0.204, 0.888, 0],
  [2, 0, 1.614, 0.144],
  [2, 0, 1.635, 0.144],
]

function rig(scene: Scene) {
  const skeleton = new Skeleton('Hafenwacht', 'Hafenwacht', scene)
  for (const [parent, x, y, z] of pivots) {
    const [, px, py, pz] = pivots[parent] ?? [-1, 0, 0, 0]
    new Bone(
      'joint' + skeleton.bones.length,
      skeleton,
      skeleton.bones[parent] ?? null,
      Matrix.Translation(x - px, y - py, z - pz),
    )
  }
  return skeleton
}

// Tailored ovals, tapering curves and cloth sections share one skinned draw.
// Vertex alpha selects dye (1), emissive fibre (2) or skin (3).
function outfit(partner: boolean) {
  const pos: number[] = [],
    indices: number[] = [],
    colors: number[] = []
  const bones: number[] = [],
    weights: number[] = []
  function vertex(j: Joint, dye: number, x: number, y: number, z: number) {
    pos.push(x, y, z)
    colors.push(((dye >> 16) & 255) / 255, ((dye >> 8) & 255) / 255, (dye & 255) / 255, 1 + (dye >>> 24))
    if (typeof j === 'number') {
      bones.push(j, 0, 0, 0)
      weights.push(1, 0, 0, 0)
    } else {
      bones.push(j[0], j[1], 0, 0)
      weights.push(1 - j[2], j[2], 0, 0)
    }
  }
  function connect(n: number) {
    const first = pos.length / 3 - n
    for (let i = 0; i < n; i++) {
      const current = first + i,
        next = first + ((i + 1) % n)
      indices.push(current - n, current, next, current - n, next, next - n)
    }
  }
  function loft(j: Joint, dye: number, sections: Section[], x = 0, z = 0, n = 20, tilt = 0) {
    for (let i = 0; i < sections.length; i++) {
      const [y, rx, rz, dz = 0, dx = 0] = sections[i]
      for (let k = 0; k < n; k++) {
        const a = (TAU * k) / n,
          co = Math.cos(a)
        vertex(j, dye, x + dx + rx * Math.sin(a), y + co * tilt, z + dz + rz * co)
      }
      if (i) connect(n)
    }
  }
  function oval(
    j: Joint,
    dye: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    slope = 0,
    n = 12,
  ) {
    const rows = Math.max(6, Math.floor(n * 0.5))
    for (let i = 0; i <= rows; i++) {
      const a = Math.PI * (i / rows - 0.5)
      for (let k = 0; k < n; k++) {
        const b = (TAU * k) / n,
          dx = Math.cos(a) * rx * Math.sin(b)
        vertex(j, dye, x + dx, y + ry * Math.sin(a) + dx * slope, z + Math.cos(a) * rz * Math.cos(b))
      }
      if (i) connect(n)
    }
  }
  // Loft an elliptical tube along the path. Depth axis can be fixed to keep
  // a ribbon's wide face visible through bends.
  function path(j: Joint, dye: number, points: PathPoint[], flat = 1, n = 8, normal: XYZ = [0, 0, 1]) {
    const ref = new Vector3(...normal)
    for (let i = 0; i < points.length; i++) {
      const [x, y, z, r] = points[i]
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(i + 1, points.length - 1)]
      const up = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      const side = Vector3.Cross(up, ref).normalize()
      const out = Vector3.Cross(side, up)
      for (let k = 0; k < n; k++) {
        const u = r * Math.sin((TAU * k) / n),
          v = r * flat * Math.cos((TAU * k) / n)
        vertex(j, dye, x + side.x * u + out.x * v, y + side.y * u + out.y * v, z + side.z * u + out.z * v)
      }
      if (i) connect(n)
    }
  }
  // Subdivide the broad hair clumps once, retaining sharp, tapered tips.
  function strand(j: number, dye: number, points: PathPoint[], normal?: XYZ) {
    const smooth = [points[0]]
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      for (const t of [0.22, 0.78]) smooth.push(a.map((x, k) => x + t * (b[k] - x)) as PathPoint)
    }
    smooth.push(points[points.length - 1])
    path(j, dye, smooth, 0.56, 8, normal)
  }
  const pigment = (s: string) => parseInt(s.slice(1), 16)
  const ink = 0x10162c,
    navy = 0x1d2b4d,
    slate = 0x334667,
    ocean = 0x2d6788
  const ivory = 0xfff0cc,
    seam = pigment(rescue.shirt),
    sole = pigment(rescue.shoes)
  const coral = partner ? 0x149eaa : 0xff5523
  const red = partner ? 0x145581 : 0xbb2530
  const highlight = partner ? 0x65efde : 0xff7936
  const gold = 0xffb33e,
    cyan = 0x159fffb,
    white = 0xf9fffe
  const face = partner ? 0x2bc7558 : 0x2ffbf92,
    blush = 0x2df785e
  const hair = partner ? 0xcbb8a4 : 0x162442
  const lock = partner ? 0xffedcd : 0x253d6c
  const shine = partner ? 0xfffaf0 : 0x4064a0

  // Neoprene underlayer, harness and a fleeced storm jacket with a double hem.
  loft(0, navy, [
    [0.824, 0.08, 0.07],
    [0.87, 0.178, 0.115],
    [0.939, 0.188, 0.128],
    [1.04, 0.151, 0.117],
    [1.105, 0.157, 0.109],
    [1.14, 0, 0],
  ])
  loft(0, ink, [
    [0.97, 0.187, 0.134],
    [1.036, 0.166, 0.128],
  ])
  loft(0, slate, [
    [0.985, 0.184, 0.135],
    [1.001, 0.18, 0.135],
  ])
  oval(0, ink, 0, 1.001, 0.131, 0.054, 0.032, 0.009)
  oval(0, gold, 0, 1.001, 0.14, 0.034, 0.019, 0.004)
  // Belt-pack under the scarf. Straps angle inwards towards their buckles.
  loft(
    0,
    red,
    [
      [0.799, 0, 0],
      [0.813, 0.115, 0.049],
      [0.85, 0.137, 0.063],
      [0.935, 0.143, 0.065],
      [0.988, 0.134, 0.05],
      [1, 0.09, 0.019],
      [1, 0, 0],
    ],
    -0.036,
    -0.142,
    24,
  )
  loft(
    0,
    coral,
    [
      [0.887, 0.14, 0.066],
      [0.94, 0.145, 0.07],
      [0.97, 0.146, 0.069],
      [0.992, 0.124, 0.058],
      [1.01, 0, 0],
    ],
    -0.036,
    -0.143,
    24,
  )
  loft(
    0,
    ivory,
    [
      [0.838, 0.136, 0.065],
      [0.866, 0.139, 0.065],
    ],
    -0.036,
    -0.142,
    24,
  )
  for (const s of [-1, 1]) {
    const x = -0.036 + s * 0.081
    path(
      0,
      ink,
      [
        [x + s * 0.009, 0.813, -0.174, 0.013],
        [x, 0.863, -0.196, 0.016],
        [x, 0.932, -0.21, 0.016],
        [x, 0.978, -0.205, 0.016],
        [x + s * 0.007, 1.015, -0.125, 0.016],
      ],
      0.52,
    )
    oval(0, seam, x, 0.927, -0.22, 0.023, 0.022, 0.005)
    oval(0, ink, x, 0.93, -0.225, 0.015, 0.013, 0.004)
  }
  loft(
    1,
    red,
    [
      [1.032, 0, 0],
      [1.032, 0.191, 0.151],
      [1.09, 0.193, 0.152],
      [1.11, 0, 0],
    ],
    0,
    0,
    28,
  )
  loft(
    1,
    coral,
    [
      [1.078, 0.196, 0.156],
      [1.119, 0.203, 0.16],
      [1.17, 0.179, 0.146],
      [1.228, 0.177, 0.155, 0.01],
      [1.296, 0.205, 0.165, 0.011],
      [1.37, 0.223, 0.155],
      [1.406, 0.211, 0.14],
      [1.449, 0.102, 0.105],
      [1.456, 0, 0],
    ],
    0,
    0,
    28,
  )
  loft(
    1,
    ink,
    [
      [1.038, 0.195, 0.154],
      [1.061, 0.197, 0.156],
    ],
    0,
    0,
    28,
  )
  loft(
    1,
    highlight,
    [
      [1.062, 0.197, 0.156],
      [1.076, 0.201, 0.157],
    ],
    0,
    0,
    28,
  )
  path(1, navy, [
    [0, 1.03, 0.153, 0.012],
    [0, 1.11, 0.161, 0.014],
    [0, 1.17, 0.147, 0.014],
    [0, 1.25, 0.17, 0.014],
    [0, 1.3, 0.176, 0.014],
    [0, 1.4, 0.146, 0.014],
  ])
  path(1, ivory, [
    [0, 1.03, 0.162, 0.003],
    [0, 1.11, 0.175, 0.003],
    [0, 1.17, 0.161, 0.003],
    [0, 1.25, 0.184, 0.003],
    [0, 1.3, 0.19, 0.003],
    [0, 1.4, 0.16, 0.003],
  ])
  loft(1, face, [
    [1.403, 0.073, 0.065],
    [1.48, 0.06, 0.062, 0.007],
    [1.59, 0.07, 0.075, 0.016],
  ])
  // Dropped hood and a turned-up rim, dark lining behind the neck.
  loft(
    1,
    red,
    [
      [1.302, 0, 0],
      [1.314, 0.11, 0.079],
      [1.36, 0.186, 0.121],
      [1.441, 0.225, 0.149, 0.037],
      [1.47, 0.216, 0.132, 0.066],
      [1.483, 0, 0],
    ],
    0,
    -0.108,
    28,
    -0.028,
  )
  loft(
    1,
    highlight,
    [
      [1.388, 0.21, 0.172, -0.034],
      [1.457, 0.235, 0.207, -0.038],
      [1.471, 0.235, 0.205, -0.038],
      [1.492, 0.15, 0.13, -0.016],
      [1.491, 0.109, 0.106],
    ],
    0,
    0,
    30,
    -0.036,
  )
  loft(
    1,
    red,
    [
      [1.406, 0.222, 0.195, -0.036],
      [1.451, 0.24, 0.21, -0.037],
    ],
    0,
    0,
    30,
    -0.036,
  )
  loft(
    1,
    ink,
    [
      [1.469, 0.16, 0.14],
      [1.5, 0.142, 0.114],
      [1.508, 0.094, 0.1],
      [1.49, 0.059, 0.073],
    ],
    0,
    0,
    24,
    -0.023,
  )
  loft(
    1,
    navy,
    [
      [1.422, 0.134, 0.145],
      [1.463, 0.148, 0.165],
      [1.49, 0.14, 0.117],
    ],
    0,
    0.015,
    26,
    -0.006,
  )

  // White wake insignia on the back of the jacket.
  for (let line = 0; line < 2; line++) {
    const y = 1.277 - line * 0.035
    const stripe: PathPoint[] = []
    for (let i = 0; i <= 16; i++) {
      const x = 0.0125 * (i - 8)
      stripe.push([x, y + 0.01 * Math.sin((i * Math.PI) / 4), -0.16 + x * x * 2.0, 0.0095])
    }
    path(1, ivory, stripe)
  }
  path(1, ivory, [
    [-0.067, 1.214, -0.15, 0.011],
    [0, 1.144, -0.162, 0.014],
    [0.067, 1.214, -0.15, 0.011],
  ])
  path(1, cyan, [
    [-0.024, 1.215, -0.16, 0.007],
    [0, 1.19, -0.165, 0.008],
    [0.024, 1.215, -0.16, 0.007],
  ])

  // Head, cheek planes and a rounded jaw.
  loft(
    2,
    face,
    [
      [1.5, 0, 0, 0.088],
      [1.513, 0.044, 0.052, 0.082],
      [1.55, 0.088, 0.1, 0.049],
      [1.586, 0.117, 0.127, 0.027],
      [1.635, 0.13, 0.134, 0.021],
      [1.69, 0.13, 0.129, 0.014],
      [1.75, 0.116, 0.112],
      [1.788, 0.06, 0.061],
      [1.795, 0, 0],
    ],
    0,
    0,
    32,
  )
  path(2, blush, [
    [-0.004, 1.585, 0.155, 0.0005],
    [-0.001, 1.582, 0.156, 0.0016],
    [0.004, 1.582, 0.155, 0.0005],
  ])
  path(2, 0x783c42, [
    [-0.024, 1.55, 0.147, 0.001],
    [0, 1.547, 0.151, 0.0026],
    [0.023, 1.553, 0.148, 0.001],
  ])
  oval(2, hair, 0, 1.696, -0.023, 0.155, 0.162, 0.154, 0, 28)
  loft(
    2,
    hair,
    [
      [1.656, 0.14, 0.092],
      [1.71, 0.155, 0.121],
      [1.797, 0.113, 0.123],
      [1.835, 0.058, 0.081],
      [1.846, 0, 0],
    ],
    0,
    0.018,
    24,
  )
  for (const s of [-1, 1]) {
    const eye = s * 0.054
    oval(2, face, s * 0.127, 1.584, 0.005, 0.024, 0.038, 0.018)
    oval(2, gold, s * 0.14, 1.55, 0.027, 0.008, 0.015, 0.008)
    oval(22, 0xfffcf4, eye, 1.614, 0.144, 0.037, 0.021, 0.009, s * 0.15, 16)
    oval(22, ink, s * 0.048, 1.613, 0.153, 0.0165, 0.021, 0.007, 0, 14)
    oval(22, ocean, s * 0.048, 1.612, 0.157, 0.014, 0.017, 0.006)
    oval(22, ink, s * 0.048, 1.617, 0.162, 0.007, 0.012, 0.003)
    oval(22, 0x55fffd, s * 0.048, 1.603, 0.163, 0.008, 0.003, 0.001)
    oval(22, white, s * 0.048 - 0.006, 1.62, 0.166, 0.004, 0.004, 0.002)
    path(23, ink, [
      [s * 0.016, 1.617, 0.155, 0.001],
      [s * 0.036, 1.633, 0.155, 0.004],
      [s * 0.063, 1.638, 0.15, 0.006],
      [s * 0.084, 1.636, 0.146, 0.006],
      [s * 0.103, 1.646, 0.131, 0.001],
    ])
    path(2, hair, [
      [s * 0.021, 1.651, 0.158, 0.002],
      [s * 0.07, 1.665, 0.142, 0.005],
      [s * 0.1, 1.66, 0.111, 0],
    ])
    for (let i = 0; i < 3; i++) {
      const x = s * (0.067 + i * 0.007)
      path(2, blush, [
        [x, 1.58, 0.151 - i * 0.003, 0.001],
        [x + s * 0.004, 1.586, 0.152 - i * 0.003, 0.001],
      ])
    }
  }
  // A layered bob. Each clump is a tapered bent section rather than a polygon card.
  for (let i = -7; i <= 7; i++) {
    const a = i * 0.275,
      s = Math.sin(a),
      c = Math.cos(a)
    const w = i % 2 === 0 ? 1 : 0.84
    const tip = 0.19 + 0.025 * Math.sin(i * 2.72)
    const depth: XYZ = [s, 0, -c]
    strand(
      19,
      i % 3 ? hair : lock,
      [
        [0.044 * s, 1.828, -0.044 * c, 0.042],
        [0.115 * s, 1.777, -0.115 * c - 0.016, 0.055],
        [0.143 * s, 1.698, -0.146 * c - 0.022, 0.049],
        [0.146 * s - 0.014, 1.623, -0.151 * c - 0.022, 0.043 * w],
        [0.15 * s - 0.049, 1.55 + 0.035 * Math.cos(i), -0.168 * c - 0.025, 0.025 * w],
        [tip * s - 0.077, 1.535 + 0.039 * Math.cos(i * 1.6), -0.182 * c - 0.066, 0.0004],
      ],
      depth,
    )
    // Thin painted highlight follows the lock's crest.
    if (i % 2 === 0)
      path(
        19,
        shine,
        [
          [0.099 * s, 1.818, -0.099 * c - 0.016, 0.001],
          [0.142 * s, 1.787, -0.142 * c - 0.023, 0.019],
          [0.163 * s, 1.752, -0.166 * c - 0.021, 0],
        ],
        0.4,
        6,
        depth,
      )
  }
  for (let i = -3; i <= 3; i++) {
    const u = i / 3
    strand(2, i % 2 ? lock : hair, [
      [-0.03, 1.81, 0.046, 0.026],
      [u * 0.094, 1.768, 0.124 - 0.032 * u * u, 0.055],
      [u * 0.127 + 0.016, 1.702, 0.161 - 0.064 * u * u, 0.04],
      [u * 0.148 + 0.011, 1.665 - 0.07 * Math.pow(Math.abs(u), 3), 0.169 - 0.074 * u * u, 0.02],
      [
        u * 0.144 + 0.04,
        1.639 - 0.092 * Math.pow(Math.abs(u), 3) + 0.014 * Math.sin(i * 2),
        0.169 - 0.062 * u * u,
        0.001,
      ],
    ])
  }
  path(
    2,
    lock,
    [
      [0.054, 1.802, -0.07, 0.028],
      [0.015, 1.852, -0.035, 0.015],
      [-0.045, 1.875, -0.05, 0.011],
      [-0.086, 1.858, -0.07, 0.001],
    ],
    0.65,
  )
  for (let i = 0; i < 2; i++)
    path(
      2,
      i ? cyan : gold,
      [
        [0.123, 1.723 - i * 0.027, 0.145, 0.006],
        [0.155, 1.69 - i * 0.027, 0.086, 0.005],
      ],
      1,
      8,
      [0, 1, 0],
    )
  // Nested rescue mitts, luminous wrist seals and asymmetric harness.
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 3 : 6,
      elbow = arm + 1,
      hand = arm + 2,
      x = s * 0.204
    loft(
      arm,
      coral,
      [
        [1.048, 0, 0],
        [1.062, 0.081, 0.094],
        [1.141, 0.088, 0.087],
        [1.21, 0.082, 0.084],
        [1.315, 0.096, 0.107],
        [1.359, 0.094, 0.1],
        [1.401, 0.082, 0.082],
        [1.433, 0.047, 0.055],
        [1.44, 0, 0],
      ],
      x,
    )
    loft(
      arm,
      red,
      [
        [1.046, 0.072, 0.077],
        [1.068, 0.095, 0.102],
        [1.103, 0.091, 0.095],
        [1.128, 0.085, 0.092],
      ],
      x,
    )
    loft(
      arm,
      ivory,
      [
        [1.217, 0.088, 0.094],
        [1.27, 0.094, 0.1],
      ],
      x,
    )
    loft(
      arm,
      highlight,
      [
        [1.271, 0.094, 0.102],
        [1.28, 0.095, 0.103],
      ],
      x,
    )
    path(1, red, [
      [s * 0.105, 1.083, 0.13, 0.01],
      [s * 0.143, 1.141, 0.102, 0.016],
      [s * 0.157, 1.181, 0.065, 0.01],
    ])
    // Jacket drawstrings.
    path(1, ivory, [
      [s * 0.112, 1.418, 0.121, 0.004],
      [s * 0.1, 1.387, 0.135, 0.004],
      [s * 0.084, 1.307, 0.17, 0.004],
    ])
    oval(1, ink, s * 0.084, 1.304, 0.17, 0.006, 0.013, 0.005)
    loft(
      elbow,
      ink,
      [
        [0.8, 0.047, 0.048],
        [0.872, 0.063, 0.064],
        [1, 0.074, 0.079],
        [1.06, 0.08, 0.08],
        [1.126, 0, 0],
      ],
      x,
    )
    loft(
      elbow,
      slate,
      [
        [0.911, 0.068, 0.07],
        [0.993, 0.08, 0.082],
        [1.009, 0.078, 0.082],
      ],
      x,
    )
    for (const [y, r, dye] of [
      [0.85, 0.075, navy],
      [0.863, 0.08, cyan],
      [0.89, 0.079, ink],
      [0.911, 0.08, cyan],
      [0.943, 0.081, ink],
    ]) {
      loft(
        elbow,
        dye,
        [
          [y - 0.012, r - 0.01, r - 0.01],
          [y - 0.01, r, r],
          [y + 0.008, r, r],
          [y + 0.012, r - 0.006, r - 0.006],
        ],
        x,
      )
    }
    oval(elbow, ivory, x + s * 0.078, 0.887, 0, 0.009, 0.021, 0.022)
    oval(elbow, cyan, x + s * 0.085, 0.887, 0, 0.008, 0.015, 0.017)
    loft(
      s < 0 ? 20 : 21,
      cyan,
      [
        [0.88, 0.112, 0.112],
        [0.886, 0.122, 0.122],
        [0.89, 0.122, 0.122],
        [0.896, 0.112, 0.112],
        [0.88, 0.112, 0.112],
      ],
      x,
      0,
      32,
    )
    oval(hand, navy, x, 0.786, 0, 0.044, 0.071, 0.053)
    oval(hand, ink, x - s * 0.027, 0.774, 0.042, 0.024, 0.044, 0.017)
    oval(hand, coral, x + s * 0.039, 0.787, 0.001, 0.006, 0.029, 0.033)
    for (let k = 0; k < 4; k++) {
      const dz = 0.034 - k * 0.021
      const length = [0.043, 0.047, 0.045, 0.036][k]
      path(hand, ink, [
        [x, 0.762, dz, 0.016],
        [x, 0.741, dz, 0.014],
        [x - s * 0.007, 0.75 - length, dz, 0.013],
        [x - s * 0.024, 0.744 - length, dz, 0.01],
        [x - s * 0.032, 0.744 - length, dz, 0.001],
      ])
    }
    // Long tapered dive suit and high-top trainers. Knees remain covered in full stride.
    const hip = s < 0 ? 9 : 12,
      knee = hip + 1,
      boot = hip + 2,
      tx = s * 0.099
    loft(
      hip,
      navy,
      [
        [0.466, 0, 0],
        [0.477, 0.051, 0.056, 0.014],
        [0.512, 0.062, 0.066, 0.014],
        [0.6, 0.068, 0.069, 0.01],
        [0.76, 0.088, 0.098],
        [0.855, 0.095, 0.11, -0.006],
        [0.913, 0.094, 0.115, -0.004],
        [0.96, 0.07, 0.092],
        [0.997, 0, 0],
      ],
      tx,
    )
    path(hip, slate, [
      [tx + s * 0.074, 0.918, -0.052, 0.014],
      [tx + s * 0.074, 0.755, -0.045, 0.017],
      [tx + s * 0.055, 0.622, -0.038, 0.013],
      [tx + s * 0.045, 0.55, -0.036, 0],
    ])
    loft(
      hip,
      ink,
      [
        [0.707, 0.088, 0.099],
        [0.749, 0.092, 0.102],
      ],
      tx,
    )
    if (s > 0) {
      // Water-resistant hip pouch with a split flap and a quick-release tab.
      loft(
        hip,
        ink,
        [
          [0.723, 0.054, 0.068],
          [0.844, 0.056, 0.074],
          [0.861, 0, 0],
        ],
        tx + 0.093,
        -0.035,
        10,
      )
      loft(
        hip,
        slate,
        [
          [0.782, 0.057, 0.076],
          [0.852, 0.057, 0.077],
        ],
        tx + 0.093,
        -0.035,
        10,
      )
      oval(hip, gold, tx + 0.089, 0.79, -0.105, 0.014, 0.028, 0.006)
    }
    loft(
      knee,
      ink,
      [
        [0.105, 0.049, 0.057],
        [0.204, 0.046, 0.054],
        [0.361, 0.065, 0.078, -0.01],
        [0.445, 0.061, 0.072, 0.003],
        [0.509, 0.062, 0.062, 0.01],
        [0.563, 0.041, 0.046, 0.01],
        [0.584, 0, 0],
      ],
      tx,
    )
    loft(
      knee,
      slate,
      [
        [0.288, 0.063, 0.077, -0.01],
        [0.362, 0.071, 0.08, -0.01],
        [0.39, 0.068, 0.082, -0.007],
      ],
      tx,
    )
    oval(knee, slate, tx, 0.503, 0.072, 0.052, 0.065, 0.024)
    loft(
      knee,
      coral,
      [
        [0.247, 0.064, 0.073],
        [0.288, 0.067, 0.08, -0.01],
      ],
      tx,
    )
    loft(
      knee,
      ivory,
      [
        [0.258, 0.066, 0.076, -0.004],
        [0.273, 0.069, 0.08, -0.006],
      ],
      tx,
    )
    loft(
      knee,
      navy,
      [
        [0.104, 0.057, 0.061],
        [0.163, 0.066, 0.072],
        [0.23, 0.06, 0.067],
        [0.25, 0.065, 0.074],
      ],
      tx,
    )
    loft(
      boot,
      sole,
      [
        [0.004, 0, 0, 0.045],
        [0.004, 0.077, 0.139, 0.048],
        [0.036, 0.079, 0.144, 0.048],
        [0.059, 0.082, 0.139, 0.044],
      ],
      tx,
    )
    loft(
      boot,
      ivory,
      [
        [0.03, 0.08, 0.143, 0.048],
        [0.067, 0.079, 0.142, 0.046],
        [0.088, 0.072, 0.123, 0.031],
        [0.13, 0.068, 0.078, 0.001],
        [0.166, 0.064, 0.072],
        [0.18, 0.042, 0.047],
        [0.184, 0, 0],
      ],
      tx,
    )
    loft(
      boot,
      coral,
      [
        [0.125, 0.071, 0.084, 0.006],
        [0.153, 0.076, 0.085, 0.006],
        [0.172, 0.07, 0.079, 0.005],
      ],
      tx,
    )
    oval(boot, ink, tx, 0.093, -0.073, 0.047, 0.039, 0.018)
    oval(boot, cyan, tx, 0.105, -0.089, 0.027, 0.008, 0.003)
    for (let k = 0; k < 3; k++) {
      const y = 0.098 + 0.014 * k,
        z = 0.127 - 0.016 * k
      path(boot, navy, [
        [tx - 0.043, y - 0.01, z - 0.022, 0.003],
        [tx, y, z, 0.005],
        [tx + 0.043, y - 0.01, z - 0.022, 0.003],
      ])
    }
  }

  // Tidal light blade. The guard repeats the coat's wave motif. The gloved
  // hand and all the coloured facets share bone 8 and the same draw call.
  const gripX = 0.178,
    gripY = 0.748
  function band(dye: number, z: number, r: number, depth: number, stretch = 1) {
    path(
      8,
      dye,
      [
        [gripX, gripY, z - depth, r * 0.74],
        [gripX, gripY, z - depth * 0.68, r],
        [gripX, gripY, z + depth * 0.68, r],
        [gripX, gripY, z + depth, r * 0.74],
      ],
      stretch,
      16,
      [1, 0, 0],
    )
  }
  band(ink, -0.043, 0.026, 0.148)
  for (let i = 0; i < 6; i++) {
    const z = -0.173 + i * 0.022
    band(i % 2 ? navy : coral, z, 0.028, 0.008)
  }
  band(gold, -0.191, 0.031, 0.013)
  oval(8, cyan, gripX, gripY, -0.203, 0.021, 0.021, 0.009)
  band(gold, 0.071, 0.032, 0.019)
  band(ink, 0.104, 0.104, 0.015, 0.76)
  band(gold, 0.104, 0.113, 0.008, 0.78)
  band(cyan, 0.131, 0.055, 0.013, 0.73)
  band(navy, 0.151, 0.054, 0.021, 0.55)
  for (const s of [-1, 1]) {
    path(
      8,
      gold,
      [
        [gripX, gripY + s * 0.035, 0.118, 0.023],
        [gripX, gripY + s * 0.091, 0.136, 0.017],
        [gripX, gripY + s * 0.121, 0.19, 0.001],
      ],
      0.86,
      8,
      [1, 0, 0],
    )
    oval(8, cyan, gripX, gripY + s * 0.095, 0.14, 0.017, 0.017, 0.017)
  }
  // Each section is a narrow asymmetric octagon with a luminous bevel.
  const facets = [
    [0, 1.05, navy],
    [-0.84, 0.85, ocean],
    [-1, 0.32, cyan],
    [-0.95, -0.16, 0x1ddffff],
    [0, -1, white],
    [0.95, -0.16, 0x1ddffff],
    [1, 0.32, cyan],
    [0.84, 0.85, ocean],
  ]
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const width = (1 - 0.31 * t) * (1 - ease((t - 0.86) / 0.14))
    for (const [x, y, dye] of facets) {
      vertex(8, dye, gripX + 0.016 * x * width, gripY + 0.047 * y * width + 0.082 * t * t, 0.159 + t * 1.14)
    }
    if (i) connect(facets.length)
  }

  // Two articulated pennants flow from the left shoulder. The join is skinned
  // to both bones, so it remains closed when the pennant turns back on itself.
  for (let i = 0; i < 2; i++) {
    const j = 15 + i * 2
    const rgb = i ? coral : red
    const [, , y, z] = pivots[j + 1]
    const x = pivots[j + 1][1]
    const dx = i ? -0.038 : -0.132
    const dz = i ? -0.31 : -0.386
    const dy = i ? -0.191 : -0.286
    const widths = [0.029, 0.046, 0.054, 0.062, 0.059, 0.055, 0.052, 0.045, 0.036, 0.025, 0.002]
    for (let k = 0; k < widths.length; k++) {
      const u = (k - 4) / 6,
        r = widths[k]
      const px = u < 0 ? x + (x + 0.174) * u * 1.5 : x + dx * u
      const py = u < 0 ? y + (y - 1.44) * u * 1.5 : y + dy * u
      const pz = u < 0 ? z + (z + 0.088) * u * 1.5 : z + dz * u
      const colour = k === 7 ? ivory : k > 7 ? highlight : rgb
      for (let h = 0; h < 8; h++) {
        const a = (h * TAU) / 8,
          w = Math.sin(a) * r,
          v = Math.cos(a) * 0.005
        vertex(
          [j, j + 1, Math.min(1, Math.max(0, 0.5 + u * 2.7))],
          colour,
          px - w,
          py + w * 0.46 - v,
          pz + v - w * 0.13,
        )
      }
      if (k) connect(8)
    }
  }

  const data = new VertexData(),
    normals: number[] = []
  VertexData.ComputeNormals(pos, indices, normals)
  data.positions = pos
  data.indices = indices
  data.normals = normals
  data.colors = colors
  data.matricesIndices = bones
  data.matricesWeights = weights
  return data
}

function cel(scene: Scene) {
  const material = new ShaderMaterial(
    'Marine • cel',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 world, viewProjection;
      varying vec3 vNormal, vPosition;
      varying vec4 vColor;
      #include<bonesDeclaration>
      void main() {
        mat4 finalWorld = world;
        #include<bonesVertex>
        vec4 p = finalWorld * vec4(position,1.);
        gl_Position = viewProjection * p;
        vPosition = p.xyz;
        vNormal = mat3(finalWorld) * normal;
        vColor = color;
      }
    `,
      fragmentSource: `
      precision highp float;
      varying vec3 vNormal, vPosition;
      varying vec4 vColor;
      uniform vec3 eye, aura;
      uniform float pulse;
      void main() {
        vec3 n=normalize(vNormal), v=normalize(eye-vPosition);
        vec3 key=normalize(vec3(-.72,.59,.39));
        float strength=dot(n,key);
        float edge=1.-abs(dot(n,v));
        float lit=smoothstep(-.17,-.05,strength);
        vec3 dye=vColor.rgb;
        vec3 light=mix(vec3(.75,.68,.78),vec3(1.,.98,.97),lit);
        light += smoothstep(.55,.65,strength)*vec3(.11,.085,.06);
        light += max(0., n.y)*vec3(.04,.12,.17);
        if (vColor.a>2.5) light=mix(light,vec3(1.,.94,.97),.62);
        vec3 tint=dye*light;
        vec3 rim=mix(vec3(.1,.43,.58),vec3(1.,.53,.20),smoothstep(.0,.52,strength));
        tint += rim * smoothstep(.53,.73,edge)*.6;
        tint *= 1.-.73*smoothstep(.78,.97,edge);
        if(vColor.a>1.5 && vColor.a<2.5) tint=mix(dye,aura+.35,pulse);
        tint += aura*pulse*edge*.73;
        gl_FragColor=vec4(tint,1.);
      }
    `,
    },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: ['viewProjection', 'world', 'eye', 'pulse', 'aura'],
    },
  )
  material.backFaceCulling = false
  return material
}

function footprint(scene: Scene, root: TransformNode) {
  const shadow = new Mesh('Stand', scene)
  shadow.parent = root
  const mesh = new VertexData(),
    pos = [0, 0.013, 0],
    indices: number[] = [],
    colors = [0, 0, 0, 0.64]
  for (let i = 0; i < 24; i++) {
    pos.push(0.42 * Math.cos((i * TAU) / 24), 0.013, 0.29 * Math.sin((i * TAU) / 24))
    indices.push(0, i + 1, ((i + 1) % 24) + 1)
    colors.push(0, 0, 0, 0)
  }
  mesh.positions = pos
  mesh.indices = indices
  mesh.colors = colors
  mesh.applyToMesh(shadow)
  shadow.hasVertexAlpha = true
  const mat = new StandardMaterial('Stand', scene)
  mat.disableLighting = true
  mat.backFaceCulling = false
  shadow.material = mat
  shadow.isPickable = false
  return shadow
}

const charge = {
  push: new Color3(1, 0.4, 0.06),
  pull: new Color3(0.01, 1, 0.8),
  core: new Color3(0.04, 0.44, 1),
  cut: new Color3(1, 0.09, 0.75),
  dash: new Color3(0.1, 0.78, 1),
}
export function createHero(scene: Scene, partner: boolean) {
  const root = new TransformNode('Hafenwacht', scene)
  const model = new Mesh('Flutläuferin', scene)
  model.parent = root
  outfit(partner).applyToMesh(model)
  model.isPickable = false
  const material = cel(scene)
  model.material = material
  const skeleton = rig(scene)
  model.skeleton = skeleton
  const shadow = footprint(scene, root)
  const b = skeleton.bones
  const gait = new Gait(),
    blade = new BladeAnimation(),
    ring = new Vector3()
  const lid = new Vector3()

  return {
    root,
    update(time: number, dt: number, speed: number, action: Action, age: number, motion?: HeroMotion) {
      const dead = action === 'dead' ? ease(age / 0.62) : 0
      const dash =
        action === 'dash'
          ? (0.26 + 0.74 * ease(age / 0.05)) * (1 - ease((age - DASH_TICKS / HZ + 0.07) / 0.14))
          : 0
      const hurt = action === 'hurt' ? 1 - ease(age / 0.28) : 0
      const push = action === 'push',
        pull = action === 'pull',
        core = action === 'core'
      const attack = push || pull || core
      const technique = action === 'slash1' || action === 'slash2' || action === 'slash3' || action === 'cut'
      blade.sample(technique ? action : null, age)
      // Centre the fastest part of the gesture on the server's impact tick.
      const delay = attack ? POWERS[action].windup / HZ : 0
      const wind = attack ? ease(age / (delay * 0.7)) : 0
      const strike = attack ? ease((age - delay * 0.68) / (0.64 * delay)) : 0
      const hold = attack ? 1 - ease((age - delay - 0.11) / 0.24) : 0
      const windup = wind * (1 - strike) * hold + blade.anticipation,
        impact = strike * hold + blade.impact
      const energy =
        (windup * 0.36 + impact * 0.77) * (technique && action !== 'cut' ? 0.54 : 1) + dash * 0.42
      const breath = Math.sin(time * 2.7 + (partner ? 1.2 : 0))
      const altitude = motion?.height ?? 0
      shadow.position.y = -altitude
      shadow.visibility = 1 / (1 + altitude * 0.95)
      shadow.scaling.setAll(1 + 0.15 * altitude)
      gait.pose(b, root, dt, speed, motion, breath, dash, dead, windup, impact)
      shadow.rotation.set(-gait.slope * Math.sin(root.rotation.y), 0, gait.slope * Math.cos(root.rotation.y))
      const { wave, drive, sprint, air, fall, rise, brake, land, turn, side } = gait
      const rush = sprint * drive
      const gesture = windup + impact
      const idlePose = (1 - drive) * (1 - air) * (1 - gesture) * (1 - dash)
      const twist = blade.twist + (core ? 0.52 * windup - 0.21 * impact : 0)
      const lean =
        blade.lean +
        gait.lean * (1 - 0.88 * gesture) +
        0.06 * impact -
        0.19 * hurt +
        0.83 * dead +
        0.022 * breath +
        (push ? -0.185 * windup + 0.24 * impact : pull ? 0.2 * windup - 0.26 * impact : 0)
      const roll =
        gait.roll * (1 - blade.weight) + 0.066 * wave - 0.15 * hurt - 0.11 * blade.impact + 0.03 * idlePose
      b[1].setYawPitchRoll(twist + gait.twist * (1 - blade.weight) + 0.127 * idlePose, lean, roll)
      b[2].setYawPitchRoll(
        -0.56 * twist - 0.65 * gait.twist + 0.038 * Math.cos(time * 1.25) - 0.12 * idlePose + 0.21 * turn,
        -0.68 * lean + 0.038 + 0.32 * dead - 0.18 * rise + 0.16 * fall,
        0.09 * windup - 0.4 * roll,
      )
      b[19].setYawPitchRoll(
        0.049 * Math.sin(time * 4) + 0.04 * wave - 0.22 * turn,
        0.022 * breath + 0.12 * drive + 0.12 * rush + 0.23 * fall - 0.11 * land,
        0.05 * Math.cos(time * 3.5) - 0.12 * side,
      )
      const blink = Math.max(
        dead,
        hurt,
        ease(1 - Math.abs(((time + (partner ? 1 : 0)) % 3.8) - 3.6) * 11) * (1 - impact),
      )
      b[22].setScale(lid.set(1, 1 - 0.997 * blink, 1))
      b[23].setPosition(lid.set(0, 0.145 - 0.021 * blink, 0.129 + 0.006 * blink))
      b[23].setScale(lid.set(1, 1 - 0.59 * blink, 1))
      for (let k = 0; k < 2; k++) {
        const s = k ? 1 : -1
        const arm = 3 + 3 * k
        let shoulder = 0.21 + s * wave * run.swing - 0.05 * drive + 0.022 * breath + 0.13 * s * idlePose
        let elbow = -0.48 - 0.73 * drive - 0.23 * s * wave + 0.126 * s * idlePose
        let spread = 0.214 + 0.022 * breath + 0.032 * drive
        let swing = 0
        shoulder = mix(shoulder, 0.77 + s * wave * 0.28, rush)
        elbow = mix(elbow, -0.31 - 0.16 * s * wave, rush)
        spread += 0.135 * rush + 0.37 * brake + 0.34 * land + 0.22 * Math.abs(turn)
        shoulder = mix(shoulder, -0.11 + 0.65 * s - 0.48 * rise - 0.32 * fall, air) - 0.67 * brake
        elbow = mix(elbow, -0.7 + 0.23 * s, air) - 0.31 * land
        spread += 0.39 * air + 0.31 * fall
        if (k) {
          shoulder = mix(shoulder, 0.28 + 0.26 * wave + 0.066 * breath, 0.68 * (1 - rush) * (1 - air))
          elbow = mix(elbow, -0.72 + 0.17 * wave, 0.74 * (1 - rush) * (1 - air))
          spread += 0.11
        }
        if (k && attack) {
          shoulder = mix(shoulder, 0.81, gesture)
          elbow = mix(elbow, -0.49, gesture)
          spread += 0.22 * gesture
        } else if (push || pull) {
          const forward = push ? impact : windup
          const drawn = push ? windup : impact
          shoulder += (-1.68 - shoulder) * forward + (0.44 - shoulder) * drawn
          elbow += (-0.08 - elbow) * forward + (-1.75 - elbow) * drawn
          spread += 0.3 * drawn
          swing = s * 0.18 * forward
        }
        if (core && !k) {
          shoulder += (-2.85 - shoulder) * windup + (-1.7 - shoulder) * impact
          elbow += -0.06 * windup + 0.42 * impact
          spread += 0.23 * windup
        }
        shoulder = mix(shoulder, 0.76 * gait.forward - s * 0.57 * side, dash) + 0.36 * hurt
        elbow = mix(elbow, -0.16, dash)
        spread += 0.24 * dash + 0.22 * Math.abs(side) * dash
        blade.armPose(b, k, shoulder - dead, elbow, spread, swing)
        if (!k)
          b[arm + 2].setYawPitchRoll(
            s * 0.12 * impact,
            push ? -0.94 * impact : -0.32 * impact,
            0.12 * s * windup,
          )
        const seal = 0.38 + energy * 1.28
        b[20 + k].setScale(ring.setAll(seal))
        const scarf = 15 + 2 * k
        const flutter = Math.sin(time * 5.6 + k * 2) + wave * 0.57
        const lift = 0.12 * drive + 0.18 * rush + 0.19 * dash + 0.37 * fall - 0.23 * rise - 0.25 * land
        b[scarf].setYawPitchRoll(
          0.14 * flutter - 0.08 + 0.4 * side - 0.3 * turn - 0.29 * twist,
          lift - 0.43 * lean + 0.07 * flutter - 0.56 * dead,
          -0.09 + 0.056 * breath,
        )
        b[scarf + 1].setYawPitchRoll(
          0.24 * Math.sin(time * 4.8 + k * 2) - 0.34 * turn,
          0.21 * Math.sin(time * 6 + k) + 0.15 * drive + 0.18 * dash + 0.39 * fall - 0.2 * rise,
          -0.31 * wave - 0.15 * side,
        )
      }
      blade.grip(b, gait, breath, dash, dead)
      if (scene.activeCamera) material.setVector3('eye', scene.activeCamera.globalPosition)
      material.setFloat('pulse', energy)
      material.setColor3('aura', charge[attack || action === 'cut' ? action : 'dash'])
    },
    dispose() {
      shadow.material?.dispose()
      root.dispose()
      skeleton.dispose()
      material.dispose()
    },
  }
}
