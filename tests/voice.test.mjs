// Talking on a shared run: what is left of a voice on the other side, when it is played, who gets it, and that nobody gets it who should not.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/wire.js';
import { Rate, Gate, Packer, Talker, Line, Even, open, weigh, tone, HERTZ, PIECE, BLOCK } from '../js/speech.js';
import { Party, newRoom, COUNT } from '../worker/room-logic.js';
import { Bucket } from '../worker/limits.js';
import { Net, tidy } from '../js/net.js';
import { blankState } from '../js/physics.js';
import { rng } from '../js/math.js';

const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length), dB = (a) => 20 * Math.log10(a + 1e-12);
// Somebody talking, more or less: a hum with overtones that rises and falls, words and the gaps between them.
const rand = rng(11), words = (secs, loud = 0.25) => Float32Array.from({ length: Math.round(HERTZ * secs) }, (_, i) => { const t = i / HERTZ, f = 130 + 25 * Math.sin(t * 5), e = Math.max(0, Math.sin(t * 9)) ** 0.7; let s = 0; for (let k = 1; k < 20; k++) s += Math.sin(2 * Math.PI * f * k * t) / k * Math.exp(-(((k * f - 700) / 900) ** 2)); return loud * e * (s + 0.05 * (rand() - 0.5)); });
const hiss = (n, loud) => Float32Array.from({ length: n }, () => loud * 2 * (rand() - 0.5));
// All of `x` through a Rate, in bites of `bite`.
function brought(from, to, x, bite = 128, pace = 1) { const r = new Rate(from, to), out = [], o = new Float32Array(r.room(bite, pace) + 4); for (let i = 0; i < x.length; i += bite) out.push(...o.subarray(0, r.run(x.subarray(i, i + bite), o, pace))); return Float32Array.from(out); }

test('a tone comes through at another rate as it was, and what the lower one cannot hold does not come back as whistling', () => {
  for (const [from, to] of [[48000, 16000], [44100, 16000], [96000, 16000], [16000, 48000], [16000, 44100]]) {
    for (const hz of [120, 1000, 3400, 6200]) { const y = brought(from, to, tone(from, hz, from)).subarray(3000, -3000); assert(Math.abs(dB(rms(y) / rms(tone(from, hz, from)))) < 0.3, `${from} to ${to}, ${hz} Hz: ${dB(rms(y))}`); }
    if (from > to) for (const hz of [9200, 11000, 15000]) assert(dB(rms(brought(from, to, tone(from, hz, from)).subarray(3000, -3000))) < -65, `${hz} Hz in ${from} is gone in ${to}`);
  }
  // However it is cut up, it is the same sound: no seam. And at another pace it lasts that much less long.
  const x = words(0.6), a = brought(HERTZ, 48000, x, PIECE), b = brought(HERTZ, 48000, x, 77); for (let i = 0; i < Math.min(a.length, b.length); i++) assert(Math.abs(a[i] - b[i]) < 1e-5, `at ${i}`);
  assert(Math.abs(brought(HERTZ, 48000, x, PIECE, 1.07).length - a.length / 1.07) < 60);
});

test('four bits a sample are enough for a voice, each piece can be read by itself, and no bytes make anything but a sound', () => {
  const x = words(3), P = new Packer(), B = new Uint8Array(weigh(PIECE)), y = new Float32Array(2 * PIECE); let off = 0, all = 0;
  for (let i = 0; i + PIECE <= x.length; i += PIECE) { assert.equal(P.pack(x.subarray(i, i + PIECE), B), weigh(PIECE)); if (i % (3 * PIECE) === PIECE) continue; assert.equal(open(B, y), PIECE); for (let j = 0; j < PIECE; j++) { off += (x[i + j] - y[j]) ** 2; all += x[i + j] ** 2; } } // every third one is lost
  assert(10 * Math.log10(all / off) > 20, `${10 * Math.log10(all / off)} dB`);
  for (let k = 0; k < 40; k++) { const junk = Uint8Array.from({ length: 4 + Math.floor(rand() * 900) }, () => Math.floor(rand() * 256)), n = open(junk, y); assert(n > 0 && y.subarray(0, n).every((v) => v >= -1 && v < 1)); }
  P.pack(Float32Array.from([NaN, Infinity, -Infinity, 7, -7]), B); assert(open(B.subarray(0, weigh(4)), y) === 4 && y.subarray(0, 4).every(Number.isFinite));
});

test('an open microphone sends what is said, and neither the fan nor a key pressed on the keyboard', () => {
  const G = new Gate(), run = (x) => { let n = 0; for (let i = 0; i + BLOCK <= x.length; i += BLOCK) n += +G.take(x.subarray(i, i + BLOCK)); return n * BLOCK / HERTZ; };
  assert.equal(run(hiss(HERTZ * 5, 0.004)), 0, 'a quiet room'); const click = hiss(HERTZ, 0.004); for (let i = 0; i < 160; i++) click[4000 + i] += 0.5 * (rand() - 0.5); assert.equal(run(click), 0, 'a key');
  const said = words(3, 0.12); for (let i = 0; i < said.length; i++) said[i] += 0.008 * (rand() - 0.5); assert(run(said) > 2.6, 'a sentence, with the gaps between its words'); assert(run(hiss(HERTZ * 3, 0.004)) < 0.6, 'and it closes after it');
  const fan = hiss(HERTZ * 12, 0.03); run(fan.subarray(0, HERTZ * 10)); assert(run(fan.subarray(HERTZ * 10)) < 0.1, 'a fan that has come on is noise after a while'); const over = words(3, 0.3); for (let i = 0; i < over.length; i++) over[i] += fan[i]; assert(run(over) > 2, 'and one can talk over it');
});

test('what was said just before the key went down goes along, and what comes just after it goes up', () => {
  const sent = [], T = new Talker((B, first) => sent.push({ x: Float32Array.from((() => { const y = new Float32Array(2 * PIECE); return y.subarray(0, open(B, y)); })()), first })), x = words(2), at = 40, till = 73;
  for (let i = 0; i * BLOCK < x.length; i++) T.take(x.subarray(i * BLOCK, (i + 1) * BLOCK), i >= at && i < till);
  assert.deepEqual(sent.map((s) => s.first), sent.map((_, i) => i === 0)); assert(!T.on); const all = Float32Array.from(sent.flatMap((s) => [...s.x])), secs = all.length / BLOCK; assert.equal(secs, till - at + 3 + 8, 'blocks');
  const was = x.subarray((at - 3) * BLOCK, (at - 3) * BLOCK + all.length); let off = 0, sum = 0; for (let i = 100; i < all.length - 100; i++) { off += (all[i] - was[i]) ** 2; sum += was[i] ** 2; } assert(10 * Math.log10(sum / off) > 18, 'without a hole, and nothing twice');
  assert(sent.slice(0, -1).every((s) => s.x.length === PIECE)); assert(Math.abs(all[0]) < 0.01 && Math.abs(all.at(-1)) < 0.01, 'and it does not click');
  sent.length = 0; T.take(x.subarray(0, BLOCK), true); T.stop(); assert.equal(sent.length, 1); T.stop(); assert.equal(sent.length, 1, 'off is off');
});

test('everybody is about as loud as everybody else, and nobody can blow the ears off anybody', () => {
  const loud = (x) => { const e = []; for (let i = 0; i + BLOCK <= x.length; i += BLOCK) e.push(rms(x.subarray(i, i + BLOCK)) ** 2); const top = [...e].sort((a, b) => b - a)[Math.floor(e.length / 10)], w = e.filter((v) => v > top * 0.06); return dB(Math.sqrt(w.reduce((a, b) => a + b, 0) / w.length)); };
  const said = [0.03, 0.06, 0.12, 0.3, 0.6, 0.9].map((k) => { const x = words(6, k), E = new Even(); for (let i = 0; i < x.length; i += PIECE) E.run(x.subarray(i, i + PIECE)); return { first: loud(x.subarray(0, HERTZ)), then: loud(x.subarray(2 * HERTZ)), most: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) }; });
  for (const s of said) { assert(Math.abs(s.then + 19.5) < 2.5, `${s.then} dB`); assert(s.first < -13, `it begins at ${s.first} dB`); assert(s.most <= 1); }
  const blast = Float32Array.from({ length: HERTZ }, (_, i) => Math.sign(Math.sin(i / 5))); new Even().run(blast); assert(blast.every((v) => Math.abs(v) <= 1)); assert(dB(rms(blast.subarray(PIECE, 2 * PIECE))) < -15, 'a tenth of a second later it is as loud as a word');
  const E = new Even(), room = hiss(3 * HERTZ, 0.003), was = rms(room); E.run(room); assert(rms(room) < was * 1.6, 'a key held in a quiet room does not bring up its noise');
});

// Pieces of a tenth of a second, sent evenly, that take `late(i)` seconds. Gives when each was played.
function played(n, late, L = new Line(), from = 0) { const come = Array.from({ length: n }, (_, i) => ({ i, at: from + 0.1 * i + late(i) })); for (let i = 1; i < n; i++) come[i].at = Math.max(come[i].at, come[i - 1].at); const out = []; for (const { i, at } of come) { const pace = L.pace(at); if (pace) out.push({ i, came: at, at: L.at(at, 0.1 / pace, i === 0), secs: 0.1 / pace }); } return out; }
test('on an even line nothing tears, and on one that stutters it tears once and then no more', () => {
  const whole = (out) => out.slice(1).filter((p, i) => Math.abs(p.at - out[i].at - out[i].secs) > 1e-6).length;
  const even = played(100, () => 0.04); assert.equal(whole(even), 0); assert.equal(even.length, 100); assert(even.every((p) => p.at >= p.came)); assert(even[50].at - 5 < 0.2, 'and heard after a fifth of a second');
  const shaky = played(300, (i) => 0.03 + 0.12 * rand()); assert(whole(shaky) < 4, `${whole(shaky)} gaps`); assert(whole(shaky.slice(100)) === 0); assert(shaky.every((p) => p.at >= p.came - 1e-9));
  for (const out of [even, shaky]) for (let i = 1; i < out.length; i++) assert(out[i].at >= out[i - 1].at + out[i - 1].secs - 1e-6, 'never two at once');
});

test('after a hitch nobody hears a friend a second late for the rest of the evening', () => {
  const L = new Line(), out = played(200, (i) => (i >= 40 && i < 52 ? 1.2 - 0.1 * (i - 40) : 0.03), L), late = (i) => { const p = out.find((q) => q.i === i); return p && p.at - 0.1 * i; };
  assert(late(39) < 0.25); assert(late(120) < 0.7 && late(190) < 0.5, `${late(120)} ${late(190)}`); assert(out.length > 190, `${200 - out.length} left out`);
  // The next sentence starts afresh, and what had been learned about the line is forgotten bit by bit.
  const wait = L.wait, more = played(300, () => 0.03, L, 40); assert(more[0].at - 40 < wait + 0.04); assert(L.wait < wait * 0.6 || L.wait < 0.08);
  const again = new Line(); played(5, () => 0.03, again); const b = again.wait; played(5, () => 0.03, again, 30); assert.equal(again.wait, b, 'a pause between two sentences is no hitch');
});

// ---- The room --------------------------------------------------------------------------------------------------------------------------------------
function room(n) {
  const S = newRoom('BCDF', 0), got = new Map(), io = { send: (id, x) => { if (typeof x !== 'string' && x[0] === 2) got.set(id, [...(got.get(id) || []), W.said(x)]); }, close() {}, save() {}, soon() {} }, party = new Party(S, io);
  for (let i = 0; i < n; i++) party.greet(party.join({ t: 'hello', v: W.WIRE, name: 'P' + i, hill: { level: 'free', seed: 1, light: 'dawn' } }, 0, 'k' + i), 0);
  const piece = new Uint8Array(weigh(PIECE)); return { S, party, voice: (id, near, all, shut) => party.text(id, { t: 'voice', near, all, shut }, 1), say: (id, bits, now) => party.talk(id, W.say(bits, 0, piece).buffer, now), heard: () => { const h = [...got].filter(([, l]) => l.length).map(([id]) => id).sort((a, b) => a - b); got.clear(); return h; }, got,
    stand(id, x, z, now, run = 1) { const R = blankState(); R.pos = [x, 0, z]; assert(party.state(id, W.write(W.slate(), R, run, now), now)); } };
}

test('a voice goes to those who have turned it on, and to nobody else', () => {
  const r = room(5); for (const [id, near, all] of [[1, true, true], [2, false, true], [3, true, false]]) r.voice(id, near, all); r.voice(4, false, false);
  assert.deepEqual(r.S.people.map((p) => p.voice), [3, 2, 1, 0, 0]); assert.deepEqual(r.party.view().people.map((p) => p.voice), [3, 2, 1, 0, 0], 'and everybody can see it');
  assert(r.say(1, W.NEAR | W.ALL, 10)); assert.deepEqual(r.heard(), [2, 3]); assert(r.say(1, W.ALL, 20)); assert.deepEqual(r.heard(), [2]); assert(r.say(1, W.NEAR, 30)); assert.deepEqual(r.heard(), [3], 'in the lobby they are all near each other');
  assert(r.say(2, W.NEAR | W.ALL, 40)); assert.deepEqual(r.heard(), [1], 'only where they have turned it on themselves'); assert(r.say(5, W.ALL, 50)); assert.deepEqual(r.heard(), []);
  r.say(3, W.NEAR, 60); assert.equal(r.got.get(1)[0].who, 3, 'the room says who it is'); r.heard(); const lie = W.say(W.ALL, 0, new Uint8Array(20)); lie[1] = 2; r.party.talk(1, lie.buffer, 70); assert.equal(r.got.get(2)[0].who, 1, 'and not the one who sends it'); r.heard();
  r.party.lost(2, 80); r.say(1, W.ALL, 90); assert.deepEqual(r.heard(), []); r.party.join({ t: 'hello', v: W.WIRE, name: 'P1', key: 'k1' }, 100, 'x'); r.say(1, W.ALL, 110); assert.deepEqual(r.heard(), [], 'whoever comes back has it off until they say otherwise');
});

test('on the hill, those near are the ones within earshot, and who has stopped the game is still where they stood', () => {
  const r = room(5); for (let i = 1; i < 6; i++) r.voice(i, true, false); r.party.text(1, { t: 'go' }, COUNT); for (const i of [1, 2, 3, 4]) r.party.text(i, { t: 'on', n: 1 }, COUNT);
  let t = 5000; r.stand(1, 0, -100, t); r.stand(2, 5, -130, t); r.stand(3, 0, -100 - W.EARSHOT - 5, t); r.stand(4, 0, -110, t);
  r.say(1, W.NEAR, t); assert.deepEqual(r.heard(), [2, 4]); r.say(5, W.NEAR, t); assert.deepEqual(r.heard(), [], 'nobody else is left in the lobby');
  t += 20e3; r.stand(1, 0, -100, t); r.say(1, W.NEAR, t); assert.deepEqual(r.heard(), [2, 4], 'they have stopped, and stand where they were'); r.party.text(4, { t: 'off' }, t); r.say(1, W.NEAR, t); assert.deepEqual(r.heard(), [2]); r.say(5, W.NEAR, t); assert.deepEqual(r.heard(), [4], 'back in the lobby');
});

test('nobody has to listen to more than a handful at once, and nobody is cut off in the middle of a word for it', () => {
  const n = 20, r = room(n); for (let i = 1; i <= n; i++) r.voice(i, false, true); const by = (id) => new Set((r.got.get(id) || []).map((s) => s.who));
  for (let k = 0; k < 10; k++) for (let i = 1; i <= n; i++) r.say(i, W.ALL, 1000 + k * 100 + i);
  for (let i = 1; i <= n; i++) { const s = r.got.get(i), who = by(i); assert.equal(who.size, 6); assert.equal(s.length, 60, 'and of those everything'); assert(!who.has(i)); }
  r.got.clear(); for (let k = 0; k < 5; k++) for (let i = 10; i <= 12; i++) r.say(i, W.ALL, 4000 + k * 100 + i); assert.deepEqual([...by(20)].sort(), [10, 11, 12], 'when it is quiet again others get their turn');
});

test('whoever somebody has silenced takes none of the six places, and the next one with that number is not silent', () => {
  const n = 20, r = room(n), chat = (from) => { r.got.clear(); for (let k = 0; k < 10; k++) for (let i = 1; i <= n; i++) r.say(i, W.ALL, from + k * 100 + i); return new Set((r.got.get(20) || []).map((s) => s.who)); }; for (let i = 1; i <= n; i++) r.voice(i, false, true);
  assert.deepEqual([...chat(1000)], [1, 2, 3, 4, 5, 6]); r.voice(20, false, true, [2, 4, 6]); const now = chat(5000); assert.equal(now.size, 6); for (const id of [2, 4, 6]) assert(!now.has(id)); r.voice(20, false, true, []); assert.equal(chat(9000).size, 6);
  r.voice(20, false, true, [2]); assert(!chat(13e3).has(2)); r.party.leave(2, 17e3); assert.deepEqual(r.party.find(20).shut, []); for (const x of [null, 'all', { 0: 1 }, [null, 'x', 1.5, {}]]) { r.voice(20, false, true, x); assert.deepEqual(r.party.find(20).shut, []); }
  r.voice(20, false, true, Array.from({ length: 500 }, (_, i) => i)); assert(r.party.find(20).shut.length <= W.MOST); assert(JSON.stringify({ t: 'voice', near: true, all: true, shut: Array.from({ length: W.MOST }, () => 250) }).length < W.LONGEST);
});

test('what is no voice is thrown away, and whoever rides and talks at once is not sending too much', () => {
  const r = room(2); r.voice(1, true, true); r.voice(2, true, true); const send = (B) => r.party.talk(1, Uint8Array.from(B).buffer, 10), sound = new Array(100).fill(7);
  for (const B of [[2, 0, 0, 3], [2, 0, 0, 0, ...sound], [2, 0, 0, 4, ...sound], [2, 0, 0, 255, ...sound], [2, 0, 0, 3, ...new Array(1200).fill(1)], [3, 0, 0, 3, ...sound], []]) assert(!send(B), String(B).slice(0, 20)); assert.deepEqual(r.heard(), []); assert(send([2, 0, 0, 3, ...sound]));
  const b = new Bucket(0); for (let t = 0; t < 600e3; t += 100) { assert(b.take(t)); assert(b.take(t + 3)); } assert(!b.out);
});

test('the browser hears a voice as a voice and a rider as a rider, and sends neither into a line that does not move', () => {
  const said = [], sent = [], ws = { readyState: 1, bufferedAmount: 0, send: (x) => sent.push(x), close() {} }, net = new Net({ url: 'ws://x/', say: (what, d) => said.push([what, d]), open: () => ws, now: () => 0, clock: false });
  net.enter('BCDF', () => ({ name: 'Ada' })); ws.onopen(); ws.onmessage({ data: JSON.stringify({ t: 'in', id: 4, key: 'k', code: 'BCDF' }) }); sent.length = said.length = 0;
  ws.onmessage({ data: W.say(W.ALL | W.FIRST, 9, new Uint8Array(50).fill(3)).buffer }); assert.equal(said[0][0], 'talk'); assert.deepEqual([said[0][1].bits, said[0][1].count, said[0][1].sound.length, said[0][1].sound[7]], [W.ALL | W.FIRST, 9, 50, 3]);
  ws.onmessage({ data: W.write(W.slate(), blankState(), 1, 5) }); assert.equal(said[1][0], 'state');
  assert(net.talk(W.NEAR, new Uint8Array(803))); assert(W.isSaid(sent[0])); ws.bufferedAmount = 807; assert(net.ride(blankState(), 1), 'a voice on its way does not hold up the ride'); ws.bufferedAmount = 6000; assert(!net.talk(W.NEAR, new Uint8Array(803))); assert(!net.ride(blankState(), 1)); net.stop();
  const m = tidy({ code: 'BCDF', host: 1, hill: { n: 1, level: 'free', seed: 1, light: 'dawn' }, run: {}, people: [{ id: 1, slot: 0, name: 'Ada', here: true, voice: 3 }, { id: 2, slot: 1, name: 'Ben', here: true, voice: 9 }, { id: 3, slot: 2, name: 'Cy', here: true }] }); assert.deepEqual(m.people.map((p) => p.voice), [3, 0, 0]);
});
