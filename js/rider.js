// The rider and the board: geometry, skin weights, materials, outfits.
import { gl, Program, Mesh, Tex, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, SHADOW_FS, shared } from './shading.js';
import * as S from './sdf.js';
import { Pose, B, BONES, STANCE, BOARD } from './pose.js';
import { SkiPose, SKI_BONES } from './skipose.js';
import * as Ski from './skis.js';
import { sew, HIDE, DRAPE, CLOTHES_GLSL } from './clothes.js';
import { norm, add, sub, mul, mad, dot, cross, len, mix3, reject, qaxis, qrot, rng, sat, damp } from './math.js';

const { PART, sstep } = S;
const { sin, cos, abs, min, max, sqrt, PI } = Math;

// ---- skin weights --------------------------------------------------------------------------------
// Each garment knows which bones move it. Weights are gathered here, then cut to the strongest four.
const acc = new Float32Array(SKI_BONES.length), hit = [];
const put = (bone, w) => { if (w > 0.002) { if (!acc[bone]) hit.push(bone); acc[bone] += w; } };
const side = (x, l, r) => (x >= 0 ? l : r);

function trunk(y, k) {
  const a = sstep(0.99, 1.13, y), b = sstep(1.11, 1.29, y);
  put(B.hips, k * (1 - a)); put(B.spine, k * (a - b)); put(B.chest, k * b);
}
function armChain(x, y, z, k) {
  const { t } = S.armAt(x, y, z), L = x >= 0, b = (l, r) => (L ? l : r);
  const a0 = sstep(-0.055, 0.05, t), a1 = sstep(0.05, 0.19, t), e0 = sstep(0.205, 0.282, t), e1 = sstep(0.288, 0.362, t), f1 = sstep(0.362, 0.49, t);
  put(b(B.clavL, B.clavR), k * (1 - a0)); put(b(B.arm0L, B.arm0R), k * (a0 - a1)); put(b(B.arm1L, B.arm1R), k * (a1 - e0));
  put(b(B.elbowL, B.elbowR), k * (e0 - e1)); put(b(B.fore0L, B.fore0R), k * (e1 - f1)); put(b(B.fore1L, B.fore1R), k * f1);
}
const under = [0, 0, 0, 1];
const weigh = {
  jacket(x, y, z) {
    const k = S.jacketArm(x, y, z), w = 1 - k, ax = abs(x);
    if (k > 0) armChain(x, y, z, k);
    if (w <= 0) return;
    const girdle = sstep(0.06, 0.17, ax) * sstep(1.26, 1.39, y) * 0.8, hem = sstep(1.0, 0.87, y);
    put(side(x, B.clavL, B.clavR), w * girdle); trunk(y, w * (1 - girdle) * (1 - hem));
    if (hem > 0) {
      const th = Math.atan2(x, z + 0.012), f = 0.5 + 0.5 * cos(th), l = 0.5 + 0.5 * sin(th), h = w * hem;
      put(B.hemFL, h * f * l); put(B.hemFR, h * f * (1 - l)); put(B.hemBL, h * (1 - f) * l); put(B.hemBR, h * (1 - f) * (1 - l));
    }
  },
  pants(x, y, z) {
    const { t } = S.legAt(x, y, z), seat = t - 0.15 * sstep(0.10, 0.0, abs(x)), l = sstep(-0.022, 0.022, x); // the crotch hangs from the hips a while longer
    const h0 = sstep(-0.10, 0.05, seat), h1 = sstep(0.03, 0.18, seat), k0 = sstep(0.325, 0.41, t), k1 = sstep(0.42, 0.505, t), b = sstep(0.70, 0.83, t) * 0.5;
    put(B.hips, 1 - h0);
    for (const [w, n] of [[l, 'L'], [1 - l, 'R']]) if (w > 0) {
      put(B['leg0' + n], w * (h0 - h1)); put(B['leg1' + n], w * (h1 - k0)); put(B['knee' + n], w * (k0 - k1)); put(B['shin' + n], w * (k1 - b)); put(B['boot' + n], w * b);
    }
  },
  boot(x, y, z) { const k = sstep(0.10, 0.20, y) * sstep(0.11, 0.04, z) * 0.9; put(side(x, B.bootL, B.bootR), 1 - k); put(side(x, B.shinL, B.shinR), k); },
  mitt(x, y, z) {
    const { l, t } = S.handAt(abs(x), y, z), w = sstep(-0.005, -0.05, l) * 0.8, th = sstep(0.030, 0.052, t) * sstep(0.02, 0.05, l), f = sstep(0.066, 0.108, l) * (1 - th);
    put(side(x, B.fore1L, B.fore1R), w); put(side(x, B.handL, B.handR), (1 - w) * (1 - th - f)); put(side(x, B.fingersL, B.fingersR), (1 - w) * f); put(side(x, B.thumbL, B.thumbR), (1 - w) * th);
  },
  cuff(x, y, z) { armChain(x, y, z, 1); },
  collar(x, y) { const k = sstep(1.45, 1.55, y) * 0.55; put(B.chest, 1 - k); put(B.neck, k); },
  gaiter(x, y) { const a = sstep(1.42, 1.50, y), b = sstep(1.50, 1.57, y); put(B.chest, 1 - a); put(B.neck, a - b); put(B.head, b); },
  head() { put(B.head, 1); },
  hood(x, y, z) { const k = sstep(-0.06, -0.15, z) * 0.85; put(B.hood, k); put(B.chest, 1 - k); },
  pack() { put(B.pack, 1); },
  strap(x, y, z) { // follows the very cloth it lies on, then goes over to the pack
    const k = y > 1.2 ? sstep(-0.05, -0.14, z) : sstep(-0.115, -0.17, z); put(B.pack, k); if (k >= 1) return;
    const s = hit.length, d = S.gradient(S.jacket, x, y, z, 0.004, under) / max(under[3], 0.4);
    weigh.jacket(x - under[0] * d, y - under[1] * d, z - under[2] * d); for (let i = s; i < hit.length; i++) if (hit[i] !== B.pack) acc[hit[i]] *= 1 - k;
  },
  board() { put(B.board, 1); },
};

// ---- geometry collector ------------------------------------------------------------------------------
const NONE = [0, 0, 0], BURIED = -0.016; // deeper than this inside a neighbour and nobody will ever see it
class Builder {
  constructor(verts = 40000, tris = 64000) {
    this.pos = new Float32Array(verts * 3); this.nrm = new Int16Array(verts * 4); this.uv = new Float32Array(verts * 2);
    this.info = new Uint8Array(verts * 4); this.bone = new Uint8Array(verts * 4); this.wt = new Uint8Array(verts * 4);
    this.idx = new Uint16Array(tris * 3); this.n = 0; this.i = 0;
  }
  // Everything so far, but for what was added between two marks: the clothes without the boots, say.
  without({ from, to }, verts = this.n + 14000, tris = this.i / 3 + 16000) {
    const b = new Builder(verts, tris), gone = to.n - from.n;
    for (const [k, w] of [['pos', 3], ['nrm', 4], ['uv', 2], ['info', 4], ['bone', 4], ['wt', 4]]) { b[k].set(this[k].subarray(0, from.n * w)); b[k].set(this[k].subarray(to.n * w, this.n * w), from.n * w); }
    b.idx.set(this.idx.subarray(0, from.i)); for (let i = to.i; i < this.i; i++) b.idx[i - to.i + from.i] = this.idx[i] - (this.idx[i] >= to.n ? gone : 0);
    b.n = this.n - gone; b.i = this.i - to.i + from.i; return b;
  }
  tri(a, b, c) { const { idx } = this; idx[this.i++] = a; idx[this.i++] = b; idx[this.i++] = c; }
  // info: part id, open sky 0..1, how freely the cloth flutters, one value the part's paint can use
  vertex(x, y, z, nx, ny, nz, part, u, v, w, sky = 1, sway = 0, spare = 0) {
    const i = this.n++, o = i * 4;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    this.nrm[o] = nx * 32767; this.nrm[o + 1] = ny * 32767; this.nrm[o + 2] = nz * 32767;
    this.info[o] = part; this.info[o + 1] = sky * 255; this.info[o + 2] = min(255, sway * 255); this.info[o + 3] = sat(spare) * 255;
    w(x, y, z);
    if (hit.length > 1) hit.sort((a, b) => acc[b] - acc[a]);
    const m = min(4, hit.length); let sum = 0, left = 255;
    for (let k = 0; k < m; k++) sum += acc[hit[k]];
    for (let k = 0; k < m; k++) { const q = k === m - 1 ? left : min(left, Math.round((acc[hit[k]] / sum) * 255)); left -= q; this.bone[o + k] = hit[k]; this.wt[o + k] = q; }
    for (const h of hit) acc[h] = 0; hit.length = 0;
    return i;
  }
  // A meshed field, optionally with its mirror image. `near` lists the fields around it: they shade it, and bury parts of it.
  field(m, part, w, { mirror = false, near = [], paint = null, sway = null } = {}) {
    const { pos, nrm, idx } = m, count = pos.length / 3, sky = new Float32Array(count), id = new Int32Array(count).fill(-1);
    let under = 0; // how deep the last point was inside something that stays put
    const clear = (i, h) => { // free distance around a point h out from the surface
      const o = i * 3, x = pos[o] + nrm[o] * h, y = pos[o + 1] + nrm[o + 1] * h, z = pos[o + 2] + nrm[o + 2] * h; let d = h; under = 0;
      for (const { f, lo, hi, loose } of near) if (x > lo[0] - h && x < hi[0] + h && y > lo[1] - h && y < hi[1] + h && z > lo[2] - h && z < hi[2] + h) { const q = f(x, y, z); d = min(d, q); if (!loose) under = min(under, q); }
      return d;
    };
    for (let i = 0; i < idx.length; i++) if (!sky[idx[i]]) { const v = idx[i], a = clear(v, 0.022); sky[v] = under < BURIED ? -1 : (1 - 0.62 * sat(1 - a / 0.022)) * (1 - 0.62 * sat(1 - clear(v, 0.065) / 0.065)); }
    const seen = []; for (let i = 0; i < idx.length; i += 3) if (sky[idx[i]] > 0 || sky[idx[i + 1]] > 0 || sky[idx[i + 2]] > 0) seen.push(idx[i], idx[i + 1], idx[i + 2]);
    for (let k = 1; k >= (mirror ? -1 : 1); k -= 2) {
      id.fill(-1);
      for (const i of seen) if (id[i] < 0) {
        const o = i * 3, x = pos[o] * k, y = pos[o + 1], z = pos[o + 2], c = paint ? paint(x, y, z) : NONE;
        id[i] = this.vertex(x, y, z, nrm[o] * k, nrm[o + 1], nrm[o + 2], part, c[0], c[1], w, max(sky[i], 0.14), sway ? sway(x, y, z) : 0, c[2]);
      }
      for (let i = 0; i < seen.length; i += 3) k < 0 ? this.tri(id[seen[i]], id[seen[i + 2]], id[seen[i + 1]]) : this.tri(id[seen[i]], id[seen[i + 1]], id[seen[i + 2]]);
    }
  }
  // A grid of points P[i][j]; normals come from the neighbours. closeI / closeJ wrap that direction.
  sheet(P, part, w, { closeI = false, closeJ = false, flip = false, uv = null, map = null, spare = null } = {}) {
    const ni = P.length, nj = P[0].length, base = this.n;
    const at = (i, j) => P[closeI ? (i + ni) % ni : max(0, min(ni - 1, i))][closeJ ? (j + nj) % nj : max(0, min(nj - 1, j))];
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
      let n = cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
      if (len(n) < 1e-10) n = cross(sub(at(i + 1, j + 1), at(i - 1, j - 1)), sub(at(i - 1, j + 1), at(i + 1, j - 1)));
      n = norm(flip ? mul(n, -1) : n);
      let p = P[i][j]; if (map) { p = map.p(p); n = map.n(n); }
      const t = uv ? uv(i, j, P[i][j]) : [i / (ni - 1), j / (nj - 1)];
      this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], part, t[0], t[1], w, 1, 0, spare ? spare(i, j) : 0);
    }
    for (let i = 0; i < ni - (closeI ? 0 : 1); i++) for (let j = 0; j < nj - (closeJ ? 0 : 1); j++) {
      const a = base + i * nj + j, b = base + ((i + 1) % ni) * nj + j, c = base + ((i + 1) % ni) * nj + ((j + 1) % nj), d = base + i * nj + ((j + 1) % nj);
      const turn = flip !== !!(map && map.mirror);
      if (turn) { this.tri(a, c, b); this.tri(a, d, c); } else { this.tri(a, b, c); this.tri(a, c, d); }
    }
  }
}

// Webbing laid over a field: a soft-edged ribbon that hugs whatever is under it.
function webbing(path, width, thick, field, { n = 24, lift = 0.001, free = () => 1 } = {}) {
  const P = [], g = [0, 0, 0, 1];
  const prof = [[-0.5, -0.6], [-0.5, 0.55], [-0.40, 1], [0, 1.12], [0.40, 1], [0.5, 0.55], [0.5, -0.6]];
  const stick = (p, off) => { for (let k = 0; k < 4; k++) { const d = S.gradient(field, p[0], p[1], p[2], 0.004, g) / max(g[3], 0.4) - off; p = [p[0] - g[0] * d, p[1] - g[1] * d, p[2] - g[2] * d]; } return p; };
  // Pull it down and even out its stations, a few times over: a ribbon laid once cuts the corners it is pulled across.
  let C = Array.from({ length: n }, (_, i) => spline(path, i / (n - 1)));
  for (let k = 0; k < 3; k++) C = even(C).map((p, i) => { const f = free(i / (n - 1)); return f > 0 ? mix3(p, stick(p, lift), f) : p; });
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), c = C[i], t = norm(sub(C[min(n - 1, i + 1)], C[max(0, i - 1)])), f = free(u);
    S.gradient(field, c[0], c[1], c[2], 0.012, g); const nn = norm(reject([g[0], g[1], g[2]], t)), a = cross(nn, t), w = typeof width === 'function' ? width(u) : width;
    P.push(prof.map(([s, h]) => { let q = mad(c, a, s * w); if (f > 0.5) q = stick(q, lift); return mad(q, nn, h * thick); }));
  }
  return P;
}
function spline(K, u) { // Catmull-Rom through the keys
  const n = K.length - 1, f = min(u * n, n - 1e-6), i = f | 0, t = f - i, a = K[max(0, i - 1)], b = K[i], c = K[i + 1], d = K[min(n, i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}
function even(C) { // the same line with its points an equal distance apart
  const n = C.length, s = [0]; let k = 1;
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(...sub(C[i], C[i - 1])));
  return C.map((_, i) => { const t = (s[n - 1] * i) / (n - 1); while (k < n - 1 && s[k] < t) k++; return mix3(C[k - 1], C[k], (t - s[k - 1]) / (s[k] - s[k - 1] || 1)); });
}
const mirrorP = (P) => P.map((r) => r.map((p) => [-p[0], p[1], p[2]]));

// ---- goggles ------------------------------------------------------------------------------------------
const LY = 1.641, LR = 0.110, LZ = 0.036, LA = 0.98; // centre height, face radius, its centre, half angle
const lensAt = (a, b) => { const t = a * LA; return [sin(t) * LR, LY + b * 0.047, LZ + cos(t) * LR * 1.03 - 0.011 * b * b]; };
function lensEdge(s) { // outline in lens space: wide, square-shouldered, notched for the nose
  const c = cos(s), d = sin(s), a = Math.sign(c) * abs(c) ** 0.62; let b = Math.sign(d) * abs(d) ** 0.62;
  if (b < 0) b = b * (1 - 0.40 * Math.exp(-((a / 0.20) ** 2))) + 0.10 * a * a; else b *= 1 - 0.10 * a * a;
  return [a, b];
}
function goggles(b, few = false) { // few: for a body seen from further off, as in the parts below
  const NS = few ? 12 : 40, rings = few ? [0, 0.7, 1] : [0, 0.3, 0.55, 0.76, 0.91, 1], lens = [];
  for (let i = 0; i < NS; i++) { const [x, y] = lensEdge((i / NS) * 2 * PI); lens.push(rings.map((r) => mad(lensAt(x * r, y * r), [0, 0, 1], 0.0045 * (1 - r ** 6)))); }
  b.sheet(lens, PART.lens, weigh.head, { closeI: true, uv: (i, j) => { const [x, y] = lensEdge((i / NS) * 2 * PI); return [x * rings[j], y * rings[j]]; }, flip: true });
  // Frame: a moulded lip around the lens that falls back to the face.
  const prof = few ? [[-0.0015, 0.002], [0.0085, 0.004], [0.0118, -0.013], [0.001, -0.036]] : [[-0.0015, 0.002], [0.003, 0.0055], [0.0085, 0.004], [0.0115, -0.003], [0.0118, -0.013], [0.008, -0.026], [0.001, -0.036]], ring = [];
  for (let i = 0; i < NS; i++) {
    const s = (i / NS) * 2 * PI, e = lensEdge(s), e1 = lensEdge(s + 0.02), e0 = lensEdge(s - 0.02), p = lensAt(...e), t = norm(sub(lensAt(...e1), lensAt(...e0)));
    const out = norm([sin(e[0] * LA), 0.05, cos(e[0] * LA)]), o = norm(cross(t, out));
    ring.push(prof.map(([r, d]) => mad(mad(p, o, r), out, d)));
  }
  b.sheet(ring, PART.frame, weigh.head, { closeI: true, flip: true });
  if (few) return;
  strapOver(b, S.helmet, PART.band);
  headlamp(b, [0, 1.7435, 0.1065], -0.52, PART.lamp); // let into the brow of the shell
}
// Strap: off the outriggers and around whatever is on the head.
function strapOver(b, field, part) {
  const path = []; for (let i = 0; i <= 16; i++) { const a = (0.82 + (2 * PI - 1.64) * (i / 16)); path.push([sin(a) * 0.128, 1.640 + 0.006 * cos(a), cos(a) * 0.142 - 0.004]); }
  path[0] = [0.096, 1.641, 0.094]; path[16] = [-0.096, 1.641, 0.094];
  const edge = (u) => sstep(0.0, 0.10, min(u, 1 - u));
  b.sheet(webbing(path, (u) => 0.036 + 0.006 * edge(u), 0.0028, field, { n: 40, lift: 0.0015, free: (u) => sstep(0.03, 0.085, min(u, 1 - u)) }), part, weigh.head, { uv: (i, j) => [i / 39, j / 6] });
}
// u above 1.5 marks the glass.
function headlamp(b, at, tip, part) {
  const N = 14, lamp = [], tilt = qaxis([1, 0, 0], tip);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * PI, x = Math.sign(cos(a)) * abs(cos(a)) ** 0.6, y = Math.sign(sin(a)) * abs(sin(a)) ** 0.6;
    lamp.push([[1.0, -0.008], [1.0, 0.007], [0.90, 0.0115], [0.76, 0.0115], [0.72, 0.0085], [0.72, 0.0085], [0.45, 0.0105], [0, 0.0115]].map(([k, h]) => add(at, qrot(tilt, [x * k * 0.0265, y * k * 0.0145, h]))));
  }
  b.sheet(lamp, part, weigh.head, { closeI: true, uv: (i, j) => [j > 4 ? 2 : 0, j / 7] });
}

// ---- board and bindings, in board space ----------------------------------------------------------------------
const TIPX = BOARD.half, CONTACT = 0.575;
const halfWidth = (x) => { const a = abs(x); if (a < CONTACT) return 0.1265 + 0.0235 * (a / CONTACT) ** 2; const t = (a - CONTACT) / (TIPX - CONTACT); return 0.150 * max(0, 1 - t ** 2.35) ** (1 / 2.05); };
const rocker = (x) => { const a = abs(x); return a < 0.52 ? 0.004 * (1 - (a / 0.52) ** 2) : 0.066 * ((a - 0.52) / (TIPX - 0.52)) ** 1.85; };
const thickness = (x) => 0.0140 - 0.0052 * sstep(0.35, 0.76, abs(x));
function board(b, few = false) {
  const NX = few ? 16 : 50, xs = []; // stations crowd toward the tips where the outline turns
  for (let i = 0; i <= NX; i++) { const t = (i / NX) * 2 - 1; xs.push(TIPX * 0.9995 * Math.sign(t) * (1 - (1 - abs(t)) ** 1.45)); }
  const strip = (part, rows, spare) => b.sheet(xs.map((x) => rows(x, halfWidth(x), rocker(x), thickness(x))), part, weigh.board, { flip: true, spare });
  const across = few ? [-1, 0, 1] : [-1, -0.86, -0.5, 0, 0.5, 0.86, 1];
  strip(PART.top, (x, w, y, t) => across.map((s) => [x, y + t - (abs(s) === 1 ? 0.0022 : 0), s * max(w - (abs(s) === 1 ? 0.0004 : 0.0028), 0.0002)]));
  strip(PART.base, (x, w, y) => across.slice().reverse().map((s) => [x, y, s * max(w - 0.0022, 0.0002)]));
  for (const s of [1, -1]) {
    const col = (rows) => (x, w, y, t) => (s > 0 ? rows(x, w, y, t) : rows(x, w, y, t).reverse());
    strip(PART.edge, col((x, w, y, t) => [[x, y + t - 0.0022, s * max(w - 0.0004, 0.0002)], [x, y + 0.0024, s * w], [x, y + 0.0024, s * w], [x, y + 0.0003, s * w], [x, y, s * max(w - 0.0022, 0.0002)]]), (i, j) => ((s > 0 ? j < 2 : j > 2) ? 1 : 0));
  }
}
function bindings(b, few = false) {
  for (const k of [0, 1]) {
    const s = k ? -1 : 1, q = qaxis([0, 1, 0], STANCE.yaw[k]);
    // Modelled around the left boot in its bind frame, then turned onto the board.
    const map = { mirror: k === 1, p: (p) => add(qrot(q, [s * p[0], p[1], p[2] - STANCE.mid]), [s * STANCE.x, STANCE.sole, 0]), n: (n) => qrot(q, [s * n[0], n[1], n[2]]) };
    const go = (P, part, o = {}) => b.sheet(P, part, weigh.board, { map, ...o });
    // Base plate: a tray with rounded corners and a raised rail either side.
    const plan = (t) => { const c = cos(t), d = sin(t); return [Math.sign(c) * abs(c) ** 0.55 * (0.057 + 0.003 * d), 0.036 + Math.sign(d) * abs(d) ** 0.6 * 0.125]; };
    const N = few ? 8 : 30, plate = [];
    for (let i = 0; i < N; i++) { const [x, z] = plan((i / N) * 2 * PI), r = (f, y) => [x * f, y, 0.036 + (z - 0.036) * f]; plate.push([r(0.99, -0.022), r(1.02, -0.018), r(1.02, -0.004), r(0.985, 0.001), r(0.80, 0.001)]); }
    go(plate, PART.plate, { closeI: true, flip: true });
    if (!few) {
    // Heel hoop: rises out of the rails and wraps the heel.
    const hoop = [], HN = 22;
    for (let i = 0; i <= HN; i++) {
      const u = (i / HN) * 2 - 1, a = u * PI * 0.5, st = max(0, abs(u) - 0.62) / 0.38, x = sin(a) * 0.066 + Math.sign(u) * 0.002 * st, z = -0.018 - cos(a) * 0.094 + 0.085 * st, y = 0.055 - 0.050 * st * st, o = norm([sin(a), 0, -cos(a)]), h = 0.017 - 0.004 * st;
      hoop.push([[0.0, -h], [0.0065, -h * 0.75], [0.0075, 0], [0.0065, h * 0.75], [0, h], [-0.005, 0]].map(([r, v]) => mad([x, y + v, z], o, r)));
    }
    go(hoop, PART.plate, { closeJ: true, flip: true });
    }
    // Highback: a thin curved shell, cut lower on the inside, leaning in against the calf.
    const back = [], BN = few ? 6 : 18;
    for (let i = 0; i <= BN; i++) {
      const u = (i / BN) * 2 - 1, a = u * 1.12, top = 0.262 - 0.085 * abs(u) ** 2.6 - 0.018 * u, foot = 0.052 + 0.020 * u * u, edge = sqrt(max(0, 1 - u ** 8));
      const line = (r0, off) => { const y = foot + (top - foot) * r0, r = 0.088 + off - 0.004 * sin(r0 * PI); return [sin(a) * r * (1 - 0.06 * r0), y, -0.014 - cos(a) * r - 0.006 + 0.030 * r0 * r0]; };
      const t = 0.0036 * edge;
      back.push([line(0, t), line(0.25, t), line(0.5, t + 0.0015), line(0.75, t), line(0.96, t), line(1, 0), line(0.96, -t), line(0.6, -t), line(0.3, -t), line(0, -t)]);
    }
    go(back, PART.plate, { closeJ: true, flip: true });
    if (few) continue;
    // Straps over the instep and the toes, a ladder and buckle on the outside.
    const over = (path, w, t, n) => webbing(path, w, t, S.boot0, { n, lift: 0.0008 });
    const ankle = [[-0.066, 0.045, 0.000], [-0.064, 0.105, 0.030], [-0.036, 0.160, 0.066], [0.0, 0.172, 0.074], [0.036, 0.160, 0.066], [0.064, 0.105, 0.030], [0.066, 0.045, 0.000]];
    go(over(ankle, (u) => 0.026 + 0.034 * sstep(0.12, 0.34, u) * sstep(0.88, 0.66, u), 0.0075, 26), PART.buckle, { uv: (i, j) => [i / 25, j / 6] });
    const toe = [[-0.062, 0.030, 0.090], [-0.058, 0.060, 0.118], [-0.030, 0.100, 0.150], [0.0, 0.104, 0.156], [0.030, 0.100, 0.150], [0.058, 0.060, 0.118], [0.062, 0.030, 0.090]];
    go(over(toe, (u) => 0.022 + 0.018 * sstep(0.12, 0.30, u) * sstep(0.88, 0.70, u), 0.0065, 22), PART.buckle, { uv: (i, j) => [i / 21 + 2, j / 6] });
  }
}

function straps(b) {
  const f = S.jacket;
  // Shoulder straps: off the top of the pack, over the shoulder, back under the arm.
  const path = [[0.070, 1.300, -0.150], [0.098, 1.420, -0.125], [0.150, 1.512, -0.030], [0.148, 1.450, 0.070], [0.124, 1.330, 0.135], [0.132, 1.200, 0.142], [0.180, 1.090, 0.080], [0.200, 1.045, -0.030], [0.158, 1.020, -0.125], [0.085, 1.015, -0.200]];
  const P = webbing(path, (u) => 0.026 + 0.034 * sstep(0.10, 0.24, u) * sstep(0.74, 0.56, u), 0.0065, f, { n: 46, lift: 0.0045, free: (u) => sstep(0.96, 0.88, u) }); // the end runs into the side of the pack
  b.sheet(P, PART.strap, weigh.strap, { uv: (i, j) => [i / 45, j / 6] }); b.sheet(mirrorP(P), PART.strap, weigh.strap, { uv: (i, j) => [i / 45, j / 6], flip: true });
  b.sheet(webbing([[0.112, 1.300, 0.16], [0.04, 1.292, 0.18], [-0.04, 1.292, 0.18], [-0.112, 1.300, 0.16]], 0.020, 0.0035, f, { n: 18, lift: 0.004 }), PART.strap, weigh.strap, { uv: (i, j) => [i / 17 + 2, j / 6] });
}

// ---- the figure -------------------------------------------------------------------------------------------
const flutter = {
  jacket: (x, y, z) => { const { t } = S.armAt(x, y, z), k = S.jacketArm(x, y, z); return max(sstep(0.98, 0.83, y) * (1 - k), k * (0.55 * sstep(0.10, 0.22, t) * sstep(0.50, 0.40, t))); },
  pants: (x, y, z) => { const { t } = S.legAt(x, y, z); return 0.55 * sstep(0.08, 0.2, t) * sstep(0.40, 0.30, t) + 0.9 * sstep(0.48, 0.68, t); },
  hood: (x, y, z) => 0.5 * sstep(1.42, 1.28, y),
};
// Coordinates the paint needs: metres down a limb and out to its side, or along, into and across the hand.
const paint = {
  jacket: (x, y, z) => { const { t, s } = S.armAt(x, y, z); return [t, s, S.jacketArm(x, y, z)]; },
  pants: (x, y, z) => { const { t, s } = S.legAt(x, y, z); return [t, s, 0]; },
  mitt: (x, y, z) => { const { l, t, n } = S.handAt(abs(x), y, z); return [l, n, t * 5 + 0.5]; },
};
const FIELDS = { // bounds, cell size, whether a mirrored twin is needed, what lies against it (~ if the two move apart)
  jacket: { lo: [-0.62, 0.77, -0.24], hi: [0.62, 1.53, 0.24], cell: 0.0145, near: 'jacket hood~ pack~ collar~ pants' },
  pants: { lo: [-0.33, 0.08, -0.22], hi: [0.33, 1.00, 0.24], cell: 0.0155, near: 'pants jacket~' },
  boot: { lo: [0.08, -0.02, -0.14], hi: [0.24, 0.28, 0.24], cell: 0.0115, mirror: true, near: 'boot pants' },
  mitt: { lo: [0.42, 0.74, -0.08], hi: [0.76, 1.09, 0.17], cell: 0.0095, mirror: true, near: 'mitt cuff' },
  cuff: { lo: [0.42, 0.92, -0.09], hi: [0.62, 1.10, 0.12], cell: 0.0095, mirror: true, near: 'jacket mitt' },
  helmet: { lo: [-0.15, 1.55, -0.18], hi: [0.15, 1.82, 0.17], cell: 0.0115, near: 'helmet gaiter' },
  pads: { lo: [-0.15, 1.51, -0.16], hi: [0.15, 1.66, 0.08], cell: 0.0120, near: 'helmet gaiter' },
  gaiter: { lo: [-0.12, 1.39, -0.12], hi: [0.12, 1.72, 0.16], cell: 0.0125, near: 'gaiter collar~ helmet jacket' },
  collar: { lo: [-0.15, 1.38, -0.15], hi: [0.15, 1.59, 0.15], cell: 0.0115, near: 'collar gaiter~ jacket hood~' },
  hood: { lo: [-0.20, 1.19, -0.33], hi: [0.20, 1.54, 0.12], cell: 0.0130, near: 'hood jacket pack~' },
  pack: { lo: [-0.17, 0.91, -0.33], hi: [0.17, 1.34, -0.10], cell: 0.0135, near: 'pack hood~ jacket' },
};
// A ski boot gives a little at the ankle; the skis are part of the boots.
const weighSki = {
  boot(x, y) { const k = sstep(0.095, 0.150, y) * 0.8; put(side(x, B.bootL, B.bootR), 1 - k); put(side(x, B.shinL, B.shinR), k); },
  cuffL() { put(B.bootL, 0.3); put(B.shinL, 0.7); }, cuffR() { put(B.bootR, 0.3); put(B.shinR, 0.7); },
  skiL() { put(B.bootL, 1); }, skiR() { put(B.bootR, 1); }, poleL() { put(BONES.length, 1); }, poleR() { put(BONES.length + 1, 1); },
};
weigh.helmet = weigh.pads = weigh.head;
for (const k in FIELDS) FIELDS[k].f = S[k];

// ---- outfits ------------------------------------------------------------------------------------------
// Each is one designed set: colours by role, a jacket layout (`cut`) and a board graphic to match.
export const OUTFITS = [
  { name: 'Alpenglow', cut: 0,
    main: '#f24b33', second: '#f6e7ca', accent: '#07606c', pant: '#1c2a4a', pant2: '#111a30', shell: '#f1e7d3', shell2: '#ee4f3a', neck: '#0d626d',
    pack: '#085864', pack2: '#efa83a', mitt: '#e8cf9d', palm: '#85532d', boot: '#d8ccb6', boot2: '#272d39', lensA: '#ff7412', lensB: '#8a1fe0',
    ink: '#0a2f3a', board: ['#ffb545', '#f0573e', '#a5264e', '#0b5560', '#f8ead0'] },
  { name: 'Treeline', cut: 1,
    main: '#1c5138', second: '#f3ad25', accent: '#f4eee0', pant: '#a98253', pant2: '#6f5233', shell: '#f3ad25', shell2: '#1c5138', neck: '#7d2d1a',
    pack: '#7d2d1a', pack2: '#f3ad25', mitt: '#54351e', palm: '#c8985a', boot: '#3a291d', boot2: '#c8985a', lensA: '#5fe07a', lensB: '#b87a1e',
    ink: '#132c20', board: ['#f4eee0', '#f3ad25', '#c4561f', '#1c5138', '#f4eee0'] },
  { name: 'Signal', cut: 2,
    main: '#272b31', second: '#dcf029', accent: '#f4f5f1', pant: '#b7b0a2', pant2: '#857f74', shell: '#1a1c20', shell2: '#dcf029', neck: '#dcf029',
    pack: '#1a1c20', pack2: '#dcf029', mitt: '#22252a', palm: '#454a52', boot: '#eeeee9', boot2: '#1c1e22', lensA: '#23a6ff', lensB: '#3326ff',
    ink: '#14161a', board: ['#dcf029', '#f4f5f1', '#8d929a', '#272b31', '#dcf029'] },
  { name: 'Eighty-Seven', cut: 3,
    main: '#5a279f', second: '#14b8b2', accent: '#ff3a86', pant: '#21203b', pant2: '#5a279f', shell: '#f7f2ea', shell2: '#ff3a86', neck: '#ffc736',
    pack: '#ffc736', pack2: '#ff3a86', mitt: '#ff3a86', palm: '#21203b', boot: '#f7f2ea', boot2: '#14b8b2', lensA: '#ff6fae', lensB: '#ffb92e',
    ink: '#21203b', board: ['#ffc736', '#ff7a3c', '#ff3a86', '#5a279f', '#14b8b2'] },
];
const ROLES = ['main', 'second', 'accent', 'pant', 'pant2', 'shell', 'shell2', 'neck', 'pack', 'pack2', 'mitt', 'palm', 'boot', 'boot2', 'lensA', 'lensB'];
const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

// ---- artwork --------------------------------------------------------------------------------------------
// One sheet holds both sides of the board and the logos. Letters are drawn here so no font has to load first.
export const ART = { w: 2048, h: 1024, long: 2048, wide: 400, base: 408, word: [8, 824, 1500, 132], mark: [1536, 822, 196, 196] };
// Glyph outlines in units of cap width, `h` tall: a wide, heavy grotesque. `s` strokes, `f` fills.
const GLYPHS = {
  C: [1.14, 's', (h) => `M1.14 .135H.46Q.135 .135 .135 .46V${h - 0.46}Q.135 ${h - 0.135} .46 ${h - 0.135}H1.14`],
  O: [1.22, 's', (h) => `M.46 .135H.76Q1.085 .135 1.085 .46V${h - 0.46}Q1.085 ${h - 0.135} .76 ${h - 0.135}H.46Q.135 ${h - 0.135} .135 ${h - 0.46}V.46Q.135 .135 .46 .135Z`],
  L: [0.98, 'f', (h) => `M0 0H.27V${h - 0.26}H.98V${h}H0Z`],
  D: [1.20, 's', (h) => `M.135 .135H.72Q1.065 .135 1.065 .48V${h - 0.48}Q1.065 ${h - 0.135} .72 ${h - 0.135}H.135Z`],
  S: [1.14, 's', (h) => `M1.08 .135H.42Q.135 .135 .135 ${h * 0.25 + 0.0675}Q.135 ${h / 2} .42 ${h / 2}H.72Q1.005 ${h / 2} 1.005 ${h * 0.75 - 0.0675}Q1.005 ${h - 0.135} .72 ${h - 0.135}H.06`],
  M: [1.48, 'f', (h) => `M0 ${h}V0H.34L.74 ${h * 0.5} 1.14 0H1.48V${h}H1.21V${h * 0.41}L.84 ${h * 0.87}H.64L.27 ${h * 0.41}V${h}Z`],
  K: [1.24, 'f', (h) => `M0 0H.27V${h * 0.37}L.80 0H1.22L.63 ${h * 0.42} 1.24 ${h}H.83L.43 ${h * 0.60} .27 ${h * 0.71}V${h}H0Z`],
  E: [1.00, 'f', (h) => `M0 0H1V.255H.27V${h / 2 - 0.115}H.93V${h / 2 + 0.115}H.27V${h - 0.255}H1V${h}H0Z`],
};
const wordWidth = (text) => [...text].reduce((w, ch) => w + GLYPHS[ch][0] + 0.10, -0.10);
// Text with its top left at x, y; `size` is one cap width unit in pixels, `tall` the letter height in those units.
function letter(c, text, x, y, size, tall = 1, slant = 0) {
  c.save(); c.translate(x, y); c.transform(size, 0, -slant * size, size, slant * size * tall, 0); c.lineWidth = 0.27; c.lineJoin = 'miter'; c.lineCap = 'butt';
  for (const ch of text) { const [w, kind, d] = GLYPHS[ch], p = new Path2D(d(tall)); kind === 's' ? c.stroke(p) : c.fill(p); c.translate(w + 0.10, 0); }
  c.restore();
}
// A peak with the wind pulling snow off its summit.
function badge(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.fill(new Path2D('M0 .90L.34 .26Q.44 .08 .60 .15 .80 .25 1 .02 .97 .36 .72 .40 .64 .41 .60 .38L.66 .50 .56 .58 .50 .47 .39 .62 .32 .54 .13 .90Z'));
  c.fill(new Path2D('M.42 .90L.60 .62 .72 .72 .78 .60 1 .90Z'));
  c.restore();
}
function ridge(c, r, y, rough, step, from, to) { // a jagged skyline from left to right, then down
  c.beginPath(); c.moveTo(from, 4000);
  let h = 0; for (let x = from; x <= to; x += step) { h = h * 0.62 + (r() - 0.5) * rough; c.lineTo(x, y + h); c.lineTo(x + step * (0.35 + 0.3 * r()), y + h * 0.45 - rough * 0.55 * r()); }
  c.lineTo(to, 4000); c.closePath(); c.fill();
}
// The four pictures that have to be won, drawn upright like the others.
function wonArt(c, o, cut, W, L, r) {
  const [c0, c1, c2, c3, c4] = o.board, X = W / 2, disc = (x, y, a, b = a) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
  if (cut === 4) { // a big bear in front of the sun
    c.fillStyle = c1; c.fillRect(0, 0, W, L); c.fillStyle = c0; for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI; c.beginPath(); c.moveTo(X, 700); c.lineTo(X + cos(a) * 1600, 700 + sin(a) * 1600); c.lineTo(X + cos(a + 0.13) * 1600, 700 + sin(a + 0.13) * 1600); c.fill(); }
    c.fillStyle = c4; disc(X, 690, 192); c.fillStyle = o.ink;
    disc(X - 104, 560, 52); disc(X + 104, 560, 52); disc(X, 700, 150, 158); // head, then shoulders in rough fur, down to the tail of the board
    c.beginPath(); c.moveTo(X - 110, 780); for (let i = 0; i <= 26; i++) { const t = i / 26, w = 110 + 130 * Math.min(1, t * 3); c.lineTo(X - w - 16 * (i % 2), 800 + t * 1300); } for (let i = 26; i >= 0; i--) { const t = i / 26, w = 110 + 130 * Math.min(1, t * 3); c.lineTo(X + w + 16 * (i % 2), 800 + t * 1300); } c.fill();
    c.fillStyle = c2; disc(X - 104, 562, 27); disc(X + 104, 562, 27); c.fillStyle = c4; disc(X, 762, 74, 62); c.fillStyle = o.ink; disc(X, 730, 34, 23); c.fillRect(X - 4, 745, 8, 36); c.lineWidth = 8; c.strokeStyle = o.ink; c.beginPath(); c.arc(X - 24, 780, 24, 0.1, PI - 0.3); c.moveTo(X + 48, 780); c.arc(X + 24, 780, 24, 0.1, PI - 0.3); c.stroke();
    c.fillStyle = c4; disc(X - 62, 664, 15); disc(X + 62, 664, 15); c.fillStyle = o.ink; disc(X - 60, 667, 9); disc(X + 60, 667, 9);
    c.fillStyle = c2; ridge(c, r, 1330, 190, 58, -40, W + 60); c.fillStyle = c3; ridge(c, r, 1520, 200, 66, -40, W + 60);
  } else if (cut === 5) { // northern lights over a tent
    const g = c.createLinearGradient(0, 0, 0, L); g.addColorStop(0, '#05070f'); g.addColorStop(0.7, o.ink); g.addColorStop(1, c3); c.fillStyle = g; c.fillRect(0, 0, W, L);
    c.fillStyle = c4; for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + 0.7 * r(); disc(r() * W, r() * 1500, 1 + 3.2 * r() * r()); } c.globalAlpha = 1; c.globalCompositeOperation = 'lighter';
    [[c0, 260, 1], [c2, 470, 2.4], [c1, 660, 4.1]].forEach(([col, y, p], k) => { for (let x = -4; x < W + 4; x += 5) { const top = y + 150 * sin(x * 0.013 + p) + 60 * sin(x * 0.031 + p * 2), tall = 330 + 210 * sin(x * 0.021 + p * 3) + 60 * r(), f = c.createLinearGradient(0, top - tall * 0.25, 0, top + tall); f.addColorStop(0, col + '00'); f.addColorStop(0.24, col + (k ? 'a0' : 'd0')); f.addColorStop(1, col + '00'); c.fillStyle = f; c.fillRect(x, top - tall * 0.25, 6, tall * 1.25); } });
    c.globalCompositeOperation = 'source-over'; c.fillStyle = c3; ridge(c, r, 1380, 230, 60, -40, W + 60); c.fillStyle = '#05070f'; ridge(c, r, 1600, 150, 52, -40, W + 60);
    c.fillStyle = c4; c.beginPath(); c.moveTo(X + 30, 1500); c.lineTo(X + 108, 1636); c.lineTo(X - 48, 1636); c.fill(); c.fillStyle = c1; c.beginPath(); c.moveTo(X + 30, 1540); c.lineTo(X + 56, 1636); c.lineTo(X + 4, 1636); c.fill();
  } else if (cut === 6) { // a comet that has the whole length of the board to itself
    c.fillStyle = o.ink; c.fillRect(0, 0, W, L); c.fillStyle = c4; for (let i = 0; i < 60; i++) disc(r() * W, r() * L, 1.5 + 3 * r() * r());
    [[c3, 176], [c2, 132], [c1, 88], [c0, 46], [c4, 16]].forEach(([col, w], i) => { c.fillStyle = col; c.beginPath(); c.moveTo(X - w, 420); c.bezierCurveTo(X - w, 1000, X - 150 + i * 26, 1400, X - 210 + i * 46, L); c.lineTo(X + 120 - i * 14, L); c.bezierCurveTo(X + 150 - i * 20, 1400, X + w, 1000, X + w, 420); c.fill(); disc(X, 420, w); });
    c.fillStyle = c4; disc(X, 420, 74); c.fillStyle = c0; disc(X, 420, 50); c.fillStyle = c4; disc(X - 14, 404, 20);
    c.strokeStyle = c1; c.lineWidth = 6; for (const a of [226, 262]) { c.beginPath(); c.arc(X, 420, a, PI * 1.08, PI * 1.92); c.stroke(); }
  } else { // planks, with a mountain let into them
    [c0, c1, c0, c1].forEach((col, i) => { c.fillStyle = col; c.fillRect(i * W / 4, 0, W / 4 + 1, L); c.save(); c.beginPath(); c.rect(i * W / 4, 0, W / 4, L); c.clip(); c.strokeStyle = o.ink; c.lineWidth = 2.5; const kx = (i + 0.3 + 0.4 * r()) * W / 4, ky = 300 + r() * 1300;
      for (let n = -9; n < 14; n++) { c.globalAlpha = 0.16 + 0.16 * r(); c.beginPath(); for (let y = 0; y <= L; y += 32) { const near = Math.exp(-(((y - ky) / 120) ** 2)), x = i * W / 4 + n * 11 + 7 * sin(y * 0.004 + i * 2 + n * 0.2); c.lineTo(x + near * 34 * Math.sign(x - kx), y); } c.stroke(); } c.globalAlpha = 0.5; c.fillStyle = o.ink; disc(kx, ky, 9, 22); c.restore(); });
    c.globalAlpha = 0.6; c.fillStyle = o.ink; for (let i = 1; i < 4; i++) c.fillRect(i * W / 4 - 2, 0, 4, L); c.globalAlpha = 1;
    c.fillStyle = c4; disc(X, 560, 118); c.fillStyle = c2; c.beginPath(); c.moveTo(0, 1180); c.lineTo(X - 60, 620); c.lineTo(X + 34, 800); c.lineTo(X + 96, 700); c.lineTo(W, 1180); c.fill(); c.fillStyle = c4; c.beginPath(); c.moveTo(X - 60, 620); c.lineTo(X - 116, 773); c.lineTo(X - 76, 742); c.lineTo(X - 44, 800); c.lineTo(X - 14, 730); c.lineTo(X + 4, 742); c.fill();
    c.fillStyle = c3; for (let i = 0; i < 7; i++) { const x = 10 + i * 64, y = 1180 - 60 * (i % 2); for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(x, y - 170 + k * 52); c.lineTo(x + 44, y - 60 + k * 50); c.lineTo(x - 44, y - 60 + k * 50); c.fill(); } } c.fillRect(0, 1180, W, 26);
  }
}
export function paintArt(canvas, o, skis = false) {
  const cut = o.deck ?? o.cut; // the picture; by itself a jacket brings its own
  const c = canvas.getContext('2d'), k = canvas.width / ART.w, W = ART.wide, L = ART.long, [c0, c1, c2, c3, c4] = o.board, r = rng(9 + cut);
  c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, ART.w, ART.h);
  // Topsheet, drawn upright with the nose at the top: from behind the rider it reads as a poster.
  c.save(); c.beginPath(); c.rect(0, 0, L, W); c.clip(); c.transform(0, 1, -1, 0, L, 0);
  const sky = c.createLinearGradient(0, 0, 0, L);
  if (cut === 0) { // sunrise behind five ranges
    sky.addColorStop(0, c0); sky.addColorStop(0.30, c1); sky.addColorStop(0.62, c2); c.fillStyle = sky; c.fillRect(0, 0, W, L);
    c.fillStyle = c4; c.beginPath(); c.arc(W * 0.5, 470, 132, 0, 7); c.fill();
    c.globalAlpha = 0.35; for (let i = 0; i < 9; i++) c.fillRect(0, 640 + i * i * 9, W, 5 + i); c.globalAlpha = 1;
    [[c1, 560, 150], [c2, 800, 190], ['#5d2050', 1040, 210], [c3, 1290, 230], [o.ink, 1560, 230]].forEach(([f, y, a], i) => { c.fillStyle = f; ridge(c, r, y, a, 58 + i * 9, -40, W + 60); });
  } else if (cut === 1) { // contour map with a route up it
    c.fillStyle = c3; c.fillRect(0, 0, W, L); c.lineWidth = 7; c.strokeStyle = c1;
    for (let i = 1; i < 26; i++) { c.globalAlpha = i % 5 ? 0.55 : 1; c.beginPath(); for (let a = 0; a <= 90; a++) { const t = (a / 90) * 2 * PI, q = i * 46 * (1 + 0.16 * sin(t * 3 + 1 + i * 0.05) + 0.09 * sin(t * 5 + i * 0.12)); c.lineTo(W * 0.42 + cos(t) * q * 0.62, 640 + sin(t) * q); } c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = c2; c.beginPath(); c.arc(W * 0.42, 640, 30, 0, 7); c.fill();
    c.strokeStyle = c0; c.lineWidth = 12; c.setLineDash([34, 24]); c.beginPath(); c.moveTo(W * 0.42, 640); c.bezierCurveTo(W * 1.0, 980, W * 0.0, 1300, W * 0.62, L); c.stroke(); c.setLineDash([]);
  } else if (cut === 2) { // one huge slab of type
    c.fillStyle = c3; c.fillRect(0, 0, W, L); c.fillStyle = c0; c.fillRect(0, 0, W, 330); c.fillRect(0, L - 420, W, 420);
    c.fillStyle = o.ink; for (let i = -3; i < 12; i++) { c.beginPath(); c.moveTo(i * 74, L - 330); c.lineTo(i * 74 + 40, L - 330); c.lineTo(i * 74 - 50, L - 240); c.lineTo(i * 74 - 90, L - 240); c.fill(); }
    c.save(); c.translate(W - 34, 366); c.rotate(PI / 2); c.fillStyle = c.strokeStyle = c1; letter(c, 'COLD', 0, 0, 262, 1.27); c.restore();
  } else if (cut > 3) wonArt(c, o, cut, W, L, r);
  else { // surf-shop stripes over a grid
    c.fillStyle = c3; c.fillRect(0, 0, W, L); c.strokeStyle = c4; c.lineWidth = 4; c.globalAlpha = 0.8;
    for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo(i * 50, 1250); c.lineTo((i - 4) * 160 + 200, L); c.stroke(); } for (let i = 0; i < 12; i++) { const y = 1250 + 6 * i * i + 14 * i; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } c.globalAlpha = 1;
    const g = c.createLinearGradient(0, 350, 0, 850); g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2); c.fillStyle = g; c.beginPath(); c.arc(W / 2, 640, 180, 0, 7); c.fill();
    c.fillStyle = c3; for (let i = 0; i < 6; i++) c.fillRect(0, 650 + i * 30, W, 5 + i * 3.2);
    c.fillStyle = o.ink; ridge(c, r, 960, 260, 66, -40, W + 60); c.fillStyle = c2; c.fillRect(0, 1240, W, 14);
  }
  if (skis) Ski.signs(c, o, { letter, badge, wordWidth }, W, L);
  else { c.fillStyle = c.strokeStyle = cut === 2 || cut === 7 ? o.ink : c4; const small = 176 / wordWidth('COLDSMOKE'); letter(c, 'COLDSMOKE', W / 2 - 88, L - 150, small, 1.3); badge(c, W / 2 - 34, L - 240, 68); }
  c.restore();

  // Base: the wordmark, as large as it goes.
  c.save(); c.translate(0, ART.base); c.beginPath(); c.rect(0, 0, L, W); c.clip();
  if (skis) Ski.bases(c, o, { letter, wordWidth }, W, L); else {
  const [bg, fg, flash] = [[c1, c4, o.ink], [c1, o.ink, c0], [c0, o.ink, c1], [c2, c0, c3], [c1, o.ink, c0], [o.ink, c0, c2], [c3, c0, c1], [c0, o.ink, c2]][cut];
  c.fillStyle = bg; c.fillRect(0, 0, L, W); c.fillStyle = flash;
  for (const [x, w] of [[-70, 150], [118, 54], [204, 20]]) for (const m of [0, 1]) { const q = (v) => (m ? L - v : v); c.beginPath(); c.moveTo(q(x + 160), 0); c.lineTo(q(x + w + 160), 0); c.lineTo(q(x + w), W); c.lineTo(q(x), W); c.fill(); }
  const big = 1500 / wordWidth('COLDSMOKE'); c.fillStyle = c.strokeStyle = fg; letter(c, 'COLDSMOKE', 262, (W - big * 1.95) / 2, big, 1.95, 0.10);
  }
  c.restore();

  // Logos, white on nothing: the shader tints them.
  c.fillStyle = c.strokeStyle = '#fff';
  letter(c, 'COLDSMOKE', ART.word[0], ART.word[1], ART.word[2] / wordWidth('COLDSMOKE')); badge(c, ...ART.mark.slice(0, 2), ART.mark[2]);
  return canvas;
}

// ---- shaders ----------------------------------------------------------------------------------------------------
const f = (x) => x.toFixed(5), v3 = (v) => `vec3(${v.map(f)})`;
const CLOSE = 1.7; // metres from the lens at which somebody else begins to dissolve, so that they never fill the picture
const FLEX0 = 0.35, FLEXL = BOARD.half - FLEX0;
const VS = FRAME_GLSL + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in uvec4 aBone; layout(location=3) in vec4 aWt; layout(location=4) in uvec4 aInfo; layout(location=5) in vec2 aUV;
#ifdef SKI
uniform vec4 uBones[${SKI_BONES.length * 3}], uSki;
#else
uniform vec4 uBones[${BONES.length * 3}];
#endif
uniform vec3 uOrg; uniform vec4 uFlex, uWind; uniform int uHide; uniform float uPuff;
#ifdef SHADOW
uniform mat4 uVP;
#else
out vec3 vQ, vN, vB, vNB; out vec4 vX; out float vLoose; flat out int vPart;
#endif
void main(){
  ivec4 b = ivec4(aBone)*3; int part = int(aInfo.x);
  if ((uHide>>part&1) != 0) { gl_Position = vec4(0.0,0.0,2.0,1.0); return; } // something else is worn there
  vec4 r0 = uBones[b.x]*aWt.x + uBones[b.y]*aWt.y + uBones[b.z]*aWt.z + uBones[b.w]*aWt.w;
  vec4 r1 = uBones[b.x+1]*aWt.x + uBones[b.y+1]*aWt.y + uBones[b.z+1]*aWt.z + uBones[b.w+1]*aWt.w;
  vec4 r2 = uBones[b.x+2]*aWt.x + uBones[b.y+2]*aWt.y + uBones[b.z+2]*aWt.z + uBones[b.w+2]*aWt.w;
  vec3 p = aPos, n = aNrm;
#ifdef SKI
${Ski.SKI_VS}
#else
  // The board bends beyond the bindings: nose and tail each follow their own curve.
  if (part >= ${PART.top} && part <= ${PART.edge}) {
    float a = max(abs(p.x)-${f(FLEX0)}, 0.0)/${f(FLEXL)}, k = p.x > 0.0 ? uFlex.x : uFlex.y, sl = 2.0*k*a/${f(FLEXL)}*sign(p.x);
    p.y += k*a*a; n = normalize(vec3(n.x-sl*n.y, n.y+sl*n.x, n.z));
  }
#endif
  if (uPuff > 0.0 && (part <= ${PART.pants} || part == ${PART.mitt} || part == ${PART.strap})) p += n*uPuff*(part == ${PART.mitt} ? 0.5 : part == ${PART.collar} ? 0.3 : 1.0); // fur is thick
  vec3 w = vec3(dot(r0,vec4(p,1.0)), dot(r1,vec4(p,1.0)), dot(r2,vec4(p,1.0)));
  vec3 wn = vec3(dot(r0.xyz,n), dot(r1.xyz,n), dot(r2.xyz,n));
  // Loose cloth shivers in the airflow, most at hems and on the lee side.
  float loose = float(aInfo.z)/255.0, sway = loose*uWind.w; vec3 out0 = wn;
  if (part == ${PART.cape} || part == ${PART.wool}) { sway *= 2.2; if (aNrm.z > 0.0) out0 = -wn; } // both sides of one cloth go the same way
  if (sway > 0.0) {
    float t = uFlex.w, ph = dot(aPos, vec3(23.0,31.0,19.0)), lee = 0.45+0.55*clamp(dot(out0,uWind.xyz),0.0,1.0);
    w += out0*sway*lee*0.0075*(sin(t*31.0-ph)+0.6*sin(t*47.0-ph*1.7+1.0)) + uWind.xyz*sway*0.010*(0.6+0.4*sin(t*9.0+ph*0.4));
  }
#ifdef SHADOW
  gl_Position = uVP*vec4(w+uOrg,1.0);
#else
  vQ = w; vN = wn; vB = aPos; vNB = aNrm; vX = vec4(aUV, float(aInfo.y)/255.0, float(aInfo.w)/255.0); vLoose = loose; vPart = part;
  gl_Position = uViewProj*vec4(w+uOrg,1.0);
#endif
}`;

// Everything is painted from the bind pose in metres, so a seam is a distance and stays sharp at any range.
const FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vQ, vN, vB, vNB; in vec4 vX; in float vLoose; flat in int vPart; out vec4 o; // vQ is measured from the rider: world coordinates are too coarse to differentiate
uniform vec3 uPal[16]; uniform float uGone; uniform int uCut; uniform sampler2D uArt; uniform vec4 uSnow, uFold, uBody[9]; uniform vec3 uOrg; uniform float uBare; uniform vec2 uStand; // uGone: how much of them has faded away. uStand: how much of the sun the mountain lets through to them, and how close to the lens they begin to dissolve (0: never)
#define MAIN uPal[0]
#define SECOND uPal[1]
#define ACCENT uPal[2]
#define PI 3.14159265
struct Surf { vec3 a; float h, rough, spec, sheen, coat, metal; };
vec3 vP, P, B, dBx, dBy; float pw, fine, micro; // world position, bind position and normal, their screen derivatives, pixel size, when stitches and threads show
float fill(float d){ return clamp(0.5-d/pw,0.0,1.0); }
float raised(float d){ float w = max(0.0015,1.6*pw); return smoothstep(w,-w,d); } // the same edge as a rounded step, for relief
float line(float d, float w){ return clamp(0.5-(abs(d)-w)/pw,0.0,1.0)*min(1.0,2.0*w/pw); }
float groove(float d, float w){ return exp(-d*d/(w*w))*clamp(1.6*w/pw,0.0,1.0); }
float band(float a, float b, float x){ return fill(a-x)*fill(x-b); }
float rbox(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
void seam(inout Surf s, float d, float u){
  s.h -= 0.0016*groove(d,0.0034); s.a *= 1.0-0.32*line(d,0.0011);
  float row = line(abs(d)-0.0048,0.0006)*smoothstep(0.18,0.24,abs(fract(u/0.0046)-0.5)); s.a = mix(s.a, s.a*0.55+0.10, row*fine*0.8); s.h -= 0.0004*row*fine;
}
void zipper(inout Surf s, float d, float u, vec3 tape){
  s.a = mix(s.a, tape, line(d,0.0092)); s.h -= 0.0016*groove(abs(d)-0.0098,0.0022);
  float teeth = line(d,0.0027); s.a = mix(s.a, vec3(0.05)+0.16*step(0.5,fract(u/0.0032+step(0.0,d)*0.5))*fine, teeth); s.h += 0.0012*groove(d,0.0030); s.spec = mix(s.spec,0.10,teeth); s.rough = mix(s.rough,0.35,teeth);
}
// A logo from the sheet, laid on the cloth along two bind-space axes. size is its width in metres.
float logo(vec3 c, vec3 ux, vec3 uy, float size, vec4 r){
  vec3 q = P-c; float k = r.z/size; vec2 uv = vec2(dot(q,ux),dot(q,uy))*k + 0.5*r.zw;
  if (any(lessThan(uv,vec2(-6.0))) || any(greaterThan(uv,r.zw+6.0))) return 0.0;
  const vec2 T = vec2(1.0/${f(ART.w)},1.0/${f(ART.h)});
  return textureGrad(uArt,(uv+r.xy)*T,vec2(dot(dBx,ux),dot(dBx,uy))*k*T,vec2(dot(dBy,ux),dot(dBy,uy))*k*T).a;
}
const vec4 WORD = vec4(${ART.word.map(f)}), MARK = vec4(${ART.mark.map(f)});
vec4 cloud(float k){ // noise wrapped around the bind pose from three sides, k repeats per metre
  vec3 w = B*B; w *= w; w /= w.x+w.y+w.z; float lod = log2(max(pw*k*512.0,1.0));
  return textureLod(uNoiseTex,P.zy*k+0.31,lod)*w.x + textureLod(uNoiseTex,P.xz*k+0.17,lod)*w.y + textureLod(uNoiseTex,P.xy*k,lod)*w.z;
}
float crinkle(float k){ vec4 m = cloud(k); return m.x-0.5+(m.z-0.45)*0.45; }
// Woven shell: fine diagonal twill with a ripstop grid over it.
void weave(inout Surf s, vec2 u, float k){ vec2 g = abs(fract(u/0.0052)-0.5); s.h += k*(micro*0.00006*sin((u.x+u.y)*3600.0) + fine*0.00016*smoothstep(0.44,0.5,max(g.x,g.y))); }
float zig(float x, float p){ return abs(fract(x/p)-0.5)*2.0; }
vec3 vGlow = vec3(0.0);
${CLOTHES_GLSL}
vec3 shellCut(float x, float y, float t, float arm, bool front, out float edge){
  if (uCut > 3) return wonCut(x,y,t,arm,front,edge);
  float ax = abs(x), d; vec3 a = MAIN; edge = 1.0;
  if (uCut == 0) { // yoke over the shoulders with a stripe under it, dark flanks and forearms
    d = arm > 0.5 ? t-0.118 : (front ? 1.268+0.34*ax : 1.262+0.16*ax)-y; a = mix(a,SECOND,fill(d)); a = mix(a,ACCENT,line(d-0.013,0.0095)); edge = d;
    if (arm < 0.5) { float q = max(abs(P.z+0.012)-mix(0.070,0.004,smoothstep(0.86,1.19,y)),0.12-ax); a = mix(a,ACCENT,fill(q)); edge = min(edge,abs(q)); }
    else { a = mix(a,ACCENT,band(0.392,0.60,t)); edge = min(edge,abs(t-0.392)); }
  } else if (uCut == 1) { // broad chest band carried across both sleeves
    d = arm > 0.5 ? abs(t-0.205)-0.066 : abs(y-(1.168+0.10*ax))-0.072; a = mix(a,SECOND,fill(d)); a = mix(a,ACCENT,line(d-0.008,0.0058)); edge = d;
  } else if (uCut == 2) { // one bright sleeve, and a sash running down from it
    d = arm > 0.5 ? sign(x) : abs(0.62*(y-1.355)+0.78*(sign(x)*atan(ax,abs(P.z+0.012))*0.16+0.155))-0.052; a = mix(a,SECOND,fill(d));
    if (arm > 0.5) { a = mix(a,x < 0.0 ? MAIN : SECOND,line(t-0.40,0.011)); edge = abs(t-0.40)-0.011; } else { a = mix(a,ACCENT,line(d-0.013,0.0035)); edge = d; }
  } else { // two-tone with a zigzag skyline
    float z = (zig(arm > 0.5 ? P.z+0.5 : x+0.5,0.092)-0.5)*0.046; d = arm > 0.5 ? (t-0.300)+z*0.8 : 1.150-z-y; a = mix(a,SECOND,fill(d)); a = mix(a,ACCENT,line(d-0.016,0.0125)); a = mix(a,uPal[7],line(d-0.040,0.0065)); edge = d;
  }
  return a;
}

void jacket(inout Surf s){
  float x = P.x, y = P.y, t = vX.x, arm = vX.w; bool front = B.z > 0.0; float e;
  s.a = shellCut(x,y,t,arm,front,e); if (uCut == 7) { furry(s,1.0); return; }
  if (e < 0.05) seam(s,e,arm > 0.5 ? P.z*1.3+P.x : x);
  float sh = arm-0.5; if (y > 1.02 && t < 0.12) seam(s,sh*0.085,y+P.z);                    // armhole
  if (arm < 0.5) {
    if (y < 1.40) seam(s,P.z+0.010,y);                                                       // side seams
    seam(s,y-0.866,x+P.z); s.h += 0.0006*sin((x+P.z)*900.0)*fine*fill(y-0.862);             // hem band
    if (front) {
      float ax = abs(x);
      s.h += 0.0022*raised(ax-0.024)*step(y,1.45); s.a = mix(s.a, uCut == 0 || uCut == 4 ? ACCENT : uCut == 6 ? MAIN*0.5 : uCut == 3 || uCut == 5 ? uPal[7] : SECOND, line(x,0.0190)*step(y,1.47)); // storm flap and zip
      seam(s,ax-0.0215,y); zipper(s,x,y,uPal[4]*0.6);
      float pull = rbox(vec2(x,y-1.395),vec2(0.0055,0.017),0.004); s.a = mix(s.a,vec3(0.75),fill(pull)); s.h += 0.002*raised(pull); s.rough = mix(s.rough,0.3,fill(pull));
      // Hand pockets, slanted, with a welt; one chest pocket behind a vertical zip.
      vec2 q = vec2(ax-0.126,y-0.985); q = vec2(q.x*0.94-q.y*0.34,q.x*0.34+q.y*0.94); float w = rbox(q,vec2(0.0115,0.072),0.006); s.h += 0.0016*raised(w); seam(s,w,q.y+q.x); if (w < 0.0) zipper(s,q.x+0.004,q.y,ACCENT*0.7);
      if (x > 0.0) { float c = rbox(vec2(x-0.056,y-1.190),vec2(0.0095,0.055),0.004); s.h += 0.0012*raised(c); if (c < 0.004) zipper(s,x-0.056,y,uPal[4]*0.6); }
      if (uCut != 4) s.a = mix(s.a, uCut == 1 || uCut == 3 || uCut == 5 ? uPal[4] : uCut == 2 ? ACCENT : SECOND, logo(vec3(-0.062,1.222,0.0),vec3(1,0,0),vec3(0,-1,0),0.066,WORD)*0.95);
    } else s.a = mix(s.a,uCut == 0 ? SECOND : ACCENT,logo(vec3(0.0,0.905,0.0),vec3(-1,0,0),vec3(0,-1,0),0.20,WORD));
  } else {
    seam(s,vX.y+0.035,t); if (t > 0.2) seam(s,t-0.292+0.05*vX.y,vX.y+P.z);                    // underarm and elbow
    // Round badge on the outside of the upper arm.
    vec3 c = vec3(sign(x)*(0.178+0.669*0.215),1.405-0.743*0.215,-0.012), ux = vec3(0.0,0.0,-sign(x)), uy = vec3(0.669*sign(x),-0.743,0.0);
    float r = length(vec2(dot(P-c,ux),dot(P-c,uy)))-0.034;
    if (vX.y > 0.0 && r < 0.01) { s.a = mix(s.a,mix(uCut == 2 ? ACCENT : SECOND,uPal[4]*0.7,logo(c-uy*0.003,ux,uy,0.050,MARK)),fill(r)); s.a = mix(s.a,uCut == 1 ? MAIN*0.6 : uPal[4]*0.7,line(r+0.0035,0.0011)); s.h += 0.0009*raised(r); }
  }
  if (uCut == 4) { s.rough = 0.95; s.sheen = 0.45; } else weave(s,arm > 0.5 ? vec2(t,P.z) : vec2(x+P.z,y),1.0);
  float bend = x > 0.0 ? uFold.x : uFold.y; s.h += crinkle(2.3)*(0.0042+0.0040*arm*bend*exp(-pow((t-0.285)/0.08,2.0)));
}
void cuffPart(inout Surf s){
  if (uCut == 7) { s.a = MAIN; furry(s,1.0); return; }
  float u = atan(P.z,P.x*sign(P.x)-0.52); s.a = uCut == 1 ? SECOND : uCut == 3 ? ACCENT : uPal[4]*0.8+ACCENT*0.2; s.h += 0.0009*sin(u*70.0)*fine; s.h += crinkle(4.0)*0.002; s.rough = 0.9;
}
void collarPart(inout Surf s){
  float r = length(vec2(P.x,P.z+0.004)), inside = fill(r-0.0915); if (uCut == 7) { s.a = MAIN; furry(s,1.0); return; } s.a = uCut == 0 || (uCut > 2 && uCut < 6) ? SECOND : MAIN; vec3 lining = uCut == 0 ? ACCENT : uCut == 2 ? SECOND : ACCENT*0.9;
  if (B.z > 0.3 && abs(P.x) < 0.05) zipper(s,abs(P.x)-0.0165,P.y,uPal[4]*0.6);
  seam(s,P.y-1.520+0.014*B.z,P.x+P.z); s.a = mix(s.a,lining,inside); s.sheen = mix(s.sheen,0.9,inside); s.h += crinkle(3.2)*0.0045;
}
void hoodPart(inout Surf s){
  if (uCut == 7) { s.a = MAIN; furry(s,1.0); return; }
  s.a = SECOND; if (uCut == 1 || uCut == 6) s.a = MAIN; vec3 q = (P-vec3(0.0,1.488,-0.128))/vec3(0.104,0.070,0.027); float in0 = length(q)-1.0;
  s.a = mix(s.a,uCut == 0 ? ACCENT : uCut == 2 ? MAIN : uCut == 1 ? SECOND : ACCENT,fill(in0*0.03));
  if (P.z < -0.10) { seam(s,abs(P.x)-0.046-0.10*(1.40-P.y)*0.2,P.y+P.z); seam(s,in0*0.05-0.012,P.x); }
  s.h += crinkle(2.6)*0.0060; weave(s,P.xy,1.0);
}
void pants(inout Surf s){
  float t = vX.x, so = vX.y, L = 0.415, az = t < L ? mix(-0.004,0.016,t/L) : mix(0.016,-0.014,(t-L)/0.396), fr = P.z-az, ph = atan(so,fr), u = ph*0.098;
  s.a = uPal[3]; s.rough = 0.72; s.sheen = 0.20;
  if (uCut == 7) { s.a = MAIN; furry(s,1.0); return; }
  vec3 knees = uPal[4]; if (uCut == 5) { knees = s.a; s.a = MAIN; } // the suit goes on down
  if (t > 0.02) {
    seam(s,u-0.158,t);                                                                     // outer seam with a vent zip
    if (t > 0.06 && t < 0.20) zipper(s,u-0.139,t,uPal[4]);
    float kn = max(abs(t-0.415-0.10*abs(u)*abs(u)*8.0)-0.098,abs(u)-0.112); s.a = mix(s.a,knees,fill(kn)*0.85); seam(s,kn,u+t);   // knee panel
    float gu = max(0.655-t,abs(u+0.150)-0.075); s.a = mix(s.a,uPal[4]*0.8,fill(gu)); seam(s,gu,u+t);                               // scuff guard
    // Cargo pocket with a flap.
    vec2 q = vec2(u-0.160,t-0.262); float b = rbox(q,vec2(0.064,0.078),0.012), fl = rbox(q+vec2(0.0,0.060),vec2(0.068,0.026),0.008); s.h += 0.0016*raised(b)+0.0022*raised(fl); seam(s,b,q.x+q.y); seam(s,fl,q.x+q.y);
    s.a = mix(s.a,s.a*1.35,fill(fl)); float tab = rbox(q+vec2(0.0,0.043),vec2(0.010,0.012),0.003); s.a = mix(s.a,uCut == 3 ? ACCENT : MAIN,fill(tab)); s.h += 0.001*raised(tab);
    s.h -= 0.0010*groove(t-0.752,0.003);
  } else { seam(s,P.x,P.y); }
  if (P.z > 0.0 && P.x > 0.0) s.a = mix(s.a,uCut == 1 ? uPal[4]*0.6 : uCut == 2 ? uPal[13] : uCut == 4 ? ACCENT : SECOND,logo(vec3(0.112,0.650,0.0),vec3(1,0,0),vec3(0.05,-1,0),0.082,WORD)*0.9);
  if (uCut == 5) { float b = abs(u-0.158)-0.034, z = t-0.30-0.5*abs(u-0.158); s.a = mix(s.a,SECOND,fill(b)); s.a = mix(s.a,ACCENT,line(b-0.007,0.0035)); if (t < 0.02 || P.y > 0.90) s.a = mix(s.a,ACCENT,line(P.y-0.925,0.013)); }
  if (uCut == 6 && t > 0.02) { float b = abs(abs(u-0.158)-0.016)-0.0032; float k = fill(b); s.a = mix(s.a,mix(SECOND,vec3(0.8),0.25),k); vGlow += SECOND*(k+0.10*exp(-max(b,0.0)*70.0))*dark()*(0.82+0.18*sin(uCam.w*1.7+P.y*9.0)); }
  float bend = P.x > 0.0 ? uFold.z : uFold.w; s.h += crinkle(2.0)*(0.0052+0.0045*bend*exp(-pow((t-0.42)/0.10,2.0))); weave(s,vec2(t,u),1.2);
}
void boot(inout Surf s){
  vec3 q = vec3(abs(P.x)-0.158,P.y,P.z); s.a = uPal[12]; s.rough = 0.60; s.spec = 0.045; s.sheen = 0.08; vec3 dark = uPal[13];
  float h = q.y-0.016*pow(smoothstep(0.12,0.24,q.z),2.0), toe = 0.160-q.z+0.45*max(h-0.05,0.0), heel = q.z+0.030+0.35*(h-0.09), tongue = abs(q.x)-0.022-0.10*max(q.z-0.06,0.0);
  s.a = mix(s.a,dark,fill(toe)); seam(s,toe,q.x+q.y); s.a = mix(s.a,dark,fill(heel)); seam(s,heel,q.y);
  if (B.y+B.z > 0.2 && q.y > 0.07) {
    s.a = mix(s.a,dark*0.75,fill(max(tongue,q.z-0.150))); seam(s,max(tongue,q.z-0.150),q.y+q.z);
    float la = abs(fract((q.z-q.y+abs(q.x)*0.7)/0.021)-0.5)*0.021, lc = line(la,0.0020)*fill(abs(q.x)-0.031)*step(q.z,0.138); s.a = mix(s.a,uPal[2],lc); s.h += 0.0018*lc; // laces
  }
  s.a = mix(s.a,uCut == 3 ? ACCENT : uPal[0],line(q.y-0.204,0.006)*0.9);
  // Rubber: a pale foxing stripe over a dark lugged sole.
  float so = fill(h-0.034); s.a = mix(s.a,vec3(0.030,0.031,0.034),so); s.a = mix(s.a,uPal[12]*0.8,band(0.021,0.027,h)); s.rough = mix(s.rough,0.8,so); s.h -= 0.0030*smoothstep(0.30,0.42,abs(fract((q.z+q.x*0.2)/0.021)-0.5))*fill(h-0.014); s.h -= 0.0018*groove(h-0.034,0.002);
  float dial = length(vec2(q.z-0.010,q.y-0.145)); if (P.x*B.x > 0.0) { float rim = line(dial-0.0145,0.0012); s.a = mix(mix(s.a,vec3(0.06),fill(dial-0.017)),vec3(0.45),rim); s.h += 0.003*raised(dial-0.017); s.metal = mix(s.metal,0.7,rim); }
  s.h += crinkle(5.0)*0.0018;
}
void mitt(inout Surf s){ // vX: along the hand, toward the palm, toward the thumb
  float l = vX.x, n = vX.y, h = (vX.w-0.5)*0.2; s.a = uPal[10]; s.rough = 0.80; s.sheen = 0.25;
  if (uCut == 7) { // a paw: fur, one large pad and four small ones
    s.a = MAIN; furry(s,1.0); if (n > 0.0) { float p = length(vec2((l-0.062)/0.034,h/0.030))-1.0; p = min(p*0.03,min(min(length(vec2(l-0.112,h-0.030)),length(vec2(l-0.122,h-0.010))),min(length(vec2(l-0.122,h+0.011)),length(vec2(l-0.110,h+0.031))))-0.0095); s.a = mix(s.a,SECOND*0.55,fill(p)); s.h += 0.003*raised(p); } return;
  }
  float pl = 0.004-n; s.a = mix(s.a,uPal[11],fill(pl)); seam(s,pl,l); s.rough = mix(s.rough,0.55,fill(pl)); s.spec = 0.05;
  if (n < 0.0) { for (int i=-1;i<=1;i++) { float d = h-float(i)*0.022; s.h -= 0.0016*groove(d,0.0032)*smoothstep(0.035,0.06,l)*smoothstep(0.15,0.12,l); } float kn = abs(l-0.070)-0.012; s.h -= 0.0012*groove(kn,0.003); }
  float st = abs(l-0.006)-0.0125; s.a = mix(s.a,uCut == 0 || uCut == 5 ? ACCENT : uCut == 2 || uCut == 6 ? SECOND : uPal[13],fill(st)); s.h += 0.002*raised(st); s.h -= 0.001*groove(st,0.002);
  s.h += crinkle(5.5)*0.0030;
}
void helmet(inout Surf s){
  vec3 q = P-vec3(0.0,1.655,0.0); s.a = uPal[5]; s.rough = 0.42; s.spec = 0.045; s.sheen = 0.0; s.coat = 0.22; float ax = abs(q.x), an = atan(q.z,q.y);
  // Swept side flash, split lines, and vents that sink into the shell.
  float st = max(abs(ax-0.030-0.020*sin(an*0.9))-0.0075,-q.y-0.02);
  s.a = mix(s.a,uPal[6],fill(st)); s.h -= 0.0012*groove(ax-0.058-0.10*q.z*q.z*3.0,0.0024)*step(-0.01,q.y);
  for (int i=0;i<4;i++) { float c = -0.70+float(i)*0.47; vec2 v = vec2((an-c)*0.128,ax-0.047-0.004*float(i)); v.x += v.y*0.5; float d = rbox(v,vec2(0.0165,0.0050),0.0048); s.a = mix(s.a,vec3(0.012),fill(d)*step(0.02,q.y)); s.h -= 0.003*raised(d+0.001)*step(0.02,q.y); s.coat *= 1.0-fill(d); }
  float rim = q.y-(-0.076+0.116*smoothstep(0.040,0.086,P.z)); s.a = mix(s.a,vec3(0.035),fill(rim-0.0065)); s.h -= 0.0015*groove(rim-0.0085,0.0018);
  if (abs(B.x) > 0.4) { float sg = sign(P.x); s.a = mix(s.a,uCut == 2 ? SECOND : uPal[2],logo(vec3(0.0,1.688,-0.030),vec3(0,0,-sg),vec3(0,-1,0),0.098,WORD)); }
}
void packPart(inout Surf s){
  vec3 q = P-vec3(0.0,1.125,-0.21); s.a = uPal[8]; s.rough = 0.70; s.sheen = 0.22; bool back = B.z < -0.35;
  float low = q.y+0.128+0.03*cos(q.x*20.0); s.a = mix(s.a,uPal[4]*0.7,fill(low)); seam(s,low,q.x);
  if (back) {
    float pk = rbox(q.xy+vec2(0.0,0.050),vec2(0.080,0.076),0.024); seam(s,pk,q.x+q.y); zipper(s,rbox(q.xy+vec2(0.0,0.040),vec2(0.066,0.060),0.030)*step(-0.045,q.y)+step(q.y,-0.045),q.x+q.y,uPal[9]);
    zipper(s,q.y-0.108+0.5*q.x*q.x*6.0,q.x,uPal[9]);
    float pt = logo(vec3(0.0,1.075,0.0),vec3(-1,0,0),vec3(0,-1,0),0.052,MARK); s.a = mix(s.a,uPal[9],pt); s.h += 0.0008*pt;
    for (int i=0;i<2;i++) { float d = q.y-0.066+float(i)*0.150; s.a = mix(s.a,uPal[4],line(d,0.0062)); s.h += 0.0018*line(d,0.0062); }
  }
  seam(s,q.z+0.004,q.y); s.h += crinkle(3.0)*0.0052; weave(s,P.xy+P.z,2.0);
}
void webbing(inout Surf s, vec3 c, vec3 edge){
  float v = (vX.y-0.5)*0.038; s.a = mix(c,edge,smoothstep(0.012,0.013,abs(v))); s.rough = 0.8; s.h += fine*0.0004*sin(v*2600.0); s.h -= 0.0010*groove(abs(v)-0.0135,0.0018);
}
vec4 art(vec2 uv, vec2 dx, vec2 dy, float y0){ const vec2 S = vec2(1.0,${f(ART.wide / ART.h)}); return textureGrad(uArt,uv*S+vec2(0.0,y0),dx*S,dy*S); }
void deck(inout Surf s){
  const vec2 K = vec2(${f(1 / (2 * BOARD.half))},${f(1 / 0.305)}); s.sheen = 0.0; s.rough = 0.38; s.spec = 0.04;
  if (vPart == ${PART.top}) { s.a = art(P.xz*K+0.5,dBx.xz*K,dBy.xz*K,0.0).rgb; s.coat = 0.55; }
  else if (vPart == ${PART.base}) { vec2 F = vec2(K.x,-K.y); s.a = art(P.xz*F+0.5,dBx.xz*F,dBy.xz*F,${f(ART.base / ART.h)}).rgb; s.coat = 0.35; s.h += 0.00012*micro*sin(P.z*5200.0); }
  else { float up = vX.w; s.metal = 1.0-up; s.a = mix(vec3(0.62,0.63,0.65),uPal[13]*0.5,up); s.rough = mix(0.32,0.5,up); }
}
#ifdef SKI
${Ski.skiFS(ART.wide / ART.h, ART.base / ART.h)}
#endif

// How much the rest of the body blocks the sky here: a handful of spheres that follow the pose.
float bodyShade(vec3 n){
  float k = 1.0;
  for (int i=0;i<9;i++) { vec3 d = uBody[i].xyz-vQ; float r = uBody[i].w, l2 = dot(d,d), l = sqrt(l2); k *= 1.0-0.80*clamp(dot(n,d)/l,0.0,1.0)*min(r*r/max(l2,r*r*0.8),1.0); }
  return k;
}
float ggx(float nh, float a2){ float d = nh*nh*(a2-1.0)+1.0; return a2/(d*d); } // no pi: sun colour already carries it

void main(){
  if (uStand.y > 0.0 || uGone > 0.0) { // grain by grain, so nothing has to be sorted. One grain for both reasons: whichever takes away more, not the two on top of each other
    float d = distance(vQ+uOrg,uCam.xyz), stay = min(1.0-uGone, uStand.y > 0.0 ? smoothstep(0.45*uStand.y,uStand.y,d) : 1.0);
    if (fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))) >= stay) discard;
  }
  P = vB; B = normalize(vNB); dBx = dFdx(vB); dBy = dFdy(vB); pw = max(0.5*(length(dBx)+length(dBy)),1.0e-5); fine = smoothstep(0.0022,0.0010,pw); micro = smoothstep(0.0009,0.0004,pw);
  vP = vQ+uOrg; vec3 g = normalize(vN), v = normalize(uCam.xyz-vP), px = dFdx(vQ), py = dFdy(vQ);
  // Where cloth is pulled right across a joint its skinned normal means nothing: lean on the triangle's own.
  vec3 face = normalize(cross(px,py)); if (dot(face,v) < 0.0) face = -face; g = normalize(mix(g,face,smoothstep(0.45,0.0,dot(g,face))));
  Surf s = Surf(vec3(0.5),0.0,0.66,0.035,0.42,0.0,0.0); float snowed = 0.0;
#ifdef CLAY
  s.a = vec3(0.42); s.sheen = 0.0;
#else
  switch (vPart) {
    case ${PART.jacket}: jacket(s); break;
    case ${PART.cuff}: cuffPart(s); break;
    case ${PART.collar}: collarPart(s); break;
    case ${PART.hood}: hoodPart(s); break;
    case ${PART.pants}: pants(s); break;
#ifdef SKI
    case ${PART.boot}: skiBoot(s); break;
    case ${Ski.POLE_PART}: polePart(s); break;
    case ${PART.top}: case ${PART.base}: case ${PART.edge}: skiDeck(s); break;
#else
    case ${PART.boot}: boot(s); break;
    case ${PART.top}: case ${PART.base}: case ${PART.edge}: deck(s); break;
#endif
    case ${PART.mitt}: mitt(s); break;
    case ${PART.helmet}: helmet(s); break;
    case ${PART.pads}: { s.a = vec3(0.030,0.032,0.037); s.sheen = 0.5; s.rough = 0.95; float e = rbox(vec2(P.z+0.010,P.y-1.565),vec2(0.040,0.040),0.025); seam(s,e,P.y+P.z); s.h += 0.0025*raised(e)+crinkle(7.0)*0.002; } break;
    case ${PART.gaiter}: { s.a = uPal[7]; s.sheen = 0.8; s.rough = 0.95; vec2 h = vec2(P.x,P.y-1.572); vec2 c = abs(fract(h/0.0075)-0.5)*0.0075; s.a *= 1.0-0.7*fill(length(c)-0.0014)*fill(length(h/vec2(1.5,1.0))-0.016)*step(0.0,P.z); s.h += crinkle(6.0)*0.0030; } break;
    case ${PART.pack}: packPart(s); break;
    case ${PART.strap}: webbing(s,uPal[8]*1.15,uPal[4]*0.7); break;
    case ${PART.band}: webbing(s,uCut == 2 ? MAIN : ACCENT,uCut == 0 ? SECOND : uPal[6]); s.rough = 0.7; break;
    case ${PART.knit}: hatPart(s); break;
    case ${PART.fluff}: fluffPart(s); break;
    case ${PART.wool}: woolPart(s); break;
    case ${PART.cape}: capePart(s); break;
    case ${PART.tape}: webbing(s,uCut == 7 ? SECOND : ACCENT,uPal[13]); s.rough = 0.7; break;
    case ${PART.bead}: s.a = vec3(0.012,0.010,0.010); s.rough = 0.12; s.spec = 0.05; s.sheen = 0.0; s.coat = 0.8; break;
    case ${PART.torch}: case ${PART.lamp}: case ${PART.frame}: s.a = uCut == 3 ? uPal[5] : vec3(0.030,0.031,0.035); s.rough = 0.42; s.spec = 0.05; s.sheen = 0.0; if (vX.x > 1.5) { s.a = vPart == ${PART.torch} && uCut == 7 ? vec3(0.02,0.015,0.015) : vec3(0.62,0.64,0.66); s.rough = 0.12; s.coat = 0.9; } break;
    case ${PART.plate}: { s.a = vec3(0.040,0.042,0.048); s.rough = 0.52; s.sheen = 0.0; s.spec = 0.045;
#ifdef SKI
      s.a = mix(s.a,uCut == 1 || uCut == 2 || uCut == 6 ? SECOND : uCut == 3 || uCut == 5 ? ACCENT : MAIN,vX.x); s.coat = 0.3*vX.x; } break;
#else
      s.a = mix(s.a,uCut == 1 || uCut == 2 || uCut == 6 ? SECOND : uCut == 3 || uCut == 5 ? ACCENT : MAIN,band(0.205,0.232,P.y)); } break;
#endif
    case ${PART.buckle}: { if (vX.x > 3.5) { s.a = vec3(0.50,0.51,0.53); s.metal = 0.9; s.rough = 0.34; s.sheen = 0.0; break; } float u = fract(vX.x), e = min(u,1.0-u); s.a = vec3(0.045,0.047,0.052); s.rough = 0.6; s.sheen = 0.1; s.h += 0.0012*step(e,0.24)*sin(u*420.0)*fine; s.h -= 0.0016*groove((vX.y-0.5)*0.04,0.004)*step(0.3,e); s.a = mix(s.a,uPal[13]*0.8+0.02,step(0.30,e)); } break;
    default: break;
  }
#endif

  float open = vX.z; // how much sky there is. Without pack and hood the back is out in the open
  if (vPart == ${PART.jacket}) open = max(open,uBare*0.92*smoothstep(-0.05,-0.11,P.z)*smoothstep(0.24,0.17,abs(P.x)));

  // Snow that has stuck: a grainy crust that gathers in folds and on whatever faces up, thickest after a fall.
  bool board = vPart >= ${PART.plate} && vPart <= ${PART.edge}; float amt = uSnow.x*(vPart == ${PART.lens} ? 0.3 : 1.0);
  if (vPart != ${PART.base} && vPart != ${PART.edge}) amt = max(amt,uSnow.y*(board ? 1.0 : smoothstep(0.55,0.05,P.y)*float(vPart == ${PART.pants} || vPart == ${PART.boot})));
  if (amt > 0.001) {
    vec4 far = cloud(2.3), near = cloud(9.0); float grain = 0.5*(far.a+near.a);
    float lie =
#ifdef SKI
      vPart == ${PART.top} ? 0.30*smoothstep(0.030,0.056,abs(skiAt(P).y))+0.26*smoothstep(0.34,0.10,abs(skiAt(P).x))-0.30 : vPart == ${Ski.POLE_PART} ? -0.45+0.5*smoothstep(0.35,0.08,vX.y) :
#else
      vPart == ${PART.top} ? 0.30*smoothstep(0.09,0.145,abs(P.z))+0.26*smoothstep(0.17,0.05,abs(abs(P.x)-0.27))-0.30 :
#endif
      0.75*(1.0-open)-clamp(s.h*60.0,-0.30,0.30);
    float cover = amt*(1.05-0.38*amt)-0.86+0.8*(far.r-0.5)+0.9*(near.g-0.5)+0.40*g.y+lie, cake = smoothstep(-0.42,0.42,cover-1.1*(grain-0.5))*0.93;
    s.a = mix(s.a,vec3(0.86,0.90,0.95),cake); s.h += cake*0.0022*(0.5+grain); s.rough = mix(s.rough,0.9,cake); s.metal *= 1.0-cake; s.coat *= 1.0-cake; snowed = cake;
  }

  // Relief from screen derivatives of the height, so every part shares one path.
  vec3 r1 = cross(py,g), r2 = cross(g,px); float det = dot(px,r1);
  vec3 bend = sign(det)*(dFdx(s.h)*r1+dFdy(s.h)*r2); float lim = abs(det)*1.1/max(length(bend),1.0e-12); vec3 n = normalize(abs(det)*g-bend*min(1.0,lim));

  vec3 l = uSunDir.xyz, sun = uSunCol.rgb, h = normalize(l+v); float ndl = dot(n,l), nv = max(dot(n,v),0.04), nh = max(dot(n,h),0.0), vh = max(dot(v,h),0.0), fres = pow(1.0-nv,5.0);
  float shade = dot(g,l) > -0.25 ? sunShadow(vP,g)*uStand.x : 0.0, ao = open*bodyShade(g); vec3 c;
  if (vPart == ${PART.lens}) {
    // Mirror coat: orange through violet with angle, showing the sky and a line of peaks.
    vec3 r = reflect(-v,n); float az = atan(r.x,r.z); float peaks = 0.10*textureLod(uNoiseTex,vec2(az*0.55,0.37),2.0).b+0.05*textureLod(uNoiseTex,vec2(az*1.9,0.71),1.0).b; r.y -= peaks-0.03;
    vec3 tint = mix(uPal[14],uPal[15],smoothstep(0.05,1.0,(1.0-nv)*0.95+0.30-0.32*vX.y)); vec3 e1 = normalize(cross(r,vec3(0.3,0.9,0.3)))*0.07, e2 = cross(r,e1), env = (skyReflect(r)*2.0+skyReflect(r+e1)+skyReflect(r-e1)+skyReflect(r+e2)+skyReflect(r-e2))/6.0*mix(1.0,0.45,smoothstep(0.0,-0.05,r.y)*smoothstep(-0.30,-0.02,r.y));
    c = env*(tint*0.95+0.06+0.5*fres); c += tint*sun*shade*ggx(nh,0.0012)*0.20 + tint*0.05*ambient(g); c = mix(c,s.a*(sun*max(ndl,0.0)*shade+ambient(n)),snowed);
  } else {
    float cloth = s.sheen > 0.0 ? 1.0 : 0.0, dif = clamp((ndl+0.10*cloth)/(1.0+0.10*cloth),0.0,1.0);
    vec3 skyl = ambient(n), alb = s.a*(1.0-s.metal); dif *= 0.62+0.20*smoothstep(0.35,0.95,open); // full sun is held back a little, most in the folds, so bright cloth keeps its shape
    c = alb*(sun*dif*shade + skyl*ao);
    // Sheen: fibres catch light at grazing angles.
    c += mix(vec3(1.0),s.a,0.6)*s.sheen*pow(1.0-nv,3.0)*(skyl*ao*0.55+sun*shade*max(ndl,0.0)*0.22);
    // Against the light, edges catch the sun and loose cloth lets some of it through in its own colour.
    float against = clamp(dot(-v,l),0.0,1.0); against *= against; float rim = against*pow(1.0-nv,3.2)*(1.05+0.45*cloth), through = against*0.50*vLoose*cloth*clamp(-ndl,0.0,1.0);
    if (rim+through > 0.004) c += sun*(mix(s.a,vec3(1.0),0.25)*rim+s.a*through)*sunShadow(vP+l*0.30+g*0.03,l)*uStand.x*1.15;
    vec3 f0 = mix(vec3(s.spec),s.a,s.metal), F = f0+(1.0-f0)*pow(1.0-vh,5.0), r = reflect(-v,n); float a2 = s.rough*s.rough; a2 *= a2;
    c += sun*shade*max(ndl,0.0)*F*ggx(nh,max(a2,0.0012))*0.25/max(mix(nv*max(ndl,0.0),1.0,0.12+0.3*s.rough),0.02);
    vec3 env = s.rough < 0.5 ? mix(skyReflect(r),ambient(r),smoothstep(0.15,0.5,s.rough)) : ambient(r); c += env*(f0+(max(vec3(1.0-s.rough),f0)-f0)*fres)*ao;
    if (s.coat > 0.0) { float Fc = (0.04+0.96*pow(1.0-vh,5.0))*s.coat; c += sun*shade*max(ndl,0.0)*Fc*ggx(max(dot(g,h),0.0),0.004)*0.25/max(mix(nv*max(ndl,0.0),1.0,0.2),0.05); c += skyReflect(reflect(-v,normalize(mix(g,n,0.4))))*(0.04+0.96*fres)*s.coat*ao; }
  }
  c += s.a*lampLight(vP,n)*0.8;
  c += vGlow*2.6*(1.0-snowed);
  if ((vPart == ${PART.lamp} || vPart == ${PART.torch}) && vX.x > 1.5) c += vec3(1.0,0.93,0.80)*uLamp.w*(4.0+10.0*smoothstep(0.7,1.0,vX.y));
  o = finish(c,0.0);
}`;

export class Rider {
  // like: a rider that has been built already. Whoever is made like them shares their body and shaders, which take a while to make, and
  // has a pose and clothes of their own. shrink: halvings of the artwork on the board, for people who are only seen from a distance.
  constructor({ quality = 'high', clay = false, like = null, shrink = 0 } = {}) {
    this.clay = clay;
    this.like = like; this.low = like ? like.low : quality === 'low'; this.shrink = shrink + (this.low ? 1 : 0);
    this.main = like ? like.main : new Program('rider', VS, FS, { CLAY: clay });
    this.shadow = like ? like.shadow : new Program('rider-shadow', VS, SHADOW_FS, { SHADOW: 1 });
    this.gear = 'board'; this.poses = { board: new Pose() }; this.pose = this.poses.board;
    this.points = this.pose.points;
    this.snowed = 0; this.dust = 0.3;
    this.wind = new Float32Array(4); this.flex = new Float32Array(4); this.fold = new Float32Array(4); this.snow = new Float32Array(4); this.pal = new Float32Array(ROLES.length * 3);
    this.stand = new Float32Array([1, like ? CLOSE : 0]); this.wear = 0; this.hide = 0; this.puff = 0; this.on = []; // parts of the body something else takes the place of, how thick the fur is, what is worn over it
  }
  async build(tick) {
    const b = new Builder(), { low } = this, names = Object.keys(FIELDS), steps = names.length + 1;
    const boot = {}, mark = () => ({ n: b.n, i: b.i });
    for (const [i, name] of names.entries()) {
      if (name === 'boot') boot.from = mark();
      this.skin(b, name, low ? 1.45 : 1, low ? 0.006 : 0.0034, low ? 0.07 : 0.05);
      if (name === 'boot') boot.to = mark();
      if (tick) await tick((i + 1) / steps);
    }
    goggles(b); straps(b); this.clothes = b.without(boot); board(b); bindings(b);
    this.tris = b.i / 3; this.verts = b.n;
    this.mesh = this.upload(b);
    this.setOutfit(this.wear);
    if (tick) await tick(1);
  }
  skin(b, name, k, tol, edge, F = FIELDS, w = weigh) {
    const { f, lo, hi, cell, mirror, near } = F[name], mesh = S.simplify(S.surfaceNets(f, lo, hi, cell * k), tol, edge);
    b.field(mesh, PART[name], w[name], { mirror, near: near.split(' ').map((k) => ({ ...(F[k] || FIELDS[k.replace('~', '')]), loose: k.endsWith('~') })), paint: paint[name], sway: flutter[name] });
  }
  // The same body from a coarser net, for people further off: about 7,500 triangles, and 3,400 for somebody who is only a figure on the hill.
  lighten() {
    this.lite = [[2.2, 0.012, 0.12], [3.6, 0.03, 0.25]].map(([k, tol, edge]) => {
      const b = new Builder(8000, 12000), boot = {}; for (const name in FIELDS) { if (name === 'boot') boot.from = { n: b.n, i: b.i }; this.skin(b, name, k, tol, edge); if (name === 'boot') boot.to = { n: b.n, i: b.i }; }
      goggles(b, true); const clothes = b.without(boot, 8000, 12000); board(b, true); bindings(b, true);
      const mesh = this.upload(b); mesh.tris = b.i / 3; mesh.clothes = clothes; mesh.cut = [k, tol, edge]; return mesh;
    });
  }
  // The shaders of somebody on skis. Asked for early, they go through the compiler together with all the others.
  wax() {
    const def = { SKI: 1, CLAY: this.clay };
    return this.ski ||= { main: new Program('skier', VS, FS, def), shadow: new Program('skier-shadow', VS, SHADOW_FS, { SHADOW: 1, SKI: 1 }), mesh: null, lite: null, ms: 0 };
  }
  // The same clothes on somebody with skis: made the first time anybody wants them, by whoever owns the body. A twentieth of a second.
  // whole: the body to be seen from close by, not only the lighter ones.
  skier(whole = true) {
    const { low } = this, ski = this.wax(), F = { boot: Ski.FIELD }, t = performance.now(), make = (b, few, k, tol, edge) => {
      this.skin(b, 'boot', k, tol, edge, F, weighSki); Ski.skis(b, weighSki, webbing, few); Ski.poles(b, weighSki, few);
      const mesh = this.upload(b); mesh.tris = b.i / 3; mesh.verts = b.n; return mesh;
    };
    if (whole && !ski.mesh) { ski.mesh = make(this.clothes, 0, low ? 2.2 : 1.42, low ? 0.014 : 0.0054, low ? 0.13 : 0.07); this.clothes = null; ski.ms += performance.now() - t; }
    if (this.lite && !ski.lite) ski.lite = this.lite.map((m, i) => { const c = m.clothes; m.clothes = null; return make(c, i + 1, ...(i ? m.cut : [2.4, 0.015, 0.14])); });
    return ski;
  }
  // What they ride is up to R.gear. Until the skier's shader is through the compiler, they stay what they were.
  mount(gear, wait = false) {
    if (gear === this.gear) return true;
    if (gear === 'ski') { const { main, shadow } = (this.like || this).skier(!this.like || !this.low); if (!wait && [main, shadow].some((p) => !p.ready && !p.compiled())) return false; }
    this.gear = gear; this.pose = this.poses[gear] ||= new SkiPose(); this.points = this.pose.points; this.pose.reset();
    this.setOutfit(this.wear); return true;
  }
  upload(b) {
    const u8 = { size: 4, int: true };
    return new Mesh({ attrs: [
      { loc: 0, size: 3, data: b.pos.subarray(0, b.n * 3) }, { loc: 1, size: 3, type: gl.SHORT, norm: true, stride: 8, data: b.nrm.subarray(0, b.n * 4) },
      { loc: 2, ...u8, data: b.bone.subarray(0, b.n * 4) }, { loc: 3, size: 4, type: gl.UNSIGNED_BYTE, norm: true, data: b.wt.subarray(0, b.n * 4) },
      { loc: 4, ...u8, data: b.info.subarray(0, b.n * 4) }, { loc: 5, size: 2, data: b.uv.subarray(0, b.n * 2) },
    ], index: b.idx.subarray(0, b.i) });
  }
  // A hat, a scarf, a cape: made when it is first asked for, and kept with the body, for everyone who shares it.
  extra(name, few) {
    const own = this.like || this, all = own.extras || (own.extras = new Map()), key = name + (few ? 1 : 0); if (all.has(key)) return all.get(key);
    const b = new Builder(9000, 14000);
    sew(b, name, { put, strap: strapOver, lamp: headlamp, skin: (to, { f, lo, hi, cell }, part, w, tol, edge, o = {}) => to.field(S.simplify(S.surfaceNets(f, lo, hi, cell), tol, edge), part, w, { near: [{ f, lo, hi, loose: true }], ...o }) }, few || own.low);
    const mesh = this.upload(b); mesh.tris = b.i / 3; all.set(key, mesh); return mesh;
  }
  // One of the outfits, by its number, or any other of the same make. Colours are there at once. The picture on the board is only painted again if it is another one.
  setOutfit(i) {
    if (typeof i !== 'object') i = ((i % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    this.wear = i;
    const o = typeof i === 'object' ? i : OUTFITS[i], head = o.head || 'helmet', back = o.back || 'pack';
    this.cut = o.cut; this.hide = HIDE[head] | HIDE[back]; this.puff = o.cut === 7 ? 0.012 : 0;
    this.on = [head !== 'helmet' && head, back !== 'pack' && back !== 'none' && back, o.cut === 7 && 'tail'].filter(Boolean); this.pose.wear(DRAPE[back]);
    ROLES.forEach((r, k) => this.pal.set(linear(o[r]), k * 3));
    const art = [this.gear, o.deck ?? o.cut, o.ink, ...o.board].join(); if (art === this.painted) return;
    this.painted = art; const all = (this.like || this).decks ||= new Map(), key = `${this.shrink} ${art}`, had = this.deck; let deck = all.get(key);
    if (!deck) {
      const c = document.createElement('canvas'); c.width = ART.w >> this.shrink; c.height = ART.h >> this.shrink;
      all.set(key, deck = { key, n: 0, tex: new Tex({ data: paintArt(c, o, this.gear === 'ski'), ifmt: gl.SRGB8_ALPHA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, mips: true, aniso: true }) });
    }
    deck.n++; this.deck = deck; this.art = deck.tex; if (had) this.shed(had);
  }
  // Whoever shares a body shares the pictures on the boards as well: each is there once, for as long as anybody rides it.
  shed(deck = this.deck) { if (!deck || --deck.n) return; deck.tex.free(); (this.like || this).decks.delete(deck.key); }
  update(R, dt, env = {}) {
    if ((R.gear || 'board') !== this.gear) this.mount(R.gear || 'board');
    const { pose } = this; pose.solve(R, dt, env);
    const v = R.vel, s = len(v), on = R.mode === 'ground' ? 1 : 0;
    s > 0.1 ? this.wind.set([-v[0] / s, -v[1] / s, -v[2] / s, min(1, s / 26)]) : this.wind.fill(0);
    this.flex.set([pose.flex[0], pose.flex[1], 0, pose.clock % 200]);
    for (let i = 0; i < 4; i++) this.fold[i] = sat(pose.bend[i] / 1.6);
    // Snow sticks in a tumble and in powder, and shakes off slowly.
    this.snowed = R.mode === 'crash' ? min(1, this.snowed + dt * 1.5) : damp(this.snowed, 0, 0.16, dt);
    this.dust = damp(this.dust, 0.34 + 0.40 * on * (R.powder || 0) * sat(s / 12), 0.6, dt);
    this.snow[0] = this.snowed; this.snow[1] = this.dust;
  }
  // The shadow of the mountain is baked into the map of the hill, and not in the cascades.
  prepare(view) { const { terrain } = view, o = this.pose.origin; this.stand[0] = terrain?.hillAt ? terrain.hillAt(o[0], o[2]) : 1; }
  // coarse: 0 the whole body, 1 or 2 one of the lighter ones, if they have been made.
  // gone: 0 to 1, how much of them has faded away.
  draw(pass, coarse = 0, gone = 0) {
    const { pose } = this, main = pass === 'main', ski = this.gear === 'ski', body = this.like || this, kit = ski ? body.ski : body, p = (main ? kit.main : kit.shadow).use();
    if (main) p.set(shared()).set({ uPal: this.pal, uGone: gone, uCut: this.cut, uArt: this.art, uSnow: this.snow, uFold: this.fold, uBody: pose.balls, uBare: this.hide & HIDE.none ? 1 : 0, uStand: this.stand }); else p.set({ uVP: pass.viewProj });
    p.set({ uBones: pose.m, uOrg: pose.origin, uFlex: this.flex, uWind: this.wind, uHide: this.hide, uPuff: this.puff }); if (ski) p.set({ uSki: pose.bends });
    (kit.lite && (coarse || !kit.mesh) ? kit.lite[Math.max(coarse, 1) - 1] : kit.mesh).draw();
    if (this.on.length) { if (this.hide) p.set({ uHide: 0 }); for (const name of this.on) this.extra(name, coarse > 0).draw(); }
  }
}
