// The valley and the old combat benchmark occupy disjoint world bounds.
// Plans use metres relative to the bus platform. Only world-space boxes enter physics.
import { shrineBlocks } from './shrines'
export const platform = -60
export const bounds = { west: -34, east: 180, north: 22, south: -88 }
export const inValley = (z: number) => z < -32
export type XY = [number, number]
export type Rect = [number, number, number, number]
export interface Solid {
  x: number
  z: number
  hx: number
  hz: number
  height: number
}
export function solid([a, b, c, d]: Rect, height: number): Solid {
  return { x: (a + b) / 2, z: platform + (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, height }
}
export const passages = {
  gate: { name: 'Brückentor', bit: 1, x: 48, z: platform, alongX: true, price: 950 },
  tunnel: { name: 'Waldtunnel', bit: 2, x: -18, z: platform - 19, alongX: false, price: 600 },
  bend: { name: 'Uferstraße', bit: 4, x: 34, z: platform - 19, alongX: false, price: 750 },
  diner: { name: 'Passstraße', bit: 8, x: 48, z: platform - 66, alongX: true, price: 650 },
  plant: { name: 'Kraftwerk', bit: 16, x: 108, z: platform - 4, alongX: true, price: 900 },
  farm: { name: 'Farmstraße', bit: 32, x: 108, z: platform - 59, alongX: true, price: 850 },
  field: { name: 'Maisfeld', bit: 64, x: 147, z: platform - 35, alongX: false, price: 550 },
}
export type Passage = keyof typeof passages
// The solid lintel stays in place after the moving leaf has cleared the road.
export const gateClearance = 4.72
export const screenHeight = 10.4
export const barnEaves = 9.8
export const ridgeHeight = ([a, b, d, e]: Rect) =>
  a === 106 && b === 110 ? 12.4 : Math.min(b - a, e - d) <= 4 ? screenHeight : 11.2
export const doors = (Object.keys(passages) as Passage[]).map((id) => {
  const g = passages[id]
  return { ...g, id, hx: g.alongX ? 0.18 : 4, hz: g.alongX ? 4 : 0.18, height: screenHeight }
})
// Unlike the moving shutter, the lintel only blocks elevated sightlines.
export const lintels = doors.map((g) => ({
  x: g.x,
  z: g.z,
  hx: g.alongX ? 0.51 : 4.45,
  hz: g.alongX ? 4.45 : 0.51,
  bottom: gateClearance,
  top: g.height,
}))
export const allOpen = doors.reduce((n, g) => n | g.bit, 0)
export const roads: XY[][] = [
  [
    [-18, -18],
    [-18, -9],
    [-14, -3],
    [-7, 1],
    [6, 3],
    [19, 2],
    [27, 0],
    [39, 0],
    [49, 0],
    [68, 0],
    [74, -4],
    [77, -12],
    [80, -19],
    [87, -25],
    [90, -32],
    [90, -43],
    [85, -52],
    [78, -55],
  ],
  [
    [-18, -12],
    [-18, -53],
    [-16, -60],
    [-9, -65],
    [0, -66],
    [21, -66],
    [48, -66],
    [58, -64],
    [68, -58],
    [78, -55],
    [93, -56],
    [108, -59],
    [126, -63],
    [137, -65],
    [150, -65],
    [165, -65],
  ],
  [
    [31, 0],
    [36, -9],
    [34, -19],
    [32, -28],
    [35, -35],
    [46, -39],
    [56, -39],
    [64, -33],
    [71, -26],
    [79, -25],
    [89, -30],
    [100, -31],
    [105, -26],
  ],
  [
    [66, -31],
    [70, -18],
    [82, -8],
    [96, -4],
    [108, -4],
    [123, -4],
    [135, -6],
    [141, -13],
    [151, -17],
    [158, -23],
    [156, -29],
    [149, -31],
    [147, -35],
    [142, -41],
    [144, -51],
    [145, -60],
    [146, -65],
    [150, -65],
  ],
  [
    [132, -5],
    [126, -15],
    [126, -27],
    [132, -30],
    [143, -31],
    [147, -35],
  ],
  [
    [85, -52],
    [96, -50],
    [102, -47],
    [103, -42],
    [103, -32],
  ],
]
export const plots: {
  style: 'city' | 'depot' | 'diner' | 'gas' | 'works' | 'garage'
  rect: Rect
  h: number
}[] = [
  { style: 'depot', rect: [22, 37, 10, 18], h: 12.4 },
  { style: 'garage', rect: [23, 29, -16, -10], h: 9.8 },
  { style: 'city', rect: [72, 81, -40, -32], h: 15.2 },
  { style: 'city', rect: [94, 100, -45, -35], h: 19.5 },
  { style: 'city', rect: [84, 91, -19, -12], h: 16.3 },
  { style: 'city', rect: [95, 103, -25, -14], h: 17.1 },
  { style: 'city', rect: [71, 79, -51, -45], h: 11.9 },
  { style: 'city', rect: [56, 63, -29, -22], h: 13.4 },
  { style: 'city', rect: [58, 66, -50, -44], h: 11.3 },
  { style: 'city', rect: [83, 87, -42, -35], h: 10.6 },
  { style: 'garage', rect: [74, 80, 5, 10], h: 10.8 },
  { style: 'garage', rect: [6, 16, -7, -3], h: 9.9 },
  { style: 'works', rect: [156, 166, -10, -2], h: 13.9 },
  { style: 'diner', rect: [-1, 15, -82, -73], h: 9.7 },
  { style: 'gas', rect: [25, 37, -82, -77], h: 9.6 },
  { style: 'works', rect: [131, 149, 2, 16], h: 20.7 },
  { style: 'works', rect: [112, 121, 5, 13], h: 15.6 },
  { style: 'garage', rect: [157, 171, -54, -46], h: 10.2 },
]
export const ridges: Rect[] = [
  [-34, -22, -55, -9],
  [-14, 20, -55, -9],
  [20, 25, -55, -18],
  [25, 30, -21, -18],
  [38, 48, -21, -18],
  [25, 48, -55, -52],
  [46, 50, -62, -54],
  [46, 50, -88, -70],
  [50, 62, -88, -75],
  [62, 84, -88, -69],
  [84, 106, -88, -66],
  [106, 110, -88, -63],
  [106, 110, -55, -8],
  [106, 110, 0, 22],
  [110, 121, -37, -33],
  [121, 143, -37, -33],
  [151, 180, -37, -33],
  [-34, -25, -88, -55],
  [-25, -8, -88, -75],
  [69, 95, 11, 22],
  [95, 106, 14, 22],
  [155, 180, 4, 22],
  [170, 180, -22, 4],
  [167, 180, -33, -22],
  [-34, -24, -9, -4],
  [-34, -24, 4, 22],
  [-24, 9, 10, 22],
  [9, 20, 14, 22],
]
export const river: Rect[] = [
  [48, 69, 4, 22],
  [48, 69, -17, -4],
  [48, 61, -22, -17],
  [48, 55, -32, -22],
]
export const fieldBeds: Rect[] = [
  [131, 139, -31, -17],
  [140, 146, -30, -20],
  [147, 151, -27, -22],
  [153, 164, -43, -39],
]
export const wrecks: XY[] = [
  [17, 7],
  [42, -12],
  [4, -61],
  [20, -75],
  [62, -58],
  [81, 1],
  [68, -41],
  [93, -8],
  [81, -44],
  [116, -9],
  [125, -54],
  [171, -62],
]
export const tanks: Rect[] = [
  [113, 117, -19, -15],
  [118, 122, -19, -15],
  [111, 115, -27, -23],
  [117, 121, -27, -23],
]
export const pumps: Rect[] = [
  [24.5, 26.5, -72.6, -71.7],
  [33.5, 35.5, -72.6, -71.7],
]
export const farmOffset: XY = [27, -65]
export const barnWalls: Rect[] = [
  [148, 162, -72.16, -71.45],
  [148, 162, -58.55, -57.84],
  ...[147.72, 161.55].flatMap(
    (x) =>
      [
        [x, x + 0.73, -72, -68],
        [x, x + 0.73, -62, -58],
      ] as Rect[],
  ),
]
export const barnCargo: Rect[] = [
  ...[-71.55, -58.93].flatMap((z) =>
    Array.from({ length: 8 }, (_, i): Rect => [148 + i * 1.79, 148.92 + i * 1.79, z, z + 0.5]),
  ),
  [137, 140.14, -60, -57.04],
  [133, 139.28, -48, -45.04],
  [162, 166.71, -80, -77.04],
]
export const servicePoles: XY[] = [
  [28, 7],
  [28, -7],
  [6, 7],
  [-7, 6],
  [-11, -70],
  [16, -71],
  [39, -70],
  [55, -71],
  [66, -63],
  [85, -61],
  [100, -63],
  [116, -65],
  [129, -68],
  [138, -71],
  [161, -51],
]
// Service props live beside the roads. Their compact collision footprint is
// independent of model detail, material and loading state.
export const fixtures = {
  ammo: solid([10.8, 13.2, -72.94, -71.38], 1.66),
  generator: solid([113.7, 116.3, -1.73, 0.45], 2.17),
  forge: solid([120, 123.4, -1.44, 1.64], 3.9),
  fence: solid([124.8, 126.2, -8.56, -7.12], 2.8),
  bell: solid([140.8, 143.3, -59.65, -58.25], 3.9),
}
export const staticWalls: Solid[] = [
  ...shrineBlocks(false),
  ...Object.values(fixtures),
  ...plots.map((o) => solid(o.rect, o.h)),
  ...wrecks.map(([x, z]) => solid([x - 1.08, x + 1.08, z - 2.06, z + 2.06], 1.54)),
  ...ridges.map((r) => solid(r, ridgeHeight(r))),
  ...river.map((r) => solid(r, 1.1)),
  ...barnWalls.map((r) => solid(r, barnEaves)),
  ...barnCargo.map((r) => solid(r, 1.44)),
  ...tanks.map((r) => solid(r, 5.2)),
  ...pumps.map((r) => solid(r, 2.1)),
  ...servicePoles.map(([x, z]) => solid([x - 0.14, x + 0.14, z - 0.14, z + 0.14], 8)),
  solid([46.78, 49.12, -18, -4], screenHeight),
  solid([46.78, 49.12, 4, 22], screenHeight),
  solid([37, 45, 5, 7.7], 3.2),
  solid([38.92, 41.08, -5.06, -0.93], 1.54),
  solid([35.33, 36.67, 1.68, 3.02], 2.42),
  solid([71.33, 72.67, 3.13, 4.47], 2.42),
  solid([141, 144, -74, -71], 11),
  solid([151, 156, -51, -46], 11),
  solid([146, 159, -88, -81], 9.6),
  ...[
    [-35, -34, -89, 23],
    [180, 181, -89, 23],
    [-34, 180, 22, 23],
    [-34, 180, -89, -88],
  ].map((r) => solid(r as Rect, 4)),
]
const layouts = new Map<number, Solid[]>()
export function valleyWalls(mask: number) {
  let list = layouts.get(mask)
  if (!list) {
    list = [...staticWalls, ...doors.filter((d) => !(mask & d.bit))]
    if (mask & coachBit) list.push(...coachWalls)
    else list.push(solid([-34, -24, -4, 4], 7))
    layouts.set(mask, list)
  }
  return list
}
export function district(x: number, worldZ: number) {
  const z = worldZ - platform
  if (x < -150) {
    const u = x - frostX
    if (u >= -31 && z >= -31) return 'FROSTWACHT'
    if (u >= -31) return 'EISHAFEN'
    if (u >= -84) return z > -41 ? 'TANNMARKT' : 'GLUTHÜTTE'
    if (u >= -100) return z > -41 ? 'KRONENBRÜCKE' : 'KETTENSTEG'
    return z > -41 ? 'MONDKLOSTER' : 'WINDMÜHLE'
  }
  if (x > 108) return z < -35 ? 'WINDHOF' : z < -13 && x > 127 ? 'MAISFELD' : 'KRAFTWERK'
  if (x < 48 && z < -54) return x < 19 ? 'DINER' : 'TANKSTELLE'
  if (x < -14 && z < -9) return 'WALDTUNNEL'
  if (x < 48 && z > -19) return 'BUSDEPOT'
  if (x < 69 && Math.abs(z) < 4.1) return 'HOLZBRÜCKE'
  return x < 67 ? 'UFERSTRASSE' : 'ASCHENSTADT'
}

export const frostX = -260
export const stopX = -16
export const coachBit = 128
export const coachWalls = [
  solid([-21.1, -20.8, -1.8, 1.8], 3),
  ...[-1, 1].map((side) => solid([-21, -11, side * 1.25 - 0.52, side * 1.25 + 0.52], 3)),
]
export const fortBuildings: Solid[] = [
  solid([-10, 10, 20, 30], 14),
  solid([-30, -20, -16, 16], 10),
  solid([20, 30, 9, 24], 12),
  solid([-21, -9, -30, -20], 12),
  solid([7, 20, -30, -21], 9),
  ...[-16, 16].flatMap((x) => [-15, 15].map((z) => solid([x - 2, x + 2, z - 2, z + 2], 16))),
].map((b) => ({ ...b, x: b.x + frostX }))
export const winterBounds = { west: -178, east: 30, south: -84, north: 26 }
function winter(r: Rect, h: number) {
  const b = solid(r, h)
  b.x += frostX
  return b
}
export const fortBattlements = [
  winter([-32, -30, -32, -26], 9),
  winter([-32, -30, -18, 28], 9),
  winter([30, 32, -32, 28], 9),
  winter([-32, 32, 26, 28], 9),
  winter([-32, -6, -32, -30], 9),
  winter([4, 32, -32, -30], 9),
]
export const winterRoads: XY[][] = [
  [
    [-8, -17],
    [-23, -18],
    [-28, -22],
    [-47, -22],
    [-61, -17],
    [-78, -20],
    [-108, -20],
    [-131, -14],
    [-151, -20],
    [-163, -30],
    [-163, -60],
    [-143, -67],
    [-113, -67],
    [-77, -67],
    [-59, -61],
    [-38, -65],
    [-1, -65],
    [16, -58],
  ],
  [
    [-1, -14],
    [-1, -65],
  ],
  [
    [-61, -17],
    [-61, -42],
    [-59, -61],
  ],
  [
    [-131, -14],
    [-131, -40],
    [-143, -67],
  ],
  [
    [-47, -22],
    [-48, 8],
    [-75, 8],
    [-78, -20],
  ],
  [
    [-108, -20],
    [-109, 8],
    [-151, 8],
    [-151, -20],
  ],
]
export const winterPlaces: [string, number, number][] = [
  ['FROSTWACHT', 0, 20],
  ['TANNMARKT', -60, 18],
  ['MONDKLOSTER', -130, 20],
  ['WINDMÜHLE', -141, -79],
  ['GLUTHÜTTE', -55, -78],
  ['EISHAFEN', 1, -79],
]
export const winterHouses = [
  winter([-57, -41, 13, 23], 7),
  winter([-79, -66, 13, 22], 5),
  winter([-73, -57, -9, 3], 6),
  winter([-45, -35, -13, 1], 7),
  winter([-79, -68, -39, -28], 7),
  winter([-54, -38, -41, -30], 5),
  winter([-146, -117, 12, 24], 13),
  winter([-148, -139, -9, 3], 15),
  winter([-124, -115, -9, 3], 15),
  winter([-174, -157, -14, 5], 8),
  winter([-124, -105, -39, -28], 8),
  winter([-156, -139, -37, -27], 6),
  winter([-158, -146, -56, -44], 9),
  winter([-131, -112, -61, -50], 6),
  winter([-133, -115, -83, -73], 5),
  winter([-81, -68, -59, -47], 9),
  winter([-53, -35, -57, -46], 8),
  winter([-68, -49, -83, -72], 5),
  winter([-28, -12, -55, -42], 6),
  winter([9, 24, -50, -38], 7),
  winter([10, 26, -79, -66], 6),
]
export const winterRocks = [
  winter([-99, -85, -84, -72], 8),
  winter([-99, -85, -62, -25], 9),
  winter([-99, -85, -15, 26], 11),
  winter([-174, -141, -43, -39], 9),
  winter([-124, -102, -47, -43], 7),
  winter([-84, -68, -45, -41], 8),
  winter([-32, -28, -57, -30], 8),
  winter([-33, -29, -84, -72], 7),
  winter([-177, -170, -76, -48], 8),
]
export const winterStations = {
  shotgun: winter([-9, -7, -13, -11], 2.7),
  ammo: winter([-54, -52, -15, -13], 2),
  generator: winter([-76, -74, -64, -62], 3),
  forge: winter([-48, -46, -62, -60], 3),
  heart: winter([-138, -136, -5, -3], 3),
}
export const fortArchitecture = [
  ...fortBuildings,
  ...fortBattlements,
  ...[-10, -3, 4, 11].map((z) => solid([frostX - 14, frostX - 12, z - 1, z + 1], 6)),
  solid([frostX + 19, frostX + 23, -12, -8], 3),
  solid([frostX + 6, frostX + 10, 6, 9], 2),
]
// Footprints and visuals use the same local centres. Keep the two bridge decks clear.
const propSizes = {
  stall: [2.15, 1, 3.2],
  cart: [1.85, 1, 1.8],
  pyre: [0.74, 0.74, 1.4],
  cargo: [1.55, 0.72, 1.92],
  timber: [1.85, 0.78, 1.44],
  grave: [0.61, 0.44, 1.96],
  pine: [0.64, 0.64, 5.6],
} as const
function place(kind: keyof typeof propSizes, ...locations: XY[]) {
  const [hx, hz, height] = propSizes[kind]
  return locations.map(([x, z]) => ({ kind, x: frostX + x, z: platform + z, hx, hz, height }))
}
export const winterProps = [
  ...place('stall', [-68, -10.7], [-59, -10.7], [-42, -15], [-53, 11], [-23, -57], [12, -52]),
  ...place(
    'cart',
    [9, -6],
    [-24, -27.8],
    [-40, -27],
    [-76, -14],
    [-111, -25],
    [-138, -60],
    [-53, -59],
    [8, -61],
  ),
  ...place(
    'pyre',
    [-7, 17],
    [7, 17],
    [-27, -17],
    [-35, -26],
    [-64, -24],
    [-81, -24],
    [-103, -16],
    [-137, 8],
    [-125, 8],
    [-66, -58],
    [-57, -53],
    [-39, -61],
    [-21, -71],
  ),
  ...place(
    'cargo',
    [17, 7],
    [-17, -11],
    [-49, -27],
    [-70, 10.6],
    [-119, -26],
    [-148, -59],
    [-120, -63],
    [-78, -61],
    [-39, -59],
    [-24, -74],
    [-9, -78],
    [14, -64],
    [22, -53],
  ),
  ...place(
    'timber',
    [-25, 18],
    [-71, -26],
    [-43, 3],
    [-111, -42],
    [-142, -50],
    [-119, -71],
    [-71, -46],
    [-40, -44],
    [-14, -57],
  ),
  ...place(
    'grave',
    [-144, -12],
    [-141, -12],
    [-138, -12],
    [-123, -12],
    [-120, -12],
    [-117, -12],
    [-153, 1],
    [-153, -3],
    [-153, -7],
  ),
  ...place(
    'pine',
    [-18, 21],
    [14, 20],
    [-36, 6],
    [-80, 1],
    [-66, -34],
    [-81, -46],
    [-108, -6],
    [-153, 14],
    [-161, -23],
    [-135, -32],
    [-164, -73],
    [-136, -69],
    [-71, -80],
    [-22, -37],
    [6, -46],
    [27, -61],
  ),
]
export const fortWalls = [
  ...winterProps,
  winter([-18, -14, -81, -75], 2),
  ...fortArchitecture,
  ...winterHouses,
  ...winterRocks,
  ...Object.values(winterStations),
  ...shrineBlocks(true),
]
