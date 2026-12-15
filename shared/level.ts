// Aschenstadt · fortress cemetery, western gate and eastern burial ground.
export const HALF_X = 142
export const WEST = -48
export const HALF_Z = 28
export const BODY = 0.4
export const WALKWAY = { left: -10, right: 9, ramp: 4.5, near: -11, far: -7.5, height: 1.35 }
export const HALL = { west: -7, east: 6, front: 3, rear: 13, height: 6.8 }
export type Shell =
  | 'market'
  | 'cage'
  | 'tower'
  | 'tree'
  | 'pit'
  | 'tomb'
  | 'cart'
  | 'brick'
  | 'hall'
  | 'freight'
  | 'wreck'
  | 'breach'
  | 'ruin'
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
  block('hall', -1, 2.1, h.front, 3.55, 5.85),
  block('hall', 5, h.east, h.front, 3.55, h.height),
  block('hall', h.west, -6.45, 3.55, 6.6, h.height),
  block('hall', h.west, -6.45, 10.6, h.rear, h.height),
  block('hall', 5.45, h.east, 3.55, 5.6, h.height),
  block('hall', 5.45, h.east, 9.5, h.rear, h.height),
  block('hall', -6.45, 5.45, 12.4, h.rear, h.height),
  block('freight', -3.9, -1.2, 8.4, 10.1, 2.3),
  // Three overlapping chords keep the pool edges close to the visible ring.
  block('pit', -12.8, -7.2, -5.35, -2.15, 0.62),
  block('pit', -11.6, -8.4, -6.55, -0.95, 0.62),
  block('pit', -12.3, -7.7, -6.05, -1.45, 0.62),
  block('tree', -12, -9, 3.8, 6.8, 8),
  block('tower', -23.9, -18.1, -13, -7, 10.4),
  block('tower', -23.9, -18.1, 1.2, 7, 10.4),
  block('cart', -17, -14, -0.2, 1.5, 2.1),
  block('cage', -16, -14, 9, 11, 2.8),
  block('tomb', 10, 14, 2.1, 5, 2),
  block('ruin', 15.8, 18, -6.6, -2.6, 3.8),
  block('tomb', -10, -7, -19, -16, 1.5),
  block('cage', 3, 5, -20, -18, 2.9),
  block('tomb', -15, -11, 18, 20, 1.7),
  block('tower', -3, 3, 18, 24, 9.5),
  block('tomb', 11, 14, 17, 19, 1.6),
  // Outer yard and raised western battery.
  block('ruin', -36, -29, -14, -12, 3),
  block('brick', -44, -42.5, -9, 2, 5),
  block('tower', -39, -33, 7, 13, 7),
  block('tomb', -29, -25, 9, 11, 1.6),
  block('cage', -28, -26, 18, 20, 2.6),
  block('tower', -32, -26, -24, -18, 8),
  block('ruin', -41, -39, -18, -15, 3),
  // Eastern ossuary and processional road.
  block('brick', 21, 31, -16, -15, 4),
  block('tower', 38, 44, -24, -18, 8),
  block('market', 37, 45, 5, 7.7, 3.3),
  block('ruin', 25, 36, 19, 20, 3),
  block('cart', 21, 23, -8, -4, 2.3),
  block('tomb', 28, 32, -8, -5.5, 1.7),
  block('cage', 32, 34, 4, 6, 2.8),
  block('tree', 20, 23, 5, 8, 8),
  block('market', 39, 41, -5, -1, 1.6),
]
// The eastern curtain has a single eight-metre arch. The moving grille is per room.
export const market = [
  block('market', 47.4, 48.6, -28, -4, 8),
  block('market', 47.4, 48.6, 4, 28, 8),
  block('market', 53, 62, -18, -8, 8),
  block('market', 54, 62, 9, 17, 10),
  block('market', 67, 77, -23, -14, 11),
  block('market', 68, 76, 11, 20, 8),
  block('market', 78, 83, -8, -3, 9),
  block('market', 78, 83, 4, 8, 12),
  block('market', 68, 72, -2, 2, 2.4),
  block('market', 63, 66, -12, -10, 2.6),
  block('market', 63, 66, 9, 11, 2.6),
  block('market', 35.5, 36.5, 2, 2.7, 2.6),
  block('market', 56.5, 57.5, 2, 2.7, 2.6),
]
// Two eight-metre passages flank the spillway. The barn has doors at both ends.
export const crossing = { west: 87, east: 104, bridge: 12, tunnel: -12, half: 4 }
export const farm = { west: 121, east: 135, half: 7, door: 3 }
const { west: l, east: r, half: k, bridge: b, tunnel: t } = crossing
const { west: a, east: d, half: f, door: v } = farm
BLOCKS.push(
  ...market,
  block('market', l, r, -28, t - k, 9),
  block('market', l, r, t + k, b - k, 1.15),
  block('market', l, r, b + k, 28, 1.15),
  block('market', a, d, -f, -f + 0.4, 6),
  block('market', a, d, f - 0.4, f, 6),
  ...[a, d - 0.4].flatMap((x) => [
    block('market', x, x + 0.4, -f, -v, 6),
    block('market', x, x + 0.4, v, f, 6),
  ]),
  block('market', 110, 113, 5, 8, 2.1),
  block('market', 114, 117, -9, -6, 9),
  block('market', 124, 129, 14, 19, 10),
  block('market', 119, 132, -23, -16, 5.5),
  block('market', 106, 113, 17, 21, 2.4),
  block('market', 135, 140, -15, -11, 2),
)
export const TERRACES = [
  { left: 56, right: 69, ramp: 5, near: 21, far: 25, height: 2.4 },
  WALKWAY,
  { left: -17, right: 16, ramp: 6, near: -HALF_Z, far: -HALF_Z + 3.4, height: 2.8 },
  { left: -35.5, right: -30.5, ramp: 6, near: -2, far: 3, height: 2.9 },
  { left: 24, right: 31, ramp: 5, near: 11, far: 15, height: 1.55 },
]
export const GATES = [
  [-15, -5],
  [19, -8],
  [0, 9],
  [-13, 12],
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
  [33, -16],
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
