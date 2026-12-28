// From one mountain to the next (chain.js): whatever remembers where it was a moment ago is taken along, so that nobody can tell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt, shoulder } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Chase } from '../js/camera.js';
import { Pose } from '../js/pose.js';
import { SkiPose } from '../js/skipose.js';
import { Bus } from '../js/bus.js';
import { rng } from '../js/math.js';
import { CONDITIONS, light } from '../js/atmosphere.js';
import { Company } from '../js/company.js';
import { levelOf } from '../js/levels.js';
import { CLOUD, cloudAt, legOf, seam } from '../js/chain.js';

// A graphics card that says yes to everything, and remembers what was copied where.
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), apply: () => any, construct: () => any }), copies = [];
const fakeGL = new Proxy({}, { get: (t, k) => (k === 'blitFramebuffer' ? (...a) => copies.push(a) : k === 'getParameter' ? () => 16 : k === 'getExtension' ? () => null : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) });
globalThis.HTMLCanvasElement = class { static [Symbol.hasInstance](x) { return !!x && !ArrayBuffer.isView(x); } }; globalThis.Path2D = class {}; globalThis.document = { createElement: () => ({ getContext: () => any }) };
const { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => fakeGL, addEventListener() {} });
const { Particles } = await import('../js/particles.js'), { Trails } = await import('../js/trails.js'), { View } = await import('../js/view.js');

const DT = 1 / 60, still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false });
async function build(leg) { const p = planCourse(leg.seed, leg), region = { at: (x, z) => shoulder(p, x, -z) }; return buildWorld(p, await sculpt(p, region, async () => {}), region); }
const legs = new Map(), leg = (n) => legs.get(n) || legs.set(n, build(legOf(3, n))).get(n);
const off = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i]))), rel = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// Somebody riding, with a camera and a body, and everything in the air about them.
class Ride {
  constructor(world, gear = 'board') {
    this.bus = new Bus(); this.world = world; this.ph = new Physics(world, this.bus); this.R = this.ph.state; this.R.gear = gear; this.eye = new Chase(this.bus); this.eye.setWorld(world);
    this.pose = gear === 'ski' ? new SkiPose() : new Pose(); this.pose.wear({ x: 0.09, x1: 0.12, y: 1.42, z: -0.12, link: 0.12, catch: 1, loose: false });
  }
  at(d, speed) { this.ph.start(); this.ph.respawn(d); const { p, v } = this.ph; p[1] = this.world.heightAt(p[0], p[2]); for (let i = 0; i < 3; i++) { this.ph.was[i] = p[i]; v[i] = [0, -Math.sin(0.227), -Math.cos(0.227)][i] * speed; } return this; }
  step(keys = still()) { this.ph.step(keys, DT); this.pose.solve(this.R, DT, this.world); this.eye.update(this.R, DT); }
  cross(to, by) { this.ph.carry(to, by); this.pose.shift(by); this.eye.shift(to, by); this.world = to; }
}

test('the ones who are taken back up the cloud, or on to the next mountain, sit, look and are seen as if they had just gone on', async () => {
  const a = await leg(0), b = await leg(1), f = a.plan.marks.finish;
  for (const gear of ['board', 'ski']) for (const to of [a, b]) for (const what of ['riding', 'carving', 'in the air', 'falling', 'falling there']) {
    const from = f + (to === a ? 40 : -14), one = new Ride(a, gear).at(from, 21), two = new Ride(a, gear).at(from, 21), say = `${gear}, ${what}, ${to === a ? 'back up' : 'on'}`;
    const keys = (i) => ({ ...still(), steer: what === 'carving' ? Math.sin(i / 14) * 0.8 : 0, jump: what === 'in the air' && i > 22 && i < 44 }); let crossed = 0, worst = { bones: 0, eye: 0, look: 0, cloth: 0 };
    for (let i = 0; i < 150; i++) {
      if (what === 'falling' && i === 40) for (const r of [one, two]) r.ph.crash('ground', 7);
      one.ph.step(keys(i), DT); two.ph.step(keys(i), DT);
      if (!crossed && i >= 46 && two.R.d >= (to === a ? f + CLOUD.lap + 12 : f)) { const by = seam(a.plan, to.plan, two.R.d); assert(cloudAt(to.plan, by.d) === 1); two.cross(to, by); crossed = i; if (what === 'in the air') assert.equal(two.R.mode, 'air', say); }
      if (what === 'falling there' && i && crossed === i) for (const r of [one, two]) r.ph.crash('ground', 7);
      one.pose.solve(one.R, DT, a); one.eye.update(one.R, DT); two.pose.solve(two.R, DT, two.world); two.eye.update(two.R, DT);
      const limp = one.pose.doll, body = (r) => (limp ? r.pose.doll.p.flatMap((p) => rel(p, r.R.pos)) : [...r.pose.m]); if (limp && crossed && i > crossed + 10) break; // no two tumbles are alike: a hair's breadth here, and half a second on an arm lies elsewhere
      worst.bones = Math.max(worst.bones, off(body(one), body(two))); worst.eye = Math.max(worst.eye, off(rel(one.eye.cam.pos, one.R.pos), rel(two.eye.cam.pos, two.R.pos)));
      worst.look = Math.max(worst.look, off(one.eye.cam.dir, two.eye.cam.dir), Math.abs(one.eye.cam.fov - two.eye.cam.fov)); worst.cloth = Math.max(worst.cloth, off([...one.pose.str.p], [...two.pose.str.p])); assert(!two.eye.cam.cut || i === 0, `${say}: a cut`);
    }
    assert(crossed, `${say}: never got there`);
    assert(worst.bones < 0.02 && worst.eye < 0.03 && worst.look < 0.01 && worst.cloth < 0.03, `${say}: ${Object.entries(worst).map(([k, v]) => `${k} ${v.toFixed(4)}`).join(', ')}`);
  }
});

test('on the next mountain a rider dodges the trees that stand there, not the ones of the last', async () => {
  const wood = await leg(0), a = await leg(1), { marks } = wood.plan, one = new Ride(wood), two = new Ride(a), d0 = marks.glade + 60; let dodged = 0;
  two.at(a.plan.marks.finish - 5, 21); two.cross(wood, seam(a.plan, wood.plan, two.R.d));
  for (const r of [one, two]) { r.at(d0, 12); r.ph.rand = rng(5); }
  for (let i = 0; i < 60 * 25; i++) {
    for (const r of [one, two]) r.ph.step(still(), DT); if (one.ph.nudge) dodged++;
    assert(off(one.R.pos, two.R.pos) < 1e-9, `they part ${((i + 1) * DT).toFixed(1)} s on`);
  }
  assert(dodged > 60, `nothing to dodge: ${dodged}`);
});

test('nobody takes a bear along, or the mountain it lives on', async () => {
  const a = await leg(0), b = await leg(1), two = new Ride(a), rider = { kind: 'rider' }; two.at(a.plan.marks.finish - 5, 21); two.ph.met.set({ kind: 'bear', world: a }, 1); two.ph.met.set(rider, 1); two.ph.hit.who = { kind: 'bear', world: a };
  two.cross(b, seam(a.plan, b.plan, two.R.d)); assert.deepEqual([...two.ph.met.keys()], [rider]); assert.equal(two.ph.hit.who, null);
});

test('snow in the air comes along, and none of it is lost', async () => {
  const a = await leg(0), b = await leg(1), ride = new Ride(a).at(a.plan.marks.finish - 40, 21), P = new Particles({ quality: 'high' }), { R } = ride; P.connect(ride.bus); let i = 0;
  const view = { cond: CONDITIONS[1], cam: { pos: [0, 0, 0], fov: 1 }, fwd: [0, 0, -1] };
  for (; R.d < a.plan.marks.finish; i++) { ride.step({ ...still(), steer: Math.sin(i / 14) }); view.cam.pos = ride.eye.cam.pos; P.update(R, DT, a, view); }
  assert(P.P.n > 20 && P.G.n > 100, `${P.P.n} puffs and ${P.G.n} grains`); P.lastCam.splice(0, 3, ...view.cam.pos);
  const seen = () => { const o = R.pos, out = []; for (let k = 0; k < P.P.n; k++) out.push(P.P.x[k] - o[0], P.P.y[k] - o[1], P.P.z[k] - o[2], P.P.gy[k] - o[1]); for (let k = 0; k < P.G.n; k++) for (let j = 0; j < 3; j++) out.push(P.G.g[k * 8 + j] - o[j]); for (let k = 0; k < P.chunks.n; k++) out.push(P.chunks.x[k] - o[0], P.chunks.y[k] - o[1], P.chunks.z[k] - o[2]); return out; };
  const was = seen(), n = [P.P.n, P.G.n], by = seam(a.plan, b.plan, R.d); ride.cross(b, by); P.shift(b, by); P.hoist({ world: b, flags: P.flags, n: 0 });
  const now = seen(); assert.equal(now.length, was.length); assert(off(was, now) < 2e-3, `${off(was, now)} m off`);
  assert(off(P.lp, R.pos) < 1 && off(P.lastCam, ride.eye.cam.pos) < 1e-6, 'and nobody takes it for a leap');
  ride.step(); P.update(R, DT, b, view); assert(P.P.n > n[0] * 0.8 && P.G.n > n[1] * 0.8, 'and the next picture still has them'); assert.equal(P.flagN, 0, 'it does not look round the skyline again');
});

test('the tracks lie where they were cut, and a lap needs no copying at all', () => {
  const T = new Trails(), N = 1024, wrap = (m) => ((m % N) + N) % N;
  for (const by of [{ x: 0, y: -3, z: 48 }, { x: 31.7, y: 8, z: -1234.5 }, { x: -0.02, y: 0, z: 17.3 }, { x: 12, y: 0, z: 96 }]) {
    const lo = [...T.lo], a = [...T.a], rt = T.rt; copies.length = 0; T.shift(by); const mx = Math.round(by.x / T.texel), mz = Math.round(by.z / T.texel);
    assert.deepEqual(T.lo, [lo[0] + mx, lo[1] + mz]); assert(Math.abs(T.a[0] - a[0] - by.x) < 1e-9 && Math.abs(T.a[1] - a[1] - by.z) < 1e-9);
    if (!wrap(mx) && !wrap(mz)) { assert.equal(copies.length, 0); assert.equal(T.rt, rt); continue; }
    assert.notEqual(T.rt, rt); assert.equal(T.out.tex, T.rt.tex); let area = 0;
    for (const [a0, b0, a1, b1, c0, d0, c1, d1] of copies) { assert(a0 >= 0 && b0 >= 0 && a1 <= N && b1 <= N && c0 >= 0 && d0 >= 0 && c1 <= N && d1 <= N && c1 - c0 === a1 - a0 && d1 - d0 === b1 - b0); area += (a1 - a0) * (b1 - b0); assert.equal(wrap(a0 + mx), c0); assert.equal(wrap(b0 + mz), d0); }
    assert.equal(area, N * N, 'all of it, once');
  }
});

test('the last picture is remembered as if it had been taken here: nothing but what moves is blurred', () => {
  const V = Object.create(View.prototype); V.vp = Float32Array.from({ length: 16 }, (_, i) => Math.sin(i * 7.3 + 1) * 3); const p = [3.1, -2, 8, 1], by = { x: 14.2, y: -3.3, z: 48 };
  const on = (q) => [0, 1, 2, 3].map((r) => q.reduce((s, x, c) => s + V.vp[c * 4 + r] * x, 0)), was = on(p); V.shift(by); assert(off(was, on([p[0] + by.x, p[1] + by.y, p[2] + by.z, 1])) < 1e-4);
});

test('whoever is close to the player is still there on the next mountain, riding or just getting up, and nobody else is', async () => {
  const a = await leg(0), b = await leg(1), people = []; for (const w of [a, b]) w.movers = [];
  const co = new Company({ add(o) { const p = { ...o, shown: true, mover: {}, rider: { pose: { moved: 0, shift() { this.moved++; } } } }; people.push(p); return p; }, remove() {} }, { quality: 'high' });
  co.setWorld(a, { ...levelOf('old-growth'), company: 4 }); const f = a.plan.marks.finish, me = new Ride(a).at(f - 1, 21), [riding, sitting, far, gone] = co.mates; assert.equal(co.mates.length, 4); me.ph.step(still(), DT); co.reset(me.R);
  const put = (m, d, u) => { co.put(m, a.lineX(d) + u, d, 12); m.act = 'ride'; m.person.shown = true; m.pilot.lastD = d; }; put(riding, f + 9, 5); put(sitting, f + 3, -6); sitting.ph.sit('sit'); sitting.act = 'wait'; sitting.role = 'up'; put(far, f - 90, 3); co.off(gone, 9);
  co.watch(me.R); const was = [riding, sitting].map((m) => rel(m.R.pos, me.R.pos)), by = seam(a.plan, b.plan, me.R.d), next = co.raising(b); let s; do s = next.next(); while (!s.done);
  me.cross(b, by); co.take(s.value, by); assert.deepEqual([riding, sitting, far, gone].map((m) => m.act), ['ride', 'wait', 'off', 'off']); assert.deepEqual([riding, sitting, far].map((m) => m.person.shown), [true, true, false]);
  [riding, sitting].forEach((m, i) => { assert(off(was[i], rel(m.R.pos, me.R.pos)) < 1e-6, 'and just where they were'); assert.equal(m.person.rider.pose.moved, 1); assert(Math.abs(m.R.pos[1] - b.heightAt(m.R.pos[0], m.R.pos[2])) < 0.05, 'on the snow'); });
  for (let i = 0; i < 90; i++) { me.ph.step(still(), DT); co.step(DT, me.R); } assert(riding.act === 'ride' && sitting.act !== 'off' && Number.isFinite(sitting.R.pos[0]) && riding.R.d > by.d + 15, 'and they go on from there');
});

test('every picture is told how bright it is to be, how thick the air is, and which part of that is cloud', () => {
  const nothing = { draw() {}, prepare() {} }, V = Object.assign(Object.create(View.prototype), { time: 0, casters: [], solids: [nothing], clouds: [], adapt: 1.25, mist: 1, rider: [0, 0, 0], riderSpeed: 0, glow: [NaN, NaN, NaN], trail: null, lamp: null, white: 0, snowfall: undefined, proj: new Float32Array(16), view: new Float32Array(16), vp: new Float32Array(16), ivp: new Float32Array(16), pvp: null, tex: {}, terrain: {},
    ubo: { f: new Float32Array(196).fill(NaN), upload() {} }, atmos: { draw() {}, glow() {} }, post: { w: 160, h: 90, begin() {}, air() {}, present() {} }, shadows: { uv: [0, 1, 2].map(() => new Float32Array(16)), vp: [], planes: [], far: 200, size: 1024, update() {}, begin() {}, end() {} } }), cam = { pos: [3, 500, -40], dir: [0, -0.2, -1], fov: 1 };
  for (const cond of CONDITIONS) for (const white of [0, 0.4, 1]) {
    Object.assign(V, { cond, light: light(cond), white }); V.ubo.f.fill(NaN); V.frame(cam, DT); const f = V.ubo.f, holes = [...f].flatMap((x, i) => (Number.isNaN(x) && i !== 116 + 3 ? [i] : [])).filter((i) => i < 184 || i === 187 || i > 191); // of a lamp that is off only its power counts
    assert.deepEqual(holes, [], `${cond.id}: nobody says what is in ${holes}`); assert(Math.abs(f[123] / (cond.exposure * 1.25) - 1) < 1e-6, `${cond.id}: brightness ${f[123]}`); assert(V.glow.every((x) => x > 0), `${cond.id}: from what brightness on it glows: ${V.glow}`);
    assert(white ? f[171] > 0 && f[169] > 0 : f[171] === 0 && f[169] === 0); assert(Math.abs(f[170] - f[171] - cond.snowfall * 0.0011) < 1e-7, 'snow that falls hides no lamps');
  }
});
