// The ride. An arcade model built from real pieces: gravity on the slope, edges that turn sideways slip into speed,
// ballistic air. Rotation in the air is not simulated as a rigid body. It is two counters, flip and spin, on a frame
// that eases from the take-off to the landing slope, so tricks are countable and landings are readable.
//
// Heading (yaw) is the direction of travel, 0 straight down the hill, + right. In switch the board faces the other way
// but the heading, and so the controls, do not change.
import {
  TAU, DEG, clamp, sat, lerp, smooth, damp, wrapPi, sign, rng, Spring,
  dot, cross, norm, reject, qid, qaxis, qmul, qconj, qnorm, qrot, qbasis,
} from './math.js';
import { Tricks } from './tricks.js';
import { Rest } from './rest.js';
import { noSlide } from './avalanche.js';
import { WallRide } from './wallride.js';
import { trunkRadius, TREE, besideNet } from './world.js';

// --- Tuning --------------------------------------------------------------------------------------
// Metres, seconds, radians, m/s unless it says otherwise.
export const RIDE = {
  gravity: 10.5,                   // a touch over real, and the same on snow and in the air so lips launch true

  // Snow
  drag: 0.0041, tuckDrag: 0.72,    // a 20 degree slope settles around 27 m/s. A tuck multiplies the drag by this
  friction: 0.045, powderFriction: 0.068,
  brake: 9.5, crawl: 6,            // held lightly it settles into a sideslip at about crawl, held firmly it stops you: see rest.js
  startRoll: 1.5, startSpeed: 7.5, startPush: 0.35, // one hard skate push out of the gate: from, to, seconds
  push: 3.2, going: 5,             // help getting going again below this speed
  boostPush: 9, boostTop: 44, boostTime: 3.5, // m/s2, m/s, seconds to burn a full meter
  spark: 0.04, relight: 0.15,      // least meter to light it on a fresh press, and with the key already down

  edgeTime: 0.13,                  // seconds for the lean to follow the stick
  turn: 36.3, turnSpeed: 16.2,     // yaw rate = turn / (turnSpeed + v): 1.5 rad/s at 8 m/s, 0.95 at 22, 0.75 at 32
  maxHeading: 80 * DEG, slowHeading: 42 * DEG, bankHeading: 16 * DEG, // across the hill at speed, when slow, out on the banks
  settle: 1.2, comeRound: 4,       // how fast a flat board drifts back to the fall line, and any board that stalls going up a bank
  grip: 4.2, edgeGrip: 10,         // sideways slip bled per second, flat and on edge
  carveKeep: 0.93,                 // share of that slip which comes back as forward speed
  lean: 0.64,                      // board angle at full edge and full speed

  // The gully: its walls bend you back before you are out of it, and what goes up over the rim comes down on the wall again
  gullyHeading: 60 * DEG,          // no further across than this in there: it is narrow, and pointing across it only costs speed
  wallTurn: 13, wallHold: 9, wallMost: 2.2, // m/s2 across the gully a wall turns you with, how firmly, and at most, rad/s
  rimHop: 0.2, rimLeast: 4,       // share of your speed that may still point outward at the rim, and the least of it, in m/s, that throws you off
  hopMost: 6,                      // m/s up from there if you do not jump
  bendMost: 1.5, turnIn: 0.9, overRim: 0.5, // rad/s that brings you back in at most, how far round you are then, and metres of daylight over the rim
  swing: 8,                        // m/s2: slow down faster than this on the way up and it was no swing, you run along under the rim instead
  topTurn: 0.7, pump: 0.35,        // turning back down a wall is this much quicker, and carving down it pulls this much harder

  // Jumping
  popMin: 3.2, popMax: 6.2, perfectPop: 1.15, chargeTime: 0.55,
  lipPop: 0.47,                    // a lip has already loaded your legs, so the pop adds less there than on open snow
  deckPush: 5, deckSpeed: 21, reach: 7, // ramps help a slow or crooked rider along, so the big one always clears
  lipReach: 4, lipTime: 0.17,      // let go this close to a lip and the pop is held for the lip itself
  earlyTime: 0.3,                  // a little too early still goes at the lip, without the bonus
  coyote: 0.13,                    // seconds after the lip when a late release still counts as perfect
  buffer: 0.3,                     // a tap this long before touching down still jumps when you do

  // Air
  sheer: 2.5,                      // metres of fall in two metres forward that make a cliff
  minAir: 0.34,                    // hops shorter than this are soaked up by the knees instead
  soak: 0.36,                      // and so is this much of the lift from a roll you did not pop off
  swallow: 0.27, swallowFrom: 22,  // lift the knees take out of a lip per m/s over this speed: fast run-ups go long, not into orbit
  freeAir: 1.25, airSteer: 0.55,   // unasked-for air shorter than this keeps steering you. Pop, or go bigger, and the stick is for tricks
  airDrag: 0.0024,
  com: 0.9,                        // centre of mass above the board
  spin: 6.4, spinGrab: 7.8, flip: 5.4, flipGrab: 6.2,
  windUp: 0.17,                    // seconds for the rotation to follow the stick
  prewind: 0.55,                   // share of full rotation you get straight away for holding a direction at the pop
  smallAir: 1.6, bigAir: 2.2,      // under the first a held rotation is made to fit the air (see fit()), over the second you are on your own
  surprise: 0.7,                   // both are this much longer in an air you did not jump or take a ramp for
  fit: 0.24, whip: 0.3,            // by turning up to this much faster or slower. whip is for flips, which need more help to get round
  tip: 0.35, twist: 0.55,          // with no room for a flip or a spin at all, the stick just tips or twists the board this far
  assistTime: 0.52,                // seconds from the ground when a rider who has let go squares up to the landing
  keyUp: 17, steady: 0.12, tooLate: 0.06, // foreseeing a landing: how fast a key lets go of the stick (input.js), how long good news has
                                   // to last, and how close to the snow there is no use in saying anything new
  spinCoast: 5.2, flipCoast: 6.6, snap: 150, // the fastest they will turn to get there, and how hard they can check the rotation
  cork: 0.23,                      // tilt of the spin axis, so a flat spin still looks thrown

  // Landing
  perfect: 11 * DEG, clean: 32 * DEG, flipCrash: 60 * DEG, spinCrash: 68 * DEG,
  hop: 1.3,                        // seconds: too little air to be thrown off for spinning it short, you just scrub it round
  softImpact: 16, hardImpact: 19, crashImpact: 27,
  built: 3,                        // a landing of a competition line was made for it: this much more goes down well there

  pole: 0.4,                       // metres outside a gate that still count: clip a pole and it bends

  // Hitting things
  hitSpeed: 6.5, hitSquare: 0.68,  // slower than this into a trunk, or more of a glance (1 = head on), and you slide off it
  glance: 0.3,                     // how far a fast one turns you, from not at all to right along it (1)
  postTall: 9,                     // no post, arch or tower is higher than this: above it you are flying over
  body: 0.3, bodySquare: 0.45,     // metres you are wide to somebody who moves, and how square you have to run into them to be thrown at all
  pad: 0.4, padSpeed: 10, padSquare: 0.85, shove: 3.2, // posts thinner than this are the padded legs of signs. It takes a fast square hit on
                                   // one to crash, otherwise it knocks you aside this hard, m/s
  netGive: 0.9, netSoft: 38, netRub: 0.35, // a safety net gives this many metres and no more. m/s2 it holds a light touch with, and how much of what it takes off you
                                   // square to it goes from what runs along it as well
  netLean: 1,                      // whoever only leans on it, slower than this into it, slides along it free
  netOut: 0.4, netBack: 3.5, netTurn: 13, // it puts you back out at so many m/s, and so many more for every metre you are in, and turns the board along it
  netUp: 6,                        // down the hill, that is, unless you come in going up along it faster than this
  wall: 2.4, scrape: 3,            // rise over run from which rock is a wall nobody stands on, and m/s2 it takes off you while you lean on it
  peel: 0.1, under: 0.3, sinking: 1.5, // so long after a takeoff, this deep in the snow and going down into it at so many m/s, it was none
  crashTime: 1.85, skipTime: 0.9, respawnSpeed: 9, immunity: 2,
  stopTime: 1.7,                   // metres to a standstill after the line, per m/s
  rolling: 0.25,                   // s: whoever starts further back comes past the first row on the roll already, and that is what it saves them

  // Instinct: steering the rider adds unasked, rad/s, see instinct(). A full turn of the stick is worth 0.75 to 1.5.
  wary: 0.7, waryIdle: 1.1,        // seconds ahead they watch for trouble while you are steering, and while you are not
  dodge: 0.34, dodgeIdle: 0.6, lineUp: 0.2, lineUpMega: 0.45,
};
const T = RIDE;
const STEP = 1 / 120, STRIDE = 0.05;
const UP = [0, 1, 0];
const ease = (rate, h) => 1 - Math.exp(-rate * h);
const dead = (x) => (Math.abs(x) < 0.12 ? 0 : x);
// Slope through three heights a step apart. Beside a sheer drop, such as the lip of the crevasse, only the solid side counts.
const across = (y0, y, y1, step) => {
  const a = (y - y0) / step, b = (y1 - y) / step, sheer = 3.5;
  if (Math.abs(a) > sheer) return Math.abs(b) > sheer ? 0 : b;
  return Math.abs(b) > sheer ? a : (a + b) / 2;
};
const across2 = (a, way) => a[0] * Math.cos(way) + a[2] * Math.sin(way); // the part of a that goes right across a valley running that way
const toward0 = (x, by) => sign(x) * Math.max(0, Math.abs(x) - by);
const GRADES = ['crash', 'sketchy', 'clean', 'perfect'], SAFE = 2;
const FALLS = { upside: true, sideways: true, hard: true }; // the landings that are crashes, see verdict()
// Radians from upright, and from the nearer of nose first and tail first.
const offFlip = (flip) => Math.abs(wrapPi(flip));
const offSpin = (spin) => { const a = Math.abs(wrapPi(spin)); return Math.min(a, Math.PI - a); };
const set = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; };
// Rotation vectors (axis times angle) and back.
function qvec(q, o) {
  const s = q[3] < 0 ? -1 : 1, l = Math.hypot(q[0], q[1], q[2]), k = l < 1e-7 ? 2 : 2 * Math.atan2(l, Math.abs(q[3])) / l;
  o[0] = q[0] * s * k; o[1] = q[1] * s * k; o[2] = q[2] * s * k;
  return o;
}
function vecq(x, y, z) { const a = Math.hypot(x, y, z), k = a < 1e-7 ? 0.5 : Math.sin(a / 2) / a; return [x * k, y * k, z * k, Math.cos(a / 2)]; }

// rim: metres from the bottom of the gully to where its walls let go of you, a little above their steepest. steep: how steep that is.
// Read off the snow itself.
function findRim({ heightAt, plan: { at, trough, bottom, cx, marks } }) {
  let deep = 0, from = 0, steep = 0;
  for (let d = 0; trough && d < marks.finish; d += 10) if (at(trough, d) > deep + 0.01) { deep = at(trough, d); from = d; }
  if (!deep) return { rim: 0, steep };
  const rise = (o) => { // of both walls, in a good many places
    let sum = 0;
    for (let i = 0; i < 10; i++) for (const m of [-1, 1]) {
      const d = from + i * 7, x = at(cx, d) + at(bottom, d);
      sum += heightAt(x + m * (o + 0.5), -d) - heightAt(x + m * (o - 0.5), -d);
    }
    return sum / 20;
  };
  for (let o = 1; o < 40; o += 0.5) { const a = rise(o); if (a > steep) steep = a; else if (a < steep * 0.9) return { rim: o, steep }; }
  return { rim: 0, steep };
}

export function blankState() {
  return {
    mode: 'ready', t: 0, time: 0,
    pos: [0, 0, 0], vel: [0, 0, 0], speed: 0,
    q: qid(), n: [0, 1, 0],
    d: 0, u: 0, altitude: 0, groundY: 0, height: 0,
    edge: 0, toe: 0, carve: 0, slip: 0, crouch: 0, absorb: 0, tuck: 0, brake: 0,
    isSwitch: false, rest: null, restWas: null, restT: 0, surface: 'powder', powder: 1,
    air: { t: 0, eta: 0, apex: 0, spin: 0, flip: 0, spinRate: 0, flipRate: 0, grab: null, big: false, free: false, asked: false, now: null, lands: { half: 0, flips: 0 }, off: null, landing: [0, 0, 0] },
    grind: { kind: null, t: 0, style: '50-50', balance: 0, left: 0 },
    crash: { t: 0, what: null, impact: 0, spin: 0 },
    boost: 0, boosting: false,
    score: 0, combo: { points: 0, mult: 1, timer: 0, names: [] },
    zone: '',
    heading: 0, wobble: 0, immune: 0, idle: 99, hands: 0,
    gear: 'board', // or 'ski': what is under their feet. Nothing here cares, only whoever draws, names or plays it
    wave: 0, cheer: 0, look: null, // to somebody else: an arm up, both of them, and the point they look at
    glance: 0, // 1 or -1: over the shoulder at what is behind them, on skis over the left or the right one
    slide: noSlide(), // the avalanche behind them, see avalanche.js
  };
}

export class Physics {
  constructor(world, bus) {
    this.world = world; this.bus = bus;
    this.state = blankState();
    this.tricks = new Tricks(this.state, bus);
    this.input = { steer: 0, pitch: 0, jump: false, grab: null, boost: false };
    this.rest = new Rest(this); // stopping, sitting, getting going again

    this.p = [0, 0, 0];      // contact point on the snow or the rail
    this.c = [0, 0, 0];      // centre of mass, in the air and in a crash
    this.v = [0, 0, 0];
    this.N = [0, 1, 0];      // snow normal right under the board
    this.up = [0, 1, 0];     // the same, smoothed: what the board is seen to follow
    this.launchUp = [0, 1, 0]; this.landUp = [0, 1, 0]; this.baseUp = [0, 1, 0]; // air frame
    this.F = [0, 0, -1]; this.S = [1, 0, 0]; // forward and right in the plane of the snow
    this.X = [1, 0, 0]; this.Y = [0, 1, 0]; this.Z = [0, 0, 1]; // board axes, scratch
    this.tmp = [0, 1, 0]; this.probe = [0, 0, 0];
    this.legs = new Spring(0, 2.6, 0.52);
    this.rawQ = qid(); this.rawP = [0, 0, 0];
    this.turning = [0, 0, 0];                    // how fast the board on screen is rotating, rad/s
    this.held = { q: qid(), p: [0, 0, 0], v: [0, 0, 0], turning: [0, 0, 0] }; // see hold()
    this.off = { q: [0, 0, 0], w: [0, 0, 0], p: [0, 0, 0], v: [0, 0, 0], from: qid(), t: 9, rate: 10, behind: 0, moving: false };

    this.styles = {};
    this.turns = freshTurns();
    this.ghost = { t: 0, eta: 0, spin: 0, flip: 0, spinRate: 0, flipRate: 0, grab: null, free: false, asked: false, turns: freshTurns() }; // see foresee()
    this.impact = 0; this.doomed = false; // of the landing ahead, see predict()
    this.path = { clear: new Float32Array(200), n: 0, eta: 0 }; // and how far above the snow the way there is, every STRIDE seconds
    this.passed = new Int32Array(24); this.passedAt = 0; // close calls already counted
    this.met = new Map(); // and when we last went close by somebody, in seconds of the run
    this.gully = { deep: 0, off: 0, way: 0 }; this.bend = this.turnIn = 0; // see inGully(), dropIn(), bankRound()
    this.was = [0, 0, 0]; // see passGates()
    this.ago = [0, 0, 0]; // where we were a quarter of a second ago, see stranded()
    this.hit = { kind: null, x: 0, z: 0, deep: 0, who: null };
    this.net = { by: null, side: 0, deep: 0, off: 0, nx: 0, nz: 0, x: 0, z: 0, past: false }; // the safety net we are next to, see netted()
    this.aside = this.back = 0; // metres to the right of the middle, at the gate and where they stop, and metres further up the hill at the gate: with company, everybody has a place of their own
    this.self = null; // which of world.movers we are, if we are one: nobody runs into themselves
    this.ahead = { vh: 0, turn: 0, secs: 0, t: 0, need: 0 }; this.nudge = 0; // see instinct()
    this.settle(world);
    // Bound once so the queries never allocate.
    this.onTree = (i, q) => this.touchTree(i, q);
    this.onRock = (i, q) => this.touchRock(i, q);
    this.onNearTree = (i) => this.passTree(i);
    this.onNearRock = (i) => this.passRock(i);
    this.onTreeAhead = (i) => {
      const D = this.world.trees.data, o = i * 8;
      if (D[o + 5] !== TREE.SAPLING) this.dodge(D[o], D[o + 2], trunkRadius(D[o + 3]) + 0.5);
    };
    this.onRockAhead = (i) => { const D = this.world.rocks.data, o = i * 8; this.dodge(D[o], D[o + 2], D[o + 3] * 0.94 + 0.5); };
    this.reset();
  }

  // --- Lifecycle -----------------------------------------------------------------------------------
  // Everything we know about one mountain.
  settle(world) {
    this.leaveNet(); this.world = world; this.rails = world.rails.map(railLine);
    this.gates = world.gates || []; this.gateDone = new Uint8Array(this.gates.length); this.nextGate = 0;
    this.movers = world.movers || []; // who else is out here
    Object.assign(this, findRim(world));
    this.pipe = world.plan.superpipe ? new WallRide(this, T) : null; // riding a superpipe, where there is one
    this.passed.fill(-1); this.passedAt = 0;
    for (const m of this.met.keys()) if (m.kind !== 'rider') this.met.delete(m); this.hit.who = null; // bears stay where they are, and each of them knows its whole mountain
  }
  // Somewhere else, x, y, z metres from here, and perhaps on another mountain, with the ride going on as if nothing had happened: see
  // seam() in chain.js. Only where nothing but even snow is in reach, both here and there.
  carry(world, { x, y, z }) {
    if (world !== this.world) this.settle(world);
    for (const a of [this.p, this.c, this.held.p, this.was, this.ago, this.state.pos, this.state.air.landing]) { a[0] += x; a[1] += y; a[2] += z; }
    if (this.rest.to) { this.rest.to[0] += x; this.rest.to[1] += z; }
    this.stuckD -= z; this.lineD -= z; this.stopD -= z;
    this.state.d = -this.state.pos[2]; this.state.groundY += y;
  }
  reset() {
    const R = this.state, d = -6 - this.back;
    this.rand = rng(this.world.plan.seed * 17 + 1);
    this.tricks.reset();
    Object.assign(this, {
      yaw: 0, shift: 0, nudge: 0, slide: -Math.PI / 2, side: -1,               // heading; the leading end's angle off it; which way a skid turns
      charge: 0, loading: false, carried: 0, queued: null, coyote: 0, lateRelease: 9, wasJump: false, pressed: false,
      vyPeak: 0, kick: 0, press: 0, brushT: 0, stuckD: d, stuckT: 0, clockOn: false, late: this.back ? T.rolling : 0,
      asked: false, spin0: 0, wasSwitch: false, cork: 0, cleared: false, scraped: false, caught: false, realLip: false, sinceLook: 0,
      rail: null, railA: 0, railSpeed: 0, noRail: null, noRailT: 0, slideTo: 0, slideV: 0, jolt: 0, lineD: 0, stopD: 0, pushing: 0,
    });
    this.rest.clear(); this.pipe?.clear(); this.leaveNet();
    this.off.t = 9; this.turning.fill(0);
    this.passed.fill(-1); this.met.clear();
    this.legs.set(0);
    R.mode = 'ready'; R.t = R.time = 0; Object.assign(R.slide, noSlide()); this.swept = 0;
    R.edge = R.toe = R.carve = R.slip = R.crouch = R.absorb = R.tuck = R.brake = R.wobble = R.immune = 0;
    R.isSwitch = false; R.boost = 0.3; R.boosting = false; R.zone = ''; R.idle = 99; R.hands = 0;
    this.clearAir();
    const x = this.world.lineX(d) + this.aside;
    this.p[0] = x; this.p[1] = this.world.heightAt(x, -d); this.p[2] = -d;
    this.gateDone.fill(0); this.nextGate = 0; set(this.was, this.p); set(this.ago, this.p);
    this.v.fill(0);
    this.snowNormal(x, -d, 0, 0.85, this.up); set(this.N, this.up);
    this.publish(0);
  }

  start() {
    if (this.state.mode !== 'ready') this.reset();
    this.hold(6.5); // swing the nose round into the fall line rather than snapping to it
    this.setMode('ground');
    this.slide = 0;
    this.v[2] = -T.startRoll; this.pushing = T.startPush; // the summit is nearly flat: without a push you would stand about on it
    this.clockOn = true;
    this.bus.emit('start', {});
  }

  setMode(m) { const R = this.state; this.rest.clear(); R.mode = m; R.t = 0; R.air.now = null; }
  // Put a rider at rest where they are, how: 'stand' | 'sit' | 'kneel', and send them off again, way: -1..1, 0 straight down.
  sit(how = 'sit') { this.rest.sit(how); }
  go(way = 0) { this.rest.go(way); }
  // Knocked onto a new course: the board comes round to it, it does not jump to it.
  faceTravel() {
    const yaw = clamp(Math.atan2(this.v[0], -this.v[2]), -T.maxHeading, T.maxHeading);
    if (Math.abs(yaw - this.yaw) > 0.03) this.hold(9);
    this.yaw = yaw;
  }
  clearAir() {
    const a = this.state.air;
    a.t = a.eta = a.apex = a.spin = a.flip = a.spinRate = a.flipRate = 0; a.grab = a.now = a.off = null; a.big = a.free = a.asked = false;
    a.lands.half = a.lands.flips = 0;
    copyTurns(this.turns, STILL);
  }

  // Every change of mode goes through here, so the board never snaps. Call it with the old mode still in place: it notes
  // the pose on screen and how fast it is turning, and publishPose() then blends from that into whatever comes next.
  hold(rate) {
    const { held, off } = this, R = this.state;
    if (off.t >= 0) { // else a second change in one substep, and the pose noted first is the one on screen
      this.publishPose(0);
      for (let i = 0; i < 4; i++) held.q[i] = R.q[i];
      set(held.p, R.pos); set(held.v, this.v); set(held.turning, this.turning);
      off.t = -1; off.behind = 0; // to be measured once the new mode is in place, at the end of this substep
    }
    off.rate = rate;
  }
  measureHold() {
    const { held, off, rawP } = this, { mode } = this.state, [wx, wy, wz] = held.turning, b = off.behind;
    this.rawPose();
    qvec(qmul(qmul(vecq(wx * b, wy * b, wz * b), held.q), qconj(this.rawQ)), off.q);
    for (let i = 0; i < 3; i++) {
      off.p[i] = mode === 'air' ? 0 : held.p[i] - rawP[i];
      off.v[i] = mode === 'grind' ? (held.v[i] - this.v[i]) * 0.6 : 0; // glide over onto a rail, but stop dead at the snow
      off.w[i] = 0;
    }
    for (let i = 0; i < 4; i++) off.from[i] = this.rawQ[i];
    off.t = 0; off.moving = false;
  }

  // --- Frame ----------------------------------------------------------------------------------------
  step(input, dt) {
    dt = clamp(dt || 0, 0, 0.25);
    if (dt === 0) return;
    const I = this.input;
    I.steer = clamp(+input.steer || 0, -1, 1); I.pitch = clamp(+input.pitch || 0, -1, 1);
    I.grab = input.grab || null; I.boost = !!input.boost; I.jump = !!input.jump;
    this.pressed = I.jump && !this.wasJump;
    this.wasJump = I.jump;
    if (dead(I.pitch) * this.carried <= 0) this.carried = 0;
    this.state.idle = dead(I.steer) || this.pressed || I.grab ? 0 : this.state.idle + dt;
    this.state.hands = damp(this.state.hands, dead(I.steer) ? 1 : 0, 1 / 3, dt); // how much of the last few seconds they have been steering

    this.instinct();
    const n = Math.ceil(dt / STEP - 1e-6), h = dt / n;
    for (let i = 0; i < n; i++) { this.substep(h); this.pressed = false; }
    this.passGates();
    this.closeCalls(dt);
    if (this.state.mode === 'air') this.lookOut();
    this.publish(dt);
  }

  substep(h) {
    const R = this.state;
    if (R.mode === 'ready') return;
    R.t += h;
    if (this.clockOn && (!this.back || -(R.mode === 'air' || R.mode === 'crash' ? this.c : this.p)[2] >= -6)) { R.time += h + this.late; this.late = 0; } // for whoever starts from further back it runs from where the first row stands
    R.immune = Math.max(0, R.immune - h);
    this.noRailT -= h; this.brushT -= h; this.lateRelease += h;
    this.burn(h);
    if (R.mode === 'ground' || R.mode === 'finish') this.ground(h);
    else if (R.mode === 'air') this.air(h);
    else if (R.mode === 'grind') this.grind(h);
    else this.tumble(h);
    if (this.off.t < 0) this.measureHold(); else this.off.t += h;
    this.tricks.tick(h, R.mode === 'ground');
  }

  burn(h) {
    const R = this.state, { air: a } = R, push = (R.mode === 'ground' && !R.rest) || R.mode === 'grind', asked = this.input.boost, fresh = asked && !this.asked;
    this.wide = R.mode === 'air' && asked && (this.wide || (fresh && a.t > 0.08 && a.eta > 0.4)); // pressed anew up there it is for stretching out
    this.asked = asked && !R.rest; // held at rest it gets you going, see rest.js, and only then does it burn
    // A press uses whatever there is. A key held down waits for a proper burn, or every near miss would set it sputtering.
    const want = asked && (push || (R.mode === 'air' && !this.wide)) && R.boost > (R.boosting ? 0 : fresh ? T.spark : T.relight);
    if (want !== R.boosting) { R.boosting = want; this.bus.emit(want ? 'boostStart' : 'boostEnd', {}); }
    if (want && push) R.boost = Math.max(0, R.boost - h / T.boostTime); // nothing to push against in the air, so it is free there
  }

  // --- Snow -----------------------------------------------------------------------------------------
  ground(h) {
    const R = this.state, I = this.input, w = this.world, { p, v, N, F, S } = this, { plan } = w;
    if (this.rest.step(h)) return;
    if (this.pipe && this.pipe.ride(h)) return;
    if (R.mode === 'air') { this.air(h); return; } // hopped up
    const done = R.mode === 'finish', speed = Math.hypot(v[0], v[1], v[2]), d = -p[2];
    let { steer } = I, back = Math.max(0, -I.pitch), fwd = Math.max(0, I.pitch);
    if (done) { // the game rides out the end by itself
      steer = clamp((this.goal(d) - p[0]) * 0.05 - this.yaw * 1.6, -0.7, 0.7) * sat(speed / 8);
      fwd = 0; back = smooth(3, 14, d - this.lineD);
    } else {
      if (this.rest.dig) { if (steer || fwd || back || I.jump) this.rest.dig = null; else back = 1; } // knocked off our feet: stop again
      this.jump(h, speed);
      if (R.mode !== 'ground') { this.air(h); return; }
    }

    // Edge, tuck, brake. While a jump is loading, back winds up a flip instead of braking.
    this.shift = damp(this.shift, steer, 30, h); // weight goes first, then the edge: no jerk even from a key
    R.edge += (this.shift - R.edge) * ease(1 / (T.edgeTime - 1 / 30), h);
    const busy = this.loading || this.queued;
    R.tuck = damp(R.tuck, busy ? fwd * 0.5 : fwd, 7, h);
    if (R.brake < 0.08 && back > 0 && !busy) this.side = Math.abs(R.edge) > 0.2 ? sign(R.edge) : R.isSwitch ? 1 : -1; // heels first
    R.brake = damp(R.brake, busy ? 0 : back, done ? 5 : 8, h);
    const firm = done ? 0 : this.rest.firm; // 1 when they mean to stop
    this.slide = damp(this.slide, this.side * R.brake * (done ? 1.45 : lerp(1.2, Math.PI / 2, firm * (1 - smooth(2, 7, speed)))), done ? 6 : 10, h);

    // Heading. Leaning turns the board, and a flat board drifts back to the fall line.
    // How far across the hill it will point: less when slow, or a held key would park you there, and less again out past the
    // edge of the run, whose banks turn you back down.
    const u = p[0] - plan.at(plan.cx, d), out = this.yaw * u > 0 ? smooth(-6, 24, Math.abs(u) - plan.at(plan.W, d)) : 0;
    const G = this.inGully(p[0], d), high = G.deep && Math.min(1, Math.abs(G.off) / this.rim) ** 2; // how far up its wall
    let limit = lerp(lerp(T.slowHeading, T.maxHeading, sat((speed - 2) / 11)), T.bankHeading, out);
    if (G.deep) limit = Math.min(limit, T.gullyHeading);
    let turn = R.edge * T.turn / (T.turnSpeed + speed) * (1 - 0.3 * R.brake);
    if (turn * this.yaw > 0) turn *= 1 - smooth(limit - 0.3, limit, Math.abs(this.yaw));
    if (high) turn = this.bankRound(turn, high, speed, h); else this.turnIn = 0;
    this.yaw += (turn + this.nudge) * h;
    const idle = 1 - sat(Math.abs(steer) * 2.2), stall = sat((8 - speed) / 4) * sat(F[1] * 5); // running out of speed up a bank
    if (idle > 0 || stall > 0) {
      const x0 = w.lineX(d), x1 = w.lineX(d + 14), line = (Math.atan((x1 - x0) / 14) + clamp((x1 - p[0]) * 0.012, -0.3, 0.3)) * (plan.help ?? 1);
      const fall = Math.atan2(N[0], -N[2]), steep = sat(Math.hypot(N[0], N[2]) * 3.5);
      const want = clamp(lerp(line, fall, Math.max(0.5, stall) * steep), -1.1, 1.1);
      this.yaw += (want - this.yaw) * ease(Math.max(T.settle * idle, T.comeRound * stall), h);
    }
    if (Math.abs(this.yaw) > limit) this.yaw = damp(this.yaw, sign(this.yaw) * limit, 4, h);

    // Forces, in the plane of the snow.
    this.planeAxes(this.yaw, N);
    let vf = dot(v, F), vs = dot(v, S);
    vf -= T.gravity * F[1] * h; vs -= T.gravity * S[1] * h;
    if (high) vf += T.pump * T.gravity * Math.max(0, across2(F, G.way) * across2(N, G.way) / N[1]) * sat(Math.abs(R.edge) * 1.5) * h;
    const deck = w.deckAt(p[0], p[2]);
    this.readSurface(deck, d);
    let drag = T.drag * lerp(1, T.tuckDrag, R.tuck) * speed * speed + T.gravity * N[1] * lerp(T.friction, T.powderFriction, R.powder);
    if (done) drag = this.stopping(d, speed, F[1]);
    else drag += R.brake * T.brake * Math.max(firm, smooth(T.crawl - 1.5, T.crawl + 2.5, speed));
    const keep = Math.max(0, 1 - drag * h / Math.max(speed, lerp(0.4, 0.1, firm)));
    vf *= keep; vs *= keep;
    if (R.boosting) vf += T.boostPush * sat((T.boostTop - speed) / 14) * h;
    const going = lerp(T.going, 3, R.brake);
    if (!done && speed < going) vf += T.push * (1.2 - speed / going) * (1 - firm) * h;
    if (this.pushing > 0) { vf += (T.startSpeed - T.startRoll) / T.startPush * h; this.pushing -= h; }
    if (deck >= 0) vf += T.deckPush * (1 - firm) * sat((T.deckSpeed + 1.5 - speed) / 3) * h;
    const vs1 = vs * Math.exp(-(T.grip + T.edgeGrip * Math.max(Math.abs(R.edge), R.brake, high)) * h);
    if (vf > 0) vf = Math.sqrt(vf * vf + T.carveKeep * (vs * vs - vs1 * vs1));
    vs = vs1;
    for (let i = 0; i < 3; i++) v[i] = F[i] * vf + S[i] * vs;

    // Does the snow drop away faster than we fall?
    this.vyPeak = Math.max(v[1], this.vyPeak - 22 * h);
    if (!done && (this.launches() || this.offRim(h))) { this.takeoff(); this.air(h); return; }
    if (this.queued && (this.queued.t += h) > T.earlyTime + 0.08) { this.pop(); this.air(h); return; } // the lip never came

    // Move, and follow the snow.
    this.skirtRamps(p, false);
    let nx = p[0] + v[0] * h, nz = p[2] + v[2] * h;
    const into = w.deckAt(nx, nz);
    if (into >= 0 && into !== deck && w.heightAt(nx, nz) - p[1] > 0.45 + Math.abs(v[1]) * h) {
      const k = w.kickers[into]; // the side wall of a ramp: slide along it
      this.turnFromWall(k);
      nx = p[0] + v[0] * h; nz = p[2] + v[2] * h;
      const b = (nz - k.z0) * k.fx - (nx - k.x0) * k.fz, half = k.w * 0.5 + 0.06;
      if (Math.abs(b) < half) { const push = sign(b) * half - b; nx -= k.fz * push; nz += k.fx * push; }
    }
    for (let i = 0; i < 2 && this.wallAt(nx, nz, p[1]); i++) { // into a wall of rock: along it, or off our feet
      if (this.meetWall(h)) return;
      nx = p[0] + v[0] * h; nz = p[2] + v[2] * h;
    }
    if (this.netted(p, -Infinity, h)) {
      nx = p[0] + v[0] * h; nz = p[2] + v[2] * h;
      v[1] = -(N[0] * v[0] + N[2] * v[2]) / N[1]; // still along the snow, or the knees would make speed out of what is left of the way down
      this.alongNet(h);
    }
    const ny = w.heightAt(nx, nz), step = p[1] + v[1] * h - ny;
    this.jolt = damp(this.jolt, 0, 12, h) + (Math.abs(step) > 0.03 + speed * h * 0.4 ? step : 0); // a sudden step in the snow: ease over it
    p[0] = nx; p[1] = ny; p[2] = nz;
    this.snowNormal(nx, nz, this.yaw, 0.45, N);
    const vn = dot(v, N), after = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] - vn * vn;
    if (after > 1e-6) { // knees soak up most of a change of slope, so bumps do not eat speed
      const k = Math.sqrt((after + vn * vn * (vn < 0 ? 0.75 : 1)) / after);
      for (let i = 0; i < 3; i++) v[i] = (v[i] - N[i] * vn) * k;
    }
    this.kick = damp(this.kick, clamp(-vn / h, -45, 70), 26, h);
    R.absorb = clamp(this.legs.step(clamp(this.kick / 30, -0.55, 0.9), h), -1, 1);
    this.follow(this.up, this.snowNormal(nx, nz, this.yaw, 0.85, this.tmp), 13, h);

    const slipping = Math.abs(vs) / Math.max(Math.hypot(vf, vs), 1) * 1.6;
    R.slip = damp(R.slip, speed < 1 ? 0 : sat(Math.max(slipping, Math.abs(Math.sin(this.slide)))), 14, h);
    R.carve = damp(R.carve, Math.abs(R.edge) * sat((speed - 2) / 9) * (1 - 0.7 * R.brake), 14, h);
    R.wobble = Math.max(0, R.wobble - h / 0.8);

    if (!done && this.net.deep <= 0 && this.rest.bite(Math.hypot(v[0], v[1], v[2]), busy)) return; // nobody stops for good while a net is still putting them back
    if (done || this.obstacles(h) || this.stranded(h) || this.fellInGap(p[1])) return;
    if (!this.tryRail(p[0], p[1], p[2], false) && -p[2] > plan.marks.finish && !plan.cloud?.below) this.finish();
  }

  // Forward and right for a heading, laid into the plane with normal n.
  planeAxes(yaw, n) {
    const { F, S } = this, x = Math.sin(yaw), z = -Math.cos(yaw), k = x * n[0] + z * n[2];
    F[0] = x - n[0] * k; F[1] = -n[1] * k; F[2] = z - n[2] * k;
    const l = 1 / Math.hypot(F[0], F[1], F[2]);
    F[0] *= l; F[1] *= l; F[2] *= l;
    S[0] = F[1] * n[2] - F[2] * n[1]; S[1] = F[2] * n[0] - F[0] * n[2]; S[2] = F[0] * n[1] - F[1] * n[0];
  }

  readSurface(deck, d) {
    const R = this.state, { plan } = this.world;
    const off = smooth(-6, 10, Math.abs(this.p[0] - plan.at(plan.cx, d)) - plan.at(plan.W, d));
    R.powder = deck >= 0 ? 0 : 1 - plan.at(plan.groom, d) * (1 - off);
    R.surface = R.powder > 0.5 ? 'powder' : 'groomed';
  }

  // Normal from a board-sized footprint, so a single 1 m bump in the snow does not twitch the board.
  snowNormal(x, z, yaw, reach, out) {
    const w = this.world;
    if (w.deckAt(x, z) >= 0) return w.normalAt(x, z, out);
    const s = Math.sin(yaw), c = Math.cos(yaw), y = w.terrainAt(x, z);
    const a = across(w.terrainAt(x - s * reach, z + c * reach), y, w.terrainAt(x + s * reach, z - c * reach), reach);
    const b = across(w.terrainAt(x - c * 0.5, z - s * 0.5), y, w.terrainAt(x + c * 0.5, z + s * 0.5), 0.5);
    const gx = a * s + b * c, gz = -a * c + b * s, l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
    out[0] = -gx * l; out[1] = l; out[2] = -gz * l;
    return out;
  }
  follow(a, b, rate, h) {
    const k = ease(rate, h);
    a[0] += (b[0] - a[0]) * k; a[1] += (b[1] - a[1]) * k; a[2] += (b[2] - a[2]) * k;
    const l = 1 / Math.hypot(a[0], a[1], a[2]);
    a[0] *= l; a[1] *= l; a[2] *= l;
  }

  // True when carrying straight on would leave the snow for long enough to matter. It looks the same distance ahead however
  // short the step is, or at a high frame rate, or in slow motion, the snow would never seem to fall away at all.
  launches() {
    const { p, v, world: w } = this, g = T.gravity, t = 1 / 60;
    const drop = p[1] + v[1] * t - 0.5 * g * t * t - w.heightAt(p[0] + v[0] * t, p[2] + v[2] * t);
    if (drop < 0.0008) return false;
    if (drop > 0.09) return true; // off the side of something
    let clear = 0, s = 0.06;
    for (; s < 0.6; s += 0.06) {
      const c = p[1] + v[1] * s - 0.5 * g * s * s - w.heightAt(p[0] + v[0] * s, p[2] + v[2] * s);
      if (c < 0 || (s > 0.11 && s < 0.13 && c < 0.05)) break;
      if (c > clear) clear = c;
    }
    return s > T.minAir && clear > 0.17;
  }

  // --- The gully ------------------------------------------------------------------------------------
  // How deep it is here (0 where there is none), how far right of its bottom this is, and which way it runs.
  inGully(x, d) {
    const { gully: g, world: { plan: { at, cx, trough, bottom } } } = this, deep = this.rim ? at(trough, d) : 0;
    g.deep = deep > 1 ? deep : 0; g.off = g.way = 0;
    if (!g.deep) return g;
    g.off = x - at(cx, d) - at(bottom, d);
    g.way = Math.atan((at(cx, d + 6) + at(bottom, d + 6) - at(cx, d - 6) - at(bottom, d - 6)) / 12);
    return g;
  }
  // A wall turns you back, the more the nearer the rim and the harder you swing at it. Come at it with a real swing, or a jump
  // loaded, and it leaves you enough to go over the rim. Otherwise you run along just under it. Out on the shoulder it turns you in again.
  bankRound(turn, high, speed, h) {
    const { off, way } = this.gully, side = sign(off), left = this.rim + 0.5 - Math.abs(off), out = across2(this.v, way) * side;
    const over = left > 0 && out > 0 && (this.loading || this.queued || out > Math.sqrt(T.rimLeast * T.rimLeast + 2 * T.swing * left));
    const room = over ? left : left - 1.5, may = Math.sqrt((over ? speed * T.rimHop : 0) ** 2 + 2 * T.wallTurn * Math.max(room, 0));
    const limit = way * side + (room > 0 ? Math.asin(Math.min(1, may / Math.max(speed, 1))) : -0.3 * smooth(0, 3, -room)), yaw = this.yaw * side;
    this.turnIn = damp(this.turnIn, clamp((yaw - limit) * T.wallHold, 0, T.wallMost), 14, h);
    if (turn * side < 0) turn *= 1 + T.topTurn * high; else turn *= 1 - smooth(limit - 0.3, limit, yaw);
    return turn - this.turnIn * side;
  }
  // Up to the rim with something left: it throws you.
  offRim(h) {
    const { deep, off, way } = this.gully, out = across2(this.v, way) * sign(off), past = Math.abs(off) - this.rim - 0.5;
    return deep > 2 && out > T.rimLeast && past >= 0 && past < out * h * 1.5;
  }
  // Taking off in the gully to come down outside it?
  overRim() {
    const { c, state: { air: { landing: L } } } = this, from = this.inGully(c[0], -c[2]).off;
    if (!from || Math.abs(from) > this.rim + 2) return false;
    if (Math.abs(from) > this.rim - 2 && across2(this.v, this.gully.way) * sign(from) > T.rimLeast) return true;
    return this.inGully(L[0], -L[2]).off * sign(from) > this.rim + 1;
  }
  // You leave it as steeply as the wall is, or you would run into its rounded edge. Unless you jump the knees swallow what would
  // take you higher than hopMost, and a swing too wild for that is turned along the rim.
  offWall(popped) {
    const { v, c, steep, world: { plan } } = this, { off, way } = this.inGully(c[0], -c[2]), side = sign(off), vh = Math.hypot(v[0], v[2]);
    let out = across2(v, way) * side;
    if (!popped && out * steep > T.hopMost) {
      out = T.hopMost / steep;
      const yaw = way + side * Math.asin(out / vh);
      v[0] = Math.sin(yaw) * vh; v[2] = -Math.cos(yaw) * vh;
    }
    const level = plan.at(plan.slope, -c[2]) * v[2]; // sinking as fast as the floor of the gully is flying level in there
    v[1] = level + clamp(v[1] - level, out * steep, popped ? Infinity : T.hopMost) + 0.4;
  }
  // Then bend the flight, no more than it takes, so that it comes down on the wall again. You go up the wall, over the rim, round
  // and back in, as you would in a half-pipe. Turned back by the angle you left at, you would touch down just where you took off,
  // and as smoothly: that is the most it can need.
  dropIn() {
    const { v, c, state: { air: a } } = this, { off, way } = this.inGully(c[0], -c[2]), side = sign(off), low = this.rim - 1;
    const leaving = Math.asin(clamp(across2(v, way) * side / Math.hypot(v[0], v[2]), 0, 1));
    const lands = (b) => { this.bend = -side * b; this.predict(); return this.inGully(a.landing[0], -a.landing[2]).off * side; };
    const bend = () => { // the least that brings it in
      const limit = () => Math.min(T.bendMost, (leaving + T.turnIn) / a.eta);
      let least = 0, most = Math.min(2 * leaving / a.eta, limit());
      for (let i = 0; i < 4 && lands(most) > low; i++) { least = most; most = Math.min(Math.max(2 * leaving / a.eta, most * 1.15), limit()); } // the gully bends too
      for (let i = 0; i < 5; i++) { const b = (least + most) / 2; if (lands(b) > low) least = b; else most = b; }
      lands(most);
    };
    bend();
    const { path } = this, { clear } = path;
    for (let tries = 0; tries < 3; tries++) { // would it scrape over the rim on the way back in? Then it takes a little more lift
      let near = 0;
      for (let i = 2; i < path.n; i++) if (clear[i] < clear[i + 1] && (!near || clear[i] < clear[near])) near = i;
      if (!near || clear[near] > T.overRim * 0.8) break;
      v[1] += Math.min((T.overRim - clear[near]) / (near * STRIDE), T.overRim * 1.5);
      bend();
    }
  }

  // The sides of a ramp bend your path along them before you get there, so meeting one is a curve and not a thud.
  skirtRamps(body, flying) {
    const { v, world: w } = this;
    for (const k of w.kickers) {
      const dx = body[0] - k.x0, dz = body[2] - k.z0, along = dx * k.fx + dz * k.fz;
      if (along < -4 || along > k.len) continue;
      const side = dz * k.fx - dx * k.fz, room = Math.abs(side) - k.w * 0.5, out = sign(side);
      if (room < 0 || room > 3) continue;
      const into = (v[0] * k.fz - v[2] * k.fx) * out, over = into - room * 7;
      if (over <= 0) continue;
      const secs = room / into, a = along + (v[0] * k.fx + v[2] * k.fz) * secs, b = out * k.w * 0.5; // where we would meet it
      if (a > k.len) continue;
      const foot = flying ? body[1] - T.com + v[1] * secs : w.terrainAt(k.x0 + k.fx * a - k.fz * b, k.z0 + k.fz * a + k.fx * b);
      if (k.y[Math.max(0, Math.round(a * 2))] - foot < 0.3) continue; // low enough to ride or drop onto
      const was = Math.atan2(v[0], -v[2]);
      v[0] -= k.fz * out * over; v[2] += k.fx * out * over;
      this.yaw = clamp(this.yaw + wrapPi(Math.atan2(v[0], -v[2]) - was), -T.maxHeading, T.maxHeading);
    }
  }
  turnFromWall(k) {
    const { p, v } = this, out = sign((p[2] - k.z0) * k.fx - (p[0] - k.x0) * k.fz); // which side of the ramp we are on
    const rx = -k.fz, rz = k.fx, side = v[0] * rx + v[2] * rz;
    if (side * out < 1.5) { v[0] += rx * (1.5 * out - side); v[2] += rz * (1.5 * out - side); }
    this.faceTravel();
    this.shift *= 0.3;
  }

  // Once a frame: is there something solid dead ahead, or a ramp or rail we are about to miss by a little? Then lean a
  // touch the right way. It is far weaker than the stick, so it never feels like a hand on the shoulder, but it makes a
  // close call out of many a head-on tree and stops people riding off beside the big one.
  instinct() {
    const { v, p, world: w, ahead } = this, R = this.state, { steer } = this.input, vh = Math.hypot(v[0], v[2]);
    this.nudge = 0;
    if (R.mode !== 'ground' || vh < 6) return;
    // With your hands off it looks further ahead and leans harder, enough to thread a whole wood by itself. Not where dodging is the game.
    const help = w.plan.help ?? 1, idle = (1 - sat(Math.abs(steer) * 2.5)) * sat(help * 2 - 1);
    ahead.vh = vh; ahead.turn = R.edge * T.turn / (T.turnSpeed + R.speed);
    ahead.t = ahead.secs = lerp(T.wary, T.waryIdle, idle); ahead.need = 0;
    const half = ahead.secs * 0.5, x = p[0] + v[0] * half, z = p[2] + v[2] * half;
    w.treesNear(x, z, vh * half + 2, this.onTreeAhead);
    w.rocksNear(x, z, vh * half + 4, this.onRockAhead);
    const P = w.posts, far = vh * ahead.secs + 2;
    for (let i = 0; i < P.length; i += 4) if (Math.abs(P[i + 2] - p[2]) < far) this.dodge(P[i], P[i + 2], P[i + 3] + 0.75);
    if (ahead.need) { this.nudge = this.lean(ahead.need, ahead.t, lerp(T.dodge, T.dodgeIdle, idle) * help); return; }

    for (const k of w.kickers) {
      const half = k.w * 0.5 - 1; // the big one looks further out and tries harder: the only other way on is over the crevasse
      if (k.mega) this.lineUp(k.x0, k.z0, k.fx, k.fz, half, 18, 3.4, lerp(T.lineUpMega, T.dodgeIdle, idle));
      else this.lineUp(k.x0, k.z0, k.fx, k.fz, half, 3, 1.5, T.lineUp);
    }
    for (const r of this.rails) this.lineUp(r.x, r.z, r.fx, r.fz, 0.4, 2.2, 1.1, T.lineUp);
    if (this.nudge * steer < -0.05) this.nudge = 0; // no, they mean to go the other way
  }
  // Turn rate that moves us sideways by need metres in t seconds.
  lean(need, t, most) { return clamp(2 * need / (this.ahead.vh * t * t), -most, most); }
  dodge(x, z, r) {
    const { v, p, ahead: a } = this, dx = x - p[0], dz = z - p[2], t = (dx * v[0] + dz * v[2]) / (a.vh * a.vh);
    if (t < 0.04 || t > a.t) return; // behind, or beyond something nearer
    const miss = (dz * v[0] - dx * v[2]) / a.vh - 0.5 * a.turn * a.vh * t * t; // how far right of where we will be
    if (Math.abs(miss) >= r) return;
    a.t = t; a.need = -sign(miss) * (r - Math.abs(miss));
  }
  // Something to ride onto, half metres wide either side of (x, z), taken if we would miss it by less than slack.
  lineUp(x, z, fx, fz, half, slack, secs, most) {
    const { v, p, ahead: a } = this, dx = p[0] - x, dz = p[2] - z, t = -(dx * fx + dz * fz) / a.vh;
    if (t < 0.05 || t > secs) return;
    const bend = 0.5 * a.turn * a.vh * Math.min(t, 0.6) ** 2; // the turn we are in will last a little longer
    const off = dz * fx - dx * fz + (v[2] * fx - v[0] * fz) * t + bend, over = Math.abs(off) - half; // metres right of the middle by then
    if (over > 0 && over < slack) this.nudge = this.lean(-sign(off) * over, t, most);
  }

  // --- Jumping --------------------------------------------------------------------------------------
  jump(h, speed) {
    const R = this.state;
    if (this.pressed) { this.loading = true; this.charge = 0; }
    if (this.loading) this.charge = Math.min(1, this.charge + h / T.chargeTime);
    R.crouch = damp(R.crouch, this.loading ? this.charge : 0, this.loading ? 24 : 12, h);
    if (!this.loading || this.input.jump) return;
    this.loading = false;
    const lip = this.lipAhead(speed), perfect = lip < T.lipReach || lip < T.lipTime * speed;
    this.queued = { charge: this.charge, perfect, t: 0 };
    if (lip > T.earlyTime * speed && !perfect) this.pop();
  }

  // Metres to the next edge that would throw us, looking no further than an early release could reach.
  lipAhead(speed) {
    if (this.rail) return this.rail.len2 - this.railA;
    const room = this.pipe?.lipAhead(speed); if (room != null) return room;
    const { p, v, world: w } = this, vh = Math.hypot(v[0], v[2]);
    if (vh < 2) return Infinity;
    const { off, way } = this.gully, out = across2(v, way) * sign(off);
    if (out > T.rimLeast && Math.abs(off) < this.rim) return (this.rim - Math.abs(off)) * vh / out;
    const dx = v[0] / vh, dz = v[2] / vh, reach = Math.max(T.lipReach, T.earlyTime * speed) + 0.5, g = T.gravity;
    const fall = (s) => 0.5 * g * (s / vh) * (s / vh), far = Math.max(1.6, vh * 0.12);
    let h0 = p[1];
    for (let s = 0.4; s <= reach; s += 0.4) {
      const y = w.heightAt(p[0] + dx * s, p[2] + dz * s), m = (y - h0) / 0.4;
      h0 = y;
      if (y + m * 0.5 - fall(0.5) - w.heightAt(p[0] + dx * (s + 0.5), p[2] + dz * (s + 0.5)) < 0.002) continue;
      if (y + m * far - fall(far) - w.heightAt(p[0] + dx * (s + far), p[2] + dz * (s + far)) > 0.28) return s;
    }
    return Infinity;
  }

  // Spring off the snow or the rail right now.
  pop() {
    const { off, way } = this.gully, wall = this.state.mode === 'ground' && Math.abs(off) > this.rim * 0.6 && across2(this.v, way) * off > 0;
    this.spring(this.queued.charge, this.queued.perfect, wall); // going up the wall of the gully is as good as a lip
    this.queued = null;
    this.takeoff(true);
  }
  spring(charge, perfect, offLip) {
    const { v } = this, n = this.state.mode === 'air' ? this.launchUp : this.N;
    const power = lerp(T.popMin, T.popMax, charge) * (perfect ? T.perfectPop : 1) * (offLip ? T.lipPop : 1);
    const l = power / Math.hypot(n[0], n[1] + 1, n[2]);
    v[0] += n[0] * l; v[1] += (n[1] + 1) * l; v[2] += n[2] * l;
    this.charge = 0; this.loading = false;
    this.bus.emit('pop', { power: charge, perfect });
  }

  // --- Air -------------------------------------------------------------------------------------------
  takeoff(popped = false) {
    const R = this.state, { v, c } = this, a = R.air, rail = this.rail;
    if (!popped && !rail) v[1] = Math.max(v[1], this.vyPeak); // the slope just before the lip is the one that throws you
    const deck = rail ? -1 : this.world.deckAt(this.p[0], this.p[2]);
    this.offDeck = deck >= 0;
    if (this.queued) { this.spring(this.queued.charge, this.queued.perfect, !rail); this.queued = null; popped = true; }
    this.hold(8);
    if (rail) this.leaveRail();
    const up = qrot(R.q, UP);
    for (let i = 0; i < 3; i++) c[i] = R.pos[i] + up[i] * T.com;
    this.setMode('air');
    this.clearAir();
    set(this.launchUp, this.up); set(this.baseUp, this.up); this.pipe?.leave();
    this.wasSwitch = R.isSwitch; this.spin0 = R.isSwitch ? Math.PI : 0;
    this.cleared = this.scraped = this.caught = false; this.cork = 0; this.press = 0; this.bend = 0;
    this.predict();
    const rim = !rail && !this.offDeck && this.overRim();
    if (rim) { this.offWall(popped); this.predict(); }
    this.realLip = this.offDeck || a.eta > 0.6;
    const eager = Math.hypot(v[0], v[1], v[2]) - T.swallowFrom;
    let soak = eager > 0 ? T.swallow * eager * sat((a.eta - 1.2) / 0.8) : 0;
    if (!popped && !rail && !this.offDeck && !rim) soak += T.soak * (1 - smooth(1.2, 1.9, a.eta)) * T.gravity * a.eta * 0.5;
    if (soak > 0) { v[1] -= soak; this.legs.v += soak * 3; this.predict(); }
    if (this.offDeck && this.world.plan.gap) this.reach();
    if (rim) this.dropIn();
    a.off = rail ? 'rail' : this.offDeck ? (this.world.kickers[deck].mega ? 'mega' : 'kicker') : rim ? 'rim' : this.offSnow();
    a.big = a.eta > 1.6;
    a.asked = popped || this.offDeck;
    a.free = a.asked || a.eta > T.freeAir;
    this.coyote = popped ? 0 : T.coyote;
    this.carried = a.asked || rail ? 0 : Math.sign(dead(this.input.pitch));
    if (popped) this.prewind();
    this.tricks.takeoff();
    this.bus.emit('takeoff', { speed: Math.hypot(v[0], v[1], v[2]), kicker: this.offDeck, big: a.big, off: a.off });
  }
  // Neither ramp nor rail: a cliff, a wind lip, or just a roll in the snow? However early you jump, if it takes you over the
  // edge of a cliff you have dropped it.
  offSnow() {
    const { p, world: { plan, heightAt } } = this, { at, cx, cliffs, lips } = plan, L = this.state.air.landing, x = p[0], d = -p[2];
    const near = (o, side) => Math.abs(x - at(cx, o.d) - o.u) < o.w + side;
    if (cliffs.some((c) => d < c.d + 9 && -L[2] > c.d - 9 && near(c, 4))) {
      const n = Math.ceil(Math.hypot(L[0] - x, L[2] - p[2])), y = (i) => heightAt(lerp(x, L[0], i / n), lerp(p[2], L[2], i / n));
      for (let i = 0; i < n; i++) if (y(i) - y(i + 2) > T.sheer) return 'cliff';
    }
    return lips.some((l) => d > l.d - l.len * 0.7 && d < l.d + 3.5 && near(l, 0)) ? 'lip' : 'snow';
  }
  // Off the big ramp and about to come down in the crevasse, or too close before it to stop? You took the ramp, so you make
  // it: just enough more lift to land beyond the far edge, unless that would take a hop nobody could believe in.
  reach() {
    const { v, world: { plan: { gap } } } = this, L = this.state.air.landing, was = v[1];
    for (let more = 0; more <= T.reach; more += 0.5) {
      if (more) { v[1] = was + more; this.predict(); }
      const [near, far] = gap.edge(L[0]);
      if (-L[2] < near - 5 || -L[2] > far + 2) return;
    }
    v[1] = was; this.predict();
  }
  prewind() {
    const { turns, input: I, state: { air: a } } = this;
    if (dead(I.steer) && roomToSpin(a, turns)) a.spinRate = dead(I.steer) * T.spin * T.prewind;
    if (dead(I.pitch) && roomToFlip(a, turns)) a.flipRate = dead(I.pitch) * T.flip * T.prewind;
  }

  air(h) {
    const R = this.state, I = this.input, a = R.air, { c, v, world: w } = this;
    if (this.off.t < 0) this.off.behind = h; // took off in this very substep: the pose was noted before we moved
    a.t += h;
    this.latePop();
    this.coyote -= h;

    // Ballistic, with a little drag and a little say in where you come down.
    this.skirtRamps(c, true);
    const onWall = !!this.pipe && this.pipe.fly(), steer = onWall ? this.pipe.stick(I.steer) : I.steer; // the way down off a wall is set as you leave it
    const say = onWall ? 0 : a.free ? 0.14 * (1 - 0.7 * sat(Math.abs(a.spinRate) / 4)) : this.bend ? 0.1 : T.airSteer;
    const turn = (I.steer * say + this.bend) * h;
    const cs = Math.cos(turn), sn = Math.sin(turn), vx = v[0] * cs - v[2] * sn, vz = v[2] * cs + v[0] * sn;
    const k = 1 - T.airDrag * Math.hypot(v[0], v[1], v[2]) * h, vy = v[1] * k - T.gravity * h;
    v[0] = vx * k; v[2] = vz * k;
    const held = this.netted(c, c[1] - T.com, h);
    c[0] += v[0] * h; c[2] += v[2] * h;
    c[1] += (v[1] + vy) * 0.5 * h; v[1] = vy;
    if (held) { const e = Math.exp(-7 * h); this.caught = true; this.sinceLook = 9; a.spinRate *= e; a.flipRate *= e; this.alongNet(h); } // no more turning in there, and we come down somewhere else
    else if (!this.caught) this.yaw = Math.atan2(v[0], -v[2]);
    a.eta = Math.max(0, a.eta - h);
    if ((this.sinceLook += h) > (a.eta < 0.6 ? 0.03 : 0.12)) this.predict();

    const pitch = this.carried ? 0 : I.pitch;
    rotate(a, this.turns, steer, pitch, h);
    // Tilt a flat spin, or it looks like a turntable.
    const flat = 1 - sat(Math.abs(a.flipRate) / 2.5);
    this.cork = damp(this.cork, clamp(a.spinRate / 5, -1, 1) * T.cork * flat * smooth(0.12, 0.6, a.eta), 6, h);
    this.tricks.grab(a.t > 0.06 ? I.grab || (this.wide ? 'eagle' : null) : null, pitch > 0.4, h);

    // The frame the tricks hang on: from the slope we left to the slope we will meet.
    const s = smooth(0, 1, a.t / Math.max(a.t + a.eta, 0.01)), m = this.tmp;
    for (let i = 0; i < 3; i++) m[i] = lerp(this.launchUp[i], this.landUp[i], s);
    this.follow(this.baseUp, m, lerp(16, 5, sat(a.eta / 0.5)), h);
    set(this.up, this.baseUp);

    R.edge = this.shift = damp(R.edge, a.free ? 0 : I.steer * 0.7, 5, h);
    R.crouch = damp(R.crouch, 0, 9, h);
    R.tuck = damp(R.tuck, 0, 5, h); R.brake = damp(R.brake, 0, 8, h); this.slide = damp(this.slide, 0, 9, h);
    R.carve = damp(R.carve, 0, 14, h); R.slip = damp(R.slip, 0, 14, h);
    R.absorb = clamp(this.legs.step(a.eta < 0.28 && a.t > 0.3 ? -0.45 : -0.1, h), -1, 1); // reach for the landing
    R.wobble = Math.max(0, R.wobble - h / 0.8);

    const above = this.gapAt(c[0], c[1], c[2]);
    if (onWall) a.apex = Math.max(a.apex, this.state.pipe.over); // over the lip, not over the flat fifteen metres further down
    else a.apex = Math.max(a.apex, (this.overGap(c) ? c[1] - w.plan.at(w.plan.P, -c[2]) : above) - T.com); // the crevasse is not height
    if (this.fellInGap(c[1] - T.com) || this.obstacles(h) || this.stranded(h)) return;
    if (this.tryRail(c[0], c[1] - T.com, c[2], true)) return;
    if (above < 2.1 || (above < 7 && this.steepAt(c[0], c[2]))) this.touchdown(h);
  }

  // Never eat a jump press: a release just after the lip is still perfect, and holding on through it still pops.
  latePop() {
    const letGo = this.loading && !this.input.jump;
    if (this.pressed) { this.loading = true; this.charge = 0; }
    if (!this.loading) return;
    if (this.coyote > 0) {
      const last = this.realLip && this.coyote < 0.02;
      if (!letGo && !last) return;
      if (this.state.pipe?.flying) this.pipe.late(this.charge, letGo && this.charge > 0.12); else
      this.spring(this.charge, letGo && this.realLip && this.charge > 0.12, this.realLip);
      this.coyote = this.carried = 0; this.state.air.free = this.state.air.asked = true;
      if (this.state.air.off === 'rim') this.dropIn(); else this.predict();
      this.prewind();
      this.state.air.big = this.state.air.eta > 1.6;
    } else if (letGo) { this.loading = false; this.lateRelease = 0; } // too late for this one: remembered for the landing
  }

  // Metres to the snow: straight down, but on the walls of a superpipe to wherever it is nearest.
  gapAt(x, y, z) { return this.pipe ? this.pipe.gap(x, y, z) : y - this.world.heightAt(x, z); }
  // Where and when we come down: march the path until it meets the snow.
  predict() {
    const { c, v, path, probe: q, world: w, state: { air: a } } = this, com = T.com * 0.97;
    const turn = (by) => { const cs = Math.cos(by), sn = Math.sin(by), ox = vx; vx = vx * cs - vz * sn; vz = vz * cs + ox * sn; }; // see dropIn()
    let [x, y, z] = c, vx = v[0], vy = v[1], vz = v[2], t = 0, last = 1e3, dt = STRIDE, f = 0;
    turn(this.bend * dt / 2); // each stride is walked in the direction it has halfway
    path.clear[0] = this.gapAt(x, y, z) - com; path.n = 0;
    for (this.doomed = false; t < 9;) {
      const k = 1 - T.airDrag * Math.hypot(vx, vy, vz) * dt, ny = vy * k - T.gravity * dt;
      q[0] = x + vx * (1 + k) * 0.5 * dt; q[1] = y + (vy + ny) * 0.5 * dt; q[2] = z + vz * (1 + k) * 0.5 * dt;
      const gap = this.gapAt(q[0], q[1], q[2]) - com, lost = this.inGap(q, q[1] - T.com);
      if (lost || (gap < 0 && gap < last && t > 0.02)) {
        if (dt === STRIDE) { dt /= 8; turn(this.bend * dt * -3.5); continue; } // it is somewhere in this stride: walk through that again in small steps
        this.doomed = lost;
        f = !lost && last > 0 && last < 1e3 ? last / (last - gap) : 0;
        x += (q[0] - x) * f; z += (q[2] - z) * f; t += dt * f;
        break;
      }
      last = gap; x = q[0]; y = q[1]; z = q[2]; vx *= k; vy = ny; vz *= k; t += dt;
      if (dt === STRIDE) path.clear[++path.n] = gap;
      turn(this.bend * dt);
    }
    a.eta = path.eta = t; this.sinceLook = 0;
    a.landing[0] = x; a.landing[1] = w.heightAt(x, z); a.landing[2] = z;
    const n = this.pipe?.normal(x, y, z, this.landUp) || this.snowNormal(x, z, this.yaw, 1.3, this.landUp);
    this.impact = Math.max(0, -(vx * n[0] + (vy - T.gravity * dt * f) * n[1] + vz * n[2]));
  }

  // The light by the rider: how would it land if they let go this instant, and as what? The word stays as it is unless the whole
  // of the next moment is better, or worse, so it never flickers and never turns green for a gap too short to use. But green is
  // never left on over a fall.
  lookOut() {
    const { ghost: g, state: { air: a } } = this, was = GRADES.indexOf(a.now);
    if (was >= 0 && a.eta < T.tooLate) return;
    const is = GRADES.indexOf(this.foresee(0));
    a.lands.half = Math.round(Math.abs(g.spin) / Math.PI); a.lands.flips = Math.round(g.flip / TAU) || 0;
    if (is === was) return;
    let worst = is, best = is;
    for (let i = 1; i <= 3; i++) {
      const soon = GRADES.indexOf(this.foresee(T.steady * i / 3));
      worst = Math.min(worst, soon); best = Math.max(best, soon);
    }
    a.now = GRADES[was < 0 || (was >= SAFE && is === 0) ? is : clamp(was, worst, best)];
  }
  // Fly the rest of the jump in the head: hold on for this many seconds more, then let go of everything. It uses the very same
  // rotate(), with the stick coming back to the middle, and judges what comes of it the way land() will.
  foresee(hold) {
    const { ghost: g, path, impact, state: { air: a } } = this, { turns } = g, inPipe = !!this.pipe?.from, ny = inPipe ? 1 : this.landUp[1], steer = inPipe ? this.pipe.stick(this.input.steer) : this.input.steer, pitch = this.carried ? 0 : this.input.pitch;
    g.t = a.t; g.eta = a.eta; g.free = a.free; g.asked = a.asked; g.grab = a.grab;
    g.spin = a.spin; g.flip = a.flip; g.spinRate = a.spinRate; g.flipRate = a.flipRate;
    copyTurns(turns, this.turns);
    let back = 0; // how far the stick has come
    while (g.eta > 0) {
      const rest = g.eta % 0.025, h = g.eta > 0.6 ? (rest > 1e-4 ? rest : 0.025) : STEP, cf = Math.cos(g.flip), sf = Math.abs(Math.sin(g.flip) * Math.cos(g.spin));
      // Whatever is lowest touches first: nose or tail, head, hip.
      const reach = Math.max(T.com * cf + 0.68 * sf, 0.1 * ny - 0.8 * cf, 0.35 * ny);
      const on = path.eta - g.eta, i = Math.min(on / STRIDE | 0, path.n), t0 = i * STRIDE; // how far on the way, and between which strides
      const clear = i < path.n ? lerp(path.clear[i], path.clear[i + 1], (on - t0) / STRIDE) : path.clear[i] * g.eta / (path.eta - t0);
      if ((T.com * 0.97 + clear) * ny < reach) break;
      if ((hold -= h) < 0) { back += T.keyUp * h; g.grab = null; }
      g.t += h; g.eta -= h;
      rotate(g, turns, toward0(steer, back), toward0(pitch, back), h);
    }
    const word = this.verdict(g.flip, g.spin, g.t, impact, false);
    return FALLS[word] || this.doomed ? 'crash' : word;
  }

  // Board axes in the air, with flip, cork and spin applied. X nose, Y up, Z toe side.
  airAxes() {
    const { baseUp: U, F, S, X, Y, Z } = this, a = this.state.air;
    if (!this.pipe?.air()) this.planeAxes(this.yaw, U);
    const cf = Math.cos(a.flip), sf = Math.sin(a.flip), turn = a.spin + this.spin0 + this.slide, cs = Math.cos(turn), ss = Math.sin(turn);
    const k = this.cork, lean = Math.abs(k) * 0.65;
    let l = 0, d = 0;
    for (let i = 0; i < 3; i++) {
      const x = F[i] * cf - U[i] * sf, y = U[i] * cf + F[i] * sf; // a front flip carries the head toward travel
      Y[i] = y - x * lean + S[i] * k;                            // drop a shoulder back and into the spin
      X[i] = x * cs + S[i] * ss;
      l += Y[i] * Y[i];
    }
    l = 1 / Math.sqrt(l);
    for (let i = 0; i < 3; i++) { Y[i] *= l; d += X[i] * Y[i]; }
    l = 0;
    for (let i = 0; i < 3; i++) { X[i] -= Y[i] * d; l += X[i] * X[i]; }
    l = 1 / Math.sqrt(l);
    for (let i = 0; i < 3; i++) X[i] *= l;
    Z[0] = X[1] * Y[2] - X[2] * Y[1]; Z[1] = X[2] * Y[0] - X[0] * Y[2]; Z[2] = X[0] * Y[1] - X[1] * Y[0];
  }

  touchdown(h) {
    const { c, v, world: w, X, Y } = this, a = this.state.air;
    this.airAxes();
    let fx = c[0] - Y[0] * T.com, fz = c[2] - Y[2] * T.com;
    const fy = c[1] - Y[1] * T.com;
    if (this.scrape(fx, fy, fz, h)) return;
    fx = c[0] - Y[0] * T.com; fz = c[2] - Y[2] * T.com;
    const board = this.gapAt(fx, fy, fz);
    const nose = this.gapAt(fx + X[0] * 0.68, fy + X[1] * 0.68, fz + X[2] * 0.68);
    const tail = this.gapAt(fx - X[0] * 0.68, fy - X[1] * 0.68, fz - X[2] * 0.68);
    const head = this.gapAt(c[0] + Y[0] * 0.8, c[1] + Y[1] * 0.8, c[2] + Y[2] * 0.8) - 0.1;
    const body = this.gapAt(c[0], c[1], c[2]) - 0.35;
    const low = Math.min(board, nose, tail, head, body);
    // Still peeling off the lip, unless there is no doubt that we are going under: deep, and further down all the time. On a ramp there
    // is always doubt: its edge would throw us off and catch us again at every step.
    if (!this.cleared) {
      const under = a.t > T.peel && board < -T.under && w.deckAt(fx, fz) < 0 && -dot(v, this.snowNormal(fx, fz, this.yaw, 0.8, this.tmp)) > T.sinking;
      if (low > 0.04 || a.t > 0.3 || under) this.cleared = true; else return;
    }
    if (low > 0 || this.steepAt(fx, fz)) return; // nobody lands on a wall, see scrape()
    // The middle of the board is still over the crevasse, but if its leading end is on the far lip you made it.
    if (this.overGap(c) && w.plan.at(w.plan.P, -fz) - w.heightAt(fx, fz) > 2) {
      const s = X[2] < 0 ? 0.7 : -0.7, end = s > 0 ? nose : tail;
      if (end > 0 || end < -1.1) return;
      fx += X[0] * s; fz += X[2] * s;
    }
    const n = this.pipe?.normal(fx, fy, fz, this.tmp) || this.snowNormal(fx, fz, this.yaw, 0.8, this.tmp), impact = -dot(v, n);
    if (impact < 0 && a.t < 0.3) return;
    this.land(fx, fz, n, Math.max(0, impact));
  }

  // What coming down like this is: 'perfect' 'clean' 'sketchy', or why it is a crash: 'upside' 'sideways' 'hard'.
  verdict(flip, spin, secs, impact, grabbing) {
    const f = offFlip(flip), s = offSpin(spin), off = Math.max(f, s);
    if (f > T.flipCrash) return 'upside';
    if (s > T.spinCrash && secs > T.hop) return 'sideways';
    if (impact > T.crashImpact) return 'hard';
    const built = this.world.plan.jumps ? T.built : 0;
    if (off >= T.clean || impact > T.hardImpact + built) return 'sketchy';
    const thrown = Math.abs(spin) > 1.6 || Math.abs(flip) > 3 || this.tricks.grabbed; // nothing thrown, nothing stomped
    return off < T.perfect && impact <= T.softImpact + built && thrown && !grabbing ? 'perfect' : 'clean';
  }
  // How far out a fall was, for the advice that goes with it. + is past a good landing: let go sooner and it was yours.
  // - is short of one: that takes more air, or an earlier start. A spin comes by a good landing every half turn, so there was
  // always one to stop at. A flip only does once a turn: it is past if one is complete and the next not yet half done.
  missedBy(why) {
    const a = this.state.air, turned = Math.abs(a.flip), past = turned % TAU;
    if (why === 'sideways') return Math.abs(a.spin) % Math.PI;
    return why === 'hard' ? 0 : turned > TAU && past < Math.PI ? past : past - TAU;
  }

  land(x, z, n, impact) {
    const R = this.state, a = R.air, { v, p } = this; let quality = this.verdict(a.flip, a.spin, a.t, impact, !!a.grab);
    if (FALLS[quality] && !(this.caught && quality !== 'upside')) { this.crash('ground', impact, 0, 0, quality, this.missedBy(quality)); return; } // a net has broken the fall
    if (this.scraped || this.caught) quality = 'sketchy';

    const air = a.t, height = a.apex;
    this.hold(lerp(18, 9, sat(Math.max(offFlip(a.flip), offSpin(a.spin)) / 0.9)));
    this.setMode('ground');
    R.isSwitch = Math.abs(wrapPi(a.spin + this.spin0)) > Math.PI / 2; // nearer to backwards
    p[0] = x; p[1] = this.world.heightAt(x, z); p[2] = z;
    set(this.N, n); set(this.up, n);
    const vn = dot(v, n);
    for (let i = 0; i < 3; i++) v[i] -= n[i] * vn;
    const speed = Math.hypot(v[0], v[1], v[2]);
    let k = 1 - 0.014 * Math.max(0, impact - 7);
    if (quality === 'sketchy') { k *= 0.84; R.wobble = 1; } else if (quality === 'perfect') k *= (speed + 1.8) / Math.max(speed, 1);
    for (let i = 0; i < 3; i++) v[i] *= k;
    this.yaw = clamp(this.caught ? this.yaw : Math.atan2(v[0], -v[2]), -T.maxHeading, T.maxHeading);
    this.vyPeak = v[1]; this.kick = 0; this.slide = 0; this.jolt = 0;
    this.legs.v += impact * 1.5;
    const wall = this.pipe?.landed({ quality, air }) || 0;
    if (this.scraped || this.caught) this.tricks.letGo(); // whatever it was going to be, it ended against the rock, or in the net
    else this.tricks.land({ quality, air, height, wasSwitch: this.wasSwitch, minor: air < 0.45, wall });
    this.bus.emit('land', { quality, impact, air, height, off: a.off, wall });
    this.clearAir();
    // A jump pressed on the way down is still wanted.
    if (this.loading) this.charge = 0.15;
    else if (this.lateRelease < T.buffer) { this.queued = { charge: 0.2, perfect: false, t: 0 }; this.pop(); }
  }

  // --- Rails and logs ------------------------------------------------------------------------------------
  // Generous: anywhere near it and heading along it, you are on.
  tryRail(x, y, z, flying) {
    const { v, state: R } = this, vh = Math.hypot(v[0], v[2]);
    if (vh < 3) return false;
    for (let i = 0; i < this.rails.length; i++) {
      const r = this.rails[i];
      if (z > r.z + 2 || z < r.zEnd - 1 || (r === this.noRail && this.noRailT > 0)) continue;
      const dx = x - r.x, dz = z - r.z, along = Math.max(0, dx * r.fx + dz * r.fz), off = dz * r.fx - dx * r.fz;
      if (Math.abs(off) > 1.3 || along > r.len2 - 1 || v[0] * r.fx + v[2] * r.fz < vh * 0.8) continue;
      const up = y - railHeight(r, along); // how far above the rail the board is
      if (flying) {
        if (up > 0.3 || up < -0.9 || v[1] - railSlope(r, along) * vh > 1.5 || Math.abs(wrapPi(R.air.flip)) > 1.2) continue;
      } else if (along < 4.5 ? up < -0.62 : up < -1.15 || Math.abs(off) > 0.3) continue; // roll on at the start, hop up anywhere else you cross it
      this.mount(r, along, flying);
      return true;
    }
    return false;
  }
  mount(r, along, flying) {
    const R = this.state, a = R.air, { v } = this, vh = Math.hypot(v[0], v[2]);
    this.hold(11);
    if (flying) {
      // The trick lands on the rail. Sideways counts: that is a boardslide.
      const total = wrapPi(a.spin + this.spin0), across = Math.abs(Math.sin(total)) > 0.7, stance = R.isSwitch ? -1 : 1;
      const air = a.t, height = a.apex, impact = Math.max(0, railSlope(r, along) * vh - v[1]);
      this.slide = across ? sign(Math.sin(total)) * stance * Math.PI / 2 : 0;
      if (!across) R.isSwitch = Math.abs(total) > Math.PI / 2;
      this.tricks.land({ quality: 'clean', air, height, wasSwitch: this.wasSwitch, minor: true });
      this.legs.v += impact * 1.2;
      this.bus.emit('land', { quality: 'clean', impact, air, height, off: a.off });
    }
    this.clearAir();
    set(this.baseUp, this.up); this.slideTo = this.slide; this.slideV = 0; this.jolt = 0;
    this.rail = r; this.railA = along; this.queued = null; this.coyote = 0; this.press = 0;
    this.railSpeed = Math.max(6, v[0] * r.fx + v[2] * r.fz);
    this.setMode('grind');
    this.styles = { '50-50': 0, boardslide: 0, nosepress: 0, tailpress: 0 };
    Object.assign(R.grind, { kind: r.kind, t: 0, style: Math.abs(this.slide) > 1 ? 'boardslide' : '50-50', balance: 0, left: 1 });
    this.ridePoint();
    this.bus.emit('grindStart', { kind: r.kind, style: R.grind.style, t: 0 });
  }
  // Put the board on the rail at railA, moving along it.
  ridePoint() {
    const { rail: r, p, v, N } = this, m = railSlope(r, this.railA), k = 1 / Math.hypot(1, m), s = this.railSpeed * k;
    p[0] = r.x + r.fx * this.railA; p[2] = r.z + r.fz * this.railA;
    p[1] = railHeight(r, this.railA);
    v[0] = r.fx * s; v[1] = m * s; v[2] = r.fz * s;
    N[0] = -r.fx * m * k; N[1] = k; N[2] = -r.fz * m * k;
    this.yaw = Math.atan2(r.fx, -r.fz);
  }
  grind(h) {
    const R = this.state, I = this.input, G = R.grind, r = this.rail;
    this.jump(h, this.railSpeed);
    if (R.mode !== 'grind') { this.air(h); return; }
    const m = railSlope(r, this.railA), k = 1 / Math.hypot(1, m);
    this.railSpeed += (-T.gravity * (m * k + 0.012) - T.drag * 0.8 * this.railSpeed * this.railSpeed) * h;
    if (R.boosting) this.railSpeed += T.boostPush * sat((T.boostTop - this.railSpeed) / 14) * h;
    this.railSpeed = Math.max(this.railSpeed, 6);
    this.railA += this.railSpeed * k * h;
    G.t += h; G.left = sat(1 - this.railA / r.len2);

    // Lean for a boardslide, push or pull for a press. It swings back to straight just before the end.
    const ending = (r.len2 - this.railA) / this.railSpeed < 0.19;
    const want = !ending && Math.abs(I.steer) > 0.35 ? sign(I.steer) * Math.PI / 2 : 0;
    this.slideTo = damp(this.slideTo, want, 22, h);
    this.slideV += (484 * (this.slideTo - this.slide) - 44 * this.slideV) * h; this.slide += this.slideV * h;
    this.press = damp(this.press, want || this.loading ? 0 : I.pitch, 9, h);
    const style = Math.abs(this.slide) > 0.9 ? 'boardslide' : this.press > 0.4 ? 'nosepress' : this.press < -0.4 ? 'tailpress' : '50-50';
    this.styles[style] += h;
    G.style = style;
    G.balance = Math.sin(G.t * 5.1) * 0.45 + Math.sin(G.t * 8.7 + 1) * 0.25;

    this.ridePoint();
    this.follow(this.baseUp, this.N, 26, h); this.follow(this.up, this.baseUp, 26, h); // twice over, so a kink bends you rather than kicks you
    this.vyPeak = this.v[1];
    R.edge = this.shift = damp(R.edge, 0, 8, h); R.carve = damp(R.carve, 0, 12, h); R.slip = damp(R.slip, 0, 12, h);
    R.tuck = damp(R.tuck, 0, 8, h); R.brake = damp(R.brake, 0, 8, h);
    R.surface = r.kind === 'rail' || r.kind === 'kink' ? 'metal' : 'wood'; R.powder = 0;
    R.absorb = clamp(this.legs.step(0.12, h), -1, 1);
    if (this.queued && (this.queued.t += h) > T.earlyTime + 0.1) this.pop();
    else if (this.railA >= r.len2 - 0.05) this.takeoff();
  }
  leaveRail() {
    const G = this.state.grind;
    this.noRail = this.rail; this.noRailT = 0.8; this.rail = null;
    this.tricks.grind(G.kind, this.styles, G.t);
    this.bus.emit('grindEnd', { kind: G.kind, style: G.style, t: G.t });
  }

  // --- Gates ---------------------------------------------------------------------------------------------------
  // Did this frame take us over the line of a gate? On the snow or high above it, however fast: what counts is where the way
  // from the last frame to this one crosses.
  passGates() {
    const { gates, gateDone, was, state: { mode } } = this, at = mode === 'air' ? this.c : this.p, d = -at[2];
    if (mode === 'crash') return; // tumbling through one is no way to take it
    for (let i = this.nextGate; i < gates.length && gates[i].d < d + 12; i++) {
      if (gateDone[i]) continue;
      const g = gates[i], past = (q) => (q[0] - g.x) * g.nz - (q[2] - g.z) * g.nx, s0 = past(was), s1 = past(at);
      if (s0 < 0 && s1 >= 0) {
        const t = s0 / (s0 - s1), off = (lerp(was[0], at[0], t) - g.x) * g.nx + (lerp(was[2], at[2], t) - g.z) * g.nz;
        if (Math.abs(off) < g.w / 2 + T.pole) { gateDone[i] = 1; this.tricks.gate(g, clamp(off / (g.w / 2), -1, 1)); }
      }
      if (!gateDone[i] && d > g.d + 2.5) { gateDone[i] = 1; if (!this.otherLane(g, at[0])) this.tricks.missGate(g); }
    }
    while (gateDone[this.nextGate]) this.nextGate++;
    set(was, at);
  }
  // Where two strings run side by side, only the one you are on can be missed.
  otherLane(g, x) { return this.gates.some((o) => o.run !== g.run && Math.abs(o.d - g.d) < 20 && Math.abs(o.x - x) < Math.abs(g.x - x)); }

  // --- Walls of rock ---------------------------------------------------------------------------------------
  // Is the ground at x, z too steep to stand on? If so rock is how steep it is, and rx, rz the level way out of it. The crevasse and
  // the superpipe have rules of their own.
  steepAt(x, z) {
    const w = this.world, e = 0.5, { gap } = w.plan, sp = w.plan.superpipe, d = -z;
    if ((gap && d > gap.d0 - 8 && d < gap.d1 + 8) || (sp && d > sp.top - 26 && d < sp.d1 + 26)) return false;
    const gx = w.terrainAt(x + e, z) - w.terrainAt(x - e, z), gz = w.terrainAt(x, z + e) - w.terrainAt(x, z - e), s = Math.hypot(gx, gz);
    if (s < T.wall) return false;
    this.rock = s; this.rx = -gx / s; this.rz = -gz / s;
    return true;
  }
  // Would going there from height y be riding into a wall? The nose of the board finds out first: the snow piled up at its foot would
  // otherwise turn us along it before we ever got there.
  wallAt(x, z, y) {
    const { v } = this, k = 0.7 / Math.max(Math.hypot(v[0], v[2]), 0.1);
    return this.rises(x + v[0] * k, z + v[2] * k, y) || this.rises(x, z, y);
  }
  rises(x, z, y) { return this.steepAt(x, z) && this.v[0] * this.rx + this.v[2] * this.rz < 0 && this.world.terrainAt(x, z) > y; }
  // Straight into it you fall. Otherwise you go along it, and it takes speed off you for as long as you lean on it. The first touch
  // costs most.
  meetWall(h) {
    const { v, rx, rz, state: R } = this, into = -(v[0] * rx + v[2] * rz), speed = Math.hypot(v[0], v[2]), square = into / Math.max(speed, 0.1), first = this.brushT <= 0;
    if (R.immune <= 0 && into > T.hitSpeed && square > T.hitSquare) { this.crash('wall', into, rx, rz); return true; }
    if (first) this.hold(9);
    let tx = -rz, tz = rx; // along it, the way we were going, and down the hill if there is no telling
    if (v[0] * tx + v[2] * tz < (square > 0.98 ? 1e9 * tz : 0)) { tx = -tx; tz = -tz; }
    const on = Math.max((v[0] * tx + v[2] * tz) * (first ? 1 - 0.3 * square : 1) - T.scrape * h, Math.min(speed, 1.6));
    v[0] = tx * on + rx * 0.8; v[2] = tz * on + rz * 0.8;
    if (v[2] > 0) v[2] *= 0.3; // never sent back up the hill
    this.faceTravel();
    if (first && speed > 3 && R.immune <= 0) { this.brushT = 0.25; R.wobble = Math.max(R.wobble, 0.6); }
    return false;
  }
  // The same in the air: out of the rock again, and off it. There is nothing to stand on, so on we fall. x, y, z: the board.
  scrape(x, y, z, h) {
    const { c, v, world: w } = this;
    for (let i = 0; i < 4; i++) {
      let under = w.terrainAt(x, z) - y, at = 0;
      const foot = w.terrainAt(c[0], c[2]) - c[1] + T.com;
      if (foot > under) { under = foot; at = 1; }
      if (under <= 0 || !(at ? this.steepAt(c[0], c[2]) : this.steepAt(x, z))) return false;
      const { rock: s, rx, rz } = this;
      if (!i) {
        this.scraped = true;
        if (v[0] * rx + v[2] * rz < 0 && this.meetWall(h)) return true;
        const vn = ((v[0] * rx + v[2] * rz) * s + v[1]) / (s * s + 1); // and what comes down on it from above
        if (vn < 0) { v[0] -= rx * s * vn; v[1] -= vn; v[2] -= rz * s * vn; this.sinceLook = 9; }
      }
      const out = Math.min(under / s, 0.7) + 0.02;
      c[0] += rx * out; c[2] += rz * out; x += rx * out; z += rz * out;
    }
    return false;
  }

  // --- Nets --------------------------------------------------------------------------------------------------
  // About to go from `from` where v leads: does a safety net have hold of us? It gives, but the further in we are and the faster, the harder it holds: whatever it
  // takes to have come to rest across it within netGive. So nobody is thrown through one, however fast, and nobody is stopped dead or knocked over by
  // one either: what we do along it is ours to keep, but for some rubbing. Then it puts us back out on our own side. foot: how high the board is.
  // Which side that is we know from before we got there, and it stays that way until we are past the end of the net, or over it.
  netted(from, foot, h) {
    const { net: n, v, world: w, state: R } = this, step = Math.hypot(v[0], v[2]) * h, near = 2 + step, x = from[0], z = from[2];
    if (!n.by) {
      for (const q of w.nets || []) {
        const { box: b } = q; if (x < b[0] - near || x > b[1] + near || z < b[2] - near || z > b[3] + near) continue;
        besideNet(q, x, z, n); if (Math.abs(n.off) > near || this.overNet(q, foot)) continue;
        n.by = q; n.side = n.off < 0 ? -1 : 1; n.deep = T.body - n.off * n.side; break;
      }
      if (!n.by) return false;
    }
    besideNet(n.by, x + v[0] * h, z + v[2] * h, n);
    const off = n.off * n.side, was = n.deep;
    if (n.past || off > near + 0.5 || this.overNet(n.by, foot + v[1] * h)) { this.leaveNet(); return false; } // as high as the board will be by then: down a steep hill that is much lower
    n.deep = T.body - off;
    if (n.deep <= 0) { if (was > 0) this.dent(0); return false; }
    const nx = n.nx * n.side, nz = n.nz * n.side, into = -(v[0] * nx + v[2] * nz), first = was <= 0;
    const pull = into > 0 ? Math.max(T.netSoft, into * into / (2 * Math.max(T.netGive - was, 0.02))) : T.netSoft / 2, take = Math.min(pull * h, into + T.netOut + T.netBack * n.deep);
    if (take > 0) {
      v[0] += nx * take; v[2] += nz * take;
      const on = v[2] * nx - v[0] * nz, rub = sign(on) * Math.min(Math.abs(on), Math.max(0, Math.min(take, into)) * T.netRub * sat(into / T.netLean));
      v[0] += nz * rub; v[2] -= nx * rub;
    }
    this.dent(n.deep);
    if (first && into > 2.5 && this.brushT <= 0) {
      this.brushT = 0.25;
      if (R.mode !== 'crash') R.wobble = Math.max(R.wobble, sat(into / 9));
      // As soft as the padding of a leg. But what it shakes loose lies at its foot, where snow comes off anything else from several metres above y.
      this.bus.emit('brush', { x: n.x, y: w.terrainAt(n.x, n.z) - 2 - 1.5 * sat(into / 13), z: n.z, strength: sat(into / 13), what: 'leg' });
    }
    return true;
  }
  // Clear of its upper rope, or as good as: a board slides over that.
  overNet(net, foot) { return foot > -Infinity && foot > this.world.terrainAt(this.net.x, this.net.z) + net.high - 0.25; }
  leaveNet() { if (this.net.deep > 0) this.dent(0); this.net.by = null; this.net.deep = 0; }
  // The board comes round until it points along the net and a little away from it, down the hill if there is no telling which way we were going. The wings of
  // the finish stand at a slant, and whoever comes straight across the run into one is on their way up along it: they are there to lead them down to the arch.
  alongNet(h) {
    const { net: n, v } = this, nx = n.nx * n.side, nz = n.nz * n.side, on = v[2] * nx - v[0] * nz, up = on * nx > 0 && Math.abs(nx) > 0.5;
    const way = Math.abs(on) > (up ? T.netUp : 0.5) ? sign(on) : nx > 0 ? -1 : 1;
    if (Math.sin(this.yaw) * nx - Math.cos(this.yaw) * nz < 0.08) this.yaw += wrapPi(Math.atan2(nx * 0.1 - nz * way, -nz * 0.1 - nx * way) - this.yaw) * ease(T.netTurn, h);
  }
  // For whoever draws it. There are a few of these to share; whoever is in deepest gets one.
  dent(deep) {
    const { dents } = this.world, n = this.net; if (!dents) return;
    let mine = null; for (const o of dents) if (o.by === n) mine = o;
    if (!mine) { if (!deep) return; for (const o of dents) if (!mine || o.deep < mine.deep) mine = o; if (mine.held && mine.deep > deep) return; }
    mine.by = deep > 0 ? n : null; mine.held = deep > 0;
    if (deep > 0) { mine.x = n.x; mine.z = n.z; mine.nx = -n.nx * n.side; mine.nz = -n.nz * n.side; mine.deep = deep; }
  }
  // Where to pull up after the line: the middle, or our place beside it, on this side of the nets. Whoever came in outside them just rides on out there.
  goal(d) {
    const { world: w, p, aside } = this, mid = w.plan.at(w.plan.cx, d + 20), room = w.penAt ? w.penAt(d + 20) : Infinity, u = p[0] - w.plan.at(w.plan.cx, d);
    if (w.penAt && Math.abs(u) > w.penAt(d)) return mid + sign(u) * Math.max(Math.abs(u), room < 99 ? room + 3 : 0);
    return mid + clamp(w.lineX(d + 20) + aside * 2.4 - mid, 2 - room, room - 2);
  }

  // --- Things to hit ---------------------------------------------------------------------------------------
  obstacles(h) {
    const { hit, world: w, state: R, v } = this, body = R.mode === 'air' ? this.c : this.p;
    hit.kind = null; hit.deep = 0; hit.who = null;
    this.footY = R.mode === 'air' ? this.c[1] - T.com : this.p[1];
    w.treesNear(body[0], body[2], 0.9, this.onTree);
    w.rocksNear(body[0], body[2], 4.4, this.onRock);
    this.touchPosts(body);
    this.touchMovers(body);
    if (!hit.kind) return false;
    if (hit.who) return this.meet(body);

    let nx = body[0] - hit.x, nz = body[2] - hit.z;
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const into = -(v[0] * nx + v[2] * nz), speed = Math.hypot(v[0], v[2]), square = into / Math.max(speed, 0.1); // 1 = head on
    const leg = hit.kind === 'leg', soft = leg && (this.world.plan.lessons?.length || into < T.padSpeed || square < T.padSquare); // beginners always bounce off
    if (R.immune <= 0 && into > T.hitSpeed && square > T.hitSquare && !soft) { this.crash(leg ? 'post' : hit.kind, into, nx, nz); return true; }
    if (leg) { this.shove(body, nx, nz, l, speed, square); return false; }
    // A glance: it shoulders you aside and you carry on. At speed that only bends your line a little; slower, or against
    // something wide, you end up sliding right round it.
    const push = Math.min(hit.deep, 0.12 + speed * h * 0.5), first = this.brushT <= 0;
    if (first && into > 0) this.hold(9);
    body[0] += nx * push; body[2] += nz * push;
    if (into <= 0) return false;
    let tx = -nz, tz = nx;
    const s = sign(v[0] * tx + v[2] * tz || (w.lineX(-body[2]) - body[0]) * tx), bend = lerp(1, T.glance, sat((speed - 6) / 9));
    tx = lerp(v[0] / Math.max(speed, 0.1), tx * s, bend); tz = lerp(v[2] / Math.max(speed, 0.1), tz * s, bend);
    const k = Math.max(speed * (first ? 1 - 0.3 * square : 1), 1.6) / (Math.hypot(tx, tz) || 1);
    v[0] = tx * k + nx * 0.8 * bend; v[2] = tz * k + nz * 0.8 * bend;
    if (v[2] > 0) v[2] *= 0.3; // never sent back up the hill
    this.faceTravel();
    if (first && speed > 3 && R.immune <= 0) {
      this.brushT = 0.25; R.wobble = Math.max(R.wobble, 0.6);
      if (hit.kind !== 'rock') this.thump();
    }
    return false;
  }
  // Through the branches of a tree, against the padded leg of a sign, or along something hard.
  thump() { const { hit: { x, z, kind } } = this; this.bus.emit('brush', { x, y: this.footY + 1.2, z, strength: 1, what: kind }); }
  // Off the padding of a leg, l metres from its middle: out to the nearer side, a little slower, and on your way.
  shove(body, nx, nz, l, speed, square) {
    const { v, hit, state: R } = this, dx = v[0] / Math.max(speed, 0.1), dz = v[2] / Math.max(speed, 0.1), off = l * (nz * dx - nx * dz), along = l * (nx * dx + nz * dz);
    const side = Math.abs(off) > 0.04 ? sign(off) : sign((body[0] - this.world.lineX(-body[2])) * dz) || 1; // dead centre: back towards the line
    const need = Math.sqrt(Math.max(0, (l + hit.deep) ** 2 - along * along)) - off * side, push = Math.min(need, 0.15) * side, first = this.brushT <= 0;
    if (first) this.hold(9);
    body[0] -= dz * push; body[2] += dx * push;
    if (!first) return;
    const keep = 1 - 0.25 * Math.max(square, 0), aside = side * Math.min(T.shove, 1 + speed * 0.4);
    v[0] = v[0] * keep - dz * aside; v[2] = v[2] * keep + dx * aside;
    this.faceTravel();
    this.brushT = 0.25;
    if (R.immune <= 0) { R.wobble = 1; if (speed > 3) this.thump(); }
  }
  touch(kind, x, z, deep, who = null) {
    const { hit } = this;
    if (deep > hit.deep) { hit.kind = kind; hit.x = x; hit.z = z; hit.deep = deep; hit.who = who; }
  }
  touchMovers(body) {
    for (const m of this.movers) {
      const dx = m.x - body[0], dz = m.z - body[2], r = m.r + T.body;
      if (m !== this.self && dx < r && dx > -r && dz < r && dz > -r && this.footY < m.y + m.tall && this.footY > m.y - 2) this.touch(m.kind, m.x, m.z, r - Math.hypot(dx, dz), m);
    }
  }
  // Ran into somebody, or they into us: what counts is how fast we closed in on each other. `throws` is how much of that it takes to be
  // knocked down, anything less and both step aside. They hear of it through hit(), whichever it was.
  meet(body) {
    const { hit, v, state: R } = this, m = hit.who, dx = body[0] - hit.x, dz = body[2] - hit.z, l = Math.hypot(dx, dz) || 1, nx = dx / l, nz = dz / l;
    const wx = v[0] - m.vx, wz = v[2] - m.vz, into = -(wx * nx + wz * nz), speed = Math.hypot(v[0], v[2]), first = this.brushT <= 0;
    const thrown = R.immune <= 0 && into > m.throws && into > T.bodySquare * Math.hypot(wx, wz);
    if (into > 0 && (first || thrown)) m.hit?.(this, into, thrown);
    if (thrown) { this.crash(m.kind, into, nx, nz); return true; }
    if (first && into > 0) this.hold(9);
    body[0] += nx * hit.deep; body[2] += nz * hit.deep;
    if (into <= 0) return false;
    const out = into * 0.6 + 0.8;
    v[0] += nx * out; v[2] += nz * out;
    if (v[2] > 0) v[2] *= 0.3;
    if (speed > 1) this.faceTravel();
    if (first) { this.brushT = 0.25; if (R.immune <= 0) { R.wobble = Math.max(R.wobble, 0.8); if (into > 2) this.bus.emit('brush', { x: hit.x, y: this.footY + 1.2, z: hit.z, strength: 1, what: m.kind }); } }
    return false;
  }
  touchTree(i, q) {
    const D = this.world.trees.data, o = i * 8, tall = D[o + 3];
    if (this.footY > D[o + 1] + tall * 0.85) return;
    if (D[o + 5] === TREE.SAPLING) this.throughSapling(i, q, o);
    else this.touch('tree', D[o], D[o + 2], trunkRadius(tall) + 0.22 - Math.sqrt(q));
  }
  // Young trees bend. They cost a little speed and make a mess, that is all.
  throughSapling(i, q, o) {
    if (q > 0.3 || this.seen(i)) return;
    this.remember(i);
    if (this.state.immune > 0) return;
    const D = this.world.trees.data;
    this.v[0] *= 0.9; this.v[2] *= 0.9; this.state.wobble = Math.max(this.state.wobble, 0.45);
    this.bus.emit('brush', { x: D[o], y: D[o + 1] + 1, z: D[o + 2], strength: 1 });
  }
  touchRock(i, q) {
    const D = this.world.rocks.data, o = i * 8, r = D[o + 3], y = Math.max(0, (this.footY + 0.1 - D[o + 1]) / (r * D[o + 6])), e = y * y;
    if (y < 0.97) this.touch('rock', D[o], D[o + 2], r * Math.sqrt(1 - (r > 2.6 ? e * e : e)) * 0.94 + 0.16 - Math.sqrt(q)); // the ones like huts have shoulders
  }
  touchPosts(body) {
    const P = this.world.posts;
    for (let i = 0; i < P.length; i += 4) {
      const dz = P[i + 2] - body[2], dx = P[i] - body[0], r = P[i + 3] + 0.22;
      if (dz < r && dz > -r && dx < r && dx > -r && this.footY < P[i + 1] + T.postTall) this.touch(P[i + 3] < T.pad ? 'leg' : 'post', P[i], P[i + 2], r - Math.hypot(dx, dz));
    }
  }

  // Close calls are counted once each, at the moment you are past.
  closeCalls(dt) {
    const R = this.state;
    if ((R.mode !== 'ground' && R.mode !== 'air') || R.immune > 0) return;
    const body = R.mode === 'air' ? this.c : this.p;
    this.footY = R.mode === 'air' ? this.c[1] - T.com : this.p[1];
    this.behind = Math.max(1.6, R.speed * dt * 1.3);
    this.world.treesNear(body[0], body[2], 3.4, this.onNearTree);
    this.world.rocksNear(body[0], body[2], 5.5, this.onNearRock);
    for (const m of this.movers) if (m !== this.self) this.passMover(m);
  }
  // Going by somebody who is out here too. Not again for a while: they may be going the same way.
  passMover(m) {
    if (this.state.time - (this.met.get(m) ?? -9) < 4 || Math.abs(m.x - this.p[0]) > 8 || Math.abs(m.z - this.p[2]) > 8 || this.footY > m.y + m.tall + 1) return;
    const gap = this.goingPast(m.x, m.z, m.r + 0.2);
    if (gap < 0 || gap > (m.near ?? 1.6)) return;
    this.met.set(m, this.state.time);
    this.tricks.near(m.kind, gap, this.sideOf, this.state.speed);
  }
  seen(i) { for (let k = 0; k < this.passed.length; k++) if (this.passed[k] === i) return true; return false; }
  remember(i) { this.passed[this.passedAt] = i; this.passedAt = (this.passedAt + 1) % this.passed.length; }
  // Metres of daylight between us and something that has just gone by, else -1.
  goingPast(x, z, r) {
    const { v } = this, body = this.state.mode === 'air' ? this.c : this.p, vh = Math.hypot(v[0], v[2]);
    const dx = x - body[0], dz = z - body[2], ahead = (dx * v[0] + dz * v[2]) / Math.max(vh, 1);
    if (vh < 9 || ahead > 0 || ahead < -this.behind) return -1;
    const across = (dz * v[0] - dx * v[2]) / vh;
    this.sideOf = across >= 0 ? 1 : -1;
    return Math.max(0, Math.abs(across) - r);
  }
  passTree(i) {
    const D = this.world.trees.data, o = i * 8, tall = D[o + 3];
    if (D[o + 5] === TREE.SAPLING || this.footY > D[o + 1] + tall * 0.9 || this.seen(i)) return;
    const gap = this.goingPast(D[o], D[o + 2], trunkRadius(tall) + 0.2);
    if (gap < 0 || gap > 1.9) return;
    this.remember(i);
    if (gap < 1.3) {
      const y = Math.min(this.footY + 1.3, D[o + 1] + tall * 0.6), strength = lerp(0.9, 0.25, gap / 1.3) * sat(this.state.speed / 18);
      this.bus.emit('brush', { x: D[o], y, z: D[o + 2], strength });
    }
    this.tricks.near('tree', gap, this.sideOf, this.state.speed);
  }
  passRock(i) {
    const D = this.world.rocks.data, o = i * 8, r = D[o + 3];
    if (r < 0.7 || this.footY > D[o + 1] + r * D[o + 6] + 1 || this.seen(i + 1e6)) return;
    const gap = this.goingPast(D[o], D[o + 2], Math.max(r * 0.9, r - 0.25));
    if (gap < 0 || gap > 1.5) return;
    this.remember(i + 1e6);
    this.tricks.near('rock', gap, this.sideOf, this.state.speed);
  }

  overGap(at) {
    const { gap } = this.world.plan;
    return !!gap && -at[2] > gap.d0 - 3 && -at[2] < gap.d1 + 3 && Math.abs(at[0] - gap.x) < gap.u1;
  }
  // Over the crevasse and below the snow line: either on the way down it, or about to meet the far wall.
  inGap(at, y) {
    if (!this.overGap(at)) return false;
    const { plan } = this.world, d = -at[2], under = plan.at(plan.P, d) - y;
    if (under < 1.1) return false;
    const [, far, depth] = plan.gap.edge(at[0]);
    return depth > 0 && (under >= 4.5 || d >= far - 0.4);
  }
  fellInGap(y) {
    if (!this.inGap(this.state.mode === 'air' ? this.c : this.p, y)) return false;
    this.crash('gap', Math.max(6, -this.v[1]));
    return true;
  }
  // Guards, not features: nobody should ever leave the mountain or be stuck on it. At rest in a hollow, there is nothing to wait for. Nor is there between two
  // stones, where the hill goes on pushing and they push back: 20 km/h on the clock, and on the same spot. So go by how far we have really come. But a net
  // is about to let go of whoever is slow in there, and whoever has the brake on is slow because they want to be: there the clock stands still.
  stranded(h) {
    const { ago } = this, body = this.state.mode === 'air' ? this.c : this.p, d = -body[2], k = ease(4, h); let far = 0;
    for (let i = 0; i < 3; i++) { ago[i] += (body[i] - ago[i]) * k; far += (body[i] - ago[i]) ** 2; }
    if (d > this.stuckD + 4 || d < this.stuckD - 60) { this.stuckD = d; this.stuckT = 0; }
    else this.stuckT += h * (this.state.brake > 0.3 ? 0 : far < 0.25 && !this.net.by ? 3 : 1); // half a metre in a quarter of a second: 2 m/s
    if (Math.abs(body[0]) < 232 && d < 3930 && this.stuckT < 6) return false;
    this.respawn(d + 2);
    return true;
  }

  // --- Crashing ----------------------------------------------------------------------------------------------
  // nx, nz: the way back from whatever we hit. why, by: what was wrong with a landing, see verdict() and missedBy().
  crash(what, impact, nx = 0, nz = 0, why = null, by = 0) {
    const R = this.state, { v, c, tmp: n } = this, r = this.rand;
    this.publishPose(0);
    const up = qrot(R.q, UP), speed = Math.hypot(v[0], v[1], v[2]);
    for (let i = 0; i < 3; i++) c[i] = R.pos[i] + up[i] * T.com;
    this.tumbleQ = R.q.slice();
    if (nx || nz) { // ran into something: stopped dead, thrown off to one side
      const vn = v[0] * nx + v[2] * nz;
      v[0] = (v[0] - nx * vn) * 0.55 - nx * vn * 0.22; v[2] = (v[2] - nz * vn) * 0.55 - nz * vn * 0.22;
      v[1] = Math.max(v[1] * 0.3, 0) + 2 + Math.min(speed * 0.07, 2.4);
    } else if (what === 'ground') { // n is still the slope we came down on
      const vn = dot(v, n);
      for (let i = 0; i < 3; i++) v[i] = (v[i] - n[i] * vn * 1.25) * 0.82;
    }
    this.setMode('crash');
    R.crash.t = 0; R.crash.what = what; R.crash.impact = impact;
    // Mostly head over heels along the way we were going, with a twist so no two look alike.
    const yaw = Math.atan2(v[0], -v[2]);
    this.axis = norm([Math.cos(yaw) + r.range(-0.4, 0.4), r.range(-0.55, 0.55), Math.sin(yaw) + r.range(-0.4, 0.4)]);
    R.crash.spin = this.tumbling = clamp(speed * 0.42, 4, 10) * (what === 'ground' ? sign(R.air.flipRate || 1) : 1);
    this.loading = false; this.charge = 0; this.queued = null; this.coyote = 0; this.rail = null; this.off.t = 9;
    this.tricks.crash(); this.pipe?.fell();
    if (R.boosting) { R.boosting = false; this.bus.emit('boostEnd', {}); }
    this.bus.emit('crash', { what, impact, why, by });
  }
  // An avalanche going v metres a second has them: it takes them along, and nobody gets up from that by themselves.
  sweep(v) { if (this.state.mode !== 'crash') this.crash('slide', 9); else this.state.crash.what = 'slide'; this.swept = v; this.tossed = 0; }
  // It has gone on without them. They sit where it left them, up to the waist in snow.
  dugOut() { this.swept = 0; this.respawn(this.state.d); this.v.fill(0); this.sit('sit'); }

  tumble(h) {
    const R = this.state, { c, v, world: w, tmp: n, rand: r } = this, C = R.crash;
    C.t += h;
    this.netted(c, c[1] - T.com, h);
    c[0] += v[0] * h; c[1] += v[1] * h - 0.5 * T.gravity * h * h; c[2] += v[2] * h; v[1] -= T.gravity * h;
    const speed = Math.hypot(v[0], v[1], v[2]);
    this.tumbling = damp(this.tumbling, sign(this.tumbling) * Math.min(Math.abs(this.tumbling), speed * 0.62), 3.5, h);
    C.spin = this.tumbling;
    this.tumbleQ = qnorm(qmul(qaxis(this.axis, -this.tumbling * h), this.tumbleQ));
    // Rest the body on the snow at whatever height its attitude needs: standing, lying, upside down.
    const up = qrot(this.tumbleQ, UP), ground = w.heightAt(c[0], c[2]);
    this.snowNormal(c[0], c[2], 0, 0.8, n);
    const lift = dot(up, n), need = 0.3 + (lift > 0 ? 0.6 * lift : -0.32 * lift), under = ground + need - c[1];
    if (under > 1.4) { // ran into a wall of snow: drop back from it
      v[0] *= -0.25; v[2] *= -0.25; c[0] += v[0] * h * 2; c[2] += v[2] * h * 2;
    } else if (under > 0) {
      c[1] += under * ease(40, h);
      const vn = dot(v, n);
      if (vn < 0) for (let i = 0; i < 3; i++) v[i] -= n[i] * vn * (vn < -3 ? 1.32 : 1);
      const k = Math.exp(-1.15 * h) * Math.max(0, 1 - 5 * h / Math.max(speed, 0.5));
      v[0] *= k; v[1] *= k; v[2] *= k;
    }
    R.edge = damp(R.edge, 0, 8, h); R.crouch = damp(R.crouch, 0, 8, h); R.absorb = damp(R.absorb, 0, 6, h);
    R.tuck = damp(R.tuck, 0, 8, h); R.brake = damp(R.brake, 0, 8, h); R.carve = 0;
    R.slip = under > 0 ? sat(speed / 14) : damp(R.slip, 0, 8, h);
    c[0] = clamp(c[0], -236, 236);
    if (this.swept && under > -0.1 && C.t > this.tossed) { v[1] += r.range(1.4, 3.2); v[0] += r.range(-3, 3); this.tumbling = clamp(speed * 0.55, 5, 9) * sign(this.tumbling); this.tossed = C.t + r.range(0.22, 0.42); } // it is no slide on a smooth slope: what is under them rolls over
    if (this.swept) { v[2] += (-this.swept * 0.8 - v[2]) * ease(2.2, h); v[0] *= Math.exp(-h); return; }
    if ((this.pressed && C.t > T.skipTime) || C.t > (C.what === 'gap' ? 1.35 : T.crashTime)) this.respawn(-c[2] + 6);
  }

  // Back on the line, moving, with a moment of grace.
  // asked: with the key, rather than after a fall or because you were stuck. The next gate is then on the house, neither ridden nor missed.
  respawn(d, asked = false) {
    const R = this.state, { world: w, p, v } = this, fell = R.mode === 'crash'; // whoever lies there has had their fall
    this.tricks.lose(); // no saving a combo by bailing out of it
    d = this.safeSpot(d);
    const x = w.lineX(d);
    p[0] = x; p[1] = w.heightAt(x, -d); p[2] = -d;
    this.yaw = Math.atan((w.lineX(d + 8) - x) / 8);
    this.snowNormal(x, -d, this.yaw, 0.85, this.up); set(this.N, this.up);
    this.planeAxes(this.yaw, this.N);
    for (let i = 0; i < 3; i++) v[i] = this.F[i] * T.respawnSpeed;
    this.pipe?.respawn(d); this.leaveNet();
    this.setMode('ground');
    this.clearAir();
    R.isSwitch = false; R.wobble = R.edge = R.slip = R.carve = this.shift = 0; R.immune = T.immunity;
    this.slide = 0; this.kick = 0; this.jolt = 0; this.pushing = 0; this.vyPeak = v[1]; this.legs.set(0.25); this.off.t = 9;
    this.rail = null; this.queued = null; this.coyote = 0; this.loading = false; this.charge = 0;
    this.stuckD = d; this.stuckT = 0; set(this.ago, p);
    set(this.was, p); this.gates.forEach((g, i) => { if (g.d < d + 1) this.gateDone[i] = 1; }); // carried past them: neither ridden nor missed
    if (asked) { const next = this.gateDone.indexOf(0, this.gates.findIndex((g) => g.d >= d + 1)); if (next >= 0) this.gateDone[next] = 1; }
    this.bus.emit('respawn', { d, asked: asked && !fell });
  }
  // Whoever has had enough stands there, the board across the hill: a run without a finish ends in the middle of the ride.
  halt() { this.respawn(this.state.d); this.v.fill(0); this.slide = -Math.PI / 2; this.setMode('ready'); this.publish(0); }
  // Among trees nowhere is wide open. Good enough is a spot on the easy line, facing a gap: nothing within ROOM of straight ahead for 18 m, and a little less beyond.
  clearing(d) {
    const { world: w } = this, D = w.trees.data, ROOM = 1.7;
    let best = d, most = -9;
    for (let i = 0; i < 24; i++, d += 1.5) {
      const x = w.lineX(d), a = Math.atan((w.lineX(d + 8) - x) / 8), s = Math.sin(a), c = Math.cos(a);
      let room = w.deckAt(x, -d) < 0 ? 9 : 0;
      const pass = (tx, tz, r) => { const f = (tx - x) * s - (tz + d) * c; if (f > -1.5 && f < 30) room = Math.min(room, Math.abs((tx - x) * c + (tz + d) * s) - r + Math.max(0, f - 18) * 0.1); };
      w.treesNear(x + s * 14, -d - c * 14, 17, (i) => { if (D[i * 8 + 5] !== TREE.SAPLING) pass(D[i * 8], D[i * 8 + 2], trunkRadius(D[i * 8 + 3])); });
      w.rocksNear(x + s * 14, -d - c * 14, 19, (i) => { const K = w.rocks.data; pass(K[i * 8], K[i * 8 + 2], K[i * 8 + 3]); });
      if (room > most) { most = room; best = d; }
      if (room > ROOM) break;
    }
    return best;
  }
  safeSpot(d) {
    const { world: w } = this, { plan } = w, { mega, finish } = plan.marks, { gap } = plan;
    d = clamp(d, 4, finish + 40);
    if (plan.wood && w.plan.at(plan.stand, d) > 0) return this.clearing(d);
    let clear;
    const tree = (i, q) => { if (q < 9) clear = false; }, rock = (i, q) => { if (Math.sqrt(q) < w.rocks.data[i * 8 + 3] + 1.4) clear = false; };
    for (let i = 0; i < 24; i++, d += 5) {
      // Too close to the big one to have the speed for it: carry on from the far side.
      if (gap && d > mega - 90 && d < gap.d1 + 12) d = gap.d1 + 12;
      clear = w.deckAt(w.lineX(d), -d) < 0;
      for (let s = 0; s <= 14 && clear; s += 3.5) { w.treesNear(w.lineX(d + s), -d - s, 3, tree); w.rocksNear(w.lineX(d + s), -d - s, 6, rock); }
      if (clear) break;
    }
    return d;
  }

  // --- The end ---------------------------------------------------------------------------------------------------
  finish() {
    const R = this.state;
    this.lineD = -this.p[2]; this.stopD = this.lineD + clamp(R.speed * T.stopTime, 30, 60);
    this.clockOn = false;
    this.setMode('finish');
    this.loading = false; this.charge = 0; this.queued = null;
    this.side = Math.abs(R.edge) > 0.25 ? sign(R.edge) : R.isSwitch ? 1 : -1;
    this.bus.emit('finish', this.tricks.results());
  }
  // Whatever deceleration it takes to be standing still at stopD.
  stopping(d, speed, dive) {
    if (speed < 0.5) { this.v.fill(0); return 1e3; }
    return Math.max(5, speed * speed / (2 * Math.max(this.stopD - d, 1))) * this.state.brake + Math.max(0, -T.gravity * dive);
  }

  // --- What everyone else sees ---------------------------------------------------------------------------------------
  // The pose the current mode asks for, before blending.
  rawPose() {
    const R = this.state, { up, rawP, F, S, X, Y, Z } = this;
    if (R.mode === 'crash') { this.rawQ = this.tumbleQ; return; }
    if (R.mode === 'air') { this.airAxes(); this.rawQ = qbasis(X, Y, Z); return; }
    if (!this.pipe?.facing(up)) this.planeAxes(this.yaw, up);
    const wob = R.wobble * R.wobble * Math.sin(R.t * 17) * 0.16;
    const into = Math.tan(R.edge * T.lean * sat(0.3 + R.speed / 16) * (1 - 0.5 * R.brake) + wob); // lean into the turn
    // Lean back against a skid, or over the nose or tail in a press.
    const back = Math.tan(0.42 * Math.abs(Math.sin(this.slide)) * R.brake * sat(R.speed / 5)) - this.press * 0.2 + (R.rest ? Math.tan(this.rest.tip) : 0);
    const y = norm([up[0] + S[0] * into - F[0] * back, up[1] + S[1] * into - F[1] * back, up[2] + S[2] * into - F[2] * back]);
    const turn = this.slide + (R.isSwitch ? Math.PI : 0) + wob * 0.8, cs = Math.cos(turn), ss = Math.sin(turn);
    const x = norm(reject([F[0] * cs + S[0] * ss, F[1] * cs + S[1] * ss, F[2] * cs + S[2] * ss], y));
    this.rawQ = qbasis(x, y, cross(x, y));
    set(rawP, this.p); rawP[1] += this.jolt + (R.rest ? this.rest.height : 0);
  }
  publishPose(dt) {
    const R = this.state, { rawP, off, turning } = this, flying = R.mode === 'air' || R.mode === 'crash';
    this.rawPose();
    let q = this.rawQ, k = 0;
    const x = off.t * off.rate;
    if (x >= 0 && x < 9) {
      // What is left of the difference fades like a critically damped spring, starting at the speed the board was turning.
      if (!off.moving && off.t > 0) {
        off.moving = true;
        qvec(qmul(q, qconj(off.from)), off.w);
        for (let i = 0; i < 3; i++) off.w[i] = clamp(this.held.turning[i] - off.w[i] / off.t, -6, 6) + off.rate * off.q[i];
      }
      k = Math.exp(-x);
      q = qmul(vecq((off.q[0] + off.w[0] * off.t) * k, (off.q[1] + off.w[1] * off.t) * k, (off.q[2] + off.w[2] * off.t) * k), q);
    }
    const s = q[0] * R.q[0] + q[1] * R.q[1] + q[2] * R.q[2] + q[3] * R.q[3] < 0 ? -1 : 1; // never flips sign between frames
    if (dt > 0) { qvec(qmul(q, qconj(R.q)), turning); for (let i = 0; i < 3; i++) turning[i] /= dt; }
    for (let i = 0; i < 4; i++) R.q[i] = q[i] * s;
    if (flying) {
      const up = qrot(R.q, UP);
      for (let i = 0; i < 3; i++) R.pos[i] = this.c[i] - up[i] * T.com;
    } else for (let i = 0; i < 3; i++) R.pos[i] = rawP[i] + (off.p[i] * (1 + x) + off.v[i] * off.t) * k;
  }
  publish(dt) {
    const R = this.state, { v, world: w } = this, { plan } = w;
    R.speed = R.mode === 'ready' ? 0 : Math.hypot(v[0], v[1], v[2]);
    this.publishPose(dt);
    set(R.vel, v);
    set(R.n, R.mode === 'air' ? this.landUp : this.up);
    R.d = -R.pos[2]; R.u = R.pos[0] - plan.at(plan.cx, R.d); R.altitude = R.pos[1] + 1480;
    R.groundY = w.heightAt(R.pos[0], R.pos[2]);
    R.height = Math.max(0, R.pos[1] - R.groundY);
    R.heading = this.yaw; R.toe = R.isSwitch ? -R.edge : R.edge;
    if (R.mode === 'ready') return;
    let zone = plan.zones[0];
    for (const z of plan.zones) if (R.d >= z.d0) zone = z;
    if (zone.name !== R.zone) { R.zone = zone.name; this.bus.emit('zone', { name: zone.name }); }
  }
}

// --- Turning in the air --------------------------------------------------------------------------------------------------
// a: { t, eta, spin, flip, spinRate, flipRate, grab, free }, such as R.air. m: what the rider is up to, not for anyone else to see.
const freshAxis = () => ({ held: false, on: 0, off: 0, goal: 0 }); // see turnAxis()
const freshTurns = () => ({ wind: 0, spinning: false, flipping: false, spinner: freshAxis(), flipper: freshAxis() });
const copyAxis = (o, m) => { o.held = m.held; o.on = m.on; o.off = m.off; o.goal = m.goal; };
const copyTurns = (o, m) => { o.wind = m.wind; o.spinning = m.spinning; o.flipping = m.flipping; copyAxis(o.spinner, m.spinner); copyAxis(o.flipper, m.flipper); };
const STILL = freshTurns();

// A rotation only starts if there is time to finish it. Once under way it is yours.
const roomToFlip = (a, m) => (m.flipping ||= a.eta > TAU / (T.flip * (1 + T.whip)) + 0.1);
const roomToSpin = (a, m) => (m.spinning ||= a.eta > Math.PI / (T.spin * (1 + T.fit)) + 0.12);

function rotate(a, m, steer, pitch, h) {
  const s = a.free ? dead(steer) : 0, f = a.free ? dead(pitch) : 0;
  m.wind = damp(m.wind, a.grab && a.grab.id !== 'eagle' ? 1 : 0, 8, h); // tucked up small, you turn faster
  const both = Math.min(Math.abs(s), Math.abs(f)), help = a.asked ? 0 : T.surprise, small = 1 - smooth(T.smallAir + help, T.bigAir + help, a.t + a.eta);
  if (!s && Math.abs(a.spin) < 0.5) m.spinning = false;
  if (!f && Math.abs(a.flip) < 0.5) m.flipping = false;
  if (s && !roomToSpin(a, m)) a.spinRate += (49 * (s * T.twist - a.spin) - 14 * a.spinRate) * h;
  else {
    const spin = fit(a.eta, s * lerp(T.spin, T.spinGrab, m.wind) * (1 - 0.14 * both), a.spin, Math.PI, T.fit, small);
    a.spinRate = turnAxis(m.spinner, a.spin, a.spinRate, spin, Math.PI, T.spinCoast, a.eta, h);
  }
  if (f && !roomToFlip(a, m)) a.flipRate += (49 * (f * T.tip - a.flip) - 14 * a.flipRate) * h;
  else {
    const flip = fit(a.eta, f * lerp(T.flip, T.flipGrab, m.wind) * (1 - 0.1 * both), a.flip, TAU, T.whip, small);
    a.flipRate = turnAxis(m.flipper, a.flip, a.flipRate, flip, TAU, T.flipCoast, a.eta, h);
  }
  a.spin += a.spinRate * h; a.flip += a.flipRate * h;
}

// There is no time to judge a landing in a small air, so there a held rotation comes round a little quicker or slower
// to finish near one. Never quite square: that is still yours to earn by letting go.
function fit(eta, rate, angle, step, range, amount) {
  if (rate === 0 || amount <= 0 || eta < 0.06) return rate;
  const way = sign(rate), left = Math.abs(rate) * eta, done = angle * way;
  const goal = Math.max(1, Math.round((done + left + 0.2) / step)) * step - 0.24;
  return rate * lerp(1, clamp((goal - done) / left, 1 - range, 1 + range), amount);
}

// One axis of rotation. Holding the stick drives it and gets no help at all. Let go and the rider makes for a landing:
// on round to the next one if there is time, else back to the last. The more was left to do, the less square it
// comes out, so letting go late, with the trick nearly round, is what makes a landing perfect.
function turnAxis(m, angle, rate, want, step, most, eta, h) {
  if (want !== 0) { m.held = true; return rate + (want - rate) * ease(1 / T.windUp, h); }
  const room = Math.max(eta - 0.26, 0.12);
  if (m.held) {
    m.held = false;
    const way = sign(Math.abs(rate) > 0.3 ? rate : angle);
    const next = (way > 0 ? Math.ceil(angle / step) : Math.floor(angle / step)) * step, last = next - way * step;
    const twitch = last === 0 && Math.abs(angle) < 0.55;
    m.on = twitch ? 0 : next - way * clamp(0.14 * (Math.abs(next - angle) - 0.9), 0, 0.45);
    m.off = twitch ? 0 : last + 0.25 * (angle - last);
    m.goal = m.on;
  }
  // Time to go on round? Once going, do not dither.
  const on = Math.abs(m.on - angle) - most * room * (m.goal === m.on ? 1.12 : 1), off = Math.abs(m.off - angle) - most * 0.6 * room;
  m.goal = on <= 0 || on <= off ? m.on : m.off;
  const e = m.goal - angle;
  if (eta < T.assistTime || Math.abs(e) < 0.2) {
    const w = eta < T.assistTime ? clamp(3.8 / Math.max(eta, 0.05), 7, 19) : 6;
    return clamp(rate + clamp(w * w * e - 2 * w * rate, -T.snap, T.snap) * h, -most * 1.15, most * 1.15);
  }
  const r = sign(e) * clamp(Math.abs(e) / room, 0.5, most);
  return rate + (r - rate) * ease(6, h);
}

// --- Rail lines ----------------------------------------------------------------------------------------------------------
// Rails are straight seen from above, so distance along one is a dot product.
function railLine(r) {
  const P = r.pts, n = P.length / 3 - 1, dx = P[n * 3] - P[0], dz = P[n * 3 + 2] - P[2], len2 = Math.hypot(dx, dz);
  return { kind: r.kind, pts: P, n, x: P[0], z: P[2], zEnd: P[n * 3 + 2], fx: dx / len2, fz: dz / len2, len2 };
}
function railHeight(r, a) {
  const f = clamp(a / r.len2, 0, 0.99999) * r.n, i = f | 0;
  return lerp(r.pts[i * 3 + 1], r.pts[i * 3 + 4], f - i);
}
function railSlope(r, a) { const b = clamp(a, 0.4, r.len2 - 0.4); return (railHeight(r, b + 0.4) - railHeight(r, b - 0.4)) / 0.8; }
