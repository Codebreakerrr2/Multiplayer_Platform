import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector'
import { buildWorld } from './world'
import { createActor } from './actors'
import { createEffects } from './effects'
import { Controls } from './input'
import { Prediction, Timeline, blend } from './timeline'
import { el, feedback, updateHud } from './hud'
import { sound } from './sound'
import { COST, HZ, EYE, FIRE_INTERVAL, coreTarget, distance, type Player, type GameEvent, type Input, type Snapshot } from '../shared/game'

type Actor = ReturnType<typeof createActor>

export async function makeGame(send: (input: Input) => void) {
  const canvas = el<HTMLCanvasElement>('game')
  canvas.hidden = false
  const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' })
  const scene = new Scene(engine)
  const camera = new FreeCamera('Ego', new Vector3(0, EYE, -7.6), scene)
  camera.minZ = .035
  camera.maxZ = 160
  camera.fov = 1.24
  const environment = buildWorld(scene)
  const effects = createEffects(scene, camera)
  const allyModel = createActor(scene, 'partner')
  const enemies = new Map<number, Actor>()
  const flashes = new Set<number>()
  const controls = new Controls(canvas)
  const label = el('partnerTag')
  const notice = el('notice')
  let timeline = new Timeline(), prediction = new Prediction()
  let running = false, seq = 0, debt = 0, nextShot = 0, noticeUntil = 0
  let state: Snapshot, me: Player, ally: Player
  let input: Input | undefined
  let partnerFire = 0, lastRender = 0
  window.addEventListener('resize', () => engine.resize())
  el('focus').onclick = () => void controls.capture()

  function stop() {
    running = false
    engine.stopRenderLoop()
    controls.release()
    effects.reset()
    for (const actor of enemies.values()) actor.dispose()
    enemies.clear()
    flashes.clear()
    label.hidden = true
    el('hud').hidden = true
  }

  function snapshot(s: Snapshot, id: string) {
    state = s
    me = state.players.find(p => p.id === id)!
    ally = state.players.find(p => p.id !== id)!
    if (!running) {
      prediction = new Prediction()
      timeline = new Timeline()
      controls.yaw = me.yaw
      controls.pitch = me.pitch
      seq = nextShot = debt = noticeUntil = partnerFire = 0
      input = undefined
      notice.textContent = ''
      running = true
      el('hud').hidden = false
      engine.resize()
      sound('start')
      lastRender = performance.now()
      engine.runRenderLoop(render)
    }
    timeline.push(state)
    prediction.reconcile(me)
    updateHud(state, me, ally)
  }

  function event(e: GameEvent) {
    if (!running) return
    const self = e.player === me.id
    if (e.type === 'hit') {
      flashes.add(e.enemy)
      effects.impact(e.x, e.y, e.z, e.kill)
      if (self) {
        feedback(e.kill ? 'kill' : 'hit')
        sound(e.kill ? 'kill' : 'hit')
      }
    } else if (e.type === 'shot' && !self) {
      partnerFire = .14
      sound('remote')
    } else if (e.type === 'cast') sound('cast')
    else if (e.type === 'hurt' && self) {
      feedback('hurt')
      sound('hurt')
    } else if (e.type === 'reload' && self) sound('reload')
  }

  function advance() {
    input = controls.read(state.round, ++seq)
    send(input)
    prediction.push(input)
    // Only the flash and sound are anticipated. Hit markers require a server event.
    if (input.fire && !input.reload && me.ammo && !me.reload && seq >= nextShot) {
      effects.fire()
      sound('shot')
      nextShot = seq + FIRE_INTERVAL
    }
    if (input.cast && (me.energy < COST || me.cooldown)) noticeUntil = performance.now() + 1050
  }

  function render() {
    const now = performance.now()
    const dt = Math.min(.15, (now - lastRender) / 1000)
    lastRender = now
    const t = now / 1000
    debt = Math.min(debt + dt * HZ, 5)
    while (debt >= 1) {
      if (me.hp > 0) advance()
      debt--
    }
    el('resume').hidden = controls.active
    const { a, b, alpha } = timeline.sample(dt)
    const remote = (s: Snapshot) => s.players.find(p => p.id === ally.id)!
    const partner = blend(remote(a), remote(b), alpha)
    const eye = me.hp > 0 ? prediction.sample(controls.read(state.round, seq + 1, false), debt) : partner
    camera.position.set(eye.x, EYE, eye.z)
    camera.rotation.set(me.hp ? controls.pitch : partner.pitch, me.hp ? controls.yaw : partner.yaw, 0)
    allyModel.root.setEnabled(ally.hp > 0 && me.hp > 0)
    allyModel.root.position.set(partner.x, 0, partner.z)
    allyModel.root.rotation.y = partner.yaw
    partnerFire -= dt
    allyModel.update(t, dt, distance(remote(a), remote(b)) > .01, partnerFire > 0, false, false)

    for (const enemy of a.enemies) {
      const after = b.enemies.find(e => e.id === enemy.id)
      const pose = blend(enemy, after, alpha)
      let actor = enemies.get(enemy.id)
      if (!actor) {
        actor = createActor(scene, 'driver')
        enemies.set(enemy.id, actor)
      }
      actor.root.position.set(pose.x, 0, pose.z)
      actor.root.rotation.y = pose.yaw
      actor.update(t, dt, !!after && distance(enemy, after) > .005, pose.attacking, pose.pulled, flashes.has(enemy.id))
    }
    flashes.clear()
    for (const [id, actor] of enemies) {
      if (a.enemies.some(e => e.id === id)) continue
      actor.dispose()
      enemies.delete(id)
    }

    const usable = !me.cooldown && me.energy >= COST && me.hp > 0
    effects.preview(controls.aiming && usable ? coreTarget({...eye, yaw:controls.yaw, pitch:controls.pitch}) : null)
    effects.update(t, dt, me, a.cores, !!(input?.forward || input?.right), !!input?.sprint)
    environment(t)
    const message = (controls.aiming || t * 1000 < noticeUntil) && !usable
      ? (me.cooldown ? 'Tiefpunkt lädt auf' : 'Zu wenig Energie')
      : controls.aiming ? 'Q loslassen · Tiefpunkt' : me.reload ? 'Lädt nach …' : !me.ammo ? 'R  ·  Nachladen'
      : controls.dragMode ? 'Umsehen mit gedrückter rechter Maustaste' : ''
    if (notice.textContent !== message) notice.textContent = message
    scene.render()
    const pos = Vector3.Project(new Vector3(partner.x, 2.2, partner.z), Matrix.IdentityReadOnly,
      scene.getTransformMatrix(), camera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight))
    label.hidden = !allyModel.root.isEnabled() || pos.z < 0 || pos.z > 1 || pos.y < 0
    label.style.left = pos.x + 'px'
    label.style.top = pos.y + 'px'
  }

  // Compile scene materials before the second ready vote can start the wave.
  scene.render()
  await scene.whenReadyAsync()
  return { snapshot, event, stop, capture: () => controls.capture() }
}
