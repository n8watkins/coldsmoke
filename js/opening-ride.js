// The ride behind the loading picture: one slope, one line down it, four jumps, the camera that films it and the snow that flies. No physics
// and no page: the line is drawn beforehand, so whoever rides it lands every time, and every number can be asked for at any second (tests do).
//
// The slope repeats itself after SPAN metres, and so does the film. `s` is metres down the hill, z = -s, x to the right, as in the game.
import { rng, sat, smooth, lerp, clamp, norm, cross, add, sub, mul, lookAt, perspective, mat4Mul, qframe, qaxis, qmul, qrot, qslerp } from './math.js';

const { sin, cos, abs, min, max, floor, exp, sqrt, PI } = Math, TAU = PI * 2, G = 9.8;
export const SPAN = 560, PACE = 14, FALL = 0.30, SUN = norm([-0.74, 0.40, 0.42]); // metres a second down the hill; how steep; low, from the side and a little from above
// at: the lip. high, run: of the kicker. spin, flip: whole turns, + to the left and + backwards. slow: how far time is held back up there. show: how far the
// board is laid over on top of what the grab does to it, - with its base to the right, where the camera is. mate: what the friend does over the same lip.
export const JUMPS = [
  { at: 44, high: 1.9, run: 10, spin: 1, flip: 0, grab: 'indy', slow: 0.35, show: 0, mate: { spin: 0, flip: 0, grab: 'melon', show: 0 } },
  { at: 132, high: 2.6, run: 12, spin: 1, flip: 0, grab: 'japan', slow: 0.5, show: 0, mate: { spin: 0, flip: 0, grab: 'method', show: 0 } },
  { at: 244, high: 2.8, run: 12, spin: 0, flip: 1, grab: 'melon', slow: 0.5, show: 0, mate: { spin: -1, flip: 0, grab: 'indy', show: 0 } },
  { at: 358, high: 2.8, run: 12, spin: 0, flip: 0, grab: 'indy', slow: 0.55, show: -0.55, mate: { spin: 0, flip: 1, grab: 'melon', show: 0 } },
  { at: 470, high: 2.8, run: 12, spin: -2, flip: 0, grab: 'tail', slow: 0.45, show: 0, mate: { spin: 0, flip: 0, grab: 'nose', show: 0 } },
];
export const START = 24; // where the film begins: a turn, and over the lip a second and a half later
const round = (s) => s - SPAN * floor(s / SPAN), wave = (s, n, by = 0) => sin(TAU * n * s / SPAN + by); // n whole waves on the way down
const drift = (s) => 3.2 * wave(s, 2, 0.6) + 1.1 * wave(s, 5, 2);
// Turns are as wide as there is room for between one jump and the next.
function swing(s) {
  s = round(s); let k = 1;
  for (const j of JUMPS) for (const o of [0, SPAN]) k = min(k, max(smooth(j.at - 12, j.at - 27, s - o), smooth(j.at + 25, j.at + 39, s - o)));
  return k;
}
export const line = (s) => drift(s) + swing(s) * (3.3 + 0.7 * wave(s, 3, 1)) * sin(TAU * (14 * s / SPAN + 0.10 * wave(s, 3)) + 0.5);
// Goes smoothly from one row of a list to the next: [where, value, value ...], all the way round.
const between = (rows, s, k) => { let i = 0; while (s >= rows[i + 1][0]) i++; return lerp(rows[i][k], rows[i + 1][k], smooth(rows[i][0], rows[i + 1][0], s)); };
// The friend. How many metres behind (or, below nought, ahead), always on the side the camera is not on when one goes by the other. They never brake for it: it is in the way they are made to go.
const LAG = [[0, 4.2], [24, 2.9], [66, 3.2], [97, -3.4], [109, -2.4], [125, -4.0], [136, -2.4], [174, -4.6], [199, -4.6], [235, 3.1], [277, 3.3], [284, 4.5], [327, 4.7], [338, 2.6], [376, 2.9], [415, -4.8], [428, -2.4], [459, 2.9], [497, 3.2], [505, 4.6], [560, 4.2]];
// Their way: 0 beside ours, a little to the left of every turn, 1 the other way round in every turn, though not as far, so that the tracks cross.
const CROSS = [[0, 0], [172, 0], [178, 1], [194, 0], [278, 0], [298, 1], [322, 1], [338, 0], [500, 0], [520, 1], [560, 0]];
export const lag = (s) => between(LAG, round(s), 1);
const beside = (s) => { const x = line(s), k = between(CROSS, round(s), 1); return lerp(x - 2.9, drift(s) - 0.45 * (x - drift(s)), k); };
// The slope without the kickers.
function hill(x, s) {
  const side = x - drift(s), out = max(abs(side) - 9, 0), edge = max(-side - 21 + 6 * wave(s, 3, 2), 0); // to their left the hill ends, and one sees across the valley
  return -FALL * s + 0.85 * wave(s, 6, 1) + 0.35 * wave(s, 11) + (side > 0 ? 0.0105 * out * out / (1 + out * 0.012) : 0) - 0.72 * edge * edge / (edge + 26) + (0.10 + 0.02 * min(out, 20)) * (sin(x * 0.42 + 2 * wave(s, 9)) * wave(s, 31, x * 0.11) + 0.6 * wave(s, 53, x * 0.31));
}
// on: as if every kicker went on past its lip. That is what a board feels that has its nose out in the air already.
export function ground(x, s, on = false) {
  const r = round(s); let y = hill(x, s);
  for (const j of JUMPS) for (const o of r > SPAN - 30 ? [0, SPAN] : [0]) {
    const a = r - o - j.at + j.run; if (a <= 0 || a >= j.run + (on ? 3 : 0.5)) continue; const c = x - drift(j.at) + 1.45, k = smooth(6.2, 3.4, abs(c)); // wide enough for two
    y += j.high * k * (a < j.run ? (a / j.run) ** 2 : on ? 1 + 2 * (a - j.run) / j.run : 1 - (a - j.run) / 0.5);
  }
  return y;
}
export function slopeAt(x, s, e = 0.5, on = false) { return norm([ground(x - e, s, on) - ground(x + e, s, on), 2 * e, ground(x, s + e, on) - ground(x, s - e, on)]); }

// The slope as it is painted: from corner to corner of a net, close together at a lip and where they ride. In a hollow that is a finger higher than `ground`, enough to swallow a board.
export const ROWS = [], COLS = [0];
for (let s = 0; s <= SPAN + 0.01; s += 1.4) if (!JUMPS.some((j) => s > j.at - j.run - 1 && s < j.at + 0.7)) ROWS.push(s);
for (const j of JUMPS) { for (let o = -j.run - 0.7; o < -0.9; o += 0.7) ROWS.push(j.at + o); for (const o of [-0.7, -0.35, 0, 0.1, 0.25, 0.5, 0.6]) ROWS.push(j.at + o); } ROWS.sort((a, b) => a - b);
for (let x = 0.7; x < 210; x += x < 13 ? 0.7 : 0.7 + (x - 13) * 0.09) COLS.push(x, -x); COLS.sort((a, b) => a - b);
const cellOf = (list, v) => { let a = 0, b = list.length - 1; while (b - a > 1) { const m = (a + b) >> 1; list[m] <= v ? a = m : b = m; } return a; };
export function snow(x, s) {
  const r = round(s), o = s - r, i = cellOf(ROWS, r), k = cellOf(COLS, x), s0 = ROWS[i], s1 = ROWS[i + 1], x0 = COLS[k], x1 = COLS[k + 1], u = (x - x0) / (x1 - x0), v = (r - s0) / (s1 - s0), b = ground(x1, s0), c = ground(x0, s1);
  return -FALL * o + (u + v < 1 ? b * u + c * v + ground(x0, s0) * (1 - u - v) : b * (1 - v) + c * (1 - u) + ground(x1, s1) * (u + v - 1));
}

// A way down: off each lip as the kicker sends them, and down where the snow comes up again.
class Way {
  constructor(line, tricks) {
    this.line = line; this.jumps = JUMPS.map((k, i) => {
      const j = { ...k, ...tricks?.(k), n: i }, x = line(j.at), y = ground(x, j.at), up = (y - ground(line(j.at - 0.2), j.at - 0.2)) / 0.2 * PACE; let t = 0.3;
      while (t < 4 && y + up * t - G / 2 * t * t > ground(line(j.at + PACE * t), j.at + PACE * t)) t += 1 / 240;
      return Object.assign(j, { y, up, long: t, end: j.at + PACE * t });
    });
  }
  flying(s) { const r = round(s); return this.jumps.find((j) => r >= j.at && r < j.end) || null; }
  heading(s) { const e = 0.35, a = this.line(s - e), b = this.line(s + e); return norm([b - a, ground(b, s + e, true) - ground(a, s - e, true), -2 * e]); }
  bend(s) { const e = 1.2, { line } = this; return (line(s + e) - 2 * line(s) + line(s - e)) / (e * e) * PACE * PACE / G; }
  // Where they are after s metres, with the turns of a trick left out: those are in One.
  place(s) {
    const j = this.flying(s), t = j ? (round(s) - j.at) / PACE : 0, x = this.line(s), low = ground(x, s);
    return { j, t, x, low, y: j ? j.y - FALL * (s - round(s)) + j.up * t - G / 2 * t * t : low };
  }
}
const OURS = new Way(line), THEIRS = new Way(beside, (j) => j.mate); JUMPS.forEach((j, i) => { j.end = OURS.jumps[i].end; });
export const flying = (s) => OURS.flying(s), place = (s) => OURS.place(s), mate = (s) => THEIRS.place(s - lag(s));

// How fast time goes there: slower high up.
export function tempo(s) { const j = flying(s), u = j && (round(s) - j.at) / (j.end - j.at); return j ? 1 - j.slow * smooth(0.08, 0.35, u) * smooth(0.97, 0.72, u) : 1; }

// How the camera stands to them, by where they are: round them in degrees (0 ahead, 90 on their right, 180 behind), how far, how high, how wide a lens.
const SHOTS = [
  [0, 30, 4.3, 0.9, 44], [14, 58, 4.2, 0.6, 44], [26, 83, 4.0, 0.4, 44], [46, 67, 4.4, 0.35, 44], [62, 67, 4.5, 0.5, 44], [76, 108, 4.2, 0.6, 48], [92, 150, 3.9, 0.7, 53], [118, 163, 3.9, 0.65, 54], [134, 156, 4.3, 0.5, 52], [149, 108, 5.0, 0.4, 45], [162, 111, 4.8, 0.6, 46],
  [178, 150, 4.0, 0.75, 54], [204, 155, 4.0, 0.75, 54], [226, 105, 4.6, 0.6, 46], [246, 63, 4.9, 0.4, 44], [262, 80, 5.0, 0.5, 44], [280, 30, 4.6, 0.9, 44], [300, 10, 4.4, 0.9, 44], [322, 38, 4.4, 0.8, 44], [342, 86, 4.6, 0.45, 44], [360, 76, 4.9, 0.35, 44], [380, 112, 4.8, 0.6, 46],
  [398, 154, 4.0, 0.7, 54], [430, 169, 4.0, 0.7, 54], [452, 102, 4.7, 0.5, 48], [472, 69, 4.8, 0.35, 44], [494, 71, 4.8, 0.5, 44], [511, 30, 4.6, 0.9, 44], [530, 11, 4.4, 0.9, 44], [548, 24, 4.4, 0.9, 44], [560, 30, 4.3, 0.9, 44],
];
function shot(s) {
  s = round(s); let i = 0; while (s >= SHOTS[i + 1][0]) i++;
  const n = SHOTS.length - 1, a = SHOTS[(i + n - 1) % n], b = SHOTS[i], c = SHOTS[i + 1], d = SHOTS[(i + 2) % n || n], t = (s - b[0]) / (c[0] - b[0]);
  return [1, 2, 3, 4].map((k) => { const m = (c[k] - a[k]) / 2 * 0.8, q = (d[k] - b[k]) / 2 * 0.8; return ((2 * t - 3) * t * t + 1) * b[k] + ((t - 2) * t + 1) * t * m + (3 - 2 * t) * t * t * c[k] + (t - 1) * t * t * q; });
}
const OPEN = 0.64, slim = (fov, tall) => Math.tan(fov / 2) * min(1.55, 0.9 / tall ** 0.55); // how far a lens may open for the friend; and half the height an upright page sees
// tall: how wide the page is for its height. On an upright one there is no room beside them, so it follows them more closely. It also turns to where the friend is, and opens until both fit,
// but not at the start, which has to look like the drawing.
export function lens(s, tall = 2) {
  const l = stand(s, tall); if (tall >= 1) return l;
  let side = 0, open = 0, n = 0; for (let o = -9; o <= 9; o += 3) { const w = 12 - abs(o), [a, b] = room(s + o, tall); side += w * a; open += w * b; n += w; } // nobody turns a camera as fast as they jump about
  const k = smooth(5, 13, abs(round(s) - START)) / n, { eye, look } = l, f = sub(look, eye), t = side * k;
  return { eye, look: [look[0] - f[2] * t, look[1], look[2] + f[0] * t], fov: 2 * Math.atan(Math.tan(l.fov / 2) * (1 + open * k)) };
}
// How far to the side that would be, for every metre ahead, and how much wider.
function room(s, tall) {
  const { eye, look, fov } = stand(s, tall), f = sub(look, eye), d = Math.hypot(f[0], f[2]), at = ({ x }, z) => { const a = x - eye[0], b = z - eye[2], far = (a * f[0] + b * f[2]) / d; return [(b * f[0] - a * f[2]) / d / max(far, 0.5), far]; };
  const [u, near] = at(place(s), -s), [v, far] = at(mate(s), lag(s) - s); if (far < 1.2) return [0, 0];
  const a = 0.75 / near, b = 0.75 / far, l = min(u - a, v - b), r = max(u + a, v + b), half = slim(fov, tall) * tall, wide = clamp((r - l) / 2, half, half / OPEN); return [clamp((l + r) / 2, u + a - wide, u - a + wide), wide / half - 1];
}
// But not where the friend goes by: from there one of them would hide the other.
const FRONT = [[0, 1], [64, 1], [78, 0], [96, 0], [106, 1], [190, 1], [202, 0], [226, 0], [238, 1], [434, 1], [442, 0], [448, 0], [456, 1], [560, 1]];
function stand(s, tall, front = between(FRONT, round(s), 1)) {
  let [round0, far, high, wide] = shot(s); if (tall < 1) round0 -= 0.75 * front * (round0 - 62) * smooth(175, 95, round0) * smooth(40, 66, round0); // and more from the front, where the friend is behind them and not beside the page
  const k = [-6, -3, 0, 3, 6].map((o) => place(s + o)), mid = (f) => (k[0][f] + 2 * k[1][f] + 3 * k[2][f] + 2 * k[3][f] + k[4][f]) / 9; // it does not go along with every turn
  const x = lerp(mid('x'), k[2].x, 0.35), y = lerp(mid('y'), k[2].y, 0.45), a = round0 * PI / 180, eye = [x + sin(a) * far, 0, -s - cos(a) * far], es = -eye[2];
  const lip = JUMPS.reduce((k, j) => k + j.high * 1.05 * smooth(-17, -7, round(s) - j.at) * smooth(5, -1, round(s) - j.at), 0); // beside a kicker as high as its lip, or it would be all one sees
  eye[1] = max(ground(eye[0], es), hill(eye[0], es) + lip) + max(high, 0.35) + 0.35 * max(0, y - mid('low')); // low over the snow, and only a part of the way up with them
  const lean = tall < 1 && !k[2].j ? 0.55 * sin(Math.atan(OURS.bend(s))) : 0; // a narrow page has to look at the body, which is far beside the board in a turn
  return { eye, look: [lerp(x, k[2].x, tall < 1 ? 1 : 0.75) + lean, lerp(y, k[2].y, 0.92) + 0.95, -s - (tall < 1 ? 0.15 : 0.4)], fov: wide * PI / 180 };
}

// Where the trees stand. Not where they ride or fly, not in the lens, and none between the two: there is always something going on that one would miss.
export function plant(seed = 7) {
  const r = rng(seed), trees = [], path = []; for (let s = -20; s < SPAN + 22; s++) { const p = place(s), { eye } = lens(s); path.push([p.x, s, eye[0], -eye[2], beside(s), p.y, eye]); }
  const slim = path.map(([, s]) => { const { eye } = stand(s, 0.5, 1); return [eye[0], -eye[2], eye]; });
  const near = (x, s, wide, brief) => {
    if (abs(x - drift(s)) > 16) return false; let hides = 0;
    for (let i = floor(s) + 6; i < floor(s) + 34; i++) {
      const [px, ps, ex, es, fx] = path[i]; if ((x - px) ** 2 + (s - ps) ** 2 < (brief ? 2.0 : 2.7) ** 2 || (x - fx) ** 2 + (s - ps) ** 2 < 2.0 ** 2 || (x - ex) ** 2 + (s - es) ** 2 < (wide + 0.75) ** 2 || (x - slim[i][0]) ** 2 + (s - slim[i][1]) ** 2 < (wide + 0.75) ** 2) return true;
      const dx = px - ex, ds = ps - es, t = clamp(((x - ex) * dx + (s - es) * ds) / (dx * dx + ds * ds), 0, 1); if ((ex + dx * t - x) ** 2 + (es + ds * t - s) ** 2 < (wide * 0.7 + 0.35) ** 2 && ++hides > (brief ? 7 : 3)) return true;
    }
    return false;
  };
  const put = (x, s, h, brief) => { if (s < SPAN && !near(x, s, h * 0.17, brief)) trees.push({ x, s, y: ground(x, s) - 0.12, h, a: r() * TAU, k: r() }); };
  for (let i = 0; i < SPAN; i += 5.6) for (let side = -1; side < 2; side += 2) for (let o = 2.5; o < 190; o += 4.6 + o * 0.075) {
    const s = i + r() * 5.6, x = drift(s) + side * (o + r() * (4 + o * 0.07)), thick = smooth(5, 24, o) * 0.62 + 0.22 + 0.34 * wave(s, 5, x * 0.09) - (side < 0 ? 0.30 : 0);
    if (r() < thick) put(x, s, (3.2 + 6.4 * r() * r() + 4.5 * smooth(8, 30, o)) * (0.8 + 0.4 * r()));
  }
  for (let s = 6; s < SPAN; s += 2) { const e = 3, a = line(s - e), b = line(s), c = line(s + e); if ((b - a) * (c - b) < 0 && swing(s) > 0.75) { put(drift(s) - (b - drift(s)) * 0.12, s, 3 + 2.2 * r(), true); s += 8; } } // one inside every turn, to go round
  return trees.filter((t) => { // taken away afterwards, so that all the others stay where they are
    if (abs(t.x - drift(t.s)) > 16) return true; for (let i = max(floor(t.s) + 6, 0); i < floor(t.s) + 34 && i < path.length; i++) for (const eye of [path[i][6], slim[i][2]]) for (const up of [0.3, 1, 1.7]) if (crosses(eye, [path[i][0], path[i][5] + up, -path[i][1]], t, 0.35)) return false;
    return true;
  });
}

export const FLAKES = 1500, STRIDE = 8; // x y z size, alpha, 0 a cloud or 1 a grain, a number of its own, the snow under it
// The takes of the flip book, each from a tripod that turns after them: from where to where they ride meanwhile, where it stands (metres to the right of the way, down the hill, over the snow)
// and how wide a lens. Each ends in the middle of something, and the next begins in the middle of something: that is where a cut does not hurt.
export const TAKES = [
  { from: 222.5, to: 246.5, eye: [-3.5, 216, 1.8], fov: 33 }, // past it and away in a hard turn, up the kicker and off it. The shortest, as it is the one everybody waits for
  { from: 357.6, to: 385.5, eye: [2.5, 394, 1.2], fov: 22 }, // off the lip, a hand on the board, and down
  { from: 290, to: 322.5, eye: [2, 328, 1.5], fov: 25 }, // turn after turn towards the lens, until they are so close that they must be past it with the next picture
];
// Points a lens. at: where in the picture its middle belongs. Upright pages see a little more to the sides than they would.
export function aim({ eye, look, fov, exact }, tall, at, t = 0) {
  const sway = t ? [sin(t * 2.3) * 0.012 + sin(t * 5.1) * 0.005, sin(t * 2.9 + 1) * 0.011 + sin(t * 6.3) * 0.005, 0] : [0, 0, 0], see = lookAt(add(eye, sway), look, [0, 1, 0]);
  const wide = tall < 1 && !exact ? 2 * Math.atan(Math.tan(fov / 2) * min(1.55, 0.9 / tall ** 0.55)) : fov, to = (n, f) => { const m = perspective(wide, tall, n, f); m[8] = -at[0]; m[9] = -at[1]; return mat4Mul(m, see); };
  return { eye, see, wide, vp: to(0.12, 900), far: to(30, 4000) };
}
// Where somebody is in such a picture: middle and half the height of a square round them, -1 to 1, or null when they are out of it, unless any will do.
export function find(p, { vp: m, wide }, tall, any = false) {
  const [x, y, d] = [0, 1, 3].map((r) => m[r] * p[0] + m[r + 4] * (p[1] + 0.8) + m[r + 8] * p[2] + m[r + 12]), half = 2.1 / (d * Math.tan(wide / 2)); return !any && (d < 1.1 || max(abs(x / d) * tall - tall, abs(y / d) - 1) > half * 0.6) ? null : [x / d, y / d, half];
}
// Whether a tree does, or comes that near to it.
const crosses = ([ex, ey, ez], [x, y, z], t, near = 0) => { const dx = x - ex, dz = z - ez, ax = t.x - ex, az = -t.s - ez, u = clamp((ax * dx + az * dz) / (dx * dx + dz * dz), 0, 1), up = (ey + (y - ey) * u - t.y) / t.h; return u < 0.98 && up < 1 && (ax - dx * u) ** 2 + (az - dz * u) ** 2 < (t.h * 0.2 * (1 - max(up, 0)) + near) ** 2; };
// Whether anything of the slope or a tree stands between a lens and somebody.
export function hidden([ex, ey, ez], [x, y, z], trees) {
  const dx = x - ex, dy = y - ey, dz = z - ez; for (let u = 0.03; u < 0.985; u += 0.02) if (ground(ex + dx * u, -(ez + dz * u)) > ey + dy * u - 0.03) return true;
  return trees.some((t) => crosses([ex, ey, ez], [x, y, z], t));
}
// One take, worked out for a page: `spots`, where they are at each picture; `lens`, for one wide picture of everything that is seen in the take; `size`, how many pages that is, across and up; and
// `pan`, what of it the page shows at each picture, [left, top, how much larger], in pages. The slope is painted once and moved behind them, and they are never out of it. The lens closes in while they are far away.
export function plan({ from, to, eye: [o, es, h], fov }, tall, at, rate) {
  const spots = []; for (let s = from; s < to; s += PACE * tempo(s) / rate) spots.push(s);
  const ex = drift(es) + o, eye = [ex, ground(ex, es) + h, -es], us = spots.map((s) => { const { x, y } = place(s); return [x, y + 0.85, -s]; }), look = add(eye, add(norm(sub(us[0], eye)), norm(sub(us.at(-1), eye)))), see = lookAt(eye, look, [0, 1, 0]);
  const half = Math.tan(fov * PI / 360) * (tall < 1 ? min(1.55, 0.9 / tall ** 0.55) : 1), at2 = ([x, y, z]) => { const [a, b, c] = [0, 1, 2].map((r) => see[r] * x + see[r + 4] * y + see[r + 8] * z + see[r + 12]); return [-a / c, -b / c, -c]; }, flat = us.map(at2), near = min(...flat.map((p) => p[2]));
  if (tall < 1) spots.forEach((s, i) => { // an upright page is narrow for two: it looks to the side where the friend is, and opens up until there is room for both
    const f = mate(s), [u, , d] = at2([f.x, f.y, lag(s) - s]), q = flat[i], gap = d > 1 ? (u - q[0]) / 2 : 0, body = 1.45 / min(q[2], max(d, 1)), widest = half * tall / OPEN; q[3] = max(OPEN, half * tall / (min(abs(gap), widest) + body)); q[0] += clamp(gap, body - widest, widest - body);
  });
  const calm = (k, wide) => flat.map((_, i) => { let sum = 0, n = 0; for (let q = -wide; q <= wide; q++) { const w = wide + 1 - abs(q), j = i + q, e = flat.length - 1; n += w; sum += w * (j < 0 ? 2 * flat[0][k] - flat[-j][k] : j > e ? 2 * flat[e][k] - flat[2 * e - j][k] : flat[j][k]); } return sum / n; }); // nobody turns a camera as fast as they jump about
  const u = calm(0, 3), v = calm(1, 4), d = calm(2, 6), both = tall < 1 && calm(3, 3), rows = u.map((x, i) => { const z = min(sqrt(max(d[i], near) / near), both ? max(both[i], OPEN) : 9), hh = half / z; return [x - (at[0] + 1) * hh * tall, x + (1 - at[0]) * hh * tall, v[i] - (at[1] + 1) * hh, v[i] + (1 - at[1]) * hh, z]; });
  const [l, r, b, t] = [min(...rows.map((q) => q[0])), max(...rows.map((q) => q[1])), min(...rows.map((q) => q[2])), max(...rows.map((q) => q[3]))], w = (r - l) / 2, up = (t - b) / 2;
  return { spots, lens: { eye, look, fov: 2 * Math.atan(up), exact: true }, at: [-(l + r) / 2 / w, -(b + t) / 2 / up], tall: w / up, size: [w / half / tall, up / half], pan: rows.map((q) => [(l - q[0]) / (2 * half * tall) * q[4], (q[3] - t) / (2 * half) * q[4], q[4]]) };
}

// What touches the snow, in the space of its bone in pose.js: a board, or one ski after the other. [bone, along, up, across, how much of the nose's bend it takes, 0 nose or 1 tail, may be in the snow]
const tip = (a, from, long) => (max(abs(a) - from, 0) / long) ** 2, SOLE = { board: [], ski: [] }, FLAT = { board: 14, ski: 14 }; // FLAT: which two of them are the two edges in the middle
for (const a of [-0.76, -0.68, -0.60, -0.52, -0.40, -0.27, -0.13, 0, 0.13, 0.27, 0.40, 0.52, 0.60, 0.68, 0.76]) for (const side of [-1, 1]) {
  const u = abs(a), up = u < 0.52 ? 0 : 0.066 * ((u - 0.52) / 0.26) ** 1.85, wide = u < 0.575 ? 0.1265 + 0.0235 * (u / 0.575) ** 2 : 0.15 * max(0, 1 - ((u - 0.575) / 0.205) ** 2.35) ** 0.49; SOLE.board.push([0, a, up, side * wide, tip(a, 0.35, 0.43), a > 0 ? 0 : 1, 1]);
}
for (const a of [-0.34, -0.27, -0.20, 0.20, 0.27, 0.34]) for (const [z, y] of [[-0.165, 0.040], [-0.145, 0.013], [0.135, 0.013], [0.200, 0.040]]) SOLE.board.push([0, a, y, z, 0, 0, 0]); // heels and toes, further out than the edge
for (const s of [1, -1]) for (const a of [-0.84, -0.74, -0.62, -0.50, -0.37, -0.25, -0.12, 0, 0.12, 0.25, 0.37, 0.50, 0.62, 0.74, 0.84]) for (const side of [-1, 1]) {
  const u = abs(a), up = (u < 0.6 ? 0 : (a > 0 ? 0.100 : 0.076) * ((u - 0.6) / 0.26) ** 1.75) - 0.052, wide = u > 0.8 ? 0.02 : u > 0.7 ? 0.055 : 0.047 + 0.016 * (u / 0.65) ** 2; SOLE.ski.push([s > 0 ? 25 : 39, s * 0.158 + side * wide, up, 0.045 + a, tip(a, 0.24, 0.62), (s > 0 ? 0 : 2) + (a > 0 ? 0 : 1), 1]);
}
for (const s of [1, -1]) for (const z of [-0.12, 0.05, 0.22]) for (const side of [-1, 1]) SOLE.ski.push([s > 0 ? 25 : 39, s * 0.158 + side * 0.065, -0.008, z, 0, 0, 0]);
const SNOW = { heightAt: (x, z) => ground(x, -z) }, STEP = 1 / 3, TAIL = 0.80, KEEP = 240; // metres between two marks in the snow, from the middle of a board to its end, how many marks are kept

// Somebody on their way: where, how they stand, and the track they leave.
class One {
  constructor(way, gear) {
    this.R = { mode: 'ground', t: 0, time: 0, pos: [0, 0, 0], vel: [0, 0, -PACE], speed: PACE, q: [0, 0, 0, 1], n: [0, 1, 0], d: 0, u: 0, groundY: 0, height: 0, edge: 0, toe: 0, wobble: 0, carve: 0, slip: 0, crouch: 0, absorb: 0, tuck: 0, brake: 0, wave: 0, cheer: 0,
      look: null, gear, joy: null, yay: -1, show: 0, rest: null, restWas: null, restT: 0, isSwitch: false, surface: 'powder', powder: 0, air: { t: 0, eta: 0, apex: 0, spin: 0, flip: 0, spinRate: 0, flipRate: 0, grab: null, big: true, now: 0, off: 0 }, grind: { kind: '', t: 0, style: '', balance: 0 }, crash: {}, glance: 0, boost: 0, boosting: false };
    this.way = way; this.s = 0; this.trail = []; this.lanes = gear === 'ski' ? [-0.15, 0.15] : [0]; this.due = [0, 0]; this.dug = 0;
  }
  at(s) { this.s = s; this.trail.length = 0; this.dug = Math.ceil((s - TAIL) / STEP) - KEEP; this.pose?.reset(); this.state(0); this.solve(1 / 60); this.mark(); }
  state(dt) {
    const { R, s, way } = this, { j, t, x, low, y } = way.place(s), at = (p) => qframe(slopeAt(way.line(p), p, 0.6, true), way.heading(p));
    const mode = j ? 'air' : 'ground'; R.t = R.mode === mode ? R.t + dt : 0; R.mode = mode; R.time += dt;
    R.pos = [x, y, -s]; R.d = s; R.groundY = low; R.height = y - low; R.n = slopeAt(x, s, 0.6, !j); const dir = way.heading(s), bend = way.bend(s);
    R.vel = mul(dir, PACE / max(-dir[2], 0.3)); if (j) R.vel[1] = j.up - G * t; R.speed = Math.hypot(...R.vel);
    R.edge = R.toe = j ? 0 : clamp(Math.atan(bend) / 0.95, -1, 1); R.carve = sat(abs(bend) * 0.9); R.slip = 0.25 * abs(R.edge);
    const lip = min(...way.jumps.map((k) => { const o = k.at - round(s); return o < 0 ? 99 : o; })); R.crouch = j ? 0 : smooth(13, 3, lip); R.tuck = 0;
    const f = 1.6; R.absorb = j || lip < 14 ? 0 : clamp((ground(way.line(s + f), s + f) - 2 * low + ground(way.line(s - f), s - f)) / (f * f) * PACE * PACE / G * 0.35, -0.6, 0.6);
    if (!j) { R.q = at(s); R.air.grab = null; return; }
    // The tail is the last to leave the lip, the nose the first to come down: until then, and from then on, the board does as the snow does.
    const u = t / j.long, v = sat((t - TAIL / PACE) / (j.long - 2.2 * TAIL / PACE)), turn = lerp(v, v * v * (3 - 2 * v), 0.6), on = u > 0.14 && u < 0.80, o = s - round(s), up = sin(PI * v);
    R.q = qslerp(at(o + j.at - 0.01), at(o + j.end + 0.1), smooth(0, 1, v)); const from = qrot(R.q, [0, 0.9, 0]);
    if (j.flip) R.q = qmul(R.q, qaxis([0, 0, 1], TAU * j.flip * turn)); if (j.spin) R.q = qmul(qmul(R.q, qaxis([0, 1, 0], TAU * j.spin * turn)), qaxis([0, 0, 1], 0.35 * up));
    if (j.show) R.q = qmul(R.q, qaxis([1, 0, 0], j.show * up * up)); if (j.grab === 'method') R.q = qmul(qmul(R.q, qaxis([1, 0, 0], -0.62 * up)), qaxis([0, 1, 0], 0.5 * up));
    R.pos = add(R.pos, sub(from, qrot(R.q, [0, 0.9, 0]))); // they turn about the middle of the body, not about the board
    Object.assign(R.air, { t, eta: j.long - t, apex: j.up / G, spin: TAU * j.spin * turn, flip: TAU * j.flip * turn, grab: on ? { id: j.grab, name: j.grab, t: (u - 0.14) * j.long, tweak: smooth(0.2, 0.45, u) } : null });
  }
  // The body knows the snow only roughly. So whatever they stand on is measured against the snow as it is painted, and all of them lifted or let down by what is missing:
  // on the ground it lies on, only the edge that bites is in it; in the air nothing is, which is all there is to say about the tail on the lip and the nose at the other end.
  settle() {
    const { pose, R } = this, { m, origin: o } = pose, ski = R.gear === 'ski', bends = ski ? pose.bends : pose.flex, k = R.mode === 'ground' ? 1 : 0, all = SOLE[ski ? 'ski' : 'board'];
    const gap = ([bone, a, up, across, soft, end], bent) => {
      const b = bone * 12, y = up + soft * bent, h = m[b + 4] * a + m[b + 5] * y + m[b + 6] * across + m[b + 7], x = o[0] + m[b] * a + m[b + 1] * y + m[b + 2] * across + m[b + 3], z = o[2] + m[b + 8] * a + m[b + 9] * y + m[b + 10] * across + m[b + 11];
      return o[1] + h - snow(x, -z);
    };
    const mid = FLAT[ski ? 'ski' : 'board'], roll = abs(gap(all[mid], 0) - gap(all[mid + 1], 0)) / (ski ? 0.094 : 0.253), bite = k ? 0.024 * smooth(0.12, 0.5, roll) : -0.010; let low = 9; for (const p of all) if (p[4] < 0.2) low = min(low, gap(p, bends[p[5]]) + (p[6] ? bite : -0.003));
    const lift = k ? -low : max(-low, 0); o[1] += lift; const more = [0, 0, 0, 0]; for (const p of all) if (p[4] >= 0.2) { const g = gap(p, bends[p[5]]) + (k ? 0.012 : -0.008); if (g < 0) more[p[5]] = max(more[p[5]], min(-g / p[4], 0.09)); } // in a hollow the ends bend up
    for (let i = 0; i < bends.length; i++) bends[i] += more[i];
    low = 0; for (const p of all) if (p[4] >= 0.2) low = min(low, gap(p, bends[p[5]]) + (k ? 0.015 : -0.008)); o[1] -= low;
  }
  // One mark in the snow: five points across for each strip, each {x y z, normal, how deep}, or null where they flew. It only depends on where they have been.
  print(s) {
    const { way, lanes } = this; if (way.flying(s)) return null;
    const x = way.line(s), n = slopeAt(x, s, 0.5, true), a = norm(cross(way.heading(s), n)), lean = clamp(Math.atan(way.bend(s)) / 0.95, -1, 1), ski = lanes.length > 1, w = ski ? 0.075 : 0.13 + 0.10 * abs(lean), out = new Float32Array(35 * lanes.length); let k = 0;
    for (const lane of lanes) for (const [o, tilt, dip] of [[-1.5, 0, 0], [-0.8, 0.85, 0.35], [0, 0, 1], [0.8, -0.85, 0.35], [1.5, 0, 0]]) {
      const by = o * w + lane + (ski ? 0 : 0.07 * lean), px = x + a[0] * by, pz = -s + a[2] * by; out.set([px, snow(px, -pz) + 0.006, pz, n[0] + a[0] * tilt, n[1], n[2] + a[2] * tilt, dip], k); k += 7;
    }
    return out;
  }
  // Up to where the tail is, every third of a metre; `trail` ends with the mark right behind it.
  mark() {
    const { trail } = this, to = this.s - TAIL; trail.pop(); while (this.dug * STEP <= to) trail.push(this.print(this.dug++ * STEP)); while (trail.length >= KEEP) trail.shift(); trail.push(this.print(to));
  }
  // The slope starts again from the top.
  again(over) { this.s -= SPAN; this.dug -= SPAN / STEP; this.pose?.shift(over); for (const f of this.trail) if (f) for (let i = 0; i < f.length; i += 7) { f[i + 1] += over.y; f[i + 2] += SPAN; } }
  solve(dt) { if (!this.pose) return; this.pose.solve(this.R, dt, SNOW); this.settle(); }
}

export class Ride extends One {
  constructor({ gear = 'board' } = {}) {
    super(OURS, gear); this.mate = new One(THEIRS, gear);
    this.r = rng(3); this.time = 0; this.thick = 1;
    this.flakes = new Float32Array(FLAKES * STRIDE); this.free = 0; this.fly = new Float32Array(FLAKES * 6); // vx vy vz, age, how long, how much alpha at its best
    this.at(START);
  }
  // Whoever gets a body starts from the top of the film, as nobody has seen anything of it yet, and with a second behind them already: the snow of the last turn is still in the air.
  get pose() { return this.body; }
  set pose(p) { this.body = p; this.mate.pose = p && new p.constructor(); if (!p) return; this.at(START - PACE); while (this.s < START) this.step(1 / 60); this.time = 0; }
  at(s) { super.at(s); if (!this.fly) return; this.mate.at(s - lag(s)); this.fly.fill(0); this.flakes.fill(0); }
  // One step of the film. Returns what the slope has to be moved by when it starts again from the top, or null.
  step(dt) {
    const { mate } = this, real = dt; dt *= tempo(this.s);
    const was = [this.R.mode, mate.R.mode]; this.time += real; this.s += PACE * dt; let over = null;
    if (this.s >= SPAN) { over = { x: 0, y: FALL * SPAN, z: SPAN }; this.again(over); mate.again(over); for (let i = 0; i < FLAKES * STRIDE; i += STRIDE) { this.flakes[i + 1] += over.y; this.flakes[i + 2] += SPAN; this.flakes[i + 7] += over.y; } }
    mate.s = this.s - lag(this.s); for (const one of [this, mate]) { one.state(dt); one.solve(dt); one.mark(); }
    this.blow(dt, this, was[0], this.thick); this.blow(dt, mate, was[1], 0.45 * this.thick); this.drift(dt); return over;
  }

  // To exactly there, in few steps: from one picture of a flip book to the next.
  *to(s) { for (let left; (left = (s - this.s) / (PACE * tempo(this.s))) > 1e-4;) yield this.step(min(left, 1 / 30)); }

  // ---- snow in the air ----
  flake(p, v, size, alpha, long, grain = 0) {
    const i = this.free = (this.free + 1) % FLAKES, a = i * STRIDE, b = i * 6, { flakes, fly } = this;
    flakes[a] = p[0]; flakes[a + 1] = p[1]; flakes[a + 2] = p[2]; flakes[a + 3] = size; flakes[a + 4] = 0; flakes[a + 5] = grain; flakes[a + 6] = this.r(); flakes[a + 7] = ground(p[0], -p[2]);
    fly[b] = v[0]; fly[b + 1] = v[1]; fly[b + 2] = v[2]; fly[b + 3] = 0; fly[b + 4] = long; fly[b + 5] = alpha;
  }
  blow(dt, { R, due }, was, thick) {
    const { r } = this, some = () => r() * 2 - 1, fwd = norm(R.vel), right = norm(cross(fwd, R.n)), e = R.edge, k = abs(e), out = mul(right, e > 0 ? -1 : 1);
    if (R.mode === 'ground') { // off the edge that bites, from under the back foot, away from the middle of the turn. The snow has no wish to come along: most of it stays where it was thrown
      const each = [(16 + 120 * k * k) * thick, (40 + 420 * k * k) * thick];
      for (const g of [0, 1]) for (due[g] += each[g] * dt; due[g] > 1; due[g]--) {
        const p = add(R.pos, add(mul(fwd, -0.80 + 0.75 * r()), mul(out, 0.14 + 0.12 * r()))), hard = 0.35 + 0.65 * r(), v = add(mul(R.vel, 0.06 + 0.34 * r()), add(mul(out, (0.7 + 7.0 * k) * hard), [some() * 0.6, (0.6 + 4.4 * k) * hard, some() * 0.6]));
        p[1] += 0.05; g ? this.flake(p, mul(v, 1.15), 0.008 + 0.018 * r() * r(), 1, 0.5 + 0.8 * r(), 1) : this.flake(p, v, 0.10 + 0.16 * r() * (0.5 + k), 0.14 + 0.34 * k, 0.7 + 1.1 * r());
      }
    }
    if (was === 'air' && R.mode === 'ground') for (let i = 0; i < 170 * min(thick, 1); i++) { // down again: to both sides and behind
      const a = (r() < 0.5 ? 1 : -1) * (0.45 + 0.75 * r()) * PI / 1.5, g = i % 2, h = 0.4 + 0.6 * r(), side = sin(a) * (g ? 5.2 : 4.2) * h, v = add(add(mul(R.vel, 0.10 + 0.35 * r()), mul(right, side)), [0, 0.7 + (g ? 4.4 : 2.6) * r() * r(), 0]);
      this.flake(add(R.pos, add(mul(right, Math.sign(side) * (0.18 + 0.15 * r())), mul(fwd, -0.7 + 0.9 * r()))), v, g ? 0.010 + 0.02 * r() : 0.16 + 0.24 * r(), g ? 1 : 0.42, 0.7 + 1.1 * r(), g);
    }
  }
  drift(dt) {
    const { flakes, fly } = this, drag = [exp(-2.6 * dt), exp(-0.7 * dt)];
    for (let i = 0; i < FLAKES; i++) {
      const a = i * STRIDE, b = i * 6; if (!fly[b + 4]) continue; const age = fly[b + 3] += dt, u = age / fly[b + 4], g = flakes[a + 5]; if (u >= 1) { fly[b + 4] = 0; flakes[a + 4] = 0; continue; }
      for (let c = 0; c < 3; c++) { fly[b + c] *= drag[g]; if (c === 1) fly[b + 1] -= (g ? 7.5 : 1.5) * dt; flakes[a + c] += fly[b + c] * dt; }
      const low = ground(flakes[a], -flakes[a + 2]); flakes[a + 7] = low; if (flakes[a + 1] < low + 0.02) { flakes[a + 1] = low + 0.02; fly[b + 1] *= -0.1; if (g) fly[b + 4] = min(fly[b + 4], age + 0.05); }
      if (!g) flakes[a + 3] += dt * (1.0 * exp(-1.6 * age) + 0.12); flakes[a + 4] = fly[b + 5] * smooth(0, g ? 0.04 : 0.10, u) * (g ? 1 : (1 - u) * (1 - u * 0.4));
    }
  }
}
