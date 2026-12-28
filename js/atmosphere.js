// Sky and light. One scattering model runs twice: on the GPU to paint the sky, on the CPU to
// work out the sun's colour and the ambient light, so snow and sky always agree.
import { gl, Program, Target, FS_VS, fullscreen, fmtHDR, FRAME_GLSL } from './gl.js';
import { DEG, clamp, lerp, norm, dot } from './math.js';
import { atOnce } from './slices.js';

const dir = (az, el) => { const a = az * DEG, e = el * DEG; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };

// az is measured from straight down the hill toward the rider's right.
// glow: how bright something has to be for the lens to spread its light, how sharply that sets in, and from where on it flares. By day it lies
// above snow in the sun: there is so much of that in the picture that its own glow would lie over it like a veil, and drown every ripple.
export const CONDITIONS = [
  {
    id: 'dawn', label: 'First light', sun: dir(33, 12.5), power: 21, mie: 1.25, exposure: 0.67, air: [1.25, 1.0, 1.02, 1.25], horizon: [1.10, 0.90, 0.98],
    deck: 0.98, deckY: 640, mist: 1, haze: 1.0, cirrus: 0.62, tint: [0.96, 1.0, 1.09], grade: [1.10, 1.52, 1.28, 0.30], glow: [3, 3, 3], snowfall: 0.0, night: 0, dusk: 0.35,
  },
  {
    id: 'bluebird', label: 'Bluebird', sun: dir(52, 29), power: 21, mie: 0.55, exposure: 0.47, air: [1.05, 1.0, 1.0, 1.2], horizon: [1.0, 0.98, 1.02],
    deck: 0.42, deckY: 430, mist: 0.4, haze: 0.62, cirrus: 0.38, tint: [0.99, 1.0, 1.03], grade: [1.10, 1.52, 1.25, 0.28], glow: [3, 3, 3], snowfall: 0.0, night: 0, dusk: 0,
  },
  {
    id: 'aurora', label: 'Northern lights', sun: dir(-36, 21), power: 1, mie: 0.7, exposure: 1.05, air: [1, 1, 1, 1], horizon: [1, 1, 1],
    deck: 0.7, deckY: 520, mist: 0.35, haze: 0.45, cirrus: 0.0, tint: [0.98, 1.0, 1.02], grade: [1.10, 1.42, 1.18, 0.40], glow: [0.65, 1, 1.2], snowfall: 0.25, night: 1, dusk: 0,
  },
];

const RG = 6360e3, RT = 6460e3, HR = 8000, HM = 1250, EYE = 2400;
const BR = [5.802e-6, 13.558e-6, 33.1e-6], BO = [0.65e-6, 1.881e-6, 0.085e-6], BM = 4.0e-6;

const raySphere = (r, mu, R) => { const b = r * mu, c = r * r - R * R, h = b * b - c; return h < 0 ? -1 : -b + Math.sqrt(h); };
const hitsGround = (r, mu) => mu < 0 && r * r * (mu * mu - 1) + RG * RG > 0;
const ozone = (h) => Math.max(0, 1 - Math.abs(h - 25000) / 15000);

function opticalDepth(r, mu, steps, mie) {
  if (hitsGround(r, mu)) return null;
  const L = raySphere(r, mu, RT), ds = L / steps;
  let R = 0, M = 0, O = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds, h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG;
    R += Math.exp(-h / HR) * ds; M += Math.exp(-h / HM) * ds; O += ozone(h) * ds;
  }
  return [0, 1, 2].map((c) => Math.exp(-(BR[c] * R + BM * mie * 1.11 * M + BO[c] * O)));
}

function skyRadiance(v, sun, power, mie) {
  const r = RG + EYE, mu = Math.max(v[1], -0.02), nu = clamp(dot(v, sun), -1, 1);
  const L = hitsGround(r, mu) ? 60000 : raySphere(r, mu, RT), n = 16;
  const pr = (3 / (16 * Math.PI)) * (1 + nu * nu), g = 0.78, g2 = g * g;
  const pm = (3 / (8 * Math.PI)) * ((1 - g2) * (1 + nu * nu)) / ((2 + g2) * Math.pow(1 + g2 - 2 * g * nu, 1.5));
  const out = [0, 0, 0]; let R = 0, M = 0, O = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const t1 = L * Math.pow((i + 1) / n, 1.8), ds = t1 - prev, t = prev + ds * 0.5; prev = t1;
    const rr = Math.sqrt(r * r + t * t + 2 * r * mu * t), h = rr - RG;
    const dr = Math.exp(-h / HR) * ds, dm = Math.exp(-h / HM) * ds; R += dr; M += dm; O += ozone(h) * ds;
    const muS = (r * sun[1] + t * nu) / rr;
    const T = opticalDepth(rr, muS, 5, mie); if (!T) continue;
    for (let c = 0; c < 3; c++) {
      const a = Math.exp(-(BR[c] * R + BM * mie * 1.11 * M + BO[c] * O)) * T[c];
      out[c] += a * (BR[c] * dr * (pr + 0.022) + BM * mie * dm * (pm + 0.02));
    }
  }
  return out.map((x) => x * power);
}

// Second-order spherical harmonics of the light arriving from sky and sunlit snow, as irradiance / pi.
export const light = (cond) => atOnce(lighting(cond));
export function* lighting(cond) { // in slices: see slices.js
  const sun = norm(cond.sun);
  let sunCol, sky;
  if (cond.night) {
    // Moonlight plus a green wash from the aurora.
    sunCol = [0.235, 0.33, 0.52];
    sky = (v) => { const h = Math.max(v[1], 0); const a = Math.pow(Math.max(0, 1 - Math.abs(h - 0.42) / 0.42), 1.5) * (0.6 - 0.4 * v[2]); return [0.018 + 0.012 * a, 0.032 + 0.085 * a, 0.07 + 0.05 * a]; };
  } else {
    const T = opticalDepth(RG + EYE, sun[1], 24, cond.mie) || [0, 0, 0];
    sunCol = T.map((x) => (x * cond.power) / Math.PI);
    sky = (v) => skyRadiance(v, sun, cond.power, cond.mie);
  }
  const c = Array.from({ length: 9 }, () => [0, 0, 0]);
  const N = 480; let E = [0, 0, 0];
  const dirs = [];
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), p = i * 2.399963;
    dirs.push([Math.cos(p) * r, y, Math.sin(p) * r]);
  }
  const rad = [];
  for (const d of dirs) { if (d[1] <= 0) { rad.push(null); continue; } const s = sky(d); for (let k = 0; k < 3; k++) E[k] += s[k] * d[1] * (4 * Math.PI) / N; rad.push(s); if (!(rad.length & 7)) yield; }
  const bounce = [0, 1, 2].map((k) => 0.80 * (E[k] / Math.PI + sunCol[k] * sun[1] * 0.62));
  for (let i = 0; i < N; i++) {
    const [x, y, z] = dirs[i], L = rad[i] || bounce, w = (4 * Math.PI) / N;
    const Y = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
    for (let j = 0; j < 9; j++) for (let k = 0; k < 3; k++) c[j][k] += L[k] * Y[j] * w;
  }
  // Fold the cosine lobe and basis constants in, so the shader only multiplies by polynomials of n.
  const A = [Math.PI, 2.094395, 2.094395, 2.094395, 0.785398, 0.785398, 0.785398, 0.785398, 0.785398];
  const B = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274];
  const sh = new Float32Array(36);
  for (let j = 0; j < 9; j++) for (let k = 0; k < 3; k++) sh[j * 4 + k] = (c[j][k] * A[j] * B[j]) / Math.PI;
  return { sun, sunCol, sh, skyE: E.map((e) => e / Math.PI), bounce };
}

// ---- GPU sky --------------------------------------------------------------------------------
// Equirectangular map, elevation warped so most texels sit near the horizon.
export const SKY_MAP_GLSL = `
vec2 skyUV(vec3 d){ float el = asin(clamp(d.y,-1.0,1.0))/1.5707963; return vec2(atan(d.x,-d.z)/6.2831853+0.5, 0.5+0.5*sign(el)*sqrt(abs(el))); }
vec3 skyDir(vec2 uv){ float s = uv.y*2.0-1.0, el = sign(s)*s*s*1.5707963, az = (uv.x-0.5)*6.2831853; return vec3(sin(az)*cos(el), sin(el), -cos(az)*cos(el)); }
`;

const SKY_BAKE = SKY_MAP_GLSL + `
in vec2 vUV; out vec4 o;
uniform vec3 uSun, uHorizon; uniform float uPower, uMie, uNight;
const float RG=${RG.toFixed(1)}, RT=${RT.toFixed(1)}, HR=${HR.toFixed(1)}, HM=${HM.toFixed(1)}, EYE=${EYE.toFixed(1)};
const vec3 BR=vec3(5.802e-6,13.558e-6,33.1e-6), BO=vec3(0.65e-6,1.881e-6,0.085e-6); const float BM=4.0e-6;
float rs(float r,float mu,float R){ float b=r*mu,c=r*r-R*R,h=b*b-c; return h<0.0?-1.0:-b+sqrt(h); }
bool ground(float r,float mu){ return mu<0.0 && r*r*(mu*mu-1.0)+RG*RG>0.0; }
float oz(float h){ return max(0.0,1.0-abs(h-25000.0)/15000.0); }
vec3 od(float r,float mu){
  if (ground(r,mu)) return vec3(0.0);
  float L=rs(r,mu,RT), ds=L/6.0; vec3 s=vec3(0.0);
  for(int i=0;i<6;i++){ float t=(float(i)+0.5)*ds, h=sqrt(r*r+t*t+2.0*r*mu*t)-RG; s+=vec3(exp(-h/HR),exp(-h/HM),oz(h))*ds; }
  return exp(-(BR*s.x+BM*uMie*1.11*s.y+BO*s.z));
}
void main(){
  vec3 v = skyDir(vUV);
  if (uNight > 0.5) {
    float h = max(v.y,0.0);
    vec3 c = mix(vec3(0.0125,0.0260,0.0550), vec3(0.0026,0.0056,0.0170), pow(h,0.36));
    float m = max(dot(v,uSun),0.0); c += vec3(0.05,0.07,0.11)*(pow(m,10.0)*0.10+pow(m,220.0)*0.45);
    o = vec4(c,1.0); return;
  }
  float r=RG+EYE, mu=max(v.y,-0.02), nu=dot(v,uSun);
  float L = ground(r,mu)?60000.0:rs(r,mu,RT);
  float pr=3.0/(16.0*3.14159265)*(1.0+nu*nu), g=0.78, g2=g*g;
  float pm=3.0/(8.0*3.14159265)*((1.0-g2)*(1.0+nu*nu))/((2.0+g2)*pow(1.0+g2-2.0*g*nu,1.5));
  vec3 sum=vec3(0.0), acc=vec3(0.0); float prev=0.0;
  for(int i=0;i<26;i++){
    float t1=L*pow(float(i+1)/26.0,1.8), ds=t1-prev, t=prev+ds*0.5; prev=t1;
    float rr=sqrt(r*r+t*t+2.0*r*mu*t), h=rr-RG;
    vec3 d=vec3(exp(-h/HR),exp(-h/HM),oz(h))*ds; acc+=d;
    vec3 a=exp(-(BR*acc.x+BM*uMie*1.11*acc.y+BO*acc.z))*od(rr,(r*uSun.y+t*nu)/rr);
    sum+=a*(BR*d.x*(pr+0.022)+BM*uMie*d.y*(pm+0.02));
  }
  // Single scattering leaves the horizon greenish at low sun; light bounced many times would warm it.
  o=vec4(sum*uPower*mix(vec3(1.0),uHorizon,exp(-max(v.y,0.0)*5.5)),1.0);
}`;

// Northern lights, on their own small target: they are soft, and marching them for every pixel would be the dearest thing in the sky.
// Curtains hang from one altitude: sharp along the lower hem, rayed and fading upward.
const AURORA_FS = FRAME_GLSL + `
in vec2 vUV; out vec4 o; uniform sampler2D uNoiseTex;
// Mean of exp(-K s^2) while s runs from a to b. The curtains are thinner than a step, so point samples would sparkle.
float E(float x){ return sign(x)*sqrt(1.0-exp(-1.2732*x*x)); }
float seg(float a,float b,float K){ float r=sqrt(K),d=(b-a)*r; return abs(d)<0.03?exp(-K*a*a):0.8862*(E(b*r)-E(a*r))/d; }
void main(){
  vec4 q=uInvViewProj*vec4(vUV*2.0-1.0,1.0,1.0); vec3 d=normalize(q.xyz/q.w-uCam.xyz); o=vec4(0.0,0.0,0.0,1.0);
  if (d.y<0.02) return;
  vec3 sum=vec3(0.0); float dith=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))), last=0.0;
  float lod=max(log2(3.0*uRes.w*240.0/(d.y+0.13)),0.0);
  for(int i=0;i<=26;i++){
    float k=(float(i)-1.0+dith)/26.0; vec2 p=d.xz*(1.0+k*0.85)/(d.y+0.13)*0.15+vec2(0.31,uCam.w*0.0007+0.12);
    vec4 a=textureLod(uNoiseTex,p*0.17+vec2(uCam.w*0.0006,0.0),0.0);
    vec2 w=p+(a.rg-0.5)*0.42;
    float s=textureLod(uNoiseTex,w*vec2(0.15,0.27),0.0).r-0.5;
    if (i>0) {
      float c=seg(last,s,1500.0)+0.45*seg(last-0.075,s-0.075,2600.0);
      float ray=textureLod(uNoiseTex,vec2(w.x*1.9+w.y*0.7,s*0.6+uCam.w*0.0021),lod).b; ray=0.25+1.75*ray*ray;
      vec3 col=mix(vec3(0.16,1.0,0.46),vec3(0.10,0.72,0.78),smoothstep(0.10,0.42,k)); col=mix(col,vec3(0.50,0.22,0.95),smoothstep(0.35,0.85,k)); col=mix(vec3(0.95,0.32,0.62),col,smoothstep(0.0,0.05,k));
      sum+=col*c*ray*exp(-k*2.7)*smoothstep(0.0,0.03,k)*(0.35+1.3*a.b);
    }
    last=s;
  }
  o.rgb=sum*0.13*smoothstep(0.02,0.16,d.y);
}`;

// The sky drawn behind everything: baked scattering, sun or moon, thin cloud, stars and aurora.
const SKY_FS = FRAME_GLSL + SKY_MAP_GLSL + `
in vec2 vUV; out vec4 o;
uniform sampler2D uSkyTex, uNoiseTex; uniform float uCirrus;
float h1(vec3 p){ p=fract(p*vec3(0.1031,0.1030,0.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float fb(vec2 p){ return texture(uNoiseTex,p).r*0.5+texture(uNoiseTex,p*2.07+0.31).r*0.27+texture(uNoiseTex,p*4.3+0.7).r*0.15+texture(uNoiseTex,p*9.1).g*0.08; }
vec3 stars(vec3 d){
  vec3 sum=vec3(0.0);
  for(int k=0;k<2;k++){ // a few bright ones over many faint ones
    float sc=k==0?120.0:260.0; vec3 q=d*sc, i=floor(q), f=fract(q)-0.5; float r=h1(i+float(k)*17.0), t=smoothstep(k==0?0.990:0.968,1.0,r);
    vec3 o=(vec3(h1(i+1.0),h1(i+2.0),h1(i+4.0))-0.5)*0.6; float tw=0.78+0.22*sin(uCam.w*(2.0+5.0*h1(i+7.0))+r*60.0);
    sum+=mix(vec3(0.72,0.84,1.0),vec3(1.0,0.84,0.66),h1(i+3.0))*t*t*tw*smoothstep(0.34,0.0,length(f-o))*(k==0?3.4:1.1);
  }
  return sum;
}
uniform sampler2D uAuroraTex;
vec4 finish(vec3 c,float m){ c*=uSunCol.w; return vec4(c/(1.0+max(c.r,max(c.g,c.b))),m); }
void main(){
  vec4 p=uInvViewProj*vec4(vUV*2.0-1.0,1.0,1.0); vec3 d=normalize(p.xyz/p.w-uCam.xyz);
  vec3 c=textureLod(uSkyTex,skyUV(vec3(d.x,max(d.y,0.0),d.z)),0.0).rgb;
  float mu=dot(d,uSunDir.xyz), night=uMood.x;
  if (d.y>0.0 && uCirrus>0.0){
    vec2 q=d.xz/(d.y+0.16);
    vec2 w=vec2(uCam.w*0.00045,uCam.w*0.0002);
    float n=fb(q*vec2(0.10,0.055)+w)*0.62+fb(q*vec2(0.31,0.12)+w*1.7+0.4)*0.38;
    float cov=smoothstep(0.62-uCirrus*0.2,0.92-uCirrus*0.12,n+0.10*fb(q*1.3));
    float g=pow(max(mu,0.0),8.0);
    vec3 lit=uSunCol.rgb*(0.16+0.55*g+1.7*pow(max(mu,0.0),90.0))+c*0.75;
    c=mix(c,lit,cov*smoothstep(0.015,0.22,d.y)*0.75*(1.0-night*0.6));
  }
  if (night>0.5){
    // The aurora is drawn small, then spread over four taps, which hides both its low resolution and its grain.
    vec2 e=1.0/vec2(textureSize(uAuroraTex,0)); vec3 au=0.25*(textureLod(uAuroraTex,vUV+e*vec2(-0.75,-0.25),0.0).rgb+textureLod(uAuroraTex,vUV+e*vec2(0.25,-0.75),0.0).rgb
      +textureLod(uAuroraTex,vUV+e*vec2(0.75,0.25),0.0).rgb+textureLod(uAuroraTex,vUV+e*vec2(-0.25,0.75),0.0).rgb);
    c+=stars(d)*smoothstep(0.02,0.25,d.y)/(1.0+6.0*au.g)+au;
    float disc=smoothstep(0.99986,0.99992,mu); vec3 mm=d*90.0; float mare=0.72+0.5*texture(uNoiseTex,mm.xy*0.11).r;
    c+=vec3(1.0,1.02,1.08)*disc*1.6*mare+vec3(0.16,0.22,0.34)*(pow(max(mu,0.0),900.0)*0.7);
  } else {
    float disc=smoothstep(0.999935,0.999968,mu);
    c+=uSunCol.rgb*(disc*150.0+pow(max(mu,0.0),2600.0)*7.0+pow(max(mu,0.0),260.0)*0.6);
  }
  o=finish(c,1.0);
}`;

export class Atmosphere {
  constructor() {
    this.bakeP = new Program('skybake', FS_VS, SKY_BAKE);
    this.skyP = new Program('sky', FS_VS, SKY_FS);
    this.auroraP = new Program('aurora', FS_VS, AURORA_FS);
    this.rt = new Target(256, 256, { color: [{ ...fmtHDR(), wrap: gl.CLAMP_TO_EDGE }] });
  }
  set(cond, L = light(cond)) {
    this.cond = cond;
    this.L = L;
    this.rt.bind();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.bakeP.use().set({ uSun: this.L.sun, uPower: cond.power, uMie: cond.mie, uNight: cond.night, uHorizon: cond.horizon });
    fullscreen();
    return this.L;
  }
  get tex() { return this.rt.tex; }
  // Once per frame at night, before the scene: the northern lights for a picture of w by h.
  glow(noise, w, h) {
    w = Math.max(32, Math.round(w / 3)); h = Math.max(32, Math.round(h / 3));
    if (!this.small || this.small.w !== w || this.small.h !== h) { if (this.small) this.small.free(); this.small = new Target(w, h, { color: [{ ...fmtHDR(), wrap: gl.CLAMP_TO_EDGE }] }); }
    this.small.bind();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.auroraP.use().set({ uNoiseTex: noise });
    fullscreen();
  }
  draw(noise) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.skyP.use().set({ uSkyTex: this.rt.tex, uNoiseTex: noise, uCirrus: this.cond.cirrus, uAuroraTex: this.cond.night ? this.small.tex : this.rt.tex });
    fullscreen();
    gl.depthMask(true); gl.depthFunc(gl.LESS);
  }
}
