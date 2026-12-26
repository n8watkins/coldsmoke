// What the game makes of a room when things come at a bad moment: while the picture is being built afresh, after the game has stopped, from a
// link to a level. The room itself and the line to it are in net.test.mjs. Also that everything a ride can say gets over the wire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, slate, write, read, N } from '../js/wire.js';
import { blankState } from '../js/physics.js';
import { SKI_TRICKS } from '../js/gear.js';
import { JOYS } from '../js/party.js';
import { Together } from '../js/together.js';
import { Bus } from '../js/bus.js';
import { levelOf } from '../js/levels.js';
globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} });
const { Game } = await import('../js/game.js'); // some of what it brings along looks at the page at once

test('every grab, rail, style and celebration there is gets over the wire as itself', () => {
  const D = slate(), V = new Float64Array(N), over = (put, get) => { const R = blankState(), O = blankState(); put(R); write(D, R, 1, 1000); assert(read(D, V)); FIELDS.forEach((f, i) => f.put(O, V[i])); return get(O); };
  const grabs = new Set([...Object.keys(SKI_TRICKS.grabs), ...Object.values(SKI_TRICKS.grabs).map((g) => g.tweakId).filter(Boolean)]); // the same ones as on a board
  for (const id of grabs) assert.equal(over((R) => { R.air.grab = { id, name: '', t: 1, tweak: 0.5 }; }, (O) => O.air.grab?.id), id);
  for (const style of Object.keys(SKI_TRICKS.styles)) assert.equal(over((R) => { R.grind.style = style; }, (O) => O.grind.style), style);
  for (const kind of ['rail', 'kink', 'box', 'rainbow', 'log']) assert.equal(over((R) => { R.grind.kind = kind; }, (O) => O.grind.kind), kind);
  for (const joy of Object.keys(JOYS)) assert.equal(over((R) => { R.joy = joy; }, (O) => O.joy), joy);
});

// A game that only writes down what it was told to do, and a line that writes down what went over it.
const person = (id, more) => ({ id, slot: id - 1, name: 'P' + id, look: 0, gear: 'board', ready: false, on: 0, here: true, odd: false, ...more });
const room = (n = 0, more) => ({ code: 'BCDF', host: 2, hill: { n: 1, level: 'old-growth', seed: 23, light: 'dawn' }, run: { n, hill: 1 }, table: [], people: [person(1), person(2)], ...more });
function stage(more) {
  Object.assign(globalThis, { location: { hostname: 'localhost', port: '8787', host: 'localhost:8787', protocol: 'http:', origin: 'http://localhost:8787', pathname: '/', search: '', href: 'http://localhost:8787/' }, history: { replaceState() {} }, self: globalThis, top: globalThis, addEventListener() {} });
  globalThis.document ||= { hidden: false, addEventListener() {} };
  const log = [], sent = [], say = (what) => (...a) => { log.push([what, ...a]); }, lobby = new Proxy({}, { get: (_, k) => say('lobby.' + k) }), others = { list: [], add(o) { log.push(['add', o.id]); const w = { ...o, dress() {}, call() {} }; this.list.push(w); return w; }, remove() {} };
  const level = levelOf('old-growth'), g = { ui: { lobby, note: say('note'), sound() {} }, bus: new Bus(), store: { get: (k, d) => d, set() {} }, query: new URLSearchParams(), settings: { gear: 'board', seed: 5, condition: 'dawn' }, others,
    level, seed: 23, condition: { id: 'dawn' }, state: 'title', busy: false, raising: false, ready: true, nextUp: () => levelOf('first-tracks'), card: (l) => ({ id: l.id }), mountainOf: () => '',
    choose: say('choose'), drop: say('drop'), bank: say('bank'), title() { log.push(['title']); this.state = 'title'; }, brief(l) { log.push(['brief', l.id]); this.state = 'brief'; }, ...more };
  const t = g.together = new Together(g); t.vouch = () => {}; Object.assign(t.net, { text: (m) => sent.push(m.t), enter(code, me) { this.me = me; }, live: true, on: true, id: 1, code: 'BCDF' });
  const hear = (r) => { t.net.room = r; t.heard(r); }, did = (what) => log.filter((l) => l[0] === what).length;
  return { g, t, hear, log, sent, did };
}

test('graphics lost on the hill: the others hear of it at once, and a new run waits until there is a picture', () => {
  const { g, t, hear, log, sent, did } = stage(); hear(room()); assert.equal(did('add'), 1); g.state = 'run'; t.n = 1; sent.length = log.length = 0;
  t.off(); assert.deepEqual(sent, ['off']); g.busy = true; g.state = 'boot'; g.others.list.length = 0;
  hear(room(1, { people: [person(1), person(2), person(3)] })); t.go({ n: 2, at: 0 }); hear(room(2, { people: [person(1), person(2, { on: 2 }), person(3)] }));
  for (const what of ['add', 'drop', 'brief', 'title', 'choose']) assert.equal(did(what), 0, what);
  t.setWorld(); assert.equal(did('add'), 2, 'both stand on the new mountain'); g.busy = false; t.home(); assert.equal(did('brief'), 1); assert.equal(did('drop'), 0);
  assert(t.view().late, 'and there is a way after the others');
});
test('a room that ends while the picture is built is told of once there is one', () => {
  const { g, t, hear, log, did } = stage(); hear(room()); g.busy = true; g.state = 'boot'; log.length = 0;
  t.net.on = false; t.net.room = null; t.over('over'); assert.equal(log.length, 0);
  g.busy = false; t.home(); assert.equal(did('title') > 0, true); assert.equal(did('lobby.ask'), 1); assert.equal(t.ended, null); assert.equal(t.riders.size, 0);
});
test('a mountain that goes up behind the briefing holds nobody back', () => {
  const { g, t, hear, did } = stage(); hear(room()); Object.assign(g, { busy: true, raising: true, ready: false }); t.go({ n: 1, at: 0 }); assert.equal(g.eager, true); assert.equal(did('drop'), 0);
});

test('once the game has stopped nothing brings it back, and the place in the room is kept', async () => {
  const { g, t, hear } = stage(); hear(room()); t.n = 1; let bye = 0, touched = 0; const kept = []; t.net.leave = () => { bye++; }; t.net.keep = { set: (c, k) => kept.push(k) };
  const was = console.error; console.error = () => {}; g.audio = { setMuted() {}, unlock() { touched++; } }; g.ui.error = () => {};
  try { Game.prototype.fail.call(g, Object.assign(new Error('gone'), { plain: true })); } finally { console.error = was; }
  assert.deepEqual([g.stopped, t.net.on, t.net.live, t.on, t.n, bye, kept.length], [true, false, false, false, 0, 0, 0]);
  for (const name of ['start', 'join', 'lobby', 'together', 'again']) await Game.prototype.action.call(g, name); assert.equal(touched, 0);
});

test('a room opens with the level that is on the page: one that a link asked for, or the next one', () => {
  const asks = (more) => { const { t } = stage(more); t.enter({ name: 'Ada', code: '' }); return t.net.me().hill; }, level = levelOf('fifty-feet');
  assert.equal(asks().level, 'first-tracks');
  assert.deepEqual(asks({ level, asked: level, seed: 77 }), { level: 'fifty-feet', seed: 77, light: 'dawn' });
  assert.equal(asks({ asked: level }).level, 'fifty-feet'); assert.equal(asks({ state: 'brief' }).level, 'old-growth');
});
