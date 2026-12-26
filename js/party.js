// What the rider does when there is something to celebrate: at the bottom of a run, on the ledge when the wardrobe shows it, and for a moment
// after a jump worth showing off. One of these is picked in the wardrobe; `cheer`, both arms up, is what pose.js has always done.
//
// Like everything pose.js draws it is authored shapes and weights and a little movement on top, no keyframes. play(t, put, fx) says for the
// time t what the figure holds: put(shape, weight) lays one of SHAPES over it, fx takes what a shape cannot do. fx.flip and fx.lie turn the
// whole figure, board and all, head over heels about its middle or down onto its back about the heel edge (radians), fx.lift raises it
// (metres), fx.yaw turns the board under it, and fx.move(channel, by) nudges one channel, crisply. ride(t, put, fx) is the short one, on the
// move: only its arms count, the legs have a hill to ride.
import { TAU, clamp, smooth } from './math.js';

const { sin, cos, abs, max, PI } = Math;
export const RIDE = 1.9;    // how long it lasts on the move
const hold = (t, a, b, on = 0.25, off = 0.3) => smooth(a, a + on, t) * smooth(b, b - off, t);

// Channels are those of pose.js: hips, chest, hands from their own shoulder (left, up, ahead), elbows, fingers.
export const SHAPES = {
  bow: { px: -0.02, py: 0.86, pz: -0.13, yaw: 0.06, pitch: 0.98, roll: 0, cyaw: 0.06, cpitch: 0.62, croll: 0, lx: 0.40, ly: 0.06, lz: -0.20, rx: 0.10, ry: -0.24, rz: 0.24, le: 0.5, re: 0.45, lc: 0.05, rc: 0.3, hp: -0.25 },
  proud: { py: 0.94, pz: 0, pitch: -0.04, cpitch: -0.12, cyaw: 0.12, lx: 0.44, ly: 0.02, lz: 0.10, rx: -0.44, ry: 0.02, rz: 0.10, le: 0.35, re: 0.35, lc: 0.05, rc: 0.05, hp: 0.10 },
  pointL: { px: 0.04, py: 0.84, pitch: 0.06, cpitch: 0, cyaw: 0.55, croll: -0.14, roll: 0.05, lx: 0.30, ly: 0.42, lz: 0.10, rx: -0.10, ry: -0.42, rz: 0.10, le: 0.7, re: 0.9, lc: 0.55, rc: 0.9, hy: 0.25, hp: 0.1 },
  pointR: { px: -0.04, py: 0.84, pitch: 0.06, cpitch: 0, cyaw: -0.45, croll: 0.14, roll: -0.05, rx: -0.30, ry: 0.42, rz: 0.10, lx: 0.10, ly: -0.42, lz: 0.10, re: 0.7, le: 0.9, rc: 0.55, lc: 0.9, hy: -0.25, hp: 0.1 },
  roll: { py: 0.80, pitch: 0.16, cpitch: 0.10, cyaw: 0.05, lx: 0.02, ly: -0.10, lz: 0.32, rx: -0.02, ry: -0.10, rz: 0.32, le: 0.8, re: 0.8, lc: 0.9, rc: 0.9 },
  load: { py: 0.55, pz: -0.08, pitch: 0.60, cpitch: 0.32, lx: 0.24, ly: -0.36, lz: -0.20, rx: -0.26, ry: -0.36, rz: -0.24, le: 0.5, re: 0.5, lc: 0.7, rc: 0.7 },
  throw: { py: 0.95, pz: 0.02, pitch: -0.10, cpitch: -0.24, lx: 0.22, ly: 0.42, lz: 0.12, rx: -0.22, ry: 0.42, rz: 0.12, le: 0.8, re: 0.8, lc: 0.4, rc: 0.4, hp: 0.3 },
  ball: { py: 0.48, pz: -0.10, pitch: 0.74, cpitch: 0.55, lx: 0.12, ly: -0.36, lz: 0.26, rx: -0.12, ry: -0.36, rz: 0.26, le: 0.4, re: 0.4, lc: 0.7, rc: 0.7 },
  flat: { px: 0, py: 0.90, pz: -0.06, yaw: 0.02, pitch: 0.02, roll: 0, cyaw: 0.02, cpitch: -0.04, croll: 0, lx: 0.44, ly: -0.10, lz: -0.09, rx: -0.44, ry: -0.10, rz: -0.09, le: 0.6, re: 0.6, lc: 0.05, rc: 0.05, hy: 0, hp: 0.02 },
  guitar: { px: -0.03, py: 0.76, pz: -0.06, yaw: 0.10, pitch: 0.10, cyaw: 0.28, cpitch: -0.16, croll: 0.16, lx: 0.36, ly: -0.12, lz: 0.26, rx: 0.08, ry: -0.34, rz: 0.26, le: 0.45, re: 0.75, lc: 0.6, rc: 0.75, kn: 0.06, kt: 0.06, hp: 0.05 },
  wings: { lx: 0.46, ly: 0.10, lz: 0.02, rx: -0.46, ry: 0.10, rz: 0.02, le: 0.75, re: 0.75, lc: 0.05, rc: 0.05 },
  lasso: { lx: 0.10, ly: 0.44, lz: 0.08, rx: -0.20, ry: -0.36, rz: 0.10, le: 0.75, re: 0.6, lc: 0.9, rc: 0.8 },
};

const beat = (t) => t * 2.05; // beats of the dance, about 123 a minute
function strum(t, k, fx) {
  const slow = 0.5 + 0.5 * sin(t * 1.3), go = sin(t * 17); fx.move('ry', go * 0.075 * k); fx.move('rx', go * 0.02 * k);
  fx.move('lx', (0.05 * sin(t * 3.1) - 0.05) * k); fx.move('ly', 0.04 * sin(t * 3.1) * k); fx.move('hp', (0.20 * sin(t * 8.5) * slow - 0.02) * k);
}

export const JOYS = {
  cheer: { long: 5.3, ride(t, put) { put('cheer', hold(t, 0, RIDE)); } }, // at the line pose.js does this by itself
  bow: {
    long: 5.0,
    play(t, put, fx) { // arms wide, down with a sweep, and once more for those at the back
      const a = hold(t, 0.55, 2.3, 0.55, 0.5), b = hold(t, 2.9, 4.2, 0.45, 0.45); put('proud', hold(t, 0, 4.9)); put('bow', max(a, b * 0.8));
      fx.move('ly', 0.20 * sin(clamp((t - 0.5) / 1.1, 0, 1) * PI)); fx.move('cyaw', -0.45 * b); fx.move('croll', 0.12 * b);
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE); put('bow', k); fx.move('ly', 0.12 * sin(t * 5) * k); },
  },
  dance: {
    long: 7.4,
    play(t, put, fx) { // points left, points right, rolls the arms, and jumps the board about under it
      const k = hold(t, 0, 7.3, 0.3, 0.5), n = beat(t), bar = Math.floor(n / 8) % 2, s = sin(n * PI), up = abs(s), side = smooth(-0.35, 0.35, sin(n * PI / 2)), hop = smooth(3.6, 4.4, n % 8) * k;
      put('roll', k); if (!bar) { put('pointL', k * side); put('pointR', k * (1 - side)); } else { const a = n * TAU * 0.8; fx.move('ly', 0.10 * sin(a) * k); fx.move('lz', 0.09 * cos(a) * k); fx.move('ry', -0.10 * sin(a) * k); fx.move('rz', -0.09 * cos(a) * k); fx.move('cyaw', 0.5 * sin(n * PI / 2) * k); }
      fx.move('py', -0.075 * (1 - up) * k); fx.move('px', 0.05 * sin(n * PI / 2) * k); fx.move('roll', 0.10 * sin(n * PI / 2) * k); fx.move('hp', -0.10 * (1 - up) * k);
      fx.lift += 0.12 * up * hop; fx.yaw += 0.42 * sin(n * PI - 0.4) * hop;
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE), a = beat(t) * TAU * 0.8; put('roll', k); fx.move('ly', 0.12 * sin(a) * k); fx.move('lz', 0.10 * cos(a) * k); fx.move('ry', -0.12 * sin(a) * k); fx.move('rz', -0.10 * cos(a) * k); },
  },
  flip: {
    long: 4.6,
    play(t, put, fx) { // sinks, throws the arms up, goes over backwards, lands, and is rather pleased
      const T0 = 0.62, AIR = 0.86, u = clamp((t - T0) / AIR, 0, 1), up = u > 0 && u < 1 ? 1 : 0, tuck = smooth(0.12, 0.36, u) * smooth(0.92, 0.66, u), after = t - T0 - AIR;
      put('load', smooth(0, 0.4, t) * smooth(T0 + 0.02, T0 - 0.10, t)); put('throw', smooth(T0 - 0.12, T0, t) * smooth(0.42, 0.2, u)); put('ball', tuck);
      put('load', 0.75 * smooth(-0.04, 0.05, after) * smooth(0.45, 0.12, after)); put('cheer', smooth(0.35, 0.7, after) * smooth(4.5, 4.0, t));
      if (up) { fx.lift += 1.18 * 4 * u * (1 - u); fx.flip -= TAU * smooth(0.02, 0.98, u); }
      if (after > 0.7) { const s = abs(sin((after - 0.7) * 6.2)) * smooth(4.4, 3.9, t); fx.lift += 0.09 * s; fx.move('ly', 0.05 * s); fx.move('ry', 0.05 * s); }
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE), a = t * 11; put('lasso', k); fx.move('lx', 0.15 * cos(a) * k); fx.move('lz', 0.15 * sin(a) * k); },
  },
  angel: {
    long: 7.8, down: true, // best seen from the side and from above: from the front there is a board in the way
    play(t, put, fx) { // lets go backwards into the snow and draws wings
      const k = hold(t, 0.05, 7.6, 0.4, 0.8), down = smooth(0.35, 1.05, t) * smooth(7.5, 6.5, t), sweep = 0.5 - 0.5 * cos(max(0, t - 1.35) * 3.3), on = hold(t, 1.3, 6.4, 0.3, 0.3);
      put('proud', hold(t, 0, 1.0)); put('flat', k * smooth(0.3, 0.8, t)); fx.lie += down; put('load', 0.55 * hold(t, 6.6, 7.5, 0.4, 0.3));
      fx.move('ly', (-0.30 + 0.72 * sweep) * on); fx.move('ry', (-0.30 + 0.72 * sweep) * on); fx.move('lx', -0.20 * abs(2 * sweep - 1) * on); fx.move('rx', 0.20 * abs(2 * sweep - 1) * on); fx.yaw += 0.10 * sin(max(0, t - 1.35) * 3.3) * on;
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE), s = sin(t * 9); put('wings', k); fx.move('ly', 0.17 * s * k); fx.move('ry', 0.17 * s * k); },
  },
  guitar: {
    long: 6.6,
    play(t, put, fx) { // a solo, leaning back into it, with a windmill to finish
      const k = hold(t, 0, 6.5, 0.35, 0.5), mill = hold(t, 4.3, 5.6, 0.2, 0.2), a = (t - 4.3) * 12; put('guitar', k); strum(t, k * (1 - mill), fx);
      fx.move('rx', -0.18 * mill); fx.move('ry', (0.36 + 0.30 * cos(a)) * mill); fx.move('rz', (0.06 + 0.24 * sin(a)) * mill); fx.move('re', 0.2 * mill);
      fx.move('cpitch', (-0.10 * sin(t * 1.3) - 0.10 * mill) * k); fx.move('croll', 0.08 * sin(t * 2.1) * k); fx.move('py', (0.05 * sin(t * 4.25) - 0.02) * k); fx.lift += 0.10 * hold(t, 5.5, 6.0, 0.2, 0.25);
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE); put('guitar', k); strum(t, k, fx); },
  },
};
export const joyOf = (id) => JOYS[id] || JOYS.cheer;
export const lasts = (id) => joyOf(id).long; // seconds, at the line and in the wardrobe

// ---- when ---------------------------------------------------------------------------------------------------------------------------------
// Watches the ride and writes into the rider's state what pose.js reads: R.joy, which one it is, and R.yay, the seconds since it began, below 0
// when there is none. At the bottom it begins as soon as they stand. On the move only a clean landing of something big brings it on, and
// anything the player does with their hands ends it.
const BIG = 1000, WAIT = 0.45, EVERY = 6; // points a jump has to be worth; seconds after touching down; and at the least between two
export class Party {
  constructor(bus) {
    this.joy = 'cheer'; this.reset();
    bus.on('trick', (e) => { if (e.kind === 'air' && e.points >= BIG && this.since > EVERY) this.due = WAIT; });
    bus.on('land', (e) => { if (e.quality === 'sketchy') this.due = 0; }); // sent right after the trick
    bus.on('crash', () => { this.due = 0; this.t = -1; });
  }
  reset() { this.due = 0; this.t = -1; this.since = 99; this.stood = 0; }
  // How long the bottom of the run needs, so that nothing cuts it short.
  get over() { return this.joy === 'cheer' || this.t > lasts(this.joy); }
  update(R, dt) {
    R.joy = this.joy; this.since += dt;
    if (R.mode === 'finish') {
      if (!this.stood) { this.t = -1; this.due = 0; this.stood = 1e-6; }
      if (this.t >= 0 || R.speed < 0.6 || this.stood > 4.5) this.t = Math.max(0, this.t) + dt; else this.stood += dt;
      R.yay = this.joy === 'cheer' ? R.t - 0.9 : this.t; return; // that one pose.js times by itself
    }
    this.stood = 0;
    const free = R.mode === 'ground' && !R.rest && !(R.crouch > 0.25) && R.brake < 0.5 && !(R.wave > 0.1);
    if (this.due > 0 && free) { this.due -= dt; if (this.due <= 0) { this.t = 0; this.since = 0; } } else if (R.mode === 'crash') this.due = 0;
    if (this.t >= 0) { this.t += dt; if (!free || this.t > RIDE) this.t = -1; }
    R.yay = this.t;
  }
}
