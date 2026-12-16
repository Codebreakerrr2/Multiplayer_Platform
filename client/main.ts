import './menu.css'
import { isViolet } from './art'
import { Client, type Room } from '@colyseus/sdk'
import { icon } from './icons'
import { el } from './hud'
import { sound } from './sound'
import { uniforms } from './team'
import { HZ, MAX_PLAYERS, MIN_COOP, type Snapshot, type GameEvent, type Input } from '../shared/game'
import type { makeGame } from './game'

// The menu is the only place to change the baked materials. A new scene
// uses the selected lighting without interrupting an active room.
const selected = isViolet ? 'b' : 'a'
document.documentElement.dataset.look = selected
for (const link of document.querySelectorAll<HTMLAnchorElement>('#lighting a')) {
  const look = link.dataset.look!
  const url = new URL(location.pathname + location.search, location.origin)
  url.searchParams.set('look', look)
  link.href = url.href
  if (look === selected) link.setAttribute('aria-current', 'true')
  link.onclick = (event) => {
    localStorage.setItem('look', look)
    if (look === selected) event.preventDefault()
  }
}

const quality = el<HTMLSelectElement>('quality')
quality.value = localStorage.getItem('quality') ?? 'auto'
quality.onchange = () => localStorage.setItem('quality', quality.value)
const dialog = el<HTMLDialogElement>('dialog')
for (const key of ['controls', 'settings']) {
  el(key).onclick = () => {
    el('help').hidden = key !== 'controls'
    el('prefs').hidden = key !== 'settings'
    dialog.showModal()
  }
}
el('close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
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
const roster = el('roster')
const seats = uniforms.map(({ accent }) => {
  const seat = document.createElement('span')
  seat.style.setProperty('--seat', accent)
  roster.append(seat)
  return seat
})
let room: Room | undefined
let game: Awaited<ReturnType<typeof makeGame>> | undefined
let gameLoading: Promise<void> | undefined
let lastFrame = 0
let playing = false
let solo = false
let generation = 0
let copyTimer: number

function screen(name: 'home' | 'join' | 'lobby' | 'loading') {
  menu.hidden = false
  menu.dataset.screen = name
  for (const id of ['home', 'join', 'lobby', 'loading']) el(id).hidden = id !== name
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
  // Leaving a room clears the invite, but keeps the selected test group and diagnostics.
  const home = new URL(location.pathname, location.origin)
  const current = new URLSearchParams(location.search)
  for (const key of ['stats', 'horde', 'boss', 'classic']) {
    if (current.has(key)) home.searchParams.set(key, current.get(key)!)
  }
  history.replaceState(null, '', home)
  if (message && old && !solo) {
    code.value = old.roomId
    screen('join')
  } else screen('home')
  if (message) error(message)
}

function lobby(s: Snapshot) {
  const me = s.players.find((p) => p.id === room?.sessionId)
  if (!me) return
  const alone = s.players.length < MIN_COOP
  if (s.solo && s.phase === 'lobby') return
  if (!s.solo && s.disconnected && !me.ready && document.pointerLockElement) document.exitPointerLock()
  const ended = s.phase === 'won' || s.phase === 'lost'
  if (playing && ended && s.run) {
    el('result').textContent =
      'Welle ' +
      s.run.wave +
      ' / 5   ·   ' +
      s.kills +
      ' besiegt   ·   ' +
      Math.floor((s.tick - s.run.started) / HZ) +
      ' s'
    el('record').textContent =
      'Kraftlevel ' +
      me.progress?.level +
      '  ·  ' +
      me.progress?.xp +
      ' XP  ·  ' +
      (me.wallet?.earned ?? 0) +
      ' Flutmarken verdient   ·   ' +
      Object.keys(s.run.unlocked ?? {}).length +
      ' / 7 Tore offen'
  } else if (playing && ended) {
    // A win outranks any defeat, then compare eliminations at equal survival time.
    const seconds = Math.floor((60 * HZ - s.left) / HZ)
    const key = s.solo ? 'bestSolo' : s.players.length === 2 ? 'bestDuo' : 'bestTeam' + s.players.length
    const score = seconds * 1000 + s.kills
    const previous = Number(localStorage.getItem(key) ?? 0)
    const best = Math.max(previous, score)
    if (best > previous) localStorage.setItem(key, String(best))
    el('result').textContent = seconds + ' s überlebt   /   ' + s.kills + ' besiegt'
    el('record').textContent =
      (score > previous ? 'Neuer Rekord' : 'Rekord') +
      '  ·  ' +
      Math.floor(best / 1000) +
      ' s  ·  ' +
      (best % 1000) +
      ' besiegt'
  }
  if (menu.hidden || menu.dataset.screen !== 'lobby') {
    if (playing && (s.phase === 'won' || s.phase === 'lost')) sound(s.phase)
    playing = false
    game?.stop()
    screen('lobby')
  }
  el('phase').textContent =
    s.phase === 'won' ? 'Überlebt!' : s.phase === 'lost' ? 'Niederlage' : 'Privater Raum'
  el('invite').hidden = s.solo || ended
  el('result').hidden = !ended
  el('record').hidden = !ended
  el('count').textContent = s.solo ? 'Solo' : s.players.length + ' / ' + MAX_PLAYERS
  roster.hidden = s.solo
  if (!s.solo)
    seats.forEach((seat, index) => {
      const p = s.players.find((player) => player.seat === index)
      const text = 'S' + (index + 1) + (p === me ? ' · Du' : '') + (p?.ready ? ' ✓' : p ? '' : ' · Frei')
      if (seat.textContent !== text) seat.textContent = text
      seat.classList.toggle('free', !p)
      seat.classList.toggle('ready', !!p?.ready)
    })
  el('readyText').textContent = me.ready ? 'Bereit' : s.phase === 'lobby' ? 'Bereit machen' : 'Revanche'
  ready.disabled = !game || (alone && !s.solo) || me.ready
  const confirmed = s.players.filter((p) => p.ready).length
  const info = s.solo
    ? s.phase === 'won'
      ? 'Aschenstadt ist sicher. Starte eine neue Partie mit der Revanche.'
      : 'Weiche mit C aus. Halte dir mit F den Rücken frei und wähle nach der ersten Welle eine Kraft.'
    : alone
      ? s.disconnected
        ? 'Verbindung getrennt. Du kannst den Raumcode erneut teilen.'
        : 'Teile den Link oder den Raumcode mit bis zu drei Mitspielern.'
      : !game
        ? 'Aschental wird geladen …'
        : me.ready
          ? confirmed + ' von ' + s.players.length + ' bereit. Esc gibt die Maus frei.'
          : ended
            ? 'Für die Revanche müssen alle im Raum bestätigen.'
            : 'Wartet, bis alle im Raum sind. Sobald alle bereit sind, startet die Partie.'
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

async function connect(id?: string, single = false, practice = false) {
  if (
    practice &&
    ['classic', 'boss', 'horde'].some((k) => new URLSearchParams(location.search).get(k) === '1')
  ) {
    location.assign(location.pathname + '?practice=1')
    return
  }
  solo = single
  if (id !== undefined && !/^[A-HJ-NP-Z2-9]{10}$/.test(id)) {
    error('Bitte gib einen zehnstelligen Raumcode oder den Einladungslink ein.')
    return
  }
  const attempt = ++generation
  screen('loading')
  const timeout = window.setTimeout(() => {
    if (generation !== attempt || room) return
    generation++
    if (document.pointerLockElement) document.exitPointerLock()
    screen(id ? 'join' : 'home')
    error('Zeitüberschreitung. Prüfe deine Verbindung und versuche es erneut.')
  }, 12000)
  try {
    const client = new Client(location.origin)
    const joined = await (id
      ? client.joinById(id)
      : client.create('kai', {
          solo: single,
          practice,
          classic: new URLSearchParams(location.search).get('classic') === '1',
          boss: new URLSearchParams(location.search).get('boss') === '1',
          horde: new URLSearchParams(location.search).get('horde') === '1',
        }))
    if (generation !== attempt) {
      void joined.leave()
      return
    }
    joined.reconnection.enabled = false
    room = joined
    lastFrame = performance.now()
    const lost = () => {
      if (room === joined)
        disconnect(
          single
            ? 'Verbindung verloren. Bitte starte eine neue Runde.'
            : 'Verbindung verloren. Sobald der Raum wieder offen ist, kannst du erneut beitreten.',
        )
    }
    joined.onLeave(lost)
    joined.onDrop(lost)
    joined.onError(lost)
    joined.onMessage<Snapshot>('snapshot', (state) => {
      if (room === joined) onSnapshot(state)
    })
    joined.onMessage<GameEvent>('event', (event) => {
      if (room === joined) game?.event(event)
    })
    if (!single) {
      // Invitations identify a room. The guest keeps their own lighting.
      const invitation = new URL(location.href)
      invitation.searchParams.delete('look')
      invitation.hash = joined.roomId
      history.replaceState(null, '', invitation)
    }
    el('roomCode').textContent = joined.roomId
    el('copyLabel').textContent = 'Link kopieren'
    gameLoading ??= prepareGame()
    await gameLoading
    if (room === joined && single) joined.send('ready')
  } catch (reason) {
    if (attempt !== generation) return
    if (document.pointerLockElement) document.exitPointerLock()
    console.error(reason)
    if (room) {
      gameLoading = undefined
      disconnect('3D-Ansicht konnte nicht starten. Prüfe WebGL 2 und lade die Seite neu.')
    } else {
      screen(id ? 'join' : 'home')
      error(
        id
          ? 'Raum voll, Partie läuft bereits oder Code ungültig.'
          : 'Verbindung zum Spielserver fehlgeschlagen. Bitte versuche es erneut.',
      )
    }
  } finally {
    clearTimeout(timeout)
  }
}

setInterval(() => {
  if (room && !document.hidden && performance.now() - lastFrame > 10000) {
    disconnect('Der Spielserver antwortet nicht. Bitte verbinde dich erneut.')
  }
}, 1000)
window.addEventListener('pagehide', () => {
  if (room) void room.leave()
})
el('solo').onclick = () => startSolo(false)
el('practice').onclick = () => startSolo(true)
function startSolo(practice: boolean) {
  // Pointer lock requires a direct gesture, before the asynchronous room join.
  const canvas = el<HTMLCanvasElement>('game')
  canvas.hidden = false
  if (canvas.requestPointerLock) {
    try {
      void canvas.requestPointerLock()?.catch(() => {})
    } catch {
      /* use the resume button */
    }
  }
  void connect(undefined, true, practice)
}
el('create').onclick = () => void connect()
el('enter').onclick = () => {
  screen('join')
  code.focus()
  code.select()
}
el('join').onsubmit = (e) => {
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
  copyTimer = window.setTimeout(() => {
    el('copyLabel').textContent = 'Link kopieren'
  }, 2500)
}
ready.onclick = () => {
  if (!room || !game) return
  ready.disabled = true
  void game.capture()
  room.send('ready')
}
function followInvitation() {
  if (room) {
    if (solo) return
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
else if (
  new URLSearchParams(location.search).get('practice') === '1' &&
  !['classic', 'boss', 'horde'].some((k) => new URLSearchParams(location.search).get(k) === '1')
) {
  history.replaceState(null, '', location.pathname)
  void connect(undefined, true, true)
}
