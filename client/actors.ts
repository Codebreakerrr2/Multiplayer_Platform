import { Bone } from '@babylonjs/core/Bones/bone'
import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import '@babylonjs/core/Shaders/ShadersInclude/bonesDeclaration'
import '@babylonjs/core/Shaders/ShadersInclude/bonesVertex'
import { isViolet, lightReceivers } from './art'
import { Matrix } from '@babylonjs/core/Maths/math.vector'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import { CrewMotion, fallTime, type CrewHit } from './crewMotion'
import { fallingPiece, type Landing } from './katanaFall'
import type { Enemy } from '../shared/game'

import { builds, type CrewRole as Role } from '../shared/crew'
type Section = [height: number, width: number, depth: number, offsetZ?: number, offsetX?: number]

// Absolute pivot coordinates in the neutral pose. Section centres use the same
// frame, so all of the coat, boots and facial features fit in one skinned mesh.
const joints: [name: string, parent: number, x: number, y: number][] = [
  ['spine', -1, 0, 0.86],
  ['head', 0, 0, 1.47],
  ['armL', 0, -0.301, 1.33],
  ['elbowL', 2, -0.301, 1.02],
  ['armR', 0, 0.301, 1.33],
  ['elbowR', 4, 0.301, 1.02],
  ['hipL', -1, -0.135, 0.84],
  ['kneeL', 6, -0.135, 0.46],
  ['hipR', -1, 0.135, 0.84],
  ['kneeR', 8, 0.135, 0.46],
  ['ankleL', 7, -0.135, 0.1],
  ['ankleR', 9, 0.135, 0.1],
]

function rig(scene: Scene, judge = false) {
  const skeleton = new Skeleton('crew', 'crew', scene)
  for (const [name, parent, x, y] of joints) {
    const [, , px, py] = joints[parent] ?? ['', -1, 0, 0]
    new Bone(name, skeleton, skeleton.bones[parent] ?? null, Matrix.Translation(x - px, y - py, 0))
  }
  if (judge) new Bone('maul', skeleton, skeleton.bones[5], Matrix.Translation(0.13, -0.39, 0.015))
  return skeleton
}

// Fixed per enemy id. Amber eyes tie the crew together. Red eyes and
// swept-back coral fins distinguish both kinds of fast attackers.
const dock = [
  { job: 'fisher', coat: 0x9b713b, trim: 0xd9b57a, lining: 0x443336, skin: 0xa2987c },
  { job: 'stevedore', coat: 0x4c584a, trim: 0x98896e, lining: 0x302a2b, skin: 0x9e9989 },
  { job: 'captain', coat: 0x4b434f, trim: 0xc39c61, lining: 0x682f2e, skin: 0xa79e94 },
  { job: 'diver', coat: 0x704638, trim: 0xaf855e, lining: 0x343233, skin: 0x857867 },
] as const
const shoal = [
  { job: 'coral', coat: 0x702d32, trim: 0xc1664f, lining: 0x392937, skin: 0x9a857c },
  { job: 'reef', coat: 0x463745, trim: 0xb74a36, lining: 0x622932, skin: 0xa49a89 },
] as const
const judges = [{ job: 'judge', coat: 0x68252b, trim: 0xbc8847, lining: 0x312534, skin: 0x887477 }] as const
const plague = [{ job: 'plague', coat: 0x413047, trim: 0xc2a468, lining: 0x241d35, skin: 0x857894 }] as const
type Outfit =
  | (typeof judges)[number]
  | (typeof plague)[number]
  | (typeof dock)[number]
  | (typeof shoal)[number]

// Vertex alpha stores a material id. This keeps cloth, skin, iron and the
// unlit eyes in one skinned draw. Transparency is a separate uniform.
const iron = 0x1000000,
  flesh = 0x2000000,
  ember = 0x3000000
const ink = 0x141219,
  leather = 0x34282a,
  charcoal = 0x28262c,
  salt = 0xbfb099

function tailor({ job, coat, trim, lining, skin }: Outfit, part: -1 | 0 | 1 | 'head' | 'body' = 0) {
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = []
  const weights: number[] = [],
    bones: number[] = []
  const captain = job === 'captain',
    docker = job === 'stevedore',
    diver = job === 'diver'
  const fast = job === 'coral' || job === 'reef'
  const face = flesh + skin,
    iris = ember + (fast ? 0xff5322 : 0xffd57a)

  // Offset individual rings for folds and pointed creases. A frayed bottom
  // row cuts deep, uneven tears into the actual outline of a cuff or hem.
  function loft(
    joint: number,
    dye: number,
    sections: Section[],
    x = 0,
    z = 0,
    sides = 12,
    tilt = 0,
    fray = 0,
  ) {
    // Two reusable patterns, built once per outfit. Arms stay attached to
    // the shoulders. The coat, straps and packs share one sloping seam.
    if (part === 'head' || part === 'body') {
      if ((joint === 1) !== (part === 'head')) return
    } else if (part && joint && (joint < 6 ? 1 : -1) !== part) return
    const base = positions.length / 3
    const firstIndex = indices.length
    for (let row = 0; row < sections.length; row++) {
      const [y, rx, rz, dz = 0, side = 0] = sections[row]
      const start = positions.length / 3
      for (let j = 0; j < sides; j++) {
        const a = (j * Math.PI * 2) / sides
        const dx = rx * Math.sin(a)
        const tear = row === 0 && j % 2 === 1 ? fray * (0.6 + 0.4 * Math.sin(j * 2.7)) : 0
        positions.push(x + side + dx, y + tilt * dx - tear, z + dz + rz * Math.cos(a))
        const fade = fray && !row ? 0.63 : 1
        colors.push(
          (((dye >> 16) & 255) * fade) / 255,
          (((dye >> 8) & 255) * fade) / 255,
          ((dye & 255) * fade) / 255,
          1 + (dye >>> 24),
        )
        bones.push(joint, 0, 0, 0)
        weights.push(1, 0, 0, 0)
        if (!row) continue
        const i = start + j,
          next = start + ((j + 1) % sides)
        if (rx) indices.push(i - sides, i, next)
        if (sections[row - 1][1]) indices.push(i - sides, next, next - sides)
      }
    }
    if (!part || joint || typeof part === 'string') return
    const end = positions.length / 3
    const height = (i: number) => positions[3 * i + 1] - 1.14 + 0.39 * positions[3 * i]
    // Small fittings that don't span the seam belong to one panel.
    let crossed = true,
      centre = 0
    for (let i = base; i < end; i++) {
      centre += height(i)
      if (i < base + sides && (height(i) > 0 || height(i + end - base - sides) < 0)) crossed = false
    }
    if (!crossed) {
      if (centre * part < 0) {
        positions.length = base * 3
        colors.length = bones.length = weights.length = base * 4
        indices.length = firstIndex
      }
      return
    }
    // Interpolate each column on the fixed seam. Duplicate its rim for
    // a hard normal and a dark lining with a narrow russet border.
    const rim: number[][] = []
    const middle = [0, 0, 0]
    for (let j = 0; j < sides; j++) {
      let high = base + j + sides
      while (high < end - sides && height(high) < 0) high += sides
      const low = high - sides
      const t = -height(low) / (height(high) - height(low))
      const q = [0, 1, 2].map((k) => positions[3 * low + k] * (1 - t) + positions[3 * high + k] * t)
      rim.push(q)
      for (let k = 0; k < 3; k++) middle[k] += q[k] / sides
      for (let i = base + j; i < end; i += sides) {
        if (height(i) * part >= 0) continue
        for (let k = 0; k < 3; k++) positions[3 * i + k] = q[k]
      }
    }
    for (const scale of [1, 0.87, 0]) {
      const row = positions.length / 3
      for (let j = 0; j < sides; j++) {
        const i = row + j,
          next = row + ((j + 1) % sides)
        for (let k = 0; k < 3; k++) positions.push(middle[k] + (rim[j][k] - middle[k]) * scale)
        colors.push(...(scale === 1 ? [0.83, 0.31, 0.16, 1] : [0.24, 0.068, 0.081, 1]))
        bones.push(0, 0, 0, 0)
        weights.push(1, 0, 0, 0)
        if (scale === 1) continue
        const face = [i - sides, i, next - sides]
        if (scale) face.push(i, next, next - sides)
        indices.push(...(part === 1 ? face.reverse() : face))
      }
    }
  }

  function oval(
    joint: number,
    dye: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    tilt = 0,
    sides = 8,
  ) {
    loft(
      joint,
      dye,
      [
        [y - ry, 0, 0],
        [y - 0.64 * ry, rx * 0.74, rz * 0.74],
        [y, rx, rz],
        [y + 0.64 * ry, rx * 0.74, rz * 0.74],
        [y + ry, 0, 0],
      ],
      x,
      z,
      sides,
      tilt,
    )
  }

  if (job === 'judge') {
    // Blackened plate over a torn crimson tabard. The open sternum holds a furnace lens.
    const plate = iron + 0x353541,
      brass = iron + trim,
      hot = ember + 0xff6327
    loft(
      0,
      coat,
      [
        [0.38, 0.29, 0.21, -0.06],
        [0.77, 0.31, 0.23],
        [1, 0.25, 0.19],
        [1.28, 0.47, 0.29],
        [1.48, 0.3, 0.22],
        [1.51, 0, 0],
      ],
      0,
      0,
      16,
      0.09,
      0.13,
    )
    loft(
      0,
      plate,
      [
        [0.83, 0.24, 0.21],
        [1.06, 0.32, 0.239],
        [1.32, 0.48, 0.317],
        [1.46, 0.414, 0.26],
        [1.53, 0.174, 0.159],
      ],
      0,
      0,
      16,
    )
    for (let i = 0; i < 3; i++) {
      const y = 0.82 + i * 0.094,
        r = 0.29 + i * 0.034
      loft(
        0,
        i === 0 ? brass : iron + 0x535360,
        [
          [y, r, 0.245],
          [y + 0.062, r - 0.012, 0.231],
        ],
        0,
        0,
        14,
      )
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const y = 1.09 + j * 0.106
        oval(0, iron + 0x626273, s * (0.205 + j * 0.032), y, 0.205, 0.157, 0.058, 0.068, s * 0.35)
        oval(0, brass, s * (0.248 + j * 0.032), y + 0.025, 0.272, 0.024, 0.024, 0.02)
      }
      loft(
        0,
        brass,
        [
          [0.44, 0.021, 0.014, 0.15, s * 0.17],
          [0.8, 0.026, 0.018, 0.202, s * 0.16],
          [0.9, 0.026, 0.018, 0.205, s * 0.15],
        ],
        0,
        0,
        6,
      )
      // Swept broken horns rise from the cheek guards.
      loft(
        1,
        brass,
        [
          [1.58, 0.075, 0.08, 0.04, s * 0.17],
          [1.72, 0.071, 0.074, 0.025, s * 0.216],
          [1.82, 0.043, 0.047, -0.021, s * 0.293],
          [s > 0 ? 2.036 : 1.923, 0.012, 0.014, -0.098, s * 0.306],
        ],
        0,
        0,
        9,
      )
      oval(1, face, s * 0.132, 1.55, 0.103, 0.071, 0.136, 0.092)
    }
    for (const [z, r, dye] of [
      [0.285, 0.167, brass],
      [0.31, 0.14, ink],
      [0.326, 0.105, hot],
      [0.35, 0.055, ember + 0xffd69a],
    ])
      oval(0, dye, 0, 1.196, z, r, r, 0.045, 0, 12)
    loft(
      1,
      plate,
      [
        [1.409, 0.135, 0.145, 0.09],
        [1.6, 0.184, 0.174, 0.058],
        [1.76, 0.204, 0.188, 0.021],
        [1.867, 0.121, 0.148],
        [1.93, 0, 0],
      ],
      0,
      0,
      12,
    )
    for (const s of [-1, 1]) {
      oval(1, hot, 0.084 * s, 1.672, 0.213, 0.082, 0.022, 0.021, s * 0.29)
      oval(1, brass, 0.092 * s, 1.737, 0.186, 0.118, 0.043, 0.047, s * 0.23)
    }
    for (let i = -2; i <= 2; i++)
      loft(
        1,
        i === 0 ? brass : iron + 0x73676a,
        [
          [1.426 + 0.016 * Math.abs(i), 0.019, 0.014],
          [1.617, 0.019, 0.022],
        ],
        i * 0.048,
        0.242 - 0.006 * Math.abs(i),
        6,
      )
    // The wrist joint carries the shaft, grip, collars, riveted cheeks and twin striking faces.
    const grip = 0.431
    loft(
      12,
      leather,
      [
        [0.32, 0.045, 0.045],
        [1.79, 0.047, 0.047],
      ],
      grip,
      0.015,
      10,
    )
    for (let j = 0; j < 11; j++) {
      const y = 0.34 + 0.111 * j
      loft(
        12,
        j % 3 ? plate : brass,
        [
          [y, 0.058, 0.058],
          [y + 0.034, 0.058, 0.058],
        ],
        grip,
        0.015,
        10,
      )
    }
    oval(12, brass, grip, 0.315, 0.015, 0.083, 0.086, 0.083)
    loft(
      12,
      plate,
      [
        [1.37, 0, 0],
        [1.41, 0.335, 0.16],
        [1.47, 0.412, 0.202],
        [1.74, 0.412, 0.202],
        [1.807, 0.335, 0.16],
        [1.82, 0, 0],
      ],
      grip,
      0.015,
      8,
    )
    for (const s of [-1, 1]) {
      const x = grip + s * 0.35
      loft(
        12,
        iron + 0x595665,
        [
          [1.367, 0, 0],
          [1.39, 0.13, 0.225],
          [1.45, 0.16, 0.265],
          [1.76, 0.16, 0.265],
          [1.82, 0.13, 0.225],
          [1.84, 0, 0],
        ],
        x,
        0.015,
        8,
      )
      for (const y of [1.451, 1.733])
        loft(
          12,
          brass,
          [
            [y, 0.165, 0.271],
            [y + 0.033, 0.165, 0.271],
          ],
          x,
          0.015,
          8,
        )
      for (const z of [-0.19, 0.222]) {
        oval(12, brass, grip, 1.598, z, 0.156, 0.162, 0.042, 0, 8)
        oval(12, ink, grip, 1.598, z * 1.14, 0.122, 0.125, 0.032)
        oval(12, hot, grip, 1.598, z * 1.24, 0.058, 0.083, 0.021)
      }
    }
  } else if (job === 'plague') {
    // A pear-shaped mantle with exposed paired bladders, ribbed dorsal hump and hanging jaw.
    const bile = ember + 0xc9ff56,
      vein = 0x456340
    loft(
      0,
      coat,
      [
        [0.58, 0.346, 0.21],
        [0.84, 0.31, 0.23],
        [1, 0.22, 0.21],
        [1.23, 0.38, 0.32, -0.06],
        [1.41, 0.4, 0.32, -0.11],
        [1.53, 0.22, 0.2, -0.09],
        [1.54, 0, 0],
      ],
      0,
      0,
      16,
      0.12,
      0.16,
    )
    oval(0, leather, 0, 1.42, -0.31, 0.45, 0.5, 0.38, 0.26, 16)
    oval(0, 0x829940, -0.12, 1.5, -0.34, 0.4, 0.43, 0.36, 0.19, 16)
    for (const s of [-1, 1]) {
      const x = s * 0.357,
        y = s < 0 ? 1.39 : 1.26
      oval(0, vein, x, y, -0.04, 0.264, 0.344, 0.284, 0.21 * s, 14)
      oval(0, 0x95bd38, x, y, 0.015, 0.239, 0.303, 0.268, 0.17 * s, 14)
      for (let j = 0; j < 4; j++)
        oval(0, j % 2 ? bile : 0x668236, x + s * 0.084, y - 0.165 + j * 0.103, 0.239, 0.097, 0.083, 0.061)
      for (let j = 0; j < 3; j++)
        oval(0, ember + 0x9aca39, s * (0.22 + j * 0.065), 1.69 - j * 0.115, -0.32, 0.104, 0.137, 0.129)
      loft(
        0,
        trim,
        [
          [0.79, 0.037, 0.036, 0.19, s * 0.21],
          [1.14, 0.043, 0.039, 0.266, s * 0.26],
          [1.43, 0.04, 0.05, 0.22, s * 0.32],
          [1.6, 0.035, 0.038, -0.18, s * 0.32],
        ],
        0,
        0,
        7,
      )
      oval(1, face, s * 0.14, 1.594, 0.115, 0.095, 0.17, 0.09, s * 0.35)
      oval(1, ink, s * 0.087, 1.69, 0.211, 0.094, 0.069, 0.056, -s * 0.34)
      oval(1, bile, s * 0.087, 1.69, 0.26, 0.061, 0.025, 0.02, -s * 0.34)
    }
    loft(
      1,
      face,
      [
        [1.36, 0.1, 0.09, 0.16],
        [1.5, 0.175, 0.16, 0.135],
        [1.72, 0.201, 0.195, 0.057],
        [1.81, 0.165, 0.135],
        [1.9, 0, 0, -0.077],
      ],
      0,
      0,
      14,
    )
    oval(1, 0x607a36, 0, 1.365, 0.218, 0.193, 0.206, 0.157, 0, 14)
    oval(1, ink, 0, 1.507, 0.298, 0.164, 0.142, 0.08, 0, 16)
    oval(1, bile, 0, 1.485, 0.37, 0.09, 0.071, 0.02)
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.049
      loft(
        1,
        salt,
        [
          [1.54 - 0.016 * Math.abs(i), 0, 0],
          [1.618 - 0.012 * Math.abs(i), 0.021, 0.025],
        ],
        x,
        0.351,
        6,
      )
      oval(1, bile, x, 1.39 - 0.027 * (i % 2), 0.332, 0.015, 0.05 + 0.018 * (i + 2), 0.018)
    }
    for (let i = 0; i < 5; i++) oval(0, bile, 0, 1.74 - i * 0.121, -0.59, 0.07, 0.084, 0.093)
  } else {
    // Salt-stiffened coat tails, open lapels, belt and a single shoulder strap.
    const length = captain ? 0.56 : fast ? 0.78 : 0.7
    const shoulder = diver ? 0.36 : fast ? 0.279 : 0.318
    loft(
      0,
      coat,
      [
        [length, 0.306, 0.223, -0.038],
        [0.84, 0.302, 0.219, -0.027],
        [0.93, 0.245, 0.178],
        [0.974, 0.24, 0.167],
        [1.01, 0.26, 0.179],
        [1.054, 0.248, 0.17],
        [1.206, shoulder * 0.95, 0.208],
        [1.35, shoulder, 0.191],
        [1.415, 0.214, 0.143],
        [1.46, 0, 0],
      ],
      0,
      0,
      24,
      fast ? -0.12 : 0.055,
      fast ? 0.19 : 0.14,
    )
    loft(
      0,
      lining,
      [
        [length + 0.01, 0.288, 0.202, -0.04],
        [0.92, 0.261, 0.181],
      ],
      0,
      0,
      16,
      -0.05,
      0.08,
    )
    loft(
      0,
      leather,
      [
        [0.876, 0.288, 0.212, -0.018],
        [0.946, 0.259, 0.188],
        [0.969, 0.267, 0.191],
      ],
      0,
      0,
      16,
      -0.091,
    )
    loft(
      0,
      iron + trim,
      [
        [0.895, 0.06, 0.021],
        [0.898, 0.075, 0.031],
        [0.954, 0.075, 0.031],
        [0.96, 0.06, 0.02],
      ],
      -0.015,
      0.188,
      8,
      -0.091,
    )
    loft(
      0,
      ink,
      [
        [0.919, 0.01, 0.012],
        [1.035, 0.023, 0.02],
        [1.21, 0.025, 0.02, 0.036],
        [1.34, 0.067, 0.039, 0.018],
        [1.435, 0.1, 0.049, -0.05],
      ],
      0,
      0.172,
      7,
    )
    const strap = docker ? -1 : 1
    loft(
      0,
      leather,
      [
        [0.94, 0.037, 0.023, 0, 0.172 * strap],
        [1.05, 0.041, 0.018, 0.041, 0.089 * strap],
        [1.213, 0.05, 0.024, 0.094, -0.074 * strap],
        [1.39, 0.039, 0.028, 0.008, -0.21 * strap],
        [1.42, 0.022, 0.023, -0.067, -0.21 * strap],
      ],
      0,
      0.134,
      7,
    )
    loft(
      0,
      iron + trim,
      [
        [1.136, 0.045, 0.02],
        [1.173, 0.055, 0.022],
      ],
      -0.015 * strap,
      0.234,
      6,
      0.47 * strap,
    )
    for (const s of [-1, 1]) {
      loft(
        0,
        lining,
        [
          [1.159, 0.006, 0.007, 0.21, s * 0.043],
          [1.292, 0.063, 0.029, 0.192, s * 0.12],
          [1.364, 0.086, 0.037, 0.156, s * 0.146],
          [1.416, 0.041, 0.042, 0.093, s * 0.133],
        ],
        0,
        0,
        7,
      )
      if (captain)
        for (let k = 0; k < 3; k++)
          oval(0, iron + trim, s * 0.106, 1.035 + k * 0.075, 0.178 + 0.014 * k, 0.019, 0.019, 0.013)
    }
    loft(
      0,
      fast ? trim : lining,
      [
        [1.328, 0.224, 0.183],
        [1.367, 0.251, 0.225],
        [1.412, 0.228, 0.221],
        [1.438, 0.254, 0.222, -0.023],
        [1.51, 0.198, 0.157, -0.07],
        [1.537, 0.084, 0.085, -0.063],
      ],
      0,
      0,
      18,
      fast ? 0.22 : -0.078,
    )
    loft(
      0,
      ink,
      [
        [1.39, 0.146, 0.131],
        [1.543, 0.111, 0.111, 0.048],
      ],
      0,
      0,
      10,
    )
    if (diver) {
      for (const s of [-1, 1]) {
        const x = s * 0.112
        loft(
          0,
          iron + 0x685348,
          [
            [0.936, 0, 0],
            [0.97, 0.086, 0.086],
            [1.011, 0.092, 0.092],
            [1.366, 0.102, 0.107],
            [1.397, 0.084, 0.082],
            [1.426, 0.037, 0.038],
          ],
          x,
          -0.229,
          10,
        )
        for (const y of [1.048, 1.306])
          loft(
            0,
            ink,
            [
              [y, 0.107, 0.116],
              [y + 0.033, 0.106, 0.114],
            ],
            x,
            -0.229,
            10,
          )
      }
    } else if (job === 'fisher') {
      loft(
        0,
        leather,
        [
          [0.985, 0.17, 0.061],
          [1.025, 0.196, 0.1],
          [1.267, 0.2, 0.107],
          [1.322, 0.158, 0.066],
        ],
        0,
        -0.224,
        10,
      )
      loft(
        0,
        lining,
        [
          [1.143, 0.184, 0.073],
          [1.26, 0.205, 0.086],
          [1.324, 0.16, 0.061],
        ],
        0,
        -0.256,
        10,
        0.065,
        0.028,
      )
      for (const s of [-1, 1])
        loft(
          0,
          trim,
          [
            [1.071, 0.021, 0.011],
            [1.194, 0.021, 0.014],
          ],
          s * 0.097,
          -0.31,
          6,
        )
    } else {
      loft(
        0,
        lining,
        [
          [0.94, 0.17, 0.041],
          [1.078, 0.163, 0.052, -0.014],
          [1.312, 0.226, 0.069, -0.01],
          [1.432, 0.197, 0.074, 0.022],
        ],
        0,
        -0.183,
        10,
        0.065,
        0.204,
      )
    }

    // Sunken cheekbones, a broken lip and an angular pair of deep eye sockets.
    loft(
      1,
      face,
      [
        [1.455, 0.041, 0.045, 0.083],
        [1.477, 0.084, 0.087, 0.067],
        [1.526, 0.116, 0.111, 0.053],
        [1.584, 0.141, 0.129, 0.036],
        [1.62, 0.147, 0.122, 0.025],
        [1.682, 0.142, 0.144, 0.019],
        [1.752, 0.135, 0.12],
        [1.815, 0, 0],
      ],
      0,
      0,
      14,
    )
    oval(1, ink, 0, 1.516, 0.156, 0.085, 0.029, 0.015, -0.047)
    for (let i = -2; i <= 2; i++) {
      if (i === 1 && !fast) continue
      loft(
        1,
        flesh + salt,
        [
          [1.506 + 0.004 * i, 0.004, 0.004],
          [1.535, 0.011, 0.007],
        ],
        0.021 * i,
        0.174 - 0.003 * Math.abs(i),
        5,
      )
    }
    loft(
      1,
      flesh + 0x776a5d,
      [
        [1.552, 0.016, 0.018],
        [1.567, 0.032, 0.03],
        [1.637, 0.01, 0.011, -0.038],
      ],
      0,
      0.173,
      6,
    )
    for (const s of [-1, 1]) {
      oval(1, face, s * 0.14, 1.595, 0.012, 0.026, 0.049, 0.026)
      oval(1, 0x42343a, s * 0.093, 1.57, 0.14, 0.037, 0.008, 0.01, s * 0.68)
      oval(1, ink, s * 0.066, 1.629, 0.139, 0.068, 0.046, 0.032, 0.28 * s, 10)
      oval(1, iris, s * 0.067, 1.631, 0.17, fast ? 0.049 : 0.041, fast ? 0.015 : 0.021, 0.009, 0.29 * s)
      oval(1, ember + 0xffefd0, s * 0.062, 1.631, 0.179, 0.01, 0.018, 0.004, 0.11 * s, 6)
      oval(1, 0x42353a, s * 0.07, 1.671, 0.151, 0.078, 0.016, 0.024, 0.43 * s)
      for (let i = 0; i < 3; i++) {
        const z = 0.113 - i * 0.064
        loft(
          1,
          ink,
          [
            [1.535 + i * 0.037 + 0.042 * s, 0.002, 0.001, 0.052, s * 0.018],
            [1.671, 0.034, 0.028, 0.018],
            [1.745, 0.048, 0.041, 0, -0.026 * s],
            [1.819, 0.004, 0.004, -0.074, -0.07 * s],
          ],
          s * 0.131,
          z,
          6,
        )
      }
    }
    loft(
      1,
      ink,
      [
        [1.541, 0.143, 0.092],
        [1.718, 0.166, 0.14],
        [1.767, 0.15, 0.152, 0.036],
        [1.836, 0, 0, 0.061],
      ],
      0,
      -0.08,
      14,
      0.08,
      0.113,
    )

    if (job === 'fisher') {
      // Slanted storm brim.
      loft(
        1,
        coat,
        [
          [1.683, 0.287, 0.283],
          [1.704, 0.28, 0.272],
          [1.752, 0.176, 0.187],
          [1.812, 0.155, 0.166],
          [1.849, 0.076, 0.085],
          [1.854, 0, 0],
        ],
        0,
        0,
        18,
        -0.086,
      )
      loft(
        1,
        leather,
        [
          [1.746, 0.198, 0.202],
          [1.778, 0.172, 0.177],
        ],
        0,
        0,
        18,
        -0.086,
      )
      loft(
        1,
        ink,
        [
          [1.679, 0.139, 0.155],
          [1.686, 0.288, 0.286],
        ],
        0,
        0,
        18,
        -0.086,
      )
    } else if (docker) {
      // A rough folded cowl and broken shoulder pad.
      loft(
        1,
        coat,
        [
          [1.438, 0.203, 0.166],
          [1.704, 0.193, 0.165],
          [1.838, 0.14, 0.116],
          [1.924, 0.025, 0.018, -0.044, -0.066],
        ],
        0,
        -0.086,
        16,
      )
      for (const s of [-1, 1]) {
        loft(
          1,
          coat,
          [
            [1.432, 0.056, 0.129, -0.014, s * 0.145],
            [1.614, 0.04, 0.143, 0, s * 0.175],
            [1.741, 0.054, 0.179, 0.019, s * 0.127],
            [1.826, 0.091, 0.143, -0.003, s * 0.076],
            [1.905, 0, 0, -0.111, -0.037],
          ],
          0,
          0,
          10,
        )
      }
      loft(
        1,
        coat,
        [
          [1.7, 0.024, 0.021],
          [1.746, 0.177, 0.054],
          [1.81, 0.131, 0.075, -0.051],
          [1.881, 0.038, 0.045, -0.153, -0.038],
        ],
        0,
        0.178,
        10,
        0.06,
      )
    } else if (captain) {
      loft(
        1,
        charcoal,
        [
          [1.703, 0.157, 0.171],
          [1.766, 0.164, 0.174],
          [1.834, 0.215, 0.219, 0.03],
          [1.861, 0.21, 0.198, 0.032],
          [1.889, 0, 0, 0.031],
        ],
        0,
        0,
        16,
        0.146,
      )
      loft(
        1,
        iron + trim,
        [
          [1.747, 0.174, 0.183],
          [1.769, 0.171, 0.179],
        ],
        0,
        0,
        16,
        0.146,
      )
      loft(
        1,
        ink,
        [
          [1.693, 0.128, 0.09],
          [1.704, 0.175, 0.137],
          [1.742, 0.155, 0.117, -0.026],
        ],
        0,
        0.131,
        14,
        0.146,
      )
      oval(1, iron + trim, 0, 1.805, 0.221, 0.038, 0.046, 0.008)
      oval(1, ink, 0.055, 1.627, 0.173, 0.059, 0.046, 0.017, 0.24)
      oval(1, leather, 0.085, 1.671, 0.165, 0.093, 0.011, 0.012, 0.56)
    } else if (diver) {
      // Copper diving bell and inset port, with the crew's eyes visible inside.
      const brass = iron + trim
      loft(
        1,
        iron + 0x695047,
        [
          [1.448, 0.187, 0.178],
          [1.719, 0.21, 0.178],
          [1.837, 0.154, 0.134],
          [1.877, 0.086, 0.078],
          [1.894, 0, 0],
        ],
        0,
        -0.075,
        14,
      )
      loft(
        1,
        brass,
        [
          [1.421, 0.264, 0.217],
          [1.464, 0.251, 0.216],
          [1.503, 0.177, 0.153],
        ],
        0,
        0,
        16,
      )
      for (const s of [-1, 1]) {
        oval(1, brass, s * 0.207, 1.652, -0.01, 0.048, 0.084, 0.093)
        oval(1, leather, s * 0.149, 1.651, 0.099, 0.063, 0.156, 0.078)
      }
      // Rotate a hollow rolled rim from the horizontal plane into the face.
      const first = positions.length
      loft(
        1,
        brass,
        [
          [0.055, 0.192, 0.204],
          [0.145, 0.211, 0.218],
          [0.171, 0.194, 0.204],
          [0.18, 0.149, 0.153],
          [0.166, 0.136, 0.138],
          [0.055, 0.126, 0.135],
        ],
        0,
        0,
        24,
      )
      for (let j = first; j < positions.length; j += 3) {
        const depth = positions[j + 1]
        positions[j + 1] = 1.64 - positions[j + 2]
        positions[j + 2] = depth
      }
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        oval(
          1,
          iron + 0x59423c,
          0.17 * Math.cos(a),
          1.64 + 0.177 * Math.sin(a),
          0.177,
          0.019,
          0.019,
          0.012,
          0,
          6,
        )
      }
    } else {
      const crest = job === 'coral'
      if (!crest)
        loft(
          1,
          lining,
          [
            [1.445, 0.164, 0.179],
            [1.535, 0.156, 0.211],
            [1.59, 0.138, 0.18, 0.03],
          ],
          0,
          0,
          14,
          0.14,
          0.067,
        )
      for (let k = -2; k <= 2; k++) {
        if (!crest && k < 0) continue
        loft(
          1,
          k % 2 ? lining : trim,
          [
            [1.695, 0.047, 0.085],
            [1.81, 0.059, 0.091, -0.04],
            [1.922 - Math.abs(k) * 0.047, 0.031, 0.061, -0.133, 0.033 * k],
            [
              1.965 - Math.abs(k) * (crest ? 0.037 : 0.085),
              0.001,
              0.002,
              -0.33,
              crest ? 0.038 * k : 0.152 + 0.041 * k,
            ],
          ],
          k * 0.064,
          0,
          7,
        )
      }
      for (let k = 0; k < 4; k++) {
        const s = crest ? 0 : k % 2 ? -1 : 1
        loft(
          0,
          k % 2 ? lining : trim,
          [
            [1 + k * 0.11, 0.07, 0.07],
            [1.15 + k * 0.11, 0.061, 0.118, -0.09, 0.086 * s],
            [1.27 + k * 0.11, 0, 0, -0.32, 0.24 * s],
          ],
          0,
          -0.18,
          7,
        )
      }
      for (const s of [-1, 1])
        loft(
          0,
          trim,
          [
            [1.248, 0.021, 0.012, 0.011, s * 0.192],
            [1.397, 0.049, 0.052, -0.113, s * 0.235],
            [1.498, 0.031, 0.051, -0.288, s * 0.294],
            [1.55, 0, 0, -0.549, s * 0.417],
          ],
          0,
          0,
          6,
        )
    }
  }
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 2 : 4
    const elbow = arm + 1
    const x = 0.301 * s
    if (job === 'judge') {
      const u = s * 0.431
      loft(
        arm,
        face,
        [
          [0.942, 0.126, 0.133, 0, s * 0.113],
          [1.232, 0.177, 0.176, 0, s * 0.119],
          [1.38, 0.184, 0.177, 0, s * 0.093],
          [1.464, 0, 0],
        ],
        x,
        0,
        12,
      )
      for (let j = 0; j < 3; j++) {
        const y = 1.225 + j * 0.105,
          r = 0.235 - j * 0.018
        loft(
          arm,
          iron + (j === 2 ? 0x595566 : 0x363342),
          [
            [y, r, r],
            [y + 0.102, r * 0.86, r * 0.91],
            [y + 0.158, 0, 0],
          ],
          u,
          0,
          12,
          -0.17 * s,
        )
        loft(
          arm,
          iron + trim,
          [
            [y, r + 0.006, r + 0.006],
            [y + 0.024, r, r],
          ],
          u,
          0,
          12,
          -0.17 * s,
        )
      }
      for (let j = -1; j < 2; j++)
        loft(
          arm,
          iron + 0x998374,
          [
            [1.5, 0.062, 0.062],
            [1.663 + 0.06 * j, 0, 0, -0.045, 0.086 * s],
          ],
          u,
          0.113 * j,
          7,
        )
      loft(
        elbow,
        iron + 0x494754,
        [
          [0.672, 0.115, 0.118],
          [0.836, 0.157, 0.155],
          [1.014, 0.131, 0.126],
          [1.095, 0, 0],
        ],
        u,
        0,
        10,
      )
      for (const y of [0.692, 0.857, 0.94])
        loft(
          elbow,
          iron + trim,
          [
            [y, 0.148, 0.154],
            [y + 0.036, 0.146, 0.15],
          ],
          u,
          0,
          10,
        )
      oval(elbow, face, u, 0.624, 0.012, 0.127, 0.123, 0.131)
      for (let j = 0; j < 3; j++) oval(elbow, iron + 0x5b5352, u, 0.561 + 0.056 * j, 0.1, 0.108, 0.038, 0.058)
      const leg = s < 0 ? 6 : 8
      oval(leg, charcoal, 0.143 * s, 0.62, 0, 0.147, 0.31, 0.159)
      oval(leg + 1, iron + 0x575361, 0.143 * s, 0.352, 0.093, 0.149, 0.181, 0.104)
      oval(leg + 1, iron + trim, 0.143 * s, 0.391, 0.181, 0.077, 0.081, 0.035)
    } else {
      const bare = fast || s === (docker ? 1 : -1)
      loft(
        arm,
        coat,
        [
          [bare ? 1.146 : 1.034, 0.095, 0.105],
          [1.2, 0.116, 0.107],
          [1.244, 0.098, 0.108],
          [1.28, 0.119, 0.133],
          [1.341, 0.124, 0.125],
          [1.391, 0.1, 0.099],
          [1.43, 0, 0],
        ],
        x,
        0,
        12,
        -0.12 * s,
        bare ? 0.126 : 0.075,
      )
      if (!bare || captain)
        loft(
          arm,
          trim,
          [
            [1.19, 0.119, 0.114],
            [1.227, 0.123, 0.119],
          ],
          x,
          0,
          12,
          0.14 * s,
        )
      if (s === 1 && (docker || diver || captain)) {
        loft(
          arm,
          diver ? iron + trim : lining,
          [
            [1.281, 0.137, 0.144],
            [1.376, 0.132, 0.153],
            [1.432, 0.091, 0.13],
            [1.451, 0, 0],
          ],
          x,
          0,
          12,
          -s * 0.27,
          0.063,
        )
        for (let k = 0; k < 3; k++)
          oval(arm, iron + trim, x + 0.057 * k, 1.321 - k * 0.018, 0.14 - 0.032 * k, 0.017, 0.017, 0.012)
      }
      if (bare)
        loft(
          arm,
          face,
          [
            [0.982, 0.076, 0.064],
            [1.144, 0.079, 0.087],
            [1.192, 0.048, 0.045],
          ],
          x,
          0,
          10,
        )
      loft(
        elbow,
        bare ? face : lining,
        [
          [0.724, 0.051, 0.056],
          [0.86, 0.079, 0.078],
          [0.925, 0.083, 0.086],
          [1.003, 0.095, 0.092],
          [1.069, 0, 0],
        ],
        x,
        0,
        10,
      )
      loft(
        elbow,
        leather,
        [
          [0.728, 0.065, 0.065],
          [0.805, 0.082, 0.084],
        ],
        x,
        0,
        10,
        0.21 * s,
        0.023,
      )
      for (let k = 0; k < 2; k++)
        loft(
          elbow,
          fast ? trim : bare ? 0x937e69 : iron + trim,
          [
            [0.798 + k * 0.041, 0.08, 0.08],
            [0.833 + k * 0.041, 0.087, 0.09],
          ],
          x,
          0,
          10,
          s * (k ? -0.21 : 0.38),
        )
      oval(elbow, face, x, 0.689, 0.022, 0.054, 0.096, 0.081)
      oval(elbow, face, x - 0.042 * s, 0.667, 0.089, 0.027, 0.077, 0.034)
      for (let k = 0; k < 4; k++) {
        loft(
          elbow,
          face,
          [
            [0.536 + Math.abs(k - 1) * 0.018, 0.006, 0.003, 0, -0.038 * s],
            [0.601, 0.017, 0.018, 0, -0.011 * s],
            [0.661, 0.021, 0.022],
          ],
          x,
          0.081 - k * 0.037,
          6,
        )
      }
    }
    const hip = arm + 4,
      knee = hip + 1,
      legX = 0.135 * s
    loft(
      hip,
      charcoal,
      [
        [0.411, 0.071, 0.071],
        [0.474, 0.096, 0.109],
        [0.532, 0.096, 0.105],
        [0.556, 0.108, 0.122],
        [0.61, 0.093, 0.11],
        [0.747, 0.108, 0.14],
        [0.855, 0.086, 0.102],
        [0.901, 0, 0],
      ],
      legX,
      0,
      10,
    )
    loft(
      knee,
      ink,
      [
        [0.087, 0.077, 0.077],
        [0.274, 0.082, 0.088],
        [0.399, 0.103, 0.101],
        [0.462, 0.09, 0.11],
        [0.53, 0, 0],
      ],
      legX,
      0,
      10,
    )
    loft(
      knee,
      leather,
      [
        [0.296, 0.096, 0.097],
        [0.387, 0.11, 0.11],
      ],
      legX,
      0,
      10,
      -0.18 * s,
      0.039,
    )
    if (s === -1)
      loft(
        knee,
        iron + trim,
        [
          [0.322, 0.11, 0.109],
          [0.35, 0.108, 0.111],
        ],
        legX,
        0,
        10,
        0.13,
      )
    loft(
      s < 0 ? 10 : 11,
      leather,
      [
        [0.015, 0, 0],
        [0.015, 0.109, 0.169, 0.069],
        [0.05, 0.11, 0.18, 0.063],
        [0.097, 0.099, 0.16, 0.059],
        [0.144, 0.089, 0.117],
        [0.19, 0.093, 0.104],
        [0.212, 0, 0],
      ],
      legX,
      0,
      12,
    )
  }
  // The head joint includes every face, hat, crest and diving helmet.
  // Close the two exposed rings without altering the intact outfit.
  if (part === 'head') {
    const radius = diver ? 0.263 : 0.083
    loft(
      1,
      0x560e18,
      [
        [1.418, 0, 0],
        [1.435, radius, radius * 0.83],
        [1.49, 0.072, 0.071],
      ],
      0,
      diver ? 0 : 0.057,
      16,
    )
  } else if (part === 'body') {
    loft(
      0,
      0x751422,
      [
        [1.37, 0.109, 0.096],
        [1.467, 0.104, 0.09],
        [1.48, 0.071, 0.062],
        [1.466, 0, 0],
      ],
      0,
      0.018,
      16,
    )
  }
  const data = new VertexData()
  const normals: number[] = []
  VertexData.ComputeNormals(positions, indices, normals)
  data.positions = positions
  data.indices = indices
  data.colors = colors
  data.normals = normals
  data.matricesIndices = bones
  data.matricesWeights = weights
  return data
}

// world.ts feeds this scene material core0/core1 and impulse as
// (world X, world Z, radius, intensity), plus the impulse's RGB colour.
function crewPaint(scene: Scene) {
  const material = new ShaderMaterial(
    'Treibgut',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 world, viewProjection;
      uniform vec4 core0, core1, impulse;
      uniform vec3 impulseTint;
      varying vec3 vNormal, vPosition, vLocal, vGlow;
      varying vec4 vColor;
      #include<bonesDeclaration>
      float fade(vec2 p,vec4 lamp) {
        return lamp.w*(1.-smoothstep(.0,max(.01,lamp.z),length(p-lamp.xy)));
      }
      void main(){
        mat4 finalWorld=world;
        #include<bonesVertex>
        vec4 p=finalWorld*vec4(position,1.);
        gl_Position=viewProjection*p;
        vNormal=mat3(finalWorld)*normal;
        vPosition=p.xyz;
        vLocal=position;
        vColor=color;
        vGlow=.45*impulseTint*fade(p.xz,impulse)
          +vec3(.04,.37,.45)*(fade(p.xz,core0)+fade(p.xz,core1));
      }
    `,
      fragmentSource: `
      precision highp float;
      varying vec3 vNormal, vPosition, vLocal, vGlow;
      varying vec4 vColor;
      uniform vec3 cameraPosition, reaction;
      // Stains follow the cloth in bind space, independent of animation phase.
      float stain(vec3 p){
        vec3 q=fract(floor(p)*vec3(.109,.103,.097));
        q+=dot(q,q.zxy+33.33);
        return fract((q.x+q.z)*q.y);
      }
      void main(){
        vec3 n=normalize(vNormal), v=normalize(cameraPosition-vPosition);
        vec3 light=normalize(vec3(-.84,.59,.31));
        float sun=dot(n,light);
        float edge=1.-abs(dot(n,v));
        float rim=smoothstep(.55,.79,edge);
        vec3 key=${isViolet ? 'vec3(.98,.92,1.14)' : 'vec3(1.14,1.00,.84)'};
        vec3 shadow=${isViolet ? 'vec3(.59,.56,.71)' : 'vec3(.59,.57,.60)'};
        vec3 tone=mix(shadow,key,smoothstep(-.17,-.045,sun));
        tone+=key*.125*smoothstep(.50,.59,sun);
        vec3 dye=vColor.rgb;
        // Taper subpixel fibres at gameplay distances to avoid crawling.
        vec3 cloth=vLocal+vLocal.yzx*vec3(.21,-.37,.13);
        float blotch=stain(cloth*vec3(31.,14.,31.));
        float grain=stain(cloth*vec3(113.,89.,113.));
        float weave=1.-smoothstep(.004,.023,length(fwidth(vLocal)));
        dye*=.98+.14*(grain-.5)*weave+.07*blotch-.18*step(.91,blotch);
        vec3 c=dye*tone;
        if(vColor.a>2.5)c*=.91+.10*step(.23,blotch);
        if(vColor.a>1.5 && vColor.a<2.5) {
          float glint=dot(n,normalize(v+light));
          c+=key*(.26*smoothstep(.87,.90,glint)+.135*rim);
        }
        c+=key*rim*.22*max(0.,dot(n,light)+.37);
        c*=1.-.7*smoothstep(.82,.98,edge);
        c+=vGlow*(.2+.65*max(0.,n.y)+.65*rim);
        c+=vec3(.03,.13,.20)*reaction.y*rim;
        c+=reaction.x*vec3(1.,.51,.25)*(.23+.6*rim+.27*max(.0,sun));
        if(vColor.a>3.5)c=vColor.rgb;
        gl_FragColor=vec4(c,reaction.z);
      }
    `,
    },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: [
        'world',
        'viewProjection',
        'cameraPosition',
        'reaction',
        'core0',
        'core1',
        'impulse',
        'impulseTint',
      ],
    },
  )
  lightReceivers.add(material)
  return material
}

function wardrobe(scene: Scene) {
  const paint = crewPaint(scene)
  const patterns = new Map<Outfit, Mesh>()
  const shadow = new Mesh('crew-shadow', scene)
  const data = new VertexData()
  const positions = [0, 0.012, 0],
    indices: number[] = [],
    colors = [0, 0, 0, 0.72]
  for (let i = 0; i < 16; i++) {
    positions.push(0.48 * Math.cos((i * Math.PI) / 8), 0.012, 0.34 * Math.sin((i * Math.PI) / 8))
    indices.push(0, 1 + i, 1 + ((i + 1) % 16))
    colors.push(0, 0, 0, 0)
  }
  const normals: number[] = []
  VertexData.ComputeNormals(positions, indices, normals)
  data.positions = positions
  data.indices = indices
  data.colors = colors
  data.normals = normals
  data.applyToMesh(shadow)
  shadow.setEnabled(false)
  shadow.hasVertexAlpha = true
  const shade = new StandardMaterial('crew-shade', scene)
  shade.disableLighting = true
  shadow.material = shade
  const panels = new Map<Outfit, Mesh[]>()
  function pieces(style: Outfit) {
    let pair = panels.get(style)
    if (!pair) {
      pair = ([-1, 1] as const).map((part) => {
        const panel = new Mesh(style.job + '-panel', scene)
        tailor(style, part).applyToMesh(panel)
        panel.setEnabled(false)
        return panel
      })
      panels.set(style, pair)
    }
    return pair
  }
  const detached = new Map<Outfit, Mesh[]>()
  function headParts(style: Outfit) {
    let pair = detached.get(style)
    if (!pair) {
      pair = (['body', 'head'] as const).map((part) => {
        const panel = new Mesh(style.job + '-' + part + '-template', scene)
        tailor(style, part).applyToMesh(panel)
        panel.setEnabled(false)
        return panel
      })
      detached.set(style, pair)
    }
    return pair
  }
  return { paint, patterns, shadow, pieces, headParts }
}

// Templates share vertex data. Only the pose and short hit response belong
// to the instance. Use the same outfit on each client, including late arrivals.
const wardrobes = new WeakMap<Scene, ReturnType<typeof wardrobe>>()
export function createActor(scene: Scene, type: Role, id = 1) {
  let asset = wardrobes.get(scene)
  if (!asset) {
    asset = wardrobe(scene)
    wardrobes.set(scene, asset)
  }
  const styles =
    type === 'hammerBoss'
      ? judges
      : type === 'spitter'
        ? plague
        : type === 'heavy'
          ? [dock[3]]
          : type === 'driver'
            ? dock
            : shoal
  const style = styles[Math.max(0, id - 1) % styles.length]
  let template = asset.patterns.get(style)
  if (!template) {
    template = new Mesh(style.job + '-template', scene)
    tailor(style).applyToMesh(template)
    template.setEnabled(false)
    asset.patterns.set(style, template)
  }
  const root = new TransformNode(type, scene)
  const mesh = template.clone(type, root)
  const shadow = asset.shadow.clone('contact', root)
  mesh.setEnabled(true)
  shadow.setEnabled(true)
  mesh.material = asset.paint
  mesh.isPickable = shadow.isPickable = false
  const skeleton = rig(scene, type === 'hammerBoss')
  mesh.skeleton = skeleton
  const [width, height, depth] = builds[type].scale
  mesh.scaling.set(width, height, depth)
  let detached: TransformNode | undefined
  const motion = new CrewMotion(id, type)
  let flash = 0,
    hover = 0
  mesh.onBeforeDrawObservable.add(() => {
    mesh.subMeshes[0].effect?.setFloat3('reaction', flash / 0.09, hover, mesh.visibility)
  })
  return {
    root,
    detachHead(hit: CrewHit, land: Landing) {
      const [body, head] = asset.headParts(style)
      body.geometry!.applyToMesh(mesh)
      // A separate anchor keeps the head independent of the collapsing torso.
      detached = new TransformNode('head-flight', scene)
      detached.position.copyFrom(root.position)
      detached.rotation.copyFrom(root.rotation)
      const piece = head.clone('detached-head', detached)
      const shade = asset.shadow.clone('head-shadow', detached)
      piece.setEnabled(true)
      shade.setEnabled(true)
      piece.isPickable = shade.isPickable = false
      piece.material = mesh.material
      piece.position.copyFrom(mesh.position)
      piece.scaling.copyFrom(mesh.scaling)
      const frozen = rig(scene)
      for (const i of [0, 1]) frozen.bones[i].setRotationQuaternion(skeleton.bones[i].rotationQuaternion)
      frozen.prepare(true)
      piece.skeleton = frozen
      detached.onDisposeObservable.add(() => frozen.dispose())
      return fallingPiece(piece, shade, hit, 'head', land)
    },
    split(hit: CrewHit, land: Landing) {
      mesh.setEnabled(false)
      shadow.setEnabled(false)
      skeleton.prepare(true)
      const pieces = asset.pieces(style).map((panel, index) => {
        const upper = index === 1
        const piece = panel.clone(upper ? 'katana-upper' : 'katana-lower', root)
        piece.setEnabled(true)
        piece.isPickable = false
        piece.skeleton = skeleton
        piece.material = mesh.material
        piece.scaling.copyFrom(mesh.scaling)
        piece.position.copyFrom(mesh.position)
        const shade = asset.shadow.clone('katana-shadow', root)
        shade.setEnabled(true)
        shade.isPickable = false
        return fallingPiece(piece, shade, hit, upper, land)
      })
      return (age: number, opacity: number) => {
        for (const update of pieces) update(age, opacity)
      }
    },
    react(hit: CrewHit) {
      motion.hit(hit)
    },
    update(p: Enemy, tick: number, dt: number, opacity: number, longJump = false, death?: CrewHit, age = 0) {
      const currentFlash = motion.update(p, tick, dt, mesh, skeleton.bones, longJump, death, age)
      flash = currentFlash ? 0.09 : Math.max(0, flash - dt)
      hover += ((p.pulled ? 1 : 0) - hover) * (1 - Math.exp(-dt * 12))
      const fade = death ? Math.max(0, Math.min(1, (fallTime - age) / 0.18)) : 1
      mesh.visibility = opacity * fade
      shadow.scaling.setAll(Math.max(0.05, 1 - p.height * 0.36) * width * fade)
    },
    dispose() {
      detached?.dispose()
      root.dispose()
      skeleton.dispose()
    },
  }
}
