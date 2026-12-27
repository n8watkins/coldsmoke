// Every level as a place to ride: what stands on it, what you see coming, whether its goals can be reached, and whether everybody
// gets down. The whole mountain has world.test.mjs and ride.test.mjs to itself, on many seeds; here it only answers as a level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld, trunkRadius } from '../js/world.js';
import { Physics, RIDE } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Goals, describeGoal } from '../js/goals.js';
import { ZONES, levelOf } from '../js/levels.js';
import { Bus } from '../js/bus.js';
import { DEG, clamp, rng, smooth } from '../js/math.js';

// What each level promises. secs: how long it takes somebody who knows the way. up: when you are first in the air. idle: the longest
// time with nothing to do. room: metres from the easy line to the nearest solid thing. falls: how often somebody may fall who never
// touches a key, which among trees is a matter of luck.
const PROMISE = {
  'first-tracks': { secs: [75, 100], up: 22, idle: 5, room: 5, falls: 0 }, // the first lesson is steering, so the first jump can wait
  'old-growth': { secs: [70, 100], up: 3, idle: 5, room: 0.8, falls: 4 },
  'night-shift': { secs: [50, 75], up: 4, idle: 5, room: 5, falls: 0 },
  'the-needle': { secs: [45, 70], up: 3, idle: 5.5, room: 2.7, falls: 2 },
  'top-to-bottom': { secs: [110, 155], up: 3, idle: 6, room: 5, falls: 3 },
};
const FPS = 60, LIMIT = 300, WHOLE = 'top-to-bottom';

async function build(level) { // region.js needs a GPU, so a plain valley stands in for the mountains around the run
  const p = planCourse(level.seed, level);
  const region = {
    at(x, z) {
      const d = -z, u = Math.abs(x - p.at(p.cx, d));
      return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d));
    },
  };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}

// --- The riders ----------------------------------------------------------------------------------
const still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false });
const bot = (w, options) => { const b = new Autopilot(w, options); return (R, dt) => b.control(R, dt); };
const ease = (x, want, dt) => { const k = (want === 0 || want * x < 0 ? 17 : 9) * dt; return x + clamp(want - x, -k, k); }; // as input.js eases a key

// Steers for the gates, and leaves the rest to somebody else.
const forGates = (w, rest) => (R, dt) => {
  const o = rest(R, dt), g = w.gates.find((q) => q.d > R.d + 1.5);
  if (R.mode !== 'ground' || !g || g.d - R.d > R.speed * 2.4) return o;
  const off = (q) => (q.x - R.pos[0]) / Math.max((q.d - R.d) / Math.max(R.speed, 6), 0.25) - R.vel[0]; // how much faster it must go sideways
  const best = w.gates.filter((q) => Math.abs(q.d - g.d) < 3).sort((a, b) => Math.abs(off(a)) - Math.abs(off(b)))[0];
  return { ...o, steer: clamp(off(best) / 9, -1, 1) };
};
// Tucks and boosts wherever there is snow under the board.
const flatOut = (rest) => (R, dt) => { const o = rest(R, dt); return R.mode === 'ground' ? { ...o, pitch: 1, boost: R.boost > 0.25 || o.boost } : o; };
// Sees everything late and has only keys to steer with, and an unsteady hand.
function byHand(rider, seed) {
  const now = still(), r = rng(seed * 99 + 7), seen = [], push = (x) => (Math.abs(x) > 0.3 ? Math.sign(x) : 0);
  let t = 0, shake = 0, key = 0;
  return (R, dt) => {
    t += dt; seen.push({ t, ...rider(R, dt) });
    while (seen.length > 1 && seen[1].t <= t - 0.22) seen.shift();
    const then = seen[0].t > t - 0.2 ? still() : seen[0];
    shake += (r.range(-0.9, 0.9) - shake * 2.2) * dt * 4;
    const s = then.steer + shake * 0.28;
    if (key === 0 || Math.abs(s) < 0.12 || s * key < 0) key = push(s);
    return Object.assign(now, then, { steer: ease(now.steer, R.mode === 'ground' ? key : push(then.steer), dt), pitch: ease(now.pitch, push(then.pitch), dt) });
  };
}
// Hits everything, all the time.
function masher(seed) {
  const now = still(), r = rng(seed * 71 + 5);
  let left = 0, o = still();
  return (R, dt) => {
    if ((left -= dt) <= 0) {
      left = r.range(0.05, 0.6);
      o = { steer: r.pick([-1, -1, 0, 1, 1]), pitch: r.pick([-1, 0, 0, 1]), jump: r() < 0.4, grab: r() < 0.3 ? r.pick(['indy', 'melon', 'mute', 'tail']) : null, boost: r() < 0.3 };
    }
    return Object.assign(now, o, { steer: ease(now.steer, o.steer, dt), pitch: ease(now.pitch, o.pitch, dt) });
  };
}
const RIDERS = {
  cruiser: (w) => bot(w, { tricks: false }), // knows the way
  nobody: () => still,                       // presses nothing at all
  beginner: (w, seed) => byHand(forGates(w, bot(w, { skill: 0.3, seed })), seed),
  trickster: (w, seed) => bot(w, { seed }),
  slalomer: (w, seed) => forGates(w, bot(w, { seed })),
  racer: (w, seed) => flatOut(bot(w, { seed })),
  masher: (w, seed) => masher(seed),
};
const CROWD = { cruiser: 1, nobody: 1, beginner: 5, trickster: 3, slalomer: 2, racer: 2, masher: 1 };
const FEW = { cruiser: 1, nobody: 1, trickster: 6 }; // the whole mountain takes twice as long, and ride.test.mjs sends the rest down it

// --- One run -------------------------------------------------------------------------------------
function ride(w, level, who, seed) {
  const bus = new Bus(), ph = new Physics(w, bus), R = ph.state, goals = new Goals(bus), control = RIDERS[who](w, seed), dt = 1 / FPS;
  const run = { who, seed, finished: false, time: LIMIT, score: 0, crashes: [], up: LIMIT, gates: 0, floor: 0, stuck: 0, airs: [] }, track = [];
  let d = R.d, waited = 0, down = 0, off = 0, on = 0;
  bus.on('takeoff', () => { run.up = Math.min(run.up, on); off = R.d; });
  bus.on('land', (e) => run.airs.push({ from: off, to: R.d, t0: on - e.air, t1: on, air: e.air }));
  bus.on('crash', (e) => run.crashes.push(`${e.what} at ${R.d.toFixed(0)}`));
  bus.on('gate', () => run.gates++);
  bus.on('finish', (e) => Object.assign(run, { finished: true, time: e.time, score: e.score }));
  goals.set(level.goals, [], w.plan); ph.start(); goals.start(R);
  for (let k = 0; on < LIMIT && !run.finished; on += dt, k++) {
    if (k % 3 === 0) track.push({ t: on, d: R.d, x: R.pos[0], y: R.pos[1], h: R.height, v: R.speed });
    ph.step(control(R, dt), dt); goals.update(R);
    down = R.mode === 'crash' ? down + dt : 0; run.floor = Math.max(run.floor, down);
    if (R.d > d + 10) { d = R.d; waited = 0; } else run.stuck = Math.max(run.stuck, waited += dt);
  }
  run.goals = goals.report().map((g) => g.done);
  if (who === 'cruiser') Object.assign(run, { idle: idle(w, track, run.airs), surprises: surprises(w, track), pace: w.plan.gates.map((g) => track.find((o) => o.d >= g.d)?.v ?? 0) });
  return run;
}

// Everything on the run that a rider could be looking at or making for.
function things(w) {
  const { plan } = w, { at, cx } = plan, beside = (o) => at(cx, o.d) + o.u;
  return [
    ...w.gates.map((g, i) => ({ what: 'gate', d: g.d, x: g.x, h: 1.5, reach: 14, after: w.gates.slice(0, i).reverse().find((o) => o.d < g.d - 3 && o.d > g.d - 90)?.d })),
    ...w.kickers.map((k) => ({ what: 'kicker', d: -k.z, x: k.x, h: k.lipY - w.terrainAt(k.x, k.z), reach: 24 })),
    ...plan.lips.map((l) => ({ what: 'lip', d: l.d, x: l.flow ? w.lineX(l.d) : beside(l), h: 0.25, reach: 24 })),
    ...plan.cliffs.map((c) => ({ what: 'ledge', d: c.d, x: beside(c), h: 0.25, reach: 40 })),
    ...plan.boulders.map((b) => ({ what: 'rock', d: b.d, x: beside(b), h: b.r, reach: 9 })),
    ...w.rails.map((r) => ({ what: r.kind, d: -r.pts[2], end: -r.pts[r.pts.length - 1], x: r.pts[0], h: 0.7, reach: 14 })),
    { what: 'finish', d: plan.marks.finish, x: w.lineX(plan.marks.finish), h: 3, reach: 99 },
  ];
}
// The longest time on this ride between one thing and the next. Being in the air is something to do.
function idle(w, track, airs) {
  const when = (d) => track.find((o) => o.d >= d), spans = airs.filter((a) => a.air > 0.5).map((a) => [a.t0, a.t1, 'landing', a.to]);
  for (const o of things(w)) { const a = when(o.d); if (a && Math.abs(a.x - o.x) < o.reach) spans.push([a.t, when(o.end ?? o.d)?.t ?? a.t, o.what, o.d]); }
  let last = 0, from = 'the gate', worst = { secs: 0 };
  for (const [t0, t1, what, d] of spans.sort((a, b) => a[0] - b[0])) {
    if (t0 - last > worst.secs) worst = { secs: t0 - last, text: `from ${from} to the ${what} at ${d.toFixed(0)}` };
    if (t1 > last) { last = t1; from = `the ${what} at ${d.toFixed(0)}`; }
  }
  return worst;
}
// What comes as a surprise: you do not see it from the gate before, nor have you had a good look at it while there still was a second
// left to do something about it.
function surprises(w, track) {
  const out = [], sees = (i, x, y, z) => { // from where the chase camera is at that moment, over the snow in between
    const a = track[i - 1], b = track[i + 1], o = track[i], dx = b.x - a.x, dd = b.d - a.d, l = Math.hypot(dx, dd) || 1;
    const X = o.x - (dx / l) * 5.7, Z = -o.d + (dd / l) * 5.7, Y = o.h > 1 ? o.y + 2.2 : w.heightAt(X, Z) + 1.5, n = Math.ceil(Math.hypot(x - X, z - Z) / 1.5);
    for (let k = 1; k < n; k++) if (w.heightAt(X + (x - X) * k / n, Z + (z - Z) * k / n) > Y + (y - Y) * k / n) return false;
    return true;
  };
  for (const { what, d, x, h, after } of things(w)) {
    const i = track.findIndex((o) => o.d >= d), y = w.terrainAt(x, -d) + h; let seen = 0;
    if (i < 90 || Math.abs(track[i].x - x) > 40) continue; // the first few are seen from the start
    if (after && sees(track.findIndex((o) => o.d >= after), x, y, -d)) continue;
    for (let k = i - 80; k <= i - 20; k += 2) if (sees(k, x, y, -d)) seen += 0.1;
    if (seen < 0.7) out.push(`the ${what} at ${d.toFixed(0)}, seen for ${seen.toFixed(1)} s`);
  }
  return out;
}
// Fall at every spot of the run, get put back, and press nothing: do you get three seconds to find your feet, and move on?
function falls(w) {
  const out = [];
  for (let d = 4; d < w.plan.marks.finish - 30; d += 12) {
    const bus = new Bus(), ph = new Physics(w, bus), R = ph.state, hands = still(); let hit = null, t = 0;
    bus.on('crash', (e) => { hit ??= `${e.what} after ${t.toFixed(1)} s`; });
    ph.start(); ph.respawn(d); const from = R.d;
    for (; t < 3; t += 1 / FPS) ph.step(hands, 1 / FPS);
    if (hit || R.d - from < 14) out.push(`put back at ${from.toFixed(0)}: ${hit || `only ${(R.d - from).toFixed(0)} m in three seconds`}`);
  }
  return out;
}

// --- All of them, on three threads -----------------------------------------------------------------
if (!isMainThread) for (const id of workerData) {
  const level = levelOf(id), w = await build(level), crowd = id === WHOLE ? FEW : CROWD;
  for (const who in crowd) for (let i = 0; i < crowd[who]; i++) parentPort.postMessage({ id, run: ride(w, level, who, 21 + i * 17) });
  parentPort.postMessage({ id, falls: falls(w) });
} else {
  const found = Object.fromEntries(Object.keys(PROMISE).map((id) => [id, { runs: [], falls: null }])), worlds = {};
  const riding = [['first-tracks', 'the-needle'], ['old-growth', 'night-shift'], [WHOLE]].map((ids) => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: ids });
    worker.on('message', ({ id, run, falls }) => { if (run) found[id].runs.push(run); else found[id].falls = falls; }); worker.on('error', fail); worker.on('exit', done);
  }));
  for (const id in PROMISE) worlds[id] = await build(levelOf(id));
  await Promise.all(riding);

  for (const id in PROMISE) {
    const level = levelOf(id), promise = PROMISE[id], w = worlds[id], { plan } = w, { at, cx, marks } = plan, { runs } = found[id];
    const of = (who) => runs.filter((r) => r.who === who), middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    const free = (x, d) => { // metres from here to the nearest solid thing
      let r = 14;
      w.treesNear(x, -d, r + 1, (i, q) => { r = Math.min(r, Math.sqrt(q) - trunkRadius(w.trees.data[i * 8 + 3])); });
      w.rocksNear(x, -d, r + 6, (i, q) => { r = Math.min(r, Math.sqrt(q) - w.rocks.data[i * 8 + 3]); });
      for (let i = 0; i < w.posts.length; i += 4) r = Math.min(r, Math.hypot(w.posts[i] - x, w.posts[i + 2] + d) - w.posts[i + 3]);
      return r;
    };
    const open = (x, d, need, what) => { const r = free(x, d); assert(r >= need, `${what}: something solid ${r.toFixed(1)} m away at ${d.toFixed(0)}, want ${need.toFixed(1)}`); };

    test(`${level.name}: a run from the gate to the finish, through country with a name`, () => {
      assert(plan.zones.length >= 2, 'more than one kind of country'); assert(marks.finish > 800 && marks.finish < 3700, `${marks.finish} m long`);
      plan.zones.forEach((z, i) => { assert(ZONES[z.name], `${z.name} is in nobody's list`); if (i) assert(z.d0 >= plan.zones[i - 1].d0, `${z.name} is out of order`); });
      const all = [...plan.kickers, ...plan.lips, ...plan.cliffs, ...plan.rails, ...plan.gates];
      assert(all.length > 6, `only ${all.length} things to ride`);
      for (const { d, u } of all) assert(d > 0 && d < marks.finish && Math.abs(u) < at(plan.W, d) + 2, `something at ${d.toFixed(0)}, ${u.toFixed(0)} m off the middle, is not on the run`);
      for (let d = marks.finish; d < marks.finish + 60; d += 5) {
        assert(Math.atan(at(plan.P, d) - at(plan.P, d + 1)) < 10 * DEG, 'the finish is flat enough to stop on'); open(at(cx, d), d, 5, 'where you stop');
      }
      assert((plan.lamps || []).length <= 14, 'more light than a weak machine can take');
    });

    test(`${level.name}: nothing solid in the way`, () => {
      for (let d = -6; d < marks.finish; d++) open(w.lineX(d), d, promise.room, 'the easy line');
      for (const g of w.gates) for (let s = -4; s <= 4; s++) open(g.x, g.d + s, g.w / 2 - 0.2, 'a gate');
      for (const k of w.kickers) for (let s = -k.len - 30; s < (k.mega ? 200 : 100); s += 2) open(k.x, -k.z + s, 3.5, 'a kicker');
      for (const l of plan.lips) for (let s = -l.len - 10; s < 40; s += 2) open(l.flow ? w.lineX(l.d + s) : at(cx, l.d) + l.u, l.d + s, Math.min(l.w, 4), 'a lip');
      for (const c of plan.cliffs) for (let s = -20; s < 60; s += 2) open(w.lineX(c.d + s), c.d + s, 3, 'a ledge');
      for (const { kind, pts } of w.rails) for (let i = 0; i < pts.length; i += 3) open(pts[i], -pts[i + 2], 1.5, `a ${kind}`);
    });

    test(`${level.name}: one gate leads to the next`, () => {
      const [{ pace }] = of('cruiser'), { gates } = plan;
      // How far sideways from one gate to the next, for every metre down, keeping 0.6 m off the poles.
      const over = (a, b) => { const du = b.u - a.u; return Math.sign(du) * Math.max(0, Math.abs(du) - (a.w + b.w) / 2 + 1.2) / (b.d - a.d); };
      for (let i = 1; i < gates.length - 1; i++) {
        const [a, b, c] = [gates[i - 1], gates[i], gates[i + 1]], v = pace[i], R = v * (RIDE.turnSpeed + v) / RIDE.turn; // the tightest arc at this speed
        if (b.d - a.d < 3 || c.d - b.d < 3 || c.d - a.d > 180) continue; // side by side, or the start of another string
        const turn = Math.abs(over(b, c) - over(a, b)), can = (c.d - a.d) / 2 / R;
        assert(turn < can * 0.4, `at ${b.d.toFixed(0)} the gates ask for ${(turn / DEG).toFixed(0)} degrees, and all a board can do there is ${(can / DEG).toFixed(0)}`);
      }
      const rows = gates.filter((g, i) => !i || g.d - gates[i - 1].d > 3).length, best = Math.max(...runs.map((r) => r.gates));
      assert(best >= rows * 0.8, `nobody rode more than ${best} of ${rows}`);
    });

    test(`${level.name}: everybody gets down, whatever they press`, () => {
      for (const r of runs) {
        const who = `${r.who} ${r.seed}`;
        assert(r.finished, `${who} never got down`); assert(r.stuck < 9, `${who}: ${r.stuck.toFixed(1)} s in one place`); assert(r.floor < 2.6, `${who}: ${r.floor.toFixed(1)} s on the floor`);
      }
      assert.deepEqual(of('cruiser')[0].crashes, [], 'the easy line is easy');
      assert(of('nobody')[0].crashes.length <= promise.falls, `without touching a key: ${of('nobody')[0].crashes}`);
      assert(middle([...of('beginner'), ...of('trickster')].map((r) => r.crashes.length)) <= 2, 'an ordinary run has two falls at most');
      assert.deepEqual(found[id].falls, [], 'a fall leaves you somewhere you can ride on from');
    });

    test(`${level.name}: starts at once and keeps you busy`, (t) => {
      const [c] = of('cruiser'), [lo, hi] = promise.secs;
      t.diagnostic(`${c.time.toFixed(0)} s for the cruiser, in the air after ${c.up.toFixed(1)} s, longest wait ${c.idle.secs.toFixed(1)} s ${c.idle.text}`);
      for (const who of new Set(runs.map((r) => r.who))) {
        const all = of(who), span = (f) => { const a = all.map(f).sort((x, y) => x - y).map(Math.round), z = a[a.length - 1]; return a[0] === z ? `${z}` : `${a[0]} to ${z}`; };
        t.diagnostic(`${who.padEnd(10)} ${span((r) => r.time)} s, crashes ${span((r) => r.crashes.length)}, gates ${span((r) => r.gates)}, points ${span((r) => r.score)}, goals ${level.goals.map((g, i) => `${g.kind} ${all.filter((r) => r.goals[i]).length}/${all.length}`).join(' ')}`);
      }
      assert(c.time > lo && c.time < hi, `${c.time.toFixed(0)} s`); assert(c.up < promise.up, `not in the air before ${c.up.toFixed(1)} s`);
      assert(c.idle.secs < promise.idle, `${c.idle.secs.toFixed(1)} s of nothing, ${c.idle.text}`);
      assert.deepEqual(c.surprises, [], 'you see what is coming');
    });

    test(`${level.name}: every goal can be reached, and none falls into your lap`, () => {
      level.goals.forEach((g, i) => assert(runs.some((r) => r.goals[i]), `nobody could do this: ${describeGoal(g).text}`));
      assert(of('nobody')[0].goals.filter(Boolean).length <= 1, 'one goal at most for pressing nothing');
    });
  }

  test('First Tracks: its jumps leave time for the move they teach, even for somebody who presses nothing', () => {
    const { plan } = worlds['first-tracks'], [r] = found['first-tracks'].runs.filter((q) => q.who === 'nobody'), need = { spin: 1, grab: 1, flip: 1.5 };
    for (const l of plan.lessons) if (need[l.id]) {
      const airs = r.airs.filter((a) => a.from >= l.d0 && a.from <= l.d1 && a.air > 0.5);
      assert(airs.length >= 2, `${airs.length} jumps to learn to ${l.id} on`);
      for (const a of airs) assert(a.air >= need[l.id], `${a.air.toFixed(2)} s in the air at ${a.from.toFixed(0)}, to learn to ${l.id}`);
    }
  });
}
