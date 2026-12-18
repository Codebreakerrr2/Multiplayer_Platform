import { freshProgress } from '../shared/progression'
import { xpFor, waveXP, expireProgress } from './progression'
import { heal } from './loot'
import { onBoard, busX } from '../shared/coach'
import { allOpen, coachBit, frostX, district, roads, passages, doors, platform } from '../shared/valley'
import {
  HZ,
  atRest,
  clear,
  BODY,
  walkable,
  distance,
  type Player,
  type Enemy,
  type Snapshot,
} from '../shared/game'
import {
  offers,
  winterStation,
  isService,
  reserves,
  trialSeconds,
  trialReward,
  isDoor,
  openingTicks,
  available,
  nearby,
  budgets,
  rewards,
  waves,
  type Offer,
} from '../shared/survival'
import type { CrewRole } from '../shared/crew'

function credit(p: Player, amount: number) {
  const w = p.wallet!
  w.marks += amount
  w.earned += amount
}

export function buy(
  s: Snapshot,
  p: Player,
  id: Offer,
  summon?: (x: number, z: number, kind: CrewRole) => Enemy,
) {
  const run = s.run,
    w = p.wallet
  if (
    !run ||
    !w ||
    !p.hp ||
    !Object.hasOwn(offers, id) ||
    s.phase !== 'playing' ||
    p.progress?.draft ||
    !available(run, p, id, s.tick) ||
    !nearby(p, id)
  )
    return
  const item = offers[id]
  if (w.marks < item.price || p.y > 1.3) return
  if (isService(id)) {
    // No requests through walls, from another district, or from the back of a building.
    const fixture = p.x < -150 ? winterStation(id)! : offers[id]
    const d = distance(p, fixture)
    const edge = (u: number, v: number, r: number) => v + Math.max(-r - 0.01, Math.min(r + 0.01, u - v))
    if (
      d < 0.1 ||
      !walkable(p, 0) ||
      !clear(p, { x: edge(p.x, fixture.x, fixture.hx), z: edge(p.z, fixture.z, fixture.hz) })
    )
      return
    const gun = p.weapon
    switch (id) {
      case 'ammo':
        if (gun === 'katana') return
        p.ammo[gun].reserve = reserves[gun]
        w.refills = (w.refills ?? 0) + 1
        break
      case 'generator':
        run.powered = true
        break
      case 'forge':
        if (gun === 'katana') return
        ;(w.runes ??= {})[gun] = true
        break
      case 'fence':
        run.arc = { owner: p.id, start: s.tick }
        break
      case 'bell': {
        if (!summon || s.enemies.some((e) => e.kind === 'hammerBoss' && !e.storm)) return
        const spot = [
          [154, -65],
          [138, -65],
          [145, -68],
          [151, -65],
        ]
          .map(([x, z]) => ({ x, z: z + platform, passages: p.passages }))
          .find(
            (q) =>
              walkable(q, 0.85) &&
              s.players.every((other) => !other.hp || distance(q, other) > 5) &&
              s.enemies.every((e) => distance(q, e) > 1.3),
          )
        if (!spot) return
        const boss = summon(spot.x, spot.z, 'hammerBoss')
        startRise(boss, s.tick)
        run.trial = { boss: boss.id, status: 'active', end: s.tick + trialSeconds * HZ }
        break
      }
    }
    w.marks -= item.price
    return
  }
  w.marks -= item.price
  if (isDoor(id)) {
    ;(run.unlocked ??= {})[id] = s.tick
    run.opened ||= s.tick
  } else if (id === 'heart') {
    w.heart = true
    p.hp = 150
  } else {
    w.gun = p.weapon = id
    p.reload = p.combo = 0
  }
}

export function payKill(
  s: Snapshot,
  e: Enemy,
  owner: string,
  helpers: Set<string>,
  head: boolean,
  captor?: string,
) {
  const trial = s.run?.trial
  const special = trial?.boss === e.id
  if (special) {
    if (trial.status !== 'active') return
    trial.status = 'won'
    trial.end = s.tick
    if (s.run!.nextWave) s.run!.nextWave = Math.max(s.run!.nextWave, s.tick + 3 * HZ)
    for (const p of s.players) credit(p, trialReward)
  }
  const d = s.run?.director
  if (d && !special) d.defeated++
  const wave = s.run!.wave
  const base = e.kind === 'hammerBoss' || special || !d || d.defeated <= waves[Math.min(5, wave) - 1].length
  if (e.storm) s.run!.bountyUntil = s.tick + HZ * 3
  const value = e.storm
    ? 240
    : base
      ? rewards[e.kind]
      : Math.ceil(rewards[e.kind] * [0.24, 0.19, 0.12, 0.087, 0.052][Math.min(5, wave) - 1])
  const xp = e.storm ? 8 : base ? xpFor[e.kind] : [0.5, 0.8, 0.82, 0.52, 0.065][Math.min(5, wave) - 1]
  for (const p of s.players) {
    if (p.id === owner || helpers.has(p.id) || p.id === captor) {
      const points = xp * (p.id === owner ? 1 : 0.75)
      if (base) p.progress!.xp += Math.round(points)
      else {
        const total = points + (p.wallet!.xpRemainder ?? 0)
        p.progress!.xp += Math.floor(total)
        p.wallet!.xpRemainder = total % 1
      }
    }
    if (special) continue
    if (e.storm) credit(p, value)
    else if (p.id === owner) credit(p, value + (head ? Math.ceil(value * 0.35) : 0))
    else if (helpers.has(p.id)) credit(p, Math.round(value * 0.6))
  }
}

type Spawn = (x: number, z: number, kind: CrewRole) => void
export function beginRun(s: Snapshot, spawn: Spawn, snow = false) {
  s.run = { wave: snow ? 6 : 1, started: s.tick, nextWave: 0, opened: 0 }
  if (s.practice) {
    s.run.opened = allOpen
    s.run.unlocked = Object.fromEntries(doors.map((g) => [g.id, Math.min(-1, s.tick - 100)]))
  }
  s.players.forEach((p, i) => {
    // Starting stock remains unchanged.
    p.ammo.shotgun.reserve = reserves.shotgun
    Object.assign(p, snow ? atRest(frostX + 14, platform - 3) : atRest(32, platform - i * 1.6), {
      yaw: snow ? -Math.PI / 2 : Math.PI / 2,
      pitch: 0.043,
      gateLocked: !s.practice,
      passages: s.practice ? allOpen : 0,
      progress: freshProgress(),
      wallet: { marks: 0, earned: 0, gun: 'pistol', heart: false },
    })
  })
  if (!s.practice || s.practice.waves) launch(s, spawn)
}

// Narrow alleys may have too few spawn points in direct sight. Walk out
// around the corner using the same closed gates and body clearance as pursuit.
function hiddenFromParty(q: { x: number; z: number }, party: Player[]) {
  return party.every((o) => {
    const d = distance(q, o)
    return (
      d > 16 || (q.x - o.x) * Math.sin(o.yaw) + (q.z - o.z) * Math.cos(o.yaw) < d * 0.45 || !clear(o, q, 0.1)
    )
  })
}

function approachPoints(p: Player, party: Player[]) {
  const start = { x: p.x, z: p.z, passages: p.passages }
  const queue = [start],
    seen = new Set<string>(),
    points: typeof queue = []
  for (let i = 0; i < queue.length && i < 1800 && points.length < 32; i++) {
    const a = queue[i]
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const b = { x: a.x + dx, z: a.z + dz, passages: p.passages }
      const key = Math.round(b.x - p.x) + ',' + Math.round(b.z - p.z)
      if (seen.has(key) || !walkable(b) || !clear(a, b, BODY - 0.0001)) continue
      seen.add(key)
      queue.push(b)
      // Only count usable positions. A squad facing outwards may see the entire near ring.
      if (walkable(b, 0.82) && party.every((other) => distance(b, other) > 6) && hiddenFromParty(b, party))
        points.push(b)
    }
  }
  return points
}

function groundType(x: number, z: number) {
  if (district(x, z) === 'KRAFTWERK') return 'concrete'
  for (const road of roads)
    for (let i = 1; i < road.length; i++) {
      const [ax, az] = road[i - 1],
        [bx, bz] = road[i],
        dx = bx - ax,
        dz = bz - az
      const u = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (z - platform - az) * dz) / (dx * dx + dz * dz || 1)),
      )
      if (Math.hypot(x - ax - dx * u, z - platform - az - dz * u) < 3.65) return 'road'
    }
  return 'soil'
}
function startRise(born: Enemy, tick: number) {
  const kind = born.kind
  const duration = kind === 'runner' ? 38 : kind === 'hammerBoss' || kind === 'heavy' ? 82 : 58
  const start = tick + ((born.id * 7) % 13)
  born.rise = {
    start,
    end: start + duration + ((born.id * 17) % 9),
    hidden: true,
    surface: groundType(born.x, born.z),
  }
}
function launch(s: Snapshot, spawn: Spawn) {
  const run = s.run!
  const roles = [...waves[Math.min(5, run.wave) - 1]]
  if (run.wave >= 6) for (const [i, role] of roles.entries()) if (role === 'fireMage') roles[i] = 'frostMage'
  if (!s.solo) roles.push('driver', 'driver', run.wave > 1 ? 'runner' : 'driver')
  run.drops = 0
  run.tempest = undefined
  const budget = budgets[Math.min(5, run.wave) - 1] + Math.max(0, run.wave - 5) * 20
  run.director = {
    budget,
    spawned: 0,
    spawning: 0,
    active: 0,
    defeated: 0,
    alive: 0,
    queued: budget,
    cap: [20, 21, 22, 23, 24][Math.min(5, run.wave) - 1],
    next: s.tick + 60,
    start: s.tick,
    interval: 60,
  }
  deploy(s, spawn, roles)
}
function deploy(s: Snapshot, spawn: Spawn, roles: CrewRole[], storm = false) {
  const run = s.run!,
    d = run.director!
  const party = s.players.filter((p) => p.hp)
  if (!party.length) return
  const alternatives = new Map<Player, ReturnType<typeof approachPoints>>()
  const placed: { x: number; z: number }[] = [...s.enemies]
  const first = d.spawned
  for (const [i, kind] of roles.entries()) {
    const p = party[(first + i) % party.length]
    // Approach in groups from the front and flanks, avoiding terraces and locked districts.
    const heading = p.yaw + (run.wave === 1 ? 0 : (((run.wave - 1) % 3) - 1) * 0.52)
    const offset = ((i % 5) - 2) * 0.24 + (i >= 5 ? (run.wave === 1 ? 0.18 : i >= 10 ? -1.45 : 1.55) : 0)
    const candidates = Array.from({ length: party.length >= 3 ? 132 : 100 }, (_, k) => {
      const a = heading + (storm ? (i - 1) * 0.21 : offset) + k * 2.39996
      const r =
        k >= 100
          ? 18 + (k % 5)
          : storm && k === 0
            ? 17
            : k > 45
              ? 6.6 + (k % 5)
              : (kind === 'hammerBoss' ? 15 : 9) + (i % 3) * 1.3 + Math.floor(i / 5) * 2 + (k % 4)
      return { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r }
    })
    const safe = (q: { x: number; z: number }) =>
      clear(p, q, 0.41) &&
      walkable({ ...q, passages: p.passages }, 0.82) &&
      party.every((other) => distance(q, other) > 6) &&
      placed.every((other) => distance(q, other) > 1.3)
    let q = candidates.find((q) => safe(q))
    if (!q) {
      if (!alternatives.has(p)) alternatives.set(p, approachPoints(p, party))
      q = alternatives.get(p)!.find((b) => placed.every((o) => distance(b, o) > 1.3))
    }
    if (q) {
      spawn(q.x, q.z, kind)
      startRise(s.enemies.at(-1)!, s.tick)
      d.spawning = (d.spawning ?? 0) + 1
      if (storm) {
        const e = s.enemies.at(-1)!
        delete e.fang
        e.storm = true
        e.hp = e.maxHp = s.solo ? 390 : 560
        run.tempest!.remaining--
      }
      d.spawned++
      d.queued--
      d.alive++
      placed.push(q)
    }
  }
}

export function updateRun(s: Snapshot, spawn: Spawn) {
  const run = s.run!
  let mask = 0
  for (const g of doors) {
    const t = run.unlocked?.[g.id]
    if (t && s.tick - t >= openingTicks) mask |= g.bit
  }
  for (const p of s.players) {
    expireProgress(p.progress!, s.tick)
    p.passages = mask
    p.gateLocked = !(mask & passages.gate.bit)
  }
  for (const e of s.enemies) e.passages = mask
  if (run.bus) {
    const bus = run.bus
    if (s.tick - bus.arrival < 5 * HZ) return
    if (!bus.departure) {
      for (const p of s.players) {
        if (s.tick - bus.arrival === 5 * HZ && p.x >= -21.6 && p.x <= -10.5 && Math.abs(p.z - platform) < 2.3)
          Object.assign(p, atRest(-9, platform))
        p.passages = mask | coachBit
      }
      if (!s.players.every(onBoard)) return
      s.cores = []
      s.grenades = []
      s.spells = []
      bus.departure = s.tick
    }
    const x = busX(bus, s.tick)
    for (const [i, p] of s.players.entries()) Object.assign(p, atRest(x + 3 - i * 1.5, platform))
    if (s.tick - bus.departure >= 16 * HZ) {
      for (const [i, p] of s.players.entries()) Object.assign(p, atRest(frostX + 14, platform - 3 + i * 2))
      delete run.bus
      run.wave = 6
      launch(s, spawn)
    }
    return
  }
  const counts = run.director!
  counts.spawning = s.enemies.filter((e) => e.rise && e.id !== run.trial?.boss).length
  counts.active = s.enemies.length - counts.spawning - (run.trial?.status === 'active' ? 1 : 0)
  if (run.trial?.status === 'active') {
    run.director!.alive = s.enemies.filter((e) => e.id !== run.trial!.boss).length
    if (run.nextWave) run.nextWave++
    return
  }
  if (run.nextWave) {
    if (s.players.some((p) => p.progress?.draft?.rune || p.progress?.pendingLevel))
      run.nextWave = Math.max(run.nextWave, s.tick + 9 * HZ)
    if (s.tick >= run.nextWave) {
      run.nextWave = 0
      run.wave++
      launch(s, spawn)
    }
    return
  }
  const d = run.director!
  d.alive = s.enemies.length
  const group = run.tempest?.group ?? 0
  if (
    run.wave >= 4 &&
    group < (run.wave === 4 ? 1 : 5) &&
    d.spawned >= group * Math.floor(d.budget / 5) &&
    s.tick - d.start >= 8 * HZ &&
    !run.tempest?.remaining &&
    !s.enemies.some((e) => e.storm)
  ) {
    const p = s.players.find((p) => p.hp)!
    run.tempest = {
      at: s.tick,
      x: p.x + Math.sin(p.yaw) * 15,
      z: p.z + Math.cos(p.yaw) * 15,
      remaining: 3,
      group: group + 1,
    }
  }
  const front = run.tempest
  if (front?.remaining && s.tick >= front.at + HZ && (s.tick - front.at) % 10 === 0) {
    deploy(s, spawn, Array(Math.min(front.remaining, d.queued, d.cap - d.alive)).fill('hammerBoss'), true)
  }
  // Reserve three slots before the warning, even if nobody is killing yet.
  const reserve =
    front?.remaining ||
    (run.wave >= 4 &&
    (!group || (run.wave >= 5 && group < 5 && d.spawned >= group * Math.floor(d.budget / 5) - 3))
      ? 3
      : 0)
  if (d.queued > reserve && s.tick >= d.next && d.alive < d.cap - reserve) {
    const deck = waves[Math.min(5, run.wave) - 1].filter((k) => k !== 'hammerBoss' && k !== 'fireMage')
    const every = run.wave >= 5 ? 26 : 54
    let mages = s.enemies.filter((e) => (e.kind === 'fireMage' || e.kind === 'frostMage') && e.hp).length
    const count = Math.min(d.queued - reserve, d.cap - d.alive - reserve, d.alive < d.cap * 0.55 ? 3 : 1)
    d.interval = Math.round([32, 26, 21, 17, 14][Math.min(5, run.wave) - 1] * (0.8 + d.alive / d.cap))
    d.next = s.tick + d.interval
    deploy(
      s,
      spawn,
      Array.from({ length: count }, (_, i): CrewRole => {
        const index = d.spawned + i
        if (run.wave >= 4 && index % every === 0 && mages < (run.wave === 4 ? 1 : 2)) {
          mages++
          return run.wave >= 6 ? 'frostMage' : 'fireMage'
        }
        return deck[index % deck.length]
      }),
    )
  }
  if (s.enemies.length || d.queued || d.defeated < d.budget) return
  s.acid = []
  s.grenades = []
  s.spells = []
  s.cores = []
  for (const p of s.players) {
    p.grenades = 2
    waveXP(p, run.wave, s.tick, s.solo, run.freeLevelCards === true)
    credit(p, 350 + 50 * run.wave)
    heal(p, s.tick)
  }
  if (run.wave === 5) {
    run.bus = { arrival: s.tick }
    run.loot = []
    run.tempest = undefined
  } else run.nextWave = s.tick + 10 * HZ
}
