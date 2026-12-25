// Names, points and combos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe as say, Tricks, MEDALS } from '../js/tricks.js';
import { Bus } from '../js/bus.js';

const TAU = Math.PI * 2;

// A judge with no mountain: throw(...) reports a landing the way the physics would.
function judge() {
  const R = { score: 0, speed: 20, boost: 0, time: 0, air: { spin: 0, flip: 0, grab: null }, combo: { points: 0, mult: 1, timer: 0, names: [] } };
  const bus = new Bus(), said = [], T = new Tricks(R, bus);
  bus.on('*', (name, data) => said.push({ name, ...data, event: name }));
  const wait = (secs, riding = true) => { for (let t = 0; t < secs; t += 1 / 60) T.tick(1 / 60, riding); };
  const hold = (id, secs, forward = false) => { for (let t = 0; t < secs; t += 1 / 60) T.grab(id, forward, 1 / 60); };
  const land = ({ half = 0, flips = 0, quality = 'clean', air = 2, wasSwitch = false, minor = false } = {}) => {
    R.air.spin = half * Math.PI; R.air.flip = flips * TAU;
    return T.land({ quality, air, height: 3, wasSwitch, minor });
  };
  return { R, T, said, wait, hold, land, heard: (event) => said.filter((e) => e.event === event) };
}

test('tricks are named the way riders name them', () => {
  const name = (o) => say(o).name;
  assert.equal(name({ half: 2, dir: -1 }), 'Frontside 360');                    // regular rider spinning left
  assert.equal(name({ half: 3, dir: 1 }), 'Backside 540');
  assert.equal(name({ half: 2, dir: 1, isSwitch: true }), 'Switch frontside 360'); // mirrored riding switch
  assert.equal(name({ flips: -1 }), 'Wildcat');
  assert.equal(name({ flips: 1 }), 'Tamedog');
  assert.equal(name({ flips: -1, half: 1, dir: 1 }), 'Backside rodeo 540');
  assert.equal(name({ flips: 1, half: 1, dir: -1 }), 'Frontside misty 540');
  assert.equal(name({ flips: -2, half: 2 }), 'Double cork 1080');
  assert.equal(name({ flips: -3, half: 2 }), 'Triple cork 1440');
  assert.equal(name({ flips: -1, grab: { id: 'indy', name: 'indy' } }), 'Wildcat indy');
  assert.equal(name({ flips: -1, isSwitch: true }), 'Switch wildcat');
  assert.equal(name({ grab: { id: 'melon', name: 'melon' } }), 'Melon grab');
  assert.equal(name({ grab: { id: 'method', name: 'method' } }), 'Method');
  assert.equal(name({ air: 2 }), 'Straight air');
  assert.match(say({ flips: -1, half: 2 }).detail, /^backflip with a full spin/); // and in plain English underneath
});

test('a trick says what was in it, for goals and lessons to count', () => {
  const j = judge(), last = () => { const { kind, flips, half, grab, isSwitch } = j.heard('trick').at(-1); return [kind, flips, half, grab, isSwitch]; };
  j.hold('melon', 0.4); j.land({ half: -1.9, flips: -1.05, wasSwitch: true });
  assert.deepEqual(last(), ['air', -1, 2, 'melon', true]);
  j.T.takeoff(); j.land({ flips: 2 }); assert.deepEqual(last(), ['air', 2, 0, null, false]);
  j.R.isSwitch = true; j.T.grind('box', { '50-50': 1 }, 1); assert.deepEqual(last(), ['grind', 0, 0, null, true]);
});

test('spins are rounded to the half turn that was landed', () => {
  const j = judge();
  assert.equal(j.land({ half: 1.93 }).name, 'Backside 360');
  assert.equal(j.land({ half: -3.08 }).name, 'Frontside 540');
});

test('bigger is worth disproportionately more, and so is better', () => {
  const worth = (o) => judge().land(o).points;
  const [half, full, two, three] = [1, 2, 4, 6].map((h) => worth({ half: h }));
  assert(full > 1.5 * half && two > 2 * full && three > 1.4 * two, `${half} ${full} ${two} ${three}`);
  assert(worth({ flips: 1 }) > worth({ half: 2 }), 'a flip beats a 360');
  assert(worth({ half: 2, quality: 'perfect' }) > worth({ half: 2 }));
  assert(worth({ half: 2, quality: 'sketchy' }) < worth({ half: 2 }));
  assert(worth({ half: 2, wasSwitch: true }) > worth({ half: 2 }));
  assert(worth({ half: 2, air: 3.5 }) > worth({ half: 2, air: 1.5 }));
});

test('a grab counts once it is really held, and holding on bones it out', () => {
  let j = judge();
  j.hold('indy', 0.1);
  assert.equal(j.land({ half: 2 }).name, 'Backside 360', 'a fumble is not a grab');
  for (const [id, tweaked] of [['indy', 'nose-boned indy'], ['melon', 'method'], ['mute', 'japan']]) {
    j = judge(); j.hold(id, 0.5);
    assert.equal(j.land({ half: 2 }).name, `Backside 360 ${id}`);
    j = judge(); j.hold(id, 1.1);
    assert.equal(j.land({ half: 2 }).name, `Backside 360 ${tweaked}`);
  }
  j = judge(); j.hold('tail', 0.6, true);
  assert.equal(j.land().name, 'Nose grab', 'leaning forward slides the hand to the nose');
});

test('a combo builds, waits out the air, then banks', () => {
  const j = judge();
  j.land({ half: 2 }); j.land({ flips: -1 }); j.T.near('tree', 0.5, 1, 25);
  const { points, mult } = j.R.combo;
  assert(mult > 1 && points > 0 && j.R.score === 0);
  j.wait(10, false);
  assert.equal(j.R.score, 0, 'nothing banks in the air');
  j.wait(2); assert.equal(j.R.score, 0);
  j.wait(0.6); assert.equal(j.R.score, points * mult);
  assert.equal(j.R.combo.points, 0);
  assert.deepEqual(j.heard('bank').map((e) => e.total), [points * mult]);
  assert(j.R.boost > 0, 'style fills the boost meter');
});

test('a crash costs the combo and nothing else', () => {
  const j = judge();
  j.land({ half: 4 }); j.wait(3);
  const banked = j.R.score;
  j.land({ flips: -2 }); j.T.crash();
  assert.equal(j.R.score, banked); assert.equal(j.R.combo.points, 0); assert.equal(j.heard('comboLost').length, 1);
  j.wait(5); assert.equal(j.R.score, banked);
});

test('the same trick over and over fades', () => {
  const j = judge(), p = [0, 1, 2, 3].map(() => j.land({ half: 2 }).points);
  assert(p[1] <= 0.55 * p[0] && p[2] <= 0.55 * p[1] && p[3] <= 0.6 * p[2], p.join(' '));
  j.T.grind('rail', { '50-50': 0.2, boardslide: 1 }, 1.2);
  j.T.grind('rail', { '50-50': 0.2, boardslide: 1 }, 1.2);
  const [a, b] = j.heard('trick').slice(-2);
  assert.equal(a.name, 'Boardslide rail'); assert(b.points <= 0.55 * a.points, 'and the points announced are the points given');
});

test('gates in a row are worth more and more, and a string without a miss has a name', () => {
  const j = judge(), row = (n) => Array.from({ length: n }, (_, i) => i + 1);
  const string = (of, missed = -1) => row(of).forEach((n) => { const g = { run: 0, i: n - 1, of, x: 1, y: 2, z: 3 }; if (n === missed) j.T.missGate(g); else j.T.gate(g, 0.5); j.wait(1.6); });
  string(8);
  let g = j.heard('gate'); const { points, mult } = j.R.combo;
  assert.deepEqual(g.map((e) => e.streak), row(8)); assert.deepEqual([g[0].run, g[0].of, g[0].x, g[0].y, g[0].z, g[0].side], [0, 8, 1, 2, 3, 0.5]);
  assert(g.every((e, i) => !i || e.points > g[i - 1].points), 'each a little more than the last');
  const [line] = j.heard('trick'); assert.equal(line.name, 'Clean line'); assert.equal(line.kind, 'gates'); assert.match(line.detail, /all eight gates/);
  assert.equal(points, g.reduce((sum, e) => sum + e.points, line.points)); assert.equal(j.heard('bank').length, 0, 'one after another they keep a combo alive');
  const flip = judge().land({ flips: -1, quality: 'perfect' }).points;
  assert(points < flip && line.points > g[7].points * 3, `${points} for all of it, ${flip} for one backflip`);
  assert(mult <= 2 && j.R.boost > 0.2, 'more flow than points');
  j.wait(1); assert.equal(j.heard('bank').length, 1, 'but not for long');

  string(5, 3); g = j.heard('gate').slice(8); // a miss breaks the row and nothing else
  assert.deepEqual(g.map((e) => e.streak), [9, 10, 1, 2]); assert.deepEqual(j.heard('gateMiss').map((e) => [e.run, e.i, e.of]), [[0, 2, 5]]);
  assert.equal(j.heard('trick').length, 1); assert.equal(j.heard('comboLost').length, 0);
  string(3); assert.equal(j.heard('trick').length, 2, 'the row goes on into the next string');
  j.T.crash(); string(2); assert.equal(j.heard('gate').at(-1).streak, 2, 'a fall ends it'); assert.equal(j.heard('trick').length, 2, 'two gates are no line');
  assert.equal(j.T.results().gates, 17);
  for (let i = 0; i < 30; i++) j.T.gate({ run: 1, i, of: 99, x: 0, y: 0, z: 0 }, 0);
  assert.equal(j.heard('gate').at(-1).points, 50, 'there is a most');
});

test('the multiplier stops at ten', () => {
  const j = judge();
  for (let i = 1; i < 20; i++) j.land({ half: i, flips: i % 3 });
  assert.equal(j.R.combo.mult, 10);
});

test('results add the last combo and hand out the right medal', () => {
  for (const [medal, score] of [[null, MEDALS.bronze - 1], ['bronze', MEDALS.bronze], ['silver', MEDALS.silver], ['gold', MEDALS.gold]]) {
    const j = judge(); j.R.score = score;
    assert.equal(j.T.results().medal, medal);
  }
  const j = judge(); j.land({ half: 2 }); j.land({ flips: 1 });
  const { points, mult } = j.R.combo, r = j.T.results();
  assert.equal(r.score, points * mult); assert.equal(r.bestTrick.name, 'Tamedog');
  assert.deepEqual(r.tricks.map((t) => t.points), r.tricks.map((t) => t.points).sort((a, b) => b - a), 'best first');
});

test('boostReady is said once, when the meter fills', () => {
  const j = judge();
  for (let i = 0; i < 40; i++) j.T.near('tree', 0.3, 1, 25);
  assert.equal(j.R.boost, 1); assert.equal(j.heard('boostReady').length, 1);
});
