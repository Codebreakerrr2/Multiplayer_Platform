import { BODY, clear, distance, walkable, type Player, type Point, type Enemy } from '../shared/game'
import { doors, staticWalls, fortWalls } from '../shared/valley'

// Static visibility is shared. Each edge stores the doors it crosses, while
// distances and the door mask belong to a room and can never leak between games.
const nodes: Point[] = []
for (const box of [...staticWalls, ...doors, ...fortWalls]) {
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const p = { x: box.x + i * (box.hx + BODY + 0.045), z: box.z + j * (box.hz + BODY + 0.045) }
      if (walkable(p) && nodes.every((n) => distance(n, p) > 0.02)) nodes.push(p)
    }
}
const edges = nodes.map(() => [] as { to: number; length: number; bits: number }[])
for (let i = 0; i < nodes.length; i++)
  for (let j = 0; j < i; j++) {
    const a = nodes[i],
      b = nodes[j]
    if (a.x < -150 !== b.x < -150 || !clear(a, b, BODY - 0.0001)) continue
    let bits = 0
    for (const d of doors) {
      const u = d.alongX ? 'x' : 'z',
        v = d.alongX ? 'z' : 'x'
      const start = a[u] - d[u],
        delta = b[u] - a[u]
      if (Math.abs(delta) < 0.00001) {
        if (Math.abs(start) > 0.18 + BODY) continue
      }
      const t = delta ? Math.max(0, Math.min(1, -start / delta)) : 0
      if (Math.abs(start + delta * t) <= 0.18 + BODY && Math.abs(a[v] + (b[v] - a[v]) * t - d[v]) <= 4 + BODY)
        bits |= d.bit
    }
    const length = distance(a, b)
    edges[i].push({ to: j, length, bits })
    edges[j].push({ to: i, length, bits })
  }
export class ValleyRoutes {
  private cost = new Float64Array(nodes.length)
  private done = new Uint8Array(nodes.length)
  update(players: Player[]) {
    const mask = players[0]?.passages ?? 0
    this.done.fill(0)
    this.cost.fill(Infinity)
    for (const p of players)
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i]
        if (p.x < -150 === n.x < -150 && clear(p, n, BODY - 0.0001))
          this.cost[i] = Math.min(this.cost[i], distance(n, p))
      }
    for (;;) {
      let best = Infinity,
        index = -1
      for (let i = 0; i < nodes.length; i++)
        if (!this.done[i] && this.cost[i] < best) {
          best = this.cost[i]
          index = i
        }
      if (index < 0) return
      this.done[index] = 1
      for (const e of edges[index])
        if (!(e.bits & ~mask) && best + e.length < this.cost[e.to]) this.cost[e.to] = best + e.length
    }
  }
  next(e: Enemy) {
    let best = Infinity,
      next: Point | undefined
    for (let i = 0; i < nodes.length; i++) {
      if (this.cost[i] >= best) continue
      const d = distance(e, nodes[i])
      if (d > 0.001 && d + this.cost[i] < best && clear(e, nodes[i], BODY - 0.0001)) {
        best = d + this.cost[i]
        next = nodes[i]
      }
    }
    return next
  }
}
