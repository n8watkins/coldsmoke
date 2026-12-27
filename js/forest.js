// The trees. Every tree is grown once as a list of boughs, and every level of detail is meshed from that same
// list, so levels line up: close up a bough is a bent frond of painted needles with a real pillow of snow lying
// on it; further out the same boughs with fewer triangles; beyond that a picture of the tree, lit like the rest.
import { gl, caps, Program, Tex, Target, DynBuffer, FRAME_GLSL, fmtLDR, fmtDepth } from './gl.js';
import { SHADE_GLSL, shared } from './shading.js';
import { rng, clamp, lerp, sat, smooth, TAU, DEG } from './math.js';
import { Noise } from './noise.js';
import { atOnce, twin, take } from './slices.js';

const LN = new Noise(99);
const { sin, cos, sqrt, abs, min, max, pow, hypot, round, floor, PI } = Math;

// ---- species ---------------------------------------------------------------------------------------------
// Pairs run from the lowest bough to the top of the tree. Lengths in metres at height H, pitches in degrees.
// forms: one per seed, so that no two share an outline. r: spread, t: under 1 full, over 1 hollow, b: crown starts higher or lower,
// lop: heavier on one side, gap: a storm took the boughs of one side at this height, top: a second leader, a snapped or a bowed one.
const KINDS = [
  { // tall spruce: bare broken trunk below, long drooping boughs, a spire
    H: 16.5, forms: [{ lop: 0.08 }, { r: 0.79, t: 0.74, b: 1.35, lop: 0.10, gap: 0.40 }, { r: 1.16, t: 1.12, b: 0.75, lop: 0.30, top: 'fork' }], R: 0.142, base: [0.12, 0.18], step: [0.50, 0.27], arms: [4.8, 4.0], root: [0, 30], tip: [-66, -8], bow: 0.85,
    wide: 0.205, vee: [36, 24], snow: [0.215, 0.125], cover: 0.98, loose: 0.8, gap: 0.05, taper: 0.90, low: 0.58, fill: 0.55, bare: 0.12, stubs: 9, haze: 4.5,
  },
  { // buried under the storm: short, steep, overlapping pillows down to the ground
    H: 10.5, forms: [{ lop: 0.10 }, { r: 0.80, t: 0.86, lop: 0.08 }, { r: 1.08, t: 1.12, lop: 0.24, top: 'bow' }], R: 0.185, base: [0.03, 0.05], step: [0.52, 0.34], arms: [5.4, 4.0], root: [-10, 20], tip: [-74, -34], bow: 0.75,
    wide: 0.28, vee: [44, 34], snow: [0.36, 0.21], cover: 0.94, loose: 0.3, gap: 0.02, taper: 0.80, low: 0.80, fill: 0.25, bare: 0, stubs: 0, haze: 6,
  },
  { // slim fir: tight whorls of short, stiff boughs
    H: 12, forms: [{ lop: 0.08 }, { r: 1.12, t: 1.10, b: 1.8, lop: 0.24, top: 'snap', gap: 0.55 }], R: 0.104, base: [0.05, 0.09], step: [0.40, 0.23], arms: [5.2, 4.2], root: [6, 40], tip: [-46, 4], bow: 0.9,
    wide: 0.235, vee: [32, 22], snow: [0.155, 0.10], cover: 0.94, loose: 0.7, gap: 0.05, taper: 0.84, low: 0.70, fill: 0.35, bare: 0.10, stubs: 4, haze: 4,
  },
  { // sapling: a few whorls sticking out of the snowpack
    H: 3.2, forms: [{ lop: 0.12 }, { r: 1.14, t: 1.1, lop: 0.30, top: 'bow' }], R: 0.27, base: [0.02, 0.05], step: [0.30, 0.20], arms: [5.2, 3.6], root: [0, 36], tip: [-60, -4], bow: 0.8,
    wide: 0.29, vee: [38, 28], snow: [0.17, 0.10], cover: 0.92, loose: 0.6, gap: 0.03, taper: 0.80, low: 0.95, fill: 0.2, bare: 0.05, stubs: 0, sprig: true, haze: 3.5,
  },
  { H: 7, forms: [{}, { top: 'snap' }], R: 0.16, base: [0.18, 0.24], snag: true },
];
for (const k of KINDS) k.seeds = k.forms.length;
const MESHES = KINDS.reduce((n, k) => n + k.seeds, 0);
const FIRST = KINDS.map((_, i) => KINDS.slice(0, i).reduce((n, k) => n + k.seeds, 0));
const MAT = { SNOW: 0, NEEDLE: 1, BARK: 2, GROUND: 3 };

// ---- the branch sheet --------------------------------------------------------------------------------------
// Regions of the painted texture, in uv: [u0, v0, u1, v1, metres long, metres across]
const FROND = [0, 0, 1, 0.40625, 2.3, 0.934], FRINGE = [0, 0.40625, 1, 0.625, 2.3, 0.503], DEAD = [0.5, 0.8125, 1, 1, 1.2, 0.45];
const SPRIGS = [[0, 0.625, 0.5, 0.8125, 0.9, 0.3375], [0.5, 0.625, 1, 0.8125, 0.9, 0.3375], [0, 0.8125, 0.5, 1, 0.9, 0.3375]], SPRIG = SPRIGS[0];
// Half-width of a frond along its length, 0..1.
const outline = (s) => (0.26 + 0.74 * smooth(0, 0.40, s)) * pow(max(0, 1 - pow(s, 2.5)), 0.72);

// Every needle is one stroke: twigs branch twice, needles sit all round them.
function strokes(thin) {
  const r = rng(4711), out = [];
  const put = (R, x0, y0, x1, y1, w0, w1, z0, z1, tone, wood, nx, ny) => {
    const [u0, v0, u1, v1, L, W] = R, su = (u1 - u0) / L, sv = (v1 - v0) / W, ov = v0 + W * 0.5 * sv;
    out.push(u0 + x0 * su, ov + y0 * sv, u0 + x1 * su, ov + y1 * sv, w0 * su, w1 * su, z0, z1, tone, wood, nx, ny);
  };
  const twig = (R, x, y, a, len, bend, z, z1, wood, o, white = 0) => {
    let px = x, py = y; const seg = max(2, round(len / 0.05)), pts = [];
    for (let i = 0; i <= seg; i++) {
      const s = i / seg, ang = a + bend * s; pts.push([px, py, ang, lerp(z, z1, s)]);
      px += cos(ang) * len / seg; py += sin(ang) * len / seg;
    }
    if (wood) for (let i = 0; i < seg; i++) {
      const p = pts[i], q = pts[i + 1], w = lerp(wood, wood * 0.35, i / seg);
      put(R, p[0], p[1], q[0], q[1], w, w * 0.92, p[3], q[3], r.range(0.35, 0.65), 1, 0, 0);
    }
    if (o.needle) {
      const n = round(len / (o.step * thin));
      for (let i = 0; i < n; i++) {
        const s = (i + r()) / n, k = min(seg - 1, floor(s * seg)), f = s * seg - k, p = pts[k], q = pts[k + 1];
        const ang = p[2] + r.range(-0.12, 0.12), phi = r() * TAU, lat = cos(phi), up = sin(phi), fw = r.range(0.48, 0.72), sn = sqrt(1 - fw * fw);
        const nl = o.needle * r.range(0.72, 1.18) * (1 - 0.35 * s * s * s), c = cos(ang), d = sin(ang), bx = lerp(p[0], q[0], f), by = lerp(p[1], q[1], f), bz = lerp(p[3], q[3], f);
        const dx = c * fw - d * lat * sn, dy = d * fw + c * lat * sn;
        put(R, bx, by, bx + dx * nl, by + dy * nl, o.w * thin, o.w * thin * 0.45, bz, bz + up * sn * nl, sat(0.40 + 0.22 * up + r.range(-0.2, 0.2) + 0.22 * s * s), 0, -d * lat, c * lat);
      }
      // What the storm left on the twig itself: a short broken run of snow here and there, more toward its foot.
      if (r() < white) for (let t = r.range(0.05, 0.45) * len, stop = t + r.range(0.01, 0.07); t < min(stop, len * 0.92); ) {
        const s = t / len, k = min(seg - 1, floor(s * seg)), f = s * seg - k, p = pts[k], q = pts[k + 1], w = o.needle * (0.09 + 0.26 * r() * r()), l = w * r.range(0.6, 1.6), a = p[2] + r.range(-0.5, 0.5), x0 = lerp(p[0], q[0], f), y0 = lerp(p[1], q[1], f) + r.range(-1, 1) * w * 0.4, z0 = lerp(p[3], q[3], f) + o.needle * 0.7;
        put(R, x0 - cos(a) * l, y0 - sin(a) * l, x0 + cos(a) * l, y0 + sin(a) * l, w, w, z0, z0, 1, 2, 0, 0); t += (l + w) * r.range(0.6, 1.5);
      }
    }
    return pts;
  };
  const N1 = { needle: 0.024, step: 0.0021, w: 0.00125, white: 0.26 }, N2 = { needle: 0.030, step: 0.0024, w: 0.0016, white: 0.36 }, bare = {};
  // One flat spray: secondaries both sides, tertiaries off those. lop: how much shorter one side is.
  const spray = (R, len, half, gapS, open, shape, o, { bend = 0.03, lop = 1, tert = 0.030, low = 0.45, gone = 0 } = {}) => {
    const spine = twig(R, 0.004, 0, -bend * 0.4, len * 0.975, bend, 0, 0, 0.0085 * (len / 2.3) + 0.003, o, 1);
    // A strong side branch every hand's width and short growth between them, so the edge is ragged fingers and not a leaf.
    const arms = [[], []]; for (const a of arms) for (let x = gapS * 2; x < len; x += len * r.range(0.034, 0.066) + 0.02) a.push([x, r.range(0.86, 1.1), r.range(low, low + 0.25)]);
    const finger = (x, sd) => { let v = 0.5; for (const [c, p, q] of arms[sd < 0 ? 0 : 1]) v = max(v, lerp(q, p, Math.exp(-(((x - c) / (gapS * 1.15)) ** 2)))); return v; };
    let side = 1;
    for (let x = len * 0.045; x < len * 0.965; x += gapS * r.range(0.7, 1.3), side = -side) {
      const s = x / len, a = open * lerp(1, 0.62, s) * r.range(0.86, 1.14), reach = min(shape(s) * half * (side > 0 ? 1 : lop) * finger(x, side) * r.range(0.92, 1.06) / max(0.5, sin(a * 0.86)), (len * 0.975 - x) / cos(a * 0.8));
      if (reach < 0.02 || r() < gone) continue;
      const base = spine[min(spine.length - 1, floor(s / 0.975 * (spine.length - 1)))], zz = r.range(-0.018, 0.018);
      const sec = twig(R, x, base[1], base[2] + a * side, reach, -a * side * 0.30, 0, zz, 0.0036, o, o.white * (1 - 0.4 * s));
      let sd = 1;
      for (let t = reach * 0.18; t < reach * 0.94; t += tert * r.range(0.75, 1.3), sd = -sd) {
        const q = sec[min(sec.length - 1, floor(t / reach * (sec.length - 1)))], l3 = lerp(0.115, 0.045, t / reach) * r.range(0.6, 1.2) * min(1, reach / 0.2 + 0.35);
        const f = t / reach * (sec.length - 1) % 1, q2 = sec[min(sec.length - 1, floor(t / reach * (sec.length - 1)) + 1)];
        twig(R, lerp(q[0], q2[0], f), lerp(q[1], q2[1], f), q[2] + sd * r.range(0.6, 0.95), l3, -sd * 0.2, zz * t / reach, zz + r.range(-0.03, 0.02), 0.002, o, o.white * 0.3 * (1 - t / reach));
      }
    }
  };
  spray(FROND, 2.3, 0.440, 0.027, 0.98, outline, N1, { low: 0.34 });
  // Side shoots: one full, one that grew to one side, one thin and long-fingered. They are laid on boughs at about half this size.
  const feather = (s) => (0.40 + 0.60 * smooth(0, 0.28, s)) * pow(max(0, 1 - pow(s, 1.9)), 0.8);
  spray(SPRIGS[0], 0.9, 0.158, 0.044, 0.92, feather, N2, { bend: 0.06, tert: 0.046 });
  spray(SPRIGS[1], 0.9, 0.150, 0.046, 0.86, feather, N2, { bend: -0.16, lop: 0.62, tert: 0.050, gone: 0.06 });
  spray(SPRIGS[2], 0.9, 0.162, 0.060, 0.80, feather, N2, { bend: 0.12, lop: 0.85, tert: 0.056, low: 0.30, gone: 0.08 });
  // Fringe: branchlets hanging from the underside of a bough.
  for (let x = 0.05; x < 2.26; x += 0.030 * r.range(0.6, 1.4)) {
    const e = pow(sin(PI * pow(x / 2.3, 0.8)), 0.5), l = 0.435 * e * r.range(0.45, 1.08), a = -PI / 2 + r.range(-0.24, 0.34);
    const tw = twig(FRINGE, x, 0.246, a, l, r.range(-0.2, 0.2), r.range(-0.03, 0.03), r.range(-0.03, 0.03), 0.003, N1);
    let sd = r.sign();
    for (let t = l * 0.15; t < l * 0.95; t += 0.036 * r.range(0.7, 1.4), sd = -sd) {
      const q = tw[min(tw.length - 1, round(t / l * (tw.length - 1)))];
      twig(FRINGE, q[0], q[1], q[2] + sd * r.range(0.4, 0.7), r.range(0.05, 0.12), -sd * 0.3, q[3], q[3] + r.range(-0.03, 0.03), 0.0018, N1);
    }
  }
  // Dead wood for snags and the shaded underside of living trees.
  const dead = (x, y, a, len, w, depth) => {
    const p = twig(DEAD, x, y, a, len, r.range(-0.35, 0.35), 0, 0, w, bare);
    if (depth > 0) for (let t = 0.12, sd = r.sign(); t < 0.97; t += r.range(0.05, 0.13), sd = -sd) {
      const q = p[min(p.length - 1, round(t * (p.length - 1)))];
      dead(q[0], q[1], q[2] + sd * r.range(0.5, 1.0), min(len * r.range(0.16, 0.42) * (1.1 - t * 0.6), max(0.03, 0.20 - abs(q[1])), max(0.03, 1.15 - q[0])), w * 0.5, depth - 1);
    }
  };
  dead(0.004, 0, 0, 1.08, 0.0085, 2);
  return new Float32Array(out);
}

const NEEDLE_VS = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aW; layout(location=2) in vec4 aT;
out vec3 vC; out vec4 vT; flat out vec2 vD;
void main(){
  float e = float(gl_VertexID>>1), s = float(gl_VertexID&1)*2.0-1.0;
  vec2 k = vec2(1.0, 1.0), d = aP.zw-aP.xy; d.x += 1e-7; d = normalize(d); vec2 n = vec2(-d.y, d.x);
  float w = mix(aW.x, aW.y, e);
  vec2 p = mix(aP.xy, aP.zw, e) + n*w*s + d*w*(e*2.0-1.0)*0.6;
  vC = vec3(s, mix(aW.z, aW.w, e), e*2.0-1.0); vT = aT; vD = n;
  gl_Position = vec4(p*2.0-1.0, clamp(-mix(aW.z, aW.w, e)*6.0, -0.98, 0.98), 1.0);
}`;
// a: tone, wood, height, coverage   b: normal along u and v, snow. Both are premultiplied by the downsample that follows.
const NEEDLE_FS = `
in vec3 vC; in vec4 vT; flat in vec2 vD; layout(location=0) out vec4 a; layout(location=1) out vec4 b;
void main(){
  float hgt = clamp(vC.y*11.0+0.55, 0.0, 1.0);
  if (vT.y > 1.5) { // a crumb of snow
    vec2 q = vC.xz; if (dot(q,q) > 0.55+0.6*fract(sin(dot(floor(gl_FragCoord.xy*0.5),vec2(12.9898,78.233)))*43758.547)) discard;
    a = vec4(1.0, 0.0, 1.0, 1.0); b = vec4((vD*q.x+vec2(vD.y,-vD.x)*q.y)*0.45+0.5, 1.0, 1.0); return;
  }
  vec2 n = vT.zw*0.62 + vD*vC.x*mix(0.42, 0.9, vT.y);
  a = vec4(vT.x*mix(0.45, 1.0, hgt), vT.y, hgt, 1.0); b = vec4(clamp(n, -0.98, 0.98)*0.5+0.5, 0.0, 1.0);
}`;

// ---- growing -----------------------------------------------------------------------------------------------
// A bough: where it leaves the trunk, how it bends, how wide it is, how much snow it holds.
function grow(kind, seed) {
  const K = KINDS[kind], form = { r: 1, t: 1, b: 1, lop: 0.1, ...K.forms[seed] }, r = rng(kind * 977 + seed * 131 + 5), H = K.H, rad = (y) => trunkAt(H, y, K.snag);
  const lean = r() * TAU, sway = r.range(0.006, 0.013) * H;
  // Trunks are never quite straight: a sweep at the foot from creeping snow, a lazy wander above.
  const bow = form.top === 'bow' ? 0.085 * H : 0;
  const axis = (y) => { const t = y / H, a = sway * (sin(t * 5.2 + lean) - sin(lean)) * 0.6 * (1 - t * 0.5) + sway * 0.7 * (1 - Math.exp(-t * 7)) + bow * max(0, t - 0.70) ** 2 / 0.09; return [a * cos(lean), a * sin(lean)]; };
  const tree = { kind, H, axis, rad, boughs: [], stubs: [], snag: !!K.snag, K, form, R: K.R * form.r, taper: (K.taper || 1) * form.t, end: form.top === 'snap' ? 0.90 : 1 };
  if (K.snag) {
    const top = H * r.range(0.90, 1) * (form.top === 'snap' ? 0.74 : 1); tree.top = top;
    let a = r() * TAU;
    for (let y = H * K.base[0]; y < top - 0.25; y += r.range(0.16, 0.46)) {
      a += 2.4 + r.range(-0.6, 0.6); const q = y / top, L = lerp(1.35, 0.35, q) * pow(r(), 0.7) + 0.12;
      tree.stubs.push({ y, az: a, L, p0: r.range(-18, 22) * DEG, p1: r.range(-50, 10) * DEG, w: rad(y) * r.range(0.22, 0.34), twig: L > 0.5 && r() < 0.75, snow: r.range(0.03, 0.07), seed: r() });
    }
    return tree;
  }
  const y0 = H * r.range(...K.base) * form.b, span = H - y0, asym = r() * TAU, amp = form.lop;
  let y = y0, az = r() * TAU;
  const add = (q, y, a, L, inner) => {
    const p0 = (lerp(K.root[0], K.root[1], pow(q, 1.3)) + r.range(-14, 14) - inner * 12) * DEG, p1 = (lerp(K.tip[0], K.tip[1], pow(q, 1.6)) + r.range(-20, 18) - inner * 8) * DEG;
    const bare = r() < K.bare && L < 1.9 ? 0.25 : 1, load = lerp(K.snow[0], K.snow[1], q) * r.range(0.66, 1.32) * bare; // a bough that shed its load sits higher
    tree.boughs.push({
      y, az: a, L, p0: p0 + (1 - bare) * 0.25, p1: p1 + (1 - bare) * 0.45, curl: r.range(-0.32, 0.32), roll: r.range(-0.22, 0.22), bow: K.bow,
      w: max(0.10, min(L * K.wide * r.range(0.85, 1.25), 0.62) * (1 + 0.25 * q)), vee: lerp(K.vee[0], K.vee[1], q) * DEG * r.range(0.8, 1.2),
      snow: load * smooth(0.0, 0.9, L / 1.3 + 0.25), cover: K.cover * r.range(0.86, 1.08), q, seed: r(), age: inner ? -1 : r.range(-0.6, 1), inner,
    });
  };
  while (y < H * 0.972 * tree.end) {
    const q = (y - y0) / span, step = lerp(K.step[0], K.step[1], pow(q, 0.8));
    const crown = (pow(1 - q, tree.taper) * lerp(K.low, 1, smooth(0, 0.16, q)) * tree.R * H + 0.04 * sqrt(H)) * (1 + 0.34 * LN.n2(y * 0.55 + seed * 9, kind + 0.5));
    const n = max(3, round(lerp(K.arms[0], K.arms[1], q) + r.range(-0.7, 0.7)));
    for (let k = 0; k < n; k++) {
      if (r() < K.gap * (1.15 - q)) continue;
      const a = az + (k / n) * TAU + r.range(-0.42, 0.42); if (form.gap && abs(q - form.gap) < 0.055 && cos(a - asym) < 0.1 && r() < 0.9) continue;
      add(q, y + r.range(-0.55, 0.55) * step, a, crown * lerp(0.62, 1.16, pow(r(), 0.7)) * (1 + amp * cos(a - asym)) * (r() < 0.07 ? 0.55 : 1), 0);
    }
    // Shorter growth between the whorls hides the trunk.
    if (q < 0.85) for (let k = 0; k < n; k++) if (r() < K.fill) add(q, y + r.range(-0.5, 0.5) * step, r() * TAU, crown * r.range(0.40, 0.62), 1);
    az += 2.399 + r.range(-0.4, 0.4); y += step * r.range(0.66, 1.34);
  }
  if (form.top === 'fork') { // a second leader beside the first, with a few short boughs of its own
    const a = asym + 2; tree.fork = (y) => { const p = axis(y), k = 0.034 * H * smooth(0.83 * H, 0.90 * H, y); return [p[0] + sin(a) * k, p[1] + cos(a) * k]; };
    for (let k = 0; k < 11; k++) { const y = H * lerp(0.855, 0.95, k / 11); add(0.92, y, k * 2.4 + r(), lerp(0.42, 0.16, k / 11), 0); tree.boughs[tree.boughs.length - 1].from = tree.fork(y); }
  }
  for (let i = 0; i < K.stubs; i++) {
    const L = r.range(0.18, 0.75); tree.stubs.push({ y: lerp(0.45, y0 + 0.25, (i + r()) / K.stubs), az: i * 2.4 + r.range(-0.5, 0.5), L, p0: r.range(-22, 8) * DEG, p1: r.range(-40, 0) * DEG, w: rad(1) * r.range(0.10, 0.17), twig: L > 0.4, snow: 0, seed: r() });
  }
  for (const b of tree.boughs) bend(tree, b);
  occlude(tree);
  return tree;
}
// Trunk radius at height y for a tree of height H; flares at the root.
function trunkAt(H, y, snag) { const t = clamp(y / H, 0, 1); return (0.070 + 0.0125 * H) * (snag ? pow(1 - t * 0.72, 0.9) * 0.92 : pow(1 - t, 1.25) + 0.02) * (1 + 0.42 * Math.exp(-y * 3.2)); }

// Walk the bough outward: nine frames of position, tangent, side and up.
const BN = 8;
function bend(tree, b) {
  const [ax, az] = b.from || tree.axis(b.y), r0 = b.from ? 0 : tree.rad(b.y) * 0.7, F = new Float32Array((BN + 1) * 12);
  let x = ax + sin(b.az) * r0, y = b.y, z = az + cos(b.az) * r0;
  for (let i = 0; i <= BN; i++) {
    const s = i / BN, p = lerp(b.p0, b.p1, pow(s, b.bow)), a = b.az + b.curl * s * s, c = cos(p), sp = sin(p), sa = sin(a), ca = cos(a);
    const T = [sa * c, sp, ca * c], B0 = [ca, 0, -sa], U0 = [-sa * sp, c, -ca * sp], cr = cos(b.roll * s), sr = sin(b.roll * s);
    F.set([x, y, z, ...T, B0[0] * cr + U0[0] * sr, U0[1] * sr, B0[2] * cr + U0[2] * sr, U0[0] * cr - B0[0] * sr, U0[1] * cr, U0[2] * cr - B0[2] * sr], i * 12);
    x += T[0] * b.L / BN; y += T[1] * b.L / BN; z += T[2] * b.L / BN;
  }
  b.F = F;
}
const FR = new Float32Array(12);
function frame(b, s) { // allowed to run a little past the tip
  const t = max(0, s) * BN, i = min(BN - 1, floor(t)), f = t - i, A = i * 12;
  for (let k = 0; k < 12; k++) FR[k] = b.F[A + k] + (b.F[A + 12 + k] - b.F[A + k]) * f;
  return FR;
}
// Ambient light reaching each bough, from above and from below, treating the others as discs that block it.
function occlude(tree) {
  const D = [], S = [0.12, 0.45, 0.75, 1];
  for (const b of tree.boughs) for (const s of [0.28, 0.6, 0.88]) { const f = frame(b, s); D.push(f[0], f[1], f[2], f[9], f[10], f[11], outline(s) * b.w * 2 * b.L * 0.32 * 0.85); }
  const d = new Float32Array(D), n = d.length / 7;
  for (const b of tree.boughs) {
    b.up = new Float32Array(4); b.dn = new Float32Array(4);
    for (let k = 0; k < 4; k++) {
      const f = frame(b, S[k]), px = f[0], py = f[1], pz = f[2], ux = f[9], uy = f[10], uz = f[11];
      const rl = hypot(px, pz) || 1, ox = px / rl, oz = pz / rl; // undersides look down and out
      let up = 0, dn = 0;
      for (let j = 0, o = 0; j < n; j++, o += 7) {
        const dx = d[o] - px, dy = d[o + 1] - py, dz = d[o + 2] - pz, q = dx * dx + dy * dy + dz * dz;
        if (q < 0.05 || q > 30) continue;
        const l = 1 / sqrt(q), A = d[o + 6], e = abs(dx * d[o + 3] + dy * d[o + 4] + dz * d[o + 5]) * l, w = (A * (0.25 + 0.75 * e)) / (PI * q + A);
        const cu = (dx * ux + dy * uy + dz * uz) * l; if (cu > 0) up += w * cu;
        const cd = (dx * ox * 0.75 - dy * 0.66 + dz * oz * 0.75) * l; if (cd > 0) dn += w * cd;
      }
      b.up[k] = Math.exp(-up * 1.25); b.dn[k] = Math.exp(-dn * 1.25);
    }
  }
}
const along = (v, s) => { const t = s <= 0.45 ? (s - 0.12) / 0.33 : s <= 0.75 ? 1 + (s - 0.45) / 0.3 : 2 + (s - 0.75) / 0.25, i = clamp(floor(t), 0, 2); return lerp(v[i], v[i + 1], clamp(t - i, 0, 1)); };

// ---- meshing -----------------------------------------------------------------------------------------------
const EXT = 24, LIFT = 0.6; // position range in metres, tallest pillow
const VSIZE = 24;           // bytes: position + edge (4 x i16), normal + lift (4 x i8), uv (2 x u16), ao flex phase material (4 x u8), its bough (4 x i8)
const uvSnow = 8;           // metres covered by the 0..1 uv range on snow and bark

class Geo {
  constructor() { this.v = []; this.solid = []; this.leaf = []; this.n = 0; this.of = [0, 0, 0, 0]; } // of: middle of the bough being meshed, 1 if there is one
  // A grid of nu x nv points; f(i, j, p) fills p = [x, y, z, u, v, ao, flex, edge, lift]. Normals come from the grid itself.
  grid(nu, nv, mat, phase, f, into, flip = 1, soft = null) {
    const P = [], base = this.n, w = nv;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const p = [0, 0, 0, 0, 0, 1, 0, 1, 0]; f(i, j, p); P.push(p); }
    const at = (i, j) => P[clamp(i, 0, nu - 1) * w + clamp(j, 0, nv - 1)];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = at(i + 1, j), b = at(i - 1, j), c = at(i, j + 1), d = at(i, j - 1), p = P[i * w + j];
      const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2];
      let nx = (uy * vz - uz * vy) * flip, ny = (uz * vx - ux * vz) * flip, nz = (ux * vy - uy * vx) * flip;
      const l = hypot(nx, ny, nz); if (l > 1e-9) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 1; nz = 0; }
      if (soft) { const q = soft(p, nx, ny, nz); nx = q[0]; ny = q[1]; nz = q[2]; }
      this.v.push(p[0], p[1], p[2], p[7], nx, ny, nz, p[8], p[3], p[4], p[5], p[6], phase, mat, ...this.of);
    }
    this.n += nu * nv;
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const a = base + i * w + j, b = a + 1, c = a + w, e = c + 1;
      if (flip > 0) into.push(a, c, b, b, c, e); else into.push(a, b, c, b, e, c);
    }
  }
  // Interleave. Snow and bark go first in the index order: they hide needles, never the other way round.
  pack() {
    const n = this.n, buf = new ArrayBuffer(n * VSIZE), i16 = new Int16Array(buf), i8 = new Int8Array(buf), u16 = new Uint16Array(buf), u8 = new Uint8Array(buf), v = this.v;
    let R = 0, top = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 18, a = i * (VSIZE / 2), b = i * VSIZE;
      for (let k = 0; k < 3; k++) i16[a + k] = round(clamp(v[o + k] / EXT, -1, 1) * 32767);
      i16[a + 3] = round(clamp(v[o + 3], -1, 1) * 32767);
      for (let k = 0; k < 3; k++) i8[b + 8 + k] = round(v[o + 4 + k] * 127);
      i8[b + 11] = round(sat(v[o + 7] / LIFT) * 127);
      u16[a + 6] = round(sat(v[o + 8]) * 65535); u16[a + 7] = round(sat(v[o + 9]) * 65535);
      u8[b + 16] = round(sat(v[o + 10]) * 255); u8[b + 17] = round(sat(v[o + 11] / 4) * 255); u8[b + 18] = round(sat(v[o + 12]) * 255); u8[b + 19] = v[o + 13];
      for (let k = 0; k < 3; k++) i8[b + 20 + k] = round(clamp(v[o + 14 + k] / EXT, -1, 1) * 127); i8[b + 23] = v[o + 17] * 127;
      R = max(R, v[o + 13] === MAT.GROUND ? 0 : hypot(v[o], v[o + 2])); top = max(top, v[o + 1]);
    }
    const idx = this.solid.concat(this.leaf);
    return { verts: buf, index: n < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), tris: idx.length / 3, n, R, top };
  }
}

// Level 0 is for touching distance, 1 for the next few rows of trees, 2 for the middle ground.
function mesh(tree, lv) {
  const G = new Geo(), { K, H } = tree;
  trunk(G, tree, lv);
  for (const b of tree.boughs) {
    if (lv === 2 && tree.kind !== 1 && (b.inner ? b.seed < 0.6 : b.age < -0.45) && b.q < 0.8) continue;
    const near = b.y < 5.5 ? 2 : b.y < 10 ? 1 : 0; // 2: boughs a rider gets close to, 1: boughs he looks up at
    const f = frame(b, 0.62); G.of = [f[0], f[1], f[2], 1]; pillow(G, b, lv, near, K); frond(G, b, lv, near, K);
  }
  G.of = [0, 0, 0, 0];
  if (!tree.snag) { core(G, tree, lv); spire(G, tree, lv); }
  for (const s of tree.stubs) if (lv === 0 || (tree.snag && (lv === 1 ? s.L > 0.3 : s.L > 0.45))) stub(G, tree, s, lv);
  if (lv < 2) mound(G, tree, lv);
  return G.pack();
}

function trunk(G, tree, lv) {
  const { H, axis, rad } = tree, top = tree.top || H * 0.985 * tree.end, nr = [9, 5, 3][lv], nh = tree.snag ? [12, 6, 4][lv] : [10, 5, 3][lv], y0 = -0.7;
  const inner = tree.snag ? 1 : 0.22;
  G.grid(nh + 1, nr + 1, MAT.BARK, 0.5, (i, j, p) => {
    const t = pow(i / nh, 1.35), y = lerp(y0, top, t), a = (j / nr) * TAU, [ax, az] = axis(max(y, 0));
    const lump = lv === 0 ? 1 + 0.10 * LN.n3(cos(a) * 1.7, sin(a) * 1.7, y * 1.3 + H) + 0.13 * Math.exp(-max(y, 0) * 2.4) * sin(a * 4 + H) : 1;
    const cut = tree.snag || tree.end < 1, jag = cut && i === nh ? 0.16 * sin(a * 2 + 1) + 0.12 * sin(a * 5) : 0, R = rad(max(y, 0)) * lump * (cut && i === nh ? 0.82 : 1);
    p[0] = ax + sin(a) * R; p[1] = y + jag; p[2] = az + cos(a) * R; p[3] = (j / nr) * 0.25; p[4] = (y + 1) / 24;
    const crown = tree.boughs.length ? smooth(tree.boughs[0].y - 0.6, tree.boughs[0].y + 1.4, y) : 0;
    p[5] = lerp(0.85, inner, crown) * lerp(0.55, 1, smooth(-0.1, 0.8, y)); p[6] = 0; p[7] = 1;
  }, G.solid, -1);
}

// Side shoots leave the rib left and right by turns, swept toward the tip, longest a third of the way out. Close up they carry
// the needles; the snow is laid along them at every level, which is what gives it fingers.
function shoots(b, pairs) {
  const r = rng(1 + floor(b.seed * 1e6)), S = [];
  for (let k = 0; k < pairs * 2; k++) {
    const q = (k + 0.5) / (pairs * 2), th = (lerp(64, 34, q) + r.range(-8, 8)) * DEG, s = lerp(0.12, 0.85, q) + r.range(-0.02, 0.02);
    S.push({ s, sd: k & 1 ? 1 : -1, c: cos(th), n: sin(th), l: outline(min(1, s + 0.10)) * b.w * r.range(0.84, 1.22) / sin(th) + 0.04, sag: r.range(0.25, 0.75), roll: r.range(-0.32, 0.32), R: SPRIGS[r.int(0, 2)], up: r.sign(), full: r.range(0.72, 1.1) });
  }
  return S;
}
// A point on the skin of a bough: s along the rib, x across it, d metres of sag. Leaves the frame there in FR.
function skin(b, s, x, d, p) {
  const f = frame(b, s), c = b.w * 0.2, h = -Math.tan(b.vee) * 0.9 * (sqrt(x * x + c * c) - c);
  p[0] = f[0] + f[6] * x + f[9] * h; p[1] = f[1] + f[7] * x + f[10] * h - d; p[2] = f[2] + f[8] * x + f[11] * h;
}
const sign = (x) => (x < 0 ? -1 : 1);
const pairsOf = (b, K) => (b.L > 1.9 ? 6 : b.L > 1.45 ? 5 : b.L > 1.0 ? 4 : b.L > (K.sprig ? 0.42 : 0.7) ? 3 : 0);

// The snow a bough carries: thick over the rib, running out along the side shoots, tucked in among the needles at the rim.
function pillow(G, b, lv, near, K) {
  if (b.snow < 0.02) return;
  const big = pairsOf(b, K), n = lv === 2 ? 0 : lv ? (big > 3 ? 2 : 1) : big || 2, S = shoots(b, n || 1);
  // No two loads are alike: some have slid off the trunk end, some have lost their nose or one whole side.
  const w0 = K.loose || 0, h1 = (b.seed * 7.13) % 1, h2 = (b.seed * 13.7) % 1, h3 = (b.seed * 29.3) % 1, deep = 1 - w0, id = b.seed * 97;
  const s0 = lerp(0.18, 0.06, b.q) + w0 * 0.24 * h1 * h1, s1 = 0.975 - w0 * 0.24 * h2 * h2 * h2, bald = h3 < 0.14 * w0 ? -1 : h3 > 1 - 0.14 * w0 ? 1 : 0;
  const reach = lerp(0.84, 1.08, deep) * b.cover, valley = lerp(0.62, 0.88, deep), fine = lv === 0 ? 1 : 0.35;
  // Across: from the rib to the shoulder, down the side and a little back under itself. Heights are shares of the full depth.
  const C = lv === 2 || (lv === 1 && big < 4 && w0 > 0.5) ? [[0, 1], [1, 0]] : lv === 0 && near && big ? [[0, 1], [0.58, 0.91], [0.95, 0.52], [0.96, 0]] : [[0, 1], [0.80, 0.74], [0.96, 0]], m = C.length - 1, nv = m * 2 + 1;
  // Along: the trunk end, one row for every shoot, then two to round off the nose. [place, depth, what, shoot]
  const rows = [], deepest = lerp(0.45, 0.60, deep), end = lerp(0.58, 0.74, deep), depth = (s) => (0.55 + 0.45 * smooth(s0, deepest, s)) * lerp(1, end, smooth(deepest, 0.97, s));
  const tip = (k) => { const h = S[k], l = h.l * reach * (h.sd === bald ? 0.42 : 1); return [min(0.97, h.s + (l * h.c) / b.L), l * h.n]; };
  if (lv === 2) rows.push([s0, 0.25, 0], [lerp(s0, s1, 0.62), 0.95, 1], [s1, 0.1, 3]);
  else {
    if (lv === 0) rows.push([s0, 0.30, 0]);
    for (let k = 0; k < n * 2; k++) if (S[k].s > s0 - 0.02 && S[k].s < s1 - 0.09) rows.push([S[k].s, depth(S[k].s), 1, k]);
    if (lv === 0 || big > 3) rows.push([s1 - min(0.05, 0.06 / b.L), depth(s1) * 0.72, 2]);
    rows.push([s1, 0.05, 3]);
  }
  const nu = rows.length, half = (s) => outline(min(1, s + 0.05)) * b.w;
  // Where a row meets the rim on one side: the end of its shoot, or the notch between two.
  const rim = (row, sd) => {
    const [s, , what, k] = row;
    if (what === 0) return [s + 0.02, half(s) * 0.62];
    if (what === 3) return [s - 0.012, b.w * 0.12];
    if (what === 2) return [s, half(s) * 0.60 + 0.05];
    if (lv === 2) return [s, half(s) * reach * lerp(0.94, 1.08, deep)];
    if (S[k].sd === sd) return tip(k);
    const a = k > 0 ? tip(k - 1) : [s0, half(s0) * 0.6], c = k < S.length - 1 ? tip(k + 1) : [s1, b.w * 0.10];
    return [lerp((a[0] + c[0]) / 2, s, 0.25), (a[1] + c[1]) / 2 * valley];
  };
  // Shaded as the soft dome it is, with only part of what its few flat faces say.
  const round1 = (p, nx, ny, nz) => { const k = lv === 2 ? 0.2 : 0.62, x = nx * (1 - k) + p[9] * k, y = ny * (1 - k) + p[10] * k, z = nz * (1 - k) + p[11] * k, q = hypot(x, y, z) || 1; return [x / q, y / q, z / q]; };
  G.grid(nu, nv, MAT.SNOW, b.seed, (i, j, p) => {
    const row = rows[i], what = row[2], e = j - m, sd = e < 0 ? -1 : 1, [g, up] = C[abs(e)], [se, xe] = rim(row, sd), s = lerp(row[0], se, g), h = what === 1 && lv < 2 ? S[row[3]] : null, own = !h || h.sd === sd;
    const n1 = LN.n2(s * b.L * 2.3 + id, sd * 7 + id), n2 = LN.n2(s * b.L * 1.9 + id, 0.5 + (e / m) * 0.8 - id), n3 = LN.n2(s * b.L * 3.7 - id, (e / m) * 1.7 + id);
    const x = sd * xe * g * (1 + 0.22 * n1 * g), l = hypot(x, (s - row[0]) * b.L), rimmed = abs(e) === m;
    const th = b.snow * row[1] * (1 + 0.95 * n2 + 0.32 * fine * n3) * (sd === bald && e ? 0.55 : 1), hi = th * up * (own || up > 0.8 ? 1 : lerp(0.82, 0.96, deep));
    skin(b, s, x, (own && h ? h.sag : 0.45) * l * l * 0.35, p); const f = FR;
    // Snow settles straight down, not square to the bough. Its rim is tucked in among the needles it lies on.
    const t = rimmed ? -(m === 1 ? 0.01 : lerp(0.03, 0.08, deep)) : hi, wx = f[9] * 0.5, wy = f[10] * 0.5 + 0.5, wz = f[11] * 0.5; p[0] += wx * t; p[1] += wy * t; p[2] += wz * t;
    // Texture runs along the surface, down the sides and over the nose, or it would be drawn out into streaks there.
    p[3] = (s * b.L + (what > 1 ? (what - 1) * 0.45 * b.snow : 0) + b.seed * 5) / uvSnow; p[4] = (x + sd * th * (1 - up) * 0.9 + 1.4 + b.seed * 3) / uvSnow;
    const lit = along(b.up, s), dn = along(b.dn, s), roll = (rimmed ? (m === 1 ? 1.0 : 1.95) : g * 1.05) * sd, nod = what === 3 ? 1.25 : what === 2 ? 0.62 : what === 0 ? -0.5 : (s - 0.5) * 0.35, cr = cos(roll) * cos(nod), sr = sin(roll) * cos(nod), sn = sin(nod);
    for (let k = 0; k < 3; k++) p[9 + k] = (k ? (k > 1 ? wz : wy) : wx) * cr * 1.15 + f[6 + k] * sr + f[3 + k] * sn;
    p[5] = lerp(min(lit, dn) * 0.72, 0.15 + 0.85 * lit, pow(up, 0.6)) * (own || g < 0.6 ? 1 : 0.86); p[6] = s * s * b.L; p[8] = max(0, hi + 0.02);
    p[7] = rimmed ? (m === 1 ? lerp(0.10, 0.40, deep) : own ? 0.02 : 0.12) : 1; if (what === 3) p[7] = e ? 0.05 : 0.45;
  }, G.solid, 1, round1);
}

// Needles. Close up: a narrow frond along the rib, side shoots standing off it and a fringe hanging below. Further out one frond, bent to an inverted V.
function frond(G, b, lv, near, K) {
  const pairs = lv === 0 && near ? pairsOf(b, K) : 0, R = K.sprig || b.L < 0.75 ? SPRIG : FROND, nu = [near ? 6 : 4, b.L > 1 ? 4 : 3, 3][lv], tv = Math.tan(b.vee) * (lv === 2 ? 1.45 : 1), slim = pairs ? 0.52 : 1;
  const mu = (s) => lerp(R[0], R[2], 0.004 + s * 0.963), flipU = b.seed > 0.5 ? -1 : 1;
  const soft = (p, nx, ny, nz) => { const l = hypot(p[0], p[2]) + 0.2; const x = nx * 0.75 + (p[0] / l) * 0.45, y = ny * 0.75, z = nz * 0.75 + (p[2] / l) * 0.45, q = hypot(x, y, z) || 1; return [x / q, y / q, z / q]; };
  G.grid(nu, 3, MAT.NEEDLE, b.seed, (i, j, p) => {
    const s = (i / (nu - 1)) * 1.03, a = j - 1, f = frame(b, s), o = lv === 2 ? [0.45, 1.12, 0.55][i] : min(1, outline(min(1, s * 0.98)) * 1.05 + 0.08) * slim, x = a * o * b.w, c = b.w * 0.15, h = -tv * (sqrt(x * x + c * c) - c);
    for (let k = 0; k < 3; k++) p[k] = f[k] + f[6 + k] * x + f[9 + k] * h;
    p[3] = mu(s); p[4] = lerp(R[1], R[3], 0.5 + a * flipU * min(1, o) * 0.485);
    p[5] = lerp(along(b.dn, s), along(b.up, s), 0.35) * (a ? 1 : 0.8); p[6] = s * s * b.L; p[7] = abs(a) * 0.6 + 0.4 * s;
  }, G.leaf, 1, soft);
  if (pairs) for (const h of shoots(b, pairs)) {
    const nw = near === 2 && b.L > 1 ? 3 : 2, l = h.l * h.full * 1.10, w = l * 0.215, cr = cos(h.roll), sr = sin(h.roll);
    G.grid(3, nw, MAT.NEEDLE, b.seed, (i, j, p) => {
      const t = i / 2, e = nw === 3 ? j - 1 : j * 2 - 1, a = t * l, q = e * w, s = h.s + (h.c * a - h.sd * h.n * q * cr) / b.L, x = h.sd * h.n * a + h.c * q * cr;
      skin(b, s, x, h.sag * a * a * 0.45 + abs(e) * w * (nw === 3 ? 0.45 : 0) + 0.01, p); for (let k = 0; k < 3; k++) p[k] += FR[9 + k] * q * sr;
      p[3] = lerp(h.R[0], h.R[2], 0.01 + t * 0.985); p[4] = lerp(h.R[1], h.R[3], 0.5 + e * h.up * 0.485);
      p[5] = lerp(along(b.dn, s), along(b.up, s), 0.35) * (0.72 + 0.28 * t); p[6] = s * s * b.L + a * 0.35; p[7] = 0.5;
    }, G.leaf, 1, soft);
  }
  if (lv === 2 || (lv === 1 && (b.inner || b.L < 0.8))) return;
  // Fringes
  const nf = lv === 0 && near === 2 ? 2 : 1, drop = min(0.5, b.w * 0.78 + 0.05) * (K.sprig ? 0.8 : 1);
  for (let k = 0; k < nf; k++) {
    const side = nf === 1 ? 0 : k ? 0.42 : -0.42, m = lv === 0 ? (near ? 5 : 3) : 3, u0 = b.seed * 0.3 * (k ? 1 : 0.5), u1 = u0 + min(0.7, 0.25 + b.L * 0.25);
    G.grid(m, 2, MAT.NEEDLE, b.seed, (i, j, p) => {
      const s = lerp(0.10, 1, i / (m - 1)), f = frame(b, s), o = outline(s), x = side * o * b.w, h = -tv * abs(x) * 0.9, d = j * drop * (0.07 + 0.95 * o) * (0.76 + 0.48 * ((b.seed * 37.7 + i * 0.618 + k * 0.4) % 1));
      const out = 1 + j * 0.25; // hangs down, a little outward
      p[0] = f[0] + f[6] * x * out + f[9] * h; p[1] = f[1] + f[7] * x + f[10] * h - d; p[2] = f[2] + f[8] * x * out + f[11] * h;
      p[3] = lerp(u0, u1, i / (m - 1)); p[4] = lerp(FRINGE[3] - 0.004, FRINGE[1] + 0.004, j); p[5] = along(b.dn, s) * (j ? 0.95 : 0.6); p[6] = s * s * b.L * 1.1; p[7] = 0;
    }, G.leaf, k ? 1 : -1, soft);
  }
}

// Short, dark, snowless sprays close to the trunk. They keep daylight out of the middle of the crown.
function core(G, tree, lv) {
  const { H, axis, K } = tree, y0 = tree.boughs[0].y - 0.1, y1 = H * 0.94 * tree.end, dy = [0.30, 0.42, 0.75][lv] * (K.sprig ? 0.5 : 1), n = max(3, round((y1 - y0) / dy)), thick = tree.kind !== 1, arms = (thick ? [10, 7, 4] : [4, 3, 2])[lv], wide = lv === 2 ? 1.5 : thick ? 1.15 : 1;
  for (let i = 0; i < n; i++) for (let k = 0; k < arms; k++) {
    const id = (i * 0.618 + k * 0.327 + H) % 1, y = lerp(y0, y1, (i + 0.5 + 0.8 * (id - 0.5)) / n), q = (y - y0) / (H - y0), a = i * 2.4 + (k / arms) * TAU + id * 1.3, [ax, az] = axis(y);
    const L = (0.14 + pow(1 - q, tree.taper) * tree.R * H * (thick ? lerp(0.50, 0.92, (id * 7) % 1) : lerp(0.42, 0.72, (id * 7) % 1))) * (0.7 + 0.3 * smooth(0, 0.1, q)), p0 = lerp(-0.05, -0.85, (id * 13) % 1) + q * 0.5, w = min(0.42, L * 0.34) * wide, sa = sin(a), ca = cos(a), c = cos(p0), sp = sin(p0);
    G.grid(2, lv === 2 ? 2 : 3, MAT.NEEDLE, id, (e, j, p) => {
      const m = lv === 2 ? j * 2 - 1 : j - 1, x = m * w * (e ? 1 : 0.45), h = -abs(m) * w * 0.7;
      p[0] = ax + sa * L * e * c + ca * x; p[1] = y + L * e * sp + h - e * L * 0.12; p[2] = az + ca * L * e * c - sa * x;
      p[3] = lerp(FROND[0], FROND[2], 0.34 + e * 0.64); p[4] = lerp(FROND[1], FROND[3], 0.5 + m * 0.47); p[5] = e ? 0.40 : 0.12; p[6] = e * L * 0.5; p[7] = -0.6;
    }, G.leaf);
  }
}

// The leader: a thin whip of needles with a few clots of snow on it. Some trees grew a second one after losing the first, some just lost it.
function spire(G, tree, lv) {
  if (tree.end < 1) return;
  leader(G, tree, lv, tree.H, tree.axis); if (tree.fork) leader(G, tree, lv, tree.H * 0.968, tree.fork);
}
function leader(G, tree, lv, H, line) {
  const { K } = tree, id = tree.boughs[0].seed * 50, h = 0.045 * tree.H + 0.20, r0 = 0.020 + K.snow[1] * 0.26, nr = [5, 3, 3][lv], nh = [7, 4, 2][lv];
  const axis = (y) => line(min(y, tree.H));
  G.grid(nh + 1, nr + 1, MAT.SNOW, 0.3, (i, j, p) => {
    const t = i / nh, y = H * 1.002 - h * (1 - t), a = (j / nr) * TAU, [ax, az] = axis(y);
    const R = r0 * pow(max(0, 1 - pow(t, 1.6)), 0.6) * (0.35 + 1.0 * abs(sin(t * 8.5 + id))) * (1 + 0.6 * LN.n3(cos(a) + id, sin(a), t * 5));
    p[0] = ax + sin(a) * R; p[1] = y; p[2] = az + cos(a) * R; p[3] = 0.1 + (j / nr) * 0.05; p[4] = 0.1 + t * 0.1; p[5] = 0.9; p[6] = t * 0.3; p[7] = 1; p[8] = 0.02;
  }, G.solid, -1);
  const w = 0.060 + 0.005 * tree.H;
  for (let k = 0; k < 2; k++) G.grid(3, 2, MAT.NEEDLE, 0.3, (i, j, p) => { // two crossed blades drawn out to a point
    const e = [1, 0.62, 0.10][i], x = (j * 2 - 1) * w * e, c = k ? 0.5 : 0.87, d = k ? 0.87 : -0.5, y = H * 1.012 - h * 1.15 * (1 - i / 2), [ax, az] = axis(y);
    p[0] = ax + x * c; p[1] = y; p[2] = az + x * d; p[3] = lerp(SPRIG[0], SPRIG[2], 0.3 + i * 0.32); p[4] = lerp(SPRIG[1], SPRIG[3], 0.5 + (j - 0.5) * 0.70 * e); p[5] = 0.8; p[6] = i * 0.15; p[7] = 0;
  }, G.leaf);
}

// Broken lower branches, and the limbs of dead trees.
function stub(G, tree, s, lv) {
  const [ax, az] = tree.axis(s.y), r0 = tree.rad(s.y) * 0.75, n = lv === 0 ? 4 : 2, nr = 3, sa = sin(s.az), ca = cos(s.az), P = [];
  let l = r0, y = s.y;
  for (let i = 0; i <= n; i++) { const p = lerp(s.p0, s.p1, i / n); P.push([ax + sa * l, y, az + ca * l, p]); l += cos(p) * s.L / n; y += sin(p) * s.L / n; }
  G.grid(n + 1, nr + 1, MAT.BARK, s.seed, (i, j, p) => {
    const c = P[i], w = s.w * lerp(1, 0.28, i / n), a = (j / nr) * TAU, u = cos(a) * w, v = sin(a) * w;
    p[0] = c[0] + ca * v - sa * sin(c[3]) * u; p[1] = c[1] + cos(c[3]) * u; p[2] = c[2] - sa * v - ca * sin(c[3]) * u;
    p[3] = 0.3 + (j / nr) * 0.03; p[4] = (i / n) * s.L / 6 + s.seed * 0.5; p[5] = tree.snag ? 0.9 : 0.6; p[6] = (i / n) * (i / n) * s.L * 0.5;
  }, G.solid);
  if (lv < 2 && s.snow) G.grid(n + 1, 3, MAT.SNOW, s.seed, (i, j, p) => { // a ridge of snow along the top
    const c = P[i], t = i / n, w = s.w * lerp(1.15, 0.7, t), x = (j - 1) * w, h = s.w * 0.55 * lerp(1, 0.3, t) + (j === 1 ? s.snow * (0.6 + 0.8 * sin(s.seed * 40 + i * 1.9) ** 2) * (i === n ? 0.3 : 1) : -s.w * 0.35);
    p[0] = c[0] + ca * x; p[1] = c[1] + h; p[2] = c[2] - sa * x; p[3] = s.seed; p[4] = s.seed; p[5] = 0.95; p[6] = t * t * s.L * 0.5; p[7] = 1; p[8] = 0.03;
  }, G.solid);
  if (s.twig && lv < 2) for (let k = 0; k < (lv === 0 ? 2 : 1); k++) { // fine dead twigs: one painted card, bent, plus one across it
    const w = s.L * 0.32, roll = k ? 1.25 : -0.35, m = lv === 0 ? 4 : 2;
    G.grid(m, 2, MAT.NEEDLE, s.seed, (i, j, p) => {
      const t = i / (m - 1), c = P[min(n, round(t * n))], x = (j * 2 - 1) * w, q = 1.18;
      p[0] = ax + sa * r0 + (c[0] - ax - sa * r0) * q + ca * x * cos(roll); p[1] = s.y + (c[1] - s.y) * q + x * sin(roll) - 0.05 * t; p[2] = az + ca * r0 + (c[2] - az - ca * r0) * q - sa * x * cos(roll);
      p[3] = lerp(DEAD[0] + 0.004, DEAD[2] - 0.004, t); p[4] = lerp(DEAD[1] + 0.004, DEAD[3] - 0.004, j); p[5] = 0.8; p[6] = t * t * s.L; p[7] = 0;
    }, G.leaf);
  }
}

// Snow banked round the foot, dished in against the trunk where the boughs kept the storm off. Its outer side falls away
// more gently than the sun stands, or the whole far half of the ring would lie in shade.
function mound(G, tree, lv) {
  const small = tree.H < 5, R0 = tree.rad(0.1) * 0.8, R1 = small ? 1.15 : tree.snag ? 1.3 : 2.1, nr = lv === 0 ? 8 : 4, na = lv === 0 ? 26 : 12, id = tree.H + tree.K.R * 100, high = small ? 0.16 : 0.13;
  G.grid(nr, na + 1, MAT.GROUND, 0, (i, j, p) => {
    const t = i / (nr - 1), a = (j / na) * TAU, c = cos(a), d = sin(a), wob = 1 + 0.22 * LN.n2(c * 0.9 + id, d * 0.9), r = lerp(R0, R1 * wob, pow(t, 1.1));
    const bank = smooth(0.06, 0.38, t) * (1 - smooth(0.36, 1, t)) * high * (1 + 0.8 * LN.n2(c * 1.3, d * 1.3 + id)), y = 0.13 + bank - 0.17 * smooth(0.6, 1, t) + (small ? 0.10 * (1 - smooth(0, 0.5, t)) : 0);
    p[0] = d * r; p[1] = y; p[2] = c * r; p[3] = 0; p[4] = 0; p[5] = lerp(0.40, 1, smooth(0.05, 0.60, t)); p[6] = 0; p[7] = 1 - t; p[8] = 0;
  }, G.solid);
}

// ---- shaders -----------------------------------------------------------------------------------------------
// A gust front crosses the slope: trunks lean with it, boughs bob, tips tremble.
const WIND = `
float gust(vec2 p){ float t = uCam.w, a = 0.5+0.5*sin(dot(p,vec2(0.031,0.023))-t*0.62); return a*a*(0.65+0.35*sin(dot(p,vec2(-0.011,0.017))+t*0.21)); }
vec3 sway(vec3 p, vec3 base, float H, float flex, float ph){
  float t = uCam.w, g = gust(base.xz), h = clamp((p.y-base.y)/H, 0.0, 1.05), r = base.x*0.37+base.z*0.53; vec2 w = vec2(0.82,0.57);
  p.xz += w*h*h*H*(0.0030+0.0085*g+(0.0014+0.0030*g)*sin(t*1.9+r)) + vec2(-w.y,w.x)*h*h*H*(0.0010+0.0020*g)*sin(t*1.37+r*1.7);
  p.y += flex*(0.010+0.034*g)*sin(t*(2.1+ph*1.3)+ph*41.0+r);
  p.xz += w*flex*(0.004+0.016*g)*sin(t*(3.3+ph*2.0)+ph*70.0);
  return p;
}`;

// How a tree shades itself where its shadow comes from a flat card: the crown is a cone of haze, and light fades with the
// way it has to go through it. q: offset from the trunk, y: height, H R: height and radius of the crown, k: how dense.
// Returns how far to move toward the sun to be clear of the card, and the light that is left.
const CROWN = `
vec2 crown(vec2 q, float y, float H, float R, float k){
  float c = max(length(uSunDir.xz),0.2), b = dot(q,uSunDir.xz)/c, r = max(R*(1.0-y/H),0.05), way = sqrt(max(r*r-dot(q,q)+b*b,0.0))-b;
  return vec2(max(0.35+0.15*R-b,0.0)/c, exp(-max(way,0.0)/(2.0*R)*k));
}`;

// How stout each single tree is, from its tint: with a few meshes per kind, neighbours should not repeat.
const GIRTH = `float girth(float t){ return 0.86+0.28*fract(abs(t)*53.7); }`;

const TREE_VS = FRAME_GLSL + WIND + CROWN + GIRTH + `
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aM; layout(location=8) in vec4 aC;
uniform vec3 uTall;                 // height the mesh was grown at, radius of its crown, how dense it is
#ifdef BAKE
uniform vec3 uRight, uUp, uEye; uniform vec4 uFrame;   // half width, bottom, top, depth
#else
layout(location=4) in vec4 iA;      // foot xyz, scale
layout(location=5) in vec4 iB;      // yaw, lean, ground slope along x and z
layout(location=6) in vec4 iC;      // dither window low, high; snow load; spring
layout(location=7) in vec4 iD;      // tint (negative: mirrored), 1 if a card casts for it, sun reaches above: mountain, neighbours
#ifdef SHADOW
uniform mat4 uVP; uniform float uPush;
#endif
#endif
out vec3 vP, vN; out vec2 vUV; out vec4 vA; flat out float vMat; out float vSide;   // vA: ao, edge, height above the foot, snow depth
flat out vec4 vI; flat out vec3 vJ; out vec2 vK;
void main(){
  float mat = floor(aM.w*255.0+0.5); vMat = mat; vUV = aUV; vec3 p = aPos.xyz*${EXT}.0, n = aNrm.xyz; float flex = aM.y*4.0;
#ifdef BAKE
  vP = p; vA = vec4(aM.x, aPos.w, p.y, aNrm.w*${LIFT}); vI = vec4(0.5, 0.0, 1.0, 1.0); vJ = vec3(1.0, 0.0, 0.0); vK = vec2(0.0, 1.0);
  vec3 V = uEye;
#else
  float mir = iD.x < 0.0 ? -1.0 : 1.0, hi = iC.y, load = iC.z, s = iA.w, gr = mat > 2.5 ? 1.0 : girth(iD.x); p.xz *= vec2(mir*gr, gr); n.x *= mir; n.y *= gr;
  if (mat < 0.5) p.y -= aNrm.w*${LIFT}*(1.0-load)*1.15;
  p.y += flex*((1.0-load)*0.10 + iC.w*0.30);
  float c = cos(iB.x), q = sin(iB.x); mat2 R = mat2(c, -q, q, c);
  p.xz = R*p.xz; n.xz = R*n.xz;
  if (mat > 2.5) { // the bank of snow lies on the slope, whatever the tree does
    p *= mix(1.0, s, 0.6); p.y += dot(p.xz, iB.zw)+length(iB.zw)*(0.12+0.018*uTall.x*s); n = normalize(mix(vec3(0.0,1.0,0.0), n, smoothstep(0.10,0.62,aPos.w))+vec3(-iB.z, 0.0, -iB.w)); vP = iA.xyz+p;
  } else {
    float ls = sin(iB.y); vec2 ld = vec2(q, c); p.xz += ld*p.y*ls; n = normalize(n+vec3(ld.x*n.y, 0.0, ld.y*n.y)*ls);
    vP = sway(iA.xyz+p*s, iA.xyz, uTall.x*s, flex*s, aM.z);
  }
#ifdef CLOSE
  // Never let a tree fill the lens or hide the rider. Whole boughs go, and with the trunk the whole tree, so nothing is left hanging in the air.
  // They go within a hand's breadth of travel: half gone, a crown round the lens would lie over the picture as a screen of dots.
  if (mat < 2.5) {
    vec3 ab = uRider.xyz+vec3(0.0,0.5,0.0)-uCam.xyz, q3 = aC.xyz*${EXT}.0*s; q3.xz = R*(q3.xz*vec2(mir*gr, gr)); q3 += iA.xyz-uCam.xyz;
    vec2 f = iA.xz-uCam.xz; float t = clamp(dot(f,ab.xz)/max(dot(ab.xz,ab.xz),0.01),0.0,1.0);
    float keep = min(smoothstep(1.62,1.70,length(f)), max(smoothstep(0.70,0.77,length(f-ab.xz*t)), smoothstep(0.88,0.95,t)));
    if (aC.w > 0.5) { t = clamp(dot(q3,ab)/max(dot(ab,ab),0.01),0.0,1.0); keep = min(keep, min(smoothstep(1.50,1.60,length(q3)), max(smoothstep(0.92,1.0,length(q3-ab*t)), smoothstep(0.88,0.95,t)))); }
    hi = min(hi, keep);
  }
#endif
  vA = vec4(aM.x, aPos.w, vP.y-iA.y, aNrm.w*${LIFT}); vI = vec4(iC.x, hi, abs(iD.x), load); vJ = vec3(mir, iD.zw);
  vK = mat > 2.5 ? vec2(0.0, 1.0) : mix(vec2(0.0, 1.0), crown(vP.xz-iA.xz, vP.y-iA.y, uTall.x*s, uTall.y*s*gr, uTall.z), iD.y);
#ifdef SHADOW
  if (mat > 2.5) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; } // the bank of snow casts none: its rim melts into ground that would be dark
  vP -= uSunDir.xyz*uPush; gl_Position = uVP*vec4(vP, 1.0); vN = n; vSide = 1.0; return;
#endif
  vec3 V = uCam.xyz-vP;
#endif
  // Needles are lit as a volume: whichever face you look at leans outward from the trunk.
  float sd = dot(n, V); vSide = clamp(sd/length(V)*4.0, -1.0, 1.0);
  if (mat > 0.5 && mat < 1.5) n = sd < 0.0 ? normalize(vec3(n.x*0.25, -n.y, n.z*0.25)*0.8 + vec3(n.x, 0.10, n.z)*0.9) : n;
  vN = n;
#ifdef BAKE
  gl_Position = vec4(dot(p,uRight)/uFrame.x, (dot(p,uUp)-uFrame.y)/(uFrame.z-uFrame.y)*2.0-1.0, -dot(p,uEye)/uFrame.w, 1.0);
#else
  gl_Position = uViewProj*vec4(vP, 1.0);
#endif
}`;

// Needle colour from the painted tone, or wood.
const COLOURS = `
const vec3 SNOW = vec3(0.885,0.915,0.955);
vec3 green(vec2 k){ return mix(mix(vec3(0.006,0.014,0.014), vec3(0.031,0.066,0.054), k.x), vec3(0.085,0.073,0.066)*(0.5+k.x), k.y); }`;

// What a fragment is made of. Shared by the live shader and the photographs.
const SURFACE = COLOURS + `
uniform sampler2D uTwig, uTwigN;
float cover(float a){ return clamp((a-0.5)/max(fwidth(a)*(vMat > 0.5 && vMat < 1.5 ? 1.7 : 1.0),0.02)+0.5, 0.0, 1.0); }
void surface(sampler2D noise, vec2 gx, vec2 gy, out vec3 alb, inout vec3 n, inout float ao, out float snow, out float a, out float thin, out vec2 tw){
  a = 1.0; snow = 0.0; thin = 0.0; tw = vec2(0.5, 0.0); vec3 tg = normalize(vec3(n.z, 0.0, -n.x)+vec3(1e-4,0.0,0.0)), bt = cross(n, tg);
  if (vMat < 0.5) {                 // snow lying on a bough
    vec2 q = vUV*${uvSnow}.0; vec4 m = textureGrad(noise, q/2.3, gx*3.48, gy*3.48);
    a = vA.y*2.4+(m.r-0.5)*1.4+(m.b-0.5)*0.5-0.05; thin = exp(-vA.w*11.0); snow = 1.0; alb = SNOW;
    vec2 d = (textureGrad(noise, q/3.1+0.4, gx*2.6, gy*2.6).rg-0.5)*0.9;   // settled lumps, not wind ripples
    n = normalize(n+(tg*d.x+bt*d.y)*0.80);
#ifdef NEAR
    // Clods from a fist to a hand across. Slope and hollow come from one height, so every hollow is darker too.
    vec2 r = q/1.15+0.13, rx = gx*6.957, ry = gy*6.957; const float E = 0.012; vec3 h = vec3(textureGrad(noise, r, rx, ry).r, textureGrad(noise, r+vec2(E,0.0), rx, ry).r, textureGrad(noise, r+vec2(0.0,E), rx, ry).r);
    vec3 e1 = dFdx(vP), e2 = dFdy(vP), b1 = cross(e2,n), b2 = cross(n,e1); float det = dot(e1,b1); vec2 s = (h.yz-h.x)/E*0.050/1.15*8.0;
    vec3 g = (b1*(gx.x*s.x+gx.y*s.y)+b2*(gy.x*s.x+gy.y*s.y))/(abs(det) > 1e-12 ? det : 1.0); g *= min(1.0, 1.1/max(length(g),1e-4)); n = normalize(n-g);
    ao *= mix(0.72, 1.06, smoothstep(0.28,0.62,h.x));
#endif
  } else if (vMat < 1.5) {          // needles
    vec4 t = textureGrad(uTwig, vUV, gx, gy); vec2 sz = vec2(textureSize(uTwig,0)); vec2 ex = gx*sz, ey = gy*sz; float lod = 0.5*log2(max(max(dot(ex,ex),dot(ey,ey)),1.0));
    a = t.a*(1.0+lod*0.20); vec3 k = t.rgb/max(t.a, 0.03);
    vec3 tn = textureGrad(uTwigN, vUV, gx, gy).xyz/max(t.a,0.03);
#ifdef NEAR
    vec3 e1 = dFdx(vP), e2 = dFdy(vP), b1 = cross(e2,n), b2 = cross(n,e1), T = b1*gx.x+b2*gy.x, B = b1*gx.y+b2*gy.y; float iv = inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));
    n = normalize(n+(T*(tn.x*2.0-1.0)+B*(tn.y*2.0-1.0))*iv*0.85*clamp(t.a*3.0,0.0,1.0));
#endif
    tw = k.rg; alb = green(tw); ao *= mix(0.55, 1.0, k.b); thin = 0.75;
    // Crumbs of snow caught on the twigs, never seen from beneath.
    snow = clamp(tn.z,0.0,1.0)*smoothstep(-0.1, 0.5, vSide)*smoothstep(0.1,0.7,vI.w); alb = mix(alb, SNOW*0.94, snow);
  } else if (vMat < 2.5) {          // bark, plastered with snow on the weather side
    vec2 k1 = vec2(28.0,26.0), k2 = vec2(8.0,6.3); vec3 n0 = n; vec4 m = textureGrad(noise, vUV*k1, gx*k1, gy*k1), m2 = textureGrad(noise, vUV*k2+0.3, gx*k2, gy*k2);
    float crack = smoothstep(0.50,0.78,m.b); alb = mix(vec3(0.096,0.084,0.077)*(0.35+1.0*m2.g+0.7*(m.g-0.5)), vec3(0.028,0.024,0.022), crack*0.85); tw = vec2(clamp(alb.r/0.085-0.5,0.0,1.0),1.0); ao *= 1.0-0.5*crack;
    n = normalize(n+(tg*(m.r-0.5)+bt*(m.g-0.5))*0.9);
    float w = dot(n0, vec3(-0.66,0.30,0.69))*0.75+(m2.r-0.5)*2.0+(m.b-0.4)*0.45+0.55*smoothstep(0.9,0.1,vA.z)-0.62; snow = smoothstep(0.0,0.34,w)*smoothstep(0.25,0.55,vA.x); alb = mix(alb, SNOW, snow); ao = mix(ao, max(ao,0.7), snow);
    n = normalize(mix(n, n0+(tg*(m2.r-0.5)+bt*(m2.g-0.5))*0.35, snow));
  } else { snow = 1.0; alb = SNOW; a = smoothstep(0.14, 0.66, vA.y); }
}`;

// Needles: a rough volume that wraps light, glows green-gold when the sun is behind it. Snow: the mountain's own
// snow, plus light soaking through where it is thin.
const TREE_LIGHT = `
vec3 needles(vec3 alb, vec3 n, vec3 v, float sh, float through, float ao, float thin){
  vec3 l = uSunDir.xyz; float d = dot(n,l), f = max(dot(-v,l),0.0); f *= f;
  vec3 c = alb*uSunCol.rgb*clamp(d*0.80+0.20,0.0,1.0)*sh;
  c += alb*vec3(1.25,1.20,0.50)*uSunCol.rgb*through*thin*(0.06+0.75*f*f)*clamp(0.6-d,0.0,1.0);
  vec3 r = reflect(-v,n); float fr = 0.03+0.30*pow(1.0-max(dot(n,v),0.0),4.0);
  return c + ambient(n)*alb*ao + ambient(r)*fr*ao*ao*0.10;
}
vec3 glow(vec3 n, vec3 v, float through, float thin){ // light inside the snow
  vec3 l = uSunDir.xyz; float f = max(dot(-v,l),0.0); return uSunCol.rgb*vec3(1.0,0.90,0.78)*through*thin*(0.035+0.55*pow(f,5.0))*clamp(0.75-dot(n,l),0.0,1.0);
}`;

const TREE_FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vP, vN; in vec2 vUV; in vec4 vA; flat in float vMat; in float vSide; flat in vec4 vI; flat in vec3 vJ; in vec2 vK; out vec4 o;
uniform float uA2C; uniform sampler2D uBlue;
float blue(){ return texelFetch(uBlue, ivec2(gl_FragCoord.xy)&63, 0).r; }
` + SURFACE + TREE_LIGHT + `
void main(){
  vec3 toCam = uCam.xyz-vP; float dist = length(toCam); vec3 V = toCam/dist, L = uSunDir.xyz; float dn = blue();
  vec2 gx = dFdx(vUV), gy = dFdy(vUV); float hi = vI.y;
#ifdef CLOSE
  hi = min(hi, smoothstep(0.45,1.0,dist));   // the tip of a bough whose middle is further off
#endif
  float show = clamp(1.0-vI.x,0.0,1.0)*hi; if (show <= 0.0 || (uA2C < 0.5 && (dn < vI.x || dn >= hi))) discard;
  vec3 n = normalize(vN), alb; vec2 tw; float ao = vA.x, snow, a, thin;
  if (vMat < 0.5 && gl_FrontFacing != (vJ.x > 0.0)) { if (dot(n,V) > -0.35) discard; n = -n; ao *= 0.45; } // a pillow from below; at its rim the back would show as a thin dark line
  vec3 g = n; surface(uNoiseTex, gx, gy, alb, n, ao, snow, a, thin, tw);
  if (vMat < 2.5) a = cover(a);
  // Changes of level, and the snow bank melting into the slope, are spread over the samples of a pixel, dithered between them.
  if (uA2C > 0.5) { if (vMat > 2.5 || show < 0.99) { a *= show; a = clamp(a+(dn-0.5)*0.25*step(a,0.99), 0.0, 1.0); } if (a < 0.03) discard; }
  else { if (a < (vMat < 2.5 ? 0.5 : dn)) discard; a = 1.0; }
  // Where the surface faces away from the sun, ask instead whether light reaches the far side of it.
  float ndl = dot(g,L), back = smoothstep(0.05,-0.25,ndl);
  float csm = sunShadow(vP+L*((vMat < 0.5 ? 0.30 : 0.16)*back+vK.x), g), far = shadowFade(vP);
  float sun = clamp((vA.z-vJ.y)/9.0+0.5,0.0,1.0)*mix(csm, smoothstep(vJ.z-1.2, vJ.z+1.6, vA.z), far)*vK.y;
  float sh = sun*(1.0-back);
  if (vMat > 2.5) ao *= mix(0.78,1.0,sun);   // the terrain dims its ambient light under trees by as much
  vec3 c = vec3(0.0);
  if (snow < 0.98) { vec3 al = alb*mix(vec3(0.92,1.0,1.10),vec3(1.12,1.04,0.86),vI.z); c = vMat < 1.5 ? needles(al,n,V,sh,sun*back,ao,thin) : al*(uSunCol.rgb*max(dot(n,L),0.0)*sun+ambient(n)*ao); c += alb*lampLight(vP,n); }
  if (snow > 0.02) {
#ifdef NEAR
    if (vMat > 2.5) { // continue the mountain's own relief across the join
      vec2 w = vP.xz, s1 = textureGrad(uSnowTex, w/47.0, dFdx(w)/47.0, dFdy(w)/47.0).xy*2.0-1.0, s2 = textureLod(uSnowTex, vec2(w.x*0.8+w.y*0.6, w.y*0.8-w.x*0.6)/9.7, 1.0).xy*2.0-1.0, s3 = textureLod(uSnowTex, w/1.9, log2(max(dist*0.6,1.0))).xy*2.0-1.0;
      vec2 e = s1*0.20+s2*0.13+s3*0.15*exp(-dist/26.0); n = normalize(vec3(n.x+e.x,n.y,n.z+e.y));
    }
    // Crystals sit in the plane of the snow, which on a bough is often nearly upright.
    float su = vMat > 2.5 ? sun : sun*0.60; vec3 q = abs(g.y) > 0.62 ? vP : vec3(abs(g.x) > abs(g.z) ? vP.z : vP.x, 0.0, vP.y);
    vec3 s = snowBase(n,V,su,ao,SNOW)+vec3(0.90,0.94,0.97)*lampLight(vP,n); if (vMat < 0.5 || vMat > 2.5) s += uSunCol.rgb*su*glints(q,n,V,L,dist)*3.2;
#else
    vec3 s = snowBase(n,V,vMat > 2.5 ? sun : sun*0.60,ao,SNOW)+vec3(0.90,0.94,0.97)*lampLight(vP,n);
#endif
    s += glow(n,V,sun*0.6+sun*back*0.4,thin);
    c = mix(c,s,snow);
  }
  o = finish(c, a);
}`;

const TREE_SHADOW_FS = `
in vec2 vUV; flat in float vMat; in vec4 vA; in vec3 vP, vN; in float vSide; flat in vec4 vI; flat in vec3 vJ; in vec2 vK; uniform sampler2D uTwig, uNoiseTex;
void main(){
  if (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))) >= vI.y) discard;
  if (vMat > 0.5 && vMat < 1.5 && texture(uTwig, vUV).a < 0.38) discard;
  if (vMat < 0.5) { vec4 m = texture(uNoiseTex, vUV*3.48); if (vA.y*2.4+(m.r-0.5)*1.4+(m.b-0.5)*0.5 < 0.55) discard; } // the ragged rim the eye sees
}`;

// ---- pictures of trees -------------------------------------------------------------------------------------
// Past the last mesh a tree is one upright card showing the nearest of the photographs taken of it from all sides.
// Each texel's depth is kept too, so a photograph can be bent to the angle it is really seen from.
const NA = 8, PAD = 0.012;

// a: snow, needle tone, wood, ambient occlusion   b: normal across and up the picture, depth, coverage. All premultiplied.
const BAKE_FS = `
in vec3 vP, vN; in vec2 vUV; in vec4 vA; flat in float vMat; in float vSide; flat in vec4 vI; flat in vec3 vJ; in vec2 vK;
layout(location=0) out vec4 a; layout(location=1) out vec4 b;
uniform sampler2D uNoiseTex; uniform vec3 uRight, uUp, uEye; uniform vec4 uFrame;
` + SURFACE + `
void main(){
  if (vMat > 2.5) discard;
  vec3 n = normalize(vN), alb; vec2 tw; float ao = vA.x, snow, al, thin;
  if (vMat < 0.5 && dot(n,uEye) < 0.0) { n = normalize(n-uEye*dot(n,uEye)*2.0); ao *= 0.5; }
  surface(uNoiseTex, dFdx(vUV), dFdy(vUV), alb, n, ao, snow, al, thin, tw);
  if (al < 0.5) discard;
  a = vec4(snow, tw*(1.0-snow), clamp(ao,0.0,1.0));
  b = vec4(dot(n,uRight)*0.5+0.5, dot(n,uUp)*0.5+0.5, clamp(dot(vP.xz,normalize(uEye.xz))/uFrame.x*0.5+0.5,0.0,1.0), 1.0);
}`;

const FAR_IO = `vec4 vP; IO vec3 vQ; flat IO vec4 vT, vF, vI, vE; flat IO vec3 vJ, vR, vH;`; // vR.y carries the half width in metres
const FAR_VS = FRAME_GLSL + WIND + GIRTH + `
layout(location=0) in vec4 sA;      // foot xyz, height
layout(location=1) in vec4 sB;      // yaw, mesh, tint (negative: mirrored), lean
layout(location=2) in vec2 sC;      // direct sun starts this far up the tree: clear of the mountains, clear of the neighbours
uniform vec4 uTile[${MESHES}];      // corner and size of the first photograph
uniform vec4 uBox[${MESHES}];       // half width per metre of height, texels across and up, how dense the crown is
uniform vec3 uRow;                  // lowest elevation, step, how many
uniform float uPix;                 // size of a pixel at one metre; of a shadow texel when casting
#ifdef SHADOW
uniform mat4 uVP; uniform vec4 uZone;   // x, z, from, to: nearer trees cast from their mesh instead
#else
uniform vec4 uLod;                  // takes over from the mesh between x and y, dissolves between z and w
#endif
out ${FAR_IO.replaceAll('IO', 'out')}
void main(){
  int m = int(sB.y+0.5); float H = sA.w, W = uBox[m].x, G = W*girth(sB.z); vec3 foot = sA.xyz;
  gl_Position = vec4(0.0,0.0,2.0,1.0); vP = vec4(0.0); vQ = vec3(0.0); vT = uTile[m]; vF = vI = vE = vec4(0.0); vJ = vR = vH = vec3(0.0);
#ifdef SHADOW
  vec3 d = uSunDir.xyz; float k = smoothstep(uZone.z, uZone.w, distance(foot.xz,uZone.xy)); if (k <= 0.0) return;
#else
  vec3 d = uCam.xyz-vec3(foot.x, foot.y+H*0.4, foot.z); float D = length(d), k = smoothstep(uLod.x, uLod.y, D), gone = smoothstep(uLod.z, uLod.w, D); if (k <= 0.0 || gone >= 1.0) return;
#endif
  vec2 h = d.xz/max(length(d.xz), 1e-4); float mir = sB.z < 0.0 ? -1.0 : 1.0, id = fract(sB.x*7.31);
  // Which photographs: two neighbours round the tree, two heights. Most of the time only one of each is needed.
  float t = fract((atan(h.x,h.y)-sB.x)*mir/6.2831853)*${NA}.0, e = clamp((atan(d.y, length(d.xz))-uRow.x)/uRow.y, 0.0, uRow.z-1.0), r0 = min(floor(e), uRow.z-2.0), fe = e-r0;
  vec2 ph = uRow.x+uRow.y*vec2(r0, r0+1.0), s = sin(ph), c = cos(ph), lo = -W*abs(s)-${PAD}, hi = c+W*abs(s)+${PAD};
  float yl = min(lo.x/c.x, lo.y/c.y), yh = max(hi.x/c.x, hi.y/c.y), x = float(gl_VertexID&1)*2.0-1.0, y = mix(yl, yh, float(gl_VertexID>>1)), texel = (hi.x-lo.x)*H/uBox[m].z;
  vR = vec3(h.y, G*H, -h.x); vH = vec3(H, G*H*0.8, uBox[m].w); vE = vec4(s, c);
  vec3 p = foot+vec3(h.y,0.0,-h.x)*x*G*H; p.y += y*H; p.xz += vec2(sin(sB.x),cos(sB.x))*sin(sB.w)*max(y*H,0.0); p = sway(p, foot, H, 0.0, 0.0);
  vP = vec4(p, y*H); vQ = vec3(x*mir*0.5+0.5, (y*c-lo)/(hi-lo));
#ifdef SHADOW
  if (fe > 0.5) { r0 += 1.0; vQ.y = vQ.z; }
  vF = vec4(mod(floor(t+0.5),${NA}.0), r0, 0.0, 0.0); vI = vec4(1.0-k, max(log2(uPix/texel),0.0), uPix, 0.0);
  gl_Position = uVP*vec4(p-d*0.07, 1.0);
#else
  vF = vec4(floor(t), fract(t), r0, clamp((fe-0.5+(id-0.5)*0.24)/0.16+0.5, 0.0, 1.0)); vI = vec4(1.0-2.0*k, gone, max(log2(D*uPix/texel)-0.30,0.0), abs(sB.z)); vJ = vec3(mir, sC);
  gl_Position = uViewProj*vec4(p,1.0);
  // The card is flat but the crown is not: bring it forward in depth so the slope in front does not cut its skirt off.
  vec4 g = uViewProj*vec4(p+d/D*G*H*0.8,1.0); if (g.w > 0.3) gl_Position.z = g.z/g.w*gl_Position.w;
#endif
}`;

const FAR_FS = FRAME_GLSL + SHADE_GLSL + CROWN + COLOURS + TREE_LIGHT + `
in ${FAR_IO.replaceAll('IO', 'in')} out vec4 o;
uniform sampler2D uTreeA, uTreeB, uBlue; uniform float uA2C;
float blue(int k){ return texelFetch(uBlue, (ivec2(gl_FragCoord.xy)+ivec2(37,23)*k)&63, 0).r; }
const float STEP = ${(TAU / NA).toFixed(6)};
float A = 0.0, Z = 0.0; vec4 K = vec4(0.0); vec3 N = vec3(0.0);   // coverage, distance in front of the trunk; snow tone wood ao; normal. Weighted sums.
// Add one photograph, turned by dl from where it was taken.
void shot(float f, float dl, float row, float v, vec2 el, float weight){
  float s = sin(dl), c = cos(dl), x = vQ.x*2.0-1.0, lod = vI.z; vec2 at = vT.xy+vec2(f,row)*vT.zw, e = min(0.5*exp2(lod)/(vec2(textureSize(uTreeA,0))*vT.zw), 0.3);
#ifndef LITE
  // Smoothed depth first, or every gap in the crown would tear the picture along the trunk; then once more from where that led.
  float x0 = x; for (int i=0;i<2;i++) { float l = lod+(i == 0 ? 2.5 : 1.2); vec2 k = min(e*exp2(l-lod), vec2(0.3)); vec4 g = textureLod(uTreeB, at+clamp(vec2(x*0.5+0.5,v),k,1.0-k)*vT.zw, l); x = (x0+(g.b*2.0-g.a)/max(g.a,0.25)*s)/c; }
#endif
  vec2 uv = at+clamp(vec2(x*0.5+0.5,v),e,1.0-e)*vT.zw; vec4 a = textureLod(uTreeA,uv,lod), b = textureLod(uTreeB,uv,lod);
  vec2 m = clamp(b.xy/max(b.a,0.01)*2.0-1.0,-1.0,1.0); float w = sqrt(max(1.0-dot(m,m),0.0)), q = b.a*weight;
  vec3 R = vec3(vR.x,0.0,vR.z), F = vec3(-vR.z,0.0,vR.x);   // el: sine and cosine of the height it was taken from
  N += (R*(m.x*c-w*s)*vJ.x+vec3(0.0,el.y*m.y,0.0)-F*(el.x*m.y)+(F*el.y+vec3(0.0,el.x,0.0))*(w*c+m.x*s))*q; A += q; K += a*weight; Z += (b.b*2.0-b.a)*weight/el.y;
}
void main(){
  float dn = blue(0), d2 = blue(1), show = clamp(1.0-vI.x,0.0,1.0)*(1.0-vI.y);
  if (show <= 0.0 || (uA2C < 0.5 && (dn < vI.x || d2 < vI.y))) discard;   // the mesh still owns this pixel, or the tree is dissolving
  float w = smoothstep(0.45,0.55,vF.y), h = vF.w, f1 = mod(vF.x+1.0,${NA}.0), a0 = vF.y*STEP, a1 = a0-STEP;
#ifdef LITE
  bool u = d2*0.98+0.01 < h, r = dn*0.98+0.01 < w; shot(r ? f1 : vF.x, r ? a1 : a0, u ? vF.z+1.0 : vF.z, u ? vQ.z : vQ.y, u ? vE.yw : vE.xz, 1.0);
#else
  if (h < 1.0) { if (w < 1.0) shot(vF.x, a0, vF.z, vQ.y, vE.xz, (1.0-w)*(1.0-h)); if (w > 0.0) shot(f1, a1, vF.z, vQ.y, vE.xz, w*(1.0-h)); }
  if (h > 0.0) { if (w < 1.0) shot(vF.x, a0, vF.z+1.0, vQ.z, vE.yw, (1.0-w)*h); if (w > 0.0) shot(f1, a1, vF.z+1.0, vQ.z, vE.yw, w*h); }
#endif
  // Near the size it was taken at, the outline is cut sharp. Far away a tree is a few pixels wide and coverage is what counts.
  float a = mix(clamp((A-0.52)*3.0+0.5,0.0,1.0), min(A*1.25,1.0), smoothstep(0.7,2.5,vI.z));
  if (uA2C > 0.5) { a *= show; if (a < 0.02) discard; a = clamp(a+(d2-0.5)*0.24*step(a,0.98),0.0,1.0); } else { if (a < 0.30+0.4*dn) discard; a = 1.0; }
  // The averaged normal stays short where it blurs over lumps, which is just what their averaged light needs.
  K /= max(A,0.01); Z /= max(A,0.01); vec3 n = N/max(A,0.01), D = normalize(uCam.xyz-vP.xyz), L = uSunDir.xyz, wp = vP.xyz+D*Z*vR.y, V = D;
  float y = vP.w+wp.y-vP.y, ao = K.w, sn = clamp(K.x,0.0,1.0), back = smoothstep(0.05,-0.25,dot(n,L));
  vec2 own = crown(vR.xz*((vQ.x*2.0-1.0)*vJ.x*vR.y)+vec2(-vR.z,vR.x)*(Z*vR.y), y, vH.x, vH.y, vH.z);
  float sun = clamp((y-vJ.y)/9.0+0.5,0.0,1.0)*mix(sunShadow(wp+L*own.x,n), smoothstep(vJ.z-1.2,vJ.z+1.6,y), shadowFade(wp))*own.y;
  vec2 tw = clamp(K.yz/max(1.0-sn,0.04),0.0,1.0); vec3 c = vec3(0.0), alb = green(tw);
  if (sn < 0.98) c += (needles(alb*mix(vec3(0.92,1.0,1.10),vec3(1.12,1.04,0.86),vI.w),n,V,sun*(1.0-back),sun*back,ao,0.75-0.75*tw.y)+alb*lampLight(wp,n))*(1.0-sn);
  if (sn > 0.02) c += (snowBase(n,V,sun*0.60,ao,SNOW)+glow(n,V,sun*(0.6+0.4*back),0.25)+vec3(0.90,0.94,0.97)*lampLight(wp,n))*sn;
  o = finish(c, a);
}`;
const FAR_CAST_FS = `
in ${FAR_IO.replaceAll('IO', 'in')} uniform sampler2D uTreeB;
void main(){
  if (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))) < vI.x) discard;
  // A ragged edge, fixed to the card so it never crawls; the shadow filter turns it into a soft one.
  vec2 g = floor(vec2((vQ.x*2.0-1.0)*vR.y, vP.w)/vI.z); float r = fract(sin(dot(g,vec2(12.9898,78.233)))*43758.547);
  if (textureLod(uTreeB, vT.xy+(vF.xy+clamp(vQ.xy,0.015,0.985))*vT.zw, vI.y).a < 0.18+0.5*r) discard;
}`;

// ---- the class ---------------------------------------------------------------------------------------------
const MAXI = 2048, IF = 16;                        // mesh instances per frame, floats each
const CELL = 64, CX = -928, CZ = 128, NX = 29, NZ = 66; // cells for culling, rows running downhill
const FAR0 = 1600, FAR1 = 2300;                    // the last pictures dissolve here; the snow itself is painted with forest beyond
const BAND = 0.85;                                 // a level hands over to the next across the last part of its range
const BINS = 5;                                    // three mesh levels on screen, then casters for the first two cascades

// Dither without a pattern: white noise with its low frequencies taken out, evened back to a flat histogram, and again.
function blueNoise(n) {
  const r = rng(77), N = n * n, v = new Float32Array(N).map(() => r()), h = new Float32Array(N), id = new Uint16Array(N), W = [0.06, 0.24, 0.40, 0.24, 0.06], t = new Float32Array(N);
  for (let q = 0; q < 12; q++) {
    for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < 5; k++) s += W[k] * v[(i & ~(n - 1)) | ((i + k - 2) & (n - 1))]; t[i] = s; }
    for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < 5; k++) s += W[k] * t[(i + (k - 2) * n + N) % N]; h[i] = v[i] - s; id[i] = i; }
    id.sort((a, b) => h[a] - h[b]); for (let i = 0; i < N; i++) v[id[i]] = (i + 0.5) / N;
  }
  return new Tex({ w: n, h: n, ifmt: gl.R8, fmt: gl.RED, type: gl.UNSIGNED_BYTE, filter: gl.NEAREST, wrap: gl.REPEAT, data: Uint8Array.from(v, (x) => x * 255.99) });
}

const atRest = () => Array.from({ length: 8 }, () => ({ i: -1, x: 0, v: 0, to: 1, t: 0 })); // trees that somebody has brushed past

export class Forest {
  constructor({ quality = 'high' } = {}) {
    this.quality = quality; const low = this.low = quality === 'low', d = { SHADOW_FAST: low }, far = { SHADOW_FAST: true }; // the wide shadow filter is only worth its nine taps close up
    this.p = {
      needle: new Program('needles', NEEDLE_VS, NEEDLE_FS),
      close: new Program('tree-close', TREE_VS, TREE_FS, { ...d, CLOSE: true, NEAR: !low }),
      mid: new Program('tree-mid', TREE_VS, TREE_FS, far),
      cast: new Program('tree-cast', TREE_VS, TREE_SHADOW_FS, { SHADOW: true }),
      photo: new Program('tree-photo', TREE_VS, BAKE_FS, { BAKE: true }),
      far: new Program('tree-far', FAR_VS, FAR_FS, { ...far, LITE: low }),
      farCast: new Program('tree-far-cast', FAR_VS, FAR_CAST_FS, { SHADOW: true }),
    };
    this.range = { high: [24, 60, 92], medium: [13, 34, 72], low: [10, 17, 42] }[quality]; // where each mesh level ends
    this.shape = low ? [1, 1, 2, 1, 2] : [0, 1, 2, 1, quality === 'high' ? 1 : 2];                                    // mesh level used by each bin
    this.zone = { high: [12, 30], medium: [10, 22], low: [8, 12] }[quality];                 // trees this near cast from meshes: round the rider, ahead of the camera
    this.budget = { high: 600e3, medium: 210e3, low: 90e3 }[quality];                        // triangles on screen; past this every level is pulled in
    this.rows = low ? { lo: -6 * DEG, step: 30 * DEG, n: 2 } : { lo: -14 * DEG, step: 25 * DEG, n: 3 };
    this.inst = new Float32Array(MAXI * IF); this.m = 0;
    this.e = { bin: new Uint8Array(MAXI), i: new Int32Array(MAXI), lo: new Float32Array(MAXI), hi: new Float32Array(MAXI), self: new Float32Array(MAXI) };
    this.seen = new Int32Array(MAXI); this.seenD = new Float32Array(MAXI); this.order = new Int32Array(MAXI); this.count = new Int32Array(65);
    this.first = new Int32Array(BINS * MESHES + 1); this.fill = new Int32Array(BINS * MESHES + 1);
    this.runs = new Int32Array(NZ * 2); this.nRuns = 0; this.shadowRuns = new Int32Array(NZ * 2);
    this.shaken = atRest();
    this.pix = 0.001; this.lodV = new Float32Array(4); this.zoneV = new Float32Array(4); this.eye = new Float32Array(3); this.n = 0; this.light = null;
    this.was = [NaN, 0, 0]; this.fit = 1; // where the camera stood, and how far the levels were pulled in
    this.stats = { level: [0, 0, 0], far: 0, tris: 0, draws: 0, shadowTris: 0, shadowDraws: 0, fit: 1, ms: 0 };
  }

  // ---- once -------------------------------------------------------------------------------------------------
  bake(tex) {
    this.paint(); this.blue = blueNoise(64);
    this.ib = new DynBuffer(MAXI * IF * 4);
    this.trees = []; this.geo = [[], [], []];
    for (let k = 0; k < KINDS.length; k++) for (let s = 0; s < KINDS[k].seeds; s++) {
      const t = grow(k, s); this.trees.push(t);
      for (let l = this.low ? 1 : 0; l < 3; l++) this.geo[l].push(this.upload(mesh(t, l)));
    }
    this.photograph(tex);
    this.cost = Float32Array.from([0, 1, 2].flatMap((l) => this.geo[this.shape[l]].map((g) => g.tris)));
    // Uniform sets are kept, so drawing makes no garbage.
    this.meshU = { uTwig: this.twig, uTwigN: this.twigN, uBlue: this.blue, uA2C: 0 }; this.castU = { uVP: null, uTwig: this.twig, uNoiseTex: tex.noise, uPush: 0.07 };
    this.sheetU = { uTreeA: this.sheetA, uTreeB: this.sheetB, uTile: this.tile, uBox: this.box, uRow: new Float32Array([this.rows.lo, this.rows.step, this.rows.n]) };
    this.farU = { uA2C: 0, uBlue: this.blue, uLod: this.lodV, uPix: 0 }; this.farCastU = { uVP: null, uZone: this.zoneV, uPix: 0 };
  }

  upload(m) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
    const at = (l, n, t, o) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, true, VSIZE, o); };
    at(0, 4, gl.SHORT, 0); at(1, 4, gl.BYTE, 8); at(2, 2, gl.UNSIGNED_SHORT, 12); at(3, 4, gl.UNSIGNED_BYTE, 16); at(8, 4, gl.BYTE, 20);
    const ix = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ix); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ib.b);
    for (let l = 4; l < 8; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, IF * 4, (l - 4) * 16); gl.vertexAttribDivisor(l, 1); }
    gl.bindVertexArray(null);
    return { vao, count: m.index.length, type: m.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, tris: m.tris, R: m.R, top: m.top };
  }

  // Needles are drawn as strokes at twice the size, then averaged down, which also premultiplies them.
  paint() {
    const N = this.low ? 512 : 1024, S = N * 2, data = strokes(this.low ? 1.7 : 1);
    const big = new Target(S, S, { color: [fmtLDR(), fmtLDR()], depth: fmtDepth() }), out = new Target(N, N, { color: [fmtLDR(), fmtLDR()] });
    const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (let l = 0; l < 3; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, l * 16); gl.vertexAttribDivisor(l, 1); }
    this.easel(big); this.p.needle.use(); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.length / 12);
    this.halve(big, out, 0, 0, S, S);
    gl.bindVertexArray(null); gl.deleteVertexArray(vao); gl.deleteBuffer(b); big.free();
    [this.twig, this.twigN] = out.color;
    for (const t of out.color) this.filter(t.t, this.low ? 5 : 6, 4);
    gl.deleteFramebuffer(out.fb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // Every tree from eight sides and two or three heights, twice the size and then shrunk into one sheet.
  photograph(tex) {
    const { low, rows } = this, tw = low ? 48 : 64, bw = tw * NA, W = bw * 4, H = rows.n * 10 * tw; // four across; two rows of tall tiles and one of short
    const big = new Target(bw * 2, rows.n * tw * 8, { color: [fmtLDR(), fmtLDR()], depth: fmtDepth() }), out = new Target(W, H, { color: [fmtLDR(), fmtLDR()] });
    this.tile = new Float32Array(MESHES * 4); this.box = new Float32Array(MESHES * 4);
    const p = this.p.photo.use(); p.set({ uNoiseTex: tex.noise, uTwig: this.twig, uTwigN: this.twigN });
    let x = 0, y = 0;
    for (let m = 0; m < MESHES; m++) {
      const t = this.trees[m], th = tw * (t.K.sprig || t.snag ? 2 : 4), g = this.geo[1][m], w = (Math.max(g.R, this.geo[2][m].R) * 1.02) / t.H;
      this.easel(big); gl.bindVertexArray(g.vao); p.use();
      for (let r = 0; r < rows.n; r++) for (let a = 0; a < NA; a++) {
        const al = (a / NA) * TAU, ph = rows.lo + rows.step * r, sa = sin(al), ca = cos(al), sp = sin(ph), cp = cos(ph), lo = -w * abs(sp) - PAD, hi = cp + w * abs(sp) + PAD;
        gl.viewport(a * tw * 2, r * th * 2, tw * 2, th * 2);
        p.set({ uRight: [ca, 0, -sa], uUp: [-sa * sp, cp, -ca * sp], uEye: [sa * cp, sp, ca * cp], uFrame: [w * t.H, lo * t.H, hi * t.H, t.H * 1.5] });
        gl.drawElements(gl.TRIANGLES, g.count, g.type, 0);
      }
      this.halve(big, out, x, y, bw * 2, rows.n * th * 2);
      this.tile.set([x / W, y / H, tw / W, th / H], m * 4); this.box.set([w, tw, th, t.K.haze || 0], m * 4);
      x += bw; if (x >= W) { x = 0; y += rows.n * th; }
    }
    big.free(); [this.sheetA, this.sheetB] = out.color; for (const t of out.color) this.filter(t.t, 5, 1);
    gl.deleteFramebuffer(out.fb); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
  }
  easel(target) {
    target.bind(); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  halve(a, b, x, y, w, h) { // exact 2x2 box filter, one attachment at a time (some drivers drop the others)
    this.fbs ||= [gl.createFramebuffer(), gl.createFramebuffer()];
    const [R, D] = this.fbs; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, D);
    for (let i = 0; i < 2; i++) {
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.color[i].t, 0); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.color[i].t, 0);
      gl.blitFramebuffer(0, 0, w, h, x, y, x + w / 2, y + h / 2, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  filter(t, top, aniso) {
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, top); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso > 1 && caps.aniso > 1) gl.texParameterf(gl.TEXTURE_2D, caps.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, min(aniso, caps.aniso));
  }

  // ---- per mountain -----------------------------------------------------------------------------------------
  setWorld(world) { atOnce(this.raising(world)); }
  *raising(world) { // in slices: see slices.js
    const { n, data } = world.trees; this.n = n; this.world = world; this.data = data; this.light = null;
    this.load = new Float32Array(n).fill(1); this.slope = new Float32Array(n * 2).fill(NaN); this.spring = new Uint8Array(n); this.sun = new Float32Array(n * 2).fill(-100);
    for (const s of this.shaken) s.i = -1;
    this.id = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const v = data[i * 8 + 5]; this.id[i] = FIRST[v] + floor(((data[i * 8 + 6] * 97.31) % 1) * KINDS[v].seeds); if ((i & 4095) === 4095) yield; }
    // Sort into cells. A row of cells is one run of memory, so what the camera sees of it is one draw.
    const cell = new Uint16Array(n), start = (this.start = new Int32Array(NX * NZ + 1)), lo = (this.cellLo = new Float32Array(NX * NZ).fill(1e9)), hi = (this.cellHi = new Float32Array(NX * NZ).fill(-1e9));
    for (let i = 0; i < n; i++) {
      const o = i * 8, c = cell[i] = clamp(floor((CZ - data[o + 2]) / CELL), 0, NZ - 1) * NX + clamp(floor((data[o] - CX) / CELL), 0, NX - 1);
      start[c + 1]++; lo[c] = min(lo[c], data[o + 1]); hi[c] = max(hi[c], data[o + 1] + data[o + 3] + 1);
      if ((i & 4095) === 4095) yield;
    }
    for (let c = 0; c < NX * NZ; c++) start[c + 1] += start[c];
    const next = start.slice(), sorted = (this.sorted = new Int32Array(n));
    for (let i = 0; i < n; i++) sorted[next[cell[i]]++] = i;
    yield;
    const f = new Float32Array(n * 8);
    for (let k = 0; k < n; k++) {
      if ((k & 2047) === 2047) yield;
      const i = sorted[k], o = i * 8, q = k * 8;
      f[q] = data[o]; f[q + 1] = data[o + 1]; f[q + 2] = data[o + 2]; f[q + 3] = data[o + 3];
      f[q + 4] = data[o + 4]; f[q + 5] = this.id[i]; f[q + 6] = this.tint(i); f[q + 7] = data[o + 7];
    }
    if (!this.farVao) { this.farVao = gl.createVertexArray(); this.farB = gl.createBuffer(); this.sunB = gl.createBuffer(); }
    gl.bindVertexArray(this.farVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.farB); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    for (let l = 0; l < 3; l++) { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); }
    gl.bindVertexArray(null);
  }
  free() { if (this.farVao) { gl.deleteVertexArray(this.farVao); gl.deleteBuffer(this.farB); gl.deleteBuffer(this.sunB); } this.farVao = this.farB = this.sunB = null; }
  twin() { return twin(this, { farVao: null, farB: null, sunB: null, shaken: atRest() }); }
  take(second) { take(this, second); }
  tint(i) { const t = this.data[i * 8 + 6]; return ((t * 31.7) % 1 < 0.5 ? -1 : 1) * (0.001 + t); }

  // How far up each tree direct sun begins, for the parts of the mountain no shadow cascade reaches.
  sunlit(sun) { atOnce(this.lighting(sun)); }
  *lighting(sun) {
    const { data, n, world, sun: out } = this, flat = hypot(sun[0], sun[2]), sx = sun[0] / flat, sz = sun[2] / flat, tan = sun[1] / flat, R = world.region;
    if (R) { // the mountains: carry the height of their shadow edge across the map, row by row from the sunward side
      const { H, w, h, cell, x0, z0 } = R, hz = max(-sun[2], 0.05), dx = sun[0] / hz, rise = (sun[1] / hz) * cell, last = floor((z0 - 124) / cell);
      const j1 = min(h - 1, floor((z0 + 4070) / cell) + 1), N = j1 - last + 1, edge = new Float32Array(N * w);
      let prev = new Float32Array(w).fill(-1e9), cur = new Float32Array(w);
      const row = (j) => {
        const q = (j + 1) * w;
        for (let i = 0; i < w; i++) {
          const x = clamp(i + dx, 0, w - 1.001), a = x | 0, f = x - a, hh = H[q + a] + (H[q + a + 1] - H[q + a]) * f, ss = prev[a] + (prev[a + 1] - prev[a]) * f;
          cur[i] = (hh > ss ? hh : ss) - rise;
        }
        if (j <= j1) edge.set(cur, (j - last) * w);
        const t = prev; prev = cur; cur = t;
      };
      for (let j = h - 2; j >= last; j--) { row(j); if (!(j & 31)) yield; }
      for (let i = 0; i < n; i++) {
        if ((i & 4095) === 4095) yield;
        const gx = clamp((data[i * 8] - x0) / cell, 0, w - 2), gz = clamp((z0 - data[i * 8 + 2]) / cell - last, 0, N - 2), a = gx | 0, b = gz | 0, o = b * w + a, u = gx - a;
        out[i * 2] = clamp(lerp(lerp(edge[o], edge[o + 1], u), lerp(edge[o + w], edge[o + w + 1], u), gz - b) - data[i * 8 + 1], -100, 100);
      }
    } else out.fill(-100);
    // The neighbours: whatever stands up-sun within the length of its own shadow.
    const S = 16, w = 118, h = 266, X = -944, Z = 160, start = new Int32Array(w * h + 1), at = new Int32Array(n), list = new Int32Array(n);
    for (let i = 0; i < n; i++) start[(at[i] = clamp(((Z - data[i * 8 + 2]) / S) | 0, 0, h - 1) * w + clamp(((data[i * 8] - X) / S) | 0, 0, w - 1)) + 1]++;
    for (let c = 0; c < w * h; c++) start[c + 1] += start[c];
    const next = start.slice(); for (let i = 0; i < n; i++) list[next[at[i]]++] = i;
    yield;
    const reach = min(90, 18 / tan), tree = (i) => {
      const x = data[i * 8], y = data[i * 8 + 1], z = data[i * 8 + 2]; let top = -100;
      for (let s = 6; s < reach; s += S * 0.8) {
        const cx = (x + sx * s - X) / S - 0.5, cz = (Z - z - sz * s) / S - 0.5, a0 = clamp(floor(cx), 0, w - 2), b0 = clamp(floor(cz), 0, h - 2);
        for (let b = b0; b < b0 + 2; b++) for (let k = start[b * w + a0], e = start[b * w + a0 + 2]; k < e; k++) {
          const j = list[k] * 8, ex = data[j] - x, ez = data[j + 2] - z, along = ex * sx + ez * sz; if (along < 0.8) continue;
          const off = abs(ex * sz - ez * sx), v = data[j + 5], spread = (v === 4 ? 0.05 : v === 3 ? 0.26 : 0.17) * data[j + 3] + 0.8; if (off > spread) continue;
          const t = data[j + 1] + data[j + 3] * (1 - off / spread) - along * tan - y; if (t > top) top = t;
        }
      }
      out[i * 2 + 1] = top;
    };
    for (let i = 0; i < n; i++) { tree(i); if ((i & 255) === 255) yield; }
    const c = new Float32Array(n * 2), { sorted } = this;
    for (let k = 0; k < n; k++) { c[k * 2] = out[sorted[k] * 2]; c[k * 2 + 1] = out[sorted[k] * 2 + 1]; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sunB); gl.bufferData(gl.ARRAY_BUFFER, c, gl.STATIC_DRAW);
  }

  // The rider brushed past: the nearest tree springs back and drops its snow.
  shake(x, y, z, strength = 1) {
    if (!this.n) return;
    let best = -1, bd = 25;
    this.world.treesNear(x, z, 5, (i, q) => { q -= this.data[i * 8 + 3] * 0.05; if (q < bd) { bd = q; best = i; } });
    if (best < 0) return;
    let s = this.shaken.find((k) => k.i === best);
    if (!s) { s = this.shaken.reduce((a, b) => (b.i < 0 && a.i >= 0) || (a.i >= 0 && b.t > a.t) ? b : a); if (s.i >= 0) this.settle(s); s.i = best; s.x = 0; s.v = 0; s.to = this.load[best]; this.spring[best] = this.shaken.indexOf(s) + 1; }
    s.t = 0; s.v -= 9 * strength; s.to = max(0.05, s.to - 0.85 * strength);
  }
  settle(s) { this.load[s.i] = s.to; this.spring[s.i] = 0; s.i = -1; }
  // A new run down the same mountain: it has snowed on the trees that were hit.
  reset() { for (const s of this.shaken) if (s.i >= 0) this.settle(s); if (this.load) this.load.fill(1); }

  // ---- per frame --------------------------------------------------------------------------------------------
  prepare(view, dt) {
    if (!this.n) return;
    const t0 = performance.now(), { data, e, seen, seenD, order, count, first, fill, start, sorted, stats, id } = this;
    if (view.light !== this.light) { this.light = view.light; this.sunlit(view.light.sun); }
    this.bounce(dt); this.a2c = !!view.post.ms;
    const cam = view.cam.pos, P = view.planes, tan = Math.tan(view.cam.fov / 2), k = clamp(0.554 / tan, 0.75, 1.6), far = this.range[2] * k, fixed = this.force; // force: 0..2 one mesh level, 3 pictures only (dev page)
    // Shadow meshes: round the rider, and ahead of the camera, a little sunward because that is where the shadows in view start.
    const fl = hypot(view.fwd[0], view.fwd[2]) || 1, sl = view.light.sun, z0 = this.zone[0], z1 = this.zone[1], rx = this.rx = view.rider[0], rz = this.rz = view.rider[2];
    const zx = this.zx = cam[0] + (view.fwd[0] / fl) * 20 + sl[0] * 12, zz = this.zz = cam[2] + (view.fwd[2] / fl) * 20 + sl[2] * 12;

    let n = 0; this.m = 0; count.fill(0); first.fill(0);
    const reach = max(far, 34 + z1), c0 = clamp(floor((cam[0] - reach - CX) / CELL), 0, NX - 1), c1 = clamp(floor((cam[0] + reach - CX) / CELL), 0, NX - 1), d0 = clamp(floor((CZ - cam[2] - reach) / CELL), 0, NZ - 1), d1 = clamp(floor((CZ - cam[2] + reach) / CELL), 0, NZ - 1);
    for (let d = d0; d <= d1; d++) for (let q = start[d * NX + c0], end = start[d * NX + c1 + 1]; q < end; q++) {
      const i = sorted[q], o = i * 8, x = data[o], y = data[o + 1], z = data[o + 2], h = data[o + 3], dx = x - cam[0], dz = z - cam[2], dy = y + h * 0.4 - cam[1], D2 = dx * dx + dy * dy + dz * dz;
      const near0 = hypot(x - rx, z - rz), near1 = hypot(x - zx, z - zz); // these cast whether or not they are on screen, or even in range
      if (near0 < z0) this.enter(3, i, 0, 1 - smooth(z0 * 0.8, z0, near0), 0);
      if (near1 < z1) this.enter(4, i, 0, 1 - smooth(z1 * 0.8, z1, near1), 0);
      if (D2 > far * far) { if (this.load[i] < 1 && !this.spring[i]) this.load[i] = 1; continue; } // from here on its photograph shows it laden
      const R = h * 0.15 + 0.9; let out = false;
      for (let p = 0; p < 6 && !out; p++) { const f = P[p]; out = f[0] * (f[0] > 0 ? x + R : x - R) + f[1] * (f[1] > 0 ? y + h : y - 0.5) + f[2] * (f[2] > 0 ? z + R : z - R) + f[3] < 0; }
      if (out || n >= MAXI) continue;
      seen[n] = i; seenD[n++] = sqrt(D2);
    }
    // In a thicket every level is pulled in just enough to stay within the triangle budget.
    let fit = 1;
    if (fixed === undefined && this.tally(n, k) > this.budget) { let lo = 0.3, hi = 1; for (let q = 0; q < 7; q++) { fit = (lo + hi) / 2; if (this.tally(n, k * fit) > this.budget) hi = fit; else lo = fit; } fit = lo; }
    // The levels move in and out gently, or their edges would jump by metres from one frame to the next.
    if (hypot(cam[0] - this.was[0], cam[1] - this.was[1], cam[2] - this.was[2]) < 12) fit = this.fit + (fit - this.fit) * (1 - Math.exp(-dt * 5));
    this.fit = fit; this.was[0] = cam[0]; this.was[1] = cam[1]; this.was[2] = cam[2];
    const b0 = this.range[0] * k * fit, b1 = this.range[1] * k * fit, b2 = far * fit, a0 = b0 * BAND, a1 = b1 * BAND, a2 = b2 * BAND; stats.fit = fit;
    this.lodV[0] = fixed === 3 ? -2 : a2; this.lodV[1] = fixed === 3 ? -1 : b2; this.lodV[2] = FAR0; this.lodV[3] = FAR1; this.pix = (2 * tan) / view.post.h;
    // Nearest first, so what they hide is rejected early.
    const slot = 64 / far;
    for (let j = 0; j < n; j++) count[min(63, (seenD[j] * slot) | 0) + 1]++;
    for (let j = 0; j < 64; j++) count[j + 1] += count[j];
    for (let j = 0; j < n; j++) order[count[min(63, (seenD[j] * slot) | 0)]++] = j;
    for (let q = 0; q < n; q++) {
      const j = order[q], i = seen[j], D = seenD[j], o = i * 8, x = data[o], z = data[o + 2];
      const self = min(smooth(z1 * 0.8, z1, hypot(x - zx, z - zz)), smooth(z0 * 0.8, z0, hypot(x - rx, z - rz))); // 1 where only a card casts for it
      if (fixed !== undefined) { if (fixed < 3) this.enter(fixed, i, 0, 1, self); continue; }
      // The next level fades in fully before the last one starts to go, so the change never lets the background through.
      const u = smooth(a0, b0, D) * 2, v = smooth(a1, b1, D) * 2, w = smooth(a2, b2, D) * 2;
      if (u < 2) this.enter(0, i, 0, min(1, 2 - u), self);
      if (u > 0 && v < 2) this.enter(1, i, max(0, 1 - u), min(1, 2 - v), self);
      if (v > 0 && w < 2) this.enter(2, i, max(0, 1 - v), min(1, 2 - w), self);
    }
    for (let b = 0; b < BINS * MESHES; b++) { first[b + 1] += first[b]; fill[b] = first[b]; }
    for (let j = 0; j < this.m; j++) this.put(this.inst, fill[e.bin[j]]++, e.i[j], e.lo[j], e.hi[j], e.self[j]);
    this.ib.upload(this.inst, this.m * IF);

    this.nRuns = fixed === undefined || fixed === 3 ? this.cull(P, cam, FAR1, this.runs) : 0;
    stats.tris = stats.draws = stats.shadowTris = stats.shadowDraws = 0; for (let l = 0; l < 3; l++) stats.level[l] = first[(l + 1) * MESHES] - first[l * MESHES];
    stats.ms = performance.now() - t0;
  }
  enter(bin, i, lo, hi, self) {
    const { e, m } = this; if (m >= MAXI) return;
    const b = bin * MESHES + this.id[i]; e.bin[m] = b; e.i[m] = i; e.lo[m] = lo; e.hi[m] = hi; e.self[m] = self; this.first[b + 1]++; this.m++;
  }
  // Triangles on screen if the levels ended at k times their usual range.
  tally(n, k) {
    const { seen, seenD, id, cost } = this, b0 = this.range[0] * k, b1 = this.range[1] * k, b2 = this.range[2] * k, a0 = b0 * BAND, a1 = b1 * BAND; let t = 0;
    for (let j = 0; j < n; j++) { const D = seenD[j], m = id[seen[j]]; if (D < b0) t += cost[m]; if (D > a0 && D < b1) t += cost[MESHES + m]; if (D > a1 && D < b2) t += cost[2 * MESHES + m]; }
    return t;
  }
  // Trees that were hit: boughs ring down over a second or two while the snow slides off.
  bounce(dt) {
    for (let q = 0; q < this.shaken.length; q++) {
      const s = this.shaken[q]; if (s.i < 0) continue;
      for (let h = min(dt, 0.1); h > 0; h -= 0.012) { const a = min(h, 0.012); s.v += (-150 * s.x - 5.5 * s.v) * a; s.x += s.v * a; }
      s.t += dt; this.load[s.i] = s.to + (this.load[s.i] - s.to) * Math.exp(-dt * 7);
      if (s.t > 3) this.settle(s);
    }
  }
  put(inst, k, i, lo, hi, self) {
    const { data, slope } = this, o = i * 8, q = k * IF, sp = this.spring[i];
    if (slope[i * 2] !== slope[i * 2]) { // first time anyone comes this close
      const { terrainAt: f } = this.world, x = data[o], z = data[o + 2], d = 0.9;
      slope[i * 2] = clamp((f(x + d, z) - f(x - d, z)) / (2 * d), -1.5, 1.5); slope[i * 2 + 1] = clamp((f(x, z + d) - f(x, z - d)) / (2 * d), -1.5, 1.5);
    }
    inst[q] = data[o]; inst[q + 1] = data[o + 1]; inst[q + 2] = data[o + 2]; inst[q + 3] = data[o + 3] / KINDS[data[o + 5]].H;
    inst[q + 4] = data[o + 4]; inst[q + 5] = data[o + 7]; inst[q + 6] = slope[i * 2]; inst[q + 7] = slope[i * 2 + 1];
    inst[q + 8] = lo; inst[q + 9] = hi; inst[q + 10] = this.load[i]; inst[q + 11] = sp ? this.shaken[sp - 1].x : 0;
    inst[q + 12] = this.tint(i); inst[q + 13] = self; inst[q + 14] = this.sun[i * 2]; inst[q + 15] = this.sun[i * 2 + 1];
  }
  // Visible stretch of every row of cells, nearest row first. Returns how many there are.
  cull(P, cam, far, runs) {
    const { start, cellLo: lo, cellHi: hi } = this, mid = clamp(floor((CZ - cam[2]) / CELL), 0, NZ - 1); let n = 0;
    for (let s = 0; s < NZ * 2; s++) {
      const d = mid + (s & 1 ? -1 : 1) * ((s + 1) >> 1); if (d < 0 || d >= NZ) continue;
      const z1 = CZ - d * CELL + 3, z0 = z1 - CELL - 6, dz = max(z0 - cam[2], cam[2] - z1, 0); if (dz > far) continue;
      let a = -1, b = -1;
      for (let c = 0; c < NX; c++) {
        const o = d * NX + c; if (start[o] === start[o + 1]) continue;
        const x0 = CX + c * CELL - 3, x1 = x0 + CELL + 6, dx = max(x0 - cam[0], cam[0] - x1, 0); if (dx * dx + dz * dz > far * far) continue;
        let out = false;
        for (let p = 0; p < 6 && !out; p++) { const f = P[p]; out = f[0] * (f[0] > 0 ? x1 : x0) + f[1] * (f[1] > 0 ? hi[o] : lo[o]) + f[2] * (f[2] > 0 ? z1 : z0) + f[3] < 0; }
        if (!out) { if (a < 0) a = c; b = c; }
      }
      if (a >= 0) { runs[n * 2] = start[d * NX + a]; runs[n * 2 + 1] = start[d * NX + b + 1]; n++; }
    }
    return n;
  }

  drawBin(p, l, m) {
    const b = l * MESHES + m, a = this.first[b], n = this.first[b + 1] - a, g = this.geo[this.shape[l]][m]; if (!n) return 0;
    if (p.u.uTall) { const H = this.trees[m].H; gl.uniform3f(p.u.uTall.loc, H, this.box[m * 4] * H * 0.8, this.box[m * 4 + 3]); }
    gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib.b);
    for (let k = 0; k < 4; k++) gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, IF * 4, a * IF * 4 + k * 16);
    gl.drawElementsInstanced(gl.TRIANGLES, g.count, g.type, 0, n); return g.tris * n;
  }
  drawRuns(runs, n) {
    let c = 0; gl.bindVertexArray(this.farVao);
    for (let i = 0; i < n; i++) {
      const a = runs[i * 2], k = runs[i * 2 + 1] - a; c += k;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.farB); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, a * 32); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, a * 32 + 16);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sunB); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 8, a * 8);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k);
    }
    return c;
  }
  draw(pass) {
    if (!this.n) return;
    const { stats, zoneV: zone } = this;
    if (pass === 'main') {
      gl.disable(gl.CULL_FACE); if (this.a2c) { gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, false); }
      this.meshU.uA2C = this.farU.uA2C = this.a2c ? 1 : 0; this.farU.uPix = this.pix;
      for (let l = 0; l < 3; l++) {
        if (!stats.level[l]) continue;
        const p = (l ? this.p.mid : this.p.close).use().set(shared()).set(this.meshU);
        for (let m = 0; m < MESHES; m++) { const t = this.drawBin(p, l, m); if (t) { stats.tris += t; stats.draws++; } }
      }
      if (this.nRuns) {
        this.p.far.use().set(shared()).set(this.sheetU).set(this.farU);
        stats.far = this.drawRuns(this.runs, this.nRuns); stats.tris += stats.far * 2; stats.draws += this.nRuns;
      }
      if (this.a2c) { gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, true); }
    } else {
      const s = pass.shadow, v = pass.viewProj, r = s < 2 ? this.zone[s] : 0;
      zone[0] = s ? this.zx : this.rx; zone[1] = s ? this.zz : this.rz; zone[2] = s < 2 ? r * 0.8 : -2; zone[3] = s < 2 ? r : -1;
      if (s < 2) {
        this.castU.uVP = v; const p = this.p.cast.use().set(this.castU);
        for (let m = 0; m < MESHES; m++) { const t = this.drawBin(p, 3 + s, m); if (t) { stats.shadowTris += t; stats.shadowDraws++; } }
      }
      this.eye[0] = zone[0]; this.eye[2] = zone[1]; const n = this.cull(pass.planes, this.eye, 1e4, this.shadowRuns);
      this.farCastU.uVP = v; this.farCastU.uPix = 2 / hypot(v[0], v[4], v[8]) / (this.low ? 1024 : 2048);
      this.p.farCast.use().set(this.sheetU).set(this.farCastU);
      stats.shadowTris += this.drawRuns(this.shadowRuns, n) * 2; stats.shadowDraws += n;
    }
  }
}

export const _test = { strokes, grow, mesh, KINDS };
