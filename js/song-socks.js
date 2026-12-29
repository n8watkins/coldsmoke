// Socks on the Stove: morning, the kettle is on, and somebody has found the piano. Slow Thaw's band with a skip in its step. G major, 94, swung.
import thaw from './song-thaw.js';
import { brushes } from './brushes.js';

const TAU = Math.PI * 2, warm = (x) => Math.tanh(1.5 * x) / Math.tanh(1.5);
export default (words) => {
  const { note, hz, chord, tune, kit, list, NEVER, NODRUMS, pitched, strum, walk, pick } = words, band = thaw(words), drums = brushes(words);
  const CHORDS = {
    G:  chord('G1',  'B3 D4 E4 G4'),     // G6
    Gs: chord('G#1', 'B3 D4 F4 G#4', 'D2'), // G#dim7: everybody steps up by one, like water about to boil
    Am: chord('A1',  'C4 E4 G4 A4'),     // Am7
    D:  chord('D2',  'C4 E4 F#4 A4'),    // D9
    Bm: chord('B1',  'A3 D4 F#4 B4'),    // Bm7
    E7: chord('E1',  'B3 D4 E4 G#4'),    // E7
    C:  chord('C2',  'C4 E4 G4 A4'),     // C6
    Cm: chord('C2',  'C4 D#4 G4 A4'),    // Cm6, one cloud
    Em: chord('E1',  'B3 D4 E4 G4'),     // Em7
    B7: chord('B1',  'A3 D#4 F#4 B4'),   // B7
    Gh: chord('G1',  'D4 G4 A4 B4'),     // G(9), with the sun in
  };

  // The kettle. The same skip three times, and each time it jumps to a note half a step higher.
  const KETTLE = tune(`
    E5:2 D5:2 B4:2 D5:2 r:2 B4:2 G5:4 | F5:2 D5:2 B4:2 D5:2 r:2 B4:2 G#5:4 |
    E5:2 C5:2 A4:2 C5:2 r:2 E5:2 A5:4 | F#5:2 E5:2 C5:2 A4:2 D5:6 r:2      |
    D5:2 B4:2 F#4:2 B4:2 r:2 D5:2 B5:4 | G#5:2 E5:2 D5:2 B4:2 r:2 D5:2 E5:4 |
    C5:1 D5:1 E5:2 G5:4 E5:2 C5:2 A4:4 | r:2 A4:2 C5:2 E5:2 D5:6 r:2       `);
  // What comes out of the spout.
  const PEEP = tune('r:12 G5:4 | r:12 G#5:4 | r:12 A5:4 | r:16 | r:12 B5:4 | r:12 G#5:4 | r:16 | r:16');
  // Whistled with both hands in the washing-up.
  const STEAM = tune(`
    E5:4 G5:4 C6:6 B5:2 | A5:4 G5:4 D#5:8 | D5:4 G5:4 B5:6 A5:2 | G#5:12 r:4 |
    A5:4 C6:4 E6:6 D6:2 | C6:4 A5:4 F#5:8 | B5:4 A5:2 G5:2 E5:4 G5:4 | A5:12 r:4 `);
  // Hopping from one warm floorboard to the next.
  const BOARDS = tune(`
    G5:2 E5:2 r:2 B5:2 r:2 A5:2 E5:4   | G5:2 E5:2 r:2 C6:2 r:2 B5:2 G5:4   |
    E5:2 C5:2 r:2 A5:2 r:2 G5:2 E5:4   | F#5:2 D#5:2 r:2 B4:2 D#5:2 F#5:2 A5:4 |
    G5:2 E5:2 r:2 B5:2 r:2 A5:2 E5:4   | G5:2 E5:2 r:2 C6:2 r:2 B5:2 G5:4   |
    A5:2 C6:2 r:2 B5:2 r:2 A5:2 E5:4   | F#5:2 A5:2 r:2 E5:2 r:2 D5:6       `);
  // It boils over.
  const LID = tune(`
    E4:2 G4:2 A4:2 B4:2 r:2 B4:2 D5:4  | A4:2 G4:2 A4:2 B4:2 E4:8 |
    E4:2 G4:2 A4:2 C5:2 r:2 C5:2 E5:4  | D#5:2 B4:2 A4:2 F#4:2 B4:8 |
    E4:2 G4:2 A4:2 B4:2 r:2 B4:2 E5:4  | G5:2 E5:2 D5:2 E5:2 B4:8 |
    C5:2 E5:2 A5:2 G5:2 r:2 E5:2 C5:4  | D#5:2 F#5:2 A5:2 F#5:2 B4:8 `);
  // And the lid itself, which cannot keep still.
  const RATTLE = tune(`
    B5:1 A5:1 B5:2 G5:4 r:4 E5:2 F#5:2 | G5:1 F#5:1 G5:2 E5:4 r:4 B4:2 D5:2 | E5:1 D5:1 E5:2 G5:4 r:4 A5:2 G5:2 | F#5:1 E5:1 F#5:2 D#5:4 r:4 B4:4 |
    B5:1 A5:1 B5:2 G5:4 r:4 B5:2 C6:2  | D6:1 C6:1 D6:2 B5:4 r:4 G5:2 E5:2  | C6:1 B5:1 C6:2 A5:4 r:4 E5:2 A5:2 | B5:4 A5:4 F#5:4 D#5:4 `);
  const SPOON = tune(`
    r:4 G4:2 E4:4 G4:2 A4:4 | B4:6 A4:2 D4:8  | r:4 G4:2 E4:4 G4:2 C5:4      | B4:6 G#4:2 E4:8 |
    r:4 E4:2 C4:4 E4:2 G4:4 | F#4:6 A4:2 C5:8 | B4:4 G4:2 D4:4 E4:2 G4:4     | E4:4 D4:12      `);
  const YAWN = tune('r:4 G5:4 A5:8 | E5:4 D5:12 | r:4 G5:4 A5:4 C6:4 | A5:16');
  const SHELF = tune(`
    C5:2 A4:2 C5:2 E5:2 r:2 E5:2 A5:4 | D5:2 B4:2 D5:2 F#5:2 r:2 F#5:2 B5:4 | E5:2 C5:2 E5:2 G5:2 r:2 G5:2 C6:4 | F#5:2 D5:2 F#5:2 A5:2 r:2 A5:2 D6:4 `);
  // The kettle taken off the stove.
  const POUR = tune(`
    E5:4 D5:4 B4:8 | F5:4 D5:4 B4:8 | E5:4 C5:4 A4:8 | D5:12 r:4 | E5:4 G5:4 C6:8 | A5:4 G5:4 D#5:8 | D5:4 E5:4 G5:8 | F#5:6 E5:2 D5:8 `);

  const GROOVES = {
    skip: kit({
      kick: '7.......6....... | 7.......6.....3.', tap: '....7.......7... | ....7.......7.3.', swish: '6.......5....... | 6.......5.......', ping: '7...6.4.7...6.4. | 7...6.4.7...6.4.',
      hat:  '....6.......6... | ....6.......6...', ghost: '......2.......2. | ......2...2...2.', shaker: '4.2.4.2.4.2.4.2. | 4.2.4.2.4.2.4.2.',
    }),
    walk: kit({
      kick: '7...4...6...4... | 7...4...6...4.4.', tap: '....8.......8... | ..3.8.....3.8.3.', swish: '................ | ................', ping: '8...7.5.8...7.5. | 8...7.5.8...7.55',
      hat:  '....7.......7... | ....7.......7...', ghost: '......3.......3. | ......3...3..... ', shaker: '5.3.5.3.5.3.5.3. | 5.3.5.3.5.3.5.3.',
    }),
    hop: kit({
      kick: '7.....5...6..... | 7.....5...6...4.', rim: '..5...6...6.5... | ..5...6...6.5.4.', swish: '5.......5....... | 5.......5.......', ping: '................ | ................',
      hat:  '5.4.5.4.5.4.5.4. | 5.4.5.4.5.4.5.4.', tap: '................ | ..............4.', shaker: '3.2.3.2.3.2.3.2. | 3.2.3.2.3.2.3.2.',
    }),
    boil: kit({
      kick: '8...6...8...6... | 8...6...8...6.5.', tap: '....8.......8... | ....8.......8.4.', snare: '....5.......5... | ....5.......5...', ping: '7.4.7.4.7.4.7.4. | 7.4.7.4.7.4.7.4.',
      hat:  '....7.......7... | ....7.......7...', ghost: '..3...3...3...3. | ..3...3.3.3...3.', shaker: '5.3.5.3.5.3.5.3. | 5.3.5.3.5.3.5.3.',
    }),
    half: kit({ kick: '6.........4..... | 6...............', rim: '........5....... | ........5.....3.', swish: '6.......5....... | 6.......5.......', ping: '5.......4....... | 5.......4...4...' }),
    rest: kit({ kick: '6.......4....... | 6.......4.......', tap: '....4.......4... | ....4.......4...', swish: '5.......5....... | 5.......5.......', hat: '....4.......4... | ....4.......4...' }),
  };
  const FILLS = [
    kit({ kick: '7.......6.......', tap: '....7...444.6.6.', snare: '................', ping: '7...6.4.7.......' }), kit({ kick: '7.......8.......', tap: '....7.4.6.4.777.', snare: '..............6.', ping: '7...6.4.........' }),
    kit({ kick: '7...............', tap: '....7...........', rim: '........6.6.6...', snare: '................', ping: '7...6.4.........' }),
  ];

  const low = [note('E1'), note('D#3')];
  const PARTS = {
    lay:    { on: 'left', chord: true, vel: 0.85, tail: 0.3, release: 0.2, bars: strum('7---------------') },
    pah:    { on: 'left', chord: true, vel: 0.85, release: 0.04, bars: strum('....7-......6-3. | ....7-....5.6-..') },
    push:   { on: 'left', chord: true, vel: 0.85, release: 0.05, bars: strum('..6-..7---..5-.. | ..6-..7-..6---..') },
    tick:   { on: 'left', chord: true, vel: 0.6, release: 0.03, bars: strum('......6-......5- | ......6-..5-....') },
    stomp:  { on: 'left', chord: true, vel: 0.85, release: 0.04, bars: strum('..6.7-6...6.7-6.') },
    oom:    { on: 'doghouse', low, vel: 1, release: 0.06, loose: 0.006, bars: walk('R-----..5---..n- | R-----..5---R-n-') },
    stroll: { on: 'doghouse', low, vel: 0.95, release: 0.05, loose: 0.006, bars: walk('R---3---5---6-n- | R---5---8---5-n-') },
    boogie: { on: 'doghouse', low, vel: 0.95, release: 0.05, bars: walk('R---3---5---6-5- | 8---5---3---5-n-') },
    pluck:  { on: 'doghouse', low, vel: 0.95, release: 0.05, bars: walk('R-....5-..8-..n- | R-....5-..3-5-n-') },
    hush:   { on: 'doghouse', low, vel: 0.8, release: 0.12, bars: walk('R-------------..') },
    crumbs: { on: 'nylon', from: note('D5'), vel: 0.4, need: 0.42, sway: 0.5, bars: pick('..0...2...1..... | ..2...3...1...0.') },
  };
  const need = { ...NODRUMS, shaker: NEVER, swish: NEVER, ping: NEVER, tap: NEVER, crumbs: NEVER };
  const right = (score, o) => ({ score, on: 'right', vel: 0.85, ...o }), nylon = (score, o) => ({ score, on: 'nylon', vel: 0.8, ...o }), vibes = (score, o) => ({ score, on: 'vibes', vel: 0.6, ...o }), whistle = (score, o) => ({ score, on: 'whistle', vel: 0.6, ...o });
  const round = list('G Gs Am D Bm E7 Am D'), sweet = list('C Cm G E7 Am D G D');
  const SECTIONS = {
    title: { chords: round, groove: 'rest', parts: list('lay hush'), need: { ...need, swish: 0 }, takes: [[right(KETTLE, { vel: 0.75 })], [vibes(KETTLE, { vel: 0.7 })]], loud: 0.75, then: 'title' },
    intro: { chords: list('G Gs Am D'), groove: 'skip', parts: list('pah hush'), need: { ...need, swish: 0, hat: 0, tap: 0 }, takes: [[right(KETTLE, { to: 64, vel: 0.75 })]], lanes: { drum: [900, 1600, 3000, 6000, 12000], riff: [1200, 1700, 2400, 3600, 6000] }, then: 'build' },
    dropin: { chords: list('Am D'), groove: 'skip', parts: list('pah hush'), need: { ...need, swish: 0, hat: 0, tap: 0 }, takes: [[right(KETTLE, { from: 32, at: -32, to: 64, vel: 0.75 })]], lanes: { drum: [900, 3000, 9000], riff: [1600, 2600, 5000] }, then: 'build' },
    build: { chords: list('Am D'), groove: 'boil', parts: list('push hush'), need: { hat: 0, kick: 0, ghost: 0, shaker: 0, ping: 0, tap: NEVER, snare: NEVER, crumbs: NEVER }, takes: [[]], lanes: { drum: [2500, 7000, 18000], riff: [2000, 3600, 8000] }, gap: true, then: null },
    fall: { chords: round, groove: 'skip', parts: list('pah oom'), drop: true, takes: [[right(KETTLE)], [right(KETTLE), whistle(PEEP, { vel: 0.4 })], [vibes(KETTLE, { to: 64, vel: 0.8 }), right(KETTLE, { from: 64 }), nylon(KETTLE, { from: 64, vel: 0.5, need: 'more' })]] },
    sunrise: { chords: sweet, groove: 'walk', parts: list('push stroll crumbs'), drop: true, takes: [[whistle(STEAM)], [right(STEAM, { to: 64 }), whistle(STEAM, { from: 64 }), vibes(STEAM, { down: 12, vel: 0.5, need: 'more' })]] },
    glades: { chords: list('Em C Am B7 Em C Am D'), groove: 'hop', parts: list('pluck tick'), drop: true, takes: [[nylon(BOARDS)], [vibes(BOARDS, { to: 64, vel: 0.75 }), nylon(BOARDS, { from: 64 })], [right(BOARDS, { vel: 0.7 })]] },
    couloir: { chords: list('Em Em C B7 Em Em Am B7'), groove: 'boil', parts: list('stomp boogie'), drop: true, dark: true, takes: [[right(LID)], [vibes(RATTLE, { vel: 0.85 })], [nylon(LID, { to: 64, vel: 0.95 }), right(RATTLE, { from: 64, vel: 0.75 })]] },
    creek: { chords: list('C G Am E7 Am D G G'), groove: 'half', parts: list('lay oom crumbs'), drop: true, takes: [[right(SPOON, { vel: 0.95 })], [nylon(SPOON, { up: 12, to: 64 }), right(SPOON, { from: 64, vel: 0.95 })]] },
    open: { chords: list('C G Am D'), groove: 'half', parts: list('lay hush crumbs'), takes: [[whistle(YAWN, { vel: 0.5 })], [vibes(YAWN)], []] },
    climb: { chords: list('Am Bm C D'), groove: 'boil', parts: list('push boogie'), takes: [[right(SHELF), whistle(SHELF, { vel: 0.35 })]] },
    glory: { chords: round, groove: 'walk', parts: list('push stroll'), drop: true, need: { more: 0.2, ping: 0.2 }, takes: [[right(KETTLE), whistle(PEEP, { up: 12, vel: 0.28 }), vibes(KETTLE, { vel: 0.4, need: 'more' })]] },
    snowed: { chords: list('Am Cm'), parts: list('lay'), need, takes: [[]], loud: 0.9, lanes: { riff: [600, 900, 1300] }, then: 'snowed' },
    dig: { chords: list('Am D'), groove: 'skip', parts: list('lay hush'), need: { kick: 0, tap: 0, hat: 0, swish: 0, ghost: NEVER, crumbs: NEVER }, takes: [[]], lanes: { drum: [700, 2600, 14000], riff: [1200, 2400, 5000] }, gap: true, then: null },
    summit: { chords: list('Gh'), parts: list('lay hush'), need, takes: [[]], then: 'results' },
    results: { chords: list('G Gs Am D C Cm G D'), groove: 'rest', parts: list('lay hush'), need: { ...need, hat: 0, kick: 0, tap: 0, swish: 0 }, takes: [[vibes(POUR, { vel: 0.7 })], [whistle(POUR, { vel: 0.45 })]], then: 'results' },
  };

  return {
    ...band, BAND: 'thaw', BPM: 94, LAZY: 0.33, ROLL: 0.64, SHIFT: 5, HOME: 'G', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, LANES: ['shaker', 'swish', 'ping', 'tap'],
    NUDGE: kit({ kick: '7.......6.......', tap: '....7.....4.7.6.' }), RIPE: [2, 8],
    PLAYLIST: { ...band.PLAYLIST, Glades: ['glades', 'creek', 'fall', 'sunrise'], 'The creek': ['creek', 'open', 'glades'], 'Big timber': ['glades', 'creek', 'fall', 'sunrise'], 'Dark timber': ['glades', 'couloir', 'creek'], 'The roots': ['creek', 'open', 'glades'], Windfall: ['glades', 'fall', 'creek'], 'The pipe': ['glades', 'open', 'sunrise'], other: ['fall', 'sunrise', 'glades', 'creek', 'couloir', 'open'] },
    NEED: { ...band.NEED, swish: 0.05, tap: 0.12, ping: 0.4, hat: 0.1, ghost: 0.3, shaker: 0.7 },
    PUMP: 0.15, WOW: [0.0007, 0.5], DUST: 0, LATE: { tap: 0.008, rim: 0.008, snare: 0.008 }, GAIN: 1.1, ECHO: 4,
    HOW: { ...band.HOW, right: { hold: 1, release: 0.09 }, whistle: { hold: 0.92, release: 0.07, attack: 0.02 } },
    DESK: { ...band.DESK, rim: [-5, 'drums', -12, 0], snare: [-15, 'drums', -14, 0], tap: [-4, 'drums', -16, 0], swish: [-11, 'drums', -16, 0], ping: [-11, 'drums', -18, 0], hat: [-12, 'drums', 0, 0],
      doghouse: [-14.5, 'bass', 0, 0], left: [-6, 'riff', -16, 0], right: [-10, 'tape', -14, -22], whistle: [-13, 'tape', -8, -14], nylon: [-6, 'tape', -14, -16], vibes: [-7, 'tape', -10, -16] },
    RECIPES: {
      ...Object.fromEntries(list('vibes nylon kick snare hat shaker').map((k) => [k, band.RECIPES[k]])), ...drums,
      // The left hand and the right hand of the same old piano.
      left: { strum: true, len: 2.4, ch: 2, make(p, c) {
        const out = p.hp(110, 0.5, p.shaper(warm)); c.pad.forEach((m, i) => struck(p, hz(m), p.pan(-0.5 + i * 0.33, out), { len: 2.4, v: 0.5 - i * 0.04, when: i * 0.005, bright: 1500, most: 7, rate: p.ctx.sampleRate / 2 }));
        p.noise([[0, 0], [0.002, 0.25], [0.03, 0]], p.lp(900, 0.5, out), 'pink');
      } },
      right: pitched([57, 62, 67, 72, 77, 82, 87], 2, (p, f) => {
        const out = p.hp(130, 0.5, p.shaper(warm)); struck(p, f, out, { len: 2, bright: 3400 });
        p.noise([[0, 0], [0.001, 0.22], [0.018, 0]], p.bp(2300, 0.7, out)); p.osc('sine', 118, [[0, 0], [0.003, 0.16], [0.06, 0]], out); // felt and wood
      }),
      // Two lips and no teeth: next to no overtones, some air, and it comes into every note from below.
      whistle: pitched([70, 75, 80, 85, 90], 2.2, (p, f) => {
        const a = [[0, 0], [0.06, 0.8], [0.3, 1], [1.9, 0.75], [2.18, 0]], out = p.lp(5200, 0.4), o = p.osc('sine', [[0, f * 0.94], [0.09, f]], a, out);
        p.osc('sine', 5.6, [[0, 0.0001], [0.25, 0.0001], [0.7, f * 0.008], [2.18, f * 0.009]], o.frequency); p.osc('sine', f * 2, a.map(([t, x]) => [t, x * 0.05]), out);
        p.noise([[0, 0], [0.04, 1.2], [0.2, 0.5], [1.9, 0.4], [2.18, 0]], p.bp(f, 5, out), 'pink');
      }),
    },
  };
};

// One key of an upright that nobody has tuned since the hut was built: two strings a hair apart, one of which dies sooner. Worked out sample by
// sample, because a partial is then one number that goes round and round, and twenty of those cost less than twenty oscillators.
function struck(p, f, to, { len = 2, v = 1, when = 0, bright = 2400, most = 12, rate = p.ctx.sampleRate } = {}) {
  const s = p.ctx.createBufferSource(), work = () => {
    const n = Math.round(len * rate), buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate }), out = buf.getChannelData(0);
    for (const [cents, side, life] of [[-3, 1, 1.5], [3.5, 0.6, 3.5]]) for (let k = 1; k <= most; k++) {
      const g = f * 2 ** (cents / 1200) * k * Math.sqrt(1 + 0.0004 * k * k); if (g > 9000) break;
      const w = TAU * g / rate, a = side * k ** -0.75 * Math.abs(Math.sin(Math.PI * k / 8.3)) / (1 + (g / bright) ** 2), ring = life * 2.4 * Math.sqrt(262 / f) / (1 + 0.3 * (k - 1)), r = 10 ** (-3 / (ring * rate)), c = 2 * r * Math.cos(w), d = r * r;
      let y1 = -a * Math.sin(w) / r, y2 = -a * Math.sin(2 * w) / d; // so that it starts from nothing
      for (let i = 0; i < n; i++) { const y = c * y1 - d * y2; out[i] += y; y2 = y1; y1 = y; }
    }
    s.buffer = buf;
  };
  if (p.later) p.later.push(work); else work(); // see Bank.render in audio.js
  s.connect(p.amp([[0, 0], [when + 0.0001, 0], [when + 0.002, v], [when + len - 0.15, v], [when + len, 0]], to)); s.start(p.at + when);
  return s;
}
