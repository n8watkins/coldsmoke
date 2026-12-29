// Keep Your Tips Up: what the sign at the top of the chairlift says, sung by sixteen violins. G minor, 118.
import band, { only } from './band-chair.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, strum, walk, pick } = words, chair = band(words);
  const CHORDS = {
    Gm: chord('G1',  'A#3 D4 F4 A4 D5'),    // Gm9
    C9: chord('C2',  'A#3 D4 E4 A4 D5'),    // C13: one finger moves, and the room gets lighter
    Eb: chord('D#2', 'A#3 D4 F4 G4 D5'),    // Ebmaj9
    F:  chord('F1',  'A3 D#4 G4 A4 D5'),    // F13
    Bb: chord('A#1', 'A3 D4 F4 A4 C5'),     // Bbmaj9
    Cm: chord('C2',  'A#3 D#4 G4 A#4 D5'),  // Cm9
    D7: chord('D2',  'C4 F#4 A4 C5 F5'),    // D7#9: hold on to something
    Dm: chord('D2',  'A3 C4 F4 A4 C5'),     // Dm7
    // The mirror ball: a thread in the middle that comes down by half steps, A, G#, G, F#.
    B9: chord('A#1', 'G#3 D4 F4 C5 D5'),    // Bb9
    Em: chord('D#2', 'A#3 C4 F#4 A#4 F5'),  // Ebm6/9, borrowed
    G7: chord('G1',  'B3 F4 A4 D5 F5'),     // G9
    Ab: chord('G#1', 'C4 D#4 G4 A#4 D5'),   // Abmaj9#11: the lights go blue
  };

  // Keep. Your. Tips. Up! Three steps and a leap, and then back down the same way.
  const TIPS = tune(`
    D5:3 F5:3 G5:2 D6:8  | C6:3 A#5:3 G5:2 E5:4 r:4 | D5:3 F5:3 G5:2 D6:8    | C6:3 A5:3 G5:2 A5:4 r:4 |
    D5:3 G5:3 A#5:2 F6:8 | D6:3 C6:3 A#5:2 A5:4 r:4 | D#6:3 D6:3 C6:2 G5:8   | F#5:3 A5:3 C6:2 D6:8    `);
  const SWOOPS = tune('r:6 D6:9 r:1 | r:16 | r:6 D6:9 r:1 | r:16 | r:6 F6:9 r:1 | r:16 | r:16 | r:6 D6:9 r:1');
  // The second violins, who have been waiting for the first ones to breathe.
  const RUNS = tune(`
    r:16 | r:12 G4:1 A4:1 A#4:1 C5:1 | r:16 | r:8 F4:1 G4:1 A4:1 A#4:1 C5:1 D5:1 D#5:1 F5:1 |
    r:16 | r:12 A4:1 A#4:1 C5:1 D5:1 | r:16 | r:8 D4:1 D#4:1 F#4:1 G4:1 A4:1 A#4:1 C5:1 D5:1 `);
  const MIRROR = tune(`
    F6:6 D6:2 C6:2 A#5:2 A5:4 | G#5:6 C6:2 D6:8 | D#6:6 D6:2 C6:2 A#5:2 G5:4 | F#5:6 A#5:2 C6:8 |
    F5:6 A5:2 D6:2 C6:2 D6:4  | F6:6 D6:2 B5:8  | D#6:6 D6:2 C6:2 A#5:2 G5:4 | A5:6 C6:2 D6:8   `);
  // Do not look down, says everybody who can play low. The gaps belong to the horns.
  const BLUE = tune(`
    D5:2 C5:1 D5:3 A#4:1 C5:1 G4:4 r:4  | r:2 F4:2 G4:2 A#4:2 C5:4 r:4 | D#5:2 D5:1 D#5:3 C5:1 D5:1 G4:4 r:4 | r:2 G4:2 A#4:2 C5:2 D#5:4 r:4    |
    D5:2 C5:1 D5:3 A#4:1 C5:1 G4:4 r:4  | r:2 A#4:2 C5:2 D5:2 F5:4 r:4 | G5:2 F5:1 G5:3 D#5:1 F5:1 C5:4 r:4  | r:1 F#4:1 A4:2 C5:2 D5:2 F#5:2 A5:2 r:4 `);
  // The violins put their bows down and walk between the trees on tiptoe. Two careful steps, a scurry, stop. Was that somebody?
  const TIPTOE = tune(`
    G5:1 r:3 A#5:1 r:3 G5:1 A#5:1 C6:2 A#5:2 r:2 | A5:1 r:3 F5:1 r:3 D5:4 r:4 | G5:1 r:3 C6:1 r:3 G5:1 C6:1 D6:2 C6:2 r:2          | A5:1 r:3 F5:1 r:3 A5:4 r:4        |
    G5:1 r:3 A#5:1 r:3 G5:1 A#5:1 D6:2 A#5:2 r:2 | C6:1 r:3 A5:1 r:3 F5:4 r:4 | G5:1 r:1 A#5:1 r:1 D6:1 r:1 G5:1 r:1 A#5:1 r:1 D6:1 r:1 A#5:2 r:2 | A5:1 r:3 F#5:1 r:3 D5:2 r:2 D6:2 r:2 `);
  const CELLAR = tune(`
    G4:6 D#4:2 C4:8 | D4:3 D#4:3 F4:2 G4:8  | A#4:6 F4:2 D4:8 | D4:3 F4:3 G4:2 A4:8   |
    C5:6 G4:2 D#4:8 | D#4:3 G4:3 A#4:2 C5:8 | A4:6 F#4:2 D4:8 | F#4:3 A4:3 C5:2 D5:8  `);
  // The same sign, seen from the menu and on the way home: twice as slow.
  const SIGN = tune(`
    D5:6 F5:6 G5:4 | D6:14 r:2 | C6:6 A#5:6 G5:4 | A5:14 r:2 | D5:6 G5:6 A#5:4 | F6:8 D6:6 r:2 | D#6:6 D6:6 C6:4 | A5:14 r:2 `);
  const TIPSUP = tune('D5:3 F5:3 A5:2 D6:8');
  const SIGHS = tune('r:8 D6:8 | r:16 | r:8 C6:8 | r:16');
  const STEPS = tune(`
    G4:1 A4:1 A#4:1 C5:1 D#5:4 G5:6 r:2 | A4:1 A#4:1 C5:1 D5:1 F5:4 A5:6 r:2 | A#4:1 C5:1 D5:1 F5:1 G5:4 A#5:6 r:2 |
    D5:1 D#5:1 F#5:1 G5:1 A5:1 A#5:1 C6:1 D6:1 F#6:8 `);

  const GROOVES = {
    // Four to the floor, and an open hat between every two of them.
    ball: kit({
      kick: '9...9...9...9... | 9...9...9...9...', clap: '....8.......8... | ....8.......8...', snare: '....7.......7... | ....7.......7..4', ghost: '.......4..4..... | .......4.4......',
      hat:  '64.564.564.564.5 | 64.564.564.564.5', open: '..8...8...8...8. | ..8...8...8...8.', tamb: '..7...7...7...7. | ..7...7...7.7.7.', conga: '......6...66.... | ......6...6..6.6', tumba: '...6.........6.. | ...6..........6.', chk: '4444344434443444 | 4444344434443444',
    }),
    // Nobody claps. The toms do the talking.
    blue: kit({
      kick: '9...9...9...9... | 9...9...9...9.6.', clap: '................ | ................', snare: '....7.......7... | ....7.......7...', tumba: '..6..6....6..6.. | ..6..6....6.6...', conga: '.......7......76 | .......7..7...76',
      hat:  '6464646464646464 | 6464646464646464', open: '..............8. | ......8.......8.', tamb: '....8.......8... | ....8.......8...', zap: '................ | ............8...', chk: '.4.4.4.4.4.4.4.4 | .4.4.4.4.4.4.4.4',
    }),
    tiptoe: kit({
      kick: '8.....5.8....... | 8.....5.8.....5.', rim: '....8.......8... | ....8.......8.5.', shaker: '6353635363536353 | 6353635363536353', conga: '..7...77..7...77 | ..7...77..7..7.7', tumba: '7..7....7..7.... | 7..7....7..7....', hat: '....5.......5... | ....5.......5...',
    }),
    cellar: kit({
      kick: '9..9....9..9.... | 9..9....9..9..6.', clap: '....8.......8... | ....8.......8...', snare: '....6.......6... | ....6.......6...', hat: '5.7.5.7.5.7.5.7. | 5.7.5.7.5.7.5.7.', open: '................ | ..............7.', tamb: '6466646664666466 | 6466646664666466', cow: '7...7...7...7... | 7...7...7...7...',
    }),
    half: kit({ kick: '9............... | 9.............7.', clap: '........7....... | ........7.......', shaker: '6354635463546354 | 6354635463546354', conga: '..6...6...6..66. | ..6...6...6..66.', tumba: '6..6....6..6.... | 6..6....6..6....', hat: '................ | ................' }),
    rest: kit({ kick: '7.......7....... | 7.......7.....4.', rim: '....6.......6... | ....6.......6...', shaker: '4243424342434243 | 4243424342434243', conga: '..5...5...5..5.. | ..5...5...5..55.' }),
  };
  const FILLS = [
    kit({ kick: '9...9...9...9...', clap: '....8...........', snare: '....7...7.6.7.77', tomhi: '........8..8....', tomlo: '..........8..8.8', hat: '64.564.5........', open: '..8...8.........' }),
    kit({ kick: '9...9...9...9...', clap: '....8.......8.88', snare: '....7.......7.77', zap: '........8.......', hat: '64.564.564.5....', open: '..8...8...8.....' }),
    kit({ kick: '9...9...9.......', clap: '....8.......8...', snare: '....7..77.77.777', tomlo: '............8...', hat: '64.564.5........', open: '..8...8.......9.' }),
    kit({ kick: '9...9...........', clap: '....8...........', tomhi: '........88.8....', tomlo: '...........8.888', snare: '....7...........', hat: '64.564.5........', open: '..8...8.........' }),
  ];

  const low = [note('E1'), note('D#3')];
  const PARTS = {
    octaves: { on: 'finger', low, vel: 0.95, need: 0.05, bars: walk('R-8.R-8.R-8.R-8. | R-8.R-8.R-8.R88n | R-8.R-8.R-8.5-8. | R-8.R-8.5-7.8.n.') },
    leaps:   { on: 'finger', low, vel: 0.95, need: 0.05, bars: walk('R-.8.R8.R-.8.5n. | R-.8.R8.5-.7.8n.') },
    stalk:   { on: 'finger', low, vel: 0.95, need: 0.05, bars: walk('R--R8-..R--.5.7. | R--R8-..7--.5.n.') },
    stroll:  { on: 'finger', low, vel: 0.9, need: 0.05, bars: walk('R---..8-R-..5-n. | R---..8-5-..R-n.') },
    dig:     { on: 'finger', low, vel: 0.95, need: 0.05, bars: walk('R--R--8.R--R--n. | R--R--8.5--7--n.') },
    long:    { on: 'finger', low, vel: 0.85, release: 0.15, bars: walk('R-----------..5- | R---------..8-n-') },
    chank:   { on: 'scratch', chord: true, vel: 0.95, need: 0.2, release: 0.02, bars: strum('..7.8..7..8.7... | ..7.8..7..8.7.8.') },
    flick:   { on: 'scratch', chord: true, vel: 0.9, need: 0.2, release: 0.02, bars: strum('8..7..8...8..... | 8..7..8...8..7..') },
    lazy:    { on: 'scratch', chord: true, vel: 0.7, need: 0.1, release: 0.05, bars: strum('....7--.....6--. | ....7--...6-.7-.') },
    answer:  { on: 'stabs', chord: true, vel: 0.9, need: 0.35, release: 0.05, bars: strum('................ | ............9.8-') },
    punch:   { on: 'stabs', chord: true, vel: 0.9, need: 0.25, release: 0.05, bars: strum('............8.9- | ............8.9-') },
    shine:   { on: 'stabs', chord: true, vel: 0.8, need: 0.35, release: 0.05, bars: strum('8-.............. | ..........7.8-..') },
    bed1:    { on: 'strings', from: note('A3'), vel: 0.3, need: 0.3, attack: 0.16, release: 0.1, bars: pick('0--------------- ') },
    bed2:    { on: 'strings', from: note('A3'), vel: 0.26, need: 0.4, attack: 0.16, release: 0.1, bars: pick('1--------------- ') },
    bed3:    { on: 'strings', from: note('A3'), vel: 0.24, need: 0.5, attack: 0.16, release: 0.1, bars: pick('2--------------- ') },
    drops:   { on: 'pizz', from: note('A#4'), vel: 0.38, sway: 0.5, bars: pick('0..2..4..3..1.2. | 1..3..5..4..2.0.') },
  };
  const need = { ...NODRUMS, stomp: NEVER, clap: NEVER, tamb: NEVER, shaker: NEVER, conga: NEVER, tumba: NEVER, chk: NEVER, tomhi: NEVER, tomlo: NEVER, zap: NEVER, cow: NEVER };
  const bows = (score, o) => ({ score, on: 'strings', vel: 0.85, ...o }), desk2 = (score, o) => ({ score, on: 'strings', vel: 0.6, need: 'more', ...o }), up = { score: SWOOPS, on: 'swoop', vel: 0.9 }, horns = (score, o) => ({ score, on: 'brass', vel: 0.8, ...o }), pluck = (score, o) => ({ score, on: 'pizz', vel: 0.9, ...o });
  const SECTIONS = {
    title: { chords: list('Gm C9 Eb F Gm Bb Cm D7'), parts: list('long drops bed1 bed2 bed3'), need: { ...need, bed1: 0, bed2: 0, bed3: 0 }, takes: [[bows(SIGN, { vel: 0.55 })], [bows(SIGN, { vel: 0.5 }), pluck(TIPTOE, { vel: 0.4, from: 64 })]], then: 'title' },
    intro: { chords: list('Gm C9 Gm C9'), groove: 'ball', parts: list('octaves chank'), need: { ...need, hat: 0, chk: 0, octaves: 0, chank: 0, open: 0.3 }, takes: [[bows(TIPS, { to: 32, vel: 0.5 })]], lanes: { drum: [900, 2200, 5000, 11000, 18000], pad: [600, 1000, 1600, 2400, 3600], riff: [350, 800, 1700, 4000, 9000] }, then: 'build' },
    dropin: { chords: list('Eb F'), groove: 'ball', parts: list('octaves chank'), need: { ...need, hat: 0, chk: 0, octaves: 0, chank: 0 }, takes: [[]], lanes: { drum: [900, 3000, 12000], pad: [900, 1700, 3200], riff: [400, 1500, 8000] }, then: 'build' },
    build: { chords: list('Cm Dm D7'), groove: 'ball', parts: list('octaves chank'), need: { hat: 0, kick: 0, clap: 0.1, snare: NEVER, open: 0, octaves: 0, chank: 0 }, takes: [[]], lanes: { drum: [3000, 7000, 12000, 18000], pad: [1500, 2200, 3200, 4600], riff: [1500, 4000, 9000, 16000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('Gm C9 Eb F Gm Bb Cm D7'), groove: 'ball', parts: list('octaves chank answer bed1 bed2'), drop: true, takes: [[bows(TIPS), up], [bows(TIPS), bows(TIPS, { down: 12, vel: 0.5 }), up, desk2(RUNS)], [horns(TIPS, { to: 64 }), bows(TIPS, { from: 64 }), up, desk2(RUNS)]] },
    sunrise: { chords: list('Bb B9 Eb Em Dm G7 Cm F'), groove: 'ball', parts: list('leaps chank shine bed1 bed2 bed3'), drop: true, takes: [[bows(MIRROR)], [bows(MIRROR), horns(MIRROR, { down: 12, vel: 0.6 })]] },
    couloir: { chords: list('Gm Gm Ab Ab Gm Gm Cm D7'), groove: 'blue', parts: list('stalk flick punch'), drop: true, dark: true, takes: [[bows(BLUE), horns(BLUE, { vel: 0.45, need: 'more' })], [bows(BLUE), horns(BLUE, { vel: 0.6 }), desk2(BLUE, { up: 12, vel: 0.4 })], [horns(BLUE)]] },
    glades: { chords: list('Eb Dm Cm Dm Eb F Gm D7'), groove: 'tiptoe', parts: list('stroll lazy bed1'), need: { snare: NEVER }, drop: true, takes: [[pluck(TIPTOE)], [pluck(TIPTOE), pluck(TIPTOE, { down: 12, vel: 0.6 })], [pluck(TIPTOE), bows(SIGN, { vel: 0.3, need: 'more', to: 1 })]] },
    gully: { chords: list('Cm Cm Gm Gm Ab Ab D7 D7'), groove: 'cellar', parts: list('dig flick bed1'), drop: true, takes: [[bows(CELLAR)], [bows(CELLAR), horns(CELLAR, { vel: 0.5 }), desk2(CELLAR, { up: 12, vel: 0.35 })]] },
    open: { chords: list('Eb Dm Cm F'), groove: 'half', parts: list('long lazy drops bed1 bed2 bed3'), takes: [[{ score: SIGHS, on: 'sigh', vel: 0.7 }], [bows(SIGN, { from: 32, at: -32, to: 96, vel: 0.45 })]] },
    climb: { chords: list('Cm Dm Eb D7'), groove: 'ball', parts: list('octaves chank'), need: { chank: 0 }, riser: 2, takes: [[bows(STEPS), bows(STEPS, { down: 12, vel: 0.5, need: 'kick' })]] },
    glory: { chords: list('Gm C9 Eb F Gm Bb Cm D7'), groove: 'ball', parts: list('octaves chank answer bed1 bed2'), drop: true, need: { more: 0, clap: 0, tamb: 0, chank: 0.1 }, takes: [[bows(TIPS), bows(TIPS, { down: 12, vel: 0.5 }), up, desk2(RUNS), horns(TIPS, { down: 12, vel: 0.5 })]] },
    snowed: { chords: list('Gm Eb'), parts: list('drops bed1 bed2'), need: { ...need, bed1: 0, bed2: 0 }, takes: [[]], lanes: { pad: [500, 800, 1100] }, then: 'snowed' },
    dig: { chords: list('Cm D7'), groove: 'ball', parts: list('octaves'), need: { kick: 0, hat: 0, snare: NEVER, clap: 0, octaves: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], pad: [900, 1900, 3600], riff: [300, 1000, 8000] }, gap: true, then: null },
    summit: { chords: list('Bb'), parts: list('long shine bed1 bed2 bed3'), need: { ...need, shine: 0, bed1: 0, bed2: 0, bed3: 0 }, takes: [[bows(TIPSUP), horns(TIPSUP, { down: 12, vel: 0.5 })]], then: 'results' },
    results: { chords: list('Eb F Dm Gm Cm F Bb Bb'), groove: 'rest', parts: list('stroll lazy drops bed1 bed2'), need: { ...need, kick: 0, rim: 0, shaker: 0, conga: 0, bed1: 0, bed2: 0 }, takes: [[bows(HOME(), { vel: 0.6 })], [pluck(HOME(), { vel: 0.8 })]], then: 'results' },
  };
  function HOME() {
    return tune(`
      G5:3 F5:3 D5:2 A#4:8 | C5:3 D5:3 D#5:2 C5:8 | F5:3 D#5:3 D5:2 A4:8 | A#4:3 C5:3 D5:2 G5:8 |
      G5:3 F5:3 D#5:2 D5:8 | A4:3 C5:3 D5:2 F5:8  | D5:3 F5:3 G5:2 A5:8  | F5:12 r:4              `);
  }

  return {
    ...chair, BPM: 118, LAZY: 0.06, SHIFT: -4, HOME: 'Gm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, RIPE: [2, 8], TURN: 4,
    // This one is about the violins, so they stand in front of the drums and not behind the bar.
    DESK: { ...chair.DESK, strings: [-6, 'tape', -11, 0], swoop: [-11, 'tape', -9, 0], sigh: [-13, 'tape', -8, 0], pizz: [-4.8, 'tape', -12, -14], kick: [-8.5, 'drums', 0, 0], finger: [-13.2, 'riffBass', 0, 0] },
    NUDGE: kit({ snare: '....7.......7.57', open: '..8...8...8.....', hat: '64.564.564.56...' }),
    RECIPES: only(chair.RECIPES, 'kick snare ghost clap rim hat open tamb shaker conga tumba tomhi tomlo zap cow chk finger scratch pizz strings swoop sigh brass stabs'),
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['sunrise', 'fall', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'gully'], 'The throat': ['couloir', 'gully'], Glades: ['glades', 'sunrise', 'glades', 'open'], 'The creek': ['gully', 'open', 'glades'], Deadfall: ['gully', 'glades'],
      'Big timber': ['glades', 'open', 'fall', 'sunrise'], 'Dark timber': ['glades', 'couloir', 'open', 'glades'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'couloir', 'fall'],
      'The roots': ['gully', 'open', 'gully'], 'Root canal': ['gully', 'fall', 'gully'], Windfall: ['glades', 'gully', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'couloir'], 'The squeeze': ['couloir', 'gully', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['sunrise', 'fall', 'couloir', 'gully', 'open'], 'Jib yard': ['gully', 'fall', 'sunrise'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['sunrise', 'gully', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'couloir', 'open', 'glades', 'gully'],
    },
    BARE: true, PUMP: 0.5, ECHO: 3, GAIN: 0.3,
  };
};
