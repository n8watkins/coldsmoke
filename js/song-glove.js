// Who Took My Glove: an inquiry in E, 102. The trumpets ask, the trombones say it wasn't them, and the bass knows more than it lets on.
import band, { only } from './band-chair.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, strum, walk, pick } = words, chair = band(words);
  // The third note is what `walk` plays for a 5. In this song that is a fourth wherever the thumb has the say.
  const CHORDS = {
    E7: chord('E1',  'G#3 D4 G4 B4', 'A1'),     // E7#9: both thirds at once, and neither of them will move over
    A9: chord('A1',  'G3 C#4 F#4 B4', 'D2'),    // A13
    B7: chord('B1',  'A3 D#4 F#4 D5', 'E2'),    // B7#9
    // Out in the sun, where nobody has been accused of anything yet.
    G:  chord('G1',  'B3 D4 F#4 A4'),           // Gmaj9
    A:  chord('A1',  'C#4 E4 F#4 B4'),          // A6/9
    Fm: chord('F#1', 'A3 C#4 E4 B4'),           // F#m7
    Bm: chord('B1',  'A3 D4 F#4 C#5'),          // Bm9
    C9: chord('C2',  'A#3 D4 E4 G4'),           // C9
    // Somebody is lying.
    Em: chord('E1',  'G3 B3 D4 F#4', 'A1'),     // Em9
    F9: chord('F1',  'A3 D#4 G4 C5', 'A#1'),    // F9, a half step up, like a pair of eyebrows
    // Between the trees.
    D:  chord('D2',  'F#3 B3 E4 A4'),           // D6/9
    G7: chord('G1',  'F3 B3 E4 A4'),            // G13: one finger moves
    E9: chord('E1',  'G#3 D4 F#4 B4'),          // E9
    CM: chord('C2',  'B3 D4 E4 G4'),            // Cmaj9
    Am: chord('A1',  'G3 B3 C4 E4'),            // Am9
    D7: chord('D2',  'F#3 C4 E4 B4'),           // D13
    // Up the stairs.
    F7: chord('F1',  'A3 D#4 G#4 C5', 'A#1'),   // F7#9
    Fs: chord('F#1', 'A#3 E4 A4 C#5', 'B1'),    // F#7#9
    // It was on the heater all the time.
    AM: chord('A1',  'G#3 C#4 E4 B4'),          // Amaj9
    Gm: chord('G#1', 'F#3 B3 D#4 B4'),          // G#m7
    F9m: chord('F#1', 'G#3 A3 C#4 E4'),         // F#m9
    B9: chord('B1',  'A3 D#4 G#4 C#5'),         // B13
    E6: chord('E1',  'G#3 C#4 F#4 B4'),         // E6/9
  };

  // Who took my glove? One rhythm, long short short long, and the whole song is made of it.
  const ASK = tune(`
    r:2 B4:2 D5:1 E5:1 G5:4 r:6  | r:2 B4:2 D5:1 E5:1 A5:2 G5:2 r:6 | r:2 B4:2 D5:1 E5:1 G5:4 r:6 | r:2 G5:2 E5:1 D5:1 E5:4 r:6 |
    r:2 E5:2 G5:1 A5:1 C#6:4 r:6 | r:2 C#6:2 B5:1 A5:1 G5:4 r:6     | G5:2 E5:1 D5:1 B4:4 r:8     | A5:2 F#5:1 D#5:1 B4:4 r:8  `);
  const UNDER = tune(`
    r:2 G4:2 B4:1 B4:1 D5:4 r:6  | r:2 G4:2 B4:1 B4:1 E5:2 D5:2 r:6 | r:2 G4:2 B4:1 B4:1 D5:4 r:6 | r:2 D5:2 B4:1 B4:1 B4:4 r:6 |
    r:2 C#5:2 E5:1 F#5:1 A5:4 r:6 | r:2 A5:2 G5:1 F#5:1 E5:4 r:6    | D5:2 B4:1 B4:1 G4:4 r:8     | F#5:2 D#5:1 B4:1 F#4:4 r:8 `);
  // Not me. Wasn't me. Not me. Ask the man with the dog. And at the end they are all of one opinion, until somebody looks at his own hand.
  const DENY = tune(`
    r:12 G3:2 E3:2  | r:11 A3:1 G3:2 E3:2 | r:12 G3:2 E3:2          | r:9 E3:1 G3:1 A3:1 B3:1 D4:1 E4:2 |
    r:12 C#4:2 A3:2 | r:11 D4:1 C#4:2 A3:2 | G4:2 E4:1 D4:1 B3:4 r:8 | A4:2 F#4:1 D#4:1 B3:4 r:4 F#3:1 r:3 `);

  // The same question on a chairlift, where there is time for it, and time to ask it again on the way up.
  const LIFT = tune(`
    B4:4 D5:2 E5:2 F#5:8 | r:2 E5:2 F#5:1 E5:1 C#5:6 r:4 | A4:4 C#5:2 F#5:2 E5:8  | r:2 D5:2 E5:1 D5:1 B4:6 r:4  |
    B4:4 D5:2 E5:2 A5:8  | A5:3 G5:1 F#5:4 E5:4 C#5:4    | D5:4 E5:2 G5:2 A#5:8 | A5:4 F#5:2 D#5:2 B4:6 r:2  `);
  const PILLARS = tune(`
    r:10 B3:2 D4:2 E4:2 | r:10 C#4:2 B3:2 A3:2 | r:10 A3:2 B3:2 C#4:2 | r:10 F#4:2 E4:2 D4:2  |
    r:10 B3:2 D4:2 F#4:2 | r:10 A4:2 G4:2 F#4:2 | r:10 E4:2 D4:2 C4:2  | r:10 D#4:2 F#4:2 B3:2 `);
  // Now it is the low ones who want to know, and they are not laughing.
  const ACCUSE = tune(`
    E3:2 G3:1 F#3:1 E3:8 r:4 | r:16 | F3:2 A3:1 G3:1 F3:8 r:4  | r:16 |
    B3:2 D4:1 C#4:1 B3:8 r:4 | r:16 | C4:2 E4:1 D4:1 C4:8 r:4  | D#4:2 F#4:1 A4:1 B4:4 r:8 `);
  const EXCUSES = tune(`
    r:16 | r:4 B4:1 r:1 D5:1 r:3 E5:2 r:1 D5:1 r:2 | r:16 | r:4 C5:1 r:1 D#5:1 r:3 F5:2 r:1 D#5:1 r:2 |
    r:16 | r:4 B4:1 r:1 E5:1 r:3 G5:2 r:1 E5:1 r:2 | r:12 E5:1 r:1 G5:2 | D#5:2 F#5:1 A5:1 B5:4 r:8 `);
  // Looking under every tree. Under this one? No. And that one over there?
  const SEARCH = tune(`
    F#4:2 A4:1 B4:1 D5:4 r:2 B4:1 r:1 A4:2 r:2 | r:2 E4:2 A4:1 B4:1 E5:3 D5:1 B4:4 r:2  | F#4:2 A4:1 B4:1 D5:4 r:2 F#5:1 r:1 E5:2 r:2 | r:2 D5:2 B4:1 A4:1 B4:6 r:4         |
    r:2 F#5:3 E5:1 D5:2 C#5:2 B4:4 r:2         | r:2 D5:2 E5:1 D5:1 B4:4 r:2 G#4:2 B4:2 | D5:2 B4:1 D5:1 A5:6 r:2 F#5:2 E5:2        | F#5:2 E5:1 C#5:1 B4:2 C#5:2 A4:4 r:4 `);
  // What the bass has to say about it.
  const WITNESS = tune(`
    r:3 E3:1 G3:1 r:1 A3:1 r:1 B3:2 r:6  | r:3 B3:1 A3:1 r:1 G3:1 r:1 E3:2 r:6 | r:3 C#3:1 E3:1 r:1 F#3:1 r:1 G3:2 r:6 | r:3 B3:1 A3:1 r:1 G3:1 r:1 A3:2 r:6 |
    r:3 E3:1 G3:1 r:1 A3:1 r:1 B3:2 r:2 B3:1 r:3 | r:3 B3:1 A3:1 r:1 G3:1 r:1 E3:2 r:2 G3:1 r:3 | r:3 C3:1 E3:1 r:1 G3:1 r:1 A#3:2 r:6 | r:3 B3:1 A3:1 r:1 F#3:1 r:1 D#3:2 B3:2 r:4 `);
  const HUMS = tune(`
    r:10 E3:6 | r:10 D3:6 | r:10 G3:6 | r:10 E3:6 | r:10 E3:6 | r:10 D3:6 | r:10 E3:6 | r:10 F#3:2 A3:2 B3:2 `);
  const ANYBODY = tune('r:4 E5:4 G5:8 | r:4 F#5:4 D5:8 | r:4 E5:4 C5:8 | r:4 D5:4 F#5:8');
  const STAIRS = tune(`
    B4:2 D5:1 E5:1 G5:4 B4:2 D5:1 E5:1 G5:4 | C5:2 D#5:1 F5:1 G#5:4 C5:2 D#5:1 F5:1 G#5:4 |
    C#5:2 E5:1 F#5:1 A5:4 C#5:2 E5:1 F#5:1 A5:4 | D#5:2 F#5:1 A5:1 B5:4 A5:1 B5:1 D6:6 `);
  // In the hut, before anybody has noticed.
  const POCKET = tune(`
    r:2 B4:2 D5:1 E5:1 G5:4 r:6  | r:2 B4:2 C#5:1 E5:1 F#5:4 r:6 | r:2 B4:2 D5:1 E5:1 G5:2 E5:2 r:6 | r:2 E5:2 C#5:1 B4:1 A4:4 r:6 |
    r:2 D5:2 E5:1 F#5:1 A5:4 r:6 | r:2 C#5:2 E5:1 F#5:1 E5:4 r:6 | G4:3 A#4:1 r:1 C5:1 E5:4 r:6 | D#5:2 F#5:1 A5:1 B5:6 r:6 `);
  const SHRUG = tune(`
    r:12 G3:2 E3:2 | r:12 C#4:2 A3:2 | r:12 G3:2 E3:2 | r:12 C#4:2 A3:2 | r:12 B3:2 D4:2 | r:12 C#4:2 A3:2 | r:12 E4:2 C4:2 | r:12 A3:2 B3:2 `);
  // And there it was. The question comes home in major, and this time the low ones say: there you go.
  const FOUND = tune(`
    r:2 B4:2 C#5:1 E5:1 G#5:4 r:6 | r:2 B4:2 C#5:1 D#5:1 F#5:4 r:6 | r:2 A4:2 B4:1 C#5:1 E5:4 r:6 | r:2 D#5:2 C#5:1 B4:1 C#5:4 r:6 |
    r:2 B4:2 C#5:1 E5:1 G#5:4 r:6 | r:2 C#5:2 D#5:1 F#5:1 A5:4 r:6 | G#5:4 F#5:2 E5:2 B4:8        | r:2 B4:2 C#5:1 E5:1 F#5:2 E5:4 r:4 `);
  const AHA = tune('B4:2 C#5:1 E5:1 G#5:8 r:4'), AHA2 = tune('G#4:2 B4:1 B4:1 E5:8 r:4');
  const THERE = tune(`
    r:12 C#4:2 E4:2 | r:12 B3:2 D#4:2 | r:12 A3:2 C#4:2 | r:12 A3:2 B3:2 | r:12 C#4:2 E4:2 | r:12 D#4:2 F#4:2 | r:16 | r:12 G#3:2 E3:2 `);

  const GROOVES = {
    // On the one. Everything else is a matter of opinion.
    one: kit({
      kick: '9.....8...8..... | 9.....8...8....5', snare: '....9.......9... | ....9.......9...', ghost: '.4.....4.4.....4 | .4.....4.4...4.4', hat: '7.547.5.7.547.5. | 7.547.5.7.547.5.', open: '..............7. | ..........7.....',
      chk: '..5..4.5..5..4.5 | ..5..4.5..5..4.5', conga: '................ | ................', tamb: '....6.......6... | ....6.......6...', tumba: '...6.......6..6. | ...6.......6..6.',
    }),
    sun: kit({
      kick: '9..7....9.7..... | 9..7....9.7...6.', snare: '....9.......9... | ....9.......9...', ghost: '.......4.4...... | .......4.4.....4', hat: '7.6.7.6.7.6.7.6. | 7.6.7.6.7.6.7...', open: '................ | ..............8.', tamb: '6466646664666466 | 6466646664666466', conga: '..6...66..6...66 | ..6...66..6..6.6', chk: '................ | ................',
    }),
    // The detectives are on their way, and they are running.
    chase: kit({
      kick: '9..7..9.....7... | 9..7..9....7....', snare: '....8.......8..4 | ....8.......8.4.', hat: '7555755575557555 | 7555755575557555', open: '................ | ................', conga: '6..66.6..66.6.6. | 6..66.6..66.6.66', tumba: '.66....66....6.6 | .66....66....6..', tomlo: '................ | ............8.8.', chk: '................ | ................',
    }),
    wood: kit({
      kick: '8.....6.8....... | 8.....6.8.....6.', rim: '....8..5....8... | ....8..5....8..5', shaker: '7353735373537353 | 7353735373537353', cow: '7..5..7...5.7... | 7..5..7...5.7.5.', conga: '..66..6...66..6. | ..66..6...66.6.6', tumba: '6.....66......66 | 6.....66......6.', hat: '................ | ................',
    }),
    mud: kit({
      kick: '9.........9...8. | 9......9..9...7.', snare: '....9.......9... | ....9.......9...', ghost: '.......4.....4.4 | .4.....4.....4.4', clap: '....8.......8... | ....8.......8...', hat: '6.6.6.6.6.6.6.6. | 6.6.6.6.6.6.6.6.', open: '................ | ..............7.', tumba: '...7..7......7.. | ...7..7......7.7',
    }),
    half: kit({ kick: '9.....7......... | 9.....7.......5.', rim: '........8....... | ........8.......', hat: '6...5...6...5.5. | 6...5...6...5.5.', shaker: '5353535353535353 | 5353535353535353', conga: '...5..5......55. | ...5..5......5.5' }),
    rest: kit({ kick: '7.....6...6..... | 7.....6...6....4', rim: '....7.......7... | ....7.......7...', hat: '5...5...5...5... | 5...5...5...5...', shaker: '5343534353435343 | 5343534353435343', conga: '...4...4......4. | ...4...4......44' }),
  };
  const FILLS = [
    kit({ kick: '9.....8...8.....', snare: '....9..7.7.9.779', ghost: '................', hat: '7.547.5.7.......', open: '................' }),
    // Everybody stops, except the person who did it.
    kit({ kick: '9...............', snare: '....9...........', ghost: '................', hat: '7.54............', open: '..............9.', chk: '................' }),
    kit({ kick: '9.....8.8.......', snare: '....9.........77', tomhi: '.........8.8....', tomlo: '............8.8.', ghost: '................', hat: '7.547.5.........' }),
    kit({ kick: '9.....8...8..8..', snare: '....9.......9.9.', clap: '....8.......8.88', hat: '7.547.5.7.547...', open: '................' }),
  ];

  const low = [note('E1'), note('F2')], high = [note('E2'), note('C4')], walks = [note('E1'), note('D#3')];
  const PARTS = {
    // The thumb and the finger of one and the same hand.
    slap:   { on: 'thumb', low, vel: 0.95, need: 0.05, bars: walk('R-....R...35-... | R-....R...5.67.n') },
    snap:   { on: 'tug', low: high, vel: 0.85, need: 0.05, bars: walk('...87........8.. | ...87..6.7....8.') },
    stride: { on: 'thumb', low, vel: 0.95, need: 0.05, bars: walk('R-.R....R-R..... | R-.R....R-5...n.') },
    flip:   { on: 'tug', low: high, vel: 0.75, need: 0.05, bars: walk('.....8.8.....8.. | .....8.8....8..6') },
    run:    { on: 'thumb', low, vel: 0.95, need: 0.05, bars: walk('R..R..R.R..R7.R. | R..R..R.R..R7.n.') },
    glance: { on: 'tug', low: high, vel: 0.75, need: 0.2, bars: walk('..8..8.......8.8 | ..8..8.......87.') },
    thump1: { on: 'thumb', low, vel: 1, need: 0.05, bars: walk('R-R....R..R-..7. | R-R....R..R-7.n.') },
    amble:  { on: 'finger', low: walks, vel: 1, need: 0.05, bars: walk('R--.5-6-..R-8-6- | R--.5-6-..R-5-n-') },
    doze:   { on: 'finger', low: walks, vel: 0.95, need: 0.05, bars: walk('R-....R...35-... | R-....R...5.67.n') },
    long:   { on: 'finger', low: walks, vel: 0.9, need: 0.05, release: 0.12, bars: walk('R-----R-----5-6- ') },
    quack:  { on: 'clav', from: note('B3'), vel: 0.55, need: 0.32, release: 0.02, sway: 0.5, bars: pick('0.1....0..23.1.. | 0.1....0..2.31.0') },
    fret:   { on: 'clav', low: [note('E4'), note('E5')], vel: 0.5, need: 0.1, release: 0.015, sway: 0.5, bars: walk('R.8R.7R.8.R7.R57 | R.8R.7R.8.R75.7.') },
    patter: { on: 'clav', from: note('E4'), vel: 0.55, need: 0.2, release: 0.02, sway: 0.5, bars: pick('..1..1.0..1..1.2 | ..1..1.0..1.2.1.') },
    chop:   { on: 'scratch', chord: true, vel: 0.85, need: 0.36, release: 0.02, bars: strum('9........7...... | 9........7..7...') },
    upbeat: { on: 'scratch', chord: true, vel: 0.85, need: 0.15, release: 0.03, bars: strum('..8-..8...8-..8. | ..8-..8...8-.7.8') },
    lazy:   { on: 'scratch', chord: true, vel: 0.65, need: 0.1, release: 0.05, bars: strum('....7--......6.. | ....7--...6..7-.') },
    one:    { on: 'stabs', chord: true, vel: 0.95, need: 0.35, release: 0.05, bars: strum('9-.............. | ................') },
    pushes: { on: 'stabs', chord: true, vel: 0.85, need: 0.35, release: 0.05, bars: strum('................ | ..............9- ') },
    hum1:   { on: 'bones', from: note('E3'), vel: 0.3, need: 0.25, attack: 0.05, release: 0.05, pan: -0.5, bars: pick('0-----..0---.... ') },
    hum2:   { on: 'bones', from: note('E3'), vel: 0.27, need: 0.35, attack: 0.05, release: 0.05, pan: 0.5, bars: pick('2-----..2---.... ') },
    ring:   { on: 'stabs', chord: true, vel: 0.9, need: 0, release: 0.12, bars: strum('9-......9-......') },
  };
  const need = { ...NODRUMS, stomp: NEVER, clap: NEVER, tamb: NEVER, shaker: NEVER, conga: NEVER, tumba: NEVER, chk: NEVER, tomhi: NEVER, tomlo: NEVER, zap: NEVER, cow: NEVER };
  const lips = (score, o) => ({ score, on: 'brass', vel: 0.9, ...o }), slide = (score, o) => ({ score, on: 'bones', vel: 0.95, ...o }), quick = (score, o) => ({ score, on: 'clav', vel: 0.9, ...o }), third = (score, o) => ({ score, on: 'brass', vel: 0.55, need: 'more', ...o });
  const SECTIONS = {
    title: { chords: list('E7 A9 E7 A9 G A C9 B7'), groove: 'rest', parts: list('doze lazy'), need: { ...need, kick: 0, rim: 0, shaker: 0, hat: 0, conga: 0 }, takes: [[quick(POCKET, { vel: 0.7 }), slide(SHRUG, { vel: 0.5 })], [lips(POCKET, { vel: 0.4 }), slide(SHRUG, { vel: 0.5 })]], then: 'title' },
    intro: { chords: list('E7 E7 E7 E7'), groove: 'one', parts: list('slap snap quack'), need: { ...need, hat: 0, slap: 0, snap: 0, quack: 0.2, kick: 0.4, snare: 0.5 }, takes: [[slide(DENY, { to: 48, vel: 0.7 })]], lanes: { drum: [1500, 3000, 6000, 12000, 18000], riff: [900, 1500, 3000, 7000, 14000] }, then: 'build' },
    dropin: { chords: list('A9 B7'), groove: 'one', parts: list('slap snap'), need: { ...need, hat: 0, slap: 0, snap: 0 }, takes: [[]], lanes: { drum: [900, 3000, 12000], riff: [700, 2500, 9000] }, then: 'build' },
    build: { chords: list('A9 C9 B7'), groove: 'one', parts: list('slap snap quack'), need: { hat: 0, kick: 0, clap: 0.1, snare: NEVER, slap: 0, snap: 0, quack: 0 }, takes: [[]], lanes: { drum: [3000, 7000, 12000, 18000], riff: [2000, 5000, 9000, 16000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('E7 E7 E7 E7 A9 A9 E7 B7'), groove: 'one', parts: list('slap snap quack chop one'), drop: true, takes: [[lips(ASK), slide(DENY)], [lips(ASK), slide(DENY), third(UNDER)], [quick(ASK, { to: 64 }), lips(ASK, { from: 64 }), slide(DENY), third(UNDER, { from: 64 })]] },
    sunrise: { chords: list('G A Fm Bm G A C9 B7'), groove: 'sun', parts: list('stride flip upbeat hum1 hum2'), drop: true, takes: [[lips(LIFT)], [lips(LIFT), slide(PILLARS, { vel: 0.8 }), lips(LIFT, { down: 12, vel: 0.5 })]] },
    couloir: { chords: list('Em Em F9 F9 Em Em C9 B7'), groove: 'chase', parts: list('run glance fret'), drop: true, dark: true, takes: [[slide(ACCUSE)], [slide(ACCUSE), lips(EXCUSES)]] },
    glades: { chords: list('D G7 D G7 Bm E9 G A'), groove: 'wood', parts: list('amble lazy'), need: { snare: NEVER }, drop: true, takes: [[quick(SEARCH)], [quick(SEARCH), lips(SEARCH, { vel: 0.35, need: 'more' })]] },
    gully: { chords: list('Em Em A9 A9 Em Em C9 B7'), groove: 'mud', parts: list('thump1 patter'), drop: true, takes: [[{ score: WITNESS, on: 'tug', vel: 1.05 }], [{ score: WITNESS, on: 'tug', vel: 1.05 }, slide(HUMS, { vel: 0.7 })]] },
    open: { chords: list('CM Bm Am D7'), groove: 'half', parts: list('long lazy hum1 hum2'), takes: [[lips(ANYBODY, { vel: 0.55 })], [lips(ANYBODY, { vel: 0.55 }), slide(ANYBODY, { down: 12, at: 2, vel: 0.4 })]] },
    climb: { chords: list('E7 F7 Fs B7'), groove: 'one', parts: list('slap snap'), need: { snap: 0 }, riser: 2, takes: [[lips(STAIRS), slide(STAIRS, { down: 12, to: 48, vel: 0.7 }), slide(STAIRS, { down: 24, from: 48, vel: 0.8 })]] },
    glory: { chords: list('E7 E7 E7 E7 A9 A9 E7 B7'), groove: 'one', parts: list('slap snap quack chop one pushes'), drop: true, need: { more: 0, clap: 0, tamb: 0, one: 0, chop: 0.1 }, takes: [[lips(ASK), slide(DENY), lips(UNDER, { vel: 0.6 }), quick(ASK, { vel: 0.5 })]] },
    snowed: { chords: list('E7 A9'), parts: list('lazy'), need, takes: [[slide(SHRUG, { vel: 0.5, to: 32 })]], then: 'snowed' },
    dig: { chords: list('A9 B7'), groove: 'one', parts: list('slap snap'), need: { kick: 0, hat: 0, snare: NEVER, clap: 0, slap: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [400, 1200, 8000] }, gap: true, then: null },
    summit: { chords: list('E6'), parts: list('long ring'), need: { ...need, ring: 0 }, takes: [[lips(AHA), lips(AHA2, { vel: 0.6 }), slide(AHA, { down: 12 })]], then: 'results' },
    results: { chords: list('AM Gm F9m B9 AM B9 E6 E6'), groove: 'rest', parts: list('amble lazy'), need: { ...need, kick: 0, rim: 0, shaker: 0, hat: 0, conga: 0 }, takes: [[lips(FOUND, { vel: 0.5 }), slide(THERE, { vel: 0.5 })], [quick(FOUND, { vel: 0.8 }), slide(THERE, { vel: 0.5 })]], then: 'results' },
  };

  return {
    ...chair, BPM: 102, LAZY: 0.14, SHIFT: 0, HOME: 'E7', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, RIPE: [2, 8], TURN: 4,
    // Nobody plays the violin tonight, so the horns may stand in front.
    DESK: { ...chair.DESK, brass: [-7.5, 'tape', -17, 0], bones: [-5.5, 'tape', -18, 0], clav: [-12, 'riff', -26, 0], tug: [-12.5, 'riffBass', -28, 0], snare: [-9.5, 'drums', -22, 0], scratch: [-15.5, 'riff', -24, 0] },
    HOW: { ...chair.HOW, brass: { ...chair.HOW.brass, pan: -0.3 }, bones: { ...chair.HOW.bones, pan: 0.45 } }, // they sit on opposite sides of the stage, for good reasons
    NUDGE: kit({ snare: '....9.......9..7', hat: '7.547.5.7.547...', open: '..............8.' }),
    RECIPES: only(chair.RECIPES, 'kick snare ghost clap rim hat open tamb shaker conga tumba tomhi tomlo cow chk finger thumb tug scratch clav brass bones stabs'),
    PLAYLIST: {
      'Bunny slope': ['fall', 'glades', 'sunrise'], 'Summit bowl': ['sunrise', 'fall', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'gully'], 'The throat': ['couloir', 'gully'], Glades: ['glades', 'sunrise', 'glades', 'open'], 'The creek': ['gully', 'open', 'glades'], Deadfall: ['gully', 'glades'],
      'Big timber': ['glades', 'open', 'fall', 'sunrise'], 'Dark timber': ['glades', 'couloir', 'open', 'glades'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'couloir', 'fall'],
      'The roots': ['gully', 'open', 'gully'], 'Root canal': ['gully', 'fall', 'gully'], Windfall: ['glades', 'gully', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'couloir'], 'The squeeze': ['couloir', 'gully', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['fall', 'sunrise', 'couloir', 'gully', 'open'], 'Jib yard': ['gully', 'fall', 'sunrise'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['fall', 'gully', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'gully', 'couloir', 'open', 'glades'],
    },
    NEED: { ...chair.NEED, chk: 0.4, ghost: 0.36, tumba: 0.5, tamb: 0.56 },
    BARE: true, PUMP: 0.2, ECHO: 3,
  };
};
