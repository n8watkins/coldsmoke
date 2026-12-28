// The station wheel: which stations are on the ring and in what order, going round it, pointing at it, a press of the radio's button
// against a hold, and the player's own songs on their shelf.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const heard = {}, listen = (name, fn) => { (heard[name] ||= []).push(fn); };
let clock = 0, frame = null;
Object.assign(globalThis, { matchMedia: () => ({ matches: false }), addEventListener: listen, requestAnimationFrame(fn) { frame = fn; }, document: { hidden: false, addEventListener() {}, hasFocus: () => true, activeElement: null } });
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [], language: 'en-US' }, configurable: true });
const { Input } = await import('../js/input.js');
const { Shelf } = await import('../js/radio.js');
const { STATIONS } = await import('../js/stations.js');
const { ringOf, spot, aimed, around } = await import('../js/wheel.js');

test('the ring holds the music, in the order of the dial; no music and your own songs stand apart', () => {
  const ids = ringOf(STATIONS).map((s) => s.id);
  assert.deepEqual(ids, STATIONS.map((s) => s.id).filter((id) => id !== 'none' && id !== 'own'));
  assert.ok(ids.length >= 5);
});
test('going round it wraps at both ends, also from a place that is not on it', () => {
  const ids = ['a', 'b', 'c'];
  assert.equal(around(ids, 'c', 1), 'a'); assert.equal(around(ids, 'a', -1), 'c'); assert.equal(around(ids, 'b', 1), 'c');
  assert.equal(around(ids, 'none', 1), 'a'); assert.equal(around(ids, 'own', -1), 'c');
});
test('whoever points at a plate gets that plate, with five on the ring and with eleven', () => {
  for (const n of [5, 11]) for (let i = 0; i < n; i++) {
    const [x, y] = spot(i, n);
    assert.equal(aimed(x * 100, y * 100, n), i, `${i} of ${n}`);
    assert.equal(aimed(x * 420, y * 240, n, 50, 420 / 240), i, `${i} of ${n}, on a flat ring`);
  }
  assert.equal(aimed(3, -2, 5, 50), null, 'still in the middle'); assert.equal(aimed(0, 0, 5), null);
  assert.deepEqual(spot(0, 5).map((v) => Math.round(v * 100) + 0), [0, -100], 'the first is at the top');
  assert.ok(spot(1, 5)[0] > 0, 'and they go round clockwise');
});

function player() {
  for (const k in heard) delete heard[k];
  const input = new Input({ addEventListener() {} }), said = [];
  input.onDial = (...a) => said.push(a);
  const fire = (type, more) => { for (const fn of heard[type] || []) fn({ type, preventDefault() {}, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, ...more }); };
  const t = { code: 'KeyT', key: 't' };
  return { input, said, fire, down: (more) => fire('keydown', { ...t, ...more }), up: () => fire('keyup', t), taps: () => [...input.poll().pressed] };
}

test('a press of T is the next station when it comes up, a hold is the wheel, on the ride and in a menu', (c) => {
  c.mock.timers.enable({ apis: ['setTimeout'] });
  for (const menu of [false, true]) {
    const { input, said, down, up, taps } = player(), cmds = []; if (menu) input.menu = (cmd) => cmds.push(cmd);
    down(); c.mock.timers.tick(200); assert.deepEqual(taps(), [], 'nothing while it is down'); up(); assert.deepEqual(taps(), ['radio']); assert.deepEqual(said, []);
    down(); down({ repeat: true }); c.mock.timers.tick(301); down({ repeat: true }); assert.deepEqual(said, [[true, 'key']]); up(); assert.deepEqual(said.splice(0).at(-1), [false, 'key', true]); assert.deepEqual(taps(), [], 'a hold is no press');
    assert.deepEqual(cmds, []);
  }
});
test('the wheel coming up does not end the hold, and looking away does, without a pick', (c) => {
  c.mock.timers.enable({ apis: ['setTimeout'] });
  const { input, said, fire, down, up, taps } = player();
  down(); c.mock.timers.tick(100); input.menu = () => {}; c.mock.timers.tick(250); assert.deepEqual(said, [[true, 'key']]); input.menu = null; assert.equal(said.length, 1);
  fire('blur'); assert.deepEqual(said.at(-1), [false, 'key', false]); up(); assert.equal(said.length, 2);
  down(); fire('blur'); c.mock.timers.tick(500); up(); assert.equal(said.length, 2); assert.ok(!taps().includes('radio'), 'nor a press');
});
test('R3 on a pad does the same on the ride, its other stick does not look back meanwhile, and in a menu it asks for the wheel at once', (c) => {
  c.mock.timers.enable({ apis: ['setTimeout'] });
  const { input, said, taps } = player();
  const pad = (down, axes = [0, 0, 0, 0]) => { const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 11 && down, value: i === 11 && down ? 1 : 0 })); navigator.getGamepads = () => [{ connected: true, mapping: 'standard', index: 0, buttons, axes, timestamp: ++clock }]; for (const fn of heard.gamepadconnected) fn({}); clock += 40; };
  try {
    pad(true); assert.deepEqual(taps(), []); pad(false); assert.deepEqual(taps(), ['radio']);
    pad(true); input.poll(); c.mock.timers.tick(301); pad(true, [0, 0, 1, 0]); const out = input.poll(); assert.ok(!out.back, 'it points, it does not look'); assert.deepEqual(input.stick, [1, 0]); assert.deepEqual(said, [[true, 'pad']]); pad(false); input.poll(); assert.deepEqual(said.at(-1), [false, 'pad', true]);
    const cmds = [], aimed = []; input.menu = (cmd) => cmds.push(cmd); pad(true); frame(); pad(false); frame(); assert.deepEqual(cmds, ['radio']);
    input.aim = (x, y) => aimed.push([x, y]); clock += 500; pad(false); frame(); pad(false, [0.9, 0, 0, 0]); frame(); assert.deepEqual(aimed, [[0.9, 0]]); assert.deepEqual(cmds, ['radio'], 'the stick points, it does not step');
    input.menu = () => {}; assert.equal(input.aim, null, 'the next menu starts without');
  } finally { navigator.getGamepads = () => []; input.menu = null; }
});

const file = (name, type = 'audio/mpeg') => ({ name, type });
test('the shelf: more is added, one is taken down, back and forth wraps, and what plays plays on', () => {
  const shelf = new Shelf(), played = []; shelf.play = function () { this.playing = true; played.push(this.title); }; shelf.halt = () => {};
  assert.equal(shelf.fill([file('one.mp3'), file('two_b.mp3'), file('notes.txt', 'text/plain')]), 2); shelf.play();
  assert.equal(shelf.add([file('three.ogg'), file('x.pdf', 'application/pdf')]), 1); assert.deepEqual(shelf.names, ['one', 'two b', 'three']); assert.equal(shelf.title, 'one');
  shelf.next(-1); assert.equal(shelf.title, 'three'); shelf.next(1); assert.equal(shelf.title, 'one');
  shelf.jump(2); assert.equal(shelf.title, 'three'); assert.equal(shelf.on, 2);
  shelf.drop(0); assert.equal(shelf.title, 'three', 'one before it is gone, and it plays on'); assert.equal(shelf.on, 1); assert.equal(played.at(-1), 'three');
  shelf.drop(1); assert.equal(shelf.title, 'two b', 'the one playing is gone, and the next comes on');
  shelf.drop(0); assert.equal(shelf.playing, false); assert.equal(shelf.on, -1); assert.equal(shelf.title, '');
});
test('the shelf shuffled: all of them once, whatever is added on the way', () => {
  const shelf = new Shelf(); shelf.play = function () { this.playing = true; }; shelf.halt = () => {}; shelf.shuffle = true;
  shelf.fill([1, 2, 3, 4].map((n) => file(`${n}.mp3`))); shelf.play(); shelf.add([file('5.mp3'), file('6.mp3')]);
  assert.deepEqual([...shelf.order].sort(), [0, 1, 2, 3, 4, 5]); assert.equal(shelf.at, 0);
});
