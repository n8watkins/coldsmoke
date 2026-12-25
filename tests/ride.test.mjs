// Whole runs, top to bottom, by every kind of rider we could think of, on ten mountains.
// The other tests say whether the parts work. This one says whether the ride is any good.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { clamp, qconj, qmul, rng, smooth } from '../js/math.js';

const SEEDS = [1, 2, 3, 5, 8, 13, 100, 2024, 31337, 987654];
const FEW = SEEDS.slice(0, 3);      // the sillier riders only get three mountains
const BRAKES = ['back', 'left and back']; // these stop, and sit there for as long as the key is down
const FPS = 60, LIMIT = 420, HELD_LIMIT = 240; // seconds before we give up on somebody

// --- The riders ----------------------------------------------------------------------------------
const GRABS = ['indy', 'melon', 'mute', 'tail'];
const still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false });
// A key is all or nothing, but input.js eases the stick across.
function keyboard(rider) {
  const now = still();
  const ease = (x, want, dt) => { const k = (want === 0 || want * x < 0 ? 17 : 9) * dt; return x + clamp(want - x, -k, k); };
  return (R, dt) => {
    const o = rider(R, dt);
    return Object.assign(now, o, { steer: ease(now.steer, o.steer, dt), pitch: ease(now.pitch, o.pitch, dt) });
  };
}
const bot = (w, options) => { const b = new Autopilot(w, options); return (R, dt) => b.control(R, dt); };

// Knows what to do, but sees everything 220 ms late, has only keys to do it with, and an unsteady hand.
function human(w, seed) {
  const rider = bot(w, { skill: 0.5, seed }), r = rng(seed * 99 + 7), seen = [];
  const push = (x) => (Math.abs(x) > 0.3 ? Math.sign(x) : 0);
  let t = 0, shake = 0, key = 0;
  return keyboard((R, dt) => {
    const { steer, pitch, jump, grab, boost } = rider(R, dt);
    t += dt; seen.push({ t, steer, pitch, jump, grab, boost });
    while (seen.length > 1 && seen[1].t <= t - 0.22) seen.shift();
    const then = seen[0];
    if (then.t > t - 0.2) return still();
    shake += (r.range(-0.9, 0.9) - shake * 2.2) * dt * 4;
    const s = then.steer + shake * 0.28;
    if (key === 0 || Math.abs(s) < 0.12 || s * key < 0) key = push(s); // keep a key down until it is clearly wrong
    return { ...then, steer: R.mode === 'ground' ? key : push(then.steer), pitch: push(then.pitch) };
  });
}
// Hits everything, all the time.
function masher(w, seed) {
  const r = rng(seed * 71 + 5);
  let left = 0, o = still();
  return keyboard((R, dt) => {
    if ((left -= dt) > 0) return o;
    left = r.range(0.05, 0.6);
    o = {
      steer: r.pick([-1, -1, 0, 1, 1]), pitch: r.pick([-1, 0, 0, 1]), jump: r() < 0.4,
      grab: r() < 0.3 ? r.pick(GRABS) : null, boost: r() < 0.3,
    };
    return o;
  });
}
const HELD = { // one key, or a fistful, from top to bottom
  left: { steer: -1 }, right: { steer: 1 }, back: { pitch: -1 }, forward: { pitch: 1 }, jump: { jump: true }, boost: { boost: true },
  'left and back': { steer: -1, pitch: -1 }, everything: { steer: 1, pitch: 1, jump: true, grab: 'indy', boost: true },
};
const RIDERS = {
  cruiser: (w) => bot(w, { tricks: false }),
  trickster: (w, seed) => bot(w, { seed }),
  human,
  nobody: () => still,
  masher,
};
for (const name in HELD) RIDERS[name] = () => keyboard(() => ({ ...still(), ...HELD[name] }));

// --- One run -------------------------------------------------------------------------------------
function ride(w, control, limit) {
  const bus = new Bus(), ph = new Physics(w, bus), R = ph.state, dt = 1 / FPS;
  const run = {
    rested: false, finished: false, broken: false, time: limit, score: 0, medal: null,
    crashes: [], airs: [], burns: [], landed: 0, fell: 0, nears: 0, grinds: 0, gates: 0, missed: 0,
    floor: 0, stuck: 0,  // the longest time lying in the snow, and without getting 10 m further down
    twitch: [], hop: [], // frame to frame changes of turn rate and of climb rate, on plain snow
  };
  let from = null, results = null, calm = 9, lit = 0;
  const nearest = () => w.kickers.reduce((a, b) => (Math.hypot(a.x - R.pos[0], a.z - R.pos[2]) < Math.hypot(b.x - R.pos[0], b.z - R.pos[2]) ? a : b));
  bus.on('takeoff', ({ off }) => { from = off !== 'kicker' ? off : nearest().tone ? 'large' : 'small'; });
  bus.on('land', (e) => { run.airs.push([from, e.air]); if (e.air > 0.6) run.landed++; });
  bus.on('crash', (e) => { run.crashes.push(`${e.what} at ${R.d.toFixed(0)}`); if (e.what === 'ground') run.fell++; });
  bus.on('near', () => run.nears++);
  bus.on('gate', () => run.gates++); bus.on('gateMiss', () => run.missed++);
  bus.on('grindStart', () => run.grinds++);
  bus.on('boostStart', () => { lit = R.time; });
  bus.on('boostEnd', () => run.burns.push(R.time - lit));
  bus.on('finish', (e) => { results = e; });
  for (const e of ['takeoff', 'land', 'crash', 'respawn', 'grindStart', 'grindEnd', 'brush', 'pop']) bus.on(e, () => { calm = 0; });

  let d = R.d, waited = 0, down = 0, q = null, y = 0, turn = null, climb = 0;
  ph.start();
  for (let t = 0; t < limit && !results; t += dt) {
    ph.step(control(R, dt), dt);
    if (![...R.pos, ...R.q, ...R.vel, R.score].every(Number.isFinite)) { run.broken = true; break; }
    down = R.mode === 'crash' ? down + dt : 0; run.floor = Math.max(run.floor, down);
    run.rested ||= !!R.rest;
    if (R.d > d + 10 || R.rest) { d = R.d; waited = 0; } else run.stuck = Math.max(run.stuck, waited += dt);
    if (q) {
      const e = qmul(R.q, qconj(q)), k = (e[3] < 0 ? -2 : 2) * FPS, now = [e[0] * k, e[1] * k, e[2] * k], up = (R.pos[1] - y) * FPS;
      if (turn && R.mode === 'ground' && (calm += dt) > 0.25) {
        run.twitch.push(Math.hypot(now[0] - turn[0], now[1] - turn[1], now[2] - turn[2]) * FPS);
        run.hop.push(Math.abs(up - climb));
      }
      turn = now; climb = up;
    }
    q = R.q.slice(); y = R.pos[1];
  }
  for (const k of ['twitch', 'hop']) run[k] = quantile(run[k], 0.99);
  if (results) Object.assign(run, { finished: true, time: results.time, score: results.score, medal: results.medal });
  return { ...run, d: R.d };
}
function quantile(a, p) { return [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0; }
const sum = (a) => a.reduce((s, x) => s + x, 0);

async function mountain(seed) { // region.js needs a GPU, so a plain valley stands in for the mountains around the run
  const p = planCourse(seed);
  const region = {
    at(x, z) {
      const d = -z, u = Math.abs(x - p.at(p.cx, d));
      return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d));
    },
  };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}

// --- All of them, on three threads -----------------------------------------------------------------
async function rideAll(seeds, report) {
  for (const seed of seeds) {
    const w = await mountain(seed);
    for (const who in RIDERS) {
      const silly = who === 'masher' || who in HELD;
      if (!silly || FEW.includes(seed)) report({ who, seed, ...ride(w, RIDERS[who](w, seed), who in HELD ? HELD_LIMIT : LIMIT) });
    }
  }
}
if (!isMainThread) await rideAll(workerData, (run) => parentPort.postMessage(run));
else {
  const runs = [];
  await Promise.all([0, 1, 2].map((k) => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: SEEDS.filter((_, i) => i % 3 === k) });
    worker.on('message', (run) => runs.push(run)); worker.on('error', fail); worker.on('exit', done);
  })));
  const of = (who) => runs.filter((r) => r.who === who), total = (who, key) => sum(of(who).map((r) => r[key]));
  const spills = (who) => of(who).flatMap((r) => r.crashes.map((c) => `${c} on ${r.seed}`));
  const golds = (who) => of(who).filter((r) => r.medal === 'gold').length;
  const landed = (who) => total(who, 'landed') / (total(who, 'landed') + total(who, 'fell'));

  test('the table', (t) => {
    const row = (...cells) => t.diagnostic(cells.map((c, i) => String(c)[i ? 'padStart' : 'padEnd']([14, 5, 15, 13, 8, 13, 8, 9, 22, 8][i])).join(''));
    row('rider', 'runs', 'seconds', 'crashes/run', 'landed', 'near misses', 'grinds', 'gates', 'score', 'g/s/b');
    const span = (a) => `${quantile(a, 0.5).toFixed(0)} (${Math.min(...a).toFixed(0)}-${Math.max(...a).toFixed(0)})`;
    for (const who in RIDERS) {
      const all = of(who), n = all.length, list = (key) => all.map((r) => r[key]);
      const medals = ['gold', 'silver', 'bronze'].map((m) => list('medal').filter((x) => x === m).length).join('/');
      row(who, n, span(list('time')), (spills(who).length / n).toFixed(1), `${(landed(who) * 100).toFixed(0)}%`,
        (total(who, 'nears') / n).toFixed(1), (total(who, 'grinds') / n).toFixed(1), `${(total(who, 'gates') / n).toFixed(0)}/${((total(who, 'gates') + total(who, 'missed')) / n).toFixed(0)}`,
        span(list('score')), medals);
    }
    assert.equal(runs.length, SEEDS.length * 4 + FEW.length * (1 + Object.keys(HELD).length));
  });

  test('nothing ever breaks, sticks or keeps you waiting', () => {
    for (const r of runs) {
      const who = `${r.who} on ${r.seed}`;
      assert(!r.broken, `${who}: not a number`);
      assert(r.stuck < 9, `${who}: ${r.stuck.toFixed(1)} s in one place`);
      assert(r.floor < 2.6, `${who}: ${r.floor.toFixed(2)} s on the floor`);
      if (BRAKES.includes(r.who)) { assert(r.rested, `${who} never stopped`); continue; }
      if (r.who !== 'masher') assert(!r.rested, `${who}: came to rest without wanting to`);
      if (r.who in HELD) assert(r.finished || r.d > 900, `${who}: only ${r.d.toFixed(0)} m in ${HELD_LIMIT} s`);
      else assert(r.finished, `${who} never got down`);
    }
  });

  test('a cruise is a two minute ride without a scratch', () => {
    for (const r of of('cruiser')) assert(r.time > 110 && r.time < 155, `${r.time.toFixed(0)} s on ${r.seed}`);
    assert(spills('cruiser').length <= 1, spills('cruiser').join(', '));
  });

  test('a good rider lands nearly everything and mostly takes gold', () => {
    assert(landed('trickster') >= 0.85, `${landed('trickster')}`);
    assert(spills('trickster').length <= 5, spills('trickster').join(', '));
    assert(golds('trickster') >= 5, `${golds('trickster')} golds in ten`);
    assert(of('trickster').every((r) => r.medal === 'gold' || r.medal === 'silver'));
  });

  test('a person gets down with a few spills and something to show for it', () => {
    assert(spills('human').length / SEEDS.length < 1.6, spills('human').join(', '));
    for (const r of of('human')) assert(r.crashes.length <= 4 && r.medal, `${r.seed}: ${r.crashes.join(', ')}, ${r.score} points`);
    assert(landed('human') > 0.9);
    assert(golds('human') <= 4, `gold is for the day it all comes together, not ${golds('human')} times in ten`);
    assert(total('human', 'nears') / SEEDS.length > 3, 'and a few frights');
  });

  test('nobody at the controls still slides to the finish', () => {
    for (const r of of('nobody')) {
      assert(r.finished && r.time < 175 && r.crashes.length <= 4, `${r.seed}: ${r.time.toFixed(0)} s, ${r.crashes.join(', ')}`);
    }
  });

  test('jumps give the air they should at the speeds people hit them', () => {
    for (const [from, lo, hi] of [['small', 1.5, 2.6], ['large', 1.9, 2.9], ['mega', 3.3, 4.4]]) {
      const air = of('trickster').flatMap((r) => r.airs).filter((a) => a[0] === from).map((a) => a[1]);
      assert(air.length >= 5);
      const [short, long] = [quantile(air, 0.1), quantile(air, 0.9)];
      assert(short > lo && long < hi, `${from}: ${short.toFixed(2)} to ${long.toFixed(2)} s`);
    }
  });

  test('gates are on the way down: just riding the run takes you through most of them', () => {
    const share = (who) => total(who, 'gates') / (total(who, 'gates') + total(who, 'missed'));
    assert(share('cruiser') > 0.75, `cruiser ${share('cruiser').toFixed(2)}`); assert(share('trickster') > 0.5, `trickster ${share('trickster').toFixed(2)}`);
    assert(share('human') > 0.3, `human ${share('human').toFixed(2)}`);
  });

  test('a boost is a burn, not a flutter', () => {
    for (const who of ['trickster', 'human', 'boost']) {
      const burns = of(who).flatMap((r) => r.burns), short = burns.filter((s) => s < 0.3).length;
      assert(burns.length >= of(who).length, `${who} hardly ever boosts`);
      assert(short <= burns.length * 0.08, `${who}: ${short} of ${burns.length} boosts were over in under 0.3 s`);
    }
  });

  test('the ride is smooth', () => {
    for (const r of [...of('cruiser'), ...of('trickster'), ...of('nobody')]) {
      assert(r.twitch < 75, `${r.who} on ${r.seed}: turn rate jumps by ${r.twitch.toFixed(0)} rad/s2 one frame in a hundred`);
      assert(r.hop < 0.6, `${r.who} on ${r.seed}: ${r.hop.toFixed(2)} m/s up or down between frames`);
    }
  });
}
