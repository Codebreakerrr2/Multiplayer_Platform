import type { Scenery } from './world'

// Hull coordinates in metres, from bow to stern, up from the waterline and
// across the beam. The list exposes the top decks to the quay.
type V = [number, number, number]
type Station = [number, number]
const ink = 0x171632, plum = 0x362a4e, steel = 0x304967, teal = 0x156074
const sea = 0x199295, ice = 0xa2d7cf, ivory = 0xffebc4, salt = 0xfff9dc
const rust = 0xa34030, vermilion = 0xf4512f, flare = 0xffad48, gold = 0xffdb72
const roll = .47, pitch = .225, yaw = .17
const rc = Math.cos(roll), rs = Math.sin(roll), pc = Math.cos(pitch), ps = Math.sin(pitch)
const yc = Math.cos(yaw), ys = Math.sin(yaw)
function world([u, h, w]: V): V {
  const height = h*rc - w*rs, width = w*rc + h*rs
  const length = u*pc + height*ps
  return [-30.7 + width*yc - length*ys, height*pc - u*ps - .45, -4 + length*yc + width*ys]
}

export function wreck(g: Scenery) {
  const plate = (color: number, vertices: V[], light = 1) => g.face(color, vertices.map(world), light)
  const beam = (a: V, b: V, size: number, paint = steel) => g.beam(world(a), world(b), size, paint)
  function cable(a: V, b: V, sag: number, size = .045, color = ink) {
    let last = a
    for (let i=1; i<=6; i++) {
      const t = i/6
      const next: V = [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])-4*sag*t*(1-t), a[2]+t*(b[2]-a[2])]
      beam(last, next, size, color)
      last = next
    }
  }

  // Join two waterlines, matching their vertices so every panel has its own
  // painted value. Tapering and the hard chines give the bow its shape.
  function skin(a: V[], b: V[], color: number, brightness = 1) {
    for (let i=0; i<a.length; i++) {
      const j = (i+1) % a.length
      const dx = a[j][0]-a[i][0], dz = a[j][2]-a[i][2]
      const tone = .86 + (.16*dx - .18*dz) / Math.max(.001, Math.hypot(dx,dz))
      plate(color, [a[i],a[j],b[j],b[i]], tone*brightness)
    }
  }
  function slab(plan: Station[], y: number, height: number, trim: number, surface: number) {
    const bottom: V[] = plan.map(([u,w]) => [u,y,w])
    const top: V[] = plan.map(([u,w]) => [u,y+height,w])
    skin(bottom,top,trim)
    plate(ink,bottom)
    plate(surface,top)
  }
  function mirrored(side: Station[]): Station[] {
    return [...side, ...side.slice().reverse().map(([u,w]): Station => [u,-w])]
  }
  function ring(u: number, h: number, w: number, r: number, stretch = 1): V[] {
    return Array.from({length: 10}, (_,i) =>
      [u-Math.cos(i*Math.PI/5)*r*stretch,h,w+Math.sin(i*Math.PI/5)*r])
  }

  const stations = mirrored([
    [-14,.09],[-13.2,1.56],[-11.3,3.04],[-9.2,3.83],[-6.3,4.14],
    [3.6,4.14],[8.6,4],[11.3,3.66],[12.35,2.85],
  ])
  const line = (h: number, scale=1, rake=0): V[] => stations.map(([u,w]) =>
    [u + rake*Math.max(0,(-u-8)/6), h, w*scale])
  const deck = line(4.05)
  const belt = line(2.6,.982,.56)
  skin(line(-4,.39,4.6),line(-.35,.86,2.1),rust)
  const lower = line(-.35,.86,2.1), stripe = line(2.82,.991,.48), lip = line(3.84,1,.08)
  skin(lower,belt,teal)
  skin(belt,stripe,vermilion)
  skin(stripe,lip,ivory)
  skin(lip,deck,ink)
  plate(steel,deck)

  // Follow the flared hull instead of using a flat decal for the portholes.
  for (let i=1; i<=5; i++) {
    const side = (t: number, h: number, pad = .026): V => {
      const [a,b] = h < 2.8 ? [lower,belt] : [stripe,lip]
      const y = (h-a[i][1]) / (b[i][1]-a[i][1])
      const at = (j: number) => (1-y)*(a[i][j]*(1-t)+a[i+1][j]*t)+y*(b[i][j]*(1-t)+b[i+1][j]*t)
      return [at(0)-pad*.6,h,at(2)+pad]
    }
    const span = Math.hypot(lip[i+1][0]-lip[i][0],lip[i+1][2]-lip[i][2])
    const count = Math.round(span/1.26)
    for (let n=0; n<count; n++) {
      const t = (n+.5)/count
      const port = (r: number, pad: number) => Array.from({length: 9}, (_,k) => {
        const angle = k*2*Math.PI/9
        return side(t+Math.cos(angle)*r/span,3.33+Math.sin(angle)*r,pad)
      })
      plate(rust,port(.288,.035))
      plate(ink,port(.239,.054))
      plate((n+i)%3 ? teal : gold,port(.164,.072),1.3)
      if ((n+i)%2) {
        const trail = .17/span, drop = .47+((n*13+i)%7)*.21
        plate(rust,[side(t-trail,3.16),side(t+.25*trail,3.19),side(t-trail*.71,2.79)])
        plate(rust,[side(t-.72*trail,2.62),side(t,2.62),side(t-.32*trail,2.6-drop)])
      }
    }
    // Patches, riveted seams and the white fleet number on the bow.
    const seam = .025+.064/span
    plate(0x134057,[side(.025,2.6),side(.025,.25),side(seam,.23),side(seam,2.6)])
    for (let n=0; n<4; n++) {
      const h=2.3-.51*n
      plate(ice,[side(seam,h,.046),side(seam+.056/span,h,.046),side(seam,h-.093,.046)])
    }
    if (i===2) {
      for (const [a,b,c,d] of [[.12,.21,.9,2.18],[.36,.45,.9,2.18],[.21,.36,.9,1.11],
        [.21,.36,1.96,2.18],[.54,.9,1.96,2.18]]) {
        plate(ivory,[side(a,c,.068),side(b,c,.068),side(b,d,.068),side(a,d,.068)])
      }
      plate(ivory,[side(.59,.9,.068),side(.69,.9,.068),side(.9,1.96,.068),side(.8,1.96,.068)])
    }
  }

  // High flared forecastle, fairleads, and a bent rail at the point of impact.
  for (const sign of [-1,1]) {
    const rim: V[] = [[-14.25,4.93,.11*sign],[-13.34,4.85,1.61*sign],[-11.44,4.76,3.11*sign],
      [-9.22,4.67,3.84*sign],[-8,4.07,4*sign]]
    for (let i=1; i<rim.length; i++) {
      const a = rim[i-1], b = rim[i]
      const foot = (v: V): V => [v[0]+.13,4.03,v[2]*.986]
      plate(sea,[foot(a),foot(b),b,a],1.22-.08*i)
      beam(a,b,.12,ivory)
      if (i<4) {
        const c: V = [a[0],a[1]+.54,a[2]]
        beam(a,c,.065,steel)
        if (sign<0 || i!==2) beam(c,[b[0],b[1]+.54,b[2]],.075,ivory)
        else beam(c,[-12.21,4.37,2.8],.084,ivory)
      }
    }
  }
  const jack: V = [-12.55,7.36,-.29]
  beam([-12.9,4,0],jack,.12,ink)
  beam([-13.25,6.74,-.45],[-11.95,6.74,.07],.08,steel)
  // Ragged pennant still hanging from the foremast.
  plate(vermilion,[jack,[-13.43,7.53,-.42],[-13.61,6.87,-.44],[-12.6,6.8,-.25]])
  plate(rust,[[-13.43,7.53,-.42],[-14.28,7.23,-.19],[-13.58,7.09,-.43]])
  plate(vermilion,[[-13.58,7.09,-.43],[-14.12,6.71,-.28],[-13.61,6.87,-.44]])
  cable(jack,[-6.04,10.98,0],1.05)
  cable([-13.1,4.85,1.6],[-11.28,.9,4.6],.44,.095)
  cable([-11.28,.9,4.6],[-10.6,-3.3,5.1],.13,.09)
  for (const sign of [-1,1]) {
    const u=-11.22, w=.98*sign
    plate(ink,ring(u+.28,4.066,w,.43,1.8))
    skin(ring(u,4.07,w,.4),ring(u,4.64,w,.32),ink)
    skin(ring(u,4.64,w,.43),ring(u,4.77,w,.43),rust)
    plate(vermilion,ring(u,4.77,w,.43))
    plate(plum,ring(u,4.79,w,.22))
    beam([u,4.44,w],[-12.74,4.55,sign*1.73],.112,ink)
  }

  // Glazed sections follow each slanted edge of a deck. Missing panes open
  // onto a dark interior, with splinters catching the sky or emergency light.
  function cabin(plan: Station[], y: number, height: number, bridge = false) {
    const ring = (h: number, flare: number): V[] => plan.map(([u,w]) => [u,h,w+Math.sign(w)*flare])
    const sill = ring(y + (bridge ? .43 : .65),0)
    const head = ring(y + height - .21,bridge ? .29 : 0)
    skin(ring(y,0),sill,bridge ? sea : ivory)
    skin(head,ring(y+height,bridge ? .29 : 0),ink)
    for (let i=0; i<sill.length; i++) {
      const j = (i+1) % sill.length
      const a = sill[i], b = sill[j]
      const count = Math.max(1,Math.round(Math.hypot(a[0]-b[0],a[2]-b[2]) / (bridge ? 1.14 : 1.01)))
      function point(t: number, v: number): V {
        const lo = a[2]+t*(b[2]-a[2])
        const hi = head[i][2]+t*(head[j][2]-head[i][2])
        return [a[0]+t*(b[0]-a[0]),a[1]+v*(head[i][1]-a[1]),lo+(hi-lo)*v]
      }
      for (let n=0; n<count; n++) {
        const k = (n*13+i*7+(bridge ? 2 : 5)) % 11
        const pane = (u: number,v: number) => point((u+n)/count,v)
        const jamb = bridge ? .09 : .16
        const lit = k===2 || k===4 || k===6 || k===7 || (bridge && k<5)
        const glass = lit ? (k%3 ? flare : gold) : k===9 ? teal : ink
        plate(bridge ? ice : ivory,[pane(0,0),pane(jamb,0),pane(jamb,1),pane(0,1)])
        const ll=pane(jamb,0), lr=pane(1,0), ur=pane(1,1), ul=pane(jamb,1)
        if (k===0 || k===3 || k===6 || k===9) {
          const chip=pane(k===9 ? .77 : .61,k===3 ? .49 : .12)
          const tooth=pane(k===6 ? .24 : .44,k===3 ? .56 : .69)
          plate(ink,[ll,lr,chip])
          plate(plum,[chip,lr,ur])
          plate(steel,[ul,tooth,ll])
          plate(ink,[tooth,chip,ll])
          plate(glass,[ur,chip,tooth],1.32)
          plate(glass,[ur,tooth,ul],1.09)
          beam(tooth,chip,.036,lit ? ivory : ice)
          beam(chip,ur,.045,lit ? flare : sea)
        } else {
          const a=pane(jamb,.76), b=pane(1,.76)
          plate(glass,[ll,lr,b,a],lit ? 1.38 : 1)
          plate(lit ? vermilion : steel,[a,b,ur,ul])
        }
      }
    }
  }

  // Passenger lounge and the forward wheelhouse with cantilevered wings.
  const lounge = mirrored([[-10.18,1.69],[-8.23,3.2],[3.88,3.2],[4.19,2.84]])
  const promenade = mirrored([[-10.56,1.77],[-8.33,3.6],[4.44,3.6],[4.88,3.02]])
  cabin(lounge,4.05,2.26)
  slab(promenade,6.31,.27,ivory,teal)
  const bridge = mirrored([[-8.68,1.35],[-7.76,3.18],[-3.97,3.18],[-3.12,2.06]])
  cabin(bridge,6.58,2.12,true)
  const visor = mirrored([[-9.16,1.52],[-7.93,3.84],[-3.71,3.84],[-2.78,2.28]])
  slab(visor,8.7,.26,ivory,sea)
  // Salt-stained roof panels, radar dome and the mast's long contact shadow.
  plate(teal,[[-7.92,8.97,-3.65],[-5.21,8.97,-3.65],[-4.34,8.97,3.67],[-7.92,8.97,3.67]])
  plate(steel,[[-6.65,8.99,-1.08],[-5.95,8.99,-1.14],[-4.1,8.99,2.22],[-4.67,8.99,2.19]])
  for (const w of [-2.84,-1.43,0,1.43,2.84]) {
    beam([-7.91,8.99,w],[-3.51,8.99,w],.049,teal)
  }
  const dome = (h: number,r: number) => ring(-4.42,h,1.54,r)
  plate(teal,ring(-4.17,8.987,1.54,.8,1.24))
  skin(dome(8.96,.68),dome(9.26,.59),ink)
  skin(dome(9.26,.59),dome(9.65,.61),ice)
  skin(dome(9.65,.61),dome(9.99,.39),ivory)
  plate(salt,dome(9.99,.39))
  for (const u of [-7.36,-6.23]) {
    slab([[u,1.83],[u+.83,1.83],[u+.83,2.78],[u,2.78]],9,.125,teal,steel)
    for (let n=0; n<4; n++) beam([u+.09,9.15,1.93+n*.21],[u+.72,9.15,1.93+n*.21],.082,ice)
  }
  // The ruined starboard doorway and torn roof plate below the bridge.
  plate(plum,[[-1.71,4.07,3.24],[-.16,4.07,3.24],[.21,6.32,3.24],[-1.83,6.32,3.24]])
  plate(ink,[[-1.66,4.07,3.26],[-.32,4.07,3.26],[-.14,5.9,3.26],[-1.41,6.27,3.26]])
  plate(vermilion,[[-1.59,4.12,3.28],[-1.31,4.12,3.28],[-1.24,5.49,3.28],[-1.45,5.83,3.28]])
  beam([-1.83,6.33,3.51],[-1.49,5.38,4.12],.16,rust)
  beam([-1.49,5.38,4.12],[-.26,4.35,4.38],.133,ivory)
  plate(steel,[[-1.37,6.33,3.7],[.19,6.34,3.69],[-.48,5.91,4.34]])
  plate(ice,[[-.48,5.91,4.34],[.19,6.34,3.69],[.41,5.18,4.12]])
  cable([-.36,5.95,4.28],[.29,3.31,4.8],1.61,.083)
  // A deep diagonal gash below the boarding gate, with metal peeled outward.
  plate(ink,[[-.92,4.12,4.27],[.67,4.12,4.23],[-.04,3.24,4.21],[-.38,3.01,4.22]])
  plate(ink,[[-.53,3.49,4.21],[-.1,3.37,4.22],[-.88,2.21,4.18],[-1.03,2.52,4.18]])
  plate(plum,[[-1.03,2.53,4.17],[-.32,2.26,4.19],[-1.49,.28,4.05]])
  plate(rust,[[-1.74,2.41,4.16],[-1,2.57,4.17],[-1.12,1.34,4.47]])
  plate(teal,[[-1.74,2.41,4.16],[-1.12,1.34,4.47],[-1.88,1.91,4.13]])
  plate(ice,[[-.1,3.38,4.23],[.69,4.13,4.22],[.87,3.42,4.94]])
  beam([-.03,3.26,4.29],[.52,3.13,4.58],.117,rust)
  beam([.52,3.13,4.58],[.71,2.64,4.79],.087,ice)
  for (const sign of [1,-1]) {
    beam([-8.28,6.42,3.63*sign],[4.4,6.42,3.63*sign],.066,vermilion)
    beam([-7.96,8.99,3.8*sign],[-3.72,8.99,3.8*sign],.082,salt)
    for (let i=0; i<10; i++) {
      const u=-8+i*1.28
      if (i!==7) beam([u,4,3.83*sign],[u,4.9,3.83*sign],.076,ivory)
      if (i%2===0) beam([u,4.05,3.81*sign],[u+.25,6.32,3.49*sign],.166,ivory)
    }
    for (const height of [4.51,4.89]) {
      beam([-8,height,3.83*sign],[-.31,height,3.83*sign],.069,ice)
      beam([-.31,height,3.83*sign],[.79,height-.35,4.32*sign],.069,steel)
      beam([1.62,height-.19,4.17*sign],[3.57,height,3.83*sign],.069,ivory)
    }
    for (let u=-2.64; u<4.2; u+=1.36) beam([u,6.58,3.46*sign],[u,7.33,3.46*sign],.058,steel)
    beam([-2.64,7.33,3.46*sign],[4.2,7.33,3.46*sign],.076,salt)
  }

  // Canted oval stack, striped funnel livery and soot-black exhaust throats.
  plate(steel,ring(1.11,6.59,.48,1.61,1.39))
  const stack = (h: number, scale = 1): V[] => Array.from({length: 12}, (_,i) => {
    const theta=i*Math.PI/6
    return [.61+.26*(h-6.58)-Math.cos(theta)*1.59*scale,h,Math.sin(theta)*1.18*scale]
  })
  skin(stack(6.57,1.15),stack(7.23),plum)
  skin(stack(7.23),stack(8.97),vermilion)
  skin(stack(8.97),stack(9.86),ivory)
  skin(stack(9.86),stack(10.17),vermilion)
  skin(stack(10.17,1.06),stack(10.92,1.06),ink)
  // A scalloped soot line and two heat-blued plates below the damaged lip.
  const soot=stack(10.19,1.031), stains=stack(9.39,1.054)
  for (const i of [1,3,4]) {
    plate(plum,[soot[i],soot[i+1],stains[i]],i===3 ? 1 : .72)
  }
  beam([.22,10.72,.52],[1.36,10.97,1.41],.108,rust)
  beam([1.36,10.97,1.41],[2.52,10.81,1.29],.122,ink)
  plate(steel,stack(10.92,1.06))
  plate(ink,stack(10.95,.93))
  for (const u of [.86,1.87]) {
    const vent = (h: number): V[] => Array.from({length: 8},(_,i) =>
      [u+Math.cos(i*Math.PI/4)*.43,h,Math.sin(i*Math.PI/4)*.48])
    const top=11.47+u*.16
    skin(vent(10.94),vent(top),plum)
    plate(ink,vent(top))
  }
  // The white split wave is the carrier's original insignia.
  for (const s of [1,-1]) {
    const logo = (u: number,h: number): V => [u,h,s*1.21]
    plate(salt,[logo(.34,7.77),logo(.87,8.48),logo(1.34,8.48),logo(.81,7.77)])
    plate(salt,[logo(.95,7.77),logo(1.49,8.48),logo(1.96,8.48),logo(1.42,7.77)])
  }

  // Mast broken at the second cross-tree. The upper spar hangs from a stay.
  const elbow: V = [-6.04,10.98,0], tip: V = [-9.36,9.89,2.77]
  beam([-6.45,8.96,-.72],elbow,.24,ivory)
  beam([-5.61,8.96,.72],elbow,.23,ice)
  beam([-6.22,8.96,0],[-6.04,11.38,.05],.22,steel)
  beam([-6.04,10.75,-1.84],[-6.04,10.75,1.84],.16,ink)
  beam([-6.04,10.83,-1.72],[-6.04,10.83,1.72],.074,ivory)
  beam([-6.04,10.75,-1.83],[-6.04,11.71,-1.83],.063,steel)
  beam([-6.04,10.75,1.71],[-6.04,11.2,1.71],.071,steel)
  beam([-6.04,10.98,.11],[-7.62,10.46,1.44],.19,vermilion)
  beam([-7.62,10.46,1.44],tip,.14,ivory)
  beam(tip,[-9.59,9.82,2.92],.17,gold)
  beam([-7.19,10.71,-.34],[-8.26,10.21,2.94],.1,plum)
  cable([-6.04,11.66,-1.83],[.27,9.67,-.38],.55)
  cable([-6.04,11.12,1.71],tip,.54,.04)
  cable(tip,[-10.39,6.54,1.77],.51)
  for (const u of [-4.3,-4.08,-3.85]) beam([u,8.97,-1.91],[u,10.2-.53*(u+4.3),-1.91],.062,ink)
  plate(vermilion,[[-7.85,10.42,1.69],[-8.47,10.03,2.69],[-8.76,9.22,2.46],[-8.12,9.54,1.51]])
  plate(rust,[[-8.12,9.54,1.51],[-8.76,9.22,2.46],[-9.35,8.99,2.22],[-8.62,9.12,1.46]])

  // Stern torn open between frames. Bright torn edges and a dark recess
  // separate the splintered exterior panels from exposed internal structure.
  slab(mirrored([[4.19,2.68],[10.49,2.68],[11.52,1.9]]),4.05,.26,plum,ink)
  for (const sign of [-1,1]) {
    const frame = (u: number, h: number, bend=0): V => [u,h,(3.12+bend)*sign]
    beam(frame(4.09,4.14),frame(5.47,6.66,-.48),.24,steel)
    beam(frame(4.45,6.49),frame(6.42,6.28,-.38),.22,ivory)
    beam(frame(6.42,6.28,-.38),frame(7.36,5.05,.54),.22,rust)
    beam(frame(6.83,4.25),frame(7.13,5.74,-.45),.23,steel)
    beam(frame(7.55,4.1),frame(8.89,6.87,1.24),.135,vermilion)
    beam(frame(9.11,4.12),frame(10.17,5.9,-1.11),.18,ink)
    beam(frame(9.12,4.05),frame(10.27,5.71,.51),.21,ice)
    plate(ice,[frame(4,4.07),frame(5.56,4.19),frame(6.83,4.96,.51),frame(4.52,5.19)])
    plate(steel,[frame(4.19,6.23),frame(6.65,5.55,-.34),frame(5.34,6.49)])
    plate(ivory,[frame(7.09,4.09),frame(9.55,4.21),frame(8.46,5.99,.91)])
    plate(steel,[frame(7.09,4.09),frame(8.46,5.99,.91),frame(7.37,5.04,.43)])
    plate(rust,[frame(8.46,5.99,.91),frame(9.54,4.14),frame(10.39,5.65,-.42)])
    plate(teal,[frame(9.49,4.16),frame(11.13,4.06,-.34),frame(10.39,5.65,-.42)])
  }
  beam([8.89,6.87,-4.36],[9.69,5.98,.59],.19,teal)
  plate(steel,[[5.19,6.46,-3.19],[8.93,6.87,-4.33],[8.54,5.98,-1.91],[6.26,5.41,-.09]])
  plate(teal,[[8.93,6.87,-4.33],[9.96,5.26,-3.17],[9.69,5.98,.59],[8.54,5.98,-1.91]])
  cable([9.11,6.8,-4.23],[1.41,10.8,-1.07],1.53,.074)
  cable([9.69,5.98,.59],[11.98,4.09,2.6],1.87,.083)
  beam([4.1,4.52,-2.61],[4.63,7.48,-3.49],.24,rust)
  beam([4.63,7.48,-3.49],[5.16,8.03,-4.48],.17,steel)
  cable([5.16,8.03,-4.48],[6.26,5.41,-.09],1.12,.071,rust)

  // A lifeboat torn from one davit, still tethered at its bow.
  function lifeboat(h: number, scale: number): V[] {
    return mirrored([[-2.08,.12],[-1.42,.58],[1.37,.58],[1.95,.35]])
      .map(([u,w]) => [2.83+u*scale,4.49+h-.34*u*scale,4.88+w*scale])
  }
  skin(lifeboat(-.68,.64),lifeboat(-.14,1),rust)
  skin(lifeboat(-.14,1),lifeboat(.23,1.06),vermilion,1.23)
  skin(lifeboat(.23,1.06),lifeboat(.37,1),ivory)
  plate(ink,lifeboat(.37,1))
  for (const u of [-1,0,1]) beam([2.83+u,4.86-.34*u,4.31],[2.83+u,4.86-.34*u,5.45],.17,ivory)
  beam([.95,6.55,3.33],[.95,7.57,4.39],.18,steel)
  beam([.95,7.57,4.39],[.95,7.57,4.93],.17,ice)
  beam([.95,7.57,4.9],[1.23,5.36,4.9],.056,ink)
  cable([3.56,6.58,3.48],[4.39,4.21,5.05],.71,.062)
}
