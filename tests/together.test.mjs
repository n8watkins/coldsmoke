// What the game makes of a room when things come at a bad moment: while the picture is being built afresh, after the game has stopped, from a
// link to a level. The room itself and the line to it are in net.test.mjs. Also that everything a ride can say gets over the wire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, MOST, slate, write, read, N, NEAR, ALL, EARSHOT } from '../js/wire.js';
import { blankState } from '../js/physics.js';
import { SKI_TRICKS } from '../js/gear.js';
import { JOYS } from '../js/party.js';
import { Together, COLOURS, placeOf } from '../js/together.js';
import { Bus } from '../js/bus.js';
import { levelOf } from '../js/levels.js';
import { rng } from '../js/math.js';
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
  const log = [], sent = [], say = (what) => (...a) => { log.push([what, ...a]); }, lobby = new Proxy({}, { get: (_, k) => say('lobby.' + k) }), others = { list: [], add(o) { log.push(['add', o.id]); const w = { R: blankState(), ...o, dress() {}, call() {} }; this.list.push(w); return w; }, remove() {} };
  const level = levelOf('old-growth'), g = { ui: { lobby, talk: { show(v) { g.shown = v; }, level() {} }, note: say('note'), sound() {} }, audio: { hold() {}, duck() {}, ctx: { currentTime: 0 } }, save() {}, bus: new Bus(), store: { get: (k, d) => d, set() {} }, query: new URLSearchParams(), settings: { gear: 'board', seed: 5, condition: 'dawn' }, others,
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
test('the microphone closes with the room, also while there is no picture, and so does the room for whoever leaves it then', () => {
  for (const how of ['over', 'left']) {
    const { g, t, hear, log, did } = stage(); let bye = 0; t.net.leave = () => { bye++; t.net.on = false; t.net.room = null; }; hear(room()); t.voice.listen = async () => {}; t.act('voice', ['near', true]); assert(t.voice.on); g.busy = true; g.state = 'boot'; log.length = 0;
    if (how === 'over') { t.net.on = false; t.net.room = null; t.over('over'); } else assert.equal(t.act('quit'), true); assert(!t.voice.on, how); assert.equal(did('title') + did('brief'), 0, 'nowhere to go yet'); assert.equal(bye, how === 'left' ? 1 : 0);
    g.busy = false; t.home(); assert(did('title') > 0); assert.equal(did('brief'), 0); assert.equal(did('lobby.ask'), how === 'over' ? 1 : 0);
  }
});
test('a mountain that goes up behind the briefing holds nobody back', () => {
  const { g, t, hear, did } = stage(); hear(room()); Object.assign(g, { busy: true, raising: true, ready: false }); t.go({ n: 1, at: 0 }); assert.equal(g.eager, true); assert.equal(did('drop'), 0);
});

test('they went while we were off the line: we go after them, and the mountain that they have picked meanwhile is built', () => {
  const at = (hill, run, more) => room(run.n, { hill, run, people: [person(1, { ready: true }), person(2)], ...more }), was = { n: 1, level: 'old-growth', seed: 23, light: 'dawn' }, now = { n: 2, level: 'elbow-room', seed: 9, light: 'dawn' };
  for (const [hill, run, goes] of [[was, { n: 1, hill: 1 }, true], [now, { n: 1, hill: 2 }, true], [now, { n: 1, hill: 1 }, false]]) {
    const { g, t, hear, log, did } = stage(); g.choose = (l) => { log.push(['choose', l.id]); g.level = l; g.ready = l.id === 'old-growth'; }; hear(at(was, { n: 0, hill: 0 })); g.state = 'brief'; log.length = 0; t.in({ back: true }); hear(at(hill, run));
    assert.equal(!!g.eager, goes && hill === now, 'as soon as it stands'); assert.equal(did('drop'), goes && hill === was ? 1 : 0); if (hill === now) assert(log.some(([what, id]) => what === 'brief' && id === 'elbow-room'), 'somebody has to build it');
  }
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

// ---- Many of them -------------------------------------------------------------------------------------------------------------------------
test('everybody has a place and a colour of their own at the gate, the first four side by side as ever', () => {
  const at = Array.from({ length: MOST }, (_, i) => placeOf(i)); assert.deepEqual(at.slice(0, 4), [-1.5, -0.5, 0.5, 1.5].map((k) => ({ aside: k * 1.9, back: 0 })));
  for (const [i, a] of at.entries()) { assert(Math.abs(a.aside) <= 4.76 && a.back >= 0 && a.back <= 22, JSON.stringify(a)); for (const b of at.slice(i + 1)) assert(Math.hypot(a.aside - b.aside, a.back - b.back) > 1.89, JSON.stringify([a, b])); }
  assert.equal(COLOURS.length, MOST); assert.equal(new Set(COLOURS).size, MOST); for (const c of COLOURS.slice(4)) { const h = +/^hsl\((\d+), /.exec(c)[1]; assert(h < 41 || h > 89, `${c} is too close to yellow, which is oneself`); }
});
const crowd = (n, more) => room(1, { people: Array.from({ length: n }, (_, i) => person(i + 1, { on: 1 })), ...more });
test('on an open mountain nobody waits for a signal: one stands at the gate until one pushes off, and goes straight back up afterwards', () => {
  const { g, t, hear, sent, did } = stage(); hear(crowd(30, { host: 1, open: true })); assert(!t.view().late); sent.length = 0;
  g.action = Game.prototype.action; assert(t.act('join')); assert.equal(did('drop'), 1); assert.equal(t.gate(), true, 'at the gate'); assert(sent.includes('on')); assert.equal(t.left(false), Infinity); assert.equal(t.left(true), 0);
  g.state = 'results'; sent.length = 0; assert(t.act('again')); assert.equal(did('drop'), 2, 'nobody is asked'); assert(!sent.includes('go') && !sent.includes('ready'));
  t.act('open', false); assert(sent.includes('open')); t.net.id = 2; sent.length = 0; t.act('open', false); assert(!sent.length, 'only the host closes it');
});
test('on an open mountain the host drops in on what has just been picked, but not before the room has said which run that is', () => {
  const { g, t, hear, sent, did } = stage(), open = (hill, n) => crowd(3, { host: 1, open: true, hill, run: { n, hill: hill.n } }), was = { n: 1, level: 'old-growth', seed: 23, light: 'dawn' }; g.action = Game.prototype.action; hear(open(was, 1)); sent.length = 0;
  t.act('hill', 1); const { want } = t; t.act('join'); assert.deepEqual(sent, ['hill']); assert.equal(did('drop'), 0); hear(open(was, 1)); assert.equal(did('drop'), 0, 'that was news about something else');
  hear(open({ ...want, n: 2 }, 2)); assert.equal(did('drop'), 1); assert.equal(t.start, 2); hear(open({ ...want, n: 2 }, 2)); assert.equal(did('drop'), 1, 'once');
  g.state = 'brief'; t.act('hill', 1); t.act('join'); t.act('hill', 1); const other = t.want; hear(open({ ...other, n: 3 }, 3)); assert.equal(did('drop'), 1, 'who goes on looking has changed their mind');
  g.state = 'brief'; t.act('hill', 1); t.act('join'); const third = t.want; t.act('open', false); hear({ ...open({ ...third, n: 4 }, 3), open: false, run: { n: 3, hill: 3 } }); assert.equal(did('drop'), 1, 'closed since, so there is no run down this one yet: the last one goes down another mountain');
});
test('when the others start together, whoever still stands at the gate goes along, and whoever is on the way down does not', () => {
  const { g, t, hear, did } = stage(); hear(crowd(3, { host: 2, open: true })); Object.assign(g, { state: 'run', gate: true }); t.n = 1; t.go({ n: 2, at: 1e9 }); assert.equal(did('drop'), 1); assert.equal(did('note'), 0);
  Object.assign(g, { state: 'run', gate: false }); t.go({ n: 3, at: 1e9 }); assert.equal(did('drop'), 1); assert.equal(did('note'), 1);
});
test('when the host takes an open mountain somewhere else, whoever has ridden this one can still read how it went, and is told where the room is', () => {
  const { g, t, hear } = stage(), hill = { n: 1, level: 'old-growth', seed: 23, light: 'dawn' }, other = { n: 2, level: 'elbow-room', seed: 9, light: 'dawn' }, row = (id, score) => ({ id, slot: id - 1, name: 'P' + id, score, time: 60 + id, marks: null }), names = () => t.board().rows.map((r) => `${r.place} ${r.name} ${r.score}`), state = (h, n, table) => crowd(4, { host: 2, open: true, hill: h, run: { n, hill: h.n }, table });
  hear(state(hill, 1, [])); t.gate(); g.state = 'run'; g.ride = { stopD: 0 }; t.berth = () => 0; hear(state(hill, 1, [row(3, 500), row(4, 900)])); assert.equal(t.board().moved, '');
  hear(state(other, 2, [])); t.down({ score: 700, time: 60 }); hear(state(other, 2, [])); g.state = 'results'; assert.deepEqual(names(), ['1 P4 900', '2 P1 700', '3 P3 500']); assert.equal(t.board().moved, levelOf('elbow-room').name);
  t.gate(); assert.deepEqual(names(), [], 'a new run has a new table');
});
test('a result is owed until the room has it, whatever one does until the line is back', () => {
  const hill = { n: 1, level: 'old-growth', seed: 23, light: 'dawn' }, row = (id, score, more) => ({ id, slot: id - 1, name: 'P' + id, score, time: 60, marks: null, ...more }), state = (table, more) => crowd(3, { host: 2, open: true, hill, run: { n: 4, hill: 1 }, table, ...more });
  for (const then of ['again', 'lobby', 'picture']) {
    const { g, t, hear } = stage(), said = []; t.net.text = (m) => { if (t.net.live) said.push(m.t === 'down' ? [m.t, m.n, m.score] : [m.t, m.n]); }; t.net.ride = () => said.push(['ride']); hear(state([row(1, 200), row(3, 500)])); t.gate(); g.state = 'run'; g.ride = { stopD: 0, state: {} }; g.told = [{}, {}]; g.ui._onward = () => {}; t.berth = () => 0;
    t.net.live = false; t.down({ score: 700.4, time: 66 }); g.state = 'results'; assert.deepEqual(t.board().rows.map((r) => [r.name, r.score, r.fast]), [['P1', 700.4, 60], ['P3', 500, undefined]], 'on the board it is there at once'); assert.deepEqual(t.board().quick, { name: 'P1', time: 60 });
    if (then === 'again') { t.gate(); g.state = 'run'; t.down({ score: 300, time: 55 }); t.gate(); } else if (then === 'lobby') t.lobby(); else t.off();
    said.length = 0; t.net.live = true; t.in({ back: true }); const told = said.filter(([what]) => what !== 'voice'); assert.deepEqual(told, [['on', 4], ['down', 4, 700.4], ...(then === 'again' ? [['on', 4], ['ride']] : [])], `${then}: the better of them, and then that we are on the way again`);
    hear(state([row(1, 200), row(3, 500)])); assert(t.owed, 'the room knows of an older one only'); hear(state([row(1, 700, { fast: 60 }), row(3, 500)])); assert.equal(t.owed, null);
  }
  const { t, hear } = stage(); hear(state([])); t.owed = { t: 'down', n: 4, score: 1, time: 1 }; hear(state([], { run: { n: 5, hill: 1 } })); assert.equal(t.owed, null, 'that table is gone'); t.owed = { n: 5 }; t.leave(); assert.equal(t.owed, null);
});
test('the host who goes through the levels and back is at the same mountain again, also when somebody else has picked it', () => {
  const { t, hear } = stage(), hill = { n: 3, level: 'free', seed: 777, light: 'aurora' }; hear(crowd(3, { host: 1, hill })); clearTimeout(t.later); const { n, ...was } = hill; t.act('hill', 1); assert.notEqual(t.want.level, 'free'); t.act('hill', -1); assert.deepEqual({ level: t.want.level, seed: t.want.seed, light: t.want.light }, was); assert(n);
  t.pick(0, { light: 'dawn' }); t.act('hill', -1); t.act('hill', 1); assert.equal(t.want.light, 'dawn', 'as they left it'); clearTimeout(t.later); t.leave(); Object.assign(t.net, { on: true, live: true, id: 1 }); hear(crowd(3, { host: 1 })); t.act('hill', 1); while (t.want.level !== 'free') t.act('hill', 1); assert.notEqual(t.want.seed, 777, 'and in another room nothing of that is left'); clearTimeout(t.later);
});
test('at the bottom one pulls up where nobody is standing', () => {
  const { t, hear } = stage(), world = { lineX: () => 0 }, stand = (x, d) => ({ mode: 'finish', pos: [x, 0, -d] }), ride = { lineD: 2000, stopD: 2045, aside: 0.95, world }; hear(crowd(60));
  assert.equal(t.berth(ride), 2045); const taken = []; for (let i = 0; i < 20; i++) { t.out = taken; const d = t.berth(ride); assert(d > 2024 && d < 2066); for (const R of taken) assert(Math.abs(-R.pos[2] - d) > 1.6, `${d} is taken`); taken.push(stand(0.95, d)); }
});
test('nobody is seen to stand inside somebody else at the bottom, and nobody jumps about there', () => {
  const { t } = stage(), world = { lineX: () => 0, heightAt: (x, z) => z / 5 + x / 9 }, R = { ...blankState(), mode: 'finish', pos: [0.2, 0, -2045] }, rand = rng(5), spots = Array.from({ length: 60 }, () => [rand() * 8 - 4, -2025 - rand() * 40]), last = [], close = (l) => l.filter((a, i) => l.some((b, k) => k !== i && Math.hypot(a[0] - b[0], a.at(-1) - b.at(-1)) < 0.95)).length;
  assert(close(spots) > 15, 'left alone they would');
  const still = spots.map(() => ({ who: { R: null }, step: [0, 0], moved: [0, 0] })), look = () => { for (const [i, r] of still.entries()) { const [x, z] = spots[i]; r.who.R = { mode: 'finish', speed: 0, pos: [x, world.heightAt(x, z), z], groundY: world.heightAt(x, z) }; } t.apart(still, R, 1 / 60, world); };
  for (let i = 0; i < 240; i++) { look(); for (const [k, r] of still.entries()) { const [x, y, z] = r.who.R.pos; if (last[k]) assert(Math.hypot(x - last[k][0], z - last[k][1]) < 0.25, 'they walk, they do not jump'); last[k] = [x, z]; assert(Math.abs(y - world.heightAt(x, z)) < 1e-9 && Math.abs(r.who.R.groundY - y) < 1e-9, 'on the snow'); } }
  assert.equal(close([...still.map((r) => r.who.R.pos), R.pos]), 0);
  const before = still.map((r) => r.who.R.pos[0]); for (let i = 0; i < 60; i++) look(); assert(still.every((r, i) => Math.abs(r.who.R.pos[0] - before[i]) < 0.02), 'and then they stay where they are');
});
test('riding alone one says less often where one is, and as often as ever with somebody close by', () => {
  const { g, t, hear } = stage(); hear(room(1)); g.state = 'run'; t.n = 1; g.ride = { state: { speed: 15, mode: 'ground', wave: 0, cheer: 0, yay: -1, t: 0 } }; const count = (near) => { let n = 0; t.net.ride = () => { n++; return true; }; t.sent = 0; t.nearest = near; for (let now = 5000; now < 9000; now += 16) t.tell(now); return n; };
  const [close, off, alone] = [20, 200, Infinity].map(count); assert(close >= 39 && close <= 42, close); assert(off >= 19 && off <= 22, off); assert(alone >= 9 && alone <= 12, alone); g.ride.state.speed = 0; const still = count(20); assert(still >= 8 && still <= 10, still);
});
test('with many in the room nobody is told of everybody who comes and goes', () => {
  const { g, t, hear, did } = stage(), few = crowd(4), more = crowd(5); hear(few); g.state = 'run'; hear(more); assert.equal(did('note'), 1); hear(crowd(30)); const n = did('note'); hear(crowd(31, { table: [{ id: 3, slot: 2, name: 'P3', score: 9, time: 60 }] })); assert.equal(did('note'), n); hear(crowd(32, { host: 1 })); assert.equal(did('note'), n + 1, 'but that the levels are now for us to pick we do hear');
});
test('when the page itself has stood still nobody fades: what they sent meanwhile is only still to be read', (t) => {
  const { g, t: T, hear } = stage(); hear(crowd(3)); g.state = 'run'; T.n = 1; let now = 1e6; t.mock.method(performance, 'now', () => now); const say = () => { for (const id of [2, 3]) { const D = slate(); write(D, { ...blankState(), pos: [id, 0, -100], vel: [0, 0, -10], q: [0, 0, 0, 1], mode: 'ground', gear: 'board' }, 1, now); D.setUint8(1, id); T.state(D); } }, R = { ...blankState(), pos: [0, 0, -100] };
  for (let i = 0; i < 120; i++, now += 16) { if (i % 6 === 0) say(); T.step(0.016, R, g); } assert.equal(T.out.length, 2); now += 4000; T.step(0.016, R, g); assert.equal(T.out.length, 2, 'they are still there'); say(); now += 16; T.step(0.016, R, g); assert.equal(T.out.length, 2);
  for (let i = 0; i < 160; i++, now += 16) T.step(0.016, R, g); assert.equal(T.out.length, 0, 'but whoever really says nothing any more does fade');
});
test('at the bottom: the table outlives the room, and a run that the others have gone on without is said to be one', () => {
  const row = (id, score) => ({ id, slot: id - 1, name: 'P' + id, score, time: 60 + id }), { g, t, hear, log, did } = stage(), last = (what) => log.filter((l) => l[0] === what).at(-1)[1]; g.ui._onward = () => { log.push(['onward']); }; g.told = [{}, {}]; hear(room(1)); g.state = 'results'; t.n = 1;
  hear(room(1, { table: [row(1, 500), row(2, 900)] })); assert.deepEqual(t.board().rows.map((r) => r.id), [2, 1]); assert.equal(t.board().gone, false); assert.equal(did('onward'), 0);
  assert.deepEqual(t.board().quick, { name: 'P1', time: 61 }); hear(room(1, { table: [row(1, 500), { ...row(2, 900), fast: 55 }] })); assert.deepEqual(t.board().quick, { name: 'P2', time: 55 }, 'on another ride than the one with the most points'); assert(!t.board().rows.some((r) => r.first), 'and no time on the table is that one');
  hear(room(2, { table: [] })); assert.equal(last('lobby.table').gone, true); hear(room(1, { table: [row(1, 500), row(2, 900)] }));
  t.net.on = false; t.net.room = null; t.over('day'); const b = last('lobby.table'); assert.deepEqual([b.rows.length, b.still.length, b.on], [2, 0, false]); assert.equal(did('onward'), 1, 'with the buttons of somebody alone'); assert.match(last('note'), /until \d/);
  g.told = [{}, {}]; assert.equal(t.board(), null, 'and at the bottom of the next one it is not there');
});

// ---- Voices ---------------------------------------------------------------------------------------------------------------------------------
// We stand at x = 0, z = -100, and the others d metres further down.
const talkers = (more) => room(1, { people: [person(1, { voice: NEAR | ALL }), person(2, { voice: NEAR }), person(3, { voice: ALL }), person(4, { voice: 0 })], ...more });
const on = (T, id, d, run = 1) => { const D = slate(); write(D, { ...blankState(), pos: [30, 0, -100 - d], q: [0, 0, 0, 1], mode: 'ground', gear: 'board' }, run, performance.now()); D.setUint8(1, id); T.state(D); };
const hill = (g, t) => { g.state = 'run'; t.n = 1; g.ride = { state: { ...blankState(), pos: [0, 0, -100] } }; g.others.side = (x) => Math.sign(x); };
test('for whom there is any point in talking: those around us, and whoever listens to everybody', () => {
  const { g, t, hear } = stage(); hear(talkers()); assert.equal(t.reach(), NEAR | ALL, 'nobody is on the hill, so all of them stand around us');
  hill(g, t); assert.equal(t.reach(), ALL, 'we are up there and they are not'); on(t, 2, 40); assert.equal(t.reach(), NEAR | ALL); on(t, 2, 40, 7); assert.equal(t.reach(), ALL, 'on another run'); for (const far of [EARSHOT + 4, EARSHOT * 2]) { on(t, 2, far); assert.equal(t.reach(), ALL, `${far} m off is too far, for us as for the room`); }
  // Whoever has stopped the game is told nothing, so where the others are only the room knows, and it decides. And whoever is on the hill is not in the lobby, also if we have not heard where.
  g.state = 'pause'; const { now } = performance; performance.now = () => now.call(performance) + 5000; try { assert.equal(t.reach(), NEAR | ALL, 'they may have come nearer since'); g.state = 'run'; assert.equal(t.reach(), ALL); } finally { performance.now = now; }
  hear(talkers({ people: [person(1), person(2, { voice: NEAR, on: 1 })] })); t.riders.get(2).track.clear(); assert.equal(t.reach(), NEAR, 'on our run, and nobody has said where'); g.state = 'brief'; t.n = 0; assert.equal(t.reach(), 0); hear(talkers({ people: [person(1), person(2, { voice: NEAR })] })); assert.equal(t.reach(), NEAR);
  hear(talkers({ people: [person(1), person(2, { voice: NEAR, here: false }), person(3, { voice: ALL, here: false })] })); assert.equal(t.reach(), 0, 'their line is dead'); t.net.live = false; assert.equal(t.reach(), 0);
});
test('whoever stops the game says once more where they stand', () => {
  const { g, t, hear } = stage(), said = []; hear(talkers()); t.net.ride = (R, n) => said.push([R.pos[2], n]); g.bus.emit('pause', {}); assert.deepEqual(said, [], 'not on a run'); hill(g, t); g.bus.emit('pause', {}); assert.deepEqual(said, [[-100, 1]]);
});
test('where a voice comes from: how far, on which side, and from nowhere in particular while one of us is not on the hill', () => {
  const { g, t, hear } = stage(); hear(talkers()); assert.equal(t.where(2), null); hill(g, t); assert.equal(t.where(2), null); on(t, 2, 40); assert.deepEqual(t.where(2), { far: 50, pan: 1 }); assert.equal(t.where(3), null); g.state = 'brief'; assert.equal(t.where(2), null);
});
test('the switches: the room is told, how one talks is remembered, and whoever leaves has everything off', () => {
  const { g, t, hear, sent } = stage(), said = []; hear(talkers()); t.net.text = (m) => { sent.push(m.t); if (m.t === 'voice') said.push([m.near, m.all]); }; let asked = 0; t.voice.listen = async () => { asked++; };
  assert.equal(t.act('voice', ['near', true]), true); assert.deepEqual(said, [[true, false]]); assert.equal(asked, 1); assert.equal(g.shown.near, true); assert.deepEqual(g.shown.people.map((p) => p.name), ['P2', 'P3'], 'who has nothing on is not to be heard');
  t.act('voice', ['how', 'free']); t.act('voice', ['volume', 0.3]); assert.deepEqual([g.settings.talk, g.settings.voices], ['free', 0.3]); t.act('voice', ['mute', [3, true]]); assert(g.shown.people[1].shut);
  said.length = 0; t.in({ back: true }); assert.deepEqual(said, [[true, false]], 'the line stands again, and the room has to hear it once more'); t.net.on = false; t.net.room = null; t.gone(); assert(!t.voice.on && !t.voice.clock); assert.equal(g.shown, null);
});
test('whoever talks to nobody is told so: at once with the key down, with an open microphone after a second', () => {
  const { g, t, hear } = stage(), { voice } = t, look = (n) => { for (let i = 0; i < n; i++) voice.step(); return voice.nobody; }, others = (...p) => hear(talkers({ people: [person(1, { voice: ALL }), ...p] })); voice.listen = async () => {};
  others(person(2, { voice: NEAR })); t.act('voice', ['how', 'push']); t.act('voice', ['all', true]); clearInterval(voice.clock); t.hold(true); assert(voice.nobody && g.shown.nobody, 'they listen to those around them only'); t.hold(false); assert(!look(1)); t.hold(true); others(person(2, { voice: ALL })); assert(!look(1), 'now they hear us'); t.hold(false);
  others(person(2, { voice: NEAR })); voice.mic = 'on'; t.act('voice', ['how', 'free']); assert(!look(8), 'not for a moment'); assert(look(4)); t.hold(true); assert(!look(1), 'the microphone is off'); t.gone();
});
test('the key for it says so when there is nothing on, and only on a ride with others', () => {
  const { g, t, hear, log, did } = stage(); g.state = 'run'; t.hold(true); assert.equal(did('note'), 0, 'alone it is a key like any other'); hear(talkers()); log.length = 0; g.state = 'brief'; t.hold(true); assert.equal(did('note'), 0); g.state = 'run'; t.hold(true); t.hold(false); assert.equal(did('note'), 1); assert(!t.voice.key);
  t.voice.listen = async () => {}; t.act('voice', ['all', true]); t.hold(true); assert(t.voice.key); t.hold(false); assert(!t.voice.key); assert.equal(did('note'), 1);
  g.settings.muted = true; t.act('voice', ['near', true]); assert.equal(did('note'), 2, 'with the sound off one hears nobody'); t.act('voice', ['near', false]); assert.equal(did('note'), 2); t.gone();
});

test('at the bottom nothing is taken out of the page when the host changes: somebody may be holding the button to talk with', async () => {
  const { Lobby } = await import('../js/lobby.js'), page = globalThis.document, { createElement } = page, { Node } = globalThis; let put = 0;
  globalThis.Node = class {}; page.createElement = () => ({ dataset: {}, onclick: null, append(...k) { this.textContent = k.join(''); }, setAttribute() {} });
  try {
    const below = {}, ui = { others: { replaceChildren(...k) { put++; this.kids = k; for (const x of k) x.parentNode = this; } }, letters: { paint() {} }, onward: {}, onwardNote: {}, input: { device: 'touch' }, talk: { below }, dressing: () => ({}), sound() {}, fn: (what) => done.push(what) }, done = [], me = Object.assign(Object.create(Lobby.prototype), { ui, others: null }), board = (host) => ({ host, open: false, still: [] });
    me._onward(board(false)); const [way, , talk] = ui.others.kids; assert.equal(talk, below); assert.equal(way.textContent, 'Back to the room'); me._onward(board(true)); assert.equal(put, 1); assert.equal(ui.others.kids[0], way); assert.equal(way.textContent, 'Another level'); way.onclick(); assert.deepEqual(done, ['lobby']);
    page.createElement = () => ({ dataset: {}, style: { setProperty() {} }, content: { firstChild: null }, append(k) { this.said = k; }, setAttribute() {} });
    const words = (moved) => { let said; Object.assign(Object.create(Lobby.prototype), { ui: { tally: { prepend() {} }, talk: {}, _more() {} }, table_: { dataset: {}, replaceChildren(...k) { ({ said } = k.at(-1)); } }, mouths() {} }).table({ rows: [{ id: 2, slot: 1, name: 'Ben', place: 1, score: 5, time: 9 }], still: [], colours: ['', ''], open: true, gone: true, moved }); return said; };
    assert.match(words('The Needle'), /another mountain/); assert.match(words(''), /started again/, 'the same mountain, open again after they had started together');
    page.createElement = () => ({ dataset: {}, onclick: null, append(...k) { this.textContent = k.join(''); }, setAttribute() {} }); for (const x of ui.others.kids) x.parentNode = null; me._onward(board(true)); assert.equal(put, 2, 'after a run on one\'s own they come back');
  } finally { page.createElement = createElement; globalThis.Node = Node; }
});
