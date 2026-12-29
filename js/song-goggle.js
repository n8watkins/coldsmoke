// Goggle Tan: brown up to here, white from there, and happy about it. Three notes on a large piano, steel drums for the sun, C major, 126.
import band, { only } from './band-chair.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, strum, walk, pick } = words, chair = band(words);
  const CHORDS = {
    // Big and simple, and every one of them stands on the shoulders of the last.
    F:  chord('F1', 'A3 C4 E4 G4'),   // Fmaj9
    G:  chord('G1', 'B3 D4 G4 A4'),   // Gadd9
    Em: chord('E1', 'B3 D4 E4 G4'),   // Em7
    Am: chord('A1', 'A3 C4 E4 G4'),   // Am7
    F2: chord('F1', 'C4 E4 A4 C5'),   // Fmaj7, a floor up
    G2: chord('G1', 'D4 G4 B4 D5'),   // G
    A2: chord('A1', 'E4 A4 C5 E5'),   // Am
    CE: chord('E1', 'E4 G4 C5 E5'),   // C/E, with one foot over the edge
    C:  chord('C2', 'C4 E4 G4 C5'),   // C, and nothing else
    GB: chord('B1', 'D4 G4 A4 D5'),   // G/B
    Dm: chord('D2', 'C4 E4 F4 A4'),   // Dm9
    CM: chord('C2', 'B3 D4 E4 G4'),   // Cmaj9
    // The other side of the mountain, where the lamp is broken.
    E7: chord('E1', 'G#3 D4 F4 B4'),  // E7b9
  };

  // Gog - gle tan. Three notes and never a fourth: G, A and a jump up to E. Said broadly, said again in passing, and once, near the end,
  // the last one lands higher than anybody expected. It is the floor that moves.
  const HOOK = tune(`
    G5:6 A5:4 E6:6 | r:6 G5:2 A5:2 E6:6 | G5:6 A5:4 E6:6 | r:6 E6:2 A5:2 G5:6 |
    G5:6 A5:4 E6:6 | r:6 G5:2 A5:2 E6:6 | G5:6 A5:4 G6:6 | E6:6 A5:4 G5:6     `);
  const SHADE = tune('C6:16 | B5:16 | C6:16 | D6:8 E6:8');
  // What the steel drums have been thinking all this time.
  const RAYS = tune(`
    E6:10 D6:2 C6:2 D6:2 | G5:12 r:4 | C6:10 D6:2 E6:2 D6:2 | B5:12 r:4 |
    E6:10 D6:2 C6:2 E6:2 | G6:12 r:4 | F6:6 E6:2 D6:2 F6:2 E6:4 | D6:12 r:4 `);
  // And the piano, whenever they stop for breath.
  const ECHO = tune('r:16 | r:8 G5:2 A5:2 E6:4 | r:16 | r:8 G5:2 A5:2 E6:4 | r:16 | r:8 G5:2 A5:2 E6:4 | r:16 | r:8 E6:2 A5:2 G5:4');
  // The three notes with a cloud over them: the second one sinks half a step, and that is enough.
  const CLOUD = tune(`
    r:2 E4:2 r:2 F4:2 r:2 C5:2 r:1 B4:1 r:2 | r:2 C5:2 r:2 F4:2 r:2 E4:2 r:4 | r:2 E4:2 r:2 F4:2 r:2 C5:2 r:1 D5:1 r:2 | r:2 B4:2 r:2 G#4:2 r:2 E4:2 r:4 |
    r:2 E4:2 r:2 F4:2 r:2 C5:2 r:1 B4:1 r:2 | r:2 D5:2 r:2 A4:2 r:2 F4:2 r:4 | r:2 F4:2 r:2 A4:2 r:2 E5:2 r:1 D5:1 r:2 | r:2 E5:2 r:2 D5:2 r:2 B4:2 r:4 `);
  // Round this tree on the left, round that one on the right, and then a clearing.
  const KNOCK = tune(`
    A5:3 F5:3 G5:2 E5:2 F5:2 r:4 | r:4 D5:2 G5:2 B5:4 r:4 | G5:3 E5:3 F5:2 D5:2 E5:2 r:4 | r:4 C5:2 E5:2 A5:4 r:4      |
    A5:3 F5:3 G5:2 E5:2 F5:2 r:4 | r:4 G5:2 B5:2 D6:4 r:4 | C6:3 A5:3 B5:2 G5:2 A5:2 r:4 | B5:2 r:2 B5:2 C6:2 D6:6 r:2 `);
  // Down in the dark it says one thing four times, and every time it stands a little nearer to the light.
  const TUNNEL = tune(`
    r:4 E4:2 F4:2 E4:4 r:4 | r:2 D4:2 F4:1 E4:1 C4:2 A3:4 r:4 | r:4 A4:2 B4:2 A4:4 r:4 | r:2 G4:2 B4:1 A4:1 F4:2 D4:4 r:4  |
    r:4 C5:2 D5:2 C5:4 r:4 | r:2 A4:2 D5:1 C5:1 A4:2 F4:4 r:4 | r:4 D5:2 E5:2 D5:4 r:4 | r:2 C5:2 D5:1 C5:1 B4:2 G#4:4 r:4 `);
  const SLOW = tune('G5:8 A5:8 | E6:16 | E6:8 A5:8 | G5:16');
  const STAIRS = tune(`
    r:2 G5:2 A5:2 C6:2 r:2 G5:2 A5:2 C6:2 | r:2 A5:2 B5:2 D6:2 r:2 A5:2 B5:2 D6:2 | r:2 B5:2 C6:2 E6:2 r:2 B5:2 C6:2 E6:2 | D6:2 E6:2 G6:2 D6:2 E6:2 G6:2 G6:4 `);
  const LIFTED = tune('A5:16 | B5:16 | C6:16 | D6:8 G6:8');
  const EVENING = tune(`
    C6:6 A5:4 G5:6 | B5:6 G5:4 E5:6 | A5:6 F5:4 E5:6 | G5:6 E5:4 D5:6 |
    C6:6 A5:4 G5:6 | D6:6 B5:4 G5:6 | G5:6 A5:4 E6:6 | C6:12 r:4      `);
  const LAST = tune('G5:2 A5:2 E6:10 r:2');

  const four = '9...9...9...9... | 9...9...9...9...';
  const GROOVES = {
    // `kick` is the pedal: it makes everybody else duck, and it knocks. The floor itself is the stomp.
    floor: kit({
      kick: four, stomp: four, pop: '....9.......9... | ....9.......9...', snare: '................ | ...............5', tss: '..9...9...9...9. | ..9...9...9...9.', hat: '.5.5.5.5.5.5.5.5 | .5.5.5.5.5.5.5.6',
      shaker: '5364536453645364 | 5364536453645364', cow: '................ | ..............6.',
    }),
    wide: kit({
      kick: four, stomp: four, pop: '....9.......9... | ....9.......9..6', tss: '..9...9...9...9. | ..9...9...9...9.', hat: '6.6.6.6.6.6.6.6. | 6.6.6.6.6.6.6.6.', shaker: '6364636463646364 | 6364636463646364', tamb: '6.647.646.647.64 | 6.647.646.647.64', conga: '...6..6....6..6. | ...6..6....6.66.',
    }),
    night: kit({
      kick: four, stomp: four, rim: '...7..7....7.... | ...7..7....7..5.', pop: '............8... | ............8...', hat: '..7...7...7...7. | ..7...7...7...75', shaker: '4354435443544354 | 4354435443544354', tumba: '6......6..6..... | 6......6..6...6.', conga: '.....6.......66. | .....6.......6.6', tss: '................ | ..............7.',
    }),
    planks: kit({
      kick: four, stomp: '8...7...8...7... | 8...7...8...7...', rim: '7..7..7...7.7... | 7..7..7...7.7...', shaker: '6354635463546354 | 6354635463546354', conga: '..6..66...6..66. | ..6..66...6.6.66', tumba: '7...7..67...7... | 7...7..67...7..6', cow: '................ | ..............6.',
    }),
    tube: kit({
      kick: four, stomp: four, pop: '....9..9....9... | ....9..9....9.9.', hat: '6565656565656565 | 6565656565656565', tomlo: '..6............. | ..6........6....', tumba: '...6..6....6.6.. | ...6..6....6.6..', tss: '................ | ..............8.',
    }),
    half: kit({ hat: '6...5...6...5... | 6...5...6...5.5.', shaker: '5353535353535353 | 5353535353535353', rim: '........6....... | ........6.......', conga: '...5..5......5.. | ...5..5......55.' }),
    rest: kit({ kick: '7.......7....... | 7.......7.......', stomp: '6.......6....... | 6.......6.......', rim: '....6.......6... | ....6.......6...', shaker: '4243424342434243 | 4243424342434243', hat: '..4...4...4...4. | ..4...4...4...4.' }),
  };
  const FILLS = [
    kit({ stomp: '9...9...........', kick: '9...9...........', pop: '....9...8.8.8888', snare: '........4.5.6789', tss: '..9...9.........', hat: '.5.5.5.5........' }),
    // Everybody off the floor, except the piano.
    kit({ stomp: '9...............', kick: '9...............', pop: '....9........9.9', snare: '................', tss: '..............9.', hat: '.5.5............', shaker: '5364............' }),
    kit({ stomp: '9...9...9..9..9.', kick: '9...9...9..9..9.', pop: '....9.......9.9.', snare: '................', tomhi: '.........8.8....', tomlo: '............8.88', hat: '.5.5.5.5........' }),
    kit({ stomp: '9...9...9.......', kick: '9...9...9.......', pop: '....9.......9...', snare: '.........6.77.89', zap: '........8.......', tss: '..9...9.........', hat: '.5.5.5.5........' }),
  ];

  const PARTS = {
    // Left foot, right foot, and both hands in between.
    gallop: { on: 'piano', chord: true, vel: 0.95, need: 0.05, release: 0.05, bars: strum('9--8--9---8--7-. | 9--8--8-9-9--7-.') },
    bounce: { on: 'piano', chord: true, vel: 0.95, need: 0.05, release: 0.05, bars: strum('..9-..8-..9-..8- | ..9-..8-..9-.77.') },
    tap:    { on: 'piano', chord: true, vel: 0.8, need: 0.3, release: 0.05, bars: strum('......7-....6-.. | ......7-..6-....') },
    drive:  { on: 'piano', chord: true, vel: 0.95, need: 0.05, release: 0.04, bars: strum('9-..8-..9-..8-.. | 9-..8-..9-..8-.. | 9-8-8-8-9-8-8-8- | 9-8-9-8-9-8-9-9-') },
    calm:   { on: 'piano', chord: true, vel: 0.75, need: 0, release: 0.2, bars: strum('9---------..5--- | 9-----------....') },
    lone:   { on: 'piano', chord: true, vel: 0.6, need: 0, release: 0.12, bars: strum('8---....6---....') },
    trot:   { on: 'organ', low: [note('E1'), note('D#3')], vel: 0.95, need: 0.05, bars: walk('R-.R...8...R.5.. | R-.R...8...R.7-n') },
    march:  { on: 'organ', low: [note('E1'), note('D#3')], vel: 0.95, need: 0.05, bars: walk('R-.R..8.R.R..8.. | R-.R..8.R.R..5n.') },
    creep:  { on: 'organ', low: [note('E1'), note('D#3')], vel: 0.95, need: 0.05, bars: walk('R-.....R..8..R.. | R-.....R..8..7.n') },
    pipe:   { on: 'organ', low: [note('E1'), note('D#3')], vel: 1, need: 0.05, bars: walk('R.R..R.8R.R..R.7 | R.R..R.8R.R.5.n.') },
    hum:    { on: 'organ', low: [note('E1'), note('D#3')], vel: 0.75, need: 0.05, release: 0.1, bars: walk('R-----..R---5-..') },
    bed1:   { on: 'strings', from: note('A3'), vel: 0.34, need: 0.3, attack: 0.16, release: 0.1, bars: pick('0--------------- ') },
    bed2:   { on: 'strings', from: note('A3'), vel: 0.3, need: 0.4, attack: 0.16, release: 0.1, bars: pick('1--------------- ') },
    bed3:   { on: 'strings', from: note('A3'), vel: 0.28, need: 0.5, attack: 0.16, release: 0.1, bars: pick('2--------------- ') },
    drops:  { on: 'ivory', from: note('C5'), vel: 0.3, need: 0.2, release: 0.1, sway: 0.4, bars: pick('..0...2...4...1. | ..3...1...5...2.') },
  };
  const need = { ...NODRUMS, stomp: NEVER, pop: NEVER, tss: NEVER, clap: NEVER, tamb: NEVER, shaker: NEVER, conga: NEVER, tumba: NEVER, chk: NEVER, tomhi: NEVER, tomlo: NEVER, zap: NEVER, cow: NEVER };
  const keys = (score, o) => ({ score, on: 'ivory', vel: 0.82, ...o }), left = (score, o) => ({ score, on: 'ivory', vel: 0.56, down: 12, ...o }), bows = (score, o) => ({ score, on: 'strings', vel: 0.8, ...o }), pans = (score, o) => ({ score, on: 'tins', vel: 0.8, ...o }), knob = (score, o) => ({ score, on: 'organ', vel: 0.9, ...o });
  // The piano says it, the steel drums say it after him, bar by bar, and the last word they have together.
  const inTurn = [0, 32, 64].flatMap((at) => [keys(HOOK, { from: at, to: at + 16 }), left(HOOK, { from: at, to: at + 16 }), pans(HOOK, { from: at + 16, to: at + 32 })]).concat(keys(HOOK, { from: 96 }), left(HOOK, { from: 96 }), pans(HOOK, { from: 112, vel: 0.6 }));
  const SECTIONS = {
    title: { chords: list('F G Em Am F2 G2 A2 CE'), parts: list('calm bed1 bed2'), need: { ...need, bed1: 0, bed2: 0 }, takes: [[keys(HOOK, { vel: 0.66 }), left(HOOK, { vel: 0.36 })], [keys(HOOK, { vel: 0.66, to: 64 }), left(HOOK, { vel: 0.36, to: 64 }), pans(HOOK, { vel: 0.6, from: 64 })]], then: 'title' },
    intro: { chords: list('F G Em Am'), groove: 'floor', parts: list('gallop'), need: { ...need, stomp: 0.35, kick: 0.35, hat: 0, tss: 0.35 }, takes: [[keys(HOOK, { from: 32, to: 64, vel: 0.6 })]], lanes: { drum: [900, 2200, 5000, 11000, 18000], riff: [500, 900, 1700, 4000, 11000] }, then: 'build' },
    dropin: { chords: list('F G'), groove: 'floor', parts: list('gallop'), need: { ...need, hat: 0, stomp: 0, kick: 0 }, takes: [[]], lanes: { drum: [900, 3000, 12000], riff: [600, 2200, 9000] }, then: 'build' },
    build: { chords: list('F G GB'), groove: 'floor', parts: list('drive trot'), need: { hat: 0, stomp: 0, kick: 0, pop: 0.1, snare: NEVER, tss: 0 }, takes: [[]], lanes: { drum: [3000, 7000, 12000, 18000], riff: [1500, 3500, 8000, 16000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('F G Em Am F2 G2 A2 CE'), groove: 'floor', parts: list('gallop trot'), drop: true, takes: [[keys(HOOK), left(HOOK)], [...inTurn, bows(SHADE, { at: 64, vel: 0.5 })], [pans(HOOK, { to: 64 }), left(HOOK, { to: 64 }), keys(HOOK, { from: 64 }), left(HOOK, { from: 64 }), bows(SHADE, { at: 64, vel: 0.5 })]] },
    sunrise: { chords: list('C CE F2 G2 A2 Em F G'), groove: 'wide', parts: list('bounce march bed1 bed2'), drop: true, takes: [[pans(RAYS), keys(ECHO, { vel: 0.7 })], [pans(RAYS), pans(RAYS, { down: 12, vel: 0.55 }), keys(ECHO, { vel: 0.7 }), left(ECHO, { vel: 0.5 })]] },
    couloir: { chords: list('Am Am F E7 Am Dm F E7'), groove: 'night', parts: list('creep bed1 bed2 bed3'), drop: true, dark: true, takes: [[knob(CLOUD)], [knob(CLOUD), knob(CLOUD, { down: 12, vel: 0.7 }), keys(CLOUD, { up: 12, vel: 0.35, need: 'more' })]] },
    glades: { chords: list('Dm G CM Am Dm G F G'), groove: 'planks', parts: list('hum tap bed1'), drop: true, takes: [[keys(KNOCK, { vel: 0.72 }), left(KNOCK, { vel: 0.3 })], [keys(KNOCK, { vel: 0.72 }), knob(KNOCK, { down: 12, vel: 0.4 })]] },
    gully: { chords: list('Am Am Dm Dm F F G E7'), groove: 'tube', parts: list('pipe bed1'), drop: true, takes: [[keys(TUNNEL, { vel: 0.85 }), keys(TUNNEL, { up: 12, vel: 0.42 })], [keys(TUNNEL, { vel: 0.85 }), pans(TUNNEL, { up: 12, vel: 0.5 })]] },
    open: { chords: list('F CM Dm G'), groove: 'half', parts: list('lone hum drops bed1 bed2 bed3'), takes: [[pans(SLOW, { vel: 0.5 })], [keys(SLOW, { vel: 0.7 })]] },
    climb: { chords: list('F G Am GB'), groove: 'floor', parts: list('drive trot'), riser: 2, takes: [[keys(STAIRS), left(STAIRS), bows(LIFTED, { vel: 0.6 })]] },
    glory: { chords: list('C CE F2 G2 A2 Em F G'), groove: 'wide', parts: list('gallop march bed1 bed2'), drop: true, need: { more: 0, pop: 0, tamb: 0 }, takes: [[keys(HOOK), left(HOOK), pans(RAYS), bows(RAYS, { down: 12, vel: 0.5 })]] },
    snowed: { chords: list('Am F'), parts: list('bed1 bed2'), need: { ...need, bed1: 0, bed2: 0 }, takes: [[keys(SLOW, { vel: 0.3, to: 32 })]], then: 'snowed' },
    dig: { chords: list('F GB'), groove: 'floor', parts: list('drive'), need: { kick: 0, stomp: 0, hat: 0, snare: NEVER, pop: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [400, 1200, 8000] }, gap: true, then: null },
    summit: { chords: list('C'), parts: list('calm hum bed1 bed2 bed3'), need: { ...need, bed1: 0, bed2: 0, bed3: 0 }, takes: [[keys(LAST), left(LAST), pans(LAST, { vel: 0.7 })]], then: 'results' },
    results: { chords: list('F Em Dm C F G Dm C'), groove: 'rest', parts: list('calm hum bed1 bed2'), need: { ...need, kick: 0, stomp: 0, rim: 0, shaker: 0, hat: 0, bed1: 0, bed2: 0 }, takes: [[keys(EVENING, { vel: 0.6 })], [pans(EVENING, { vel: 0.5 }), keys(EVENING, { vel: 0.35 })]], then: 'results' },
  };

  return {
    ...chair, BPM: 126, LAZY: 0.26, SHIFT: -2, HOME: 'C', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, LANES: [...chair.LANES, 'tss', 'pop'], RIPE: [2, 8], TURN: 4,
    NUDGE: kit({ pop: '....9.......9..7', tss: '..9...9...9.....', hat: '.5.5.5.5.5.55...' }),
    // The violins stand with the pads here, so that the floor moves them too. And `kick` is all beater.
    DESK: { ...chair.DESK, kick: [-15, 'drums', 0, 0, 400], stomp: [-10, 'drums', 0, 0], strings: [-8.5, 'pad', -11, 0], piano: [-9.5, 'riff', -17, 0], ivory: [-10.5, 'tape', -13, -20] },
    NEED: { ...chair.NEED, stomp: 0.05, pop: 0.12, tss: 0.2, hat: 0.3, shaker: 0.42, tamb: 0.55, conga: 0.45, tumba: 0.45 },
    RECIPES: only(chair.RECIPES, 'kick stomp snare ghost pop rim hat tss tamb shaker conga tumba tomhi tomlo zap cow organ piano ivory tins strings'),
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['sunrise', 'fall', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'gully'], 'The throat': ['couloir', 'gully'], Glades: ['glades', 'sunrise', 'glades', 'open'], 'The creek': ['gully', 'open', 'glades'], Deadfall: ['gully', 'glades'],
      'Big timber': ['glades', 'open', 'fall', 'sunrise'], 'Dark timber': ['glades', 'couloir', 'open', 'glades'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'couloir', 'fall'],
      'The roots': ['gully', 'open', 'gully'], 'Root canal': ['gully', 'fall', 'gully'], Windfall: ['glades', 'gully', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'couloir'], 'The squeeze': ['couloir', 'gully', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['fall', 'sunrise', 'couloir', 'gully', 'open'], 'Jib yard': ['gully', 'fall', 'sunrise'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['fall', 'gully', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'couloir', 'open', 'glades', 'gully'],
    },
    BARE: true, PUMP: 1, ECHO: 3, GAIN: -0.5,
  };
};
