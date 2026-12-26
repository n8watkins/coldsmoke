// Faults that were in the game once and must not come back. Each test carries the name its fault had in the report.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { LEVELS, levelOf } from '../js/levels.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { Goals } from '../js/goals.js';
import { Judges } from '../js/judges.js';
import { settingsFrom, addLevels, addBests, addMoves } from '../js/keep.js';
import { Pose } from '../js/pose.js';
import { clamp, qrot, rng, smooth } from '../js/math.js';

// The mountain around the run: as the plan has it, and with something more, as another graphics card or another setting would see it.
const around = (p, more = 0) => ({ at(x, z) {
  const d = -z, u = Math.abs(x - p.at(p.cx, d));
  return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)) + more * Math.sin(x * 0.37) * Math.sin(z * 0.29);
} });
const worlds = {};
const world = (id, more = 0) => worlds[id + more] ||= (async () => {
  const level = levelOf(id), p = planCourse(level.seed || 1, level), region = around(p, more);
  return buildWorld(p, await sculpt(p, region, async () => {}), region, async () => {}, around(p));
})();

// One run. control(R, dt) holds the keys, look({ R, ph, t }) sees every frame.
const still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false });
const GRABS = ['indy', 'melon', 'mute', 'tail'];
function ride(w, control, { limit = 300, look = () => {}, bus = new Bus(), from = 0 } = {}) {
  const ph = new Physics(w, bus), R = ph.state; let done = null;
  bus.on('finish', (e) => { done = e; });
  ph.start(); if (from) { ph.respawn(from); R.immune = 0; }
  for (let t = 0; t < limit && !done; t += 1 / 60) { ph.step(control(R, 1 / 60), 1 / 60); if (look({ R, ph, t }) === false) break; }
  return { ph, R, results: done };
}
const bot = (w, options) => { const b = new Autopilot(w, options); return (R, dt) => b.control(R, dt); };
function masher(seed) { // hits everything at random
  const r = rng(seed * 71 + 5), now = still(); let left = 0, o = still();
  return (R, dt) => {
    if ((left -= dt) < 0) { left = r.range(0.05, 0.6); o = { steer: r.pick([-1, -1, 0, 1, 1]), pitch: r.pick([-1, 0, 0, 1]), jump: r() < 0.4, grab: r() < 0.3 ? r.pick(GRABS) : null, boost: r() < 0.3 }; }
    const to = (x, want) => x + clamp(want - x, -9 * dt, 9 * dt);
    return Object.assign(now, o, { steer: to(now.steer, o.steer), pitch: to(now.pitch, o.pitch) });
  };
}
// The longest anybody was more than 40 cm inside the mountain, s
function buried(w, control, options) {
  let secs = 0, most = 0, stuck = 0, wait = 0, d = 0;
  const { results } = ride(w, control, { ...options, look({ R }) {
    const deep = R.mode !== 'crash' && R.mode !== 'ready' && w.terrainAt(R.pos[0], R.pos[2]) - R.pos[1] > 0.4;
    secs = deep ? secs + 1 / 60 : 0; most = Math.max(most, secs);
    if (R.d > d + 10) { d = R.d; wait = 0; } else stuck = Math.max(stuck, wait += 1 / 60);
  } });
  return { most, stuck, results };
}

test('ride-1: the walls of The Needle are solid, and nobody hangs between them', async () => {
  const w = await world('the-needle');
  for (let s = 1; s <= 8; s++) {
    const m = buried(w, masher(s)), b = buried(w, bot(w, { skill: 0.4, seed: s }));
    assert.ok(m.results && b.results, 'everybody gets down');
    assert.ok(m.most < 0.25 && b.most < 0.1, `inside the rock for ${m.most.toFixed(2)} and ${b.most.toFixed(2)} s, run ${s}`);
    assert.ok(m.stuck < 9 && b.stuck < 7, `held up for ${m.stuck.toFixed(1)} and ${b.stuck.toFixed(1)} s, run ${s}`);
  }
});
test('ride-1: into a wall at a shallow angle you slide along it, straight into it you fall', async () => {
  const w = await world('the-needle'), n = { places: 0, fell: 0, slid: 0 };
  const lean = (x, z) => { const gx = w.terrainAt(x + 0.5, z) - w.terrainAt(x - 0.5, z), gz = w.terrainAt(x, z + 0.5) - w.terrainAt(x, z - 0.5), l = Math.hypot(gx, gz); return [l, -gx / l, -gz / l]; };
  for (let d = 300; d < 1100; d += 3) for (const side of [-1, 1]) for (let u = 8; u < 34; u++) {
    const x = w.plan.at(w.plan.cx, d) + side * u, [steep, ox, oz] = lean(x, -d);
    if (steep < 3) continue;
    // Four metres out from this wall, on ground one can ride on, well below it and in plain view of it.
    const x0 = x + ox * 4, z0 = -d + oz * 4, y0 = w.heightAt(x0, z0);
    if (lean(x0, z0)[0] > 1.2 || w.terrainAt(x, -d) - y0 < 3 || Math.abs(w.terrainAt(x0 - ox * 1.5, z0 - oz * 1.5) - y0) > 1) continue;
    n.places++;
    for (const angle of [85, 20]) {
      const a = angle * Math.PI / 180, bus = new Bus(), ph = new Physics(w, bus), R = ph.state, s = ox > 0 ? 1 : -1; let what = '';
      bus.on('crash', (e) => { what ||= e.what; });
      ph.start(); ph.respawn(d); R.immune = 0;
      ph.p[0] = x0; ph.p[1] = y0; ph.p[2] = z0;
      ph.v[0] = 18 * (-ox * Math.sin(a) + oz * s * Math.cos(a)); ph.v[1] = 0; ph.v[2] = 18 * (-oz * Math.sin(a) - ox * s * Math.cos(a)); ph.faceTravel();
      for (let t = 0; t < 0.5 && !what; t += 1 / 60) ph.step(still(), 1 / 60);
      if (angle > 45) n.fell += what === 'wall'; else n.slid += !what;
    }
    break;
  }
  // Where snow is heaped against the foot of it you ride up that and come round, so not every wall throws you.
  assert.ok(n.places > 20 && n.fell > n.places * 0.45 && n.slid > n.places * 0.8, JSON.stringify(n));
});
test('ride-2: rolling off a rail or a lip nobody rides through the snow, and nobody hangs on the edge of a ramp', async () => {
  for (const [id, seeds] of [['first-tracks', 12], ['top-to-bottom', 6]]) {
    const w = await world(id);
    for (let s = 1; s <= seeds; s++) {
      const bus = new Bus(), tries = []; let most = 0;
      bus.on('takeoff', () => { tries.push(bus.now); most = Math.max(most, tries.filter((t) => t > bus.now - 0.5).length); });
      const b = bot(w, { skill: [1, 0.7, 0.4][s % 3], seed: s }), m = buried(w, (R, dt) => { bus.now = R.time; return b(R, dt); }, { bus });
      assert.ok(m.results, id); assert.ok(m.most < 0.15, `${id} ${s}: ${m.most.toFixed(2)} s under the snow`); assert.ok(most < 5, `${id} ${s}: ${most} takeoffs in half a second`);
    }
  }
});
test('ride-7: trees, rocks and posts stand in the same places on every graphics setting', async () => {
  for (const id of ['old-growth', 'the-needle', 'top-to-bottom']) {
    const a = await world(id), b = await world(id, 3), places = (w) => ['trees', 'rocks', 'posts'].map((k) => {
      const D = w[k].data || w[k], n = w[k].data ? 8 : 4, out = [];
      for (let i = 0; i < D.length; i++) if (i % n !== 1) out.push(D[i]); // all but how high the ground is there
      return out;
    });
    assert.ok(Math.abs(a.terrainAt(225, -900) - b.terrainAt(225, -900)) + Math.abs(a.terrainAt(-215, -1500) - b.terrainAt(-215, -1500)) > 0.1, 'the two do differ');
    assert.deepEqual(places(a), places(b), id);
    for (let d = 0; d < 3900; d += 50) for (const x of [-190, -60, 0, 77, 190]) assert.equal(a.heightAt(x, -d), b.heightAt(x, -d), 'the run is the same');
  }
});

// Hop, spin once, grab, land, and again, all the way down, a different grab each time. real: spins and grabs only off real jumps, and rests between.
function hopper(w, seed, real = false) {
  const r = rng(seed * 31 + 5), b = bot(w, { seed, skill: 0.6 }); let held = 0, rest = 0, n = 0, way = 1;
  return (R, dt) => {
    const o = { ...still(), steer: R.mode === 'ground' ? b(R, dt).steer : 0 };
    if (R.mode === 'ground') { rest += dt; held = rest > 0.12 ? held + dt : 0; o.jump = held > 0 && held < 0.5; if (held >= 0.5) { held = 0; rest = -0.1; n++; way = r() < 0.5 ? -1 : 1; } }
    if (R.mode === 'air') { const a = R.air, left = Math.PI * 2 - Math.abs(a.spin), on = !real || a.off !== 'snow'; o.steer = on && left > 0.5 && a.eta > 0.25 ? way : 0; o.grab = on && a.t > 0.12 && a.eta > 0.3 ? GRABS[n % 4] : null; rest = held = 0; }
    return o;
  };
}
// On the way they cannot help riding over the jumps as well, so the two come out much alike where there is one after the other.
const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
test('ride-3: hopping on the plain snow never pays better than using the jumps', async () => {
  for (const id of ['night-shift', 'finals-day', 'top-to-bottom', 'first-tracks']) {
    const w = await world(id), hops = [], jumps = [], good = [];
    for (let s = 1; s <= 14; s++) { hops.push(ride(w, hopper(w, s)).R.score); jumps.push(ride(w, hopper(w, s, true)).R.score); good.push(ride(w, bot(w, { seed: s })).R.score); }
    const best = Math.max(middle(jumps), middle(good));
    if (process.env.SAY) console.log(id, 'hops', middle(hops), 'jumps', middle(jumps), 'bot', middle(good));
    assert.ok(middle(hops) < best * 1.03, `${id}: ${middle(hops)} for hopping, ${best} for jumping`);
  }
});

// A run with its goals, as game.js does it
function play(w, id, control) {
  const bus = new Bus(), goals = new Goals(bus); let on = false;
  goals.set(levelOf(id).goals, [], w.plan);
  const r = ride(w, (R, dt) => { if (!on) { goals.start(R); on = true; } goals.update(R); return control(R, dt); }, { bus, look: ({ R, ph }) => { if (control.asks?.(R)) ph.respawn(R.d, true); } });
  assert.ok(r.results, id); return goals.report();
}
test('ride-4: no goal is reached by doing nothing, on any level', async () => {
  for (const { id } of LEVELS) for (const g of play(await world(id), id, still)) assert.ok(!g.done, `${id}: ${g.text}`);
});
test('ride-5: giving up is a fall, and hands out nothing', async () => {
  for (const [id, every] of [['old-growth', 1.9], ['old-growth', 4], ['elbow-room', 3], ['finals-day', 5]]) {
    let last = 0; const control = () => still(); control.asks = (R) => { if (R.time < last + every) return false; last = R.time; return true; };
    for (const g of play(await world(id), id, control)) { assert.ok(!g.done, `${id}: ${g.text}`); if (g.move === 'gates') assert.ok(g.at < 8, `${g.at} gates for pressing R every ${every} s`); }
  }
  const bus = new Bus(), g = new Goals(bus), j = new Judges(bus); g.set([{ kind: 'clean' }, { kind: 'brakeless' }, { kind: 'jumps', n: 5 }]); g.start({ d: 0 }); j.start({});
  bus.emit('respawn', { d: 5, asked: false }); assert.deepEqual(g.report().map((x) => x.lost), [false, false, false], 'being set free is no fall'); assert.equal(j.falls, 0);
  bus.emit('respawn', { d: 5, asked: true }); assert.deepEqual(g.report().map((x) => x.lost), [true, true, false]); assert.equal(j.falls, 1);
});

test('ride-5: whoever presses R while lying there after a crash has fallen once, not twice', async () => {
  const w = await world('finals-day'), bus = new Bus(), j = new Judges(bus), ph = new Physics(w, bus), R = ph.state;
  j.start(w.plan); ph.start(); ph.respawn(300); R.immune = 0; for (let i = 0; i < 30; i++) ph.step(still(), 1 / 60);
  ph.crash('rock', 9, 0, 1); assert.equal(R.mode, 'crash'); assert.equal(j.falls, 1);
  ph.respawn(R.d, true); assert.equal(j.falls, 1); ph.respawn(R.d, true); assert.equal(j.falls, 2, 'once back on the board it is a fall again');
});

test('flow-8, new-5: what two tabs know is added up, and rubbish in the storage is quietly replaced', () => {
  const a = { 'old-growth': { done: [true, false, false], best: 900 } }, b = { 'old-growth': { done: [false, false, true], best: 400 }, free: { done: [true], best: 'x' } };
  assert.deepEqual(addLevels(a, b), { 'old-growth': { done: [true, false, true], best: 900 }, free: { done: [true, false, false], best: 0 } });
  for (const junk of [undefined, null, 7, 'x', [], { free: 3 }, { free: { done: 'yes' } }]) assert.deepEqual(addLevels(junk, a)['old-growth'], a['old-growth']);
  assert.deepEqual(addBests({ 7: 10, 8: 5 }, { 7: 3, 9: NaN }), { 7: 10, 8: 5 }); assert.deepEqual(addMoves(['spin'], ['spin', 'jump', 4]), ['spin', 'jump']); assert.deepEqual(addMoves('x', null), []);
  const plain = { quality: 'auto', music: 0.7, muted: false, seed: 7 }, checks = { music: (v) => v >= 0 && v <= 1, quality: (v) => ['auto', 'low'].includes(v), auto: (v) => v === 'low' };
  for (const music of ['loud', null, NaN, {}, -1, 40]) assert.equal(settingsFrom({ music }, plain, checks).music, 0.7);
  for (const junk of [null, 'x', [1], 3]) assert.deepEqual(settingsFrom(junk, plain, checks), plain);
  assert.deepEqual(settingsFrom({ music: 0, quality: 'ultra', auto: 'low', later: 1 }, plain, checks), { ...plain, music: 0, auto: 'low', later: 1 }, 'what is right stays, and so does what this version does not know');
  assert.ok(!('auto' in settingsFrom({ auto: 'x' }, plain, checks)));
});

test('new-6: nobody who goes down does it with their back inside a lip, on any kicker or anywhere on the run', async () => {
  for (const { id } of LEVELS) {
    const w = await world(id), spots = [];
    for (const k of w.kickers) for (const e of [-0.6, 0.1, 0.3, 0.9, 1.6]) for (const s of [-0.45, 0, 0.45]) spots.push([k.x + s * k.w, -k.z + e]);
    for (let d = 40; d < w.plan.marks.finish - 5; d += 60) spots.push([w.lineX(d), d]);
    for (const [x, d] of spots) for (const how of ['sit', 'kneel']) {
      const ph = new Physics(w, new Bus()), R = ph.state, pose = new Pose(); ph.start(); ph.respawn(d); R.immune = 0;
      ph.p[0] = x; ph.p[2] = -d; ph.p[1] = w.heightAt(x, -d); ph.sit(how); pose.reset();
      for (let i = 0; i < 60; i++) { ph.step(still(), 1 / 60); pose.solve(R, 1 / 60, w); }
      if (!R.rest) continue;
      const over = (p) => p[1] - w.heightAt(p[0], p[2]), knee = (l) => qrot(pose.root, l.E).map((v, i) => v + R.pos[i]);
      for (const p of [pose.points.hips, pose.points.head, ...pose.legs.map(knee)]) assert.ok(over(p) > -0.06, `${id} at ${d.toFixed(0)} m, ${how}: ${over(p).toFixed(2)} m`);
      assert.ok(Math.hypot(R.pos[0] - x, R.pos[2] + d) < 2.7, 'and not far from where they were');
    }
  }
});
test('new-6: moving over is done on the snow and without a jump', async () => {
  const w = await world('first-tracks'), k = w.kickers.find((o) => o.lipY - w.terrainAt(o.x, o.z - 0.3) > 1), ph = new Physics(w, new Bus()), R = ph.state;
  ph.start(); ph.respawn(-k.z + 0.4); R.immune = 0; ph.p[0] = k.x; ph.p[2] = k.z - 0.4; ph.p[1] = w.heightAt(k.x, k.z - 0.4); ph.sit('stand');
  let was = [...R.pos], most = 0, far = 0;
  for (let i = 0; i < 180; i++) { ph.step({ ...still(), pitch: i < 50 ? -1 : 0 }, 1 / 60); const step = Math.hypot(...R.pos.map((v, j) => v - was[j])); most = Math.max(most, step); far += step; was = [...R.pos]; }
  assert.equal(R.rest !== 'stand', true); assert.ok(far > 0.4, `${far} m`); assert.ok(most < 0.06, `${most} m in one frame`);
});

test('new-8: whoever comes out of the pipe still on an edge finds no tree there', async () => {
  const w = await world('fifty-feet'), out = w.plan.superpipe.d1;
  for (let s = 1; s <= 8; s++) for (const from of [130, 90, 50, 10]) for (const turn of [0, 0.9, 1.8, 3.5]) {
    const b = bot(w, { seed: s }), way = s % 2 ? 1 : -1; let hit = null; const bus = new Bus(); bus.on('crash', (e) => { if (e.what === 'tree') hit = e; });
    const { results } = ride(w, (R, dt) => (R.d < out - from ? b(R, dt) : { ...still(), steer: turn && Math.sin(R.time * Math.PI / turn) < 0 ? -way : way }), { bus });
    assert.ok(!hit, `seed ${s}, steering from ${from} m before the end`); assert.ok(results, 'and gets to the finish');
  }
});

// ---- The whole game, without a picture, a sound or a page
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : nothing), apply: () => nothing, construct: () => nothing, set: () => true });
const drawer = (first = {}) => { const data = Object.fromEntries(Object.entries(first).map(([k, v]) => [k, JSON.stringify(v)])); return { read: (k) => (k in data ? JSON.parse(data[k]) : null), get: (k, d) => (k in data ? JSON.parse(data[k]) ?? d : d), set: (k, v) => { data[k] = JSON.stringify(v); } }; };
async function game(query, store) {
  Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, innerWidth: 960, innerHeight: 540, devicePixelRatio: 1, requestAnimationFrame() {} });
  globalThis.document ||= { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: () => nothing, querySelector: () => null, head: nothing, documentElement: nothing, body: nothing, fonts: null };
  const { Game } = await import('../js/game.js'), said = {}, bus = new Bus();
  const ui = new Proxy({ opening: [0, 0, 1], news: {}, said, dial: { known: () => 'front', turn() {} } }, { get: (t, k) => (k in t ? t[k] : (...a) => { said[k] = a; }) });
  const g = new Game({ canvas: nothing, ui, input: { poll: () => ({ ...still(), pressed: new Set() }) }, audio: nothing, bus, store, query: new URLSearchParams(query) });
  Object.assign(g, { view: { light: nothing, terrain: nothing, cond: {}, setCondition(c) { this.cond = c; } }, forest: nothing, props: nothing, signs: nothing, rider: nothing, trails: nothing, particles: nothing, expose() {}, photograph: () => 'photo', tier: 'low' });
  const w = await world(g.level.id === 'free' ? 'elbow-room' : g.level.id); // which hill a free ride has does not matter here, only its number
  g.world = w; g.ride = new Physics(w, bus); g.demo = new Physics(w, g.demoBus); g.pilot = new Autopilot(w, { seed: 1 }); g.chase.setWorld(w); g.cinema.setWorld(w); g.R = g.demo.state; g.on = g.level; g.busy = false;
  return { g, bus, said };
}

test('flow-1: while the six moves are not all done in one run, the boards ask for every one of them again', async () => {
  const { g } = await game('level=first-tracks', drawer({ moves: ['steer', 'jump', 'spin', 'grab', 'grind'] })), asks = () => g.lessons.list.filter((l) => !l.known).map((l) => l.id);
  g.drop(); assert.equal(asks().length, 6);
  g.record['first-tracks'].done = [true, true, true]; g.drop(); assert.deepEqual(asks(), ['flip'], 'and once they are, nobody is told twice');
});
test('flow-6: a poor run on ?seed=42 leaves the best on 42 alone, and a good one is kept', async () => {
  const store = drawer({ bests: { 42: 30000, 7: 90000 } }), end = async (score) => { const { g, said } = await game('seed=42', store); g.drop(); g.finished({ score, tricks: [] }); g.results(); return said.results[1]; };
  let r = await end(1000); assert.deepEqual([r.best, r.isNew], [30000, false]); assert.deepEqual(store.read('bests'), { 42: 30000, 7: 90000 });
  r = await end(50000); assert.equal(r.isNew, true); assert.deepEqual(store.read('bests'), { 42: 50000, 7: 90000 });
});
test('flow-7: what the autopilot rides with ?bot is not put down to the player', async () => {
  const store = drawer(), { g } = await game('bot&level=first-tracks', store); g.drop();
  for (let n = 0; g.state === 'run' && n < 60 * 300; n++) g.advance(1 / 60);
  assert.equal(g.state, 'results'); for (const k of ['levels', 'bests', 'moves']) assert.equal(store.read(k), null, k);
});
