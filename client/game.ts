import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector'
import { buildWorld } from './world'
import { createHero } from './hero'
import { crowd } from './crowd'
import { createEffects } from './effects'
import { Controls } from './input'
import { Boom } from './camera'
import { Prediction, Timeline, blend } from './timeline'
import { el, feedback, updateHud } from './hud'
import { sound, ambience, listener } from './sound'
import {
  HZ,
  MATCH,
  POWERS,
  coreTarget,
  direction,
  distance,
  type Player,
  type Point,
  type GameEvent,
  type Input,
  type Snapshot,
} from '../shared/game'

function avatar(scene: Scene, partner: boolean) {
  const model = createHero(scene, partner)
  const { root } = model
  let action: Parameters<typeof model.update>[3] = null
  let age = 0,
    facing = 0,
    first = true
  return {
    root,
    reset() {
      action = null
      first = true
      root.setEnabled(false)
    },
    play(move: typeof action, yaw = root.rotation.y) {
      action = move
      facing = yaw
      age = 0
    },
    pose(p: Point, hp: number, yaw: number, speed: number, t: number, dt: number) {
      if (!hp && action !== 'dead') this.play('dead')
      root.setEnabled(action !== 'dead' || age < 0.75)
      if (!root.isEnabled()) return
      if (first) root.rotation.y = yaw
      first = false
      if (action && action !== 'dead' && age > 0.65) action = null
      const angle = action && age < 0.32 ? facing : speed > 0.1 ? yaw : root.rotation.y
      const delta = angle - root.rotation.y
      root.rotation.y +=
        Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-(action ? 32 : 17) * dt))
      root.position.set(p.x, 0, p.z)
      model.update(t, dt, hp ? speed : 0, action, age)
      age += dt
    },
  }
}

// Software rasterizers spend most of the frame on multisampling and shading.
// Probe before engine creation since WebGL cannot change MSAA on a live context.
function softwareGraphics() {
  const probe = document.createElement('canvas').getContext('webgl2')
  if (!probe) return false
  const debug = probe.getExtension('WEBGL_debug_renderer_info')
  const name = debug ? probe.getParameter(debug.UNMASKED_RENDERER_WEBGL) : ''
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|softpipe|software rasterizer/i.test(name)
}

export async function makeGame(send: (input: Input) => void) {
  const canvas = el<HTMLCanvasElement>('game')
  canvas.hidden = false
  const software = softwareGraphics()
  const quality = el<HTMLSelectElement>('quality')
  const engine = new Engine(canvas, !software || quality.value === 'high', {
    stencil: false,
    powerPreference: 'high-performance',
  })
  const scene = new Scene(engine)
  const camera = new FreeCamera('Anleger', new Vector3(9, 3, -7), scene)
  camera.rotation.set(0.23, -Math.PI / 2, 0)
  camera.minZ = 0.04
  camera.maxZ = 190
  camera.fov = 1.02
  const environment = buildWorld(scene)
  const effects = createEffects(scene)
  const local = avatar(scene, false),
    other = avatar(scene, true)
  const enemies = crowd(scene)
  const controls = new Controls(canvas)
  const label = el('partnerTag'),
    notice = el('notice'),
    arrow = el('incoming')
  let timeline = new Timeline(),
    prediction = new Prediction(),
    boom = new Boom()
  let running = false,
    seq = 0,
    debt = 0,
    lastRender = 0,
    nextStep = 0,
    nextGroan = 0
  let showHint = true,
    reminder = 0,
    streak = 0,
    lastHit = 0,
    wave = 0,
    lastImpact = 0,
    kick = 0
  let lastInput = 0,
    timer = 0
  let state: Snapshot, me: Player, ally: Player | undefined
  const profile = new URLSearchParams(location.search).has('stats')
  function resize() {
    const budget =
      quality.value === 'high'
        ? 2560 * 1440
        : quality.value === 'low'
          ? 960 * 540
          : software
            ? 768 * 432
            : 1920 * 1080
    engine.setHardwareScalingLevel(
      Math.max(1, Math.sqrt((canvas.clientWidth * canvas.clientHeight) / budget)),
    )
    engine.resize()
  }
  window.addEventListener('resize', resize)
  resize()
  el('focus').onclick = () => void controls.capture()

  function stop() {
    running = false
    window.clearInterval(timer)
    engine.stopRenderLoop()
    controls.release()
    ambience(false)
    effects.reset()
    local.reset()
    other.reset()
    enemies.reset()
    label.hidden = el('hud').hidden = true
  }

  function snapshot(s: Snapshot, id: string) {
    state = s
    me = state.players.find((p) => p.id === id)!
    ally = state.players.find((p) => p.id !== id)
    if (!running) {
      prediction = new Prediction()
      timeline = new Timeline()
      boom = new Boom()
      controls.yaw = me.yaw
      controls.pitch = me.pitch
      seq = debt = reminder = nextGroan = nextStep = wave = streak = lastHit = kick = 0
      showHint = true
      notice.textContent = ''
      other.reset()
      local.reset()
      running = true
      el('hud').hidden = false
      resize()
      ambience(true)
      lastInput = lastRender = performance.now()
      timer = window.setInterval(pump, 1000 / HZ)
      engine.runRenderLoop(render)
    }
    const current = 1 + Math.floor((MATCH - state.left) / (20 * HZ))
    if (wave !== current) {
      wave = current
      sound('start')
    }
    timeline.push(state)
    prediction.reconcile(me)
    updateHud(state, me, ally)
  }

  function event(e: GameEvent) {
    if (!running) return
    if (e.type === 'attack') return sound('attack', e)
    const self = e.player === me.id
    const actor = self ? local : other
    const where = self ? undefined : e
    const now = performance.now()
    switch (e.type) {
      case 'windup':
        if (self) showHint = false
        actor.play(e.power, e.yaw)
        effects.windup(e.power, e, e.yaw)
        if (e.power === 'cut') sound('charge', where)
        break
      case 'cast':
        if (e.power === 'core') {
          effects.preview(null)
          sound('core', { x: e.x + Math.sin(e.yaw) * e.range, z: e.z + Math.cos(e.yaw) * e.range })
        } else {
          sound(e.power, where)
          effects.burst(e.power, e, e.yaw, e.range)
        }
        if (self) {
          kick = e.power === 'cut' ? 0.085 : 0.05
          boom.impact(e.power === 'pull' ? 0.009 : 0.019)
        }
        break
      case 'dash':
        actor.play('dash', e.yaw)
        effects.burst('dash', e, e.yaw, 4.32)
        sound('dash', where)
        if (self) kick = 0.12
        break
      case 'collapse':
        sound('collapse', e)
        effects.burst('collapse', e, 0, 5.5)
        boom.impact(0.035 * Math.max(0, 1 - distance(e, me) / 20))
        break
      case 'hit': {
        enemies.hit(e)
        const kind = e.source === 'wall' ? 'wall' : e.kill ? 'kill' : 'hit'
        const height = state.enemies.find((enemy) => enemy.id === e.enemy)?.height ?? 0
        effects.burst(kind, { ...e, y: 1 + height }, e.yaw, 1)
        if (now - lastImpact > 42) {
          sound(kind, e)
          lastImpact = now
        }
        if (!self) break
        if (now - lastHit > 40) feedback(e.kill ? 'kill' : 'hit')
        streak = now - lastHit < 1350 ? streak + 1 : 1
        lastHit = now
        if (streak >= 2) {
          const counter = el('streak')
          counter.textContent = streak + ' × Treffer'
          counter.getAnimations().forEach((a) => a.cancel())
          counter.animate(
            [{ opacity: 1, transform: 'scale(1.12)' }, { opacity: 1, offset: 0.72 }, { opacity: 0 }],
            1100,
          )
        }
        break
      }
      case 'hurt':
        actor.play('hurt')
        sound('hurt', where)
        if (self) {
          feedback('hurt')
          boom.impact(0.03)
        }
        break
    }
  }

  function advance() {
    const input = controls.read(state.round, ++seq)
    send(input)
    prediction.push(input)
    if (input.power && me.energy < POWERS[input.power].cost) reminder = performance.now() + 800
    if (input.power === 'core' && !me.cooldowns.core && me.energy >= POWERS.core.cost) {
      effects.preview(coreTarget({ ...prediction.position, ...input }))
    }
  }

  function warning(eye: Point, yaw: number, t: number) {
    let closest = Infinity,
      bearing = 0,
      threat = 5
    let monster: Point | undefined
    for (const e of state.enemies) {
      const d = distance(eye, e)
      if (d < closest) {
        closest = d
        monster = e
      }
      if (e.pulled || e.stagger || d >= threat) continue
      const angle = Math.atan2(e.x - eye.x, e.z - eye.z) - yaw
      if (Math.cos(angle) < 0.45) {
        threat = d
        bearing = angle
      }
    }
    arrow.hidden = threat === 5
    if (!arrow.hidden) arrow.style.transform = 'rotate(' + bearing + 'rad)'
    if (monster && t >= nextGroan) {
      sound('groan', monster)
      nextGroan = t + 1.6
    }
  }

  // Keep the 30 Hz input stream alive even on displays below 30 fps.
  // The remainder interpolates the next local step on faster displays.
  function pump() {
    const now = performance.now()
    debt = Math.min(debt + ((now - lastInput) * HZ) / 1000, 5)
    lastInput = now
    while (debt >= 1) {
      if (me.hp > 0) advance()
      debt--
    }
  }

  function render() {
    const now = performance.now()
    const dt = Math.min(0.16, (now - lastRender) / 1000)
    lastRender = now
    const t = now / 1000
    pump()
    el('resume').hidden = controls.active
    const { a, b, alpha } = timeline.sample(dt)
    const input = controls.read(state.round, seq + 1, false)
    const hero = me.hp ? prediction.sample(input, debt) : me
    const moving =
      !!me.hp &&
      !!(input.forward || input.right) &&
      distance(prediction.position, prediction.sample(input, 1)) > 0.002
    const sprint = moving && input.sprint
    local.pose(hero, me.hp, direction(input), moving ? (sprint ? 7.65 : 5.25) : 0, t, dt)
    let eye = hero,
      yaw = controls.yaw,
      pitch = controls.pitch
    if (ally) {
      const before = a.players.find((p) => p.id === ally!.id)!
      const after = b.players.find((p) => p.id === ally!.id)!
      const partner = blend(before, after, alpha)
      const speed = (distance(before, after) * HZ) / Math.max(1, b.tick - a.tick)
      const heading = speed > 0.1 ? Math.atan2(after.x - before.x, after.z - before.z) : partner.yaw
      other.pose(partner, ally.hp, heading, Math.min(speed, 8), t, dt)
      if (!me.hp) {
        eye = partner
        yaw = partner.yaw
        pitch = partner.pitch
      }
    }
    const view = boom.pose(eye, yaw, pitch, sprint, dt, t)
    camera.position.set(view.x, view.y, view.z)
    camera.rotation.set(view.pitch, yaw, view.roll)
    kick *= Math.exp(-8 * dt)
    camera.fov = 1.02 + kick
    listener(eye, yaw)
    if (moving && t > nextStep && !prediction.position.dashLeft) {
      sound(sprint ? 'sprint' : 'step')
      nextStep = t + (sprint ? 0.23 : 0.26)
    }
    warning(eye, yaw, t)
    enemies.update(t, dt, a, b, alpha, eye, view)
    effects.update(t, dt, a.cores)
    environment(t)
    const message =
      now < reminder
        ? 'Zu wenig Energie'
        : controls.dragMode
          ? 'Kamera mit gedrücktem Mausrad drehen'
          : state.left > MATCH - 4 * HZ && showHint
            ? 'RMT  ·  Gruppe heranziehen'
            : ''
    if (notice.textContent !== message) notice.textContent = message
    if (profile) engine._drawCalls.fetchNewFrame()
    scene.render()
    if (profile) {
      canvas.dataset.draws = String(engine._drawCalls.current)
      canvas.dataset.enemies = String(state.enemies.length)
      canvas.dataset.triangles = String(scene.getActiveIndices() / 3)
    }
    label.hidden = true
    if (ally?.hp && me.hp) {
      const anchor = other.root.position.clone()
      anchor.y += 2.15
      const pos = Vector3.Project(
        anchor,
        Matrix.IdentityReadOnly,
        scene.getTransformMatrix(),
        camera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight),
      )
      label.hidden = pos.z < 0 || pos.z > 1 || pos.y < 0
      label.style.left = pos.x + 'px'
      label.style.top = pos.y + 'px'
    }
  }

  scene.render()
  await scene.whenReadyAsync()
  return { snapshot, event, stop, capture: () => controls.capture() }
}
