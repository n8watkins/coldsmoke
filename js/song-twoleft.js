// Two Left Boots: the lift opens in four minutes, and somebody has gone off with the wrong pair. Warm Boots' band, out of breath. C major, 152.
import boots from './song-boots.js';
import { string } from './strings.js';

export default (words) => {
  const { note, hz, chord, tune, kit, list, NEVER, NODRUMS, shot, pitched, strum, walk, pick } = words, band = boots(words);
  const CHORDS = {
    C:   chord('C2', 'G3 C4 E4 G4'),
    C7:  chord('C2', 'G3 A#3 E4 G4'),
    F:   chord('F2', 'A3 C4 F4 A4'),
    Fm:  chord('F2', 'G#3 C4 F4 G#4'),   // one look at the clock
    G:   chord('G1', 'G3 B3 D4 F4'),     // G7
    Am:  chord('A1', 'A3 C4 E4 A4'),
    Dm:  chord('D2', 'A3 D4 F4 A4'),
    Em:  chord('E2', 'G3 B3 E4 G4'),
    E7:  chord('E2', 'G#3 B3 D4 E4'),
  };

  // One bar on the wrong foot, all of it between the beats, and one bar to catch up.
  const LEFT = tune(`
    r:2 G5:2 r:2 G5:2 r:2 C6:4 B5:2   | A5:2 B5:2 A5:2 G5:2 E5:6 r:2   | r:2 C5:2 r:2 C5:2 r:2 F5:4 E5:2 | D5:2 E5:2 D5:2 C5:2 A4:6 r:2  |
    r:2 G5:2 r:2 G5:2 r:2 C6:4 B5:2   | A5:2 B5:2 A5:2 E5:2 C5:6 r:2   | r:2 D5:2 r:2 D5:2 r:2 F5:4 A5:2 | G5:2 F5:2 D5:2 B4:2 G4:6 r:2  |
    r:2 G5:2 r:2 G5:2 r:2 C6:4 B5:2   | A5:2 G5:2 A5:2 C6:2 A#5:6 r:2  | r:2 A5:2 r:2 A5:2 r:2 C6:4 A5:2 | G#5:2 G5:2 F5:2 G5:2 G#5:6 r:2 |
    r:2 G5:2 r:2 G5:2 r:2 E5:4 C5:2   | A4:2 B4:2 C5:2 D5:2 E5:6 r:2   | r:2 F5:2 r:2 D5:2 r:2 B4:4 D5:2 | C5:4 C5:4 C5:4 r:4            `);
  // The other two horns, who know where their boots are.
  const RIGHT = tune(`
    r:2 E5:2 r:2 E5:2 r:2 G5:4 G5:2   | F5:2 G5:2 F5:2 E5:2 C5:6 r:2   | r:2 A4:2 r:2 A4:2 r:2 C5:4 C5:2 | B4:2 C5:2 B4:2 A4:2 F4:6 r:2  |
    r:2 E5:2 r:2 E5:2 r:2 G5:4 G5:2   | F5:2 G5:2 F5:2 C5:2 A4:6 r:2   | r:2 A4:2 r:2 A4:2 r:2 D5:4 F5:2 | D5:2 D5:2 B4:2 G4:2 D4:6 r:2  |
    r:2 E5:2 r:2 E5:2 r:2 G5:4 G5:2   | F5:2 E5:2 F5:2 A5:2 G5:6 r:2   | r:2 F5:2 r:2 F5:2 r:2 A5:4 F5:2 | F5:2 D5:2 C5:2 D5:2 F5:6 r:2  |
    r:2 E5:2 r:2 E5:2 r:2 C5:4 G4:2   | E4:2 G4:2 A4:2 B4:2 C5:6 r:2   | r:2 B4:2 r:2 B4:2 r:2 G4:4 B4:2 | G4:4 G4:4 E4:4 r:4            `);
  // Down the stairs three at a time.
  const STAIRS = tune(`
    A5:4 G5:2 F5:2 F5:4 C5:4 | B4:4 D5:4 G5:6 r:2  | G5:4 F5:2 E5:2 E5:4 C5:4 | C5:4 E5:4 A5:6 r:2  | A5:4 C6:2 A5:2 F5:4 A5:4 | G5:4 F5:2 D5:2 B4:6 r:2 | E5:4 D5:2 C5:2 G4:4 C5:4 | E5:4 G5:4 A#5:6 r:2 |
    A5:4 G5:2 F5:2 F5:4 C5:4 | B4:4 D5:4 G5:6 r:2  | G5:4 E5:2 D5:2 B4:4 E5:4   | C5:4 E5:4 A5:6 r:2  | F5:4 E5:2 D5:2 A4:4 D5:4  | B4:4 D5:4 F5:4 B4:4      | C5:4 D5:2 E5:2 G5:4 E5:4  | C5:8 r:8            `);
  // On tiptoe past the lost property. The trombone, naturally.
  const TIPTOE = tune(`
    A3:2 r:2 C4:2 r:2 E4:6 r:2  | F4:2 r:2 E4:2 r:2 C4:6 r:2 | B3:2 r:2 D4:2 r:2 G#4:6 r:2   | A4:2 r:2 G#4:2 r:2 E4:6 r:2  | A3:2 r:2 C4:2 r:2 E4:6 r:2 | G4:2 r:2 E4:2 r:2 A4:6 r:2 | A4:2 r:2 F4:2 r:2 D4:6 r:2 | B3:2 D4:2 B3:2 G#3:2 E3:6 r:2 |
    C4:2 r:2 F4:2 r:2 A4:6 r:2 | C5:2 r:2 A4:2 r:2 F4:6 r:2 | C4:2 r:2 E4:2 r:2 G4:6 r:2 | A4:2 r:2 E4:2 r:2 C4:6 r:2 | D4:2 r:2 F4:2 r:2 A4:6 r:2 | B4:2 r:2 G#4:2 r:2 E4:6 r:2  | A4:2 E4:2 C4:2 E4:2 A3:6 r:2 | E4:4 D4:4 B3:4 G#3:4          `);
  const STOMP = tune(`
    E5:4 C5:4 G4:4 r:4  | A4:2 C5:2 D5:2 E5:2 C5:4 r:4 | D5:4 B4:4 G4:4 r:4  | G4:2 B4:2 C5:2 D5:2 B4:4 r:4 | F5:4 C5:4 A4:4 r:4 | C5:2 F5:2 G5:2 A5:2 F5:4 r:4 | G5:4 E5:4 C5:4 r:4 | D5:2 C5:2 B4:2 A4:2 G4:4 r:4 |
    E5:4 C5:4 G4:4 r:4  | A4:2 C5:2 D5:2 E5:2 G5:4 r:4 | A5:4 E5:4 C5:4 r:4  | A4:2 B4:2 C5:2 E5:2 A4:4 r:4  | D5:4 A4:4 F4:4 r:4  | G4:2 B4:2 D5:2 F5:2 D5:4 r:4   | C5:4 E5:4 C5:4 r:4 | G4:2 G4:2 B4:2 D5:2 B4:4 r:4 `);
  // Somebody sits there and waits, and yawns: up by thirds, and a long way off the top.
  const BENCH = tune(`
    r:4 E4:4 G4:4 B4:4 | A4:12 r:4 | r:4 D4:4 F4:4 A4:4 | G4:12 r:4 | r:4 C4:4 E4:4 G4:4 | A4:8 G4:4 F4:4 | E4:12 r:4 | r:16 |
    r:4 A4:4 C5:4 E5:4 | D5:8 C5:8 | r:4 F4:4 A4:4 D5:4 | F5:8 E5:8 | G5:4 E5:4 D5:4 C5:4 | A4:12 r:4 | B4:4 D5:4 F5:4 D5:4 | C5:12 r:4 `);
  const UP = tune('r:2 A4:2 r:2 A4:2 r:2 D5:6 | r:2 A4:2 r:2 A4:2 r:2 F5:6 | r:2 B4:2 r:2 B4:2 r:2 E5:6 | r:2 B4:2 r:2 B4:2 r:2 G5:6 | r:2 C5:2 r:2 C5:2 r:2 F5:6 | r:2 C5:2 r:2 C5:2 r:2 A5:6 | r:2 D5:2 r:2 D5:2 r:2 G5:6 | B5:4 B5:4 B5:4 r:4');
  const LATE = tune('r:16 | r:2 G4:2 r:2 G4:2 r:2 E4:6 | r:16 | r:2 A4:2 r:2 A4:2 r:2 F4:6 | r:16 | r:2 E4:2 r:2 E4:2 r:2 C5:6 | r:16 | r:2 D5:2 r:2 B4:2 r:2 G4:6');

  const GROOVES = {
    late: kit({
      kick: '9.......9....... | 9.......9.....6.', snare: '....8.......8... | ....8.......8..4', rim: '................ | ................', ghost: '.......3........ | .......3.3......', hat: '5.7.5.7.5.7.5.7. | 5.7.5.7.5.7.5.7.',
      open: '................ | ..............5.', ride: '6...6.4.6...6.4. | 6...6.4.6...6.4.', shaker: '4.5.4.5.4.5.4.5. | 4.5.4.5.4.5.4.5.', bongo: '................ | ..........4.5.5.',
    }),
    leap: kit({
      kick: '9...7...9...7... | 9...7...9.9.7...', snare: '....8.......8... | ....8.......8.5.', rim: '................ | ................', ghost: '..3....3..3....3 | ..3....3..3.....', hat: '5.8.5.8.5.8.5.8. | 5.8.5.8.5.8.5.8.',
      open: '..6............. | ..6.............', ride: '7.4.7.4.7.4.7.4. | 7.4.7.4.7.4.7.4.', shaker: '4354435443544354 | 4354435443544354', bongo: '......5...5...5. | ......5...5.5.5.',
    }),
    // Boots on a wooden floor, both of them left.
    floor: kit({
      kick: '8.......8....... | 8.......8.......', rim: '....7.......7... | ....7.......7..4', snare: '................ | ................', ghost: '................ | ................', hat: '..5...5...5...5. | ..5...5...5...5.', open: '................ | ................',
      ride: '................ | ................', shaker: '................ | ................', bongo: '..4...4...4...4. | ..4...4...4.4.4.', clomp: '9...8...9.8..... | 9...8...9.8.9...',
    }),
    tiptoe: kit({
      kick: '8...........6... | 8.......6.......', rim: '....7.....5..... | ....7.....5.7...', snare: '................ | ................', ghost: '................ | ................', hat: '4.5.4.5.4.5.4.5. | 4.5.4.5.4.5.4.5.', open: '................ | ................',
      ride: '................ | ................', shaker: '..4...4...4...4. | ..4...4...4...4.', bongo: '6..4..6.4..4..6. | 6..4..6.4..4.55.', clomp: '................ | ................',
    }),
    half: kit({ kick: '8............... | 8.........5.....', rim: '........7....... | ........7.......', hat: '4...4...4...4... | 4...4...4...4.4.', shaker: '..3...3...3...3. | ..3...3...3...3.' }),
    rest: kit({ kick: '6.......6....... | 6.......6.......', rim: '....5.......5... | ....5.......5...', hat: '3.5.3.5.3.5.3.5. | 3.5.3.5.3.5.3.5.', shaker: '..3...3...3...3. | ..3...3...3...3.' }),
  };
  // Something falls down the stairs, and then somebody after it.
  const FILLS = [
    kit({ snare: '8.6.8.6.8866886.', kick: '9.......9.......', hat: '5...............' }), kit({ snare: '....8.....8.8.99', kick: '9.......9.......', bongo: '6.66..6.6.......' }),
    kit({ snare: '9.......9...9...', kick: '9...9...9...9...', hat: '................', bongo: '..66..66..66..66' }),
  ];

  const low = [note('G1'), note('D3')], line = (s) => walk(s.replaceAll('\n', '')); // sixteen bars do not fit on one line
  const PARTS = {
    chop:   { on: 'skank', chord: true, vel: 1, release: 0.02, bars: strum('..8...8...8...8. | ..8...8...8...86') },
    // The same with one hand in the pocket: in the menus nothing else is going on, and there it would be all edge.
    wait:   { on: 'skank', chord: true, vel: 0.6, release: 0.02, bars: strum('..8...8...8...8. | ..8...8...8..... ') },
    prod:   { on: 'puff', chord: true, vel: 0.8, release: 0.02, need: 0.35, bars: strum('..7-..7-..7-..7- ') },
    hum:    { on: 'organ', chord: true, vel: 0.7, release: 0.1, bars: strum('6--------------- ') },
    hey:    { on: 'shout', chord: true, vel: 0.85, release: 0.05, bars: strum('................ | ............7.8. | ................ | ..............9. ') },
    hoo:    { on: 'shout', chord: true, vel: 0.8, release: 0.05, bars: strum('................ | ................ | ................ | ........8.7.8--. ') },
    // Four steps to the bar, all the way up and all the way down again.
    trot:   { on: 'dog', low, vel: 1, release: 0.04, bars: line(`
      R--.3--.5--.6--. | 8--.6--.5--.3--. | R--.3--.5--.6--. | 5--.3--.R--.n--. | R--.3--.5--.3--. | R--.3--.5--.n--. | R--.3--.R--.n--. | R--.3--.5--.n--. |
      R--.R-3-5--.6--. | 8--.7--.5--.3--. | R--.3--.5--.R--. | R--.5--.3--.n--. | R--.3--.5--.8--. | 8--.5--.3--.n--. | R--.3--.5--.n--. | R---R---R---..5- `) },
    dash:   { on: 'dog', low, vel: 1, release: 0.04, bars: line(`
      R--.3--.5--.3--. | 8--.5--.3--.5--. | R--.3--.5--.3--. | 8--.5--.3--.5--. | R--.3--.5--.3--. | 8-8-5--.3--.5--. | R--.3--.5--.6--. | 8--.7--.5--.3--. |
      R--.R-3-5--.3--. | 8--.5--.3--.5--. | R--.3--.5--.3--. | 8--.5--.3--.n--. | R--.3--.R--.n--. | R--.3--.5--.n--. | R--.3-3-5--.3--. | R---....5---3--- `) },
    push:   { on: 'dog', low, vel: 1, release: 0.04, bars: walk('R--.3--.5--.3--. | R--.R-3-5--.n--. ') },
    lope:   { on: 'dog', low, vel: 1, release: 0.05, bars: walk('R-----5-8---5--- | R-----5-8---..n- ') },
    oom:    { on: 'dog', low, vel: 1, release: 0.04, bars: walk('R---....5---.... | R---....5---3-n- ') },
    sneak:  { on: 'dog', low, vel: 1, release: 0.03, bars: walk('R-..5-..R-..5-.. | R-..5-..8-..n-.. ') },
    stand:  { on: 'dog', low, vel: 0.9, release: 0.15, bars: walk('R-------5---....  | R-----------n--- ') },
    pick:   { on: 'nylon', from: note('G4'), vel: 0.5, need: 0.45, sway: 0.5, bars: pick('..2...1...3...2. | ..1...0...2..... | ..3...2...1...2. | ..0...1...2...3. ') },
  };
  const need = { ...NODRUMS, shaker: NEVER, bongo: NEVER, clomp: NEVER, prod: NEVER, pick: NEVER };
  const as = (on, vel) => (score, o) => ({ score, on, vel, ...o }), horn = as('horn', 0.8), reed = as('reed', 0.75), nylon = as('nylon', 0.9), bone = as('bone', 0.9);
  const section = (o) => [horn(LEFT, o), horn(RIGHT, { vel: 0.6, ...o })];
  const verse = list('C C F F C Am Dm G C C7 F Fm C Am G C'), floor = list('C C G G F F C G C C Am Am Dm G C G');
  const SECTIONS = {
    title: { chords: list('C C G G F F C C Am Am Dm Dm C Am G C'), parts: list('hum wait oom'), need, takes: [[nylon(BENCH)], [bone(BENCH, { down: 12 })]], loud: 0.8, then: 'title' },
    intro: { chords: list('C C G G'), groove: 'late', parts: list('chop push'), need: { ...need, hat: 0, clomp: 0 }, takes: [[horn(LEFT, { to: 32, vel: 0.6 })]], lanes: { drum: [900, 1500, 3000, 7000, 15000], riff: [700, 1200, 2200, 4000, 9000] }, then: 'build' },
    dropin: { chords: list('Dm Dm G G'), groove: 'late', parts: list('chop push'), need: { ...need, hat: 0 }, takes: [[horn(LEFT, { from: 96, to: 112, at: -96, vel: 0.6 }), horn(LEFT, { from: 96, to: 128, at: -80, vel: 0.6 })]], lanes: { drum: [900, 1500, 3000, 7000, 15000], riff: [700, 1200, 2200, 4000, 9000] }, then: 'build' },
    build: { chords: list('F Fm G G'), groove: 'leap', parts: list('chop push prod'), need: { hat: 0, kick: 0, snare: 0, bongo: 0, shaker: 0, ride: NEVER, prod: 0 }, takes: [[horn(UP, { from: 96, at: -64 }), horn(UP, { from: 96, at: -64, down: 12, vel: 0.6 })]], lanes: { drum: [2500, 5000, 9000, 14000, 18000], riff: [1500, 3000, 6000, 10000, 15000] }, gap: true, then: null },
    fall: { chords: verse, groove: 'late', parts: list('chop trot hey'), drop: true, takes: [section(), [...section({ to: 128 }), reed(LEFT, { from: 128 }), bone(RIGHT, { from: 128, down: 12 })], [bone(LEFT, { down: 12, to: 128 }), reed(RIGHT, { to: 128, vel: 0.5 }), ...section({ from: 128 })]] },
    sunrise: { chords: list('F G C Am F G C C7 F G Em Am Dm G C C'), groove: 'leap', parts: list('chop prod dash hoo'), drop: true, takes: [[reed(STAIRS)], [horn(STAIRS), bone(STAIRS, { down: 12, vel: 0.6 })], [nylon(STAIRS, { to: 128 }), reed(STAIRS, { from: 128 }), horn(STAIRS, { from: 128, down: 12, vel: 0.5 })]] },
    couloir: { chords: list('Am Am E7 E7 Am Am Dm E7 F F C Am Dm E7 Am E7'), groove: 'tiptoe', parts: list('chop sneak'), drop: true, dark: true, takes: [[bone(TIPTOE)], [horn(TIPTOE, { vel: 0.6 }), reed(TIPTOE, { up: 12, from: 128, vel: 0.5 })], [nylon(TIPTOE, { up: 12, to: 128 }), bone(TIPTOE, { from: 128 })]] },
    glades: { chords: floor, groove: 'floor', parts: list('chop oom'), drop: true, takes: [[nylon(STOMP, { vel: 1.1 })], [reed(STOMP, { to: 128 }), bone(STOMP, { from: 128, down: 12 })], [bone(STOMP, { down: 12 }), nylon(STOMP, { vel: 0.6 })]] },
    creek: { chords: list('C C G G F F C C Am Am Dm Dm C Am G C'), groove: 'floor', parts: list('hum chop lope'), drop: true, takes: [[bone(BENCH, { down: 12 })], [reed(BENCH)]] },
    open: { chords: list('C C F F Am Am G G'), groove: 'half', parts: list('hum stand pick'), loud: 1.25, takes: [[bone(LATE)], [horn(LATE, { vel: 1.2 })]] },
    climb: { chords: list('Dm Dm Em Em F F G G'), groove: 'leap', parts: list('chop push prod'), need: { prod: 0 }, takes: [[horn(UP), horn(UP, { down: 12, vel: 0.6 })]] },
    glory: { chords: verse, groove: 'leap', parts: list('chop trot prod hey'), drop: true, need: { more: 0, prod: 0, hey: 0 }, takes: [[...section(), reed(LEFT, { vel: 0.5 }), bone(RIGHT, { down: 12, vel: 0.6 })]] },
    snowed: { chords: list('Am Am F F'), parts: list('hum'), need, takes: [[bone(LATE, { from: 80, to: 96, at: -64, vel: 0.6 })]], then: 'snowed' },
    dig: { chords: list('Dm Dm G G'), groove: 'leap', parts: list('chop push'), need: { kick: 0, snare: 0, hat: 0, bongo: 0 }, takes: [[]], lanes: { drum: [700, 1400, 3500, 8000, 16000], riff: [500, 900, 2000, 5000, 11000] }, gap: true, then: null },
    summit: { chords: list('F C'), parts: list('hum stand'), need, takes: [[]], then: 'results' },
    results: { chords: floor, groove: 'rest', parts: list('chop oom hum'), need: { ...need, hat: 0, kick: 0, rim: 0, shaker: 0 }, takes: [[bone(STOMP, { down: 12, vel: 0.8 })], [nylon(STOMP)]], then: 'results' },
  };

  return {
    ...band, BAND: 'boots', BPM: 152, LAZY: 0, ROLL: 0.3, SHIFT: -2, HOME: 'C', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, LANES: ['shaker', 'bongo', 'clomp'], RIPE: [4, 8], TURN: 4,
    NUDGE: kit({ snare: '....8.....6.8.6.', bongo: '..5...5..55.5.5.' }),
    NEED: { ...band.NEED, snare: 0.1, ghost: 0.4, clomp: 0.05, shaker: 0.45, bongo: 0.5, ride: 0.72 },
    PUMP: 0.15, ECHO: 3, GAIN: 0, LATE: {},
    HOW: { horn: { hold: 0.8, release: 0.05 }, reed: { hold: 0.88, release: 0.05, attack: 0.01 }, nylon: { hold: 1.3, release: 0.1 }, bone: { hold: 0.92, release: 0.05, glide: 0.075 } },
    DESK: {
      ...Object.fromEntries(list('snare ghost hat open ride shaker bongo rim').map((k) => [k, band.DESK[k]])),
      kick: [-10, 'drums', 0, 0], snare: [-13, 'drums', -14, 0], clomp: [-12, 'drums', -14, 0], skank: [-10, 'riff', -18, 0], organ: [-12, 'riff', -18, 0], puff: [-11, 'riff', -18, 0], shout: [-5.5, 'riff', -13, 0], dog: [-9, 'bass', 0, 0],
      reed: [-13, 'tape', -13, -16], horn: [-9.5, 'tape', -13, -18], nylon: [-9, 'tape', -13, -15], bone: [-9, 'tape', -13, -16],
    },
    RECIPES: {
      ...Object.fromEntries(list('skank organ reed horn nylon kick rim snare hat open shaker bongo').map((k) => [k, band.RECIPES[k]])),
      // The whole section on one chord, all late by a different amount.
      shout: { strum: true, len: 0.7, ch: 2, make(p, c) {
        const top = c.pad.slice(-3), out = p.hp(170, 0.5);
        [...top, top[2] + 5 > 72 ? top[0] + 12 : top[2] + 12].forEach((m, i) => { const f = hz(m), when = 0.006 * i, to = p.lp([[0, f * 1.6], [0.05, Math.min(6000, f * 9)], [0.2, Math.min(3600, f * 5)], [0.7, f * 3]], 0.7, p.pan([-0.6, 0.25, 0.6, -0.15][i], out));
          for (const d of [-7, 8]) p.osc('sawtooth', [[0, f * 0.95], [0.045 + when, f], [0.45, f], [0.69, f * 0.94]], [[0, 0], [when + 0.012, 0.2], [0.12, 0.15], [0.55, 0.13], [0.69, 0]], to, d); });
      } },
      // The organ for a quarter of a second, which is all the time it gets.
      puff: { strum: true, len: 0.3, ch: 2, make(p, c) {
        for (const side of [-1, 1]) { const g = p.lp(3600, 0.5, p.pan(side * 0.5)); for (const m of c.pad) for (const [k, v] of [[1, 0.2], [2, 0.16], [3, 0.1], [4, 0.07], [6, 0.03]]) p.osc('sine', hz(m) * k, [[0, 0], [0.003, v], [0.24, v * 0.9], [0.29, 0]], g, side * 3); p.noise([[0, 0], [0.0008, 0.16], [0.007, 0]], p.bp(2400, 1, g)); }
      } },
      // A bass as tall as its player, and plucked with the whole arm.
      dog: pitched([31, 36, 41, 46, 51], 1, (p, f) => {
        string(p, f, p.peak(190, 0.7, 5, p.lp(1900, 0.5)), { len: 1, v: 0.9, ring: 1.7, dull: 0.5, pick: 0.45, at: 0.27 });
        p.osc('sine', f, [[0, 0], [0.008, 0.42], [0.3, 0.26], [0.95, 0]]); p.noise([[0, 0], [0.001, 0.25], [0.014, 0]], p.bp(1300, 0.8), 'pink');
      }),
      // Trombone: rounder than the horns, and it can never quite decide where a note begins.
      bone: pitched([43, 49, 55, 61, 67, 73, 79], 1.8, (p, f) => {
        const out = p.peak(520, 0.8, 4, p.lp([[0, f * 1.4], [0.07, Math.min(4200, f * 7)], [0.35, Math.min(2800, f * 4.5)], [1.8, Math.min(2200, f * 3.4)]], 0.6)), a = (v) => [[0, 0], [0.03, v], [0.16, v * 0.85], [1.7, v * 0.75], [1.79, 0]];
        const o = p.osc('sawtooth', [[0, f * 0.975], [0.05, f]], a(0.5), out); p.osc('triangle', f, a(0.12), out); p.osc('sine', 5, [[0, 0.0001], [0.4, 0.0001], [0.8, 9], [1.8, 11]], o.detune); p.noise([[0, 0], [0.02, 0.1], [0.12, 0.015], [1.7, 0.012], [1.79, 0]], p.bp(f * 3, 0.8, out), 'pink');
      }),
      clomp: { variants: 3, ...shot(0.22, (p) => { const f = [205, 232, 268][Math.floor(p.r() * 3)], bus = p.drive(1.5); p.osc('sine', [[0, f * 1.4], [0.01, f]], [[0, 0], [0.0012, 0.5], [0.07, 0.15], [0.18, 0]], bus); p.osc('triangle', f * 2.72, [[0, 0], [0.001, 0.6], [0.06, 0.1], [0.12, 0]], bus); p.noise([[0, 0], [0.0008, 1.4], [0.03, 0]], p.bp(1100, 1.1, bus)); }) },
    },
  };
};
