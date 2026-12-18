import type { Scene } from '@babylonjs/core/scene'
import { distance, groundAt, inCorePath, stride, type Enemy, type Snapshot, type Point } from '../shared/game'
import { createActor } from './actors'
import { fallTime, thrown, type CrewHit } from './crewMotion'
import { sliceLifetime, type Landing } from './katanaFall'
import { blend } from './timeline'
import { visibility } from './camera'

import { frostFang } from './frostFang'
type Actor = Pick<
  ReturnType<typeof createActor>,
  'root' | 'update' | 'dispose' | 'react' | 'resistCore' | 'detachHead' | 'split'
>
type Body = Actor & {
  head?: ReturnType<Actor['detachHead']>
  pieces?: ReturnType<Actor['split']>
  death?: CrewHit
  deferred?: number
  age: number
  pose: Enemy
}

// The server removes a dead enemy immediately. Finish its last gesture on the
// delayed render timeline, without letting that body participate in gameplay.
export function crowd(scene: Scene, land: Landing = () => {}) {
  const bodies = new Map<number, Body>()
  const impacts = new Map<number, { hit: CrewHit; remaining: number }>()
  function react(body: Body, hit: CrewHit) {
    body.react(hit)
    if (hit.kill) body.death = hit
  }

  return {
    hit(e: CrewHit) {
      const body = bodies.get(e.enemy)
      if (body) react(body, e)
      else impacts.set(e.enemy, { hit: e, remaining: 0.5 })
    },
    reset() {
      for (const body of bodies.values()) body.dispose()
      impacts.clear()
      bodies.clear()
    },
    update(_t: number, dt: number, a: Snapshot, b: Snapshot, alpha: number, hero: Point, camera: Point) {
      const tick = a.tick + (b.tick - a.tick) * alpha
      for (const enemy of a.enemies) {
        const after = b.enemies.find((e) => e.id === enemy.id)
        // Keep a private render pose even when blend returns the last snapshot.
        const pose = after ? blend(enemy, after, alpha) : { ...enemy }
        if (enemy.travel !== undefined)
          pose.travel = enemy.travel + ((after?.travel ?? enemy.travel) - enemy.travel) * alpha
        if (enemy.kind === 'heavy')
          pose.catchCycles =
            (enemy.catchCycles ?? 0) +
            ((after?.catchCycles ?? enemy.catchCycles ?? 0) - (enemy.catchCycles ?? 0)) * alpha
        pose.height = enemy.height + ((after?.height ?? enemy.height) - enemy.height) * alpha
        let actor = bodies.get(enemy.id)
        if (!actor) {
          actor = {
            ...(enemy.fang ? frostFang(scene) : createActor(scene, enemy.kind, enemy.id, enemy.storm)),
            age: 0,
            pose,
          }
          bodies.set(enemy.id, actor)
          const pending = impacts.get(enemy.id)
          if (pending) {
            react(actor, pending.hit)
            impacts.delete(enemy.id)
          }
        }
        if (actor.pieces || actor.head) continue
        actor.pose = pose
        actor.root.position.set(pose.x, pose.y, pose.z)
        actor.root.rotation.y = pose.yaw
        const longJump =
          enemy.kind === 'runner' &&
          enemy.attacking &&
          a.players.every((p) => !p.hp || distance(enemy, p) > 2.1)
        if (enemy.kind === 'hammerBoss') {
          const core = a.cores.find((c) => c.life > 0 && inCorePath(enemy, c))
          actor.resistCore(core ? Math.atan2(core.x - pose.x, core.z - pose.z) - pose.yaw : undefined)
        }
        if (
          distance(pose, hero) > 23 &&
          !enemy.attacking &&
          !enemy.storm &&
          actor.deferred !== undefined &&
          actor.deferred < 0.05
        ) {
          actor.deferred += dt
          continue
        }
        actor.update(pose, tick, dt + (actor.deferred ?? 0), visibility(pose, hero, camera), longJump)
        actor.deferred = 0
      }
      for (const [id, body] of bodies) {
        // Start on the slash event, even while interpolation still shows
        // a living actor. The first update has now supplied a valid pose.
        const boss = body.pose.kind === 'hammerBoss'
        if (!boss && body.death?.blade?.reaction === 'diagonal') {
          body.pieces ??= body.split(body.death, land)
          body.pieces(body.age, visibility(body.pose, hero, camera))
          body.age += dt
          if (body.age >= sliceLifetime(body.death)) {
            body.dispose()
            bodies.delete(id)
          }
          continue
        }
        const hit = body.death
        if (
          !boss &&
          hit?.zone === 'head' &&
          (hit.source === 'pistol' ||
            hit.source === 'shotgun' ||
            hit.source === 'mg' ||
            hit.source === 'rifle')
        ) {
          body.head ??= body.detachHead(hit, land)
          body.head(body.age, visibility(body.pose, hero, camera))
        } else if (a.enemies.some((e) => e.id === id)) continue
        const descent = boss ? 1.22 : hit?.source === 'collapse' && body.pose.height > 1 ? 0.57 : 0
        if (!hit || body.age >= (body.head ? sliceLifetime(hit) : fallTime + descent)) {
          body.dispose()
          bodies.delete(id)
          continue
        }
        if (body.head && body.age >= fallTime) {
          body.age += dt
          continue
        }
        // Integral of a decaying launch speed. Frame rate cannot increase the
        // travel of the body. Probe the walkable area before each short step.
        const speed = boss
          ? 0.8
          : hit.source === 'shotgun'
            ? 8
            : thrown(hit)
              ? 10
              : hit.source === 'wall'
                ? -1.5
                : 2
        // Airborne victims clear the core before they hit the street.
        const blast = !boss && hit.source === 'collapse' && body.pose.height > 1
        const duration = blast ? 1.18 : 0.58
        const launch = blast ? 12 + (id % 4) : speed
        const travel = (time: number) => Math.max(0, 1 - time / duration) ** 3
        const d = ((launch * duration) / 3) * (travel(body.age) - travel(body.age + dt))
        const steps = Math.max(1, Math.ceil(Math.abs(d) / 0.15))
        const pose = body.pose
        for (let i = 0; i < steps; i++) stride(pose, hit.yaw, d / steps)
        pose.y = groundAt(pose.x, pose.z)
        if (boss && body.age < 1.38 && body.age + dt >= 1.38) land(pose)
        body.age += dt
        body.root.position.set(pose.x, pose.y, pose.z)
        body.update(
          pose,
          tick,
          dt,
          visibility(pose, hero, camera),
          false,
          hit,
          (body.age * fallTime) / (fallTime + descent),
        )
      }
      // The hit can arrive before the first snapshot showing this actor.
      // Bound the lifetime in case it spawned and died between snapshots.
      for (const [id, pending] of impacts) {
        pending.remaining -= dt
        if (pending.remaining <= 0) impacts.delete(id)
      }
    },
  }
}
