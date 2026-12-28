// The surrounding 16 km of mountains, generated on the GPU and read back once so the CPU shares it.
// Two passes: lay out peaks, ridges and valley, then cut gullies that follow the slopes of the first.
import { gl, Program, Target, Tex, FS_VS, strip, fmtLDR } from './gl.js';
import { Heightfield, D0, MAP_H } from './course.js';
import { rng } from './math.js';
import { atOnce, WAIT } from './slices.js';

export const REG_SPAN = 16384, REG_X0 = -8192, REG_Z0 = 4096; // z0 is the uphill edge
export const COARSE = 1024; // the resolution at which every graphics setting looks at it when it is about where something stands
const PEAKS = 44;

const COMMON = `
in vec2 vUV; out vec4 o;
uniform float uSeed;
#define SPAN ${REG_SPAN}.0
#define CELL (SPAN/float(RES))
uvec2 h2(ivec2 p){ uvec2 q = uvec2(p + ivec2(65536)) * uvec2(1597334677u, 3812015801u); uint n = (q.x ^ q.y) * 1597334677u; n ^= n >> 15; return n * uvec2(1597334677u, 3812015801u); }
vec2 rnd2(ivec2 p){ uvec2 r = h2(p); return vec2(r >> 8u) / 16777215.0; }
vec2 grad(ivec2 p){ float a = rnd2(p).x * 6.2831853; return vec2(cos(a), sin(a)); }
float noise(vec2 x){
  ivec2 i = ivec2(floor(x)); vec2 f = fract(x), u = f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(dot(grad(i),f), dot(grad(i+ivec2(1,0)),f-vec2(1,0)), u.x), mix(dot(grad(i+ivec2(0,1)),f-vec2(0,1)), dot(grad(i+ivec2(1,1)),f-vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=0.5; } return s; }
vec4 pack(float h, float m){ float n = floor(clamp((h+200.0)/4096.0,0.0,1.0)*16777215.0), r = floor(n/65536.0); n -= r*65536.0; float g = floor(n/256.0); return vec4(r, g, n-g*256.0, floor(clamp(m,0.0,1.0)*255.0+0.5))/255.0; }
`;

const BASE_FS = COMMON + `
uniform sampler2D uProf, uProf2;
uniform float uFinish;
uniform vec4 uPeak[${PEAKS}];   // x, d, height, base radius
uniform vec4 uArm[${PEAKS}];    // ridge phase, ridges, sharpness, warp seed
vec4 row(sampler2D t, float d){ float i = clamp(d - (${D0}.0), 0.0, ${MAP_H - 1}.0 - 0.01); int a = int(i); return mix(texelFetch(t, ivec2(a,0), 0), texelFetch(t, ivec2(a+1,0), 0), i-float(a)); }
float smax(float a, float b, float k){ k = min(k, 0.7*max(min(a,b),0.0)+0.01); float h = max(k-abs(a-b),0.0)/k; return max(a,b)+h*h*k*0.25; }
float ridged(vec2 p){ float a=0.5,s=0.0,w=1.0; for(int i=0;i<3;i++){ float n=1.0-abs(noise(p)*1.7); n*=n; s+=a*n*w; w=clamp(n*1.3,0.0,1.0); p=p*2.07+vec2(3.7,9.2); a*=0.5; } return s; }
// Each mountain is a cone pulled into a star: ridges run out along its arms, bowls sit between them.
float massifs(vec2 p){
  vec2 w = vec2(fbm(p/1500.0+uSeed), fbm(p/1500.0+uSeed+37.0));
  float h = 0.0;
  for (int k=0;k<${PEAKS};k++){
    vec2 v = p-uPeak[k].xy; float R = uPeak[k].w;
    if (dot(v,v) > R*R*1.5) continue;
    v += w*R*0.30*smoothstep(0.0,0.45*R,length(v));
    float r = length(v), a = atan(v.y,v.x);
    float star = abs(sin(a*uArm[k].y*0.5+uArm[k].x+w.x*1.6)); star = pow(star,0.75);
    float q = r*(0.80+0.62*star*smoothstep(0.0,0.30*R,r))/R;
    h = smax(h, uPeak[k].z*pow(max(1.0-q,0.0),uArm[k].z), 70.0);
  }
  return h;
}
void main(){
  vec2 q = floor(gl_FragCoord.xy)*CELL;
  float x = ${REG_X0}.0 + q.x, d = q.y - ${REG_Z0}.0;
  vec4 pr = row(uProf, d);                 // P, cx, W, wallH
  float ww = row(uProf2, d).x;
  float u = x - pr.y, au = abs(u);
  vec2 p = vec2(x, d);

  // Near field: exactly the run's own cross-section, so the two maps meet.
  float t = clamp((au - pr.z)/ww, 0.0, 1.0);
  float near = pr.x + pr.w*t*t*(3.0-2.0*t);
  // How far outside the course map: to the side, behind the gate, beyond the finish.
  float lat = max(au - 235.0, 0.0), beh = max(-d - 134.0, 0.0), bey = max(d - 3985.0, 0.0), out1 = lat + beh + bey;

  // The home mountain: a rocky horn behind the gate, flanks that fall away from it and roll into spurs further down.
  float side = mix(-0.52, -0.02, smoothstep(250.0, 2000.0, d));
  float home = near + side*min(lat, 1900.0)*smoothstep(0.0, 420.0, lat);
  float horn = smoothstep(0.0, 330.0, beh)*(1.0-smoothstep(20.0, 520.0, au+30.0*noise(p/60.0)));
  home += horn*190.0 + beh*0.10*smoothstep(330.0,0.0,beh) - 0.62*max(beh-330.0,0.0) - 0.30*min(au,900.0)*smoothstep(0.0,260.0,beh);
  float rid = ridged(p/1500.0+vec2(3.1,9.2)+uSeed);
  home += (rid-0.40)*mix(170.0, 300.0, smoothstep(600.0,2400.0,d))*smoothstep(60.0,1100.0,lat+bey);

  // Valley floor, then everything that stands around it.
  float floorY = 84.0 + fbm(p/820.0+4.0)*52.0;
  home = mix(home, max(home, floorY), smoothstep(150.0, 600.0, max(out1, d-uFinish)));
  home = mix(home, floorY + max(rid-0.35,0.0)*60.0*smoothstep(500.0,2500.0,abs(x)), smoothstep(uFinish+60.0, uFinish+900.0, d));
  home = mix(home, floorY, smoothstep(2300.0, 4200.0, abs(x)));

  float m = massifs(p), chain = max(ridged(p/3300.0+uSeed*0.7+5.0)-0.34,0.0)*1250.0*smoothstep(uFinish+700.0,uFinish+3000.0,d+abs(x)*0.8);
  m = smax(m, chain, 120.0); float up = clamp(m/1300.0, 0.0, 1.0);
  float far = floorY + m + (ridged(p/1100.0+uSeed*1.3+20.0)-0.40)*230.0*smoothstep(0.02,0.40,up)*(1.0-0.45*up);
  float h = smax(home, far, 60.0);

  // Hand over to the run's exact cross-section within the course map.
  float k = smoothstep(0.0, 330.0, lat + beh*4.0 + bey);
  o = pack(mix(near, h, k), smoothstep(10.0, 420.0, lat + beh*3.0 + bey));
}`;

const CUT_FS = COMMON + `
uniform sampler2D uBase;
float H(ivec2 p){ vec4 c = texelFetch(uBase, clamp(p, ivec2(0), ivec2(RES-1)), 0)*255.0; return dot(floor(c.rgb+0.5), vec3(65536.0,256.0,1.0))*(4096.0/16777215.0)-200.0; }
// Stripes that run along the fall line: water- and ice-cut gullies. Returns height and its gradient.
vec3 gully(vec2 p, vec2 dir){
  ivec2 ip = ivec2(floor(p)); vec2 fp = fract(p);
  vec3 s = vec3(0.0); float wt = 0.0;
  for (int i=-1;i<=2;i++) for (int j=-1;j<=2;j++){
    ivec2 c = ivec2(i,j); vec2 pp = fp - vec2(c) - (rnd2(ip+c)-0.5)*0.9;
    float w = exp(-dot(pp,pp)*2.2), m = dot(pp,dir)*6.2831853;
    wt += w; s += vec3(cos(m), -sin(m)*dir*6.2831853)*w;
  }
  return s/wt;
}
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy); float h = H(i), mask = texelFetch(uBase,i,0).a;
  vec2 p = floor(gl_FragCoord.xy)*CELL; const int E = max(1, RES/1024)*2;
  vec2 g = vec2(H(i+ivec2(E,0))-H(i-ivec2(E,0)), H(i+ivec2(0,E))-H(i-ivec2(0,E)))/(2.0*float(E)*CELL);
  if (mask > 0.004) {
    float L = 760.0, amp = 74.0;
    for (int k=0;k<6;k++){
      if (L < CELL*2.4) break;
      float s = length(g); vec2 dir = vec2(-g.y,g.x)/(s+1e-4);
      float m = smoothstep(0.16,0.95,s)*mask;
      vec3 e = gully(p/L+float(k)*7.7+uSeed, dir);
      h += amp*m*(e.x-0.30); g += amp*m*e.yz/L*0.72;
      L *= 0.49; amp *= 0.52;
    }
  }
  o = pack(h, 1.0);
}`;

export function makeRegionProgram(res) {
  const base = new Program('region', FS_VS, BASE_FS, { RES: res }), cut = new Program('gullies', FS_VS, CUT_FS, { RES: res });
  return { res, base, cut, finish() { base.finish(); cut.finish(); return this; } };
}

// Where the mountains stand, composed for the view from the gate. The line toward the dawn sun (33 degrees
// right of straight down) stays low so light reaches the bottom of the run.
function layout(seed) {
  const r = rng(seed * 613 + 71), P = [], A = [];
  const put = (x, d, h, R, arms = r.int(3, 5), sharp = r.range(1.45, 1.85)) => {
    x += r.range(-260, 260); d += r.range(-260, 260); h *= r.range(0.94, 1.05); R *= r.range(0.95, 1.08);
    P.push(x, d, h, R); A.push(r.range(0, 6.28), arms, sharp, r());
    // Shoulders and lesser summits, so no peak is a lone cone.
    const n = P.length < 4 * 34 ? (h > 1600 ? 2 : 1) : 0, a0 = r.range(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = a0 + i * r.range(1.6, 3.4), q = R * r.range(0.24, 0.44), k = r.range(0.62, 0.82);
      P.push(x + Math.cos(a) * q, d + Math.sin(a) * q * 0.7, h * k * 0.96, R * r.range(0.62, 0.8)); A.push(r.range(0, 6.28), r.int(3, 5), r.range(1.4, 1.8), r());
    }
  };
  put(-1900, 7300, 2230, 3300, 4, 1.75);  // the landmark, left of centre
  put(-4300, 6300, 1720, 2700); put(520, 9300, 1880, 2900); put(4700, 8900, 1980, 3300, 4, 1.7); put(-3400, 10800, 2060, 3000);
  put(2300, 11600, 1700, 2600); put(7300, 7600, 1780, 3000); put(-7000, 8400, 1900, 3000);
  put(-3300, 3500, 1170, 1900); put(3700, 2500, 1240, 1900);        // shoulders that stand in the cloud
  put(-5600, 1700, 1760, 2700); put(6000, 3900, 1500, 2300); put(5400, -200, 1830, 2700); put(-4900, -1700, 1880, 2700);
  put(1500, -2500, 1840, 2300); put(-1700, -3300, 1960, 2500); put(5600, -3200, 1900, 2600); put(-7600, 4600, 1700, 2500);
  // Low ranges joining them, mostly drowned by the cloud sea.
  while (P.length < PEAKS * 4) { P.push(0, 0, 0, 1); A.push(0, 3, 1.5, 0); }
  return { peaks: new Float32Array(P.slice(0, PEAKS * 4)), arms: new Float32Array(A.slice(0, PEAKS * 4)) };
}

export const generateRegion = (plan, res, prog) => atOnce(surveying(plan, res, prog, 0));
// In slices (slices.js), so many strips of it to each picture's share. With 0 it is all drawn and waited for on the spot.
export function* surveying(plan, res, prog, strips = 32) {
  const a = new Float32Array(MAP_H * 4), b = new Float32Array(MAP_H * 4);
  for (let i = 0; i < MAP_H; i++) {
    a[i * 4] = plan.P[i]; a[i * 4 + 1] = plan.cx[i]; a[i * 4 + 2] = plan.W[i]; a[i * 4 + 3] = plan.wallH[i];
    b[i * 4] = plan.wallW[i];
  }
  const o = { w: MAP_H, h: 1, ifmt: gl.RGBA32F, fmt: gl.RGBA, type: gl.FLOAT, filter: gl.NEAREST };
  const t1 = new Tex({ ...o, data: a }), t2 = new Tex({ ...o, data: b });
  const mk = () => new Target(res, res, { color: [{ ...fmtLDR(), filter: gl.NEAREST }] }), r1 = mk(), r2 = mk(); let buf = null, there = null;
  const { peaks, arms } = layout(plan.seed), uSeed = (plan.seed % 97) * 0.731;
  const n = strips || 8, px = new Uint8Array(res * res * 4), H = new Float32Array(res * res);
  try {
    for (const [rt, prepare] of [[r1, () => prog.base.use().set({ uProf: t1, uProf2: t2, uSeed, uFinish: plan.marks.finish, uPeak: peaks, uArm: arms })], [r2, () => prog.cut.use().set({ uBase: r1.tex, uSeed })]]) for (let i = 0; i < n; i++) {
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); // whoever drew the picture in between left them as they liked
      rt.bind(); prepare(); strip(rt, i, n); gl.flush(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (strips) yield WAIT;
    }
    r2.bind();
    if (!strips) gl.readPixels(0, 0, res, res, gl.RGBA, gl.UNSIGNED_BYTE, px);
    else { // ask for it, and come back when the graphics card has got there: nobody waits
      const T = gl.PIXEL_PACK_BUFFER, size = px.length; buf = gl.createBuffer(); gl.bindBuffer(T, buf); gl.bufferData(T, size, gl.STREAM_READ); gl.readPixels(0, 0, res, res, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(T, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      there = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
      do yield WAIT; while (gl.clientWaitSync(there, 0, 0) === gl.TIMEOUT_EXPIRED);
      for (let o = 0, step = 1 << 22; o < size; o += step) { gl.bindBuffer(T, buf); gl.getBufferSubData(T, o, px, o, Math.min(step, size - o)); gl.bindBuffer(T, null); yield; }
    }
  } finally { // or whoever drops it half-way (Slices) would leave fifty megabytes behind on the card
    if (there) gl.deleteSync(there); if (buf) gl.deleteBuffer(buf); gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const o of [t1, t2, r1, r2]) o.free();
  }
  const row = (j) => { for (let i = j * res, k = i * 4, e = i + res; i < e; i++, k += 4) H[i] = ((px[k] << 16) | (px[k + 1] << 8) | px[k + 2]) * (4096 / 16777215) - 200; };
  for (let j = 0; j < res; j++) { row(j); if ((j & 31) === 31) yield; }
  return new Heightfield(H, res, res, REG_X0, REG_Z0, REG_SPAN / res);
}
