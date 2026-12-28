// The snow: that every zone and surface has a kind of its own, that the numbers stay inside the budget at the worst of moments, that
// nothing turns into NaN, that no frame leaves garbage behind, and that a slide keeps away from the rider. No graphics needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { LEVELS, ZONES, levelOf } from '../js/levels.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { CONDITIONS } from '../js/atmosphere.js';
import { SNOWS, AIRS, WHERE, FIELDS, AIR_FIELDS, Ground, Snow, kindsOf, falling, glitter } from '../js/snows.js';
import { Sluff } from '../js/sluff.js';

// A GPU that says yes to everything, for the modules that would draw.
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), apply: () => any, construct: () => any });
const fakeGL = new Proxy({}, { get: (t, k) => (k === 'getParameter' ? () => 16 : k === 'getExtension' ? () => null : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) });
globalThis.HTMLCanvasElement = class { static [Symbol.hasInstance]() { return true; } }; globalThis.Path2D = class {}; globalThis.document = { createElement: () => ({ getContext: () => any }) };
const { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => fakeGL, addEventListener() {} });
const { Particles } = await import('../js/particles.js');

const DT = 1 / 60, [dawn, blue, night] = CONDITIONS;
async function mountain(level) {
  const plan = planCourse(level.seed || 7, level), { cx, P, at } = plan;
  const region = { at: (x, z) => { const u = Math.abs(x - at(cx, -z)); return at(P, -z) + Math.max(0, u - 14) * 0.34 + Math.max(0, u - 60) * 0.3; } };
  return buildWorld(plan, await sculpt(plan, region, async () => {}), region);
}
const worlds = new Map(), worldOf = async (id) => worlds.get(id) || worlds.set(id, await mountain(levelOf(id))).get(id);
// A camera behind the rider, as the game would have it, as far as the particles ask.
function lens(cond) {
  const n = 0.1, f = 3000, t = 1 / Math.tan(0.55), proj = new Float32Array(16); proj.set([t / (16 / 9), 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  return { cond, cam: { pos: [0, 0, 0], fov: 1.1 }, fwd: [0, 0, -1], time: 0, rider: [0, 0, 0], light: { sun: [0.4, 0.5, -0.76] }, planes: Array.from({ length: 6 }, () => [0, 0, 0, 1e9]), post: { w: 1280, h: 720 }, view: new Float32Array(16), proj, viewProj: new Float32Array(16) };
}
function follow(v, R) {
  const s = Math.hypot(R.vel[0], R.vel[2]) || 1, f = [R.vel[0] / s, -0.32, (R.vel[2] || -1e-3) / s], l = Math.hypot(...f); for (let i = 0; i < 3; i++) f[i] /= l;
  const p = v.cam.pos, rl = Math.hypot(f[0], f[2]), r = [-f[2] / rl, 0, f[0] / rl], u = [-r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1]]; v.fwd = f; v.rider = R.pos; p[0] = R.pos[0] - f[0] * 6; p[1] = R.pos[1] + 2.6; p[2] = R.pos[2] - f[2] * 6;
  const d = (a) => a[0] * p[0] + a[1] * p[1] + a[2] * p[2]; v.view.set([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -d(r), -d(u), d(f), 1]);
}
function ridden(world, tier, cond, { calm = false, each = null } = {}) {
  const bus = new Bus(), ph = new Physics(world, bus), bot = new Autopilot(world, { seed: 3 }), R = ph.state, P = new Particles({ quality: tier }), v = lens(cond); P.calm = calm; P.connect(bus); ph.start(); let t = 0;
  for (; t < 420 && !(R.mode === 'finish' && R.t > 2); t += DT) { ph.step(bot.control(R, DT), DT); follow(v, R); v.time = t; P.update(R, DT, world, v); P.prepare(v, DT); P.chunks.prepare(v); if (each) each(P, R, t); }
  assert.equal(R.mode, 'finish'); return P;
}

test('every zone and every surface has a kind of snow, and an unknown one gets something that makes sense', () => {
  for (const k in SNOWS) { assert.deepEqual(Object.keys(SNOWS[k]).sort(), [...FIELDS].sort(), k); for (const f of FIELDS) assert(Number.isFinite(SNOWS[k][f]) && SNOWS[k][f] >= 0, `${k}.${f}`); }
  for (const k in AIRS) for (const f of AIR_FIELDS) assert(Number.isFinite(AIRS[k][f]) && AIRS[k][f] >= 0, `${k}.${f}`);
  const good = ([soft, hard, air], say) => assert(SNOWS[soft] && SNOWS[hard] && AIRS[air], say);
  for (const z of Object.keys(WHERE)) good(WHERE[z], z);
  for (const level of LEVELS) { const plan = planCourse(level.seed || 7, level); for (const r of new Ground(plan, level).rows) good(r.kinds, `${level.id}, ${r.name}`); for (const z of plan.zones) good(kindsOf(z.name, plan, z), z.name); }
  for (const z of Object.keys(ZONES)) assert(WHERE[z], `${z} has a line in WHERE`);
  const flat = (o) => ({ treeIn: 0, slope: 0.3, P: 800, trough: 0, ...o }), of = (o, name = 'Nowhere') => { const p = flat(o); return kindsOf(name, { ...p, at: (a) => a }, { d0: 0, d1: 9 }); };
  assert.deepEqual(of({ treeIn: 0.8 }), ['trees', 'piste', 'woods']); assert.equal(of({ slope: 0.6 })[0], 'sluff'); assert.deepEqual(of({ P: 1500 }), ['slab', 'crust', 'driven']); assert.deepEqual(of({}), ['smoke', 'piste', 'open']);
});

test('a level can say what lies on it, and nonsense is ignored', () => {
  const plan = { zones: [{ name: 'Glades', d0: 0, d1: 100 }, { name: 'Home run', d0: 100, d1: 200 }] }, g = new Ground(plan, { snow: { Glades: 'ice', 'Home run': { hard: 'park', air: 'driven', soft: 'treacle' }, thaw: 1 } });
  assert.deepEqual(g.rows[0].kinds, ['ice', 'ice', 'woods']); assert.deepEqual(g.rows[1].kinds, ['smoke', 'park', 'driven']); assert.equal(g.warm(900, night), 1);
});

test('one kind of snow turns into the next without a jump', async () => {
  const world = await worldOf('top-to-bottom'), g = new Ground(world.plan), S = new Snow(), was = new Float64Array(S.v.length); let most = 0;
  for (let d = 0; d < 3390; d += 28 / 60) { const x = world.plan.at(world.plan.cx, d); g.ease(S, d, world.heightAt(x, -d), 1, false, blue, 1 - Math.exp(-3.2 / 60)); if (d) for (let i = 0; i < FIELDS.length; i++) most = Math.max(most, Math.abs(S.v[i] - was[i]) / (1 + Math.max(...Object.values(SNOWS).map((k) => k[FIELDS[i]])))); was.set(S.v); }
  assert(most < 0.06, `a jump of ${most.toFixed(3)} in one frame`);
});

test('the light and the height decide: wet at the bottom by day, never at night or on the glacier; clear at noon, snow at night', () => {
  const g = new Ground({ zones: [{ name: 'Home run', d0: 0, d1: 1 }, { name: 'The gap', d0: 1, d1: 2 }] }, {}), wet = (d, y, cond) => g.ease(new Snow(), d, y, 0, false, cond, 1).wet;
  assert(wet(0, 200, blue) > 0.9); assert(wet(0, 200, night) < 0.05); assert(wet(0, 200, dawn) < 0.05); assert(wet(0, 1400, blue) < 0.05); assert(wet(1.5, 240, blue) < 0.35);
  const at = (z, cond) => { const s = new Ground({ zones: [{ name: z, d0: 0, d1: 1 }] }, {}).ease(new Snow(), 0.5, 1000, 1, false, cond, 1); return [falling(s, cond), glitter(s, cond)]; };
  assert.equal(at('Bunny slope', blue)[0], 0); assert(at('Summit bowl', blue)[0] > 0.25); assert(at('Glades', night)[0] > 0.5); assert(at('Bunny slope', dawn)[1] > at('Bunny slope', blue)[1]);
});

const BUDGET = { high: [760, 5200, 200], medium: [480, 3000, 120], low: [250, 1250, 56] };
test('the whole mountain, at every quality: inside the budget, and every number a number', async () => {
  const world = await worldOf('top-to-bottom');
  for (const tier in BUDGET) for (const cond of tier === 'low' ? [blue] : [dawn, night]) {
    const [puffs, grains, chunks] = BUDGET[tier]; let slid = 0, plates = 0;
    ridden(world, tier, cond, { each: (P, R, t) => {
      assert(P.P.n <= puffs && P.G.n <= grains && P.chunks.n <= chunks, `${tier}: ${P.P.n} ${P.G.n} ${P.chunks.n}`); slid = Math.max(slid, P.sluff.load); plates = Math.max(plates, P.chunks.n);
      let sum = 0; for (let i = 0; i < P.P.n; i++) sum += P.P.x[i] + P.P.y[i] + P.P.z[i] + P.P.r1[i] + P.P.a0[i] + P.P.dim[i]; for (let i = P.G.n * 8 - 1; i >= 0; i--) sum += P.G.g[i]; for (let i = 0; i < P.chunks.count[0] * 12; i++) sum += P.chunks.data[0][i];
      assert(Number.isFinite(sum), `${tier}: not a number at ${t.toFixed(1)} s, d ${R.d.toFixed(0)}`); } });
    assert(slid > 0.25, `${tier}: the couloir slides`); assert(plates > 10, `${tier}: something solid came loose`);
  }
});

test('a slide never runs over the rider, and dies away', () => {
  const slope = { heightAt: (x, z) => z * 0.55, normalAt: (x, z, n) => { const l = Math.hypot(0.55, 1); n[0] = 0; n[1] = 1 / l; n[2] = -0.55 / l; return n; } }, S = new Sluff('high'), R = { pos: [0, 0, 0], vel: [0, -8, -14] }; let near = 1e9, most = 0;
  for (let t = 0; t < 14; t += DT) { const w = Math.cos(t * 2.4) * 9; R.vel[0] = t < 6 ? w : 0; for (let i = 0; i < 3; i++) R.pos[i] += R.vel[i] * DT; if (t < 6) { const s = w > 0 ? -1 : 1; S.cut(...R.pos, R.vel[0], R.vel[2], s, 0, DT * 3.4 * Math.abs(w) / 9); } S.step(DT, slope, R); most = Math.max(most, S.load);
    for (let i = 0; i < S.n; i++) if (S.age[i] > 0.7) near = Math.min(near, Math.hypot(S.x[i] - R.pos[0], S.z[i] - R.pos[2])); }
  assert(most > 0.3); assert(near > 0.8, `came within ${near.toFixed(2)} m`); assert(S.load < 0.05 && S.n < 4, `${S.n} still running`);
});

test('what skitters ahead keeps to the slope, however steep and fast, and does not take off', () => {
  const steep = 0.5, l = Math.hypot(1, steep), hill = { heightAt: (x, z) => z * steep, normalAt: (x, z, n) => { n[0] = 0; n[1] = 1 / l; n[2] = -steep / l; return n; } };
  const P = new Particles({ quality: 'high' }), v = [0, -20 * steep / l, -20 / l]; P.world = hill;
  for (let i = 0; i < 40; i++) { const f = 0.8 + i / 100; P.chunks.shard(0, 0.03, 0, 0, v[1] * f + 1.5, v[2] * f, 0.05); P.chunks.lump(0, 0.03, 0, 0, v[1] * f + 1.5, v[2] * f, 0.08); P.chip(0, 0.03, 0, 0, v[1] * f + 1.5, v[2] * f); }
  let top = 0, chip = 0, hop = 0; for (let t = 0; t < 2.5; t += DT) { P.frame++; P.chunks.step(DT, hill); P.simGrains(DT); for (let i = 0; i < P.chunks.n; i++) { const h = P.chunks.y[i] - P.chunks.z[i] * steep; top = Math.max(top, h); if (t > 1 && P.chunks.kind[i] === 2) hop = Math.max(hop, h); } for (let i = 0; i < P.G.n; i++) chip = Math.max(chip, P.G.g[i * 8 + 1] - P.G.g[i * 8 + 2] * steep); }
  assert(top > 0.1 && top < 2 && chip < 2.5, `${top.toFixed(2)} m, splinters ${chip.toFixed(2)} m`); assert(hop > 0.1, 'ice goes on hopping');
});

test('somebody who would rather have it calm gets less', async () => {
  const world = await worldOf('first-tracks'), sum = (calm) => { let n = 0, wave = 0; ridden(world, 'medium', dawn, { calm, each: (P) => { n += P.P.n; wave = Math.max(wave, P.wave); } }); return [n, wave]; };
  const [a] = sum(false), [b, wave] = sum(true); assert(b < a * 0.85, `${b} against ${a}`); assert.equal(wave, 0);
});

test('no garbage in the hot loops', async () => {
  const world = await worldOf('top-to-bottom'), P = new Particles({ quality: 'high' }), v = lens(night), R = { mode: 'ground', pos: [0, 0, 0], vel: [4, -10, -18], speed: 21, q: [0, 0, 0, 1], n: [0, 1, 0], d: 900, edge: 0.8, carve: 0.8, slip: 0.2, crouch: 0.3, surface: 'powder', powder: 1, air: {}, grind: {}, crash: {} };
  const put = () => { const x = world.plan.at(world.plan.cx, 900); R.pos[0] = x; R.pos[1] = world.heightAt(x, -900); R.pos[2] = -900; follow(v, R); }; put(); for (let i = 0; i < 1500; i++) { P.update(R, DT, world, v); P.prepare(v, DT); P.chunks.prepare(v); }
  // Bytes that a frame leaves: the one in the middle of many. Every now and then the engine tidies up during one, and that one says nothing. Measured over many frames at once,
  // what lies there at the end says nothing at all: 200 KB a frame once passed for 35.
  const left = (frame) => { const all = []; for (let i = 0; i < 240; i++) { const m = process.memoryUsage().heapUsed; frame(); all.push(process.memoryUsage().heapUsed - m); } return all.sort((x, y) => x - y)[120]; };
  // Arranging it all for the picture leaves next to nothing: one number on the heap for every puff would come to 12 KB. Moving it leaves what goes in and out of the lookups
  // of the ground, 100 to 140 KB in the thick of it, and one number for every grain would add 80.
  const draw = left(() => { P.prepare(v, DT); P.chunks.prepare(v); }), all = left(() => { P.update(R, DT, world, v); P.prepare(v, DT); P.chunks.prepare(v); });
  assert(P.G.n > 1000 && P.P.n > 300, `${P.G.n} grains, ${P.P.n} puffs`); assert(draw < 10000, `drawing leaves ${draw.toFixed(0)} bytes a frame`); assert(all < 180000, `${all.toFixed(0)} bytes a frame`);
});
