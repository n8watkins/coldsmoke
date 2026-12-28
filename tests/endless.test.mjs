// The run that never ends (chain.js): whole mountains in a row, joined in a cloud where nobody can tell one from the other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt, shoulder, MAP_H, D0 } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { ENDLESS, ZONES } from '../js/levels.js';
import { Bus } from '../js/bus.js';
import { CONDITIONS, light } from '../js/atmosphere.js';
import { CLOUD, TASTES, cloudAt, legOf, seam } from '../js/chain.js';
globalThis.matchMedia = () => ({ matches: false }); // the only thing that anybody wants of a page before there is one
const { Endless, between } = await import('../js/endless.js');

const FPS = 60, END = D0 + MAP_H, still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false });
const planOf = (leg) => planCourse(leg.seed, leg);
async function build(leg) { // region.js needs a GPU, so the mountain beside the run is what the plan makes of it
  const p = planOf(leg), region = { at: (x, z) => shoulder(p, x, -z) };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}

test('every mountain of a run fits on the map, reads from the top down, and stands clear of its clouds', () => {
  const kinds = new Set();
  for (let run = 1; run <= 5; run++) for (const taste of TASTES) for (let n = 0; n < 10; n++) {
    const leg = legOf(run, n, { taste: taste.id }), plan = planOf(leg), { marks, at } = plan, say = `run ${run}, ${taste.id}, leg ${n}, ${leg.kind}: `; kinds.add(leg.kind);
    assert(marks.finish > 1000 && marks.finish + CLOUD.deep < END - 60, `${say}${Math.round(marks.finish)} m long`);
    assert(at(plan.P, marks.finish + CLOUD.deep) > 100, `${say}the cloud is above the valley`);
    plan.zones.forEach((z, i) => { assert(ZONES[z.name], `${say}${z.name} is in nobody's list`); assert(!i || z.d0 >= plan.zones[i - 1].d0, `${say}${z.name} comes too early`); });
    assert.equal(plan.zones.at(-1).name, 'The cloud'); assert.equal(plan.zones[0].name === 'The cloud', n > 0);
    // Solid things, and what somebody would be in the air from.
    const top = n ? CLOUD.open : 0, low = marks.finish - CLOUD.close, all = { kickers: 0, rails: 0, lips: 0, cliffs: 0, boulders: 0, gates: 0, giants: 0, rollers: 0, pillows: 0, signs: 0 };
    for (const k in all) for (const o of plan[k]) assert(o.d >= top - (k === 'signs' ? 60 : 0) && o.d + (o.len && k === 'rails' ? o.len : 0) < low, `${say}one of ${k} at ${Math.round(o.d)}, clouds up to ${top} and from ${Math.round(low)}`);
    for (const t of plan.wood?.trees || []) assert(t.d > top - 10 && t.d < low, `${say}a tree at ${Math.round(t.d)}, clouds up to ${top} and from ${Math.round(low)}`);
    assert(plan.lift.d1 < marks.finish - 25 && plan.lift.towers.every((d) => d < marks.finish - 50), `${say}the lift ends where people cross over, and the next mountain does not have it`);
    // The cloud: all white where people are moved, none in between.
    assert.equal(cloudAt(plan, marks.finish), 1); assert.equal(cloudAt(plan, marks.finish + 100), 1); assert.equal(cloudAt(plan, (top + low) / 2), 0); assert.equal(cloudAt(plan, CLOUD.land), n ? 1 : 0);
  }
  assert.equal(kinds.size, new Set(TASTES.flatMap((t) => t.legs)).size, 'every kind of mountain comes up');
});

test('a run is the same for everybody, no kind of mountain comes twice in a row, and all have come before any comes again', () => {
  const kinds = (run, o) => Array.from({ length: 40 }, (_, n) => legOf(run, n, o).kind);
  for (let run = 1; run < 30; run++) for (const { id, legs } of TASTES) {
    const a = kinds(run, { taste: id }); assert.deepEqual(a, kinds(run, { taste: id }));
    a.forEach((k, i) => assert(!i || k !== a[i - 1], `run ${run}, ${id}: ${k} twice in a row`));
    for (let i = 0; i + legs.length <= a.length; i += legs.length) assert.equal(new Set(a.slice(i, i + legs.length)).size, legs.length);
    if (id !== 'steep') assert(!['needle', 'finals'].includes(a[0]), 'it begins gently');
  }
  assert.notDeepEqual(kinds(1), kinds(2)); assert.notDeepEqual(legOf(1, 3), legOf(2, 3));
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => legOf(5, n).light), ['bluebird', 'bluebird', 'aurora', 'dawn', 'bluebird']);
  assert.deepEqual([0, 1, 2].map((n) => legOf(5, n, { light: 'aurora' }).light), ['aurora', 'dawn', 'bluebird']);
});

test('in the cloud one mountain is as good as the other', async () => {
  const [a, b] = await Promise.all([0, 1].map((n) => build(legOf(3, n)))), f = a.plan.marks.finish;
  for (const [from, to, d] of [[a, b, f], [a, b, f + 7.3], [a, a, f + 60], [b, b, b.plan.marks.finish + 71]]) {
    const by = seam(from.plan, to.plan, d), N = [0, 1, 0], M = [0, 1, 0]; assert(cloudAt(to.plan, by.d) === 1);
    let worst = 0, tilt = 0;
    for (let q = -14; q <= 26; q += 1.7) for (let u = -24; u <= 24; u += 1.9) { // as far as anybody sees in there
      const x = from.plan.at(from.plan.cx, d) + u, z = -(d + q);
      worst = Math.max(worst, Math.abs(from.heightAt(x, z) + by.y - to.heightAt(x + by.x, z + by.z)));
      from.normalAt(x, z, N); to.normalAt(x + by.x, z + by.z, M); tilt = Math.max(tilt, Math.hypot(N[0] - M[0], N[2] - M[2]));
    }
    assert(worst < 0.012 && tilt < 0.004, `at ${Math.round(d)}: ${worst.toFixed(4)} m, ${tilt.toFixed(4)} off`);
    // Nor does anybody drop or sink in who crosses far beside the run.
    let beside = 0; for (let q = -14; q <= 26; q += 5) for (const u of [-95, -80, -65, -50, -35, 35, 50, 65, 80, 95]) { const x = from.plan.at(from.plan.cx, d) + u, z = -(d + q); beside = Math.max(beside, Math.abs(from.heightAt(x, z) + by.y - to.heightAt(x + by.x, z + by.z))); }
    assert(beside < 0.06, `at ${Math.round(d)}, beside the run: ${beside.toFixed(3)} m off`);
    assert(Math.abs(-(-d + by.z) - by.d) < 1e-9);
  }
});

test('a ride goes on from mountain to mountain as if it were one', { timeout: 240000 }, async () => {
  const legs = [0, 1, 2, 3], run = 4, bus = new Bus(), falls = [], log = []; let w = await build(legOf(run, 0)), ph = new Physics(w, bus), bot = new Autopilot(w, { seed: 1 }), t = 0, way = 0, since = 1e9;
  bus.on('crash', () => falls.push([way + ph.state.d, since])); bus.on('finish', () => assert.fail('there is no finish'));
  ph.start(); const R = ph.state;
  for (const n of legs) {
    const { finish } = w.plan.marks, t0 = t;
    while (R.d < finish) { ph.step(bot.control(R, 1 / FPS), 1 / FPS); t += 1 / FPS; since += 1 / FPS; assert(t - t0 < 260, `leg ${n}: nobody gets down`); }
    log.push(Math.round(t - t0));
    if (n === legs.at(-1)) break;
    const next = await build(legOf(run, n + 1)), by = seam(w.plan, next.plan, R.d), was = { v: ph.v.slice(), score: R.score, points: R.combo.points, mult: R.combo.mult, timer: R.combo.timer, mode: R.mode, over: R.pos[1] - w.heightAt(R.pos[0], R.pos[2]), q: Array.from(R.q), boost: R.boost, time: R.time };
    way += R.d - by.d; ph.carry(next, by); w = next; bot = new Autopilot(w, { seed: 1 }); since = 0;
    assert(Math.abs(R.d - by.d) < 1e-6);
    ph.step(bot.control(R, 1 / FPS), 1 / FPS); t += 1 / FPS;
    assert(Math.hypot(...ph.v.map((x, i) => x - was.v[i])) < 0.6, 'no jolt'); assert.equal(R.mode, was.mode);
    assert(Math.abs(R.pos[1] - w.heightAt(R.pos[0], R.pos[2]) - was.over) < 0.2, 'as high above the snow as before');
    assert(R.score >= was.score && R.combo.mult >= was.mult && Math.abs(R.combo.timer - was.timer) < 0.05 && R.boost >= was.boost - 0.05, 'nothing is lost'); assert(Math.abs(R.time - was.time - 1 / FPS) < 1e-6, 'the clock runs on');
    assert(Math.abs(R.q.reduce((s, x, i) => s + x * was.q[i], 0)) > 0.995, 'the board does not jump');
  }
  assert(falls.every(([, s]) => s > 5), 'nobody falls because of it'); assert(falls.length <= 8, `${falls.length} falls`);
  assert(way + R.d > 4500, `${Math.round(way + R.d)} m`); assert(log.every((s) => s > 40 && s < 170), `seconds: ${log}`);
});

test('if the next mountain is not there yet the cloud goes on', async () => {
  const w = await build(legOf(3, 1)), ph = new Physics(w, new Bus()), R = ph.state, f = w.plan.marks.finish; ph.start(); ph.respawn(f - 60);
  let speed = 0, laps = 0;
  for (let t = 0; t < 40; t += 1 / FPS) {
    ph.step(still(), 1 / FPS); if (t > 4) assert(R.mode === 'ground' && Math.abs(R.speed - speed) < 0.3 && R.height < 0.05, `${R.mode} at ${Math.round(R.d)}`); speed = R.speed;
    if (R.d > f + CLOUD.lap + 12) { ph.carry(w, seam(w.plan, w.plan, R.d)); laps++; assert(cloudAt(w.plan, R.d) === 1); }
  }
  assert(laps > 8 && R.d < f + CLOUD.lap + 20, `${laps} times`); assert(Math.abs(speed - CLOUD.v) < 2, `${speed.toFixed(1)} m/s`);
});

// ---- What the game makes of it ----------------------------------------------------------------------------------------------------------------
// As much of the game as Endless asks for, on the first mountain of run 5.
function game({ link = '', record = { done: [], best: 0 }, bot = false } = {}) {
  const said = [], g = {
    said, bot, state: 'run', query: new URLSearchParams(link), settings: { seed: 5, taste: 'trees', condition: 'dawn' }, entry: () => record, keep: (what) => said.push(['kept', what, { ...record }]), fail: (e) => said.push(['gave up', e.message]), results: () => { g.state = 'results'; g.endless.stop(); },
    ride: { state: { score: 0, d: 0, pos: [0, 0, 0] }, tricks: { results: () => ({ score: g.ride.state.score, crashes: 1 }) } }, bus: new Bus(), view: { cond: CONDITIONS[1], light: light(CONDITIONS[1]), white: 0 },
  };
  g.endless = new Endless(g); g.level = g.endless.first(); g.world = { plan: planOf(g.level) }; return g;
}

test('the settings say which run it is, and a link counts for more', () => {
  const a = game().level, b = game({ link: 'level=endless&seed=12&cond=2' }).level, c = game({ link: 'level=free&seed=12&cond=2' }).level;
  assert.deepEqual([a.run, a.leg, a.taste, a.light, a.id], [5, 0, 'trees', 'dawn', ENDLESS.id]); assert.deepEqual([b.run, b.light], [12, 'aurora']); assert.deepEqual([c.run, c.light], [5, 'dawn'], 'a link to something else says nothing about this');
  const { endless: e, level } = game(); assert.equal(e.first(), level, 'the same object for the same mountain, or it would be built again'); assert.equal(e.after(level), e.leg(5, 1, 'trees', 'dawn')); assert.equal(e.after(level).seed, legOf(5, 1, { taste: 'trees', light: 'dawn' }).seed);
});

test('how far somebody came is written down whenever they stop, and the board at the end knows what it was before', () => {
  const record = { done: [], best: 900, far: 400 }, g = game({ record }), { endless: e, said, ride: { state: R } } = g; e.raise = () => {};
  e.begin(); assert(e.on); R.d = 30; R.score = 50; e.step(); assert.equal(e.leave(), false, 'thirty metres are not worth a board'); assert(e.on);
  R.d = 333.4; e.step(); e.note(); assert.deepEqual([record.far, record.best], [400, 900], 'less than before changes nothing'); assert.equal(said.at(-1)[1], 'levels');
  R.d = 720.4; R.score = 1200; e.step(); R.d = 700; e.step(); e.note(); assert.deepEqual([record.far, record.best], [720, 1200], 'as far down as they were, also if they climb back up');
  const heard = []; g.bus.on('*', (name, r) => heard.push([name, r.score])); R.score = 1500; assert.equal(e.leave(), true); assert.deepEqual(heard, [['enough', 1500]], 'for the prizes'); assert(!e.on); assert.deepEqual([record.far, record.best], [720, 1500]);
  assert.deepEqual({ ...g.result, far: Math.round(g.result.far) }, { score: 1500, crashes: 1, far: 720, mountains: 1 }); assert.deepEqual(g.banked, { best: 900, isNew: true, far: 400, farther: true });
  const n = said.length; e.note(9999); assert.equal(said.length, n, 'and afterwards nothing'); assert.equal(e.leave(), false);

  const h = game({ record: { done: [], best: 0 } }); h.endless.raise = () => {}; h.endless.begin(); h.ride.state.d = 500; h.ride.state.score = 80; h.endless.step(); assert(h.endless.leave()); assert.deepEqual(h.banked, { best: 0, isNew: true, far: 0, farther: true }, 'the first time');
  const q = game({ record: { done: [], best: 0 } }); q.endless.raise = () => {}; q.endless.begin(); q.ride.state.d = 640; q.ride.state.score = 70; q.endless.step(); q.endless.stop(); assert.deepEqual([q.entry().far, q.entry().best], [640, 70], 'also when the picture has to be built afresh in the middle of it');
  const b = game({ bot: true, record: { done: [], best: 0 } }); b.endless.raise = () => {}; b.endless.begin(); b.ride.state.d = 500; b.endless.step(); b.endless.note(); assert(b.endless.leave()); assert.equal(b.said.length, 0, 'what the autopilot rides is worth nothing');
});

test('whoever ends a run in the middle of it stands there behind the board, on the snow, also out of the air', async () => {
  const w = await build(legOf(3, 0)), H = 1 / FPS;
  for (const mode of ['ground', 'air']) {
    const P = new Physics(w, new Bus()), R = P.state, pilot = new Autopilot(w, { seed: 1, skill: 1 }); P.start(); let t = 0; for (; t < 90 && !(t > 6 && R.mode === mode && (mode === 'ground' || R.pos[1] > w.heightAt(R.pos[0], R.pos[2]) + 0.5)); t += H) P.step(pilot.control(R, H), H);
    assert.equal(R.mode, mode); assert(R.speed > 4, `${R.speed}`); const { d } = R; P.halt(); const over = R.pos[1] - w.heightAt(R.pos[0], R.pos[2]);
    assert.equal(R.mode, 'ready'); assert(R.speed < 0.01, `still ${R.speed} m/s`); assert(Math.abs(over) < 0.05, `${over} m over the snow`); assert(Math.abs(R.d - d) < 60, `${R.d - d} m further on`);
  }
});

test('the light of the last mountain goes slowly, although the one after the next is under way at once', () => {
  // Picture for picture in the order of the game: who rides, the air, then a bite of the next mountain. That one is built as far as its light, the rest of it is nothing.
  const g = game(), { endless: e, view } = g, R = g.ride.state, no = () => {}, thing = { take: no, setWorld: no, settle: no, reset: no, hoist: no, set: no, further: no }, real = e.beside;
  for (const part of ['forest', 'props', 'signs', 'pipework', 'others', 'company', 'bears', 'cinema', 'mirror', 'demo', 'replay', 'particles', 'ui']) g[part] = { ...thing };
  view.terrain = view.atmos = thing; e.along = (world, by) => { R.d = by.d; };
  e.beside = function* (level) { const it = real.call(e, level); while (e.to?.cond.id !== level.light && !it.next().done) yield 0; const plan = planOf(level); yield 0; return { level, sky: e.to, world: { plan }, pilot: {} }; };
  const bright = () => { const { skyE: s, sunCol: c } = view.light, l = (i) => s[i] + 0.3 * c[i]; return Math.log((0.3 * l(0) + 0.6 * l(1) + 0.1 * l(2)) * view.cond.exposure); }, seen = [];
  e.begin(); let was = bright(), most = 0, where = '';
  for (R.d = g.world.plan.marks.finish - 150; seen.length < 5;) {
    const { level } = g; R.d += CLOUD.v / 60; e.step(); if (g.level !== level) seen.push(`${level.light} to ${g.level.light}`); e.air(R, 1 / 60);
    const now = bright(), hop = Math.abs(now - was); was = now; if (hop > most) { most = hop; where = `${seen.at(-1)}, at ${R.d.toFixed(0)} m`; }
    e.work(1 / 60); if (R.d > 400 && R.d < 402) R.d = g.world.plan.marks.finish - 150; // nothing happens in between
  }
  assert.deepEqual(seen, ['dawn to bluebird', 'bluebird to bluebird', 'bluebird to aurora', 'aurora to dawn', 'dawn to bluebird']); assert(most < 0.08, `the light hops by ${(100 * most).toFixed(0)} %, ${where}`);
});

test('a mountain that cannot be built is left out, and only if none can be the game says so', (t) => {
  t.mock.method(console, 'warn', () => {}); const g = game(), { endless: e, said } = g, asked = [], freed = []; let bad = 2;
  e.beside = function* (level) { asked.push(level.leg); e.made.push({ free: () => freed.push(level.leg) }); yield 0; if (bad-- > 0) throw new Error('no memory'); return { level }; };
  e.begin(); for (let i = 0; i < 9 && !e.next; i++) e.work(1 / 60); assert.deepEqual(asked, [1, 2, 3]); assert.equal(e.next.level.leg, 3); assert.deepEqual(freed, [1, 2], 'what was there of them is given back'); assert.equal(said.length, 0);
  asked.length = 0; bad = 99; e.begin(); assert.deepEqual(freed, [1, 2, 3]); for (let i = 0; i < 30; i++) e.work(1 / 60); assert.deepEqual(asked, [1, 2, 3, 4]); assert.deepEqual(said.filter(([what]) => what !== 'kept'), [['gave up', 'no memory']]); assert.equal(said.at(-2)[0], 'kept', 'not without writing down how far it was');
});

test('dusk falls evenly in the cloud, and the picture is as bright on one side of the crossing as on the other', () => {
  const skies = CONDITIONS.map((cond) => ({ cond, light: light(cond) })), mix = () => ({ cond: {}, light: {} }), lum = (c) => 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2], bright = ({ light: l }) => lum(l.skyE) + 0.3 * lum(l.sunCol), list = (v) => (typeof v === 'number' ? [v] : Array.from(v));
  for (const a of skies) for (const b of skies) {
    const say = `${a.cond.id} to ${b.cond.id}: `, at = (k) => { const m = mix(); between(a, b, k, m); return m; }, all = bright(b) / bright(a), steps = Array.from({ length: 10 }, (_, i) => bright(at((i + 1) / 10)) / bright(at(i / 10)));
    assert(Math.abs(bright(at(0)) / bright(a) - 1) < 1e-9 && Math.abs(bright(at(1)) / bright(b) - 1) < 1e-9, say); assert(Math.max(...steps) / Math.min(...steps) < 1.01 && Math.abs(steps[0] ** 10 / all - 1) < 0.02, `${say}${steps.map((x) => x.toFixed(2))}`);
    const here = at(0.5), there = mix(); between(b, a, 0.5, there); for (const [part, names] of [['light', ['sunCol', 'sh', 'skyE']], ['cond', ['exposure', 'haze', 'night', 'tint', 'grade', 'glow']]]) for (const n of names) { const p = list(here[part][n]), q = list(there[part][n]); p.forEach((x, i) => assert(Math.abs(x - q[i]) < 1e-7 + 1e-6 * Math.abs(x), `${say}${n}, ${x} and ${q[i]}`)); }
    assert.equal(here.light.sun, a.light.sun, 'the sun stays where it is'); here.light.toward.forEach((x, i) => assert(Math.abs(x - there.light.toward[i]) < 1e-9, `${say}the bright patch hops`)); at(0).light.toward.forEach((x, i) => assert(Math.abs(x - a.light.sun[i]) < 1e-6, `${say}and it starts at the sun`)); assert.equal(a.cond.exposure, CONDITIONS.find((c) => c.id === a.cond.id).exposure);
  }
});
