// Skeleton and procedural animation. Nothing here is keyframed: the rider state picks a blend of authored
// shapes, springs give that blend weight, then the feet are locked to the bindings and everything between is solved.
//
// Working space ("root"): origin at R.pos, +x toward the nose, +y the rider's balance line, +z over the toes.
import { REST as DOWN } from './rest.js';
import { SLIDE } from './avalanche.js';
import { SHAPES, joyOf } from './party.js';
import {
  DEG, TAU, clamp, lerp, sat, smooth, damp, norm, add, sub, mul, mad, dot, cross, len, dist, mix3, reject,
  qid, qaxis, qmul, qconj, qrot, qnorm, qslerp, qbasis, qframe, Spring,
} from './math.js';

const { sin, cos, abs, min, max, sqrt, exp, atan2, sign, PI } = Math;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];

// ---- skeleton -----------------------------------------------------------------------------------
// Bind-pose joints in metres: standing, facing +z, left side on +x (the right side mirrors x).
const shoulder = [0.178, 1.405, -0.014], armDir = norm([0.669, -0.743, 0]), foreDir = norm([0.62, -0.765, 0.17]);
const elbow = mad(shoulder, armDir, 0.285), wrist = mad(elbow, foreDir, 0.262);
export const JOINT = {
  pelvis: [0, 0.962, -0.004], spine: [0, 1.075, -0.014], chest: [0, 1.235, -0.022], neck: [0, 1.452, -0.018], head: [0, 1.552, 0],
  clav: [0.03, 1.418, -0.004], shoulder, elbow, wrist, armDir, foreDir,
  hip: [0.093, 0.925, -0.004], knee: [0.128, 0.512, 0.016], ankle: [0.158, 0.118, -0.014],
};
const J = JOINT;

export const BONES = ['board', 'hips', 'spine', 'chest', 'neck', 'head', 'hood', 'pack', 'hemFL', 'hemFR', 'hemBL', 'hemBR'];
for (const s of 'LR') for (const b of ['clav', 'arm0', 'arm1', 'elbow', 'fore0', 'fore1', 'hand', 'fingers', 'thumb', 'leg0', 'leg1', 'knee', 'shin', 'boot']) BONES.push(b + s);
for (const s of 'LR') for (let i = 0; i < 5; i++) BONES.push('drape' + i + s); // what hangs off the shoulders: a scarf or a cape, see clothes.js
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));

// Where the boots sit on the board: +18 degrees in front, -9 behind, both turned out.
export const STANCE = { x: 0.27, yaw: [18 * DEG, -9 * DEG], sole: 0.036, mid: 0.050 };
export const BOARD = { half: 0.78, edge: 0.127, deck: 0.014 };

// Hand axes of the left hand in the bind pose: along the fingers, out of the palm, toward the thumb. The palm faces the thigh, so the thumb points forward (+z);
// the other way round it would be a right hand on a left arm.
const HL = foreDir, HN = norm(reject([-1, -0.35, 0.1], HL)), HT = cross(HN, HL);
export const HAND = { along: HL, palm: HN, thumb: HT };

const flipX = (p) => [-p[0], p[1], p[2]];
// Left and right halves of the skeleton, with the bind frames each limb is measured against.
export const SIDES = [1, -1].map((s) => {
  const m = s > 0 ? (p) => p : flipX;
  const o = { s, n: s > 0 ? 'L' : 'R' };
  for (const k of ['clav', 'shoulder', 'elbow', 'wrist', 'armDir', 'foreDir', 'hip', 'knee', 'ankle']) o[k] = m(J[k]);
  o.along = m(HL); o.palm = m(HN); o.thumb = m(HT);
  o.legDir = norm(sub(o.knee, o.hip)); o.shinDir = norm(sub(o.ankle, o.knee));
  o.la = dist(o.shoulder, o.elbow); o.lf = dist(o.elbow, o.wrist); o.lt = dist(o.hip, o.knee); o.ls = dist(o.knee, o.ankle);
  const ha = norm(cross(add(o.armDir, o.foreDir), [0, 0, -1])), hl = norm(cross(add(o.legDir, o.shinDir), Z));
  o.qArm = qconj(frame(o.armDir, ha)); o.qFore = qconj(frame(o.foreDir, ha));
  o.qLeg = qconj(frame(o.legDir, hl)); o.qShin = qconj(frame(o.shinDir, hl));
  o.qHand = qconj(handFrame(o.along, o.palm, s));
  for (const b of ['clav', 'arm0', 'arm1', 'elbow', 'fore0', 'fore1', 'hand', 'fingers', 'thumb', 'leg0', 'leg1', 'knee', 'shin', 'boot']) o['b_' + b] = B[b + o.n];
  return o;
});
// Limb frame: x down the bone, z along the hinge.
export function frame(dir, hinge) { const z = norm(reject(hinge, dir)); return qbasis(dir, cross(z, dir), z); }
export function handFrame(along, palm, s) { const n = norm(reject(palm, along)); return qbasis(along, n, cross(along, n)); }

// ---- authored shapes ------------------------------------------------------------------------------
// A shape names only the channels it cares about. All of them are drawn for a regular rider going nose first
// (left side leads); riding switch mirrors the result.
export const CH = [
  'px', 'py', 'pz',          // hips from the middle of the board: along, up, toward the toes
  'yaw', 'pitch', 'roll',    // hips: opened toward the nose, folded forward, tipped toward the nose
  'cyaw', 'cpitch', 'croll', // chest on top of the hips, same senses
  'lx', 'ly', 'lz', 'rx', 'ry', 'rz', // hands from their own shoulder: left, up, ahead, in the direction the chest faces
  'le', 're',                // elbows: 0 hanging, 1 lifted out
  'lc', 'rc',                // fingers: 0 open, 1 fist
  'br', 'bw', 'bp',          // board against the body: toe edge down, nose toward the heels, nose up
  'fn', 'ft',                // board flex at nose and tail, metres, + bends up
  'kn', 'kt',                // knees pushed apart, front and back
  'hy', 'hp',                // head, on top of where it wants to look
];
const NC = CH.length, ARM = ['lx', 'ly', 'lz', 'le', 'lc'].map((n) => CH.indexOf(n)), ARMS = [...ARM, ...['rx', 'ry', 'rz', 're', 'rc'].map((n) => CH.indexOf(n))], C = Object.fromEntries(CH.map((n, i) => [n, i]));
const shape = (o) => { const a = new Float32Array(NC).fill(NaN); for (const k in o) { if (!(k in C)) throw new Error('No pose channel ' + k); a[C[k]] = o[k]; } return a; };
const layer = (out, s, w) => { if (w > 0.0005) for (let i = 0; i < NC; i++) if (s[i] === s[i]) out[i] += (s[i] - out[i]) * w; };
const PAIR = [['lx', 'rx', -1], ['ly', 'ry', 1], ['lz', 'rz', 1], ['le', 're', 1], ['lc', 'rc', 1], ['fn', 'ft', 1], ['kn', 'kt', 1]].map(([a, b, s]) => [C[a], C[b], s]);
const ODD = ['px', 'yaw', 'roll', 'cyaw', 'croll', 'bw', 'bp', 'hy'].map((n) => C[n]);

const REST = shape({
  px: 0, py: 0.80, pz: -0.035, yaw: 0.30, pitch: 0.30, roll: 0, cyaw: 0.52, cpitch: 0.20, croll: 0,
  lx: 0.24, ly: -0.31, lz: 0.17, rx: -0.27, ry: -0.36, rz: 0.03, le: 0.35, re: 0.35, lc: 0.35, rc: 0.35,
  br: 0, bw: 0, bp: 0, fn: 0, ft: 0, kn: 0, kt: 0, hy: 0, hp: 0,
});
const S = {
  tuck: shape({ px: 0.03, py: 0.60, pz: -0.09, yaw: 0.42, pitch: 0.72, cyaw: 0.55, cpitch: 0.52, lx: 0.06, ly: -0.20, lz: 0.36, rx: -0.08, ry: -0.27, rz: 0.26, le: 0.25, re: 0.1, lc: 0.8, rc: 0.8, hp: -0.18 }),
  // Board across the fall line, sitting against it, both arms out.
  brake: shape({ px: -0.02, py: 0.70, pz: -0.10, yaw: 0.10, pitch: 0.34, cyaw: 0.30, cpitch: 0.12, lx: 0.40, ly: -0.12, lz: 0.16, rx: -0.42, ry: -0.10, rz: 0.12, le: 0.75, re: 0.75, lc: 0.15, rc: 0.15 }),
  toe: shape({ px: 0.02, py: 0.84, pz: 0.09, yaw: 0.14, pitch: -0.06, roll: 0.02, cyaw: 0.34, cpitch: -0.12, croll: 0.05, lx: 0.33, ly: -0.16, lz: 0.22, rx: -0.40, ry: -0.26, rz: -0.12, le: 0.6, re: 0.7, lc: 0.2, rc: 0.15, kn: 0.04, kt: 0.04 }),
  heel: shape({ px: -0.01, py: 0.735, pz: -0.175, yaw: 0.50, pitch: 0.46, roll: 0.02, cyaw: 0.60, cpitch: 0.0, croll: 0.05, lx: 0.24, ly: -0.12, lz: 0.33, rx: -0.38, ry: -0.12, rz: 0.12, le: 0.55, re: 0.65, lc: 0.2, rc: 0.25 }),
  // Loading a pop: folded up, arms drawn back behind the hips.
  load: shape({ py: 0.55, pz: -0.10, pitch: 0.66, cpitch: 0.36, lx: 0.24, ly: -0.36, lz: -0.20, rx: -0.26, ry: -0.36, rz: -0.24, le: 0.5, re: 0.5, lc: 0.7, rc: 0.7 }),
  // The pop: legs straight, arms thrown up.
  pop: shape({ px: 0.02, py: 0.955, pz: 0.01, yaw: 0.24, pitch: 0.04, cpitch: -0.10, croll: -0.06, lx: 0.27, ly: 0.25, lz: 0.22, rx: -0.36, ry: 0.07, rz: 0.12, le: 0.8, re: 0.8, lc: 0.3, rc: 0.3 }),
  // Air: extended, then drawn up, then feeling for the snow.
  float: shape({ px: 0, py: 0.70, pz: -0.09, yaw: 0.26, pitch: 0.40, roll: 0, cyaw: 0.46, cpitch: 0.22, croll: 0, lx: 0.38, ly: -0.05, lz: 0.16, rx: -0.42, ry: -0.04, rz: 0.05, le: 0.75, re: 0.8, lc: 0.2, rc: 0.2, kn: 0.05, kt: 0.05 }),
  drawn: shape({ py: 0.52, pz: -0.10, pitch: 0.58, cpitch: 0.32 }),
  // Fully stretched out, arms wide, chest open: nothing held and nothing hidden.
  eagle: shape({ px: 0, py: 0.945, pz: 0.05, yaw: 0.06, pitch: -0.16, roll: 0, cyaw: 0.10, cpitch: -0.26, croll: 0, lx: 0.51, ly: 0.13, lz: -0.04, rx: -0.51, ry: 0.13, rz: -0.04, le: 0.95, re: 0.95, lc: 0, rc: 0, kn: 0.05, kt: 0.05, br: -0.10, bp: 0, bw: 0, hp: 0.14 }),
  reach: shape({ px: 0.0, py: 0.90, pz: -0.03, yaw: 0.26, pitch: 0.20, cyaw: 0.42, cpitch: 0.16, lx: 0.40, ly: -0.10, lz: 0.22, rx: -0.42, ry: -0.12, rz: 0.12, le: 0.7, re: 0.7, lc: 0.15, rc: 0.15 }),
  // Wrapped tight for a spin.
  wrap: shape({ py: 0.60, pitch: 0.36, cpitch: 0.26, lx: 0.02, ly: -0.24, lz: 0.27, rx: -0.02, ry: -0.27, rz: 0.24, le: 0.35, re: 0.35, lc: 0.7, rc: 0.7 }),
  ball: shape({ py: 0.46, pz: -0.10, pitch: 0.74, cpitch: 0.62, lx: 0.12, ly: -0.34, lz: 0.26, rx: -0.12, ry: -0.36, rz: 0.24, le: 0.4, re: 0.4, lc: 0.7, rc: 0.7 }),
  // Rails.
  fifty: shape({ px: 0.0, py: 0.66, pz: -0.06, yaw: 0.34, pitch: 0.44, cyaw: 0.44, cpitch: 0.16, lx: 0.42, ly: -0.02, lz: 0.14, rx: -0.44, ry: 0.02, rz: 0.02, le: 0.8, re: 0.85, lc: 0.1, rc: 0.1 }),
  slide: shape({ px: 0, py: 0.66, pz: -0.07, yaw: 0.22, pitch: 0.42, cyaw: 0.95, cpitch: 0.14, croll: 0.05, lx: 0.44, ly: -0.04, lz: 0.10, rx: -0.44, ry: 0.0, rz: 0.06, le: 0.8, re: 0.85, lc: 0.1, rc: 0.1 }),
  nose: shape({ px: 0.21, py: 0.66, pz: -0.05, yaw: 0.40, pitch: 0.34, roll: 0.10, cyaw: 0.35, croll: 0.02, lx: 0.44, ly: 0.02, lz: 0.10, rx: -0.42, ry: 0.10, rz: 0.0, bp: -0.13, fn: 0.075, ft: 0.02 }),
  tail: shape({ px: -0.21, py: 0.66, pz: -0.05, yaw: 0.34, pitch: 0.34, roll: -0.10, cyaw: 0.50, croll: -0.02, lx: 0.44, ly: 0.12, lz: 0.10, rx: -0.42, ry: -0.02, rz: 0.0, bp: 0.13, ft: 0.075, fn: 0.02 }),
  // Standing on the ledge.
  stand: shape({ px: -0.01, py: 0.935, pz: -0.02, yaw: 0.10, pitch: 0.06, roll: 0.01, cyaw: 0.22, cpitch: 0.05, lx: 0.13, ly: -0.47, lz: 0.10, rx: -0.15, ry: -0.48, rz: 0.06, le: 0.2, re: 0.2, lc: 0.45, rc: 0.45 }),
  cheer: shape({ py: 0.93, pz: -0.01, pitch: -0.02, cpitch: -0.16, lx: 0.24, ly: 0.44, lz: 0.10, rx: -0.24, ry: 0.46, rz: 0.10, le: 0.8, re: 0.8, lc: 1, rc: 1, hp: 0.12 }),
  // To somebody else on the hill: one arm right up, the other resting. The arm swings in live().
  wave: shape({ py: 0.90, pitch: 0.04, cpitch: -0.06, croll: -0.05, lx: 0.20, ly: 0.47, lz: 0.10, le: 0.75, lc: 0, hp: 0.05 }),
  pump: shape({ py: 0.86, pitch: 0.12, cpitch: 0.02, croll: -0.10, lx: 0.26, ly: -0.36, lz: 0.02, rx: -0.17, ry: 0.14, rz: 0.20, le: 0.5, re: 0.35, lc: 0.8, rc: 1 }),
  // At rest. Standing on the uphill edge, arms hanging. Down on the snow the hips are placed by seat(), so these only say how you hold yourself.
  still: shape({ px: 0, py: 0.885, pz: -0.03, yaw: 0.08, pitch: 0.12, roll: 0, cyaw: 0.16, cpitch: 0.08, croll: 0, lx: 0.16, ly: -0.46, lz: 0.10, rx: -0.17, ry: -0.47, rz: 0.06, le: 0.25, re: 0.25, lc: 0.4, rc: 0.4, kn: 0.02, kt: 0.02 }),
  sit: shape({ px: 0, py: 0.30, pz: -0.50, yaw: 0.05, pitch: -0.12, roll: 0, cyaw: 0.10, cpitch: 0.34, croll: 0, lx: 0.14, ly: -0.34, lz: 0.32, rx: -0.14, ry: -0.35, rz: 0.30, le: 0.4, re: 0.4, lc: 0.3, rc: 0.3, kn: 0.10, kt: 0.10, hp: 0.05 }),
  back: shape({ pitch: -0.34, cpitch: 0.16, lx: 0.24, ly: -0.44, lz: -0.30, rx: -0.24, ry: -0.44, rz: -0.32, le: 0.35, re: 0.35, lc: 0.05, rc: 0.05 }), // leaning on your hands behind you
  knees: shape({ px: 0, py: 0.45, pz: 0.20, yaw: 0.04, pitch: 0.08, roll: 0, cyaw: 0.08, cpitch: 0.14, croll: 0, lx: 0.12, ly: -0.42, lz: 0.22, rx: -0.12, ry: -0.42, rz: 0.22, le: 0.45, re: 0.45, lc: 0.25, rc: 0.25, kn: -0.02, kt: -0.02 }),
  // On the way: letting yourself down onto one hand, turning over on your side, pushing up with both.
  lower: shape({ pitch: 0.42, cpitch: 0.18, croll: -0.10, cyaw: -0.20, lx: 0.30, ly: -0.10, lz: 0.42, rx: -0.26, ry: -0.42, rz: -0.36, le: 0.5, re: 0.4, lc: 0.3, rc: 0.05 }),
  over: shape({ yaw: 0, pitch: 0.10, cyaw: 0, cpitch: 0.18, lx: 0.16, ly: -0.24, lz: 0.40, rx: -0.10, ry: -0.42, rz: 0.24, le: 0.5, re: 0.4, lc: 0.2, rc: 0.05 }),
  shove: shape({ pitch: 0.40, cpitch: 0.30, lx: 0.27, ly: -0.46, lz: -0.10, rx: -0.27, ry: -0.46, rz: -0.12, le: 0.35, re: 0.35, lc: 0.05, rc: 0.05 }),
  shove2: shape({ pitch: 0.46, cpitch: 0.30, lx: 0.20, ly: -0.46, lz: 0.30, rx: -0.20, ry: -0.46, rz: 0.30, le: 0.4, re: 0.4, lc: 0.05, rc: 0.05 }), // the same from the knees, hands in front
  // Passing the time: brushing the snow off a mitten, a good stretch, a push at the goggles.
  brush: shape({ cpitch: 0.26, lx: 0.02, ly: -0.24, lz: 0.33, rx: 0.05, ry: -0.21, rz: 0.34, le: 0.5, re: 0.6, lc: 0.2, rc: 0.5, hp: -0.26 }),
  stretch: shape({ pitch: -0.10, cpitch: -0.20, croll: 0.08, lx: 0.10, ly: 0.47, lz: 0.04, rx: -0.08, ry: 0.48, rz: 0.02, le: 0.9, re: 0.9, lc: 0.9, rc: 0.9, hp: 0.22 }),
  goggles: shape({ lx: 0.00, ly: 0.13, lz: 0.27, le: 0.75, lc: 0.35, hp: -0.04 }),
  // Up to the chest in what an avalanche has left: the snow holds you, and both hands lie on top of it.
  deep: shape({ pitch: 0.02, cpitch: 0.20, croll: 0.03, lx: 0.36, ly: -0.24, lz: 0.20, rx: -0.33, ry: -0.24, rz: 0.27, le: 0.75, re: 0.7, lc: 0.15, rc: 0.15, kn: -0.02, kt: -0.02, hp: 0 }),
  // Pushing up off the snow after a fall.
  kneel: shape({ px: -0.02, py: 0.46, pz: -0.10, yaw: 0.20, pitch: 0.80, cyaw: 0.20, cpitch: 0.45, lx: 0.16, ly: -0.50, lz: 0.22, rx: -0.16, ry: -0.50, rz: 0.22, le: 0.4, re: 0.4, lc: 0.1, rc: 0.1, hp: -0.2 }),
};

const PARTY = Object.fromEntries(Object.entries(SHAPES).map(([k, o]) => [k, shape(o)])); PARTY.cheer = S.cheer;

// Grabs. `at` is the point on the board in board space, `out` points off that edge; the hand that is not named stays free.
const T = BOARD.edge, TIP = BOARD.half - 0.015;
const GRABS = {
  indy: { hand: 1, at: [-0.05, 0.008, T], out: Z,
    a: shape({ px: -0.05, py: 0.52, pz: -0.08, yaw: -0.05, pitch: 0.62, roll: -0.14, cyaw: -0.10, cpitch: 0.48, croll: -0.24, lx: 0.44, ly: 0.16, lz: -0.06, le: 0.9, lc: 0.1, kn: 0.10, kt: 0.04, br: -0.10, bp: 0, bw: 0 }),
    b: shape({ px: -0.12, py: 0.55, br: -0.34, bp: -0.30, bw: 0.20, lx: 0.40, ly: 0.24, croll: -0.30 }) },
  melon: { hand: 0, at: [0.05, 0.008, -T], out: [0, 0, -1],
    a: shape({ px: 0.01, py: 0.46, pz: -0.03, yaw: 0.12, pitch: 0.44, roll: 0.14, cyaw: 0.12, cpitch: 0.30, croll: 0.26, rx: -0.42, ry: 0.10, rz: 0.12, re: 0.9, rc: 0.1, kn: 0.10, br: 0.16, bp: 0, bw: 0 }),
    b: shape({ px: 0.02, py: 0.50, pz: 0.08, pitch: 0.24, cpitch: 0.10, br: 0.55, ry: 0.22 }) },
  method: { hand: 0, at: [0.07, 0.008, -T], out: [0, 0, -1],
    a: shape({ px: 0.02, py: 0.51, pz: 0.16, yaw: 0.22, pitch: 0.10, roll: 0.10, cyaw: 0.30, cpitch: -0.14, croll: 0.20, rx: -0.38, ry: 0.22, rz: 0.12, re: 0.9, rc: 0.1, br: 0.80, bp: 0.05, bw: 0.10, kn: 0.05, kt: 0.05, hy: 0.10 }),
    b: shape({ px: -0.02, py: 0.50, pz: 0.26, pitch: -0.08, cpitch: -0.30, br: 1.18, bw: 0.24, bp: 0.12, ry: 0.27, rz: 0.04 }) },
  mute: { hand: 0, at: [0.10, 0.008, T], out: Z,
    a: shape({ px: 0.03, py: 0.51, pz: -0.09, yaw: 0.08, pitch: 0.66, roll: 0.14, cyaw: 0.06, cpitch: 0.50, croll: 0.22, rx: -0.46, ry: 0.10, rz: -0.10, re: 0.9, rc: 0.1, kn: 0.10, br: -0.06, bp: 0, bw: 0 }),
    b: shape({ px: 0.05, py: 0.52, br: 0.10, bw: -0.25, ry: 0.24 }) },
  japan: { hand: 0, at: [0.13, 0.008, T], out: Z,
    a: shape({ px: 0.04, py: 0.52, pz: 0.12, yaw: 0.05, pitch: 0.26, roll: 0.16, cyaw: 0.05, cpitch: 0.20, croll: 0.30, rx: -0.40, ry: 0.20, rz: 0.04, re: 0.9, rc: 0.1, br: 0.72, bp: -0.10, bw: -0.12, kn: -0.05 }),
    b: shape({ py: 0.50, pz: 0.20, pitch: 0.06, cpitch: -0.10, br: 1.05, bp: -0.20, bw: -0.20, ry: 0.27, rx: -0.37 }) },
  tail: { hand: 1, at: [-TIP, 0.045, 0.02], out: [-1, 0, 0],
    a: shape({ px: -0.22, py: 0.56, pz: -0.07, yaw: 0.10, pitch: 0.52, roll: -0.26, cyaw: 0.10, cpitch: 0.30, croll: -0.30, lx: 0.44, ly: 0.18, lz: 0.10, le: 0.9, lc: 0.1, kn: 0.02, kt: 0.12, br: 0, bp: -0.30, bw: 0 }),
    b: shape({ px: -0.28, py: 0.57, bp: -0.52, bw: 0.12, lx: 0.40, ly: 0.25 }) },
  nose: { hand: 0, at: [TIP, 0.045, 0.02], out: X,
    a: shape({ px: 0.22, py: 0.56, pz: -0.07, yaw: 0.14, pitch: 0.52, roll: 0.26, cyaw: 0.18, cpitch: 0.30, croll: 0.30, rx: -0.46, ry: 0.18, rz: 0.04, re: 0.9, rc: 0.1, kn: 0.12, kt: 0.02, br: 0, bp: 0.30, bw: 0 }),
    b: shape({ px: 0.28, py: 0.57, bp: 0.52, bw: -0.12, rx: -0.40, ry: 0.25 }) },
  stale: { hand: 1, at: [-0.07, 0.008, -T], out: [0, 0, -1],
    a: shape({ px: -0.03, py: 0.50, pz: -0.02, yaw: 0.12, pitch: 0.50, roll: -0.16, cyaw: 0.04, cpitch: 0.36, croll: -0.30, lx: 0.45, ly: 0.12, lz: 0.10, le: 0.9, lc: 0.1, kt: 0.08, br: 0.16, bp: 0, bw: 0 }),
    b: shape({ px: -0.04, pz: 0.04, pitch: 0.34, br: 0.40, bp: 0.18, bw: -0.15, ly: 0.26 }) },
};

// Spring speed (Hz) and damping per channel: hips are heavy, hands are quick and overshoot a little.
const TUNE = { h: [3.4, 0.85], c: [3.0, 0.78], a: [3.2, 0.66], e: [3.5, 0.9], b: [4.2, 0.9], f: [6.5, 0.45] };
const GROUP = CH.map((n) => TUNE[/^(p[xyz]|yaw|pitch|roll|k)/.test(n) ? 'h' : /^c|^h/.test(n) ? 'c' : /^[lr][xyz]$/.test(n) ? 'a' : /^[lr]/.test(n) ? 'e' : /^b/.test(n) ? 'b' : 'f']);

const SUNK = 0.36; // metres that whoever sits in the snow of an avalanche sits lower than on a slope
// Hips from the board when you are down: metres up the hill, and off the snow.
const DOWN_AT = { sit: [0.62, 0.135], knees: [0.30, 0.45], lay: [0.70, 0.17] };

// Smooth wandering value in about -1..1, different for every seed.
export const wander = (t, seed) => sin(t * 1.0 + seed * 1.7) * 0.5 + sin(t * 1.71 + seed * 4.1) * 0.3 + sin(t * 2.93 + seed * 2.3) * 0.2;

// ---- solver ------------------------------------------------------------------------------------------
export class Pose {
  constructor() {
    this.m = new Float32Array(BONES.length * 12); // three rows per bone, world axes around `origin`
    this.origin = [0, 0, 0];
    this.whole = { root: null, shift: null };     // from working space to the world, whatever a celebration has done to it
    this.flex = [0, 0];                           // nose and tail, metres at the tip
    this.bend = new Float32Array(4);              // elbows and knees, for anything that reacts to them
    this.points = { head: [0, 0, 0], chest: [0, 0, 0], hips: [0, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], nose: [0, 0, 0], tail: [0, 0, 0], footL: [0, 0, 0], footR: [0, 0, 0], lamp: { pos: [0, 0, 0], dir: [0, 0, -1] } };
    this.x = new Float32Array(NC); this.v = new Float32Array(NC); // sprung channels
    this.tgt = new Float32Array(NC); this.tmp = new Float32Array(NC); this.out = new Float32Array(NC);
    this.w = {}; for (const k of ['air', 'grind', 'slide', 'nosep', 'tailp', 'toe', 'heel', 'tuck', 'brake', 'load', 'pop', 'spin', 'flip', 'drawn', 'wide', 'reach', 'ready', 'cheer', 'wave', 'pump', 'sw', 'wobble', 'free', 'kneel', 'lift', 'rest', 'down', 'knees', 'lay', 'plantL', 'plantR', 'lower', 'shove', 'back', 'brush', 'stretch', 'goggles', 'joy', 'deep', 'back2']) this.w[k] = 0;
    this.fx = { flip: 0, lie: 0, lift: 0, yaw: 0, d: new Float32Array(NC), move(ch, by) { this.d[C[ch]] += by; } }; // what a celebration does beyond its shapes, see party.js
    this.g = {}; for (const k in GRABS) this.g[k] = 0;
    this.vw = {};                                 // how fast each weight is moving
    this.hold = [0, 0]; this.grip = [{ at: [0, 0, T], out: Z }, { at: [0, 0, T], out: Z }]; this.skim = [0, 0];
    this.root = qid(); this.pq = null; this.om = [0, 0, 0]; this.acc = [0, 0, 0]; this.pv = [0, 0, 0]; this.pp = null;
    this.look = qid();
    this.dip = new Spring(0, 2.6, 0.55);         // knees giving on a landing
    this.float = [0, 1, 2].map(() => new Spring(0, 2.8, 0.55)); // hands as loose weights
    this.sway = [new Spring(0, 1.7, 0.35), new Spring(0, 1.7, 0.35)]; this.flap = [new Spring(0, 2.6, 0.3), new Spring(0, 3.4, 0.4)];
    this.mode = ''; this.landed = 9; this.hop = 0; this.doll = null;
    this.bones = BONES.map(() => ({ q: qid(), t: [0, 0, 0] }));
    this.arms = [0, 1].map(() => ({ S: null, E: null, W: null, pole: [0, 0, -1], q: qid() }));
    this.legs = [0, 1].map(() => ({ S: null, E: null, W: null, pole: [0, 0, 1], q: qid() }));
    this.balls = new Float32Array(36);            // nine spheres (xyz, radius) that stand in for the body when shading it
    this.clock = 0;
    this.fresh = true; this.drape = null; this.str = null;
  }
  reset() { this.fresh = true; }
  // What hangs from the shoulders, one of DRAPE in clothes.js, or nothing.
  wear(drape) { this.drape = drape || null; this.str = null; }

  solve(R, dt, env = {}) {
    dt = clamp(dt, 0, 0.05); this.clock += dt;
    // Mounted in the middle of a fall: there has to be a body before it can go limp, and it has to be here, not where this one was last seen.
    if (this.fresh && R.mode === 'crash') { this.last = null; Pose.prototype.solve.call(this, Object.assign(Object.create(R), { mode: 'air' }), 0, env); }
    const jump = this.pp && dist(R.pos, this.pp) > 3 + len(R.vel) * 0.2, up = this.mode === 'crash' && R.mode !== 'crash';
    if (this.fresh || jump || up) { this.snap(R); if (up && !R.rest) this.w.kneel = 1; }
    this.sense(R, dt, env);
    this.weigh(R, dt); this.sunk = SUNK * this.w.deep;
    this.blend(R, dt, env);
    if (R.mode === 'crash') this.fall(R, dt, env); else { this.doll = null; this.body(R, dt, env); }
    this.finish(R, dt, env);
    if (this.drape) this.swish(R, dt, env);
    this.pp = R.pos.slice();
  }

  // The rider is x, y, z metres from where they were, see chain.js, and none of it was motion.
  shift({ x, y, z }) {
    const by = (p) => { if (p) { p[0] += x; p[1] += y; p[2] += z; } };
    by(this.pp); this.doll?.p.forEach(by);
    for (const was of new Set([this.last, this.before])) if (was) { was.p.forEach(by); by(was.board); by(was.at); }
    for (const k in this.points) by(this.points[k].pos || this.points[k]);
  }

  // Forget all motion: first frame, respawn, teleport.
  snap(R) {
    this.fresh = false; this.str = null; this.pq = R.q.slice(); this.pv = R.vel.slice(); this.pp = R.pos.slice();
    this.om = [0, 0, 0]; this.acc = [0, 0, 0]; this.doll = null; this.landed = 9; this.mode = R.mode;
    for (const k in this.w) this.w[k] = 0; for (const k in this.g) this.g[k] = 0; this.vw = {};
    this.w.air = R.mode === 'air' ? 1 : 0; this.w.sw = R.isSwitch ? 1 : 0; this.w.ready = R.mode === 'ready' ? 1 : 0;
    this.hold[0] = this.hold[1] = this.skim[0] = this.skim[1] = 0;
    this.dip.set(0); this.hit = this.settled = false; for (const s of [...this.float, ...this.sway, ...this.flap]) s.set(0);
    this.level = R.mode === 'grind' ? 1 : R.mode === 'ready' || R.mode === 'finish' ? 0.85 : R.rest ? 0.92 : 0.38; this.ground = (R.n || Y).slice();
    this.root = this.balance(R, 0); this.settle = true;
  }

  // Balance frame: board heading with "up" between the slope's normal and gravity; in the air it is the board itself.
  // Physics swaps the normal for the landing slope's at takeoff, so ours holds on to the old one until it is out of use.
  balance(R, dt) {
    const a = this.w.air, still = R.mode === 'ready' || R.mode === 'finish', n = R.n || Y;
    this.level = damp(this.level, R.mode === 'grind' ? 1 : still ? 0.85 : R.rest ? 0.92 : 0.38, 7, dt);
    if (R.mode !== 'air') this.ground = norm(mix3(this.ground, n, 1 - exp(-18 * dt))); else if (a > 0.97) this.ground = n.slice();
    if (a >= 1) return R.q.slice();
    const g = qframe(norm(mix3(this.ground, Y, this.level)), qrot(R.q, X));
    return a <= 0 ? g : qslerp(g, R.q, a);
  }

  // Rates read from the motion itself, so nothing here depends on how physics signs its angles.
  sense(R, dt, env) {
    const h = max(dt, 1e-4), k = 1 - exp(-14 * dt);
    let d = qmul(R.q, qconj(this.pq)); if (d[3] < 0) d = mul4(d, -1);
    const om = clampLen([d[0] * 2 / h, d[1] * 2 / h, d[2] * 2 / h], 16);
    const acc = clampLen(mul(sub(R.vel, this.pv), 1 / h), 60);
    if (dt > 0) for (let i = 0; i < 3; i++) { this.om[i] += (om[i] - this.om[i]) * k; this.acc[i] += (acc[i] - this.acc[i]) * k; }
    this.pq = R.q.slice(); this.pv = R.vel.slice();
    if (R.mode !== this.mode) {
      if (this.mode === 'air' && R.mode !== 'crash') { this.landed = 0; this.hit = true; this.thump = sat(-dot(this.lastVel || R.vel, R.n || Y) / 11); this.rough = 0; }
      this.mode = R.mode;
    }
    this.lastVel = R.vel.slice();
    this.landed += dt;
  }

  weigh(R, dt) {
    const w = this.w, to = (k, v, rate) => { w[k] = this.ease(k, w[k], v, rate, dt); };
    const { mode } = R, air = mode === 'air', grind = mode === 'grind', ride = mode === 'ground' || mode === 'finish';
    const eta = air ? R.air.eta : 0, t = air ? R.air.t : 0, grab = air && R.air.grab;
    const omB = qrot(qconj(R.q), this.om), spin = abs(omB[1]), flip = abs(omB[2]) + abs(omB[0]) * 0.7;
    to('air', air ? 1 : 0, air ? 11 : 15);
    to('lift', air ? smooth(0.05, 0.42, t) * smooth(0.02, 0.40, eta) : 0, 14);
    to('grind', grind ? 1 : 0, 10);
    const st = grind ? R.grind.style : '';
    to('slide', st === 'boardslide' ? 1 : 0, 8); to('nosep', st === 'nosepress' ? 1 : 0, 8); to('tailp', st === 'tailpress' ? 1 : 0, 8);
    // R.edge is the turn, right or left; riding switch the same turn is on the other edge.
    const e = ride ? (R.toe ?? (R.isSwitch ? -R.edge : R.edge)) * (0.45 + 0.55 * sat(R.speed / 12)) : 0;
    to('toe', max(0, e), 11); to('heel', max(0, -e), 11);
    const { slide } = R, low = slide?.on && !slide.took ? 0.45 * smooth(46, 10, slide.gap) * slide.big : 0; // with that at their backs they make themselves small
    to('tuck', ride ? max(R.tuck, low) : 0, 6); to('brake', ride ? R.brake : 0, 7);
    to('load', ride || grind ? R.crouch : 0, 12);
    to('pop', air ? smooth(0.36, 0.10, t) : 0, air ? 15 : 9);
    to('drawn', air ? smooth(0.12, 0.45, t) * smooth(0.22, 0.62, eta) : 0, 8);
    to('reach', air ? smooth(0.62, 0.20, eta) * smooth(0.1, 0.4, t) : 0, 11);
    const turning = air ? 1 - w.reach * 0.8 : 0;
    to('spin', turning * smooth(2.0, 6.5, spin), 8); to('flip', turning * smooth(1.8, 5.0, flip), 8);
    to('free', air && !grab ? 1 : 0, 7); to('wide', grab && grab.id === 'eagle' && eta > 0.2 ? 1 : 0, 6);
    to('ready', mode === 'ready' ? 1 : 0, 5);
    if (!air) to('sw', R.isSwitch ? 1 : 0, 6);
    const ft = mode === 'finish' && (R.joy || 'cheer') === 'cheer' ? R.t : 0;
    const still = mode === 'finish' || mode === 'ready'; this.joyT = ft ? -1 : R.yay ?? -1; this.full = still;
    to('joy', (ride || still) && this.joyT >= 0 && this.joyT < (still ? joyOf(R.joy).long : 9) ? 1 : 0, still ? 14 : 9);
    if (!this.settle) to('kneel', 0, 2.4); // up off the snow after a fall
    to('cheer', mode === 'finish' ? Math.max(smooth(2.3, 2.9, ft) * smooth(6.2, 5.4, ft), R.cheer || 0) : ride || mode === 'ready' ? R.cheer || 0 : 0, 6);
    to('wave', ride || mode === 'ready' ? R.wave || 0 : 0, 7);
    to('pump', mode === 'finish' ? smooth(1.0, 1.35, ft) * smooth(2.7, 2.3, ft) : 0, 8);
    this.resting(R, to);
    to('deep', R.rest && slide?.took >= SLIDE.sit ? 1 : 0, 9); if (w.deep > 0) { w.plantL = max(w.plantL, w.deep); w.plantR = max(w.plantR, w.deep); w.back *= 1 - w.deep; }
    to('back2', R.glance && (ride || air) ? 1 : 0, 5); if (R.glance) this.over2 = R.glance;
    // Sketchy landings and lost balance throw the arms about.
    this.rough = max((this.rough || 0) - dt * 0.9, 0);
    if (this.landed < 0.1) this.rough = max(this.rough, sat(R.slip * 1.2) * 0.9 + (this.thump || 0) * 0.35);
    to('wobble', max(this.rough, R.wobble || 0, grind ? abs(R.grind.balance || 0) * 0.8 : 0), 9);
    for (const k in GRABS) this.g[k] = this.ease(k, this.g[k], grab && grab.id === k && eta > 0.16 ? 1 : 0, grab && grab.id === k ? 7 : 8, dt);
  }
  // At rest everything goes by how long it has been: down, over, up again, and now and then something to do.
  resting(R, to) {
    const { w } = this, { rest } = R, t = R.restT, lying = rest === 'sit' || rest === 'kneel', was = rest && R.restWas !== 'stand' && R.restWas, air = R.mode === 'air';
    if (!rest && !w.rest && !w.down) return;
    const k = lying && was ? sat(t / DOWN.roll) : 1, rising = rest === 'stand' && !!was, first = lying && !was, u = t / DOWN.drop;
    if (w.down < 0.02 && lying) { w.knees = rest === 'kneel' ? 1 : 0; this.vw.knees = 0; }
    to('rest', rest ? 1 : 0, air ? 12 : 7);
    to('down', lying ? (was ? 1 : smooth(0.05, 1, u)) : rising ? 1 - smooth(0.05, 0.95, t / DOWN.up) : 0, air ? 11 : 13);
    if (lying) to('knees', rest === 'kneel' ? smooth(0.45, 0.95, k) : 1 - smooth(0.05, 0.5, k), 14);
    to('lay', smooth(0, 0.34, k) * (1 - smooth(0.58, 1, k)), 12);
    to('lower', first && rest === 'sit' ? bumpAt(u, 0.6, 0.6) : 0, 13);
    const load = rest && !rising ? R.crouch : 0, sat2 = 1 - w.knees;
    to('shove', max(rising ? bumpAt(t / DOWN.up, 0.35, 0.55) : 0, lying ? load : 0), 13);

    // Something to do: at odd moments, never the same thing twice running, and not while the player is about to go.
    const slot = Math.floor(t / 7.3), r = fract(sin(slot * 12.9898 + 4.1) * 43758.5453), s = (t - slot * 7.3 - 1.4 - r * 2) / 2.8, act = rest && slot > 0 && s > 0 && s < 1 ? (slot + (r > 0.5 ? 1 : 0)) % 3 : -1;
    const busy = act >= 0 && !load && k >= 1 && !w.deep ? smooth(0, 0.22, s) * smooth(1, 0.78, s) : 0;
    to('brush', act === 0 ? busy : 0, 8); to('stretch', act === 1 ? busy : 0, 6); to('goggles', act === 2 ? busy : 0, 8);
    // Just sat down you lean on your hands. After that it changes every now and then.
    const lean = rest === 'sit' && k >= 1 ? (t < 2.4 ? 1 : smooth(0.25, 0.45, wander(t * 0.21, 17))) * (1 - busy) * (1 - load) : 0;
    to('back', lean, t < 1 ? 13 : 3.2);
    const push = w.shove * (lying || w.down > 0.3 ? 1 : 0), prop = w.back * sat2 * smooth(0.5, 0.9, w.down); // a hand that greets somebody has to come off the snow
    const one = max(push, prop * (1 - w.cheer), first && rest === 'sit' ? smooth(0.45, 0.8, u) * (t < 2.4 ? 1 : 0) * (1 - w.cheer) : 0, w.lay), far = max(push, prop * (1 - max(w.cheer, w.wave)), was && lying ? bumpAt(k, 0.78, 0.3) : 0);
    const sw = w.sw > 0.5; to('plantL', air ? 0 : sw ? one : far, 13); to('plantR', air ? 0 : sw ? far : one, 13);
  }
  // Weights ease in as well as out (a critically damped spring, solved exactly), so no blend ever starts with a jerk.
  ease(k, x, goal, rate, dt) {
    if (this.settle) { this.vw[k] = 0; return goal; }
    const o = rate * 1.8, e = exp(-o * dt), d = x - goal, c = (this.vw[k] || 0) + o * d;
    this.vw[k] = (this.vw[k] - o * c * dt) * e || 0; return goal + (d + c * dt) * e;
  }

  blend(R, dt, env) {
    const { w, tgt, x, v } = this, t = this.clock;
    tgt.set(REST);
    layer(tgt, S.toe, sat(w.toe * 1.1)); layer(tgt, S.heel, sat(w.heel * 1.1));
    layer(tgt, S.tuck, w.tuck * (1 - 0.6 * max(w.toe, w.heel))); layer(tgt, S.brake, w.brake * 0.9);
    if (w.rest > 0) layer(tgt, S.still, w.rest);
    layer(tgt, S.load, w.load * (1 - w.down));
    if (w.down > 0) {
      const on = w.down, k = w.knees;
      layer(tgt, S.sit, on * (1 - k)); layer(tgt, S.back, on * (1 - k) * w.back); layer(tgt, S.knees, on * k);
      layer(tgt, S.over, w.lay); layer(tgt, S.shove, w.shove * on * (1 - k)); layer(tgt, S.shove2, w.shove * on * k); layer(tgt, S.deep, w.deep);
    }
    if (w.rest > 0) { layer(tgt, S.lower, w.lower); layer(tgt, S.brush, w.brush); layer(tgt, S.stretch, w.stretch); layer(tgt, S.goggles, w.goggles); }
    if (w.grind > 0) { layer(tgt, S.fifty, w.grind); layer(tgt, S.slide, w.grind * w.slide); layer(tgt, S.nose, w.grind * w.nosep); layer(tgt, S.tail, w.grind * w.tailp); }
    if (w.ready > 0) layer(tgt, S.stand, w.ready);
    layer(tgt, S.pump, w.pump); layer(tgt, S.cheer, w.cheer); this.party(R, tgt); this.greet(tgt); layer(tgt, S.kneel, smooth(0.15, 0.8, w.kneel));

    // Everything airborne is built on its own and laid over the riding shape.
    if (w.air > 0.001) {
      const a = this.tmp; a.set(tgt);
      layer(a, S.float, 1); layer(a, S.drawn, w.drawn); layer(a, S.wrap, w.spin * 0.9); layer(a, S.ball, w.flip * 0.85);
      let sum = 0; for (const k in GRABS) sum += this.g[k];
      const k1 = sum > 1 ? 1 / sum : 1, tw = R.air && R.air.grab ? R.air.grab.tweak || 0 : this.tweak || 0;
      this.tweak = damp(this.tweak || 0, tw, 8, dt);
      for (const k in GRABS) if (this.g[k] > 0.001) { const u = this.g[k] * k1; layer(a, GRABS[k].a, u); layer(a, GRABS[k].b, u * this.tweak); }
      layer(a, S.eagle, w.wide); layer(a, S.pop, w.pop * (1 - w.wide)); layer(a, S.reach, w.reach);
      for (let i = 0; i < NC; i++) tgt[i] += (a[i] - tgt[i]) * w.air;
    }
    // Springs. A pop or a landing should snap, so they stiffen for a moment.
    const quick = 1 + 0.7 * w.pop + 0.4 * exp(-this.landed * 6) + 0.4 * w.reach;
    if (this.settle) { x.set(tgt); v.fill(0); this.settle = false; }
    const n = max(1, Math.ceil(dt / 0.006)), h = dt / n;
    for (let i = 0; i < NC; i++) {
      const [f, z] = GROUP[i], om = TAU * f * quick, k = om * om, c = 2 * z * om;
      let xi = x[i], vi = v[i]; const g = tgt[i];
      for (let s = 0; s < n; s++) { vi += (k * (g - xi) - c * vi) * h; xi += vi * h; }
      x[i] = xi; v[i] = vi;
    }
    // Riding switch is the same shape mirrored end for end.
    const o = this.out, sw = w.sw; o.set(x);
    if (sw > 0.001) {
      for (const i of ODD) o[i] = x[i] * (1 - 2 * sw);
      for (const [a, b, s] of PAIR) { o[a] = lerp(x[a], x[b] * s, sw); o[b] = lerp(x[b], x[a] * s, sw); }
    }
    this.live(R, dt, t);
  }

  // Arms for somebody else. Only the arms of a rider who is moving or down on the snow: the legs have other things to do.
  greet(tgt) {
    const k = this.w.wave; if (k <= 0.0005) return;
    if (this.w.ready > 0.5) return layer(tgt, S.wave, k);
    for (const i of ARM) if (S.wave[i] === S.wave[i]) tgt[i] += (S.wave[i] - tgt[i]) * k;
  }

  // One of the celebrations: all of it while standing, only the arms of the short one on the move.
  party(R, tgt) {
    const { fx, w } = this; fx.flip = fx.lie = fx.lift = fx.yaw = 0; fx.d.fill(0); if (w.joy < 0.002) return;
    const j = joyOf(R.joy), k = w.joy, t = this.joyT >= 0 ? (this.joyLast = this.joyT) : this.joyLast || 0;
    if (this.full && j.play) return j.play(t, (name, by) => layer(tgt, PARTY[name], by * k), fx);
    const put = (name, by) => { const s = PARTY[name], u = by * k * (1 - w.air); for (const i of ARMS) if (s[i] === s[i]) tgt[i] += (s[i] - tgt[i]) * u; };
    if (this.full) { put('cheer', smooth(0, 0.3, t) * smooth(j.long, j.long - 0.5, t)); return; }
    j.ride(t, put, fx); for (let i = 0; i < NC; i++) if (!ARMS.includes(i)) fx.d[i] = 0; fx.flip = fx.lie = fx.lift = fx.yaw = 0;
  }

  // Over the shoulder: the chest comes round with the head, or there would be nothing to see back there.
  twist(o, k) { if (k > 0.001) { const s = 1 - 2 * this.w.sw; o[C.cyaw] -= 0.95 * k * s; o[C.yaw] -= 0.22 * k * s; o[C.croll] -= 0.06 * k * s; } }
  // Small things that keep the figure alive, added after the springs so they stay crisp.
  live(R, dt, t) {
    const { w, out: o } = this, go = sat(R.speed / 14), ground = 1 - w.air, calm = 1 - w.ready;
    const near = qrot(qconj(this.root), this.acc);
    o[C.px] += wander(t * 1.3, 1) * 0.012 * ground; o[C.pz] += wander(t * 1.1, 2) * 0.008 * ground;
    o[C.cyaw] += wander(t * 0.9, 3) * 0.05; o[C.cpitch] += wander(t * 1.2, 4) * 0.03; o[C.croll] += wander(t * 1.0, 5) * 0.03;
    for (const [i, s] of [[C.lx, 6], [C.rx, 9]]) { o[i] += wander(t * 1.6, s) * 0.022; o[i + 1] += wander(t * 1.9, s + 1) * 0.026; o[i + 2] += wander(t * 1.5, s + 2) * 0.022; }
    // Breathing.
    const br = sin(t * 2.1); o[C.cpitch] -= 0.012 * br * (0.6 + w.ready); o[C.ly] += 0.006 * br; o[C.ry] += 0.006 * br;
    if (w.rest > 0.001) {
      const deep = sin(t * 1.7 + 0.5 * sin(t * 0.31)), tap = w.brush * max(0, sin(t * 11)) * 0.075;
      o[C.cpitch] -= 0.024 * deep * w.rest; o[C.ly] += 0.012 * deep * w.rest; o[C.ry] += (0.012 * deep) * w.rest + tap; o[C.rx] += tap * 0.6;
      o[C.croll] += 0.05 * wander(t * 0.35, 21) * w.rest; o[C.px] += 0.028 * wander(t * 0.4, 23) * w.rest * (1 - w.down); // shifting from foot to foot
    }
    this.twist(o, w.back2);
    // Hands are loose weights: they float when the rider drops and sink when the snow pushes back.
    const [fx, fy, fz] = this.float.map((s, i) => s.step(clamp(near[i], -14, i === 1 ? 22 * (0.5 + 0.5 * ground) : 14) * 0.0036, dt));
    o[C.ly] -= fy * 1.3; o[C.ry] -= fy * 1.5; o[C.lz] -= fz; o[C.rz] -= fz; o[C.lx] -= fx; o[C.rx] -= fx;
    // Arms wheel gently in empty air, and flail when balance goes.
    const free = w.free * (1 - w.pop) * (1 - 0.7 * w.reach), a1 = t * 7.2, a2 = t * 6.3 + 1.9;
    const wh = 0.075 * free * (1 + 0.6 * w.flip), wb = w.wobble * 0.22, b1 = t * 11.5, b2 = t * 10.1 + 2.2;
    o[C.ly] += sin(a1) * wh + (0.10 + sin(b1)) * wb; o[C.lz] += cos(a1) * wh + cos(b1) * wb * 0.7; o[C.lx] += w.wobble * 0.10;
    o[C.ry] += sin(a2) * wh + (0.10 + sin(b2)) * wb; o[C.rz] += cos(a2) * wh + cos(b2) * wb * 0.7; o[C.rx] -= w.wobble * 0.10;
    o[C.le] += w.wobble * 0.4; o[C.re] += w.wobble * 0.4; o[C.croll] += sin(b1 * 0.5) * wb * 0.5;
    if (w.joy > 0.002) for (let i = 0; i < NC; i++) o[i] += this.fx.d[i] * w.joy;
    // A wave comes from the elbow, side to side; both arms up for somebody go up and down.
    if (w.wave > 0.01) { o[C.lx] += sin(t * 9.5) * 0.17 * w.wave; o[C.ly] -= (0.5 - 0.5 * Math.cos(t * 19)) * 0.03 * w.wave; }
    if (w.cheer > 0.01 && R.cheer > 0) { const u = sin(t * 11) * 0.07 * w.cheer; o[C.ly] += u; o[C.ry] += sin(t * 11 + 0.5) * 0.07 * w.cheer; o[C.py] += u * 0.25; }
    // Balance on a rail reads in the arms first.
    const bal = w.grind * clamp(R.grind ? R.grind.balance || 0 : 0, -1, 1);
    o[C.ly] += bal * 0.20; o[C.ry] -= bal * 0.20; o[C.croll] -= bal * 0.16; o[C.pz] += bal * 0.05;

    // Shoulders and head lead a spin before the board follows.
    const om = qrot(qconj(R.q), this.om), lead = clamp(om[1] * 0.085, -0.62, 0.62) * w.air * (1 - 0.7 * w.reach);
    o[C.cyaw] = clamp(o[C.cyaw] + lead, -1.15, 1.15); o[C.yaw] += lead * 0.25; this.lead = lead;

    // Legs soak up terrain; the head hardly notices.
    if (this.hit) { this.dip.v += 3.4 * this.thump + 0.6; this.hit = false; }
    this.dip.step(0, dt);
    const soak = clamp(R.absorb || 0, -1, 1) * ground;
    const chatter = ground * calm * go * (R.surface === 'ice' ? 0.005 : 0.0025) * sin(t * 61) * sin(t * 17);
    const drop = soak * (soak > 0 ? 0.24 : 0.10) + clamp(this.dip.x, -0.05, 0.26) + chatter;
    o[C.py] -= drop; o[C.pz] -= drop * 0.16; o[C.pitch] += drop * 0.75; o[C.cpitch] -= drop * 0.15;
    o[C.ly] += drop * 0.35; o[C.ry] += drop * 0.35; o[C.lx] += drop * 0.2; o[C.rx] -= drop * 0.2;
    // A small hop on the ledge every so often.
    if (w.ready > 0.5) { const c = t % 9.5; this.hop = c > 7.9 && c < 8.75 ? (c - 7.9) / 0.85 : 0; } else this.hop = 0;
  }

  // ---- from channels to joints -----------------------------------------------------------------------
  body(R, dt, env) {
    const { w, out: o } = this;
    this.root = this.balance(R, dt);
    const inv = qconj(this.root), rel = qmul(inv, R.q); // board as physics has it, seen from the balance frame
    const up = qrot(rel, Y), tilt = atan2(up[2], up[1]) * (1 - w.air), edge = (w.toe - w.heel);
    // Inclination: the whole body leans into the turn, the board a little further.
    const bite = 0.55 + 0.45 * (R.carve ?? 0.5);
    const into = edge * (edge > 0 ? 0.84 : 0.78) * bite + tilt * 0.85 * w.brake; // skidding, the body lies back against the slope the board makes
    this.lean = damp(this.lean ?? 0, clamp(into, -0.92, 0.92) * (1 - w.air), this.landed < 0.2 ? 20 : 12, dt);
    const lean = this.lean;
    const extra = lean * 1.06 - tilt, more = abs(lean) > 0.05 ? clamp(extra * sign(lean), 0, 0.6) * sign(lean) * (1 - w.air) * smooth(0.05, 0.2, abs(lean)) : 0;

    let hopY = 0;
    if (this.hop > 0) { // sink, spring, sink again
      const h = this.hop, sink = bumpAt(h, 0.18, 0.2) + bumpAt(h, 0.86, 0.16) * 0.8, arms = bumpAt(h, 0.5, 0.3) * 0.10;
      hopY = 0.11 * max(0, sin(PI * clamp((h - 0.32) / 0.42, 0, 1)));
      o[C.py] -= 0.13 * sink; o[C.pitch] += 0.12 * sink; o[C.ly] += arms; o[C.ry] += arms;
    }

    // Board.
    const vis = qmul(qaxis(Y, o[C.bw] + this.fx.yaw * w.joy), qmul(qaxis(Z, o[C.bp]), qaxis(X, o[C.br] + more)));
    const bq = this.bq = qnorm(qmul(rel, vis));
    const roll = abs(tilt + more), sink = lerp(0.018, 0.075, sat(R.powder ?? 0.3));
    const onEdge = (1 - w.air) * (1 - w.rest) * max(0, sin(min(roll, 1.3)) * BOARD.edge - sink * sat(roll * 3));
    const pressed = w.grind * abs(sin(o[C.bp])) * 0.42; // presses pivot on the end that stays down
    const bp = this.bp = [0, onEdge + hopY + pressed, 0];

    // Hips and chest.
    const lq = qaxis(X, lean), hips = qrot(lq, [o[C.px], o[C.py], o[C.pz]]); hips[1] += bp[1] * 0.6;
    const anat = (yaw, pitch, rollN) => qmul(qaxis(Y, yaw), qmul(qaxis(Z, -rollN), qaxis(X, pitch)));
    // Upright bodies turn less than the legs lean: that angulation is what holds an edge.
    let qh = qmul(qaxis(X, lean * 0.86), anat(o[C.yaw], o[C.pitch], o[C.roll]));
    const straighten = qaxis(X, -lean * (lean > 0 ? 0.24 : 0.34));
    let qc = qmul(straighten, qmul(qh, anat(o[C.cyaw], o[C.cpitch], o[C.croll])));

    if (w.lay > 0.001 && this.hill) { const q = this.lying(); qh = qmul(q, qh); qc = qmul(q, qc); } // over on your side
    const feet = this.feet(bq, bp);

    if (w.rest > 0.001) this.seat(R, env, bp);
    // Hands that must touch the board decide how far the torso has to go: fold and shift until they reach.
    this.contacts(R, dt, env, bq, bp);
    let ph = w.down > 0.001 ? mix3(hips, this.sat, w.down) : hips;
    const torso = () => {
      ph = this.legRoom(ph, qh, feet);
      const qs = qslerp(qh, qc, 0.5);
      const ps = add(ph, qrot(qh, sub(J.spine, J.pelvis))), pc = add(ps, qrot(qs, sub(J.chest, J.spine)));
      return { qs, ps, pc };
    };
    let tr = torso();
    const firm = max(this.hold[0], this.hold[1]);
    if (firm > 0) {
      const ph0 = ph, qc0 = qc;
      for (let it = 0; it < 5; it++) {
        let moved = false;
        for (let i = 0; i < 2; i++) {
          const c = this.hold[i] / firm, L = SIDES[i]; if (c <= 0) continue;
          const sh = add(tr.pc, qrot(qc, sub(L.shoulder, J.chest))), to = sub(this.wristAt(i, sh), sh), d = len(to), over = d - (L.la + L.lf) * 0.955;
          if (over <= 0.002) continue;
          moved = true;
          const dir = mul(to, 1 / d), ax = cross(sub(sh, tr.ps), dir), l = len(ax);
          if (l > 1e-4) qc = qnorm(qmul(qaxis(mul(ax, 1 / l), min(over * 0.75 / max(l, 0.12), 0.22) * c), qc));
          ph = mad(ph, dir, over * 0.45 * c);
        }
        if (!moved) break;
        tr = torso();
      }
      if (firm < 1) { qc = qslerp(qc0, qc, firm); ph = mix3(ph0, ph, firm); tr = torso(); }
    }
    this.qh = qh; this.ph = ph; this.qc = qc; this.pc = tr.pc; this.qs = tr.qs; this.ps = tr.ps;

    for (let i = 0; i < 2; i++) {
      const L = SIDES[i], leg = this.legs[i], f = feet[i];
      leg.S = add(ph, qrot(qh, sub(L.hip, J.pelvis))); leg.W = f.p; leg.q = f.q;
      const spread = o[i ? C.kt : C.kn] + 0.10;
      const pole = add(f.toe, add(mul(qrot(bq, X), L.s * spread * 2), mul(qrot(qh, Z), 0.25)));
      twoBone(leg, L.lt, L.ls, pole);
    }
    this.armsAndHead(R, dt, env, lean);
  }

  // Where the hips go when you are down, in root space: so far up the hill from the board and so far off the snow that is really
  // there, whichever way the board is just then turned. Sitting, or kneeling with the shins on the snow.
  seat(R, env, bp, SEAT = DOWN_AT) {
    const { w } = this, n = R.n || Y;
    if (R.rest) { // up the hill, and the hill itself: kept from the last moment at rest for getting up from
      const h = -(R.heading || 0), up = norm(reject([sin(h), 0, cos(h)], n));
      this.hill = this.hill && w.rest > 0.05 ? { up: norm(mix3(this.hill.up, up, 0.2)), n: n.slice() } : { up, n: n.slice() };
    }
    const H = this.hill; if (!H) { this.sat = [0, 0.6, 0]; return; }
    const k = smooth(0.1, 0.95, w.knees), sunk = 0.03 * sat(R.powder ?? 0.3), lay = w.lay, far = lerp(lerp(SEAT.sit[0], SEAT.knees[0], k), SEAT.lay[0], lay), high = lerp(lerp(SEAT.sit[1], SEAT.knees[1], k), SEAT.lay[1], lay) - sunk;
    const c = [R.pos[0], R.groundY ?? R.pos[1], R.pos[2]], on = add(c, mul(H.up, lerp(far, 0.45, k * (1 - lay)))); // the snow under what carries you
    let off = env.heightAt ? env.heightAt(on[0], on[2]) - on[1] : 0; off = clamp(off, -0.25, 0.25);
    const p = add(add(c, mul(H.up, far)), mul(H.n, high)); p[1] += off;
    this.sat = qrot(qconj(this.root), sub(p, R.pos));
  }
  // Tips the body back until it lies along the snow.
  lying() {
    const { up, n } = this.hill, inv = qconj(this.root), y = qrot(inv, Y), ax = cross(Y, up), l = len(ax) || 1;
    return qaxis(qrot(inv, mul(ax, 1 / l)), max(0, Math.acos(clamp(up[1], -1, 1)) - 0.30) * this.w.lay);
  }

  // The boots never leave the bindings.
  feet(bq, bp) {
    return [0, 1].map((i) => {
      const s = i ? -1 : 1, q = qmul(bq, qaxis(Y, STANCE.yaw[i])), a = SIDES[i].ankle;
      const p = add(bp, qrot(bq, add([s * STANCE.x, STANCE.sole, 0], qrot(qaxis(Y, STANCE.yaw[i]), [0, a[1], a[2] - STANCE.mid]))));
      return { q, p, toe: qrot(q, Z) };
    });
  }

  // Keep the hips where both legs can reach their bindings without locking or folding past their limit.
  legRoom(ph, qh, feet) {
    for (let it = 0; it < 4; it++) for (let i = 0; i < 2; i++) {
      const L = SIDES[i], h = add(ph, qrot(qh, sub(L.hip, J.pelvis))), v = sub(h, feet[i].p), d = len(v), full = L.lt + L.ls;
      const lo = full * 0.40, hi = full * 0.985;
      const want = d > hi - 0.03 ? hi - 0.03 + 0.03 * (1 - exp(-(d - hi + 0.03) / 0.03)) : d < lo ? lo : d;
      if (want !== d) ph = mad(ph, v, ((want - d) / d) * 0.75);
    }
    return ph;
  }

  // Which hands are on the board or on the snow, and where.
  contacts(R, dt, env, bq, bp) {
    const { w } = this;
    let hl = 0, hr = 0;
    for (const k in GRABS) {
      const g = GRABS[k], a = this.g[k]; if (a < 0.002) continue;
      const mirror = w.sw > 0.5, i = mirror ? 1 - g.hand : g.hand, m = mirror ? flipX : (p) => p;
      if (i) hr += a; else hl += a;
      const G = this.grip[i], f = clamp(a / max(i ? hr : hl, 1e-3), 0, 1);
      G.at = mix3(G.at, m(g.at), f); G.out = norm(mix3(G.out, m(g.out), f));
    }
    // Hands leave the free path early and settle on the board a touch later than the body folds.
    this.hold[0] = smooth(0.06, 0.94, hl) * w.air; this.hold[1] = smooth(0.06, 0.94, hr) * w.air;
    for (let i = 0; i < 2; i++) {
      const G = this.grip[i]; if (this.hold[i] <= 0) continue;
      const c = this.hold[i], far = (1 - c) * 0.10;
      const off = qrot(bq, G.out);
      G.p = mad(add(bp, qrot(bq, flexed(G.at, this.out))), off, far); G.o = off; G.n = qrot(bq, Y);
    }
  }
  // Wrist position that puts the palm on the grip, fingers wrapped under the base.
  wristAt(i, sh) {
    const G = this.grip[i], down = norm(sub(G.p, sh));
    const along = norm(reject(add(mul(G.n, -0.75), mul(down, 0.6)), G.o)), palm = mul(G.o, -1);
    G.along = norm(mad(along, G.o, -0.22)); G.palm = norm(reject(palm, G.along));
    return add(G.p, add(mul(G.along, -0.088), mul(G.palm, -0.030)));
  }

  armsAndHead(R, dt, env, lean) {
    const { w, out: o, qc, pc, qh } = this, inv = qconj(this.root);
    // Free hands are placed around the chest's heading, only partly following its pitch: arms balance against gravity.
    const f = qrot(qc, Z), flat = norm([f[0], 0, f[2]]), level = qmul(qaxis(X, lean * 0.62), qbasis(cross(Y, flat), Y, flat));
    const fr = qslerp(level, qc, 0.42);
    for (let i = 0; i < 2; i++) {
      const L = SIDES[i], s = L.s, arm = this.arms[i], k = i ? C.rx : C.lx;
      const h = [o[k], o[k + 1], o[k + 2]], hd = norm(h);
      // The shoulder girdle follows the arm.
      const c = this.hold[i];
      let raise = 0.05 + 0.40 * smooth(-0.35, 1, hd[1]), fwd = 0.20 * clamp(hd[2], -0.8, 1);
      const cq0 = qmul(qc, qmul(qaxis(Z, s * raise * (1 - c)), qaxis(Y, -s * (fwd * (1 - c) + 0.16 * c))));
      const S0 = add(add(pc, qrot(qc, sub(L.clav, J.chest))), qrot(cq0, sub(L.shoulder, L.clav)));
      arm.clav = cq0; arm.S = S0;
      let W = add(S0, qrot(fr, h));
      let el = o[i ? C.re : C.le];
      let pole = qrot(fr, norm([s * lerp(0.30, 0.95, el), lerp(-0.75, -0.05, el), lerp(-0.62, -0.55, el)]));
      W = this.onSnow(i, W, R, dt, env, lean);
      const laid = w.down * (1 - w.lay) * (1 - (i ? w.plantR : w.plantL)) * (1 - max(w.brush, w.stretch, i ? 0 : w.goggles, w.lower, w.cheer, i === (w.sw > 0.5 ? 1 : 0) ? w.wave : 0));
      if (laid > 0.001) { // on your knee when you sit, on your thigh when you kneel
        const l = this.legs[i], k = w.knees, on = add(mix3(l.S, l.E, lerp(1.0, 0.62, k)), add([s * -0.01, lerp(0.075, 0.085, k), lerp(0.02, 0, k)], mul(sub(l.W, l.E), 0.12 * (1 - k))));
        W = mix3(W, on, smooth(0, 1, laid)); pole = norm(mix3(pole, qrot(fr, norm([s * 0.75, -0.55, -0.35])), laid));
      }
      if (c > 0) { // reach for the grip
        const g = this.wristAt(i, S0);
        W = mix3(W, g, c); pole = norm(mix3(pole, norm(add(mul(this.grip[i].o, 0.55), qrot(fr, [s * 0.75, 0.1, -0.35]))), c));
      }
      arm.W = W;
      twoBone(arm, L.la, L.lf, pole);
      // Free hands hang along the forearm, palms in and down.
      const fd = norm(sub(arm.W, arm.E)), droop = 0.22 * (1 - w.pop);
      const along = norm(add(fd, qrot(fr, [0, -droop, 0.05]))), palm = qrot(fr, norm([-s * 0.75, -0.75, 0.05]));
      let q = handFrame(along, norm(reject(palm, along)), s);
      if (this.skim[i] > 0.01) q = qslerp(q, handFrame(norm(reject(add(fd, qrot(fr, [0, 0, 0.3])), Y)), [0, -1, 0], s), this.skim[i]);
      if (c > 0) q = qslerp(q, handFrame(this.grip[i].along, this.grip[i].palm, s), c);
      arm.curl = lerp(o[i ? C.rc : C.lc], 1.0, c) * (1 - 0.8 * this.skim[i]);
      arm.q = qmul(q, L.qHand);
    }

    // Head: look where the ride is going, as far as the neck allows.
    const chin = this.gaze(R, dt, env, inv), up = norm(mix3(qrot(qc, Y), qrot(inv, Y), 0.55 * (1 - w.flip * 0.8)));
    const zc = norm(chin), xc = norm(cross(up, zc)), want = qmul(qconj(qc), qbasis(xc, cross(zc, xc), zc));
    this.look = this.settled ? qslerp(this.look, limit(want, 1.22), 1 - exp(-9 * dt)) : limit(want, 1.22);
    this.settled = true;
    const nod = qmul(this.look, qmul(qaxis(Y, o[C.hy]), qaxis(X, -o[C.hp])));
    this.qn = qmul(qc, qslerp(qid(), nod, 0.42)); this.qk = qmul(qc, nod);
  }

  // Root-space direction the rider wants to look in.
  gaze(R, dt, env, inv) {
    const { w } = this, t = this.clock, nose = qrot(this.root, X);
    let dir = R.speed > 1.5 ? norm(R.vel) : mul(nose, R.isSwitch ? -1 : 1);
    if (R.mode === 'air' || w.air > 0.5) dir = norm([dir[0], min(dir[1], 0.1) - 0.30 * smooth(1.2, 0.2, R.air ? R.air.eta : 1), dir[2]]); // spot the landing
    else { dir = norm(add(dir, [0, 0.10, 0])); const side = cross(dir, Y); dir = norm(mad(dir, side, clamp(R.edge || 0, -1, 1) * 0.42)); }
    let d = qrot(inv, dir);
    if (w.ready > 0.01) { const a = 0.95 + 0.55 * wander(t * 0.33, 11); d = norm(mix3(d, [sin(a), 0.02 + 0.06 * wander(t * 0.4, 13), cos(a)], w.ready)); }
    if (w.rest > 0.01) { // the view: down the valley when you face it, over one shoulder or the other when you do not
      const up = this.hill ? sat(0.5 + 0.7 * qrot(inv, this.hill.up)[2]) : 0, look = wander(t * 0.27, 11), a = lerp(0.95 * look, sign(look + 0.1) * lerp(0.7, 1.35, abs(look)), up);
      d = norm(mix3(d, [sin(a), 0.05 * wander(t * 0.4, 13) - 0.08 * (1 - up), cos(a)], w.rest * (1 - w.lay)));
    }
    if (w.cheer > 0.01 && !R.look) d = norm(mix3(d, [0.4, 0.55, 0.8], w.cheer));
    if (R.look) this.at = R.look; this.eyes = damp(this.eyes || 0, R.look ? 1 : 0, 5, dt); // somebody worth looking at
    if (this.eyes > 0.01) d = norm(mix3(d, qrot(inv, norm(sub(this.at, add(R.pos, [0, 1.4, 0])))), this.eyes));
    if (w.back2 > 0.01) d = norm(mix3(d, [(2 * w.sw - 1) * 0.86, 0.16, 0.5], w.back2)); // past the shoulder that is not in the way
    if (w.air > 0.01 && this.lead) { const l = [sin(this.lead * 2.6 + 0.8), -0.12, cos(this.lead * 2.6 + 0.8)]; d = norm(mix3(d, l, w.spin * 0.55)); }
    return d;
  }

  // At full lean the inside hand finds the snow.
  onSnow(i, W, R, dt, env, lean) {
    const { w } = this, inside = (lean > 0 ? 1 : 0) ^ (w.sw > 0.5 ? 1 : 0); // trailing hand on toe turns, leading hand on heel turns
    const want = i === inside && R.mode === 'ground' ? smooth(0.50, 0.74, abs(lean)) * smooth(8, 14, R.speed) : 0;
    this.skim[i] = damp(this.skim[i], want, 8, dt); if (w.rest > 0.001) this.skim[i] = max(this.skim[i], i ? w.plantR : w.plantL);
    if (this.skim[i] < 0.005 && R.mode !== 'ground') return W;
    const p = add(R.pos, qrot(this.root, W));
    const ground = env.heightAt ? env.heightAt(p[0], p[2]) : R.pos[1];
    const goal = ground + this.sunk + 0.055 + 0.012 * sin(this.clock * 23) * (1 - w.rest), low = max(p[1], goal);
    const y = lerp(low, goal, this.skim[i]); // never through the snow, on it when asked
    return add(W, qrot(qconj(this.root), [0, y - p[1], 0]));
  }

  // ---- falling --------------------------------------------------------------------------------------------
  // Physics tumbles the board; the body is point masses on strings hung from the bindings, so limbs go where
  // their momentum takes them and lie where they land.
  fall(R, dt, env) {
    const inv = qconj(R.q), toW = (p) => add(R.pos, qrot(R.q, p)), toR = (p) => qrot(inv, sub(p, R.pos));
    this.root = R.q.slice();
    if (!this.doll) {
      const a = this.last, b = this.before, h = max(a.t - b.t, 1 / 240);
      this.doll = { age: 0, p: a.p.map((p) => p.slice()), v: a.p.map((p, i) => (a === b ? R.vel.slice() : clampLen(mul(sub(p, b.p[i]), 1 / h), 40))), bp: qrot(inv, sub(a.board, a.at)), bq: qmul(inv, a.bq), off: {} };
    }
    const D = this.doll; D.age += dt;
    const k = exp(-D.age * 8), soft = (q, key) => { D.off[key] ||= qmul(qconj(q), qmul(inv, this.last[key])); return qmul(q, qslerp(qid(), D.off[key], k)); };
    const bq = this.bq = qslerp(qid(), D.bq, k), bp = this.bp = mul(D.bp, k), feet = this.feet(bq, bp);
    const steps = max(1, Math.ceil(dt / 0.009)); if (dt > 0) for (let i = 0; i < steps; i++) swing(D, R, dt / steps, feet.map((f) => toW(f.p)), env);

    const p = D.p.map(toR), [sl, sr, hl, hr, hd, el, er, wl, wr, kl, kr] = p, ms = mix3(sl, sr, 0.5), mh = mix3(hl, hr, 0.5), up = norm(sub(ms, mh));
    const face = (l, r, pitch) => { const x = norm(reject(sub(l, r), up)); return qmul(qbasis(x, up, cross(x, up)), qaxis(X, pitch)); };
    this.qh = soft(face(hl, hr, -0.05), 'qh'); this.qc = soft(face(sl, sr, 0.22), 'qc'); this.qs = qslerp(this.qh, this.qc, 0.5);
    this.ph = sub(mh, qrot(this.qh, [0, J.hip[1] - J.pelvis[1], J.hip[2] - J.pelvis[2]]));
    this.ps = add(this.ph, qrot(this.qh, sub(J.spine, J.pelvis)));
    this.pc = mix3(add(this.ps, qrot(this.qs, sub(J.chest, J.spine))), sub(ms, qrot(this.qc, [0, J.shoulder[1] - J.chest[1], J.shoulder[2] - J.chest[2]])), 0.6);
    // The head lolls after its own weight.
    const nod = norm(sub(hd, ms)), y = qrot(this.qc, Y), ax = cross(y, nod), l = len(ax), tip = l > 1e-4 ? qaxis(mul(ax, 1 / l), min(Math.asin(min(l, 1)), 0.7)) : qid();
    this.qk = soft(qmul(tip, qmul(this.qc, qaxis(X, 0.15))), 'qk'); this.qn = qslerp(this.qc, this.qk, 0.45); this.look = qmul(qconj(this.qc), this.qk);
    for (let i = 0; i < 2; i++) {
      const L = SIDES[i], leg = this.legs[i], arm = this.arms[i], E = i ? er : el, K = i ? kr : kl;
      leg.S = add(this.ph, qrot(this.qh, sub(L.hip, J.pelvis))); leg.W = feet[i].p; leg.q = feet[i].q;
      twoBone(leg, L.lt, L.ls, add(mul(sub(K, mix3(leg.S, leg.W, 0.5)), 4), feet[i].toe));
      arm.clav = this.qc; arm.S = add(this.pc, qrot(this.qc, sub(L.shoulder, J.chest))); arm.W = i ? wr : wl;
      twoBone(arm, L.la, L.lf, add(mul(sub(E, mix3(arm.S, arm.W, 0.5)), 4), qrot(this.qc, [L.s * 0.3, -0.3, -0.5])));
      const fd = norm(sub(arm.W, arm.E)); arm.q = qmul(handFrame(fd, norm(reject(qrot(this.qc, [-L.s * 0.8, -0.5, 0.1]), fd)), L.s), L.qHand);
      arm.curl = lerp(arm.curl ?? 0.4, 0.45, 1 - k); this.hold[i] = 0; this.skim[i] = 0;
    }
    this.out[C.fn] *= k; this.out[C.ft] *= k; this.lean = 0;
  }

  // ---- joints to matrices --------------------------------------------------------------------------------
  put(b, q, p, p0) { const B0 = this.bones[b]; B0.q = q; B0.t = sub(p, qrot(q, p0)); }

  finish(R, dt, env) {
    const { w, qh, ph, qc, pc, qs, ps, bq, bp, out: o } = this;
    // Keep the centre of mass about 0.9 m from R.pos: in the air the board comes up to the rider.
    const pn = add(pc, qrot(qc, sub(J.neck, J.chest))), pk = add(pn, qrot(this.qn, sub(J.head, J.neck)));
    let com = 0;
    com += 0.40 * ph[1] + 0.32 * (pc[1] * 0.6 + pn[1] * 0.4) + 0.08 * pk[1] + 0.05 * (bp[1] + 0.05);
    for (const L of this.legs) com += 0.075 * L.E[1];
    this.rise = this.doll ? 0 : (0.90 - com) * w.lift;
    const shift = [0, this.rise, 0]; if (this.sunk) { const s = qrot(qconj(this.root), Y); for (let i = 0; i < 3; i++) shift[i] -= s[i] * this.sunk; }

    this.put(B.board, bq, bp, [0, 0, 0]);
    this.put(B.hips, qh, ph, J.pelvis); this.put(B.spine, qs, ps, J.spine); this.put(B.chest, qc, pc, J.chest);
    this.put(B.neck, this.qn, pn, J.neck); this.put(B.head, this.qk, pk, J.head);

    for (let i = 0; i < 2; i++) {
      const L = SIDES[i], a = this.arms[i], l = this.legs[i];
      // Arm: half-way bones at shoulder and elbow keep the cloth round when the joint folds.
      const ha = norm(cross(sub(a.W, a.S), a.pole)), qa = qmul(frame(norm(sub(a.E, a.S)), ha), L.qArm), qf = qmul(frame(norm(sub(a.W, a.E)), ha), L.qFore);
      const cp = add(pc, qrot(qc, sub(L.clav, J.chest)));
      const { q: hq, twist } = wristLimit(qf, a.q, L);
      this.put(L.b_clav, a.clav, cp, L.clav); this.put(L.b_arm0, qslerp(a.clav, qa, 0.5), a.S, L.shoulder); this.put(L.b_arm1, qa, a.S, L.shoulder);
      this.put(L.b_elbow, qslerp(qa, qf, 0.5), a.E, L.elbow); this.put(L.b_fore0, qf, a.E, L.elbow);
      this.put(L.b_fore1, qmul(qf, qaxis(L.foreDir, twist * 0.62)), a.W, L.wrist); this.put(L.b_hand, hq, a.W, L.wrist);
      const k0 = mad(L.wrist, L.along, 0.078), kn = add(a.W, qrot(hq, sub(k0, L.wrist)));
      const curlAx = cross(L.along, L.palm), curl = a.curl ?? 0.4;
      this.put(L.b_fingers, qmul(hq, qaxis(curlAx, curl * 1.25)), kn, k0);
      const t0 = mad(L.wrist, L.along, 0.035), tp = add(a.W, qrot(hq, sub(t0, L.wrist)));
      this.put(L.b_thumb, qmul(hq, qmul(qaxis(curlAx, curl * 0.35), qaxis(L.along, L.s * curl * 0.45))), tp, t0);
      a.palmPos = add(a.W, qrot(hq, add(mul(L.along, 0.085), mul(L.palm, 0.01))));
      // Leg.
      const hl = norm(cross(sub(l.W, l.S), l.pole)), qt = qmul(frame(norm(sub(l.E, l.S)), hl), L.qLeg), qn = qmul(frame(norm(sub(l.W, l.E)), hl), L.qShin);
      this.put(L.b_leg0, qslerp(qh, qt, 0.5), l.S, L.hip); this.put(L.b_leg1, qt, l.S, L.hip);
      this.put(L.b_knee, qslerp(qt, qn, 0.5), l.E, L.knee); this.put(L.b_shin, qn, l.E, L.knee); this.put(L.b_boot, l.q, l.W, L.ankle);
      a.bend = Math.acos(clamp(dot(norm(sub(a.E, a.S)), norm(sub(a.W, a.E))), -1, 1)); l.bend = Math.acos(clamp(dot(norm(sub(l.E, l.S)), norm(sub(l.W, l.E))), -1, 1));
      // The hem rides on the thighs.
      const thigh = qmul(qconj(qh), qt);
      this.hemQ = this.hemQ || []; this.hemQ[i] = thigh;
    }
    this.bend[0] = this.arms[0].bend; this.bend[1] = this.arms[1].bend; this.bend[2] = this.legs[0].bend; this.bend[3] = this.legs[1].bend;

    this.cloth(R, dt, qh, ph, qc, pc);
    this.flex[0] = o[C.fn]; this.flex[1] = o[C.ft];
    this.write(R, shift, pn, pk);
  }

  // Loose parts lag behind the body: hem, hood and pack.
  cloth(R, dt, qh, ph, qc, pc) {
    const { w } = this, a = qrot(qconj(qmul(this.root, qc)), this.acc), wind = sat(R.speed / 30);
    const sx = this.sway[0].step(clamp(-a[2] * 0.010 - (a[1]) * 0.006, -0.30, 0.30), dt), sz = this.sway[1].step(clamp(a[0] * 0.010, -0.25, 0.25), dt);
    const fy = this.flap[0].step(clamp(-a[1] * 0.014, -0.35, 0.45) + 0.10 * wind, dt), pk = this.flap[1].step(clamp(-a[1] * 0.0035, -0.07, 0.07), dt);
    const loose = qmul(qaxis(X, sx), qaxis(Z, sz));
    for (let i = 0; i < 2; i++) {
      const hip = SIDES[i].hip, p = add(ph, qrot(qh, sub(hip, J.pelvis)));
      this.put(i ? B.hemFR : B.hemFL, qmul(qh, qmul(loose, qslerp(qid(), this.hemQ[i], 0.70))), p, hip);
      this.put(i ? B.hemBR : B.hemBL, qmul(qh, qmul(loose, qslerp(qid(), this.hemQ[i], 0.22))), p, hip);
    }
    const h0 = [0, 1.455, -0.085], hp = add(pc, qrot(qc, sub(h0, J.chest))); this.put(B.hood, qmul(qc, qmul(qaxis(X, fy), qaxis(Z, sz * 0.8))), hp, h0);
    const k0 = [0, 1.27, -0.13], kp = add(pc, qrot(qc, sub(k0, J.chest))); this.put(B.pack, qmul(qslerp(qc, this.qs, 0.6), qmul(qaxis(X, pk), qaxis(Z, sz * 0.12))), kp, k0); // hung from the shoulders, resting on the back
  }

  write(R, shift, pn, pk) {
    const { m, fx } = this, P = this.points; let { root } = this;
    if (this.w.joy > 0.002 && !this.doll && (fx.flip || fx.lie || fx.lift)) { // the whole figure, board and all: over backwards about its middle, or down on its back about the heel edge
      const lie = fx.lie * (PI / 2 - 0.05) * this.w.joy, c = lie ? [0, 0.02, -0.13] : [0, 0.92, 0], q = qaxis(X, fx.flip - lie), up = fx.lift * this.w.joy + 0.10 * sat(lie);
      shift = sub(add(shift, qrot(qconj(q), add(c, [0, up, 0]))), c); root = qmul(root, q);
    }
    this.whole.root = root; this.whole.shift = shift;
    for (let i = 0; i < 3; i++) this.origin[i] = R.pos[i];
    for (let b = 0; b < this.bones.length; b++) {
      if (b >= B.drape0L && b <= B.drape4R) continue; // what hangs is placed by swish()
      const q = qmul(root, this.bones[b].q), t = qrot(root, add(this.bones[b].t, shift)), [x, y, z, s] = q, o = b * 12;
      m[o] = 1 - 2 * (y * y + z * z); m[o + 1] = 2 * (x * y - z * s); m[o + 2] = 2 * (x * z + y * s); m[o + 3] = t[0];
      m[o + 4] = 2 * (x * y + z * s); m[o + 5] = 1 - 2 * (x * x + z * z); m[o + 6] = 2 * (y * z - x * s); m[o + 7] = t[1];
      m[o + 8] = 2 * (x * z - y * s); m[o + 9] = 2 * (y * z + x * s); m[o + 10] = 1 - 2 * (x * x + y * y); m[o + 11] = t[2];
    }
    const w = (p) => add(R.pos, qrot(root, add(p, shift)));
    if (!this.doll) {
      const now = { t: this.clock, p: [], board: w(this.bp), bq: qmul(root, this.bq), qh: qmul(root, this.qh), qc: qmul(root, this.qc), qk: qmul(root, this.qk), at: R.pos.slice() };
      for (const l of this.arms) now.p.push(w(l.S)); for (const l of this.legs) now.p.push(w(l.S)); now.p.push(w(add(pk, qrot(this.qk, [0, 0.09, 0]))));
      for (const l of this.arms) now.p.push(w(l.E)); for (const l of this.arms) now.p.push(w(l.W)); for (const l of this.legs) now.p.push(w(l.E));
      this.before = this.last || now; this.last = now;
    }
    let i = 0; const ball = (p, r) => { const q = qrot(root, add(p, shift)); this.balls.set(q, i); this.balls[i + 3] = r; i += 4; };
    ball(add(pk, qrot(this.qk, [0, 0.10, 0])), 0.13); ball(add(this.pc, qrot(this.qc, [0, 0.05, 0])), 0.17); ball(this.ph, 0.17);
    for (const l of this.legs) { ball(mix3(l.S, l.E, 0.55), 0.095); ball(mix3(l.E, l.W, 0.5), 0.085); }
    for (const l of this.arms) ball(mix3(l.S, l.E, 0.7), 0.075);
    const on = (p) => w(add(this.bp, qrot(this.bq, p)));
    P.head = w(add(pk, qrot(this.qk, [0, 0.09, 0]))); P.chest = w(this.pc); P.hips = w(this.ph);
    P.handL = w(this.arms[0].palmPos); P.handR = w(this.arms[1].palmPos); P.footL = w(this.legs[0].W); P.footR = w(this.legs[1].W);
    P.nose = on([BOARD.half, 0.05 + this.flex[0], 0]); P.tail = on([-BOARD.half, 0.05 + this.flex[1], 0]);
    const qk = qmul(root, this.qk); P.lamp.pos = w(add(pk, qrot(this.qk, [0, 0.16, 0.15]))); P.lamp.dir = norm(qrot(qk, [0, -0.10, 1]));
  }
}

// ---- scarf and cape ------------------------------------------------------------------------------------------------------
// Two strands of points on strings, measured from the rider, who meets the air at the speed of the ride: they hang when you stand, stream out
// behind when you go, and wrap about you when you tumble. The body is the nine spheres and a flat back, the snow is where it is.
const LINKS = 5, DRAG = 1.15, GAP = 0.055;
Pose.prototype.swish = function swish(R, dt, env) {
  const D = this.drape, { m, balls } = this, cb = B.chest * 12, hb = B.hips * 12, [ox, oy, oz] = R.pos;
  const at = (o, x, y, z, i) => m[o + i * 4] * x + m[o + i * 4 + 1] * y + m[o + i * 4 + 2] * z + m[o + i * 4 + 3];
  const N = LINKS * 2; let S = this.str; const wide = (k) => D.x + (D.x1 - D.x) * k / (LINKS - 1);
  if (!S || S.D !== D) { // hanging straight down from where it is sewn on
    S = this.str = { D, p: new Float64Array(N * 3), v: new Float64Array(N * 3), t: 0 };
    for (let s = 0; s < 2; s++) for (let k = 0; k < LINKS; k++) for (let a = 0; a < 3; a++) { const i = (s * LINKS + k) * 3 + a; S.p[i] = at(cb, (s ? -1 : 1) * wide(k), D.y - k * D.link, D.z - 0.01 * k, a); S.v[i] = 0; }
    S.was = R.vel.slice();
  }
  const { p, v } = S, n = max(1, min(4, Math.ceil(dt / 0.009))), h = dt / n, sp = R.speed || 0;
  for (let i = 0; i < N * 3; i++) v[i] -= clamp(R.vel[i % 3] - S.was[i % 3], -3, 3); // left behind when the rider is pushed
  for (let a = 0; a < 3; a++) S.was[a] = R.vel[a];
  const bx = m[cb + 2], by = m[cb + 6], bz = m[cb + 10]; // out of the chest
  for (let q = 0; q < n && h > 0; q++) {
    S.t += h; const u = (q + 1) / n;
    for (let s = 0; s < 2; s++) for (let k = 0; k < LINKS; k++) {
      const i = (s * LINKS + k) * 3;
      if (!k) { for (let a = 0; a < 3; a++) p[i + a] += (at(cb, (s ? -1 : 1) * D.x, D.y, D.z, a) - p[i + a]) * (u === 1 ? 1 : 1 / (n - q)); continue; }
      // The air stands still but for its eddies, which come down the cloth as waves and grow with speed.
      const f = S.t * (5 + sp * 0.42) - k * 1.15 + (D.loose ? s * 2.1 : s * 0.5), g = min(sp, 24) * 0.19 + 0.12, side = sin(f) * g + sin(f * 0.43 + 1 + s) * g * 0.7, lift = sin(f * 0.81 + 2) * g * 0.8, c = DRAG * D.catch * (1 + 0.03 * sp);
      const ax = c * (m[cb] * side - R.vel[0] - v[i]), ay = c * (lift - R.vel[1] - v[i + 1]) - 9.8, az = c * (m[cb + 8] * side - R.vel[2] - v[i + 2]);
      v[i] += ax * h; v[i + 1] += ay * h; v[i + 2] += az * h;
      p[i] += v[i] * h; p[i + 1] += v[i + 1] * h; p[i + 2] += v[i + 2] * h;
    }
    // Strings and cloth between them, then whatever is in the way. What moved a point is taken into its speed.
    for (let it = 0; it < 5; it++) {
      for (let s = 0; s < 2; s++) for (let k = 1; k < LINKS; k++) { tie(p, v, (s * LINKS + k - 1) * 3, (s * LINKS + k) * 3, D.link * 0.97, D.link, k > 1 ? 0.5 : 0, k > 1 ? 0.5 : 1, h); if (k > 1) tie(p, v, (s * LINKS + k - 2) * 3, (s * LINKS + k) * 3, D.link * 1.5, D.link * 2, 0, 1, h); }
      for (let k = 1; k < LINKS; k++) tie(p, v, k * 3, (LINKS + k) * 3, D.loose ? 0.05 : wide(k) * 1.5, D.loose ? 0.4 : wide(k) * 2, 0.5, 0.5, h);
      for (let i = 3; i < N * 3; i += 3) {
        if (i === LINKS * 3) continue;
        for (let b = 0; b < 36; b += 4) { // the body
          const x = p[i] - balls[b], y = p[i + 1] - balls[b + 1], z = p[i + 2] - balls[b + 2], r = balls[b + 3] + 0.045, d2 = x * x + y * y + z * z; if (d2 >= r * r) continue;
          const d = sqrt(d2) || 1e-4, k = (r - d) / d; push(p, v, i, x * k, y * k, z * k, h);
        }
        for (const [o, Y0, Y1, back] of BACKS) { // and the flat of the back, where the spheres leave gaps
          const x = p[i] - m[o + 3], y = p[i + 1] - m[o + 7], z = p[i + 2] - m[o + 11], lx = m[o] * x + m[o + 4] * y + m[o + 8] * z, ly = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z, lz = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z;
          const far = lz + back + GAP; if (ly < Y0 || ly > Y1 || far <= 0 || far > 0.20 || abs(lx) > 0.30) continue;
          push(p, v, i, -m[o + 2] * far, -m[o + 6] * far, -m[o + 10] * far, h);
        }
        if (env.heightAt && it > 3 && p[i + 1] < 0.9) { const y = env.heightAt(ox + p[i], oz + p[i + 2]) - oy + 0.03; if (p[i + 1] < y) { p[i + 1] = y; v[i] *= 0.9; v[i + 2] *= 0.9; if (v[i + 1] < 0) v[i + 1] = 0; } }
      }
    }
    for (let i = 0; i < N * 3; i++) if (!(abs(v[i]) < 60)) v[i] = clamp(v[i] || 0, -60, 60);
  }
  // Each point turns with the string through it and with the cloth between the two strands.
  for (let s = 0; s < 2; s++) for (let k = 0; k < LINKS; k++) {
    const i = (s * LINKS + k) * 3, a = max(0, k - 1), b = min(LINKS - 1, k + 1), i0 = (s * LINKS + a) * 3, i1 = (s * LINKS + b) * 3, o = B['drape' + k + (s ? 'R' : 'L')] * 12;
    let ux = p[i0] - p[i1], uy = p[i0 + 1] - p[i1 + 1], uz = p[i0 + 2] - p[i1 + 2]; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    let x = m[cb], y = m[cb + 4], z = m[cb + 8]; const L = k * 3, Q = (LINKS + k) * 3;
    if (!D.loose) { const cx = p[L] - p[Q], cy = p[L + 1] - p[Q + 1], cz = p[L + 2] - p[Q + 2], c = Math.hypot(cx, cy, cz) || 1; x += 2 * cx / c; y += 2 * cy / c; z += 2 * cz / c; }
    else { const t = sin(S.t * 3.1 - k * 0.8 + s * 2) * 0.35 * k / LINKS * min(1, sp / 6); x += bx * t; y += by * t; z += bz * t; } // a scarf turns about itself a little
    const e = x * ux + y * uy + z * uz; x -= ux * e; y -= uy * e; z -= uz * e; const c = Math.hypot(x, y, z) || 1; x /= c; y /= c; z /= c;
    const zx = y * uz - z * uy, zy = z * ux - x * uz, zz = x * uy - y * ux, X0 = (s ? -1 : 1) * wide(k), Y0 = D.y - k * D.link, Z0 = D.z;
    m[o] = x; m[o + 1] = ux; m[o + 2] = zx; m[o + 3] = p[i] - (x * X0 + ux * Y0 + zx * Z0);
    m[o + 4] = y; m[o + 5] = uy; m[o + 6] = zy; m[o + 7] = p[i + 1] - (y * X0 + uy * Y0 + zy * Z0);
    m[o + 8] = z; m[o + 9] = uz; m[o + 10] = zz; m[o + 11] = p[i + 2] - (z * X0 + uz * Y0 + zz * Z0);
  }
};
const BACKS = [[B.chest * 12, 1.10, 1.44, 0.165], [B.hips * 12, 0.74, 1.10, 0.185]]; // bone, from, to, how far behind the middle
function push(p, v, i, x, y, z, h) { p[i] += x; p[i + 1] += y; p[i + 2] += z; const k = 0.6 / h; v[i] += x * k; v[i + 1] += y * k; v[i + 2] += z * k; }
function tie(p, v, a, b, lo, hi, wa, wb, h) {
  const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.hypot(x, y, z) || 1e-5, t = l < lo ? lo : l > hi ? hi : l; if (t === l) return;
  const k = (l - t) / l; if (wa) push(p, v, a, x * k * wa, y * k * wa, z * k * wa, h); push(p, v, b, -x * k * wb, -y * k * wb, -z * k * wb, h);
}

// ---- point masses for falling: shoulders, hips, head, elbows, hands, knees; left before right ----------------------
const LINK = [ // a, b, shortest, longest
  [0, 1, 0.34, 0.36], [2, 3, 0.18, 0.19], [0, 2, 0.36, 0.488], [1, 3, 0.36, 0.488], [0, 3, 0.42, 0.553], [1, 2, 0.42, 0.553],
  [4, 0, 0.25, 0.30], [4, 1, 0.25, 0.30], [4, 2, 0.52, 0.76], [4, 3, 0.52, 0.76],
  [0, 5, 0.285, 0.285], [1, 6, 0.285, 0.285], [5, 7, 0.262, 0.262], [6, 8, 0.262, 0.262], [0, 7, 0.17, 0.54], [1, 8, 0.17, 0.54],
  [2, 9, 0.418, 0.418], [3, 10, 0.418, 0.418], [9, 10, 0.17, 0.70], [0, 9, 0.26, 0.88], [1, 10, 0.26, 0.88], [7, 2, 0.17, 2], [8, 3, 0.17, 2], [7, 8, 0.12, 2], [5, 2, 0.20, 2], [6, 3, 0.20, 2],
];
const FAT = [0.13, 0.13, 0.13, 0.13, 0.15, 0.07, 0.07, 0.055, 0.055, 0.09, 0.09];
// A loose crouch, in board space, that tired muscles keep pulling toward.
const SLUMP = [[0.17, 1.14, 0.12], [-0.17, 1.14, 0.12], [0.09, 0.74, -0.12], [-0.09, 0.74, -0.12], [0, 1.36, 0.20], [0.40, 1.08, 0.12], [-0.40, 1.08, 0.12], [0.56, 1.20, 0.30], [-0.56, 1.20, 0.30], [0.20, 0.50, 0.20], [-0.20, 0.50, 0.20]];
const TONE = [34, 34, 40, 40, 26, 9, 9, 5, 5, 46, 46];
function swing(D, R, h, pins, env) {
  const { p, v } = D, n = p.length, old = p.map((q) => q.slice());
  for (let i = 0; i < n; i++) {
    const g = add(R.pos, qrot(R.q, SLUMP[i])), t = TONE[i], drag = exp(-(i < 5 ? 2.2 : 0.9) * h);
    for (let a = 0; a < 3; a++) { v[i][a] += (t * (g[a] - p[i][a]) - (a === 1 ? 9.8 : 0)) * h; v[i][a] = R.vel[a] + (v[i][a] - R.vel[a]) * drag; p[i][a] += v[i][a] * h; }
  }
  const pull = (a, b, lo, hi, wa, wb) => { const d = sub(b, a), l = len(d) || 1e-5, t = clamp(l, lo, hi); if (t === l) return; const k = (l - t) / l / (wa + wb); for (let c = 0; c < 3; c++) { a[c] += d[c] * k * wa; b[c] -= d[c] * k * wb; } };
  for (let it = 0; it < 7; it++) {
    for (const [a, b, lo, hi] of LINK) pull(p[a], p[b], lo, hi, a < 4 ? 0.5 : 1, b < 4 ? 0.5 : 1);
    for (let i = 0; i < 2; i++) { pull(p[9 + i], pins[i], 0.396, 0.396, 1, 0); pull(p[2 + i], pins[i], 0.30, 0.80, 1, 0); } // shins and legs, from the bindings
    if (env.heightAt) for (let i = 0; i < n; i++) { const y = env.heightAt(p[i][0], p[i][2]) + FAT[i]; if (p[i][1] < y) { p[i][1] = y; for (const a of [0, 2]) p[i][a] = lerp(p[i][a], old[i][a] + R.vel[a] * h * 0.4, 0.10); } }
  }
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) v[i][a] = clamp((p[i][a] - old[i][a]) / h, -45, 45);
}

// ---- helpers --------------------------------------------------------------------------------------------
export const mul4 = (q, s) => [q[0] * s, q[1] * s, q[2] * s, q[3] * s];
export const clampLen = (v, m) => { const l = len(v); return l > m ? mul(v, m / l) : v; };
const fract = (x) => x - Math.floor(x);
export const bumpAt = (x, c, r) => { const t = (x - c) / r; return t * t >= 1 ? 0 : (1 - t * t) ** 2; };
// Grip points near the tips move with the flex.
const flexed = (p, o) => { const t = max(0, (abs(p[0]) - 0.35) / (BOARD.half - 0.35)); return [p[0], p[1] + t * t * (p[0] > 0 ? o[C.fn] : o[C.ft]), p[2]]; };
// Shrink a rotation to at most `a` radians.
export function limit(q, a) { if (q[3] < 0) q = mul4(q, -1); const t = 2 * Math.acos(min(q[3], 1)); return t <= a ? q : qslerp(qid(), q, a / t); }

// Two-bone IK from S to W. The last few centimetres of reach are eased so the joint never snaps straight.
export function twoBone(l, a, b, pole) {
  let d = sub(l.W, l.S), L = len(d) || 1e-5; const u = mul(d, 1 / L), full = a + b, soft = full * 0.03;
  if (L > full - soft) L = full - soft + soft * (1 - exp(-(L - full + soft) / soft)) * 0.98;
  L = max(L, abs(a - b) + 0.05);
  l.W = mad(l.S, u, L);
  const x = (a * a - b * b + L * L) / (2 * L), h = sqrt(max(a * a - x * x, 1e-6));
  l.pole = norm(reject(pole, u));
  l.E = mad(mad(l.S, u, x), l.pole, h);
}
// Split the hand's turn into twist along the forearm (spread up the sleeve) and wrist bend, inside human limits.
function wristLimit(qf, qh, L) {
  let r = qmul(qconj(qf), qh); if (r[3] < 0) r = mul4(r, -1);
  const ax = L.foreDir, t = r[0] * ax[0] + r[1] * ax[1] + r[2] * ax[2];
  let tw = qnorm([ax[0] * t, ax[1] * t, ax[2] * t, r[3] || 1e-6]);
  const swing = limit(qmul(r, qconj(tw)), 1.15);
  const ang = clamp(2 * atan2(t, r[3]), -1.65, 1.65); tw = qaxis(ax, ang);
  return { q: qmul(qf, qmul(swing, tw)), twist: ang };
}
