import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import { ACID_RADIUS, ACID_LIFE, groundAt, type Snapshot } from '../shared/game'

// Static ground patches share one program. A soft cellular field moves the meniscus,
// with narrow jets that advance faster than the main splash. No gameplay collision here.
export function acidSpills(scene: Scene) {
  function patch() {
    const width = ACID_RADIUS * 3
    const mesh = CreateGround(
      'acid spill',
      { width, height: width, subdivisions: 24, updatable: true },
      scene,
    )
    mesh.isPickable = false
    const paint = new ShaderMaterial(
      'vitriol',
      scene,
      {
        vertexSource: `precision highp float;
 attribute vec3 position;
 attribute vec2 uv;
 uniform mat4 worldViewProjection;
 varying vec2 p;
 void main(){p=(uv-.5)*3.;gl_Position=worldViewProjection*vec4(position,1.);}`,
        fragmentSource: `precision highp float;
 varying vec2 p;
 uniform float age,seed,fade;
 float hash(vec2 q){return fract(sin(dot(q,vec2(73.23,31.72)))*4131.27);}
 float noise(vec2 q){
 vec2 a=floor(q),b=fract(q); b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
 }
 void main(){
 float t=age*.047;
 float angle=atan(p.y,p.x)+seed;
 float r=length(p);
 float n=noise(p*5.+vec2(t*.3,seed));
 float flow=noise(p*11.+n+t*.42);
 float ray=pow(max(0.,cos(9.*angle+1.35*sin(5.*angle))),6.);
 float lip=.86+.105*sin(5.*angle)+.054*sin(13.*angle)+.21*(n-.5)+.095*(flow-.5);
 float edge=lip*smoothstep(-2.,8.,age)+.34*ray*smoothstep(0.,6.,age)+.045*sin(r*18.-age*.53)*exp(-age*.09);
 float depth=edge-r;
 if(depth<0.)discard;
 float froth=1.-smoothstep(.007,.055,depth);
 float ripple=sin(26.*r-4.*t+6.*n);
 vec3 c=mix(vec3(.11,.255,.035),vec3(.52,.72,.035),smoothstep(.18,.85,.58*n+.42*flow+.075*ripple));
 c+=vec3(.49,.65,.14)*(froth*.86+smoothstep(.74,.87,flow)*.55);
 gl_FragColor=vec4(c,(.77+froth*.19)*fade);
 }`,
      },
      {
        attributes: ['position', 'uv'],
        uniforms: ['worldViewProjection', 'age', 'seed', 'fade'],
        needAlphaBlending: true,
      },
    )
    mesh.material = paint
    const pos = mesh.getVerticesData('position')!
    return { mesh, paint, pos, start: -1, x: 0, z: 0 }
  }
  const slots: ReturnType<typeof patch>[] = []
  function hide(index: number) {
    for (let i = index; i < slots.length; i++) slots[i].mesh.setEnabled(false)
  }
  return {
    reset() {
      hide(0)
    },
    update(s: Snapshot, tick: number) {
      let i = 0
      for (const a of s.acid ?? []) {
        const age = tick - a.start - a.duration
        if (age < 0) continue
        const slot = (slots[i] ??= patch())
        i++
        const { mesh, pos, paint } = slot,
          { x, y, z } = a.to
        mesh.setEnabled(true)
        if (slot.start !== a.start || slot.x !== x || slot.z !== z) {
          slot.start = a.start
          slot.x = x
          slot.z = z
          mesh.position.set(x, y + 0.032, z)
          for (let k = 0; k < pos.length; k += 3) pos[k + 1] = groundAt(x + pos[k], z + pos[k + 2]) - y
          mesh.updateVerticesData('position', pos, true)
          paint.setFloat('seed', a.start * 0.76)
        }
        paint.setFloat('age', age)
        paint.setFloat('fade', Math.min(1, Math.max(0, ACID_LIFE - age) / 7))
      }
      hide(i)
    },
  }
}
