// The run that never ends (chain.js): whole mountains in a row, joined in a cloud where nobody can tell one from the other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt, shoulder, MAP_H, D0 } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { ZONES } from '../js/levels.js';
import { Bus } from '../js/bus.js';
import { CLOUD, TASTES, cloudAt, legOf, seam } from '../js/chain.js';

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
