import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'

// One depth-tested additive batch for all torch and lantern halos.
export class Halos {
  private positions: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  add(x: number, y: number, z: number, green: boolean | 'cyan' = false) {
    const n = this.positions.length / 3
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      this.positions.push(x, y, z)
      this.uv.push(u + (green === 'cyan' ? 8 : green ? 4 : 0), v)
    }
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  finish(scene: Scene) {
    const data = new VertexData()
    data.positions = this.positions
    data.uvs = this.uv
    data.indices = this.indices
    const mesh = new Mesh('Laternenschein', scene)
    data.applyToMesh(mesh)
    const mat = new ShaderMaterial(
      'Feuerschein',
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
    float green=step(2.,uv.x);
    float cyan=step(6.,uv.x); offset=uv-vec2(4.*(green+cyan),0.);
    float f=.94+.09*sin(t*9.+position.x*16.)+.065*sin(t*17.+position.z);
    hue=mix(vec3(1.,.32,.045)*f,vec3(.29,.83,.47)*.73,green);
    hue=mix(hue,vec3(.025,.43,.65),cyan);vec4 p=view*vec4(position,1.);
    p.xy+=offset*mix(1.65*f,1.08,green);
    p.z-=.29;
    gl_Position=projection*p;
   }`,
        fragmentSource: `precision highp float;
   varying vec2 offset;
   varying vec3 hue;
   void main(){
    float r=length(offset);
    gl_FragColor=vec4(hue*(.83*exp(-9.*r)+.26*pow(max(0.,1.-r),2.)),1.);
   }`,
      },
      { attributes: ['position', 'uv'], uniforms: ['view', 'projection', 't'], needAlphaBlending: true },
    )
    mat.alphaMode = Constants.ALPHA_ADD
    mat.backFaceCulling = false
    mat.disableDepthWrite = true
    mesh.material = mat
    mesh.isPickable = false
    return mat
  }
}
