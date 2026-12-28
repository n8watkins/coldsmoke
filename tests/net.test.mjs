// Riding together: what goes over the wire, the room, and how others are played back when the network is as networks are.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/wire.js';
import { Party, newRoom, AWAY, HOLD, COUNT, SHUT, OLD } from '../worker/room-logic.js';
import { Bucket, Ledger, addressOf, ink, DAY, OPENS, TRIES, ROOMS, WRITES } from '../worker/limits.js';
import { blankState, Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { levelOf, LEVELS } from '../js/levels.js';
import { smooth, rng } from '../js/math.js';

// ---- A room with people in it, without a network ----------------------------------------------------------------------------------------
function room() {
  const S = newRoom('BCDF', 0), got = new Map(), shut = [], io = { saves: 0, send: (id, x) => { if (!got.has(id)) got.set(id, []); got.get(id).push(typeof x === 'string' ? JSON.parse(x) : x.slice()); }, close: (id, why) => shut.push([id, why]), save() { this.saves++; } };
  const party = new Party(S, io); let keys = 0;
  const join = (name, more = {}, now = 0) => { const p = party.join({ t: 'hello', v: W.WIRE, name, look: 1, gear: 'board', hill: { level: 'old-growth', seed: 5, light: 'dawn' }, ...more }, now, 'key' + ++keys); if (typeof p !== 'number') party.greet(p); return p; };
  return { S, party, got, shut, io, join, last: (id) => got.get(id).filter((m) => m.t === 'room').at(-1), all: (id, t) => got.get(id).filter((m) => m.t === t) };
}

test('people come in, see each other and ride together', () => {
  const r = room(), a = r.join('  Ada\n '), b = r.join('Ben', { gear: 'ski', look: 'L1abc' });
  assert.deepEqual([a.id, b.id, a.slot, b.slot], [1, 2, 0, 1]); assert.equal(r.all(1, 'in')[0].key, 'key1'); assert(!r.all(2, 'room').some((m) => JSON.stringify(m).includes('key')), 'nobody learns the key of somebody else');
  assert.deepEqual(r.last(1), r.last(2)); assert.deepEqual(r.last(1).people.map((p) => [p.name, p.gear, p.look]), [['Ada', 'board', 1], ['Ben', 'ski', 'L1abc']]); assert.equal(r.last(2).host, 1); assert.equal(r.last(2).hill.level, 'old-growth');
  assert(r.party.text(2, { t: 'ready', on: true }, 1)); assert(r.last(1).people[1].ready);
  // Only the host picks and says go. Somebody else who tries is not in the wrong: they may have been the host a moment ago.
  r.party.text(2, { t: 'hill', level: 'free', seed: 9, light: 'aurora' }, 1); assert.equal(r.last(1).hill.level, 'old-growth'); r.party.text(2, { t: 'go' }, 1); assert.equal(r.all(1, 'go').length, 0);
  r.party.text(1, { t: 'hill', level: 'free', seed: 9, light: 'aurora' }, 2); assert.deepEqual(r.last(2).hill, { n: 2, level: 'free', seed: 9, light: 'aurora' }); assert(!r.last(2).people[1].ready, 'ready was for the other hill');
  r.party.text(1, { t: 'go' }, 3); assert.deepEqual(r.all(1, 'go'), r.all(2, 'go')); assert.equal(r.all(2, 'go')[0].n, 1);
  for (const id of [1, 2]) r.party.text(id, { t: 'on', n: 1 }, 4); assert.deepEqual(r.last(1).people.map((p) => p.on), [1, 1]);
  r.party.text(2, { t: 'down', n: 1, score: 1200.4, time: 61.239, marks: 77 }, 5); r.party.text(1, { t: 'down', n: 1, score: 3000, time: 70 }, 6);
  assert.deepEqual(r.last(1).table, [{ id: 2, slot: 1, name: 'Ben', score: 1200, time: 61.24, marks: 77 }, { id: 1, slot: 0, name: 'Ada', score: 3000, time: 70, marks: null }]); assert.equal(r.last(1).people[0].on, 0);
  r.party.text(2, { t: 'bye' }, 7); assert.equal(r.last(1).people.length, 1); assert.equal(r.last(1).table.length, 2, 'who has left still came second'); assert.deepEqual(r.shut, [[2, 1000]]);
  r.party.text(1, { t: 'go' }, 8000); assert.equal(r.last(1).table.length, 0); assert(r.party.text(1, { t: 'down', n: 1, score: 5, time: 5 }, 8001)); assert.equal(r.last(1).table.length, 0, 'a result from the run before');
});

test('a double click on Go is one run, and a finger that drums on Ready is not shown out', () => {
  const r = room(); r.join('Ada'); r.join('Ben'); for (const t of [100, 250, 100 + COUNT - 1]) assert(r.party.text(1, { t: 'go' }, t)); assert.equal(r.S.run.n, 1); assert.equal(r.all(2, 'go').length, 1);
  r.party.text(1, { t: 'go' }, 100 + COUNT); assert.equal(r.S.run.n, 2, 'and after that it is another one');
  r.party.text(1, { t: 'hill', level: 'free', seed: 9, light: 'aurora' }, 3400); r.party.text(1, { t: 'go' }, 3500); assert.equal(r.S.run.n, 3, 'down another hill it is meant');
  for (let i = 0; i < 180; i++) assert(r.party.text(2, { t: 'ready', on: i % 2 === 0 }, 5000 + i * 330), `press ${i}`);
});

test('four are a full room, and a place that stays empty goes to whoever comes next', () => {
  const r = room(); for (const n of ['A', 'B', 'C', 'D']) assert.equal(typeof r.join(n), 'object'); assert.equal(r.join('E'), W.CLOSED.full); assert.equal(r.last(1).people.length, 4);
  r.party.lost(3, 50); r.party.lost(2, 100); assert.equal(r.last(1).people.length, 4); assert.equal(r.join('E', {}, 200), W.CLOSED.full, 'gone for a moment: the place is kept'); assert.equal(r.join('B', { key: 'key2' }, 600).id, 2); r.party.lost(2, 700); const e = r.join('E', {}, 50 + HOLD); assert.equal(e.id, 5); assert.equal(e.slot, 2, 'the colour that was free'); assert(!r.party.find(3) && r.party.find(2), 'the one who had been away longest');
});

test('the host moves on, and comes back with whoever it was', () => {
  const r = room(), a = r.join('Ada'); r.join('Ben'); r.join('Cem'); r.party.lost(1, 10); assert.equal(r.last(2).host, 2); assert.deepEqual(r.last(2).people.map((p) => p.here), [false, true, true]);
  r.party.text(2, { t: 'go' }, 11); assert.equal(r.S.run.n, 1);
  const back = r.join('Ada', { key: a.key }, 20); assert.equal(back.id, 1); assert.equal(r.last(2).host, 1); assert.equal(r.last(2).people.length, 3);
  r.party.leave(1, 30); assert.equal(r.last(2).host, 2); r.party.leave(2, 30); assert.equal(r.last(3).host, 3);
});

test('coming back: the same place, on whichever line is the newer', () => {
  const r = room(), a = r.join('Ada'); r.join('Ben'); r.party.text(1, { t: 'go' }, 1); r.party.text(1, { t: 'on', n: 1 }, 1);
  const again = r.join('Ada', { key: a.key }, 5); assert.equal(again.id, 1); assert.deepEqual(r.shut, [[1, W.CLOSED.taken]], 'the old line is dropped'); assert.equal(r.last(2).people.length, 2);
  assert.equal(r.join('Eve', { key: 'guess' }, 6).id, 3, 'a wrong key is a new person'); { const q = room(), key = W.newKey(), one = q.join('Ada', { key }), two = q.join('Ada', { key }, 9); assert.equal(one.key, key); assert.equal(two.id, one.id, 'the answer to the first hello was lost: it is still the same person'); assert.equal(q.S.people.length, 1); } r.party.lost(2, 10); assert(!r.party.sweep(10 + AWAY - 1)); assert.equal(r.S.people.length, 3); r.party.sweep(10 + AWAY + 1); assert.equal(r.S.people.length, 2);
  assert.equal(r.join('Ben', { key: 'key2' }, 1e6).id, 4, 'too late: a new place');
});

test('rooms end by themselves', () => {
  const r = room(); r.join('Ada'); assert(!r.party.sweep(SHUT * 3)); r.party.lost(1, 1000); assert(!r.party.sweep(1000 + SHUT - 1)); assert(r.party.sweep(1000 + SHUT + 1)); const q = room(); q.join('Ada'); assert(q.party.sweep(OLD + 1), 'nobody stays for ever');
});

test('another version of the game is told so', () => {
  const r = room(); assert.equal(r.join('Old', { v: 0 }), W.CLOSED.old); assert.equal(r.party.join(null, 0, 'k'), W.CLOSED.bad); assert.equal(r.party.join({ t: 'go' }, 0, 'k'), W.CLOSED.bad); assert.equal(r.S.people.length, 0);
  r.join('Ada'); r.join('Ben'); r.join('Cem'); const print = [5, 77, 30000, 1200, 44.5]; r.party.text(2, { t: 'print', n: 1, p: print.map((x, i) => (i === 4 ? x + 9 : x)) }, 1); assert(!r.last(1).people[1].odd, 'nothing to go by yet');
  r.party.text(1, { t: 'print', n: 1, p: print }, 1); r.party.text(3, { t: 'print', n: 1, p: print.map((x) => x + 1e-4) }, 1); assert.deepEqual(r.last(1).people.map((p) => p.odd), [false, true, false]);
  r.party.text(1, { t: 'hill', level: 'free', seed: 3, light: 'dawn' }, 2); assert(!r.last(1).people.some((p) => p.odd)); r.party.text(2, { t: 'print', n: 1, p: print }, 3); assert.equal(r.S.people[1].print, null, 'that was the last hill');
});

test('rubbish gets nowhere', () => {
  const r = room(); r.join('Ada', { look: { a: 1 }, gear: 'sledge', hill: { level: '<b>', seed: 1e99, light: 4 } }); r.join('Ben'); const p = r.S.people[0]; assert.equal(p.look, 0); assert.equal(p.gear, 'board'); assert.equal(r.S.hill.level, 'first-tracks');
  const before = JSON.stringify(r.S), n = r.got.get(2).length;
  for (const m of [null, 5, 'go', [], {}, { t: 'fly' }, { t: 'hill' }, { t: 'hill', level: 'free', seed: -1, light: 'dawn' }, { t: 'hill', level: 'free', seed: 1.5, light: 'dawn' }, { t: 'hill', level: 'free', seed: 1, light: '"' }, { t: 'print', n: 1, p: 'x' }, { t: 'print', n: 1, p: [1, null, 3] },
    { t: 'down', n: 0, score: -5, time: 3 }, { t: 'down', n: 0, score: 5, time: '3' }, { t: 'down', n: 0, score: 1e9, time: 3 }]) assert.equal(r.party.text(1, m, 1), false, JSON.stringify(m));
  assert.equal(JSON.stringify(r.S), before); assert.equal(r.got.get(2).length, n, 'and nobody hears of it');
  const D = W.slate(), R = blankState(); W.write(D, R, 1, 100); assert(r.party.state(1, D.buffer)); const at = r.got.get(2).at(-1); assert.equal(at[1], 1, 'it says who it is from, whatever they wrote there'); assert(!r.got.get(1).at(-1).buffer, 'and does not go back to them');
  const spoil = (o, f) => { W.write(D, R, 1, 100); f(D, o); return r.party.state(1, D.buffer); }, m = r.got.get(2).length;
  assert(!r.party.state(1, new ArrayBuffer(W.SIZE - 1)) && !r.party.state(1, new ArrayBuffer(W.SIZE + 1)) && !r.party.state(1, new ArrayBuffer(0)) && !r.party.state(1, new ArrayBuffer(W.SIZE)));
  for (const x of [NaN, Infinity, -Infinity, 1e9]) assert(!spoil(W.HEAD, (d, o) => d.setFloat32(o, x, true))); assert(!spoil(W.FIELDS.find((f) => f.name === 'mode').at, (d, o) => d.setUint8(o, 99)), 'a way of riding nobody knows'); assert(!spoil(W.FIELDS.find((f) => f.name === 'q0').at, (d, o) => { for (let i = 0; i < 8; i += 2) d.setInt16(o + i, 0, true); }), 'a board that points nowhere');
  assert.equal(r.got.get(2).length, m); for (let i = 0; i < 300; i++) r.party.text(2, { t: 'ready', on: i % 2 }, 5); assert.equal(r.party.text(2, { t: 'ready', on: 1 }, 5), false, 'enough for this minute'); assert(r.party.text(2, { t: 'ready', on: 1 }, 70e3));
});

test('a flood is shown out before anybody reads it, and riding never is', () => {
  const ride = new Bucket(0); for (let t = 0; t < 600e3; t += 100) assert(ride.take(t)); assert(!ride.out);
  const late = new Bucket(0); for (let k = 0; k < 40; k++) { for (let i = 0; i < 30; i++) late.take(k * 3000); } assert(!late.out, 'three seconds of riding that arrive at once are no flood');
  const lift = new Bucket(0); for (let i = 0; i < 200; i++) lift.take(20e3); assert(!lift.out, 'nor are twenty seconds, once'); for (let i = 0; i < 40; i++) lift.take(20e3); assert(lift.out);
  const flood = new Bucket(0); let n = 0, t = 0; while (!flood.out) { if (flood.take(t)) n++; t += 2; } assert(n < 60 && t < 500, n + ' ' + t); const junk = new Bucket(0); for (let i = 0; i < 12; i++) junk.bad(); assert(junk.out);
});

test('the day has an end, for one address and for all rooms together', () => {
  const day = Date.UTC(2027, 0, 3, 12), L = new Ledger(null, day); for (let i = 0; i < OPENS; i++) assert.equal(L.ask('open', '1.2.3.4', day), 'yes'); assert.equal(L.ask('open', '1.2.3.4', day), 'slow'); assert.equal(L.ask('open', '1.2.3.5', day), 'yes'); assert.equal(L.ask('try', '1.2.3.4', day), 'yes'); assert.equal(L.ask('open', '1.2.3.4', day + 11 * 60e3), 'yes');
  assert(L.spend(DAY - 1, 0, day)); assert(!L.spend(1, 0, day)); assert.equal(L.ask('try', '9.9.9.9', day), 'day'); assert.equal(L.ask('open', '9.9.9.9', day + 12 * 3600e3), 'yes', 'and the next one begins afresh');
  const M = new Ledger({ day: '2027-01-03', messages: 5, rooms: ROOMS }, day); assert.equal(M.ask('open', 'x', day), 'day'); assert.equal(M.ask('try', 'x', day), 'yes');
  assert.equal(addressOf('2001:db8:1:2:3:4:5:6'), addressOf('2001:db8:1:2::9')); assert.notEqual(addressOf('2001:db8:1:2::9'), addressOf('2001:db8:1:3::9')); assert.equal(addressOf('::1'), '0:0:0:0'); assert.equal(addressOf(null), '');
});

test('what an address has used up is still known when the memory of the account is gone, and the address itself is not', () => {
  const day = Date.UTC(2027, 0, 3, 12), nap = (L) => new Ledger(JSON.parse(JSON.stringify(L.D)), day); let L = new Ledger(null, day), rooms = 0, tries = 0;
  for (let i = 0; i < 60; i++) { if (L.ask('open', '1.2.3.4', day + i * 9000) === 'yes') rooms++; if (L.ask('try', '1.2.3.4', day + i * 9000) === 'yes') tries++; L = nap(L); }
  assert.deepEqual([rooms, tries], [OPENS, TRIES]); assert.equal(L.ask('open', '1.2.3.5', day + 1), 'yes'); assert(!JSON.stringify(L.D).includes('1.2.3.4'));
  L.ask('open', '1.2.3.6', day + 21 * 60e3); assert.equal(Object.keys(L.D.who).length, 1, 'and forgotten when it does not count any more');
  assert.equal(new Ledger({ day: '2027-01-03', messages: 5, rooms: 1 }, day).ask('open', 'x', day), 'yes', 'an account from before there were any of these');
  for (let i = 0; i < 9000; i++) L.ask('try', 'a' + i, day + 22 * 60e3); assert(JSON.stringify(L.D).length < 120e3);
});
test('nobody can make a room write without end, and an evening of friends is written down whole', () => {
  const S = {}; let n = 0, t = 0; for (; t < 3600e3; t += 250) { if (ink(S, t)) n++; if (t % 15000 === 0) S.ink = JSON.parse(JSON.stringify(S.ink)); } assert(n <= 60 + 601, `${n} rows in an hour of drumming`);
  const r = room(), S2 = {}; let dry = 0, at = 0; const io = r.io, was = io.save; io.save = function () { was.call(this); if (!ink(S2, at)) dry++; };
  for (const p of ['A', 'B', 'C', 'D']) r.join(p);
  for (let run = 1; run <= 60; run++) { at += 20e3; r.party.text(1, { t: 'hill', level: 'free', seed: run, light: 'dawn' }, at); for (let i = 1; i <= 4; i++) { r.party.text(i, { t: 'print', n: r.S.hill.n, p: [5, 77, 30000, 1200, 44.5] }, at); r.party.text(i, { t: 'ready', on: true }, at); } r.party.text(1, { t: 'go' }, at); for (let i = 1; i <= 4; i++) r.party.text(i, { t: 'on', n: r.S.run.n }, at += 1000); at += 90e3; for (let i = 1; i <= 4; i++) r.party.text(i, { t: 'down', n: r.S.run.n, score: 5, time: 90 }, at += 1000); }
  assert.equal(dry, 0, `${dry} changes not written`);
  const day = Date.UTC(2027, 0, 3, 12), L = new Ledger(null, day); assert(L.spend(0, WRITES - 1, day)); assert(!L.spend(0, 1, day)); assert.equal(L.ask('try', 'x', day), 'day');
});

test('names are one short line of plain text', () => {
  const evil = [[' Zoë   B ', 'Zoë B'], ['a\u202Eb\u200Bc\nd', 'a b c d'], ['0123456789abcdef', '0123456789ab'], ['🏂🏂🏂🏂🏂🏂🏂🏂🏂🏂🏂🏂🏂🏂', '🏂'.repeat(12)], [' \u2003 ', ''], [5, ''], [null, ''], ['x'.repeat(1e6), 'x'.repeat(12)], ['<img src=x>', '<img src=x>']];
  for (const [a, b] of evil) assert.equal(W.cleanName(a), b); assert.equal(W.cleanCode(' bc-df '), 'BCDF'); assert.equal(W.cleanCode('AAAA'), ''); assert.equal(W.cleanCode('BCDFG'), ''); assert.equal(W.cleanCode(null), '');
  assert.match(W.newCode(new Uint32Array([1, 4e9, 7, 123456])), new RegExp(`^[${W.LETTERS}]{4}$`));
});

// ---- A ride, sent and played back ---------------------------------------------------------------------------------------------------------
const flat = (p, more = 0) => ({ at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)) + more * Math.sin(x * 0.37) * Math.sin(z * 0.29); } });
const kept = new Map(), mountain = async (id, more = 0) => { const k = id + more; if (!kept.has(k)) { const level = levelOf(id), p = planCourse(level.seed || 1, level), region = flat(p, more); kept.set(k, await buildWorld(p, await sculpt(p, region, async () => {}), region, async () => {}, flat(p))); } return kept.get(k); };
const DT = 1 / 60;
// Everything a bot does in so many seconds, and what of it is sent, ten times a second.
async function ridden(secs = 60, id = 'elbow-room', gear = 'board') {
  const world = await mountain(id), ph = new Physics(world, new Bus()), pilot = new Autopilot(world, { seed: 3 }), R = ph.state, film = [], sent = []; ph.reset(); ph.start(); R.gear = gear;
  for (let i = 0; i < secs * 60 && R.mode !== 'finish'; i++) { ph.step(pilot.control(R, DT), DT); const ms = (i + 1) * 1000 / 60; film.push({ ms, pos: [...R.pos], q: [...R.q], mode: R.mode, grab: R.air.grab?.id || null, speed: R.speed }); if (i % 6 === 0) { const D = W.slate(); W.write(D, R, 1, ms); sent.push({ ms, D }); } }
  return { world, film, sent };
}
// Play it back sixty times a second. travel(i): ms on the way of the i-th state, or null if it is lost.
function played({ world, film, sent }, travel, { from = 2000, clock = 5000 } = {}) {
  const T = new W.Track(), R = blankState(), post = sent.map((s, i) => ({ at: s.ms + clock + (travel(i) ?? NaN), D: s.D })).filter((p) => p.at === p.at).sort((a, b) => a.at - b.at); let k = 0, far = 0, sum = 0, n = 0, step = 0, turned = 0, back = 0, was = null, wrong = 0, cuts = 0;
  for (let now = clock; now < clock + film.at(-1).ms; now += 1000 / 60) {
    while (k < post.length && post[k].at <= now) { assert(T.take(post[k].D, post[k].at)); k++; } if (!T.step(now, 1000 / 60)) continue; if (T.cut) cuts++; T.pour(R, world);
    const ms = T.play, i = Math.min(film.length - 1, Math.max(0, Math.round(ms / (1000 / 60)) - 1)), F = film[i]; for (const v of [...R.pos, ...R.q, ...R.vel, R.edge, R.t]) assert(Number.isFinite(v));
    if (now > clock + from) { const e = Math.hypot(...F.pos.map((v, j) => v - R.pos[j])), d = Math.abs(F.q.reduce((s, v, j) => s + v * R.q[j], 0)); far = Math.max(far, e); sum += e; n++; turned = Math.max(turned, 2 * Math.acos(Math.min(1, d))); if (F.mode !== R.mode) wrong++;
      if (was) { const s = Math.hypot(...was.map((v, j) => v - R.pos[j])); if (s < 6) step = Math.max(step, s - Math.max(R.speed, F.speed) / 60); if (was.ms > ms) back++; } } was = [...R.pos]; was.ms = ms;
  }
  return { far, mean: sum / n, step, turned, back, wrong: wrong / n, cuts, behind: T.behind };
}

test('a state survives the wire', async () => {
  const { film, sent } = await ridden(80, 'finals-day'), V = new Float64Array(W.N), R = blankState(); assert.equal(W.SIZE, sent[0].D.byteLength); assert(W.SIZE <= 100, 'small'); const modes = new Set(), grabs = new Set();
  for (const s of sent) { assert(W.read(s.D, V)); W.FIELDS.forEach((f, i) => f.put(R, V[i])); const F = film[Math.round(s.ms / (1000 / 60)) - 1]; assert(Math.hypot(...F.pos.map((v, i) => v - R.pos[i])) < 0.001); assert.equal(R.mode, F.mode); assert.equal(R.air.grab?.id || null, F.grab); assert(Math.abs(F.q.reduce((a, v, i) => a + v * R.q[i], 0)) > 0.9999); modes.add(R.mode); grabs.add(F.grab); }
  assert(modes.size >= 3 && grabs.size >= 2, [...modes, ...grabs].join(' '));
});

test('on a good line others ride as they did, 150 ms later', async () => {
  const p = played(await ridden(), () => 30); assert(p.far < 0.4 && p.mean < 0.08, JSON.stringify(p)); assert(p.turned < 0.4 && p.step < 0.3 && p.wrong < 0.02 && !p.back, JSON.stringify(p)); assert.equal(p.behind, 150);
});
test('100 to 300 ms on the way, and one in twenty lost', async () => {
  const r = rng(5), p = played(await ridden(), () => (r() < 0.05 ? null : 100 + 200 * r())); assert(p.far < 3 && p.mean < 0.08, JSON.stringify(p)); assert(!p.back && p.step < 0.8 && p.wrong < 0.05, JSON.stringify(p)); assert(p.behind > 200 && p.behind <= 420);
});
test('out of order, twice, and in lumps', async () => {
  const ride = await ridden(30), r = rng(8); ride.sent.push(...ride.sent.slice(20, 60)); const p = played(ride, (i) => (i % 7 === 3 ? 260 : 40) + 20 * r()); assert(p.far < 3 && !p.back, JSON.stringify(p));
  const q = played(await ridden(30), (i) => 30 + (3 - i % 4) * 100); assert(q.far < 3 && !q.back && q.behind > 300, JSON.stringify(q));
});
test('a line that goes dead for two seconds: they stop where they were, on the snow, and catch up without flying', async () => {
  const ride = await ridden(30), T = new W.Track(), R = blankState(); let k = 0, still = 0; for (let now = 0; now < 9000; now += 1000 / 60) { while (k < ride.sent.length && ride.sent[k].ms + 30 <= now) T.take(ride.sent[k++].D, now); if (T.step(now, 1000 / 60)) T.pour(R, ride.world); }
  const at = [...R.pos], t0 = 9000; for (let now = t0; now < t0 + 2000; now += 1000 / 60) { T.step(now, 1000 / 60); T.pour(R, ride.world); if (now > t0 + 700) { still++; assert(R.mode === 'air' || Math.abs(R.pos[1] - ride.world.heightAt(R.pos[0], R.pos[2])) < 1.5); } }
  assert(still && Math.hypot(...at.map((v, i) => v - R.pos[i])) < 16, 'guessed on for a quarter of a second, not for two'); assert(T.quiet(t0 + 2000) > 1900);
  while (ride.sent[k].ms < t0 + 2000) T.take(ride.sent[k++].D, t0 + 2000); T.step(t0 + 2000, 17); T.pour(R, ride.world); const F = ride.film[Math.round(T.play / (1000 / 60)) - 1]; assert(Math.hypot(...F.pos.map((v, i) => v - R.pos[i])) < 1.5); assert(T.cut, 'and it is a cut: no track is drawn from there to here');
});
test('put back on their feet somewhere else, nobody glides there', async () => {
  const T = new W.Track(), R = blankState(), O = blankState(), seen = []; let cuts = 0; R.mode = 'ground'; for (let i = 0; i < 40; i++) { R.pos = i < 20 ? [0, 0, -i] : [30, 0, -100 - i]; R.vel = [0, 0, -10]; T.take(W.write(W.slate(), R, 1, i * 100) && ((D) => (W.write(D, R, 1, i * 100), D))(W.slate()), i * 100 + 20); for (let k = 0; k < 6; k++) { if (T.step(i * 100 + 20 + k * 16.6, 16.6)) { T.pour(O, null); if (T.cut) cuts++; seen.push(O.pos[0]); } } }
  assert.equal(cuts, 2, 'once when they turn up and once there'); assert(seen.every((x) => x < 0.001 || x > 29.999));
});
test('a page that is loaded again starts its clock again', () => { const T = new W.Track(), R = blankState(), O = blankState(), send = (ms, x, got) => { R.pos[0] = x; const D = W.slate(); W.write(D, R, 1, ms); T.take(D, got); }; for (let i = 0; i < 50; i++) send(600e3 + i * 100, 1, i * 100); for (let i = 0; i < 10; i++) send(i * 100, 2, 6000 + i * 100); T.step(7000, 16); T.pour(O, null); assert.equal(O.pos[0], 2); });

// ---- The same mountain --------------------------------------------------------------------------------------------------------------------
test('everybody rides the same mountain on low, medium and high, and another one has another fingerprint', async () => {
  for (const id of ['first-tracks', 'no-elbow-room', 'fifty-feet']) {
    const [low, medium, high] = await Promise.all([0, 1.7, 3].map((more) => mountain(id, more))), print = (w, light = 'dawn') => W.printOf(w, id, light), a = print(low);
    assert(low.terrainAt(225, -900) !== high.terrainAt(225, -900), 'the settings do differ out there'); assert(W.samePrint(a, print(medium)) && W.samePrint(a, print(high)), id); assert.deepEqual(W.cleanPrint(JSON.parse(JSON.stringify(a))), a); assert(JSON.stringify({ t: 'print', n: 99, p: a }).length < W.LONGEST);
    const cut = { ...low, trees: { ...low.trees, data: low.trees.data.slice() } }, D = cut.trees.data; for (let i = 0; i < D.length; i += 8) if (Math.abs(D[i]) < 60) { D[i] += 2; break; } assert(!W.samePrint(a, print(cut)), 'one tree two metres further over'); assert(!W.samePrint(a, print(low, 'aurora')), 'another light');
    assert(!W.samePrint(a, W.printOf({ ...low, posts: low.posts.slice(4) }, id, 'dawn')));
  }
  assert(!W.samePrint(W.printOf(await mountain('first-tracks'), 'x', 'dawn'), W.printOf(await mountain('elbow-room'), 'x', 'dawn')));
});
test('every level can be asked for', () => { for (const l of LEVELS) assert.deepEqual(W.cleanHill({ level: l.id, seed: l.seed || 99999, light: l.light || 'bluebird' }), { level: l.id, seed: l.seed || 99999, light: l.light || 'bluebird' }); });

// ---- The line, seen from the page --------------------------------------------------------------------------------------------------------
import { Net, roomsAt, linkTo, tidy, anyName } from '../js/net.js';
function line({ keep } = {}) {
  const L = { now: 0, socks: [], said: [] }, open = (url) => { const s = { url, readyState: 0, bufferedAmount: 0, sent: [], send(x) { this.sent.push(typeof x === 'string' ? x : x.slice(0)); }, close() { this.readyState = 3; }, up() { this.readyState = 1; this.onopen(); }, gets(x) { this.onmessage({ data: typeof x === 'object' && !(x instanceof ArrayBuffer) ? JSON.stringify(x) : x }); }, dies(code = 1006) { this.readyState = 3; this.onclose({ code }); }, texts() { return this.sent.filter((x) => typeof x === 'string' && x !== 'ping').map((x) => JSON.parse(x)); } }; L.socks.push(s); return s; };
  L.net = new Net({ url: 'ws://x/room/', say: (what, data) => L.said.push([what, data]), open, now: () => L.now, keep, clock: false }); L.go = (ms) => { for (let t = 0; t < ms; t += 500) { L.now += 500; L.net.beat(); } }; L.last = () => L.socks.at(-1); L.words = () => L.said.map(([w]) => w); return L;
}
const who = () => ({ name: 'Ada', look: 1, gear: 'board', hill: { level: 'free', seed: 3, light: 'dawn' } });
const said = (host = 1) => ({ t: 'room', code: 'BCDF', host, hill: { n: 1, level: 'free', seed: 3, light: 'dawn' }, run: { n: 0, hill: 0 }, table: [], people: [{ id: 1, slot: 0, name: 'Ada', look: 1, gear: 'board', here: true }] });

test('where there are rooms, and where the button does not come up at all', () => {
  const at = (url) => new URL(url), wss = 'wss://coldsmoke.n8builds.dev/room/';
  assert.equal(roomsAt(at('https://coldsmoke.n8builds.dev/'), false), wss); assert.equal(roomsAt(at('https://coldsmoke.n8builds.workers.dev/?room=BCDF'), false), 'wss://coldsmoke.n8builds.workers.dev/room/'); assert.equal(roomsAt(at('http://localhost:8787/'), false), 'ws://localhost:8787/room/'); assert.equal(roomsAt(at('http://localhost:9000/?rooms'), false), 'ws://localhost:9000/room/');
  for (const url of ['http://localhost:8080/', 'https://example.com/?rooms', 'https://coldsmoke.n8builds.dev.example.com/', 'file:///home/x/index.html', 'about:blank']) assert.equal(roomsAt(at(url), false), null, url); assert.equal(roomsAt(at('https://coldsmoke.n8builds.dev/'), true), null, 'not inside another page');
  assert.equal(linkTo('BCDF', at('https://coldsmoke.n8builds.dev/?room=QQQQ&q=low#x')), 'https://coldsmoke.n8builds.dev/?room=BCDF');
});
test('nothing is opened before somebody wants a room; then they say who they are, and once only', () => {
  const L = line(); L.go(60000); assert.equal(L.socks.length, 0); L.net.enter('', who); assert.equal(L.last().url, 'ws://x/room/new'); L.net.text({ t: 'go' }); assert(!L.net.ride(blankState(), 1)); L.last().up();
  assert.deepEqual(L.last().texts(), [{ t: 'hello', v: W.WIRE, ...who(), key: L.net.key }]); assert(W.cleanKey(L.net.key)); L.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' }); L.last().gets(said()); assert.deepEqual(L.words(), ['in', 'room']); assert.equal(L.net.room.people[0].name, 'Ada');
  L.net.ride(blankState(), 1); assert(L.last().sent.at(-1) instanceof ArrayBuffer && L.last().sent.at(-1).byteLength === W.SIZE); L.last().bufferedAmount = 9999; const n = L.last().sent.length; assert(!L.net.ride(blankState(), 1)); assert.equal(L.last().sent.length, n, 'no queue of old news');
});
test('a lost line comes back with the same place in the same room, later and later between tries', () => {
  const L = line(); L.net.enter('', who); L.last().up(); L.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' }); L.last().dies(); assert.deepEqual(L.words(), ['in', 'lost']); assert(L.net.on && !L.net.live);
  const times = []; for (let i = 0; i < 6; i++) { const n = L.socks.length, t = L.now; while (L.socks.length === n) L.go(500); times.push(L.now - t); assert.equal(L.last().url, 'ws://x/room/BCDF'); L.last().dies(); } assert(times[0] <= 500 && times[5] >= 8000 && times.every((t, i) => !i || t >= times[i - 1]), times.join());
  while (L.last().readyState === 3) L.go(500); L.last().up(); assert.equal(L.last().texts()[0].key, 'k'); L.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' }); assert.deepEqual(L.said.at(-1), ['in', { back: true }]);
});
test('a line that is dead and does not say so is noticed, and one that is only quiet is kept', () => {
  const L = line(); L.net.enter('', who); L.last().up(); const s = L.last(); s.gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' });
  for (let i = 0; i < 60; i++) { L.go(1000); if (s.sent.at(-1) === 'ping' && L.net.asked) s.gets('pong'); } assert(L.net.live && L.socks.length === 1); const pings = s.sent.filter((x) => x === 'ping').length; assert(pings >= 5 && pings <= 7, `${pings} pings a minute`);
  L.go(20000); assert(L.socks.length > 1, 'nobody noticed'); // no pong any more
  const M = line(); M.net.enter('', who); M.last().up(); M.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' }); M.last().gets('pong'); M.now += 300000; M.net.wake(); M.go(4000); assert(M.socks.length > 1, 'the lid was opened: three seconds are enough to find out');
});
test('when there is no use in trying again, it says why and stops', () => {
  for (const [word, code] of Object.entries(W.CLOSED)) { const L = line(); L.net.enter('BCDF', who); L.last().up(); L.last().dies(code); assert.deepEqual(L.said, [['over', word]]); L.go(60000); assert.equal(L.socks.length, 1); assert(!L.net.on); }
  const L = line(); L.net.enter('BCDF', who); for (let i = 0; i < 100 && L.net.on; i++) { L.last().dies(); L.go(500); } assert.deepEqual(L.said, [['over', 'dead']], 'never got through'); assert.equal(L.socks.length, 3);
  const M = line(); M.net.enter('', who); M.last().up(); M.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' }); M.net.leave(); assert.deepEqual(M.last().texts().at(-1), { t: 'bye' }); M.go(60000); assert.equal(M.socks.length, 1); assert(!M.net.on && !M.net.room);
});
test('a reload finds its place again, and leaving gives it up', () => {
  const box = new Map(), keep = { get: (c) => box.get(c), set: (c, k) => (k ? box.set(c, k) : box.delete(c)) }, L = line({ keep }); L.net.enter('', who); L.last().up(); L.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' });
  const M = line({ keep }); M.net.enter('bcdf', who); M.last().up(); assert.equal(M.last().texts()[0].key, 'k'); M.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' }); M.net.leave(); assert.equal(box.size, 0);
});
test('what a room says is looked at again: what makes no sense does not get further', () => {
  assert.equal(tidy({ people: [] }), null); assert.equal(tidy({ hill: { level: '../x', seed: 1, light: 'dawn' }, people: [] }), null);
  const r = tidy({ ...said(), table: [{ id: 1, name: '<b>x', score: 'lots', time: 3 }, { id: 1, slot: 99, name: 'Ada', score: 5, time: 3 }, null], people: [null, 5, { id: 1, slot: 77, name: 'A\u202eB\n<img src=x>', look: { a: 1 }, gear: 'sledge' }, ...Array(9).fill({ id: 2, name: '' })] });
  assert(r.people.length <= W.MOST); const [p] = r.people; assert(p.slot === 0 || p.slot === 3); assert(!/[\u202e\n]/.test(p.name) && [...p.name].length <= 12); assert.equal(p.look, 0); assert.equal(p.gear, 'board'); assert.deepEqual(r.table.map((t) => t.score), [5]);
  const L = line(); L.net.enter('', who); L.last().up(); for (const x of ['{', 'null', '7', '[]', '{"t":"room"}', '{"t":"in"}', '{"t":"go","n":"x"}']) L.last().gets(x); assert.deepEqual(L.said, []); assert(!L.net.live);
});
test('the start is at the same moment for everybody, however long the message was under way', () => {
  const starts = [40, 300].map((way) => { const L = line(); L.net.enter('', who); L.last().up(); L.last().gets({ t: 'in', id: 1, key: 'k', code: 'BCDF' }); for (let i = 0; i < 12; i++) { L.now += way * 2; L.last().gets('pong'); L.net.ping(L.now); } const t0 = L.now; L.now += way; L.last().gets({ t: 'go', n: 1, in: 3400 }); return L.said.at(-1)[1].at - t0; });
  assert(Math.abs(starts[0] - starts[1]) < 60 && Math.abs(starts[0] - 3400) < 60, starts.join());
});
test('a name to borrow fits on the board', () => { for (let i = 0; i < 300; i++) { const n = anyName(); assert.equal(W.cleanName(n), n); assert(n.length <= W.NAME); } });

// ---- On the hill --------------------------------------------------------------------------------------------------------------------------
test('four stand beside each other at the gate and at the bottom, and alone everybody stands in the middle', async () => {
  const world = await mountain('first-tracks'), stand = (aside) => { const ph = new Physics(world, new Bus()), pilot = new Autopilot(world, { seed: 3 }); if (aside != null) ph.aside = aside; ph.reset(); const at = ph.state.pos[0]; ph.start(); for (let i = 0; i < 60 * 240 && !(ph.state.mode === 'finish' && ph.state.t > 6); i++) ph.step(pilot.control(ph.state, 1 / 60), 1 / 60); return [at, ph.state.pos[0]]; };
  assert.equal(stand()[0], world.lineX(0)); const four = [0, 1, 2, 3].map((slot) => stand((slot - 1.5) * 1.9)); for (let i = 1; i < 4; i++) { assert(four[i][0] - four[i - 1][0] > 1.8); assert(four[i][1] - four[i - 1][1] > 0.8, `at the bottom ${four.map((f) => f[1].toFixed(1))}`); }
});
