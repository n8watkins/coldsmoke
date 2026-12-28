// The loading picture: a ride that never stops, on numbers that never go wrong, and what puts it on the page wherever that page may be.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Poster, Show, FIRST, MATE } from '../js/poster.js';
import { READY, BEAR, ROWS, dress } from '../js/looks.js';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
// A sheet of paper that takes anything but a coordinate that is not one.
function paper() {
  const o = { marks: 0, bad: [] }, g = new Proxy({}, { get: (t, k) => t[k] ?? ((...a) => { o.marks++; if (a.some((v) => typeof v === 'number' && !Number.isFinite(v))) o.bad.push(k + ' ' + a); }), set: (t, k, v) => { if (typeof v === 'number' && !Number.isFinite(v) || /NaN|undefined/.test(v)) o.bad.push(k + ' = ' + v); t[k] = v; return true; } });
  return Object.assign(o, { g });
}

test('five minutes on it, and it neither stops, nor goes wrong, nor grows', () => {
  for (const seed of [1, 77, 4242]) {
    const o = paper(), w = new Poster({ seed }); let air = 0, last = w.d, most = 0; const does = new Set();
    for (let i = 0; i < 60 * 100; i++) {
      w.p = Math.min(1, i / 1500); w.step(1 / 60); assert.ok(w.d > last && w.d - last < 0.3, 'they ride on'); last = w.d; if (w.riders[0].u > 0) { air++; does.add(w.riders[0].sent.grab + w.riders[0].sent.by); } most = Math.max(most, w.things.length + w.bits.length + w.knots.length);
      if (i % 40 === 0) { const n = o.marks; w.draw(o.g, 1280, 720); w.draw(o.g, 360, 640); assert.ok(o.marks > n + 200); }
    }
    assert.deepEqual(o.bad.slice(0, 3), []); assert.ok(air > 800, 'a good part of it off the ground'); assert.ok(does.size >= 6, 'and not the same trick again and again'); assert.ok(most < 1600, String(most));
  }
});
test('it goes where loading goes, but never in a jump', () => {
  const w = new Poster({ p: 0 }); let was = w.q, big = 0; w.p = 1; for (let i = 0; i < 240; i++) { w.step(1 / 60); big = Math.max(big, w.q - was); assert.ok(w.q >= was - 1e-9 && w.q <= 1.0001); was = w.q; }
  assert.ok(big < 0.04, String(big)); assert.ok(w.q > 0.97, 'four seconds later it is there'); for (let i = 0; i < 300; i++) w.step(1 / 60); assert.ok(w.things.some((o) => o.kind === 'house'), 'the village');
  const top = new Poster({ p: 0 }); for (let i = 0; i < 300; i++) top.step(1 / 60); assert.ok(!top.things.some((o) => o.kind === 'house' || o.kind === 'mast')); assert.ok(top.things.some((o) => o.kind === 'rock'));
});
test('it wears whatever there is to wear, on a board and on skis, and never rides beside itself', () => {
  const looks = [...READY.map((o) => o.look), BEAR, ...Object.keys(ROWS).flatMap((row) => ROWS[row].map((e) => ({ ...READY[0].look, [row]: e.id })))].map(dress); assert.equal(FIRST.main, looks[0].main, 'whoever has not chosen looks like the first of them');
  for (const look of [...looks, null]) for (const gear of ['board', 'ski']) { const o = paper(), w = new Poster({ look, gear }); assert.notEqual(w.riders[0].o.main, w.riders[1].o.main); for (let i = 0; i < 200; i++) { w.step(1 / 60); if (i % 25 === 0) w.draw(o.g, 800, 450); } assert.deepEqual(o.bad.slice(0, 3), []); }
  assert.ok(MATE.main);
});
test('it moves on as long as it is shown, one still moment for whoever asked for less motion', () => {
  const calls = [], o = paper(), canvas = () => ({ width: 0, height: 0, getContext: () => o.g }); globalThis.requestAnimationFrame = (f) => calls.push(f);
  const set = { w: 390, h: 844, ratio: 2, p: 0.2 }, s = new Show(canvas(), set); assert.equal(s.canvas.width, 780); assert.ok(o.marks > 200, 'the first picture is there at once');
  const d = s.poster.d; for (let t = 100; t < 1100; t += 16) calls.shift()(t); assert.ok(s.poster.d > d + 8); const far = s.poster.d; calls.shift()(9000); assert.ok(s.poster.d - far < 1.6, 'after a long wait it goes on from where it was');
  s.tell({ w: 844, h: 390, ratio: 2 }); calls.shift()(9020); assert.equal(s.canvas.width, 1688); s.stop(); const n = o.marks; calls.shift()(9040); assert.equal(o.marks, n); assert.equal(calls.length, 0, 'and nothing is left running');
  const slow = new Show(canvas(), set); for (let t = 100; t < 6000; t += 60) calls.shift()(t); assert.ok(slow.sharp < 1 && slow.sharp > 0.4, 'fewer pixels where it is hard work'); slow.stop(); calls.length = 0;
  const still = new Show(canvas(), { ...set, calm: true }), at = still.poster.d; assert.equal(calls.length, 0); const m = o.marks; still.tell({ p: 0.6 }); assert.ok(o.marks > m, 'but the run on the mountain grows'); assert.equal(still.poster.d, at); delete globalThis.requestAnimationFrame;
});

// The page, as far as the projector knows it.
async function hall({ worker = 'fine', store = {}, over = true, calm = false } = {}) {
  const el = (tag) => ({ tag, style: {}, dataset: {}, hidden: false, clientWidth: 640, clientHeight: 360, kids: [], setAttribute(k, v) { this[k] = v; }, replaceChildren(...a) { this.kids = a; }, prepend(a) { this.kids.unshift(a); }, getContext: () => paper().g, ...(over ? { transferControlToOffscreen: () => ({ off: true }) } : {}) });
  const film = el('div'); film.id = 'film'; const threads = [], blobs = [];
  class Worker { constructor(url) { if (worker === 'never') throw new Error('not here'); this.url = String(url); this.told = []; threads.push(this); if (worker === 'blob' && threads.length === 1) queueMicrotask(() => this.onerror({})); else if (worker !== 'mute') queueMicrotask(() => this.onmessage?.({ data: worker === 'sick' ? 'Error: no' : 'up' })); } postMessage(m) { this.told.push(m); } terminate() { this.ended = true; } }
  const set = { document: { querySelector: () => film, createElement: el }, Worker, matchMedia: () => ({ matches: calm }), innerWidth: 640, innerHeight: 360, requestAnimationFrame: () => 0 };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { if (!store) throw new Error('forbidden'); return { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }; } });
  for (const k in set) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: set[k] }); const make = URL.createObjectURL; URL.createObjectURL = (b) => { blobs.push(b); return 'blob:x'; };
  const { film: it } = await import('../js/projector.js?' + Math.random()); await new Promise((go) => setTimeout(go, 60));
  return { it, el: film, threads, blobs, store, close() { it.end(); URL.createObjectURL = make; for (const k in set) delete globalThis[k]; delete globalThis.localStorage; } };
}
const LOOK = { main: '#112233', back: 'cape' };
test('it starts by itself on a thread of its own, in the clothes of last time, is told how far it is, and leaves nothing behind', async () => {
  const h = await hall({ store: { 'coldsmoke.poster': JSON.stringify({ look: LOOK, gear: 'ski' }) } }), [t] = h.threads; assert.equal(h.threads.length, 1); assert.match(t.url, /js\/poster\.js$/);
  assert.deepEqual([t.told[0].look, t.told[0].gear, t.told[0].p, t.told[0].w], [LOOK, 'ski', 0, 640]); h.it.start(0.1); h.it.at(0.3); h.it.at(0.3); assert.equal(h.threads.length, 1, 'whoever starts it again finds it running'); assert.deepEqual(t.told.slice(1), [{ p: 0.3 }]);
  h.it.wear(LOOK, 'ski'); assert.equal(t.told.length, 2, 'nothing new'); h.it.wear({ ...LOOK, main: '#445566' }, 'board'); assert.equal(t.told.at(-1).gear, 'board'); assert.match(h.store['coldsmoke.poster'], /445566/);
  h.it.rest(); assert.ok(h.el.hidden); h.it.start(0); assert.ok(!h.el.hidden && !t.ended, 'gone and wanted back in the same breath'); h.it.rest(); await new Promise((go) => setTimeout(go, 140)); assert.ok(t.ended); assert.equal(h.el.kids.length, 0); h.close();
});
test('without threads, without a canvas for them, or without storage it is there all the same', async () => {
  const blob = await hall({ worker: 'blob' }); assert.equal(blob.threads.length, 2); assert.equal(blob.threads[1].url, 'blob:x'); assert.match(await blob.blobs[0].text(), /^import ".*js\/poster\.js";$/); assert.equal(blob.el.dataset.here, undefined); blob.close();
  for (const o of [{ worker: 'never' }, { worker: 'sick' }, { over: false }, { worker: 'never', store: null }]) { const h = await hall(o); assert.ok(h.it.show, JSON.stringify(o)); assert.equal(h.el.dataset.here, ''); assert.ok(h.threads.every((t) => t.ended)); h.it.at(0.4); assert.equal(h.it.show.poster.p, 0.4); const { show } = h.it; h.close(); assert.ok(show.over); }
  const odd = await hall({ store: { 'coldsmoke.poster': '{"look":{"main":"url(x)"}}' } }); assert.equal(odd.threads[0].told[0].look, undefined, 'and no nonsense out of the storage'); odd.close();
});
test('while the thread wakes up its first picture is there already, underneath', async () => {
  const h = await hall({ worker: 'mute' }); assert.equal(h.el.kids.length, 2); assert.ok(h.el.kids[0].width > 0, 'drawn on'); assert.equal(h.el.kids[1].width, undefined, 'and the one that is the thread\'s on top of it'); assert.ok(!h.it.show); h.close(); assert.equal(h.el.kids.length, 0);
});
test('less motion: a still, and the same again behind an error', async () => {
  const h = await hall({ calm: true }); assert.equal(h.threads[0].told[0].calm, true); h.close(); const e = await hall(); assert.equal(e.threads[0].told[0].calm, false); e.it.start(0.6, true); assert.ok(e.threads[0].ended); assert.equal(e.threads[1].told[0].calm, true); e.close();
});
test('it needs nothing but its own file, and the page asks for it first', () => {
  for (const f of ['js/poster.js', 'js/projector.js']) assert.doesNotMatch(read(f), /^\s*import .* from/m, f); assert.ok(read('js/projector.js').length < 8000);
  const html = read('index.html'), at = (s) => { const i = html.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('href="js/projector.js" fetchpriority') < at('<!-- modules')); assert.ok(at('id="film"') < at('src="js/projector.js"')); assert.ok(at('src="js/projector.js"') < at('rel="stylesheet"'), 'a style sheet before it would hold it up'); assert.ok(at('rel="stylesheet"') < at('id="ui"'));
});
test('nothing in loading waits for the graphics card in a way that stops the picture', () => {
  const js = read('js/game.js'), load = js.slice(js.indexOf('  async load()'), js.indexOf('  // ---- Screens')); assert.ok(load.length > 4000); assert.doesNotMatch(load, /readPixels|gl\.finish|generateRegion/);
});
