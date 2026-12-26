// The same celebrations for somebody with a ski on each foot and a pole in each hand. When they happen, what they are called, how long they
// last and how they are won stays in party.js; here is only what a skier makes of them. A pole is a guitar, a sword, a feather at the end of
// a wing; skis scissor, stamp and turn out.
//
// play and ride as in party.js. On the move the poles count as part of the arms. Besides what fx does there (all but fx.lie, which would stand
// the skis on end), a skier has:
//   fx.down    0..1  onto their back in the snow, skis flat beside them: only the body lies down, the skis stay where they are
//   fx.along   0..1  both poles go on from the arms, as if they were part of them
//   fx.across  0..1  the left pole comes round by way of the front until it lies across the hips: a guitar
//   fx.strum   0..1  the right hand plays it
//   fx.plant   0..1  the right hand is on its pole, and the pole stands in the snow out to the side
//   fx.leave   0..1  and goes away from there, while the pole stands where it is
import { JOYS, RIDE } from './party.js';
import { TAU, clamp, smooth } from './math.js';

const { sin, cos, abs, max, PI } = Math;
const hold = (t, a, b, on = 0.25, off = 0.3) => smooth(a, a + on, t) * smooth(b, b - off, t), bump = (t, c, r) => { const u = (t - c) / r; return u * u >= 1 ? 0 : (1 - u * u) ** 2; };

// Channels are those of skipose.js: poles (la lo, ra ro) 0 straight down, half pi straight back, pi up, and how far out to the side.
const SWAP = { lx: 'rx', ly: 'ry', lz: 'rz', le: 're', lc: 'rc', la: 'ra', lo: 'ro', kn: 'kt' }, BACK = Object.fromEntries(Object.entries(SWAP).map(([a, b]) => [b, a]));
const other = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [SWAP[k] || BACK[k] || k, /^([lr]x|px|yaw|roll|cyaw|croll|lead|hy)$/.test(k) ? -v : v])); // the same, left for right
const both = (o) => ({ ...o, ...Object.fromEntries(Object.entries(o).filter(([k]) => k in SWAP).map(([k, v]) => [SWAP[k], k === 'lx' ? -v : v])) }); // what the left hand does, the right one does too
const bow = { px: 0, py: 0.80, pz: -0.17, yaw: 0, pitch: 0.92, roll: 0, cyaw: 0.14, cpitch: 0.46, croll: 0, lx: 0.42, ly: 0.12, lz: -0.12, rx: 0.02, ry: -0.20, rz: 0.20, le: 0.6, re: 0.7, la: 1.95, lo: 1.10, ra: 1.10, ro: 1.32, gap: 0.12, lead: 0.17, hp: -0.18 };
const point = { px: 0.03, py: 0.86, pitch: 0.08, cpitch: 0, cyaw: 0.26, croll: -0.16, roll: 0.05, lx: 0.25, ly: 0.44, lz: 0.12, rx: -0.30, ry: -0.26, rz: 0.08, le: 0.8, re: 0.9, la: 2.72, lo: 0.62, ra: 1.42, ro: 0.95, hy: 0.18, hp: 0.10 };
export const SHAPES = {
  open: both({ px: 0, py: 0.96, pz: 0, yaw: 0, pitch: -0.02, cyaw: 0, cpitch: -0.16, lx: 0.26, ly: 0.43, lz: 0.11, le: 0.8, la: 2.95, lo: 0.36, hp: 0.14 }),
  cross: { ...both({ lx: 0.07, ly: 0.46, lz: 0.13, le: 0.85, la: 2.98, lo: -0.62, hp: 0.18 }), rz: 0.08, ra: 2.90 },
  bow, bow2: other(bow), pointL: point, pointR: other(point),
  proud: both({ py: 0.95, pz: 0.01, pitch: -0.03, cpitch: -0.12, cyaw: 0, lx: 0.44, ly: 0.04, lz: 0.12, le: 0.5, la: 1.40, lo: 1.10, gap: 0.12, lead: 0.02, hp: 0.10 }),
  drum: both({ py: 0.80, pz: -0.09, pitch: 0.22, cpitch: 0.08, cyaw: 0, lx: 0.10, ly: -0.10, lz: 0.34, le: 0.7, la: 4.05, lo: 0.10 }),
  load: both({ py: 0.60, pz: -0.10, pitch: 0.76, cpitch: 0.24, lx: 0.20, ly: -0.40, lz: -0.02, le: 0.4, la: 1.40, lo: 0.26 }),
  throw: both({ py: 0.98, pz: 0.02, pitch: -0.10, cpitch: -0.24, lx: 0.20, ly: 0.42, lz: 0.14, le: 0.8, la: 1.95, lo: 0.36, hp: 0.3 }),
  ball: both({ py: 0.50, pz: -0.09, pitch: 0.84, cpitch: 0.50, lx: 0.10, ly: -0.34, lz: 0.28, le: 0.35, la: 1.58, lo: 0.18, gap: 0.115 }),
  flat: both({ px: 0, py: 0.86, pz: -0.04, yaw: 0, pitch: 0.02, roll: 0, cyaw: 0, cpitch: -0.03, croll: 0, lx: 0.45, ly: -0.06, lz: -0.08, le: 0.6, la: 1.5, lo: 1.2, gap: 0.13, lead: 0, hy: 0, hp: 0.02 }),
  guitar: { px: 0, py: 0.80, pz: -0.05, yaw: -0.06, pitch: 0.08, cyaw: -0.16, cpitch: -0.10, croll: 0.12, lx: 0.27, ly: -0.15, lz: 0.27, rx: 0.02, ry: -0.36, rz: 0.30, le: 0.55, re: 0.75, la: 1.1, lo: 0.6, ra: 1.55, ro: 1.05, gap: 0.17, lead: -0.05, kn: 0.05, kt: 0.05, hp: 0.05 },
  wings: both({ lx: 0.47, ly: 0.12, lz: 0.04, le: 0.75, la: 1.5, lo: 1.3 }),
  twirl: { lx: 0.12, ly: 0.45, lz: 0.10, le: 0.75, la: 2.95, lo: 0.10, rx: -0.28, ry: -0.26, rz: 0.12, re: 0.8, ra: 1.30, ro: 0.75 },
};

// Poles over the head: crossed and held, knocked together four times, and crossed again. The skis hop to it.
export function clack(t) { // t: seconds since the arms are up. How far crossed, and how high the skis are.
  const n = (t - 0.95) / 0.46, on = n > 0 && n < 4, u = n - Math.floor(n);
  return { cross: on ? 0.25 + 0.75 * (1 - sin(u * PI)) : smooth(-0.05, 0.25, t), hop: on ? 0.085 * sin(u * PI) : 0 };
}
const beat = (t) => t * 2.05, wide = (x) => Math.tanh(2.6 * x);
function solo(t, k, fx) {
  const slow = 0.5 + 0.5 * sin(t * 1.3); fx.strum = k; fx.move('lx', 0.045 * sin(t * 3.1) * k); fx.move('ly', 0.04 * sin(t * 3.1) * k); fx.move('hp', (0.20 * sin(t * 8.5) * slow - 0.02) * k);
}

const own = {
  cheer: {
    play(t, put, fx) { const k = hold(t, 0, 5.2), { cross, hop } = clack(t); put('open', k); put('cross', k * cross); fx.lift += hop * k; },
    ride(t, put) { const k = hold(t, 0, RIDE); put('open', k); put('cross', k * smooth(-0.3, 0.5, cos((t - 0.45) * TAU / 0.72))); },
  },
  bow: {
    play(t, put, fx) { // a musketeer's: one ski slid ahead, one pole laid across the hips, the other swept out behind. Then the same to the other side
      const a = hold(t, 0.55, 2.3, 0.55, 0.5), b = hold(t, 2.85, 4.25, 0.45, 0.45); put('proud', hold(t, 0, 4.9)); put('bow', a); put('bow2', b);
      fx.move('ly', 0.16 * sin(clamp((t - 0.5) / 1.1, 0, 1) * PI)); fx.move('ry', 0.14 * sin(clamp((t - 2.8) / 0.9, 0, 1) * PI));
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE); put('bow', k); fx.move('ly', 0.10 * sin(t * 5) * k); },
  },
  dance: {
    play(t, put, fx) { // points with one pole and the other while the skis scissor, drums on the air while they turn out, and hops them about
      const k = hold(t, 0, 7.3, 0.3, 0.5), n = beat(t), bar = Math.floor(n / 8) % 2, s = sin(n * PI), up = abs(s), sway = sin(n * PI / 2), side = smooth(-0.35, 0.35, sway), hop = smooth(3.6, 4.4, n % 8) * k, step = (1 - hop) * k;
      put('drum', k); if (!bar) { put('pointL', k * side); put('pointR', k * (1 - side)); const c = wide(sin(n * PI / 2 + PI / 2)) * 0.21 * step; fx.move('az', c); fx.move('bz', -c); }
      else { const a = n * TAU; fx.move('ly', 0.10 * sin(a) * k); fx.move('la', 0.55 * sin(a - 0.5) * k); fx.move('ry', -0.10 * sin(a) * k); fx.move('ra', -0.55 * sin(a - 0.5) * k); const c = smooth(-0.5, 0.5, -cos(n * PI)) * step; fx.move('gap', 0.23 * c); fx.move('aw', 0.34 * c); fx.move('cw', -0.34 * c); }
      fx.move('py', -0.07 * (1 - up) * k); fx.move('px', 0.05 * sway * k); fx.move('roll', -0.08 * sway * k); fx.move('hp', -0.10 * (1 - up) * k);
      fx.lift += 0.13 * up * hop; fx.yaw += 0.42 * sin(n * PI - 0.4) * hop;
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE), a = beat(t) * TAU; put('drum', k); fx.move('ly', 0.11 * sin(a) * k); fx.move('la', 0.5 * sin(a - 0.5) * k); fx.move('ry', -0.11 * sin(a) * k); fx.move('ra', -0.5 * sin(a - 0.5) * k); },
  },
  flip: {
    play(t, put, fx) { // the boarder's, with the poles tucked under the arms, and knocked together after it
      const T0 = 0.62, AIR = 0.86, u = clamp((t - T0) / AIR, 0, 1), up = u > 0 && u < 1 ? 1 : 0, tuck = smooth(0.12, 0.36, u) * smooth(0.92, 0.66, u), after = t - T0 - AIR, k = smooth(0.35, 0.7, after) * smooth(4.5, 4.0, t);
      put('load', smooth(0, 0.4, t) * smooth(T0 + 0.02, T0 - 0.10, t)); put('throw', smooth(T0 - 0.12, T0, t) * smooth(0.42, 0.2, u)); put('ball', tuck);
      put('load', 0.75 * smooth(-0.04, 0.05, after) * smooth(0.45, 0.12, after)); put('open', k); put('cross', k * smooth(-0.3, 0.5, cos((after - 1.0) * TAU / 0.51)));
      if (up) { fx.lift += 1.18 * 4 * u * (1 - u); fx.flip -= TAU * smooth(0.02, 0.98, u); }
      if (after > 0.7) { const s = abs(sin((after - 0.7) * 6.2)) * smooth(4.4, 3.9, t); fx.lift += 0.09 * s; }
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE), a = t * 11; put('twirl', k); fx.move('la', 0.62 * cos(a) * k); fx.move('lo', 0.62 * sin(a) * k); fx.move('lx', 0.05 * sin(a - 0.6) * k); fx.move('lz', -0.05 * cos(a - 0.6) * k); }, // round and round overhead
  },
  angel: {
    play(t, put, fx) { // the skis hop round across, and the skier lies back beside them. The poles lie in the snow as the ends of the wings
      const k = hold(t, 0.05, 7.6, 0.4, 0.8), down = smooth(0.62, 1.45, t) * smooth(7.35, 6.25, t), a = max(0, t - 1.6) * 3.3, sweep = 0.5 - 0.5 * cos(a), on = hold(t, 1.5, 6.2, 0.4, 0.4);
      put('proud', hold(t, 0, 1.2)); put('flat', k * smooth(0.3, 0.8, t)); put('load', 0.45 * bump(t, 0.38, 0.22) + 0.6 * hold(t, 6.7, 7.5, 0.35, 0.3));
      fx.down += down; fx.along = max(fx.along, smooth(0.5, 1.2, t) * smooth(7.0, 6.4, t));
      fx.yaw += 1.32 * smooth(0.36, 0.74, t) * smooth(7.62, 7.24, t); fx.lift += 0.15 * bump(t, 0.55, 0.22) + 0.13 * bump(t, 7.43, 0.22);
      fx.move('ly', (-0.14 + 0.50 * sweep) * on); fx.move('ry', (-0.14 + 0.50 * sweep) * on); const in0 = -0.12 * (2 * sweep - 1) ** 2 * on; fx.move('lx', in0); fx.move('rx', -in0);
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE), s = sin(t * 9); put('wings', k); fx.along = max(fx.along, k); fx.move('ly', 0.17 * s * k); fx.move('ry', 0.17 * s * k); },
  },
  guitar: {
    play(t, put, fx) { // one pole is left standing in the snow, the other is the guitar. A foot keeps time, there is a windmill, and a jump to finish
      const k = hold(t, 0, 6.5, 0.35, 0.45), mill = hold(t, 4.2, 5.5, 0.2, 0.2), a = (t - 4.2) * 12, tap = max(0, sin(t * 8.5)) * k * smooth(0.9, 1.3, t) * smooth(5.4, 5.0, t), jump = bump(t, 5.72, 0.26);
      fx.plant = smooth(0, 0.28, t) * smooth(6.55, 6.3, t); fx.leave = smooth(0.40, 0.72, t) * smooth(6.28, 5.98, t); put('guitar', k); solo(t, k * fx.leave, fx); fx.strum *= 1 - mill; fx.across = smooth(0, 0.62, t) * smooth(6.58, 5.98, t);
      fx.move('rx', -0.20 * mill); fx.move('ry', (0.40 + 0.34 * cos(a)) * mill); fx.move('rz', (-0.10 + 0.30 * sin(a)) * mill); fx.move('re', 0.2 * mill);
      fx.move('cpitch', (-0.10 * sin(t * 1.3) - 0.10 * mill) * k); fx.move('croll', 0.08 * sin(t * 2.1) * k); fx.move('py', (0.045 * sin(t * 4.25) - 0.02) * k);
      fx.move('cp', -0.10 * tap); fx.move('by', 0.085 * tap);
      fx.lift += 0.34 * jump; fx.move('ap', 0.30 * jump); fx.move('cp', -0.34 * jump); fx.move('az', -0.12 * jump); fx.move('bz', 0.12 * jump); fx.move('ay', 0.14 * jump); fx.move('by', 0.14 * jump); // and the legs go apart
    },
    ride(t, put, fx) { const k = hold(t, 0, RIDE); put('guitar', k); put('wings', 0.55 * bump(t, 0.22, 0.30)); solo(t, smooth(0.45, 0.80, t) * smooth(RIDE - 0.15, RIDE - 0.45, t), fx); fx.across = smooth(0, 0.62, t) * smooth(RIDE + 0.05, RIDE - 0.55, t); }, // the hand waits until the neck is there
  },
};
export const joyOf = (id) => own[id] || own.cheer;
export const long = (id) => (JOYS[id] || JOYS.cheer).long;
