// What the signs of the run of the day say, in every state it can be in. Where they hang is in tests/hud.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateOf, empty, besideYou, fits, late, made, more, note, nth, onward, says, untilOf, where } from '../js/today.js';
import { startOf } from '../js/days.js';

const N = 20815, me = { score: 7000, time: 100, total: 8000, place: 2 }, row = (place, name = '', total = 9000, more = {}) => ({ id: `r${place}`, place, name, total, time: 90, you: false, ...more });
const day = (o = {}) => ({ n: N, seen: true, mine: null, beside: null, yesterday: null, above: null, below: null, turned: false, run: { score: 7000, time: 100, total: 8000, percent: 14, fresh: true, was: 0 }, ...o, board: { state: 'ok', why: '', of: 0, rows: [], ...o.board } });
const at = (place, of, o = {}) => day({ mine: { ...me, place }, ...o, board: { of, rows: [row(place - 1, 'Maja'), row(place, '', 8000, { you: true })], ...o.board } });
const clock = (zone, n = N) => { const was = process.env.TZ; process.env.TZ = zone; try { return untilOf(n); } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; } };

test('places are written as people say them', () => assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 102, 111, 1003].map(nth), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '102nd', '111th', '1,003rd']));

test('the leaf has the same date everywhere, and the next one comes by the clock on the wall', () => {
  assert.deepEqual(dateOf(N), { n: 28, mon: 'Dec', text: '28 December' }); assert.equal(dateOf(N + 4).text, '1 January'); assert.equal(dateOf(N + 65).text, '3 March');
  const was = process.env.TZ; try { for (const zone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) { process.env.TZ = zone; assert.equal(dateOf(N).text, '28 December', zone); } } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  // Seven in the morning UTC, of the next day; in summer an hour later on the same wall.
  assert.match(clock('Europe/Zurich'), /^0?8:00/); assert.match(clock('America/Los_Angeles'), /^(11:00\sPM|23:00)/); assert.match(clock('Asia/Kolkata'), /^(12:30\sPM|12:30)/); assert.match(clock('Europe/Zurich', N + 200), /^0?9:00/);
  assert.equal(new Date(startOf(N + 1)).toISOString(), '2026-12-29T07:00:00.000Z');
});

test('on the title: how it stands, or what it is, and never the name of a stranger', () => {
  const s = (d) => says(d, 'Trees, then a park');
  assert.equal(s(day({ board: { of: 38, rows: [row(1, 'Maja')] } })), 'Trees, then a park'); assert.equal(s(at(5, 39)), 'You are 5th of 39 today'); assert.equal(s(at(100, 640)), 'You are 100th of 640 today'); assert.equal(s(at(101, 640)), 'About 101st of 640');
  assert.equal(s(at(1, 39)), 'You lead, 38 people behind you'); assert.equal(s(at(1, 2)), 'You lead, 1 person behind you'); assert.equal(s(at(1, 1)), 'You are the only one so far');
  for (const [state, why] of [['wait', ''], ['off', 'down'], ['off', 'full'], ['off', 'none']]) assert.equal(s(day({ mine: me, board: { state, why } })), 'Your best today: 8,000', state + why); assert.equal(s(day({ mine: { ...me, place: null } })), 'Your best today: 8,000');
  assert.equal(s(at(7, 3)), 'You are 7th of 7 today', 'fewer people than places');
  for (const d of [at(5, 39), at(1, 39), at(300, 640), day({ board: { of: 9, rows: [row(1, 'Maja')] } })]) assert(!s(d).includes('Maja'));
});

test('under Drop in: what is missing, or when the next one comes', () => {
  assert.match(note(day({ board: { of: 3, rows: [row(1)] } })), /^A new mountain comes at \d/); assert.match(note(day({ mine: me, board: { state: 'off', why: 'down' } })), /^A new mountain comes at/);
  assert.equal(note(at(1, 9)), 'Nobody is above you'); assert.equal(note(at(5, 9)), '1,001 more and you pass Maja'); assert.equal(note(at(5, 9, { board: { rows: [row(4)] } })), '1,001 more for 4th'); assert.equal(note(at(312, 640, { board: { rows: [row(1)] } })), 'Your best today is 8,000');
  assert.equal(more({ mine: me, above: row(1, 'Tom', 8000) }), '1 more and you pass Tom', 'as many points, but earlier');
});

test('who rides beside them: a run of somebody, and not somebody who is there', () => {
  for (const [b, s] of [[null, 'nobody'], [{ id: 'me' }, 'your own best run'], [{ id: 'a', place: 4, name: 'Pip' }, "Pip's best run"], [{ id: 'a', place: 4, name: '' }, 'number 4\'s best run'], [{ id: 'a', place: null, name: '' }, "somebody's best run"]]) assert.equal(besideYou(b), `Beside you: ${s}`);
  assert.equal(besideYou({ id: 'a', place: 13, name: 'Foxy' }, 13), "Beside you: Foxy's best run, 13th"); assert.equal(besideYou({ id: 'a', place: 13, name: '' }, 13), 'Beside you: number 13\'s best run');
});

test('where the rows would be there is a sentence for whatever is wrong', () => {
  const s = (d) => empty(d, (seed) => `Mount ${seed}`), yesterday = { n: N - 1, name: 'Sunny Fox', total: 48900 }, off = (why, mine = null) => s(day({ mine, board: { state: 'off', why } }));
  assert.deepEqual(s(day({ board: { state: 'wait' } })), ['Looking who has been down it']); assert.deepEqual(s(day()), ['Nobody has been down it yet today.']);
  assert.deepEqual(s(day({ yesterday })), ['Nobody has been down it yet today.', `Yesterday it was Mount ${N - 1}, and the best was Sunny Fox with 48,900.`]); assert.match(s(day({ yesterday: { ...yesterday, name: '' } }))[1], /the best was Somebody with/);
  assert.deepEqual(s(day({ mine: me, yesterday })), ['Nobody else has been down it yet today.', 'Your best today: 8,000 in 1:40.']);
  const all = ['', 'down', 'none', 'full', 'old', 'over', 'browser'].map((w) => off(w)); for (const a of all) assert(a[0].length > 10 && !/undefined|null/.test(a.join())); assert.equal(new Set(all.map((a) => a[0])).size, 6, 'only "down" and no reason at all may read the same');
  assert.equal(off('down')[1], 'Everybody still rides the same mountain today.'); assert.equal(off('old').length, 1); assert.deepEqual(off('something new'), off('down')); assert.equal(off('full', me).at(-1), 'Your best today: 8,000 in 1:40.');
});

test('at the bottom: where that puts them', () => {
  assert.equal(where(at(5, 39)), '5th of 39 today'); assert.equal(where(at(1, 39)), 'Nobody was better today'); assert.equal(where(at(1, 1)), 'First one down today'); assert.equal(where(at(312, 640)), 'About 312th of 640 today');
  assert.equal(where(at(5, 39, { turned: true })), '5th of 39 on 28 December'); assert.equal(where(at(1, 1, { turned: true })), 'First one down on 28 December'); assert.equal(where(day({ mine: me, board: { state: 'off', why: 'down' } })), 'Run of the day, 28 December');
});

test('what the time made of the points', () => {
  const m = (percent, score = 24500) => made({ score, percent }); assert.equal(m(12), '24,500 points, 12% more for the speed'); assert.equal(m(-8), '24,500 points, 8% less for the time'); assert.equal(m(0), '24,500 points'); assert.equal(m(-0), '24,500 points'); assert.equal(m(30, 0), '0 points', 'a third more of nothing');
  assert.equal(fits(day()), 'Your first today'); assert.equal(fits(day({ mine: me, run: { was: 6100, fresh: true } })), 'Your best today, up from 6,100'); assert.equal(fits(day({ mine: me, run: { was: 8000, fresh: false } })), 'Your best today is 8,000');
  assert.equal(fits(day({ run: { was: 0, fresh: false, long: true } })), 'Too long to count'); assert.equal(fits(day({ mine: me, run: { was: 8000, fresh: false, long: true } })), 'Your best today is 8,000');
});

test('at the bottom: what became of it, for whatever the board answers or does not', () => {
  const l = (o, rode) => late(day({ mine: { ...me, place: null }, ...o }), rode), off = (why, o = {}) => l({ board: { state: 'off', why }, ...o });
  assert.equal(late(at(5, 39)), '', 'all is well'); assert.equal(l({ board: { state: 'wait' } }), 'Looking where that puts you'); assert.equal(l({}), 'Your best got no place on the board. It stays on this device.', 'nothing is on its way any more'); assert.equal(l({ turned: true }), 'The day turned while you were riding. Your best got no place on the board. It stays on this device.');
  for (const board of [{}, { state: 'wait' }, { state: 'off', why: 'down' }]) assert.equal(l({ board, run: { long: true } }), 'Only runs of up to eight minutes count.'); assert.equal(late(at(5, 39, { run: { long: true } })), 'Only runs of up to eight minutes count.', 'and a better one from before is on the board');
  const named = (why) => late(at(5, 39, { board: { why } })); assert.equal(late({ ...at(5, 39, { board: { state: 'off', why: 'down' } }), owed: false }), 'No board right now.', 'nothing is promised to whoever is up there already'); assert.equal(named('hushed'), 'The board shows no name for you today.'); assert.equal(named('name'), 'No answer. Your name goes up the next time you come by.');
  assert.equal(late(at(5, 39, { turned: true })), 'The day turned while you were riding. It still counted.'); assert.equal(late(at(5, 39, { turned: true }), false), 'The day has turned. It still counted.'); assert.equal(off('over', { turned: true }), 'The day turned while you were riding. The board had closed.');
  assert.match(off('down'), /^No board right now\. Your best goes up the next time you come by\.$/); assert.match(off('none'), /has no board.*stays on this device/); assert.match(off('full'), /used up for today/); assert.match(off('old'), /Load it again\.$/); assert.match(off('over'), /has closed/);
  assert.match(l({ board: { why: 'browser' } }), /This browser cannot put you on the board/); assert.match(l({ board: { why: 'down' } }), /did not answer/); assert.match(late(at(5, 39, { board: { why: 'full' } })), /used up/, 'their best of before is on it, this one is not');
});

test('the yellow button: what is missing, and after the turn the new mountain', () => {
  const o = (d) => onward(d); assert.deepEqual(o(at(5, 39, { above: row(4, 'Maja') })), ['Again', '1,001 more and you pass Maja', 'restart', 'results']); assert.equal(o(at(5, 39, { above: row(4) }))[1], '1,001 more for 4th');
  assert.equal(o(at(1, 9))[1], 'You have only yourself to beat'); assert.equal(o(at(312, 640))[1], 'Only your best run counts'); assert.match(o(day({ mine: me, board: { state: 'off' } }))[1], /^A new mountain comes at/);
  const [text, , ...asks] = o(at(5, 39, { turned: true })); assert.equal(text, "Today's mountain"); assert.deepEqual(asks, ['level', 'day']);
});
