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
import { BLOCKS, HALF_X, HALF_Z } from '../shared/game'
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

// The two seas are planes intersected in the sky shader. Including the
// camera offset gives the waves parallax even at the edge of the pier.
const sunset = 'normalize(vec3(-.94, .138, -.28))'
const skyColor = `
  vec3 d = normalize(pos);
  vec3 sun = ${sunset};
  float facing = max(0.,dot(d,sun));
  float glow = pow(facing, 11.);
  float h = max(0.,d.y);
  vec3 sky = mix(vec3(1.,.61,.39), vec3(.90,.36,.46),smoothstep(.0,.17,h));
  sky = mix(sky,vec3(.19,.21,.46),smoothstep(.09,.32,h));
  sky += vec3(.43,.32,.13)*glow + vec3(.49,.39,.2)*pow(facing,150.);
  sky = mix(sky,vec3(1.,1.,.89),smoothstep(.9984,.9986,facing));

  if (d.y < 0.) {
    vec2 sea = eye.xz + d.xz * (eye.y+1.6)/max(.004,-d.y);
    float wave = noise2(sea*vec2(1.7,.64)+t*.29);
    wave += .4*noise2(sea*vec2(3.2,1.3)-t*.41);
    vec3 surface = mix(vec3(.026,.11,.21),vec3(.08,.55,.61),wave*.71);
    surface += vec3(1.,.5,.18)*pow(facing,15.)*smoothstep(.54,.91,wave);
    surface += vec3(.4,.55,.5)*smoothstep(1.07,1.1,wave);
    float wake = max(abs(sea.x)-extent.x,abs(sea.y)-extent.y);
    surface += vec3(.33,.51,.51)*(1.-smoothstep(.0,1.3,wake))*smoothstep(.6,.68,wave);
    sky = mix(sky,surface,smoothstep(.0,.125,-d.y));
  } else {
    vec2 p = d.xz*(1.-eye.y/35.)/max(.078,h) + eye.xz/35.;
    float cloud = noise2(p*1.6+t*.008) + .36*noise2(p*4.4);
    float veil = smoothstep(.08,.19,h)*(1.-smoothstep(.19,.33,h));
    sky += veil*smoothstep(.70,.74,cloud)*vec3(.31,.22,.11);
    sky += veil*(1.-smoothstep(.0,.065,abs(cloud-.7)))*vec3(.22,.15,.06);
    // Break the swell into dark facets, pale caps and thin sheets of foam.
    float rays = noise2(p*vec2(5.,2.) + vec2(t*.03,0.));
    sky += vec3(.03,.24,.31)*pow(rays,3.)*smoothstep(.06,.3,h);
    float water = smoothstep(.165,.32,h+.12*(cloud-.5));
    vec2 swell = p*vec2(4.,3.) + vec2(.15*t,.18*sin(5.*p.x+t*.46));
    float wave = noise2(swell)+.38*noise2(swell*3.4-t*.36)+.11*noise2(p*25.+t*.14);
    float foam = 1.-smoothstep(.008,.04,abs(wave-.87));
    vec3 ocean = mix(vec3(.035,.095,.25),vec3(.01,.57,.73),wave*.89);
    ocean += vec3(.13,.5,.49)*smoothstep(.88,.94,wave)*.5;
    ocean += vec3(.72,1.,1.)*(foam*.52 + .16*rays) * smoothstep(.2,.52,h);
    sky = mix(sky,ocean,water) + vec3(.33,.57,.46)*water*(1.-water);
  }
  gl_FragColor = vec4(sky,1.);
`

// Wet glazed tiles with painted guidance lines. Dark contact bands around the
// collision footprints keep the kiosk and the two barriers grounded.
const floorColor = `
uniform vec4 core0;
uniform vec4 core1;
float reflectedCore(vec2 p, vec4 light) {
  if (light.w <= 0.) return 0.;
  float d = length(p-light.xy) / light.z;
  return (1.-smoothstep(.0,1.,d)) * light.w;
}
float boxDist(vec2 p,vec2 halfSize) {
  vec2 q=abs(p)-halfSize;
  return length(max(q,0.))+min(0.,max(q.x,q.y));
}
void main() {
  vec2 p = pos.xz;
  vec3 ray = normalize(pos-eye);
  vec2 tiles=p/1.5;
  vec2 edge = abs(fract(tiles+.5)-.5);
  float joint = max(edge.x,edge.y);
  float variation = hash(floor(tiles+.5));
  vec3 c = mix(vec3(.095,.27,.34),vec3(.18,.43,.48),variation*.72);
  float aa = min(.04, fwidth(joint)*.6);
  c *= 1.-.54*smoothstep(.492-aa,.496+aa,joint);
  c += .10*(1.-smoothstep(.002,.005+aa,abs(joint-.484)));

  float wall = min(extent.x-abs(p.x),extent.y-abs(p.y));
  float route = boxDist(p,vec2(7.5,4.6))-1.55;
  if (wall<.85) c=mix(c,vec3(.045,.15,.23),.53);
  if ((wall>.55 && wall<.67) || (wall>.25 && wall<.39 && fract((p.x+p.y)*1.5)>.34))
    c=vec3(.98,.65,.26);
  float aaRoute = max(.001,.55*fwidth(route));
  float stripe = 1.-smoothstep(.055-aaRoute,.055+aaRoute,abs(route));
  float dash = 1.-smoothstep(.045-aaRoute,.045+aaRoute,abs(route+.24));
  float wear = smoothstep(.2,.55,noise2(p*6.));
  if (fract((p.x+p.y)/2.)<.56) stripe = max(stripe,dash);
  c=mix(c,vec3(.82,.88,.72),stripe*(.6+.26*wear));

  // Approximate the reflected light streaks from the sunset and warm windows.
  float puddle = noise2(p*.9)+.34*noise2(p*4.);
  vec2 ripples = p+ray.xz*.08;
  float ripple = noise2(ripples*vec2(9.,3.)+t*.15);
  float wet = smoothstep(.58,.68,puddle);
  float glint = wet*(.25+.75*ripple);
  // Small rings where raindrops detach from a wet tile.
  vec2 centre = fract(tiles+.5)-.5 + .4*vec2(sin(72.*variation),cos(32.*variation));
  float life = fract(.78*t + 39.*variation);
  float ring = 1.-smoothstep(.002,.012+aa,abs(length(centre)-life*.28));
  c += vec3(.26,.41,.42)*wet*ring*(1.-life)*(1.-smoothstep(.006,.021,aa));
  float sun = max(0.,dot(ray.xz,${sunset}.xz));
  c *= .93+.13*wear;
  c += vec3(.03,.13,.19)*glint;
  c += vec3(.14,.28,.32)*smoothstep(.32,.68,-ray.y)*wet*(.21+.53*ripple);
  c += vec3(1.,.39,.16)*pow(sun,15.)*(.2+glint*1.32);
  float dist = 100.;
  ${BLOCKS.map(b => `dist = min(dist,boxDist(p-vec2(${b.x.toFixed(2)},${b.z.toFixed(2)}), vec2(${b.hx.toFixed(2)},${b.hz.toFixed(2)})));`).join('\n')}
  float glass = (1.-smoothstep(.0,3.8,dist))*glint;
  c += vec3(.91,.42,.13)*glass*(.7+.3*sin(7.*p.x+7.*p.y));
  // The kiosk casts a long shadow away from the setting sun.
  vec2 fromKiosk = p - kioskCenter;
  float along = clamp(dot(fromKiosk,-${sunset}.xz),0.,7.);
  float shadow = boxDist(fromKiosk+along*${sunset}.xz, kioskSize);
  c *= mix(vec3(.52,.67,.77),vec3(1.),smoothstep(-.05,.17,shadow));
  c *= mix(.35,1.,smoothstep(.0,.9,dist));
  c *= mix(.56,1.,smoothstep(.0,.55,wall));
  float flood = reflectedCore(p,core0)+reflectedCore(p,core1);
  c += vec3(.024,.20,.21) * flood * (.66+.56*glint);
  gl_FragColor = vec4(c,1.);
}`

function surroundings(scene: Scene, sky: boolean) {
  const mesh = sky ? CreateBox('Himmelsmeer', { size: 2 }, scene)
    : CreateGround('Kai', { width: HALF_X * 2, height: HALF_Z * 2 }, scene)
  const mat = new ShaderMaterial(mesh.name, scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      uniform vec3 cameraPosition;
      varying vec3 pos;
      varying vec3 eye;
      void main() {
        eye = cameraPosition;
        pos = position;
        ${sky ? `gl_Position=worldViewProjection*vec4(position+eye,1.);
                gl_Position.z = gl_Position.w*.999995;`
        : 'gl_Position=worldViewProjection*vec4(position,1.);'}
      }`,
    fragmentSource: `
      precision highp float;
      varying vec3 pos;
      varying vec3 eye;
      uniform float t;
      uniform vec2 extent;
      uniform vec2 kioskSize;
      uniform vec2 kioskCenter;
      ${noise}
      ${sky ? 'void main(){' + skyColor + '}' : floorColor}`,
  }, { attributes: ['position'], uniforms: ['worldViewProjection', 'cameraPosition', 't', 'extent', 'kioskSize', 'kioskCenter', 'core0', 'core1'] })
  mat.setVector2('extent', { x: HALF_X, y: HALF_Z })
  mat.setVector2('kioskCenter', { x: BLOCKS[0].x, y: BLOCKS[0].z })
  mat.setVector2('kioskSize', { x: BLOCKS[0].hx, y: BLOCKS[0].hz })
  mat.backFaceCulling = false
  mesh.alwaysSelectAsActiveMesh = sky
  mesh.isPickable = false
  mesh.material = mat
  return mat
}

type XYZ = [number, number, number]
const navy = 0x11283c, dark = 0x16394c, cyan = 0x58fbe8, red = 0xf45033, ivory = 0xffefcb
const orange = 0xffae51, brass = 0xde9253, sea = 0x137082

// Batch the port, then bake each floating prop into the same local coordinates
// as its pivot. The latter only need a transform update per frame.
class Scenery {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  face(color: number, points: XYZ[], light = 1) {
    const start = this.positions.length / 3
    for (const p of points) {
      this.positions.push(...p)
      this.colors.push((color >> 16) * light / 255, (color >> 8 & 255) * light / 255, (color & 255) * light / 255, 1)
    }
    for (let i = 2; i < points.length; i++) this.indices.push(start, start + i - 1, start + i)
  }

  beam(a: XYZ, b: XYZ, width: number, color: number) {
    const axis = Vector3.FromArray(b).subtractInPlace(Vector3.FromArray(a)).normalize()
    const side = Vector3.Cross(axis, Math.abs(axis.y) > .99 ? Vector3.Right() : Vector3.Up()).normalize().scaleInPlace(width / 2)
    const up = Vector3.Cross(side, axis)
    const ring = ([x, y, z]: XYZ) => [side, up, side.negate(), up.negate()].map((v): XYZ => [x + v.x, y + v.y, z + v.z])
    const lo = ring(a), hi = ring(b)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(color, [lo[i], lo[j], hi[j], hi[i]], i < 2 ? 1 : .71)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const corner = (u: number, v: number, t: number): XYZ => [x + (u * w * c + t * d * s) / 2, y + v * h / 2, z + (t * d * c - u * w * s) / 2]
    const lo = [corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1)]
    const hi = [corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1)]
    this.face(color, lo, .57)
    this.face(color, hi, 1.17)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(color, [lo[i], lo[j], hi[j], hi[i]], [.92, .74, 1., 1.09][i])
    }
  }

  // Horizontal slices support tapered towers and hanging hulls.
  taper(x: number, y: number, z: number, h: number, r: number, top: number, color: number, n = 16, stretch = 1) {
    const ring = (radius: number, level: number) => Array.from({ length: n }, (_, i): XYZ => {
      const theta = 2 * Math.PI * i / n
      return [x + Math.cos(theta) * radius * stretch, level, z + Math.sin(theta) * radius]
    })
    const a = ring(r, y), b = ring(top, y + h)
    this.face(color, a, .75)
    this.face(color, b, 1.14)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.face(color, [a[i], a[j], b[j], b[i]], .87 - .22 * Math.cos(i * 2 * Math.PI / n))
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
  const paint = new ShaderMaterial('Emaillack', scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position;
      attribute vec4 color;
      uniform mat4 worldViewProjection;
      uniform mat4 world;
      uniform vec3 cameraPosition;
      varying vec3 tint;
      void main() {
        vec3 ray = (world*vec4(position,1.)).xyz-cameraPosition;
        float glow = pow(max(0.,dot(normalize(ray),${sunset})),16.);
        float dist = length(ray);
        float mist = .82*smoothstep(12.,102.,dist);
        tint = mix(color.rgb,vec3(.39,.32,.5)+glow*vec3(.52,.23,.08),mist);
        tint += vec3(.16,.055,.025)*glow*smoothstep(12.,43.,dist);
        gl_Position=worldViewProjection*vec4(position,1.);
      }`,
    fragmentSource: `
      precision mediump float;
      varying vec3 tint;
      void main() { gl_FragColor = vec4(tint,1.); }`,
  }, { attributes: ['position', 'color'], uniforms: ['worldViewProjection', 'world', 'cameraPosition'] })
  paint.backFaceCulling = false
  return paint
}

// Signs are part of the world and share their canvases across opposite façades.
function sign(scene: Scene, label: string, width: number, height: number, darkSign = false) {
  const size = { width: 1024, height: Math.round(1024 * height / width) }
  const tex = new DynamicTexture(label, size, scene, true)
  const ctx = tex.getContext() as CanvasRenderingContext2D, h = size.height
  const glow = ctx.createLinearGradient(0, 0, 0, h)
  glow.addColorStop(0, darkSign ? '#146271' : '#ffaf50')
  glow.addColorStop(.62, darkSign ? '#103c55' : '#fff4c4')
  glow.addColorStop(1, darkSign ? '#091b30' : '#f18e44')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 1024, h)
  ctx.strokeStyle = darkSign ? '#64eee2' : '#cd6730'
  ctx.lineWidth = 7
  ctx.strokeRect(12, 12, 1000, h - 24)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 ' + h * .88 + 'px sans-serif'
  ctx.fillStyle = darkSign ? '#fff4db' : '#102e42'
  ctx.fillText(label, 512, h * .535, 710)
  for (const x of [88, 936]) {
    for (let i = -1; i <= 1; i++) ctx.fillRect(x - 41 + i * 8, h / 2 + i * h * .13 - 4, 82, 8)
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

function terminal(scene: Scene, g: Scenery) {
  const { hx, hz } = BLOCKS[0]
  const kiosk = sign(scene, 'K I O S K', 4.5, .87)
  const berth = sign(scene, 'ANLEGER  07', 4.25, .84, true)
  g.box(0, 2, 0, 2 * hx - .18, 4, 2 * hz - .18, dark)
  g.box(0, .14, 0, 2 * hx, .28, 2 * hz, navy)
  g.box(0, .55, 0, 2 * hx - .12, .51, 2 * hz - .12, sea)
  g.box(0, .86, 0, 2 * hx + .06, .11, 2 * hz + .06, brass)
  g.box(0, 3.83, 0, 2 * hx + .28, .5, 2 * hz + .28, sea)
  g.box(0, 4.14, 0, 2 * hx + .48, .15, 2 * hz + .48, brass)
  g.box(0, 4.25, 0, 2 * hx - .2, .09, 2 * hz - .2, ivory)
  g.box(0, 4.42, 0, 2 * hx - .5, .29, 2 * hz - .5, navy)
  g.box(0, 4.6, 0, 2 * hx - 1.6, .1, 2 * hz - 1.6, sea)
  for (const side of [-1, 1]) {
    for (const x of [-hx + .23, hx - .23]) {
      g.taper(x, 0, side * (hz - .23), 3.22, .25, .25, sea)
      g.taper(x, .32, side * (hz - .23), .09, .26, .26, brass)
      g.taper(x, 2.77, side * (hz - .23), .13, .26, .26, brass)
    }
    const yaw = side < 0 ? 0 : Math.PI
    // Recessed ticket windows, brass framing and striped canvas awnings.
    for (let i = -4; i <= 4; i++) {
      const x = i * 1.16
      // The end panes were boarded up in the first surge.
      if (i === -3 || i === 4) {
        g.box(x, 2.08, side * (hz - .078), 1.08, 1.64, .05, 0x201e32)
        for (let j = 0; j < 5; j++) {
          const h = 1.34 + j * .31
          g.beam([x - .58, h, side * hz], [x + .58, h + .14, side * hz], .32, j % 2 === 0 ? 0x80544b : 0x9a654c)
          for (const end of [-1, 1]) g.box(x + end * .47, h + .07 + end * .055, side * (hz + .107), .047, .047, .05, 0x3d3035)
        }
        g.beam([x - .45, 2.75, side * (hz + .12)], [x + .52, 1.26, side * (hz + .12)], .28, 0xcca073)
        continue
      }
      g.box(x, 1.94, side * (hz - .078), 1.08, 1.9, .05, 0xf19249)
      g.box(x, 2.14, side * (hz - .05), 1.01, 1.49, .018, 0xffc767)
      g.box(x, 2.37, side * (hz - .038), 1.01, .99, .014, 0xffe6a3)
      g.box(x, 2.43, side * (hz - .02), .055, 1.04, .025, dark)
      g.box(x, 2.15, side * (hz - .02), 1.02, .051, .035, dark)
      g.box(x, 2.77, side * (hz - .02), 1.04, .22, .036, 0xe89c50)
      for (let j = 0; j < 3; j++) {
        const rise = .19 + .106 * ((j + 5 * i + 20) % 3)
        const offset = x - .33 + j * .31
        const tint = [0xa3543c, 0x52735f, 0x9a4935][(i + j + 6) % 3]
        g.box(offset, 1.17 + rise / 2, side * (hz - .02), .155, rise, .038, tint)
        g.box(offset, 1.21 + rise, side * (hz - .02), .074, .12, .034, tint)
        g.box(offset, 1.29 + rise, side * (hz - .02), .091, .055, .036, brass)
        g.box(offset, 1.29, side * hz, .157, .082, .022, 0xf8bf76)
      }
    }
    g.box(0, 1.09, side * (hz - .05), 11.14, .18, .39, navy)
    g.box(0, 1.19, side * (hz - .05), 11.14, .05, .4, brass)
    g.box(0, 2.99, side * hz, 11.38, .22, .46, dark)
    for (let i = -12; i <= 12; i++) {
      const x = i * .46
      g.box(x, 2.98, side * (hz + .23), .459, .31, .14, i % 2 ? ivory : red)
    }
    g.box(0, 3.49, side * (hz + .01), 4.78, 1.07, .54, navy)
    kiosk(0, 3.49, side * (hz + .29), yaw)
    for (const h of [3.47, 3.63, 3.79]) {
      g.box(0, h, side * (hz + .154), 11.66, .038, .026, orange)
    }
    g.box(side * hx, 3.13, 0, .24, 1.02, 4.54, navy)
    berth(side * (hx + .125), 3.13, 0, -side * Math.PI / 2)
    for (let i = -2; i <= 2; i++) {
      const z = i * .96
      g.box(side * (hx - .065), 1.76, z, .06, 1.56, .84, 0x23627a)
      g.box(side * (hx - .02), 2.02, z, .04, .69, .78, 0x348696)
      g.box(side * (hx - .035), 1.29, z, .06, .36, .78, 0x1d4b68)
      g.box(side * (hx + .01), 1.62, z, .02, .036, .86, brass)
    }
    g.box(side * hx, 2.54, 0, .21, .076, 4.89, orange)
  }
  // Rooftop beacon and radio antenna.
  g.taper(-3, 4.52, 0, .5, .5, .4, dark)
  g.taper(-3, 5, 0, .55, .3, .3, cyan)
  g.taper(-3, 5.55, 0, .28, .46, .05, red)
  g.taper(-3, 5.83, 0, 1.65, .054, .03, brass)
}

function barriers(scene: Scene, g: Scenery) {
  const number = sign(scene, '07', 1.17, .82, true)
  for (const { x, z, hx, hz } of BLOCKS.slice(1)) {
    const wide = hx > hz, length = Math.max(hx, hz), depth = Math.min(hx, hz)
    g.box(x, 1.16, z, hx * 2, 2.32, hz * 2, 0xce4528)
    g.box(x, 2.29, z, hx * 2 + .02, .14, hz * 2 + .02, navy)
    g.box(x, .12, z, hx * 2 + .02, .24, hz * 2 + .02, navy)
    for (const side of [-1, 1]) {
      const facing = wide ? (side < 0 ? 0 : Math.PI) : -side * Math.PI / 2
      const panel = (along: number, h: number, w: number, rise: number, thickness: number, color: number) => {
        g.box(x + (wide ? along : side * depth), h, z + (wide ? side * depth : along), w, rise, thickness, color, facing)
      }
      for (let u = -length + .22; u < length; u += .34) panel(u, 1.23, .13, 1.91, .068, 0xf36737)
      for (const end of [-1, 1]) {
        panel(end * (length - .12), 1.16, .22, 2.36, .097, dark)
        panel(end * (length - .12), 1.86, .22, .18, .115, ivory)
      }
      panel(0, .54, length * 2 - .5, .1, .085, orange)
      number(x + (wide ? 0 : side * (depth + .06)), 1.44, z + (wide ? side * (depth + .06) : 0), facing)
    }
  }
}

// Keep hairline cracks flush to the deck; no additional collision hulls.
function fractures(g: Scenery) {
  function fissure(x: number, z: number, length: number, angle: number, width: number, seed: number) {
    const n = Math.ceil(length * 4)
    for (let i = 0; i < n; i++) {
      const turn = angle + .62 * Math.sin(i * 42.7 + seed)
      const dx = Math.cos(turn), dz = Math.sin(turn)
      const px = x + dx * length / n, pz = z + dz * length / n
      const w = width * (1 - i / n)
      const a: XYZ = [x, .003, z], b: XYZ = [px, .003, pz]
      g.face(0x102e42, [a, b, [px - w * dz, .003, pz + w * dx], [x - w * dz, .003, z + w * dx]])
      g.face(0x638d92, [a, b, [x + w * dz * .37, .003, z - w * dx * .37]])
      if (i % 6 === 1 && width > .024) fissure(px, pz, length * .35, turn + 1.08, w * .5, i)
      x = px
      z = pz
    }
  }
  fissure(-4, -10.73, 4.12, 1.07, .047, 8)
  fissure(-17.54, 2.71, 5.85, .49, .067, 36)
  fissure(13.45, 10.77, 3.7, -1.92, .05, 91)
}

function railings(g: Scenery) {
  g.box(0, -.82, 0, HALF_X * 2 + .34, 1.63, HALF_Z * 2 + .34, dark)
  for (const alongX of [true, false]) {
    const edge = (alongX ? HALF_Z : HALF_X) + .09
    const limit = alongX ? HALF_X : HALF_Z
    for (const side of [-1, 1]) {
      const x = (u: number) => alongX ? u : side * edge
      const z = (u: number) => alongX ? side * edge : u
      for (const h of [.09, .52, .99]) {
        const d = h < .1 ? .4 : .064
        g.box(x(0), h, z(0), alongX ? limit * 2 : d, h < .1 ? .18 : .064, alongX ? d : limit * 2, h < .1 ? dark : h < .7 ? brass : ivory)
      }
      for (let u = -limit; u <= limit; u += 2) {
        g.box(x(u), .5, z(u), .105, 1, .105, navy)
        g.box(x(u), .92, z(u), .12, .21, .12, orange)
      }
      for (let u = -limit + 1; u < limit; u += 4) {
        g.taper(x(u), -1.7, z(u), 1.61, .29, .29, navy, 8)
        g.taper(x(u), -.43, z(u), .18, .31, .31, brass, 8)
      }
      // Rescue rings, fixed to the inside of the guardrail.
      for (const u of [-limit * .46, limit * .46]) {
        const point = (a: number, b: number): XYZ => {
          const r = .375 + .105 * Math.cos(b)
          const standoff = side * (.14 + .09 * Math.sin(b))
          return [x(u + Math.cos(a) * r) - (alongX ? 0 : standoff), .67 + Math.sin(a) * r,
            z(u + Math.cos(a) * r) - (alongX ? standoff : 0)]
        }
        for (let i = 0; i < 24; i++) {
          const a = i * Math.PI / 12, b = (i + 1) * Math.PI / 12
          for (let j = 0; j < 6; j++) {
            const c = j * Math.PI / 3, d = (j + 1) * Math.PI / 3
            const light = .81 + .29 * Math.sin(a) * Math.cos((c + d) / 2)
            g.face(i % 6 < 2 ? ivory : red, [point(a, c), point(b, c), point(b, d), point(a, d)], light)
          }
        }
      }
    }
  }
}

function trawler(g: Scenery, x: number, y: number, z: number, scale: number, inverted = false) {
  const up = inverted ? -scale : scale
  const part = (offset: number, height: number, w: number, h: number, d: number, color: number) => {
    g.box(x + offset * scale, y + height * up, z, w * scale, h * scale, d * scale, color)
  }
  g.taper(x, y - 1.6 * up, z, up * 1.6, 1.08 * scale, 2.1 * scale, 0xb43832, 20, 3.8)
  g.taper(x, y, z, up * .86, 2.1 * scale, 2.24 * scale, 0xeb552e, 20, 3.8)
  g.taper(x, y + up * .86, z, up * .3, 2.24 * scale, 2.24 * scale, navy, 20, 3.8)
  g.taper(x, y + up * 1.16, z, up * .13, 2.24 * scale, 2.24 * scale, 0xe7a364, 24, 3.8)
  part(5.1, 1.49, 2.44, .41, 2.34, sea)
  part(5.1, 1.74, 2.56, .14, 2.45, navy)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 6; i++) g.box(x + (-5 + i * 2) * scale, y + 1.53 * up, z + 1.8 * scale * sign,
      .1 * scale, .72 * scale, .1 * scale, navy)
    g.box(x, y + 1.88 * up, z + 1.8 * scale * sign, 10.15 * scale, .071 * scale, .071 * scale, ivory)
  }
  part(-1.3, 1.9, 7.3, 1.28, 3.1, dark)
  for (let i = 0; i < 8; i++) part(-4.3 + i * .83, 1.98, .43, .31, 3.14, 0xe59253)
  part(-1.3, 2.44, 7.4, .15, 3.16, brass)
  part(.5, 3.2, 3.37, 1.4, 2.5, ivory)
  part(.5, 3.36, 3.41, .7, 2.54, navy)
  for (let i = 0; i < 4; i++) part(-.72 + i * .8, 3.36, .63, .54, 2.56, 0xffcb74)
  part(.5, 3.96, 3.88, .18, 2.8, red)
  part(-2.39, 3.19, 1.23, 1.28, 1.41, red)
  part(-2.39, 3.75, 1.27, .34, 1.46, navy)
  part(3.2, 4.1, .17, 5.75, .17, navy)
  part(3.27, 5.26, 4.05, .13, .13, navy)
  part(3.2, 7, .21, .23, .22, orange)
  part(-4.14, 3.11, .16, 2.24, .16, navy)
  for (const angle of [-1, 1]) {
    g.face(navy, [[x + 3.1 * scale, y + 6.6 * up, z], [x + 3.22 * scale, y + 6.6 * up, z],
    [x + angle * 7.2 * scale, y + up, z], [x + (angle * 7.2 - .08) * scale, y + up, z]])
  }
}

function skyline(g: Scenery, random: () => number) {
  // Leave the shipping channel open so the sun can shine under the clouds.
  for (let i = 0; i < 92; i++) {
    const a = 2 * Math.PI * i / 92
    const radius = 64 + random() * 20, x = Math.cos(a) * radius, z = Math.sin(a) * radius
    if (x < -40 && z > -37 && z < 22) continue
    const w = 3 + random() * 4, d = 3 + random() * 5, h = 2.2 + random() ** 2 * 14
    const color = [0x312c50, 0x282e4c, 0x1e2949, 0x503847][i % 4]
    g.box(x, h / 2 - 1, z, w, h + 2, d, color)
    g.box(x, h, z, w + .45, .49, d + .45, navy)
    if (i % 3 === 0) {
      g.box(x, h + .55, z, w * .68, 1.15, d * .68, color)
      g.box(x, h + 1.22, z, w * .73, .19, d * .76, navy)
      g.taper(x, h + 1.22, z, 3.5, .15, .06, navy, 5)
      g.box(x, h + 4.74, z, .29, .29, .29, red)
    } else if (i % 3 === 1) {
      const apex: XYZ = [x, h + w * .54, z]
      const eaves: XYZ[] = [[x-w/2,h,z-d/2], [x+w/2,h,z-d/2], [x+w/2,h,z+d/2], [x-w/2,h,z+d/2]]
      for (let j = 0; j < 4; j++) g.face(color, [eaves[j], eaves[(j + 1) % 4], apex], .54 + .23 * j)
    }
    // Only the two walls facing the harbour are visible.
    const windowRow = (alongX: boolean, half: number, level: number) => {
      const point = (u: number, v: number): XYZ => alongX
        ? [x + u, level + v, z - Math.sign(z) * (d / 2 + .03)]
        : [x - Math.sign(x) * (w / 2 + .03), level + v, z + u]
      for (let j = .38 - half; j < half - .81; j += 1.16) {
        const chance = random()
        if (chance > .58) continue
        const hue = chance < .18 ? 0xffc680 : chance < .28 ? 0x80e8ff : 0x574862
        g.face(hue, [point(j,0), point(j+.78,0), point(j+.78,.47), point(j,.47)])
      }
    }
    for (let y = h - 1.3; y > .1; y -= 1.55) {
      windowRow(true, w / 2, y)
      windowRow(false, d / 2, y)
    }
  }
}

function brokenBridge(g: Scenery, z: number) {
  const oxide = 0xb34236, shade = 0x54283a
  for (const end of [-1, 1]) {
    const x = end * 19
    g.box(x, -.25, z, 3.6, 3, 8, navy)
    g.box(x, 1.44, z, 3.8, .39, 8.3, brass)
    // The broken ends of the road are offset, with rebar showing.
    const gap = end < 0 ? 6 : 12
    const reach = 58 - gap
    const deck = end * (gap + reach / 2)
    g.box(deck, 2.8, z, reach, 1, 4.86, dark)
    for (let i = 0; i < 10; i++) {
      const offset = z - 2.17 + i * .48
      const length = .32 + .3 * (i * 13 % 7)
      g.box(end * (gap - length / 2), 2.8, offset, length, 1, .48, dark)
      g.beam([end * gap, 2.8, offset], [end * (gap - length * 1.49), 2.8 - length * .35, offset], .071, navy)
    }
    for (const s of [-1, 1]) {
      const lane = z + s * 2.64
      g.box(x, 7.13, lane, 1.02, 12.62, 1.02, oxide)
      g.box(x, 13.42, lane, 1.26, .26, 1.26, brass)
      g.box(x, 13.71, lane, .35, .39, .35, 0xff673a)
      g.box(deck, 3.14, lane, reach, .44, .44, oxide)
      g.box(deck, 3.83, lane, reach, .095, .095, shade)
      const cable = (dx: number): XYZ => [x + end * dx, 4.3 + 8.9 * (1 - Math.abs(dx) / 22) ** 2, lane]
      for (let dx = gap - 19; dx < 29; dx++) {
        g.beam(cable(dx), cable(dx + 1), .16, oxide)
        if (dx % 2 === 0) g.beam([x + end * dx, 3.3, lane], cable(dx), .085, shade)
      }
      const cut: XYZ = [end * (gap - 1.3), 2.83, lane]
      g.beam(cable(gap - 19), cut, .16, oxide)
      g.beam(cut, [end * (gap - .9), -.76, lane], .15, shade)
    }
    for (const y of [5.4, 9.18, 12.36]) g.box(x, y, z, .76, .64, 5.32, oxide)
    for (const s of [-1, 1]) g.beam([x, 9.18, z + s * 2.36], [x, 12.36, z - s * 2.36], .41, shade)
    g.box(x, 12.7, z, .84, .12, 4.8, brass)
  }
}

function quay(g: Scenery, x: number, z: number) {
  const { width: w, depth: d, height: h, accent, color } = ticketOffice
  g.box(x, -.93, z, w + 4, 1.74, d + 6, navy)
  g.box(x, .05, z, w + 4.18, .22, d + 6.18, dark)
  g.box(x, h / 2, z, w, h, d, color)
  g.box(x, .62, z, w + .12, .91, d + .12, accent)
  g.box(x, h + .09, z, w + .83, .4, d + .83, navy)
  g.box(x, h + .34, z, w + .86, .16, d + .86, brass)
  g.box(x, h + .62, z, w + .46, .43, d + .46, accent)
  g.box(x, h + 1, z, w - .05, .32, d - .05, dark)
  for (const s of [-1, 1]) {
    const front = z + s * d / 2, side = x + s * w / 2
    g.box(x, 1.95, front, w - .55, 1.67, .13, navy)
    g.box(side, 1.95, z, .13, 1.67, d - .41, navy)
    for (let i = -3; i <= 3; i++) {
      g.box(x + i * .89, 1.95, front, .75, 1.32, .15, i === 1 ? dark : 0xffce6d)
      g.box(side, 1.95, z + i * .69, .15, 1.32, .56, i === -1 ? dark : 0xffce6d)
    }
    g.box(x, 2.2, front, w - .44, .1, .17, navy)
    g.box(side, 2.2, z, .17, .1, d - .28, navy)
    g.taper(side, .09, front, h, .19, .19, accent, 8)
    g.taper(side, .12, z + s * (d / 2 + 2.2), lamp.height, .09, .07, lamp.color, 8)
    const head = lamp.height + .09, tip = side + lamp.depth
    g.box(side + lamp.depth / 2, head, z + s * (d / 2 + 2.2), lamp.depth, .13, .13, lamp.color)
    g.taper(tip, head - .59, z + s * (d / 2 + 2.2), .47, lamp.width / 2, .22, 0xffe98a, 8)
    g.taper(tip, head - .21, z + s * (d / 2 + 2.2), .28, lamp.width * .74, .09, lamp.accent, 8)
  }
}

function crane(g: Scenery, x: number, z: number) {
  const steel = 0x3d3d5a, rust = 0xb04b39
  g.box(x, -1.08, z, 6, 2, 6, dark)
  for (const s of [-1, 1]) {
    g.beam([x + 2.15 * s, -.26, z], [x + .4 * s, 9.1, z], .95, steel)
    g.beam([x, 11, z], [x + 7 * s, 8, z], .13, navy)
  }
  g.box(x, 9.53, z, .44, 3.8, .44, rust)
  for (let i = 0; i < 18; i++) {
    const a = x - 7 + i, y = 7.86
    g.beam([a, y + i % 2, z], [a + 1, y + (i + 1) % 2, z], .17, rust)
  }
  for (const y of [7.86, 8.86]) g.box(x + 2, y, z, 18.18, .24, .58, rust)
  g.box(x - 5.87, 7.36, z, 2.36, 1.3, 1.68, steel)
  g.box(x + .35, 7.04, z, 2.15, 1.56, 1.52, rust)
  g.box(x + .35, 7.23, z, 2.2, .68, 1.54, orange)
  for (const s of [-1, 1]) g.box(x + 8 + s * .79, 5.46, z, .07, 4.94, .08, navy)
  g.box(x + 8, 2.84, z, 2.46, 1.13, 1.24, rust)
  g.box(x, 11.51, z, .27, .3, .27, red)
}

const lighthouse = { x: -43, z: -13.1 }

function harbor(g: Scenery) {
  let seed = 71
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  skyline(g, random)
  brokenBridge(g, -28)
  quay(g, -30, -18.65)
  quay(g, 27, 16)
  quay(g, 4, 31)
  for (const [x, z] of [[-25, 35], [35, 28], [29, -36], [-13, -42]]) crane(g, x, z)
  const { x, z } = lighthouse
  g.taper(x, -1.7, z, 1.6, 6, 5, dark)
  g.taper(x, -.1, z, 7.5, 1.66, 1.03, ivory)
  for (let i = 0; i < 3; i++) g.taper(x, .45 + 2.55 * i, z, 1.24, 1.65 - i * .21, 1.55 - i * .21, red)
  g.taper(x, 7.3, z, .43, 1.76, 1.76, navy)
  g.taper(x, 7.73, z, 1.46, .86, .86, 0xffea95)
  g.taper(x, 9.19, z, 1.16, 1.4, .13, red)
  g.taper(x, 10.36, z, 1.7, .08, .04, navy)
  g.taper(x, 12.05, z, .2, .11, .11, red)
  for (let j = 0; j < 8; j++) {
    const a = 2 * Math.PI * j / 8
    g.box(x + Math.cos(a) * .89, 8.48, z + Math.sin(a) * .89, .082, 1.55, .082, navy)
  }
  // Splintered road sections and masonry rising in the gap.
  for (let i = 0; i < 38; i++) {
    const height = random() * 14
    const length = (.24 + random() ** 3 * 1.47) * (1.2 - height / 16)
    const px = -3 + random() * 11, pz = -25 - random() * 6
    g.beam([px, height, pz], [px + length, height + (random() - .5) * 2, pz + length * .56], length * .81, i % 4 ? dark : 0x874946)
  }
}

function flotilla(scene: Scene, paint: ShaderMaterial) {
  const boats = [
    [16, -1.52, 25, .68, -.3],
    [-39, 13.55, 5.84, .92, 1.34],
    [9, 20, -42, 1.6, -.63],
    [46, 14, 8, 1.42, 1.07],
    [-4, 17, 41, 1.17, .4],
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
      const phase = i * 1.5 + time * (i === 0 ? 1.8 : .39)
      boat.position.y = y + Math.sin(phase) * (i === 0 ? .09 : .61)
      boat.rotation.z = Math.cos(phase) * .049 + (i === 0 ? 0 : .18)
      boat.rotation.x = Math.sin(phase * .73) * .091
    }
  }
}

// Soft glows and upwards rain fit in one additive pass. Signed size selects
// moving streaks or a fixed halo, both depth-tested against the pier.
function spray(scene: Scene) {
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], indices: number[] = []
  function sprite(x: number, y: number, z: number, radius: number, hue: number) {
    const start = positions.length / 3
    for (let i = 0; i < 4; i++) {
      positions.push(x, y, z)
      uvs.push(i % 2, i >> 1)
      colors.push((hue >> 16) / 255, (hue >> 8 & 255) / 255, (hue & 255) / 255, radius)
    }
    indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }
  for (let i = 0; i < 940; i++) {
    sprite((Math.random() - .5) * 47, Math.random() * 9, (Math.random() - .5) * 34,
      -.08 - Math.random() * .15, i % 4 ? 0x7dc8ff : 0xf2eecc)
  }
  sprite(lighthouse.x + 1.06, 8.5, lighthouse.z, 5.2, 0xffc553)
  sprite(-3, 5.26, 0, 1.22, cyan)
  for (const s of [-1, 1]) {
    for (const lane of [-30.64, -25.36]) sprite(19 * s, 13.76, lane, 1.6, red)
    for (const x of [-4.26, -1.5, 1.5, 4.26]) sprite(x, 2.34, s * (BLOCKS[0].hz + .25), 1.99, 0x8e4518)
  }
  const mesh = new Mesh('Flutregen', scene)
  const data = new VertexData()
  data.positions = positions
  data.colors = colors
  data.uvs = uvs
  data.indices = indices
  data.applyToMesh(mesh)
  const rain = new ShaderMaterial('Gegenstrom', scene, {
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
  }, { attributes: ['position', 'color', 'uv'], uniforms: ['view', 'projection', 't'], needAlphaBlending: true })
  rain.alphaMode = Constants.ALPHA_ADD
  rain.backFaceCulling = false
  mesh.material = rain
  mesh.isPickable = false
  return rain
}

export function buildWorld(scene: Scene) {
  const ambient = new HemisphericLight('Wasserlicht', new Vector3(.1, 1, .25), scene)
  ambient.intensity = .93
  ambient.diffuse = new Color3(.81, .95, 1)
  ambient.groundColor = new Color3(.46, .51, .69)
  const sunlight = new DirectionalLight('Abendlicht', new Vector3(.94, -.46, .28), scene)
  sunlight.diffuse = new Color3(1, .74, .5)
  sunlight.intensity = 1.02

  const geometry = new Scenery()
  harbor(geometry)
  terminal(scene, geometry)
  barriers(scene, geometry)
  railings(geometry)
  fractures(geometry)
  const paint = enamel(scene)
  geometry.finish(scene, paint).freezeWorldMatrix()
  const animateBoats = flotilla(scene, paint)

  // Render scenery first to let early depth testing skip hidden sky and floor pixels.
  const mist = spray(scene)
  const deck = surroundings(scene, false)
  const sky = surroundings(scene, true)

  // These lights are created by the effects pool *after* buildWorld. Sample
  // them at draw time so the wet floor also responds on the first frame.
  const pools = [Vector4.Zero(), Vector4.Zero()]
  scene.onBeforeRenderObservable.add(() => {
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
    deck.setFloat('t', timeSeconds)
    mist.setFloat('t', timeSeconds)
    animateBoats(timeSeconds)
  }
}
