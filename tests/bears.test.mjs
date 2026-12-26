// Bears: where they stand, what they do about you, and that they leave the riding alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt, D0 } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { LEVELS, levelOf } from '../js/levels.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bears, inSight, lanesOf, placeBears } from '../js/bears.js';
import { BearPose, POSES } from '../js/bearpose.js';
import { Bus } from '../js/bus.js';
import { Chase } from '../js/camera.js';
import { clamp } from '../js/math.js';

const H = 1 / 60, FREE = [1, 2, 3, 8, 13, 100];
async function mountain(seed, level) {
  const plan = planCourse(seed, level), { at } = plan;
  const region = { at: (x, z) => at(plan.P, clamp(-z, D0, 3950)) + Math.max(0, Math.abs(x - at(plan.cx, -z)) - at(plan.W, -z)) * 0.5 };
  return buildWorld(plan, await sculpt(plan, region, async () => {}), region);
}
const kept = new Map(), world = async (id, seed) => { const k = id + seed; if (!kept.has(k)) kept.set(k, await mountain(seed, levelOf(id))); const w = kept.get(k); w.movers.length = 0; return w; };
const ALL = LEVELS.filter((l) => l.bears).flatMap((l) => (l.seed ? [l.seed] : FREE).map((seed) => [l.id, seed]));

// A game with nothing in it but the hill, one rider and the bears.
async function game(id, seed, bot = 1) {
  const w = await world(id, seed), bus = new Bus(), ride = new Physics(w, bus), bears = new Bears({ body: false }), log = [], g = { ride, bus, bears, log, w, R: ride.state };
  bears.setWorld(w, levelOf(id)); ride.start(); g.pilot = new Autopilot(w, { seed: bot });
  bus.on('*', (name, e) => { if (name === 'bear' && e.what !== 'paw') log.push(e.what); else if (['crash', 'near', 'trick'].includes(name)) log.push(`${name} ${e.what || e.name}`); });
  return g;
}
// A rider who goes where we say: way(t) gives [x, z, speed, metres off the snow].
function lead(g, seconds, way) {
  const { R, w } = g; let was = null; R.idle = 0; // somebody rides
  for (let t = 0; t < seconds; t += H) {
    const [x, z, v = 0, up = 0] = way(t, R);
    R.vel[0] = was ? (x - was[0]) / H : 0; R.vel[1] = 0; R.vel[2] = v ? -v : 0; was = [x, z];
    R.pos[0] = x; R.pos[1] = w.heightAt(x, z) + up; R.pos[2] = z; R.d = -z; R.speed = Math.hypot(R.vel[0], R.vel[2]); R.mode = up > 0 ? 'air' : 'ground';
    g.bears.step(H, R, g);
  }
}
// Physics that only notes down who was knocked over, for a rider who is led by the hand.
const soft = (g) => { g.down = 0; g.ride.crash = (what) => { g.down++; g.log.push('crash ' + what); g.R.mode = 'crash'; }; };
const one = (g, temper) => g.bears.list.find((b) => b.temper === temper);

test('every level that promises bears has them, near the line, in the open, and never where somebody lands', async () => {
  for (const [id, seed] of ALL) {
    const w = await world(id, seed), level = levelOf(id), list = placeBears(w, level.bears), { inLane } = lanesOf(w), where = `${id} ${seed}`;
    assert.equal(list.length, level.bears, `${where}: ${list.length} bears`);
    for (const b of list) {
      const off = Math.abs(b.x - w.lineX(b.d));
      assert.ok(off >= 4.9 && off <= 14, `${where}: ${off.toFixed(1)} m off the line at ${b.d | 0}`);
      assert.ok(inSight(w, b.x, b.z) >= 3, `${where}: hard to see at ${b.d | 0}`);
      assert.ok(!inLane(b.x, b.d), `${where}: in the way at ${b.d | 0}`);
      for (const k of w.kickers) assert.ok(Math.abs(b.x - k.x) > k.w / 2 + 3 || b.d < -k.z - k.len - 40 || b.d > -k.z + 90, `${where}: on a jump at ${b.d | 0}`);
      w.treesNear(b.x, b.z, 1, () => assert.fail(`${where}: inside a tree`));
    }
    const ds = list.map((b) => b.d), end = w.plan.marks.finish;
    assert.ok(ds[0] < 80 + (end - 80) * 0.32, `${where}: the first one only at ${ds[0] | 0}`);
    assert.ok(ds.at(-1) - ds[0] > end * 0.3, `${where}: all in one place`);
    assert.ok(list.some((b) => b.temper === 'roar') && list.some((b) => b.temper === 'chase'), `${where}: nobody roars or nobody runs`);
  }
});

test('the same mountain has the same bears doing the same things', async () => {
  const run = async () => { const g = await game('free', 3); for (let i = 0; i < 60 * 25; i++) { g.ride.step(g.pilot.control(g.R, H), H); g.bears.step(H, g.R, g); } return JSON.stringify([g.log, g.bears.list.map((b) => [b.x, b.z, b.yaw, b.act]), g.R.pos]); };
  assert.equal(await run(), await run());
});

test('nobody rides past without meeting one, and next to nobody is knocked over', async () => {
  let runs = 0, hits = 0; const close = [];
  for (const [id, seed] of ALL.slice(0, 6)) for (const bot of [1, 2]) {
    const g = await game(id, seed, bot); let best = 1e9, t = 0;
    for (; t < 300 && g.R.mode !== 'finish'; t += H) {
      g.ride.step(g.pilot.control(g.R, H), H); g.bears.step(H, g.R, g);
      for (const b of g.bears.list) if (b.live && !b.cub) best = Math.min(best, b.dist);
    }
    assert.equal(g.R.mode, 'finish', `${id} ${seed}: never got down`);
    runs++; hits += g.log.filter((x) => x === 'crash bear').length; close.push(best);
    assert.ok(best < 9, `${id} ${seed}: no closer than ${best.toFixed(1)} m to any bear`);
    assert.ok(g.log.includes('roar'), `${id} ${seed}: nobody roared`);
  }
  assert.ok(hits <= 2, `${hits} knocked over in ${runs} runs`);
});

test('a chase is close, never catches a rider who keeps going, and ends by itself', async () => {
  for (const v of [13, 20, 27]) {
    const g = await game('free', 1); soft(g); const b = one(g, 'chase'), z0 = b.z + 70, x = (z) => g.w.lineX(-z); let near = 1e9, ran = 0;
    lead(g, 14, (t) => { const z = z0 - v * t; if (b.act === 'chase') { ran += H; near = Math.min(near, b.dist); } return [x(z), z, v]; });
    assert.ok(g.log.includes('chase'), `${v} m/s: it never set off`);
    assert.ok(near < 7, `${v} m/s: only within ${near.toFixed(1)} m`);
    assert.ok(ran > 2 && ran < 12, `${v} m/s: ran for ${ran.toFixed(1)} s`);
    assert.equal(g.down, 0, `${v} m/s: caught somebody who was riding`);
    assert.ok(g.log.includes('trick Outran a bear') && g.log.includes('away'), `${v} m/s: no reward: ${g.log}`);
  }
});

test('brake with a bear behind you and it has you, once', async () => {
  const g = await game('free', 1); soft(g); const b = one(g, 'chase'); let z = b.z + 70, v = 14;
  lead(g, 16, (t) => { if (g.down) v = 0; else if (t > 7) v = Math.max(0, v - 7 * H); z -= v * H; return [g.w.lineX(-z), z, v]; });
  assert.equal(g.down, 1, String(g.log)); assert.ok(g.log.includes('caught'));
});

test('jumping clean over one is a trick of its own, falling short is not', async () => {
  for (const [high, want] of [[4.5, 1], [0.9, 0]]) {
    const g = await game('free', 1); soft(g); const b = one(g, 'roar'), z0 = b.z + 25;
    lead(g, 5, (t) => { const z = z0 - 14 * t, u = Math.abs(z - b.z) / 9; return [b.x, z, 14, u < 1 ? high * (1 - u * u) : 0]; });
    assert.equal(g.log.filter((x) => x === 'trick Bear hop').length, want, `${high} m up: ${g.log}`);
  }
});

test('sit down near one and it comes to see, warns you, and only then shoves', async () => {
  const g = await game('free', 1); soft(g); const b = one(g, 'roar'), x = b.x + 5, z = b.z + 3; g.R.rest = 'sit'; let shoved = 0, warned = 0;
  lead(g, 40, (t) => { if (g.down && !shoved) shoved = t; if (g.log.includes('growl') && !warned) warned = t; if (shoved) g.R.rest = null; return [x, z]; });
  assert.ok(g.log.includes('sniff'), 'it never came'); assert.ok(shoved > 10, `shoved after ${shoved.toFixed(1)} s`); assert.ok(shoved - warned > 1.5, 'no warning');
});

test('it sniffs at you where the camera sees its face, and not where the camera flies when you get up', async () => {
  const g = await game('free', 1); soft(g); const b = one(g, 'roar'); g.R.rest = 'sit';
  for (const [dx, dz] of [[5, -9], [-5, -9], [0, -8]]) for (const round of [-1.1, 0, 1.1]) { // it comes from up the hill, where the camera is
    g.bears.reset(); b.act = 'stand'; const x = b.x + dx, z = b.z + dz; g.cam = { pos: [x - 5 * Math.sin(round), 0, z + 5 * Math.cos(round)] }; let at = null;
    lead(g, 40, () => { g.R.n[0] = g.R.n[2] = 0; if (b.act === 'sniffing' && at === null) at = Math.atan2(b.x - x, z - b.z); return [x, z]; });
    assert.ok(at !== null && Math.abs(at) < 1.6 && Math.abs(at - round) < 1.6, `stood ${(at * 57.3).toFixed(0)} degrees round, the camera looked ${(round * 57.3).toFixed(0)}`);
  }
});

test('somebody who keeps well off the usual line is met as well', async () => {
  const g = await game('elbow-room', 52); soft(g); const b = one(g, 'roar'), side = -b.spot.side, x = g.w.lineX(b.spot.d) + side * 22; let near = 1e9;
  lead(g, 14, (t) => { const z = b.spot.z + 130 - 14 * t; near = Math.min(near, b.dist ?? 1e9); return [x, z, 14]; });
  assert.ok(g.log.includes('roar'), String(g.log)); assert.ok(near > 2 && near < 14, `${near.toFixed(1)} m`); assert.equal(g.down, 0);
});

test('whoever is caught or shoved is told so before they fall, whoever runs into one is not', async () => {
  const g = await game('free', 1), b = one(g, 'roar'), by = []; g.bus.on('bear', (e) => { if (e.what === 'caught') by.push(e.by); }); soft(g); g.bears.game = g; g.bears.step(H, g.R, g);
  b.dist = 2; g.bears.bus = g.bus; g.bears.physics = g.ride; g.bears.shove(b, g.R); b.act = 'stand'; b.met = 'caught'; b.by = g.ride; g.bears.touched(b, g.R); assert.deepEqual(by, ['shove', undefined]);
});

test('a cub never hurts anybody', async () => {
  for (const [id, seed] of ALL) {
    const g = await game(id, seed), cubs = g.bears.list.filter((b) => b.cub); if (!cubs.length) continue;
    for (const c of cubs) assert.equal(c.throws, Infinity);
    return;
  }
  assert.fail('no cubs anywhere');
});

test('no bear ends up inside a tree or a rock, whatever it is doing', async () => {
  const g = await game('old-growth', 23); let worst = 0;
  for (let i = 0; i < 60 * 95 && g.R.mode !== 'finish'; i++) {
    g.ride.step(g.pilot.control(g.R, H), H); g.bears.step(H, g.R, g);
    if (i % 4 === 0) for (const b of g.bears.list) if (b.live && b.act !== 'scratch') { assert.ok(Number.isFinite(b.x + b.z + b.yaw + b.pose.m[7]), b.act); g.w.treesNear(b.x, b.z, 0.35, (k) => { if (g.w.trees.data[k * 8 + 5] !== 3) worst++; }); }
  }
  assert.equal(worst, 0);
});

test('planted paws stay planted, in every gait', () => {
  const ground = (x, z) => z * 0.35 + 0.2 * Math.sin(x);
  for (const speed of [1.2, 4, 9, 16]) {
    const p = new BearPose({ size: 1.1 }), A = { x: 0, z: 0, yaw: 0, speed, turn: 0, pose: 'stand', freq: 1, look: [0, 0, 0], shake: 0, scrape: 0, rub: 0 }; let falls = 0;
    for (let t = 0; t < 4; t += H) {
      const was = p.feet.map((f) => [f.x, f.z, f.down]); A.z -= speed * H; p.solve(A, H, ground); falls += p.fell.filter(Boolean).length;
      if (t > 0.1) p.feet.forEach((f, i) => { if (f.down && was[i][2]) assert.ok(Math.hypot(f.x - was[i][0], f.z - was[i][1]) < 1e-6, `slid at ${speed} m/s`); });
    }
    assert.ok(falls > 6, `${falls} footfalls at ${speed} m/s`);
  }
  for (const pose of Object.keys(POSES)) { const p = new BearPose({ size: 1 }), A = { x: 0, z: 0, yaw: 1, speed: 0, turn: 0, pose, freq: 1, look: [0.5, 0, 1], shake: 1, scrape: 1, rub: 1 }; for (let i = 0; i < 200; i++) p.solve(A, H, ground); assert.ok(p.m.every(Number.isFinite), pose); }
});

test('the bot sees a mover coming across and goes round it', async () => {
  const w = await world('free', 2), clear = 700, tries = [];
  for (const vx of [0, 2.5, -2.5]) {
    const ride = new Physics(w, new Bus()), pilot = new Autopilot(w, { seed: 1 }), R = ride.state, m = { kind: 'bear', x: w.lineX(clear), z: -clear, y: w.heightAt(w.lineX(clear), -clear), r: 0.8, tall: 2, vx: 0, vz: 0, throws: 5.5, near: 3 };
    w.movers.length = 0; ride.start(); ride.respawn(clear - 90); w.movers.push(m); let near = 1e9;
    for (let t = 0; t < 14 && R.d < clear + 15 && R.mode !== 'crash'; t += H) {
      if (R.d < clear - 60) { m.x = w.lineX(clear) - vx * 2.4; m.vx = 0; } else { m.vx = vx; m.x += vx * H; }
      ride.step(pilot.control(R, H), H); near = Math.min(near, Math.hypot(R.pos[0] - m.x, R.pos[2] - m.z));
    }
    tries.push(near); assert.notEqual(R.crash.what === 'bear' && R.mode === 'crash', true, `vx ${vx}: rode into it`);
  }
  w.movers.length = 0; assert.ok(Math.min(...tries) > 0.8, tries.map((x) => x.toFixed(1)).join(' '));
});

test('a bear that one of the others ran into growls over there: only the player who did it hears that they were caught', async () => {
  const [id, seed] = ALL[0];
  for (const [mine, said] of [[true, 'caught'], [false, 'growl']]) {
    const g = await game(id, seed), b = g.bears.list.find((o) => !o.cub); g.R.pos[0] = b.x; g.R.pos[2] = b.z + 60; g.R.vel.fill(0);
    g.bears.step(H, g.R, g); b.hit(mine ? g.ride : new Physics(g.w, new Bus()), 12, true); g.bears.step(H, g.R, g);
    assert.equal(b.act, 'caught'); assert.deepEqual(g.log.filter((s) => ['caught', 'growl'].includes(s)), [said]);
  }
});
// Where something is in the picture: -1..1 from the left edge to the right one, or null if it is behind the lens.
const across = (cam, aspect, x, y, z) => {
  const [a, b, c] = cam.dir, [u, v, w] = cam.up, dx = x - cam.pos[0], dy = y - cam.pos[1], dz = z - cam.pos[2], deep = dx * a + dy * b + dz * c;
  return deep < 1 ? null : (dx * (b * w - c * v) + dy * (c * u - a * w) + dz * (a * v - b * u)) / deep / Math.tan(cam.fov / 2) / aspect;
};
test('whoever is chased sees the bear, on an upright phone too, and never loses sight of themselves', async () => {
  for (const [aspect, least] of [[390 / 844, 0.6], [16 / 9, 0.75]]) for (const [id, seed] of [['old-growth', 23], ['free', 1], ['free', 3]]) {
    const g = await game(id, seed), cam = g.chase = new Chase(g.bus), b = one(g, 'chase'); cam.aspect = aspect; cam.setWorld(g.w); let ran = 0, seen = 0, edge = 0;
    for (let t = 0; t < 300 && g.R.mode !== 'finish' && !(ran && b.act !== 'chase'); t += H) {
      g.ride.step(g.pilot.control(g.R, H), H); g.bears.step(H, g.R, g); const c = cam.update(g.R, H); if (b.act !== 'chase') continue;
      const at = across(c, aspect, b.x, b.y + 0.7, b.z), me = across(c, aspect, g.R.pos[0], g.R.pos[1] + 0.9, g.R.pos[2]); ran += H; if (at !== null && Math.abs(at) < 1) seen += H; edge = Math.max(edge, Math.abs(me));
    }
    assert.ok(seen > ran * least, `${id} ${seed} at ${aspect.toFixed(2)}: in the picture for ${seen.toFixed(1)} of ${ran.toFixed(1)} s`);
    assert.ok(edge < 0.85, `${id} ${seed} at ${aspect.toFixed(2)}: the rider at ${edge.toFixed(2)} of the way to the edge`);
  }
});
test('with friends about, a bear goes after the nearest, stays with them, and nobody else is caught or paid for it', async () => {
  const [id, seed] = ALL[0], g = await game(id, seed), b = g.bears.list.find((o) => !o.cub), ph = new Physics(g.w, new Bus()), Q = ph.state; g.together = { out: [Q] }; g.log.length = 0;
  g.ride.respawn(20); ph.start(); ph.respawn(Math.max(5, -b.z - 70)); const pilot = new Autopilot(g.w, { seed: 2 }), acts = new Set(); let mine = 0;
  for (let i = 0; i < 60 * 14; i++) { ph.step(pilot.control(Q, H), H); g.bears.step(H, g.R, g); acts.add(b.act); if (b.after === g.R && Math.hypot(Q.pos[0] - b.x, Q.pos[2] - b.z) < 50) mine++; }
  assert(acts.has('notice') || acts.has('curious'), `it never looked up: ${[...acts]}`); assert.equal(mine, 0, 'it minded somebody far up the hill'); assert(!g.log.some((s) => /caught|leap|trick|crash/.test(s)), g.log.join());
  g.together.out = []; g.bears.step(H, g.R, g); assert.equal(b.after, g.R, 'and when they have gone it is ours again');
});
