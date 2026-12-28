// Everything on the mountain that is neither open snow nor a tree: kickers, the crevasse, rails, rocks, the chairlift,
// the finish, the village, and the small things that give a run its scale.
//
//   Snow works and glacier ice are built per world, because they have to fit the snow to the centimetre.
//   Man-made things are modelled once as prototypes, get baked ambient occlusion, and are merged into one static mesh.
//   Rocks, chairs and people are instanced.
import { dressFinals } from './dress.js';
import { gl, caps, Program, Tex, Mesh, DynBuffer, FRAME_GLSL, bufferSlowly } from './gl.js';
import { atOnce, twin, take } from './slices.js';
import { SHADE_GLSL, SHADOW_FS, shared } from './shading.js';
import { DEPTH_GLSL } from './post.js';
import { rng, clamp, lerp, sat, smooth, sign, add, sub, mul, mad, mix3, dot, dist, norm, cross, TAU, DEG } from './math.js';
import { Noise } from './noise.js';
import { MAP_W, MAP_H, X0, D0 } from './course.js';

const { min, max, abs, sqrt, floor, ceil, round, sin, cos, hypot, PI } = Math;

// ==== shading shared by every prop ===================================================================
const LIT_GLSL = `
uniform sampler2D uCourseM;
vec3 gDx, gDy; // screen derivatives of the world position, set first thing in main so that branches can read textures
float sat1(float x){ return clamp(x,0.0,1.0); }
// The mountain shadows itself through a baked map, not the cascades. Up in the air, look up where this point's own
// shadow would land: if that spot is sunlit, so are we. h = metres above the snow. Returns sun past the mountain,
// sun through the trees, and how much sky the ground sees.
vec3 hillShade(vec2 xz, float h){
  vec3 L = uSunDir.xyz; float c = max(length(L.xz),0.05);
  xz -= L.xz/c*(h/(L.y/c+0.24));
  vec4 m = textureLod(uCourseM, vec2(xz.x-(${X0}.0)+0.5, -xz.y-(${D0}.0)+0.5)/vec2(${MAP_W}.0,${MAP_H}.0), 0.0);
  return m.xwy;
}
float sunAt(vec3 wp, vec3 n, vec3 hill){ return hill.x*min(sunShadow(wp,n), mix(1.0,hill.y,shadowFade(wp))); }
// The same wind-shaped relief the open snow has (terrain.js), so banked snow runs into it without a join.
vec2 snowRelief(vec3 wp, float dist, float powder){
  const vec2 WD = vec2(0.857,0.515); const mat2 W = mat2(WD.x,-WD.y,WD.y,WD.x); vec2 q = W*wp.xz, a = W*gDx.xz, b = W*gDy.xz;
  vec2 s2 = textureGrad(uSnowTex,q/11.3+0.4,a/11.3,b/11.3).xy*2.0-1.0, s3 = textureGrad(uSnowTex,q/2.3+0.7,a/2.3,b/2.3).xy*2.0-1.0;
  vec2 d = s2*0.22*exp(-dist/190.0)*(0.12+0.88*powder) + s3*0.11*exp(-dist/30.0);
  return d.x*WD+d.y*vec2(-WD.y,WD.x);
}
vec3 tiltN(vec3 n, vec2 d){ return normalize(vec3(n.x+d.x,n.y,n.z+d.y)); }
`;

// ==== snow works: kickers, dye, banked snow ==========================================================
// aUV means something else for each kind of surface:
//   0 deck    metres right of the centreline, metres from the foot, metres to the lip, metres to the edge
//   1 side    metres along, height over the ground, depth below the top edge, height of the wall
//   2 back    metres across, height over the ground, depth below the lip, height of the wall
//   3, 5      banked natural snow; 5 thins out towards its rim, x = 0..1 on the way there
//   4 marks   as the deck, but a strip of dye lying on the run: y = across the strip -1..1, z = along, w = length
// Three kilometres from the origin, floats are good to a millimetre or so, and every vertex would round its own way. Projecting from the eye
// makes them all round alike, so a sticker 4 mm off its board stays in front of it.
const CLIP_GLSL = `
vec4 clip(vec3 p){ return uViewProj*vec4(p-uCam.xyz,0.0)+uViewProj*vec4(uCam.xyz,1.0); }`;
const SNOW_VS = FRAME_GLSL + CLIP_GLSL + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aUV; layout(location=3) in vec4 aKind;
out vec3 vP, vN; out vec4 vUV; out float vAO; flat out vec4 vK;
void main(){ vP=aPos; vN=aNrm.xyz; vAO=aNrm.w; vUV=aUV; vK=aKind; gl_Position=clip(aPos); }`;

const SNOW_FS = FRAME_GLSL + SHADE_GLSL + LIT_GLSL + `
in vec3 vP, vN; in vec4 vUV; in float vAO; flat in vec4 vK; out vec4 oC;
uniform sampler2D uTrailTex, uRockTex;
float trailH(vec2 xz){ vec4 t=textureLod(uTrailTex,xz*uTrailWin.w,0.0); return t.g*0.085-t.r*0.17; }
// Spray dye soaks in: it filters the light on its way through the snow.
vec3 dyed(vec3 c, float a, int tone){ vec3 k = tone==1 ? vec3(0.16,3.3,0.95) : vec3(3.4,1.15,0.10); return c*exp(-k*a); }
float spray(float d, float w, float n){ return smoothstep(w*1.6,w*0.35,abs(d)+(n-0.5)*w*1.1); }

void main(){
  gDx=dFdx(vP); gDy=dFdy(vP);
  vec3 toCam=uCam.xyz-vP; float dist=length(toCam); vec3 V=toCam/dist, L=uSunDir.xyz, Ng=normalize(vN), N=Ng;
  int kind=int(vK.x+0.5), tone=int(vK.y+0.5); float ao=vAO, dye=0.0, tint=1.0; int dt=tone==0?0:1; float cov=1.0;
  vec4 n1=texture(uNoiseTex,vP.xz/7.0), n2=texture(uNoiseTex,vP.zx/0.9+0.3);
  float trailSh=1.0;

  if (kind==0 || kind==4) {
    float u=vUV.x, px=fwidth(u); vec2 det=vec2(0.0);
    float lip = kind==0 ? vUV.z : 9.0, side = kind==0 ? vUV.w : 9.0;
    // Corduroy from the groomer, hand-raked smooth over the last metre before the lip.
    float raked=smoothstep(1.35,0.95,lip+(n1.r-0.5)*0.35);
    float cord=(1.0-smoothstep(0.16,0.42,px/0.13))*(1.0-raked);
    det.x+=cos(u*6.2831853/0.13)*0.42*cord;
    det.y+=cos(vUV.z*6.2831853/0.045+(n1.g-0.5)*3.0)*0.16*raked*(1.0-smoothstep(0.2,0.45,fwidth(vUV.z)/0.045))*step(kind==0?0.0:9.0,1.0);
    det+=snowRelief(vP,dist,0.05)*0.8;
    if (kind==0) {
      // Everyone lines up for the middle of the lip, so that is where the ruts are.
      float hw=vK.z*0.125*0.5, b=hw-side, sb=u-vK.w*0.25+32.0; // |b| from the middle; sb keeps its sign
      float rut=0.0, g=0.0;
      for (int i=0;i<4;i++){ float f=float(i), x0=(hash21(vec2(f,vK.w))-0.5)*min(hw*0.55,2.2)+sin(vUV.y*0.31+f*2.1+vK.w)*0.22*(1.0+vUV.z*0.06), q=(sb-x0)/0.11; float k=exp(-q*q)*(0.55+0.45*hash21(vec2(f,3.0+vK.w))); rut+=k; g+=k*q; }
      float rk=exp(-dist/60.0); det.x+=g*0.55*rk; ao*=1.0-0.16*min(rut,1.3)*rk;
      // Dye: a broad line along the lip, a thinner one down each side, chevrons on the big one.
      float nn=n1.r*0.6+n2.r*0.4, start=smoothstep(0.6,1.6,vUV.y);
      dye=spray(lip-0.17,0.105,nn)*0.95+spray(side-0.20,0.055,nn)*0.72*start;
      if (tone==2) {
        float a=vUV.z-b*0.62, c=abs(fract((a-0.4)/3.2)-0.5)*3.2;            // distance to the nearest chevron stroke
        float ch=smoothstep(0.34,0.20,c+(nn-0.5)*0.20)*smoothstep(hw*0.48,hw*0.48-0.35,b+(nn-0.5)*0.3)*smoothstep(0.9,1.1,a)*smoothstep(10.4,10.0,a);
        if (ch>dye) { dye=ch*0.80; dt=1; } else dt=0;
      }
      dye*=0.80+0.45*n2.b;
    } else {
      float e=smoothstep(1.0,0.55,abs(vUV.y)+(n1.r*0.6+n2.r*0.4-0.5)*0.55), z=min(vUV.z,vUV.w-vUV.z);
      dye=e*smoothstep(0.0,0.22,z+(n2.r-0.5)*0.25)*0.72*(0.75+0.5*n2.b);
    }
    // The rider's own track, shallower than in soft snow.
    vec2 tw=abs(vP.xz-uTrailWin.xy)/uTrailWin.z; float tin=1.0-smoothstep(0.40,0.47,max(tw.x,tw.y));
    if (tin>0.0) { float e=uTrailWin.z/1024.0; vec2 g=vec2(trailH(vP.xz+vec2(e,0.0))-trailH(vP.xz-vec2(e,0.0)),trailH(vP.xz+vec2(0.0,e))-trailH(vP.xz-vec2(0.0,e)))/(2.0*e); det-=g*0.45*tin; ao*=1.0-0.22*smoothstep(0.0,0.9,textureLod(uTrailTex,vP.xz*uTrailWin.w,0.0).r)*tin; }
    N=tiltN(Ng,det);
  } else if (kind==1 || kind==2) {
    vec3 T=normalize(cross(vec3(0.0,1.0,0.0),Ng)), B=cross(Ng,T);
    float fine=exp(-dist/50.0), low=smoothstep(0.03,0.30,vUV.y), h3, seam; vec2 s;
    if (kind==1) { // shovelled: flat chops at all angles, dragged downwards
      vec2 q=vec2(vUV.x+vUV.y*0.30,vUV.y)+vK.w*0.37; vec4 a=texture(uRockTex,q/vec2(4.6,3.9)), b=texture(uRockTex,q/vec2(1.7,2.3)+0.31), d=texture(uSnowTex,vUV.xy/vec2(0.37,3.1)+0.2);
      s=(a.xy*2.0-1.0)*0.66+((b.xy*2.0-1.0)*0.20+vec2(d.x*2.0-1.0,0.0)*0.16)*fine; h3=a.w; seam=(1.0-smoothstep(0.05,0.35,a.z))*0.8;
    } else {      // cut clean with a saw and a flat spade: tall, slightly dished strips
      vec2 q=vUV.xy/vec2(0.25,0.95)+(texture(uNoiseTex,vUV.xy/2.7).rg-0.5)*0.55; float row=floor(q.y); q.x+=hash21(vec2(row,vK.w))*7.0;
      vec2 id=floor(q), f=fract(q)-0.5; h3=hash21(id+19.0+vK.w); s=(vec2(hash21(id+vK.w),hash21(id.yx+vK.w*1.7))-0.5)*vec2(0.62,0.42)+f*vec2(0.55,0.30);
      s*=0.35+0.65*fine; vec2 w2=max(fwidth(q),vec2(0.02)), ed=smoothstep(vec2(0.0),w2*1.4+0.05,0.5-abs(f)); seam=1.0-ed.x*ed.y;
    }
    s*=low; s+=(texture(uSnowTex,vUV.xy/0.9).xy*2.0-1.0)*0.24*fine+(texture(uSnowTex,vUV.xy/vec2(3.1,1.6)+h3).xy*2.0-1.0)*0.14;
    N=normalize(Ng+T*s.x+B*s.y);
    // Packed in lifts, so faint layers run through the cut; crumbs fill the joints.
    float lay=texture(uNoiseTex,vec2(vUV.x*0.02+vK.w*0.13,vUV.y*0.55)).r; tint=0.93+0.10*smoothstep(0.35,0.65,lay)-0.05*h3*fine;
    ao*=1.0-0.20*seam*fine*low;
    float nn=n2.r*0.5+texture(uNoiseTex,vUV.xy/3.0).r*0.5; if (tone==2) dt=0;
    dye=smoothstep(0.19,0.0,vUV.z+(texture(uNoiseTex,vUV.xy*vec2(0.9,0.12)).r-0.5)*0.16)*0.60*smoothstep(0.5,1.2,vUV.w);
  // Thin out only where it is a hand deep at most: further in you would look through the gaps at the shaded ground and the foot of the rock.
  } else { N=tiltN(Ng,snowRelief(vP,dist,0.8)*1.1); if (kind==5) cov=1.0-smoothstep(0.76,1.0,vUV.x+(n1.r-0.5)*0.16+(ign(gl_FragCoord.xy)-0.5)*0.14); }

  vec3 hill=hillShade(vP.xz,0.0);
  float sh=sunAt(vP,Ng,hill)*trailSh; ao*=hill.z*(0.776+0.224*hill.y);
  vec3 col=snowShade(vP,N,V,sh,ao)*tint;
  col=dyed(col,dye,dt);
#ifdef DITHER
  if (cov<0.98 && cov<ign(gl_FragCoord.xy)) discard; // no multisampling there to fade the rim with
#endif
  oC=finish(col,cov);
}`;

// ==== glacier ice ====================================================================================
// aUV: bed number (the ice was laid down in layers), metres below the snow surface, metres outside the lip,
// and the z to look the hill shadow up at.  aKind: 0 wall and lip, 1 icicle, 2 floor; side; -, corduroy phase.
const ICE_FS = FRAME_GLSL + SHADE_GLSL + LIT_GLSL + `
in vec3 vP, vN; in vec4 vUV; in float vAO; flat in vec4 vK; out vec4 oC;
uniform sampler2D uRockTex;
void main(){
  gDx=dFdx(vP); gDy=dFdy(vP);
  vec3 toCam=uCam.xyz-vP; float dist=length(toCam); vec3 V=toCam/dist, L=uSunDir.xyz, Ng=normalize(vN), H=normalize(L+V);
  float h=max(vUV.y,0.0), ao=vAO; int kind=int(vK.x+0.5);
  vec3 hill=hillShade(vec2(vP.x,vUV.w),0.0);
  float sh=sunAt(vP,Ng,hill)*(kind==1?1.0:smoothstep(0.13,0.24,ao));
  vec3 sun=uSunCol.rgb, up=ambient(vec3(0.0,1.0,0.0));

  if (kind==1) { // icicle: clear ice, light piped down from the root
    float fr=pow(1.0-clamp(dot(Ng,V),0.0,1.0),4.0), thru=pow(max(dot(-V,L),0.0),3.0);
    vec3 c=vec3(0.52,0.76,0.86)*(ambient(Ng)*0.55+up*0.62)*ao+vec3(0.42,0.78,0.92)*sun*hill.x*(0.10+0.55*thru*sh+0.22*max(dot(Ng,L),0.0)*sh);
    c+=skyReflect(reflect(-V,Ng))*(0.06+0.80*fr)*ao+sun*sh*min(pow(max(dot(Ng,H),0.0),220.0)*9.0,5.0)+vec3(0.55,0.80,0.92)*lampLight(vP,Ng);
    oC=finish(c,1.0); return;
  }

  // Melt has dished the face into scallops, sharpest where they meet.
  vec3 T=normalize(cross(vec3(0.0,1.0,0.0),Ng)+vec3(1e-4,0.0,0.0)), B=cross(Ng,T);
  vec2 q=vP.xy; float f1=exp(-dist/190.0), f2=exp(-dist/42.0);
  vec4 warp=texture(uNoiseTex,q/19.0), r1=texture(uRockTex,q/vec2(12.0,7.0)), r2=texture(uSnowTex,vec2(q.x/3.4,q.y/1.9)+warp.r*0.6), r3=texture(uRockTex,q/vec2(2.6,1.5)+0.4);
  vec2 s=(r1.xy*2.0-1.0)*0.75*f1+(r2.xy*2.0-1.0)*0.80*f2+(r3.xy*2.0-1.0)*0.42*f2;

  // Beds: clear blue ice and bubbly white ice by turns, a dirty line where a summer melted the surface.
  float bed=vUV.x+(warp.g-0.5)*0.34, fw=fwidth(bed*4.6), tone=0.0, line=0.0, dirt=0.0;
  for (int i=0;i<2;i++){
    float k=i==0?1.7:4.6, b=bed*k, id=floor(b), f=b-id, w=fwidth(b), a=hash21(vec2(id,vK.y+float(i)*7.0)), a1=hash21(vec2(id-1.0,vK.y+float(i)*7.0));
    float t=mix(a1,a,smoothstep(0.0,0.10+w,f)); tone+=mix(0.5,t,1.0-smoothstep(0.4,1.2,w))*(i==0?0.58:0.42);
    float e=(1.0-smoothstep(0.0,0.09+w,f))*(1.0-smoothstep(0.3,0.9,w)); line+=e*(a-0.35); dirt+=e*step(0.72,a)*(i==0?1.0:0.55);
    s.y+=e*(a-0.5)*1.5*f1;
  }
  vec3 Ni=normalize(Ng+T*s.x+B*s.y);
  float cav=mix(1.0,0.45+0.95*r1.z,f1*0.8)*mix(1.0,0.62+0.76*r2.z,f2*0.8)*mix(1.0,0.70+0.6*r3.z,f2*0.7);

  // Ice swallows red within a metre or two, green within ten: turquoise near the light, ink further down.
  float clear=smoothstep(0.26,0.74,tone);
  vec3 body=mix(vec3(0.74,0.87,0.94),vec3(0.20,0.56,0.80),clear);
  body*=exp(-vec3(0.150,0.052,0.021)*h*(0.75+0.6*clear))*(1.0+0.35*clamp(line,-0.5,0.6));
  body=mix(body,body*vec3(0.50,0.44,0.38),min(dirt,1.0)*0.75);
  // Down here daylight comes from one place, the slot overhead.
  vec3 slot=normalize(vec3(0.0,1.0,vK.y>0.5?0.75:-0.75));
  vec3 c=body*(ambient(Ni)*0.30+up*(0.16+1.15*max(dot(Ni,slot),0.0)))*ao*cav;
  // Sun soaks into the snow above and leaks out through the upper wall, whichever way that wall faces.
  float soak=exp(-h*0.40)+0.20*exp(-h*0.13);
  c+=sun*hill.x*mix(vec3(0.30,0.68,0.86),vec3(0.08,0.52,0.82),clear)*soak*cav*(vK.y>0.5?0.25:0.17);
  float nl=max(dot(Ni,L),0.0);
  c+=(body*0.75+vec3(0.20,0.25,0.27)*(1.0-0.6*clear))*sun*nl*sh+(body+0.05)*lampLight(vP,Ni)*1.1;
  // A film of meltwater, in streaks.
  float wet=smoothstep(0.42,0.62,texture(uNoiseTex,vec2(vP.x/3.1,vP.y/37.0)).r), fr=pow(1.0-clamp(dot(Ni,V),0.0,1.0),5.0); vec3 R=reflect(-V,Ni);
  c+=skyReflect(vec3(R.x,abs(R.y),R.z))*(0.02+0.60*fr)*ao*(0.25+0.75*wet)*smoothstep(-0.3,0.2,R.y);
  c+=sun*sh*min(pow(max(dot(Ni,H),0.0),90.0)*0.9,1.2)*(0.15+wet);

  // Firn above, still snow, and snow lying on every shelf.
  float n0=texture(uNoiseTex,vP.xz/5.0).r, fd=h+(tone-0.5)*0.5+(warp.r-0.5)*1.5+(r3.z-0.5)*1.5+(r2.z-0.5)*0.9, firn=1.0-smoothstep(1.82,1.82+max(fwidth(fd),0.07),fd);
  float top=1.0-smoothstep(0.02,0.30,h); firn=max(firn,smoothstep(-0.15,0.25,vUV.z)*top); // the wall is hollowed back past the edge line in places: only what lies on the surface is run
  float sv=Ng.y+(n0-0.5)*0.22+(r3.z-0.45)*0.40+(r2.z-0.5)*0.30-0.68, shelf=smoothstep(0.0,max(fwidth(sv),0.018),sv)*(1.0-smoothstep(9.0,17.0,h)), w=max(firn,shelf*0.96);
  if (w>0.004) {
    float edge=max(smoothstep(0.35,-0.6,vUV.z),1.0-top); // out on the surface it is the run, past the lip it is bare cut firn
    float cord=(1.0-smoothstep(0.16,0.42,fwidth(vP.x)/0.13))*smoothstep(2.1,4.3,vUV.z+(n0-0.5)*2.0);
    vec2 det=snowRelief(vP,dist,1.0-cord)*1.2; det.x+=cos((vP.x/0.13-vK.w/255.0)*6.2831853)*0.42*cord;
    float cut=edge*(1.0-shelf);
    vec3 Ns=normalize(mix(tiltN(Ng,det),normalize(Ng+T*s.x*0.40+B*s.y*0.50),cut));
    vec3 sc=snowShade(vP,Ns,V,sh,mix(ao,ao*mix(1.0,cav,0.5),cut))*mix(1.0,0.86+0.22*tone,cut);
    sc=mix(sc,sc*vec3(0.50,0.84,1.10),edge*smoothstep(0.2,1.8,h)*(1.0-0.8*sh))*(1.0-0.35*min(dirt,1.0)*cut);
    sc=mix(sc,dot(sc,vec3(0.3,0.5,0.2))*vec3(0.22,0.92,1.45)+body*up*ao*0.4,shelf*smoothstep(1.5,7.0,h)*(1.0-sh*0.9));
    sc+=sun*hill.x*vec3(0.22,0.52,0.68)*exp(-h*0.6)*0.12*edge;                // the lip glows a little
    c=mix(c,sc,w);
  }
  c*=mix(1.0,0.22,smoothstep(12.0,23.0,h)); // nobody has seen the bottom
  // The apron thins out into the run (alpha to coverage) instead of ending in a line.
  // Without multisampling it simply ends where it dips under the snow.
  oC=finish(c,1.0-smoothstep(4.7,5.6,vUV.z+(texture(uNoiseTex,vP.xz/3.7).r-0.5)*0.9)); // not before 4.3 m: closer in, the ground under it has begun to drop
}`;

// ==== made things and bare rock: one shader for every material =======================================
const M = { PAINT: 0, STEEL: 1, WOOD: 2, LOGS: 3, STONE: 4, CLOTH: 5, WINDOW: 6, PRINT: 7, SNOW: 8, LAMP: 9, ICE: 10, BARK: 11, RAIL: 13, SHEET: 14, ROCK: 15, CONCRETE: 16, WEAR: 17 };

// Where a vertex goes, shared by the picture and the shadow maps.
//   aNrm.w  cloth: how freely this point hangs, negative on the back sheet. Loose snow on a rock: how thick.
//           Anything else: the radius of a thin tube (1 = 20 cm), which gives way to a line far away, see ROPE_VS.
//   aMat    material, parameter, how much snow settles on it, height over the ground in decimetres (people: colour slot)
const DRESS_GLSL = `
// Jackets, trousers, hats, skin, hair and flags, picked by seed. sRGB.
vec3 dress(float slot, float s){
  float r=fract(s*(slot*7.31+3.7)+slot*0.37);
  if (slot<1.5) { int i=int(r*9.0); return i==0?vec3(0.98,0.72,0.12):i==1?vec3(0.76,0.17,0.13):i==2?vec3(0.13,0.36,0.62):i==3?vec3(0.88,0.42,0.14):i==4?vec3(0.13,0.46,0.27):i==5?vec3(0.80,0.83,0.84):i==6?vec3(0.46,0.15,0.35):i==7?vec3(0.12,0.46,0.50):vec3(0.16,0.18,0.21); }
  if (slot<2.5) { int i=int(r*6.0); return i==0?vec3(0.13,0.14,0.17):i==1?vec3(0.24,0.27,0.31):i==2?vec3(0.42,0.34,0.25):i==3?vec3(0.12,0.18,0.30):i==4?vec3(0.46,0.47,0.45):vec3(0.17,0.24,0.21); }
  if (slot<3.5) { int i=int(r*7.0); return i==0?vec3(0.90,0.89,0.85):i==1?vec3(0.78,0.19,0.15):i==2?vec3(0.13,0.14,0.16):i==3?vec3(0.98,0.74,0.13):i==4?vec3(0.19,0.40,0.62):i==5?vec3(0.52,0.54,0.53):vec3(0.35,0.22,0.16); }
  if (slot<4.5) return mix(vec3(0.90,0.68,0.55),vec3(0.42,0.26,0.18),r*r);
  if (slot<5.5) { int i=int(r*5.0); return i==0?vec3(0.11,0.08,0.07):i==1?vec3(0.24,0.15,0.09):i==2?vec3(0.62,0.46,0.25):i==3?vec3(0.42,0.20,0.10):vec3(0.55,0.54,0.52); }
  if (slot>6.5) { int i=int(r*5.0); return i==0?vec3(0.15,0.17,0.19):i==1?vec3(0.12,0.22,0.34):i==2?vec3(0.55,0.16,0.12):i==3?vec3(0.30,0.33,0.22):vec3(0.80,0.50,0.14); }
  int i=int(r*4.0); return i==0?vec3(1.0,0.76,0.10):i==1?vec3(0.81,0.18,0.14):i==2?vec3(0.95,0.96,0.97):vec3(0.07,0.24,0.19);
}`;
const GIVE_GLSL = `
uniform vec4 uDent[3]; uniform int uDents; // where somebody is in a safety net: x, z, and how far and which way it gives there
// Pushed out as wide as a body, and drawn straight from there to where it holds. tight: what stands away from the net itself is left alone.
vec3 given(vec3 p, float tight){
  vec2 s=vec2(0.0); for (int i=0;i<uDents;i++) { vec2 q=p.xz-uDent[i].xy, g=uDent[i].zw; float a=dot(q,g)/(length(g)+1e-4); s+=g*clamp(1.45-0.45*length(q),0.0,1.0)*exp(-tight*a*a); }
  return vec3(s.x,0.0,s.y); }`;
const PLACE_GLSL = GIVE_GLSL + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=3) in vec4 aMat;
#ifdef INST
layout(location=5) in vec4 iA; layout(location=6) in vec4 iB; // position, yaw; then whatever the kind needs
uniform int uKind;
#endif
vec3 yawed(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s); }
void turnX(inout vec3 p, inout vec3 n, vec3 o, float a){ float c=cos(a), s=sin(a); p-=o; p=vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c)+o; n=vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c); }
void turnZ(inout vec3 p, inout vec3 n, vec3 o, float a){ float c=cos(a), s=sin(a); p-=o; p=vec3(p.x*c-p.y*s,p.x*s+p.y*c,p.z)+o; n=vec3(n.x*c-n.y*s,n.x*s+n.y*c,n.z); }
void place(out vec3 p, out vec3 n, out float h){
  p=aPos; n=aNrm.xyz; h=aMat.w*0.1; float w=aNrm.w; int id=int(aMat.x+0.5);
#ifdef INST
  if (uKind==0) {        // rock: radius, squash, snow, height of the centre over the ground
    vec3 s=iB.x*vec3(1.0,iB.y,1.0); p*=s; n=normalize(n/vec3(1.0,iB.y,1.0)); h=max(p.y+iB.w,0.0);
    if (id==${M.SNOW}) p.y+=w*(0.10+0.20*iB.x)*iB.z*1.3-0.03*iB.x;
  } else if (uKind==1) { // chair: swing, height over the ground, seed
    turnX(p,n,vec3(0.0),iB.x*smoothstep(0.1,-0.6,aPos.y)); h=iB.y+aPos.y;
  } else if (uKind==3) { // house: scale
    p*=iB.xyz; n=normalize(n/iB.xyz);
  } else {               // person: seed, scale, 0 calm .. 1 wild (negative: seated on a chair, swinging), height over the ground
    float t=uCam.w, s=iB.x*61.7, go=max(iB.z,0.0); int part=int(aMat.w/16.0); h=iB.w+aPos.y; bool sit=iB.z<0.0;
    float q1=fract(s*3.1), q2=fract(s*5.3), q3=fract(s*9.1), q4=fract(s*13.7), beat=t*(4.2+q1*2.2)+s*40.0;
    // What this one does with their arms: 0 wave, 1 both up, 2 clap, 3 stand about, 4 film it.
    int act=go<0.2?3:q2<0.36?0:q2<0.62?1:q2<0.84?2:4; bool flag=q3<0.30&&act==0;
    if ((part==6&&(q4>0.32||sit)) || (part==8&&q2>0.6) || (part==9&&!flag) || (part==10&&q1<0.62) || (part==11&&q3<0.45) || (part==12&&(q3>=0.45||q4<0.4))) { p=vec3(0.0,part==9?1.2:1.7,0.0); if (part==6) p.y=1.2; }
    if ((part>=1&&part<=4) || part==9) {
      float side=part<=2?-1.0:1.0, w=sin(beat+side*0.6), ex=0.30+0.25*q3, ez=0.0, sx=0.04, sz=0.12+0.08*q1; // elbow and shoulder: x forward, z out
      if (sit) { ex=1.20; sx=0.36; sz=0.10; }
      else if (act==0) { if (side>0.0) { sz=2.40+0.20*w; ez=0.15+0.42*w; ex=0.10; } else if (q4<0.5) { ex=1.45; sx=0.10; ez=-0.55; } }
      else if (act==1) { sz=2.45+0.22*sin(beat); ez=0.25+0.20*w; ex=0.08; sx=0.15; }
      else if (act==2) { sx=0.62; ex=1.25+0.1*w; sz=0.10; ez=-0.52-0.20*sin(beat*2.1); }
      else if (act==4) { sx=1.02; ex=1.18; sz=0.02; ez=-0.62; }
      else if (q2<0.45) { ex=0.85; sx=-0.22; sz=0.26; ez=-0.55; } // hands in pockets
      else if (q2<0.70) { ex=1.55; sx=0.26; sz=0.12; ez=-1.05; }  // arms folded
      vec3 E=vec3(side*0.237,1.125,0.0), S=vec3(side*0.190,1.400,0.0);
      if (part==2||part==4||part==9) { turnZ(p,n,E,side*ez); turnX(p,n,E,-ex); }
      turnX(p,n,S,-sx); turnZ(p,n,S,side*sz);
    }
    if (part==5||part==8||part>=10) { vec3 o=vec3(0.0,1.5,0.0); float a=0.45*sin(t*0.6+s*7.0)*(sit?0.7:1.0); turnX(p,n,o,0.10*sin(t*0.43+s*3.0)+(sit?0.12:0.0)); p=yawed(p-o,a)+o; n=yawed(n,a); }
    if (!sit) {
      float hop=go*step(0.45,q4)*max(sin(beat*0.62),0.0)*0.13, k=smoothstep(0.05,0.95,aPos.y); // some of them jump
      p.x+=(sin(beat*0.31)*0.030*go+(q1-0.5)*0.07+sin(t*0.45+s)*0.012)*k; p.z+=(q3-0.5)*0.05*k; p.y+=hop+sin(t*1.3+s)*0.003*k;
    }
    p*=iB.y; if (sit) turnX(p,n,vec3(0.0,3.64,0.0),iB.z+1.0);
  }
  n=yawed(n,iA.w); p=yawed(p,iA.w)+iA.xyz; if (uDents>0 && uKind==2) p+=given(iA.xyz,0.0);
#else
  // What stands at a net gives with it: its poles lean over, the boards along it are shoved out. And the people behind it (above) get out of the way.
  if (uDents>0) p+=given(p,3.0)*min(0.4+h,1.0)*smoothstep(3.0,1.6,h);
#endif
  if (id==${M.CLOTH} && w!=0.0) {
    vec3 f=n*sign(w), across=normalize(cross(vec3(0.0,1.0,0.0),f)+vec3(1e-4)); float k=abs(w), a=dot(p,vec3(2.1,1.3,2.6))-uCam.w*6.5, b=dot(p,vec3(-3.7,2.2,4.1))-uCam.w*9.1+1.7;
    p+=f*(sin(a)*0.62+sin(b)*0.38)*0.17*k; n=normalize(n-across*(cos(a)*0.34+cos(b)*0.30)*k*sign(w)-vec3(0.0,cos(a)*0.18*k*sign(w),0.0));
  }
}`;

const SOLID_VS = FRAME_GLSL + CLIP_GLSL + PLACE_GLSL + DRESS_GLSL + `
layout(location=2) in vec4 aCol; layout(location=4) in vec2 aUV;
uniform float uPix; // a pixel, in metres per metre of distance
out vec3 vP, vL, vN; out vec2 vT; out float vH; out vec4 vC; flat out vec4 vM; flat out float vS;
void main(){
  vec3 p,n; float h; place(p,n,h); vL=aPos; vS=0.0;
  float w=aNrm.w*0.2; int id=int(aMat.x+0.5); vC=aCol;
#ifdef INST
  vS=uKind==2?iB.x:uKind==1?iB.z:iB.x*0.77+iA.w+iA.x*0.013; vL=uKind==0?p:aPos; if (uKind==2) { float slot=mod(aMat.w,16.0); if (slot>0.5) vC.rgb=dress(slot,iB.x); }
#else
  vL=p;
#endif
  if (w>0.0 && id!=${M.CLOTH} && id!=${M.SNOW}) { float r=distance(p,uCam.xyz)*uPix;
#ifdef INST
    p+=n*max(r*0.6-w,0.0); // the bars of a chair: no line stands in for what moves, so they stay a pixel wide
#else
    p-=n*w*(1.0-smoothstep(1.2,1.8,w/r)); // gone by the time it is two or three pixels wide, for by then it is a line
#endif
  }
  vP=p; vN=n; vT=aUV; vH=h; vM=aMat; vC.rgb*=vC.rgb*(vC.rgb*0.305306+0.682171)+0.012523; // sRGB to linear
  gl_Position=clip(p); if (id==${M.PRINT}||id==${M.WINDOW}) gl_Position.z-=1.5e-6*gl_Position.w; // stickers and panes win from far away too
}`;

const SOLID_SHADOW_VS = FRAME_GLSL + PLACE_GLSL + `
uniform mat4 uVP; uniform float uTexel;
void main(){ vec3 p,n; float h; place(p,n,h); int id=int(aMat.x+0.5);
#ifdef INST
  if (uKind==0) p-=n*0.04*iB.x; else if (uKind==3) p-=n*0.10; // shadows come from a plainer copy, which has to stay inside the finer one
#endif
  gl_Position=uVP*vec4(p,1.0);
  if (aNrm.w>0.0 && id!=${M.CLOTH} && id!=${M.SNOW} && aNrm.w*0.4<uTexel*0.6) gl_Position=vec4(2.0,2.0,2.0,1.0); } // thinner than a texel: leave it out`;

const SOLID_FS = FRAME_GLSL + SHADE_GLSL + LIT_GLSL + DRESS_GLSL + `
in vec3 vP, vL, vN; in vec2 vT; in float vH; in vec4 vC; flat in vec4 vM; flat in float vS; out vec4 oC;
uniform sampler2D uRockTex, uAtlas;
vec2 gTx, gTy;
vec4 noiseT(vec2 k, vec2 o){ return textureGrad(uNoiseTex,vT*k+o,gTx*k,gTy*k); }
vec4 rockT(vec2 k, vec2 o){ return textureGrad(uRockTex,vT*k+o,gTx*k,gTy*k); }

vec3 light(vec3 alb, float metal, float rough, float ao, vec3 N, vec3 V, float sh){
  vec3 L=uSunDir.xyz, H=normalize(L+V), R=reflect(-V,N); float nl=max(dot(N,L),0.0), nv=clamp(dot(N,V),0.03,1.0), nh=max(dot(N,H),0.0), vh=clamp(dot(V,H),0.0,1.0), a=max(rough*rough,0.02), a2=a*a;
  vec3 F0=mix(vec3(0.04),alb,metal), dif=alb*(1.0-metal);
  vec3 c=dif*(uSunCol.rgb*nl*sh+ambient(N)*ao*mix(vec3(0.80,0.88,1.0),vec3(1.0),ao));
  float q=nh*nh*(a2-1.0)+1.0; // no pi: the sun's strength already has it in
  c+=uSunCol.rgb*sh*min(nl*a2/(q*q)*0.5/max(mix(2.0*nl*nv,nl+nv,a),1e-3),24.0)*(F0+(1.0-F0)*pow(1.0-vh,5.0));
  c+=mix(skyReflect(R),ambient(R),smoothstep(0.12,0.70,rough))*(F0+(max(vec3(1.0-rough),F0)-F0)*pow(1.0-nv,5.0))*ao*sat1(ao*1.6+dot(R,normalize(vN))*0.5);
  return c+(dif+F0*0.25)*lampLight(vP,N);
}

void main(){
  gDx=dFdx(vP); gDy=dFdy(vP); gTx=dFdx(vT); gTy=dFdy(vT);
  int id=int(vM.x+0.5); float par=vM.y/255.0, ao=vC.a, cov=1.0, metal=0.0, rough=par, bare=1.0;
  vec3 toCam=uCam.xyz-vP; float dist=length(toCam); vec3 V=toCam/dist, L=uSunDir.xyz, Ng=normalize(vN), alb=vC.rgb, extra=vec3(0.0);
  vec4 n0=texture(uNoiseTex,vL.xz/2.3+vL.y*0.31+vS), n1=texture(uNoiseTex,vec2(vL.x+vL.z,vL.y)/0.61+vS*1.7);
  vec2 relief=snowRelief(vP,dist,0.8);
  float high=clamp(vH,0.0,60.0); // on a wall seen edge-on it can come out hundreds of metres off, and one such pixel turned the whole house black
  vec3 hill=hillShade(vP.xz,high); ao*=mix(1.0,hill.z*(0.776+0.224*hill.y),exp(-high*0.12));
  float back=id==${M.CLOTH}&&dot(Ng,L)<0.0?1.0:0.0, sh=sunAt(vP,Ng*(1.0-2.0*back),hill), fine=exp(-dist/38.0);
  // Directions along and across the surface pattern.
  float det=gTx.x*gTy.y-gTy.x*gTx.y; vec3 T=(gDx*gTy.y-gDy*gTx.y)*sign(det), B=(gDy*gTx.x-gDx*gTy.x)*sign(det);
  T=dot(T,T)>1e-16?normalize(T-Ng*dot(T,Ng)):vec3(1.0,0.0,0.0); B=dot(B,B)>1e-16?normalize(B-Ng*dot(B,Ng)):vec3(0.0,1.0,0.0); vec3 N=Ng;
  vec2 fw=abs(gTx)+abs(gTy);

  if (id==${M.SNOW}) { oC=finish(snowShade(vP,tiltN(Ng,relief*1.3),V,sh,ao),1.0); return; }
  if (id==${M.LAMP}) { oC=finish(alb*(0.35+(par<0.1?uMood.x*16.0:par*30.0*max(uMood.x*0.55,uMood.y*1.3))),1.0); return; } // floodlights (par near 0) are for the night only

  if (id==${M.PAINT}) { // powder coat, plastic, rubber, skin
    float dirt=smoothstep(0.52,0.75,n0.r)*0.5; alb*=0.90+0.2*n1.g; rough=clamp(par+(n1.r-0.5)*0.16+dirt*0.1,0.05,1.0); alb=mix(alb,alb*0.72+0.02,dirt*0.4);
  } else if (id==${M.STEEL}) { // hot-dip zinc: soft spangle, white rust in the runs
    vec4 r=rockT(vec2(9.0),vec2(0.0)); metal=0.92; rough=clamp(par+(r.a-0.5)*0.22*fine+(n1.g-0.5)*0.14,0.08,1.0); alb*=0.82+0.25*mix(0.5,r.a,fine)+(n0.g-0.5)*0.2;
    float run=smoothstep(0.60,0.80,textureGrad(uNoiseTex,vec2(vL.x+vL.z,vL.y*0.07)*1.3,(gDx.xy+gDx.zy)*vec2(1.3,0.09),(gDy.xy+gDy.zy)*vec2(1.3,0.09)).r); metal-=run*0.35; rough+=run*0.2; alb*=1.0-0.2*run;
  } else if (id==${M.WOOD} || id==${M.LOGS}) { // boards (par = their width / 0.5 m, 0 = one solid beam), or round logs
    bool logs=id==${M.LOGS}; float pw=par>0.004?par*0.5:50.0, v=vT.y/pw, k=floor(v), f=v-k, dv=fw.y/pw, near=1.0-smoothstep(0.25,0.7,dv), r1=hash21(vec2(k,floor(vS*9.0)+3.0)), r2=hash21(vec2(k,7.7));
    vec4 g=noiseT(vec2(0.31,3.9),vec2(r1*7.0,r2)), g2=noiseT(vec2(1.3,27.0),vec2(r2*3.0,r1));
    alb*=mix(1.0,0.74+0.5*r1,near)*(0.66+0.62*g.r)*(1.0-0.35*smoothstep(0.55,0.85,g2.b)*fine);
    alb=mix(alb,dot(alb,vec3(0.33))*vec3(1.12,1.08,1.04)+0.02,smoothstep(0.42,0.70,n0.r)*0.45); // silvered by the weather
    float e=min(f,1.0-f)*pw, seam=(1.0-smoothstep(0.003,0.014+fw.y*0.5,e))*near*step(0.004,par);
    if (logs) { float x=f*2.0-1.0; N=normalize(N*sqrt(max(1.0-x*x*0.86,0.05))+B*x*0.92*near); ao*=mix(1.0,1.0-0.72*pow(abs(x),5.0),near); }
    else { N=normalize(N+B*sign(f-0.5)*(1.0-smoothstep(0.0,0.02,e))*0.5*near*step(0.004,par)+B*(g2.r-0.5)*0.5*fine); ao*=1.0-0.62*seam; }
    rough=0.74; alb*=1.0-0.3*seam;
  } else if (id==${M.STONE} || id==${M.CONCRETE}) {
    vec4 r=rockT(vec2(0.55),vec2(vS)), r3=rockT(vec2(2.1),vec2(0.3));
    if (id==${M.STONE}) { // rubble masonry: big flat stones, pointed with mortar
      vec2 x=vT/vec2(0.52,0.30)+(noiseT(vec2(0.9),vec2(0.0)).rg-0.5)*0.7, i=floor(x), f=x-i, bd=vec2(0.0); float d1=9.0,d2=9.0,idh=0.0;
      for (int a=-1;a<=1;a++) for (int b=-1;b<=1;b++) { vec2 c=vec2(float(a),float(b)), d=c+vec2(hash21(i+c),hash21((i+c).yx+5.3))*0.8+0.1-f; float m=max(abs(d.x),abs(d.y))+0.35*min(abs(d.x),abs(d.y)); if (m<d1){d2=d1;d1=m;bd=d;idh=hash21(i+c+11.0);} else if (m<d2) d2=m; }
      float near=1.0-smoothstep(0.3,1.0,fw.x/0.5), gap=(1.0-smoothstep(0.03,0.13,d2-d1))*near;
      alb=mix(alb*(0.62+0.75*idh)*(0.72+0.6*r.b),alb*0.95+0.06,gap*0.7); N=normalize(N-(T*bd.x+B*bd.y)*(0.25+0.9*gap)*near*0.8+(T*(r.x-0.5)+B*(r.y-0.5))*0.9); ao*=1.0-0.45*gap;
    } else { alb*=0.75+0.3*r.b+0.25*n0.r; N=normalize(N+(T*(r3.x-0.5)+B*(r3.y-0.5))*0.25*fine); }
    rough=0.82;
  } else if (id==${M.CLOTH}) {
    if (par>0.5) { vec4 t=textureGrad(uAtlas,vT,gTx,gTy); alb=t.rgb*t.rgb*(t.rgb*0.305306+0.682171)+t.rgb*0.012523; }
    alb*=0.90+0.2*n1.r; rough=0.72; extra=alb*uSunCol.rgb*sh*max(-dot(Ng,L),0.0)*0.55*ao; if (back>0.5) sh=0.0;
  } else if (id==${M.WINDOW}) { // a small lit room behind the glass
    float k=floor(vT.x), w=par*4.0; vec2 q=vec2(vT.x-k,vT.y); vec3 o=vec3((q.x-0.5)*w,q.y*1.3-0.65,0.0), d=vec3(dot(-V,T),dot(-V,B),max(dot(V,Ng),0.02));
    float t=min(min((sign(d.x)*(0.7+w*0.5)-o.x)/(abs(d.x)>1e-3?d.x:1e-3),((d.y>0.0?1.15:-1.35)-o.y)/(abs(d.y)>1e-3?d.y:1e-3)),2.8/d.z); vec3 h=o+d*t, lp=vec3((hash21(vec2(k,2.0))-0.5)*1.2,0.75,1.6);
    float on=step(hash21(vec2(k,floor(vS*37.0))),0.74), lum=1.0/(1.0+1.4*dot(h-lp,h-lp)), shelf=step(0.55,hash21(floor(vec2(h.x*2.3,h.y*3.1)+k)))*step(2.7,h.z);
    vec3 room=mix(vec3(1.0,0.56,0.24),vec3(1.0,0.72,0.42),hash21(vec2(k,9.0)))*(0.25+2.2*lum)*(1.0-0.45*shelf)*(h.y<-1.3?0.5:1.0)+vec3(1.0,0.8,0.5)*4.0*smoothstep(0.16,0.07,length((o+d*((lp.z-o.z)/d.z)).xy-lp.xy))*step(lp.z/d.z,t);
    float cur=smoothstep(0.23,0.20,min(q.x,1.0-q.x)+0.03*sin(q.y*9.0))*step(0.3,hash21(vec2(k,4.0))), fold=0.7+0.3*sin(q.x*w*46.0); room=mix(room,vec3(0.95,0.55,0.30)*0.55*fold,cur);
    float glow=mix(0.10,1.25,max(uMood.x,min(uMood.y*2.4,0.9)))*mix(0.10,1.0,on), bar=max(1.0-smoothstep(0.018,0.022+fw.x,abs(q.x-0.5)),1.0-smoothstep(0.016,0.020+fw.y,abs(q.y-0.64)));
    float fr=0.05+0.95*pow(1.0-clamp(dot(Ng,V),0.0,1.0),5.0); vec3 c=room*glow*(1.0-fr)+skyReflect(reflect(-V,Ng))*fr*(0.4+0.6*ao)+uSunCol.rgb*sh*min(pow(max(dot(reflect(-V,normalize(Ng+(n0.rgb-0.5)*0.01)),L),0.0),900.0)*60.0,30.0);
    vec3 fb=alb*(uSunCol.rgb*max(dot(Ng,L),0.0)*sh+ambient(Ng)*ao); oC=finish(mix(c,fb,bar),1.0); return;
  } else if (id==${M.PRINT} || id==${M.SHEET}) {
    vec4 t=textureGrad(uAtlas,vT,gTx,gTy); alb=t.rgb*t.rgb*(t.rgb*0.305306+0.682171)+t.rgb*0.012523;
    if (id==${M.SHEET}) { // top sheet: polished and scored by edges, always along the way you ride
      vec2 k=vec2(3.0,900.0); float s=textureGrad(uNoiseTex,vT*k,gTx*k,gTy*k).a, wear=smoothstep(0.42,0.66,textureGrad(uNoiseTex,vT*vec2(2.0,13.0),gTx*vec2(2.0,13.0),gTy*vec2(2.0,13.0)).r);
      alb=mix(alb,alb*0.6+0.16,wear*0.55*(0.5+0.5*s)); rough=0.28+0.25*wear*s;
    } else { alb*=0.92+0.16*n1.g; rough=par; }
  } else if (id==${M.ICE}) {
    float fr=pow(1.0-clamp(dot(Ng,V),0.0,1.0),4.0); vec3 up=ambient(vec3(0.0,1.0,0.0));
    vec3 c=vec3(0.50,0.70,0.80)*(ambient(Ng)*0.5+up*0.4)*ao+vec3(0.45,0.78,0.92)*uSunCol.rgb*sh*(0.10+0.6*pow(max(dot(-V,L),0.0),3.0)+0.25*max(dot(Ng,L),0.0));
    c+=skyReflect(reflect(-V,Ng))*(0.06+0.8*fr)*ao+uSunCol.rgb*sh*min(pow(max(dot(Ng,normalize(L+V)),0.0),200.0)*9.0,6.0)+vec3(0.5,0.75,0.9)*lampLight(vP,Ng); oC=finish(c,1.0); return;
  } else if (id==${M.BARK}) {
    vec4 r=rockT(vec2(0.45,1.7),vec2(0.0)), g=noiseT(vec2(0.35,4.5),vec2(0.2)); float ridge=smoothstep(0.30,0.72,g.r*0.55+r.b*0.55);
    alb=mix(vec3(0.030,0.022,0.018),vec3(0.155,0.118,0.090),ridge)*(0.7+0.6*n0.r); alb=mix(alb,vec3(0.20,0.24,0.14)*(0.6+0.6*n1.r),smoothstep(0.60,0.72,n0.g)*0.55); // old man's beard
    N=normalize(N+(T*(r.x-0.5)+B*(r.y-0.5))*1.7+B*(g.g-0.5)*1.2); ao*=0.55+0.45*ridge; rough=0.85;
    // Where people have slid it is bare wood, weathered between the runs; snow stays lying on the shoulders.
    float slid=smoothstep(par*0.55,par*0.42,abs(vT.y)+(n0.b-0.5)*0.03)*smoothstep(0.1,0.3,par); vec4 g3=noiseT(vec2(0.6,30.0),vec2(0.7));
    alb=mix(alb,mix(vec3(0.34,0.225,0.130),vec3(0.27,0.235,0.195),smoothstep(0.35,0.7,g.r))*(0.55+0.8*g3.r),slid); N=normalize(mix(N,normalize(Ng+B*(g3.g-0.5)*0.5),slid)); ao=mix(ao,vC.a,slid); rough=mix(rough,0.60,slid); bare=1.0-slid;
  } else if (id==${M.RAIL}) { // powder coat worn through to bright steel where the boards run
    vec4 g=noiseT(vec2(0.55,1.7),vec2(vS)), s=noiseT(vec2(0.9,60.0),vec2(0.4)); float wear=smoothstep(0.52,0.80,Ng.y+(g.r-0.5)*0.55+(s.b-0.5)*0.16*fine);
    float chip=smoothstep(0.66,0.70,noiseT(vec2(3.1,3.1),vec2(0.1)).r+0.06*Ng.y); wear=max(wear,chip*0.9);
    alb=mix(alb*(0.86+0.28*g.g),vec3(0.62,0.62,0.63)*(0.80+0.4*s.g),wear); metal=wear; rough=mix(par,0.30,wear); N=normalize(N+B*(s.r-0.5)*0.30*fine*wear);
    // Brushed one way, so the highlight stretches across the grain.
    vec3 H=normalize(L+V); float th=dot(T,H)/0.10, bh=dot(B,H)/0.55, nl=max(dot(Ng,L),0.0); extra=alb*uSunCol.rgb*sh*wear*min(exp(-(th*th+bh*bh))*5.0*sqrt(nl),5.0);
    vec3 R=reflect(-V,normalize(mix(N,V,0.15))); extra+=alb*wear*skyReflect(normalize(R+B*0.3))*0.35*ao;
  } else if (id==${M.ROCK}) {
    vec3 w=pow(abs(Ng),vec3(5.0)); w/=w.x+w.y+w.z; vec4 h=vec4(0.0); vec3 d=vec3(0.0);
    for (int i=0;i<2;i++) {
      float k=i==0?0.34:1.45, a=i==0?0.62:0.38, s=i==0?0.95:0.70*fine; vec2 o=vec2(float(i)*0.37+vS);
      vec4 x=textureGrad(uRockTex,vP.zy*k+o,gDx.zy*k,gDy.zy*k), y=textureGrad(uRockTex,vP.xz*k+o,gDx.xz*k,gDy.xz*k), z=textureGrad(uRockTex,vP.xy*k+o,gDx.xy*k,gDy.xy*k);
      h+=(x*w.x+y*w.y+z*w.z)*a; d+=(vec3(0.0,x.y-0.5,x.x-0.5)*w.x+vec3(y.x-0.5,0.0,y.y-0.5)*w.y+vec3(z.x-0.5,z.y-0.5,0.0)*w.z)*2.0*s;
    }
    N=normalize(Ng+d); float crack=smoothstep(0.02,0.40,h.b), side=1.0-abs(Ng.y);
    alb=mix(vec3(0.056,0.061,0.072),vec3(0.228,0.234,0.246),clamp(h.a*0.95+(n0.g-0.5)*0.5,0.0,1.0))*vC.rgb*(0.45+0.80*h.b);
    alb=mix(alb,alb*vec3(1.25,0.98,0.74),smoothstep(0.54,0.72,n0.r)*0.45);                       // iron
    float spot=textureGrad(uNoiseTex,vL.xz*0.9+vL.y*0.7,gDx.xz*0.9+gDx.y*0.7,gDy.xz*0.9+gDy.y*0.7).r*0.65+n1.r*0.35, li=smoothstep(0.575,0.63,spot)*smoothstep(-0.2,0.4,Ng.y+0.3)*crack;
    alb=mix(alb,mix(vec3(0.21,0.23,0.18),vec3(0.27,0.20,0.075),smoothstep(0.58,0.70,n0.b))*(0.55+0.8*h.a),li*0.6); // lichen
    // Meltwater runs down from the snow on top.
    vec2 sq=vec2((vP.x*0.8+vP.z*0.6),vP.y*0.16)*0.55; float wet=smoothstep(0.52,0.66,textureGrad(uNoiseTex,sq,vec2(gDx.x*0.8+gDx.z*0.6,gDx.y*0.16)*0.55,vec2(gDy.x*0.8+gDy.z*0.6,gDy.y*0.16)*0.55).g)*smoothstep(0.45,0.8,side);
    alb*=1.0-0.42*wet; rough=mix(0.80,0.42,wet); ao*=0.35+0.65*crack;
    N=normalize(mix(N,Ng,wet*0.35));
    float lie=smoothstep(0.42,0.60,N.y*0.55+Ng.y*0.45+(h.b<0.35?0.16:0.0)+(n1.r-0.5)*0.35-(1.0-vM.z/255.0)*0.35); // snow in cracks and on ledges
    vec3 c=light(alb,0.0,rough,ao,N,V,sh); if (lie>0.01) c=mix(c,snowShade(vP,tiltN(Ng,relief+d.xz*0.4),V,sh,mix(ao,vC.a,0.6)),lie); oC=finish(c,1.0); return;
  }

  if (id==${M.WEAR}) {
    float slot=mod(vM.w,16.0), s=fract(vS*157.3), near=exp(-dist/16.0); bool jacket=slot>0.5&&slot<1.5; rough=par;
    if (slot>0.5 && slot<2.5) { // folds, baffles on the down jackets, a yoke in a second colour on others, a zip
      vec4 f=noiseT(vec2(1.9,1.3),vec2(vS)); float puff=jacket&&s<0.42?1.0-smoothstep(0.3,0.9,fw.x/0.085):0.0, x=fract(vT.x/0.085)*2.0-1.0;
      N=normalize(N+(T*(f.r-0.5)*1.3+B*(f.g-0.5)*0.9)*mix(1.0,0.45,puff)*(0.35+0.65*near)+T*x*0.65*puff); ao*=(0.70+0.6*f.r)*(1.0-0.5*puff*pow(abs(x),6.0));
      vec3 two=dress(1.0,vS+0.37); two*=two*(two*0.305306+0.682171)+0.012523;
      if (jacket && s>0.42 && s<0.78) alb=mix(alb,two,smoothstep(1.268,1.272,vL.y)); else if (jacket && s>=0.78 && s<0.9) alb=mix(alb,two,smoothstep(0.004,0.0,abs(vL.y-1.165)-0.055));
      if (jacket && vL.z>0.05) alb*=1.0-0.65*smoothstep(0.011,0.006,abs(vL.x))*near;
      rough=mix(0.62,0.88,fract(s*7.0));
    } else if (slot>2.5 && slot<3.5 && vL.y>1.5) { float x=sin(vT.y*330.0)*(1.0-smoothstep(0.2,0.6,fw.y*52.0)); N=normalize(N+B*x*0.35); ao*=0.85+0.15*x; if (s>0.6) { vec3 two=dress(3.0,vS+0.51); alb=mix(alb,two*two,smoothstep(0.002,0.0,abs(vL.y-1.694)-0.010)); } } // ribbed knit
    else if (slot>4.5) { N=normalize(N+B*(noiseT(vec2(0.8,24.0),vec2(vS)).r-0.5)*0.9*near); }
  }

  // Snow settles on whatever faces up.
  float fall=vM.z/255.0*bare, lie=smoothstep(0.62,0.80,Ng.y*0.92+(n0.r-0.5)*0.50+(n1.r-0.5)*0.22)*step(0.01,fall)*smoothstep(0.0,0.5,fall+(n0.g-0.5)*0.6);
#ifdef DITHER
  if (cov<0.95 && cov<ign(gl_FragCoord.xy)) discard; // no multisampling here to do it properly
#endif
  vec3 c=light(alb,metal,clamp(rough,0.05,1.0),ao,N,V,sh)+extra;
  if (lie>0.004) c=mix(c,snowShade(vP,tiltN(Ng,relief),V,sh,ao),lie);
  oC=finish(c,cov);
}`;

// Depth only, for meshes already in world space.
// Banked snow stays out of it: it is so thin that all it would shade is the ground showing through its rim.
const PLAIN_SHADOW_VS = `layout(location=0) in vec3 aPos; layout(location=3) in vec4 aKind; uniform mat4 uVP; void main(){ gl_Position=aKind.x>4.5?vec4(2.0,2.0,2.0,1.0):uVP*vec4(aPos,1.0); }`;

// ==== geometry kit ===================================================================================
// Grows one interleaved vertex buffer. Triangles wind themselves to agree with their vertex normals, so the
// builders below never have to think about order.
class Buf {
  constructor(stride, cap = 4096) { this.stride = stride; this.n = 0; this.alloc(cap); this.idx = new Uint32Array(cap * 3); this.ni = 0; this.fi = new Uint32Array(cap); this.fn = 0; this.fine = false; this.objs = []; }
  alloc(cap) {
    const f = new Float32Array((cap * this.stride) / 4);
    if (this.f) f.set(this.f.subarray(0, (this.n * this.stride) / 4));
    this.cap = cap; this.f = f; this.b = new Int8Array(f.buffer); this.u = new Uint8Array(f.buffer);
  }
  tri(a, b, c) {
    const s = this.stride / 4, f = this.f, B = this.b, st = this.stride;
    const ax = f[a * s], ay = f[a * s + 1], az = f[a * s + 2];
    const ux = f[b * s] - ax, uy = f[b * s + 1] - ay, uz = f[b * s + 2] - az, vx = f[c * s] - ax, vy = f[c * s + 1] - ay, vz = f[c * s + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-16) return;
    const o = 12, p = a * st + o, q = b * st + o, r = c * st + o;
    const k = nx * (B[p] + B[q] + B[r]) + ny * (B[p + 1] + B[q + 1] + B[r + 1]) + nz * (B[p + 2] + B[q + 2] + B[r + 2]);
    this.push(a, k < 0 ? c : b, k < 0 ? b : c);
  }
  // `fine` sends triangles to a second index list that is only drawn close up.
  close(fn) { const f = this.fine; this.fine = true; fn(this); this.fine = f; return this; }
  push(a, b, c) {
    if (this.fine) {
      if (this.fn + 3 > this.fi.length) { const t = new Uint32Array(this.fi.length * 2); t.set(this.fi); this.fi = t; }
      this.fi[this.fn++] = a; this.fi[this.fn++] = b; this.fi[this.fn++] = c; return;
    }
    if (this.ni + 3 > this.idx.length) { const t = new Uint32Array(this.idx.length * 2); t.set(this.idx); this.idx = t; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // Everything drawn by fn belongs together, and is culled together.
  obj(fn) {
    const v0 = this.n, a = this.ni, b = this.fn; fn(this); if (this.n === v0) return this;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], f = this.f, s = this.stride / 4; for (let i = v0; i < this.n; i++) for (let c = 0; c < 3; c++) { const x = f[i * s + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; }
    this.objs.push({ a, a1: this.ni, b, b1: this.fn, lo, hi, key: floor(-(lo[2] + hi[2]) / 128) });
    return this;
  }
  // Sort the objects into chunks of 64 m down the hill, each cut in up to three from side to side. The cuts snake down the hill, so
  // chunks that are drawn together mostly lie together. Returns one index buffer and, for each index list, its chunks.
  *chunks() {
    const index = new Uint32Array(this.ni + this.fn), rows = new Map(); let n = 0;
    for (const o of this.objs) { if (!rows.has(o.key)) rows.set(o.key, []); rows.get(o.key).push(o); }
    const order = [...rows.keys()].sort((p, q) => p - q).map((k, i) => rows.get(k).sort((p, q) => (i & 1 ? -1 : 1) * (p.lo[0] + p.hi[0] - q.lo[0] - q.hi[0])));
    yield;
    const lists = []; for (const [k, src] of [this.idx, this.fi].entries()) {
      const list = [];
      for (const row of order) {
        const size = (o) => (k ? o.b1 - o.b : o.a1 - o.a), total = row.reduce((t, o) => t + size(o), 0), part = total / clamp(round(total / 4500), 1, 3); let c = null;
        for (const o of row) {
          const m = size(o), from = k ? o.b : o.a; if (!m) continue;
          if (!c || c.count > part * 0.9) list.push((c = { first: n, count: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }));
          index.set(src.subarray(from, from + m), n); n += m; c.count += m; for (let i = 0; i < 3; i++) { c.lo[i] = min(c.lo[i], o.lo[i]); c.hi[i] = max(c.hi[i], o.hi[i]); }
        }
        yield;
      }
      for (const q of list) { q.x = (q.lo[0] + q.hi[0]) / 2; q.y = (q.lo[1] + q.hi[1]) / 2; q.z = (q.lo[2] + q.hi[2]) / 2; q.r = dist(q.lo, q.hi) / 2 + 0.3; }
      lists.push(list);
    }
    return { index, core: lists[0], fine: lists[1] };
  }
  // Join a grid of vertex indices, nu by nv, stored row after row.
  grid(id, nu, nv, wrap = false) {
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < (wrap ? nu : nu - 1); i++) {
      const a = j * nu + i, b = j * nu + ((i + 1) % nu);
      this.quad(id[a], id[b], id[b + nu], id[a + nu]);
    }
  }
}
const i8 = (x) => (x < -1 ? -127 : x > 1 ? 127 : round(x * 127));
const u8 = (x) => (x < 0 ? 0 : x > 1 ? 255 : round(x * 255));

// Both buffers of a mesh, in slices. Dropped between the two, the first would stay behind on the card.
function* buffers(data, index) {
  const buffer = yield* bufferSlowly(gl.ARRAY_BUFFER, data); let ib = null;
  try { ib = yield* bufferSlowly(gl.ELEMENT_ARRAY_BUFFER, index); return { buffer, ib }; } finally { if (!ib) gl.deleteBuffer(buffer); }
}

// Snow and ice: position, normal + ao, four free coordinates, kind.
class SnowBuf extends Buf {
  constructor(cap) { super(36, cap); }
  v(x, y, z, nx, ny, nz, ao, a, b, c, d, kind = 0, tone = 0, k2 = 0, k3 = 0) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++, o = i * 9, q = i * 36, l = 1 / (hypot(nx, ny, nz) || 1), f = this.f;
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 4] = a; f[o + 5] = b; f[o + 6] = c; f[o + 7] = d;
    this.b[q + 12] = i8(nx * l); this.b[q + 13] = i8(ny * l); this.b[q + 14] = i8(nz * l); this.b[q + 15] = i8(ao);
    this.u[q + 32] = kind; this.u[q + 33] = tone; this.u[q + 34] = k2; this.u[q + 35] = k3;
    return i;
  }
  mesh() { return atOnce(this.meshing()); }
  *meshing() {
    const S = 36, c = this.objs.length ? yield* this.chunks() : { index: this.idx.slice(0, this.ni) };
    const { buffer, ib } = yield* buffers(this.f.subarray(0, this.n * 9), c.index);
    const m = new Mesh({
      attrs: [
        { loc: 0, size: 3, buffer, stride: S }, { loc: 1, size: 4, type: gl.BYTE, norm: true, buffer, stride: S, offset: 12 },
        { loc: 2, size: 4, buffer, stride: S, offset: 16 }, { loc: 3, size: 4, type: gl.UNSIGNED_BYTE, buffer, stride: S, offset: 32 },
      ],
      index: c.index, ib,
    });
    m.buffers.push(buffer); m.ranges = c.core; m.fine = c.fine; m.bytes = this.n * 36 + c.index.byteLength;
    return m;
  }
}
const freeMesh = (m) => { if (!m) return; m.buffers.forEach((b) => gl.deleteBuffer(b)); if (m.ib) gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao); };

// Normals for a grid of points P (xyz triples, nu per row) by central differences. sign flips the side.
function gridNormals(P, nu, nv, sign = 1, wrap = false) {
  const N = new Float32Array(P.length);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = wrap ? (i + nu - 1) % nu : max(i - 1, 0), b = wrap ? (i + 1) % nu : min(i + 1, nu - 1), c = max(j - 1, 0), d = min(j + 1, nv - 1);
    const p = (j * nu + a) * 3, q = (j * nu + b) * 3, r = (c * nu + i) * 3, s = (d * nu + i) * 3, o = (j * nu + i) * 3;
    const ux = P[q] - P[p], uy = P[q + 1] - P[p + 1], uz = P[q + 2] - P[p + 2], vx = P[s] - P[r], vy = P[s + 1] - P[r + 1], vz = P[s + 2] - P[r + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sign / (hypot(x, y, z) || 1);
    N[o] = x * l; N[o + 1] = y * l; N[o + 2] = z * l;
  }
  return N;
}

// Made things and rock: position, normal + w, colour + ao, material, uv (metres, u along the grain). 32 bytes.
// Builders draw through a stack of transforms, with a pen that keeps its material and colour until it is changed.
class Geo extends Buf {
  constructor(cap = 8192) {
    super(32, cap); this.T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; this.st = [];
    this.ground = 0; this.shade = 1; this.w = 0; this.pen(M.PAINT, 0xffffff);
  }
  pen(mat, hex = 0xffffff, par = 0.5, fall = 0) { this.mat = mat; this.r = hex >> 16; this.g = (hex >> 8) & 255; this.bl = hex & 255; this.par = u8(par); this.fall = u8(fall); this.w = 0; return this; }
  thin() { this.w = 1; return this; }   // tubes drawn with this pen are thin enough to need a line in their place far away. What is never more than a line is a rope()
  at(p, rot, fn) {
    const T = this.T, [yaw, pitch = 0, roll = 0] = typeof rot === 'number' ? [rot] : rot, cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll);
    // yaw about y, then pitch about x, then roll about z
    const m = [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr, -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr, sy * cp, -sp, cy * cp], o = new Array(12);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = T[r] * m[c * 3] + T[3 + r] * m[c * 3 + 1] + T[6 + r] * m[c * 3 + 2];
    for (let r = 0; r < 3; r++) o[9 + r] = T[r] * p[0] + T[3 + r] * p[1] + T[6 + r] * p[2] + T[9 + r];
    this.st.push(T); this.T = o; fn(this); this.T = this.st.pop(); return this;
  }
  scaled(sx, sy, sz, fn) { const T = this.T; this.st.push(T); this.T = [T[0] * sx, T[1] * sx, T[2] * sx, T[3] * sy, T[4] * sy, T[5] * sy, T[6] * sz, T[7] * sz, T[8] * sz, T[9], T[10], T[11]]; fn(this); this.T = this.st.pop(); return this; }
  v(x, y, z, nx, ny, nz, u, v, ao = 1, w = 0) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const T = this.T, i = this.n++, o = i * 8, q = i * 32, f = this.f, b = this.b, c = this.u;
    const X = T[0] * nx + T[3] * ny + T[6] * nz, Y = T[1] * nx + T[4] * ny + T[7] * nz, Z = T[2] * nx + T[5] * ny + T[8] * nz, l = 1 / (hypot(X, Y, Z) || 1);
    const px = f[o] = T[0] * x + T[3] * y + T[6] * z + T[9], py = f[o + 1] = T[1] * x + T[4] * y + T[7] * z + T[10], pz = f[o + 2] = T[2] * x + T[5] * y + T[8] * z + T[11];
    b[q + 12] = i8(X * l); b[q + 13] = i8(Y * l); b[q + 14] = i8(Z * l); b[q + 15] = w ? i8(w) || (w > 0 ? 1 : -1) : 0;
    c[q + 16] = this.r; c[q + 17] = this.g; c[q + 18] = this.bl; c[q + 19] = u8(ao * this.shade);
    c[q + 20] = this.mat; c[q + 21] = this.par; c[q + 22] = this.fall; c[q + 23] = this.slot ?? clamp((py - (typeof this.ground === 'function' ? this.ground(px, pz) : this.ground)) * 10, 0, 255);
    f[o + 6] = u; f[o + 7] = v;
    return i;
  }

  // A box whose faces are flat and whose edges are narrow strips between two face normals, so they catch the light.
  // skip: bits for faces to leave out, -x +x -y +y -z +z.
  box(cx, cy, cz, sx, sy, sz, b = 0.012, grain = -1, skip = 0) {
    const c = [cx, cy, cz], h = [sx / 2, sy / 2, sz / 2], g = grain >= 0 ? grain : sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2, id = new Int32Array(24).fill(-1), p = [0, 0, 0], n = [0, 0, 0];
    b = min(b, h[0] * 0.8, h[1] * 0.8, h[2] * 0.8);
    for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) {
      if (skip & (1 << (a * 2 + s))) continue;
      const e = (a + 1) % 3, f = (a + 2) % 3, U = g === a ? e : g, W = g === a ? f : 3 - a - g, q = [];
      for (let k = 0; k < 4; k++) {
        const se = k === 1 || k === 2 ? 1 : 0, sf = k > 1 ? 1 : 0;
        p[a] = s ? h[a] : -h[a]; p[e] = (h[e] - b) * (se * 2 - 1); p[f] = (h[f] - b) * (sf * 2 - 1); n[0] = n[1] = n[2] = 0; n[a] = s * 2 - 1;
        const i = this.v(cx + p[0], cy + p[1], cz + p[2], n[0], n[1], n[2], c[U] + p[U], c[W] + p[W]);
        id[a * 8 + ((s << a) | (se << e) | (sf << f))] = i; q.push(i);
      }
      this.quad(q[0], q[1], q[2], q[3]);
    }
    if (b <= 0) return this;
    for (let a = 0; a < 3; a++) for (let k = 0; k < 4; k++) {
      const e = (a + 1) % 3, f = (a + 2) % 3, c0 = ((k & 1) << e) | ((k >> 1) << f), c1 = c0 | (1 << a), A = id[e * 8 + c0], B = id[e * 8 + c1], C = id[f * 8 + c1], D = id[f * 8 + c0];
      if (min(A, B, C, D) >= 0) this.quad(A, B, C, D);
    }
    for (let k = 0; k < 8; k++) if (min(id[k], id[8 + k], id[16 + k]) >= 0) this.tri(id[k], id[8 + k], id[16 + k]);
    return this;
  }

  // Round stock along a path. v runs around it in metres, 0 on top. cap: 1 start, 2 end.
  tube(P, r, n = 6, cap = 3) {
    const R = typeof r === 'function' ? r : () => r, m = P.length, id = []; let up = null, len = 0;
    for (let i = 0; i < m; i++) {
      const p = P[i], t = norm(sub(P[min(i + 1, m - 1)], P[max(i - 1, 0)])); if (i) len += dist(p, P[i - 1]);
      let y = up || (abs(t[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0]); up = y = norm(mad(y, t, -dot(y, t)));
      const x = cross(y, t), rr = R(m > 1 ? i / (m - 1) : 0, i), slope = i < m - 1 ? (rr - R((i + 1) / (m - 1), i + 1)) / (dist(P[i + 1], p) || 1) : (R((i - 1) / (m - 1), i - 1) - rr) / (dist(P[i - 1], p) || 1);
      for (let k = 0; k <= n; k++) {
        const a = (k / n - 0.5) * TAU, c = cos(a), s = sin(a), q = [y[0] * c + x[0] * s, y[1] * c + x[1] * s, y[2] * c + x[2] * s];
        id.push(this.v(p[0] + q[0] * rr, p[1] + q[1] * rr, p[2] + q[2] * rr, q[0] + t[0] * slope, q[1] + t[1] * slope, q[2] + t[2] * slope, len, a * rr, 1, this.w && rr * 5));
      }
      for (const e of [0, 1]) if (cap & (e + 1) && i === (e ? m - 1 : 0) && rr > 1e-4) {
        if (this.w > 0) { const o = id.slice(-n - 1); for (let k = 1; k < n - 1; k++) this.push(o[0], o[e ? k + 1 : k], o[e ? k : k + 1]); continue; } // it has to shrink with the rest
        const o = [], s = e ? 1 : -1; for (let k = 0; k < n; k++) { const a = (k / n) * TAU; o.push(this.v(p[0] + (y[0] * cos(a) + x[0] * sin(a)) * rr, p[1] + (y[1] * cos(a) + x[1] * sin(a)) * rr, p[2] + (y[2] * cos(a) + x[2] * sin(a)) * rr, t[0] * s, t[1] * s, t[2] * s, cos(a) * rr, sin(a) * rr)); }
        for (let k = 1; k < n - 1; k++) this.tri(o[0], o[k], o[k + 1]);
      }
    }
    this.grid(id, n + 1, m); if (this.w > 0) this.strand(P, R);
    return this;
  }
  cyl(a, b, r0, r1 = r0, n = 8, cap = 3) { return this.tube([a, b], (t) => (t ? r1 : r0), n, cap); }

  // Turned on a lathe about y. prof: [radius, height], from the bottom up (or any order); corners sharper than 40 degrees stay sharp.
  lathe(prof, n = 12, sx = 1, sz = 1) {
    const N = []; for (let j = 0; j < prof.length - 1; j++) { const a = prof[j], b = prof[j + 1], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); }
    const mixN = (a, b) => (a && b && a[0] * b[0] + a[1] * b[1] > 0.76 ? [a[0] + b[0], a[1] + b[1]] : null); let len = 0;
    for (let j = 0; j < prof.length - 1; j++) {
      const ends = [[prof[j], mixN(N[j - 1], N[j]) || N[j]], [prof[j + 1], mixN(N[j], N[j + 1]) || N[j]]], id = [], l = hypot(prof[j + 1][0] - prof[j][0], prof[j + 1][1] - prof[j][1]);
      ends.forEach(([p, q], e) => { for (let k = 0; k <= n; k++) { const a = (k / n) * TAU, c = cos(a), s = sin(a); id.push(this.v(p[0] * c * sx, p[1], p[0] * s * sz, (q[0] * c) / sx, q[1], (q[0] * s) / sz, len + l * e, a * max(p[0], 0.02))); } });
      this.grid(id, n + 1, 2); len += l;
    }
    return this;
  }

  // A convex outline in x, y (either way round), pushed from z0 to z1, edges bevelled by b.
  prism(poly, z0, z1, b = 0.012) {
    let A = 0; const n = poly.length; for (let i = 0; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }
    const P = A < 0 ? [...poly].reverse() : poly, E = P.map((p, i) => { const q = P[(i + 1) % n], l = hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l, l]; });
    b = min(b, abs(z1 - z0) * 0.4);
    const S = P.map((p, i) => { const a = E[(i + n - 1) % n], c = E[i], k = 1 + a[0] * c[0] + a[1] * c[1]; return [p[0] - ((a[0] + c[0]) / k) * b, p[1] - ((a[1] + c[1]) / k) * b]; });
    const caps = [z0, z1].map((z, e) => { const id = S.map((p) => this.v(p[0], p[1], z, 0, 0, e ? 1 : -1, p[0], p[1])); for (let k = 1; k < n - 1; k++) this.tri(id[0], id[k], id[k + 1]); return id; });
    let run = 0; const side = [];
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n], e = E[i], a = E[(i + n - 1) % n], c = E[(i + 1) % n], soft = (f) => (f[0] * e[0] + f[1] * e[1] > 0.76 ? [f[0] + e[0], f[1] + e[1]] : e), na = soft(a), nc = soft(c), up = abs(e[0]) > 0.7;
      const id = [z0 + b, z1 - b].flatMap((z) => [this.v(p[0], p[1], z, na[0], na[1], 0, z, up ? p[1] : run), this.v(q[0], q[1], z, nc[0], nc[1], 0, z, up ? q[1] : run + e[2])]);
      this.quad(id[0], id[1], id[3], id[2]); run += e[2]; side.push(id);
      if (b > 0) { const j = (i + 1) % n; this.quad(caps[0][i], caps[0][j], id[1], id[0]); this.quad(caps[1][i], caps[1][j], id[3], id[2]); }
    }
    return this;
  }

  // A surface f(u, v) -> [x, y, z], optionally seen from both sides. hang(u, v): how freely cloth moves there.
  sheet(nu, nv, f, { two = false, uv = null, hang = null, flip = 1, ao = null } = {}) {
    const P = new Float32Array(nu * nv * 3); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) P.set(f(i / (nu - 1), j / (nv - 1)), (j * nu + i) * 3);
    const N = gridNormals(P, nu, nv, flip);
    for (const s of two ? [1, -1] : [1]) {
      const id = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = (j * nu + i) * 3, a = i / (nu - 1), b = j / (nv - 1), t = uv ? uv(a, b, s) : [P[o], P[o + 1]]; id.push(this.v(P[o], P[o + 1], P[o + 2], N[o] * s, N[o + 1] * s, N[o + 2] * s, t[0], t[1], ao ? ao(a, b) : 1, hang ? hang(a, b) * s : 0)); }
      this.grid(id, nu, nv);
    }
    return this;
  }

  // Copy a finished prototype in, through the current transform. recolour(rgb triple) may repaint it.
  stamp(p) {
    while (this.n + p.n > this.cap) this.alloc(this.cap * 2);
    const T = this.T, n0 = this.n, f = this.f, b = this.b, q = p.f, r = p.b;
    this.u.set(p.u.subarray(0, p.n * 32), n0 * 32);
    const s = 1 / hypot(T[0], T[1], T[2]), sy = 1 / hypot(T[3], T[4], T[5]), sz = 1 / hypot(T[6], T[7], T[8]);
    for (let i = 0; i < p.n; i++) {
      const a = i * 8, o = (n0 + i) * 8, x = q[a], y = q[a + 1], z = q[a + 2], k = i * 32 + 12, m = (n0 + i) * 32 + 12, nx = r[k] * s * s, ny = r[k + 1] * sy * sy, nz = r[k + 2] * sz * sz;
      f[o] = T[0] * x + T[3] * y + T[6] * z + T[9]; f[o + 1] = T[1] * x + T[4] * y + T[7] * z + T[10]; f[o + 2] = T[2] * x + T[5] * y + T[8] * z + T[11];
      const X = T[0] * nx + T[3] * ny + T[6] * nz, Y = T[1] * nx + T[4] * ny + T[7] * nz, Z = T[2] * nx + T[5] * ny + T[8] * nz, l = 127 / (hypot(X, Y, Z) || 1);
      b[m] = round(X * l); b[m + 1] = round(Y * l); b[m + 2] = round(Z * l);
    }
    this.n += p.n;
    const fine = this.fine; this.fine = false; for (let i = 0; i < p.ni; i += 3) this.push(p.idx[i] + n0, p.idx[i + 1] + n0, p.idx[i + 2] + n0);
    this.fine = true; for (let i = 0; i < p.fn; i += 3) this.push(p.fi[i] + n0, p.fi[i + 1] + n0, p.fi[i + 2] + n0); this.fine = fine;
    return this;
  }

  attrs(buffer) {
    const S = 32, U = gl.UNSIGNED_BYTE; return [
      { loc: 0, size: 3, buffer, stride: S }, { loc: 1, size: 4, type: gl.BYTE, norm: true, buffer, stride: S, offset: 12 }, { loc: 2, size: 4, type: U, norm: true, buffer, stride: S, offset: 16 },
      { loc: 3, size: 4, type: U, buffer, stride: S, offset: 20 }, { loc: 4, size: 2, buffer, stride: S, offset: 24 }];
  }
  // extra: per-instance attributes.
  mesh(extra = []) { return atOnce(this.meshing(extra)); }
  *meshing(extra = []) {
    let c; if (this.objs.length) c = yield* this.chunks(); else { const index = new Uint32Array(this.ni + this.fn); index.set(this.idx.subarray(0, this.ni)); index.set(this.fi.subarray(0, this.fn), this.ni); c = { index }; }
    const { buffer, ib } = yield* buffers(this.f.subarray(0, this.n * 8), c.index), m = new Mesh({ attrs: [...this.attrs(buffer), ...extra], index: c.index, ib }); m.buffers.push(buffer);
    m.core = c.core; m.fine = c.fine; m.nCore = this.ni; m.nAll = this.ni + this.fn; m.bytes = this.n * 32 + c.index.byteLength;
    return m;
  }

  // Ambient occlusion for the vertices from v0 on: fill a voxel grid with the triangles, then feel around from each vertex.
  bake(v0 = 0, a0 = 0, b0 = 0, cell = 0.22, reach = 2.6, strength = 1) {
    const f = this.f, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = v0; i < this.n; i++) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], f[i * 8 + c]); hi[c] = max(hi[c], f[i * 8 + c]); }
    const X = ceil((hi[0] - lo[0]) / cell) + 3, Y = ceil((hi[1] - lo[1]) / cell) + 3, Z = ceil((hi[2] - lo[2]) / cell) + 3, O = new Uint8Array(X * Y * Z), ox = lo[0] - cell, oy = lo[1] - cell, oz = lo[2] - cell, k = 1 / cell;
    const fill = (src, from, to) => { for (let t = from; t < to; t += 3) {
      const a = src[t] * 8, b = src[t + 1] * 8, c = src[t + 2] * 8, n = max(1, ceil(max(hypot(f[b] - f[a], f[b + 1] - f[a + 1], f[b + 2] - f[a + 2]), hypot(f[c] - f[a], f[c + 1] - f[a + 1], f[c + 2] - f[a + 2]), hypot(f[c] - f[b], f[c + 1] - f[b + 1], f[c + 2] - f[b + 2])) * k * 1.3));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; O[floor((f[a] * w + f[b] * u + f[c] * v - ox) * k) + X * (floor((f[a + 1] * w + f[b + 1] * u + f[c + 1] * v - oy) * k) + Y * floor((f[a + 2] * w + f[b + 2] * u + f[c + 2] * v - oz) * k))] = 1; }
    } };
    fill(this.idx, a0, this.ni); fill(this.fi, b0, this.fn);
    const D = []; for (let i = 0; i < 26; i++) { const y = 1 - (2 * i + 1) / 26, r = sqrt(1 - y * y), a = i * 2.399963; D.push([cos(a) * r, y, sin(a) * r]); }
    const steps = ceil(reach / cell);
    for (let i = v0; i < this.n; i++) {
      const o = i * 8, q = i * 32, nx = this.b[q + 12] / 127, ny = this.b[q + 13] / 127, nz = this.b[q + 14] / 127, x = (f[o] + nx * cell * 1.3 - ox) * k, y = (f[o + 1] + ny * cell * 1.3 - oy) * k, z = (f[o + 2] + nz * cell * 1.3 - oz) * k; let s = 0, W = 0;
      for (const d of D) {
        const c = nx * d[0] + ny * d[1] + nz * d[2]; if (c < 0.12) continue; W += c; let open = 1;
        for (let t = 1; t <= steps; t++) { const a = floor(x + d[0] * t), e = floor(y + d[1] * t), g = floor(z + d[2] * t); if (a < 0 || e < 0 || g < 0 || a >= X || e >= Y || g >= Z) break; if (O[a + X * (e + Y * g)]) { open = ((t - 1) / steps) ** 1.4; break; } }
        s += c * open;
      }
      this.u[q + 19] = clamp(this.u[q + 19] * lerp(1, max(0.12, s / (W || 1)), strength), 0, 255);
    }
    return this;
  }
}
// Rounded rectangle, centred.
const slab = (w, h, r, k = 3) => { const o = []; for (let c = 0; c < 4; c++) for (let i = 0; i <= k; i++) { const a = (c + i / k) * PI / 2; o.push([(c === 0 || c === 3 ? 1 : -1) * (w / 2 - r) + cos(a) * r, (c < 2 ? 1 : -1) * (h / 2 - r) + sin(a) * r]); } return o; };

// ==== print ==========================================================================================
// Lettering drawn with a square pen on a 4 x 6 grid, so signs look the same whatever fonts the machine has.
const GLYPH = {
  A: '0,6 0,1.5 1.5,0 2.5,0 4,1.5 4,6|0,3.9 4,3.9', B: '0,3 3,3 4,4 4,5 3,6 0,6 0,0 2.8,0 3.8,1 3.8,2 2.8,3', C: '4,1.2 2.9,0 1.1,0 0,1.2 0,4.8 1.1,6 2.9,6 4,4.8', D: '0,0 2.6,0 4,1.5 4,4.5 2.6,6 0,6 0,0 .5,0',
  E: '4,0 0,0 0,6 4,6|0,3 3.3,3', F: '4,0 0,0 0,6|0,3.1 3.3,3.1', G: '4,1.2 2.9,0 1.1,0 0,1.2 0,4.8 1.1,6 2.9,6 4,4.8 4,3.2 2.2,3.2', H: '0,0 0,6|4,0 4,6|0,3 4,3', I: '0,0 0,6', K: '0,0 0,6|4,0 .3,3.5|1.5,2.5 4,6', L: '0,0 0,6 3.7,6',
  M: '0,6 0,0 .4,0 2.4,3.4 4.4,0 4.8,0 4.8,6', N: '0,6 0,0 .3,0 3.7,6 4,6 4,0', O: '1.1,0 2.9,0 4,1.2 4,4.8 2.9,6 1.1,6 0,4.8 0,1.2 1.1,0 1.5,0', P: '0,6 0,0 2.9,0 4,1.1 4,2.5 2.9,3.6 0,3.6', R: '0,6 0,0 2.9,0 4,1.1 4,2.3 2.9,3.4 0,3.4|2,3.4 4,6', S: '4,1.1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,4.9',
  T: '-.3,0 4.3,0|2,0 2,6', U: '0,0 0,4.8 1.1,6 2.9,6 4,4.8 4,0', V: '0,0 0,.6 2,6 4,.6 4,0', W: '0,0 0,.4 1.3,6 2.6,1.6 3.9,6 5.2,.4 5.2,0', X: '0,0 4,6|4,0 0,6', Y: '0,0 0,.6 2,3.3 4,.6 4,0|2,3.3 2,6',
  0: '1.1,0 2.9,0 4,1.2 4,4.8 2.9,6 1.1,6 0,4.8 0,1.2 1.1,0 1.5,0', 1: '.4,1.3 2,0 2.2,0 2.2,6', 2: '0,1.2 1,0 3,0 4,1.1 4,2.2 0,5.7 0,6 4,6', 3: '0,0 4,0 2,2.6 3,2.6 4,3.6 4,4.9 3,6 1,6 0,4.9', 4: '3,6 3,0 2.6,0 0,4.2 4.2,4.2', 5: '4,0 .2,0 0,2.7 2.9,2.7 4,3.8 4,4.9 3,6 1,6 0,5', 6: '3.6,0 1.6,0 0,2 0,4.8 1,6 3,6 4,4.9 4,3.6 3,2.6 0,2.6', 7: '0,0 4,0 4,.4 1.6,6', 8: '1,2.9 0,1.9 0,1 1,0 3,0 4,1 4,1.9 3,2.9 1,2.9 0,3.9 0,5 1,6 3,6 4,5 4,3.9 3,2.9', 9: '4,3.4 1,3.4 0,2.4 0,1.1 1,0 3,0 4,1.2 4,4 2.4,6 .4,6',
  ':': '0,1.6 0,2.2|0,4 0,4.6', '.': '0,5.4 0,6', '-': '0,3 2.4,3', '/': '0,6 2.6,0',
};
const wide = (s) => { let w = 0; for (const c of s) w += (c === ' ' ? 1.6 : max(...GLYPH[c].split(/[ |]/).map((p) => +p.split(',')[0]))) + 1.95; return w - 1.95; };
// Fill a box with a word: centred, as large as fits. bold is the pen width in grid units.
function word(g, s, x, y, w, h, color, { bold = 1.35, slant = 0, squash = 1 } = {}) {
  const W = wide(s) + bold, k = min(w / (W + slant * 6), (h / (6 + bold))), kx = min(k * squash, w / (W + slant * 6)); g.save(); g.translate(x + (w - W * kx) / 2 + (bold / 2) * kx, y + (h - (6 + bold) * k) / 2 + (bold / 2) * k); g.transform(kx, 0, -slant * k, k, slant * k * 3, 0);
  g.lineWidth = bold; g.lineJoin = 'miter'; g.miterLimit = 3; g.lineCap = 'butt'; g.strokeStyle = color; let u = 0;
  for (const c of s) { if (c === ' ') { u += 3.55; continue; } let m = 0; for (const part of GLYPH[c].split('|')) { g.beginPath(); part.split(' ').forEach((p, i) => { const [a, b] = p.split(',').map(Number); m = max(m, a); if (i) g.lineTo(u + a, b); else g.moveTo(u + a, b); }); g.stroke(); } u += m + 1.95; }
  g.restore();
}
const HEX = { spruce: '#123c30', lit: '#1c5644', ink: '#0b211b', snow: '#f4f8fb', frost: '#c3d9d6', yellow: '#ffc21a', red: '#cf2e24', blue: '#1f66ad', green: '#23934a', orange: '#f0741f' };
// Where everything sits: x, y, w, h in a 2048 x 1024 sheet.
const PRINT = {
  arch: [0, 0, 1536, 160], archBack: [0, 160, 1536, 160], box: [0, 320, 1536, 128], rainbow: [0, 448, 1536, 96], flagA: [1536, 0, 128, 640], flagB: [1664, 0, 128, 640], flagC: [1792, 0, 128, 640],
  lift: [1152, 544, 384, 160], clock: [0, 704, 384, 128], start: [384, 704, 512, 128], slow: [1280, 704, 256, 128],
  boardA: [0, 832, 640, 96], boardB: [640, 832, 640, 96], boardC: [0, 928, 640, 96], boardD: [640, 928, 640, 96], pad: [1536, 640, 256, 256], digits: [1280, 832, 240, 128], cat: [1536, 896, 512, 128], disc: [1792, 640, 256, 256], lodge: [1920, 0, 128, 640],
};
const at01 = ([x, y, w, h], u, v) => [(x + 1.5 + (w - 3) * u) / 2048, (y + 1.5 + (h - 3) * v) / 1024];
function paintAtlas(low) {
  const c = document.createElement('canvas'), s = low ? 0.5 : 1; c.width = 2048 * s; c.height = 1024 * s; const g = c.getContext('2d'); g.scale(s, s);
  const fill = ([x, y, w, h], col) => { g.fillStyle = col; g.fillRect(x, y, w, h); }, inside = ([x, y, w, h], fn) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); }, H = HEX, r = rng(5);
  const peak = (x, y, w, h, body, cap) => { g.fillStyle = body; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w * 0.12, y - h * 0.82); g.lineTo(x, y - h); g.lineTo(x + w * 0.2, y - h * 0.7); g.lineTo(x + w / 2, y); g.fill(); g.fillStyle = cap; g.beginPath(); g.moveTo(x - w * 0.12, y - h * 0.82); g.lineTo(x, y - h); g.lineTo(x + w * 0.2, y - h * 0.7); g.lineTo(x + w * 0.10, y - h * 0.52); g.lineTo(x + w * 0.02, y - h * 0.66); g.lineTo(x - w * 0.09, y - h * 0.45); g.lineTo(x - w * 0.22, y - h * 0.62); g.fill(); };
  fill(PRINT.arch, H.yellow); word(g, 'COLDSMOKE', 90, 22, 1356, 116, H.ink, { bold: 1.55, squash: 1.5 });
  fill(PRINT.archBack, H.spruce); word(g, 'COLDSMOKE', 90, 182, 1356, 116, H.snow, { bold: 1.55, squash: 1.5 });
  inside(PRINT.box, (w, h) => { g.fillStyle = H.ink; g.fillRect(0, 0, w, h); for (let i = -1; i < 14; i++) { g.fillStyle = [H.yellow, H.orange, H.red][((i % 3) + 3) % 3]; g.beginPath(); const x = i * 128; g.moveTo(x, h); g.lineTo(x + 70, h); g.lineTo(x + 70 + h, 0); g.lineTo(x + h, 0); g.fill(); } g.fillStyle = H.ink; g.fillRect(330, 0, 876, h); word(g, 'COLDSMOKE', 360, 24, 816, 80, H.snow, { bold: 1.5, squash: 1.5 }); });
  inside(PRINT.rainbow, (w, h) => { const cs = [H.blue, '#2f8fd0', H.frost, H.yellow, H.orange, H.red]; for (let i = 0; i < 48; i++) { g.fillStyle = cs[i % 6]; g.fillRect(i * 32, 0, 32.5, h); } g.fillStyle = 'rgba(11,33,27,.85)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(128 + i * 256, h, 40, PI, 0); g.fill(); } });
  const flag = (R, body, ink, art) => inside(R, (w, h) => { g.fillStyle = body; g.fillRect(0, 0, w, h); art(w, h); g.save(); g.translate(w / 2, h * 0.40); g.rotate(-PI / 2); word(g, 'COLDSMOKE', -h * 0.30, -30, h * 0.60, 60, ink, { bold: 1.45 }); g.restore(); });
  flag(PRINT.flagA, H.yellow, H.ink, (w, h) => { g.fillStyle = H.orange; g.beginPath(); g.moveTo(0, h * 0.80); g.lineTo(w, h * 0.68); g.lineTo(w, h); g.lineTo(0, h); g.fill(); peak(w * 0.5, h * 0.97, w * 1.1, h * 0.17, H.ink, H.snow); });
  flag(PRINT.flagB, H.spruce, H.snow, (w, h) => { g.fillStyle = H.lit; g.beginPath(); g.moveTo(0, h * 0.72); g.lineTo(w, h * 0.80); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = H.yellow; g.beginPath(); g.arc(w * 0.64, h * 0.83, 26, 0, TAU); g.fill(); peak(w * 0.42, h * 0.98, w * 1.1, h * 0.14, H.ink, H.frost); });
  flag(PRINT.flagC, H.red, H.snow, (w, h) => { g.fillStyle = '#a81f18'; g.beginPath(); g.moveTo(0, h * 0.78); g.lineTo(w, h * 0.70); g.lineTo(w, h); g.lineTo(0, h); g.fill(); peak(w * 0.55, h * 0.97, w * 1.1, h * 0.16, H.snow, H.frost); });
  const sign = (R, text, body, ink, arrow) => inside(R, (w, h) => { g.fillStyle = body; g.fillRect(0, 0, w, h); g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(11, 11, w - 22, h - 22); const a = arrow ? 66 : 0; word(g, text, 30 + (arrow < 0 ? a : 0), 38, w - 60 - a, h - 76, ink); if (arrow) { const x = arrow < 0 ? 52 : w - 52; g.fillStyle = ink; g.beginPath(); g.moveTo(x, h - 38); g.lineTo(x - 24, h / 2 + 2); g.lineTo(x - 9, h / 2 + 2); g.lineTo(x - 9, 38); g.lineTo(x + 9, 38); g.lineTo(x + 9, h / 2 + 2); g.lineTo(x + 24, h / 2 + 2); g.fill(); } });
  sign(PRINT.lift, 'LIFT 1', H.blue, H.snow, 0); sign(PRINT.slow, 'SLOW', H.yellow, H.ink, 0);
  inside(PRINT.clock, (w, h) => { g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, w, h); word(g, '1:47.32', 20, 26, w - 40, h - 52, '#ffb020', { bold: 0.95 }); g.fillStyle = 'rgba(10,10,11,.55)'; for (let i = 0; i < w; i += 5) g.fillRect(i, 0, 1.4, h); for (let i = 0; i < h; i += 5) g.fillRect(0, i, w, 1.4); });
  fill(PRINT.start, H.spruce); word(g, 'START', 384 + 60, 704 + 22, 392, 84, H.yellow, { squash: 1.6 });
  const board = (R, t, body, ink) => { fill(R, body); word(g, t, R[0] + 24, R[1] + 20, R[2] - 48, R[3] - 40, ink, { squash: 1.35, slant: 0.12 }); };
  board(PRINT.boardA, 'COLDSMOKE', H.spruce, H.snow); board(PRINT.boardB, 'FIRST LIGHT', H.orange, H.snow); board(PRINT.boardC, 'BLUEBIRD', H.blue, H.snow); board(PRINT.boardD, 'THE GAP', H.red, H.snow);
  inside(PRINT.pad, (w, h) => { g.fillStyle = H.yellow; g.fillRect(0, 0, w, h); g.fillStyle = H.ink; for (let i = -1; i < 5; i++) { g.beginPath(); g.moveTo(i * 64, h * 0.30); g.lineTo(i * 64 + 32, h * 0.30); g.lineTo(i * 64 + 32 + h * 0.18, h * 0.12); g.lineTo(i * 64 + h * 0.18, h * 0.12); g.fill(); } word(g, 'COLDSMOKE', 16, h * 0.44, w - 32, h * 0.2, H.ink); g.fillRect(0, h * 0.74, w, h * 0.04); g.fillRect(0, h * 0.82, w, h * 0.04); });
  inside(PRINT.digits, (w, h) => { g.fillStyle = H.snow; g.fillRect(0, 0, w, h); for (let i = 0; i < 10; i++) word(g, String(i), (i % 5) * 48 + 8, (i > 4 ? 64 : 0) + 9, 32, 46, H.ink); });
  inside(PRINT.cat, (w, h) => { g.fillStyle = H.red; g.fillRect(0, 0, w, h); g.fillStyle = H.snow; g.fillRect(0, h * 0.80, w, h * 0.07); word(g, 'COLDSMOKE', 20, 24, w - 40, h * 0.5, H.snow); });
  inside(PRINT.disc, (w, h) => { [[H.orange, '1'], [H.blue, '2'], [H.red, '3'], [H.ink, '4']].forEach(([col, t], i) => { const x = (i % 2) * 128, y = (i >> 1) * 128; g.fillStyle = H.snow; g.fillRect(x, y, 128, 128); g.fillStyle = col; g.beginPath(); g.arc(x + 64, y + 64, 56, 0, TAU); g.fill(); word(g, t, x + 34, y + 32, 60, 64, H.snow); }); });
  inside(PRINT.lodge, (w, h) => { g.fillStyle = '#3a2413'; g.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.2})`; g.fillRect(r() * w, 0, 2, h); } g.save(); g.translate(w / 2, h / 2); g.rotate(-PI / 2); word(g, 'COLDSMOKE LODGE', -h / 2 + 24, -34, h - 48, 68, '#ffd98c', { bold: 1.2 }); g.restore(); });
  return new Tex({ ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: c, mips: true, aniso: true });
}

// ==== kickers ========================================================================================
function* buildKickers(world, Q, G) {
  const N = new Noise(world.plan.seed * 17 + 3);
  for (const [i, k] of world.kickers.entries()) {
    G.obj(() => { kicker(G, k, world, N, Q, (i * 37 + 11) % 250); speedMarks(G, k, world); });
    yield;
  }
}

function kicker(G, k, world, N, Q, seed) {
  const { fx, fz, len, w, x0, z0, tone } = k, rx = -fz, rz = fx, hw = w / 2, T = world.terrainAt;
  const cx = world.plan.at(world.plan.cx, -k.z), at = (a, b) => [x0 + fx * a + rx * b, z0 + fz * a + rz * b];
  const deckY = (a) => { const t = clamp((a / len) * (k.y.length - 1), 0, k.y.length - 1.0001), i = t | 0; return lerp(k.y[i], k.y[i + 1], t - i); };
  const w8 = round(w * 8), cb = round(((k.x - cx) + 32) * 4); // the shader wants the width and where the middle is

  // Deck: straight across, so a few columns do. The first rows dive under the run.
  const as = [-1.4, -0.5]; for (let i = 0; i < k.y.length; i++) as.push((i / (k.y.length - 1)) * len);
  const LIP = 0.05, EDGE = 0.05; as[as.length - 1] = len - LIP;
  const bs = [-hw + EDGE, -hw * 0.5, 0, hw * 0.5, hw - EDGE], ids = [];
  for (const a of as) {
    const e = 0.25, s = a < 0 ? 0 : (deckY(min(a + e, len)) - deckY(max(a - e, 0))) / (min(a + e, len) - max(a - e, 0));
    for (const b of bs) {
      const [x, z] = at(a, b), y = a < 0 ? T(x, z) - 0.03 - 0.1 * -a : deckY(a);
      ids.push(G.v(x, y, z, -s * fx, 1, -s * fz, 1, x - cx, a, len - a, hw - abs(b), 0, tone, w8, cb));
    }
  }
  G.grid(ids, bs.length, as.length);

  // One side wall: over the bevel, down a battered face, out through loose snow at the foot, then under the run.
  const step = Q.low ? 0.7 : 0.3, wallRows = Q.low ? 3 : 6, na = ceil(len / step) + 1, BAT = Math.tan(8.5 * DEG);
  const profile = (a, sg) => {
    const yD = deckY(a), out = [], [gx, gz] = at(a, sg * (hw + 0.25)), H = max(yD - T(gx, gz), 0), n0 = N.n2(a / 0.9 + seed, sg * 3.1), n1 = N.n2(a / 0.35, seed + sg);
    const R = min(0.15, H * 0.45) * (1 + n0 * 0.5), F = min(0.34, H * 0.4) * (1 + n0 * 0.9 + n1 * 0.4), put = (b, y, ao) => out.push([sg * b, y, ao]);
    for (const f of [0, 0.33, 0.66, 1]) { const t = (90 - f * 81.5) * DEG; put(hw - EDGE + R * cos(t), yD - R + R * sin(t), 1); }
    const b1 = out[3][0] * sg, y1 = out[3][1], y2 = min(yD - H + F, y1);
    for (let j = 1; j <= wallRows; j++) {
      const t = j / wallRows, y = lerp(y1, y2, t), wob = sin(t * PI) * min(H, 1.2) * (N.n2(a / 1.1 + 7, y * 0.9 + seed) * 0.07 + N.n2(a / 0.4, y * 2.2 + seed) * 0.028);
      put(b1 + (y1 - y) * BAT + wob, y, lerp(1, 0.66, t * t));
    }
    const b2 = out[out.length - 1][0] * sg, spread = 0.55 + F * 1.6;
    for (const [o, f, ao] of [[0.10, 0.42, 0.62], [0.36, 0.13, 0.80], [0.75, 0.015, 0.97], [1.15, -0.10, 1]]) {
      const b = b2 + o * spread, [x, z] = at(a, sg * b); put(b, min(T(x, z) + F * f + (f > 0 ? N.n2(x * 2.1, z * 2.1) * 0.05 * min(F * 4, 1) : -0.05), y2), ao);
    }
    return out;
  };
  const ends = [];
  for (const sg of [-1, 1]) {
    const P = [], M = [], cols = 8 + wallRows;
    for (let i = 0; i < na; i++) {
      const a = i === na - 1 ? len : (i / (na - 1)) * len, p = profile(a, sg);
      for (const [b, y, ao] of p) { const [x, z] = at(a, b); P.push(x, y, z); M.push(a, ao); }
      if (i === na - 1) ends.push(p);
    }
    const nr = gridNormals(P, cols, na, sg), id = [];
    for (let i = 0; i < na; i++) {
      const a = M[i * cols * 2], yD = deckY(a), base = P[(i * cols + cols - 2) * 3 + 1], H = max(yD - base, 0);
      for (let j = 0; j < cols; j++) {
        const o = i * cols + j, y = P[o * 3 + 1], loose = j >= cols - 3;
        // The top row belongs to the deck, so the bevel starts from a flat edge.
        const e = 0.2, s = (deckY(min(a + e, len)) - deckY(max(a - e, 0))) / (min(a + e, len) - max(a - e, 0));
        const nn = j === 0 ? [-s * fx, 1, -s * fz] : [nr[o * 3], nr[o * 3 + 1], nr[o * 3 + 2]];
        id.push(G.v(P[o * 3], y, P[o * 3 + 2], ...nn, M[o * 2 + 1], a, y - base, yD - y, H, loose ? 3 : 1, tone, 0, seed + (sg > 0 ? 3 : 0)));
      }
    }
    G.grid(id, cols, na);
  }

  // The back: cut clean, a small rounded lip, a few crumbs at the bottom.
  const nb = ceil(w / (Q.low ? 1 : 0.45)) + 1, [pl, pr] = ends, rows = pl.length, P = [], A = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < nb; i++) {
    const t = i / (nb - 1), b = lerp(pl[j][0], pr[j][0], t), foot = j - (rows - 4);
    let y = lerp(pl[j][1], pr[j][1], t), out = 0;
    if (j < 4) { const q = [90, 60, 30, 0][j] * DEG, R = LIP * 1.4; y = k.lipY - R + R * sin(q); out = -R + R * cos(q); }
    else if (foot < 0) out = -0.015 * (j - 3) + N.n2(b * 1.3 + seed, y * 1.1) * 0.05;
    else {
      const o = [0.02, 0.24, 0.62, 1.0][foot], [x, z] = at(len + o, b), F = 0.22 * (1 + N.n2(b * 1.7, seed) * 0.9);
      out = o; y = T(x, z) + [F * 0.5, F * 0.16, 0.01, -0.12][foot];
    }
    const [x, z] = at(len + out, b); P.push(x, y, z); A.push(b, foot >= 0 ? [0.58, 0.78, 0.97, 1][foot] : lerp(1, 0.62, sat((j - 3) / (rows - 7)) ** 2));
  }
  const nr = gridNormals(P, nb, rows, 1), id = [];
  const [bx, bz] = at(len, 0), ground = T(bx, bz), H = k.lipY - ground;
  // Whichever way the differences came out, the back faces downhill.
  const face = nr[((5 * nb + (nb >> 1)) * 3)] * fx + nr[((5 * nb + (nb >> 1)) * 3) + 2] * fz < 0 ? -1 : 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < nb; i++) {
    const o = j * nb + i, y = P[o * 3 + 1];
    id.push(G.v(P[o * 3], y, P[o * 3 + 2], nr[o * 3] * face, j === 0 ? 1 : nr[o * 3 + 1] * face, nr[o * 3 + 2] * face, A[o * 2 + 1], A[o * 2], y - ground, k.lipY - y, H, j >= rows - 3 ? 3 : 2, tone, 0, seed + 5));
  }
  G.grid(id, nb, rows);
}

// Two pairs of dyed dashes on the run-in, so you can judge your speed.
function speedMarks(G, k, world) {
  const { w } = k, cx = world.plan.at(world.plan.cx, -k.z);
  for (const a of k.mega ? [-26, -17, -8] : [-15, -8]) for (const s of [-1, 1]) dyeLine(G, world.terrainAt, cx, k.x0, k.z0, k.fx, k.fz, a, s * w * 0.27, s * w * 0.5, k.mega ? 0.30 : 0.2, k.tone === 2 ? 1 : k.tone);
}
// A stripe of dye across the run, a metres along the heading from x0, z0, from b0 to b1 metres right of it.
function dyeLine(G, T, cx, x0, z0, fx, fz, a0, b0, b1, wide, tone) {
  const n = max(2, ceil(abs(b1 - b0) / 0.5) + 1), id = [];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const b = lerp(b0, b1, i / (n - 1)), a = a0 + s * wide * 0.5, x = x0 + fx * a - fz * b, z = z0 + fz * a + fx * b, y = T(x, z) + 0.022, e = 0.4;
    id.push(G.v(x, y, z, (T(x - e, z) - T(x + e, z)) / (2 * e), 1, (T(x, z - e) - T(x, z + e)) / (2 * e), 1, x - cx, s, abs(b - b0), abs(b1 - b0), 4, tone, 0, 0));
  }
  G.grid(id, 2, n);
}

// ==== the crevasse ===================================================================================
// One trench mesh: snow apron, overhanging lip, ice wall, floor, and the same back up the other side. It runs just
// above the snow from 4.6 m out, because the height map underneath starts to tip over before the lip does.
function* buildCrevasse(world, Q) {
  const { gap, seed } = world.plan, G = new SnowBuf(32768), N = new Noise(seed * 71 + 9), T = world.terrainAt;
  const dx = Q.low ? 1.1 : Q.mid ? 0.75 : 0.56, nx = round((gap.u1 - gap.u0 + 0.6) / dx) + 1, walls = Q.low ? 16 : Q.mid ? 24 : 32;
  // Lip profile: metres outside the edge line, metres below the snow. Outside is positive.
  const LIP = [[8.0, 0.30], [6.2, 0.07], [5.6, 0.0], [5.1, -0.022], [4.0, -0.045], [1.8, -0.05], [0.9, -0.03], [0.35, 0.01], [-0.05, 0.10], [-0.38, 0.25], [-0.60, 0.48], [-0.68, 0.78], [-0.58, 1.08], [-0.30, 1.32], [0.08, 1.5]];
  const nl = LIP.length, rows = (nl + walls) * 2 + 1, mid = nl + walls;
  const P = new Float32Array(nx * rows * 3), U = new Float32Array(nx * rows * 4), A = new Float32Array(nx * rows);
  const tips = []; // where icicles hang

  for (let i = 0; i < nx; i++) {
    if ((i & 3) === 3) yield;
    const x = gap.x + gap.u0 - 0.3 + (i / (nx - 1)) * (gap.u1 - gap.u0 + 0.6), e = gap.edge(x), depth = e[2], half = (e[1] - e[0]) / 2;
    const open = smooth(0, 3.2, half), live = smooth(0.0, 2.2, depth), D = depth * 0.93;
    for (let side = 0; side < 2; side++) {
      const line = e[side], sg = side ? 1 : -1; // course direction pointing out of the crevasse
      const n1 = N.n2(x / 5.5 + side * 40, 2.2), n2 = N.n2(x / 1.7 + side * 90, 7.1), n3 = N.n2(x / 0.8, side * 9 + 4);
      const n4 = N.n2(x / 2.9 + side * 33, 12.6), over = max(0.95 + n1 * 1.5 + n4 * 0.9 + n2 * 0.4, 0.15) * open, thick = max(1 + n1 * 0.8 + n4 * 0.7 + n2 * 0.3, 0.5) * lerp(0.45, 1, open);
      const yLip = T(x, -(line + sg * 0.02));
      const fold = N.n2(x / 26 + 3, side * 5) * 3.2 + x * 0.05;
      const put = (j, out, y, h, ao) => {
        const r = side ? rows - 1 - j : j, o = r * nx + i, d = line + sg * out;
        P[o * 3] = x; P[o * 3 + 1] = y; P[o * 3 + 2] = -d;
        U[o * 4] = (h + fold) / 2.35; U[o * 4 + 1] = h; U[o * 4 + 2] = out; U[o * 4 + 3] = -(line + sg * max(out, 5));
        A[o] = ao;
      };
      for (let j = 0; j < nl; j++) {
        let [out, drop] = LIP[j];
        if (out > 0.05) { // still on the surface: hug it, and sink where the crack pinches out
          const d = line + sg * out, y = T(x, -d) - drop - (1 - live) * 0.09 + n3 * 0.012 * smooth(3, 1, out);
          put(j, out, y, 0, 1);
        } else {
          const o = out < 0 ? out * over + n3 * 0.05 * open : out, h = (drop + 0.04) * thick;
          put(j, o, yLip - h, h, lerp(1, 0.55, smooth(0.5, 1.5, drop) * open));
        }
      }
      if (!Q.low || i % 2) tips.push([x, yLip, line, sg, over, thick, open, side]);
      // Wall: hollowed under the lip, stepped by its layers, closing in as it goes down.
      const h0 = 1.5 * thick;
      for (let j = 1; j <= walls; j++) {
        const t = j / walls, h = lerp(h0, D, t ** 1.28), hh = h / max(D, 1);
        const lay = (h + fold) / 2.35, fl = lay - floor(lay), st = 0.6 + 0.8 * abs(N.n2(floor(lay) * 3.7, x / 13 + side * 30));
        const shelf = (fl < 0.82 ? -(fl / 0.82) * 0.30 : lerp(-0.30, 0.42, smooth(0.82, 1, fl))) * st;
        // Cells of melt: each a shallow bowl, meeting in ridges.
        const q = x / 2.1 + N.n2(x / 3, h / 3) * 0.8, r = h / 1.7 + N.n2(x / 3 + 9, h / 3) * 0.8 + (floor(q) & 1) * 0.5, bx = q - floor(q) - 0.5, by = r - floor(r) - 0.5;
        const bowl = -(1 - min(1, (bx * bx + by * by) * 3.4)) * 0.34 * (0.6 + 0.8 * abs(N.n2(floor(q) * 5.1, floor(r) * 3.3)));
        const bulge = N.n2(x / 8.5 + side * 60, h / 6.5) * 1.5 + N.n2(x / 3.1 + side * 20, h / 2.6) * 0.55;
        let into = -0.35 + smooth(1, 5, h) * (bulge + shelf + bowl + 0.5) + max(half - 1.5, 0) * 0.94 * hh ** 2.3;
        into = clamp(into, -0.8, half * 0.97) * lerp(0.4, 1, open);
        const width = max(half * (1 - 0.9 * hh ** 2.3), 0.5) * 2; // sky seen from down here
        const sky = 0.10 + 0.90 * (1 - h / sqrt(h * h + width * width * 0.75));
        put(nl - 1 + j, -into, yLip - h, h, max(sky, lerp(0.42, 0, open) * Math.exp(-h * 0.16)) * (1 + 0.55 * bowl + 0.35 * min(shelf, 0)));
      }
    }
    // Floor: choked with fallen snow.
    const a = (mid - 1) * nx + i, b = (mid + 1) * nx + i, o = mid * nx + i;
    for (let c = 0; c < 3; c++) P[o * 3 + c] = (P[a * 3 + c] + P[b * 3 + c]) / 2;
    P[o * 3 + 1] += (0.2 + N.n2(x / 2.3, 5) * 0.9) * open;
    U[o * 4] = U[a * 4]; U[o * 4 + 1] = D; U[o * 4 + 2] = -half; U[o * 4 + 3] = U[a * 4 + 3]; A[o] = lerp(0.6, 0.12, open);
  }

  const cx = world.plan.at(world.plan.cx, gap.d0), phase = floor(((((cx / 0.13) % 1) + 1) % 1) * 255);
  const nr = gridNormals(P, nx, rows, 1), up = nr[(4 * nx + (nx >> 1)) * 3 + 1] < 0 ? -1 : 1, id = [];
  for (let r = 0; r < rows; r++) for (let i = 0; i < nx; i++) {
    const o = r * nx + i;
    id.push(G.v(P[o * 3], P[o * 3 + 1], P[o * 3 + 2], nr[o * 3] * up, nr[o * 3 + 1] * up, nr[o * 3 + 2] * up, A[o], U[o * 4], U[o * 4 + 1], U[o * 4 + 2], U[o * 4 + 3], r === mid ? 2 : 0, r > mid ? 1 : 0, 0, phase));
  }
  // Sections along the crack, so each shadow cascade only takes what it covers, and a coarse copy for those maps.
  const secs = 6, cut = (k) => (k === secs ? nx - 1 : floor((k * (nx - 1)) / secs / 2) * 2), ranges = [], shadow = [], yMid = T(gap.x, -gap.d0 + 7) - 12, zMid = -(gap.d0 + gap.d1) / 2;
  const span = (list, st, id) => {
    for (let k = 0; k < secs; k++) {
      const first = G.ni, i0 = cut(k), i1 = cut(k + 1), rs = [];
      for (let r = 0; r < rows - 1; r += st) rs.push(r); rs.push(rows - 1);
      for (let a = 0; a < rs.length - 1; a++) for (let i = i0; i < i1; i += st) { const n = min(i + st, i1), p = rs[a] * nx, q = rs[a + 1] * nx; G.quad(id[p + i], id[p + n], id[q + n], id[q + i]); }
      list.push({ first, count: G.ni - first, x: P[(i0 + i1 >> 1) * 3], y: yMid, z: zMid, r: hypot(16, 20, (P[i1 * 3] - P[i0 * 3]) / 2) + 2 });
    }
  };
  yield; span(ranges, 1, id); yield;

  // Icicles, in clusters along the underside of the lip.
  const rnd = rng(seed * 5 + 77), sides = Q.low ? 3 : 4, ice0 = G.ni;
  for (const [x, yLip, line, sg, over, thick, open, side] of tips) {
    if (open < 0.5) continue;
    const many = N.n2(x / 3.3 + side * 17, 31) + 0.12; if (many < 0) continue;
    for (let c = Q.low ? 1 : 1 + floor(rnd() * 3); c > 0; c--) {
      const px = x + rnd.range(-0.25, 0.25), len = (0.3 + 2.9 * many * rnd() ** 1.5) * (rnd() < 0.12 ? 1.6 : 1), r0 = 0.026 + len * 0.048, u = rnd.range(-0.66, -0.2);
      const d = line + sg * u * over, y0 = yLip - (u < -0.5 ? 1.0 : 1.25) * thick + 0.1, z = -d, ring = [], K = Q.low ? [[0, 1], [1, 0]] : [[0, 1], [0.35, 0.62], [0.75, 0.24], [1, 0.02]];
      for (const [t, k] of K) for (let s = 0; s < sides; s++) {
        const an = (s / sides) * TAU + c, r = r0 * k * (1 + 0.25 * sin(t * 21 + x * 9));
        ring.push(G.v(px + cos(an) * r + t * t * 0.02, y0 - len * t, z + sin(an) * r, cos(an), 0.12, sin(an), lerp(0.55, 0.95, t), px, 1.2 + len * t, u, -(line + sg * 5), 1, side));
      }
      G.grid(ring, sides, K.length, true);
    }
  }
  ranges.push({ first: ice0, count: G.ni - ice0, x: gap.x, y: yMid, z: zMid, r: 48 });
  // The coarse copy sits behind the real surface, a metre back in the hollowed walls, or it would shade it in patches.
  const back = id.map((v, i) => { const o = i * 3, q = v * 36 + 12, B = G.b, k = lerp(1, Q.low ? 0.4 : 0.3, abs(B[q + 1]) / 127) / 127, dx = B[q] * k, dy = B[q + 1] * k, dz = B[q + 2] * k; return ((i / nx) | 0) % 2 && ((i / nx) | 0) !== rows - 1 || (i % nx) % 2 && i % nx !== nx - 1 ? -1 : G.v(P[o] - dx, P[o + 1] - dy, P[o + 2] - dz, dx, dy, dz, A[i], U[i * 4], U[i * 4 + 1], U[i * 4 + 2], U[i * 4 + 3], floor(i / nx) === mid ? 2 : 0, floor(i / nx) > mid ? 1 : 0, 0, phase); });
  yield; span(shadow, 2, back); yield;
  const m = yield* G.meshing();
  m.ranges = ranges; m.shadow = shadow;
  return m;
}

// The height map drops 26 m within a texel of the lips, and the terrain's cubic filter rings around a step like that:
// fins of snow up to two metres high outside the crevasse. Give the map a softer shoulder there, hidden under our apron,
// and normals that know nothing of the hole. Only the terrain's textures change; the ride mends its own copy (world.js).
function softenShoulder(terrain, world) {
  const { gap } = world.plan, r0 = floor(gap.d0 - 9 - D0), rows = ceil(gap.d1 + 9 - D0) - r0 + 1, src = world.field.H, n = MAP_W * rows;
  const flat = src.slice((r0 - 1) * MAP_W, (r0 + rows + 1) * MAP_W), H = new Float32Array(n), E = new Float32Array(n * 2);
  for (let j = -1; j <= rows; j++) for (let i = 0; i < MAP_W; i++) {
    const x = i + X0, d = j + r0 + D0, o = (j + 1) * MAP_W + i;
    let k = 0;
    if (x > gap.x + gap.u0 - 4 && x < gap.x + gap.u1 + 4) {
      const [a, b, depth] = gap.edge(x), out = max(a - d, d - b);
      if (depth > 0) { flat[o] += depth * (1 - smooth(1.0, 2.3, out)); k = depth * (out < 0.3 ? 1 : Math.exp(-((out - 0.3) ** 1.35))); }
    }
    if (j >= 0 && j < rows) H[j * MAP_W + i] = flat[o] - k;
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < MAP_W; i++) {
    const o = (j + 1) * MAP_W + i, gx = (flat[o + (i < MAP_W - 1 ? 1 : 0)] - flat[o - (i ? 1 : 0)]) * 0.5, gz = (flat[o - MAP_W] - flat[o + MAP_W]) * 0.5, l = 1 / sqrt(1 + gx * gx + gz * gz);
    E[(j * MAP_W + i) * 2] = -gx * l; E[(j * MAP_W + i) * 2 + 1] = -gz * l;
  }
  gl.bindTexture(gl.TEXTURE_2D, terrain.courseH.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, MAP_W, rows, gl.RED, gl.FLOAT, H);
  gl.bindTexture(gl.TEXTURE_2D, terrain.courseN.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, MAP_W, rows, gl.RG, gl.FLOAT, E); if (caps.hdr) gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, null);
}

// ==== shared bits ====================================================================================
const C = { spruce: 0x123c30, ink: 0x14211d, snow: 0xf4f8fb, yellow: 0xffc21a, red: 0xcf2e24, blue: 0x1f66ad, green: 0x23934a, orange: 0xf0741f, zinc: 0xb4b9bd, steel: 0x9a9fa4, rubber: 0x16171a, larch: 0xa06a3c, dark: 0x4a2e1c, pine: 0xb98a55, stone: 0x8d8c88 };
const up3 = [0, 1, 0];
const along = (P, t) => { const k = clamp(t, 0, 1) * (P.length - 1), i = min(k | 0, P.length - 2); return mix3(P[i], P[i + 1], k - i); };

// Loft an outline along a path. The outline runs clockwise seen from behind: up the left, across the top, down the right.
Geo.prototype.loft = function (P, prof, { caps = false, uv = null } = {}) {
  const n = P.length, F = P.map((p, i) => { const t = norm(sub(P[min(i + 1, n - 1)], P[max(i - 1, 0)])), x = norm(cross(t, up3)); return [p, x, cross(x, t), t]; }), put = ([p, x, y], q, m, u, v) => this.v(p[0] + x[0] * q[0] + y[0] * q[1], p[1] + x[1] * q[0] + y[1] * q[1], p[2] + x[2] * q[0] + y[2] * q[1], x[0] * m[0] + y[0] * m[1], x[1] * m[0] + y[1] * m[1], x[2] * m[0] + y[2] * m[1], u, v);
  const N = prof.slice(1).map((b, j) => { const a = prof[j], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), mixN = (a, b) => (a && b && a[0] * b[0] + a[1] * b[1] > 0.76 ? [a[0] + b[0], a[1] + b[1]] : null), L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + dist(P[i], P[i - 1]));
  let w = 0; for (let j = 0; j < N.length; j++) {
    const a = prof[j], b = prof[j + 1], l = hypot(b[0] - a[0], b[1] - a[1]), na = mixN(N[j - 1], N[j]) || N[j], nb = mixN(N[j], N[j + 1]) || N[j], id = [];
    F.forEach((f, i) => { const s = uv ? uv(i / (n - 1), 0) : [L[i], w], e = uv ? uv(i / (n - 1), 1) : [L[i], w + l]; id.push(put(f, a, na, s[0], s[1]), put(f, b, nb, e[0], e[1])); });
    this.grid(id, 2, n); w += l;
  }
  if (caps) for (const e of [0, n - 1]) { const [p, x, y, t] = F[e], s = e ? 1 : -1, id = prof.map((q) => this.v(p[0] + x[0] * q[0] + y[0] * q[1], p[1] + x[1] * q[0] + y[1] * q[1], p[2] + x[2] * q[0] + y[2] * q[1], t[0] * s, t[1] * s, t[2] * s, q[0], q[1])); for (let k = 1; k < id.length - 1; k++) this.tri(id[0], id[k], id[k + 1]); }
  return this;
};
// Printed panel facing +z, optionally readable from both sides, on a backing board when it has a thickness.
Geo.prototype.panel = function (R, w, h, { two = false, thick = 0, back = C.ink, gloss = 0.4 } = {}) {
  if (thick) { this.pen(M.PAINT, back, 0.45); this.box(0, 0, -thick / 2, w + 0.02, h + 0.02, thick, 0.008); }
  this.pen(M.PRINT, 0xffffff, gloss); this.at([0, 0, 0.004], 0, () => this.sheet(2, 2, (u, v) => [(u - 0.5) * w, (0.5 - v) * h, 0], { uv: (u, v) => at01(R, u, v), flip: -1 }));
  if (two) this.at([0, 0, -thick - 0.004], PI, () => this.sheet(2, 2, (u, v) => [(u - 0.5) * w, (0.5 - v) * h, 0], { uv: (u, v) => at01(R, u, v), flip: -1 }));
  return this;
};
// A cushion of snow lying on something w by d: thick in the middle, rounded over at the edge.
Geo.prototype.pillow = function (cx, y, cz, w, d, h, nu = 7, nv = 5) {
  const r = this.r, g = this.g, b = this.bl, m = this.mat, p = this.par, f = this.fall, t = this.w; this.pen(M.SNOW);
  const e = (u) => { const q = abs(2 * u - 1); return sqrt(max(1 - q ** 5, 0)); }, s = (u) => { const q = 2 * u - 1; return sign(q) * (1 - (1 - abs(q)) ** 1.6) * 0.5; };
  this.sheet(nu, nv, (u, v) => { const k = e(u) * e(v), j = 1 + 0.12 * sin(u * 5.1 + cx * 3) * cos(v * 4.3 + cz * 2); return [cx + s(u) * (w + h * 0.3), y - 0.012 + h * k * j, cz + s(v) * (d + h * 0.3)]; }, { flip: -1 });
  this.r = r; this.g = g; this.bl = b; this.mat = m; this.par = p; this.fall = f; this.w = t; return this;
};

// Snow banked against the foot of something. rad(a): how far out its wall is in direction a; high(a): how deep the snow lies on it.
function bank(S, T, x, z, rad, high, wide, n = 10) {
  const PR = [[-0.10, 1.05], [0.06, 0.92], [0.28, 0.52], [0.60, 0.15], [1.0, -0.06]], P = [], A = [];
  for (const [o, f] of PR) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, r = rad(a), hh = high(a), q = r + o * (wide + hh * 1.3), px = x + cos(a) * q, pz = z + sin(a) * q;
    P.push(px, T(px, pz) + (f > 0 ? hh * f : f * 0.6), pz); A.push(f > 0.9 ? 0.72 : f > 0.4 ? 0.88 : 1);
  }
  const N = gridNormals(P, n, PR.length, 1, true), up = N[3 * n + 1] < 0 ? -1 : 1, id = [], e = 0.5;
  // The rim takes the slope of the ground it runs out on, so there is no line where they meet.
  for (let i = n * 3; i < n * 5; i++) { const px = P[i * 3], pz = P[i * 3 + 2], k = i < n * 4 ? 0.6 : 1, q = [(T(px - e, pz) - T(px + e, pz)) / (2 * e), 1, (T(px, pz - e) - T(px, pz + e)) / (2 * e)], l = up / hypot(...q); for (let c = 0; c < 3; c++) N[i * 3 + c] = lerp(N[i * 3 + c], q[c] * l, k); }
  for (let i = 0; i < n * PR.length; i++) id.push(S.v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3] * up, N[i * 3 + 1] * up, N[i * 3 + 2] * up, A[i], PR[floor(i / n)][0], 0, 0, 0, 5));
  S.close(() => S.grid(id, n, PR.length, true));
}

// ==== rails and logs =================================================================================
function* buildRails(G, S, world, Q) {
  const T = world.terrainAt, tint = [C.yellow, C.red, C.blue, C.orange]; G.ground = T;
  for (const [i, R] of world.rails.entries()) {
    const n = R.pts.length / 3, P = Array.from({ length: n }, (_, k) => [R.pts[k * 3], R.pts[k * 3 + 1], R.pts[k * 3 + 2]]);
    S.obj(() => G.obj(() => (R.kind === 'log' ? fallen(G, S, R, P, T, rng(i * 71 + 5), Q) : jib(G, S, R, P, T, tint[i % 4], Q))));
    yield;
  }
  G.ground = 0;
}

function jib(G, S, R, P, T, tint, Q) {
  const n = P.length, { kind } = R, side = norm(cross(sub(P[n - 1], P[0]), up3)), fwd = norm([P[n - 1][0] - P[0][0], 0, P[n - 1][2] - P[0][2]]), off = (p, a, b) => [p[0] + side[0] * a, p[1] + b, p[2] + side[2] * a];
  const N8 = Q.low ? 7 : 12, thin = Q.low ? 5 : 8;
  // Both ends roll over and dive into the snow, so nothing catches an edge.
  const bent = (p, s, r) => Array.from({ length: 7 }, (_, k) => { const a = (k / 6) * 88 * DEG, q = [p[0] + fwd[0] * s * sin(a) * r, p[1] - (1 - cos(a)) * r, p[2] + fwd[2] * s * sin(a) * r]; return k < 6 ? q : [q[0], T(q[0], q[2]) - 0.25, q[2]]; });
  const run = (a, b, r = 0.3) => [...bent(off(P[0], a, b), -1, r).reverse().slice(0, 6), ...P.map((p) => off(p, a, b)), ...bent(off(P[n - 1], a, b), 1, r).slice(1)];
  const legs = (depth, spread, r) => {
    const c = max(2, round(R.len / 3.2)); for (let k = 0; k <= c; k++) {
      const p = along(P, lerp(0.045, 0.955, k / c)); for (const s of spread ? [-1, 1] : [0]) {
        const t = off(p, s * spread, -depth), f = [t[0] + side[0] * s * 0.05, 0, t[2] + side[2] * s * 0.05], g = T(f[0], f[2]); if (t[1] - g < 0.04) continue;
        G.pen(M.STEEL, C.zinc, 0.5, 0).thin(); G.cyl(t, [f[0], g - 0.3, f[2]], r, r, thin, 0);
        G.close(() => { const yaw = Math.atan2(-side[2], side[0]); G.at([f[0], g + 0.035, f[2]], [yaw, 0, 0], () => { G.pen(M.STEEL, C.steel, 0.55, 0.9); G.box(0, 0, 0, spread ? 0.34 : 0.78, 0.05, 0.07, 0.008); G.box(0, 0, 0, 0.07, 0.05, 0.62, 0.008); });
          G.pen(M.PAINT, tint, 0.4); G.at([t[0], t[1] - 0.05, t[2]], [yaw, 0, 0], () => G.box(0, 0, 0, r * 3.6, 0.10, r * 3.6, 0.01)); });
        bank(S, T, f[0], f[2], () => r, (a) => 0.10 + 0.07 * cos(a - 0.6), 0.24, Q.low ? 6 : 9);
      }
    }
  };
  // What the board slides on comes last: far away all of this is lines, and those lie over each other in the order they were drawn.
  if (kind === 'rail' || kind === 'kink') {
    const r = R.width / 2;
    if (kind === 'kink') { // a second tube below, laced to the first
      G.pen(M.PAINT, tint, 0.36).thin(); G.tube(P.map((p) => off(p, 0, -0.30)), 0.035, thin, 3);
      G.close(() => { for (let k = 0; k < R.len / 0.9; k++) { const a = along(P, (k * 0.9 + 0.3) / R.len), b = along(P, (k * 0.9 + 0.75) / R.len), c = along(P, min((k * 0.9 + 1.2) / R.len, 1)); G.cyl(off(a, 0, -0.29), off(b, 0, -r * 1.7), 0.014, 0.014, 5, 0); G.cyl(off(b, 0, -r * 1.7), off(c, 0, -0.29), 0.014, 0.014, 5, 0); } });
      legs(0.31, 0, 0.045);
    } else legs(r * 1.8, 0, 0.042);
    G.pen(M.RAIL, tint, 0.34).thin(); G.tube(run(0, -r), r, N8, 0);
  } else {
    const box = kind === 'box', hw = R.width / 2, rc = box ? 0.026 : 0.036, d = box ? 0.20 : 0.07, reps = max(1, round(R.len / (hw * 2 * (box ? 11 : 15)))), PR = box ? PRINT.box : PRINT.rainbow;
    for (let k = 0; k < reps; k++) { const a = round((k / reps) * (n - 1)), b = round(((k + 1) / reps) * (n - 1)); G.pen(M.SHEET, 0xffffff, 0.3); G.loft(P.slice(a, b + 1), [[-hw + rc * 1.3, -0.005], [hw - rc * 1.3, -0.005]], { uv: (u, v) => at01(PR, u, v) }); }
    if (box) { G.pen(M.WOOD, C.pine, 0, 0); G.loft(P, [[-hw + rc, -d], [-hw + rc, -0.012], [-hw + rc * 1.4, -0.006]]); G.loft(P, [[hw - rc * 1.4, -0.006], [hw - rc, -0.012], [hw - rc, -d]]); G.pen(M.PAINT, C.ink, 0.6); G.loft(P, [[hw - rc, -d], [-hw + rc, -d]]); for (const e of [0, n - 1]) { const p = P[e]; G.at([p[0], p[1] - d / 2 - 0.005, p[2]], Math.atan2(-side[2], side[0]), () => G.box(0, 0, 0, hw * 2 - 0.02, d, 0.05, 0.012)); }
      G.close(() => { G.pen(M.PRINT, 0xffffff, 0.4); for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const p = along(P, 0.27 + k * 0.46), q = along(P, 0.27 + k * 0.46 + 0.01), v = norm(sub(q, p)); G.at(off(p, s * (hw - rc + 0.006), -d / 2 - 0.008), [Math.atan2(-side[2], side[0]) + (s * PI) / 2, 0, s * Math.asin(v[1])], () => G.sheet(2, 2, (a, b) => [(a - 0.5) * 1.05, (0.5 - b) * 0.158, 0], { uv: (a, b) => at01(PRINT.boardA, a, b), flip: -1 })); } });
      legs(d, hw - 0.09, 0.034);
    } else {
      // The arc stands on two runners, propped and cross-braced.
      const foot = (t, s) => { const p = along(P, t), x = p[0] + side[0] * s * (hw - 0.05), z = p[2] + side[2] * s * (hw - 0.05); return [x, T(x, z) + 0.05, z]; }; G.pen(M.PAINT, tint, 0.36, 0.8).thin();
      for (const s of [-1, 1]) G.tube(Array.from({ length: 12 }, (_, k) => foot(lerp(0.02, 0.98, k / 11), s)), 0.032, thin, 3);
      G.pen(M.PAINT, tint, 0.36, 0).thin(); const c = round(R.len / 2.2); for (let k = 0; k < c; k++) for (const s of [-1, 1]) { const a = (k + 0.5) / c, b = min((k + 1.5) / c, 1), p = off(along(P, a), s * (hw - 0.05), -0.06), f = foot(a, s); G.cyl(p, f, 0.026, 0.026, thin, 0); if (k < c - 1) G.close(() => { G.cyl(f, off(along(P, b), s * (hw - 0.05), -0.07), 0.013, 0.013, 5, 0); if (s > 0) G.cyl(off(along(P, a), -hw + 0.05, -0.07), off(along(P, a), hw - 0.05, -0.07), 0.018, 0.018, 5, 0); }); }
      for (const t of [0.03, 0.97]) for (const s of [-1, 1]) { const f = foot(t, s); bank(S, T, f[0], f[2], () => 0.05, () => 0.09, 0.3, Q.low ? 6 : 9); }
    }
    G.pen(M.RAIL, C.zinc, 0.3).thin(); for (const s of [-1, 1]) G.tube(box ? P.map((p) => off(p, s * (hw - rc), -rc)) : run(s * (hw - rc), -rc, 0.4), rc, box && !Q.low ? 8 : thin, 3);
  }
}

// A real fallen trunk: root end buried, bark, broken limbs, propped on two of them where it hangs over the slope.
function fallen(G, S, R, P, T, r, Q) {
  const n = P.length, N = new Noise(floor(R.pts[2]) & 1023), fwd = norm(sub(P[n - 1], P[0])), side = norm(cross(fwd, up3)), up = cross(side, fwd), R0 = R.width * 0.56, rad = (t) => R0 * lerp(1.06, 0.80, t) * (t < 0.06 ? 1 + ((0.06 - t) / 0.06) * 0.35 : 1);
  const mid = P.map((p, i) => mad(p, up3, -rad(i / (n - 1)))), sides = Q.low ? 9 : 16; G.pen(M.BARK, 0xffffff, clamp(R0 * 1.0, 0.14, 0.3), 0.85);
  const id = []; let L = 0;
  for (let i = 0; i < n; i++) { if (i) L += dist(P[i], P[i - 1]); const rr = rad(i / (n - 1)); for (let k = 0; k <= sides; k++) { const a = (k / sides - 0.5) * TAU, c = cos(a), s = sin(a), b = rr * (1 + (1 - max(c, 0) ** 2) * (N.n3(c * 2.1, s * 2.1, L * 0.8) * 0.18 + N.n3(c * 5, s * 5, L * 2.3) * 0.07)), q = [up[0] * c + side[0] * s, up[1] * c + side[1] * s, up[2] * c + side[2] * s], m = mid[i]; id.push(G.v(m[0] + q[0] * b, m[1] + q[1] * b, m[2] + q[2] * b, q[0], q[1], q[2], L, a * rr, c < -0.2 ? 0.7 : 1)); } }
  G.grid(id, sides + 1, n);
  const limb = (t, a, len, r0, r1, droop = 0) => { const m = along(mid, t), rr = rad(t), q = [0, 1, 2].map((c) => up[c] * cos(a) + side[c] * sin(a) + fwd[c] * 0.35), d = norm(q), s = mad(m, d, rr * 0.7), e = mad(s, d, len + rr * 0.3); e[1] -= droop; G.pen(M.BARK, 0xffffff, 0, 0.8); G.tube([s, mix3(s, e, 0.55).map((x, c) => x + (c === 1 ? droop * 0.3 : 0)), e], (k) => lerp(r0, r1, k), Q.low ? 4 : 6, 0); G.pen(M.WOOD, 0xb39468, 0); const g = G.n; G.cyl(e, mad(e, d, r1 * 0.9), r1, r1 * 0.2, Q.low ? 4 : 6, 2); return g; };
  for (let k = Q.low ? 6 : 13; k > 0; k--) limb(r.range(0.12, 0.97), r.sign() * r.range(1.15, 2.7), r() < 0.25 ? r.range(0.4, 0.9) : r.range(0.05, 0.3), r.range(0.022, 0.045), r.range(0.012, 0.024));
  for (const s of [-1, 1]) { const t = s < 0 ? 0.90 : 0.80, m = along(mid, t), h = m[1] - T(m[0], m[2]); if (h > 0.25) limb(t, s * 2.55, h * 1.35, 0.05, 0.028); }
  // The top end snapped: pale wood, torn to splinters, longest on the side that let go last.
  const e = mid[n - 1], re = rad(1), rows = [[1, 0], [0.97, 0.03], [0.72, 0.10], [0.40, 0.07], [0.0, 0.02]], V = []; G.pen(M.WOOD, 0xb8966a, 0);
  for (const [q, o] of rows) for (let k = 0; k <= sides; k++) { const a = (k / sides) * TAU, j = k % sides, c = cos(a), s = sin(a), len = q === 1 ? 0 : o + (q ? (0.13 + 0.13 * cos(a - 2)) * max(0, 0.5 + 1.4 * N.n2(j * 2.7, q * 9)) * (j % 2 ? 1 : 0.35) : 0); V.push(...[0, 1, 2].map((i) => e[i] + (up[i] * c + side[i] * s) * re * q + fwd[i] * len)); }
  const vn = gridNormals(V, sides + 1, rows.length, 1), vs = dot([vn[(sides + 1) * 9 + 6], vn[(sides + 1) * 9 + 7], vn[(sides + 1) * 9 + 8]], fwd) < 0 ? -1 : 1; G.grid(Array.from({ length: V.length / 3 }, (_, i) => G.v(V[i * 3], V[i * 3 + 1], V[i * 3 + 2], vn[i * 3] * vs, vn[i * 3 + 1] * vs, vn[i * 3 + 2] * vs, V[i * 3] * 0.2, V[i * 3 + 1] * 3, i < (sides + 1) * 2 ? 1 : 0.8)), sides + 1, rows.length);
  // Roots at the buried end, spreading sideways and down.
  for (let k = 0; k < 6; k++) { const a = (k % 2 ? 1 : -1) * lerp(1.2, 2.9, k / 5), q = [0, 1, 2].map((c) => (up[c] * cos(a) + side[c] * sin(a)) - fwd[c] * 0.4), s = mad(mid[0], q, R0 * 0.8); G.pen(M.BARK, 0xffffff, 0, 0.8); G.tube([s, mad(s, q, 0.45), mad(mad(s, q, 0.8), up3, -0.25)], (t) => lerp(0.11, 0.03, t), 5, 0); }
  // Snow drifted along both flanks where it lies on the ground.
  for (const s of [-1, 1]) {
    const V = [], A = [], m = n, prof = [[-0.55, 0.62], [0.1, 0.55], [0.45, 0.26], [1, 0.07], [1.6, -0.05]];
    for (let i = 0; i < m; i++) { const t = i / (m - 1), c = mid[i], rr = rad(t), g = T(c[0], c[2]), gap = c[1] - rr - g, k = 1 - smooth(-0.2, 0.28, gap), w = 1 + 0.5 * N.n2(i * 0.4, s * 7); for (const [o, f] of prof) { const q = s * (rr * 0.85 + o * 0.42 * w), x = c[0] + side[0] * q, z = c[2] + side[2] * q, gg = T(x, z); V.push(x, f > 0 ? lerp(gg - 0.1, min(gg + f * R0 * 1.25 * w, c[1] + rr * 0.5), k) : gg - 0.05, z); A.push(f > 0.5 ? 0.7 : 1); } }
    const nr = gridNormals(V, prof.length, m, 1), f = nr[(3 + prof.length * (m >> 2)) * 3 + 1] < 0 ? -1 : 1, q = []; for (let i = 0; i < m * prof.length; i++) q.push(S.v(V[i * 3], V[i * 3 + 1], V[i * 3 + 2], nr[i * 3] * f, nr[i * 3 + 1] * f, nr[i * 3 + 2] * f, A[i], (i % prof.length) / 4, 0, 0, 0, 5)); S.grid(q, prof.length, m);
  }
}

// ==== along the piste ================================================================================
function feather(G, R, h, w, yaw, at) {
  G.at(at, [yaw, 0, 0.02], () => {
    const px = (v) => (v < 0.72 ? 0 : w * 0.96 * (1 - cos(((v - 0.72) / 0.28) * PI / 2)) ** 1.15), py = (v) => h * (v < 0.72 ? v : 0.72 + 0.28 * sin(((v - 0.72) / 0.28) * PI / 2));
    G.pen(M.PAINT, 0x202428, 0.35).thin(); G.tube([[0, -0.4, 0], ...Array.from({ length: 11 }, (_, k) => [px(k / 10), py(k / 10), 0])], (t) => lerp(0.028, 0.009, t), 5, 0);
    G.pen(M.CLOTH, 0xffffff, 1); G.sheet(5, 15, (u, v) => { const t = lerp(0.12, 0.985, 1 - v), x0 = px(t), x1 = t < 0.6 ? w : w * lerp(1, 0.985, (t - 0.6) / 0.4); return [lerp(x0 + 0.012, max(x1, x0 + 0.02), u), py(t) - (t < 0.18 ? (1 - u) * 0 : 0), 0.05 * sin(u * 3.1) * sin(v * 2.6 + 0.4)]; }, { two: true, flip: -1, hang: (u, v) => u * (0.35 + 0.65 * v), uv: (u, v) => at01(R, u, v) });
  });
}
function signpost(G, S, T, x, z, yaw, R, w, h, clear) {
  const y = T(x, z); for (const s of [-0.36, 0.36]) S.obj(() => bank(S, T, x + cos(yaw) * s * w - sin(yaw) * 0.07, z - sin(yaw) * s * w - cos(yaw) * 0.07, () => 0.06, () => 0.11, 0.34, 8));
  G.obj(() => G.at([x, y, z], yaw, () => {
    for (const s of [-1, 1]) { G.pen(M.WOOD, C.dark, 0, 0.6); G.box(s * w * 0.36, (clear + h + 0.15) / 2 - 0.3, -0.07, 0.11, clear + h + 0.75, 0.11, 0.014, 1); G.pillow(s * w * 0.36, clear + h + 0.145, -0.07, 0.15, 0.15, 0.09, 5, 5); }
    G.at([0, clear + h / 2, 0.02], 0, () => G.panel(R, w, h, { thick: 0.05, two: true, back: C.dark })); G.pillow(0, clear + h + 0.01, -0.005, w, 0.08, 0.10, 9, 4);
  }));
}
// Safety nets on poles, following the ground, where world.js says they stand.
function* buildNets(G, { terrainAt: T, nets }, Q) {
  const n = Q.low ? 3 : 5; let posts = 0; G.ground = T;
  for (const { pts, high: h, hex } of nets) {
    const ropes = [[], []];
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], p = (u, v) => { const x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u); return [x, T(x, z) + 0.05 + (h - 0.05) * v - 0.09 * sin(u * PI) * v, z]; };
      G.obj(() => {
        G.pen(M.PAINT, C.yellow, 0.4); for (const q of k > 1 ? [b] : [a, b]) { const y = T(q[0], q[1]); G.thin().cyl([q[0], y - 0.3, q[1]], [q[0], y + h + 0.18, q[1]], 0.018, 0.018, Q.low ? 3 : 5, 2); }
      });
      for (let i = k > 1 ? 1 : 0; i < n; i++) for (const v of [0, 1]) ropes[v].push(p(i / (n - 1), v));
      if ((++posts & 7) === 7) yield;
    }
    G.pen(M.PAINT, hex).web(...ropes); for (const P of ropes) { yield; G.rope(P, 0.012, 1); }
  }
  G.ground = 0;
}
function* buildPiste(G, S, world, Q) {
  const { plan, terrainAt: T, kickers } = world, { marks: m, at, lift, gap } = plan, cx = (d) => at(plan.cx, d), r = rng(plan.seed * 91 + 4), HI = C.orange;
  this_.signs = [];
  // Marker poles down both edges of the groomed run.
  G.ground = T; const step = Q.low ? 32 : 21; let i = 0;
  for (let d = m.park - 20; d < m.finish - 70; d += step, i++) for (const s of [-1, 1]) {
    const x = cx(d) + s * (at(plan.W, d) - 3), z = -d; if (abs(x - lift.at(d)) < 3.5) continue;
    G.obj(() => G.at([x, T(x, z), z], [i % 4 === 1 ? r.range(-0.35, 0.35) : r() * TAU, r.range(-0.05, 0.05), r.range(-0.05, 0.05)], () => {
      G.pen(M.PAINT, C.ink, 0.5).thin(); G.cyl([0, -0.25, 0], [0, 1.62, 0], 0.022, 0.022, 6, 0); G.pen(M.PAINT, C.orange, 0.45).thin(); G.cyl([0, 1.62, 0], [0, 2.12, 0], 0.024, 0.022, 6, 2); G.pen(M.PAINT, C.snow, 0.3).thin(); G.cyl([0, 1.50, 0], [0, 1.60, 0], 0.024, 0.024, 6, 0);
      if (i % 4 === 1) { const k = [0, 1, 2, 3][(i >> 2) % 4], R = [PRINT.disc[0] + (k % 2) * 128 + 8, PRINT.disc[1] + (k >> 1) * 128 + 8, 112, 112]; for (const f of [0, 1]) G.at([0, 1.86, 0], f * PI, () => { G.pen(M.PRINT, 0xffffff, 0.4); G.at([0, 0, 0.026], 0, () => { const id = Array.from({ length: 16 }, (_, j) => { const a = (j / 16) * TAU; return G.v(cos(a) * 0.21, sin(a) * 0.21, 0, 0, 0, 1, ...at01(R, 0.5 + cos(a) * 0.5, 0.5 - sin(a) * 0.5)); }); for (let j = 1; j < 15; j++) G.tri(id[0], id[j], id[j + 1]); }); }); }
    }));
  }
  yield;
  // The big one gets banners.
  const K = kickers.find((k) => k.mega); if (K) for (const s of [-1, 1]) [-1.5, -10.5, -19.5].forEach((a, k) => {
    const b = s * (K.w / 2 + 2.1), x = K.x + K.fx * a - K.fz * b, z = K.z + K.fz * a + K.fx * b, y = T(x, z); S.obj(() => bank(S, T, x, z, () => 0.05, () => 0.2, 0.5, 9)); G.obj(() => feather(G, [PRINT.flagA, PRINT.flagC, PRINT.flagB][k], 7.6 - k * 0.5, 1.5, 0.12, [x, y, z]));
  });
  // Floodlights: where the level asks for them, each looking at `to` or else across the run, or first on one side and then on the other.
  if (plan.lamps) for (const { d, u, to = { d: d + 3, u: 0 }, h = 11, power = 3.4, hue } of plan.lamps) { const x = cx(d) + u; mast(G, S, T, x, -d, Math.atan2(cx(to.d) + to.u - x, d - to.d), h, 72, power, Q, hue); yield; } // close by, so less bright
  else for (let d = m.park - 8, k = 0; d < m.finish - 90; d += Q.low ? 120 : 82, k++) for (let t = 0; t < 8; t++) {
    const s = k & 1 ? 1 : -1, e = d + t * 4, x = cx(e) + s * (at(plan.W, e) + 1.2), z = -e; if (abs(x - lift.at(e)) < 5 || (gap && e > gap.d0 - 8 && e < gap.d1 + 8)) continue; let ok = true; world.treesNear(x, z, 2.5, () => { ok = false; }); if (!ok) continue;
    mast(G, S, T, x, z, Math.atan2(-s, -0.12), 11, 72, 5.5, Q); yield; break;
  }
  // Signs, wherever the trees leave room for one.
  const free = (x, z) => { let ok = true; world.treesNear(x, z, 3.2, () => { ok = false; }); world.rocksNear(x, z, 4.5, () => { ok = false; }); return ok; };
  // The names of the zones are on the arches (signs.js). This one is for what has no arch.
  for (const [R, d0, side, hh] of [[PRINT.slow, m.finish - 96, 1, 1.6]]) {
    for (let k = 0; k < 14; k++) { const d = d0 - k * 3, u = side * min(at(plan.W, d) * 0.62, 17) * (1 - k * 0.02), x = cx(d) + at(plan.flow, d) * 0.5 + u, z = -d; if (!free(x, z)) continue; const a = R[2] / R[3], h = 0.95; signpost(G, S, T, x, z, -side * 0.22, R, h * a, h, hh); this_.signs.push([x, T(x, z), z]); break; }
  }
  // The groomer, as steep as the ground under it.
  if (world.groomer) {
    const { x, z, yaw } = world.groomer, e = 1.8, gx = (T(x + e, z) - T(x - e, z)) / (2 * e), gz = (T(x, z + e) - T(x, z - e)) / (2 * e), fx = -sin(yaw), fz = -cos(yaw), pitch = Math.atan(gx * fx + gz * fz), roll = Math.atan(gx * cos(yaw) - gz * sin(yaw));
    G.obj(() => G.at([x, T(x, z) - 0.04, z], [yaw, pitch, roll], () => groomer(G, Q))); this_.cat = [x, T(x, z), z];
  }
  G.ground = 0;
}
const this_ = {}; // where things ended up, for the dev page

// A snowcat, nose towards -z: blade, wide tracks with aluminium cleats, cab, tiller.
function groomer(G, Q) {
  const loop = [[-2.15, 0.02], [2.0, 0.02], [2.62, 0.42], [2.62, 0.72], [2.25, 1.0], [-2.4, 1.0], [-2.75, 0.74], [-2.75, 0.46]], len = loop.map((p, i) => { const q = loop[(i + 1) % 8]; return hypot(q[0] - p[0], q[1] - p[1]); }), dark = 0x202428;
  for (const s of [-1, 1]) G.at([s * 1.52, 0, 0], PI / 2, () => {
    G.pen(M.PAINT, 0x1b1c1f, 0.85); G.prism(loop, -0.68, 0.68, 0.03); G.pen(M.PAINT, 0x2b3035, 0.6); for (let k = 0; k < 5; k++) G.cyl([-1.9 + k * 0.95, 0.50, s * 0.60], [-1.9 + k * 0.95, 0.50, s * 0.73], 0.40, 0.40, Q.low ? 8 : 14, 3);
    G.pen(M.PAINT, C.red, 0.4); for (let k = 0; k < 5; k++) G.cyl([-1.9 + k * 0.95, 0.50, s * 0.72], [-1.9 + k * 0.95, 0.50, s * 0.75], 0.17, 0.17, 8, 3);
    G.close(() => { G.pen(M.STEEL, C.zinc, 0.45); for (let i = 0; i < 8; i++) { const p = loop[i], q = loop[(i + 1) % 8], n = max(1, round(len[i] / 0.23)), a = Math.atan2(q[1] - p[1], q[0] - p[0]); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; G.at([lerp(p[0], q[0], t), lerp(p[1], q[1], t), 0], [0, 0, a], () => G.box(0, -0.03, 0, 0.05, 0.06, 1.46, 0)); } } });
  });
  const side = (poly, x, b = 0.04) => G.at([0, 0, 0], PI / 2, () => G.prism(poly, -x, x, b)), pipe = (P, r, n = 6) => G.tube(P, r, n, 3); // side: a profile in (towards the nose, up)
  G.pen(M.PAINT, dark, 0.6); side([[-2.5, 0.45], [2.4, 0.45], [2.4, 1.15], [-2.5, 1.15]], 0.84);
  // Body: mudguards over the tracks, a low nose, a load bed behind.
  G.pen(M.PAINT, C.red, 0.24, 0.6); side([[-2.62, 1.10], [2.45, 1.10], [2.64, 1.30], [2.36, 1.50], [0.9, 1.60], [-2.62, 1.60]], 2.08, 0.06); G.pen(M.PAINT, dark, 0.5); side([[2.40, 1.04], [2.60, 1.08], [2.74, 1.24], [2.60, 1.32]], 1.9, 0.02);
  for (const s of [-1, 1]) G.at([s * 2.086, 1.35, 0.95], s * PI / 2, () => { G.pen(M.PRINT, 0xffffff, 0.3); G.sheet(2, 2, (u, v) => [(u - 0.5) * 1.68, (0.5 - v) * 0.42, 0], { uv: (u, v) => at01(PRINT.cat, u, v), flip: -1 }); });
  G.at([0, 1.36, 2.63], 0, () => { G.pen(M.PAINT, dark, 0.6); G.box(0, 0, 0, 3.9, 0.30, 0.02, 0.005); G.pen(M.PRINT, 0xffffff, 0.35); G.sheet(2, 2, (u, v) => [(u - 0.5) * 1.75, (0.5 - v) * 0.28, 0.016], { uv: (u, v) => at01(PRINT.cat, u, lerp(0.11, 0.77, v)), flip: -1 }); G.pen(M.LAMP, 0xff2a18, 0.25); for (const s of [-1, 1]) G.box(s * 1.72, 0, 0.02, 0.22, 0.10, 0.03, 0.01); });
  // Cab: a red frame round big panes, dark roof.
  G.pen(M.PAINT, C.red, 0.24, 0.3); side([[-0.80, 1.56], [2.12, 1.50], [1.80, 2.22], [1.34, 2.84], [-0.62, 2.88], [-0.88, 2.55]], 1.02, 0.08); G.pen(M.PAINT, dark, 0.45, 0.9); side([[-0.72, 2.86], [1.38, 2.82], [1.30, 2.95], [-0.62, 2.99]], 1.05, 0.04);
  G.pen(M.PAINT, 0x0b1114, 0.05); for (const s of [-1, 1]) for (const [x0, x1, x2] of [[0.62, 1.80, 1.30], [-0.58, 0.50, 0.50]]) G.at([s * 1.022, 0, 0], PI / 2, () => G.prism([[x0, 1.72], [x1, 1.72], [lerp(x1, x2, 0.45), 2.20], [x2, 2.70], [x0, 2.70]], -0.008, 0.008, 0));
  const glass = (P, n) => G.quad(...P.map((p) => G.v(p[0], p[1], p[2], ...n, p[0], p[1]))); glass([[-0.90, 1.68, -2.055], [0.90, 1.68, -2.055], [0.90, 2.22, -1.815], [-0.90, 2.22, -1.815]], [0, 0.42, -0.9]); glass([[-0.90, 2.24, -1.80], [0.90, 2.24, -1.80], [0.90, 2.74, -1.43], [-0.90, 2.74, -1.43]], [0, 0.6, -0.8]); glass([[-0.80, 1.80, 0.875], [0.80, 1.80, 0.875], [0.80, 2.50, 0.895], [-0.80, 2.50, 0.895]], [0, 0, 1]);
  // Engine cover, exhaust, rails round the bed, mirrors.
  G.pen(M.PAINT, 0x2a2f33, 0.55, 0.5); G.box(0, 1.76, 1.35, 1.9, 0.36, 0.85, 0.05); G.pen(M.STEEL, 0x7c8083, 0.4); G.cyl([0.82, 1.7, 1.15], [0.82, 2.95, 1.18], 0.07, 0.07, 9, 2); G.pen(M.PAINT, dark, 0.6); G.cyl([0.82, 2.0, 1.155], [0.82, 2.55, 1.165], 0.10, 0.10, 9, 3);
  G.close(() => { G.pen(M.PAINT, 0x14171a, 0.7); for (let k = 0; k < 5; k++) G.box(-0.2, 1.955, 1.05 + k * 0.14, 1.3, 0.02, 0.06, 0); G.pen(M.STEEL, C.zinc, 0.45).thin(); const y = 2.12; pipe([[-1.95, y, 1.05], [-1.95, y, 2.55], [1.95, y, 2.55], [1.95, y, 1.05]], 0.022); for (const [x, z] of [[-1.95, 1.05], [-1.95, 2.55], [-0.65, 2.55], [0.65, 2.55], [1.95, 2.55], [1.95, 1.05]]) pipe([[x, 1.58, z], [x, y, z]], 0.02, 5);
    G.pen(M.PAINT, dark, 0.5); for (const s of [-1, 1]) { pipe([[s * 1.0, 2.6, -1.35], [s * 1.55, 2.72, -1.75], [s * 1.55, 2.2, -1.78]], 0.016, 5); G.box(s * 1.55, 2.42, -1.80, 0.20, 0.36, 0.05, 0.02); } });
  G.pen(M.PAINT, dark, 0.5); G.box(0, 3.03, -1.05, 1.9, 0.08, 0.12, 0.02); G.pen(M.LAMP, 0xfff0d0, 0.8); for (let k = 0; k < 6; k++) G.box(-0.78 + k * 0.312, 3.12, -1.09, 0.20, 0.13, 0.10, 0.02); for (const s of [-1, 1]) G.box(s * 1.62, 1.30, -2.60, 0.34, 0.12, 0.06, 0.02); G.pen(M.LAMP, 0xff8a1e, 1); G.at([-0.6, 2.98, 0.35], 0, () => G.lathe([[0.08, 0], [0.08, 0.12], [0.05, 0.17], [0, 0.18]], 8));
  G.lamp([0, 3.0, -1.6], 46, 4, { hue: [1, 0.88, 0.70], dir: [0, -0.24, -1], cone: 0.45, haze: 0.01 }); G.lamp([-0.6, 3.3, 0.35], 8, 1.6, { hue: [1, 0.38, 0.06], haze: 0.05 });
  // Blade: a curved plate with wings, carried on two arms.
  const wing = (w) => smooth(0.70, 1, w) * 0.5, face = (v) => { const a = lerp(-0.75, 0.75, v); return [0.62 + sin(a) * 0.85, -3.97 + cos(a) * 0.837]; }; G.pen(M.PAINT, C.yellow, 0.4, 0.25);
  G.sheet(Q.low ? 5 : 11, 7, (u, v) => { const [y, z] = face(1 - v); return [(u - 0.5) * 5.0, y, z - wing(abs(u * 2 - 1))]; }, { two: true, flip: -1 }); G.pen(M.STEEL, C.steel, 0.35); G.box(0, 0.09, -3.385, 3.4, 0.14, 0.05, 0.01); G.pen(M.PAINT, dark, 0.5, 0.3); for (const s of [-1, 1]) G.box(s * 0.75, 0.62, -2.64, 0.16, 0.18, 0.80, 0.02, 2); G.box(0, 0.66, -2.98, 2.4, 0.42, 0.10, 0.02); G.pen(M.STEEL, 0xc8ccd0, 0.2); for (const s of [-1, 1]) G.cyl([s * 0.4, 0.95, -2.5], [s * 0.5, 0.85, -2.98], 0.035, 0.035, 8, 3);
  // Tiller and comb.
  G.pen(M.PAINT, dark, 0.55, 0.5); G.at([0, 0, 0], PI / 2, () => G.prism([[-3.25, 0.10], [-3.15, 0.48], [-3.50, 0.58], [-3.85, 0.42], [-3.98, 0.10]], -2.3, 2.3, 0.04)); for (const s of [-1, 1]) G.box(s * 0.45, 0.62, 2.95, 0.14, 0.14, 0.8, 0.02); G.pen(M.PAINT, C.yellow, 0.4, 0.2); G.box(0, 0.585, 3.50, 4.5, 0.05, 0.10, 0.01); G.pen(M.PAINT, 0x2b2f33, 0.75); G.sheet(Q.low ? 2 : 9, 3, (u, v) => [(u - 0.5) * 4.6, 0.20 - v * 0.17, 3.95 + v * 0.75], { two: true });
}

// ==== the start ======================================================================================
function buildStart(G, S, world, Q, crowd) {
  const { plan, terrainAt: T } = world, cx = (d) => plan.at(plan.cx, d), P = (u, d, h = 0) => { const x = cx(d) + u; return [x, T(x, -d) + h, -d]; }, r = rng(plan.seed + 12), X = cx(0) + plan.at(plan.flow, 0) - cx(0); G.ground = T;
  // Two posts and a wand to kick out of the way.
  for (const s of [-1, 1]) { const p = P(X + s * 0.95, -4.3); S.obj(() => bank(S, T, p[0], p[2], () => 0.05, () => 0.1, 0.25, 8)); G.obj(() => { G.pen(M.PAINT, C.red, 0.35, 0.4); G.box(p[0], p[1] + 0.3, p[2], 0.10, 1.2, 0.10, 0.015, 1); G.pen(M.PAINT, C.snow, 0.3); G.box(p[0], p[1] + 0.72, p[2], 0.106, 0.10, 0.106, 0.012, 1); G.pen(M.PAINT, 0x202428, 0.4).thin(); G.cyl([p[0] - s * 0.05, p[1] + 0.52, p[2]], [p[0] - s * 0.62, p[1] + 0.50, p[2] - 0.25], 0.011, 0.009, 5, 2); }); }
  // Hut, on the lee side of the summit.
  const h = P(11.5, -8), corner = [[-1.8, -2], [1.8, -2], [-1.8, 2], [1.8, 2]].map(([a, b]) => T(h[0] + a, h[2] + b)), y = lerp(min(...corner), max(...corner), 0.4), yaw = -0.95;
  S.obj(() => bank(S, T, h[0], h[2], (a) => { const c = cos(yaw), s = sin(yaw), x = cos(a) * c - sin(a) * s, z = cos(a) * s + sin(a) * c; return min(1.75 / max(abs(x), 1e-3), 2.05 / max(abs(z), 1e-3)); }, (a) => 0.6 + 0.35 * cos(a - 0.6), 1.3, 20));
  G.obj(() => G.at([h[0], y, h[2]], yaw, () => { cabin(G, 3.3, 3.9, 2.5, Q, 0x7d4c2a); G.at([0, 2.62, -2.32], PI, () => G.panel(PRINT.start, 2.5, 0.62, { thick: 0.05, back: C.dark })); G.close(() => icicles(G, [-1.98, 2.36, -2], [-1.98, 2.36, 2], 16, r, 0.4)); }));
  crowd.push([...P(7.6, -5.2, -0.02), -1.1, 0.31, 1.0, 0.03, 0], [...P(8.5, -4.6, -0.02), -1.7, 0.77, 0.94, 0.05, 0]);
  // Prayer flags from the hut to a pole and on to a cairn.
  const a = P(9.6, -5.4, 4.1), b = P(12.4, 9, 3.3), c = P(21, 1, 1.3); G.obj(() => {
    G.pen(M.WOOD, 0x8a6a48, 0).thin(); G.tube([[a[0], a[1] - 4.4, a[2]], a], 0.05, 6, 2); G.tube([[b[0], b[1] - 3.6, b[2]], b], 0.05, 6, 2);
    const cols = [0x1f66ad, 0xf0efe8, 0xcf2e24, 0x23934a, 0xffc21a]; let k = 0; for (const [p, q, n, sag] of [[a, b, 28, 0.9], [b, c, 21, 0.55]]) { const L = (t) => { const v = mix3(p, q, t); v[1] -= 4 * sag * t * (1 - t); return v; }; G.pen(M.PAINT, 0xd8d4c8).rope(Array.from({ length: 13 }, (_, i) => L(i / 12)), 0.006);
      const w = 0.34 / dist(p, q); for (let i = 0; i < n; i++, k++) { const t = (i + 0.5) / n, e = L(t - w / 2), f = L(t + w / 2); G.pen(M.CLOTH, cols[k % 5], 0.2); G.sheet(3, 3, (u, v) => { const o = mix3(e, f, u); o[1] -= v * 0.38; return o; }, { two: true, hang: (u, v) => v * 0.8 }); } }
  });
  G.obj(() => { for (let k = 0; k < 14; k++) { const lay = [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3][k], a = k * 2.4, R = [0.5, 0.34, 0.2, 0.05][lay]; G.pen(M.STONE, [0x7f7d78, 0x6d6c6a, 0x8b867c][k % 3], 0.8, 0.9); G.at([c[0] + cos(a) * R, c[1] - 1.25 + lay * 0.30, c[2] + sin(a) * R], [a * 3, r.range(-0.15, 0.15), r.range(-0.15, 0.15)], () => G.prism(Array.from({ length: 6 }, (_, j) => { const q = (j / 6) * TAU, l = r.range(0.24, 0.38); return [cos(q) * l, sin(q) * l * 0.45]; }), -0.24, 0.24, 0.05)); } });
  // A cross stands on the very top.
  const t = P(-14, -15); S.obj(() => bank(S, T, t[0], t[2], () => 0.3, () => 0.5, 0.9, 12)); G.obj(() => G.at(t, 0.25, () => { G.pen(M.WOOD, 0x6b4a2e, 0, 0.8); G.box(0, 1.5, 0, 0.22, 4.4, 0.22, 0.02, 1); G.box(0, 2.75, 0, 1.7, 0.22, 0.20, 0.02, 0); G.pen(M.STEEL, C.zinc); for (const s of [-1, 1]) G.rope([[s * 0.1, 2.6, 0], [s * 1.9, -0.2, 1.1]], 0.008); }));
  G.ground = 0;
}

// Lamps on poles round the finish.
function lampPosts(G, S, world, Q) {
  const { plan, terrainAt: T } = world, f = plan.marks.finish; G.ground = T;
  const run = (u, o, h, reach, power) => { const x = plan.at(plan.cx, f + o) + u, z = -(f + o); mast(G, S, T, x, z, Math.atan2(-u, -o * 0.4), h, reach, power, Q); }; run(-24.5, -20, 9, 52, 2.8); run(24.5, -20, 9, 52, 2.8); run(-26, 34, 9, 52, 2.8); run(26, 34, 9, 52, 2.8);
  for (const [u, o] of [[-24, 10], [-25, 60], [26, 74], [-44, 40], [40, 100], [-34, 96]]) { const x = plan.at(plan.cx, f + o) + u, z = -(f + o), y = T(x, z); S.obj(() => bank(S, T, x, z, () => 0.1, () => 0.22, 2.4, Q.low ? 8 : 14)); G.obj(() => G.at([x, y, z], 0, () => { G.pen(M.PAINT, 0x1c2a26, 0.45).thin(); G.cyl([0, -0.4, 0], [0, 4.2, 0], 0.07, 0.045, 8, 0); G.lathe([[0.05, 4.15], [0.16, 4.25], [0.2, 4.62], [0.05, 4.78], [0, 4.80]], 8); G.pen(M.LAMP, 0xffc27a, 1); G.lathe([[0.14, 4.28], [0.175, 4.60]], 8); G.lamp([0, 4.1, 0], 15, 3.2); G.pillow(0, 4.75, 0, 0.3, 0.3, 0.14, 5, 5); })); }
  G.ground = 0;
}

// ==== lights on the valley floor =====================================================================
// Seen from high up through the gaps in the cloud. Opaque points, bright enough for bloom to give them their glow.
const LIGHT_VS = FRAME_GLSL + `
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aCol; out vec3 vC;
void main(){ gl_Position=uViewProj*vec4(aPos.xyz,1.0); float d=distance(uCam.xyz,aPos.xyz), px=aPos.w*uRes.y/d, lo=max(1.6,uRes.y/600.0);
  gl_PointSize=clamp(px,lo,lo*4.0); vC=aCol.rgb*aCol.rgb*clamp(px/lo,0.42,1.0)*(0.86+0.14*sin(uCam.w*2.3+aCol.a*90.0)); }`;
const LIGHT_FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vC; out vec4 oC;
void main(){ vec2 q=gl_PointCoord-0.5; if (dot(q,q)>0.25) discard; oC=finish(vC*26.0*max(uMood.x*0.5,uMood.y*0.26),1.0); }`;
// Towns, hamlets and the road between them on the valley floor, as points of light. They belong where someone at the gate can see them.
function* valleyLights(world, G, Q) {
  const { plan, region } = world, f = plan.marks.finish, r = rng(plan.seed * 7 + 3), n = Q.low ? 200 : 480, D = new Float32Array(n * 5), U = new Uint8Array(D.buffer); let k = 0;
  const low = (x, z) => region.at(x, z), flat = (x, z) => hypot(low(x + 40, z) - low(x - 40, z), low(x, z + 40) - low(x, z - 40)) / 80;
  const eyes = [[0, 2], [f * 0.56, 1], [f * 0.84, 1]].map(([d, w]) => { const x = plan.at(plan.cx, d); return [x, world.terrainAt(x, -d) + 2.4, -d, w]; });
  const ground = (x, z) => (z > -f - 300 && abs(x) < 300 ? world.terrainAt(x, z) : low(x, z));
  const seen = (x, z) => { const y = low(x, z) + 9; let s = 0; for (const e of eyes) { let ok = e[3]; for (let i = 1; i < 44 && ok; i++) { const t = (i / 44) ** 1.5; if (ground(lerp(e[0], x, t), lerp(e[2], z, t)) > lerp(e[1], y, t) + 1) ok = 0; } s += ok; } return s; };
  let c = []; for (let i = 0; i < 800; i++) { if ((i & 127) === 127) yield; const o = r.range(650, 7600), x = r.range(-0.42, 0.42) * (o + f * 0.6), z = -f - o; c.push([low(x, z) + flat(x, z) * 700 + abs(x) * 0.02, x, z]); }
  c.sort((a, b) => a[0] - b[0]); c.length = 220; for (const q of c) { q[0] -= seen(q[1], q[2]) * 70; if (c.indexOf(q) % 8 === 7) yield; } c.sort((a, b) => a[0] - b[0]);
  const homes = []; for (const q of c) { if (homes.length > (Q.low ? 8 : 11)) break; if (homes.every((h) => hypot(h[1] - q[1], h[2] - q[2]) > (homes.length < 4 ? 900 : 480))) homes.push(q); }
  const put = (x, z, s, warm) => { if (k >= n) return; const o = k * 5; D[o] = x; D[o + 1] = low(x, z) + 7; D[o + 2] = z; D[o + 3] = s; const q = o * 4 + 16; U[q] = 255; U[q + 1] = warm ? r.range(168, 205) : 238; U[q + 2] = warm ? r.range(86, 128) : 222; U[q + 3] = r() * 255; k++; };
  homes.forEach((h, i) => {
    const town = i < 4, L = town ? r.range(300, 460) : r.range(90, 170), a = r.range(-0.5, 0.5), dx = cos(a), dz = sin(a), step = Q.low ? 2 : 1;
    // A main street, side streets off it, and houses scattered round them.
    const street = (x, z, ux, uz, len, gap) => { for (let t = -len; t <= len; t += gap * r.range(0.8, 1.25) * step) put(x + ux * t + r.range(-7, 7), z + uz * t + r.range(-7, 7), r.range(1.7, 3.2) * (1.15 - 0.5 * abs(t) / len), r() < 0.88); };
    street(h[1], h[2], dx, dz, L, town ? 26 : 30); if (town) for (let j = 0; j < 4; j++) { const t = r.range(-0.7, 0.7) * L; street(h[1] + dx * t, h[2] + dz * t, -dz * 0.9 + dx * 0.3, dx * 0.9 + dz * 0.3, r.range(110, 230) * (1 - abs(t) / L * 0.6), 34); }
    for (let j = 0; j < (town ? 16 : 5) / step; j++) { const b = r() * TAU, q = L * r.range(0.2, 1.1); put(h[1] + cos(b) * q, h[2] + sin(b) * q * 0.7, r.range(1.4, 2.4), r() < 0.8); }
    if (town) G.lamp([h[1], low(h[1], h[2]) + 30, h[2]], 420, 2.6, { haze: 1 }); // and the air over it glows
  });
  for (let i = 1; i < homes.length && i < 7; i++) { const p = homes[i - 1 >> 1], h = homes[i], l = hypot(p[1] - h[1], p[2] - h[2]), b = r.range(-0.14, 0.14) * l; for (let t = 0.08; t < 0.95; t += (Q.low ? 260 : 130) / l) { const s = sin(t * PI) * b; put(lerp(p[1], h[1], t) + (h[2] - p[2]) / l * s, lerp(p[2], h[2], t) - (h[1] - p[1]) / l * s, 1.5, true); } }
  const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, k * 5), gl.STATIC_DRAW);
  const mesh = new Mesh({ mode: gl.POINTS, count: k, attrs: [{ loc: 0, size: 4, buffer, stride: 20 }, { loc: 1, size: 4, type: gl.UNSIGNED_BYTE, norm: true, buffer, stride: 20, offset: 16 }] }); mesh.buffers.push(buffer); return mesh;
}

// ==== people =========================================================================================
// Feet at the origin, facing +z, 1.78 m tall. The vertex shader dresses them (slot: 1 jacket, 2 trousers, 3 hat, 4 skin, 5 hair, 6 flag, 7 rucksack)
// and moves their limbs (part: 1 2 left arm, 3 4 right arm, 5 head, 7 legs). Parts from 6 up that not everybody has: 6 rucksack,
// 8 bobble, 9 flag in the right hand, 10 ponytail, 11 sunglasses, 12 goggles pushed up on the hat.
// lod 0 within a few metres, 1 the plain one, 2 a figure of about a hundred triangles for wide shadow maps and the far end of the crowd.
// Every level has fewer corners on the same outline, so it lies inside the one before and cannot shade it in patches.
function person(lod, seated) {
  const near = lod === 0, lean = lod === 2, G = new Geo(2048), n = near ? 10 : lean ? 5 : 6, m = near ? 7 : lean ? 3 : 4, as = (slot, part = 0, par = 0.82, hex = 0xffffff) => { G.pen(M.WEAR, hex, par); G.slot = slot + part * 16; return G; }, pick = (a, b) => (near ? a : b);
  // An upright body from rings: height, half width, half depth, how far forward. Slightly squared off.
  const rings = (R, k = n) => {
    const P = [], e = 2 / 2.5; for (const [y, rx, rz, zo = 0] of R) for (let i = 0; i < k; i++) { const a = (i / k) * TAU, c = cos(a), s = sin(a); P.push(sign(c) * abs(c) ** e * rx, y, sign(s) * abs(s) ** e * rz + zo); }
    const N = gridNormals(P, k, R.length, 1, true), mid = (R.length >> 1) * k, f = P[mid * 3] * N[mid * 3] < 0 ? -1 : 1, id = []; let len = 0;
    R.forEach(([y, rx], j) => { if (j) len += hypot(y - R[j - 1][0], (rx - R[j - 1][1]) * 0.7); for (let i = 0; i <= k; i++) { const o = (j * k + (i % k)) * 3; id.push(G.v(P[o], P[o + 1], P[o + 2], N[o] * f, N[o + 1] * f, N[o + 2] * f, len, (i / k) * TAU * 0.19)); } });
    G.grid(id, k + 1, R.length);
  };
  as(1); rings(pick([[0.80, 0.165, 0.125], [0.772, 0.196, 0.148], [0.80, 0.212, 0.160], [0.875, 0.208, 0.156], [0.93, 0.198, 0.146], [1.06, 0.210, 0.152], [1.24, 0.232, 0.156, 0.004], [1.36, 0.222, 0.140], [1.43, 0.182, 0.118, -0.004], [1.485, 0.10, 0.094]], lean ? [[0.80, 0.20, 0.15], [1.30, 0.226, 0.150], [1.50, 0.09, 0.09]] : [[0.775, 0.20, 0.15], [0.92, 0.20, 0.147], [1.24, 0.232, 0.156], [1.40, 0.205, 0.128], [1.49, 0.09, 0.09]]));
  if (!lean) rings(pick([[1.465, 0.092, 0.092], [1.505, 0.104, 0.106, 0.004], [1.56, 0.106, 0.110, 0.008], [1.566, 0.086, 0.09, 0.008]], [[1.47, 0.10, 0.10], [1.56, 0.104, 0.108, 0.006]]));
  if (near) G.at([0, 1.462, -0.098], [0, 0.42, 0], () => G.scaled(1, 1, 0.62, () => G.lathe([[0.06, -0.075], [0.128, -0.045], [0.146, 0.005], [0.118, 0.055], [0.06, 0.07]], 9))); // hood
  for (const s of [-1, 1]) {
    const p = s < 0 ? 1 : 3, arm = (P, R, cap = 0) => G.tube(P, (t, i) => R[i], m, cap);
    as(1, p); if (near) arm([[s * 0.150, 1.432, 0], [s * 0.192, 1.402, 0], [s * 0.222, 1.30, 0], [s * 0.236, 1.15, 0], [s * 0.238, 1.095, 0.003], [s * 0.238, 1.068, 0.004]], [0.050, 0.077, 0.077, 0.069, 0.056, 0.012]); else if (lean) arm([[s * 0.19, 1.42, 0], [s * 0.237, 1.09, 0]], [0.074, 0.058]); else arm([[s * 0.18, 1.425, 0], [s * 0.214, 1.34, 0], [s * 0.237, 1.09, 0]], [0.06, 0.077, 0.058]);
    as(1, p + 1); if (near) arm([[s * 0.237, 1.185, 0], [s * 0.237, 1.145, 0], [s * 0.240, 1.05, 0.010], [s * 0.244, 0.935, 0.025], [s * 0.244, 0.905, 0.029]], [0.014, 0.060, 0.068, 0.058, 0.049], 2); else arm([[s * 0.237, 1.16, 0], [s * 0.244, lean ? 0.80 : 0.905, 0.028]], [0.064, 0.052], lean ? 0 : 2);
    as(0, p + 1, 0.7, 0x202329); if (lean) ; else if (near) { arm([[s * 0.244, 0.915, 0.028], [s * 0.246, 0.885, 0.033], [s * 0.246, 0.83, 0.042], [s * 0.244, 0.782, 0.050]], [0.046, 0.053, 0.050, 0.018], 2); G.tube([[s * 0.222, 0.878, 0.062], [s * 0.212, 0.835, 0.088]], (t) => lerp(0.021, 0.015, t), 4, 2); } else arm([[s * 0.245, 0.91, 0.03], [s * 0.246, 0.79, 0.046]], [0.054, 0.034], 2);
    // Legs, a little apart and never quite straight.
    as(2, 7, 0.86); const L = seated ? [[s * 0.088, 0.87, -0.05], [s * 0.108, 0.862, 0.20], [s * 0.125, 0.862, 0.44], [s * 0.132, 0.72, 0.535], [s * 0.138, 0.44, 0.56]] : [[s * 0.086, 0.90, -0.004], [s * 0.098, 0.70, 0.010], [s * 0.112, 0.49, 0.024], [s * 0.126, 0.29, 0.0], [s * 0.134, 0.105, -0.014]], W = [0.112, 0.110, 0.092, 0.090, 0.106];
    if (near) arm(L, W); else arm([L[0], L[2], lean ? [L[4][0], L[4][1] - 0.10, L[4][2]] : L[4]], [0.112, 0.094, 0.106]);
    const b = L[4]; as(0, 7, 0.6, 0x25282e); G.at([b[0], b[1] - 0.105, b[2] + 0.02], -PI / 2 + s * 0.24, () => (near ? G.prism([[-0.100, 0.012], [-0.090, 0], [0.165, 0], [0.200, 0.030], [0.188, 0.072], [0.05, 0.175], [-0.070, 0.175]], -0.058, 0.058, 0.014) : lean ? 0 : G.box(0.035, 0.055, 0, 0.31, 0.11, 0.11, 0)));
  }
  // Head
  as(4, 5, 0.55); rings(pick([[1.525, 0.032, 0.036, 0.022], [1.543, 0.056, 0.062, 0.020], [1.585, 0.076, 0.088, 0.012], [1.64, 0.084, 0.099, 0.004], [1.70, 0.086, 0.100, 0]], lean ? [[1.50, 0.06, 0.07, 0.01], [1.70, 0.086, 0.100]] : [[1.53, 0.045, 0.05, 0.02], [1.60, 0.080, 0.092, 0.008], [1.70, 0.086, 0.100]]), pick(9, 5));
  as(5, 5, 0.75); if (!lean) rings([[1.575, 0.074, 0.074, -0.030], [1.62, 0.0895, 0.090, -0.022], [1.70, 0.0895, 0.092, -0.018]], pick(8, 5));
  if (near) { as(4, 5, 0.5); G.at([0, 1.630, 0.100], [0, -0.25, 0], () => G.scaled(0.017, 0.030, 0.024, () => G.lathe([[0, -1], [0.85, -0.55], [0.7, 0.2], [0, 1]], 6))); }
  if (seated) { as(3, 5, 0.3); rings(pick([[1.60, 0.100, 0.108, -0.020], [1.61, 0.112, 0.122, -0.018], [1.70, 0.120, 0.136, -0.010], [1.755, 0.104, 0.120, -0.010], [1.80, 0.060, 0.072, -0.010], [1.815, 0.004, 0.004, -0.010]], lean ? [[1.62, 0.115, 0.13, -0.014], [1.81, 0.05, 0.05, -0.01]] : [[1.62, 0.115, 0.13, -0.014], [1.72, 0.118, 0.134, -0.01], [1.81, 0.02, 0.02, -0.01]]), pick(10, 6)); as(0, 5, 0.1, 0x1a2430); if (!lean) G.box(0, 1.652, 0.104, 0.172, 0.078, 0.052, pick(0.022, 0)); }
  else {
    as(3, 5, 0.92); rings(pick([[1.664, 0.092, 0.104], [1.672, 0.105, 0.119], [1.716, 0.106, 0.120], [1.724, 0.097, 0.111], [1.765, 0.088, 0.101], [1.800, 0.056, 0.064], [1.815, 0.004, 0.004]], lean ? [[1.665, 0.104, 0.118], [1.81, 0.03, 0.032]] : [[1.668, 0.104, 0.118], [1.725, 0.102, 0.116], [1.81, 0.02, 0.022]]), pick(10, 6));
    as(3, 8, 0.95); if (!lean) G.lathe(pick([[0, 1.803], [0.032, 1.818], [0.040, 1.843], [0.028, 1.868], [0, 1.878]], [[0, 1.80], [0.042, 1.84], [0, 1.88]]), pick(7, 4));
    if (near) { as(0, 11, 0.12, 0x12141a); G.box(0, 1.655, 0.094, 0.160, 0.040, 0.034, 0.010); as(0, 12, 0.1, 0x1c2736); G.box(0, 1.700, 0.114, 0.165, 0.066, 0.046, 0.018); as(5, 10, 0.8); G.tube([[0, 1.63, -0.10], [0, 1.53, -0.145], [0, 1.40, -0.150]], (t) => [0.026, 0.032, 0.008][round(t * 2)], 5, 0); }
  }
  as(7, 6, 0.8); if (near) { G.box(0, 1.17, -0.215, 0.275, 0.40, 0.150, 0.042); G.box(0, 1.385, -0.195, 0.25, 0.085, 0.145, 0.03); as(0, 6, 0.8, 0x1c1f24); for (const s of [-1, 1]) G.tube([[s * 0.095, 1.435, -0.07], [s * 0.115, 1.41, 0.085], [s * 0.125, 1.27, 0.158], [s * 0.135, 1.10, 0.150], [s * 0.19, 1.00, 0.05]], 0.015, 4, 0); } else G.box(0, 1.20, -0.215, 0.27, 0.46, 0.15, 0);
  if (seated) { as(3, 7, 0.35); G.at([-0.06, 0.32, 0.66], [0.42, PI / 2 - 0.20, 0], () => G.prism(slab(0.26, 1.50, 0.125, pick(4, 1)), -0.008, 0.008, 0.003)); }
  else { as(0, 9, 0.6, 0xd8c39a); G.tube([[0.246, 0.90, 0.030], [0.246, 0.42, 0.085]], 0.009, pick(5, 3), 0); G.pen(M.CLOTH, 0xffffff, 0.2); G.slot = 6 + 9 * 16; G.sheet(pick(5, 3), pick(4, 2), (u, v) => [0.246 + u * 0.36, lerp(0.42, 0.66, v), lerp(0.085, 0.057, v)], { two: true, hang: (u) => u * 0.55 }); }
  if (near) G.bake(0, 0, 0, 0.05, 0.4, 0.55);
  return G;
}

// ==== lamps ==========================================================================================
// Real light from the few hundred bulbs on the mountain, added over the finished picture. The depth of a pixel says where it is and
// which way it faces; how bright it already is under the open sky says how much light it gives back. Runs after the air, before the spray.
const GLOW_VS = FRAME_GLSL + `
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aCol; layout(location=2) in vec4 aDir; // place, reach; colour, haze; aim, cosine of the cone
uniform float uPower, uFlood; flat out vec4 vL, vC, vD;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; vec3 d=aPos.xyz-uCam.xyz; float l=length(d), R=aPos.w, on=uPower*smoothstep(R*20.0+260.0,R*12.0+130.0,l)*exp(-uFog.w*max(l-uFog.y,0.0)); if (R>40.0 && R<100.0) on*=uFlood;
  vL=vec4(d,R); vC=vec4(aCol.rgb*on,aCol.a); vD=aDir;
  if (on<=0.002) { gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  if (l<R*1.2) { gl_Position=vec4(q,0.0,1.0); return; } // inside it, or nearly: it may be anywhere in the picture
  vec3 f=d/l, r=normalize(cross(f,vec3(0.0,1.0,0.0))+vec3(1e-5,0.0,0.0)), u=cross(r,f); gl_Position=uViewProj*vec4(aPos.xyz+(r*q.x+u*q.y)*R/sqrt(1.0-R*R/(l*l)),1.0);
}`;
const GLOW_FS = FRAME_GLSL + DEPTH_GLSL + `
flat in vec4 vL, vC, vD; out vec4 o; uniform sampler2D uDepth, uScene; uniform vec4 uGap; uniform vec3 uRimA, uRimB; // the crevasse: middle x, half width, z of both lips; their heights across the slope, as parabolas
vec3 at(vec2 uv){ return viewRay(uv)*linZ(textureLod(uDepth,uv,0.0).r); } // from the eye
vec3 scene(vec2 uv){ vec3 s=textureLod(uScene,uv,0.0).rgb; return s/max(1.0-max(s.r,max(s.g,s.b)),0.0025); }
vec3 albedo(vec3 s){ return clamp(s/((uSH[0]+uSH[1]-uSH[6]-uSH[8]).rgb*uSunCol.w),0.02,0.90); } // against what a white thing out here would look like
// The direction a surface runs in, from the points on both sides. The shortest of the three ways to measure it stays on one surface,
// at an edge and also where two surfaces show through each other pixel by pixel.
vec3 along(vec3 l, vec3 m, vec3 r){ vec3 a=r-m, b=m-l, c=(r-l)*0.5; if (dot(b,b)<dot(a,a)) a=b; return dot(c,c)<dot(a,a)?c:a; }
// What reaches a surface at p. nl: how squarely it faces the lamp, below zero to work it out from N.
float lit(vec3 p, vec3 N, float nl){
  N=normalize(mix(N,vec3(0.0,1.0,0.0),0.7*smoothstep(0.15,0.7,N.y))); // normals out of the depth are rough; the ground mostly faces up
  vec3 l=vL.xyz-p; float d2=dot(l,l), R=vL.w; if (d2>=R*R) return 0.0;
  float d=sqrt(d2), x=d2/(R*R), fall=(1.0-x*x)*(1.0-x*x)/(1.0+x*7.0); if (nl<0.0) nl=max((dot(N,l)/d+0.3)/1.3,0.0);
  return fall*(nl*0.85+0.15)*(vD.w>-0.9?smoothstep(vD.w,mix(vD.w,1.0,0.75),dot(-l,vD.xyz)/d):1.0);
}
// How deep in the crevasse a place is, 0 to 1. The same lamps glow blue down there.
float pit(vec3 P){
  float g=clamp((P.z-uGap.z)/(uGap.w-uGap.z),0.0,1.0), x=(P.x-uGap.x)/uGap.y, rim=mix(dot(uRimA,vec3(1.0,x,x*x)),dot(uRimB,vec3(1.0,x,x*x)),g);
  return step(abs(x),1.0)*(1.0-smoothstep(1.0,2.6,max(P.z-uGap.z,uGap.w-P.z)))*smoothstep(0.3,2.2,rim-P.y);
}
// Turn a normal toward the eye. On the ice wall it leans the way the whole wall faces, or every triangle would show.
vec3 face(vec3 N, vec3 rd, float deep){ N*=-sign(dot(N,rd)); return normalize(mix(N,vec3(0.0,0.35,N.z<0.0?-1.0:1.0),0.7*deep)); }
void main(){
  vec2 uv=gl_FragCoord.xy*uRes.zw, e=uRes.zw; vec3 p=at(uv); float R=vL.w, len=length(p); vec3 rd=p/len, L=vL.xyz, c=vec3(0.0);
#ifdef FAST
  vec3 F=normalize(cross(dFdx(p),dFdy(p)));
#endif
  // Frost in the air glows round the lamp: inverse square, integrated along the ray.
  float b=dot(L,rd), h2=max(dot(L,L)-b*b,0.0); if (h2>=R*R) discard;
  float h=sqrt(h2+(R>100.0?R*R*0.012:0.03)), w=sqrt(R*R-h2), t0=max(b-w,0.0), t1=min(b+w,len), aim=1.0;
  if (t1>t0) { if (vD.w>-0.9) aim=0.22+0.78*smoothstep(vD.w-0.3,1.0,dot(normalize(rd*clamp(b,t0,t1)-L+vD.xyz*0.2),vD.xyz)); float k=1.0-sqrt(h2)/R; c+=vC.rgb*vC.a*aim*k*k*(atan((t1-b)/h)-atan((t0-b)/h))/h; }
  if (R<100.0 && len<4000.0) {
    vec3 N; float E, deep=pit(p+uCam.xyz);
#ifdef FINE
    // A pixel on an edge holds two things but only one depth. Taking the light of its neighbours in keeps outlines smooth and nets from crawling.
    vec3 a=at(uv+vec2(e.x,0.0)), k=at(uv-vec2(e.x,0.0)), m=at(uv+vec2(0.0,e.y)), n=at(uv-vec2(0.0,e.y));
    N=normalize(cross(along(k,p,a),along(n,p,m))); N=face(N,rd,deep); E=lit(p,N,-1.0);
    vec4 q=vec4(length(a),length(k),length(m),length(n)); float lo=min(len,min(min(q.x,q.y),min(q.z,q.w))), hi=max(len,max(max(q.x,q.y),max(q.z,q.w)));
    if (hi>lo*1.12+0.25) {
      vec4 same=step(abs(q-len),vec4(len*0.05+0.15)); // a neighbour on our own side gets our light, one across the edge its own
      E=(E*(1.0+dot(same,vec4(1.0)))+(same.x<0.5?lit(a,N,0.5):0.0)+(same.y<0.5?lit(k,N,0.5):0.0)+(same.z<0.5?lit(m,N,0.5):0.0)+(same.w<0.5?lit(n,N,0.5):0.0))*0.2;
    }
#else
#ifdef FAST
    // The rim of banked snow is dithered here, so its depth jumps from pixel to pixel. White ground just faces up.
    vec3 a=albedo(scene(uv)); N=normalize(mix(face(F,rd,deep),vec3(0.0,1.0,0.0),0.8*smoothstep(0.30,0.55,min(a.r,min(a.g,a.b)))*(1.0-deep)));
#else
    N=normalize(cross(along(at(uv-vec2(e.x,0.0)),p,at(uv+vec2(e.x,0.0))),along(at(uv-vec2(0.0,e.y)),p,at(uv+vec2(0.0,e.y))))); N=face(N,rd,deep);
#endif
    E=lit(p,N,-1.0);
#endif
    if (E>0.0) {
      vec3 s=scene(uv), alb=albedo(s);
#ifdef FINE
      // Moonlit snow is past the white of that scale and would come out flat: put its own fine shading back.
      if (R>40.0 && len<110.0) { vec2 g=e*1.5; float f=dot(scene(uv+g)+scene(uv-g)+scene(uv+vec2(g.x,-g.y))+scene(uv+vec2(-g.x,g.y)),vec3(0.25)); alb*=clamp(mix(1.0,dot(s,vec3(1.0))/max(f,1e-4),1.5*smoothstep(110.0,40.0,len)),0.6,1.25); }
#endif
      c+=vC.rgb*alb*E*mix(vec3(1.0),vec3(0.07,0.34,0.62),deep); // ice swallows the red
    }
  }
  o=vec4(c*uSunCol.w*exp(-min(len,6e3)*(R>100.0?0.0002:0.0011)),0.0);
}`;
const WARM = [1, 0.64, 0.32], FLOOD = [1, 0.86, 0.68];
// Hang a lamp at p in the current frame. reach in metres; dir: where it is aimed, cone: cosine of how wide.
Geo.prototype.lamp = function (p, reach, power, { hue = WARM, haze = 0.012, dir = null, cone = -1 } = {}) {
  const T = this.T, q = [0, 1, 2].map((r) => T[r] * p[0] + T[3 + r] * p[1] + T[6 + r] * p[2] + T[9 + r]), d = dir ? norm([0, 1, 2].map((r) => T[r] * dir[0] + T[3 + r] * dir[1] + T[6 + r] * dir[2])) : [0, -1, 0];
  (this.lamps ||= []).push(...q, reach, hue[0] * power, hue[1] * power, hue[2] * power, haze, ...d, dir ? cone : -1); return this;
};
function lampMesh(list) {
  const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
  const mesh = new Mesh({ mode: gl.TRIANGLE_STRIP, count: 4, attrs: [0, 16, 32].map((offset, loc) => ({ loc, size: 4, buffer, stride: 48, offset, div: 1 })) }); mesh.buffers.push(buffer); mesh.lamps = list.length / 12; return mesh;
}

// ==== ropes ==========================================================================================
// From nearly anywhere a rope is thinner than a pixel. A tube has to be made a pixel wide to be there at all and then thinned out again, sample by
// sample or dot by dot, and comes out as a string of beads. So ropes are lines laid over the finished picture, like the light of the lamps:
// how much of a pixel one covers is worked out, not sampled, which is the same on every tier and whether the picture has multisampling or not.
// Poles, rails and rungs are tubes from close by. Where such a tube comes down to a few pixels, the line lies down over it before it goes.
// The mesh of the safety nets is nothing but ropes, and is laid over in the same way.
const EDGE = '0.9'; // pixels over which a line fades out on either side
const ROPE_VS = FRAME_GLSL + CLIP_GLSL + GIVE_GLSL + `
// A point of a rope and the next one: place, radius (below zero: it ends here); which way it runs, colour; light of the lamps on it, how far it goes along with a net, plus 2 where there is a tube as well, 4 where that is worn to the steel on top.
// 6: the mesh of a net. Place on its lower edge, metres along it; place on its upper edge, colour.
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC; layout(location=3) in vec4 bA; layout(location=4) in vec4 bB; layout(location=5) in vec4 bC;
uniform float uPix; out vec3 vP, vT, vLit; out vec4 vS; flat out vec4 vC;
void main(){
  float kind=floor(aC.w*0.5); vec2 far=vec2(distance(aA.xyz,uCam.xyz),distance(bA.xyz,uCam.xyz))*uPix;
  if (aA.w<0.0 || (kind>0.5 && kind<2.5 && (min(aA.w,abs(bA.w))>max(far.x,far.y)*2.6 || aA.w<min(far.x,far.y)*0.015))) { gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  bool e=gl_VertexID>1; vec4 a=e?bA:aA, b=e?bB:aB, c=e?bC:aC; vec3 p=a.xyz;
  vLit=c.rgb; vC=vec4(mod(floor(b.w/vec3(65536.0,256.0,1.0)),256.0)/255.0,kind); vC.rgb*=vC.rgb*(vC.rgb*0.305306+0.682171)+0.012523; // sRGB to linear
  if (kind>2.5) {
    float up=float(gl_VertexID&1); p=mix(p,b.xyz,up); if (uDents>0) p+=given(p,0.0);
    gl_Position=clip(p); vP=p; vT=vec3(0.0); vS=vec4(abs(a.w),distance(a.xyz,b.xyz)*up,gl_Position.w,0.0); return;
  }
  if (uDents>0) p+=given(p,kind>0.5?3.0:0.0)*(c.w-kind*2.0);
  // Across it as seen from here, and how many pixels a metre that way comes to (times the distance: that much is the same all along).
  vec3 x=normalize(cross(b.xyz,uCam.xyz-p)+vec3(1e-6,0.0,0.0)), w=vec3(uRes.xy*0.5,1.0), l=cross(clip(p).xyw*w,(uViewProj*vec4(b.xyz,0.0)).xyw*w);
  float r=abs(a.w), px=abs(dot(l,(uViewProj*vec4(x,0.0)).xyw*w))/length(l.xy), dist=clip(p).w, o=(r+${EDGE}*max(dist,0.05)/px)*(float(gl_VertexID&1)*2.0-1.0);
  vP=p; vT=b.xyz; vS=vec4(o*px,r*px,dist,r);
  gl_Position=clip(p+x*o);
}`;
const ROPE_FS = FRAME_GLSL + SHADE_GLSL + LIT_GLSL + DEPTH_GLSL + `
in vec3 vP, vT, vLit; in vec4 vS; flat in vec4 vC; out vec4 o; uniform sampler2D uDepth; uniform float uPower, uPix;
float layer(float a, float b, float dist){ float s=1.0/cosh(clamp((a+b)*0.5,-20.0,20.0)); return abs(b-a)<0.02?s*s*dist:(tanh(clamp(b,-20.0,20.0))-tanh(clamp(a,-20.0,20.0)))/(b-a)*dist; }
// Share of a pixel covered by lines of width w (in periods) on a grid of period 1.
float lines(float u, float du, float w){ float d=max(w,du), t=abs(fract(u)-0.5)*2.0; return mix(smoothstep(1.0-d-du*0.5,1.0-d+du*0.5,t)*w/d,w,sat1(du-0.6)); }
void main(){
  vec3 to=uCam.xyz-vP, N=cross(dFdx(vP),dFdy(vP)), L=uSunDir.xyz, col=vC.rgb; vec2 q=vec2(vS.x+vS.y,vS.x-vS.y)/0.075, fw=fwidth(q);
  bool mesh=vC.w>2.5; float w=vS.z, dist=length(to), a, nl; vec3 V=to/dist;
  if (w>linZ(textureLod(uDepth,gl_FragCoord.xy*uRes.zw,0.0).r)*(1.0+w*1.5e-6)+(mesh?0.02:0.08)) discard;
  if (mesh) {
    // Strands are round: seen at a slant the gaps between them close, and they do not get thinner. Further off than one can tell them apart it is a veil.
    N=normalize(N); N*=dot(N,V)<0.0?-1.0:1.0; float c=max(dot(N,V),0.1), k=min(0.16*sqrt(0.5+0.5/(c*c)),0.6), A=lines(q.x,fw.x,k), B=lines(q.y,fw.y,k);
    a=mix(A+B-A*B,k+k-k*k,smoothstep(0.25,0.60,max(fw.x,fw.y))); nl=max(dot(N,L),0.0)+max(-dot(N,L),0.0)*0.5;
  } else {
    float s=vS.x/w, r=vS.y/w; // in pixels: how far off the middle we are, and half its width
    // Towards the edge of the picture everything is wider than its distance says, but the tube goes by the distance too.
    a=(smoothstep(-${EDGE},${EDGE},r+s)-smoothstep(-${EDGE},${EDGE},s-r))*(1.0-min(vC.w,1.0)*smoothstep(1.8,2.6,vS.w/(dist*uPix)));
    // It is round: the sun on the half of it we see, averaged. Only close to, where it is wider than a line, has it a bright and a dark side.
    vec3 T=normalize(vT), X=normalize(cross(T,V)), F=cross(X,T), h=L-T*dot(T,L); float n=length(h), c=clamp(dot(h,F)/max(n,1e-4),-1.0,1.0), near=smoothstep(1.0,3.0,r), e=clamp(s/r,-1.0,1.0)*near;
    N=normalize(X*e+F*sqrt(1.0-e*e)); nl=mix(n*((3.14159-acos(c))*c+sqrt(1.0-c*c))*0.25,max(dot(N,L),0.0),near);
    if (vC.w>1.5) col=mix(col,vec3(0.50),smoothstep(0.1,0.7,F.y));
  }
  if (a<0.004) discard;
  col*=uSunCol.rgb*nl*sunAt(vP,N,hillShade(vP.xz,0.0))+ambient(N)+vLit*uPower+lampLight(vP,N);
  // The air in between, as in post.js. What that adds is there already, in whatever is behind; what is left to do is what it takes away.
  float k=1.0/(uDeck.y*1.35), up=uCam.y-uDeck.x, lev=up/210.0;
  float mist=layer((up+20.0)*k,(vP.y-uDeck.x+20.0)*k,dist)*uDeck.w*(1.0-0.75*smoothstep(20.0,190.0,up)*min(uDeck.z*1.8,1.0))*mix(0.28,1.0,exp(-lev*lev))+uFog.z*dist;
  vec3 air=exp(-uFog.x*vec3(0.55,0.74,1.10)*dist*(1.0+1.5*exp(-max((uCam.y+vP.y)*0.5-80.0,0.0)/330.0))-mist);
  o=vec4(col*uSunCol.w*air,dot(air,vec3(1.0/3.0)))*a;
}`;
// The points P of a line in the colour of the pen, R(t, i) thick (radius, metres). give: how far it goes along with a net that is pushed. Without it: as far as the tube it stands in for.
Geo.prototype.strand = function (P, R, give = -1) {
  const T = this.T, W = P.map((p) => [0, 1, 2].map((c) => T[c] * p[0] + T[3 + c] * p[1] + T[6 + c] * p[2] + T[9 + c])), n = W.length - 1, hex = (this.r << 16) | (this.g << 8) | this.bl, out = (this.ropes ||= []);
  W.forEach((p, i) => {
    const r = R(i / n, i), h = typeof this.ground === 'function' ? p[1] - this.ground(p[0], p[2]) : 9; // no ground: no net near either
    out.push(...p, i < n ? r : -r, ...norm(sub(W[min(i + 1, n)], W[max(i - 1, 0)])), hex, 0, 0, 0, give < 0 ? (this.mat === M.RAIL ? 4 : 2) + min(0.4 + h, 1) * smooth(3, 1.6, h) : give);
  });
  return W;
};
// The mesh between two ropes, point by point.
Geo.prototype.web = function (low, high) {
  const hex = (this.r << 16) | (this.g << 8) | this.bl, out = (this.ropes ||= []), n = low.length - 1; let l = 0;
  low.forEach((p, i) => { if (i) l += dist(p, low[i - 1]); out.push(...p, i < n ? l : -l, ...high[i], hex, 0, 0, 0, 6); });
};
// A rope through the points P. Its shadow comes from a thin tube in its place.
Geo.prototype.rope = function (P, r, give = 0) {
  const W = this.strand(P, () => r, give), S = (this.casts ||= new Geo(4096));
  for (let i = 0; i < W.length - 1; i += 8) S.obj(() => S.thin().tube(W.slice(i, i + 9), r, 3, 0));
  return this;
};
// The lamps hang where they hang, so what they do for a rope is added up here.
function* ropeMesh(list = [], lamps = []) {
  const f = new Float32Array(list), all = Array.from({ length: lamps.length / 12 }, (_, k) => k * 12).filter((k) => lamps[k + 3] < 100);
  for (let i = 0; i < f.length; i += 12) {
    if (i % 768 === 756) yield; // every 64 points
    for (const k of all) {
      const R = lamps[k + 3], x = f[i] - lamps[k], y = f[i + 1] - lamps[k + 1], z = f[i + 2] - lamps[k + 2], q = (x * x + y * y + z * z) / (R * R); if (q >= 1) continue;
      const cone = lamps[k + 11], on = 0.5 * (1 - q * q) ** 2 / (1 + q * 7) * (cone > -0.9 ? smooth(cone, lerp(cone, 1, 0.75), (x * lamps[k + 8] + y * lamps[k + 9] + z * lamps[k + 10]) / hypot(x, y, z)) : 1); for (let c = 0; c < 3; c++) f[i + 8 + c] += lamps[k + 4 + c] * on;
    }
  }
  const buffer = yield* bufferSlowly(gl.ARRAY_BUFFER, f);
  const mesh = new Mesh({ mode: gl.TRIANGLE_STRIP, count: 4, attrs: [0, 16, 32, 48, 64, 80].map((offset, loc) => ({ loc, size: 4, buffer, stride: 48, offset, div: 1 })) }); mesh.buffers.push(buffer); mesh.ropes = max(0, f.length / 12 - 1); return mesh;
}

// Floodlights on a pole, so the park can be ridden at night. yaw: which way they look.
function mast(G, S, T, x, z, yaw, h, reach, power, Q, hue = FLOOD) {
  const y = T(x, z); S.obj(() => bank(S, T, x, z, () => 0.14, () => 0.3, 0.7, 9));
  G.obj(() => G.at([x, y, z], yaw, () => {
    G.pen(M.STEEL, C.zinc, 0.5).thin(); G.cyl([0, -0.8, 0], [0, h, 0], 0.12, 0.065, Q.low ? 6 : 10, 2); G.pen(M.PAINT, C.yellow, 0.6); G.cyl([0, 0.3, 0], [0, 1.9, 0], 0.17, 0.17, Q.low ? 6 : 12, 2);
    G.pen(M.STEEL, C.zinc, 0.5, 1); G.box(0, h - 0.05, 0.02, 2.1, 0.09, 0.09, 0.01);
    for (const s of [-1, 0, 1]) G.at([s * 0.78, h + 0.12, 0.12], [s * 0.34, 0.42, 0], () => { G.pen(M.PAINT, 0x23282c, 0.5, 0.9); G.box(0, 0, 0, 0.56, 0.40, 0.18, 0.02); G.pen(M.LAMP, 0xffe2b8, 0.05); G.box(0, 0, 0.094, 0.48, 0.32, 0.02, 0); });
    G.close(() => { G.pillow(0, h, 0.02, 2.0, 0.09, 0.09, 11, 4); G.pen(M.STEEL, C.zinc, 0.5).thin(); for (let k = 0; k < 12; k++) G.tube([[-0.19, 2.6 + k * 0.42, 0], [0.19, 2.6 + k * 0.42, 0]], 0.012, 4, 3); });
    G.lamp([0, h + 0.1, 0.4], reach, power, { hue, haze: 0.006, dir: [0, -0.46, 1], cone: 0.05 });
  }));
}

// ==== rocks ==========================================================================================
// Granite comes apart along joints: three sets of roughly square planes. Each boulder is a few blocks cut from the same
// joints and shifted a little against each other. A block is a convex solid: a list of planes, plus its faces.
function cutBlock(planes) {
  const B = 4; let F = []; // start with a big box, then slice
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const e = (a + 1) % 3, f = (a + 2) % 3, n = [0, 0, 0]; n[a] = s; F.push({ n, p: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const q = [0, 0, 0]; q[a] = s * B; q[e] = u * B; q[f] = v * B; return q; }) }); }
  for (const [n, d] of planes) {
    const out = [], rim = [];
    for (const { n: m, p } of F) {
      const q = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = dot(n, a) - d, db = dot(n, b) - d; if (da <= 0) q.push(a); if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const x = mix3(a, b, da / (da - db)); q.push(x); rim.push(x); } }
      if (q.length > 2) out.push({ n: m, p: q });
    }
    if (rim.length > 2) {
      const c = rim.reduce((s, x) => add(s, x), [0, 0, 0]).map((x) => x / rim.length), u = norm(cross(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), v = cross(n, u), ang = (x) => Math.atan2(dot(sub(x, c), v), dot(sub(x, c), u)), q = [];
      for (const x of [...rim].sort((a, b) => ang(a) - ang(b))) if (!q.length || (dist(x, q[q.length - 1]) > 1e-4 && dist(x, q[0]) > 1e-4)) q.push(x);
      if (q.length > 2) out.push({ n, p: q });
    }
    F = out;
  }
  // Corners a hair apart become one, and what has no width left goes: then every edge belongs to exactly two faces, and the bevels close.
  const V = [], one = (x) => { let v = V.find((y) => dist(x, y) < 0.02); if (!v) V.push((v = x)); return v; };
  return { planes, faces: F.map(({ n, p }) => ({ n, p: p.map(one).filter((x, i, a) => x !== a[(i + 1) % a.length]) })).filter((f) => f.p.length > 2) };
}
// `lean` keeps the three biggest blocks and leaves out the smaller breaks: the same boulder for far away on low quality.
export function boulder(variant, lean = false) {
  const r = rng(variant * 977 + 41), tilt = [0.14, 0.40, 0.08, 0.22, 0.1, 0.1][variant], yaw = r() * TAU, blocks = [];
  // The joint frame: y is across the bedding.
  const Y = norm([sin(yaw) * tilt, 1, cos(yaw) * tilt]), X = norm(cross([cos(yaw * 1.7), 0.05, sin(yaw * 1.7)], Y)), Z = norm(add(cross(X, Y), mul(X, 0.14))), J = [X, Y, Z];
  const block = (c, h, chips, breaks = 1) => {
    const P = []; J.forEach((a, i) => { for (const s of [-1, 1]) {
      const n = norm(add(mul(a, s), [r.range(-0.12, 0.12), r.range(-0.08, 0.08), r.range(-0.12, 0.12)])), D = dot(n, c) + h[i] * r.range(0.9, 1.08), o = mad(c, n, D - dot(n, c)); P.push([n, D]);
      if (i === 1 && s < 0) continue; // nobody sees the underside
      // Faces seldom break clean: more planes take slices off them at slight angles.
      for (let k = 0; k < breaks; k++) {
        const e = (i + 1) % 3, f = (i + 2) % 3, u = r.sign() * r.range(0.15, 0.5), v = r.sign() * r.range(0.1, 0.45), m = norm(add(n, add(mul(J[e], u), mul(J[f], v))));
        P.push([m, dot(m, add(o, add(mul(J[e], sign(u) * h[e] * r.range(0.0, 0.55)), mul(J[f], sign(v) * h[f] * r.range(0.0, 0.55))))), 1]);
      }
    } });
    for (let k = 0; k < chips; k++) { const n = norm([r.sign() * r.range(0.35, 1), r.range(-0.15, 1), r.sign() * r.range(0.35, 1)]), ext = J.reduce((s, a, i) => s + abs(dot(n, a)) * h[i], 0); P.push([n, dot(n, c) + ext * r.range(0.60, 0.84)]); }
    lay(P);
  };
  const lay = (P) => { if (!lean || blocks.length < 3) blocks.push(cutBlock(lean ? P.filter((p) => !p[2]) : P)); };
  // The ones as big as a hut start as one round block: sides all the way round, shoulders, a top that is never quite flat. What
  // stops you is a circle, and at that size every corner missing from it would be a metre of air that throws you.
  const dome = (R, top, m, out = [-0.06, 0.16], o = [0, 0, 0]) => {
    const P = [], turn = r() * TAU, put = (n, p, small) => { n = norm(n); P.push([n, dot(n, add(p, o)), small]); };
    for (let i = 0; i < m; i++) {
      const a = turn + ((i + r.range(-0.22, 0.22)) / m) * TAU, b = a + r.range(0.2, 0.5) * (TAU / m), c = cos(a), d = sin(a), e = R * r.range(0.93, 1);
      put([c, r.range(...out), d], [c * e, 0, d * e]);
      put([c, r.range(0.7, 1.5), d], [c * R * r.range(0.72, 0.86), top * r.range(0.84, 0.96), d * R * 0.8], i & 1);
      put([cos(b), r.range(0.1, 0.4), sin(b)], [cos(b) * R * 0.97, top * r.range(0.35, 0.6), sin(b) * R * 0.97], 1);
    }
    for (let k = 0; k < 3; k++) put([r.range(-0.22, 0.22), 1, r.range(-0.22, 0.22)], [0, top * r.range(0.95, 1.01), 0], k);
    return P;
  };
  // The part of a block on one side of a joint, slipped a little.
  const part = (P, n, d, slip) => lay([...P, [norm(n), d / hypot(...n)]].map(([m, e, small]) => [m, e + dot(m, slip), small]));
  const K = [ // each kind: main block, then what lies against it
    () => { block([0.05, 0, 0.1], [0.76, 0.56, 0.66], 4, 2); block([0.30, 0.34, -0.10], [0.44, 0.38, 0.42], 4); block([-0.62, -0.12, 0.34], [0.36, 0.46, 0.40], 4); block([0.56, -0.26, 0.52], [0.34, 0.38, 0.32], 4); block([-0.36, 0.06, -0.52], [0.40, 0.44, 0.28], 3); },
    () => { for (let k = 0; k < 4; k++) block(add(mul(Y, -0.42 + k * 0.33), [r.range(-0.2, 0.2), 0, r.range(-0.2, 0.2)]), [0.92 - k * 0.15, 0.18, 0.74 - k * 0.10], 4 + (k & 1), 1); block([-0.60, -0.40, -0.42], [0.40, 0.36, 0.34], 4); block([0.66, -0.36, 0.40], [0.30, 0.30, 0.34], 4); },
    () => { block([-0.22, 0.02, 0.10], [0.48, 0.84, 0.48], 5, 2); block([0.40, -0.10, -0.06], [0.34, 0.66, 0.46], 4, 2); block([0.10, -0.34, 0.60], [0.42, 0.46, 0.28], 4); block([-0.30, -0.36, -0.56], [0.44, 0.36, 0.30], 4); block([0.74, -0.42, 0.30], [0.24, 0.34, 0.28], 3); },
    () => { block([0, -0.08, 0], [0.74, 0.74, 0.60], 6, 2); block([0.34, -0.24, 0.42], [0.46, 0.50, 0.34], 5); block([-0.46, -0.28, -0.34], [0.44, 0.44, 0.42], 5); block([-0.38, -0.42, 0.52], [0.34, 0.34, 0.30], 4); },
    () => { // split by the frost into three, and the smaller ones have sunk
      const P = dome(0.95, 0.94, 9), a = r() * TAU, n = [cos(a), 0.10, sin(a)], q = [-sin(a), 0.06, cos(a)], back = mul(n, -1);
      part(P, n, 0.14, [0, 0, 0]); part([...P, [norm(q), 0.10]], back, -0.17, [n[0] * 0.03, -0.13, n[2] * 0.03]); part([...P, [norm(mul(q, -1)), -0.13]], back, -0.17, [n[0] * 0.02, -0.24, n[2] * 0.02]);
    },
    () => { // one on top of another, with a ledge all round that the snow lies on
      lay(dome(0.96, 0.42, 9)); lay([...dome(0.66, 0.98, 8, [-0.22, 0.02], [-0.01, 0, 0.01]), [[0, -1, 0], -0.12]]);
      block([-0.62, 0.02, 0.44], [0.26, 0.50, 0.22], 4); },
  ];
  K[variant](); return blocks;
}
// Height, slope and normal of the top surface at x, z, or null beside the rock.
function topAt(B, x, z) {
  let best = null;
  for (const { planes } of B) { let hi = 9, lo = -9, ny = 0, up = null, ok = true; for (const [n, d] of planes) { const q = d - n[0] * x - n[2] * z; if (abs(n[1]) < 1e-3) { if (q < 0) { ok = false; break; } } else if (n[1] > 0) { if (q / n[1] < hi) { hi = q / n[1]; ny = n[1]; up = n; } } else lo = max(lo, q / n[1]); } if (ok && hi > lo && (!best || hi > best[0])) best = [hi, ny, up]; }
  return best;
}
const inBlock = ({ planes }, x, y, z, m = 0) => { for (const [n, d] of planes) if (n[0] * x + n[1] * y + n[2] * z > d + m) return false; return true; };
// far: 0 with bevels and rough faces, 1 plain, 2 with a simpler cap of snow as well. bare: the blocks alone, to throw a shadow.
export function rockMesh(B, far, seed, bare = false) {
  const near = !far, G = new Geo(4096), N = new Noise(seed + 90); G.pen(M.ROCK, 0xffffff, 0.8, 1); G.slot = 0;
  const wob = near ? (p) => { const a = 0.030; return [p[0] + N.n3(p[0] * 4.1, p[1] * 4.1, p[2] * 4.1 + 3) * a + N.n3(p[0] * 9, p[1] * 9, p[2] * 9) * 0.014, p[1] + N.n3(p[1] * 4.3 + 9, p[2] * 4.3, p[0] * 4.3) * a, p[2] + N.n3(p[2] * 4.1 + 5, p[0] * 4.1, p[1] * 4.1) * a + N.n3(p[2] * 9, p[0] * 9, p[1] * 9 + 7) * 0.014]; } : (p) => p;
  const mid = (p) => mul(p.reduce((s, x) => add(s, x), [0, 0, 0]), 1 / p.length), inner = (p, c) => { let q = 9; for (let i = 0; i < p.length; i++) { const e = norm(sub(p[(i + 1) % p.length], p[i])); q = min(q, hypot(...cross(e, sub(c, p[i])))); } return q; };
  B.forEach(({ faces }, own) => {
    const strips = new Map(), corners = new Map(), key = (p) => p.map((x) => round(x * 500)).join(), hidden = (p) => B.some((b, i) => i !== own && inBlock(b, p[0], p[1], p[2], -0.02));
    for (const { n, p } of faces) {
      const m = p.length, c = mid(p), reach = inner(p, c), b = near ? min(0.024, reach * 0.4) : 0;
      if (n[1] < -0.6 || (p.every(hidden) && hidden(c))) continue;
      // Pull the outline in by the bevel, then cover the face with a fan of small triangles that the noise can bend.
      const q = p.map((x, i) => { const e0 = norm(sub(x, p[(i + m - 1) % m])), e1 = norm(sub(p[(i + 1) % m], x)), s = max(hypot(...cross(e0, e1)), 0.25); return add(x, mul(sub(e1, e0), b / s)); });
      if (!near) { const id = q.map((x) => G.v(x[0], x[1], x[2], n[0], n[1], n[2], 0, 0)); for (let i = 1; i < m - 1; i++) G.tri(id[0], id[i], id[i + 1]); continue; }
      const memo = new Map(), at = (x) => { const k = key(x); let i = memo.get(k); if (i === undefined) { const w = wob(x), e = 0.03, u = norm(cross(abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), v = cross(n, u), a = sub(wob(mad(x, u, e)), wob(mad(x, u, -e))), d = sub(wob(mad(x, v, e)), wob(mad(x, v, -e))), g = cross(a, d); i = G.v(w[0], w[1], w[2], g[0], g[1], g[2], 0, 0); memo.set(k, i); } return i; };
      const split = (a, b2, d, k) => { if (k === 0) { G.tri(at(a), at(b2), at(d)); return; } const x = mix3(a, b2, 0.5), y = mix3(b2, d, 0.5), z = mix3(d, a, 0.5); split(a, x, z, k - 1); split(x, b2, y, k - 1); split(z, y, d, k - 1); split(x, y, z, k - 1); };
      const c2 = mid(q), depth = reach > 0.30 ? 1 : 0;
      for (let i = 0; i < m; i++) split(q[i], q[(i + 1) % m], c2, depth);
      for (let i = 0; i < m; i++) { const a = p[i], d = p[(i + 1) % m], k = [key(a), key(d)].sort().join('|'), flip = key(a) > key(d), e = flip ? [q[(i + 1) % m], q[i]] : [q[i], q[(i + 1) % m]]; if (!strips.has(k)) strips.set(k, []); strips.get(k).push([e, at, depth]); const kc = key(a); if (!corners.has(kc)) corners.set(kc, []); corners.get(kc).push(at(q[i])); }
    }
    // The bevels. A big face has a corner halfway along each edge, bent by the noise, a small one has none: only join what is there, or you see through.
    if (near) { for (const s of strips.values()) if (s.length === 2) {
      const [[a, f, p], [b, g, q]] = s, A = [f(a[0]), p && f(mix3(a[0], a[1], 0.5)), f(a[1])], C = [g(b[0]), q && g(mix3(b[0], b[1], 0.5)), g(b[1])];
      if (p && q) { G.quad(A[0], A[1], C[1], C[0]); G.quad(A[1], A[2], C[2], C[1]); } else if (p) { G.tri(A[0], A[1], C[0]); G.tri(A[1], C[2], C[0]); G.tri(A[1], A[2], C[2]); } else if (q) { G.tri(C[0], C[1], A[0]); G.tri(C[1], A[2], A[0]); G.tri(C[1], C[2], A[2]); } else G.quad(A[0], A[2], C[2], C[0]);
    } for (const c of corners.values()) for (let i = 1; i < c.length - 1; i++) G.tri(c[0], c[i], c[i + 1]); }
  });
  if (near) { G.bake(0, 0, 0, 0.085, 0.9, 0.8); for (let i = 0; i < G.n; i++) { const o = i * 8; if (B.some((b) => inBlock(b, G.f[o], G.f[o + 1], G.f[o + 2], -0.05))) G.u[i * 32 + 19] = 120; G.u[i * 32 + 19] = max(G.u[i * 32 + 19], 78); } }
  if (bare) return G;
  // Snow lies on every ledge as one pillow, over whatever edges the rock has under it: it follows the outline, rounds over at the
  // rim, and banks up against the next block. aNrm.w is its depth, scaled by the shader for each rock.
  G.pen(M.SNOW);
  // Its lower edge ends inside the stone: hanging free, it would stick out in tabs wherever the face below is not flat.
  const RING = near ? [[0.03, -0.05, 0, 1], [-0.035, 0.0, 0.42, 0.75], [0.045, 0, 0.78, 0.42], [0.14, 0, 0.96, 0.12]] : far > 1 ? [[0.02, 0, 0.45, 0.6]] : [[0.01, 0, 0, 0.9], [0.06, 0, 0.85, 0.35]], WAY = near ? [0.36, 0.7] : far > 1 ? [] : [0.5];
  B.forEach((block, own) => { for (const { loop, one } of ledges(block)) {
    const c = middle(loop), others = B.filter((b, i) => i !== own), mine = [block]; c[1] = topAt(mine, c[0], c[2])?.[0] ?? c[1];
    const reach = min(...loop.map((x, i) => { const y = loop[(i + 1) % loop.length], ex = y[0] - x[0], ez = y[2] - x[2]; return abs(ex * (c[2] - x[2]) - ez * (c[0] - x[0])) / max(hypot(ex, ez), 1e-6); })); if (!(reach > 0.07)) continue;
    const buried = (x) => others.some((b) => inBlock(b, x[0], x[1] + 0.06, x[2], 0.01)); if (loop.every(buried) && buried(c)) continue;
    // How far the snow goes on beyond the rim: up to the next block, which begins right there or, where it is higher, on the far side of a crack. Null where there is none.
    const beyond = (O, i) => {
      const x = O[i], out = norm(sub([x[0], 0, x[2]], [c[0], 0, c[2]])), next = topAt(others, x[0] + out[0] * 0.06, x[2] + out[2] * 0.06); if (next && (next[0] > x[1] + 0.08 || (next[1] > 0.74 && next[0] > x[1] - 0.09))) return mul(out, 0.05);
      for (const o of [-1, 1]) { const y = O.at((i + o) % O.length), e = norm([y[2] - x[2], 0, x[0] - y[0]]), to = dot(e, out) < 0 ? mul(e, -1) : e; if (topAt(others, x[0] + to[0] * 0.11, x[2] + to[2] * 0.11)?.[0] > x[1] + 0.08) return mul(to, 0.1); }
      return null;
    };
    let O = []; loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], k = near ? max(1, round(dist(a, b) / 0.21)) : 1; for (let j = 0; j < k; j++) O.push(mix3(a, b, j / k)); });
    // Round the corners off, half as much up against a block, for that is where the snow has to stay; and let the wind take bites out of the edge.
    if (near) for (let k = 0; k < 2; k++) O = O.map((x, i) => k && beyond(O, i) ? x : mix3(x, mul(add(O[(i + 1) % O.length], O[(i + O.length - 1) % O.length]), 0.5), 0.36));
    // The way the snow faces: the rock under it, taken over a step or so, for snow has no edges.
    const lie = (x, z) => { let n = [0, 0, 0]; for (let i = 0; i < 7; i++) { const a = i * TAU / 6, t = topAt(mine, x + (i < 6) * cos(a) * 0.15, z + (i < 6) * sin(a) * 0.15); if (t && t[1] > 0.74) n = add(n, t[2]); } return norm(n[1] ? n : [0, 1, 0]); };
    const m = O.length, big = smooth(0.05, 0.28, reach), rows = [], deep = (ny, x, z, k) => max(k * big * smooth(0.74, 0.90, ny) * (0.8 + 0.5 * N.n2(x * 2.2, z * 2.2)), 0.008);
    const goes = O.map((x, i) => beyond(O, i));
    // How far in towards the middle a ring lies at one point of the rim, 0 to 1.
    const drawn = (x, i, inset) => { const l = hypot(x[0] - c[0], x[2] - c[2]), bite = near ? max(0, N.n2(x[0] * 3.1 + 9, x[2] * 3.1) - 0.15) * 0.22 : 0; return goes[i] ? 0 : min((inset + bite) * (reach > 0.2 ? 1 : reach / 0.2), l * 0.8) / max(l, 0.01); };
    const rock = (q, g) => (g > 0 && !one ? max(topAt(mine, q[0], q[2])?.[0] ?? q[1], q[1]) : q[1]);
    for (const [inset, drop, k, side] of RING) rows.push(O.map((x, i) => {
      const out = norm(sub([x[0], 0, x[2]], [c[0], 0, c[2]])), wall = goes[i], g = drawn(x, i, inset), q = wall ? add(x, wall) : mix3(x, c, g);
      const s = wall ? 0 : side, n = wall ? lie(x[0], x[2]) : lie(q[0], q[2]); let y = rock(q, g);
      // The foot lies further in than the bulge above it. Where the rim slopes that is higher up as well: the piece between them would turn over, and one would look right through it.
      if (near && !rows.length && !wall) { const h = drawn(x, i, RING[1][0]); y = min(y, rock(mix3(x, c, h), h)); }
      return G.v(q[0], y + (wall ? 0 : drop), q[2], n[0] * (1 - s) + out[0] * s, n[1] * (1 - s * 0.72), n[2] * (1 - s) + out[2] * s, 0, 0, 1, deep(n[1], q[0], q[2], wall ? 1 : k));
    }));
    // The rest of the way in even steps: on a small ledge the last ring lies further in than a third of it, and there the snow must not fold back.
    if (!one && (near || reach > 0.35)) for (const t of WAY) rows.push(O.map((x, i) => { const q = mix3(x, c, max(t, lerp(drawn(x, i, RING.at(-1)[0]), 1, t * 0.7))), n = lie(q[0], q[2]), y = topAt(mine, q[0], q[2])?.[0] ?? q[1]; return G.v(q[0], y, q[2], ...n, 0, 0, 1, deep(n[1], q[0], q[2], 1)); }));
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < m; i++) { const j = (i + 1) % m; G.quad(rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i]); }
    const n = lie(c[0], c[2]), top = G.v(...c, ...n, 0, 0, 1, deep(n[1], c[0], c[2], 1.1)), last = rows[rows.length - 1]; for (let i = 0; i < m; i++) G.tri(last[i], last[(i + 1) % m], top);
  } });
  return G;
}
// A ring of corners without those that turn inwards and get in the way of the middle, seen from above. The snow is drawn in from the rim to there, so the middle has to see every
// edge from inside: else it folds over, or a tiny edge that happens to point at the middle makes a wide ledge count as a narrow one, which stays bare. In the notch it runs under the rock.
function bulge(loop, c) {
  const L = [...loop], way = sign(L.reduce((s, a, i) => s + a[0] * L[(i + 1) % L.length][2] - L[(i + 1) % L.length][0] * a[2], 0)), off = (a, b, p) => way * ((b[0] - a[0]) * (p[2] - a[2]) - (b[2] - a[2]) * (p[0] - a[0])) / max(hypot(b[0] - a[0], b[2] - a[2]), 1e-6);
  for (;;) { const i = L.findIndex((x, i) => { const a = L.at(i - 1), b = L[(i + 1) % L.length]; return off(a, b, x) > 0 && min(off(a, x, c), off(x, b, c)) < off(a, b, c) - 0.03; }); if (i < 0) return L; L.splice(i, 1); }
}
// The middle of what it encloses. The mean of its corners would lie wherever most of them happen to be.
function middle(loop) {
  let area = 0, x = 0, z = 0, y = 0; loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], k = a[0] * b[2] - b[0] * a[2]; area += k * 3; x += (a[0] + b[0]) * k; z += (a[2] + b[2]) * k; y += a[1] / loop.length; });
  return [x / area, y, z / area];
}
// Where snow can lie on a block: the outlines of all its faces that are flat enough, neighbours taken together. `one`: a single face, so level.
function ledges({ faces }) {
  const flat = faces.filter((f) => f.n[1] >= 0.76), rim = new Map(), out = [];
  for (const { p } of flat) p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (!flat.some((f) => f.p.some((x, j) => x === b && f.p[(j + 1) % f.p.length] === a))) rim.set(a, b); });
  while (rim.size) {
    const first = rim.keys().next().value, loop = []; for (let a = first; rim.has(a);) { const b = rim.get(a); rim.delete(a); loop.push(a); a = b; }
    if (loop.length > 2) out.push({ loop: bulge(loop, middle(loop)), one: flat.some((f) => f.p.length === loop.length && loop.every((x) => f.p.includes(x))) });
  }
  return out;
}
// Loose snow drifted against every rock, deepest downwind.
function* rockBanks(S, world, kinds, Q) {
  const { data, n } = world.rocks, T = world.terrainAt, lee = Math.atan2(0.515, 0.857);
  for (let i = 0; i < n; i++) {
    const [x, y, z, R, yaw, v, sq, snow] = data.subarray(i * 8, i * 8 + 8), B = kinds[v], c = cos(yaw), s = sin(yaw), k = Q.low ? 8 : R > 1.2 ? 18 : R > 0.6 ? 13 : 9; if (Q.low && R < 0.5) continue;
    if (hypot(T(x + R, z) - T(x - R, z), T(x, z + R) - T(x, z - R)) > R * 2.2) continue; // no snow gathers on a wall
    const edge = Array.from({ length: k }, (_, j) => { const a = (j / k) * TAU, dx = cos(a), dz = sin(a); for (let q = 1.35; q > 0.15; q -= 0.05) { const wx = dx * q * R, wz = dz * q * R, h = (T(x + wx, z + wz) + 0.04 - y) / (R * sq), lx = (wx * c - wz * s) / R, lz = (wx * s + wz * c) / R; if (B.some((b) => inBlock(b, lx, h, lz))) return q * R; } return 0.15 * R; });
    // A drift bridges the notches in the outline.
    const wide = edge.map((_, j) => max(edge[j], (edge[(j + 1) % k] + edge[(j + k - 1) % k]) / 2 - 0.05)), at = (a) => wide[round((a / TAU) * k) % k];
    S.obj(() => S.close(() => bank(S, T, x, z, at, (a) => (0.05 + 0.15 * R) * (0.45 + 0.75 * snow) * (1 + 0.75 * cos(a - lee) + 0.25 * sin(a * 3 + i)), 0.18 + R * 0.28 * (1 + 0.5 * snow), k)));
    yield;
  }
}

// ==== instances ======================================================================================
// A crowd of one kind of thing. Every pass picks which mesh each member is drawn with (or -1), uploads those, and draws mesh by mesh.
class Flock {
  constructor(cap, kinds) { this.cap = cap; this.buf = new DynBuffer(cap * 32); this.out = new Float32Array(cap * 8); this.key = new Int8Array(cap); this.count = new Int32Array(kinds); this.start = new Int32Array(kinds); this.meshes = []; }
  attrs() { return [0, 16].map((offset, i) => ({ loc: 5 + i, size: 4, buffer: this.buf.b, stride: 32, offset, div: 1 })); }
  draw(src, n, pick, stats) {
    const { key, count, start, out, meshes } = this; count.fill(0); n = min(n, this.cap); let total = 0;
    for (let i = 0; i < n; i++) { const k = key[i] = pick(i); if (k >= 0) { count[k]++; total++; } }
    if (!total) return;
    for (let k = 0, s = 0; k < count.length; k++) { start[k] = s; s += count[k]; }
    for (let i = 0; i < n; i++) { const k = key[i]; if (k < 0) continue; const o = start[k]++ * 8, q = i * 8; for (let c = 0; c < 8; c++) out[o + c] = src[q + c]; }
    this.buf.upload(out, total * 8);
    for (let k = 0; k < count.length; k++) if (count[k]) {
      const [m, idx] = meshes[k], at = (start[k] - count[k]) * 32; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf.b);
      gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, at); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 32, at + 16);
      m.draw(count[k], idx); stats.calls++; stats.tris += (idx / 3) * count[k];
    }
  }
}
// Boxes for the chunks, with half a metre to spare for cloth in the wind.
const boxSeen = (planes, lo, hi) => { for (let i = 0; i < 6; i++) { const q = planes[i]; if (q[0] * (q[0] > 0 ? hi[0] : lo[0]) + q[1] * (q[1] > 0 ? hi[1] : lo[1]) + q[2] * (q[2] > 0 ? hi[2] : lo[2]) + q[3] < -0.5) return false; } return true; };
const seen = (planes, x, y, z, r) => { for (let i = 0; i < 6; i++) { const q = planes[i]; if (q[0] * x + q[1] * y + q[2] * z + q[3] < -r) return false; } return true; };

// ==== chairlift ======================================================================================
const LIFT = { gauge: 2.6, speed: 5, hub: 4.1, sag: 0.012 }; // rope to centreline, m/s, rope height at the stations, sag per metre of span

// Every tower is only as tall as the ground under its spans asks for.
function* liftLine(world) {
  const { lift: L } = world.plan, T = world.terrainAt, g = (d) => T(L.at(d), -d), D = [L.d0 + 5, ...L.towers, L.d1 - 5], G0 = D.map(g), last = D.length - 1;
  const dx = L.at(L.d1) - L.at(L.d0), dz = -(L.d1 - L.d0), l = hypot(dx, dz), dir = [dx / l, 0, dz / l], side = [-dir[2], 0, dir[0]]; // side: right of downhill
  // A station stands on snow packed level, high enough for the chairs to clear the slope on either side.
  const level = (d) => { let y = -1e9; for (const a of [-6, -3, 0, 3, 6]) for (const b of [-3.8, -2.6, 0, 2.6, 3.8]) y = max(y, T(L.at(d) + side[0] * b + dir[0] * a, -d + side[2] * b + dir[2] * a)); return y - 0.35; };
  const H = [level(L.d0 + 1.4) + LIFT.hub - G0[0], ...L.towers.map(() => 9), level(L.d1 - 1.4) + LIFT.hub - G0[last]];
  const span = (i, t) => lerp(G0[i] + H[i], G0[i + 1] + H[i + 1], t) - 4 * LIFT.sag * (D[i + 1] - D[i]) * t * (1 - t);
  const low = Array.from({ length: last }, (_, i) => Array.from({ length: 23 }, (_, k) => g(lerp(D[i], D[i + 1], (k + 1) / 24))));
  for (let it = 0; it < 500; it++) {
    let v = 0, wi = 0, wt = 0;
    for (let i = 0; i < last; i++) for (let k = 1; k < 24; k++) { const t = k / 24, end = min(i + t, last - i - t), q = low[i][k - 1] + (end < 1 ? lerp(3.4, 6.4, end) : 6.4) - span(i, t); if (q > v) { v = q; wi = i; wt = t; } }
    if (v < 0.04) break;
    if ((it & 7) === 7) yield;
    if (wi > 0) H[wi] += v * 0.5 * (1 - wt) + 0.02; if (wi + 1 < last) H[wi + 1] += v * 0.5 * wt + 0.02;
  }
  const y = (d) => { let i = 0; while (i < last - 1 && d > D[i + 1]) i++; return span(i, clamp((d - D[i]) / (D[i + 1] - D[i]), 0, 1)); };
  return { D, H, y, dir, side, yaw: Math.atan2(-dir[0], -dir[2]), at: (d, s = 0, h = 0) => [L.at(d) + side[0] * s, y(d) + h, -d + side[2] * s] };
}

// A table round the whole loop, so chairs only have to look up where they are.
function liftLoop(world, line) {
  const { lift: L } = world.plan, a = L.d0 + 1.4, b = L.d1 - 1.4, g = LIFT.gauge, k = 1 / abs(line.dir[2]), run = (b - a) * k, turn = PI * g, len = 2 * (run + turn), n = 1024, T = new Float32Array((n + 1) * 5);
  for (let i = 0; i <= n; i++) {
    let s = ((i % n) / n) * len, d, off, yaw = line.yaw;
    if (s < run) { d = a + s / k; off = -g; } else if ((s -= run) < turn) { const q = s / g; d = b + sin(q) * g / k; off = -cos(q) * g; yaw += -q; } else if ((s -= turn) < run) { d = b - s / k; off = g; yaw -= PI; } else { const q = (s - run) / g; d = a - sin(q) * g / k; off = cos(q) * g; yaw += -PI - q; }
    const p = line.at(clamp(d, L.d0 - 6, L.d1 + 6), 0); T.set([p[0] + line.side[0] * off, p[1], p[2] + line.side[2] * off, yaw, p[1] - world.terrainAt(p[0], p[2])], i * 5);
  }
  return { T, n, len };
}

function chair(near) {
  const G = new Geo(1024), n = near ? 6 : 4, bar = (P, r) => G.tube(P, r, n, 0); G.slot = 0;
  G.pen(M.STEEL, C.zinc, 0.45).thin(); G.box(0, -0.03, 0, 0.13, 0.20, 0.44, near ? 0.02 : 0);
  bar(near ? [[0, -0.08, 0], [0, -0.45, 0.03], [0, -0.95, 0.17], [0, -1.45, 0.33], [0, -1.80, 0.37]] : [[0, -0.08, 0], [0, -1.80, 0.37]], 0.042);
  bar(near ? [[-1.07, -2.98, 0.26], [-1.09, -2.62, 0.37], [-1.09, -1.98, 0.37], [-0.98, -1.82, 0.37], [0.98, -1.82, 0.37], [1.09, -1.98, 0.37], [1.09, -2.62, 0.37], [1.07, -2.98, 0.26]] : [[-1.08, -2.98, 0.30], [-1.08, -1.82, 0.37], [1.08, -1.82, 0.37], [1.08, -2.98, 0.30]], 0.032);
  if (near) {
    G.box(0, -2.99, 0.03, 2.12, 0.05, 0.40, 0.01); G.pen(M.PAINT, 0x1d2126, 0.62);
    for (let k = 0; k < 4; k++) { const x = -0.78 + k * 0.52; G.box(x, -2.925, 0.02, 0.485, 0.09, 0.50, 0.03); G.at([x, -2.60, 0.33], [0, -0.14, 0], () => G.box(0, 0, 0, 0.485, 0.50, 0.07, 0.025)); }
    G.pen(M.PAINT, C.yellow, 0.4).thin(); bar([[-1.05, -2.40, 0.36], [-1.05, -2.47, -0.24], [-0.98, -2.49, -0.33], [0.98, -2.49, -0.33], [1.05, -2.47, -0.24], [1.05, -2.40, 0.36]], 0.024);
    for (const x of [-0.52, 0.52]) { bar([[x, -2.49, -0.33], [x, -3.36, -0.50]], 0.018); bar([[x - 0.36, -3.36, -0.50], [x + 0.36, -3.36, -0.50]], 0.022); }
  } else { G.pen(M.PAINT, 0x1d2126, 0.62); G.box(0, -2.94, 0.02, 2.08, 0.10, 0.50, 0); G.box(0, -2.60, 0.36, 2.08, 0.50, 0.07, 0); }
  return G;
}

function* buildLift(G, S, world, line, Q, crowd) {
  const { lift: L, seed } = world.plan, T = world.terrainAt, g = LIFT.gauge, r = rng(seed * 57 + 1), last = line.D.length - 1; G.ground = T;
  for (let i = 1; i < last; i++) {
    const d = line.D[i], x = L.at(d), z = -d, y = T(x, z), H = line.H[i], slope = Math.atan((line.y(d - 3) - line.y(d + 3)) / 6), n = Q.low ? 8 : 14;
    S.obj(() => bank(S, T, x, z, () => 0.62, (a) => 0.34 + 0.16 * cos(a - 0.6), 0.8, Q.low ? 7 : 12));
    G.obj(() => G.at([x, y, z], line.yaw, () => {
      G.pen(M.CONCRETE, 0xa8a6a0, 0.8, 1); G.lathe([[0.85, -1.4], [0.85, 0.10], [0.78, 0.17], [0.3, 0.17]], n);
      G.pen(M.STEEL, C.zinc, 0.5); G.lathe([[0.42, 0], [0.30, H - 0.5]], n); G.pen(M.STEEL, C.zinc, 0.5, 1); G.lathe([[0.30, H - 0.5], [0.0, H - 0.46]], n);
      for (const h of [H * 0.5]) G.lathe([[0.36, h - 0.05], [0.44, h - 0.05], [0.44, h + 0.05], [0.36, h + 0.05]], n);
      // Foam pads where skiers might hit it.
      G.pen(M.PRINT, 0xffffff, 0.55); for (const s of [0, 1]) G.sheet(Q.low ? 5 : 8, 2, (u, v) => { const a = (s + u) * PI; return [sin(a) * 0.60, lerp(2.15, 0.12, v), cos(a) * 0.60]; }, { uv: (u, v) => at01(PRINT.pad, u, v), flip: -1 });
      G.pen(M.PAINT, C.yellow, 0.6, 1); G.lathe([[0.60, 2.15], [0.57, 2.20], [0.30, 2.20]], n);
      // Crossarm, the frame for lifting the rope off, and a wheel train at each end.
      G.pen(M.STEEL, C.zinc, 0.45, 1); G.box(0, H - 0.78, 0, g * 2 + 0.5, 0.34, 0.36, 0.02);
      G.pen(M.STEEL, C.zinc, 0.5, 0.6).thin(); G.box(0, H + 1.28, 0, g * 2 + 1.5, 0.13, 0.13, 0.015); for (const s of [-1, 1]) { G.box(s * 1.25, H + 0.31, 0, 0.11, 1.9, 0.11, 0.012); G.cyl([s * 1.25, H + 0.35, 0], [s * 0.1, H - 0.62, 0], 0.035, 0.035, 5, 0); G.strand([[s * 1.25, H - 0.6, 0], [s * 1.25, H + 1.28, 0]], () => 0.055); }
      G.strand([[-g - 0.7, H + 1.28, 0], [g + 0.7, H + 1.28, 0]], () => 0.065); // from down the valley the frame is all there is to see beside the rope
      for (const s of [-1, 1]) G.at([s * g, H, 0], [0, -slope, 0], () => {
        const wheels = 8, W = 0.44, l = wheels * W;
        G.pen(M.STEEL, C.zinc, 0.45, 0.8); G.box(0, -0.52, 0, 0.13, 0.17, l - 0.9, 0.015); G.box(0, -0.66, 0, 0.26, 0.30, 0.26, 0.02);
        G.pen(M.STEEL, 0x8b9094, 0.6, 1); G.box(s * 0.52, -0.62, 0, 0.44, 0.04, l + 0.3, 0.006);
        G.pen(M.PAINT, C.rubber, 0.7); if (Q.low) G.box(0, -0.24, 0, 0.09, 0.36, l - 0.1, 0.02);
        else G.close(() => { for (let k = 0; k < wheels; k++) { const wz = (k - (wheels - 1) / 2) * W; G.pen(M.PAINT, C.rubber, 0.75); G.cyl([-0.05, -0.23, wz], [0.05, -0.23, wz], 0.205, 0.205, 12, 3); G.pen(M.PAINT, C.yellow, 0.4); G.cyl([-0.062, -0.23, wz], [0.062, -0.23, wz], 0.12, 0.12, 8, 3); }
          G.pen(M.STEEL, C.zinc, 0.45); for (let k = 0; k < wheels / 2; k++) for (const e of [-0.085, 0.085]) G.box(e, -0.27, (k * 2 - (wheels - 2) / 2) * W, 0.025, 0.09, W + 0.12, 0); for (const e of [-1, 1]) for (const o of [-0.085, 0.085]) G.box(o, -0.40, e * W * 2, 0.025, 0.09, W * 2 + 0.1, 0);
          // Walkway rail for whoever has to grease all this.
          G.pen(M.STEEL, C.zinc, 0.5).thin(); const X = s * 0.73, E = l / 2 + 0.12; for (const h of [0.0, 0.45]) G.tube([[X, h, -E], [X, h, E]], 0.018, 5, 0); for (let k = 0; k < 5; k++) { const wz = lerp(-E, E, k / 4); G.tube([[X, -0.62, wz], [X, 0.45, wz]], 0.018, 5, 0); } });
      });
      G.close(() => {
        G.pillow(0, H - 0.61, 0, g * 2 + 0.3, 0.36, 0.20, 15, 5); G.pillow(0, H + 1.345, 0, g * 2 + 1.4, 0.13, 0.10, 15, 4);
        G.pen(M.STEEL, C.zinc, 0.5).thin(); const R = (h) => lerp(0.42, 0.30, h / H) + 0.20; for (const s of [-1, 1]) G.tube([[s * 0.21, 2.3, R(2.3)], [s * 0.21, H - 0.7, R(H - 0.7)]], 0.02, 5, 0); for (let h = 2.45; h < H - 0.8; h += 0.30) G.tube([[-0.21, h, R(h)], [0.21, h, R(h)]], 0.013, 4, 0);
        for (let h = 2.6; h < H - 0.8; h += 1.8) for (const s of [-1, 1]) G.tube([[s * 0.21, h, R(h)], [s * 0.1, h, R(h) - 0.2]], 0.014, 4, 0);
      });
      const num = String(i).padStart(2, '0'); for (const s of [0, 1]) G.at([0, 3.15, 0], s * PI, () => G.at([0, 0, -0.44], PI, () => { G.pen(M.PAINT, C.snow, 0.5); G.box(0, 0, 0.0, 0.66, 0.46, 0.03, 0.006); G.pen(M.PRINT, 0xffffff, 0.5); for (let k = 0; k < 2; k++) { const c = +num[k], R0 = [PRINT.digits[0] + (c % 5) * 48, PRINT.digits[1] + (c > 4 ? 64 : 0), 48, 64]; G.sheet(2, 2, (u, v) => [-0.30 + (k + u) * 0.30, (0.5 - v) * 0.40, 0.018], { uv: (u, v) => at01(R0, u, v), flip: -1 }); } }));
    }));
    yield;
  }
  // The rope, up one side and down the other.
  const stops = [L.d0 + 1.4, ...line.D.slice(1, last), L.d1 - 1.4], way = stops.flatMap((d, i) => (i ? Array.from({ length: 12 }, (_, j) => lerp(stops[i - 1], d, (j + 1) / 12)) : d));
  G.pen(M.STEEL, 0x565b60); for (const s of [-1, 1]) yield G.rope(way.map((d) => line.at(d, s * g, 0)), 0.022);
  station(G, S, world, line, L.d0 + 1.4, 1, Q); yield; const ground = station(G, S, world, line, L.d1 - 1.4, -1, Q);
  // People queueing for the lift.
  const q = line.at(L.d1 - 1.4); for (let k = 0; k < 11; k++) { const s = 1.5 + r.range(-1.3, 1.5), a = 3.4 + k * 0.85 + r.range(-0.3, 0.3), x = q[0] + line.side[0] * s + line.dir[0] * a, z = q[2] + line.side[2] * s + line.dir[2] * a; crowd.push([x, ground(x, z), z, line.yaw + r.range(-0.5, 0.5), r(), r.range(0.9, 1.05), r.range(0, 0.12), 0]); }
  G.ground = 0;
}

// Terminal: a long shell on two legs, the wheel turning under it, and a hut for whoever runs it. o: +1 top, -1 base, so out is uphill or down.
// Returns how high the ground is around it, counting the snow it stands on.
function station(G, S, world, line, d, o, Q) {
  const p = line.at(d), { dir, side } = line, T = world.terrainAt, h = LIFT.hub, y = p[1] - h, g = LIFT.gauge, n = Q.low ? 14 : 32;
  const P = (out, b, up = 0) => [p[0] - dir[0] * o * out + side[0] * b, y + up, p[2] - dir[2] * o * out + side[2] * b]; // metres outward, metres to the right
  // Snow pushed up into a level platform, its sides as steep as a machine can leave them.
  const N = new Noise(round(d)), [a0, a1, b0, b1] = o > 0 ? [-8.5, 13, -5, 5] : [-8.5, 9, -5, 8.6], ground = (x, z) => {
    const dx = x - p[0], dz = z - p[2], a = -(dx * dir[0] + dz * dir[2]) * o, b = dx * side[0] + dz * side[2], q = 1.6, ex = max(a0 + q - a, a - a1 + q), ey = max(b0 + q - b, b - b1 + q), sd = hypot(max(ex, 0), max(ey, 0)) + min(max(ex, ey), 0) - q;
    const t = T(x, z), f = max(sd + 0.5, 0), s = y - (f < 1 ? f * f * 0.7 : f * 1.4 - 0.7), k = max(0.5 - abs(s - t), 0) / 0.5, e = max(s, t) + k * k * 0.12; return e > t + 0.02 ? e + (N.n2(x * 0.7, z * 0.7) * 0.10 + N.n2(x * 2.3, z * 2.3) * 0.03) * smooth(0, 0.4, e - t) : e;
  };
  S.obj(() => {
    const step = Q.low ? 1.5 : 0.75, m = 11, nu = ceil((a1 - a0 + m * 2) / step) + 1, nv = ceil((b1 - b0 + m * 2) / step) + 1, V = [], over = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = P(a0 - m + i * step, b0 - m + j * step), t = T(q[0], q[2]), e = ground(q[0], q[2]); V.push(q[0], e - 0.12 * (1 - smooth(0, 0.1, e - t)), q[2]); over.push(e - t); }
    const R = gridNormals(V, nu, nv, 1), f = R[((nv >> 1) * nu + (nu >> 1)) * 3 + 1] < 0 ? -1 : 1, id = over.map((e, i) => S.v(V[i * 3], V[i * 3 + 1], V[i * 3 + 2], R[i * 3] * f, R[i * 3 + 1] * f, R[i * 3 + 2] * f, 1, 0, 0, 0, 0, 3));
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i; if (max(over[a], over[a + 1], over[a + nu], over[a + nu + 1]) > 0.02) S.quad(id[a], id[a + 1], id[a + nu + 1], id[a + nu]); }
  });
  G.ground = ground; G.obj(() => G.at([p[0], y, p[2]], line.yaw, () => {
    G.pen(M.CONCRETE, 0x9c9a95, 0.8, 1); for (const z of [-2.2, 2.2]) G.box(0, -0.7, z, 1.9, 1.9, 1.7, 0.03);
    G.pen(M.PAINT, 0xd6dcdd, 0.35, 0); for (const z of [-2.2, 2.2]) G.prism([[-0.55, 0.2], [0.55, 0.2], [0.85, h + 0.5], [-0.85, h + 0.5]], z - 0.42, z + 0.42, 0.04);
    // Shell
    const w = 7.0, H = 1.9, z0 = -6.2, z1 = 6.2, yc = h + 0.75 + H / 2; G.pen(M.PAINT, 0x1c5644, 0.28, 0.5); G.at([0, yc, 0], 0, () => G.prism(slab(w, H, 0.62, Q.low ? 2 : 5), z0, z1, 0.14));
    G.pen(M.PAINT, C.yellow, 0.35); for (const s of [-1, 1]) G.box(s * (w / 2 + 0.004), yc - 0.50, 0, 0.03, 0.09, z1 - z0 - 0.5, 0);
    G.pen(M.PAINT, 0x0d1416, 0.06); for (const s of [-1, 1]) for (const e of [-1, 1]) G.box(s * (w / 2 + 0.004), yc + 0.04, e * 3.95, 0.03, 0.56, 3.6, 0.01); for (const s of [-1, 1]) G.box(0, yc + 0.05, s * (z1 + 0.004), w - 1.7, 0.80, 0.03, 0.012);
    for (const s of [-1, 1]) G.at([s * (w / 2 + 0.05), yc + 0.04, 0], s * PI / 2, () => G.panel(PRINT.boardA, 3.75, 0.56, { thick: 0.05, back: 0x1c5644, gloss: 0.3 }));
    G.pillow(0, yc + H / 2 - 0.05, 0, w - 1.0, z1 - z0 - 0.5, 0.52, Q.low ? 7 : 13, Q.low ? 7 : 17);
    G.close(() => { G.pen(M.PAINT, 0x20262a, 0.6); G.box(0, h + 0.66, 0, w - 1.6, 0.18, z1 - z0 - 0.8, 0.02); for (const s of [-1, 1]) for (const e of [-1, 1]) for (let k = 0; k < 3; k++) G.box(s * (w / 2 + 0.012), yc + 0.04, e * (3.05 + k * 0.9), 0.035, 0.56, 0.05, 0); });
    // Bullwheel
    G.pen(M.STEEL, 0x8d9498, 0.4); G.at([0, h, 0], 0, () => { G.lathe([[g - 0.22, -0.13], [g + 0.03, -0.11], [g - 0.05, 0], [g + 0.03, 0.11], [g - 0.22, 0.13], [g - 0.22, -0.13]], n); G.lathe([[0.42, -0.2], [0.42, 0.45]], 12); for (let k = 0; k < 6; k++) G.at([0, 0, 0], (k / 6) * TAU, () => G.box(0, 0, g / 2, 0.16, 0.14, g - 0.5, 0.01)); });
    for (const s of [-1, 1]) { G.pen(M.LAMP, 0xffdca8, 1); G.box(s * 1.9, h + 0.55, 0, 0.18, 0.06, 4.6, 0.01); G.lamp([s * 1.9, h + 0.2, 0], 15, 2.4, { hue: FLOOD }); }
  }));
  const hut = o > 0 ? P(10.6, 0) : P(-1.5, 6.4), sign = o > 0 ? P(8.6, 4.0) : P(6.5, 6.0);
  S.obj(() => bank(S, ground, hut[0], hut[2], (a) => (1.55 / max(abs(cos(a)), abs(sin(a)))) * 0.96, (a) => 0.45 + 0.2 * cos(a - 0.6), 0.9, 16));
  G.obj(() => G.at([hut[0], ground(hut[0], hut[2]) - 0.05, hut[2]], line.yaw + (o > 0 ? PI : 0), () => cabin(G, 2.7, 3.1, 2.45, Q)));
  // Rails to queue between, and a sign.
  if (o < 0) for (const s of [-1.4, 0.9, 3.4]) G.obj(() => { const R = Array.from({ length: 7 }, (_, k) => { const q = P(3 + k * 1.6, s); return [q[0], ground(q[0], q[2]) + 0.95, q[2]]; }); G.pen(M.PAINT, C.blue, 0.4).thin(); G.tube(R, 0.022, 5, 0); G.tube(R.map((a) => [a[0], a[1] - 0.45, a[2]]), 0.018, 5, 0); for (const a of R) G.tube([[a[0], a[1] - 1.3, a[2]], a], 0.028, 5, 0); });
  signpost(G, S, ground, sign[0], sign[2], line.yaw + (o < 0 ? PI : 0), PRINT.lift, 2.3, 0.96, 1.7); return ground;
}

// A timber cabin: origin in the middle of its floor, door towards -z.
function cabin(G, w, l, h, Q, hex = 0x8a5a34) {
  const e = 0.42, rise = w * 0.30;
  G.pen(M.STONE, C.stone, 0.8); G.box(0, -0.85, 0, w + 0.14, 2.1, l + 0.14, 0.03);
  G.pen(M.WOOD, hex, 0.30, 0.15); G.prism([[-w / 2, 0.18], [w / 2, 0.18], [w / 2, h], [0, h + rise], [-w / 2, h]], -l / 2, l / 2, 0.02);
  G.pen(M.WOOD, C.dark, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) G.box(x * w / 2, h / 2, z * l / 2, 0.15, h, 0.15, 0.02, 1);
  roof(G, w, l, h, rise, e, e, 0.30, Q.low ? 1 : 0, 0.09);
  const win = (x, y, z, yaw, ww, hh, id) => G.at([x, y, z], yaw, () => pane(G, ww, hh, id));
  win(w / 2 + 0.01, h * 0.60, 0, PI / 2, l * 0.52, h * 0.36, 1); win(-w / 2 - 0.01, h * 0.60, 0, -PI / 2, l * 0.52, h * 0.36, 2); win(0, h * 0.60, l / 2 + 0.01, 0, w * 0.52, h * 0.36, 3);
  G.pen(M.WOOD, 0x3c5a4c, 0.24); G.at([0, 0.2, -l / 2 - 0.02], PI, () => { G.box(0, 0.98, 0, 0.86, 1.95, 0.05, 0.012, 1); G.pen(M.LAMP, 0xffc27a, 0.8); G.box(0.62, 1.75, 0.07, 0.10, 0.16, 0.10, 0.02); G.lamp([0.62, 1.8, 0.5], 9, 2); });
}
// A window: glass with a room behind it, timber round it, snow on the sill. Faces +z.
function pane(G, w, h, id, frame = 0x5a3820, sill = true, lod = 0) {
  G.pen(M.WINDOW, frame, w / h / 4); G.sheet(2, 2, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0.02], { uv: (u, v) => [id + 0.001 + u * 0.998, v] });
  G.pen(M.WOOD, frame, 0); const t = 0.07; if (lod === 2) { G.sheet(2, 2, (u, v) => [(u - 0.5) * (w + t * 2.4), (v - 0.5) * (h + t * 2.4), 0.008]); return; }
  if (lod) { for (const s of [-1, 1]) { G.box(s * (w / 2 + t / 2), 0, 0.02, t, h + t * 2, 0.09, 0, 1, 16); G.box(0, s * (h / 2 + t / 2), 0.02, w, t, 0.09, 0, 0, 16); } return; }
  for (const s of [-1, 1]) { G.box(s * (w / 2 + t / 2), 0, 0.02, t, h + t * 2, 0.09, 0.012, 1); G.box(0, s * (h / 2 + t / 2), 0.02, w, t, 0.09, 0.012, 0); }
  if (sill) { G.box(0, -h / 2 - t - 0.02, 0.07, w + 0.26, 0.05, 0.20, 0.01, 0); G.pillow(0, -h / 2 - t + 0.005, 0.08, w + 0.18, 0.17, 0.09, 6, 4); }
}
// Two pitches with deep eaves, and the winter's snow lying on them: rounded over at the edge and hanging a little past it.
// The ridge runs along z at height h + rise. e, ez: overhang at the eaves and at the gables. deep: how much snow.
function roof(G, w, l, h, rise, e, ez, deep, lod, thick = 0.16) {
  const k = rise / (w / 2), W = w / 2 + e, Z = l / 2 + ez, yr = h + rise + 0.10, at = (x) => yr - abs(x) * k, c = 1 / hypot(1, k);
  G.pen(M.WOOD, 0x5b3a22, 0.36); for (const s of [-1, 1]) G.prism([[0, yr], [s * W, at(W)], [s * W, at(W) - thick / c], [0, yr - thick / c]], -Z, Z, lod ? 0 : 0.012);
  G.pen(M.WOOD, 0x6e4526, 0); if (lod < 2) for (const z of [-Z - 0.03, Z + 0.03]) for (const s of [-1, 1]) G.at([s * W / 2, at(W / 2) - thick / c / 2 - 0.02, z], [0, 0, -s * Math.atan(k)], () => G.box(0, 0, 0, W / c, thick + 0.10, 0.06, lod ? 0 : 0.012, 0));
  if (!lod) { G.pen(M.WOOD, 0x53341d, 0); const n = max(2, round(l / 0.95)); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) G.at([s * (w / 2 + e * 0.42), at(w / 2 + e * 0.42) - thick / c - 0.055, lerp(-l / 2, l / 2, i / n)], [0, 0, -s * Math.atan(k)], () => G.box(0, 0, 0, e * 1.1, 0.13, 0.10, 0.01, 0)); }
  // Snow: profile across one eave [out past the edge, up from the roof], the ridge softened in the middle.
  const E = lod ? [[-0.02, -0.02], [0.13, 0.35], [-0.10, 0.92], [-0.75, 1.0]] : [[-0.03, -0.03], [0.09, 0.02], [0.17, 0.24], [0.16, 0.55], [0.05, 0.84], [-0.16, 0.98], [-0.7, 1.0]], ends = lod ? [[0.02, 0.0], [0.12, 0.6], [-0.2, 1]] : [[-0.02, 0], [0.10, 0.12], [0.16, 0.45], [0.10, 0.80], [-0.12, 0.97], [-0.6, 1]];
  const xs = []; for (const s of [-1, 1]) { const q = E.map(([o, u]) => [s * (W + o * (0.55 + deep * 0.6)), u]); if (s < 0) xs.push(...q); else xs.push([-0.35, 1.02], [0, 0.86], [0.35, 1.02], ...q.reverse()); }
  const zs = ends.map(([o, u]) => [Z + o * (0.55 + deep * 0.6), u]), m = max(2, round(l / (lod ? 6 : 2.2))), mids = Array.from({ length: m - 1 }, (_, i) => [lerp(-Z + 0.7, Z - 0.7, (i + 1) / m), 1]), rows = [...zs.map(([z, u]) => [-z, u]), ...mids, ...zs.reverse()];
  const N = new Noise(round(w * 31 + l * 17)), P = []; for (const [z, v] of rows) for (const [x, u] of xs) { const d = deep * (0.85 + 0.35 * N.n2(x * 0.45, z * 0.45)) * (1 + 0.25 * smooth(0, W, abs(x))); P.push(x, at(min(abs(x), W)) - max(abs(x) - W, 0) * 0.4 + (u < 0 ? u : u * v * d + (v === 0 ? -0.03 : 0)), z); }
  const nr = gridNormals(P, xs.length, rows.length, 1), i0 = (rows.length >> 1) * xs.length + (xs.length >> 1), f = nr[i0 * 3 + 1] < 0 ? -1 : 1, id = []; G.pen(M.SNOW); for (let i = 0; i < P.length / 3; i++) { const u = xs[i % xs.length][1], v = rows[floor(i / xs.length)][1]; id.push(G.v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], nr[i * 3] * f, nr[i * 3 + 1] * f, nr[i * 3 + 2] * f, 0, 0, u <= 0.03 || v <= 0.12 ? 0.7 : 1)); }
  G.grid(id, xs.length, rows.length);
}
function icicles(G, a, b, n, r, long = 0.7) { G.pen(M.ICE); for (let i = 0; i < n; i++) { const p = mix3(a, b, r()), l = long * (0.15 + 0.85 * r() ** 2); G.tube([[p[0], p[1] + 0.03, p[2]], [p[0], p[1] - l * 0.45, p[2]], [p[0], p[1] - l, p[2]]], (t) => (0.012 + l * 0.05) * [1, 0.5, 0.03][round(t * 2)], 4, 0); } }

// ==== finish =========================================================================================
function buildFinish(G, S, world, Q, crowd) {
  const { plan, terrainAt: T } = world, f = plan.marks.finish, cx = (d) => plan.at(plan.cx, d), r = rng(plan.seed * 23 + 8), X = cx(f), P = (u, d, h = 0) => { const x = cx(d) + u; return [x, T(x, -d) + h, -d]; }; G.ground = T;
  // Inflatable arch: sewn from rings, so it swells between the seams.
  const half = 12.8, top = 8.4, R = 0.92, y0 = min(T(X - half, -f), T(X + half, -f)), n = Q.low ? 10 : 18, ys = y0 + top;
  const arc = [[-half, T(X - half, -f) - 0.4 - y0], [-half, top - 2.6], [-half + 2.3, top], [half - 2.3, top], [half, top - 2.6], [half, T(X + half, -f) - 0.4 - y0]].map(([x, y]) => [X + x, y0 + y, -f]);
  const tubeRun = (a, b, hex) => { const L = dist(a, b), k = max(1, round(L / 1.25)), pts = [], rad = []; for (let i = 0; i <= k; i++) { const t = i / k, e = 0.035 / L; if (Q.low) { pts.push(mix3(a, b, t)); rad.push(R); continue; } if (i) { pts.push(mix3(a, b, t - e * 6)); rad.push(R * 0.995); } pts.push(mix3(a, b, t)); rad.push(R * 0.945); if (i < k) { pts.push(mix3(a, b, t + e * 6)); rad.push(R * 0.995); pts.push(mix3(a, b, t + 0.5 / k)); rad.push(R * 1.015); } } G.pen(M.PAINT, hex, 0.34, 0.3); G.tube(pts, (t, i) => rad[i], n, 0); };
  G.obj(() => {
    const cols = [0x123c30, 0x1c5644, C.yellow, 0x1c5644, 0x123c30]; for (let i = 0; i < 5; i++) tubeRun(arc[i], arc[i + 1], cols[i]);
    for (let i = 1; i < 5; i++) { G.pen(M.PAINT, i === 1 || i === 4 ? 0x1c5644 : C.yellow, 0.34, 0.3); G.at(arc[i], 0, () => G.lathe(Array.from({ length: 7 }, (_, k) => { const a = (k / 6 - 0.5) * PI; return [cos(a) * R * 0.97, sin(a) * R * 0.97]; }), n)); }
    G.pen(M.PRINT, 0xffffff, 0.36); for (const s of [0, 1]) G.at([X, ys, -f], s * PI, () => G.sheet(Q.low ? 5 : 15, 7, (u, v) => { const a = lerp(53, -53, v) * DEG, q = R * 1.035; return [(u - 0.5) * 15.6, sin(a) * q, cos(a) * q]; }, { uv: (u, v) => at01(s ? PRINT.archBack : PRINT.arch, u, v), flip: -1 }));
    G.pillow(X, ys + R * 0.90, -f, half * 2 - 6, 0.9, 0.24, Q.low ? 7 : 25, 5);
    G.pen(M.PAINT, 0x1a1d20); for (const s of [-1, 1]) for (const o of [-1, 1]) { const a = [X + s * (half + 0.6), y0 + top - 2.4, -f], b = [X + s * (half + 3.0), 0, -f + o * 4.6]; b[1] = T(b[0], b[2]) - 0.1; G.rope([a, b], 0.008); }
    // The fan that keeps it standing.
    const b = P(half + 1.7, f + 1.2); G.at([b[0], b[1] + 0.35, b[2]], 0.4, () => { G.pen(M.PAINT, C.orange, 0.45, 0.6); G.box(0, 0, 0, 0.7, 0.75, 0.6, 0.05); G.pen(M.PAINT, 0x15181a, 0.6); G.cyl([0, 0.02, 0.29], [0, 0.02, 0.33], 0.26, 0.26, 14, 2); G.cyl([-0.35, 0, 0], [-0.9, -0.05, 0.1], 0.2, 0.24, 9, 0); });
  });
  for (const s of [-1, 1]) S.obj(() => bank(S, T, X + s * half, -f, () => R * 0.98, (a) => 0.42 + 0.2 * cos(a - 0.6), 1.0, Q.low ? 9 : 18));
  S.obj(() => { for (const [a, w, t] of [[0, 0.5, 0], [0.62, 0.16, 1]]) dyeLine(S, T, X, X, -f, 0, -1, a, -half + 0.8, half - 0.8, w, t); });

  // Sponsor boards lean on the nets of the finish and go with them, foot and all: hence one height over the ground for all of a board.
  const out = (o) => world.penAt(f + o), Bs = [PRINT.boardA, PRINT.boardB, PRINT.boardC, PRINT.boardD], bn = Q.low ? 5 : 9;
  const board = (R, w = 4.6, h = 0.69, t = 0.04) => {
    const face = (z, o) => G.sheet(bn, 2, (u, v) => [(u - 0.5) * w, (0.5 - v) * h, z], o);
    G.pen(M.PAINT, 0xb9c0c2, 0.45); face(-t, {}); G.sheet(bn, 2, (u, v) => [(u - 0.5) * w, h / 2, (v - 1) * t], { flip: -1 }); for (const e of [-1, 1]) G.sheet(2, 2, (u, v) => [e * w / 2, (0.5 - v) * h, (u - 1) * t], { flip: e });
    G.pen(M.PRINT, 0xffffff, 0.35); face(0, { uv: (u, v) => at01(R, u, v), flip: -1 }); G.close(() => G.pillow(0, h / 2, -t / 2, w - 0.1, 0.06, 0.05, 11, 4));
  };
  for (const s of [-1, 1]) for (let o = -27, k = s < 0 ? 0 : 2; o < 90; o += 6.95, k++) {
    if (abs(o) < 3.5) continue; // the arch stands there
    const p = P(s * (out(o) - 0.14), f + o), q = P(s * (out(o + 1) - 0.14), f + o + 1), e = s < 0 ? 1 : -1, yaw = Math.atan2(-e * (q[2] - p[2]), e * (q[0] - p[0])), along2 = (t) => T(p[0] + cos(yaw) * t, p[2] - sin(yaw) * t);
    G.slot = 10; G.obj(() => G.at([p[0], (along2(-2.2) + along2(2.2)) / 2 + 0.40, p[2]], [yaw, -0.16, Math.atan((along2(2.2) - along2(-2.2)) / 4.4)], () => board(Bs[k % 4]))); G.slot = undefined;
  }
  // Feather flags on the way in.
  for (const s of [-1, 1]) [-38, -23, -8.5].forEach((o, k) => { const p = P(s * (out(o) + 1.3), f + o); S.obj(() => bank(S, T, p[0], p[2], () => 0.05, () => 0.14, 0.35, 8)); G.obj(() => feather(G, [PRINT.flagA, PRINT.flagB, PRINT.flagC][(k + (s > 0 ? 1 : 0)) % 3], 4.8, 1.05, 0.25, p)); });
  // Clock
  { const p = P(-half - 3.4, f - 0.5); G.obj(() => G.at(p, 0.22, () => { G.pen(M.STEEL, C.zinc, 0.5, 0.4).thin(); for (const s of [-1, 1]) { G.cyl([s * 1.25, -0.4, -0.12], [s * 1.25, 3.9, -0.12], 0.05, 0.05, 8, 2); G.cyl([s * 1.25, 2.4, -0.12], [s * 1.25, -0.1, -1.6], 0.03, 0.03, 6, 0); } G.pen(M.PAINT, 0x101214, 0.4, 0.8); G.box(0, 3.25, 0, 3.1, 1.12, 0.20, 0.025); G.pen(M.PRINT, 0xffffff, 0.25); G.slot = undefined; G.sheet(2, 2, (u, v) => [(u - 0.5) * 2.9, 3.25 + (0.5 - v) * 0.965, 0.106], { uv: (u, v) => at01(PRINT.clock, u, v), flip: -1 }); G.pillow(0, 3.80, 0, 3.0, 0.18, 0.14, 11, 4); })); }
  // Tents behind the crowd.
  for (const [u, o, hex, b] of [[25.5, 6, C.yellow, 1], [-26, 14, C.red, 3], [26.5, 24, C.blue, 2], [-27, 32, C.yellow, 0]]) { const p = P(u, f + o); G.obj(() => tent(G, p, u < 0 ? -PI / 2 + 0.2 : PI / 2 - 0.15, hex, [PRINT.boardA, PRINT.boardB, PRINT.boardC, PRINT.boardD][b], Q)); }

  // Everyone who came to watch, thickest at the line.
  const N = Q.low ? 34 : 78; for (let i = 0; i < N; i++) {
    const s = i % 5 < 3 ? 1 : -1, o = r() < 0.62 ? r.range(-9, 17) : r.range(-26, 52), row = r() ** 1.6 * 3.6, u = s * (out(o) + 0.95 + row), p = P(u, f + o); if (abs(o) < 1.8 && abs(u) < 14.8) continue; // not in the legs of the arch
    const look = P(r.range(-3, 3), f - 16 + o * 0.5); crowd.push([p[0], p[1] - 0.03, p[2], Math.atan2(look[0] - p[0], look[2] - p[2]) + r.range(-0.35, 0.35), r(), r.range(0.86, 1.06), r() < 0.7 - row * 0.12 ? r.range(0.45, 1) : r.range(0, 0.12), 0]);
  }
  G.ground = 0;
}
function tent(G, p, yaw, hex, board, Q) {
  G.at(p, yaw, () => { // opens towards +z
    const a = 1.9, h = 2.15, t = 3.55; G.pen(M.STEEL, C.zinc, 0.5); for (const x of [-1, 1]) for (const z of [-1, 1]) G.box(x * a, h / 2 - 0.3, z * a, 0.05, h + 0.6, 0.05, 0.006, 1);
    G.pen(M.CLOTH, hex, 0.2, 0.5); for (let k = 0; k < 4; k++) G.at([0, 0, 0], k * PI / 2, () => { const e = a + 0.06, sag = (u, v) => -0.10 * sin(u * PI) * sin(v * PI); G.sheet(Q.low ? 3 : 7, Q.low ? 3 : 6, (u, v) => { const w = lerp(0.03, e, v); return [(u - 0.5) * 2 * w, lerp(t, h, v ** 0.8) + sag(u, v), w]; }, { two: true, flip: -1, ao: () => 1 }); G.sheet(2, 2, (u, v) => [(u - 0.5) * 2 * e, h - v * 0.34, e], { two: true, flip: -1, hang: (u, v) => v * 0.10 }); });
    G.at([0, h - 0.17, a + 0.075], 0, () => { G.pen(M.PRINT, 0xffffff, 0.6); G.sheet(2, 2, (u, v) => [(u - 0.5) * 1.9, (0.5 - v) * 0.285, 0], { uv: (u, v) => at01(board, u, v), flip: -1 }); });
    G.pen(M.CLOTH, 0xe9eef0, 0.2); G.sheet(3, 3, (u, v) => [(u - 0.5) * 2 * a, h * (1 - v), -a], { two: true, flip: 1, hang: (u, v) => sin(u * PI) * v * 0.15 });
    G.pen(M.WOOD, 0x9a6a3c, 0.2); G.box(0, 0.86, 0.9, 3.0, 0.06, 0.7, 0.01); G.box(0, 0.40, 1.2, 3.0, 0.86, 0.04, 0.008); G.pen(M.LAMP, 0xffc27a, 0.7); G.at([0, h - 0.15, 0], 0, () => G.lathe([[0, -0.09], [0.08, -0.05], [0.08, 0.04], [0, 0.08]], 8)); G.lamp([0, h - 0.35, 0], 7, 2);
  });
}

// ==== village ========================================================================================
// A handful of chalets, built and shaded once at bake() in three levels of detail, then set down on every plot.
// The gable with the balcony faces -z.
const CHALETS = [
  { w: 9.4, l: 12.0, floors: 2, stone: 1, hex: 0x7a4a28, shut: 0x2f5a45 }, { w: 9.4, l: 12.6, floors: 2, stone: 0.4, hex: 0x5a3520, shut: 0x9c2f24 },
  { w: 9.2, l: 11.6, floors: 1, stone: 0.35, hex: 0x8f5c33, shut: 0x2c5478 }, { w: 9.6, l: 12.8, floors: 1, stone: 1, hex: 0x684025, shut: 0x35604a },
  { w: 15, l: 30, floors: 3, stone: 1, hex: 0x6e4325, shut: 0x2f5a45, lodge: true },
];
function chalet(o, seed, lod) {
  const G = new Geo(8192), { w, l, floors, hex, lodge } = o, r = rng(seed * 131 + 7), F = lodge ? 3.0 : 2.7, st = o.stone * F, H = floors * F + (lodge ? 1.2 : 0.9), rise = w * (lodge ? 0.24 : 0.27), W = w / 2, Lz = l / 2, near = lod === 0, far = lod === 2; let id = seed * 40 + 1;
  const box = (x, y, z, a, b, c, bevel, grain, skip) => G.box(x, y, z, a, b, c, near ? bevel : 0, grain, skip);
  G.pen(M.STONE, 0x96918a, 0.8); box(0, (st - 3) / 2, 0, w + 0.24, st + 3, l + 0.24, 0.05);
  G.pen(M.WOOD, hex, 0.36); G.prism([[-W, st], [W, st], [W, H], [0, H + rise], [-W, H]], -Lz, Lz, near ? 0.03 : 0);
  if (!far) {
    G.pen(M.WOOD, 0x4b2d1a, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) box(x * W, (st + H) / 2, z * Lz, 0.26, H - st, 0.26, 0.03, 1);
    for (let k = 1; k <= floors; k++) { const y = k * F; if (y < st + 0.05) continue; for (const x of [-1, 1]) box(x * W, y, 0, 0.16, 0.24, l + 0.3, 0.02, 2); for (const z of [-1, 1]) box(0, y, z * Lz, w + 0.3, 0.24, 0.16, 0.02, 0); }
  }
  // Log ends stand proud where the walls cross.
  if (near) for (const x of [-1, 1]) for (const z of [-1, 1]) for (let y = st + 0.3; y < H - 0.2; y += 0.42) { G.pen(M.WOOD, 0x9c6b40, 0); G.box(x * W, y, z * (Lz + 0.26), 0.17, 0.2, 0.34, 0.05, 2); G.box(x * (W + 0.26), y + 0.21, z * Lz, 0.34, 0.2, 0.17, 0.05, 0); }
  const eave = lodge ? 1.7 : 1.3, ez = lodge ? 2.2 : 1.75; roof(G, w, l, H, rise, eave, ez, lodge ? 0.72 : 0.62, lod, 0.20);
  // Purlins carry the deep gables.
  if (!far) { G.pen(M.WOOD, 0x5b3a22, 0); for (const z of [-1, 1]) for (const [x, y] of [[0, H + rise - 0.28], [-W, H - 0.24], [W, H - 0.24], [-W / 2, H + rise / 2 - 0.28], [W / 2, H + rise / 2 - 0.28]]) box(x, y, z * (Lz + ez / 2), 0.20, 0.26, ez + 0.1, 0.03, 2); }
  const win = (x, y, z, yaw, ww, hh, shut = true) => G.at([x, y, z], yaw, () => { pane(G, ww, hh, id++, 0x5a3820, true, lod); if (shut) { G.pen(M.WOOD, o.shut, 0.22); for (const s of [-1, 1]) { const a = s * (ww + 0.12 + ww * 0.26); if (far) G.sheet(2, 2, (u, v) => [a + (u - 0.5) * ww * 0.5, (0.5 - v) * hh, 0.05], { flip: -1 }); else box(a, 0, 0.045, ww * 0.5, hh + 0.08, 0.05, 0.012, 1, 16); } } });
  // Sides
  const ns = max(2, round(l / (lodge ? 3.4 : 3.6))); for (let k = 0; k < floors; k++) for (const s of [-1, 1]) for (let i = 0; i < ns; i++) { if (!lodge && r() < 0.22) continue; const off = (k + 1) * F <= st + 0.05 ? 0.125 : 0.01; win(s * (W + off), k * F + F * 0.56, lerp(-Lz, Lz, (i + 0.5) / ns), s * PI / 2, lodge ? 1.15 : 0.95, lodge ? 1.35 : 1.1, off < 0.1); }
  // Gables
  for (const s of [-1, 1]) for (let k = 0; k < floors; k++) { const y = k * F, face = Lz + ((k + 1) * F <= st + 0.05 ? 0.125 : 0.01), n = lodge ? 4 : 2, big = s < 0 && k > 0; for (let i = 0; i < n; i++) win(lerp(-W, W, (i + 0.5) / n) * 0.94, y + F * (big ? 0.50 : 0.56), s * face, s < 0 ? PI : 0, big ? (lodge ? 2.0 : 1.7) : lodge ? 1.5 : 1.15, big ? 1.95 : 1.15, !big && face - Lz < 0.1); }
  if (lodge) { const y = floors * F + 0.75; for (const x of [-2.1, 0, 2.1]) win(x, y + (x ? 0 : 0.35), -Lz - 0.01, PI, 1.8, x ? 1.4 : 2.1, false); G.at([0, 2 * F - 0.05, -Lz - 0.12], PI, () => { G.pen(M.PAINT, 0x2a1a0e, 0.5); box(0, 0.62, 2.60, 9.0, 0.98, 0.08, 0.02); G.pen(M.PRINT, 0xffffff, 0.5); G.sheet(2, 2, (u, v) => [(u - 0.5) * 8.6, 0.62 + (0.5 - v) * 0.86, 2.645], { uv: (u, v) => at01(PRINT.lodge, v, 1 - u), flip: -1 }); }); }
  else win(0, H + rise * 0.34, -Lz - 0.01, PI, 0.9, 0.95, false);
  // Balconies across the front, each board cut and spaced.
  const depth = lodge ? 2.6 : 1.5, bw = w + (lodge ? 1.6 : 1.0); for (let k = 1; k < floors; k++) { const y = k * F - 0.05, z = -Lz - depth / 2, zf = -Lz - depth + 0.08; G.pen(M.WOOD, 0x6b4327, 0.3); box(0, y, z, bw, 0.14, depth, 0.015, 0);
    G.pen(M.WOOD, 0x4b2d1a, 0); if (!far) { for (const x of [-1, 1]) { box(x * (bw / 2 - 0.1), y + 0.55, zf, 0.13, 1.15, 0.13, 0.015, 1); G.at([x * (W - 0.15), y - 0.45, -Lz - depth * 0.42], [0, 0.75, 0], () => box(0, 0, 0, 0.15, 0.15, depth * 1.1, 0.02, 2)); box(x * (bw / 2 - 0.1), y + 1.08, z, 0.13, 0.10, depth, 0.015, 2); } box(0, y + 1.08, zf, bw, 0.10, 0.15, 0.015, 0); }
    G.pen(M.WOOD, 0x8a5a34, 0); if (near) { const nb = round(bw / 0.24); G.box(0, y + 0.30, zf, bw, 0.06, 0.05, 0, 0); for (let i = 0; i < nb; i++) G.box(lerp(-bw / 2 + 0.2, bw / 2 - 0.2, i / (nb - 1)), y + 0.60, zf, 0.155, 0.84, 0.035, 0, 1, 12); for (const x of [-1, 1]) { const m = round(depth / 0.26); for (let i = 1; i < m; i++) G.box(x * (bw / 2 - 0.1), y + 0.60, lerp(-Lz, -Lz - depth, i / m), 0.035, 0.84, 0.16, 0, 1, 12); } G.pillow(0, y + 1.125, zf, bw - 0.05, 0.15, 0.13, 15, 4); G.pillow(0, y + 0.07, -Lz - depth * 0.55, bw - 0.5, depth * 0.75, 0.22, 11, 6); }
    else { G.pen(M.WOOD, 0x8a5a34, 0.40); box(0, y + 0.62, zf, bw - 0.1, 0.96, 0.05, 0, 1); for (const x of [-1, 1]) box(x * (bw / 2 - 0.1), y + 0.62, z, 0.05, 0.96, depth, 0, 1); G.pen(M.SNOW); G.box(0, y + 1.15, zf, bw, 0.08, 0.16, 0, 0, 4); } }
  // Front door, a step, a lamp each side.
  if (!far) G.at([0, 0, -Lz - (st >= F ? 0.13 : 0.03)], PI, () => { G.pen(M.WOOD, o.shut, 0.3); box(0, 1.08, 0.03, lodge ? 1.9 : 1.0, 2.15, 0.08, 0.015, 1); G.pen(M.WOOD, 0x4b2d1a, 0); box(0, 2.22, 0.06, lodge ? 2.3 : 1.35, 0.16, 0.16, 0.02, 0); for (const s of [-1, 1]) { G.pen(M.LAMP, 0xffbe72, 1); box(s * (lodge ? 1.35 : 0.82), 1.85, 0.12, 0.13, 0.20, 0.13, 0.025); } G.pen(M.STONE, 0x96918a, 0.8, 0.8); box(0, -0.12, 0.7, lodge ? 4.5 : 2.2, 0.3, 1.3, 0.03); });
  // Chimneys
  for (const a of lodge ? [1, -1] : [1]) { const cx = a * W * 0.42, cz = a * Lz * 0.35, cy = H + rise * (1 - 0.42); G.pen(M.STONE, 0x8a857e, 0.8, 0.3); box(cx, cy + 0.7, cz, 0.95, 2.6, 0.95, 0.04); if (far) { G.pen(M.SNOW); G.box(cx, cy + 2.2, cz, 1.0, 0.4, 1.0, 0.12); continue; } box(cx, cy + 2.02, cz, 1.15, 0.14, 1.15, 0.03); G.pen(M.STEEL, 0x55595c, 0.6); for (const e of [-1, 1]) box(cx + e * 0.42, cy + 2.22, cz, 0.06, 0.30, 0.8, 0.01); G.pen(M.STONE, 0x8a857e, 0.8); box(cx, cy + 2.40, cz, 1.05, 0.09, 1.05, 0.02); G.pillow(cx, cy + 2.45, cz, 1.0, 1.0, 0.36, near ? 7 : 5, near ? 7 : 5); }
  // Icicles where the eaves drip, firewood by the wall.
  if (near) {
    const k = rise / W, y = H + 0.10 - eave * k - 0.22; for (const s of [-1, 1]) icicles(G, [s * (W + eave - 0.03), y, -Lz - ez + 0.3], [s * (W + eave - 0.03), y, Lz + ez - 0.3], round(l * 2.2), r, 0.85);
    G.at([W + (st >= F ? 0.5 : 0.42), 0, Lz * 0.3], 0, () => { for (let a = 0; a < 6; a++) for (let b = 0; b < 11; b++) { G.pen(M.WOOD, [0xc79a63, 0xb98a55, 0xa97a48][(a * 5 + b * 3) % 3], 0, a === 5 ? 0.8 : 0); G.cyl([-0.28, 0.12 + a * 0.19, (b + (a & 1) * 0.5) * 0.2 - 1.1], [0.28 + r.range(-0.03, 0.03), 0.12 + a * 0.19, (b + (a & 1) * 0.5) * 0.2 - 1.1], 0.10, 0.10, 6, 2); } G.pillow(0.02, 1.2, 0, 0.6, 2.4, 0.22, 5, 9); });
  }
  G.bake(0, 0, 0, lodge ? 0.34 : 0.24, 3.0, 0.92);
  return G;
}
// Returns one instance per plot: position, yaw; scale. The plinth takes up the slope behind the house.
function buildVillage(G, S, world, Q) {
  const { village, seed } = world.plan, T = world.terrainAt, out = new Float32Array(village.length * 8), kind = new Uint8Array(village.length); let k = seed;
  village.forEach((v, j) => {
    const lodge = v.kind === 'lodge', i = kind[j] = lodge ? 4 : v.floors === 2 ? (k++ & 1) : 2 + (k++ & 1), o = CHALETS[i], sx = v.w / o.w, sz = v.l / o.l, z = -v.d; let lo = 1e9, sum = 0;
    const c = cos(v.yaw), s = sin(v.yaw), corner = [[-1, -1], [1, -1], [0, -1], [-1, 1], [1, 1], [0, 0]].map(([a, b]) => { const x = a * v.w / 2, q = b * v.l / 2; return T(v.x + x * c + q * s, z + q * c - x * s); }); for (const y of corner) { lo = min(lo, y); sum += y / corner.length; }
    out.set([v.x, lerp(lo, sum, 0.55), z, v.yaw, sx, lodge ? 1 : (sx + sz) / 2, sz, 0], j * 8);
    G.at([v.x, lerp(lo, sum, 0.55), z], v.yaw, () => { // light from the door and the windows
      if (lodge) { G.lamp([0, 3.4, -v.l / 2 - 4], 20, 3.6); for (const a of [-1, 1]) for (const b of [-0.32, 0, 0.32]) G.lamp([a * (v.w / 2 + 2), 2.6, b * v.l], 11, 1.4); }
      else { G.lamp([0, 2.1, -v.l / 2 - 1.7], 11, 2.4); for (const a of [-1, 1]) G.lamp([a * (v.w / 2 + 1.4), 1.6, 0], 8, 1.1); }
    });
    // Snow banked round the walls.
    S.obj(() => { const hw = v.w / 2 + 0.1, hl = v.l / 2 + 0.1, rad = (a) => { const x = cos(a) * c - sin(a) * s, q = cos(a) * s + sin(a) * c; return min(hw / max(abs(x), 1e-3), hl / max(abs(q), 1e-3)); }; bank(S, T, v.x, z, rad, (a) => 0.55 + 0.35 * cos(a - 0.6) + 0.15 * sin(a * 5 + v.x), 1.6, Q.low ? 16 : 36); });
  });
  return { data: out, kind };
}

// ==== Props ==========================================================================================
// How far away things are still drawn, or drawn in full, in metres.
const REACH = { high: { all: 1200, fine: 95, bank: 170, home: 75, chair: 30, person: 15, crowd: 60, rock: 20, stone: 55, cast: 200 }, medium: { all: 900, fine: 65, bank: 110, home: 48, chair: 20, person: 10, crowd: 44, rock: 12, stone: 40, cast: 200 }, low: { all: 650, fine: 30, bank: 60, home: 30, chair: 0, person: 7, crowd: 30, rock: 0, stone: 20, cast: 110 } }; // rock, stone: full and plain boulders, in metres for every metre of their size

// Height of one lip of the crevasse across the slope: [a, b, c] of a + b x + c x x, x from -1 to 1. It nowhere rises above the
// snow, so the lamp pass can tell ice down in the hole from snow beside it.
function lipHeight(world, side, half) {
  const { gap } = world.plan, line = side ? gap.d1 : gap.d0, out = side ? 1 : -1, P = []; let y0 = 0, y1 = 0, y2 = 0, s2 = 0, s4 = 0;
  for (let i = -8; i <= 8; i++) { const x = i / 8, X = gap.x + x * half, e = gap.edge(X)[side], y = world.terrainAt(X, -(e * out > line * out - 2 ? e + out * 0.2 : line)), q = x * x; P.push([x, y]); y0 += y; y1 += x * y; y2 += q * y; s2 += q; s4 += q * q; }
  const n = P.length, k = n * s4 - s2 * s2, a = (s4 * y0 - s2 * y2) / k, b = y1 / s2, c = (n * y2 - s2 * y0) / k;
  return [a + min(...P.map(([x, y]) => y - (a + b * x + c * x * x))), b, c];
}

export class Props {
  constructor({ quality = 'high' } = {}) {
    this.quality = quality; this.reach = REACH[quality] || REACH.high;
    this.Q = { low: quality === 'low', mid: quality === 'medium', high: quality === 'high' };
    const D = { SHADOW_FAST: this.Q.low, DITHER: this.Q.low || caps.maxSamples < 2 }, I = { ...D, INST: true }; // soft edges: spread over the samples of a pixel, or dithered where it has one
    this.p = {
      snow: new Program('props-snow', SNOW_VS, SNOW_FS, D), ice: new Program('props-ice', SNOW_VS, ICE_FS, D), plain: new Program('props-plain-shadow', PLAIN_SHADOW_VS, SHADOW_FS),
      solid: new Program('props-solid', SOLID_VS, SOLID_FS, D), solidS: new Program('props-solid-shadow', SOLID_SHADOW_VS, SHADOW_FS),
      inst: new Program('props-inst', SOLID_VS, SOLID_FS, I), instS: new Program('props-inst-shadow', SOLID_SHADOW_VS, SHADOW_FS, I),
      light: new Program('props-lights', LIGHT_VS, LIGHT_FS), glow: new Program('props-glow', GLOW_VS, GLOW_FS, this.Q.high ? { FINE: true } : { FAST: this.Q.low }), rope: new Program('props-ropes', ROPE_VS, ROPE_FS, D),
    };
    this.stats = { calls: 0, tris: 0 }; this.power = 1;
    this.sway = [0, 1, 2].map(() => ({ x: 0, v: 0 })); this.then = 0; this.dented = { uDents: 0, uDent: new Float32Array(12) }; // see swing()
  }

  // Everything that is the same on every mountain.
  bake(tex) {
    this.tex = tex; this.atlas = paintAtlas(this.Q.low);
    this.kinds = [0, 1, 2, 3, 4, 5].map((v) => boulder(v));
    this.rockF = new Flock(700, 26); this.chairF = new Flock(128, 2); this.manF = new Flock(420, 6);
    const inst = (f, G) => { const m = G.mesh(f.attrs()); return [m, m.nAll]; };
    // Boulders: six near by, the same six plain, four of them lean, then all of the plain and lean ones once more, bare.
    this.rockF.meshes = [[0, 6], [1, 6], [2, 4], [1, 6, true], [2, 4, true]].flatMap(([far, n, bare]) => this.kinds.slice(0, n).map((B, i) => (far || !this.Q.low ? inst(this.rockF, rockMesh(far > 1 ? boulder(i, true) : B, far, i * 13 + 5, bare)) : null)));
    this.chairF.meshes = [true, false].map((near) => inst(this.chairF, chair(near)));
    this.manF.meshes = [0, 1, 2, 3, 4, 5].map((k) => inst(this.manF, person(k % 3, k > 2)));
    this.homeF = new Flock(64, 15); this.homeF.meshes = [0, 1, 2].flatMap((lod) => CHALETS.map((o, i) => inst(this.homeF, chalet(o, i + 1, max(lod, this.Q.low ? 1 : 0)))));
  }

  setWorld(world) { atOnce(this.raising(world)); }
  *raising(world) { // in slices: see slices.js
    this.free();
    this.world = world;
    const { Q } = this, S = new SnowBuf(32768), G = new Geo(131072), crowd = [], line = yield* liftLine(world), { cloud } = world.plan;
    yield* buildKickers(world, Q, S);
    yield* buildRails(G, S, world, Q);
    yield* buildPiste(G, S, world, Q);
    if (!cloud?.above) buildStart(G, S, world, Q, crowd); // a mountain in the middle of an endless run begins and ends in the cloud (chain.js)
    yield;
    yield* buildLift(G, S, world, line, Q, crowd);
    if (!cloud?.below) buildFinish(G, S, world, Q, crowd);
    yield* buildNets(G, world, Q); yield;
    if (world.plan.superpipe || world.plan.jumps) yield* dressFinals({ G, S, M, C, PRINT, feather, bank, tent }, world, Q, crowd);
    this.homes = buildVillage(G, S, world, Q); yield;
    if (!cloud?.below) lampPosts(G, S, world, Q);
    yield* rockBanks(S, world, this.kinds, Q);
    this.snow = yield* S.meshing(); this.solid = yield* G.meshing(); this.crevasse = world.plan.gap ? yield* buildCrevasse(world, Q) : null; this.lights = yield* valleyLights(world, G, Q); this.lamps = lampMesh(G.lamps); this.ropes = yield* ropeMesh(G.ropes, G.lamps); this.casts = G.casts ? yield* G.casts.meshing() : null;
    world.lights = G.lamps; // the snow in the air wants to know where they hang
    const { gap } = world.plan, half = gap ? (gap.u1 - gap.u0) / 2 + 2 : 1; // no crevasse on this run: put it where no lamp shines
    this.glow = gap ? { uGap: [gap.x, half, -gap.d0, -gap.d1], uRimA: lipHeight(world, 0, half), uRimB: lipHeight(world, 1, half) } : { uGap: [1e6, 1, 0, -1], uRimA: [0, 0, 0], uRimB: [0, 0, 0] };
    // Rocks: where, which way round; radius, squash, snow, how far the middle is above the ground.
    const { data, n } = world.rocks; this.nRocks = n; this.rocks = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) { const o = i * 8; this.rocks.set([data[o], data[o + 1], data[o + 2], data[o + 4], data[o + 3], data[o + 6], data[o + 7], data[o + 1] - world.terrainAt(data[o], data[o + 2])], o); }
    // People first stand, then ride. Chairs follow the loop.
    this.loop = liftLoop(world, line); this.nChairs = round(this.loop.len / (Q.low ? 42 : 34)); this.chairs = new Float32Array(this.nChairs * 8);
    this.nCrowd = crowd.length; this.men = new Float32Array((crowd.length + this.nChairs * 4) * 8); crowd.forEach((c, i) => this.men.set(c, i * 8)); this.nMen = this.nCrowd;
    this.spots = this_;
    this.bytes = this.snow.bytes + this.solid.bytes + (this.crevasse ? this.crevasse.bytes : 0);
    return this;
  }

  prepare(view) {
    if (this.view !== view && !view.clouds.includes(this)) view.clouds.unshift(this); // for the light of the lamps, which goes under the spray
    this.view = view; this.tex = view.tex; this.stats.calls = 0; this.stats.tris = 0;
    if (!this.world) return;
    this.soften(view.terrain);
    this.ride(view.time); this.swing(view.time);
  }

  // The nets: pushed out where somebody is in one (world.dents, which physics.js fills in; a little more here, for their arms and the ends
  // of their board), and swinging back when they let go of it.
  swing(time) {
    const { dents } = this.world, { sway, dented } = this, h = clamp(time - this.then, 0, 0.05); this.then = time; let n = 0;
    for (let i = 0; i < sway.length; i++) {
      const o = dents[i], q = sway[i];
      if (o.held) { const x = o.deep + min(o.deep, 0.25); q.v = h ? (x - q.x) / h * 0.4 : q.v; q.x = x; } else { for (let k = 0; k < 4; k++) { q.v -= (260 * q.x + 7 * q.v) * h / 4; q.x += q.v * h / 4; } if (abs(q.x) + abs(q.v) * 0.05 < 0.004) q.x = q.v = 0; }
      if (!q.x) continue;
      dented.uDent[n * 4] = o.x; dented.uDent[n * 4 + 1] = o.z; dented.uDent[n * 4 + 2] = o.nx * q.x; dented.uDent[n++ * 4 + 3] = o.nz * q.x;
    }
    dented.uDents = n;
  }

  // The map of the snow must know of the crevasse.
  soften(t) { if (t.courseH && this.softened !== t.courseH) { if (this.world.plan.gap) softenShoulder(t, this.world); this.softened = t.courseH; } }

  // Move the chairs along, and whoever sits on them.
  ride(time) {
    const { chairs, men, nChairs, loop: { T, n, len } } = this, gap = len / nChairs; let m = this.nCrowd;
    for (let i = 0; i < nChairs; i++) {
      const s = i * gap + time * LIFT.speed, lap = floor(s / len), q = ((s - lap * len) / len) * n, a = q | 0, f = q - a, A = a * 5, o = i * 8, up = q > n * 0.505 && q < n * 0.985;
      let dy = T[A + 8] - T[A + 3]; if (dy > PI) dy -= TAU; else if (dy < -PI) dy += TAU;
      const yaw = T[A + 3] + dy * f, x = lerp(T[A], T[A + 5], f), y = lerp(T[A + 1], T[A + 6], f), z = lerp(T[A + 2], T[A + 7], f), h = lerp(T[A + 4], T[A + 9], f), sw = 0.035 * sin(time * 1.1 + i * 2.4) + 0.02 * sin(time * 0.63 + i);
      chairs[o] = x; chairs[o + 1] = y; chairs[o + 2] = z; chairs[o + 3] = yaw; chairs[o + 4] = sw; chairs[o + 5] = h; chairs[o + 6] = i * 0.37;
      if (!up) continue;
      const c = cos(yaw), sn = sin(yaw);
      for (let k = 0; k < 4; k++) {
        let r = sin((i * 7.13 + lap * 3.71 + k * 12.9) * 43.7) * 4375.85; r -= floor(r); if (r > 0.36) continue;
        const off = -0.78 + k * 0.52, p = m++ * 8; men[p] = x + c * off; men[p + 1] = y - 3.64; men[p + 2] = z - sn * off; men[p + 3] = yaw + PI; men[p + 4] = r * 2.7; men[p + 5] = 0.97; men[p + 6] = -1 - sw; men[p + 7] = h - 3.64;
      }
    }
    this.nMen = m;
  }

  draw(pass, post) {
    if (!this.world) return;
    if (pass === 'fx') { this.shine(post); this.lines(post); return; }
    const main = pass === 'main', { view, p, solid, reach } = this, planes = main ? view.planes : pass.planes, c = view.cam.pos;
    const g = this.crevasse && this.crevasse.ranges[0], far = g ? hypot(c[0] - g.x, c[1] - g.y, c[2] - g.z) : Infinity;
    if (main) {
      const common = this.common || (this.common = {}); common.uCourseM = view.terrain.courseM; common.uRockTex = this.tex.rock; common.uTrailTex = this.tex.trail; common.uAtlas = this.atlas; common.uPix = (2 * Math.tan(view.cam.fov / 2)) / view.post.h;
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); if (this.view.post.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      p.solid.use().set(shared()).set(common).set(this.dented); this.ranges(solid, planes, solid.core, reach.all); this.ranges(solid, planes, solid.fine, reach.fine);
      p.inst.use().set(shared()).set(common).set(this.dented); this.flocks(p.inst, planes, 3);
      p.snow.use().set(shared()).set(common); this.ranges(this.snow, planes, this.snow.ranges, reach.all); this.ranges(this.snow, planes, this.snow.fine, reach.bank);
      if (far < 1100) { p.ice.use().set(shared()).set(common); this.ranges(this.crevasse, planes, far > 170 ? this.crevasse.shadow : this.crevasse.ranges); }
      else if (this.trying) { p.ice.use().set(shared()).set(common); this.snow.draw(0, 3, 0); } // see warm() in game.js
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.CULL_FACE);
      if (view.cond.night > 0.01 || view.cond.dusk > 0.01) { p.light.use(); this.lights.draw(); this.stats.calls++; }
    } else {
      const i = pass.shadow, sh = view.shadows, small = this.small || (this.small = {}); small.uVP = pass.viewProj; small.uTexel = (2 * sh.radius[i]) / sh.size;
      p.plain.use().set(small); this.ranges(this.snow, planes); if (far < 330) this.ranges(this.crevasse, planes, this.crevasse.shadow);
      p.solidS.use().set(small).set(this.dented); this.ranges(solid, planes, solid.core); if (i < (this.Q.low ? 1 : 2)) this.ranges(solid, planes, solid.fine, reach.fine);
      if (this.casts && i < 2) this.ranges(this.casts, planes, this.casts.core); // a rope is far thinner than a texel of the big cascade
      p.instS.use().set(small).set(this.dented); this.flocks(p.instS, planes, i);
    }
  }

  // Light from the lamps. power: 1 as built, 0 off.
  shine(post) {
    const { cond } = this.view, on = max(cond.night, cond.dusk * 0.45) * this.power, u = this.glow; if (on < 0.02) return;
    u.uPower = on; u.uFlood = cond.night > 0.4 ? 1 : 0; u.uDepth = post.scene.depth; u.uScene = post.scene.tex; u.uProj = post.proj;
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.p.glow.use().set(u); this.lamps.draw(this.lamps.lamps); this.stats.calls++;
    gl.disable(gl.BLEND);
  }

  // The ropes, see ROPE_VS.
  lines(post) {
    if (!this.ropes.ropes) return;
    const u = this.line || (this.line = {}), { cond } = this.view; u.uDepth = post.scene.depth; u.uProj = post.proj; u.uCourseM = this.view.terrain.courseM; u.uPix = this.common.uPix; u.uPower = cond.night > 0.4 ? cond.night * this.power : 0;
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.p.rope.use().set(shared()).set(u).set(this.dented); this.ropes.draw(this.ropes.ropes); this.stats.calls++; this.stats.tris += this.ropes.ropes * 2;
    gl.disable(gl.BLEND);
  }

  // Everything instanced. pass: 0..2 a shadow cascade, 3 the picture. Shadows are cast by the plain versions.
  flocks(prog, planes, pass) {
    const { rocks, chairs, men, stats, kind = (this.kind = {}) } = this; this.planes = planes; this.pass = pass;
    kind.uKind = 0; prog.set(kind); this.rockF.draw(rocks, this.nRocks, this.pickRock || (this.pickRock = (i) => {
      const o = i * 8, r = this.rocks[o + 4], d = this.sees(this.rocks, o, 0, r * 1.35); if (d < 0 || d > r * 620 + 60 || (this.pass < 3 && d > r * this.reach.cast)) return -1;
      const kind = this.world.rocks.data[o + 5], lean = kind < 4 && d > 9 + r * this.reach.stone;
      // The lean boulder is a little bigger than the plain one: its shadow would lie on that in patches, the other way round it never does. So shadows come from the plain one, and from the lean one only where that saves more than another call costs.
      if (this.pass < 3) return 16 + kind + (lean && this.Q.low && this.pass > 1 ? 6 : 0);
      return kind + (lean ? 12 : this.Q.low || d > 9 + r * this.reach.rock ? 6 : 0);
    }), stats);
    kind.uKind = 3; prog.set(kind); this.homeF.draw(this.homes.data, this.homes.kind.length, this.pickHome || (this.pickHome = (i) => {
      const k = this.homes.kind[i], d = this.sees(this.homes.data, i * 8, 3, k === 4 ? 21 : 11), n = this.reach.home; if (d < 0) return -1;
      return k + 5 * min(2, (d < n ? 0 : d < n * 2.4 ? 1 : 2) + (this.pass < 3 ? 1 : 0));
    }), stats);
    kind.uKind = 1; prog.set(kind); this.chairF.draw(chairs, this.nChairs, this.pickChair || (this.pickChair = (i) => { const d = this.sees(this.chairs, i * 8, -1.8, 2.3); return d < 0 || d > 900 ? -1 : d < this.reach.chair && this.pass === 3 ? 0 : 1; }), stats);
    if (pass === 2 && this.Q.low) return; // a person is two texels wide in the big cascade there
    kind.uKind = 2; prog.set(kind); this.manF.draw(men, this.nMen, this.pickMan || (this.pickMan = (i) => { const o = i * 8, sit = this.men[o + 6] < 0, d = this.sees(this.men, o, 0.9, 1.2); return d < 0 || d > (sit ? 320 : 420) ? -1 : (sit ? 3 : 0) + (this.pass === 3 ? (d < this.reach.person ? 0 : d < this.reach.crowd ? 1 : 2) : this.pass ? 2 : 1); }), stats);
  }
  // How far away an instance is, or -1 when it is out of view.
  sees(a, o, up, r) { const x = a[o], y = a[o + 1] + up, z = a[o + 2], c = this.view.cam.pos; return seen(this.planes, x, y, z, r) ? hypot(x - c[0], y - c[1], z - c[2]) : -1; }

  // Draw the parts of a mesh that are in view, joining neighbours into one call.
  ranges(m, planes, list = m.ranges, reach = 0) {
    const c = this.view.cam.pos; let first = -1, count = 0;
    for (let k = 0; k <= list.length; k++) {
      const r = list[k]; let on = !!r && r.count > 0 && (r.lo ? boxSeen(planes, r.lo, r.hi) : seen(planes, r.x, r.y, r.z, r.r));
      if (on && reach && hypot(r.x - c[0], r.y - c[1], r.z - c[2]) - r.r > reach) on = false;
      if (on && count && r.first - first - count < 1200) { count = r.first + r.count - first; continue; } // a few hidden triangles cost less than another call
      if (r && !on) continue;
      if (count) { m.draw(0, count, first); this.stats.calls++; this.stats.tris += count / 3; count = 0; }
      if (on) { first = r.first; count = r.count; }
    }
  }

  free() { for (const k of ['snow', 'solid', 'crevasse', 'lights', 'lamps', 'ropes', 'casts']) { freeMesh(this[k]); this[k] = null; } }
  twin() { return twin(this, { snow: null, solid: null, crevasse: null, lights: null, lamps: null, ropes: null, casts: null }); }
  take(second) { take(this, second); }
}
