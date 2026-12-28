// The ride behind the loading picture: one slope, one line down it, four jumps, the camera that films it and the snow that flies. No physics
// and no page: the line is drawn beforehand, so whoever rides it lands every time, and every number can be asked for at any second (tests do).
//
// The slope repeats itself after SPAN metres, and so does the film. `s` is metres down the hill, z = -s, x to the right, as in the game.
import { rng, sat, smooth, lerp, clamp, norm, cross, add, mul, lookAt, perspective, mat4Mul, qframe, qaxis, qmul, qslerp } from './math.js';

const { sin, cos, abs, min, max, floor, exp, PI } = Math, TAU = PI * 2, G = 9.8;
export const SPAN = 560, PACE = 14, FALL = 0.30, SUN = norm([-0.74, 0.40, 0.42]); // metres a second down the hill; how steep; low, from the side and a little from above
// at: the lip. high, run: of the kicker. spin, flip: whole turns, + to the left and + backwards. slow: how far time is held back up there.
export const JUMPS = [
  { at: 44, high: 1.9, run: 10, spin: 1, flip: 0, grab: 'indy', slow: 0.35 },
  { at: 176, high: 2.7, run: 12, spin: 0, flip: 0, grab: 'method', slow: 0.55 },
  { at: 318, high: 2.8, run: 12, spin: 0, flip: 1, grab: 'melon', slow: 0.5 },
  { at: 452, high: 2.8, run: 12, spin: -2, flip: 0, grab: 'tail', slow: 0.45 },
];
const round = (s) => s - SPAN * floor(s / SPAN), wave = (s, n, by = 0) => sin(TAU * n * s / SPAN + by); // n whole waves on the way down
const drift = (s) => 3.2 * wave(s, 2, 0.6) + 1.1 * wave(s, 5, 2);
// Turns are as wide as there is room for between one jump and the next.
function swing(s) {
  s = round(s); let k = 1;
  for (const j of JUMPS) for (const o of [0, SPAN]) k = min(k, max(smooth(j.at - 13, j.at - 34, s - o), smooth((j.end ?? j.at + 26) + 3, (j.end ?? j.at + 26) + 22, s - o)));
  return k;
}
export const line = (s) => drift(s) + swing(s) * (3.3 + 0.7 * wave(s, 3, 1)) * sin(TAU * (14 * s / SPAN + 0.10 * wave(s, 3)) + 0.5);
export function ground(x, s) {
  const r = round(s), side = x - drift(s), out = max(abs(side) - 9, 0), edge = max(-side - 21 + 6 * wave(s, 3, 2), 0); // to their left the hill ends, and one sees across the valley
  let y = -FALL * s + 0.85 * wave(s, 6, 1) + 0.35 * wave(s, 11) + (side > 0 ? 0.0105 * out * out / (1 + out * 0.012) : 0) - 0.72 * edge * edge / (edge + 26) + (0.10 + 0.02 * min(out, 20)) * (sin(x * 0.42 + 2 * wave(s, 9)) * wave(s, 31, x * 0.11) + 0.6 * wave(s, 53, x * 0.31));
  for (const j of JUMPS) for (const o of r > SPAN - 30 ? [0, SPAN] : [0]) {
    const a = r - o - j.at + j.run; if (a > 0 && a < j.run + 0.5) y += j.high * smooth(4.8, 1.9, abs(x - drift(j.at))) * (a < j.run ? (a / j.run) ** 2 : 1 - (a - j.run) / 0.5);
  }
  return y;
}
export function slopeAt(x, s, e = 0.5) { return norm([ground(x - e, s) - ground(x + e, s), 2 * e, ground(x, s + e) - ground(x, s - e)]); }
// Off the lip as the kicker sends them, and down where the snow comes up again.
for (const j of JUMPS) {
  const x = line(j.at), y = ground(x, j.at - 0.01), up = (y - ground(line(j.at - 0.6), j.at - 0.6)) / 0.59 * PACE; let t = 0.3;
  while (t < 4 && y + up * t - G / 2 * t * t > ground(line(j.at + PACE * t), j.at + PACE * t)) t += 1 / 240;
  Object.assign(j, { y, up, long: t, end: j.at + PACE * t });
}

const heading = (s) => { const e = 0.35, a = line(s - e), b = line(s + e); return norm([b - a, ground(b, s + e) - ground(a, s - e), -2 * e]); };
// How the camera stands to them, by where they are: round them in degrees (0 ahead, 90 on their right, 180 behind), how far, how high, how wide a lens.
const SHOTS = [
  [0, 78, 4.1, 0.6, 42], [26, 84, 4.2, 0.45, 42], [50, 92, 4.4, 0.4, 44], [74, 108, 4.8, 0.8, 44], [100, 150, 4.3, 1.7, 52], [136, 162, 4.4, 1.8, 54], [160, 122, 5.0, 0.8, 46], [186, 94, 5.0, 0.4, 44], [212, 80, 5.0, 0.7, 42],
  [240, 58, 4.2, 0.7, 44], [272, 66, 4.1, 0.6, 44], [304, 92, 4.9, 0.6, 44], [330, 98, 5.2, 0.4, 44], [352, 120, 5.0, 0.9, 46], [384, 156, 4.3, 1.8, 54], [414, 148, 4.4, 1.6, 52], [438, 110, 5.2, 0.6, 46], [466, 90, 5.0, 0.4, 44], [492, 78, 4.8, 0.7, 42], [526, 70, 4.1, 0.7, 42], [560, 78, 4.1, 0.6, 42],
];
function shot(s) {
  s = round(s); let i = 0; while (s >= SHOTS[i + 1][0]) i++;
  const n = SHOTS.length - 1, a = SHOTS[(i + n - 1) % n], b = SHOTS[i], c = SHOTS[i + 1], d = SHOTS[(i + 2) % n || n], t = (s - b[0]) / (c[0] - b[0]);
  return [1, 2, 3, 4].map((k) => { const m = (c[k] - a[k]) / 2 * 0.8, q = (d[k] - b[k]) / 2 * 0.8; return ((2 * t - 3) * t * t + 1) * b[k] + ((t - 2) * t + 1) * t * m + (3 - 2 * t) * t * t * c[k] + (t - 1) * t * t * q; });
}
export const flying = (s) => JUMPS.find((j) => { const r = round(s); return r >= j.at && r < j.end; }) || null;
// Where they are after s metres, with the turns of a trick left out: those are in Ride.
export function place(s) {
  const j = flying(s), t = j ? (round(s) - j.at) / PACE : 0, x = line(s), low = ground(x, s);
  return { j, t, x, low, y: j ? j.y - FALL * (s - round(s)) + j.up * t - G / 2 * t * t : low };
}
export function lens(s) {
  const [round0, far, high, wide] = shot(s), k = [-6, -3, 0, 3, 6].map((o) => place(s + o)), mid = (f) => (k[0][f] + 2 * k[1][f] + 3 * k[2][f] + 2 * k[3][f] + k[4][f]) / 9; // it does not go along with every turn
  const x = lerp(mid('x'), k[2].x, 0.35), y = lerp(mid('y'), k[2].y, 0.45), a = round0 * PI / 180, eye = [x + sin(a) * far, 0, -s - cos(a) * far];
  eye[1] = ground(eye[0], -eye[2]) + max(high, 0.35) + 0.35 * max(0, y - mid('low')) + JUMPS.reduce((k, j) => k + j.high * 1.05 * smooth(-17, -7, round(s) - j.at) * smooth(5, -1, round(s) - j.at), 0); // low over the snow, and only a part of the way up with them
  return { eye, look: [lerp(x, k[2].x, 0.7), lerp(y, k[2].y, 0.8) + 0.95, -s - 0.4], fov: wide * PI / 180 };
}

// Where the trees stand. Not where they ride or fly, not in the lens, and none that would hide them for longer than a blink.
export function plant(seed = 7) {
  const r = rng(seed), trees = [], path = []; for (let s = -20; s < SPAN + 22; s++) { const p = place(s), { eye } = lens(s); path.push([p.x, s, eye[0], -eye[2]]); }
  const near = (x, s, wide, brief) => {
    if (abs(x - drift(s)) > 16) return false; let hides = 0;
    for (let i = floor(s) + 6; i < floor(s) + 34; i++) {
      const [px, ps, ex, es] = path[i]; if ((x - px) ** 2 + (s - ps) ** 2 < (brief ? 2.0 : 2.7) ** 2 || (x - ex) ** 2 + (s - es) ** 2 < (wide + 0.75) ** 2) return true;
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
  return trees;
}

export const FLAKES = 1100, STRIDE = 8; // x y z size, alpha, 0 a cloud or 1 a grain, a number of its own, the snow under it
// Takes from a tripod: from where to where they ride meanwhile, where it stands and what it looks at (metres to the right of the way, down the hill, over the snow).
export const TAKES = [
  { from: 38, to: 72, eye: [9.2, 61.5, 0.8], look: [-1, 58.5, 2.0], fov: 50 }, // from the side, against the sun, with the summits behind
  { from: 113, to: 146, eye: [2.2, 144, 1.3], look: [-2.4, 126, 1.0], fov: 46 }, // turn after turn towards the lens
  { from: 174, to: 210, eye: [4, 206, 0.8], look: [-2.5, 192, 2.9], fov: 46 }, // over the lip and past it
];
// Points a lens. at: where in the picture its middle belongs. Upright pages see a little more to the sides than they would.
export function aim({ eye, look, fov }, tall, at, t = 0) {
  const sway = t ? [sin(t * 2.3) * 0.012 + sin(t * 5.1) * 0.005, sin(t * 2.9 + 1) * 0.011 + sin(t * 6.3) * 0.005, 0] : [0, 0, 0], see = lookAt(add(eye, sway), look, [0, 1, 0]);
  const wide = tall < 1 ? 2 * Math.atan(Math.tan(fov / 2) * min(1.55, 0.9 / tall ** 0.55)) : fov, to = (n, f) => { const m = perspective(wide, tall, n, f); m[8] = -at[0]; m[9] = -at[1]; return mat4Mul(m, see); };
  return { eye, see, wide, vp: to(0.12, 900), far: to(30, 4000) };
}
// Where somebody is in such a picture: middle and half the height of a square round them, -1 to 1, or null when they are out of it.
export function find(p, { vp: m, wide }, tall) {
  const [x, y, d] = [0, 1, 3].map((r) => m[r] * p[0] + m[r + 4] * (p[1] + 0.8) + m[r + 8] * p[2] + m[r + 12]), half = 1.9 / (d * Math.tan(wide / 2)); return d < 1.1 || max(abs(x / d) * tall - tall, abs(y / d) - 1) > half * 0.6 ? null : [x / d, y / d, half];
}
export const tripod = ({ eye, look, fov }) => { const at = ([o, s, h]) => { const x = drift(s) + o; return [x, ground(x, s) + h, -s]; }; return { eye: at(eye), look: at(look), fov: fov * PI / 180 }; };

export class Ride {
  constructor({ gear = 'board' } = {}) {
    this.R = { mode: 'ground', t: 0, time: 0, pos: [0, 0, 0], vel: [0, 0, -PACE], speed: PACE, q: [0, 0, 0, 1], n: [0, 1, 0], d: 0, u: 0, groundY: 0, height: 0, edge: 0, toe: 0, wobble: 0, carve: 0, slip: 0, crouch: 0, absorb: 0, tuck: 0, brake: 0, wave: 0, cheer: 0,
      look: null, gear, joy: null, yay: -1, show: 0, rest: null, restWas: null, restT: 0, isSwitch: false, surface: 'powder', powder: 0.7, air: { t: 0, eta: 0, apex: 0, spin: 0, flip: 0, spinRate: 0, flipRate: 0, grab: null, big: true, now: 0, off: 0 }, grind: { kind: '', t: 0, style: '', balance: 0 }, crash: {}, glance: 0, boost: 0, boosting: false };
    this.env = { heightAt: (x, z) => ground(x, -z) };
    this.r = rng(3); this.time = 0; this.s = 0; this.trail = []; this.thick = 1; this.due = [0, 0];
    this.flakes = new Float32Array(FLAKES * STRIDE); this.free = 0; this.fly = new Float32Array(FLAKES * 6); // vx vy vz, age, how long, how much alpha at its best
    this.at(2);
  }
  at(s) { this.s = s; this.trail.length = 0; this.fly.fill(0); this.flakes.fill(0); this.pose?.reset(); this.state(0); }
  // One step of the film. Returns what the slope has to be moved by when it starts again from the top, or null.
  step(dt) {
    const j = flying(this.s), u = j ? (round(this.s) - j.at) / (j.end - j.at) : 0, real = dt; if (j) dt *= 1 - j.slow * smooth(0.08, 0.35, u) * smooth(0.97, 0.72, u);
    const was = this.R.mode; this.time += real; this.s += PACE * dt; let over = null;
    if (this.s >= SPAN) { this.s -= SPAN; over = { x: 0, y: FALL * SPAN, z: SPAN }; this.pose?.shift(over); for (const f of this.trail) { f.y += over.y; f.z += SPAN; } for (let i = 0; i < FLAKES * STRIDE; i += STRIDE) { this.flakes[i + 1] += over.y; this.flakes[i + 2] += SPAN; this.flakes[i + 7] += over.y; } }
    this.state(dt); this.pose?.solve(this.R, dt, this.env);
    this.blow(dt, was); this.mark(); return over;
  }
  state(dt) {
    const { R, s } = this, { j, t, x, low, y } = place(s), dir = heading(s), e = 1.2, bend = (line(s + e) - 2 * x + line(s - e)) / (e * e) * PACE * PACE / G, n = slopeAt(x, s, 0.6);
    const mode = j ? 'air' : 'ground'; R.t = R.mode === mode ? R.t + dt : 0; R.mode = mode; R.time += dt;
    R.pos = [x, y, -s]; R.d = s; R.groundY = low; R.height = y - low; R.n = n;
    R.vel = mul(dir, PACE / max(-dir[2], 0.3)); if (j) R.vel[1] = j.up - G * t; R.speed = Math.hypot(...R.vel);
    R.edge = R.toe = j ? 0 : clamp(Math.atan(bend) / 0.95, -1, 1); R.carve = sat(abs(bend) * 0.9); R.slip = 0.25 * abs(R.edge);
    const lip = Math.min(...JUMPS.map((k) => { const o = k.at - round(s); return o < 0 ? 99 : o; })); R.crouch = j ? 0 : smooth(13, 3, lip); R.tuck = 0;
    const f = 1.6; R.absorb = j || lip < 14 ? 0 : clamp((ground(line(s + f), s + f) - 2 * low + ground(line(s - f), s - f)) / (f * f) * PACE * PACE / G * 0.35, -0.6, 0.6);
    if (!j) { R.q = qframe(n, dir); R.air.grab = null; return; }
    const u = t / j.long, turn = lerp(u, u * u * (3 - 2 * u), 0.55), at = (p) => qframe(slopeAt(line(p), p, 0.4), heading(p)), on = u > 0.14 && u < 0.80, o = s - round(s);
    R.q = qslerp(at(o + j.at - 0.6), at(o + j.end + 0.6), smooth(0, 1, u));
    if (j.flip) R.q = qmul(R.q, qaxis([0, 0, 1], TAU * j.flip * turn)); if (j.spin) R.q = qmul(qmul(R.q, qaxis([0, 1, 0], TAU * j.spin * turn)), qaxis([0, 0, 1], 0.35 * sin(PI * u)));
    if (j.grab === 'method') R.q = qmul(qmul(R.q, qaxis([1, 0, 0], -0.62 * sin(PI * u))), qaxis([0, 1, 0], 0.5 * sin(PI * u)));
    Object.assign(R.air, { t, eta: j.long - t, apex: j.up / G, spin: TAU * j.spin * turn, flip: TAU * j.flip * turn, grab: on ? { id: j.grab, name: j.grab, t: (u - 0.14) * j.long, tweak: smooth(0.2, 0.45, u) } : null });
  }

  // ---- snow in the air ----
  flake(p, v, size, alpha, long, grain = 0) {
    const i = this.free = (this.free + 1) % FLAKES, a = i * STRIDE, b = i * 6, { flakes, fly } = this;
    flakes[a] = p[0]; flakes[a + 1] = p[1]; flakes[a + 2] = p[2]; flakes[a + 3] = size; flakes[a + 4] = 0; flakes[a + 5] = grain; flakes[a + 6] = this.r(); flakes[a + 7] = ground(p[0], -p[2]);
    fly[b] = v[0]; fly[b + 1] = v[1]; fly[b + 2] = v[2]; fly[b + 3] = 0; fly[b + 4] = long; fly[b + 5] = alpha;
  }
  blow(dt, was) {
    const { R, r, flakes, fly } = this, some = () => r() * 2 - 1, fwd = norm(R.vel), right = norm(cross(fwd, R.n)), e = R.edge, k = abs(e), out = mul(right, e > 0 ? -1 : 1);
    if (R.mode === 'ground') { // off the edge that bites, away from the middle of the turn; most of it stays behind and hangs there
      const each = [(26 + 120 * k * k) * this.thick, 40 + 330 * k * k];
      for (const g of [0, 1]) for (this.due[g] += each[g] * dt; this.due[g] > 1; this.due[g]--) {
        const p = add(R.pos, add(mul(fwd, -0.75 + 1.0 * r()), mul(out, 0.13 + 0.1 * r()))), hard = 0.35 + 0.65 * r(), v = add(mul(R.vel, 0.42 + 0.3 * r()), add(mul(out, (0.6 + 5.6 * k) * hard), [some() * 0.7, (0.7 + 4.2 * k) * hard, some() * 0.7]));
        p[1] += 0.06; g ? this.flake(p, mul(v, 1.12), 0.010 + 0.020 * r() * r(), 0.95, 0.5 + 0.7 * r(), 1) : this.flake(p, v, 0.16 + 0.22 * r() * (0.5 + k), 0.16 + 0.34 * k, 0.7 + 1.1 * r());
      }
    }
    if (was === 'air' && R.mode === 'ground') for (let i = 0; i < 150; i++) { // down again
      const a = r() * TAU, g = i % 3 ? 0 : 1, h = 0.4 + 0.6 * r(), v = add(mul(R.vel, 0.5 + 0.35 * r()), [cos(a) * 3.4 * h, 0.9 + 3.4 * r() * r(), sin(a) * 3.4 * h]);
      this.flake(add(R.pos, [cos(a) * 0.3, 0.08, sin(a) * 0.3]), v, g ? 0.012 + 0.02 * r() : 0.25 + 0.35 * r(), g ? 0.95 : 0.5, 0.7 + 1.1 * r(), g);
    }
    const drag = [exp(-2.6 * dt), exp(-0.7 * dt)];
    for (let i = 0; i < FLAKES; i++) {
      const a = i * STRIDE, b = i * 6; if (!fly[b + 4]) continue; const age = fly[b + 3] += dt, u = age / fly[b + 4], g = flakes[a + 5]; if (u >= 1) { fly[b + 4] = 0; flakes[a + 4] = 0; continue; }
      for (let c = 0; c < 3; c++) { fly[b + c] *= drag[g]; if (c === 1) fly[b + 1] -= (g ? 7.5 : 1.5) * dt; flakes[a + c] += fly[b + c] * dt; }
      const low = ground(flakes[a], -flakes[a + 2]); flakes[a + 7] = low; if (flakes[a + 1] < low + 0.02) { flakes[a + 1] = low + 0.02; fly[b + 1] *= -0.1; if (g) fly[b + 4] = min(fly[b + 4], age + 0.05); }
      if (!g) flakes[a + 3] += dt * (0.85 * exp(-1.6 * age) + 0.12); flakes[a + 4] = fly[b + 5] * smooth(0, g ? 0.04 : 0.10, u) * (g ? 1 : (1 - u) * (1 - u * 0.4));
    }
  }
  // Where the board has been, every third of a metre: {x y z, to the right, how deep}. A gap (deep 0) where they flew.
  mark() {
    const { R, trail } = this, last = trail.at(-1), p = R.pos; if (last && (last.x - p[0]) ** 2 + (last.z - p[2]) ** 2 < 0.11) return;
    const a = norm(cross(norm(R.vel), R.n)); trail.push({ x: p[0], y: R.groundY, z: p[2], a, n: R.n, deep: R.mode === 'air' ? 0 : 1, lean: R.edge }); if (trail.length > 240) trail.shift();
  }
}
