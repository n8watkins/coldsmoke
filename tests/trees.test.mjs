// The levels that are made of trees: that the trees stand as they were set, that there is always a way through at the speed people get to,
// that you are put back on your feet facing one, and what their goals listen to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld, trunkRadius, TREE } from '../js/world.js';
import { Physics, RIDE } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { Goals } from '../js/goals.js';
import { LEVELS, ZONES, levelOf } from '../js/levels.js';
import { smooth } from '../js/math.js';
import { KIND, planted, wayThrough } from '../js/thicket.js';

const WOODS = ['elbow-room', 'no-elbow-room'], DT = 1 / 60, worlds = {};
async function raise(id) { // on a stand-in for the mountains around it
  const level = levelOf(id), p = planCourse(level.seed, level), region = { at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}
const mountain = (id) => worlds[id] ??= raise(id);
const still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() });
// One run by the bot: where it went, what it hit, and its speed by the metre.
function ride(w, seed = 1) {
  const bus = new Bus(), ph = new Physics(w, bus), b = new Autopilot(w, { tricks: false, seed }), run = { crashes: 0, nears: 0, done: false, us: [], speed: new Float32Array(4096) };
  bus.on('crash', () => run.crashes++); bus.on('near', () => run.nears++); bus.on('finish', () => { run.done = true; });
  ph.start();
  for (let t = 0; t < 300 && !run.done; t += DT) { ph.step(b.control(ph.state, DT), DT); const d = Math.max(0, ph.state.d | 0); run.speed[d] = ph.state.speed; run.us[d >> 3] = ph.state.pos[0] - w.plan.at(w.plan.cx, d); }
  return run;
}

test('the trees stand where they were set, and nothing grew in between', async () => {
  for (const id of WOODS) {
    const w = await mountain(id), { plan } = w, D = w.trees.data, set = plan.wood.trees.filter((t) => t.d > 0 && planted(plan, t.d)), big = set.filter((t) => t.v !== KIND.SAPLING);
    assert(big.length > 450, `${id}: ${big.length} trees`);
    let there = 0; // a few are left out in front of the arches, so that those can be read
    for (const t of big) w.treesNear(plan.at(plan.cx, t.d) + t.u, -t.d, 0.6, () => { there++; });
    assert(there >= big.length * 0.9, `${id}: ${there} of ${big.length} stand`);
    let more = 0;
    for (let i = 0; i < w.trees.n; i++) { const d = -D[i * 8 + 2], u = D[i * 8] - plan.at(plan.cx, d); if (D[i * 8 + 5] !== TREE.SAPLING && d > 0 && planted(plan, d) && Math.abs(u) < plan.at(plan.W, d) - 2) { if (!big.some((t) => Math.hypot(t.d - d, t.u - u) < 1)) more++; } }
    assert.equal(more, 0, `${id}: ${more} trees nobody set`);
  }
});

test('a black wood is closer than a blue one, and both close in on the way down', async () => {
  const apart = async (id, from, to) => {
    const { plan } = await mountain(id), all = plan.wood.trees.filter((t) => t.v !== KIND.SAPLING && Math.abs(t.u) < 20), some = all.filter((t) => t.d > from && t.d < to && Math.abs(t.u) < 16);
    const near = some.map((t) => Math.min(...all.filter((o) => o !== t).map((o) => Math.hypot(o.d - t.d, o.u - t.u)))).sort((a, b) => a - b); return near[near.length >> 1];
  };
  const blue = [await apart('elbow-room', 0, 150), await apart('elbow-room', 920, 1150)], black = [await apart('no-elbow-room', 0, 150), await apart('no-elbow-room', 1300, 1600)];
  assert(blue[0] > blue[1] + 1 && black[0] > black[1] + 1, `${blue} ${black}`); assert(blue[1] > black[1] + 1.5); assert(black[1] > 3.6, `${black[1]}`);
});

// Every place and heading a board can be in, a tenth of a second apart, from the bottom up: which of them live on for LIVE seconds, without brakes and with
// four fifths of the turn there is? Of the open snow near the middle, most must be good for that, everywhere, also a fifth faster than the bot rides.
test('there is a way through for every metre, at full speed and without braking', async () => {
  const CX = 0.25, HALF = 26, NX = HALF * 2 / CX + 1, NH = 57, WIDE = 1.05, DH = 2 * WIDE / (NH - 1), STEP = 0.1, LIVE = 25, GRIP = 0.8, BODY = 0.22;
  for (const id of WOODS) for (const faster of [1, 1.2]) {
    const w = await mountain(id), { plan } = w, { at, cx } = plan, D = w.trees.data, K = w.rocks.data, raw = ride(w).speed, sp = raw.map((_, i) => { let s = 0, n = 0; for (let k = -20; k <= 20; k++) if (raw[i + k]) { s += raw[i + k]; n++; } return Math.max(9, n ? s / n : 0) * faster; });
    const ds = [10]; while (ds.at(-1) < plan.marks.gladeEnd) ds.push(ds.at(-1) + sp[ds.at(-1) | 0] * STEP);
    const solid = ds.map((d) => {
      const b = new Uint8Array(NX), c = at(cx, d), L = sp[d | 0] * STEP / 2;
      const mark = (x, z, r) => { const dd = Math.max(0, Math.abs(-z - d) - L); if (dd >= r) return; const q = Math.sqrt(r * r - dd * dd); for (let j = Math.max(0, Math.ceil((x - q - c + HALF) / CX)); j <= Math.min(NX - 1, Math.floor((x + q - c + HALF) / CX)); j++) b[j] = 1; };
      w.treesNear(c, -d, HALF + 6, (i) => { if (D[i * 8 + 5] !== TREE.SAPLING) mark(D[i * 8], D[i * 8 + 2], trunkRadius(D[i * 8 + 3]) + BODY); });
      w.rocksNear(c, -d, HALF + 6, (i) => mark(K[i * 8], K[i * 8 + 2], K[i * 8 + 3] * 0.94 + BODY));
      for (let i = 0; i < w.posts.length; i += 4) mark(w.posts[i], w.posts[i + 2], w.posts[i + 3] + BODY);
      return b;
    });
    let next = new Uint8Array(NX * NH).fill(LIVE), life = new Uint8Array(NX * NH), worst = [1, 0];
    for (let i = ds.length - 2; i >= 0; i--) {
      life.fill(0);
      const v = sp[ds[i] | 0], on = ds[i + 1] - ds[i], drift = at(cx, ds[i + 1]) - at(cx, ds[i]), turn = GRIP * RIDE.turn / (RIDE.turnSpeed + v) * STEP;
      for (let k = 0; k < NH; k++) for (const e of [-1, 0, 1]) {
        const h = -WIDE + k * DH, h1 = Math.max(-WIDE, Math.min(WIDE, h + e * turn)), over = (Math.tan((h + h1) / 2) * on - drift) / CX, b = Math.round((h1 + WIDE) / DH);
        for (let j = 0; j < NX; j++) { if (solid[i][j]) continue; const a = Math.round(j + over), o = j * NH + k; if (a >= 0 && a < NX && !solid[i + 1][a]) life[o] = Math.max(life[o], Math.min(LIVE, next[a * NH + b] + 1)); else life[o] ||= 1; }
      }
      let open = 0, good = 0;
      for (let j = 0; j < NX; j++) if (Math.abs(j * CX - HALF) < 14 && !solid[i][j]) { open++; good += life[j * NH + (NH >> 1)] >= LIVE - 1; }
      if (i < ds.length - LIVE && good / open < worst[0]) worst = [good / open, ds[i]];
      [next, life] = [life, next];
    }
    assert(worst[0] > 0.6, `${id} x${faster}: only ${(worst[0] * 100).toFixed(0)}% of the snow at ${worst[1].toFixed(0)} m leads on`);
  }
});

test('the bot gets down both, by many ways, and hardly ever into a tree', async () => {
  for (const id of WOODS) {
    const w = await mountain(id), runs = Array.from({ length: 8 }, (_, i) => ride(w, i + 1));
    assert(runs.every((r) => r.done)); assert(runs.reduce((n, r) => n + r.crashes, 0) <= 4, `${id}: ${runs.map((r) => r.crashes)}`);
    // Somewhere on the way they are spread over more than ten metres, and not only once.
    const n = Math.min(...runs.map((r) => r.us.length)); let apart = 0;
    for (let i = 10; i < n - 10; i++) { const us = runs.map((r) => r.us[i]).filter(Number.isFinite); if (Math.max(...us) - Math.min(...us) > 10) apart++; }
    assert(apart > n * 0.2, `${id}: ${apart} of ${n}`);
  }
});

test('the easy line keeps clear of the trunks, and other tastes find other ways', async () => {
  for (const id of WOODS) {
    const w = await mountain(id), { plan } = w, easy = wayThrough(plan), other = wayThrough(plan, { seed: 5 }); let differs = 0;
    for (const t of plan.wood.trees) if (t.v !== KIND.SAPLING && t.d > 10 && t.d < easy.to - 10) assert(Math.abs(easy.at(t.d) - t.u) > trunkRadius(t.h) + 0.5, `${id}: ${t.d.toFixed(0)} m`);
    for (let d = 20; d < easy.to; d += 5) differs += Math.abs(easy.at(d) - other.at(d)) > 3;
    assert(differs > 20, `${id}: ${differs}`);
  }
});

test('after a fall you stand close by, facing a gap', async () => {
  for (const id of WOODS) {
    const w = await mountain(id); let bad = 0, n = 0;
    for (let d = 30; d < w.plan.marks.gladeEnd - 40; d += 10, n++) {
      const bus = new Bus(), ph = new Physics(w, bus); let hit = 0; bus.on('crash', () => hit++);
      ph.start(); ph.respawn(d); assert(-ph.p[2] - d < 36, `${id}: moved on from ${d} to ${-ph.p[2]}`);
      for (let t = 0; t < 2.4; t += DT) ph.step(still(), DT);
      bad += hit > 0;
    }
    assert(bad <= n * 0.03, `${id}: ${bad} of ${n} end in a tree with nobody touching anything`);
  }
});

test('the rider sees to less for you here, and as much as ever elsewhere', () => {
  for (const l of LEVELS) { const plan = planCourse(l.seed || 3, l), wood = WOODS.includes(l.id); assert.equal(!!plan.wood, wood, l.id); assert(wood ? plan.help < 0.6 : plan.help === 1, l.id); if (wood) for (const z of plan.zones) assert(ZONES[z.name], z.name); }
});

test('hands off, the board does not find its own way through', async () => {
  for (const id of WOODS) {
    const w = await mountain(id); let falls = 0;
    for (const push of [-0.4, -0.2, 0.2, 0.4]) { // a little to one side at the gate, and then nothing
      const bus = new Bus(), ph = new Physics(w, bus), I = still(); let done = false; bus.on('crash', () => falls++); bus.on('finish', () => { done = true; }); ph.start();
      for (let t = 0; t < 300 && !done; t += DT) { I.steer = ph.state.d < 12 ? push : 0; ph.step(I, DT); }
      assert(done, `${id}: even so they get down`);
    }
    assert(falls >= 8, `${id}: ${falls} falls in four runs`);
  }
});

test('near misses in a row count while the combo lives, braking loses a run without', () => {
  const bus = new Bus(), g = new Goals(bus), R = { mode: 'ground', d: 0, speed: 20, time: 0, score: 0, brake: 0 }, got = []; bus.on('goal', (e) => got.push(e.i));
  g.set([{ kind: 'row', n: 3 }, { kind: 'brakeless' }]); g.start(R);
  const near = (n) => { for (let i = 0; i < n; i++) bus.emit('near', { what: 'tree', dist: 1 }); };
  near(2); bus.emit('bank', { total: 1 }); assert.equal(g.report()[0].at, 2, 'the card remembers the best row'); near(2); assert.deepEqual(got, []); near(1); assert.deepEqual(got, [0]);
  R.brake = 0.2; g.update(R); bus.emit('finish', { time: 60 }); assert.deepEqual(got, [0, 1], 'a touch is not braking');
  g.set([{ kind: 'brakeless' }]); g.start(R); got.length = 0; R.mode = 'air'; R.brake = 1; g.update(R); assert.equal(g.report()[0].lost, false, 'in the air it is not either');
  R.mode = 'ground'; g.update(R); assert.equal(g.report()[0].lost, true); assert.equal(g.report()[0].fault, 'You braked'); g.start(R); bus.emit('crash', { what: 'tree' }); assert.equal(g.report()[0].lost, true, 'and neither does a crash go down as flawless'); g.start(R); R.brake = 1; g.update(R); R.brake = 0; g.update(R); bus.emit('finish', { time: 60 }); assert.deepEqual(got, []);
});
