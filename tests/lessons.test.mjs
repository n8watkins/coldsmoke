// First Tracks, ridden by people with very different ideas of what a lesson is for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Lessons } from '../js/lessons.js';
import { MOVES } from '../js/goals.js';
import { levelOf } from '../js/levels.js';
import { Bus } from '../js/bus.js';
import { clamp, damp, rng } from '../js/math.js';

const LEVEL = levelOf('first-tracks'), DT = 1 / 60;
const plan = planCourse(LEVEL.seed, LEVEL), region = { at: (x, z) => plan.at(plan.P, -z) + Math.abs(x) * 0.02 };
const world = await buildWorld(plan, await sculpt(plan, region, async () => {}), region, async () => {});

// Rides the level the way the game does, time control included. want(said, R, t): what the player would like to press, given the
// last thing the lesson said (with `since`, seconds ago). known: moves they could do before.
function ride(want, known = []) {
  const bus = new Bus(), phys = new Physics(world, bus), R = phys.state, lessons = new Lessons(bus), out = { said: [], real: 0, slowed: 0, longest: 0, R };
  const keys = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() };
  const ease = (a, w) => { const k = (w === 0 || w * a < 0 ? 17 : 9) * DT; return a + clamp(w - a, -k, k); }; // as input.js eases a key
  let said = { id: null, state: null }, since = 0, time = 1, still = 0;
  bus.on('lesson', (e) => { said = e; since = 0; out.said.push(e); });
  lessons.set(world, known); phys.start(); lessons.start();
  for (; out.real < 400 && R.mode !== 'finish'; out.real += DT) {
    since += DT;
    const w = { steer: 0, pitch: 0, jump: false, grab: null, ...want({ ...said, since }, R, out.real) };
    keys.steer = ease(keys.steer, w.steer); keys.pitch = ease(keys.pitch, w.pitch); keys.jump = w.jump; keys.grab = w.grab;
    lessons.update(R, keys, DT);
    time = damp(time, lessons.time, lessons.time < time ? 14 : 9, DT);
    if (time < 0.5) { out.slowed += DT; still += DT; out.longest = Math.max(out.longest, still); } else still = 0;
    phys.step(keys, DT * time);
  }
  out.learned = out.said.filter((e) => e.state === 'done').map((e) => e.id); out.crashes = phys.tricks.stats.crashes;
  return out;
}

// Somebody who presses what the sign says, 0.6 seconds after reading it, and otherwise only steers for the next ramp.
const pupil = () => {
  let held = {};
  return ({ id, state, way, since }, R) => {
    const side = way === 'left' ? -1 : 1;
    if (state === 'now' && since > 0.6) held = { steer: { steer: side }, grind: { steer: side }, spin: { steer: 1 }, flip: { pitch: -1 }, jump: { jump: true }, grab: { grab: 'indy' } }[id];
    else if ((state === 'release' && since > 0.3) || !['now', 'hold', 'release'].includes(state)) held = {};
    else if (state === 'hold' && (id === 'steer' || id === 'grind')) held = {};
    if (R.mode !== 'ground' || !['spin', 'flip', 'grab'].includes(id)) return held;
    const ramp = world.kickers.filter((k) => -k.z0 > R.d + 3 && -k.z0 < R.d + 90).sort((a, b) => Math.abs(a.x0 - R.pos[0]) - Math.abs(b.x0 - R.pos[0]))[0];
    const off = ramp ? ramp.x0 - R.pos[0] - R.vel[0] * Math.min((-ramp.z0 - R.d) / Math.max(R.speed, 6), 1) : 0;
    return { steer: Math.abs(off) > 0.8 ? clamp(off / 5, -1, 1) : 0 };
  };
};

test('every move has its lesson, in order down the hill, with more than one chance', () => {
  assert.deepEqual([...plan.lessons].map((l) => l.id).sort(), [...MOVES].sort());
  plan.lessons.forEach((l, i) => { assert.ok(l.d1 > l.d0, l.id); if (i) assert.ok(l.d0 >= plan.lessons[i - 1].d0, `${l.id} starts before the one above it`); });
  const lips = [...plan.lips, ...plan.kickers].map((k) => k.d), places = { steer: world.gates.map((g) => g.d), grind: world.rails.map((r) => -r.pts[2]), jump: lips, spin: lips, flip: lips, grab: lips };
  for (const l of plan.lessons) assert.ok(places[l.id].filter((d) => d >= l.d0 && d <= l.d1).length >= 2, `one chance at most to ${l.id}`);
});

test('doing what the signs say teaches all six moves in one run', () => {
  const r = ride(pupil());
  assert.deepEqual([...r.learned].sort(), [...MOVES].sort());
  assert.equal(r.R.mode, 'finish');
  assert.equal(r.crashes, 0);
  assert.ok(r.slowed < 25, `time stood still for ${r.slowed.toFixed(0)} s in all`);
});

test('a player who presses nothing is never stuck', () => {
  const r = ride(() => ({}));
  assert.equal(r.R.mode, 'finish');
  assert.ok(r.longest < 9, `held for ${r.longest.toFixed(1)} s at once`);
  assert.ok(r.real < 240, `took ${r.real.toFixed(0)} s`);
});

test('nor is one who hits every key at once', () => {
  const rand = rng(5); let next = 0, held = {};
  const r = ride((said, R, t) => {
    if (t > next) { next = t + 0.1 + rand() * 0.7; held = { steer: Math.round(rand() * 2 - 1), pitch: Math.round(rand() * 2 - 1), jump: rand() < 0.4, grab: rand() < 0.3 ? 'mute' : null }; }
    return held;
  });
  assert.equal(r.R.mode, 'finish');
  assert.ok(r.longest < 9, `held for ${r.longest.toFixed(1)} s at once`);
});

test('a player who knows the moves is left alone', () => {
  const r = ride(() => ({}), MOVES);
  assert.deepEqual(r.said, []);
  assert.equal(r.slowed, 0);
});

test('what they know already is skipped, the rest is not', () => {
  const r = ride(pupil(), ['steer', 'jump']);
  assert.deepEqual([...r.learned].sort(), MOVES.filter((m) => m !== 'steer' && m !== 'jump').sort());
});

test('leaving the run lets time go again', () => {
  const bus = new Bus(), phys = new Physics(world, bus), lessons = new Lessons(bus), said = [];
  bus.on('lesson', (e) => said.push(e));
  lessons.set(world); phys.start(); lessons.start();
  for (let i = 0; i < 6000 && lessons.time === 1; i++) { lessons.update(phys.state, { steer: 0, pitch: 0, jump: false, grab: null }, DT); phys.step({ steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() }, DT); }
  assert.ok(lessons.time < 1, 'never asked for anything');
  lessons.stop();
  assert.equal(lessons.time, 1); assert.equal(said.at(-1).id, null);
  const n = said.length;
  for (let i = 0; i < 300; i++) lessons.update(phys.state, { steer: 0, pitch: 0, jump: false, grab: null }, DT);
  assert.equal(said.length, n);
});
