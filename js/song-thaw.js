// Slow Thaw: an old electric piano, a drummer who is in no hurry, and a tape that has been in the sun. F major, 84.
import { string } from './strings.js';

export default ({ note, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, loop, pitched, strum, walk, pick }) => {
  const CHORDS = {
    Bb: chord('A#1', 'A3 C4 D4 F4'),     // Bbmaj9
    Am: chord('A1',  'G3 C4 E4 A4'),     // Am7
    Gm: chord('G1',  'F3 A3 D4 A#4'),    // Gm9
    Cs: chord('C2',  'A#3 D4 F4 A4'),    // C13sus4
    C:  chord('C2',  'A#3 D4 E4 A4'),    // C13
    Dm: chord('D2',  'F3 A3 C4 E4'),     // Dm9
    F:  chord('F1',  'A3 C4 E4 G4'),     // Fmaj9
    A7: chord('A1',  'G3 C#4 F4 A#4', 'E2'), // A7 with everything bent, on its way to Dm
    Cm: chord('C2',  'A#3 D4 D#4 G4'),   // Cm9, borrowed
    Bm: chord('A#1', 'G#3 C#4 F4 C5'),   // Bbm9: the sun goes behind a cloud
    Db: chord('C#2', 'C4 D#4 F4 G#4'),   // Dbmaj9, the step before home
  };

  const THAW = tune(`
    r:2 D5:2 F5:2 A5:6 G5:2 F5:2  | G5:4 E5:2 C5:6 r:4 |
    r:2 A#4:2 D5:2 F5:6 E5:2 D5:2 | F5:4 D5:2 C5:6 r:4 |
    r:2 D5:2 F5:2 A5:4 C6:4 A5:2  | G5:4 A5:2 E5:6 r:4 |
    r:2 F5:2 E5:2 D5:4 A4:4 C5:2  | D5:4 E5:2 G5:4 A5:6 `);
  const STOVE = tune(`
    C5:3 E5:3 G5:2 A5:6 G5:2 | G5:4 F5:2 C#5:6 r:4 |
    A4:3 D5:3 F5:2 E5:6 D5:2 | D#5:4 D5:2 A#4:6 r:4 |
    A4:3 C5:3 D5:2 F5:6 D5:2 | F5:4 C#5:2 C5:6 r:4  |
    C5:3 E5:3 G5:2 A5:4 G5:2 E5:2 | F5:4 G5:2 C5:6 r:4 `);
  // Two mittens clapping: a question, and a longer answer.
  const MITTENS = tune(`
    D5:2 A#4:1 r:1 D5:2 F5:4 D5:2 r:4 | C5:2 A4:1 r:1 C5:2 D5:4 F5:2 r:4 |
    E5:2 C5:1 r:1 E5:2 G5:4 E5:2 r:4  | F5:2 E5:1 r:1 D5:2 A4:4 C5:2 r:4 |
    D5:2 A#4:1 r:1 D5:2 F5:4 A5:2 r:4 | G5:2 E5:1 r:1 D5:2 E5:4 A4:2 r:4 |
    A4:4 C5:4 E5:8                    | G5:6 E5:2 C5:8 `);
  // Night tune: four notes and a lot of room.
  const LAMP = tune(`
    A4:6 F5:6 E5:4 | G5:6 E5:10 | D5:6 F5:6 A5:4 | G5:6 C#5:10 | A4:6 F5:6 E5:4 | G5:6 A5:10 | F5:4 D5:4 A4:8 | A#4:6 C#5:6 E5:4 `);
  const STAIRS = tune('A#4:4 D5:4 F5:8 | C5:4 E5:4 G5:8 | D5:4 F5:4 A5:8 | F5:4 A5:4 C6:8');
  const EMBERS = tune(`
    r:4 A5:4 G5:4 E5:4 | F5:12 r:4 | r:4 D5:4 F5:4 A5:4 | G5:10 r:6 | r:4 C5:4 E5:4 G5:4 | A5:12 r:4 | r:4 A#4:4 D5:4 F5:4 | E5:6 D5:2 A4:8 `);

  const GROOVES = {
    step: kit({
      kick:  '9......5..8..... | 9.....5...8....4', snare: '....8.......8... | ....8.......8..2', ghost: '.......2.2.....3 | .2.....2..2.....',
      hat:   '6.4.6.426.4.6.4. | 6.4.6.4.6.426.4.', open: '..............4. | ................', ride: '6...4...6...4... | 6...4...6...4.4.', shaker: '3252325232523252 | 3252325232523252',
    }),
    weave: kit({
      kick:  '8.....6...7..... | 8.....6......5..', rim: '....7.......7..3 | ....7.....3.7...', ghost: '..........2....2 | ..2.......2.....',
      hat:   '5.3.5.3.5.3.5.32 | 5.325.3.5.3.5.3.', open: '................ | ......4.........', ride: '5...4...5...4... | 5...4...5...4...', shaker: '2.4.2.4.2.4.2.4. | 2.4.2.4.2.4.2.4.',
    }),
    steep: kit({
      kick:  '9..5...5..8..... | 9..5..8...8..5..', snare: '....9.......9... | ....9.......9..3', ghost: '.......3.3.....2 | .......3.2......',
      hat:   '6.446.446.446.44 | 6.446.446.446.44', open: '..5............. | ..5.......5.....', ride: '7...5...7...5... | 7...5...7...5...', shaker: '3.3.3.3.3.3.3.3. | 3.3.3.3.3.3.3.3.',
    }),
    half: kit({ kick: '8.........5..... | 8.......5.......', rim: '........7....... | ........7.....3.', hat: '4...3...4...3... | 4...3...4..23...', shaker: '2.3.2.3.2.3.2.3. | 2.3.2.3.2.3.2.3.' }),
    rest: kit({ kick: '7.........5..... | 7.........5.....', rim: '....5.......5... | ....5.......5..2', hat: '4.2.3.2.4.2.3.2. | 4.2.3.2.4.2.3.2.' }),
  };
  const FILLS = [
    kit({ kick: '9......5..8.....', snare: '....8.......8.57', hat: '6.4.6.4.6.4.....' }), kit({ kick: '9.....8.........', snare: '....8....4.5.678', hat: '6.4.6.4.........' }),
    kit({ kick: '9......5........', snare: '....8...........', rim: '........5..5..5.', hat: '6.4.6...........' }),
  ];

  const PARTS = {
    comp:    { on: 'rhodes', chord: true, vel: 0.85, bars: strum('8-----...5--.... | ......6----..4-.') },
    push:    { on: 'rhodes', chord: true, vel: 0.85, bars: strum('7---..6-----.... | ..5-..7----...5-') },
    lay:     { on: 'rhodes', chord: true, vel: 0.8, tail: 0.3, release: 0.2, bars: strum('8---------------') },
    upright: { on: 'upright', low: [note('F1'), note('D#3')], vel: 0.9, release: 0.05, loose: 0.008, bars: walk('R-----..R-5-..n- | R---..5-8-..5-n-') },
    round:   { on: 'upright', low: [note('F1'), note('D#3')], vel: 0.9, release: 0.06, bars: walk('R---------..5--- | R-------8---5-n-') },
    stroll:  { on: 'upright', low: [note('F1'), note('D#3')], vel: 0.9, release: 0.05, loose: 0.008, bars: walk('R---3---5---7-n- | R---5---3-..5-n-') },
    hush:    { on: 'upright', low: [note('F1'), note('D#3')], vel: 0.7, release: 0.1, bars: walk('R---------------') },
    noodle:  { on: 'nylon', from: note('G4'), vel: 0.45, need: 0.45, sway: 0.5, loose: 0.01, bars: pick('..0.2...1.3...2. | ..3.1...2...0.1.') },
    drops:   { on: 'nylon', from: note('A4'), vel: 0.4, need: 0.2, sway: 0.6, bars: pick('3..2..1..0..1..2 | 4..3..2..1..2..3') },
  };
  const parts = list, need = { ...NODRUMS, shaker: NEVER, noodle: NEVER };
  const vibes = (score, o) => ({ score, on: 'vibes', vel: 0.8, ...o }), nylon = (score, o) => ({ score, on: 'nylon', vel: 0.8, ...o }), flute = (score, o) => ({ score, on: 'flute', vel: 0.6, ...o });
  const SECTIONS = {
    title: { chords: list('F A7 Dm Cm Bb Bm Am Cs'), parts: parts('lay hush'), need, takes: [[vibes(STOVE, { vel: 0.7 })], [nylon(STOVE, { vel: 0.6, to: 64 }), vibes(STOVE, { vel: 0.7, from: 64 })]], loud: 1.1, then: 'title' },
    intro: { chords: list('Bb Am Gm Cs'), groove: 'step', parts: parts('lay hush'), need: { ...need, hat: 0, kick: NEVER }, takes: [[vibes(THAW, { vel: 0.7 })]], lanes: { drum: [700, 1200, 2200, 4200, 8000], riff: [900, 1300, 1800, 2400, 3000] }, then: 'build' },
    dropin: { chords: list('Gm Cs'), groove: 'step', parts: parts('lay hush'), need: { ...need, hat: 0 }, takes: [[vibes(THAW, { from: 32, at: -32 })]], lanes: { drum: [900, 3000, 9000], riff: [1200, 2000, 3000] }, then: 'build' },
    build: { chords: list('Gm C'), groove: 'step', parts: parts('push round'), need: { hat: 0, kick: 0, ghost: 0, shaker: 0, noodle: NEVER, snare: 0 }, takes: [[]], lanes: { drum: [3000, 8000, 18000], riff: [1800, 2600, 3600] }, gap: true, then: null },
    fall: { chords: list('Bb Am Gm Cs Bb Am Dm C'), groove: 'step', parts: parts('comp upright noodle'), drop: true, takes: [[vibes(THAW, { from: 32 })], [vibes(THAW)], [nylon(THAW, { to: 64 }), vibes(THAW, { from: 64 }), flute(THAW, { from: 64, need: 'more' })]] },
    sunrise: { chords: list('F A7 Dm Cm Bb Bm Am Cs'), groove: 'step', parts: parts('push upright noodle'), drop: true, takes: [[flute(STOVE)], [nylon(STOVE, { to: 64 }), flute(STOVE, { from: 64 }), vibes(STOVE, { vel: 0.5, need: 'more' })]] },
    glades: { chords: list('Gm Cs Am Dm Gm C F F'), groove: 'weave', parts: parts('comp stroll'), drop: true, takes: [[nylon(MITTENS)], [nylon(MITTENS, { to: 64 }), vibes(MITTENS, { from: 64 })], []] },
    couloir: { chords: list('Dm Am Bb A7 Dm Am Bb A7'), groove: 'steep', parts: parts('push upright drops'), drop: true, dark: true, takes: [[flute(LAMP)], [nylon(LAMP), flute(LAMP, { from: 64 })]] },
    open: { chords: list('Bb Cs Am Dm'), groove: 'half', parts: parts('lay round drops'), takes: [[], [vibes(THAW, { to: 32, vel: 0.6 })]] },
    climb: { chords: list('Gm Am Bb Cs'), groove: 'steep', parts: parts('push round drops'), takes: [[vibes(STAIRS), nylon(STAIRS, { vel: 0.6 })]] },
    glory: { chords: list('F A7 Dm Cm Bb Bm Am Cs'), groove: 'step', parts: parts('push upright noodle'), drop: true, need: { more: 0.2, ride: 0.5 }, takes: [[flute(STOVE, { vel: 0.7 }), vibes(STOVE)]] },
    snowed: { chords: list('Gm Bm'), parts: parts('lay'), need, takes: [[]], loud: 0.9, lanes: { riff: [600, 900, 1300] }, then: 'snowed' },
    dig: { chords: list('Gm C'), groove: 'step', parts: parts('lay round'), need: { kick: 0, snare: 0, hat: 0, ghost: NEVER, noodle: NEVER }, takes: [[]], lanes: { drum: [700, 2600, 14000], riff: [1200, 2400, 3600] }, gap: true, then: null },
    summit: { chords: list('Db'), parts: parts('lay hush'), need, takes: [[]], then: 'results' },
    results: { chords: list('F Dm Bb Cs F A7 Gm C'), groove: 'rest', parts: parts('lay round'), need: { ...need, hat: 0, kick: 0, rim: 0 }, takes: [[vibes(EMBERS, { vel: 0.8 })], [nylon(EMBERS)]], then: 'results' },
  };

  return {
    BPM: 84, LAZY: 0.32, SHIFT: 3, HOME: 'F', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['shaker'],
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['fall', 'sunrise', 'open'], 'The gully': ['glades', 'sunrise', 'glades', 'open'], 'Boulder field': ['couloir', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'sunrise'], 'The throat': ['couloir', 'fall'], Glades: ['glades', 'open', 'fall', 'sunrise'], 'The creek': ['glades', 'open', 'sunrise'], Deadfall: ['glades', 'couloir'],
      'Big timber': ['glades', 'open', 'fall', 'sunrise'], 'Dark timber': ['glades', 'couloir', 'open', 'glades'], 'Left and right': ['couloir', 'glades', 'fall'], Zigzag: ['couloir', 'fall', 'couloir'],
      'The roots': ['glades', 'open', 'sunrise'], 'Root canal': ['couloir', 'glades', 'couloir'], Windfall: ['glades', 'fall', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall'], 'The squeeze': ['couloir', 'fall', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['sunrise', 'fall', 'open', 'couloir'], 'Jib yard': ['fall', 'couloir', 'sunrise'], 'The pipe': ['glades', 'open', 'sunrise'], 'Kicker line': ['couloir', 'sunrise', 'fall'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['couloir', 'glades', 'fall', 'couloir'], 'The bowl': ['open', 'sunrise', 'glades'], 'Rail garden': ['sunrise', 'glades', 'open'], 'Jump line': ['fall', 'couloir', 'glades', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'glades', 'open', 'couloir'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, choir: NEVER, hat: 0.05, kick: 0.12, snare: 0.15, rim: 0.12, ghost: 0.35, open: 0.5, ride: 0.72, shaker: 0.5, more: 0.62 },
    BARE: true, CALM: true, PUMP: 0.35, WOW: [0.0011, 0.55], DUST: 1, LATE: { snare: 0.014, rim: 0.012, hat: 0.004 }, GAIN: 0.6, ECHO: 3,
    HOW: { vibes: { hold: 1.4, release: 0.25 }, nylon: { hold: 1.5, release: 0.12 }, flute: { hold: 0.95, release: 0.07, attack: 0.03 } },
    FADER: { impact: -16, crash: -20 },
    DESK: {
      kick: [-8, 'drums', 0, 0], snare: [-9, 'drums', -16, 0], ghost: [-17, 'drums', -16, 0], rim: [-12, 'drums', -12, 0], hat: [-14, 'drums', 0, 0], open: [-15, 'drums', -20, 0], ride: [-16, 'drums', -18, 0], shaker: [-17, 'drums', -20, 0],
      rhodes: [-7, 'riff', -16, -26], upright: [-13, 'bass', 0, 0], vibes: [-10, 'tape', -10, -14], nylon: [-10, 'tape', -12, -14], flute: [-11, 'tape', -9, -12], dust: [-34, 'stage', 0, 0],
    },
    RECIPES: {
      // The same idea as the common electric piano, but darker, closer and shaking its head from side to side.
      rhodes: { strum: true, len: 3, ch: 2, make(p, c) {
        const warm = p.lp(3000, 0.4, p.hp(130, 0.5, p.drive(1.5))), L = p.pan(-0.7, warm), R = p.pan(0.7, warm);
        for (const [side, sign] of [[L, 1], [R, -1]]) {
          const g = p.amp(0.75, side); p.osc('sine', 4.6, 0.22 * sign, g.gain);
          c.pad.forEach((m, i) => { p.at = 0.004 + i * 0.011; rhodes(p, 440 * 2 ** ((m - 69) / 12), g, 0.42 - i * 0.03); });
          p.at = 0;
        }
      } },
      upright: pitched([29, 34, 39, 44, 49], 1.6, (p, f) => {
        const out = p.lp([[0, 1500], [0.08, 700], [1.5, 280]], 0.5, p.drive(1.6)), a = [[0, 0], [0.006, 1], [0.25, 0.7], [1.55, 0]];
        p.osc('sine', f, a, out); p.osc('triangle', f, [[0, 0], [0.004, 0.5], [0.5, 0.16], [1.4, 0]], out); p.osc('sine', f * 2, [[0, 0], [0.004, 0.3], [0.3, 0]], out);
        p.noise([[0, 0], [0.002, 0.18], [0.02, 0]], p.bp(900, 1, out)); // the finger
      }),
      vibes: { ...pitched([57, 62, 67, 72, 77, 82], 2, (p, f) => {
        for (const side of [-0.5, 0.5]) {
          const g = p.amp(0.7, p.lp(4200, 0.4, p.pan(side))); p.osc('sine', 4.2, 0.16 * Math.sign(side), g.gain);
          p.osc('sine', f, [[0, 0], [0.004, 0.8], [0.5, 0.42], [1.95, 0]], g, side * 5); p.osc('sine', f * 4, [[0, 0], [0.002, 0.13], [0.35, 0]], g); p.osc('sine', f * 10, [[0, 0], [0.001, 0.035], [0.05, 0]], g);
        }
      }), ch: 2 },
      nylon: pitched([57, 62, 67, 72, 77, 82], 1.5, (p, f) => {
        const out = p.hp(130, 0.5, p.lp(3800, 0.5, p.peak(230, 1, 4)));
        string(p, f, out, { len: 1.5, ring: 1.5, dull: 0.75, pick: 0.3, at: 0.3, cut: 1.5 });
      }),
      // A wooden flute: hardly any overtones, a wavering breath, and a shake that only sets in when the note is held.
      flute: pitched([57, 62, 67, 72, 77, 82], 2.4, (p, f) => {
        const a = [[0, 0], [0.05, 0.9], [0.2, 0.75], [2.1, 0.7], [2.38, 0]], out = p.lp(3600, 0.4), shake = [[0, 0.0001], [0.3, 0.0001], [0.7, f * 0.006], [2.4, f * 0.006]];
        for (const [k, v] of [[1, 1], [2, 0.22], [3, 0.12], [4, 0.03]]) { const o = p.osc('sine', f * k, a.map(([t, x]) => [t, x * v]), out); p.osc('sine', 5, shake.map(([t, x]) => [t, x * k]), o.frequency); }
        p.noise([[0, 0], [0.03, 0.7], [0.15, 0.22], [2.1, 0.16], [2.38, 0]], p.bp(f * 2, 3, out), 'pink');
      }),
      kick: shot(0.36, (p) => {
        const bus = p.lp(3000, 0.4, p.drive(1.5));
        p.osc('sine', [[0, 190], [0.02, 92], [0.09, 58], [0.3, 48]], [[0, 0], [0.002, 1], [0.1, 0.7], [0.34, 0]], bus); p.noise([[0, 0], [0.001, 0.2], [0.012, 0]], p.bp(1600, 0.7, bus));
      }),
      snare: { variants: 2, ...shot(0.36, (p) => {
        const bus = p.lp(6200, 0.5, p.hp(160, 0.5, p.drive(1.8)));
        p.osc('triangle', [[0, 260], [0.02, 190], [0.1, 175]], [[0, 0], [0.001, 0.7], [0.12, 0]], bus);
        p.noise([[0, 0], [0.001, 1.6], [0.03, 0.7], [0.2, 0]], p.hp(900, 0.5, bus), 'pink'); p.noise([[0, 0], [0.003, 0.25], [0.32, 0]], p.bp(1300, 0.5, p.room(0.25, bus)));
      }, 2) },
      hat: { variants: 3, ...shot(0.09, (p) => { p.noise([[0, 0], [0.001, 0.8], [0.02, 0.25], [0.05 + 0.02 * p.r(), 0]], p.hp(5600, 0.7, p.lp(9500, 0.5))); }) },
      open: shot(0.3, (p) => { p.noise([[0, 0], [0.002, 0.7], [0.08, 0.35], [0.28, 0]], p.hp(5200, 0.6, p.lp(9000, 0.4))); }),
      shaker: { variants: 3, ...shot(0.11, (p) => { p.noise([[0, 0], [0.025, 0.6], [0.05, 0.25], [0.1, 0]], p.bp(p.r.range(5200, 6400), 1.4)); }) },
      // Dust on the record: a pop now and then, a bed of hiss.
      dust: loop(5, (p) => { p.noise(0.9, p.bp(2400, 0.4), 'crackle', 0.31); p.noise(0.05, p.hp(1500, 0.5), 'pink'); }),
    },
  };
};

// One struck tine: FM at 1:1 for the body, a faint bell on top.
function rhodes(p, f, to, v) {
  const e = (a) => a.map(([t, x]) => [t, x * v]);
  p.fm(f, 1, [[0, 1.1], [0.25, 0.55], [2.8, 0.12]], e([[0, 0], [0.004, 1], [0.6, 0.55], [2.6, 0.17], [2.98, 0]]), to);
  p.fm(f, 14, [[0, 0.35], [0.08, 0.02]], e([[0, 0], [0.001, 0.07], [0.2, 0]]), to);
}
