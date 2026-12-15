import type { Scene } from '@babylonjs/core/scene'
import { SLASHES, distance, stride, type GameEvent, type Snapshot, type Point } from '../shared/game'
import { createActor } from './actors'
import { blend } from './timeline'
import { visibility } from './camera'

type Hit = Extract<GameEvent, { type: 'hit' }>
type Body = ReturnType<typeof createActor> & { death?: Hit; age: number; height: number }

// The server removes a dead enemy immediately. Finish its last gesture on the
// delayed render timeline, without letting that body participate in gameplay.
export function crowd(scene: Scene) {
  const bodies = new Map<number, Body>()
  const impacts = new Map<number, Hit>()

  return {
    hit(e: Hit) {
      impacts.set(e.enemy, e)
    },
    reset() {
      for (const body of bodies.values()) body.dispose()
      impacts.clear()
      bodies.clear()
    },
    update(t: number, dt: number, a: Snapshot, b: Snapshot, alpha: number, hero: Point, camera: Point) {
      for (const enemy of a.enemies) {
        const after = b.enemies.find((e) => e.id === enemy.id)
        const pose = blend(enemy, after, alpha)
        let actor = bodies.get(enemy.id)
        if (!actor) {
          actor = { ...createActor(scene, enemy.kind, enemy.id), age: 0, height: 0 }
          bodies.set(enemy.id, actor)
        }
        actor.root.position.set(pose.x, pose.y, pose.z)
        actor.root.rotation.y = pose.yaw
        actor.opacity(visibility(pose, hero, camera))
        actor.height = enemy.height + ((after?.height ?? enemy.height) - enemy.height) * alpha
        const hit = impacts.get(enemy.id)
        if (hit?.kill) actor.death = hit
        actor.update(
          t,
          dt,
          !!after && distance(enemy, after) > 0.005 && !pose.stagger,
          pose.attacking,
          pose.pulled,
          !!hit,
          actor.height,
          !!pose.stagger,
          pose.leaping,
        )
      }
      for (const [id, body] of bodies) {
        if (a.enemies.some((e) => e.id === id)) continue
        const hit = body.death ?? impacts.get(id)
        if (hit?.kill && body.age < 0.58) {
          body.death = hit
          const u = body.age / 0.58
          const flying =
            hit.source === 'push' ||
            hit.source === 'collapse' ||
            (hit.source === 'katana' && hit.damage === SLASHES[3].damage)
          const speed = flying ? 10 : hit.source === 'wall' ? -1.5 : 2
          stride(body.root.position, hit.yaw, speed * (1 - u) ** 2 * dt)
          if (hit.source === 'cut') body.root.rotation.y += dt * 5
          const y = body.height * (1 - u) + (flying ? 3.8 * u * (1 - u) : 0)
          body.update(t, dt, false, false, false, u === 0, y, flying, false, u)
          body.age += dt
        } else {
          body.dispose()
          bodies.delete(id)
        }
      }
      impacts.clear()
    },
  }
}
