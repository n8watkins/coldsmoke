// Cold Front: The Bear Is Awake. The bass is the tune: it rolls over in threes against a hard two-step, stops, and something answers. Above it an
// alphorn that knows five notes. Few notes, and every one of them means it. F minor with the flat second (B flat minor's key), 180.
import front from './band-front.js';

export default (words) => {
  const { chord, tune, kit, bass, list, NEED, NEVER, NODRUMS } = words, band = front(words);
  const CHORDS = {
    F:  chord('F1',  'G#3 C4 F4 G#4'),
    Df: chord('F1',  'G#3 C#4 F4 G#4', 'G#1'), // one finger moves and the floor stays where it is
    Gb: chord('F#1', 'A#3 C#4 F#4 A#4'),
    Eb: chord('D#2', 'A#3 C#4 F#4 A#4'),
    C7: chord('C2',  'G3 A#3 E4 G4'),          // the only chord that wants to go somewhere
    // Above the trees it is suddenly F major, over a floor that does not move, as it is when an alphorn plays: the one, the two on top of it, the four.
    Fj: chord('F1',  'A3 C4 F4 G4'),
    Gf: chord('F1',  'G3 B3 D4 A4', 'D2'),
    Bf: chord('F1',  'G3 A#3 D4 A4', 'A#1'),
    // And the same for the big ones, where the floor walks along.
    Gj: chord('G1',  'F3 B3 D4 A4'),
    Bj: chord('A#1', 'G3 A#3 D4 A4'),
    // The rest is seen from D flat, with the same seven notes as the shade.
    Gn: chord('F#1', 'A#3 C#4 F4 G#4'),
    Ab: chord('G#1', 'G#3 C4 D#4 A#4'),
    Bb: chord('A#1', 'G#3 C#4 F4 A#4'),
    Db: chord('C#2', 'G#3 D#4 F4 G#4'),
    b6: chord('A1',  'G#3 C#4 E4 B4'),         // the finish, two steps up from outside
    b7: chord('B1',  'F#3 B3 C#4 F#4'),
  };

  // What the bear does, written two octaves too high. It turns over five times, and the sixth time it meant to.
  const RIFF = tune(`
    F3:3 F3:3 F#3:3 F3:3 D#3:2 F3:2    | F3:3 F3:3 r:10   | F#3:3 F#3:3 G#3:3 F#3:3 F3:2 F#3:2 | F#3:3 F#3:3 r:10 |
    F3:3 F3:3 F#3:3 F3:3 D#3:2 F3:2    | F3:3 F3:3 r:10   | D#4:3 D#4:3 C#4:3 D#4:3 A#3:2 C#4:2 | C4:3 C4:3 r:2 C4:2 A#3:2 G3:2 E3:2 `);
  const ANSWER = tune(`
    r:16 | r:8 G#3:5 r:3 | r:16 | r:8 A#3:3 r:1 C#4:4 | r:16 | r:8 C#4:5 r:3 | r:16 | r:16 `);
  // Straight down: it runs, and it only touches the ground between the kicks.
  const RUN = tune(`
    r:2 F3:2 r:2 F3:2 r:2 F3:2 r:2 F3:2     | r:2 F3:2 r:2 F3:2 r:2 F#3:2 r:2 D#3:2   | r:2 F#3:2 r:2 F#3:2 r:2 F#3:2 r:2 F#3:2 | r:2 F3:2 r:2 F3:2 r:2 G#3:2 F#3:2 D#3:2 |
    r:2 F3:2 r:2 F3:2 r:2 F3:2 r:2 F3:2     | r:2 F3:2 r:2 F3:2 r:2 F#3:2 r:2 D#3:2   | r:2 D#3:2 r:2 D#3:2 r:2 D#3:2 r:2 F3:2  | C4:2 r:2 C4:2 r:2 A#3:2 G3:2 E3:4       `);
  // From one wall to the other.
  const SWAY = tune(`
    F#3:3 F#3:3 r:2 F#3:3 F3:3 r:2 | G#3:3 G#3:3 r:2 G#3:3 F#3:3 r:2 | F#3:3 F#3:3 r:2 F#3:3 F3:3 r:2 | G#3:3 G#3:3 r:2 C4:2 C4:2 A#3:2 G#3:2  |
    A#3:3 A#3:3 r:2 A#3:3 G#3:3 r:2 | G#3:3 G#3:3 r:2 G#3:3 F#3:3 r:2 | F#3:3 F#3:3 r:2 F#3:3 F3:3 r:2 | C4:3 C4:3 r:4 A#3:2 G3:2 E3:2 `);
  // Between the boulders it has to stop all the time.
  const STONES = tune(`
    F3:2 r:1 F3:2 r:4 F3:3 F#3:3 r:1 | F#3:2 r:1 F#3:2 r:11 | F3:2 r:1 F3:2 r:4 F3:3 D#3:4       | D#4:2 r:1 D#4:2 r:11 |
    F3:2 r:1 F3:2 r:4 F3:3 F#3:3 r:1 | F#3:2 r:1 F#3:2 r:11 | G#3:2 r:1 G#3:2 r:4 G#3:3 A#3:4    | C4:2 r:1 C4:2 r:1 A#3:2 r:1 G3:2 r:1 E3:4 `);
  const ECHOES = tune(`
    r:16 | r:6 A#3:3 r:1 F#3:6 | r:16 | r:6 C#4:3 r:1 A#3:6 | r:16 | r:6 C#4:3 r:1 A#3:6 | r:16 | r:16 `);
  // Higher with every bar, on the way up to the big one.
  const RISE = tune(`
    F3:3 F3:3 F3:3 F3:3 F3:2 F3:2 | F#3:3 F#3:3 F#3:3 F#3:3 F#3:2 F#3:2 | G#3:3 G#3:3 G#3:3 G#3:3 G#3:2 G#3:2 | A#3:3 A#3:3 C4:3 A#3:3 G#3:2 A#3:2 |
    C#4:3 C#4:3 D#4:3 C#4:3 C4:2 C#4:2   | D#4:3 D#4:3 F4:3 D#4:3 C#4:2 D#4:2   | C4:3 C4:3 C#4:3 C4:3 A#3:2 C4:2 | E4:2 E4:2 E4:2 E4:2 G4:2 G4:2 r:4 `);
  // The same turning over, in the sun, and rather pleased with itself.
  const PROUD = tune(`
    F3:3 F3:3 G3:3 F3:3 C3:2 F3:2      | F3:3 F3:3 r:2 F3:3 C4:3 F3:2    | G3:3 G3:3 A3:3 G3:3 D3:2 G3:2  | G3:3 G3:3 r:2 G3:3 D4:3 G3:2 |
    A#3:3 A#3:3 C4:3 A#3:3 F3:2 A#3:2  | A#3:3 A#3:3 r:2 A#3:3 F4:3 A#3:2 | F3:3 F3:3 G3:3 F3:3 A3:2 C4:2  | C4:3 C4:3 r:2 C4:2 A#3:2 G3:2 E3:2 `);
  // And asleep again.
  const SNORE = tune('F3:6 r:10 | r:16 | F3:6 r:10 | r:16 | F#3:6 r:10 | r:16 | F#3:6 r:10 | r:16'), DOZE = tune('F3:6 r:10 | r:16 | F3:6 r:10 | r:16 | F#3:6 r:10 | r:16 | F3:6 r:10 | r:16');

  // The alphorn. A fifth up, and then down to the same note from above: heavy, on the beat, like somebody wading. And once more from one step higher.
  const STEPS = tune(`
    F4:6 r:2 C5:6 r:2 | D#5:4 C#5:4 C5:6 r:2 | F#4:6 r:2 C#5:6 r:2     | F5:4 D#5:4 C#5:6 r:2 |
    F4:6 r:2 C5:6 r:2 | D#5:4 C#5:4 F5:6 r:2 | D#5:4 C#5:4 A#4:4 F#4:4 | C5:12 r:4 `);
  // The alphorn takes over how the bear turns, three, three, three, three, two and two, and calls it up into the sun with nothing but the notes that
  // such a pipe has: one, five, one, three, and the fourth that is always a little too high.
  const SUN = tune(`
    F4:3 C5:3 F5:3 A5:3 G5:2 F5:2 | C5:12 r:4          | G4:3 D5:3 G5:3 B5:3 A5:2 G5:2 | D5:12 r:4 |
    F5:3 D5:3 F5:3 A5:3 G5:2 F5:2 | D5:6 F5:6 G5:4     | A5:6 G5:2 F5:4 C5:4           | G5:12 r:4 `);
  const HOWLS = tune('C5:14 r:2 | r:16 | C#5:14 r:2 | r:16 | C5:14 r:2 | r:16 | A#4:14 r:2 | r:16');
  const GRUNTS = tune('r:16 | r:4 F4:4 D#4:4 F4:4 | r:16 | r:4 F4:4 G#4:4 F4:4 | r:16 | r:4 F4:4 D#4:4 F4:4 | r:16 | r:4 G4:4 E4:4 C5:4');
  // A pendulum: further to the left and further to the right with every swing.
  const SWING = tune(`
    A#4:6 C#5:10 | G#4:6 D#5:10 | F#4:6 F#5:10 | D#5:4 C5:4 G#4:8 |
    A#4:6 C#5:10 | G#4:6 D#5:10 | F#4:6 A#5:10 | G5:4 E5:4 C5:8   `);
  const HOPS = tune(`
    C5:3 r:3 F5:3 r:3 C5:2 r:2 | C#5:3 r:3 A#4:6 r:4 | C5:3 r:3 G#5:3 r:3 F5:2 r:2  | F#5:3 r:3 D#5:6 r:4 |
    C5:3 r:3 F5:3 r:3 C5:2 r:2 | C#5:3 r:3 F#5:6 r:4 | G#5:3 r:3 D#5:3 r:3 C5:2 r:2 | E5:3 r:3 C5:6 r:4   `);
  // On tiptoe past something large that breathes.
  const TIPTOE = tune(`
    F4:2 G#4:2 C5:4 r:2 C5:2 C#5:2 C5:2    | G#4:6 r:2 F4:6 r:2  | F4:2 G#4:2 C5:4 r:2 D#5:2 C#5:2 C5:2 | C#5:6 r:2 G#4:6 r:2 |
    C#5:2 A#4:2 F#4:4 r:2 F#4:2 A#4:2 C#5:2 | D#5:6 r:2 A#4:6 r:2 | F4:2 G#4:2 C5:4 r:2 C5:2 A#4:2 G#4:2 | G4:6 r:2 E4:6 r:2   `);
  // Slow rings on the water, wider and wider.
  const WATER = tune(`
    C#4:8 F4:4 A#3:4  | C#4:12 r:4 | C#4:8 F#4:4 A#3:4 | F#3:12 r:4 |
    G#3:8 C#4:4 D#4:4 | F4:12 r:4  | D#4:8 C4:4 G#3:4  | G3:12 r:4  `);
  const FAR = tune('F4:12 r:4 | C5:12 r:4 | C#5:8 C5:8 | G#4:12 r:4 | F#4:12 r:4 | C#5:12 r:4 | D#5:8 C#5:8 | C5:12 r:4');
  const RUNGS = tune(`
    G#4:8 F4:4 G#4:4 | A#4:8 F#4:4 A#4:4 | C5:8 G#4:4 C5:4 | C#5:8 A#4:4 C#5:4 |
    F5:8 C#5:4 F5:4  | F#5:8 D#5:4 F#5:4 | G5:8 E5:4 G5:4  | A#5:12 r:4        `);
  // The finish. The call once more, from outside the key, and the last word is the highest.
  const TOP = tune('E4:3 B4:3 E5:3 G#5:3 F#5:2 E5:2 | F#5:6 B5:10');
  const LULLABY = tune(`
    F5:8 C#5:4 G#5:4 | D#5:12 r:4 | C#5:8 A#4:4 F5:4 | D#5:12 r:4 | C#5:8 A#4:4 F5:4  | C#5:12 r:4   | C5:8 G#4:4 D#5:4 | C5:12 r:4 |
    F5:8 C#5:4 G#5:4 | F5:12 r:4  | D#5:8 C#5:4 A#4:4 | C#5:12 r:4 | A#4:8 C#5:4 D#5:4 | C5:8 D#5:8  | C#5:16           | r:16      `);

  const GROOVES = {
    // The snare keeps the road, and the foot goes with the bear: in threes into the second snare, and after two steps it waits, as he does.
    step: kit({
      kick: '9.....7..8...... | 9..8......8.....', snare: '....9.......9... | ....9.......9...', whip: '....9.......9... | ....9.......9..4', ghost: '.......3..4..... | .......3.4....4.',
      hat: '8.4.6.4.8.4.6.4. | 8.4.6.4.8.4.6.46', clank: '..............6. | ......7.........', open: '..6............. | ..6.......5.....', ride: '7...7...7...7... | 7...7...7...7...',
    }),
    // Four feet on the floor.
    steep: kit({
      kick: '9...9...9...9... | 9...9...9...9.7.', snare: '....9.......9... | ....9.......9...', whip: '....9.......9... | ....9.......9.5.', ghost: '...4......4..... | ...4......4....4',
      hat: '6..56..56..56..5 | 6..56..56..56..5', clank: '......6.......5. | ...6......6.....', open: '..8...8...8...8. | ..8...8...8...8.', ride: '7...7...7...7... | 7...7...7...7...',
    }),
    // Three, three and two, and the snare falls where the others have a hole.
    bounce: kit({
      kick: '9..7....9..7.... | 9..7....9..7....', snare: '......9.......9. | ......9.......9.', whip: '......9.......9. | ......9....4..9.', ghost: '.4...........4.. | .4.......4...4..',
      hat: '7.47.47.7.47.47. | 7.47.47.7.47.47.', clank: '........6....... | ....6...........', open: '........7....... | ........7.......', ride: '8...6...8...6... | 8...6...8...6...',
    }),
    dodge: kit({
      kick: '9..9.....9.....7 | 9..9.....9......', snare: '......8.....9... | ......8.....9...', whip: '......7.....9... | ......7.....9..5', ghost: '..4.....4....... | ........4.4...4.',
      hat: '8..68..68..68..6 | 8..68..68..68.66', clank: '..............7. | .....7..........', open: '.............6.. | .............6..', ride: '8.......8....... | 8.......8.......',
    }),
    // No snare in the trees: sticks, and a spanner somebody dropped.
    weave: kit({
      kick: '9.....7.8....... | 9.....7.8....7..', rim: '....8.......8... | ....8.......8..4', tap: '..4..3....4..3.5 | ..4..3.4..4..3..', clank: '..........4..... | ..4.............',
      hat: '5.3.5.3.5.3.5.3. | 5.3.5.3.5.3.5.3.', ride: '6.......6....... | 6.......6.......',
    }),
    half: kit({
      kick: '9.....5......... | 9.........7..5..', snare: '........9....... | ........9.......', whip: '........9....... | ........9.....5.', ghost: '.....3.....4.... | ...3..3.......4.',
      hat: '5.3.4.3.5.3.4.3. | 5.3.4.3.5.3.4.3.', clank: '..............5. | ................', ride: '7...5...7...5... | 7...5...7...5...',
    }),
    rest: kit({ kick: '7............... | 7.........4.....', rim: '........5....... | ........5.......', hat: '4...3...4...3... | 4...3...4...3.3.' }),
  };
  const quiet = { ride: '................', open: '................' };
  const FILLS = [
    kit({ ...quiet, kick: '9...............', snare: '........9..9..9.', whip: '........9..9..9.', hat: '8...............', clank: '....7...........', ghost: '................' }), // it holds its breath
    kit({ ...quiet, kick: '9.....9.........', snare: '....9...........', whip: '....9...5.6.7.89', hat: '8.4.6.4.........', clank: '................' }),
    kit({ ...quiet, kick: '9.......9.......', snare: '....9.......9...', whip: '....9.......9.99', hat: '8.4.6.4.8.4.6.4.', clank: '......8..7..8...' }),
    kit({ ...quiet, kick: '9..9..9..9......', snare: '............9.9.', whip: '............9.9.', hat: '8..8..8..8......', clank: '................' }),
  ];
  const NUDGE = kit({ kick: '9.....8...8..... ', whip: '....9.......9.6.' });

  const BASS = {
    long: bass('R:16', 'R:10 5:3 n:3'),
    roll: bass('R:6 R:4 R:6', 'R:6 5:4 R:3 n:3'),
    half: bass('R:10 r:2 5:4', 'R:12 n:4'),
    hold: bass('R:16', 'R:16'),
  };

  const none = { whip: NEVER, clank: NEVER, tap: NEVER }, still = { ...NODRUMS, ...none, reese: NEVER }, far = { kick: 0, snare: NEVER, whip: NEVER, ghost: NEVER, hat: 0, clank: NEVER, open: NEVER, ride: NEVER };
  const bear = (score, o) => ({ score, on: 'growl', vel: 1.06, ...o }), eye = (score, o) => ({ score, on: 'snarl', vel: 1, ...o }), alp = (score, o) => ({ score, on: 'alp', vel: 0.9, ...o });
  const howl = (score, o) => ({ score, on: 'howl', vel: 0.8, ...o }), wood = (score, o) => ({ score, on: 'wood', vel: 1, ...o }), cello = (score, o) => ({ score, on: 'cello', vel: 0.9, ...o });
  const SECTIONS = {
    title: {
      chords: list('F F Df Df Gb Gb Eb C7 Fj Fj Gf Gf Bf Bf Fj C7'), need: still, pad: 2, takes: [[alp(FAR, { vel: 1 }), bear(SNORE, { vel: 0.72 }), alp(SUN, { vel: 0.85, at: 128 })], [howl(HOWLS, { vel: 0.9 }), bear(SNORE, { vel: 0.72 }), alp(SUN, { vel: 0.9, at: 128 })]],
      lanes: { riff: Array(17).fill(420), pad: [900, 1000, 1200, 1300, 1500, 1500, 1300, 1100, 1300, 1600, 1900, 2100, 2300, 2100, 1700, 1300, 900] }, then: 'title',
    },
    // The other side of the ridge: one hears it before one sees it.
    intro: {
      chords: list('F F Df Df Gb C7'), groove: 'step', need: far, takes: [[bear(RIFF, { vel: 0.9, to: 96 }), howl(HOWLS, { vel: 0.6, to: 64 })]],
      lanes: { drum: [280, 380, 560, 850, 1300, 2100, 3300], pad: [500, 700, 950, 1300, 1700, 2300, 3000], riff: [150, 180, 230, 300, 420, 600, 900] }, then: 'build',
    },
    dropin: {
      chords: list('F Df Gb C7'), groove: 'step', need: far, takes: [[bear(RIFF, { vel: 0.9, to: 64 }), alp(tune('F4:6 r:2 C5:6 r:2 | D#5:4 C#5:4 C5:6 r:2'), { vel: 0.6 })]],
      lanes: { drum: [420, 700, 1200, 2000, 3300], pad: [700, 1100, 1700, 2400, 3200], riff: [180, 260, 380, 560, 900] }, then: 'build',
    },
    build: {
      chords: list('F Gb Ab C7'), groove: 'step', need: { kick: 0, snare: NEVER, whip: NEVER, ghost: NEVER, clank: 0.5, hat: 0, open: NEVER, ride: NEVER }, takes: [[bear(RISE, { to: 48 }), bear(tune('C4:2 C4:2 C4:2 C4:2 r:8'), { at: 48 })]],
      lanes: { drum: [3300, 5000, 8000, 13000, 18000], pad: [2200, 2700, 3300, 4200, 5500], riff: [700, 1100, 1900, 4200, 12000] }, riser: 4, gap: true, then: null,
    },
    fall: {
      chords: list('F Df Gb Gb F Df Eb C7'), groove: 'step', drop: true,
      takes: [[bear(RIFF), eye(ANSWER, { to: 64 }), alp(STEPS, { from: 64 })], [bear(RIFF), alp(STEPS)], [bear(RIFF), eye(ANSWER), alp(STEPS, { down: 12, from: 96, vel: 0.8 })]],
    },
    sunrise: {
      chords: list('Fj Fj Gf Gf Bf Bf Fj C7'), groove: 'step', bass: 'roll', low: 0.88, drop: true, need: { reese: 0, ride: 0.5, choir: 0.6 },
      takes: [[alp(SUN)], [alp(SUN), howl(SUN, { vel: 0.35, need: 'more' })]],
    },
    couloir: {
      chords: list('F F Gb F F F Eb C7'), groove: 'steep', drop: true, dark: true,
      takes: [[bear(RUN), howl(HOWLS)], [bear(RUN), howl(HOWLS), alp(GRUNTS)], [bear(RUN), eye(ANSWER, { from: 16, to: 32, vel: 0.9 }), alp(GRUNTS, { from: 32 }), howl(HOWLS, { from: 64 })]],
    },
    gully: {
      chords: list('Gb Ab Gb Ab Bb Ab Gb C7'), groove: 'bounce', drop: true, sway: 0.5, grow: 0.25, riser: 2, takes: [[bear(SWAY, { vel: 0.88 }), alp(SWING, { sway: 0.55 })], [bear(SWAY, { vel: 0.88 }), alp(SWING, { sway: 0.55 }), howl(SWING, { sway: -0.55, vel: 0.4, from: 64 })]],
    },
    boulders: {
      chords: list('F Gb F Eb F Gb Ab C7'), groove: 'dodge', drop: true, dark: true, takes: [[bear(STONES), eye(ECHOES)], [bear(STONES), alp(HOPS, { vel: 0.85 })], [bear(STONES), eye(ECHOES, { to: 64 }), alp(HOPS, { from: 64 })]],
    },
    glades: {
      chords: list('F Df F Df Gb Eb F C7'), groove: 'weave', bass: 'half', low: 0.85, drop: true, takes: [[wood(TIPTOE)], [wood(TIPTOE), bear(DOZE, { vel: 0.5 })], [wood(TIPTOE, { to: 64 }), bear(DOZE, { vel: 0.5 }), cello(TIPTOE, { down: 12, from: 64 })]],
    },
    creek: { chords: list('Bb Bb Gb Gb Db Db Ab C7'), groove: 'weave', bass: 'long', drop: true, takes: [[cello(WATER)], [cello(WATER), wood(WATER, { up: 12, vel: 0.5, from: 64 })]] },
    open: { chords: list('F F Df Df Gb Gb Eb C7'), groove: 'half', bass: 'half', pad: 1.3, takes: [[alp(FAR, { vel: 0.8 }), bear(SNORE, { vel: 0.45 })], [howl(HOWLS, { to: 64, vel: 0.8 }), alp(FAR, { from: 64, vel: 0.8 })]] },
    climb: { chords: list('F Gb Ab Bb Db Eb C7 C7'), groove: 'steep', riser: 8, takes: [[bear(RISE), alp(RUNGS)]] },
    glory: {
      chords: list('Fj Fj Gj Gj Bj Bj Fj C7'), groove: 'step', drop: true, need: { ride: 0.35, choir: 0.3, open: 0.3 },
      takes: [[bear(PROUD), alp(SUN), howl(SUN, { vel: 0.4 })], [bear(PROUD), alp(SUN), cello(SUN, { down: 12, vel: 0.7 })]],
    },
    snowed: { chords: list('F F Df Df'), bass: null, need: still, lanes: { pad: [600, 700, 900, 1200, 1500], riff: [300, 300, 300, 300, 300] }, takes: [[bear(SNORE, { vel: 0.5, to: 64 })]], then: 'snowed' },
    dig: {
      chords: list('F Gb Ab C7'), groove: 'step', need: { kick: 0, snare: 0, whip: 0, hat: 0, ghost: NEVER, clank: NEVER, open: NEVER, ride: NEVER }, takes: [[bear(RISE, { to: 48 }), bear(tune('C4:2 C4:2 C4:2 C4:2 r:8'), { at: 48 })]],
      lanes: { drum: [500, 1000, 2200, 5000, 14000], pad: [1200, 1700, 2400, 3400, 4500], riff: [260, 500, 1000, 2600, 9000] }, riser: 2, gap: true, then: null,
    },
    summit: { chords: list('b6 b7'), bass: 'hold', need: { ...still, choir: 0 }, takes: [[alp(TOP), howl(TOP, { vel: 0.35 })]], then: 'results' },
    // It has seen enough and goes back to bed.
    results: {
      chords: list('Db Db Gn Gn Bb Bb Ab Ab Db Db Gn Gn Eb Ab Db Db'), groove: 'rest', bass: 'long', low: 0.7, need: { ...still, kick: 0, hat: 0, rim: 0, choir: NEVER }, pad: 1.3,
      takes: [[cello(LULLABY, { down: 12 })], [alp(LULLABY, { vel: 0.5 })]], then: 'results',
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
    ...band, BPM: 180, SHIFT: -1, HOME: 'F', CHORDS, SECTIONS, PLAYLIST, GROOVES, FILLS, NUDGE, BASS, COMPS: {}, PARTS: {},
    RECIPES: band.some(list('growl snarl alp howl whip clank wood cello tap')), ECHO: 6, PUMP: 1.1, GAIN: -0.3,
    FADER: { kick: -8, snare: -11, ghost: -16, rim: -13, hat: -10.5, open: -13.5, ride: -14.5, sub: -12, reese: -10, pad: -16, voice: -14 },
    NEED: { ...NEED, brk: NEVER, arp: NEVER, comp: NEVER, reese: NEVER, hat: 0.1, kick: 0.1, snare: 0.12, whip: 0.12, ghost: 0.35, tap: 0.2, rim: 0.12, clank: 0.3, open: 0.5, ride: 0.72, choir: 0.9, more: 0.65 },
  };
};
