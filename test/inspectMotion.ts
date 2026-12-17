// Test-only second angle. No commands, networking, random spawns or extra
// simulation. The recording supplies all positions and hit decisions.
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { avatar } from '../client/game'
import { createEffects } from '../client/effects'
import { crowd } from '../client/crowd'
import { buildWorld } from '../client/world'
import { blendPlayer } from '../client/timeline'
import { ease } from '../client/motionClips'
import { DASH_RANGE, HZ, type GameEvent, type Snapshot } from '../shared/game'

export async function inspectMotion(trace: (Snapshot | GameEvent)[]) {
  const frames: { state: Snapshot; events: GameEvent[] }[] = []
  let events: GameEvent[] = []
  for (const entry of trace) {
    if ('tick' in entry) {
      frames.push({ state: entry, events })
      events = []
    } else events.push(entry)
  }
  const canvas = document.querySelector<HTMLCanvasElement>('#game')!
  canvas.hidden = false
  document.getElementById('menu')!.hidden = true
  const scene = new Scene(new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false }))
  const camera = new FreeCamera('Seitenansicht', new Vector3(9, 1.5, -6), scene)
  camera.minZ = 0.04
  camera.maxZ = 190
  camera.fov = 0.84
  const world = buildWorld(scene)
  const effects = createEffects(scene)
  const actor = avatar(scene, false, effects)
  const enemies = crowd(scene)
  const start = frames[0].state.tick
  const dash = frames.find((f) => f.events.some((e) => e.type === 'dash'))!.state.tick
  let index = 0
  function cue(e: GameEvent, s: Snapshot) {
    switch (e.type) {
      case 'swing':
        actor.align(`slash${e.step}`, e.yaw)
        effects.windup(`slash${e.step}`, actor.root.position, e.yaw)
        break
      case 'slash':
        effects.burst(`slash${e.step}`, e, e.yaw, e.range)
        break
      case 'windup':
        actor.play(e.power, e.yaw)
        effects.windup(e.power, actor.root.position, e.yaw)
        break
      case 'cast':
        if (e.power !== 'blood' && e.power !== 'core' && e.power !== 'lightning' && e.power!=='black' && e.power !== 'fire') effects.burst(e.power, e, e.yaw, e.range)
        break
      case 'hurt':
        actor.play('hurt')
        break
      case 'dash':
        actor.play('dash', s.players[0].yaw)
        effects.burst('dash', e, e.yaw, DASH_RANGE)
        break
      case 'hit':
        enemies.hit(e)
        effects.burst(
          e.kill ? 'kill' : 'hit',
          { ...e, y: e.y + 1 + (s.enemies.find((n) => n.id === e.enemy)?.height ?? 0) },
          e.yaw,
          1,
        )
        break
    }
  }
  function draw(frame: number) {
    const tick = start + frame
    const dt = 1 / HZ,
      t = frame * dt
    while (index + 1 < frames.length && frames[index + 1].state.tick <= tick) index++
    const { state: a, events } = frames[index]
    const b = frames[index + 1]?.state ?? a
    const alpha = a === b ? 0 : (tick - a.tick) / (b.tick - a.tick)
    const p = blendPlayer(a.players[0], b.players[0], alpha)
    if (tick === a.tick) for (const e of events) cue(e, a)
    actor.pose(p, p, p.pitch, p.yaw, t, dt)
    // Keep the entire figure in view during takeoff, then follow the blade
    // and the oncoming group past the camera on the open side of the quay.
    const action = ease((tick - dash + 28) / 48)
    const angle = -0.49 - 1.6 * action
    const arm = 3.25 + 1.35 * action
    const focus = p.x - 0.69 * action
    camera.position.set(
      focus - Math.sin(angle) * arm,
      1.12 + p.y * 0.63 + 1.04 * action,
      p.z - Math.cos(angle) * arm,
    )
    camera.setTarget(new Vector3(focus, 0.98 + p.y * 0.88, p.z))
    enemies.update(t, dt, a, b, alpha, p, camera.position)
    effects.update(t, dt, a.cores)
    world(t)
    scene.render()
  }
  draw(0)
  await scene.whenReadyAsync()
  return {
    length: frames[frames.length - 1].state.tick - start + 1,
    frame(i: number) {
      if (i) draw(i)
      else scene.render()
      return canvas.toDataURL('image/jpeg', 0.965).split(',')[1]
    },
  }
}
