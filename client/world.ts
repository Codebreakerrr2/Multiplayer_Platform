import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { Constants } from '@babylonjs/core/Engines/constants'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import { BLOCKS, HALF_X, HALF_Z, HALL, WALKWAY } from '../shared/level'
import { paving, pierMesh } from './terminalSurface'
import { terminal, vault } from './terminal'
import { wreck } from './wreck'
import { lamp, ticketOffice } from './cartoon'

const noise = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
`

// Low amber sun beneath the inverted ocean. Include camera position so
// the moving sheets of foam have parallax above the roofs and the wreck.
const sunset = 'normalize(vec3(-.92, .112, .31))'
const skyColor = `
void main() {
  vec3 d=normalize(pos);
  float h=max(0.,d.y);
  float facing=max(0.,dot(d,${sunset}));
  float glow=pow(facing,14.);
  vec3 sky=mix(vec3(.63,.37,.45),vec3(.21,.16,.38),smoothstep(.0,.24,h));
  sky+=vec3(.52,.28,.13)*glow + vec3(.54,.42,.18)*pow(facing,145.);
  sky=mix(sky,vec3(1.,.98,.83),smoothstep(.9982,.9987,facing));
  vec2 p=d.xz*(1.-eye.y/35.)/max(.078,h)+eye.xz/35.;
  float cloud=noise2(p*1.6+t*.008)+.36*noise2(p*4.4);
  float veil=smoothstep(.02,.19,h)*(1.-smoothstep(.19,.28,h));
  sky+=veil*smoothstep(.70,.74,cloud)*vec3(.27,.12,.19);
  sky+=veil*(1.-smoothstep(.0,.065,abs(cloud-.7)))*vec3(.32,.23,.08);
  float rays=noise2(p*vec2(5.,2.)+vec2(t*.03,0.));
  sky+=vec3(.02,.22,.33)*pow(rays,3.)*smoothstep(.06,.3,h);
  float water=smoothstep(.105,.273,h+.124*(cloud-.5));
  vec2 swell=p*vec2(4.,3.)+vec2(.15*t,.18*sin(5.*p.x+t*.46));
  float wave=noise2(swell)+.38*noise2(swell*3.4-t*.36)+.11*noise2(p*25.+t*.14);
  float foam=1.-smoothstep(.008,.04,abs(wave-.87));
  vec3 ocean=mix(vec3(.035,.045,.19),vec3(.007,.38,.54),wave*.86);
  ocean+=vec3(.17,.55,.49)*smoothstep(.88,.94,wave)*.53;
  ocean+=vec3(.68,1.,1.)*(foam*.45+.16*rays)*smoothstep(.13,.41,h);
  sky=mix(sky,ocean,water)+vec3(.25,.5,.5)*water*(1.-water);
  gl_FragColor=vec4(sky,1.);
}`

// A separate depth-writing sea plane submerges the lower decks of the ferry.
const seaColor = `
void main() {
  vec3 d=normalize(pos-eye);
  vec2 p=pos.xz;
  float facing=max(0.,dot(d,${sunset}));
  float wave=noise2(p*vec2(1.7,.64)+t*.29)+.4*noise2(p*vec2(3.2,1.3)-t*.41);
  vec3 surface=mix(vec3(.026,.05,.16),vec3(.06,.46,.51),wave*.73);
  surface+=vec3(1.,.44,.2)*pow(facing,15.)*smoothstep(.54,.91,wave);
  surface+=vec3(.4,.55,.5)*smoothstep(1.07,1.1,wave);
  float wake=max(abs(p.x)-extent.x,abs(p.y)-extent.y);
  surface+=vec3(.31,.43,.49)*(1.-smoothstep(.0,1.3,wake))*smoothstep(.66,.75,wave);
  vec3 mist=vec3(.58,.34,.45)+vec3(.45,.28,.11)*pow(facing,14.);
  gl_FragColor=vec4(mix(mist,surface,smoothstep(.0,.095,-d.y)),1.);
}`

const floorColor = `
uniform vec4 core0;
uniform vec4 core1;
uniform sampler2D paving;
float reflectedCore(vec2 p, vec4 light) {
  if (light.w <= 0.) return 0.;
  float d=length(p-light.xy)/light.z;
  return (1.-smoothstep(.0,1.,d))*light.w;
}
void main() {
  vec2 p=pos.xz;
  vec3 ray=normalize(pos-eye);
  vec3 c=texture2D(paving,.5+.5*p/extent).rgb;
  float variation=hash(floor(p));
  float grain=noise2(p*7.);
  float puddle=noise2(p*.83)+.39*grain;
  float ripple=noise2(p*vec2(9.,3.)+t*.13);
  float floodplain=max(smoothstep(${(-WALKWAY.near).toFixed(2)}-.18,${(-WALKWAY.near).toFixed(2)}+.61,-p.y),
    smoothstep(${WALKWAY.ramp - WALKWAY.left}-.25,${WALKWAY.ramp - WALKWAY.left}+.29,-p.x)*smoothstep(${-WALKWAY.far}-.21,${-WALKWAY.far}+.53,-p.y));
  float wet=max(floodplain,smoothstep(.6,.68,puddle))*(1.-.6*smoothstep(.0,.24,pos.y));
  float glint=wet*(.21+.79*ripple);
  c*=.81+.24*grain;
  c+=mix(vec3(.03,.13,.22),vec3(.02,.45,.44),floodplain)*glint;
  c+=vec3(.38,.47,.54)*floodplain*smoothstep(.84,.9,ripple);
  vec2 centre=fract(p)-.5+.36*vec2(sin(72.*variation),cos(32.*variation));
  float life=fract(.78*t+39.*variation);
  float ring=1.-smoothstep(.002,.021,abs(length(centre)-life*.28));
  c+=vec3(.21,.36,.38)*wet*ring*(1.-life)*(1.-smoothstep(.008,.046,fwidth(p.y)));
  float sun=max(0.,dot(ray.xz,${sunset}.xz));
  c+=vec3(.77,.31,.15)*pow(sun,21.)*(.09+glint*1.61);
  float windows=1.-smoothstep(.0,3.8,abs(p.y-${HALL.front.toFixed(2)}));
  windows*=1.-smoothstep(.0,3.4,max(${HALL.west.toFixed(2)}-p.x,p.x-${HALL.east.toFixed(2)}));
  c+=vec3(.88,.42,.14)*glint*windows*(.64+.31*sin(7.*p.x));
  float flood=reflectedCore(p,core0)+reflectedCore(p,core1);
  c+=vec3(.024,.20,.21)*flood*(.66+.56*glint);
  gl_FragColor=vec4(c,1.);
}`

function surroundings(scene: Scene, layer: 'sky' | 'pier' | 'sea') {
  const mesh =
    layer === 'sky'
      ? CreateBox('Himmelsmeer', { size: 2 }, scene)
      : layer === 'sea'
        ? CreateGround('Hafenbecken', { width: 280, height: 280 }, scene)
        : pierMesh(scene)
  const mat = new ShaderMaterial(
    mesh.name,
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      uniform vec3 cameraPosition;
      varying vec3 pos;
      varying vec3 eye;
      void main() {
        eye=cameraPosition;
        pos=position;
        ${
          layer === 'sky'
            ? `gl_Position=worldViewProjection*vec4(position+eye,1.);
          gl_Position.z=gl_Position.w*.999995;`
            : layer === 'sea'
              ? 'pos.y=-1.;gl_Position=worldViewProjection*vec4(pos,1.);'
              : 'gl_Position=worldViewProjection*vec4(position,1.);'
        }
      }`,
      fragmentSource: `
      precision highp float;
      varying vec3 pos;
      varying vec3 eye;
      uniform float t;
      uniform vec2 extent;
      ${noise}
      ${layer === 'sky' ? skyColor : layer === 'sea' ? seaColor : floorColor}`,
    },
    {
      attributes: ['position'],
      uniforms: ['worldViewProjection', 'cameraPosition', 't', 'extent', 'core0', 'core1'],
      samplers: layer === 'pier' ? ['paving'] : [],
    },
  )
  mat.setVector2('extent', { x: HALF_X, y: HALF_Z })
  if (layer === 'pier') mat.setTexture('paving', paving(scene))
  mat.backFaceCulling = false
  mesh.alwaysSelectAsActiveMesh = layer !== 'pier'
  mesh.isPickable = false
  mesh.material = mat
  return mat
}

type XYZ = [number, number, number]
const navy = 0x11283c,
  dark = 0x16394c,
  cyan = 0x58fbe8,
  red = 0xf45033,
  ivory = 0xffefcb
const orange = 0xffae51,
  brass = 0xde9253,
  sea = 0x137082

// Batch the port, then bake each floating prop into the same local coordinates
// as its pivot. The latter only need a transform update per frame.
export class Scenery {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  face(color: number, points: XYZ[], light = 1) {
    const start = this.positions.length / 3
    for (const p of points) {
      this.positions.push(...p)
      this.colors.push(
        ((color >> 16) * light) / 255,
        (((color >> 8) & 255) * light) / 255,
        ((color & 255) * light) / 255,
        1,
      )
    }
    for (let i = 2; i < points.length; i++) this.indices.push(start, start + i - 1, start + i)
  }

  beam(a: XYZ, b: XYZ, width: number, color: number) {
    const axis = Vector3.FromArray(b).subtractInPlace(Vector3.FromArray(a)).normalize()
    const side = Vector3.Cross(axis, Math.abs(axis.y) > 0.99 ? Vector3.Right() : Vector3.Up())
      .normalize()
      .scaleInPlace(width / 2)
    const up = Vector3.Cross(side, axis)
    const ring = ([x, y, z]: XYZ) => [side, up, side.negate(), up.negate()].map((v): XYZ => [x + v.x, y + v.y, z + v.z])
    const lo = ring(a),
      hi = ring(b)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(color, [lo[i], lo[j], hi[j], hi[i]], i < 2 ? 1 : 0.71)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const corner = (u: number, v: number, t: number): XYZ => [
      x + (u * w * c + t * d * s) / 2,
      y + (v * h) / 2,
      z + (t * d * c - u * w * s) / 2,
    ]
    const lo = [corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)]
    const hi = [corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1)]
    this.face(color, lo, 0.57)
    this.face(color, hi, 1.17)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(color, [lo[i], lo[j], hi[j], hi[i]], [0.92, 0.74, 1, 1.09][i])
    }
  }

  // Horizontal slices support tapered towers and hanging hulls.
  taper(x: number, y: number, z: number, h: number, r: number, top: number, color: number, n = 16, stretch = 1) {
    const ring = (radius: number, level: number) =>
      Array.from({ length: n }, (_, i): XYZ => {
        const theta = (2 * Math.PI * i) / n
        return [x + Math.cos(theta) * radius * stretch, level, z + Math.sin(theta) * radius]
      })
    const a = ring(r, y),
      b = ring(top, y + h)
    this.face(color, a, 0.75)
    this.face(color, b, 1.14)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.face(color, [a[i], a[j], b[j], b[i]], 0.87 - 0.22 * Math.cos((i * 2 * Math.PI) / n))
    }
  }

  finish(scene: Scene, paint: ShaderMaterial, name = 'Luvhafen') {
    const data = new VertexData()
    data.positions = this.positions
    data.colors = this.colors
    data.indices = this.indices
    const mesh = new Mesh(name, scene)
    data.applyToMesh(mesh)
    mesh.material = paint
    mesh.isPickable = false
    return mesh
  }
}

// Painted side colours are preserved at close range. At city distances the
// evening haze shifts silhouettes towards violet and scatters the sunset.
function enamel(scene: Scene) {
  const paint = new ShaderMaterial(
    'Emaillack',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 worldViewProjection;
      uniform mat4 world;
      uniform vec3 cameraPosition;
      varying vec3 tint;
      void main() {
        vec3 pos=(world*vec4(position,1.)).xyz;
        vec3 ray=pos-cameraPosition;
        float glow = pow(max(0.,dot(normalize(ray),${sunset})),16.);
        float dist = length(ray);
        float mist = .82*smoothstep(12.,102.,dist);
        vec3 local=color.rgb*mix(vec3(.48,.52,.67),vec3(1.),smoothstep(-.4,1.72,pos.y));
        tint = mix(local,vec3(.26,.23,.41)+glow*vec3(.47,.17,.1),mist);
        tint += vec3(.09,.04,.025)*glow*smoothstep(12.,43.,dist);
        gl_Position=worldViewProjection*vec4(position,1.);
      }`,
      fragmentSource: `
      precision mediump float;
      varying vec3 tint;
      void main() { gl_FragColor = vec4(tint,1.); }`,
    },
    { attributes: ['position', 'color'], uniforms: ['worldViewProjection', 'world', 'cameraPosition'] },
  )
  paint.backFaceCulling = false
  return paint
}

// Bake the terminal signage once at native texture resolution.
function sign(scene: Scene, label: string, width: number, height: number, darkSign = false) {
  const size = { width: 1024, height: Math.round((1024 * height) / width) }
  const tex = new DynamicTexture(label, size, scene, true)
  const ctx = tex.getContext() as CanvasRenderingContext2D,
    h = size.height
  const glow = ctx.createLinearGradient(0, 0, 0, h)
  glow.addColorStop(0, darkSign ? '#146271' : '#ffaf50')
  glow.addColorStop(0.62, darkSign ? '#103c55' : '#fff4c4')
  glow.addColorStop(1, darkSign ? '#091b30' : '#f18e44')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 1024, h)
  ctx.strokeStyle = darkSign ? '#64eee2' : '#cd6730'
  ctx.lineWidth = 7
  ctx.strokeRect(12, 12, 1000, h - 24)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 ' + h * 0.88 + 'px sans-serif'
  ctx.fillStyle = darkSign ? '#fff4db' : '#102e42'
  ctx.fillText(label, 512, h * 0.535, 710)
  for (const x of [88, 936]) {
    for (let i = -1; i <= 1; i++) ctx.fillRect(x - 41 + i * 8, h / 2 + i * h * 0.13 - 4, 82, 8)
  }
  tex.update()
  const mat = new StandardMaterial(label, scene)
  mat.disableLighting = true
  mat.emissiveColor = Color3.White()
  mat.diffuseTexture = tex
  return (x: number, y: number, z: number, yaw: number) => {
    const plane = CreatePlane(label, { width, height }, scene)
    plane.position.set(x, y, z)
    plane.rotation.y = yaw
    plane.material = mat
    plane.isPickable = false
  }
}

function trawler(g: Scenery, x: number, y: number, z: number, scale: number, inverted = false) {
  const up = inverted ? -scale : scale
  const part = (offset: number, height: number, w: number, h: number, d: number, color: number) => {
    g.box(x + offset * scale, y + height * up, z, w * scale, h * scale, d * scale, color)
  }
  g.taper(x, y - 1.6 * up, z, up * 1.6, 1.08 * scale, 2.1 * scale, 0xb43832, 20, 3.8)
  g.taper(x, y, z, up * 0.86, 2.1 * scale, 2.24 * scale, 0xeb552e, 20, 3.8)
  g.taper(x, y + up * 0.86, z, up * 0.3, 2.24 * scale, 2.24 * scale, navy, 20, 3.8)
  g.taper(x, y + up * 1.16, z, up * 0.13, 2.24 * scale, 2.24 * scale, 0xe7a364, 24, 3.8)
  part(5.1, 1.49, 2.44, 0.41, 2.34, sea)
  part(5.1, 1.74, 2.56, 0.14, 2.45, navy)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 6; i++)
      g.box(
        x + (-5 + i * 2) * scale,
        y + 1.53 * up,
        z + 1.8 * scale * sign,
        0.1 * scale,
        0.72 * scale,
        0.1 * scale,
        navy,
      )
    g.box(x, y + 1.88 * up, z + 1.8 * scale * sign, 10.15 * scale, 0.071 * scale, 0.071 * scale, ivory)
  }
  part(-1.3, 1.9, 7.3, 1.28, 3.1, dark)
  for (let i = 0; i < 8; i++) part(-4.3 + i * 0.83, 1.98, 0.43, 0.31, 3.14, 0xe59253)
  part(-1.3, 2.44, 7.4, 0.15, 3.16, brass)
  part(0.5, 3.2, 3.37, 1.4, 2.5, ivory)
  part(0.5, 3.36, 3.41, 0.7, 2.54, navy)
  for (let i = 0; i < 4; i++) part(-0.72 + i * 0.8, 3.36, 0.63, 0.54, 2.56, 0xffcb74)
  part(0.5, 3.96, 3.88, 0.18, 2.8, red)
  part(-2.39, 3.19, 1.23, 1.28, 1.41, red)
  part(-2.39, 3.75, 1.27, 0.34, 1.46, navy)
  part(3.2, 4.1, 0.17, 5.75, 0.17, navy)
  part(3.27, 5.26, 4.05, 0.13, 0.13, navy)
  part(3.2, 7, 0.21, 0.23, 0.22, orange)
  part(-4.14, 3.11, 0.16, 2.24, 0.16, navy)
  for (const angle of [-1, 1]) {
    g.face(navy, [
      [x + 3.1 * scale, y + 6.6 * up, z],
      [x + 3.22 * scale, y + 6.6 * up, z],
      [x + angle * 7.2 * scale, y + up, z],
      [x + (angle * 7.2 - 0.08) * scale, y + up, z],
    ])
  }
}

function skyline(sector: (x: number, z: number) => Scenery, random: () => number) {
  // Leave the shipping channel open so the sun can shine under the clouds.
  for (let i = 0; i < 92; i++) {
    const a = (2 * Math.PI * i) / 92
    const radius = 64 + random() * 20,
      x = Math.cos(a) * radius,
      z = Math.sin(a) * radius
    if (x < -40 && z > -37 && z < 22) continue
    const g = sector(x, z)
    const w = 3 + random() * 4,
      d = 3 + random() * 5,
      h = 2.2 + random() ** 2 * 14
    const color = [0x312c50, 0x282e4c, 0x1e2949, 0x503847][i % 4]
    g.box(x, h / 2 - 1, z, w, h + 2, d, color)
    g.box(x, h, z, w + 0.45, 0.49, d + 0.45, navy)
    if (i % 3 === 0) {
      g.box(x, h + 0.55, z, w * 0.68, 1.15, d * 0.68, color)
      g.box(x, h + 1.22, z, w * 0.73, 0.19, d * 0.76, navy)
      g.taper(x, h + 1.22, z, 3.5, 0.15, 0.06, navy, 5)
      g.box(x, h + 4.74, z, 0.29, 0.29, 0.29, red)
    } else if (i % 3 === 1) {
      const apex: XYZ = [x, h + w * 0.54, z]
      const eaves: XYZ[] = [
        [x - w / 2, h, z - d / 2],
        [x + w / 2, h, z - d / 2],
        [x + w / 2, h, z + d / 2],
        [x - w / 2, h, z + d / 2],
      ]
      for (let j = 0; j < 4; j++) g.face(color, [eaves[j], eaves[(j + 1) % 4], apex], 0.54 + 0.23 * j)
    }
    // Only the two walls facing the harbour are visible.
    const windowRow = (alongX: boolean, half: number, level: number) => {
      const point = (u: number, v: number): XYZ =>
        alongX
          ? [x + u, level + v, z - Math.sign(z) * (d / 2 + 0.03)]
          : [x - Math.sign(x) * (w / 2 + 0.03), level + v, z + u]
      for (let j = 0.38 - half; j < half - 0.81; j += 1.16) {
        const chance = random()
        if (chance > 0.58) continue
        const hue = chance < 0.18 ? 0xffc680 : chance < 0.28 ? 0x80e8ff : 0x574862
        g.face(hue, [point(j, 0), point(j + 0.78, 0), point(j + 0.78, 0.47), point(j, 0.47)])
      }
    }
    for (let y = h - 1.3; y > 0.1; y -= 1.55) {
      windowRow(true, w / 2, y)
      windowRow(false, d / 2, y)
    }
  }
}

function brokenBridge(g: Scenery, z: number) {
  const oxide = 0xb34236,
    shade = 0x54283a
  for (const end of [-1, 1]) {
    const x = end * 19
    g.box(x, -0.25, z, 3.6, 3, 8, navy)
    g.box(x, 1.44, z, 3.8, 0.39, 8.3, brass)
    // The broken ends of the road are offset, with rebar showing.
    const gap = end < 0 ? 6 : 12
    const reach = 58 - gap
    const deck = end * (gap + reach / 2)
    g.box(deck, 2.8, z, reach, 1, 4.86, dark)
    for (let i = 0; i < 10; i++) {
      const offset = z - 2.17 + i * 0.48
      const length = 0.32 + 0.3 * ((i * 13) % 7)
      g.box(end * (gap - length / 2), 2.8, offset, length, 1, 0.48, dark)
      g.beam([end * gap, 2.8, offset], [end * (gap - length * 1.49), 2.8 - length * 0.35, offset], 0.071, navy)
    }
    for (const s of [-1, 1]) {
      const lane = z + s * 2.64
      g.box(x, 7.13, lane, 1.02, 12.62, 1.02, oxide)
      g.box(x, 13.42, lane, 1.26, 0.26, 1.26, brass)
      g.box(x, 13.71, lane, 0.35, 0.39, 0.35, 0xff673a)
      g.box(deck, 3.14, lane, reach, 0.44, 0.44, oxide)
      g.box(deck, 3.83, lane, reach, 0.095, 0.095, shade)
      const cable = (dx: number): XYZ => [x + end * dx, 4.3 + 8.9 * (1 - Math.abs(dx) / 22) ** 2, lane]
      for (let dx = gap - 19; dx < 29; dx++) {
        g.beam(cable(dx), cable(dx + 1), 0.16, oxide)
        if (dx % 2 === 0) g.beam([x + end * dx, 3.3, lane], cable(dx), 0.085, shade)
      }
      const cut: XYZ = [end * (gap - 1.3), 2.83, lane]
      g.beam(cable(gap - 19), cut, 0.16, oxide)
      g.beam(cut, [end * (gap - 0.9), -0.76, lane], 0.15, shade)
    }
    for (const y of [5.4, 9.18, 12.36]) g.box(x, y, z, 0.76, 0.64, 5.32, oxide)
    for (const s of [-1, 1]) g.beam([x, 9.18, z + s * 2.36], [x, 12.36, z - s * 2.36], 0.41, shade)
    g.box(x, 12.7, z, 0.84, 0.12, 4.8, brass)
  }
}

function quay(g: Scenery, x: number, z: number) {
  const { width: w, depth: d, height: h, accent, color } = ticketOffice
  g.box(x, -0.93, z, w + 4, 1.74, d + 6, navy)
  g.box(x, 0.05, z, w + 4.18, 0.22, d + 6.18, dark)
  g.box(x, h / 2, z, w, h, d, color)
  g.box(x, 0.62, z, w + 0.12, 0.91, d + 0.12, accent)
  g.box(x, h + 0.09, z, w + 0.83, 0.4, d + 0.83, navy)
  g.box(x, h + 0.34, z, w + 0.86, 0.16, d + 0.86, brass)
  g.box(x, h + 0.62, z, w + 0.46, 0.43, d + 0.46, accent)
  g.box(x, h + 1, z, w - 0.05, 0.32, d - 0.05, dark)
  for (const s of [-1, 1]) {
    const front = z + (s * d) / 2,
      side = x + (s * w) / 2
    g.box(x, 1.95, front, w - 0.55, 1.67, 0.13, navy)
    g.box(side, 1.95, z, 0.13, 1.67, d - 0.41, navy)
    for (let i = -3; i <= 3; i++) {
      g.box(x + i * 0.89, 1.95, front, 0.75, 1.32, 0.15, i === 1 ? dark : 0xffce6d)
      g.box(side, 1.95, z + i * 0.69, 0.15, 1.32, 0.56, i === -1 ? dark : 0xffce6d)
    }
    g.box(x, 2.2, front, w - 0.44, 0.1, 0.17, navy)
    g.box(side, 2.2, z, 0.17, 0.1, d - 0.28, navy)
    g.taper(side, 0.09, front, h, 0.19, 0.19, accent, 8)
    g.taper(side, 0.12, z + s * (d / 2 + 2.2), lamp.height, 0.09, 0.07, lamp.color, 8)
    const head = lamp.height + 0.09,
      tip = side + lamp.depth
    g.box(side + lamp.depth / 2, head, z + s * (d / 2 + 2.2), lamp.depth, 0.13, 0.13, lamp.color)
    g.taper(tip, head - 0.59, z + s * (d / 2 + 2.2), 0.47, lamp.width / 2, 0.22, 0xffe98a, 8)
    g.taper(tip, head - 0.21, z + s * (d / 2 + 2.2), 0.28, lamp.width * 0.74, 0.09, lamp.accent, 8)
  }
}

function crane(g: Scenery, x: number, z: number) {
  const steel = 0x3d3d5a,
    rust = 0xb04b39
  g.box(x, -1.08, z, 6, 2, 6, dark)
  for (const s of [-1, 1]) {
    g.beam([x + 2.15 * s, -0.26, z], [x + 0.4 * s, 9.1, z], 0.95, steel)
    g.beam([x, 11, z], [x + 7 * s, 8, z], 0.13, navy)
  }
  g.box(x, 9.53, z, 0.44, 3.8, 0.44, rust)
  for (let i = 0; i < 18; i++) {
    const a = x - 7 + i,
      y = 7.86
    g.beam([a, y + (i % 2), z], [a + 1, y + ((i + 1) % 2), z], 0.17, rust)
  }
  for (const y of [7.86, 8.86]) g.box(x + 2, y, z, 18.18, 0.24, 0.58, rust)
  g.box(x - 5.87, 7.36, z, 2.36, 1.3, 1.68, steel)
  g.box(x + 0.35, 7.04, z, 2.15, 1.56, 1.52, rust)
  g.box(x + 0.35, 7.23, z, 2.2, 0.68, 1.54, orange)
  for (const s of [-1, 1]) g.box(x + 8 + s * 0.79, 5.46, z, 0.07, 4.94, 0.08, navy)
  g.box(x + 8, 2.84, z, 2.46, 1.13, 1.24, rust)
  g.box(x, 11.51, z, 0.27, 0.3, 0.27, red)
}

const lighthouse = { x: 16, z: 37 }

// Group opposite shores separately so Babylon can cull the districts behind
// the camera without issuing a draw call for every window or crane.
function harbor(scene: Scene, paint: ShaderMaterial) {
  const west = new Scenery(),
    east = new Scenery(),
    north = new Scenery(),
    south = new Scenery()
  const sector = (x: number, z: number) => (Math.abs(x) > Math.abs(z) ? (x < 0 ? west : east) : z < 0 ? south : north)
  let seed = 71
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  skyline(sector, random)
  brokenBridge(south, -28)
  quay(west, -39, 19)
  quay(east, 34, 16)
  quay(north, 2, 31)
  for (const [x, z] of [
    [-25, 35],
    [35, 28],
    [29, -36],
    [-13, -42],
  ])
    crane(sector(x, z), x, z)
  const { x, z } = lighthouse
  const g = sector(x, z)
  g.taper(x, -1.7, z, 1.6, 6, 5, dark)
  g.taper(x, -0.1, z, 7.5, 1.66, 1.03, ivory)
  for (let i = 0; i < 3; i++) g.taper(x, 0.45 + 2.55 * i, z, 1.24, 1.65 - i * 0.21, 1.55 - i * 0.21, red)
  g.taper(x, 7.3, z, 0.43, 1.76, 1.76, navy)
  g.taper(x, 7.73, z, 1.46, 0.86, 0.86, 0xffea95)
  g.taper(x, 9.19, z, 1.16, 1.4, 0.13, red)
  g.taper(x, 10.36, z, 1.7, 0.08, 0.04, navy)
  g.taper(x, 12.05, z, 0.2, 0.11, 0.11, red)
  for (let j = 0; j < 8; j++) {
    const a = (2 * Math.PI * j) / 8
    g.box(x + Math.cos(a) * 0.89, 8.48, z + Math.sin(a) * 0.89, 0.082, 1.55, 0.082, navy)
  }
  // Splintered road sections and masonry rising in the gap.
  for (let i = 0; i < 38; i++) {
    const height = random() * 14
    const length = (0.24 + random() ** 3 * 1.47) * (1.2 - height / 16)
    const px = -3 + random() * 11,
      pz = -25 - random() * 6
    south.beam(
      [px, height, pz],
      [px + length, height + (random() - 0.5) * 2, pz + length * 0.56],
      length * 0.81,
      i % 4 ? dark : 0x874946,
    )
  }
  for (const [name, shore] of Object.entries({ west, east, north, south })) {
    shore.finish(scene, paint, 'Luvhafen · ' + name).freezeWorldMatrix()
  }
}

function flotilla(scene: Scene, paint: ShaderMaterial) {
  const boats = [
    [14, -0.96, 25, 0.68, -0.3],
    [-40, 18.2, 23, 1.22, 1.34],
    [9, 20, -42, 1.6, -0.63],
    [46, 14, 8, 1.42, 1.07],
    [-4, 17, 41, 1.17, 0.4],
  ].map(([x, y, z, scale, angle]) => {
    const hull = new Scenery()
    trawler(hull, 0, 0, 0, scale, y > 0)
    const boat = hull.finish(scene, paint, 'Kutter')
    boat.position.set(x, y, z)
    boat.rotation.y = angle
    return { boat, y }
  })
  return (time: number) => {
    for (let i = 0; i < boats.length; i++) {
      const { boat, y } = boats[i]
      const phase = i * 1.5 + time * (i === 0 ? 1.8 : 0.39)
      boat.position.y = y + Math.sin(phase) * (i === 0 ? 0.09 : 0.61)
      boat.rotation.z = Math.cos(phase) * 0.049 + (i === 0 ? 0 : 0.18)
      boat.rotation.x = Math.sin(phase * 0.73) * 0.091
    }
  }
}

// Terminal Rift. Long dislocated quartz splinters and fragments of the
// broken seawall orbit a column of light, without per-frame mesh rebuilding.
const currents: XYZ[] = [
  [-18, 6.1, -19.7],
  [29, 7.3, 1.1],
]
function updrafts(scene: Scene, paint: ShaderMaterial) {
  const ring = new Scenery()
  const at = (a: number, r: number, y: number): XYZ => [Math.cos(a) * r, y, Math.sin(a) * r]
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    const base = at(a, 0.74, 0),
      next = at(a + Math.PI / 3, 0.74, 0)
    ring.face(i % 2 ? 0x6034a7 : 0x2765ac, [base, next, [0, 2.4, 0]])
    ring.face(i % 2 ? 0x123561 : 0x412761, [next, base, [0, -2.07, 0]])
    ring.beam(base, [0, 2.4, 0], 0.061, cyan)
    ring.beam(base, [0, -2.07, 0], 0.04, 0xdb8bff)
  }
  for (let j = 0; j < 3; j++) {
    const path = (i: number, r: number): XYZ => {
      const a = (i * Math.PI) / 24 + j * 2.09
      return at(a, r, Math.sin(a + j * 1.72) * 0.66 + (j - 1) * 0.52)
    }
    for (let i = 0; i < 40; i++) {
      const r = 1.48 + j * 0.39,
        width = Math.sin((i * Math.PI) / 40) * 0.145
      ring.face(
        j === 1 ? 0xb4ffff : 0x997afa,
        [path(i, r), path(i + 1, r), path(i + 1, r + width), path(i, r + width)],
        1.47,
      )
    }
  }
  for (let i = 0; i < 44; i++) {
    const a = i * 2.4,
      h = -6 + i * 0.34
    const r = 1.31 + Math.sin(i * 9.31) * 0.72 + Math.abs(h) * 0.28
    const s = 0.11 + 0.57 * Math.sin(i * 8.15) ** 4
    const u = at(a, r, h),
      v = at(a + 0.4 * s, r, h + s * 1.13),
      w = at(a - 0.29 * s, r, h + s)
    const tip = at(a, r - 0.64 * s, h + 0.72 * s)
    ring.face(i % 4 === 0 ? cyan : 0x332562, [u, v, w])
    ring.face(0x565190, [tip, u, v])
    ring.face(0x162853, [tip, u, w])
    ring.face(0x8e7cbd, [tip, w, v])
  }
  const banks = currents.map(([x, y, z]) => {
    const mesh = ring.finish(scene, paint, 'Flutbruch · Gezeitenriss')
    mesh.position.set(x, y, z)
    return mesh
  })
  return (t: number) => {
    for (let i = 0; i < banks.length; i++) {
      const m = banks[i]
      m.rotation.y = t * 0.37 + i * 1.4
      m.rotation.z = Math.cos(t * 0.53) * 0.19
      m.position.y = currents[i][1] + Math.sin(t * 1.2 + i) * 0.3
    }
  }
}

// Soft glows and upwards rain fit in one additive pass. Signed size selects
// moving streaks or a fixed halo, both depth-tested against the pier.
function spray(scene: Scene) {
  const positions: number[] = [],
    colors: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  function sprite(x: number, y: number, z: number, radius: number, hue: number) {
    const start = positions.length / 3
    for (let i = 0; i < 4; i++) {
      positions.push(x, y, z)
      uvs.push(i % 2, i >> 1)
      colors.push((hue >> 16) / 255, ((hue >> 8) & 255) / 255, (hue & 255) / 255, radius)
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }
  for (let i = 0; i < 940; i++) {
    sprite(
      (Math.random() - 0.5) * 47,
      Math.random() * 9,
      (Math.random() - 0.5) * 34,
      -0.08 - Math.random() * 0.15,
      i % 4 ? 0x7dc8ff : 0xf2eecc,
    )
  }
  for (const [x, y, z] of currents) {
    for (let i = -6; i <= 9; i++) sprite(x, y + i, z, 1.75, 0x211c58)
    sprite(x, y, z, 6.9, 0x6240ff)
    sprite(x, y, z, 2.74, 0x9fe5ff)
  }
  sprite(lighthouse.x + 1.06, 8.5, lighthouse.z, 5.2, 0xffc553)
  for (const x of [-5.1, -1.05, 2.77]) {
    sprite(x, 3.34, HALL.rear - 0.9, 3.32, 0x984319)
    sprite(x, 3.34, HALL.rear + 0.2, 3.32, 0x984319)
  }
  for (const x of [-6, 0.52, 5.56]) sprite(x, 3.1, HALL.front - 0.25, 2.42, 0xb85826)
  sprite(-0.5, 8.35, HALL.front - 0.1, 2.1, 0xe27532)
  for (const s of [-1, 1]) {
    for (const lane of [-30.64, -25.36]) sprite(19 * s, 13.76, lane, 1.6, red)
  }
  const mesh = new Mesh('Flutregen', scene)
  const data = new VertexData()
  data.positions = positions
  data.colors = colors
  data.uvs = uvs
  data.indices = indices
  data.applyToMesh(mesh)
  const rain = new ShaderMaterial(
    'Gegenstrom',
    scene,
    {
      vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      attribute vec2 uv;
      uniform mat4 view;
      uniform mat4 projection;
      uniform float t;
      varying vec2 offset;
      varying vec4 tint;
      void main() {
        vec3 p = position;
        float radius = color.a;
        float alpha = .85;
        offset = 2.*uv-1.;
        if (radius < 0.) {
          p.y = mod(p.y+t*(1.9-10.*radius),9.);
          p.x += .13*p.y;
          alpha = .42*smoothstep(.04,1.,p.y)*(1.-smoothstep(6.,9.,p.y));
        }
        vec4 v = view*vec4(p,1.);
        if (radius < 0.) {
          float width = .007 + .0014*v.z;
          v.xy += vec2(width*offset.x,0.) - (view*vec4(.13,1.,0.,0.)).xy * offset.y * radius;
          alpha *= smoothstep(1.6,4.2,v.z)*(1.-smoothstep(12.,27.,v.z));
        } else {
          v.xy += radius * offset;
          v.z -= .35;
          alpha *= smoothstep(1.,3.,v.z) * (.95+.05*sin(3.*t+p.x));
        }
        tint = vec4(color.rgb*alpha,radius);
        gl_Position = projection*v;
      }`,
      fragmentSource: `
      precision mediump float;
      varying vec2 offset;
      varying vec4 tint;
      void main() {
        float r2 = dot(offset,offset);
        float power = tint.a < 0. ? max(0.,1.-r2)*(.72+offset.y*.58)
                                : max(0.,1.-r2)/(.8+18.*r2);
        gl_FragColor=vec4(tint.rgb*power,1.);
      }`,
    },
    { attributes: ['position', 'color', 'uv'], uniforms: ['view', 'projection', 't'], needAlphaBlending: true },
  )
  rain.alphaMode = Constants.ALPHA_ADD
  rain.backFaceCulling = false
  mesh.material = rain
  mesh.isPickable = false
  return rain
}

export function buildWorld(scene: Scene) {
  const ambient = new HemisphericLight('Wasserlicht', new Vector3(0.1, 1, 0.25), scene)
  ambient.intensity = 0.93
  ambient.diffuse = new Color3(0.72, 0.87, 1)
  ambient.groundColor = new Color3(0.43, 0.43, 0.73)
  const sunlight = new DirectionalLight('Abendlicht', new Vector3(0.92, -0.48, -0.31), scene)
  sunlight.diffuse = new Color3(1, 0.74, 0.5)
  sunlight.intensity = 1.02

  const geometry = new Scenery()
  terminal(geometry)
  const paint = enamel(scene)
  geometry.finish(scene, paint, 'Flutbruch').freezeWorldMatrix()
  const ferry = new Scenery()
  wreck(ferry)
  ferry.finish(scene, paint, 'Strandgut').freezeWorldMatrix()
  const ribs = new Scenery()
  vault(ribs)
  const roof = ribs.finish(scene, paint, 'Hallenbogen')
  roof.freezeWorldMatrix()
  harbor(scene, paint)
  for (const b of BLOCKS) {
    if (b.kind === 'hall' && b.z - b.hz === HALL.front && b.hx > 1.5)
      sign(scene, 'FÄHRHALLE   07', b.hx * 2 - 0.18, 0.76, true)(b.x, 1.03, HALL.front - 0.08, 0)
    if (b.kind === 'freight' && b.x > HALL.east)
      sign(scene, 'F R A C H T', b.hx * 2 - 0.69, 0.76)(b.x, b.height * 0.58, b.z - b.hz - 0.1, 0)
  }
  const animateBoats = flotilla(scene, paint)
  const animateRifts = updrafts(scene, paint)

  // Render scenery first to let early depth testing skip hidden sky and floor pixels.
  const mist = spray(scene)
  const deck = surroundings(scene, 'pier')
  const basin = surroundings(scene, 'sea')
  const sky = surroundings(scene, 'sky')

  // These lights are created by the effects pool *after* buildWorld. Sample
  // them at draw time so the wet floor also responds on the first frame.
  const pools = [Vector4.Zero(), Vector4.Zero()]
  scene.onBeforeRenderObservable.add(() => {
    // At steep angles a jump can lift the boom through the torn roof. Hide
    // only the overhead members while the lens is inside their footprint.
    const eye = scene.activeCamera?.position
    if (eye) {
      const overhead =
        eye.y > HALL.height + 0.1 &&
        eye.x > HALL.west - 1 &&
        eye.x < HALL.east + 1 &&
        eye.z > HALL.front - 1 &&
        eye.z < HALL.rear + 1
      roof.isVisible = !overhead
    }
    let count = 0
    for (const light of scene.lights) {
      if (light.name !== 'Flutlicht' || !(light instanceof PointLight) || light.intensity <= 0) continue
      pools[count++].set(light.position.x, light.position.z, light.range, light.intensity)
      if (count === pools.length) break
    }
    while (count < pools.length) pools[count++].w = 0
    deck.setVector4('core0', pools[0]).setVector4('core1', pools[1])
  })
  return (timeSeconds: number) => {
    sky.setFloat('t', timeSeconds)
    basin.setFloat('t', timeSeconds)
    deck.setFloat('t', timeSeconds)
    mist.setFloat('t', timeSeconds)
    animateBoats(timeSeconds)
    animateRifts(timeSeconds)
  }
}
