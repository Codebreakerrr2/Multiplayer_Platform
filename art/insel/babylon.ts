import { Sprite } from '@babylonjs/core/Sprites/sprite'
import { SpriteManager } from '@babylonjs/core/Sprites/spriteManager'
import type { Scene } from '@babylonjs/core/scene'

type Sheet = {
  name: string
  file: string
  frames: number
  fps: number
  anchor: [number, number]
}
type Atlas = { cellSize: number; sprites: Sheet[]; props: Sheet[] }

/** Optional 2D assets for a side view with the Y axis pointing up. One cache per scene. */
export async function islandArt(scene: Scene, base = '/art/insel/', capacity = 32) {
  const response = await fetch(base + 'atlas.json')
  if (!response.ok) throw new Error('Island atlas: HTTP ' + response.status)
  const atlas = (await response.json()) as Atlas
  const sheets = [...atlas.sprites, ...atlas.props]
  const managers = new Map<string, SpriteManager>()
  return {
    add(name: string, units = 2.2, loop = true) {
      const sheet = sheets.find(item => item.name === name)
      if (!sheet) throw new Error('Unknown island sprite: ' + name)
      let manager = managers.get(name)
      if (!manager) {
        manager = new SpriteManager(name, base + sheet.file, capacity, atlas.cellSize, scene)
        managers.set(name, manager)
      }
      if (manager.sprites.length >= capacity) throw new Error('Island sprite capacity reached: ' + name)
      const sprite = new Sprite(name, manager)
      sprite.size = units
      if (sheet.frames > 1) sprite.playAnimation(0, sheet.frames - 1, loop, 1000 / sheet.fps)
      const [ax, ay] = sheet.anchor
      return {
        sprite,
        place(x: number, y: number, z: number, left = false) {
          sprite.invertU = left
          sprite.position.set(
            x + (left ? -1 : 1) * (0.5 - ax / atlas.cellSize) * units,
            y + (ay / atlas.cellSize - 0.5) * units,
            z,
          )
        },
      }
    },
    dispose() {
      managers.forEach(manager => manager.dispose())
      managers.clear()
    },
  }
}
