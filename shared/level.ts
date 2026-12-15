// Flutbruch. One source of truth for the mesh builder, collision and navigation.
// X points inland, +Z into the freight hall. Y=0 is the broken terminal apron.
export const HALF_X = 22
export const HALF_Z = 16
export const BODY = 0.4
export const WALKWAY = { left: -10, right: 9, ramp: 4.5, near: -11, far: -7.5, height: 1.35 }
export const HALL = { west: -7, east: 6, front: 3, rear: 13, height: 5.6 }
export type Shell = 'hall' | 'freight' | 'wreck' | 'breach' | 'ruin'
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
  // Split lanes outside the hall.
  block('ruin', -15.5, -12, 1.4, 5.5, 3.1),
  block('freight', 10, 14, 2.1, 4.5, 2.6),
  block('ruin', 15.8, 18, -6.6, -2.6, 3.8),
  block('freight', -4, -0.2, -15.8, -13.7, 2.35),
  // The stranded ferry has punched through the western edge.
  block('wreck', -22, -18.5, -7.3, -0.4, 4),
  block('breach', -22, -16.5, -16, -11.2, 0),
  block('breach', -22, -17.5, 9.5, 16, 0),
  block('breach', 15, 22, 10.8, 16, 0),
  block('breach', 18.5, 22, -16, -10.3, 0),
  block('breach', 7, 11, -16, -13.6, 0),
]

export function groundAt(x: number, z: number) {
  const w = WALKWAY
  if (z < w.near || z > w.far || x <= w.left - w.ramp || x >= w.right + w.ramp) return 0
  return w.height * Math.min(1, 1 + (x - w.left) / w.ramp, 1 + (w.right - x) / w.ramp)
}

export function wet(x: number, z: number) {
  return z < WALKWAY.near || (x < -14.5 && z < -7.5)
}
