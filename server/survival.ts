import {
  HZ,
  atRest,
  clear,
  groundAt,
  walkable,
  distance,
  type Player,
  type Enemy,
  type Snapshot,
} from '../shared/game'
import {
  offers,
  gateX,
  openingTicks,
  available,
  nearby,
  rewards,
  waves,
  type Offer,
} from '../shared/survival'
import type { CrewRole } from '../shared/crew'
import { GATES } from '../shared/level'

function credit(p: Player, amount: number) {
  const w = p.wallet!
  w.marks += amount
  w.earned += amount
}

export function buy(s: Snapshot, p: Player, id: Offer) {
  const run = s.run,
    w = p.wallet
  if (!run || !w || !p.hp || !Object.hasOwn(offers, id) || !available(run, p, id) || !nearby(p, id)) return
  const item = offers[id]
  if (w.marks < item.price || p.y > 1.3 || (id === 'heart' && p.gateLocked)) return
  w.marks -= item.price
  if (id === 'gate') run.opened = s.tick
  else if (id === 'heart') {
    w.heart = true
    p.hp = 150
  } else {
    w.gun = p.weapon = id
    p.reload = p.combo = 0
  }
}

export function payKill(s: Snapshot, e: Enemy, owner: string, helpers: Set<string>, head: boolean) {
  const value = rewards[e.kind]
  for (const p of s.players) {
    if (p.id === owner) credit(p, value + (head ? 35 : 0))
    else if (helpers.has(p.id)) credit(p, Math.round(value * 0.6))
  }
}

type Spawn = (x: number, z: number, kind: CrewRole) => void
export function beginRun(s: Snapshot, spawn: Spawn) {
  s.run = { wave: 1, started: s.tick, nextWave: 0, opened: 0 }
  s.players.forEach((p, i) => {
    // No ammunition shop in this run. The station supplies one stock for all five waves.
    p.ammo.shotgun.reserve = 35
    Object.assign(p, atRest(32, -i * 1.6), {
      yaw: Math.PI / 2,
      pitch: 0.043,
      gateLocked: true,
      wallet: { marks: 0, earned: 0, gun: 'pistol', heart: false },
    })
  })
  launch(s, spawn)
}

function launch(s: Snapshot, spawn: Spawn) {
  const run = s.run!
  const party = s.players.filter((p) => p.hp)
  const roles = [...waves[run.wave - 1]]
  if (!s.solo) roles.push('driver', 'driver', run.wave > 1 ? 'runner' : 'driver')
  const placed: { x: number; z: number }[] = []
  for (const [i, kind] of roles.entries()) {
    const p = party[i % party.length]
    // Approach in groups from the front and flanks, avoiding terraces and locked districts.
    const heading = p.yaw + (run.wave === 1 ? 0 : (((run.wave - 1) % 3) - 1) * 0.52)
    const offset = ((i % 5) - 2) * 0.24 + (i >= 5 ? (run.wave === 1 ? 0.18 : i >= 10 ? -1.45 : 1.55) : 0)
    const candidates = Array.from({ length: 48 }, (_, k) => {
      const a = heading + offset + k * 2.39996
      const r = (kind === 'hammerBoss' ? 15 : 9) + (i % 3) * 1.3 + Math.floor(i / 5) * 2 + (k % 4)
      return { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }
    })
    const safe = (q: { x: number; z: number }) =>
      (!p.gateLocked || q.x < gateX - 1) &&
      walkable(q, 0.82) &&
      party.every((other) => distance(q, other) > 6) &&
      placed.every((other) => distance(q, other) > 1.3)
    const q =
      candidates.find((q) => safe(q) && groundAt(q.x, q.z) === 0 && clear(q, p, 0.35)) ??
      candidates.find(safe) ??
      GATES.map(([x, z]) => ({ x, z })).find(safe)
    if (q) {
      spawn(q.x, q.z, kind)
      placed.push(q)
    }
  }
}

export function updateRun(s: Snapshot, spawn: Spawn) {
  const run = s.run!
  if (run.opened && s.tick - run.opened >= openingTicks) for (const p of s.players) p.gateLocked = false
  if (run.nextWave) {
    if (s.tick >= run.nextWave) {
      run.nextWave = 0
      run.wave++
      launch(s, spawn)
    }
    return
  }
  if (s.enemies.length) return
  s.acid = []
  s.cores = []
  for (const p of s.players) {
    credit(p, 350 + 50 * run.wave)
    if (p.hp) p.hp = Math.min(p.wallet!.heart ? 150 : 100, p.hp + 25)
  }
  if (run.wave === waves.length) s.phase = 'won'
  else run.nextWave = s.tick + 10 * HZ
}
