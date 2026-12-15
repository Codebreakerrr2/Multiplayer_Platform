import { icon } from './icons'
import type { Point } from '../shared/game'

// Dry gain, priority, maximum simultaneous voices, number of recorded takes.
const mix = {
  click: [0.44, 2, 1, 1],
  step: [0.19, 0, 2, 3],
  sprint: [0.23, 0, 2, 3],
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
}
type Voice = Track & {
  key: SoundKey
  panner?: PannerNode
  priority: number
}

const voices = new Set<Voice>()
const buffers = new Map<string, AudioBuffer>()
const takes = new Map<SoundKey, number>()
let audio: AudioContext | undefined
let output: GainNode
let bus: DynamicsCompressorNode
let playing = false
let harbour: Track | undefined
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
    if (name === 'harbour' && playing) ambience(true)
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
    bus.connect(output).connect(audio.destination)
    for (const key of Object.keys(mix) as SoundKey[]) {
      for (let i = 0; i < mix[key][3]; i++) void load(audio, filename(key, i))
    }
    void load(audio, 'harbour')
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

export function sound(key: SoundKey, position?: Point) {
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
  source.connect(gain)
  if (position) {
    const panner = audio.createPanner()
    panner.panningModel = 'equalpower'
    panner.refDistance = key === 'core' || key === 'collapse' ? 10 : 4
    panner.positionX.value = position.x
    panner.positionZ.value = -position.z
    voice.panner = panner
    gain.connect(panner).connect(bus)
  } else gain.connect(bus)
  voices.add(voice)
  source.onended = () => {
    voices.delete(voice)
    source.disconnect()
    gain.disconnect()
    voice.panner?.disconnect()
  }
  source.start()
}

export function ambience(enabled: boolean) {
  playing = enabled
  if (!audio) return
  const now = audio.currentTime
  if (!enabled) {
    for (const voice of voices) {
      if (voice.key === 'lost' || voice.key === 'won' || voice.key === 'click') continue
      voices.delete(voice)
      fade(voice, now, 0.08)
    }
    if (harbour) fade(harbour, now, 0.25)
    harbour = undefined
    return
  }
  const buffer = buffers.get('harbour')
  if (!buffer || harbour) return
  const source = audio.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const gain = audio.createGain()
  gain.gain.value = 0
  gain.gain.setTargetAtTime(0.17, now, 0.25)
  source.connect(gain).connect(bus)
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
  }
  source.start()
  harbour = { source, gain }
}
