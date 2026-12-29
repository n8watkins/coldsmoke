// The Drying Room: down the stairs, past the ski lockers. The light is broken, the pipes knock, and forty pairs of boots are dripping. Warm Boots' band
// with the windows shut. The bass has the tune: it says something for a bar, and in the next one everybody listens to the echo. G minor, 66.
import boots from './song-boots.js';
import { string } from './strings.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, shot, pitched, strum, walk, pick } = words, band = boots(words);
  const CHORDS = {
    Gm: chord('G1',  'G3 A#3 D4 G4'),
    Cm: chord('C2',  'G3 C4 D#4 G4'),
    F:  chord('F1',  'A3 C4 F4 A4'),
    Eb: chord('D#2', 'G3 A#3 D4 G4'),   // Eb with a seventh, which is G minor standing on another step
    Bb: chord('A#1', 'F3 A#3 D4 F4'),
    Dm: chord('D2',  'A3 D4 F4 A4'),
    D7: chord('D2',  'F#3 C4 D4 A4'),
    Ab: chord('G#1', 'G3 C4 D#4 G4'),   // the door at the end that nobody opens
  };

  // Is anybody down there? Two knocks and a long one, always after the bass has finished.
  const ANYBODY = tune(`
    r:16 | r:4 G5:1 G5:1 F5:2 D5:6 r:2 | r:16 | r:4 D5:1 D5:1 F5:2 G5:6 r:2   |
    r:16 | r:4 G5:1 G5:1 A#5:2 C6:6 r:2 | r:16 | r:4 A5:1 A5:1 F#5:2 D5:6 r:2 `);
  // The lamp comes on for a moment.
  const LAMP = tune(`
    A#5:4 G5:2 D#5:4 F5:2 G5:4 | A5:4 F5:2 C5:4 D5:2 F5:4 | G5:3 F5:1 D5:8 r:4 | r:8 D5:2 F5:2 G5:4    |
    A#5:4 G5:2 D#5:4 F5:2 G5:4 | A5:4 F5:2 C6:4 A5:2 F5:4 | D6:6 C6:2 A#5:4 G5:4 | A5:4 F#5:4 D5:6 r:2 `);
  const DOOR = tune('r:4 D5:8 A#4:4 | C5:12 r:4 | r:4 D5:8 G5:4 | D#5:12 r:4 | r:4 D5:8 A#4:4 | C5:8 G4:4 r:4 | r:4 D#5:8 C5:4 | F#4:10 r:6');
  // Three sixteenths apart, as far as the echo is behind, so that every drop falls on the answer to the one before.
  const GUTTER = tune(`
    D6:3 A#5:3 G5:3 D5:3 r:4 | r:16 | C6:3 A5:3 F5:3 C5:3 r:4 | r:16 | A#5:3 G5:3 D5:3 A#4:3 r:4 | r:16 | C6:3 A5:3 F5:3 A5:3 r:4 | r:8 C6:3 A5:3 F#5:2 `);
  const BUCKET = tune(`
    D5:3 G5:3 A#5:3 G5:3 r:4 | D5:3 G5:3 A#5:3 D6:3 r:4 | D#5:3 G5:3 C6:3 G5:3 r:4 | D#5:3 G5:3 A#5:3 G5:3 r:4 |
    D5:3 G5:3 A#5:3 G5:3 r:4 | C5:3 F5:3 A5:3 C6:3 r:4  | D#5:3 G5:3 A#5:3 D6:3 r:4 | D5:3 F#5:3 A5:3 F#5:3 r:4 `);
  const STAIRS = tune('G4:1 G4:1 C5:2 D#5:6 r:6 | A4:1 A4:1 D5:2 F#5:6 r:6 | A#4:1 A#4:1 D#5:2 G5:6 r:6 | C5:1 C5:1 F#5:2 A5:6 r:2 D6:4');
  // Everything is dry by the morning.
  const HOOKS = tune(`
    r:4 F5:1 F5:1 D5:2 A#4:6 r:2 | r:4 C5:1 C5:1 D5:2 F5:6 r:2 | r:4 G5:1 G5:1 A#5:2 G5:6 r:2 | D5:4 C5:2 A#4:8 r:2 |
    r:4 F5:1 F5:1 D5:2 A#4:6 r:2 | r:4 C5:1 C5:1 D5:2 A5:6 r:2 | r:4 G5:1 G5:1 F5:2 D#5:6 r:2 | C5:4 D5:2 F5:8 r:2 `);

  const GROOVES = {
    // One bar of work, one bar of listening.
    knock: kit({
      kick: '9.....6...8..... | 9...............', rim: '....8.......8..3 | ....8.......8...', snare: '................ | ................', ghost: '..........3..... | ................',
      hat:  '5.3.5.3.5.3.5.33 | 5.3.........5.3.', open: '................ | ................', ride: '5...4...5...4... | 5...4...5...4...', shaker: '3.4.3.4.3.4.3.4. | 3.4.............', bongo: '................ | ........5..4..5.',
    }),
    march: kit({
      kick: '9...8...9...8... | 9...8...9...8..5', rim: '....8.......8... | ....8.......8.4.', snare: '................ | ................', ghost: '..3.......3..... | ..3....3........',
      hat:  '..6...6...6...6. | ..6...6...6...63', open: '................ | ......5.........', ride: '5.3.5.3.5.3.5.3. | 5.3.5.3.5.3.5.3.', shaker: '4243424342434243 | 4243424342434243', bongo: '...5..4....5.4.. | ...5..4..5.5.4.5',
    }),
    // Half as fast, twice as heavy.
    door: kit({
      kick: '9.........6..... | 9.....7.........', rim: '................ | ..............5.', snare: '........9....... | ........9.......', ghost: '................ | ................',
      hat:  '4...3...4...3... | 4...3...4...3.3.', open: '................ | ................', ride: '................ | ................', shaker: '..3...3...3...3. | ..3...3...3...3.', bongo: '......5......5.. | ...5.......5..5.',
    }),
    drip: kit({
      kick: '8............... | ........8.......', rim: '....7..5..3..2.. | ....7.......7...', snare: '................ | ................', ghost: '................ | ................',
      hat:  '4...4...4...4... | 4...4...4.4.4...', shaker: '................ | ................', bongo: '5..4..5..4..5... | 5..4..5..4..5.45', ride: '................ | ................', open: '................ | ................',
    }),
    half: kit({ kick: '8............... | ................', rim: '............7..5 | ..3.............', hat: '4.......3....... | 4.......3.......', shaker: '................ | ................' }),
    rest: kit({ kick: '7.........4..... | 7...............', rim: '....5.......5... | ....5.......5...', hat: '4.3.4.3.4.3.4.3. | 4.3.4.3.4.3.4.3.', shaker: '3.3.3.3.3.3.3.3. | 3.3.3.3.3.3.3.3.' }),
  };
  // Every fill is one knock, and then the same one again from further down the corridor.
  const FILLS = [
    kit({ kick: '9...............', rim: '....8...........', snare: '.......9..6..4..', bongo: '................', hat: '5.3.5...........' }),
    kit({ kick: '9.......7.......', rim: '9..7..5..4..3..2', snare: '................', bongo: '................', hat: '5...............' }),
    kit({ kick: '9...............', rim: '....8.......8...', snare: '..........8.8.99', bongo: '5..5..5.........', hat: '5.3.5.3.5.......' }),
  ];

  const low = [note('E1'), note('C3')], high = [note('E2'), note('C4')];
  // The tune of the whole thing: down on the root, up the pipe, and back a step at a time.
  const KNOCK = walk('R-----5-8-7-5-3- | R---..........3- | R-----5-8-7-5-3- | R---........R-n- | R-----5-8-7-5-3- | R--R--........5- | R-----5-8-7-5-3- | R---....5-3-..n-');
  const CREEP = walk('R---..R-....3-.. | R---....R-..n-.. ');
  const LEAN = walk('R-------R-5-..n- | R-------R-3-..n- ');
  const MARCH = walk('R-R-5-R-..R-5-3- | R-R-5-8-..5-3-n- ');
  const PARTS = {
    pipe:   { on: 'murk', low, vel: 1, release: 0.05, bars: KNOCK },
    // Whoever plays the guitar follows the bass around, an octave above it and with the hand on the strings.
    follow: { on: 'palm', low: high, vel: 0.8, release: 0.04, late: 0.004, bars: KNOCK },
    creep:  { on: 'murk', low, vel: 1.1, release: 0.05, bars: CREEP },
    shade:  { on: 'palm', low: high, vel: 1, release: 0.04, late: 0.004, bars: CREEP },
    lean:   { on: 'murk', low, vel: 1.05, release: 0.06, bars: LEAN },
    lurk:   { on: 'palm', low: high, vel: 0.9, release: 0.04, late: 0.004, bars: LEAN },
    pace:   { on: 'murk', low, vel: 0.82, release: 0.04, bars: MARCH },
    heel:   { on: 'palm', low: high, vel: 0.75, release: 0.03, late: 0.004, bars: MARCH },
    sink:   { on: 'murk', low, vel: 1.05, release: 0.12, bars: walk('R-------....5--- | R-----------..n- ') },
    chop:   { on: 'skank', chord: true, vel: 0.9, release: 0.02, bars: strum('..7...7...7...7. | ................ ') },
    fling:  { on: 'skank', chord: true, vel: 1, release: 0.02, to: 'throw', bars: strum('................ | ..9..6..4..3..2. ') },
    far:    { on: 'skank', chord: true, vel: 0.9, release: 0.02, to: 'throw', bars: strum('..9............. | ..........7..... ') },
    double: { on: 'skank', chord: true, vel: 0.72, release: 0.02, bars: strum('..75..75..75..75 | ..75..75..75..7. ') },
    bubble: { on: 'organ', chord: true, vel: 0.65, release: 0.015, need: 0.3, bars: strum('.5-6.5-6.5-6.5-6 ') },
    hum:    { on: 'organ', chord: true, vel: 0.95, release: 0.3, bars: strum('5--------------- ') },
    drops:  { on: 'drop', from: note('D5'), vel: 0.45, need: 0.1, sway: 0.7, bars: pick('................ | .........3..1... | ................ | ......4......2.. ') },
    rain:   { on: 'drop', from: note('G5'), vel: 0.35, need: 0.2, sway: 0.7, bars: pick('2......0.....1.. | ....3.......0... | .1.......2...... | ...0......3..... ') },
  };
  const need = { ...NODRUMS, shaker: NEVER, bongo: NEVER, siren: NEVER, bubble: NEVER, drops: 0, rain: 0 };
  const as = (on, vel) => (score, o) => ({ score, on, vel, ...o }), reed = as('reed', 0.8), horn = as('horn', 0.75), nylon = as('nylon', 0.85), drop = as('drop', 0.8);
  const round = list('Gm Gm Cm Gm F Cm Gm D7');
  const SECTIONS = {
    title: { chords: round, parts: list('pipe follow fling hum'), need, takes: [[drop(ANYBODY)], [reed(ANYBODY, { vel: 0.6 })]], loud: 0.8, then: 'title' },
    intro: { chords: list('Gm Gm'), groove: 'knock', parts: list('pipe follow fling'), need: { ...need, hat: 0, rim: 0 }, takes: [[drop(ANYBODY, { to: 32 })]], lanes: { drum: [900, 3000, 12000], riff: [600, 1500, 5000] }, then: 'build' },
    dropin: { chords: list('Cm D7'), groove: 'knock', parts: list('sink fling'), need: { ...need, hat: 0, rim: 0 }, takes: [[drop(ANYBODY, { from: 96, at: -96 })]], lanes: { drum: [900, 3000, 12000], riff: [600, 1500, 5000] }, then: 'build' },
    build: { chords: list('Cm D7'), groove: 'march', parts: list('sink double'), need: { hat: 0, kick: 0, rim: 0, shaker: 0, bongo: 0, siren: 0 }, takes: [[]], lanes: { drum: [2000, 6000, 18000], riff: [900, 2600, 9000] }, gap: true, then: null },
    fall: { chords: round, groove: 'knock', parts: list('pipe follow chop fling'), drop: true, takes: [
      [reed(ANYBODY)], [reed(ANYBODY, { to: 96 }), drop(ANYBODY, { up: 12, at: 6, vel: 0.5 }), horn(ANYBODY, { from: 96, down: 12 })], [horn(ANYBODY, { down: 12, to: 64 }), reed(ANYBODY, { from: 64 })]] },
    sunrise: { chords: list('Eb F Gm Gm Eb F Gm D7'), groove: 'march', parts: list('pace heel double bubble'), drop: true, loud: 0.88, takes: [[reed(LAMP)], [horn(LAMP, { down: 12 }), drop(LAMP, { from: 96, vel: 0.5 })], [nylon(LAMP, { to: 64 }), reed(LAMP, { from: 64 })]] },
    couloir: { chords: list('Gm Ab Gm Ab Gm Cm Ab D7'), groove: 'door', parts: list('lean lurk far'), drop: true, dark: true, takes: [[horn(DOOR, { vel: 1.05 })], [reed(DOOR, { vel: 0.95 }), drop(DOOR, { up: 12, at: 6, vel: 0.5 })]] },
    glades: { chords: list('Gm Gm F F Gm Gm F D7'), groove: 'drip', parts: list('creep shade'), drop: true, takes: [[nylon(GUTTER, { vel: 1.15 })], [drop(GUTTER, { vel: 1.2 }), nylon(GUTTER, { from: 32, to: 64, down: 12, vel: 1.1 })]] },
    creek: { chords: list('Gm Gm Cm Eb Gm F Eb D7'), groove: 'drip', parts: list('sink hum far'), drop: true, takes: [[drop(BUCKET, { vel: 1.1 })], [nylon(BUCKET, { to: 64 }), drop(BUCKET, { from: 64, vel: 1.1 })]] },
    open: { chords: list('Gm Eb Cm Gm'), groove: 'half', parts: list('sink far rain'), takes: [[], [reed(ANYBODY, { from: 16, to: 32, vel: 0.5 })]] },
    climb: { chords: list('Cm D7 Eb D7'), groove: 'march', parts: list('pace heel double bubble'), need: { bubble: 0, siren: 0 }, takes: [[horn(STAIRS), reed(STAIRS, { need: 'kick' })]] },
    glory: { chords: round, groove: 'march', parts: list('pipe follow double bubble drops'), drop: true, need: { more: 0, bubble: 0 }, takes: [[reed(ANYBODY), horn(ANYBODY, { down: 12 }), drop(ANYBODY, { up: 12, at: 6, vel: 0.5 })]] },
    snowed: { chords: list('Gm Eb'), parts: list('hum drops'), need, takes: [[]], then: 'snowed' },
    dig: { chords: list('Cm D7'), groove: 'march', parts: list('sink double'), need: { kick: 0, rim: 0, hat: 0, bongo: 0 }, takes: [[]], lanes: { drum: [700, 2500, 14000], riff: [500, 1800, 9000] }, gap: true, then: null },
    summit: { chords: list('Bb'), parts: list('hum sink'), need, takes: [[]], then: 'results' },
    results: { chords: list('Bb F Eb Bb Bb F Cm F'), groove: 'rest', parts: list('sink chop'), need: { ...need, hat: 0, kick: 0, rim: 0, shaker: 0 }, takes: [[nylon(HOOKS)], [reed(HOOKS, { vel: 0.6 })]], then: 'results' },
  };

  return {
    ...band, BAND: 'boots', BPM: 66, LAZY: 0.14, SHIFT: -4, HOME: 'Gm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, LANES: ['shaker', 'bongo', 'siren'],
    NUDGE: kit({ rim: '....8.......8.5.', snare: '................' }),
    NEED: { ...band.NEED, siren: NEVER, shaker: 0.5, bongo: 0.4, ride: 0.72 },
    PUMP: 0.3, ECHO: 3, GAIN: 2,
    HOW: { ...band.HOW, drop: { hold: 2, release: 0.1 } },
    FADER: { impact: -13 },
    DESK: {
      ...Object.fromEntries(list('ghost open ride organ').map((k) => [k, band.DESK[k]])),
      kick: [-8, 'drums', 0, 0], rim: [-10, 'drums', -14, -7], snare: [-12, 'drums', -8, -5], hat: [-11, 'drums', 0, -18], shaker: [-15, 'drums', 0, 0], bongo: [-14, 'drums', -12, -12], siren: [-24, 'tape', -8, -2], crash: [-15, 'drums', -12, -9],
      skank: [-7, 'riff', -16, -14], throw: [-9, 'riff', -10, -3], murk: [-11, 'bass', 0, 0], palm: [-9, 'riff', -20, 0], reed: [-12, 'tape', -9, -4], horn: [-13, 'tape', -7, -5], nylon: [-10, 'tape', -11, -5], drop: [-11, 'tape', -8, -3],
    },
    RECIPES: {
      ...Object.fromEntries(list('skank organ reed horn nylon kick rim snare hat open shaker bongo').map((k) => [k, band.RECIPES[k]])),
      // Lives under the stairs. Enough middle to be found again on a telephone.
      murk: pitched([28, 33, 38, 43, 48], 2.2, (p, f) => {
        const a = (v) => [[0, 0], [0.01, v], [0.6, v * 0.8], [2.1, v * 0.55], [2.19, 0]], out = p.lp([[0, 1700], [0.1, 850], [2.2, 420]], 1, p.drive(1.5, p.peak(280, 0.7, 6)));
        p.osc('sine', f, a(0.3), out); p.osc('sawtooth', f, a(0.75), out);
      }),
      palm: pitched([42, 48, 54, 60], 0.6, (p, f) => { string(p, f, p.hp(70, 0.5, p.peak(330, 0.7, 6, p.lp(2200, 0.5, p.drive(1.4)))), { len: 0.6, ring: 0.9, dull: 0.6, pick: 0.35, at: 0.3, cut: 0.5 }); }),
      // The air under a drop is what sings, and it sings higher the smaller it gets.
      drop: pitched([62, 69, 76, 84, 92], 0.5, (p, f) => {
        p.osc('sine', [[0, f * 0.6], [0.025, f * 0.96], [0.12, f], [0.48, f * 1.012]], [[0, 0], [0.004, 0.9], [0.06, 0.55], [0.3, 0.1], [0.48, 0]]);
        p.osc('sine', [[0, f * 1.4], [0.02, f * 2.01]], [[0, 0], [0.002, 0.22], [0.05, 0.05], [0.12, 0]]); p.noise([[0, 0], [0.0008, 0.12], [0.008, 0]], p.bp(3200, 1.2));
      }),
      // Somebody has kicked the box the echo lives in: a spring, which lets the low notes through first.
      crash: shot(2.2, (p) => {
        const out = p.hp(170, 0.5, p.lp(3200, 0.5));
        for (const side of [-0.7, 0.7]) { const to = p.pan(side, out); for (let k = 1; k <= 13; k++) { const t = (0.05 + side * 0.004) * k, d = 0.011 * k + 0.012, v = 0.5 * 0.83 ** k; p.osc('sine', [[0, 170], [t, 170], [t + d, 2900]], [[0, 0], [t, 0], [t + 0.004, v], [t + d, v * 0.4], [t + d + 0.02, 0]], to); } }
        p.noise([[0, 0], [0.002, 0.5], [0.06, 0.08], [2.1, 0]], p.lp(1700, 0.5, out), 'pink');
      }, 2),
      // The boiler has a light on it and a noise to go with the light.
      siren: shot(3.2, (p) => { const o = p.osc('square', 494, [[0, 0], [0.4, 0.5], [2.6, 0.4], [3.15, 0]], p.lp(1300, 0.9)); p.osc('triangle', 2.2, 70, o.frequency); }),
    },
  };
};
