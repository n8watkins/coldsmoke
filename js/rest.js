// Standing still, and everything you do there: stop on the brake, sit down, kneel, roll over from one to the other, hop up, or just go.
//
// It is a part of Physics (physics.rest), on its own because at rest none of the riding applies: nothing pushes, nothing steers,
// and the board stays on the very spot it stopped at. What it needs of the snow it reads once, as you stop.
//
// What everyone else sees is in R: rest is how ('stand' on the uphill edge, 'sit', 'kneel', null when riding), restWas what it was
// before that and restT the seconds since it changed. `rest` is sent at every change, `plop` when hips or knees reach the snow.
import { clamp, damp, lerp, sat, smooth, sign } from './math.js';

export const REST = {
  gentle: 0.35, firm: 0.75,        // brake below the first never stops you, from the second on it does
  still: 0.3,                      // m/s: from here the edge bites and you stand
  steepest: 65 * Math.PI / 180,    // nobody stands on more than this: there the brake lets you down slowly, until it is less
  press: 0.5, release: 0.25,       // how far a stick has to go to ask for something at rest, and how far back before it can ask again
  sitAfter: 0.7,                   // seconds of holding the brake on after you have stopped until you go down
  drop: 0.46, roll: 1.05, up: 0.4, // seconds until you touch the snow, to roll over, and to get back on your feet
  spark: 0.04,                     // how much boost there has to be for Boost to get you going
  push: 0.9, hopPush: 2.4,         // m/s down the hill you start with, rolling and hopping
  spring: { stand: 0.8, sit: 0.5, kneel: 0.6 }, // share of a full jump you get out of each
  way: 0.5, hopWay: 0.8,           // radians off the fall line you set out at for a full stick
  step: 0.25, scoot: 1.9,            // where the snow behind you is so much off the slope there is a step, and how fast you move away from it, m/s
  half: 0.12, sunk: 0.02,          // metres from the middle of the board to its edge, and how much of that edge the snow swallows
};
const T = REST, HALF = Math.PI / 2;
// How far the board is tipped onto its uphill edge, on a slope of a radians: more level than the hill when you stand on it, up on
// edge in front of you when you sit, and nearly upright behind you when you kneel.
const TIP = { stand: (a) => 0.07 + 0.6 * a, sit: (a) => 0.5 + 0.3 * a, kneel: () => 1.12 };
const FACE = { sit: -1, kneel: 1 };

export class Rest {
  constructor(ph) { this.ph = ph; this.clear(); }
  clear() {
    const R = this.ph.state;
    if (R.rest) { R.restWas = R.rest; R.rest = null; R.restT = 0; this.tell(null); }
    this.held = 0; this.fresh = false; this.going = null; this.fallen = true; // brake held since; let go of since; a way asked for while still down; plop sent
    this.tip = this.lift = 0; this.dig = this.to = null;
  }
  tell(how) { this.ph.bus.emit('rest', { how, was: this.ph.state.restWas }); }

  // How much of a stop the brake is asking for, 0..1. A light touch still only slows you to a crawl.
  get firm() {
    const { N, v, state: R } = this.ph, asked = smooth(T.gentle, T.firm, R.brake);
    return N[1] < Math.cos(T.steepest) ? asked * smooth(2.5, 4.5, Math.hypot(v[0], v[1], v[2])) : asked;
  }

  // Slow enough to bite? Called while braking, at the end of a step on the snow.
  bite(speed, busy) {
    const { ph } = this;
    if (busy || speed > T.still || this.firm < 0.5 || Math.max(0, -ph.input.pitch) < T.press && !this.dig) return false;
    const again = this.dig;
    this.stop();
    if (FACE[again]) this.down(again);
    return true;
  }
  // Dead still, right here.
  stop() {
    const { ph } = this, R = ph.state;
    ph.press = 0; ph.pushing = 0; ph.queued = null; this.to = null;
    ph.v.fill(0);
    this.feel();
    if (R.rest) return;
    this.held = 0; this.fresh = false; this.going = null; this.fallen = true; this.dig = null; this.tip = this.lift = 0;
    this.turn('stand');
  }
  // What the snow is like, right here.
  feel() {
    const { ph } = this, { p, N } = ph;
    ph.snowNormal(p[0], p[2], 0, 0.85, N);
    this.slope = Math.acos(Math.min(1, N[1])); this.fall = this.downhill(p[2], N);
  }
  downhill(z, N) {
    const { lineX } = this.ph.world, run = Math.atan((lineX(14 - z) - lineX(-z)) / 14); // where it is nearly flat, down is down the run
    return clamp(lerp(run, Math.atan2(N[0], -N[2]), smooth(0.05, 0.2, Math.acos(Math.min(1, N[1])))), -1.4, 1.4);
  }
  // Whoever goes down leans back up the hill. Right under a lip or at the foot of a rock there is no room for that, and at the edge of
  // a deck nothing to sit on. So look for the nearest spot that has some. Null where we are fine, which is nearly everywhere.
  room() {
    const { ph } = this, { p, world } = ph, h = (x, z) => world.heightAt(x, z), M = [0, 1, 0];
    const off = (x, z) => { // how far the snow behind somebody down at x, z is from where the slope would have it, above or below
      ph.snowNormal(x, z, 0, 0.85, M);
      const y = h(x, z), fall = this.downhill(z, M), dx = Math.sin(fall), dz = -Math.cos(fall); let most = 0;
      for (const back of [0, 0.5, 0.9, 1.3, 1.7]) for (const side of [-0.6, 0, 0.6]) {
        const a = side * dz - back * dx, b = -side * dx - back * dz; most = Math.max(most, Math.abs(h(x + a, z + b) - y + (M[0] * a + M[2] * b) / M[1]));
      }
      return most;
    };
    const clear = (a, b) => { // no edge on the way there
      const n = Math.ceil(Math.hypot(a, b) / 0.1);
      for (let i = 1, y = p[1]; i <= n; i++) { const to = h(p[0] + a * i / n, p[2] + b * i / n); if (Math.abs(to - y) > 0.25) return false; y = to; }
      return true;
    };
    const here = off(p[0], p[2]); if (here < T.step) return null;
    const dx = Math.sin(this.fall), dz = -Math.cos(this.fall); let best = null, least = 4 + 9 * here;
    for (let on = -1.5; on < 2.2; on += 0.3) for (const side of [0, -0.4, 0.4, -0.8, 0.8, -1.3, 1.3]) {
      const a = on * dx - side * dz, b = on * dz + side * dx, o = off(p[0] + a, p[2] + b), cost = Math.hypot(on, side) + (o < T.step ? 0 : 4 + 9 * o);
      if (cost < least && clear(a, b)) { least = cost; best = [p[0] + a, p[2] + b]; }
    }
    return best;
  }
  // Over to it, while going down.
  scoot(h) {
    const { p, world } = this.ph, dx = this.to[0] - p[0], dz = this.to[1] - p[2], l = Math.hypot(dx, dz), k = l > T.scoot * h ? T.scoot * h / l : 1;
    p[0] += dx * k; p[2] += dz * k; p[1] = world.heightAt(p[0], p[2]);
    if (k === 1) { this.to = null; this.feel(); }
  }
  turn(how) { const R = this.ph.state; R.restWas = R.rest; R.rest = how; R.restT = 0; this.from = this.ph.slide; this.tipped = this.tip; this.tell(how); }
  facing() { const { ph } = this; return ph.side * (ph.state.isSwitch ? -1 : 1); } // -1 down the hill, on your heels, 1 up it, on your toes
  down(how = this.facing() < 0 ? 'sit' : 'kneel') {
    const { ph } = this;
    if (FACE[how] !== this.facing()) ph.side = -ph.side;
    this.fallen = false; this.fresh = false; this.held = 0;
    this.to = this.room();
    this.turn(how);
  }

  // One step at rest. False when we are not, or not any more.
  step(h) {
    const { ph } = this, R = ph.state, I = ph.input;
    if (!R.rest) return false;
    R.restT += h;
    const back = Math.max(0, -I.pitch), fwd = Math.max(0, I.pitch), lying = R.rest !== 'stand', rolling = lying && R.restWas !== 'stand' && R.restT < T.roll;

    // Off again, one way or the other.
    if (ph.loading && !I.jump) { this.hop(I.steer); return false; }
    ph.jump(h, 0);
    if (back < T.release && !ph.loading && (Math.abs(I.steer) > T.press || fwd > T.press || (I.boost && R.boost > T.spark))) { this.go(I.steer); if (!R.rest) return false; }
    if (this.going !== null && R.rest === 'stand' && R.restT > T.up) { this.leave(this.going * T.way, T.push); return false; }

    // Down, or over.
    if (back > T.press) {
      this.held += h;
      if (this.going === null && !rolling && !ph.loading && (this.fresh || (!lying && this.held > T.sitAfter))) this.down(lying ? (R.rest === 'sit' ? 'kneel' : 'sit') : undefined);
    } else if (back < T.release) { this.held = 0; this.fresh = true; }
    if (!this.fallen && R.restT > (R.restWas === 'stand' ? T.drop : T.roll * 0.86)) { this.fallen = true; ph.bus.emit('plop', { how: R.rest, over: R.restWas !== 'stand' }); }

    if (this.to) this.scoot(h);
    this.settle(h);
    const { p, v } = ph, x = p[0], z = p[2];
    if (ph.obstacles(h)) return true; // somebody ran us over
    if (v[0] || v[1] || v[2]) { const was = R.rest; ph.hold(8); this.clear(); this.dig = was; ph.stuckT = 0; return true; } // or only into us: skid on, and stop again
    if (p[0] !== x || p[2] !== z) p[1] = ph.world.heightAt(p[0], p[2]);
    return true;
  }
  // The board comes round square across the hill and onto its edge. Rolling over it goes up over you and down on the other side.
  settle(h) {
    const { ph } = this, R = ph.state, over = R.rest !== 'stand' && R.restWas && R.restWas !== 'stand', k = over ? R.restT / T.roll : 1, tip = TIP[R.rest](this.slope);
    ph.shift = damp(ph.shift, 0, 12, h); R.edge = damp(R.edge, 0, 10, h); R.tuck = damp(R.tuck, 0, 7, h); R.brake = damp(R.brake, 0, 5, h);
    R.carve = damp(R.carve, 0, 14, h); R.slip = damp(R.slip, 0, 14, h); R.wobble = Math.max(0, R.wobble - h / 0.8);
    ph.kick = 0; ph.jolt = damp(ph.jolt, 0, 12, h); R.absorb = clamp(ph.legs.step(0, h), -1, 1);
    ph.follow(ph.up, ph.N, 13, h);
    ph.yaw = near(damp(ph.yaw, this.fall, 7, h), this.fall);
    if (k < 1) {
      const up = smooth(0, 0.36, k) * (1 - smooth(0.62, 1, k));
      ph.slide = lerp(this.from, ph.side * HALF, smooth(0.16, 0.84, k));
      this.tip = lerp(lerp(this.tipped, tip, k), 0.8, up); this.lift = 0.46 * up;
    } else {
      ph.slide = near(damp(ph.slide, ph.side * HALF, 9, h), ph.side * HALF);
      this.tip = near(damp(this.tip, tip, R.rest === 'stand' ? 10 : 7, h), tip); this.lift = near(damp(this.lift, 0, 9, h), 0);
    }
  }
  // Metres the middle of the board is off the snow with its edge in it.
  get height() { return this.lift + Math.max(0, T.half * Math.sin(this.tip) - T.sunk * sat(this.tip * 4)); }

  // --- Off ---------------------------------------------------------------------------------------------
  // Slide off to one side, -1..1, or straight down with 0. From the snow you get up on your feet first.
  go(way = 0) {
    const { ph } = this, R = ph.state;
    if (!R.rest) return;
    way = clamp(+way || 0, -1, 1);
    if (R.rest === 'stand' && this.going === null) { this.leave(way * T.way, T.push); return; }
    const first = this.going === null;
    this.going = way;
    if (!first) return;
    if (Math.abs(ph.slide) > 0.1) ph.side = sign(ph.slide); // half way over: whichever way it is nearer
    this.fallen = true; this.turn('stand');
  }
  // way: radians off the fall line. The board starts from where it lies and swings round from there.
  leave(way, push) {
    const { ph } = this, { v, F } = ph, yaw = clamp(this.fall + way, -1.4, 1.4);
    ph.hold(9);
    this.clear();
    ph.slide += ph.yaw - yaw; ph.yaw = yaw;
    ph.planeAxes(yaw, ph.N);
    for (let i = 0; i < 3; i++) v[i] = F[i] * push;
    ph.vyPeak = v[1]; ph.stuckD = -ph.p[2]; ph.stuckT = 0;
  }
  // Up and into the air in one go. The stick says which way you come down pointing, not a spin: there is no room for one.
  hop(steer) {
    const { ph } = this, { state: { air: a, rest } } = ph, charge = ph.charge * T.spring[rest];
    this.leave(clamp(steer, -1, 1) * T.hopWay, T.hopPush);
    ph.loading = false; ph.queued = { charge, perfect: false, t: 0 };
    ph.pop();
    a.free = false; a.spinRate = a.flipRate = 0;
  }
  // At rest at once, wherever we are: for whoever sets a scene. how: 'stand' | 'sit' | 'kneel'.
  sit(how) {
    const { ph } = this, R = ph.state, at = R.mode === 'air' || R.mode === 'crash' ? ph.c : ph.p;
    ph.setMode('ground'); ph.clearAir();
    ph.p[0] = at[0]; ph.p[2] = at[2]; ph.p[1] = ph.world.heightAt(at[0], at[2]);
    ph.rail = null; ph.loading = false; ph.charge = 0; ph.jolt = 0; ph.legs.set(0);
    R.edge = R.tuck = R.brake = R.carve = R.slip = R.crouch = R.absorb = R.wobble = ph.shift = 0;
    this.stop();
    if (FACE[how] && how !== R.rest) this.down(how);
    this.fallen = true; R.restWas = 'stand'; R.restT = 30; // long since
    if (this.to) this.scoot(9);
    ph.yaw = this.fall; ph.slide = ph.side * HALF; ph.up[0] = ph.N[0]; ph.up[1] = ph.N[1]; ph.up[2] = ph.N[2];
    this.tip = TIP[R.rest](this.slope); this.lift = 0; ph.off.t = 9;
    ph.publish(0);
  }
}
const near = (a, b) => (Math.abs(a - b) < 1e-4 ? b : a);
