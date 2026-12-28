// A bot that rides the course. It plays through the same inputs as a person, so it doubles as the demo behind the title
// screen and as the test rider that keeps the mountain honest.
//
// It plans a line down the hill (flow line, bent to meet the jumps and rails it fancies), follows it by steering at a
// point ahead, and when something is in the way picks the smallest sidestep whose whole path is clear.
import { TAU, clamp, sat, lerp, smooth, damp, wrapPi, sign, rng } from './math.js';
import { D0, MAP_H } from './course.js';
import { trunkRadius, TREE } from './world.js';
import { RIDE } from './physics.js';
import { finding } from './thicket.js';
import { atOnce } from './slices.js';
import { PipeBot } from './pipebot.js';

const LOOK = 0.95;          // seconds ahead of the board it steers at
const THUMB = 11;           // stick travel per second
const RESPONSE = 0.42;      // seconds it takes to correct a heading error
const HORIZON = 1.9, SLICE = 0.1, SLICES = Math.round(HORIZON / SLICE);
const SIDESTEPS = [0, -1.4, 1.4, -2.8, 2.8, -4.4, 4.4, -6.4, 6.4, -9, 9];
const WEAVES = [-6, -4.4, -2.8, -1.4, 1.4, 2.8, 4.4, 6]; // among trees also: over to one side and straight back to the line
const WAYS_BACK = [0.4, 0.65, 0.85, 1, 1.2, 1.45]; // when far off the line: ways of working back to it, as a share of how far off
const MAX_NEAR = 160;       // obstacles considered at once
const MAX_MOVERS = 12;      // and of those that move: bears, other riders
// Boost: how much of the meter, how many seconds of open run and how little speed it takes to light one. Once lit it burns
// for at least so long, and then until it is going fast enough or something is close.
const BURN = { meter: 0.5, open: 3.2, below: 30, least: 0.7, until: 35, close: 1.2 }, FLEE = { ...BURN, meter: 0.12, open: 1.6, below: 40, until: 43 }; // the second with an avalanche close behind
// What to throw, as [half turns, whole flips]. Sized to the air available when the time comes.
const MENU = [
  [1, 0], [2, 0], [2, 0], [3, 0], [4, 0], [4, 0], [5, 0], [6, 0],
  [0, 1], [0, 1], [0, 1], [1, 1], [2, 1], [3, 1],
  [0, 2], [2, 2], [3, 2], [4, 2], [2, 3],
];

// What sort of rider it is: tricks, skill (0..1) and seed; pace, the speed in m/s they like and brake down to; swing, how wide their turns are when
// there is nothing to aim for and how far it is from one to the next, in metres; nerve, how many of the ramps and rails they dare to take (0..1).
// Whoever steers them through company may set `lane` at any time, metres to the right of their own line, `calm`, 0 to stop swinging about,
// and `every`, how many seconds go by between two looks round for something in the way. The line takes a while to plan: rising() does it in slices.
export class Autopilot {
  constructor(world, { tricks = true, skill = 1, seed = 1, pace = Infinity, swing = null, nerve = 1, later = false } = {}) {
    this.world = world; this.tricks = tricks; this.skill = skill; this.seed = seed;
    this.pace = pace; this.swing = swing; this.nerve = nerve; this.lane = 0; this.calm = 1; this.every = 0.07;
    this.rand = rng(world.plan.seed * 977 + seed * 31 + 5);
    this.out = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() };
    this.near = new Float32Array(MAX_NEAR * 3); this.nNear = 0;
    this.moving = new Float32Array(MAX_MOVERS * 5); this.nMoving = 0; // x, z, radius, and how fast it goes
    this.self = null; // the entry in world.movers that is us, if we are one
    this.addTree = (i) => {
      const D = world.trees.data, o = i * 8, k = this.nNear * 3;
      if (this.nNear >= MAX_NEAR || D[o + 5] === TREE.SAPLING) return;
      this.near[k] = D[o]; this.near[k + 1] = D[o + 2]; this.near[k + 2] = trunkRadius(D[o + 3]) + 0.25; this.nNear++;
    };
    this.addRock = (i) => {
      const D = world.rocks.data, o = i * 8, k = this.nNear * 3;
      if (this.nNear >= MAX_NEAR) return;
      this.near[k] = D[o]; this.near[k + 1] = D[o + 2]; this.near[k + 2] = D[o + 3] * 0.95 + 0.3; this.nNear++;
    };
    this.pipe = world.plan.superpipe ? new PipeBot(this) : null;
    this.reset(later);
  }
  static *rising(world, options) { const bot = new Autopilot(world, { ...options, later: true }); yield* bot.planning(); return bot; }

  reset(later = false) {
    this.pipe?.reset();
    this.steer = 0; this.stickX = this.stickY = 0; this.sidestep = 0; this.think = 0; this.trick = null; this.lastD = -1e3; this.was = '';
    this.miss = this.late = 0; this.landedAt = 0; this.idleJump = 0;
    this.open = 0; this.steady = false; this.burning = 0; // seconds of clear run ahead, going straight, seconds into a boost
    if (!later) this.planLine();
  }

  // --- The line ------------------------------------------------------------------------------------
  planLine() { atOnce(this.planning()); }
  *planning() {
    const { world: w, rand: r } = this, { plan } = w, { at } = plan;
    const cx = (d) => at(plan.cx, d), picks = [];
    const pick = (d, x, o) => picks.push({ d, x, from: d - 30, to: d + 34, kind: 'lip', ...o });
    // Wind lips come singly or in pairs: take one of each pair.
    for (let i = 0; i < plan.lips.length; i++) {
      const l = plan.lips[i], m = plan.lips[i + 1], pair = !l.flow && m && !m.flow && m.d - l.d < 20;
      const q = pair && r() < 0.6 ? m : l;
      if (l.flow) pick(l.d, w.lineX(l.d), { air: 1.6, from: l.d - 12, to: l.d + 10 });
      else pick(q.d, cx(q.d) + q.u, { air: 1.9 });
      if (pair) i++;
    }
    for (const c of plan.cliffs) pick(c.d, cx(c.d) + c.u * 0.6, { air: 2.1, to: c.d + 20 });
    const ks = w.kickers;
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i];
      if (k.mega) { pick(-k.z, k.x, { air: k.air ?? 4, mega: true, from: -k.z - 55, to: -k.z + 60 }); continue; }
      if (!ks[i + 1] || Math.abs(ks[i + 1].z - k.z) > 8) { if (this.tricks && this.dares()) pick(-k.z, k.x, { air: k.air ?? 2.4, from: -k.z - k.len - 12, to: -k.z + 45 }); continue; } // one on its own
      const other = ks[i + 1], q = r() < 0.35 ? (k.tone === 0 ? k : other) : (k.tone === 1 ? k : other);
      if (this.tricks && this.dares()) pick(-q.z, q.x, { air: q.tone ? 2.6 : 2.2, from: -q.z - q.len - 12, to: -q.z + 45 });
      i++;
    }
    if (this.tricks) {
      // Rails: whichever lines up best with where we would already be.
      let last = -1e3;
      const ends = (q) => ({ q, d: -q.pts[2], x: q.pts[0], x1: q.pts[q.pts.length - 3], end: -q.pts[q.pts.length - 1] });
      const rails = w.rails.map(ends).sort((a, b) => a.d - b.d);
      for (let i = 0; i < rails.length; i++) {
        let best = rails[i];
        const before = picks.filter((p) => p.d < best.d).sort((a, b) => b.d - a.d)[0];
        const here = before && best.d - before.to < 110 ? before.x1 ?? before.x : w.lineX(best.d);
        while (i + 1 < rails.length && rails[i + 1].d - best.d < 14) {
          i++;
          if (Math.abs(rails[i].x - here) < Math.abs(best.x - here)) best = rails[i];
        }
        if (!this.dares() || best.d < last + 8 || Math.abs(best.x - here) > (best.q.kind === 'log' ? 5 : 12) || (best.q.kind === 'log' && r() < 0.25)) continue;
        picks.push({ kind: 'rail', d: best.d, x: best.x, x1: best.x1, from: best.d - 9, to: best.end });
        last = best.end;
      }
    }
    picks.sort((a, b) => a.d - b.d);
    this.picks = picks; yield;

    // One x for every metre: the flow line where nothing is planned, straight through each pick, easing between.
    const line = this.line = new Float32Array(MAP_H);
    for (let i = 0; i < MAP_H; i++) line[i] = w.lineX(i + D0);
    if (plan.wood) { // no lane to follow: everybody picks their own way between the trees, past the logs and jumps they fancy
      const way = this.way ??= yield* finding(plan, { seed: this.seed, via: picks.flatMap((p) => [[p.from + 18, p.x], [p.d, p.x], [p.d + 10, p.x1 ?? p.x]].map(([d, x]) => [d, x - cx(d)])) });
      for (let i = 0; i < MAP_H; i++) { const d = i + D0; if (d > way.from && d < way.to) line[i] = lerp(line[i], cx(d) + way.at(d), smooth(way.to, way.to - 40, d)); }
    }
    yield;
    const along = (p, d) => lerp(p.x, p.x1 ?? p.x, sat((d - p.d) / Math.max(p.to - p.d, 1)));
    const EASE = 58, { glade, gladeEnd, finish } = plan.marks, turn = { at: r() * TAU, long: 110, wide: 5 };
    for (let i = 0; i < MAP_H; i++) {
      const d = i + D0; if ((i & 1023) === 1023) yield;
      let prev = null, next = null;
      for (const p of picks) { if (p.from <= d) prev = p; if (p.from > d) { next = p; break; } }
      // Out in the open with nothing to aim for, a good rider links turns for the fun of it.
      if ((turn.at += TAU / turn.long) > TAU) { turn.at -= TAU; turn.long = r.range(96, 128); turn.wide = r.range(4, 6.5); }
      if (d > 30 && (d < glade - 60 || d > gladeEnd) && d < finish) {
        const room = Math.min(prev ? d - prev.to : d - 20, next ? next.from - d : 1e3, d < glade ? glade - 60 - d : finish - d);
        line[i] += Math.sin(turn.at) * turn.wide * smooth(5, 65, room);
      }
      const base = line[i];
      if (prev && d <= prev.to) { line[i] = along(prev, d); continue; }
      if (prev && next && next.from - prev.to < EASE * 2) { line[i] = lerp(along(prev, prev.to), next.x, smooth(prev.to, next.from, d)); continue; }
      if (prev) line[i] = lerp(along(prev, prev.to), base, smooth(prev.to, prev.to + EASE, d));
      if (next) line[i] = lerp(line[i], next.x, smooth(next.from - EASE, next.from, d));
    }
    for (let pass = 0; pass < 2; pass++) { // round off the joins
      const src = line.slice(); yield;
      for (let i = 0; i < MAP_H; i++) { if ((i & 1023) === 1023) yield; let s = 0; for (let k = -5; k <= 5; k++) s += src[clamp(i + k, 0, MAP_H - 1)]; line[i] = s / 11; }
    }
  }
  dares() { return this.nerve >= 1 || this.rand() < this.nerve; }
  lineAt(d) {
    const x = this.world.plan.at(this.line, d) + this.lane;
    return this.swing ? x + Math.sin(d * TAU / this.swing[1]) * this.swing[0] * this.calm * this.roomAt(d) : x;
  }
  // No swinging about on the way to a ramp, nor on it, nor where it comes down.
  roomAt(d) {
    let k = 1;
    for (const p of this.picks) { if (p.from > d + 40) break; if (p.to > d - 25) k = Math.min(k, d < p.from ? sat((p.from - d) / 40) : sat((d - p.to) / 25)); }
    return k;
  }

  // --- Every frame ---------------------------------------------------------------------------------
  control(R, dt) {
    const o = this.out;
    if (R.d < this.lastD - 100) this.reset(); // back at the top
    this.lastD = R.d;
    o.steer = 0; o.pitch = 0; o.jump = false; o.grab = null; o.boost = false;
    if (R.mode !== 'ground' && !(R.mode === 'air' && !R.air.free)) this.steer = 0;
    if (this.pipe?.control(R)) this.steer = 0;
    else if (R.mode === 'ground') this.ride(R, dt);
    else if (R.mode === 'air') this.fly(R, dt);
    else if (R.mode === 'grind') this.slide(R);
    if (R.mode === 'air' && this.trick?.grab === 'eagle') this.burning = 0; // the same button stretches them out up there: fly() has it
    else o.boost = this.tricks && (this.pipe && R.pipe.on ? this.pipe.burn(R, R.pipe) : this.burn(R, dt));
    if (R.mode !== this.was) {
      if (this.was === 'air') this.landedAt = R.time;
      if (R.mode !== 'air') { this.trick = null; this.idleJump = 0; }
      this.was = R.mode;
    }
    // Thumbs take a moment to travel.
    this.stickX += clamp(o.steer - this.stickX, -THUMB * dt, THUMB * dt); this.stickY += clamp(o.pitch - this.stickY, -THUMB * dt, THUMB * dt);
    o.steer = this.stickX; o.pitch = this.stickY;
    return o;
  }

  ride(R, dt) {
    const o = this.out, v = Math.max(R.speed, 4);
    this.steerOn(R, dt);

    // What is coming up?
    let next = null;
    for (const p of this.picks) if (p.d > R.d - 1) { next = p; break; }
    const gap = next ? next.d - R.d : 1e3, secs = gap / v, { glade, gladeEnd, finish } = this.world.plan.marks;
    const trees = R.d > glade - 60 && R.d < gladeEnd - 30, straight = Math.abs(this.sidestep) < 0.1 && Math.abs(o.steer) < 0.35;
    this.steady = straight; this.open = trees ? 0 : Math.min(gap, (R.d < glade ? glade - 60 : finish) - R.d) / v;
    if (!trees && straight && secs > 0.9) o.pitch = 0.85;           // tuck where it is open
    if (trees && v > 27) o.pitch = -0.35;
    // The big one takes all the speed there is, however gently somebody rides.
    if (v > this.pace - 2 && !(next?.mega && gap < 230)) o.pitch = -clamp((v - this.pace) * 0.22, 0, 0.8);
    if (this.tricks) {
      const lined = next && next.kind === 'lip' && secs < 0.85 && Math.abs(this.lineAt(next.d) - R.pos[0]) < 5;
      if (lined && !this.idleJump) this.sendIt(R, next, gap, v);
      else { if (!this.idleJump) this.trick = null; this.flourish(R, secs, trees, straight); }
    }
  }

  // Boost the way a thumb does: a proper burn or none at all. Once lit it is seen through, unless there is braking to do,
  // something to dodge or a landing to save.
  burn(R, dt) {
    const a = R.air, flying = R.mode === 'air', { on, took, gap } = R.slide, BY = on && !took && gap < (this.burning ? 60 : 34) ? FLEE : BURN;
    const off = Math.max(Math.abs(wrapPi(a.flip)), Math.abs(wrapPi(2 * a.spin)) / 2); // how far from a good way to land
    const trouble = flying ? a.eta < 0.45 && off > 0.7
      : R.mode !== 'ground' || !this.open || this.out.pitch < -0.1 || Math.abs(this.sidestep) > 1.5;
    if (this.burning) {
      this.burning += dt;
      const enough = this.burning > BY.least && (R.speed > BY.until || this.open < BY.close);
      if (enough || trouble || R.boost <= 0) this.burning = 0;
    } else if (!flying && !trouble && this.steady && this.open > BY.open && R.boost > BY.meter && R.speed < BY.below) {
      this.burning = dt;
    }
    return this.burning > 0;
  }

  // Load up, wind up, and let go at the lip.
  sendIt(R, next, gap, v) {
    const o = this.out;
    if (!this.trick) {
      this.trick = this.chooseTrick(next.air * lerp(0.86, 1.06, sat((v - 19) / 12)));
      this.miss = (this.rand() - 0.35) * (1 - this.skill) * 0.3; // seconds early or late at the lip
      this.late = (this.rand() - 0.5) * (1 - this.skill) * 2.4;  // radians early or late letting go
    }
    o.jump = gap > 1.6 + v * (0.03 + Math.max(0, this.miss));
    if (gap / v < 0.16) { o.steer = this.trick.half ? this.trick.dir : o.steer; o.pitch = -Math.sign(this.trick.flips); }
  }
  // Nothing much on: throw a spin off the flat to keep a combo alive.
  flourish(R, secs, trees, straight) {
    const o = this.out;
    if (this.idleJump > 0) {
      o.jump = R.time < this.popAt;
      if (R.time > this.popAt - 0.05) { o.steer = this.trick.dir; }
      if (R.time > this.popAt + 0.4) this.idleJump = 0;
      return;
    }
    const fading = R.combo.timer > 0 && R.combo.timer < 0.85 && R.time - this.landedAt > 0.4;
    if (!trees && straight && fading && secs > 3.4 && R.speed > 18 && this.rand() < 0.04 && this.clearAhead(R, 0.6, 2.6, 4)) {
      this.idleJump = 1; this.popAt = R.time + 0.6;
      const half = this.rand() < 0.5 ? 1 : 2, dir = this.rand.sign();
      this.trick = { half, flips: 0, dir, grab: this.rand() < 0.5 ? this.rand.pick(['indy', 'melon', 'mute']) : null };
    }
  }

  // Whoever else is out here and could be in our way within the horizon. They are taken to keep going as they are.
  addMovers(R) {
    const { moving } = this, x = R.pos[0], z = R.pos[2]; this.nMoving = 0;
    for (const m of this.world.movers) {
      if (m === this.self || this.nMoving >= MAX_MOVERS) continue;
      const dx = m.x - x, dz = m.z - z, far = Math.hypot(dx, dz);
      if (far < 0.3 || far > 90 || dz > 6) continue; // that is us, or it is a long way off, or behind
      const o = this.nMoving++ * 5; moving[o] = m.x; moving[o + 1] = m.z; moving[o + 2] = m.r + 0.35; moving[o + 3] = m.vx; moving[o + 4] = m.vz;
    }
  }

  // Nothing solid within wide metres of our path between those two times?
  clearAhead(R, from, to, wide) {
    this.nNear = 0;
    for (let t = from; t < to; t += 0.2) {
      const x = R.pos[0] + R.vel[0] * t, z = R.pos[2] + R.vel[2] * t;
      this.world.treesNear(x, z, wide, this.addTree); this.world.rocksNear(x, z, wide + 2, this.addRock);
      for (const m of this.world.movers) if (m !== this.self && Math.hypot(m.x + m.vx * t - x, m.z + m.vz * t - z) < wide + m.r) return false;
    }
    return this.nNear === 0;
  }

  chooseTrick(air) {
    const r = this.rand, room = air - lerp(0.75, 0.42, this.skill);
    const spinning = (h, f) => (h ? h * Math.PI / (RIDE.spin * (f ? 0.86 : 1)) + 0.12 : 0); // a cork turns a little slower each way
    const flipping = (h, f) => (f ? f * TAU / (RIDE.flip * (h ? 0.9 : 1)) + 0.12 : 0);
    const time = ([h, f]) => Math.max(spinning(h, f), flipping(h, f));
    const fits = MENU.filter((m) => time(m) < room).sort((a, b) => time(b) - time(a));
    const pick = fits.length ? fits[Math.floor(Math.pow(r(), lerp(1, 1.5, this.skill)) * fits.length)] : [0, 0];
    return {
      half: pick[0], flips: pick[1] * (r() < 0.7 ? 1 : -1), dir: r.sign(),
      grab: r() < 0.8 ? r.pick(this.world.plan.jumps ? ['indy', 'melon', 'mute', 'tail', 'eagle'] : ['indy', 'melon', 'mute', 'tail']) : null,
    };
  }

  // --- Air ------------------------------------------------------------------------------------------
  fly(R, dt) {
    const o = this.out, a = R.air, t = this.trick;
    if (!a.free) { this.steerOn(R, dt); return; }
    if (!t) { // nothing planned: hands off, and a lazy grab if there is time for one
      if (a.t < 0.05) this.lazy = this.rand.pick(['indy', 'melon', 'mute', 'tail']);
      if (this.tricks && a.t + a.eta > 1.2 && a.t > 0.15 && a.eta > 0.4) o.grab = this.lazy;
      return;
    }
    // Spread each rotation over the air there is, then let go with a quarter turn left and float it round.
    const late = 1.2 - this.late, room = Math.max(a.eta - 0.38, 0.05);
    if (t.half) {
      while (t.half > 1 && t.half * Math.PI - a.spin * t.dir > room * RIDE.spin * 1.05 + 1) t.half--; // running out of sky: settle for less
      const left = t.half * Math.PI - a.spin * t.dir;
      if (left > late && a.eta > 0.2) o.steer = t.dir * clamp((left - 0.5) / room / RIDE.spin, 0.45, 1);
    }
    if (t.flips) {
      const way = -sign(t.flips), n = Math.abs(t.flips); // positive picks are backflips
      if (n > 1 && n * TAU - a.flip * way > room * RIDE.flip * 1.05 + 1.2) t.flips -= sign(t.flips);
      const left = Math.abs(t.flips) * TAU - a.flip * way;
      if (left > late && a.eta > 0.2) o.pitch = way * clamp((left - 0.5) / room / RIDE.flip, 0.5, 1);
    }
    if (t.grab === 'eagle') o.boost = a.t > 0.25 && a.eta > 0.45; // let go of first, or it would still be the boost
    else if (t.grab && a.t > 0.2 && a.eta > 0.4) o.grab = t.grab;
  }

  slide(R) {
    const o = this.out, G = R.grind;
    if (!this.trick?.rail) {
      const r = this.rand;
      this.trick = { rail: true, open: null, way: r.sign(), style: r(), half: r() < 0.6 ? 1 : 2, flips: 0, dir: r.sign(), grab: null };
    }
    const t = this.trick, left = G.left * 24 / Math.max(R.speed, 5); // rough seconds to the end
    if (t.style < 0.6 && G.t > 0.12 && left > 0.3) o.steer = t.way;
    else if (t.style < 0.8 && left > 0.25) o.pitch = t.way;
    if (left < 0.6) t.open ??= this.clearAhead(R, 0.5, 2.6, 3); // look before you leap
    if (t.style > 0.35 && t.open) { // pop off with a spin
      o.jump = left < 0.55 && left > 0.06;
      if (left <= 0.1) o.steer = t.dir;
    }
  }

  // --- Steering ---------------------------------------------------------------------------------------
  steerOn(R, dt) {
    const v = Math.max(R.speed, 4);
    this.think -= dt;
    if (this.think <= 0) { this.think = this.every; this.chooseSide(R, v, R.heading); }
    this.steer = damp(this.steer, this.aim(R.pos[0], R.d, R.heading, v, this.sidestep), 16, dt);
    this.out.steer = Math.abs(this.steer) < 0.02 ? 0 : clamp(this.steer, -1, 1);
  }
  // Stick position that brings the board round to a point ahead on the line, moved over by side metres.
  aim(x, d, yaw, v, side) {
    const reach = clamp(v * LOOK, 9, 34);
    const want = Math.atan2(this.lineAt(d + reach) + side - x, reach);
    const most = RIDE.turn / (RIDE.turnSpeed + v);
    return clamp(wrapPi(want - yaw) / (RESPONSE * most), -1, 1);
  }

  // Ride each option forward in the head and take the one that hits nothing for the least fuss.
  chooseSide(R, v, yaw) {
    const { world: w, near } = this, ahead = v * HORIZON * 0.55;
    this.nNear = 0;
    w.treesNear(R.pos[0] + Math.sin(yaw) * ahead, R.pos[2] - Math.cos(yaw) * ahead, ahead + 6, this.addTree);
    w.rocksNear(R.pos[0] + Math.sin(yaw) * ahead, R.pos[2] - Math.cos(yaw) * ahead, ahead + 8, this.addRock);
    this.addMovers(R); const { moving, nMoving } = this;
    let best = Infinity, choice = 0;
    const off = R.pos[0] - this.lineAt(R.d), lost = Math.abs(off) > 7 ? WAYS_BACK.length : 0;
    const plain = SIDESTEPS.length + lost, weaves = w.plan.wood ? WEAVES.length : 0;
    for (let c = 0; c < plain + weaves; c++) {
      const weave = c >= plain, side = c < SIDESTEPS.length ? SIDESTEPS[c] : weave ? WEAVES[c - plain] : off * WAYS_BACK[c - SIDESTEPS.length];
      let cost = Math.abs(side) * 0.55 + Math.abs(side - this.sidestep) * 0.35;
      let x = R.pos[0], d = R.d, h = yaw, e = R.edge;
      for (let k = 1; k <= SLICES && cost < best; k++) {
        e += (this.aim(x, d, h, v, weave && k > SLICES * 0.35 ? 0 : side) - e) * 0.36; // stick, thumb and edge together take about a quarter of a second
        h += e * RIDE.turn / (RIDE.turnSpeed + v) * SLICE;
        x += Math.sin(h) * v * SLICE; d += Math.cos(h) * v * SLICE;
        for (let i = 0; i < this.nNear; i++) {
          const dx = near[i * 3] - x, dz = near[i * 3 + 1] + d, r = near[i * 3 + 2] + 1.5;
          const q = dx * dx + dz * dz;
          if (q > r * r) continue;
          const room = Math.sqrt(q) - near[i * 3 + 2];
          cost += room < 0.4 ? 60 + (0.4 - room) * 60 + (SLICES - k) * 4 : (1.5 - room) * 1.6;
        }
        for (let i = 0; i < nMoving; i++) { // given more room, for they have a will of their own
          const o = i * 5, t = k * SLICE, dx = moving[o] + moving[o + 3] * t - x, dz = moving[o + 1] + moving[o + 4] * t + d, r = moving[o + 2] + 2.1, q = dx * dx + dz * dz;
          if (q > r * r) continue;
          const room = Math.sqrt(q) - moving[o + 2];
          cost += room < 0.7 ? 60 + (0.7 - room) * 60 + (SLICES - k) * 4 : (2.1 - room) * 1.6;
        }
      }
      if (cost < best) { best = cost; choice = side; }
    }
    this.sidestep = choice;
  }
}
