import { actorShadow } from './castShadows'
import { isViolet } from './art'
import { lamps } from './city'
import { WALKWAY } from '../shared/level'

// All inputs are hand-painted display colours. Keep a single set of shader
// paths and geometry for both studies. Compile the palette into the shaders.
function tint(amber: number, violet: number) {
  const color = isViolet ? violet : amber
  const channel = (shift: number) => (((color >> shift) & 255) / 255).toFixed(4)
  return `vec3(${channel(16)},${channel(8)},${channel(0)})`
}

export const palette = `
const vec3 fogColor = ${tint(0x503b3c, 0x514f68)};
const vec3 horizon = ${tint(0xb7532e, 0x8e809f)};
const vec3 sunColor = ${tint(0xff9a47, 0xccc6fc)};
const vec3 highLight = ${tint(0xeee0ca, 0xdcdff9)};
const vec3 skylight = ${tint(0xaaa7a6, 0x9996bd)};
const vec3 storm = ${tint(0x292a30, 0x272335)};
const vec3 lampColor = ${tint(0xff9842, 0xffaa61)};
const vec3 sunDir = vec3(-.947,.113,.301);
`

export const grain = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
`

// A band of broken light below the ocean. The waves are on a plane high
// overhead, the storm front and trailing rain shafts on the distant sky.
export const skyColor = `
void main() {
  vec3 d=normalize(pos);
  float h=max(0.,d.y);
  float facing=max(0.,dot(d,normalize(sunDir)));
  float disc=smoothstep(.9988,.9991,facing);
  float glow=pow(facing,22.);
  vec2 p=d.xz*(1.-eye.y/35.)/max(.074,h)+eye.xz/35.;
  vec2 bank=d.xz*vec2(4.,6.) + vec2(h*14.,-.014*t);
  float cloud=noise2(bank)+.4*noise2(bank*2.9)+.15*noise2(bank*9.);
  float veil=smoothstep(.012,.065,h);
  vec3 sky=mix(horizon,storm,smoothstep(.0,.32,h));
  sky+=sunColor*glow*(.21+.24*pow(facing,180.));
  sky=mix(sky,highLight*1.14,disc);
  float edge=h+.104*cloud-.193;
  float shadow=smoothstep(-.012,.003,edge);
  sky=mix(sky,storm*1.1 + .21*skylight*cloud,shadow*.81);
  sky+=highLight*(1.-smoothstep(.0,.011,abs(edge)))*(.10+.46*glow);
  float sheets=noise2(d.xz*23.+vec2(4.*h,.023*t));
  float shaft=smoothstep(.38,.94,sheets)*smoothstep(.0,.14,h);
  sky+=skylight*shaft*(.07+.13*glow);

  // The low edge of the inverted sea has a dark rolling lip and thin foam.
  float bulge=noise2(p*1.31+t*.009);
  float height=h+.088*(bulge-.5)+.028*(cloud-.57);
  float water=smoothstep(.141,.176,height);
  vec2 swell=p*vec2(4.6,2.1)+vec2(.085*t,.31*sin(4.1*p.x+t*.27));
  float wave=noise2(swell)+.38*noise2(swell*3.4-t*.15)+.15*noise2(p*23.+t*.08);
  float crest=1.-smoothstep(.004,.038,abs(wave-.91));
  vec3 ocean=mix(${tint(0x101419, 0x100e1e)},${tint(0x494e50, 0x4c4864)},clamp(wave*.84,0.,1.));
  ocean*=.79+.22*smoothstep(.56,.59,wave);
  ocean+=skylight*(.085*smoothstep(.89,.95,wave)+crest*.25+.055*sheets);
  float lip=1.-smoothstep(.001,.032,abs(height-.167));
  ocean+=highLight*lip*(.06+.23*glow)*smoothstep(.38,.84,wave);
  // Backlit surf runs along the underside of the swell.
  vec2 seam=p*vec2(4.,2.) + vec2(.93*wave+t*.038,.4*bulge);
  float foam=abs(noise2(seam)-.48);
  float line=1.-smoothstep(.005,.032,foam);
  ocean+=highLight*line*smoothstep(.35,.8,wave)*(.13+.21*glow);
  float backlight=pow(facing,64.)*(.46+.54*sheets);
  ocean+=sunColor*.13*backlight;
  sky=mix(sky,ocean,water);
  sky=mix(fogColor,sky,veil)+sunColor*glow*.037;
  float dusk=smoothstep(14.,42.,eye.x)*(1.-smoothstep(80.,111.,eye.x));
  float ash=noise2(bank*1.45+t*.013)*.48+noise2(bank*3.1)*.32+noise2(bank*9.)*.14;
  vec3 smoke=mix(vec3(.12,.078,.099),vec3(.77,.24,.079),clamp(.84-1.42*h+ash*.58,0.,1.));
  smoke*=.48+.85*ash;
  sky=mix(sky,smoke,dusk*.8);
  vec3 moon=normalize(vec3(.94,.39,-.31));
  float disk=length(d-moon);
  sky+=dusk*vec3(1.,.51,.19)*(.35*exp(-disk*7.)+(1.-smoothstep(.056,.059,disk))*(1.-ash*.6));
  sky=mix(sky,sky*vec3(.71,.74,.98)+vec3(.054,.095,.17)*(1.-smoothstep(.0,.63,h)),smoothstep(89.,120.,eye.x));
  sky=mix(sky,vec3(.039,.068,.117)+vec3(.14,.155,.19)*cloud,weather.x*.83);
  sky=mix(sky,vec3(.025,.055,.12)+vec3(.17,.24,.31)*(1.-smoothstep(0.,.54,h))*(.63+.42*cloud),smoothstep(75.,190.,-eye.x));
  gl_FragColor=vec4(sky+weather.y*vec3(.36,.44,.54),1.);
}`

const magicLight = `
uniform vec4 core0, core1, core2, core3, impulse;
uniform vec3 impulseTint;
float pool(vec2 p, vec4 light) {
  if(light.w<=0.) return 0.;
  vec2 delta=(p-light.xy)/light.z;
  float falloff=max(0.,1.-dot(delta,delta));
  return falloff*falloff*light.w;
}
vec3 magic(vec2 p) {
  float core=pool(p,core0)+pool(p,core1)+pool(p,core2)+pool(p,core3);
  return vec3(.034,.32,.4)*min(1.85,core)+impulseTint*pool(p,impulse)*.68;
}
`

// Generate fixed-size expressions so there is no separate per-frame light list.
function atLamps(fn: string) {
  return lamps.map((v) => `${fn}(vec3(${v.map((n) => n.toFixed(3)).join(',')}))`).join(' + ')
}

export const floorColor = `
${magicLight}
${actorShadow}
uniform sampler2D paving;
float reflection(vec3 lamp) {
  vec3 incident=pos-eye;
  vec3 path=lamp-eye;
  // Reflect the lamp below the local ground plane. Extend the broken
  // streak in depth while keeping the reflection narrow across the view.
  path.y=2.*(pos.y-eye.y)-path.y;
  vec2 axis=normalize(path.xz+vec2(.0001));
  float across=abs(dot(incident.xz,vec2(axis.y,-axis.x)));
  float along=abs(incident.y-path.y*dot(incident.xz,axis)/max(.1,length(path.xz)));
  float depth=length(pos.xz-lamp.xz);
  return (1.-smoothstep(1.,6.5,depth))*(1.-smoothstep(.03,1.1,across))*(1.-smoothstep(.0,2.4,along));
}
void main() {
  vec2 p=pos.xz;
  vec3 ray=normalize(pos-eye);
  vec3 c=texture2D(paving,.5+.5*p/extent).rgb;
  float grain=noise2(p*7.);
  float puddle=noise2(p*.75)+.26*grain;
  float ripple=noise2(p*vec2(8.,3.)+t*.13);
  float floodplain=max(smoothstep(${(-WALKWAY.near).toFixed(2)}-.18,${(-WALKWAY.near).toFixed(2)}+.61,-p.y),
    smoothstep(${WALKWAY.ramp - WALKWAY.left}-.25,${WALKWAY.ramp - WALKWAY.left}+.29,-p.x)*smoothstep(${-WALKWAY.far}-.21,${-WALKWAY.far}+.53,-p.y));
  float wet=max(floodplain,smoothstep(.665,.735,puddle))*(1.-.82*smoothstep(.0,.24,pos.y));
  float glint=wet*(.21+.79*ripple);
  float grazing=smoothstep(.48,.98,1.+ray.y);
  vec3 stone=c*${tint(0xbab5af, 0x9b99b6)}*(.78+.29*grain);
  vec3 damp=stone*(.54-.18*floodplain) + skylight*(.05+.19*grazing+.12*floodplain)*ripple;
  stone=mix(stone,damp,wet);
  stone+=skylight*.21*floodplain*smoothstep(.84,.9,ripple);
  float variation=hash(floor(p));
  vec2 centre=fract(p)-.5+.36*vec2(sin(72.*variation),cos(32.*variation));
  float life=fract(.78*t+39.*variation);
  float ring=1.-smoothstep(.002,.021,abs(length(centre)-life*.28));
  stone+=skylight*.33*wet*ring*(1.-life)*(1.-smoothstep(.008,.046,fwidth(p.y)));
  vec2 abyss=p-vec2(-10.,-3.75);
  float r=length(abyss);
  if(r<2.9){
    float a=atan(abyss.y,abyss.x)+.33*t+r*2.7;
    float swirl=noise2(vec2(cos(a),sin(a))*r*1.6+t*.17);
    stone=vec3(.016,.047,.036)+vec3(.18,.61,.32)*pow(swirl,3.)*smoothstep(.2,2.5,r);
  }
  stone+=vec3(.05,.17,.08)*exp(-.15*dot(p-vec2(-10.5,5.3),p-vec2(-10.5,5.3)));
  if(p.x>19.){
    float rock=noise2(p*21.)*.18+noise2(p*3.7)*.4+noise2(p*.83)*.42;
    stone*=.59+.69*rock;
    float lane=abs(p.y);
    float bridge=step(87.,p.x)*step(p.x,104.);
    if(bridge>.5&&lane>16.||bridge>.5&&lane<8.)stone=vec3(.032,.077,.096)+vec3(.14,.28,.31)*pow(ripple,4.);
    if(bridge>.5&&p.y< -8.)stone*=.51;
    if(p.x>104.)stone=mix(stone,stone*vec3(.82,.93,1.14)+vec3(.025,.028,.05)*ripple,.9);
    vec2 shift=vec2(44.,0.)-p;
    stone+=vec3(.024,.31,.4)*exp(-abs(shift.x)*.23)*(.3+glint*1.66)*(1.-smoothstep(1.,10.,lane));
    // Fissures erode into narrow tributaries. The light pools over the wet lip.
    if(p.x<85.){
      float erode=abs(noise2(p*.34+rock*.28)+.12*noise2(p*1.58)-.566);
      float band=abs(p.y-1.66*sin(p.x*.47)-.39*puddle+.81);
      float reach=smoothstep(23.,31.,p.x)*(1.-smoothstep(43.,49.,p.x))+smoothstep(51.,56.,p.x)*(1.-smoothstep(76.,84.,p.x));
      float zone=(1.-smoothstep(.35,4.,band)) * reach;
      float hot=exp(-erode*18.)*zone*(.83+.17*sin(t*2.85+p.x+rock));
      float seam=1.-smoothstep(.012,.036+fwidth(p.x)*.11,erode);
      stone*=1.-.77*zone*smoothstep(.15,.55,rock);
      stone+=vec3(1.,.182,.018)*hot*1.23+vec3(1.,.47,.06)*seam*zone*(.5+rock);
      stone+=vec3(.38,.063,.01)*zone*(.48+glint);
    }
    stone*=1.-.59*step(121.,p.x)*step(p.x,135.)*step(lane,7.);
  }
  if(p.x>101.){
    float gravel=noise2(p*13.9)+.49*noise2(p*35.);
    float yard=smoothstep(103.,115.,p.x)*(1.-step(121.,p.x)*step(p.x,135.)*step(abs(p.y),7.));
    stone=mix(stone,vec3(.162,.129,.117)*gravel+vec3(.07,.08,.105)*ripple,yard*.69);
    stone+=vec3(.11,.12,.17)*smoothstep(6.,29.,length(pos-eye))*yard;
    stone+=vec3(.39,.17,.044)*exp(-abs(p.x-120.)*.63-abs(abs(p.y)-3.36)*.78)*(.21+glint);
  }
  stone*=1.-contactShadow(pos);
  float sun=max(0.,dot(ray.xz,sunDir.xz));
  float reflectionMask=smoothstep(.115,.36,c.r+c.g);
  stone+=sunColor*pow(sun,26.)*(.053+glint*.64)*reflectionMask;
  float windowGleam=${atLamps('reflection')};
  stone+=lampColor*windowGleam*(.046+.83*glint)*${isViolet ? '.69' : '1.'};
  stone+=magic(p)*(.57+.41*glint);
  stone=mix(stone,fogColor,.44*smoothstep(12.,51.,length(pos-eye)));
  gl_FragColor=vec4(stone,1.);
}`

export const paintedSurface = `
${palette}
${grain}
${magicLight}
varying vec3 pos;
varying vec4 tint;
uniform vec3 cameraPosition;
float sconce(vec3 lamp) {
  vec3 delta=(pos-lamp)*vec3(.62,.44,.72);
  float distance2=dot(delta,delta);
  return max(0.,1.-distance2*.24)/(1.+distance2*1.55);
}
void main() {
  vec3 ray=pos-cameraPosition;
  float dist=length(ray);
  float glow=pow(max(0.,dot(normalize(ray),normalize(sunDir))),14.);
  vec3 n=normalize(cross(dFdx(pos),dFdy(pos))+vec3(1.e-10));
  if(dot(n,ray)>0.) n=-n;
  // Strong shape planes, very little specular. Salt runs down the painted
  // steel and catches on the edge of the dry layer above the waterline.
  vec2 sheet=vec2(pos.x+.67*pos.z,pos.y+.21*pos.z*abs(n.y));
  float streaks=noise2(sheet*vec2(10.,1.25));
  float wear=noise2(sheet*3.8)+.39*streaks;
  float dust=hash(floor(sheet*130.));
  float close=1.-smoothstep(12.,42.,dist);
  vec3 dye=tint.rgb*(.945+close*(.16*(wear-.65)+.076*(dust-.5)));
  if((pos.x<105.||pos.z< -32.) && abs(n.y)<.7 && tint.r>(pos.z< -32.?.339:.27) && abs(tint.r-tint.b)<(pos.z< -32.?.299:.145)){
    vec2 block=vec2((pos.x+pos.z)*1.11,pos.y*2.38);
    block.x+=.5*mod(floor(block.y),2.);
    vec2 joint=min(fract(block),1.-fract(block));
    float edge=min(joint.x*2.,joint.y);
    float mortar=smoothstep(.018,.083,edge+.035*(wear-.65));
    dye*=mix(.48,.82+.29*hash(floor(block)),mortar);
    dye+=vec3(.055)*(smoothstep(.06,.085,edge)-smoothstep(.085,.15,edge));
  }
  if(pos.x>105. && pos.y<6.2 && abs(n.y)<.4 && tint.r>tint.g*1.45){
    float fibre=noise2(sheet*vec2(54.,1.5))+.29*noise2(sheet*vec2(88.,3.));
    dye*=.62+.58*fibre;
    dye=mix(dye,vec3(.17,.124,.095),smoothstep(.81,1.14,wear+.32*(1.-smoothstep(.0,1.6,pos.y)))*.57);
  }
  if(pos.z< -32. && abs(n.y)<.74 && tint.a<.5) {
    // Mineral seams in the rock, pale rain streaks under coping and dark damp foundations.
    float strata=noise2(sheet*vec2(1.75,6.4)+streaks*.45);
    float rock=1.-smoothstep(.26,.35,tint.r);
    dye*=.82+.24*strata+.23*rock*(strata-.4)+.11*streaks;
    float soot=1.-smoothstep(.1,2.1,pos.y-.92*wear);
    dye=mix(dye,dye*vec3(.53,.49,.5),.7*soot);
    dye+=vec3(.048,.038,.027)*smoothstep(.83,1.12,wear)*smoothstep(.21,.41,tint.r);
  }
  float rust=smoothstep(.87,1.1,wear)*smoothstep(.12,.33,dye.r);
  dye=mix(dye,vec3(.30,.154,.096),rust*.21*close);
  dye*=.73+.27*smoothstep(-.06,.49,pos.y-.28*streaks);
  dye*=.86+.21*noise2(pos.xz*1.26+pos.y*.43);
  float shade=dot(n,normalize(vec3(-1.45,1.,.5)));
  float lit=smoothstep(-.06,.16,shade);
  vec3 bounce=${tint(0xaba8ab, 0x9693c0)};
  vec3 light=bounce*(.82+.14*n.y)+highLight*(.29*lit+.25*max(shade,0.));
  vec3 c=dye*light;
  c+=magic(pos.xz)*(.18+.43*dye)*(1.-smoothstep(1.8,5.1,pos.y));
  float local=${atLamps('sconce')};
  c+=lampColor*local*(.22+.66*dye)*${isViolet ? '.72' : '1.'};
  if(pos.x>20.){
    float rural=smoothstep(83.,113.,pos.x);
    c*=mix(vec3(.86,.79,.78),vec3(.67,.73,.92),rural);
    c*=.81+.28*noise2(sheet*.81)+.13*streaks;
    vec2 ne=abs(vec2(pos.x-46.,pos.y-5.));
    c+=vec3(.018,.28,.36)*exp(-ne.x*.44-ne.y*.84);
    c+=vec3(.31,.065,.012)*exp(-pos.y*.91)*(1.-rural)*(.3+.7*wear);
    c+=vec3(.43,.201,.054)*exp(-.39*abs(pos.x-120.5)-.59*abs(pos.y-4.)-.49*abs(abs(pos.z)-3.36));
    c*=1.-.48*step(121.,pos.x)*step(pos.x,135.)*step(abs(pos.z),6.82)*step(pos.y,5.9);
  }
  if(tint.a>.5) c=mix(lampColor,highLight,smoothstep(.53,1.,tint.g))*${isViolet ? '.93' : '1.12'}+.09*tint.rgb;
  if(tint.a>1.5)c=vec3(.62,1.,.72);
  if(tint.a>2.5)c=vec3(.28,.92,1.);
  // Silhouettes fade in layers, with a low bank of sea mist under the cranes.
  float height=1.-smoothstep(.8,8.5,pos.y);
  float nearFog=smoothstep(10.,49.,dist)*(.105+.17*height);
  float haze=mix(nearFog,.89,smoothstep(30.,95.,dist));
  vec3 mist=fogColor+sunColor*glow*(.18+.21*height);
  float east=smoothstep(20.,57.,cameraPosition.x);
  float night=smoothstep(78.,111.,cameraPosition.x);
  mist=mix(mist,vec3(.58,.235,.127),east*.69);
  mist=mix(mist,vec3(.235,.267,.364),night);
  haze+=east*(.26+.1*height)*smoothstep(12.,64.,dist);
  float frost=smoothstep(80.,190.,-cameraPosition.x);
  mist=mix(mist,vec3(.16,.245,.35),frost);
  if(tint.a<-.5){
    // Wind-scoured snow, compacted slush and meltwater. Rotate each octave
    // and warp the domain to avoid straight ribbons along the road mask.
    mat2 spin=mat2(.8,.6,-.6,.8);
    vec2 p=pos.xz;
    vec2 warp=vec2(noise2(p*.29),noise2(spin*p*.34+47.))-.5;
    vec2 q=spin*p+warp*1.62;
    float drift=noise2(q*.43);
    float clump=noise2(spin*q*1.36+warp);
    float crust=noise2(q*4.8+clump);
    float grit=noise2(spin*p*17.+crust);
    float rough=(clump-.5)*.49+(crust-.5)*.22+(grit-.5)*.11;
    float traffic=smoothstep(.04,.96,tint.r+.48*(drift-.5)+rough*.53);
    float cover=.64*drift+.36*noise2(p*.157+warp)+rough-.42*traffic+.12*tint.g;
    float powder=smoothstep(.16,.52,cover);
    float thaw=1.-smoothstep(-.04,.17,cover+.07*(crust-.5));
    float wet=thaw*smoothstep(.27,.69,clump+.29*(drift-.5));
    vec3 slush=mix(vec3(.22,.26,.30),vec3(.105,.108,.122),thaw);
    vec3 bank=mix(vec3(.38,.51,.63),vec3(.69,.78,.85),smoothstep(.19,.81,cover));
    float rim=smoothstep(.12,.22,cover)*(1.-smoothstep(.22,.34,cover));
    float fleck=hash(floor(spin*p*123.));
    float detail=1.-smoothstep(8.,26.,dist);
    vec2 slope=vec2(dFdx(cover),dFdy(cover))/max(vec2(.003),vec2(length(dFdx(p)),length(dFdy(p))));
    float relief=clamp(dot(slope,vec2(.08,-.13)),-.12,.12);
    c=mix(slush,bank,powder)*(1.+relief+.31*rough+.15*detail*(fleck-.5));
    c+=vec3(.10,.12,.14)*rim*smoothstep(.42,.78,grit);
    float glint=pow(1.-clamp(-normalize(ray).y,0.,1.),3.);
    c=mix(c,vec3(.074,.112,.156)+vec3(.31,.43,.57)*glint,wet);
    c+=vec3(.26,.39,.5)*wet*smoothstep(.53,.71,crust)*glint;
    c*=1.-.49*tint.g;
    c+=magic(p)*(.34+.51*wet);
  }else if(tint.a<.5)c=mix(c,c*vec3(.63,.91,1.22)+tint.rgb*vec3(.12,.18,.27),frost);
  c=mix(c,mist,min(.98,haze));
  c+=.045*highLight*glow*smoothstep(22.,35.,dist)*max(0.,n.y);
  c+=highLight*glow*smoothstep(16.,62.,dist)*.053;
  gl_FragColor=vec4(c*(1.-.19*weather.x)+weather.y*vec3(.15,.19,.28),1.);
}`

export const valleyFloor = `
${magicLight}
${actorShadow}
uniform sampler2D paving;
void main(){
 vec2 p=pos.xz+vec2(0.,60.);
 float dist=length(pos-eye);
 float rural=smoothstep(82.,113.,p.x);
 float grain=noise2(p*7.);
 float rock=noise2(p*21.)*.18+noise2(p*3.7)*.4+noise2(p*.83)*.42;
 float puddle=noise2(p*.75)+.26*grain;
 float glint=weather.x*smoothstep(.71,.79,puddle)*noise2(p*vec2(7.,2.)+t*.08);
 vec2 uv=(p+vec2(34.,88.))/vec2(214.,110.);
 vec3 stone=texture2D(paving,uv).rgb;
 float lake=step(stone.r*2.15,stone.b);
 // Keep the dry aggregate matte. Rain darkening and moving highlights share the storm uniform.
 float grit=hash(floor(p*121.));
 float asphalt=mix(.63+rock*.59+.12*grit,.35+rock*.98+.21*grit,weather.x);
 stone*=mix(vec3(.86,.78,.76),vec3(.62,.67,.85),rural)*asphalt;
 stone+=vec3(.12,.104,.081)*glint+vec3(.025,.025,.04)*grain;
 stone+=vec3(.024,.29,.45)*exp(-abs(p.x-45.)*.36-abs(p.y)*.25)*(.4+glint+grain);
 stone+=vec3(.065,.19,.23)*lake*noise2(p*vec2(1.3,7.)+t*.27);
 if(lake<.5){
      float erode=abs(noise2(p*.34+rock*.28)+.12*noise2(p*1.58)-.566);
      float band=min(abs(p.y-1.66*sin(p.x*.47)-.39*puddle+.81),min(abs(p.y+31.-2.*sin(p.x*.45)),abs(p.y+65.+1.9*sin(p.x*.31))));
      float reach=(1.-smoothstep(98.,108.,p.x))*(1.-step(48.,p.x)*step(p.x,69.)*step(-21.,p.y))*smoothstep(-10.,4.,p.x);
      float zone=(1.-smoothstep(.35,4.,band)) * reach;
      float hot=exp(-erode*18.)*zone*(.83+.17*sin(t*2.85+p.x+rock));
      float seam=1.-smoothstep(.012,.036+fwidth(p.x)*.11,erode);
      stone*=1.-.77*zone*smoothstep(.15,.55,rock);
      stone+=vec3(1.,.182,.018)*hot*1.23+vec3(1.,.47,.06)*seam*zone*(.5+rock);
      stone+=vec3(.38,.063,.01)*zone*(.48+glint);

 }
 stone*=1.-.61*step(-22.,p.x)*step(p.x,-14.)*step(-55.,p.y)*step(p.y,-9.);
 stone*=1.-.48*step(148.,p.x)*step(p.x,162.)*step(abs(p.y+65.),7.);
 stone+=magic(pos.xz)*(.42+glint*.56);
 stone*=1.-contactShadow(pos);
 vec3 mist=mix(mix(fogColor,vec3(.58,.235,.127),.69*smoothstep(20.,57.,eye.x)),vec3(.235,.267,.364),smoothstep(78.,111.,eye.x));
 float haze=.29*smoothstep(10.,49.,dist)+.68*smoothstep(30.,95.,dist);
 stone=mix(stone,stone*.61+vec3(.16,.23,.32)*smoothstep(.42,.7,puddle)*(.3+glint),weather.x);
 gl_FragColor=vec4(mix(stone,mist*(1.-.28*weather.x),min(.98,haze))+weather.y*vec3(.15,.20,.27),1.);
}`
