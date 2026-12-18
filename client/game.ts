import { busX } from '../shared/coach'
import { uniforms } from './team'
import { vortexReady } from '../shared/progression'
import { vortex } from '../shared/game'
import { emergence, lootName } from './emergence'
import { ProgressMenu } from './progressMenu'
import { closeMap } from './valleyMap'
import { selectedPower } from './shrineCard'
import { atGate, atService, nearby, available, offers, trialReward } from '../shared/survival'
import { crewStyle } from './crewStyle'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector'
import { wet } from '../shared/level'
import { buildWorld } from './world'
import { ignition, rageAge } from './rageEntry'
import { createHero } from './hero'
import { hazards } from './hazards'
import { crowd } from './crowd'
import { ElementFX } from './elements'
import { createEffects } from './effects'
import { Controls } from './input'
import { guardians } from './guardian'
import { storm } from './storm'
import { weatherMode } from './weatherMode'
import { Boom } from './camera'
import { Prediction, Timeline, blendPlayer } from './timeline'
import { el, feedback, updateHud } from './hud'
import { sound, ambience, listener, footstep } from './sound'
import {
  HZ,
  MATCH,
  DURATION,
  POWERS,
  SLASHES,
  type Gun,
  type Strike,
  coreTarget,
  DASH_RANGE,
  DASH_TICKS,
  RUN,
  groundAt,
  clear,
  type Motion,
  distance,
  type Player,
  type Point,
  type GameEvent,
  type Input,
  type Snapshot,
} from '../shared/game'

function bladeSound(step: Strike, where?: Point) {
  const clip = ([1, 1, 2, 3, 2, 1, 3, 2] as const)[step]
  sound(`slash${clip}`, where, {
    rate: [1, 1, 1, 1, 0.76, 1.23, 0.67, 1.15][step],
    gain: step === 6 ? 1.28 : 1,
  })
  if (step === 4 || step === 7) sound('dash', where, { rate: step === 4 ? 0.94 : 1.26, gain: 0.45 })
  if (step === 6) sound('collapse', where, { rate: 1.38, gain: 0.39 })
}
export function avatar(
  scene: Scene,
  partner: boolean,
  effects: ReturnType<typeof createEffects>,
  seat = Number(partner),
) {
  const model = createHero(scene, seat)
  const { root } = model
  let action: Parameters<typeof model.update>[3] = null
  let previousRage = Infinity
  let age = 0,
    facing = 0,
    first = true,
    grounded = true,
    boosted = false,
    prevSpeed = 0,
    brake = 0,
    pivot = 0
  return {
    root,
    fire(gun: Gun) {
      action = null
      model.fire(gun)
    },
    cameraDistance: model.cameraDistance,
    bladeTip: model.bladeTip,
    knuckle: model.knuckle,
    palm: model.palm,
    get ninja() {
      return model.ninja
    },
    reset(remote = partner) {
      partner = remote
      model.reset()
      previousRage = Infinity
      action = null
      first = grounded = true
      boosted = false
      prevSpeed = brake = pivot = 0
      root.setEnabled(false)
    },
    play(move: typeof action, yaw = root.rotation.y) {
      if (
        move === 'hurt' &&
        age < 0.32 &&
        (action?.startsWith('slash') || action === 'cut' || action === 'fire' || action === 'lightning')
      )
        return
      action = move
      facing = yaw
      age = 0
    },
    punch(step: Strike, yaw: number, contact: boolean) {
      action = null
      facing = root.rotation.y = yaw
      model.punch(step, contact)
    },
    contact(step: Strike, yaw: number) {
      action = `slash${step}`
      facing = yaw
      age = SLASHES[step].windup / HZ
    },
    align(move: typeof action, yaw: number) {
      // Preserve the local anticipation, align its contact to the server.
      if (action === move && age < 0.3) {
        facing = yaw
        age = Math.min(age, 0.03)
      } else this.play(move, yaw)
    },
    pose(p: Motion, player: Player, pitch: number, yaw: number, t: number, dt: number, anticipating = false, rain?: boolean) {
      const hp = player.hp || player.downed
      if (player.downed) action = null
      if (hp && action === 'dead') this.reset(partner)
      if (!hp && action !== 'dead') this.play('dead')
      root.setEnabled(action !== 'dead' || age < 0.75)
      if (!root.isEnabled()) return
      if (first) root.rotation.y = yaw
      const speed = hp ? Math.hypot(p.vx, p.vz) : 0
      const sprint = speed > RUN + 0.7 && !p.dashLeft
      const where = partner ? p : undefined
      const entry = rageAge(player.hp && !player.downed ? player.rageTicks : 0)
      if (entry < ignition && previousRage > entry) sound('charge', where, { rate: 1.35, gain: .87 })
      if (previousRage < ignition && entry >= ignition && entry < .75) {
        sound('collapse', where, { rate: 1.19, gain: .84 })
        sound('push', where, { rate: .82, gain: .61 })
      }
      previousRage = entry
      const water = rain ?? wet(p.x, p.z)
      const floor = groundAt(p.x, p.z)
      if (!first && hp) {
        if (p.grounded && !grounded) {
          sound('land', where)
          if (water) sound('splash', where)
          effects.groundContact('land', p, yaw, water)
        } else if (!p.grounded && grounded && p.vy > 0) {
          sound('jump', where)
          effects.groundContact('jump', { ...p, y: floor }, yaw, water)
        }
      }
      if (!first && p.boostTicks && !boosted && hp) {
        sound('jump', where, { rate: 1.31, gain: 0.84 })
        effects.burst('boost', p, yaw, 1)
      }
      boosted = !!p.boostTicks
      grounded = p.grounded
      first = false
      if (
        action &&
        action !== 'dead' &&
        age > (action === 'core' ? 1.06 : action?.startsWith('slash') ? 0.81 : 0.65)
      )
        action = null
      // Sprint into the travel direction. Keep strafes and dodges camera-relative
      // but retain the windup's facing through the contact frame.
      const moving = speed > 0.25
      const heading = Math.atan2(p.vx, p.vz)
      const angle = player.downed
        ? moving
          ? heading
          : yaw
        : action && age < (action === 'slash4' ? 0.48 : 0.32)
          ? facing
          : sprint
            ? heading
            : moving
              ? yaw
              : root.rotation.y
      const diff = angle - root.rotation.y
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff))
      // A hard change starts at the hips and shoulders. Limit the visual
      // turn speed, never the heading sent to the server for movement or hits.
      const rate = action ? 32 : 17
      const angularStep = Math.min(1 - Math.exp(-rate * dt), (rate * dt) / Math.max(0.001, Math.abs(turn)))
      root.rotation.y += turn * angularStep
      if (player.weapon !== 'katana' && !action) root.rotation.y = yaw
      pivot += (Math.max(-1, Math.min(1, turn * 1.25)) - pivot) * (1 - Math.exp(-22 * dt))
      root.position.set(p.x, p.y, p.z)
      const rel = heading - root.rotation.y
      if (speed < prevSpeed - 0.3 && !p.dashLeft)
        brake = Math.max(brake, Math.min(1, (prevSpeed - speed) / 2))
      model.update(t, dt, speed, action, age, {
        grounded: p.grounded,
        boxing: !!player.rageTicks && player.weapon === 'katana' && !player.downed && !p.dashLeft,
        rageAge: p.dashLeft ? undefined : entry,
        boostTicks: p.boostTicks,
        vy: p.vy,
        brake,
        height: Math.max(0, p.y - floor),
        forward: moving ? Math.cos(rel) : 0,
        right: moving ? Math.sin(rel) : 0,
        turn: pivot,
      })
      model.arm(player, pitch, dt, action)
      const foot = model.step
      if (foot && hp) {
        const splash = rain ?? wet(foot.x, foot.z)
        footstep(foot, sprint, partner ? foot : undefined, splash)
        effects.burst(splash ? 'splash' : 'step', foot, heading, sprint ? 1 : 0.5)
      }
      brake = Math.max(0, brake - dt * 5.6)
      // Hold the opening pose until the swing arrives, even on a slow link.
      age = anticipating && (action === 'slash1' || action === 'slash7') ? Math.min(0.03, age + dt) : age + dt
      prevSpeed = speed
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
  const camera = new FreeCamera('Aschenstadt', new Vector3(13, 3, -4), scene)
  camera.rotation.set(0.23, -Math.PI / 2, 0)
  camera.minZ = 0.04
  camera.maxZ = 190
  camera.fov = 1.02
  const valley = !['classic', 'horde', 'boss'].some(
    (key) => new URLSearchParams(location.search).get(key) === '1',
  )
  if (valley) await (await import('./roadside')).roadside(scene)
  const spirits = guardians(scene)
  const weather = valley ? storm(scene, software || quality.value === 'low') : undefined
  const environment = buildWorld(scene, valley)
  const effects = createEffects(scene)
  const elements = new ElementFX(scene)
  // Pool at most one rig per seat across rematches and room changes.
  type Actor = ReturnType<typeof avatar>
  const rigs: Actor[] = [avatar(scene, false, effects)]
  const actors = new Map<string, Actor>()
  let local = rigs[0]
  const tags = uniforms.map(({ accent }, seat) => {
    const tag = document.createElement('span')
    tag.className = 'partnerTag'
    tag.textContent = '◆  S' + (seat + 1)
    tag.style.color = accent
    tag.hidden = true
    el('partnerTags').append(tag)
    return tag
  })
  let judgeGait: { id: number; phase: number; stride: number; foot: number; travel: number } | undefined
  const groundFX = emergence(scene)
  const danger = hazards(scene)
  const enemies = crowd(scene, (p) => sound('bodyDrop', p))
  const controls = new Controls(canvas)
  const progressMenu = new ProgressMenu(controls)
  const notice = el('notice'),
    arrow = el('incoming')
  let timeline = new Timeline(),
    prediction = new Prediction(),
    boom = new Boom()
  let running = false,
    seq = 0,
    debt = 0,
    lastRender = 0,
    nextGroan = 0
  let showHint = true,
    reminder = 0,
    streak = 0,
    lastHit = 0,
    wave = 0,
    lastImpact = 0,
    recoil = 0,
    kick = 0
  let targets = 0,
    damage = 0,
    heads = 0
  let anticipation = 0
  let lastSever = -Infinity
  const contacts = new Map<string, Extract<GameEvent, { type: 'hit' }>>()
  const collapsed = new Set<string>()
  const chargeHands = new Map<string, number>()
  const bladeAudio = new Map<string, { due: number; step: Strike; where?: Point }>()
  let lastInput = 0,
    timer = 0
  let state: Snapshot, me: Player, watching: Player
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
    progressMenu.reset()
    closeMap()
    running = false
    window.clearInterval(timer)
    engine.stopRenderLoop()
    controls.release()
    ambience(false)
    effects.reset()
    elements.reset()
    contacts.clear()
    chargeHands.clear()
    collapsed.clear()
    bladeAudio.clear()
    anticipation = 0
    for (const actor of actors.values()) actor.reset()
    actors.clear()
    for (const tag of tags) tag.hidden = true
    groundFX.reset()
    danger.reset()
    enemies.reset()
    el('hud').hidden = true
  }

  function snapshot(s: Snapshot, id: string) {
    const previous = running ? state : undefined
    state = s
    me = state.players.find((p) => p.id === id)!
    if (previous?.run && s.run) {
      if (previous.run.bus && s.run.wave === 6) {
        controls.yaw = -0.61
        controls.pitch = 0.06
        boom = new Boom()
        timeline = new Timeline()
      }
      if (s.practice && s.practice.reset !== previous.practice?.reset) {
        timeline = new Timeline()
        elements.reset()
        enemies.reset()
        chargeHands.clear()
      }
      if (
        (s.practice && s.practice.reset !== previous.practice?.reset) ||
        (me.hp && previous.players.find((p) => p.id === id)?.hp === 0)
      ) {
        prediction = new Prediction()
        controls.yaw = me.yaw
        controls.pitch = me.pitch
        boom = new Boom()
      }
      const before = previous.players.find((p) => p.id === id)
      if (me.hp && before?.downed) sound('titanHeart', me)
      if (me.pickup && me.pickup.id !== before?.pickup?.id) {
        const cue = { heal: 'titanHeart', ammo: 'magazine', spark: 'charge', rune: 'unlockGate' } as const
        sound(cue[me.pickup.kind], me)
      }
      if (me.healedAt !== undefined && me.healedAt !== before?.healedAt) {
        el('vitals').animate(
          [
            { zIndex: 19, filter: 'drop-shadow(0 0 16px #59ffd1) brightness(1.9)', transform: 'scale(1.07)' },
            { zIndex: 19, filter: 'none', transform: 'scale(1)' },
          ],
          850,
        )
      }
      const prior = previous.players.find((p) => p.id === id)?.wallet
      if (Object.keys(previous.run.unlocked ?? {}).length < Object.keys(s.run.unlocked ?? {}).length) {
        sound('unlockGate')
      }
      if (s.run.nextWave && !previous.run.nextWave) sound('won')
      if (
        prior &&
        me.wallet &&
        me.wallet.marks < prior.marks &&
        (me.progress?.owned.length ?? 0) > (before?.progress?.owned.length ?? 0)
      )
        sound('unlockGate', me)
      if (prior?.refills !== me.wallet?.refills) {
        sound('magazine')
        sound('weaponBuy')
      }
      if (!previous.run.powered && s.run.powered) sound('unlockGate')
      if (prior && Object.keys(prior.runes ?? {}).length < Object.keys(me.wallet?.runes ?? {}).length) {
        sound('clang')
        sound('titanHeart')
      }
      if (previous.run.arc?.start !== s.run.arc?.start) sound('charge')
      if (previous.run.trial?.status !== s.run.trial?.status && s.run.trial?.status === 'won') sound('won')
      if (prior && prior.gun !== me.wallet?.gun) sound('weaponBuy')
      if (prior && !prior.heart && me.wallet?.heart) {
        sound('titanHeart')
        el('vitals').animate(
          [
            { transform: 'scale(1)', boxShadow: '0 0 0 transparent' },
            { transform: 'scale(1.09)', boxShadow: '0 0 42px #73ffba' },
            { transform: 'scale(1)' },
          ],
          850,
        )
      }
    }
    watching = me.hp || me.downed ? me : (state.players.find((p) => p.hp) ?? me)
    for (const [key, actor] of actors) {
      if (s.players.some((p) => p.id === key)) continue
      actor.reset()
      actors.delete(key)
      contacts.delete(key)
      bladeAudio.delete(key)
      chargeHands.delete(key)
    }
    for (const p of s.players) {
      if (actors.has(p.id)) continue
      const actor = (rigs[p.seat] ??= avatar(scene, p.id !== id, effects, p.seat))
      actor.reset(p.id !== id)
      actors.set(p.id, actor)
    }
    local = actors.get(id)!
    if (!running) {
      prediction = new Prediction()
      timeline = new Timeline()
      boom = new Boom()
      controls.yaw = me.yaw
      controls.pitch = me.pitch
      seq = debt = reminder = nextGroan = wave = streak = lastHit = recoil = kick = 0
      if (profile) {
        for (const key of ['slash', 'bladeHits', 'pullHits', 'cutHits', 'pushHits', 'dodge'])
          canvas.dataset[key] = '0'
      }
      showHint = true
      notice.textContent = ''
      running = true
      el('hud').hidden = false
      resize()
      ambience(true)
      sound('draw')
      lastInput = lastRender = performance.now()
      timer = window.setInterval(pump, 1000 / HZ)
      engine.runRenderLoop(render)
    }
    const current = state.run?.wave ?? 1 + Math.floor((MATCH - state.left) / (20 * HZ))
    if (wave !== current) {
      wave = current
      sound('start')
    }
    // Optional, read-only capture for the offline animation inspection.
    if (profile) canvas.dispatchEvent(new CustomEvent('game-frame', { detail: s }))
    timeline.push(state)
    prediction.reconcile(me)
    progressMenu.update(state, me)
    updateHud(state, me, watching)
  }

  function event(e: GameEvent) {
    if (!running) return
    if (profile) canvas.dispatchEvent(new CustomEvent('game-frame', { detail: e }))
    if (e.type === 'attack') {
      if (e.cue === 'blast') {
        elements.explode(e)
        sound('collapse', e, { rate: 0.68, gain: 1.28 })
        sound('wall', e)
        boom.impact(0.061 * Math.max(0, 1 - distance(e, me) / 17))
        return
      }
      if (e.cue === 'iceBreak') {
        elements.impact(e, true)
        return sound('clang', e, { rate: 1.48, gain: 0.81 })
      }
      if (e.cue === 'detonate') {
        elements.impact(e)
        return sound('push', e, { rate: 1.13, gain: 0.81 })
      }
      if (e.cue === 'conjure') return sound('collapse', e, { rate: 1.36, gain: 0.81 })
      if (e.cue === 'bell') {
        return sound('attack', e, { rate: 0.86, gain: 1.45 })
      }
      if (e.cue === 'quake') {
        sound('wall', e)
        sound('bodyDrop', e)
        boom.impact(0.028)
        return sound('push', e)
      }
      if (e.cue === 'swoop') return sound('slash3', e)
      if (e.cue === 'break') return sound('clang', e)
      if (e.cue === 'stampede') return sound('attack', e, { rate: 0.94, gain: 1.55 })
      if (e.cue === 'gurgle') {
        sound('groan', e)
        return sound('splash', e)
      }
      if (e.cue === 'spit' || e.cue === 'sizzle') return sound('splash', e)
      return sound('attack', e)
    }
    const self = e.player === me.id
    if (profile && self) {
      // Only confirmed, local actions are counted in browser acceptance runs.
      const d = canvas.dataset
      if (e.type === 'slash') d.slash = String(e.step)
      if (e.type === 'dash') {
        d.dodge = String(Number(d.dodge) + 1)
        d.evaded = String(state.enemies.some((enemy) => enemy.attacking))
      }
      if (e.type === 'hit') {
        const key = e.source === 'katana' ? 'bladeHits' : e.source + 'Hits'
        d[key] = String(Number(d[key] ?? 0) + 1)
      }
    }
    const actor = actors.get(e.player)
    const where = self ? undefined : e
    const now = performance.now()
    switch (e.type) {
      case 'reload':
        sound(
          e.gun === 'mg' || e.gun === 'rifle' ? 'rifleReload' : e.gun === 'pistol' ? 'magazine' : 'shell',
          where,
        )
        break
      case 'shot':
        actor?.fire(e.gun)
        sound(e.gun, where)
        if (self) {
          targets = damage = heads = 0
          showHint = false
          recoil = e.gun === 'shotgun' ? 0.049 : e.gun === 'mg' || e.gun === 'rifle' ? 0.012 : 0.021
          kick = recoil * 0.67
        }
        break
      case 'swing': {
        if (e.punch) {
          bladeAudio.delete(e.player)
          actor?.punch(e.step, e.yaw, false)
          if (self) anticipation = 0
          break
        }
        const name = `slash${e.step}` as const
        if (self) {
          showHint = false
          anticipation = 0
        }
        if (!actor) return
        actor.align(name, e.yaw)
        effects.windup(name, actor.root.position, e.yaw)
        bladeAudio.set(e.player, {
          due: now + (1000 * SLASHES[e.step].windup) / HZ - 50,
          step: e.step,
          where,
        })
        break
      }
      case 'slash': {
        if (e.punch) {
          actor?.punch(e.step, e.yaw, true)
          elements.punch(e,e.yaw,e.range,e.step === 1 ? -1 : 1)
          sound('push',where,{rate:e.step === 1 ? 1.32 : 1.14,gain:.81})
          sound('hit',where,{rate:.73,gain:.87})
          if (self) { kick=.056;boom.impact(.021) }
          break
        }
        actor?.contact(e.step, e.yaw)
        const name = `slash${e.step}` as const
        if (bladeAudio.delete(e.player)) bladeSound(e.step, where)
        effects.burst(name, e, e.yaw, e.range, e.step === 4 ? actor?.root.position : undefined)
        if (e.range < SLASHES[e.step].range - 0.16) {
          const wall = { x: e.x + Math.sin(e.yaw) * e.range, y: e.y + 1, z: e.z + Math.cos(e.yaw) * e.range }
          effects.burst('wall', wall, e.yaw, 1)
          sound('clang', wall)
        }
        if (self) {
          kick = e.step === 6 ? 0.091 : e.step === 3 ? 0.067 : 0.024
          boom.impact(e.step === 6 ? 0.044 : e.step === 3 ? 0.022 : 0.008)
        }
        break
      }
      case 'windup':
        if (self) showHint = false
        if (!actor) return
        actor.play(e.power, e.yaw)
        if (e.power === 'blood') {
          sound('charge', where, { rate: 0.66, gain: 0.65 })
          break
        }
        if (e.power === 'black') sound('charge', where, { gain: 0.55, rate: 0.77 })
        if (e.power === 'black' || e.power === 'lightning' || e.power === 'fire')
          elements.charge(e.player, e.power)
        else effects.windup(e.power, actor.root.position, e.yaw)
        if (e.power === 'cut' || e.power === 'fire' || e.power === 'lightning') sound('charge', where)
        if (e.power === 'core') {
          collapsed.delete(e.player)
          chargeHands.set(e.player, now)
          sound('charge', where, true)
        }
        break
      case 'cast':
        if (e.power === 'blood') {
          if (e.knot) elements.bind(e.player, e.knot)
          sound('pull', where, { rate: 0.76, gain: 0.92 })
          sound('slash1', where, { rate: 0.77, gain: 0.65 })
          if (self) boom.impact(0.021)
          break
        }
        if (e.vortex) {
          if (e.vortex === 'draw') {
            actor?.play('pull', e.yaw)
            sound('pull', e, { rate: 0.63, gain: 1.04 })
            sound('charge', e, { rate: 0.82, gain: 0.62 })
          } else {
            actor?.play('push', e.yaw)
            sound('collapse', e, { rate: 0.68, gain: 1.02 })
            sound('push', e, { rate: 0.91, gain: 0.87 })
            boom.impact(0.042 * Math.max(0, 1 - distance(me, e) / 18))
          }
          if (self) showHint = false
          break
        }
        if (e.inferno || e.power === 'fire') {
          elements.wave(
            e.player,
            (e.inferno ? actor?.palm() : actor?.bladeTip()) ?? e,
            e.yaw,
            e.range,
            !!e.inferno,
            me.passages,
            e.elementEnd,
          )
          sound('collapse', where, { gain: 0.71, rate: 1.28 })
        }
        if (e.power === 'black') {
          elements.blackCast(e.player, e)
          sound('collapse', e, { gain: 0.83, rate: 0.69 })
        } else if (e.power === 'fire') sound('push', where, { gain: 0.8, rate: 0.73 })
        else if (e.power === 'lightning') {
          elements.strike(
            e.player,
            actor?.bladeTip() ?? e,
            e.chain?.length ? e.chain : e.elementEnd ? [e.elementEnd] : [],
          )
          sound('lightning', where)
        } else if (e.power === 'core') {
          if (self) effects.preview(null)
          sound('pull', where)
          sound('core', { x: e.x + Math.sin(e.yaw) * e.range, z: e.z + Math.cos(e.yaw) * e.range })
        } else {
          sound(e.power, where)
          effects.burst(e.power, e, e.yaw, e.range)
        }
        if (self) {
          kick = e.power === 'cut' ? 0.085 : 0.05
          boom.impact(
            e.power === 'lightning' ? 0.039 : e.power === 'fire' ? 0.031 : e.power === 'pull' ? 0.009 : 0.019,
          )
        }
        break
      case 'dash':
        if (actor) effects.cancelBlade(actor.root.position)
        bladeAudio.delete(e.player)
        if (!self) {
          actor?.play('dash', e.yaw)
          effects.burst('dash', e, e.yaw, DASH_RANGE)
          sound('dash', e)
        }
        break
      case 'collapse':
        collapsed.add(e.player)
        sound('collapse', e)
        sound('push', e)
        effects.burst('collapse', e, 0, 5.5)
        boom.impact(0.035 * Math.max(0, 1 - distance(e, me) / 20))
        break
      case 'hit': {
        if (e.source === 'black' && !e.kill) break
        enemies.hit(e)
        if (e.zone === 'heart') sound('clang', e)
        if (actor && e.source === 'katana' && e.blade) {
          const prior = contacts.get(e.player)
          if (
            !prior ||
            (e.kill && !prior.kill) ||
            (prior.kill === e.kill && distance(actor.root.position, e) < distance(actor.root.position, prior))
          )
            contacts.set(e.player, e)
        }
        const kind = e.source === 'wall' ? 'wall' : e.kill ? 'kill' : 'hit'
        if (e.source === 'black' || e.source === 'lightning' || e.source === 'fire') break
        effects.blood(e)
        effects.burst(kind, e.impact ?? { ...e, y: e.y + 1 }, e.yaw, 1)
        if ((e.blade?.reaction === 'diagonal' || e.zone === 'head') && e.kill) {
          if (now - lastSever > 42) sound('sever', e)
          lastSever = lastImpact = now
        } else if (e.source !== 'collapse' && now - lastImpact > 42) {
          if (e.source === 'katana') sound('bladeHit', e)
          else sound(kind, e)
          lastImpact = now
        }
        if (!self) break
        if (e.zone) {
          const mark = el('confirm')
          targets++
          damage += e.damage
          if (e.zone === 'head') heads++
          mark.textContent =
            (targets > 1 ? targets + ' ZIELE' : heads ? 'KOPFTREFFER' : 'TREFFER') + '  ' + damage
          mark.style.color = heads ? '#ffb255' : '#fff'
          mark.getAnimations().forEach((a) => a.cancel())
          mark.animate(
            [{ opacity: 1 }, { opacity: 1, offset: 0.64 }, { opacity: 0, translate: '0 -9px' }],
            740,
          )
        }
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
        actor?.play('hurt')
        sound('hurt', where)
        if (self) {
          feedback('hurt')
          boom.impact(0.03)
        }
        break
    }
  }

  function advance() {
    if (state.run?.bus?.departure) return
    const input = controls.read(state.round, ++seq, true, !!me.rageTicks)
    if (me.downed || me.frozenTicks) {
      send({
        ...input,
        jump: false,
        dash: false,
        sprint: false,
        melee: false,
        held: false,
        power: null,
        grenade: false,
        buy: undefined,
        equip: undefined,
        reload: false,
        revive: false,
        activateRage: false,
      })
      prediction.push(input)
      return
    }
    if (me.wallet && input.equip === 'pistol') input.equip = me.wallet.gun
    if (input.buy === 'shotgun' && state.run) {
      const card = selectedPower(me, state)
      const gate = atGate(me)
      if (card) {
        input.shrineCard = card
        input.buy = undefined
      } else if (gate) input.buy = gate.id
      else if (nearby(me, 'heart')) input.buy = 'heart'
      else input.buy = atService(me) ?? input.buy
    }
    if (
      input.buy &&
      state.run &&
      me.wallet &&
      available(state.run, me, input.buy, state.tick) &&
      nearby(me, input.buy) &&
      me.wallet.marks < offers[input.buy].price
    ) {
      const offer = el('offer')
      offer.animate(
        [
          { color: '#ff8766', borderColor: '#ff8766' },
          { color: '#ffdfad', borderColor: '#d5975666' },
        ],
        650,
      )
    }
    send(input)
    prediction.push(input)
    if (
      !me.rageTicks &&
      (input.equip ?? me.weapon) === 'katana' &&
      input.melee &&
      !input.dash &&
      !me.combo &&
      !prediction.position.dashLeft &&
      performance.now() > anticipation
    ) {
      local.play(prediction.position.grounded ? 'slash1' : 'slash7', input.yaw)
      anticipation = performance.now() + 280
    }
    if (input.dash && prediction.position.dashLeft === DASH_TICKS - 1) {
      local.play('dash', input.yaw)
      effects.burst('dash', prediction.position, prediction.position.dashYaw, DASH_RANGE)
      sound('dash')
      kick = 0.12
    }
    if (
      input.power &&
      !me.rageTicks &&
      me.energy <
        (input.power === 'pull' && vortexReady(me, state.practice) ? vortex.cost : POWERS[input.power].cost)
    )
      reminder = performance.now() + 800
    if (input.power === 'core' && !me.cooldowns.core && me.energy >= POWERS.core.cost) {
      effects.preview(coreTarget({ ...prediction.position, ...input }))
    }
  }

  function warning(eye: Point, yaw: number, t: number) {
    let closest = Infinity,
      bearing = 0,
      threat = 5
    let monster: (typeof state.enemies)[number] | undefined
    for (const e of state.enemies) {
      const d = distance(eye, e)
      if (d < closest) {
        closest = d
        monster = e
      }
      if (e.pulled || e.stagger || d >= threat || (state.run && !clear(eye, e))) continue
      const angle = Math.atan2(e.x - eye.x, e.z - eye.z) - yaw
      if (Math.cos(angle) < 0.45) {
        threat = d
        bearing = angle
      }
    }
    arrow.hidden = threat === 5
    if (!arrow.hidden) arrow.style.transform = 'rotate(' + bearing + 'rad)'
    if (monster && t >= nextGroan) {
      if (monster.kind !== 'hammerBoss') sound('groan', monster)
      else if (!monster.attacking) sound('groan', monster, { rate: 0.9, gain: 1.24 })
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
      if (me.hp > 0 || me.downed) advance()
      debt--
    }
  }

  function render() {
    const now = performance.now()
    const dt = Math.min(0.16, (now - lastRender) / 1000)
    lastRender = now
    const t = now / 1000
    pump()
    for (const [id, clip] of bladeAudio) {
      if (clip.due > now) continue
      bladeSound(clip.step, clip.where)
      bladeAudio.delete(id)
    }
    el('resume').hidden = controls.modal || controls.active
    const { a, b, alpha } = timeline.sample(dt)
    const input = controls.read(state.round, seq + 1, false)
    const clock = a.tick + (b.tick - a.tick) * alpha
    const ride = a.run?.bus
    const hero = ride?.departure
      ? { ...me, x: busX(ride, clock) + 3 - 1.5 * a.players.findIndex((p) => p.id === me.id), y: 0, z: -60 }
      : me.hp || me.downed
        ? prediction.sample(input, debt)
        : me
    // Only the original harbour uses the flooded walkway bounds.
    const rain = valley ? weatherMode(a.run?.wave, !!ride?.departure, hero.x) === 'storm' : undefined
    spirits.begin()
    spirits.pose(me, hero, controls.yaw, clock)
    local.pose(hero, me, controls.pitch, controls.yaw, t, dt, now < anticipation, rain)
    let eye = hero,
      yaw = controls.yaw,
      pitch = controls.pitch
    for (const teammate of state.players) {
      if (teammate.id === me.id) continue
      const before = a.players.find((p) => p.id === teammate.id) ?? teammate
      const after = b.players.find((p) => p.id === teammate.id) ?? teammate
      const partner = blendPlayer(before, after, alpha)
      spirits.pose(teammate, partner, partner.yaw, clock)
      actors.get(teammate.id)!.pose(partner, teammate, partner.pitch, partner.yaw, t, dt, false, rain)
      if (teammate === watching) {
        eye = partner
        yaw = partner.yaw
        pitch = partner.pitch
      }
    }
    spirits.end()
    const sprint = eye.grounded && !eye.dashLeft && Math.hypot(eye.vx, eye.vz) > RUN + 0.7
    const view = boom.pose(eye, yaw, pitch, sprint, dt, t)
    camera.position.set(view.x, view.y, view.z)
    const inside =
      ride &&
      (ride.departure ||
        (clock - ride.arrival >= 5 * HZ && eye.x < -11 && eye.x > -21 && Math.abs(eye.z + 60) < 0.8))
    if (inside) camera.position.set(eye.x, 2.1, eye.z)
    const gap = inside ? 0 : distance(eye, view)
    for (const [id, actor] of actors) actor.cameraDistance(id === watching.id ? gap : Infinity)
    const cores = a.cores
      .filter((c) => !collapsed.has(c.owner))
      .map((c) => {
        const next = b.cores.find((v) => v.owner === c.owner)
        if (!next) return { ...c }
        return {
          ...c,
          x: c.x + (next.x - c.x) * alpha,
          y: c.y + (next.y - c.y) * alpha,
          z: c.z + (next.z - c.z) * alpha,
          life: c.life + (next.life - c.life) * alpha,
        }
      })
    const hands = []
    for (const [id, start] of chargeHands) {
      const actor = actors.get(id)!,
        age = (now - start) / 1000
      const core = cores.find((c) => c.owner === id)
      if (age > 1.3 || (core && (core.duration ?? DURATION) - core.life >= 5)) {
        chargeHands.delete(id)
        continue
      }
      const palm = actor.palm()
      if (core) {
        const blend = Math.min(1, ((core.duration ?? DURATION) - core.life) / 5)
        core.x = palm.x + (core.x - palm.x) * blend
        core.y = palm.y + (core.y - palm.y) * blend
        core.z = palm.z + (core.z - palm.z) * blend
      } else if (age > 0.068)
        hands.push({
          x: palm.x,
          y: palm.y,
          z: palm.z,
          radius: 0.05 + 0.17 * Math.min(1, age / 0.56),
          compression: 0,
        })
    }
    camera.rotation.set(inside ? pitch : view.pitch - recoil, yaw, view.roll)
    recoil *= Math.exp(-16 * dt)
    kick *= Math.exp(-8 * dt)
    camera.fov = view.fov + kick
    listener(eye, yaw)
    warning(eye, yaw, t)
    for (const enemy of a.enemies) {
      if (!enemy.falling || enemy.height <= 0) continue
      const next = b.enemies.find((v) => v.id === enemy.id)
      if (next && next.height === 0 && alpha >= 0.5 && now - lastImpact > 95) {
        sound('wall', enemy)
        lastImpact = now
      }
    }
    const giant = a.enemies.find((e) => e.kind === 'hammerBoss')
    if (giant) {
      const next = b.enemies.find((e) => e.id === giant.id)
      const start = giant.travel ?? 0
      const travel = start + ((next?.travel ?? start) - start) * alpha
      if (judgeGait?.id !== giant.id) {
        const { phase, stride } = crewStyle(giant.id, 'hammerBoss')
        judgeGait = { id: giant.id, phase, stride, foot: -1, travel }
      }
      // Match the two foot plants of the interpolated animation cycle.
      const foot = Math.floor(2 * (judgeGait.phase + travel / judgeGait.stride))
      if (foot !== judgeGait.foot && travel > judgeGait.travel) {
        const running = travel - judgeGait.travel > dt * 3.4
        footstep(giant, running, giant, rain)
        sound('land', giant, { rate: running ? 0.9 : 0.78, gain: running ? 0.84 : 0.63 })
      }
      judgeGait.foot = foot
      judgeGait.travel = travel
    } else judgeGait = undefined
    danger.update(a, a.tick + (b.tick - a.tick) * alpha)
    enemies.update(t, dt, a, b, alpha, eye, view)
    for (const [id, hit] of contacts) {
      const tip = actors.get(id)!.bladeTip()
      if (hit.blade && hit.blade.step !== 'cut') effects.edge(tip, hit, hit.blade.step)
    }
    contacts.clear()

    groundFX.update(a, clock, me)
    elements.update(
      t,
      dt,
      a,
      (id, blade, grip) => (blade ? actors.get(id)?.bladeTip(grip) : actors.get(id)?.palm()),
      clock,
      cores,
      b,
      alpha,
      (id) => actors.get(id)?.knuckle(),
    )
    effects.update(t, dt, cores, hands, elements.heat)
    environment(t, a.run, clock, weather?.(a.run, clock, camera.position))
    const trial = state.run?.trial
    const collected = me.pickup && state.tick - me.pickup.tick < 48
    notice.classList.toggle('collected', !!collected)
    const message = collected
      ? lootName[me.pickup!.kind] + ' eingesammelt'
      : (state.run?.bountyUntil ?? 0) > state.tick
        ? 'STURMRIESE   +240 ◆ FÜR ALLE'
        : state.run?.tempest && state.tick - state.run.tempest.at < 105
          ? weatherMode(state.run.wave, !!state.run.bus?.departure, camera.position.x) === 'storm'
            ? 'BLITZEINSCHLAG   /   STURMRIESEN'
            : 'STURMRIESEN IM ANMARSCH'
          : trial?.status === 'active'
            ? 'WINDHOF   /   EISENRICHTER   ·   ' + Math.ceil((trial.end - state.tick) / HZ) + ' s'
            : trial && state.tick - trial.end < 3 * HZ
              ? trial.status === 'won'
                ? 'PRÜFUNG BESTANDEN   +' + trialReward + ' ◆'
                : 'PRÜFUNG ABGELAUFEN'
              : now < reminder
                ? 'Zu wenig Energie'
                : controls.dragMode
                  ? 'Kamera mit gedrücktem Mausrad drehen'
                  : !state.run && state.left > MATCH - 4 * HZ && showHint
                    ? me.weapon !== 'katana'
                      ? 'LMT  Schuss   /   R  Nachladen   /   1  Katana'
                      : 'Sog mit RMT  ·  Dann 3 × Linksklick'
                    : ''
    if (notice.textContent !== message) notice.textContent = message
    if (profile) engine._drawCalls.fetchNewFrame()
    scene.render()
    if (profile) {
      canvas.dataset.x = String(me.x)
      canvas.dataset.z = String(me.z)
      canvas.dataset.y = String(me.y)
      canvas.dataset.grounded = String(me.grounded)
      canvas.dataset.ninja = String(local.ninja)
      canvas.dataset.heroes = String(actors.size)
      canvas.dataset.watching = String(watching.seat + 1)
      canvas.dataset.speed = String(Math.hypot(me.vx, me.vz))
      canvas.dataset.vy = String(me.vy)
      canvas.dataset.draws = String(engine._drawCalls.current)
      canvas.dataset.enemies = String(state.enemies.length)
      canvas.dataset.nearest = String(Math.min(...state.enemies.map((e) => distance(me, e))))
      canvas.dataset.life = String(me.hp)
      canvas.dataset.threats = String(
        state.enemies.filter(
          (e) => e.attacking && (e.x - me.x) * Math.sin(me.yaw) + (e.z - me.z) * Math.cos(me.yaw) > 0,
        ).length,
      )
      canvas.dataset.triangles = String(scene.getActiveIndices() / 3)
    }
    for (const tag of tags) tag.hidden = true
    for (const p of state.players) {
      if ((!p.hp && !p.downed) || p.id === watching.id) continue
      const anchor = actors.get(p.id)!.root.position.clone()
      anchor.y += p.downed ? 1.18 : 2.25
      const pos = Vector3.Project(
        anchor,
        Matrix.IdentityReadOnly,
        scene.getTransformMatrix(),
        camera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight),
      )
      if (
        pos.z < 0 ||
        pos.z > 1 ||
        pos.y < 0 ||
        pos.y > canvas.clientHeight ||
        pos.x < 0 ||
        pos.x > canvas.clientWidth
      )
        continue
      const tag = tags[p.seat]
      tag.textContent = p.downed
        ? '✚  S' + (p.seat + 1) + ' · ' + Math.round(distance(me, p)) + ' m'
        : '◆  S' + (p.seat + 1)
      tag.style.color = p.downed ? '#ff8b70' : uniforms[p.seat].accent
      tag.hidden = false
      tag.style.left = pos.x + 'px'
      tag.style.top = pos.y + 'px'
    }
  }

  scene.render()
  await scene.whenReadyAsync()
  return { snapshot, event, stop, capture: () => controls.capture() }
}
