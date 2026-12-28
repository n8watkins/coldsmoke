// The board of the day, for both ends of it: what a run is on its way there, what a ghost is, and what can be true about either. js/daybook.js in
// the browser and worker/ on the server use this one file, like wire.js. No page and no network in here: it runs in Node as well.
//
// A ghost is the ride itself: the states of wire.js, HZ a second by the clock of the run and one at the line. Packed it is 5 to 50 KB.
import { FIELDS, SIZE, HEAD, N, read, cleanName, cleanGear, cleanLook } from './wire.js';
import { GEN, totalOf } from './days.js';

export const BOARD = 1;                    // goes up when a page and a server of two versions could not talk about a run any more
export const PLACES = 100, HZ = 4;         // places on the board, each with its ghost; states a second in one
export const LEAST = 40, MOST = 480;       // seconds that a run can take
export const PACKED = 60e3;                // bytes of a ghost, packed: eight minutes of somebody who falls all the way down are 50,000
const WORDS = 700;                         // and of what is said about the run
export const LETTER = 2 + WORDS + PACKED;  // so this is the most that anybody hands in
const FAST = 70, RICH = 5000, SPREE = 2500; // m/s; points a second over the whole run, five times what the best bot gets; points a second within one combo, before it is multiplied

// The tally: how many had a total in each of 64 steps, a tenth more from one to the next. From it everybody works out where they are who is not among the hundred.
export const binOf = (total) => Math.max(0, Math.min(63, total < 1000 ? 0 : 1 + Math.floor(7 * Math.log2(total / 1000))));
// Exact for whoever is on the board, about right for everybody else.
export function placeIn({ rows, bins, of }, id, total) {
  const i = rows.findIndex((r) => r.id === id); if (i >= 0) return i + 1;
  const b = binOf(total); let n = 1 + (bins[b] >> 1); for (let k = b + 1; k < 64; k++) n += bins[k];
  return Math.max(PLACES + 1, Math.min(n, of));
}

// ---- The ghost --------------------------------------------------------------------------------------------------------------------------
// Each number of a state for itself, all the way down, as how much it differs from the one before; places as how much that differs, to 2 cm. Then deflate has something to find.
const WIDE = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, f32: 4 }, FINE = 50, ROW = FIELDS.reduce((n, f) => n + WIDE[f.type], 2), LONG = MOST * HZ + 2;
const get = (D, { type, at }) => (type === 'f32' ? Math.round(D.getFloat32(at, true) * FINE) | 0 : type === 'u8' ? D.getUint8(at) : type === 'i8' ? D.getInt8(at) : type === 'u16' ? D.getUint16(at, true) : type === 'i16' ? D.getInt16(at, true) : D.getUint32(at, true) | 0);
const put = (D, { type, at }, v) => { if (type === 'f32') D.setFloat32(at, v / FINE, true); else if (type === 'u8') D.setUint8(at, v); else if (type === 'i8') D.setInt8(at, v); else if (type === 'u16') D.setUint16(at, v, true); else if (type === 'i16') D.setInt16(at, v, true); else D.setUint32(at, v >>> 0, true); };
function columns(states) {
  const n = states.length, B = new Uint8Array(2 + n * ROW); let o = 2, was = 0; B[0] = n & 255; B[1] = n >> 8;
  for (let i = 0; i < n; i++) { const t = states[i].getUint32(4, true), e = t - was; was = t; B[o + i] = e & 255; B[o + n + i] = e >> 8; } o += 2 * n;
  for (const f of FIELDS) {
    const w = WIDE[f.type], twice = f.type === 'f32', s = 32 - 8 * w; let last = 0, slope = 0;
    for (let i = 0; i < n; i++) {
      const v = get(states[i], f); let e = v - last; last = v; if (twice) { const d = e; e -= slope; slope = d; }
      e = (e << s) >> s; e = (e << 1) ^ (e >> 31); // round the corner at either end, so that from +127 to -127 is one step of two; then small ones first, whichever way they go
      for (let b = 0; b < w; b++) B[o + b * n + i] = (e >>> (8 * b)) & 255;
    }
    o += w * n;
  }
  return B;
}
function rows(B) {
  const n = B[0] | (B[1] << 8); if (B.length < 2 || n < 2 || n > LONG || B.length !== 2 + n * ROW) return null;
  const all = new ArrayBuffer(n * SIZE), out = Array.from({ length: n }, (_, i) => new DataView(all, i * SIZE, SIZE)); let o = 2, at = 0;
  for (let i = 0; i < n; i++) { at += B[o + i] | (B[o + n + i] << 8); out[i].setUint8(0, 1); out[i].setUint8(3, 100); out[i].setUint32(4, at, true); } o += 2 * n;
  for (const f of FIELDS) {
    const w = WIDE[f.type], twice = f.type === 'f32'; let last = 0, slope = 0;
    for (let i = 0; i < n; i++) { let e = 0; for (let b = 0; b < w; b++) e |= B[o + b * n + i] << (8 * b); e = (e >>> 1) ^ -(e & 1); if (twice) e = slope = (slope + e) | 0; last = (last + e) | 0; put(out[i], f, last); }
    o += w * n;
  }
  return out;
}
// Through a stream of the browser's and out again, or null as soon as there is more than there can be: a few bytes may well say "a gigabyte of nothing".
async function through(B, stream, most) {
  const r = new Blob([B]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0, o = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; if ((n += value.length) > most) { r.cancel().catch(() => {}); return null; } parts.push(value); }
  const out = new Uint8Array(n); for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
// Safari learnt this with 16.4, and some that know the word do not know this kind of it.
export const canPack = () => { try { return !!new CompressionStream('deflate-raw') && !!new DecompressionStream('deflate-raw'); } catch { return false; } };
export const pack = (states) => through(columns(states), new CompressionStream('deflate-raw'), Infinity);
export async function unpack(B) {
  if (B.length > PACKED) return null;
  try { const raw = await through(B, new DecompressionStream('deflate-raw'), 2 + LONG * ROW); return raw && rows(raw); } catch { return null; }
}

// ---- A run on its way -------------------------------------------------------------------------------------------------------------------
// How long the words are, the words, and the ghost.
export function letter(json, ghost) { const w = new TextEncoder().encode(JSON.stringify(json)), out = new Uint8Array(2 + w.length + (ghost?.length || 0)); out[0] = w.length & 255; out[1] = w.length >> 8; out.set(w, 2); if (ghost) out.set(ghost, 2 + w.length); return out; }
export function opened(B, n) {
  const end = 2 + (B[0] | (B[1] << 8)); if (B.length < 4 || end > 2 + WORDS || B.length < end) return null;
  let json; try { json = JSON.parse(new TextDecoder().decode(B.subarray(2, end))); } catch { return null; }
  const run = cleanRun(json, n); return run && { run, ghost: B.length > end ? B.slice(end) : null }; // a copy: whoever stored a piece of B would store all of B
}
const within = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;
// The total is worked out here and never taken from anybody.
export function cleanRun(m, n) {
  if (!m || m.v !== BOARD || !(typeof m.key === 'string' && /^[0-9a-f]{32}$/.test(m.key)) || !Number.isInteger(m.gen) || !within(m.score, 0, 1e7) || !within(m.time, LEAST, MOST) || m.score > RICH * m.time) return null;
  const score = Math.round(m.score), time = Math.round(m.time * 100) / 100;
  return { gen: m.gen, key: m.key, name: boardName(m.name), look: cleanLook(m.look), gear: cleanGear(m.gear), score, time, total: totalOf(score, time, n), was: Number.isInteger(m.was) && within(m.was, 0, 1e8) ? m.was : null };
}

// ---- Names that everybody can read ------------------------------------------------------------------------------------------------------
// This keeps out what nobody has to think about, also with other letters in it that look the same, with digits, dots and spaces, and telephone numbers and addresses. It does not know what a word means, and whoever tries
// for long gets something through: for the rest the owner can take a name off by hand (tools/board.mjs). Whole words where they are part of harmless ones: there is a Scunthorpe, and there are people called Nazire.
const WORSE = /n[il]gg(er|a)|\bngger|fagg?ots?\b|\bkikes?\b|\bchinks?\b|\btrann(y|ies)\b|hitler|\bh[il]t[il]er|\bnazis?\b|\brap(e|ist)s?\b|\bcunt|f[uv]ck|\bfotzen?\b|\bhurensohn/;
// The same with a space in the middle, or with several. That must not happen by accident between two names, so such a word has to begin where one of them does, or end where one ends: Whit Lerner is all right, and hit ler is not.
// Those that are too short for it, or that are names in two halves (Chin K, Tran Ny), are left alone, and "Nigg Anna" is somebody from Switzerland.
const loose = (w) => [...w].map((c) => `${c}(?: *${c})*`).join(' *'), RACE = `(?:${loose('nig')}|${loose('nlg')}) *g`, SAID = ['faggot', 'hitler', 'fuck', 'fotze', 'hurensohn'].map(loose).join('|'); // with letters said twice as well
const HEAD_ON = new RegExp(`\\b(?:${RACE}(?:er|a)|${RACE} *(?:e *r|a)\\b|${SAID}|na ?zis?\\b|n ?azi\\b|c ?u ?nts?\\b)`), TAIL = new RegExp(`(?:${RACE} *er|${SAID})s?\\b`);
// What looks like one of our letters in another alphabet, or upside down, in small capitals, in phonetic script; what only has an accent is taken apart by normalize(). And digits that stand for one.
const LIKE = {}, DIGIT = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 9: 'g' };
for (const [to, all] of Object.entries({ a: 'аαᴀɑ', c: 'сϲᴄ', e: 'еєεᴇɛəǝ', f: 'ƒғꜰ', g: 'ɡɢɠցǥq', h: 'һհʜнη', i: 'іιıɪӏɩ', k: 'кκᴋƙ', l: 'łʟ', n: 'ɴոпŋν', o: 'оοօᴏø', p: 'рρᴘ', r: 'ʀяɾ', s: 'ѕꜱ', t: 'тτᴛŧ', u: 'υսᴜʋ', x: 'хχ', y: 'уʏ', z: 'ᴢʐζ' })) for (const c of all) LIKE[c] = to;
const alike = (s) => s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '').replace(/[^\0-\x7f]/gu, (c) => LIKE[c] || c).replace(/q/g, 'g');
// Something with a dot in it that a browser would open. Nobody is called .com; the others have to come after two letters or more, and not after a title, so St.Moritz, Mr.Fun and Jo.De Vries may ride.
const SITE = /^www\b|^t ?\.(?:me|co)(?![\p{L}\p{N}'])|[\p{L}\p{N}] ?\.(?:com|net|org)(?![\p{L}\p{N}'])|(?<=[\p{L}\p{N}-]{2})(?<!(?<![\p{L}\p{N}])(?:[mds]r|mrs|ms|st|dj|mc)) ?\.(?:info|biz|xyz|app|link|site|shop|online|club|live|top|io|gg|tv|me|ly|cc|co|de(?! \p{L}{3})|at|ch|eu|uk|ru|fr|nl|pl)(?![\p{L}\p{N}'])/u;
export function boardName(s) {
  const name = cleanName(cleanName(s).replace(/[’`´]/g, "'").replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '')); if (!/\p{L}/u.test(name) || (name.match(/\p{N}/gu) || []).length > 4) return '';
  const a = alike(name); if (SITE.test(a) || SITE.test(alike(cleanName(s)))) return ''; // also as it was typed: ab.de/x has lost its slash
  for (const gap of ['', ' ']) for (const digits of [true, false]) { // dots and dashes are nothing, or they are spaces; digits are letters, or they are nothing. Dani 99er is only a word if they are, so there nothing counts that begins in the middle
    const b = a.replace(/[.'-]/g, gap).replace(/\d/g, (c) => (digits && DIGIT[c]) || '').replace(/[^a-z ]/g, '').replace(/ +/g, ' ').replace(/\b([a-z]) (?=[a-z]\b)/g, '$1');
    if (HEAD_ON.test(b) || (!digits && TAIL.test(b)) || [b, b.replace(/(.)\1{2,}/g, '$1$1'), b.replace(/(.)\1{2,}/g, '$1'), b.replace(/ck+/g, 'ck').replace(/([aeiou])\1+/g, '$1')].some((x) => WORSE.test(x))) return '';
  }
  return name;
}

// ---- Does this ghost belong to that run? ------------------------------------------------------------------------------------------------
// '' or what is wrong with it. It asks whether anybody can have ridden like that, not who or what steered: whoever reads this file can make up a ride that gets through, and
// a bot that plays honestly is no liar at all. What it stops is typing in a number, another run's ghost, a squeezed clock and a start half way down. tests/standings.test.mjs has them all.
const V = new Float64Array(N), W = new Float64Array(N), I = Object.fromEntries(FIELDS.map((f, i) => [f.name, i])), CRASH = 4, FINISH = 5, TUMBLE = 15, LEAP = 130, LEAPS = 800;
export function doubts(states, { score, time }) {
  const n = states.length; let last = 0, banked = 0, way = 0, lept = 0; if (n < LEAST * HZ * 0.9) return 'short';
  for (let i = 0; i < n; i++) {
    const t = states[i].getUint32(4, true) / 1000; if (!read(states[i], V)) return 'state'; const v = Math.hypot(V[3], V[4], V[5]), points = V[I.score];
    if (i === 0) { if (t > 0.6 || Math.abs(V[2]) > 30 || points) return 'start'; }
    else {
      const dt = t - last, dx = V[0] - W[0], dy = V[1] - W[1], dz = V[2] - W[2]; if (!(dt > (i === n - 1 ? 0 : 0.1) && dt < 0.8)) return 'clock'; if (v > FAST) return 'speed';
      // Somewhere else than their speed can have taken them: that is somebody put back on their feet, which always ends slowly, never far down the hill, and not by the kilometre.
      const off = Math.hypot(dx - (V[3] + W[3]) / 2 * dt, dy - (V[4] + W[4]) / 2 * dt, dz - (V[5] + W[5]) / 2 * dt);
      if (V[I.mode] === CRASH ? off > TUMBLE : off > 1.5 + 14 * dt) { lept += Math.max(0, -dz); if (-dz > LEAP || lept > LEAPS || v > 15) return 'way'; } else way += Math.hypot(dx, dy, dz);
      if (points < W[I.score]) return 'score'; if (points > W[I.score]) { if (points - W[I.score] > 10 * SPREE * (t - banked + 1.5)) return 'bank'; banked = t; }
    }
    last = t; W.set(V);
  }
  return Math.abs(last - time) > 0.3 ? 'time' : V[I.score] !== score ? 'end' : V[I.mode] !== FINISH ? 'line' : way / time > FAST * 0.7 ? 'speed' : '';
}
// A ghost of an older generation rode down another mountain.
export const shown = (row) => row.gen === GEN;
