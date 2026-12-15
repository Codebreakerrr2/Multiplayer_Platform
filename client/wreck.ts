import type { Scenery } from './scenery'
import { isViolet } from './art'

// Hull coordinates in metres, from bow to stern, up from the waterline and
// across the beam. The list exposes the top decks to the quay.
type V = [number, number, number]
type Station = [number, number]
// The only self-lit parts are the trapped fires and the mast light.
const ink = 0x141216,
  coal = isViolet ? 0x302831 : 0x2d2627
const steel = isViolet ? 0x544d57 : 0x514b48,
  hull = isViolet ? 0x453944 : 0x423734
const iron = isViolet ? 0x756774 : 0x766963,
  edge = 0x9b9186,
  ivory = 0xc3b69e,
  salt = 0xe7d5b4
const rust = 0x783520,
  redLead = 0xa6462d,
  flare = 0xff9239,
  ember = 0xffb051
const roll = 0.47,
  pitch = 0.225,
  yaw = 0.17
const rc = Math.cos(roll),
  rs = Math.sin(roll),
  pc = Math.cos(pitch),
  ps = Math.sin(pitch)
const yc = Math.cos(yaw),
  ys = Math.sin(yaw)
function world([u, h, w]: V): V {
  const height = h * rc - w * rs,
    width = w * rc + h * rs
  const length = u * pc + height * ps
  return [-30.7 + width * yc - length * ys, height * pc - u * ps - 0.45, -4 + length * yc + width * ys]
}

export function wreck(g: Scenery) {
  const plate = (color: number, vertices: V[], light = 1) => g.face(color, vertices.map(world), light)
  const beam = (a: V, b: V, size: number, paint = steel) => g.beam(world(a), world(b), size, paint)
  function cable(a: V, b: V, sag: number, size = 0.045, color = ink) {
    let last = a
    for (let i = 1; i <= 6; i++) {
      const t = i / 6
      const next: V = [
        a[0] + t * (b[0] - a[0]),
        a[1] + t * (b[1] - a[1]) - 4 * sag * t * (1 - t),
        a[2] + t * (b[2] - a[2]),
      ]
      beam(last, next, size, color)
      last = next
    }
  }

  // Join two waterlines, matching their vertices so every panel has its own
  // painted value. Tapering and the hard chines give the bow its shape.
  function skin(a: V[], b: V[], color: number, brightness = 1, missing = -1) {
    for (let i = 0; i < a.length; i++) {
      if (i === missing) continue
      const j = (i + 1) % a.length
      const dx = a[j][0] - a[i][0],
        dz = a[j][2] - a[i][2]
      const tone = 0.86 + (0.16 * dx - 0.18 * dz) / Math.max(0.001, Math.hypot(dx, dz))
      plate(color, [a[i], a[j], b[j], b[i]], tone * brightness)
    }
  }
  function slab(plan: Station[], y: number, height: number, trim: number, surface: number) {
    const bottom: V[] = plan.map(([u, w]) => [u, y, w])
    const top: V[] = plan.map(([u, w]) => [u, y + height, w])
    skin(bottom, top, trim)
    plate(ink, bottom)
    plate(surface, top)
  }
  function mirrored(side: Station[]): Station[] {
    return [
      ...side,
      ...side
        .slice()
        .reverse()
        .map(([u, w]): Station => [u, -w]),
    ]
  }
  function ring(u: number, h: number, w: number, r: number, stretch = 1): V[] {
    return Array.from({ length: 10 }, (_, i) => [
      u - Math.cos((i * Math.PI) / 5) * r * stretch,
      h,
      w + Math.sin((i * Math.PI) / 5) * r,
    ])
  }

  const stations = mirrored([
    [-14, 0.09],
    [-13.2, 1.56],
    [-11.3, 3.04],
    [-9.2, 3.83],
    [-6.3, 4.14],
    [3.6, 4.14],
    [8.6, 4],
    [11.3, 3.66],
    [12.35, 2.85],
  ])
  const line = (h: number, scale = 1, rake = 0): V[] =>
    stations.map(([u, w]) => [u + rake * Math.max(0, (-u - 8) / 6), h, w * scale])
  const deck = line(4.05)
  const belt = line(2.6, 0.982, 0.56)
  skin(line(-4, 0.39, 4.6), line(-0.35, 0.86, 2.1), rust)
  const lower = line(-0.35, 0.86, 2.1),
    stripe = line(2.82, 0.991, 0.48),
    lip = line(3.84, 1, 0.08)
  // The collision ripped one whole bay out of the side of the hull.
  const breach = 3
  skin(lower, belt, hull, 1, breach)
  skin(belt, stripe, redLead, 1, breach)
  skin(stripe, lip, ivory, 1, breach)
  skin(lip, deck, ink, 1, breach)
  plate(steel, deck)

  // Follow the flared hull instead of using a flat decal for the portholes.
  for (let i = 1; i <= 5; i++) {
    const side = (t: number, h: number, pad = 0.026): V => {
      const [a, b] =
        h < 2.6 ? [lower, belt] : h < 2.82 ? [belt, stripe] : h < 3.84 ? [stripe, lip] : [lip, deck]
      const y = (h - a[i][1]) / (b[i][1] - a[i][1])
      const at = (j: number) =>
        (1 - y) * (a[i][j] * (1 - t) + a[i + 1][j] * t) + y * (b[i][j] * (1 - t) + b[i + 1][j] * t)
      return [at(0) - pad * 0.6, h, at(2) + pad]
    }
    const span = Math.hypot(lip[i + 1][0] - lip[i][0], lip[i + 1][2] - lip[i][2])
    if (i === breach) {
      // Height, left and right cut edges, depth of the folded steel lip.
      const cuts = [
        [-0.35, 0.17, 0.25, 0],
        [0.75, 0.28, 0.59, 0.22],
        [0.96, 0.14, 0.56, 0.14],
        [1.81, 0.22, 0.93, 0.61],
        [2.26, 0.11, 0.73, 0.11],
        [2.6, 0.33, 0.79, 0.51],
        [2.82, 0.38, 0.9, 0.42],
        [3.23, 0.16, 0.7, 0.74],
        [3.64, 0.34, 0.82, 0.16],
        [3.84, 0.32, 0.58, 0.36],
        [4.05, 0.41, 0.69, 0.19],
      ]
      const back = (t: number, h: number) => side(t, h, -1.05)
      plate(ink, [back(-0.1, -0.38), back(1.08, -0.38), back(1.08, 4.05), back(-0.1, 4.05)])
      plate(rust, [
        side(0.41, 2.52, -0.96),
        side(0.92, 2.52, -0.96),
        side(0.88, 3.54, -0.96),
        side(0.41, 3.74, -0.96),
      ])
      for (let n = 1; n < cuts.length; n++) {
        const [h, a, b, d] = cuts[n - 1],
          [top, l, r, fold] = cuts[n]
        const paint = h < 2.6 ? hull : h < 2.82 ? rust : h < 3.84 ? edge : coal
        const p = side(a, h, d),
          q = side(l, top, fold),
          x = side(b, h, d * 0.47),
          y = side(r, top, fold * 0.47)
        plate(paint, [side(0, h, 0), p, q, side(0, top, 0)], 0.82)
        plate(paint, [x, side(1, h, 0), side(1, top, 0), y])
        plate(n % 3 === 0 ? rust : coal, [p, side(a, h, -1), side(l, top, -1), q])
        plate(n % 2 ? steel : coal, [x, y, side(r, top, -1), side(b, h, -1)])
        beam(p, q, 0.064, n % 3 ? edge : rust)
        beam(x, y, 0.049, iron)
      }
      beam(side(0.48, 0.62, -0.52), side(0.68, 4.09, -0.52), 0.19, iron)
      beam(side(0.32, 1.81, -0.32), side(0.57, 3.89, -0.61), 0.18, steel)
      beam(side(0.13, 2.04, -0.11), side(0.92, 2.34, -0.16), 0.14, rust)
      beam(side(0.51, 3.2, -0.68), side(0.78, 3.27, -0.63), 0.072, flare)
      plate(edge, [side(0.11, 2.26, 0.11), side(0.33, 2.6, 0.51), side(0.16, 2.46, 0.75)])
      plate(rust, [side(0.11, 2.26, 0.11), side(0.16, 2.46, 0.75), side(0.18, 1.76, 0.61)])
      cable(side(0.38, 3.95, 0.2), side(0.23, 1.1, 0.63), 1.27, 0.063)
      continue
    }
    const count = Math.round(span / 1.26)
    for (let n = 0; n < count; n++) {
      const t = (n + 0.5) / count
      const port = (r: number, pad: number) =>
        Array.from({ length: 9 }, (_, k) => {
          const angle = (k * 2 * Math.PI) / 9
          return side(t + (Math.cos(angle) * r) / span, 3.33 + Math.sin(angle) * r, pad)
        })
      plate(iron, port(0.25, 0.035))
      plate(ink, port(0.199, 0.054))
      if (n === 0 && i === 2) plate(ember, port(0.123, 0.072))
      if ((n + i) % 2) {
        const trail = 0.17 / span,
          drop = 0.47 + ((n * 13 + i) % 7) * 0.21
        plate(rust, [side(t - trail, 3.16), side(t + 0.25 * trail, 3.19), side(t - trail * 0.71, 2.79)])
        plate(rust, [side(t - 0.72 * trail, 2.62), side(t, 2.62), side(t - 0.32 * trail, 2.6 - drop)])
      }
    }
    // Patches, riveted seams and the white fleet number on the bow.
    const seam = 0.025 + 0.064 / span
    plate(coal, [side(0.025, 2.6), side(0.025, 0.25), side(seam, 0.23), side(seam, 2.6)])
    for (let n = 0; n < 4; n++) {
      const h = 2.3 - 0.51 * n
      plate(edge, [side(seam, h, 0.046), side(seam + 0.056 / span, h, 0.046), side(seam, h - 0.093, 0.046)])
    }
    if (i === 2) {
      for (const [a, b, c, d] of [
        [0.12, 0.21, 0.9, 2.18],
        [0.36, 0.45, 0.9, 2.18],
        [0.21, 0.36, 0.9, 1.11],
        [0.21, 0.36, 1.96, 2.18],
        [0.54, 0.9, 1.96, 2.18],
      ]) {
        plate(ivory, [side(a, c, 0.068), side(b, c, 0.068), side(b, d, 0.068), side(a, d, 0.068)])
      }
      plate(ivory, [
        side(0.59, 0.9, 0.068),
        side(0.69, 0.9, 0.068),
        side(0.9, 1.96, 0.068),
        side(0.8, 1.96, 0.068),
      ])
    }
    // Rust blooms break across the joints in the original paintwork.
    for (let n = 0; n < span * 2.7; n++) {
      const f = (s: number) => 0.5 + 0.5 * Math.sin(i * 37.27 + n * 7.81 + s * 2.49)
      const t = 0.16 + 0.66 * f(1),
        h = n % 3 ? 3.81 - 0.93 * f(4) : 0.59 + 1.93 * f(5)
      const width = (0.036 + 0.22 * f(3)) / span,
        depth = 0.08 + 0.21 * f(6)
      const chip = (x: number, y: number) => side(t + width * x, h + depth * y, 0.092)
      const shade = n % 4 ? rust : coal
      plate(shade, [chip(-1, 0), chip(0.28, 0.13), chip(1, 0.02), chip(0.11, -0.52)])
      plate(shade, [chip(-0.73, -0.08), chip(0.12, -0.17), chip(-0.09, -1.5)])
      plate(iron, [chip(-0.84, 0.02), chip(-0.49, 0.33), chip(0.31, 0.14)])
    }
  }

  // High flared forecastle, fairleads, and a bent rail at the point of impact.
  for (const sign of [-1, 1]) {
    const rim: V[] = [
      [-14.25, 4.93, 0.11 * sign],
      [-13.34, 4.85, 1.61 * sign],
      [-11.44, 4.76, 3.11 * sign],
      [-9.22, 4.67, 3.84 * sign],
      [-8, 4.07, 4 * sign],
    ]
    for (let i = 1; i < rim.length; i++) {
      const a = rim[i - 1],
        b = rim[i]
      const foot = (v: V): V => [v[0] + 0.13, 4.03, v[2] * 0.986]
      plate(iron, [foot(a), foot(b), b, a], 1.22 - 0.08 * i)
      beam(a, b, 0.12, ivory)
      if (i < 4) {
        const c: V = [a[0], a[1] + 0.54, a[2]]
        beam(a, c, 0.065, steel)
        if (sign < 0 || i !== 2) beam(c, [b[0], b[1] + 0.54, b[2]], 0.075, ivory)
        else beam(c, [-12.21, 4.37, 2.8], 0.084, ivory)
      }
    }
  }
  const jack: V = [-13.84, 7.91, -0.29]
  beam([-12.9, 4, 0], jack, 0.17, ink)
  beam([-13.61, 7.24, -0.31], [-11.95, 6.74, 0.07], 0.095, steel)
  // Ragged pennant still hanging from the foremast.
  plate(rust, [jack, [-14.67, 7.71, -0.42], [-14.57, 7.4, -0.44], [-13.68, 7.31, -0.25]])
  plate(redLead, [
    [-14.67, 7.71, -0.42],
    [-15.46, 7.14, -0.19],
    [-14.57, 7.4, -0.44],
  ])
  plate(rust, [
    [-14.52, 7.42, -0.45],
    [-15.11, 6.81, -0.29],
    [-14.08, 7.34, -0.37],
  ])
  cable(jack, [-6.04, 10.98, 0], 1.05)
  cable([-13.1, 4.85, 1.6], [-11.28, 0.9, 4.6], 0.44, 0.095)
  cable([-11.28, 0.9, 4.6], [-10.6, -3.3, 5.1], 0.13, 0.09)
  for (const sign of [-1, 1]) {
    const u = -11.22,
      w = 0.98 * sign
    plate(ink, ring(u + 0.28, 4.066, w, 0.43, 1.8))
    skin(ring(u, 4.07, w, 0.4), ring(u, 4.64, w, 0.32), ink)
    skin(ring(u, 4.64, w, 0.43), ring(u, 4.77, w, 0.43), rust)
    plate(redLead, ring(u, 4.77, w, 0.43))
    plate(coal, ring(u, 4.79, w, 0.22))
    beam([u, 4.44, w], [-12.74, 4.55, sign * 1.73], 0.112, ink)
  }

  // Glazed sections follow each slanted edge of a deck. Missing panes open
  // onto a dark interior, with splinters catching the sky or emergency light.
  function cabin(plan: Station[], y: number, height: number, bridge = false) {
    const ring = (h: number, flare: number): V[] => plan.map(([u, w]) => [u, h, w + Math.sign(w) * flare])
    const sill = ring(y + (bridge ? 0.43 : 0.65), 0)
    const head = ring(y + height - 0.21, bridge ? 0.29 : 0)
    skin(ring(y, 0), sill, bridge ? iron : ivory)
    skin(head, ring(y + height, bridge ? 0.29 : 0), ink)
    for (let i = 0; i < sill.length; i++) {
      const j = (i + 1) % sill.length
      const a = sill[i],
        b = sill[j]
      const count = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) / (bridge ? 1.14 : 1.01)))
      function point(t: number, v: number): V {
        const lo = a[2] + t * (b[2] - a[2])
        const hi = head[i][2] + t * (head[j][2] - head[i][2])
        return [a[0] + t * (b[0] - a[0]), a[1] + v * (head[i][1] - a[1]), lo + (hi - lo) * v]
      }
      for (let n = 0; n < count; n++) {
        const k = (n * 13 + i * 7 + (bridge ? 2 : 5)) % 11
        const pane = (u: number, v: number) => point((u + n) / count, v)
        const jamb = bridge ? 0.09 : 0.16
        const lit = i === 1 && (bridge ? n === 2 : n === 2 || n === 3 || n === 10)
        const glass = lit ? redLead : k === 9 ? hull : ink
        plate(bridge && k < 6 ? steel : edge, [pane(0, 0), pane(jamb, 0), pane(jamb, 1), pane(0, 1)])
        const ll = pane(jamb, 0),
          lr = pane(1, 0),
          ur = pane(1, 1),
          ul = pane(jamb, 1)
        if (k === 0 || k === 3 || k === 6 || k === 9) {
          const chip = pane(k === 9 ? 0.77 : 0.61, k === 3 ? 0.49 : 0.12)
          const tooth = pane(k === 6 ? 0.24 : 0.44, k === 3 ? 0.56 : 0.69)
          plate(ink, [ll, lr, chip])
          plate(coal, [chip, lr, ur])
          plate(steel, [ul, tooth, ll])
          plate(ink, [tooth, chip, ll])
          plate(glass, [ur, chip, tooth], 1.32)
          plate(glass, [ur, tooth, ul], 1.09)
          beam(tooth, chip, 0.036, lit ? ember : iron)
          beam(chip, ur, 0.045, lit ? flare : steel)
        } else {
          const a = pane(jamb, 0.65),
            b = pane(1, 0.57)
          if (lit) {
            const c = pane(jamb, k === 6 ? 0.67 : 0.21),
              d = pane(1, k === 4 ? 0.33 : 0.11)
            plate(flare, [ll, lr, d, c])
            plate(rust, [c, d, b, a])
          } else plate(glass, [ll, lr, b, a])
          plate(steel, [a, b, ur, ul], 0.72)
        }
      }
    }
  }

  // Passenger lounge and the forward wheelhouse with cantilevered wings.
  const lounge = mirrored([
    [-10.18, 1.69],
    [-8.23, 3.2],
    [3.88, 3.2],
    [4.19, 2.84],
  ])
  const promenade = mirrored([
    [-10.56, 1.77],
    [-8.33, 3.6],
    [4.44, 3.6],
    [4.88, 3.02],
  ])
  cabin(lounge, 4.05, 2.26)
  slab(promenade, 6.31, 0.27, ivory, hull)
  const bridge = mirrored([
    [-8.68, 1.35],
    [-7.76, 3.18],
    [-3.97, 3.18],
    [-3.12, 2.06],
  ])
  cabin(bridge, 6.58, 2.12, true)
  const visor = mirrored([
    [-9.16, 1.52],
    [-7.93, 3.84],
    [-3.71, 3.84],
    [-2.78, 2.28],
  ])
  slab(visor, 8.7, 0.26, ivory, iron)
  // Salt-stained roof panels, radar dome and the mast's long contact shadow.
  plate(hull, [
    [-7.92, 8.97, -3.65],
    [-5.21, 8.97, -3.65],
    [-4.34, 8.97, 3.67],
    [-7.92, 8.97, 3.67],
  ])
  plate(steel, [
    [-6.65, 8.99, -1.08],
    [-5.95, 8.99, -1.14],
    [-4.1, 8.99, 2.22],
    [-4.67, 8.99, 2.19],
  ])
  for (const w of [-2.84, -1.43, 0, 1.43, 2.84]) {
    beam([-7.91, 8.99, w], [-3.51, 8.99, w], 0.049, hull)
  }
  const dome = (h: number, r: number) => ring(-4.42, h, 1.54, r)
  plate(hull, ring(-4.17, 8.987, 1.54, 0.8, 1.24))
  skin(dome(8.96, 0.68), dome(9.26, 0.59), ink)
  skin(dome(9.26, 0.59), dome(9.65, 0.61), edge)
  skin(dome(9.65, 0.61), dome(9.99, 0.39), ivory)
  plate(salt, dome(9.99, 0.39))
  for (const u of [-7.36, -6.23]) {
    slab(
      [
        [u, 1.83],
        [u + 0.83, 1.83],
        [u + 0.83, 2.78],
        [u, 2.78],
      ],
      9,
      0.125,
      hull,
      steel,
    )
    for (let n = 0; n < 4; n++)
      beam([u + 0.09, 9.15, 1.93 + n * 0.21], [u + 0.72, 9.15, 1.93 + n * 0.21], 0.082, edge)
  }
  // The wheelhouse has buckled around the snapped mast. Two roof sheets
  // lean away from the seam with their stiffeners still attached.
  plate(ink, [
    [-8.37, 9, -2.61],
    [-5.78, 9, -2.94],
    [-6.59, 9, 0.68],
    [-8.65, 9, 0.18],
  ])
  plate(steel, [
    [-8.51, 9, -1.03],
    [-9.85, 10.17, -2.43],
    [-8.31, 10.01, -2.31],
    [-7.89, 9, 0.21],
  ])
  plate(iron, [
    [-9.85, 10.17, -2.43],
    [-8.54, 10.5, -2.74],
    [-8.31, 10.01, -2.31],
  ])
  plate(coal, [
    [-7.82, 9, -1.48],
    [-8.29, 11.09, -2.81],
    [-6.94, 10.17, -2.31],
    [-6.42, 9, -0.04],
  ])
  plate(rust, [
    [-6.94, 10.17, -2.31],
    [-6.72, 10.54, -2.73],
    [-6.42, 9, -0.04],
  ])
  beam([-8.59, 9, -0.71], [-10.37, 10.31, -2.74], 0.11, edge)
  beam([-6.59, 9, -0.34], [-7.47, 11.68, -2.81], 0.14, ink)
  beam([-8.32, 11.01, -2.76], [-8.03, 9, -1.01], 0.08, rust)
  cable([-10.37, 10.31, -2.74], jack, 1.23, 0.063)
  cable([-7.47, 11.68, -2.81], [-6.04, 10.78, 1.24], 0.63, 0.042)
  beam([-7.71, 8.66, 3.4], [-6.46, 7.26, 3.57], 0.117, coal)
  beam([-6.46, 7.26, 3.57], [-5.93, 6.73, 3.89], 0.093, rust)
  beam([-7.42, 7.17, 3.34], [-6.64, 8.18, 3.51], 0.124, iron)
  plate(steel, [
    [-7.9, 8.95, 3.86],
    [-6.21, 8.98, 3.87],
    [-6.76, 8.37, 3.94],
  ])
  plate(rust, [
    [-6.21, 8.98, 3.87],
    [-5.87, 8.61, 3.9],
    [-6.76, 8.37, 3.94],
  ])
  // The ruined starboard doorway and torn roof plate below the bridge.
  plate(coal, [
    [-1.71, 4.07, 3.24],
    [-0.16, 4.07, 3.24],
    [0.21, 6.32, 3.24],
    [-1.83, 6.32, 3.24],
  ])
  plate(ink, [
    [-1.66, 4.07, 3.26],
    [-0.32, 4.07, 3.26],
    [-0.14, 5.9, 3.26],
    [-1.41, 6.27, 3.26],
  ])
  plate(redLead, [
    [-1.59, 4.12, 3.28],
    [-1.31, 4.12, 3.28],
    [-1.24, 5.49, 3.28],
    [-1.45, 5.83, 3.28],
  ])
  beam([-1.83, 6.33, 3.51], [-1.49, 5.38, 4.12], 0.16, rust)
  beam([-1.49, 5.38, 4.12], [-0.26, 4.35, 4.38], 0.133, ivory)
  plate(steel, [
    [-1.37, 6.33, 3.7],
    [0.19, 6.34, 3.69],
    [-0.48, 5.91, 4.34],
  ])
  plate(edge, [
    [-0.48, 5.91, 4.34],
    [0.19, 6.34, 3.69],
    [0.41, 5.18, 4.12],
  ])
  cable([-0.36, 5.95, 4.28], [0.29, 3.31, 4.8], 1.61, 0.083)
  // A deep diagonal gash below the boarding gate, with metal peeled outward.
  plate(ink, [
    [-0.92, 4.12, 4.27],
    [0.67, 4.12, 4.23],
    [-0.04, 3.24, 4.21],
    [-0.38, 3.01, 4.22],
  ])
  plate(ink, [
    [-0.53, 3.49, 4.21],
    [-0.1, 3.37, 4.22],
    [-0.88, 2.21, 4.18],
    [-1.03, 2.52, 4.18],
  ])
  plate(coal, [
    [-1.03, 2.53, 4.17],
    [-0.32, 2.26, 4.19],
    [-1.49, 0.28, 4.05],
  ])
  plate(rust, [
    [-1.74, 2.41, 4.16],
    [-1, 2.57, 4.17],
    [-1.12, 1.34, 4.47],
  ])
  plate(hull, [
    [-1.74, 2.41, 4.16],
    [-1.12, 1.34, 4.47],
    [-1.88, 1.91, 4.13],
  ])
  plate(edge, [
    [-0.1, 3.38, 4.23],
    [0.69, 4.13, 4.22],
    [0.87, 3.42, 4.94],
  ])
  beam([-0.03, 3.26, 4.29], [0.52, 3.13, 4.58], 0.117, rust)
  beam([0.52, 3.13, 4.58], [0.71, 2.64, 4.79], 0.087, edge)
  for (const sign of [1, -1]) {
    beam([-8.28, 6.42, 3.63 * sign], [4.4, 6.42, 3.63 * sign], 0.066, redLead)
    beam([-7.96, 8.99, 3.8 * sign], [-3.72, 8.99, 3.8 * sign], 0.082, salt)
    for (let i = 0; i < 10; i++) {
      const u = -8 + i * 1.28
      if (i !== 7) beam([u, 4, 3.83 * sign], [u, 4.9, 3.83 * sign], 0.076, ivory)
      if (i % 2 === 0) beam([u, 4.05, 3.81 * sign], [u + 0.25, 6.32, 3.49 * sign], 0.166, ivory)
    }
    for (const height of [4.51, 4.89]) {
      beam([-8, height, 3.83 * sign], [-0.31, height, 3.83 * sign], 0.069, edge)
      beam([-0.31, height, 3.83 * sign], [0.79, height - 0.35, 4.32 * sign], 0.069, steel)
      beam([1.62, height - 0.19, 4.17 * sign], [3.57, height, 3.83 * sign], 0.069, ivory)
    }
    for (let u = -2.64; u < 4.2; u += 1.36) beam([u, 6.58, 3.46 * sign], [u, 7.33, 3.46 * sign], 0.058, steel)
    beam([-2.64, 7.33, 3.46 * sign], [4.2, 7.33, 3.46 * sign], 0.076, salt)
  }

  // Canted oval stack, striped funnel livery and soot-black exhaust throats.
  plate(steel, ring(1.11, 6.59, 0.48, 1.61, 1.39))
  const stack = (h: number, scale = 1): V[] =>
    Array.from({ length: 12 }, (_, i) => {
      const theta = (i * Math.PI) / 6
      return [0.61 + 0.26 * (h - 6.58) - Math.cos(theta) * 1.59 * scale, h, Math.sin(theta) * 1.18 * scale]
    })
  skin(stack(6.57, 1.15), stack(7.23), coal)
  skin(stack(7.23), stack(8.97), redLead)
  skin(stack(8.97), stack(9.86), ivory)
  skin(stack(9.86), stack(10.17), redLead)
  // The torn cap exposes two exhaust throats. One rests against the ragged
  // shell. The other has sheared off above the flared collar.
  const collar = stack(10.17, 1.06)
  const teeth = [0.88, 1.42, 0.51, 0.24, 0.31, 0.83, 0.68, 0.46, 1.95, 1.14, 1.4, 0.72]
  const torn = collar.map(([u, h, w], i): V => [u + 0.28 * teeth[i], h + teeth[i], w * (1 + teeth[i] * 0.32)])
  skin(collar, torn, ink)
  plate(ink, stack(10.23))
  for (let i = 0; i < teeth.length; i++) {
    const tip = torn[i],
      next = torn[(i + 1) % teeth.length]
    beam(tip, next, 0.054, i % 3 ? steel : iron)
    if (teeth[i] > 1) beam(collar[i], tip, 0.12, coal)
  }
  for (const [u, h, rake] of [
    [0.78, 11.78, -0.46],
    [1.94, 10.98, 0.33],
  ]) {
    const vent = (y: number): V[] =>
      Array.from({ length: 8 }, (_, i) => [
        u + Math.cos((i * Math.PI) / 4) * 0.39 + rake * (y - 10.23),
        y,
        Math.sin((i * Math.PI) / 4) * 0.47,
      ])
    skin(vent(10.23), vent(h), coal)
    plate(ink, vent(h))
  }
  // Soot spreads under the rim, down the split in the casing and out onto
  // the roof. Each patch follows the facets of the curved sheet metal.
  const scorch = stack(10.19, 1.035),
    burns = stack(9.36, 1.06)
  for (const i of [1, 2, 3, 4]) {
    plate(coal, [scorch[i], scorch[i + 1], burns[i]], i === 3 ? 1 : 0.72)
    plate(hull, [scorch[i + 1], burns[i + 1], burns[i]], i % 2 ? 0.5 : 0.73)
  }
  const ash = stack(8.67, 1.053)
  plate(coal, [burns[1], burns[2], ash[2]])
  plate(steel, [burns[2], burns[3], ash[2]])
  plate(coal, [burns[3], burns[4], ash[4]])
  plate(ink, [
    [1.31, 7.44, 1.24],
    [1.62, 8.52, 1.25],
    [2.41, 9.92, 1.22],
    [2.03, 8.33, 1.24],
  ])
  plate(rust, [
    [1.31, 7.44, 1.24],
    [1.67, 8.43, 1.28],
    [2.37, 7.82, 1.74],
  ])
  beam([1.61, 8.43, 1.32], [2.63, 9.81, 1.54], 0.116, iron)
  beam(torn[3], [2.78, 10.54, 1.56], 0.129, rust)
  beam([2.78, 10.54, 1.56], [3.32, 9.91, 1.86], 0.1, ink)
  plate(coal, [
    [-1.88, 6.604, 0.43],
    [0.06, 6.604, 0.27],
    [0.51, 6.604, 1.55],
    [-1.09, 6.604, 2.42],
  ])
  plate(ink, [
    [-1.1, 6.617, 2.41],
    [-0.03, 6.617, 1.07],
    [-0.47, 6.617, 2.98],
  ])
  plate(iron, [
    [-1.29, 6.63, 1.19],
    [-0.19, 6.63, 1.83],
    [-1.94, 6.95, 2.46],
  ])
  // The surviving stroke of the original split-wave livery.
  for (const s of [1, -1]) {
    const logo = (u: number, h: number): V => [u, h, s * 1.21]
    plate(ivory, [logo(0.34, 7.77), logo(0.87, 8.48), logo(1.34, 8.48), logo(0.81, 7.77)])
    plate(edge, [logo(0.95, 7.77), logo(1.27, 8.21), logo(1.63, 8.07), logo(1.42, 7.77)])
  }

  // Mast broken at the second cross-tree. The upper spar hangs from a stay.
  const elbow: V = [-6.04, 10.98, 0],
    tip: V = [-9.36, 9.89, 2.77]
  beam([-6.45, 8.96, -0.72], elbow, 0.24, ivory)
  beam([-5.61, 8.96, 0.72], elbow, 0.23, edge)
  beam([-6.22, 8.96, 0], [-6.04, 11.38, 0.05], 0.22, steel)
  beam([-6.04, 10.75, -1.84], [-6.04, 10.75, 1.84], 0.16, ink)
  beam([-6.04, 10.83, -1.72], [-6.04, 10.83, 1.72], 0.074, ivory)
  beam([-6.04, 10.75, -1.83], [-6.04, 11.71, -1.83], 0.063, steel)
  beam([-6.04, 10.75, 1.71], [-6.04, 11.2, 1.71], 0.071, steel)
  beam([-6.04, 10.98, 0.11], [-7.62, 10.46, 1.44], 0.19, redLead)
  beam([-7.62, 10.46, 1.44], tip, 0.14, ivory)
  beam(tip, [-9.59, 9.82, 2.92], 0.17, ember)
  beam([-7.19, 10.71, -0.34], [-8.26, 10.21, 2.94], 0.1, coal)
  cable([-6.04, 11.66, -1.83], torn[10], 0.98, 0.073)
  cable([-6.04, 11.12, 1.71], tip, 0.54, 0.04)
  cable(tip, [-10.39, 6.54, 1.77], 0.51)
  for (const u of [-4.3, -4.08, -3.85])
    beam([u, 8.97, -1.91], [u, 10.2 - 0.53 * (u + 4.3), -1.91], 0.062, ink)
  plate(redLead, [
    [-7.85, 10.42, 1.69],
    [-8.47, 10.03, 2.69],
    [-8.76, 9.22, 2.46],
    [-8.12, 9.54, 1.51],
  ])
  plate(rust, [
    [-8.12, 9.54, 1.51],
    [-8.76, 9.22, 2.46],
    [-9.35, 8.99, 2.22],
    [-8.62, 9.12, 1.46],
  ])

  // Stern torn open between frames. Bright torn edges and a dark recess
  // separate the splintered exterior panels from exposed internal structure.
  slab(
    mirrored([
      [4.19, 2.68],
      [10.49, 2.68],
      [11.52, 1.9],
    ]),
    4.05,
    0.26,
    coal,
    ink,
  )
  for (const sign of [-1, 1]) {
    const frame = (u: number, h: number, bend = 0): V => [u, h, (3.12 + bend) * sign]
    beam(frame(4.09, 4.14), frame(5.47, 6.66, -0.48), 0.24, steel)
    beam(frame(4.45, 6.49), frame(6.42, 6.28, -0.38), 0.22, ivory)
    beam(frame(6.42, 6.28, -0.38), frame(7.36, 5.05, 0.54), 0.22, rust)
    beam(frame(6.83, 4.25), frame(7.13, 5.74, -0.45), 0.23, steel)
    beam(frame(7.55, 4.1), frame(8.89, 6.87, 1.24), 0.135, redLead)
    beam(frame(9.11, 4.12), frame(10.17, 5.9, -1.11), 0.18, ink)
    beam(frame(9.12, 4.05), frame(10.27, 5.71, 0.51), 0.21, edge)
    plate(edge, [frame(4, 4.07), frame(5.56, 4.19), frame(6.83, 4.96, 0.51), frame(4.52, 5.19)])
    plate(steel, [frame(4.19, 6.23), frame(6.65, 5.55, -0.34), frame(5.34, 6.49)])
    plate(ivory, [frame(7.09, 4.09), frame(9.55, 4.21), frame(8.46, 5.99, 0.91)])
    plate(steel, [frame(7.09, 4.09), frame(8.46, 5.99, 0.91), frame(7.37, 5.04, 0.43)])
    plate(rust, [frame(8.46, 5.99, 0.91), frame(9.54, 4.14), frame(10.39, 5.65, -0.42)])
    plate(hull, [frame(9.49, 4.16), frame(11.13, 4.06, -0.34), frame(10.39, 5.65, -0.42)])
  }
  beam([8.89, 6.87, -4.36], [9.69, 5.98, 0.59], 0.19, hull)
  plate(steel, [
    [5.19, 6.46, -3.19],
    [8.93, 6.87, -4.33],
    [8.54, 5.98, -1.91],
    [6.26, 5.41, -0.09],
  ])
  plate(hull, [
    [8.93, 6.87, -4.33],
    [9.96, 5.26, -3.17],
    [9.69, 5.98, 0.59],
    [8.54, 5.98, -1.91],
  ])
  cable([8.93, 6.87, -4.33], torn[9], 1.53, 0.074)
  cable([9.69, 5.98, 0.59], [11.98, 4.09, 2.6], 1.87, 0.083)
  beam([4.1, 4.52, -2.61], [4.63, 7.48, -3.49], 0.24, rust)
  beam([4.63, 7.48, -3.49], [5.16, 8.03, -4.48], 0.17, steel)
  beam([4.63, 7.48, -3.49], [5.19, 6.46, -3.19], 0.19, coal)
  plate(hull, [
    [4.63, 7.48, -3.49],
    [5.19, 6.46, -3.19],
    [4.32, 6.38, -3.46],
  ])
  cable([5.16, 8.03, -4.48], [6.26, 5.41, -0.09], 1.12, 0.071, rust)
  // A crushed loading ramp protrudes above the stern, with a snapped truss
  // and a hanging sheet marking the end of the silhouette.
  const brace: V = [7.28, 9.35, -4.84]
  beam([5.19, 6.46, -3.19], brace, 0.28, steel)
  beam([8.93, 6.87, -4.33], brace, 0.22, iron)
  beam(brace, [6.66, 10.11, -5.24], 0.13, coal)
  beam([6.38, 8.06, -4.12], [8.65, 7.35, -4.42], 0.18, rust)
  plate(steel, [
    [5.19, 6.46, -3.19],
    [6.38, 8.06, -4.12],
    [7.74, 7.69, -4.03],
  ])
  plate(rust, [brace, [8.65, 7.35, -4.42], [8.11, 7.58, -3.44]])
  cable(torn[8], brace, 1.63, 0.068)
  cable(brace, [8.54, 5.98, -1.91], 0.91, 0.067)

  // A lifeboat torn from one davit, still tethered at its bow.
  function lifeboat(h: number, scale: number): V[] {
    return mirrored([
      [-2.08, 0.12],
      [-1.42, 0.58],
      [1.37, 0.58],
      [1.95, 0.35],
    ]).map(([u, w]) => [2.83 + u * scale, 4.49 + h - 0.34 * u * scale, 4.88 + w * scale])
  }
  skin(lifeboat(-0.68, 0.64), lifeboat(-0.14, 1), rust)
  skin(lifeboat(-0.14, 1), lifeboat(0.23, 1.06), redLead, 1.23)
  skin(lifeboat(0.23, 1.06), lifeboat(0.37, 1), ivory)
  plate(ink, lifeboat(0.37, 1))
  for (const u of [-1, 0, 1])
    beam([2.83 + u, 4.86 - 0.34 * u, 4.31], [2.83 + u, 4.86 - 0.34 * u, 5.45], 0.17, ivory)
  beam([0.95, 6.55, 3.33], [0.95, 7.57, 4.39], 0.18, steel)
  beam([0.95, 7.57, 4.39], [0.95, 7.57, 4.93], 0.17, edge)
  beam([0.95, 7.57, 4.9], [1.23, 5.36, 4.9], 0.056, ink)
  cable([3.56, 6.58, 3.48], [4.39, 4.21, 5.05], 0.71, 0.062)
}
