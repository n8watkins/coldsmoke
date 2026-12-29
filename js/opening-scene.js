// The picture behind the loading boards: snow, trees, mountains, the rider in their own clothes, spray. A small renderer of its own, because
// the real one is what everybody is waiting for: eight short programs that are through the compiler in no time, one light, no targets but the
// two shadows, and the colours of the game's bluebird morning. It knows neither the page nor the game and runs in a worker or without one.
import { rng, sat, clamp, lerp, norm, sub, cross, add, mul, lookAt, ortho, mat4Mul, frustumPlanes, sphereInFrustum } from './math.js';
import { Noise } from './noise.js';
import { SPAN, FALL, SUN, FLAKES, STRIDE, ROWS, COLS, ground, slopeAt, plant, lens, aim } from './opening-ride.js';

const { sin, cos, abs, min, max, sqrt, PI } = Math, TAU = PI * 2, f = (x) => x.toFixed(4), v3 = (v) => `vec3(${v.map(f)})`;
const WIDE = 56; // metres to either side for which the shadows of the trees are painted
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
const vec3 L = ${v3(SUN)};
`;
const LIGHT = HEAD + `
uniform vec3 uEye; uniform vec4 uView; uniform sampler2D uNoise, uShade; uniform sampler2DShadow uNear; uniform mat4 uLight[2]; uniform vec3 uSun, uSky; uniform float uDay; out vec4 o; // uView: width and height in pixels, seconds, how much light the lens takes in; uDay: 0 the blue hour, 1 the morning
#define SUNLIGHT uSun
#define SKYLIGHT uSky
vec3 air(vec3 v){ // the sky, and what far things fade into
  float up = max(v.y,0.0), s = max(dot(v,L),0.0); vec3 c = mix(mix(vec3(0.40,0.47,0.80),vec3(0.80,1.00,1.30),uDay),mix(vec3(0.045,0.095,0.33),vec3(0.11,0.31,0.80),uDay),1.0-exp(-up*4.2)); c = mix(c,mix(vec3(1.15,0.56,0.50),vec3(1.70,1.22,0.78),uDay),0.72*exp(-up*5.5)*(0.22+0.78*s*s));
  return mix(c,mix(vec3(1.55,0.82,0.50),vec3(1.75,1.32,0.86),uDay),0.55*pow(s,7.0))+vec3(1.0,0.76,0.46)*(0.70*pow(s,40.0)+1.6*pow(s,220.0))*uDay*uDay;
}
vec3 far(vec3 c, vec3 p){ vec3 d = p-uEye; float l = length(d); d /= l; return mix(c,air(normalize(vec3(d.x,max(d.y,0.0)*0.4+0.03,d.z)))*0.96,1.0-exp(-pow(l*0.0036,1.25))); }
vec3 film(vec3 c){ // the same way from light to paint as every other shader in here
  vec2 q = gl_FragCoord.xy/uView.xy-0.5; c *= uView.w*(1.0-0.55*dot(q,q)); c = c*(2.51*c+0.03)/(c*(2.43*c+0.59)+0.14); c = pow(clamp(c,0.0,1.0),vec3(0.4545)); return mix(vec3(dot(c,vec3(0.3,0.59,0.11))),c,1.10);
}
float trees(vec3 p){ // along the light down to the plane the shadows are painted on
  float k = (p.y-${f(FALL)}*p.z)/(L.y-${f(FALL)}*L.z); vec2 q = vec2(p.x-L.x*k,-(p.z-L.z*k)); return mix(texture(uShade,vec2(q.x/${f(WIDE * 2)}+0.5,q.y/${f(SPAN)})).r,0.62,smoothstep(${f(WIDE - 10)},${f(WIDE)},abs(q.x)));
}
float self(vec3 p, float soft){ // the riders' own shadows, on them and on the snow: ours in the left half of the picture, the friend's in the right
  for (int j=0;j<2;j++) { vec3 q = (uLight[j]*vec4(p,1.0)).xyz*0.5+0.5; if (any(greaterThan(abs(q-0.5),vec3(0.49)))) continue; float s = 0.0; for (int i=0;i<5;i++) { float a = float(i)*2.4; vec2 u = q.xy+vec2(cos(a),sin(a))*soft*sqrt(float(i)); s += texture(uNear,vec3((u.x+float(j))*0.5,u.y,q.z)); } return s*0.2; }
  return 1.0;
}
`;

// ---- the slope ----
const LAND_VS = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aDip; uniform mat4 uVP; uniform vec3 uOff; out vec3 vP, vN; out float vDip;
void main(){ vP = aPos+uOff; vN = aNrm; vDip = aDip; gl_Position = uVP*vec4(vP,1.0); }`;
const LAND_FS = LIGHT + `
in vec3 vP, vN; in float vDip;
void main(){
  vec3 d = vP-uEye; float l = length(d); vec3 v = -d/l; vec4 a = texture(uNoise,vP.xz*vec2(0.21,0.13)), b = texture(uNoise,vP.xz*vec2(1.9,1.3)+a.xy*0.1), w = texture(uNoise,vP.xz*0.031);
  vec2 k = (a.yz-0.5)*0.42+(b.yz-0.5)*0.26*(1.0+1.6*vDip)+(w.yz-0.5)*0.30; vec3 n = normalize(vN+vec3(k.x,0.0,k.y));
  float shade = trees(vP)*self(vP+vN*0.02,0.004), lit = max(dot(n,L),0.0)*shade, open = 1.0-0.42*vDip;
  vec3 c = vec3(0.90,0.93,0.97)*(SUNLIGHT*lit*1.12+SKYLIGHT*(0.62+0.38*n.y)*open+vec3(0.10,0.13,0.19)*open*(1.0-shade));
  c += SUNLIGHT*shade*0.55*pow(max(dot(normalize(L+v),n),0.0),24.0)*smoothstep(-0.2,0.8,dot(-v,L)); // the glare across it, against the light
  float g = texture(uNoise,vP.xz*3.1).a; g = fract(g*7.0+dot(v,vec3(5.1,7.3,4.7))); c += SUNLIGHT*shade*1.8*smoothstep(0.965,1.0,g)*smoothstep(0.80,1.0,texture(uNoise,vP.xz*5.3+0.4).a)*smoothstep(26.0,5.0,l);
  o = vec4(film(far(c,vP)),1.0);
}`;
// ---- what stands behind it, and the sky ----
const HILL_VS = HEAD + `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; uniform mat4 uVP; uniform vec3 uEye; out vec3 vP, vN, vQ; void main(){ vQ = aPos; vP = aPos+uEye; vN = aNrm; gl_Position = uVP*vec4(vP,1.0); }`;
const HILL_FS = LIGHT + `
in vec3 vP, vN, vQ;
void main(){
  vec3 g = normalize(vN), w = abs(g); vec2 u = w.x > w.z ? vQ.zy : vQ.xy; vec4 a = texture(uNoise,u*vec2(0.0042,0.0026)), b = texture(uNoise,u*vec2(0.017,0.009)); vec3 n = normalize(g+vec3(a.y-0.5+0.6*(b.y-0.5),0.0,a.z-0.5+0.6*(b.z-0.5))*0.9);
  float rock = smoothstep(0.72,0.56,n.y+0.55*(a.x-0.5)+0.35*(b.x-0.5)); vec3 c = mix(vec3(0.88,0.92,0.98),vec3(0.16,0.17,0.21),rock*0.85);
  c *= SUNLIGHT*max(dot(n,L),0.0)*1.1*smoothstep(-0.05,0.25,dot(g,L))+SKYLIGHT*(0.62+0.3*n.y);
  vec3 d = normalize(vQ); float low = smoothstep(240.0,-120.0,vQ.y), away = smoothstep(900.0,3000.0,length(vQ.xz)); o = vec4(film(mix(c,air(normalize(vec3(d.x,max(d.y,0.0)*0.5+0.02,d.z))),1.0-(1.0-0.08-0.42*away)*(1.0-low))),1.0);
}`;
const FULL_VS = HEAD + 'out vec2 vUV; void main(){ vUV = vec2(gl_VertexID&1,gl_VertexID>>1)*4.0-1.0; gl_Position = vec4(vUV,1.0,1.0); }';
const SKY_FS = LIGHT + `in vec2 vUV; uniform vec3 uRay[3];
void main(){
  vec3 v = normalize(uRay[0]+uRay[1]*vUV.x+uRay[2]*vUV.y), c = air(v); float s = dot(v,L);
  if (v.y > 0.02) { vec2 q = v.xz/(v.y+0.12); float m = texture(uNoise,q*vec2(0.05,0.13)+0.2).x*0.65+texture(uNoise,q*vec2(0.16,0.31)).x*0.35; c = mix(c,vec3(1.05,1.0,0.96),0.42*smoothstep(0.52,0.82,m)*smoothstep(0.02,0.25,v.y)); }
  c += (vec3(9.0,7.0,4.6)*smoothstep(0.99955,0.99985,s)+vec3(1.0,0.8,0.55)*0.8*pow(max(s,0.0),700.0))*uDay*uDay; o = vec4(film(c),1.0);
}`;
// ---- trees ----
const TREE_AT = `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aAt; layout(location=3) in vec4 iPos; layout(location=4) in vec2 iMore; uniform mat4 uVP;
vec3 stand(vec3 p){ float c = cos(iMore.x), s = sin(iMore.x); return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x); }`;
const TREE_VS = HEAD + TREE_AT + `uniform float uTime; out vec3 vP, vN; out vec2 vAt; out float vK, vHigh;
void main(){ float wide = 0.85+0.4*iMore.y; vec3 p = stand(aPos*vec3(wide,1.0,wide))*iPos.w; p.x += sin(uTime*1.3+iMore.y*30.0)*0.012*aPos.y*aPos.y*iPos.w; vP = p+iPos.xyz; vN = stand(aNrm); vAt = aAt; vK = iMore.y; vHigh = aPos.y; gl_Position = uVP*vec4(vP,1.0); }`;
const TREE_FS = LIGHT + `
in vec3 vP, vN; in vec2 vAt; in float vK, vHigh;
void main(){
  float l = distance(vP,uEye), bough = step(0.0,vAt.y); vec4 a = texture(uNoise,vP.xy*0.9+vP.z*0.7+vK), b = texture(uNoise,vP.xz*2.3+vP.y*1.7);
  float comb = abs(fract(vAt.y*7.0+abs(vAt.x)*1.6+a.x)-0.5)*2.0; if (l < 70.0 && bough > 0.5 && abs(vAt.x) > 1.05-0.62*comb*smoothstep(70.0,40.0,l)-0.25*vAt.y) discard;
  vec3 n = normalize(vN+vec3(b.y-0.5,0.0,b.z-0.5)*0.9), v = normalize(uEye-vP); if (!gl_FrontFacing) n.y = -abs(n.y);
  float white = bough*smoothstep(0.42,0.60,n.y*0.62+0.42*(a.x-0.5)+0.5*(b.x-0.5)+0.20*vAt.y+0.10*vK-0.05-0.10*abs(vAt.x)); vec3 c = bough > 0.5 ? mix(vec3(0.026,0.056,0.046),vec3(0.070,0.125,0.070),vAt.y*b.x*1.4) : vec3(0.10,0.065,0.045); c = mix(c,vec3(0.86,0.90,0.96),white);
  float deep = mix(0.34,1.0,bough*smoothstep(-0.1,0.9,vAt.y)), lit = clamp(dot(n,L)*0.75+0.25,0.0,1.0)*smoothstep(0.0,0.6,deep), through = pow(max(dot(-v,L),0.0),4.0)*vAt.y*bough;
  c = c*(SUNLIGHT*lit*mix(0.45,1.0,trees(vP+L*1.2))+SKYLIGHT*deep*(0.95+0.35*n.y))+SUNLIGHT*through*mix(vec3(0.05,0.07,0.02),vec3(0.30),white)*0.8; o = vec4(film(far(c,vP)),1.0);
}`;
const FLAT = `vec4 flat_(vec3 p){ float k = (p.y-${f(FALL)}*p.z)/(L.y-${f(FALL)}*L.z); return vec4((p.x-L.x*k)/${f(WIDE)},-(p.z-L.z*k)/${f(SPAN / 2)}-1.0,0.0,1.0); }`;
const SHADE_VS = HEAD + TREE_AT + FLAT + 'void main(){ gl_Position = flat_(stand(aPos)*iPos.w+iPos.xyz); }', SHADE_FS = HEAD + 'out vec4 o; void main(){ o = vec4(0.06); }';
// ---- snow in the air ----
const FLAKE_VS = HEAD + `layout(location=0) in vec4 aPos; layout(location=1) in vec4 aMore; uniform mat4 uVP; uniform vec3 uEye, uRight, uUp, uKeep[2]; out vec2 vC; out vec3 vP; out vec4 vM; flat out float vLow;
void main(){ vec2 c = vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0; float d = distance(aPos.xyz,uEye), r = max(aPos.w,aMore.y*d*0.0011); vC = c; vP = aPos.xyz+(uRight*c.x+uUp*c.y)*r; vM = vec4(aMore.xyz,r); vLow = aMore.w; vM.x *= smoothstep(0.25,mix(1.6,0.6,aMore.y),d)*(aMore.x <= 0.0 ? 0.0 : 1.0);
  for (int i = 0; i < 2; i++) { vec3 q = uKeep[i]-uEye, e = aPos.xyz-uEye; float l = length(q), t = dot(e,q)/l; if (aMore.y < 0.5 && t > 0.0 && t < l+0.25) { float k = l/max(t,0.2); vM.x *= mix(0.05,1.0,smoothstep(0.55+0.6*r*k,1.15+r*k,length(e-q/l*t)*k)); } } // a cloud between one of them and the lens is thin: it may fly past them, but not hide them
  gl_Position = aMore.x <= 0.0 ? vec4(2.0,2.0,2.0,1.0) : uVP*vec4(vP,1.0); }`;
const FLAKE_FS = LIGHT + `uniform vec3 uTint; in vec2 vC; in vec3 vP; in vec4 vM; flat in float vLow;
void main(){
  float r = dot(vC,vC); if (r > 1.0) discard; vec3 v = normalize(vP-uEye); float a = vM.x, s = max(dot(v,L),0.0), shade = mix(0.35,1.0,trees(vP));
  if (vM.y < 0.5) { float t = vM.z*6.283; vec2 q = mat2(cos(t),sin(t),-sin(t),cos(t))*vC; vec4 m = texture(uNoise,q*0.17+vM.z*7.0), k = texture(uNoise,q*0.55+vM.z*3.0); a *= smoothstep(1.0,0.15,r+1.5*(m.x-0.5)+0.7*(k.x-0.5))*(0.55+0.9*k.w)*smoothstep(0.0,0.5*vM.w+0.03,vP.y-vLow); } else a *= smoothstep(1.0,0.2,r);
  if (a < 0.004) discard; vec3 n = vec3(0.0,1.0,0.0); float up = 0.5+0.5*dot(normalize(vec3(vC.x,vC.y,0.6)),vec3(L.x*0.5,0.8,0.3)); vec3 white = mix(vec3(dot(SUNLIGHT,vec3(0.36))),SUNLIGHT,0.38), c = uTint*(white*shade*(0.34+0.30*up+0.50*pow(s,5.0))+SKYLIGHT*0.80); if (vM.y > 0.5) c *= 1.3+9.0*shade*pow(0.5+0.5*sin(uView.z*(9.0+17.0*vM.z)+vM.z*91.0),14.0); o = vec4(film(far(c,vP))*a,a);
}`;
// ---- whoever rides ----
const SKIN = (bones, ski) => `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in uvec4 aBone; layout(location=3) in vec4 aWt; layout(location=4) in uvec4 aInfo; layout(location=5) in vec2 aUV;
uniform vec4 uBones[${bones * 3}], uBend, uWind; uniform vec3 uOrg; uniform mat4 uVP; uniform int uHide; vec3 wn; // uBend: nose and tail of the board, or of each ski
vec3 body(){
  ivec4 b = ivec4(aBone)*3; int part = int(aInfo.x); vec4 r0 = uBones[b.x]*aWt.x+uBones[b.y]*aWt.y+uBones[b.z]*aWt.z+uBones[b.w]*aWt.w, r1 = uBones[b.x+1]*aWt.x+uBones[b.y+1]*aWt.y+uBones[b.z+1]*aWt.z+uBones[b.w+1]*aWt.w, r2 = uBones[b.x+2]*aWt.x+uBones[b.y+2]*aWt.y+uBones[b.z+2]*aWt.z+uBones[b.w+2]*aWt.w;
  vec3 p = aPos, n = aNrm; ${ski || 'if (part >= 17 && part <= 19) { float a = max(abs(p.x)-0.35,0.0)/0.43; p.y += (p.x > 0.0 ? uBend.x : uBend.y)*a*a; }'}
  vec3 w = vec3(dot(r0,vec4(p,1.0)),dot(r1,vec4(p,1.0)),dot(r2,vec4(p,1.0))); wn = vec3(dot(r0.xyz,n),dot(r1.xyz,n),dot(r2.xyz,n));
  float loose = float(aInfo.z)/255.0*(part == 23 || part == 24 ? 2.2 : 1.0), ph = dot(aPos,vec3(23.0,31.0,19.0)); w += loose*(wn*0.0075*(sin(uWind.w*31.0-ph)+0.6*sin(uWind.w*47.0-ph*1.7))+uWind.xyz*0.010*(0.6+0.4*sin(uWind.w*9.0+ph*0.4)));
  if ((uHide>>part&1) != 0) w = vec3(1.0e6); return w;
}
`;
const RIDER_VS = (n, ski) => HEAD + SKIN(n, ski) + 'out vec3 vP, vQ, vN, vB, vBN; out vec4 vX; flat out int vPart; void main(){ vQ = body(); vP = vQ+uOrg; vN = wn; vB = aPos; vBN = aNrm; vX = vec4(aUV,vec2(aInfo.yw)/255.0); vPart = int(aInfo.x); gl_Position = vQ.x > 1.0e5 ? vec4(2.0,2.0,2.0,1.0) : uVP*vec4(vP,1.0); }';
const CAST_VS = (n, ski) => HEAD + SKIN(n, ski) + 'void main(){ vec3 p = body(); gl_Position = p.x > 1.0e5 ? vec4(2.0,2.0,2.0,1.0) : uVP*vec4(p+uOrg,1.0); }', CAST_FS = HEAD + 'void main(){}';
// The clothes in short: what rider.js paints in detail, as far as one can see it from five metres. Parts have the numbers of PART in sdf.js.
const RIDER_FS = (ski) => LIGHT + `
in vec3 vP, vQ, vN, vB, vBN; in vec4 vX; flat in int vPart; uniform vec3 uPal[16]; uniform int uCut; uniform sampler2D uArt; uniform vec4 uBalls[9]; uniform float uThere;
#define A uPal[0]
#define B uPal[1]
#define C uPal[2]
float pw; float fill(float d){ return clamp(0.5-d/pw,0.0,1.0); } float line(float d, float w){ return fill(abs(d)-w); } float zig(float x, float p){ return abs(fract(x/p)-0.5)*2.0; }
vec3 jacket(vec3 p, float t, bool arm, bool front){ // by the number of the cut, as shellCut and wonCut have them
  float x = p.x, y = p.y, ax = abs(x), d; vec3 a = A;
  if (uCut == 0) { d = arm ? t-0.118 : (front ? 1.268+0.34*ax : 1.262+0.16*ax)-y; a = mix(a,B,fill(d)); a = mix(a,C,line(d-0.013,0.0095)); a = mix(a,C,arm ? fill(0.392-t) : fill(max(abs(p.z+0.012)-mix(0.070,0.004,smoothstep(0.86,1.19,y)),0.12-ax))); }
  else if (uCut == 1) { d = arm ? abs(t-0.205)-0.066 : abs(y-(1.168+0.10*ax))-0.072; a = mix(a,B,fill(d)); a = mix(a,C,line(d-0.008,0.0058)); }
  else if (uCut == 2) { d = arm ? sign(x) : abs(0.62*(y-1.355)+0.78*(sign(x)*atan(ax,abs(p.z+0.012))*0.16+0.155))-0.052; a = mix(a,B,fill(d)); a = arm ? mix(a,x < 0.0 ? A : B,line(t-0.40,0.011)) : mix(a,C,line(d-0.013,0.0035)); }
  else if (uCut == 3 || uCut == 5) { d = arm ? t-0.300+(zig(p.z+0.5,0.092)-0.5)*0.037 : 1.150-(zig(x+0.5,0.092)-0.5)*0.046-y; if (uCut == 5) d = -d; a = mix(a,B,fill(d)); a = mix(a,C,line(d-0.016,0.0125)); a = mix(a,uPal[7],line(d-0.040,0.0065)); }
  else if (uCut == 4) { vec2 c = fract((arm ? vec2(p.z+0.23,t+0.046) : vec2(atan(x,p.z+0.012)*0.19,y))/0.092); float u = fill((abs(c.x-0.5)-0.25)*0.092), w = fill((abs(c.y-0.5)-0.25)*0.092); a *= 1.0-0.47*(u+w); }
  else if (uCut == 6) { d = 1.0; for (int i=0;i<4;i++) d = min(d,abs(1.300-float(i)*0.046-0.62*abs(ax-0.085)-y)-0.0034); if (arm) d = abs(abs(t-0.20)-0.014)-0.0032; a = mix(A*0.75,B,fill(d)); }
  else a = mix(a,B,arm || !front ? 0.0 : fill((length(vec2(x/0.150,(y-1.02)/0.265))-1.0)*0.14));
  if (!arm && front && uCut < 7) a = mix(a,uCut == 0 || uCut == 4 ? C : uCut == 6 ? A*0.5 : uCut == 3 || uCut == 5 ? uPal[7] : B,line(x,0.019)*step(y,1.47)); return a;
}
void main(){
  if (uThere < 1.0 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))) >= uThere) discard;
  vec3 dx = dFdx(vQ), dy = dFdy(vQ), v = normalize(uEye-vP), g = normalize(vN), P = vB, bn = normalize(vBN); if (dot(g,v) < -0.15) g = -g; pw = max(0.6*(length(dFdx(vB))+length(dFdy(vB))),1.0e-4);
  float bump = 1.0, gloss = 0.0, soft = 0.45, y = P.y; vec3 a = vec3(0.04); vec4 q = texture(uNoise,P.xy*1.9+P.z*1.3), q2 = texture(uNoise,P.zy*4.1+P.x*2.7);
  switch (vPart) {
    case 0: a = jacket(P,vX.x,vX.w > 0.5,bn.z > 0.0); a *= 1.0-0.35*line(y-0.866,0.0015); break;
    case 1: a = uCut == 7 ? A : uCut == 1 ? B : uCut == 3 ? C : uPal[4]*0.8+C*0.2; break;
    case 2: a = uCut == 0 || (uCut > 2 && uCut < 6) ? B : A; break;
    case 3: a = uCut == 1 || uCut > 5 ? A : B; break;
    case 4: { a = uCut == 5 || uCut == 7 ? A : uPal[3]; float t = vX.x, so = vX.y, u = atan(so,P.z)*0.098; if (uCut != 7) { a = mix(a,uCut == 5 ? uPal[3] : uPal[4],max(fill(max(abs(t-0.415)-0.098,abs(u)-0.112))*0.85,fill(0.655-t)*step(so,0.0))); a = mix(a,a*1.35,fill(max(abs(u-0.16)-0.066,abs(t-0.262)-0.078))); a *= 1.0-0.4*line(u-0.158,0.0016); } } break;
    case 5: a = y < 0.034 ? vec3(0.03) : mix(uPal[12],uPal[13],step(0.12,abs(P.z-0.06))); a = mix(a,A,line(y-0.204,0.008)); soft = 0.1; gloss = 0.15; break;
    case 6: a = vX.y > 0.004 ? uPal[11] : uPal[10]; if (uCut == 7) a = A; break;
    case 7: a = uPal[5]; a = mix(a,uPal[6],line(abs(P.x)-0.030-0.020*sin(atan(P.z,y-1.655)*0.9),0.0085)*step(1.64,y)); soft = 0.0; gloss = 0.5; bump = 0.0; break;
    case 8: break;
    case 9: a = uPal[7]; soft = 0.8; break;
    case 10: a = uPal[8]; a = mix(a,uPal[4]*0.7,fill(y-0.997)); a = mix(a,uPal[9],bn.z < -0.35 ? max(line(y-1.233+0.5*P.x*P.x*6.0,0.005),line(max(abs(P.x)-0.07,abs(y-1.085)-0.066),0.004)) : 0.0); break;
    case 11: a = uPal[8]*1.15; break;
    case 13: case 25: a = uCut == 2 ? A : C; a = mix(a,uCut == 0 ? B : uPal[6],step(0.8,abs(vX.y-0.5)*2.0)); break;
    case 14: a = vec3(0.0); break;
    case 15: a = mix(vec3(0.045),uCut == 1 || uCut == 2 || uCut == 6 ? B : uCut == 3 || uCut == 5 ? C : A,fill(abs(y-0.218)-0.0135)); gloss = 0.2; break;
    case 17: case 18: { vec2 uv; ${ski
    ? 'float side = P.x > 0.0 ? 0.0 : 0.5; vec2 s = vec2(P.z-0.045,sign(P.x)*0.158-P.x)*vec2(0.58,vPart == 17 ? 6.9 : -6.9)+0.5; uv = vec2(s.x,(s.y*0.5+side)*0.390625);'
    : 'uv = vec2(P.x*0.641+0.5,(P.z*(vPart == 17 ? 3.279 : -3.279)+0.5)*0.390625);'} a = texture(uArt,uv+vec2(0.0,vPart == 17 ? 0.0 : 0.3984)).rgb; a *= a; soft = 0.0; gloss = 0.6; bump = 0.0; } break;
    case 19: a = vX.w > 0.5 ? uPal[13]*0.5 : vec3(0.5); gloss = 0.5; soft = 0.0; break;
    case 21: a = mix(uPal[5],uPal[6],vX.w > 0.5 ? fill(abs(vX.y-0.075)-0.014-0.012*zig(vX.x*0.125+1.0,0.0436)) : fill(abs(vX.y-0.073)-0.007)); a *= 0.8+0.2*zig(vX.x*0.125,0.0109); soft = 0.7; break;
    case 22: a = vX.x < 1.5 ? uPal[6] : A; if (vX.x > 1.5 && vX.x < 2.5) a = mix(a,B,fill((length((P-vec3(0.0,1.730,0.142))/vec3(0.044,0.030,0.036))-1.0)*0.03)); soft = 0.9; bump = 2.0; break;
    case 23: { float s = fract((vX.w > 0.5 ? vX.y*vX.w*0.62 : vX.x*1.3)/0.155); a = s > 0.06 && s < 0.42 ? A : s > 0.5 && s < 0.56 || s > 0.92 && s < 0.98 ? C : B; soft = 0.8; } break;
    case 24: a = bn.z > 0.0 && vX.y > 0.13 ? B*0.85 : mix(A,B,fill(0.2*(min(1.0-abs(vX.x),(1.0-vX.y)*1.6)-0.075))); soft = 0.55; break;
    case 28: a = vX.x < 0.5 ? mix(uPal[13],A,step(0.62,vX.y)*step(vX.y,0.80)) : vec3(0.04); gloss = 0.4; soft = 0.0; break;
  }
  float hgt = ((q.x-0.5)*0.020+(q2.x-0.5)*0.007)*bump*(vPart == 0 || vPart == 4 || vPart == 3 || vPart == 10 || vPart > 20 ? 1.0 : 0.35);
  vec3 r1 = cross(dy,g), r2 = cross(g,dx); float det = dot(dx,r1); vec3 n = normalize(abs(det)*g-sign(det)*(dFdx(hgt)*r1+dFdy(hgt)*r2));
  float dust = smoothstep(0.62,0.80,q2.x+0.25*g.y+(vPart > 14 && vPart < 20 ? 0.05 : 0.42*smoothstep(0.50,0.02,y)-0.10))*(vPart == 4 || vPart == 5 || vPart == 15 || vPart == 16 || vPart == 17 ? 0.85 : 0.0); a = mix(a,vec3(0.86,0.90,0.95),dust); gloss *= 1.0-dust; // snow that has stuck
  float open = vX.z; for (int i=0;i<9;i++) { vec3 d = uBalls[i].xyz-vQ; float r = uBalls[i].w, l2 = dot(d,d); open *= 1.0-0.80*clamp(dot(n,d)/sqrt(l2),0.0,1.0)*min(r*r/max(l2,r*r*0.8),1.0); }
  float nl = dot(n,L), nv = max(dot(n,v),0.04), shade = trees(vP)*(dot(g,L) > -0.2 ? self(vP+g*0.018+L*0.012,0.0022) : 0.0), fres = pow(1.0-nv,5.0); vec3 sky = mix(vec3(0.52,0.55,0.62),SKYLIGHT*1.05,0.5+0.5*n.y)*open, h = normalize(L+v), c; // from below it is the snow that shines
  vec3 r = reflect(-v,n), env = mix(vec3(0.75,0.78,0.86),air(r),smoothstep(-0.12,0.06,r.y+0.10*texture(uNoise,vec2(atan(r.x,r.z)*0.5,0.4)).x));
  if (vPart == 14) c = env*(mix(uPal[14],uPal[15],smoothstep(0.05,1.0,(1.0-nv)*0.95+0.30-0.32*vX.y))*1.1+0.05+0.5*fres)+SUNLIGHT*shade*pow(max(dot(n,h),0.0),300.0)*2.0;
  else {
    c = a*(SUNLIGHT*max(nl,0.0)*shade*0.80+sky)+mix(vec3(1.0),a,0.6)*soft*pow(1.0-nv,3.0)*(sky*0.55+SUNLIGHT*shade*max(nl,0.0)*0.22);
    float back = max(dot(-v,L),0.0); c += SUNLIGHT*mix(a,vec3(1.0),0.3)*back*back*pow(1.0-nv,3.0)*1.5*trees(vP)*open; // the edge of light round somebody who stands against the sun
    c += gloss*(env*(0.05+0.95*fres)*open+SUNLIGHT*shade*pow(max(dot(n,h),0.0),120.0)*1.4);
  }
  o = vec4(film(far(c,vP)),1.0);
}`;

const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const ROLES = ['main', 'second', 'accent', 'pant', 'pant2', 'shell', 'shell2', 'neck', 'pack', 'pack2', 'mitt', 'palm', 'boot', 'boot2', 'lensA', 'lensB'];

export const LIKE = { alpha: false, antialias: true, powerPreference: 'high-performance' }; // the first to ask a canvas for its context decides what it is like
export class Scene {
  // canvas: of the page or OffscreenCanvas. Throws where there is no WebGL 2.
  // stills: it is for pictures without anybody, on a machine that has little to spare.
  constructor(canvas, stills = false) {
    const gl = this.gl = canvas.getContext('webgl2', LIKE); if (!gl) throw new Error('no WebGL 2');
    this.canvas = canvas; this.light = new Float32Array(32); this.day = 1;
    this.p = { land: this.program(LAND_VS, LAND_FS), hill: this.program(HILL_VS, HILL_FS), sky: this.program(FULL_VS, SKY_FS), tree: this.program(TREE_VS, TREE_FS), shade: this.program(SHADE_VS, SHADE_FS), ...(!stills && { flake: this.program(FLAKE_VS, FLAKE_FS) }) }; // all handed over before the first is asked for
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.fine = stills ? 0.5 : 1; this.noise(); this.slope(); this.hills(); this.wood();
    this.puffs = this.mesh([[0, 4, new Float32Array(FLAKES * STRIDE), 32, 0, 1], [1, 4, null, 32, 16, 1]], null, true);
    this.belt = new Float32Array(241 * 4 * 35); this.beltIdx = new Uint16Array(241 * 4 * 24); this.tracks = this.mesh([[0, 3, this.belt, 28, 0], [1, 3, null, 28, 12], [2, 1, null, 28, 24]], this.beltIdx, true); // two of them, two skis each
    this.cast = this.target(2048, 1024, true); this.there = 0;
  }

  // ---- tools ----
  program(vs, fs) {
    const { gl } = this, p = gl.createProgram(), all = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p); return { p, all, u: null };
  }
  use(k, vals = {}) {
    const { gl } = this, it = k.p ? k : this.p[k];
    if (!it.u) {
      if (!gl.getProgramParameter(it.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(it.all.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(it.p));
      it.u = {}; gl.useProgram(it.p); for (let i = 0, n = gl.getProgramParameter(it.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name, type, size } = gl.getActiveUniform(it.p, i), key = name.replace('[0]', ''); it.u[key] = [gl.getUniformLocation(it.p, name), type, size]; }
      ['uNoise', 'uShade', 'uNear', 'uArt'].forEach((n, i) => it.u[n] && gl.uniform1i(it.u[n][0], i));
    }
    gl.useProgram(it.p);
    for (const o of [this.shared, vals]) for (const n in o) { const u = it.u[n], v = o[n]; if (!u) continue; const [at, type] = u; type === gl.FLOAT_MAT4 ? gl.uniformMatrix4fv(at, false, v) : type === gl.FLOAT_VEC4 ? gl.uniform4fv(at, v) : type === gl.FLOAT_VEC3 ? gl.uniform3fv(at, v) : type === gl.FLOAT ? gl.uniform1f(at, v) : gl.uniform1i(at, v); }
  }
  // attrs: [place, how many, data, stride, offset, one for each instance, type]. Without data it reads the buffer before it.
  mesh(attrs, index, often = false) {
    const { gl } = this, vao = gl.createVertexArray(), use = often ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW, bufs = []; gl.bindVertexArray(vao);
    for (const [at, n, data, stride = 0, off = 0, each = 0, type = gl.FLOAT, whole = false] of attrs) {
      if (data) { bufs.push(gl.createBuffer()); gl.bindBuffer(gl.ARRAY_BUFFER, bufs.at(-1)); gl.bufferData(gl.ARRAY_BUFFER, data, use); }
      gl.enableVertexAttribArray(at); whole ? gl.vertexAttribIPointer(at, n, type, stride, off) : gl.vertexAttribPointer(at, n, type, type !== gl.FLOAT, stride, off); gl.vertexAttribDivisor(at, each);
    }
    if (index) { const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, use); bufs.push(ib); }
    gl.bindVertexArray(null); return { vao, bufs, n: index?.length, type: index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
  }
  draw(m, n = m.n, inst = 0, first = 0) { const { gl } = this; gl.bindVertexArray(m.vao); inst ? gl.drawElementsInstanced(gl.TRIANGLES, n, m.type, first, inst) : gl.drawElements(gl.TRIANGLES, n, m.type, first); }
  texture(unit, w, h, ifmt, fmt, type, data, { wrap = this.gl.REPEAT, mips = true, compare = false } = {}) {
    const { gl } = this, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); data?.getContext ? gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, fmt, type, data) : gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (compare) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); if (mips) gl.generateMipmap(gl.TEXTURE_2D); return t;
  }
  target(w, h, deep) {
    const { gl } = this, fb = gl.createFramebuffer(), t = deep ? this.texture(2, w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, { wrap: gl.CLAMP_TO_EDGE, mips: false, compare: true }) : this.texture(1, w, h, gl.R8, gl.RED, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, deep ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); gl.clearColor(1, 1, 1, 1); gl.clear(deep ? gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT); return { fb, t, w, h };
  }

  // ---- what stands ----
  noise() { // hills of every size that join up at the edges, their two slopes, and a grain
    const N = 256, r = rng(5), h = new Float32Array(N * N), out = new Uint8Array(N * N * 4), ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    for (let n = 4, a = 0.5; n < N; n *= 2, a *= 0.54) { const g = Float32Array.from({ length: n * n }, () => r() - 0.5); for (let y = 0; y < N; y++) { const v = y * n / N, j = v | 0, t = ease(v - j), y0 = j * n, y1 = ((j + 1) % n) * n; for (let x = 0; x < N; x++) { const u = x * n / N, i = u | 0, k = ease(u - i), i1 = (i + 1) % n, p = g[y0 + i] + (g[y0 + i1] - g[y0 + i]) * k, q = g[y1 + i] + (g[y1 + i1] - g[y1 + i]) * k; h[y * N + x] += a * (p + (q - p) * t); } } }
    for (let i = 0; i < N * N; i++) { const x = i % N, y = i - x; out[i * 4] = 255 * sat(0.5 + h[i] * 0.95); out[i * 4 + 1] = 128 + 900 * clamp(h[y + ((x + 255) & 255)] - h[y + ((x + 1) & 255)], -0.14, 0.14); out[i * 4 + 2] = 128 + 900 * clamp(h[(i + N * N - N) % (N * N)] - h[(i + N) % (N * N)], -0.14, 0.14); out[i * 4 + 3] = r() * 255; }
    const { gl } = this; this.texture(0, N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, out);
  }
  slope() { // rows close together at a lip, columns close together where they ride
    const rows = ROWS, cols = COLS;
    const n = cols.length, v = new Float32Array(rows.length * n * 6), idx = new Uint32Array((rows.length - 1) * (n - 1) * 6); let k = 0, i = 0;
    for (const s of rows) for (const x of cols) { const q = slopeAt(x, s, abs(x) > 20 ? 1 : 0.45); v[k++] = x; v[k++] = ground(x, s); v[k++] = -s; v[k++] = q[0]; v[k++] = q[1]; v[k++] = q[2]; }
    for (let a = 0; a < rows.length - 1; a++) for (let b = 0; b < n - 1; b++) { const p = a * n + b; idx.set([p, p + 1, p + n, p + 1, p + n + 1, p + n], i); i += 6; }
    this.land = Object.assign(this.mesh([[0, 3, v, 24, 0], [1, 3, null, 24, 12]], idx), { rows, each: (n - 1) * 6 });
  }
  hills() { // round the lens, wherever that is: they are too far away to come any nearer. Summits by hand: which way (0 down the hill, -90 to their left), how far, how high, how broad
    const N = new Noise(11), W = 480, H = 30, v = new Float32Array((W + 1) * (H + 1) * 6), idx = new Uint16Array(W * H * 6), at = [];
    const tops = [[-90, 1800, 860, 980], [-68, 2300, 700, 900], [-114, 2200, 820, 900], [-136, 1700, 560, 700], [-42, 2000, 520, 800], [-17, 2500, 760, 1000], [6, 2100, 330, 800], [30, 2300, 520, 900], [60, 1900, 480, 800], [96, 1800, 560, 900], [140, 2000, 560, 900], [180, 2100, 640, 900], [-160, 2300, 560, 900]].map(([a, r, h, w], i) => [sin(a / 360 * TAU) * r, -cos(a / 360 * TAU) * r, h, w, i * 1.7]);
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const a = (i % W) / W * TAU, r = 1000 + 1700 * j / H, x = sin(a) * r, z = -cos(a) * r, bend = 150 * N.n2(x * 0.0022, z * 0.0022), rough = N.ridged(x * 0.0021 + 3.1, z * 0.0021 + 7.7, 5); let y = 0;
      for (const [px, pz, h, w, k] of tops) { const dx = x - px + bend, dz = z - pz - bend, d = Math.hypot(dx, dz) / w, t = Math.atan2(dx, dz); if (d < 1.25) y = max(y, h * (1 - d * (1 - 0.22 * abs(sin(t * 1.5 + k)) ** 0.6)) ** 1.12 || 0); }
      at.push([x, -170 + y * (0.80 + 0.42 * rough) + 90 * rough, z]);
    }
    at.forEach((p, k) => { const j = k / (W + 1) | 0, i = k % (W + 1), l = at[j * (W + 1) + (i + W - 1) % W], r = at[j * (W + 1) + (i + 1) % W], u = at[max(j - 1, 0) * (W + 1) + i], o = at[min(j + 1, H) * (W + 1) + i], n = norm(cross(sub(r, l), sub(o, u))); v.set([...p, ...n], k * 6); });
    for (let j = H - 1, k = 0; j >= 0; j--) for (let i = 0; i < W; i++, k += 6) { const p = j * (W + 1) + i; idx.set([p, p + 1, p + W + 1, p + 1, p + W + 2, p + W + 1], k); }
    this.peaks = this.mesh([[0, 3, v, 24, 0], [1, 3, null, 24, 12]], idx);
  }
  // A spruce one metre tall: boughs in rings, each folded along its middle and hanging. few: rings of zigzag for those further off.
  spruce(few) {
    const r = rng(few ? 4 : 9), v = [], idx = [], put = (p, n, u, w) => { v.push(...p, ...norm(n), u, w); return v.length / 8 - 1; }, rings = few ? 11 : 24;
    for (let k = 0; k < rings; k++) {
      const t = k / (rings - 1), y = 0.07 + 0.87 * t ** 0.92, wide = 0.205 * (1 - t) ** 0.82 + 0.016, n = few ? 6 : max(5, Math.round(10 - 5 * t)), turn = r() * TAU;
      if (few) { const top = put([0, y + 0.10 * (1 - t) + 0.045, 0], [0, 1, 0], 0, 0.05), ring = []; for (let i = 0; i < n * 2; i++) { const a = turn + i / n * PI, w = wide * (i % 2 ? 0.55 : 0.92 + 0.3 * r()), s = sin(a), c = cos(a); ring.push(put([s * w, y - w * (i % 2 ? 0.30 : 0.52), c * w], [s, 0.62, c], 0, i % 2 ? 0.25 : 1)); } ring.forEach((p, i) => idx.push(top, p, ring[(i + 1) % ring.length])); continue; }
      for (let i = 0; i < n; i++) {
        const a = turn + (i + 0.7 * r()) / n * TAU, long = wide * (0.78 + 0.45 * r()), s = sin(a), c = cos(a), rise = 0.10 - 0.05 * t, hang = 0.40 + 0.25 * r() - 0.5 * t, half = min(0.27 * long + 0.008, 0.036), y0 = y + 0.012 * r();
        const P = (o, side, drop) => [s * o + c * side, y0 + rise * long - hang * long * (o / long) ** 1.6 - drop, c * o - s * side], Nn = (side, up) => [s * 0.55 + c * side, up, c * 0.55 - s * side];
        const base = put(P(0.05 * long, 0, 0), Nn(0, 1), 0, 0), l = put(P(0.52 * long, -half, half * 0.55), Nn(-0.7, 0.8), -1, 0.5), m = put(P(0.55 * long, 0, 0), Nn(0, 1), 0, 0.55), q = put(P(0.52 * long, half, half * 0.55), Nn(0.7, 0.8), 1, 0.5), tip = put(P(long, 0, 0), Nn(0, 0.7), 0, 1);
        idx.push(base, m, l, base, q, m, l, m, tip, m, q, tip);
      }
    }
    for (const [o0, y0, o1, y1, v0, v1] of few ? [[0.013, -0.02, 0.010, 0.12, -1, -1]] : [[0.013, -0.02, 0.010, 0.14, -1, -1], [0.046, 0.07, 0.004, 0.93, 0.15, 0.45]]) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, b = (i + 1) / 7 * TAU, q = [[a, o0, y0, v0], [b, o0, y0, v0], [b, o1, y1, v1], [a, o1, y1, v1]].map(([w, o, y, k]) => put([sin(w) * o, y, cos(w) * o], [sin(w), 0.4, cos(w)], 0, k)); idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); } // the trunk, and the thick of it
    return this.mesh([[0, 3, new Float32Array(v), 32, 0], [1, 3, null, 32, 12], [2, 2, null, 32, 24], [3, 4, new Float32Array(1500 * 6), 24, 0, 1], [4, 2, null, 24, 16, 1]], new Uint16Array(idx), true);
  }
  wood() {
    const { gl } = this, all = this.trees = plant(), near = this.spruceNear = this.spruce(false), far = this.spruceFar = this.spruce(true); this.lists = [near, far].map((m) => ({ m, data: new Float32Array(1500 * 6), n: 0 }));
    const cap = gl.getParameter(gl.MAX_TEXTURE_SIZE), { fb, w, h } = this.shade = this.target(1024 * this.fine, min(4096 * this.fine, cap), false); // once and for all: neither the sun nor a tree goes anywhere
    this.use('shade'); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); const list = this.lists[1], flush = () => { this.fill(list); this.draw(far, far.n, list.n); list.n = 0; };
    for (const t of all) if (abs(t.x) < WIDE + 26) for (const o of t.s < 50 ? [0, SPAN] : t.s > SPAN - 50 ? [0, -SPAN] : [0]) { this.stand(list, t, o); if (list.n === 1500) flush(); }
    if (list.n) flush(); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE1); gl.generateMipmap(gl.TEXTURE_2D);
  }
  stand(list, t, o) { if (list.n < 1500) list.data.set([t.x, t.y - FALL * o, -t.s - o, t.h, t.a, t.k], list.n++ * 6); }
  fill(list) { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, list.m.bufs[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, list.data, 0, list.n * 6); }

  // body: the arrays rider.js makes, one set for each mesh. outfit: from dress(). art: a canvas with the board on it.
  // mate: { outfit, art } of the friend, who has the same body and nothing on but what everybody has.
  dress({ meshes, outfit, art, bones, ski, hide, tint, mate }) {
    const { gl } = this, U8 = gl.UNSIGNED_BYTE; const pal = (o) => new Float32Array(ROLES.flatMap((r) => linear(o[r]))); this.figure = { hide, cut: outfit.cut, pal: pal(outfit), art: 3, ski: !!ski, meshes: meshes.map((b) => this.mesh([[0, 3, b.pos.subarray(0, b.n * 3)], [1, 3, b.nrm.subarray(0, b.n * 4), 8, 0, 0, gl.SHORT], [2, 4, b.bone.subarray(0, b.n * 4), 0, 0, 0, U8, true], [3, 4, b.wt.subarray(0, b.n * 4), 0, 0, 0, U8], [4, 4, b.info.subarray(0, b.n * 4), 0, 0, 0, U8, true], [5, 2, b.uv.subarray(0, b.n * 2)]], b.idx.subarray(0, b.i))) };
    if (tint && tint !== 'rainbow') this.tint = tint.map((c) => 0.35 + 0.65 * c);
    this.p.rider ||= this.program(RIDER_VS(bones, ski), RIDER_FS(ski)); this.p.cast ||= this.program(CAST_VS(bones, ski), CAST_FS); this.texture(3, 0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, art);
    if (mate) { this.mate = { hide: 0, cut: mate.outfit.cut, pal: pal(mate.outfit), art: 4, ski: !!ski, meshes: this.figure.meshes.slice(0, 1) }; this.texture(4, 0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, mate.art); }
  }

  // ---- one picture ----
  // The tracks: a narrow strip for each board, or ski, five points across, down into the snow and out again.
  furrow(ride) {
    const { belt, beltIdx, gl } = this; let n = 0, k = 0;
    for (const { trail, lanes } of [ride, ride.mate]) for (let l = 0; l < lanes.length; l++) trail.forEach((p, i) => {
      if (!p) return; const row = n / 7; belt.set(lanes.length > 1 ? p.subarray(l * 35, l * 35 + 35) : p, n); n += 35;
      if (i && trail[i - 1]) for (let c = 0; c < 4; c++) { const a = row - 5 + c; beltIdx[k++] = a; beltIdx[k++] = a + 1; beltIdx[k++] = a + 5; beltIdx[k++] = a + 1; beltIdx[k++] = a + 6; beltIdx[k++] = a + 5; }
    });
    gl.bindVertexArray(this.tracks.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.tracks.bufs[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, belt, 0, n); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, beltIdx, 0, k); this.tracks.n = k;
  }
  // at: where in the picture the rider belongs, -1 to 1 right and up. there: how much of them has turned up yet, 0..1.
  // view: another lens than the one that follows them, { eye, look, fov }.
  paint(ride, w, h, { at = [0, 0], there = 1, view = null } = {}) {
    const { gl, canvas, figure } = this, tall = w / h, t = ride.time; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const { eye, see, wide, vp, far } = aim(view || lens(ride.s, tall), tall, at, view ? 0 : t); this.vp = vp; this.far = far;
    const planes = frustumPlanes(this.vp), k = Math.tan(wide / 2), x = [see[0], see[4], see[8]], y = [see[1], see[5], see[9]], z = [see[2], see[6], see[10]];
    const d = this.day, dusk = (a, b) => a.map((v, i) => lerp(v, b[i], d)); this.shared = { uVP: this.vp, uEye: eye, uView: [w, h, t, 0.62 + 0.16 * (1 - d)], uTime: t, uLight: this.light, uDay: d, uSun: dusk([0.92, 0.42, 0.34], [3.05, 2.45, 1.72]), uSky: dusk([0.27, 0.38, 0.80], [0.40, 0.56, 0.88]) };
    const us = figure && there > 0 ? [[ride, figure], ...(this.mate ? [[ride.mate, this.mate]] : [])] : []; this.light.fill(0); this.light[12] = this.light[28] = 9; this.light[15] = this.light[31] = 1; // nobody in it: far off to the side
    if (us.length) { // the shadows first
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cast.fb); gl.viewport(0, 0, 2048, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
      us.forEach(([{ pose, R }, it], i) => {
        const o = add(pose.origin, [0, 0.8, 0]), m = mat4Mul(ortho(-2.1, 2.1, -2.1, 2.1, 0.1, 24), lookAt(add(o, mul(SUN, 8)), o, [0, 1, 0]), this.light.subarray(i * 16, i * 16 + 16)); it.skin = { uBones: pose.m, uOrg: pose.origin, uBend: it.ski ? pose.bends : [pose.flex[0], pose.flex[1], 0, 0], uWind: [...mul(R.vel, -1 / max(R.speed, 1)), pose.clock % 200] };
        gl.viewport(i * 1024, 0, 1024, 1024); this.use('cast', { ...it.skin, uVP: m, uHide: it.hide }); this.body('cast', it);
      }); gl.enable(gl.CULL_FACE);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
    for (const [who, it] of us) { this.use('rider', { ...it.skin, uHide: it.hide, uPal: it.pal, uCut: it.cut, uArt: it.art, uBalls: who.pose.balls, uThere: there }); this.body('rider', it); } gl.enable(gl.CULL_FACE);
    // Trees: those nearby bough by bough, the others in outline, and none that nobody can see.
    for (const l of this.lists) l.n = 0; for (const q of this.trees) for (let o = -SPAN; o <= SPAN; o += SPAN) { const dz = -q.s - o - eye[2], d = Math.hypot(q.x - eye[0], dz); if (d < 260 && sphereInFrustum(planes, q.x, q.y - FALL * o + q.h / 2, -q.s - o, q.h * 0.55)) this.stand(this.lists[d < 42 ? 0 : 1], q, o); }
    gl.disable(gl.CULL_FACE); this.use('tree'); for (const l of this.lists) if (l.n) { this.fill(l); this.draw(l.m, l.m.n, l.n); } gl.enable(gl.CULL_FACE);
    // The slope: only the rows between a little behind the lens and where the haze has all of it.
    const { rows, each } = this.land, up = z[2] > 0 ? 40 : 330, down = z[2] > 0 ? 330 : 40, s = -eye[2]; this.use('land');
    for (let o = -SPAN; o <= SPAN; o += SPAN) { let a = rows.findIndex((q) => q + o > s - up), b = rows.findIndex((q) => q + o > s + down); if (a < 0) continue; a = max(a - 1, 0); if (b < 0) b = rows.length - 1; if (b <= a) continue; gl.uniform3f(this.p.land.u.uOff[0], 0, -FALL * o, -o); this.draw(this.land, (b - a) * each, 0, a * each * 4); }
    this.furrow(ride); gl.uniform3f(this.p.land.u.uOff[0], 0, 0, 0); if (this.tracks.n) { gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -8); this.draw(this.tracks); gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.CULL_FACE); } // as good as on the snow, so that nothing that lies there is under it
    this.use('sky', { uRay: [...sub(add(mul(x, at[0] * k * tall), mul(y, at[1] * k)), z), ...mul(x, k * tall), ...mul(y, k)] }); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(false); gl.depthRange(1, 1); gl.disable(gl.CULL_FACE); this.use('hill', { uVP: this.far }); this.draw(this.peaks); gl.enable(gl.CULL_FACE); gl.depthRange(0, 1); // far ones first, so they need no depth among themselves
    if (!this.p.flake) return void gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.use('flake', { uRight: x, uUp: y, uTint: this.tint || [1, 1, 1], uKeep: [ride.pose, ride.mate?.pose].flatMap((p) => (p ? add(p.origin, [0, 0.5, 0]) : [0, -9999, 0])) }); gl.bindBuffer(gl.ARRAY_BUFFER, this.puffs.bufs[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ride.flakes); gl.bindVertexArray(this.puffs.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, FLAKES);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  body(k, it) { it.meshes.forEach((m, i) => { if (i === 1) this.gl.uniform1i(this.p[k].u.uHide[0], 0); this.draw(m); }); } // what they wear over it hides nothing of itself
  free() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
