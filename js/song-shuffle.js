// Lift Line Shuffle: nine o'clock, four hundred people, one chair. Small steps, a stop, small steps. C with a flat seventh, 112, and nobody in a hurry.
import band, { beats, steps, faders } from './band-drop.js';

const BPM = 112, LAZY = 0.28;

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, shot, pitched, strum, walk } = words, { wail, ...drop } = band(words), { wee, woo, twang, tok, chop, ...PLAYED } = drop.RECIPES; // the siren has the morning off, and the guitar is still in the car
  // Seventh, third, sixth, ninth: chords with their hat on one side.
  const CHORDS = {
    C:  chord('C2', 'A#3 E4 A4 D5'), Cs: chord('C2', 'A#3 E4 G4 D#5'), Eb: chord('D#2', 'G3 C#4 F4 A#4'), Dm: chord('D2', 'C4 F4 A4 E5'), F:  chord('F1', 'A3 D#4 G4 C5'),
    Gm: chord('G1', 'A#3 F4 A4 D5'), G:  chord('G1', 'B3 F4 A4 D5'),   Ab: chord('G#1', 'F#3 C4 D#4 A#4'), A:  chord('A1', 'G3 C#4 E4 A4'), Bb: chord('A#1', 'G3 D4 F4 C5'),
  };

  // The line moves. Lift, line, shuf-fle; then everybody stands and looks at the people in front.
  const SHUFFLE = tune(`
    E5:3 G5:3 C6:2 A#5:2 r:6 | r:2 A5:1 G5:1 E5:2 G5:4 r:6  | A5:3 C6:3 F6:2 D#6:2 r:6           | r:2 D6:1 C6:1 A5:2 C6:4 r:6 |
    E5:3 G5:3 C6:2 A#5:2 r:6 | r:2 A5:1 G5:1 E5:2 C#6:4 r:6 | D6:3 C6:3 A5:2 F5:2 r:2 F5:2 A5:2 | B5:3 D6:3 B5:2 G5:2 r:6    `);
  // Off the top of the chair, sun in the face.
  const UNLOAD = tune(`
    A5:6 C6:2 A5:4 r:4 | G5:6 A5:2 E5:4 r:4      | A#5:6 D6:2 A#5:4 r:4          | A5:3 G5:3 E5:6 r:4 |
    A5:6 C6:2 F6:4 r:4 | E6:3 D6:3 C6:6 r:4      | D6:3 C6:3 A#5:4 F5:2 A#5:2 r:2 | B5:3 A5:3 G5:6 r:4 `);
  // Somebody is trying to get past on the left.
  const SNEAK = tune(`
    C5:2 r:2 D#5:3 E5:3 C5:2 r:4 | G4:2 r:2 A#4:3 C5:5 r:4     | C#5:2 r:2 D#5:3 F5:3 D#5:2 r:4 | C5:2 r:2 A#4:3 G4:5 r:4 |
    C5:2 r:2 D#5:3 E5:3 C5:2 r:4 | G5:2 r:2 F5:3 D#5:3 C5:2 r:4 | C5:2 r:2 D#5:3 F#5:3 C5:2 r:4 | B4:2 r:2 D5:3 F5:5 r:4  `);
  const SQUIRREL = tune(`
    A5:1 C6:1 r:1 A5:3 F5:2 A5:4 r:4 | G5:1 A5:1 r:1 G5:3 F5:2 D5:4 r:4 | E5:1 G5:1 r:1 E5:3 D5:2 C5:4 r:4 | E5:2 G5:2 A5:2 C#6:4 r:6      |
    D6:1 F6:1 r:1 D6:3 C6:2 A5:4 r:4 | G5:1 B5:1 r:1 D6:3 B5:2 G5:4 r:4 | A5:2 G5:2 E5:2 G5:2 A5:4 r:4     | A#5:2 G5:2 A5:2 E5:2 C5:4 r:4 `);
  // One on the left, one on the right.
  const ELBOWS = tune(`
    A#5:1 r:1 A5:1 G5:2 r:3 D5:1 r:1 F5:1 G5:2 r:3 | A#5:1 r:1 A5:1 G5:2 r:3 E5:5 r:3                | A#5:1 r:1 A5:1 G5:2 r:3 D5:1 r:1 F5:1 G5:2 r:3 | r:2 C5:1 E5:2 G5:1 C6:2 A#5:1 G5:1 A5:4 r:2 |
    A#5:1 r:1 A5:1 G5:2 r:3 D5:1 r:1 F5:1 G5:2 r:3 | r:2 C5:1 E5:2 G5:1 C6:2 A#5:1 G5:1 C6:4 r:2     | A5:1 r:1 G5:1 F5:2 r:3 C5:1 r:1 D#5:1 F5:2 r:3 | B5:1 r:1 A5:1 G5:2 r:1 A5:2 F5:6 r:2      `);
  const BELOW = tune(`
    r:4 A#4:3 A4:3 G4:6 | r:4 A4:3 G4:3 E4:6 | r:4 A#4:3 C5:3 D5:6    | C5:4 A4:2 G4:6 r:4 |
    r:4 A4:3 C5:3 A4:6  | r:4 G4:3 A4:3 E4:6 | r:4 F4:3 G4:3 A#4:6    | B4:4 A4:2 G4:6 r:4 `);
  // The menu, and the hut afterwards: the same shuffle, half as fast, for somebody who would rather not get up again.
  const WAITING = tune(`
    E5:6 G5:6 C6:4  | A#5:2 A5:8 r:6         | F5:6 A5:6 D6:4      | C6:2 B5:6 G5:4 r:4 |
    E5:6 G5:6 C6:4  | A#5:3 A5:3 D5:6 r:4    | C6:3 A5:3 F5:6 A5:4 | B5:4 A5:4 G5:6 r:2 `);
  const ATLAST = tune('E5:3 G5:3 C6:2 A#5:2 C6:5 r:1');
  const STAIRS = tune('D5:3 F5:3 A#5:2 A5:2 r:2 F5:2 A#5:2 | E5:3 G5:3 C6:2 A#5:2 r:2 G5:2 C6:2 | F5:3 A5:3 D6:2 C6:2 r:2 A5:2 D6:2 | G5:3 B5:3 D6:4 F6:6');

  const GROOVES = {
    strut: kit({
      kick:   '9......7..9..... | 9......7..9...6.', snare: '....9.......9... | ....9.......9...', slap: '....9.......9... | ....9.......9...', boom: '9.........9..... | 9.........9.....', ghost: '..3......4.....3 | .......3.4....3.',
      hat:    '7.5.7.567.5.7.5. | 7.5.7.567.5.7.56', open: '..............6. | ......6.........', ride: '7...7...7...7... | 7...7...7...7...', tamb: '....7.......7... | ....7.......7...', pat: '..5..5....5..55. | ..5..5....5...5.', pum: '......6........6 | ......6.....6..6',
      one112: '9.......9....... | 9.......9.......', two112: '....9.......9... | ....9.......9...',
    }),
    swagger: kit({
      kick:   '9.....8.9..8.... | 9.....8.9..8..7.', snare: '....9.......9... | ....9.......9...', slap: '....9.......9... | ....9.......9..5', boom: '9.......9....... | 9.......9.......', ghost: '..3......4....3. | ..3....3.4......',
      hat:    '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.56', open: '..7...7...7...7. | ..7...7...7...7.', ride: '8...8...8...8... | 8...8...8...8...', tamb: '5.7.5.7.5.7.5.7. | 5.7.5.7.5.7.5.77', pat: '..5..5....5..55. | ..5..5....5...5.', pum: '......6........6 | ......6.....6..6',
      one112: '9.......9....... | 9.......9.......', two112: '....9.......9... | ....9.......9...',
    }),
    // Between the trees: hands instead of sticks.
    weave: kit({
      kick:   '9.........7..... | 9.........7...5.', rim: '....7.......7... | ....7.......7..5', boom: '7............... | 7...............', ghost: '.........3...... | .........3....3.', hat: '6.4.6.456.4.6.4. | 6.4.6.456.4.6.45',
      ride:   '6...6...6...6... | 6...6...6...6...', tamb: '..5...5...5...5. | ..5...5...5...5.', pat: '7..5..7..5.7..5. | 7..5..7..5.77.55', pum: '....7..6......7. | ....7..6....7...', one112: '6.......6....... | 6.......6.......', two112: '....6.......6... | ....6.......6...',
    }),
    jostle: kit({
      kick:   '9..7..9...9..... | 9..7..9...9..7..', snare: '....9.......9... | ....9.......9..6', slap: '....9.......9... | ....9.......9...', boom: '9.........9..... | 9.........9.....', ghost: '.......4.4.....3 | .......4......4.',
      hat:    '8575857585758575 | 8575857585758577', open: '................ | ......7.........', ride: '7...7...7...7... | 7...7...7...7...', tamb: '..6...6...6...6. | ..6...6...6...6.', wick: '................ | ..............9.', pat: '..5..5....5..55. | ..5..5....5...5.', pum: '......6........6 | ......6.....6..6',
      one112: '9.......9....... | 9.......9.......', two112: '....9.......9... | ....9.......9...',
    }),
    half: kit({ kick: '9.........6..... | 9.........6...5.', snare: '........9....... | ........9.......', slap: '........9....... | ........9.......', boom: '9............... | 9...............', hat: '6...4...6...4... | 6...4...6...4.4.', pat: '..4..4....4..44. | ..4..4....4...4.', pum: '......5........5 | ......5.....5..5', rub: '................ | ............8...', one112: '6............... | 6...............', two112: '........6....... | ........6.......' }),
    rest: kit({ kick: '8.........6..... | 8.........6...5.', rim: '....6.......6... | ....6.......6...', hat: '6.4.6.456.4.6.4. | 6.4.6.456.4.6.45', pat: '..4..4....4..44. | ..4..4....4...4.', pum: '......5........5 | ......5.....5..5', one112: '6.......6....... | 6.......6.......', two112: '....6.......6... | ....6.......6...' }),
    // The menu: fingers on the edge of a table.
    table: kit({ boom: '7.........7..... | 7.........7.....', pat: '7..5......5...5. | 7..5......5.7.5.', pum: '....7..6......7. | ....7..6....7...', one112: '7.......7....... | 7.......7.......' }),
  };
  const none = '................';
  const FILLS = [
    kit({ kick: '9......79.......', snare: '....9.....7.9.99', slap: '....9.......9...', ghost: '..3......4......', hat: '7.5.7.567.......', open: none, pat: '..5..5....7.7.77', pum: '......6.....7..7' }),
    kit({ kick: '9......7........', snare: '....9...........', slap: '....9...........', boom: '9...............', ghost: none, hat: '7.5.7.5.........', open: none, tamb: '....7...........', ride: '7...7...........', pat: '..5..5..........', pum: '......6.........', one112: '9...............', two112: '....9...........', wick: none, spin: '........9.......' }),
    kit({ kick: '9..9..9...9.....', snare: '......9.....9...', slap: '......9.....9...', ghost: '...........4..44', hat: '7.5.7.5.7.5.....', open: '..............7.', pat: '..5..5..7.7.777.', pum: '......6..7.....7' }),
    kit({ kick: '9......79.......', snare: '....9.......9...', slap: '....9.......9...', ghost: none, hat: '7.5.7.5.........', open: none, rub: '........9.......', wick: '............9.9.', pat: none, pum: none }),
  ];
  const NUDGE = kit({ kick: '9......7..9.....', snare: '....9.......9..7', ghost: '..3......4....4.', wick: '..........8.....' });

  const low = [note('E1'), note('C3')];
  const PARTS = {
    // Whoever plays this has one eye on the big drum: every time a foot goes down there is a note under it. `struts` goes with the strut, `strolls` with the swagger.
    struts:  { on: 'stroll', low, vel: 1, release: 0.03, bars: walk('R-.R8..7..5-6.n. | R-.R3..5..6-8.n.') },
    strolls: { on: 'stroll', low, vel: 1, release: 0.03, bars: walk('R-.R8.7.5-.67.n. | R-.R3.5.6-.58.n.') },
    skips:   { on: 'stroll', low, vel: 1, release: 0.03, bars: walk('R--5..8-R--5.7n. | R--5..8-7..5.3n.') },
    skulks:  { on: 'stroll', low, vel: 1, release: 0.03, bars: walk('R..R..R.7-8.R... | R..R..R.7-5..7n.') },
    hops:    { on: 'stroll', low, vel: 0.95, release: 0.03, bars: walk('R-..5.R-..8.7.5. | R-..5.R-..5.3.n.') },
    elbows:  { on: 'stroll', low, vel: 1, release: 0.02, bars: walk('R.R8.R7.8.5..R7. | R.R8.R7.8.5..7n.') },
    potters: { on: 'stroll', low, vel: 0.9, release: 0.05, bars: walk('R-----5-6-5---n- ') },
    leans:   { on: 'stroll', low, vel: 0.9, release: 0.06, bars: walk('R-------..5-8-6- ') },
    mumble:  { on: 'stroll', low, vel: 0.75, release: 0.03, bars: walk('R-.R8..7..5-6.n. | R-.R3..5..6-8.n.') },
    // Everybody else, for as long as the tune looks around.
    reply:   { on: 'brass', chord: true, vel: 0.85, need: 0.12, release: 0.03, bars: strum('................ | ..........8.9.9-') },
    stabs:   { on: 'organ', chord: true, vel: 0.75, need: 0.2, release: 0.02, bars: strum('9--...8.....8... | 9--...8...8.....') },
    pushes:  { on: 'organ', chord: true, vel: 0.7, need: 0.2, release: 0.02, bars: strum('......8-......8. | ......8-..8.....') },
    blows:   { on: 'brass', chord: true, vel: 0.8, need: 0.5, release: 0.04, bars: strum('9--...........9- | 9-....9-........') },
    pokes:   { on: 'brass', chord: true, vel: 0.75, need: 0.4, release: 0.03, bars: strum('9............... | ............9.99') },
    hums:    { on: 'organ', chord: true, vel: 0.65, release: 0.1, bars: strum('7-------6-------') },
  };
  const need = { ...NODRUMS, one112: NEVER, two112: NEVER, tamb: NEVER, slap: NEVER, boom: NEVER, pat: NEVER, pum: NEVER, wick: NEVER, rub: NEVER, spin: NEVER };
  const keys = (score, o) => ({ score, on: 'drawbar', vel: 0.85, ...o }), horn = (score, o) => ({ score, on: 'horn', vel: 0.85, ...o }), pipe = (score, o) => ({ score, on: 'pipe', vel: 0.85, ...o });
  const SECTIONS = {
    title: { chords: list('C A Dm G C Gm F G'), groove: 'table', parts: list('mumble hums'), need: { ...need, one112: 0, boom: 0, pat: 0, pum: 0 }, takes: [[keys(WAITING, { vel: 0.5 })], [pipe(WAITING, { vel: 0.7 })]], lanes: { drum: [1500, 1500, 1800, 2400, 1800, 1500, 1500, 1800, 2400], riff: [900, 900, 1100, 1500, 1100, 900, 900, 1100, 1500] }, then: 'title' },
    intro: { chords: list('C C F G'), groove: 'strut', parts: list('struts stabs'), need: { ...need, one112: 0, two112: 0, pat: 0, pum: 0, stabs: 0 }, takes: [[]], lanes: { drum: [500, 900, 1800, 5000, 14000], riff: [300, 500, 900, 1800, 5000] }, then: 'build' },
    dropin: { chords: list('F G'), groove: 'strut', parts: list('struts'), need: { ...need, one112: 0, two112: 0, pat: 0, pum: 0 }, takes: [[]], lanes: { drum: [700, 2500, 12000], riff: [300, 900, 4000] }, then: 'build' },
    build: { chords: list('F G'), groove: 'swagger', parts: list('skips stabs'), need: { hat: 0, kick: 0, tamb: 0, one112: 0, two112: 0, stabs: 0, snare: NEVER, slap: NEVER }, takes: [[keys(STAIRS, { from: 32, at: -32 })]], lanes: { drum: [1500, 5000, 18000], riff: [600, 2000, 12000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('C C F C C A Dm G'), groove: 'strut', parts: list('struts reply pushes'), drop: true, takes: [[keys(SHUFFLE)], [horn(SHUFFLE, { down: 12 }), keys(SHUFFLE, { vel: 0.5, need: 'more' })], [keys(SHUFFLE, { to: 64 }), pipe(SHUFFLE, { from: 64 })]] },
    sunrise: { chords: list('F C Gm C F C Bb G'), groove: 'swagger', parts: list('skips stabs blows'), drop: true, takes: [[horn(UNLOAD, { down: 12 }), keys(UNLOAD, { vel: 0.6 })], [keys(UNLOAD, { to: 64 }), horn(UNLOAD, { from: 64, down: 12 }), pipe(UNLOAD, { from: 64, vel: 0.7 })]] },
    couloir: { chords: list('Cs Cs Eb Cs Cs Cs Ab G'), groove: 'jostle', parts: list('skulks pokes'), drop: true, dark: true, takes: [[keys(SNEAK)], [horn(SNEAK)]] },
    glades: { chords: list('Dm G C A Dm G C C'), groove: 'weave', parts: list('hops pushes'), drop: true, takes: [[pipe(SQUIRREL)], [keys(SQUIRREL, { vel: 0.6 }), pipe(SQUIRREL, { vel: 0.6 })]] },
    gully: { chords: list('Gm C Gm C Gm C F G'), groove: 'jostle', parts: list('elbows pushes pokes'), drop: true, takes: [[horn(ELBOWS)], [pipe(ELBOWS), horn(ELBOWS, { down: 12, vel: 0.6 })]] },
    creek: { chords: list('Gm C Gm C F C Bb G'), groove: 'rest', parts: list('potters pushes'), drop: true, takes: [[keys(BELOW)], [pipe(BELOW, { up: 12, vel: 0.7 })]] },
    open: { chords: list('C A Dm G'), groove: 'half', parts: list('leans hums'), takes: [[], [pipe(WAITING, { to: 64, vel: 0.7 })]] },
    climb: { chords: list('Bb C Dm G'), groove: 'swagger', parts: list('skips stabs'), riser: 2, takes: [[horn(STAIRS, { down: 12 }), keys(STAIRS, { vel: 0.6 })]] },
    glory: { chords: list('C C F C C A Dm G'), groove: 'swagger', parts: list('strolls stabs reply'), drop: true, need: { more: 0, reply: 0, stabs: 0, tamb: 0.3 }, takes: [[horn(SHUFFLE, { down: 12 }), keys(SHUFFLE, { vel: 0.8 })]] },
    snowed: { chords: list('Dm A'), parts: list('hums'), need, takes: [[]], lanes: { riff: [500, 700, 900] }, then: 'snowed' },
    dig: { chords: list('Bb G'), groove: 'swagger', parts: list('skips'), need: { kick: 0, hat: 0, one112: 0, two112: 0, pat: 0, pum: 0, snare: NEVER, slap: NEVER, tamb: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [250, 900, 8000] }, gap: true, then: null },
    summit: { chords: list('C'), parts: list('hums leans'), need, takes: [[horn(ATLAST, { down: 12 }), keys(ATLAST, { vel: 0.7 })]], then: 'results' },
    results: { chords: list('C A Dm G C Gm F G'), groove: 'rest', parts: list('leans hums'), need: { ...need, hat: 0, kick: 0, rim: 0, one112: 0, two112: 0, pat: 0, pum: 0 }, takes: [[pipe(WAITING)], [keys(WAITING, { vel: 0.6 })]], then: 'results' },
  };

  return {
    ...drop, BPM, LAZY, SHIFT: 3, HOME: 'C', CHORDS, SECTIONS, GROOVES, FILLS, NUDGE, PARTS, LANES: [...drop.LANES, 'slap', 'boom', 'pat', 'pum', 'one112', 'two112'], RIPE: [2, 8], TURN: 4, PUMP: 0.5, ECHO: 3, GAIN: 0,
    WOW: [0.0009, 0.556], LATE: { snare: 0.012, slap: 0.015, rim: 0.01 }, // the hole is not quite in the middle of the record: once round takes 1.8 seconds
    PLAYLIST: {
      'Bunny slope': ['fall', 'glades', 'sunrise'], 'Summit bowl': ['fall', 'sunrise', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'gully'], 'The throat': ['couloir', 'gully'], Glades: ['glades', 'fall', 'glades', 'open'], 'The creek': ['creek', 'open', 'glades'], Deadfall: ['gully', 'glades'],
      'Big timber': ['glades', 'open', 'creek', 'sunrise'], 'Dark timber': ['creek', 'glades', 'couloir'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'couloir', 'fall'],
      'The roots': ['creek', 'gully', 'creek'], 'Root canal': ['gully', 'creek', 'gully'], Windfall: ['glades', 'gully', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'couloir'], 'The squeeze': ['couloir', 'gully', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['fall', 'gully', 'sunrise', 'open'], 'Jib yard': ['gully', 'fall', 'glades'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['gully', 'sunrise', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'couloir', 'open', 'glades', 'gully'],
    },
    HOW: { ...drop.HOW, pipe: { hold: 0.96, release: 0.05 } },
    NEED: { ...drop.NEED, one112: 0.1, two112: 0.1, slap: 0.2, boom: 0.1, pat: 0.34, pum: 0.34, rim: 0.06 },
    DESK: {
      ...faders(drop.DESK, { kick: -1.5, snare: -6, ghost: -1, hat: -5, open: -5, ride: -5, tamb: -5 }), // hands first, sticks a long way behind
      one112: [-14, 'drums', 0, 0], two112: [-14, 'drums', 0, 0], slap: [-9.5, 'drums', -15, 0], boom: [-11.5, 'drums', 0, 0], pat: [-9, 'drums', -14, 0], pum: [-8, 'drums', -14, 0],
      stroll: [-6, 'riffBass', 0, 0], pipe: [-12, 'tape', -10, -13],
    },
    RECIPES: {
      ...PLAYED,
      // A fat string, a thumb, and a filter that opens its mouth a little late, so that every note says "wow". A plain sine keeps the floor in.
      stroll: pitched([29, 34, 39, 44, 49], 1, (p, f) => {
        const a = (v) => [[0, 0], [0.004, v], [0.35, v * 0.7], [0.99, 0]], out = p.drive(1.8, p.lp(3800, 0.5)), wah = steps(p.lp([[0, f * 4], [0.05, Math.min(2600, 240 + f * 18)], [0.26, 120 + f * 5], [1, f * 3]], 11, out));
        p.osc('sawtooth', f, a(0.42), wah); p.osc('square', f * 1.003, a(0.22), wah); p.osc('sine', f, a(0.36)); p.osc('triangle', f, a(0.16)); p.noise([[0, 0], [0.001, 0.5], [0.012, 0]], p.bp(1300, 0.8, out));
      }),
      // Four pairs of mittens, never quite together.
      slap: { variants: 2, ...shot(0.24, (p) => { for (const [t, v] of [[0, 0.7], [0.009, 0.8], [0.02, 0.7], [0.031, 1]]) for (const side of [-0.5, 0.5]) p.noise([[t, 0], [t + 0.001, v], [t + 0.012, v * 0.2], [t === 0.031 ? 0.22 : t + 0.03, 0]], p.bp(p.r.range(1000, 1500), 1.1, p.hp(500, 0.6, p.pan(side))), 'white', 0.54); }, 2) },
      boom: shot(0.45, (p) => { p.osc('sine', [[0, 105], [0.04, 58], [0.4, 48]], [[0, 0], [0.003, 0.9], [0.16, 0.6], [0.44, 0]], p.drive(1.6)); }),
      // Two small drums between somebody's knees, the little one on the left.
      pat: { variants: 3, ...shot(0.2, (p) => { const f = p.r.range(345, 365), out = p.pan(-0.55); p.osc('sine', [[0, f * 1.12], [0.012, f]], [[0, 0], [0.001, 0.8], [0.06, 0.25], [0.19, 0]], out); p.noise([[0, 0], [0.0008, 0.5], [0.012, 0]], p.bp(1900, 0.9, out)); }, 2) },
      pum: { variants: 2, ...shot(0.26, (p) => { const f = p.r.range(222, 232), out = p.pan(0.55); p.osc('sine', [[0, f * 1.18], [0.016, f]], [[0, 0], [0.0015, 0.9], [0.08, 0.35], [0.25, 0]], out); p.noise([[0, 0], [0.001, 0.35], [0.01, 0]], p.bp(1200, 0.9, out)); }, 2) },
      // A wooden flute played by somebody who has just walked up: as much breath as note.
      pipe: pitched([58, 64, 70, 76, 82, 88], 1.3, (p, f) => {
        const a = (v) => [[0, 0], [0.03, v], [0.2, v * 0.85], [1.24, v * 0.7], [1.29, 0]], way = [[0, f * 0.97], [0.05, f]], out = p.lp(Math.min(7000, f * 7), 0.5), all = [p.osc('sine', way, a(0.5), out), p.osc('sine', way.map(([t, x]) => [t, x * 2]), a(0.24), out), p.osc('triangle', way, a(0.14), out)];
        for (const o of all) p.osc('sine', 5.2, [[0, 0.0001], [0.3, 0.0001], [0.6, 14], [1.3, 18]], o.detune);
        p.noise([[0, 0], [0.012, 1.1], [0.06, 0.5], [1.2, 0.35], [1.29, 0]], p.bp(f, 7, out)); p.noise([[0, 0], [0.01, 0.9], [0.05, 0.3], [1.2, 0.2], [1.29, 0]], p.bp(f * 3, 2, out));
      }),
      one112: beats(BPM, { kick: '8...8...8...8..5', ghost: '..4...3....4..3.', hat: '8.6.8.578.6.8.66' }, LAZY, { tone: 0.4 }), two112: beats(BPM, { snare: '8...8...8...8...', ghost: '...4..33..4....4', hat: '7.6.7.567.6.7.66' }, LAZY, { tone: 0.4 }),
    },
  };
};
