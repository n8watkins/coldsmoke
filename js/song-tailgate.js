// Tailgate: the truck is backed up to the snow, the gate is down and the whole lot knows the chorus. E major, 109.
import { string } from './strings.js';

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk, pick }) => {
  const CHORDS = {
    E:  chord('E1',  'G#3 B3 E4 G#4'),
    A:  chord('A1',  'A3 C#4 E4 A4'),
    B:  chord('B1',  'F#3 B3 D#4 F#4'),
    B7: chord('B1',  'F#3 A3 D#4 F#4'),
    Cs: chord('C#2', 'G#3 C#4 E4 G#4'),  // C#m
    Fs: chord('F#1', 'A3 C#4 F#4 A4'),   // F#m
    Gs: chord('G#1', 'G#3 B3 D#4 G#4'),  // G#m
    D:  chord('D2',  'A3 D4 F#4 A4'),    // the flat seven, for where the road turns rough
  };

  // The chorus. Short words on the beat and one long one to hang on to, so it can be sung back the second time.
  const DUSTY = tune(`
    B4:2 B4:2 C#5:2 E5:4 G#5:2 E5:4     | F#5:2 E5:2 C#5:6 r:2 A4:4     | B4:4 E5:4 G#5:4 F#5:2 E5:2     | F#5:10 r:2 B4:4            |
    B4:2 B4:2 C#5:2 E5:4 G#5:2 B5:4     | A5:6 G#5:2 E5:4 C#5:4         | D#5:4 F#5:4 B5:4 A5:2 F#5:2    | E5:10 r:6                  `);
  // The verse sits lower and leaves room to breathe.
  const GRAVEL = tune(`
    r:2 G#4:2 B4:2 B4:4 C#5:2 B4:4      | G#4:6 E4:2 r:8                | r:2 A4:2 C#5:2 C#5:4 E5:2 C#5:4 | B4:12 r:4                 |
    r:2 C#5:2 E5:2 E5:4 F#5:2 E5:4      | C#5:6 A4:2 r:4 B4:2 C#5:2     | D#5:4 C#5:2 B4:4 F#4:4 r:2      | E4:10 r:6                  `);
  // Down in the low strings, for steep places.
  const RUTS = tune(`
    C#4:3 C#4:1 E4:2 G#4:4 F#4:2 E4:4   | C#4:6 r:2 B3:2 C#4:6          | E4:3 E4:1 A4:2 C#5:4 B4:2 A4:4  | F#4:8 D#4:4 r:4            |
    C#4:3 C#4:1 E4:2 G#4:4 F#4:2 E4:4   | G#4:6 r:2 F#4:2 G#4:6         | A4:4 F#4:4 D4:4 F#4:4           | B3:4 D#4:4 F#4:6 r:2       `);
  // The steel guitar's own song: long notes, every one slid into.
  const SKYLINE = tune(`
    B4:12 C#5:4 | D#5:16       | E5:12 C#5:4 | D#5:8 F#5:8 |
    G#5:12 F#5:4 | E5:16       | C#5:8 A4:8  | B4:12 r:4   `);
  // A shout from one tailgate and the answer from the next.
  const SPUR = tune(`
    C#5:2 E5:2 A5:4 r:8 | r:8 E5:2 F#5:2 E5:2 C#5:2 | B4:2 E5:2 G#5:4 r:8 | r:8 B4:2 C#5:2 B4:2 G#4:2 |
    C#5:2 E5:2 A5:4 B5:2 A5:2 F#5:2 E5:2 | F#5:2 E5:2 C#5:4 A4:4 r:4 | D#5:2 F#5:2 B5:4 A5:2 F#5:2 D#5:4 | F#5:8 r:8 `);
  // Fingers running, for dodging.
  const SKIP = tune(`
    E5:2 G#5:2 B4:2 E5:2 F#5:2 G#5:2 E5:4 | C#5:2 B4:2 G#4:2 B4:2 E5:4 r:4 | A4:2 C#5:2 E5:2 A5:2 G#5:2 F#5:2 E5:4 | F#5:2 E5:2 C#5:2 A4:2 C#5:4 r:4 |
    E5:2 G#5:2 B4:2 E5:2 F#5:2 G#5:2 E5:4 | G#5:2 B5:2 G#5:2 E5:2 B4:4 r:4  | B4:2 D#5:2 F#5:2 A5:2 B5:2 A5:2 F#5:4  | D#5:2 C#5:2 B4:2 D#5:2 F#5:4 r:4 `);
  const LADDER = tune('A4:4 C#5:4 E5:8 | B4:4 D#5:4 F#5:8 | C#5:4 E5:4 G#5:8 | D#5:4 F#5:4 B5:8');

  // The train: brushes never stop, soft on the sixteenths and leaning on the off-beats, with the backbeat on top.
  const GROOVES = {
    train: kit({
      kick: '9.......8....... | 9.......8.....5.', snare: '..5.9.5...5.9.5. | ..5.9.5...5.9.55', ghost: '34.3.4.334.3.4.3 | 34.3.4.334.3.4.3', rim: '................ | ................',
      hat:  '....7.......7... | ....7.......7...', ride: '6...4...6...4... | 6...4...6...4...', open: '................ | ................', tamb: '....7.......7... | ....7.......7...', swish: '................ | ................',
    }),
    // Downhill: more weight on the front of everything.
    highball: kit({
      kick: '9...6...9...6... | 9...6...9...6.6.', snare: '..6.9.6...6.9.6. | ..6.9.6...6.9.99', ghost: '44.4.4.444.4.4.4 | 44.4.4.444.4.4..', rim: '................ | ................',
      hat:  '....8.......8... | ....8.......8...', ride: '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.5.', open: '................ | ..............5.', tamb: '6.4.8.4.6.4.8.4. | 6.4.8.4.6.4.8.4.', swish: '................ | ................',
    }),
    // Cross-stick and two feet.
    porch: kit({
      kick: '9.......7....... | 9.......7.....4.', rim: '....8.......8... | ....8.......8..4', snare: '................ | ................', ghost: '..3...3...3...3. | ..3...3...3...33',
      hat:  '....5.......5... | ....5.......5...', swish: '7...7...7...7... | 7...7...7...7...', ride: '................ | ................', tamb: '................ | ................', open: '................ | ................',
    }),
    half: kit({
      kick: '9............... | 9.........6.....', snare: '........9....... | ........9.......', ghost: '................ | ................', swish: '7...7...7...7... | 7...7...7...7...',
      ride: '7...5...7...5... | 7...5...7...5...', hat: '................ | ................', rim: '................ | ................', tamb: '........6....... | ........6.......',
    }),
    rest: kit({ swish: '6...6...6...6... | 6...6...6...6...', kick: '6............... | 6...............', rim: '....5.......5... | ....5.......5...' }),
  };
  const FILLS = [
    kit({ kick: '9.......9.......', snare: '....9.....9.9999', ghost: '..55..55........', hat: '....7...........' }),
    kit({ kick: '9.......9.......', snare: '....9...........', high: '........9.99....', low: '............9.99', hat: '....7...........' }),
    kit({ kick: '9...9...9...9...', snare: '..9...9...9.9.99', ghost: '................', low: '................', hat: '................' }),
    kit({ kick: '9...............', snare: '....9...........', high: '......8.8.......', low: '..........8.8.8.', hat: '................' }),
  ];

  const low = [note('E1'), note('G2')];
  const PARTS = {
    // The flat-top, down on the beats and back up between them.
    boomchick: { on: 'acdown', chord: true, vel: 0.95, release: 0.05, bars: strum('6---8-..6---8-.. | 6---8-..6---8---') },
    upstroke:  { on: 'acup', chord: true, vel: 0.8, release: 0.04, need: 0.15, bars: strum('......6-......6- | ......6-....4.6-') },
    lazy:      { on: 'acdown', chord: true, vel: 0.75, release: 0.2, bars: strum('7-------5-----4- | 7-------5-------') },
    ring:      { on: 'acdown', chord: true, vel: 0.7, release: 0.3, bars: strum('6--------------- ') },
    two:       { on: 'upright', low, vel: 0.95, release: 0.06, bars: walk('R-----..5-----.. | R-----..5---6-n-') },
    stroll:    { on: 'upright', low, vel: 0.95, release: 0.05, bars: walk('R---5---R---5--- | R---5---R-3-5-n-') },
    boogie:    { on: 'upright', low, vel: 0.95, release: 0.04, bars: walk('R-3-5-6-8-6-5-3- | R-3-5-6-7-6-5-n-') },
    held:      { on: 'upright', low, vel: 0.8, release: 0.12, bars: walk('R-------5------- | R-------5---3-n-') },
    // Snapped with the heel of the hand on the bridge.
    chicken:   { on: 'chick', from: note('E4'), vel: 0.6, release: 0.02, need: 0.4, sway: 0.35, bars: pick('..1...2...1...23 | ..1...2...3.2.1.') },
    cluck:     { on: 'chick', from: note('E4'), vel: 0.65, release: 0.02, need: 0.1, bars: pick('0.12..3.0.12.43. | 0.12..3.5.4.321.') },
    swell:     { on: 'swell', chord: true, vel: 0.9, release: 0.25, attack: 0.05, need: 0.3, bars: strum('7--------------- ') },
    sigh:      { on: 'swell', chord: true, vel: 0.8, release: 0.3, bars: strum('6--------------- ') },
  };
  const need = { ...NODRUMS, swish: NEVER, tamb: NEVER, high: NEVER, low: NEVER };
  const twang = (score, o) => ({ score, on: 'twang', vel: 0.85, ...o }), steel = (score, o) => ({ score, on: 'pedal', vel: 0.8, ...o }), bari = (score, o) => ({ score, on: 'bari', vel: 0.85, ...o });
  const SECTIONS = {
    title: { chords: list('E Gs A B Cs A Fs B'), groove: 'rest', parts: list('lazy held'), need: { ...need, swish: 0 }, takes: [[steel(SKYLINE)], [twang(SKYLINE, { down: 12, vel: 0.65 })], [steel(SKYLINE, { vel: 0.7 }), bari(SKYLINE, { down: 12, vel: 0.35 })]], then: 'title' },
    intro: { chords: list('E E A B'), groove: 'train', parts: list('cluck'), need: { ...need, ghost: 0, snare: 0, cluck: 0 }, takes: [[bari(RUTS, { vel: 0.5, from: 32 })], [twang(GRAVEL, { vel: 0.7 })]], lanes: { drum: [900, 2200, 5000, 10000, 16000], riff: [700, 1600, 3500, 7000, 12000] }, then: 'build' },
    dropin: { chords: list('E B7'), groove: 'train', parts: list('cluck'), need: { ...need, ghost: 0, snare: 0, cluck: 0 }, takes: [[]], lanes: { drum: [1500, 5000, 15000], riff: [900, 3500, 12000] }, then: 'build' },
    build: { chords: list('A B7'), groove: 'train', parts: list('upstroke stroll'), need: { kick: 0, snare: 0, ghost: 0, hat: 0, upstroke: 0, tamb: NEVER }, takes: [[]], lanes: { drum: [4000, 9000, 18000], riff: [2500, 6000, 14000] }, gap: true, then: null },
    fall: { chords: list('E A E B E A B7 E'), groove: 'train', parts: list('boomchick upstroke stroll swell'), drop: true, takes: [[twang(DUSTY)], [twang(DUSTY), steel(DUSTY, { down: 12, vel: 0.45, need: 'more' })], [steel(DUSTY, { to: 64 }), twang(DUSTY, { from: 64 })]] },
    sunrise: { chords: list('E E A E Cs A B E'), groove: 'train', parts: list('boomchick upstroke two chicken'), drop: true, takes: [[twang(GRAVEL)], [bari(GRAVEL), steel(SKYLINE, { vel: 0.4, need: 'more' })], [twang(GRAVEL, { to: 64 }), twang(GRAVEL, { up: 12, from: 64, vel: 0.65 })]] },
    couloir: { chords: list('Cs Cs A B Cs Cs D B'), groove: 'highball', parts: list('boomchick boogie'), drop: true, dark: true, takes: [[bari(RUTS)], [bari(RUTS), twang(RUTS, { up: 12, vel: 0.5, need: 'more' })], [twang(RUTS, { up: 12 })]] },
    boulders: { chords: list('E E A A E E B B7'), groove: 'highball', parts: list('upstroke boogie chicken'), drop: true, takes: [[twang(SKIP)], [bari(SKIP, { down: 12 }), steel(SKYLINE, { vel: 0.45 })], [twang(SKIP, { to: 64 }), bari(SKIP, { from: 64, down: 12 })]] },
    gully: { chords: list('A A E E A A B B7'), groove: 'highball', parts: list('boomchick stroll swell'), drop: true, takes: [[twang(SPUR)], [bari(SPUR, { down: 12, to: 64 }), steel(SPUR, { from: 64 })], [twang(SPUR), bari(SPUR, { down: 12, need: 'more' })]] },
    glades: { chords: list('E Gs A B Cs A Fs B7'), groove: 'porch', parts: list('lazy two cluck'), drop: true, takes: [[steel(SKYLINE)], [twang(GRAVEL, { to: 64 }), steel(SKYLINE, { from: 64 })], []] },
    open: { chords: list('E Gs A B Cs A Fs B'), groove: 'half', parts: list('ring held sigh'), takes: [[], [steel(SKYLINE, { vel: 0.65 })]] },
    climb: { chords: list('A B Cs B7'), groove: 'highball', parts: list('upstroke boogie'), takes: [[twang(LADDER), steel(LADDER, { down: 12, need: 'kick' })]] },
    glory: { chords: list('E A E B E A B7 E'), groove: 'highball', parts: list('boomchick upstroke boogie swell'), need: { more: 0, tamb: 0.3 }, drop: true, takes: [[twang(DUSTY), steel(DUSTY, { down: 12, vel: 0.55 })], [twang(DUSTY), bari(DUSTY, { down: 12, vel: 0.6 })]] },
    snowed: { chords: list('Cs A'), parts: list('ring sigh'), need, takes: [[]], then: 'snowed' },
    dig: { chords: list('A B'), groove: 'train', parts: list('cluck two'), need: { kick: 0, snare: 0, ghost: 0, cluck: 0, tamb: NEVER, ride: NEVER }, takes: [[]], lanes: { drum: [800, 3000, 15000], riff: [600, 2400, 12000] }, gap: true, then: null },
    summit: { chords: list('B7 E'), parts: list('ring sigh held'), need, takes: [[]], then: 'results' },
    results: { chords: list('E A E B Cs A B E'), groove: 'porch', parts: list('lazy two sigh'), need: { ...need, swish: 0, kick: 0, rim: 0 }, takes: [[steel(DUSTY, { vel: 0.55 })], [twang(GRAVEL, { vel: 0.6 })], []], then: 'results' },
  };

  // A flat-top's six strings for any chord: root and fifth in the bass, the chord on top, one after the other as a hand crosses them.
  const flattop = (up) => ({ strum: true, len: 1.6, ch: 2, make(p, c) {
    const root = 40 + (c.bass - 40 + 120) % 12, all = [root, c.five - c.bass + root, ...c.pad], strings = up ? all.slice(2).reverse() : all;
    const body = p.hp(110, 0.6, p.peak(210, 1, 3, p.peak(3200, 0.7, 4, p.lp(8500, 0.4))));
    strings.forEach((m, i) => string(p, hz(m), p.pan((up ? 0.65 : -0.65) + (m - root) / 90, body), { len: 1.6, v: up ? 0.4 : i < 2 ? 0.6 : 0.45, when: i * (up ? 0.008 : 0.012) + p.r() * 0.003, ring: 1.8, dull: 0.3, pick: 0.85, at: 0.14, cut: 1.55 }));
  } });
  // A solid body through a bright little amplifier, with the slap of one tape echo. The string is pushed up into its note.
  const solid = (p, f, { len, bright, echo }) => {
    const amp = p.hp(150, 0.6, p.peak(2700, 0.9, bright, p.peak(500, 1, -3, p.lp(6200, 0.6, p.drive(1.6)))));
    for (const [when, v, side] of [[0, 0.9, -0.3], [0.112, echo, 0.8]]) {
      const s = string(p, f, p.pan(side, amp), { len, v, when, ring: 2.6, dull: 0.18, pick: 0.95, at: 0.07, cut: len - when - 0.02 });
      p.curve(s.playbackRate, [[0, 0.972], [when + 0.001, 0.972], [when + 0.055, 1]]);
    }
  };
  // One bar of a steel: a clean, reedy tone that arrives from below and shakes once it has settled.
  const bar = (p, f, to, { from, when, glide, len, v, swell }) => {
    const slide = [[0, f * from], [when, f * from], [when + glide, f]], env = [[0, 0], [swell, v], [swell + 0.4, v * 0.8], [len - 0.25, v * 0.55], [len - 0.02, 0]];
    for (const [type, a, cents] of [['triangle', 0.8, -3], ['sawtooth', 0.22, 4]]) {
      const o = p.osc(type, slide, env.map(([t, x]) => [t, x * a]), to, cents);
      p.osc('sine', 5.3, [[0, 0.0001], [when + glide, 0.0001], [when + glide + 0.35, 10], [len, 10]], o.detune);
    }
    p.osc('sine', slide.map(([t, x]) => [t, x * 2]), env.map(([t, x]) => [t, x * 0.18]), to, 2);
  };

  return {
    BPM: 109, ROLL: 0.12, LAZY: 0.08, SHIFT: 2, HOME: 'E', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['swish', 'tamb', 'high', 'low'],
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['fall', 'sunrise', 'fall', 'open'], 'The gully': ['gully', 'sunrise', 'gully', 'open'], 'Boulder field': ['boulders', 'fall', 'couloir', 'open'],
      Couloir: ['couloir', 'open', 'couloir', 'fall'], 'The throat': ['couloir', 'boulders'], Glades: ['glades', 'sunrise', 'gully', 'open'], 'The creek': ['glades', 'open', 'sunrise'], Deadfall: ['glades', 'couloir', 'sunrise'],
      'Big timber': ['sunrise', 'glades', 'fall', 'open'], 'Dark timber': ['couloir', 'glades', 'open', 'sunrise'], 'Left and right': ['boulders', 'gully', 'boulders', 'open'], Zigzag: ['boulders', 'couloir', 'boulders', 'fall'],
      'The roots': ['gully', 'open', 'glades'], 'Root canal': ['gully', 'couloir', 'gully'], Windfall: ['glades', 'fall', 'boulders'], 'Close timber': ['boulders', 'fall', 'glades', 'couloir'], 'Breathing space': ['open', 'glades', 'sunrise'],
      'The split': ['boulders', 'fall', 'couloir'], 'The squeeze': ['couloir', 'boulders', 'couloir'], Matchsticks: ['couloir', 'boulders', 'sunrise', 'boulders'],
      'Terrain park': ['fall', 'boulders', 'gully', 'sunrise'], 'Jib yard': ['boulders', 'sunrise', 'gully'], 'The pipe': ['gully', 'open', 'gully'], 'Kicker line': ['fall', 'gully', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'boulders', 'sunrise'], 'Rail garden': ['sunrise', 'gully', 'open'], 'Jump line': ['fall', 'boulders', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'glades'], other: ['fall', 'sunrise', 'gully', 'glades', 'boulders', 'open'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, swish: 0, kick: 0.05, rim: 0.1, ghost: 0.14, snare: 0.22, hat: 0.3, open: 0.55, tamb: 0.55, ride: 0.72, high: 0.2, low: 0.2, more: 0.6 },
    BARE: true, CALM: true, PUMP: 0.1, ECHO: 3, GAIN: 1.8, LATE: { rim: 0.004 },
    HOW: { twang: { hold: 1.15, release: 0.07 }, bari: { hold: 1.2, release: 0.09 }, pedal: { hold: 1, release: 0.14 } },
    FADER: { impact: -13, crash: -17 },
    DESK: {
      kick: [-9.5, 'drums', 0, 0], snare: [-12, 'drums', -17, 0], ghost: [-19, 'drums', -20, 0], rim: [-13, 'drums', -14, 0], hat: [-18, 'drums', 0, 0], open: [-19, 'drums', 0, 0], ride: [-21, 'drums', -20, 0],
      swish: [-18, 'drums', -18, 0], tamb: [-20, 'drums', -18, 0], high: [-12, 'drums', -16, 0], low: [-11, 'drums', -16, 0],
      acdown: [-12, 'riff', -18, 0], acup: [-15, 'riff', -18, 0], upright: [-10.5, 'bass', 0, 0],
      twang: [-10.5, 'tape', -14, -18], bari: [-10.5, 'tape', -14, -18], chick: [-14, 'riff', -16, -20], pedal: [-13, 'tape', -9, -12], swell: [-17, 'pad', -9, -14],
    },
    RECIPES: {
      acdown: flattop(false),
      acup: flattop(true),
      twang: { ...pitched([52, 57, 62, 67, 72, 77, 82, 87], 1.8, (p, f) => solid(p, f, { len: 1.8, bright: 6, echo: 0.3 })), ch: 2 },
      // The same guitar with longer strings.
      bari: { ...pitched([47, 52, 57, 62, 67, 72, 77], 2, (p, f) => solid(p, f, { len: 2, bright: 4, echo: 0.25 })), ch: 2 },
      chick: pitched([64, 69, 74, 79, 84], 0.3, (p, f) => { string(p, f, p.hp(260, 0.6, p.peak(1900, 1.2, 7, p.lp(5200, 0.6, p.drive(1.8)))), { len: 0.3, ring: 0.45, dull: 0.6, pick: 1, at: 0.06, cut: 0.26 }); }),
      pedal: pitched([59, 64, 69, 74, 79, 84], 3.2, (p, f) => {
        bar(p, f, p.hp(200, 0.5, p.lp(3800, 0.5, p.peak(900, 0.8, 3))), { from: 2 ** (-2 / 12), when: 0.05, glide: 0.19, len: 3.2, v: 0.5, swell: 0.07 });
      }),
      // Three strings held under a volume pedal, of which one is bent up into the chord late: the sound of the whole instrument.
      swell: { strum: true, len: 2.6, ch: 2, make(p, c) {
        c.pad.slice(1).forEach((m, i) => bar(p, hz(m + (i === 2 ? 0 : 12)), p.hp(250, 0.5, p.lp(3200, 0.5, p.pan((i - 1) * 0.6))),
          { from: i === 1 ? 2 ** (-2 / 12) : 0.995, when: i === 1 ? 0.55 : 0.02, glide: i === 1 ? 0.3 : 0.1, len: 2.6, v: 0.26, swell: 0.45 }));
      } },
      upright: pitched([28, 33, 38, 43], 1.4, (p, f) => {
        const out = p.lp(1800, 0.5, p.drive(1.3, p.hp(34, 0.6)));
        string(p, f, p.peak(110, 0.9, 4, out), { len: 1.4, v: 0.8, ring: 1.7, dull: 0.75, pick: 0.35, at: 0.2, cut: 1.35 });
        p.osc('sine', f, [[0, 0], [0.008, 0.6], [0.35, 0.3], [1.35, 0]], out);
        p.noise([[0, 0], [0.001, 0.12], [0.014, 0]], p.bp(1300, 0.8, out)); // the string slapping the neck
      }),
      kick: shot(0.32, (p) => {
        const bus = p.drive(1.4);
        p.osc('sine', [[0, 190], [0.014, 100], [0.06, 68], [0.25, 52]], [[0, 0], [0.002, 1], [0.07, 0.7], [0.29, 0]], bus); p.noise([[0, 0], [0.001, 0.3], [0.014, 0]], p.bp(2200, 0.7, bus));
        p.noise([[0, 0], [0.004, 0.08], [0.2, 0]], p.lp(700, 0.5, p.room(0.2, bus)));
      }),
      // Wires under a brush: a soft knock on the head and a longer spread of bristles.
      snare: { variants: 3, ...shot(0.45, (p) => {
        const bus = p.hp(140, 0.6, p.drive(1.5)), k = p.r.range(0.97, 1.03), wires = p.hp(1500, 0.5, p.lp(10000, 0.4, bus));
        p.osc('triangle', [[0, 290 * k], [0.012, 205 * k], [0.12, 188 * k]], [[0, 0], [0.002, 0.7], [0.05, 0.3], [0.15, 0]], bus);
        p.noise([[0, 0], [0.003, 1.6], [0.03, 0.8], [0.12, 0.35], [0.26, 0]], wires, 'pink'); p.noise([[0, 0], [0.001, 0.7], [0.02, 0]], p.bp(3200, 0.7, bus));
        p.noise([[0, 0], [0.005, 0.25], [0.3, 0]], p.bp(1600, 0.4, p.room(0.35, bus)));
      }, 2) },
      ghost: { variants: 4, ...shot(0.11, (p) => {
        p.noise([[0, 0], [0.005, p.r.range(0.6, 0.9)], [0.025, 0.3], [0.09, 0]], p.hp(1800, 0.5, p.lp(7500, 0.5)), 'pink');
        p.osc('triangle', 200, [[0, 0], [0.002, 0.18], [0.04, 0]]);
      }) },
      // The brush drawn round the head, once a beat.
      swish: { variants: 3, ...shot(0.5, (p) => {
        for (const side of [-0.45, 0.45]) p.noise([[0, 0], [0.16 + 0.04 * p.r(), 0.7], [0.3, 0.35], [0.47, 0]], p.bp([[0, p.r.range(2300, 2900)], [0.45, p.r.range(4300, 5300)]], 0.8, p.pan(side)));
      }, 2) },
      rim: { variants: 2, ...shot(0.16, (p) => { const out = p.hp(300, 0.5, p.drive(1.5)); p.osc('triangle', [[0, 1500], [0.008, 1440]], [[0, 0], [0.0006, 0.7], [0.028, 0]], out); p.osc('sine', 460, [[0, 0], [0.0006, 0.7], [0.06, 0]], out); p.noise([[0, 0], [0.0006, 0.45], [0.04, 0]], p.bp(2300, 0.8, p.room(0.14, out))); }) },
      hat: { variants: 3, ...shot(0.07, (p) => { const out = p.hp(5600, 0.7, p.lp(11000, 0.4)); p.metal(p.r.range(360, 390), [[0, 0], [0.002, 0.5], [0.03, 0]], out); p.noise([[0, 0], [0.002, 0.7], [0.06, 0]], out); }) },
      tamb: { variants: 3, ...shot(0.18, (p) => { const out = p.hp(5000, 0.6, p.lp(12000, 0.4)); for (const when of [0, 0.014, 0.03]) { p.at = when; p.noise([[0, 0], [0.001, 0.7], [0.1, 0]], p.bp(p.r.range(6800, 8400), 3, out)); } p.at = 0; }) },
      high: tom(190, -0.35), low: tom(112, 0.4),
    },
  };
  function tom(f, side) {
    return shot(0.45, (p) => {
      const bus = p.drive(1.4, p.pan(side));
      p.osc('sine', [[0, f * 1.5], [0.025, f * 1.1], [0.3, f]], [[0, 0], [0.002, 1], [0.1, 0.5], [0.38, 0]], bus); p.noise([[0, 0], [0.001, 0.4], [0.02, 0.08], [0.06, 0]], p.bp(1600, 0.7, bus));
      p.noise([[0, 0], [0.003, 0.12], [0.28, 0]], p.bp(650, 0.5, p.room(0.35, bus)));
    }, 2);
  }
};
