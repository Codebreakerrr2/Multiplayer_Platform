type Ring = [number, number, number, number?, number?]
export type Loft = (
  bone: number,
  color: number,
  rings: Ring[],
  x?: number,
  z?: number,
  sides?: number,
  tilt?: number,
  fray?: number,
) => void
export type Oval = (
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
