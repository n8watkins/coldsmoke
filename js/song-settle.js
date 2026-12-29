// Settling Snow: a cold bell with one sad leap in it, and bass drums that slide about underneath. F minor, 142. The clap comes when it should, and the next time a beat late: snow settles when it likes.
import band from './band-whumpf.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, NEED, walk, pick } = words;
  const CHORDS = {
    Fm: chord('F1',  'G#3 C4 D#4 G4'),    // Fm9
    Db: chord('C#2', 'G#3 C4 D#4 F4'),    // Dbmaj9
    Bm: chord('A#1', 'G#3 C#4 F4 C5'),    // Bbm9
    C7: chord('C2',  'A#3 E4 G4 C5'),     // the one that wants to go home
    Eb: chord('D#2', 'A#3 C4 G4 A#4'),    // Eb6
    Et: chord('D#2', 'G3 A#3 C#4 F4'),    // Eb9, on its way to Ab
    Ab: chord('G#1', 'G3 C4 D#4 A#4'),    // Abmaj9
    Gb: chord('F#1', 'A#3 C#4 F4 G#4'),   // Gbmaj9: the floor half a step too high
    Cm: chord('C2',  'A#3 D#4 G4 A#4'),   // Cm7
  };

  // Short, long, and a leap of a sixth, and home by the same half step every time. The floor drops under it, the tune does not notice.
  const SETTLE = tune(`
    C5:2 G#5:6 F5:2 G5:2 G#5:4   | C6:6 G5:2 G#5:8  | C5:2 G#5:6 F5:2 G5:2 G#5:4 | D#6:6 C6:2 G#5:8 |
    A#4:2 F5:6 C#5:2 D#5:2 F5:4  | G#5:6 G5:2 F5:8  | C5:2 E5:6 F5:2 G5:2 A#5:4  | C6:6 A#5:2 G5:8  `);
  // The same four chords told quicker, by somebody who has walked home in the dark before.
  const DRIFT = tune(`
    G#5:2 G5:2 F5:4 C5:4 D#5:4   | F5:8 r:2 C5:2 F5:2 G5:2      | G#5:2 G5:2 F5:4 C#5:4 D#5:4 | G#5:8 r:2 F5:2 G#5:2 C6:2 |
    C#6:2 C6:2 A#5:4 F5:4 G#5:4  | A#5:8 r:2 G#5:2 A#5:2 C#6:2  | C6:2 A#5:2 G5:4 E5:4 G5:4   | A#5:6 G5:2 C6:8            `);
  // Boulders: three, three and two, a bar of it, and the next bar belongs to whoever answers.
  const HOP = tune('C6:3 C6:3 A#5:2 G#5:3 F5:5 | r:16 | A#5:3 A#5:3 G5:2 D#5:3 G5:5 | r:16 | G#5:3 G#5:3 F5:2 C#5:3 F5:5 | r:16 | G5:3 G5:3 E5:2 C5:3 E5:5 | G5:3 A#5:3 C6:2 E6:8');
  const SKIP = tune('r:16 | r:6 C5:2 F5:3 G5:3 G#5:2 | r:16 | r:6 A#4:2 D#5:3 F5:3 G5:2 | r:16 | r:6 G#4:2 C#5:3 D#5:3 F5:2 | r:16 | r:16');
  // From the top of the cornice: down in long steps, and up again further than expected.
  const CORNICE = tune(`
    D#6:6 C#6:6 C6:4 | A#5:6 C6:2 A#5:8 | C6:6 A#5:6 G#5:4 | G5:6 G#5:2 D#5:8 |
    F5:6 G#5:6 C6:4  | A#5:6 C6:2 D#6:8 | E6:6 C6:6 A#5:4  | G5:6 A#5:2 C6:8  `);
  const TWIGS = tune(`
    F5:2 C#5:2 F5:4 r:2 G#5:2 F5:4   | D#5:2 C5:2 D#5:4 r:8 | F5:2 C#5:2 F5:4 r:2 A#5:2 G#5:4 | G5:2 D#5:2 C5:4 r:8  |
    C#5:2 F5:2 A#5:4 r:2 G#5:2 F5:4  | G#5:2 F5:2 C5:4 r:8  | C#5:2 F5:2 G#5:4 r:2 C6:2 A#5:4 | G5:2 E5:2 G5:4 C5:8 `);
  const CRACKS = tune(`
    C5:6 C5:2 D#5:4 C5:4   | C#5:6 C#5:2 F5:4 C#5:4 | C5:6 C5:2 D#5:4 G5:4 | F5:6 C#5:2 A#4:8 |
    G#4:6 G#4:2 C5:4 F5:4  | C#5:6 C#5:2 F5:4 G#5:4 | G5:6 E5:2 C5:8       | A#4:6 G4:2 C5:8  `);
  const ECHOES = tune('r:12 G5:2 C6:2 | r:12 A#5:2 G#5:2 | r:12 G5:2 C6:2 | r:12 C#6:2 A#5:2 | r:12 G#5:2 C#6:2 | r:12 A#5:2 G#5:2 | r:12 E5:2 G5:2 | r:8 A#5:2 G5:2 E5:4');
  const UNDER = tune('F4:8 G#4:8 | C5:16 | A#4:8 G#4:4 A#4:4 | G4:16 | F4:8 A#4:8 | C#5:12 C5:4 | G#4:8 G4:8 | C4:16');
  const HORIZON = tune('F5:12 G#5:4 | A#5:12 C6:4 | G#5:16 | r:4 C5:4 D#5:4 G5:4');
  const STAIRS = tune('C#5:2 F5:6 A#5:8 | D#5:2 G5:6 A#5:8 | F5:2 G#5:6 C6:8 | G5:2 A#5:6 D#6:8');
  const TOP = tune('C#5:2 F5:2 G#5:4 C#6:8 | D#5:2 G5:2 A#5:4 D#6:8');
  // The main tune once more, at the end of the day and the right way up: the same leap, but a major one.
  const SETTLED = tune(`
    D#5:2 C6:6 G#5:2 A#5:2 C6:4   | D#6:6 A#5:2 C6:8  | C5:2 G#5:6 F5:2 G#5:2 C6:4 | A#5:6 G#5:2 F5:8 |
    C#5:2 A#5:6 F5:2 G#5:2 A#5:4  | C#6:6 C6:2 A#5:8  | D#5:2 C6:6 A#5:2 G5:2 A#5:4 | G#5:16          `);

  const GROOVES = {
    // On the three, and then on the four; the hats count three, three and two underneath and do not care.
    step: kit({
      kick: '9.....7...8..... | 9..7......8...6.', clap: '........9....... | ............9...', snare: '........7....... | ............7..4', ghost: '................ | ................',
      hat:  '7..5..7.7..5.... | 7..5..7.7..5....', tri142: '..............7. | ................', run142: '................ | ............6...', open: '..........5..... | ..........5.....',
      tic:  '..3.4..3..3.4... | ..3.4..3..3.....',
    }),
    weave: kit({
      kick: '8.........6..... | 8.....5...6.....', rim: '........8....... | ........8.....4.', hat: '5...4...5...4... | 5...4...5...4...', tri142: '................ | ............5...',
      tic:  '..3...3...3...3. | ..3...3...3.....',
    }),
    steep: kit({
      kick: '9..8......9..7.. | 9..8..8...9...7.', clap: '........9....... | ........9.......', snare: '........7....... | ........7....4.5', hat: '7...6...7...6... | 7...6...7.6.....',
      tri142: '..5...5.....6... | ..5...5.........', zip142: '..............7. | ............7...', open: '..........5..... | ................',
      tic:  '.4...4...4.4.... | .4...4...4.4....',
    }),
    hop: kit({
      kick: '9..8..7......... | 9.........8..6..', clap: '........9....... | ........9.......', snare: '........7....... | ........7.......', hat: '7..7..7...7...7. | 7...7...7.7.....', rim: '................ | ..5..5.........4',
      tri142: '............6... | ......6.........', zip142: '................ | ..............7.', run142: '................ | ............6...', tic: '.3..3...3..3.... | ..34.....3......',
    }),
    half: kit({ kick: '9............... | 9.........7.....', clap: '........9....... | ........9.......', snare: '........6....... | ........6.......', hat: '6...5...6...5... | 6...5...6...5...', tri142: '................ | ..............6.', tic: '..3...3...3...3. | ..3...3...3.....' }),
    wade: kit({ kick: '8............... | 8.........5.....', rim: '........8....... | ........8.......', hat: '....4.......4... | ....4.......4.3.', tri142: '................ | ......5.........', zip142: '..............4. | ................' }),
    rest: kit({ kick: '7............... | 7.........5.....', rim: '........7....... | ........7.......', hat: '4...3...4...3... | 4...3...4...3...' }),
  };
  const FILLS = [
    kit({ kick: '9.....9.........', clap: '........9.......', snare: '........7...5678', hat: '7.5.7.5.........', tri142: '................', run142: '................', zip142: '............7...', open: '................', tic: '.3.3............' }),
    kit({ kick: '9..9............', clap: '........9...9...', snare: '......5.7.5.7.88', hat: '7.5.............', tri142: '................', run142: '....8...........', zip142: '................', open: '................', tic: '................' }),
    kit({ kick: '9.........9.9...', clap: '........9.......', snare: '........7.......', hat: '7.5.7.5.........', tri142: '................', run142: '............9...', zip142: '................', open: '................', tic: '.3.3............' }),
  ];

  const low = [note('E1'), note('E2')], bass = { low, vel: 0.95, release: 0.025 }, voices = [0, 1, 2];
  const PARTS = {
    under:  { ...bass, on: 'long', bars: walk('R-----R---...... | R--R--5---...... | R-----R---...... | R--R--R-....8-n-') },
    slide:  { ...bass, on: 'rise', bars: walk('..........R----- | ................') },
    plunge: { ...bass, on: 'dive', bars: walk('................ | ..........R----- | ................ | ........R---....') },
    creep:  { ...bass, on: 'long', bars: walk('R---------...... | R---------....n-') },
    stamp:  { ...bass, on: 'long', bars: walk('R--R--......R--- | R--R--R---......') },
    swoop:  { ...bass, on: 'dive', bars: walk('......R-----.... | ..........R-----') },
    hop:    { ...bass, on: 'long', bars: walk('R--R--R-........ | R-----.......... | R--R--R-........ | R--5--R-........') },
    skid:   { ...bass, on: 'dive', bars: walk('................ | ..........R----- | ................ | ..........n-----') },
    sink:   { ...bass, on: 'dive', bars: walk('R-----------.... | ................') },
    swim:   { ...bass, on: 'rise', bars: walk('................ | R---------......') },
    deep:   { ...bass, on: 'long', vel: 0.8, bars: walk('R--------------- | R---------------') },
    drip:   { on: 'gut', from: note('F4'), vel: 0.6, need: 0.45, sway: 0.4, bars: pick('......1......... | ..........2.1.0. | ......0......... | ..........1.2.3.') },
    patter: { on: 'gut', from: note('F4'), vel: 0.5, need: 0.45, sway: 0.5, bars: pick('..2..1..0..2..1. | ..3..2..1..0..1.') },
    drops:  { on: 'gut', from: note('G#4'), vel: 0.6, sway: 0.6, bars: pick('3..1..2.....0... | ..2..1....3.....') },
    spark:  { on: 'tine', from: note('C6'), vel: 0.2, need: 0.7, sway: 0.7, bars: pick('..2.1.0...1.2... | ....0.1.2...1.0.') },
    ...Object.fromEntries(voices.map((i) => [`hum${i}`, { on: 'hum', from: note('G#3'), vel: 0.5, need: 0.35, attack: 0.12, release: 0.16, pan: (i - 1) * 0.4, bars: pick(`${i}---------------`) }])),
  };
  const need = { ...NODRUMS, clap: NEVER, tic: NEVER, tri142: NEVER, run142: NEVER, zip142: NEVER }, choir = { hum0: 0, hum1: 0, hum2: 0 };
  const parts = (s) => list(s).flatMap((n) => (n === 'hum' ? voices.map((i) => n + i) : n));
  const bell = (score, o) => ({ score, on: 'tine', vel: 0.85, ...o }), gut = (score, o) => ({ score, on: 'gut', vel: 0.9, ...o }), hum = (score, o) => ({ score, on: 'hum', vel: 1.2, ...o });
  const SECTIONS = {
    title: { chords: list('Fm Fm Db Db Bm Bm C7 C7'), parts: parts('deep hum drops'), need: { ...need, ...choir }, takes: [[bell(SETTLE, { vel: 0.7 })], [hum(SETTLE, { down: 12 }), bell(SETTLE, { vel: 0.6, from: 64 })], [bell(DRIFT, { vel: 0.7 })]], then: 'title' },
    intro: { chords: list('Db Db C7 C7'), groove: 'step', parts: parts('creep hum'), need: { ...need, ...choir, hat: 0, tri142: 0 }, takes: [[bell(SETTLE, { from: 32, at: -32, to: 64 })]], lanes: { drum: [500, 900, 1700, 3600, 8000], riff: [500, 800, 1300, 2200, 4000] }, then: 'build' },
    dropin: { chords: list('Db C7'), groove: 'step', parts: parts('creep hum'), need: { ...need, ...choir, hat: 0, tri142: 0 }, takes: [[bell(SETTLE, { from: 48, to: 64, at: -48 }), bell(SETTLE, { from: 112, at: -96 })]], lanes: { drum: [700, 2200, 8000], riff: [600, 1500, 4000] }, then: 'build' },
    build: { chords: list('Bm C7'), groove: 'steep', parts: parts('creep hum'), need: { ...choir, hat: 0, kick: NEVER, clap: NEVER, snare: 0, tri142: 0 }, takes: [[]], lanes: { drum: [3000, 9000, 18000], riff: [1500, 3000, 9000] }, gap: true, then: null },
    fall: { chords: list('Fm Fm Db Db Bm Bm C7 C7'), groove: 'step', parts: parts('under slide plunge drip spark hum'), drop: true, takes: [[bell(SETTLE)], [bell(SETTLE), hum(SETTLE, { down: 12, from: 64, need: 'more' })], [bell(DRIFT), hum(DRIFT, { down: 12, from: 64, need: 'more' })], [gut(SETTLE, { to: 64 }), bell(SETTLE, { from: 64 })]] },
    sunrise: { chords: list('Gb Ab Db Eb Bm Db C7 C7'), groove: 'step', parts: parts('stamp swoop patter spark'), drop: true, takes: [[hum(CORNICE, { down: 12 }), bell(CORNICE, { vel: 0.7 })], [hum(CORNICE, { down: 12 }), bell(CORNICE)], [gut(CORNICE, { down: 12, to: 64 }), hum(CORNICE, { down: 12, from: 64 }), bell(CORNICE, { from: 64 })]] },
    boulders: { chords: list('Fm Fm Eb Eb Db Db C7 C7'), groove: 'hop', parts: parts('hop skid hum spark'), drop: true, takes: [[bell(HOP), gut(SKIP)], [bell(HOP), gut(HOP, { down: 12 }), hum(SKIP)], [gut(HOP), bell(SKIP)]] },
    glades: { chords: list('Bm Fm Bm Fm Gb Db Bm C7'), groove: 'weave', parts: parts('creep hum spark'), drop: true, takes: [[gut(TWIGS)], [gut(TWIGS), bell(TWIGS, { vel: 0.4, from: 64 })], [hum(TWIGS, { down: 12 }), gut(TWIGS, { from: 64 })]] },
    creek: { chords: list('Db Db Ab Ab Bm Bm Fm C7'), groove: 'wade', parts: parts('sink swim drops'), drop: true, takes: [[hum(UNDER, { vel: 1.8 })], [hum(UNDER, { vel: 1.8 }), bell(UNDER, { vel: 0.4 })], [gut(UNDER, { up: 12 }), hum(UNDER, { vel: 1.4, from: 64 })]] },
    couloir: { chords: list('Fm Db Cm Bm Db Bm C7 C7'), groove: 'steep', parts: parts('stamp swoop hum drip'), drop: true, dark: true, takes: [[bell(CRACKS)], [bell(CRACKS), gut(CRACKS, { down: 12 })], [hum(CRACKS), gut(ECHOES)], [bell(CRACKS), gut(ECHOES, { vel: 0.6 })]] },
    open: { chords: list('Db Eb Fm Fm'), groove: 'half', parts: parts('deep drops hum'), takes: [[bell(HORIZON, { vel: 0.6 }), hum(HORIZON, { down: 12 })], [gut(HORIZON), hum(HORIZON, { down: 12, from: 32 })], [bell(SETTLE, { to: 16 }), hum(HORIZON, { down: 12, from: 16 }), gut(HORIZON, { vel: 0.6, from: 32 })]] },
    climb: { chords: list('Bm Cm Db Eb'), groove: 'steep', parts: parts('stamp hum'), need: { ...choir, run142: 0 }, takes: [[bell(STAIRS), hum(STAIRS, { down: 12 })]] },
    glory: { chords: list('Db Ab Fm Fm Bm Db C7 C7'), groove: 'step', parts: parts('under slide plunge patter spark hum'), drop: true, need: { ...choir, spark: 0.4, more: 0.2 }, takes: [[bell(SETTLE), hum(SETTLE, { down: 12 })]] },
    snowed: { chords: list('Bm Fm'), parts: parts('hum'), need: { ...need, ...choir }, takes: [[]], lanes: { riff: [400, 600, 900] }, then: 'snowed' },
    dig: { chords: list('Bm C7'), groove: 'half', parts: parts('creep hum'), need: { ...choir, hat: 0, kick: 0, clap: 0, snare: 0 }, takes: [[]], lanes: { drum: [500, 2200, 14000], riff: [500, 1500, 6000] }, gap: true, then: null },
    summit: { chords: list('Db Eb'), parts: parts('deep hum'), need: { ...need, ...choir }, takes: [[bell(TOP), hum(TOP, { down: 12 })]], then: 'results' },
    results: { chords: list('Ab Ab Db Db Bm Et Et Ab'), groove: 'rest', parts: parts('deep hum drops'), need: { ...need, ...choir, hat: 0, kick: 0, rim: 0 }, takes: [[bell(SETTLED, { vel: 0.8 })], [gut(SETTLED)]], then: 'results' },
  };

  return {
    ...band(words, 'long rise dive kick clap snare rim hat open tic tri142 run142 zip142 tine gut hum'),
    BPM: 142, SHIFT: -6, HOME: 'Fm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {},
    NUDGE: kit({ kick: '9..7....8.....6.', run142: '........7.......', tri142: '......7.........', open: '................', hat: '7..5............', tic: '..3.4...........' }), // no clap in it: whoever is late stays late
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['fall', 'sunrise', 'boulders', 'open'], 'The gully': ['creek', 'boulders', 'open', 'fall'], 'Boulder field': ['boulders', 'fall', 'couloir'],
      Couloir: ['couloir', 'open', 'boulders', 'sunrise'], 'The throat': ['couloir', 'boulders'], Glades: ['glades', 'open', 'fall', 'sunrise'], 'The creek': ['creek', 'glades', 'open'], Deadfall: ['boulders', 'glades', 'couloir'],
      'Big timber': ['glades', 'creek', 'fall', 'sunrise'], 'Dark timber': ['glades', 'couloir', 'creek', 'glades'], 'Left and right': ['boulders', 'glades', 'fall'], Zigzag: ['couloir', 'boulders', 'couloir'],
      'The roots': ['creek', 'glades', 'sunrise'], 'Root canal': ['couloir', 'creek', 'boulders'], Windfall: ['glades', 'fall', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall'], 'The squeeze': ['couloir', 'boulders', 'couloir'], Matchsticks: ['boulders', 'couloir', 'fall'],
      'Terrain park': ['sunrise', 'boulders', 'fall', 'couloir'], 'Jib yard': ['boulders', 'fall', 'sunrise'], 'The pipe': ['creek', 'open', 'sunrise'], 'Kicker line': ['boulders', 'sunrise', 'fall'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['couloir', 'creek', 'boulders', 'fall'], 'The bowl': ['open', 'sunrise', 'creek'], 'Rail garden': ['sunrise', 'glades', 'open'], 'Jump line': ['fall', 'boulders', 'creek', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'glades', 'boulders', 'open', 'creek', 'couloir'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, hat: 0.05, kick: 0.1, clap: 0.12, snare: 0.14, rim: 0.1, ghost: NEVER, tic: 0.5, tri142: 0.35, run142: 0.42, zip142: 0.42, open: 0.5, ride: NEVER, more: 0.62 },
    PUMP: 0.35, ECHO: 3, GAIN: 2.4,
  };
};
