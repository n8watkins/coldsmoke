// Snow in the air: the powder plume behind the board, landing bursts, sparks, falling snow, diamond dust and spindrift.
import { gl, Program, Target, Tex, DynBuffer, Mesh, FRAME_GLSL, FS_VS, fullscreen, fmtLDR, fmtHDR } from './gl.js';
import { DEPTH_GLSL } from './post.js';
import { shared } from './shading.js';
import { SKY_MAP_GLSL } from './atmosphere.js';
import { MAP_W, MAP_H, X0, D0 } from './course.js';
import { sat, clamp, smooth, rng } from './math.js';
import { Ground, Snow, falling, glitter } from './snows.js';
import { Chunks, TINT_GLSL } from './chunks.js';
import { Sluff } from './sluff.js';
import { atOnce } from './slices.js';

// ---- Billow atlas ---------------------------------------------------------------------------------
// Eight little clouds are grown as 3D densities and flattened into sprites that remember how much light reaches
// the eye from each of six directions, so one flat quad shades like the volume it was made from.
const NX = 4, NY = 2, VOL = 64, LV = 32;

const VOL_FS = `
in vec2 vUV; out vec4 o; uniform float uZ;
uint h3(ivec3 p,int per){ p=(p%per+per)%per; uint n=uint(p.x)*1597334677u^uint(p.y)*3812015801u^uint(p.z)*2798796415u; n=(n^(n>>16u))*2246822519u; n^=n>>13u; n*=3266489917u; return n^(n>>16u); }
vec3 r3(ivec3 p,int per){ uint n=h3(p,per); return vec3(n&1023u,(n>>10u)&1023u,(n>>20u)&1023u)/1023.0; }
float cells(vec3 x,int per){ ivec3 i=ivec3(floor(x)); vec3 f=fract(x); float d=9.0;
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ ivec3 q=ivec3(a,b,c); vec3 v=vec3(q)+r3(i+q,per)-f; d=min(d,dot(v,v)); }
  return sqrt(d); }
float g(ivec3 i,vec3 f,int per){ return dot(r3(i,per)*2.0-1.0,f); }
float pn(vec3 x,int per){ ivec3 i=ivec3(floor(x)); vec3 f=fract(x),u=f*f*f*(f*(f*6.0-15.0)+10.0); ivec2 e=ivec2(1,0);
  return mix(mix(mix(g(i,f,per),g(i+e.xyy,f-vec3(e.xyy),per),u.x),mix(g(i+e.yxy,f-vec3(e.yxy),per),g(i+e.xxy,f-vec3(e.xxy),per),u.x),u.y),
             mix(mix(g(i+e.yyx,f-vec3(e.yyx),per),g(i+e.xyx,f-vec3(e.xyx),per),u.x),mix(g(i+e.yxx,f-vec3(e.yxx),per),g(i+e.xxx,f-vec3(e.xxx),per),u.x),u.y),u.z); }
void main(){ vec3 p=vec3(vUV,uZ); o=vec4(clamp(1.0-cells(p*6.0,6),0.0,1.0), pn(p*6.0,6)*0.75+0.5, pn(p*6.0+3.3,6)*0.75+0.5, 1.0); }`;

const DENS_GLSL = `
precision highp sampler3D;
uniform sampler3D uVol;
vec3 N(vec3 p){ return textureLod(uVol,p,0.0).rgb; }
float rho(vec3 p,int c){
  vec3 o=vec3(float(c)*0.37,float(c)*0.71,float(c)*0.13)+0.17;
  if (c<4) {                                    // billows: lobes on lobes
    vec3 q=p+(N(p*0.22+o.zxy).gbr-0.5)*0.34;
    float k=0.62-length(q*vec3(1.0,1.0+0.12*float(c&1),1.0))+(N(q*0.27+o).r-0.45)*0.74;
    if (k<-0.36) return 0.0;
    k+=(N(q*0.62+o.yzx).r-0.45)*0.42+(N(q*1.43+o.zxy).r-0.45)*0.22+(N(q*3.1+o).r-0.45)*0.13;
    return clamp(k*2.3,0.0,1.0);
  }
  if (c<6) {                                    // wisps: smoke pulled out along x and torn
    vec3 q=p; q.y+=0.20*sin(p.x*2.4+float(c)*2.0); q+=(N(p*0.30+o).gbr-0.5)*vec3(0.30,0.55,0.55);
    float k=0.50-length(q*vec3(0.70,1.45,1.5))+(N(q*vec3(0.22,0.46,0.46)+o).r-0.42)*0.95;
    if (k<-0.30) return 0.0;
    k+=(N(q*vec3(0.55,1.2,1.2)+o.yzx).g-0.5)*0.75+(N(q*vec3(1.3,2.9,2.9)+o.zxy).r-0.45)*0.30;
    return clamp(k*1.25,0.0,1.0);
  }
  // Spray: a sheet thrown toward +x. Dense at the root, breaking into fingers, then into grains.
  vec3 q=p; float x=p.x*0.5+0.5; q.yz/=mix(0.34,0.86,pow(x,0.8)); q+=(N(p*0.35+o).gbr-0.5)*vec3(0.10,0.42,0.42)*x;
  float k=0.72-length(q.yz*vec2(1.0,1.25))-smoothstep(0.42,0.97,x)*1.15-smoothstep(0.14,0.0,x)*1.2;
  if (k<-0.75) return 0.0;
  k+=(N(q*vec3(0.14,0.62,0.62)+o).r-0.44)*(0.5+1.0*x)+(N(q*vec3(0.34,1.7,1.7)+o.yzx).r-0.44)*(0.25+0.55*x)+(N(p*2.9+o.zxy).r-0.45)*0.42*x;
  return clamp(k*2.0,0.0,1.0);
}`;

const DENS_FS = DENS_GLSL + `
in vec2 vUV; out vec4 o; uniform float uZ;
void main(){ vec2 g=vUV*vec2(${NX}.0,${NY}.0); ivec2 t=ivec2(g); o=vec4(rho(vec3(fract(g),uZ)*2.0-1.0,t.y*${NX}+t.x)); }`;

// Light reaching each voxel from the four sides (front and back come free with the final march).
const LITE_FS = `
precision highp sampler3D;
in vec2 vUV; out vec4 o; uniform sampler3D uDens; uniform float uZ;
void main(){
  vec2 g=vUV*vec2(${NX}.0,${NY}.0), t=floor(g); vec3 p=vec3(fract(g),uZ); vec4 s=vec4(0.0);
  const float e=1.0/11.0;
  for(int i=0;i<11;i++){ float d=(float(i)+0.6)*e;
    vec4 q=vec4(p.x+d,p.x-d,p.y+d,p.y-d), in1=step(0.0,q)*step(q,vec4(1.0));
    s+=in1*vec4(textureLod(uDens,vec3((t+vec2(q.x,p.y))/vec2(${NX}.0,${NY}.0),p.z),0.0).r, textureLod(uDens,vec3((t+vec2(q.y,p.y))/vec2(${NX}.0,${NY}.0),p.z),0.0).r,
                textureLod(uDens,vec3((t+vec2(p.x,q.z))/vec2(${NX}.0,${NY}.0),p.z),0.0).r, textureLod(uDens,vec3((t+vec2(p.x,q.w))/vec2(${NX}.0,${NY}.0),p.z),0.0).r); }
  o=s*e; }`;

const STEPS = 24;
const ATLAS_FS = DENS_GLSL + `
in vec2 vUV; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; uniform sampler3D uLite;
// Snow scatters light many times, so deep parts stay brighter than single scattering allows.
float ms(float t){ return 0.68*exp(-t)+0.32*exp(-t*0.25); }
float gr(ivec2 p){ uint n=uint(p.x)*1597334677u^uint(p.y)*3812015801u; n=(n^(n>>16u))*2246822519u; n^=n>>13u; n*=3266489917u; return float((n^(n>>16u))>>8u)/16777215.0; }
void main(){
  vec2 g=vUV*vec2(${NX}.0,${NY}.0), t=floor(g), f=fract(g), q=f*2.0-1.0; int c=int(t.y)*${NX}+int(t.x);
  float d[${STEPS}]; float total=0.0; const float dz=2.0/${STEPS}.0, SIG=5.2, SIL=4.2;
  vec2 aq=abs(q); float rim=c<6?1.0-smoothstep(0.74,0.98,length(q)):1.0-smoothstep(0.84,0.985,max(max(aq.x,aq.y),(aq.x+aq.y)*0.7071)); // nothing may reach the edge of the sprite
  for(int i=0;i<${STEPS};i++){ float z=1.0-(float(i)+0.5)*dz; d[i]=(dot(q,q)+z*z<1.7) ? rho(vec3(q,z),c)*rim : 0.0; total+=d[i]*dz; }
  float T=1.0, W=0.0, run=0.0; vec4 S=vec4(0.0); vec2 B=vec2(0.0);
  vec2 lo=(t+0.5/${LV}.0)/vec2(${NX}.0,${NY}.0), hi=(t+1.0-0.5/${LV}.0)/vec2(${NX}.0,${NY}.0);
  for(int i=0;i<${STEPS};i++){ if(d[i]<=0.0) continue;
    float z=1.0-(float(i)+0.5)*dz, a=1.0-exp(-SIG*d[i]*dz), w=T*a; T*=1.0-a;
    run+=d[i]*dz*0.5;
    vec4 L=textureLod(uLite,vec3(clamp((t+f)/vec2(${NX}.0,${NY}.0),lo,hi),z*0.5+0.5),0.0)*2.0;
    S+=w*vec4(ms(SIL*L.x),ms(SIL*L.y),ms(SIL*L.z),ms(SIL*L.w)); B+=w*vec2(ms(SIL*run),ms(SIL*(total-run)));
    run+=d[i]*dz*0.5; W+=w; }
  const float E=0.02; S=(S+E)/(W+E); B=(B+E)/(W+E);
  // Spray is made of grains, not smoke: thin parts break up into specks a texel or two across.
  if (c>=6) { ivec2 i=ivec2(gl_FragCoord.xy); float h=max(gr(i),max(gr(i+ivec2(1,0)),gr(i+ivec2(0,1)))*0.7); W=mix(W,clamp(W*0.55+smoothstep(1.0-W*0.85,1.0,h)*0.75,0.0,1.0),0.75*(1.0-W*0.6)); }
  oA=vec4(S.x,S.z,B.x,W); oB=vec4(S.y,S.w,B.y,clamp(total*0.5,0.0,1.0)); }`;

// gl.js does not know 3D textures, so these are bound by hand on units no program here uses otherwise.
export const bind3 = (prog, name, tex, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_3D, tex); if (prog.u[name]) gl.uniform1i(prog.u[name].loc, unit); };
export function tex3(w, h, d, ifmt, wrap) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, ifmt, w, h, d);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, wrap);
  return t;
}

export class Billows {
  constructor(quality) {
    this.cell = quality === 'low' ? 128 : 256;
    this.p = { vol: new Program('fx-vol', FS_VS, VOL_FS), dens: new Program('fx-dens', FS_VS, DENS_FS), lite: new Program('fx-lite', FS_VS, LITE_FS), atlas: new Program('fx-atlas', FS_VS, ATLAS_FS) };
  }
  bake() {
    const { vol, dens, lite, atlas } = this.p, fb = gl.createFramebuffer();
    const V = tex3(VOL, VOL, VOL, gl.RGBA8, gl.REPEAT), D = tex3(NX * LV, NY * LV, LV, gl.R8, gl.CLAMP_TO_EDGE), L = tex3(NX * LV, NY * LV, LV, gl.RGBA8, gl.CLAMP_TO_EDGE);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
    const layers = (tex, w, h, d) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h);
      return (prog) => { for (let z = 0; z < d; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z); prog.set({ uZ: (z + 0.5) / d }); fullscreen(); } };
    };
    layers(V, VOL, VOL, VOL)(vol.use());
    dens.use(); bind3(dens, 'uVol', V, 14); layers(D, NX * LV, NY * LV, LV)(dens);
    lite.use(); bind3(lite, 'uDens', D, 14); layers(L, NX * LV, NY * LV, LV)(lite);
    const rt = new Target(NX * this.cell, NY * this.cell, { color: [fmtLDR(), fmtLDR()] });
    rt.bind(); atlas.use(); bind3(atlas, 'uVol', V, 14); bind3(atlas, 'uLite', L, 13); fullscreen(); 
    for (const t of rt.color) {
      t.mipmap(); gl.bindTexture(gl.TEXTURE_2D, t.t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 5);
    }
    gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const u of [13, 14, 15]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_3D, null); }
    for (const t of [V, D, L]) gl.deleteTexture(t);
    gl.deleteFramebuffer(fb);
    [this.a, this.b] = rt.color;
    for (const k in this.p) gl.deleteProgram(this.p[k].p);
    this.p = null;
  }
}

// ---- Light on things that float -------------------------------------------------------------------
export const FX_GLSL = FRAME_GLSL + DEPTH_GLSL + `
uniform sampler2DArrayShadow uShadowTex; uniform sampler2D uCourseM;
// Sun reaching a point in the air: the cascades for trees and rider, the baked map for the mountain itself.
// lo is what is left inside a thing's shadow: snow in a bright cloud is lit from all round.
float sunAt(vec3 wp,int taps,float lo){
  float s=1.0,l=0.0; vec3 p=(uShadowMat[0]*vec4(wp,1.0)).xyz,a=abs(p-0.5); float m=max(a.x,max(a.y,a.z));
  if(m>0.48){ p=(uShadowMat[1]*vec4(wp,1.0)).xyz; a=abs(p-0.5); m=max(a.x,max(a.y,a.z)); l=1.0;
    if(m>0.48){ p=(uShadowMat[2]*vec4(wp,1.0)).xyz; a=abs(p-0.5); m=max(a.x,max(a.y,a.z)); l=2.0; } }
  if(m<0.48){ vec2 e=vec2(uCascade.w*2.0,0.0);
    if(taps>1) s=0.25*(texture(uShadowTex,vec4(p.xy+e.xy,l,p.z))+texture(uShadowTex,vec4(p.xy-e.xy,l,p.z))+texture(uShadowTex,vec4(p.xy+e.yx,l,p.z))+texture(uShadowTex,vec4(p.xy-e.yx,l,p.z)));
    else s=texture(uShadowTex,vec4(p.xy,l,p.z)); }
  s=lo+(1.0-lo)*s;
  vec2 c=vec2(wp.x-(${X0}.0)+0.5,-wp.z-(${D0}.0)+0.5)/vec2(${MAP_W}.0,${MAP_H}.0),b=abs(c-0.5);
  return max(b.x,b.y)<0.498 ? s*textureLod(uCourseM,c,0.0).r : s; }
vec3 amb(vec3 n){ return max(vec3(0.0),uSH[0].rgb+uSH[1].rgb*n.y+uSH[2].rgb*n.z+uSH[3].rgb*n.x+uSH[4].rgb*n.x*n.y+uSH[5].rgb*n.y*n.z+uSH[6].rgb*(3.0*n.z*n.z-1.0)+uSH[7].rgb*n.x*n.z+uSH[8].rgb*(n.x*n.x-n.y*n.y)); }
float hg(float mu,float g){ return (1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5); }
// The rider's headlamp caught by snow in the air. v points at the camera.
uniform vec4 uFloodP[3],uFloodD[3]; uniform vec3 uFloodC[3]; // the nearest floodlights: place, reach; aim, cosine of the cone; see GLOW_FS in props.js
vec3 floodAt(vec3 wp,vec3 v){
  vec3 c=vec3(0.0); if(uFloodC[0].r+uFloodC[1].r+uFloodC[2].r<=0.0) return c;
  for(int i=0;i<3;i++){ vec3 l=uFloodP[i].xyz-wp; float d2=dot(l,l),R=uFloodP[i].w,x=d2/(R*R); if(x>=1.0) continue; l*=inversesqrt(d2);
    c+=uFloodC[i]*(1.0-x*x)*(1.0-x*x)/(1.0+x*7.0)*smoothstep(uFloodD[i].w,mix(uFloodD[i].w,1.0,0.75),dot(-l,uFloodD[i].xyz))*(0.55+0.45*min(hg(dot(-l,v),0.5),3.0)); }
  return c; }
vec3 lampAt(vec3 wp,vec3 v){
  if(uLamp.w<=0.0) return floodAt(wp,v);
  vec3 l=uLamp.xyz-wp; float d2=dot(l,l); l*=inversesqrt(d2); float c=dot(-l,uLampDir.xyz);
  float spot=smoothstep(uLampDir.w,1.0,c); spot=spot*spot*0.8+0.2*smoothstep(uLampDir.w-0.12,uLampDir.w+0.1,c);
  return vec3(1.0,0.93,0.80)*uLamp.w*spot*(0.20+0.16*hg(dot(-l,v),0.5))/(1.0+d2*0.011)+floodAt(wp,v); }
`;

const PUFF_VS = FX_GLSL + SKY_MAP_GLSL + TINT_GLSL + `
layout(location=0) in vec4 aPos;   // xyz, radius
layout(location=1) in vec4 aAxis;  // axis it is stretched along (length = how much), rotation
layout(location=2) in vec4 aLook;  // atlas cell, opacity, erosion, mirror
layout(location=3) in vec4 aTau;   // snow between it and the sun, how that changes across the light grid, and its own density
uniform vec3 uE1,uE2; uniform float uGlow; uniform vec2 uPx; uniform sampler2D uSkyTex; uniform vec4 uAirTint;
out vec2 vUV; out vec3 vSun; out float vZ; flat out vec3 vT,vAir;
flat out vec3 vLp,vLn,vUp,vUn,vAmbT,vAmbB; flat out vec4 vK,vD; flat out vec2 vHG;
void main(){
  vec3 p=aPos.xyz,F=uCam.xyz-p; float r=aPos.w,dist=length(F); F/=dist;
  float z=-(uView*vec4(p,1.0)).z, op=aLook.y*exp(-uFog.w*max(dist-uFog.y,0.0)); // in a cloud there is less of it to see
  if(op<0.004||z<0.3){ gl_Position=vec4(0.0,0.0,-2.0,1.0); return; }
  vec3 R=normalize(cross(vec3(0.0,1.0,0.0),F)),U=cross(F,R); float cs=cos(aAxis.w),sn=sin(aAxis.w); vec2 sc=vec2(1.0);
  vec3 A=aAxis.xyz-F*dot(aAxis.xyz,F); float al=length(A), k=smoothstep(0.02,0.25,al);
  vec3 Rr=R*cs+U*sn; if(al>0.02){ Rr=normalize(mix(Rr,A/al,k)); sc=vec2(1.0+al,1.0-0.25*min(al,1.0)); }
  vec3 Ur=cross(F,Rr); int c4=gl_VertexID>>1; bool side=c4==0||c4==3; vec2 q=vec2(side?1.0:0.4142,side?0.4142:1.0)*vec2(c4<2?-1.0:1.0,(gl_VertexID&1)*2-1);  // an octagon: the corners are empty
  vec3 o=(Rr*q.x*sc.x+Ur*q.y*sc.y)*r, wp=p+o; float my=sign(aLook.w);
  gl_Position=uViewProj*vec4(wp,1.0); vZ=-(uView*vec4(wp,1.0)).z;
  float cell=aLook.x; vUV=(vec2(mod(cell,${NX}.0),floor(cell/${NX}.0))+vec2(q.x,q.y*my)*0.492+0.5)/vec2(${NX}.0,${NY}.0);
  vec3 L=uSunDir.xyz,l=vec3(dot(L,Rr),dot(L,Ur)*my,dot(L,F)),u=vec3(Rr.y,Ur.y*my,F.y);
  vLp=max(l,0.0); vLn=max(-l,0.0); vLp*=vLp; vLn*=vLn; vUp=max(u,0.0); vUn=max(-u,0.0); vUp*=vUp; vUn*=vUn;
  float tau=clamp(aTau.x+dot(o,uE1)*aTau.y+dot(o,uE2)*aTau.z,0.0,3.2), sh=sunAt(p+o*0.6,4,0.30);
  // What gets through a cloud of ice loses its red first, so gold sunlight turns to blue shade, never to brown. Moonlight is blue already.
  float ex=uSunCol.w, cool=clamp(2.0*(1.0-uSunCol.b/max(uSunCol.r,1e-3)),0.0,1.0);
  // The moon stands higher over the slope than the dawn sun, which leaves the plume darker than the snow under it; give some of that back.
  float lift=1.0+0.45*uMood.x;
  // Thin smoke is seen against dark trees and rock, where the yellow of a high sun reads as dust. Only a low sun may colour it.
  vec3 sunC=mix(vec3(dot(uSunCol.rgb,vec3(0.34,0.40,0.26))),uSunCol.rgb,max(0.3+0.7*smoothstep(0.27,0.46,cool*0.5),step(uSunCol.r,uSunCol.b)));
  vSun=sunC*ex*sh*lift*(0.60*exp(-tau*mix(vec3(1.0),vec3(1.14,1.04,0.88),cool))+0.40*exp(-tau*mix(vec3(0.22),vec3(0.31,0.24,0.15),cool)));   // straight through, and handed on from grain to grain
  if(cell>5.5) vSun*=mix(vec3(0.66,0.74,0.86),vec3(1.0),max(uMood.x,smoothstep(0.35,0.85,dot(-F,L)))); // a sheet of cut snow turns its shaded side to you, and has to be told from the white slope behind it; against the sun it glows
  vec3 lamp=lampAt(p,F)*ex, field=uSunCol.rgb*ex*lift*uGlow*mix(sh,1.0,0.3)*mix(vec3(0.85),vec3(0.52,0.74,1.30),cool);  // light coming back off the open slope
  vec3 round=uSH[0].rgb*ex*1.1;   // in a cloud it comes from everywhere, or there would be smoke behind the board
  vAmbT=mix(amb(vec3(0.0,1.0,0.0))*ex*lift*0.86+field*0.02,round,uMood.z)+lamp; vAmbB=mix(amb(vec3(0.0,1.0,0.0))*ex*lift*0.30+field*0.17,round,uMood.z)+lamp;
  if(abs(aLook.w)>1.5){ vec3 t=tinted(p); vSun*=t; vAmbT*=t; vAmbB*=t; }
  vK=vec4(op,aLook.z,1.0/(0.25+r*0.55),r*0.45); vD=vec4(aTau.w,step(5.5,cell),0.5+min(r,1.6)*0.6,fract(aAxis.w*3.7));
  vHG=vec2(0.55*max(hg(dot(-F,L),0.62)-0.7,0.0),max(log2(947.0*vD.z*uProj.y*dist*uPx.y/(r*uRes.y)),0.0));   // glow, and which mip of the noise is a pixel wide
  // The same clear-air haze post.js lays over the mountains, for the plumes that fly from distant summits.
  vec3 hor=textureLod(uSkyTex,skyUV(normalize(vec3(-F.x,max(-F.y,0.0)*0.55+0.030,-F.z))),0.0).rgb*ex;
  vT=exp(-uFog.x*vec3(0.55,0.74,1.10)*dist*(1.0+1.5*exp(-max((uCam.y+p.y)*0.5-80.0,0.0)/330.0)));
  vAir=mix(uSH[0].rgb*ex*uAirTint.rgb*uAirTint.a,hor,smoothstep(0.15,0.98,0.5-0.5*dot(F,L)))*(1.0-vT);
}`;
const PUFF_FS = FRAME_GLSL + DEPTH_GLSL + `
in vec2 vUV; in vec3 vSun; in float vZ; flat in vec3 vLp,vLn,vUp,vUn,vAmbT,vAmbB; flat in vec4 vK,vD; flat in vec2 vHG; flat in vec3 vT,vAir; out vec4 o;
uniform sampler2D uA,uB,uDepth,uNoiseTex; uniform vec2 uPx;
void main(){
  vec4 A=texture(uA,vUV),B=texture(uB,vUV); if(max(A.a,B.a)<0.006) discard;
  vec2 nq=vUV*vec2(2.0,1.0)*vD.z+vD.w; float n1=textureLod(uNoiseTex,nq,1.0).g-0.5, e=vK.y, W;   // the curls that tear it
  if(vD.y<0.5){
    // A puff keeps its snow while it spreads, so it thins out as it grows: rims first, torn by the noise. n2 is the grit of powder, which blurs away with distance.
    float n2=textureLod(uNoiseTex,nq*3.7,vHG.y).a-0.5, th=B.a*max(1.0+(1.7+4.5*e*e)*n1+1.5*n2*(1.0-B.a),0.0); W=1.0-exp(-th*th/(th+0.06+e*0.25)*vD.x);
  } else {
    // Spray is grains at any distance, never a smooth pane: noise as coarse as a pixel, drawn out along the throw the way a shutter sees it. Round specks would
    // stand still in a picture that rushes by, like dirt on the lens. It thins out from the root to nothing: with an edge, a piece that flies alone is a white patch.
    vec2 lq=fract(vUV*vec2(4.0,2.0))*2.0-1.0; float rim=dot(lq,lq)*(0.25+1.1*e)+n1*0.9, n3=(textureLod(uNoiseTex,nq*vec2(0.6,3.7)*exp2(-ceil(vHG.y)),0.0).a-0.5)*mix(1.0,0.45,smoothstep(0.5,3.0,vHG.y));
    float th=max(A.a*(1.0+4.5*e*n1)+n3*(0.75+0.75*e)*smoothstep(0.0,0.3,A.a)-e,0.0); W=(1.0-exp(-9.0*th*sqrt(th)))*(1.0-smoothstep(0.10,0.80,rim));
  }
  float a=W*vK.x*clamp((linZ(texelFetch(uDepth,ivec2(gl_FragCoord.xy*uPx),0).r)-vZ+vK.w*A.a)*vK.z,0.0,1.0);
  if(a<0.003) discard;
  float s=dot(A.xyz,vLp)+dot(B.xyz,vLn), up=dot(A.xyz,vUp)+dot(B.xyz,vUn), dn=dot(A.xyz,vUn)+dot(B.xyz,vUp), thick=clamp((vD.x-1.5)*0.12,0.0,1.0), q=mix(0.36,1.35,thick);
  vec3 c=vSun*vec3(pow(s,q*1.16),pow(s,q),pow(s,q*0.86))*(0.92-0.14*W+min(vHG.x,1.35)*(1.0-mix(0.25,0.80,thick)*W)*mix(vec3(1.0,0.96,0.90),vec3(1.0,0.74,0.40),smoothstep(0.27,0.46,1.0-uSunCol.b/max(uSunCol.r,1e-3))));   // only a dense cloud has a dark heart; a thin one glows right through
  c=mix(c,dot(c,vec3(0.30,0.55,0.15))*vec3(1.02,1.0,0.99),0.85*(1.0-smoothstep(0.15,0.75,a)));   // gold that is thin turns brown in front of a dark tree: only what is thick may be gold
  c+=vAmbT*(0.25+0.75*up)+vAmbB*(0.25+0.75*dn);   // skylight stays as blue as it is: grey smoke in the shade is dust
  c=c*vT+vAir; o=vec4(c*a,a);
}`;

// A heavy cloud is drawn at half size and laid over the frame here. Each of its pixels was held against the depth of one pixel of
// the scene, so along the outline of anything in front only those that belong to the same surface may contribute.
const LIFT_FS = FRAME_GLSL + DEPTH_GLSL + `
in vec2 vUV; out vec4 o; uniform sampler2D uSrc,uDepth; uniform vec2 uPx;
float at(ivec2 i){ return linZ(texelFetch(uDepth,ivec2((vec2(i)+0.5)*uPx),0).r); }
void main(){
  o=textureLod(uSrc,vUV,0.0); if(o.a<0.002) discard;
  ivec2 hi=textureSize(uSrc,0)-1; vec2 p=vUV*vec2(hi+1)-0.5, f=fract(p); ivec2 a=ivec2(floor(p)), b=min(a+1,hi); a=max(a,ivec2(0));
  float z=linZ(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r); vec4 d=vec4(at(a),at(ivec2(b.x,a.y)),at(ivec2(a.x,b.y)),at(b)); d=abs(d-z)/max(d,z);
  if(max(max(d.x,d.y),max(d.z,d.w))>0.06){
    vec4 w=vec4((1.0-f.x)*(1.0-f.y),f.x*(1.0-f.y),(1.0-f.x)*f.y,f.x*f.y)+0.01; w/=0.0004+d*d; w/=w.x+w.y+w.z+w.w;
    o=texelFetch(uSrc,a,0)*w.x+texelFetch(uSrc,ivec2(b.x,a.y),0)*w.y+texelFetch(uSrc,ivec2(a.x,b.y),0)*w.z+texelFetch(uSrc,b,0)*w.w; }
}`;

// Grains, clumps, sparks and chips: one quad each, dragged out along its motion across the screen.
const STREAK_GLSL = `
// Returns opacity; q.xy spans the quad, q.z is half the streak in units of its width. Specks under a pixel fade rather than flicker,
// and what passes close to the lens stops growing instead of turning into a disc. The limit on length is a soft one: cut off sharply, all of them end up equally long.
float streak(vec3 p,vec3 v,float size,float minPx,float shut,out vec3 q){
  vec4 c0=uViewProj*vec4(p,1.0); q=vec3(0.0); if(c0.w<0.3){ gl_Position=vec4(0.0,0.0,-2.0,1.0); return 0.0; }
  vec4 c1=uViewProj*vec4(p-v*shut,1.0); vec2 hr=uRes.xy*0.5, d=(c0.xy/c0.w-c1.xy/max(c1.w,0.2))*hr; float l0=length(d),lim=uRes.y*0.11,len=lim*(1.0-exp(-l0/lim)); d*=len/max(l0,1e-3);
  float px=size*hr.y/(uProj.y*c0.w), w=clamp(px,minPx,uRes.y*0.0095); vec2 ax=len>0.05?d/len:vec2(1.0,0.0); q.xy=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; q.z=len*0.5/w;
  vec2 o=ax*q.x*(w+len*0.5)+vec2(-ax.y,ax.x)*q.y*w-d*0.5; q.x*=1.0+q.z;
  gl_Position=vec4(c0.xy+o/hr*c0.w,c0.z,c0.w);
  return min(px*px/(w*w),1.0)*sqrt(w/(w+len*0.6)); }
`;
// A trail of light thins out towards both ends. With square or round ones it is a dash.
const TAPER_GLSL = `
float taper(inout vec3 q){ float u=abs(q.x)/(1.0+q.z),k=min(q.z*0.35,1.0); q.y*=1.0+k*1.3*u*u; q.x=sign(q.x)*max(abs(q.x)-q.z,0.0); return 1.0-k*smoothstep(0.25,1.0,u); }
`;
const GRAIN_VS = FX_GLSL + STREAK_GLSL + TINT_GLSL + `
layout(location=0) in vec4 aP;  // xyz, radius
layout(location=1) in vec4 aV;  // velocity, kind + random fraction
uniform vec3 uCamV; uniform float uShut; uniform vec2 uSnow; // how much it glitters, how wet it is
out vec3 vQ; out float vZ; flat out vec4 vC; flat out vec3 vL,vA; flat out float vSd; flat out int vKind;
void main(){
  int kind=int(aV.w)&7; float h=fract(aV.w); // and 8 for a tinted one
  vec3 p=aP.xyz,F=normalize(uCam.xyz-p);
  float a=streak(p,aV.xyz-uCamV,aP.w,kind==0?0.62:0.8,kind==1||kind==3?uShut*0.4:uShut,vQ);
  vZ=-(uView*vec4(p,1.0)).z; vKind=kind; vSd=kind==0?smoothstep(0.0017,0.0056,aP.w*0.5/(uProj.y*vZ)):h; float ex=uSunCol.w; // a grain has no seed, but how large it looks
  a*=smoothstep(0.6,1.5,vZ);
  float lift=1.0+0.6*uMood.x; vec3 sun=uSunCol.rgb*ex*lift*sunAt(p,1,0.5), lamp=lampAt(p,F)*ex; vL=sun; vA=amb(vec3(0.0,1.0,0.0))*ex*lift*1.3+lamp;
  if(kind==0){ // each grain tumbles, and now and then a face throws the sun straight at you
    float t=uCam.w*(5.0+13.0*fract(h*17.0))+h*90.0, f=pow(max(sin(t)*sin(t*0.73+h*31.0),0.0),10.0);
    float ph=clamp(hg(dot(-F,uSunDir.xyz),0.62)*0.25,0.34,2.0);
    vC=vec4(sun*(ph*(0.55+0.75*fract(h*7.0))+f*2.6*uSnow.x)+vA*(0.8+f*2.2*uSnow.x*step(0.5,uMood.x)),a); }
  else if(kind==4){ // ice: a splinter that is dark, and dark, and then a mirror
    float t=uCam.w*(9.0+16.0*fract(h*17.0))+h*90.0, f=pow(max(sin(t)*sin(t*0.61+h*31.0),0.0),6.0); vC=vec4((sun*0.26+vA*0.55)*vec3(0.30,0.62,0.86)+(sun*12.0+vA*6.0)*f,a*(0.80+0.20*f)); } // darker than the snow behind it, or nobody would see it
  else if(kind==2) vC=vec4(mix(vec3(16.0,4.6,0.7),vec3(34.0,20.0,8.0),h*h)*a,0.0);   // as wide as its glare, not as the spark
  else vC=vec4(kind==3?mix(vec3(0.15,0.078,0.040),vec3(0.50,0.29,0.15),h):kind==4?vec3(0.55,0.80,0.92):vec3(0.90,0.93,0.97),a);
  if(int(aV.w)>7) vC.rgb*=tinted(p);
}`;
const GRAIN_FS = FRAME_GLSL + DEPTH_GLSL + TAPER_GLSL + `
in vec3 vQ; in float vZ; flat in vec4 vC; flat in vec3 vL,vA; flat in float vSd; flat in int vKind; out vec4 o;
uniform sampler2D uDepth,uNoiseTex; uniform vec2 uSnow;
void main(){
  float dz=linZ(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r)-vZ; if(dz<-0.01) discard;
  vec3 q3=vQ; float thin=taper(q3); vec2 q=q3.xy;
  if(vKind==3||vKind==4){ float t=vSd*6.28+uCam.w*(5.0+11.0*vSd),c=cos(t),s=sin(t); q=vec2(c*q.x-s*q.y,s*q.x+c*q.y); q.y*=2.6+2.4*fract(vSd*7.0); } // slivers, tumbling
  float r=vKind==4?(abs(q.x)+abs(q.y))*0.8:length(q);
  if(vKind==1||vKind==3){ // lumps: a broken-edged ball with real shading
    vec3 n2=textureLod(uNoiseTex,q*0.055+vSd*vec2(7.0,13.0),0.0).rga-0.5; float e=r+n2.x*1.4+n2.z*0.55; float a=(1.0-smoothstep(0.55,0.85,e))*vC.a*thin; if(a<0.01) discard;
    vec3 n=vec3(q+n2.xy*1.6+n2.z*0.6,0.0); n.z=sqrt(max(1.0-dot(n.xy,n.xy),0.05)); n=normalize(n);
    vec3 N=vec3(dot(n,uView[0].xyz),dot(n,uView[1].xyz),dot(n,uView[2].xyz)); float nl=dot(N,uSunDir.xyz);
    // Snow lumps let light through; bark does not.
    vec3 lit=vKind==1?vL*(max(nl,0.0)*0.45+vec3(0.50,0.56,0.62)*(0.8+0.2*nl)+0.6*pow(r,3.0)*vSd)+vA*1.4:vL*max(nl*0.9+0.1,0.0)+vA*(0.70+0.30*N.y);
    if(vKind==1) lit=lit*mix(vec3(1.0),vec3(0.74,0.82,0.90),uSnow.y)+vL*uSnow.y*pow(max(nl,0.0),12.0)*0.5; // wet ones are glassy
    o=vec4(vC.rgb*lit*a,a); return; }
  // Right at the lens a grain is out of focus: a faint streak without a border. Drawn solid it is a grain of rice, and its yellow light is a stain.
  float near=vKind==0?vSd:0.0,k=max(1.0-r,0.0),a=mix(1.0-smoothstep(0.25,1.0,r),k*k*0.28,near)*thin;
  o=vec4(vC.rgb*mix(vec3(1.0),vec3(0.84,0.98,1.18),near)*a*(vKind==2?1.0:vC.a),a*vC.a);
}`;

// Falling snow and diamond dust live in a box that wraps around the camera. How far they have fallen and been driven is added up once a frame, for
// all of them, so that the wind can change without tearing them away.
const FLAKE_VS = FX_GLSL + STREAK_GLSL + `
uniform vec3 uCamV,uDrift,uFwd,uOff; uniform vec4 uBox,uFall; uniform float uShut; // uBox: edge, size, mode, strength. uOff: the way driven so far. uFall: metres fallen, speed now, sway, how many there are
out vec3 vQ; out float vZ; flat out vec4 vC;
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
void main(){
  uvec3 u=pcg(uvec3(uint(gl_InstanceID),uint(uBox.z)*977u+7u,3u)); vec3 h=vec3(u>>8u)/16777215.0; float B=uBox.x,t=uCam.w, dust=uBox.z, some=clamp((uFall.w-float(gl_InstanceID))*0.02,0.0,1.0); // the last few come and go gently
  float own=0.78+0.42*fract(h.x*37.0); vec3 c=uCam.xyz+uFwd*B*0.36, fall=vec3(0.0,-uFall.y*own,0.0);
  vec3 sway=vec3(sin(t*(0.7+h.y)+h.z*40.0),0.35*sin(t*0.9+h.x*50.0),cos(t*(0.6+h.x)+h.y*40.0))*uFall.z;
  vec3 rel=mod(h*B+uOff+vec3(0.0,-uFall.x*own,0.0)+sway-c,B)-B*0.5, p=c+rel; vec3 F=normalize(uCam.xyz-p);
  float edge=1.0-smoothstep(0.36,0.5,max(abs(rel.x),max(abs(rel.y),abs(rel.z)))/B);
  float k=fract(h.z*91.0), a=streak(p,uDrift+fall-uCamV,uBox.y*(0.55+0.7*k+(dust>0.5?0.0:1.9*pow(k,9.0))),dust>0.5?0.7:0.75,uShut,vQ)*edge*some; vZ=-(uView*vec4(p,1.0)).z;
  a*=smoothstep(0.5,1.6,vZ)*uBox.w; if(a<0.004) gl_Position=vec4(0.0,0.0,-2.0,1.0);
  float ex=uSunCol.w, mu=dot(-F,uSunDir.xyz); vec3 sun=uSunCol.rgb*ex*sunAt(p,1,0.0), am=amb(vec3(0.0,1.0,0.0))*ex;
  if(dust>0.5){ // plates of ice turning slowly: dark until a face lines up with the sun, or with a lamp
    float f=pow(max(sin(t*(1.3+2.1*h.x)+h.y*60.0)*sin(t*(0.9+1.7*h.z)+h.x*60.0),0.0),22.0);
    vC=vec4(sun*f*(0.8+5.0*smoothstep(0.2,1.0,mu))+floodAt(p,F)*ex*f*2.0,0.0)*a; vC.a=0.0; }
  else vC=vec4((sun*clamp(hg(mu,0.6)*0.25,0.30,1.6)+am*1.1+lampAt(p,F)*ex*4.0)*a*0.95,a*0.95);
}`;
const FLAKE_FS = FRAME_GLSL + DEPTH_GLSL + TAPER_GLSL + `
in vec3 vQ; in float vZ; flat in vec4 vC; out vec4 o; uniform sampler2D uDepth;
void main(){ if(linZ(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r)<vZ) discard;
  vec3 q=vQ; float thin=taper(q); o=vC*thin*(1.0-smoothstep(0.2,1.0,length(q.xy))); }`;

// Laid over the snow itself: the shadow the plume throws, and spindrift snaking low along the wind.
const GROUND_FS = FRAME_GLSL + DEPTH_GLSL + `
in vec2 vUV; out vec4 o; uniform sampler2D uDepth,uScene,uGrid,uNoiseTex;
uniform vec3 uE1,uE2,uC,uN; uniform vec4 uGridK; uniform vec4 uVeil; // uGridK: 1/width, 1/height, strength; uVeil: wind xz, strength
vec3 amb(vec3 n){ return max(vec3(0.0),uSH[0].rgb+uSH[1].rgb*n.y+uSH[2].rgb*n.z+uSH[3].rgb*n.x+uSH[4].rgb*n.x*n.y+uSH[5].rgb*n.y*n.z+uSH[6].rgb*(3.0*n.z*n.z-1.0)+uSH[7].rgb*n.x*n.z+uSH[8].rgb*(n.x*n.x-n.y*n.y)); }
// Snow running a hand high over the surface: long fibres along the wind, gathered into streams that come and go in gusts.
// k: metres a pixel covers, so that far fibres blur into a sheen instead of crawling.
float wisp(vec2 w, float k){ vec2 q=vec2(dot(w,uVeil.xy),dot(w,vec2(-uVeil.y,uVeil.x))); float t=uCam.w;
  q.y+=(textureLod(uNoiseTex,vec2(q.x-t*5.0,q.y)/260.0,1.0).r-0.5)*11.0;
  float gust=textureLod(uNoiseTex,vec2((q.x-t*9.0)/330.0,q.y/80.0),1.0).g;
  float n=textureLod(uNoiseTex,vec2((q.x-t*12.0)/170.0,q.y/7.0),log2(max(1.0,k*73.0))).r*0.6+textureLod(uNoiseTex,vec2((q.x-t*15.0)/52.0,q.y/2.1)+0.3,log2(max(1.0,k*244.0))).g*0.4;
  return smoothstep(0.38,0.62,gust)*smoothstep(0.40,0.66,n); }
// How level the thing under this pixel is, from the places of its neighbours; of each pair the nearer one, or every outline would be a cliff.
vec3 nb(ivec2 d,vec3 at){ ivec2 p=ivec2(gl_FragCoord.xy); vec3 a=viewRay(vUV+vec2(d)/uRes.xy)*linZ(texelFetch(uDepth,p+d,0).r)-at, b=at-viewRay(vUV-vec2(d)/uRes.xy)*linZ(texelFetch(uDepth,p-d,0).r); return dot(a,a)<dot(b,b)?a:b; }
void main(){
  float z=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r; if(z>=0.99999) discard;
  vec3 ray=viewRay(vUV); float vz=linZ(z); if(vz>240.0) discard;
  vec3 wp=uCam.xyz+ray*vz, d=wp-uC; float dist=vz*length(ray), sh=0.0; o=vec4(0.0);
  vec4 sc=texelFetch(uScene,ivec2(gl_FragCoord.xy),0); vec3 c=sc.rgb/max(1.0-max(sc.r,max(sc.g,sc.b)),0.0025), am=amb(uN)*uSunCol.w*0.9;
  if(uGridK.z>0.0&&sc.a>0.5){
    vec2 g=vec2(dot(d,uE1),dot(d,uE2))*uGridK.xy; vec2 e=abs(g);
    if(max(e.x,e.y)<0.5){ float t=textureLod(uGrid,g+0.5,0.0).r*4.0*(0.3+1.4*textureLod(uNoiseTex,vec2(dot(wp,uE1),dot(wp,uE2))*0.16,1.0).g); sh=(1.0-exp(-t*sqrt(t)*0.62))*uGridK.z*(1.0-smoothstep(0.42,0.5,max(e.x,e.y))); }  // haze barely casts one
    // Only what is still in the sun can lose it: pull the pixel down to skylit snow.
    o=vec4(min(c,am)*sh,sh);
  }
  if(uVeil.z>0.0&&sc.a>0.5){
    vec3 up=normalize(cross(nb(ivec2(2,0),ray*vz),nb(ivec2(0,2),ray*vz)));
    float fade=smoothstep(2.5,8.0,dist)*(1.0-smoothstep(110.0,230.0,dist))*uVeil.z*smoothstep(0.68,0.86,abs(up.y)), k=vz*2.0*uProj.y/uRes.y, n=wisp(wp.xz,k)*fade;   // laid flat over the map: up a cliff it would be stripes
    float g=0.62, mu=dot(normalize(ray),uSunDir.xyz), ph=clamp((1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5)*0.32,0.55,2.2);
    float lit=clamp((c.g-am.g)/max(uSunCol.g*uSunCol.w*max(uSunDir.y,0.08)*0.7,0.01),0.0,1.0);   // is the snow here in the sun?
    // White on white only shows by its shadow, thrown a little way down-sun and blurred on the way.
    float dark=wisp(wp.xz+uSunDir.xz*(0.32/max(uSunDir.y,0.12)),max(k,0.012)*4.0)*fade*(1.0-n)*lit; o=vec4(o.rgb*(1.0-dark)+min(c,am)*dark,1.0-(1.0-o.a)*(1.0-dark));
    float a=n*0.66; vec3 v=uSunCol.rgb*uSunCol.w*ph*lit+am*1.15;
    o=vec4(o.rgb*(1.0-a)+v*a,1.0-(1.0-o.a)*(1.0-a));
  }
  if(o.a<0.003) discard;
}`;

// ---- Simulation -----------------------------------------------------------------------------------
// cover: how many times over the puffs may fill the screen. Beyond that they are drawn at half size, where three times as much costs less.
const QUAL = {
  high: { puffs: 760, grains: 5200, snow: 5200, dust: 1600, rate: 1, cover: 4.2 },
  medium: { puffs: 480, grains: 3000, snow: 3000, dust: 900, rate: 0.62, cover: 2.8 },
  low: { puffs: 250, grains: 1250, snow: 1300, dust: 400, rate: 0.36, cover: 1.7 },
};
const GRAIN = 0, CLUMP = 1, SPARK = 2, BARK = 3, SHARD = 4;
const GW = 96, GH = 64, CELL = 0.45;           // light grid: cells across and along, metres each
const NB = 256;                                // depth buckets for the back-to-front sort
const AIR = [0.72, 0.05, 0.62];                // light air, from down the valley and across
const DRIFT = [-0.515, 0.857];                 // the way spindrift runs; the sastrugi in the snow shader point along it
const ALOFT = [-0.86, 0.51];                   // and higher up, where it tears snow off the summits
const FLAGS = 640, FS = 13;                    // most ridge plumes, numbers kept for each

const SEED = new Uint32Array([1]); // in a typed array so that no draw allocates a number
const rnd = () => (SEED[0] = Math.imul(SEED[0], 1664525) + 1013904223) && SEED[0] * 2.3283064365386963e-10;
const rr = (a, b) => a + (b - a) * rnd();
const sr = (a) => (rnd() + rnd() - 1) * a;     // triangular, centred on 0

// Dense arrays: the living are always 0..n-1, a death moves the last one into the gap.
const KEYS = 'x y z vx vy vz age life r0 r1 a0 rot spin cell flip drag sink long seed gy tau gs gt mass dim den lie top tear spot crowd'.split(' ');
class Puffs {
  constructor(cap) { this.cap = cap; this.n = 0; this.all = KEYS.map((k) => (this[k] = new Float32Array(cap))); }
  kill(i) { const j = --this.n; if (i !== j) for (let k = 0; k < this.all.length; k++) this.all[k][i] = this.all[k][j]; }
  slot() {
    if (this.n < this.cap) return this.n++;
    let best = 0, b = -1; // full: replace whichever of a few is closest to gone
    for (let k = 0; k < 8; k++) { const i = (rnd() * this.cap) | 0, u = this.age[i] / this.life[i]; if (u > b) { b = u; best = i; } }
    return best;
  }
}
class Grains {
  constructor(cap) { this.cap = cap; this.n = 0; this.g = new Float32Array(cap * 8); this.age = new Float32Array(cap); this.life = new Float32Array(cap); this.drag = new Float32Array(cap); this.size = new Float32Array(cap); this.hop = new Uint8Array(cap); }
  kill(i) {
    const j = --this.n; if (i === j) return;
    this.g.copyWithin(i * 8, j * 8, j * 8 + 8); this.age[i] = this.age[j]; this.life[i] = this.life[j]; this.drag[i] = this.drag[j]; this.size[i] = this.size[j]; this.hop[i] = this.hop[j];
  }
  slot() { const i = this.n < this.cap ? this.n++ : (rnd() * this.cap) | 0; this.hop[i] = 0; return i; }
}

// The parts of a run that go through the given kinds of country, [from, to] in metres down it. Neighbours count as one.
const NOWHERE = [];
const stretches = (world, ...names) => {
  const out = []; for (const z of (world.plan && world.plan.zones) || NOWHERE) if (names.includes(z.name)) { const l = out[out.length - 1]; if (l && z.d0 - l[1] < 5) l[1] = z.d1; else out.push([z.d0, z.d1]); }
  return out;
};

const HUG = -9, CREEP = -7; // for `sink`: runs along the ground with the wind, or down it under its own weight
const FULL = 16; // for `top`: how thick a puff may get. All its snow is there while it is still small, so one that flies by itself needs less, or it is an opaque ball with an edge
const OWN = ['lp', 'lv', 'X', 'Z', 'N', 'O', 'acc', 'side', 'plough', 'stream', 'tumble', 'along', 'even', 'started', 'K', 'wave']; // what is particular to whoever is throwing the snow
export class Particles {
  constructor({ quality = 'high' } = {}) {
    const q = this.q = QUAL[quality] || QUAL.high;
    this.floor = { draw: (pass, post) => this.low(pass, post) };
    this.big = Math.pow(q.rate, -0.4); // fewer puffs, so each covers more
    this.billows = new Billows(quality);
    this.prog = {
      puff: new Program('fx-puff', PUFF_VS, PUFF_FS), grain: new Program('fx-grain', GRAIN_VS, GRAIN_FS),
      flake: new Program('fx-flake', FLAKE_VS, FLAKE_FS), ground: new Program('fx-ground', FS_VS, GROUND_FS), lift: new Program('fx-lift', FS_VS, LIFT_FS),
    };
    this.P = new Puffs(q.puffs); this.G = new Grains(q.grains);
    this.inst = new Float32Array((q.puffs + FLAGS) * 16); this.flags = new Float32Array(FLAGS * FS); this.flagN = 0; this.mapped = null; this.air = [1, 1, 1, 1]; this.pBuf = new DynBuffer(this.inst.byteLength); this.gBuf = new DynBuffer(this.G.g.byteLength);
    const f4 = (buffer, loc, stride, offset, size = 4) => ({ loc, size, buffer, stride, offset, div: 1 }), strip = { count: 4, mode: gl.TRIANGLE_STRIP };
    this.pMesh = new Mesh({ attrs: [f4(this.pBuf.b, 0, 64, 0), f4(this.pBuf.b, 1, 64, 16), f4(this.pBuf.b, 2, 64, 32), f4(this.pBuf.b, 3, 64, 48)], count: 8, mode: gl.TRIANGLE_STRIP });
    this.gMesh = new Mesh({ attrs: [f4(this.gBuf.b, 0, 32, 0), f4(this.gBuf.b, 1, 32, 16)], ...strip });
    this.fMesh = new Mesh({ attrs: [], ...strip });
    this.order = new Uint16Array(q.puffs); this.keys = new Uint16Array(q.puffs); this.count = new Uint32Array(NB + 1); this.fill = new Float32Array(NB);
    this.grid = new Float32Array(GW * GH); this.seen = new Float32Array(GW * GH); this.gridPx = new Uint8Array(GW * GH);
    this.gridTex = new Tex({ w: GW, h: GH, ifmt: gl.R8, fmt: gl.RED, type: gl.UNSIGNED_BYTE, data: this.gridPx });
    this.white = new Tex({ w: 1, h: 1, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: new Uint8Array([255, 255, 255, 255]) });
    this.X = [0, 0, -1]; this.Z = [1, 0, 0]; this.N = [0, 1, 0]; this.O = [1, 0, 0]; this.neg = [0, 0, 0]; this.at = [0, 0, 0]; this.lp = [0, 0, 0]; this.lv = [0, 0, 0]; this.sn = [0, 1, 0];
    this.E1 = [0, 0, -1]; this.E2 = [1, 0, 0]; this.C = [0, 0, 0]; this.camV = [0, 0, 0]; this.lastCam = [0, 0, 0]; this.fwd = [0, 0, -1]; this.acc = new Float32Array(56);
    this.ev = new Float32Array(8 * 6); this.evn = 0;
    this.U = { uShadowTex: null, uCourseM: null, uDepth: null, uProj: null, uNoiseTex: null, uCamV: this.camV, uShut: 1 / 150, uTint: [1, 1, 1, 1] }; // uniforms, filled in rather than made anew each frame
    this.uPuff = { uA: null, uB: null, uE1: this.E1, uE2: this.E2, uGlow: 0, uSkyTex: null, uAirTint: this.air, uPx: [1, 1] }; this.uLift = { uSrc: null, uPx: this.uPuff.uPx };
    this.uGround = { uScene: null, uGrid: this.gridTex, uE1: this.E1, uE2: this.E2, uC: this.C, uN: this.sn, uGridK: [1 / (GW * CELL), 1 / (GH * CELL), 0, 0], uVeil: [DRIFT[0], DRIFT[1], 0, 0] };
    this.uSnow = { uFwd: this.fwd, uDrift: [1.1, 0, 0.7], uOff: [0, 0, 0], uFall: [0, 1.2, 0.28, 0], uBox: [22, 0.0062, 0, 0] }; this.uDust = { uFwd: this.fwd, uDrift: [0.35, 0, 0.25], uOff: [0, 0, 0], uFall: [0, 0.12, 0.35, 0], uBox: [15, 0.0026, 1, 0] };
    this.share = 1; this.thin = 1; this.side = 0; this.plough = 0; this.even = 1; this.stream = 0; this.tumble = 0; this.time = 0; this.frame = 0; this.near = 1.3; this.soft = false; this.half = null; this.cover = 0; this.veil = 0; this.started = false; this.shade = 0; this.aloft = false;
    // Where we are: K is the snow underfoot, of its own for everybody (see snows.js), ground the table for this mountain. calm: somebody would rather have less going on.
    this.K = new Snow(); this.ground = null; this.of = null; this.cond = null; this.calm = false; this.wave = 0; this.dazzle = 0; this.wind = [...AIR]; this.fell = 0; this.fallNow = 0; this.dustNow = 0; this.steep = 0; this.gust = 0;
    this.chunks = new Chunks(quality); this.sluff = new Sluff(quality); this.shook = new Int32Array(24).fill(-1); this.shookN = 0; this.nextBough = 0; this.heard = { ice: 0, wet: 0, slide: 0, pan: 0 }; // for the ears, see audio.js
    this.uGrain = { uSnow: [1, 0] }; this.uLit = { uFloodP: new Float32Array(12), uFloodD: new Float32Array(12), uFloodC: new Float32Array(9) };
  }
  // What the player's snow is dyed: [r, g, b] in linear light, 'rainbow', or null for snow as it falls.
  dye(tint) { this.tint = tint || null; }
  dyed() { const t = this.tint, c = this.U.uTint; if (t) { if (t === 'rainbow') c[3] = -1; else { c[0] = t[0]; c[1] = t[1]; c[2] = t[2]; c[3] = 1; } } this.chunks.hill.uTint = c; }
  bake(tex) { this.tex = tex; this.billows.bake(); }
  reset() { this.chunks.reset(); this.sluff.reset(); this.K.fresh = true; this.wave = this.dazzle = 0; this.shook.fill(-1); this.P.n = this.G.n = 0; this.started = false; this.stream = this.tumble = this.plough = 0; this.evn = 0; }

  // Rider and snow are x, y, z metres from where they were, on another mountain perhaps, and whatever is in the air comes along: chain.js.
  shift(world, by) {
    const { P, G: { g, n }, lp, lastCam } = this, { x, y, z } = by;
    for (let i = 0; i < P.n; i++) { P.x[i] += x; P.y[i] += y; P.z[i] += z; P.gy[i] += y; }
    for (let o = 0; o < n * 8; o += 8) { g[o] += x; g[o + 1] += y; g[o + 2] += z; }
    for (const a of [lp, lastCam]) { a[0] += x; a[1] += y; a[2] += z; }
    this.chunks.shift(by); this.sluff.shift(by); this.shook.fill(-1);
    if (world !== this.of) { this.world = this.of = world; this.ground = new Ground(world.plan); }
  }

  connect(bus) {
    const q = (type, f) => (e) => { if (this.evn < 8) { const o = this.evn++ * 6; this.ev[o] = type; f(e, o); } };
    const E = this.ev, off = [
      bus.on('land', q(1, (e, o) => { E[o + 1] = e.impact ?? 4; E[o + 2] = e.air ?? 0.5; })),
      bus.on('crash', q(2, (e, o) => { E[o + 1] = e.impact ?? 8; })),
      bus.on('brush', q(3, (e, o) => { E[o + 1] = e.x; E[o + 2] = e.y; E[o + 3] = e.z; E[o + 4] = (e.strength ?? 0.6) * ((e.what || 'tree') === 'tree' ? 1 : 0.25); })),
      bus.on('takeoff', q(4, (e, o) => { E[o + 1] = e.speed ?? 12; E[o + 2] = e.big ? 1 : 0; })),
      bus.on('pop', q(5, (e, o) => { E[o + 1] = e.power ?? 0.5; })),
      bus.on('plop', q(8, (e, o) => { E[o + 1] = e.how === 'kneel' ? 0.34 : 0.6; E[o + 2] = e.over ? 0.6 : 1; })),
      bus.on('grindStart', q(6, () => {})), bus.on('grindEnd', q(7, () => {})),
      bus.on('respawn', () => this.reset()),
    ];
    return () => off.forEach((f) => f());
  }

  // --- births ---
  // cell: 0-3 billow, 4-5 wisp, 6-7 spray. r0 to r1 is how it spreads over its life.
  puff(cell, x, y, z, vx, vy, vz, r0, r1, life, a, drag = 3, sink = 0.25, long = 0) {
    const P = this.P, i = P.slot(), { thin } = this; if (thin < 1) { a *= thin; r1 *= 0.5 + 0.5 * thin; life *= 0.4 + 0.6 * thin; }
    P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz; P.age[i] = 0; P.life[i] = life; P.r0[i] = r0 * this.big; P.r1[i] = r1 * this.big; P.a0[i] = a;
    P.rot[i] = rnd() * 6.283; P.spin[i] = sr(0.9); P.cell[i] = cell; P.flip[i] = (rnd() < 0.5 ? -1 : 1) * (this.mine ? 2 : 1); P.drag[i] = drag; P.sink[i] = sink; P.long[i] = long; P.seed[i] = rnd() * 40;
    P.gy[i] = y - 0.2; P.lie[i] = 0.16; P.mass[i] = a * r1 * r1 * this.big * this.big; P.top[i] = FULL; P.den[i] = 1; P.crowd[i] = 0; P.spot[i] = -1; P.tau[i] = 0; P.gs[i] = 0; P.gt[i] = 0;
    return i;
  }
  grain(kind, x, y, z, vx, vy, vz, size, life, drag) {
    const G = this.G, i = G.slot(), o = i * 8, g = G.g;
    g[o] = x; g[o + 1] = y; g[o + 2] = z; g[o + 3] = size; g[o + 4] = vx; g[o + 5] = vy; g[o + 6] = vz; g[o + 7] = kind + rnd() * 0.99 + (this.mine && kind < 2 ? 8 : 0);
    G.age[i] = 0; G.life[i] = life; G.drag[i] = drag; G.size[i] = size;
  }
  // Whole number to emit this frame at a steady rate, carrying the remainder.
  due(k, rate, dt) { const a = (this.acc[k] += rate * this.q.rate * this.share * dt), n = Math.floor(a); this.acc[k] = a - n; return n; }

  // One-off effects for the game. vel may be null. kinds: puff, spray, grain, clump, shard, spark, bark, sift (snow falling out of a tree)
  burst(kind, pos, vel, n = 20) {
    const [x, y, z] = pos, vx = vel ? vel[0] : 0, vy = vel ? vel[1] : 0, vz = vel ? vel[2] : 0, k = this.q.rate;
    const m = Math.max(1, Math.round(n * k));
    if (kind === 'puff') for (let i = 0; i < m; i++) this.puff((rnd() * 4) | 0, x + sr(0.3), y + sr(0.2), z + sr(0.3), vx + sr(2), vy + rr(0.2, 1.8), vz + sr(2), 0.2, rr(0.7, 1.5), rr(1, 2.4), rr(2.5, 5));
    else if (kind === 'spray') for (let i = 0; i < m; i++) this.puff(6 + (rnd() * 2 | 0), x + sr(0.2), y, z + sr(0.2), vx + sr(3), vy + rr(1, 4), vz + sr(3), 0.18, rr(0.5, 1.0), rr(0.35, 0.7), 0.85, 2.2, 3, 0.9);
    else if (kind === 'sift') this.sift(x, y, z, vx, vy, vz, n / 20);
    else {
      const t = kind === 'spark' ? SPARK : kind === 'bark' ? BARK : kind === 'clump' ? CLUMP : kind === 'shard' ? SHARD : GRAIN;
      for (let i = 0; i < m; i++) {
        const s = t === SPARK ? rr(0.002, 0.004) : t === GRAIN ? rr(0.003, 0.008) : rr(0.008, 0.028);
        this.grain(t, x + sr(0.1), y + sr(0.1), z + sr(0.1), vx + sr(3), vy + rr(0.3, 3.5), vz + sr(3), s, rr(0.4, 1.2), t === GRAIN ? rr(1.4, 4) : 0.5);
      }
    }
  }
  // The boughs let go of their load: it falls as a curtain, thins to smoke and drifts off. x, z is the trunk; the tree there says
  // how tall and wide the curtain hangs, and a knock only travels so far up.
  // toward, spread: when only one side of the tree lets go.
  sift(x, y, z, vx, vy, vz, k, toward = 0, spread = Math.PI) {
    const at = this.at, W = this.world, T = W && W.trees && W.trees.data; let base = y - 1, tall = 7, wide = 0.17, load = 1;
    if (T) W.treesNear(x, z, 0.6, (i) => { const o = i * 8, v = T[o + 5]; base = T[o + 1]; tall = T[o + 3]; wide = v === 3 ? 0.26 : 0.17; load = v === 4 ? 0.3 : 1; if (!this.shook.includes(i)) this.mark(i); });
    const wet = this.K.wet, dry = 1 - 0.92 * wet;
    const lo = tall * 0.12, hi = Math.min(tall * 0.92, 2.4 + 6.5 * k), n = k * load * Math.min(1, 0.2 + tall / 8) * this.q.rate;
    const from = (up = 1) => { const h = lo + (hi - lo) * rnd() * up, a = toward + (rnd() * 2 - 1) * spread, r = ((tall - h) * wide + 0.15) * rr(0.45, 1.05); at[0] = x + Math.cos(a) * r; at[1] = base + h; at[2] = z + Math.sin(a) * r; };
    // Veils of powder drawn out by the fall, and a little smoke that stays in the air.
    for (let i = 0, c = Math.round((120 * n + 2) * dry); i < c; i++) {
      if (rnd() < 0.24) { from(0.75); this.puff(rnd() < 0.5 ? 4 + (rnd() * 2 | 0) : (rnd() * 4) | 0, at[0], at[1], at[2], vx * 0.12 + sr(0.6), -rr(0.2, 1.0), vz * 0.12 + sr(0.6), rr(0.45, 0.75), rr(1.1, 2.0), rr(2.0, 4.2), rr(0.2, 0.6), 1.8, rr(0.5, 1.2), 0.3); }
      else { from(); this.puff(4 + (rnd() * 2 | 0), at[0], at[1], at[2], vx * 0.10 + sr(0.35), -rr(0.8, 2.8), vz * 0.10 + sr(0.35), rr(0.28, 0.48), rr(0.6, 1.15), rr(1.0, 2.4), rr(0.3, 0.8), 1.6, rr(1.8, 3.2), rr(0.8, 1.6)); }
    }
    for (let i = 0, c = 1000 * n * (1 - 0.6 * wet); i < c; i++) { from(); this.grain(GRAIN, at[0], at[1], at[2], vx * rr(0, 0.3) + sr(0.8), -rr(0, 2.2), vz * rr(0, 0.3) + sr(0.8), rr(0.004, 0.012), rr(1.0, 2.8), rr(1.6, 6)); }
    for (let i = 0, c = 46 * n * (1 + 2 * wet); i < c; i++) { from(); this.grain(CLUMP, at[0], at[1], at[2], vx * 0.15 + sr(0.8), -rr(0.3, 2), vz * 0.15 + sr(0.8), rr(0.014, 0.05), 2, 0.3); }
    if (wet > 0.3) for (let i = 0, c = 9 * n * wet; i < c; i++) { from(); this.chunks.lump(at[0], at[1], at[2], vx * 0.1 + sr(0.6), -rr(0.3, 2), vz * 0.1 + sr(0.6), rr(0.05, 0.13), wet); }
  }

  // A throw of snow: where along the board it leaves (a0 to a1, off to the side), the two velocities to blend, how much of each kind per second.
  throwSnow(R, dt, k, a0, a1, off, dir, fwdK, out, up, puffs, sprays, grains, clumps, size, idx, body = 1) {
    const { K } = this; puffs *= K.puff; sprays *= K.spray; grains *= K.grain; clumps *= K.lump; if (this.calm) { puffs *= 0.6; sprays *= 0.6; }
    this.even = Math.min(1, puffs * k / (3 + 1.5 * Math.hypot(R.vel[0], R.vel[1], R.vel[2]))); // puffs per metre: too few to run together must be faint, or they are balls of cotton wool
    this.fling(0, this.due(idx, puffs * k, dt), R, dt, a0, a1, off, dir, fwdK, out, up, size, idx, body); this.fling(1, this.due(idx + 1, sprays * k, dt), R, dt, a0, a1, off, dir, fwdK, out, up, size, idx, body);
    this.fling(2, this.due(idx + 2, grains * k, dt), R, dt, a0, a1, off, dir, fwdK, out, up, size, idx, body); this.fling(3, this.due(idx + 3, clumps * k, dt), R, dt, a0, a1, off, dir, fwdK, out, up, size, idx, body);
  }
  fling(kind, n, R, dt, a0, a1, off, dir, fwdK, out, up, size, idx, body) {
    const low = kind === 1 ? 0.35 + 0.65 * body : 1; // a sheet of spray hangs on to the board: a light one is short and low, or it floats off as a patch of its own
    const { X, N, lp, along, even, time: t, K } = this, tight = K.tight, j = 1 - 0.85 * tight, { hang, sink, grit, thick } = K; size *= K.size; out *= K.out; up *= K.up; fwdK *= K.fwd; // tight: every grain leaves like the one before, and the fan has an edge
    const P = R.pos, v = R.vel, gust = 0.72 + 0.28 * Math.sin(t * 17.3 + idx) + 0.22 * Math.sin(t * 41.7 + idx * 2.1);
    for (let i = 0; i < n; i++) {
      const f = rnd(), a = (a0 + (a1 - a0) * Math.pow(rnd(), 0.8)) * along, s = off + sr(0.05), back = (1 - f) * dt;
      const g0 = gust * (0.75 + 0.5 * Math.abs(Math.sin(a * 5 + t * 9 + idx))), g = g0 + (1 - g0) * tight * 0.8; // fingers along the edge
      let sp = kind === 1 ? rr(0.72, 1.12) : kind === 0 ? rr(0.22, 0.85) : rr(0.55, 1.45); if (kind) sp += (1.12 - sp) * tight * 0.5; const o = out * g * sp, u = up * g * low * (kind === 0 ? 0.08 + 1.12 * Math.pow(rnd(), 1.15) : rr(0.35, 1.15) * sp), h = fwdK * (kind === 0 ? rr(0.55, 1.0) : rr(0.8, 1.35));
      const vx = v[0] * h + dir[0] * o + N[0] * u + sr(0.5) * j, vy = v[1] * h + dir[1] * o + N[1] * u + sr(0.35) * j, vz = v[2] * h + dir[2] * o + N[2] * u + sr(0.5) * j;
      const x = lp[0] + (P[0] - lp[0]) * f + X[0] * a + dir[0] * s + vx * back, y = lp[1] + (P[1] - lp[1]) * f + X[1] * a + dir[1] * s + N[1] * 0.05 + vy * back, z = lp[2] + (P[2] - lp[2]) * f + X[2] * a + dir[2] * s + vz * back;
      if (kind === 1) this.puff(6 + (rnd() * 2 | 0), x, y, z, vx + sr(1.2) * j, vy + sr(1.0) * j, vz + sr(1.2) * j, rr(0.16, 0.26), rr(0.42, 0.88) * size, rr(0.22, 0.50) * low * (1 + 1.4 * tight), rr(0.78, 0.96), rr(1.3, 2.2), 5, rr(0.35, 1.0) + 0.9 * tight);
      else if (kind === 0) {
        const top = sat((u / (up * g + 0.01) - 0.55) / 0.6), w = rnd() < 0.36 + 0.5 * top + 0.6 * (1 - even), cell = w ? 4 + (rnd() * 2 | 0) : (rnd() * 4) | 0, tx = sr(1.3), ty = sr(0.6), tz = sr(1.3), thin = (1 - 0.62 * top) * body * even, torn = 0.9 * (1 - even);
        // Most of it is the body: thick, close to the board, gone in under a second. The rest is the smoke that stays behind.
        let p; if (rnd() < 0.62) p = this.puff(cell, x, y, z, vx + tx, vy + ty, vz + tz, rr(0.18, 0.32), rr(0.55, 1.10) * size, rr(0.55, 1.15) * (0.5 + 0.5 * hang), rr(8.0, 14.0) * thin * thick, rr(1.9, 3.4), rr(0.4, 1.4) * sink, rr(0.05, 0.4) + torn);
        else p = this.puff(cell, x, y, z, vx + tx, vy + ty, vz + tz, rr(0.18, 0.34), (0.95 + 1.35 * rnd() * rnd()) * size * (w ? 1.2 : 1), rr(1.5, 3.4) * (0.6 + 0.6 * size) * hang, rr(1.8, 3.6) * thin * thick * (0.75 + 0.25 * hang), rr(2.2, 4.0), rr(0.08, 0.38) * sink, rr(0.1, 0.6) + torn);
        this.P.top[p] = 1 + (FULL - 1) * even * even * (1 - top) * (1 - top); // what is thrown highest leaves the others behind
      } else if (kind === 2) { const s2 = rnd(); this.grain(GRAIN, x, y, z, vx + sr(0.8) * j, vy + sr(0.7) * j, vz + sr(0.8) * j, (0.0042 + 0.0095 * s2 * s2 * s2) * grit, rr(0.35, 1.2), rr(1.0, 4.2) * (1.35 - s2 * 0.7) * (1 - 0.45 * tight)); }
      else this.grain(CLUMP, x, y, z, vx + sr(0.7), vy + sr(0.7), vz + sr(0.7), (0.006 + 0.022 * Math.pow(rnd(), 3)) * (1 + 1.1 * K.wet), rr(0.7, 1.6), rr(0.15, 0.5));
    }
  }

  // --- one frame of the ride ---
  update(R, dt, world, view) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1); this.world = world; this.cond = view ? view.cond : null; this.time += dt; this.frame++;
    if (this.of !== world) { this.of = world; this.ground = new Ground(world.plan); this.K.fresh = true; this.reset(); }
    const { X, Z, N, O, lp, lv } = this, P = R.pos, v = R.vel, sp = Math.hypot(v[0], v[1], v[2]);
    const jump = Math.hypot(P[0] - lp[0], P[1] - lp[1], P[2] - lp[2]);
    if (!this.started || jump > 3 + sp * dt * 3) { lp[0] = P[0]; lp[1] = P[1]; lp[2] = P[2]; lv[0] = v[0]; lv[1] = v[1]; lv[2] = v[2]; this.started = true; }
    this.basis(R, sp, dt); this.mine = this.chunks.mine = !!this.tint;
    this.events(R, sp);
    const soft = R.surface === 'powder' ? 0.42 + 0.58 * R.powder : R.surface === 'groomed' ? 0.30 + 0.26 * sat(R.slip * 1.6 - 0.5) : R.surface === 'ice' ? 0.045 : 0;
    if (R.mode === 'ground' || R.mode === 'finish') this.ride(R, sp, dt, soft);
    else if (R.mode === 'grind') this.grind(R, sp, dt, view);
    else if (R.mode === 'crash') this.wreck(R, sp, dt, soft);
    this.aloft = R.mode === 'air'; if (this.stream > 0) { this.stream -= dt; if (this.aloft) this.shed(R, dt); }
    this.mine = this.chunks.mine = false; // what falls off a bough or slides down the gully is white
    this.boughs(R, sp, dt);
    if (R.slide?.on) this.avalanche(R, dt); else this.quake = 0;
    this.sluff.step(dt, world, R); this.tongue(dt); this.chunks.step(dt, world);
    const H = this.heard, { K } = this; H.ice = sat(K.chip / 300); H.wet = K.wet; H.slide = this.sluff.load; H.pan = this.sluff.pan;
    this.weather(R, dt, world, view);
    this.simPuffs(dt); this.simGrains(dt);
    for (let i = 0; i < 3; i++) { lp[i] = P[i]; lv[i] = v[i]; }
  }
  // Snow thrown up by somebody else, once a frame for each. who: what is remembered of them, from `thrower`. share: how much of what the
  // player would throw, less for people further off. thin: below 1 for clouds that would hide whoever made them. Call before update().
  thrower() { return { lp: [0, 0, 0], lv: [0, 0, 0], X: [1, 0, 0], Z: [0, 0, 1], N: [0, 1, 0], O: [0, 0, 1], acc: new Float32Array(56), K: new Snow(), wave: 0, side: 0, plough: 0, stream: 0, tumble: 0, along: 1, even: 1, started: false, mode: '', air: 0 }; }
  swap(who) { for (const k of OWN) { const t = this[k]; this[k] = who[k]; who[k] = t; } }
  also(who, R, dt, view, share, thin = 1) {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.1);
    this.swap(who); this.share = share; this.thin = thin;
    const { lp, lv } = this, P = R.pos, v = R.vel, sp = Math.hypot(v[0], v[1], v[2]), was = who.mode, air = who.air; who.mode = R.mode;
    if (!this.started || Math.hypot(P[0] - lp[0], P[1] - lp[1], P[2] - lp[2]) > 3 + sp * dt * 3) { for (let i = 0; i < 3; i++) { lp[i] = P[i]; lv[i] = v[i]; } this.started = true; this.stream = this.tumble = this.plough = 0; }
    this.basis(R, sp, dt);
    const deep = R.surface === 'powder' ? 0.42 + 0.58 * R.powder : R.surface === 'groomed' ? 0.30 + 0.26 * sat(R.slip * 1.6 - 0.5) : R.surface === 'ice' ? 0.045 : 0;
    if (R.mode === 'crash' && was !== 'crash') { this.tumble = 1; this.ring(R, 1, Math.max(0.5, deep)); }
    else if (R.mode === 'ground' && was === 'air' && air > 0.2) this.ring(R, 0.25 + sat(air / 2.4) * 0.65, Math.min(1, deep * 1.3));
    if (R.mode === 'air') { if (was !== 'air') this.stream = 0.5; who.air += dt; } else who.air = 0;
    if (R.mode === 'ground' || R.mode === 'finish') this.ride(R, sp, dt, deep);
    else if (R.mode === 'grind') this.grind(R, sp, dt, view);
    else if (R.mode === 'crash') this.wreck(R, sp, dt, deep);
    if (this.stream > 0) { this.stream -= dt; if (R.mode === 'air') this.shed(R, dt); }
    for (let i = 0; i < 3; i++) { lp[i] = P[i]; lv[i] = v[i]; }
    this.swap(who); this.share = this.thin = 1;
  }
  // Board axes on the snow, and which side of the board the snow leaves from.
  basis(R, sp, dt) {
    const { X, Z, N, O, lv } = this, q = R.q, n = R.n, v = R.vel;
    N[0] = n[0]; N[1] = n[1]; N[2] = n[2];
    X[0] = 1 - 2 * (q[1] * q[1] + q[2] * q[2]); X[1] = 2 * (q[0] * q[1] + q[2] * q[3]); X[2] = 2 * (q[0] * q[2] - q[1] * q[3]);
    let k = X[0] * N[0] + X[1] * N[1] + X[2] * N[2]; X[0] -= N[0] * k; X[1] -= N[1] * k; X[2] -= N[2] * k;
    k = 1 / (Math.hypot(X[0], X[1], X[2]) || 1); X[0] *= k; X[1] *= k; X[2] *= k;
    Z[0] = X[1] * N[2] - X[2] * N[1]; Z[1] = X[2] * N[0] - X[0] * N[2]; Z[2] = X[0] * N[1] - X[1] * N[0];
    const vz = (v[0] * Z[0] + v[1] * Z[1] + v[2] * Z[2]) / Math.max(sp, 1), vx = (v[0] * X[0] + v[1] * X[1] + v[2] * X[2]) / Math.max(sp, 1);
    this.along = vx < -0.2 ? -1 : 1; // +1 when the nose leads
    // Snow goes the way the base is pushing: with the sideways slide if there is any, else away from the turn.
    const ax = v[0] - lv[0], ay = v[1] - lv[1], az = v[2] - lv[2], turn = (ax * Z[0] + ay * Z[1] + az * Z[2]) / dt;
    const want = clamp(vz * 9, -1.4, 1.4) - clamp(turn * 0.12, -1, 1) - R.edge * 0.35 * this.along;
    this.side += (clamp(want * 3, -1, 1) - this.side) * (1 - Math.exp(-16 * dt));
    const s = this.side < 0 ? -1 : 1; O[0] = Z[0] * s; O[1] = Z[1] * s; O[2] = Z[2] * s;
    const g = this.ground; if (g) g.ease(this.K, R.d ?? -R.pos[2], R.pos[1], R.surface === 'powder' ? smooth(0.3, 0.75, R.powder) : 0, R.surface === 'ice', this.cond, 1 - Math.exp(-3.2 * dt)); // half a second from one kind to the next
  }
  ride(R, sp, dt, soft) {
    if (sp < 1.2) return;
    const { O, Z } = this, pw = R.surface === 'powder' ? R.powder : 0, slip = sat(R.slip), carve = sat(R.carve);
    const hard = Math.min(1.25, carve * 0.85 + slip * 1.05), k = soft * hard * Math.min(1.3, sp / 13), sz = 0.62 + 0.62 * Math.min(1.2, k);
    if (k > 0.012) { // the sheet off the working edge
      const ice = R.surface === 'ice';
      if (ice) { for (let i = this.due(16, 260 * hard, dt); i > 0; i--) this.grain(SHARD, R.pos[0] + sr(0.5), R.pos[1] + 0.03, R.pos[2] + sr(0.5), R.vel[0] * 0.6 + O[0] * rr(1, 5) + sr(1), R.vel[1] * 0.6 + rr(0.3, 2.4), R.vel[2] * 0.6 + O[2] * rr(1, 5) + sr(1), rr(0.003, 0.011), rr(0.3, 0.8), 0.4); }
      const sheet = (u, off, idx, size) => this.throwSnow(R, dt, k * u, 0.58, -0.72, off, O, 0.40 + 0.22 * slip, (1.4 + sp * (0.09 + 0.17 * hard)), (1.1 + sp * (0.09 + 0.19 * hard)) * (0.28 + 0.72 * soft), 150 * (0.35 + 0.65 * soft), 84 * (1.5 - 0.5 * soft), 3600 * (1.7 - 0.7 * soft), 46 * (0.3 + 0.7 * soft), size, idx, ice ? 0.06 : 0.22 + 0.78 * soft);
      if (R.gear !== 'ski') sheet(1, -0.08, 0, sz); else { sheet(0.64, 0.12, 0, sz * 0.94); sheet(0.36, -0.20, 20, sz * 0.8); } // two edges share it, the outside ski more
    }
    this.extra(R, sp, dt, hard, soft, k);
    this.plough *= Math.exp(-3.4 * dt); // a hard landing buries the board: it throws snow to both sides until it has climbed out
    const b = pw * smooth(5, 19, sp) * (1 + 0.5 * this.K.cloud), flat = (1 - pw) * smooth(8, 27, sp), pl = this.plough > 0.06 ? this.plough * Math.min(1.3, sp / 14) : 0;
    if (pl > 0) for (let s = -1; s < 2; s += 2) { const M = this.neg; M[0] = Z[0] * s; M[1] = Z[1] * s; M[2] = Z[2] * s; this.throwSnow(R, dt, pl, 0.7, -0.5, 0.12, M, 0.62, 1.5 + sp * 0.16, 1.4 + sp * 0.17, 95, 70, 2300, 60, 0.85, s < 0 ? 24 : 28); }
    if (b > 0.02) { // deep snow parts around the nose and closes behind the tail
      this.throwSnow(R, dt, b, 0.75, 0.30, 0.10, Z, 0.58, 0.8 + sp * 0.10, 0.9 + sp * 0.095, 38, 64, 900, 12, 0.62, 4, 0.45);
      const M = this.neg; M[0] = -Z[0]; M[1] = -Z[1]; M[2] = -Z[2];
      this.throwSnow(R, dt, b, 0.75, 0.30, 0.10, M, 0.58, 0.8 + sp * 0.10, 0.9 + sp * 0.095, 38, 64, 900, 12, 0.62, 8, 0.45);
      this.throwSnow(R, dt, b * (1 - 0.6 * hard), -0.5, -0.85, 0, O, 0.42, 0.6, 1.2 + sp * 0.13, 58, 50, 1100, 12, 0.80, 12, 0.5);
    }
    // On hard snow a board that runs straight still draws two thin fans out of the surface, and what it draws out says what it runs on.
    if (flat > 0.05) for (let s = -1; s < 2; s += 2) { const M = this.neg; M[0] = Z[0] * s; M[1] = Z[1] * s; M[2] = Z[2] * s; this.throwSnow(R, dt, flat, 0.55, -0.70, 0.10, M, 0.50, 0.5 + sp * 0.07, 0.7 + sp * 0.055, 26, 30, 950, 16, 0.60, s < 0 ? 44 : 48, 0.3); }
  }
  // What else this kind of snow does under a working edge: see the columns of the same names in snows.js.
  extra(R, sp, dt, hard, soft, k) {
    const { K, X, N, O, chunks, share } = this, P = R.pos, v = R.vel, al = this.along, go = smooth(5, 13, sp), work = Math.max(hard * go, 0.16 * smooth(12, 26, sp)); // at speed something comes loose even when you do not turn
    // Splinters go on ahead of you and skip down the hill. Even a flat board on ice shakes a few loose.
    if (K.chip > 1) for (let i = this.due(32, K.chip * work, dt); i > 0; i--) { const a = rr(-0.7, 0.6) * al, h = rr(0.95, 1.55), o = rr(-0.8, 4.0) * hard; this.chip(P[0] + X[0] * a, P[1] + X[1] * a + 0.03, P[2] + X[2] * a, v[0] * h + O[0] * o + sr(1.6), v[1] * h + N[1] * (0.3 + 4 * rnd() * rnd()), v[2] * h + O[2] * o + sr(1.6)); }
    if (share > 0.35 && work > 0.12) {
      const y = P[1] + 0.03, px = P[0] + O[0] * 0.32, pz = P[2] + O[2] * 0.32, slow = this.calm ? 0.5 : 1;
      for (let i = this.due(33, K.slab * work * slow, dt); i > 0; i--) { const f = rr(0.35, 0.72), o = rr(1.6, 4.2), a = sr(0.8), w = 0.09 + 0.24 * rnd() * rnd(); chunks.plate(px + X[0] * a, y, pz + X[2] * a, v[0] * f + O[0] * o, v[1] * f + rr(0.4, 1.7), v[2] * f + O[2] * o, w); }
      for (let i = this.due(34, K.ball * work * slow, dt); i > 0; i--) { const f = rr(0.5, 1.0), o = rr(0.8, 3.8), t = rnd(); chunks.lump(px + sr(0.6), y, pz + sr(0.6), v[0] * f + O[0] * o, v[1] * f + rr(0.8, 3.2), v[2] * f + O[2] * o, (0.026 + 0.070 * t * t * t * t) * (1 + 0.45 * K.wet), K.wet); }
      for (let i = this.due(43, K.chip * 0.16 * work * slow, dt); i > 0; i--) { const f = rr(0.85, 1.4), o = rr(-0.6, 3.6); chunks.shard(px + sr(0.6), y, pz + sr(0.6), v[0] * f + O[0] * o + sr(1), v[1] * f + rr(0.6, 4), v[2] * f + O[2] * o + sr(1), 0.022 + 0.075 * Math.pow(rnd(), 2.4)); }
      // Now and then a whole piece of the wind-packed crust gives way below the edge and goes, in plates that lay side by side.
      this.crack = (this.crack ?? 0) + (share === 1 ? K.slab * work * dt * 0.09 * slow : 0); if (this.crack > 1) { this.crack = 0; this.panel(R); }
    }
    if (share === 1 && K.sluff > 0.05 && work > 0.05) this.sluff.cut(P[0], P[1], P[2], v[0], v[2], O[0], O[2], K.sluff * work * dt * 3.4);
    // A hard turn in deep snow throws a wave that stands up beside the nose, comes over your head, and you are out from under it.
    const heavy = K.cloud * smooth(0.42, 0.95, hard) * smooth(8, 18, sp) * soft * (this.calm ? 0 : 1); this.wave += (heavy - this.wave) * (1 - Math.exp(-(heavy > this.wave ? 9 : 5) * dt));
    if (this.wave > 0.18) { // less than that would be a few lost puffs over your head
      if (share === 1) this.dazzle = Math.max(this.dazzle, 0.55 * this.wave);
      // Many and torn, each with little in it, so they run together into one sheet: a few thick ones would be white balls on a string.
      for (let i = this.due(35, 105 * this.wave, dt); i > 0; i--) { const h = rr(0.80, 1.04), o = rr(-0.4, 2.8), u = rr(4.2, 8.8) * (0.55 + 0.45 * this.wave), a = rr(0.2, 0.8) * al; this.puff(rnd() < 0.75 ? 4 + (rnd() * 2 | 0) : (rnd() * 4) | 0, P[0] + X[0] * a + O[0] * 0.3, P[1] + 0.25, P[2] + X[2] * a + O[2] * 0.3, v[0] * h + O[0] * o + sr(1.2), v[1] * h + u, v[2] * h + O[2] * o + sr(1.2), rr(0.25, 0.45), rr(1.0, 1.9) * K.size, rr(1.2, 2.6) * K.hang * 0.8, rr(2.4, 5.0) * (0.15 + 0.85 * this.wave), rr(1.1, 1.8), rr(0.3, 0.8) * K.sink, rr(0.7, 1.5)); }
      for (let i = this.due(36, 900 * this.wave, dt); i > 0; i--) { const h = rr(0.72, 1.08), o = rr(-0.6, 3.6), u = rr(3.5, 9.5), a = rr(-0.2, 0.8) * al; this.grain(GRAIN, P[0] + X[0] * a, P[1] + 0.2, P[2] + X[2] * a, v[0] * h + O[0] * o + sr(1.4), v[1] * h + u, v[2] * h + O[2] * o + sr(1.4), rr(0.004, 0.012), rr(0.8, 1.9), rr(0.8, 2)); }
    }
    // On a wall the loose snow does not stay: it creeps down in sheets, hugging it.
    const wall = smooth(0.10, 0.34, Math.hypot(N[0], N[2]) - 0.20 + 0.25 * Math.abs(N[0])); if (K.slide > 0.05 && wall > 0.02) for (let i = this.due(37, 46 * K.slide * wall * (0.25 * go + work), dt); i > 0; i--) { const f = rr(0.05, 0.45), a = sr(0.9); this.creep(P[0] + X[0] * a + O[0] * rr(0, 0.5), P[1], P[2] + X[2] * a + O[2] * rr(0, 0.5), v[0] * f + O[0] * rr(0.2, 2), v[2] * f + O[2] * rr(0.2, 2), rr(0.20, 0.32), rr(0.5, 1.1), rr(0.9, 2.2), rr(2.2, 4.4), 0.10, 0.5, rr(0.8, 1.9)); }
  }
  chip(x, y, z, vx, vy, vz) { const { G } = this, i = G.n < G.cap ? G.n : -1; this.grain(SHARD, x, y, z, vx, vy, vz, 0.006 + 0.026 * Math.pow(rnd(), 2.2), rr(1.2, 2.8), rr(0.05, 0.18)); if (i >= 0) G.hop[i] = 12; }
  creep(x, y, z, vx, vz, r0, r1, life, a, lie, drag, long = 0.5) { const P = this.P, i = this.puff(rnd() < 0.7 ? 4 + (rnd() * 2 | 0) : (rnd() * 4) | 0, x, y + lie, z, vx, 0, vz, r0, r1, life, a, drag, CREEP, long); P.lie[i] = lie; P.gy[i] = y; return i; }
  // A panel of wind slab, cracked across. The far plates go first, each pulls the next.
  panel(R) {
    const { O, chunks, world } = this, P = R.pos, v = R.vel, sp = Math.hypot(v[0], v[2]) || 1, fx = v[0] / sp, fz = v[2] / sp, w = rr(0.42, 0.62), n = this.q.rate < 0.5 ? 2 : 3;
    for (let i = 0; i < n + 1; i++) for (let j = 0; j < n; j++) { const a = (i - 0.8) * w * 1.5 + sr(0.12), b = 1.0 + j * w * 1.5 + sr(0.12), x = P[0] + fx * a + O[0] * b, z = P[2] + fz * a + O[2] * b; chunks.plate(x, world.heightAt(x, z) + 0.05, z, v[0] * 0.30 + O[0] * rr(1.2, 2.2), 0.4, v[2] * 0.30 + O[2] * rr(1.2, 2.2), w, (n - 1 - j) * 0.09 + rnd() * 0.05); }
    for (let i = (14 * this.q.rate) | 0; i > 0; i--) { const a = rr(-1, 2), b = rr(0.6, 2.6); this.puff(4 + (rnd() * 2 | 0), P[0] + fx * a + O[0] * b, P[1] + 0.1, P[2] + fz * a + O[2] * b, v[0] * 0.3 + O[0], rr(0.4, 1.8), v[2] * 0.3 + O[2], 0.25, rr(0.6, 1.3), rr(0.6, 1.4), rr(1.6, 3.6), 2, 0.8, 0.6); }
  }
  // An avalanche, as far as it concerns the snow round them: dust below the crack once that has run past and one has seen it, by its own clock, for the ride all but stands still then, and later the
  // blocks that outrun it and come bounding past on both sides, more of them the closer it is. Never straight at them, and never into the lens: chunks.js fades those out.
  avalanche(R, dt) {
    const S = R.slide, W = this.world, was = this.quake || 0, { chunks } = this; this.quake = S.t; if (S.took) return;
    if (S.t < 3.2 && S.t > was) {
      const x0 = W.lineX(S.edge), run = clamp((S.t - 0.8) * 62, 0, 46), n = (S.t - was) * 105 * this.q.rate * smooth(0.8, 1.0, S.t) * smooth(3.2, 1.6, S.t); this.dusty = (this.dusty || 0) + n;
      for (; this.dusty > 1; this.dusty--) { const front = run < 46 && rnd() < 0.6, u = (rnd() < 0.5 ? -1 : 1) * run * (front ? rr(0.85, 1) : Math.sqrt(rnd())), d = S.edge + rr(12, 15 + 13 * sat(S.t / 2)), x = x0 + u, z = -d, y = W.heightAt(x, z) + 0.2; this.puff((rnd() * (rnd() < 0.4 ? 6 : 4)) | 0, x, y, z, sr(3), rr(1.5, 6), -rr(3, 12), rr(0.9, 2.2), rr(3, 6.5) * (0.7 + 0.5 * sat(S.t)), rr(1.2, 2.6), rr(0.9, 2.2), rr(1, 1.8), rr(0, 0.4), rr(0, 0.4)); }
    }
    const near = smooth(48, 9, S.gap) * smooth(5, 9, S.t); if (near <= 0 || R.speed < 2 || W.plan.superpipe && R.pipe?.on) return;
    for (let i = this.due(52, (0.8 + 8 * near * near) * near * (this.calm ? 0.35 : 1) / Math.max(this.q.rate, 0.3), dt); i > 0; i--) {
      const h = Math.hypot(R.vel[0], R.vel[2]) || 1, fx = R.vel[0] / h, fz = R.vel[2] / h, s = rnd() < 0.5 ? -1 : 1, off = s * (3.1 + 9 * Math.pow(rnd(), 1.5)), back = Math.min(rr(6, 11), Math.max(S.gap, 3)), x = R.pos[0] - fx * back - fz * off, z = R.pos[2] - fz * back + fx * off, y = W.heightAt(x, z), t = rnd(), w = 0.13 + 0.42 * t * t * (0.5 + 0.5 * near), v = h * rr(1.12, 1.4) + rr(2, 6), out = s * rr(0.2, 1.6);
      W.normalAt(x, z, this.nn ||= [0, 1, 0]); const vx = fx * v - fz * out, vz = fz * v + fx * out, up = -(vx * this.nn[0] + vz * this.nn[2]) / this.nn[1] + rr(1, 4.5), k = rnd() < 0.4 + w ? chunks.plate(x, y + 0.3, z, vx, up, vz, w * 1.3) : chunks.lump(x, y + 0.3, z, vx, up, vz, w * 0.8); /* what is large is a piece of the slab: a large lump is an egg */ chunks.life[k] = rr(2.2, 3.6); if (chunks.kind[k] === 0) { chunks.h[k] = w * rr(0.4, 0.8); chunks.spin[k] = sr(9); }
      for (let j = 0; j < 2; j++) this.puff(4 + (rnd() * 2 | 0), x, y + 0.2, z, vx * 0.7 + sr(1), chunks.vy[k] * 0.6 + rr(0.3, 1.5), vz * 0.7 + sr(1), 0.25, rr(0.6, 1.2) * (0.6 + w), rr(0.6, 1.3), rr(1.5, 3), 1.6, 0.6, 0.8);
    }
  }
  // What it leaves round them: blocks lying in the snow, and staying there. The same ones every time, for the lens cuts to them more than once.
  rubble(R, world) {
    const { chunks } = this, r = rng(Math.round(Math.abs(R.pos[2]) * 10) + 3), [x0, , z0] = R.pos, n = chunks.low ? 26 : 46, mine = chunks.mine; chunks.mine = false; world.normalAt(x0, z0, this.nn ||= [0, 1, 0]); const h = Math.hypot(this.nn[0], this.nn[2]) || 1, sx = -this.nn[0] / h * smooth(0.02, 0.1, h), sz = -this.nn[2] / h * smooth(0.02, 0.1, h); // up the hill from the board is where they sit
    for (let i = 0; i < n; i++) {
      const close = i < n * 0.28, a = close ? (i / (n * 0.28)) * 6.283 + r.range(-0.35, 0.35) : r() * 6.283, q = close ? r.range(0.52, 1.15) : 1.1 + 11 * r() * r(), x = x0 + sx * 0.55 + Math.cos(a) * q, z = z0 + sz * 0.55 + Math.sin(a) * q, w = close ? 0.06 + 0.2 * r() * r() : r.range(0.1, 0.24) + 0.4 * r() ** 4 * Math.min(1, q / 4);
      const flat = r() < 0.7, k = flat ? chunks.plate(x, 0, z, 0, 0, 0, w * 1.5) : chunks.lump(x, 0, z, 0, 0, 0, w); if (flat) chunks.h[k] = w * r.range(0.35, 0.8); chunks.y[k] = world.heightAt(x, z) + chunks.h[k] * r.range(-0.2, 0.45); chunks.lie(k, world, r());
    }
    chunks.mine = mine;
  }
  // What a landing sends up besides the ring. k: how hard, m: with how much snow, deep: how much of it is powder.
  blast(R, k, m, deep) {
    const { K, X, Z, N, chunks, share } = this, P = R.pos, v = R.vel, q = this.q.rate * share, e = sat((k - 0.55) / 0.8), slow = this.calm ? 0.4 : 1;
    if (share > 0.35) {
      for (let i = Math.round(K.slab * k * 1.5 * slow); i > 0; i--) { const a = rnd() * 6.283, c = Math.cos(a), s = Math.sin(a), o = rr(1.5, 4.5) * (0.5 + k), h = rr(0.35, 0.8); chunks.plate(P[0] + c * 0.7, P[1] + 0.05, P[2] + s * 0.7, v[0] * h + c * o, rr(0.5, 2.0) * k, v[2] * h + s * o, 0.09 + 0.27 * rnd() * rnd()); }
      for (let i = Math.round(K.ball * k * 1.3 * slow); i > 0; i--) { const a = rnd() * 6.283, c = Math.cos(a), s = Math.sin(a), o = rr(1.5, 5) * (0.5 + 0.6 * k), h = rr(0.45, 1), t = rnd(); chunks.lump(P[0] + c * 0.4, P[1] + 0.08, P[2] + s * 0.4, v[0] * h + c * o, v[1] * h + rr(1.5, 5.5) * Math.min(1.3, k), v[2] * h + s * o, (0.03 + 0.09 * t * t) * (1 + 0.4 * K.wet), K.wet); }
      for (let i = Math.round(K.chip * 0.03 * k * slow); i > 0; i--) { const a = rnd() * 6.283, o = rr(1, 6) * (0.5 + 0.6 * k), h = rr(0.7, 1.25); chunks.shard(P[0], P[1] + 0.06, P[2], v[0] * h + Math.cos(a) * o, v[1] * h + rr(1, 4) * Math.min(1.3, k), v[2] * h + Math.sin(a) * o, 0.025 + 0.09 * Math.pow(rnd(), 2)); }
    }
    if (K.chip > 1) for (let i = (K.chip * 0.45 * k * q) | 0; i > 0; i--) { const a = rnd() * 6.283, o = rr(1, 7) * k, h = rr(0.8, 1.25); this.chip(P[0], P[1] + 0.05, P[2], v[0] * h + Math.cos(a) * o, v[1] * h + rr(0.8, 5) * k, v[2] * h + Math.sin(a) * o); }
    if (share === 1 && K.sluff > 0.05) for (let i = Math.round(5 * k * K.sluff); i > 0; i--) { const s = i & 1 ? 1 : -1; this.sluff.cut(P[0] + sr(1.5), P[1], P[2] + sr(1.5), v[0], v[2], Z[0] * s, Z[2] * s, 0.5 * k); }
    const boom = e * Math.max(deep * sat(K.puff), K.chop) * slow; if (boom < 0.06) return;
    // The big ones: a crown that goes up with you, and a tower that stays where you came down.
    if (share === 1) this.dazzle = Math.max(this.dazzle, boom);
    for (let i = Math.round(46 * boom * q); i > 0; i--) { const a = rnd() * 6.283, c = Math.cos(a), s = Math.sin(a), o = rr(1.5, 6.5), h = rr(0.62, 0.95), up = rr(3.5, 10), rx = X[0] * c + Z[0] * s, rz = X[2] * c + Z[2] * s; this.P.top[this.puff((rnd() * (rnd() < 0.3 ? 6 : 4)) | 0, P[0] + rx * 0.6, P[1] + 0.2, P[2] + rz * 0.6, v[0] * h + rx * o, Math.max(-2, v[1] * h) + N[1] * up * K.rise * (0.6 + 0.5 * boom), v[2] * h + rz * o, rr(0.3, 0.5), rr(1.2, 2.6) * (0.7 + 0.4 * boom), rr(1.4, 3.4) * (0.6 + 0.4 * K.hang), rr(3.5, 7), rr(1.2, 2.2), rr(0.4, 1.0) * K.sink, rr(0, 0.5))] = FULL - (FULL - 1) * smooth(5, 8.5, up); } // what flies highest flies alone
    for (let i = Math.round(26 * boom * q); i > 0; i--) { const a = rnd() * 6.283, h = rr(0.05, 0.42), o = rr(0.4, 3.2); this.puff((rnd() * 4) | 0, P[0] + Math.cos(a) * 0.5, P[1] + 0.2, P[2] + Math.sin(a) * 0.5, v[0] * h + Math.cos(a) * o, rr(1.5, 8.5) * K.rise, v[2] * h + Math.sin(a) * o, rr(0.4, 0.6), rr(1.7, 3.2), rr(2.6, 5) * (0.6 + 0.4 * K.hang), rr(3, 6), rr(1.6, 2.6), rr(0.2, 0.6) * K.sink); }
    for (let i = (900 * boom * q) | 0; i > 0; i--) { const a = rnd() * 6.283, o = rr(1, 8), h = rr(0.5, 1.05); this.grain(rnd() < 0.05 ? CLUMP : GRAIN, P[0], P[1] + 0.2, P[2], v[0] * h + Math.cos(a) * o, rr(3, 12) * (0.5 + 0.5 * boom), v[2] * h + Math.sin(a) * o, rr(0.004, 0.014), rr(0.9, 2.2), rr(0.6, 2)); }
  }
  // The slide that runs beside you (sluff.js): a low boiling front, the smoke it raises, and lumps carried along.
  tongue(dt) {
    const S = this.sluff, n = S.n; if (!n) return; let M = 0; for (let i = 0; i < n; i++) M += S.m[i]; const slow = this.calm ? 0.6 : 1;
    // It keeps pace with the lens, a few metres to the side of it, and there are only two or three puffs to a metre: each must be a torn veil, or it hangs there like a stain. Where they lie over each other it is thick.
    for (let i = this.due(38, Math.min(170, 60 * M) * slow, dt); i > 0; i--) { const j = S.any(rnd()), m = S.m[j], w = 0.5 + 0.9 * m; this.P.top[this.creep(S.x[j] + sr(w), S.y[j], S.z[j] + sr(w), S.vx[j] * rr(0.75, 1.12), S.vz[j] * rr(0.75, 1.12), rr(0.35, 0.55), rr(0.9, 1.8) * (0.55 + 0.6 * m), rr(0.6, 1.5), rr(5.5, 10), rr(0.18, 0.6) * (0.5 + 0.7 * m), 0.35, rr(0.1, 0.6))] = rr(0.9, 1.8); }
    for (let i = this.due(39, Math.min(100, 30 * M) * slow, dt); i > 0; i--) { const j = S.any(rnd()), m = S.m[j], h = rr(0.6, 1); this.P.top[this.puff(rnd() < 0.7 ? 4 + (rnd() * 2 | 0) : (rnd() * 4) | 0, S.x[j] + sr(0.7), S.y[j] + 0.4, S.z[j] + sr(0.7), S.vx[j] * h, rr(0.6, 2.8) * (0.4 + 0.7 * m), S.vz[j] * h, 0.4, rr(1.0, 2.2) * (0.5 + 0.6 * m), rr(1.2, 2.8), rr(1.5, 3.2), rr(1.4, 2.4), rr(0.3, 0.8), rr(0.5, 1.3))] = rr(0.5, 0.9); }
    for (let i = this.due(40, 620 * Math.min(3, M) * slow, dt); i > 0; i--) { const j = S.any(rnd()), h = rr(0.8, 1.3); this.grain(rnd() < 0.10 ? CLUMP : GRAIN, S.x[j] + sr(0.9), S.y[j] + rr(0.1, 0.5), S.z[j] + sr(0.9), S.vx[j] * h + sr(1.2), rr(0.4, 3.4), S.vz[j] * h + sr(1.2), rr(0.004, 0.014), rr(0.4, 1.1), rr(0.6, 2)); }
    for (let i = this.due(41, 11 * Math.min(3, M) * slow, dt); i > 0; i--) { const j = S.any(rnd()), h = rr(0.85, 1.25), t = rnd(); this.chunks.lump(S.x[j] + sr(0.8), S.y[j] + 0.1, S.z[j] + sr(0.8), S.vx[j] * h, rr(0.2, 1.8), S.vz[j] * h, 0.03 + 0.09 * t * t * t); }
  }
  // Snow on the branches. Go by within reach and that side lets go; in the woods a tree further on, never in your way, gives up its load by itself.
  boughs(R, sp, dt) {
    const { K, world: W, shook } = this, T = W.trees && W.trees.data; if (!T || K.bough < 0.05 || sp < 4) return; const P = R.pos, v = R.vel, fx = v[0] / sp, fz = v[2] / sp;
    this.nextBough -= dt; const look = this.nextBough <= 0 && K.bough > 0.75 && R.mode !== 'crash'; if (!look && this.frame % 3) return;
    const hold = this.heed || (this.heed = { i: -1, d: 0, far: false, side: 0, call: (i, q) => { const h = this.heed; if (this.shook.includes(i)) return; const o = i * 8, D = this.world.trees.data, dx = D[o] - this.lp[0], dz = D[o + 2] - this.lp[2], V = this.lv, s = Math.hypot(V[0], V[2]) || 1, off = Math.abs(-dx * V[2] + dz * V[0]) / s; if (h.far ? off > 2.8 && off < 9.5 && rnd() < 0.5 : q < h.d) { h.i = i; h.d = q; h.side = off; } } });
    hold.far = false; hold.i = -1; hold.d = 1e9; W.treesNear(P[0] + fx * 0.6, P[2] + fz * 0.6, 3.3, hold.call);
    if (hold.i >= 0) { const o = hold.i * 8, d = Math.sqrt(hold.d), k = (0.42 - 0.10 * d) * K.bough * smooth(4, 14, sp); if (k > 0.05) { this.mark(hold.i); this.sift(T[o], T[o + 1] + 1, T[o + 2], v[0] * 0.6, v[1], v[2] * 0.6, k, Math.atan2(P[2] - T[o + 2], P[0] - T[o]), 1.5); } }
    if (!look) return; const far = 11 + sp * 0.75 + 7 * rnd(); this.nextBough = rr(0.35, 1.1) / (this.calm ? 0.4 : 1);
    hold.far = true; hold.i = -1; W.treesNear(P[0] + fx * far, P[2] + fz * far, 9.5, hold.call); if (hold.i >= 0) { const o = hold.i * 8; this.mark(hold.i); this.sift(T[o], T[o + 1] + 2, T[o + 2], 0, 0, 0, rr(0.38, 0.75) * K.bough); }
  }
  mark(i) { this.shook[this.shookN = (this.shookN + 1) % this.shook.length] = i; }
  events(R, sp) {
    const E = this.ev;
    for (let j = 0; j < this.evn; j++) {
      const o = j * 6, a = E[o + 1], b = E[o + 2];
      const soft = R.surface === 'powder' ? 0.5 + 0.5 * R.powder : R.surface === 'ice' ? 0.2 : R.surface === 'groomed' ? 0.55 : 0.1;
      if (E[o] === 1) this.ring(R, sat(a / 11) * 0.75 + sat(b / 2.4) * 0.65, soft);
      else if (E[o] === 2) { this.tumble = 1; this.ring(R, 0.6 + sat(a / 18) * 0.8, Math.max(0.5, soft)); }
      else if (E[o] === 3) this.sift(a, b, E[o + 3], R.vel[0], R.vel[1], R.vel[2], 0.3 + 0.9 * E[o + 4]);
      else if (E[o] === 4) this.stream = 0.45 + 0.25 * b;
      else if (E[o] === 5 && soft > 0.15) this.ring(R, 0.16 + 0.16 * a, soft * 0.8, 0.3); // a pop leaves a scuff, not a cloud
      else if (E[o] === 8) this.plop(R, a, b * (0.35 + 0.65 * soft));
    }
    this.evn = 0;
  }
  // Somebody sits down: a little snow jumps out from under them, `far` metres up the hill from the board.
  plop(R, far, k) {
    const { N } = this, P = R.pos, l = Math.hypot(N[0], N[2]) || 1, ux = -N[0] / l * far, uz = -N[2] / l * far, x = P[0] + ux * N[1], z = P[2] + uz * N[1], y = (R.groundY ?? P[1]) + l * far + 0.05, q = this.q.rate;
    for (let i = (26 * k * q) | 0; i > 0; i--) { const a = rnd() * 6.283, c = Math.cos(a), s = Math.sin(a), f = rr(0.5, 1.6); this.puff(i % 3 ? 6 + (rnd() * 2 | 0) : 4 + (rnd() * 2 | 0), x + c * 0.26, y, z + s * 0.26, c * f, rr(0.4, 1.7), s * f, 0.10, rr(0.25, 0.55), rr(0.35, 0.9), rr(0.5, 0.95), 2.4, 3.2, rr(0.2, 0.7)); }
    for (let i = (260 * k * q) | 0; i > 0; i--) { const a = rnd() * 6.283, c = Math.cos(a), s = Math.sin(a), f = rr(0.4, 2.4), t = rnd(); this.grain(rnd() < 0.08 ? CLUMP : GRAIN, x + c * 0.24, y, z + s * 0.24, c * f, rr(0.6, 2.6), s * f, 0.003 + 0.007 * t * t, rr(0.4, 1.0), rr(0.8, 2.5)); }
  }
  // Snow driven out in a ring from under the board and forward with it.
  ring(R, k, soft, thick = 1) {
    if (k < 0.04) return;
    const { X, Z, N, K } = this, P = R.pos, v = R.vel, q = this.q.rate * this.share * (this.calm ? 0.55 : 1), big = thick === 1; if (big) k *= K.land;
    const m = k * soft, deep = thick < 1 ? 1 : Math.max(sat(soft * 2 - 1) * sat(K.puff * 1.6), K.chop), rise = big ? K.rise : 1, smoke = sat(K.puff * 1.8), hang = 0.5 + 0.5 * K.hang;
    const many = 1 + Math.hypot(v[0], v[1], v[2]) * 0.022, body = (0.28 + 0.72 * deep) / Math.sqrt(many), flat = 0.35 + 0.65 * deep, dense = big ? deep * deep : 0; // speed strews the cloud down the slope, and on a groomed run it is only a gauze: low and faint, or the few pieces of spray there are hang about your head
    const out = (kind, n) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * 6.283, c = Math.cos(a), s = Math.sin(a), rx = X[0] * c * 1.35 + Z[0] * s, ry = X[1] * c * 1.35 + Z[1] * s, rz = X[2] * c * 1.35 + Z[2] * s, f = rr(0.25, 1), e = kind === 0 ? 0.62 : 1;
        const o = (1.8 + 5.4 * k) * f * e, u = rise * (0.8 + 6.4 * k) * rr(0.10, 1) * (1.25 - 0.6 * f) * (kind === 0 ? 0.8 : kind === 1 ? flat : 1), h = rr(0.45, 1.0) * (0.5 + 0.5 * thick) * (kind === 0 ? 0.7 + 0.3 * deep : 1);
        const vx = v[0] * h + rx * o + N[0] * u + sr(0.6), vy = v[1] * h + ry * o + N[1] * u, vz = v[2] * h + rz * o + N[2] * u + sr(0.6), d = 0.28 + 0.25 * rnd();
        const x = P[0] + rx * d, y = P[1] + ry * d + 0.06, z = P[2] + rz * d;
        if (kind === 0) this.P.top[this.puff(rnd() < 1 - 0.8 * thick * deep ? 4 + (rnd() * 2 | 0) : (rnd() * 4) | 0, x, y, z, vx, vy, vz, rr(0.2, 0.4), rr(0.8, 1.7) * (0.45 + 0.75 * m) * (0.6 + 0.4 * K.size), rr(0.9, 3.2) * (0.6 + 0.5 * k) * hang, rr(2.8, 7.6) * thick * body, rr(1.0, 2.6) * (2 - deep), rr(0.3, 0.9), rr(0, 0.4) + (1 - deep) * rr(0.4, 1.1))] = 1 + (FULL - 1) * dense;
        else if (kind === 1) this.puff(6 + (rnd() * 2 | 0), x, y, z, vx, vy, vz, rr(0.16, 0.3), rr(0.6, 1.25) * (0.55 + 0.6 * m), rr(0.35, 0.85), rr(0.75, 0.95) * flat, rr(1.4, 2.4), 5, rr(0.7, 1.2));
        else if (kind === 2) { const s2 = rnd(); this.grain(GRAIN, x, y, z, vx + sr(1), vy + sr(1), vz + sr(1), (0.003 + 0.0065 * s2 * s2) * K.grit, rr(0.6, 1.7), rr(0.9, 4)); }
        else this.grain(CLUMP, x, y, z, vx, vy + rr(0, 1.5), vz, (0.008 + 0.04 * Math.pow(rnd(), 2.4)) * (1 + 0.5 * K.wet), rr(0.8, 1.8), rr(0.1, 0.4));
      }
    };
    out(0, 74 * m * q * many * smoke); out(1, 64 * m * q * (0.6 + 0.4 * K.spray)); out(2, 1700 * m * q * (0.5 + 0.5 * K.grain)); out(3, 120 * m * q * (0.6 + 0.4 * K.lump)); if (big) this.blast(R, k, m, deep);
    if (thick === 1) this.plough = Math.max(this.plough, m * (0.1 + 0.9 * deep));
  }
  // Airborne: loose snow streams off the base and the tail in a banner that tears away.
  shed(R, dt) {
    const { X } = this, P = R.pos, v = R.vel, k = sat(this.stream * 2.2), al = this.along;
    for (let i = this.due(17, 1900 * k, dt); i > 0; i--) { const a = rr(-0.8, 0.6) * al, h = 1 - 0.42 * rnd() * rnd() - 0.03, f = rnd() * dt; this.grain(rnd() < 0.04 ? CLUMP : GRAIN, P[0] - v[0] * f + X[0] * a, P[1] - v[1] * f + X[1] * a - 0.03, P[2] - v[2] * f + X[2] * a, v[0] * h + sr(0.9), v[1] * h - rr(0.1, 1.6), v[2] * h + sr(0.9), rr(0.004, 0.012), rr(0.5, 1.3), rr(0.8, 3.2)); }
    for (let i = this.due(18, 95 * k, dt); i > 0; i--) { const a = rr(-0.85, 0.3) * al, h = rr(0.74, 0.97), f = rnd() * dt; this.puff(4 + (rnd() * 2 | 0), P[0] - v[0] * f + X[0] * a, P[1] - v[1] * f + X[1] * a - 0.06, P[2] - v[2] * f + X[2] * a, v[0] * h + sr(0.4), v[1] * h - rr(0.4, 1.8), v[2] * h + sr(0.4), 0.10, rr(0.26, 0.55), rr(0.25, 0.65), rr(1.2, 2.6), rr(1.2, 2.4), 1.2, rr(0.5, 1.3)); }
  }
  wreck(R, sp, dt, soft) {
    this.tumble = Math.max(0, this.tumble - dt * 0.45);
    const k = Math.min(1.2, sp / 9) * (0.35 + 0.65 * this.tumble) * Math.max(soft, 0.4); if (k < 0.03) return;
    const thump = 0.55 + 0.75 * Math.max(0, Math.sin(this.time * 11)); // limbs hit the snow in turn
    this.throwSnow(R, dt, k * thump, 0.8, -0.8, 0.1, this.O, 0.52, 3.2, 3.4, 60, 46, 1500, 120, 0.95, 0);
    const M = this.neg; M[0] = -this.O[0]; M[1] = -this.O[1]; M[2] = -this.O[2];
    this.throwSnow(R, dt, k * thump, 0.8, -0.8, 0.1, M, 0.45, 2.6, 3.8, 42, 34, 1100, 80, 0.95, 4);
  }
  // A point rubbed off somewhere along the contact during this frame.
  rub(R, dt) { const { at, X } = this, P = R.pos, v = R.vel, a = rr(-0.45, 0.45), f = rnd() * dt; at[0] = P[0] - v[0] * f + X[0] * a; at[1] = P[1] - v[1] * f + X[1] * a + 0.01; at[2] = P[2] - v[2] * f + X[2] * a; }
  grind(R, sp, dt, view) {
    const { Z, at } = this, v = R.vel, night = view && view.cond ? view.cond.night : 0; let n;
    if (R.surface === 'wood' || (R.grind && R.grind.kind === 'log')) { // bark, and the snow that lay on the log
      for (n = this.due(20, 210 * Math.min(1.4, sp / 10), dt); n > 0; n--) { this.rub(R, dt); this.grain(BARK, at[0], at[1], at[2], v[0] * rr(0.3, 0.8) + sr(2), v[1] * 0.6 + rr(0.4, 3), v[2] * rr(0.3, 0.8) + sr(2), rr(0.009, 0.030), rr(0.5, 1.2), 0.5); }
      for (n = this.due(21, 60, dt); n > 0; n--) { this.rub(R, dt); this.puff((rnd() * 4) | 0, at[0], at[1], at[2], v[0] * 0.45 + sr(1), rr(0.2, 1.3), v[2] * 0.45 + sr(1), 0.10, rr(0.35, 0.75), rr(0.5, 1.4), 1.6); }
      for (n = this.due(22, 1500, dt); n > 0; n--) { this.rub(R, dt); this.grain(GRAIN, at[0], at[1], at[2], v[0] * rr(0.3, 0.8) + sr(2), v[1] * 0.5 + rr(0, 2), v[2] * rr(0.3, 0.8) + sr(2), rr(0.003, 0.008), rr(0.4, 1), rr(1.5, 4)); }
    } else { // steel edges throw sparks: always at night, by day only when both of them run fast along the rail
      const hot = (night ? 1 : R.grind && R.grind.style === '50-50' && sp > 11 ? 0.55 : 0.12) * smooth(4, 14, sp);
      for (n = this.due(20, 900 * hot, dt); n > 0; n--) { this.rub(R, dt); this.grain(SPARK, at[0], at[1], at[2], v[0] * rr(0.45, 0.95) + sr(1.6) + Z[0] * sr(1.5), v[1] * 0.7 + rr(-0.6, 2.4), v[2] * rr(0.45, 0.95) + sr(1.6) + Z[2] * sr(1.5), rr(0.0034, 0.0062), rr(0.12, 0.55), 0.8); }
      for (n = this.due(21, 14, dt); n > 0; n--) { this.rub(R, dt); this.puff(4 + (rnd() * 2 | 0), at[0], at[1], at[2], v[0] * 0.55 + sr(0.8), v[1] * 0.5 + rr(0, 0.6), v[2] * 0.55 + sr(0.8), 0.08, rr(0.25, 0.5), rr(0.4, 0.9), 0.8); }
      for (n = this.due(22, 420, dt); n > 0; n--) { this.rub(R, dt); this.grain(GRAIN, at[0], at[1], at[2], v[0] * 0.8 + sr(0.8), v[1] * 0.8 - rr(0, 0.8), v[2] * 0.8 + sr(0.8), rr(0.003, 0.007), rr(0.3, 0.8), rr(1.5, 4)); }
    }
  }
  // Where snow flies off the skyline: the great summits all round, and the crests that wall in the top of the run.
  survey(world, view) { this.hoist(atOnce(this.surveying(world, view.terrain && view.terrain.region))); }
  hoist({ world, flags, n }) { this.mapped = world; this.flags = flags; this.flagN = n; }
  *surveying(world, reg) {
    let many = 0; const B = new Float32Array(FLAGS * FS), keep = this.q.rate < 0.5 ? 0.5 : 1;
    const add = (x, y, z, L, r0, r1, rise, speed, a, den, wx = ALOFT[0], wz = ALOFT[1], at = rnd()) => { if (many >= FLAGS) return; const o = many++ * FS; B[o] = x; B[o + 1] = y; B[o + 2] = z; B[o + 3] = L; B[o + 4] = r0; B[o + 5] = r1; B[o + 6] = rise; B[o + 7] = speed / L; B[o + 8] = a; B[o + 9] = at; B[o + 10] = wx; B[o + 11] = wz; B[o + 12] = den; };
    if (reg) {
      const { H, w, h, cell } = reg, s = Math.max(1, Math.round(110 / cell)), tops = [];
      for (let k = 2 * s; k < h - 2 * s; k += s, yield 0) for (let i = 2 * s; i < w - 2 * s; i += s) {
        const y = H[k * w + i]; if (y < 1300) continue;
        let top = true; for (let b = -2; b <= 2 && top; b++) for (let a = -2; a <= 2; a++) if (H[(k + b * s) * w + i + a * s] > y) { top = false; break; }
        if (!top) continue;
        let m = k * w + i; for (let b = -s; b <= s; b++) for (let a = -s; a <= s; a++) { const j = (k + b) * w + i + a; if (H[j] > H[m]) m = j; }
        tops.push([reg.x0 + (m % w) * cell, H[m], reg.z0 - ((m / w) | 0) * cell]);
      }
      tops.sort((a, b) => b[1] - a[1]);
      // One banner to a summit: its pieces follow each other at even distances, each well into the next, or it falls apart into dashes.
      for (const [x, y, z] of tops.slice(0, 13)) for (let i = 0, n = keep < 1 ? 9 : 14, k = rr(0.7, 1.25), L = 1250 * k, up = rr(-60, 90); i < n; i++) add(x + sr(16), y - rr(6, 30), z + sr(16), L, 20, rr(120, 190) * k, up + sr(35), 30, rr(0.26, 0.40) * 14 / n, 11, ALOFT[0], ALOFT[1], (i + rr(0, 0.6)) / n);
    }
    // Snow streaming off the skyline beside the run and behind the gate, down to where the trees begin. The slopes are rounded, so the
    // skyline is found the way a rider sees it: from points down the middle of the run, out along lines of sight.
    const { cx, at: read } = world.plan, edge = []; let all = 0;
    for (const [a, b] of stretches(world, 'Summit bowl', 'The gully', 'Boulder field', 'Couloir')) for (let d = Math.max(0, a); d < b; d += 60, yield 0.5) {
      const ex = read(cx, d), ey = world.heightAt(ex, -d) + 2.5;
      for (let q = -2.95; q < 3; q += 0.19) {
        if (Math.abs(q) < 0.3 || (Math.abs(q) > 2 && d > 320)) continue;
        const vx = Math.sin(q), vz = -Math.cos(q); let best = -1e9, at = 0;
        for (let u = 30; u < 520; u += 10) { const k = (world.heightAt(ex + vx * u, vz * u - d) - ey) / u; if (k > best) { best = k; at = u; } }
        if (at > 500) continue; // nothing but slope as far as the eye goes
        const x = ex + vx * at, z = vz * at - d; if (edge.some((e) => (e[0] - x) ** 2 + (e[1] - z) ** 2 < 420)) continue;
        // It blows across the view more than along it: coming straight at you a banner is a ball. What it does move away it has to
        // climb faster than the line of sight, or the hill hides it.
        const along = ALOFT[0] * vx + ALOFT[1] * vz, wx = ALOFT[0] - vx * along * 0.75, wz = ALOFT[1] - vz * along * 0.75, l = Math.hypot(wx, wz);
        // Banners stand where the wind finds an edge, with quiet stretches between.
        const some = Math.max(0, 0.3 + 0.8 * Math.sin(x * 0.021 + z * 0.013) + 0.5 * Math.sin(z * 0.047 - x * 0.031)); all += some;
        edge.push([x, z, wx / l, wz / l, Math.max(0, best * (wx * vx + wz * vz) / l), some]);
      }
    }
    const each = Math.min(5, (FLAGS - many) / all) * keep; // veils laid over each other, low on the crest
    for (const [x, z, wx, wz, up, some] of edge) for (let i = 0, n = some * each - 0.5, k = rr(0.8, 1.3); i < n; i++) { const L = rr(45, 95) * k; add(x + sr(5), world.heightAt(x, z) - 0.8, z + sr(5), L, 2.4, rr(9, 17) * k, L * (up + rr(0.01, 0.11)), rr(9, 14), rr(0.34, 0.6), 2.2, wx, wz); }
    return { world, flags: B, n: many };
  }
  // The wind over open ground: scarves of snow running low, grains racing between them, and every so often a gust that lifts the lot. It does not wait for a rider.
  weather(R, dt, world, view) {
    if (this.mapped !== world && view) this.survey(world, view);
    const { K, time: t } = this, slow = this.calm ? 0.35 : 1, blow = K.drift * slow, cam = view && view.cam ? view.cam.pos : R.pos; this.dazzle = Math.max(0, this.dazzle - dt * 2.4);
    this.gust = smooth(0.35, 1.25, Math.sin(t * 0.47) + 0.6 * Math.sin(t * 1.13 + 1.7)) * slow;
    const W = this.wind, hard = smooth(3, 12, K.wind) * (2.2 + 3.2 * this.gust) * slow; for (let i = 0; i < 3; i++) W[i] = AIR[i] * K.breeze; W[0] += DRIFT[0] * hard; W[2] += DRIFT[1] * hard;
    this.veil = blow * (0.6 + 0.2 * Math.sin(t * 0.31) * Math.sin(t * 0.83) + 0.75 * this.gust);
    if (blow < 0.02) return;
    const f = view && view.fwd ? view.fwd : this.X, l = Math.hypot(f[0], f[2]) || 1, fx = f[0] / l, fz = f[2] / l, up = blow * (0.6 + 1.3 * this.gust);
    for (let i = this.due(19, 40 * up, dt); i > 0; i--) {
      const a = rr(4, 34), b = sr(20), x = cam[0] + fx * a - fz * b - DRIFT[0] * 7, z = cam[2] + fz * a + fx * b - DRIFT[1] * 7, y = world.heightAt(x, z);
      const s = rr(7, 12) * (1 + 0.5 * this.gust), j = this.puff(4 + (rnd() * 2 | 0), x, y + rr(0.05, 0.3), z, DRIFT[0] * s, 0, DRIFT[1] * s, rr(0.3, 0.5), rr(0.7, 1.3), rr(1.1, 2.2), rr(2.2, 4.5), 0.02, 0, rr(1.4, 2.6));
      this.P.sink[j] = HUG; if (rnd() < 0.25 + 0.6 * this.gust) { this.P.lie[j] = rr(0.4, 2.2); this.P.r1[j] *= 2.3; }
    }
    for (let i = this.due(42, 1500 * up, dt); i > 0; i--) { // low, and very fast
      const a = rr(1.5, 26), b = sr(15), x = cam[0] + fx * a - fz * b - DRIFT[0] * 5, z = cam[2] + fz * a + fx * b - DRIFT[1] * 5, h = rnd(), s = rr(9, 16); this.grain(GRAIN, x, world.heightAt(x, z) + 0.04 + 0.9 * h * h * h, z, DRIFT[0] * s + sr(1), rr(0.6, 2.2), DRIFT[1] * s + sr(1), rr(0.003, 0.007), rr(0.3, 0.8), 0.3);
    }
  }

  simPuffs(dt) {
    const { P, world, time: t, wind: WIND } = this, { x, y, z, vx, vy, vz, age, life, rot, spin, drag, sink, seed: sd, gy, r0, r1 } = P, f = this.frame;
    for (let i = 0; i < P.n; i++) {
      age[i] += dt; if (age[i] >= life[i]) { P.kill(i--); continue; }
      if (sink[i] === CREEP) { // a sheet of snow on its way down a wall, or the body of a slide
        if ((i + f) % 4 === 0) { const n = world.normalAt(x[i], z[i], this.neg), a = 9.8 * n[1] * dt * 4, c = Math.max(0, 1 - drag[i] * dt * 4); vx[i] = (vx[i] + n[0] * a) * c; vz[i] = (vz[i] + n[2] * a) * c; gy[i] = world.heightAt(x[i], z[i]); }
        x[i] += vx[i] * dt; z[i] += vz[i] * dt; y[i] += (gy[i] + P.lie[i] - y[i]) * Math.min(1, dt * 16); rot[i] += spin[i] * dt * 2; continue;
      }
      if (sink[i] < -5) { // spindrift follows the ground
        x[i] += vx[i] * dt; z[i] += vz[i] * dt; y[i] += (world.heightAt(x[i], z[i]) + P.lie[i] - y[i]) * Math.min(1, dt * 14); continue;
      }
      const k = 1 - Math.exp(-drag[i] * dt), s = sd[i], q = 0.35 + 0.25 * Math.min(age[i], 2);
      const ax = WIND[0] + (Math.sin(z[i] * 1.1 + t * 0.9 + s) + 0.6 * Math.sin(y[i] * 2.3 - t * 1.4 + s)) * q, az = WIND[2] + (Math.cos(x[i] * 1.2 - t * 0.8 + s * 1.7) + 0.6 * Math.sin(y[i] * 2.1 + t + s)) * q;
      const ay = WIND[1] + Math.sin(x[i] * 1.3 + z[i] * 0.7 + t * 0.7 + s * 2.1) * 0.55 * q - sink[i];
      vx[i] += (ax - vx[i]) * k; vy[i] += (ay - vy[i]) * k; vz[i] += (az - vz[i]) * k;
      x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; rot[i] += spin[i] * dt * (1.4 / (0.7 + age[i]));
      if ((i + f) % 5 === 0) gy[i] = world.heightAt(x[i], z[i]);
      const lo = gy[i] + (r0[i] + (r1[i] - r0[i]) * age[i] / life[i]) * 0.28; if (y[i] < lo) { y[i] += (lo - y[i]) * Math.min(1, dt * 8); if (vy[i] < 0) vy[i] *= 0.6; }
    }
  }
  simGrains(dt) {
    const { G, world, wind: WIND } = this, { g, age, life, drag, size, hop } = G, f = this.frame % 6;
    for (let i = 0; i < G.n; i++) {
      const u = (age[i] += dt) / life[i]; if (u >= 1) { G.kill(i--); continue; }
      const o = i * 8, k = 1 / (1 + drag[i] * dt);
      g[o + 4] = (g[o + 4] - WIND[0]) * k + WIND[0]; g[o + 5] = (g[o + 5] - 9.8 * dt) * k; g[o + 6] = (g[o + 6] - WIND[2]) * k + WIND[2];
      if (hop[i] && (i + f) % 2 === 0) { const y = world.heightAt(g[o], g[o + 2]); if (g[o + 1] < y + 0.012) { const n = world.normalAt(g[o], g[o + 2], this.neg), fall = -(g[o + 4] * n[0] + g[o + 6] * n[2]) / n[1]; g[o + 1] = y + 0.012; g[o + 5] = fall + Math.max(0.25, (fall - g[o + 5]) * rr(0.25, 0.6)) + 2.2 * rnd() * rnd(); const e = rr(0.86, 0.97); g[o + 4] = g[o + 4] * e + sr(0.8); g[o + 6] *= e; hop[i]--; } } // splinters skip over hard snow
      g[o] += g[o + 4] * dt; g[o + 1] += g[o + 5] * dt; g[o + 2] += g[o + 6] * dt; if (u > 0.7) g[o + 3] = size[i] * (1 - u) / 0.3;
      if (i % 6 === f && g[o + 1] < world.heightAt(g[o], g[o + 2]) - 0.02) {
        const kind = g[o + 7] % 8;
        if (kind >= SPARK && g[o + 5] < 0) { g[o + 5] *= -0.35; g[o + 4] *= 0.6; g[o + 6] *= 0.6; g[o + 1] += 0.03; if (kind < SPARK + 1) life[i] *= 0.6; } else G.kill(i--);
      }
    }
  }

  // --- once per drawn frame ---
  prepare(view, dt) {
    const cam = view.cam.pos, c = this.camV, L = this.lastCam, f = this.fwd; f[0] = view.fwd[0]; f[1] = view.fwd[1]; f[2] = view.fwd[2];
    if (view.cam.vel) { c[0] = view.cam.vel[0]; c[1] = view.cam.vel[1]; c[2] = view.cam.vel[2]; } // a still can say how fast it is moving
    else if (dt > 0) { const cut = view.cam.cut || Math.hypot(cam[0] - L[0], cam[1] - L[1], cam[2] - L[2]) > 60 * dt + 1, k = cut ? 0 : 1 - Math.exp(-20 * dt); for (let i = 0; i < 3; i++) c[i] += ((cam[i] - L[i]) / dt * (cut ? 0 : 1) - c[i]) * (cut ? 1 : k); }
    for (let i = 0; i < 3; i++) L[i] = cam[i];
    this.courseM = view.terrain && view.terrain.courseM; this.chunks.hill.uCourseM = this.courseM || this.white; this.dyed(); this.sky(view, dt); this.lights(view);
    const settle = view.cam.cut || view.cam.vel; if (dt > 0 || settle) this.light(view);
    if (settle) this.sort(view, true, dt); this.sort(view, settle, dt); // paused: nothing may change, not even how many sit out
    this.gBuf.upload(this.G.g, this.G.n * 8);
  }
  // What comes down, and which way it is going. Added up here rather than worked out from the clock, or a change of wind would throw every flake across the picture.
  sky(view, dt) {
    const { K, uSnow: f, uDust: d, q } = this, slow = this.calm ? 0.4 : 1, amount = Math.max(view.snowfall ?? view.cond.snowfall ?? 0, falling(K, view.cond) * (this.calm ? 0.6 : 1)), ice = glitter(K, view.cond) * (1 - 0.7 * amount);
    this.fallNow = amount; this.dustNow = ice; const over = smooth(2, 8, K.wind), w = K.wind * slow * (1 + 0.45 * this.gust * over);
    f.uDrift[0] = (0.84 + (DRIFT[0] - 0.84) * over) * w; f.uDrift[2] = (0.54 + (DRIFT[1] - 0.54) * over) * w; d.uDrift[0] = 0.35 + f.uDrift[0] * 0.25; d.uDrift[2] = 0.25 + f.uDrift[2] * 0.25;
    f.uFall[1] = K.speed; f.uFall[2] = 0.28 * K.sway; f.uFall[3] = q.snow * Math.min(1, Math.pow(amount, 0.8) * Math.pow(K.big, -0.75) * 1.1); f.uBox[1] = 0.0062 * K.big; f.uBox[3] = Math.min(1, 0.55 + 0.6 * amount);
    d.uFall[3] = q.dust * Math.min(1, ice * 1.25); d.uBox[3] = Math.min(1, 0.4 + 0.8 * ice);
    for (const u of [f, d]) { for (let i = 0; i < 3; i += 2) u.uOff[i] = (u.uOff[i] + u.uDrift[i] * dt) % u.uBox[0]; u.uFall[0] = (u.uFall[0] + u.uFall[1] * dt) % 4000; }
  }
  // The three floodlights that matter most here. world.lights is every lamp on the mountain, twelve numbers each, from props.js.
  lights(view) {
    const { uFloodP: A, uFloodD: B, uFloodC: C } = this.uLit, L = this.world && this.world.lights; C.fill(0); if (!L || view.cond.night < 0.4) return;
    const c = view.cam.pos, f = view.fwd, x = c[0] + f[0] * 9, z = c[2] + f[2] * 9; const D = this.lampD || (this.lampD = new Float32Array(3)); D.fill(1e9);
    for (let o = 0; o < L.length; o += 12) {
      const R = L[o + 3]; if (R < 40 || R > 100) continue; const d = (L[o] - x) ** 2 + (L[o + 2] - z) ** 2; if (d > R * R) continue;
      let k = 0; while (k < 3 && D[k] < d) k++; if (k > 2) continue;
      for (let j = 2; j > k; j--) { D[j] = D[j - 1]; for (let i = 0; i < 4; i++) { A[j * 4 + i] = A[j * 4 - 4 + i]; B[j * 4 + i] = B[j * 4 - 4 + i]; } for (let i = 0; i < 3; i++) C[j * 3 + i] = C[j * 3 - 3 + i]; }
      D[k] = d; for (let i = 0; i < 4; i++) { A[k * 4 + i] = L[o + i]; B[k * 4 + i] = L[o + 8 + i]; } for (let i = 0; i < 3; i++) C[k * 3 + i] = L[o + 4 + i] * view.cond.night;
    }
  }
  // How much snow hangs between each puff and the sun. The plume is projected along the light onto the slope and
  // walked from the sunny side down: read what has piled up so far, then add this puff's own opacity. What the ground gets (`seen`) is only the shade of as much as is drawn.
  light(view) {
    const { P, grid, seen, C, E1, E2, order, keys, count, sn } = this, S = view.light.sun, N = this.N, n = P.n;
    for (let i = 0; i < 3; i++) sn[i] += (N[i] - sn[i]) * 0.08;
    const l = Math.hypot(sn[0], sn[1], sn[2]) || 1, nx = sn[0] / l, ny = sn[1] / l, nz = sn[2] / l, sl = Math.max(0.16, S[0] * nx + S[1] * ny + S[2] * nz);
    let a = Math.hypot(ny, nz) || 1; const tx = 0, ty = nz / a, tz = -ny / a;            // down the slope
    const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;           // across it
    const k1 = (S[0] * tx + S[1] * ty + S[2] * tz) / sl, k2 = (S[0] * bx + S[1] * by + S[2] * bz) / sl;
    E1[0] = tx - nx * k1; E1[1] = ty - ny * k1; E1[2] = tz - nz * k1; E2[0] = bx - nx * k2; E2[1] = by - ny * k2; E2[2] = bz - nz * k2;
    const R = this.lp; C[0] = R[0] - tx * 12; C[1] = R[1] - ty * 12; C[2] = R[2] - tz * 12;
    this.glow = 0.9 * Math.max(0, S[0] * nx + S[1] * ny + S[2] * nz);
    grid.fill(0); seen.fill(0); count.fill(0); let any = 0;
    for (let i = 0; i < n; i++) { const h = (P.x[i] - C[0]) * nx + (P.y[i] - C[1]) * ny + (P.z[i] - C[2]) * nz, b = 255 - clamp((h + 4) * 20, 0, 255) | 0; keys[i] = b; count[b + 1]++; }
    for (let b = 0; b < NB; b++) count[b + 1] += count[b];
    for (let i = 0; i < n; i++) order[count[keys[i]]++] = i;
    for (let j = 0; j < n; j++) {
      const i = order[j], dx = P.x[i] - C[0], dy = P.y[i] - C[1], dz = P.z[i] - C[2], u = P.age[i] / P.life[i];
      const gx = (dx * E1[0] + dy * E1[1] + dz * E1[2]) / CELL + GW / 2 - 0.5, gz = (dx * E2[0] + dy * E2[1] + dz * E2[2]) / CELL + GH / 2 - 0.5, r = (P.r0[i] + (P.r1[i] - P.r0[i]) * Math.pow(u, 0.55)) / CELL * 0.8;
      if (gx < 2 || gz < 2 || gx > GW - 3 || gz > GH - 3) { P.spot[i] = -1; P.tau[i] *= 0.9; P.gs[i] *= 0.9; P.gt[i] *= 0.9; continue; }
      const x0 = gx | 0, z0 = gz | 0, fx = gx - x0, fz = gz - z0, o = z0 * GW + x0; P.spot[i] = o;
      const t0 = (grid[o] * (1 - fx) + grid[o + 1] * fx) * (1 - fz) + (grid[o + GW] * (1 - fx) + grid[o + GW + 1] * fx) * fz;
      const ds = (grid[o + 2] + grid[o + GW + 2] - grid[o - 1] - grid[o + GW - 1]) / (6 * CELL), dt = (grid[o + 2 * GW] + grid[o + 2 * GW + 1] - grid[o - GW] - grid[o - GW + 1]) / (6 * CELL);
      const m = P.age[i] < 0.05 ? 1 : 0.35; P.tau[i] += (t0 - P.tau[i]) * m; P.gs[i] += (ds - P.gs[i]) * m; P.gt[i] += (dt - P.gt[i]) * m;
      const w = Math.min(2.6, P.mass[i] / (r * r * 0.32 + 0.02) * 1.8) * (1 - u * u); if (w < 0.02) continue; const s = Math.min(w, (P.cell[i] < 6 ? P.den[i] * 1.8 : P.a0[i]) * (1 - u * u)); any += s;
      const q = Math.max(1, r), i0 = Math.max(0, Math.ceil(gx - q)), i1 = Math.min(GW - 1, Math.floor(gx + q)), j0 = Math.max(0, Math.ceil(gz - q)), j1 = Math.min(GH - 1, Math.floor(gz + q)), iq = 1 / (q * q);
      for (let b = j0; b <= j1; b++) { const zz = (b - gz) * (b - gz); for (let c = i0; c <= i1; c++) { const e = 1 - ((c - gx) * (c - gx) + zz) * iq; if (e > 0) { const o = b * GW + c, k = e * e; grid[o] += w * k; seen[o] += s * k; } } }
    }
    // How much snow there is on the way of the light through each. One that flies alone has only its own, 2.6 at most.
    for (let i = 0; i < n; i++) { const o = P.spot[i], c = o < 0 ? 0 : smooth(2.2, 5.5, grid[o]); P.crowd[i] += (c - P.crowd[i]) * (P.age[i] < 0.05 ? 1 : 0.35); }
    this.shade = any;
    if (any > 0.3) {
      const px = this.gridPx; for (let i = 0; i < px.length; i++) px[i] = Math.min(255, seen[i] * 63.75);
      gl.bindTexture(gl.TEXTURE_2D, this.gridTex.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RED, gl.UNSIGNED_BYTE, px); gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }
  // Back to front by counting sort, dropping what is off screen. Fill rate is what clouds cost, so the area they cover is added up.
  // Too much for full size, and they are drawn at half; too much even for that, and the nearest go, which cover the most and show
  // the least. What comes close to the lens thins to haze in any case: from inside, a cloud is only fog.
  sort(view, settle, dt) {
    const { P, order, keys, count, inst, fill, near } = this, cam = view.cam.pos, F = view.fwd, V = view.view, n = P.n, tany = Math.tan(view.cam.fov / 2), tanx = tany * view.post.w / view.post.h;
    count.fill(0); fill.fill(0); let m = 0, cover = 0, all = 0;
    // The line from the lens to the rider's chest. Snow that hangs on it is thinned so the player never loses the rider.
    const R = this.lp, N = this.N, tx = R[0] + N[0] * 0.9 - cam[0], ty = R[1] + N[1] * 0.9 - cam[1], tz = R[2] + N[2] * 0.9 - cam[2], tl = Math.hypot(tx, ty, tz) || 1, clear = tl < 16 ? (this.aloft ? 0.94 : 0.74) : 0;
    // And the way ahead: what hangs in front of the ground they reach in a second is thinned too, or the next tree comes out of a cloud. A big moment may blind you, for a blink.
    const v = this.lv, sp = Math.hypot(v[0], v[1], v[2]), far = sp > 4 && tl < 16 ? clamp(sp, 9, 30) / sp : 0, hx = R[0] + v[0] * far - cam[0], hz = R[2] + v[2] * far - cam[2], hy = (this.world ? this.world.heightAt(hx + cam[0], hz + cam[2]) : R[1]) + 0.8 - cam[1], hd = hx * F[0] + hy * F[1] + hz * F[2];
    const keep = far && hd > 2 ? 0.86 - 0.62 * Math.min(1, this.dazzle) : 0, wx = keep ? (hx * V[0] + hy * V[4] + hz * V[8]) / (hd * tanx) : 0, wy = keep ? (hx * V[1] + hy * V[5] + hz * V[9]) / (hd * tany) : 0, sx1 = 1 / 0.34, sy1 = 1 / 0.30;
    for (let i = 0; i < n; i++) {
      const dx = P.x[i] - cam[0], dy = P.y[i] - cam[1], dz = P.z[i] - cam[2], d = dx * F[0] + dy * F[1] + dz * F[2]; keys[i] = 65535; if (d < 1.1 || d > 260) continue;
      const u = P.age[i] / P.life[i], r = P.r0[i] + (P.r1[i] - P.r0[i]) * Math.pow(u, 0.55), e = r * (1 + P.long[i]), kx = 1 / (d * tanx), ky = 1 / (d * tany), sx = (dx * V[0] + dy * V[4] + dz * V[8]) * kx, sy = (dx * V[1] + dy * V[5] + dz * V[9]) * ky;
      const w = Math.min(1, sx + e * kx) - Math.max(-1, sx - e * kx), h = Math.min(1, sy + e * ky) - Math.max(-1, sy - e * ky); if (w <= 0 || h <= 0) continue;
      const area = w * h * 0.207 / (1 + P.long[i]), b = NB - 1 - Math.min(NB - 1, (Math.sqrt(d) * 16) | 0); fill[b] += area; all += area;
      const stay = P.cell[i] < 6 ? smooth(near * 0.85, near * 1.35 + r * 0.45, d) : smooth(near * 1.5 + 0.1, near * 1.5 + 3.4, d); if (stay < 0.02) continue; // a sheet of spray seen from too near is a curtain
      keys[i] = b; count[b + 1]++; m++; cover += area;
      const t = (dx * tx + dy * ty + dz * tz) / tl, off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - t * t));
      P.dim[i] = stay * (t > 0 ? 1 - clear * (1 - smooth(0.25 + r * 0.55, 0.75 + r * 1.15, off)) * (1 - smooth(tl - 0.9, tl + 0.2, t)) : 1); if (keep && d < hd) { const a = Math.max(0, Math.abs(sx - wx) - 0.4 * r * kx) * sx1, b = Math.max(0, Math.abs(sy - wy) - 0.4 * r * ky) * sy1; P.dim[i] *= 1 - keep * (1 - smooth(0.35, 1.25, Math.sqrt(a * a + b * b))); }
    }
    for (let b = 0; b < NB; b++) count[b + 1] += count[b];
    for (let i = 0; i < n; i++) if (keys[i] < NB) order[count[keys[i]]++] = i;
    const back = this.fly(view); this.thicken(cam, F, m); this.swallow(view.slide, m, view.fwd[2]); this.lay(back, m); // the ridge plumes are behind everything else
    this.cover = cover; this.drawn = m + back; const full = this.q.cover; if (all > full) this.soft = true; else if (all < full * 0.6) this.soft = false;
    let b = 0; for (let a = 0; b < NB - 1 && (a += fill[b]) < full * 3; b++); const want = clamp(((NB - 1 - b) / 16) ** 2, 1.3, 5);
    this.near += (want - near) * (settle ? 1 : 1 - Math.exp(-(want > near ? 24 : 5) * dt));
    this.pBuf.upload(inst, this.drawn * 16);
  }
  // How much snow each of them may be, and how torn. One that fills a good part of the picture shows for what it is: a ball with a dark heart
  // and a pale rim. By itself it may only be a torn veil there, and thinner still where fewer and larger ones have to do (`big`). Among others
  // it is a part of a cloud, and there it may be thick. This and lay() are not in the loop above because the engine builds small functions in only
  // while there is room: in one that is too long every number that goes in or out of them is left lying on the heap, tens of kilobytes a frame.
  thicken(cam, F, m) {
    const { P, order, big } = this;
    for (let j = 0; j < m; j++) {
      const i = order[j], r = P.r0[i] + (P.r1[i] - P.r0[i]) * Math.pow(P.age[i] / P.life[i], 0.55), d = (P.x[i] - cam[0]) * F[0] + (P.y[i] - cam[1]) * F[1] + (P.z[i] - cam[2]) * F[2];
      const wide = P.cell[i] < 6 ? smooth(0.105, 0.23, (r + 0.25) / d) : 0, crowd = P.crowd[i], top = P.top[i] + (FULL - P.top[i]) * crowd;
      P.den[i] = Math.min(Math.min(FULL * Math.pow((0.8 + 5.2 * crowd) / FULL, wide), top) / (big + (1 - big) * crowd), P.mass[i] / (r * r + 0.02)); P.tear[i] = (0.32 * wide + 0.3 * (1 - top / FULL)) * (1 - 0.7 * crowd / big);
    }
  }
  // What the avalanche has run over is in it. It has no depth that the spray could be held against, so what they threw up further back would be painted onto its face.
  // back: how far the lens looks up the hill. From in front a sheet of spray is a scrap of paper that hangs over the track, so then there is little of it.
  swallow(S, m, back = 0) {
    if (!S || !S.on || S.took >= 1.2) return; const { P, order } = this, thin = 1 - 0.7 * smooth(0.1, 0.5, back);
    for (let j = 0; j < m; j++) { const i = order[j]; P.dim[i] *= (1 - smooth(-2, 3, S.d + P.z[i])) * (P.cell[i] >= 6 ? thin : 1); }
  }
  // Into the list that is drawn, behind the first `back`.
  lay(back, m) {
    const { P, order, inst } = this;
    for (let j = 0; j < m; j++) {
      const i = order[j], o = (back + j) * 16, dim = P.dim[i], u = P.age[i] / P.life[i], hug = P.sink[i] === HUG, spray = P.cell[i] >= 6, v = P.long[i] / Math.max(1, Math.sqrt(P.vx[i] * P.vx[i] + P.vy[i] * P.vy[i] + P.vz[i] * P.vz[i]));
      inst[o] = P.x[i]; inst[o + 1] = P.y[i]; inst[o + 2] = P.z[i]; inst[o + 3] = P.r0[i] + (P.r1[i] - P.r0[i]) * Math.pow(u, 0.55);
      inst[o + 4] = P.vx[i] * v; inst[o + 5] = P.vy[i] * v; inst[o + 6] = P.vz[i] * v; inst[o + 7] = P.rot[i];
      inst[o + 8] = P.cell[i]; inst[o + 9] = (spray ? dim : Math.pow(dim, 0.75)) * (spray ? P.a0[i] : hug ? 0.5 : 0.97) * Math.min(1, P.age[i] / (hug ? 0.4 : 0.05)) * (spray ? Math.pow(1 - u, 1.5) * (1 + 0.8 * u) : 1 - smooth(0.40, 1, u)); inst[o + 10] = 0.03 + (spray ? 0.60 : 0.55) * Math.pow(u, 0.85) + P.tear[i]; inst[o + 11] = P.flip[i];
      inst[o + 12] = P.tau[i]; inst[o + 13] = P.gs[i]; inst[o + 14] = P.gt[i]; inst[o + 15] = P.den[i] * Math.pow(dim, 0.75); // thinned by taking snow out of it: turned down like a lamp, it would be a pale disc with a rim
    }
  }
  // Ridge plumes need no simulation: each piece runs down its own stretch of wind and starts again.
  fly(view) {
    const { flags: B, inst } = this, pl = view.planes, t = view.time, A = view.cond.air, c = view.cam.pos, dim = 1 - 0.5 * (view.cond.night || 0); let m = 0; for (let i = 0; i < 4; i++) this.air[i] = A[i];
    for (let i = 0; i < this.flagN; i++) {
      const b = i * FS, h = B[b + 9], p = (t * B[b + 7] + h) % 1, x = B[b] + B[b + 10] * B[b + 3] * p, y = B[b + 1] + B[b + 6] * p, z = B[b + 2] + B[b + 11] * B[b + 3] * p, r = B[b + 4] + (B[b + 5] - B[b + 4]) * Math.sqrt(p);
      let out = false; for (let k = 0; k < 4 && !out; k++) { const q = pl[k]; if (q[0] * x + q[1] * y + q[2] * z + q[3] < -r * 3) out = true; }
      if (out) continue;
      const gust = 0.25 + 0.75 * smooth(-1.1, 0.9, Math.sin(t * 0.21 + B[b] * 0.013) + 0.7 * Math.sin(t * 0.57 + B[b + 2] * 0.017 + h)), a = B[b + 8] * dim * gust * smooth(0, 0.07, p) * Math.pow(1 - p, 1.1)
        * (1 - 0.9 * (B[b + 10] * (x - c[0]) + B[b + 11] * (z - c[2])) ** 2 / ((x - c[0]) ** 2 + (z - c[2]) ** 2 + 1)); if (a < 0.015) continue; // seen end-on a streak is a ball of cotton wool
      const o = m++ * 16; inst[o] = x; inst[o + 1] = y; inst[o + 2] = z; inst[o + 3] = r; const crest = B[b + 3] < 500, w = crest ? 1.1 : 2.3; inst[o + 4] = B[b + 10] * w; inst[o + 5] = B[b + 6] / B[b + 3] * w; inst[o + 6] = B[b + 11] * w; inst[o + 7] = h * 6.28;
      inst[o + 8] = 4 + (i & 1); inst[o + 9] = a; inst[o + 10] = (crest ? 0.32 : 0.05) + 0.5 * p; inst[o + 11] = i & 2 ? 1 : -1; inst[o + 12] = inst[o + 13] = inst[o + 14] = 0; inst[o + 15] = B[b + 12] * (1 - 0.77 * p);
    }
    return m;
  }

  small(post) {
    const w = post.w >> 1, h = post.h >> 1; if (this.half && this.half.w === w && this.half.h === h) return this.half;
    if (this.half) this.half.free();
    return (this.half = new Target(w, h, { color: [fmtHDR()] }));
  }
  begin(post) {
    const S = shared(), { U } = this; U.uShadowTex = S.uShadowTex; U.uCourseM = this.courseM || this.white; U.uDepth = post.scene.depth; U.uProj = post.proj; U.uNoiseTex = this.tex.noise;
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); return S;
  }
  // What lies on the ground, the shade of the clouds and the snow that runs over it: on its own (`floor`, hangs in view.clouds before all this), for a cloud as large as the avalanche comes between the two.
  low(pass, post) {
    if (pass !== 'fx' || !this.tex || !(this.shade > 0.3 || this.veil > 0.02)) return; const { prog: p, U, uGround: g } = this; this.begin(post);
    g.uScene = post.scene.tex; g.uGridK[2] = this.shade > 0.3 ? 0.8 : 0; g.uVeil[2] = this.veil; p.ground.use().set(U).set(g); fullscreen(); gl.disable(gl.BLEND);
  }
  draw(pass, post) {
    if (pass !== 'fx' || !this.tex) return;
    const S = this.begin(post), { prog: p, U, uPuff: a, uSnow: f, uDust: d, uLit: lit } = this;
    if (this.drawn) {
      a.uA = this.billows.a; a.uB = this.billows.b; a.uGlow = this.glow; a.uSkyTex = S.uSkyTex; const T = this.soft ? this.small(post) : null; a.uPx[0] = T ? post.w / T.w : 1; a.uPx[1] = T ? post.h / T.h : 1;
      if (T) { T.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
      p.puff.use().set(U).set(lit).set(a); this.pMesh.draw(this.drawn);
      if (T) { post.hdr.bind(); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); this.uLift.uSrc = T.tex; p.lift.use().set(U).set(this.uLift); fullscreen(); }
    }
    if (this.G.n) { const k = this.uGrain.uSnow; k[0] = this.K.glint; k[1] = this.K.wet; p.grain.use().set(U).set(lit).set(this.uGrain); this.gMesh.draw(this.G.n); }
    p.flake.use().set(U).set(lit);
    if (f.uFall[3] > 1) { p.flake.set(f); this.fMesh.draw(Math.ceil(f.uFall[3])); }
    if (d.uFall[3] > 1) { p.flake.set(d); this.fMesh.draw(Math.ceil(d.uFall[3])); }
    gl.disable(gl.BLEND);
  }
}
