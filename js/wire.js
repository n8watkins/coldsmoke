// What goes over the wire on a shared run, for both ends of it: js/net.js in the browser and worker/ on the server read and write it with
// this one file, so neither knows anything the other does not. No page and no network in here: it runs in Node as well.
//
// How a rider is right now goes ten times a second as SIZE bytes, always the same numbers in the same order (FIELDS), and what somebody says as
// pieces of a tenth of a second (`say`). Everything else, who is there and what they are up to, are short lists in JSON, see room-logic.js.
// Whatever arrives is checked here before anybody uses it.
export const WIRE = 2;            // goes up whenever two versions of the game could not play together any more
export const MOST = 64;           // people in one room
export const ROWS = 100;          // on the table of how it went: in a room where people come and go the lowest drop off
export const LONGEST = 600;       // bytes in any message a browser may send
export const LETTERS = 'BCDFGHJKMNPQRSTVWXZ23456789'; // of a room code: nothing that looks like something else, and no vowels, so no words
export const NAME = 12;           // letters in a name

// Why a room did not take somebody in, or let go of them: the code the connection is closed with.
export const CLOSED = { over: 4000, taken: 4001, none: 4004, full: 4009, old: 4010, fast: 4008, bad: 4003, day: 4029 };

// ---- Words that are numbers on the way ------------------------------------------------------------------------------------------------
// The first is what anything unknown becomes. New ones go at the end, and WIRE goes up.
const MODES = ['ground', 'ready', 'air', 'grind', 'crash', 'finish'], SNOW = ['powder', 'groomed', 'ice', 'metal', 'wood'], RESTS = [null, 'stand', 'sit', 'kneel'];
const GRABS = [null, 'indy', 'melon', 'mute', 'tail', 'eagle', 'method', 'japan', 'nose', 'stale'], RAILS = [null, 'rail', 'kink', 'box', 'rainbow', 'log'], STYLES = ['50-50', 'boardslide', 'nosepress', 'tailpress'], GEAR = ['board', 'ski'];
const JOYS = ['cheer', 'bow', 'dance', 'flip', 'angel', 'guitar'];
// ---- The rider --------------------------------------------------------------------------------------------------------------------------
// type: how it is written; by: what it is multiplied with first; snap: not to be blended between two states; turn: an angle.
const word = (name, list, get, put) => ({ name, type: 'u8', snap: true, top: list.length - 1, get: (R) => Math.max(0, list.indexOf(get(R) ?? null)), put: (R, v) => put(R, list[v] ?? list[0]) });
const at = (key, i, type, by) => ({ name: key + i, type, by, get: (R) => R[key][i], put: (R, v) => { R[key][i] = v; } });
const one = (key, type, by, more) => ({ name: key, type, by, get: (R) => R[key], put: (R, v) => { R[key] = v; }, ...more });
const air = (key, type, by) => ({ name: 'air.' + key, type, by, get: (R) => R.air[key], put: (R, v) => { R.air[key] = v; } });
export const FIELDS = [
  at('pos', 0, 'f32'), at('pos', 1, 'f32'), at('pos', 2, 'f32'),
  at('vel', 0, 'i16', 200), at('vel', 1, 'i16', 200), at('vel', 2, 'i16', 200),
  at('q', 0, 'i16', 32000), at('q', 1, 'i16', 32000), at('q', 2, 'i16', 32000), at('q', 3, 'i16', 32000),
  word('mode', MODES, (R) => R.mode, (R, v) => { R.mode = v; }), one('t', 'u16', 50),
  at('n', 0, 'i8', 125), at('n', 1, 'i8', 125), at('n', 2, 'i8', 125), one('heading', 'i16', 10000, { turn: true }),
  ...['edge', 'toe', 'carve', 'slip', 'crouch', 'absorb', 'tuck', 'brake', 'wobble', 'powder', 'wave', 'cheer'].map((k) => one(k, 'i8', 100)),
  word('surface', SNOW, (R) => R.surface, (R, v) => { R.surface = v; }),
  word('rest', RESTS, (R) => R.rest, (R, v) => { R.rest = v; }), word('restWas', RESTS, (R) => R.restWas, (R, v) => { R.restWas = v; }), one('restT', 'u8', 25),
  { name: 'isSwitch', type: 'u8', snap: true, top: 1, get: (R) => +R.isSwitch, put: (R, v) => { R.isSwitch = v > 0; } }, word('gear', GEAR, (R) => R.gear, (R, v) => { R.gear = v; }),
  air('t', 'u8', 25), air('eta', 'u8', 25), air('spinRate', 'i8', 8), air('flipRate', 'i8', 8),
  word('grab', GRABS, (R) => R.air.grab?.id, (R, v) => { R.air.grab = v ? Object.assign(R.held ||= { id: v, name: '', t: 0, tweak: 0 }, { id: v }) : null; }),
  { name: 'tweak', type: 'i8', by: 100, get: (R) => R.air.grab?.tweak || 0, put: (R, v) => { if (R.air.grab) R.air.grab.tweak = v; } },
  word('rail', RAILS, (R) => R.grind.kind, (R, v) => { R.grind.kind = v; }), word('style', STYLES, (R) => R.grind.style, (R, v) => { R.grind.style = v; }),
  { name: 'balance', type: 'i8', by: 100, get: (R) => R.grind.balance, put: (R, v) => { R.grind.balance = v; } },
  word('joy', JOYS, (R) => R.joy, (R, v) => { R.joy = v; }), { name: 'yay', type: 'i16', by: 100, snap: true, get: (R) => R.yay ?? -1, put: (R, v) => { R.yay = v; } }, // how they celebrate
  one('score', 'u32', 1, { snap: true }),
];
const WIDE = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, f32: 4 }, LOW = { u8: 0, i8: -127, u16: 0, i16: -32767, u32: 0 }, HIGH = { u8: 255, i8: 127, u16: 65535, i16: 32767, u32: 4294967295 };
export const HEAD = 8;            // what comes before the numbers: 1, who, which run, how fast their time goes (100 as ours), and when, in ms of theirs
let end = HEAD; for (const f of FIELDS) { f.at = end; end += WIDE[f.type]; f.by ||= 1; }
export const SIZE = end, N = FIELDS.length;
const P = {}; FIELDS.forEach((f, i) => { P[f.name] = i; }); // where to find each of them
const EDGE = 5000;                // metres: nobody is further out than that

// A place to write states into, used over and over.
export const slate = () => new DataView(new ArrayBuffer(SIZE));
export function write(D, R, run, now, rate = 1) {
  D.setUint8(0, 1); D.setUint8(1, 0); D.setUint8(2, run & 255); D.setUint8(3, Math.round(Math.min(2.5, rate) * 100)); D.setUint32(4, Math.max(0, now) >>> 0, true);
  for (let i = 0; i < N; i++) {
    const f = FIELDS[i], v = +f.get(R) || 0, o = f.at;
    if (f.type === 'f32') { D.setFloat32(o, v, true); continue; }
    const k = Math.min(HIGH[f.type], Math.max(LOW[f.type], Math.round(v * f.by)));
    if (f.type === 'u8') D.setUint8(o, k); else if (f.type === 'i8') D.setInt8(o, k); else if (f.type === 'u16') D.setUint16(o, k, true); else if (f.type === 'i16') D.setInt16(o, k, true); else D.setUint32(o, k, true);
  }
  return D.buffer;
}
// Read a state into V, N plain numbers. False if anything about it cannot be: the wrong length, a word nobody knows, a number that is none,
// somebody who is nowhere near the mountain. V is not to be used then.
export function read(D, V) {
  if (D.byteLength !== SIZE || D.getUint8(0) !== 1) return false;
  for (let i = 0; i < N; i++) {
    const f = FIELDS[i], o = f.at, { type } = f;
    const k = type === 'f32' ? D.getFloat32(o, true) : type === 'u8' ? D.getUint8(o) : type === 'i8' ? D.getInt8(o) : type === 'u16' ? D.getUint16(o, true) : type === 'i16' ? D.getInt16(o, true) : D.getUint32(o, true);
    if (!Number.isFinite(k) || k > (f.top ?? Infinity) || (type === 'f32' && Math.abs(k) > EDGE)) return false;
    V[i] = k / f.by;
  }
  const l = Math.hypot(V[P.q0], V[P.q1], V[P.q2], V[P.q3]); return l > 0.8 && l < 1.2;
}
// What a room sends in one go: the states of any number of riders, one behind the other. Calls fn with each of them, a DataView.
export function unpack(data, fn) { const kind = new Uint8Array(data); for (let o = 0; o + SIZE <= kind.length && kind[o] === 1; o += SIZE) fn(new DataView(data, o, SIZE)); }
export const headOf = (D) => ({ who: D.getUint8(1), run: D.getUint8(2), rate: D.getUint8(3) / 100, at: D.getUint32(4, true) });

// ---- A voice ------------------------------------------------------------------------------------------------------------------------------
// 2, who, a count that goes round, and NEAR or ALL or both, for whom it is, with FIRST where a sentence begins. Then the sound, see speech.js.
export const NEAR = 1, ALL = 2, FIRST = 4, EARSHOT = 75; // and how many metres somebody is heard who talks to those around them
export const VOICES = 6, PAUSE = 700; // how many somebody hears at once, whoever began first, and ms of silence after which a voice makes room for another
const SAY = 4, MOUTHFUL = 1000;   // bytes before the sound, and the most that one message can be
export function say(bits, count, sound) { const B = new Uint8Array(SAY + sound.length); B[0] = 2; B[2] = count; B[3] = bits; B.set(sound, SAY); return B; }
export const isSaid = (B) => B[0] === 2 && B.length > SAY + 3 && B.length <= MOUTHFUL && B[3] < 8 && (B[3] & 3) > 0;
export const said = (B) => ({ who: B[1], count: B[2], bits: B[3], sound: B.subarray(SAY) });

// ---- Playing it back ----------------------------------------------------------------------------------------------------------------
// States arrive late, bunched up, or not at all. So everybody is shown a little in the past, where the state before and the one after are
// both known, and glides from one to the other. When nothing comes for a moment they are taken to keep going; after that they stand still
// where they are, and whoever draws them lets them fade (see `quiet`). In a crowd the room passes on fewer states of those who are far off, and they
// are shown that much later (`gap`). now is always our own clock, in ms.
const KEEP = 24, LEAST = 150, LONG = 420, GAP = 100, GUESS = 280, JUMP = 8; // states kept; ms behind: at least and at most, besides the gap; ms between two; ms to guess ahead; metres beyond what speed explains
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const G = 9.8;
export class Track {
  constructor() { this.ring = Array.from({ length: KEEP }, () => ({ at: 0, rate: 1, V: new Float64Array(N) })); this.out = new Float64Array(N); this.scratch = new Float64Array(N); this.clear(); }
  clear() { this.n = 0; this.base = Infinity; this.next = Infinity; this.turn = 0; this.behind = LEAST; this.shake = 0; this.play = null; this.heard = -Infinity; this.last = null; this.cut = true; this.gap = this.gone = GAP; }
  // A state has come in: how it reads in their time (at), and when it got here. D: a DataView.
  take(D, got) {
    if (!read(D, this.scratch)) return false;
    const when = D.getUint32(4, true), newest = this.n ? this.ring[this.n - 1].at : -1;
    if (this.n && Math.abs(when - newest) > 20000) this.clear(); // they have started over, with a clock that starts over too
    // How far their clock is from ours, and with it the fastest that anything has got here lately. The rest of the way is measured from there.
    const lag = got - when; if (this.turn === 0 || got > this.turn) { this.base = Math.min(this.next, lag); this.next = lag; this.turn = got + 5000; } else { this.next = Math.min(this.next, lag); this.base = Math.min(this.base, lag); }
    this.shake = Math.max(lag - this.base, this.shake * 0.985); this.heard = got;
    let i = this.n; while (i > 0 && this.ring[i - 1].at > when) i--;
    if (i > 0 && this.ring[i - 1].at === when) return true; // twice the same
    if (i > 0 && i === this.n) { const g = Math.min(when - newest, 1200), V = this.ring[i - 1].V, moving = (A) => A[3] * A[3] + A[4] * A[4] + A[5] * A[5] > 1; if (moving(V) && moving(this.scratch)) { this.gap += (Math.max(GAP, Math.min(g, this.gone)) - this.gap) * 0.4; this.gone = g; } } // one that is lost is no wider gap yet
    if (this.n === KEEP) { if (i === 0) return true; this.ring.push(this.ring.shift()); i--; this.n--; } // the oldest makes room
    const s = this.ring.splice(this.n, 1)[0]; s.at = when; s.rate = D.getUint8(3) / 100 || 1; s.V.set(this.scratch); this.ring.splice(i, 0, s); this.n++;
    return true;
  }
  // ms since anything was heard of them.
  quiet(now) { return now - this.heard; }
  // Where they are at this moment: true if there is anything to show, and then it is in `out`. dt in ms.
  step(now, dt) {
    const O = this.out, x = O[0], y = O[1], z = O[2], were = this.last !== null; if (!this.n) return false;
    this.find(now, dt);
    this.cut = !were || Math.hypot(O[0] - x, O[1] - y, O[2] - z) > JUMP + dt / 1000 * 1.6 * Math.hypot(O[3], O[4], O[5]); return true; // set down somewhere else since last time?
  }
  find(now, dt) {
    const want = Math.min(LONG, Math.max(LEAST, this.shake + GAP + 25)) + this.gap - GAP, more = want - this.behind;
    this.behind += Math.min(dt * (more > 120 ? 0.25 : 0.06), Math.max(-dt * 0.04, more)); // stretched so gently that nobody sees it, and faster only for somebody who is getting far away
    let t = now - this.base - this.behind; const { ring, n } = this, first = ring[0].at;
    if (this.play !== null && t < this.play && this.play - t < 1000) t = this.play; // never backwards
    this.play = t;
    let i = n - 1; while (i > 0 && ring[i].at > t) i--;
    const a = ring[i], b = ring[Math.min(i + 1, n - 1)];
    if (t <= first || a === b) { this.on(a, Math.min(GUESS, Math.max(0, t - a.at)) / 1000); this.last = a; return; }
    const span = (b.at - a.at) / 1000, k = (t - a.at) / (b.at - a.at), A = a.V, B = b.V, O = this.out;
    if (Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) > JUMP + span * 1.6 * Math.max(Math.hypot(A[3], A[4], A[5]), Math.hypot(B[3], B[4], B[5]))) { this.last = a; this.on(a, 0); return; } // nobody glides to where they are put back on their feet
    this.last = a;
    // Between the two along the way that both speeds say, so that a jump is an arc and a turn is round.
    const k2 = k * k, k3 = k2 * k, h0 = 2 * k3 - 3 * k2 + 1, h1 = k3 - 2 * k2 + k, h2 = 3 * k2 - 2 * k3, h3 = k3 - k2, sa = span * a.rate, sb = span * b.rate;
    for (let j = 0; j < 3; j++) { O[j] = h0 * A[j] + h1 * sa * A[j + 3] + h2 * B[j] + h3 * sb * B[j + 3]; O[j + 3] = A[j + 3] + (B[j + 3] - A[j + 3]) * k; }
    let dotq = 0; for (let j = 6; j < 10; j++) dotq += A[j] * B[j]; const s = dotq < 0 ? -1 : 1;
    for (let j = 6; j < 10; j++) O[j] = A[j] * (1 - k) + B[j] * s * k; this.unit();
    // What they are doing changes when it did, not at the next state: how long they have been at it says when that was.
    const since = B[P.mode] !== A[P.mode] ? B[P.t] / b.rate * 1000 : Infinity, over = B[P.mode] !== A[P.mode] ? t >= b.at - since : false, S = over ? B : A;
    for (let j = 10; j < N; j++) { const f = FIELDS[j]; O[j] = f.snap && !(j === P.yay && A[j] >= 0 && B[j] > A[j]) ? S[j] : f.turn ? A[j] + wrap(B[j] - A[j]) * k : A[j] + (B[j] - A[j]) * k; }
    if (B[P.mode] !== A[P.mode]) { O[P.t] = over ? Math.max(0, (t - b.at + since) / 1000 * b.rate) : A[P.t] + (t - a.at) / 1000 * a.rate; for (let j = P['air.t']; j <= P['air.flipRate']; j++) O[j] = S[j]; } // no half a jump
  }
  // From one state alone, a bit further on.
  on(a, secs) {
    const O = this.out, V = a.V, s = secs * a.rate, flying = V[P.mode] === 2; O.set(V); this.ahead = secs;
    for (let j = 0; j < 3; j++) O[j] += V[j + 3] * s; if (flying) O[1] -= 0.5 * G * s * s; O[P.t] += s;
  }
  unit() { const O = this.out, l = Math.hypot(O[6], O[7], O[8], O[9]) || 1; for (let j = 6; j < 10; j++) O[j] /= l; }
  get mode() { return MODES[this.out[P.mode]]; }
  // Into a rider state, as the rest of the game knows them. world gives the ground under them.
  pour(R, world) {
    const O = this.out; for (let i = 0; i < N; i++) FIELDS[i].put(R, O[i]);
    R.speed = Math.hypot(R.vel[0], R.vel[1], R.vel[2]); R.d = -R.pos[2]; R.altitude = R.pos[1];
    if (world) { R.groundY = world.heightAt(R.pos[0], R.pos[2]); if (this.ahead > 0 && R.mode !== 'air' && R.mode !== 'grind') { const a = this.last.V; R.pos[1] = R.groundY + a[1] - world.heightAt(a[0], a[2]); } R.height = Math.max(0, R.pos[1] - R.groundY); }
    this.ahead = 0; return R;
  }
}
// ---- What people type and pick ----------------------------------------------------------------------------------------------------------
// A name: one line of plain text, at most NAME letters, and nothing in it that turns text round or hides. '' if nothing is left.
export const cleanName = (s) => (typeof s !== 'string' ? '' : [...s.slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu, ' ').replace(/\p{M}{3,}/gu, '').replace(/\s+/gu, ' ').trim()].slice(0, NAME).join('').trim());
// What somebody shows to get their own place back after a lost line. The browser makes it up before it says hello the first time: if the answer to that
// is lost, the second hello must not come from a stranger. Only the room and they know it.
export const newKey = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) => x.toString(16).padStart(8, '0')).join('');
export const cleanKey = (s) => (typeof s === 'string' && /^[0-9a-f-]{32,36}$/.test(s) ? s : '');
export const cleanCode = (s) => { const c = String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 4 && [...c].every((l) => LETTERS.includes(l)) ? c : ''; };
export const newCode = (random) => Array.from(random, (n) => LETTERS[n % LETTERS.length]).join('');
// Clothes are a number or a short word from the wardrobe; whatever it means is for the browsers to know.
export const cleanLook = (x) => (Number.isInteger(x) && x >= 0 && x < 1000 ? x : typeof x === 'string' && /^[\w.-]{1,48}$/.test(x) ? x : 0);
export const cleanGear = (x) => (x === 'ski' ? 'ski' : 'board');
const whole = (x, most) => Number.isFinite(x) && x >= 0 && x <= most;
// Where to ride: { level, seed, light }, or null.
export const cleanHill = (h) => (h && typeof h.level === 'string' && /^[a-z][a-z-]{1,23}$/.test(h.level) && Number.isInteger(h.seed) && whole(h.seed, 999999) && typeof h.light === 'string' && /^[a-z]{2,16}$/.test(h.light) ? { level: h.level, seed: h.seed, light: h.light } : null);
// How a run went: { score, time, marks }, or null.
export const cleanResult = (r) => (r && whole(r.score, 9999999) && whole(r.time, 36000) ? { score: Math.round(r.score), time: Math.round(r.time * 100) / 100, marks: whole(r.marks, 100) ? Math.round(r.marks) : null } : null);
// The fingerprint of a mountain: a few numbers, see printOf.
export const cleanPrint = (p) => (Array.isArray(p) && p.length > 2 && p.length <= 12 && p.every((x) => Number.isFinite(x) && Math.abs(x) < 1e12) ? p : null);

// ---- The fingerprint ----------------------------------------------------------------------------------------------------------------------
// Two versions of the game would each raise a mountain of their own from the same seed, and people would ride through trees. So everybody
// sends a few numbers that say what stands where: everything on the map the run lies in, which comes out the same on every graphics setting.
// Beyond it the forest goes by the graphics card's own mountain, and one tree more or less there is nobody's business.
const SPAN = 190;
export function printOf(world, level, light) {
  const { plan, trees, rocks, posts, kickers, rails } = world, out = [plan.seed, hash(level + ' ' + light), Math.round(plan.marks.finish * 10)];
  const add = (D, w, of) => { let n = 0, s = 0; for (let i = 0; i < D.length; i += w) if (Math.abs(D[i]) < SPAN) { n++; s += of(D, i); } out.push(n, Math.round(s * 10) / 10); };
  add(trees.data, 8, (D, i) => D[i] + D[i + 2] * 0.37 + D[i + 3]); add(rocks.data, 8, (D, i) => D[i] + D[i + 2] * 0.37 + D[i + 3]); add(posts, 4, (D, i) => D[i] + D[i + 2] * 0.37);
  let s = 0; for (const k of kickers) s += k.x + k.z; for (const r of rails) for (const v of r.pts) s += v; out.push(Math.round(s * 10) / 10);
  let y = 0; for (let d = 20; d < plan.marks.finish; d += 60) y += world.heightAt(world.lineX(d) + (d % 40) - 20, -d); out.push(Math.round(y * 10) / 10);
  return out;
}
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) % 1000003; return h; };
// Browsers do not agree on the last digit of a sine, and a sum of thousands shows it.
export const samePrint = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 0.6);
