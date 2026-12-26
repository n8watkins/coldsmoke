// Clothes and what they are won with: that every mixture can be worn, sent and read again, that rubbish does no harm, that each prize can be
// reached and is given once, and that whoever comes with an old saved game loses nothing. No graphics needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OUTFITS } from '../js/rider.js';
import { CAST } from '../js/company.js';
import { LEVELS } from '../js/levels.js';
import { ROWS, PARTS, READY, PRIZES, dress, packLook, readLook, randomLook, prizeOf, entry, apart, same } from '../js/looks.js';
import { Earn } from '../js/earn.js';
import { Bus } from '../js/bus.js';
import { rng } from '../js/math.js';

const HEX = /^#[0-9a-f]{6}$/;
const ROLES = ['main', 'second', 'accent', 'pant', 'pant2', 'shell', 'shell2', 'neck', 'pack', 'pack2', 'mitt', 'palm', 'boot', 'boot2', 'lensA', 'lensB', 'ink'];
const wearable = (o) => { for (const r of ROLES) assert.match(o[r], HEX, r); assert.equal(o.board.length, 5); for (const c of o.board) assert.match(c, HEX); assert(o.cut >= 0 && o.cut < 8 && o.deck >= 0 && o.deck < 8); assert(o.head && o.back && o.joy); };
const memory = (start = {}) => { const kept = structuredClone(start); return { kept, get: (k, d) => (kept[k] === undefined ? d : structuredClone(kept[k])), set(k, v) { kept[k] = structuredClone(v); } }; };

test('the four finished outfits come out as they were designed', () => {
  OUTFITS.forEach((o, i) => { const d = dress(i); wearable(d); for (const k of Object.keys(o)) assert.deepEqual(d[k], o[k], `${o.name}.${k}`); assert.equal(d.deck, o.cut); });
});

test('every entry of every row, and thousands of mixtures, can be packed, read and worn', () => {
  const r = rng(5); let n = 0;
  const go = (l) => { const s = packLook(l); assert(s.length === 2 + PARTS.length && /^L1[0-9a-z]+$/.test(s)); assert.deepEqual(readLook(s), l); assert.deepEqual(readLook(JSON.parse(JSON.stringify(l))), l); wearable(dress(l)); n++; };
  for (const p of PARTS) { assert(ROWS[p].length < 36, 'one sign each'); assert.equal(new Set(ROWS[p].map((e) => e.id)).size, ROWS[p].length); for (const e of ROWS[p]) go({ ...READY[0].look, [p]: e.id }); }
  for (const a of ROWS.main) for (const b of ROWS.second) go({ ...READY[1].look, main: a.id, second: b.id });
  for (let i = 0; i < 4000; i++) go(Object.fromEntries(PARTS.map((p) => [p, r.pick(ROWS[p]).id])));
  assert(n > 4400);
});

test('zips, flashes and packs can be told from the cloth they sit on, whatever two colours meet', () => {
  for (const a of ROWS.main) for (const b of ROWS.second) for (const h of ROWS.hat) {
    const o = dress({ ...READY[0].look, main: a.id, second: b.id, hat: h.id }), at = `${a.id} ${b.id} ${h.id}`;
    assert(apart(o.accent, o.main) > 0.15, 'accent ' + at); assert(apart(o.shell2, o.shell) > 0.15, 'flash ' + at); assert(apart(o.pack, o.pack2) > 0.12, 'pack ' + at);
  }
});

test('the same look gives the same object, so company can tell when somebody has changed', () => {
  const l = randomLook(9); assert.equal(dress(l), dress({ ...l })); assert.equal(dress(packLook(l)), dress(l)); assert.notEqual(dress(l), dress({ ...l, lens: l.lens === 'ice' ? 'ruby' : 'ice' }));
});

test('rubbish is harmless', () => {
  const trap = new Proxy({}, { get() { throw new Error('no'); } }), first = READY[0].look;
  for (const x of [undefined, null, NaN, Infinity, -1e99, 1.5, '', 'L1', 'L1!!!!', 'L1zzzzzzzzzzzzz', 'hello', '__proto__', 'x'.repeat(1e6), 'L1' + '9'.repeat(1e6), [], [1, 2], {}, { main: 7 }, { main: '__proto__', cut: 'constructor' }, { cut: { id: 'bear' } }, trap, () => 1, Symbol('a'), true, 10n, new Date(NaN), '\u0000\ud800', { toString() { throw 1; } }]) {
    const l = readLook(x); assert.deepEqual(Object.keys(l), PARTS); for (const p of PARTS) assert(entry(p, l[p]), p); wearable(dress(x));
  }
  assert.deepEqual(readLook('nonsense'), first); assert.deepEqual(readLook({ main: 'pine', hat: 3 }), { ...first, main: 'pine' });
  assert.deepEqual(readLook(2), READY[2].look); assert.deepEqual(readLook(-1), READY[3].look); assert.deepEqual(readLook(packLook(READY[3].look).toUpperCase()), READY[3].look);
  assert.equal(packLook(undefined).length, 2 + PARTS.length); assert(same(null, {}));
  const r = rng(3); for (let i = 0; i < 3000; i++) wearable(dress(Array.from({ length: Math.floor(r() * 20) }, () => String.fromCharCode(32 + Math.floor(r() * 90))).join('')));
});

test('strangers get something good, always the same for a seed, and nothing the player has yet to win', () => {
  const seen = new Set(), cuts = new Set();
  for (let i = 0; i < 600; i++) {
    const l = randomLook(i), o = dress(l); assert.deepEqual(randomLook(i), l); wearable(o); seen.add(packLook(l));
    for (const p of PARTS) assert.equal(prizeOf(p, l[p]), null, p + ' ' + l[p]);
    assert(apart(o.main, o.second) > 0.15 && apart(o.pant, o.main) > 0.1, `${l.main} ${l.second} ${l.pants}`);
    cuts.add(randomLook(i, () => true).cut);
  }
  assert(seen.size > 590); assert.equal(cuts.size, ROWS.cut.length); for (const x of ['a', null, NaN, 1e300]) wearable(dress(randomLook(x)));
});

// Rides that would win each of them, as the bus tells it.
const some = (n, name, e = {}) => Array.from({ length: n }, () => [name, e]);
const trick = { flips: 0, half: 0, kind: 'air' }, gold = { done: [true, true, true] }, medal = { done: [true, false, false] };
const WAYS = {
  'joy.bow': [some(3, 'finish', { topSpeed: 20 })], 'head.beanie': [some(1, 'finish', { topSpeed: 20 })], 'joy.angel': [some(10, 'crash')], 'cut.check': [some(60, 'near', { what: 'tree' })],
  'joy.flip': [some(5, 'trick', { ...trick, flips: -2 })], 'deck.timber': [some(12, 'trick', { ...trick, kind: 'grind' })], 'head.bobble': [some(1, 'sitting', { t: 10 }), 'dawn'], 'back.scarf': [some(1, 'sitting', { t: 11 }), 'aurora'],
  'back.cape': [some(1, 'land', { height: 12.2 })], 'trail.rose': [Array.from({ length: 15 }, (_, i) => ['gate', { streak: i + 1 }])], 'joy.dance': [some(1, 'bank', {})], 'deck.comet': [some(1, 'finish', { topSpeed: 36.2 })],
  'joy.guitar': [some(1, 'trick', { ...trick, half: 4 })], 'deck.bear': [some(1, 'trick', { ...trick, kind: 'bear' })], 'cut.bear': [some(5, 'near', { what: 'bear' })], 'cut.onesie': [some(1, 'goal'), '', { a: medal, b: medal, c: medal }],
  'trail.gold': [some(1, 'goal'), '', { a: gold }], 'cut.glow': [some(1, 'goal'), '', { 'night-shift': { done: [true, true, false] } }], 'deck.lights': [some(1, 'goal'), '', { 'night-shift': gold }],
  'trail.ice': [some(1, 'goal'), '', { 'top-to-bottom': medal }], 'trail.rainbow': [some(1, 'goal'), '', { a: gold, b: gold, c: gold, d: gold, e: gold }],
};
test('there is a way to each prize, it says so, and each is given once', () => {
  assert(PRIZES.length >= 12); assert.equal(new Set(PRIZES.map((p) => p.key)).size, PRIZES.length);
  for (const p of PARTS) for (const e of ROWS[p]) if (e.prize) assert(PRIZES.some((q) => q.key === prizeOf(p, e.id)), p + ' ' + e.id);
  for (const p of PRIZES) {
    assert(p.how.length > 8 && p.how.length < 64 && /^[A-Z]/.test(p.how), p.how); assert(WAYS[p.key], p.key);
    const [ride, light = 'bluebird', record = {}] = WAYS[p.key], bus = new Bus(), store = memory(), got = [];
    const kept = {}, earn = new Earn({ bus, store, record: () => kept, light: () => light }); bus.on('prize', (e) => got.push(e.key));
    earn.start({ score: 26000 }); assert(!earn.open(p.row, p.id)); assert.equal(earn.at(p), 0);
    Object.assign(kept, record); for (const [name, e] of ride) bus.emit(name, e);
    assert.equal(got.filter((k) => k === p.key).length, 1, p.key + ' won'); assert(earn.open(p.row, p.id)); assert.equal(earn.at(p), p.of);
    for (const [name, e] of ride) bus.emit(name, e); assert.equal(got.filter((k) => k === p.key).length, 1, p.key + ' once');
    const again = new Earn({ bus: new Bus(), store, record: () => kept }); assert(again.has(p.key)); assert(again.fresh.includes(p.key)); again.look(); assert.equal(new Earn({ bus: new Bus(), store }).fresh.length, 0);
    assert(earn.take().some((q) => q.key === p.key)); assert.equal(earn.take().length, 0);
  }
  assert.equal(prizeOf('head', 'ears'), 'cut.bear'); assert.equal(prizeOf('cut', 'yoke'), null);
});

test('what the levels ask makes the prizes reachable: the lights, the gates and the medals they need are there', () => {
  for (const l of ['dawn', 'aurora']) assert(LEVELS.some((v) => v.light === l)); assert(LEVELS.filter((l) => l.goals.length === 3).length >= 5);
  assert.equal(LEVELS.find((l) => l.id === 'top-to-bottom').goals[0].kind, 'gap'); assert(LEVELS.some((l) => l.id === 'night-shift')); assert(LEVELS.some((l) => l.bears));
});

test('sitting counts by the second, in one go, and only sitting', () => {
  const bus = new Bus(), earn = new Earn({ bus, store: memory(), light: () => 'dawn' }), p = PRIZES.find((q) => q.key === 'head.bobble'), R = { rest: null, restT: 0, score: 0 }; earn.start(R);
  const sit = (how, s) => { for (let i = 0; i <= s * 60 + 1; i++) { R.rest = how; R.restT = i / 60; earn.update(R); } }; sit('sit', 6); assert.equal(earn.at(p), 6); sit(null, 5); sit('stand', 20); assert.equal(earn.at(p), 6); sit('sit', 7); assert.equal(earn.at(p), 7); sit('sit', 10.1); assert(earn.has(p.key));
});

test('a crash spoils a clean run, and the next one starts clean', () => {
  const bus = new Bus(), earn = new Earn({ bus, store: memory() }); earn.start({}); bus.emit('crash'); bus.emit('finish', { topSpeed: 1 }); assert(!earn.has('head.beanie')); earn.start({}); bus.emit('finish', { topSpeed: 1 }); assert(earn.has('head.beanie'));
});

test('old and broken saved games open without loss', () => {
  const record = Object.fromEntries(LEVELS.slice(0, 5).map((l) => [l.id, { done: [true, true, true], best: 10 }])), bus = new Bus();
  const earn = new Earn({ bus, store: memory(), record: () => record }); for (const k of ['cut.onesie', 'trail.gold', 'cut.glow', 'deck.lights', 'trail.rainbow']) assert(earn.has(k), k);
  for (const bad of [null, 5, 'x', [], { n: 3, won: 'all' }, { n: { 'cut.check': 'NaN', 'joy.flip': -4 }, won: ['nothing', 'joy.bow', 'joy.bow'], fresh: ['cut.check', 'joy.bow'] }, { won: { 0: 'joy.bow' } }]) {
    const e = new Earn({ bus: new Bus(), store: memory({ prizes: bad }), record: () => ({ odd: null, 'night-shift': {} }) }); assert(e.won.length <= 1 && e.fresh.length <= 1); for (const p of PRIZES) assert(e.at(p) >= 0);
  }
  for (let i = 0; i < 4; i++) assert.deepEqual(dress(readLook(undefined ?? i)).main, OUTFITS[i].main); // settings.outfit from before there were looks
});

test('the six who ride along are still told apart from every jacket there is', () => {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), alike = (a, b) => Math.hypot(...rgb(a).map((c, i) => c - rgb(b)[i])) < 105;
  for (const d of ROWS.main) assert(CAST.filter((c) => !alike(c.outfit.main, d.hex)).length >= 3, d.id);
});

// ---- celebrations, changing one thing, and how it all hangs together ------------------------------------------------------------
import { JOYS, Party, lasts } from '../js/party.js';
import { change, readyOf } from '../js/looks.js';
import { TABS, tabOf, progress } from '../js/wardrobe.js';
import { Mirror } from '../js/mirror.js';
import { blankState } from '../js/physics.js';
import { joyOf as skiJoy } from '../js/skiparty.js';

test('every row can be reached in the wardrobe, once', () => {
  const rows = TABS.flatMap((t) => t.rows.map(([r]) => r)); assert.deepEqual([...rows].sort(), [...PARTS].sort());
  for (const r of rows) assert(tabOf(r)); assert.deepEqual(Object.keys(JOYS).sort(), ROWS.joy.map((e) => e.id).sort());
});
test('the bear suit comes with its ears and leaves nothing behind', () => {
  const was = { ...READY[1].look, joy: 'cheer' }, on = change(was, 'cut', 'bear'); assert.equal(on.head, 'ears'); assert.equal(on.deck, was.deck);
  assert.deepEqual(change(on, 'cut', was.cut, was), was); assert.equal(change(on, 'cut', 'yoke').head, 'helmet');
  assert.equal(change(on, 'main', 'pink').cut, 'bear'); assert.equal(readyOf(was), 1); assert.equal(readyOf(on), -1); assert.equal(readyOf({ ...was, joy: 'bow', trail: 'gold' }), 1);
});
test('how far a prize has got reads well', () => {
  for (const p of PRIZES) { const s = progress(p, p.of === 1 ? 0 : p.of * 0.4); assert.equal(typeof s, 'string', p.key); assert(!/undefined|NaN/.test(s), p.key); assert(p.of === 1 || s.length > 3, p.key); }
});
test('a big clean landing is celebrated, a small one or a sketchy one is not, and hands that are needed come first', () => {
  const bus = new Bus(), p = new Party(bus), R = blankState(), go = (s) => { for (let t = 0; t < s; t += 1 / 60) p.update(R, 1 / 60); }; R.mode = 'ground'; R.speed = 15; p.joy = 'guitar';
  bus.emit('trick', { kind: 'air', points: 400 }); bus.emit('land', { quality: 'clean' }); go(1); assert(R.yay < 0);
  bus.emit('trick', { kind: 'air', points: 1500 }); bus.emit('land', { quality: 'sketchy' }); go(1); assert(R.yay < 0);
  bus.emit('trick', { kind: 'air', points: 1500 }); bus.emit('land', { quality: 'clean' }); go(1); assert(R.yay > 0); assert.equal(R.joy, 'guitar');
  R.crouch = 1; go(0.1); assert(R.yay < 0); R.crouch = 0; go(1); assert(R.yay < 0);
});
test('at the bottom the whole of it is seen, and it ends', () => {
  for (const joy of Object.keys(JOYS)) {
    const p = new Party(new Bus()), R = blankState(); p.joy = joy; R.mode = 'finish'; R.speed = 0.2; let t = 0; while (!p.over && t < 30) { p.update(R, 1 / 60); R.t += 1 / 60; t += 1 / 60; }
    assert(joy === 'cheer' ? t === 0 : t >= lasts(joy) && t < lasts(joy) + 0.2, `${joy} ${t}`);
  }
});
test('the shapes stay within reach and come back to where they began', () => {
  for (const by of [(id) => JOYS[id], skiJoy]) for (const id of Object.keys(JOYS)) for (const way of ['play', 'ride']) {
    const j = by(id); if (!j[way]) continue; const fx = { flip: 0, lie: 0, lift: 0, yaw: 0, down: 0, along: 0, move() {} }, end = way === 'ride' ? 1.9 : JOYS[id].long; let at = null;
    for (let t = 0; t <= end + 1e-6; t += 1 / 60) { Object.assign(fx, { flip: 0, lie: 0, lift: 0, yaw: 0, down: 0, along: 0 }); at = {}; j[way](t, (k, v) => { assert(Number.isFinite(v) && v >= -1e-6 && v <= 1.001, `${id} ${way} ${k} ${v}`); at[k] = v; }, fx); for (const k of ['flip', 'lie', 'lift', 'yaw']) assert(Number.isFinite(fx[k])); assert(fx.lift < 1.6); }
    assert(Math.abs(Math.sin(fx.flip / 2)) < 0.05 && fx.lie < 0.05 && fx.down < 0.05, `${id} ${way} ends on their feet`);
  }
});
test('somewhere on every mountain there is a place to stand and be looked at', async () => {
  const { planCourse } = await import('../js/course.js'), { LEVELS } = await import('../js/levels.js');
  for (const l of LEVELS) {
    const plan = planCourse(l.seed || 7, l), D = [0, 0, 0]; const world = { plan, lineX: () => 0, heightAt: (x, z) => z * 0.3, treesNear() {}, trees: { data: D } };
    for (const sun of [[0.5, 0.2, 0.8], [-0.7, 0.6, -0.4], [0.1, 0.9, 0.1]]) {
      const m = new Mirror(); m.set(world, sun); m.frame = [0.4, 0, 1];
      for (const row of ['all', 'head', 'deck', 'joy', 'trail']) { m.show(row); if (row === 'joy') m.act('flip'); for (let i = 0; i < 400; i++) { const c = m.update(1 / 60); assert(c.pos.every(Number.isFinite) && c.dir.every(Number.isFinite) && m.R.q.every(Number.isFinite), row); assert(c.pos[1] > world.heightAt(c.pos[0], c.pos[2]) + 0.4); } }
    }
  }
});

test('at the bottom the lens ends up in front of them, or beside and above who lies down, and never under the snow', async () => {
  const { Chase } = await import('../js/camera.js');
  for (const gear of ['board', 'ski']) for (const turned of [0.7, -1.2, 2.6]) for (const joy of Object.keys(JOYS)) {
    const bus = new Bus(), cam = new Chase(bus); cam.setWorld({ plan: {}, heightAt: () => 0, treesNear() {} });
    const R = Object.assign(blankState(), { gear, mode: 'finish', speed: 0, joy, yay: 0, q: [0, Math.sin(turned / 2), 0, Math.cos(turned / 2)] }); let c;
    for (let t = 0; t < 4; t += 1 / 60) { R.t = R.yay = t; c = cam.update(R, 1 / 60); assert(c.pos[1] > 0.5); }
    const to = [c.pos[0] - R.pos[0], c.pos[2] - R.pos[2]], l = Math.hypot(...to), chest = gear === 'ski' ? [Math.cos(turned), -Math.sin(turned)] : [Math.sin(turned), Math.cos(turned)], facing = (chest[0] * to[0] + chest[1] * to[1]) / l; // a boarder looks over the toe edge, a skier along the skis
    assert(JOYS[joy].down ? facing > 0.2 && c.pos[1] > 2 : facing > 0.8, `${gear} ${joy} ${turned} ${facing.toFixed(2)}`); assert(l < 5, 'close enough to see');
  }
});

test('the wardrobe looks down on who lies in the snow, keeps still for whoever asks for less motion, and comes back up', async () => {
  const { planCourse } = await import('../js/course.js'), m = new Mirror(); m.calm = true; let c;
  m.set({ plan: planCourse(7), lineX: () => 0, heightAt: (x, z) => z * 0.3, treesNear() {}, trees: { data: [0, 0, 0] } }, [0.5, 0.2, 0.8]);
  const go = (s) => { for (let i = 0; i < s * 60; i++) c = m.update(1 / 60); return c.pos[1] - m.spot[1]; };
  const front = go(20), yaw = m.yaw; go(5); assert(Math.abs(m.yaw - yaw) < 1e-6); m.show('deck'); go(4); const q = [...m.R.q]; go(1); q.forEach((v, i) => assert(Math.abs(v - m.R.q[i]) < 1e-4));
  m.act('angel'); assert(go(4) > front + 1.2); m.act('bow'); assert(Math.abs(go(4) - front) < 1.2); m.calm = false; m.show('all'); go(8); const was = m.yaw; go(2); assert(m.yaw > was + 0.3);
});
test('whatever is won together can be put on together, once', async () => {
  const { putOn } = await import('../js/looks.js');
  for (const r of READY) for (const a of PRIZES) for (const b of PRIZES) for (const c of PRIZES) {
    const list = [a, b, c], l = putOn(r.look, list); assert.equal(l[c.row], c.id); if (b.row !== c.row) assert.equal(l[b.row], b.id); assert(same(putOn(l, list), l), list.map((p) => p.key).join(' '));
  }
  assert(same(putOn(READY[0].look, []), READY[0].look));
});
