// What can be put on over the rider, or instead of a part of them: a beanie, a bobble hat, the hood of the bear suit with its ears, the
// bear's tail, a long scarf and a cape. And the four jackets that have to be won: check, eighties suit, night light and bear.
//
// Each thing is a small mesh of its own, made in bind space the first time somebody wears it and shared by everyone who has the same body.
// While it is worn, HIDE says which parts of the body it takes the place of. Scarf and cape hang from ten bones that pose.js swings about,
// two strands of five from top to bottom, DRAPE says where. rider.js knows how to build, skin and draw; what is in here is shape and paint.
import * as S from './sdf.js';
import { BONES, B } from './pose.js';
import { Noise } from './noise.js';

const { PART, sstep, smin, smax, ellipsoid, bump } = S;
const { sin, cos, abs, min, max, sqrt, PI } = Math;
const N = new Noise(31);

// ---- what replaces what ----------------------------------------------------------------------------------------------------------
const bits = (...parts) => parts.reduce((a, p) => a | (1 << PART[p]), 0);
export const HIDE = {
  helmet: 0, beanie: bits('helmet', 'pads', 'band', 'lamp'), bobble: bits('helmet', 'pads', 'band', 'lamp'), ears: bits('helmet', 'pads', 'band', 'lamp', 'hood'),
  pack: 0, none: bits('pack', 'strap'), scarf: bits('pack', 'strap', 'hood'), cape: bits('pack', 'strap', 'hood'),
};
// Top of the strands, how far apart they hang there and at the end, the length of one link, and how much the wind has to push on.
export const DRAPE = {
  scarf: { x: 0.040, y: 1.468, z: -0.158, x1: 0.062, link: 0.135, catch: 1.25, loose: true },
  cape: { x: 0.130, y: 1.345, z: -0.196, x1: 0.265, link: 0.185, catch: 1.0, loose: false },
};
const ROWS = 5;

// ---- heads ------------------------------------------------------------------------------------------------------------------------------
const HY = 1.655;
const cap = (x, y, z, a, f, b, t) => { // a skull with the wall carried straight down
  const h = y - HY, v = h < 0 ? h * 0.42 : h, w = z + 0.004, u1 = (x / a) ** 2, u2 = (w / (w > 0 ? f : b)) ** 2, u3 = (v / t) ** 2;
  return (0.74 * sqrt(u1 + u2 + u3) + 0.26 * sqrt(sqrt(u1 * u1 + u2 * u2 + u3 * u3)) - 1) * 0.122;
};
const brim = (z) => -0.082 + 0.124 * sstep(0.036, 0.088, z); // over the ears at the side, over the goggles in front
function beanie(x, y, z) {
  const h = y - HY, k = max(h, 0) / 0.14;
  let d = cap(x, y, z + 0.030 * k * k, 0.1115, 0.131, 0.141, 0.146);
  if (d > 0.05) return d;
  const r = h - brim(z), a = Math.atan2(x, z);
  d -= 0.0095 * sstep(-0.004, 0.006, r) * sstep(0.056, 0.047, r);                                  // the turned-up edge
  d -= 0.0035 * N.n3(x * 9, y * 9, z * 9) + 0.005 * bump(h, 0.098, 0.03) * sin(a * 2 + 1.1);            // and a top that has slumped a little
  return smax(d, -r / (1 + 2.6 * bump(z, 0.063, 0.040)), 0.010);
}
const bobble = (x, y, z) => ellipsoid(x, y - 1.822, z + 0.040, 0.046, 0.044, 0.046) - 0.007 * N.n3(x * 48, y * 48, z * 48);
const EAR = [0.092, 1.778, -0.012];
function skull(x, y, z) { // the hood of the bear, without what makes it one
  const h = y - HY, low = sstep(-0.03, -0.17, h);
  let d = cap(x, y, z, 0.1285 - 0.012 * low, 0.139, 0.153 - 0.016 * low, 0.150);
  const face = -0.200 + 0.246 * sstep(0.030, 0.090, z);
  d -= 0.007 * bump(h, face + 0.006, 0.030) * sstep(0.02, 0.07, z);                                   // a hem round the face
  return smax(d, (face - h) / (1 + 2.8 * bump(z, 0.060, 0.045)), 0.014);
}
function ears(x, y, z) {
  const ax = abs(x); let d = skull(x, y, z);
  if (d > 0.09) return d;
  let e = ellipsoid(ax - EAR[0], y - EAR[1], z - EAR[2], 0.043, 0.043, 0.021); e = smax(e, -ellipsoid(ax - EAR[0] - 0.002, y - EAR[1] - 0.004, z - EAR[2] - 0.024, 0.029, 0.029, 0.017), 0.008);
  d = smin(d, e, 0.022); d = smin(d, ellipsoid(x, y - 1.732, z - 0.128, 0.040, 0.026, 0.040), 0.016); // ears and a snout
  return d - 0.0030 * N.n3(x * 40, y * 40, z * 40);
}
const tail = (x, y, z) => ellipsoid(x, y - 0.905, z + 0.222, 0.052, 0.050, 0.050) - 0.006 * N.n3(x * 42, y * 42, z * 42);

// The part of a scarf that goes round: two turns that lie on each other, lower in front.
function wrap(x, y, z) {
  const a = Math.atan2(x, z), fr = 0.5 + 0.5 * cos(a), r = sqrt((x * 1.02) ** 2 + (z - 0.004) ** 2), Y = 1.512 - 0.030 * fr;
  const one = sqrt((r - 0.121) ** 2 + ((y - Y + 0.017 * cos(a + 0.6)) * 0.86) ** 2) - 0.029, two = sqrt((r - 0.129 - 0.006 * fr) ** 2 + ((y - Y + 0.030) * 0.90) ** 2) - 0.027;
  let d = smin(one, two, 0.010); if (abs(d) > 0.03) return d;
  return d - 0.0030 * sin(a * 9 + y * 60) - 0.004 * N.n3(x * 12, y * 12, z * 12);
}

const FIELD = {
  beanie: { f: beanie, lo: [-0.15, 1.55, -0.20], hi: [0.15, 1.83, 0.17], cell: 0.0115 },
  bobble: { f: bobble, lo: [-0.07, 1.75, -0.11], hi: [0.07, 1.89, 0.03], cell: 0.0095 },
  ears: { f: ears, lo: [-0.18, 1.43, -0.19], hi: [0.18, 1.85, 0.20], cell: 0.0115 },
  tail: { f: tail, lo: [-0.08, 0.83, -0.29], hi: [0.08, 0.98, -0.15], cell: 0.0125 },
  wrap: { f: wrap, lo: [-0.19, 1.41, -0.19], hi: [0.19, 1.58, 0.21], cell: 0.0125 },
};

// Which of the ten bones carry a point of something that hangs: the two strands across, the links above and below. At the top it is sewn on.
const hang = ({ x: X, y: Y, x1, link }) => (put, x, y) => {
  const v = max(0, (Y - y) / link), k = min(ROWS - 1, v), i = min(ROWS - 2, k | 0), f = k - i, wide = X + (x1 - X) * (k / (ROWS - 1)), l = min(1, max(0, 0.5 + x / (2 * wide)));
  const sewn = y > Y ? sstep(Y, Y + 0.02, y) : 0; put(B.chest, sewn);
  for (const [w, s] of [[l, 'L'], [1 - l, 'R']]) { put(B['drape' + i + s], w * (1 - f) * (1 - sewn)); put(B['drape' + (i + 1) + s], w * f * (1 - sewn)); }
};

// Cloth is seen from both sides, so it is laid twice, back to back.
function cloth(b, part, at, nu, nv, w, spare) {
  const P = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => at((i / nu) * 2 - 1, j / nv)));
  for (const flip of [false, true]) {
    const lift = flip ? -0.003 : 0.003, Q = P.map((r) => r.map((p) => [p[0], p[1], p[2] - lift])), from = b.n;
    b.sheet(Q, part, w, { flip, uv: (j, i) => [(i / nu) * 2 - 1, j / nv], spare: () => spare });
    for (let j = 0, n = from; j <= nv; j++) for (let i = 0; i <= nu; i++, n++) b.info[n * 4 + 2] = 255 * sstep(0.12, 0.9, j / nv); // how much of it the wind gets hold of
  }
}
const capeAt = (u, v) => { // off the collar, over the shoulder blades, and down in folds
  const a = u * 1.95, neck = [sin(a) * 0.126, 1.498 - 0.026 * (1 - cos(a)) * 0.6, -cos(a) * 0.120 - 0.012], D = DRAPE.cape;
  const s = sstep(0, 0.13, v), t = max(0, v - 0.13) / 0.87, y = 1.405 - 0.030 * u * u - t * 0.80, wide = 0.170 + (D.x1 + 0.055 - 0.170) * t ** 0.8;
  const back = [u * wide, y, -0.180 - 0.024 * sstep(0, 0.2, t) + 0.030 * u * u * (1 - t) + 0.026 * sin(u * 10.2 + 0.6) * sstep(0.0, 0.9, t)];
  return neck.map((n, i) => n + (back[i] - n) * s);
};

// Everything that is worn as this head or back, or comes with this jacket. kit: what rider.js lends for it. few: for people further off.
export function sew(b, name, { put, skin, strap, lamp }, few) {
  const head = () => put(B.head, 1), k = few ? 2.1 : 1, tol = few ? 0.010 : 0.0028, edge = few ? 0.10 : 0.045;
  const nape = (x, y) => { const a = sstep(1.43, 1.51, y), h = sstep(1.51, 1.59, y); put(B.chest, 1 - a); put(B.neck, a - h); put(B.head, h); };
  const go = (id, part, w, o) => skin(b, { ...FIELD[id], cell: FIELD[id].cell * k }, part, w, tol, edge, o);
  if (name === 'beanie' || name === 'bobble') {
    go('beanie', PART.knit, head, { paint: (x, y, z) => [Math.atan2(x, z), y - HY - brim(z), name === 'bobble' ? 1 : 0] }); if (name === 'bobble') go('bobble', PART.fluff, head, { paint: () => [1, 0, 1] });
    if (!few) { strap(b, beanie, PART.tape); lamp(b, [0, 1.7270, 0.1285], -0.16, PART.torch); }
  } else if (name === 'ears') {
    go('ears', PART.fluff, nape, { paint: (x, y, z) => [2, 0, 0] });
    for (const s of [-1, 1]) bead(b, [0.034 * s, 1.768, 0.1175], [0.0095, 0.0105, 0.0085], PART.bead, head, few ? 5 : 9); // eyes
    bead(b, [0, 1.744, 0.1665], [0.0165, 0.0120, 0.0095], PART.torch, head, few ? 6 : 12); if (!few) strap(b, skull, PART.tape);      // a nose that is a lamp when there is need of one
  } else if (name === 'tail') go('tail', PART.fluff, (x, y, z) => { put(B.hips, 0.5); put(B.hemBL, 0.25); put(B.hemBR, 0.25); }, { paint: () => [3, 0, 0] });
  else if (name === 'scarf') {
    const D = DRAPE.scarf, w = hang(D);
    go('wrap', PART.wool, (x, y, z) => { const a = sstep(1.45, 1.56, y) * 0.75; put(B.chest, 1 - a); put(B.neck, a); }, { paint: (x, y, z) => [Math.atan2(x, z) * 0.125, y, 0] });
    for (const s of [1, -1]) { // two ends, one longer than the other, each on a strand of its own
      const long = s > 0 ? 1 : 0.80, top = [0.030 * s, 1.515, -0.128];
      cloth(b, PART.wool, (u, v) => { const t = v * long, y = D.y + 0.047 - t * (D.link * (ROWS - 1) + 0.047), f = sstep(0, 0.16, v), x = D.x * s + (D.x1 - D.x) * s * t; return [top[0] + (x - top[0]) * f + u * 0.043, y, top[2] + (D.z - top[2]) * f + 0.006 * sin(u * 3 + v * 9) - 0.006 * s]; },
        few ? 2 : 4, few ? 6 : 14, (x, y) => { const v = max(0, (D.y - y) / D.link), i = min(ROWS - 2, v | 0), f = min(1, v - i), on = y > D.y ? sstep(D.y, D.y + 0.03, y) : 0, n = s > 0 ? 'L' : 'R'; put(B.chest, on); put(B['drape' + i + n], (1 - f) * (1 - on)); put(B['drape' + (i + 1) + n], f * (1 - on)); }, long);
    }
  } else if (name === 'cape') { const w = hang(DRAPE.cape); cloth(b, PART.cape, capeAt, few ? 8 : 18, few ? 7 : 15, (x, y) => w(put, x, y), 1); }
}
function bead(b, c, r, part, w, n) {
  const P = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * PI; return [0, 0.5, 0.86, 1].map((t) => { const e = t * PI * 0.62; return [c[0] + cos(a) * sin(e) * r[0], c[1] + sin(a) * sin(e) * r[1], c[2] + cos(e) * r[2]]; }); });
  b.sheet(P, part, w, { closeI: true, uv: (i, j) => [2, j / 3] });
}

// ---- paint ---------------------------------------------------------------------------------------------------------------------------------
// Goes into the rider's shader, after its tools for seams, zips and noise. vGlow is light a thing gives off by itself.
export const CLOTHES_GLSL = `
float dark(){ return clamp(uMood.x+0.45*uMood.y,0.0,1.0); } // 0 by day, 1 at night
void furry(inout Surf s, float deep){ // strands as light and dark streaks that hang down, finer close up
  vec4 big = cloud(3.1), fur = cloud(11.0); vec3 w = abs(B); float along = P.y*0.22;
  float st = textureLod(uNoiseTex,vec2((w.x > w.z ? P.z : P.x)*17.0+big.r*0.35,P.y*7.5+big.g*0.9),log2(max(pw*17.0*512.0,1.0))).g;
  float t = (st-0.5)*0.8+(fur.g-0.5)*1.1; s.a *= 1.0+deep*(t*0.85+(big.r-0.5)*0.30); s.h += 0.0044*t+0.003*(big.g-0.5); s.rough = 0.96; s.sheen = 1.0; s.spec = 0.02;
}
void knitted(inout Surf s, float across, float up, float rib){ // rows of stitches, and ribs of rib metres
  float r = abs(fract(across/rib)-0.5)*2.0; s.h += 0.0020*smoothstep(0.1,0.9,r)*clamp(1.4-pw/0.0025,0.0,1.0); s.a *= 0.80+0.20*r;
  vec2 g = vec2(across/0.0062,up/0.0056); g.y += abs(fract(g.x)-0.5)*1.1; float v = abs(fract(g.y)-0.5)*2.0; s.h += 0.0007*v*fine; s.a *= 1.0-0.16*fine*(1.0-v); s.rough = 0.95; s.sheen = 0.75; s.spec = 0.02;
}
void hatPart(inout Surf s){ // vX: angle round the head, height over the edge, whether it is the one with the bobble
  float a = vX.x*0.125, y = vX.y; vec3 one = uPal[5], two = uPal[6]; s.a = one;
  if (vX.w > 0.5) { // a band of peaks and dots between two lines
    float up = y-0.052, z = zig(a+1.0,0.0436)*0.021; s.a = mix(s.a,two,band(0.004,0.009,up)+band(0.048,0.053,up)); s.a = mix(s.a,two,fill(up-0.014-z)*fill(0.0125-up)); s.a = mix(s.a,uPal[2],line(up-0.0205-z,0.0024));
    s.a = mix(s.a,two,fill(0.050-y));
  } else { s.a = mix(s.a,two,band(0.066,0.080,y)); s.a = mix(s.a,uPal[2],band(0.086,0.092,y)); float tag = rbox(vec2(a+0.035,y-0.024),vec2(0.013,0.010),0.002); s.a = mix(s.a,uPal[11],fill(tag)); s.h += 0.0012*raised(tag); }
  knitted(s,a,y,0.0109); s.h -= 0.003*groove(y-0.0525,0.004); s.h += crinkle(4.0)*0.003;
}
void fluffPart(inout Surf s){ // vX.x: 1 a bobble, 2 the bear's hood, 3 its tail
  s.a = MAIN;
  if (vX.x < 1.5) s.a = uPal[6];
  else if (vX.x < 2.5) {
    vec2 e = vec2(abs(P.x)-${f5(EAR[0] + 0.002)},P.y-${f5(EAR[1] + 0.004)}); float in0 = length(e)-0.0275; s.a = mix(s.a,SECOND,fill(in0)*step(0.0,B.z)*step(1.75,P.y));                       // inside the ears
    float sn = length((P-vec3(0.0,1.730,0.142))/vec3(0.044,0.030,0.036))-1.0; s.a = mix(s.a,SECOND,fill(sn*0.030)); s.a = mix(s.a,vec3(0.02,0.012,0.010),line(P.x,0.0014)*fill(P.y-1.733)*fill(1.716-P.y)*step(0.14,P.z)); // snout and mouth
  }
  furry(s,1.0);
}
void woolPart(inout Surf s){ // vX: across, along, how long this end is; round the neck: along, height, 0
  bool end = vX.w > 0.5; float u = end ? vX.x*0.043 : (P.y-1.49), v = end ? vX.y*vX.w*0.62 : vX.x*1.3; s.a = SECOND;
  float b = fract(v/0.155); s.a = mix(s.a,MAIN,band(0.06,0.42,b)); s.a = mix(s.a,ACCENT,band(0.50,0.56,b)); s.a = mix(s.a,ACCENT,band(0.92,0.98,b));
  if (end && vX.y > 0.94) { s.a = SECOND; s.a *= 0.55+0.45*step(0.35,abs(fract(vX.x*4.5)-0.5)*2.0); } // tassels
  knitted(s,u,v,0.0143);
}
void capePart(inout Surf s){
  float u = vX.x, v = vX.y; bool in0 = dot(vNB,vec3(0.0,0.0,1.0)) > 0.0 && v > 0.13; vec3 one = MAIN, two = SECOND; if (in0) { one = SECOND*0.85; two = one; }
  float hem = min(1.0-abs(u),(1.0-v)*1.6); s.a = mix(one,two,fill(0.2*(hem-0.075)))*(0.93+0.07*v); s.a = mix(s.a,ACCENT,in0 ? 0.0 : line(0.2*(hem-0.105),0.0022));
  if (!in0) { float m = logo(vec3(0.0,1.075,0.0),vec3(-1,0,0),vec3(0,-1,0),0.235,MARK); s.a = mix(s.a,two,m); s.a = mix(s.a,ACCENT,line(length(vec2(P.x,P.y-1.085))-0.150,0.005)); }
  s.rough = 0.55; s.sheen = 0.55; s.h += crinkle(1.8)*0.004; weave(s,vec2(u*0.3,v),0.6); if (v < 0.13) seam(s,(v-0.115)*0.9,u);
}
// The four that have to be won. As shellCut in rider.js: the colour at a point, and how far the nearest seam is.
vec3 checked(vec2 u){ // big squares: two sets of bands, darkest where they cross, with a fine line through each
  vec2 c = fract(u/0.092), d = min(c,1.0-c)*0.092; float a = fill((abs(c.x-0.5)-0.25)*0.092), b = fill((abs(c.y-0.5)-0.25)*0.092); vec3 k = MAIN*mix(1.0,0.10,a*0.52+b*0.52-a*b*0.10); k = mix(k,SECOND,0.55*max(line(d.x,0.0013),line(d.y,0.0013))); return k*(0.94+0.06*sin((u.x+u.y)*2400.0)*micro);
}
vec3 wonCut(float x, float y, float t, float arm, bool front, out float edge){
  edge = 1.0; float ax = abs(x), ro = atan(x,P.z+0.012)*0.19;
  if (uCut == 4) return arm > 0.5 ? checked(vec2(P.z+0.23,t+0.046)) : checked(vec2(ro,y));
  if (uCut == 5) { // eighties: a bolt over the chest between two fields of colour, with a grid of small marks above
    float z = arm > 0.5 ? t-0.235+0.55*P.z : 1.205+0.42*x*(front ? 1.0 : -1.0)-y; z += (fract((arm > 0.5 ? P.z+0.3 : x+0.5)/0.17)-0.5)*0.085*step(0.5,1.0-arm);
    vec3 a = mix(SECOND,MAIN,fill(-z)); a = mix(a,ACCENT,line(z,0.021)); a = mix(a,uPal[7],line(z-0.032,0.0055)); vec2 g = (arm > 0.5 ? vec2(P.z,t) : vec2(ro,y))/0.052; vec2 q = fract(g)-0.5; float h = fract(sin(dot(floor(g),vec2(12.9,78.2)))*437.5);
    float m = h < 0.35 ? abs(q.x)+abs(q.y)-0.17 : h < 0.65 ? max(abs(q.x+q.y),abs(q.x-q.y)*0.25)-0.055 : 1.0; a = mix(a,h < 0.2 ? uPal[7] : ACCENT,fill(m*0.052)*fill(0.055-z)); edge = min(abs(z-0.021),abs(z+0.021)); return a;
  }
  if (uCut == 6) { // night light: lines like the runs on a mountain, dull by day, burning at night
    float d; if (arm > 0.5) d = min(abs(vX.y-0.030)-0.0035,abs(abs(t-0.20)-0.014)-0.0032); else { d = 1.0; for (int i=0;i<4;i++) d = min(d,abs(1.300-float(i)*0.046-0.62*abs(ax-0.085-0.004*float(i))*(front ? 1.0 : 0.75)-y)-0.0034); d = max(d,y-1.40); d = min(d,abs(y-0.880)-0.0034); }
    float k = fill(d); vGlow += SECOND*(k*1.0+0.10*exp(-max(d,0.0)*70.0))*dark()*(0.82+0.18*sin(uCam.w*1.7+y*9.0)); return mix(MAIN*0.75,mix(SECOND,vec3(0.8),0.25),k);
  }
  float belly = arm > 0.5 || !front ? 1.0 : length(vec2(x/0.150,(y-1.02)/0.265))-1.0; return mix(MAIN,SECOND,fill(belly*0.14)); // bear
}
`;
function f5(x) { return x.toFixed(5); }
