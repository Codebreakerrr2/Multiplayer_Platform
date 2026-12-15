import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { groundAt, stride, type Point } from '../shared/game'
import type { CrewHit } from './crewMotion'

export const sliceTime = 1.48
export function sliceLifetime(hit: CrewHit) {
  const height = Math.max(0, hit.y - groundAt(hit.x, hit.z))
  return Math.max(sliceTime, 0.66 + Math.sqrt(height / 10.5))
}
export type Landing = (where: Point) => void

// The two panels keep the skeleton frozen at contact. Sample it once, so
// boots, headgear and extended arms can all be the lowest point on landing.
export function fallingPiece(mesh: Mesh, shadow: Mesh, hit: CrewHit, upper: boolean | 'head', land: Landing) {
  const root = mesh.parent as TransformNode
  const points = mesh.getPositionData(true)!
  const lifetime = sliceLifetime(hit)
  const head = upper === 'head'
  const shadowSize = head ? 0.45 : upper ? 1.12 : 0.88
  const pivot = new Vector3(0, (upper ? 1.39 : 0.56) * mesh.scaling.y, 0)
  if (head) {
    // Spin around the posed skull, not the bind-pose neck.
    const min = new Vector3(Infinity, Infinity, Infinity),
      max = min.scale(-1)
    for (let i = 0; i < points.length; i += 3) {
      min.minimizeInPlaceFromFloats(points[i], points[i + 1], points[i + 2])
      max.maximizeInPlaceFromFloats(points[i], points[i + 1], points[i + 2])
    }
    min.addToRef(max, pivot)
    pivot.scaleInPlace(0.5).multiplyInPlace(mesh.scaling)
  }
  const origin = mesh.position.add(pivot)
  const yaw = hit.yaw + (head ? (hit.enemy % 2 ? 1.04 : -1.04) : upper ? 0 : Math.PI + 0.32)
  const speed = hit.source === 'shotgun' ? 3.65 : 3.05
  const lift = hit.source === 'shotgun' ? 6.1 : 5.55
  let contact = Infinity
  const local = yaw - root.rotation.y
  const axis = new Vector3(Math.cos(local), 0, -Math.sin(local))
  const rotation = (mesh.rotationQuaternion = Quaternion.Identity())
  const matrix = Matrix.Identity()
  const offset = new Vector3()
  const pos = { x: root.position.x, z: root.position.z }
  const sin = Math.sin(root.rotation.y),
    cos = Math.cos(root.rotation.y)
  let previous = 0,
    landed = false,
    flash = 1,
    rest = false
  mesh.onBeforeDrawObservable.add(() => {
    mesh.subMeshes[0].effect?.setFloat3('reaction', flash, 0, mesh.visibility)
  })
  return (age: number, opacity: number) => {
    const t = head ? age : Math.max(0, age - 0.037)
    const fade = Math.min(1, Math.max(0, (lifetime - age) / 0.28))
    flash = Math.max(0, 1 - age / 0.115)
    mesh.visibility = opacity * fade
    if (rest) {
      shadow.scaling.setAll(shadowSize * fade)
      return
    }
    const u = Math.min(1, t / (upper ? 0.56 : 0.46))
    const angle = head
      ? 7.7 * (1 - Math.exp(-2.8 * Math.min(t, contact + 0.24)))
      : (upper ? 1.81 : 1.54) * u + Math.sin(Math.PI * u) * 0.065
    Quaternion.RotationAxisToRef(axis, angle, rotation)
    rotation.toRotationMatrix(matrix)
    const m = matrix.m,
      scale = mesh.scaling
    const distance = head
      ? speed * (1 - Math.exp(-2.1 * Math.min(t, contact + 0.24)))
      : (upper ? 1.54 : 0.71) * (1 - Math.max(0, 1 - t / 0.64) ** 2)
    while (distance - previous > 0.00001) {
      const step = Math.min(0.1, distance - previous)
      const before = { ...pos }
      stride(pos, yaw, step)
      if (groundAt(pos.x, pos.z) > groundAt(before.x, before.z) + 0.12) {
        pos.z = before.z
        if (groundAt(pos.x, pos.z) > groundAt(before.x, before.z) + 0.12) pos.x = before.x
      }
      previous += step
    }
    const dx = pos.x - root.position.x,
      dz = pos.z - root.position.z
    pivot.rotateByQuaternionToRef(rotation, offset)
    const floor = groundAt(pos.x, pos.z) - root.position.y
    const free = origin.y + (head ? lift : upper ? 2.45 : 0.94) * t - 10.5 * t * t - offset.y
    // On a ramp, test the actual horizontal location of each contact
    // vertex. A vertical ledge next to the actor must not lift the body.
    const slope = (groundAt(pos.x + 0.01, pos.z) - groundAt(pos.x - 0.01, pos.z)) / 0.02
    let support = -Infinity
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i] * scale.x,
        y = points[i + 1] * scale.y,
        z = points[i + 2] * scale.z
      let level = floor
      if (slope) {
        const lx = origin.x - offset.x + x * m[0] + y * m[4] + z * m[8]
        const lz = origin.z - offset.z + x * m[2] + y * m[6] + z * m[10]
        // A long limb can hang over the side of the ramp. Sample its
        // actual depth, ignoring any higher terrace beyond a vertical step.
        const wx = pos.x + lx * cos + lz * sin
        const wz = pos.z + lz * cos - lx * sin
        level = Math.min(groundAt(wx, wz), groundAt(wx, pos.z)) - root.position.y
      }
      support = Math.max(support, level - (x * m[1] + y * m[5] + z * m[9]))
    }
    if (!landed && t > 0.11 && free <= support) {
      contact = t
      landed = true
      land({ ...pos })
    }
    const rebound = head && landed ? Math.max(0, (t - contact) * (2.1 - 10.5 * (t - contact))) : 0
    mesh.position.set(
      origin.x + dx * cos - dz * sin - offset.x,
      head && landed ? support + rebound : Math.max(free, support),
      origin.z + dx * sin + dz * cos - offset.z,
    )
    rest = head ? t >= contact + 0.24 : t >= 0.64 && free <= support
    shadow.position.set(dx * cos - dz * sin, floor, dx * sin + dz * cos)
    shadow.scaling.setAll(shadowSize * fade * Math.max(0.15, 1 - (mesh.position.y - support) * 0.68))
  }
}
