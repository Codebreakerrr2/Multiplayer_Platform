import type { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { HZ, type Player } from '../shared/game'
import { grain } from './harborLight'
import { skeletonBody, skeletalArm, skull, humerus, swordHand } from './guardianBones'
import { fireBlade } from './guardianFire'

type Point = [number, number, number]
type Ring = [height: number, width: number, depth: number, offsetX?: number, offsetZ?: number]
const iron = 0,
  lacquer = 1,
  brass = 2,
  ember = 3
// Batch bones and fittings per moving joint.
export function forge(scene: Scene, parent: TransformNode, material: ShaderMaterial) {
  const pos: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    normals: number[] = []
  function band(count: number, rows: number, metal: number, point: (i: number, a: number) => [Point, Point]) {
    const start = pos.length / 3
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < count; j++) {
        const [v, n] = point(i, (2 * Math.PI * j) / count)
        pos.push(...v)
        normals.push(...n)
        colors.push(metal, 0, 0, 1)
        if (!i) continue
        const k = start + i * count + j,
          l = start + i * count + ((j + 1) % count)
        indices.push(k - count, k, l, l, l - count, k - count)
      }
  }
  function shell(rows: Ring[], metal: number, dip = 0) {
    band(28, rows.length, metal, (i, a) => {
      const [y, w, d, x = 0, z = 0] = rows[i],
        s = Math.sin(a),
        c = Math.cos(a)
      const prev = rows[Math.max(i - 1, 0)],
        next = rows[Math.min(i + 1, rows.length - 1)]
      const slope = (prev[1] - next[1]) / Math.max(0.02, next[0] - prev[0])
      return [
        [x + s * w, y - dip * c * c, z + c * d],
        [s, slope, c],
      ]
    })
  }
  function tube(path: [...Point, number][], metal: number) {
    let u = new Vector3(0, 0, 1)
    const basis = path.map((_, i) => {
      const a = path[Math.max(0, i - 1)],
        b = path[Math.min(i + 1, path.length - 1)]
      const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      if (Math.abs(Vector3.Dot(dir, u)) > 0.98) u = new Vector3(1, 0, 0)
      const v = Vector3.Cross(dir, u).normalize()
      u = Vector3.Cross(v, dir).normalize()
      return [u, v]
    })
    band(10, path.length, metal, (i, a) => {
      const [x, y, z, r] = path[i],
        [u, v] = basis[i]
      const n = u.scale(Math.cos(a)).addInPlace(v.scale(Math.sin(a)))
      return [
        [x + r * n.x, y + r * n.y, z + r * n.z],
        [n.x, n.y, n.z],
      ]
    })
  }
  function finish() {
    const m = new Mesh(parent.name, scene),
      data = new VertexData()
    data.positions = pos
    data.indices = indices
    data.colors = colors
    data.normals = normals
    data.applyToMesh(m)
    m.parent = parent
    m.material = material
    m.isPickable = false
    return m
  }
  return { shell, tube, finish }
}

function create(scene: Scene) {
  const root = new TransformNode('Glutwächter', scene)
  const mat = new ShaderMaterial(
    'Rußeisen',
    scene,
    {
      vertexSource: `precision highp float;
    attribute vec3 position,normal;attribute vec4 color;
    uniform mat4 worldView,projection;
    varying vec3 p,n,eye;varying float h,faceView;
    void main(){
      p=position;h=color.r;
      vec4 v=worldView*vec4(position,1.);
      n=mat3(worldView)*normalize(normal);eye=-v.xyz;
      faceView=dot(normalize(eye),-normalize(worldView[2].xyz));
      gl_Position=projection*v;
    }`,
      fragmentSource: `precision highp float;
    ${grain}
    varying vec3 p,n,eye;varying float h,faceView;
    uniform float time,fade,heat;
    void main(){
      vec3 N=normalize(n),V=normalize(eye);
      float rim=pow(1.-clamp(abs(dot(N,V)),0.,1.),2.);
      float l=clamp(dot(N,normalize(vec3(-.6,.85,-.54))),0.,1.);
      float spec=pow(max(0.,dot(N,normalize(vec3(-.32,.41,-.92)))),14.);
      float patina=noise2(p.xy*13.+p.z*8.)*.23+noise2(p.xy*81.)*.12;
      float flow=noise2(vec2(p.x*4.+p.z,p.y*3.-time*2.7));
      vec3 base=h<.5?vec3(.105,.119,.16):h<1.5?vec3(.43,.066,.046):h<2.5?vec3(.88,.49,.18):vec3(.65,.042,.016);
      vec3 c=base*(.55+l*.75+patina)+vec3(.82,.66,.42)*spec*.67;
      c+=vec3(.92,.165,.025)*(rim*(.48+flow*.7)+(.08+.27*heat)*(.5+N.x*.5));
      if(h>2.5&&h<4.5)c=h>3.5?vec3(1.,.96,.6):vec3(1.,.22+.42*flow,.028);
      float opacity=h>2.5?.92:.69;
      if(h>5.5) {
        float shine=pow(1.-clamp(abs(dot(N,V)),0.,1.),3.);
        c=mix(vec3(.21,.105,.39),vec3(.69,.46,.96),.17+.54*l+.36*flow);
        c+=vec3(.58,.51,.76)*shine+vec3(.22,.15,.22)*spec+vec3(.24,.065,.016)*heat;
        opacity=.59+.22*shine;
        if(h>6.5&&h<9.5){c=vec3(.055,.016,.097);opacity=.95;}
        if(h>7.5&&h<9.5){c=vec3(1.,.91+.08*flow,.39+.32*l);opacity=1.;}
        if(h>8.5&&h<9.5){c=vec3(.85,.69,1.);opacity=.86;}
      }
      // Translucent bone must not show the eyes or teeth through the occiput.
      if(h>6.5)opacity*=smoothstep(-.13,.14,faceView);
      float clearCentre=smoothstep(.33,1.22,abs(eye.x)+max(0.,-eye.y-.33)*1.3);
      gl_FragColor=vec4(c,fade*opacity*mix(.085,1.,clearCentre)*smoothstep(.35,2.1,-eye.z));
    }`,
    },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: ['worldView', 'projection', 'time', 'fade', 'heat'],
      needAlphaBlending: true,
    },
  )
  mat.backFaceCulling = false
  const torso = new TransformNode('Rippenbogen', scene)
  torso.parent = root
  const body = forge(scene, torso, mat)
  skeletonBody(body)
  body.finish()

  // The sculpt faces local -Z. Keep the skull on the player's +Z aim axis,
  // independent of the shoulder turn during the cut.
  const head = new TransformNode('Wächterschädel', scene)
  head.parent = root
  head.rotation.y = Math.PI
  const cranium = forge(scene, head, mat)
  skull(cranium)
  cranium.finish()

  // Local +Y along each bone. The wrist carries both the fingers and the weapon.
  const armLength = 1.3,
    forearmLength = 1.26
  const upper = new TransformNode('Oberarm', scene)
  upper.parent = root
  upper.rotationQuaternion = Quaternion.Identity()
  const upperMesh = forge(scene, upper, mat)
  humerus(upperMesh)
  upperMesh.finish().scaling.y = armLength
  const arm = new TransformNode('Ellbogen', scene)
  arm.parent = upper
  arm.rotationQuaternion = Quaternion.Identity()
  arm.position.y = armLength
  const sleeve = forge(scene, arm, mat)
  skeletalArm(sleeve)
  sleeve.finish().scaling.y = forearmLength
  const grip = new TransformNode('Handgelenk', scene)
  grip.parent = arm
  grip.position.y = forearmLength
  grip.rotationQuaternion = Quaternion.Identity()
  const solve = swordPose(upper, arm, grip)
  const sword = forge(scene, grip, mat)
  sword.tube(
    [
      [0, 0, -0.8, 0.08],
      [0, 0, 0.46, 0.086],
    ],
    iron,
  )
  for (let i = 0; i < 12; i++) {
    const z = -0.81 + i * 0.096
    sword.tube(
      [
        [0, 0, z, 0.092],
        [0, 0, z + 0.029, 0.093],
      ],
      i === 0 ? brass : lacquer,
    )
  }
  swordHand(sword)
  sword.tube(
    [
      [0, 0, 0.24, 0.1],
      [0, 0, 0.35, 0.36],
      [0, 0, 0.41, 0.315],
      [0, 0, 0.45, 0.145],
    ],
    brass,
  )
  for (const s of [-1, 1])
    sword.tube(
      [
        [0, 0, 0.33, 0.083],
        [0, 0.46 * s, 0.35, 0.067],
        [0, 0.62 * s, 0.55, 0.005],
      ],
      ember,
    )
  sword.finish()
  return { root, torso, solve, mat, flame: fireBlade(scene, grip, root) }
}
function smooth(t: number) {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

// Solve the two bone chain for a sword grip target. Project the outside elbow pole
// onto the plane normal to the reach, then convert world rotations to joint space.
function swordPose(upper: TransformNode, arm: TransformNode, grip: TransformNode) {
  const axis = new Vector3(),
    pole = new Vector3(),
    elbow = new Vector3(),
    lower = new Vector3()
  const up = Vector3.Up(),
    forearm = Quaternion.Identity(),
    blade = Quaternion.Identity(),
    inv = Quaternion.Identity()
  return (turn: number, f: number, lift: number, windup: number) => {
    const shoulder = upper.position.set(1.39 * Math.cos(turn), 3.31, -1.39 * Math.sin(turn))
    axis.set(
      1.63 - 1.6 * f + 0.32 * windup,
      1.15 + 0.45 * lift + 0.89 * windup,
      1.2 + 0.55 * lift - 0.44 * windup,
    )
    axis.subtractInPlace(shoulder)
    const reach = axis.length()
    axis.scaleInPlace(1 / reach)
    pole.set(1, -0.28, -0.85)
    const dot = Vector3.Dot(axis, pole)
    pole.set(pole.x - axis.x * dot, pole.y - axis.y * dot, pole.z - axis.z * dot).normalize()
    const l1 = arm.position.y,
      l2 = grip.position.y
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach)
    axis.scaleToRef(along, elbow)
    pole.scaleInPlace(Math.sqrt(Math.max(0, l1 * l1 - along * along)))
    elbow.addInPlace(pole)
    axis.scaleToRef(reach, lower)
    lower.subtractInPlace(elbow).normalize()
    Quaternion.FromUnitVectorsToRef(up, elbow.normalize(), upper.rotationQuaternion!)
    Quaternion.FromUnitVectorsToRef(up, lower, forearm)
    upper.rotationQuaternion!.conjugateToRef(inv)
    inv.multiplyToRef(forearm, arm.rotationQuaternion!)
    Quaternion.RotationYawPitchRollToRef(
      1.19 - 2.65 * f + 0.18 * windup,
      -0.71 + 0.98 * f - 0.31 * windup,
      -0.45 + 0.84 * f,
      blade,
    )
    forearm.conjugateToRef(inv)
    inv.multiplyToRef(blade, grip.rotationQuaternion!)
  }
}

export function guardians(scene: Scene) {
  const pool: ReturnType<typeof create>[] = []
  let count = 0
  return {
    begin() {
      count = 0
    },
    pose(p: Player, at: { x: number; y: number; z: number }, yaw: number, tick: number) {
      const g = p.guardian
      if (!p.hp || !g || g.until <= tick) return
      const { root, torso, solve, mat, flame } = pool[count] ?? (pool[count] = create(scene))
      count++
      root.setEnabled(true)
      const t = tick / HZ,
        age = tick - g.until + 12 * HZ
      const fade = Math.max(0, Math.min(1, age / 10, (g.until - tick) / 14))
      const phase = tick - (g.strike ?? -100)
      const swing = Math.max(0, (phase + 3) / 6)
      const windup = Math.max(0, 1 - Math.abs(phase + 2.5) / 2.5)
      const f = smooth(swing) * (1 - smooth((phase - 4) / 6))
      const lift = Math.sin(f * Math.PI)
      root.position.set(
        at.x + Math.sin(yaw) * 0.52,
        at.y + 0.046 * Math.sin(t * 3),
        at.z + Math.cos(yaw) * 0.52,
      )
      root.rotation.y = yaw
      root.scaling.set(1, 0.52 + 0.48 * fade, 1)
      const turn = -0.77 * f + 0.13 * windup + 0.044 * Math.sin(t * 2.1)
      torso.rotation.y = turn
      solve(turn, f, lift, windup)
      mat.setFloat('time', t)
      mat.setFloat('fade', fade)
      mat.setFloat('heat', lift)
      flame(t, fade, swing)
    },
    end() {
      for (let i = count; i < pool.length; i++) pool[i].root.setEnabled(false)
    },
  }
}
