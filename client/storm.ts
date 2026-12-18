import type { Scene } from '@babylonjs/core/scene'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder'
import { HZ, groundAt } from '../shared/game'
import type { Run } from '../shared/survival'
import { weatherAudio } from './sound'
const smooth = (v: number) => {
  const a = Math.min(1, Math.max(0, v))
  return a * a * (3 - 2 * a)
}
export function storm(scene: Scene, low: boolean) {
  const n = low ? 480 : 1450
  const lines = Array.from({ length: n }, () => [Vector3.Zero(), Vector3.Zero()])
  const rain = CreateLineSystem('Schlagregen', { lines, updatable: true }, scene)
  rain.isPickable = false
  rain.alwaysSelectAsActiveMesh = true
  rain.color = new Color3(0.64, 0.79, 0.96)
  const forks = Array.from({ length: 5 }, () => Array.from({ length: 23 }, () => Vector3.Zero()))
  const bolt = CreateLineSystem('Wetterleuchten', { lines: forks, updatable: true }, scene)
  bolt.color = new Color3(0.85, 0.96, 1)
  bolt.isPickable = false
  bolt.alwaysSelectAsActiveMesh = true
  let last = -1,
    heard = -1
  return (run: Run | undefined, tick: number, eye: Vector3) => {
    const d = run?.director
    if (!run || !d) {
      rain.setEnabled(false)
      bolt.setEnabled(false)
      return [0, 0]
    }
    const t = tick / HZ,
      elapsed = (tick - d.start) / HZ
    const snow = eye.x < -90
    const wet = run.bus?.departure
      ? 0
      : snow
        ? 0.8
        : [0, 0, 0.32, 0.65, 1][Math.min(5, run.wave) - 1] +
          [0, 0.32, 0.33, 0.35, 0][Math.min(5, run.wave) - 1] * smooth(elapsed / 8)
    const front = run.tempest
    const periodic = d.start + Math.floor(elapsed / 14) * 14 * HZ
    const at = front && tick - front.at < 4 * HZ ? front.at : periodic
    const age = (tick - at) / HZ
    const flash =
      run.wave >= 3 && at > d.start && age >= 0
        ? Math.exp(-age * 12) + 0.43 * Math.exp(-Math.abs(age - 0.17) * 29)
        : 0
    rain.setEnabled(wet > 0.01)
    bolt.setEnabled(flash > 0.045)
    if (wet > 0.01) {
      rain.alpha = 0.26 + 0.26 * wet
      const wind = wet * (0.21 + 0.095 * Math.sin(t * 0.86))
      for (let i = 0; i < n; i++) {
        const [a, b] = lines[i]
        if (i > n * wet) {
          a.setAll(0)
          b.setAll(0)
          continue
        }
        const h = (i * 0.75487766 + t * (snow ? 0.14 + (i % 7) * 0.021 : 1.56 + (i % 7) * 0.09)) % 1
        const x = eye.x + ((i * 13.171 + wind * 10 * h - (eye.x % 24) + 48) % 24) - 12
        const z = eye.z + ((i * 7.713 - (eye.z % 24) + 48) % 24) - 12
        const y = groundAt(x, z) + 10 * (1 - h)
        a.set(x, y, z)
        if (snow) b.set(x + 0.026, y + 0.042, z + 0.02)
        else if (i % 6 === 0) {
          const sx = x - wind * 10 * h
          a.set(sx, groundAt(sx, z) + 0.025, z)
          b.set(sx + 0.11, a.y + 0.13 * (1 - h), z + 0.035)
        } else b.set(x - 0.34 * wind, y + 0.22 + 0.19 * wet, z)
      }
      CreateLineSystem('', { lines, instance: rain }, scene)
    }
    if (flash > 0.045 && last !== at) {
      last = at
      const x = at === front?.at ? front.x : 42 + 51 * Math.sin(at),
        z = at === front?.at ? front.z : -60 + 30 * Math.cos(at)
      forks.forEach((path, k) => {
        const origin = k ? forks[0][6 + k * 3] : new Vector3(x, groundAt(x, z), z)
        path.forEach((v, i) => {
          const r = Math.sin(i * 18.78 + k * 7 + at)
          v.set(
            origin.x + (k ? (k % 2 ? 1 : -1) * i * 0.29 : i * 0.19) + r * (i ? 0.54 : 0),
            origin.y + i * (k ? -0.38 : 1.39),
            origin.z + Math.sin(i * 0.72) * 1.13,
          )
        })
      })
      CreateLineSystem('', { lines: forks, instance: bolt }, scene)
    }
    const thunder = run.wave >= 3 && at > d.start && age > 0.49 && age < 1.4 && heard !== at
    if (thunder) heard = at
    weatherAudio(snow ? 0 : wet, thunder)
    return [wet, flash]
  }
}
