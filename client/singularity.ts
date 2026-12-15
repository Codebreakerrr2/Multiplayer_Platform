import { PointLight } from '@babylonjs/core/Lights/pointLight'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { Scene } from '@babylonjs/core/scene'
import { DURATION, RADIUS, HZ, clear, walkable, type Core, type Point } from '../shared/game'
import type { Trails } from './ribbons'

const tau = Math.PI * 2
const cyan = 0x10f6ed

// A small camera-facing surface renders the apparent lens. Actual particles
// spiral in world space, independently of the observer's viewing angle.
const lens = `
precision highp float;
varying vec2 p;
uniform float time;
void main(){
  float tilt = .3 + .08 * sin(time * 2.);
  vec2 q = mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p;
  float r = length(q);
  float a = atan(q.y,q.x);
  float ring = .258 + .004*sin(6.*a+time*5.);
  float d = r - ring;
  float corona = exp(-12.*abs(d));
  float bands = sin(d*126. + .8*sin(a*8.+time*4.)-time*9.);
  float ray = pow(.5+.5*cos(a*7.+time*5.+sin(a*16.-time*2.)),4.);
  vec3 ice = vec3(.04,.96,1.);
  vec3 color = ice * (1.2*corona + .22*ray);
  color += vec3(.8,1.,1.)*(1.-smoothstep(.0,.018,abs(d)));
  float alpha = min(1.,corona * (1.7+.3*bands+.65*ray));

  // Behind the lower band the event horizon is opaque.
  float inside = 1.-smoothstep(-.014,-.003,d);
  color = mix(color, vec3(.002,.008,.047)+vec3(.02,.07,.17)*pow(r*3.4,4.),inside);
  alpha = max(alpha,inside);

  // The lens bends the far side of the disk up and around the rim.
  float bend = max(0.,1.-pow(abs(q.x)*3.,2.));
  float warp = q.y - .30*sqrt(bend);
  float arch = 1.-smoothstep(.002,.03,abs(warp));
  arch *= smoothstep(.0,.1,bend);
  float y = .045*bend + q.y;
  float equator = exp(-22.*abs(y));
  float thermal = .82+.18*cos(y*255.+sin(q.x*29.+time*5.)*1.6);
  float disk = equator * (1.5 - abs(q.x)) * thermal;
  disk += .78*arch;
  disk += .95*(1.-smoothstep(.004,.01,abs(y)));
  disk *= 1.-smoothstep(.50,1.,abs(q.x));
  color = mix(color,ice*1.2+vec3(.74, .6, .35)*disk,min(1.,disk));
  gl_FragColor = vec4(color, max(alpha,min(1.,disk)));
}`

/** Keep the projected indicator inside walls. Only recompute the boundary
 * when the player aims at a different position. */
export function contour() {
  const count = 96
  const radii = new Float32Array(count)
  let x = Infinity, z = Infinity
  return (lines: Trails, center: Point, preview: boolean) => {
    lines.origin(center)
    if (x !== center.x || z !== center.z) {
      x = center.x
      z = center.z
      const end = { x, z }
      for (let i = 0; i < count; i++) {
        const angle = tau * i / count
        const dx = Math.sin(angle), dz = Math.cos(angle)
        let low = 0, high = RADIUS
        for (let j = 0; j < 8; j++) {
          const r = j ? (low + high) * .5 : RADIUS
          end.x = x + dx * r
          end.z = z + dz * r
          if (walkable(end, 0) && clear(center, end)) {
            low = r
            if (j === 0) break
          } else high = r
        }
        radii[i] = low
      }
    }
    const slices = preview ? 4 : 16
    for (let k = 0; k < count; k += slices) {
      for (let j = 0; j <= slices; j++) {
        const i = k + j
        const r = radii[i % count]
        const width = j && j < slices ? (preview ? .048 : .082) : 0
        lines.point(r*Math.sin(tau*i/count), .055, r*Math.cos(tau*i/count), width, cyan, .8)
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
  const shader = new ShaderMaterial('Ereignishorizont', scene, {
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
  }, { attributes: ['position'], uniforms: ['worldViewProjection','time'], needAlphaBlending: true })
  shader.backFaceCulling = false
  disk.material = shader
  shader.isReadyForSubMesh(disk, disk.subMeshes[0])

  const area = contour()
  const lamp = new PointLight('Flutlicht', new Vector3(), scene)
  lamp.diffuse = Color3.FromHexString('#21ffeb')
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
    const y = 2.62 + .085 * Math.sin(t * 5)
    shader.setFloat('time', t)
    disk.position.set(core.x, y, core.z)
    const eye = scene.activeCamera?.position
    const near = eye ? Math.min(1, Vector3.Distance(eye, disk.position) / 3.5) : 1
    disk.scaling.setAll(5.9 * size * near)
    lamp.position.copyFrom(disk.position)
    lamp.intensity = 2.8 * size
    area(lines, core, false)

    // Three differently inclined streams follow a helical path up from the floor.
    for (let j = 0; j < 3; j++) {
      const phase = tau * j / 3 + t * 1.8
      for (let i = 0; i <= 48; i++) {
        const u = i / 48, angle = phase + 4.8*u
        const envelope = Math.sin(Math.PI * u)
        const r = (.52 + (RADIUS - .8) * (1-u)**1.5) * size
        lines.point(Math.cos(angle)*r, .12 + (y-.12)*u + .4*envelope*Math.sin(2*angle),
          Math.sin(angle)*r, .124*envelope, j === 0 ? 0x397bff : cyan, .78*envelope)
      }
    }
    for (let i = 0; i < 54; i++) {
      const u = (t*.98 + i*.38197) % 1
      const angle = i*8.13 + u*6
      const r = (.58 + (1-u)**2 * (RADIUS-.64)) * size
      const altitude = y + (1-u) * Math.sin(i*2.6) * 1.95
      const x = r*Math.cos(angle), z = r*Math.sin(angle)
      const wave = Math.sin(u*Math.PI)
      lines.spark(x, altitude, z, -.16*z-.1*x, (y-altitude)*.12, .16*x-.1*z,
        (.04 + .03*(i%3))*wave, i%3 ? cyan : 0xcdfbff, wave)
    }
    // A shrinking timer at the base lets players anticipate the collapse.
    for (let j = 0; j < Math.ceil(core.life / HZ); j++) {
      for (let i = 0; i <= 12; i++) {
        const a = j*tau/3 + 1.98*i/12 + t
        lines.point(1.2*Math.cos(a), .085, 1.2*Math.sin(a), i && i < 12 ? .12 : 0, cyan)
      }
    }
  }
}
