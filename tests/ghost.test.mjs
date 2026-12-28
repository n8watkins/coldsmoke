// The ghost: whether it rides where the run was that it was taped from, by the same clock, and is gone when it should be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Ghost } from '../js/ghost.js';
import { dayLevel } from '../js/daily.js';
import { headOf } from '../js/wire.js';
import { blankState } from '../js/physics.js';
import { build, RIDERS } from '../tools/days.mjs';
import { taped } from './madeup.mjs';

const worlds = new Map(), stand = (n) => { if (!worlds.has(n)) worlds.set(n, build(dayLevel(n))); return worlds.get(n); };
// A game that only has somebody to draw: others.js with a list and nothing else.
function hill(world, more) {
  const dots = [], others = { list: [], made: 0, add(o) { others.made++; others.remove(o.id); const p = { R: blankState(), faint: 0, shown: true, posed: true, snow: {}, path: {}, ...o }; others.list.push(p); return p; }, remove(id) { others.list = others.list.filter((p) => p.id !== id); } };
  const game = { world, others, state: 'run', over: 0, trails: { forget() {} }, ui: { lobby: { dot: (id, d, colour) => dots.push([id, d, colour]) } }, ...more }; return { game, others, dots, ghost: game.ghost = new Ghost(game) };
}
const guest = (states, more) => ({ id: 'a', name: 'Maja', look: 2, gear: 'board', me: false, states, ...more }), FAR = [500, 0, 0];

// People-like riders on four mountains, one with trees, one with cliffs, one with rails, one with jumps, and two of them keep pressing the reset key.
const rides = (async () => {
  const out = [];
  for (const n of [20815, 20816, 20819, 20822]) for (const [who, seed, reset] of [['both', 1, 0], ['human', 1, 0], ['human', 2, 17], ['beginner', 1, 23]]) {
    const world = await stand(n), path = []; let next = reset, falls = 0, was = ''; const r = taped(world, { control: RIDERS[who](world, seed), look(R, ph) { path.push([R.time, ...R.pos, R.mode]); if (R.mode === 'crash' && was !== 'crash') falls++; was = R.mode; if (reset && R.time > next && R.mode !== 'finish') { next += reset; ph.respawn(R.d, true); } } });
    assert(r.result, `${who} gets down day ${n}`); out.push({ n, who, world, path, falls, ...r });
  }
  return out;
})();

test('it rides where the run was, through falls and through being put back on its feet', async () => {
  const off = []; let falls = 0;
  for (const { world, path, states, falls: f } of await rides) {
    const { game, ghost, others } = hill(world); falls += f; ghost.bring(guest(states)); ghost.start(); const [who] = others.list, R = { ...blankState(), pos: FAR }; let was = 0;
    for (const [t, x, y, z] of path) { R.time = t; ghost.step(t - was, R, game); was = t; const P = who.R.pos; if (-z > 60) off.push(Math.hypot(P[0] - x, P[1] - y, P[2] - z)); }
  }
  off.sort((a, b) => a - b); const at = (k) => off[Math.floor(k * (off.length - 1))]; assert(falls > 8, `${falls} falls`); assert(at(0.5) < 0.05, `${at(0.5)} m`); assert(at(0.99) < 0.5, `${at(0.99)} m`);
});
test('the board has nothing to say against an honest tape, whatever the screen', async (t) => {
  const board = await import('../js/standings.js').catch(() => null); if (!board) return t.skip('js/standings.js is not here yet');
  const fair = async (states, { score, time }, of) => { const back = await board.unpack(await board.pack(states)); assert.equal(board.doubts(back, { score, time: Math.round(time * 100) / 100 }), '', of); };
  for (const { n, who, states, result } of await rides) await fair(states, result, `${who} on day ${n}`);
  for (const hz of [30, 60, 144]) { const world = await stand(20822); for (const who of ['both', 'human']) { const { states, result } = taped(world, { control: RIDERS[who](world, 2), dt: 1 / hz }); await fair(states, result, `${who} at ${hz} Hz`); } }
});
test('the tape: four states a second from the gate to the very moment on the line, at any frame rate', async () => {
  const world = await stand(20815);
  for (const hz of [20, 30, 60, 144]) {
    const { states, result } = taped(world, { dt: 1 / hz }), at = states.map((D) => headOf(D).at), gaps = at.slice(1).map((t, i) => t - at[i]); assert(at[0] < 60); assert.equal(at.at(-1), Math.round(result.time * 1000)); assert(Math.abs(states.length - result.time * 4) < result.time * 0.4, `${states.length} at ${hz} Hz`);
    assert(Math.min(...gaps.slice(0, -1)) > 100 && Math.min(...gaps) >= 50 - 1 && Math.max(...gaps) < 400, `${Math.min(...gaps)} to ${Math.max(...gaps)} ms at ${hz} Hz`);
  }
  { const g = new Ghost({}), R = blankState(); g.start(); for (R.time = 0; R.time < 1.01; R.time += 0.01) g.take(R); const last = headOf(g.tape.at(-1)).at, n = g.tape.length; R.time = last / 1000 + 0.03; const all = g.end(R).map((D) => headOf(D).at); assert.equal(all.length, n, 'two states 30 ms apart are one'); assert.equal(all.at(-1), last + 30); }
  const g = new Ghost({}), R = blankState(); g.start(); for (R.time = 0; R.time < 2000; R.time += 0.25) g.take(R); assert(g.end(R).length <= 480 * 4 + 2, 'whoever sits down for an hour does not fill the memory'); const { length } = g.tape; R.time += 9; g.take(R); assert.equal(g.tape.length, length, 'and after the line nothing is added');
});
test('it goes by the clock of the ride: it stands while that stands, runs on when that has stopped at the line, and starts again with it', async () => {
  const world = await stand(20815), { states } = taped(world, { seed: 1 }), end = headOf(states.at(-1)).at / 1000, { game, ghost, others, dots } = hill(world), R = { ...blankState(), pos: FAR }, DT = 1 / 60; ghost.bring(guest(states)); ghost.start(); const [who] = others.list, d = () => who.R.d;
  const until = (t) => { for (; R.time < t; R.time += DT) ghost.step(DT, R, game); }; ghost.step(DT, R, game); const gate = d(); until(30); const there = d(); assert(there > gate + 300); assert(who.shown); assert.equal(who.faint, 0.35); assert.equal(who.solid, false); assert.deepEqual([dots.at(-1)[0], dots.at(-1)[2]], ['ghost', '#ffffff']);
  for (let i = 0; i < 60; i++) ghost.step(DT, R, game); assert(d() - there < 1, 'nobody waits for it, and it waits for you');
  until(end - 3); game.over = 0.01; const near = d(); for (let i = 0; i < 60 * 2.5; i++) ghost.step(DT, R, game); assert(d() > near + 20, 'you are down, and it comes in'); assert.equal(who.faint, 0.35);
  let last = d(), least = 1e9, faint = 0; const fast = who.R.speed; let slow = fast; for (let i = 0; i < 60 * 1.8; i++) { ghost.step(DT, R, game); if (!who.shown) break; least = Math.min(least, d() - last); last = d(); assert(who.faint >= faint, 'fading'); faint = who.faint; slow = who.R.speed; assert(Math.abs(who.R.pos[1] - who.R.groundY) < 0.6, 'on the snow'); } assert(least > 0.05, `it slides out over the line, and does not freeze on it: ${least} m`); assert(slow < fast * 0.6, `${slow} m/s of ${fast}`); assert.equal(who.shown, false); assert.equal(dots.at(-1)[1], null);
  game.over = 0; R.time = 0; ghost.start(); ghost.step(DT, R, game); assert(Math.abs(d() - gate) < 0.1 && who.shown, 'and once more from the gate'); assert.equal(others.made, 1);
  game.state = 'title'; ghost.step(DT, R, game); assert.equal(who.shown, false); assert.equal(dots.at(-1)[1], null);
});
test('at the gate it stands beside you, and where you two come together it makes room', async () => {
  const world = await stand(20815), { states } = taped(world, { seed: 1 }), { game, ghost, others } = hill(world), me = blankState(), path = []; taped(world, { seed: 1, look: (R) => path.push([R.time, ...R.pos]) }); ghost.bring(guest(states)); ghost.start(); const [who] = others.list; let thin = 1;
  for (const [t, x, y, z] of path) { me.time = t; me.pos = [x, y, z]; ghost.step(1 / 60, me, game); const P = who.R.pos; if (-z < 12) { assert(Math.abs(P[0] - x - 1.9) < 0.1 && Math.abs(P[2] - z) < 0.1, `${P[0] - x} m`); assert(who.faint < 0.6); assert(Math.abs(P[1] - y - world.heightAt(P[0], P[2]) + world.heightAt(x, z)) < 0.1); } else if (-z > 80) thin = Math.min(thin, who.faint); }
  assert(thin > 0.85, `the same run all the way down, and next to nothing of it is left: ${thin}`);
});
test('nobody comes along without a tape, and a body is only made for somebody new', async () => {
  const world = await stand(20815), { states } = taped(world), { game, ghost, others, dots } = hill(world), R = { ...blankState(), pos: FAR };
  for (const g of [null, guest([]), guest(null)]) { ghost.bring(g); ghost.start(); ghost.step(1 / 60, R, game); assert.equal(others.list.length, 0); } assert.equal(dots.length, 0);
  ghost.bring(guest(states)); ghost.bring(guest(states)); assert.equal(others.made, 1); assert.equal(others.list[0].name, 'Maja'); assert.equal(others.list[0].snow, null, 'the snow it throws would hide what comes'); ghost.bring(guest(states, { me: true })); assert.equal(others.list[0].name, 'You'); ghost.bring(guest(states, { name: '' })); assert.equal(others.list[0].name, 'Somebody'); assert.equal(others.list.length, 1);
  others.list = []; ghost.bring(guest(states, { name: '' })); assert.equal(others.list.length, 1, 'the picture was built anew, and the figure went with it'); ghost.bring(null); assert.equal(others.list.length, 0); ghost.step(1 / 60, R, game);
});
test('a tape with something broken in it is ridden as far as it makes sense', async () => {
  const world = await stand(20815), { states } = taped(world), { game, ghost, others } = hill(world), R = { ...blankState(), pos: FAR }; for (let i = 100; i < 104; i++) states[i].setFloat32(8, NaN, true); ghost.bring(guest(states)); ghost.start(); for (R.time = 0; R.time < 40; R.time += 1 / 60) { ghost.step(1 / 60, R, game); assert(others.list[0].R.pos.every(Number.isFinite)); }
});

// ---- What the game does with it ---------------------------------------------------------------------------------------------------------
// The game without a page, a picture or a sound: only who is on the hill, and when.
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : nothing), apply: () => nothing, construct: () => nothing, set: () => true });
class Bell { constructor() { this.port1 = {}; this.port2 = { postMessage: () => setImmediate(() => this.port1.onmessage()) }; } } // Node's own one would keep this file from ending
const theGame = async () => { Object.assign(globalThis, { document: { createElement: () => nothing, addEventListener() {} }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), innerWidth: 960, innerHeight: 540, MessageChannel: Bell }); return (await import('../js/game.js')).Game; };

test('whoever arrives after they have dropped in still rides beside them, for the first five seconds', async () => {
  const Game = await theGame(), world = await stand(20815), { states } = taped(world, { seed: 1 }), DT = 1 / 60;
  const ride = (more) => { const s = hill(world), R = { ...blankState(), pos: FAR }, book = { n: 20815, had: null, ghost() { return this.had; } }, g = Object.assign(Object.create(Game.prototype), { state: 'run', loaded: true, level: { day: 20815 }, ui: {}, over: 0, R, book, ghost: s.ghost, together: {}, ...more }); s.ghost.bring(null); s.ghost.start(); return { ...s, g, R, book, go(t) { for (; R.time < t; R.time += DT) s.ghost.step(DT, R, s.game); } }; };
  const early = hill(world), E = { ...blankState(), pos: FAR }; early.ghost.bring(guest(states)); early.ghost.start(); for (E.time = 0; E.time < 9; E.time += DT) early.ghost.step(DT, E, early.game);
  const s = ride(); s.go(4.5); s.g.heard(); assert.equal(s.others.list.length, 0, 'news of something else'); s.book.had = guest(states); s.g.heard(); assert.equal(s.others.list[0]?.name, 'Maja'); s.go(9); assert(s.others.list[0].shown); assert(Math.abs(s.others.list[0].R.d - early.others.list[0].R.d) < 0.5, 'as far down as if it had been there from the gate'); s.g.heard(); assert.equal(s.others.made, 1, 'and only once');
  for (const [why, more, t] of [['too late', {}, 5.1], ['down already', { over: 0.1 }, 1], ['in a pause', { state: 'pause' }, 1], ['on a level', { level: {} }, 1], ['on yesterday\'s mountain', { level: { day: 20814 } }, 1], ['in a room', { together: { on: true } }, 1]]) { const o = ride(more); o.go(t); o.book.had = guest(states); o.g.heard(); assert.equal(o.others.list.length, 0, why); }
});

test('while the mountain of the day is warmed up there is somebody on a board and somebody on skis, and afterwards nobody', async () => {
  const Game = await theGame(), { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => nothing, addEventListener() {} }); const world = await stand(20815);
  for (const [level, there, want] of [[{ day: 20815 }, [], ['board', 'ski']], [{ day: 20815 }, ['somebody'], ['somebody']], [{}, [], []]]) {
    const { others } = hill(world), seen = new Set(); for (const id of there) others.add({ id, name: id }); const g = Object.assign(Object.create(Game.prototype), { level, world, others, R: blankState(), demo: nothing, demoBus: nothing, trails: nothing, rider: nothing, signs: nothing, props: nothing, particles: {}, crown: nothing, chase: nothing, view: { resize() {}, cond: {} }, fresh() {}, life: [{ warm() { for (const p of others.list) seen.add(p.id === 'somebody' ? p.id : p.R.gear); assert(others.list.every((p) => p.name)); } }], paint() {} });
    g.particles = { ...nothing, update() {}, chunks: {} }; await g.warm(); assert.deepEqual([...seen], want); assert.deepEqual(others.list.map((p) => p.id), there);
  }
});
