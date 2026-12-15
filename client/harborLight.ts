import { actorShadow } from './castShadows'
import { isViolet } from './art'
import { lamps } from './terminal'
import { WALKWAY } from '../shared/level'

// All inputs are hand-painted display colours. Keep a single set of shader
// paths and geometry for both studies. Compile the palette into the shaders.
function tint(amber: number, violet: number) {
  const color = isViolet ? violet : amber
  const channel = (shift: number) => (((color >> shift) & 255) / 255).toFixed(4)
  return `vec3(${channel(16)},${channel(8)},${channel(0)})`
}

export const palette = `
const vec3 fogColor = ${tint(0x736962, 0x746e86)};
const vec3 horizon = ${tint(0xab8161, 0x93869c)};
const vec3 sunColor = ${tint(0xff9a47, 0xccc6fc)};
const vec3 highLight = ${tint(0xffdf9f, 0xdcdff9)};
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
  gl_FragColor=vec4(sky,1.);
}`

export const seaColor = `
void main() {
  vec3 d=normalize(pos-eye);
  vec2 p=pos.xz;
  float facing=max(0.,dot(d,normalize(sunDir)));
  float chop=noise2(p*.61+t*.18);
  float wave=noise2(p*vec2(1.7,.64)+t*.19)+.4*noise2(p*vec2(3.2,1.3)-t*.41);
  float foam=smoothstep(.95,1.12,wave);
  vec3 surface=mix(${tint(0x10161c, 0x121221)},${tint(0x42494b, 0x42405d)},wave*.67);
  surface*=.72+.35*chop;
  surface+=sunColor*pow(facing,19.)*smoothstep(.55,1.02,wave)*.85;
  surface+=skylight*foam*.28;
  float wake=max(abs(p.x)-extent.x,abs(p.y)-extent.y);
  surface+=skylight*.29*(1.-smoothstep(.0,1.3,wake))*smoothstep(.66,.75,wave);
  vec3 mist=fogColor+sunColor*.13*pow(facing,14.);
  gl_FragColor=vec4(mix(mist,surface,smoothstep(.0,.107,-d.y)),1.);
}`

// Explicit pools keep magic local. Each vec4 contains X/Z, radius and
// strength. The same uniforms are shared by the dock and the metalwork.
const magicLight = `
uniform vec4 core0, core1, impulse;
uniform vec3 impulseTint;
float pool(vec2 p, vec4 light) {
  if(light.w<=0.) return 0.;
  vec2 delta=(p-light.xy)/light.z;
  float falloff=max(0.,1.-dot(delta,delta));
  return falloff*falloff*light.w;
}
vec3 magic(vec2 p) {
  float core=pool(p,core0)+pool(p,core1);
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
  float rust=smoothstep(.87,1.1,wear)*smoothstep(.12,.33,dye.r);
  dye=mix(dye,vec3(.30,.154,.096),rust*.55*close);
  dye*=.73+.27*smoothstep(-.06,.49,pos.y-.28*streaks);
  float shade=dot(n,normalize(vec3(-1.45,1.,.5)));
  float lit=smoothstep(-.06,.16,shade);
  vec3 bounce=${tint(0xaba8ab, 0x9693c0)};
  vec3 light=bounce*(.82+.14*n.y)+highLight*(.29*lit+.25*max(shade,0.));
  vec3 c=dye*light;
  c+=magic(pos.xz)*(.18+.43*dye)*(1.-smoothstep(1.8,5.1,pos.y));
  float local=${atLamps('sconce')};
  c+=lampColor*local*(.22+.66*dye)*${isViolet ? '.72' : '1.'};
  if(tint.a>.5) c=mix(lampColor,highLight,smoothstep(.53,1.,tint.g))*${isViolet ? '.93' : '1.12'}+.09*tint.rgb;
  // Silhouettes fade in layers, with a low bank of sea mist under the cranes.
  float height=1.-smoothstep(.8,8.5,pos.y);
  float nearFog=smoothstep(10.,49.,dist)*(.105+.17*height);
  float haze=mix(nearFog,.89,smoothstep(30.,95.,dist));
  vec3 mist=fogColor+sunColor*glow*(.18+.21*height);
  c=mix(c,mist,haze);
  c+=.045*highLight*glow*smoothstep(22.,35.,dist)*max(0.,n.y);
  c+=highLight*glow*smoothstep(16.,62.,dist)*.053;
  gl_FragColor=vec4(c,1.);
}`
