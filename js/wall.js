// What the avalanche looks like (where it is and how fast it goes: avalanche.js). It goes by `view.slide` alone, see noSlide() there, and by where the
// rider and the lens are: so a replay and the picture on the results show it too, and nothing in here has to be moved along when the next mountain begins.
//
// It is a cloud in earnest, not pictures of one. For every pixel of a small picture a ray goes into it, step by step, and asks how much snow there is and how
// much light gets there. What there is of it comes in three sizes:
// - MAP_FS, once a frame: a map as wide as the slope. How high the ground is, how high the cloud stands on it, how far its lobes reach out.
// - env() in the ray: a rounded head on that ground, a back that trails off, two arms past the rider, and a hollow round rider and lens that stays clear.
// - full(): billows on billows on billows out of a little block of noise, which roll up the face and back over the top.
// While the ray is outside, it knows how far off the cloud is at least, and jumps. Most pixels are done after a few steps, and all those that miss it after none.
// Then there is what is solid: broken blocks that it drives along at its foot, and the ones that lie about afterwards. And a hull that only throws a shadow.
import { gl, caps, Program, Target, Mesh, FRAME_GLSL, FS_VS, fullscreen, fmtHDR, fmtLDR } from './gl.js';
import { SHADOW_FS, shared } from './shading.js';
import { SKY_MAP_GLSL } from './atmosphere.js';
import { DEPTH_GLSL } from './post.js';
import { MAP_W, MAP_H, X0, D0 } from './course.js';
import { FX_GLSL, bind3, tex3 } from './particles.js';
import { FS as BLOCK_FS, lump, plate } from './chunks.js';
import { noSlide } from './avalanche.js';
import { clamp, lerp, sat, smooth, rng } from './math.js';

const VOL = 64;                                     // corners of the block of noise
const AHEAD = 96, DEEP = 208, MW = 192, MH = 80;    // the map: metres before the front and all in all, and its points
export const TALL = 19, HOLE = 5.6;                 // metres: how high it stands, and how much is clear round rider and lens
const QUAL = {
  high: { cut: 2, steps: 44, blocks: 340, lie: 700, fine: 1, taps: 2 },
  medium: { cut: 3, steps: 34, blocks: 220, lie: 420, fine: 1, taps: 2 },
  low: { cut: 4, steps: 26, blocks: 110, lie: 200, fine: 1, taps: 1 },
};

// All that the shaders need to know, out of the slide, x and d of the rider and the lens. Numbers only, into `o`.
export const blank = () => ({ on: false, front: 0, tall: 0, back: 60, roll: 0, x: 0, them: 0, tip: 0, arms: 0, hole: 0, shut: 0, left: 0, haze: 0, loose: 0, veil: 0 });
export function measure(S, x, d, o) {
  o.on = !!S && !!S.on; o.left = S && S.took > 0.9 ? 1 : 0; if (!o.on && !o.left) return o;
  const { took } = S; o.front = S.d; o.roll = S.roll; o.x = x; o.them = S.d - d; // how far behind the front they are. Before it: less than nothing
  // First one is to see the slope crack (crown.js), so the cloud waits for that, and rises behind it.
  o.tall = TALL * lerp(0.03, 1, S.big ** 0.6 * smooth(0.9, 2.6, S.t));
  // Once it is past them it is a wave that runs down the valley, and has a back.
  const past = smooth(1.2, 1.4, took); o.back = lerp(lerp(-8, Math.min(78, S.d - S.edge + 5), smooth(0.9, 1.5, S.t)), clamp(-S.gap - 12, 16, 60), past); // and none of it is above where the slope broke. With less than nothing of a back there is none at all, not even the tongue
  o.arms = S.arms * (1 - smooth(0.05, 0.4, took)) * S.big; o.tip = o.them - lerp(-16, 22, S.arms);
  // Clear round them until it has them. And then it is shut before one can think.
  o.shut = smooth(0, 0.28, took); o.hole = took >= 0.28 ? -99 : lerp(HOLE, -3, o.shut);
  o.haze = o.shut * (1 - past);
  o.loose = o.arms * (1 - o.shut); o.veil = o.loose * smooth(0.35, 0.8, S.arms) * smooth(-0.2, 0.55, Math.sin(S.roll / 61) + 0.6 * Math.sin(S.roll / 23.7 + 1)); // now and then
  return o;
}

const VOL_FS = `
in vec2 vUV; out vec4 o; uniform float uZ;
uint h3(ivec3 p,int per,int s){ p=(p%per+per)%per; uint n=uint(p.x)*1597334677u^uint(p.y)*3812015801u^uint(p.z)*2798796415u^uint(s)*2654435761u; n=(n^(n>>16u))*2246822519u; n^=n>>13u; n*=3266489917u; return n^(n>>16u); }
vec3 r3(ivec3 p,int per,int s){ uint n=h3(p,per,s); return vec3(n&1023u,(n>>10u)&1023u,(n>>20u)&1023u)/1023.0; }
// Heaps of balls: round on top, and a sharp crease where two meet. That is what makes cauliflower of a cloud.
float balls(vec3 u,int per){ vec3 x=u*float(per); ivec3 i=ivec3(floor(x)); vec3 f=fract(x); float d=9.0;
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ ivec3 q=ivec3(a,b,c); vec3 v=vec3(q)+r3(i+q,per,per)*0.9-f; d=min(d,dot(v,v)); }
  return clamp(1.0-d,0.0,1.0); }
float g(ivec3 i,vec3 f,int per){ return dot(r3(i,per,3)*2.0-1.0,f); }
float pn(vec3 u,int per){ vec3 x=u*float(per); ivec3 i=ivec3(floor(x)); vec3 f=fract(x),w=f*f*f*(f*(f*6.0-15.0)+10.0); ivec2 e=ivec2(1,0);
  return mix(mix(mix(g(i,f,per),g(i+e.xyy,f-vec3(e.xyy),per),w.x),mix(g(i+e.yxy,f-vec3(e.yxy),per),g(i+e.xxy,f-vec3(e.xxy),per),w.x),w.y),
             mix(mix(g(i+e.yyx,f-vec3(e.yyx),per),g(i+e.xyx,f-vec3(e.xyx),per),w.x),mix(g(i+e.yxx,f-vec3(e.yxx),per),g(i+e.xxx,f-vec3(e.xxx),per),w.x),w.y),w.z); }
void main(){ vec3 p=vec3(vUV,uZ); o=vec4(balls(p,4),balls(p,8),balls(p,16),pn(p,5)*0.75+0.5); }`;

// The map. r: the ground, metres above the even slope uG. g: how high it stands there. b: how far its front has got ahead of S.d there. a: is the mountain itself in the way of the sun.
const GROUND_GLSL = `
uniform sampler2D uCourseH;
float groundY(vec2 xz){ vec2 c=clamp(vec2(xz.x-(${X0}.0),-xz.y-(${D0}.0)),vec2(0.0),vec2(${MAP_W}.0,${MAP_H}.0)-1.01); ivec2 i=ivec2(c); vec2 f=c-vec2(i);
  return mix(mix(texelFetch(uCourseH,i,0).r,texelFetch(uCourseH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uCourseH,i+ivec2(0,1),0).r,texelFetch(uCourseH,i+ivec2(1,1),0).r,f.x),f.y); }`;
const MAP_FS = GROUND_GLSL + `
in vec2 vUV; out vec4 o; uniform sampler2D uCourseM,uNoiseTex; uniform vec4 uF,uG,uA;
void main(){
  float x=vUV.x*${MAP_W}.0+(${X0}.0), s=vUV.y*${DEEP}.0-${AHEAD}.0, z=s-uF.x, big=uF.y/${TALL}.0;
  // Lobes run ahead and fall back again, large ones slowly and small ones faster.
  float a=textureLod(uNoiseTex,vec2(x/420.0,uF.w/2600.0),0.0).r, b=textureLod(uNoiseTex,vec2(x/170.0+0.37,uF.w/1500.0),0.0).g, c=textureLod(uNoiseTex,vec2(x/300.0+0.7,s/420.0+uF.w/1900.0),0.0).r;
  float lobe=(a-0.5)*46.0+(1.0-3.0*abs(b-0.5))*8.0-7.0;
  float top=uF.y*clamp(0.84+2.0*(c-0.5)+0.8*(b-0.5),0.45,1.25)*mix(1.0,0.62,smoothstep(24.0,75.0,s))*smoothstep(${MAP_W / 2 - 2}.0,${MAP_W / 2 - 40}.0,abs(x-(${X0 + MAP_W / 2}.0)));
  lobe*=smoothstep(4.0,40.0,abs(x-uA.x)); // right behind them it is where the numbers say it is, not a lobe further on
  o=vec4(groundY(vec2(x,z))-(uG.x+uG.y*s),max(top,uF.y*0.3),lobe*mix(0.35,1.0,big),
    textureLod(uCourseM,(vec2(x-(${X0}.0),-z-(${D0}.0))+0.5)/vec2(${MAP_W}.0,${MAP_H}.0),0.0).r);
}`;

// p is a place in the world, s how far behind the front that is.
const SHAPE_GLSL = `
uniform sampler2D uMap; uniform vec4 uF,uG,uA; // uF: S.d, height, how long it is, metres rolled; uG: the even slope under it: height at the front, rise per metre; uA: x of the rider, how far behind the front they are, where the arms end, how thick they are
vec4 mapAt(float x,float s){ return textureLod(uMap,vec2((x-(${X0}.0))/${MAP_W}.0,(s+${AHEAD}.0)/${DEEP}.0),0.0); }`;

const RAY_FS = FX_GLSL + SKY_MAP_GLSL + SHAPE_GLSL + GROUND_GLSL + `
precision highp sampler3D;
in vec2 vUV; out vec4 o; uniform sampler3D uVol; uniform sampler2D uDepth,uSkyTex,uNoiseTex; uniform vec4 uAirTint; uniform vec2 uPx;
uniform vec3 uHa,uHb; uniform vec4 uK; uniform float uSide,uTurn; // the clear hollow, from the lens to behind the rider; uK: how wide it is, how much of all is white, how much runs ahead over the ground, and over their heads; uTurn: how far it has rolled whoever is in it, radians
const float REACH=4.6, SLOW=44.0/float(STEPS);
vec3 gSee; // how much of the three finest sizes can be seen from here: what is smaller than a pixel of the small picture would only flicker
float gCrown,gAo,gSun,gTop,gH,gFine,gHold,gWhole,gArm; vec3 gQ; // what env() and full() have found out besides
// Metres inside (more than nothing) or outside of it, before the billows.
float env(vec3 p){
  float s=uF.x+p.z; vec4 m=mapAt(p.x,s); float h=p.y-(uG.x+uG.y*s)-m.r, a=s+m.b+uK.y*9.0, H=m.g, c=0.30*H, L=H-c;
  vec2 q=vec2(max(1.0-a/(L*1.15),0.0),max(h-c,0.0)/L); float e=min((1.0-length(q))*L,(uF.z-a)*0.8);
  if(h<7.4) e=max(e,min(min(a+5.0+m.b*0.25,uF.z-a)*0.55,0.9-h*0.75)); // the tongue at its foot, which is always a little faster
  gArm=0.0; gCrown=smoothstep(0.50,1.05,h/H); gSun=m.a; gTop=h/H; gH=h;
  if(uA.w>0.01){ // the arms: each has a life of its own, and thins out towards its end
    float side=p.x<uA.x?-1.0:1.0, tip=uA.z+4.0*sin(uF.w*0.045+side*1.3), u=s-tip, r=uA.w*(2.9+1.1*sin(uF.w*0.07+side)+1.5*sin(s*0.23+uF.w*0.11+side*2.0))*sqrt(clamp(u/17.0,0.0,1.0));
    float w=p.x-uA.x-side*(uSide+2.6*sin(s*0.11+side*2.0+uF.w*0.05)); float k=r-length(vec2(w*0.80,max(h-r*0.45,0.0)));
    k=min(k,u*0.6)-0.9; if(k>e){ gArm=smoothstep(0.0,1.5,k-e); e=k; gCrown=mix(gCrown,1.0,gArm); gTop=mix(gTop,0.35+0.5*h/max(r,0.5),gArm); } }
  return e; }
float hollow(vec3 p){ vec3 a=p-uHa,b=uHb-uHa; return length(a-b*clamp(dot(a,b)/max(dot(b,b),1e-3),0.0,1.0))-uK.x; }
// A turn, so that the tiles of the noise do not lie along anything one could see.
const mat3 TURN=mat3(0.8138,0.3420,-0.4698, -0.1106,0.8803,0.4615, 0.5714,-0.3236,0.7541);
vec3 place(vec3 p){ float s=uF.x+p.z; return TURN*vec3(p.x,gH,s*(s<0.0?1.0-0.5*uA.w:1.0)); } // what flies past them is drawn out
const vec3 UP=vec3(-0.05,0.74,0.67); // up the face and back over the top
float coarse(vec3 p,float e){
  vec3 q=(place(p)-TURN*UP*uF.w*0.42)/46.0; vec3 b=textureLod(uVol,q,0.0).rgb; float big=min(1.0,uF.y/13.0);
  gAo=b.r*0.55+b.g*0.45; gHold=smoothstep(-REACH,-0.2,e); return e+gHold*big*((b.r-0.62)*8.4+(b.g-0.62)*(1.8+3.0*b.r)+(b.b-0.62)*1.6); } // far out they hold nothing up any more, or scraps would hang in the air
float full(vec3 p,float e,float t){
  float d=coarse(p,e); gWhole=d; if(d<-1.3) return d;
#ifdef FINE
  gQ=(place(p)-TURN*UP*uF.w*0.60)/8.3+0.31; vec3 b=textureLod(uVol,gQ,0.0).rgb; gFine=dot(b-0.62,gSee); d+=gFine*(1.0+0.9*gCrown+1.6*gArm)*gHold; gAo=gAo*0.65+0.35*(b.r*0.55+b.g*0.45);
#endif
  return d; }
float ms(float t){ return 0.62*exp(-t)+0.38*exp(-t*0.24); }
// One layer of the air, as post.js has it, for the mist one rides through.
float layer(float y1,float y2,float y0,float w,float dist){ float a=(y1-y0)/w,b=(y2-y0)/w,d=b-a,s=1.0/cosh(clamp((a+b)*0.5,-20.0,20.0)); return abs(d)<0.02?s*s*dist:(tanh(clamp(b,-20.0,20.0))-tanh(clamp(a,-20.0,20.0)))/d*dist; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
vec2 slab(float o,float d,float a,float b){ d=abs(d)<1e-5?1e-5:d; vec2 t=(vec2(a,b)-o)/d; return vec2(min(t.x,t.y),max(t.x,t.y)); }
float n2(vec2 q){ return textureLod(uNoiseTex,q,0.0).r; } float n4(vec2 q){ return textureLod(uNoiseTex,q,2.5).r; }
float n3(float u,float w,float l){ return textureLod(uNoiseTex,vec2(u/150.0,w/5.5),l).r*0.6+textureLod(uNoiseTex,vec2(u/64.0+0.5,w/2.0),l+1.4).r*0.4; } // far off the threads run into one another, or they would crawl
// What runs ahead of it: snow in streams over the ground, and now and then a veil of it over their heads. Both overtake them. Under everything else.
void loose(vec3 ro,vec3 rd,float far,float h0,float hv,vec3 sunC,vec3 sky,inout vec3 C,inout float A){
  vec3 p=ro+rd*far; float s=uF.x+p.z; vec4 m=mapAt(p.x,s); vec3 c=vec3(0.0); float a=0.0;
  // Only where it is the ground that one sees there, asked of the ground itself: the map is too coarse to tell it from a rider, a post or a stone. And round the board there is none, for that lies on it.
  float level=far<90.0&&abs(p.y-(uG.x+uG.y*s)-m.r)<4.0?1.0-smoothstep(0.10+0.004*far,0.25+0.012*far,abs(p.y-groundY(p.xz))):0.0; level*=smoothstep(0.35,0.9,length(p.xz-uHb.xz+vec2(0.0,4.0)));
  if(level>0.0){
    float w=p.x+(n2(vec2((s+uF.w*0.7)/120.0,p.x/90.0))-0.5)*7.0, u=s+uF.w*1.5, near=smoothstep(3.0,9.0,far);
    float gust=smoothstep(0.42,0.62,n2(vec2(u/230.0+0.2,w/46.0))), l=max(log2(far*uPx.y*uProj.y*uRes.w*190.0),0.0), f=n3(u,w,l), f2=n3(u,w+uSunDir.x*0.4,l);
    a=gust*smoothstep(0.43,0.62,f)*near*(1.0-smoothstep(22.0,65.0,far))*0.75*uK.z*level; c=sky*0.55+sunC*mix(0.25,1.0,m.a)*clamp(0.42+(f-f2)*3.2,0.12,0.75); }
  if(uK.w>0.0&&hv>0.03){
    float t=3.1/hv; vec3 q=ro+rd*t; float s2=uF.x+q.z+uF.w*1.7; if(t<min(far,60.0)){
      float w=q.x+(n2(vec2(s2/70.0,q.x/60.0))-0.5)*5.0, k=smoothstep(0.42,0.74,n4(vec2(s2/190.0,w/17.0))*0.6+n4(vec2(s2/80.0+0.3,w/6.5))*0.4)*smoothstep(0.45,0.62,n2(vec2(s2/300.0,w/70.0)+0.6));
      k*=uK.w*0.40*smoothstep(3.0,7.0,t)*(1.0-smoothstep(22.0,60.0,t)); vec3 v=sky*0.6+sunC*0.42; c=mix(c,v,k/max(k+a*(1.0-k),1e-3)); a=k+a*(1.0-k); } }
  C+=c*a*(1.0-A); A+=a*(1.0-A);
}
void main(){
  vec3 ray=viewRay(vUV); float len=length(ray); vec3 rd=ray/len, ro=uCam.xyz; float far=linZ(texelFetch(uDepth,ivec2(gl_FragCoord.xy*uPx),0).r)*len;
  // Between which two places it can be at all. Along the slope, then across, then up.
  float s0=uF.x+ro.z, H=uF.y*1.6+6.0; vec2 al=slab(s0,rd.z,-30.0,uF.z+14.0);
  if(uA.w>0.01){ vec2 b=slab(s0,rd.z,uA.z-6.0,uF.z+14.0), c=slab(ro.x,rd.x,uA.x-27.0,uA.x+27.0); b=vec2(max(b.x,c.x),min(b.y,c.y)); if(b.y>max(b.x,0.0)) al=al.y>max(al.x,0.0)?vec2(min(al.x,b.x),max(al.y,b.y)):b; }
  float t=max(al.x,0.0), t1=min(min(al.y,far),260.0);
  // The slope is a plane here, give or take what lies on it.
  float hv=rd.y-uG.y*rd.z, h0=ro.y-uG.x-uG.y*s0; vec2 up=slab(h0,hv,-60.0,H+26.0); t=max(t,up.x); t1=min(t1,up.y);
  float T=1.0, W=0.0, tm=0.0; vec3 C=vec3(0.0);
  vec3 L=uSunDir.xyz; float ex=uSunCol.w, mu=dot(rd,L), cool=clamp(2.0*(1.0-uSunCol.b/max(uSunCol.r,1e-3)),0.0,1.0), lift=1.0+0.45*uMood.x;
  vec3 sunC=mix(vec3(dot(uSunCol.rgb,vec3(0.34,0.40,0.26))),uSunCol.rgb,max(0.35+0.35*smoothstep(0.27,0.46,cool*0.5),step(uSunCol.r,uSunCol.b)))*ex*lift;
  vec3 sky=amb(vec3(0.0,1.0,0.0))*ex*lift, field=sunC*max(L.y,0.1)*0.9, k1=mix(vec3(1.0),vec3(1.14,1.04,0.88),cool), k2=mix(vec3(0.24),vec3(0.32,0.25,0.16),cool);
  float glow=max(hg(mu,0.62)-0.7,0.0); glow=0.55*glow/(1.0+0.42*glow); // right beside the sun all of it would be one white stain
  if(t<t1){
    float jit=ign(gl_FragCoord.xy), prev=-9.0, dt=0.0, run=0.0, last=-9.0, wide=2.0*uProj.y*uPx.y*uRes.w, behind=smoothstep(-0.1,0.4,rd.z); bool out_=true, done=false; t+=jit*0.12;
    for(int i=0;i<STEPS;i++){
      if(t>=t1||T<0.02){ done=true; break; }
      // Ahead an arm is seen edge on, against the sky, and with wide steps it falls into scraps: small ones, and longer and longer ones only towards the end. Looking back a ray goes through the arm to the crown behind it, and has to have some left when it gets there, or there is a hole in that.
      vec3 p=ro+rd*t; float fp=wide*t, mn=(0.28+0.011*t)*(1.0+0.05*float(i))*SLOW, e=env(p), hol=uK.x>-50.0?hollow(p):99.0; e=min(e,hol+1.0); mn*=1.0+mix(3.0*max(gArm,0.4)*smoothstep(0.3,0.9,float(i)/float(STEPS)),1.4*gArm,behind); last=e; gSee=vec3(1.5,0.95,0.5)*clamp(2.0-fp*vec3(2.0,4.0,8.0),0.0,1.0);
      if(e<-REACH){ dt=max((-e-REACH)*0.72,mn*1.5); prev=-9.0; t+=dt; out_=true; continue; }
      float d=full(p,e,t); d=min(d,hol*0.8+(gAo-0.62)*3.2+gFine*0.8);
      if(d<=0.0){ dt=max(-d*0.62,mn); if(t+dt>t1&&t<t1-0.12) dt=t1-0.04-t; prev=d; t+=dt; out_=true; continue; } // the last look is right in front of what is behind, or what lies low over the ground is met by some steps and missed by others, in stripes
      if(out_&&prev>-8.0){ float back=dt*clamp(d/(d-prev),0.0,1.0); t+=mn*0.35-back; out_=false; run=0.0; prev=-9.0; continue; } // back to where it begins: like this no step shows, and nothing has to be shaken
      out_=false;
      float crown=gCrown, ao=gAo, sun=gSun, top=gTop, whole=gWhole, soft=mix(0.40,1.1,crown)+0.7*gArm+fp*0.8, sig=mix(mix(2.2,0.7,crown)*(1.0-0.5*gArm),2.6,uK.y), st=min(mn*(1.0+0.55*run),t1-t+0.05); run+=1.0;
      float rho=clamp(d/soft,0.0,1.0), al1=1.0-exp(-rho*sig*st);
      // How much snow is between here and the sun: asked nearby and a little further off.
      vec3 q=p+L*1.4; float e1=env(q), d1=coarse(q,e1), tau=max(d1+0.25,0.0)*0.75, face=clamp((whole-d1)/1.4,-0.3,1.0);
#if TAPS > 1
      q=p+L*4.6; e1=env(q); tau+=max(coarse(q,e1)+0.4,0.0)*0.42;
#endif
#ifdef FINE
      vec3 f1=textureLod(uVol,gQ+TURN*L*0.075,0.0).rgb; tau+=max(dot(f1-0.62,gSee)-gFine+0.15,0.0)*1.1; // the small ones shade themselves
#endif
      float cut=(1.0-smoothstep(1.5,6.0,hol))*(1.0-smoothstep(-0.4,0.3,mu))*(1.0-gArm); tau*=1.0-0.6*cut; face+=0.4*cut*(1.0-face); // where only the way that has to stay clear cuts into it there is no shade, or it would look like a cave
      tau=min(tau+0.30*rho,4.2);
      float nook=smoothstep(0.34,0.84,ao), open=mix(nook,1.0,0.25*crown), hi=clamp(top,0.0,1.0);
      float lit=exp(-tau*0.7)*nook; vec3 c=sunC*0.60*mix(0.2,1.0,sun)*(0.64*exp(-tau*k1)+0.36*exp(-tau*k2))*(mix(0.26,1.0,smoothstep(-0.2,0.95,face))*(0.14+0.92*nook)+glow*(0.35+0.65*exp(-tau*0.4)));
      c+=sky*(0.06+0.62*open*(0.45+0.55*hi))+field*mix(0.12,0.03,hi)*(0.25+0.75*open);
      c*=mix(vec3(0.80,0.93,1.12),vec3(1.0),smoothstep(0.0,0.6,lit)); // what is dark is blue
      C+=T*al1*c; W+=T*al1; tm+=T*al1*t; T*=1.0-al1; t+=st;
    }
    if(!done){ float al1=smoothstep(-2.5,0.0,last)*T; C+=al1*(W>0.05?C/W:sky*0.6+sunC*0.2); W+=al1; tm+=al1*t; T-=al1; } // a ray that has got nowhere in all its steps grazes the cloud, and is as good as in it
    if(T<0.02){ C/=max(1.0-T,1e-3); W=1.0; T=0.0; }
  }
  float A=1.0-T; if(A>0.001) tm/=max(W,1e-3);
  // From inside it is white: light that has gone astray so often that it comes from everywhere.
  if(uK.y>0.0){ vec3 w=(sky*0.9+dot(sunC,vec3(0.3,0.5,0.2))*0.75)*(0.92+0.08*rd.y); float k=uK.y;
    // Snow rushes past in there, drawn out into streaks, and turns over with whoever is in it. All white and quite still it would look like a picture that has got stuck.
    float c1=cos(uTurn), s1=sin(uTurn); vec3 r1=vec3(c1*rd.x-s1*rd.y,s1*rd.x+c1*rd.y,rd.z), q=r1*vec3(0.22,1.1,0.22)+vec3(uF.w*0.09,0.0,0.3);
    float n=textureLod(uVol,q,0.0).r*0.55+textureLod(uVol,q*vec3(1.6,2.7,1.6)+0.4,0.0).g*0.45;
    // Large light and dark places and grains of snow with them: streaks alone look like combed hair.
    vec3 g=r1*vec3(0.9,2.6,0.9)+vec3(uF.w*0.21,uF.w*0.03,0.7); float m=textureLod(uVol,g,0.0).b*0.6+textureLod(uVol,g*2.3,0.0).b*0.4, big=textureLod(uVol,r1*0.16+vec3(uF.w*0.05,0.1,0.0),0.0).a;
    w*=mix(1.0,0.30+0.65*smoothstep(0.30,0.95,n)+0.6*smoothstep(0.35,0.75,big)*(0.6+0.4*m)+0.28*smoothstep(0.72,0.95,m),k);
    C=mix(C,w*A,k*0.75); }
  if(A>0.001){
    vec3 p=ro+rd*tm, l=lampAt(p,-rd)*ex*0.6; // a floodlight finds the same folds as the sky does, and never so much that they burn out
    C+=A*l*clamp(dot(C,vec3(0.33))/max(A*dot(sky+sunC*0.3,vec3(0.33)),1e-4),0.25,1.0)/(1.0+1.6*max(l.r,max(l.g,l.b)));
    // The same air in between as over the mountains behind it.
    vec3 hor=textureLod(uSkyTex,skyUV(normalize(vec3(rd.x,max(rd.y,0.0)*0.55+0.030,rd.z))),0.0).rgb*ex;
    vec3 vT=exp(-uFog.x*vec3(0.55,0.74,1.10)*tm*(1.0+1.5*exp(-max((uCam.y+p.y)*0.5-80.0,0.0)/330.0)));
    C=C*vT+A*mix(uSH[0].rgb*ex*uAirTint.rgb*uAirTint.a,hor,smoothstep(0.15,0.98,0.5+0.5*mu))*(1.0-vT);
    float od=uFog.z*max(tm-uFog.y,0.0)+layer(uCam.y,p.y,uDeck.x-20.0,uDeck.y*1.35,tm)*uDeck.w*0.7, thru=exp(-od); C*=thru; A*=thru;
  }
  if(T>0.02&&uK.z>0.0) loose(ro,rd,far,h0,hv,sunC,sky,C,A);
  o=vec4(C,A); if(o.a<0.002) discard;
}`;

// ---- What is solid ---------------------------------------------------------------------------------
// Blocks have no memory either: number i has its own place across the slope and its own round, out of the cloud, ahead of it in two or three hops, and under it again.
// Afterwards they lie where the dice have put them, round whoever sits there.
const BLOCK_VS = FRAME_GLSL + GROUND_GLSL + SHAPE_GLSL + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP; uniform sampler2D uCourseM; uniform float uLie; uniform vec3 uHa,uHb; out vec3 vP,vN,vO,vR; flat out vec3 vK; flat out float vHill,vDye;
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 turn(vec4 q,vec3 v){ vec3 t=2.0*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
void main(){
  uvec3 u=pcg(uvec3(uint(gl_InstanceID),uint(uLie*7.0)+3u,11u)); vec3 r=vec3(u>>8u)/16777215.0, r2=vec3(pcg(u)>>8u)/16777215.0;
  float size, z, x, up=0.0, roll, big=uF.y/${TALL}.0; bool flat_=fract(uLie)>0.1; // half of them are plates, see draw()
  if(uLie<0.5){
    const float SPAN=170.0; x=uA.x+mod(r.x*977.0*SPAN-uA.x,SPAN)-SPAN*0.5; float ph=fract(r.y+uF.w*(0.035+0.03*r.z)), reach=(2.5+9.0*r2.x*r2.x)*(0.3+0.7*big), s=2.5-reach*sin(ph*3.1416);
    s-=mapAt(x,0.0).b; z=s-uF.x; up=abs(sin(ph*3.1416*(2.0+floor(r2.y*2.0))))*(0.3+2.0*r2.z*r2.z)*big; size=(0.09+0.62*pow(r2.y,4.0))*(0.35+0.65*big); roll=uF.w*(1.4+1.5*r.z)/(0.5+size)+r.x*40.0;
    vec3 g=vec3(x,uHb.y,z)-uHa, b=uHb-uHa; size*=smoothstep(5.0,7.5,length(g-b*clamp(dot(g,b)/max(dot(b,b),1e-3),0.0,1.0))); // the way stays clear
  } else {
    float a=r.x*6.2832, d=2.3+42.0*pow(r.y,1.6); x=uA.x+cos(a)*d; z=uA.y-uF.x+sin(a)*d; size=0.07+0.62*pow(r2.y,4.0)*smoothstep(1.5,6.0,d); roll=r.x*40.0; up=-size*(0.15+0.75*r2.z);
  }
  vec3 ax=normalize(r2-0.5+vec3(0.6,0.0,0.0)); vec4 q=vec4(ax*sin(roll*0.5),cos(roll*0.5));
  vec3 half_=size*vec3(0.8+0.5*r.x,flat_?0.32+0.25*r.z:0.55+0.4*r.z,0.8+0.4*r2.x), at=vec3(x,groundY(vec2(x,z))+half_.y*0.7+up,z);
  float seed=r.z, h=fract(sin(dot(floor(aP*37.0+0.5),vec3(12.9,78.2,37.7))+seed*91.7)*43758.5); vec3 p=aP*(0.62+0.66*h)*half_;
  if(distance(at,uCam.xyz)<1.6+size*2.0) p*=0.0; // not in your face
  vP=at+turn(q,p); vN=turn(q,normalize(aN/half_)); vO=aP; vR=normalize(mix(vN,turn(q,normalize(aP)),0.35)); vK=vec3(0.0,seed,0.0); vDye=0.0; // uneven, but solid: what crumbles from the rim is for close by. And with more of an edge than chunks.js gives them, or they are snowballs
  vHill=textureLod(uCourseM,vec2(x-(${X0}.0)+0.5,-z-(${D0}.0)+0.5)/vec2(${MAP_W}.0,${MAP_H}.0),0.0).r;
#ifdef SHADOW
  gl_Position=uVP*vec4(vP,1.0);
#else
  gl_Position=uViewProj*vec4(vP,1.0);
#endif
}`;
// The hull: a sheet laid over it, a little inside, for the shadow maps alone.
const HULL_VS = FRAME_GLSL + SHAPE_GLSL + `
layout(location=0) in vec2 aP; uniform mat4 uVP;
void main(){
  float x=mix(${X0 + 4}.0,${X0 + MAP_W - 4}.0,aP.x), k=aP.y; vec4 f=mapAt(x,0.0); float L=f.g*0.8;
  float s=k<2.5?(k<0.5?0.8:k<1.5?0.32*L:L)-f.b:mix(L,uF.z,(k-2.0)/3.0)-f.b; vec4 m=mapAt(x,s);
  float h=k<0.5?-1.0:k<1.5?0.66*m.g:k<4.5?0.92*m.g:-1.0; gl_Position=uVP*vec4(x,uG.x+uG.y*s+m.r+h,s-uF.x,1.0); }`;

// The small picture is laid over the large one. Each of its points was held against the depth of one pixel, so along the outline of anything in front only those
// count that belong to the same surface. The outline itself is a mixture of near and far already: whichever depth such a pixel was left with, most of what is behind
// it goes over it too. Without that there would be a dark line along every crest, where the sky behind the cloud shows through.
const LIFT_FS = FRAME_GLSL + DEPTH_GLSL + `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc,uDepth; uniform vec2 uPx;
float at(ivec2 i){ return linZ(texelFetch(uDepth,ivec2((vec2(i)+0.5)*uPx),0).r); }
void main(){
  ivec2 hi=textureSize(uSrc,0)-1; vec2 p=vUV*vec2(hi+1)-0.5, f=fract(p); ivec2 a=ivec2(floor(p)), b=min(a+1,hi); a=max(a,ivec2(0));
  vec4 c0=texelFetch(uSrc,a,0), c1=texelFetch(uSrc,ivec2(b.x,a.y),0), c2=texelFetch(uSrc,ivec2(a.x,b.y),0), c3=texelFetch(uSrc,b,0);
  vec4 w=vec4((1.0-f.x)*(1.0-f.y),f.x*(1.0-f.y),(1.0-f.x)*f.y,f.x*f.y), d=vec4(at(a),at(ivec2(b.x,a.y)),at(ivec2(a.x,b.y)),at(b)); o=c0*w.x+c1*w.y+c2*w.z+c3*w.w;
#ifdef SOFT
  vec2 g0=1.0-f, w0=g0*g0*g0/6.0, w3=f*f*f/6.0, w1=2.0/3.0-0.5*f*f*(2.0-f), ga=w0+w1, gb=1.0-ga, S=vec2(hi+1), pa=(p-f-0.5+w1/ga)/S, pb=(p-f+1.5+w3/gb)/S; // so few points show as squares: a smoother curve through them
  o=(textureLod(uSrc,pa,0.0)*ga.x+textureLod(uSrc,vec2(pb.x,pa.y),0.0)*gb.x)*ga.y+(textureLod(uSrc,vec2(pa.x,pb.y),0.0)*ga.x+textureLod(uSrc,pb,0.0)*gb.x)*gb.y;
#endif
  if(max(o.a,max(max(c0.a,c1.a),max(c2.a,c3.a)))<0.002) discard; // not before: the curve reaches one point further than these four, and cut off there the crown stands in stairs against the sky
  float near=min(min(d.x,d.y),min(d.z,d.w)), far=max(max(d.x,d.y),max(d.z,d.w));
  if(far-near>0.06*near){
    // On one plane all four count, however steeply it is seen: one over the distance is a straight line there. Where it is far from that there is an outline, and only those count which are as far away as this point.
    ivec2 i=ivec2(gl_FragCoord.xy), top=ivec2(uRes.xy)-1; float z=linZ(texelFetch(uDepth,i,0).r), zf=z, k=smoothstep(0.01,0.08,abs(dot(w,1.0/d)-1.0/z)/(1.0/near-1.0/far)); if(k<=0.0) return;
    for(int n=0;n<4;n++) zf=max(zf,linZ(texelFetch(uDepth,clamp(i+(n<2?ivec2(n*2-1,0):ivec2(0,n*2-5)),ivec2(0),top),0).r));
    vec4 e=(d-z)/max(d,z), v=(w+0.01)/(0.0004+e*e); v/=v.x+v.y+v.z+v.w; vec4 c=c0*v.x+c1*v.y+c2*v.z+c3*v.w;
    if(zf>z*1.06){ e=(d-zf)/max(d,zf); v=(w+0.01)/(0.0004+e*e); v/=v.x+v.y+v.z+v.w; c=mix(c,c0*v.x+c1*v.y+c2*v.z+c3*v.w,0.85); }
    o=mix(o,c,k); }
}`;

const lie = (field, x, z) => field.at(clamp(x, X0 + 2, X0 + MAP_W - 3), clamp(z, -(D0 + MAP_H - 3), -(D0 + 2))); // how high the ground is there, or at the edge of all there is
const TRY = { ...noSlide(), on: 1, t: 3, v: 20, gap: 14, big: 0.4, roll: 20, arms: 1 }; // for the picture that nobody sees, see warm() in game.js

export class Wall {
  constructor({ quality = 'high' } = {}) {
    const q = this.q = QUAL[quality] || QUAL.high; this.quality = quality;
    this.p = {
      vol: new Program('wall-vol', FS_VS, VOL_FS), map: new Program('wall-map', FS_VS, MAP_FS), ray: new Program('wall-ray', FS_VS, RAY_FS, { STEPS: q.steps, TAPS: q.taps, FINE: !!q.fine }), lift: new Program('wall-lift', FS_VS, LIFT_FS, { SOFT: q.cut > 2 }),
      block: new Program('wall-block', BLOCK_VS, BLOCK_FS), blockS: new Program('wall-block-sh', BLOCK_VS, SHADOW_FS, { SHADOW: true }), hull: new Program('wall-hull', HULL_VS, SHADOW_FS),
    };
    this.m = blank(); this.half = null; this.lit = { uFloodP: new Float32Array(12), uFloodD: new Float32Array(12), uFloodC: new Float32Array(9) }; // the floodlights nearby: particles.js knows them
    this.over = { draw: (pass, post) => this.draw(pass, post, true) };
    this.U = { uF: [0, 0, 0, 0], uG: [0, 0, 0, 0], uA: [0, 0, 0, 0], uMap: null, uCourseH: null, uCourseM: null, uNoiseTex: null };
    this.R = { uHa: [0, 0, 0], uHb: [0, 0, 0], uK: [0, 0, 0, 0], uSide: 15, uTurn: 0, uDepth: null, uSkyTex: null, uProj: null, uPx: [1, 1], uAirTint: [1, 1, 1, 1] }; this.up = { uSrc: null, uDepth: null, uProj: null, uPx: this.R.uPx }; this.B = { uTint: [1, 1, 1, 0], uLie: 0, uVP: null };
    this.calm = false; // somebody would rather have less going on
    this.trying = false; this.able = false; this.shown = false;
  }
  bake(tex) {
    this.tex = tex; const { vol } = this.p, fb = gl.createFramebuffer(), V = this.vol = tex3(VOL, VOL, VOL, gl.RGBA8, gl.REPEAT);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, VOL, VOL); vol.use();
    for (let z = 0; z < VOL; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, V, 0, z); vol.set({ uZ: (z + 0.5) / VOL }); fullscreen(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(vol.p); this.p.vol = null;
    this.map = new Target(MW, MH, { color: [fmtHDR()] });
    const f3 = ([P, N]) => new Mesh({ attrs: [{ loc: 0, size: 3, data: new Float32Array(P) }, { loc: 1, size: 3, data: new Float32Array(N) }], count: P.length / 3 }); this.lump = f3(lump()); this.plate = f3(plate());
    const P = [], I = [], n = 96; for (let i = 0; i <= n; i++) for (let k = 0; k < 6; k++) { P.push(i / n, k); if (i < n && k < 5) { const a = i * 6 + k; I.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); } }
    this.hull = new Mesh({ attrs: [{ loc: 0, size: 2, data: new Float32Array(P) }], index: new Uint16Array(I) });
  }

  // All that only a run with an avalanche needs. On any other nobody waits for these, see Compiler in view.js.
  get programs() { const { map, ray, lift, block, blockS, hull } = this.p; return [map, ray, lift, block, blockS, hull]; }
  // Are they there? Nothing is drawn before that, rather than have a ride stand still for it. Only warm() in game.js waits, behind the loading picture.
  ready() { if (!this.able) { this.able = true; for (const p of this.programs) if (!p.ready) { if (p.compiled() || this.trying) p.finish(); else this.able = false; } } return this.able; }

  prepare(view) {
    const { m, U, R, trying } = this, P = view.rider, c = view.cam.pos, S = trying ? { ...TRY, d: -P[2] - 14, edge: -P[2] - 40 } : view.slide; this.shown = false; if (!S || !(S.on || S.took > 0) || !this.tex || !view.terrain.courseH || !this.ready()) return;
    measure(S, P[0], -P[2], m); this.shown = m.on || m.left > 0; if (!this.shown) return; this.look = view; const { terrain } = view;
    // An even slope as close to the ground as one can be: what is left to put into the map is small, and half a number holds it.
    const a = lie(terrain.field, P[0], -60 - m.front), b = lie(terrain.field, P[0], 60 - m.front);
    U.uF[0] = m.front; U.uF[1] = m.tall; U.uF[2] = m.back; U.uF[3] = m.roll; U.uG[1] = (b - a) / 120; U.uG[0] = (a + b) / 2; U.uA[0] = m.x; U.uA[1] = m.them; U.uA[2] = m.tip; U.uA[3] = m.arms;
    U.uCourseH = terrain.courseH; U.uCourseM = terrain.courseM; U.uNoiseTex = this.tex.noise; U.uMap = this.map.tex;
    // Clear is all from the lens to four metres up the hill from the rider.
    R.uHa[0] = c[0]; R.uHa[1] = c[1]; R.uHa[2] = c[2]; R.uHb[0] = P[0]; R.uHb[1] = P[1] + 1.4; R.uHb[2] = P[2] + 4; R.uK[0] = m.hole; R.uK[1] = m.haze; R.uK[2] = m.loose * (this.calm ? 0.4 : 1); R.uK[3] = this.calm ? 0 : m.veil * smooth(0.2, -0.4, view.fwd[2]); R.uTurn = this.calm ? 0 : m.roll * 0.1; for (let i = 0; i < 4; i++) R.uAirTint[i] = view.cond.air[i];
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); U.uMap = null; this.map.bind(); this.p.map.use().set(U); fullscreen(); U.uMap = this.map.tex; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  small(post) {
    const { cut } = this.q, w = Math.ceil(post.w / cut), h = Math.ceil(post.h / cut); if (this.half && this.half.w === w && this.half.h === h) return this.half;
    this.half?.free(); return (this.half = new Target(w, h, { color: [fmtHDR()] }));
  }
  // None of it to be seen? The lens is further ahead than anything of it reaches, and all four corners of the picture look down the hill. That is so for a good
  // part of a ride, and the small picture would be laid over the whole large one for nothing. As good as no arms are none, as in the shader: they fade, but never quite to nothing.
  unseen() {
    const { m, look: { cam, proj, view: V } } = this; if (m.arms > 0.01 || m.shut > 0 || m.front + cam.pos[2] > -30) return false;
    return -V[10] + Math.abs(V[8]) / proj[0] + Math.abs(V[9]) / proj[5] < 0;
  }
  // The cloud goes under the snow that the rider throws up, but once it has them everything is under it. So it hangs in the list twice: itself, and `over` behind all others.
  draw(pass, post, over = false) {
    const { p, U, R, B, q, m } = this; if (!this.shown) return;
    if (pass === 'fx') {
      if (!m.on || over !== (m.shut > 0 && !m.left)) return;
      const S = shared(), T = this.small(post), { up } = this; R.uDepth = up.uDepth = post.scene.depth; R.uProj = up.uProj = post.proj; R.uSkyTex = S.uSkyTex; R.uPx[0] = post.w / T.w; R.uPx[1] = post.h / T.h; R.uSide = 15 * clamp(post.w / post.h / 1.45, 0.66, 1); // on a phone held upright they would pass by outside of the picture
      gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); if (this.unseen()) return; T.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      p.ray.use().set(S).set(U).set(this.lit).set(R); bind3(p.ray, 'uVol', this.vol, 14); fullscreen();
      post.hdr.bind(); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); up.uSrc = T.tex; p.lift.use().set(up); fullscreen(); gl.disable(gl.BLEND);
      return;
    }
    const main = pass === 'main'; if (!main && pass.shadow > 0 && m.on && m.tall > 2) { B.uVP = pass.viewProj; p.hull.use().set(U).set(B); this.hull.draw(); }
    if (!main && pass.shadow > 1) return;
    B.uLie = m.left; const n = m.left ? q.lie : Math.round(q.blocks * sat(m.tall / 5)), prog = main ? p.block : p.blockS; if (!main) B.uVP = pass.viewProj; if (!n) return;
    prog.use(); if (main) prog.set(shared()); B.uHa = R.uHa; B.uHb = R.uHb; prog.set(U).set(B); const f = Math.ceil(n / 2); this.lump.draw(n - f);
    B.uLie += 0.25; prog.set(B); this.plate.draw(f); // the other half is flat, and has dice of its own
  }
}
