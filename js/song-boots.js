// Warm Boots: the hut has its windows open, the snow drips off the roof, and somebody has left the echo on. A major, 76.
import { string } from './strings.js';

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk, pick }) => {
  const CHORDS = {
    A:  chord('A1',  'A3 C#4 E4 A4'),
    D:  chord('D2',  'A3 D4 F#4 A4'),
    E:  chord('E1',  'G#3 B3 E4 G#4'),
    Fs: chord('F#1', 'A3 C#4 F#4 A4'),   // F#m
    Bm: chord('B1',  'F#3 B3 D4 F#4'),
    Cs: chord('C#2', 'G#3 C#4 E4 G#4'),  // C#m
    G:  chord('G1',  'G3 B3 D4 G4'),     // borrowed from next door
    Dm: chord('D2',  'A3 D4 F4 A4'),
  };

  // Whistled on the way to the lift.
  const PUDDLE = tune(`
    E5:3 C#5:1 E5:2 A5:4 F#5:2 E5:4 | F#5:3 E5:1 D5:2 A4:6 r:4         | E5:3 C#5:1 E5:2 A5:4 B5:2 C#6:4 | B5:6 G#5:2 E5:4 r:4     |
    F#5:3 E5:1 F#5:2 A5:4 F#5:2 E5:4 | F#5:3 A5:1 F#5:2 D5:6 r:4       | B4:3 C#5:1 D5:2 F#5:4 E5:2 D5:4 | C#5:2 B4:2 A4:8 r:4     `);
  const ICICLE = tune(`
    A4:2 C#5:2 E5:6 F#5:2 E5:4 | B4:2 D5:2 F#5:6 A5:2 F#5:4 | E5:2 G#5:2 B5:6 C#6:2 B5:4 | A5:4 F#5:2 C#5:6 r:4 |
    A5:2 F#5:2 D5:6 E5:2 F#5:4 | A5:2 E5:2 C#5:6 B4:2 A4:4  | B4:2 D5:2 F#5:4 A5:4 F#5:4 | E5:8 r:8             `);
  // Three horns behind a tree.
  const HORNS = tune(`
    r:4 C#5:2 C#5:2 E5:2 C#5:4 r:2 | r:12 E5:2 F#5:2 | r:4 C#5:2 C#5:2 A4:2 F#4:4 r:2 | r:12 A4:2 B4:2 |
    r:4 F#5:2 F#5:2 D5:2 A4:4 r:2  | r:12 D5:2 F#5:2 | r:4 G#4:2 B4:2 E5:2 G#5:4 r:2  | r:4 E5:4 D5:4 B4:4 `);
  const SHADE = tune(`
    C#5:6 A4:2 F#4:4 A4:4 | B4:6 G#4:2 E4:4 r:4 | F#4:4 A4:4 D5:6 C#5:2 | B4:6 C#5:2 E5:4 r:4 |
    C#5:6 A4:2 F#4:4 A4:4 | B4:6 C#5:2 G#4:4 r:4 | A4:4 B4:4 D5:6 F#5:2 | E5:6 D5:2 B4:4 r:4  `);
  const BENCH = tune(`
    r:4 E5:4 C#5:4 A4:4 | A4:4 D5:4 F#5:6 E5:2 | E5:8 C#5:4 E5:4 | D5:4 F5:4 A5:6 r:2 | r:4 E5:4 A5:4 C#6:4 | B5:4 A5:4 F#5:8 | F#5:4 E5:4 D5:4 B4:4 | G#4:4 B4:4 E5:6 r:2 `);
  const STEPS = tune('D5:4 F#5:4 A5:8 | E5:4 G#5:4 B5:8 | F#5:4 A5:4 C#6:8 | G#5:4 B5:4 E6:8');

  const GROOVES = {
    // One drop: the first beat is left empty, and that is the whole point.
    step: kit({
      kick:  '....9.......9... | ....9.......9.4.', rim: '....8.......8... | ....8.......8...', snare: '................ | ................', ghost: '..........3..... | ......3.......3.', hat: '6.546.546.546.54 | 6.546.546.546.54',
      open:  '..............5. | ..............5.', ride: '6...4...6...4... | 6...4...6...4...', shaker: '4243424342434243 | 4243424342434243', bongo: '...3..5....3.55. | ...3..5..4.3.5.5',
    }),
    steep: kit({
      kick:  '9...9...9...9... | 9...9...9...9..5', rim: '....8.......8..5 | ....8.......8.5.', snare: '................ | ................', ghost: '................ | ................', hat: '..7...7...7...7. | ..7...7...7...74', open: '................ | ......6.........',
      ride:  '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.6.4.', shaker: '4353435343534353 | 4353435343534353', bongo: '..5..5..4.5.5... | ..5..5..4.5.5.55',
    }),
    weave: kit({
      kick:  '........9....... | ........9.....5.', rim: '........8....... | ........8....4..', snare: '................ | ................', ghost: '..3.......3..... | ..3......3......', hat: '6.4.6.446.4.6.4. | 6.4.6.4.6.446.4.', open: '................ | ................',
      ride:  '5...5...5...5... | 5...5...5...5...', shaker: '3.4.3.4.3.4.3.4. | 3.4.3.4.3.4.3.4.', bongo: '5..45.4.5..4.55. | 5..45.4.5.545.4.',
    }),
    half: kit({ kick: '........8....... | ........8.......', rim: '........7....... | ........7......4', hat: '4...4...4...4... | 4...4...4...4.4.', shaker: '3...3...3...3... | 3...3...3...3...', bongo: '......4.......4. | ......4....4..4.' }),
    rest: kit({ kick: '....6.......6... | ....6.......6...', rim: '....6.......6... | ....6.......6...', hat: '4.3.4.3.4.3.4.3. | 4.3.4.3.4.3.4.3.', shaker: '3.3.3.3.3.3.3.3. | 3.3.3.3.3.3.3.3.' }),
  };
  // Every fill is one thump somewhere it has no business.
  const FILLS = [
    kit({ kick: '....9.......9...', rim: '....8.......8...', snare: '..............98', bongo: '........5.55.5..', hat: '6.546.54........' }),
    kit({ kick: '....9...........', rim: '....8...........', snare: '........8.88.8.9', bongo: '................', hat: '6.546...........' }),
    kit({ kick: '....9.......9...', rim: '....8..8..8.8...', snare: '................', bongo: '5.55.55.5.55.555', hat: '6.546.54........' }),
  ];

  const low = [note('E1'), note('G2')];
  const PARTS = {
    chop:   { on: 'skank', chord: true, vel: 0.95, release: 0.02, bars: strum('..8...8...8...8. | ..8...8...8...85') },
    double: { on: 'skank', chord: true, vel: 0.95, release: 0.02, bars: strum('..86..86..86..86 | ..86..86..86..86') },
    drip:   { on: 'skank', chord: true, vel: 0.9, release: 0.02, to: 'throw', bars: strum('..8............. | ..........8.....') },
    bubble: { on: 'organ', chord: true, vel: 0.8, release: 0.015, need: 0.25, bars: strum('.5-7.5-7.5-7.5-7 ') },
    hum:    { on: 'organ', chord: true, vel: 0.8, release: 0.25, bars: strum('6--------------- ') },
    stroll: { on: 'round', low, vel: 0.95, release: 0.06, bars: walk('R--.R-3-5-.5--3- | R--.R-5-3-R-5-n-') },
    sit:    { on: 'round', low, vel: 0.95, release: 0.06, bars: walk('....R--R3-5-..5- | ....R--R5-3-R-n-') },
    skip:   { on: 'round', low, vel: 0.95, release: 0.05, bars: walk('R-.R5-.R8-.55-3- | R-.R5-.R8-5-3-n-') },
    nap:    { on: 'round', low, vel: 0.85, release: 0.1, bars: walk('R-----..5---..R- | R-----..3---5-n-') },
    doze:   { on: 'round', low, vel: 0.7, release: 0.15, bars: walk('R---------..5--- ') },
    pick:   { on: 'nylon', from: note('A4'), vel: 0.5, need: 0.45, sway: 0.5, bars: pick('....2.1.0.....1. | ....3.2.1..0....') },
  };
  const need = { ...NODRUMS, shaker: NEVER, bongo: NEVER, bubble: NEVER, pick: NEVER };
  const reed = (score, o) => ({ score, on: 'reed', vel: 0.75, ...o }), horn = (score, o) => ({ score, on: 'horn', vel: 0.75, ...o }), nylon = (score, o) => ({ score, on: 'nylon', vel: 0.8, ...o });
  const SECTIONS = {
    title: { chords: list('A D A Dm Fs Bm D E'), parts: list('hum doze drip'), need, takes: [[reed(BENCH, { vel: 0.6 })], [nylon(BENCH)]], then: 'title' },
    intro: { chords: list('A D'), groove: 'step', parts: list('chop doze'), need: { ...need, hat: 0 }, takes: [[nylon(PUDDLE, { to: 32 })]], lanes: { drum: [900, 3000, 12000], riff: [600, 1500, 5000] }, then: 'build' },
    dropin: { chords: list('D E'), groove: 'step', parts: list('chop doze'), need: { ...need, hat: 0 }, takes: [[]], lanes: { drum: [900, 3000, 12000], riff: [600, 1500, 5000] }, then: 'build' },
    build: { chords: list('Bm E'), groove: 'steep', parts: list('double doze'), need: { hat: 0, kick: 0, rim: 0, shaker: 0, bongo: 0 }, takes: [[]], lanes: { drum: [2500, 7000, 18000], riff: [1200, 3500, 9000] }, gap: true, then: null },
    fall: { chords: list('A D A E Fs D Bm A'), groove: 'step', parts: list('chop bubble stroll pick'), drop: true, takes: [[reed(PUDDLE)], [reed(PUDDLE), horn(HORNSECTION(), { need: 'more' })], [nylon(PUDDLE, { to: 64 }), reed(PUDDLE, { from: 64 })]] },
    sunrise: { chords: list('A Bm E Fs D A Bm E'), groove: 'steep', parts: list('double bubble skip'), drop: true, takes: [[reed(ICICLE)], [horn(ICICLE, { down: 12 }), reed(ICICLE, { need: 'more' })]] },
    couloir: { chords: list('Fs Fs D E Fs Fs Bm E'), groove: 'steep', parts: list('chop bubble skip'), drop: true, dark: true, takes: [[horn(MARCH())], [reed(MARCH()), horn(MARCH(), { down: 12, need: 'more' })]] },
    glades: { chords: list('A A Fs Fs D D E E'), groove: 'weave', parts: list('chop drip sit pick'), drop: true, takes: [[horn(HORNS)], [horn(HORNS, { to: 64 }), reed(HORNS, { from: 64 })], []] },
    creek: { chords: list('Fs E D E Fs Cs D E'), groove: 'weave', parts: list('chop bubble sit'), drop: true, takes: [[reed(SHADE)], [nylon(SHADE), horn(SHADE, { from: 64 })]] },
    open: { chords: list('A G D A'), groove: 'half', parts: list('drip hum nap bubble'), takes: [[], [nylon(PUDDLE, { to: 1 })]] },
    climb: { chords: list('D E Fs E'), groove: 'steep', parts: list('double skip bubble'), need: { bubble: 0 }, takes: [[horn(STEPS, { down: 12 }), reed(STEPS, { need: 'kick' })]] },
    glory: { chords: list('A D A E Fs D Bm A'), groove: 'steep', parts: list('double bubble skip'), drop: true, need: { more: 0, bubble: 0 }, takes: [[reed(PUDDLE), horn(PUDDLE, { down: 12, need: 'more' })]] },
    snowed: { chords: list('Fs D'), parts: list('hum drip'), need, takes: [[]], then: 'snowed' },
    dig: { chords: list('D E'), groove: 'steep', parts: list('double doze'), need: { kick: 0, rim: 0, hat: 0, bongo: 0 }, takes: [[]], lanes: { drum: [700, 2500, 14000], riff: [500, 1800, 9000] }, gap: true, then: null },
    summit: { chords: list('A'), parts: list('hum doze'), need, takes: [[]], then: 'results' },
    results: { chords: list('A D A Dm Fs Bm D E'), groove: 'rest', parts: list('chop doze'), need: { ...need, hat: 0, kick: 0, rim: 0, shaker: 0 }, takes: [[nylon(BENCH)], [reed(BENCH, { vel: 0.6 })]], then: 'results' },
  };
  function HORNSECTION() {
    return tune(`
      r:8 C#5:2 E5:2 r:4 | r:8 D5:2 F#5:2 r:4 | r:8 C#5:2 E5:2 r:4 | r:4 B4:2 B4:2 D5:2 E5:4 r:2 |
      r:8 A4:2 C#5:2 r:4 | r:8 A4:2 D5:2 r:4  | r:8 D5:2 F#5:2 r:4 | r:4 E5:2 E5:2 C#5:2 A4:4 r:2 `);
  }
  function MARCH() {
    return tune(`
      F#5:3 F#5:1 E5:2 C#5:4 E5:2 F#5:4 | A5:3 F#5:1 E5:2 C#5:6 r:4  | D5:3 E5:1 F#5:2 A5:4 F#5:2 D5:4 | E5:3 D5:1 B4:2 G#4:6 r:4 |
      F#5:3 F#5:1 E5:2 C#5:4 E5:2 F#5:4 | A5:3 B5:1 C#6:2 A5:6 r:4   | B5:3 A5:1 F#5:2 D5:4 F#5:2 A5:4 | G#5:4 E5:4 B4:6 r:2     `);
  }

  return {
    BPM: 76, LAZY: 0.22, SHIFT: -5, HOME: 'A', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['shaker', 'bongo'],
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
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, hat: 0.05, kick: 0.08, rim: 0.08, snare: 0.2, ghost: 0.35, open: 0.45, shaker: 0.4, bongo: 0.55, ride: 0.75, more: 0.6 },
    BARE: true, CALM: true, PUMP: 0.2, ECHO: 3, GAIN: 0.1, LATE: { rim: 0.006 },
    HOW: { reed: { hold: 0.93, release: 0.06, attack: 0.012 }, horn: { hold: 0.85, release: 0.05 }, nylon: { hold: 1.4, release: 0.1 } },
    FADER: { impact: -14, crash: -20 },
    DESK: {
      kick: [-9, 'drums', 0, 0], rim: [-11, 'drums', -14, -17], snare: [-13, 'drums', -12, -14], ghost: [-20, 'drums', -16, 0], hat: [-14, 'drums', 0, 0], open: [-15, 'drums', 0, 0], ride: [-16, 'drums', -20, 0], shaker: [-18, 'drums', 0, 0], bongo: [-19, 'drums', -14, 0],
      skank: [-6, 'riff', -16, -19], throw: [-8, 'riff', -10, -1], organ: [-10, 'riff', -16, 0], round: [-14, 'bass', 0, 0], reed: [-11, 'tape', -11, -9], horn: [-11, 'tape', -11, -11], nylon: [-10, 'tape', -11, -10],
    },
    RECIPES: {
      // Guitar, all the way at the bridge, let go of again at once.
      skank: { strum: true, len: 0.24, ch: 2, make(p, c) {
        const out = p.hp(330, 0.6, p.peak(1700, 0.9, 5, p.lp(5200, 0.5, p.drive(1.3)))), L = p.pan(-0.45, out), R = p.pan(0.45, out);
        c.pad.slice(-3).forEach((m, i) => { string(p, hz(m), L, { len: 0.24, v: 0.55, when: i * 0.004, ring: 0.7, dull: 0.35, pick: 0.8, at: 0.08, cut: 0.13 }); string(p, hz(m), R, { len: 0.24, v: 0.55, when: 0.009 + (2 - i) * 0.004, ring: 0.7, dull: 0.35, pick: 0.8, at: 0.08, cut: 0.12 }); });
      } },
      // Drawbars and a rotor that takes its time.
      organ: { strum: true, len: 3.2, ch: 2, make(p, c) {
        for (const side of [-1, 1]) {
          const g = p.amp(0.8, p.lp(2600, 0.5, p.pan(side * 0.6))); p.osc('sine', 5.7, 0.13 * side, g.gain);
          for (const m of c.pad) for (const [k, v] of [[1, 0.2], [2, 0.12], [3, 0.09], [4, 0.03]]) p.osc('sine', hz(m) * k, [[0, 0], [0.004, v], [3.1, v], [3.18, 0]], g, side * 2);
          p.noise([[0, 0], [0.001, 0.1], [0.008, 0]], p.bp(2200, 1, g));
        }
      } },
      round: pitched([28, 33, 38, 43], 1.9, (p, f) => {
        const out = p.lp([[0, 900], [0.1, 420], [1.8, 240]], 0.6, p.drive(1.5)), a = (v) => [[0, 0], [0.008, v], [0.5, v * 0.75], [1.88, 0]];
        p.osc('sine', f, a(1), out); p.osc('triangle', f, a(0.35), out); p.osc('sine', f * 2, a(0.22), out);
      }),
      // A reed blown through a garden hose. It starts a little flat and shakes when held.
      reed: pitched([57, 62, 67, 72, 77, 82, 87], 2.4, (p, f) => {
        const out = p.hp(280, 0.5, p.peak(1100, 0.8, 4, p.lp(Math.min(5200, 2400 + f * 2), 0.6))), a = (v) => [[0, 0], [0.035, v], [0.3, v * 0.85], [2.3, v * 0.75], [2.38, 0]];
        const all = [p.osc('square', [[0, f * 0.985], [0.06, f]], a(0.26), out, -3), p.osc('sawtooth', [[0, f * 0.985], [0.06, f]], a(0.2), out, 4)];
        for (const o of all) p.osc('sine', 5.2, [[0, 0.0001], [0.3, 0.0001], [0.6, 14], [2.4, 14]], o.detune);
        p.noise([[0, 0], [0.02, 0.1], [0.2, 0.03], [2.3, 0.02], [2.38, 0]], p.bp(f * 3, 1, out), 'pink');
      }),
      horn: { ...pitched([47, 52, 57, 62, 67, 72, 77, 82], 1.7, (p, f) => {
        for (const side of [-0.5, 0.05, 0.55]) {
          const out = p.lp([[0, f * 1.5], [0.05, Math.min(5200, f * 6)], [0.25, Math.min(3400, f * 4)], [1.6, Math.min(2600, f * 3)]], 0.7, p.pan(side));
          p.osc('sawtooth', [[0, f * 0.97], [0.04, f]], [[0, 0], [0.02 + 0.01 * p.r(), 0.24], [0.2, 0.19], [1.6, 0.16], [1.69, 0]], out, side * 14);
        }
      }), ch: 2 },
      nylon: pitched([57, 62, 67, 72, 77, 82], 1.5, (p, f) => { string(p, f, p.hp(130, 0.5, p.lp(4200, 0.5, p.peak(230, 1, 4))), { len: 1.5, ring: 1.4, dull: 0.7, pick: 0.35, at: 0.25, cut: 1.5 }); }),
      kick: shot(0.4, (p) => { const bus = p.lp(2400, 0.4, p.drive(1.5)); p.osc('sine', [[0, 170], [0.02, 84], [0.1, 54], [0.34, 45]], [[0, 0], [0.002, 1], [0.12, 0.7], [0.38, 0]], bus); p.noise([[0, 0], [0.001, 0.15], [0.012, 0]], p.bp(1400, 0.7, bus)); }),
      rim: { variants: 2, ...shot(0.16, (p) => { const out = p.hp(300, 0.5, p.drive(1.6)); p.osc('triangle', [[0, 1750], [0.006, 1680]], [[0, 0], [0.0006, 0.8], [0.03, 0]], out); p.osc('sine', 510, [[0, 0], [0.0006, 0.6], [0.05, 0]], out); p.noise([[0, 0], [0.0006, 0.5], [0.05, 0]], p.bp(2600, 0.8, p.room(0.12, out))); }) },
      // The snares are off, so it is more of a tin drum.
      snare: { variants: 2, ...shot(0.4, (p) => { const out = p.hp(180, 0.5, p.drive(1.6)); p.osc('triangle', [[0, 420], [0.01, 330], [0.3, 318]], [[0, 0], [0.001, 1], [0.1, 0.4], [0.34, 0]], out); p.osc('sine', 610, [[0, 0], [0.001, 0.4], [0.16, 0]], out); p.noise([[0, 0], [0.001, 0.6], [0.03, 0]], p.bp(2400, 0.7, out)); }) },
      hat: { variants: 3, ...shot(0.07, (p) => { p.noise([[0, 0], [0.001, 0.8], [0.02 + 0.02 * p.r(), 0.2], [0.065, 0]], p.hp(6800, 0.7, p.lp(12000, 0.4))); }) },
      open: shot(0.26, (p) => { p.noise([[0, 0], [0.002, 0.7], [0.1, 0.3], [0.25, 0]], p.hp(6000, 0.6, p.lp(11000, 0.4))); }),
      shaker: { variants: 3, ...shot(0.1, (p) => { p.noise([[0, 0], [0.02, 0.6], [0.09, 0]], p.bp(p.r.range(5800, 7200), 1.4)); }) },
      bongo: { variants: 3, ...shot(0.24, (p) => { const f = [330, 330, 245][Math.floor(p.r() * 3)]; p.osc('sine', [[0, f * 1.25], [0.012, f]], [[0, 0], [0.001, 0.9], [0.06, 0.4], [0.22, 0]]); p.noise([[0, 0], [0.0006, 0.4], [0.01, 0]], p.bp(1800, 0.8)); }) },
    },
  };
};
