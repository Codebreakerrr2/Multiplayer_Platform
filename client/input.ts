import type { Input } from '../shared/game'
import { mouseScale } from './sound'

export class Controls {
  yaw = 0
  pitch = 0
  active = false
  private keys = new Set<string>()
  private held = false
  private shot = false
  private cast = false
  private reload = false
  private fallback = false

  get aiming() { return this.keys.has('KeyQ') }

  constructor(private canvas: HTMLCanvasElement) {
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === canvas) {
        this.active = true
        this.fallback = false
      } else this.release()
    })
    document.addEventListener('pointerlockerror', () => this.freeLook())
    window.addEventListener('blur', () => this.release())
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.release() })
    window.addEventListener('keydown', e => {
      if (!this.active || e.repeat) return
      if (e.code === 'Escape') return this.release()
      if (e.code === 'KeyR') this.reload = true
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', e => {
      if (this.keys.delete(e.code) && e.code === 'KeyQ') this.cast = true
    })
    window.addEventListener('mousemove', e => {
      if (!this.active || (this.fallback && !(e.buttons & 2))) return
      this.yaw += e.movementX * mouseScale()
      this.pitch = Math.max(-1.48, Math.min(1.48, this.pitch + e.movementY * mouseScale()))
    })
    canvas.addEventListener('mousedown', e => {
      if (this.active && e.button === 0) this.held = this.shot = true
    })
    window.addEventListener('mouseup', e => { if (e.button === 0) this.held = false })
    canvas.oncontextmenu = e => e.preventDefault()
  }

  private freeLook() {
    this.active = this.fallback = true
  }

  get dragMode() { return this.fallback }

  async capture() {
    try {
      await this.canvas.requestPointerLock()
    } catch {
      // Some embedded browsers disable pointer lock. Right-drag remains playable.
      this.freeLook()
    }
  }

  release() {
    this.keys.clear()
    this.active = this.fallback = this.shot = this.held = this.cast = this.reload = false
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  read(round: number, seq: number, consume = true): Input {
    const key = (name: string) => Number(this.keys.has(name))
    const input = {
      seq, round, yaw: this.yaw, pitch: this.pitch,
      forward: key('KeyW') - key('KeyS'), right: key('KeyD') - key('KeyA'),
      sprint: !!(key('ShiftLeft') || key('ShiftRight')),
      fire: this.held || this.shot, cast: this.cast, reload: this.reload,
    }
    if (consume) this.shot = this.cast = this.reload = false
    return input
  }
}
