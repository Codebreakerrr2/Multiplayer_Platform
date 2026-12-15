import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'

// A single static buffer carries the seeds for the sparks and cool drifting ash.
export function cinders(scene: Scene, valley = false) {
  const data = new VertexData(),
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  let seed = 911
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 1240; i++) {
    const x = 22 + random() * 114,
      z = i < 490 ? 1.66 * Math.sin(x * 0.47) + random() * 5 - 3.1 : random() * 46 - 23
    const p = random()
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      positions.push(
        valley && i >= 490 ? x * 1.6 - 50 : x,
        p,
        valley ? -60 + (i < 490 ? z - (i % 2 ? 0 : 30) : z * 2.35 - 32) : z,
      )
      uv.push(u, v)
    }
    const j = 4 * i
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  data.positions = positions
  data.uvs = uv
  data.indices = indices
  const mesh = new Mesh('Funkenflug', scene)
  data.applyToMesh(mesh)
  const mat = new ShaderMaterial(
    'Ascheregen',
    scene,
    {
      vertexSource: `precision highp float;
 attribute vec3 position;
 attribute vec2 uv;
 uniform mat4 view,projection;
 uniform float t;
 varying vec2 offset;
 varying vec3 hue;
 void main(){
   float seed=position.y;
   float hot=1.-smoothstep(74.,94.,position.x);
   float age=fract(seed*17.+t*(.078+seed*.125));
   vec3 world=vec3(position.x+age*2.7+sin(t*.83+seed*743.)*.55,
     mix(1.-age,age,hot)*(1.7+seed*seed*11.),
     position.z+age*.84+.59*cos(t*1.41+position.x));
   vec4 p=view*vec4(world,1.);
   float k=.024+.046*seed;
   p.xy+=k*vec2(uv.x+.31*uv.y,uv.y*1.52);
   float intensity=sin(age*3.14159)*(.82+.18*cos(seed*743.+t*5.))*(1.-smoothstep(16.,33.,p.z))*smoothstep(.85,3.,p.z);
   hue=mix(vec3(.33,.37,.45),vec3(1.,.32,.045),hot)*intensity;
   offset=uv;
   gl_Position=projection*p;
 }`,
      fragmentSource: `precision highp float;
 varying vec2 offset;
 varying vec3 hue;
 void main(){float r=dot(offset,offset);
 gl_FragColor=vec4(hue*(exp(-r*22.)*2.+exp(-r*3.)*.28),1.);
 }`,
    },
    { attributes: ['position', 'uv'], uniforms: ['view', 'projection', 't'], needAlphaBlending: true },
  )
  mat.alphaMode = Constants.ALPHA_ADD
  mat.disableDepthWrite = true
  mat.backFaceCulling = false
  mesh.material = mat
  mesh.isPickable = false
  return mat
}
