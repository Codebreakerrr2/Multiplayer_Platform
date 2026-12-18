import { Constants } from '@babylonjs/core/Engines/constants'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import { grain } from './harborLight'

// The blade follows the grip in local +Z. Expand across its projected tangent so the
// fire stays broadside even when the wrist turns the cutting edge towards the camera.
export function fireBlade(scene: Scene, grip: TransformNode, root: TransformNode) {
  function sheet(
    name: string,
    parent: TransformNode,
    rows: number,
    vertexSource: string,
    fragmentSource: string,
  ) {
    const mesh = new Mesh(name, scene)
    const data = new VertexData()
    const vertices: number[] = [],
      indices: number[] = []
    for (let i = 0; i <= rows; i++) {
      vertices.push(-1, i / rows, 0, 1, i / rows, 0)
      const n = i * 2
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
    data.positions = vertices
    data.indices = indices
    data.applyToMesh(mesh)
    mesh.parent = parent
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    const mat = new ShaderMaterial(
      name,
      scene,
      {
        vertexSource:
          'precision highp float; attribute vec3 position; varying vec2 p; uniform mat4 worldView,projection; uniform float swing;\n' +
          vertexSource,
        fragmentSource:
          'precision highp float; varying vec2 p; uniform float time,fade,swing;\n' + grain + fragmentSource,
      },
      {
        attributes: ['position'],
        uniforms: ['worldView', 'projection', 'time', 'fade', 'swing'],
        needAlphaBlending: true,
      },
    )
    mat.backFaceCulling = false
    mat.disableDepthWrite = true
    mat.alphaMode = Constants.ALPHA_ADD
    mesh.material = mat
    mesh.alphaIndex = 10
    return mat
  }
  const fire = sheet(
    'Sonnenbrand',
    grip,
    32,
    `
    void main(){
      p=vec2(position.x,position.y*1.27-.06);
      vec4 c=worldView*vec4(0.,0.,.45+4.4*p.y,1.);
      vec3 axis=worldView[2].xyz;
      vec2 dir=axis.xy*c.z-c.xy*axis.z;
      vec2 side=normalize(vec2(-dir.y,dir.x)+vec2(.0001));
      c.xy+=side*(p.x*1.12+.27*p.y*p.y);
      gl_Position=projection*c;
    }`,
    `
    void main(){
      float t=time;
      float u=p.y;
      float edge=abs(p.x);
      float gate=smoothstep(-.018,.012,u);
      float width=(.128-.052*u)*(1.-smoothstep(.85,1.,u));
      vec2 q=vec2(u*15.-t*3.,p.x*4.-t*3.);
      float n=noise2(q+noise2(q*.53-t)*1.6)+.48*noise2(q*2.35);
      float curl=noise2(vec2(u*9.-t*2.,p.x*2.-t*3.));
      float side=p.x>0.?1.:.43;
      float plume=(.24+.54*n*n)*side*(1.-smoothstep(.68,1.15,u))*smoothstep(-.05,.14,u);
      float heat=1.-edge/(.025+plume)+.72*(n-.7);
      float body=(1.-smoothstep(width-.014,width+.012,edge))*(1.-smoothstep(.985,1.,u));
      vec3 col=vec3(1.,.165,.008)*smoothstep(.05,.46,heat)
        +vec3(1.,.52,.045)*smoothstep(.38,1.04,heat)
        +vec3(1.,.96,.68)*body;
      col+=vec3(1.,.22,.013)*exp(-edge*4.8)*(.48+.48*curl);
      col*=gate*(1.-smoothstep(.97,1.17,u))*(1.-smoothstep(.76,1.,edge));
      for(int i=0;i<11;i++){
        float k=float(i)*17.37;
        float age=fract(k+t*(.74+.23*sin(k)));
        vec2 delta=p-vec2(.12+age*(.46+.23*sin(k))+.046*sin(age*12.+k),.05+.71*fract(k*.44)+age*.28);
        col+=vec3(1.,.52,.1)*(1.-smoothstep(.002,.021,length(delta*vec2(.62,2.4))))*(1.-age);
      }
      gl_FragColor=vec4(col*fade,1.);
    }`,
  )
  // A fan follows the cutting plane. The hot leading edge cools to broken red embers.
  const trail = sheet(
    'Glutspur',
    root,
    44,
    `
    void main(){
      p=vec2(position.x*.5+.5,position.y);
      float f=smoothstep(0.,1.,swing-p.y*.58);
      float a=1.19-2.65*f;
      float b=.71-.98*f;
      vec3 point=vec3(1.63-1.6*f,1.15+.45*sin(f*3.14159),1.2+.55*sin(f*3.14159));
      point+=vec3(sin(a)*cos(b),sin(b),cos(a)*cos(b))*(.48+p.x*4.4);
      gl_Position=projection*worldView*vec4(point,1.);
    }`,
    `
    void main(){
      float n=noise2(vec2(p.x*24.,p.y*6.-time*6.));
      float h=(1.-p.y)*smoothstep(.02,.84,p.x)*(1.-smoothstep(.94,1.,p.x));
      vec3 c=vec3(1.,.16,.024)*h*(.84+n)+vec3(1.,.69,.13)*exp(-abs(p.x-.921)*48.)*(1.-p.y);
      gl_FragColor=vec4(c*fade*smoothstep(.0,.13,swing)*(1.-smoothstep(.87,1.56,swing)),1.);
    }`,
  )
  return (time: number, fade: number, swing: number) => {
    for (const m of [fire, trail]) {
      m.setFloat('time', time)
      m.setFloat('fade', fade)
      m.setFloat('swing', swing)
    }
  }
}
