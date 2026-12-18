import type { forge } from './guardian'

type Rig = ReturnType<typeof forge>
type Joint = [x: number, y: number, z: number, radius: number]
const bone = 6,
  socket = 7,
  light = 8,
  enamel = 9,
  faceBone = 10

function oval(rig: Rig, x: number, y: number, z: number, w: number, h: number, d: number, shade = bone) {
  rig.shell(
    Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8 - 0.5) * Math.PI
      return [y + h * Math.sin(a), w * Math.cos(a), d * Math.cos(a), x, z]
    }),
    shade,
  )
}

// Subdivide the horn and rib centrelines before sweeping their taper.
function curve(rig: Rig, points: Joint[], shade = bone) {
  const path: Joint[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)],
      b = points[i],
      c = points[i + 1],
      d = points[Math.min(points.length - 1, i + 2)]
    for (let j = 0; j < 4; j++) {
      const t = j / 4
      path.push(
        b.map(
          (v, k) =>
            v +
            0.5 *
              t *
              (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))),
        ) as Joint,
      )
    }
  }
  path.push(points[points.length - 1])
  rig.tube(path, shade)
}

export function skeletonBody(rig: Rig) {
  for (let i = 0; i < 10; i++) {
    const y = 1.48 + i * 0.214
    const w = i < 7 ? 0.145 : 0.11
    rig.shell(
      [
        [y, w * 0.8, 0.105, 0, -0.33],
        [y + 0.048, w, 0.16, 0, -0.33],
        [y + 0.17, w, 0.148, 0, -0.33],
        [y + 0.2, w * 0.78, 0.112, 0, -0.33],
      ],
      bone,
    )
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const y = 3.12 - i * 0.286,
        w = 1.16 + 0.092 * Math.sin(i * 0.84) - 0.023 * i * i,
        d = 0.57 - i * 0.032,
        r = 0.079 - 0.004 * i
      curve(rig, [
        [0, y + 0.016, -0.33, r],
        [s * w * 0.69, y + 0.14, -0.26, r],
        [s * w, y + 0.09, 0.014, r * 1.14],
        [s * w * 0.91, y - 0.1, d * 0.61, r],
        [s * w * 0.55, y - 0.21, d, r],
        [s * (i < 4 ? 0.053 : 0.22), y - 0.17, d + 0.035, r * 0.86],
      ])
    }
    curve(rig, [
      [0, 3.04, 0.59, 0.12],
      [s * 0.38, 3.22, 0.58, 0.088],
      [s * 0.86, 3.26, 0.37, 0.092],
      [s * 1.33, 3.43, 0.13, 0.14],
    ])
    curve(rig, [
      [s * 1.03, 3.3, 0.25, 0.1],
      [s * 1.18, 3.52, 0.17, 0.071],
      [s * 1.13, 3.68, 0.16, 0.007],
    ])
    oval(rig, s * 1.39, 3.31, 0, 0.255, 0.24, 0.25)
    if (s > 0) continue // The sword arm is articulated separately.
    curve(rig, [
      [s * 1.39, 3.28, 0, 0.166],
      [s * 1.49, 3.04, 0.01, 0.13],
      [s * 1.63, 2.52, 0.066, 0.094],
      [s * 1.7, 2.08, 0.13, 0.149],
    ])
    oval(rig, s * 1.7, 2.08, 0.13, 0.166, 0.14, 0.164)
  }
  rig.tube(
    [
      [0, 1.99, 0.505, 0.05],
      [0, 2.9, 0.6, 0.088],
      [0, 3.08, 0.59, 0.134],
      [0, 3.23, 0.52, 0.068],
    ],
    bone,
  )
  for (const s of [-1, 1])
    curve(rig, [
      [-1.7 + s * 0.073, 2.08, 0.13, 0.104],
      [-1.86 + s * 0.088, 1.72, 0.42, 0.058],
      [-1.88 + s * 0.086, 1.41, 0.7, 0.085],
    ])
  oval(rig, -1.89, 1.33, 0.72, 0.23, 0.145, 0.16)
  for (let i = 0; i < 5; i++) {
    const x = -2.09 + 0.103 * i,
      y = 1.26 + (i === 4 ? 0.13 : 0)
    curve(rig, [
      [x, y, 0.69, 0.059],
      [x - 0.03, y - 0.15, 0.63, 0.043],
      [x + 0.015, y - 0.29, 0.68, 0.038],
      [x + 0.096, y - 0.38, 0.79, 0.008],
    ])
  }
}

export function skull(rig: Rig) {
  // Cranium with a separate mandible, inset sockets and paired curved horns.
  rig.shell(
    [
      [3.5, 0.205, 0.28, 0, -0.045],
      [3.62, 0.29, 0.34],
      [3.78, 0.41, 0.38],
      [4.02, 0.468, 0.435],
      [4.2, 0.46, 0.424],
      [4.34, 0.392, 0.371],
      [4.46, 0.258, 0.25],
      [4.515, 0.016, 0.018],
    ],
    bone,
  )
  for (const s of [-1, 1]) {
    curve(rig, [
      [s * 0.34, 4.14, 0.005, 0.14],
      [s * 0.56, 4.22, 0.028, 0.105],
      [s * 0.75, 4.38, 0.056, 0.073],
      [s * 0.894, 4.57, 0.108, 0.042],
      [s * 0.94, 4.75, 0.17, 0.002],
    ])
    oval(rig, s * 0.29, 3.78, -0.225, 0.112, 0.09, 0.121, faceBone)
    curve(
      rig,
      [
        [s * 0.32, 3.78, -0.165, 0.078],
        [s * 0.265, 3.52, -0.209, 0.057],
        [s * 0.15, 3.43, -0.333, 0.064],
        [0, 3.415, -0.368, 0.061],
      ],
      faceBone,
    )
  }
  oval(rig, 0, 3.548, -0.368, 0.244, 0.09, 0.064, socket)
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.052,
      z = -0.439 + 0.0033 * i * i,
      y = 3.548 + 0.002 * i * i
    oval(rig, x, y + 0.047, z, 0.024, 0.035, 0.02, enamel)
    oval(rig, x, y - 0.038, z, 0.024, 0.029, 0.02, enamel)
  }
  for (const s of [-1, 1]) {
    oval(rig, s * 0.196, 3.926, -0.396, 0.164, 0.119, 0.052, socket)
    curve(
      rig,
      [
        [s * 0.055, 3.996, -0.448, 0.046],
        [s * 0.195, 4.052, -0.421, 0.049],
        [s * 0.365, 4.092, -0.286, 0.035],
      ],
      faceBone,
    )
    curve(
      rig,
      [
        [s * 0.092, 3.904, -0.455, 0.022],
        [s * 0.179, 3.918, -0.465, 0.067],
        [s * 0.26, 3.94, -0.452, 0.06],
        [s * 0.302, 3.967, -0.435, 0.012],
      ],
      light,
    )
    rig.tube(
      [
        [0, 3.837, -0.438, 0.009],
        [s * 0.04, 3.731, -0.441, 0.038],
        [s * 0.052, 3.706, -0.44, 0.021],
      ],
      socket,
    )
  }
}
export function skeletalArm(rig: Rig) {
  for (const side of [-1, 1]) {
    curve(rig, [
      [side * 0.069, 0, 0, 0.115],
      [side * 0.115, 0.24, 0.018, 0.076],
      [side * 0.081, 0.72, 0.046 * side, 0.054],
      [side * 0.052, 0.99, 0, 0.086],
    ])
  }
  oval(rig, 0, 1, 0, 0.188, 0.104, 0.158)
}

export function humerus(rig: Rig) {
  curve(rig, [
    [0, 0, 0, 0.165],
    [0.03, 0.22, 0, 0.13],
    [0.045, 0.64, 0, 0.087],
    [0, 0.91, 0, 0.115],
    [0, 1, 0, 0.152],
  ])
  oval(rig, 0, 1, 0, 0.167, 0.124, 0.16)
}

// Phalanges curl around the local Z axis of the hilt; the thumb opposes the index.
export function swordHand(rig: Rig) {
  for (let i = 0; i < 4; i++) {
    const z = 0.165 - i * 0.11
    const base = -0.2 + i * 0.012
    rig.tube(
      [
        [base, 0.02, z * 0.52, 0.06],
        [base, 0.125, z, 0.048],
        [0.018, 0.164, z, 0.052],
      ],
      bone,
    )
    oval(rig, 0.018, 0.164, z, 0.064, 0.06, 0.053)
    rig.tube(
      [
        [0.018, 0.164, z, 0.055],
        [0.14, 0.085, z, 0.045],
        [0.165, 0.015, z, 0.051],
      ],
      bone,
    )
    rig.tube(
      [
        [0.165, 0.015, z, 0.051],
        [0.119, -0.099, z, 0.042],
        [0.054, -0.138, z, 0.03],
      ],
      bone,
    )
  }
  curve(rig, [
    [-0.18, 0.06, 0.08, 0.08],
    [-0.16, -0.098, 0.205, 0.065],
    [-0.075, -0.17, 0.179, 0.064],
    [0.05, -0.156, 0.098, 0.044],
  ])
}
