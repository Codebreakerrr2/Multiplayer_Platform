import { directKeys, unlocked, type Active, type Progress, type ProgressAction } from '../shared/progression'
import type { Input, Power, Weapon } from '../shared/game'
import { MIN_PITCH, MAX_PITCH } from '../shared/camera'
import { mouseScale } from './sound'

const shortcuts = new Map(
  (Object.keys(directKeys) as Active[]).map((power) => {
    const key = directKeys[power]
    return [(Number(key) ? 'Digit' : 'Key') + key, power] as const
  }),
)
export class Controls {
  yaw = 0
  pitch = 0.23
  active = false
  modal = false
  practice = false
  private command?: Input['practice']
  layout?: Progress
  decision?: ProgressAction
  private slot(index: number) {
    const power = this.layout ? this.layout.slots[index] : (['pull', 'core', 'cut'] as const)[index]
    if (power) this.queued.push(power)
  }
  guardClick() {
    this.quietUntil = performance.now() + 240
  }
  resumeDrag() {
    if (!this.active) this.freeLook()
  }
  private quietUntil = 0
  private keys = new Set<string>()
  private equip?: Weapon
  private summon = false
  private activateRage = false
  deferRage?: () => void
  private grenade = false
  private buy?: 'shotgun' | 'rifle' | 'mg'
  private reload = false
  private jumps = 0
  private held = false
  private taps = 0
  private dash = false
  private queued: Power[] = []
  private fallback = false

  constructor(private canvas: HTMLCanvasElement) {
    this.active = document.pointerLockElement === canvas
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) {
        this.active = true
        this.fallback = false
      } else this.release()
    })
    document.addEventListener('pointerlockerror', () => this.freeLook())
    window.addEventListener('blur', () => this.release())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.release()
    })
    window.addEventListener('keydown', (e) => {
      if (this.modal || !this.active || e.repeat) return
      if (e.code === 'Escape') return this.release()
      // Z occupies different physical keys on German and US keyboards.
      if (e.key.toLowerCase() === 'z') this.activateRage = true
      if (e.code === 'KeyP') this.deferRage?.()
      if (this.practice) {
        if (e.code === 'KeyO') this.queued.push('blood')
        if (e.code === 'KeyJ') this.queued.push('lightning')
        if (e.code === 'KeyL') this.queued.push('fire')
        if (e.code === 'KeyU') this.queued.push('black')
        if (e.code === 'Digit7') this.command = 'valley'
        if (e.code === 'Digit8') this.command = 'snow'
        if (e.code === 'KeyT') this.command = 'next'
        if (e.code === 'KeyN') this.command = 'reset'
        if (e.code === 'KeyI') this.command = 'upgrade'
      }
      if (!this.practice && this.layout) {
        const power = shortcuts.get(e.code)
        if (power && unlocked(this.layout, power)) this.queued.push(power)
      }
      if (e.code === 'Space') {
        this.jumps = Math.min(2, this.jumps + 1)
        e.preventDefault()
      }
      if (e.code === 'ControlLeft' || e.code === 'KeyC') {
        this.dash = true
        e.preventDefault()
      }
      // Do not let Ctrl+W (dash while moving) close the game. C is an
      // alternative in browsers that reserve system shortcuts.
      if (e.ctrlKey) e.preventDefault()
      if (e.code === 'Digit1') this.equip = 'katana'
      if (e.code === 'Digit2') this.equip = 'pistol'
      if (e.code === 'Digit3') this.equip = 'shotgun'
      if (e.code === 'Digit9') this.summon = true
      if (e.code === 'KeyX') this.grenade = true
      if (e.code === 'KeyH') this.buy = 'mg'
      if (e.code === 'Digit5') this.equip = 'mg'
      if (e.code === 'Digit4') this.equip = 'rifle'
      if (/^Digit[1-4]$/.test(e.code)) this.held = false
      if (e.code === 'KeyG') this.buy = 'shotgun'
      if (e.code === 'KeyB') this.buy = 'rifle'
      if (e.code === 'KeyR') this.reload = true
      if (e.code === 'KeyF') this.queued.push('push')
      if (e.code === 'KeyE') this.slot(2)
      if (e.code === 'KeyQ') this.slot(1)
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('mousemove', (e) => {
      if (this.modal || !this.active || (this.fallback && !(e.buttons & 4))) return
      this.yaw += e.movementX * mouseScale()
      this.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, this.pitch + e.movementY * mouseScale()))
    })
    canvas.addEventListener('mousedown', (e) => {
      if (this.modal || !this.active || performance.now() < this.quietUntil) return
      e.preventDefault()
      if (e.button === 0) {
        this.held = true
        this.taps = Math.min(this.taps + 1, 3)
      }
      if (e.button === 2) this.slot(0)
    })
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.held = false
    })
    canvas.oncontextmenu = (e) => e.preventDefault()
  }

  private freeLook() {
    this.active = this.fallback = true
  }
  get dragMode() {
    return this.fallback
  }

  async capture() {
    try {
      await this.canvas.requestPointerLock()
    } catch {
      this.freeLook()
    }
  }

  release() {
    this.command = undefined
    this.activateRage = false
    this.summon = false
    this.grenade = false
    this.buy = undefined
    this.equip = undefined
    this.reload = false
    this.held = false
    this.keys.clear()
    this.queued.length = 0
    this.taps = 0
    this.jumps = 0
    this.active = this.fallback = this.dash = false
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  read(round: number, seq: number, consume = true, rage = false): Input {
    const key = (name: string) => Number(this.keys.has(name))
    const forward = key('KeyW') - key('KeyS'),
      right = key('KeyD') - key('KeyA')
    const sprint = !!(key('ShiftLeft') || key('ShiftRight'))
    // Walking uses the existing analog axes on both server and prediction.
    const amount = key('KeyV') && !sprint ? 0.32 / Math.max(1, Math.hypot(right, forward)) : 1
    const input: Input = {
      revive: !this.practice && this.keys.has('KeyT'),
      practice: this.command,
      progress: this.decision,
      seq,
      round,
      yaw: this.yaw,
      pitch: this.pitch,
      forward: forward * amount,
      right: right * amount,
      sprint,
      power: this.queued[0] ?? (!rage && this.keys.has('KeyF') ? 'push' : null),
      dash: this.dash,
      jump: this.jumps > 0,
      summon: this.summon,
      activateRage: this.activateRage || undefined,
      grenade: this.grenade,
      buy: this.buy,
      equip: this.equip,
      reload: this.reload,
      held: this.held,
      melee: this.taps > 0,
    }
    if (consume) {
      this.command = undefined
      this.decision = undefined
      this.activateRage = false
      this.summon = false
      this.grenade = false
      this.buy = undefined
      this.equip = undefined
      this.reload = false
      this.queued.shift()
      this.dash = false
      if (this.jumps) this.jumps--
      if (this.taps) this.taps--
    }
    return input
  }
}
