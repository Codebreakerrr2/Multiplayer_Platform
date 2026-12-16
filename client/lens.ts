import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import '@babylonjs/core/Engines/Extensions/engine.renderTarget'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Position } from '../shared/game'

export type Rift = { start: Vector3; end: Vector3; force: number }
export type Field = Position & { radius: number; compression: number; wave?: number }

// Reuse the camera colour and the depth attachment of the same pass. No second scene render.
const fragment = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler,depthMap;
uniform vec4 lens0,lens1,lens2,lens3;
uniform vec4 seamA[6],seamB[6];
uniform int seamCount;
uniform vec4 strength,shock;
uniform vec3 clipPlane;
float depthAt(vec2 uv){
 float d=texture2D(depthMap,uv).r;
 return clipPlane.x*clipPlane.y/(clipPlane.y-d*(clipPlane.y-clipPlane.x));
}
vec2 warp(vec4 lens,float phase,float wave,vec2 uv){
 if(lens.z<=0.)return uv;
 vec2 aspect=vec2(clipPlane.z,1.);
 vec2 q=(uv-lens.xy)*aspect/lens.z;
 float r=length(q);
 if(wave<0.){
   if(r>1.5)return uv;
   float fade=(1.-smoothstep(.2,1.5,r))*smoothstep(lens.w-1.6,lens.w+.4,depthAt(uv));
   float n=sin(q.y*24.+wave+sin(q.x*13.+wave*.47))*cos(q.x*9.+q.y*6.-wave);
   return uv+vec2(.004*n,.002*cos(q.x*12.+wave))*fade;
 }
 if(r>4.6||r<.88)return uv;
 float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
 float fade=smoothstep(.0,.038,edge)*(1.-smoothstep(2.9,4.6,r));
 float front=lens.w;
 float visible=smoothstep(front-.07,front+.28,depthAt(uv));
 float force=(1.16+phase*1.04)*smoothstep(.88,1.35,r)/(r*r+.26);
 if(wave>0.) force=.19*(1.-wave)*exp(-9.*pow(abs(r-4.1*wave*(2.-wave)),2.));
 vec2 delta=(q+vec2(-q.y,q.x)*.18)*lens.z*force*fade*visible/aspect;
 vec2 at=clamp(uv+delta,vec2(.001),vec2(.999));
 return mix(uv,at,smoothstep(front-.07,front+.28,depthAt(at)));
}
/* Shear opposite banks, retaining the centreline and nearer surfaces. */
vec2 shear(vec2 uv,vec4 a,vec4 b){
 vec2 aspect=vec2(clipPlane.z,1.);
 vec2 axis=(b.xy-a.xy)*aspect;
 float span=length(axis);
 if(span<.001)return uv;
 vec2 tangent=axis/span;
 vec2 normal=vec2(-tangent.y,tangent.x);
 vec2 p=(uv-a.xy)*aspect;
 float u=dot(p,tangent)/span;
 float side=dot(p,normal);
 if(u<=0.||u>=1.||abs(side)>a.w)return uv;
 float z=1./mix(1./a.z,1./b.z,u);
 float falloff=1.-smoothstep(.0,a.w,abs(side));
 float mask=smoothstep(.0,.17,u)*smoothstep(.0,.17,1.-u);
 float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
 float gain=mask*falloff*smoothstep(.0,.04,edge)*b.w;
 vec2 delta=(tangent*.41+normal*.19)*a.w*gain*sign(side)*smoothstep(.0,.009,abs(side));
 vec2 at=clamp(uv+delta,vec2(.001),vec2(.999));
 return mix(uv,at,smoothstep(z-.68,z-.18,min(depthAt(uv),depthAt(at))));
}
void main(){
 vec2 uv=warp(lens0,strength.x,shock.x,vUV);
 uv=warp(lens1,strength.y,shock.y,uv);
 uv=warp(lens2,strength.z,shock.z,uv);
 uv=warp(lens3,strength.w,shock.w,uv);
 for(int i=0;i<6;i++){
   if(i>=seamCount)break;
   uv=shear(uv,seamA[i],seamB[i]);
 }
 vec3 scene=texture2D(textureSampler,uv).rgb;
 gl_FragColor=vec4(scene,1.);
}`
export function createLens(scene: Scene) {
  const camera = scene.activeCamera!
  const engine = scene.getEngine()
  const pass = new PostProcess(
    'Raumkrümmung',
    'source:' + fragment.replace(/\s+/g, ' '),
    ['lens0', 'lens1', 'lens2', 'lens3', 'strength', 'shock', 'clipPlane', 'seamA', 'seamB', 'seamCount'],
    ['depthMap'],
    1,
    null,
    2,
    engine,
    false,
    null,
    0,
    'source:precision highp float; attribute vec2 position; varying vec2 vUV; void main(){vUV=position*.5+.5;gl_Position=vec4(position,0.,1.);}',
  )
  let active = false,
    fields: readonly Field[] = [],
    rifts: readonly Rift[] = []
  const starts = new Float32Array(24),
    ends = new Float32Array(24)
  pass.onSizeChanged = () => {
    if (!pass.inputTexture.depthStencilTexture)
      pass.inputTexture.createDepthStencilTexture(0, false, false, 1, 16)
  }
  pass.onApply = (effect) => {
    const depth = pass.inputTexture.depthStencilTexture
    if (depth) effect._bindTexture('depthMap', depth)
    const aspect = engine.getAspectRatio(camera)
    effect.setFloat3('clipPlane', camera.minZ, camera.maxZ, aspect)
    const k = 0.5 / Math.tan(camera.fov * 0.5)
    const view = camera.getViewMatrix()
    let count = 0
    for (const rift of rifts) {
      if (count === 6) break
      const a = Vector3.TransformCoordinates(rift.start, view)
      const b = Vector3.TransformCoordinates(rift.end, view)
      if (Math.min(a.z, b.z) < 0.2) continue
      const width = Math.min(0.135, (1.08 * k) / ((a.z + b.z) * 0.5))
      starts.set([0.5 + (k * a.x) / (a.z * aspect), 0.5 + (k * a.y) / a.z, a.z, width], 4 * count)
      ends.set([0.5 + (k * b.x) / (b.z * aspect), 0.5 + (k * b.y) / b.z, b.z, rift.force], 4 * count)
      count++
    }
    effect.setInt('seamCount', count)
    if (count) {
      effect.setFloatArray4('seamA', starts)
      effect.setFloatArray4('seamB', ends)
    }
    effect.setFloat4(
      'strength',
      fields[0]?.compression ?? 0,
      fields[1]?.compression ?? 0,
      fields[2]?.compression ?? 0,
      fields[3]?.compression ?? 0,
    )
    effect.setFloat4(
      'shock',
      fields[0]?.wave ?? 0,
      fields[1]?.wave ?? 0,
      fields[2]?.wave ?? 0,
      fields[3]?.wave ?? 0,
    )
    for (let i = 0; i < 4; i++) {
      const f = fields[i]
      if (!f) {
        effect.setFloat4('lens' + i, 0, 0, 0, 0)
        continue
      }
      const p = Vector3.TransformCoordinates(new Vector3(f.x, f.y, f.z), camera.getViewMatrix())
      const r = p.z > f.radius * 1.1 ? Math.min(0.24, (k * f.radius) / p.z) : 0
      effect.setFloat4(
        'lens' + i,
        0.5 + (k * p.x) / (aspect * p.z || 1),
        0.5 + (k * p.y) / (p.z || 1),
        r,
        p.z,
      )
    }
  }
  return (next: readonly Field[], seams: readonly Rift[] = []) => {
    rifts = seams
    const needed = next.length || seams.length
    fields = next
    if (needed && !active && pass.isReady()) {
      camera.attachPostProcess(pass)
      active = true
    }
    if (!needed && active) {
      camera.detachPostProcess(pass)
      active = false
    }
  }
}
