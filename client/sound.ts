import { icon } from './icons'
import type { Point } from '../shared/game'
import { BLOCKS, groundAt, wet } from '../shared/level'

// Dry gain, priority, maximum simultaneous voices, number of recorded takes.
const mix = {
  lightning: [0.85, 4, 3, 1],
  unlockGate: [0.64, 4, 1, 1],
  weaponBuy: [0.6, 4, 1, 1],
  titanHeart: [0.62, 4, 1, 1],
  pistol: [0.93, 4, 4, 3],
  rifle: [0.74, 4, 5, 4],
  mg: [0.67, 4, 4, 5],
  rifleReload: [0.57, 3, 2, 1],
  shotgun: [0.98, 4, 3, 2],
  magazine: [0.58, 3, 2, 1],
  shell: [0.55, 3, 2, 1],
  click: [0.44, 2, 1, 1],
  draw: [0.52, 3, 1, 1],
  slash1: [0.48, 3, 2, 1],
  slash2: [0.48, 3, 2, 1],
  slash3: [0.63, 3, 2, 1],
  bladeHit: [0.51, 3, 2, 2],
  sever: [0.69, 4, 2, 1],
  bodyDrop: [0.39, 2, 3, 1],
  clang: [0.45, 2, 2, 1],
  jump: [0.38, 2, 2, 1],
  land: [0.44, 2, 2, 1],
  splash: [0.28, 1, 2, 3],
  step: [0.19, 0, 2, 3],
  sprint: [0.23, 0, 2, 3],
  steelStep: [0.19, 0, 2, 3],
  steelSprint: [0.23, 0, 2, 3],
  groan: [0.28, 1, 3, 3],
  attack: [0.37, 3, 3, 2],
  hit: [0.47, 2, 2, 2],
  kill: [0.37, 2, 2, 2],
  wall: [0.39, 2, 2, 1],
  hurt: [0.62, 4, 1, 1],
  dash: [0.51, 3, 2, 1],
  push: [0.8, 3, 2, 1],
  pull: [0.58, 3, 2, 1],
  charge: [0.48, 3, 2, 1],
  cut: [0.83, 4, 2, 1],
  core: [0.45, 3, 2, 1],
  collapse: [0.81, 4, 2, 1],
  start: [0.5, 4, 1, 1],
  lost: [0.58, 4, 1, 1],
  won: [0.62, 4, 1, 1],
} as const
export type SoundKey = keyof typeof mix
type Track = {
  source: AudioBufferSourceNode
  gain: GainNode
  panner?: PannerNode
}
type Voice = Track & {
  key: SoundKey
  priority: number
}

const voices = new Set<Voice>()
const buffers = new Map<string, AudioBuffer>()
const takes = new Map<SoundKey, number>()
let audio: AudioContext | undefined
let output: GainNode
let gravityMix: GainNode
let bus: DynamicsCompressorNode
let playing = false
const wreck = BLOCKS.find((block) => block.kind === 'wreck')
const loops = new Map<string, Track>()
let listenerX = 0,
  listenerZ = 0

const soundButton = document.querySelector<HTMLButtonElement>('#audio')!
const volume = document.querySelector<HTMLInputElement>('#volume')!
const sensitivity = document.querySelector<HTMLInputElement>('#sens')!
let muted = localStorage.getItem('muted') === 'true'
export const mouseScale = () => Number(sensitivity.value) * 0.000023

function settings() {
  const off = muted || !Number(volume.value)
  soundButton.innerHTML = icon(off ? 'muted' : 'sound')
  soundButton.title = off ? 'Ton einschalten' : 'Ton ausschalten'
  soundButton.setAttribute('aria-label', soundButton.title)
  document.getElementById('volValue')!.textContent = volume.value + ' %'
  document.getElementById('sensValue')!.textContent = sensitivity.value + ' %'
  localStorage.setItem('muted', String(muted))
  localStorage.setItem('volume', volume.value)
  localStorage.setItem('sensitivity', sensitivity.value)
  if (audio) output.gain.setTargetAtTime(off ? 0 : Number(volume.value) / 100, audio.currentTime, 0.01)
}
volume.value = localStorage.getItem('volume') ?? '60'
sensitivity.value = localStorage.getItem('sensitivity') ?? '100'
soundButton.onclick = () => {
  muted = !muted && Number(volume.value) > 0
  if (Number(volume.value) === 0) volume.value = '60'
  settings()
}
sensitivity.oninput = settings
volume.oninput = () => {
  muted = false
  settings()
}
settings()

function filename(key: SoundKey, take: number) {
  return mix[key][3] > 1 ? key + '-' + (take + 1) : key
}

async function load(context: AudioContext, name: string) {
  try {
    const response = await fetch('/audio/' + name + '.mp3')
    if (!response.ok) throw new Error(String(response.status))
    buffers.set(name, await context.decodeAudioData(await response.arrayBuffer()))
    if (playing && (name === 'harbour' || name === 'wreck')) ambience(true)
  } catch (error) {
    console.warn('Ton konnte nicht geladen werden', name, error)
  }
}

function unlock() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    output = audio.createGain()
    output.gain.value = muted ? 0 : Number(volume.value) / 100
    bus = audio.createDynamicsCompressor()
    bus.threshold.value = -12
    bus.knee.value = 9
    bus.ratio.value = 5
    bus.release.value = 0.17
    gravityMix = audio.createGain()
    bus.connect(gravityMix).connect(output).connect(audio.destination)
    for (const key of Object.keys(mix) as SoundKey[]) {
      for (let i = 0; i < mix[key][3]; i++) void load(audio, filename(key, i))
    }
    void load(audio, 'rain')
    void load(audio, 'thunder')
    void load(audio, 'harbour')
    if (wreck) void load(audio, 'wreck')
  }
  if (audio.state === 'suspended') void audio.resume()
}
document.addEventListener('pointerdown', unlock)
document.addEventListener('keydown', unlock)
document.addEventListener('click', (e) => {
  if ((e.target as Element).closest('button')) sound('click')
})

// Game forward is +Z. Web Audio looks along -Z by default.
export function listener(position: Point, yaw: number) {
  listenerX = position.x
  listenerZ = position.z
  if (!audio) return
  const head = audio.listener
  head.positionX.value = listenerX
  head.positionZ.value = -listenerZ
  head.forwardX.value = Math.sin(yaw)
  head.forwardZ.value = -Math.cos(yaw)
}

function fade(track: Track, now: number, duration: number) {
  track.gain.gain.setTargetAtTime(0, now, duration / 6)
  track.source.stop(now + duration)
}

function route(track: Track, position?: Point, radius = 4) {
  const { source, gain } = track
  source.connect(gain)
  if (!position) {
    gain.connect(bus)
    return
  }
  const panner = source.context.createPanner()
  panner.panningModel = 'equalpower'
  panner.refDistance = radius
  panner.positionX.value = position.x
  panner.positionZ.value = -position.z
  track.panner = panner
  gain.connect(panner).connect(bus)
}

function disconnect(track: Track) {
  track.source.disconnect()
  track.gain.disconnect()
  track.panner?.disconnect()
}

// Sample the surface at foot contact. Only remote players need spatial audio.
export function footstep({ x, z }: Point, sprint: boolean, where?: Point, water = wet(x, z)) {
  if (water) return sound('splash', where)
  if (groundAt(x, z) > 0) return sound(sprint ? 'steelSprint' : 'steelStep', where)
  sound(sprint ? 'sprint' : 'step', where)
}

export function sound(
  key: SoundKey,
  position?: Point,
  playback: boolean | { rate: number; gain: number } = false,
) {
  if (!audio || muted || !Number(volume.value)) return
  const [level, rank, limit, count] = mix[key]
  const distance = position ? Math.hypot(position.x - listenerX, position.z - listenerZ) : 0
  if (distance > 30) return
  const take = takes.get(key) ?? 0
  const buffer = buffers.get(filename(key, take))
  if (!buffer) return

  // Keep the closest impacts of a multi-target attack. Protect the player's
  // own feedback against a crowd of simultaneous footsteps and groans.
  const priority = rank + (position ? 1 - distance / 30 : 1)
  let weakest: Voice | undefined
  let similar: Voice | undefined
  let active = 0
  for (const voice of voices) {
    if (!weakest || voice.priority < weakest.priority) weakest = voice
    if (voice.key !== key) continue
    active++
    if (!similar || voice.priority < similar.priority) similar = voice
  }
  const victim = active >= limit ? similar : voices.size >= 16 ? weakest : undefined
  if (victim) {
    if (victim.priority > priority) return
    voices.delete(victim)
    fade(victim, audio.currentTime, 0.025)
  }

  takes.set(key, (take + 1) % count)
  const source = audio.createBufferSource()
  source.buffer = buffer
  const gain = audio.createGain()
  gain.gain.value = level
  const voice: Voice = { key, source, gain, priority }
  route(voice, position, key === 'core' || key === 'collapse' ? 10 : 4)
  voices.add(voice)
  source.onended = () => {
    voices.delete(voice)
    disconnect(voice)
  }
  if (typeof playback === 'object') {
    source.playbackRate.value = playback.rate
    gain.gain.value *= playback.gain
  } else if (playback) {
    const now = audio.currentTime
    source.playbackRate.setValueAtTime(0.57, now)
    source.playbackRate.exponentialRampToValueAtTime(1.17, now + 0.68)
  }
  if (key === 'core') {
    const now = audio.currentTime
    // Briefly duck the entire mix, including rain, before the server impact.
    const levelBus = gravityMix.gain
    levelBus.setValueAtTime(1, now + 2.78)
    levelBus.linearRampToValueAtTime(0.14, now + 2.88)
    levelBus.setValueAtTime(0.14, now + 2.965)
    levelBus.linearRampToValueAtTime(1, now + 2.995)
    source.loop = true
    source.playbackRate.setValueAtTime(0.78, now)
    source.playbackRate.linearRampToValueAtTime(1.13, now + 2.42)
    source.playbackRate.linearRampToValueAtTime(0.52, now + 2.86)
    gain.gain.setValueAtTime(level, now + 2.35)
    gain.gain.linearRampToValueAtTime(level * 1.34, now + 2.68)
    gain.gain.linearRampToValueAtTime(0, now + 2.86)
  }
  source.start()
  if (key === 'core') source.stop(audio.currentTime + 2.92)
}

function loop(name: string, level: number, position?: Point) {
  const buffer = buffers.get(name)
  if (!audio || !buffer || loops.has(name)) return
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const gain = audio.createGain()
  gain.gain.value = 0
  gain.gain.setTargetAtTime(level, audio.currentTime, 0.25)
  const track = { source, gain }
  route(track, position)
  source.onended = () => disconnect(track)
  source.start()
  loops.set(name, track)
}

export function ambience(enabled: boolean) {
  playing = enabled
  if (!audio) return
  const now = audio.currentTime
  if (!enabled) {
    gravityMix.gain.cancelScheduledValues(now)
    gravityMix.gain.setValueAtTime(1, now)
    for (const voice of voices) {
      if (voice.key === 'lost' || voice.key === 'won' || voice.key === 'click') continue
      voices.delete(voice)
      fade(voice, now, 0.08)
    }
    for (const track of loops.values()) fade(track, now, 0.25)
    loops.clear()
    return
  }
  loop('harbour', 0.17)
  if (wreck) loop('wreck', 0.28, wreck)
}

let rumble: AudioBufferSourceNode | undefined
export function weatherAudio(wet: number, thunder: boolean) {
  if (!audio || !playing) return
  if (!wet && rumble) {
    rumble.stop()
    rumble = undefined
  }
  if (wet > 0) loop('rain', wet * 0.47)
  const gain = loops.get('rain')?.gain.gain
  if (gain && Math.abs(gain.value - wet * 0.47) > 0.003)
    gain.setTargetAtTime(wet * 0.47, audio.currentTime, 0.12)
  const clip = buffers.get('thunder')
  if (wet && thunder && clip) {
    rumble?.stop()
    const source = audio.createBufferSource()
    rumble = source
    source.onended = () => {
      if (rumble === source) rumble = undefined
    }
    source.buffer = clip
    source.connect(bus)
    source.start()
  }
}
