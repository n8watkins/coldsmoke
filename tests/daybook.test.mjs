// The page's side of the board of the day: what is shown, what is asked, who rides along, and that nobody loses a run or waits for a server that is not there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Daybook, boardAt } from '../js/daybook.js';
import { addDays } from '../js/keep.js';
import { Standings, newBoard } from '../worker/board-logic.js';
import { opened, pack, unpack, doubts } from '../js/standings.js';
import { DAYMS, LATE, GEN, dayOf, startOf, parOf, totalOf } from '../js/days.js';
import { newKey } from '../js/wire.js';
import { Autopilot } from '../js/autopilot.js';
import { raise, record, poorer } from '../tools/board.mjs';

const DAY = 20815, NOON = startOf(DAY) + 5 * 36e5, world = await raise('free', 202), pilot = new Autopilot(world, { seed: 1 }), RIDE = record(world, (R, dt) => pilot.control(R, dt)), TOTAL = totalOf(RIDE.run.score, RIDE.run.time, DAY);
const look = '~abc', ride = (by = 1, n = DAY) => { const r = poorer(RIDE, by); return { n, ...r.run, look, gear: 'ski', states: r.states, total: totalOf(r.run.score, r.run.time, n) }; };
let books = []; const settled = () => Promise.all(books.map((b) => b.done)), idOf = (key, n) => [...key].reduce((h, c) => (h * 33 + c.charCodeAt(0)) % 281474976710597, n).toString(16).padStart(16, '0');

// Storage, a clock and a server. The server is the real logic of the board without Cloudflare around it.
function place({ now = NOON, wrong = 0, ...o } = {}) {
  const box = new Map(), boards = new Map(), asked = [], w = { box, asked, now, wrong, say: null, rows: null, ghosts: new Map() };
  w.board = (n) => { if (!boards.has(n)) boards.set(n, new Standings(newBoard(n))); return boards.get(n); };
  // Others who are on the board already.
  w.fill = async (n, list) => { for (const { name = '', by = 0.5, time, gen = GEN, crowd } of list) { const r = ride(by, n), run = { gen, name, look: 5, gear: 'board', score: r.score, time: time ?? r.time, was: null }, id = idOf(name + by + n, n); run.total = totalOf(run.score, run.time, n); w.board(n).add(id, crowd ?? asked.length + boards.size + w.ghosts.size, run, w.now); w.ghosts.set(id, r.states); } };
  const answer = (status, data, more) => new Response(data instanceof Uint8Array ? data : JSON.stringify(data), { status, headers: { date: new Date(w.now).toUTCString(), 'cache-control': status === 200 && more !== 'post' ? 'public, max-age=60' : 'no-store' } });
  w.fetch = async (url, q = {}) => {
    const m = /^https:\/\/x\/day\/(\d+)(?:\/(\w+)\/(\d+))?$/.exec(url), n = +m[1], today = dayOf(w.now), post = q.method === 'POST'; asked.push(`${post ? 'POST' : m[2] ? 'GHOST' : 'GET'} ${n}`); const said = await w.say?.(asked.at(-1), q, url); if (said) return said instanceof Response ? said : answer(...said);
    if (n > today || n < today - 2) return answer(404, { why: 'day', today }); const b = w.board(n); if (m[2]) { const r = b.mine(m[2]); return r ? answer(200, await pack(w.ghosts.get(m[2]))) : answer(404, { why: 'gone' }); } if (!post) return answer(200, b.view());
    if (w.now >= startOf(n + 1) + LATE) return answer(410, { why: 'over', today }); const { run, ghost } = opened(q.body, n), id = idOf(run.key, n); w.got = { run, ghost }; if (run.gen !== GEN) return answer(426, { why: 'old' });
    if (b.room(id, 9, run.total)) { if (!ghost) return answer(409, { why: 'send' }); const states = await unpack(ghost); if (doubts(states, run)) return answer(422, { why: 'ghost' }); w.ghosts.set(id, states); }
    b.add(id, 9, run, w.now); return answer(200, { id, place: b.place(id, run.total), name: (b.mine(id) || run).name, ...((b.mine(id)?.quiet || b.S.hushed?.includes(id)) && { quiet: true }), board: b.view() }, 'post');
  };
  w.store = { get: (k, d) => (box.has(k) ? JSON.parse(box.get(k)) : d), set: (k, v) => { box.set(k, JSON.stringify(v)); } }; w.changes = 0;
  w.visit = (more) => { const b = new Daybook({ store: w.store, url: 'https://x/day/', fetch: w.fetch, now: () => w.now + w.wrong, changed: () => { w.changes++; }, ...o, ...more }); books.push(b); return b; }; books = []; return w;
}
const crowd = (n, from = 0.1, to = 0.9) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, by: to - (to - from) * i / Math.max(1, n - 1), crowd: i }));

test('a page without a server: no question goes out, and everything else is there', async () => {
  const w = place(), book = w.visit({ url: null }); await book.peek(); await book.open(); assert.deepEqual(book.state(), { n: DAY, seen: false, mine: null, board: { state: 'off', why: 'none', of: 0, rows: [] }, beside: null, yesterday: null }); assert.equal(book.ghost(), null);
  const r = ride(0.8); assert.deepEqual(book.finish(r), { total: r.total, was: 0, fresh: true }); assert.equal(book.result().run.total, r.total); await settled(); assert.deepEqual(book.result().mine, { score: r.score, time: r.time, total: r.total, place: null });
  assert.deepEqual(book.state().beside, { id: 'me' }); assert.equal(book.ghost().states.length, r.states.length); assert.deepEqual([book.ghost().me, book.ghost().look, book.ghost().gear], [true, look, 'ski']); assert.deepEqual(w.asked, []);
  for (const D of r.states) D.setUint32(4, 0, true); assert.equal(book.ghost().states.at(-1).getUint32(4, true), RIDE.states.at(-1).getUint32(4, true), 'whatever becomes of the tape it was recorded on');
  const later = w.visit({ url: null }); await later.open(); assert.equal(later.ghost().states.length, r.states.length, 'and it rides along after a reload as well'); assert.deepEqual(later.finish(ride(0.5)), { total: ride(0.5).total, was: r.total, fresh: false }); assert.equal(later.state().mine.total, r.total); assert.equal(boardAt(), null, 'outside a page there is none');
});

test('the title asks for nothing before somebody has ridden today, and then for the board alone', async () => {
  const w = place(); await w.fill(DAY, crowd(3)); let book = w.visit(); await book.peek(); assert.deepEqual(w.asked, []); assert.equal(book.state().board.state, 'wait'); book.see(); assert.equal(book.state().seen, true); assert.deepEqual(w.asked, []);
  await book.open(); assert.deepEqual(w.asked, ['GET 20815', 'GHOST 20815']); book.finish(ride()); await settled(); w.asked.length = 0; w.now += 120e3; book = w.visit(); await book.peek(); assert.deepEqual(w.asked, ['GET 20815']); assert.equal(book.state().mine.place, 1); assert.equal(book.state().board.of, 4); await book.peek(); assert.equal(w.asked.length, 1, 'and not again within a minute');
});

test('a run goes to the board with its ghost, and the answer says where one stands and who is next', async () => {
  const w = place(); await w.fill(DAY, crowd(5)); const book = w.visit(); await book.open(); const r = ride(0.6); book.finish(r); let q = book.result(); assert.equal(q.board.state, 'wait'); assert.equal(q.mine.place, null, 'nobody is told a place that nobody has given them'); await settled(); q = book.result();
  assert.deepEqual([q.mine.place, q.board.state, q.board.why, q.board.of], [3, 'ok', '', 6]); assert.deepEqual([q.above.place, q.above.name, q.below.place, q.below.name, q.turned], [2, 'P1', 4, 'P2', false]); assert.deepEqual(q.board.rows.map((x) => x.you), [false, false, true, false, false, false]); assert.deepEqual(Object.keys(q.above), ['id', 'place', 'name', 'total', 'time', 'you']);
  assert.deepEqual(q.run, { score: r.score, time: r.time, total: r.total, was: 0, fresh: true, percent: Math.round((parOf(DAY) / r.time - 1) * 100) }); assert.equal(w.got.run.look, 0, 'what is no look is none'); assert.equal(w.got.run.was, null); assert.equal(w.got.run.gear, 'ski');
  assert.equal(book.state().beside.name, 'P1'); assert.equal(book.ghost().name, 'P1', 'and the next one is here before anybody presses Again'); const posts = () => w.asked.filter((x) => /POST/.test(x)).length; assert.equal(posts(), 1);
  book.finish(ride(0.4)); await settled(); assert.equal(posts(), 1, 'a worse run is no business of the server\'s'); assert.equal(book.result().run.fresh, false); assert.equal(book.result().mine.place, 3); book.finish(ride(0.95)); assert.deepEqual([book.result().mine.place, book.result().above, book.result().board.state], [null, null, 'wait'], 'the place from before is not that of this run'); await settled(); assert.equal(posts(), 2); assert.equal(w.got.run.was, r.total); assert.equal(book.result().mine.place, 1); assert.equal(book.result().above, null); assert.equal(book.result().board.of, 6);
});

test('who rides along: the next one up; oneself for whoever leads; on a first run somebody of the right speed; and whoever was chosen, until they are passed', async () => {
  const w = place(), par = parOf(DAY), as = (worth, time) => ({ by: worth * time / RIDE.run.time, time }); await w.fill(DAY, [{ name: 'Fast', ...as(0.8, par - 9) }, { name: 'Old', ...as(0.75, par), gen: GEN - 1 }, { name: 'Even', ...as(0.5, par + 2) }, { name: 'Last', ...as(0.1, par + 90) }]); const book = w.visit(), who = () => book.state().beside && (book.state().beside.name ?? book.state().beside.id);
  await book.open(); assert.equal(who(), 'Even', 'and nobody from the mountain before'); assert.equal(book.ghost().name, 'Even'); const last = book.state().board.rows.at(-1).id; book.choose(last); assert.equal(who(), 'Last'); assert.equal(book.ghost().name, 'Even', 'until the other is here'); await settled(); assert.equal(book.ghost().name, 'Last');
  book.choose(null); assert.equal(who(), null); assert.equal(book.ghost(), null); book.choose(last); book.finish(ride(0.3)); await settled(); assert.equal(who(), 'Even', 'Last has been passed'); book.choose('me'); assert.equal(who(), 'me'); assert.equal(book.ghost().me, true); book.choose(undefined); assert.equal(who(), 'Even');
  const [first] = book.state().board.rows; book.choose(first.id); await settled(); assert.equal(who(), 'Fast'); book.finish(ride(0.6)); await settled(); assert.equal(who(), 'Fast', 'still ahead'); book.finish(ride(1)); await settled(); assert.equal(book.state().mine.place, 1); assert.equal(who(), 'me'); assert.equal(book.ghost().states.length, RIDE.states.length);
  const old = book.state().board.rows.find((r) => r.name === 'Old').id; book.choose(old); assert.equal(who(), 'me', 'and nobody can choose a ghost that would ride through the trees');
});

test('a ghost that is gone meanwhile, or is none, makes way for the next one', async () => {
  const w = place(); await w.fill(DAY, crowd(4)); let gone = ''; w.say = (what, q, url) => { if (what !== 'GHOST 20815') return null; gone ||= url; return url === gone ? [404, { why: 'gone' }] : null; }; const book = w.visit(); await book.open(); await settled(); assert(book.ghost()); assert(!gone.includes(book.ghost().id)); assert.equal(book.ghost().id, book.state().beside.id);
  const v = place(); await v.fill(DAY, crowd(4)); v.say = (what) => (/GHOST/.test(what) ? [200, new Uint8Array(500)] : null); const other = v.visit(); await other.open(); await settled(); assert.equal(other.ghost(), null); assert(v.asked.length <= 4, 'and it does not go through all of them');
});

test('ten rows: the first ten, or the first four and six around whoever is further down', async () => {
  const w = place(); await w.fill(DAY, crowd(60)); const book = w.visit(); await book.open(); assert.deepEqual(book.state().board.rows.map((r) => r.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  book.finish(ride(0.5)); await settled(); const { place: p } = book.state().mine; assert(p > 20 && p < 50, p); assert.deepEqual(book.state().board.rows.map((r) => r.place), [1, 2, 3, 4, p - 3, p - 2, p - 1, p, p + 1, p + 2]); assert.equal(book.state().board.rows[7].you, true);
  const v = place(); await v.fill(DAY, crowd(60)); const low = v.visit(); low.finish(ride(0.05)); await settled(); assert.equal(low.state().mine.place, 61); assert.deepEqual(low.state().board.rows.map((r) => r.place), [1, 2, 3, 4, 56, 57, 58, 59, 60, 61]); assert.equal(low.result().below, null);
});

test('below the hundred: no ghost goes up, the place is about right, and the hundredth is the one to beat', async () => {
  const w = place(); await w.fill(DAY, crowd(100, 0.3)); const book = w.visit(); await book.open(); book.finish(ride(0.1)); await settled(); assert.equal(w.got.ghost, null); const q = book.result(); assert.equal(q.mine.place, 101); assert.equal(q.above.place, 100); assert.equal(q.ask, null, 'nobody would see the name'); assert.equal(q.board.rows.length, 10); assert.deepEqual(book.state().beside, { id: 'me' });
  w.board(DAY).own('off', w.board(DAY).S.rows.at(-1).id, w.now); w.now += 1000; book.finish(ride(0.2)); await settled(); assert.equal(book.result().mine.place, 100, 'a place has become free that we did not know of: then the ghost goes after it'); assert(w.got.ghost); assert.equal(w.asked.filter((x) => /POST/.test(x)).length, 3);
});

test('a run that could not be handed in is owed, over a reload, and goes out until half an hour after the turn', async () => {
  const w = place(); let book = w.visit(); w.say = () => { throw new TypeError('no line'); }; const r = ride(0.7); book.finish(r); await settled(); assert.deepEqual([book.result().board.state, book.result().board.why, book.result().mine.place], ['off', 'down', null]); assert.equal(book.result().run.total, r.total);
  w.say = null; w.asked.length = 0; w.now = startOf(DAY + 1) + LATE - 5000; book = w.visit(); await book.peek(); assert.deepEqual(w.asked, ['POST 20815'], 'from the title, though today is another day'); assert.equal(w.board(DAY).S.rows[0].total, r.total); assert(w.got.ghost); await book.open(); assert(!w.asked.slice(1).some((x) => /POST/.test(x)), 'and once is enough');
  const v = place(); v.say = () => { throw new TypeError('no line'); }; v.visit().finish(r); await settled(); v.say = null; v.asked.length = 0; v.now = startOf(DAY + 1) + LATE; await v.visit().peek(); assert.deepEqual(v.asked, [], 'later nobody would take it');
});

test('what the server says no to is not said again, and what it has no time for waits', async () => {
  for (const [status, why, shown, again] of [[400, 'run', '', 0], [422, 'ghost', '', 0], [426, 'old', 'old', 0], [410, 'over', 'over', 0], [413, 'size', '', 0], [429, 'slow', 'down', 1], [503, 'full', 'full', 1], [503, 'off', 'down', 1], [500, undefined, 'down', 1]]) {
    const w = place(), posts = () => w.asked.filter((x) => /POST/.test(x)).length; await w.fill(DAY, crowd(2)); w.say = (what) => (/POST/.test(what) ? [status, { why }] : null); let book = w.visit(); await book.open(); book.finish(ride(0.7)); await settled(); assert.equal(posts(), 1, why);
    const { board, mine } = book.result(); assert.deepEqual([board.state, board.why, mine.place, mine.total], ['ok', shown, null, ride(0.7).total], why); if (status === 429 || why === 'full') { await book.open(); assert.equal(posts(), 1, 'not in the same breath'); }
    w.say = null; book = w.visit(); await book.open(); assert.equal(posts(), 1 + again, `${why}: at the next visit`); assert.equal(book.state().mine.place, again ? 2 : null); book.finish(ride(0.99)); await settled(); assert.equal(book.state().mine.place, 1, 'and a better run is a new one');
  }
});

test('a server that never answers holds nobody up, and an answer that comes too late does no harm', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const until = async (what, f) => { for (let i = 0; !f(); i++) { assert(i < 1e5, what); await new Promise((r) => setImmediate(r)); } }, tick = (ms) => t.mock.timers.tick(ms), board = () => book.state().board;
  const w = place(); let free; const wait = new Promise((r) => { free = r; }); w.say = () => wait.then(() => null); const book = w.visit(); let open = false; book.open().then(() => { open = true; }); await until('it asks', () => w.asked.length === 1); assert.equal(board().state, 'wait'); tick(5999); await new Promise((r) => setImmediate(r)); assert.equal(open, false); tick(1); await until('it gives up', () => open); await until('and says so', () => board().state === 'off'); assert.equal(board().why, 'down');
  assert.equal(book.finish(ride()).total, TOTAL); assert.equal(book.result().board.state, 'wait'); assert.equal(book.result().run.total, TOTAL); tick(0); await until('it hands in', () => w.asked.length === 2); tick(15e3); await until('it looks at least', () => w.asked.length === 3); tick(6e3); await until('it gives up again', () => board().state === 'off'); free(); for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r));
  assert.equal(book.result().board.state, 'off'); assert.equal(book.result().mine.place, null); w.say = null; await book.open(); assert.equal(book.state().mine.place, 1); assert.equal(board().of, 1, 'and it is counted once');
});

test('a clock that is a day out is put right by the first answer, and one that is a minute out is left alone', async () => {
  for (const wrong of [DAYMS, -DAYMS, 3 * DAYMS + 5e6]) { const w = place({ wrong }), book = w.visit(); await w.fill(DAY, crowd(2)); assert.notEqual(book.n, DAY); const before = w.changes; await book.open(); assert.equal(book.n, DAY, `${wrong}`); assert.equal(book.state().board.of, 2); assert(w.changes > before); book.finish(ride()); await settled(); assert.equal(book.result().mine.place, 1); assert.equal(book.result().turned, false); }
  const w = place({ wrong: 60e3 }), book = w.visit(); await book.open(); assert.equal(book.off, 0); w.now = startOf(DAY + 1) - 30e3; assert.equal(book.n, DAY + 1); await book.open(); assert.equal(book.n, DAY, 'unless it says another day than the server'); assert.equal(book.state().board.state, 'ok'); w.now += 61e3; assert.equal(book.n, DAY + 1); await book.open(); assert.equal(book.n, DAY + 1);
  const x = place(); x.visit().finish(ride()); await settled(); x.wrong = -9 * DAYMS; const lost = x.visit(); lost.see(); assert.equal(lost.state().mine, null); await lost.open(); assert.equal(lost.state().mine.total, TOTAL, 'and nothing is thrown away before we know what day it is'); assert.deepEqual(Object.keys(x.store.get('days').days), [String(DAY)]);
  const v = place({ wrong: 2 * DAYMS }); v.say = () => { const today = dayOf(v.now); return v.asked.length === 1 ? new Response(JSON.stringify({ why: 'day', today }), { status: 404, headers: { 'cache-control': 'no-store' } }) : null; }; const blind = v.visit(); await blind.open(); assert.equal(blind.n, DAY, 'also from an answer without a date');
  const u = place(), late = u.visit(); u.now = startOf(DAY + 1) + 20e3; u.say = () => new Response(JSON.stringify(u.board(DAY + 1).view()), { headers: { date: new Date(u.now - 50e3).toUTCString(), 'cache-control': 'public, max-age=60' } }); await late.open(); assert.equal(late.n, DAY + 1, 'an answer that was kept for a minute does not turn the day back');
});

test('the day turns while somebody is on the hill: the run counts for the day it began on, for half an hour', async () => {
  const w = place({ now: startOf(DAY + 1) - 60e3 }), book = w.visit(); await book.open(); w.now += 160e3; book.finish(ride(0.8)); await settled(); let q = book.result(); assert.deepEqual([q.n, q.turned, q.mine.place, q.board.why], [DAY, true, 1, '']); assert.deepEqual([book.n, book.state().n, book.state().mine], [DAY + 1, DAY + 1, null]);
  w.now = startOf(DAY + 1) + LATE + 1; book.finish(ride(0.9)); await settled(); q = book.result(); assert.deepEqual([q.turned, q.board.why, q.run.fresh], [true, 'over', true]); assert.equal(q.mine.total, ride(0.9).total); assert.equal(w.board(DAY).S.rows[0].total, ride(0.8).total);
  const next = w.visit(); await next.open(); assert.deepEqual(next.state().yesterday, { n: DAY, name: '', total: ride(0.8).total }, 'nobody has been down today, so there is yesterday\'s best'); assert(!w.asked.slice(-3).some((x) => /POST/.test(x)));
});

test('the board that a browser has kept for a minute does not take away what has just been handed in', async () => {
  const w = place(); await w.fill(DAY, crowd(3)); let book = w.visit(); await book.open(); const old = w.board(DAY).view(), kept = () => new Response(JSON.stringify(old), { headers: { date: new Date(w.now).toUTCString(), 'cache-control': 'public, max-age=60' } }); w.now += 5000; book.finish(ride()); await settled(); assert.equal(book.state().mine.place, 1);
  w.say = (what, q) => (/GET/.test(what) && q.cache !== 'reload' ? kept() : null); w.now += 61e3; await book.open(); assert.equal(book.state().mine.place, 1, 'the newer of the two stays'); book = w.visit(); await book.peek(); assert.equal(book.state().mine.place, 1, 'and after a reload it is asked for past the cache'); assert.equal(w.asked.filter((x) => x === 'GET 20815').length, 4);
});

test('a name is asked for once a day until somebody answers, may be refused, and can be changed', async () => {
  const w = place(); let book = w.visit(); const posts = () => w.asked.filter((x) => /POST/.test(x)).length, rider = () => w.board(DAY).S.rows[0]; book.finish(ride(0.5)); assert.equal(book.result().ask, null, 'not before the run is there'); await settled(); let q = book.result(); assert.match(q.ask, /^[A-Z][a-z]+ [A-Z][a-z]+$/); assert.equal(q.refused, false); assert.equal(book.result().ask, q.ask, 'and always the same one'); assert.equal(rider().name, '');
  book.finish(ride(0.6)); await settled(); assert.equal(book.result().ask, null, 'whoever does not answer is left alone'); book = w.visit(); book.finish(ride(0.7)); await settled(); assert.equal(book.result().ask, null); const n = posts(); book.rename(); assert.notEqual(book.result().ask, null); book.sign('f u c k'); q = book.result(); assert.equal(q.refused, true); assert(q.ask); await settled(); assert.equal(posts(), n, 'the server need not hear of it');
  book.sign('  Pip '); assert.equal(book.result().ask, null); await settled(); assert.equal(rider().name, 'Pip'); assert.equal(w.got.ghost, null); assert.equal(rider().total, ride(0.7).total); assert.equal(book.result().board.rows[0].name, 'Pip'); assert.equal(posts(), n + 1); book.rename(); assert.equal(book.result().ask, 'Pip'); book.sign(''); await settled(); assert.equal(rider().name, ''); assert.equal(book.result().ask, null);
  w.now += DAYMS; book = w.visit(); book.finish(ride(0.5, DAY + 1)); await settled(); assert.equal(book.result().ask, null, 'no name is an answer as well'); book.sign('Pip'); await settled(); w.now += DAYMS; book = w.visit(); book.finish(ride(0.5, DAY + 2)); await settled(); assert.equal(w.board(DAY + 2).S.rows[0].name, 'Pip', 'and a name is used again');
  w.board(DAY + 2).own('hush', w.board(DAY + 2).S.rows[0].id, w.now); book = w.visit(); await book.open(); const m = posts(); await book.open(); await settled(); assert.equal(posts(), m, 'a name that was taken off is not put up again and again');
  const v = place(); v.store.set('name', 'Zoë'); const known = v.visit(); known.finish(ride(0.5)); await settled(); assert.equal(known.result().ask, 'Zoë', 'what they are called in a room');
});

test('a name that got no answer is owed: it says so, and the same visit still puts it up', async () => {
  for (const how of ['line', 429, 503]) {
    const w = place(), book = w.visit(), posts = () => w.asked.filter((x) => /POST/.test(x)).length, name = () => w.board(DAY).S.rows[0].name; book.finish(ride(0.5)); await settled(); book.result(); w.say = (what) => { if (!/POST/.test(what)) return null; if (how === 'line') throw new TypeError('no line'); return [how, { why: how === 429 ? 'slow' : 'off' }]; };
    const n = posts(); book.sign('Pip'); assert.equal(book.result().board.state, 'wait', 'it is on its way'); await settled(); assert.equal(posts(), n + 1); let q = book.result(); assert.deepEqual([q.board.why, q.mine.place, q.ask, name()], ['name', 1, null, ''], how); book.rename(); assert.equal(book.result().ask, 'Pip'); assert.equal(book.result().board.why, '', 'one thing at a time'); book.asks = null;
    if (how !== 'line') { await book.open(); assert.equal(posts(), n + 1, 'not in the same breath'); } w.say = null; w.now += how === 429 ? 601e3 : 31e3; await book.open(); assert.equal(name(), 'Pip', how); q = book.result(); assert.equal(q.board.why, ''); const m = posts(); await book.open(); assert.equal(posts(), m, 'and once is enough');
  }
  const w = place(), book = w.visit(); book.finish(ride(0.5)); await settled(); w.say = (what) => (/POST/.test(what) ? [400, { why: 'run' }] : null); book.sign('Pip'); await settled(); const n = w.asked.length; await book.open(); await settled(); assert(!w.asked.slice(n).some((x) => /POST/.test(x)), 'a no is an answer'); assert.equal(book.result().board.why, '');
});

test('a question that came up while they were riding again is still asked, and once', async () => {
  const w = place(), book = w.visit(); let free; const wait = new Promise((r) => { free = r; }); w.say = (what) => (/POST/.test(what) ? wait.then(() => null) : null); book.finish(ride(0.5)); await new Promise((r) => setTimeout(r, 20)); assert.equal(book.result().ask, null); free(); await settled(); // the results are gone by now: nobody looks
  assert.equal(w.store.get('days').asked, 0, 'not written down before anybody has seen it'); book.finish(ride(0.4)); await settled(); assert.match(book.result().ask, /\w+ \w+/); assert.equal(w.store.get('days').asked, DAY); book.finish(ride(0.3)); await settled(); assert.equal(book.result().ask, null);
});

test('after a server that had no time for us it is tried again half a minute later, after one that had too much in ten', async () => {
  for (const [status, why, ms] of [[503, 'off', 31e3], [503, undefined, 31e3], [503, 'full', 601e3], [429, 'slow', 601e3]]) { const w = place(), book = w.visit(), posts = () => w.asked.filter((x) => /POST/.test(x)).length; w.say = (what) => (/POST/.test(what) ? [status, { why }] : null); book.finish(ride(0.5)); await settled(); w.say = null; await book.open(); assert.equal(posts(), 1); w.now += ms - 2000; await book.open(); assert.equal(posts(), 1, `${why} at once`); w.now += 2000; await book.open(); assert.equal(posts(), 2, why); assert.equal(book.state().mine.place, 1); }
});

test('whoever has had their name taken off is not asked for another one, and is told', async () => {
  const w = place(), book = w.visit(), posts = () => w.asked.filter((x) => /POST/.test(x)).length; book.finish(ride(0.5)); await settled(); book.sign('Rude Word'); await settled(); const { S } = w.board(DAY); w.board(DAY).own('hush', S.rows[0].id, w.now); w.now += 1000; book.finish(ride(0.4)); await settled(); assert.equal(book.result().board.why, '', 'nobody has told us yet');
  book.rename(); book.sign('Kim'); await settled(); const q = book.result(); assert.deepEqual([q.ask, q.refused, q.board.state, q.board.why, q.mine.place], [null, false, 'ok', 'hushed', 1]); const n = posts(); book.rename(); assert.equal(book.result().ask, null, 'there is none that would be taken'); await book.open(); await settled(); assert.equal(posts(), n); assert.equal(book.state().board.why, '', 'the briefing has nothing to do with it'); book.finish(ride(0.8)); await settled(); assert.deepEqual([book.result().ask, book.result().board.why, S.rows[0].name], [null, 'hushed', '']);
  const v = place(), other = v.visit(); other.finish(ride(0.5)); await settled(); other.result(); v.say = (what, q) => (/POST/.test(what) ? [200, { id: v.board(DAY).S.rows[0].id, place: 1, name: '', board: v.board(DAY).view() }] : null); other.sign('Odd'); await settled(); assert.deepEqual([other.result().refused, other.result().board.why], [true, ''], 'one that the board would rather not have is another matter');
});

test('a run without a place for good: it does not go on looking, and asks the board for it once and not at every look', async () => {
  const w = place(); await w.fill(DAY, crowd(12, 0.5, 0.9).map((o) => ({ ...o, crowd: 9 }))); const book = w.visit(), gets = () => w.asked.filter((x) => /GET/.test(x)).length; await book.open(); book.finish(ride(0.3)); await settled(); const q = book.result(); assert.deepEqual([q.board.state, q.board.why, q.mine.place, q.above, q.ask], ['ok', '', null, null, null], 'twelve of them are from the same address'); assert.equal(w.board(DAY).S.of, 13);
  const n = gets(); w.now += 61e3; await book.open(); assert.equal(gets(), n + 1); const later = w.visit(); await later.open(); const m = gets(); w.now += 61e3; await later.open(); assert.equal(gets(), m + 1, 'after a reload it has to find out once'); w.board(DAY).own('off', w.board(DAY).S.rows[0].id, w.now); w.now += 61e3; later.finish(ride(0.95)); await settled(); assert.equal(later.result().mine.place, 1);
});

test('while the board that is here is an old one it says that it is looking', async () => {
  const w = place(), a = w.visit(), b = w.visit(); await a.open(); w.now += 61e3; b.finish(ride(0.8)); await settled(); let free; const wait = new Promise((r) => { free = r; }); w.say = () => wait.then(() => null); a.finish(ride(0.5)); await new Promise((r) => setTimeout(r, 20)); assert.deepEqual([a.result().board.state, a.result().mine.place], ['wait', null]); free(); await settled(); assert.deepEqual([a.result().board.state, a.result().mine.place], ['ok', 1]);
});

test('a ghost that takes its time is still fetched, and one that got lost on the way is asked for once more', async (t) => {
  { const w = place(); await w.fill(DAY, crowd(1)); let n = 0; w.say = (what) => { if (/GHOST/.test(what) && !n++) throw new TypeError('no line'); return null; }; const book = w.visit(); await book.open(); assert.equal(book.ghost().name, 'P0'); assert.equal(n, 2); }
  { const w = place(); await w.fill(DAY, crowd(1)); w.say = (what) => { if (/GHOST/.test(what)) throw new TypeError('no line'); return null; }; const book = w.visit(); await book.open(); assert.equal(w.asked.filter((x) => /GHOST/.test(x)).length, 2, 'and not for ever'); }
  t.mock.timers.enable({ apis: ['setTimeout'] }); const until = async (f) => { for (let i = 0; !f(); i++) { assert(i < 1e5); await new Promise((r) => setImmediate(r)); } }, w = place(); await w.fill(DAY, crowd(1)); let free; const wait = new Promise((r) => { free = r; }); w.say = (what) => (/GHOST/.test(what) ? wait.then(() => null) : null);
  const book = w.visit(); let open = false; book.open().then(() => { open = true; }); await until(() => w.asked.some((x) => /GHOST/.test(x))); t.mock.timers.tick(7000); await until(() => open); assert.equal(book.ghost(), null); const before = w.changes; free(); await until(() => book.ghost()); assert.equal(book.ghost().name, 'P0'); await until(() => w.changes > before); assert.equal(w.asked.filter((x) => /GHOST/.test(x)).length, 1);
});

test('a name given while nobody answers goes up as soon as somebody does', async () => {
  const w = place(); let book = w.visit(); book.finish(ride(0.5)); await settled(); w.say = () => { throw new TypeError('no line'); }; book.sign('Pip'); await settled(); assert.equal(w.board(DAY).S.rows[0].name, ''); w.say = null; w.now += 61e3; book = w.visit(); await book.open(); assert.equal(w.board(DAY).S.rows[0].name, 'Pip');
});

test('a name that got no answer goes up after a reload too, even if the day has turned meanwhile', async () => {
  const w = place({ now: startOf(DAY + 1) - 60e3 }); await w.fill(DAY, crowd(3)); let book = w.visit(); await book.open(); book.finish(ride(0.5)); await settled(); w.say = () => { throw new Error('no line'); }; w.now += 120e3; book.sign('Pip'); await settled(); w.say = null;
  book = w.visit(); w.asked.length = 0; await book.peek(); await settled(); assert.equal(w.board(DAY).S.rows.filter((r) => r.name === 'Pip').length, 1, w.asked.join()); w.asked.length = 0; w.now += LATE; await w.visit().peek(); assert.deepEqual(w.asked, [], 'and after the half hour nobody asks for it');
});

test('whoever is on the board already is not promised that their best goes up', async () => {
  const w = place(); await w.fill(DAY, crowd(3)); let book = w.visit(); await book.open(); book.finish(ride(0.5)); await settled(); w.say = () => [503, { why: 'off' }]; book = w.visit(); await book.open(); book.finish(ride(0.3)); await settled(); assert.deepEqual([book.result().board.state, book.result().owed], ['off', false]);
  book.finish(ride(0.7)); await settled(); assert.equal(book.result().owed, true);
});

test('two tabs: one key, the better run of the two, and neither forgets what the other knows', async () => {
  const w = place(), a = w.visit(), b = w.visit(); a.finish(ride(0.5)); await settled(); a.sign('Pip'); await settled(); w.now += 1000; b.finish(ride(0.8)); await settled(); assert.equal(w.board(DAY).S.rows.length, 1); assert.equal(w.board(DAY).S.of, 1); assert.equal(w.board(DAY).S.rows[0].name, 'Pip'); assert.equal(w.got.run.was, ride(0.5).total);
  assert.deepEqual(a.finish(ride(0.6)), { total: ride(0.6).total, was: ride(0.8).total, fresh: false }); await settled(); a.see(); assert.equal(w.store.get('days').name, 'Pip'); await a.open(); assert.equal(a.ghost().states.at(-1).getUint32(4, true), RIDE.states.at(-1).getUint32(4, true)); assert.equal(w.store.get('day-tape').total, ride(0.8).total);
});

test('rubbish in the storage and rubbish from the server are as good as nothing', async () => {
  for (const [days, tape] of [['x', 7], [{ key: 5, name: 3, days: [1, 2] }, { n: DAY }], [{ days: { [DAY]: { total: 'x' }, x: 1 } }, { n: DAY, gen: GEN, total: 5, B: '%%%' }], [{ days: { [DAY]: { score: 5, time: 100, total: 5 } } }, { n: DAY, gen: GEN, total: 5, B: 'AAAA' }], [null, null]]) {
    const w = place(); w.store.set('days', days); w.store.set('day-tape', tape); const book = w.visit(); await book.open(); assert.equal(book.ghost(), null); book.finish(ride(0.5)); await settled(); assert.equal(book.state().mine.place, 1); assert.match(w.store.get('days').key, /^[0-9a-f]{32}$/);
  }
  for (const bad of ['', '<html>', 'null', '{}', JSON.stringify({ v: 1, n: DAY, rows: 5, bins: [] }), JSON.stringify({ v: 1, n: DAY + 1, rows: [], bins: Array(64).fill(0) })]) { const w = place(); w.say = () => new Response(bad, { headers: { 'cache-control': 'no-store' } }); const book = w.visit(); await book.open(); assert.equal(book.state().board.state, 'off', bad); assert.equal(book.n, DAY); }
  const w = place(); w.say = () => [200, { v: 2 }]; const book = w.visit(); await book.open(); assert.equal(book.state().board.why, 'old');
  const v = place(); v.say = () => [200, { v: 1, n: DAY, rev: 1, of: 'x', bins: Array(64).fill(null), rows: [null, 5, { id: 'x' }, { id: 'a'.repeat(16), time: 100, total: 5, name: '\u202e<b>'.repeat(9), look: {}, gear: 1, gen: GEN }] }]; const odd = v.visit(); await odd.open(); const { rows, of } = odd.state().board; assert.deepEqual([rows.length, of], [1, 1]); assert(!/\u202e/.test(rows[0].name) && rows[0].name.length <= 12);
});

test('a browser that cannot pack reads the board and keeps its best, but hands nothing in', async () => {
  const had = globalThis.CompressionStream; delete globalThis.CompressionStream; const w = place(); try { w.board(DAY).add('a'.repeat(16), 1, { gen: GEN, name: 'Ada', look: 0, gear: 'board', score: 5, time: 100, total: 5, was: null }, w.now); const book = w.visit(); await book.open(); assert.deepEqual([book.state().board.state, book.state().board.why, book.state().board.of, book.state().beside], ['ok', 'browser', 1, null]); book.finish(ride()); await settled(); assert.equal(book.result().mine.total, TOTAL); assert.equal(book.result().mine.place, null); assert.equal(book.ghost().me, true); assert(!w.asked.some((x) => /POST|GHOST/.test(x))); } finally { globalThis.CompressionStream = had; }
});

test('a run of more than eight minutes does not count, and keeps no later one off the board', async () => {
  const w = place(), book = w.visit(), slow = { ...ride(9), time: 513.34 }, total = totalOf(slow.score, 513.34, DAY); assert(total > ride(0.6).total * 1.2, 'it has more points than the one after it'); assert.deepEqual(book.finish(slow), { total, was: 0, fresh: false }); assert.equal(book.result().run.long, true); await settled(); let q = book.result(); assert.deepEqual([q.mine, q.run.total, q.board.state, q.ask], [null, total, 'ok', null]); assert(!w.asked.some((x) => /POST/.test(x))); assert.equal(book.ghost(), null, 'nor does it ride beside anybody');
  assert.deepEqual(book.finish(ride(0.6)), { total: ride(0.6).total, was: 0, fresh: true }); await settled(); q = book.result(); assert.deepEqual([q.mine.place, q.run.long], [1, undefined]); assert.deepEqual(book.finish(slow), { total, was: ride(0.6).total, fresh: false }); await settled(); assert.deepEqual([book.result().mine.place, book.result().mine.total], [1, ride(0.6).total]); const edge = w.visit(); edge.finish({ ...ride(2), time: 480 }); assert.equal(edge.result().run.long, undefined, 'eight minutes are not too many'); await settled();
});

test('a run too short for the board is still the own best', async () => {
  { const w = place(), book = w.visit(); book.finish({ ...ride(), time: 30 }); await settled(); assert.equal(book.state().mine.time, 30); assert(!w.asked.some((x) => /POST/.test(x))); assert.equal(book.state().mine.place, null); }
  const w = place(), book = w.visit(); assert.deepEqual(book.finish({ ...ride(0), n: DAY }), { total: 0, was: 0, fresh: true }); await settled(); assert.equal(book.state().mine.place, 1, 'and nothing at all is a result'); assert.equal(book.finish({ ...ride(0.5), states: [] }).fresh, true); await settled(); assert.equal(book.state().board.of, 1);
  w.now += 9 * DAYMS; assert.equal(book.state().mine, null); assert.doesNotThrow(() => book.result()); book.see(); assert.doesNotThrow(() => book.result()); assert.equal(book.finish(ride(0.5)).fresh, true); await settled(); assert.doesNotThrow(() => book.result());
});

test('what two tabs remember of the days adds up', () => {
  const k = 'a'.repeat(32), id = 'b'.repeat(16), one = { score: 9, time: 100, total: 9, id, sent: 9 }, two = { score: 12, time: 90, total: 12, id: '', sent: -1 };
  assert.deepEqual(addDays({ key: k, name: 'Ada', asked: 5, seen: 6, days: { 20815: one, 20814: two } }, { days: { 20815: two, 20816: one, 20817: one } }), { key: k, name: 'Ada', asked: 5, seen: 6, days: { 20815: { ...two, id, sent: 9 }, 20816: one, 20817: one } });
  assert.deepEqual(addDays({ name: 'Ada', key: k }, { name: '', key: 'c'.repeat(32), seen: 7 }), { key: 'c'.repeat(32), name: '', asked: 0, seen: 7, days: {} }); assert.deepEqual(addDays(undefined, null), { key: '', name: null, asked: 0, seen: 0, days: {} }); assert.equal(newKey().length, 32);
});
