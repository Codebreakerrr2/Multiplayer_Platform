import './menu.css'
import { Client, type Room } from '@colyseus/sdk'
import { icon } from './icons'
import { el } from './hud'
import { sound } from './sound'
import type { Snapshot, GameEvent, Input } from '../shared/game'
import type { makeGame } from './game'

const dialog = el<HTMLDialogElement>('dialog')
for (const key of ['controls', 'settings']) {
  el(key).onclick = () => {
    el('help').hidden = key !== 'controls'
    el('prefs').hidden = key !== 'settings'
    dialog.showModal()
  }
}
el('close').onclick = () => dialog.close()
dialog.onclick = e => { if (e.target === dialog) dialog.close() }
const fullscreen = el('expand')
fullscreen.hidden = !document.fullscreenEnabled
fullscreen.onclick = () => {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen()
}
document.onfullscreenchange = () => {
  fullscreen.innerHTML = icon(document.fullscreenElement ? 'contract' : 'expand')
}

const menu = el('menu')
const code = el<HTMLInputElement>('code')
const ready = el<HTMLButtonElement>('ready')
const hint = el('hint')
let room: Room | undefined
let game: Awaited<ReturnType<typeof makeGame>> | undefined
let gameLoading: Promise<void> | undefined
let lastFrame = 0
let playing = false
let generation = 0
let copyTimer: number

function screen(name: 'home'|'join'|'lobby'|'loading') {
  menu.hidden = false
  menu.dataset.screen = name
  for (const id of ['home','join','lobby','loading']) el(id).hidden = id !== name
  el('error').hidden = true
}

function error(text: string) {
  el('error').textContent = text
  el('error').hidden = false
}

function disconnect(message?: string) {
  generation++
  const old = room
  room = undefined
  playing = false
  game?.stop()
  if (dialog.open) dialog.close()
  if (old) void old.leave()
  history.replaceState(null, '', location.pathname)
  if (message && old) {
    code.value = old.roomId
    screen('join')
  } else screen('home')
  if (message) error(message)
}

function lobby(s: Snapshot) {
  const me = s.players.find(p => p.id === room?.sessionId)
  if (!me) return
  const other = s.players.find(p => p.id !== me.id)
  if (!other && document.pointerLockElement) document.exitPointerLock()
  if (menu.hidden || menu.dataset.screen !== 'lobby') {
    if (playing && (s.phase === 'won' || s.phase === 'lost')) sound(s.phase)
    playing = false
    game?.stop()
    screen('lobby')
  }
  el('phase').textContent = s.phase === 'won' ? 'Welle geschafft!' :
    s.phase === 'lost' ? 'Niederlage' : 'Privater Raum'
  el('count').textContent = s.players.length + ' / 2'
  el('readyText').textContent = me.ready ? 'Bereit' : s.phase === 'lobby' ? 'Bereit machen' : 'Revanche'
  ready.disabled = !game || !other || me.ready
  const info = !other
    ? (s.disconnected ? 'Dein Partner hat die Verbindung getrennt. Der Raum bleibt für einen neuen Beitritt offen.'
      : 'Teile den Link oder den Raumcode mit deinem Partner.')
    : !game ? 'Anleger 7 wird geladen …'
    : me.ready ? 'Du bist bereit. Warte auf deinen Partner. Esc gibt die Maus frei.'
    : other.ready ? 'Dein Partner ist bereit. Mit deiner Bestätigung startet die Welle.'
    : s.phase === 'lost' ? 'Ihr seid beide gefallen. Bestätigt die Revanche zu zweit.'
    : s.phase === 'won' ? 'Alle Treiber besiegt. Noch eine Runde?'
    : 'Dein Partner ist da. Sobald ihr beide bereit seid, startet die Welle.'
  if (hint.textContent !== info) hint.textContent = info
}

async function prepareGame() {
  const { makeGame } = await import('./game')
  game = await makeGame((input: Input) => room?.send('input', input))
}

function onSnapshot(s: Snapshot) {
  lastFrame = performance.now()
  if (s.phase !== 'playing') return lobby(s)
  if (!game || !room) return
  if (!playing) {
    dialog.close()
    menu.hidden = true
    playing = true
  }
  game.snapshot(s, room.sessionId)
}

function parseCode(raw: string) {
  return raw.split('#').at(-1)!.replace(/[\s-]/g, '').toUpperCase()
}

async function connect(id?: string) {
  if (id !== undefined && !/^[A-HJ-NP-Z2-9]{10}$/.test(id)) {
    error('Bitte gib einen zehnstelligen Raumcode oder den Einladungslink ein.')
    return
  }
  const attempt = ++generation
  screen('loading')
  const timeout = window.setTimeout(() => {
    if (generation !== attempt || room) return
    generation++
    screen(id ? 'join' : 'home')
    error('Zeitüberschreitung. Prüfe deine Verbindung und versuche es erneut.')
  }, 12000)
  try {
    const client = new Client(location.origin)
    const joined = await (id ? client.joinById(id) : client.create('kai'))
    if (generation !== attempt) {
      void joined.leave()
      return
    }
    joined.reconnection.enabled = false
    room = joined
    lastFrame = performance.now()
    const lost = () => {
      if (room === joined) disconnect('Verbindung verloren. Du kannst mit dem Raumcode erneut beitreten.')
    }
    joined.onLeave(lost)
    joined.onDrop(lost)
    joined.onError(lost)
    joined.onMessage<Snapshot>('snapshot', state => {
      if (room === joined) onSnapshot(state)
    })
    joined.onMessage<GameEvent>('event', event => {
      if (room === joined) game?.event(event)
    })
    history.replaceState(null, '', '#' + joined.roomId)
    el('roomCode').textContent = joined.roomId
    el('copyLabel').textContent = 'Link kopieren'
    gameLoading ??= prepareGame()
    await gameLoading
  } catch (reason) {
    if (attempt !== generation) return
    console.error(reason)
    if (room) {
      gameLoading = undefined
      disconnect('3D-Ansicht konnte nicht starten. Prüfe WebGL 2 und lade die Seite neu.')
    } else {
      screen(id ? 'join' : 'home')
      error(id ? 'Raum nicht gefunden, bereits voll oder nicht erreichbar. Prüfe den Code.'
        : 'Verbindung zum Spielserver fehlgeschlagen. Bitte versuche es erneut.')
    }
  } finally { clearTimeout(timeout) }
}

setInterval(() => {
  if (room && !document.hidden && performance.now() - lastFrame > 10000) {
    disconnect('Der Spielserver antwortet nicht. Bitte verbinde dich erneut.')
  }
}, 1000)
window.addEventListener('pagehide', () => { if (room) void room.leave() })
el('create').onclick = () => void connect()
el('enter').onclick = () => {
  screen('join')
  code.focus()
  code.select()
}
el('join').onsubmit = e => {
  e.preventDefault()
  void connect(parseCode(code.value))
}
el('cancel').onclick = () => disconnect()
el('quit').onclick = el('leave').onclick = () => disconnect()
el('copy').onclick = async () => {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(location.href)
    el('copyLabel').textContent = 'Kopiert!'
  } catch {
    // Clipboard access requires a secure context. The code also works on local HTTP.
    const range = document.createRange()
    range.selectNodeContents(el('roomCode'))
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    el('copyLabel').textContent = 'Strg + C'
  }
  copyTimer = window.setTimeout(() => { el('copyLabel').textContent = 'Link kopieren' }, 2500)
}
ready.onclick = () => {
  if (!room || !game) return
  ready.disabled = true
  void game.capture()
  room.send('ready')
}
function followInvitation() {
  if (room) {
    // Changing the fragment in a running game must not replace its session.
    history.replaceState(null, '', '#' + room.roomId)
    return
  }
  if (!location.hash) {
    disconnect()
    return
  }
  code.value = parseCode(location.hash)
  screen('join')
  void connect(code.value)
}
window.addEventListener('hashchange', followInvitation)
if (location.hash) followInvitation()
