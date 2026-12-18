import { RageBoxing } from './rageBoxing'
import { RageEntry, rageAge, ignition } from './rageEntry'
import { rageAura } from './rageAura'
import { uniforms } from './team'
import { SLASHES, SPIN_TICKS } from '../shared/game'
import { HERO_SCALE } from '../shared/camera'
import { Bone } from '@babylonjs/core/Bones/bone'
import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import '@babylonjs/core/Shaders/ShadersInclude/bonesDeclaration'
import '@babylonjs/core/Shaders/ShadersInclude/bonesVertex'
import type { Scene } from '@babylonjs/core/scene'
import { guns, type Weapon, type Player, DASH_TICKS, HZ, POWERS, type Power } from '../shared/game'
import { rescue } from './cartoon'
import { Channel as C, mix } from './motionClips'
import { Gait, ease, type HeroMotion } from './heroMotion'
import { BladeAnimation, type Slash } from './heroBlade'
import { isViolet, lightReceivers } from './art'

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
// Vertex alpha selects cloth (1), inlay (2), skin (3) or hair (4).
function outfit(seat: number) {
  const partner = seat % 2 === 1
  const pos: number[] = [],
    indices: number[] = [],
    colors: number[] = []
  const bones: number[] = [],
    weights: number[] = []
  let layer = 0
  function vertex(j: Joint, dye: number, x: number, y: number, z: number) {
    pos.push(x, y, z)
    colors.push(
      ((dye >> 16) & 255) / 255,
      ((dye >> 8) & 255) / 255,
      (dye & 255) / 255,
      1 + (dye >>> 24) + layer * 16,
    )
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
  const ink = 0x15151c,
    navy = 0x2b2e38,
    slate = 0x484954,
    ocean = 0x647180
  const ivory = 0xe7d5b6,
    seam = pigment(rescue.shirt),
    sole = pigment(rescue.shoes)
  const { shell, fold, highlight, scarf } = uniforms[seat]
  const leather = 0x4c3733,
    hide = 0x695046,
    gold = 0xc39a62
  const inlay = 0x1a5bcbc,
    white = 0xe3e6e1
  const face = partner ? 0x2b17b62 : 0x2ebb599
  const contour = partner ? 0x2744b42 : 0x2af7060
  const hair = partner ? 0x3a69c91 : 0x31a1a23
  const lock = partner ? 0x3c7b9a2 : 0x32b2e3a
  const shine = partner ? 0x3e1d4bb : 0x34e5363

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
    leather,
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
    hide,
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
    leather,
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
    oval(0, gold, x, 0.927, -0.22, 0.023, 0.022, 0.005)
    oval(0, ink, x, 0.93, -0.225, 0.015, 0.013, 0.004)
  }
  path(0, leather, [
    [-0.154, 0.903, -0.184, 0.003],
    [-0.037, 0.886, -0.214, 0.006],
    [0.075, 0.903, -0.184, 0.003],
  ])
  for (let i = 0; i < 6; i++) {
    const x = i * 0.018 - 0.09
    path(
      0,
      seam,
      [
        [x, 0.905, -0.215, 0.0016],
        [x + 0.01, 0.905, -0.215, 0.0016],
      ],
      1,
      5,
    )
  }
  loft(
    1,
    fold,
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
    shell,
    [
      [1.078, 0.196, 0.156],
      [1.104, 0.212, 0.164, 0, 0.006],
      [1.122, 0.19, 0.153, 0.003, -0.006],
      [1.14, 0.196, 0.16, 0.002, -0.003],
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
    leather,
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
  path(1, hide, [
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
    fold,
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
    scarf,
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
    shell,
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

  // Overlapping wind collar, with the fabric bunched up on the left.
  path(
    1,
    fold,
    [
      [-0.19, 1.497, 0.02, 0.02],
      [-0.125, 1.458, 0.132, 0.041],
      [-0.041, 1.441, 0.179, 0.047],
      [0.096, 1.438, 0.15, 0.041],
      [0.208, 1.467, 0.026, 0.024],
    ],
    0.5,
  )
  path(1, shell, [
    [-0.13, 1.451, 0.15, 0.005],
    [-0.047, 1.448, 0.207, 0.009],
    [0.056, 1.453, 0.18, 0.005],
    [0.125, 1.477, 0.14, 0.001],
  ])
  path(1, fold, [
    [-0.201, 1.436, -0.165, 0.003],
    [-0.139, 1.422, -0.222, 0.013],
    [-0.043, 1.44, -0.249, 0.008],
    [0.052, 1.468, -0.243, 0.001],
  ])
  path(1, highlight, [
    [-0.081, 1.375, -0.231, 0.001],
    [0.029, 1.404, -0.242, 0.01],
    [0.13, 1.419, -0.221, 0.017],
    [0.186, 1.455, -0.186, 0.001],
  ])
  // Leather shoulder harness and the worn seams around the armholes.
  for (const s of [-1, 1]) {
    path(
      1,
      leather,
      [
        [s * 0.167, 1.394, -0.115, 0.027],
        [s * 0.154, 1.335, -0.124, 0.024],
        [s * 0.123, 1.233, -0.122, 0.021],
        [s * 0.106, 1.143, -0.143, 0.019],
        [s * 0.079, 1.046, -0.145, 0.018],
      ],
      0.42,
    )
    path(1, hide, [
      [s * 0.173, 1.38, -0.119, 0.002],
      [s * 0.13, 1.228, -0.127, 0.003],
      [s * 0.111, 1.143, -0.149, 0.002],
      [s * 0.085, 1.047, -0.151, 0.002],
    ])
    path(
      1,
      ink,
      [
        [s * 0.183, 1.43, 0.077, 0.027],
        [s * 0.146, 1.34, 0.132, 0.025],
        [s * 0.107, 1.245, 0.145, 0.023],
        [s * 0.102, 1.149, 0.138, 0.019],
        [s * 0.068, 1.049, 0.15, 0.018],
      ],
      0.5,
    )
    oval(1, gold, s * 0.126, 1.28, 0.155, 0.021, 0.016, 0.004)
    oval(1, leather, s * 0.126, 1.28, 0.159, 0.014, 0.009, 0.003)
    path(1, fold, [
      [s * 0.181, 1.122, -0.052, 0.001],
      [s * 0.142, 1.128, -0.114, 0.009],
      [s * 0.069, 1.098, -0.159, 0.003],
    ])
  }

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
  path(1, gold, [
    [-0.024, 1.215, -0.16, 0.007],
    [0, 1.19, -0.165, 0.008],
    [0.024, 1.215, -0.16, 0.007],
  ])

  // Head, cheek planes and a rounded jaw.
  loft(
    2,
    face,
    [
      [1.499, 0, 0, 0.096],
      [1.508, 0.032, 0.048, 0.092],
      [1.545, 0.081, 0.098, 0.051],
      [1.584, 0.113, 0.126, 0.028],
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
  path(2, face, [
    [0, 1.605, 0.154, 0.002],
    [0, 1.583, 0.157, 0.0055],
    [0, 1.578, 0.154, 0.003],
  ])
  path(2, contour, [
    [-0.005, 1.585, 0.158, 0.0005],
    [-0.001, 1.578, 0.161, 0.0018],
    [0.005, 1.579, 0.157, 0.0005],
  ])
  path(2, 0x602e31, [
    [-0.027, 1.546, 0.145, 0.0005],
    [-0.012, 1.549, 0.15, 0.0018],
    [0.002, 1.548, 0.152, 0.0023],
    [0.026, 1.546, 0.145, 0.0005],
  ])
  path(2, contour, [
    [-0.011, 1.541, 0.149, 0],
    [-0.003, 1.54, 0.15, 0.0016],
    [0.009, 1.54, 0.149, 0],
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
    const eye = s * 0.05
    oval(2, face, s * 0.127, 1.584, 0.005, 0.024, 0.038, 0.018)
    oval(2, gold, s * 0.14, 1.55, 0.027, 0.007, 0.01, 0.006)
    path(
      22,
      0xffefda,
      [
        [s * 0.016, 1.61, 0.154, 0.001],
        [s * 0.035, 1.611, 0.152, 0.012],
        [eye, 1.614, 0.148, 0.016],
        [s * 0.073, 1.617, 0.14, 0.014],
        [s * 0.093, 1.628, 0.129, 0.002],
      ],
      0.42,
      12,
    )
    oval(22, ink, eye, 1.614, 0.153, 0.014, 0.016, 0.005, 0, 16)
    oval(22, partner ? ocean : 0x9a6038, eye, 1.614, 0.156, 0.012, 0.014, 0.004)
    oval(22, ink, eye, 1.618, 0.159, 0.007, 0.011, 0.002)
    oval(22, partner ? seam : 0xe7a454, eye, 1.605, 0.16, 0.006, 0.0026, 0.001)
    oval(22, white, eye - 0.005, 1.62, 0.162, 0.0032, 0.0032, 0.002)
    path(23, ink, [
      [s * 0.016, 1.61, 0.155, 0.0006],
      [s * 0.036, 1.624, 0.157, 0.0033],
      [s * 0.062, 1.631, 0.154, 0.0048],
      [s * 0.087, 1.632, 0.14, 0.0056],
      [s * 0.106, 1.641, 0.121, 0.0003],
    ])
    path(22, 0x452a29, [
      [s * 0.052, 1.598, 0.151, 0],
      [s * 0.077, 1.605, 0.141, 0.0012],
      [s * 0.093, 1.625, 0.13, 0.0018],
    ])
    path(2, ink, [
      [s * 0.019, 1.637, 0.157, 0.0013],
      [s * 0.046, 1.648, 0.149, 0.0044],
      [s * 0.077, 1.66, 0.133, 0.0042],
      [s * 0.101, 1.656, 0.111, 0.0005],
    ])
  }
  path(2, contour, [
    [-0.067, 1.571, 0.131, 0.0003],
    [-0.082, 1.585, 0.119, 0.0019],
    [-0.097, 1.599, 0.106, 0.0003],
  ])
  // Windswept layers. The longer back locks split into tapered strands.
  for (let i = -7; i <= 7; i++) {
    const a = i * 0.275,
      s = Math.sin(a),
      c = Math.cos(a)
    const w = i % 2 === 0 ? 1 : 0.84
    const tip = 0.203 + 0.038 * Math.sin(i * 2.72)
    const depth: XYZ = [s, 0, -c]
    strand(
      19,
      i % 3 ? hair : lock,
      [
        [0.044 * s, 1.828, -0.044 * c, 0.042],
        [0.115 * s, 1.777, -0.115 * c - 0.016, 0.055],
        [0.143 * s, 1.698, -0.146 * c - 0.022, 0.049],
        [0.151 * s - 0.017, 1.623, -0.161 * c - 0.029, 0.045 * w],
        [0.166 * s - 0.061, 1.551 + 0.025 * Math.cos(i), -0.19 * c - 0.039, 0.027 * w],
        [tip * s - 0.103, 1.501 + 0.054 * Math.cos(i * 1.6), -0.203 * c - 0.091, 0.0004],
      ],
      depth,
    )
    // Thin painted highlight follows the lock's crest.
    if (i % 2 === 0) {
      path(
        19,
        shine,
        [
          [0.099 * s, 1.818, -0.099 * c - 0.016, 0.001],
          [0.142 * s, 1.787, -0.142 * c - 0.023, 0.011],
          [0.163 * s, 1.752, -0.166 * c - 0.021, 0],
        ],
        0.4,
        6,
        depth,
      )
      strand(
        19,
        i % 4 ? lock : hair,
        [
          [0.132 * s, 1.722, -0.16 * c - 0.027, 0.014],
          [0.164 * s - 0.033, 1.636, -0.18 * c - 0.034, 0.014],
          [0.173 * s - 0.073, 1.581 + 0.03 * Math.sin(i), -0.208 * c - 0.059, 0.009],
          [tip * s - 0.154, 1.529 + 0.064 * Math.cos(i), -0.225 * c - 0.098, 0.0003],
        ],
        depth,
      )
    }
  }
  for (let i = -3; i <= 3; i++) {
    const u = i / 3
    strand(2, i % 2 ? lock : hair, [
      [-0.061, 1.813, 0.044, 0.026],
      [u * 0.094 - 0.024, 1.768, 0.124 - 0.032 * u * u, 0.051],
      [u * 0.134 + 0.015, 1.713, 0.161 - 0.064 * u * u, 0.036],
      [u * 0.158 + 0.032, 1.676 - 0.07 * Math.pow(Math.abs(u), 3), 0.169 - 0.074 * u * u, 0.018],
      [
        u * 0.143 + 0.038,
        1.654 - 0.095 * Math.pow(Math.abs(u), 3) + 0.021 * Math.sin(i * 2),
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
      i ? hide : gold,
      [
        [0.117, 1.725 - i * 0.022, 0.144, 0.005],
        [0.157, 1.707 - i * 0.022, 0.117, 0.006],
        [0.182, 1.682 - i * 0.022, 0.074, 0.004],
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
      s < 0 ? fold : shell,
      [
        [1.048, 0, 0],
        [1.062, 0.081, 0.094],
        [1.132, 0.098, 0.106, -0.003, s * 0.004],
        [1.15, 0.089, 0.094, 0.003],
        [1.17, 0.098, 0.103, 0.002, s * 0.003],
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
      leather,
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
      s < 0 ? scarf : navy,
      [
        [1.217, 0.088, 0.094],
        [1.27, 0.094, 0.1],
      ],
      x,
    )
    loft(
      arm,
      s < 0 ? highlight : leather,
      [
        [1.271, 0.094, 0.102],
        [1.28, 0.095, 0.103],
      ],
      x,
    )
    loft(
      arm,
      s < 0 ? seam : hide,
      [
        [1.231, 0.092, 0.098],
        [1.244, 0.095, 0.101],
      ],
      x,
      0,
      20,
      s * 0.013,
    )
    path(arm, hide, [
      [x + s * 0.02, 1.422, -0.052, 0.002],
      [x + s * 0.047, 1.373, -0.087, 0.004],
      [x + s * 0.049, 1.317, -0.095, 0.004],
      [x + s * 0.041, 1.281, -0.089, 0.002],
    ])
    path(arm, fold, [
      [x - s * 0.053, 1.194, -0.067, 0.001],
      [x + s * 0.011, 1.178, -0.102, 0.006],
      [x + s * 0.082, 1.16, -0.058, 0.008],
    ])
    path(1, fold, [
      [s * 0.105, 1.083, 0.13, 0.01],
      [s * 0.143, 1.141, 0.102, 0.016],
      [s * 0.157, 1.181, 0.065, 0.01],
    ])
    // Jacket drawstrings.
    path(1, hide, [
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
      [0.863, 0.08, gold],
      [0.89, 0.079, ink],
      [0.911, 0.08, leather],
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
    oval(elbow, hide, x + s * 0.078, 0.887, 0, 0.009, 0.021, 0.022)
    oval(elbow, inlay, x + s * 0.085, 0.887, 0, 0.008, 0.015, 0.017)
    loft(
      s < 0 ? 20 : 21,
      inlay,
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
    oval(hand, shell, x + s * 0.039, 0.787, 0.001, 0.006, 0.029, 0.033)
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
    // The hem is split at the back and partly weighted to the thighs so
    // each panel follows its leg and the belt keeps its shape.
    const hip = s < 0 ? 9 : 12,
      knee = hip + 1,
      boot = hip + 2,
      tx = s * 0.099
    const tail = s < 0 ? 0.621 : 0.69
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const waist: Joint = [0, hip, t * 0.56]
      for (let h = 0; h < 12; h++) {
        // Reverse winding on the mirrored panel so both catch the same key.
        const a = (-s * h * TAU) / 12
        const w = Math.sin(a)
        const u = Math.cos(a)
        const dye = i === 7 ? leather : w > 0.8 ? fold : u < -0.85 ? ink : navy
        const edge = 0.112 * t * w + 0.013 * t * Math.sin(h * 4)
        vertex(
          waist,
          dye,
          s * (0.117 + t * 0.045 + w * (0.074 + t * 0.042)),
          mix(1.043, tail, t) + edge,
          -0.109 - 0.092 * t + 0.04 * w + u * 0.008 + t * 0.012 * Math.cos(4 * a),
        )
      }
      if (i) connect(12)
    }
    loft(
      hip,
      navy,
      [
        [0.466, 0, 0],
        [0.477, 0.051, 0.056, 0.014],
        [0.512, 0.062, 0.066, 0.014],
        [0.573, 0.078, 0.076, 0.01],
        [0.591, 0.069, 0.073, 0.01],
        [0.633, 0.081, 0.091, 0.004],
        [0.76, 0.09, 0.099],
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
      leather,
      [
        [0.247, 0.064, 0.073],
        [0.288, 0.067, 0.08, -0.01],
      ],
      tx,
    )
    loft(
      knee,
      hide,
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
      leather,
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
      hide,
      [
        [0.125, 0.071, 0.084, 0.006],
        [0.153, 0.076, 0.085, 0.006],
        [0.172, 0.07, 0.079, 0.005],
      ],
      tx,
    )
    oval(boot, ink, tx, 0.093, -0.073, 0.047, 0.039, 0.018)
    oval(boot, gold, tx, 0.105, -0.089, 0.021, 0.005, 0.003)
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
  layer = 1
  band(ink, -0.043, 0.026, 0.148)
  for (let i = 0; i < 6; i++) {
    const z = -0.173 + i * 0.022
    band(i % 2 ? navy : shell, z, 0.028, 0.008)
  }
  band(gold, -0.191, 0.031, 0.013)
  oval(8, inlay, gripX, gripY, -0.203, 0.021, 0.021, 0.009)
  band(gold, 0.071, 0.032, 0.019)
  band(ink, 0.104, 0.104, 0.015, 0.76)
  band(gold, 0.104, 0.113, 0.008, 0.78)
  band(inlay, 0.131, 0.055, 0.013, 0.73)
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
    oval(8, inlay, gripX, gripY + s * 0.095, 0.14, 0.017, 0.017, 0.017)
  }
  // Each section is a narrow asymmetric octagon with a luminous bevel.
  const facets = [
    [0, 1.05, navy],
    [-0.84, 0.85, ocean],
    [-1, 0.32, inlay],
    [-0.95, -0.16, 0x1d2dcd9],
    [0, -1, white],
    [0.95, -0.16, 0x1d2dcd9],
    [1, 0.32, inlay],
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

  // Grip-space props share the sleeve rig and its ink/metal shading.
  for (const gun of ['pistol', 'shotgun', 'rifle', 'mg'] as const) {
    const rifle = gun === 'rifle' || gun === 'mg'
    const long = gun !== 'pistol'
    layer = gun === 'mg' ? 8 : rifle ? 4 : long ? 3 : 2
    const tip = gun === 'mg' ? 0.96 : rifle ? 0.78 : long ? 0.68 : 0.31
    function rail(dye: number, y: number, start: number, end: number, r: number, flat = 1, x = 0) {
      const edge = Math.min(0.018, (end - start) * 0.25)
      path(
        8,
        dye,
        [
          [gripX + x, gripY + y, start, 0.001],
          [gripX + x, gripY + y, start + edge, r],
          [gripX + x, gripY + y, end - edge, r],
          [gripX + x, gripY + y, end, 0.001],
        ],
        flat,
        8,
        [1, 0, 0],
      )
    }
    path(
      8,
      leather,
      [
        [gripX, gripY - 0.11, -0.048, 0.001],
        [gripX, gripY - 0.103, -0.042, 0.05],
        [gripX, gripY + 0.085, 0.02, 0.046],
      ],
      0.73,
      8,
      [1, 0, 0],
    )
    rail(gold, -0.098, -0.095, 0.015, 0.017, 1.9)
    rail(navy, 0.074, -0.105, long ? 0.32 : 0.284, 0.069, 0.72)
    rail(long ? leather : slate, 0.113, -0.112, long ? 0.25 : 0.302, 0.052, 0.86)
    rail(gold, 0.122, -0.119, -0.087, 0.052, 0.92)
    rail(inlay, 0.158, -0.085, 0.105, 0.009)
    for (const s of [-1, 1]) {
      rail(gold, 0.091, -0.076, 0.224, 0.007, 1, s * 0.047)
      for (let j = 0; j < 5; j++)
        rail(ink, 0.117, j * 0.018 - 0.056, j * 0.018 - 0.044, 0.022, 0.28, s * 0.044)
    }
    if (rifle) {
      if (gun === 'mg') {
        rail(slate, 0.063, 0.33, 0.92, 0.089, 0.84)
        rail(gold, 0.063, 0.84, 0.895, 0.095, 0.85)
        rail(ink, -0.094, 0.006, 0.26, 0.159, 0.84)
        for (let i = 0; i < 6; i++) rail(gold, 0.017, 0.024 + i * 0.038, 0.047 + i * 0.038, 0.019, 1, 0.144)
      }
      // Blue enamel, ivory fins and a luminous stripe echo the hero's outfit.
      rail(navy, 0.061, -0.39, -0.045, 0.078, 0.58)
      rail(gold, 0.057, -0.398, -0.367, 0.088, 0.61)
      rail(ocean, 0.106, 0.14, 0.56, 0.069, 0.76)
      rail(ink, 0.181, -0.062, 0.128, 0.042, 0.83)
      rail(inlay, 0.181, -0.071, -0.053, 0.032)
      path(
        8,
        slate,
        [
          [gripX, gripY - 0.185, 0.2, 0.004],
          [gripX, gripY - 0.176, 0.196, 0.059],
          [gripX, gripY - 0.065, 0.15, 0.062],
          [gripX, gripY + 0.057, 0.14, 0.064],
        ],
        0.6,
        8,
        [1, 0, 0],
      )
      for (const s of [-1, 1]) {
        rail(inlay, 0.109, 0.21, 0.53, 0.009, 1, s * 0.052)
        for (let j = 0; j < 4; j++)
          rail(ivory, 0.135, 0.26 + j * 0.06, 0.287 + j * 0.06, 0.026, 0.26, s * 0.047)
      }
    } else if (long) {
      rail(hide, 0.035, -0.36, -0.036, 0.082, 0.55)
      rail(ink, 0.035, -0.383, -0.334, 0.089, 0.59)
      rail(ink, 0.052, 0.19, 0.592, 0.038)
      rail(shell, 0.049, 0.15, 0.41, 0.062, 0.87)
      for (let j = 0; j < 7; j++)
        rail(j === 0 ? gold : fold, 0.049, 0.18 + j * 0.03, 0.201 + j * 0.03, 0.066, 0.91)
    }
    rail(ocean, 0.123, long ? 0.205 : 0.26, tip, 0.042)
    rail(ink, 0.123, tip - 0.075, tip + 0.015, 0.049)
    rail(gold, 0.123, tip - 0.06, tip - 0.04, 0.052)
    rail(inlay, 0.171, tip - 0.066, tip - 0.032, 0.012)
    layer += 3
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7,
        dx = 0.13 * Math.sin(a),
        dy = 0.13 * Math.cos(a)
      path(
        8,
        i % 2 ? 0x2ffad37 : 0x2fff5c3,
        [
          [gripX, gripY + 0.123, tip, 0.027],
          [gripX + dx * 0.32, gripY + 0.123 + dy * 0.32, tip + 0.08, 0.047],
          [gripX + dx, gripY + 0.123 + dy, tip + (i % 2 ? 0.15 : 0.26), 0.001],
        ],
        0.86,
        5,
        [1, 0, 0],
      )
    }
  }
  layer = 0
  // Two articulated pennants flow from the left shoulder. The join is skinned
  // to both bones, so it remains closed when the pennant turns back on itself.
  for (let i = 0; i < 2; i++) {
    const j = 15 + i * 2
    const rgb = i ? shell : scarf
    const [, , y, z] = pivots[j + 1]
    const x = pivots[j + 1][1]
    const dx = i ? -0.069 : -0.219
    const dz = i ? -0.343 : -0.476
    const dy = i ? -0.196 : -0.345
    const widths = [0.039, 0.057, 0.062, 0.072, 0.068, 0.06, 0.059, 0.056, 0.052, 0.049, 0.034]
    for (let k = 0; k < widths.length; k++) {
      const u = (k - 4) / 6,
        r = widths[k]
      const px = u < 0 ? x + (x + 0.174) * u * 1.5 : x + dx * u
      const py = u < 0 ? y + (y - 1.44) * u * 1.5 : y + dy * u + 0.03 * Math.sin(6 * u)
      const pz = u < 0 ? z + (z + 0.088) * u * 1.5 : z + dz * u
      for (let h = 0; h < 8; h++) {
        const a = (h * TAU) / 8,
          w = Math.sin(a) * r,
          v = Math.cos(a) * 0.005
        const colour = h === 6 ? fold : h === 2 ? highlight : rgb
        const notch = k === widths.length - 1 ? Math.abs(Math.sin(a)) * (h < 4 ? 0.45 : 1) : 0
        vertex(
          [j, j + 1, Math.min(1, Math.max(0, 0.5 + u * 2.7))],
          colour,
          px - w,
          py + w * 0.41 - v - notch * 0.055,
          pz + v - w * 0.13 - notch * 0.056,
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
      uniform float equipped, flash, runed, boxing;
      varying float vGlove;
      varying vec3 vNormal, vPosition, vRest;
      varying vec4 vColor;
      #include<bonesDeclaration>
      void main() {
        mat4 finalWorld = world;
        #include<bonesVertex>
        vec3 local=position;
        vGlove=0.;
        #if NUM_BONE_INFLUENCERS > 0
          // Hand bones also carry weapon parts. Only the glove closes into a fist.
          if(boxing>.5 && color.a<16. && (matricesIndices.x==5. || matricesIndices.x==8.)){
            float side=matricesIndices.x==5.?-1.:1.;
            vec3 centre=vec3(side*.204,.781,0.);
            local=centre+(local-centre)*vec3(1.38,1.08,1.32);
            float curl=1.-smoothstep(.698,.757,position.y);
            local.y+=.039*curl;
            local.x-=side*.024*curl;
            vGlove=1.-smoothstep(.81,.856,position.y);
          }
        #endif
        vec4 p = finalWorld * vec4(local,1.);
        gl_Position = viewProjection * p;
        vPosition = p.xyz;
        vNormal = mat3(finalWorld) * normal;
        vRest = position;
        float part=floor(color.a/16.);
        vColor = vec4(color.rgb,mod(color.a,16.));
        if(runed>.5 && part==equipped && part>=2. && (part<5. || part==8.)){
          float inlay=step(.49,fract(position.z*12.+position.y*6.));
          vColor=vec4(mix(vec3(.11,.47,.68),vec3(.39,.98,1.),inlay),6.);
        }
        if(part>=5. && part!=8.) vColor.a=6.;
        if(part>0. && part!=equipped && !(flash>0. && part==equipped+3. && part>=5.)) gl_Position=vec4(2.,2.,2.,1.);
      }
    `,
      fragmentSource: `
      precision highp float;
      varying vec3 vNormal, vPosition, vRest;
      varying vec4 vColor;
      uniform vec3 eye, aura, impulseTint;
      uniform vec4 core0, core1, core2, core3, impulse;
      uniform float pulse, cameraFade,gaze,rage;
      varying float vGlove;
      const vec3 lamp = ${isViolet ? 'vec3(.92,.9,1.04)' : 'vec3(1.08,.94,.79)'};
      const vec3 sky = ${isViolet ? 'vec3(.68,.69,.87)' : 'vec3(.73,.73,.77)'};
      const vec3 bounce = ${isViolet ? 'vec3(.052,.049,.075)' : 'vec3(.055,.049,.05)'};
      // Share the dock's short-lived light pools. Only surfaces facing
      // the source catch the reflection, strongest at grazing angles.
      float reflected(vec4 light, float height, vec3 n, float edge) {
        if (light.w<=0. || light.z<=0.) return 0.;
        vec3 delta = vec3(light.x,height,light.y)-vPosition;
        float distance2 = max(.001,dot(delta,delta));
        float falloff = max(0.,1.-distance2/(light.z*light.z));
        float facing = max(0.,dot(n,delta)*inversesqrt(distance2));
        return facing*(.23+.62*edge)*falloff*falloff*light.w;
      }
      // The weave lives in the bind pose and follows the skinned garment.
      // Fade the finest threads as the player recedes to prevent shimmer.
      float cloth(vec3 p) {
        vec2 st = vec2(p.x+.62*p.z, p.y+.27*p.z);
        float stain = sin(57.*st.x+sin(28.*st.y))*cos(31.*st.y-18.*st.x);
        float grain = sin(401.*st.x+17.*st.y)*sin(337.*st.y);
        return .985+.039*stain+grain*.028*(1.-smoothstep(.002,.009,fwidth(st.y)));
      }
      void main() {
        // Near a wall or under the hero, fade geometry before it fills the view.
        float depth = 1. / gl_FragCoord.w;
        if (depth < 1.55 || cameraFade > 0.) {
          float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          if (min(1. - cameraFade, smoothstep(.72, 1.55, depth)) <= noise) discard;
        }
        vec3 n=normalize(vNormal), v=normalize(eye-vPosition);
        vec3 key=normalize(vec3(-.64,.72,-.3));
        float strength=dot(n,key);
        float edge=1.-abs(dot(n,v));
        float lit=smoothstep(-.09,.025,strength);
        vec3 dye=vColor.rgb;
        vec3 light=mix(sky,lamp,lit);
        light += smoothstep(.55,.65,strength)*lamp*.12;
        float up = max(n.y,0.);
        vec3 tint=dye*light + bounce*(.12+.55*up);
        float weave=cloth(vRest);
        if (vColor.a>3.5) {
          float band=smoothstep(.21,.32,n.y)*(1.-smoothstep(.43,.58,n.y));
          tint+=mix(sky,lamp,lit)*band*(.042+.067*lit);
        } else if (vColor.a>2.5) {
          // Soft fill through the shadows cast by the fringe.
          float fringe=smoothstep(1.608,1.68,vRest.y);
          tint=dye*mix(light,vec3(.99,.92,.9),.43)*(1.-.14*fringe);
        } else if (vColor.a>1.5) {
          tint=mix(dye*mix(light,vec3(1.),.3),.25+.68*aura,pulse);
        } else {
          tint*=weave;
          tint+=lamp*.038*smoothstep(.53,.84,edge)*lit;
        }
        float pool=reflected(core0,1.7,n,edge)+reflected(core1,1.7,n,edge)+reflected(core2,1.7,n,edge)+reflected(core3,1.7,n,edge);
        tint+=vec3(.075,.24,.31)*min(pool,1.55);
        tint+=impulseTint*reflected(impulse,1.1,n,edge)*.48+.034*aura*pulse;
        tint*=1.-.46*smoothstep(.83,.97,edge);
        vec3 eyeDelta=vec3(abs(vRest.x)-.052,vRest.y-1.62,vRest.z-.162);
        tint+=vec3(2.8,.03,.87)*gaze*exp(-length(eyeDelta*vec3(20.,63.,19.)));
        tint+=rage*(vec3(.052,.13,.32)+vec3(.35,.8,1.)*smoothstep(.35,.94,edge));
        tint+=vGlove*(vec3(1.4,.28,.015)+vec3(.8,.52,.09)*edge);
        gl_FragColor=vec4(vColor.a>5.5?dye*1.6:tint,1.);
      }
    `,
    },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: [
        'equipped',
        'runed',
        'flash',
        'viewProjection',
        'world',
        'eye',
        'gaze',
        'rage',
        'boxing',
        'pulse',
        'cameraFade',
        'aura',
        'core0',
        'core1',
        'core2',
        'core3',
        'impulse',
        'impulseTint',
      ],
    },
  )
  material.backFaceCulling = false
  lightReceivers.add(material)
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
  black: new Color3(0.7, 0.12, 0.02),
  fire: new Color3(1, 0.21, 0.03),
  blood: new Color3(1, 0.01, 0.025),
  lightning: new Color3(0.23, 0.44, 1),
  push: new Color3(1, 0.4, 0.06),
  pull: new Color3(0.01, 1, 0.8),
  core: new Color3(0.04, 0.44, 1),
  cut: new Color3(0.52, 0.63, 0.95),
  dash: new Color3(0.1, 0.78, 1),
}
export function createHero(scene: Scene, slot: boolean | number) {
  const seat = Number(slot)
  const root = new TransformNode('Hafenwacht', scene)
  const model = new Mesh('Flutläuferin', scene)
  // The visual rig turns about the hips. Camera, collider and shadow stay upright.
  const somersault = new TransformNode('Rückwärtssalto', scene)
  somersault.parent = root
  somersault.position.y = 0.9
  model.parent = somersault
  model.position.y = -0.9
  root.scaling.setAll(HERO_SCALE)
  outfit(seat).applyToMesh(model)
  model.isPickable = false
  const material = cel(scene)
  model.material = material
  const skeleton = rig(scene)
  model.skeleton = skeleton
  const shadow = footprint(scene, root)
  const flare = rageAura(root)
  const transformation = new RageEntry()
  const fists = new RageBoxing()
  let auraTime = 0
  const b = skeleton.bones
  let gait = new Gait(),
    blade = new BladeAnimation()
  let crawl = 0
  let fired = 10
  let lastGun: Weapon = 'pistol'
  const wrist = new Quaternion()
  const ring = new Vector3()
  const lid = new Vector3()

  return {
    root,
    cameraDistance(horizontal: number) {
      // A low camera can look straight through the avatar toward the sky.
      // Fade the entire silhouette together, including the scarf and weapon.
      material.setFloat('cameraFade', 1 - ease((horizontal - 1.45) / 0.85))
    },
    fire(gun: Weapon) {
      lastGun = gun
      fired = 0
    },
    punch(step: number, contact: boolean) {
      fists.punch(step, contact)
    },
    knuckle() {
      if (!fists.trailing) return
      somersault.computeWorldMatrix(true)
      model.computeWorldMatrix(true)
      skeleton.computeAbsoluteMatrices(true)
      return b[fists.side < 0 ? 5 : 8].getAbsolutePositionFromLocal(ring.set(0, -.085, 0), model)
    },
    arm(p: Player, pitch: number, dt: number, action: Action) {
      const remaining = p.hp && !p.downed ? (p.rageTicks ?? 0) : 0
      auraTime += dt
      flare(remaining, auraTime, p.grounded)
      const entry = rageAge(remaining)
      const flash = ease((entry - ignition + .04) / .09) * (1 - ease((entry - ignition - .05) / .2))
      material.setFloat('rage', Math.min(1, remaining / 10) * (.28 + .72 * ease(entry / ignition) + 1.7 * flash))
      const boxing = remaining > 0 && p.weapon === 'katana'
      material.setFloat('boxing', boxing ? 1 : 0)
      if (!boxing || (action && !action.startsWith('slash') && action !== 'hurt')) fists.reset()
      if (p.downed) {
        material.setFloat('equipped', 0)
        material.setFloat('flash', 0)
        material.setFloat('pulse', 0)
        crawl += Math.hypot(p.vx, p.vz) * dt * 5.2
        const step = Math.sin(crawl),
          drive = Math.min(1, Math.hypot(p.vx, p.vz))
        b[0].setPosition(lid.set(0, 0.27 + 0.018 * Math.cos(2 * crawl), 0))
        b[0].setYawPitchRoll(0.09 * step, 1.43, 0.04 * step)
        b[1].setYawPitchRoll(-0.17 * step, -0.18, 0.08 * step)
        b[2].setYawPitchRoll(0.08 * step, -0.94, 0)
        for (let k = 0; k < 2; k++) {
          const side = k ? 1 : -1,
            reach = side * step,
            arm = 3 + 3 * k,
            leg = 9 + 3 * k
          b[arm].setYawPitchRoll(0.21 * side, -1.74 - 0.35 * reach, 0.39 * side)
          b[arm + 1].setYawPitchRoll(0, -0.98 + 0.26 * reach, 0)
          b[arm + 2].setYawPitchRoll(0, -0.23, 0)
          b[leg].setYawPitchRoll(-0.13 * side, -0.3 - 0.18 * reach, 0.24 * side)
          b[leg + 1].setYawPitchRoll(0, 0.42 + 0.3 * reach + 0.12 * drive, 0)
          b[leg + 2].setYawPitchRoll(0, 0.55, 0)
        }
        return
      }
      if (boxing && (!action || action.startsWith('slash') || action === 'hurt')) {
        material.setFloat('equipped', 0)
        material.setFloat('flash', 0)
        fists.pose(b, pitch, dt, auraTime, gait)
        if (!fists.interruptedEntry) transformation.pose(b, entry)
        return
      }
      const weapon: Weapon =
        action === 'cut' || action === 'fire' || action === 'lightning' || action?.startsWith('slash')
          ? 'katana'
          : fired < 0.067
            ? lastGun
            : p.weapon
      material.setFloat(
        'equipped',
        weapon === 'katana' ? 1 : weapon === 'pistol' ? 2 : weapon === 'mg' ? 8 : weapon === 'rifle' ? 4 : 3,
      )
      material.setFloat('runed', weapon !== 'katana' && p.wallet?.runes?.[weapon] ? 1 : 0)
      material.setFloat('flash', fired < 0.067 ? 1 : 0)
      const t = fired
      fired += dt
      if (
        weapon === 'katana' ||
        action === 'dead' ||
        action === 'blood' ||
        action === 'black' ||
        action === 'fire' ||
        action === 'lightning' ||
        action === 'push' ||
        action === 'pull' ||
        action === 'core'
      )
        return
      const long = weapon !== 'pistol'
      const recoil =
        weapon === 'mg' || weapon === 'rifle'
          ? 0.113 * Math.exp(-21 * t)
          : Math.exp(-t * (long ? 8 : 15)) * (long ? 0.39 : 0.24)
      const cycle = p.reload ? 1 - p.reload / guns[weapon].reload : 0
      const load = Math.sin(Math.PI * cycle)
      const aim =
        pitch - recoil + (weapon === 'mg' || weapon === 'rifle' ? -0.36 : long ? 0.33 : -0.72) * load
      b[1].setYawPitchRoll(0, 0.045 - recoil * 0.22, 0)
      b[2].setYawPitchRoll(0, pitch * 0.45 + load * 0.34, 0)
      b[6].setYawPitchRoll(
        -0.09 + load * 0.52,
        (long ? -0.85 : -1.36) + pitch * 0.76 + load * 0.39 + recoil * 0.35,
        0,
      )
      b[7].setYawPitchRoll(0, (long ? -1.65 : -0.68) - load * 0.79, 0)
      // Counter-rotate the animated parents so the prop tracks the reticle.
      const chain = b[0].rotationQuaternion
        .multiply(b[1].rotationQuaternion)
        .multiply(b[6].rotationQuaternion)
        .multiply(b[7].rotationQuaternion)
      Quaternion.RotationYawPitchRollToRef(0, aim, -load * 0.82, wrist)
      b[8].setRotationQuaternion(chain.conjugateInPlace().multiply(wrist))
      b[3].setYawPitchRoll(
        0.57 + load * 0.26,
        -1.31 + pitch * 0.64 + load * (long ? 0.67 : 1.17) + recoil * 0.37,
        0,
      )
      b[4].setYawPitchRoll(0.27, -0.62 - load * 0.8, 0)
      b[5].setYawPitchRoll(0, 0.21, 0)
      if (t > entry && !p.reload && !action) transformation.pose(b, entry)
    },
    bladeTip(grip = false) {
      somersault.computeWorldMatrix(true)
      model.computeWorldMatrix(true)
      skeleton.computeAbsoluteMatrices(true)
      // Last bevel vertex relative to the right wrist's bind pivot.
      return b[8].getAbsolutePositionFromLocal(new Vector3(-0.026, 0, grip ? 0.13 : 1.299), model)
    },
    palm() {
      somersault.computeWorldMatrix(true)
      model.computeWorldMatrix(true)
      skeleton.computeAbsoluteMatrices(true)
      const point = b[5].getAbsolutePosition(model)
      point.y += 0.23
      return point
    },
    get ninja() {
      return gait.ninja
    },
    get step() {
      return gait.step
    },
    reset() {
      flare(0, 0, false)
      fists.reset()
      fired = 10
      gait = new Gait()
      blade = new BladeAnimation()
    },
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
      const attack =
        push ||
        pull ||
        core ||
        action === 'blood' ||
        action === 'black' ||
        action === 'fire' ||
        action === 'lightning'
      const technique = action === 'cut' || action?.startsWith('slash')
      const flip = motion?.boostTicks && !motion.grounded ? (motion.boostTicks - 1) / HZ : 0
      somersault.rotation.x = flip > 0 && flip < 0.55 ? -Math.PI * 2 * ease(flip / 0.55) : 0
      const spin =
        action === 'slash4' ? Math.min(1, Math.max(0, (age * HZ - SLASHES[4].windup) / SPIN_TICKS)) : 0
      if (action === 'slash4') model.rotation.y = spin === 1 ? 0 : spin * Math.PI * 2
      else
        model.rotation.y =
          Math.atan2(Math.sin(model.rotation.y), Math.cos(model.rotation.y)) * Math.max(0, 1 - dt * 28)
      const elemental = action === 'fire' || action === 'lightning'
      const timing = elemental ? POWERS[action].windup / HZ : 0
      const release = POWERS.cut.windup / HZ
      blade.sample(
        elemental ? 'cut' : technique ? (action as Slash | 'cut') : null,
        elemental ? Math.min(age / timing, 1) * release + Math.max(0, age - timing) : age,
        dt,
      )
      // Centre the fastest part of the gesture on the server's impact tick.
      const delay = attack ? POWERS[action].windup / HZ : 0
      const wind = attack ? ease(age / (delay * 0.7)) : 0
      const strike = attack ? ease((age - delay * 0.68) / (0.64 * delay)) : 0
      const hold = attack ? 1 - ease((age - delay - 0.11) / 0.24) : 0
      const windup = wind * (1 - strike) * hold + blade.anticipation,
        impact = strike * hold + blade.impact
      const energy =
        (windup * 0.36 + impact * 0.77) * (technique && action !== 'cut' ? 0.54 : 1) + dash * 0.42
      const breath = Math.sin(time * 2.7 + seat * 1.2)
      const altitude = motion?.height ?? 0
      shadow.position.y = -altitude / HERO_SCALE
      shadow.visibility = 1 / (1 + altitude * 0.95)
      shadow.scaling.setAll(1 + 0.15 * altitude)
      if (motion && technique && action) motion = { ...motion, stroke: action, spin }
      fists.sample()
      if (motion?.boxing && fists.striking) motion.fist = fists
      gait.pose(b, root, dt, speed, motion, dash, dead, windup, impact, action === 'hurt' ? age : -1)
      const frame = gait.tracks.values
      shadow.rotation.set(-gait.slope * Math.sin(root.rotation.y), 0, gait.slope * Math.cos(root.rotation.y))
      const { wave, drive, sprint, fall, rise, land, turn, side } = gait
      const rush = sprint * drive
      const gesture = windup + impact
      const twist = blade.twist + (core ? 0.52 * windup - 0.21 * impact : 0)
      const lean =
        blade.lean +
        gait.lean * (1 - 0.88 * gesture) +
        0.06 * impact -
        0.05 * hurt +
        0.83 * dead +
        (push ? -0.185 * windup + 0.24 * impact : pull ? 0.2 * windup - 0.26 * impact : 0)
      const roll = gait.roll * (1 - blade.weight) - 0.15 * hurt + blade.roll
      b[1].setYawPitchRoll(twist + gait.twist * (1 - blade.weight), lean, roll)
      b[2].setYawPitchRoll(
        -0.56 * twist + 0.61 * frame[C.HeadYaw] * (1 - blade.weight) + 0.27 * turn,
        -0.64 * lean + 0.46 * frame[C.HeadPitch] + 0.32 * dead - 0.12 * rise + 0.16 * fall,
        0.09 * windup - 0.4 * roll + 0.41 * frame[C.HeadRoll],
      )
      b[19].setYawPitchRoll(
        0.049 * Math.sin(time * 4) + 0.04 * wave - 0.22 * turn,
        0.12 * drive + 0.12 * rush + 0.23 * fall - 0.11 * land,
        0.05 * Math.cos(time * 3.5) - 0.12 * side,
      )
      const blink = Math.max(dead, hurt, ease(1 - Math.abs(((time + seat) % 3.8) - 3.6) * 11) * (1 - impact))
      b[22].setScale(lid.set(1, 1 - 0.997 * blink, 1))
      b[23].setPosition(lid.set(0, 0.145 - 0.021 * blink, 0.129 + 0.006 * blink))
      b[23].setScale(lid.set(1, 1 - 0.59 * blink, 1))
      for (let k = 0; k < 2; k++) {
        const s = k ? 1 : -1
        const arm = 3 + 3 * k
        const tracks = gait.tracks
        if (k && attack) {
          tracks.arm(k, 0, 0.81, 0.56, -0.49, gesture)
        } else if (action === 'blood' || action === 'black') {
          tracks.arm(k, -0.28, -1.23, -0.33, -2.16, windup)
          tracks.arm(k, 0.11, -1.51, -0.26, -0.21, impact)
        } else if (action === 'fire' || action === 'lightning') {
          tracks.arm(k, -0.22, -2.62, -0.51, -0.85, windup)
          tracks.arm(k, 0.12, -1.69, -0.18, -0.12, impact)
        } else if (push || pull) {
          const forward = push ? impact : windup
          const drawn = push ? windup : impact
          tracks.arm(k, 0, 0.44, s * 0.55, -1.75, drawn)
          tracks.arm(k, s * 0.18, -1.68, s * 0.26, -0.08, forward)
        } else if (core && !k) {
          tracks.arm(k, 0, -2.67, -0.88, -0.37, windup)
          tracks.arm(k, 0, -2.86, -0.64, -0.16, impact)
        }
        const elbow = frame[k ? C.RightElbow : C.LeftElbow]
        blade.armPose(b, k, 0, elbow, 0, 0, tracks.arms[k])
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
      material.setFloat('gaze', action === 'black' ? windup + impact : 0)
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
