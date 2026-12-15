// Aschenstadt: x increases from the residential district towards the foundry.
export const HALF_X = 44
export const HALF_Z = 24
export const BODY = 0.4
export const WALKWAY = { left: -10, right: 9, ramp: 4.5, near: -11, far: -7.5, height: 1.35 }
export const HALL = { west: -7, east: 6, front: 3, rear: 13, height: 5.6 }
export type Shell =
  'boiler' | 'house' | 'works' | 'well' | 'brick' | 'hall' | 'freight' | 'wreck' | 'breach' | 'ruin'
export interface Obstacle {
  x: number
  z: number
  hx: number
  hz: number
  height: number
  kind: Shell
}
function block(kind: Shell, x1: number, x2: number, z1: number, z2: number, height: number): Obstacle {
  return { kind, x: (x1 + x2) / 2, z: (z1 + z2) / 2, hx: (x2 - x1) / 2, hz: (z2 - z1) / 2, height }
}

const h = HALL
export const BLOCKS: Obstacle[] = [
  // An open, broken wall facing the plaza. Two entrances and two side exits.
  block('hall', h.west, -5, h.front, 3.55, h.height),
  block('hall', -1, 2.1, h.front, 3.55, 4.7),
  block('hall', 5, h.east, h.front, 3.55, h.height),
  block('hall', h.west, -6.45, 3.55, 6.6, h.height),
  block('hall', h.west, -6.45, 10.6, h.rear, h.height),
  block('hall', 5.45, h.east, 3.55, 5.6, h.height),
  block('hall', 5.45, h.east, 9.5, h.rear, h.height),
  block('hall', -6.45, 5.45, 12.4, h.rear, h.height),
  block('freight', -3.9, -1.2, 8.4, 10.1, 2.3),
  // The market well and the remains of the east gate.
  block('well', -11, -8, -5.5, -2.5, 3.8),
  block('house', -17, -12, 1.4, 8, 10),
  block('house', 10, 16, 2.1, 10, 8),
  block('ruin', 15.8, 18, -6.6, -2.6, 3.8),
  block('house', -10, -1, -21, -15, 11),
  block('house', 3, 13, -21, -14, 8),
  block('house', -15, -6, 17, 24, 9),
  block('house', -3, 7, 18, 24, 12),
  block('house', 11, 18, 16, 23, 7),
  // West: a through-house, two courts and a low roof with twin approaches.
  block('house', -25, -20, -12, -6, 9),
  block('house', -36, -29, -14, -7, 12),
  block('house', -44, -42.5, -9, 2, 8),
  block('house', -38, -32, 7, 13, 10),
  block('house', -29, -22, 9, 13, 7),
  block('house', -35, -21, 18, 24, 11),
  block('house', -32, -18, -24, -18, 8),
  block('brick', -24, -20, -1, -0.4, 5),
  block('brick', -24, -23.4, -0.4, 5, 5),
  block('brick', -20.6, -20, 2, 5, 4),
  block('brick', -22, -20, 4.4, 5, 4),
  block('ruin', -41, -39, -18, -15, 3),
  // East: boiler house, freight islands and loading dock.
  block('works', 21, 31, -21, -12, 11),
  block('works', 35, 44, -24, -14, 8),
  block('works', 38, 44, 4, 16, 12),
  block('works', 25, 36, 19, 24, 9),
  block('freight', 21, 23, -9, -3, 2.6),
  block('freight', 28, 34, -8, -5.5, 2.6),
  block('freight', 32, 35, 3, 7, 2.6),
  block('boiler', 20, 23, 5, 7, 3.22),
  block('freight', 39, 41, -5, 1, 2.6),
]
export const TERRACES = [
  WALKWAY,
  { left: -35.5, right: -30.5, ramp: 6, near: -2, far: 3, height: 2.9 },
  { left: 24, right: 31, ramp: 5, near: 11, far: 15, height: 1.55 },
]
export const GATES = [
  [-15, -5],
  [19, -8],
  [0, 9],
  [-14, 11],
  [15, -1],
  [1, -13],
  [-8, 1],
  [7, 13],
  [-21, -4],
  [-28, 6],
  [-37, -5],
  [-40, 15],
  [-27, -16],
  [-18, 14],
  [-16, -13],
  [-42, -12],
  [26, -10],
  [36, -2],
  [25, 8],
  [41, 18],
  [36, 10],
  [19, 12],
  [32, -16],
  [30, 17],
]

export function groundAt(x: number, z: number) {
  for (const w of TERRACES) {
    if (z < w.near || z > w.far || x <= w.left - w.ramp || x >= w.right + w.ramp) continue
    return w.height * Math.min(1, 1 + (x - w.left) / w.ramp, 1 + (w.right - x) / w.ramp)
  }
  return 0
}

export function wet(x: number, z: number) {
  return z < WALKWAY.near && !groundAt(x, z)
}
