// High Summit: the mountain as a film would score it. Low strings that never stop walking, horns with the whole range to themselves,
// kettle drums and a choir for when it goes quiet. D minor, opening into F major on the way home. 134.
import { string } from './strings.js';

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk, pick }) => {
  const CHORDS = {
    Dm: chord('D2',  'A3 D4 F4 A4 D5'),
    Bb: chord('A#1', 'A#3 D4 F4 A#4 D5'),
    F:  chord('F1',  'A3 C4 F4 A4 C5'),
    C:  chord('C2',  'G3 C4 E4 G4 C5'),
    Gm: chord('G1',  'A#3 D4 G4 A#4 D5'),
    Am: chord('A1',  'A3 C4 E4 A4 C5'),
    A:  chord('A1',  'A3 C#4 E4 A4 C#5'),    // the one that leads home to D minor
    Eb: chord('D#2', 'G3 A#3 D#4 G4 A#4'),   // a half step over home: the ground under a cliff
  };

  // The hero, in the minor while there is still a way to go: a fifth up, and hold on.
  const CLIMBER = tune(`
    D5:6 A5:6 G5:2 F5:2 | F5:8 D5:4 A#4:4 | C5:6 F5:6 G5:2 A5:2  | G5:12 E5:4 |
    D5:6 A5:6 A#5:2 C6:2 | D6:8 A#5:4 F5:4 | G5:6 A#5:6 A5:2 G5:2 | A5:12 C#5:4 `);
  // Its second theme: the same word said three times, each time from higher up.
  const CHARGE = tune(`
    D5:3 D5:3 F5:2 A5:8  | G5:3 F5:3 E5:2 D5:8 | F5:3 F5:3 A5:2 C6:8 | A#5:3 A5:3 G5:2 F5:8 |
    G5:3 G5:3 A#5:2 D6:8 | F6:4 D6:4 A#5:8     | E6:6 C#6:2 A5:8     | E5:4 A5:4 C#6:8      `);
  // Over the trees, the first time the major key shows.
  const DAWN = tune(`
    F5:8 D5:4 F5:4  | A5:12 G5:2 F5:2 | G5:8 E5:8 | F5:12 D5:4 |
    A#5:8 A5:4 F5:4 | C6:12 A5:4      | A#5:8 D6:8 | C6:16     `);
  // The whole valley at once: the widest steps in the song.
  const HERO = tune(`
    C5:4 F5:12 | G5:10 E5:2 G5:4 | A5:12 F5:4     | A#5:8 D6:8 |
    C6:12 A5:4 | G5:8 C6:8       | D6:10 C6:2 A#5:4 | C6:8 E6:8 `);
  // One horn a long way off.
  const FARAWAY = tune(`
    D5:8 A5:8 | F5:16 | C5:8 F5:8 | E5:16 | D5:8 G5:8 | F5:12 E5:4 | D5:8 F5:8 | E5:8 C#5:8 `);
  const PLATEAU = tune(`
    F5:16 | D5:8 F5:8 | A5:16 | G5:8 F5:8 | A#5:16 | D6:8 A#5:8 | G5:16 | E5:16 `);
  // Down the narrows: short words from the brass.
  const NARROWS = tune(`
    D4:3 D4:1 F4:4 E4:2 F4:2 D4:4    | A4:6 G4:2 F4:4 D4:4 | D#4:3 D#4:1 G4:4 F4:2 G4:2 D#4:4 | A#4:6 G4:2 D#4:8 |
    D5:3 D5:1 F5:4 E5:2 F5:2 D5:4    | A5:6 G5:2 F5:4 D5:4 | F4:4 A#4:4 D5:8                  | C#5:8 E5:8       `);
  // Call across the gully, and leave room for the gates to answer.
  const ECHOES = tune(`
    G4:2 A#4:2 D5:4 r:8 | D5:2 C5:2 A#4:4 r:8 | A4:2 D5:2 F5:4 r:8           | F5:2 E5:2 D5:4 r:8 |
    A#4:2 D5:2 F5:4 r:8 | C5:2 E5:2 G5:4 r:8  | D5:2 F5:2 A5:4 r:4 G5:2 F5:2 | E5:4 C#5:4 A4:8    `);
  const ROCKFALL = tune(`
    D5:3 D5:3 A4:2 r:2 D5:2 F5:4 | E5:3 E5:3 C5:2 r:2 E5:2 G5:4 | D5:3 D5:3 A#4:2 r:2 D5:2 F5:4  | E5:3 E5:3 C#5:2 r:2 C#5:2 A4:4 |
    A5:3 A5:3 F5:2 r:2 A5:2 D6:4 | G5:3 G5:3 E5:2 r:2 G5:2 C6:4 | A#5:3 A#5:3 G5:2 r:2 D5:2 G5:4 | A5:4 E5:4 C#5:8                `);
  // Between the trees: the strings sing and the drums tiptoe.
  const PINES = tune(`
    A5:8 G5:4 F5:4  | E5:12 C5:4 | D5:8 F5:4 A#5:4 | A5:12 r:4 |
    A#5:8 A5:4 G5:4 | F5:12 D5:4 | F5:8 D5:8       | E5:8 G5:8 `);
  // Step by step to the big jump.
  const LADDER = tune('G4:4 A#4:4 D5:8 | A4:4 C#5:4 E5:8 | A#4:4 D5:4 F5:8 | C5:4 E5:4 G5:8');

  // Two bars each. The big drum keeps the walk, the taikos gallop over it, the field drum answers.
  const GROOVES = {
    step: kit({
      kick:  '9.........6..... | 9.......7.......', taiko: '9..5..6.8..5.... | 9..5..6.8..5.767', tom: '......6.......6. | ......6.....6.6.', snare: '....6.......6... | ....6.......6.45',
      hat:   '4.3.4.3.4.3.4.3. | 4.3.4.3.4.3.4.33', ride: '................ | ........5.......', open: '................ | ............4...',
    }),
    march: kit({
      kick:  '9.......9....... | 9.......9.....7.', taiko: '9.....7.9...7... | 9.....7.9..77.77', tom: '....5.......5... | ....5.......5...', snare: '....7..34...7..3 | ....7..34...7.55',
      ghost: '..3...3...3..... | ..3...3...3.....', rim: '..............5. | ..........5...5.',
    }),
    gallop: kit({
      kick:  '9.....8...7..... | 9.....8...7...6.', taiko: '9.67..9.67..9.67 | 9.67..9.67..9967', tom: '....6.......6... | ....6.......6...', snare: '............7... | ....5.......7...',
      hat:   '5.335.335.335.33 | 5.335.335.335.33', open: '................ | ..............4.',
    }),
    jag: kit({
      kick:  '9.....9.....7... | 9.....9.....7...', taiko: '9..9..6.9..9..6. | 9..9..6.9.9.9.9.', tom: '...6..6....6..6. | ...6..6....6....', snare: '....7.......7... | ....7.......7..5',
      rim:   '..5....5..5..... | ..5....5..5.....', hat: '................ | ................',
    }),
    soft: kit({
      kick: '7............... | 6.........5.....', taiko: '..........4..... | ......4...4.....', rim: '....5.......5... | ....5.......5..4', hat: '3.2.3.2.3.2.3.2. | 3.2.3.2.3.2.3.2.', ride: '........5....... | ................',
    }),
    half: kit({ kick: '9............... | 9...........6...', taiko: '........9....... | ........9.....57', tom: '......5......5.. | ......5.........', snare: '........7....... | ........7.......', ride: '....4.......4... | ....4.......4...' }),
    rest: kit({ kick: '6............... | 5...............', rim: '............4... | ........4...4...', ride: '........4....... | ................' }),
  };
  const FILLS = [
    kit({ kick: '9.......9.......', taiko: '9...9...9.9.9999', tom: '................', snare: '....6.......6789' }),
    kit({ kick: '9...............', taiko: '9..9..9.........', tom: '..........99.999', snare: '................' }),
    kit({ kick: '9.......9.......', snare: '3333444455667789', taiko: '9.......9.......', tom: '................' }),
    kit({ kick: '9...............', taiko: '9...........9.99', tom: '......7.....7...', snare: '....6...........' }),
  ];

  const low = [note('D2'), note('C#3')], from = note('D4');
  const PARTS = {
    // The low strings, each with a walk of a few bars so that it is not the same bar over and over.
    gallop: { on: 'spicc', low, vel: 0.95, need: 0.05, bars: walk('R.RRR.RRR.RRR.RR | R.RRR.RRR.5.558. | R.RRR.RRR.RRR.RR | R.RR8.RR5.553.nn') },
    march:  { on: 'spicc', low, vel: 0.95, need: 0.05, bars: walk('RRR.RRR.RRR.RRR. | RRR.RRR.RRR.55n. | RRR.RRR.RRR.RRR. | RRR.RRR.888.55n.') },
    jag:    { on: 'spicc', low, vel: 0.95, need: 0.05, bars: walk('R.RR.RR.R.RR.RR. | R.RR.RR.R.RR.5n. | R.RR.RR.R.RR.RR. | R.88.55.R.RR.5n.') },
    trot:   { on: 'spicc', low, vel: 0.9, need: 0.05, bars: walk('R...R.R.5...5.5. | R...R.R.8...5.n.') },
    high:   { on: 'spicc', from, vel: 0.5, need: 0.4, sway: 0.5, bars: pick('0.1.2.1.0.1.2.1. | 0.1.2.1.3.2.1.2. | 0.2.1.3.2.4.3.5. | 5.4.3.2.4.3.2.1.') },
    bed:    { on: 'basses', low, vel: 0.9, attack: 0.08, release: 0.15, bars: walk('R--------------- ') },
    stride: { on: 'basses', low, vel: 0.9, release: 0.1, bars: walk('R-------5------- | R-------R---5-n-') },
    // Kettle drums, tuned to wherever the basses are.
    timp:   { on: 'timp', low, vel: 0.9, need: 0.15, bars: walk('R.......R.....5. | R.......5...R.RR | R.......R.....5. | R...R...5.R.RRRR') },
    toll:   { on: 'timp', low, vel: 0.6, bars: walk('R............... | ........R.......') },
    roll:   { on: 'timp', low, vel: 0.7, bars: walk('R.R.R.R.RRRRRRRR') },
    swell:  { on: 'brass', chord: true, vel: 0.95, need: 0.1, attack: 0.3, release: 0.2, bars: strum('7--------------- ') },
    punch:  { on: 'stab', chord: true, vel: 0.95, need: 0.3, release: 0.06, bars: strum('9..........8.9.. | 9.....7......... | 9..........8.9.. | 9..7..9.........') },
    choir:  { on: 'choir', chord: true, vel: 0.9, attack: 0.35, tail: 0.25, release: 0.25, bars: strum('7--------------- ') },
    harp:   { on: 'harp', from, vel: 0.7, tail: 0.6, release: 0.3, sway: 0.45, bars: pick('0.2.3.5.4.3.2.3. | 0.1.3.4.6.4.3.1.') },
  };

  const need = { ...NODRUMS, taiko: NEVER, tom: NEVER };
  const horn = (score, o) => ({ score, on: 'horns', vel: 0.85, ...o }), violins = (score, o) => ({ score, on: 'strs', vel: 0.7, ...o }), more = { need: 'more' };
  const SECTIONS = {
    title: { chords: list('Dm Bb F C Gm Dm Bb A'), parts: list('choir bed harp toll'), need: { ...need, toll: 0 }, takes: [[horn(FARAWAY, { vel: 0.65 })], [violins(FARAWAY, { vel: 0.6 }), horn(FARAWAY, { down: 12, vel: 0.4 })]], then: 'title' },
    // The low strings start alone behind the ridge, and everything else arrives.
    intro: { chords: list('Dm Dm Bb C'), groove: 'half', parts: list('march bed roll'), need: { ...need, march: 0, roll: NEVER }, takes: [[horn(FARAWAY, { to: 64, vel: 0.6 })]], lanes: { drum: [700, 1400, 3000, 6000, 12000], riff: [350, 700, 1500, 3200, 7000], pad: [600, 900, 1500, 2400, 3600] }, then: 'build' },
    dropin: { chords: list('Bb C'), groove: 'march', parts: list('march bed'), need: { ...need, march: 0, taiko: 0 }, takes: [[]], lanes: { drum: [900, 3000, 12000], riff: [500, 1600, 6000], pad: [800, 1600, 3200] }, then: 'build' },
    build: { chords: list('Gm Bb A A'), groove: 'march', parts: list('march roll swell'), need: { kick: 0, taiko: 0, snare: 0.1, tom: NEVER, march: 0, roll: 0, swell: 0 }, takes: [[]], lanes: { drum: [2500, 5000, 9000, 14000, 18000], riff: [1200, 2400, 4800, 9000, 16000], pad: [1500, 2300, 3300, 4600, 6000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('Dm Bb F C Dm Bb Gm A'), groove: 'step', parts: list('gallop timp high punch'), drop: true, takes: [[horn(CLIMBER)], [horn(CLIMBER), violins(CLIMBER, { vel: 0.5, ...more })], [violins(CLIMBER), horn(CLIMBER, { down: 12, from: 64, vel: 0.6 })]] },
    charge: { chords: list('Dm Dm F F Gm Bb A A'), groove: 'gallop', parts: list('trot stride timp high swell'), drop: true, takes: [[horn(CHARGE)], [violins(CHARGE, { vel: 0.85 }), horn(CHARGE, { down: 12, vel: 0.55, ...more })], [horn(CHARGE, { from: 64 })]] },
    sunrise: { chords: list('Bb F C Dm Bb F Gm C'), groove: 'step', parts: list('gallop bed swell'), drop: true, takes: [[horn(DAWN)], [violins(DAWN, { vel: 0.85 }), horn(DAWN, { down: 12, vel: 0.5 })]] },
    couloir: { chords: list('Dm Dm Eb Eb Dm Dm Bb A'), groove: 'march', parts: list('march timp punch'), drop: true, dark: true, takes: [[horn(NARROWS)], [horn(NARROWS), violins(NARROWS, { up: 12, vel: 0.45, ...more })], []] },
    boulders: { chords: list('Dm C Bb A Dm C Gm A'), groove: 'jag', parts: list('jag timp punch'), drop: true, takes: [[horn(ROCKFALL)], [violins(ROCKFALL, { vel: 0.8 })], [horn(ROCKFALL), violins(ROCKFALL, { vel: 0.45, from: 64, ...more })]] },
    gully: { chords: list('Gm Gm Dm Dm Bb C Dm A'), groove: 'gallop', parts: list('trot stride high'), drop: true, takes: [[horn(ECHOES, { sway: 0.6 })], [violins(ECHOES, { sway: 0.7 }), horn(ECHOES, { down: 12, vel: 0.45, ...more })]] },
    glades: { chords: list('F Am Bb F Gm Dm Bb C'), groove: 'soft', parts: list('trot harp bed'), need: { trot: 0.2 }, drop: true, takes: [[violins(PINES, { vel: 0.75 })], [horn(PINES, { vel: 0.6, down: 12 })], []] },
    open: { chords: list('Bb Bb F F Gm Gm C C'), groove: 'half', parts: list('choir stride harp'), takes: [[], [horn(PLATEAU, { vel: 0.6 })], [violins(PLATEAU, { vel: 0.5 })]] },
    // Nobody but the choir and the basses: the long look down before the next face.
    vigil: { chords: list('Dm Bb F C Gm Dm Bb A'), groove: 'soft', parts: list('choir bed toll high'), need: { kick: NEVER, high: 0.55 }, takes: [[horn(FARAWAY, { from: 64, vel: 0.5 })], [], [violins(FARAWAY, { vel: 0.45 })]] },
    climb: { chords: list('Gm A Bb C'), groove: 'march', parts: list('march roll swell high'), need: { high: 0.2 }, riser: 2, takes: [[horn(LADDER), violins(LADDER, { up: 12, to: 48, need: 'kick', vel: 0.5 })]] },
    glory: { chords: list('F C Dm Bb F C Bb C'), groove: 'step', parts: list('gallop stride timp high swell choir'), drop: true, need: { more: 0, high: 0.2, tom: 0.2, choir: 0.3 }, takes: [[horn(HERO), violins(HERO, { vel: 0.6 })], [violins(HERO, { vel: 0.85 }), horn(HERO, { down: 12, vel: 0.65 })]] },
    snowed: { chords: list('Dm Gm'), parts: list('choir toll'), need: { ...need, choir: 0, toll: 0 }, takes: [[]], lanes: { pad: [500, 700, 900] }, then: 'snowed' },
    dig: { chords: list('Bb C'), groove: 'march', parts: list('trot roll'), need: { kick: 0, taiko: 0, snare: 0, tom: NEVER, rim: NEVER, trot: 0, roll: 0 }, takes: [[]], lanes: { drum: [500, 2500, 14000], riff: [350, 1500, 9000], pad: [900, 1800, 3400] }, gap: true, then: null },
    summit: { chords: list('Bb C'), parts: list('swell choir bed roll'), need: { ...need, swell: 0, choir: 0, roll: 0 }, takes: [[horn(tune('D6:16 E6:16')), violins(tune('F5:16 G5:16'))]], then: 'results' },
    results: { chords: list('F C Dm Bb F C Bb C'), groove: 'rest', parts: list('choir bed harp'), need: { ...need, kick: 0, rim: 0, ride: 0 }, takes: [[horn(HERO, { vel: 0.55, down: 12 })], [violins(HERO, { vel: 0.45 })], []], then: 'results' },
  };

  return {
    BPM: 134, SHIFT: 3, HOME: 'Dm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['taiko', 'tom'], RIPE: [3, 8], TURN: 4,
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades', 'open'], 'Summit bowl': ['fall', 'sunrise', 'charge', 'open'], 'The gully': ['gully', 'charge', 'gully', 'vigil'], 'Boulder field': ['boulders', 'fall', 'boulders', 'vigil'],
      Couloir: ['couloir', 'vigil', 'couloir', 'charge'], 'The throat': ['couloir', 'boulders'], Glades: ['glades', 'sunrise', 'glades', 'fall'], 'The creek': ['glades', 'open', 'sunrise'], Deadfall: ['glades', 'boulders', 'fall'],
      'Big timber': ['glades', 'open', 'sunrise', 'fall'], 'Dark timber': ['glades', 'vigil', 'couloir', 'glades'], 'Left and right': ['boulders', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'boulders', 'gully', 'charge'],
      'The roots': ['gully', 'vigil', 'gully'], 'Root canal': ['gully', 'charge', 'gully'], Windfall: ['glades', 'fall', 'glades'], 'Close timber': ['boulders', 'glades', 'charge'], 'Breathing space': ['open', 'sunrise', 'vigil'],
      'The split': ['boulders', 'fall', 'couloir'], 'The squeeze': ['couloir', 'boulders', 'couloir'], Matchsticks: ['couloir', 'charge', 'boulders'],
      'Terrain park': ['sunrise', 'charge', 'fall', 'gully'], 'Jib yard': ['gully', 'charge', 'sunrise'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['charge', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'charge', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['sunrise', 'gully', 'open'], 'Jump line': ['fall', 'charge', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['vigil', 'open'], other: ['fall', 'sunrise', 'charge', 'vigil', 'glades', 'boulders', 'open'],
    },
    NEED: { ...NEED, choir: 0, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, kick: 0.1, taiko: 0.15, snare: 0.3, tom: 0.45, hat: 0.3, rim: 0.2, ghost: 0.45, open: 0.55, ride: 0.6, more: 0.62 },
    PUMP: 0.15, ECHO: 3, GAIN: 0, LATE: { tom: 0.004 },
    HOW: { horns: { hold: 0.97, release: 0.09 }, strs: { hold: 1.02, release: 0.16 } },
    FADER: { pad: -13, voice: -15, impact: -9, crash: -15 },
    DESK: {
      kick: [-10.5, 'drums', -16, 0], taiko: [-10, 'drums', -12, 0], tom: [-13, 'drums', -12, 0], snare: [-11, 'drums', -12, 0], ghost: [-21, 'drums', -14, 0], rim: [-18, 'drums', -12, 0], hat: [-17, 'drums', -20, 0], open: [-15, 'drums', -12, 0], ride: [-18, 'drums', -12, 0], crash: [-14, 'drums', -12, 0],
      timp: [-14.5, 'drums', -13, 0], spicc: [-11.5, 'riff', -17, 0], basses: [-17, 'riffBass', -22, 0],
      horns: [-10.5, 'tape', -9, -18], strs: [-12, 'tape', -8, -18], harp: [-13, 'tape', -8, -12],
      brass: [-12, 'riff', -10, 0], stab: [-11, 'riff', -11, 0], choir: [-12, 'pad', -6, 0],
    },
    RECIPES: {
      // Cellos and basses off the string: a few players who never quite agree, and the scrape of the bow before each note.
      spicc: { ...pitched([38, 43, 48, 55, 62, 69, 76], 0.7, (p, f) => {
        const env = [[0, 0], [0.012, 0.32], [0.09, 0.17], [0.4, 0.07], [0.68, 0]];
        for (const [side, cents] of [[-0.9, -11], [0, 2], [0.9, 9]]) {
          const out = p.lp([[0, f * 4], [0.02, Math.min(7500, f * 30)], [0.12, Math.min(4200, f * 14)], [0.68, f * 4]], 0.9, p.pan(side));
          p.osc('sawtooth', f, env, out, cents);
          p.osc('sawtooth', f * 2, env.map(([t, v]) => [t, v * 0.3]), out, -cents);
        }
        p.osc('sine', f, [[0, 0], [0.008, 0.26], [0.2, 0.12], [0.6, 0]]);
        p.noise([[0, 0], [0.004, 0.9], [0.06, 0]], p.bp(Math.min(5000, f * 22), 0.7));
      }), ch: 2 },
      basses: { ...pitched([38, 43, 48], 4.2, (p, f) => {
        for (const [side, cents] of [[-0.45, -8], [0.45, 7]]) {
          const out = p.lp([[0, f * 3], [0.3, f * 7], [4, f * 5]], 0.7, p.pan(side));
          p.osc('sawtooth', f, [[0, 0], [0.09, 0.26], [3.9, 0.22], [4.2, 0]], out, cents);
        }
        p.osc('sine', f, [[0, 0], [0.06, 0.45], [3.9, 0.4], [4.2, 0]]);
      }), ch: 2 },
      // Four horns in two corners: the bell opens as they lean in, and the shake comes once the note has settled.
      horns: { ...pitched([52, 57, 62, 67, 72, 77, 82, 87], 3.2, (p, f) => {
        for (const side of [-0.5, 0.5]) {
          const out = p.lp([[0, f * 1.6], [0.11, Math.min(8000, f * 8)], [0.6, Math.min(6500, f * 5.5)], [3, Math.min(5000, f * 4.2)]], 0.9, p.hp(120, 0.5, p.pan(side * 1.6)));
          for (const [late, cents, v] of [[0, -6 + side * 3, 0.26], [0.014, 7 + side * 3, 0.22]]) {
            p.at = late;
            const o = p.osc('sawtooth', f, [[0, 0], [0.05, v], [0.3, v * 0.8], [3.1, v * 0.72], [3.18, 0]], out, cents);
            p.osc('sine', 5.1 + side * 0.4, [[0, 0.0001], [0.3, 0.0001], [0.7, 8], [3, 8]], o.detune);
          }
          p.at = 0;
          p.osc('sine', f, [[0, 0], [0.04, 0.18], [3.1, 0.14], [3.18, 0]], p.pan(side));
        }
        p.noise([[0, 0], [0.015, 0.14], [0.09, 0]], p.bp(f * 2.5, 1.6));
      }), ch: 2 },
      // Violins, a whole desk of them.
      strs: { ...pitched([60, 65, 70, 75, 80, 85, 90], 3.2, (p, f) => {
        for (const side of [-1, 1]) {
          const out = p.lp(Math.min(10000, f * 11), 0.6, p.hp(220, 0.5, p.pan(side)));
          for (const [cents, rate] of [[-13, 5.4], [1, 6.1], [12, 5.7]]) {
            const o = p.osc('sawtooth', f, [[0, 0], [0.08, 0.14], [3.1, 0.12], [3.18, 0]], out, cents + side * 2);
            p.osc('sine', rate + side * 0.3, 7, o.detune);
          }
        }
      }), ch: 2 },
      harp: { ...pitched([55, 62, 67, 74, 79], 2, (p, f) => {
        for (const side of [-0.5, 0.5]) string(p, f * (1 + side * 0.0014), p.hp(120, 0.5, p.pan(side)), { len: 2, v: 0.6, when: side > 0 ? 0.01 : 0, ring: 2.2, dull: 0.4, pick: 0.35, at: 0.28, cut: 1.95 });
      }), ch: 2 },
      // The swell: trombones under horns, all getting louder at once, which is what a film does before it shows you the drop.
      brass: { strum: true, len: 2.6, ch: 2, make(p, c) {
        for (const side of [-0.7, 0.7]) {
          const out = p.lp([[0, 350], [0.9, 2800], [1.5, 3200], [2.5, 1400]], 0.8, p.hp(110, 0.5, p.pan(side)));
          [c.bass + 12, ...c.pad.slice(0, 4)].forEach((m, i) => {
            for (const d of [-7, 6]) p.osc('sawtooth', hz(m), [[0, 0], [0.06, 0.05], [1.3, 0.14], [2.2, 0.1], [2.58, 0]], out, d + side * 3 + i);
          });
        }
      } },
      stab: { strum: true, len: 0.55, ch: 2, make(p, c) {
        for (const side of [-0.7, 0.7]) {
          const out = p.lp([[0, 600], [0.025, 4200], [0.2, 1700], [0.54, 800]], 0.8, p.hp(130, 0.5, p.pan(side)));
          [c.bass + 12, ...c.pad].forEach((m, i) => {
            for (const d of [-8, 7]) p.osc('sawtooth', hz(m), [[0, 0], [0.014, 0.14], [0.16, 0.08], [0.54, 0]], out, d + side * 3 + i);
          });
        }
      } },
      // An "ah" from a gallery: slightly unsteady voices through the three rings of an open mouth.
      choir: { strum: true, len: 3, ch: 2, make(p, c) {
        for (const side of [-1, 1]) {
          const out = p.pan(side), mouth = p.amp(1);
          for (const [f, q, v] of [[720, 5, 2.2], [1140, 7, 1.4], [2800, 9, 0.4], [380, 1.5, 0.7]]) mouth.connect(p.bp(f * (1 + side * 0.02), q, p.amp(v, out)));
          c.pad.slice(0, 4).forEach((m, i) => {
            for (const [cents, rate] of [[-11, 4.6], [9, 5.3]]) {
              const o = p.osc('sawtooth', hz(m), [[0, 0], [0.25, 0.09], [2.8, 0.08], [2.98, 0]], mouth, cents + side * 4 + i);
              p.osc('sine', rate + i * 0.17 + side * 0.2, 11, o.detune);
            }
          });
          p.noise([[0, 0], [0.4, 0.05], [2.8, 0.04], [2.98, 0]], mouth, 'pink');
        }
      } },
      // A copper bowl with a skin on it: the note sags a hair after the mallet, and two more ring above it out of tune.
      timp: pitched([38, 43, 48], 1.8, (p, f) => {
        const out = p.drive(1.3);
        for (const [k, v, d] of [[1, 1, 1.7], [1.5, 0.45, 1], [1.98, 0.28, 0.7], [2.44, 0.14, 0.4]]) p.osc('sine', [[0, f * k * 1.07], [0.07, f * k]], [[0, 0], [0.004, v], [d * 0.3, v * 0.4], [d, 0]], out);
        p.noise([[0, 0], [0.002, 0.7], [0.04, 0]], p.lp(1100, 0.6, out), 'pink');
      }),
      // The bass drum of an orchestra: slow to stop.
      kick: shot(0.9, (p) => {
        const bus = p.drive(1.5);
        p.osc('sine', [[0, 150], [0.03, 72], [0.2, 52], [0.85, 46]], [[0, 0], [0.003, 1], [0.18, 0.6], [0.88, 0]], bus);
        p.noise([[0, 0], [0.002, 0.7], [0.05, 0.1], [0.2, 0]], p.lp(600, 0.6, bus), 'pink');
      }),
      taiko: { variants: 3, ...shot(0.8, (p) => {
        const k = p.r.range(0.96, 1.04), gate = p.amp(1), room = p.room(0.6, p.amp(0.35)), bus = p.drive(1.7, gate);
        gate.connect(room);
        p.osc('sine', [[0, 230 * k], [0.02, 120 * k], [0.12, 84 * k], [0.6, 76 * k]], [[0, 0], [0.002, 1], [0.1, 0.55], [0.55, 0]], bus);
        p.osc('triangle', [[0, 310 * k], [0.03, 165 * k]], [[0, 0], [0.002, 0.4], [0.18, 0]], bus);
        p.noise([[0, 0], [0.001, 1.2], [0.015, 0.3], [0.09, 0]], p.bp(1500 * k, 0.6, bus));
      }, 2) },
      tom: { variants: 3, ...shot(0.45, (p) => {
        const k = p.r.range(0.95, 1.05), out = p.pan(0.35), bus = p.drive(1.5, out);
        p.osc('sine', [[0, 330 * k], [0.015, 185 * k], [0.3, 140 * k]], [[0, 0], [0.002, 1], [0.08, 0.45], [0.4, 0]], bus);
        p.noise([[0, 0], [0.001, 0.9], [0.02, 0.2], [0.08, 0]], p.bp(2400 * k, 0.7, bus));
      }, 2) },
      // A field drum with the snares on, played with sticks and no hurry.
      snare: { variants: 3, ...shot(0.35, (p) => {
        const bus = p.drive(1.5), k = p.r.range(0.97, 1.03);
        p.osc('triangle', [[0, 270 * k], [0.02, 190 * k]], [[0, 0], [0.001, 0.8], [0.1, 0]], bus);
        p.noise([[0, 0], [0.001, 1.6], [0.03, 0.8], [0.12, 0.3], [0.32, 0]], p.hp(1500, 0.5, p.lp(8000, 0.4, bus)), 'pink');
        p.noise([[0, 0], [0.003, 0.2], [0.3, 0]], p.bp(2000, 0.5, p.room(0.4, bus)));
      }, 2) },
      ghost: shot(0.12, (p) => { p.noise([[0, 0], [0.002, 0.8], [0.03, 0.3], [0.1, 0]], p.hp(1800, 0.5, p.lp(6000, 0.5))); }),
      rim: shot(0.12, (p) => { p.osc('triangle', [[0, 900], [0.02, 820]], [[0, 0], [0.001, 0.7], [0.04, 0]]); p.noise([[0, 0], [0.001, 0.6], [0.025, 0]], p.bp(2200, 1.4)); }),
      hat: { variants: 3, ...shot(0.1, (p) => { p.noise([[0, 0], [0.015, 0.6], [0.09, 0]], p.hp(5200, 0.6, p.lp(11000, 0.5))); }) },
      // A cymbal rolled with soft sticks: it comes up and goes away.
      open: shot(1.4, (p) => {
        for (const side of [-0.7, 0.7]) { const out = p.hp(4200, 0.5, p.lp(11000, 0.4, p.pan(side))); p.noise([[0, 0], [0.7, 0.7], [1.35, 0]], out); p.metal(p.r.range(310, 360), [[0, 0], [0.7, 0.4], [1.35, 0]], out); }
      }, 2),
      ride: shot(1.2, (p) => { for (const [f, v] of [[2637, 0.3], [4186, 0.18], [6644, 0.08]]) p.osc('sine', f, [[0, 0], [0.001, v], [1.15, 0]], p.pan(0.4)); }, 2),
      // Two plates clapped together.
      crash: shot(2.8, (p) => {
        for (const side of [-0.85, 0.85]) {
          const out = p.hp(2600, 0.5, p.lp(11500, 0.4, p.pan(side)));
          p.noise([[0, 0], [0.008, 0.9], [0.25, 0.45], [2.7, 0]], out);
          p.metal(p.r.range(270, 320), [[0, 0], [0.008, 0.7], [0.5, 0.3], [2.4, 0]], out);
        }
      }, 2),
    },
  };
};
