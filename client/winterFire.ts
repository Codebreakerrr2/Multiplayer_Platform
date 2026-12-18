import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { Scene } from '@babylonjs/core/scene'
import type { Scenery } from './scenery'
import { grain } from './harborLight'

// One additive batch for flames, sparks and reflected light, no per-lamp lights.
export class WinterFire {
  private positions: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  bowl(g: Scenery, x: number, y: number, z: number, r = 0.32, deck = 0) {
    g.taper(x, y - r * 0.88, z, r * 0.72, r * 0.48, r, 0x231e21, 9)
    g.taper(x, y - r * 0.18, z, r * 0.21, r * 1.04, r * 1.04, 0x674032, 9)
    g.taper(x, y, z, 0.04, r * 0.91, r * 0.83, 0xff8421, 9)
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3
      g.beam(
        [x + r * 0.62 * Math.cos(a), y - r * 0.56, z + r * 0.62 * Math.sin(a)],
        [x + r * 1.06 * Math.cos(a), y + r * 0.4, z + r * 1.06 * Math.sin(a)],
        r * 0.115,
        0x322c32,
      )
    }
    this.add(x, y, z, r, deck)
  }
  add(x: number, y: number, z: number, r: number, deck = 0) {
    for (const ground of [false, true]) {
      const n = this.positions.length / 3
      for (const [u, v] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        this.positions.push(x, ground ? deck : y, z)
        this.uv.push(u * r, v * r + (ground ? 4 : 0))
      }
      this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
  }
  finish(scene: Scene) {
    const data = new VertexData()
    data.positions = this.positions
    data.uvs = this.uv
    data.indices = this.indices
    const mesh = new Mesh('Winterfeuer', scene)
    data.applyToMesh(mesh)
    const mat = new ShaderMaterial(
      'Feuerschalen',
      scene,
      {
        vertexSource: `precision highp float;
    attribute vec3 position;
    attribute vec2 uv;
    uniform mat4 view,projection;
    varying vec2 p;
    varying float seed,ground,fade;
    void main(){
      ground=step(2.,uv.y);
      float r=abs(uv.x);
      p=(uv-vec2(0.,ground*4.))/r;
      seed=dot(position.xz,vec2(.73,1.31));
      vec4 c=view*vec4(position,1.);
      fade=1.-smoothstep(34.,57.,length(c.xyz));
      if(ground>.5){
        c=view*vec4(position+vec3(p.x,0.,p.y)*(1.65+5.1*r),1.);
      }else{
        p=p*3.1+vec2(0.,1.4);
        c.xyz+=vec3(p*r,.12*r);
      }
      gl_Position=projection*c;
    }`,
        fragmentSource: `precision highp float;
    ${grain}
    varying vec2 p;
    varying float seed,ground,fade;
    uniform float t;
    void main(){
      float beat=.92+.085*sin(t*9.+seed)+.06*sin(t*17.+seed*3.);
      vec3 amber=vec3(1.,.32,.055);
      if(ground>.5){
        float f=max(0.,1.-length(p));
        gl_FragColor=vec4(amber*f*f*beat*fade*(.54+.35*noise2(p*13.+seed)),1.);
        return;
      }
      float h=max(0.,p.y);
      vec2 q=vec2(p.x*1.6+seed,h*1.24-t*3.3);
      float plume=noise2(q)+.42*noise2(q*2.35+seed);
      float x=p.x+.15*h*sin(h*2.2-t*4.+seed)+.26*(plume-.71);
      float shape=1.-abs(x)-h*.36/beat+.7*(plume-.68);
      float mask=smoothstep(-.16,.11,p.y);
      float outer=smoothstep(-.09,.12,shape)*mask;
      float core=smoothstep(.22,.72,shape)*mask;
      vec3 c=vec3(1.,.165,.013)*outer+vec3(1.,.8,.29)*core;
      c+=amber*beat*.48*exp(-1.28*length(p-vec2(0.,.72)));
      for(int i=0;i<5;i++){
        float k=float(i)*3.79+seed;
        float age=fract(t*(.51+.16*sin(k))+k);
        vec2 ember=vec2(.68*sin(k+age*3.)+.31*age,age*3.65+.54);
        c+=vec3(1.,.58,.15)*(1.-age)*(1.-smoothstep(.012,.065,length((p-ember)*vec2(1.,.46))));
      }
      gl_FragColor=vec4(c*fade,1.);
    }`,
      },
      { attributes: ['position', 'uv'], uniforms: ['view', 'projection', 't'], needAlphaBlending: true },
    )
    mat.alphaMode = Constants.ALPHA_ADD
    mat.disableDepthWrite = true
    mat.backFaceCulling = false
    mesh.isPickable = false
    mesh.material = mat
    mesh.freezeWorldMatrix()
    return mat
  }
}
