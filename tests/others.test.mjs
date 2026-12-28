// The others on the hill, by the hundred minutes: that everybody gets met, that nobody turns up or vanishes before the player's eyes, that they
// keep going and keep clear, and that they leave the player's own ride alone. No graphics needed.  SEEDS=30 node --test tests/others.test.mjs   for a thorough look.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { LEVELS } from '../js/levels.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Company, CAST } from '../js/company.js';
import { Bus } from '../js/bus.js';
import { Pose } from '../js/pose.js';
import { qrot } from '../js/math.js';

// A GPU that says yes to everything, for the modules that would draw.
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), apply: () => any, construct: () => any });
const fakeGL = new Proxy({}, { get: (t, k) => (k === 'getParameter' ? () => 16 : k === 'getExtension' ? () => null : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) });
globalThis.HTMLCanvasElement = class { static [Symbol.hasInstance]() { return true; } }; globalThis.Path2D = class {}; globalThis.document = { createElement: () => ({ getContext: () => any }) };
const { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => fakeGL, addEventListener() {} });
const { Rider } = await import('../js/rider.js'), { Others, stack } = await import('../js/others.js');

const DT = 1 / 60;
async function mountain(level) {
  const plan = planCourse(level.seed || 7, level), { cx, P, at } = plan;
  const region = { at: (x, z) => { const u = Math.abs(x - at(cx, -z)); return at(P, -z) + Math.max(0, u - 14) * 0.34 + Math.max(0, u - 60) * 0.3; } };
  return buildWorld(plan, await sculpt(plan, region, async () => {}), region);
}
const worlds = new Map(), worldOf = async (l) => worlds.get(l.id) || worlds.set(l.id, await mountain(l)).get(l.id);

// Others without the drawing: keeps world.movers, as the real one does.
function crowd(world) {
  const list = new Map();
  return {
    add(p) { const q = { ...p, shown: true, mover: { kind: 'rider', x: 0, y: 0, z: 0, r: 0.45, tall: 1.8, vx: 0, vz: 0, throws: p.throws, hit: p.hit } }; list.set(p.id, q); world.movers.push(q.mover); return q; },
    remove(id) { const q = list.get(id), i = q ? world.movers.indexOf(q.mover) : -1; if (i >= 0) world.movers.splice(i, 1); list.delete(id); },
    step() { for (const { shown, mover: m, R } of list.values()) { m.x = shown ? R.pos[0] : 1e6; m.y = shown ? R.pos[1] : -1e4; m.z = shown ? R.pos[2] : 1e6; m.vx = shown ? R.vel[0] : 0; m.vz = shown ? R.vel[2] : 0; } },
  };
}
// Players: one who jumps everything flat out, one who cruises, one who takes it slowly. None of them looks out for anybody.
const blind = (world) => Object.assign(Object.create(world), { movers: [] });
const PLAYERS = { fast: {}, cruise: { tricks: false, pace: 17, swing: [3, 60] }, slow: { tricks: false, pace: 11 } };

function ride(world, level, kind, seed, { many = 'high', every = null, hands = (c) => c } = {}) {
  const others = crowd(world), co = new Company(others, { quality: many }), bus = new Bus(), ph = new Physics(world, bus), R = ph.state, bot = new Autopilot(blind(world), { ...PLAYERS[kind], seed });
  if (many) co.setWorld(world, level); co.turn = seed;
  const out = { hits: 0, behind: 0, blinks: 0, still: 0, off: 0, path: [], mates: co.mates, co, R, touched: false, casts: 0 };
  bus.on('crash', (e) => { if (e.what === 'rider') { out.hits++; const m = near(); if (m && m.R.d < R.d - 0.6) out.behind++; } }); bus.on('brush', (e) => { if (e.what === 'rider') out.touched = true; });
  const near = () => co.mates.filter((m) => m.person.shown).sort((a, b) => Math.hypot(a.R.pos[0] - R.pos[0], a.R.d - R.d) - Math.hypot(b.R.pos[0] - R.pos[0], b.R.d - R.d))[0];
  co.reset(R); others.step(); ph.start(); for (const m of co.mates) { m.was = m.person.shown; m.idle = 0; }
  let t = 0; const x = new Map(); for (const m of co.mates) x.set(m, [m.R.pos[0], m.R.pos[2]]);
  for (; t < 420 && !(R.mode === 'finish' && R.t > 4); t += DT) {
    ph.step(hands(bot.control(R, DT), R, t), DT); co.step(DT, R); others.step(); if (every) every(co, R, t); if (!out.hits) out.path.push(R.pos[0], R.pos[1], R.pos[2]);
    for (const m of co.mates) {
      const { shown } = m.person, at = x.get(m);
      // Seen now, where they were a moment ago, or where they are now: neither may be in the picture when they come or go. Falling in the gap is no vanishing.
      if (shown !== m.was) { m.was = shown; out.casts++; const [px, pz] = shown ? [m.R.pos[0], m.R.pos[2]] : at; if (co.sees(px, pz) && m.R.crash.what !== 'gap') { out.blinks++; out.blink = `${t.toFixed(1)} s ${m.c.id} ${shown ? 'on' : 'off'} ${m.act} ${m.R.mode} at ${(m.R.d - R.d).toFixed(0)}`; } }
      else if (shown && Math.hypot(m.R.pos[0] - at[0], m.R.pos[2] - at[1]) > 2.5) { out.blinks++; out.blink = `${t.toFixed(1)} s ${m.c.id} jumped ${m.R.mode}`; }
      at[0] = m.R.pos[0]; at[1] = m.R.pos[2];
      m.idle = shown && m.act === 'ride' && m.R.mode === 'ground' && m.R.speed < 1 ? m.idle + DT : 0; out.still = Math.max(out.still, m.idle);
      if (shown && Math.abs(m.R.pos[0] - world.plan.at(world.plan.cx, m.R.d)) > world.plan.at(world.plan.W, m.R.d) + 25) out.off++;
    }
  }
  out.time = t; out.end = R.mode; out.met = co.mates.filter((m) => m.met).length; if (many) co.setWorld(world, null); return out;
}

test('the company on every level, over many runs', async () => {
  let runs = 0, hits = 0, calm = 0, calmHits = 0;
  for (const level of LEVELS) {
    const world = await worldOf(level);
    for (const kind of Object.keys(PLAYERS)) for (let seed = 1; seed <= +(process.env.SEEDS || 4); seed++) {
      const o = ride(world, level, kind, seed), say = `${level.id}, ${kind}, ${seed}: `; runs++; hits += o.hits; if (kind !== 'fast') { calm++; calmHits += o.hits; }
      assert.equal(o.end, 'finish', say + 'the player gets down');
      assert.equal(o.blinks, 0, say + 'somebody appeared or vanished in the picture: ' + o.blink);
      assert(o.met >= Math.min(level.company, 4), say + `only ${o.met} of ${level.company} were met`);
      assert(o.still < 4, say + `somebody stood on the run for ${o.still.toFixed(1)} s`); assert(o.off < 60, say + 'somebody left the run');
      assert.equal(o.behind, 0, say + 'the player was run down from behind'); assert.equal(world.movers.length, 0, say + 'somebody was left in the way');
    }
  }
  console.log(`${runs} runs, ${hits} collisions, ${calmHits} of them in the ${calm} calm ones`);
  assert(calmHits <= Math.max(2, calm * 0.02), `calm riders ran into somebody ${calmHits} times in ${calm} runs`); assert(hits <= runs * 0.08, `${hits} collisions in ${runs} runs`);
});

test('the player rides the same line with and without them', async () => {
  for (const level of LEVELS.slice(0, 5)) {
    const world = await worldOf(level), a = ride(world, level, 'fast', 2), b = ride(world, level, 'fast', 2, { many: null }); assert(a.casts > 0); if (a.touched) continue;
    const n = Math.min(a.path.length, b.path.length); let off = 0; for (let i = 0; i < n; i++) off = Math.max(off, Math.abs(a.path[i] - b.path[i])); assert(off < 1e-3, `${level.id}: ${off} m apart`);
  }
});

test('as many as the device can take, all dressed differently, and none like the player', async () => {
  const level = LEVELS.find((l) => l.company >= 3), world = await worldOf(level);
  for (const [quality, most] of [['low', 2], ['medium', 3], ['high', 4]]) { const co = new Company(crowd(world), { quality }); co.setWorld(world, level); assert.equal(co.mates.length, Math.min(most, level.company)); co.setWorld(world, null); }
  const co = new Company(crowd(world), { wears: () => CAST[0].outfit }); co.setWorld(world, { ...level, company: 4 }); assert(!co.mates.some((m) => m.c === CAST[0])); assert.equal(new Set(co.mates.map((m) => m.c.outfit.main)).size, 4);
  assert(co.mates.some((m) => m.c.pace > 20) && co.mates.some((m) => m.c.pace < 20)); co.setWorld(world, null);
  // Changing into what one of them wears sends that one home at the next start.
  let mine = '#123456'; const other = new Company(crowd(world), { wears: () => ({ main: mine }) }); other.setWorld(world, level); const { c } = other.mates[0], R = new Physics(world, new Bus()).state; mine = c.outfit.main;
  other.reset(R); assert(other.mates.length && !other.mates.some((m) => m.c === c)); assert.equal(world.movers.length, other.mates.length); other.setWorld(world, null);
});

// Somebody who dawdles, or has stopped to look at the view, does not have the hill to themselves: the others come by.
test('the others come by a player who hardly moves, and nobody rides into them', async () => {
  for (const id of ['old-growth', 'night-shift']) {
    const level = LEVELS.find((l) => l.id === id), world = await worldOf(level), others = crowd(world), co = new Company(others, {}), bus = new Bus(), ph = new Physics(world, bus), R = ph.state, stop = { steer: 0, pitch: -1, jump: false, grab: null, boost: false }; let hits = 0; bus.on('crash', () => hits++);
    co.setWorld(world, level); co.reset(R); ph.start(); ph.respawn(200); R.immune = 0; for (let i = 0; i < 60 * 120; i++) { ph.step(stop, DT); co.step(DT, R); others.step(); }
    assert(co.mates.every((m) => m.met), `${id}: only ${co.mates.filter((m) => m.met).length} came by`); assert.equal(hits, 0); co.setWorld(world, null);
  }
});

test('somebody stuck in the snow gets up where they are', async () => {
  const world = await worldOf(LEVELS[1]), co = new Company(crowd(world), {}); co.setWorld(world, LEVELS[1]); co.reset(new Physics(world, new Bus()).state); const [m] = co.mates, x = world.lineX(300);
  co.put(m, x, 300, 0); m.act = 'ride'; m.R.crash.what = 'gap'; m.ph.respawn(302); assert(Math.hypot(m.R.pos[0] - x, m.R.d - 300) < 0.5, `ended up at ${m.R.d.toFixed(0)} m`); assert.equal(m.act, 'wait'); co.setWorld(world, null);
});

test('a steady head-on ride into somebody throws both, a slow one only shakes them', async () => {
  const level = LEVELS[1], world = await worldOf(level);
  for (const [speed, thrown] of [[16, true], [4, false]]) {
    const others = crowd(world), co = new Company(others, {}); co.setWorld(world, level); const ph = new Physics(world, new Bus()), R = ph.state; co.reset(R); ph.start(); const m = co.mates[0];
    const d = 300; for (const o of co.mates) if (o !== m) co.off(o, 99);
    co.put(m, world.lineX(d), d, 0); m.act = 'ride'; m.person.shown = true; others.step(); m.person.mover.throws = 6.5; ph.respawn(d - 3); ph.p[0] = m.R.pos[0]; R.immune = 0;
    for (let i = 0; i < 90 && R.mode !== 'crash'; i++) { ph.v[2] = -speed; ph.v[0] = 0; ph.p[0] = m.R.pos[0]; ph.step({ steer: 0, pitch: 0, jump: false, grab: null, boost: false }, DT); if (R.d > d + 2) break; }
    assert.equal(R.mode === 'crash', thrown, `at ${speed} m/s`); assert.equal(m.R.mode === 'crash', thrown); if (!thrown) assert(m.R.wobble > 0.5); co.setWorld(world, null);
  }
});

test('they wave at whoever comes by, and nothing of theirs is heard on the player\'s bus', async () => {
  const level = LEVELS.find((l) => l.lessons), world = await worldOf(level); let wave = 0, look = 0;
  ride(world, level, 'cruise', 1, { every: (co) => { for (const m of co.mates) { wave = Math.max(wave, m.R.wave); if (m.R.look) look++; } } }); assert(wave > 0.9); assert(look > 60);
  // In the lessons they are only ever beside the run while the player is about.
  ride(world, level, 'cruise', 2, { every: (co, R) => { for (const m of co.mates) if (m.person.shown && m.act === 'ride') assert(R.d - m.R.d > 18, 'somebody rode into a lesson'); } });
});

test('a wave and a cheer can be seen, sitting and kneeling as well, and the other hand stays down', async () => {
  const world = await worldOf(LEVELS[1]);
  for (const how of ['sit', 'kneel', 'stand']) for (const isSwitch of [false, true]) for (const [wave, cheer] of [[1, 0], [0, 1]]) {
    const ph = new Physics(world, new Bus()), R = ph.state, pose = new Pose(); ph.start(); ph.respawn(300); R.isSwitch = isSwitch; ph.sit(how); pose.reset();
    let low = 9, high = -9, other = -9; const run = (n, seen) => { for (let i = 0; i < n; i++) { ph.step({ steer: 0, pitch: 0, jump: false, grab: null, boost: false }, DT); pose.solve(R, DT, world); if (!seen) continue; const up = pose.arms.map((a) => qrot(pose.root, a.W.map((v, k) => v - a.S[k]))[1]); low = Math.min(low, Math.max(...up)); other = Math.max(other, Math.min(...up)); } };
    run(120); R.wave = wave; R.cheer = cheer; run(40); run(150, true); const what = `${how} ${isSwitch ? 'switch ' : ''}${wave ? 'wave' : 'cheer'}`;
    assert(low > 0.2, `${what}: the hand is ${low.toFixed(2)} m over the shoulder`); if (wave) assert(other < 0, `${what}: both arms are up`); else assert(other > 0.2, `${what}: only one arm is up`);
  }
});

test('others.js: whoever steers them, they are on the hill, get out of the way when hidden, and leave with their mover', async () => {
  const world = await worldOf(LEVELS[1]), body = new Rider({ quality: 'low' }); let hidden = false; const others = new Others({ body, quality: 'low', hidden: () => hidden });
  others.setWorld(world); const me = new Physics(world, new Bus()).state, a = others.add({ id: 1, outfit: 1, name: '  A   very long name indeed ' }), b = others.add({ id: 2 }); assert.equal(world.movers.length, 2); assert.equal(a.name, 'A very long');
  a.R.pos[0] = 3; a.R.pos[2] = -50; a.R.vel[2] = -9; others.step(DT, me, null); assert.equal(world.movers[0].x, 3); assert.equal(world.movers[0].vz, -9); assert(a.posed);
  a.shown = false; others.step(DT, me, null); assert(world.movers[0].x > 1e5 && world.movers[0].y < 0 && !a.posed); a.shown = true; hidden = true; others.step(DT, me, null); assert(world.movers[0].x > 1e5); hidden = false; others.step(DT, me, null); assert.equal(world.movers[0].x, 3);
  others.add({ id: 1 }); assert.equal(world.movers.length, 2); assert.equal(others.list.length, 2); others.remove(1); others.remove(2); others.remove(3); assert.equal(world.movers.length, 0);
});

// The physics leaves short-lived numbers behind for every rider, the player included. The company adds next to nothing of its own to that.
test('the company itself leaves next to nothing behind for the garbage collector', async () => {
  const level = LEVELS.at(-1), world = await worldOf(level), others = crowd(world), co = new Company(others, {}); co.setWorld(world, level); const ph = new Physics(world, new Bus()), R = ph.state; co.reset(R); ph.start();
  const bot = new Autopilot(world, { tricks: false }), go = (n) => { for (let i = 0; i < n; i++) { ph.step(bot.control(R, DT), DT); co.step(DT, R); others.step(); } }; go(1500);
  const { default: inspector } = await import('node:inspector'), s = new inspector.Session(), post = (m, o) => new Promise((yes) => s.post(m, o, (e, r) => yes(r))); s.connect();
  await post('HeapProfiler.startSampling', { samplingInterval: 1024, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); go(1200); const { profile } = await post('HeapProfiler.stopSampling'); s.disconnect(); co.setWorld(world, null);
  let ours = 0; const walk = (n) => { if (/company\.js/.test(n.callFrame.url)) ours += n.selfSize; n.children.forEach(walk); }; walk(profile.head); ours /= 1200;
  console.log(`${ours.toFixed(0)} bytes a frame of the company`); assert(ours < 5000, `${ours.toFixed(0)} bytes a frame`);
});

test('the player sits down in the middle of the run: the others go round, nobody hits them, nobody jumps about', async () => {
  for (const id of ['old-growth', 'elbow-room']) {
    const level = LEVELS.find((l) => l.id === id), world = await worldOf(level); let next = 11, until = 0, brake = false, stops = 0;
    const o = ride(world, level, 'cruise', 1, { hands: (c, R, t) => {
      if (R.mode === 'finish') return c;
      if (!brake && t > next && R.mode === 'ground' && R.speed > 3) { brake = true; until = 0; }
      if (!brake) return c;
      if (R.rest && !until) { until = t + 20; stops++; }
      if (until && t > until) { brake = false; next = t + 14; return { ...c, steer: 0.8, pitch: 0, jump: false, boost: false }; }
      return { ...c, steer: 0, pitch: R.rest === 'sit' || R.rest === 'kneel' ? 0 : -1, jump: false, boost: false, grab: null };
    } });
    assert.equal(o.end, 'finish', id); assert(stops >= 4, `${id}: only ${stops} stops`);
    assert.equal(o.hits, 0, `${id}: somebody rode into the player`); assert.equal(o.blinks, 0, `${id}: ${o.blink}`); assert(o.still < 6, `${id}: somebody stood on the run for ${o.still.toFixed(1)} s`);
  }
});

test('whatever the player mixes in the wardrobe, nobody rides along in the same jacket, and everybody near waves back', async () => {
  const { ROWS, dress, readLook } = await import('../js/looks.js'), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const level = LEVELS[1], world = await worldOf(level); let o = dress(readLook(0)); const co = new Company(crowd(world), { wears: () => o });
  for (const m of ROWS.main) {
    o = dress({ ...readLook(0), main: m.id }); co.setWorld(world, { ...level, company: 4 }); assert(co.mates.length >= 3, m.id);
    for (const q of co.mates) assert(Math.hypot(...rgb(q.c.outfit.main).map((c, i) => c - rgb(o.main)[i])) > 100, `${m.id} beside ${q.c.outfit.main}`);
  }
  co.mates.forEach((q, i) => { q.act = 'ride'; q.R.pos[0] = 3; q.R.d = i ? 20 : 300; }); co.P.x = 0; co.P.d = 10;
  assert.equal(co.greeted(), co.mates.length - 1); assert(!co.mates[0].hail && co.mates[1].hail > 1);
});

test('names over heads that are close together can all be read', () => {
  const tag = (x, y, lift = 0) => ({ x, y, w: 0.2, h: 0.08, lift, want: 0 });
  const apart = (tags) => { for (const a of tags) for (const b of tags) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y + a.want - b.y - b.want) >= a.h - 1e-6, JSON.stringify(tags)); };
  const same = stack([tag(0, 0), tag(0, 0), tag(0, 0)]); apart(same); assert.equal(same[0].want, 0);
  apart(stack([tag(0, 0.05), tag(0.05, 0), tag(-0.05, 0.1)]));
  let a = 5; const next = () => (a = a * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 500; i++) apart(stack([0, 1, 2].map(() => tag(next() * 0.5, next() * 0.3))));
  assert.deepEqual(stack([tag(0, 0), tag(0.5, 0), tag(0, 0.2)]).map((t) => t.want), [0, 0, 0], 'who has room stays put');
  assert.equal(stack([tag(0, 0), tag(0.21, 0)])[1].want, 0); assert.ok(stack([tag(0, 0), tag(0.21, 0, 0.08)])[1].want > 0, 'and nobody hops up and down at the edge');
});

test('of a crowd the nearest are posed in every frame and the rest in turns, nobody is forgotten, and a few are treated as ever', async () => {
  const world = await worldOf(LEVELS[1]), body = new Rider({ quality: 'low' }), me = new Physics(world, new Bus()).state, run = (many, frames) => {
    const others = new Others({ body, quality: 'low' }); others.setWorld(world); const all = Array.from({ length: many }, (_, i) => others.add({ id: 'p' + i, solid: false })), n = new Map(all.map((p) => [p, 0])); let most = 0;
    for (const [i, p] of all.entries()) { const u = p.rider.update; p.rider.update = function (...a) { n.set(p, n.get(p) + 1); return u.apply(this, a); }; p.R.pos[0] = (i % 7) - 3; p.R.pos[1] = me.pos[1]; p.R.pos[2] = -4 - i * 1.5; p.seen = i % 3 !== 2; p.R.mode = 'ground'; }
    for (let f = 0; f < frames; f++) { const was = [...n.values()].reduce((a, b) => a + b, 0); others.step(DT, me, null); if (f) most = Math.max(most, [...n.values()].reduce((a, b) => a + b, 0) - was); } return { all, n: all.map((p) => n.get(p)), most };
  };
  const few = run(4, 48); assert(few.n.every((k) => k === 48), few.n.join(' ')); const { all, n, most } = run(63, 48); assert(most <= 22, `${most} poses in one frame`); assert(n.every((k) => k >= 3), `one of them was posed ${Math.min(...n)} times in 48 frames`); assert.equal(n[0], 48); assert.equal(all[0].rank, 0);
  for (const p of all) assert(Math.abs(p.rider.pose.origin[2]) >= 0);
});
test('whoever is between the camera and the player is seen through, and whoever stands beside them is not', () => {
  const o = new Others({ body: new Rider({ quality: 'low' }), quality: 'low' }), c = [0, 2, 6]; o.me = [0, 0, 0]; assert(o.before([0, 0, 3], c) > 0.95); assert(o.before([0.3, 0, 1.6], c) > 0.8); assert.equal(o.before([2.5, 0, 3], c), 0); assert.equal(o.before([0, 0, -3], c), 0); assert.equal(o.before([0, 0, 8], c), 0); assert(o.before([1.9, 0, 0.2], c) < 0.05, 'the next one at the gate');
});

test('riders with the same board share its picture, and it goes with the last of them', () => {
  const body = new Rider({ quality: 'low' }), o = new Others({ body, quality: 'low' }), many = Array.from({ length: 40 }, (_, i) => o.add({ id: 'p' + i, outfit: i % 4, solid: false })), pictures = body.decks; assert.equal(pictures.size, 8, 'four finely painted, four not'); assert.equal(many[0].rider.art, many[4].rider.art); assert.notEqual(many[0].rider.art, many[1].rider.art); assert.notEqual(many[0].rider.art, many[20].rider.art);
  many[0].dress(1); assert.equal(many[0].rider.art, many[1].rider.art); many[0].dress(1); assert.equal([...pictures.values()].reduce((n, d) => n + d.n, 0), 40); for (const p of many.slice(1)) o.remove(p.id); assert.equal(pictures.size, 1); o.remove('p0'); assert.equal(pictures.size, 0); o.remove('p0');
});
