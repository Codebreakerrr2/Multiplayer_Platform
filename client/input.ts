import type { Input, Power } from '../shared/game'
import { mouseScale } from './sound'

export class Controls {
  yaw = 0
  pitch = 0.23
  active = false
  private keys = new Set<string>()
  private held = false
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
      if (!this.active || e.repeat) return
      if (e.code === 'Escape') return this.release()
      if (e.code === 'Space') {
        this.dash = true
        e.preventDefault()
      }
      if (e.code === 'KeyE') this.queued.push('cut')
      if (e.code === 'KeyQ') this.queued.push('core')
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('mousemove', (e) => {
      if (!this.active || (this.fallback && !(e.buttons & 4))) return
      this.yaw += e.movementX * mouseScale()
      this.pitch = Math.max(-0.1, Math.min(0.94, this.pitch + e.movementY * mouseScale()))
    })
    canvas.addEventListener('mousedown', (e) => {
      if (!this.active) return
      e.preventDefault()
      if (e.button === 0) {
        this.held = true
        this.queued.push('push')
      }
      if (e.button === 2) this.queued.push('pull')
    })
    window.addEventListener('mouseup', (e) => {
      if (!e.button) this.held = false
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
    this.keys.clear()
    this.queued.length = 0
    this.active = this.fallback = this.held = this.dash = false
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  read(round: number, seq: number, consume = true): Input {
    const key = (name: string) => Number(this.keys.has(name))
    const input: Input = {
      seq,
      round,
      yaw: this.yaw,
      pitch: this.pitch,
      forward: key('KeyW') - key('KeyS'),
      right: key('KeyD') - key('KeyA'),
      sprint: !!(key('ShiftLeft') || key('ShiftRight')),
      power: this.queued[0] ?? (this.held ? 'push' : null),
      dash: this.dash,
    }
    if (consume) {
      this.queued.shift()
      this.dash = false
    }
    return input
  }
}
