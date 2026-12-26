// What counts towards a goal, and when it is reached. No physics here: the events are played by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../js/bus.js';
import { Goals, describeGoal, medalFor, movesIn, MOVES } from '../js/goals.js';
import { LEVELS, ZONES } from '../js/levels.js';

const rider = (more) => ({ mode: 'ground', d: 0, speed: 20, time: 0, score: 0, ...more });
function setup(goals, { done, plan, R = rider() } = {}) {
  const bus = new Bus(), log = [], g = new Goals(bus);
  for (const name of ['progress', 'goal']) bus.on(name, (e) => log.push({ name, ...e }));
  g.set(goals, done, plan); g.start(R);
  return { bus, g, R, log, said: (name) => log.filter((e) => e.name === name) };
}
const trick = (more) => ({ name: 'x', points: 100, kind: 'air', flips: 0, half: 0, grab: null, ...more });

test('counted goals go up one at a time and are reached once', () => {
  const { bus, g, said } = setup([{ kind: 'gates', n: 3 }]);
  for (let i = 0; i < 5; i++) bus.emit('gate', { run: 0, i, of: 9, streak: i + 1 });
  assert.deepEqual(said('progress').map((e) => e.at), [1, 2, 3]);
  assert.deepEqual(said('goal').map((e) => [e.i, e.done, e.of]), [[0, 1, 1]]);
  assert.equal(g.report()[0].fresh, true);
});

test('a goal reached on an earlier run stays ticked and is not cheered again', () => {
  const { bus, g, said } = setup([{ kind: 'grind', n: 1 }, { kind: 'clean' }], { done: [true, false] });
  bus.emit('trick', trick({ kind: 'grind' }));
  assert.equal(said('goal').length, 0);
  assert.equal(g.done, 1); assert.equal(g.medal, 'bronze');
  assert.deepEqual(g.report().map((r) => [r.done, r.fresh]), [[true, false], [false, false]]);
});

test('a second run starts counting at nothing but keeps the ticks', () => {
  const { bus, g, R } = setup([{ kind: 'gates', n: 2 }, { kind: 'near', n: 3 }]);
  bus.emit('gate', { streak: 1 }); bus.emit('gate', { streak: 2 }); bus.emit('near', {});
  g.start(R);
  assert.deepEqual(g.report().map((r) => [r.at, r.done, r.fresh]), [[0, true, false], [0, false, false]]);
});

test('no crash is lost by a crash and won at the line', () => {
  const a = setup([{ kind: 'clean' }]); a.bus.emit('finish', { time: 60 });
  assert.equal(a.g.report()[0].done, true);
  const b = setup([{ kind: 'clean' }]); b.bus.emit('crash', { what: 'tree' }); b.bus.emit('finish', { time: 60 });
  assert.equal(b.g.report()[0].done, false); assert.equal(b.g.report()[0].lost, true);
  assert.equal(b.said('progress').at(-1).lost, true);
});

test('time and speed are read from the rider', () => {
  const { bus, g, R, said } = setup([{ kind: 'time', s: 60 }, { kind: 'speed', kmh: 130 }]);
  for (let t = 0; t <= 50; t += 0.5) { R.time = t; R.speed = 10 + t * 0.55; g.update(R); }
  assert.equal(g.report()[1].done, true);
  const at = said('progress').filter((e) => e.i === 0).map((e) => e.at);
  assert.equal(at.length, 50); assert.equal(at.at(-1), 50);
  bus.emit('finish', { time: 59.9 });
  assert.equal(g.report()[0].done, true); assert.equal(g.medal, 'silver');
  const late = setup([{ kind: 'time', s: 60 }]); late.R.time = 61; late.g.update(late.R);
  late.bus.emit('finish', { time: 61 });
  assert.equal(late.g.report()[0].done, false); assert.equal(late.g.report()[0].lost, true);
});

test('a speed reached while tumbling does not count', () => {
  const { g, R } = setup([{ kind: 'speed', kmh: 100 }]);
  R.mode = 'crash'; R.speed = 40; g.update(R);
  assert.equal(g.report()[0].done, false);
});

test('flips and spins ask for the right way round and enough of it', () => {
  const { bus, g } = setup([{ kind: 'flip', way: 'back' }, { kind: 'spin', deg: 720 }, { kind: 'score', n: 1000 }]);
  bus.emit('trick', trick({ flips: 1 })); assert.equal(g.done, 0, 'a front flip is no backflip');
  bus.emit('trick', trick({ half: 3 })); assert.equal(g.done, 0, 'a 540 is no 720');
  bus.emit('trick', trick({ flips: -2 })); assert.equal(g.done, 1, 'a double backflip is a backflip, but nobody calls it a spin');
  bus.emit('trick', trick({ flips: -1, half: 2 })); assert.equal(g.done, 2, 'a rodeo 720 is a 720');
});

test('points count once they are banked', () => {
  const { bus, g, R } = setup([{ kind: 'score', n: 1000 }]);
  bus.emit('combo', { total: 5000 }); assert.equal(g.report()[0].at, 0);
  R.score = 400; g.update(R); bus.emit('bank', {}); assert.equal(g.report()[0].at, 400);
  R.score = 1200; g.update(R); bus.emit('bank', {}); assert.equal(g.report()[0].done, true);
});

test('cliffs count when landed, and the crevasse only when flown across', () => {
  const plan = { gap: { d0: 100, d1: 121 } }, { bus, g, R } = setup([{ kind: 'drops', n: 2 }, { kind: 'gap' }], { plan });
  const did = () => bus.emit('trick', trick({ grab: 'indy' }));
  did(); bus.emit('land', { off: 'lip' }); bus.emit('land', { off: 'cliff' }); assert.equal(g.report()[0].at, 1);
  R.d = 126; bus.emit('takeoff', {}); did(); R.d = 150; bus.emit('land', { off: 'snow' }); assert.equal(g.report()[1].done, false, 'put back beyond it');
  R.d = 96; bus.emit('takeoff', {}); did(); R.d = 140; bus.emit('land', { off: 'mega' }); assert.equal(g.report()[1].done, true);
});

test('the six moves are recognised', () => {
  const { bus, g, said } = setup([{ kind: 'moves', n: 6 }]);
  bus.emit('gate', { streak: 1 }); assert.equal(said('progress').length, 0);
  bus.emit('gate', { streak: 2 }); bus.emit('pop', { power: 1 }); bus.emit('trick', trick({ half: 1 })); bus.emit('trick', trick({ flips: -1, grab: 'indy' })); bus.emit('trick', trick({ kind: 'grind' }));
  assert.equal(g.report()[0].at, 6); assert.equal(said('goal').length, 1);
  assert.deepEqual(MOVES.length, 6); assert.deepEqual(movesIn('land', {}), []);
});

test('every level asks for three things that can be put in words', () => {
  for (const l of LEVELS) {
    assert.equal(l.goals.length, 3, l.name);
    for (const g of l.goals) {
      const w = describeGoal(g);
      for (const k of ['text', 'short', 'tip']) assert.ok(w[k] && !/undefined|NaN|—/.test(w[k]), `${l.name}: ${k} "${w[k]}"`);
      assert.ok(w.text.length <= 32, `${w.text} is too long for a sign`); assert.ok(w.short.length <= 13, `${w.short} is too long for the corner`); assert.ok(w.of > 0);
    }
  }
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVELS.length);
  assert.deepEqual([0, 1, 2, 3].map(medalFor), [null, 'bronze', 'silver', 'gold']);
  for (const [name, z] of Object.entries(ZONES)) assert.ok(z.tip.length < 40 && ['green', 'blue', 'black', 'double', 'park'].includes(z.code), name);
});
