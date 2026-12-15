import { Bone } from '@babylonjs/core/Bones/bone'
import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Matrix } from '@babylonjs/core/Maths/math.vector'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'

type Role = 'driver' | 'runner'
type Section = [height: number, width: number, depth: number, offsetZ?: number]

// Absolute pivot coordinates in the neutral pose. Section centres use the same
// frame, so all of the coat, boots and facial features fit in one skinned mesh.
const joints: [name: string, parent: number, x: number, y: number][] = [
  ['spine', -1, 0, .86], ['head', 0, 0, 1.47],
  ['armL', 0, -.301, 1.33], ['elbowL', 2, -.301, 1.02],
  ['armR', 0, .301, 1.33], ['elbowR', 4, .301, 1.02],
  ['hipL', -1, -.135, .84], ['kneeL', 6, -.135, .46],
  ['hipR', -1, .135, .84], ['kneeR', 8, .135, .46],
]

function rig(scene: Scene) {
  const skeleton = new Skeleton('crew', 'crew', scene)
  for (const [name, parent, x, y] of joints) {
    const [, , px, py] = joints[parent] ?? ['', -1, 0, 0]
    new Bone(name, skeleton, skeleton.bones[parent] ?? null, Matrix.Translation(x - px, y - py, 0))
  }
  return skeleton
}

function tailor(driver: boolean) {
  const positions: number[] = [], indices: number[] = [], colors: number[] = []
  const weights: number[] = [], bones: number[] = []
  // Each cross section is an oval. Gently varying the centre gives the cloth
  // a drape, while the little turned-up edges catch the light at a distance.
  function loft(joint: number, color: Color3, sections: Section[], x = 0, z = 0,
    sides = 14, tilt = 0) {
    for (let row = 0; row < sections.length; row++) {
      const [y, rx, rz, dz = 0] = sections[row]
      const start = positions.length / 3
      for (let j = 0; j < sides; j++) {
        const a = j * Math.PI * 2 / sides
        const dx = rx * Math.sin(a)
        positions.push(x + dx, y + tilt * dx, z + dz + rz * Math.cos(a))
        colors.push(color.r, color.g, color.b, 1)
        bones.push(joint, 0, 0, 0)
        weights.push(1, 0, 0, 0)
        if (!row) continue
        const i = start + j, next = start + (j + 1) % sides
        indices.push(i - sides, i, next, i - sides, next, next - sides)
      }
    }
  }

  function oval(joint: number, color: Color3, x: number, y: number, z: number,
    rx: number, ry: number, rz: number, tilt = 0, sides = 10) {
    const sections: Section[] = []
    for (let i = -3; i <= 3; i++) {
      const angle = i * Math.PI / 6
      sections.push([y + ry * Math.sin(angle), rx * Math.cos(angle), rz * Math.cos(angle)])
    }
    loft(joint, color, sections, x, z, sides, tilt)
  }

  const ink = Color3.FromHexString('#101926')
  const navy = Color3.FromHexString('#1A3048')
  const oilskin = Color3.FromHexString(driver ? '#315566' : '#983451')
  const piping = Color3.FromHexString(driver ? '#DE9941' : '#ff6935')
  const rim = Color3.FromHexString(driver ? '#64A6A9' : '#FF9431')
  const skin = Color3.FromHexString(driver ? '#599DA5' : '#6e5066')
  const glow = driver ? new Color3(.16, 2.6, 3) : new Color3(3, .46, .06)

  // Flared raincoat, dark hem, belt, reflective yoke and rolled collar.
  loft(0, oilskin, [
    [.7, 0, 0], [.71, .323, .227, -.04], [.78, .315, .22, -.03],
    [.95, .242, .167], [1.01, .25, .174], [1.25, .318, .207],
    [1.36, .34, .193], [1.43, .215, .144], [1.45, 0, 0],
  ], 0, 0, 22)
  loft(0, navy, [[.704, .328, .234, -.04], [.751, .324, .229, -.034]], 0, 0, 22)
  loft(0, ink, [[.904, .272, .197, -.006], [.95, .25, .177], [.979, .258, .183]], 0, 0, 22)
  loft(0, piping, [[1.197, .315, .206], [1.24, .33, .215]], 0, 0, 22)
  loft(0, navy, [[.98, .021, .011], [1.25, .021, .012, .04], [1.41, .02, .014, .01]], 0, .177, 6)
  oval(0, piping, 0, .94, .19, .06, .038, .016)
  oval(0, ink, 0, 1.405, 0, .265, .099, .22)
  oval(0, driver ? navy : rim, 0, 1.445, -.036, .258, .096, .212)
  oval(0, ink, 0, 1.187, -.182, .184, .244, .119)
  oval(0, piping, 0, 1.24, -.291, .119, .028, .009)

  // Waterlogged sailors and lean, fin-backed runners have different silhouettes.
  oval(1, ink, 0, 1.61, .017, .151, .176, .152, 0, 16)
  if (driver) {
    loft(1, navy, [
      [1.59, .164, .148, -.048], [1.705, .187, .186],
      [1.796, .164, .171], [1.853, .115, .121], [1.877, 0, 0],
    ], 0, 0, 20)
    loft(1, oilskin, [
      [1.677, .16, .155], [1.68, .253, .259, -.015],
      [1.7, .258, .258, -.011], [1.733, .184, .19],
    ], 0, 0, 22)
    loft(1, piping, [[1.737, .186, .19], [1.767, .18, .185]])
  } else {
    oval(1, oilskin, 0, 1.64, -.074, .21, .22, .21)
    for (let j = -1; j <= 1; j++) {
      loft(1, piping, [[1.69,.062,.105],[1.8,.05,.093,-.055],[1.99-Math.abs(j)*.08,.003,.004,-.29]], j*.093)
    }
    for (let k=0;k<4;k++) {
      loft(0, rim, [[1+k*.11,.07,.07],[1.15+k*.11,.061,.118,-.09],[1.27+k*.11,0,0,-.27]],0,-.18)
    }
  }
  for (let i=-2; i<=2; i++) {
    oval(1, rim, .024*i, 1.524, .144-Math.abs(i)*.007, .007, .034-Math.abs(i)*.007, .011, 0, 6)
  }
  for (const s of [-1, 1]) {
    oval(1, skin, s*.152, 1.606, -.016, .036, .056, .038)
    oval(1, glow, s*.061, 1.628, .156, driver ? .045:.06, driver ? .031:.022, .018, s*.36)
    oval(0, rim, s * .129, 1.29, .184, .021, .111, .018, -s * .28)

    const arm = s < 0 ? 2 : 4
    const elbow = arm + 1
    const x = .301 * s
    loft(arm, oilskin, [
      [.988, .044, .049], [1.012, .102, .103], [1.114, .093, .102],
      [1.278, .129, .143], [1.358, .12, .128], [1.421, .071, .09], [1.439, 0, 0],
    ], x)
    loft(arm, piping, [[1.187, .116, .126], [1.24, .129, .141]], x)
    loft(elbow, navy, [
      [.736, .077, .081], [.81, .087, .088], [.877, .094, .101],
      [.925, .09, .088], [1.01, .105, .11], [1.099, 0, 0],
    ], x)
    loft(elbow, driver ? rim : glow, [[.761, .086, .09], [.794, .091, .093]], x)
    const glove = skin
    oval(elbow, glove, x, .685, .01, .065, .093, .073)
    oval(elbow, glove, x - .035 * s, .677, .07, .031, .067, .038)
    for (let j = -1; j <= 1; j++) {
      oval(elbow, glove, x, .61, .046 * j, .036, j ? .069 : .086, .025, 0, 6)
    }

    const hip = arm + 4
    const knee = hip + 1
    const legX = .135 * s
    loft(hip, navy, [
      [.393, 0, 0], [.443, .101, .112], [.565, .107, .117],
      [.74, .116, .14], [.87, .095, .112], [.91, 0, 0],
    ], legX)
    loft(knee, ink, [
      [.083, .081, .107], [.24, .089, .096], [.39, .103, .114],
      [.47, .101, .112], [.531, 0, 0],
    ], legX)
    loft(knee, rim, [[.301, .104, .113], [.339, .107, .118]], legX)
    loft(knee, navy, [
      [.012, 0, 0], [.012, .114, .184, .055], [.062, .117, .19, .061],
      [.116, .107, .175, .058], [.165, .089, .119], [.202, 0, 0],
    ], legX)
  }
  const data = new VertexData()
  const normals: number[] = []
  VertexData.ComputeNormals(positions, indices, normals)
  data.positions = positions
  data.indices = indices
  data.colors = colors
  data.normals = normals
  data.matricesIndices = bones
  data.matricesWeights = weights
  return data
}

function costume(scene: Scene, type: Role) {
  const mesh = new Mesh(type + '-template', scene)
  tailor(type === 'driver').applyToMesh(mesh)
  mesh.setEnabled(false)
  const base = new StandardMaterial(type, scene)
  base.specularColor.set(.08, .1, .13)
  base.emissiveColor.set(.31, .31, .35)
  const flash = base.clone(type + '-flash')
  flash.disableLighting = true
  flash.emissiveColor.set(1, .61, .42)
  flash.useEmissiveAsIllumination = true
  const suction = base.clone(type + '-suction')
  suction.emissiveColor.set(.03, .36, .46)
  suction.useEmissiveAsIllumination = true

  const shadow = new Mesh(type + '-shadow', scene)
  const data = new VertexData()
  const positions = [0, .012, 0], indices: number[] = [], colors = [0, 0, 0, .72]
  for (let i = 0; i < 16; i++) {
    positions.push(.48 * Math.cos(i * Math.PI / 8), .012, .34 * Math.sin(i * Math.PI / 8))
    indices.push(0, 1 + i, 1 + (i + 1) % 16)
    colors.push(0, 0, 0, 0)
  }
  const normals: number[] = []
  VertexData.ComputeNormals(positions, indices, normals)
  data.positions = positions
  data.indices = indices
  data.colors = colors
  data.normals = normals
  data.applyToMesh(shadow)
  shadow.setEnabled(false)
  shadow.hasVertexAlpha = true
  const shade = new StandardMaterial(type + '-shade', scene)
  shade.disableLighting = true
  shadow.material = shade
  return { mesh, shadow, base, flash, suction }
}

// Clones share vertex buffers and materials. Only the poses are per actor.
const wardrobes = new WeakMap<Scene, Partial<Record<Role, ReturnType<typeof costume>>>>()

export function createActor(scene: Scene, type: Role) {
  const wardrobe = wardrobes.get(scene) ?? {}
  wardrobes.set(scene, wardrobe)
  const asset = wardrobe[type] ??= costume(scene, type)
  const root = new TransformNode(type, scene)
  const mesh = asset.mesh.clone(type, root)
  const shadow = asset.shadow.clone('contact', root)
  mesh.setEnabled(true)
  shadow.setEnabled(true)
  mesh.material = asset.base
  mesh.isPickable = shadow.isPickable = false
  const skeleton = rig(scene)
  mesh.skeleton = skeleton
  const driver = type === 'driver'

  if (!driver) mesh.scaling.set(.83,.94,.88)
  let step = Math.random() * 2 * Math.PI
  let stride = 0, hover = 0, reach = 0, flash = 0
  const phase = step
  return {
    root,
    opacity(value:number) { mesh.visibility=value },
    update(timeSeconds: number, dtSeconds: number, moving: boolean, attacking: boolean,
      pulled: boolean, hit: boolean, height: number, stagger: boolean, leap: boolean, dying = 0) {
      const blend = 1 - Math.exp(-13 * dtSeconds)
      stride += ((moving ? 1 : 0) - stride) * blend
      hover += ((pulled ? 1 : 0) - hover) * blend
      reach += ((attacking ? 1 : 0) - reach) * blend
      flash = hit ? .09 : Math.max(0, flash - dtSeconds)
      mesh.material = flash > 0 ? asset.flash : pulled ? asset.suction : asset.base
      step += dtSeconds * (driver ? 6.7 : 10.6) * stride
      const breath = Math.sin(timeSeconds * 3.2 + phase)
      const wave = Math.sin(step) * stride
      const sway = driver ? .106 * wave + .042 * breath : .036 * wave
      const lean = (driver ? .16 : .40) + .31 * reach + .065 * stride - .38 * hover - (stagger ? .32 : 0)
      const liftBack = stagger ? Math.min(1,height*2+.24) : 0
      mesh.position.y = height + .014*breath + .043*Math.abs(wave) + hover*.055*breath
      shadow.scaling.setAll(Math.max(.05, 1-height*.36-dying))
      mesh.scaling.y = (driver?1:.94) * (1-dying**3)
      mesh.rotation.x = liftBack*.6 + dying*1.1 + (leap ? .38:0)
      mesh.position.y += .55*(liftBack+dying)
      mesh.rotation.z = dying*(driver ? .72:-1.2) + hover*.28*breath
      if (!driver) mesh.position.y -= .035*stride
      mesh.position.x = sway * .43
      const b = skeleton.bones
      b[0].setYawPitchRoll(wave * .13, lean - flash * 1.7, sway + hover * .15 * breath)
      b[1].setYawPitchRoll(-wave * .12, -lean * .84 + .045 * breath, driver ? .13 : 0)
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1
        const walk = s * wave
        const arm = 2 + i * 2
        const hip = arm + 4
        const swing = -.63 + s*.18 + walk*(driver ? .37:.89) - 1.22*reach + liftBack*.72
        b[arm].setYawPitchRoll(-s * .14, swing - hover * .4, s * (.095 + .79 * hover + .92 * liftBack))
        b[arm + 1].setYawPitchRoll(0, driver ? -.29 + .19 * reach : -.54 - .47 * stride - .25 * reach, -s * .12)
        b[hip].setYawPitchRoll(0, -.57 * walk - .26 * hover - liftBack*.5, s * .045)
        const lift = Math.max(0, s * Math.cos(step)) * stride
        b[hip + 1].setYawPitchRoll(0, .08 + .66 * lift + hover * .62, 0)
      }
    },
    dispose() {
      root.dispose()
      skeleton.dispose()
    },
  }
}
