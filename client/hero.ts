import { Bone } from '@babylonjs/core/Bones/bone'
import { Skeleton } from '@babylonjs/core/Bones/skeleton'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import '@babylonjs/core/Shaders/ShadersInclude/bonesDeclaration'
import '@babylonjs/core/Shaders/ShadersInclude/bonesVertex'
import type { Scene } from '@babylonjs/core/scene'
import { DASH_TICKS, HZ, POWERS, type Power } from '../shared/game'
import { rescue, run } from './cartoon'

type Action = Power | 'dash' | 'hurt' | 'dead' | null
type XYZ = [x: number, y: number, z: number]
type Node = [parent: number, ...XYZ]
type Section = [height: number, radiusX: number, radiusZ: number, offsetZ?: number, offsetX?: number]
type PathPoint = [...XYZ, width: number]
type Joint = number | [a: number, b: number, mix: number]
const TAU = Math.PI * 2

// Absolute bind-pose pivots in metres. The hand, foot, scarf and hair joints
// move independently from the body without extra meshes per accessory.
const pivots: Node[] = [
  // Pelvis, waist, neck. Then shoulder, elbow and wrist on each side.
  [-1,0,.93,0], [0,0,1.04,0], [1,0,1.49,.015],
  [1,-.204,1.365,0], [3,-.204,1.07,0], [4,-.204,.83,0],
  [1, .204,1.365,0], [6, .204,1.07,0], [7, .204,.83,0],
  // Hips, knees, ankles.
  [0,-.099,.93,0], [9,-.099,.51,.015], [10,-.099,.10,0],
  [0, .099,.93,0], [12,.099,.51,.015], [13,.099,.10,0],
  // Free ends of the scarf, hair, power rings, eyes and eyelids.
  [1,-.174,1.44,-.088], [15,-.306,1.279,-.322],
  [1,-.175,1.44,-.088], [17,-.352,1.257,-.237],
  [2,0,1.68,-.08],
  [4,-.204,.888,0], [7,.204,.888,0],
  [2,0,1.614,.144], [2,0,1.635,.144],
]

function rig(scene: Scene) {
  const skeleton = new Skeleton('Hafenwacht','Hafenwacht',scene)
  for (const [parent,x,y,z] of pivots) {
    const [,px,py,pz] = pivots[parent] ?? [-1,0,0,0]
    new Bone('joint' + skeleton.bones.length, skeleton, skeleton.bones[parent] ?? null,
      Matrix.Translation(x-px,y-py,z-pz))
  }
  return skeleton
}

// Tailored ovals, tapering curves and cloth sections share one skinned draw.
// Vertex alpha selects dye (1), emissive fibre (2) or skin (3).
function outfit(partner: boolean) {
  const pos: number[] = [], indices: number[] = [], colors: number[] = []
  const bones: number[] = [], weights: number[] = []
  function vertex(j: Joint, dye: number, x: number, y: number, z: number) {
    pos.push(x,y,z)
    colors.push((dye>>16 & 255)/255,(dye>>8 & 255)/255,(dye & 255)/255,1+(dye>>>24))
    if (typeof j === 'number') {
      bones.push(j,0,0,0)
      weights.push(1,0,0,0)
    } else {
      bones.push(j[0],j[1],0,0)
      weights.push(1-j[2],j[2],0,0)
    }
  }
  function connect(n: number) {
    const first = pos.length/3-n
    for (let i = 0; i < n; i++) {
      const current = first+i, next = first+(i+1)%n
      indices.push(current-n,current,next,current-n,next,next-n)
    }
  }
  function loft(j: Joint, dye: number, sections: Section[], x = 0, z = 0, n = 20, tilt = 0) {
    for (let i = 0; i < sections.length; i++) {
      const [y,rx,rz,dz=0,dx=0] = sections[i]
      for (let k = 0; k < n; k++) {
        const a = TAU*k/n, co = Math.cos(a)
        vertex(j,dye,x+dx+rx*Math.sin(a),y+co*tilt,z+dz+rz*co)
      }
      if (i) connect(n)
    }
  }
  function oval(j: Joint, dye: number, x: number, y: number, z: number,
    rx: number, ry: number, rz: number, slope = 0, n = 12) {
    const rows = Math.max(6, Math.floor(n*.5))
    for (let i=0; i<=rows; i++) {
      const a = Math.PI*(i/rows-.5)
      for (let k=0; k<n; k++) {
        const b = TAU*k/n, dx = Math.cos(a)*rx*Math.sin(b)
        vertex(j,dye,x+dx,y+ry*Math.sin(a)+dx*slope,z+Math.cos(a)*rz*Math.cos(b))
      }
      if (i) connect(n)
    }
  }
  // Loft an elliptical tube along the path. Depth axis can be fixed to keep
  // a ribbon's wide face visible through bends.
  function path(j: Joint, dye: number, points: PathPoint[], flat = 1, n = 8, normal: XYZ = [0,0,1]) {
    const ref = new Vector3(...normal)
    for (let i=0; i<points.length; i++) {
      const [x,y,z,r] = points[i]
      const a = points[Math.max(0,i-1)], b = points[Math.min(i+1,points.length-1)]
      const up = new Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize()
      const side = Vector3.Cross(up,ref).normalize()
      const out = Vector3.Cross(side,up)
      for (let k=0; k<n; k++) {
        const u = r*Math.sin(TAU*k/n), v = r*flat*Math.cos(TAU*k/n)
        vertex(j,dye,x+side.x*u+out.x*v,y+side.y*u+out.y*v,z+side.z*u+out.z*v)
      }
      if (i) connect(n)
    }
  }
  // Subdivide the broad hair clumps once, retaining sharp, tapered tips.
  function strand(j: number, dye: number, points: PathPoint[], normal?: XYZ) {
    const smooth = [points[0]]
    for (let i=1;i<points.length;i++) {
      const a = points[i-1], b = points[i]
      for (const t of [.22,.78]) smooth.push(a.map((x,k)=>x+t*(b[k]-x)) as PathPoint)
    }
    smooth.push(points[points.length-1])
    path(j,dye,smooth,.56,8,normal)
  }
  const pigment = (s: string) => parseInt(s.slice(1),16)
  const ink = 0x10162c, navy = 0x1d2b4d, slate = 0x334667, ocean = 0x2d6788
  const ivory = 0xfff0cc, seam = pigment(rescue.shirt), sole = pigment(rescue.shoes)
  const coral = partner ? 0x149eaa : 0xff5523
  const red = partner ? 0x145581 : 0xbb2530
  const highlight = partner ? 0x65efde : 0xff7936
  const gold = 0xffb33e, cyan = 0x159fffb, white = 0xf9fffe
  const face = partner ? 0x2bc7558 : 0x2ffbf92, blush = 0x2df785e
  const hair = partner ? 0xcbb8a4 : 0x162442
  const lock = partner ? 0xffedcd : 0x253d6c
  const shine = partner ? 0xfffaf0 : 0x4064a0

  // Neoprene underlayer, harness and a fleeced storm jacket with a double hem.
  loft(0,navy,[[.824,.08,.07],[.87,.178,.115],[.939,.188,.128],[1.04,.151,.117],[1.105,.157,.109],[1.14,0,0]])
  loft(0,ink,[[.97,.187,.134],[1.036,.166,.128]])
  loft(0,slate,[[.985,.184,.135],[1.001,.18,.135]])
  oval(0,ink,0,1.001,.131,.054,.032,.009)
  oval(0,gold,0,1.001,.14,.034,.019,.004)
  // Belt-pack under the scarf. Straps angle inwards towards their buckles.
  loft(0,red,[[.799,0,0],[.813,.115,.049],[.85,.137,.063],[.935,.143,.065],
    [.988,.134,.05],[1,.09,.019],[1,0,0]],-.036,-.142,24)
  loft(0,coral,[[.887,.14,.066],[.94,.145,.07],[.97,.146,.069],[.992,.124,.058],
    [1.01,0,0]],-.036,-.143,24)
  loft(0,ivory,[[.838,.136,.065],[.866,.139,.065]],-.036,-.142,24)
  for (const s of [-1,1]) {
    const x = -.036+s*.081
    path(0,ink,[[x+s*.009,.813,-.174,.013],[x,.863,-.196,.016],[x,.932,-.21,.016],
      [x,.978,-.205,.016],[x+s*.007,1.015,-.125,.016]],.52)
    oval(0,seam,x,.927,-.22,.023,.022,.005)
    oval(0,ink,x,.93,-.225,.015,.013,.004)
  }
  loft(1,red,[[1.032,0,0],[1.032,.191,.151],[1.09,.193,.152],[1.11,0,0]],0,0,28)
  loft(1,coral,[[1.078,.196,.156],[1.119,.203,.16],[1.17,.179,.146],[1.228,.177,.155,.01],[1.296,.205,.165,.011],[1.37,.223,.155],[1.406,.211,.14],[1.449,.102,.105],[1.456,0,0]],0,0,28)
  loft(1,ink,[[1.038,.195,.154],[1.061,.197,.156]],0,0,28)
  loft(1,highlight,[[1.062,.197,.156],[1.076,.201,.157]],0,0,28)
  path(1,navy,[[0,1.03,.153,.012],[0,1.11,.161,.014],[0,1.17,.147,.014],[0,1.25,.17,.014],[0,1.30,.176,.014],[0,1.4,.146,.014]])
  path(1,ivory,[[0,1.03,.162,.003],[0,1.11,.175,.003],[0,1.17,.161,.003],[0,1.25,.184,.003],[0,1.30,.19,.003],[0,1.4,.16,.003]])
  loft(1,face,[[1.403,.073,.065],[1.48,.06,.062,.007],[1.59,.07,.075,.016]])
  // Dropped hood and a turned-up rim, dark lining behind the neck.
  loft(1,red,[[1.302,0,0],[1.314,.11,.079],[1.36,.186,.121],[1.441,.225,.149,.037],[1.47,.216,.132,.066],[1.483,0,0]],0,-.108,28,-.028)
  loft(1,highlight,[[1.388,.21,.172,-.034],[1.457,.235,.207,-.038],[1.471,.235,.205,-.038],[1.492,.15,.13,-.016],[1.491,.109,.106]],0,0,30,-.036)
  loft(1,red,[[1.406,.222,.195,-.036],[1.451,.24,.21,-.037]],0,0,30,-.036)
  loft(1,ink,[[1.469,.16,.14],[1.5,.142,.114],[1.508,.094,.1],[1.49,.059,.073]],0,0,24,-.023)
  loft(1,navy,[[1.422,.134,.145],[1.463,.148,.165],[1.49,.14,.117]],0,.015,26,-.006)

  // White wake insignia on the back of the jacket.
  for (let line=0; line<2; line++) {
    const y = 1.277 - line*.035
    const stripe: PathPoint[] = []
    for (let i=0; i<=16; i++) {
      const x = .0125*(i-8)
      stripe.push([x,y+.01*Math.sin(i*Math.PI/4),-.16+x*x*2.0,.0095])
    }
    path(1,ivory,stripe)
  }
  path(1,ivory,[[-.067,1.214,-.15,.011],[0,1.144,-.162,.014],[.067,1.214,-.15,.011]])
  path(1,cyan,[[-.024,1.215,-.16,.007],[0,1.19,-.165,.008],[.024,1.215,-.16,.007]])

  // Head, cheek planes and a rounded jaw.
  loft(2,face,[
    [1.50,0,0,.088],[1.513,.044,.052,.082],[1.55,.088,.1,.049],
    [1.586,.117,.127,.027],[1.635,.13,.134,.021],[1.69,.13,.129,.014],
    [1.75,.116,.112],[1.788,.06,.061],[1.795,0,0],
  ],0,0,32)
  path(2,blush,[[-.004,1.585,.155,.0005],[-.001,1.582,.156,.0016],[.004,1.582,.155,.0005]])
  path(2,0x783c42,[[-.024,1.55,.147,.001],[0,1.547,.151,.0026],[.023,1.553,.148,.001]])
  oval(2,hair,0,1.696,-.023,.155,.162,.154,0,28)
  loft(2,hair,[[1.656,.14,.092],[1.71,.155,.121],[1.797,.113,.123],[1.835,.058,.081],[1.846,0,0]],0,.018,24)
  for (const s of [-1,1]) {
    const eye = s*.054
    oval(2,face,s*.127,1.584,.005,.024,.038,.018)
    oval(2,gold,s*.14,1.55,.027,.008,.015,.008)
    oval(22,0xfffcf4,eye,1.614,.144,.037,.021,.009,s*.15,16)
    oval(22,ink,s*.048,1.613,.153,.0165,.021,.007,0,14)
    oval(22,ocean,s*.048,1.612,.157,.014,.017,.006)
    oval(22,ink,s*.048,1.617,.162,.007,.012,.003)
    oval(22,0x55fffd,s*.048,1.603,.163,.008,.003,.001)
    oval(22,white,s*.048-.006,1.62,.166,.004,.004,.002)
    path(23,ink,[[s*.016,1.617,.155,.001],[s*.036,1.633,.155,.004],[s*.063,1.638,.15,.006],[s*.084,1.636,.146,.006],[s*.103,1.646,.131,.001]])
    path(2,hair,[[s*.021,1.651,.158,.002],[s*.07,1.665,.142,.005],[s*.1,1.66,.111,0]])
    for (let i=0;i<3;i++) {
      const x = s*(.067+i*.007)
      path(2,blush,[[x,1.58,.151-i*.003,.001],[x+s*.004,1.586,.152-i*.003,.001]])
    }
  }
  // A layered bob. Each clump is a tapered bent section rather than a polygon card.
  for (let i = -7; i <= 7; i++) {
    const a = i*.275, s = Math.sin(a), c = Math.cos(a)
    const w = i%2 === 0 ? 1 : .84
    const tip = .19 + .025*Math.sin(i*2.72)
    const depth: XYZ = [s,0,-c]
    strand(19,i%3 ? hair : lock,[
      [.044*s,1.828,-.044*c,.042],
      [.115*s,1.777,-.115*c-.016,.055],
      [.143*s,1.698,-.146*c-.022,.049],
      [.146*s-.014,1.623,-.151*c-.022,.043*w],
      [.15*s-.049,1.55+.035*Math.cos(i),-.168*c-.025,.025*w],
      [tip*s-.077,1.535+.039*Math.cos(i*1.6),-.182*c-.066,.0004],
    ],depth)
    // Thin painted highlight follows the lock's crest.
    if (i%2===0) path(19,shine,[
      [.099*s,1.818,-.099*c-.016,.001],
      [.142*s,1.787,-.142*c-.023,.019],
      [.163*s,1.752,-.166*c-.021,0],
    ],.4,6,depth)
  }
  for (let i=-3;i<=3;i++) {
    const u=i/3
    strand(2,i%2 ? lock : hair,[
      [-.03,1.81,.046,.026],[u*.094,1.768,.124-.032*u*u,.055],
      [u*.127+.016,1.702,.161-.064*u*u,.04],
      [u*.148+.011,1.665-.07*Math.pow(Math.abs(u),3),.169-.074*u*u,.02],
      [u*.144+.04,1.639-.092*Math.pow(Math.abs(u),3)+.014*Math.sin(i*2),.169-.062*u*u,.001],
    ])
  }
  path(2,lock,[[.054,1.802,-.07,.028],[.015,1.852,-.035,.015],[-.045,1.875,-.05,.011],[-.086,1.858,-.07,.001]],.65)
  for (let i=0;i<2;i++) path(2,i?cyan:gold,[[.123,1.723-i*.027,.145,.006],[.155,1.69-i*.027,.086,.005]],1,8,[0,1,0])
  // Nested rescue mitts, luminous wrist seals and asymmetric harness.
  for (const s of [-1,1]) {
    const arm = s<0 ? 3 : 6, elbow = arm+1, hand = arm+2, x = s*.204
    loft(arm,coral,[[1.048,0,0],[1.062,.081,.094],[1.141,.088,.087],[1.21,.082,.084],
      [1.315,.096,.107],[1.359,.094,.1],[1.401,.082,.082],[1.433,.047,.055],[1.44,0,0]],x)
    loft(arm,red,[[1.046,.072,.077],[1.068,.095,.102],[1.103,.091,.095],[1.128,.085,.092]],x)
    loft(arm,ivory,[[1.217,.088,.094],[1.27,.094,.1]],x)
    loft(arm,highlight,[[1.271,.094,.102],[1.28,.095,.103]],x)
    path(1,red,[[s*.105,1.083,.13,.01],[s*.143,1.141,.102,.016],[s*.157,1.181,.065,.01]])
    // Jacket drawstrings.
    path(1,ivory,[[s*.112,1.418,.121,.004],[s*.1,1.387,.135,.004],[s*.084,1.307,.17,.004]])
    oval(1,ink,s*.084,1.304,.17,.006,.013,.005)
    loft(elbow,ink,[[.8,.047,.048],[.872,.063,.064],[1,.074,.079],[1.06,.08,.08],[1.126,0,0]],x)
    loft(elbow,slate,[[.911,.068,.07],[.993,.08,.082],[1.009,.078,.082]],x)
    for (const [y,r,dye] of [[.85,.075,navy],[.863,.08,cyan],[.89,.079,ink],[.911,.08,cyan],[.943,.081,ink]]) {
      loft(elbow,dye,[[y-.012,r-.01,r-.01],[y-.01,r,r],[y+.008,r,r],[y+.012,r-.006,r-.006]],x)
    }
    oval(elbow,ivory,x+s*.078,.887,0,.009,.021,.022)
    oval(elbow,cyan,x+s*.085,.887,0,.008,.015,.017)
    loft(s<0 ? 20 : 21,cyan,[[.88,.112,.112],[.886,.122,.122],[.89,.122,.122],
      [.896,.112,.112],[.88,.112,.112]],x,0,32)
    oval(hand,navy,x,.786,0,.044,.071,.053)
    oval(hand,ink,x-s*.027,.774,.042,.024,.044,.017)
    oval(hand,coral,x+s*.039,.787,.001,.006,.029,.033)
    for (let k=0;k<4;k++) {
      const dz = .034-k*.021
      const length = [.043,.047,.045,.036][k]
      path(hand,ink,[[x,.762,dz,.016],[x,.741,dz,.014],[x-s*.007,.75-length,dz,.013],
        [x-s*.024,.744-length,dz,.01],[x-s*.032,.744-length,dz,.001]])
    }
    // Long tapered dive suit and high-top trainers. Knees remain covered in full stride.
    const hip = s<0 ? 9 : 12, knee = hip+1, boot = hip+2, tx = s*.099
    loft(hip,navy,[[.466,0,0],[.477,.051,.056,.014],[.512,.062,.066,.014],[.6,.068,.069,.01],
      [.76,.088,.098],[.855,.095,.11,-.006],[.913,.094,.115,-.004],[.96,.07,.092],[.997,0,0]],tx)
    path(hip,slate,[[tx+s*.074,.918,-.052,.014],[tx+s*.074,.755,-.045,.017],[tx+s*.055,.622,-.038,.013],[tx+s*.045,.55,-.036,0]])
    loft(hip,ink,[[.707,.088,.099],[.749,.092,.102]],tx)
    if (s>0) {
      // Water-resistant hip pouch with a split flap and a quick-release tab.
      loft(hip,ink,[[.723,.054,.068],[.844,.056,.074],[.861,0,0]],tx+.093,-.035,10)
      loft(hip,slate,[[.782,.057,.076],[.852,.057,.077]],tx+.093,-.035,10)
      oval(hip,gold,tx+.089,.79,-.105,.014,.028,.006)
    }
    loft(knee,ink,[[.105,.049,.057],[.204,.046,.054],[.361,.065,.078,-.01],[.445,.061,.072,.003],
      [.509,.062,.062,.01],[.563,.041,.046,.01],[.584,0,0]],tx)
    loft(knee,slate,[[.288,.063,.077,-.01],[.362,.071,.08,-.01],[.39,.068,.082,-.007]],tx)
    oval(knee,slate,tx,.503,.072,.052,.065,.024)
    loft(knee,coral,[[.247,.064,.073],[.288,.067,.08,-.01]],tx)
    loft(knee,ivory,[[.258,.066,.076,-.004],[.273,.069,.08,-.006]],tx)
    loft(knee,navy,[[.104,.057,.061],[.163,.066,.072],[.23,.06,.067],[.25,.065,.074]],tx)
    loft(boot,sole,[[.004,0,0,.045],[.004,.077,.139,.048],[.036,.079,.144,.048],[.059,.082,.139,.044]],tx)
    loft(boot,ivory,[[.03,.08,.143,.048],[.067,.079,.142,.046],[.088,.072,.123,.031],
      [.13,.068,.078,.001],[.166,.064,.072],[.18,.042,.047],[.184,0,0]],tx)
    loft(boot,coral,[[.125,.071,.084,.006],[.153,.076,.085,.006],[.172,.07,.079,.005]],tx)
    oval(boot,ink,tx,.093,-.073,.047,.039,.018)
    oval(boot,cyan,tx,.105,-.089,.027,.008,.003)
    for (let k=0;k<3;k++) {
      const y = .098 + .014*k, z = .127 - .016*k
      path(boot,navy,[[tx-.043,y-.01,z-.022,.003],[tx,y,z,.005],[tx+.043,y-.01,z-.022,.003]])
    }
  }

  // Two articulated pennants flow from the left shoulder. The join is skinned
  // to both bones, so it remains closed when the pennant turns back on itself.
  for (let i=0;i<2;i++) {
    const j = 15+i*2
    const rgb = i ? coral : red
    const [,,y,z] = pivots[j+1]
    const x = pivots[j+1][1]
    const dx = i ? -.038 : -.132
    const dz = i ? -.31 : -.386
    const dy = i ? -.191 : -.286
    const widths = [.029,.046,.054,.062,.059,.055,.052,.045,.036,.025,.002]
    for (let k=0;k<widths.length;k++) {
      const u = (k-4)/6, r=widths[k]
      const px = u<0 ? x+(x+.174)*u*1.5 : x+dx*u
      const py = u<0 ? y+(y-1.44)*u*1.5 : y+dy*u
      const pz = u<0 ? z+(z+.088)*u*1.5 : z+dz*u
      const colour = k===7 ? ivory : k>7 ? highlight : rgb
      for (let h=0;h<8;h++) {
        const a = h*TAU/8, w = Math.sin(a)*r, v = Math.cos(a)*.005
        vertex([j,j+1,Math.min(1,Math.max(0,.5+u*2.7))],colour,
          px-w,py+w*.46-v,pz+v-w*.13)
      }
      if (k) connect(8)
    }
  }

  const data = new VertexData(), normals: number[] = []
  VertexData.ComputeNormals(pos,indices,normals)
  data.positions=pos
  data.indices=indices
  data.normals=normals
  data.colors=colors
  data.matricesIndices=bones
  data.matricesWeights=weights
  return data
}

function cel(scene: Scene) {
  const material = new ShaderMaterial('Marine • cel', scene, {
    vertexSource: `
      precision highp float;
      attribute vec3 position, normal;
      attribute vec4 color;
      uniform mat4 world, viewProjection;
      varying vec3 vNormal, vPosition;
      varying vec4 vColor;
      #include<bonesDeclaration>
      void main() {
        mat4 finalWorld = world;
        #include<bonesVertex>
        vec4 p = finalWorld * vec4(position,1.);
        gl_Position = viewProjection * p;
        vPosition = p.xyz;
        vNormal = mat3(finalWorld) * normal;
        vColor = color;
      }
    `,
    fragmentSource: `
      precision highp float;
      varying vec3 vNormal, vPosition;
      varying vec4 vColor;
      uniform vec3 eye, aura;
      uniform float pulse;
      void main() {
        vec3 n=normalize(vNormal), v=normalize(eye-vPosition);
        vec3 key=normalize(vec3(-.72,.59,.39));
        float strength=dot(n,key);
        float edge=1.-abs(dot(n,v));
        float lit=smoothstep(-.17,-.05,strength);
        vec3 dye=vColor.rgb;
        vec3 light=mix(vec3(.75,.68,.78),vec3(1.,.98,.97),lit);
        light += smoothstep(.55,.65,strength)*vec3(.11,.085,.06);
        light += max(0., n.y)*vec3(.04,.12,.17);
        if (vColor.a>2.5) light=mix(light,vec3(1.,.94,.97),.62);
        vec3 tint=dye*light;
        vec3 rim=mix(vec3(.1,.43,.58),vec3(1.,.53,.20),smoothstep(.0,.52,strength));
        tint += rim * smoothstep(.53,.73,edge)*.6;
        tint *= 1.-.73*smoothstep(.78,.97,edge);
        if(vColor.a>1.5 && vColor.a<2.5) tint=mix(dye,aura+.35,pulse);
        tint += aura*pulse*edge*.73;
        gl_FragColor=vec4(tint,1.);
      }
    `,
  }, { attributes:['position','normal','color'], uniforms:['viewProjection','world','eye','pulse','aura'] })
  material.backFaceCulling=false
  return material
}

function footprint(scene: Scene, root: TransformNode) {
  const shadow = new Mesh('Stand',scene)
  shadow.parent = root
  const mesh = new VertexData(), pos = [0,.013,0], indices: number[] = [], colors = [0,0,0,.64]
  for (let i=0; i<24; i++) {
    pos.push(.42*Math.cos(i*TAU/24),.013,.29*Math.sin(i*TAU/24))
    indices.push(0, i+1, (i+1)%24 + 1)
    colors.push(0,0,0,0)
  }
  mesh.positions = pos
  mesh.indices = indices
  mesh.colors = colors
  mesh.applyToMesh(shadow)
  shadow.hasVertexAlpha = true
  const mat = new StandardMaterial('Stand',scene)
  mat.disableLighting = true
  mat.backFaceCulling=false
  shadow.material = mat
  shadow.isPickable=false
  return mat
}

const clamp = (x: number) => Math.min(1,Math.max(0,x))
// The neutral knee sits 15 mm forward of the ankle and hip.
const femur = Math.hypot(.42,.015), shin = Math.hypot(.41,.015)
const hipAngle = Math.atan2(.015,.42), kneeAngle = hipAngle+Math.atan2(.015,.41)
const charge = {
  push: new Color3(1,.4,.06),
  pull: new Color3(.01,1,.8),
  core: new Color3(.04,.44,1),
  cut: new Color3(1,.09,.75),
  dash: new Color3(.1,.78,1),
}
function ease(t: number) {
  t=clamp(t)
  return t*t*(3-2*t)
}

export function createHero(scene: Scene, partner: boolean) {
  const root = new TransformNode('Hafenwacht',scene)
  const model = new Mesh('Flutläuferin',scene)
  model.parent=root
  outfit(partner).applyToMesh(model)
  model.isPickable=false
  const material=cel(scene)
  model.material=material
  const skeleton=rig(scene)
  model.skeleton=skeleton
  const shadow=footprint(scene, root)
  const b=skeleton.bones
  const pelvis = new Vector3(), ring = new Vector3()
  const lid = new Vector3()
  let phase=0, motion=0, pace=0
  return {
    root,
    update(time:number, dt:number, speed:number, action:Action, age:number) {
      const dead = action==='dead' ? ease(age/.62) : 0
      const jog = clamp(speed/3.2)*(1-dead)
      const dash = action==='dash' ? 1-ease((age-DASH_TICKS/HZ+.07)/.14) : 0
      const hurt = action==='hurt' ? 1-ease(age/.28) : 0
      const push=action==='push', pull=action==='pull', cut=action==='cut', core=action==='core'
      const attack = push || pull || cut || core
      // Centre the fastest part of the gesture on the server's impact tick.
      const delay = attack ? POWERS[action].windup/HZ : 0
      const wind = attack ? ease(age/(delay*.7)) : 0
      const strike = attack ? ease((age-delay*.68)/(.64*delay)) : 0
      const hold = attack ? 1-ease((age-delay-.11)/.24) : 0
      const windup=wind*(1-strike)*hold, impact=strike*hold
      const energy = windup*.36+impact*.77+dash*.42
      const blend=1-Math.exp(-dt*20)
      pace += (Math.min(speed,8)-pace)*blend
      motion += (jog-motion)*blend
      const sprint=clamp((pace-4)/4)
      const frequency=run.pace+.106*pace
      phase=(phase + dt*frequency*motion)%1
      const wave=Math.cos(TAU*phase)*motion
      const breath=Math.sin(time*2.7 + (partner ? 1.2 : 0))
      const gait = motion*(1-dash)
      const dip = .023+.088*gait+.07*windup+.035*impact+.12*dash+.411*dead
      const bounce = -.033*gait*Math.cos(TAU*2*(phase-.08))
      pelvis.set(.014*wave+.022*(1-gait),.93-dip+bounce+.004*breath,0)
      b[0].setPosition(pelvis)
      b[0].setYawPitchRoll(.044*wave,0,-.027*wave)
      const twist = cut ? .85*windup-.83*impact : (core ? -.52*windup+.21*impact : 0)
      const lean = run.lean*motion+.34*dash+.06*impact-.19*hurt+.83*dead+.022*breath
        + (push ? -.185*windup+.24*impact : pull ? .2*windup-.26*impact : 0)
      const idlePose = (1-motion)*(1-impact-windup)
      b[1].setYawPitchRoll(twist-.185*wave+.127*idlePose,lean,.05*wave-.15*hurt-.19*impact*(cut?1:0)+.03*idlePose)
      b[2].setYawPitchRoll(-.56*twist+.135*wave+.038*Math.cos(time*1.25)-.12*idlePose,-.61*lean+.038+.32*dead,.09*windup)
      b[19].setYawPitchRoll(.049*Math.sin(time*4)+.04*wave,.022*breath+.053*bounce+.1*motion,.05*Math.cos(time*3.5))
      const blink=Math.max(dead,hurt,ease(1-Math.abs((time+(partner ? 1 : 0))%3.8-3.6)*11)*(1-impact))
      b[22].setScale(lid.set(1,1-.997*blink,1))
      b[23].setPosition(lid.set(0,.145-.021*blink,.129+.006*blink))
      b[23].setScale(lid.set(1,1-.59*blink,1))
      for (let k=0;k<2;k++) {
        const s=k?1:-1
        const cycle = (phase + k*.5)%1
        const hip=9+3*k, arm=3+3*k
        // Front-to-back sweep has a linear planted interval and a curved recovery.
        // Solve the two-link leg per frame so toe clearance follows the running speed.
        const travel=run.stride*(.94+.06*sprint)
        const support=Math.min(run.support,travel*frequency/Math.max(1,pace))
        const u=clamp(cycle/support)
        const recovery=clamp((cycle-support)/(1-support))
        const lift=Math.sin(recovery*Math.PI)
        const z=travel*(.5-u+ease(recovery))*gait+.093*s*(1-gait)+.25*s*dash-.26*dead+.0044*s*wave
        const y=pelvis.y-.097-.0027*s*wave-lift*run.lift*(1.51+.7*sprint)*gait
        const reach=Math.min(.829,Math.hypot(y,z))
        const angle=Math.acos((reach*reach-femur*femur-shin*shin)/(2*femur*shin))
        const bend=angle-kneeAngle
        const thigh=hipAngle-Math.atan2(z,y)-Math.atan2(shin*Math.sin(angle),femur+shin*Math.cos(angle))
        const stance=s*(.098-.084*gait+.12*impact+.14*dead)
        b[hip].setYawPitchRoll(s*.04,thigh,stance)
        b[hip+1].setYawPitchRoll(0,bend,0)
        b[hip+2].setYawPitchRoll(s*.105,-thigh-bend+lift*.51*gait+2.34*dead,-stance)

        let shoulder = .21+s*wave*run.swing-.05*motion+.022*breath+.13*s*idlePose
        let elbow = -.48-.73*motion-.23*s*wave+.126*s*idlePose
        let spread = .214+.022*breath+.032*motion
        let swing=0
        if (push || pull) {
          const forward = push ? impact : windup
          const drawn = push ? windup : impact
          shoulder += (-1.68-shoulder)*forward+(.44-shoulder)*drawn
          elbow += (-.08-elbow)*forward+(-1.75-elbow)*drawn
          spread += .30*drawn
          swing=s*.18*forward
        }
        if (cut) {
          const amount=impact+windup
          shoulder += (k ? -1.58-shoulder : .6-shoulder)*amount
          elbow += (k ? -.18-elbow : -.52-elbow)*amount
          swing=k ? .48*windup-.62*impact : -.34*impact
          spread += k ? .18*amount : .49*amount
        }
        if (core) {
          shoulder += k ? (-2.85-shoulder)*windup+(-1.7-shoulder)*impact : .2*(windup+impact)
          elbow += k ? -.06*windup+.42*impact : -.35*windup
          spread += k ? .23*windup : .52*(windup+impact)
        }
        shoulder += (.81-shoulder)*dash+.36*hurt
        elbow += (-.1-elbow)*dash
        b[arm].setYawPitchRoll(swing,shoulder-dead,s*spread)
        b[arm+1].setYawPitchRoll(0,elbow,0)
        b[arm+2].setYawPitchRoll(s*.12*impact,push ? -.94*impact : -.32*impact,.12*s*windup)
        const seal = .38+energy*1.28
        b[20+k].setScale(ring.setAll(seal))
        const scarf=15+2*k
        const flutter=Math.sin(time*5.6+k*2)+wave*.57
        b[scarf].setYawPitchRoll(.14*flutter-.08,.21*motion+.18*dash+.07*flutter-.953*dead,-.09+.056*breath)
        b[scarf+1].setYawPitchRoll(.24*Math.sin(time*4.8+k*2),.21*Math.sin(time*6+k)+.23*motion+.18*dash,-.31*wave)
      }
      if(scene.activeCamera) material.setVector3('eye',scene.activeCamera.globalPosition)
      material.setFloat('pulse',energy)
      material.setColor3('aura',charge[attack ? action : 'dash'])
    },
    dispose() {
      root.dispose()
      skeleton.dispose()
      shadow.dispose()
      material.dispose()
    },
  }
}
