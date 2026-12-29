// Ten Below Midnight: the last one up, one lamp, and a horn with a cup over its bell. Slow Thaw's band, very late. A minor, 70.
import thaw from './song-thaw.js';
import { brushes } from './brushes.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, pitched, strum, walk, pick } = words, band = thaw(words), drums = brushes(words);
  const CHORDS = {
    Am: chord('A1',  'G3 B3 C4 E4'),     // Am9
    Fs: chord('F#1', 'F#3 A3 C4 E4', 'C2'), // F#m7b5: only one finger moves, and the floor drops
    F:  chord('F1',  'G3 A3 C4 E4'),     // Fmaj9
    E7: chord('E1',  'G#3 B3 D4 F4'),    // E7b9
    Dm: chord('D2',  'F3 A3 C4 E4'),     // Dm9
    Bb: chord('A#1', 'G#3 C4 D4 E4'),    // Bb9#11, the back door to Am
    G:  chord('G1',  'F3 A3 B3 E4'),     // G13
    C:  chord('C2',  'E3 G3 B3 D4'),     // Cmaj9
    D9: chord('D2',  'F#3 A3 C4 E4'),
    A:  chord('A1',  'G#3 C#4 E4 B4'),   // Amaj9: somebody opens the curtains
  };

  // Three steps up, a look round, and a long breath. Every time it gets one stair further.
  const LAMP = tune(`
    r:2 E4:2 G4:2 A4:2 C5:5 B4:1 G4:2 | A4:9 r:7  |
    r:2 E4:2 G4:2 A4:2 E5:5 D5:1 C5:2 | G#4:9 r:7 |
    r:2 A4:2 C5:2 D5:2 G5:5 F5:1 D5:2 | E5:9 r:7  |
    r:2 C5:2 D5:2 E5:4 C5:2 A4:2 G4:2 | E4:10 r:6 `);
  // What the guitar says in the gaps.
  const REPLY = tune(`
    r:16 | r:10 C5:2 E5:2 F#5:2 | G5:2 r:14 | r:10 D5:2 F5:2 E5:2 |
    C5:2 r:14 | r:10 A5:2 F5:2 E5:2 | C5:2 r:14 | r:8 G#4:2 C5:2 D5:4 `);
  const MOON = tune(`
    A5:8 G5:4 E5:4      | D5:12 r:4      | G5:8 E5:4 B4:4 | C5:12 r:4 |
    A5:6 G5:2 E5:4 C5:4 | B4:4 D5:4 G5:8 | E5:10 D5:2 C5:4 | B4:6 D5:2 G#4:8 `);
  // On stockinged feet past the kitchen.
  const SOCKS = tune(`
    r:3 E5:1 D5:2 C5:2 A4:4 r:4 | r:3 F#5:1 E5:2 C5:2 A4:4 r:4 | r:3 G5:1 E5:2 D5:2 C5:4 A4:4 | C5:2 A4:2 D5:8 r:4 |
    r:3 A5:1 G5:2 E5:2 C5:4 r:4 | r:3 F5:1 E5:2 D5:2 B4:4 r:4  | r:3 E5:1 D5:2 C5:2 A4:4 E4:4 | A4:12 r:4 `);
  const HALLWAY = tune(`
    E4:3 G4:1 E4:4 r:4 A3:2 C4:2 | D4:3 F4:1 D4:4 r:4 A4:4 | E4:3 G4:1 A4:4 r:4 B4:2 C5:2 | D5:6 C5:2 G#4:8 |
    A4:3 C5:1 A4:4 r:4 D4:2 F4:2 | G4:3 B4:1 G4:4 r:4 D5:4 | A4:3 C5:1 E5:4 r:2 D5:2 C5:4 | B4:6 D5:2 G#4:8 `);
  const HUM = tune(`
    C4:4 E4:4 G4:8 | E4:12 r:4 | F4:4 E4:4 A3:8 | C4:12 r:4 | A4:4 G4:4 E4:8 | D4:4 E4:4 G4:8 | F4:6 E4:2 D4:8 | E4:4 D4:4 B3:8 `);
  const STAIRS = tune(`
    r:2 F4:2 G4:2 A4:2 C5:8 | r:2 G4:2 A4:2 B4:2 D5:8 | r:2 A4:2 B4:2 C5:2 E5:8 | r:2 B4:2 D5:2 E5:2 G#5:8 `);
  const CALL = tune('r:8 E5:8 | C5:12 r:4 | r:8 G5:8 | D5:12 r:4');
  // Seen from the landing window.
  const STARS = tune('C6:8 A5:8 | B5:8 D6:8 | G5:8 B5:8 | D6:8 B5:8 | C6:8 G5:8 | F#5:8 A5:8 | A5:8 C6:8 | B5:8 D6:8');
  // The same stairs once more, with the light on.
  const MORNING = tune(`
    r:2 E4:2 G4:2 A4:2 C5:5 B4:1 G4:2 | A4:9 r:7 | r:2 E4:2 G4:2 A4:2 E5:5 D5:1 C5:2 | D5:9 r:7 |
    r:2 A4:2 C5:2 D5:2 G5:5 E5:1 D5:2 | C5:9 r:7 | r:2 D5:2 C5:2 A4:4 F4:2 G4:2 A4:2 | B4:4 G4:8 r:4 `);

  const GROOVES = {
    step: kit({
      kick:  '8.....3...6..... | 8.....3...6...3.', rim: '....7.......7... | ....7.......7..2', swish: '6...5...6...5... | 6...5...6...5...', ping: '6...5..36...5..3 | 6...5..36...5.43',
      hat:   '....5.......5... | ....5.......5...', ghost: '..2....2..2..... | ..2....2..2...2.', shaker: '2.3.2.3.2.3.2.3. | 2.3.2.3.2.3.2.3.',
    }),
    stroll: kit({
      kick:  '7.......5....... | 7.......5.....3.', rim: '....7.......7... | ....7.......7..2', swish: '6...5...6...5... | 6...5...6...5...', ping: '7...6..47...6..4 | 7...6..47...6.44',
      hat:   '....6.......6... | ....6.......6...', ghost: '.......2..2..... | ..2.......2...2.', shaker: '2.3.2.3.2.3.2.3. | 2.3.2.3.2.3.2.3.',
    }),
    weave: kit({
      kick:  '8.......5....... | 8.......5.....3.', rim: '...6..6...6..5.. | ...6..6...6.6...', swish: '4.......4....... | 4.......4.......', ping: '................ | ................',
      hat:   '4.3.4.324.3.4.3. | 4.3.4.324.3.4.3.', shaker: '3.2.3.2.3.2.3.2. | 3.2.3.2.3.2.3.2.',
    }),
    steep: kit({
      kick:  '9..4..6...9..... | 9..4..6...9...5.', snare: '....7.......7... | ....7.......7..3', swish: '................ | ................', ping: '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.6.44',
      hat:   '..5...5...5...5. | ..5...5...5...5.', ghost: '.......3..3....2 | .......3.2......', shaker: '3.3.3.3.3.3.3.3. | 3.3.3.3.3.3.3.3.',
    }),
    half: kit({ kick: '7.........4..... | 7...............', rim: '........6....... | ........6......3', swish: '5.......5....... | 5.......5.......', ping: '5...4...5...4..2 | 5...4...5...4...', hat: '................ | ................' }),
    rest: kit({ kick: '6.........4..... | 6.........4.....', rim: '............5... | ............5...', swish: '5...4...5...4... | 5...4...5...4...', hat: '....3.......3... | ....3.......3...' }),
  };
  const FILLS = [
    kit({ kick: '8.....3...6.....', rim: '....7...........', snare: '........3..4.5.6', swish: '6...5...........' }), kit({ kick: '8.........5.....', rim: '....7.....5..5..', snare: '................', swish: '6...5...6.......' }),
    kit({ kick: '8...............', rim: '....7...........', snare: '..........4.4.44', swish: '6.......8.......' }),
  ];

  const low = [note('E1'), note('D#3')];
  const PARTS = {
    lay:   { on: 'rhodes', chord: true, vel: 0.8, tail: 0.3, release: 0.2, bars: strum('8---------------') },
    lean:  { on: 'rhodes', chord: true, vel: 0.8, release: 0.12, bars: strum('8-------..5----- | 4-----7---------') },
    nod:   { on: 'rhodes', chord: true, vel: 0.8, release: 0.1, bars: strum('7---..6-------.. | ..6-----....5---') },
    poke:  { on: 'rhodes', chord: true, vel: 0.8, release: 0.05, bars: strum('..6-......5-.... | ......6-....4-..') },
    two:   { on: 'doghouse', low, vel: 0.95, release: 0.07, loose: 0.01, bars: walk('R-----5-..7-..n- | R-----5-..8-7-..') },
    prowl: { on: 'doghouse', low, vel: 0.95, release: 0.05, loose: 0.008, bars: walk('R--R..R-3-..5-n- | R--R..R-5-3-..n-') },
    pace:  { on: 'doghouse', low, vel: 0.9, release: 0.05, loose: 0.008, bars: walk('R---3---5---7-n- | R---5---8---5-n-') },
    hush:  { on: 'doghouse', low, vel: 0.75, release: 0.12, bars: walk('R-------------..') },
    glint: { on: 'vibes', from: note('E5'), vel: 0.32, need: 0.38, bars: pick('......3.....1... | ..........4...2.') },
  };
  const need = { ...NODRUMS, shaker: NEVER, swish: NEVER, ping: NEVER, glint: NEVER };
  const cup = (score, o) => ({ score, on: 'cup', vel: 0.8, ...o }), nylon = (score, o) => ({ score, on: 'nylon', vel: 0.75, ...o }), vibes = (score, o) => ({ score, on: 'vibes', vel: 0.6, ...o });
  const SECTIONS = {
    title: { chords: list('Am Fs F E7 Am Dm F Bb'), parts: list('lay hush'), need, takes: [[cup(LAMP, { vel: 0.7 }), nylon(REPLY, { vel: 0.5 })], [nylon(LAMP, { vel: 0.8 })]], then: 'title' },
    intro: { chords: list('Am Fs F'), groove: 'step', parts: list('lay hush'), need: { ...need, swish: 0, hat: 0 }, takes: [[cup(LAMP, { vel: 0.7, to: 48 })]], lanes: { drum: [900, 1800, 4000, 9000], riff: [900, 1400, 2200, 3200] }, then: 'build' },
    dropin: { chords: list('F Bb'), groove: 'step', parts: list('lay hush'), need: { ...need, swish: 0, hat: 0 }, takes: [[cup(LAMP, { from: 96, at: -96, vel: 0.7 })]], lanes: { drum: [900, 3000, 9000], riff: [1200, 2000, 3000] }, then: 'build' },
    build: { chords: list('Dm E7'), groove: 'steep', parts: list('lean two'), need: { hat: 0, kick: 0, ghost: 0, shaker: 0, ping: 0, snare: NEVER, glint: NEVER }, takes: [[]], lanes: { drum: [2500, 7000, 18000], riff: [1600, 2600, 3800] }, gap: true, then: null },
    fall: { chords: list('Am Fs F E7 Am Dm F Bb'), groove: 'step', parts: list('lean two'), drop: true, takes: [[nylon(LAMP, { to: 64, vel: 0.9 }), cup(LAMP, { from: 64 }), nylon(REPLY, { from: 64 })], [cup(LAMP), nylon(REPLY)], [cup(LAMP), vibes(REPLY, { vel: 0.6 })]] },
    sunrise: { chords: list('F Bb C D9 Dm G C E7'), groove: 'stroll', parts: list('nod pace glint'), drop: true, takes: [[cup(MOON)], [vibes(MOON, { vel: 0.8, to: 64 }), cup(MOON, { from: 64 }), nylon(MOON, { down: 12, vel: 0.5, need: 'more' })]] },
    glades: { chords: list('Am D9 Am D9 F E7 Am Am'), groove: 'weave', parts: list('poke pace'), drop: true, takes: [[nylon(SOCKS)], [vibes(SOCKS, { vel: 0.7, to: 64 }), nylon(SOCKS, { from: 64 })], []] },
    couloir: { chords: list('Am Dm Am E7 Dm G F E7'), groove: 'steep', parts: list('poke prowl'), drop: true, dark: true, takes: [[cup(HALLWAY)], [nylon(HALLWAY, { vel: 0.9 }), cup(HALLWAY, { from: 64 })]] },
    creek: { chords: list('F C Dm Am F G Dm E7'), groove: 'half', parts: list('lay two glint'), drop: true, takes: [[cup(HUM)], [cup(HUM, { to: 64 }), nylon(HUM, { from: 64, up: 12, vel: 0.85 })]] },
    open: { chords: list('F Am C G'), groove: 'half', parts: list('lay hush glint'), takes: [[cup(CALL, { vel: 0.6 })], [vibes(CALL, { vel: 0.6 })], []] },
    climb: { chords: list('F G Am E7'), groove: 'steep', parts: list('lean prowl'), takes: [[cup(STAIRS), nylon(STAIRS, { vel: 0.6 })]] },
    glory: { chords: list('F G C E7 Am D9 F G'), groove: 'stroll', parts: list('lean pace glint'), drop: true, need: { more: 0.2, ping: 0.2 }, takes: [[cup(LAMP), vibes(STARS, { vel: 0.5 }), nylon(REPLY, { need: 'more', from: 32, to: 80 })]] },
    snowed: { chords: list('Dm Am'), parts: list('lay'), need, takes: [[]], loud: 0.9, lanes: { riff: [600, 900, 1300] }, then: 'snowed' },
    dig: { chords: list('F E7'), groove: 'step', parts: list('lay hush'), need: { kick: 0, rim: 0, hat: 0, swish: 0, ghost: NEVER }, takes: [[]], lanes: { drum: [700, 2600, 14000], riff: [1200, 2400, 3600] }, gap: true, then: null },
    summit: { chords: list('A'), parts: list('lay hush'), need, takes: [[]], then: 'results' },
    results: { chords: list('C F C G Am F Dm G'), groove: 'rest', parts: list('lay two'), need: { ...need, hat: 0, kick: 0, rim: 0, swish: 0 }, takes: [[nylon(MORNING, { vel: 0.9 })], [cup(MORNING, { vel: 0.65 })]], then: 'results' },
  };

  return {
    ...band, BAND: 'thaw', BPM: 70, LAZY: 0.4, SHIFT: -2, HOME: 'Am', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, LANES: ['shaker', 'swish', 'ping'],
    NUDGE: kit({ kick: '8.....3...6.....', rim: '....7.......7.44' }),
    PLAYLIST: { ...band.PLAYLIST, Glades: ['glades', 'creek', 'fall', 'sunrise'], 'The creek': ['creek', 'open', 'glades'], 'Big timber': ['glades', 'creek', 'fall', 'sunrise'], 'Dark timber': ['glades', 'couloir', 'creek'], 'The roots': ['creek', 'open', 'glades'], Windfall: ['glades', 'fall', 'creek'], 'The pipe': ['glades', 'open', 'sunrise'], other: ['fall', 'sunrise', 'glades', 'creek', 'couloir', 'open'] },
    NEED: { ...band.NEED, swish: 0.05, ping: 0.42, hat: 0.1, ghost: 0.3, shaker: 0.72 },
    PUMP: 0.25, WOW: [0.0009, 0.45], LATE: { snare: 0.02, rim: 0.018, hat: 0.006, ping: 0.004 }, GAIN: 1.14, ECHO: 3,
    HOW: { ...band.HOW, cup: { hold: 0.97, release: 0.12 } },
    DESK: { ...band.DESK, doghouse: [-13, 'bass', 0, 0], rim: [-6, 'drums', -10, 0], snare: [-13, 'drums', -14, 0], swish: [-9, 'drums', -16, 0], ping: [-14, 'drums', -16, 0], hat: [-10, 'drums', 0, 0], rhodes: [-8, 'riff', -16, -26], cup: [-8, 'tape', -8, -13], nylon: [-9, 'tape', -11, -13] },
    RECIPES: {
      ...Object.fromEntries(list('rhodes vibes nylon kick snare hat shaker dust').map((k) => [k, band.RECIPES[k]])), swish: drums.swish, ping: drums.ping, doghouse: drums.doghouse,
      // Muted, so that nobody wakes up: all middle and no edge. It slides up to every note a little late, and only shakes when it has settled.
      cup: pitched([57, 62, 67, 72, 77], 3, (p, f) => {
        const out = p.hp(400, 0.6, p.peak(1350, 1.3, 9, p.peak(2700, 2.2, 4, p.lp([[0, 800], [0.09, 2300], [0.6, 3300], [2.9, 2000]], 0.6))));
        const o = p.osc('sawtooth', [[0, f * 0.955], [0.12, f]], [[0, 0], [0.07, 0.3], [0.45, 0.5], [1.1, 0.44], [2.6, 0.3], [2.98, 0]], out); p.osc('sine', 5.1, [[0, 0.0001], [0.5, 0.0001], [1.2, 14], [2.98, 18]], o.detune);
        p.noise([[0, 0], [0.04, 0.45], [0.2, 0.14], [2.6, 0.1], [2.98, 0]], p.bp(1700, 1.1, out), 'pink');
      }),
    },
  };
};
