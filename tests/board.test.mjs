// The board of the day on the server: who gets which place, what is written down for it, and who may ask for what. With stand-ins for what Cloudflare brings along.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { serialize } from 'node:v8';
import { Standings, Asks, newBoard, WRITES, PER, SHARE, HOUSES } from '../worker/board-logic.js';
import { houseOf } from '../worker/limits.js';
import { PLACES, letter, pack, unpack, doubts } from '../js/standings.js';
import { DAYMS, LATE, GEN, startOf, totalOf } from '../js/days.js';
import { newKey } from '../js/wire.js';
import { Autopilot } from '../js/autopilot.js';
import { rng } from '../js/math.js';
import { raise, record, poorer } from '../tools/board.mjs';

const DAY = 20815, NOON = startOf(DAY) + 5 * 36e5;

// ---- Who gets which place ----------------------------------------------------------------------------------------------------------------
const logic = () => { const b = new Standings(newBoard(DAY)); let now = NOON, crowd = 0; return { b, S: b.S, add: (id, total, more = {}) => b.add(id, more.crowd ?? crowd++ % 4096, { gen: GEN, name: id, look: 0, gear: 'board', score: total, time: 120, total, was: null, ...more }, now += 1000), ids: () => b.S.rows.map((r) => r.id), wait: (ms) => { now += ms; } }; };

test('one person has one place: better moves them up, the same or worse changes nothing, and equals stand in the order they came', () => {
  const { S, add, ids } = logic(); add('ada', 500); add('ben', 700); add('cem', 500); assert.deepEqual(ids(), ['ben', 'ada', 'cem']); assert.equal(S.of, 3); const { rev } = S.rows[1];
  let a = add('ada', 500, { was: 500 }); assert.deepEqual(a, { slot: -1, tally: false, news: false }); a = add('ada', 100, { was: 500 }); assert.equal(a.tally, false); assert.equal(S.rows[1].rev, rev); assert.equal(S.rows[1].total, 500);
  a = add('cem', 900, { was: 500 }); assert.equal(a.slot, 2, 'the same slot as before'); assert.deepEqual(ids(), ['cem', 'ben', 'ada']); assert(S.rows[0].rev > rev); assert.equal(S.of, 3); assert.equal(S.bins.reduce((x, y) => x + y), 3);
});

test('a new name needs no better run, and keeps the address of the ghost', () => {
  const { S, b, add } = logic(); add('ada', 500, { name: '' }); const { rev, slot } = S.rows[0], a = add('ada', 500, { name: 'Ada', was: 500 }); assert.deepEqual(a, { slot: -1, tally: true, news: true }); assert.equal(S.rows[0].name, 'Ada'); assert.deepEqual([S.rows[0].rev, S.rows[0].slot], [rev, slot]); assert(b.view().rev > rev, 'but the board is a new one');
});

test('the hundred and first pushes out the last and takes over the slot', () => {
  const { S, b, add, ids } = logic(); for (let i = 0; i < PLACES; i++) assert.equal(add('p' + i, 1000 + i).slot, i); assert.equal(b.room('x', 0, 1000), null, 'as good as the last is not better'); assert.equal(add('late', 900).slot, -1); assert.equal(S.of, 101); assert.equal(b.place('late', 900), 101);
  assert.equal(add('new', 5000).slot, 0); assert.equal(S.rows.length, PLACES); assert.equal(ids()[0], 'new'); assert(!ids().includes('p0')); assert.equal(new Set(S.rows.map((r) => r.slot)).size, PLACES);
  assert.equal(add('p0', 6000, { was: 1000 }).slot, 1, 'and they may come back'); assert.equal(S.of, 102, 'without being counted twice');
});

test('everybody behind one address has twelve places at the most, and they are their best', () => {
  const { S, add } = logic(); for (let i = 0; i < 5; i++) add('o' + i, 10); for (let i = 0; i < 40; i++) add('eve' + i, 1000 + i, { crowd: 7 }); const eve = S.rows.filter((r) => r.crowd === 7); assert.equal(eve.length, PER); assert.deepEqual(eve.map((r) => r.total), Array.from({ length: PER }, (_, i) => 1039 - i));
  assert.equal(S.rows.length, PER + 5, 'and they push out nobody else'); add('eve0', 9000, { crowd: 7, was: 1000 }); assert.equal(S.rows[0].id, 'eve0'); assert.equal(S.rows.filter((r) => r.crowd === 7).length, PER);
});

test('a name that has been taken off stays off, and so does a run', () => {
  const { S, b, add, ids } = logic(), none = { n: 0, slots: [] }; add('ada', 500); add('eve', 900, { name: 'Bad' }); const { rev } = S; assert.deepEqual(b.own('hush', ['nobody'], NOON), none); assert.deepEqual(b.own('off', ['nobody'], NOON, true), none); assert.equal(S.rev, rev);
  assert.deepEqual(b.own('hush', ['eve'], NOON), { n: 1, slots: [] }); assert.equal(S.rows[0].name, ''); assert(S.rev > rev); add('eve', 900, { name: 'Bad 2', was: 900 }); add('eve', 950, { name: 'Bad 3', was: 900 }); assert.deepEqual([S.rows[0].id, S.rows[0].name, S.rows[0].total], ['eve', '', 950], 'the run stays, and may get better'); assert(!JSON.stringify(b.view()).includes('hushed'));
  assert.deepEqual(b.own('off', ['eve'], NOON), { n: 1, slots: [1] }); assert.deepEqual(ids(), ['ada']); assert.equal(S.of, 1); assert.equal(S.bins.reduce((x, y) => x + y), 1); assert.deepEqual(S.out, ['eve']);
});

test('whoever has no name any more has none either when they were pushed off the board and come back', () => {
  const { S, b, add, ids } = logic(); add('eve', 500, { name: 'Bad' }); b.own('hush', ['eve'], NOON); b.own('hush', ['eve'], NOON); assert.deepEqual(S.hushed, ['eve'], 'once'); for (let i = 0; i < PLACES; i++) add('p' + i, 1000 + i); assert(!ids().includes('eve'));
  add('eve', 9000, { name: 'Bad', was: 500 }); assert.deepEqual([S.rows[0].id, S.rows[0].name], ['eve', '']); assert(b.quiet('eve') && !b.quiet('p5'));
});

test('several at once, and all of one household, which then stays away', () => {
  const { S, b, add, ids } = logic(); for (let i = 0; i < 6; i++) add('o' + i, 100 + i); for (let i = 0; i < 5; i++) add('eve' + i, 1000 + i, { crowd: 77 }); for (let i = 0; i < 3; i++) add('max' + i, 2000 + i, { crowd: 88 });
  assert.deepEqual(b.own('hush', ['eve0'], NOON, true), { n: 5, slots: [] }); assert.deepEqual(S.rows.filter((r) => !r.name).map((r) => r.id), ['eve4', 'eve3', 'eve2', 'eve1', 'eve0']); assert.deepEqual(S.away, [], 'without a name they may ride on');
  assert.deepEqual(b.own('off', ['o0', 'o1', 'x'], NOON).slots.sort(), [0, 1]); assert.deepEqual(S.away, []); assert(b.banned('o0', 0) && !b.banned('new', 0), 'the browser, and not the household'); assert.equal(b.own('off', ['eve3', 'eve1', 'max2'], NOON, true).n, 8);
  assert.deepEqual(ids(), ['o5', 'o4', 'o3', 'o2']); assert.deepEqual(S.away.sort(), [77, 88]); assert(b.banned('new', 77) && !b.banned('new', 5)); assert.equal(S.of, 4); assert.equal(S.bins.reduce((x, y) => x + y), 4); assert.equal(b.free(), 0);
});

// Somebody who writes as much as they are let, with a better run every time or with new people who are only counted, and falls asleep over it whenever that helps.
const used = (b, crowd, how) => { let n = 0; for (; !b.full && !b.spent(crowd); n++) { const a = b.add(how === 'better' ? 'eve' + crowd : 'x' + crowd + '/' + n, crowd, { gen: GEN, name: '', look: 0, gear: 'board', score: 1, time: 120, total: how === 'better' ? 1e6 + b.S.writes : 1, was: how === 'better' && n ? 1 : null }, NOON); b.S.writes += a.tally ? 1 + (a.slot >= 0) : 0; } return n; };
test('one household cannot close the board, nor make up any number of people, and it takes very many of them together to close it', () => {
  let b = new Standings(newBoard(DAY)); const n = used(b, 7, 'better'); assert(n > 190 && n <= 200, `${n} better runs`); assert(b.S.writes <= WRITES / SHARE); assert(b.spent(7) && !b.spent(8) && !b.full);
  b = new Standings(newBoard(DAY)); for (let i = 0; i < PLACES; i++) b.add('p' + i, 100 + i, { gen: GEN, name: '', look: 0, gear: 'board', score: 1, time: 120, total: 1000, was: null }, NOON); assert(used(b, 7, 'counted') <= WRITES / SHARE); assert(b.S.of <= PLACES + WRITES / SHARE);
  b = new Standings(newBoard(DAY)); let many = 0; while (!b.full) used(b, many++, 'better'); assert(many > 180, `${many} households`); assert(b.S.writes < WRITES + 3);
});

test('whatever happens on a day, what is written down of it stays far below the two megabytes that one value may have', () => {
  const b = new Standings(newBoard(DAY)), { S } = b, hex = (i) => i.toString(16).padStart(16, '0'); let i = 0;
  for (; !b.full; i++) { const id = hex(i); b.add(id, i % HOUSES, { gen: GEN, name: '\u{20000}'.repeat(12), look: 1e9, gear: 'board', score: 1e7 - 0.5, time: 479.99, total: 1e8 + i, was: null }, NOON + i); S.writes += 2; if (i >= PLACES) { b.own('hush', [hex(i - PLACES + 1)], NOON); b.own('off', [hex(i - PLACES + 1)], NOON); } }
  S.away = Array.from({ length: HOUSES }, (_, k) => k); const size = serialize(S).length; assert(S.out.length > 7000 && S.out.length <= WRITES / 2 && S.hushed.length === S.out.length); assert(size < 4e5, `${size} bytes`); const full = serialize({ ...S, out: [], hushed: [], away: [] }).length; assert(full < 5e4, `${full} bytes on a day without the owner`);
});

test('one household is an address of the old kind, or up to 256 networks of the new one', () => {
  assert.equal(houseOf('2003:c1:af00:1210::1'), houseOf('2003:c1:af00:12ff:1:2:3:4')); assert.notEqual(houseOf('2003:c1:af00:1210::1'), houseOf('2003:c1:af00:1310::1')); assert.notEqual(houseOf('2003:c1:af00:10::1'), houseOf('2003:c1:af01:10::1')); assert.equal(houseOf('2003:c1:af00::1'), houseOf('2003:c1:af00:ff::1')); assert.notEqual(houseOf('2003:c1:af00::1'), houseOf('2003:c1:af00:100::1'));
  assert.equal(houseOf('10.0.0.1'), '10.0.0.1'); assert.notEqual(houseOf('10.0.0.1'), houseOf('10.0.0.2')); assert.equal(houseOf('::1'), houseOf('::2')); assert.equal(houseOf(null), ''); assert.equal(houseOf('x:y:z:w'), houseOf('x:y:z:v'));
});

test('a day of thirty thousand people stays inside what it may write, and the number of the board only goes up', () => {
  const b = new Standings(newBoard(DAY)), { S } = b, r = rng(3); let rows = 0, now = startOf(DAY), rev = 0, sent = 0; const best = new Map();
  for (let i = 0; i < 60000; i++) { now += DAYMS / 60000; const id = 'p' + Math.floor(r() * 30000), total = Math.round(80000 * r() * r()), was = best.get(id) ?? null, crowd = Math.floor(r() * 4096); if (b.spent(crowd)) sent++; const a = b.add(id, crowd, { gen: GEN, name: '', look: 0, gear: 'board', score: total, time: 120, total, was }, now); best.set(id, Math.max(was ?? 0, total)); if (a.tally) S.writes = rows += 1 + (a.slot >= 0); assert(S.rev >= rev); if (a.news) assert(S.rev > rev); rev = S.rev; }
  assert.equal(sent, 0, 'nobody of them is told that their household has had its share'); assert.equal(S.of, best.size); assert.equal(S.bins.reduce((x, y) => x + y), best.size); assert(rows < WRITES * 0.75, `${rows} rows`); assert.deepEqual(S.rows.map((q) => q.total), [...best.values()].sort((x, y) => y - x).slice(0, PLACES)); assert(rev < 1e8);
  assert(60_000 + 2 * WRITES < 100_000, 'the rooms and the boards of two days leave something of the free plan');
});

test('one address hands in so many runs in ten minutes and no more, and others are not kept from it', () => {
  const a = new Asks(); let n = 0; while (a.may('1.2.3.4', NOON)) n++; assert.equal(n, 120); assert(a.may('4.3.2.1', NOON)); assert(!a.may('1.2.3.4', NOON + 9 * 60e3)); assert(a.may('1.2.3.4', NOON + 11 * 60e3)); for (let i = 0; i < 2e4; i++) a.may('x' + i, NOON); assert(a.who.size <= 5000);
});

// ---- The object and the way to it ----------------------------------------------------------------------------------------------------------
const HERE = new URL('../worker/', import.meta.url), stand = 'class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }';
async function load(file) { let text = (await readFile(new URL(file, HERE), 'utf8')).replace(/^import .* from 'cloudflare:workers';$/m, stand); for (const [, p] of [...text.matchAll(/from '(\.\/(?:room|day|board|boards)\.js)'/g)]) { const url = await load(p); text = text.replace(`from '${p}'`, () => `from '${url}'`); } return 'data:text/javascript,' + encodeURIComponent(text.replace(/from '(\.[^']+)'/g, (_, p) => `from '${new URL(p, HERE)}'`)).replaceAll("'", '%27'); }
const index = await import(await load('index.js')), { Board } = index;
const world = await raise('free', 202), rides = [1, 2, 3].map((seed) => { const p = new Autopilot(world, { seed }); return record(world, (R, dt) => p.control(R, dt)); }), GHOST = await pack(rides[0].states), RUN = rides[0].run, TOTAL = totalOf(RUN.score, RUN.time, DAY);
const by = async (f) => { const r = poorer(rides[0], f); return { ...r.run, ghost: await pack(r.states), total: totalOf(r.run.score, r.run.time, DAY) }; };

// A server with a clock of its own. rows: written so far, as Cloudflare counts them.
async function server(vars = {}) {
  const days = new Map(), cache = new Map(), real = Date.now, had = globalThis.caches; let now = NOON, objects = 0; Date.now = () => now; const s = { rows: 0, broken: false, days, cache, vars, set now(t) { now = t; }, get now() { return now; }, get objects() { return objects; } };
  globalThis.caches = { default: { match: async (q) => { if (s.broken) throw new Error('no cache'); return cache.get(q.url)?.clone(); }, put: async (q, r) => { if (s.broken) throw new Error('no cache'); cache.set(q.url, r); }, delete: async (q) => cache.delete(q.url) } };
  const at = (name) => {
    let o = days.get(name); if (o) return o; objects++; const box = new Map(); o = { box, alarm: null, slow: 0 }; days.set(name, o);
    const wrote = (n) => { if (s.full) throw new Error('Exceeded allowed rows written'); s.rows += n; };
    const ctx = { storage: { get: async (k) => structuredClone(box.get(k)), put: async (all) => { wrote(Object.keys(all).length); for (const k in all) box.set(k, structuredClone(all[k])); }, setAlarm: async (t) => { wrote(1); o.alarm = t; }, delete: async (k) => { const all = [k].flat(); if (all.length > 128) throw new Error('too many'); wrote(all.length); for (const x of all) box.delete(x); }, deleteAll: async () => { box.clear(); } }, blockConcurrencyWhile: (f) => (o.ready = f()) };
    o.sleep = async () => { o.board = new Board(ctx, {}); await o.ready; }; o.waked = o.sleep(); return o;
  };
  const stub = (name) => new Proxy({}, { get: (_, what) => async (...a) => { const o = at(name); await o.waked; return structuredClone(await o.board[what](...structuredClone(a))); } });
  s.env = { ...vars, BOARD: { idFromName: (n) => n, get: stub }, DAY: { idFromName: () => 0, get: () => { throw new Error('the board has nothing to do with the day of the rooms'); } } };
  s.ask = async (path, o = {}) => { const waits = [], headers = { origin: 'https://coldsmoke.n8builds.dev', 'cf-connecting-ip': '10.0.0.1', ...o.headers }; if (o.body && !('content-length' in headers)) headers['content-length'] = String(o.body.length); const r = await index.default.fetch(new Request('https://x' + path, { ...o, headers }), s.env, { waitUntil: (p) => waits.push(p) }); await Promise.all(waits); return r; };
  s.say = async (path, o) => { const r = await s.ask(path, o); return { status: r.status, ...(await r.json()) }; };
  s.hand = async (m, ghost, { day = DAY, ip = '10.0.0.1', ...headers } = {}) => s.say('/day/' + day, { method: 'POST', body: letter({ v: 1, gen: GEN, key: 'a'.repeat(32), name: 'Ada', look: 3, gear: 'ski', ...RUN, was: null, ...m }, ghost), headers: { 'cf-connecting-ip': ip, ...headers } });
  s.end = () => { Date.now = real; globalThis.caches = had; }; return s;
}
const given = (vars, f) => async () => { const s = await server(vars); try { await f(s); } finally { s.end(); } };

test('looking writes nothing and leaves nothing behind', given({}, async (s) => {
  const r = await s.ask('/day/' + DAY); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'public, max-age=60'); assert.deepEqual(await r.json(), { v: 1, n: DAY, rev: 0, of: 0, bins: Array(64).fill(0), rows: [] });
  await s.ask('/day/' + (DAY - 1)); await s.ask(`/day/${DAY}/${'0'.repeat(16)}/5`); assert.equal(s.rows, 0); for (const o of s.days.values()) { assert.equal(o.box.size, 0); assert.equal(o.alarm, null); }
}));

test('a run handed in is on the board, with its ghost, for whoever looks next', given({}, async (s) => {
  await s.ask('/day/' + DAY); const a = await s.hand({ total: 1e9 }, GHOST); assert.equal(a.status, 200); assert.deepEqual([a.place, a.name, a.board.of, a.board.rows.length], [1, 'Ada', 1, 1]); assert.match(a.id, /^[0-9a-f]{16}$/);
  const [row] = a.board.rows; assert.deepEqual(row, { id: a.id, rev: row.rev, gen: GEN, name: 'Ada', look: 3, gear: 'ski', ...RUN, total: TOTAL }); assert(!JSON.stringify(a).includes('aaaa'), 'the key is nobody\'s business'); assert.equal(s.rows, 3, 'the board, the ghost and the alarm');
  const b = await s.say('/day/' + DAY); assert.equal(b.rev, a.board.rev, 'not the empty one from a moment ago'); assert.equal(b.rows.length, 1);
  const g = await s.ask(`/day/${DAY}/${row.id}/${row.rev}`); assert.equal(g.status, 200); assert.match(g.headers.get('cache-control'), /immutable/); const B = new Uint8Array(await g.arrayBuffer()); assert.deepEqual(B, GHOST); assert.equal(doubts(await unpack(B), row), ''); assert.equal((await s.ask(`/day/${DAY}/${row.id}/${row.rev + 1}`)).status, 404);
  const o = s.days.get(String(DAY)); assert.equal(o.alarm, startOf(DAY + 1) + 2 * DAYMS); assert.deepEqual([...o.box.keys()].sort(), ['board', 'g0']); assert(!JSON.stringify(o.box.get('board')).includes('10.0.0.1'), 'no address is kept');
}));

test('asleep and awake again it is the same board, and at its end it goes without a trace', given({}, async (s) => {
  const a = await s.hand({}, GHOST), o = s.days.get(String(DAY)); s.cache.clear(); await o.sleep(); assert.deepEqual((await s.say('/day/' + DAY)).rows, a.board.rows); const b = await s.hand({ name: 'Ada B', was: TOTAL }); assert.deepEqual([b.status, b.name, b.place, b.board.of], [200, 'Ada B', 1, 1]); assert(b.board.rev > a.board.rev);
  await o.board.alarm(); assert.equal(o.box.size, 0); s.cache.clear(); assert.equal((await s.say('/day/' + DAY)).rows.length, 0);
}));

test('two runs that come at the same moment do not lose one another', given({}, async (s) => {
  const parts = await Promise.all([0.9, 0.8, 0.7, 0.6, 0.5].map(by)), all = await Promise.all(parts.map(({ ghost, score, time }, i) => s.hand({ score, time, key: String(i).repeat(32), name: 'P' + i }, ghost))); assert(all.every((a) => a.status === 200));
  await s.days.get(String(DAY)).sleep(); s.cache.clear(); const b = await s.say('/day/' + DAY); assert.deepEqual(b.rows.map((r) => r.name), ['P0', 'P1', 'P2', 'P3', 'P4']); assert.equal(b.of, 5);
  for (const [i, r] of b.rows.entries()) assert.deepEqual(new Uint8Array(await (await s.ask(`/day/${DAY}/${r.id}/${r.rev}`)).arrayBuffer()), parts[i].ghost, 'and each has their own ghost');
  const twice = await Promise.all([s.hand({ key: '9'.repeat(32) }, GHOST), s.hand({ key: '9'.repeat(32) }, GHOST)]); assert(twice.every((a) => a.status === 200)); assert.equal((await s.say('/day/' + DAY)).of, 6, 'and whoever hands in twice at once is one person');
}));

test('nothing is counted before the ghost is there, and what is wrong is turned away', given({}, async (s) => {
  const why = async (...a) => { const r = await s.hand(...a); return `${r.status} ${r.why}`; }, z = GHOST.slice(); z[500] ^= 255;
  assert.equal(await why({}), '409 send'); assert.equal(await why({ score: RUN.score * 2 }, GHOST), '422 ghost'); assert.equal(await why({}, z), '422 ghost'); assert.equal(await why({ key: 'x' }, GHOST), '400 run'); assert.equal(await why({ time: 3 }, GHOST), '400 run');
  assert.equal(await why({ gen: GEN - 1 }, GHOST), '426 old'); assert.equal(await why({ gen: GEN + 1 }, GHOST), '503 off', 'the page is newer than we are: in a moment'); assert.equal(await why({}, new Uint8Array(70e3)), '413 size'); assert.equal(await why({}, GHOST, { 'content-length': '' }), '413 size');
  assert.equal(await why({}, GHOST, { origin: 'https://evil.example' }), '403 from'); assert.equal(await why({}, GHOST, { origin: '' }), '403 from'); assert.equal(s.rows, 0); assert.equal((await s.say('/day/' + DAY)).of, 0);
}));

test('what a household has used of the day is not forgotten when the board falls asleep, and others do not notice', given({}, async (s) => {
  await s.hand({}, GHOST); const o = s.days.get(String(DAY)), codes = {}; let r, n = 0;
  for (let k = 0; k < 8; k++) { for (let i = 0; i < 125; i++) { r = await s.hand({ name: 'Ada ' + 'abcdefghij'[n++ % 10], was: TOTAL }); codes[`${r.status} ${r.why}`] = (codes[`${r.status} ${r.why}`] || 0) + 1; if (r.status !== 200) break; } s.now += 11e3; await o.sleep(); }
  assert(codes['200 undefined'] > 370 && codes['200 undefined'] <= WRITES / SHARE, JSON.stringify(codes)); assert(codes['429 slow'] >= 3); assert.deepEqual([r.status, r.why], [429, 'full'], 'and not only for a moment'); assert(s.rows <= WRITES / SHARE + 1, `${s.rows} rows`); s.now += 3600e3; assert.equal((await s.hand({ name: 'Ada' })).status, 429);
  const b = await s.hand({ key: 'b'.repeat(32), name: 'Bo' }, GHOST, { ip: '10.0.0.2' }); assert.deepEqual([b.status, b.place, b.name], [200, 2, 'Bo']); assert.equal((await s.hand({ name: 'Ada' }, GHOST, { ip: '10.0.0.3' })).status, 200, 'nor does she, from somewhere else');
}));

test('a household with many networks has twelve places all the same', given({}, async (s) => {
  const hands = []; for (let k = 0; k < 5; k++) for (let i = 0; i < 4; i++) hands.push(await s.hand({ key: (k * 4 + i).toString(16).padStart(32, '0') }, GHOST, { ip: `2003:c1:af00:12${k}${k}::1` })); assert(hands.every((a) => a.status === 200)); assert.equal(hands.at(-1).board.rows.length, PER); assert.equal((await s.hand({ key: 'f'.repeat(32) }, GHOST, { ip: '2003:c1:af00:1311::1' })).board.rows.length, PER + 1);
}));

test('nobody else can take a place or the name on it', given({}, async (s) => {
  const a = await s.hand({}, GHOST), half = await by(0.5); const b = await s.hand({ key: 'b'.repeat(32), name: 'Eve', id: a.id, was: TOTAL }, GHOST); assert.notEqual(b.id, a.id); assert.deepEqual(b.board.rows.map((r) => r.name), ['Ada', 'Eve'], 'as good is behind whoever was first');
  await s.hand({ score: half.score, time: half.time, was: TOTAL }, half.ghost); await s.hand({ score: half.score, time: half.time, was: null }); const c = await s.say('/day/' + DAY); assert.equal(c.rows[0].total, TOTAL, 'and nobody loses theirs by riding worse'); assert.equal(c.of, 2);
  assert.notEqual((await s.hand({}, GHOST, { day: DAY - 1 })).id, a.id); s.now = startOf(DAY + 1) + 1000; assert.notEqual((await s.hand({}, GHOST, { day: DAY + 1 })).id, a.id, 'another number every day');
}));

test('a day begins at its hour, takes runs for half an hour after its end, and can be looked at for two more', given({}, async (s) => {
  s.now = startOf(DAY) - 1; let r = await s.hand({}, GHOST); assert.deepEqual([r.status, r.why, r.today], [404, 'day', DAY - 1]); s.now = startOf(DAY); assert.equal((await s.hand({}, GHOST)).status, 200);
  s.now = startOf(DAY + 1) + LATE - 1; r = await s.hand({ key: 'b'.repeat(32) }, GHOST); assert.equal(r.status, 200); s.now++; r = await s.hand({ key: 'c'.repeat(32) }, GHOST); assert.deepEqual([r.status, r.why, r.today], [410, 'over', DAY + 1]);
  s.now = startOf(DAY + 3) - 1; assert.equal((await s.say('/day/' + DAY)).of, 2); s.now++; assert.equal((await s.say('/day/' + DAY)).status, 404);
  const { objects } = s; for (const p of ['/day/', '/day/new', '/day/1', '/day/99999', `/day/${DAY + 4}`, `/day/${DAY + 3}/x`, `/day/0${DAY}`, `/day/${DAY + 3}/${'g'.repeat(16)}/1`]) assert.equal((await s.ask(p)).status, 404, p); assert.equal(s.objects, objects, 'and nobody makes the server think of days that there are not'); assert.equal((await s.ask('/day/' + (DAY + 3), { method: 'DELETE' })).status, 405);
}));

test('without a cache it is slower and no less right; turned off it says so; and one that falls over takes nothing with it', given({}, async (s) => {
  s.broken = true; const a = await s.hand({}, GHOST); assert.equal(a.status, 200); assert.equal((await s.say('/day/' + DAY)).of, 1); assert.equal((await s.ask(`/day/${DAY}/${a.id}/${a.board.rows[0].rev}`)).status, 200);
  s.env.BOARD_OFF = '1'; assert.deepEqual(await s.say('/day/' + DAY), { status: 503, why: 'off' }); assert.deepEqual(await s.hand({}, GHOST), { status: 503, why: 'off' }); s.env.BOARD_OFF = undefined;
  const { error } = console; console.error = () => {}; try { s.env.BOARD = { idFromName: () => { throw new Error('overloaded'); } }; assert.deepEqual(await s.say('/day/' + DAY), { status: 503, why: 'off' }); s.env.BOARD = undefined; assert.equal((await s.say('/day/' + DAY)).status, 503); } finally { console.error = error; }
}));

test('when nothing more may be written nobody is shown a place that is not written down', given({}, async (s) => {
  const half = await by(0.5); await s.hand({ ...half, ghost: undefined, total: undefined }, half.ghost); s.full = true; const { error } = console; console.error = () => {}; let r; try { r = await s.hand({ was: half.total }, GHOST); } finally { console.error = error; } assert.deepEqual([r.status, r.why], [503, 'full']); s.cache.clear();
  let b = await s.say('/day/' + DAY); assert.deepEqual(b.rows.map((q) => q.total), [half.total], 'what was there is there still'); s.full = false; r = await s.hand({ was: half.total }, GHOST); assert.deepEqual([r.status, r.place, r.board.of], [200, 1, 1]);
  const o = s.days.get(String(DAY)); o.box.get('board').writes = WRITES; await o.sleep(); r = await s.hand({ key: 'b'.repeat(32) }, GHOST); assert.deepEqual([r.status, r.why], [503, 'full']); s.cache.clear(); b = await s.say('/day/' + DAY); assert.equal(b.rows.length, 1, 'and reading goes on');
}));

test('the owner can take off a name or a run, and nobody else can', given({}, async (s) => {
  const a = await s.hand({}, GHOST), body = JSON.stringify({ id: a.id }), own = (what, key, b = body) => s.ask(`/day/${DAY}/${what}`, { method: 'POST', body: b, headers: { authorization: key, origin: '' } }).then((r) => r.status);
  assert.equal(await own('off', 'Bearer '), 404, 'there is no such thing while no key is set'); assert.equal(await own('off', 'Bearer undefined'), 404); s.env.OWNER_KEY = 'secret'; for (const k of ['', 'Bearer ', 'Bearer secre', 'secret', 'Bearer secret2']) assert.equal(await own('off', k), 403, k); assert.equal((await s.ask(`/day/${DAY}/off`)).status, 405);
  assert.equal(await own('hush', 'Bearer secret', '{}'), 404); assert.equal(await own('hush', 'Bearer secret', 'x'), 404); assert.equal(await own('hush', 'Bearer secret'), 200); assert.equal((await s.say('/day/' + DAY)).rows[0].name, '', 'at once, where the cache is ours'); let q = await s.hand({ name: 'Again' }); assert.deepEqual([q.status, q.name, q.quiet], [200, '', true], 'and the page is told, so that it does not ask for another'); await s.days.get(String(DAY)).sleep(); q = await s.hand({ name: 'Again' }); assert.deepEqual([q.name, q.quiet], ['', true]); q = await s.hand({ key: 'e'.repeat(32), name: 'Eve' }, GHOST); assert.deepEqual([q.name, q.quiet], ['Eve', undefined]);
  assert.equal(await own('off', 'Bearer secret', JSON.stringify({ id: [a.id, q.id, 'x', 7] })), 200); assert.equal((await s.say('/day/' + DAY)).of, 0); assert.deepEqual([...s.days.get(String(DAY)).box.keys()], ['board']); assert.equal(await own('off', 'Bearer secret'), 404); const r = await s.hand({}, GHOST); assert.deepEqual([r.status, r.why], [400, 'run']); await s.days.get(String(DAY)).sleep(); assert.equal((await s.hand({}, GHOST)).status, 400, 'also after a nap');
}));

test('the owner clears a household in one go, and nobody from there comes back that day', given({ OWNER_KEY: 'secret' }, async (s) => {
  const from = (i, name, ip) => s.hand({ key: String(i).repeat(32), name }, GHOST, { ip }), rude = []; for (let i = 0; i < 4; i++) rude.push(await from(i, 'Rude', `2003:c1:af00:120${i}::1`)); const ada = await from(8, 'Ada', '9.9.9.9'); assert.equal(ada.board.rows.length, 5);
  const own = (what, m) => s.say(`/day/${DAY}/${what}`, { method: 'POST', body: JSON.stringify(m), headers: { authorization: 'Bearer secret' } }), o = s.days.get(String(DAY)); s.rows = 0; assert.deepEqual(await own('off', { id: rude[2].id, all: true }), { status: 200, done: 4 }); assert.equal(s.rows, 5, 'the board, and the four ghosts');
  assert.deepEqual((await s.say('/day/' + DAY)).rows.map((r) => r.name), ['Ada']); assert.deepEqual([...o.box.keys()].sort(), ['board', 'g4']); await o.sleep(); const r = await from(5, 'Rude', '2003:c1:af00:1277::9'); assert.deepEqual([r.status, r.why], [400, 'run']); assert.equal((await from(5, 'Bo', '2003:c1:af00:1377::9')).status, 200);
  s.full = true; const { error } = console; console.error = () => {}; try { assert.deepEqual(await own('off', { id: ada.id }), { status: 503, why: 'full' }); } finally { console.error = error; s.full = false; } s.cache.clear(); assert.equal((await s.say('/day/' + DAY)).rows.length, 2, 'what could not be written down has not happened');
}));

test('the hundred and first is not asked for a ghost and costs nothing but a count', given({}, async (s) => {
  const top = await by(0.9), o = async () => s.days.get(String(DAY)); await s.hand({}, GHOST); const S = (await o()).box.get('board'), [row] = S.rows; S.rows = Array.from({ length: PLACES }, (_, i) => ({ ...row, id: String(i).padStart(16, '0'), slot: i, crowd: i })); S.of = PLACES; await (await o()).sleep(); s.cache.clear(); s.rows = 0;
  const r = await s.hand({ key: 'b'.repeat(32), score: top.score, time: top.time }); assert.deepEqual([r.status, r.place, r.board.of], [200, 101, 101]); assert(s.rows <= 1); s.now += 100; await s.hand({ key: 'c'.repeat(32), score: top.score, time: top.time }); assert(s.rows <= 1, 'and the next one is counted later'); assert.equal((await s.hand({ key: 'd'.repeat(32), score: Math.ceil(RUN.score * 1.1) })).status, 409);
}));

test('the rooms do not notice', given({}, async (s) => {
  let asked = 0; s.env.DAY.get = () => ({ ask: async () => { asked++; return 'yes'; } }); const at = (p, headers) => s.ask(p, { headers }).then((r) => r.status);
  assert.equal(await at('/room/new'), 426); assert.equal(await at('/room/new', { origin: 'https://evil.example' }), 403); assert.equal(await at('/room/toolong'), 404); assert.equal(await at('/room/'), 404); assert.equal(await at('/daybreak'), 404); assert.equal((await s.ask('/room/new', { method: 'POST' })).status, 404); assert.equal(asked, 0); assert.equal(s.objects, 0);
}));
