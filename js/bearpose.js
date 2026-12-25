// How a bear stands, walks and gets up on its hind legs. No graphics in here: bears.js says where the animal is and what it is
// about, this works out the bones, and bear.js puts the body on them.
//
// The spine is five links, each with a pitch of its own measured against the world, so a head can stay level while the back
// heaves. Every way of holding itself (standing, sitting, up on two legs, asleep) is a row of numbers, and the animal is always
// on its way from where it is to the row it wants, on springs: there are no cuts because there is nothing to cut between.
// Paws are put down on the snow and stay there until it is their turn to move. The legs are bent to reach them.
//
// The body faces -z when its yaw is 0, as the riders do. In the tables, f is metres forward and x metres to the right.
import { clamp, sat, lerp, smooth, TAU } from './math.js';

const { sin, cos, sqrt, min, max, abs, atan2, exp } = Math;
const len = (x, y, z = 0) => sqrt(x * x + y * y + z * z); // Math.hypot is slow and leaves garbage

// Where the joints are in the body as it is modelled: [x, y, f], on all fours, for a bear of size 1 (1.1 m at the shoulder).
export const JOINT = {
  hips: [0, 0.80, -0.52], loin: [0, 0.86, -0.22], chest: [0, 0.84, 0.16], neck: [0, 0.88, 0.50], head: [0, 0.85, 0.82],
  jaw: [0, 0.785, 0.90], ear: [0.112, 0.965, 0.865],
  shoulder: [0.19, 0.74, 0.36], elbow: [0.225, 0.46, 0.225], wrist: [0.215, 0.115, 0.34],
  hip: [0.165, 0.70, -0.50], knee: [0.21, 0.43, -0.365], ankle: [0.195, 0.115, -0.60],
};
export const BONES = ['hips', 'loin', 'chest', 'neck', 'head', 'jaw', 'earL', 'earR',
  'armFL', 'foreFL', 'pawFL', 'armFR', 'foreFR', 'pawFR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
export const NB = BONES.length;
export const TOE = { front: 0.17, hind: 0.21 }; // from the ankle's shadow on the ground to the ball of the foot, which it rolls over

// --- Ways to hold itself -------------------------------------------------------------------------------------------------------
// h height of the hips, p0..p4 pitch of hips, loin, chest, neck and head (up is positive), roll, lat how far it is curled to the right,
// jaw, held: the front paws are carried and not stood on, at hx, hy, hf from the middle of the chest; hindf, hindx and hindp move the
// hind feet forward and apart and turn their soles up; frontf moves the front feet; ear back.
const KEYS = ['h', 'p0', 'p1', 'p2', 'p3', 'p4', 'roll', 'lat', 'jaw', 'held', 'hx', 'hy', 'hf', 'hindf', 'hindx', 'hindp', 'frontf', 'ear'];
const K = Object.fromEntries(KEYS.map((k, i) => [k, i])), NK = KEYS.length;
const row = (o) => Float32Array.from(KEYS, (k) => o[k] ?? ({ h: 0.80, hx: 0.20, hy: -0.46, hf: 0.26 })[k] ?? 0);
export const POSES = {
  stand: row({ p3: 0.02, p4: -0.16 }),
  watch: row({ h: 0.81, p2: 0.05, p3: 0.55, p4: -0.02 }),
  walk: row({ h: 0.775, p3: -0.16, p4: -0.20 }),
  run: row({ h: 0.72, p2: -0.02, p3: 0.06, p4: -0.04, jaw: 0.10, ear: 0.7 }),
  sniff: row({ h: 0.78, p1: -0.05, p2: -0.22, p3: -1.02, p4: -1.02 }),
  dig: row({ h: 0.80, p1: -0.08, p2: -0.30, p3: -0.90, p4: -0.95, frontf: 0.04 }),
  rear: row({ h: 0.72, p0: 1.16, p1: 1.28, p2: 1.36, p3: 1.02, p4: 0.02, held: 1, hx: 0.25, hy: -0.46, hf: 0.02, hindf: 0.03, hindx: 0.05 }),
  roar: row({ h: 0.74, p0: 1.12, p1: 1.24, p2: 1.32, p3: 0.90, p4: 0.24, jaw: 0.62, held: 1, hx: 0.40, hy: -0.34, hf: 0.34, hindf: 0.03, hindx: 0.07, ear: 1 }),
  bawl: row({ h: 0.76, p2: 0.05, p3: 0.32, p4: 0.16, jaw: 0.60, frontf: 0.05, ear: 1 }), // the same on all fours
  sit: row({ h: 0.27, p0: 0.98, p1: 1.10, p2: 1.10, p3: 0.62, p4: -0.06, held: 1, hx: 0.17, hy: -0.44, hf: 0.00, hindf: 0.74, hindx: 0.13, hindp: 1.0 }),
  sleep: row({ h: 0.31, p0: 0.02, p2: -0.04, p3: -0.36, p4: -0.30, roll: 0.10, lat: 1.0, hindf: 0.42, hindx: 0.03, frontf: 0.02, ear: 0.4 }),
  scratch: row({ h: 0.72, p0: 1.36, p1: 1.46, p2: 1.50, p3: 1.22, p4: 0.42, jaw: 0.14, held: 1, hx: 0.24, hy: -0.36, hf: 0.10, hindf: 0.12, hindx: 0.08 }),
  tumble: row({ h: 0.30, p0: 1.25, p1: 1.42, p2: 1.55, p3: 1.35, p4: 0.9, jaw: 0.3, held: 1, hx: 0.26, hy: -0.30, hf: 0.30, hindf: 0.66, hindx: 0.10, hindp: 1.2 }),
};
const CURL = [0, 0.30, 0.85, 1.45, 2.05]; // how much of `lat` has built up by each link
const LOOK = [0, 0, 0.10, 0.52, 1];       // the same for turning the head to look

// Which foot comes down when, as a part of the cycle: front left, front right, hind left, hind right. A walk is one foot after the
// other, always three on the ground; a gallop lands the hind pair, throws the body forward over the front pair, and flies.
const WALK = [0.25, 0.75, 0, 0.5], GALLOP = [0.46, 0.60, 0, 0.12];
const HOLD = { walk: 0.66, gallop: 0.27 }; // the part of the cycle a foot is on the ground

const d3 = (a, b) => len(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const LEGS = [0, 1, 2, 3].map((i) => {
  const front = i < 2, s = i & 1 ? 1 : -1, k = ([x, y, f]) => [x * s, y, -f];
  const A = k(front ? JOINT.shoulder : JOINT.hip), B = k(front ? JOINT.elbow : JOINT.knee), C = k(front ? JOINT.wrist : JOINT.ankle);
  return { front, s, A, B, C, l1: d3(A, B), l2: d3(B, C), root: front ? 2 : 0, bone: 8 + i * 3, toe: front ? TOE.front : TOE.hind, high: C[1], basis: new Float64Array(18) };
});

// Rows of the frame (along, side, across) that a limb of two bones spans: along the bone, and the way it is bent.
function limbBasis(ax, ay, az, bx, by, bz, wx, wy, wz, out, o) {
  let dx = bx - ax, dy = by - ay, dz = bz - az, l = 1 / (len(dx, dy, dz) || 1); dx *= l; dy *= l; dz *= l;
  let nx = dy * wz - dz * wy, ny = dz * wx - dx * wz, nz = dx * wy - dy * wx; l = 1 / (len(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
  out[o] = dx; out[o + 1] = dy; out[o + 2] = dz; out[o + 3] = nx; out[o + 4] = ny; out[o + 5] = nz;
  out[o + 6] = dy * nz - dz * ny; out[o + 7] = dz * nx - dx * nz; out[o + 8] = dx * ny - dy * nx;
}
for (const L of LEGS) { // which way the joint sticks out of the straight line, as modelled
  const { A, B, C } = L, ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], k = ((B[0] - A[0]) * ux + (B[1] - A[1]) * uy + (B[2] - A[2]) * uz) / (ux * ux + uy * uy + uz * uz);
  const w = [B[0] - A[0] - ux * k, B[1] - A[1] - uy * k, B[2] - A[2] - uz * k];
  limbBasis(...A, ...B, ...w, L.basis, 0); limbBasis(...B, ...C, ...w, L.basis, 9);
}
const bindOf = (name) => { const [x, y, f] = JOINT[name]; return [x, y, -f]; };
const SPINE = ['hips', 'loin', 'chest', 'neck', 'head'].map(bindOf), JAW = bindOf('jaw'), EAR = bindOf('ear'), NOSE = [0, 0.80, -1.22];

// Scratch space, so that nothing is made per frame.
const cur = new Float64Array(9), M = new Float64Array(9), G = { held: 0, hold: 0, T: 0, run: 0, ph: 0, sp: 0, cut: false };

export class BearPose {
  // size: 1 is a big one. head: how large it is for the body, which is most of what makes a cub a cub.
  constructor({ size = 1, head = 1, seed = 0 } = {}) {
    this.size = size; this.headSize = head; this.seed = seed;
    this.m = new Float32Array(NB * 12);         // three rows per bone, from the modelled body to metres from `origin`
    this.origin = new Float64Array(3);
    this.x = Float32Array.from(POSES.stand); this.v = new Float32Array(NK); this.want = POSES.stand; this.mix = new Float32Array(NK);
    this.S = new Float64Array(5 * 9); this.P = new Float64Array(5 * 3); // the spine's rotations and places
    this.feet = LEGS.map(() => ({ x: 0, z: 0, yaw: 0, y: 0, lx: 0, lz: 0, lyaw: 0, s: 1, dur: 0.3, wx: 0, wy: 0, wz: 0, up: 0, down: true, due: false, gy: 0, nx: 0, nz: 0, atx: NaN, atz: NaN }));
    this.mouth = [0, 0, 0]; this.at = [0, 0, 0]; this.slide = [0, 0]; this.fell = [0, 0, 0, 0]; // where the nose is; which feet came down in this step, and how hard
    this.lookYaw = 0; this.lookPitch = 0; this.phase = 0; this.breath = seed * 2.1; this.puff = 0; this.t = seed * 7.7; this.lean = 0; this.fresh = true;
  }
  reset() { this.fresh = true; }

  // A: { x, z, yaw, speed, turn (rad/s), pose, freq, look: [yaw from the body, pitch, how much], shake, scrape, rub }. dt in seconds.
  // ground(x, z) is the height of the snow. Never keeps A.
  solve(A, dt, ground) {
    const { size: z0, x, v } = this, cut = this.fresh; this.t += dt; this.fell.fill(0);
    this.want = POSES[A.pose] || POSES.stand;
    // Moving takes over from standing as it gets going, whatever it was told to look like.
    const sp = A.speed / sqrt(z0), run = smooth(2.4, 5.2, sp), going = sat(sp / 0.7) * (1 - this.want[K.held]);
    this.run = run;
    const w = TAU * (A.freq || 0.9) / sqrt(z0);
    for (let i = 0; i < NK; i++) {
      let to = this.want[i];
      if (going > 0 && i !== K.jaw) to = lerp(to, lerp(POSES.walk[i], POSES.run[i], run), i === K.p3 || i === K.p4 ? going * lerp(0.75, 1, run) : going);
      if (cut) { x[i] = to; v[i] = 0; continue; }
      const f = i === K.jaw || i === K.ear ? w * 2.2 : w, e = exp(-f * dt), d = x[i] - to, q = (v[i] + f * d) * dt; // critically damped, exact at any frame rate
      x[i] = to + (d + q) * e; v[i] = (v[i] - f * q) * e;
    }
    const held = sat(x[K.held]), four = 1 - held, yaw = A.yaw, sy = sin(yaw), cy = cos(yaw); // forward is (sy, -cy), right is (cy, sy)

    // The stride: longer and quicker with speed.
    const rate = sp < 0.05 ? 0 : lerp(clamp(0.45 + sp * 0.42, 0.5, 1.5), 1.45 + sp * 0.082, run) / sqrt(z0);
    this.phase = (this.phase + rate * dt) % 1;
    const ph = this.phase, hold = lerp(HOLD.walk, HOLD.gallop, run), T = rate ? 1 / rate : 1;
    const gather = run * cos(TAU * (ph - 0.94)), rock = run * cos(TAU * (ph - 0.18)), hop = run * cos(TAU * (ph - 0.90)); // back arched with the hind feet swinging under it; nose up; off the ground
    this.gather = gather;

    // The ground under the hips and the chest gives the slope the body lies along.
    const hx0 = A.x - sy * 0.5 * z0, hz0 = A.z + cy * 0.5 * z0, gh = ground(hx0, hz0), gc = ground(A.x + sy * 0.3 * z0, A.z - cy * 0.3 * z0);
    const slope = atan2(gc - gh, 0.8 * z0), side = ground(A.x + cy * 0.3 * z0, A.z + sy * 0.3 * z0) - ground(A.x - cy * 0.3 * z0, A.z - sy * 0.3 * z0);
    if (cut) { this.lie = slope; this.tilt = 0; this.lean = 0; this.lookYaw = 0; this.lookPitch = 0; }
    const ease = 1 - exp(-10 * dt); this.lie += (slope - this.lie) * ease;
    this.tilt += (atan2(side, 0.6 * z0) * 0.55 - this.tilt) * ease;
    this.lean += (clamp(A.turn || 0, -2, 2) * sat(sp / 6) * 0.10 - this.lean) * ease;
    this.breath += dt * TAU * lerp(0.28, 1.5, this.puff) * (A.pose === 'sleep' ? 0.6 : 1); this.puff = max(0, this.puff - dt * 0.07); if (sp > 6) this.puff = min(1, this.puff + dt * 0.25);
    const air = sin(this.breath), step2 = going * (1 - run) * sin(TAU * 2 * ph), sway = going * (1 - run) * sin(TAU * (ph + 0.1));

    const O = this.origin, oy = gh; O[0] = A.x; O[1] = oy; O[2] = A.z;
    const L = A.look, lw = L ? L[2] : 0, le = 1 - exp(-(5 + 3 * lw) * dt);
    this.lookYaw += ((L ? clamp(L[0], -1.45, 1.45) * lw : 0) - this.lookYaw) * (cut ? 1 : le); this.lookPitch += ((L ? clamp(L[1], -0.7, 0.6) * lw : 0) - this.lookPitch) * (cut ? 1 : le);

    // --- the spine, from the hips forward
    const { S, P } = this, rub = A.rub || 0, rs = sin(this.t * 5.2) * rub, shake = A.shake ? sin(this.t * 41) * 0.07 * A.shake : 0;
    const drop = four * max(0, x[K.h] - 0.5), flat = four * sat((x[K.h] - 0.25) / 0.2);
    for (let i = 0; i < 5; i++) {
      const o = i * 9, neck = i > 2;
      let pit = x[K.p0 + i] + this.lie * four * (neck ? (i === 4 ? 0.35 : 0.65) : 1);
      pit += neck ? gather * (i === 3 ? 0.10 : 0.03) + rock * 0.03 : rock * 0.085 + gather * (0.24 - 0.23 * i);
      pit += neck ? step2 * (i === 3 ? 0.035 : 0.02) + air * (0.010 + 0.02 * this.puff) : air * 0.006 * i;
      if (i === 4) pit += this.lookPitch - (L ? L[2] : 0) * 0.35 * x[K.p4] * four; else if (i === 3) pit += this.lookPitch * 0.3;
      if (i === 4) pit += rs * 0.10;
      const rol = (x[K.roll] + this.tilt * flat + this.lean) * (neck ? 0.45 : 1) + sway * (i === 0 ? 0.045 : i === 2 ? -0.045 : 0) + rs * 0.05 + shake * (i === 4 ? 1.4 : 0.3);
      const ya = yaw + x[K.lat] * CURL[i] + (A.turn || 0) * 0.10 * four * CURL[i] + this.lookYaw * LOOK[i] + sway * (i === 0 ? -0.05 : i === 2 ? 0.04 : 0) + shake * (i === 4 ? 1 : 0.2);
      const ca = cos(ya), sa = sin(ya), cp = cos(pit), sip = sin(pit), cr = cos(rol), sr = sin(rol);
      // Columns: right, up, back.  yaw * pitch * roll (roll is to the right).
      const rx = ca, rz = sa, ux = -sa * sip, uy = cp, uz = ca * sip;
      S[o] = rx * cr - ux * sr; S[o + 3] = -uy * sr; S[o + 6] = rz * cr - uz * sr;
      S[o + 1] = ux * cr + rx * sr; S[o + 4] = uy * cr; S[o + 7] = uz * cr + rz * sr;
      S[o + 2] = -sa * cp; S[o + 5] = -sip; S[o + 8] = ca * cp;
    }
    const lift = (step2 * 0.012 + hop * 0.055 + air * 0.004 + abs(sin(this.t * 2.6)) * 0.10 * rub - 0.02 * drop) * z0;
    P[0] = -sy * 0.52 * z0 + cy * rs * 0.06; P[1] = x[K.h] * z0 + lift; P[2] = cy * 0.52 * z0 + sy * rs * 0.06;
    for (let i = 1; i < 5; i++) {
      const o = (i - 1) * 9, a = SPINE[i - 1], b = SPINE[i], dy = (b[1] - a[1]) * z0, dz = (b[2] - a[2]) * z0;
      P[i * 3] = P[i * 3 - 3] + S[o + 1] * dy + S[o + 2] * dz; P[i * 3 + 1] = P[i * 3 - 2] + S[o + 4] * dy + S[o + 5] * dz; P[i * 3 + 2] = P[i * 3 - 1] + S[o + 7] * dy + S[o + 8] * dz;
    }
    // A curled or lowered body must not sink its chin into the hill.
    const hp = P[13], floor = ground(O[0] + P[12], O[2] + P[14]) - oy + 0.17 * z0; if (hp < floor) { P[13] = floor; P[10] = max(P[10], lerp(P[10], floor + 0.05, 0.5)); }
    for (let i = 0; i < 5; i++) this.put(i, S, i * 9, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], SPINE[i], 1, i === 4 ? z0 * this.headSize : z0);
    this.face(x, z0 * this.headSize);

    // --- the legs
    G.held = held; G.hold = hold; G.T = T; G.run = run; G.ph = ph; G.sp = sp; G.cut = cut;
    for (let i = 0; i < 4; i++) this.leg(i, A, dt, ground, G);
    this.fresh = false;
  }

  // Jaw, ears, and where the breath comes out.
  face(x, s) {
    const { at, mouth: n, origin: O } = this, back = x[K.ear], flick = max(0, sin(this.t * 0.9 + this.seed) - 0.965) * 14 * sin(this.t * 30);
    this.hinge(-max(0, x[K.jaw]), 0, 0); this.onHead(JAW, 1, s); this.put(5, M, 0, at[0], at[1], at[2], JAW, 1, s);
    for (let e = 0; e < 2; e++) {
      const k = e ? 1 : -1;
      this.hinge(back * 0.55, k * -0.25 * back, k * (0.35 * back + (e ? flick : -flick) * 0.4)); this.onHead(EAR, k, s); this.put(6 + e, M, 0, at[0], at[1], at[2], EAR, k, s);
    }
    this.onHead(NOSE, 1, s); n[0] = O[0] + at[0]; n[1] = O[1] + at[1]; n[2] = O[2] + at[2];
  }
  // Where a modelled point of the head is now. k mirrors it.
  onHead(b, k, s) {
    const { S, P, at } = this, H = SPINE[4], x = (b[0] * k - H[0]) * s, y = (b[1] - H[1]) * s, z = (b[2] - H[2]) * s;
    for (let r = 0; r < 3; r++) at[r] = P[12 + r] + S[36 + r * 3] * x + S[37 + r * 3] * y + S[38 + r * 3] * z;
  }
  // The head's own turn followed by one about x, z and y.
  hinge(a, b, c) {
    const { S } = this, ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cc = cos(c), sc = sin(c);
    for (let k = 0; k < 9; k += 3) {
      const u = S[36 + k], v = S[37 + k], w = S[38 + k];
      M[k] = u * cb * cc + v * (ca * sb * cc + sa * sc) + w * (sa * sb * cc - ca * sc); M[k + 1] = -u * sb + v * ca * cb + w * sa * cb; M[k + 2] = u * cb * sc + v * (ca * sb * sc - sa * cc) + w * (sa * sb * sc + ca * cc);
    }
  }

  // One bone's rows: turned by R, scaled by s, with the modelled joint b (mirrored by k) landing on (px, py, pz).
  put(bone, R, o, px, py, pz, b, side, s) {
    const { m } = this, k = bone * 12;
    for (let r = 0; r < 3; r++) {
      const a = R[o + r * 3] * s, c = R[o + r * 3 + 1] * s, d = R[o + r * 3 + 2] * s, p = r === 0 ? px : r === 1 ? py : pz;
      m[k + r * 4] = a; m[k + r * 4 + 1] = c; m[k + r * 4 + 2] = d; m[k + r * 4 + 3] = p - a * b[0] * side - c * b[1] - d * b[2];
    }
  }

  leg(i, A, dt, ground, g) {
    const L = LEGS[i], F = this.feet[i], { x, S, P, size: s, origin: O } = this, { front } = L, yaw = A.yaw + (front ? x[K.lat] * 0.75 : x[K.lat] * 0.1), sy = sin(yaw), cy = cos(yaw);
    const ro = L.root * 9, rp = L.root * 3, B = SPINE[L.root];
    // The top of the leg rides on the body; a shoulder blade slides as the leg goes to and fro.
    const reach = front ? this.slide[i] : 0, lx = L.A[0] * s, ly = (L.A[1] - B[1] + reach * 0.35) * s, lz = (L.A[2] - B[2]) * s;
    const ax = P[rp] + S[ro] * lx + S[ro + 1] * ly + S[ro + 2] * lz, ay = P[rp + 1] + S[ro + 3] * lx + S[ro + 4] * ly + S[ro + 5] * lz, az = P[rp + 2] + S[ro + 6] * lx + S[ro + 7] * ly + S[ro + 8] * lz;

    // Where this foot would like to be: under its joint as the body stands now.
    const f = ((front ? x[K.frontf] : x[K.hindf]) + (A.scrape && front && (this.t * 1.1 + (i & 1) * 0.5) % 1 < 0.5 ? 0.20 * A.scrape : 0)) * s, apart = front ? 0 : x[K.hindx] * L.s * s;
    const homeX = O[0] + ax + sy * (f + (L.A[2] - L.C[2]) * s) + cy * (apart + (L.C[0] - L.A[0]) * s), homeZ = O[2] + az - cy * (f + (L.A[2] - L.C[2]) * s) + sy * (apart + (L.C[0] - L.A[0]) * s);
    const carried = front ? g.held : 0, toeIn = front ? -0.10 * L.s : 0.10 * L.s, vx = sy * A.speed, vz = -cy * A.speed;
    if (g.cut) { F.x = homeX; F.z = homeZ; F.yaw = yaw + toeIn; F.s = 1; F.down = true; }

    // On the ground it stays where it was put. It is picked up when the gait says so, or, standing about, when it has been left behind.
    const at = (g.ph - lerp(WALK[i], GALLOP[i], g.run) + 1) % 1, moving = g.sp > 0.25;
    if (F.down) {
      const ex = F.x - homeX, ez = F.z - homeZ, err = len(ex, ez) / s, turned = abs(((F.yaw - toeIn - yaw + Math.PI * 3) % TAU) - Math.PI);
      let go = moving ? at > g.hold : false;
      if (!go && (err > (moving ? 0.55 : 0.13) || turned > (moving ? 0.9 : 0.35)) && carried < 0.5) go = moving || !this.busy(i);
      if (go || carried > 0.5) { F.down = false; F.s = 0; F.lx = F.x; F.lz = F.z; F.lyaw = F.yaw; F.dur = moving ? max(0.06, (1 - max(at, g.hold)) * g.T) : 0.34 * sqrt(s); F.high = moving ? lerp(0.10, 0.20, g.run) : clamp(err * 0.4, 0.05, 0.12); }
    }
    let tuck = 0;
    if (!F.down) {
      if (carried < 0.5 || F.s < 1) F.s = min(1, F.s + dt / F.dur);
      // Aim for the middle of the stretch it will stand through.
      const k = moving ? g.hold * g.T * 0.5 : 0, e = smooth(0, 1, F.s), tx = homeX + vx * k, tz = homeZ + vz * k;
      F.x = lerp(F.lx, tx, e); F.z = lerp(F.lz, tz, e);
      F.yaw = F.lyaw + (((yaw + toeIn - F.lyaw + Math.PI * 3) % TAU) - Math.PI) * e;
      tuck = sin(Math.PI * F.s);
      if (F.s >= 1 && carried < 0.5) { F.down = true; this.fell[i] = 0.25 + 0.75 * g.run; }
    }

    // The paw: flat on the snow, rolling over its toes as the leg trails, toes hanging as it swings.
    if (F.atx !== F.x || F.atz !== F.z) { // a foot that stays put stands on the same snow
      const e = 0.12; F.atx = F.x; F.atz = F.z; F.gy = ground(F.x, F.z);
      F.nx = (ground(F.x - e, F.z) - ground(F.x + e, F.z)) / (2 * e); F.nz = (ground(F.x, F.z - e) - ground(F.x, F.z + e)) / (2 * e);
    }
    const gy = F.gy - O[1], { nx, nz } = F;
    let fwx = sin(F.yaw), fwz = -cos(F.yaw), fwy = -(nx * fwx + nz * fwz) , l = 1 / len(fwx, fwy, fwz); // along the ground
    fwx *= l; fwy *= l; fwz *= l; l = 1 / len(nx, 1, nz); let ux = nx * l, uy = l, uz = nz * l;
    const high = L.high * s, toe = L.toe * s, sink = 0.035 * s, up = F.down ? 0 : tuck * (F.high || 0.1) * s;
    let bx = F.x - O[0], by = gy - sink + up, bz = F.z - O[2], q = F.down ? 0 : tuck * (front ? 0.95 : 0.7) * (F.s < 0.6 ? 1 : 0.5), wx = 0, wy = 0, wz = 0, most = (L.l1 + L.l2) * s * 0.985;
    q -= front ? 0 : x[K.hindp];
    for (let n = 0; ; n++) { // heel up until the leg can reach
      const c = cos(q), si = sin(q), px = fwx * c - ux * si, py = fwy * c - uy * si, pz = fwz * c - uz * si, vx2 = ux * c + fwx * si, vy2 = uy * c + fwy * si, vz2 = uz * c + fwz * si;
      wx = bx + (q > 0 ? (fwx - px) * toe : 0) + vx2 * high; wy = by + (q > 0 ? (fwy - py) * toe : 0) + vy2 * high; wz = bz + (q > 0 ? (fwz - pz) * toe : 0) + vz2 * high;
      if (n >= 5 || !F.down || q > 1.1 || len(wx - ax, wy - ay, wz - az) < most) { fwx = px; fwy = py; fwz = pz; ux = vx2; uy = vy2; uz = vz2; break; }
      q += 0.22;
    }

    // Carried in front of the chest instead, when it is up on its hind legs.
    if (carried > 0.001) {
      const wob = sin(this.t * 2.3 + i * 2.6 + this.seed) * 0.03, cx = x[K.hx] * L.s * s, cyy = (x[K.hy] + wob) * s, cz = -(x[K.hf] + wob) * s;
      const tx = P[6] + S[18] * cx + S[19] * cyy + S[20] * cz, ty = P[7] + S[21] * cx + S[22] * cyy + S[23] * cz, tz = P[8] + S[24] * cx + S[25] * cyy + S[26] * cz, k = smooth(0.05, 0.75, carried);
      wx = lerp(wx, tx, k); wy = lerp(wy, ty, k); wz = lerp(wz, tz, k);
      // It hangs from the wrist: palm toward the ground in front, claws down.
      fwx = lerp(fwx, sy * 0.75, k); fwy = lerp(fwy, -0.62, k); fwz = lerp(fwz, -cy * 0.75, k); ux = lerp(ux, sy * 0.62, k); uy = lerp(uy, 0.75, k); uz = lerp(uz, -cy * 0.62, k);
    }

    // Two bones from the joint to the wrist. Elbows point back, knees forward, both as the body lies.
    let dx = wx - ax, dy = wy - ay, dz = wz - az, D = len(dx, dy, dz) || 1e-6; const l1 = L.l1 * s, l2 = L.l2 * s;
    if (D > most) { const k = most / D; wx = ax + dx * k; wy = ay + dy * k; wz = az + dz * k; dx *= k; dy *= k; dz *= k; D = most; }
    dx /= D; dy /= D; dz /= D;
    const bk = front ? 1 : -1, out = (front ? 0.22 + 0.45 * carried : 0.25 + 0.8 * x[K.hindx] ) * L.s, dn = front ? -0.15 : 0.15 + 0.5 * x[K.lat];
    let jx = S[ro + 2] * bk + S[ro] * out + S[ro + 1] * dn, jy = S[ro + 5] * bk + S[ro + 3] * out + S[ro + 4] * dn, jz = S[ro + 8] * bk + S[ro + 6] * out + S[ro + 7] * dn;
    const dt2 = jx * dx + jy * dy + jz * dz; jx -= dx * dt2; jy -= dy * dt2; jz -= dz * dt2; const jl = 1 / (len(jx, jy, jz) || 1); jx *= jl; jy *= jl; jz *= jl;
    const a = clamp((l1 * l1 - l2 * l2 + D * D) / (2 * D), -l1, l1), h = sqrt(max(0, l1 * l1 - a * a)), kx = ax + dx * a + jx * h, ky = ay + dy * a + jy * h, kz = az + dz * a + jz * h;
    this.bone(L.bone, L.basis, 0, ax, ay, az, kx, ky, kz, jx, jy, jz, L.A, s); this.bone(L.bone + 1, L.basis, 9, kx, ky, kz, wx, wy, wz, jx, jy, jz, L.B, s);
    // The paw's own frame, squared up.
    l = 1 / (len(fwx, fwy, fwz) || 1); fwx *= l; fwy *= l; fwz *= l; const un = ux * fwx + uy * fwy + uz * fwz; ux -= fwx * un; uy -= fwy * un; uz -= fwz * un; l = 1 / (len(ux, uy, uz) || 1); ux *= l; uy *= l; uz *= l;
    M[0] = fwy * uz - fwz * uy; M[3] = fwz * ux - fwx * uz; M[6] = fwx * uy - fwy * ux; M[1] = ux; M[4] = uy; M[7] = uz; M[2] = -fwx; M[5] = -fwy; M[8] = -fwz;
    this.put(L.bone + 2, M, 0, wx, wy, wz, L.C, 1, s);
    F.wx = O[0] + wx; F.wy = O[1] + wy; F.wz = O[2] + wz; F.up = up;
    if (front) this.slide[i] = clamp(((wx - ax) * sy - (wz - az) * cy) / s, -0.3, 0.3) * -0.3 * (1 - carried);
  }
  // Standing about, it lifts one foot at a time.
  busy(i) { for (let k = 0; k < 4; k++) if (k !== i && !this.feet[k].down && (k < 2) === (i < 2)) return true; return false; }

  bone(b, basis, o, ax, ay, az, bx, by, bz, wx, wy, wz, joint, s) {
    limbBasis(ax, ay, az, bx, by, bz, wx, wy, wz, cur, 0);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[r * 3 + c] = cur[r] * basis[o + c] + cur[3 + r] * basis[o + 3 + c] + cur[6 + r] * basis[o + 6 + c];
    this.put(b, M, 0, ax, ay, az, joint, 1, s);
  }
}
