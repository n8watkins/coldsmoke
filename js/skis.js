// What a skier stands on and holds: twin-tip skis, bindings with brakes, stiff boots with buckles, poles. The clothes are the boarder's own;
// rider.js puts the two together. The skis are modelled in the bind pose, under the feet, z ahead: they ride on the boots, so nothing here moves but the
// poles, which have a bone each, and the bend of the skis, which the vertex shader does.
import * as S from './sdf.js';
import { JOINT as J, BONES } from './pose.js';
import { SKI, POLE } from './skipose.js';
import { norm, add, sub, mul, dot, cross, qaxis, qrot } from './math.js';

const { PART, sstep, smax, smin } = S, { sin, cos, abs, min, max, sqrt, PI } = Math;
export const POLE_PART = PART.pole;
const BX = J.ankle[0], TIP = SKI.half, POLES = [BONES.length, BONES.length + 1];

// ---- the boot, left foot -------------------------------------------------------------------------------
// Two hard shells: one round the foot, clamped at toe and heel, one round the shin, leaning forward out of the first.
const shellTop = S.curve([[-0.12, 0.150], [0.00, 0.150], [0.04, 0.138], [0.08, 0.110], [0.12, 0.090], [0.155, 0.078], [0.185, 0.062], [0.21, 0.045]]);
export function boot(x, y, z) {
  x -= BX;
  const xm = x + 0.005 * sstep(0.03, 0.18, z), w = 0.0455 + 0.0065 * S.bump(z, 0.115, 0.10) - 0.004 * S.bump(z, 0.03, 0.05), r = 0.040;
  const zc = max(-0.052 - z, z - 0.148, 0), xc = max(abs(xm) - w + r, 0), plan = sqrt(xc * xc + zc * zc) - r;
  const foot = smax(smax(plan + 0.0010 + 0.05 * max(y - 0.05, 0), y - shellTop(z), 0.040), 0.018 - y, 0.006);
  const cuff = smax(S.cone(x, y, z, [0, 0.105, -0.022], [0.003, 0.29, 0.034], 0.0610, 0.0600), max(0.098 - 0.32 * z - y, y - 0.262), 0.010);
  const spine = S.box(x, y - 0.145, z + 0.082 - 0.10 * (y - 0.145), 0.017, 0.062, 0.010, 0.007); // stiffener up the back
  // The sole: flat, square at both ends where the binding holds it.
  const lug = S.box(x, y - 0.0125, z - SKI.mid, 0.034, 0.0125, 0.150, 0.007), sole = smax(plan - 0.0005, abs(y - 0.012) - 0.012, 0.004);
  return smin(smin(min(foot, cuff), spine, 0.006), min(lug, sole), 0.003);
}
const boot0 = (x, y, z) => boot(x + BX, y, z);
export const FIELD = { lo: [0.08, -0.012, -0.135], hi: [0.24, 0.29, 0.235], cell: 0.0098, mirror: true, near: 'boot pants', f: boot };

// ---- shapes ----------------------------------------------------------------------------------------------
const halfWidth = (a) => { // a: metres ahead of the middle
  const u = abs(a), end = a > 0 ? SKI.tip : SKI.tail, c = a > 0 ? 0.645 : 0.660;
  if (u < c) return SKI.waist + (end - SKI.waist) * (u / c) ** 1.9;
  const t = (u - c) / (TIP - c); return end * max(0, 1 - t ** 2.6) ** (1 / 1.9);
};
const rocker = (a) => { const u = abs(a), c = SKI.flat; return u < c ? 0.004 * (1 - (u / c) ** 2) : (a > 0 ? 0.100 : 0.076) * ((u - c) / (TIP - c)) ** 1.75; };
const thickness = (a) => 0.0190 - 0.0115 * sstep(0.12, 0.74, abs(a));
export const skiShape = { halfWidth, rocker, thickness };

// Everything below is built from grids of points; which way round they are wound is worked out here, so that they can be written down any way.
function skin(b, P, part, w, o = {}) {
  let s = 0; const mean = (A) => mul(A.reduce(add), 1 / A.length), ni = P.length, nj = P[0].length;
  const all = mean(P.map(mean)), row = o.closeJ ? P.map(mean) : null, col = o.closeI ? P[0].map((_, j) => mean(P.map((r) => r[j]))) : null;
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) { const p = P[i][j]; s += dot(cross(sub(P[i + 1][j], p), sub(P[i][j + 1], p)), o.up || sub(p, row ? row[i] : col && !o.ball ? col[j] : all)); }
  b.sheet(P, part, w, { ...o, flip: s < 0 });
}
const ring = (n, e, f) => Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * PI + PI / n, c = cos(t), s = sin(t); return f(Math.sign(c) * abs(c) ** e, Math.sign(s) * abs(s) ** e); });
// A rounded block: half sizes, with every corner a little soft. at: its middle; turn: laid over.
function block(b, at, [hx, hy, hz], part, w, { turn = null, n = 12, soft = 0.45, taper = 0, uv = 0, map = null, rough = false } = {}) {
  const P = (rough ? [[-1, 0], [-1, 1], [1, 1], [1, 0]] : [[-1, 0], [-1, 0.86], [-0.90, 1], [0.90, 1], [1, 0.86], [1, 0]]).map(([k, f]) => ring(n, soft, (c, s) => { let p = [c * hx * f * (1 - taper * k), s * hy * f, k * hz]; if (turn) p = qrot(turn, p); return add(at, p); }));
  skin(b, P, part, w, { closeJ: true, map, uv: () => [uv, 0] });
}
function tube(b, pts, r, part, w, { n = 8, uv = null, map = null } = {}) { // round a line of points
  const P = pts.map((p, i) => { const t = norm(sub(pts[min(i + 1, pts.length - 1)], pts[max(i - 1, 0)])), x = norm(cross(abs(t[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], t)), y = cross(t, x), k = typeof r === 'function' ? r(i) : r; return ring(n, 1, (c, s) => add(p, add(mul(x, c * k), mul(y, s * k)))); });
  skin(b, P, part, w, { closeJ: true, map, uv: uv && ((i, j) => uv(i, j)) });
}

// ---- skis, bindings, boot buckles ------------------------------------------------------------------------------
// few: 1 for a body seen from further off, 2 for a figure on the hill.
export function skis(b, w, webbing, few = 0) {
  for (const s of [1, -1]) {
    const cx = s * BX, bone = s > 0 ? w.skiL : w.skiR;
    // (along, up, right) to the bind pose
    const at = (a, y, r) => [cx - r, y - SKI.sole, SKI.mid + a], xs = [], N = [26, 12, 10][few];
    for (let i = 0; i <= N; i++) { const t = (i / N) * 2 - 1; xs.push(TIP * 0.9995 * Math.sign(t) * (1 - (1 - abs(t)) ** 1.5)); }
    const strip = (part, rows, up, spare) => skin(b, xs.map((a) => rows(halfWidth(a), rocker(a), thickness(a)).map(([y, r]) => at(a, y, r))), part, bone, { up, spare });
    const across = few ? [-1, 0, 1] : [-1, -0.80, 0, 0.80, 1];
    strip(PART.top, (h, y, t) => across.map((k) => [y + t - (abs(k) === 1 ? 0.0022 : 0), k * max(h - (abs(k) === 1 ? 0.0006 : 0), 0.0002)]), [0, 1, 0]);
    strip(PART.base, (h, y) => (few ? [-1, 1] : [-1, 0, 1]).map((k) => [y, k * max(h - 0.0018, 0.0002)]), [0, -1, 0]);
    for (const k of [1, -1]) if (few) strip(PART.edge, (h, y, t) => [[y + t - 0.0022, k * max(h - 0.0006, 0.0002)], [y, k * max(h - 0.0018, 0.0002)]], [-k, 0, 0], (i, j) => 1 - j);
    else strip(PART.edge, (h, y, t) => [[y + t - 0.0022, k * max(h - 0.0006, 0.0002)], [y + 0.0024, k * h], [y + 0.0024, k * h], [y, k * max(h - 0.0018, 0.0002)]], [-k, 0, 0], (i, j) => (j < 2 ? 1 : 0));

    // Binding, from the top of the ski up to the sole. Written for the left ski; the right one is its mirror image.
    const map = { mirror: s < 0, p: (p) => [cx + s * p[0], p[1] - SKI.sole, SKI.mid + p[2]], n: (n) => [s * n[0], n[1], n[2]] }, go = { map, n: [8, 6, 4][few], rough: few > 0 };
    const put = (p, h, o) => block(b, p, h, PART.plate, bone, { ...go, ...o });
    if (few < 2) { put([0, 0.034, 0.128], [0.033, 0.016, 0.034]); put([0, 0.034, -0.128], [0.034, 0.016, 0.040]); } // what toe and heel stand on
    put([0, 0.058, 0.186], [0.029, 0.026, 0.034], { taper: 0.18, uv: 1 }); put([0, 0.064, -0.196], [0.027, 0.032, 0.038], { taper: -0.16, uv: 1 }); // toe piece and heel piece
    if (few) continue;
    put([0, 0.036, 0.205], [0.034, 0.018, 0.052]); put([0, 0.034, -0.205], [0.032, 0.016, 0.062]);
    for (const k of [1, -1]) put([k * 0.031, 0.066, 0.146], [0.0075, 0.014, 0.022], { turn: qaxis([0, 1, 0], -k * 0.34) });      // wings round the toe
    put([0, 0.083, 0.146], [0.020, 0.0055, 0.018]);
    put([0, 0.084, -0.160], [0.021, 0.010, 0.018], { uv: 1 }); put([0, 0.108, -0.212], [0.013, 0.0055, 0.036], { turn: qaxis([1, 0, 0], 0.42), uv: 1 }); // heel cup and the lever
    // Brake: two arms, folded up along the ski while a boot stands on the pedal.
    for (const k of [1, -1]) {
      const bend = [[0, 0.049, -0.092], [k * 0.040, 0.049, -0.096], [k * 0.055, 0.044, -0.120], [k * 0.056, 0.042, -0.230]];
      tube(b, bend, 0.0028, PART.buckle, bone, { map, n: 4, uv: () => [4, 0] }); put([k * 0.056, 0.041, -0.246], [0.0070, 0.0062, 0.026]);
    }
    // Buckles: a ladder across the shell and a lever on the outside of it.
    const shoe = { mirror: s < 0, p: (p) => [cx + s * p[0], p[1], p[2]], n: map.n }, leg = s > 0 ? w.cuffL : w.cuffR;
    for (const [z, y, h, by] of [[0.112, 0.030, 0.011, bone], [0.062, 0.052, 0.012, bone], [0.040, 0.128, 0.013, leg]]) {
      const top = y > 0.1 ? 0.150 : shellTop(z) + 0.004, reach = y > 0.1 ? 0.064 : 0.058;
      const path = [[-reach * 0.7, top * 0.72 + y * 0.28, z - 0.004], [-reach * 0.35, top + 0.008, z + 0.004], [reach * 0.35, top + 0.006, z + 0.004], [reach, lerp(top, y, 0.45), z - 0.004], [reach + 0.006, y + 0.008, z - 0.012]];
      skin(b, webbing(path, h * 1.25, 0.0045, boot0, { n: 9, lift: 0.0006 }), PART.buckle, by, { map: shoe, up: [0, 1, 0], uv: () => [4, 0.5] });
      const f = (p) => { for (let i = 0; i < 4; i++) { const g = [0, 0, 0, 1], d = S.gradient(boot0, ...p, 0.004, g) - 0.005; p = sub(p, mul(g, d).slice(0, 3)); } return p; }, a = f([reach, lerp(top, y, 0.40), z]);
      block(b, a, [0.0052, 0.021, h * 0.62], PART.buckle, by, { map: shoe, n: 8, uv: 4, turn: qaxis([0, 0, 1], y > 0.1 ? 0.10 : 0.55) });
    }
  }
}
const lerp = (a, b, t) => a + (b - a) * t;

// ---- poles, along their own bone: the fist at 0, the tip below -------------------------------------------------------
// uv: which material (0 shaft, 1 grip, 2 basket, 3 steel, 4 strap), and metres from the tip.
export function poles(b, w, few = 0) {
  const { reach, top, basket } = POLE, yb = basket - reach;
  for (const k of [0, 1]) {
    const bone = k ? w.poleR : w.poleL, n = [8, 5, 3][few];
    const turned = (rows, mat) => skin(b, rows.map(([y, r]) => ring(n, 1, (c, s) => [c * r, y, s * r * (mat === 1 ? 1.12 : 1)])), POLE_PART, bone, { closeJ: true, uv: (i) => [mat, rows[i][0] + reach] });
    if (few) turned([[-0.06, 0.0088], [-0.70, 0.0078], [-reach, 0.0040]], 0);
    else turned([[-0.06, 0.0088], [-0.30, 0.0088], [-0.70, 0.0076], [yb - 0.012, 0.0062]], 0);
    if (!few) turned([[yb + 0.022, 0.0065], [yb + 0.014, 0.0115], [yb - 0.016, 0.0105], [yb - 0.020, 0.0062], [-reach + 0.012, 0.0046], [-reach, 0.0012]], 3);
    if (few) turned([[-0.080, 0.012], [top - 0.02, 0.017], [top, 0]], 1);
    else {
      const g = [[-0.088, 0.0088], [-0.086, 0.0135], [-0.074, 0.0155]]; for (let i = 0; i < 5; i++) g.push([-0.066 + i * 0.029, i % 2 ? 0.0150 : 0.0132]);
      g.push([top - 0.026, 0.0160], [top - 0.016, 0.0195], [top - 0.004, 0.0190], [top, 0.012], [top + 0.001, 0]); turned(g, 1);
    }
    // Basket: a shallow dish cut into six petals.
    const M = [18, 6, 6][few], dish = few ? [[0.0, 0.004], [1, 0.004], [0.0, -0.002]] : null, rim = Array.from({ length: M }, (_, i) => { const a = (i / M) * 2 * PI, c = 0.040 + 0.0065 * cos(6 * a), d = [cos(a), sin(a)]; return dish ? dish.map(([k, y]) => [d[0] * k * c, yb + y, d[1] * k * c]) : [[0.010, 0.004], [0.55 * c, 0.0015], [c, 0.006], [c, 0.003], [0.55 * c, -0.0025], [0.010, -0.003]].map(([r, y]) => [d[0] * r, yb + y, d[1] * r]); });
    skin(b, rim, POLE_PART, bone, { closeI: true, ball: true, uv: (i, j) => [2, few ? 0.4 : j / 5] });
    if (few) continue;
    // Strap: out of the top of the grip, round the back of the hand.
    const loop = Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * 2 * PI, c = cos(a), z = -0.044 + 0.050 * c, x = sin(a) * 0.047 * (1 - 0.35 * max(c, 0)), y = 0.020 + 0.038 * c, h = 0.0085; return [[x, y - h, z], [x * 1.05, y - h, z * 1.04], [x * 1.05, y + h, z * 1.04], [x, y + h, z]]; });
    skin(b, loop, POLE_PART, bone, { closeJ: true, ball: true, uv: (i, j) => [4, j / 3] });
  }
}

// ---- artwork ------------------------------------------------------------------------------------------------------
// The two topsheets together are the poster that the boarder has on one: half on each ski. Drawn upright, nose at the top, `W` across both.
export function signs(c, o, { letter, badge, wordWidth }, W, L) {
  const cut = o.deck ?? o.cut, at = signInks(o), long = cut === 2 ? 170 : cut === 5 ? 420 : 520, foot = cut === 2 ? 60 : 120, s = long / wordWidth('COLDSMOKE'); // the slab of type has room for a small one at the very end, and the northern lights have a white summit further up
  for (const k of [0, 1]) { // up the tail on the outside of each ski, a badge under the tip
    const bx = W * (k ? 0.75 : 0.25); let x = cut === 2 ? 100 : 78; if (k) x = W - x;
    c.save(); c.translate(x, k ? L - long - foot : L - foot); c.rotate(k ? PI / 2 : -PI / 2); put(c, at.tail, 9, () => letter(c, 'COLDSMOKE', 0, -s * 0.72, s, 1.35)); c.restore();
    put(c, at.tip, 9, () => badge(c, bx - 34, 172, 68));
  }
}
// What lies under the lettering at the tail and under the badge at the tip, picture by picture, as paintArt puts it there; and what can be read on it.
const DEEP = '#05070f', UNDER = [
  ([c0, c1, , c3], ink) => [[c3, ink], [c0, c0, c1]], ([, , , c3]) => [[c3], [c3]], ([c0]) => [[c0], [c0]], ([, , , c3]) => [[c3], [c3]],
  ([c0, c1, c2, c3]) => [[c3, c2], [c0, c1]], ([, , , c3]) => [[c3, DEEP], [DEEP]], ([, c1, c2, c3], ink) => [[ink, c3, c2, c1], [ink]], ([c0, c1]) => [[c0, c1], [c0, c1]],
];
export function signInks(o) {
  const cut = o.deck ?? o.cut, dark = cut === 2 || cut === 7, c4 = o.board[4], [tail, tip] = UNDER[cut](o.board, o.ink), pick = (own, under) => legible([own, ...o.board, o.ink], under);
  return { tail: pick(dark ? o.ink : c4, tail), tip: pick(dark ? o.ink : cut === 4 ? c4 : o.board[0], tip) };
}
export function bases(c, o, { letter, wordWidth }, W, L) { // seen from below, nose to the right
  const [c0, c1, c2, c3, c4] = o.board, cut = o.deck ?? o.cut, H = W / 2;
  const [bg, fg, flash] = [[c1, c4, o.ink], [c1, o.ink, c0], [c0, o.ink, c1], [c2, c0, c3], [c1, o.ink, c0], [o.ink, c0, c2], [c3, c0, c1], [c0, o.ink, c2]][cut], big = 900 / wordWidth('COLDSMOKE');
  for (const k of [0, 1]) {
    c.fillStyle = k ? flash : bg; c.fillRect(0, k * H, L, H); c.fillStyle = k ? bg : flash;
    for (const x of [150, 260, 340]) for (const m of [0, 1]) { const q = (v) => (m ? L - v : v), w = 60 - (x - 150) * 0.2; c.beginPath(); c.moveTo(q(x + 80), k * H); c.lineTo(q(x + w + 80), k * H); c.lineTo(q(x + w), (k + 1) * H); c.lineTo(q(x), (k + 1) * H); c.fill(); }
    c.fillStyle = c.strokeStyle = legible([k ? (cut === 1 || cut === 4 ? c3 : c4) : fg, ...o.board, o.ink], [k ? flash : bg]).ink; letter(c, 'COLDSMOKE', (L - 900) / 2, k * H + (H - big * 1.35) / 2, big, 1.35, 0.10);
  }
}
// Which colour can be read on what lies there. The first of them is the one that was meant, and stays if it will do. Where nothing will,
// on a picture that is light here and dark there, the best of them gets a line round it.
export const bright = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => (max(a, b) + 0.05) / (min(a, b) + 0.05);
export function legible(inks, under) {
  const ground = under.map(bright), worst = (ink) => { const v = bright(ink); return Math.min(...ground.map((g) => contrast(v, g))); };
  let ink = inks[0], at = worst(ink); if (at < 2.6) for (const i of inks) { const w = worst(i); if (w > at) { ink = i; at = w; } }
  const v = bright(ink), line = at < 2.6 ? inks.reduce((a, b) => (contrast(bright(b), v) > contrast(bright(a), v) ? b : a)) : null; return { ink, line, at };
}
function put(c, { ink, line }, width, draw) { // letter() strokes some of its signs, so the line round them is the same thing drawn all round
  if (line) { c.fillStyle = c.strokeStyle = line; for (let i = 0; i < 12; i++) { c.save(); c.translate(cos(i * PI / 6) * width * 0.6, sin(i * PI / 6) * width * 0.6); draw(); c.restore(); } }
  c.fillStyle = c.strokeStyle = ink; draw();
}

// ---- shader ----------------------------------------------------------------------------------------------------------
// Pieces that go into the rider's program when it is compiled with SKI. The other program does not see them.
const f = (x) => x.toFixed(5);
export const SKI_VS = `
  if (part >= ${PART.top} && part <= ${PART.edge}) { // each ski bends on its own, ahead of the boot and behind it
    float zz = p.z-${f(SKI.mid)}, L = ${f(TIP - 0.24)}, a = max(abs(zz)-0.24,0.0)/L; vec2 e = p.x > 0.0 ? uSki.xy : uSki.zw; float k = zz > 0.0 ? e.x : e.y, sl = 2.0*k*a/L*sign(zz);
    p.y += k*a*a; n = normalize(vec3(n.x, n.y+sl*n.z, n.z-sl*n.y));
  }`;
export const skiFS = (artV, baseV) => `
vec2 skiAt(vec3 p){ return vec2(p.z-${f(SKI.mid)}, (p.x > 0.0 ? 1.0 : -1.0)*${f(BX)}-p.x); } // metres ahead of the boot, metres to the right
void skiDeck(inout Surf s){
  const vec2 K = vec2(${f(1 / (2 * TIP))},${f(1 / 0.145)}); s.sheen = 0.0; s.rough = 0.34; s.spec = 0.04; vec2 q = skiAt(P); bool left = P.x > 0.0;
  vec2 dx = vec2(dBx.z,-dBx.x), dy = vec2(dBy.z,-dBy.x);
  if (vPart == ${PART.top}) { const vec2 H = vec2(1.0,${f(artV / 2)}); vec2 uv = (q*K+0.5)*H; uv.y += left ? 0.0 : H.y; s.a = textureGrad(uArt,uv,dx*K*H,dy*K*H).rgb; s.coat = 0.6; }
  else if (vPart == ${PART.base}) { const vec2 H = vec2(1.0,${f(artV / 2)}), F = vec2(K.x,-K.y); vec2 uv = (q*F+0.5)*H; uv.y += ${f(baseV)}+(left ? 0.0 : H.y); s.a = textureGrad(uArt,uv,dx*F*H,dy*F*H).rgb; s.coat = 0.35; }
  else { float up = vX.w; s.metal = 1.0-up; s.a = mix(vec3(0.62,0.63,0.65),uPal[13]*0.5,up); s.rough = mix(0.32,0.5,up); }
}
void skiBoot(inout Surf s){
  vec3 q = vec3(abs(P.x)-${f(BX)},P.y,P.z); s.a = uPal[12]; s.rough = 0.36; s.spec = 0.045; s.sheen = 0.0; s.coat = 0.35; vec3 dark = uPal[13];
  float cuff = 0.101-0.32*q.z-q.y, over = abs(q.x-0.006)-0.018*smoothstep(0.02,0.16,q.z);
  s.a = mix(s.a,dark,fill(cuff)); s.h -= 0.0022*groove(cuff,0.0028);                            // the upper shell over the lower one
  float flap = q.x*sign(P.x)*sign(P.x)-0.010; if (B.y > 0.15 && cuff > 0.0) { s.h -= 0.0016*groove(flap,0.0024); s.a *= 1.0-0.25*line(flap,0.0012); }  // where it overlaps
  float toe = 0.128-q.z+0.30*max(q.y-0.03,0.0); s.h -= 0.0010*groove(toe,0.0022); s.a = mix(s.a,uCut == 3 ? ACCENT : uCut == 2 ? SECOND : uPal[0],band(-0.012,-0.004,toe)*step(0.026,q.y));
  float rib = abs(q.x)-0.018; if (q.z < -0.060) { s.a = mix(s.a,dark*0.7,fill(rib)); s.h -= 0.0014*groove(rib,0.002); }
  float so = fill(q.y-0.0235); s.a = mix(s.a,vec3(0.026,0.027,0.030),so); s.rough = mix(s.rough,0.75,so); s.coat *= 1.0-so; s.h -= 0.0012*groove(q.y-0.0235,0.0016); s.h -= 0.0016*step(0.35,abs(fract(q.z/0.016)-0.5))*fill(q.y-0.010)*fine;
  float piv = length(vec2(q.z+0.012,q.y-0.102)); s.a = mix(s.a,vec3(0.34),fill(piv-0.0085)); s.h += 0.0014*raised(piv-0.0085); s.h -= 0.0010*line(q.y-0.102+q.z+0.012,0.0012)*fill(piv-0.006);
}
void polePart(inout Surf s){
  float m = vX.x, y = vX.y; s.sheen = 0.0; s.spec = 0.05;
  if (m < 0.5) { s.a = mix(uPal[13],uPal[0],smoothstep(0.62,0.625,y)*(1.0-smoothstep(0.80,0.805,y))); s.a = mix(s.a,uPal[1],line(y-0.612,0.006)+line(y-0.815,0.006)); s.rough = 0.30; s.coat = 0.5; }
  else if (m < 1.5) { s.a = vec3(0.028,0.029,0.033); s.rough = 0.72; s.a = mix(s.a,uCut == 2 ? SECOND : ACCENT,smoothstep(${f(POLE.reach + POLE.top - 0.026)},${f(POLE.reach + POLE.top - 0.024)},y)); }
  else if (m < 2.5) { s.a = uCut == 1 ? SECOND : uCut == 2 ? SECOND : ACCENT; s.rough = 0.5; }
  else if (m < 3.5) { float steel = 1.0-smoothstep(0.052,0.054,y); s.a = mix(vec3(0.030),vec3(0.60,0.61,0.63),steel); s.metal = steel; s.rough = 0.35; }
  else { s.a = uPal[4]*0.7+0.01; s.rough = 0.85; s.sheen = 0.2; }
}`;
