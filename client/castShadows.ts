import { Constants } from '@babylonjs/core/Engines/constants'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import { HALL, HALF_X, HALF_Z, WALKWAY } from '../shared/level'

// Project both receivers and casters onto the same plane along the key light.
// Store the highest caster on each ray. The actual pier geometry supplies the
// receiving height, so the shadow follows ramps and stops at broken edges.
const dx = 1.45,
  dz = -0.5
const density = 14
const width = density * 2 * (HALF_X + Math.ceil(WALKWAY.height * Math.abs(dx)))
const height = density * 2 * (HALF_Z + Math.ceil(WALKWAY.height * Math.abs(dz)))
const metres = 7
export const actorShadow = `
uniform sampler2D actors;
float contactShadow(vec3 p) {
  vec2 ray = p.xz + p.y * vec2(${dx},${dz});
  vec2 uv = .5 + ray * vec2(${density / width},${density / height});
  float top = texture2D(actors,uv).r * ${metres}. - 1.;
  vec2 wall = min(p.xz-vec2(${HALL.west}.,${HALL.front}.),vec2(${HALL.east}.,${HALL.rear}.)-p.xz);
  float cover = smoothstep(-.4,.8,min(wall.x,wall.y));
  return smoothstep(-.77,.77,top-p.y)*mix(.49,.23,cover);
}`

// Proxy strokes in the rest coordinates of each skeleton. Each end follows
// its own joint, including the wrist blade, both feet, head and loose scarf.
type Anchor = [bone: number, x: number, y: number, z: number]
type Stroke = [start: Anchor, end: Anchor, radius: number]
const hero: Stroke[] = [
  [[0, 0, 0.92, 0], [1, 0, 1.35, 0], 0.198],
  [[1, 0, 1.35, 0], [2, 0, 1.65, 0.01], 0.122],
  [[2, 0, 1.62, 0.02], [19, 0, 1.7, -0.06], 0.185],
  [[15, -0.17, 1.44, -0.09], [16, -0.32, 1.26, -0.37], 0.075],
  [[8, 0.178, 0.748, -0.19], [8, 0.178, 0.83, 1.29], 0.034],
]
const crew: Stroke[] = [
  [[0, 0, 0.84, 0], [0, 0, 1.31, 0], 0.3],
  [[1, 0, 1.45, 0], [1, 0, 1.68, 0], 0.207],
]
for (let k = 0; k < 2; k++) {
  const s = k * 2 - 1,
    arm = 3 + 3 * k,
    leg = 9 + 3 * k
  const shoulder: Anchor = [arm, 0.204 * s, 1.365, 0],
    elbow: Anchor = [arm + 1, 0.204 * s, 1.07, 0]
  const knee: Anchor = [leg + 1, 0.099 * s, 0.51, 0.015],
    heel: Anchor = [leg + 2, 0.099 * s, 0.09, 0]
  hero.push(
    [shoulder, elbow, 0.103],
    [elbow, [arm + 2, 0.204 * s, 0.74, 0.03], 0.082],
    [[leg, 0.099 * s, 0.93, 0], knee, 0.099],
    [knee, heel, 0.083],
    [heel, [leg + 2, 0.099 * s, 0.06, 0.17], 0.086],
  )
  const a = 2 + k * 2,
    h = a + 4,
    ankle = 10 + k
  const bend: Anchor = [a + 1, 0.301 * s, 1.02, 0],
    shin: Anchor = [h + 1, 0.135 * s, 0.46, 0]
  crew.push(
    [[a, 0.301 * s, 1.33, 0], bend, 0.125],
    [bend, [a + 1, 0.301 * s, 0.64, 0], 0.105],
    [[h, 0.135 * s, 0.84, 0], shin, 0.12],
    [shin, [ankle, 0.135 * s, 0.1, 0], 0.115],
    [[ankle, 0.135 * s, 0.1, 0], [ankle, 0.135 * s, 0.062, 0.168], 0.099],
  )
}

function stroke(map: Uint8Array, a: Vector3, b: Vector3, r: number) {
  const x = (a.x + a.y * dx) * density + width / 2
  const z = (a.z + a.y * dz) * density + height / 2
  const u = (b.x + b.y * dx) * density + width / 2 - x
  const v = (b.z + b.y * dz) * density + height / 2 - z
  const inv = 1 / Math.max(0.0001, u * u + v * v)
  const radius = r * density + 0.65
  const firstX = Math.max(0, Math.floor(x + Math.min(0, u) - radius))
  const lastX = Math.min(width, Math.ceil(x + Math.max(0, u) + radius))
  const firstZ = Math.max(0, Math.floor(z + Math.min(0, v) - radius))
  const lastZ = Math.min(height, Math.ceil(z + Math.max(0, v) + radius))
  for (let j = firstZ; j < lastZ; j++) {
    const pz = j + 0.5 - z
    for (let i = firstX; i < lastX; i++) {
      const px = i + 0.5 - x
      const t = Math.max(0, Math.min(1, (px * u + pz * v) * inv))
      const qx = px - t * u,
        qz = pz - t * v
      const dist2 = qx * qx + qz * qz
      if (dist2 > radius * radius) continue
      // Taper the outer pixel so thin moving shapes do not snap to the grid.
      const coverage = Math.min(1, (radius - Math.sqrt(dist2)) / 1.3)
      const index = j * width + i
      const top = a.y + (b.y - a.y) * t + r
      map[index] = Math.max(map[index], Math.min(255, (top + 1) * coverage * (255 / metres)))
    }
  }
}

export function castShadows(scene: Scene) {
  // A single-channel mask, with no second geometry pass or per-actor meshes.
  const pixels = new Uint8Array(width * height)
  const texture = RawTexture.CreateRTexture(
    pixels,
    width,
    height,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  )
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
  const a = Vector3.Zero(),
    b = Vector3.Zero(),
    bone = Matrix.Identity()
  function pose([index, x, y, z]: Anchor, matrices: Float32Array, world: Matrix, out: Vector3) {
    Matrix.FromArrayToRef(matrices, 16 * index, bone)
    Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, bone, out)
    Vector3.TransformCoordinatesToRef(out, world, out)
  }

  // Before drawing the floor, use this frame's evaluated skeletons. The
  // earlier scene hook can still reuse the previous render id and bone matrices.
  scene.onBeforeDrawPhaseObservable.add(() => {
    pixels.fill(0)
    for (const mesh of scene.meshes) {
      const rig = mesh.skeleton
      if (!rig || !mesh.isEnabled() || !mesh.isVisible || !mesh.visibility) continue
      const shape = rig.name === 'Hafenwacht' ? hero : rig.name === 'crew' ? crew : null
      if (!shape) continue
      const world = mesh.getWorldMatrix()
      const matrices = rig.getTransformMatrices(mesh)
      const scale = mesh.scaling.x
      for (const [from, to, r] of shape) {
        pose(from, matrices, world, a)
        pose(to, matrices, world, b)
        stroke(pixels, a, b, r * scale)
      }
    }
    texture.update(pixels)
  })
  return texture
}
