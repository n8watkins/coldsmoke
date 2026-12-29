// The band of Cabin Fever: whatever hangs on the wall of a hut, and no drum kit. Two boots on the boards are the bass drum, a flat hand on the table is
// the snare, spoons are the hats and a washboard is the ride. Three songs share it, see the files that import it.
import { TAU } from './math.js';

// What a round trip along a string costs: `g` everywhere, for it to be gone after `ring` seconds, and more at the top, through a one-pole filter `a` that
// takes just as much at 4 kHz as `gloss` seconds ask for. `lap` is what is left of the way once that filter has had its share, in samples.
const round = (rate, f, ring, gloss) => {
  const w = TAU * 4000 / rate, w0 = TAU * f / rate, g = 10 ** (-3 / (f * ring)), z = Math.min(0.96, 10 ** (-3 / (f * gloss)) / g) ** 2, u = 1 - z * Math.cos(w), a = (u - Math.sqrt(u * u - (1 - z) ** 2)) / (1 - z);
  return { g, a, lap: rate / f - Math.atan2(a * Math.sin(w0), 1 - a * Math.cos(w0)) / w0 };
};
// A steel string, pulled into a corner by a pick and let go. The strings in strings.js begin as a burst of noise, no two alike; a tune wants every note as
// heavy as the next, and that takes the real shape. `ring` is how long it sounds, `gloss` how long its top does (at 4 kHz), `at` where along it the pick
// sits, `pick` how sharp that is, in Hz. There are two of them, because a string swings two ways at once: up and down, which the wood drinks up in no time
// and loudly (`snap`), and from side to side, which goes on ringing.
const wire = (p, f, len, { ring = 2, gloss = 0.4, at = 0.16, pick = 5000, snap = 1, grit = 0.06 }) => {
  const rate = p.ctx.sampleRate, n = Math.round(len * rate), buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate }), out = buf.getChannelData(0), blunt = Math.exp(-TAU * pick / rate);
  for (const [T, v, off] of [[ring, 1, 1], [ring * 0.18, snap, 1.0004]]) {
    const { g, a, lap } = round(rate, f * off, T, Math.min(gloss, T)), N = Math.floor(lap - 0.2), d = lap - N, c = (1 - d) / (1 + d);
    const line = new Float32Array(N); let s = 0, lo = 0, px = 0, py = 0;
    for (let i = 0; i < 2 * N; i++) { const x = i % N < at * N ? 1 - at : -at; s = x + (s - x) * blunt; line[i % N] = s; }
    for (let i = 0; i < N; i++) line[i] = (line[i] + (p.r() - 0.5) * grit) * v;
    for (let i = 0, k = 0; i < n; i++) { const x = line[k]; out[i] += x; py = c * (x - py) + px; px = x; lo = py + (lo - py) * a; line[k] = g * lo; if (++k === N) k = 0; }
  }
  return buf;
};
// A bowed string. The hair takes it along until it slips, two hundred times a second or more, and nobody has to draw a saw tooth: it comes out of the
// rubbing by itself, with the scratch at the start and the rosin in it. The string is two delay lines, from the bow to the bridge and from the bow to the
// finger; what the bow adds to them hangs on how fast it goes past the string at that instant. Before the note it was on its way back: a fiddler turns the
// bow round, and that is why a note speaks at once. `rock` is how far the finger rocks once a note has lasted.
const bowed = (p, f, len, { speed = 0.1, grip = 2, at = 0.12, gloss = 0.2, ring = 1.5, rosin = 0.05, rock = 0.006, swell = 0 } = {}) => {
  const rate = p.ctx.sampleRate, n = Math.round(len * rate), before = Math.round(0.1 * rate), buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate }), out = buf.getChannelData(0);
  const { g, a, lap } = round(rate, f, ring, gloss), M = 1024, L = M - 1, neck = new Float32Array(M), bridge = new Float32Array(M), step = TAU * 5.6 / rate;
  let lo = 0, hiss = 0;
  for (let i = 0; i < before + n; i++) {
    const t = (i - before) / rate, held = t < 0.24 ? 0 : t > 0.6 ? 1 : (t - 0.24) / 0.36, d = lap * (held ? 1 - rock * held * Math.sin(step * (i - before)) : 1);
    hiss += (p.r() * 2 - 1 - hiss) * 0.5;
    const v = speed * (t < 0 ? -1 : t < 0.004 ? t * 500 - 1 : 1 + swell * held) * (1 + rosin * hiss);
    let x = i - d * at, k = Math.floor(x), q = x - k; lo += ((bridge[k & L] * (1 - q) + bridge[(k + 1) & L] * q) - lo) * (1 - a);
    x = i - d * (1 - at); k = Math.floor(x); q = x - k; const fromNeck = -(neck[k & L] * (1 - q) + neck[(k + 1) & L] * q), fromBridge = -g * lo;
    const slip = v - fromNeck - fromBridge, w = (Math.abs(slip * grip + 0.001) + 0.75) ** 2, push = slip * Math.min(0.98, Math.max(0.01, 1 / (w * w)));
    neck[i & L] = fromBridge + push; bridge[i & L] = fromNeck + push; if (i >= before) out[i - before] = fromNeck + push;
  }
  return buf;
};
// Something worked out sample by sample, played into a node after `when` seconds, `v` loud. Working it out can wait, see Bank.render in audio.js.
const play = (p, work, to, v = 1, when = 0) => {
  const s = p.ctx.createBufferSource(), now = () => { s.buffer = work(); };
  if (p.later) p.later.push(now); else now();
  s.connect(p.amp(v, to)); s.start(p.at + when);
  return s;
};

export default ({ note, hz, chord, shot, loop, pitched, strike, list, NEED, NEVER }, uses) => {
  // A chord as the other stations write it, and as six fingers find it on a guitar.
  const grip = (bass, pad, strings, five) => ({ ...chord(bass, pad, five), strings: strings.split(' ').map(note) });
  const CHORDS = {
    A:  grip('A1', 'A3 C#4 E4 A4',  'A2 E3 A3 C#4 E4'),
    D:  grip('D2', 'A3 D4 F#4 A4',  'D3 A3 D4 F#4 A4'),
    G:  grip('G1', 'G3 B3 D4 G4',   'G2 B2 D3 G3 B3 G4'),
    E:  grip('E1', 'G#3 B3 E4 G#4', 'E2 B2 E3 G#3 B3 E4'),
    Em: grip('E1', 'G3 B3 E4 G4',   'E2 B2 E3 G3 B3 E4'),
    Bm: grip('B1', 'F#3 B3 D4 F#4', 'B2 F#3 B3 D4 F#4'),
    // The blue ones. E5 leaves open whether it is happy.
    E7: grip('E1', 'G#3 B3 D4 E4',  'E2 B2 D3 G#3 B3 E4'),
    A7: grip('A1', 'G3 A3 C#4 E4',  'A2 E3 G3 C#4 E4'),
    B7: grip('B1', 'A3 B3 D#4 F#4', 'B2 D#3 A3 B3 F#4'),
    E5: grip('E1', 'E3 B3 E4 B4',   'E2 B2 E3 B3 E4'),
    // And those for late in the evening. F/A is an F that stands on its third, and so on.
    F:   grip('F1', 'A3 C4 F4 A4',   'F2 C3 F3 A3 C4'),
    FA:  grip('A1', 'A3 C4 F4 A4',   'A2 C3 F3 A3 C4'),
    C:   grip('C2', 'G3 C4 E4 G4',   'C3 E3 G3 C4 E4'),
    CE:  grip('E1', 'G3 C4 E4 G4',   'E2 C3 G3 C4 E4', 'C2'),
    Dm:  grip('D2', 'A3 D4 F4 A4',   'D3 A3 D4 F4'),
    Gm:  grip('G1', 'G3 A#3 D4 G4',  'G2 D3 G3 A#3 D4'),
    Am:  grip('A1', 'G3 C4 E4 A4',   'A2 E3 A3 C4 E4'),
    'A#': grip('A#1', 'A#3 D4 F4 A#4', 'A#2 F3 A#3 D4 F4'),
    'A#F': grip('F1', 'A#3 D4 F4 A#4', 'F2 A#2 F3 A#3 D4', 'C2'),
  };

  // A song takes along only what it plays.
  const only = (all) => (uses ? Object.fromEntries(list(uses).map((k) => [k, all[k]])) : all);
  // A room is worked out for two ears, and so is everything that comes after it. A recording for one ear gets what the two would have added up to: the same
  // boards for half the price. (A convolver evens out how loud its room is, hence the root.)
  const boards = (p, seconds, to) => {
    if (p.ctx.destination.channelCount > 1) return p.room(seconds, to);
    const n = seconds * p.ctx.sampleRate | 0, b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: p.ctx.sampleRate }), d = b.getChannelData(0), v = p.ctx.createConvolver();
    for (let ear = 0; ear < 2; ear++) for (let i = 0; i < n; i++) d[i] += (p.r() - 0.5) * Math.exp(-6 * i / n);
    v.buffer = b; v.connect(p.amp(Math.SQRT1_2, to));
    return v;
  };
  // The hut itself: a small dry room, all boards.
  const hut = (p, wet, to = p.out) => { const g = p.amp(1, to); g.connect(boards(p, 0.13, p.amp(wet, to))); return g; };
  // Where a thing made of wood or skin sings along: [frequency, q, dB] each. `air` lifts what lies above a frequency: a soundboard is better at the top.
  const sings = (p, to, ...spots) => spots.reduce((node, [f, q, gain]) => p.peak(f, q, gain, node), to);
  const air = (p, f, gain, to) => p.filter('highshelf', f, 0, to, gain);
  // A guitar's box: the air in it, its top, its back, and the wire's own glint.
  const box = (p, to) => p.hp(75, 0.6, air(p, 1500, 8, air(p, 5000, 7, sings(p, p.lp(12000, 0.5, to), [102, 2.6, 4], [198, 3, 3], [390, 2, 1], [3600, 0.9, 3]))));
  // `warm` is p.drive on a grid as fine as `over` says. p.drive always takes the finest, against what folds down from above, and that grid is a quarter of the
  // price of a note; where a filter in front has left nothing up there, nothing folds. A finer grid also comes a few milliseconds later, so the two sides of one
  // guitar must share one, or they cancel each other out.
  const warm = (p, k, to, over = 'none') => p.shaper((x) => Math.tanh(x * k) / Math.tanh(k), to, 1, over);
  // Wood on wood and six strings at once make spikes that are all loudness on paper and none in the ear: `squash` bends them over.
  const squash = (p, to, hard = 0.25, over = '4x') => p.amp(hard, warm(p, 1.5, to, over));
  // A board that has been hit: [frequency, how hard, how long it rings] for each of its ways to swing.
  const knock = (p, to, tune, ...modes) => { for (const [f, a, d] of modes) p.osc('sine', f * tune, strike(a, d), to); };
  const SPOON = [[1850, 14, 0.8], [2900, 20, 1], [4400, 22, 0.8], [6900, 20, 0.45]];
  // One string, stopped by a hand if `cut` is given, or several, `gap` seconds from one to the next.
  const pull = (p, f, to, { len, v = 1, when = 0, cut, ...how }) => play(p, () => wire(p, f, len, how), cut ? p.amp([[0, 1], [when + cut * 0.6, 1], [when + cut, 0]], to) : to, v, when);
  const rake = (p, notes, to, { gap, ...how }) => notes.forEach((m, i) => pull(p, hz(m), to, { v: p.r.range(0.85, 1), when: i * gap, ...how }));

  return {
    BAND: 'cabin', CHORDS, BASS: {}, COMPS: {}, LANES: ['clap', 'stomp'],
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER },
    BARE: true, CALM: true,
    // Which pages belong where on the mountain. All three songs have the same ones.
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'creek'], 'Summit bowl': ['fall', 'sunrise', 'open'], 'The gully': ['glades', 'sunrise', 'creek', 'open'], 'Boulder field': ['couloir', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'sunrise'], 'The throat': ['couloir', 'fall'], Glades: ['glades', 'creek', 'fall', 'open'], 'The creek': ['creek', 'open', 'glades'], Deadfall: ['creek', 'couloir'],
      'Big timber': ['glades', 'creek', 'fall', 'open'], 'Dark timber': ['creek', 'glades', 'couloir'], 'Left and right': ['couloir', 'glades', 'fall'], Zigzag: ['couloir', 'fall', 'couloir'],
      'The roots': ['creek', 'open', 'glades'], 'Root canal': ['creek', 'couloir', 'creek'], Windfall: ['creek', 'fall', 'glades'], 'Close timber': ['couloir', 'creek', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall'], 'The squeeze': ['couloir', 'creek', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['sunrise', 'fall', 'open', 'glades'], 'Jib yard': ['glades', 'sunrise', 'couloir'], 'The pipe': ['sunrise', 'open', 'glades'], 'Kicker line': ['fall', 'sunrise', 'couloir'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['creek', 'fall', 'couloir', 'glades'], 'The bowl': ['open', 'sunrise', 'creek'], 'Rail garden': ['sunrise', 'glades', 'open'], 'Jump line': ['fall', 'couloir', 'creek', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'creek', 'open', 'glades', 'couloir'],
    },
    HOW: {
      fiddle: { hold: 0.97, release: 0.035 }, banjo: { hold: 1.6, release: 0.08 }, picked: { hold: 1.5, release: 0.09 },
      slide: { hold: 1, release: 0.05 }, harp: { hold: 0.94, release: 0.03 }, growl: { hold: 0.95, release: 0.03 }, thumb: { hold: 1.7, release: 0.12 }, squeeze: { hold: 0.96, release: 0.05 },
    },
    DESK: {
      kick: [-8, 'drums', 0, 0], ghost: [-15, 'drums', -18, 0], snare: [-10, 'drums', -14, 0], rim: [-11, 'drums', -14, 0], hat: [-9.5, 'drums', -22, 0], open: [-11, 'drums', -20, 0],
      ride: [-14, 'drums', -20, 0], clap: [-9, 'drums', -16, 0], crash: [-14, 'drums', -12, 0], impact: [-14, 'drums', -12, 0],
      strummed: [-12, 'riff', -20, 0], upstroke: [-13, 'riff', -20, 0], chuck: [-13, 'riff', -20, 0], picked: [-9, 'riff', -17, 0], banjo: [-6, 'riff', -17, 0],
      fiddle: [-8, 'riff', -13, 0], upright: [-11, 'riffBass', 0, 0], slide: [-8, 'riff', -13, 0], harp: [-8.5, 'riff', -13, 0], puffs: [-13, 'riff', -17, 0], growl: [-7.5, 'riff', -20, 0], thumb: [-9, 'riff', -16, 0], squeeze: [-8.5, 'riff', -13, 0], bellows: [-14, 'riff', -15, 0], dust: [-32, 'stage', 0, 0], stomp: [-9.5, 'drums', -14, 0, 75],
    },
    // A recording ends where nothing is left of it (70 dB under its loudest moment): silence costs as much as sound.
    RECIPES: only({
      // ---- Strings ----
      strummed: { strum: true, len: 1.9, ch: 2, make(p, c) {
        const out = hut(p, 0.16), both = p.amp(1, box(p, p.lp(4500, 0.5, squash(p, p.pan(-0.55, out))))); both.connect(box(p, p.hp(240, 0.5, squash(p, p.pan(0.45, out)))));
        rake(p, c.strings, both, { len: 1.9, gap: 0.006, ring: 3.2, gloss: 1.2, at: 0.14, pick: 12000, snap: 0.7 });
        p.noise([[0, 0], [0.004, 0.12], [0.03, 0.06], [0.06, 0]], p.bp(4200, 0.7, out));
      } },
      upstroke: { strum: true, len: 0.9, ch: 2, make(p, c) {
        const out = hut(p, 0.16), both = p.amp(1, box(p, p.lp(5500, 0.5, squash(p, p.pan(-0.4, out), 0.25, '2x')))); both.connect(box(p, p.hp(400, 0.5, squash(p, p.pan(0.5, out), 0.25, '2x'))));
        rake(p, c.strings.slice(-4).reverse(), both, { len: 0.9, gap: 0.004, ring: 2, gloss: 1, at: 0.12, pick: 12000, snap: 0.7 });
      } },
      // The hand is back on the strings before they know it.
      chuck: { strum: true, len: 0.2, ch: 2, make(p, c) {
        const out = hut(p, 0.2), both = p.amp(1, box(p, squash(p, p.pan(-0.5, out), 0.8))); both.connect(box(p, p.hp(500, 0.5, squash(p, p.pan(0.5, out), 0.8))));
        rake(p, c.strings.slice(-5), both, { len: 0.3, gap: 0.003, ring: 0.8, gloss: 0.4, at: 0.12, pick: 12000, cut: 0.13 });
        p.noise([[0, 0], [0.002, 0.25], [0.02, 0.1], [0.05, 0]], p.bp(3600, 0.6, out));
      } },
      picked: pitched([40, 45, 50, 55, 60, 65, 70, 75, 80], 1.65, (p, f) => { pull(p, f, box(p, warm(p, 1.8, hut(p, 0.1), '2x')), { len: 1.8, ring: 2.6, gloss: 0.5, at: 0.18, pick: 5200, snap: 0.8, v: 0.8, cut: 1.8 }); }),
      // The same guitar without a pick: a thumb and three fingers, further from the bridge, round and in no hurry to stop.
      thumb: pitched([40, 45, 50, 55, 60, 65, 70, 75], 1.9, (p, f) => {
        pull(p, f, box(p, p.lp(7000, 0.5, squash(p, hut(p, 0.12), 0.9, '2x'))), { len: 2, ring: 3.4, gloss: 0.5, at: 0.23, pick: 2600, snap: 0.55, grit: 0.03, cut: 2 });
        p.noise([[0, 0], [0.002, 0.05], [0.014, 0]], p.bp(900, 0.8)); // skin on wire
      }),
      // A string over a drum skin, struck right next to the bridge: all knuckle, and gone at once.
      banjo: pitched([50, 55, 60, 65, 70, 75, 80, 85], 0.92, (p, f) => {
        const skin = p.hp(210, 0.7, air(p, 1100, 10, sings(p, p.lp(8500, 0.6, p.drive(1.7, hut(p, 0.1))), [430, 2.5, 3], [820, 2.2, 5], [1650, 2, 4], [2900, 2, 4])));
        pull(p, f, skin, { len: 1.1, ring: 1.2, gloss: 0.34, at: 0.07, pick: 9000, snap: 1.3, grit: 0.1, cut: 1.1, v: 0.6 });
        p.noise([[0, 0], [0.0008, 0.3], [0.03, 0]], p.bp(520, 1.5)); // the skin itself
      }),
      // Horsehair and rosin. Only when a note is held does the finger begin to rock. The low strings are pushed harder, or they would drown next to the high ones.
      fiddle: pitched([55, 60, 65, 70, 75, 80, 85], 2.2, (p, f) => {
        const top = p.hp(190, 0.6, p.amp(Math.max(0.3, 3.4 - f / 350), warm(p, 1.5, p.lp(8000, 0.5, hut(p, 0.14)), '2x'))), body = air(p, 1300, 8, sings(p, top, [285, 5, 4], [470, 7, 2], [560, 9, 2], [1080, 5, 3], [1700, 7, 3], [2550, 2.5, 5], [3300, 4, 4]));
        const bow = p.amp([[0, 0], [0.005, 0.5], [0.1, 0.44], [2.1, 0.44], [2.19, 0]], body); bow.connect(boards(p, 0.055, p.amp(0.7, body)));
        play(p, () => bowed(p, f, 2.2, { swell: 0.12 }), bow);
      }),
      // The neck of a bottle on the string, in place of a finger: every note is slid into from a tone below, and rocks. The box has a tin plate in it.
      slide: pitched([50, 55, 60, 65, 70, 75, 80], 2.2, (p, f) => {
        const tin = p.hp(160, 0.6, air(p, 1700, 9, sings(p, p.lp(9000, 0.5, squash(p, hut(p, 0.14), 2.6, '2x')), [240, 2, 3], [510, 2.5, 5], [930, 3, 5], [1750, 3, 4], [2900, 2, 5])));
        const s = pull(p, f, tin, { len: 2.4, ring: 3.6, gloss: 0.9, at: 0.12, pick: 7000, snap: 0.6, cut: 2.4, v: 0.55 });
        p.curve(s.playbackRate, [[0, 0.915], [0.02, 0.922], [0.085, 1]]);
        p.osc('sine', 5.3, [[0, 0.0001], [0.2, 0.0001], [0.45, 0.013], [2.4, 0.016]], s.playbackRate);
        p.noise([[0, 0], [0.01, 0.1], [0.07, 0.05], [0.11, 0]], p.bp([[0, 1900], [0.085, 3200]], 2, tin)); // glass on wound wire
      }),
      // A mouth organ in two cupped hands: they open, that is the wah, and flutter once a note lasts. The reed gives in to the breath and comes up to pitch late.
      harp: pitched([60, 65, 70, 75, 80, 85], 2.3, (p, f) => {
        const top = p.hp(230, 0.6, warm(p, 1.6, hut(p, 0.14), '2x')), hands = p.lp([[0, 700], [0.09, 5600], [0.5, 4600], [2.2, 3600]], 0.9, air(p, 2200, 5, sings(p, top, [760, 2, 3], [1350, 1.8, 7], [2900, 1.8, 7])));
        const breath = p.amp([[0, 0], [0.018, 0.5], [0.09, 0.4], [2.1, 0.38], [2.28, 0]], hands), bend = [[0, f * 0.955], [0.035, f * 0.965], [0.11, f], [2.28, f]];
        p.osc('sine', 5.5, [[0, 0.0001], [0.28, 0.0001], [0.6, 0.09], [2.28, 0.1]], breath.gain);
        p.osc('sawtooth', bend, [[0, 0.55], [2.28, 0.55]], breath); p.osc('square', bend, [[0, 0.3], [2.28, 0.3]], breath, 4);
        p.noise([[0, 0], [0.02, 0.12], [0.1, 0.05], [2.1, 0.04], [2.28, 0]], p.bp(2400, 0.8, top), 'pink');
      }),
      // The same thing breathed in and out through four holes at a time. Anybody who does that is a steam engine after two bars.
      puffs: { strum: true, len: 0.42, ch: 1, make(p, c) {
        const top = p.hp(260, 0.6, p.drive(1.6, hut(p, 0.16))), hands = p.lp([[0, 800], [0.05, 4600], [0.4, 1500]], 0.9, sings(p, top, [760, 2, 3], [1350, 1.8, 6], [2900, 1.8, 6]));
        const breath = p.amp([[0, 0], [0.014, 0.3], [0.09, 0.22], [0.34, 0.18], [0.41, 0]], hands);
        c.pad.forEach((m, i) => { const f = hz(m + 12); p.osc('sawtooth', [[0, f * 0.97], [0.06, f], [0.41, f]], [[0, 0.5], [0.41, 0.5]], breath, i % 2 ? 5 : -4); });
        p.noise([[0, 0], [0.012, 0.35], [0.07, 0.12], [0.4, 0]], p.bp(2600, 0.7, top), 'pink');
      } },
      // A squeezebox. Two reeds to every note, a strong one and a weak one that is a few beats a second off, so that the note swims once it lasts, and a third an octave below.
      // The bellows need a moment before the reeds speak.
      squeeze: pitched([53, 58, 63, 68, 73, 78, 83], 2.4, (p, f) => {
        const wood = p.hp(190, 0.6, sings(p, p.lp(4200, 0.5, squash(p, hut(p, 0.16), 2.4, 'none')), [560, 1.4, 4], [1350, 1.8, 5], [2600, 2, 4])), air = p.amp([[0, 0], [0.012, 0.08], [0.045, 0.38], [0.25, 0.31], [1.2, 0.31], [2.2, 0.27], [2.38, 0]], wood);
        for (const [hertz, a, first] of [[-0.6, 0.55, 0.55], [2.4 + f / 400, 0.22, 0.04]]) p.osc('sawtooth', f + hertz, [[0, first], [0.35, a], [2.38, a]], air);
        p.osc('square', f / 2, [[0, 0.16], [2.38, 0.16]], air, 2);
        p.noise([[0, 0], [0.02, 0.06], [0.08, 0.02], [2.3, 0.015], [2.38, 0]], p.bp(1800, 0.6, wood), 'pink');
      }),
      // Its other side, a whole chord under every finger. In and out, half a bar each.
      bellows: { strum: true, len: 1.7, ch: 1, make(p, c) {
        const wood = p.hp(130, 0.6, sings(p, p.lp(2600, 0.5, squash(p, hut(p, 0.18), 3, 'none')), [430, 1.4, 4], [1100, 1.6, 4])), air = p.amp([[0, 0], [0.015, 0.05], [0.07, 0.21], [0.4, 0.17], [1.1, 0.17], [1.6, 0.13], [1.69, 0]], wood);
        for (const m of c.pad.slice(0, 3)) for (const [hertz, a, first] of [[-0.4, 0.42, 0.42], [p.r.range(2, 3), 0.17, 0.04]]) p.osc('sawtooth', hz(m) + hertz, [[0, first], [0.35, a], [1.69, a]], air);
        p.noise([[0, 0], [0.03, 0.05], [0.12, 0.015], [1.6, 0.012], [1.69, 0]], p.bp(1300, 0.6, wood), 'pink');
      } },
      // The lowest strings under the heel of a hand, through the valve radio, which was never meant for it.
      growl: pitched([38, 43, 48, 53, 58], 0.62, (p, f) => {
        const radio = p.hp(80, 0.6, p.lp(3800, 0.6, sings(p, p.drive(3.2, hut(p, 0.1)), [420, 1.4, 3], [1200, 1.2, 5], [2500, 1.5, 4])));
        pull(p, f, radio, { len: 0.7, ring: 0.9, gloss: 0.16, at: 0.1, pick: 5000, snap: 0.8, cut: 0.7, v: 0.6 });
      }),
      upright: pitched([28, 33, 38, 43, 48], 1.4, (p, f) => {
        const out = p.lp([[0, 2600], [0.08, 1100], [1.3, 600]], 0.5, sings(p, warm(p, 1.8), [110, 2, 3], [230, 2, 4], [700, 1.2, 4]));
        pull(p, f, out, { len: 1.4, ring: 1.7, gloss: 0.12, at: 0.24, pick: 2200, snap: 0.9, grit: 0.02, cut: 1.4 });
        p.osc('sine', f, [[0, 0], [0.012, 0.15], [0.5, 0.1], [1.38, 0]], out);
        p.noise([[0, 0], [0.002, 0.35], [0.02, 0]], p.bp(700, 0.8, out)); // a finger as thick as a thumb
      }),

      // ---- Boots, hands and kitchen ----
      // The fire: it breathes, and now and then a log says something.
      dust: loop(6, (p) => {
        const breath = p.amp(0.5, p.lp(420, 0.5)); p.flutter(breath.gain, 0.4, 0.8); p.noise(0.3, breath, 'pink');
        p.noise(1.3, p.bp(1500, 0.7, p.hp(500, 0.5)), 'crackle', 0.22); p.noise(0.7, p.bp(3600, 0.8), 'crackle', 0.37);
      }),
      kick: { variants: 3, ...shot(0.32, (p) => {
        const bus = p.drive(1.8, hut(p, 0.12)), f = p.r.range(0.96, 1.05);
        p.osc('sine', [[0, 170 * f], [0.018, 92 * f], [0.08, 64 * f], [0.32, 52 * f]], [[0, 0], [0.002, 0.7], [0.06, 0.5], [0.3, 0]], bus);
        knock(p, bus, f, [121, 0.3, 0.17], [189, 0.4, 0.15], [283, 0.36, 0.13], [437, 0.26, 0.1], [771, 0.16, 0.06]);
        p.noise([[0, 0], [0.0008, 0.9], [0.012, 0]], p.bp(1700, 0.8, bus)); // the heel
      }) },
      // The whole hut at once: five pairs of boots, nearly together. It is all boards and heels, the thump itself is left to the kick, which goes with it.
      stomp: { variants: 3, ...shot(0.34, (p) => {
        const bus = p.drive(1.6, hut(p, 0.22)); let t = 0;
        for (let i = 0; i < 5; i++) {
          p.at = t; t += p.r.range(0.002, 0.007); const f = p.r.range(0.88, 1.1), side = p.pan([0, -0.7, 0.7, -0.35, 0.4][i], bus);
          p.osc('sine', [[0, 150 * f], [0.02, 84 * f], [0.09, 58 * f], [0.4, 46 * f]], [[0, 0], [0.002, 0.12], [0.1, 0.07], [0.3, 0]], bus);
          knock(p, side, f, [109, 0.12, 0.24], [173, 0.2, 0.22], [262, 0.2, 0.18], [410, 0.16, 0.14], [705, 0.1, 0.08]);
          p.noise([[0, 0], [0.0008, 0.5], [0.014, 0]], p.bp(1500 * f, 0.8, side));
        }
        p.at = 0;
      }, 2) },
      ghost: { variants: 2, ...shot(0.1, (p) => {
        const out = hut(p, 0.15), f = p.r.range(0.94, 1.08);
        p.body([[168, 7, 1], [270, 9, 0.9], [520, 10, 0.8], [980, 9, 0.6]], out, (b) => p.noise([[0, 0], [0.001, 3], [0.01, 0.5], [0.025, 0]], b), f);
        p.noise([[0, 0], [0.0008, 0.4], [0.008, 0]], p.bp(2100, 0.8, out));
      }) },
      snare: { variants: 2, ...shot(0.12, (p) => {
        const out = p.drive(1.5, hut(p, 0.25)), f = p.r.range(0.96, 1.04);
        p.osc('sine', [[0, 260 * f], [0.012, 185 * f], [0.12, 170 * f]], [[0, 0], [0.001, 0.4], [0.08, 0]], out);
        p.body([[330, 7, 2.5], [610, 8, 2.5], [1150, 6, 2]], out, (b) => p.noise([[0, 0], [0.001, 2.5], [0.012, 0.6], [0.05, 0]], b), f);
        p.noise([[0, 0], [0.0008, 1], [0.012, 0.35], [0.06, 0]], p.bp(2500, 0.5, out));
      }) },
      rim: { variants: 2, ...shot(0.09, (p) => {
        p.body([[540, 14, 1], [910, 16, 0.8], [1480, 14, 0.4]], hut(p, 0.2), (b) => p.noise([[0, 0], [0.0006, 3], [0.006, 0]], b), p.r.range(0.95, 1.06));
      }) },
      // Two spoons on a knee. They meet twice, which is why it is a clack and not a tick.
      hat: { variants: 4, ...shot(0.09, (p) => {
        const out = squash(p, hut(p, 0.12), 14), f = p.r.range(0.95, 1.06);
        for (const [t, v] of [[0, 1], [p.r.range(0.006, 0.011), 0.6]]) { p.at = t; p.body(SPOON, out, (b) => p.noise([[0, 0], [0.0004, 3 * v], [0.003, 0]], b), f); }
        p.at = 0; p.noise([[0, 0], [0.001, 0.5], [0.025, 0]], p.bp(480, 1.2, out));
      }) },
      // ... and down along the fingers.
      open: shot(0.23, (p) => {
        const out = squash(p, hut(p, 0.14), 14);
        for (let i = 0; i < 5; i++) { p.at = i * 0.034; p.body(SPOON, out, (b) => p.noise([[0, 0], [0.0004, 1.4 + 0.4 * i], [0.003, 0]], b), 0.92 + 0.04 * i); }
        p.at = 0;
      }),
      // Thimbles over a washboard: one ridge after the other.
      ride: { variants: 3, ...shot(0.13, (p) => {
        const out = p.hp(900, 0.5, squash(p, hut(p, 0.12), 6)), n = 9;
        for (let i = 0; i < n; i++) { p.at = i * 0.0085 * p.r.range(0.9, 1.1); const v = Math.sin((i + 0.6) / n * 2.8); p.body([[1900, 8, 0.6], [3300, 9, 0.7], [5200, 8, 0.5]], out, (b) => p.noise([[0, 0], [0.0004, 1.8 * v], [0.005, 0]], b), p.r.range(0.97, 1.03)); }
        p.at = 0;
      }) },
      // Six hands that are nearly together.
      clap: { variants: 3, ...shot(0.15, (p) => {
        const out = p.hp(500, 0.5, squash(p, hut(p, 0.3), 4));
        for (let i = 0; i < 6; i++) { p.at = i * 0.0036 + p.r.range(0, 0.003); const g = p.pan([-0.2, 0.7, -0.8, 0.3, -0.5, 0.9][i], out), f = p.r.range(950, 1700); p.noise([[0, 0], [0.0006, 1.2], [0.008, 0.5], [0.045, 0]], p.bp(f, 1.4, g)); p.noise([[0, 0], [0.0005, 0.4], [0.01, 0]], p.bp(f * 2.3, 1.2, g)); }
        p.at = 0;
      }, 2) },
      // The lid of the big pot.
      crash: shot(1.3, (p) => {
        const out = hut(p, 0.2);
        for (const [i, [f, a, d]] of [[587, 0.35, 1.2], [941, 0.4, 1], [1523, 0.4, 0.8], [2210, 0.35, 0.6], [3120, 0.3, 0.45], [4470, 0.25, 0.3], [6280, 0.18, 0.2]].entries()) p.osc('sine', f, [[0, 0], [0.001, a], [d, 0]], p.pan(i % 2 ? 0.4 : -0.4, out), i);
        p.noise([[0, 0], [0.001, 1], [0.02, 0.25], [0.12, 0]], p.hp(2500, 0.5, out));
      }, 2),
      // Both boots at once, the floor gives, and every cup on the shelf says so.
      impact: shot(0.8, (p) => {
        const bus = p.drive(1.6, hut(p, 0.2));
        for (const t of [0, 0.028]) { p.at = t; p.osc('sine', [[0, 140], [0.03, 72], [0.5, 40]], [[0, 0], [0.003, 0.7], [0.14, 0.5], [0.7, 0]], bus); knock(p, bus, 1, [97, 0.3, 0.4], [151, 0.3, 0.3], [233, 0.3, 0.24], [391, 0.24, 0.18], [688, 0.14, 0.1]); p.noise([[0, 0], [0.001, 0.8], [0.02, 0.2], [0.06, 0]], p.bp(1500, 0.6, bus)); }
        for (let i = 0; i < 14; i++) { p.at = 0.05 + 0.5 * p.r() ** 1.6; const f = p.r.range(1800, 4600); p.osc('sine', f, strike(0.03 + 0.09 * p.r(), 0.16), p.pan(p.r.range(-0.8, 0.8), bus)); }
        p.at = 0;
      }, 2),
    }),
  };
};
