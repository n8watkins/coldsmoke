// The body of a bear: a mesh made from blended shapes the way the rider is, bones to bend it, and fur.
//
// Fur is three things. The shape itself is a little ragged, in locks that lie the way the coat does. The surface is painted with
// streaks along the lie of the hair, darker toward the skin. And close by, on the better settings, thin copies of the skin are drawn
// further and further out with only the hairs left in them, so that the outline is hair and not an edge.
//
// Everything about the coat is worked out from the body as modelled, so it stays put however the animal moves.
import { gl, Program, Mesh, Tex, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, SHADOW_FS, shared } from './shading.js';
import * as S from './sdf.js';
import { rng, sat } from './math.js';
import { Noise } from './noise.js';
import { JOINT as J, NB } from './bearpose.js';

const { abs, min, max, sqrt, hypot, sin, cos } = Math, { smin, smax, sstep, bump, ellipsoid, cone } = S;
const N3 = new Noise(41), LONG = 0.12; // metres of hair that the length attribute counts up to
export const PART = { fur: 0, eye: 1, claw: 2, tooth: 3, tongue: 4 }; // nose, lips and gums are painted on the skin, for a sharp edge

const EYE = [0.070, 0.897, 1.032]; // where it looks out, to one side of the skull

// --- The shape ----------------------------------------------------------------------------------------------------------------
// Fields are written for the right half, in (x, y, f): f is forward. The left is its mirror image.
const leg = (a, b, ra, rb) => (x, y, f) => cone(x, y, f, a, b, ra, rb);
const upperArm = leg([0.18, 0.72, 0.36], J.elbow, 0.155, 0.108), forearm = leg(J.elbow, J.wrist, 0.106, 0.086);
const thigh = leg([0.155, 0.66, -0.48], J.knee, 0.190, 0.122), shin = leg(J.knee, J.ankle, 0.112, 0.080);
const frontLeg = (x, y, f) => smin(upperArm(x, y, f), forearm(x, y, f), 0.05), hindLeg = (x, y, f) => smin(thigh(x, y, f), shin(x, y, f), 0.06);

// Broad and flat, five toes side by side in front.
function paw(x, y, f, cx, cf, wide, long) {
  let d = ellipsoid(x - cx, y - 0.060, f - cf, wide, 0.070, long);
  for (let i = 0; i < 5; i++) { const t = (i - 2) / 2; d = smin(d, ellipsoid(x - cx - t * wide * 0.78, y - 0.042, f - cf - long * (0.86 - 0.20 * t * t), wide * 0.27, 0.040, 0.050), 0.014); }
  return smax(d, 0.004 - y, 0.02);
}
const frontPaw = (x, y, f) => paw(x, y, f, 0.215, 0.425, 0.092, 0.120), hindPaw = (x, y, f) => paw(x, y, f, 0.197, -0.470, 0.086, 0.170);

function trunk(x, y, f) {
  const ax = abs(x);
  let d = ellipsoid(x, y - 0.735, f - 0.16, 0.265, 0.325, 0.44);                    // ribs
  d = smin(d, ellipsoid(x, y - 0.665, f + 0.16, 0.265, 0.285, 0.42), 0.10);          // belly
  d = smin(d, ellipsoid(x, y - 0.735, f + 0.50, 0.225, 0.265, 0.285), 0.10);         // rump
  d = smin(d, ellipsoid(x, y - 0.965, f - 0.30, 0.125, 0.130, 0.230), 0.12);         // the hump over the shoulders
  d = smin(d, ellipsoid(ax - 0.165, y - 0.740, f - 0.35, 0.120, 0.235, 0.165), 0.08); // shoulder
  d = smin(d, cone(x, y, f, [0, 0.845, 0.40], [0, 0.855, 0.80], 0.210, 0.150), 0.09); // neck
  d = smin(d, cone(x, y, f, [0, 0.70, 0.46], [0, 0.765, 0.80], 0.130, 0.090), 0.08);  // throat
  return smin(d, cone(x, y, f, [0, 0.80, -0.76], [0, 0.71, -0.86], 0.048, 0.034), 0.05); // tail
}
function skull(x, y, f) {
  const ax = abs(x);
  let d = ellipsoid(x, y - 0.880, f - 0.900, 0.138, 0.118, 0.150);                     // braincase
  d = smin(d, ellipsoid(ax - 0.092, y - 0.825, f - 0.905, 0.072, 0.085, 0.100), 0.05);  // cheeks
  d = smin(d, ellipsoid(ax - 0.046, y - 0.932, f - 0.988, 0.044, 0.026, 0.044), 0.035); // brow
  d = smin(d, cone(x, y, f, [0, 0.838, 0.99], [0, 0.822, 1.160], 0.088, 0.066), 0.045);  // muzzle
  d = smin(d, ellipsoid(ax - 0.034, y - 0.792, f - 1.130, 0.038, 0.036, 0.070), 0.02);   // lips, which hang over the jaw
  d = smin(d, ellipsoid(x, y - 0.853, f - 1.212, 0.039, 0.029, 0.026), 0.014);            // nose
  d = smax(d, 0.030 - hypot(max(ax - 0.022, 0), max(y - 0.752, 0) * 1.1, max(f - 1.128, 0), max(0.93 - f, 0)), 0.010); // hollow underneath: the mouth
  const ex = ax - J.ear[0] - 0.014, ey = y - 0.998, ef = f - 0.862;                       // ears: round cups
  const ear = smax(ellipsoid(ex, ey, ef, 0.060, 0.062, 0.028), -ellipsoid(ex - 0.004, ey - 0.012, ef - 0.028, 0.039, 0.041, 0.022), 0.012);
  return smin(d, ear, 0.022);
}
const jawShape = (x, y, f) => {
  const ax = abs(x), d = smin(cone(ax, y, f, [0.058, 0.775, 0.90], [0.020, 0.746, 1.138], 0.044, 0.028), cone(x, y, f, [0, 0.752, 0.95], [0, 0.748, 1.146], 0.046, 0.032), 0.03);
  return smax(d, y - 0.7705, 0.010);
};

// Locks of hair in the outline: long along the way the coat lies, narrow across it.
function ragged(x, y, f, len) {
  const limb = sstep(0.62, 0.42, y); let n = 0;
  if (limb < 1) n = N3.n3(x * 17 + 3, y * 13, f * 5.5 + y * 3) * (1 - limb);
  if (limb > 0) n += N3.n3(x * 17 + 31, f * 17, y * 6) * limb;
  return len * (0.16 + 0.55 * n);
}
function body(x, y, z) {
  const f = -z, ax = abs(x); let d = trunk(x, y, f);
  if (y < 0.95) {
    let l = f > 0 ? frontLeg(ax, y, f) : hindLeg(ax, y, f);
    if (y < 0.24) l = smin(l, f > 0 ? frontPaw(ax, y, f) : hindPaw(ax, y, f), 0.03);
    d = smin(d, l, 0.07);
  }
  if (f > 0.55) d = smin(d, skull(x, y, f), 0.05);
  if (abs(d) < 0.09 && f < 0.93 && y > 0.13) d -= ragged(x, y, f, hair(x, y, f));
  return d;
}
const mouth = (x, y, z) => jawShape(x, y, -z);

// How long the hair is, in metres.
function hair(x, y, f) {
  const ax = abs(x);
  if (f > 0.70) { const m = sstep(0.86, 1.10, f); let l = 0.042 * (1 - m) + 0.007 * m; if (y > 0.93) l *= 0.55; return 0.003 + (l - 0.003) * sstep(0.018, 0.075, hypot(ax - EYE[0], (y - EYE[1]) * 1.2, f - EYE[2])) + 0.03 * bump(f, 0.70, 0.12); }
  let l = 0.062 + 0.018 * bump(f, 0.32, 0.35) * sstep(0.8, 1.0, y) + 0.018 * sstep(0.62, 0.45, y) * sstep(0.2, 0.1, ax) + 0.012 * bump(f, 0.62, 0.2);
  const low = sstep(0.62, 0.16, y); l += (0.030 - l) * low * sstep(0.08, 0.14, ax); l += (0.010 - l) * sstep(0.17, 0.07, y);
  return l;
}
// Which way it lies: back along the body, down the flanks and the legs, off the nose in all directions.
function lie(x, y, f, out) {
  const ax = abs(x), s = x < 0 ? -1 : 1, limb = sstep(0.62, 0.42, y) * sstep(0.05, 0.12, ax), flank = sstep(0.02, 0.20, ax);
  let tx = s * 0.10 * flank, ty = -0.62 * flank - 0.10, tf = -1;
  tx *= 1 - limb; ty += (-1 - ty) * limb; tf += (-0.28 - tf) * limb;
  if (f > 0.84) { const e = y > 0.94 && ax > 0.06 ? 1 : 0; tx = s * 0.35 * flank + s * 0.2 * e; ty = (y - 0.84) * 1.8 + 0.9 * e; tf = -1 + 0.7 * e; }
  out[0] = tx; out[1] = ty; out[2] = -tf; return out;
}
// Darker legs and face, paler muzzle: 0.5 is the coat's own colour.
function tone(x, y, f) {
  let t = 0.5 - 0.30 * sstep(0.62, 0.30, y) + 0.16 * bump(f, 0.28, 0.42) * sstep(0.72, 1.0, y) + 0.05 * bump(f, -0.45, 0.4) * sstep(0.7, 0.95, y);
  if (f > 0.80) t += (f > 1.0 ? 0.34 : 0.34 * sstep(0.92, 1.03, f)) - 0.08 * (1 - sstep(0.92, 1.03, f));
  return sat(t);
}

// --- What moves with what ---------------------------------------------------------------------------------------------------
const acc = new Float32Array(NB), hit = [];
const put = (b, w) => { if (w > 0.004) { if (!acc[b]) hit.push(b); acc[b] += w; } };
const SP = [-0.52, -0.22, 0.16, 0.50, 0.82].map((f, i) => [f, [0.16, 0.16, 0.15, 0.10][i]]); // links of the spine, and how gently each hands over to the next
function weigh(x, y, z) {
  const f = -z, ax = abs(x), right = x > 0 ? 3 : 0, front = f > -0.05;
  // How far down a leg: its own field against the trunk's.
  let limb = 0;
  if (y < 0.98 && f < 0.72) {
    const dl = front ? min(frontLeg(ax, y, f), frontPaw(ax, y, f)) : min(hindLeg(ax, y, f), hindPaw(ax, y, f));
    limb = sstep(-0.055, 0.075, trunk(x, y, f) - dl) * sstep(0.95, 0.60, y);
    if (y < 0.40 && trunk(x, y, f) > 0.05) limb = 1;
  }
  const keep = 1 - limb;
  if (keep > 0) { let left = keep; for (let i = 4; i > 0; i--) { const [c, w] = SP[i], k = sstep(c - (SP[i - 1][1] || 0.1), c + 0.04, f) * left; put(i, k); left -= k; } put(0, left); }
  if (limb > 0) {
    const b = (front ? 8 : 14) + right, mid = front ? J.elbow : J.knee, end = front ? J.wrist : J.ankle, soft = front ? 0.075 : 0.09;
    // Along the leg, measured where its two bones meet and at the ankle.
    const q = front ? y - mid[1] + (f - mid[2]) * 0.10 : (y - mid[1]) * 0.93 + (f - mid[2]) * 0.18, lower = sstep(soft, -soft, q);
    const p = front ? sstep(0.165, 0.085, y - max(0, f - end[2]) * 0.25) : sstep(0.17, 0.075, y - max(0, f - end[2]) * 0.55);
    put(b, limb * (1 - lower)); put(b + 1, limb * lower * (1 - p)); put(b + 2, limb * lower * p);
  }
}
const onto = (b) => () => put(b, 1);
function weighHead(x, y, z) { // the ears stand on the head
  if (y > 0.945 && abs(x) > 0.055 && -z < 0.93 && -z > 0.80) { const e = sstep(0.945, 0.985, y); put(x < 0 ? 6 : 7, e); put(4, 1 - e); } else weigh(x, y, z);
}

// --- Building ------------------------------------------------------------------------------------------------------------------
class Builder {
  constructor(verts, tris) {
    this.pos = new Float32Array(verts * 3); this.nrm = new Int16Array(verts * 4); this.dir = new Int16Array(verts * 4);
    this.info = new Uint8Array(verts * 4); this.bone = new Uint8Array(verts * 4); this.wt = new Uint8Array(verts * 4); this.idx = new Uint16Array(tris * 3); this.n = 0; this.i = 0;
  }
  // d: which way the hair lies. info: part, length of hair, open sky, tone
  vertex(x, y, z, nx, ny, nz, part, w, d = null, len = 0, sky = 1, shade = 0.5) {
    const i = this.n++, o = i * 4; this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nrm[o] = nx * 32767; this.nrm[o + 1] = ny * 32767; this.nrm[o + 2] = nz * 32767; if (d) for (let k = 0; k < 3; k++) this.dir[o + k] = d[k] * 32767;
    this.info[o] = part; this.info[o + 1] = min(1, len / LONG) * 255; this.info[o + 2] = sat(sky) * 255; this.info[o + 3] = sat(shade) * 255;
    w(x, y, z); if (hit.length > 1) hit.sort((a, b) => acc[b] - acc[a]);
    const m = min(4, hit.length); let sum = 0, left = 255; for (let k = 0; k < m; k++) sum += acc[hit[k]];
    for (let k = 0; k < m; k++) { const q = k === m - 1 ? left : min(left, Math.round((acc[hit[k]] / sum) * 255)); left -= q; this.bone[o + k] = hit[k]; this.wt[o + k] = q; }
    for (const h of hit) acc[h] = 0; hit.length = 0;
    return i;
  }
  tri(a, b, c) { const { idx } = this; idx[this.i++] = a; idx[this.i++] = b; idx[this.i++] = c; }
  // Half a field and its mirror image: the seam down the middle is shared.
  field(m, part, w, free) {
    const { pos, nrm, idx } = m, id = new Int32Array(pos.length / 3).fill(-1), d = [0, 0, 0];
    for (const v of idx) if (id[v] < 0) {
      const o = v * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2], nx = nrm[o], ny = nrm[o + 1], nz = nrm[o + 2]; let sky = 1;
      for (const h of [0.05, 0.14, 0.30]) { const q = free(x + nx * h, y + ny * h, z + nz * h) / h; sky *= 0.45 + 0.55 * sat(q); }
      sky *= 0.72 + 0.28 * sat(0.5 + 0.5 * ny + 0.3); // the belly sees snow, which is bright, but not much sky
      if (part !== PART.fur) { id[v] = this.vertex(x, y, z, nx, ny, nz, part, w, null, 0, sky); continue; }
      lie(x, y, -z, d); const k = d[0] * nx + d[1] * ny + d[2] * nz, tx = d[0] - nx * k, ty = d[1] - ny * k, tz = d[2] - nz * k, l = 1 / (hypot(tx, ty, tz) || 1); d[0] = tx * l; d[1] = ty * l; d[2] = tz * l;
      const f = -z, bare = (f > 1.19 && y > 0.815) || (f > 0.93 && y < 0.80 && y > 0.74 && abs(x) < 0.056 && trunk(x, y, f) > 0.02);
      id[v] = this.vertex(x, y, z, nx, ny, nz, part, w, d, bare ? 0 : hair(x, y, f), bare ? max(sky, 0.5) : sky, tone(x, y, f));
    }
    for (let i = 0; i < idx.length; i += 3) this.tri(id[idx[i]], id[idx[i + 1]], id[idx[i + 2]]);
  }
  ball(c, r, part, w, n = 8) {
    const base = this.n, m = n * 2;
    for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) { const a = (i / n) * Math.PI, b = (j / m) * Math.PI * 2, nx = sin(a) * cos(b), ny = cos(a), nz = sin(a) * sin(b); this.vertex(c[0] + nx * r[0], c[1] + ny * r[1], c[2] + nz * r[2], nx, ny, nz, part, w); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * m + j, b = base + i * m + ((j + 1) % m), c2 = a + m, d = b + m; if (i) this.tri(a, b, c2); if (i < n - 1) this.tri(b, d, c2); }
  }
  // A curved spike along the points of P, as thick as R says at each.
  spike(P, R, part, w, sides = 5) {
    const base = this.n, n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = 1 / hypot(...t), tx = t[0] * l, ty = t[1] * l, tz = t[2] * l;
      let ux = tz, uz = -tx, uy = 0, ul = hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; } ux /= ul; uz /= ul; const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;
      for (let j = 0; j < sides; j++) { const q = (j / sides) * Math.PI * 2, c = cos(q), s = sin(q), nx = ux * c + vx * s, ny = vy * s, nz = uz * c + vz * s; this.vertex(P[i][0] + nx * R[i], P[i][1] + ny * R[i], P[i][2] + nz * R[i], nx, ny, nz, part, w, null, 0, 1, i / (n - 1)); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = base + i * sides + j, b = base + i * sides + ((j + 1) % sides); this.tri(a, b, a + sides); this.tri(b, b + sides, a + sides); }
  }
}

function details(b, fine) {
  const g = [0, 0, 0, 1];
  for (const s of [-1, 1]) {
    // The eye sits in the skin, wherever that turned out to be.
    let e = [EYE[0] * s, EYE[1], -EYE[2]]; for (let k = 0; k < 4; k++) { const d = S.gradient(body, ...e, 0.004, g); e = [e[0] - g[0] * d, e[1] - g[1] * d, e[2] - g[2] * d]; }
    b.ball([e[0] - g[0] * 0.007, e[1] - g[1] * 0.007, e[2] - g[2] * 0.007], [0.0165, 0.0165, 0.0165], PART.eye, onto(4), fine ? 7 : 4);
    for (const [cx, cf, wide, long, bone, size] of [[0.215, 0.425, 0.092, 0.120, 10, 1], [0.197, -0.470, 0.086, 0.170, 16, 0.6]]) for (let i = 0; i < 5; i++) {
      const t = (i - 2) / 2, x = (cx + t * wide * 0.78) * s, f = cf + long * (0.86 - 0.20 * t * t) + 0.030, L = 0.072 * size;
      b.spike([[x, 0.052, -f], [x, 0.054, -(f + L * 0.45)], [x, 0.034, -(f + L * 0.85)], [x, 0.012, -(f + L)]], [0.0125, 0.0105, 0.0065, 0.0008], PART.claw, onto(bone + (s > 0 ? 3 : 0)), fine ? 5 : 3);
    }
    // Four big teeth, and a row of small ones to go with them.
    b.spike([[0.030 * s, 0.790, -1.150], [0.031 * s, 0.762, -1.156], [0.030 * s, 0.736, -1.152]], [0.0085, 0.0065, 0.0008], PART.tooth, onto(4), fine ? 5 : 3);
    b.spike([[0.024 * s, 0.760, -1.122], [0.025 * s, 0.782, -1.128], [0.024 * s, 0.798, -1.126]], [0.0075, 0.0055, 0.0008], PART.tooth, onto(5), fine ? 5 : 3);
    if (fine) for (let i = 0; i < 3; i++) { b.spike([[(0.007 + i * 0.008) * s, 0.786, -1.168 + i * 0.004], [(0.007 + i * 0.008) * s, 0.764, -1.170 + i * 0.004]], [0.0042, 0.0025], PART.tooth, onto(4), 4); b.spike([[(0.036 + i * 0.004) * s, 0.786, -1.09 + i * 0.03], [(0.036 + i * 0.004) * s, 0.766, -1.09 + i * 0.03]], [0.0075, 0.002], PART.tooth, onto(4), 4); }
  }
  b.ball([0, 0.768, -1.045], [0.025, 0.010, 0.085], PART.tongue, onto(5), fine ? 7 : 5);
}

// Three sizes of mesh: how fine the grid is, how much is smoothed away, and how long an edge may get.
const MAKE = { high: [0.0245, 0.0078, 0.095], medium: [0.028, 0.0085, 0.105], low: [0.035, 0.0135, 0.15], far: [0, 0.034, 0.30] };
const mesh = (f, lo, hi, cell) => S.surfaceNets(f, lo, hi, cell);
// kinds: what is wanted, the closest first; 'far' is thinned out from that.
export function makeBody(kinds) {
  const cell = MAKE[kinds[0]][0], all = mesh(body, [-0.42, -0.03, -1.30], [0.42, 1.20, 0.98], cell), jaw = mesh(mouth, [-0.13, 0.66, -1.20], [0.13, 0.86, -0.80], min(cell * 0.62, 0.019));
  const inside = (x, y, z) => min(mouth(x, y, z), body(x, y, z));
  return kinds.map((kind) => {
    const [, tol, edge] = MAKE[kind], far = kind === 'far', b = new Builder(16000, 32000);
    b.field(S.simplify(all, tol, edge, far ? 9 : 5), PART.fur, weighHead, body); b.field(S.simplify(jaw, tol * 0.4, edge * 0.5), PART.fur, onto(5), inside);
    if (!far) details(b, kind !== 'low'); else for (const s of [-1, 1]) b.ball([EYE[0] * s, EYE[1], -EYE[2] - 0.004], [0.017, 0.017, 0.017], PART.eye, onto(4), 3);
    return b;
  });
}

// --- The coat -------------------------------------------------------------------------------------------------------------------
// One square of hide seen from above, 26 cm across, that repeats: r how far each hair stands out from its middle outwards, as a cone,
// g which hair, b which lock it belongs to and how full that is.
const HIDE = 256, WIDE = 0.26;
function hide() {
  const px = new Uint8Array(HIDE * HIDE * 4), r = rng(77), wrap = (d, n) => d - n * Math.round(d / n);
  const seeds = (n) => Float32Array.from({ length: n * n * 3 }, (_, i) => (i % 3 === 2 ? r() : ((i % 3 ? ((i / 3 | 0) / n | 0) : (i / 3 | 0) % n) + 0.12 + 0.76 * r()) * HIDE / n));
  const near = (S0, n, x, y, out) => {
    const c = HIDE / n, cx = Math.floor(x / c), cy = Math.floor(y / c); let best = 1e9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (((cy + j + n) % n) * n + ((cx + i + n) % n)) * 3, dx = wrap(S0[k] - x, HIDE), dy = wrap(S0[k + 1] - y, HIDE), d = dx * dx + dy * dy; if (d < best) { best = d; id = k; } }
    out[0] = sqrt(best) / c; out[1] = S0[id + 2]; return out;
  };
  const HAIRS = 58, LOCKS = 9, A = seeds(HAIRS), B = seeds(LOCKS), a = [0, 0], b = [0, 0];
  for (let y = 0; y < HIDE; y++) for (let x = 0; x < HIDE; x++) {
    near(A, HAIRS, x, y, a); near(B, LOCKS, x, y, b); const o = (y * HIDE + x) * 4, lock = max(0, 1 - b[0] * 1.05);
    px[o] = 255 * max(0, 1 - a[0] * 1.15) * (0.62 + 0.38 * a[1]) * (0.70 + 0.30 * lock); px[o + 1] = 255 * a[1]; px[o + 2] = 255 * lock; px[o + 3] = 255 * b[1];
  }
  return px;
}

const VS = FRAME_GLSL + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aDir; layout(location=3) in uvec4 aBone; layout(location=4) in vec4 aWt; layout(location=5) in uvec4 aInfo;
uniform vec4 uBones[${NB * 3}]; uniform vec3 uOrg; uniform vec4 uFur; // layers, how far the hair is drawn out 0..1, how much of it the skin itself takes up, size of the animal
uniform vec3 uFlow; // which way the air and the running drag it
#ifdef SHADOW
uniform mat4 uVP;
#else
out vec3 vQ, vN, vT, vB, vNB, vTB; out vec4 vX; flat out int vPart;
#endif
void main(){
  ivec4 b = ivec4(aBone)*3;
  vec4 r0 = uBones[b.x]*aWt.x + uBones[b.y]*aWt.y + uBones[b.z]*aWt.z + uBones[b.w]*aWt.w;
  vec4 r1 = uBones[b.x+1]*aWt.x + uBones[b.y+1]*aWt.y + uBones[b.z+1]*aWt.z + uBones[b.w+1]*aWt.w;
  vec4 r2 = uBones[b.x+2]*aWt.x + uBones[b.y+2]*aWt.y + uBones[b.z+2]*aWt.z + uBones[b.w+2]*aWt.w;
  float len = float(aInfo.y)*${(LONG / 255).toFixed(7)}, h = 0.0;
#ifdef SHELL
  h = float(gl_InstanceID+1)/uFur.x;
#endif
  float out0 = len*(uFur.z + (1.0-uFur.z)*h*uFur.y);
  vec3 p = aPos + aNrm*out0*(1.0-0.35*h) + aDir*len*h*h*0.85*uFur.y;
  vec3 w = vec3(dot(r0,vec4(p,1.0)), dot(r1,vec4(p,1.0)), dot(r2,vec4(p,1.0))) + uFlow*len*h*h*uFur.y;
#ifdef SHADOW
  gl_Position = uVP*vec4(w+uOrg,1.0);
#else
  vQ = w; vN = vec3(dot(r0.xyz,aNrm), dot(r1.xyz,aNrm), dot(r2.xyz,aNrm)); vT = vec3(dot(r0.xyz,aDir), dot(r1.xyz,aDir), dot(r2.xyz,aDir));
  vB = aPos; vNB = aNrm; vTB = aDir; vPart = int(aInfo.x); vX = vec4(len, float(aInfo.z)/255.0, float(aInfo.w)/255.0, h);
  gl_Position = uViewProj*vec4(w+uOrg,1.0);
#endif
}`;

const FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vQ, vN, vT, vB, vNB, vTB; in vec4 vX; flat in int vPart; out vec4 o; // vQ is measured from the bear: world coordinates are too coarse to differentiate
uniform vec3 uCoat[4], uOrg; uniform vec4 uFur, uLook; uniform sampler2D uHide; // uCoat: at the skin, along the hair, at the tips, muzzle. uLook: snow lying on it, how far the mouth is open, motion blur, white chest
float pw;
vec4 pelt(vec3 p, vec3 b, float k, float less){ // seen square on from whichever side faces most; the join is lost among the hairs
  vec3 a = abs(b); vec2 uv = a.x > a.y && a.x > a.z ? p.zy+0.37 : a.y > a.z ? p.xz+0.11 : p.xy;
  return textureLod(uHide,uv*k*${(1 / WIDE).toFixed(4)},max(log2(max(pw*k*${(HIDE / WIDE).toFixed(1)},1.0))-less,0.0));
}
float ggx(float nh, float a2){ float d = nh*nh*(a2-1.0)+1.0; return a2/(d*d); }
void main(){
  vec3 px = dFdx(vQ), py = dFdy(vQ), wp = vQ+uOrg, v = normalize(uCam.xyz-wp), g = normalize(vN), P = vB, B = normalize(vNB), l = uSunDir.xyz, sun = uSunCol.rgb;
  pw = max(0.5*(length(dFdx(vB))+length(dFdy(vB))),1.0e-5); if (!gl_FrontFacing) g = -g;
  float h = vX.w, len = vX.x, f = -P.z, ax = abs(P.x), sky = vX.y;
#ifdef SHELL
  if (len < 0.004) discard;
  vec4 c = pelt(P,B,1.0,0.6); float grow = c.r*1.25; if (grow < h*0.92+0.05) discard;
#else
  if (vPart != ${PART.fur}) {
    vec3 a, n = g; float rough = 0.35, spec = 0.05, u = vX.z;
    if (vPart == ${PART.eye}) { a = vec3(0.030,0.014,0.006); rough = 0.10; }
    else if (vPart == ${PART.claw}) a = mix(vec3(0.060,0.045,0.035),mix(vec3(0.42,0.36,0.28),uCoat[2]*2.0,0.4),0.25+0.6*u);
    else if (vPart == ${PART.tooth}) a = mix(vec3(0.62,0.52,0.36),vec3(0.80,0.76,0.66),u);
    else { a = vec3(0.34,0.10,0.10)*(0.12+0.88*uLook.y); rough = 0.4; }
    float sh = sunShadow(wp,g), ndl = max(dot(n,l),0.0), nv = max(dot(n,v),0.05), fr = 0.04+0.96*pow(1.0-nv,5.0); vec3 hv = normalize(l+v), r = reflect(-v,n);
    vec3 col = a*(sun*ndl*sh+ambient(n)*0.9+lampLight(wp,n)) + skyReflect(r)*fr*(vPart == ${PART.eye} ? 1.0 : 0.35) + sun*sh*step(0.0,dot(n,l))*ggx(max(dot(n,hv),0.0),rough*rough*rough*rough)*spec*0.25;
    if (vPart == ${PART.eye}) col += (ambient(vec3(0.0,1.0,0.0))*0.35)*smoothstep(0.965,0.985,dot(n,normalize(v+vec3(0.0,0.75,0.0)))); // the sky, small, in the eye
    o = finish(col,uLook.z); return;
  }
#endif
  // The hair on it: streaks are the same hide smeared along the way the hair lies.
  vec3 T = vTB; vec4 big = pelt(P,B,0.31,0.0);
  float s, hair;
#ifdef SHELL
  float up = mix(h,0.5,EVEN); hair = mix(c.g,0.5,EVEN); s = 0.25+0.75*up;
#else
  s = 0.0; vec4 q; const int M = TAPS;
  for (int i=0;i<M;i++) { q = pelt(P+T*(float(i)-float(M-1)*0.5)*0.0135*min(1.0,len*25.0),B,0.8,0.3); s += q.r; } s /= float(M); hair = q.g;
  s = mix(0.55,smoothstep(0.12,0.62,s),smoothstep(0.003,0.03,len)*0.65+0.35);
  s = mix(s,0.62,EVEN*min(uFur.y*4.0,1.0)*smoothstep(0.004,0.022,len));
#endif
  float t = vX.z-0.5, lockT = big.b*0.6+big.a*0.25;
  vec3 a = mix(uCoat[0],uCoat[1],smoothstep(0.0,0.55,s)); a = mix(a,uCoat[2],smoothstep(0.45,1.0,s)*(0.55+0.45*lockT)); a *= 0.80+0.40*hair*0.6+0.30*lockT;
  a *= t < 0.0 ? 1.0+t*1.5 : 1.0+t*1.1; a = mix(a,uCoat[3]*(0.75+0.4*s),smoothstep(0.97,1.11,f+0.10*(hair-0.5))*(1.0-0.55*smoothstep(0.86,0.90,P.y)));
  a = mix(a,uCoat[3]*1.1,uLook.w*smoothstep(0.075,0.0,abs(P.y-0.62-ax*0.9)-0.035)*smoothstep(0.42,0.5,f)*smoothstep(0.17,0.10,ax)); // some have a pale crescent on the chest
  float rough = 0.55, bare = 0.0, relief = (s-0.5)*len*0.16; vec3 gloss = vec3(0.0);
#ifndef SHELL
  a *= 1.0-mix(0.30,0.58-0.24*EVEN,uFur.y)*smoothstep(0.004,0.022,len); // between real hairs you look down at the skin
  // Skin where there is no hair: nose, lips, the inside of the mouth, the rims of the eyes and the cups of the ears.
  float w = max(pw,0.0012), nose = smoothstep(-w,w,0.030-length(vec3(max(ax-0.014,0.0),(P.y-0.853)*1.15,max(1.196-f,0.0)*1.6)))*smoothstep(1.186,1.186+2.0*w,f);
  float in1 = 0.0345-length(vec3(max(ax-0.022,0.0),max(P.y-0.752,0.0)*1.1,max(f-1.128,0.0))), gum = smoothstep(-0.001,0.003,in1)*step(0.93,f)*step(P.y,0.82);
  if (P.y > 0.764 && B.y > 0.7 && f > 0.9 && P.y < 0.78 && ax < 0.06) gum = 1.0; // the floor of the mouth
  float nostril = smoothstep(0.011,0.006,length(vec2(ax-0.017,P.y-0.850)))*step(1.19,f); nostril = max(nostril,smoothstep(0.004,0.0015,ax)*step(P.y,0.845)*nose);
  float eye = smoothstep(0.034,0.020,length(vec3((ax-${EYE[0].toFixed(4)})*0.8,P.y-${EYE[1].toFixed(4)},f-${EYE[2].toFixed(4)})));
  float lip = smoothstep(0.010,0.0,abs(in1+0.004))*step(0.95,f)*step(P.y,0.80);
  a = mix(a,a*0.18,max(eye,lip*0.75)); bare = max(nose,max(gum,eye*0.6)); a = mix(a,mix(vec3(0.020,0.014,0.014),vec3(0.24,0.070,0.070)*(0.4+0.6*smoothstep(0.93,1.08,f)),(0.08+0.92*uLook.y)*smoothstep(0.004,0.012,in1)),gum); a = mix(a,mix(vec3(0.030,0.024,0.024),vec3(0.004),nostril),nose);
  relief *= 1.0-bare; relief += nose*(0.0009*big.g-0.004*nostril); rough = mix(rough,0.36,max(nose,gum)); if (len < 0.02) relief *= 0.5;
#endif
  // Snow that has settled on the back, held by the tips of the hair.
  float lies = smoothstep(0.42,0.92,g.y)*(1.0-bare); vec4 drift = pelt(P,B,0.17,0.0);
  float snow = uLook.x*lies*(1.0-0.85*smoothstep(0.84,0.97,f))*smoothstep(0.30,0.62,0.45*drift.b+0.35*big.b+0.35*hair+0.25*lies*uLook.x+0.20*h-0.06);
  a = mix(a,vec3(0.84,0.88,0.94),snow*0.92);

  vec3 n = g;
#ifndef SHELL
  vec3 r1 = cross(py,g), r2 = cross(g,px); float det = dot(px,r1); vec3 bend = sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2); float lim = abs(det)*0.9/max(length(bend),1.0e-12); n = normalize(abs(det)*g-bend*min(1.0,lim));
#endif
  vec3 tw = normalize(vT+g*0.35+1.0e-4), hv = normalize(l+v); float ndl = dot(n,l), nv = max(dot(n,v),0.04), tl = dot(tw,l), th = dot(tw,hv);
  float shade = dot(g,l) > -0.4 ? sunShadow(wp+g*len*1.4*EVEN,g) : 0.0, deep = mix(0.50+0.50*s,1.0,snow); // deep in the coat it is dark
#ifdef SHELL
  deep = mix(0.30+0.70*up,1.0,snow);
#endif
  float dif = clamp((ndl+0.22)/1.22,0.0,1.0); dif *= mix(1.0,sqrt(max(1.0-tl*tl,0.0)),0.45*(1.0-bare));
  vec3 c0 = a*(sun*dif*shade*deep+ambient(n)*1.5*sky*(0.35+0.65*deep)); // more than its share: snow all round lights a bear in the shade from every side
  // Hair shines across its length, and glows at the edge when the sun is behind it.
  float shine = pow(sqrt(max(1.0-th*th,0.0)),28.0)*smoothstep(-0.1,0.4,ndl)*(1.0-bare); c0 += sun*shade*shine*(uCoat[2]*0.30+0.012)*(0.4+0.6*s)*(1.0-snow);
  c0 += ambient(g)*pow(1.0-nv,3.0)*(a*1.4+0.04)*sky*(0.3+0.7*s);
  float against = clamp(dot(-v,l),0.0,1.0); against *= against; float rim = against*pow(1.0-nv,2.6)*(1.0-bare); if (rim > 0.004) c0 += sun*rim*(uCoat[2]*1.5+0.05+0.5*snow)*(0.35+0.65*max(h,s))*sunShadow(wp+l*0.35+g*0.05,l)*1.5;
  if (bare > 0.0) c0 += bare*(sun*shade*max(ndl,0.0)*ggx(max(dot(n,hv),0.0),rough*rough*rough*rough)*0.011+skyReflect(reflect(-v,n))*(0.03+0.5*pow(1.0-nv,5.0))*0.6);
  c0 += a*lampLight(wp,n)*0.8;
  o = finish(c0,uLook.z);
}`;

const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
// Coats: at the skin, along the hair, at the tips, on the muzzle.
export const COATS = {
  brown: ['#1a120d', '#3f2c1f', '#77604a', '#7c664f'], dark: ['#15100c', '#34251b', '#62503f', '#735b46'], honey: ['#251a11', '#61492f', '#a88c68', '#a08863'],
  black: ['#090909', '#171616', '#35312f', '#77603f'], cinnamon: ['#20130c', '#573420', '#94694a', '#937455'],
};
export const coat = (name) => Float32Array.from(COATS[name].flatMap(linear));

// With few coats the tips stand alone: bright dots, with dark holes between them. So medium keeps the coats closer to one colour,
// and looks up its shade above the hair: the shadow map has the hair in it, so the skin lies in its shadow (EVEN in the shader).
const LAYERS = { high: 11, medium: 5, low: 0 }, SHAGGY = { high: 24, medium: 13, low: 0 }; // coats of hair, and up to how many metres away
const NEAR_BODY = { high: 42, medium: 34, low: 20 };

export class BearBody {
  constructor({ quality = 'high' } = {}) {
    this.quality = quality; const fs = FS.replace('TAPS', quality === 'low' ? '3' : '5').replaceAll('EVEN', quality === 'medium' ? '0.7' : '0.0');
    this.main = new Program('bear', VS, fs); this.shadow = new Program('bear-shadow', VS, SHADOW_FS, { SHADOW: 1 });
    this.fur = LAYERS[quality] ? new Program('bear-fur', VS, fs, { SHELL: 1, SHADOW_FAST: 1 }) : null;
    this.uF = new Float32Array(4); this.U = { uBones: null, uOrg: null, uCoat: null, uFur: this.uF, uLook: null, uFlow: null, uHide: null };
  }
  async build(tick) {
    const up = (b) => {
      const u8 = { size: 4, int: true }, n = b.n;
      return new Mesh({ attrs: [
        { loc: 0, size: 3, data: b.pos.subarray(0, n * 3) }, { loc: 1, size: 3, type: gl.SHORT, norm: true, stride: 8, data: b.nrm.subarray(0, n * 4) }, { loc: 2, size: 3, type: gl.SHORT, norm: true, stride: 8, data: b.dir.subarray(0, n * 4) },
        { loc: 3, ...u8, data: b.bone.subarray(0, n * 4) }, { loc: 4, size: 4, type: gl.UNSIGNED_BYTE, norm: true, data: b.wt.subarray(0, n * 4) }, { loc: 5, ...u8, data: b.info.subarray(0, n * 4) },
      ], index: b.idx.subarray(0, b.i) });
    };
    const [near, far] = makeBody([this.quality, 'far']); if (tick) await tick(0.8);
    this.near = up(near); this.far = up(far); this.tris = [near.i / 3, far.i / 3];
    this.U.uHide = new Tex({ w: HIDE, h: HIDE, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: hide(), wrap: gl.REPEAT, mips: true });
    if (tick) await tick(1);
  }
  // b: { pose, coat, look: Float32Array(4), flow: [x, y, z], away: metres to the lens }
  draw(pass, b) {
    if (!this.near) return;
    const { uF, U, quality } = this, main = pass === 'main', k = main ? sat((SHAGGY[quality] - b.away) / (SHAGGY[quality] * 0.4 + 0.01)) : 0, mesh = b.away < NEAR_BODY[quality] && !(pass.shadow === 2) ? this.near : this.far;
    const layers = k > 0 ? max(3, Math.round(LAYERS[quality] * (0.45 + 0.55 * k) * sat(1.35 - b.away / SHAGGY[quality]))) : 0;
    uF[0] = layers || 1; uF[1] = k; uF[2] = 0.55 - 0.43 * k; uF[3] = b.pose.size; U.uBones = b.pose.m; U.uOrg = b.pose.origin; U.uCoat = b.coat; U.uLook = b.look; U.uFlow = b.flow;
    if (!main) { this.shadow.use().set({ uVP: pass.viewProj }).set(U); mesh.draw(); return; }
    gl.disable(gl.CULL_FACE); this.main.use().set(shared()).set(U); mesh.draw(); gl.enable(gl.CULL_FACE);
    if (layers) { this.fur.use().set(shared()).set(U); mesh.draw(layers); }
  }
}
