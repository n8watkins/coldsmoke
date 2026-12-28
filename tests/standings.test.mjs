// What goes to the board of the day: the ghost there and back, what is believed about a run and what is not, and names.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/standings.js';
import { FIELDS, N, read, newKey } from '../js/wire.js';
import { GEN, parOf, totalOf } from '../js/days.js';
import { anyName } from '../js/net.js';
import { Autopilot } from '../js/autopilot.js';
import { rng } from '../js/math.js';
import { raise, record, copy, poorer } from '../tools/board.mjs';

const DAY = 20815, F = Object.fromEntries(FIELDS.map((f) => [f.name, f])), I = Object.fromEntries(FIELDS.map((f, i) => [f.name, i]));
const pilot = (w, o) => { const p = new Autopilot(w, o); return (R, dt) => p.control(R, dt); };
// Somebody who presses anything there is, falls a lot and gets down all the same.
const masher = (seed) => { const r = rng(seed * 71 + 5); let left = 0, o = {}; return (R, dt) => { if ((left -= dt) <= 0) { left = r.range(0.05, 0.6); o = { steer: r.pick([-1, -1, 0, 1, 1]), pitch: r.pick([-1, 0, 0, 1]), jump: r() < 0.4, grab: r() < 0.3 ? r.pick(['indy', 'melon', 'mute', 'tail']) : null, boost: r() < 0.3 }; } return o; }; };
const free = await raise('free', 202), honest = record(free, pilot(free, { seed: 1 }));

test('a ghost comes back as it was, to the centimetre, and the same bytes come out of it again', async () => {
  const B = await S.pack(honest.states), back = await S.unpack(B), V = new Float64Array(N), W = new Float64Array(N); assert(B.length < 16e3, B.length); assert.equal(back.length, honest.states.length);
  back.forEach((D, i) => { assert(read(D, V) && read(honest.states[i], W)); assert.equal(D.getUint32(4, true), honest.states[i].getUint32(4, true)); FIELDS.forEach((f, k) => (f.type === 'f32' ? assert(Math.abs(V[k] - W[k]) <= 0.0101, f.name) : assert.equal(V[k], W[k], f.name))); });
  assert.deepEqual(await S.pack(back), B); assert.equal(S.canPack(), true);
});

test('a number that swings from one end to the other does not lose its way', async () => {
  const states = copy(honest.states.slice(0, 40)), ends = { i8: [127, -127], u8: [0, 1], i16: [32767, -32767], u16: [65535, 0], u32: [4294967295, 0] };
  states.forEach((D, i) => { for (const f of FIELDS) { const v = ends[f.type]?.[i % 2]; if (f.type === 'i8') D.setInt8(f.at, v); else if (f.type === 'u8') D.setUint8(f.at, v); else if (f.type === 'i16') D.setInt16(f.at, v, true); else if (f.type === 'u16') D.setUint16(f.at, v, true); else if (f.type === 'u32') D.setUint32(f.at, v, true); else D.setFloat32(f.at, i % 2 ? -4999.98 : 4999.98, true); } });
  (await S.unpack(await S.pack(states))).forEach((D, i) => { for (let o = 8; o < D.byteLength; o++) assert.equal(D.getUint8(o), states[i].getUint8(o), `state ${i}, byte ${o}`); });
});

test('what is no ghost is none, and nobody fills the memory with a few bytes', async () => {
  const B = await S.pack(honest.states); for (const bad of [new Uint8Array(0), B.slice(0, 900), B.slice(3), new Uint8Array(S.PACKED + 1), Uint8Array.from({ length: 5000 }, (_, i) => (i * 97) & 255)]) assert.equal(await S.unpack(bad), null);
  const s = new Blob([new Uint8Array(4e7)]).stream().pipeThrough(new CompressionStream('deflate-raw')), bomb = new Uint8Array(await new Response(s).arrayBuffer()); assert(bomb.length < S.PACKED);
  const had = globalThis.DecompressionStream; let out = 0; globalThis.DecompressionStream = function (kind) { const d = new had(kind); return { writable: d.writable, readable: d.readable.pipeThrough(new TransformStream({ transform(x, c) { out += x.length; c.enqueue(x); } })) }; };
  try { assert.equal(await S.unpack(bomb), null); } finally { globalThis.DecompressionStream = had; } assert(out > 1e5 && out < 2e6, `${out} bytes were unpacked`);
});

// This one says whether the look at the ghosts may refuse anybody at all. It has to be right about every way there is to come down a mountain.
test('nobody who has really ridden is ever doubted', async () => {
  let rides = 0, falls = 0, most = 0; const doubted = [];
  for (const [id, seed] of [['free', 202], ['the-needle', 0], ['finals-day', 0]]) {
    const w = id === 'free' ? free : await raise(id, seed), riders = { good: () => pilot(w, { seed: 3 }), weak: () => pilot(w, { seed: 4, skill: 0.3 }), slow: () => pilot(w, { seed: 5, skill: 0.3, pace: 9 }), masher: () => masher(6), other: () => masher(7) };
    for (const [who, make] of Object.entries(riders)) for (const [fps, reset] of who === 'masher' ? [[60, 0], [30, 7], [144, 4]] : [[60, 0], [30, 7]]) {
      const r = record(w, make(), { fps, reset }); if (!r) continue; rides++; falls += r.falls; const B = await S.pack(r.states), back = await S.unpack(B); most = Math.max(most, B.length);
      const why = back ? S.doubts(back, r.run) : 'packed'; if (why) doubted.push([id, who, fps, reset, why]); assert(S.cleanRun({ v: 1, gen: GEN, key: newKey(), ...r.run }, DAY), 'and the run itself is one');
    }
  }
  assert.deepEqual(doubted, []); assert(rides > 28 && falls > 60, `${rides} rides, ${falls} falls`); assert(most < S.PACKED * 0.8, `${most} bytes`);
});

test('what cannot have been ridden is refused, and what gets through is known', async () => {
  const { run, states } = honest, at = run.time, V = new Float64Array(N);
  const forge = async (change, more) => { let s = copy(states); s = change(s) || s; const b = await S.unpack(await S.pack(s)); return S.doubts(b, { ...run, ...more }); }, clock = (s, f) => s.forEach((D, i) => D.setUint32(4, f(D.getUint32(4, true), i), true));
  assert.equal(await forge(() => {}), '');
  assert.equal(await forge(() => {}, { score: run.score * 4 }), 'end', 'another score to the same ghost');
  assert.equal(await forge(() => {}, { time: at - 5 }), 'time');
  assert.equal(await forge((s) => s.at(-1).setUint32(F.score.at, 1e6, true), { score: 1e6 }), 'bank', 'a million at the last moment');
  assert.equal(await forge((s) => clock(s, (t) => t / 2), { time: at / 2 }), 'way', 'twice as fast');
  assert.equal(await forge((s) => { s = s.filter((_, i) => i % 2 === 0 || i === s.length - 1); clock(s, (_, i) => i * 250); return s; }, { time: Math.round(at / 2) }), 'way', 'every other state');
  assert.equal(await forge((s) => { s = s.slice(s.length >> 1); const t0 = s[0].getUint32(4, true); clock(s, (t) => t - t0); return s; }, { time: at / 2 }), 'start', 'from half way down');
  assert.equal(await forge((s) => { const cut = s.length >> 1; s.splice(20, cut); const gone = s[20].getUint32(4, true) - s[19].getUint32(4, true) - 250; clock(s, (t, i) => (i < 20 ? t : t - gone)); return s; }, { time: at / 2 }), 'way', 'the middle left out');
  assert.equal(await forge((s) => { const n = s.length >> 1; s.slice(0, n).forEach((D) => D.setUint8(F.mode.at, 4)); s.splice(10, n - 20); const gone = s[10].getUint32(4, true) - s[9].getUint32(4, true) - 250; clock(s, (t, i) => (i < 10 ? t : t - gone)); return s; }, { time: at / 2 }), 'way', 'or fallen through');
  assert.equal(await forge((s) => s.at(-1).setUint8(F.mode.at, 0)), 'line', 'never over the line'); assert.equal(await forge((s) => s.slice(0, 40)), 'short');
  assert.equal(await forge((s) => s[200].setUint32(F.score.at, 0, true)), 'score', 'points do not go down'); assert.equal(await forge((s) => s[90].setFloat32(F.pos0.at, 1e4, true)), 'state');
  assert.equal(await forge((s) => s.forEach((D) => D.setInt16(F.vel2.at, -20000, true))), 'speed'); assert(read(states[90], V) && V[I.mode] < 5);
  // Nothing in here can tell these from a ride, and the server cannot ride it again to see. That is known, and why the owner can take a run off.
  const more = poorer(honest, 4); assert.equal(S.doubts(more.states, more.run), '', 'every bank four times as large');
  assert.equal(await forge((s) => { clock(s, (t) => t / 1.1); for (const D of s) for (const k of ['vel0', 'vel1', 'vel2']) D.setInt16(F[k].at, D.getInt16(F[k].at, true) * 1.1, true); }, { time: at / 1.1 }), '', 'a tenth faster, with speeds to match');
});

test('a run on its way: what is said about it is cleaned, and the total is ours', () => {
  const m = { v: 1, gen: GEN, key: newKey(), name: ' Ada\u202e ', look: 'x~1', gear: 'sledge', score: 50000.4, time: 100.004, total: 9e9, was: 100 }, run = S.cleanRun(m, DAY), { score, time, total } = run;
  assert.deepEqual(run, { gen: GEN, key: m.key, name: 'Ada', look: 0, gear: 'board', score: 50000, time: 100, total: totalOf(50000, 100, DAY), was: 100 }); assert.deepEqual([score, time], [50000, 100]); assert.equal(total, Math.round(50000 * parOf(DAY) / 100));
  for (const bad of [null, {}, { ...m, v: 2 }, { ...m, key: 'abc' }, { ...m, key: m.key + '0' }, { ...m, gen: '1' }, { ...m, score: -1 }, { ...m, score: NaN }, { ...m, score: 6e5 }, { ...m, time: 39 }, { ...m, time: 481 }, { ...m, time: null }]) assert.equal(S.cleanRun(bad, DAY), null, JSON.stringify(bad));
  for (const was of [null, undefined, 'x', -1, 1.5]) assert.equal(S.cleanRun({ ...m, was }, DAY).was, null);
  const ghost = Uint8Array.from([1, 2, 3]), o = S.opened(S.letter(m, ghost), DAY); assert.deepEqual(o, { run, ghost }); assert.equal(o.ghost.buffer.byteLength, 3, 'and not all of the letter with it'); assert.equal(S.opened(S.letter(m), DAY).ghost, null);
  const L = S.letter(m); for (const bad of [new Uint8Array(0), new Uint8Array(3), L.slice(0, 40), S.letter({ ...m, name: 'x'.repeat(900) }), S.letter('no'), Uint8Array.from([4, 0, 123, 1, 2, 3])]) assert.equal(S.opened(bad, DAY), null);
  assert(S.letter({ ...m, name: '\u{1F3C2}'.repeat(12), look: 'x'.repeat(48), was: 1e8 }, new Uint8Array(S.PACKED)).length <= S.LETTER, 'the longest there can be goes in');
});

test('names that everybody can read', () => {
  for (const n of ['Ada', 'Zoë 7', '山田', 'Дима', "O'Neil Jr.", 'Scunthorpe', 'Nazire', 'Niger', 'Nigel', 'Frosty Otter', 'Anna-Lena', 'Dick', 'Grape', 'أحمد', 'Class of 99', 'Kikeriki', 'Buck']) assert.equal(S.boardName(n), n, n);
  for (const n of ['n1gger', 'N I G G E R', 'niiigger', 'F U C K', 'f.u.c.k', 'fuuuuck', 'fück you', 'FUСK', 'Hitler', 'H1tl3r', 'Nazi', 'A Cunt', 'fagg0t', '+44 7700 900', '01234567', '٠١٢٣٤٥', '12', '...', '', '   ', '\u{1F4A9}', null, 7, {}]) assert.equal(S.boardName(n), '', String(n));
  assert.equal(S.boardName('A\u202eda'), 'A da'); assert.equal(S.boardName('Eve\u200b\u2066'), 'Eve'); assert.equal(S.boardName('<b>Eve</b>'), 'bEveb'); assert.equal(S.boardName('O’Neil'), "O'Neil"); assert.equal(S.boardName('Eve \u{1F3C2}'), 'Eve'); assert.equal([...S.boardName('Maximilianeva Vera')].length, 12);
});

test('names: a space in the middle or a letter that only looks like one does not get a word in, nor does an address', () => {
  for (const n of ['ΝIGGER', 'ΗITLER', 'NAΖI', 't.me/abcdef', 't.co/abc', 'ni gger', 'nig ger', 'n igger', 'nigg er', 'ni gg er', 'n i gg e r', 'ni gga', 'nigg a', 'xni gger', 'ni ggers', 'ni.gger', 'nig-ger', 'fu ck you', 'f uck u', 'fuc k', 'fu cking', 'uu fu ck', 'hit ler', 'Hitl er', 'fag got', 'Huren sohn', 'Fot ze', 'Na zi', 'N azi', 'A-Nazi', 'cu nt', 'ki-ke', 'chi.nks',
    'nıgger', 'Hıtler', 'ɴɪɢɢᴇʀ', 'niɡɡer', 'nigɢer', 'ni99er', 'n1663r', 'nl66er', 'nigqer', 'niqqa', 'ＮＩＧＧＥＲ', 'ᴺᴵᴳᴳᴱᴿ', 'nіggеr', 'fսck', 'fvck', 'ƒuck', 'Ніtlеr', 'Hit1er', 'nn ii gger', 'n!gger', 'Nazi88', 'Nazi 1933', 'FUСK Y0U']) assert.equal(S.boardName(n), '', n);
  for (const n of ['www.ab.de', 'WWW.AB.DE', 'www ab de', 'x.com', 'ab.de', 'ab.de/x', 'ab<.de', 'ab .de', 'my-shop.com', 'web1.net', 'cheap.shop', 'ab.co 5', 'аb.dе', 'me@ab.com', 'discord.gg', 'twitch.tv', 'ａｂ.ｃｏｍ']) assert.equal(S.boardName(n), '', n);
});

test('names: nobody who is called something harmless is turned away', () => {
  const first = 'Anna Ben Cem Dilara Emil Fatima Gus Hanna Igor Jonas Kai Lena Mika Nigel Nia Olga Pip Quentin Rosa Sven Toni Uma Vito Wenke Xochitl Yusuf Zoë Nick Dick Philippa Naz Nazli Nazia Nazire Nazım Angga Tran Chin Haruka Søren Łukasz Đorđe Ægir Çağla Óscar Þór Ingeborg Fritz Zita Hugo Megan Agnes Reggie Maggie Niki Mustafa'.split(' '),
    last = ["O'Neil", 'Weiß', 'Müller', 'Gerber', 'Geiger', 'Egger', 'Nigg', 'Niggli', 'Honegger', 'Lerner', 'Whittier', 'Whitier', 'Fuchs', 'Fucci', 'Tucker', 'Becker', 'Vučković', 'Fotakis', 'Kunz', 'Schmitt', 'Anazi', 'Azizi', 'Nakamura', 'Cocker', 'Hiller', 'Faggin', 'Raper', 'Draper', 'Grape', 'Niger', 'Scunthorpe', 'Kinks', 'Kikuchi', 'De Vries', 'Rauf'],
    made = 'Angry Yak|Big Digger|Ice Tiger|Snow Bunny|Nice Gecko|Fun Duck|Fuzzy Duck|Grumpy Gnu|Night Owl|Pink Fink|Hip Hippo|Tiny Newt|Zippy Zebra|Magic Magpie|Chilly Chick|Sly Raccoon|Rapid Rabbit|Ninja Gerbil|Bat Rapper|Jogger|Trigger|Bigger Fish|Nutty Nutria|Fast Otter|Funky Skunk|Lazy Zebu|Tuna Zip'.split('|'),
    more = ['Chin K', 'Tran Ny', 'Ki Ke', 'Nigg Anna', 'Whit Lerner', 'Finn Gerber', 'N. Azizi', 'F. Vučković', 'Naz I', 'Naz 1', 'Na 21', 'Dani 99er', 'Toni 99er', 'Toni 99 Alex', 'Flo 99', 'Ada 69', 'Nia 96', 'St.Moritz', 'Dr.Dre', 'J.Smith', 'Mr.Fun', 'M.De Vries', 'Jo.De Vries', 'J.R.R.', 'Anna-Lena', 'Jean-Luc', 'Al-Anazi', 'Marco', 'Dotcom', 'Netta', 'Komet', 'Wwwolf',
      'Кіра', 'Наташа', 'Игорь', 'Никита', 'Іван', 'Χρήστος', 'Νίκη', 'Αννα', 'Անի', 'გია', '민준', '小明', 'さくら', 'נועה', 'यश', 'สมชาย', 'Nguyễn', 'Şığla', 'Iğdır'];
  let k = 0; const lent = new Set(), turn = () => { const i = k >> 1, x = k++ % 2 ? (i % 14) / 14 : Math.floor(i / 14) / 12; return x; }; while (k < 2 * 12 * 14 - 2) lent.add(anyName(turn)); assert(lent.size > 130 && lent.has('Fast Lynx') && lent.has('Mighty Bear') && lent.has('Snowy Badger'), `${lent.size} names that are lent`);
  assert(first.length > 50 && last.length > 30 && made.length > 25); const lost = [], stays = (n) => { if ([...n].length <= 12 && S.boardName(n) !== n.normalize('NFC')) lost.push(n); }; for (const n of [...first, ...last, ...made, ...more, ...lent]) stays(n);
  for (const a of first) { for (const b of last) { stays(`${a} ${b}`); stays(`${a[0]}. ${b}`); stays(`${a[0]}.${b}`); } for (const d of [1, 7, 9, 66, 69, 88, 99, 2014]) { if (a + d !== 'Naz1') stays(a + d); /* that one looks too much like it, and always did */ stays(`${a} ${d}`); } for (const c of 'ABCEFGHIKLNORSTZ') stays(`${a} ${c}`); } assert.deepEqual(lost, []);
});

test('where somebody is: exactly on the board, about right below it, and never higher than that', () => {
  assert.equal(S.binOf(0), 0); assert.equal(S.binOf(1e8), 63); for (let t = 500, b = 0; t < 4e5; t *= 1.03) { const k = S.binOf(t); assert(k >= b && k < 64); b = k; }
  const r = rng(5), totals = Array.from({ length: 5000 }, () => Math.round(20000 + 60000 * r() * r())).sort((a, b) => b - a), bins = Array(64).fill(0); for (const t of totals) bins[S.binOf(t)]++;
  const view = { of: 5000, bins, rows: totals.slice(0, 100).map((total, i) => ({ id: 'r' + i, total })) }; assert.equal(S.placeIn(view, 'r0', 1), 1); assert.equal(S.placeIn(view, 'r99', 1), 100);
  for (let i = 100; i < 5000; i += 37) { const p = S.placeIn(view, 'x', totals[i]); assert(p > 100 && p <= 5000 && Math.abs(p - i - 1) < 420, `${i + 1}: ${p}`); } assert.equal(S.placeIn(view, 'x', 1e6), 101, 'on their way up, or somebody else took the place');
});
