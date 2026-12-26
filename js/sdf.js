// Signed distance fields and the mesher that turns them into triangles.
// A field is just f(x, y, z) -> metres, negative inside.
import { norm, sub, cross, dist, reject } from './math.js';
import { Noise } from './noise.js';
import { JOINT as J, HAND } from './pose.js';

const { abs, sqrt, min, max, ceil } = Math;

// ---- shaping ----------------------------------------------------------------
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
export const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const bump = (x, c, w) => { const t = (x - c) / w; return t * t >= 1 ? 0 : (1 - t * t) * (1 - t * t); };

export function ellipsoid(x, y, z, a, b, c) {
  const k0 = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);
  const k1 = sqrt((x / (a * a)) ** 2 + (y / (b * b)) ** 2 + (z / (c * c)) ** 2);
  return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
}
export function box(x, y, z, a, b, c, r = 0) {
  const qx = abs(x) - a + r, qy = abs(y) - b + r, qz = abs(z) - c + r;
  const ox = max(qx, 0), oy = max(qy, 0), oz = max(qz, 0);
  return sqrt(ox * ox + oy * oy + oz * oz) + min(max(qx, qy, qz), 0) - r;
}
// Tapered capsule from a (radius ra) to b (radius rb).
export function cone(x, y, z, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  let h = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
  h = h < 0 ? 0 : h > 1 ? 1 : h;
  const dx = px - bx * h, dy = py - by * h, dz = pz - bz * h;
  return sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * h;
}

// Smooth curve through [x, value] keys (monotone cubic, so silhouettes never overshoot), tabulated for speed.
export function curve(keys, n = 256) {
  const m = keys.length, x0 = keys[0][0], x1 = keys[m - 1][0];
  const s = [], tan = [];
  for (let i = 0; i < m - 1; i++) s.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  for (let i = 0; i < m; i++) {
    const a = s[max(i - 1, 0)], b = s[min(i, m - 2)];
    tan.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  }
  const T = new Float32Array(n + 2);
  for (let i = 0, k = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    while (k < m - 2 && x > keys[k + 1][0]) k++;
    const w = keys[k + 1][0] - keys[k][0], t = (x - keys[k][0]) / w, t2 = t * t, t3 = t2 * t;
    T[i] = (2 * t3 - 3 * t2 + 1) * keys[k][1] + (t3 - 2 * t2 + t) * w * tan[k] + (3 * t2 - 2 * t3) * keys[k + 1][1] + (t3 - t2) * w * tan[k + 1];
  }
  T[n + 1] = T[n];
  const sc = n / (x1 - x0);
  return (x) => { let t = (x - x0) * sc; t = t < 0 ? 0 : t > n ? n : t; const i = t | 0; return T[i] + (T[i + 1] - T[i]) * (t - i); };
}

// Unit gradient by four taps on a tetrahedron. Returns the mean of the taps, which is the distance itself.
const G = [0, 0, 0];
export function gradient(f, x, y, z, e, out = G) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  const gx = a - b - c + d, gy = c + d - a - b, gz = b + d - a - c;
  const l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
  out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
  out[3] = l / (4 * e); // slope, 1 for a true distance field
  return (a + b + c + d) * 0.25;
}

// ---- surface nets --------------------------------------------------------------
// One vertex per cell that the surface crosses, one quad per crossed edge. The box is walked in blocks of
// 4^3 cells and a block is only sampled when the distance at its centre says the surface may be near.
const BLOCK = 4;

export function surfaceNets(f, lo, hi, h, slack = 1.3) {
  const bx = ceil((hi[0] - lo[0]) / (h * BLOCK)), by = ceil((hi[1] - lo[1]) / (h * BLOCK)), bz = ceil((hi[2] - lo[2]) / (h * BLOCK));
  const nx = bx * BLOCK + 1, ny = by * BLOCK + 1, nz = bz * BLOCK + 1;
  const sy = nx, sz = nx * ny;
  const F = new Float32Array(nx * ny * nz).fill(NaN);
  const id = new Int32Array(nx * ny * nz).fill(-1);
  const half = h * BLOCK * 0.5, reach = half * 1.7321 * slack + h * 0.5;
  const pos = [], nrm = [], cells = [];

  for (let c = 0; c < bz; c++) for (let b = 0; b < by; b++) for (let a = 0; a < bx; a++) {
    const cx = lo[0] + (a * 2 + 1) * half, cy = lo[1] + (b * 2 + 1) * half, cz = lo[2] + (c * 2 + 1) * half;
    if (abs(f(cx, cy, cz)) > reach) continue;
    const i0 = a * BLOCK, j0 = b * BLOCK, k0 = c * BLOCK;
    for (let k = k0; k <= k0 + BLOCK; k++) for (let j = j0; j <= j0 + BLOCK; j++) for (let o = i0 + j * sy + k * sz, end = o + BLOCK; o <= end; o++) {
      if (F[o] === F[o]) continue;
      const d = F[o] = f(lo[0] + (o - end + i0 + BLOCK) * h, lo[1] + j * h, lo[2] + k * h);
      // Far from the surface only the sign matters, and it cannot change for this many samples.
      for (let n = ((abs(d) / (slack * h)) | 0) - 1; n > 0 && o < end; n--) if (F[++o] !== F[o]) F[o] = d;
    }
    for (let k = k0; k < k0 + BLOCK; k++) for (let j = j0; j < j0 + BLOCK; j++) for (let i = i0; i < i0 + BLOCK; i++) {
      const o = i + j * sy + k * sz;
      const v0 = F[o], v1 = F[o + 1], v2 = F[o + sy], v3 = F[o + sy + 1];
      const v4 = F[o + sz], v5 = F[o + sz + 1], v6 = F[o + sz + sy], v7 = F[o + sz + sy + 1];
      const inside = (v0 < 0) + (v1 < 0) + (v2 < 0) + (v3 < 0) + (v4 < 0) + (v5 < 0) + (v6 < 0) + (v7 < 0);
      if (inside === 0 || inside === 8) continue;
      let x = 0, y = 0, z = 0, n = 0;
      if (v0 < 0 !== v1 < 0) { x += v0 / (v0 - v1); n++; }
      if (v2 < 0 !== v3 < 0) { x += v2 / (v2 - v3); y++; n++; }
      if (v4 < 0 !== v5 < 0) { x += v4 / (v4 - v5); z++; n++; }
      if (v6 < 0 !== v7 < 0) { x += v6 / (v6 - v7); y++; z++; n++; }
      if (v0 < 0 !== v2 < 0) { y += v0 / (v0 - v2); n++; }
      if (v1 < 0 !== v3 < 0) { x++; y += v1 / (v1 - v3); n++; }
      if (v4 < 0 !== v6 < 0) { y += v4 / (v4 - v6); z++; n++; }
      if (v5 < 0 !== v7 < 0) { x++; y += v5 / (v5 - v7); z++; n++; }
      if (v0 < 0 !== v4 < 0) { z += v0 / (v0 - v4); n++; }
      if (v1 < 0 !== v5 < 0) { x++; z += v1 / (v1 - v5); n++; }
      if (v2 < 0 !== v6 < 0) { y++; z += v2 / (v2 - v6); n++; }
      if (v3 < 0 !== v7 < 0) { x++; y++; z += v3 / (v3 - v7); n++; }
      id[o] = pos.length / 3;
      cells.push(o);
      pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
      x = v1 + v3 + v5 + v7 - v0 - v2 - v4 - v6; y = v2 + v3 + v6 + v7 - v0 - v1 - v4 - v5; z = v4 + v5 + v6 + v7 - v0 - v1 - v2 - v3;
      n = 1 / (sqrt(x * x + y * y + z * z) || 1); nrm.push(x * n, y * n, z * n); // close enough to slide along
    }
  }

  // Quads around every edge that changes sign, wound to face outward.
  const quads = [];
  const quad = (a, b, c, d, flip) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) flip ? quads.push(a, d, c, b) : quads.push(a, b, c, d); };
  for (const o of cells) {
    const s = F[o] < 0;
    if (s !== F[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
    if (s !== F[o + sy] < 0) quad(id[o - sz - 1], id[o - 1], id[o], id[o - sz], !s);
    if (s !== F[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], !s);
  }

  // Even out the quads by sliding vertices along the surface, then drop them exactly onto it.
  const nv = pos.length / 3, g = [0, 0, 0, 1], P = new Float32Array(pos), N = new Float32Array(nrm), A = new Float32Array(nv * 4), e = h * 0.22;
  for (let q = 0; q < quads.length; q += 4) for (let k = 0; k < 4; k++) {
    const a = quads[q + k], b = quads[q + ((k + 1) & 3)], ao = a * 4, bo = b * 4, ap = a * 3, bp = b * 3;
    A[ao] += P[bp]; A[ao + 1] += P[bp + 1]; A[ao + 2] += P[bp + 2]; A[ao + 3]++;
    A[bo] += P[ap]; A[bo + 1] += P[ap + 1]; A[bo + 2] += P[ap + 2]; A[bo + 3]++;
  }
  for (let i = 0; i < nv; i++) {
    const o = i * 3, w = A[i * 4 + 3];
    if (w) {
      const dx = A[i * 4] / w - P[o], dy = A[i * 4 + 1] / w - P[o + 1], dz = A[i * 4 + 2] / w - P[o + 2], t = dx * N[o] + dy * N[o + 1] + dz * N[o + 2];
      P[o] += (dx - N[o] * t) * 0.7; P[o + 1] += (dy - N[o + 1] * t) * 0.7; P[o + 2] += (dz - N[o + 2] * t) * 0.7;
    }
    const m = max(-h, min(h, gradient(f, P[o], P[o + 1], P[o + 2], e, g) / max(g[3], 0.35)));
    for (let k = 0; k < 3; k++) { P[o + k] -= g[k] * m; N[o + k] = g[k]; }
  }

  // Split each quad along the diagonal whose normals agree best, which follows creases.
  const idx = [];
  const agree = (a, b) => N[a * 3] * N[b * 3] + N[a * 3 + 1] * N[b * 3 + 1] + N[a * 3 + 2] * N[b * 3 + 2];
  for (let q = 0; q < quads.length; q += 4) {
    const a = quads[q], b = quads[q + 1], c = quads[q + 2], d = quads[q + 3];
    if (agree(a, c) >= agree(b, d)) idx.push(a, b, c, a, c, d); else idx.push(b, c, d, b, d, a);
  }
  return { pos: P, nrm: N, idx };
}

// Thin out vertices wherever the surface is flat enough that nobody will miss them. A vertex goes when its whole
// ring lies within `tol` of its tangent plane; folds keep every vertex they need. Survivors do not move, so they stay
// exactly on the surface with exact normals.
export function simplify({ pos, nrm, idx }, tol, maxEdge, passes = 5) {
  const nv = pos.length / 3, nt = idx.length / 3, tri = Int32Array.from(idx), alive = new Uint8Array(nt).fill(1), maxE2 = maxEdge * maxEdge;
  const start = new Int32Array(nv + 1), fill = new Int32Array(nv + 1), list = new Int32Array(nt * 3), lock = new Uint8Array(nv), cost = new Float32Array(nv);
  const STEPS = 32, bin = new Int32Array(STEPS + 1), order = new Int32Array(nv), ring = [], far = [];
  const d2 = (a, b) => { a *= 3; b *= 3; const x = pos[a] - pos[b], y = pos[a + 1] - pos[b + 1], z = pos[a + 2] - pos[b + 2]; return x * x + y * y + z * z; };
  // True when the triangle agrees with the surface normal at its corners, is no sliver and has no edge too long.
  const good = (a, b, c) => {
    a *= 3; b *= 3; c *= 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const u = ux * ux + uy * uy + uz * uz, v = vx * vx + vy * vy + vz * vz, w = (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2, long = u > v ? (u > w ? u : w) : v > w ? v : w;
    if (long > maxE2) return false;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z), least = 0.55 * l;
    return l > 0.22 * long && x * nrm[a] + y * nrm[a + 1] + z * nrm[a + 2] > least && x * nrm[b] + y * nrm[b + 1] + z * nrm[b + 2] > least && x * nrm[c] + y * nrm[c + 1] + z * nrm[c + 2] > least;
  };
  for (let pass = 0; pass < passes; pass++) {
    start.fill(0); cost.fill(0); lock.fill(0); bin.fill(0);
    for (let o = 0, t = 0; t < nt; t++, o += 3) if (alive[t]) { start[tri[o] + 1]++; start[tri[o + 1] + 1]++; start[tri[o + 2] + 1]++; }
    for (let i = 0; i < nv; i++) start[i + 1] += start[i];
    fill.set(start);
    for (let o = 0, t = 0; t < nt; t++, o += 3) if (alive[t]) for (let k = 0; k < 3; k++) {
      const a = tri[o + k], b = tri[o + (k === 2 ? 0 : k + 1)], A = a * 3, C = b * 3;
      list[fill[a]++] = t;
      const dx = pos[C] - pos[A], dy = pos[C + 1] - pos[A + 1], dz = pos[C + 2] - pos[A + 2];
      const e = max(abs(nrm[A] * dx + nrm[A + 1] * dy + nrm[A + 2] * dz), abs(nrm[C] * dx + nrm[C + 1] * dy + nrm[C + 2] * dz)); // how far the arc between them bulges
      if (e > cost[a]) cost[a] = e;
      if (e > cost[b]) cost[b] = e;
    }
    // Flattest first.
    const step = (i) => (start[i + 1] > start[i] && cost[i] < tol ? ((cost[i] / tol) * STEPS) | 0 : -1);
    for (let i = 0; i < nv; i++) bin[step(i) + 1]++;
    bin[0] = 0; for (let i = 1; i <= STEPS; i++) bin[i] += bin[i - 1];
    const many = bin[STEPS]; for (let i = 0; i < nv; i++) { const q = step(i); if (q >= 0) order[bin[q]++] = i; }
    let removed = 0;
    for (let n = 0; n < many; n++) {
      const v = order[n], s0 = start[v], s1 = start[v + 1];
      if (lock[v]) continue;
      ring.length = far.length = 0;
      for (let q = s0; q < s1; q++) { const t = list[q] * 3, a = tri[t] === v ? tri[t + 1] : tri[t + 1] === v ? tri[t + 2] : tri[t]; ring.push(a); far.push(lock[a] ? Infinity : d2(v, a)); }
      let best = -1;
      for (;;) { // fold v into the nearest neighbour that leaves a sound surface
        let k = -1, near = Infinity; for (let i = 0; i < far.length; i++) if (far[i] < near) { near = far[i]; k = i; }
        if (k < 0) break;
        far[k] = Infinity; const a = ring[k]; let shared = 0, ok = true;
        for (let r = s0; ok && r < s1; r++) {
          const o = list[r] * 3, i = tri[o] === v ? 0 : tri[o + 1] === v ? 1 : 2, b = tri[o + ((i + 1) % 3)], c = tri[o + ((i + 2) % 3)];
          if (b === a || c === a) shared++; else ok = good(a, b, c);
        }
        if (ok && shared === 2) { best = a; break; }
      }
      if (best < 0) continue;
      for (let r = s0; r < s1; r++) {
        const o = list[r] * 3; lock[tri[o]] = lock[tri[o + 1]] = lock[tri[o + 2]] = 1;
        if (tri[o] === best || tri[o + 1] === best || tri[o + 2] === best) alive[list[r]] = 0;
        else for (let k = 0; k < 3; k++) if (tri[o + k] === v) tri[o + k] = best;
      }
      removed++;
    }
    if (removed < nv * 0.01) break;
  }
  return { pos, nrm, idx: tri.filter((_, i) => alive[(i / 3) | 0]) };
}

// ---- the rider ------------------------------------------------------------------
// Clothes are modelled as the clothes, not as a body with an offset: each garment is a closed field with its
// own silhouette curve, then folds are cut where cloth really buckles (elbows, waist, knees, over the boots).
const { sin, cos, exp, atan2, PI } = Math;
const N = new Noise(77);
export const PART = { jacket: 0, cuff: 1, collar: 2, hood: 3, pants: 4, boot: 5, mitt: 6, helmet: 7, pads: 8, gaiter: 9, pack: 10, strap: 11, frame: 12, band: 13, lens: 14, plate: 15, buckle: 16, top: 17, base: 18, edge: 19,
  lamp: 20, knit: 21, fluff: 22, wool: 23, cape: 24, tape: 25, torch: 26, bead: 27, pole: 28 }; // from here on: the lamp on the helmet, and what is put on over it all, see clothes.js

const gauss = (x, c, w) => { const t = (x - c) / w; return t * t > 9 ? 0 : exp(-t * t); };
// Cloth pushed together makes round rolls with tight valleys. Zero mean, so silhouettes keep their size.
const roll = (a) => { const q = sin(a), s = sqrt(q * q + 0.03) - 0.02; return s * (2 - s) - 0.79; };
// One crease between two points of an unrolled surface: a valley with raised lips that fades at both ends.
function crease(u, v, u0, v0, u1, v1, w) {
  const dx = u1 - u0, dy = v1 - v0;
  let h = ((u - u0) * dx + (v - v0) * dy) / (dx * dx + dy * dy);
  h = h < 0 ? 0 : h > 1 ? 1 : h;
  const ex = u - u0 - dx * h, ey = v - v0 - dy * h, s = sqrt(ex * ex + ey * ey) / w;
  if (s > 3) return 0;
  return (0.15 + 3.4 * h * (1 - h)) * (exp(-s * s * 1.7) - 0.45 * exp(-(s - 1.6) * (s - 1.6) * 2));
}

// Limb coordinates along a two-bone chain: lt metres down the limb, lf toward the front, ls out to the side.
let lt = 0, lf = 0, ls = 0;
function limb(A, B, C, front) {
  const u = norm(sub(B, A)), v = norm(sub(C, B)), L = dist(A, B);
  const f0 = norm(reject(front, u)), f1 = norm(reject(front, v)), s0 = cross(f0, u), s1 = cross(f1, v);
  return (x, y, z) => {
    const ax = x - A[0], ay = y - A[1], az = z - A[2], bx = x - B[0], by = y - B[1], bz = z - B[2];
    const t0 = ax * u[0] + ay * u[1] + az * u[2], t1 = bx * v[0] + by * v[1] + bz * v[2];
    const w = sstep(-0.05, 0.05, (t0 - L + t1) * 0.5), q = 1 - w;
    lt = t0 * q + (L + t1) * w;
    lf = (ax * f0[0] + ay * f0[1] + az * f0[2]) * q + (bx * f1[0] + by * f1[1] + bz * f1[2]) * w;
    ls = (ax * s0[0] + ay * s0[1] + az * s0[2]) * q + (bx * s1[0] + by * s1[1] + bz * s1[2]) * w;
  };
}
const arm = limb(J.shoulder, J.elbow, J.wrist, [0, 0, 1]);
const leg = limb(J.hip, J.knee, J.ankle, [0, 0, 1]);
export const armAt = (x, y, z) => { arm(abs(x), y, z); return { t: lt, f: lf, s: ls }; };
export const legAt = (x, y, z) => { leg(abs(x), y, z); return { t: lt, f: lf, s: ls }; };

// Cross-section between an ellipse and a rounded box, with separate front and back depths.
function loft(x, z, a, bf, bb, c, sq = 0.45) {
  const dz = z - c, b = dz > 0 ? bf : bb, u = x / a, v = dz / b, uu = u * u, vv = v * v;
  const r = (1 - sq) * sqrt(uu + vv) + sq * sqrt(sqrt(uu * uu + vv * vv));
  return ((r - 1) * r) / (sqrt(uu / (a * a) + vv / (b * b)) + 1e-6);
}

// --- jacket
const torsoA = curve([[0.78, 0.206], [0.82, 0.214], [0.86, 0.234], [0.91, 0.238], [0.98, 0.224], [1.06, 0.208], [1.14, 0.207], [1.24, 0.217], [1.32, 0.214], [1.40, 0.190], [1.46, 0.15]]);
const torsoF = curve([[0.78, 0.146], [0.82, 0.152], [0.86, 0.170], [0.91, 0.172], [0.98, 0.158], [1.06, 0.144], [1.14, 0.146], [1.24, 0.153], [1.32, 0.144], [1.40, 0.116], [1.46, 0.092]]);
const torsoB = curve([[0.78, 0.156], [0.82, 0.162], [0.86, 0.180], [0.91, 0.180], [0.98, 0.158], [1.06, 0.136], [1.14, 0.140], [1.24, 0.152], [1.32, 0.150], [1.40, 0.128], [1.46, 0.1]]);
const torsoC = curve([[0.78, -0.014], [0.92, -0.014], [1.05, 0.002], [1.2, -0.008], [1.35, -0.022], [1.46, -0.02]]);
function torso(x, y, z) {
  const ax = abs(x);
  let d = smax(loft(x, z, torsoA(y), torsoF(y), torsoB(y), torsoC(y)), y - 1.425, 0.06);
  d = smin(d, cone(ax, y, z, [0, 1.462, -0.024], [0.168, 1.400, -0.016], 0.078, 0.082), 0.07);
  return smax(smin(d, cone(x, y, z, [0, 1.42, -0.02], [0, 1.50, 0.004], 0.098, 0.082), 0.03), y - 1.478, 0.012); // stops inside the collar
}
const hemY = (z) => 0.808 + 0.020 * sstep(-0.10, 0.12, z); // dropped tail
const sleeveR = curve([[-0.08, 0.070], [0, 0.088], [0.06, 0.090], [0.15, 0.082], [0.25, 0.077], [0.30, 0.077], [0.38, 0.075], [0.43, 0.077], [0.470, 0.073], [0.496, 0.062], [0.516, 0.044]]);
function sleeve(x, y, z) {
  arm(abs(x), y, z);
  const t = lt, s = ls + 0.008 * bump(t, 0.21, 0.2) + 0.007 * bump(t, 0.42, 0.1); // hangs a little under the arm
  return max(sqrt(lf * lf * 1.05 + s * s * 0.95) - sleeveR(t), t - 0.516, -0.09 - t);
}
// How much of a point belongs to the sleeve rather than the body.
export const jacketArm = (x, y, z) => sstep(-0.045, 0.055, torso(x, y, z) - sleeve(x, y, z));
export function jacket(x, y, z) {
  const dT = torso(x, y, z), dS = sleeve(x, y, z), t = lt;
  let d = smin(dT, dS, 0.075);
  if (d > 0.042) return d;
  const cavity = -smax(dT + 0.027, y - 0.90, 0.02); // open at the bottom
  if (d < -0.050) return max(d, hemY(z) - y, cavity);
  const n = N.n3(x * 6.5 + 3, y * 6.5, z * 6.5), n2 = N.n3(x * 13, y * 13 + 9, z * 13), side = sstep(0.02, -0.02, x);
  const onArm = sstep(-0.03, 0.03, dT - dS);
  let e = 0.009 * n + 0.003 * n2;
  if (onArm > 0) {
    const ph = atan2(ls, lf), inner = 0.5 + 0.5 * cos(ph);
    // At the elbow the folds fan out of the inner crease; above the cuff they stack.
    const fan = (t - 0.283) * 62 * (0.55 + 0.45 * inner) + n * 2.0 + 0.4 * sin(ph + side);
    const stack = t * 50 + 0.9 * sin(ph + 2 + side * 2) + n * 2.8;
    e += onArm * (0.0150 * gauss(t, 0.283, 0.070) * (0.10 + 0.90 * inner) * roll(fan) + 0.0125 * gauss(t, 0.446, 0.044) * roll(stack));
    const u = ph * 0.08; // long pulls from the shoulder to the elbow
    e -= onArm * 0.0085 * (crease(u, t, -0.17, 0.03, 0.03, 0.19, 0.017) + crease(u, t, 0.21, 0.07, 0.09, 0.25, 0.017) + crease(u, t, 0.02, 0.36, 0.14, 0.42, 0.013));
  }
  if (onArm < 1) {
    const th = atan2(x, z - torsoC(y)), m = abs(th) * 0.2, w = 1 - onArm, j = side * 0.014;
    const flank = 0.45 + 0.55 * abs(sin(th));
    e += w * 0.0125 * gauss(y, 1.045, 0.062) * flank * roll(y * 46 + n * 3.2 + 0.8 * sin(th * 2 + 0.6) + side);
    e += w * 0.0060 * gauss(y, 0.925, 0.05) * roll(y * 40 + n * 4.2 + 1.2 * sin(th * 1 + 2));
    e += w * 0.0030 * gauss(y, 0.868, 0.026) * sin(th * 19 + n * 7); // gathers above the hem band
    e -= w * 0.0095 * (crease(m, y, 0.262, 1.295 + j, 0.10, 1.205, 0.018) + crease(m, y, 0.275, 1.225 - j, 0.14, 1.10 + j, 0.018)
      + crease(m, y, 0.375, 1.28, 0.50, 1.17 + j, 0.018) + crease(m, y, 0.30, 1.15, 0.21, 1.01 - j, 0.016) + crease(m, y, 0.39, 1.11 + j, 0.47, 0.99, 0.016));
  }
  d -= e;
  return smax(smax(d, hemY(z) - y, 0.024), cavity, 0.022); // a rounded, turned-in rim
}

// --- pants
const seatA = curve([[0.76, 0.17], [0.84, 0.194], [0.90, 0.190], [0.96, 0.172], [1.02, 0.16]]);
const seatF = curve([[0.76, 0.10], [0.84, 0.122], [0.90, 0.124], [0.96, 0.112], [1.02, 0.10]]);
const seatB = curve([[0.76, 0.115], [0.84, 0.150], [0.90, 0.140], [0.96, 0.112], [1.02, 0.10]]);
const legR = curve([[-0.02, 0.100], [0.06, 0.110], [0.15, 0.108], [0.26, 0.098], [0.35, 0.090], [0.42, 0.090], [0.50, 0.086], [0.58, 0.089], [0.66, 0.099], [0.72, 0.106], [0.77, 0.104], [0.83, 0.100]]);
export function pants(x, y, z) {
  leg(abs(x), y, z);
  const t = lt, side = sstep(0.02, -0.02, x);
  const low = sstep(0.55, 0.78, t), knee = gauss(t, 0.41, 0.075);
  const f = lf - 0.020 * low - 0.012 * knee, s = ls, ph = atan2(s, f);
  // The hem opens forward over the boot's instep.
  const r = sqrt(f * f * (f > 0 ? 1 - 0.24 * low : 1.02 + 0.40 * low) + s * s * (1 + 0.12 * low));
  const dL = max(r - legR(t), -0.05 - t);
  const dH = smax(smax(loft(x, z, seatA(y), seatF(y), seatB(y), -0.016), y - 0.97, 0.03), 0.79 - y, 0.05);
  let d = smin(dL, dH, 0.06);
  if (d > 0.046) return d;
  const cavity = -smax(r - legR(t) + 0.026, 0.70 - t, 0.02);
  if (d < -0.055) return max(d, t - 0.763, cavity);
  const n = N.n3(x * 6.5 + 11, y * 6.5, z * 6.5 + 5), n2 = N.n3(x * 13 + 4, y * 13, z * 13), front = 0.5 + 0.5 * cos(ph);
  let e = 0.011 * n + 0.003 * n2;
  // Cloth stacks where it lands on the boot, and folds behind the knee.
  e += 0.0175 * gauss(t, 0.715, 0.060) * roll(t * 47 + n * 3.0 + 1.1 * sin(ph + 0.8 + side * 2));
  e += 0.0145 * gauss(t, 0.410, 0.075) * (1.02 - front) * roll((t - 0.41) * 58 * (1 - 0.45 * front) + n * 2.2 + 0.4 * sin(ph));
  e += 0.0080 * gauss(t, 0.585, 0.07) * roll(t * 34 + n * 4 + 1.4 * sin(ph + 2.5 + side));
  const u = ph * 0.095, j = side * 0.02;
  e -= 0.0115 * (crease(u, t, 0.17, 0.02, 0.01, 0.18 + j, 0.020) + crease(u, t, -0.13, 0.05, -0.01, 0.24 - j, 0.020) + crease(u, t, 0.25, 0.10, 0.15, 0.31 + j, 0.019)
    + crease(u, t, -0.23, 0.08, -0.14, 0.30, 0.020) + crease(u, t, 0.08, 0.45, 0.18, 0.62 - j, 0.017) + crease(u, t, -0.10, 0.47 + j, -0.19, 0.62, 0.017)
    + crease(u, t, -0.07, 0.350, 0.08, 0.332 + j * 0.5, 0.014) + crease(u, t, 0.09, 0.480, -0.06, 0.498 - j * 0.5, 0.014));
  const ax = abs(x); // whiskers fanning out of the crotch
  e -= 0.008 * (crease(ax, y, 0.02, 0.80, 0.14, 0.865, 0.014) + crease(ax, y, 0.02, 0.765, 0.13, 0.785, 0.014)) * sstep(-0.02, 0.03, abs(z + 0.016) - 0.03);
  // Cargo pocket on the outside of the thigh.
  e += 0.012 * sstep(0.018, -0.018, box(ph * 0.1 - 0.160, t - 0.262, 0, 0.074, 0.088, 1, 0.03));
  d -= e;
  return smax(smax(d, t - 0.815 + 0.052 * front * front, 0.02), cavity, 0.020);
}

// --- boots, modelled for the left foot
const BX = J.ankle[0];
const bootTop = curve([[-0.10, 0.17], [0.02, 0.170], [0.05, 0.152], [0.09, 0.121], [0.13, 0.104], [0.165, 0.096], [0.195, 0.082], [0.225, 0.058]]);
export function boot(x, y, z) {
  x -= BX;
  const h = y - 0.016 * sstep(0.12, 0.24, z) ** 2; // toe spring
  // Footprint: a long rounded outline that bends in toward the big toe.
  const xm = x + 0.008 * sstep(0.03, 0.21, z), w = 0.0465 + 0.0085 * bump(z, 0.13, 0.11), r = 0.043;
  const zc = max(-0.047 - z, z - 0.171, 0), xc = max(abs(xm) - w + r, 0), plan = sqrt(xc * xc + zc * zc) - r;
  const upper = smax(smax(plan + 0.0035, h - bootTop(z), 0.058), 0.026 - h, 0.008);
  const shaft = cone(x, y, z, [0, 0.11, -0.020], [0.002, 0.25, 0.002], 0.062, 0.050);
  const tongue = cone(x, y, z, [0, 0.128, 0.076], [0, 0.236, 0.044], 0.022, 0.020);
  let d = smax(smin(smin(upper, shaft, 0.045), tongue, 0.012), y - 0.226, 0.016);
  // Cupsole: a slab standing a little proud, cut in under the arch.
  const sole = smax(plan - 0.0015, abs(h - 0.0165) - 0.0165 + 0.006 * bump(z, 0.045, 0.035) * (h < 0.0165 ? 1 : 0), 0.008);
  return smin(d, sole, 0.004);
}

export const boot0 = (x, y, z) => boot(x + BX, y, z);

// --- mitts, left hand, palm facing the body and thumb forward
const HL = HAND.along, HN = HAND.palm, HT = HAND.thumb;
export const handAt = (x, y, z) => {
  const px = x - J.wrist[0], py = y - J.wrist[1], pz = z - J.wrist[2];
  return { l: px * HL[0] + py * HL[1] + pz * HL[2], t: px * HT[0] + py * HT[1] + pz * HT[2], n: px * HN[0] + py * HN[1] + pz * HN[2] };
};
export function mitt(x, y, z) {
  const px = x - J.wrist[0], py = y - J.wrist[1], pz = z - J.wrist[2];
  const l = px * HL[0] + py * HL[1] + pz * HL[2], t = px * HT[0] + py * HT[1] + pz * HT[2];
  let n = px * HN[0] + py * HN[1] + pz * HN[2];
  n -= 2.4 * max(l - 0.07, 0) ** 2 + 0.004; // fingers curl toward the palm
  const wide = 0.050 - 0.012 * sstep(0.12, 0.19, l) - 0.007 * sstep(0.05, 0.0, l);
  const palm = box(l - 0.093, t + 0.002, n, 0.090, wide, 0.029 - 0.007 * sstep(0.1, 0.18, l), 0.028) - 0.002;
  const th = smin(cone(l, t, n, [0.028, 0.026, 0.006], [0.066, 0.058, 0.014], 0.027, 0.0225), cone(l, t, n, [0.066, 0.058, 0.014], [0.106, 0.070, 0.022], 0.0225, 0.0185), 0.01);
  const wrist = cone(l, t, n, [-0.05, 0, 0.004], [0.02, 0, 0.002], 0.043, 0.039);
  let d = smin(smin(palm, th, 0.018), wrist, 0.03);
  d -= 0.0035 * roll(l * 72 + t * 22) * sstep(0.005, -0.02, n) * bump(l, 0.10, 0.09);
  return smax(d, -0.05 - l, 0.01);
}
// Elastic and strap at the end of the sleeve.
export function cuff(x, y, z) {
  arm(x, y, z);
  const r = sqrt(lf * lf + ls * ls), ph = atan2(ls, lf), t = lt - 0.524;
  const tab = box(((ph + PI * 2.4) % (PI * 2) - PI) * 0.05, t - 0.004, 0, 0.030, 0.0135, 1, 0.008);
  let d = smax(r - 0.0505 - 0.004 * sstep(0.005, -0.005, tab), abs(t) - 0.028, 0.014);
  return smax(d, 0.036 - r, 0.01);
}

// --- head
const HY = 1.655;
const brow = (z) => -0.076 + 0.116 * sstep(0.040, 0.086, z);
export function helmet(x, y, z) {
  const w = z + 0.004, h = y - HY, v = h < 0 ? h * 0.42 : h, b = w > 0 ? 0.135 : 0.147;
  const u1 = (x / 0.1165) ** 2, u2 = (w / b) ** 2, u3 = (v / 0.139) ** 2;
  const r = 0.70 * sqrt(u1 + u2 + u3) + 0.30 * sqrt(sqrt(u1 * u1 + u2 * u2 + u3 * u3));
  let d = (r - 1) * 0.130;
  const rim = brow(z);
  d -= 0.0030 * bump(h, rim + 0.004, 0.030) * sstep(0.04, 0.09, z);  // brim
  d -= 0.0070 * bump(h, -0.012, 0.034) * sstep(0.04, 0.12, -w);      // ducktail
  return smax(d, (rim - h) / (1 + 2.6 * bump(z, 0.063, 0.040)), 0.012); // the brow steps up steeply: keep it a distance
}
// Soft ear covers and a neck roll that carry the helmet's wall down past its rim.
export function pads(x, y, z) {
  const w = z + 0.004, wall = (sqrt((x / 0.1165) ** 2 + (w / (w > 0 ? 0.135 : 0.147)) ** 2) - 0.895 + 0.12 * sstep(1.590, 1.515, y)) * 0.122;
  const ear = box(z + 0.010, y - 1.565, 0, 0.049, 0.050, 1, 0.032), nape = max(box(0, y - 1.578, 0, 1, 0.026, 1, 0.016), z + 0.045);
  return smax(abs(wall) - 0.0108, min(ear, nape), 0.014);
}
export function gaiter(x, y, z) {
  let d = smin(ellipsoid(x, y - 1.600, z - 0.022, 0.082, 0.095, 0.098), ellipsoid(x, y - 1.558, z - 0.050, 0.052, 0.046, 0.060), 0.05);
  d = smin(d, cone(x, y, z, [0, 1.625, 0.110], [0, 1.592, 0.122], 0.011, 0.016), 0.035); // nose
  d = smin(d, cone(x, y, z, [0, 1.42, -0.014], [0, 1.56, 0.004], 0.078, 0.070), 0.04);
  d = smin(d, ellipsoid(x, y - 1.655, z - 0.020, 0.093, 0.068, 0.090), 0.02); // the brow behind the goggles
  if (abs(d) > 0.03) return d;
  const th = atan2(x, z);
  return d - 0.0070 * gauss(y, 1.525, 0.034) * roll(y * 95 + N.n3(x * 14, y * 14, z * 14) * 3 + 0.8 * sin(th * 2)) - 0.0025 * gauss(y, 1.58, 0.03) * roll(y * 120 + 1.5 * cos(th * 2));
}
// Raised collar: a padded wall around the neck, parted at the zip.
const collarR = curve([[1.40, 0.086], [1.44, 0.098], [1.475, 0.103], [1.52, 0.100], [1.57, 0.096]]);
export function collar(x, y, z) {
  const k = (y - 1.44) / 0.10, a = collarR(y), c = -0.010 + 0.020 * k, th = atan2(x, z - c), fr = cos(th);
  let d = abs(loft(x, z, a, a * 1.02, a * 0.98, c, 0.1)) - 0.0125;
  d = smax(d, y - 1.540 + 0.014 * fr, 0.024);
  d = smax(d, 1.405 - y, 0.01) - 0.0022 * sin(th * 7 + y * 40) * bump(y, 1.47, 0.05);
  const open = 0.022 * sstep(1.505, 1.55, y); // zip not quite closed
  return smax(d, abs(x) < 0.05 && z > 0 ? -(abs(x) - open - 0.001) : -1, 0.012);
}
// Hood lying open: a roll around the neck that spreads into a slumped pouch over the top of the pack.
const hoodA = curve([[1.215, 0.030], [1.245, 0.076], [1.29, 0.104], [1.35, 0.126], [1.41, 0.142], [1.46, 0.138], [1.50, 0.112]]);
const hoodD = curve([[1.215, 0.014], [1.26, 0.026], [1.32, 0.040], [1.40, 0.052], [1.46, 0.046], [1.50, 0.028]]);
const hoodC = curve([[1.215, -0.262], [1.26, -0.246], [1.32, -0.214], [1.39, -0.172], [1.45, -0.130], [1.50, -0.108]]);
export function hood(x, y, z) {
  const ax = abs(x), A = hoodA(y), D = hoodD(y);
  const bow = 0.055 * (x / 0.13) ** 2; // wraps forward around the shoulders
  let d = smax(smax(loft(x, z - bow, A, D, D, hoodC(y), 0.1), y - 1.485, 0.05), 1.222 - y, 0.05);
  const zc = z + 0.016, q = y - 1.462 - 0.16 * min(zc, 0) + 0.05 * max(zc, 0);
  const ring = sqrt((sqrt(x * x * 0.90 + zc * zc) - 0.122) ** 2 + (q * 0.8) ** 2) - 0.030 * sstep(0.085, -0.03, zc);
  d = smin(d, max(ring, zc - 0.08), 0.045);
  // The mouth: folded nearly shut, still a dark opening behind the collar.
  d = smax(d, -ellipsoid(x, y - 1.488, z + 0.128, 0.098, 0.064, 0.020), 0.022);
  if (abs(d) > 0.035) return d;
  const n = N.n3(x * 8, y * 8, z * 8 + 20);
  d -= 0.008 * n;
  d += 0.010 * (crease(ax, y, 0.0, 1.30, 0.10, 1.40, 0.018) + crease(ax, y, 0.01, 1.255, 0.085, 1.31, 0.015) + crease(ax, y, 0.0, 1.36, 0.06, 1.45, 0.016)) * sstep(-0.13, -0.18, z);
  return d;
}

// --- pack
export function pack(x, y, z) {
  const yy = y - 1.125, k = yy / 0.18, back = -0.150 - 0.014 * k * k;
  const body = box(x, yy + 3.4 * x * x * sstep(-0.04, 0.16, yy), z - back + 0.052, // the lid slopes away to the sides
    0.128 - 0.014 * k - 0.010 * k * k, 0.180, 0.058 - 0.006 * k, 0.048);
  const pocket = box(x, yy + 0.050, z - back + 0.112, 0.094, 0.090, 0.028, 0.027);
  let d = smin(body, pocket, 0.02);
  if (abs(d) > 0.03) return d;
  const n = N.n3(x * 9, y * 9, z * 9 + 40), edge = gauss(abs(x), 0.120, 0.035);
  d -= 0.007 * n + 0.006 * edge * roll(y * 34 + n * 4 + z * 14);
  return d;
}
