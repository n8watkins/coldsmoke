// How the ride feels, in numbers. Mostly on an endless even slope, where nothing gets in the way of measuring it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt, MAP_H, D0 } from '../js/course.js';
import { buildWorld, trunkRadius, TREE } from '../js/world.js';
import { Physics, RIDE } from '../js/physics.js';
import { Bus } from '../js/bus.js';
import { DEG, TAU, clamp, smooth, qrot, rng } from '../js/math.js';

// --- Bench ---------------------------------------------------------------------------------------
const REST = { steer: 0, pitch: 0, jump: false, grab: null, boost: false };
const FAR = 1e6;

// An endless even slope. trees: [x, d, height, variant]. rocks: [x, d, radius]. rails: [x, d, length].
function slope(degrees, { groomed = false, finish = 3700, trees = [], rocks = [], rails = [] } = {}) {
  const t = Math.tan(degrees * DEG), heightAt = (x, z) => 1500 + t * z;
  const row = (v) => new Float32Array(MAP_H).fill(v);
  const at = (arr, d) => { const f = clamp(d - D0, 0, MAP_H - 1.001), i = f | 0; return arr[i] + (arr[i + 1] - arr[i]) * (f - i); };
  const set = (rows) => ({ n: rows.length, data: new Float32Array(rows.flat()) });
  const near = ({ n, data }) => (x, z, r, cb) => {
    for (let i = 0; i < n; i++) {
      const q = (data[i * 8] - x) ** 2 + (data[i * 8 + 2] - z) ** 2;
      if (q < r * r) cb(i, q);
    }
  };
  const forest = set(trees.map(([x, d, tall = 15, variant = 0]) => [x, heightAt(x, -d), -d, tall, 0, variant, 0, 0]));
  const stones = set(rocks.map(([x, d, r]) => [x, heightAt(x, -d) + r * 0.2, -d, r, 0, 0, 0.8, 0]));
  const rail = ([x, d, len]) => {
    const pts = Array.from({ length: len + 1 }, (_, i) => [x, heightAt(x, -d - i) + 0.5, -d - i]);
    return { kind: 'rail', len, width: 0.12, pts: new Float32Array(pts.flat()) };
  };
  return {
    plan: {
      seed: 1, at, P: row(0).map((_, i) => heightAt(0, -i - D0)), cx: row(0), W: row(900), groom: row(groomed ? 1 : 0), slope: row(t),
      zones: [{ name: 'Slope', d0: -200, d1: FAR }], marks: { mega: FAR, finish },
      gap: { d0: FAR, d1: FAR, x: 0, u1: 36, edge: () => [0, 0, 0] }, lift: { d0: FAR, d1: FAR },
    },
    heightAt, terrainAt: heightAt, deckAt: () => -1, lineX: () => 0,
    normalAt: (x, z, o = []) => { const l = 1 / Math.hypot(t, 1); o[0] = 0; o[1] = l; o[2] = -t * l; return o; },
    kickers: [], posts: new Float32Array(0), rails: rails.map(rail),
    trees: forest, rocks: stones, treesNear: near(forest), rocksNear: near(stones),
  };
}

// The real thing. region.js needs a GPU, so a plain valley stands in for the mountains around the run.
async function mountain(seed) {
  const p = planCourse(seed);
  const region = {
    at(x, z) {
      const d = -z, u = Math.abs(x - p.at(p.cx, d));
      return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d));
    },
  };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}

// A rider already on the snow and moving. go() plays inputs for so many seconds, or until the input function returns
// null. heard() lists what the ride has said.
function rider(w, { d = 20, x = w.lineX(d), yaw = 0, speed = 20 } = {}) {
  const bus = new Bus(), ph = new Physics(w, bus), R = ph.state, said = [];
  ph.start(); ph.respawn(d);
  R.immune = 0; ph.legs.set(0); ph.yaw = yaw;
  ph.p[0] = x; ph.p[1] = w.heightAt(x, -d); ph.p[2] = -d;
  ph.snowNormal(x, -d, yaw, 0.45, ph.N); ph.snowNormal(x, -d, yaw, 0.85, ph.up); ph.planeAxes(yaw, ph.N);
  for (let i = 0; i < 3; i++) ph.v[i] = ph.F[i] * speed;
  ph.vyPeak = ph.v[1]; ph.publish(0);
  bus.on('*', (event, data) => said.push({ ...data, event }));
  const go = (secs, input = REST, fps = 60) => {
    for (let i = 0, n = Math.round(secs * fps); i < n; i++) {
      const I = typeof input === 'function' ? input(R, i / fps) : input;
      if (I === null) break;
      ph.step({ ...REST, ...I }, 1 / fps);
    }
    return R;
  };
  const heard = (event) => said.filter((e) => e.event === event), count = (event) => heard(event).length;
  // Up into the air with extra lift, for tricks that need the time. fly() then plays inputs until touchdown.
  const launch = (lift = 7) => { ph.v[1] += lift; ph.queued = { charge: 1, perfect: false, t: 0 }; ph.pop(); ph.step(REST, 1 / 120); };
  const fly = (input) => go(9, (S, t) => (S.mode === 'air' ? input(S, t) : null));
  const reckless = () => { ph.instinct = () => {}; }; // switch off the steering help, to hit things on purpose
  return { ph, R, go, fly, heard, count, launch, reckless };
}

const nose = (R) => qrot(R.q, [1, 0, 0]), top = (R) => qrot(R.q, [0, 1, 0]);
const between = (x, lo, hi, what) => assert(x >= lo && x <= hi, `${what}: ${x?.toFixed(2)}, wanted ${lo} to ${hi}`);

// --- Snow ----------------------------------------------------------------------------------------
test('speed settles where it should on a 20 degree slope', () => {
  const settle = (input, o) => rider(slope(20, o)).go(40, input).speed, plain = settle(REST);
  between(plain, 26, 29, 'plain');
  between(settle({ pitch: 1 }), plain + 3, plain + 7, 'tucked');
  between(settle({ pitch: -1 }), 3, 9, 'braking slows you to a sideslip but never stops you');
  assert(settle(REST, { groomed: true }) > plain, 'groomed is a little faster');
});

test('boost pushes hard, runs out and tops out', () => {
  const a = rider(slope(30)); let fastest = 0, secs = 0;
  a.go(25); a.R.boost = 1;
  a.go(6, (R) => { fastest = Math.max(fastest, R.speed); if (R.boosting) secs += 1 / 60; return { boost: true, pitch: 1 }; });
  between(fastest, 40, 44.5, 'top speed');
  between(secs, 3.3, 3.7, 'seconds of boost');
  assert.equal(a.count('boostStart'), 1); assert.equal(a.count('boostEnd'), 1);
});

test('holding boost with an empty meter waits for a proper burn, pressing it again takes what there is', () => {
  const a = rider(slope(20)); let since = 0, shortest = 9, lit = 0;
  a.R.boost = 0;
  a.go(20, (R, t) => { // a near miss every second or so, the first a second after the key goes down
    if (t > 0 && Math.floor(t) !== Math.floor(t - 1 / 60)) R.boost = Math.min(1, R.boost + 0.07);
    if (R.boosting) since += 1 / 60; else { if (since) { shortest = Math.min(shortest, since); lit++; } since = 0; }
    return { boost: true };
  });
  assert(lit >= 3, `lit ${lit} times`); assert(shortest > 0.4, `sputters: ${shortest.toFixed(2)} s`);
  const b = rider(slope(20)); b.R.boost = 0.07; b.go(0.1, { boost: true });
  assert.equal(b.count('boostStart'), 1);
});

test('turns are quick when slow and long when fast, and right is right', () => {
  for (const [speed, want] of [[8, 1.5], [22, 0.95], [32, 0.75]]) for (const way of [1, -1]) {
    const a = rider(slope(20), { speed });
    a.go(0.4, { steer: way }); const was = a.R.heading; a.go(0.1, { steer: way });
    between((a.R.heading - was) / 0.1 * way, want * 0.8, want * 1.1, `rad/s at ${speed} m/s`);
    a.go(0.5, { steer: way }); assert(a.R.u * way > 1);
  }
  const b = rider(slope(20)); let t = 0;
  while (b.R.edge < 0.63 && t < 1) { b.go(1 / 120, { steer: 1 }, 120); t += 1 / 120; }
  between(t, 0.1, 0.2, 'seconds for the edge to set');
});

test('a carve costs next to nothing, a skid costs a lot', () => {
  const straight = rider(slope(20), { speed: 26 }).go(12).speed;
  const carved = rider(slope(20), { speed: 26 }).go(12, (R, t) => ({ steer: Math.floor(t / 0.7) % 2 ? 1 : -1 })).speed;
  assert(carved > straight * 0.95, `${carved.toFixed(1)} against ${straight.toFixed(1)} m/s`);
  const R = rider(slope(20), { speed: 28 }).go(1, { pitch: -1 });
  assert(R.speed < 21 && R.slip > 0.8 && R.brake > 0.9, 'braking turns the board across and throws snow');
});

test('hands off, the board finds the fall line and stays there', () => {
  const a = rider(slope(20), { yaw: 50 * DEG }); let most = 0;
  a.go(1.8); between(Math.abs(a.R.heading) / DEG, 0, 9, 'degrees off after 1.8 s');
  a.go(6, (R) => { most = Math.max(most, Math.abs(R.heading) / DEG); return REST; });
  assert(most < 12, 'and does not swing past it');
});

test('nobody ever points up the hill or stands still', () => {
  for (const steer of [1, -1]) for (const pitch of [-1, 0, 1]) {
    const a = rider(slope(16), { speed: 0 }); let most = 0;
    a.go(30, (R) => { most = Math.max(most, Math.abs(R.heading)); return { steer, pitch }; });
    assert(most < 82 * DEG);
    assert(a.R.d > 60, `only ${a.R.d.toFixed(0)} m down the hill after 30 s of steer ${steer}, pitch ${pitch}`);
  }
});

// --- Jumping -------------------------------------------------------------------------------------
test('a longer crouch is a bigger pop', () => {
  const air = (hold) => { const a = rider(slope(20), { speed: 24 }); a.go(3, (R, t) => ({ jump: t < hold })); return a.heard('land')[0].air; };
  const [tap, half, full, long] = [0.02, 0.27, 0.55, 1].map(air);
  between(tap, 0.5, 0.8, 'seconds up from a tap');
  between(full, 1.05, 1.5, 'and from a full crouch');
  assert(half > tap && full > half + 0.15);
  between(long - full, -0.05, 0.05, 'holding longer adds nothing');
});

test('no jump press is ever eaten', () => {
  let a = rider(slope(20), { speed: 24 }); // pop, and just before landing press and let go again
  a.go(0.2, { jump: true }); a.go(0.6); a.go(0.1, { jump: true }); assert.equal(a.R.mode, 'air'); a.go(1.5);
  assert.equal(a.count('pop'), 2, 'a tap on the way down');
  a = rider(slope(20), { speed: 24 });
  a.go(0.2, { jump: true }); a.go(0.45); a.go(0.8, { jump: true }); a.go(0.1);
  assert.equal(a.count('pop'), 2, 'held through the landing, let go after it');
  for (let i = 0; i < 40; i++) { // however short and whenever it comes
    a = rider(slope(20), { speed: 24 });
    a.go(0.1 + i * 0.013); a.go(1 / 60, { jump: true }); a.go(0.1);
    assert.equal(a.count('pop'), 1);
  }
});

// --- Air -----------------------------------------------------------------------------------------
test('right spins clockwise from above, forward is a front flip', () => {
  let a = rider(slope(20)); a.launch();
  a.fly((R) => (R.air.spin > Math.PI / 2 - 0.1 ? null : { steer: 1 }));
  assert(nose(a.R)[0] > 0.85, 'a quarter turn right brings the nose round to the right');
  a = rider(slope(20)); a.launch();
  a.fly((R) => (R.air.flip > Math.PI / 2 - 0.1 ? null : { pitch: 1 }));
  assert(-top(a.R)[2] > 0.8, 'a quarter of a front flip points your head down the hill');
});

test('rotation is quick, quicker in a grab, and fades when you let go', () => {
  const rate = (input, key) => { const a = rider(slope(20)); a.launch(16); a.go(1.2, input); return Math.abs(a.R.air[key]); };
  between(rate({ steer: 1 }, 'spinRate'), 6, 6.6, 'spin');
  between(rate({ steer: 1, grab: 'indy' }, 'spinRate'), 7.3, 8, 'spin in a grab');
  between(rate({ pitch: -1 }, 'flipRate'), 5, 5.6, 'flip');
  between(rate({ pitch: -1, grab: 'mute' }, 'flipRate'), 5.8, 6.4, 'flip in a grab');
  const a = rider(slope(20)); a.launch(16); a.go(0.8, { steer: 1 }); a.go(0.9);
  assert(Math.abs(a.R.air.spinRate) < 2.5, `still turning at ${a.R.air.spinRate.toFixed(1)}`);
});

test('let go in time and it lands itself, hold on and it does not', () => {
  for (const [input, key] of [[{ steer: 1 }, 'spin'], [{ steer: -1 }, 'spin'], [{ pitch: 1 }, 'flip'], [{ pitch: -1 }, 'flip']]) {
    const a = rider(slope(20)); let done = false;
    a.launch(9); a.fly((R) => ((done ||= Math.abs(R.air[key]) > TAU - 1) ? REST : input)); // a sixth of a turn to go
    assert.match(a.heard('land')[0].quality, /perfect|clean/, `${key} let go in time`);
    assert.match(a.heard('trick')[0].name, /360|Wildcat|Tamedog/);
    const b = rider(slope(20)); b.launch(9.7); b.fly(() => input);
    assert.notEqual(b.heard('land')[0]?.quality, 'perfect', 'still held at touchdown is never perfect');
  }
});

test('a perfect landing gives a little speed, a sketchy one takes some', () => {
  const land = (twist) => { // a half spin, forced to come down this many radians off
    const a = rider(slope(20), { speed: 27 }); a.launch(4); a.go(0.4, { steer: 1 });
    a.fly((R) => { if (R.air.eta < 0.05) R.air.spin = Math.round(R.air.spin / Math.PI) * Math.PI + twist; return REST; });
    return { speed: a.R.speed, quality: a.heard('land')[0].quality };
  };
  const good = land(0), poor = land(0.9);
  assert.equal(good.quality, 'perfect'); assert.equal(poor.quality, 'sketchy');
  assert(good.speed > poor.speed + 3, `${good.speed.toFixed(1)} against ${poor.speed.toFixed(1)}`);
});

test('land backwards and you ride away switch, with the controls still the right way round', () => {
  const a = rider(slope(20)), half = (steer) => { a.launch(2); a.fly((R) => (Math.abs(R.air.spin) < Math.PI - 0.9 ? { steer } : REST)); };
  half(1);
  assert.equal(a.R.isSwitch, true); assert.match(a.heard('trick')[0].name, /180/);
  a.go(0.5); assert(nose(a.R)[2] > 0.8, 'tail first');
  const x = a.R.pos[0]; a.go(1, { steer: 1 });
  assert(a.R.pos[0] > x + 2 && a.R.edge > 0.8 && a.R.toe < -0.8, 'right is still right, on the other edge');
  half(-1);
  assert.equal(a.R.isSwitch, false); assert.match(a.heard('trick')[1].name, /^Switch/);
});

test('upside down is a crash, soon over and sooner if you ask', () => {
  const fall = () => { const a = rider(slope(20)); a.launch(1); a.fly((R) => { R.air.flip = 2.8; return REST; }); return a; };
  let a = fall(), t = 0; const from = a.R.d;
  assert.equal(a.heard('crash')[0].what, 'ground');
  for (; a.R.mode === 'crash' && t < 5; t += 1 / 60) { a.go(1 / 60); assert(a.R.height < 4); }
  assert(t < 2.6, `${t.toFixed(2)} s on the floor`);
  between(a.R.speed, 8, 10.5, 'speed on the way again');
  assert(a.R.immune > 1.9 && a.R.d > from - 1);
  a = fall();
  a.go(0.5); a.go(0.1, { jump: true }); a.go(0.1); assert.equal(a.R.mode, 'crash', 'not skippable at once');
  a.go(0.25); a.go(0.05, { jump: true }); assert.equal(a.R.mode, 'ground', 'but after a moment');
});

// --- Things to hit -------------------------------------------------------------------------------
test('trees: square on is a crash, a clip is a wobble, a near miss is worth something', () => {
  let jerk = 0; // the most the board has turned in one frame
  const past = (offset, start = {}, ...tree) => {
    const a = rider(slope(20, { trees: [[offset, 40, ...tree]] }), { speed: 22, ...start }); let q = null;
    a.reckless(); jerk = 0;
    a.go(1.5, (R) => {
      if (q) jerk = Math.max(jerk, 2 * Math.acos(Math.min(1, Math.abs(q.reduce((s, c, i) => s + c * R.q[i], 0)))));
      q = R.q.slice();
      return REST;
    });
    return a;
  };
  const body = trunkRadius(15) + 0.22;
  let a = past(0.1);
  assert.equal(a.heard('crash')[0]?.what, 'tree');
  a = past(body * 0.9);
  assert.equal(a.count('crash'), 0); assert(a.count('brush') >= 1);
  assert(a.R.speed > 16 && Math.abs(a.R.heading) < 0.4, 'knocked aside, not turned round');
  assert(jerk < 0.1, `the board snaps round by ${jerk.toFixed(2)} rad`);
  a = past(body + 0.9);
  assert.equal(a.count('near'), 1); assert.equal(a.count('brush'), 1); assert.equal(a.heard('near')[0].side, 1);
  between(a.heard('near')[0].dist, 0.6, 1.2, 'metres of daylight');
  a = past(6);
  assert.equal(a.count('near'), 0);
  a = past(0.05, { speed: 5, d: 38 });
  assert.equal(a.count('crash'), 0, 'too slow to hurt'); assert(a.R.d > 43, 'and you slide round it');
  a = past(0.1, {}, 3, TREE.SAPLING);
  assert.equal(a.count('crash'), 0, 'saplings bend'); assert.equal(a.count('brush'), 1);
});

test('rocks: a crash at speed, but you can jump a small one', () => {
  const w = slope(20, { rocks: [[0, 60, 1]] });
  let a = rider(w, { speed: 22 }); a.reckless(); a.go(2.5);
  assert.equal(a.heard('crash')[0]?.what, 'rock');
  a = rider(w, { speed: 22 }); a.reckless(); a.go(2.5, (R) => ({ jump: R.d < 48 }));
  assert.equal(a.count('crash'), 0);
});

test('a little instinct turns a head-on tree into a close call', () => {
  const a = rider(slope(20, { trees: [[0.3, 60]] }), { speed: 24 }); a.go(2.5);
  assert.equal(a.count('crash'), 0); assert.equal(a.count('near'), 1);
});

test('rails: ride on, slide, press, pop off or run off the end', () => {
  const w = slope(18, { rails: [[0, 60, 24]] });
  const on = (input) => {
    const a = rider(w, { speed: 22, x: 0.8 });
    a.go(4, (R) => (R.mode === 'grind' ? input(R) : REST));
    assert.equal(a.count('grindStart'), 1); assert.equal(a.count('crash'), 0);
    return a;
  };
  let a = on(() => REST);
  assert.equal(a.heard('grindEnd')[0].style, '50-50'); assert(a.heard('grindEnd')[0].t > 0.8);
  a = on((R) => ({ steer: R.grind.left > 0.3 ? 1 : 0 })); assert.match(a.heard('trick')[0].name, /Boardslide/);
  a = on(() => ({ pitch: 1 })); assert.match(a.heard('trick')[0].name, /Nosepress/);
  a = on((R) => ({ jump: R.grind.left > 0.5 })); assert.equal(a.count('pop'), 1); assert(a.heard('grindEnd')[0].t < 0.8);
  a = rider(w, { speed: 22, d: 48 }); a.go(3, (R) => ({ jump: R.d < 55 }));
  assert.equal(a.count('grindStart'), 1, 'and you can land on one');
});

// --- All of it -----------------------------------------------------------------------------------
test('the finish is a hockey stop', () => {
  for (const speed of [15, 25, 38]) {
    const a = rider(slope(9, { finish: 100, groomed: true }), { d: 90, speed }); a.go(7);
    assert.equal(a.count('finish'), 1); assert.equal(a.R.mode, 'finish'); assert.equal(a.R.speed, 0);
    between(a.R.d - 100, 20, 90, `metres past the line from ${speed} m/s`);
    assert(Math.abs(nose(a.R)[0]) > 0.9, 'board across the hill');
  }
});

test('the same moves end in the same place at any frame rate', () => {
  const script = (R, t) => ({ // turn, turn back, jump with a spin and a grab, jump again with a spin the other way
    steer: t < 1 ? 1 : t < 2.5 ? -1 : t > 4 && t < 4.45 ? 1 : t > 7.02 && t < 7.4 ? -1 : 0,
    jump: (t > 3 && t < 4) || (t > 6.4 && t < 7.05), grab: t > 4.2 && t < 4.7 ? 'indy' : null,
  });
  const run = (fps) => { const a = rider(slope(20)); a.go(10, script, fps); return { R: a.R, tricks: a.heard('trick').map((t) => t.name).join() }; };
  const ref = run(120);
  for (const fps of [20, 30, 60, 144, 240]) {
    const { R, tricks } = run(fps), off = Math.hypot(R.pos[0] - ref.R.pos[0], R.pos[2] - ref.R.pos[2]);
    assert(off < 3 && Math.abs(R.speed - ref.R.speed) < 0.4, `${off.toFixed(1)} m out at ${fps} fps`);
    assert.equal(tricks, ref.tricks);
  }
});

test('no input, however silly, breaks the state', () => {
  const r = rng(11), trees = Array.from({ length: 300 }, (_, i) => [r.range(-40, 40), 60 + i * 11, r.range(3, 18), r.int(0, 4)]);
  const w = slope(24, { trees, rails: [[0, 300, 20], [5, 900, 30]] });
  const input = () => ({
    steer: r.pick([-1, 0, 1, NaN, 7]), pitch: r.pick([-1, 0, 1, undefined]), jump: r() < 0.5,
    grab: r.pick([null, 'indy', 'tail', 'nonsense']), boost: r() < 0.5,
  });
  for (let n = 0; n < 6; n++) {
    const { ph, R } = rider(w); let q = R.q.slice();
    for (let i = 0; i < 1500 && R.mode !== 'finish'; i++) {
      ph.step(input(), r.pick([0.001, 0.008, 1 / 60, 0.05, 0.4, 0, NaN]));
      const all = [...R.pos, ...R.vel, ...R.q, ...R.n, R.speed, R.edge, R.absorb, R.air.eta, R.boost, R.score, R.crash.spin];
      assert(all.every(Number.isFinite), JSON.stringify(R));
      assert(Math.abs(Math.hypot(...R.q) - 1) < 1e-6);
      assert(q.reduce((s, c, k) => s + c * R.q[k], 0) >= 0, 'the quaternion never flips sign');
      q = R.q.slice();
    }
  }
});

// --- On the mountain -----------------------------------------------------------------------------
const w = await mountain(1), { plan } = w, mega = w.kickers.find((k) => k.mega);
const facing = (k) => Math.atan2(k.fx, -k.fz);
// Ride straight at a kicker, letting go of the jump `early` metres before the lip (null: hands off).
function hit(k, speed, early = null) {
  const back = 34, a = rider(w, { d: -k.z - back, x: k.x - k.fx * back, yaw: facing(k), speed: speed * 0.97 }); let v = 0;
  a.go(9, (R) => {
    if (R.mode === 'ground' && a.count('land')) return null;
    if (R.mode === 'ground') v = R.speed;
    return { jump: early !== null && R.mode === 'ground' && -k.z - R.d > early };
  });
  const slopeThere = Math.atan(plan.at(plan.slope, a.R.d)) / DEG;
  return { ...a.heard('land').at(-1), v, d: a.R.d, crashed: a.count('crash') > 0, slope: slopeThere, pop: a.heard('pop')[0] };
}

test('drop in and you are over the edge in about two seconds', () => {
  const ph = new Physics(w, new Bus()), R = ph.state; let t = 0, last = 0, jerk = 0;
  ph.step({ ...REST, steer: 1, jump: true }, 1 / 60);
  assert.equal(R.mode, 'ready'); assert.equal(R.speed, 0, 'waits for the start');
  ph.start();
  for (; R.d < 8 && t < 9; t += 1 / 60) {
    ph.step(REST, 1 / 60);
    if (last) jerk = Math.max(jerk, R.speed - last); else assert(R.speed > 1.2, 'the camera needs a direction from the first frame');
    last = R.speed;
  }
  between(t, 1.6, 2.3, 'seconds to the rollover'); assert(jerk < 0.5, 'a push, not a jump cut');
  for (; t < 9; t += 1 / 60) ph.step(REST, 1 / 60);
  assert(R.speed > 23, `${R.speed.toFixed(1)} m/s after nine seconds`);
});

test('kickers give the air they promise and put you down on the steep part', () => {
  for (const k of w.kickers) for (const speed of [19, 24, 29, 34]) for (const early of [null, 1.5]) {
    const f = hit(k, speed, early), popped = early !== null;
    const what = `${k.mega ? 'the mega' : ['small', 'large'][k.tone]} at ${f.v.toFixed(0)} m/s${popped ? ', popped' : ''}`;
    assert(!f.crashed && f.impact < RIDE.hardImpact, `${what}: down hard at ${f.impact?.toFixed(1)} m/s`);
    assert(f.slope > 18, `${what}: down on the flat, ${(f.d + k.z).toFixed(0)} m past the lip`);
    // Most people leave the big one at 27 or more.
    const [least, most] = k.mega ? [f.v < 27 ? 2 : popped ? 3.6 : 3.1, 4.5] : [popped ? 1.7 : 1, 3.1];
    between(f.air, least, most, `${what}, seconds of air`);
  }
});

test('take the big ramp at 17 m/s or more and you always clear the gap', () => {
  const [, far] = plan.gap.edge(mega.x);
  for (const speed of [17, 18, 20]) {
    const f = hit(mega, speed);
    assert(!f.crashed && f.d > far + 5, `${speed} m/s: ${(f.d - far).toFixed(0)} m past the far side`);
  }
  // And off its shoulder, at an angle, or jumping much too early: so many metres before the lip, so many off the middle.
  for (const [back, off, angle, pop] of [[5, 5, 8], [6, 8, 20], [9, 7, 15], [20, 0, 25, 1], [18, 5, 15, 0.3], [10, 0, 0, 1], [3, 9, 20, 1]]) {
    for (const speed of [20, 25]) for (const side of [-1, 1]) {
      const { x, z, fx, fz } = mega, yaw = facing(mega) + side * angle * DEG;
      const a = rider(w, { x: x - fx * back - fz * side * off, d: -(z - fz * back), yaw, speed });
      if (pop) { a.ph.queued = { charge: pop, perfect: false, t: 0 }; a.ph.pop(); }
      a.go(6, (R) => (R.d > far + 20 ? null : REST));
      assert.equal(a.count('crash'), 0, `${speed} m/s, ${back} m early, ${angle} degrees off${pop ? ', popped' : ''}`);
      assert(a.R.d > far + 20);
    }
  }
});

test('letting go near the lip is perfect, a little early waits for it, a little late still counts', () => {
  const k = w.kickers.find((q) => q.tone === 1 && !q.mega);
  assert.equal(hit(k, 24, 3).pop.perfect, true);
  const early = hit(k, 24, 6);
  assert.equal(early.pop.perfect, false); assert(early.air > hit(k, 24).air + 0.2, 'it still pops off the lip');
  const late = rider(w, { d: -k.z - 34, x: k.x - k.fx * 34, yaw: facing(k), speed: 23 });
  late.go(4, (R) => ({ jump: R.mode === 'ground' || R.air.t < 0.08 }));
  assert.equal(late.heard('pop')[0].perfect, true);
});

test('ramps have sides, and they are kind to you', () => {
  for (const k of w.kickers) for (const side of [-1, 1]) for (const angle of [15, 35, 55]) {
    // Aim at the middle of the last few metres of the wall, from 9 m out.
    const yaw = facing(k) - side * angle * DEG, half = side * k.w / 2;
    const wall = [k.x - k.fx * 2.5 - k.fz * half, k.z - k.fz * 2.5 + k.fx * half];
    const a = rider(w, { x: wall[0] - Math.sin(yaw) * 9, d: -(wall[1] + Math.cos(yaw) * 9), yaw, speed: 22 });
    let [x, y, z] = a.R.pos, [vx, , vz] = a.R.vel;
    a.go(1, ({ pos, vel, speed }) => {
      assert(pos[1] - y < 0.35 && Math.hypot(pos[0] - x, pos[2] - z) < speed / 60 + 0.12, 'thrown about by the side of a ramp');
      assert(Math.hypot(vel[0] - vx, vel[2] - vz) < 4, 'a thud, not a curve');
      [x, y, z] = pos; [vx, , vz] = vel;
      return z < k.z ? null : { steer: side };
    });
    assert.equal(a.count('crash'), 0);
  }
});

test('fall in the crevasse and you are fished out on the far side', () => {
  const { gap } = plan, x = gap.x + 20, a = rider(w, { x, d: gap.edge(x)[0] - 14, speed: 14 });
  a.go(6, () => (a.count('respawn') ? null : REST));
  assert.equal(a.heard('crash')[0]?.what, 'gap'); assert(a.R.d > gap.edge(gap.x)[1]);
});

test('you make it across or you do not: the crevasse is never a landing', () => {
  const { gap } = plan; let over = 0, under = 0;
  for (let u = -24; u <= 24; u += 4) for (let speed = 12; speed <= 30; speed += 1.5) for (const pop of [false, true]) {
    if (Math.abs(gap.x + u - mega.x) < mega.w / 2 + 1) continue; // off the bare edge, beside the ramp
    const x = gap.x + u, edge = gap.edge(x)[0], a = rider(w, { x, d: edge - 12, speed }); let landed = -9;
    a.go(5, (R) => {
      if (a.count('land')) landed = landed < 0 ? 0 : landed + 1;
      return a.count('crash') || R.d > gap.d1 + 12 ? null : { jump: pop && R.d < edge - 1 };
    });
    if (a.count('crash')) under++; else over++;
    assert(!a.count('crash') || !a.count('land') || landed > 20, `clean down on the floor of it at ${speed} m/s`);
  }
  assert(over > 20 && under > 40, `${over} over, ${under} in`);
});

test('lift towers are solid', () => {
  const [x, , z] = w.posts, a = rider(w, { x, d: -z - 8, speed: 15 });
  a.reckless(); a.go(1);
  assert.equal(a.heard('crash')[0]?.what, 'tree');
});

test('stray off the mountain and you are put back on the run', () => {
  const a = rider(w, { x: 229, d: 600, yaw: 1.2, speed: 25 }); a.go(1.5, { steer: 1 });
  assert(a.count('respawn') >= 1); assert(Math.abs(a.R.u) < plan.at(plan.W, a.R.d));
});

test('hold a key against the wall of the couloir and you still keep moving', () => {
  let crawling = 0;
  for (const steer of [-1, 1]) for (const pitch of [0, -1]) {
    const a = rider(w, { d: 700, speed: 12 }); let d = a.R.d, wait = 0;
    a.go(60, (R) => {
      if (R.d > d + 10) { d = R.d; wait = 0; } else wait += 1 / 60;
      assert(wait < 8, `${wait.toFixed(1)} s in one place`);
      if (R.mode === 'ground' && R.speed < 2.5) crawling += 1 / 60;
      return { steer, pitch };
    });
  }
  assert(crawling < 7, `${crawling.toFixed(1)} s out of four minutes at a crawl`);
});
