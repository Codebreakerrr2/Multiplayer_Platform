import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder'
import type { Field } from './lens'
import type { Scene } from '@babylonjs/core/scene'
import { inValley } from '../shared/valley'
import { DURATION, type Core, obstacles, RADIUS, type Point } from '../shared/game'
import { HALF_X, HALF_Z } from '../shared/level'
import type { Trails } from './ribbons'

const tau = Math.PI * 2
const cyan = 0x48deff
const violet = 0x956bff

const count = 96
const circle = Array.from({ length: count }, (_, i) => {
  const dx = Math.sin((tau * i) / count),
    dz = Math.cos((tau * i) / count)
  return { dx, dz, invX: 1 / (Math.abs(dx) < 1e-8 ? 1e-8 : dx), invZ: 1 / (Math.abs(dz) < 1e-8 ? 1e-8 : dz) }
})

/** Clip a projected ring against the same walls as the simulation. One slab
 * intersection per wall and ray replaces repeated walkability/vision tests. */
function reach(x: number, z: number, invX: number, invZ: number) {
  let r = inValley(z)
    ? RADIUS
    : Math.min(RADIUS, (Math.sign(invX) * HALF_X - x) * invX, (Math.sign(invZ) * HALF_Z - z) * invZ)
  for (const b of obstacles({ x, z })) {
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

export function coreField(c: Core) {
  const compression = Math.max(0, 1 - c.life / 17)
  const radius =
    (0.23 + 1.21 * Math.min(1, ((c.duration ?? DURATION) - c.life) / 46)) * (1 - 0.62 * compression ** 3)
  return { ...c, compression, radius }
}
export function singularity(scene: Scene) {
  const sphere = CreateSphere('Ereignishorizont', { diameter: 2, segments: 22 }, scene)
  const disk = CreatePlane('Akkretion', { size: 2 }, scene)
  const horizon = new ShaderMaterial(
    'Photonensphäre',
    scene,
    {
      vertexSource: `precision highp float;
 attribute vec3 position,normal;
 uniform mat4 worldViewProjection,world;
 varying vec3 n,pos;
 void main(){pos=(world*vec4(position,1.)).xyz;n=normal;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;
 varying vec3 n,pos;
 uniform vec3 cameraPosition;
 uniform float eclipse;
 void main(){
  float edge=1.-clamp(dot(normalize(n),normalize(cameraPosition-pos)),0.,1.);
  vec3 rim=mix(vec3(.44,.16,1.),vec3(.39,.95,1.),smoothstep(-.8,.7,n.y+n.x*.37));
  rim=mix(rim,vec3(1.,.32,.08)+vec3(.0,.28,.18)*smoothstep(-.4,.7,n.y),eclipse);
  gl_FragColor=vec4(vec3(.002,.001,.012)+rim*(.17*pow(edge,3.)+1.6*pow(edge,8.)),1.);
 }`,
    },
    {
      attributes: ['position', 'normal'],
      uniforms: ['worldViewProjection', 'world', 'cameraPosition', 'eclipse'],
    },
  )
  sphere.material = horizon
  const plasma = new ShaderMaterial(
    'Plasmastrom',
    scene,
    {
      vertexSource: `precision highp float;
 attribute vec3 position;
 uniform mat4 worldViewProjection;
 varying vec2 uv;
 void main(){uv=position.xy;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;
 varying vec2 uv;
 uniform float time,eclipse;
 void main(){
  float r=length(uv);
  if(r>.99||r<.26)discard;
  float a=atan(uv.y,uv.x)+time;
  float bands=.5+.5*sin(r*124.+sin(a*5.+r*23.)*1.6+sin(a*3.+r*14.)*3.);
  float arc=.57+.43*cos(3.*a+18.*r+sin(7.*a+24.*r)*.64);
  float heat=exp(-5.3*abs(r-.365))*(.36+.6*bands+.7*arc);
  vec3 c=mix(vec3(.37,.13,1.),vec3(.18,.92,1.),.5+.5*sin(a+7.*r));
  if(eclipse>.5){
   // Polar, periodic noise winds into the inner rim without a UV seam.
   float arm=a+3.1*log(r)+.14*sin(a*5.+r*29.);
   float curl=sin(arm*5.+sin(arm*3.+r*19.))+.42*sin(arm*13.-r*37.+bands);
   float fuel=1.-smoothstep(.39,.91,r-.13*curl);
   float ember=pow(max(0.,.5+.5*sin(arm*5.+bands*.81)),6.)*fuel;
   float ring=exp(-32.*abs(r-.355));
   vec3 soot=vec3(.018,.014,.017)+vec3(.085,.074,.071)*bands*arc;
   vec3 burn=soot+vec3(.79,.135,.022)*ember+vec3(1.,.46,.13)*ring*(.65+bands);
   gl_FragColor=vec4(burn,fuel*(1.-smoothstep(.84,.99,r)));
   return;
  }
  gl_FragColor=vec4(c+vec3(.75)*heat*heat,min(1.,heat*1.63)*(1.-smoothstep(.76,.99,r)));
 }`,
    },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'time', 'eclipse'],
      needAlphaBlending: true,
    },
  )
  plasma.backFaceCulling = false
  disk.material = plasma
  for (const m of [sphere, disk]) {
    m.isPickable = false
    m.setEnabled(false)
  }
  const lamp = new PointLight('Flutlicht', Vector3.Zero(), scene)
  const ice = Color3.FromHexString('#50c7ff'),
    coal = Color3.FromHexString('#d94714')
  lamp.range = RADIUS
  lamp.intensity = 0
  return (lines: Trails, t: number, f?: Field & { eclipse?: boolean }) => {
    sphere.setEnabled(!!f)
    disk.setEnabled(!!f)
    if (!f) {
      lamp.intensity = 0
      return
    }
    const { radius: r, compression: k } = f
    const dark = !!f.eclipse
    horizon.setFloat('eclipse', dark ? 1 : 0)
    plasma.setFloat('eclipse', dark ? 1 : 0)
    lamp.diffuse = dark ? coal : ice
    sphere.position.set(f.x, f.y, f.z)
    sphere.scaling.setAll(r)
    disk.position.copyFrom(sphere.position)
    disk.rotation.set(1.23 + 0.14 * Math.sin(t * 1.9), 0.67, 0.27)
    disk.scaling.setAll(r * (3.24 - 0.49 * k))
    plasma.setFloat('time', t * 2.7 + 6 * k * k)
    lamp.position.copyFrom(sphere.position)
    lamp.intensity = 1.8 * Math.min(1, r * 2) * Math.max(0, 1 - f.y / 10)
    lines.origin(f)
    for (let j = 0; j < 3; j++) {
      const tilt = 0.48 + j * 0.86
      for (let i = 0; i <= 64; i++) {
        const u = i / 64,
          a = t * (2.2 + j) + u * tau + 4 * k
        const radius = r * (1.025 + 0.075 * j + 0.012 * Math.sin(7 * a + t * 8))
        const z = radius * Math.sin(a)
        lines.point(
          radius * Math.cos(a),
          z * Math.sin(tilt),
          z * Math.cos(tilt),
          r * 0.034 * Math.sin(Math.PI * u) ** 0.3,
          dark ? (j === 1 ? 0xe45515 : 0x9e4424) : j === 1 ? violet : cyan,
          0.88,
        )
      }
    }
    for (let i = 0; i < 78; i++) {
      const u = (t * 0.78 + i * 0.38197) % 1,
        a = i * 8.13 + u * 5.2 + k * 2
      const d = r * (1.02 + 3.1 * (1 - u) ** 2),
        x = d * Math.cos(a),
        z = d * Math.sin(a)
      const y = d * Math.sin(i * 2.6) * 0.82,
        fade = Math.sin(u * Math.PI)
      lines.spark(
        x,
        y,
        z,
        -0.11 * z - 0.18 * x,
        -0.23 * y,
        0.11 * x - 0.18 * z,
        r * (i % 7 ? 0.042 : 0.13) * fade,
        dark ? (i % 4 ? 0x9b8272 : 0xff6419) : i % 7 ? (i % 3 ? cyan : violet) : 0x938597,
        fade,
      )
    }
  }
}

// A real expanding shell intersects the architecture and is occluded by nearby bodies.
export function pressureWave(scene: Scene) {
  const shell = CreateSphere('Stoßfront', { diameter: 2, segments: 28 }, scene)
  const shader = new ShaderMaterial(
    'Kompressionsfront',
    scene,
    {
      vertexSource: `precision highp float;
 attribute vec3 position;
 uniform mat4 worldViewProjection,world;
 varying vec3 pos,n;
 void main(){n=position;pos=(world*vec4(position,1.)).xyz;gl_Position=worldViewProjection*vec4(position,1.);}`,
      fragmentSource: `precision highp float;
 uniform vec3 cameraPosition;
 uniform float age;
 varying vec3 pos,n;
 void main(){
   float f=1.-abs(dot(normalize(n),normalize(cameraPosition-pos)));
   float band=pow(f,4.);
   float ripple=.7+.3*sin(48.*n.y+9.*sin(n.x*8.)+age*32.);
   vec3 tint=mix(vec3(.29,.72,1.),vec3(.75,.35,1.),smoothstep(-.4,.65,n.y));
   gl_FragColor=vec4(tint+.8*band,(.095+.76*band+.16*ripple*f)*(1.-age));
 }`,
    },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'world', 'cameraPosition', 'age'],
      needAlphaBlending: true,
    },
  )
  shell.isPickable = false
  shell.material = shader
  shell.setEnabled(false)
  return (field?: Field) => {
    shell.setEnabled(!!field)
    if (!field) return
    const age = field.wave ?? 0
    shell.position.set(field.x, field.y, field.z)
    shell.scaling.setAll(9 * age * (2 - age))
    shader.setFloat('age', age)
  }
}
