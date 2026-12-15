import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess'
import '@babylonjs/core/Engines/Extensions/engine.renderTarget'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Position } from '../shared/game'

export type Field = Position & { radius: number; compression: number; wave?: number }

// Reuse the camera colour and the depth attachment of the same pass. No second scene render.
const fragment = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler,depthMap;
uniform vec4 lens0,lens1;
uniform vec2 strength,shock;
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
void main(){
 vec2 uv=warp(lens0,strength.x,shock.x,vUV);
 uv=warp(lens1,strength.y,shock.y,uv);
 vec3 scene=texture2D(textureSampler,uv).rgb;
 gl_FragColor=vec4(scene,1.);
}`
export function createLens(scene: Scene) {
  const camera = scene.activeCamera!
  const engine = scene.getEngine()
  const pass = new PostProcess(
    'Raumkrümmung',
    'source:' + fragment.replace(/\s+/g, ' '),
    ['lens0', 'lens1', 'strength', 'shock', 'clipPlane'],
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
    fields: readonly Field[] = []
  pass.onSizeChanged = () => {
    if (!pass.inputTexture.depthStencilTexture)
      pass.inputTexture.createDepthStencilTexture(0, false, false, 1, 16)
  }
  pass.onApply = (effect) => {
    const depth = pass.inputTexture.depthStencilTexture
    if (depth) effect._bindTexture('depthMap', depth)
    const aspect = engine.getAspectRatio(camera)
    effect.setFloat3('clipPlane', camera.minZ, camera.maxZ, aspect)
    effect.setFloat2('strength', fields[0]?.compression ?? 0, fields[1]?.compression ?? 0)
    effect.setFloat2('shock', fields[0]?.wave ?? 0, fields[1]?.wave ?? 0)
    for (let i = 0; i < 2; i++) {
      const f = fields[i]
      if (!f) {
        effect.setFloat4('lens' + i, 0, 0, 0, 0)
        continue
      }
      const p = Vector3.TransformCoordinates(new Vector3(f.x, f.y, f.z), camera.getViewMatrix())
      const k = 0.5 / Math.tan(camera.fov * 0.5)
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
  return (next: readonly Field[]) => {
    fields = next
    if (next.length && !active && pass.isReady()) {
      camera.attachPostProcess(pass)
      active = true
    }
    if (!next.length && active) {
      camera.detachPostProcess(pass)
      active = false
    }
  }
}
