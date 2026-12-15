import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import { DURATION, RADIUS, HZ, type Core, type Point } from '../shared/game'
import { BLOCKS, HALF_X, HALF_Z, groundAt } from '../shared/level'
import type { Trails } from './ribbons'

const tau = Math.PI * 2
const cyan = 0x48deff
const violet = 0x956bff

// A small camera-facing surface renders the apparent lens. Actual particles
// spiral in world space, independently of the observer's viewing angle.
const lens = `
precision highp float;
varying vec2 p;
uniform float time;
void main(){
  float tilt = .3 + .08 * sin(time * 2.);
  vec2 q = mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p;
  // Skip the transparent corners before evaluating noise, rays and lensing.
  if (dot(q,q) > .64 && abs(q.y) > .28) discard;
  float r = length(q);
  float a = atan(q.y,q.x);
  float ring = .275 + .003*sin(6.*a+time*5.);
  float d = r - ring;
  float corona = exp(-15.*abs(d));
  float bands = sin(d*126. + .8*sin(a*8.+time*4.)-time*9.);
  float ray = pow(.5+.5*cos(a*7.+time*5.+sin(a*16.-time*2.)),4.);
  vec3 ice = vec3(.11,.91,1.);
  vec3 violet = vec3(.57,.31,1.);
  vec3 rim = mix(violet,ice,smoothstep(-.15,.15,q.y-.56*q.x+.023*bands));
  vec3 color = rim * (1.24*corona + .24*ray);
  color += vec3(.8,1.,1.)*(1.-smoothstep(.0,.015,abs(d)));
  float alpha = min(1.,corona * (1.52+.32*bands+.68*ray));

  // Behind the lower band the event horizon is opaque.
  float inside = 1.-smoothstep(-.014,-.003,d);
  color = mix(color, vec3(.002,.003,.018)+.06*rim*pow(r*3.4,4.),inside);
  alpha = max(alpha,inside);

  // The lens bends the far side of the disk up and around the rim.
  float bend = max(0.,1.-q.x*q.x*8.);
  float warp = q.y - .314*sqrt(bend);
  float arch = 1.-smoothstep(.002,.023,abs(warp));
  arch *= smoothstep(.0,.1,bend);
  float y = .081*bend + q.y;
  float equator = exp(-28.*abs(y));
  float thermal = .82+.18*cos(y*255.+sin(q.x*29.+time*5.)*1.6);
  float disk = equator * (1.5 - abs(q.x)) * thermal;
  disk += .78*arch;
  disk += .95*(1.-smoothstep(.004,.01,abs(y)));
  disk *= 1.-smoothstep(.50,1.,abs(q.x));
  vec3 plasma = mix(violet,ice,smoothstep(-.22,.25,q.x-.9*y));
  color = mix(color,plasma*1.1 + vec3(.66,.62,.65)*disk*disk,min(1.,disk));
  gl_FragColor = vec4(color, max(alpha,min(1.,disk)));
}`

const count = 96
const circle = Array.from({ length: count }, (_, i) => {
  const dx = Math.sin((tau * i) / count),
    dz = Math.cos((tau * i) / count)
  return { dx, dz, invX: 1 / (Math.abs(dx) < 1e-8 ? 1e-8 : dx), invZ: 1 / (Math.abs(dz) < 1e-8 ? 1e-8 : dz) }
})

/** Clip a projected ring against the same walls as the simulation. One slab
 * intersection per wall and ray replaces repeated walkability/vision tests. */
function reach(x: number, z: number, invX: number, invZ: number) {
  let r = Math.min(RADIUS, (Math.sign(invX) * HALF_X - x) * invX, (Math.sign(invZ) * HALF_Z - z) * invZ)
  for (const b of BLOCKS) {
    const tx = (b.x - x) * invX,
      rx = Math.abs(b.hx * invX)
    if (tx - rx > r || tx + rx < 0) continue
    const tz = (b.z - z) * invZ,
      rz = Math.abs(b.hz * invZ)
    const enter = Math.max(0, tx - rx, tz - rz)
    if (enter <= Math.min(r, tx + rx, tz + rz)) r = enter
  }
  return r
}

export function contour() {
  const radii = new Float32Array(count)
  let x = Infinity,
    z = Infinity
  return (lines: Trails, center: Point, preview: boolean) => {
    lines.origin(center)
    if (x !== center.x || z !== center.z) {
      x = center.x
      z = center.z
      for (let i = 0; i < count; i++) {
        const { invX, invZ } = circle[i]
        radii[i] = reach(x, z, invX, invZ)
      }
    }
    const slices = preview ? 4 : 16
    for (let k = 0; k < count; k += slices) {
      for (let j = 0; j <= slices; j++) {
        const i = (k + j) % count
        const { dx, dz } = circle[i]
        const r = radii[i]
        const width = j && j < slices ? (preview ? 0.048 : 0.082) : 0
        lines.surface(r * dx, 0.055, r * dz, width, cyan, preview ? 0.83 : 0.65)
      }
    }
  }
}

export function singularity(scene: Scene) {
  const disk = CreatePlane('Tiefpunkt', { size: 1 }, scene)
  disk.billboardMode = Mesh.BILLBOARDMODE_ALL
  disk.setEnabled(false)
  disk.alphaIndex = 1
  disk.isPickable = false
  const shader = new ShaderMaterial(
    'Ereignishorizont',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      varying vec2 p;
      void main(){
        gl_Position = worldViewProjection * vec4(position,1.);
        p = position.xy * 2.;
      }`,
      fragmentSource: lens,
    },
    { attributes: ['position'], uniforms: ['worldViewProjection', 'time'], needAlphaBlending: true },
  )
  shader.backFaceCulling = false
  disk.material = shader
  shader.isReadyForSubMesh(disk, disk.subMeshes[0])

  const area = contour()
  const lamp = new PointLight('Flutlicht', new Vector3(), scene)
  lamp.diffuse = Color3.FromHexString('#50c7ff')
  lamp.range = RADIUS
  lamp.intensity = 0
  return (lines: Trails, t: number, core?: Core) => {
    disk.setEnabled(!!core)
    if (!core) {
      lamp.intensity = 0
      return
    }
    const size = Math.min(1, (DURATION - core.life + 2) / 5, core.life / 5)
    // Keep the lens above the heads of enemies gathered beneath it.
    const y = 2.62 + 0.085 * Math.sin(t * 5)
    shader.setFloat('time', t)
    disk.position.set(core.x, (core.y ?? groundAt(core.x, core.z)) + y, core.z)
    const eye = scene.activeCamera?.position
    const near = eye ? Math.min(1, Vector3.Distance(eye, disk.position) / 3.5) : 1
    disk.scaling.setAll(5.9 * size * near)
    lamp.position.copyFrom(disk.position)
    lamp.intensity = 1.7 * size
    area(lines, core, false)

    // Let airborne streams pass over ledges without the kinks of a projected
    // line. The radius and timer below remain attached to the ground.
    for (let j = 0; j < 3; j++) {
      const phase = (tau * j) / 3 + t * 1.8
      for (let i = 0; i <= 48; i++) {
        const u = i / 48,
          angle = phase + 4.8 * u
        const envelope = Math.sin(Math.PI * u)
        const r = (0.52 + (RADIUS - 0.8) * (1 - u) ** 1.5) * size
        const x = Math.cos(angle) * r,
          z = Math.sin(angle) * r
        const rise = 0.23 + (y - 0.23) * u + 0.4 * envelope * Math.sin(2 * angle)
        lines.point(x, rise, z, 0.124 * envelope, j === 0 ? violet : cyan, 0.71 * envelope)
      }
    }
    for (let i = 0; i < 54; i++) {
      const u = (t * 0.98 + i * 0.38197) % 1
      const angle = i * 8.13 + u * 6
      const r = (0.58 + (1 - u) ** 2 * (RADIUS - 0.64)) * size
      const altitude = y + (1 - u) * Math.sin(i * 2.6) * 1.95
      const x = r * Math.cos(angle),
        z = r * Math.sin(angle)
      const wave = Math.sin(u * Math.PI)
      lines.spark(
        x,
        altitude,
        z,
        -0.16 * z - 0.1 * x,
        (y - altitude) * 0.12,
        0.16 * x - 0.1 * z,
        (0.04 + 0.03 * (i % 3)) * wave,
        i % 3 ? cyan : violet,
        wave,
      )
    }
    // A shrinking timer at the base lets players anticipate the collapse.
    for (let j = 0; j < Math.ceil(core.life / HZ); j++) {
      for (let i = 0; i <= 12; i++) {
        const a = (j * tau) / 3 + (1.98 * i) / 12 + t
        lines.surface(1.2 * Math.cos(a), 0.085, 1.2 * Math.sin(a), i && i < 12 ? 0.12 : 0, cyan)
      }
    }
  }
}
