// Standing still, sitting, kneeling, rolling over, hopping up and going: what rest.js promises.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planCourse, sculpt, MAP_H, D0 } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { REST } from '../js/rest.js';
import { Pose } from '../js/pose.js';
import { Replay } from '../js/replay.js';
import { Autopilot } from '../js/autopilot.js';
import { Chase } from '../js/camera.js';
import { Bus } from '../js/bus.js';
import { DEG, clamp, qrot, rng, smooth } from '../js/math.js';

const NONE = { steer: 0, pitch: 0, jump: false, grab: null, boost: false }, BRAKE = { pitch: -1 };
const between = (x, lo, hi, what) => assert(x >= lo && x <= hi, `${what}: ${x?.toFixed(3)}, wanted ${lo} to ${hi}`);

// An endless even slope, falling away along z and, with `across`, a little to one side as well.
function slope(degrees, { groomed = false, across = 0 } = {}) {
  const t = Math.tan(degrees * DEG), s = Math.tan(across * DEG), heightAt = (x, z) => 1500 + t * z + s * x, row = (v) => new Float32Array(MAP_H).fill(v), none = { n: 0, data: new Float32Array(0) };
  const at = (arr, d) => arr[clamp(Math.round(d - D0), 0, MAP_H - 1)], FAR = 1e6, l = 1 / Math.hypot(t, 1, s);
  return {
    plan: { seed: 1, at, P: row(0).map((_, i) => heightAt(0, -i - D0)), cx: row(0), W: row(900), groom: row(groomed ? 1 : 0), slope: row(t), zones: [{ name: 'Slope', d0: -200, d1: FAR }],
      marks: { mega: FAR, finish: 3700 }, cliffs: [], lips: [], gap: { d0: FAR, d1: FAR, x: 0, u1: 36, edge: () => [0, 0, 0] }, lift: { d0: FAR, d1: FAR } },
    heightAt, terrainAt: heightAt, deckAt: () => -1, lineX: () => 0, normalAt: (x, z, o = []) => { o[0] = -s * l; o[1] = l; o[2] = -t * l; return o; },
    gates: [], kickers: [], posts: new Float32Array(0), rails: [], trees: none, rocks: none, treesNear() {}, rocksNear() {},
  };
}
async function mountain(seed) { // region.js needs a GPU, so a plain valley stands in for the mountains around the run
  const p = planCourse(seed), region = { at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}
function rider(w, { d = 60, speed = 15, yaw = 0, isSwitch = false } = {}) {
  const bus = new Bus(), ph = new Physics(w, bus), R = ph.state, said = [], x = w.lineX(d);
  ph.start(); ph.respawn(d); R.immune = 0; R.isSwitch = isSwitch; ph.legs.set(0); ph.yaw = yaw; ph.p[0] = x; ph.p[1] = w.heightAt(x, -d); ph.p[2] = -d;
  ph.snowNormal(x, -d, yaw, 0.45, ph.N); ph.snowNormal(x, -d, yaw, 0.85, ph.up); ph.planeAxes(yaw, ph.N);
  for (let i = 0; i < 3; i++) ph.v[i] = ph.F[i] * speed;
  ph.publish(0); bus.on('*', (event, data) => said.push({ ...data, event }));
  const go = (secs, input = NONE, fps = 60) => {
    for (let i = 0, n = Math.round(secs * fps); i < n; i++) { const I = typeof input === 'function' ? input(R, i / fps) : input; if (I === null) break; ph.step({ ...NONE, ...I }, 1 / fps); }
    return R;
  };
  return { ph, R, go, bus, heard: (event) => said.filter((e) => e.event === event) };
}
const until = (a, input, ok, limit = 20) => { let took = null; a.go(limit, (R, t) => { if (ok(R)) { took = t; return null; } return input; }); return took ?? (ok(a.R) ? limit : Infinity); };
const side = (R) => Math.atan2(R.vel[0], -R.vel[2]); // radians off straight down, + right

test('hold the brake and you stop, on every slope there is', () => {
  const took = [3, 8, 16, 20, 25, 30, 35, 40, 45].map((a) => {
    for (const groomed of [false, true]) for (const yaw of [-0.9, 0, 0.9]) for (const isSwitch of [false, true]) {
      const r = rider(slope(a, { groomed }), { yaw, isSwitch }), t = until(r, BRAKE, (R) => R.rest); r.go(0.1, BRAKE);
      assert(t < 7, `still moving after ${t} s on ${a} degrees`); assert.deepEqual([r.R.rest, r.R.speed, ...r.R.vel], ['stand', 0, 0, 0, 0]);
    }
    return until(rider(slope(a)), BRAKE, (R) => R.rest);
  });
  between(took[3], 1.6, 2.6, 'seconds from 15 m/s on 20 degrees');
  for (let i = 1; i < took.length; i++) assert(took[i] > took[i - 1], 'the steeper, the longer');
});

test('steep as a wall the brake stops you or it does not, but never leaves you hanging until you are fetched', () => {
  for (const a of [50, 56, 62]) { const r = rider(slope(a), { speed: 4 }), t = until(r, BRAKE, (R) => R.rest); assert(t < 12, `${a} degrees: ${t}`); r.go(30); assert.equal(r.R.speed, 0); assert.equal(r.heard('respawn').length, 0); }
  const b = rider(slope(72), { speed: 4 }); b.go(12, BRAKE); assert.equal(b.R.rest, null); assert(b.R.speed > 2); assert.equal(b.heard('respawn').length, 0);
});

test('a light touch of the brake never stops you, and neither does letting go in time', () => {
  const a = rider(slope(20)); a.go(20, { pitch: -0.35 }); assert.equal(a.R.rest, null); assert(a.R.speed > 3);
  const b = rider(slope(20)); b.go(1, BRAKE); b.go(4); assert.equal(b.R.rest, null); assert(b.R.speed > 8);
});

test('at rest you stay, to the millimetre, for as long as you like', () => {
  for (const fps of [30, 60, 144]) for (const a of [3, 20, 40]) for (const how of ['stand', 'sit', 'kneel']) {
    const { ph, R, go } = rider(slope(a, { across: 6 })); go(0.2); ph.sit(how); go(1, NONE, fps);
    const was = [...R.pos, ...R.q], score = R.score; let worst = 0;
    go(60, () => { [...R.pos, ...R.q].forEach((x, i) => { worst = Math.max(worst, Math.abs(x - was[i])); }); return NONE; }, fps);
    assert(worst < 1e-3, `${how} on ${a} degrees at ${fps} fps moved by ${worst}`); assert.equal(R.rest, how); assert.equal(R.speed, 0); assert.equal(R.score, score);
  }
});

test('nobody comes to fetch you, and the clock runs on', async () => {
  const w = await mountain(1);
  for (const d of [150, 700, 1000, 1500, 2200, 3100]) {
    const a = rider(w, { d, speed: 9 }); until(a, BRAKE, (R) => R.rest); assert.equal(a.R.rest, 'stand', `at ${d}`);
    const { d: at, time } = a.R; a.go(60);
    assert.equal(a.R.d, at); between(a.R.time - time, 59.9, 60.1, 'seconds on the clock'); assert.equal(a.heard('respawn').length + a.heard('crash').length, 0);
  }
});

test('keep holding and you sit down, heels first, or kneel after a right turn', () => {
  const a = rider(slope(20)); until(a, BRAKE, (R) => R.rest); const t = until(a, BRAKE, (R) => R.rest !== 'stand');
  between(t, 0.6, 0.8, 'seconds until you sit'); assert.equal(a.R.rest, 'sit'); a.go(30, BRAKE); assert.equal(a.R.rest, 'sit', 'and no further, however long you hold');
  assert.deepEqual(a.heard('plop').map((e) => [e.how, e.over]), [['sit', false]]);
  const b = rider(slope(20)); b.go(0.8, { steer: 1 }); until(b, BRAKE, (R) => R.rest); b.go(1, BRAKE); assert.equal(b.R.rest, 'kneel');
  const c = rider(slope(20)); until(c, BRAKE, (R) => R.rest); c.go(2); assert.equal(c.R.rest, 'stand', 'hands off you stay on your feet'); c.go(0.1, BRAKE); assert.equal(c.R.rest, 'sit', 'and a tap puts you down');
});

test('brake again and you roll over, and back', () => {
  const a = rider(slope(20)); a.ph.sit('sit'); a.go(1);
  const at = [...a.R.pos], toes = () => qrot(a.R.q, [0, 0, 1])[2];
  assert(toes() < -0.5, 'sitting, the toes point down the hill');
  a.go(0.1, BRAKE); a.go(1.5); assert.equal(a.R.rest, 'kneel'); assert(toes() > 0.2, 'kneeling, up it');
  a.go(0.1, BRAKE); a.go(1.5); assert.equal(a.R.rest, 'sit');
  assert(Math.hypot(a.R.pos[0] - at[0], a.R.pos[2] - at[2]) < 0.1); assert.equal(a.heard('plop').filter((e) => e.over).length, 2);
});

test('any direction gets you going, and soon', () => {
  for (const a of [8, 20, 35]) for (const how of ['stand', 'sit', 'kneel']) for (const input of [{ steer: -1 }, { steer: 1 }, { pitch: 1 }]) for (const isSwitch of [false, true]) {
    const { ph, R, go } = rider(slope(a), { isSwitch }), said = JSON.stringify([a, how, input, isSwitch]); ph.sit(how); go(1);
    const q = [...R.q]; go(0.1, input); assert(R.speed > 0 || R.rest !== how || R.q.some((x, i) => Math.abs(x - q[i]) > 0.01), `${said}: nothing to see after 0.1 s`);
    const t = until({ go, R }, input, (S) => S.speed > 1.5) + 0.1; assert(t < (how === 'stand' ? 0.45 : 0.95), `${said}: ${t.toFixed(2)} s`);
    go(0.6, input); assert.equal(R.mode, 'ground'); if (input.steer) assert(side(R) * input.steer > 0.15, `${said}: went ${side(R)}`); else between(side(R), -0.3, 0.3, said);
    go(3); assert(R.speed > 4 && R.rest === null, `${said}: ${R.speed}`);
  }
});

test('where it is nearly flat you face down the run, not down the nearest dimple', () => {
  const a = rider(slope(1, { across: 4 }), { speed: 6 }); until(a, BRAKE, (R) => R.rest); a.go(2); between(a.R.heading, -0.4, 0.4, 'radians off the way the run goes');
  const b = rider(slope(20, { across: 20 }), { speed: 6 }); until(b, BRAKE, (R) => R.rest); b.go(2); between(Math.abs(b.R.heading), 0.7, 0.9, 'and on a real slope down that');
});

test('a tap on a key is enough to get up and go', () => {
  const a = rider(slope(20)); a.ph.sit('sit'); a.go(1); a.go(0.2, { steer: -1 }); a.go(2); assert.equal(a.R.rest, null); assert(a.R.speed > 3);
});

test('hop up: in the air at once, and you land pointing where you hold', () => {
  for (const a of [8, 20, 35]) for (const how of ['stand', 'sit', 'kneel']) for (const steer of [-1, 0, 1]) {
    const { ph, R, go, heard } = rider(slope(a)), said = `${how} on ${a}, ${steer}`; ph.sit(how); go(1);
    go(0.5, { jump: true }); assert.equal(R.rest, how, 'loading, you are still down'); assert(R.crouch > 0.5);
    go(1 / 60, { steer }); assert.equal(R.mode, 'air', said);
    const land = until({ go, R }, { steer }, (S) => S.mode !== 'air'); between(land, 0.4, 1.3, `${said}: seconds in the air`);
    assert.equal(R.mode, 'ground', said); assert.equal(heard('crash').length, 0); assert(heard('land')[0].quality !== 'sketchy', said);
    if (steer) assert(R.heading * steer > 0.4, `${said}: landed pointing ${R.heading}`); else between(R.heading, -0.25, 0.25, said);
    go(1.5, { steer: steer * 0.3 }); assert(R.speed > 3 && R.rest === null, `${said}: ${R.speed}`);
  }
});

test('Boost does not burn while you sit, and gets you going', () => {
  for (const hold of [{ pitch: -1 }, { jump: true }]) {
    const a = rider(slope(20)); a.ph.sit('sit'); a.go(1); a.R.boost = 1;
    a.go(2, { ...hold, boost: true }); assert(a.R.rest); assert.equal(a.R.boost, 1); assert.equal(a.heard('boostStart').length, 0);
  }
  const b = rider(slope(20)); b.go(0.5, { boost: true }); b.ph.sit('sit'); b.go(0.5); assert.equal(b.heard('boostEnd').length, 1); assert(!b.R.boosting); b.R.boost = 1;
  b.go(1.5, { boost: true }); assert.equal(b.R.rest, null); assert(b.R.boosting); assert.equal(b.heard('boostStart').length, 2);
  const c = rider(slope(20)); c.ph.sit('sit'); c.go(1); c.R.boost = 0; c.go(1, { boost: true }); assert.equal(c.R.rest, 'sit', 'with nothing in it, it does nothing');
});

test('a combo runs out while you sit, and is banked once', () => {
  const a = rider(slope(20)); a.go(1); a.ph.tricks.score('test', 100, 0); const { score } = a.R;
  a.ph.sit('sit'); a.go(30); assert.equal(a.R.combo.points, 0); assert.equal(a.heard('bank').length, 1); assert.equal(a.R.score, score + 100);
});

test('sit() and go() for whoever sets a scene', async () => {
  const w = await mountain(2);
  for (const how of ['stand', 'sit', 'kneel']) for (const way of [-1, 0, 1]) {
    const a = rider(w, { d: 1500 }); a.go(0.5); a.ph.sit(how); assert.equal(a.R.rest, how); assert.equal(a.R.speed, 0); between(Math.abs(a.R.pos[1] - w.heightAt(a.R.pos[0], a.R.pos[2])), 0, 0.2, 'metres off the snow');
    a.go(1); a.ph.go(way); a.go(1.2); assert.equal(a.R.rest, null); assert(a.R.speed > 2);
  }
  const b = rider(slope(20), { speed: 24 }); b.go(0.4, { jump: true }); b.go(0.2); assert.equal(b.R.mode, 'air'); b.ph.sit('sit'); b.go(1); assert.deepEqual([b.R.mode, b.R.rest], ['ground', 'sit'], 'out of the air as well');
  const c = rider(slope(20)); c.ph.go(1); c.go(0.5); assert.equal(c.R.mode, 'ground', 'going when you are going already does nothing');
});

test('starting again or being put back leaves nothing behind', () => {
  const a = rider(slope(20)); a.ph.sit('sit'); a.go(1); a.ph.respawn(100); assert.equal(a.R.rest, null); a.go(3); assert(a.R.speed > 4);
  a.ph.sit('kneel'); a.ph.reset(); assert.equal(a.R.rest, null);
});

test('a shove sends you skidding, and then you settle again', () => {
  const a = rider(slope(20)); a.ph.sit('sit'); a.go(1); a.ph.obstacles = ((was) => { let once = true; return (h) => { if (once) { once = false; a.ph.v[0] = 4; a.ph.v[2] = -3; } return was.call(a.ph, h); }; })(a.ph.obstacles);
  a.go(0.1); assert.equal(a.R.rest, null); assert(a.R.speed > 2); a.go(6); assert.equal(a.R.rest, 'sit'); assert.equal(a.R.speed, 0); assert.equal(a.heard('crash').length, 0);
});

test('somebody riding into you slowly pushes you over, fast knocks you down, and passing close earns nothing', () => {
  const meet = (speed, aside = 0) => {
    const w = slope(20), m = { kind: 'rider', x: 0, y: 0, z: 0, r: 0.4, tall: 1.8, vx: speed, vz: 0, throws: 6 }; w.movers = [m];
    const a = rider(w); m.x = -99; a.go(0.5); a.ph.sit('sit'); a.go(1); const { score } = a.R, at = [...a.R.pos], [x, , z] = at;
    m.x = x - 4; m.z = z - aside; m.y = w.heightAt(m.x, m.z);
    a.go(8 / speed, () => { m.x += speed / 60; return NONE; }); a.go(6);
    return { ...a, moved: Math.hypot(a.R.pos[0] - at[0], a.R.pos[2] - at[2]), earned: a.R.score - score };
  };
  const slow = meet(2); assert.equal(slow.heard('crash').length, 0); between(slow.moved, 0.2, 8, 'metres pushed'); assert.equal(slow.R.rest, 'sit', 'and there you sit again');
  const fast = meet(9); assert.equal(fast.heard('crash').length, 1);
  const past = meet(9, 1.4); assert.equal(past.moved, 0); assert.equal(past.earned, 0); assert.equal(past.heard('near').length, 0);
});

test('the camera strolls round to whoever sits, stays while they roll over, and is back behind them before they are off', () => {
  const film = (a, chase) => (secs, input) => { let fast = 0, was = chase.round; a.go(secs, () => { chase.update(a.R, 1 / 60); fast = Math.max(fast, Math.abs(chase.round - was) * 60); was = chase.round; return input; }); return fast; };
  const set = () => { const w = slope(20), a = rider(w), c = new Chase(a.bus); c.setWorld(w); a.ph.sit('sit'); a.ph.state.restT = 0; return { a, c, go: film(a, c) }; };
  const { c, go } = set(); go(2.4); assert.equal(c.round, 0); assert(go(9) < 0.4, 'slowly'); assert(Math.abs(c.round) > 0.9);
  assert(go(0.1, BRAKE) < 0.4); assert(go(2) < 0.4, 'no hurry when they only roll over'); assert(Math.abs(c.round) > 0.9);
  go(0.5, { steer: 1 }); assert(Math.abs(c.round) < 0.25, `still ${c.round} round when they set off`); go(1); assert(Math.abs(c.round) < 0.01);
  const still = set(); still.c.calm = true; still.go(12); assert.equal(still.c.round, 0, 'and not for people who want no motion');
});

test('while you ride the camera tilts as quickly as the snow does', () => {
  const w = slope(8), a = rider(w, { speed: 14 }), c = new Chase(a.bus); c.setWorld(w); a.go(2, () => { c.update(a.R, 1 / 60); return NONE; });
  const flat = c.pitch, steep = slope(28); a.go(0.6, () => { c.world = steep; c.update({ ...a.R, mode: 'ground', pos: [a.R.pos[0], steep.heightAt(a.R.pos[0], a.R.pos[2]), a.R.pos[2]] }, 1 / 60); return NONE; });
  let end = c.pitch; for (let i = 0; i < 600; i++) c.update({ ...a.R, mode: 'ground', pos: [a.R.pos[0], steep.heightAt(a.R.pos[0], a.R.pos[2]), a.R.pos[2]] }, 1 / 60);
  assert(Math.abs(c.pitch - flat) > 0.1); assert(Math.abs(end - c.pitch) < 0.2 * Math.abs(c.pitch - flat), `after 0.6 s ${end}, on the way from ${flat} to ${c.pitch}`);
});

test('whatever anybody does to the keys, it all stays a number', () => {
  const r = rng(5), a = rider(slope(25)); let I = NONE, rested = 0;
  a.go(400, (R, t) => {
    assert([...R.pos, ...R.q, ...R.vel, R.restT, R.crouch].every(Number.isFinite), `at ${t}`); if (R.rest) rested++;
    if (r() < 0.02) I = { steer: r.pick([-1, 0, 0, 1]), pitch: r.pick([-1, -1, -1, 0, 1]), jump: r() < 0.3, grab: r() < 0.1 ? 'indy' : null, boost: r() < 0.2 };
    return I;
  });
  assert(rested > 100);
  const b = rider(slope(20)); b.ph.sit('sit'); b.ph.go(NaN); b.go(2); assert(b.R.pos.every(Number.isFinite));
});

test('the bot brakes, but never comes to rest', async () => {
  const w = await mountain(5), a = rider(w, { d: 5, speed: 0 }), bot = new Autopilot(w, { seed: 3 }); let rested = false;
  a.go(240, (R) => { rested ||= !!R.rest; return R.mode === 'finish' ? null : bot.control(R, 1 / 60); });
  assert.equal(a.R.mode, 'finish'); assert(!rested);
});

test('a replay that starts on your backside shows you there', () => {
  const a = rider(slope(20)), rep = new Replay(a.bus), seen = []; a.ph.sit('sit'); rep.reset(); rep.record = 0.3;
  a.go(4, (R, t) => { rep.update(R, 1 / 60); return { jump: t > 1.4 && t < 1.9 }; });
  assert(rep.best, 'nothing kept'); let R = rep.rewind(); do { R = rep.R; seen.push(R.rest); } while (rep.play(1 / 60));
  assert.equal(seen[0], 'sit'); assert.equal(seen.at(-1), null); assert.equal(seen.filter((x, k) => k && x !== seen[k - 1]).length, 1);
});

test('no class has two methods of the same name: the second would silently take the place of the first', () => {
  for (const file of ['hud', 'rest', 'physics', 'pose', 'camera', 'trails', 'particles', 'audio']) {
    let name = '', seen = new Set();
    for (const line of readFileSync(new URL(`../js/${file}.js`, import.meta.url), 'utf8').split('\n')) {
      const c = /^(?:export )?class (\w+)/.exec(line), m = /^  (?:async )?((?:static |get |set )?\w+)\(.*\{/.exec(line);
      if (c) { name = c[1]; seen = new Set(); } else if (/^}/.test(line)) name = '';
      else if (name && m && !/^(if|for|while|switch|catch)$/.test(m[1])) { assert(!seen.has(m[1]), `${file}.js: ${name}.${m[1]} is there twice`); seen.add(m[1]); }
    }
  }
});

// --- The body --------------------------------------------------------------------------------------
// Where the joints are in the world, and how far they are off the snow.
function body(degrees, how, isSwitch = false) {
  const w = slope(degrees), a = rider(w, { isSwitch }), pose = new Pose(), { R } = a; a.ph.sit(how); pose.reset();
  const run = (secs, input = NONE, look) => a.go(secs, (S, t) => { pose.solve(R, 1 / 60, w); look?.(t); return input; });
  const at = (p) => { const q = qrot(pose.root, p); return q.map((v, i) => v + R.pos[i]); }, off = (p) => (p[1] - w.heightAt(p[0], p[2])) * Math.cos(degrees * DEG);
  return { ...a, pose, run, off, knees: () => pose.legs.map((l) => off(at(l.E))) };
}

test('hips and knees are on the snow, not in it and not over it', () => {
  for (const a of [5, 16, 25, 35, 45]) for (const sw of [false, true]) {
    const s = body(a, 'sit', sw); s.run(4); between(s.off(s.pose.points.hips), 0.07, 0.16, `hips off the snow sitting on ${a}`);
    for (const k of s.knees()) assert(k > 0.25, 'knees up'); for (const h of ['handL', 'handR', 'head']) assert(s.off(s.pose.points[h]) > 0.02, `${h} in the snow`);
    const k = body(a, 'kneel', sw); k.run(4); for (const y of k.knees()) between(y, 0.03, 0.17, `knees off the snow kneeling on ${a}`); between(k.off(k.pose.points.hips), 0.38, 0.55, 'hips over the heels');
    const u = body(a, 'stand', sw); u.run(4); assert(u.off(u.pose.points.hips) > 0.6, 'standing'); for (const f of ['footL', 'footR']) between(u.off(u.pose.points[f]), 0.08, 0.2, 'ankles over the snow');
  }
});

test('getting down, over and up is a movement: nothing jumps, nothing sinks', () => {
  for (const a of [8, 25, 38]) {
    const s = body(a, 'stand'); s.run(2);
    let was = null, fastest = 0, lowest = 9;
    const look = () => {
      const { points } = s.pose, now = [points.hips, points.head, points.chest].map((p) => [...p]);
      if (was) now.forEach((p, i) => { fastest = Math.max(fastest, Math.hypot(...p.map((v, j) => v - was[i][j])) * 60); });
      was = now; lowest = Math.min(lowest, s.off(points.hips), s.off(points.head));
    };
    s.run(0.1, BRAKE, look); s.run(1.5, NONE, look); s.run(0.1, BRAKE, look); s.run(1.6, NONE, look); s.run(0.1, BRAKE, look); s.run(1.6, NONE, look); s.run(0.5, { pitch: 1 }, look);
    assert(fastest < 9, `something moves at ${fastest.toFixed(1)} m/s on ${a}`); assert(lowest > 0.04, `something ${lowest.toFixed(2)} m over the snow on ${a}`);
  }
});

test('whoever waits is alive: they breathe, look round and do things, and none of it is much', () => {
  const s = body(20, 'sit'); s.run(5); const hips = [...s.pose.points.hips]; let far = 0, up = 0, turn = 0; const first = [...s.pose.points.head];
  s.run(60, NONE, () => { const { points } = s.pose; far = Math.max(far, Math.hypot(...points.hips.map((v, i) => v - hips[i]))); up = Math.max(up, points.handL[1] - points.head[1]); turn = Math.max(turn, Math.hypot(...points.head.map((v, i) => v - first[i]))); });
  assert(far < 0.05, `the hips wander ${far.toFixed(3)} m`); assert(up > 0.1, 'never a stretch'); assert(turn > 0.02, 'the head never moves');
});
