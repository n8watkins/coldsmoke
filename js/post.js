// From raw scene to final image: MSAA resolve, air and cloud, light shafts, bloom, motion blur, film curve.
import { gl, caps, Program, Target, MSTarget, FS_VS, fullscreen, fmtHDR, fmtLDR, fmtDepth, FRAME_GLSL } from './gl.js';
import { SKY_MAP_GLSL } from './atmosphere.js';

export const DEPTH_GLSL = `
uniform vec4 uProj;   // tan(fovx/2), tan(fovy/2), near, far
float linZ(float z){ float n=uProj.z,f=uProj.w; return 2.0*n*f/(f+n-(z*2.0-1.0)*(f-n)); }
vec3 viewRay(vec2 uv){ vec2 q=(uv*2.0-1.0)*uProj.xy; return vec3(uView[0].xyz*0.0)+vec3(dot(vec3(q,-1.0),uView[0].xyz),dot(vec3(q,-1.0),uView[1].xyz),dot(vec3(q,-1.0),uView[2].xyz)); }
`;

// Everything between the lens and the snow. Works in exposed linear light.
const AIR_FS = FRAME_GLSL + SKY_MAP_GLSL + DEPTH_GLSL + `
in vec2 vUV; out vec4 o;
uniform sampler2D uScene, uDepth, uSkyTex, uNoiseTex, uShaft; uniform vec4 uAirTint;
vec3 decode(vec3 c){ return c/max(1.0-max(c.r,max(c.g,c.b)),0.0025); }
float layer(float y1,float y2,float y0,float w,float dist){
  float a=(y1-y0)/w,b=(y2-y0)/w,d=b-a; 
  float s=1.0/cosh(clamp((a+b)*0.5,-20.0,20.0));
  return abs(d)<0.02 ? s*s*dist : (tanh(clamp(b,-20.0,20.0))-tanh(clamp(a,-20.0,20.0)))/d*dist;
}
float fbm2(vec2 p){ return textureLod(uNoiseTex,p,0.0).r*0.62+textureLod(uNoiseTex,p*2.7+0.37,0.0).g*0.27+textureLod(uNoiseTex,p*7.1+0.11,0.0).r*0.11; }
// c: scene colour as the lens would see it with no air in between. z: its depth.
vec3 air(vec3 c, float z){
  vec3 ray=viewRay(vUV); float vz=linZ(z); bool sky=z>=0.999999;
  float len=length(ray); vec3 rd=ray/len; float dist=sky?36000.0:vz*len;
  vec3 cam=uCam.xyz, wp=cam+rd*dist;
  float ex=uSunCol.w, mu=dot(rd,uSunDir.xyz), night=uMood.x;
  vec3 hor=textureLod(uSkyTex,skyUV(normalize(vec3(rd.x,max(rd.y,0.0)*0.55+0.030,rd.z))),0.0).rgb*ex;
  float hg=(1.0-0.62*0.62)/pow(1.0+0.62*0.62-2.0*0.62*mu,1.5)*0.25;
  float shaft=texture(uShaft,vUV).r;
  vec3 sun=uSunCol.rgb*ex, amb=uSH[0].rgb*ex;
  const vec3 EXT=vec3(0.55,0.74,1.10);
  vec3 airCol=mix(amb*uAirTint.rgb*uAirTint.a, hor, smoothstep(0.15,0.98,mu*0.5+0.5));

  // The cloud sea: far below at the summit, a valley mist by the time you ride through it.
  float deckY=uDeck.x, dw=uDeck.y;
  float above=smoothstep(20.0,190.0,cam.y-deckY)*min(uDeck.z*1.8,1.0);
  if (above>0.001 && rd.y<0.002 && (sky || wp.y<deckY+dw*4.0)) {
    float dy=min(rd.y,-0.0006), t=(deckY+dw*0.55-cam.y)/dy; vec2 p=cam.xz+rd.xz*t; vec2 wind=vec2(uCam.w*1.1,uCam.w*0.45);
    float n=0.5; float amp=dw*1.25*smoothstep(26000.0,4000.0,t);
    for(int i=0;i<4;i++){ n=fbm2((p+wind)/3900.0); t=mix(t,(deckY+dw*0.55+(n-0.5)*amp*2.0-cam.y)/dy,0.8); p=cam.xz+rd.xz*t; }
    float inside=smoothstep(-dw*0.35,dw*1.5,(dist-t)*(-dy)+(n-0.5)*amp*0.6);
    if (sky) inside=smoothstep(0.0,-0.004,rd.y);
    // Less than a full sea is broken cloud: solid banks with clear holes between, not a veil over everything.
    float th=mix(0.70,0.30,uDeck.z), full=smoothstep(0.85,1.0,uDeck.z), nd=n+0.22*(fbm2((p+wind)/760.0)-0.5);
    float a=above*inside*step(0.0,t)*mix(smoothstep(th-0.035,th+0.06,nd),1.0,full);
    if (a>0.0) {
      vec2 l=normalize(uSunDir.xz)*150.0;
      float n2=fbm2((p+wind+l)/3900.0), n3=fbm2((p+wind+l*0.35)/1300.0)-fbm2((p+wind)/1300.0);
      float lit=clamp(0.50+(n-n2)*7.5-n3*1.3+(n-0.5)*1.5,0.0,1.0);
      float thin=pow(max(mu,0.0),5.0);
      vec3 cc=mix(amb*vec3(0.66,0.72,0.94),amb*0.70+sun*(0.36+0.42*thin),lit*lit*(3.0-2.0*lit));
      vec3 ex2=exp(-uFog.x*EXT*t*0.8); cc=cc*ex2+mix(airCol,hor,0.55)*(1.0-ex2);
      c=mix(c,cc,a);
      if(a>0.9) dist=min(dist,t);
    }
  }
  // Clear-air haze: violet-blue away from the sun, gold toward it.
  if (!sky || dist<30000.0) {
    float low=1.0+1.5*exp(-max((cam.y+wp.y)*0.5-80.0,0.0)/330.0);
    vec3 T=exp(-uFog.x*EXT*dist*low);
    c=c*T+airCol*(1.0-T);
  }
  // Mist you ride through: densest at the old cloud level, lit through the trees.
  float wob=(textureLod(uNoiseTex,(wp.xz*0.35+cam.xz*0.65+uCam.w*2.0)/900.0,0.0).r-0.5)*70.0;
  // Close to its own height the layer is all around you; from well below it breaks into banks that cling to the slopes.
  float lev=(cam.y-deckY)/210.0, near=exp(-lev*lev);
  float tb=clamp((deckY-cam.y)/(abs(rd.y)<0.004?0.004:rd.y),0.0,min(dist,9000.0)); vec2 bp=cam.xz+rd.xz*(tb>0.0?tb:min(dist,3000.0));
  float bank=smoothstep(0.42,0.70,fbm2(bp/4700.0+uCam.w*0.0002)+0.16*(textureLod(uNoiseTex,bp/1100.0,0.0).r-0.5));
  float od=layer(cam.y,wp.y,deckY-20.0+wob,dw*1.35,min(dist,3200.0))*uDeck.w*(1.0-above*0.75)*mix(bank*0.55,1.0,near);
  od+=uFog.z*max(min(dist,2500.0)-uFog.y,0.0);
  float ta=1.0-exp(-od);
  vec3 mist=amb*vec3(0.80,0.90,1.02)+sun*(0.10+hg*mix(0.85,0.22,night))*(0.35+0.95*shaft);
  mist=mix(mist,mist*0.55+vec3(0.008,0.024,0.026)*ex,night);
  mist=mix(mist,amb*vec3(1.03,1.04,1.06)+sun*hg*1.6,uMood.z); // inside a cloud: as white as the snow, and brighter towards the sun
  c=mix(c,mist,ta);
  c+=sun*shaft*hg*(0.050+0.10*ta)*(1.0-night*0.8);
  return c;
}
vec3 enc(vec3 c){ return c/(1.0+max(c.r,max(c.g,c.b))); }
void main(){
  vec4 sc=texture(uScene,vUV); float z=texture(uDepth,vUV).r;
#ifdef MSAA
  // On an edge the resolved colour is part near, part far, but the depth is only one of the two. Hazed by near depth alone the
  // far part would stay bare: dark specks along everything that stands against bright mist. So split the pixel and haze each part.
  ivec2 ip=ivec2(gl_FragCoord.xy), hi=ivec2(uRes.xy)-1; float zn=z, zf=z; float D[4]; ivec2 Q[4];
  for(int i=0;i<4;i++){ Q[i]=clamp(ip+(i<2?ivec2(i*2-1,0):ivec2(0,i*2-5)),ivec2(0),hi); D[i]=texelFetch(uDepth,Q[i],0).r; zn=min(zn,D[i]); zf=max(zf,D[i]); }
  float ln=linZ(zn), lf=linZ(zf);
  if (ln<500.0 && lf>ln*3.0+60.0) {
    float cut=sqrt(ln*lf), wf=0.0, wn=0.0; vec3 F=vec3(0.0), N=vec3(0.0);
    for(int i=0;i<4;i++){ vec3 k=texelFetch(uScene,Q[i],0).rgb; if(linZ(D[i])>cut){ F+=k; wf+=1.0; } else { N+=k; wn+=1.0; } }
    F=wf>0.0?F/wf:sc.rgb; float a=linZ(z)>cut?0.25:0.7; // how much of the pixel is near: a guess from which side the depth fell on,
    if (wn>0.0) { vec3 d=N/wn-F; float k=dot(d,d), m=dot(N/wn+F,vec3(0.5)); a=mix(a,clamp(dot(sc.rgb-F,d)/max(k,1e-9),0.0,1.0),k/(k+0.03*m*m+1e-7)); } // bettered by the colours when they differ
    vec3 far=enc(air(decode(F),zf)), near=enc(air(decode(clamp((sc.rgb-F*(1.0-a))/max(a,0.08),0.0,0.999)),zn));
    o=vec4(decode(mix(far,near,a)),sc.a); return;
  }
#endif
  o=vec4(air(decode(sc.rgb),z),sc.a);
}`;

// Light shafts: smear the bright sky outward from the sun.
const SHAFT_MASK_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uDepth, uScene; uniform vec3 uSunUV; uniform float uAspect;
void main(){ vec2 e=0.5/vec2(textureSize(uDepth,0)); float s=0.0;
  for(int i=0;i<4;i++){ vec2 q=vUV+vec2(i&1,i>>1)*e*4.0-e*2.0; s+=step(0.999999,textureLod(uDepth,q,0.0).r); }
  vec2 d=(vUV-uSunUV.xy)*vec2(uAspect,1.0); o=vec4(s*0.25*exp(-dot(d,d)*2.6)*uSunUV.z); }`;
const SHAFT_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec3 uSunUV; uniform float uLen;
void main(){ vec2 d=(uSunUV.xy-vUV)*uLen/12.0; vec2 p=vUV+d*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*0.9; float s=0.0,w=0.0,k=1.0;
  for(int i=0;i<12;i++){ s+=textureLod(uSrc,p,0.0).r*k; w+=k; k*=0.955; p+=d; } o=vec4(s/w); }`;

const DOWN_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform float uFirst; uniform vec3 uGlow;
vec3 s(vec2 q){ return min(textureLod(uSrc,q,0.0).rgb,vec3(60.0)); }
float k(vec3 c){ return 1.0/(1.0+max(c.r,max(c.g,c.b))); }
void main(){ vec2 e=1.0/vec2(textureSize(uSrc,0));
  vec3 a=s(vUV+e*vec2(-1,-1)),b=s(vUV+e*vec2(1,-1)),c=s(vUV+e*vec2(-1,1)),d=s(vUV+e*vec2(1,1)),m=s(vUV);
  vec3 f=s(vUV+e*vec2(-2,0)),g=s(vUV+e*vec2(2,0)),h=s(vUV+e*vec2(0,-2)),i=s(vUV+e*vec2(0,2));
  if(uFirst>0.5){ float wa=k(a),wb=k(b),wc=k(c),wd=k(d),wm=k(m)*2.0; vec3 r=(a*wa+b*wb+c*wc+d*wd+m*wm)/(wa+wb+wc+wd+wm); float q=pow(max(r.r,max(r.g,r.b))/uGlow.x,uGlow.y); o=vec4(r*q/(1.0+q)+max(r-uGlow.z,0.0)*0.35,1.0); }
  else o=vec4((a+b+c+d)*0.125+m*0.25+(f+g+h+i)*0.0625,1.0); }`;
const UP_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform float uK;
void main(){ vec2 e=1.0/vec2(textureSize(uSrc,0));
  vec3 c=textureLod(uSrc,vUV,0.0).rgb*4.0;
  c+=(textureLod(uSrc,vUV+e*vec2(-1,0),0.0).rgb+textureLod(uSrc,vUV+e*vec2(1,0),0.0).rgb+textureLod(uSrc,vUV+e*vec2(0,-1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(0,1),0.0).rgb)*2.0;
  c+=textureLod(uSrc,vUV+e*vec2(-1,-1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(1,-1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(-1,1),0.0).rgb+textureLod(uSrc,vUV+e*vec2(1,1),0.0).rgb;
  o=vec4(c/16.0*uK,1.0); }`;

const FINAL_FS = FRAME_GLSL + DEPTH_GLSL + `
in vec2 vUV; out vec4 o;
uniform sampler2D uHDR, uDepth, uBloom; uniform vec4 uGrade; uniform vec4 uFX; uniform vec3 uTint; uniform vec3 uSunUV;
// uGrade: slope, power, saturation, vignette   uFX: motion blur, focus distance (0 off), flash, fade
vec3 curve(vec3 x){ vec3 x2=x*x,x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232; }
vec3 agx(vec3 v){
  v=mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104)*v;
  v=clamp((log2(max(v,1e-6))+12.47393)/16.5,0.0,1.0); v=curve(v);
  // The slope takes the brightest tenth past white. Bent over instead of cut off, sunlit snow keeps its shape there.
  v=clamp(v*uGrade.x,0.0,1.07); vec3 over=max(v-0.93,0.0); v-=over*over*3.57;
  v=pow(v,vec3(uGrade.y)); float l=dot(v,vec3(0.2126,0.7152,0.0722)); v=mix(vec3(l),v,uGrade.z);
  return mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116)*v;
}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
uniform float uBlur;
float coc(ivec2 p, ivec2 hi){ float d=linZ(texelFetch(uDepth,clamp(p,ivec2(0),hi),0).r); return clamp(abs(d-uFX.y)/max(d,0.1)*1.35-0.10,0.0,1.0)*0.0085*uBlur; }
void main(){
  vec4 s=texture(uHDR,vUV); vec3 c=s.rgb; float z=texture(uDepth,vUV).r;
  vec2 cc=vUV-0.5;
  if (uFX.x>0.0) {
    vec3 ray=viewRay(vUV); vec3 wp=uCam.xyz+ray*min(linZ(z),4000.0);
    // The mask: 1 stands still in the world, 0 rides along with the lens and stays sharp. What flies (below a half) is somewhere between, and must not take in what is behind it: it would be glass.
    vec4 q=uPrevViewProj*vec4(wp,1.0); vec2 v=(vUV-(q.xy/q.w*0.5+0.5))*uFX.x;
    v*=min(1.0,0.035/max(length(v),1e-5))*s.a; float flies=step(s.a,0.5);
    if (length(v)>0.0006) { vec3 a=c; float w=1.0,j=ign(gl_FragCoord.xy)-0.5;
      for(int i=1;i<=6;i++){ float t=(float(i)+j)/6.0-0.5; vec4 k=textureLod(uHDR,vUV+v*t,0.0); float m=mix(k.a,0.12,flies*step(0.5,k.a)); a+=k.rgb*m; w+=m; } c=a/w; }
  }
  if (uFX.y>0.0) { // shallow focus for the title and photo moments
    // Blur radius per source pixel, blended between the four around us so outlines stay smooth when the picture is scaled up.
    vec2 tp=vUV*uRes.xy-0.5, tf=fract(tp); ivec2 ti=ivec2(floor(tp)), hi=ivec2(uRes.xy)-1; float d=linZ(z);
    float r=mix(mix(coc(ti,hi),coc(ti+ivec2(1,0),hi),tf.x), mix(coc(ti+ivec2(0,1),hi),coc(ti+ivec2(1,1),hi),tf.x), tf.y);
    if (r>0.0003) {
      float an=ign(gl_FragCoord.xy)*6.283, w=0.0; vec3 a=vec3(0.0);
      for(int i=0;i<22;i++){ float k=sqrt((float(i)+0.5)/22.0),t=an+float(i)*2.39996; vec2 q=vUV+vec2(cos(t),sin(t)*uRes.x*uRes.w)*r*k;
        float dz=linZ(textureLod(uDepth,q,0.0).r), m=dz>uFX.y*1.12?1.0:0.0; a+=min(textureLod(uHDR,q,0.0).rgb,vec3(14.0))*m; w+=m; }
      if (w>0.0) c=mix(c,a/w,smoothstep(0.0003,0.0016,r));
    }
  }
  vec3 b=texture(uBloom,vUV).rgb; c=c*0.94+b*0.115;
  c*=uTint; c*=1.0-uGrade.w*pow(dot(cc,cc)*2.0,1.35);
  c=agx(c);
  c=mix(c,vec3(1.0),uFX.z); c*=1.0-uFX.w;
  c+=(ign(gl_FragCoord.xy+fract(uCam.w)*61.0)-0.5)/160.0;
  o=vec4(clamp(c,0.0,1.0),1.0);
}`;

// Upscale to the canvas with contrast-adaptive sharpening; adds edge smoothing when MSAA is off.
const PRESENT_FS = `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform float uSharp, uAA;
float L(vec3 c){ return dot(c,vec3(0.299,0.587,0.114)); }
void main(){ vec2 e=1.0/vec2(textureSize(uSrc,0)); vec3 m=textureLod(uSrc,vUV,0.0).rgb;
  vec3 n=textureLod(uSrc,vUV+vec2(0,-e.y),0.0).rgb,s=textureLod(uSrc,vUV+vec2(0,e.y),0.0).rgb,w=textureLod(uSrc,vUV+vec2(-e.x,0),0.0).rgb,a=textureLod(uSrc,vUV+vec2(e.x,0),0.0).rgb;
  if(uAA>0.5){
    float lm=L(m),ln=L(n),ls=L(s),lw=L(w),la=L(a),hi=max(lm,max(max(ln,ls),max(lw,la))),lo=min(lm,min(min(ln,ls),min(lw,la)));
    if(hi-lo>max(0.035,hi*0.11)){ vec2 d=vec2(-(ln-ls),lw-la); float k=1.0/(min(abs(d.x),abs(d.y))+0.02); d=clamp(d*k,-6.0,6.0)*e;
      vec3 A=0.5*(textureLod(uSrc,vUV+d*(1.0/3.0-0.5),0.0).rgb+textureLod(uSrc,vUV+d*(2.0/3.0-0.5),0.0).rgb);
      vec3 B=A*0.5+0.25*(textureLod(uSrc,vUV-d*0.5,0.0).rgb+textureLod(uSrc,vUV+d*0.5,0.0).rgb); float lb=L(B); m=(lb<lo||lb>hi)?A:B; } }
  vec3 mn=min(m,min(min(n,s),min(w,a))),mx=max(m,max(max(n,s),max(w,a))); vec3 k=sqrt(clamp(min(mn,1.0-mx)/max(mx,1e-4),0.0,1.0))*-mix(0.0,0.2,uSharp);
  o=vec4(clamp((m+(n+s+w+a)*k)/(1.0+4.0*k),0.0,1.0),1.0); }`;

export class Post {
  constructor({ quality }) {
    this.quality = quality;
    this.p = {
      air: new Program('air', FS_VS, AIR_FS, { MSAA: quality !== 'low' }), mask: new Program('shaftmask', FS_VS, SHAFT_MASK_FS), shaft: new Program('shaft', FS_VS, SHAFT_FS),
      down: new Program('down', FS_VS, DOWN_FS), up: new Program('up', FS_VS, UP_FS), fin: new Program('final', FS_VS, FINAL_FS), present: new Program('present', FS_VS, PRESENT_FS),
    };
    this.samples = quality === 'low' ? 0 : Math.min(4, caps.maxSamples);
    this.proj = new Float32Array(4);
  }
  resize(w, h) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    if (this.w === w && this.h === h) return;
    this.free();
    this.w = w; this.h = h;
    this.scene = new Target(w, h, { color: [fmtHDR()], depth: fmtDepth() });
    if (this.samples > 1) { this.ms = new MSTarget(w, h, this.samples); if (!this.ms.ok) { this.ms.free(); this.ms = null; } }
    this.hdr = new Target(w, h, { color: [fmtHDR()] });
    this.ldr = new Target(w, h, { color: [fmtLDR()] });
    this.sm = [0, 1].map(() => new Target(w >> 2, h >> 2, { color: [{ ifmt: gl.R8, fmt: gl.RED, type: gl.UNSIGNED_BYTE }] }));
    this.mips = [];
    for (let i = 1; i <= 6 && Math.min(w, h) >> i >= 8; i++) this.mips.push(new Target(w >> i, h >> i, { color: [fmtHDR()] }));
  }
  // Opaque geometry goes here.
  begin() {
    (this.ms || this.scene).bind();
    gl.depthMask(true); gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 1); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  // Resolve, then add air. Leaves the HDR target bound for transparent work.
  air({ sky, noise, tint, sunUV, near, far, tanX, tanY }) {
    if (this.ms) this.ms.resolve(this.scene);
    this.proj.set([tanX, tanY, near, far]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    const { mask, shaft, air } = this.p, S = this.sm;
    S[0].bind();
    if (sunUV[2] > 0.001) {
      mask.use().set({ uDepth: this.scene.depth, uSunUV: sunUV, uAspect: this.w / this.h }); fullscreen();
      S[1].bind(); shaft.use().set({ uSrc: S[0].tex, uSunUV: sunUV, uLen: 0.72 }); fullscreen();
      S[0].bind(); shaft.set({ uSrc: S[1].tex, uLen: 0.16 }); fullscreen();
    } else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.hdr.bind();
    air.use().set({ uScene: this.scene.tex, uDepth: this.scene.depth, uSkyTex: sky, uNoiseTex: noise, uShaft: S[0].tex, uAirTint: tint, uProj: this.proj });
    fullscreen();
  }
  present({ grade, glow, fx, blur = 1, tint, sunUV, outW, outH, sharp = 0.35, fb = null }) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    const { down, up, fin, present } = this.p, M = this.mips;
    down.use().set({ uGlow: glow });
    for (let i = 0; i < M.length; i++) { M[i].bind(); down.set({ uSrc: i ? M[i - 1].tex : this.hdr.tex, uFirst: i ? 0 : 1 }); fullscreen(); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    up.use();
    for (let i = M.length - 1; i > 0; i--) { M[i - 1].bind(); up.set({ uSrc: M[i].tex, uK: 0.92 }); fullscreen(); }
    gl.disable(gl.BLEND);
    this.ldr.bind();
    fin.use().set({ uHDR: this.hdr.tex, uDepth: this.scene.depth, uBloom: M[0].tex, uGrade: grade, uFX: fx, uBlur: blur, uTint: tint, uProj: this.proj, uSunUV: sunUV }); fullscreen();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, outW, outH);
    present.use().set({ uSrc: this.ldr.tex, uSharp: sharp, uAA: this.ms ? 0 : 1 }); fullscreen();
  }
  free() {
    for (const k of ['scene', 'ms', 'hdr', 'ldr']) if (this[k]) { this[k].free(); this[k] = null; }
    for (const t of [...(this.sm || []), ...(this.mips || [])]) t.free();
    this.sm = this.mips = null; this.w = 0;
  }
}
