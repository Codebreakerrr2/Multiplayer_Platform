import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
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

// The horizon, inverted ocean and the water below the pier share one skybox.
const skyColor = `
  vec3 d = normalize(pos);
  vec3 sun = normalize(vec3(-.92, .125, .38));
  float facing = max(0.,dot(d,sun));
  float glow = pow(facing, 11.);
  float h = max(0.,d.y);
  vec3 sky = mix(vec3(1.,.69,.41), vec3(.90,.38,.38),smoothstep(.0,.17,h));
  sky = mix(sky,vec3(.18,.31,.51),smoothstep(.10,.36,h));
  sky += vec3(.36,.26,.12)*glow + vec3(.48,.43,.22)*pow(facing,160.);
  sky = mix(sky,vec3(1.,1.,.84),smoothstep(.9991,.9994,facing));

  if (d.y < 0.) {
    vec2 sea = d.xz / max(.004,-d.y) * .63;
    float wave = noise2(sea*vec2(1.7,4.2)+t*.29);
    vec3 surface = mix(vec3(.016,.16,.25),vec3(.08,.47,.54),wave);
    surface += vec3(1.,.49,.18)*pow(facing,20.)*smoothstep(.24,.74,wave);
    sky = mix(vec3(.58,.43,.45)+vec3(.42,.23,.09)*glow,surface,smoothstep(.018,.18,-d.y));
  } else {
    vec2 p = d.xz/max(.13,h) + eye.xz/26.;
    float cloud = noise2(p*1.6+t*.008) + .36*noise2(p*4.4);
    sky += smoothstep(.12,.19,h)*(1.-smoothstep(.19,.42,h))*smoothstep(.74,.82,cloud)*vec3(.27,.19,.09);
    // Turquoise light shafts converge on high points of the moving swell.
    float rays = noise2(p*vec2(5.,2.) + vec2(t*.03,0.));
    sky += vec3(.04,.31,.34)*pow(rays,3.)*smoothstep(.06,.3,h);
    float water = smoothstep(.20,.42,h+.09*(cloud-.5));
    float wave = noise2(p*4.+vec2(.13*t,0.))+.4*noise2(p*10.-t*.12);
    float foam = 1.-smoothstep(.006,.045,abs(wave-.75));
    vec3 ocean = mix(vec3(.015,.16,.28),vec3(.01,.73,.77),wave*.86);
    ocean += vec3(.7,1.,1.)*(foam*.46 + .15*rays) * smoothstep(.26,.65,h);
    sky = mix(sky,ocean,water);
  }
  gl_FragColor = vec4(sky,1.);
`

// Wet glazed tiles with painted guidance lines. Dark contact bands around the
// collision footprints keep the kiosk and the two barriers grounded.
const floorColor = `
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
  float aa = min(.016, fwidth(joint)*.6);
  c *= 1.-.54*smoothstep(.492-aa,.496+aa,joint);
  c += .10*(1.-smoothstep(.002,.005+aa,abs(joint-.484)));

  float wall = min(extent.x-abs(p.x),extent.y-abs(p.y));
  float route = boxDist(p,vec2(7.5,4.6))-1.55;
  if (wall<.85) c=mix(c,vec3(.045,.15,.23),.53);
  if ((wall>.55 && wall<.67) || (wall>.25 && wall<.39 && fract((p.x+p.y)*1.5)>.34))
    c=vec3(.98,.65,.26);
  if (abs(route)<.055 || (abs(route+.24)<.045 && fract((p.x+p.y)/2.)<.56))
    c=mix(c,vec3(.82,.88,.72),.85);

  // Approximate the reflected light streaks from the sunset and warm windows.
  float puddle = noise2(p*.9)+.34*noise2(p*4.);
  vec2 ripples = p+ray.xz*.08;
  float ripple = noise2(ripples*vec2(4.,14.));
  float glint = smoothstep(.32,.85,puddle)*(.25+.75*ripple);
  float sun = max(0.,dot(ray.xz,vec2(-.925,.38)));
  c += vec3(.03,.16,.22)*glint;
  c += vec3(1.,.45,.18)*pow(sun,15.)*(.25+glint*1.5);
  float dist = 100.;
  ${BLOCKS.map(b => `dist = min(dist,boxDist(p-vec2(${b.x.toFixed(2)},${b.z.toFixed(2)}), vec2(${b.hx.toFixed(2)},${b.hz.toFixed(2)})));`).join('\n')}
  float glass = (1.-smoothstep(.0,3.8,dist))*glint;
  c += vec3(.91,.42,.13)*glass*(.7+.3*sin(7.*p.x+7.*p.y));
  // The kiosk casts a long shadow away from the setting sun.
  vec2 fromKiosk = p - kioskCenter;
  float along = clamp(dot(fromKiosk,vec2(.925,-.38)),0.,6.);
  float shadow = boxDist(fromKiosk-along*vec2(.925,-.38), kioskSize);
  c *= mix(vec3(.52,.67,.77),vec3(1.),smoothstep(-.05,.17,shadow));
  c *= mix(.35,1.,smoothstep(.0,.9,dist));
  c *= mix(.56,1.,smoothstep(.0,.55,wall));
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
  }, { attributes: ['position'], uniforms: ['worldViewProjection', 'cameraPosition', 't', 'extent', 'kioskSize', 'kioskCenter'] })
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

// All rigid scenery is tessellated once into one vertex-coloured mesh. The
// painted side colours preserve the graphic silhouettes across cameras.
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

  finish(scene: Scene) {
    const data = new VertexData()
    data.positions = this.positions
    data.colors = this.colors
    data.indices = this.indices
    const mesh = new Mesh('Luvhafen', scene)
    data.applyToMesh(mesh)
    const mat = new StandardMaterial('Emaillack', scene)
    mat.disableLighting = true
    mat.emissiveColor = Color3.White()
    mat.backFaceCulling = false
    mesh.material = mat
    mesh.isPickable = false
    mesh.freezeWorldMatrix()
  }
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

function railings(g: Scenery) {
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
      for (const u of [-limit + 2, limit - 2]) {
        g.taper(x(u), .08, z(u), .75, .22, .14, navy, 8)
        g.taper(x(u), .8, z(u), 3.8, .08, .063, navy, 8)
        g.taper(x(u), 4.4, z(u), .15, .22, .31, brass, 8)
        g.taper(x(u), 4.55, z(u), .61, .26, .33, 0xffe291, 8)
        g.taper(x(u), 5.16, z(u), .34, .42, .046, navy, 8)
      }
      // Rescue rings, fixed to the inside of the guardrail.
      for (const u of [-limit * .46, limit * .46]) {
        const point = (a: number, r: number): XYZ => [
          x(u + Math.cos(a) * r) - (alongX ? 0 : .126 * side), .67 + Math.sin(a) * r,
          z(u + Math.cos(a) * r) - (alongX ? .126 * side : 0)]
        for (let i = 0; i < 32; i++) {
          const a = i * Math.PI / 16, b = (i + 1) * Math.PI / 16
          g.face(i % 8 < 2 ? ivory : red, [point(a, .27), point(b, .27), point(b, .48), point(a, .48)])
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

function harbor(g: Scenery) {
  // Seed the skyline so both clients have the same landmarks.
  let seed = 71
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 115; i++) {
    const a = 2 * Math.PI * i / 115
    if (Math.cos(a) < -.84 && Math.sin(a) > .12) continue
    const radius = 60 + random() * 11, x = Math.cos(a) * radius, z = Math.sin(a) * radius
    const height = 2.2 + random() ** 3 * 10
    const color = [0x414364, 0x383c5b, 0x284059, 0x5a4c68][i % 4]
    g.box(x, height / 2 - 1.3, z, 3 + random() * 4, height, 5, color)
    if (i % 5 === 0) g.box(x, height - .24, z, 1.8, 2.3, 2, color)
    const sign = Math.sign(z)
    for (let k = 1; k < height; k += 1.3) {
      if (random() < .63) g.box(x, k - 1, z - sign * 2.52, 2.8, .22, .05, 0xffaf69)
      if (random() < .25) g.box(x, k - 1, z + sign * 2.52, 2.1, .17, .05, orange)
    }
  }

  for (const [x, z] of [[-25, 35], [35, 28], [29, -36], [-13, -42]]) {
    g.box(x, 3.8, z, .85, 10.4, .85, 0x2d3b52)
    g.box(x, 7.35, z, 14, .44, .63, 0x324358)
    g.box(x - 4.9, 6.95, z, 2.6, .9, 1.42, 0x3c4655)
    g.box(x + 5.88, 5.4, z, .084, 3.92, .1, navy)
    g.box(x + 5.88, 3.7, z, 1.8, .88, 1.2, 0xa45041)
    g.face(0x293751, [[x, 9, z], [x + 6, 7.4, z], [x + 5.61, 7.4, z], [x, 8.85, z]])
    g.box(x, 9.1, z, .23, .21, .23, red)
  }
  const x = -43, z = 2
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
  trawler(g, 13, -1.73, 34, .68)
  trawler(g, -36, 17, 14, 1.27, true)
  trawler(g, 9, 20, -42, 1.6, true)
  trawler(g, 46, 22, 10, 1.12, true)
  trawler(g, -6, 25, 48, .85, true)
}

export function buildWorld(scene: Scene) {
  const ambient = new HemisphericLight('Wasserlicht', new Vector3(.1, 1, .25), scene)
  ambient.intensity = .93
  ambient.diffuse = new Color3(.81, .95, 1)
  ambient.groundColor = new Color3(.46, .51, .69)
  const sunlight = new DirectionalLight('Abendlicht', new Vector3(.78, -.46, -.38), scene)
  sunlight.diffuse = new Color3(1, .74, .5)
  sunlight.intensity = 1.02

  const geometry = new Scenery()
  harbor(geometry)
  terminal(scene, geometry)
  barriers(scene, geometry)
  railings(geometry)
  geometry.finish(scene)

  // Render scenery first to let early depth testing skip hidden sky and floor pixels.
  surroundings(scene, false)
  const sky = surroundings(scene, true)
  return (timeSeconds: number) => { sky.setFloat('t', timeSeconds) }
}
