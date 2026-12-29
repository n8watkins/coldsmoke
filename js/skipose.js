// The skier's skeleton and how it moves: the same ideas as pose.js, for somebody who faces the way they are going, with a ski on each
// foot and a pole in each hand. Same interface, so whoever draws a rider need not know which it is.
//
// Working space: origin at R.pos, between the skis. +x to the skier's left, +y their balance line, +z ahead. That is the frame the body
// is modelled in, so nothing has to be turned: the ride's own frame (R.q: +x nose, +z right) is turned once, on the way in.
// The skis ride on the boot bones. The poles have a bone each, at the end of the list.
import { Pose, CH as BOARD_CH, SIDES, BONES, B, JOINT as J, frame, handFrame, twoBone, limit, wander, bumpAt } from './pose.js';
import { SHAPES, joyOf, long, clack } from './skiparty.js';
import {
  TAU, clamp, lerp, sat, smooth, damp, sign, norm, add, sub, mul, mad, dot, cross, len, mix3, reject,
  qid, qaxis, qmul, qconj, qrot, qnorm, qslerp, qbasis, Spring,
} from './math.js';

const { sin, cos, abs, min, max, sqrt, exp, atan2, PI } = Math;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const TURN = qbasis([0, 0, -1], [0, 1, 0], [1, 0, 0]); // the skier's axes, seen from the frame of the ride

// Metres. mid: the middle of the boot sole, in the bind pose's z; sole: how high it stands above the base of the ski.
export const SKI = { half: 0.86, waist: 0.047, tip: 0.064, tail: 0.060, sole: 0.052, mid: 0.045, flat: 0.60 };
export const POLE = { reach: 1.02, top: 0.085, basket: 0.075 }; // from the middle of the fist down to the tip, up to the end of the grip, basket above the tip
export const SKI_BONES = [...BONES, 'poleL', 'poleR'];
const BP = [BONES.length, BONES.length + 1];

// ---- authored shapes ------------------------------------------------------------------------------
// The channels of the boarder keep their meaning where they can (see CH in pose.js), read in the skier's axes: p hips from between the
// skis (left, up, ahead), yaw to the left, pitch folded forward, roll tipped to the right; bw bp br both skis turned left, nose down,
// rolled right; kn kt left and right knee pushed out. What only a skier has:
const CH = [...BOARD_CH,
  'gap', 'lead',             // half the distance between the skis, left ski ahead of the right one
  'la', 'lo', 'ra', 'ro',    // poles: 0 straight down, half pi straight back, pi up; and how far out to the side
  'ax', 'ay', 'az', 'aw', 'ap', 'ar', // left ski on its own: moved left, up, ahead, turned left, nose down, rolled right
  'bx', 'by', 'bz', 'cw', 'cp', 'cr', // right ski, same senses
];
const NC = CH.length, C = Object.fromEntries(CH.map((n, i) => [n, i])), ARM = ['lx', 'ly', 'lz', 'le', 'lc', 'la', 'lo'].map((n) => C[n]);
const shape = (o) => { const a = new Float32Array(NC).fill(NaN); for (const k in o) { if (!(k in C)) throw new Error('No ski channel ' + k); a[C[k]] = o[k]; } return a; };
const layer = (out, s, w) => { if (w > 0.0005) for (let i = 0; i < NC; i++) if (s[i] === s[i]) out[i] += (s[i] - out[i]) * w; };
const PAIR = [['lx', 'rx', -1], ['ly', 'ry', 1], ['lz', 'rz', 1], ['le', 're', 1], ['lc', 'rc', 1], ['la', 'ra', 1], ['lo', 'ro', 1], ['kn', 'kt', 1],
  ['ax', 'bx', -1], ['ay', 'by', 1], ['az', 'bz', 1], ['aw', 'cw', -1], ['ap', 'cp', 1], ['ar', 'cr', -1]];
const ODD = ['px', 'yaw', 'roll', 'cyaw', 'croll', 'br', 'bw', 'lead', 'hy'];
const mirror = (s) => { const a = s.slice(); for (const k of ODD) a[C[k]] = -s[C[k]]; for (const [l, r, m] of PAIR) { a[C[l]] = s[C[r]] * m; a[C[r]] = s[C[l]] * m; } return a; };

const REST = shape({
  px: 0, py: 0.90, pz: -0.055, yaw: 0, pitch: 0.34, roll: 0, cyaw: 0, cpitch: 0.20, croll: 0,
  lx: 0.15, ly: -0.29, lz: 0.33, rx: -0.15, ry: -0.29, rz: 0.33, le: 0.45, re: 0.45, lc: 1, rc: 1,
  br: 0, bw: 0, bp: 0, fn: 0, ft: 0, kn: 0, kt: 0, hy: 0, hp: 0,
  gap: 0.125, lead: 0.02, la: 1.02, lo: 0.20, ra: 1.02, ro: 0.20,
  ax: 0, ay: 0, az: 0, aw: 0, ap: 0, ar: 0, bx: 0, by: 0, bz: 0, cw: 0, cp: 0, cr: 0,
});
const S = {
  // A right turn: hips low and inside, chest over the outside ski, inside ski a little ahead. A left turn is its mirror image.
  right: shape({ px: 0, py: 0.83, pz: -0.075, yaw: 0.10, pitch: 0.46, roll: 0, cyaw: 0.20, cpitch: 0.16, croll: -0.10, lx: 0.24, ly: -0.24, lz: 0.33, rx: -0.20, ry: -0.23, rz: 0.36, le: 0.55, re: 0.5, gap: 0.165, lead: -0.065, la: 1.0, lo: 0.24, ra: 1.12, ro: 0.30, kn: -0.02, kt: 0.06 }),
  tuck: shape({ py: 0.68, pz: -0.13, pitch: 1.02, cpitch: 0.36, lx: -0.06, ly: -0.15, lz: 0.42, rx: 0.06, ry: -0.15, rz: 0.42, le: 0.12, re: 0.12, gap: 0.135, lead: 0.02, la: 1.56, lo: 0.17, ra: 1.56, ro: 0.17, hp: 0.10 }),
  // Skis across the hill, leaning against them.
  brake: shape({ py: 0.77, pz: -0.06, pitch: 0.36, cpitch: 0.14, lx: 0.30, ly: -0.20, lz: 0.28, rx: -0.30, ry: -0.20, rz: 0.28, le: 0.65, re: 0.65, gap: 0.16, lead: 0, la: 0.85, lo: 0.42, ra: 0.85, ro: 0.42 }),
  // Riding backwards, looking over the left shoulder.
  back: shape({ px: 0, py: 0.86, pz: -0.02, yaw: 0.34, pitch: 0.24, cyaw: 0.58, cpitch: 0.14, croll: 0, lx: 0.26, ly: -0.24, lz: 0.22, rx: -0.12, ry: -0.25, rz: 0.34, le: 0.6, re: 0.4, gap: 0.155, lead: -0.04, la: 0.95, lo: 0.30, ra: 1.0, ro: 0.24, hy: 0.12 }),
  // Loading a pop, and the pop.
  load: shape({ py: 0.66, pz: -0.10, pitch: 0.78, cpitch: 0.22, lx: 0.17, ly: -0.42, lz: 0.05, rx: -0.17, ry: -0.42, rz: 0.05, le: 0.4, re: 0.4, la: 1.38, lo: 0.24, ra: 1.38, ro: 0.24 }),
  pop: shape({ py: 1.0, pz: 0.0, pitch: 0.06, cpitch: 0.02, lx: 0.18, ly: 0.02, lz: 0.42, rx: -0.18, ry: 0.02, rz: 0.42, le: 0.55, re: 0.55, la: 0.90, lo: 0.24, ra: 0.90, ro: 0.24, gap: 0.12 }),
  // Air: long, then drawn up, then feeling for the snow.
  float: shape({ px: 0, py: 0.79, pz: -0.07, yaw: 0, pitch: 0.40, roll: 0, cyaw: 0, cpitch: 0.18, croll: 0, lx: 0.32, ly: -0.12, lz: 0.26, rx: -0.32, ry: -0.12, rz: 0.26, le: 0.7, re: 0.7, gap: 0.14, lead: 0.03, la: 0.95, lo: 0.42, ra: 0.95, ro: 0.42, kn: 0.03, kt: 0.03, bp: 0.03 }),
  drawn: shape({ py: 0.62, pz: -0.10, pitch: 0.62, cpitch: 0.26 }),
  reach: shape({ py: 0.94, pz: -0.04, pitch: 0.28, cpitch: 0.16, lx: 0.28, ly: -0.20, lz: 0.32, rx: -0.28, ry: -0.20, rz: 0.32, le: 0.6, re: 0.6, gap: 0.14, la: 0.92, lo: 0.36, ra: 0.92, ro: 0.36, bp: 0 }),
  // A spread eagle: arms and legs flung wide, chest open, nothing held.
  eagle: shape({ px: 0, py: 0.895, pz: 0.02, yaw: 0, pitch: -0.08, roll: 0, cyaw: 0, cpitch: -0.24, croll: 0, lx: 0.50, ly: 0.17, lz: -0.02, rx: -0.50, ry: 0.17, rz: -0.02, le: 0.95, re: 0.95, gap: 0.40, lead: 0, la: 1.15, lo: 1.10, ra: 1.15, ro: 1.10, kn: 0, kt: 0, bp: 0, aw: 0.10, cw: -0.10, hp: 0.14 }),
  wrap: shape({ py: 0.66, pitch: 0.42, cpitch: 0.24, lx: 0.02, ly: -0.25, lz: 0.29, rx: -0.02, ry: -0.25, rz: 0.29, le: 0.35, re: 0.35, la: 1.34, lo: 0.30, ra: 1.34, ro: 0.30, gap: 0.12 }),
  ball: shape({ py: 0.55, pz: -0.10, pitch: 0.86, cpitch: 0.48, lx: 0.10, ly: -0.38, lz: 0.26, rx: -0.10, ry: -0.38, rz: 0.26, le: 0.4, re: 0.4, la: 1.30, lo: 0.32, ra: 1.30, ro: 0.32, gap: 0.12 }),
  // Rails: sideways across them, wide, or straight along a box.
  slide: shape({ py: 0.76, pz: -0.05, pitch: 0.42, cpitch: 0.10, croll: 0, lx: 0.40, ly: -0.06, lz: 0.16, rx: -0.40, ry: -0.06, rz: 0.16, le: 0.8, re: 0.8, gap: 0.27, lead: 0, la: 0.80, lo: 0.60, ra: 0.80, ro: 0.60 }),
  along: shape({ py: 0.78, pz: -0.06, pitch: 0.42, cpitch: 0.14, lx: 0.40, ly: -0.04, lz: 0.18, rx: -0.40, ry: -0.04, rz: 0.18, le: 0.8, re: 0.8, gap: 0.115, la: 0.85, lo: 0.60, ra: 0.85, ro: 0.60 }),
  nose: shape({ pz: 0.12, pitch: 0.52, bp: 0.16, fn: 0.055, ft: 0.0, lz: 0.02, rz: 0.02, ly: 0.02, ry: 0.02 }),
  tail: shape({ pz: -0.27, pitch: 0.62, bp: -0.16, ft: 0.055, fn: 0.0, lz: 0.40, rz: 0.40, ly: -0.02, ry: -0.02 }),
  // Standing, up on the ledge or anywhere else, both poles in the snow.
  stand: shape({ py: 0.965, pz: -0.03, pitch: 0.10, cpitch: 0.10, lx: 0.12, ly: -0.42, lz: 0.30, rx: -0.12, ry: -0.42, rz: 0.30, le: 0.35, re: 0.35, gap: 0.12, lead: 0.03, la: 0.1, lo: 0.1, ra: 0.1, ro: 0.1 }),
  // In front of the mirror, side on: both skis rolled over so that their tops face whoever looks, both poles out of the way: the near one over the shoulder, the far one behind them.
  show: shape({ py: 0.90, pz: -0.02, px: 0.10, yaw: -0.18, cyaw: -0.42, croll: 0.06, pitch: 0.04, cpitch: 0.06, rx: -0.20, ry: -0.06, rz: 0.20, re: 0.35, ra: 2.35, ro: 0.30, lx: 0.20, ly: -0.34, lz: -0.02, le: 0.4, la: 1.25, lo: 0.30, gap: 0.19, lead: -0.03, br: 0.62 }),
  still: shape({ px: 0, py: 0.935, pz: -0.02, yaw: 0, pitch: 0.24, roll: 0, cyaw: 0, cpitch: 0.18, croll: 0, lx: 0.12, ly: -0.40, lz: 0.32, rx: -0.12, ry: -0.40, rz: 0.32, le: 0.5, re: 0.5, gap: 0.125, lead: 0.02, la: 0.1, lo: 0.1, ra: 0.1, ro: 0.1 }),
  cheer: shape({ py: 0.96, pz: 0, pitch: -0.02, cpitch: -0.14, lx: 0.22, ly: 0.44, lz: 0.10, rx: -0.22, ry: 0.45, rz: 0.10, le: 0.8, re: 0.8, la: 2.75, lo: 0.42, ra: 2.75, ro: 0.42, hp: 0.12 }),
  wave: shape({ py: 0.95, pitch: 0.06, cpitch: -0.04, croll: 0.05, lx: 0.22, ly: 0.44, lz: 0.10, le: 0.75, la: 2.6, lo: 0.75, hp: 0.05 }),
  pump: shape({ py: 0.90, pitch: 0.16, cpitch: 0.04, croll: -0.06, lx: 0.22, ly: -0.30, lz: 0.22, rx: -0.17, ry: 0.30, rz: 0.22, le: 0.5, re: 0.45, la: 1.0, lo: 0.4, ra: 2.5, ro: 0.4 }),
  // On the snow beside the skis, uphill hand behind; the hips are placed by seat().
  sit: shape({ px: 0.46, py: 0.32, pz: -0.10, yaw: -0.50, pitch: 0.06, roll: 0.04, cyaw: -0.22, cpitch: 0.32, croll: -0.06, lx: 0.18, ly: -0.42, lz: 0.10, rx: -0.10, ry: -0.32, rz: 0.30, le: 0.4, re: 0.4, gap: 0.11, lead: 0.05, la: 1.5, lo: 0.5, ra: 1.25, ro: 0.5, kn: 0.02, kt: -0.05, hp: 0.04 }),
  lean: shape({ pitch: -0.16, cpitch: 0.18, croll: 0.05, lx: 0.26, ly: -0.44, lz: -0.20, le: 0.35 }),
  // One knee in the snow uphill of the skis, the other up, one hand on it and one on a pole.
  knees: shape({ px: -0.20, py: 0.50, pz: -0.05, yaw: 0.20, pitch: 0.18, roll: 0, cyaw: 0.10, cpitch: 0.16, croll: 0, lx: 0.10, ly: -0.36, lz: 0.30, rx: -0.20, ry: -0.18, rz: 0.30, le: 0.45, re: 0.5, gap: 0.13, lead: 0.13, la: 1.1, lo: 0.6, ra: 0.2, ro: 0.1, kn: 0.03, kt: 0.95, cr: 0.42 }),
  lower: shape({ pitch: 0.46, cpitch: 0.18, croll: 0.10, cyaw: -0.10, lx: 0.30, ly: -0.42, lz: -0.02, rx: -0.28, ry: -0.14, rz: 0.40, le: 0.4, re: 0.5 }),
  over: shape({ yaw: -0.4, pitch: 0.10, cyaw: 0, cpitch: 0.18, lx: 0.24, ly: -0.36, lz: 0.10, rx: -0.20, ry: -0.24, rz: 0.36, le: 0.5, re: 0.4, gap: 0.12, lead: 0, la: 1.4, lo: 0.7, ra: 1.3, ro: 0.7 }),
  shove: shape({ pitch: 0.52, cpitch: 0.26, lx: 0.26, ly: -0.46, lz: 0.02, rx: -0.18, ry: -0.24, rz: 0.36, le: 0.35, re: 0.5 }),
  brush: shape({ cpitch: 0.24, lx: 0.02, ly: -0.24, lz: 0.33, rx: 0.05, ry: -0.21, rz: 0.34, le: 0.5, re: 0.6, la: 1.2, lo: 0.7, ra: 1.2, ro: 0.7, hp: -0.26 }),
  stretch: shape({ pitch: -0.08, cpitch: -0.18, croll: -0.08, lx: 0.12, ly: 0.46, lz: 0.05, rx: -0.10, ry: 0.47, rz: 0.03, le: 0.9, re: 0.9, la: 2.3, lo: 0.9, ra: 2.3, ro: 0.9, hp: 0.22 }),
  goggles: shape({ lx: -0.01, ly: 0.12, lz: 0.28, le: 0.75, la: 0.75, lo: 0.85, hp: -0.04 }),
  deep: shape({ pitch: 0.04, cpitch: 0.18, croll: 0.03, yaw: -0.2, cyaw: 0, lx: 0.34, ly: -0.26, lz: 0.22, rx: -0.32, ry: -0.26, rz: 0.28, le: 0.7, re: 0.7, la: 1.6, lo: 0.7, ra: 1.6, ro: 0.7 }), // up to the chest in what an avalanche has left
  // Up off the snow after a fall, pushing on the poles.
  rise: shape({ py: 0.62, pz: -0.10, pitch: 0.82, cpitch: 0.30, lx: 0.26, ly: -0.36, lz: 0.28, rx: -0.26, ry: -0.36, rz: 0.28, le: 0.5, re: 0.5, la: 0.35, lo: 0.4, ra: 0.35, ro: 0.4, hp: 0.1 }),
};
const LEFT = mirror(S.right), BACK = [S.back, mirror(S.back)];
const PARTY = Object.fromEntries(Object.entries(SHAPES).map(([k, o]) => [k, shape(o)])), ARMS = [...ARM, ...ARM.map((i) => C['r' + CH[i].slice(1)])];

// Grabs, by the names physics knows them by; what they are called on skis is in gear.js. hand and ski: 0 left, 1 right. `at` is a point
// on that ski (across, up, ahead of the boot), `out` points off the edge there; the hand that is not named stays free.
const E = SKI.waist, EDGE = 0.014;
const GRABS = {
  // Safety: the outside edge, right under the boot.
  indy: { hand: 1, ski: 1, at: [-E, EDGE, -0.06], out: [-1, 0, 0],
    a: shape({ px: 0.02, py: 0.54, pz: -0.05, yaw: -0.10, pitch: 0.60, roll: 0.10, cyaw: -0.12, cpitch: 0.30, croll: 0.30, lx: 0.42, ly: 0.14, lz: 0.10, le: 0.9, la: 1.0, lo: 0.8, ra: 1.3, ro: 0.9, gap: 0.13, lead: 0, kn: 0.04, kt: 0.04, bp: 0.05, by: 0.05 }),
    b: shape({ py: 0.55, ly: 0.26, lx: 0.38, ap: -0.32, az: 0.26, ay: -0.10, ax: 0.06, by: 0.10, cp: 0.10 }) }, // the other leg kicked out ahead
  // Stale: behind the leg to the edge at the heel. Held on to, the skis are pulled up behind: a method.
  melon: { hand: 0, ski: 0, at: [E, EDGE, -0.22], out: [1, 0, 0],
    a: shape({ px: 0, py: 0.53, pz: 0.0, yaw: 0.12, pitch: 0.46, roll: -0.10, cyaw: 0.20, cpitch: 0.24, croll: -0.28, rx: -0.42, ry: 0.10, rz: 0.12, re: 0.9, ra: 1.0, ro: 0.8, la: 1.6, lo: 0.9, gap: 0.13, lead: 0, bp: 0.18, kn: 0.08, kt: 0.02 }),
    b: shape({ ry: 0.22 }) },
  method: { hand: 0, ski: 0, at: [E, EDGE, -0.20], out: [1, 0, 0],
    a: shape({ px: 0, py: 0.56, pz: 0.16, yaw: 0.10, pitch: 0.10, roll: -0.08, cyaw: 0.26, cpitch: -0.10, croll: -0.22, rx: -0.38, ry: 0.24, rz: 0.12, re: 0.9, ra: 1.2, ro: 0.8, la: 1.9, lo: 0.8, gap: 0.13, lead: 0, bp: 0.72, kn: 0.06, kt: 0.06, hy: 0.10 }),
    b: shape({ pz: 0.22, pitch: -0.04, cpitch: -0.24, bp: 0.95, ry: 0.28 }) },
  // Mute: across the body to the outside of the other ski, tips crossed.
  mute: { hand: 0, ski: 1, at: [-E, EDGE, 0.20], out: [-1, 0, 0],
    a: shape({ px: 0.02, py: 0.54, pz: -0.10, yaw: -0.10, pitch: 0.70, roll: 0.04, cyaw: -0.26, cpitch: 0.42, croll: 0.06, rx: -0.42, ry: 0.12, rz: -0.06, re: 0.9, ra: 1.1, ro: 0.8, la: 1.0, lo: -0.7, gap: 0.145, lead: 0, aw: -0.36, cw: 0.36, ay: 0.075, by: -0.02, ap: -0.10, cp: -0.06, kn: 0.10, kt: 0.10 }),
    b: shape({ ry: 0.26, ay: 0.085, aw: -0.42, cw: 0.42 }) },
  // Japan: behind the knee to the inside edge of the other ski, everything pulled up behind.
  japan: { hand: 0, ski: 1, at: [E, EDGE, -0.24], out: [1, 0, 0],
    a: shape({ px: 0.0, py: 0.56, pz: 0.12, yaw: -0.04, pitch: 0.22, roll: 0.06, cyaw: 0.24, cpitch: 0.14, croll: -0.10, rx: -0.40, ry: 0.22, rz: 0.06, re: 0.9, ra: 1.1, ro: 0.8, la: 1.7, lo: 0.5, gap: 0.15, lead: 0, bp: 0.55, cp: 0.22, by: 0.10, ap: -0.15, kn: 0.08, kt: 0.12 }),
    b: shape({ pz: 0.18, pitch: 0.08, cpitch: -0.06, cp: 0.40, by: 0.14, ry: 0.28 }) },
  tail: { hand: 1, ski: 1, at: [-0.02, 0.020, -SKI.half + 0.05], out: [0, 0, -1],
    a: shape({ px: 0, py: 0.62, pz: 0.05, yaw: -0.14, pitch: 0.30, roll: 0.10, cyaw: -0.26, cpitch: 0.10, croll: 0.22, lx: 0.42, ly: 0.18, lz: 0.16, le: 0.9, la: 1.0, lo: 0.8, ra: 1.9, ro: 0.7, gap: 0.14, lead: 0, cp: 0.82, bz: -0.06, by: 0.05, ap: 0.24, kn: 0.02, kt: 0.06 }),
    b: shape({ cp: 1.05, by: 0.10, ap: 0.05, az: 0.10, ly: 0.28 }) },
  nose: { hand: 0, ski: 0, at: [0.02, 0.030, SKI.half - 0.05], out: [0, 0, 1],
    a: shape({ px: 0, py: 0.56, pz: -0.18, yaw: -0.10, pitch: 0.72, roll: 0, cyaw: -0.06, cpitch: 0.40, croll: 0, rx: -0.42, ry: 0.16, rz: 0.02, re: 0.9, ra: 1.1, ro: 0.8, la: 0.5, lo: 0.8, gap: 0.14, lead: 0, ap: -0.72, az: 0.24, ay: 0.20, cp: -0.12, kn: 0.05, kt: 0.03 }),
    b: shape({ ap: -0.95, az: 0.28, ay: 0.26, cp: 0.10, bz: -0.10, ry: 0.28 }) },
};

// Spring speed (Hz) and damping per channel, as for the boarder: hips are heavy, hands are quick, skis sit on the ends of long legs.
const TUNE = { h: [3.4, 0.85], c: [3.0, 0.78], a: [3.4, 0.68], e: [3.5, 0.9], b: [3.8, 0.85], f: [6.5, 0.45], p: [3.2, 0.62] };
const GROUP = CH.map((n) => TUNE[/^(p[xyz]|yaw|pitch|roll|k|gap|lead)/.test(n) ? 'h' : /^(cyaw|cpitch|croll|h)/.test(n) ? 'c' : /^[lr][xyz]$/.test(n) ? 'a' : /^[lr][ao]$/.test(n) ? 'p' : /^[lr]/.test(n) ? 'e' : /^f/.test(n) ? 'f' : 'b']);
const SEAT = { sit: [0.50, 0.15], knees: [0.17, 0.46], lay: [0.62, 0.18] }; // see seat() in pose.js
const FIST = [0.070, 0.034];             // the middle of a closed hand, along the fingers and out of the palm from the wrist
const FEEL = 0.55;                       // how far ahead of and behind the boot a ski feels the snow

export class SkiPose extends Pose {
  constructor() {
    super();
    this.m = new Float32Array(SKI_BONES.length * 12);
    this.bones = SKI_BONES.map(() => ({ q: qid(), t: [0, 0, 0] }));
    for (const k of ['x', 'v', 'tgt', 'tmp', 'out']) this[k] = new Float32Array(NC);
    this.fx = { flip: 0, lie: 0, lift: 0, yaw: 0, down: 0, along: 0, across: 0, strum: 0, plant: 0, leave: 0, d: new Float32Array(NC), move(ch, by) { this.d[C[ch]] += by; } }; // see skiparty.js
    this.left = null; // a pole that stands in the snow by itself: where the hand let go of it
    for (const k of ['stakeL', 'stakeR', 'across', 'over']) this.w[k] = 0;
    this.skis = [0, 1].map(() => ({ p: [0, 0, 0], q: qid(), toe: Z, at: [0, 0, 0] }));   // p the ankle, at the middle of the base
    this.feel = [0, 1].map(() => new Float32Array(3));                                    // how far the snow is off the plane at the boot, ahead of it, behind it
    this.poles = [0, 1].map(() => ({ d: [0, -1, 0], now: null, tip: [0, 0, 0], top: [0, 0, 0], hold: 0 })); // d in the world, from the fist to the tip
    this.bends = new Float32Array(4);     // flex of the left ski, nose and tail, then the right one
    this.plant = { t: 9, side: 0, dur: 0.3, taps: 0, k: 0 }; this.turned = 0;
    this.taps = 0;                        // counts the poles that have touched the snow: whoever makes the sound listens to that
    this.view = null; this.from = null; this.shoulder = 0; this.way = 1; // over which shoulder they look back, which way their skis go across a rail
  }

  solve(R, dt, env = {}) {
    if (this.from !== R) { this.from = R; this.view = Object.create(R); this.view.q = qid(); }
    const q = qmul(R.q, TURN); for (let i = 0; i < 4; i++) this.view.q[i] = q[i];
    super.solve(this.view, dt, env);
  }
  snap(R) {
    super.snap(R); this.plant.t = 9; this.turned = 0; this.w.over = 0;
    for (const f of this.feel) f.fill(0); for (const p of this.poles) p.now = null; this.left = null;
  }
  shift(by) { super.shift(by); this.left = null; } // whoever goes that far takes both poles along
  balance(R, dt) {
    const a = this.w.air, still = R.mode === 'ready' || R.mode === 'finish', n = R.n || Y;
    this.level = damp(this.level, R.mode === 'grind' ? 1 : still ? 0.85 : R.rest ? 0.92 : 0.38, 7, dt);
    if (R.mode !== 'air') this.ground = norm(mix3(this.ground, n, 1 - exp(-18 * dt))); else if (a > 0.97) this.ground = n.slice();
    if (a >= 1) return R.q.slice();
    const y = norm(mix3(this.ground, Y, this.level)), z = norm(reject(qrot(R.q, Z), y)), g = qbasis(cross(y, z), y, z);
    return a <= 0 ? g : qslerp(g, R.q, a);
  }

  weigh(R, dt) {
    super.weigh(this.from, dt); // it reads the turning off the ride's own axes
    const { w } = this, to = (k, v, rate) => { w[k] = this.ease(k, w[k], v, rate, dt); };
    const ready = R.mode === 'ready' || (R.mode === 'finish' && R.t > 6.4), lean = (R.rest === 'stand' ? smooth(0.15, 0.6, R.restT) : ready ? 1 : 0) * (1 - max(w.cheer, w.joy, w.stretch, w.brush)) * (1 - sat((R.crouch || 0) * 2));
    to('stakeL', lean * (1 - max(w.wave, w.goggles)) * (1 - (R.show || 0)), 7);
    to('stakeR', max(lean * (1 - (R.show || 0)), R.rest === 'kneel' && w.lay < 0.1 ? smooth(0.7, 1, w.knees) : 0), 7);
    // A box is wide enough for two skis side by side. Anything thinner is ridden across.
    const thin = R.mode === 'grind' && R.grind.style !== 'boardslide' && !/box|rainbow/.test(R.grind.kind || '');
    to('across', thin ? 1 : 0, 13);
    this.short(R, dt);
  }
  resting(R, to) {
    const { w } = this;
    super.resting(R, (k, v, rate) => { if (!/^plant/.test(k)) to(k, v, rate); });
    if (!R.rest && !w.rest) { if (w.plantL) to('plantL', 0, 13); return; }
    // Sitting, the uphill hand is always the left one.
    to('plantL', R.mode === 'air' ? 0 : max(w.back * (1 - w.knees) * (1 - max(w.wave, w.cheer)), w.lower, w.shove * (1 - w.knees), w.lay * 0.8) * smooth(0.3, 0.8, w.down), 13);
  }
  // A new turn starts with a touch of the inside pole, if there is time for one.
  short(R, dt) {
    const P = this.plant, { w } = this, e = w.toe - w.heel, riding = R.mode === 'ground' && !R.rest;
    P.t += dt;
    if (abs(e) < 0.16 || sign(e) === this.turned) return;
    const was = this.turned; this.turned = sign(e);
    if (!riding || !was || w.sw > 0.5 || R.speed < 3.5 || R.speed > 25 || P.t < 0.4 || this.landed < 0.5 || max(w.tuck, w.brake, w.load) > 0.35) return;
    P.t = 0; P.side = e > 0 ? 1 : 0; P.dur = clamp(2.6 / R.speed, 0.16, 0.34); P.told = false;
  }

  blend(R, dt) {
    const { w, tgt, x, v } = this, flat = 1 - 0.75 * w.tuck;
    tgt.set(REST);
    layer(tgt, S.tuck, w.tuck);
    layer(tgt, S.right, sat(w.toe * 1.1) * flat); layer(tgt, LEFT, sat(w.heel * 1.1) * flat);
    layer(tgt, S.brake, w.brake * 0.9);
    if (w.sw > 0.001) layer(tgt, BACK[this.shoulder], w.sw * (1 - 0.6 * w.brake) * (1 - w.grind));
    if (w.rest > 0) layer(tgt, S.still, w.rest);
    layer(tgt, S.load, w.load * (1 - w.down));
    if (w.down > 0) {
      const on = w.down, k = w.knees;
      layer(tgt, S.sit, on * (1 - k)); layer(tgt, S.lean, on * (1 - k) * w.back); layer(tgt, S.knees, on * k); layer(tgt, S.over, w.lay); layer(tgt, S.shove, w.shove * on); layer(tgt, S.deep, w.deep);
    }
    if (w.rest > 0) { layer(tgt, S.lower, w.lower); layer(tgt, S.brush, w.brush); layer(tgt, S.stretch, w.stretch); layer(tgt, S.goggles, w.goggles); }
    if (w.grind > 0) { layer(tgt, S.along, w.grind * (1 - w.across)); layer(tgt, S.slide, w.grind * max(w.across, w.slide)); layer(tgt, S.nose, w.grind * w.nosep); layer(tgt, S.tail, w.grind * w.tailp); }
    if (w.ready > 0) { layer(tgt, S.stand, w.ready); if (R.show) layer(tgt, S.show, R.show * w.ready); }
    layer(tgt, S.pump, w.pump); layer(tgt, S.cheer, w.cheer); if (R.mode === 'finish' && w.cheer > 0.01) this.clack(R, tgt); this.party(R, tgt); this.greet(tgt); layer(tgt, S.rise, smooth(0.15, 0.8, w.kneel));

    if (w.air > 0.001) {
      const a = this.tmp; a.set(tgt);
      layer(a, S.float, 1); layer(a, S.drawn, w.drawn); layer(a, S.wrap, w.spin * 0.85); layer(a, S.ball, w.flip * 0.85);
      let sum = 0; for (const k in GRABS) sum += this.g[k];
      const k1 = sum > 1 ? 1 / sum : 1, tw = R.air && R.air.grab ? R.air.grab.tweak || 0 : this.tweak || 0;
      this.tweak = damp(this.tweak || 0, tw, 8, dt);
      for (const k in GRABS) if (this.g[k] > 0.001) { const u = this.g[k] * k1; layer(a, GRABS[k].a, u); layer(a, GRABS[k].b, u * this.tweak); }
      layer(a, S.eagle, w.wide); layer(a, S.pop, w.pop * (1 - w.wide)); layer(a, S.reach, w.reach);
      if (w.sw > 0.001) { const free = w.sw * (1 - sat(sum)) * (1 - w.spin); a[C.yaw] += (this.shoulder ? -1 : 1) * 0.25 * free; a[C.cyaw] += (this.shoulder ? -1 : 1) * 0.4 * free; }
      for (let i = 0; i < NC; i++) tgt[i] += (a[i] - tgt[i]) * w.air;
    }
    const quick = 1 + 0.7 * w.pop + 0.4 * exp(-this.landed * 6) + 0.4 * w.reach;
    if (this.settle) { x.set(tgt); v.fill(0); this.settle = false; }
    const n = max(1, Math.ceil(dt / 0.006)), h = dt / n;
    for (let i = 0; i < NC; i++) {
      const [f, z] = GROUP[i], om = TAU * f * quick, k = om * om, c = 2 * z * om, g = tgt[i];
      let xi = x[i], vi = v[i];
      for (let s = 0; s < n; s++) { vi += (k * (g - xi) - c * vi) * h; xi += vi * h; }
      x[i] = xi; v[i] = vi;
    }
    this.out.set(x);
    this.live(R, dt, this.clock);
  }
  greet(tgt) {
    const k = this.w.wave; if (k <= 0.0005) return;
    if (this.w.ready > 0.5) return layer(tgt, S.wave, k);
    for (const i of ARM) if (S.wave[i] === S.wave[i]) tgt[i] += (S.wave[i] - tgt[i]) * k;
  }

  // The celebrations, as in pose.js, from skiparty.js: all of it while standing, only arms and poles on the move.
  party(R, tgt) {
    const { fx, w } = this, k = w.joy; fx.flip = fx.lift = fx.yaw = fx.down = fx.along = fx.across = fx.strum = fx.plant = fx.leave = 0; fx.d.fill(0); if (k < 0.002) return;
    const j = joyOf(R.joy), t = this.joyT >= 0 ? (this.joyLast = this.joyT) : this.joyLast || 0;
    if (this.full) j.play(min(t, long(R.joy)), (name, by) => layer(tgt, PARTY[name], by * k), fx);
    else { j.ride(t, (name, by) => { const s = PARTY[name], u = by * k * (1 - w.air); for (const i of ARMS) if (s[i] === s[i]) tgt[i] += (s[i] - tgt[i]) * u; }, fx); for (let i = 0; i < NC; i++) if (!ARMS.includes(i)) fx.d[i] = 0; fx.flip = fx.lift = fx.yaw = fx.down = 0; }
    fx.down *= k; fx.along *= k; fx.across *= k; fx.strum *= k; fx.plant *= k; fx.leave *= k;
  }
  // Both arms up at the bottom of the run, which pose.js times by itself.
  clack(R, tgt) {
    const { cross, hop } = clack(R.t - 2.7), k = this.w.cheer; layer(tgt, PARTY.open, k); layer(tgt, PARTY.cross, cross * k);
    tgt[C.py] += hop * k; tgt[C.ay] += hop * k; tgt[C.by] += hop * k;
  }

  // Small things that keep the figure alive, added after the springs so they stay crisp.
  live(R, dt, t) {
    const { w, out: o } = this, go = sat(R.speed / 14), ground = 1 - w.air, held = 1 - 0.8 * max(w.stakeL, w.stakeR);
    const near = qrot(qconj(this.root), this.acc);
    o[C.px] += wander(t * 1.1, 1) * 0.008 * ground; o[C.pz] += wander(t * 1.3, 2) * 0.012 * ground;
    o[C.cyaw] += wander(t * 0.9, 3) * 0.04; o[C.cpitch] += wander(t * 1.2, 4) * 0.03; o[C.croll] += wander(t * 1.0, 5) * 0.025;
    for (const [i, s] of [[C.lx, 6], [C.rx, 9]]) { o[i] += wander(t * 1.6, s) * 0.016 * held; o[i + 1] += wander(t * 1.9, s + 1) * 0.022 * held; o[i + 2] += wander(t * 1.5, s + 2) * 0.020 * held; }
    const br = sin(t * 2.1); o[C.cpitch] -= 0.012 * br * (0.6 + w.ready); o[C.ly] += 0.005 * br; o[C.ry] += 0.005 * br;
    if (w.rest > 0.001) {
      const deep = sin(t * 1.7 + 0.5 * sin(t * 0.31)), tap = w.brush * max(0, sin(t * 11)) * 0.075;
      o[C.cpitch] -= 0.022 * deep * w.rest; o[C.ly] += 0.010 * deep * w.rest; o[C.ry] += 0.010 * deep * w.rest + tap; o[C.rx] += tap * 0.6;
      o[C.croll] += 0.04 * wander(t * 0.35, 21) * w.rest; o[C.px] += 0.022 * wander(t * 0.4, 23) * w.rest * (1 - w.down);
      o[C.lead] += 0.05 * wander(t * 0.23, 25) * w.rest * (1 - w.down); // a ski slid forward and back
    }
    // Hands are loose weights: they float when the skier drops and sink when the snow pushes back.
    const [fx, fy, fz] = this.float.map((s, i) => s.step(clamp(near[i], -14, i === 1 ? 22 * (0.5 + 0.5 * ground) : 14) * 0.0030, dt));
    o[C.ly] -= fy * 1.2; o[C.ry] -= fy * 1.3; o[C.lz] -= fz; o[C.rz] -= fz; o[C.lx] -= fx; o[C.rx] -= fx;
    // Arms wheel gently in empty air and flail when balance goes; the skis scissor.
    const free = w.free * (1 - w.pop) * (1 - 0.7 * w.reach), a1 = t * 7.2, a2 = t * 6.3 + 1.9, wh = 0.055 * free * (1 + 0.6 * w.flip), wb = w.wobble * 0.20, b1 = t * 11.5, b2 = t * 10.1 + 2.2;
    o[C.ly] += sin(a1) * wh + (0.10 + sin(b1)) * wb; o[C.lz] += cos(a1) * wh + cos(b1) * wb * 0.7; o[C.lx] += w.wobble * 0.10;
    o[C.ry] += sin(a2) * wh + (0.10 + sin(b2)) * wb; o[C.rz] += cos(a2) * wh + cos(b2) * wb * 0.7; o[C.rx] -= w.wobble * 0.10;
    o[C.le] += w.wobble * 0.4; o[C.re] += w.wobble * 0.4; o[C.croll] += sin(b1 * 0.5) * wb * 0.5; o[C.lo] += w.wobble * 0.5; o[C.ro] += w.wobble * 0.5;
    const cut = sin(t * 4.1) * 0.10 * free * (1 - 0.6 * w.spin); o[C.ap] += cut; o[C.cp] -= cut; o[C.az] -= cut * 0.35; o[C.bz] += cut * 0.35;
    if (w.joy > 0.002) for (let i = 0; i < NC; i++) o[i] += this.fx.d[i] * w.joy;
    if (w.wave > 0.01) { o[C.lx] += sin(t * 9.5) * 0.13 * w.wave; o[C.lo] += sin(t * 9.5 - 0.5) * 0.25 * w.wave; }
    if (w.cheer > 0.01 && R.cheer > 0) { const u = sin(t * 11) * 0.07 * w.cheer; o[C.ly] += u; o[C.ry] += sin(t * 11 + 0.5) * 0.07 * w.cheer; o[C.py] += u * 0.25; }
    const bal = w.grind * clamp(R.grind ? R.grind.balance || 0 : 0, -1, 1);
    o[C.ly] += bal * 0.18; o[C.ry] -= bal * 0.18; o[C.croll] += bal * 0.12; o[C.pz] += bal * 0.05;

    // Shoulders and head lead a spin before the skis follow.
    const om = qrot(qconj(R.q), this.om), lead = clamp(om[1] * 0.085, -0.62, 0.62) * w.air * (1 - 0.7 * w.reach);
    o[C.cyaw] = clamp(o[C.cyaw] + lead, -1.0, 1.0); o[C.yaw] += lead * 0.25; this.lead = lead;

    // The pole that touches the snow as a turn begins: the hand goes forward, the wrist flicks the tip ahead.
    const P = this.plant, u = P.t / P.dur; P.k = damp(P.k, u < 1.35 && w.air < 0.3 && !R.rest ? 1 : 0, u < 1.35 ? 26 : 12, dt);
    if (P.k > 0.002) { const i = P.side ? C.rx : C.lx, k = P.k; o[i] += (P.side ? -1 : 1) * 0.05 * k; o[i + 1] += 0.05 * k; o[i + 2] += lerp(0.16, 0.0, sat(u - 0.4)) * k; o[C.cyaw] += (P.side ? 1 : -1) * 0.06 * k; }

    // Legs soak up terrain; the head hardly notices.
    if (this.hit) { this.dip.v += 3.4 * this.thump + 0.6; this.hit = false; }
    this.dip.step(0, dt);
    const soak = clamp(R.absorb || 0, -1, 1) * ground;
    const chatter = ground * (1 - w.ready) * go * (R.surface === 'ice' ? 0.005 : 0.0025) * sin(t * 61) * sin(t * 17);
    const drop = soak * (soak > 0 ? 0.25 : 0.07) + clamp(this.dip.x, -0.04, 0.27) + chatter;
    o[C.py] -= drop; o[C.pz] -= drop * 0.20; o[C.pitch] += drop * 1.0; o[C.cpitch] -= drop * 0.15;
    o[C.ly] += drop * 0.30; o[C.ry] += drop * 0.30; o[C.lz] += drop * 0.12; o[C.rz] += drop * 0.12;
    if (w.ready > 0.5) { const c = t % 9.5; this.hop = c > 7.9 && c < 8.75 ? (c - 7.9) / 0.85 : 0; } else this.hop = 0;
  }

  // ---- from channels to joints -----------------------------------------------------------------------
  body(R, dt, env) {
    const { w, out: o } = this;
    this.root = this.balance(R, dt);
    const inv = qconj(this.root), rel = qmul(inv, R.q), a = this.loose = max(w.air, w.lay);
    // The ride's frame on the snow is the slope itself; how far physics tips it is only used to lie back against a skid.
    const n = qrot(inv, this.ground), z = norm(reject(qrot(rel, Z), n)), flat = qbasis(cross(n, z), n, z), tip = qrot(qconj(flat), qrot(rel, Y));
    const tilt = atan2(-tip[0], tip[1]) * (1 - a), edge = w.toe - w.heel, bite = 0.55 + 0.45 * (R.carve ?? 0.5);
    const into = edge * 0.80 * bite + tilt * 0.75 * w.brake;
    this.lean = damp(this.lean ?? 0, clamp(into, -0.90, 0.90) * (1 - w.air), this.landed < 0.2 ? 20 : 12, dt);
    const { lean } = this;
    // Where the ride is really going, seen from the skis: that is where the chest wants to face when they are across the hill.
    const go = qrot(qmul(qconj(flat), inv), R.rest && this.hill ? mul(this.hill.up, -1) : R.vel), side = atan2(go[0], go[2]), sideways = max(w.brake * smooth(1, 4, R.speed), w.rest * 0.55 * (1 - w.down), w.grind * max(w.slide, w.across) * 0.8);
    if (w.sw < 0.02 || w.sw < 0.5 && abs(lean) > 0.1) this.shoulder = lean > 0.02 ? 1 : lean < -0.02 ? 0 : this.shoulder;
    let turnTo = clamp(side, -1.5, 1.5) * sideways;

    let hopY = 0;
    if (this.hop > 0) { // sink, spring, sink again
      const h = this.hop, sink = bumpAt(h, 0.18, 0.2) + bumpAt(h, 0.86, 0.16) * 0.8;
      hopY = 0.09 * max(0, sin(PI * clamp((h - 0.32) / 0.42, 0, 1))); o[C.py] -= 0.11 * sink; o[C.pitch] += 0.14 * sink;
    }
    // Skis across a rail that physics rides straight: turned toward whichever side the chest is open to.
    if (w.across < 0.02) this.way = lean < 0 ? 1 : -1;
    const across = w.across * w.grind * this.way * PI / 2; if (across) turnTo = -across * 0.62;
    const F = qnorm(qmul(qslerp(flat, rel, max(a, w.grind)), qaxis(Y, across + this.fx.yaw * w.joy)));
    this.bq = F; this.bp = [0, hopY + w.grind * 0.004, 0]; this.over = across;

    // Hips and chest. The upper body leans in less than the legs: that angulation is what holds an edge.
    const lq = qaxis(Z, lean), turned = qmul(this.bq, qconj(qslerp(flat, rel, a))); // hips stay with the skis when those turn across a rail
    const at = across ? qrot(qaxis(Y, across), [o[C.px], o[C.py], o[C.pz]]) : [o[C.px], o[C.py], o[C.pz]], hips = qrot(lq, at); hips[1] += hopY * 0.8;
    const anat = (yaw, pitch, roll) => qmul(qaxis(Y, yaw), qmul(qaxis(Z, roll), qaxis(X, pitch)));
    let qh = qmul(qaxis(Z, lean * 0.62), anat(o[C.yaw] + across + turnTo * 0.42, o[C.pitch], o[C.roll]));
    let qc = qmul(qaxis(Z, -lean * 0.34), qmul(qh, anat(o[C.cyaw] + turnTo * 0.45, o[C.cpitch], o[C.croll])));
    if (w.lay > 0.001 && this.hill) { const q = this.lying(); qh = qmul(q, qh); qc = qmul(q, qc); }

    if (w.rest > 0.001) this.seat(R, env, this.bp, SEAT);
    let ph = w.down > 0.001 ? mix3(hips, this.sat, w.down) : hips; this.flat = 0;
    if (this.fx.down > 0.001) { const l = this.recline(R, env), k = this.flat = smooth(0.30, 1, this.fx.down); ph = mix3(ph, l.p, smooth(0, 0.75, this.fx.down)); qh = qslerp(qh, qmul(l.q, qaxis(Y, 0.20)), k); qc = qslerp(qc, l.q, k); }
    this.place(R, dt, env, ph, qh);
    const feet = this.skis;
    this.contacts();
    const torso = () => {
      ph = this.legRoom(ph, qh, feet);
      const qs = qslerp(qh, qc, 0.5), ps = add(ph, qrot(qh, sub(J.spine, J.pelvis))), pc = add(ps, qrot(qs, sub(J.chest, J.spine)));
      return { qs, ps, pc };
    };
    let tr = torso();
    // Hands that must touch a ski decide how far the torso has to go: fold and shift until they reach.
    const firm = max(this.hold[0], this.hold[1]);
    if (firm > 0) {
      const ph0 = ph, qc0 = qc;
      for (let it = 0; it < 6; it++) {
        let moved = false;
        for (let i = 0; i < 2; i++) {
          const c = this.hold[i] / firm, L = SIDES[i]; if (c <= 0) continue;
          const sh = add(tr.pc, qrot(qc, sub(L.shoulder, J.chest))), to = sub(this.wristAt(i, sh), sh), d = len(to), far = d - (L.la + L.lf) * 0.955;
          if (far <= 0.002) continue;
          moved = true;
          const dir = mul(to, 1 / d), ax = cross(sub(sh, tr.ps), dir), l = len(ax);
          if (l > 1e-4) qc = qnorm(qmul(qaxis(mul(ax, 1 / l), min(far * 0.70 / max(l, 0.12), 0.20) * c), qc));
          ph = mad(ph, dir, far * 0.45 * c);
        }
        if (!moved) break;
        tr = torso();
      }
      if (firm < 1) { qc = qslerp(qc0, qc, firm); ph = mix3(ph0, ph, firm); tr = torso(); }
    }
    this.qh = qh; this.ph = ph; this.qc = qc; this.pc = tr.pc; this.qs = tr.qs; this.ps = tr.ps;
    for (let i = 0; i < 2; i++) {
      const L = SIDES[i], leg = this.legs[i], f = feet[i];
      leg.S = add(ph, qrot(qh, sub(L.hip, J.pelvis))); leg.W = f.p.slice(); leg.q = f.q;
      // Knees go over the skis, and out only as far as asked.
      twoBone(leg, L.lt, L.ls, add(add(f.toe, mul(qrot(f.q, X), L.s * (o[i ? C.kt : C.kn] + 0.05) * 2)), mul(qrot(qh, Z), 0.25)));
    }
    this.armsAndHead(R, dt, env, lean);
  }

  // On your back behind the skis, along the snow that is there: where the hips go and which way the body lies.
  recline(R, env) {
    const inv = qconj(this.root), high = (z) => { const p = add(R.pos, qrot(this.root, [0, 0, z])); return qrot(inv, [0, (env.heightAt ? env.heightAt(p[0], p[2]) : R.groundY ?? R.pos[1]) - p[1], 0])[1]; }, a = high(-0.58), b = high(-1.30);
    return { p: [0.02, a + 0.230, -0.58], q: qaxis(X, -PI / 2 + 0.03 - atan2(b - a, 0.72)) };
  }

  // Both skis: on the snow each finds its own height and slope, in the air each goes where the shape says.
  place(R, dt, env, ph, qh) {
    const { w, out: o, bq: F, bp, loose } = this, on = (1 - loose) * (1 - w.grind), x = qrot(F, X), y = qrot(F, Y), z = qrot(F, Z);
    const lift = on * (R.rest ? 1 - w.rest : 1) * clamp((R.pos[1] - (R.groundY ?? R.pos[1])), 0, 0.3), deep = lerp(-0.007, 0.005, sat(R.powder ?? 0.3)) * on; // a ski is thin: any lower, and snow would hide it
    const world = (p) => add(R.pos, qrot(this.root, p)), down = qrot(qconj(this.root), Y), square = clamp((R.n || Y)[1], 0.05, 1); // from straight down to square off the snow: on a wall they are not the same
    let lean = 0; const tilt = this.tilts ||= [0, 0], at = this.ats ||= [[], []], k = 1 - exp(-26 * dt);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, c = i ? C.bx : C.ax;
      let p = add(bp, add(add(mul(x, s * o[C.gap] + o[c]), mul(y, o[c + 1])), mul(z, s * o[C.lead] + o[c + 2])));
      const f = this.feel[i];
      if (on > 0.01 && env.heightAt) { // what the snow does under this ski that the slope as a whole does not
        const off = (q) => { const P = world(q); return clamp(env.heightAt(P[0], P[2]) - P[1], -6, 6); }, end = (q) => { const d = off(q) * square; return d < -0.13 ? 0 : min(d, 0.3); };
        const p0 = w.joy > 0.002 ? mad(p, y, -this.fx.d[c + 1] * w.joy) : p; // a foot that keeps time is lifted on purpose
        const mid = clamp(off(p0), -0.3, 0.3), a = end(mad(p0, z, FEEL)) - mid * square, b = end(mad(p0, z, -FEEL)) - mid * square;
        f[0] += (mid - f[0]) * (dt > 0 && this.settled ? 1 - exp(-60 * dt) : 1); f[1] += (clamp(a, -0.16, 0.2) - f[1]) * (this.settled ? k : 1); f[2] += (clamp(b, -0.16, 0.2) - f[2]) * (this.settled ? k : 1);
      } else { f[0] = damp(f[0], 0, 12, dt); f[1] = damp(f[1], 0, 12, dt); f[2] = damp(f[2], 0, 12, dt); }
      p = add(mad(p, down, (f[0] + lift) * (on > 0.01 ? on : 1)), mul(y, max(0, (f[1] + f[2]) * 0.25) * on));
      at[i] = p;
      const L = SIDES[i], hip = add(ph, qrot(qh, sub(L.hip, J.pelvis))), v = sub(hip, mad(p, y, SKI.sole + 0.11));
      tilt[i] = atan2(-dot(v, x), max(dot(v, y), 0.05)); lean += tilt[i] * 0.5;
    }
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, c = i ? C.bx : C.ax, f = this.feel[i], S0 = this.skis[i], fly = max(loose, w.grind);
      // Edges: a ski stands square under its leg, near enough, and both stand at the same angle.
      const same = lerp(lean + 0.10 * clamp(this.lean * 4, -1, 1) * (1 - fly), lerp(tilt[i], lean, 0.5) * 0.55 * (1 - w.grind), fly), roll = clamp(same, -1.05, 1.05) + o[c + 5] + o[C.br];
      const pitch = o[c + 4] + o[C.bp] + atan2((f[2] - f[1]) * on, 2 * FEEL);
      const q = qnorm(qmul(F, qmul(qaxis(Y, o[c + 3] + o[C.bw]), qmul(qaxis(X, pitch), qaxis(Z, roll)))));
      const p = mad(at[i], y, on * (SKI.waist * abs(sin(roll)) * 0.9 - deep) + (w.grind ? w.grind * abs(sin(pitch)) * 0.10 : 0));
      S0.q = q; S0.at = p; S0.toe = qrot(q, Z);
      S0.p = add(p, qrot(q, [0, SKI.sole + J.ankle[1], J.ankle[2] - SKI.mid]));
      // The middle of a ski is pressed down between its ends, and springs back when the weight is gone.
      const press = on * (0.010 + 0.022 * abs(this.lean) + 0.02 * sat(R.absorb || 0)), belly = on * clamp((f[1] + f[2]) * 0.35, -0.03, 0.06), arc = -0.012 * loose;
      this.bends[i * 2] = o[C.fn] + press + belly + arc; this.bends[i * 2 + 1] = o[C.ft] + press * 0.8 + belly + arc;
    }
  }

  // Which hands are on a ski, and where.
  contacts() {
    const { w } = this; let hl = 0, hr = 0;
    for (const k in GRABS) {
      const g = GRABS[k], a = this.g[k]; if (a < 0.002) continue;
      if (g.hand) hr += a; else hl += a;
      const G = this.grip[g.hand], f = clamp(a / max(g.hand ? hr : hl, 1e-3), 0, 1), S0 = this.skis[g.ski];
      const p = add(S0.at, qrot(S0.q, g.at)), out = qrot(S0.q, g.out), up = qrot(S0.q, Y);
      if (f >= 0.999) { G.p = p; G.o = out; G.n = up; } else { G.p = mix3(G.p, p, f); G.o = norm(mix3(G.o, out, f)); G.n = norm(mix3(G.n, up, f)); }
    }
    this.hold[0] = smooth(0.06, 0.94, hl) * w.air; this.hold[1] = smooth(0.06, 0.94, hr) * w.air;
    for (let i = 0; i < 2; i++) if (this.hold[i] > 0 && this.grip[i].p) { const G = this.grip[i]; G.p = mad(G.p, G.o, (1 - this.hold[i]) * 0.10); }
  }

  armsAndHead(R, dt, env, lean) {
    const { w, out: o, qc, pc, qh } = this, inv = qconj(this.root), P = this.plant;
    const f = qrot(qc, Z), flat = norm([f[0], 0, f[2]]), level = qmul(qaxis(Z, lean * 0.45), qbasis(cross(Y, flat), Y, flat)), fr = qslerp(level, qc, lerp(0.42, 1, this.flat)), { fx } = this;
    const high = (p) => { const q = add(R.pos, qrot(this.root, p)); return env.heightAt ? env.heightAt(q[0], q[2]) : R.groundY ?? R.pos[1]; };
    for (let i = 0; i < 2; i++) {
      const L = SIDES[i], s = L.s, arm = this.arms[i], pole = this.poles[i], k = i ? C.rx : C.lx, h = [o[k], o[k + 1], o[k + 2]], hd = norm(h), c = this.hold[i];
      const raise = 0.05 + 0.40 * smooth(-0.35, 1, hd[1]), fwd = 0.20 * clamp(hd[2], -0.8, 1);
      arm.clav = qmul(qc, qmul(qaxis(Z, s * raise * (1 - c)), qaxis(Y, -s * (fwd * (1 - c) + 0.16 * c))));
      const S0 = arm.S = add(add(pc, qrot(qc, sub(L.clav, J.chest))), qrot(arm.clav, sub(L.shoulder, L.clav)));
      let W = add(S0, qrot(fr, h)), el = o[i ? C.re : C.le], out = qrot(fr, norm([s * lerp(0.30, 0.95, el), lerp(-0.75, -0.05, el), lerp(-0.62, -0.55, el)]));
      // Where the pole points, from the shape.
      const pa = o[i ? C.ra : C.la], po = o[i ? C.ro : C.lo], face = R.mode === 'air' || w.air > 0.5 ? fr : level;
      let d = norm(qrot(face, [s * sin(po), -cos(pa) * cos(po), -sin(pa) * cos(po)])), sure = 0;
      // Leaning on it: the tip stays put in the snow and the hand goes where the pole ends.
      const apart = i ? fx.plant : 0, stake = max((i ? w.stakeR : w.stakeL) * (1 - w.air), apart);
      if (stake > 0.001) {
        const kn = w.knees * w.down, spot = add(S0, qrot(level, [s * (lerp(0.17, 0.12, kn) + 0.44 * apart), 0, lerp(0.40, 0.42, kn) - 0.26 * apart])), y0 = add(R.pos, qrot(this.root, spot))[1];
        const tip = add(spot, qrot(inv, [0, high(spot) - y0 - 0.05, 0])), want = add(S0, qrot(level, [s * (0.10 + 0.24 * apart), -0.30, 0.34 - 0.18 * apart])), dir = norm(sub(want, tip));
        W = mix3(W, mad(tip, dir, POLE.reach), stake); d = norm(mix3(d, mul(dir, -1), stake)); sure = stake; out = norm(mix3(out, qrot(level, [s * 0.75, -0.5, -0.4]), stake));
        pole.at = tip;
      }
      if (i) W = this.letGo(R, dt, W, d, sure);
      if (i && fx.strum > 0.001) { const p = this.poles[0], g = this.arms[0].W, u = qrot(inv, p.d), n = norm(reject(qrot(fr, Y), u)); W = mix3(W, add(mad(mad(g, u, 0.60), n, 0.03 + 0.075 * sin(this.clock * 17)), qrot(fr, [-0.04, 0, 0.075])), fx.strum); }
      W = this.onSnow(i, W, R, dt, env, lean);
      if (w.down > 0.001) { // a hand on the knee that is up
        const laid = w.down * (1 - w.lay) * (1 - max(i ? w.plantR : w.plantL, stake)) * (1 - max(w.brush, w.stretch, i ? 0 : w.goggles, w.lower, w.cheer, i ? 0 : w.wave));
        if (laid > 0.001) { const l = this.legs[i], on = add(mix3(l.S, l.E, 0.94), [s * 0.0, 0.085, 0.01]); W = mix3(W, on, smooth(0, 1, laid)); out = norm(mix3(out, qrot(fr, norm([s * 0.8, -0.45, -0.3])), laid)); }
      }
      if (c > 0) { const g = this.wristAt(i, S0); W = mix3(W, g, c); out = norm(mix3(out, norm(add(mul(this.grip[i].o, 0.55), qrot(fr, [s * 0.75, 0.1, -0.35]))), c)); }
      arm.W = W; twoBone(arm, L.la, L.lf, out);
      if (!i && fx.across > 0.001) d = qrot(level, wayRound(ROUND, qrot(qconj(level), d), fx.across));
      if (fx.along > 0.001) d = norm(mix3(d, norm(sub(arm.W, S0)), fx.along));
      // Planting: the tip swings from ahead of the skier to behind while it is on the snow.
      const u = P.t / P.dur;
      if (P.k > 0.002 && P.side === i && c < 0.01) {
        const tip = add(arm.W, qrot(level, [s * 0.16, 0, lerp(0.50, -0.30, sat(u * 0.9))])), y0 = add(R.pos, qrot(this.root, tip))[1], hit = add(tip, qrot(inv, [0, high(tip) - y0 + 0.02 - 0.05 * smooth(0.15, 0.35, u) * smooth(1.1, 0.8, u), 0]));
        d = norm(mix3(d, norm(sub(hit, arm.W)), P.k)); sure = max(sure, P.k);
        if (u > 0.2 && !P.told) { P.told = true; this.taps++; }
      }
      this.swingPole(i, d, sure, R, dt, env);
      // The fist closes round the pole: the pole is the axis of the hand, the fingers go on from the forearm as well as they can.
      const down = qrot(inv, pole.d), fd = norm(sub(arm.W, arm.E)), along = arm.along = this.turnHand(arm.along, norm(reject(add(fd, qrot(fr, [0, -0.1, 0.12])), down)), down, dt), th = mul(down, -1), palm = mul(cross(along, th), s); // thumb up the pole, palm toward the body
      let q = handFrame(along, palm, s);
      if (this.skim[i] > 0.01) q = qslerp(q, handFrame(norm(reject(add(fd, qrot(fr, [0, 0, 0.3])), Y)), [0, -1, 0], s), this.skim[i]);
      if (c > 0) q = qslerp(q, handFrame(this.grip[i].along, this.grip[i].palm, s), c);
      arm.curl = lerp(o[i ? C.rc : C.lc], 1, c) * (1 - 0.35 * this.skim[i]); arm.q = qmul(q, L.qHand);
    }
    const chin = this.gaze(R, dt, env, inv), up = norm(mix3(qrot(qc, Y), qrot(inv, Y), 0.55 * (1 - w.flip * 0.8)));
    const zc = norm(chin), xc = norm(cross(up, zc)), want = qmul(qconj(qc), qbasis(xc, cross(zc, xc), zc)), most = lerp(1.22, 1.38, w.sw);
    this.look = this.settled ? qslerp(this.look, limit(want, most), 1 - exp(-9 * dt)) : limit(want, most);
    this.settled = true;
    const nod = qmul(this.look, qmul(qaxis(Y, o[C.hy]), qaxis(X, -o[C.hp])));
    this.qn = qmul(qc, qslerp(qid(), nod, 0.42)); this.qk = qmul(qc, nod);
  }

  // As a pole swings past in line with the forearm, the way the fingers would go turns right over. The hand follows no faster than a hand can.
  turnHand(was, want, axis, dt) {
    if (!was || !this.settled || !(dt > 0)) return want;
    const a = reject(was, axis), l = len(a); if (l < 0.05) return want;
    const x = mul(a, 1 / l), y = cross(axis, x), turn = atan2(dot(want, y), dot(want, x)), most = 13 * dt; if (abs(turn) <= most) return want;
    const t = sign(turn) * most; return add(mul(x, Math.cos(t)), mul(y, sin(t)));
  }

  // The right hand lets go of a pole that is planted, does something else, and comes back for it. Returns where the hand is to be.
  letGo(R, dt, W, d, sure) {
    const { fx } = this, P = this.poles[1]; let L = this.left;
    if (fx.leave > 0 && !L && P.g && sure > 0.9) L = this.left = { g: P.top.slice(), d: P.d.slice(), w: add(R.pos, qrot(this.root, this.arms[1].W)), at: R.pos.slice(), k: 1 };
    if (!L) return W;
    L.k = fx.leave > 0 ? 1 : damp(L.k, 0, 9, dt); if (L.k < 0.01 || len(sub(R.pos, L.at)) > 0.4) { this.left = null; return W; }
    const inv = qconj(this.root), k = L.k * (1 - fx.leave), to = qrot(inv, L.d); for (let a = 0; a < 3; a++) d[a] += (to[a] - d[a]) * k;
    return mix3(W, qrot(inv, sub(L.w, R.pos)), k);
  }

  // A pole is a light stick held at one end: it lags behind the hand, and never goes through the snow.
  swingPole(i, d, sure, R, dt, env) {
    const pole = this.poles[i], want = qrot(this.root, d);
    pole.now = pole.now ? norm(mix3(pole.now, want, 1 - exp(-lerp(this.doll ? 9 : 17, 60, sure) * dt))) : want;
    this.snowAt = this.fx.flip ? null : env.heightAt; pole.deep = 0.06 * sure; pole.d = this.clear(i, add(R.pos, qrot(this.root, this.arms[i].W)), pole.now);
  }
  // The same pole from a hand at G, turned up as far as it takes to keep the tip out of the snow.
  clear(i, G, v) {
    const L = SIDES[i], h = this.snowAt; if (h) for (let it = 0; it < 4; it++) {
      const x = G[0] + v[0] * POLE.reach, z = G[2] + v[2] * POLE.reach, least = clamp((h(x, z) + 0.012 - this.poles[i].deep - G[1]) / POLE.reach, -1, 0.9);
      if (v[1] >= least) break;
      let l = Math.hypot(v[0], v[2]); const b = l > 0.05 ? [v[0] / l, v[2] / l] : (() => { const q = qrot(this.root, [L.s * 0.4, 0, -1]); l = Math.hypot(q[0], q[2]) || 1; return [q[0] / l, q[2] / l]; })(), f = sqrt(max(0, 1 - least * least));
      v = [b[0] * f, least, b[1] * f];
    }
    return v;
  }

  gaze(R, dt, env, inv) {
    const { w } = this, t = this.clock, nose = qrot(this.root, Z);
    let dir = R.speed > 1.5 ? norm(R.vel) : mul(nose, R.isSwitch ? -1 : 1);
    if (R.mode === 'air' || w.air > 0.5) dir = norm([dir[0], min(dir[1], 0.1) - 0.30 * smooth(1.2, 0.2, R.air ? R.air.eta : 1), dir[2]]);
    else { dir = norm(add(dir, [0, 0.10, 0])); dir = norm(mad(dir, cross(dir, Y), clamp(R.edge || 0, -1, 1) * 0.42)); }
    let d = qrot(inv, dir);
    if (this.flat > 0) d = norm(mix3(d, [0.10 * sin(t * 0.7), 1, 0.35], this.flat)); // the sky
    if (d[2] < 0 && w.sw > 0.05) { const s = this.shoulder ? -1 : 1, r = Math.hypot(d[0], d[2]); d = norm(mix3(d, [s * r * 0.93, d[1], -r * 0.36], w.sw * sat(-d[2] * 2))); } // over that shoulder, not straight through the back of the neck
    if (w.ready > 0.01) { const a = 0.75 * wander(t * 0.33, 11); d = norm(mix3(d, [sin(a), 0.02 + 0.06 * wander(t * 0.4, 13), cos(a)], w.ready)); }
    if (w.rest > 0.01) { // down the valley, a little to one side or the other of it
      const h = this.hill ? qrot(inv, this.hill.up) : [0, 0, -1], look = 0.6 * wander(t * 0.27, 11), a = clamp(atan2(-h[0], -h[2]), -1.45, 1.45) * lerp(0.8, 0.95, w.down) + look;
      d = norm(mix3(d, [sin(a), 0.05 * wander(t * 0.4, 13) - 0.04, cos(a)], w.rest * (1 - w.lay)));
    }
    if (w.cheer > 0.01 && !R.look) d = norm(mix3(d, [0.35, 0.55, 0.85], w.cheer));
    if (R.look) this.at = R.look; this.eyes = damp(this.eyes || 0, R.look ? 1 : 0, 5, dt);
    if (this.eyes > 0.01) d = norm(mix3(d, qrot(inv, norm(sub(this.at, add(R.pos, [0, 1.4, 0])))), this.eyes));
    if (w.back2 > 0.01) d = norm(mix3(d, [(this.over2 < 0 ? -1 : 1) * 0.9, 0.12, -0.42], w.back2));
    if (w.air > 0.01 && this.lead) { const l = [sin(this.lead * 2.6), -0.12, cos(this.lead * 2.6)]; d = norm(mix3(d, l, w.spin * 0.55)); }
    return d;
  }

  twist(o, k) { if (k > 0.001) { const s = this.over2 < 0 ? -1 : 1; o[C.cyaw] += 0.62 * k * s; o[C.yaw] += 0.24 * k * s; } }
  // Hands stay out of the snow, unless one is asked to lean on it.
  onSnow(i, W, R, dt, env) {
    const { w } = this; this.skim[i] = w.rest > 0.001 ? (i ? w.deep : w.plantL) : damp(this.skim[i], 0, 10, dt);
    if (R.mode === 'air') return W;
    const p = add(R.pos, qrot(this.root, W)), goal = (env.heightAt ? env.heightAt(p[0], p[2]) : R.groundY ?? R.pos[1]) + 0.06 + this.sunk, low = max(p[1], goal);
    return add(W, qrot(qconj(this.root), [0, lerp(low, goal, this.skim[i]) - p[1], 0]));
  }

  // ---- falling --------------------------------------------------------------------------------------------
  fall(R, dt, env) {
    if (!this.doll) { this.tossed = 0; this.was = this.skis.map((s) => ({ at: qrot(qconj(R.q), sub(add(R.pos, qrot(this.root, s.at)), R.pos)), q: qmul(qconj(R.q), qmul(this.root, s.q)) })); this.dice = fractOf(this.clock * 7.31) * TAU; }
    this.tossed += dt; this.env = env; this.R = R;
    super.fall(R, dt, env);
    this.loose = 1;
    for (let i = 0; i < 2; i++) { // poles hang from the hands by their straps
      const a = this.arms[i], fd = norm(sub(a.W, a.E)), down = qrot(qconj(this.root), [0, -1, 0]);
      this.swingPole(i, norm(add(mul(down, 0.75), add(mul(fd, 0.5), [SIDES[i].s * 0.35, 0, 0]))), 0, R, dt, env);
      this.bends[i * 2] = this.bends[i * 2 + 1] = 0.02 * sin(this.tossed * 21 + i * 2) * exp(-this.tossed * 2);
    }
  }
  // Only while falling: every ski goes its own way, as far as a leg lets it, and none of them into the snow.
  feet() {
    const { R, env } = this, t = this.tossed, k = exp(-t * 7), wild = 0.35 + 0.65 * sat(len(R.vel) / 6), out = this.skis;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, d = this.dice + i * 2.1, S0 = out[i], a = 0.50 * (0.4 + 0.6 * wild);
      let q = qmul(qaxis(Y, s * 0.30 + a * sin(t * 5.3 + d)), qmul(qaxis(X, a * 0.9 * sin(t * 6.1 + d * 1.7)), qaxis(Z, a * 0.8 * sin(t * 4.7 + d * 2.3)))), at = [s * (0.19 + 0.05 * sin(t * 4 + d)), 0.03, 0.12 * sin(t * 5.7 + d)];
      q = qslerp(q, this.was[i].q, k); at = mix3(at, this.was[i].at, k);
      if (env.heightAt) {
        const W = (p) => add(R.pos, qrot(R.q, p)), deep = (p) => { const P = W(p); return env.heightAt(P[0], P[2]) - P[1]; };
        // Lay it along the snow as far as a tip digs in, then lift what is left.
        let dig = max(deep(add(at, qrot(q, [0, 0, SKI.half]))), deep(add(at, qrot(q, [0, 0, -SKI.half]))));
        if (dig > 0.02) {
          const n = qrot(qconj(R.q), R.n || Y), z0 = qrot(q, Z), z = norm(reject(z0, n)), ax = cross(z0, z), l = len(ax);
          if (l > 1e-3) q = qmul(qaxis(mul(ax, 1 / l), Math.asin(min(l, 1)) * sat((dig + 0.05) / (SKI.half * l + 0.05))), q);
          dig = max(deep(at), deep(add(at, qrot(q, [0, 0, SKI.half]))), deep(add(at, qrot(q, [0, 0, -SKI.half]))));
        } else dig = max(dig, deep(at));
        if (dig > 0) at = add(at, qrot(qconj(R.q), [0, min(dig, 0.5), 0]));
      }
      S0.q = q; S0.at = at; S0.toe = qrot(q, Z); S0.p = add(at, qrot(q, [0, SKI.sole + J.ankle[1], J.ankle[2] - SKI.mid]));
    }
    return out;
  }

  // ---- joints to matrices --------------------------------------------------------------------------------
  // Runs last thing before the matrices are written, when both hands are where they will be.
  cloth(R, dt, qh, ph, qc, pc) {
    super.cloth(R, dt, qh, ph, qc, pc);
    const inv = qconj(this.root);
    for (let i = 0; i < 2; i++) {
      const L = SIDES[i], a = this.arms[i], pole = this.poles[i], hand = this.bones[L.b_hand].q;
      const g = pole.g = add(a.W, qrot(hand, add(mul(L.along, FIST[0]), mul(L.palm, FIST[1]))));
      pole.d = this.clear(i, add(R.pos, qrot(this.root, add(g, [0, this.rise, 0]))), pole.d); const d = qrot(inv, pole.d); // the fist is a hand's breadth from the wrist
      const y = mul(d, -1), z = norm(reject(qrot(hand, L.along), y)); this.put(BP[i], qbasis(cross(y, z), y, z), g, [0, 0, 0]);
    }
  }
  write(R, shift, pn, pk) {
    super.write(R, shift, pn, pk);
    const P = this.points, { root, shift: by } = this.whole, w = (p) => add(R.pos, qrot(root, add(p, by))), end = (k) => mul(add(this.skis[0].at, add(this.skis[1].at, add(qrot(this.skis[0].q, [0, 0.05, k]), qrot(this.skis[1].q, [0, 0.05, k])))), 0.5);
    P.nose = w(end(SKI.half)); P.tail = w(end(-SKI.half));
    const turn = qmul(root, qconj(this.root)), L = this.left;
    for (let i = 0; i < 2; i++) { const p = this.poles[i]; p.top = w(p.g); p.way = qrot(turn, p.d); p.tip = mad(p.top, p.way, POLE.reach); }
    if (L && this.fx.leave > 0) { // stands where it was left, whatever the rest of the figure does
      const { m } = this, o = BP[1] * 12, y = mul(L.d, -1), z = norm(reject(qrot(this.root, Z), y)), x = cross(y, z), p = this.poles[1]; p.top = L.g.slice(); p.way = L.d; p.tip = mad(L.g, L.d, POLE.reach);
      for (let a = 0; a < 3; a++) { m[o + a * 4] = x[a]; m[o + a * 4 + 1] = y[a]; m[o + a * 4 + 2] = z[a]; m[o + a * 4 + 3] = L.g[a] - R.pos[a]; }
    }
  }
}
// From a pole held at the side to one held across the hips: out, ahead, and over to the other side. u: how far along.
const ROUND = [[0.98, -0.10, 0.12], [0.35, 0.20, 0.92], [-0.93, -0.35, 0.02]].map(norm);
function wayRound(way, from, u) {
  const n = way.length, k = min(n - 1, Math.floor(u * n)), a = k ? way[k - 1] : from, b = way[k], f = u * n - k, th = Math.acos(clamp(dot(a, b), -1, 1)), s = sin(th); if (s < 1e-3) return b;
  return add(mul(a, sin((1 - f) * th) / s), mul(b, sin(f * th) / s));
}
const fractOf = (x) => x - Math.floor(x);
