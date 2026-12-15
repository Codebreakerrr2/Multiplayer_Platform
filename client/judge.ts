// Authored in the crew bind pose. All pieces share the existing skinned draw.
type Ring = [number, number, number, number?, number?]
type Loft = (
  bone: number,
  color: number,
  rings: Ring[],
  x?: number,
  z?: number,
  sides?: number,
  tilt?: number,
  fray?: number,
) => void
type Oval = (
  bone: number,
  color: number,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  tilt?: number,
  sides?: number,
) => void
const sack = 0x54f4742,
  hide = 0x44b3634,
  flesh = 0x4ab8080,
  muscle = 0x48d4141
const cord = 0x896a55,
  thread = 0xc4a788,
  scar = 0x391f23,
  iron = 0x1565050,
  steel = 0x1999080,
  rust = 0x17f4129
const tau = Math.PI * 2

export function dressJudge(loft: Loft, oval: Oval) {
  // Rounded upper back, low asymmetric neck, a cinched waist.
  loft(
    0,
    flesh,
    [
      [0.74, 0.26, 0.18],
      [0.91, 0.27, 0.214],
      [1.13, 0.345, 0.251],
      [1.32, 0.454, 0.292, -0.017],
      [1.457, 0.428, 0.309, -0.052],
      [1.555, 0.284, 0.245, -0.092],
      [1.62, 0, 0, -0.088],
    ],
    0,
    0,
    22,
    -0.045,
  )
  for (const s of [-1, 1]) {
    oval(0, flesh, s * 0.19, 1.339, 0.143, 0.228, 0.151, 0.137, -s * 0.18, 16)
    oval(0, flesh, s * 0.225, 1.465, -0.086, 0.241, 0.15, 0.232, -s * 0.19, 16)
    // Narrow leather harness disappearing over the trapezius.
    loft(
      0,
      hide,
      [
        [1.137, 0.037, 0.027, 0.221, s * 0.181],
        [1.29, 0.036, 0.021, 0.281, s * 0.219],
        [1.43, 0.035, 0.025, 0.253, s * 0.255],
        [1.54, 0.037, 0.04, 0.127, s * 0.268],
        [1.6, 0.035, 0.066, -0.075, s * 0.233],
        [1.61, 0, 0, -0.114, s * 0.218],
      ],
      0,
      0,
      8,
    )
    for (const y of [1.32, 1.39]) oval(0, steel, s * 0.24, y, 0.298, 0.012, 0.013, 0.011)
    // Stitches cross the raised edges of the chest incision.
    for (let i = 0; i < 8; i++) {
      const y = 1.145 + i * 0.037,
        x = s * (0.034 + 0.014 * Math.sin(i * 0.72)),
        z = 0.267 + 0.026 * Math.sin(i * 0.41)
      oval(0, scar, x, y, z, 0.014, 0.028, 0.012)
      oval(0, cord, x, y, z + 0.012, 0.033, 0.005, 0.006, s * (i % 2 ? 0.34 : -0.35))
    }
  }
  // An uneven tear marks the same frontal weak zone as the original breastplate.
  oval(0, scar, 0, 1.206, 0.271, 0.104, 0.108, 0.023, 0.24)
  for (let i = -1; i < 2; i++)
    oval(0, 0x3f65927, i * 0.036, 1.215 + 0.012 * i, 0.296, 0.009, 0.071 - 0.023 * Math.abs(i), 0.01, 0.26)
  // Rough canvas hood with a folded crest and a crooked hand-stitched seam.
  loft(
    1,
    sack,
    [
      [1.39, 0.222, 0.187, 0.055],
      [1.44, 0.245, 0.21, 0.069],
      [1.495, 0.214, 0.189, 0.081],
      [1.56, 0.226, 0.199, 0.116],
      [1.7, 0.224, 0.213, 0.106],
      [1.81, 0.192, 0.172, 0.074, 0.016],
      [1.914, 0.143, 0.12, 0.028, 0.074],
      [1.99, 0.083, 0.073, -0.03, 0.118],
      [2.055, 0.009, 0.013, -0.089, 0.179],
    ],
    0,
    0,
    19,
    -0.104,
    0.056,
  )
  for (let j = 0; j < 3; j++)
    loft(
      1,
      j === 1 ? cord : scar,
      [
        [1.442 + j * 0.016, 0.245 - j * 0.008, 0.217 - j * 0.008],
        [1.457 + j * 0.016, 0.24 - j * 0.008, 0.215 - j * 0.008],
      ],
      0,
      0.073,
      20,
      -0.085,
    )
  for (let j = 0; j < 11; j++) {
    const u = j / 10,
      x = -0.102 + u * 0.19,
      y = 1.521 + 0.377 * u,
      z = 0.301 + 0.028 * Math.sin(u * 4) - 0.108 * u * u * u
    oval(1, scar, x, y, z, 0.016, 0.029, 0.013, -0.39)
    oval(1, thread, x, y, z + 0.008, 0.026, 0.0048, 0.007, -0.44)
  }
  // Two coarse folds, no helmet, visor or glowing eyes.
  for (const s of [-1, 1])
    loft(
      1,
      0x5393032,
      [
        [1.51, 0, 0, 0.225, s * 0.166],
        [1.589, 0.015, 0.021, 0.263, s * 0.149],
        [1.7, 0.019, 0.018, 0.249, s * 0.167],
        [1.8, 0, 0, 0.186, s * 0.13],
      ],
      0,
      0,
      6,
    )
  // Apron bib and belt. Separate panels below the belt follow the thighs.
  loft(
    0,
    hide,
    [
      [0.715, 0.339, 0.258],
      [0.878, 0.318, 0.24],
      [1.01, 0.306, 0.246],
      [1.128, 0.357, 0.272],
      [1.161, 0.351, 0.269],
    ],
    0,
    0,
    21,
    0.053,
    0.085,
  )
  loft(
    0,
    0x4272022,
    [
      [0.805, 0.338, 0.258],
      [0.886, 0.326, 0.259],
    ],
    0,
    0,
    22,
    -0.043,
  )
  for (const y of [0.812, 0.876])
    loft(
      0,
      cord,
      [
        [y, 0.34, 0.264],
        [y + 0.011, 0.339, 0.264],
      ],
      0,
      0,
      22,
      -0.043,
    )
  for (let j = -1; j < 2; j++) oval(0, iron, -0.098 + 0.044 * j, 0.847, 0.254, 0.014, 0.014, 0.008)
  // Corroded iron pins with blunt heads break up the back silhouette.
  for (let i = 0; i < 11; i++) {
    const a = 1.2 + i * 0.387,
      x = Math.sin(a) * 0.35,
      z = Math.cos(a) * 0.24 - 0.04
    const h = 1.46 + (i % 3) * 0.035,
      l = 0.13 + (0.072 * ((i * 7) % 5)) / 4,
      dx = Math.sin(a) * l * 0.76,
      dz = Math.cos(a) * l * 0.83
    loft(
      0,
      iron,
      [
        [h, 0.012, 0.012],
        [h + l, 0.009, 0.009, dz, dx],
      ],
      x,
      z,
      6,
    )
    oval(0, i % 3 ? iron : steel, x + dx, h + l, z + dz, 0.023, 0.012, 0.023)
  }
  // Chained, asymmetrical iron head. A crescent with broken teeth on the lower side.
  const x = 0.431
  loft(
    12,
    0x4926540,
    [
      [-0.38, 0, 0],
      [-0.37, 0.061, 0.061],
      [-0.22, 0.047, 0.046],
      [0.5, 0.04, 0.045],
      [1.3, 0.048, 0.045],
      [1.71, 0.074, 0.071],
    ],
    x,
    0.015,
    11,
  )
  for (let j = 0; j < 12; j++) {
    const y = 0.43 + 0.045 * j
    loft(
      12,
      j % 3 ? hide : cord,
      [
        [y, 0.049, 0.052],
        [y + 0.038, 0.049, 0.052],
      ],
      x,
      0.015,
      9,
      0.23,
    )
  }
  for (const y of [-0.35, 1.23, 1.31, 1.71])
    loft(
      12,
      iron,
      [
        [y, 0.073, 0.072],
        [y + 0.049, 0.072, 0.076],
      ],
      x,
      0.015,
      9,
    )
  loft(
    12,
    rust,
    [
      [1.297, 0, 0, 0, -0.139],
      [1.335, 0.25, 0.135, 0, -0.152],
      [1.377, 0.288, 0.184, 0, -0.157],
      [1.636, 0.297, 0.186, 0, -0.166],
      [1.714, 0.255, 0.144, 0, -0.142],
      [1.72, 0, 0, 0, -0.142],
    ],
    x,
    0.015,
    8,
  )
  for (const y of [1.356, 1.632])
    loft(
      12,
      iron,
      [
        [y, 0.301, 0.191],
        [y + 0.041, 0.309, 0.196],
      ],
      x - 0.16,
      0.015,
      8,
    )
  // Thin hooked apron of metal widening towards the broken cutting edge.
  loft(
    12,
    0x4898175,
    [
      [1.143, 0, 0, 0, 0.484],
      [1.206, 0.093, 0.04, 0, 0.402],
      [1.31, 0.083, 0.06, 0, 0.414],
      [1.435, 0.212, 0.088, 0, 0.311],
      [1.548, 0.306, 0.089, 0, 0.239],
      [1.738, 0.32, 0.073, 0, 0.26],
      [1.806, 0.183, 0.034, 0, 0.412],
      [1.86, 0, 0, 0, 0.549],
    ],
    x,
    0.015,
    9,
  )
  for (let i = 0; i < 8; i++) {
    const y = 1.18 + i * 0.083,
      u = x + 0.46 + (0.083 * Math.abs(i - 3.5)) / 3.5
    loft(
      12,
      i % 3 ? 0x4b1a293 : 0x4835945,
      [
        [y, 0.039, 0.028, 0, -0.055],
        [y + 0.046, 0.095 + (i % 3) * 0.032, 0.04],
        [y + 0.09, 0.052, 0.022, 0, -0.024],
      ],
      u,
      0.015,
      6,
    )
  }
  for (const s of [-1, 1]) {
    // Interleaved forged links wrap the cheeks and the throat.
    for (let i = 0; i < 12; i++) {
      const t = i / 11,
        xx = x - 0.415 + 0.66 * t,
        y = 1.655 - 0.28 * Math.sin(t * 2.88),
        z = 0.015 + s * (0.1 + 0.087 * Math.sin(t * 3.14))
      oval(12, i % 2 ? steel : iron, xx, y, z, 0.055, 0.029, 0.033, -0.78 * Math.cos(t * 2.88), 8)
      if (i % 2 === 0)
        oval(12, 0x241d1c, xx, y, z + s * 0.021, 0.029, 0.011, 0.01, -0.78 * Math.cos(t * 2.88), 7)
    }
    for (let j = 0; j < 3; j++)
      oval(12, steel, x - 0.29 + j * 0.133, 1.56, 0.015 + s * 0.179, 0.021, 0.02, 0.018)
  }
}

export function judgeLimb(loft: Loft, oval: Oval, s: number) {
  const arm = s < 0 ? 2 : 4,
    elbow = arm + 1,
    hip = s < 0 ? 6 : 8,
    u = 0.431 * s
  oval(arm, flesh, s * 0.389, 1.324, 0, 0.216, 0.224, 0.208, -0.22 * s, 17)
  loft(
    arm,
    flesh,
    [
      [0.97, 0.115, 0.118],
      [1.074, 0.146, 0.156],
      [1.18, 0.172, 0.177],
      [1.33, 0.183, 0.18, -0.022],
      [1.46, 0.11, 0.14, -0.066],
      [1.49, 0, 0],
    ],
    u,
    0,
    16,
    -0.16 * s,
  )
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.32
    const x = s * (0.39 + 0.202 * Math.sin(a)),
      y = 1.294 + 0.04 * Math.sin(a * 2),
      z = 0.204 * Math.cos(a)
    oval(arm, scar, x, y, z, 0.046, 0.009, 0.016, -0.3 * s)
    oval(arm, cord, x, y, z + 0.01, 0.008, 0.031, 0.009, s * 0.14)
  }
  for (let j = 0; j < 4; j++) {
    const y = 1.21 + j * 0.068,
      h = 0.098 + j * 0.012,
      z = 0.123 - 0.064 * j
    loft(
      arm,
      iron,
      [
        [y, 0.011, 0.01],
        [y + h, 0.009, 0.009, 0, s * 0.14],
      ],
      s * 0.544,
      z,
      6,
    )
    oval(arm, steel, s * 0.684, y + h, z, 0.021, 0.014, 0.019)
  }
  loft(
    elbow,
    muscle,
    [
      [0.619, 0.081, 0.09],
      [0.72, 0.099, 0.098],
      [0.802, 0.127, 0.144],
      [0.934, 0.147, 0.154],
      [1.074, 0.121, 0.129],
      [1.1, 0, 0],
    ],
    u,
    0,
    15,
    0.082 * s,
  )
  for (const y of [0.708, 0.753, 0.994, 1.035])
    loft(
      elbow,
      0x4512829,
      [
        [y, y < 0.8 ? 0.115 : 0.151, y < 0.8 ? 0.112 : 0.159],
        [y + 0.021, y < 0.8 ? 0.113 : 0.148, y < 0.8 ? 0.113 : 0.153],
      ],
      u,
      0,
      14,
      0.12 * s,
    )
  oval(elbow, muscle, u, 0.625, 0.012, 0.12, 0.111, 0.112)
  for (let j = 0; j < 4; j++) oval(elbow, 0x46c3937, u, 0.553 + 0.049 * j, 0.087, 0.106, 0.033, 0.052)
  oval(hip, 0x302427, s * 0.139, 0.602, 0, 0.14, 0.291, 0.148)
  loft(
    hip,
    hide,
    [
      [0.255, 0.204, 0.279, 0.019],
      [0.41, 0.2, 0.26, 0.024],
      [0.634, 0.182, 0.239, 0.023],
      [0.819, 0.174, 0.249],
    ],
    s * 0.155,
    0,
    17,
    0.21 * s,
    0.129,
  )
  loft(
    hip,
    0x4352827,
    [
      [0.209, 0.027, 0.025, 0.271],
      [0.517, 0.025, 0.026, 0.268],
      [0.783, 0.016, 0.013, 0.225],
    ],
    s * 0.21,
    0,
    7,
    0.13,
    0.078,
  )
}
