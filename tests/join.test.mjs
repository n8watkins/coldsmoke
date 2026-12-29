// What came of putting the repairs together with the skis, the wardrobe and the prizes: nothing of the player's gets lost, and one is not
// won by way of the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../js/bus.js';
import { Earn } from '../js/earn.js';
import { Goals } from '../js/goals.js';
import { hardness, SEEN } from '../js/judges.js';
import { marks } from '../js/keep.js';
import { LEVELS } from '../js/levels.js';
import { PRIZES, READY, readLook, packLook, readyOf } from '../js/looks.js';
import { Tricks } from '../js/tricks.js';
import { blankState } from '../js/physics.js';

globalThis.matchMedia ||= () => ({ matches: false });
const { Game } = await import('../js/game.js');

const copy = (x) => JSON.parse(JSON.stringify(x));
const storage = (all = {}) => ({ all: copy(all), get(k, d) { return this.all[k] === undefined || this.all[k] === null ? d : copy(this.all[k]); }, set(k, v) { this.all[k] = copy(v); } });
// As much of a tab as knows about settings.
const tab = (store) => { const g = { store, tidy: Game.prototype.tidy, save: Game.prototype.save }; g.settings = g.tidy(store.get('settings', {})); g.had = marks(g.settings); return g; };
const earn = (store, more) => { const bus = new Bus(), e = new Earn({ bus, store, ...more }); e.start({ idle: 0, score: 0 }); return { bus, e }; };
const times = (n, f) => { for (let i = 0; i < n; i++) f(i); };

const MIX = { ...READY[0].look, main: 'pine', head: 'beanie', trail: 'rose' };
// Settings as each version has written them, first to last.
const SHAPES = [
  { quality: 'high', music: 0.3, effects: 0.5, muted: true },
  { quality: 'auto', music: 0.7, effects: 0.8, muted: false, outfit: 2 },
  { quality: 'low', music: 0, effects: 1, muted: false, outfit: 3, keys: false, seed: 42, condition: 'dawn' },
  { quality: 'auto', auto: 'medium', music: 0.7, effects: 0.8, muted: false, station: 'thaw', outfit: 1, keys: true, seed: 7, condition: 'aurora' },
  { quality: 'medium', music: 0.7, effects: 0.8, muted: false, station: 'thaw', outfit: 1, gear: 'ski', keys: true, seed: 7, condition: 'bluebird' },
  { quality: 'high', music: 0.7, effects: 0.8, muted: false, station: 'thaw', gear: 'ski', keys: true, seed: 7, condition: 'bluebird', look: MIX, own: packLook(MIX) },
  { quality: 'high', music: 0.7, effects: 0.8, muted: false, station: 'thaw', gear: 'ski', keys: true, seed: 7, condition: 'bluebird', look: MIX, dial: 'bolts', heard: { bolts: 'bolts' }, been: ['front', 'bolts'], shuffle: true },
];
test('settings of every earlier version are read, written and read again without loss', () => {
  for (const old of SHAPES) {
    const store = storage({ settings: old }), g = tab(store), want = readLook(old.look ?? old.outfit);
    const same = (s) => { for (const k in old) if (k !== 'outfit') assert.deepEqual(s[k], old[k], `${k} of ${JSON.stringify(old)}`); assert.deepEqual(s.look, want); assert(!('outfit' in s)); };
    same(g.settings); g.save(); if (old.look) same(store.all.settings); same(tab(store).settings);
    g.settings.keys = !g.settings.keys; g.save(); g.save(); const again = tab(store).settings; assert.equal(again.keys, g.settings.keys); assert.deepEqual(again.look, want); assert.equal(again.own, old.own); assert.equal(again.gear, old.gear ?? 'board'); assert.equal(again.dial, old.dial ?? 'all');
  }
  assert.equal(readyOf(readLook(MIX)), -1);
  for (const bad of [null, 5, 'x', [], { look: 7, own: 3, gear: 9, station: {} }, { outfit: 'red', own: packLook(READY[1].look) }]) { const s = tab(storage({ settings: bad })).settings; assert.deepEqual(s.look, readLook(s.look)); assert.equal(s.gear, 'board'); assert.equal(s.dial, 'all'); assert(!('own' in s)); }
  const later = storage({ settings: { ...SHAPES[5], nickname: 'Yeti' } }), g = tab(later); g.settings.music = 0.1; g.save(); assert.equal(later.all.settings.nickname, 'Yeti'); // from a version yet to come
});

test('two tabs: what one of them sets, the other one leaves alone', () => {
  const store = storage({ settings: SHAPES[5] }), a = tab(store), b = tab(store), look = READY[2].look;
  a.settings.look = look; a.settings.gear = 'board'; a.save();
  b.settings.music = 0.2; b.save(); assert.deepEqual(store.all.settings.look, look); assert.equal(store.all.settings.gear, 'board'); assert.equal(store.all.settings.music, 0.2);
  a.settings.station = 'front'; a.save(); assert.equal(store.all.settings.music, 0.2);
  b.settings.gear = 'board'; b.save(); b.settings.gear = 'ski'; b.save(); assert.equal(store.all.settings.gear, 'ski'); // the last word counts
});

test('two tabs: no prize is lost, whoever writes last', () => {
  const store = storage({ prizes: { n: { 'joy.bow': 1, 'from.later': 4 }, won: ['joy.flip', 'from.later'], fresh: [] } }), a = earn(store), b = earn(store);
  a.bus.emit('finish', { topSpeed: 1 }); assert(a.e.has('head.beanie'));
  times(10, () => b.bus.emit('crash')); assert(b.e.has('joy.angel')); b.bus.emit('finish', { topSpeed: 1 });
  a.bus.emit('finish', { topSpeed: 1 });
  for (const k of ['joy.flip', 'head.beanie', 'joy.angel', 'from.later']) assert(store.all.prizes.won.includes(k), k);
  const c = earn(store).e; for (const k of ['joy.flip', 'head.beanie', 'joy.angel']) assert(c.has(k), k);
  assert(c.fresh.includes('joy.angel')); assert.equal(store.all.prizes.n['from.later'], 4);
  c.look(); assert.deepEqual(earn(store).e.fresh, []); c.save(); assert.deepEqual(store.all.prizes.fresh, []); // seen is seen
});

test('what the autopilot does wins nothing, and what the player had is still there', () => {
  const had = { n: { 'joy.bow': 2 }, won: ['joy.flip'], fresh: ['joy.flip'] }, store = storage({ prizes: had }), { bus, e } = earn(store, { watched: true });
  times(12, () => { bus.emit('crash'); bus.emit('finish', { topSpeed: 90 }); }); times(20, (i) => e.update({ rest: 'sit', restT: i }));
  assert.deepEqual(e.won, ['joy.flip']); assert.deepEqual(store.all.prizes, had);
});

test('on a run that never ends the speed counts for the prize, although nobody finishes it', () => {
  const store = storage(), { bus, e } = earn(store); bus.emit('enough', { topSpeed: 35 }); assert(!e.has('deck.comet'));
  bus.emit('enough', { topSpeed: 37 }); assert(e.has('deck.comet')); assert(store.all.prizes.won.includes('deck.comet')); assert(!e.has('head.beanie'), 'that one is for a finish');
});

test('R spoils a clean run for the prize as it does for the goal; being put back by the game does not', () => {
  const won = (e) => { const t = earn(storage()); t.bus.emit('respawn', e); t.bus.emit('finish', { topSpeed: 1 }); return t.e.has('head.beanie'); };
  assert(!won({ asked: true })); assert(won({ asked: false })); assert(won({}));
});

test('trees that go by on their own count for no prize, any more than for the goal', () => {
  const bus = new Bus(), e = new Earn({ bus, store: storage() }), R = { idle: 99, score: 0 }, p = PRIZES.find((q) => q.key === 'cut.check'); e.start(R);
  times(80, () => bus.emit('near', { what: 'tree' })); assert.equal(e.at(p), 0);
  R.idle = 0.5; times(60, () => bus.emit('near', { what: 'tree' })); assert(e.has('cut.check'));
});

test('sliding a rail the easy way is no trick on skis either, for the goal and for the judges', () => {
  const level = LEVELS.find((l) => l.goals.some((g) => g.kind === 'grind'));
  for (const gear of ['board', 'ski']) {
    const bus = new Bus(), R = blankState(), told = [], tricks = new Tricks(R, bus), goals = new Goals(bus), i = level.goals.findIndex((g) => g.kind === 'grind');
    R.gear = gear; bus.on('trick', (e) => told.push(e)); goals.set(level.goals, [], null); goals.start(R);
    const at = () => goals.list[i].s.at;
    times(3, () => tricks.grind('log', { '50-50': 1, boardslide: 0, nosepress: 0, tailpress: 0 }, 1)); assert.equal(at(), 0, gear);
    tricks.grind('log', { '50-50': 0, boardslide: 1, nosepress: 0, tailpress: 0 }, 1); assert.equal(at(), 1, gear);
    assert(hardness(told[0]) < hardness(told[3])); assert.deepEqual(SEEN(told[0]), ['rail']); assert.deepEqual(SEEN(told[3]), ['rail sideways']);
  }
});

test('the judges see two sides to turn to on skis as well', () => {
  // Through the ride's own scoring, because it is the trick that says which way it went: on skis the name does not tell riding switch apart.
  const seen = (gear, dir, more = {}) => {
    const bus = new Bus(), R = blankState(), tricks = new Tricks(R, bus); let told = null; R.gear = gear; bus.on('trick', (e) => { told = e; });
    R.air.spin = dir * 2 * Math.PI; tricks.land({ quality: 'clean', air: 2, height: 3, wasSwitch: false, ...more }); return SEEN(told);
  };
  for (const gear of ['board', 'ski']) {
    assert.notDeepEqual(seen(gear, 1), seen(gear, -1), gear); assert.deepEqual(seen(gear, 1), seen(gear, 1, { air: 1.8 }), gear);
    assert.equal(seen(gear, 1, { wall: 1 })[0], 'uphill', gear); assert.notEqual(seen(gear, 1, { wasSwitch: true })[0], seen(gear, 1)[0], gear);
  }
  for (const dir of [-1, 1]) for (const wasSwitch of [false, true]) for (const wall of [-1, 0, 1]) assert.deepEqual(seen('ski', dir, { wasSwitch, wall }), seen('board', dir, { wasSwitch, wall }));
});
