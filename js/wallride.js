// Riding the superpipe (superpipe.js). A part of Physics (physics.pipe), and null in every world that has none.
//
// On its walls "which way the board points across the hill" means nothing any more, so in here the way you go is an angle on the snow
// itself: lean, 0 straight down the pipe, + towards the right wall and up it, - to the left one. Speed is kept to the letter: the snow
// turns it, only height, drag and friction change it. What you put in is the pump: extend where the wall bends, and the bend pushes back.
//
// Over the lip the flight is aimed, not steered: whatever carried you out over the deck is taken off, so that you come down on the wall
// you left. You go up nose first and come down nose first, and that half turn is nobody's trick: the counters in R.air start from it.
//
// R.pipe is what everyone else sees: on (riding it), side (-1 the left wall, 1 the right one), steep (of the snow here, radians), high (0 on the flat,
// 1 at the lip), room (metres of snow to the lip the way you are going, or Infinity), up (m/s it would leave you with there, or less than 0),
// over (metres over the lip, while flying off one), flying, hits (so many in a row), best (metres). `hit` { over, side, n, air, quality } is sent when one is landed.
import { DEG, clamp, damp, lerp, sat, sign, smooth, dot, cross, norm, qbasis, qslerp, qrot } from './math.js';
import { DECK, RADIUS, WALL, wallH, freshProbe } from './superpipe.js';

export const PIPE = {
  turn: 34, turnSpeed: 14,        // how fast an edge brings you round, as in RIDE
  most: 67 * DEG, set: 66 * DEG,  // no further off straight down than this, or you would get nowhere, and what you drift to if you do not steer
  settle: 0.55,                   // how fast
  hold: 0.88, holdFrom: 5, holdAt: 10, // share of the pull down the wall your edge holds against. It lets go as you slow down, and then you come round
  drag: 0.005, tuckDrag: 0.86, friction: 0.045,
  rush: 0.9, rushFrom: 18, rushTo: 26, // that much more drag when you race straight down it: this is no hill to get fast on
  pump: 2.2, lazy: 0.8,         // m/s2 you get out of the bend at the foot of a wall by extending in it, and how much of that everybody does without being asked
  short: 2.4, enoughUp: 9,        // the same while you are short of the lip, and m/s over it from which you are on your own: everybody gets to see the top
  boost: 2.4,                     // m/s2. It is meant for hills: here a little goes a very long way up
  going: 6, push: 2.6,            // help when slow on the flat
  brake: 9, down: 2.7,            // brake on a wall and it lets you down again, this fast
  leastUp: 1.7,                   // m/s over the lip that make an air. With less you turn under it
  climb: 15 * DEG,                // a wall from this steepness on: a jump let go of there is one for the lip
  deep: 2.2, perfect: 1.1,        // how far below the lip you come down again, and how far after a perfect jump
  pop: 0.6,                       // a jump off the lip adds less than one off a ramp: you are going straight up as it is
  tilt: 0.62,                     // over the lip you hang more upright than the wall is
  enough: 17,                     // metres over the lip that is enough for anybody
  respawn: 14, respawnLean: 52 * DEG,
};
const T = PIPE, STRIDE = 0.05;
const set = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; };
const inPlane = (a, n) => { const k = dot(a, n); return norm([a[0] - n[0] * k, a[1] - n[1] * k, a[2] - n[2] * k]); };

export const freshPipe = () => ({ on: false, flying: false, side: 1, steep: 0, high: 0, room: Infinity, up: -1, over: 0, hits: 0, best: 0, lean: 0, now: 0 });

export class WallRide {
  constructor(ph, ride) {
    this.ph = ph; this.base = ride; this.pipe = ph.world.plan.superpipe;
    this.at = freshProbe(); this.look = freshProbe(); this.q = freshProbe();
    this.D = [0, 0, -1]; this.W = [1, 0, 0]; this.E = [1, 0, 0]; // in the snow here: down the pipe, right of that, and straight up the wall
    this.axis = norm([0, -this.pipe.fall, -1]);
    this.from = this.to = null; this.frame = null; // the board in the air: leaving, landing, see air()
    this.clear();
  }
  clear() { const R = this.ph.state; R.pipe = Object.assign(R.pipe || {}, freshPipe()); this.from = null; this.pushed = 0; }

  leave() { const P = this.ph.state.pipe; this.from = null; P.on = P.flying = false; }
  fell() { this.leave(); this.row(0); }

  // --- Where things are ------------------------------------------------------------------------------
  // Metres between a point and the nearest snow, for a body in the air. Straight down where there is no pipe.
  gap(x, y, z) {
    const { pipe, q } = this, d = -z;
    if (d <= pipe.top || d >= pipe.d1 - 1 || Math.abs(x - pipe.x0) > 60) return y - this.ph.world.heightAt(x, z);
    pipe.probe(x, y, z, q);
    if (q.s > q.lip + DECK) return y - this.ph.world.heightAt(x, z);
    if (q.h >= q.high) return q.s >= q.lip ? q.h - q.high : Math.hypot(q.lip - q.s, q.h - q.high);
    return q.gap;
  }
  normal(x, y, z, out) {
    const { pipe, q } = this;
    if (!pipe.inside(x, -z)) return null;
    pipe.probe(x, y, z, q);
    return set(out, q.n);
  }

  // --- On the snow -----------------------------------------------------------------------------------
  // One step of riding. False where the ordinary ride knows what to do: outside, and braking to a stop on the flat.
  ride(h) {
    const { ph, pipe, at, D, W, E } = this, { p, v, N, state: R, input: I } = ph, P = R.pipe, d = -p[2];
    if (R.mode !== 'ground' || d < pipe.top || d > pipe.d1 || pipe.highAt(d) < 0.5 || !pipe.inside(p[0], d, SLACK)) { return P.on = false; }
    pipe.probe(p[0], p[1], p[2], at);
    let speed = Math.hypot(v[0], v[1], v[2]);
    const back = Math.max(0, -I.pitch), fwd = Math.max(0, I.pitch), steep = sat((at.angle - 8 * DEG) / (14 * DEG));
    if (back > 0.2 && !steep && !ph.loading && !ph.queued) { P.on = false; return false; } // braking on the flat is braking on the flat
    if (!P.on) this.enter(h);
    P.on = true; P.flying = false;

    ph.jump(h, speed);
    if (R.mode !== 'ground') { ph.air(h); return true; }
    const busy = ph.loading || ph.queued;
    ph.shift = damp(ph.shift, I.steer, 30, h);
    R.edge += (ph.shift - R.edge) * (1 - Math.exp(-10 * h));
    R.tuck = damp(R.tuck, busy ? fwd * 0.5 : fwd, 7, h);
    if (R.brake < 0.08 && back > 0 && !busy) ph.side = at.side * (at.angle > 0.2 ? 1 : 0) || (R.isSwitch ? 1 : -1);
    R.brake = damp(R.brake, busy ? 0 : back, 8, h);
    ph.slide = damp(ph.slide, ph.side * R.brake * 1.3, 10, h);

    // Which way. Leaning turns you, the wall holds you, and what it does not hold brings you round.
    this.axes(N);
    let lean = Math.atan2(dot(v, W), dot(v, D));
    const run = smooth(pipe.end - 34, pipe.end + 6, d), most = lerp(T.most, 6 * DEG, run), want = Math.min(T.set, most); // the walls end: straighten out
    let turn = R.edge * T.turn / (T.turnSpeed + speed) * (1 - 0.3 * R.brake);
    if (turn * lean > 0) turn *= 1 - smooth(most - 0.3, most, Math.abs(lean));
    const idle = 1 - sat(Math.abs(I.steer) * 2.2), way = Math.abs(lean) < 0.06 ? at.side : sign(lean);
    turn += (way * want - lean) * T.settle * idle * sat((speed - 7) / 5) * (Math.abs(lean) < want ? 1 : 0.4);
    const g = this.base.gravity, grip = T.hold * sat((speed - T.holdFrom) / (T.holdAt - T.holdFrom)) * (1 - R.brake);
    const sn = Math.sin(lean), cs = Math.cos(lean), pullD = -g * D[1], pullW = -g * W[1];
    // Straight down the pipe pulls all the time, and would have you pointing there after three walls. Your edge takes care of most of that too.
    turn += ((pullW * cs) * (1 - grip) - pullD * sn * (1 - T.hold * sat((speed - T.holdFrom) / 5))) / Math.max(speed, 1.5);
    lean += turn * h;
    if (Math.abs(lean) > most) lean = damp(lean, sign(lean) * most, run ? 2.2 : 5, h);

    // How fast.
    const c = Math.cos(lean), s = Math.sin(lean), bend = at.angle > 0.03 && at.angle < WALL.steep - 0.02 ? speed * speed * s * s / RADIUS : 0; // what the curve presses with
    let along = pullD * c + pullW * s;
    along -= T.drag * (1 + T.rush * smooth(T.rushFrom, T.rushTo, speed)) * lerp(1, T.tuckDrag, R.tuck) * speed * speed + T.friction * (g * N[1] + bend);
    const given = lerp(T.short, T.lazy, smooth(0, T.enoughUp, P.now));
    along += T.pump * (bend > 0 ? s * s : 0) * lerp(given, Math.max(given, 1), busy ? 0.4 : fwd);
    if (R.boosting) along += T.boost;
    if (speed < T.going && !steep) along += T.push * (1.2 - speed / T.going);
    speed = Math.max(0, speed + along * h);
    let vd = speed * c, vw = speed * s;
    if (R.brake > 0.05 && steep) { // down the wall on the uphill edge, wherever you were going
      const toD = 0.8 - vd, toW = -at.side * T.down - vw, l = Math.hypot(toD, toW), k = Math.min(1, T.brake * R.brake * h / Math.max(l, 1e-4));
      vd += toD * k; vw += toW * k;
    } else if (R.brake > 0.05) { const k = Math.max(0, 1 - R.brake * T.brake * h / Math.max(speed, 1)); vd *= k; vw *= k; }
    for (let i = 0; i < 3; i++) v[i] = D[i] * vd + W[i] * vw;
    speed = Math.hypot(vd, vw);

    // Up to the lip: over it, or round under it.
    const out = dot(v, E), step = h * out;
    this.sense(speed, out);
    if (at.arc - at.a <= step + 1e-6 && out > 0) {
      if (d < pipe.end + 4 && (this.rise(vd, out) > T.leastUp || (ph.queued && out > 0.5))) {
        const t = clamp((at.arc - at.a) / Math.max(step, 1e-6), 0, 1); // to the very edge first
        for (let i = 0; i < 3; i++) p[i] += v[i] * h * t;
        this.settle(p); this.axes(N);
        this.launch(); ph.air(h * (1 - t) || 1e-4);
        return true;
      }
      for (let i = 0; i < 3; i++) v[i] -= E[i] * out * 1.02;
    }
    if (ph.queued && (ph.queued.t += h) > this.base.earlyTime + 0.08 && !this.climbing()) { ph.pop(); ph.air(h); return true; }

    // Move, back onto the snow, and round with it.
    for (let i = 0; i < 3; i++) p[i] += v[i] * h;
    this.settle(p);
    if (!pipe.inside(p[0], -p[2], SLACK)) set(N, ph.snowNormal(p[0], p[2], ph.yaw, 0.6, ph.tmp));
    const vn = dot(v, N); let l = 0;
    for (let i = 0; i < 3; i++) { v[i] -= N[i] * vn; l += v[i] * v[i]; }
    l = speed / Math.max(Math.sqrt(l), 1e-6);
    for (let i = 0; i < 3; i++) v[i] *= l;
    ph.yaw = Math.atan2(v[0], -v[2] + 1e-6); ph.vyPeak = v[1]; ph.jolt = 0;

    // What it looks and sounds like.
    ph.follow(ph.up, N, 24, h);
    ph.kick = damp(ph.kick, clamp(bend, 0, 40), 20, h);
    R.absorb = clamp(ph.legs.step(clamp(ph.kick / 34, 0, 0.75) * (1 - 0.5 * fwd) - 0.1 * steep, h), -1, 1);
    R.powder = 0; R.surface = 'groomed';
    R.carve = damp(R.carve, sat((speed - 2) / 9) * (0.25 + 0.75 * Math.abs(R.edge)) * (1 - 0.7 * R.brake), 14, h);
    R.slip = damp(R.slip, R.brake * sat(speed / 3), 14, h);
    R.wobble = Math.max(0, R.wobble - h / 0.8);
    P.lean = lean;
    if (this.steady += h, back > 0.5 && speed < 3.2) { this.row(0); this.steady = 0; } // came to a stop: that is the end of the row
    if (!ph.obstacles(h) && !ph.stranded(h) && -p[2] > ph.world.plan.marks.finish) ph.finish();
    return true;
  }
  // Forward and right on the snow, for the pose. False when the heading says it well enough.
  facing(up) {
    const { ph } = this, { v, F, S } = ph;
    if (!ph.state.pipe.on || v[0] * v[0] + v[1] * v[1] + v[2] * v[2] < 0.05) return false;
    set(F, inPlane(v, up)); set(S, cross(F, up));
    return true;
  }
  // From the deck over the lip, out of the air, or off the brake: whatever speed there is turns into the snow.
  enter() {
    const { ph, at } = this, { p, v, N, state: R } = ph, speed = Math.hypot(v[0], v[1], v[2]), was = dot(N, at.n);
    if (was < 0.9) ph.hold(5.5); // tipping over the edge
    // The part of it that points at the pipe tips down the wall with the board.
    const { E } = (set(N, at.n), this.axes(N)), L = cross(E, N), vl = dot(v, L), into = Math.sqrt(Math.max(0, speed * speed - vl * vl)) * (was < 0.9 ? -1 : sign(dot(v, E)));
    for (let i = 0; i < 3; i++) v[i] = L[i] * vl + E[i] * into;
    set(ph.up, N); this.steady = 0;
  }
  // Down the pipe and right, in the snow with normal n.
  axes(n) { set(this.D, inPlane(this.axis, n)); set(this.W, cross(this.D, n)); set(this.E, inPlane([this.at.ox, 0, -this.at.od], n)); return this; }
  // Onto the snow, from a little off it. Leaves N and `at` as they are there.
  settle(p) {
    const { pipe, at, ph: { N } } = this;
    for (let i = 0; i < 3; i++) {
      pipe.probe(p[0], p[1], p[2], at);
      if (Math.abs(at.gap) < 1e-6) break;
      for (let k = 0; k < 3; k++) p[k] -= at.n[k] * at.gap;
    }
    set(N, at.n);
  }
  // m/s up over the lip, which itself sinks away as you go down the pipe.
  rise(vd, out) { return out * Math.sin(this.at.angle) + vd * this.pipe.fall * 0.95; }
  sense(speed, out) {
    const { at, pipe, ph } = this, P = ph.state.pipe;
    P.side = at.side; P.steep = at.angle; P.high = sat(at.h / Math.max(at.high, 1)); P.over = 0;
    const left = Math.max(at.arc - at.a, 0), s = out / Math.max(speed, 1);
    // What the speed we have would leave us with up there, wherever on the way we are: how the swing is doing.
    P.now = Math.sqrt(Math.max(0, speed * speed - 2 * this.base.gravity * (at.high - at.h))) * (speed * speed > 2 * this.base.gravity * (at.high - at.h) ? 1 : 0);
    P.room = s > 0.15 ? left / s : Infinity;
    P.up = s > 0.15 ? Math.sqrt(Math.max(0, speed * speed - 2 * this.base.gravity * Math.max(at.high - at.h - left / s * Math.sqrt(1 - s * s) * pipe.fall, 0))) * s : -1;
  }
  // Metres to the lip, for a jump that is let go of now. See lipAhead() in physics.js. On the way up a wall it always waits for the lip, however
  // early it comes: sprung off half way up you would sail over the lip without having used it.
  lipAhead(speed) {
    const { on, room, up } = this.ph.state.pipe, { earlyTime, lipReach } = this.base;
    return !on ? null : this.climbing() ? Math.min(room, Math.max(earlyTime * speed, lipReach)) : up > 0.5 ? room : Infinity;
  }
  climbing() { const { steep, up, room } = this.ph.state.pipe; return steep > T.climb && up > T.leastUp && room < Infinity; }

  // --- Over the lip ----------------------------------------------------------------------------------
  launch() {
    const { ph, at } = this, { v, c, p, N, state: R } = ph, a = R.air, P = R.pipe, popped = !!ph.queued, q = ph.queued;
    ph.hold(8);
    this.frame = null;
    if (popped) this.pop(q.charge, q.perfect);
    ph.queued = null;
    const nose = norm(v);
    for (let i = 0; i < 3; i++) c[i] = p[i] + N[i] * this.base.com;
    ph.setMode('air'); ph.clearAir();
    set(ph.launchUp, N); set(ph.baseUp, N);
    ph.wasSwitch = R.isSwitch; ph.spin0 = R.isSwitch ? Math.PI : 0;
    ph.cleared = true; ph.cork = 0; ph.press = 0; ph.bend = 0; ph.offDeck = false; ph.realLip = true;
    P.flying = true; P.side = at.side; P.on = false; P.over = 0;
    this.deep = popped && q.perfect ? T.perfect : T.deep;
    this.from = qbasis(...rig(nose, N)); a.off = 'wall';
    this.aim();
    a.big = a.eta > 1.6; a.asked = popped; a.free = true;
    ph.coyote = popped ? 0 : this.base.coyote;
    // Keys still down from carving and pumping are not tricks: they count once they are pressed afresh.
    const { steer, pitch } = ph.input;
    ph.carried = popped ? 0 : Math.sign(Math.abs(pitch) < 0.12 ? 0 : pitch);
    this.carried = popped ? 0 : Math.sign(Math.abs(steer) < 0.12 ? 0 : steer);
    if (popped) ph.prewind();
    ph.tricks.takeoff();
    ph.bus.emit('takeoff', { speed: Math.hypot(v[0], v[1], v[2]), kicker: false, big: a.big, off: 'wall' });
  }
  pop(charge, perfect) {
    const { ph } = this, power = lerp(this.base.popMin, this.base.popMax, charge) * (perfect ? this.base.perfectPop : 0.8) * this.base.lipPop * T.pop;
    ph.v[1] += power; ph.charge = 0; ph.loading = false;
    ph.bus.emit('pop', { power: charge, perfect });
  }
  // A jump let go of just after the lip, see latePop() in physics.js.
  late(charge, perfect) { this.pop(charge, perfect); if (perfect) this.deep = T.perfect; this.carried = 0; this.aim(); }
  // Takes off what would carry you out over the deck, or adds what it takes to come back: the very flight that ends `deep` metres below
  // the lip, on the snow.
  aim() {
    const { ph, pipe, look, at } = this, { c, v } = ph, ox = at.ox, oz = -at.od, { gravity: g, airDrag, com } = this.base;
    const vh = v[0] * ox + v[2] * oz;
    const keep = [v[0] - ox * vh, v[2] - oz * vh];
    v[1] = Math.min(v[1], Math.sqrt(2 * g * T.enough));
    let w = 0;
    for (let i = 0; i < 4; i++) {
      let x = c[0], y = c[1], z = c[2], vx = keep[0] + ox * w, vy = v[1], vz = keep[1] + oz * w, t = 0;
      while (t < 9) {
        const k = 1 - airDrag * Math.hypot(vx, vy, vz) * STRIDE, ny = vy * k - g * STRIDE, y1 = y + (vy + ny) * 0.5 * STRIDE;
        const z1 = z + vz * (1 + k) * 0.5 * STRIDE, x1 = x + vx * (1 + k) * 0.5 * STRIDE, under = y1 - pipe.lipAt(-z1) + this.deep;
        if (ny < 0 && under < 0) { const f = clamp((y - pipe.lipAt(-z) + this.deep) / Math.max(y - pipe.lipAt(-z) + this.deep - under, 1e-6), 0, 1); x += (x1 - x) * f; y += (y1 - y) * f; z += (z1 - z) * f; t += STRIDE * f; break; }
        x = x1; y = y1; z = z1; vx *= k; vy = ny; vz *= k; t += STRIDE;
      }
      pipe.probe(x, y, z, look);
      if (t < 0.05) break;
      w += (look.gap - com * 0.97) / Math.max(0.3, Math.hypot(look.n[0], look.n[2])) / t; // further out if there is still air under the board
    }
    v[0] = keep[0] + ox * w; v[2] = keep[1] + oz * w;
    ph.predict();
  }
  // Somebody who holds on to the key they carved up the wall with does not mean to spin.
  stick(steer) { if (steer * this.carried <= 0.12) this.carried = 0; return this.carried ? 0 : steer; }

  // The frame tricks hang on, for physics.airAxes(): nose the way we left, nose the way we come down, and half way between the two on
  // our side in the sky, a bit more upright the higher we are. Null outside the pipe.
  air() {
    const { ph, pipe } = this, { state: { air: a }, landUp, F, S, baseUp: U } = ph, L = a.landing;
    if (!this.from) { // some other jump: does it end in here?
      if (!pipe.inside(L[0], -L[2])) return false;
      this.from = qbasis(...rig([Math.sin(ph.yaw), 0, -Math.cos(ph.yaw)], ph.launchUp));
    }
    const s = sat(a.t / Math.max(a.t + a.eta, 0.01)), e = smooth(0.04, 0.96, s);
    const q = this.frame = qslerp(this.from, qbasis(...rig(this.down(a.eta), landUp)), e);
    set(F, qrot(q, X)); set(U, qrot(q, Y));
    const k = T.tilt * Math.sin(Math.PI * s) ** 1.5 * sat((a.t + a.eta - 0.5) / 1.3);
    set(U, norm([U[0] * (1 - k), U[1] * (1 - k) + k, U[2] * (1 - k)])); set(F, inPlane(F, U));
    set(S, cross(F, U));
    return true;
  }
  // Which way we will be going when we touch down.
  down(eta) { const { v } = this.ph; return [v[0], v[1] - this.base.gravity * eta, v[2]]; }
  // Every step in the air.
  fly() {
    const { ph, pipe } = this, { c, state: { pipe: P } } = ph;
    if (P.flying) P.over = Math.max(0, c[1] - pipe.lipAt(-c[2]));
    return P.flying;
  }

  // --- And back ----------------------------------------------------------------------------------------
  // Called by land() once it has worked out how it went. The side it was, or 0 if it was some other jump.
  landed({ quality, air }) {
    const { ph } = this, { p, state: R } = ph, P = R.pipe, flew = P.flying, over = R.air.apex;
    if (ph.world.plan.superpipe.inside(p[0], -p[2])) this.settle(p);
    P.flying = false; this.from = null;
    if (!flew) return 0;
    this.row(P.hits + 1); P.best = Math.max(P.best, over);
    ph.bus.emit('hit', { over, side: P.side, n: P.hits, air, quality });
    return P.side;
  }
  row(n) { this.ph.state.pipe.hits = n; }

  // Where somebody is put back who fell in here: down on the flat, going at a wall.
  respawn(d) {
    const { ph, pipe } = this;
    if (d < pipe.d0 - 4 || d > pipe.last) return false;
    const { p, v, N } = ph, side = ph.state.pipe.side;
    p[0] = pipe.x0; p[2] = -d; p[1] = pipe.floorAt(d); this.settle(p); set(ph.up, N);
    this.axes(N);
    const c = Math.cos(T.respawnLean), s = -Math.sin(T.respawnLean) * side;
    for (let i = 0; i < 3; i++) v[i] = (this.D[i] * c + this.W[i] * s) * T.respawn;
    ph.yaw = Math.atan2(v[0], -v[2]);
    return true;
  }
}
const SLACK = 0.06; // metres past the lip that still count as wall: the last step before it may end a hair outside, and the snow there faces up
const X = [1, 0, 0], Y = [0, 1, 0];
// Board axes from a nose and an up that are nearly square to each other.
function rig(nose, up) { const x = inPlane(nose, up); return [x, up, cross(x, up)]; }
