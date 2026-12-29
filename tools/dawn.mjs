#!/usr/bin/env node
// node tools/dawn.mjs   writes the very first picture into index.html: the rider of the loading picture in a turn, on a board and on skis, and what
// stands behind them, as a few flat shapes. It is the moment START of js/opening-ride.js, seen from the same place, so that hardly anybody notices when
// the real one takes over. Run it when their way, the cameras, the body, the trees or the summits have changed; a test fails until you do.
//
// How: the very meshes are painted here, corner by corner of a net of units (1000 of them are as long as the lens is far from the picture), but each point
// gets the number of a colour instead of a colour. Then a line goes round whatever has the same number, with as few corners as will do.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ride, plant, lens, SUN, FALL, SPAN, START } from '../js/opening-ride.js';
import { Scene } from '../js/opening-scene.js';
import { Rider } from '../js/rider.js';
import { Pose } from '../js/pose.js';
import { SkiPose } from '../js/skipose.js';
import { HIDE } from '../js/clothes.js';
import { PART } from '../js/sdf.js';
import { Noise } from '../js/noise.js';
import { lookAt, clamp, smooth, norm } from '../js/math.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), HEAD = '<!-- dawn: node tools/dawn.mjs -->\n', END = '<!-- /dawn -->\n';
const { abs, min, max, floor, ceil, round, hypot, sqrt } = Math, X0 = -1400, Y0 = -760, WIDE = 2200, HIGH = 1320; // the part of the picture that any page can show of it, in units, y down

// ---- a sheet of numbers, and lines round them ----
class Sheet {
  constructor(x0, y0, w, h, fine = 1) { Object.assign(this, { x0, y0, w: round(w * fine), h: round(h * fine), fine }); this.n = new Int16Array(this.w * this.h).fill(-1); this.deep = new Float32Array(this.w * this.h).fill(1e9); }
  // tri: three corners [x, y, how far, ...whatever]. paint(u, v, w, a, b, c): the number, or -1 for a hole.
  fill(a, b, c, paint) {
    const { x0, y0, w: W, h: H, fine, n, deep } = this, [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((p) => [(p[0] - x0) * fine, (p[1] - y0) * fine]), area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (!area) return;
    for (let y = max(ceil(min(ay, by, cy) - 0.5), 0); y <= min(floor(max(ay, by, cy) - 0.5), H - 1); y++) for (let x = max(ceil(min(ax, bx, cx) - 0.5), 0); x <= min(floor(max(ax, bx, cx) - 0.5), W - 1); x++) {
      const px = x + 0.5, py = y + 0.5, v = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / area, w = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / area, u = 1 - v - w; if (u < 0 || v < 0 || w < 0) continue;
      const d = 1 / (u / a[2] + v / b[2] + w / c[2]), o = y * W + x; if (d >= deep[o]) continue; const k = paint(u * d / a[2], v * d / b[2], w * d / c[2]); if (k < 0) continue; n[o] = k; deep[o] = d;
    }
  }
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : this.n[y * this.w + x]; }
  // Every point goes with most of those round it, and what is smaller than `least` points goes with its neighbours.
  tidy(times, least) {
    for (let t = 0; t < times; t++) { const was = this.n.slice(); for (let y = 1; y < this.h - 1; y++) for (let x = 1; x < this.w - 1; x++) { const o = y * this.w + x, m = new Map(); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = was[o + j * this.w + i]; m.set(k, (m.get(k) || 0) + (i || j ? 1 : 1.5)); } let best = was[o], most = 0; for (const [k, c] of m) if (c > most) { most = c; best = k; } this.n[o] = best; } }
    const seen = new Uint8Array(this.n.length); for (let s = 0; s < seen.length; s++) if (!seen[s]) {
      const k = this.n[s], all = [s], rim = new Map(); seen[s] = 1; for (const o of all) for (const d of [o % this.w ? -1 : 0, (o + 1) % this.w ? 1 : 0, -this.w, this.w]) { const q = o + d; if (!d || q < 0 || q >= seen.length) continue; if (this.n[q] !== k) rim.set(this.n[q], (rim.get(this.n[q]) || 0) + 1); else if (!seen[q]) { seen[q] = 1; all.push(q); } }
      if (all.length < least && rim.size) { const to = [...rim].reduce((a, b) => (b[1] > a[1] ? b : a))[0]; for (const o of all) this.n[o] = to; }
    }
    return this;
  }
  // The lines round all points for which is(number), as the d of a path. rough: how many units a corner may be off.
  round(is, rough, step = 1) {
    const on = (x, y) => { const k = this.at(x, y); return k !== -1 && is(k); }, next = new Map(), key = (x, y) => y * (this.w + 1) + x, add = (a, b) => (next.has(a) ? next.get(a).push(b) : next.set(a, [b])), out = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (on(x, y)) { if (!on(x, y - 1)) add(key(x, y), key(x + 1, y)); if (!on(x + 1, y)) add(key(x + 1, y), key(x + 1, y + 1)); if (!on(x, y + 1)) add(key(x + 1, y + 1), key(x, y + 1)); if (!on(x - 1, y)) add(key(x, y + 1), key(x, y)); }
    for (const [from, to] of next) while (to.length) { const loop = [from]; let at = to.pop(); while (at !== from) { loop.push(at); at = next.get(at).pop(); } out.push(loop.map((k) => [k % (this.w + 1), floor(k / (this.w + 1))])); }
    let d = ''; for (const loop of out) {
      const mid = loop.map((p, i) => { const q = loop[(i + 1) % loop.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }), far = mid.reduce((b, p, i) => (hypot(p[0] - mid[0][0], p[1] - mid[0][1]) > hypot(mid[b][0] - mid[0][0], mid[b][1] - mid[0][1]) ? i : b), 0); // the middles of the steps lie on a smooth line
      const few = [...thin(mid.slice(0, far + 1), rough * this.fine).slice(0, -1), ...thin([...mid.slice(far), mid[0]], rough * this.fine).slice(0, -1)].map(([x, y]) => [round((x / this.fine + this.x0) / step), round((y / this.fine + this.y0) / step)]); if (few.length > 2) d += line(few);
    }
    return d;
  }
}
function thin(p, rough) {
  const a = p[0], b = p.at(-1), l = hypot(b[0] - a[0], b[1] - a[1]); let k = 0, most = 0; for (let i = 1; i < p.length - 1; i++) { const d = l ? abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / l : hypot(p[i][0] - a[0], p[i][1] - a[1]); if (d > most) { most = d; k = i; } }
  return most <= rough ? [a, b] : [...thin(p.slice(0, k + 1), rough).slice(0, -1), ...thin(p.slice(k), rough)];
}
const pair = (x, y) => `${x}${y < 0 ? '' : ' '}${y}`;
const line = (p) => { let [x, y] = p[0], d = `M${pair(x, y)}l`; for (const [i, q] of p.slice(1).entries()) { const s = pair(q[0] - x, q[1] - y); d += i && s[0] !== '-' ? ' ' + s : s; [x, y] = q; } return d + 'z'; };
const shape = (d, fill, more = '') => (d ? `<path fill="${fill}"${more} d="${d}"/>` : '');

// ---- the lens ----
const { eye, look } = lens(START), see = lookAt(eye, look, [0, 1, 0]);
const turn = (p, far = 1) => { const [x, y, z] = [0, 1, 2].map((r) => see[r] * p[0] + see[r + 4] * p[1] + see[r + 8] * p[2] + far * see[r + 12]); return [-1000 * x / z, 1000 * y / z, -z]; };

// ---- them ----
// The colours that are theirs, in the order of the numbers. The page has a variable of the same letter for each, see `tint` in opening.js.
const ROLES = [['main', 'a'], ['second', 'b'], ['accent', 'c'], ['pant', 'd'], ['pant2', 'e'], ['shell', 'f'], ['shell2', 'g'], ['pack', 'h'], ['mitt', 'i'], ['palm', 'j'], ['boot', 'k'], ['boot2', 'l'], ['lens', 'm'], ['base', 'n'], ['flash', 'o'], ['black', '#14161c'], ['snow', '#dfe6ee'], ['steel', '#7d8794']], N = Object.fromEntries(ROLES.map(([r], i) => [r, i]));
// Which of them a point of the body has: rider.js in very few words, for the first of the jackets.
// The slanting stripes at both ends of a base, as `paintArt` and `bases` have them. The second ski has the colours the other way round.
function stripe(x, z, ski) {
  const L = 2048, u = (ski ? (z - 0.045) * 0.58 + 0.5 : x * 0.641 + 0.5) * L, v = clamp(ski ? ((x > 0 ? 0.158 : -0.158) - x) * -6.9 + 0.5 : z * -3.279 + 0.5, 0, 1), slant = (ski ? 80 : 160) * (1 - v);
  const on = (ski ? [[150, 60], [260, 38], [340, 22]] : [[-70, 150], [118, 54], [204, 20]]).some(([a, w]) => [u, L - u].some((q) => q - slant > a && q - slant < a + w)); return ski && x < 0 ? !on : on;
}
function role(part, [x, y, z], [u, v], arm, front, ski) {
  const ax = abs(x), t = u;
  switch (part) {
    case PART.jacket: { const d = arm ? t - 0.118 : (front ? 1.268 + 0.34 * ax : 1.262 + 0.16 * ax) - y; if (abs(d - 0.013) < 0.011 || (arm ? t > 0.392 : max(abs(z + 0.012) - 0.07 * smooth(1.19, 0.86, y), 0.12 - ax) < 0) || (!arm && front && ax < 0.019 && y < 1.47)) return N.accent; return d < 0 ? N.second : N.main; }
    case PART.cuff: return N.pant2; case PART.collar: case PART.hood: return N.second; case PART.pants: return y < 0.42 && (x * 31 + z * 23 + y * 17) % 1 > 0.93 ? N.snow : N.pant;
    case PART.boot: return y < 0.034 ? N.black : abs(z - 0.06) > 0.12 ? N.boot2 : N.boot; case PART.mitt: return v > 0.004 ? N.palm : N.mitt; case PART.helmet: return y > 1.64 && ax < 0.045 && ax > 0.02 ? N.shell2 : N.shell; case PART.gaiter: return N.accent;
    case PART.pack: case PART.strap: return N.pack; case PART.band: case PART.tape: return N.accent; case PART.lens: return N.lens; case PART.top: return N.snow; case PART.base: return stripe(x, z, ski) ? N.flash : N.base; case PART.edge: return N.steel; case PART.pole: return N.black;
  }
  return N.black;
}
async function them(gear) {
  const maker = Object.assign(Object.create(Rider.prototype), { low: true, ski: {}, upload: (b) => b, setOutfit() {} }); await maker.build(async () => {});
  const ski = gear === 'ski', b = ski ? maker.skier().mesh : maker.mesh, ride = new Ride({ gear }), pose = ride.pose = ski ? new SkiPose() : new Pose(); // whoever gets a body stands at START
  const { m: M, origin, balls: B } = pose, bend = ski ? pose.bends : pose.flex, hide = HIDE.helmet | HIDE.pack, at = [], mix = (u, v, w, p) => [0, 1, 2].map((k) => u * p[0][k] + v * p[1][k] + w * p[2][k]);
  for (let i = 0; i < b.n; i++) {
    let [X, Y, Z] = b.pos.subarray(i * 3, i * 3 + 3); const part = b.info[i * 4], home = [X, Y, Z], nn = [0, 1, 2].map((c) => b.nrm[i * 4 + c] / 32767), p = [0, 0, 0], n = [0, 0, 0];
    if (part >= PART.top && part <= PART.edge) { if (ski) { const l = Z - 0.045, e = max(abs(l) - 0.24, 0) / 0.62; Y += bend[(X > 0 ? 0 : 2) + (l > 0 ? 0 : 1)] * e * e; } else { const e = max(abs(X) - 0.35, 0) / 0.43; Y += bend[X > 0 ? 0 : 1] * e * e; } }
    for (let j = 0; j < 4; j++) { const w = b.wt[i * 4 + j] / 255, o = b.bone[i * 4 + j] * 12; if (w) for (let r = 0; r < 3; r++) { p[r] += w * (M[o + r * 4] * X + M[o + r * 4 + 1] * Y + M[o + r * 4 + 2] * Z + M[o + r * 4 + 3]); n[r] += w * (M[o + r * 4] * nn[0] + M[o + r * 4 + 1] * nn[1] + M[o + r * 4 + 2] * nn[2]); } }
    let open = b.info[i * 4 + 1] / 255; const q = norm(n); for (let j = 0; j < 36; j += 4) { const d = [B[j] - p[0], B[j + 1] - p[1], B[j + 2] - p[2]], r2 = B[j + 3] ** 2, l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; open *= 1 - 0.8 * clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / sqrt(l2), 0, 1) * min(r2 / max(l2, r2 * 0.8), 1); }
    const w = p.map((c, r) => c + origin[r]), back = norm(eye.map((e, r) => e - w[r])), nv = max(q[0] * back[0] + q[1] * back[1] + q[2] * back[2], 0), sun = max(q[0] * SUN[0] + q[1] * SUN[1] + q[2] * SUN[2], 0);
    at.push({ to: turn(w), home, n: nn, uv: [...b.uv.subarray(i * 2, i * 2 + 2)], part, arm: b.info[i * 4 + 3] > 127, light: (sun * 1.5 * (0.35 + 0.65 * open) + (0.30 + 0.32 * (0.5 + 0.5 * q[1])) * open + 0.55 * (1 - nv) ** 3 * open) });
  }
  const xs = at.map((p) => p.to[0]), ys = at.map((p) => p.to[1]), x0 = floor(min(...xs)) - 4, y0 = floor(min(...ys)) - 4, w = ceil(max(...xs)) + 4 - x0, h = ceil(max(...ys)) + 4 - y0, who = new Sheet(x0, y0, w, h, 2), lit = new Sheet(x0, y0, w, h, 2);
  for (let i = 0; i < b.i; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => at[b.idx[i + k]]); if (hide >> p.part & 1) continue; let light = 0;
    who.fill(p.to, q.to, r.to, (u, v, s) => { const f = (k) => mix(u, v, s, [p[k], q[k], r[k]]), nn = f('n'); return role(p.part, f('home'), f('uv'), p.arm, nn[2] > 0, ski); });
    lit.fill(p.to, q.to, r.to, (u, v, s) => { light = u * p.light + v * q.light + s * r.light; if (p.part >= PART.top && p.part <= PART.edge) light = max(light, 0.55); return light < 0.16 ? 0 : light < 0.36 ? 1 : light < 0.9 ? 2 : 3; });
  }
  who.tidy(2, 90); lit.tidy(4, 400);
  // A thin line of the same colour closes the seams between two of them.
  let out = `<g class="${gear}" stroke-width="1.5" stroke-linejoin="round">`; for (const [i, [, k]] of ROLES.entries()) { const d = who.round((n) => n === i, 2.2), c = k[0] === '#' ? k : `var(--${k})`; if (d) out += `<path style="color:${c}" d="${d}"/>`; }
  out += shape(lit.round((n) => n < 2, 4), '#14204a', ' opacity=".3"') + shape(lit.round((n) => n < 1, 4), '#0b1230', ' opacity=".4"') + shape(lit.round((n) => n > 2, 4), '#ffdcd6', ' opacity=".22"');
  // The name, on whichever base looks our way: a flat plane, so three points of it say where a letter goes. It runs along the board, whichever way round it can be read.
  for (const side of ski ? [1, -1] : [0]) {
    const pts = at.filter((p) => p.part === PART.base && (!side || p.home[0] * side > 0) && abs(ski ? p.home[2] - 0.045 : p.home[0]) < 0.5), along = ski ? (p) => p.home[2] - 0.045 : (p) => p.home[0], cross = ski ? (p) => p.home[0] - side * 0.158 : (p) => p.home[2];
    const s = [0, 0, 0, 0, 0], sx = [0, 0, 0], sy = [0, 0, 0]; let cx = 0, cy = 0; for (const p of pts) { cx += p.to[0] / pts.length; cy += p.to[1] / pts.length; } for (const p of pts) { const a = along(p), c = cross(p); s[0] += a * a; s[1] += a * c; s[2] += c * c; sx[0] += a * (p.to[0] - cx); sx[1] += c * (p.to[0] - cx); sy[0] += a * (p.to[1] - cy); sy[1] += c * (p.to[1] - cy); }
    const det = s[0] * s[2] - s[1] * s[1], ax = [(sx[0] * s[2] - sx[1] * s[1]) / det, (sy[0] * s[2] - sy[1] * s[1]) / det], cr = [(sx[1] * s[0] - sx[0] * s[1]) / det, (sy[1] * s[0] - sy[0] * s[1]) / det], seen = pts.filter((p) => { const o = [p.to[0], p.to[1]].map((v, i) => floor((v - [x0, y0][i]) * 2)); return who.at(...o) === (side < 0 ? N.flash : N.base); }).length / pts.length;
    if (seen < 0.3) continue; let [a, c] = [ax, cr]; if (a[0] < 0) a = a.map((v) => -v); if (a[0] * c[1] - a[1] * c[0] < 0) c = c.map((v) => -v); const long = ski ? 0.86 : 0.98, tall = ski ? 0.075 : 0.2, f = (v) => +v.toFixed(3);
    out += `<text${side < 0 ? ' class="r"' : ''} text-anchor="middle" textLength="100" lengthAdjust="spacingAndGlyphs" y="7.2" transform="matrix(${[a[0] * long / 100, a[1] * long / 100, c[0] * tall / 20, c[1] * tall / 20, cx, cy].map(f).join(' ')})">COLDSMOKE</text>`;
  }
  return out + '</g>';
}

// ---- what stands behind them ----
function scene() {
  const take = Object.assign(Object.create(Scene.prototype), { mesh(attrs, idx) { return { v: attrs[0][2], idx }; } }); take.slope(); take.hills(); // the arrays, without a graphics card
  const N2 = new Noise(5), hills = new Sheet(X0, Y0, WIDE, HIGH, 0.5), land = new Sheet(X0, Y0, WIDE, HIGH, 0.5), dot = (n) => n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2];
  { const { v, idx } = take.peaks, at = (i) => { const p = [v[i * 6], v[i * 6 + 1], v[i * 6 + 2]], t = turn(p, 0), n = norm([v[i * 6 + 3], v[i * 6 + 4], v[i * 6 + 5]]); return [...t, n, p]; };
    for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [at(idx[i]), at(idx[i + 1]), at(idx[i + 2])]; if (min(a[2], b[2], c[2]) < 50) continue; hills.fill(a, b, c, (u, w, s) => { const [x, y, z] = [0, 1, 2].map((k) => u * a[4][k] + w * b[4][k] + s * c[4][k]), n = norm([0, 1, 2].map((k) => u * a[3][k] + w * b[3][k] + s * c[3][k])), across = abs(n[0]) > abs(n[2]) ? z : x; return dot(n) > 0.25 ? 2 : n[1] + 0.34 * N2.n2(across * 0.016, y * 0.005) < 0.54 ? 0 : 1; }); } } // streaks of rock down the faces, as HILL_FS has them
  hills.tidy(2, 130);
  for (const o of [-SPAN, 0, SPAN]) { const { v, idx } = take.land, at = (i) => [...turn([v[i * 6], v[i * 6 + 1] - FALL * o, v[i * 6 + 2] - o]), norm([v[i * 6 + 3], v[i * 6 + 4], v[i * 6 + 5]])];
    for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [at(idx[i]), at(idx[i + 1]), at(idx[i + 2])]; if (min(a[2], b[2], c[2]) < 0.4 || max(a[2], b[2], c[2]) > 330) continue; land.fill(a, b, c, (u, w, s) => { const lit = dot(norm([0, 1, 2].map((k) => u * a[3][k] + w * b[3][k] + s * c[3][k]))); return lit < 0.42 ? 0 : 1; }); } }
  for (let x = 0; x < land.w; x++) { let y = land.h - 1; while (y >= 0 && land.n[y * land.w + x] < 0) y--; if (y >= 0) for (y++; y < land.h; y++) land.n[y * land.w + x] = 1; } land.tidy(3, 200);
  // Trees: where one stands, how far, how high. Those behind the brow come before the slope.
  const trees = []; for (const t of plant()) for (const o of [-SPAN, 0, SPAN]) { const [x, y, d] = turn([t.x, t.y - FALL * o, -t.s - o]), high = t.h * 1000 / d; if (d < 1 || high < 74 || x < X0 || x > X0 + WIDE || y - high > 400 || (high < 90 && d > 45)) continue; const i = floor((x - X0) * land.fine), j = floor((y - 0.03 * high - Y0) * land.fine), gone = j < land.h && land.at(i, max(j, 0)) >= 0 && land.deep[max(j, 0) * land.w + i] < d - 2; const tip = turn([t.x, t.y - FALL * o + t.h, -t.s - o]), u = floor((tip[0] - X0) * land.fine), v = floor((tip[1] - Y0) * land.fine); if (gone && land.at(u, max(v, 0)) >= 0) continue; trees.push({ x: round(x), y: round(y), k: +((y - tip[1]) / 100).toFixed(2), lean: +((x - tip[0]) / 100).toFixed(2), d, gone }); }
  trees.sort((a, b) => b.d - a.d); const wood = (list) => { let out = ''; for (const [near, far, c] of [[70, 1e9, 'w3'], [34, 70, 'w2'], [0, 34, 'w1']]) { const l = list.filter((t) => t.d >= near && t.d < far); if (l.length) out += `<g class="${c}">` + l.map((t) => `<use href="#t" transform="matrix(${[t.k, 0, t.lean, t.k, t.x, t.y].join(' ').replace(/\b0\./g, '.')})"/>`).join('') + '</g>'; } return out; };
  // The sky, as `air` in opening-scene.js has it there in the blue hour: violet overhead and to the right, warm where the sun will be.
  const ramp = (id, dir, list) => `<linearGradient id="${id}" ${dir}>${list.map(([o, c, a]) => `<stop${o ? ` offset="${o}"` : ''} stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`, sheet = (id) => `<path${id === 'b' ? ' class="warm"' : ''} fill="url(#${id})" d="M${X0 - 900} ${Y0 - 900}h${WIDE + 1800}v${HIGH + 1800}H${X0 - 900}z"/>`;
  const sky = ramp('a', 'gradientUnits="userSpaceOnUse" x2="0" y1="-560" y2="300"', [[0, '#4d5da1'], [0.37, '#7b81b7'], [0.55, '#a3a1c3'], [1, '#cab8d0']]) + ramp('b', 'gradientUnits="userSpaceOnUse" x1="-1300" x2="340"', [[0, '#d3b4ac'], [0.37, '#d5b8b3', 0.97], [0.57, '#d5b7b4', 0.72], [0.75, '#d0b2b8', 0.32], [1, '#c4b0c4', 0]]) + sheet('a') + sheet('b');
  return [sky, '<g transform="scale(4)">', `<path fill="url(#h)" d="${hills.round(() => true, 3, 4)}"/>`, shape(hills.round((n) => n < 1, 5, 4), 'url(#r)', ''), shape(hills.round((n) => n > 1, 8, 4), '#c3b4da', ' opacity=".6"'), '</g>', wood(trees.filter((t) => t.gone)), `<path fill="url(#s)" d="${land.round(() => true, 2.5)}"/>`, shape(land.round((n) => n < 1, 3), '#8fa6dc', ' opacity=".12"'), wood(trees.filter((t) => !t.gone))].join('');
}
// A spruce a hundred units high: boughs in steps, and the snow that lies on them.
function spruce() {
  let a = 'M0-100', l = '', snow = ''; const n = 10; const right = [], left = []; for (let i = 1; i <= n; i++) { const y = -100 + 92 * (i / n) ** 0.93, w = 1.5 + 17.5 * (i / n) ** 0.9 * (i % 2 ? 1 : 0.86); right.push([w, y + 3], [w * 0.45, y - 1]); left.unshift([-w * 0.45, y - 1], [-w * (i % 2 ? 0.9 : 1.05), y + 3]); if (i % 2) snow += `M${round(-w)} ${round(y + 2)}l${round(w * 0.6)}-5 ${round(w * 0.3)} 2zM${round(w * 0.2)} ${round(y - 2)}l${round(w * 0.4)} 0 ${round(w * 0.35)} 4z`; else snow += `M${round(-w * 0.4)} ${round(y)}l${round(w * 0.4)}-4 ${round(w * 0.8)} 5z`; }
  const all = [[0, -100], ...right, [1.6, -8], [1.6, 1], [-1.6, 1], [-1.6, -8], ...left].map((p) => p.map((v) => round(v))); return `<g id="t"><path d="${line(all)}"/><path class="snow" d="${snow}"/></g>`;
}

export async function drawing() {
  const back = scene(), us = (await Promise.all(['board', 'ski'].map(them))).join(''), box = `viewBox="${X0} ${Y0} ${WIDE} ${HIGH}"`;
  return `<div class="dawn"><svg ${box}><defs>${spruce()}<linearGradient id="h" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-15" y2="82"><stop stop-color="#8f9fd0"/><stop offset=".45" stop-color="#a79fc8"/><stop offset="1" stop-color="#d0bccf"/></linearGradient><linearGradient id="r" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-15" y2="75"><stop stop-color="#585f95"/><stop offset=".45" stop-color="#7a739f"/><stop offset="1" stop-color="#cbb6cb"/></linearGradient><linearGradient id="s" gradientUnits="userSpaceOnUse" x1="-1400" x2="800"><stop stop-color="#c6b8d8"/><stop offset=".34" stop-color="#d9c8dd"/><stop offset=".56" stop-color="#b5b4d9"/><stop offset=".75" stop-color="#a6b3db"/></linearGradient></defs>${back}</svg><div class="us"><svg ${box}>${us}</svg></div><i class="blow"></i></div>\n`;
}
export const page = async (html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')) => html.slice(0, html.indexOf(HEAD)) + HEAD + await drawing() + html.slice(html.indexOf(END));
if (process.argv[1] === fileURLToPath(import.meta.url)) { const d = await drawing(); if (process.argv[2] === '-') console.log(d); else { fs.writeFileSync(path.join(root, 'index.html'), await page()); console.log(`${d.length} bytes`); } }
