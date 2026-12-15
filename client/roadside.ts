import type { Scene } from '@babylonjs/core/scene'
import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/glTFFileLoader'
import '@babylonjs/loaders/glTF/2.0/glTFLoader'
import '@babylonjs/core/Materials/PBR/pbrMaterial'
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { fixtures, platform } from '../shared/valley'

// Bakery and forecourt are baked in metres. The other models have a centred
// pivot and are sized to their collision plinths, not the other way around.
export async function roadside(scene: Scene) {
  const { ammo, generator, forge, bell } = fixtures
  const models: [string, number, number, number, number, number, number, number][] = [
    ['diner', 7, 0, platform - 73, 1, 1, 1, 0],
    ['service', 31, 0, platform - 72.15, 1, 1, 1, 0],
    ['cache', ammo.x, 0.96, ammo.z, 1.21, 1.09, 1.05, 0],
    ['generator', generator.x, 1.1, generator.z, 1.25, 1.21, 1.29, Math.PI / 2],
    ['forge', forge.x, 1.42, forge.z, 1.73, 1.59, 1.5, 0],
    ['bell', bell.x, 2.38, bell.z, 0.99, 1.14, 1.07, 0],
  ]
  await Promise.all(
    models.map(async ([key, x, y, z, sx, sy, sz, yaw]) => {
      const { meshes } = await ImportMeshAsync('/valley/' + key + '.glb', scene)
      const root = meshes[0]
      root.name = 'valley-' + key
      root.position.set(x, y, z)
      root.scaling.x *= sx
      root.scaling.y *= sy
      root.scaling.z *= sz
      if (yaw) root.rotate(Vector3.Up(), yaw)
      for (const mesh of meshes) {
        mesh.isPickable = false
        mesh.freezeWorldMatrix()
        if (!mesh.material) continue
        if (mesh instanceof Mesh && key !== 'service' && key !== 'diner') mesh.addLODLevel(64, null)
        const mat = mesh.material as PBRMaterial
        mat.maxSimultaneousLights = 2
        mat.albedoColor = key === 'diner' ? new Color3(0.64, 0.53, 0.49) : new Color3(0.81, 0.75, 0.73)
        mat.metallic = 0.55
        mat.roughness = 0.92
        mat.directIntensity = 1.35
        mat.environmentIntensity = 0.3
      }
    }),
  )
}
