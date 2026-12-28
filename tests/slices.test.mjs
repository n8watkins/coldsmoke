// Mountains in slices (slices.js): the next one goes up in the few milliseconds that a picture leaves over, and has to be the same mountain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, planning, sculpt, sculpting, shoulder } from '../js/course.js';
import { buildWorld, building } from '../js/world.js';
import { Autopilot } from '../js/autopilot.js';
import { CONDITIONS, light, lighting } from '../js/atmosphere.js';
import { legOf } from '../js/chain.js';
import { Slices, WAIT, atOnce, take, twin, withBreaks } from '../js/slices.js';

const beside = (p) => ({ at: (x, z) => shoulder(p, x, -z) }); // region.js needs a GPU, so the mountain beside the run is what the plan makes of it
function* raising(leg) {
  const plan = yield* planning(leg.seed, leg), field = yield* sculpting(plan, beside(plan)), world = yield* building(plan, field, beside(plan));
  return { world, field, pilot: yield* Autopilot.rising(world, { seed: leg.seed }) };
}
async function raise(leg) {
  const plan = planCourse(leg.seed, leg), field = await sculpt(plan, beside(plan), async () => {}), world = await buildWorld(plan, field, beside(plan));
  return { world, field, pilot: new Autopilot(world, { seed: leg.seed }) };
}
// The first place where two mountains differ, down to the last digit. Functions are taken for what they give.
function apart(a, b, at = '', seen = new Set()) {
  if (Object.is(a, b) || (typeof a === 'function' && typeof b === 'function')) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${at}: ${String(a)} and ${String(b)}`;
  if (seen.has(a)) return null; seen.add(a);
  if (ArrayBuffer.isView(a)) { if (a.length !== b.length) return `${at}: ${a.length} and ${b.length} of them`; for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return `${at}[${i}]: ${a[i]} and ${b[i]}`; return null; }
  if (a instanceof Map) return apart([...a], [...b], at, seen);
  const keys = Object.keys(a); if (keys.join() !== Object.keys(b).join()) return `${at}: ${keys.length} and ${Object.keys(b).length} parts`;
  for (const k of keys) { const r = apart(a[k], b[k], `${at}.${k}`, seen); if (r) return r; }
  return null;
}

test('two mountains that go up side by side, a bite of one and a bite of the other, are the same as each by itself', async () => {
  const legs = [legOf(6, 1), legOf(6, 2), legOf(6, 3)], work = legs.map(raising), done = []; let bites = 0;
  for (let k = 1; done.filter(Boolean).length < legs.length; k = k * 7919 % 104729) work.forEach((w, i) => { for (let n = k % (i + 3) + 1; n > 0 && !done[i]; n--) { const s = w.next(); bites++; if (s.done) done[i] = s.value; } });
  assert(bites > 1500, `only ${bites} bites`);
  for (const [i, leg] of legs.entries()) {
    const own = await raise(leg), say = `${leg.kind}: `, r = apart(own, done[i]); assert.equal(r, null, say + r);
    for (let d = 40; d < own.world.plan.marks.finish; d += 61.7) for (const u of [-19, 0, 7.3]) { const x = own.world.lineX(d) + u; assert.equal(done[i].world.heightAt(x, -d), own.world.heightAt(x, -d), `${say}the snow ${d.toFixed(0)} m down`); assert.equal(done[i].world.lineX(d), own.world.lineX(d)); }
  }
});

test('the light of a day in slices is the light of that day', () => {
  for (const c of CONDITIONS) assert.equal(apart(light(c), atOnce(lighting(c))), null, c.id);
});

test('no more than it may, a breath for the graphics card, and an end', async (t) => {
  let now = 0; t.mock.method(performance, 'now', () => now); const said = [];
  function* work() { try { for (let i = 0; i < 10; i++) { now += 1; said.push(i); yield i / 10; } said.push('sent'); yield WAIT; said.push('there'); return 'mountain'; } finally { said.push('tidy'); } }
  let got = null; const s = new Slices(work(), (v) => { got = v; });
  s.run(3); assert.deepEqual(said, [0, 1, 2]); s.run(0); assert.deepEqual(said, [0, 1, 2, 3], 'at least one bite, or it would never be done');
  s.run(100); assert.equal(said.at(-1), 'sent', 'whoever waits for the graphics card does not wait here'); assert.equal(got, null); assert(!s.done);
  s.run(100); assert.equal(got, 'mountain'); assert(s.done); assert.equal(s.spent, 10); assert.equal(s.longest, 1); const n = said.length; s.run(100); assert.equal(said.length, n, 'and then no more');

  said.length = 0; const half = new Slices(work(), assert.fail); half.run(2); half.drop(); assert.equal(said.at(-1), 'tidy', 'what it holds is let go'); half.run(9); assert.equal(said.at(-1), 'tidy');
  let wrong = null; const bad = new Slices((function* () { yield 0; throw new Error('no memory'); })(), assert.fail, (e) => { wrong = e; }); bad.run(5); assert.equal(wrong.message, 'no memory'); assert(bad.done); bad.run(5);
  assert.throws(() => new Slices((function* () { throw new Error('and nobody to tell'); })()).run(1), /nobody to tell/);
  t.mock.restoreAll(); const seen = []; assert.equal(await withBreaks((function* () { yield 0.2; yield 0.7; return 9; })(), async (p) => { seen.push(p); }, 0), 9); assert.deepEqual(seen, [0.2, 0.7]);
});

test('a second self shares what is dear and keeps to itself what stands', () => {
  const freed = [], one = { shader: 'dear', trees: [1, 2], quiet: true, free() { freed.push(this.trees); } }, two = twin(one, { trees: null });
  assert.equal(two.shader, 'dear'); two.trees = [3]; assert.deepEqual(one.trees, [1, 2]); assert.equal(take(one, two), one); assert.deepEqual(one.trees, [3]); assert.deepEqual(freed, [[1, 2]]); assert(one.quiet);
});

test('a mountain that is dropped half-way leaves nothing behind on the graphics card', async () => {
  globalThis.HTMLCanvasElement ??= class {}; const alive = new Set(); let there = false; // does the card ever answer?
  const card = new Proxy({ TIMEOUT_EXPIRED: 7 }, { get: (t, k) => t[k] ?? (typeof k !== 'string' ? undefined : k === 'getParameter' ? () => 4096 : k === 'getExtension' ? () => null : k === 'clientWaitSync' ? () => (there ? 1 : 7)
    : k.startsWith('create') || k === 'fenceSync' ? () => { const o = { k }; alive.add(o); return o; } : k.startsWith('delete') ? (o) => alive.delete(o) : k === k.toUpperCase() ? 1 : () => ({})) });
  const { initGL, Tex, bufferSlowly } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => card, addEventListener() {} });
  const { surveying } = await import('../js/region.js'), prog = { use() { return prog; }, set() { return prog; } }, plan = planCourse(5, legOf(5, 1));
  const works = { 'the mountains around': () => surveying(plan, 64, { base: prog, cut: prog }, 6), 'a texture': () => Tex.slowly({ w: 64, h: 640, ifmt: 1, fmt: 1, type: 1, data: new Float32Array(64 * 640), mips: true }), 'a buffer': () => bufferSlowly(1, new Float32Array(1 << 20)) };
  for (const [name, start] of Object.entries(works)) {
    there = true; const whole = start(); let n = 0, s; do { s = whole.next(); n++; } while (!s.done); s.value.free?.(); if (name === 'a buffer') card.deleteBuffer(s.value); const kept = alive.size; // what everybody shares
    for (const answers of [true, false]) for (let i = 1; i < n; i++) { there = answers; const S = new Slices(start()); for (let k = 0; k < i; k++) S.run(0); S.drop(); assert.equal(alive.size, kept, `${name}, dropped after ${i} of ${n} steps: ${[...alive].slice(kept).map((o) => o.k)}`); }
    assert(n > 4, `${name}: only ${n} steps`);
  }
});
