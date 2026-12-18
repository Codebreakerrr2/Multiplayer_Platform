import {
  HZ,
  atRest,
  move,
  type Snapshot,
  type Input,
  type Player,
  type Position,
  type Motion,
} from '../shared/game'

// Re-run only the local steps the server has not yet acknowledged.
export class Prediction {
  private pending: Input[] = []
  position: Motion = atRest(0, 0)

  push(input: Input) {
    this.pending.push(input)
    move(this.position, input)
  }

  // Preview the fractional step at display refresh rate without committing it.
  sample(input: Input, alpha: number) {
    const next = { ...this.position }
    move(next, input)
    return {
      ...this.position,
      boostTicks: this.position.boostTicks ? this.position.boostTicks + alpha : 0,
      y: this.position.y + (next.y - this.position.y) * alpha,
      vx: this.position.vx + (next.vx - this.position.vx) * alpha,
      vz: this.position.vz + (next.vz - this.position.vz) * alpha,
      x: this.position.x + (next.x - this.position.x) * alpha,
      z: this.position.z + (next.z - this.position.z) * alpha,
    }
  }

  reconcile(player: Player) {
    this.pending = player.hp || player.downed ? this.pending.filter((i) => i.seq > player.ack) : []
    const { x, y, z, vx, vy, vz, dashLeft, dashCooldown, dashYaw, jumpBuffer, coyote, grounded } = player
    this.position = {
      frozenTicks: player.frozenTicks,
      downed: player.downed,
      rageTicks: player.rageTicks,
      gateLocked: player.gateLocked,
      passages: player.passages,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      dashLeft,
      dashCooldown,
      dashYaw,
      jumpBuffer,
      jumped: player.jumped,
      boostTicks: player.boostTicks,
      coyote,
      grounded,
    }
    for (const i of this.pending) move(this.position, i)
  }
}

// Render about one and a half snapshots behind the server. Keep a monotonic
// playhead when packets arrive close together, and freeze on an empty buffer.
export class Timeline {
  private frames: Snapshot[] = []
  private head = 0

  push(state: Snapshot) {
    if (!this.frames.length) this.head = state.tick - 3
    this.frames.push(state)
    if (this.frames.length > 8) this.frames.shift()
  }

  sample(dt: number) {
    const latest = this.frames.at(-1)!
    const drift = latest.tick - 3 - this.head
    this.head = Math.min(latest.tick, Math.max(latest.tick - 6, this.head + dt * HZ * (1 + drift * 0.05)))
    while (this.frames.length > 1 && this.frames[1].tick <= this.head) this.frames.shift()
    const a = this.frames[0],
      b = this.frames[1] ?? a
    const alpha = a === b ? 0 : Math.max(0, (this.head - a.tick) / (b.tick - a.tick))
    return { a, b, alpha }
  }
}

export function blend<T extends Position & { yaw: number }>(from: T, to: T | undefined, t: number) {
  if (!to) return from
  const angle = to.yaw - from.yaw
  return {
    ...from,
    y: from.y + t * (to.y - from.y),
    x: from.x + t * (to.x - from.x),
    z: from.z + t * (to.z - from.z),
    yaw: from.yaw + t * Math.atan2(Math.sin(angle), Math.cos(angle)),
  }
}

export function blendPlayer(from: Player, to: Player, t: number) {
  const p = blend(from, to, t)
  if (from.boostTicks && to.boostTicks) p.boostTicks = from.boostTicks + (to.boostTicks - from.boostTicks) * t
  p.vx = from.vx + t * (to.vx - from.vx)
  p.vy = from.vy + t * (to.vy - from.vy)
  p.vz = from.vz + t * (to.vz - from.vz)
  return p
}
