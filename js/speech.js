// What a voice is made into on its way from one browser to another, and back: numbers only, no page, no sound card and no network in here, so it
// runs in Node, in the page and beside the sound card (mic.js) all the same.
//
//   Rate       from one number of samples a second to another, without a seam between two pieces
//   Gate       is somebody talking? For an open microphone, which should send words and not the fan of a laptop
//   Packer     four bits a sample (IMA ADPCM), 8 kB a second: every browser can do it, and what is lost of a voice nobody hears. open() undoes it
//   Talker     from what the microphone hears to the pieces that are sent, for as long as we are to be heard
//   Line       when each piece is to be played, so that it neither tears when the net stutters nor falls further and further behind
//   Even       everybody as loud as everybody else, however far from the microphone they sit
export const HERTZ = 16000;       // samples a second on the way: a voice up to 8 kHz, about what a good call has
export const PIECE = 1600;        // samples in one message: a tenth of a second, so somebody who talks sends as often as somebody who rides
const TAU = Math.PI * 2;

// ---- From one rate to another ---------------------------------------------------------------------------------------------------------------
// Each new sample is a weighted sum of the old ones round it (a windowed sinc). Going down, the weights also take out what the lower rate cannot
// hold: it would come back as whistling. The table has STEPS places between two old samples; that is as fine as anybody can hear.
const REACH = 16, STEPS = 128;
export class Rate {
  constructor(from, to) {
    this.step = from / to; const cut = Math.min(1, to / from) * 0.93, half = this.half = Math.ceil(REACH / Math.min(1, to / from)); // old samples to each side
    this.w = new Float32Array((2 * half + 1) * STEPS + 1);
    for (let i = 0; i < this.w.length; i++) { const x = i / STEPS - half, r = x / half, a = Math.PI * x * cut; this.w[i] = Math.abs(r) >= 1 ? 0 : (x === 0 ? 1 : Math.sin(a) / a) * cut * (0.42 + 0.5 * Math.cos(Math.PI * r) + 0.08 * Math.cos(2 * Math.PI * r)); }
    this.keep = new Float32Array(2 * half + 4096); this.clear();
  }
  // Forget what came before: the next piece is the start of something new.
  clear() { this.keep.fill(0); this.n = this.half; this.at = this.half; }
  // How many samples `more` would make, at `pace` times the usual speed.
  room(more, pace = 1) { return Math.ceil((more + this.n) / (this.step * pace)) + 2; }
  // Reads all of `x`, writes into `out` from the start, and says how much. What is still needed for the next piece stays.
  run(x, out, pace = 1) {
    const { half, w } = this, step = this.step * pace; let { keep } = this;
    if (this.n + x.length > keep.length) { const more = new Float32Array((this.n + x.length) * 2); more.set(keep.subarray(0, this.n)); this.keep = keep = more; }
    keep.set(x, this.n); this.n += x.length; let made = 0;
    for (; this.at + half < this.n; this.at += step) {
      const i = Math.floor(this.at), f = (1 - (this.at - i)) * STEPS, k = Math.floor(f), g = f - k; let s = 0; // the first weight is for the sample half - 1 before
      for (let j = i - half + 1, t = k; j <= i + half; j++, t += STEPS) s += keep[j] * (w[t] + (w[t + 1] - w[t]) * g);
      out[made++] = s;
    }
    const gone = Math.floor(this.at) - half; if (gone > 0) { keep.copyWithin(0, gone, this.n); this.n -= gone; this.at -= gone; }
    return made;
  }
}

// ---- Is somebody talking? ---------------------------------------------------------------------------------------------------------------------
// Looks at one block of samples after the other, 20 ms each. Between two words it is as quiet as the room is, so the quietest moment of the last few
// seconds is the noise that is always there: a fan that comes on is taken for a word at first, and four seconds later for what it is. Talking is what
// stands well above that, for two blocks in a row, so a key pressed on the keyboard does not open the line. `linger` keeps the ends of words and the
// breath between two.
export const BLOCK = 320;
const PARTS = 8, PART = 25;       // half seconds that are looked back on, and blocks in one
export class Gate {
  constructor({ least = 0.006, above = 3.2, linger = 0.35 } = {}) { Object.assign(this, { least, above, linger }); this.low = new Float32Array(PARTS).fill(0.002); this.part = Infinity; this.n = 0; this.level = 0; this.loud = 0; this.left = 0; }
  get open() { return this.left > 0; }
  get floor() { return Math.min(...this.low, this.part); }
  take(x) {
    let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; const v = this.level = Math.sqrt(s / x.length);
    const need = Math.max(this.least, this.floor * this.above) * (this.open ? 0.6 : 1); // once open it takes less to keep it so
    if (v > need) { if (++this.loud >= 2 || this.open) this.left = this.linger; } else { this.loud = 0; this.left = Math.max(0, this.left - x.length / HERTZ); }
    this.part = Math.min(this.part, v); if (++this.n % PART === 0) { this.low[this.n / PART % PARTS] = this.part; this.part = Infinity; }
    return this.open;
  }
}

// ---- Smaller ------------------------------------------------------------------------------------------------------------------------------------
// Each sample is said as a step from the one before, in one of sixteen sizes of a ruler that stretches and shrinks with the sound. Every piece
// begins with where the ruler stands, so each can be read by itself: whoever comes in late, or is left out for a while, hears the next one all right.
const RULER = Int16Array.from({ length: 89 }, (_, i) => [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767][i]);
const TURN = [-1, -1, -1, -1, 2, 4, 6, 8], LEAD = 3; // bytes before the samples: the first of them, and the place on the ruler
export const weigh = (n) => LEAD + Math.ceil(n / 2);  // bytes for n samples
const next = (was, at, code) => { const r = RULER[at]; let d = r >> 3; if (code & 1) d += r >> 2; if (code & 2) d += r >> 1; if (code & 4) d += r; return Math.max(-32768, Math.min(32767, code & 8 ? was - d : was + d)); };
export class Packer {
  constructor() { this.was = 0; this.at = 0; }
  // x: samples, -1..1. Writes weigh(x.length) bytes into `out` from `o` on.
  pack(x, out, o = 0) {
    let { was, at } = this; out[o] = was & 255; out[o + 1] = (was >> 8) & 255; out[o + 2] = at; o += LEAD; out.fill(0, o, o + Math.ceil(x.length / 2));
    for (let i = 0; i < x.length; i++) {
      const want = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))) || 0; let d = want - was, code = 0, r = RULER[at]; if (d < 0) { code = 8; d = -d; }
      if (d >= r) { code |= 4; d -= r; } r >>= 1; if (d >= r) { code |= 2; d -= r; } r >>= 1; if (d >= r) code |= 1;
      was = next(was, at, code); at = Math.max(0, Math.min(88, at + TURN[code & 7])); out[o + (i >> 1)] |= i & 1 ? code << 4 : code;
    }
    this.was = was; this.at = at; return weigh(x.length);
  }
}
// Back again: the bytes of one piece into samples, -1..1. Says how many. Whatever the bytes are, what comes out is a sound: loud at worst, never broken.
export function open(bytes, out) {
  let was = (bytes[0] | bytes[1] << 8) << 16 >> 16, at = Math.min(88, bytes[2]); const n = (bytes.length - LEAD) * 2;
  for (let i = 0; i < n; i++) { const code = i & 1 ? bytes[LEAD + (i >> 1)] >> 4 : bytes[LEAD + (i >> 1)] & 15; was = next(was, at, code); at = Math.max(0, Math.min(88, at + TURN[code & 7])); out[i] = was / 32768; }
  return Math.max(0, n);
}

// ---- What is sent --------------------------------------------------------------------------------------------------------------------------------------
// Blocks from the microphone in, pieces out, while somebody is to be heard. A finger is a little later on the key than the tongue, and a gate needs a
// moment to see that it is a word: so what was said just before goes along. And it goes on for a moment afterwards, for whoever lets go too soon.
const EARLY = 3, LATE = 7, SOFT = 80; // blocks before and after, and samples over which it comes in and goes out, so that nothing clicks
export class Talker {
  // send(sound, first): the bytes of one piece. Copy them if you keep them.
  constructor(send) { this.send = send; this.packer = new Packer(); this.bytes = new Uint8Array(weigh(PIECE)); this.piece = new Float32Array(PIECE); this.before = Array.from({ length: EARLY }, () => new Float32Array(BLOCK)); this.on = false; this.n = this.left = 0; this.first = true; }
  // want: are we to be heard?
  take(x, want) {
    if (want) { if (!this.on) { this.on = this.first = true; this.n = 0; for (const b of this.before) this.add(b); for (let i = 0; i < SOFT; i++) this.piece[i] *= i / SOFT; } this.left = LATE; }
    if (this.on) { this.add(x); if (!want && --this.left < 0) this.stop(); }
    const b = this.before.shift(); b.set(x); this.before.push(b);
  }
  add(x) { if (this.n === PIECE) this.go(); this.piece.set(x, this.n); this.n += x.length; } // the last block stays here until there is another one: it may be the end
  go() { const n = this.packer.pack(this.piece.subarray(0, this.n), this.bytes); this.send(this.bytes.subarray(0, n), this.first); this.first = false; this.n = 0; }
  // Whatever has not gone out yet never will, nor what was heard just before.
  forget() { this.on = false; this.n = 0; for (const b of this.before) b.fill(0); }
  // Not a word more: the switch has been turned, or the line is gone.
  stop() { if (!this.on) return; this.on = false; for (let i = 1; i <= Math.min(SOFT, this.n); i++) this.piece[this.n - i] *= i / SOFT; this.go(); }
}

// ---- When to play it ------------------------------------------------------------------------------------------------------------------------------
// Pieces leave every tenth of a second and arrive when they please. So the first of a sentence waits a little, `wait`, and the rest follow on without a
// gap for as long as nothing takes longer than that. When something does, the line has run dry: it starts again and waits longer from then on. When a
// lot comes at once after a hitch, what has piled up is played a little faster, which nobody notices; if it is too much, some of it is left out.
const LEAST = 0.06, MOST = 0.45, SPARE = 0.12, TOO_MUCH = 0.9, QUICK = 1.07, HUSH = 0.6;
export class Line {
  constructor() { this.end = -1; this.wait = 0.1; this.calm = 0; }
  // Something has come at `now`, in seconds: how fast to play it, or 0 if it is to be left out. How long that makes it is then for `at`.
  pace(now) { const left = this.end - now; return left > TOO_MUCH ? 0 : left > this.wait + SPARE ? QUICK : 1; }
  // When to play a piece of `secs`. first: it begins a sentence.
  at(now, secs, first = false) {
    const left = this.end - now; // seconds that are still waiting to be played
    if (left <= 0.004) { // nothing is playing: a new sentence, or one that has run dry in the middle
      if (this.end >= 0 && !first && left > -HUSH) { this.wait = Math.min(MOST, this.wait + Math.min(0.12, 0.04 - left)); this.calm = 0; }
      const at = now + this.wait; this.end = at + secs; return at;
    }
    if ((this.calm += secs) > 4) { this.calm = 0; this.wait = Math.max(LEAST, this.wait * 0.88); } // it has gone well for a while: a little sooner from the next sentence on
    const at = this.end; this.end += secs; return at;
  }
}

// ---- As loud as everybody else ------------------------------------------------------------------------------------------------------------------------
// One has a good microphone close by, the next a laptop at the other end of the table, and a third one shouts. Whoever listens should have nothing to do
// about it. So we follow how loud somebody's words are, their words only and not the breath between two, quickly at first and then slowly, and bring
// them to SPEECH. It is quicker to turn down than up, and what still sticks out is bent and not cut off: nobody can hurt anybody's ears.
const SPEECH = 0.115, WORD = 0.006, UP = 8, DOWN = 0.12, BEND = 0.6; // loudness wanted, the least that is a word, the most it is turned up and down, where bending begins
export class Even {
  constructor() { this.power = 0; this.words = 0; this.gain = 1.5; }
  // Changes `x` in place.
  run(x) {
    for (let i = 0; i < x.length; i += BLOCK) {
      const b = x.subarray(i, i + BLOCK), was = this.gain; let s = 0; for (let j = 0; j < b.length; j++) s += b[j] * b[j]; s /= b.length;
      if (s > WORD * WORD && s > this.power * 0.06) { this.words++; this.power += (s - this.power) * (s > this.power ? Math.max(0.05, 2 / (this.words + 1)) : Math.max(0.015, 1 / this.words)); }
      if (this.words) { const want = Math.max(DOWN, Math.min(UP, SPEECH / Math.sqrt(this.power))); this.gain += (want - was) * (want < was ? 0.7 : 0.08); }
      for (let j = 0; j < b.length; j++) { const y = b[j] * (was + (this.gain - was) * (j + 1) / b.length), a = Math.abs(y); b[j] = a <= BEND ? y : Math.sign(y) * (BEND + (1 - BEND) * Math.tanh((a - BEND) / (1 - BEND))); }
    }
    return x;
  }
}
export const tone = (n, hz, rate = HERTZ, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(TAU * hz * i / rate)); // for the tests, and for the check that the loudspeaker works
