import { icon } from './icons'

let audio: AudioContext | undefined
const soundButton = document.querySelector<HTMLButtonElement>('#audio')!
const volume = document.querySelector<HTMLInputElement>('#volume')!
const sensitivity = document.querySelector<HTMLInputElement>('#sens')!
let muted = localStorage.getItem('muted') === 'true'
export const mouseScale = () => Number(sensitivity.value) * .000023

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
}
volume.value = localStorage.getItem('volume') ?? '60'
sensitivity.value = localStorage.getItem('sensitivity') ?? '100'
soundButton.onclick = () => {
  muted = !muted && Number(volume.value) > 0
  if (Number(volume.value) === 0) volume.value = '60'
  settings()
}
sensitivity.oninput = settings
volume.oninput = () => { muted = false; settings() }
settings()
document.addEventListener('pointerdown', () => {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume()
})
document.addEventListener('click', e => {
  if ((e.target as Element).closest('button')) sound('click')
})

function tone(from: number, to: number, duration: number, level: number, wave: OscillatorType, delay = 0) {
  if (!audio || muted || Number(volume.value) === 0) return
  const osc = audio.createOscillator(), gain = audio.createGain()
  const t = audio.currentTime + delay
  osc.type = wave
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + duration)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(level * Number(volume.value) / 100, t + .008)
  gain.gain.exponentialRampToValueAtTime(.0001, t + duration)
  osc.connect(gain).connect(audio.destination)
  osc.start(t)
  osc.stop(t + duration)
}

export function sound(event: 'shot'|'remote'|'hurt'|'hit'|'kill'|'cast'|'reload'|'click'|'start'|'lost'|'won') {
  switch (event) {
    case 'shot':
    case 'remote':
      tone(540, 66, .16, event === 'shot' ? .19 : .05, 'triangle')
      tone(170, 45, .22, event === 'shot' ? .32 : .06, 'sine')
      break
    case 'hit': tone(1450, 960, .09, .12, 'sine'); break
    case 'kill':
      tone(860, 1140, .17, .15, 'sine')
      tone(1320, 1650, .24, .12, 'sine', .07)
      break
    case 'hurt': tone(138, 30, .32, .22, 'sawtooth'); break
    case 'cast':
      tone(80, 320, 1.15, .16, 'triangle')
      tone(184, 60, 2.8, .26, 'sine')
      tone(900, 245, .63, .1, 'sine')
      break
    case 'reload':
      tone(280, 660, .16, .08, 'square')
      tone(440, 780, .2, .08, 'triangle', 1.23)
      break
    case 'start': tone(145, 147, 1.1, .2, 'triangle'); tone(220, 218, 1.4, .18, 'triangle'); break
    case 'lost': tone(225, 65, 1.4, .18, 'triangle'); break
    case 'won': [440,554,660,880].forEach((v,i) => tone(v, v, .53, .16, 'sine', i*.12)); break
    case 'click': tone(525, 735, .065, .085, 'sine')
  }
}
