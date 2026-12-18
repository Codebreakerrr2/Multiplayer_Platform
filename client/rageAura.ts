import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { ignition, rageAge } from './rageEntry'
import { grain } from './harborLight'

// The foot flash, two layers of rising fire and drifting sparks share one draw per active player.
export function rageAura(root: TransformNode) {
  const scene = root.getScene()
  const mesh = new Mesh('Rage · Sternenfeuer', scene)
  mesh.parent = root
  mesh.isPickable = false
  const data = new VertexData()
  const pos: number[] = [],
    indices: number[] = []
  for (let i = 0; i < 87; i++) {
    const n = pos.length / 3
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      pos.push(x, y, i)
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  data.positions = pos
  data.indices = indices
  data.applyToMesh(mesh)
  const mat = new ShaderMaterial(
    'Rage · Polarlicht',
    scene,
    {
      vertexSource: `precision highp float;
    attribute vec3 position;
    uniform mat4 worldView,projection;
    uniform float t,age,floorVisible;
    varying vec2 p;
    varying float layer,amount;
    void main(){
      p=position.xy;layer=position.z;
      vec4 c=worldView[3];
      amount=smoothstep(.8,2.4,c.z);
      float dt=age-${ignition};
      float charge=smoothstep(-.4,-.035,dt);
      float erupt=smoothstep(-.03,.095,dt);
      float peak=erupt*(1.-smoothstep(.115,.53,dt));
      if(layer>54.5){
        // Streaks rush towards the chest, reverse direction and disperse.
        if(dt>.52){gl_Position=vec4(2.,2.,2.,1.);return;}
        float seed=fract(layer*.618034);
        float a=layer*2.39996;
        vec2 axis=vec2(cos(a),sin(a));
        float travel=clamp(dt*(1.9+seed),0.,1.);
        float pull=clamp(1.+dt*(2.5+seed),0.,1.);
        float radius=dt<0.?mix(3.2,.24,pull):.24+travel*(3.45+seed);
        float len=dt<0.?.17+.3*seed:.16+.96*sin(3.14159*travel);
        c=worldView*vec4(0.,1.08,0.,1.);
        c.xy+=axis*(radius+p.y*len)+vec2(-axis.y,axis.x)*p.x*(.017+.034*seed);
        c.z+=.17;
        amount*=dt<0.?sin(pull*3.14159):1.-smoothstep(.34,1.,travel);
      }else if(layer<.5){
        amount*=floorVisible;
        p*=4.6;
        c=worldView*vec4(p.x,.048,p.y,1.);
      }else if(layer<2.5){
        p=vec2(p.x*1.63,(p.y+1.)*1.76-.12);
        c=worldView*vec4(0.,1.,0.,1.);
        vec2 extent=mix(vec2(.89-.49*charge,.83-.29*charge),vec2(1.1),erupt);
        extent+=vec2(.73,.59)*peak;
        c.xy+=vec2(p.x*extent.x,p.y*extent.y-1.);
        amount*=mix(.19+.34*charge,1.,erupt);
        c.z+=layer<1.5?.32:-.39;
      }else{
        float seed=layer*8.179;
        float life=fract(seed+t*(.49+.37*fract(seed*.36)));
        float a=seed+life*1.37;
        float r=.54+.51*fract(seed*1.73)+.21*life;
        r*=1.-.65*charge*(1.-erupt)+peak*(1.3+life);
        c=worldView*vec4(sin(a)*r,.06+life*(2.1+fract(seed*1.31)+peak*1.6),cos(a)*r,1.);
        c.xy+=p*vec2(.021,.055)*(.61+fract(seed*2.7));
        amount*=sin(life*3.14159);
      }
      gl_Position=projection*c;
    }`,
      fragmentSource: `precision highp float;
    varying vec2 p;
    varying float layer,amount;
    uniform float t,age,fade;
    ${grain}
    void main(){
      vec3 blue=vec3(.025,.43,1.);
      vec3 violet=vec3(.43,.05,.97);
      vec3 ice=vec3(.63,.98,1.);
      vec3 c=vec3(0.);
      float dt=age-${ignition};
      float blast=smoothstep(-.035,.035,dt)*(1.-smoothstep(.06,.61,dt));
      if(layer<.5){
        float r=length(p);
        float wave=1.-pow(1.-clamp(dt/.62,0.,1.),2.);
        float ring=abs(r-(.26+3.99*wave));
        c=blue*exp(-r*r*1.64)*.81+ice*exp(-ring*18.)*blast*1.8;
        c+=violet*exp(-abs(r-.78)*7.)*(.46+.33*noise2(p*9.-t*3.));
        c+=ice*exp(-abs(r-(2.56-2.27*smoothstep(0.,.4,age)))*24.)*(1.-smoothstep(-.03,.01,dt));
        c+=blue*exp(-abs(r-3.52*wave)*8.)*blast*1.65;
      }else if(layer<2.5){
        float h=max(0.,p.y);
        float x=p.x;
        vec2 q=vec2(x*5.2+layer*11.,h*1.73-t*4.8);
        float w=noise2(q*.74)+.46*noise2(q*2.1)+.22*noise2(q*4.25);
        float warp=noise2(vec2(x*3.7,h*1.6-t*2.6))-.5;
        float r=abs(x+warp*(.15+.09*h));
        float taper=.54+.24*sin(min(3.14,h*1.21))-.36*smoothstep(1.59,3.2,h);
        float d=r-taper-.28*(w-.84)-.16*blast;
        float envelope=smoothstep(-.1,.19,p.y)*(1.-smoothstep(1.68,3.17,h-(w-.85)*.6));
        float stream=noise2(vec2(12.*x+2.8*warp,h*1.75-t*6.));
        float flame=exp(-abs(d)*5.)*(.49+.87*stream);
        float fringe=exp(-abs(d-.19)*6.);
        c=violet*(.61*fringe+.12*exp(-abs(d)*2.))+blue*flame;
        c+=ice*exp(-abs(d+.08)*23.)*(.28+stream*.91);
        c+=blue*max(0.,.61-d)*.37;
        c+=ice*blast*exp(-abs(d)*4.)*.52;
        c*=1.-.26*blast;
        if(blast>0.){
          float arc=abs(x)-.69-.36*(noise2(vec2(h*3.,floor(t*19.)+sign(x)))-.5);
          arc+=.13*(noise2(vec2(h*14.,floor(t*19.)))-.5);
          c+=blast*(ice*exp(-abs(arc)*88.)*3.+blue*exp(-abs(arc)*17.));
        }
        if(layer>1.5)c*=.48*smoothstep(.27,.65,r);
        c*=envelope*(1.-smoothstep(1.18,1.58,abs(x)));
      }else{
        float spark=1.-smoothstep(.04,1.,abs(p.x)+abs(p.y));
        c=mix(blue,ice,fract(layer*.72))*spark*1.9;
        if(layer>54.5)c+=ice*spark*spark*2.1;
      }
      gl_FragColor=vec4(c*amount*fade,1.);
    }`,
    },
    {
      attributes: ['position'],
      uniforms: ['worldView', 'projection', 't', 'age', 'fade', 'floorVisible'],
      needAlphaBlending: true,
    },
  )
  mat.alphaMode = Constants.ALPHA_ADD
  mat.backFaceCulling = false
  mat.disableDepthWrite = true
  mesh.material = mat
  mesh.alwaysSelectAsActiveMesh = true
  mesh.setEnabled(false)
  mesh.onDisposeObservable.addOnce(() => mat.dispose())
  return (ticks: number, time: number, grounded: boolean) => {
    mesh.setEnabled(ticks > 0)
    if (!ticks) return
    mat.setFloat('age', rageAge(ticks))
    mat.setFloat('t', time)
    mat.setFloat('fade', Math.min(1, ticks / 10))
    mat.setFloat('floorVisible', grounded ? 1 : 0)
  }
}
