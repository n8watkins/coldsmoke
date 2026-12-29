// Cold Front: Nobody on the Lift. A drummer who cannot sit still, chords as deep as the valley, and somebody whistling to themselves on an empty
// chair. Everything that is slow here is written in groups of six, six and four sixteenths, so that it floats over the drums. C sharp minor, 164.
import front from './band-front.js';

export default (words) => {
  const { note, chord, tune, kit, bass, list, NEED, NEVER, NODRUMS, strum, pick } = words, band = front(words);
  // Low and close together, the way a deep chord wants to be, with F# on top wherever it can stay: right below the tune, and out of its way. None of
  // them has the ninth, because that is what the tune sings. The finger in brackets belongs to the chord that is struck; the pads leave it out.
  const wide = (root, keys, five) => ({ ...chord(root, keys.replace(/\(\S+\) ?/, ''), five), all: chord(root, keys.replace(/[()]/g, '')).pad });
  const CHORDS = {
    Cs: wide('C#2', 'E3 (G#3) B3 F#4 G#4'),       // C#m11
    A:  wide('A1',  'E3 G#3 (B3) C#4 F#4'),       // Amaj9 with a sixth
    Fs: wide('F#1', 'E3 A3 (B3) C#4 F#4'),        // F#m11: one finger moves
    Eg: wide('G#1', 'E3 G#3 B3 (C#4) F#4', 'B1'), // E6/9 on its third: and back again
    B:  wide('B1',  'D#3 (F#3) B3 C#4 F#4'),      // B with a ninth, open at the end
    Gs: wide('G#1', 'D#3 (F#3) B3 D#4 F#4'),      // G#m7
    // Somebody opened the door: the flat second, and the one real dominant.
    D:  wide('D2',  'F#3 A3 (B3) E4 G#4'),        // D6/9 with a sharp eleventh
    G7: wide('G#1', 'F#3 (A3) C4 D#4 G#4'),       // G#7 with a flat ninth
    // Higher up, where one can see a long way.
    Ah: wide('A1',  'G#3 (B3) C#4 E4 B4'),
    Bh: wide('B1',  'G#3 (B3) C#4 D#4 F#4'),
    Dq: wide('D#2', 'F#3 A3 C#4 (F#4) A4', 'A1'), // a rung between C# and E
    E:  wide('E2',  'G#3 B3 (C#4) F#4 B4'),       // home when the day is over
    Am: wide('A1',  'E3 A3 C4 (E4) F#4'),         // a borrowed sigh
    b6: wide('C2',  'E3 G3 (B3) D4 G4'),          // the finish: two steps up from outside the key
    b7: wide('D2',  'F#3 A3 (B3) E4 A4'),
  };

  // The tune. Up by a fourth and two steps, down by three, twice; the second time it climbs in thirds to the top of the pylon.
  const LIFT = tune(`
    G#4:6 C#5:6 D#5:4 | E5:10 D#5:2 B4:4  | C#5:6 B4:6 A4:4  | G#4:12 r:4 |
    A4:6 C#5:6 E5:4   | G#5:10 F#5:2 E5:4 | F#5:6 E5:6 D#5:4 | B4:12 r:4  `);
  // What goes on underneath it, one note a bar.
  const UNDER = tune('E4:16 | B3:16 | C#4:16 | B3:16 | A3:16 | C#4:16 | B3:16 | D#4:16');
  // Above the trees the sun is out, the key is E and nobody is lonely any more. It skips, three, three and two; then the whole valley slides one step
  // down, to a chord that has no business here and is the best thing about the place, and it says the same again from there.
  const RIDGE = tune(`
    B5:3 G#5:3 F#5:2 G#5:8 | E5:3 F#5:3 G#5:2 F#5:4 r:4 | A5:3 F#5:3 E5:2 F#5:8   | D5:3 E5:3 F#5:2 E5:4 r:4 |
    C#5:3 E5:3 G#5:2 B5:8  | C#6:3 B5:3 G#5:2 E5:4 r:4  | F#5:6 G#5:2 F#5:4 D#5:4 | B5:12 r:4 `);
  // Icicles: two drops and a long look down. The D in the third bar is the cold draught: it belongs to the chord and to nothing else. The second time
  // the drops fall from the top.
  const ICE = tune(`
    C#4:3 G#4:3 E4:10     | D#4:3 G#4:3 B3:10     | D4:3 A4:3 F#4:4 E4:6 | D4:12 r:4            |
    C#4:3 G#4:3 E4:6 F#4:4 | G#4:3 E4:3 D#4:4 B3:6 | A4:3 F#4:3 D4:4 E4:6 | D#4:6 C4:6 G#3:4 `);
  // Is anybody there? Two notes down, hands around the mouth, and the other wall says the same half a bar later. Once somebody seems to answer who
  // is not the echo, but it was only the echo.
  const CALL = tune(`
    C#6:3 A5:5 r:8 | B5:3 G#5:5 r:8 | A5:2 B5:2 C#6:4 A5:4 r:4  | G#5:6 r:10             |
    C#6:3 G#5:5 r:8 | B5:3 F#5:5 r:8 | C#6:2 B5:2 G#5:4 E5:4 r:4 | F#5:4 D#5:4 B4:4 r:4 `);
  const REPLY = tune(`
    r:8 C#5:3 A4:5  | r:8 B4:3 G#4:5 | r:16 | r:6 D#4:2 F#4:2 G#4:6 |
    r:8 C#5:3 G#4:5 | r:8 B4:3 F#4:5 | r:16 | r:12 B3:4 `);
  // From stone to stone, and one of them is an octave away.
  const HOPS = tune(`
    G#4:3 E5:3 C#5:2 D#5:3 B4:3 r:2 | G#4:3 F#5:3 E5:2 D#5:3 B4:3 r:2 | A4:3 G#5:3 E5:2 C#5:3 B4:3 r:2 | F#5:3 D#5:3 B4:2 G#4:6 r:2 |
    A4:3 G#5:3 E5:2 F#5:3 C#5:3 r:2 | B4:3 F#5:3 D#5:4 r:6            | A4:3 A5:3 F#5:2 E5:3 C#5:3 r:2 | D#5:3 C5:3 G#4:2 G#5:6 r:2 `);
  // The woodpecker. It knocks three times before it says anything, and in the seventh bar nobody opens.
  const PECKER = tune(`
    C#5:1 C#5:1 C#5:2 E5:4 D#5:2 B4:6  | B4:1 B4:1 B4:2 D#5:4 C#5:2 F#4:6    | A4:1 A4:1 A4:2 C#5:4 B4:2 G#4:6    | G#4:4 B4:4 D#5:6 r:2  |
    E5:1 E5:1 E5:2 G#5:4 F#5:2 E5:6    | D#5:1 D#5:1 D#5:2 F#5:4 D#5:2 B4:6  | C#5:1 C#5:1 C#5:2 r:4 C#5:1 C#5:1 C#5:2 r:4 | B4:4 F#4:4 G#4:6 r:2  `);
  // Water under snow: a wave of four and a place to stand, the same one step lower, lower again, and then it runs uphill.
  const BROOK = tune(`
    C#4:4 E4:4 C#4:4 B3:4 | G#3:12 r:4 | B3:4 D#4:4 B3:4 G#3:4  | F#3:12 r:4 |
    A3:4 C#4:4 B3:4 A3:4  | E4:12 r:4  | D#4:4 C#4:4 B3:4 F#3:4 | G#3:12 r:4 `);
  // Out in the open there is only a call, and a long time until the next.
  const FAR = tune(`
    r:8 G#4:4 C#5:4 | D#5:16 | r:8 B4:4 D#5:4 | F#5:16 | r:8 E5:4 C#5:4 | G#5:16 | r:8 E5:4 C#5:4 | B4:16 `);
  // The first bar of the tune, always from one rung higher, up to the only note that cannot stay where it is.
  const PYLONS = tune(`
    A4:6 C#5:6 A4:4  | B4:6 D#5:6 B4:4  | C#5:6 E5:6 C#5:4 | D#5:6 F#5:6 D#5:4 |
    E5:6 G#5:6 E5:4  | F#5:6 A5:6 F#5:4 | G#5:6 B5:6 G#5:4 | C6:12 r:4         `);
  // The whistle moves up to make room, and the others sing the tune. Where the tune stands still, this moves; and at the end it is on top of everything.
  const OVER = tune(`
    G#5:16           | B5:12 F#5:4 | E5:12 F#5:4 | G#5:8 C#6:8       |
    F#5:12 A5:4      | C#6:16      | B5:12 G#5:4 | F#5:4 B5:4 D#6:8 `);
  // The same tune in the warm: it is in E now, and it gets home.
  const HUT = tune(`
    B4:6 E5:6 F#5:4  | G#5:10 F#5:2 D#5:4 | E5:6 C#5:6 B4:4  | C#5:12 r:4 | E5:6 D#5:6 B4:4  | G#4:12 r:4      | F#4:6 B4:6 C#5:4 | D#5:12 r:4 |
    B4:6 E5:6 F#5:4  | G#5:10 F#5:2 B5:4  | A5:6 G#5:6 E5:4  | C#5:12 r:4 | C#5:6 E5:6 G#5:4 | F#5:6 E5:6 C5:4 | B4:16            | r:16       `);

  // The finish. Its first two bars, from somewhere else altogether.
  const TOP = tune('D5:6 G5:6 A5:4 | B5:10 A5:2 F#5:4');

  const GROOVES = {
    // The second bar trips over itself: snare, kick, snare and kick, three sixteenths apart, and just makes it back to the one.
    step: kit({
      kick: '9.6.......8..... | 9......8.....7..', snare: '....9.......9... | ....9.....9.....', crk: '....9.......9..4 | ....9.....9....5', tap: '.......5.4.6...3 | .3.....2.5..3.2.',
      shuf: '8.5.7.5.8.5.7.56 | 8.5.7.5.8.5.7.5.', open: '..............6. | ............6...', ride: '8...6...8...6... | 8...6...8...6...',
    }),
    // Steep: hardly a place without a stick on it.
    steep: kit({
      kick: '9..8......9..... | 9..8..9.......8.', snare: '....9..5....9... | ....9.....7.9...', crk: '....9..7....9..5 | ....9..3..8.9..6', tap: '.4...4..5.4..5.. | .4...4..5..4.4..',
      shuf: '7.7.7.7.7.7.7.7. | 7.7.7.7.7.7.7.7.', rim: '......6.......6. | ......6.......6.', open: '..6............. | ..6.....6.......', ride: '8.5.8.5.8.5.8.5. | 8.5.8.5.8.5.8.5.',
    }),
    // On tiptoe between the trunks: no snare, only sticks and rims.
    weave: kit({
      kick: '8.....6...7..... | 8.....6......7..', rim: '....8..5....8... | ....8.....8..4..', tap: '..3....4.3.4...5 | ..3.4..4....3.4.',
      shuf: '6.4.6.4.6.4.6.45 | 6.4.6.4.6.4.6.4.', ride: '7...5...7...5... | 7...5...7...5...',
    }),
    // It leans from one side to the other, and the open hat catches it.
    bounce: kit({
      kick: '9.....7...9..... | 9.....7...9...6.', snare: '....9.......9... | ....9.......9...', crk: '....9.......9..5 | ....9..4....9.66', tap: '.......4.4...... | .3.....3.4......',
      shuf: '6.3.7.3.6.3.7.3. | 6.3.7.3.6.3.7.3.', open: '..7.......7..... | ..7.......7.....', ride: '..7...7...7...7. | ..7...7...7...7.',
    }),
    // Nothing falls where the foot expects it.
    dodge: kit({
      kick: '9.....8.....8... | ..9.....9.....7.', snare: '...9.....9...... | ....9......9....', crk: '...9.....9....6. | ....9......9..5.', tap: '.4...4.4...4.... | 3.....5...4..4..',
      shuf: '7.56.57.56.57.5. | 7.56.57.56.57.5.', rim: '......6......... | ......6.........', ride: '7..5..7..5..7... | 7..5..7..5..7...',
    }),
    // Half the snares, all of the sky. The sticks go on, far away.
    half: kit({
      kick: '9.........6..... | 9.....7.........', snare: '........8....... | ........8.......', crk: '........9....... | ........9......4', tap: '...3.3.....4.3.. | ...3.3.....4..3.',
      shuf: '6.4.5.4.6.4.5.4. | 6.4.5.4.6.4.5.4.', ride: '7.......5....... | 7.......5.......',
    }),
    rest: kit({ kick: '7.........4..... | 7.........4..4..', rim: '....6.......6... | ....6.......6...', shuf: '4.3.4.3.4.3.4.3. | 4.3.4.3.4.3.4.35' }),
  };
  const quiet = { ride: '................', open: '................' };
  const FILLS = [
    kit({ ...quiet, kick: '9.....9.........', snare: '....9...9.9.....', crk: '....9...9.9..8.8', tap: '.4.........4....', shuf: '8.5.7.5.........', rev: '................' }),
    kit({ ...quiet, kick: '9..9..9.........', snare: '....9...........', crk: '....9..7........', tap: '.4...4..........', shuf: '8.5.7.5.8.......', rev: '........9.......' }),  // the bar is sucked up
    kit({ ...quiet, kick: '9.......9.......', snare: '....9.......9...', crk: '....9.5678..9.99', tap: '................', shuf: '8.5.7...8.5.7...', rev: '................' }),
    kit({ ...quiet, kick: '9.9...9.9...9...', snare: '...9.....9.....9', crk: '...9.....9..5..9', tap: '.....4.....4....', shuf: '8.5.7.5.8.5.7.5.', rev: '................' }),
  ];
  const NUDGE = kit({ kick: '9.6.......8..... ', crk: '....9.......9.77', tap: '.......5.4.6....', open: '................' });

  const BASS = {
    deep:  bass('R:10 R:6', 'R:7 5:6 n:3'),            // with the kick, wherever it goes
    long:  bass('R:16', 'R:10 5:3 n:3'),
    drive: bass('R:3 R:7 R:4 5:2', 'R:3 R:3 R:8 n:2'),
    walk:  bass('R:6 5:4 R:6', 'R:6 R:4 5:3 n:3'),
    hop:   bass('R:6 5:4 R:6', 'R:6 8:4 5:4 n:2'),
    dart:  bass('R:3 r:3 R:3 r:3 5:4', 'r:2 R:4 r:2 R:5 n:3'),
    half:  bass('R:10 r:2 5:4', 'R:6 R:7 n:3'),
    hold:  bass('R:16', 'R:16'),
  };

  const PARTS = {
    deep:  { on: 'deep', chord: true, vel: 0.85, tail: 0.2, release: 0.08, bars: strum('9-----------6--- | ......7---------') },
    stay:  { on: 'deep', chord: true, vel: 0.75, tail: 0.15, release: 0.1, bars: strum('9---------------') },
    stabs: { on: 'deep', chord: true, vel: 0.85, release: 0.07, bars: strum('9--...6--...7--. | ..8---..8--...6-') },
    swing: { on: 'deep', chord: true, vel: 0.72, release: 0.1, sway: 0.55, bars: strum('9--...7---...... | 9--...7---......') },
    steps: { on: 'deep', chord: true, vel: 0.85, release: 0.1, bars: strum('8-----7-----6---') },
    drops: { on: 'deep', chord: true, vel: 0.8, release: 0.06, bars: strum('9-....7-....5-.. | ....8-....6-....') },
    rain:  { on: 'felt', from: note('E4'), vel: 0.36, tail: 0.14, release: 0.06, need: 0.1, sway: 0.5, bars: pick('0.2.4.3.1.3.2.1. | 0.2.4.5.4.3.2.1.') },
    water: { on: 'felt', from: note('E4'), vel: 0.38, tail: 0.14, release: 0.06, sway: 0.6, bars: pick('0.213.2.4.324.3. | 1.324.3.5.434.2.') },
    // Crystals in the air, one here and one there. The common ones would come out far too high over these chords.
    glint: { on: 'felt', from: note('G#5'), vel: 0.17, tail: 0.3, release: 0.1, sway: 0.9, loose: 0.03, bars: pick('......3......... | ...........2..1. | ...0............ | ........3....2.. | .....1.......... | ..........0..... | ..2......3...... | .............1..') },
    knock: { on: 'wood', from: note('G#3'), vel: 0.4, need: 0.1, sway: 0.5, bars: pick('..1..2....1..3.. | ..1..2...3.2..1.') },
  };

  const still = { ...NODRUMS, crk: NEVER, tap: NEVER, shuf: NEVER, rev: NEVER, reese: NEVER }, far = { kick: NEVER, snare: NEVER, crk: 0, tap: 0, shuf: 0, rev: NEVER, open: NEVER, ride: NEVER, reese: NEVER };
  const air = (score, o) => ({ score, on: 'whistle', vel: 0.9, ...o }), felt = (score, o) => ({ score, on: 'felt', vel: 0.8, ...o }), cello = (score, o) => ({ score, on: 'cello', vel: 0.8, ...o });
  const wood = (score, o) => ({ score, on: 'wood', vel: 0.9, ...o }), below = cello(UNDER, { vel: 0.5, need: 'more' });
  const SECTIONS = {
    title: {
      chords: list('Cs Cs A A Fs Fs Eg B E E D D Ah Ah Bh Bh'), parts: list('stay glint'), need: { ...still, choir: NEVER }, pad: 1.4,
      takes: [[felt(LIFT, { vel: 0.95 }), air(RIDGE, { vel: 0.6, at: 128 })], [air(LIFT, { vel: 0.65 }), felt(RIDGE, { vel: 0.95, at: 128, down: 12 })]], then: 'title',
    },
    // Somebody is whistling before the drums are over the ridge.
    intro: {
      chords: list('Cs Cs A A Fs Fs'), groove: 'step', bass: 'hold', low: 0.3, parts: list('stay'), need: far, takes: [[air(LIFT, { vel: 0.65, to: 64 })]],
      lanes: { drum: [280, 380, 560, 850, 1300, 2100, 3300], pad: [500, 700, 950, 1300, 1700, 2300, 3000], riff: [18000, 18000, 18000, 18000, 18000, 18000, 18000] }, then: 'build',
    },
    dropin: {
      chords: list('Cs A Fs B'), groove: 'step', bass: 'hold', low: 0.35, parts: list('stay'), need: far, takes: [[air(tune('G#4:6 C#5:6 D#5:4 | E5:12 r:4'), { vel: 0.65 })]],
      lanes: { drum: [420, 700, 1200, 2000, 3300], pad: [700, 1100, 1700, 2400, 3200] }, then: 'build',
    },
    build: {
      chords: list('Fs Gs A B'), groove: 'step', bass: 'long', low: 0.5, parts: list('steps'), need: { kick: 0, snare: NEVER, crk: NEVER, tap: 0, shuf: 0, open: NEVER, ride: NEVER, reese: 0 }, takes: [[]],
      lanes: { drum: [3300, 5000, 8000, 13000, 18000], pad: [2200, 2700, 3300, 4200, 5500] }, riser: 4, gap: true, then: null,
    },
    fall: {
      chords: list('Cs Cs A A Fs Fs Eg B'), groove: 'step', bass: 'deep', parts: list('deep'), drop: true,
      takes: [[air(LIFT)], [air(LIFT), felt(LIFT, { down: 12, vel: 0.6, need: 'dub' }), below], [felt(LIFT, { to: 64 }), air(LIFT, { from: 64 }), below]],
    },
    sunrise: {
      chords: list('E E D D Ah Ah Bh Bh'), groove: 'step', bass: 'long', parts: list('rain stay'), drop: true, need: { ride: 0.55 },
      takes: [[air(RIDGE)], [air(RIDGE), cello(RIDGE, { down: 12, vel: 0.55, need: 'dub' })], [cello(RIDGE, { down: 12, to: 64 }), air(RIDGE, { from: 64 })]],
    },
    couloir: {
      chords: list('Cs Cs D D Cs Cs D G7'), groove: 'steep', bass: 'drive', parts: list('drops'), drop: true, dark: true, need: { reese: 0.1 },
      takes: [[cello(ICE)], [cello(ICE), felt(ICE, { vel: 0.6 })], [felt(ICE, { up: 12, to: 64, vel: 0.6 }), cello(ICE, { from: 64 }), felt(ICE, { from: 64, vel: 0.6 })]],
    },
    gully: {
      chords: list('Fs Gs Fs Gs A B A B'), groove: 'bounce', bass: 'hop', parts: list('swing'), drop: true, sway: 0.6, grow: 0.25, riser: 2,
      takes: [[air(CALL, { sway: 0.6, vel: 1.2 }), felt(REPLY, { sway: 0.6, vel: 0.8 })], [air(CALL, { sway: 0.6, vel: 1.2 }), cello(REPLY)]],
    },
    boulders: {
      chords: list('Cs Eg A B Fs Gs D G7'), groove: 'dodge', bass: 'dart', parts: list('stabs'), drop: true, dark: true, need: { reese: 0.6 },
      takes: [[felt(HOPS, { vel: 0.95 })], [felt(HOPS, { vel: 0.95 }), wood(HOPS, { vel: 0.6 })], [wood(HOPS, { to: 64 }), felt(HOPS, { from: 64, vel: 0.95 })]],
    },
    glades: {
      chords: list('Cs B A Gs Cs B Fs Gs'), groove: 'weave', bass: 'walk', parts: list('stay knock'), drop: true,
      takes: [[wood(PECKER)], [wood(PECKER), felt(PECKER, { down: 12, vel: 0.5, from: 64 })], [air(PECKER, { from: 64, vel: 0.7 }), wood(PECKER, { to: 64 })]],
    },
    creek: { chords: list('A A Eg Eg Fs Fs B B'), groove: 'weave', bass: 'long', parts: list('water'), drop: true, takes: [[cello(BROOK, { vel: 0.95 })], [cello(BROOK, { vel: 0.95 }), air(BROOK, { up: 24, from: 64, vel: 0.35 })]] },
    open: { chords: list('Cs Cs Eg Eg A A Fs B'), groove: 'half', bass: 'half', parts: list('stay glint'), pad: 1.2, takes: [[air(FAR, { vel: 0.85 })], [felt(FAR), air(FAR, { from: 64, vel: 0.7 })]] },
    climb: { chords: list('Fs Gs A B Cs Dq E G7'), groove: 'steep', bass: 'long', parts: list('steps'), need: { reese: 0.2 }, riser: 8, takes: [[air(PYLONS), felt(PYLONS, { down: 12 })]] },
    glory: {
      chords: list('Cs Cs A A Fs Fs Eg B'), groove: 'step', bass: 'deep', parts: list('deep rain'), drop: true, need: { ride: 0.35, choir: 0.4, reese: 0.25, open: 0.3, more: 0 },
      takes: [[cello(LIFT, { down: 12, vel: 1 }), felt(LIFT, { vel: 0.9 }), air(OVER, { vel: 0.7 })], [air(LIFT), felt(LIFT, { down: 12 }), cello(UNDER, { vel: 0.6 })]],
    },
    snowed: { chords: list('Fs Fs Eg B'), bass: 'hold', low: 0.35, parts: list('stay glint'), need: still, lanes: { pad: [600, 700, 900, 1200, 1500] }, takes: [[air(LIFT, { vel: 0.45, at: -64 })]], then: 'snowed' },
    dig: {
      chords: list('Fs Gs A B'), groove: 'step', bass: 'long', low: 0.6, parts: list('steps'), need: { kick: 0, snare: 0, crk: 0, shuf: 0, tap: NEVER, open: NEVER, ride: NEVER, rev: NEVER, reese: NEVER }, takes: [[]],
      lanes: { drum: [500, 1000, 2200, 5000, 14000], pad: [1200, 1700, 2400, 3400, 4500] }, riser: 2, gap: true, then: null,
    },
    summit: { chords: list('b6 b7'), bass: 'hold', parts: list('stay'), need: { ...still, choir: 0 }, takes: [[air(TOP, { vel: 0.8 }), felt(TOP, { down: 12, vel: 0.8 })]], then: 'results' },
    results: {
      chords: list('E E A A Cs Cs B B E E Fs Fs A Am E E'), groove: 'rest', bass: 'long', low: 0.7, parts: list('stay'), need: { ...still, shuf: 0, kick: 0, rim: 0, choir: NEVER }, pad: 1.2,
      takes: [[felt(HUT, { vel: 0.9 })], [air(HUT, { vel: 0.6 })]], then: 'results',
    },
  };
  const PLAYLIST = {
    'Bunny slope': list('fall sunrise fall open'), 'Summit bowl': list('fall sunrise fall open'), 'The gully': list('gully sunrise gully open'), 'Boulder field': list('boulders fall boulders open'),
    Couloir: list('couloir open couloir fall'), 'The throat': list('boulders couloir boulders'), Glades: list('glades open fall glades sunrise'), 'The creek': list('creek open creek glades'),
    Deadfall: list('glades fall glades'), 'Big timber': list('glades open sunrise glades fall'), 'Dark timber': list('glades couloir creek glades'), 'Left and right': list('boulders glades boulders open'),
    Zigzag: list('boulders couloir boulders fall'), 'The roots': list('gully creek gully'), 'Root canal': list('gully fall gully'), Windfall: list('glades fall glades'), 'Close timber': list('boulders fall glades boulders'),
    'Breathing space': list('open sunrise open'), 'The split': list('boulders fall boulders'), 'The squeeze': list('boulders couloir boulders'), Matchsticks: list('couloir boulders couloir boulders'),
    'Terrain park': list('fall sunrise open couloir'), 'Jib yard': list('boulders fall sunrise open'), 'The pipe': list('gully open gully'), 'The deck': list('sunrise fall'), Superpipe: list('gully couloir gully fall'),
    'The bowl': list('open boulders sunrise'), 'Rail garden': list('sunrise boulders open'), 'Jump line': list('fall couloir gully sunrise'), 'The monster': list('climb glory'), 'Kicker line': list('couloir sunrise fall'),
    'The big one': list('climb glory'), 'The gap': list('climb glory'), 'Home run': list('glory'), 'The cloud': list('open sunrise'), other: list('fall sunrise glades open gully couloir'),
  };

  return {
    ...band, BPM: 164, LAZY: 0.12, SHIFT: 2, HOME: 'Cs', CHORDS, SECTIONS, PLAYLIST, GROOVES, FILLS, NUDGE, BASS, COMPS: {}, PARTS,
    RECIPES: band.some(list('crk tap shuf rev whistle felt cello wood deep')), ECHO: 6, PUMP: 0.8, GAIN: -1,
    // The clean snare of the old song only lends the broken one its weight. Any louder, and it is the old song.
    FADER: { kick: -8, snare: -16, rim: -13, open: -15, ride: -16, sub: -11.5, reese: -11, pad: -13, voice: -14, arp: -18 },
    NEED: { ...NEED, hat: NEVER, brk: NEVER, arp: NEVER, comp: NEVER, kick: 0.1, snare: 0.12, crk: 0.12, shuf: 0.08, tap: 0.2, rev: 0.2, rim: 0.15, open: 0.5, ride: 0.72, reese: 0.7, choir: 0.92, more: 0.7 },
  };
};
