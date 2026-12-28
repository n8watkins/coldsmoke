// What an avalanche does to the picture: the look back at it, the ground that trembles, being carried along by it, sitting in what it leaves, and the photo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt, shoulder } from '../js/course.js';
import { buildWorld, TREE } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Avalanche, SLIDE, noSlide } from '../js/avalanche.js';
import { Chase, Cinema } from '../js/camera.js';
import { reach } from '../js/backcam.js';
import { Replay } from '../js/replay.js';
import { Pose } from '../js/pose.js';
import { SkiPose } from '../js/skipose.js';
import { Bus } from '../js/bus.js';
import { legOf, seam } from '../js/chain.js';

const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), apply: () => any, construct: () => any });
const fakeGL = new Proxy({}, { get: (t, k) => (k === 'getParameter' ? () => 16 : k === 'getExtension' ? () => null : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) });
globalThis.HTMLCanvasElement = class { static [Symbol.hasInstance](x) { return !!x && !ArrayBuffer.isView(x); } }; globalThis.Path2D ??= class {}; globalThis.document ??= { createElement: () => ({ getContext: () => any }) };
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => fakeGL, addEventListener() {} });
const { Particles } = await import('../js/particles.js'), { Crown } = await import('../js/crown.js'), { Game } = await import('../js/game.js');

const DT = 1 / 60, NONE = { steer: 0, pitch: 0, jump: false, grab: null, boost: false }, away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const legs = new Map(), leg = (run, n) => { const k = `${run},${n}`; if (!legs.has(k)) { const l = legOf(run, n, { taste: 'chase' }), p = planCourse(l.seed, l), region = { at: (x, z) => shoulder(p, x, -z) }; legs.set(k, sculpt(p, region, async () => {}).then((s) => buildWorld(p, s, region))); } return legs.get(k); };

// Somebody riding with everything that watches them, and an avalanche that is as close behind them as one likes.
class Ride {
  constructor(world, { gear = 'board', calm = false } = {}) {
    this.bus = new Bus(); this.world = world; this.ph = new Physics(world, this.bus); this.R = this.ph.state; this.R.gear = gear; this.eye = new Chase(this.bus); this.eye.setWorld(world); this.eye.calm = calm; this.bot = new Autopilot(world, { seed: 3 });
    this.pose = gear === 'ski' ? new SkiPose() : new Pose(); this.pose.wear({ x: 0.09, x1: 0.12, y: 1.42, z: -0.12, link: 0.12, catch: 1, loose: false }); this.replay = new Replay(this.bus);
    this.a = new Avalanche({ ride: this.ph, bus: this.bus, still: { matches: calm }, level: { chase: 1 }, world, endless: { far: 0, tally() {} }, replay: this.replay, settled() {} }); this.gap = 14;
  }
  at(d) { this.ph.start(); this.ph.respawn(d); this.R.immune = 0; this.a.begin(); this.a.seen = true; this.a.waited = 99; return this; }
  step(keys = this.bot.control(this.R, DT)) {
    const { R, a } = this, S = R.slide, on = this.gap !== null; this.ph.step(S.took ? NONE : keys, DT); this.replay.update(R, DT); if (on) { a.step(DT); if (S.on && !S.took) { S.gap = this.gap; S.d = R.d - this.gap; S.big = 1; } }
    this.pose.solve(R, DT, this.world); this.eye.real = DT; return this.eye.update(R, DT);
  }
  go(secs, keys) { for (let i = 0; i < secs * 60; i++) this.step(keys); return this; }
  caught(secs, each = () => {}) { const { R, a } = this; if (!R.slide.on) this.step(); if (!R.slide.took) { R.slide.d = R.d; a.take(R, R.slide); } while (R.slide.took < secs) { this.step(); each(R.slide.took); } return this; }
  over() { const { pos } = this.eye.cam; return pos[1] - this.world.heightAt(pos[0], pos[2]); }
  ahead() { return this.R.pos[2] - this.eye.cam.pos[2]; } // metres the lens is down the hill from them
}
const inTree = (world, [x, y, z]) => { let hit = false; const { data: D } = world.trees; world.treesNear(x, z, 1, (i, q) => { const o = i * 8; if (D[o + 5] !== TREE.STUMP && D[o + 1] + D[o + 3] > y && q < (0.2 + 0.018 * D[o + 3]) ** 2) hit = true; }); return hit; };

test('a look over the shoulder is there in a third of a second, and gone in another', async () => {
  const r = new Ride(await leg(3, 0)).at(300); r.gap = null; r.go(2); assert(r.ahead() < -2, 'first it is behind them'); r.eye.turned = true;
  r.go(0.34); assert(r.eye.rear.k > 0.94 && r.ahead() > 2.5, `${r.ahead()}`); r.go(0.6); const { dir } = r.eye.cam; assert(dir[2] > 0.8, 'it looks up the hill');
  r.eye.turned = false; r.go(0.34); assert(r.eye.rear.k < 0.06 && r.ahead() < -2, `${r.ahead()}`); r.go(0.5); assert.equal(r.eye.rear.k, 0);
  const s = new Ride(await leg(3, 0), { calm: true }).at(300); s.gap = null; s.go(1); s.eye.turned = true; assert(s.step().cut && s.ahead() > 2, 'and at once, without a swing, for those who want less movement'); assert(!s.step().cut);
});

test('and it goes through no tree and no snow, and neither does it lose them', async () => {
  for (const [run, n] of [[4, 1], [6, 0]]) {
    const world = await leg(run, n), r = new Ride(world).at(110); r.gap = null; let frames = 0, hidden = 0, wood = 0, jolt = 0, was = null;
    for (let i = 0; i < 60 * 60 && r.R.d < world.plan.marks.finish - 40; i++) {
      r.eye.turned = i % 150 < 100; const { pos, dir, fov, cut } = r.step(), { R } = r; assert(pos.every(Number.isFinite)); if (r.eye.rear.k < 0.02) { was = null; continue; }
      frames++; assert(r.over() > 0.3, `under the snow at ${R.d}`); wood += inTree(world, pos);
      const dx = R.pos[0] - pos[0], dy = R.pos[1] + 0.95 - pos[1], dz = R.pos[2] - pos[2], m = Math.hypot(dx, dy, dz), h = Math.hypot(dx, dz); assert((dx * dir[0] + dy * dir[1] + dz * dir[2]) / m > Math.cos(fov * 0.75), `out of the picture at ${R.d}`);
      if (reach(world, R.pos[0], R.pos[1] + 1, R.pos[2], -dx / h, -dz / h, h, -dy) < h - 0.7) hidden++;
      const at = [-dx, -dy, -dz]; if (r.eye.rear.k > 0.999 && r.eye.turned && !cut) { if (was) jolt = Math.max(jolt, away(at, was)); was = at; } else was = null;
    }
    assert(frames > 700); assert(wood <= 2, `${wood} pictures from inside a tree`); assert(hidden < frames * 0.03, `${hidden} of ${frames}`); assert(jolt < 0.55, `${jolt} m from one picture to the next`);
  }
});

test('the ground trembles the more the closer it is, and not at all for those who want less movement', async () => {
  const shake = (gap, calm) => { const r = new Ride(world, { calm }).at(300); r.gap = gap; r.go(3.5); r.eye.trauma = 0; let sum = 0; for (let i = 0; i < 60; i++) { r.step(); r.eye.trauma = 0; sum += Math.abs(r.eye.shake[1]); } return sum / 60; }, world = await leg(3, 0);
  const far = shake(80), mid = shake(28), near = shake(10); assert(near > mid * 1.2 && mid > far * 1.2, `${far} ${mid} ${near}`); assert(near < 0.004, 'but never so that it is a nuisance'); assert.equal(shake(10, true), 0);
});

test('blocks of snow come past on both sides, never at them, and none while it is far off', async () => {
  const world = await leg(3, 0), count = (gap) => {
    const r = new Ride(world).at(300), P = new Particles({ quality: 'high' }), { chunks } = P, lump = chunks.lump.bind(chunks), seen = []; P.world = world; r.gap = gap; r.go(2); r.R.slide.t = 20;
    const note = (f) => (x, y, z, vx, vy, vz, w) => { const h = Math.hypot(r.R.vel[0], r.R.vel[2]), fx = r.R.vel[0] / h, fz = r.R.vel[2] / h; seen.push({ side: (x - r.R.pos[0]) * -fz + (z - r.R.pos[2]) * fx, faster: vx * fx + vz * fz - h, w }); return f(x, y, z, vx, vy, vz, w); }; chunks.lump = note(lump); chunks.plate = note(chunks.plate.bind(chunks));
    for (let i = 0; i < 300; i++) { r.step(); P.avalanche(r.R, DT); } return seen;
  };
  assert.equal(count(70).length, 0); const mid = count(30), near = count(10); assert(near.length > 8 && near.length < 60 && mid.length < near.length, `${mid.length} ${near.length}`);
  for (const b of near) assert(Math.abs(b.side) > 2.5 && b.faster > 1 && b.w < 1.1); assert(near.some((b) => b.side > 0) && near.some((b) => b.side < 0));
});

test('they look round at it when it is close and nothing else needs their eyes, and make themselves small', async () => {
  const world = await leg(3, 0), wary = (gap, over = {}) => {
    const R = { pos: [world.lineX(400), 0, -400], mode: 'ground', rest: null, speed: 15, edge: 0, crouch: 0, brake: 0, glance: 0, slide: { on: 1, took: 0, gap, d: 400 - gap }, ...over }, g = { world, chase: { turned: false } }; let n = 0, times = 0, was = 0;
    for (let i = 0; i < 60 * 40; i++) { Game.prototype.wary.call(g, R, DT); n += R.glance !== 0; if (R.glance && !was) times++; was = R.glance; } return { share: n / 2400, times };
  };
  const near = wary(20); assert(near.times >= 5 && near.share < 0.3, `${near.times} times, ${near.share}`); for (const x of [wary(80), wary(20, { mode: 'air' }), wary(20, { edge: 0.8 }), wary(20, { crouch: 1 })]) assert.equal(x.times, 0);
  const low = (gap) => { const r = new Ride(world).at(300); r.gap = gap; let y = 0; for (let i = 0; i < 180; i++) { r.step(NONE); if (i > 120 && r.R.mode === 'ground') y += r.pose.w.tuck / 59; } return y; }; assert(low(10) > low(80) + 0.2);
  for (const gear of ['board', 'ski']) { const r = new Ride(world, { gear }).at(300); r.gap = null; r.go(1.5, NONE); const q = r.pose.points.head.slice(); r.R.glance = 1; r.go(0.6, NONE); assert(r.pose.w.back2 > 0.9 && q.every(Number.isFinite), gear); }
});

test('it takes the lens along with them, and then they sit up to the chest in it, wherever that was', async () => {
  const world = await leg(1, 0), bot = new Ride(world), { marks } = world.plan;
  const spots = [['ground', 200], ['trees', 420], ['trees', 640], ['air', 800], ['rail', 830], ['fallen', 900], ['sitting', 1000]];
  for (const gear of ['board', 'ski']) for (const [what, d] of spots) {
    const r = new Ride(world, { gear }).at(d); r.gap = 14; const { R, eye } = r; let i = 0;
    const ready = { air: () => R.mode === 'air' && R.height > 1.2, rail: () => R.mode === 'grind', fallen: () => R.mode === 'crash', sitting: () => R.rest === 'sit' }[what] || (() => i > 90);
    if (what === 'fallen') { r.go(1); r.ph.crash('tree', 9); r.go(0.3); } else if (what === 'sitting') { r.ph.sit('sit'); r.go(0.5, NONE); } else while (!ready() && i++ < 60 * 40 && R.d < marks.finish - 200) r.step();
    if (what !== 'rail') assert(ready(), `${gear}: never ${what}`); if (R.slide.took) continue; const from = R.d; let was = null, cuts = 0;
    r.caught(SLIDE.over - 0.05, (took) => {
      const { cam } = eye, name = `${gear}, ${what}, ${took.toFixed(2)} s`; assert(cam.pos.every(Number.isFinite) && cam.dir.every(Number.isFinite) && r.pose.points.head.every(Number.isFinite), name); assert(r.over() > 0.3, `${name}: under the snow`); assert(away(cam.pos, R.pos) < 9.5, `${name}: left behind, ${away(cam.pos, R.pos)}`);
      if (cam.cut) { cuts++; assert(Math.abs(took - SLIDE.sit) < 0.05, name); was = null; } if (took > SLIDE.sit + 0.1) { if (was) assert(away(cam.pos, was) < 0.05, `${name}: it keeps still`); was = cam.pos.slice(); } else was = null;
    });
    assert(cuts <= 1); assert.equal(R.rest, 'sit', `${gear}, ${what}`); assert(R.d - from < 80 && R.speed < 0.1); const { pos, dir } = eye.cam, { points } = r.pose, snow = (p) => p[1] - world.heightAt(p[0], p[2]);
    assert(dir[2] < -0.6 && away(pos, R.pos) < 4.3 && pos[2] > R.pos[2], 'from close behind, down the valley'); const chest = snow(points.chest), head = snow(points.head); assert(chest > 0 && chest < 0.45, `${gear}, ${what}: chest ${chest}`); assert(head > 0.3, `${head}`); assert(snow(points.hips) < -0.05, 'the hips are under'); for (const h of [points.handL, points.handR]) assert(snow(h) > -0.05 && snow(h) < 0.3, `${gear}, ${what}: a hand ${snow(h)}`);
    // The next ride knows nothing of it.
    r.at(200); r.gap = null; r.go(2); assert.equal(R.slide.took, 0); assert(!r.ph.swept && !R.rest && r.pose.w.deep < 0.01 && r.pose.sunk < 0.01 && eye.rear.k === 0 && r.ahead() < 0, `${gear}, ${what}: something is left of it`);
  }
  assert(bot);
});

test('sitting there they are in the picture with both arms, on a phone held upright as well', async () => {
  let n = 0; for (const [run, k, d] of [[1, 0, 200], [1, 0, 420], [1, 0, 700], [3, 0, 400], [4, 1, 640]]) {
    const r = new Ride(await leg(run, k)).at(d); r.eye.aspect = 390 / 844; r.go(1).caught(SLIDE.over - 0.05); const { pos, dir, fov } = r.eye.cam, { points } = r.pose, h = Math.hypot(dir[0], dir[2]), half = Math.tan(fov / 2) * r.eye.aspect;
    for (const [name, p] of Object.entries({ head: points.head, chest: points.chest, left: points.handL, right: points.handR })) { const x = p[0] - pos[0], y = p[1] - pos[1], z = p[2] - pos[2], side = (z * dir[0] - x * dir[2]) / h / (x * dir[0] + y * dir[1] + z * dir[2]) / half; n++; assert(Math.abs(side) < (name === 'head' || name === 'chest' ? 0.45 : 0.95), `run ${run}, ${d} m: ${name} at ${side.toFixed(2)}`); }
  }
  assert.equal(n, 20);
});

test('it does not slide along with them, it throws them about', async () => {
  const tosses = (R, r) => { let n = 0, was = 0; r.caught(1.1, () => { if (R.vel[1] > was + 1) n++; was = R.vel[1]; }); return n; }, r = new Ride(await leg(3, 0)).at(300).go(2); const n = tosses(r.R, r); assert(n >= 4 && n <= 7, `${n}`);
});

test('it may have them on the next mountain as well, moments after they have come there', async () => {
  const from = await leg(3, 0), to = await leg(3, 1), { finish } = from.plan.marks, r = new Ride(from).at(finish - 8); r.go(2 / 60); for (let i = 0; i < 600 && r.R.d < finish; i++) r.step(NONE);
  const by = seam(from.plan, to.plan, r.R.d); r.ph.carry(to, by); r.pose.shift(by); r.eye.shift(to, by); r.a.shift(by); r.world = r.a.game.world = to; const d = r.R.d; r.gap = 12; r.step(NONE); assert(!r.eye.cam.cut, 'nobody sees it');
  r.caught(4, (took) => { assert(r.over() > 0.3 && away(r.eye.cam.pos, r.R.pos) < 9.5, `${took}`); }); assert.equal(r.R.rest, 'sit'); assert(r.R.d > d - 5 && r.R.d < d + 80, `${d} ${r.R.d}`);
});

test('set down again behind the crevasse, with the key or after a fall, it is as far off as it was', async () => {
  const world = await leg(1, 0), { gap } = world.plan; assert(gap); for (const fall of [false, true]) {
    const r = new Ride(world).at(gap.d0 - 200), { R, ph, a } = r, { endless } = a.game, go = (keys) => { r.step(keys); a.step(DT); }; r.gap = null; endless.way = 0; while (R.d < gap.d0 - 60) go(); R.slide.d = R.d - 70; go(); const from = R.d, off = R.slide.gap, far = () => endless.way + R.d;
    if (fall) { ph.crash('ground', 6); for (let i = 0; i < 60 * 4 && R.d < gap.d1; i++) go(NONE); } else { ph.respawn(R.d, true); go(); }
    assert(R.d > gap.d1 && R.d - from > 60, `${from} to ${R.d}`); assert(!R.slide.took && R.slide.gap < off + 8, `${off} m, and then ${R.slide.gap}`); assert(far() - from < (fall ? 45 : 8), `${far() - from} m for nothing`);
  }
});

test('a key ends it, but not one they still held from the ride', () => {
  const keys = (over = {}) => ({ ...NONE, pressed: new Set(), ...over }), g = {}, touched = (k) => Game.prototype.touched.call(g, k);
  assert(!touched(keys())); assert(touched(keys({ steer: 1 }))); assert(!touched(keys({ steer: 1 }))); assert(!touched(keys({ steer: 1, jump: true }))); assert(!touched(keys())); assert(touched(keys({ pressed: new Set(['x']) })));
  const R = { slide: { on: 1, took: SLIDE.sit + 0.5, t: 60 }, d: 0 }, a = new Avalanche({ ride: { state: R }, still: { matches: false } }); a.on = true; a.skip(); assert(!a.done, 'one sees them sit there first'); R.slide.took = SLIDE.sit + 1.1; a.skip(); assert(a.done);
});

test('behind the board the lens starts where it is to be, and stays in front of them and low', async () => {
  for (const [run, d] of [[3, 300], [4, 1150], [1, 1100]]) {
    const world = await leg(run, run === 4 ? 1 : 0), r = new Ride(world).at(d).go(1).caught(SLIDE.over - 0.05), C = new Cinema(); C.setWorld(world); C.aspect = 1.78; C.frame = [-0.45, 0]; C.orbit(); let was = null;
    for (let i = 0; i < 3600; i++) { const { pos, dir, cut } = C.update(r.R, DT); assert.equal(cut, i === 0); assert(pos.every(Number.isFinite) && dir.every(Number.isFinite)); if (was) assert(away(pos, was) < 0.06, `${away(pos, was)}`); was = pos.slice(); assert(pos[1] > world.heightAt(pos[0], pos[2]) + 0.4 && !inTree(world, pos)); assert(pos[2] < r.R.pos[2] + 3.2 && away(pos, r.R.pos) < 7.5, 'never high above them'); }
  }
});

test('what it leaves lies around them, stays there, and is gone with the next ride', async () => {
  const world = await leg(3, 0), P = new Particles({ quality: 'high' }), r = new Ride(world).at(400).go(1).caught(2), { chunks } = P; P.world = world; P.rubble(r.R, world); const n = chunks.n, was = [...chunks.x.slice(0, n), ...chunks.y.slice(0, n)]; assert(n > 30);
  for (let i = 0; i < 1200; i++) chunks.step(DT, world); assert.equal(chunks.n, n); assert.deepEqual([...chunks.x.slice(0, n), ...chunks.y.slice(0, n)], was);
  for (let i = 0; i < n; i++) assert(Math.hypot(chunks.x[i] - r.R.pos[0], chunks.z[i] - r.R.pos[2]) > 0.05 && Math.abs(chunks.y[i] - world.heightAt(chunks.x[i], chunks.z[i])) < 0.5);
  chunks.lump(0, 0, 0, 0, 0, 0, 0.2); assert.equal(chunks.lies[n], 0, 'the next one flies again'); chunks.reset(); assert.equal(chunks.n, 0);
});

test('the crack runs from the middle to both sides, and the slab under it goes from the top', async () => {
  for (const run of [1, 3, 4]) {
    const world = await leg(run, 0), { slabs, m, step, n } = Crown.lay(world, 12, 1.5, 9, run); assert(m > 120 && n > 20); const S = (i) => slabs.subarray(i * 12, i * 12 + 12);
    for (let i = 0; i < m; i++) { const [u, down, , , y, , , , wait, , thick] = S(i); assert(S(i).every(Number.isFinite)); assert(down > 0.5 && thick > 0.05 && Math.abs(y - world.heightAt(world.lineX(12) + u, -12 - down)) < 0.05); assert(wait > Math.abs(u) / 70 && wait < SLIDE.look, `${wait}`); }
    for (let i = 0; i < n; i++) assert(step.subarray(i * 12, i * 12 + 12).every(Number.isFinite) && step[i * 12 + 6] < 2);
  }
  // It breaks in the snow below the summit rocks, not at their foot, where there is little to see of it.
  for (const run of [1, 2, 3, 4, 5, 7]) { const world = await leg(run, 0), { step, n } = Crown.lay(world, SLIDE.edge, 1.5, 9, run); let there = 0; for (let i = 0; i < n; i++) if (Math.abs(step[i * 12]) < 40) there += (step[i * 12 + 1] - step[i * 12]) / 80; assert(there > 0.75, `run ${run}: only ${there.toFixed(2)} of it`); }
  const c = new Crown({ quality: 'low' }), world = await leg(1, 0), S = { on: 1, edge: 12, t: 1 }; c.break(world, 12, 1); c.prepare({ slide: S }); assert.equal(c.edge, 12); c.prepare({ slide: { ...S, on: 0 } }); assert.equal(c.edge, null, 'another ride does not begin with it');
  assert(SLIDE.breaks - SLIDE.edge > 40, 'it breaks above them, and not at their feet');
  const fork = Math.min(...world.signs.filter((s) => s.kind === 'fork').map((s) => -s.z)); assert(fork < 200 && SLIDE.breaks + SLIDE.look * 0.35 * 26 + 5 < fork, `the board at ${fork} m does not come between them and the lens`);
});

test('the crack is drawn once behind the loading picture, whatever the ride of the moment says', async () => {
  const c = new Crown({ quality: 'low' }), world = await leg(1, 0); let drawn = 0; for (const p of c.parts) p.mesh.draw = (n) => { drawn += n > 0; }; c.trying = true; c.break(world, 320, 1); c.prepare({ slide: noSlide() }); c.draw('main'); assert.equal(drawn, 2, 'the slabs, and the step'); c.trying = false; c.reset(); c.draw('main'); assert.equal(drawn, 2);
});

test('whoever ends the ride while it has them keeps the shot that the board began with', () => {
  for (const [state, shot] of [['results', 'orbit'], ['run', null]]) { const g = { state, R: {}, cinema: { kind: 'orbit', orbit() { this.kind = 'orbit'; }, reset() { this.kind = null; } }, fresh() { this.cinema.reset(); }, particles: { rubble() {} } }; Game.prototype.settled.call(g); assert.equal(g.cinema.kind, shot); }
});

test('the photo has them in it, with nothing in between, and the avalanche behind them', async () => {
  let n = 0; for (const [run, k] of [[1, 0], [4, 1], [6, 0]]) {
    const world = await leg(run, k), r = new Ride(world).at(120), cinema = new Cinema(); cinema.setWorld(world); r.gap = 12;
    for (let i = 0; i < 3600 && r.R.d < world.plan.marks.finish - 60; i++) {
      r.step(); if (i % 45 || r.R.mode === 'crash') continue; n++; const { R } = r, { pos, dir } = cinema.flight(R), dx = pos[0] - R.pos[0], dz = pos[2] - R.pos[2], h = Math.hypot(dx, dz);
      assert(-dz > 0.5, `from below, run ${run} at ${R.d}`); assert(dir[2] > 0.3); assert(pos[1] > world.heightAt(pos[0], pos[2]) + 0.5); assert(!inTree(world, pos)); assert(reach(world, R.pos[0], R.pos[1] + 1.2, R.pos[2], dx / h, dz / h, h, pos[1] - R.pos[1] - 1.2) > h - 0.8, `hidden, run ${run} at ${R.d}, ${R.mode}`);
    }
  }
  assert(n > 60, `${n}`);
});

test('the dust comes once one has seen the crack, and hangs below the step that it leaves', async () => {
  const world = await leg(1, 0), P = new Particles({ quality: 'high' }), S = { on: 1, edge: 12, d: 12, t: 0, took: 0, gap: 45 }, R = { slide: S, pos: [0, 0, -57], vel: [0, 0, 0], speed: 0 }, puffs = []; P.world = world; P.puff = (cell, x, y, z) => { puffs.push([S.t, -z - S.edge]); return 0; };
  for (; S.t < 3; S.t += DT) P.avalanche(R, DT); assert(puffs.length > 60, `${puffs.length}`); assert(puffs.every(([t]) => t > 0.8)); assert(puffs.every(([, d]) => d > 11.5)); assert(puffs.some(([t]) => t < 1.2));
});

test('the slabs lie on the slope as they slide, and do not stand up like a fence', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../js/crown.js', import.meta.url), 'utf8'); // turn() lifts whatever is down the hill (-z) for an angle above nothing, and `lean` is how steep it goes down
  assert.match(src, /c=cos\(b\); s=sin\(b\); return vec3\(v\.x,c\*v\.y-s\*v\.z/); assert.match(src, /lean=atan\(\(y-snow\(s\+0\.8\)\)\/0\.8\)/); const [, tilt] = src.match(/smoothstep\(0\.0,2\.5,t\)\),([^;]*)\); \}/);
  const at = new Function('lean', 'aK', 'hop', `return ${tilt}`); for (const lean of [0.2, 0.5, 0.8]) for (const y of [0, 0.5, 1]) for (const hop of [0, 1]) assert(Math.abs(at(lean, { y }, hop) + lean) < 0.3, `${lean} ${y} ${hop}: ${at(lean, { y }, hop)}`);
});

test('looking back one sees little of the spray, which is paper from there, and all of the cloud', () => {
  const P = new Particles({ quality: 'low' }), dims = (S, back) => { for (let i = 0; i < 2; i++) { P.order[i] = i; P.P.dim[i] = 1; P.P.z[i] = -120; P.P.cell[i] = i ? 6 : 2; } P.swallow(S, 2, back); return [P.P.dim[0], P.P.dim[1]]; }, S = { on: 1, d: 100, took: 0 };
  assert.deepEqual(dims(S, -0.9), [1, 1]); const [puff, spray] = dims(S, 0.9); assert.equal(puff, 1); assert(spray < 0.4 && spray > 0.1); for (const none of [undefined, { on: 0, d: 100, took: 0 }]) assert.deepEqual(dims(none, 0.9), [1, 1], 'and without an avalanche nothing changes');
});
