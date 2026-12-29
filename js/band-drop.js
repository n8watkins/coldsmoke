// Rope Drop: the band. Drums off a worn record, a bass with no manners, a toy siren, and somebody who cannot keep his hands off the turntable.
// Three songs share it: song-patrol.js, song-shuffle.js and song-boilerplate.js.
import { rng, TAU } from './math.js';
import { string } from './strings.js';

// ---- The sampler ----------------------------------------------------------------------------------------------------------------------------------
// Each drum is worked out once, sample by sample, at 26 kHz and in eleven bits, the way an old sampler kept them, and whatever needs it plays it
// from there. That is where the crunch comes from: no filter puts it into a clean drum afterwards.
const RATE = 26000, kept = {};
const fall = (t, ms) => Math.exp(-1000 * t / ms);                                                     // what is left of a stroke after `t` seconds
const skin = (t, f, up, ms) => Math.sin(TAU * (f * t + up * ms / 1000 * (1 - fall(t, ms))));          // a drum head that starts `up` Hz too high
const hiss = (r, lo, hi) => {                                                                         // noise between two gentle slopes
  const down = 1 - Math.exp(-TAU * lo / RATE), up = 1 - Math.exp(-TAU * hi / RATE); let a = 0, b = 0;
  return () => { a += (r() * 2 - 1 - a) * up; b += (a - b) * down; return a - b; };
};
const tin = (r, ms) => { // six clashing squares and some sand, and only the top of it: two differences are a steep high-pass
  let a = 0, b = 0;
  return (t) => { let x = r() * 2.4 - 1.2; for (const k of [540, 725, 665, 893, 1054, 1162]) x += Math.sin(TAU * k * t) > 0 ? 0.3 : -0.3; const y = x - a, z = y - b; a = x; b = y; return 0.42 * z * fall(t, ms); };
};
const DRUMS = {
  kick:  [0.32, (r, n = hiss(r, 1500, 9000)) => (t) => 2.3 * skin(t, 55, 135, 26) * fall(t, 115) + 0.6 * skin(t, 168, 160, 12) * fall(t, 24) + 1.2 * n() * fall(t, 4)],
  snare: [0.26, (r, n = hiss(r, 800, 11000)) => (t) => 1.3 * skin(t, 204, 120, 10) * fall(t, 46) + 0.7 * skin(t, 352, 80, 9) * fall(t, 30) + n() * (2.8 * fall(t, 7) + 1.7 * fall(t, 62))],
  ghost: [0.12, (r, n = hiss(r, 700, 7000)) => (t) => 0.7 * skin(t, 196, 40, 9) * fall(t, 24) + 1.2 * n() * fall(t, 30)],
  hat:   [0.07, (r) => tin(r, 15)],
  open:  [0.3, (r) => tin(r, 130)],
};
const drum = (name) => (kept[name] ||= (() => {
  const [len, make] = DRUMS[name], voice = make(rng(name.length * 7 + name.charCodeAt(0))), n = Math.round(len * RATE), b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: RATE }), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.round(Math.tanh(voice(i / RATE) * Math.min(1, (n - i) / Math.min(600, n / 4))) * 1024) / 1024;
  return b;
})());
const strike = (p, name, v, to, rate = 1, when = 0) => { const s = p.ctx.createBufferSource(); s.buffer = drum(name); s.playbackRate.value = rate; s.connect(p.amp(v, to)); s.start(p.at + when); };

// One beat off the old record: what the drummer plays in it, the room he sits in and the dust on him, all through one loud channel that gasps after
// every hard stroke. It ends where the next one begins, so a bar can be put together from beats in any order. `part` has four beats of four sixteenths
// for each drum, one for every variant.
export const beats = (BPM, part, LAZY = 0, { tone = 1, room = 2.4 } = {}) => {
  let turn = 0; const STEP = 15 / BPM, len = 4 * STEP;
  return { len, ch: 2, variants: 4, make(p) {
    const i = turn++ % 4 * 4, gasp = p.amp([[0, 0.45], [0.05, 0.6], [len * 0.55, 1.15], [len - 0.006, 0.9], [len, 0]], p.hp(190, 0.6, p.lp(7000, 0.4)));
    const out = p.drive(1.9, gasp), wet = p.room(0.34, p.hp(240, 0.6, p.amp(room, out))), both = p.amp(1, out); both.connect(wet);
    for (const [name, line] of Object.entries(part)) for (let s = 0; s < 4; s++) if (+line[i + s]) strike(p, name, (line[i + s] / 9) ** 1.4, both, tone * p.r.range(0.985, 1.015), (s + (s % 2) * LAZY) * STEP);
    p.noise(0.5, p.bp(3200, 0.5, both), 'crackle', 0.5);
  } };
};

// ---- The turntable --------------------------------------------------------------------------------------------------------------------------------
// Half a second of a horn chord with a lot of breath in it, pressed onto a record, and a needle that goes where the hand goes. `at` is where on the
// record it is, in seconds, and `fade` how far the fader is open.
const pressed = () => (kept.record ||= (() => {
  const r = rng(12), n = hiss(r, 500, 5000), d = new Float32Array(RATE / 2);
  for (let i = 0; i < d.length; i++) { const t = i / RATE; let x = 0; for (const f of [196, 247, 294, 392]) x += 0.32 * (2 * (t * f % 1) - 1); d[i] = Math.tanh(x + 1.5 * n()); }
  return d;
})());
const hand = (p, len, at, fade, to) => {
  const d = pressed(), n = Math.round(len * RATE), b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: RATE }), o = b.getChannelData(0), s = p.ctx.createBufferSource(); let was = at(0);
  for (let i = 0; i < n; i++) {
    const t = i / RATE, u = at(t), x = ((u * RATE) % d.length + d.length) % d.length, k = x | 0;
    o[i] = (d[k] + (d[(k + 1) % d.length] - d[k]) * (x - k)) * fade(t) * Math.min(1, Math.abs(u - was) * RATE * 2.5); was = u; // a record that lies still says nothing
  }
  s.buffer = b; s.connect(to); s.start(p.at);
};
const push = (t, a, b, far) => far * (t < a ? 0 : t > b ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * (t - a) / (b - a))); // one movement of the hand

// ---- The bass line --------------------------------------------------------------------------------------------------------------------------------
// A bar of bass as text: R root, b the note right above it, 2, 3, 4, # the blue note, 5, 6, 7, 8 octave, 9 the third above it, 0 the fourth above it; - holds and . rests. `how` goes
// under it: x leans on a note, z zips down into it from two octaves up, / slides out of it into the next one. The third and the seventh are the chord's own. Returns
// [{ t, len, m, hard, slide, zip }] in seconds.
export const riff = (c, line, how, { STEP, SWING = 0 }) => {
  const major = c.pad.some((m) => (m - c.bass) % 12 === 4), at = (i) => i * STEP + (i % 2) * SWING, out = [];
  const way = { R: 0, b: 1, 2: 2, 3: major ? 4 : 3, 4: 5, '#': 6, 5: 7, 6: 9, 7: major ? 9 : 10, 8: 12, 9: major ? 16 : 15, 0: 17 };
  [...line].forEach((ch, i) => {
    if (ch in way) out.push({ i, n: 1, m: c.bass + way[ch], hard: how[i] === 'x' || how[i] === 'z', zip: how[i] === 'z' }); else if (ch === '-') out.at(-1).n++;
    if (ch !== '.' && how[i] === '/') out.at(-1).slide = true;
  });
  return out.map((e) => ({ ...e, t: at(e.i), len: at(e.i + e.n) - at(e.i) }));
};
// The pitch of a line for one oscillator, `up` semitones above it, and the way it is let through: open while a note lasts, a gap before the next unless it slides.
export const glide = (notes, hz, up = 0, over = 0.055) => notes.flatMap((e, k) => { const f = hz(e.m + up), was = notes[k - 1]; return was?.slide ? [[e.t, hz(was.m + up)], [e.t + over, f], [e.t + e.len - 0.001, f]] : e.zip ? [[e.t, f * 4], [e.t + 0.045, f], [e.t + e.len - 0.001, f]] : [[e.t, f], [e.t + e.len - 0.001, f]]; });
export const gate = (notes, v, tight = 0.86) => [[0, 0], ...notes.flatMap((e, k) => {
  const a = v * (e.hard ? 1 : 0.72), z = e.t + e.len, tied = notes[k - 1]?.slide, start = tied ? [[e.t + 0.004, a]] : [[e.t + 0.0005, 0.0001], [e.t + 0.004, a]];
  return e.slide ? [...start, [z - 0.001, a * 0.9]] : [...start, [e.t + e.len * tight, a * 0.8], [z - 0.0015, 0.0001]];
})];

// A filter that moves in steps of 3 ms: a third of the price, and nobody hears the steps.
export const steps = (filter) => { filter.frequency.automationRate = 'k-rate'; return filter; };

// The same desk with some faders moved, by so many dB: one band, but every song has its own idea of who stands in front.
export const faders = (desk, by) => ({ ...desk, ...Object.fromEntries(Object.entries(by).map(([k, dB]) => [k, [desk[k][0] + dB, ...desk[k].slice(1)]])) });

// ---- The band -------------------------------------------------------------------------------------------------------------------------------------
export default ({ hz, shot, pitched, NEED, NEVER }) => {
  // A toy siren. One of them stands on the left and slides up into its note, the other one stands on the right and slides down into it, and between the two of them they wail. See `wail`.
  const siren = (from) => pitched([60, 65, 70, 75, 80, 85, 90], 1.35, (p, f) => {
    const way = [[0, f * 2 ** (from / 12)], [0.085, f]], a = (v) => [[0, 0], [0.008, v], [0.2, v * 0.85], [1.3, v * 0.7], [1.35, 0]];
    const out = steps(p.lp([[0, f * 1.8], [0.1, Math.min(6500, f * 5)], [1.35, Math.min(4600, f * 3.2)]], 2.5, p.peak(1250, 0.8, 4, p.drive(1.4))));
    const all = [p.osc('square', way, a(0.24), out, -5), p.osc('sawtooth', way, a(0.18), out, 6), p.osc('sine', way, a(0.34), out)];
    const shake = p.amp(1, all[0].detune); for (const o of all.slice(1)) shake.connect(o.detune);
    p.osc('sine', 5.6, [[0, 0.0001], [0.24, 0.0001], [0.5, 26], [1.35, 34]], shake);
  });
  const RECIPES = {
    // ---- Drums ----
    kick: shot(0.36, (p) => { const out = p.lp(8500, 0.4, p.drive(1.5)); strike(p, 'kick', 1, out); strike(p, 'hat', 0.1, out); strike(p, 'kick', 1, p.room(0.2, p.hp(260, 0.6, p.amp(0.8, out)))); }),
    snare: { variants: 3, ...shot(0.32, (p) => {
      const out = p.amp([[0, 1], [0.25, 0.8], [0.315, 0]], p.lp(8500, 0.4, p.drive(1.6))), tune = p.r.range(0.985, 1.015);
      strike(p, 'snare', 0.9, out, tune); strike(p, 'hat', 0.16, out); strike(p, 'snare', 0.9, p.room(0.42, p.hp(320, 0.6, p.amp(2.2, out))), tune);
    }, 2) },
    ghost: { variants: 3, ...shot(0.17, (p) => { const out = p.lp(6500, 0.4, p.drive(1.3)), tune = p.r.range(0.96, 1.05); strike(p, 'ghost', 0.8, out, tune); strike(p, 'ghost', 0.5, p.room(0.2, p.amp(1.4, out)), tune); }) },
    hat: { variants: 3, ...shot(0.08, (p) => { strike(p, 'hat', 0.8, p.hp(3800, 0.6, p.lp(11000, 0.4)), p.r.range(0.94, 1.05)); }) },
    open: shot(0.28, (p) => { strike(p, 'open', 0.8, p.amp([[0, 1], [0.21, 0.6], [0.275, 0]], p.hp(3400, 0.6, p.lp(10500, 0.4)))); }),
    // The cymbal that never quite stops.
    ride: { variants: 2, ...shot(0.6, (p) => { for (const side of [-0.6, 0.6]) { const out = p.hp(2600, 0.5, p.lp(9000, 0.4, p.pan(side))); strike(p, 'open', 0.5, out, p.r.range(0.7, 0.8)); p.metal(p.r.range(410, 450), [[0, 0], [0.002, 0.7], [0.12, 0.25], [0.58, 0]], out); p.noise([[0, 0], [0.002, 0.6], [0.2, 0.2], [0.58, 0]], out, 'white', 0.54); } }, 2) },
    tamb: { variants: 2, ...shot(0.13, (p) => { const out = p.hp(4200, 0.6, p.lp(11500, 0.4)); for (const f of [5230, 6870, 8110]) p.noise([[0, 0], [0.004, 1.2], [0.03, 0.4], [0.12, 0]], p.bp(f * p.r.range(0.97, 1.03), 14, out), 'white', 0.54); p.noise([[0, 0], [0.006, 0.35], [0.05, 0]], out, 'white', 0.54); }) },
    // A knock on a hollow log, for tunes in the woods.
    tok: pitched([57, 63, 69, 75, 81, 87], 0.34, (p, f) => { const out = p.drive(1.3); p.osc('sine', [[0, f * 1.06], [0.012, f]], [[0, 0], [0.0015, 0.9], [0.05, 0.4], [0.33, 0]], out); p.osc('sine', f * 2.76, [[0, 0], [0.001, 0.4], [0.05, 0]], out); p.osc('triangle', f * 5.4, [[0, 0], [0.001, 0.2], [0.02, 0]], out); p.noise([[0, 0], [0.0008, 0.5], [0.008, 0]], p.bp(2400, 0.8, out)); }),

    // ---- The turntable ----
    wick: { variants: 2, ...shot(0.17, (p) => { const far = p.r.range(0.085, 0.11); hand(p, 0.17, (t) => 0.05 + push(t, 0, 0.07, far) - push(t, 0.08, 0.165, far * 0.9), (t) => (t > 0.055 && t < 0.085 ? 0 : 1), p.hp(320, 0.6)); }) },
    rub: { variants: 2, ...shot(0.24, (p) => { const far = p.r.range(0.07, 0.09); hand(p, 0.24, (t) => 0.1 + push(t, 0, 0.062, far) - push(t, 0.062, 0.12, far) + push(t, 0.12, 0.18, far) - push(t, 0.18, 0.238, far), () => 1, p.hp(320, 0.6)); }) },
    spin: shot(0.9, (p) => { hand(p, 0.9, (t) => 0.45 - 1.7 * (1 - fall(t, 330)), (t) => Math.min(1, t * 60) * (1 - t / 0.9) ** 0.7, p.hp(260, 0.6)); }),

    // ---- What is struck as a whole chord ----
    // Guitar through a small amplifier that has had enough. How long it lasts is up to whoever chops it.
    chop: { strum: true, len: 0.5, ch: 2, make(p, c) {
      const notes = [c.bass + (c.bass < 36 ? 24 : 12), ...c.pad.slice(-3)];
      for (const side of [-1, 1]) {
        const amp = p.drive(3.2, p.hp(210, 0.6, p.peak(950, 0.8, 4, p.peak(2300, 0.9, 4, p.lp(4600, 0.6, p.pan(side * 0.55))))));
        notes.forEach((m, i) => string(p, hz(m) * (1 + side * 0.0012), amp, { len: 0.5, v: 0.4, when: (side < 0 ? i : 3 - i) * 0.004 + (side < 0 ? 0 : 0.007), ring: 1.6, dull: 0.3, pick: 0.95, at: 0.12, rate: 24000 }));
      }
    } },
    // Drawbars, a key that clicks, and a rotor in the corner. What is pulled out sounds together, so it is one wave for each key and not six; only the third drawbar has a stroke of its own.
    organ: { strum: true, len: 1, ch: 2, make(p, c) {
      const drawn = p.ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 0.05, 0.13, 0.07, 0.09, 0, 0.05, 0, 0.04]), { disableNormalization: true });
      for (const side of [-1, 1]) {
        const g = p.amp(0.75, p.drive(1.8, p.lp(3800, 0.5, p.hp(150, 0.5, p.pan(side * 0.6))))); p.osc('sine', 6.4, 0.16 * side, g.gain);
        for (const m of c.pad.slice(-4)) {
          p.osc('sine', hz(m) / 2, [[0, 0], [0.003, 1], [0.12, 1], [0.95, 0.9], [0.99, 0]], g, side * 3).setPeriodicWave(drawn);
          p.osc('sine', hz(m) * 3, [[0, 0], [0.003, 0.07], [0.0615, 0.0275], [0.12, 0], [0.121, 0]], g, side * 3);
        }
        p.noise([[0, 0], [0.0008, 0.3], [0.006, 0]], p.bp(2600, 0.9, g));
      }
    } },
    // Three horns who have been told to keep it short.
    brass: { strum: true, len: 0.8, ch: 2, make(p, c) {
      for (const [k, side] of [[0, -0.6], [1, 0.05], [2, 0.6]]) {
        const m = c.pad.at(-1 - k), late = k * 0.006, out = p.lp([[0, 500], [0.03 + late, 5200], [0.16, 2600], [0.78, 1500]], 0.9, p.hp(190, 0.5, p.pan(side)));
        for (const d of [-8, 7]) p.osc('sawtooth', [[0, hz(m) * 0.96], [0.045, hz(m)], [0.55, hz(m)], [0.79, hz(m) * 0.93]], [[0, 0], [0.014 + late, 0.26], [0.12, 0.17], [0.6, 0.15], [0.79, 0]], out, d);
        p.osc('sawtooth', hz(m - 12) * 1.001, [[0, 0], [0.02, 0.12], [0.6, 0.08], [0.79, 0]], out);
      }
    } },

    // ---- What plays tunes ----
    wee: siren(-5), woo: siren(4),
    // One string, a lot of treble, and a spring behind it.
    twang: pitched([50, 56, 62, 68, 74, 80], 1.3, (p, f) => {
      const amp = p.drive(2, p.hp(130, 0.5, p.peak(1900, 0.8, 5, p.lp(5200, 0.5)))), shake = p.amp(0.85, amp); p.osc('sine', 6.1, [[0, 0.0001], [0.2, 0.12], [1.3, 0.16]], shake.gain);
      string(p, f, shake, { len: 1.3, v: 0.8, ring: 2.4, dull: 0.24, pick: 0.95, at: 0.09, cut: 1.3 }); string(p, f * 1.004, shake, { len: 1.28, v: 0.4, when: 0.013, ring: 2, dull: 0.4, pick: 0.8, at: 0.2, cut: 1.27 });
    }),
    // The same organ, one key at a time: the rotor throws it round the room. It comes nearer on one side while it goes away on the other, louder and a hair higher, then the other way round.
    drawbar: { ...pitched([55, 60, 65, 70, 75, 80, 85], 1.5, (p, f) => {
      const [near, far] = [-1, 1].map((side) => { const v = p.amp(0.8, p.pan(side * 0.7)), way = p.ctx.createDelay(0.01); way.delayTime.value = 0.0006; way.connect(v); p.osc('sine', 6.6, 0.26 * side, v.gain); p.osc('sine', 6.6, -0.0002 * side, way.delayTime); return way; }), rotor = p.hp(170, 0.5, near), g = p.drive(2.1, p.lp(5200, 0.5, rotor)); rotor.connect(far);
      for (const [k, v] of [[0.5, 0.16], [1, 0.3], [1.5, 0.14], [2, 0.14], [3, 0.06], [4, 0.07]]) p.osc('sine', [[0, f * k * 0.97], [0.03, f * k]], [[0, 0], [0.003, v], [1.44, v * 0.95], [1.49, 0]], g);
      p.osc('sine', f * 3, [[0, 0], [0.002, 0.3], [0.16, 0]], g); p.noise([[0, 0], [0.0008, 0.35], [0.006, 0]], p.bp(2800, 0.9, g));
    }), ch: 2 },
    horn: pitched([50, 56, 62, 68, 74, 80], 1.2, (p, f) => {
      const out = p.lp([[0, f * 1.4], [0.04, Math.min(6200, f * 7)], [0.2, Math.min(3800, f * 4.2)], [1.2, Math.min(3000, f * 3.2)]], 0.9, p.peak(1150, 0.9, 3, p.hp(180, 0.5))), way = [[0, f * 0.955], [0.05, f]];
      for (const [d, v] of [[-9, 0.3], [0, 0.22], [8, 0.3]]) p.osc('sawtooth', way, [[0, 0], [0.018, v], [0.14, v * 0.72], [1.1, v * 0.62], [1.19, 0]], out, d);
    }),
  };

  // A tune for the siren: whatever goes up is played by the one that slides up, whatever comes down by the other one.
  const wail = (score, o) => {
    let was = 0; const up = [], down = []; score.forEach((n, i) => { (n.note >= was ? up : down)[i] = n; was = n.note; });
    return [{ score: up, on: 'wee', vel: 0.8, ...o }, { score: down, on: 'woo', vel: 0.8, ...o }];
  };

  return {
    BAND: 'drop', RECIPES, wail, BASS: {}, COMPS: {}, BARE: true, LANES: ['tamb', 'wick', 'rub', 'spin'],
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, hat: 0.06, kick: 0.08, snare: 0.1, ghost: 0.25, open: 0.4, ride: 0.74, tamb: 0.62, wick: 0.3, rub: 0.3, spin: 0.15, more: 0.6 },
    HOW: { wee: { hold: 0.98, release: 0.035, pan: -0.45 }, woo: { hold: 0.98, release: 0.035, pan: 0.45 }, twang: { hold: 1.15, release: 0.05 }, drawbar: { hold: 0.94, release: 0.018 }, horn: { hold: 0.86, release: 0.035 } },
    FADER: { impact: -12, crash: -17 },
    DESK: {
      kick: [-11.5, 'drums', 0, 0], snare: [-10.5, 'drums', -19, 0], ghost: [-16, 'drums', 0, 0], hat: [-15, 'drums', 0, 0], open: [-15, 'drums', 0, 0], ride: [-16, 'drums', 0, 0], tamb: [-17, 'drums', 0, 0],
      wick: [-13, 'drums', -20, -20], rub: [-13, 'drums', -20, -20], spin: [-13, 'drums', -16, -16],
      chop: [-7, 'riff', -20, 0], organ: [-6, 'riff', -18, 0], brass: [-5, 'riff', -15, 0], tok: [-10, 'tape', -12, -12],
      wee: [-12, 'tape', -14, -12], woo: [-12, 'tape', -14, -12], twang: [-9, 'tape', -11, -12], drawbar: [-10, 'tape', -14, -16], horn: [-7.5, 'tape', -13, -15],
    },
  };
};
