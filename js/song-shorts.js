// Loose Bolts: Shorts in April. One guitar down on its thick strings, wet from a spring reverb that somebody keeps kicking, tom-toms instead of a
// beat, an organ from a flea market, hand claps. The sun is out and nobody is dressed for skiing. A flat major, 156: all
// strings half a step down, as far from the old song's E minor as guitars can get.
import bolts from './song-bolts.js';
import { string } from './strings.js';

export default (words) => {
  const { note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk, pick } = words, band = bolts(words);
  const CHORDS = {
    Ab:  chord('G#1', 'D#3 G#3 C4 D#4'),
    Db:  chord('C#2', 'F3 G#3 C#4 F4'),
    Eb:  chord('D#1', 'D#3 G3 A#3 D#4'),
    Eb7: chord('D#1', 'G3 A#3 C#4 D#4'),
    Bbm: chord('A#1', 'F3 A#3 C#4 F4'),
    Fm:  chord('F1',  'F3 G#3 C4 F4'),
    Cm:  chord('C2',  'G3 C4 D#4 G4'),
    Gb:  chord('F#1', 'F#3 A#3 C#4 F#4'),  // not from here, but it knows everybody
    B:   chord('B1',  'F#3 B3 D#4 F#4'),
    Abm: chord('G#1', 'D#3 G#3 B3 D#4'),   // a cloud
    E:   chord('E1',  'E3 G#3 B3 E4'),
    Dbm: chord('C#2', 'E3 G#3 C#4 E4'),
    // The rest of the stairs.
    A: chord('A1', 'E3 A3 C#4 E4'), Bb: chord('A#1', 'F3 A#3 D4 F4'), C: chord('C2', 'G3 C4 E4 G4'),
  };

  // Guitars are written an octave above what they sound, and so is this one.
  // Down a third, up it again on tiptoe, and then two on the thick string, as if somebody had sat down on it.
  const TOWEL = tune(`
    D#4:3 C4:3 C#4:1 D4:1 D#4:4 G#3:2 G#3:2 | F4:3 D#4:3 C4:2 G#3:4 r:4 |
    F4:3 C#4:3 D#4:1 E4:1 F4:4 G#3:2 G#3:2 | G#4:3 F4:3 D#4:2 C#4:4 r:4  |
    D#4:3 C4:3 C#4:1 D4:1 D#4:4 G#3:2 G#3:2 | F4:3 G#4:3 A#4:2 C5:4 r:4 |
    A#4:3 G#4:3 F4:2 C#4:4 r:4             | D#4:2 E4:2 F4:2 F#4:2 G4:4 r:4 `);
  // The organ goes round and round like the thing at the fair.
  const SLUSH = tune(`
    F5:4 G#5:4 r:2 G5:2 F5:2 D#5:2 | C5:6 D#5:2 G#4:4 r:4 | D#5:4 G5:4 r:2 F5:2 D#5:2 C#5:2 | C5:6 A#4:2 G#4:4 r:4 |
    F5:4 G#5:4 r:2 G5:2 F5:2 D#5:2 | F5:6 G5:2 G#5:4 r:4 | A#5:4 G#5:2 F5:2 C#5:4 F5:4     | D#5:6 F5:2 G5:4 r:4 `);
  const PUDDLES = tune('r:16 | r:8 G#3:2 C4:2 D#4:4 | r:16 | r:8 D#4:2 C4:2 G#3:4 | r:16 | r:8 C4:2 G#3:2 F3:4 | r:16 | r:8 D#3:2 F3:2 G3:4');
  // Picked as fast as the hand will go: the cloud has come over, and it is steep. A rope is thrown up, and up again, each time a little higher.
  const CHASE = tune(`
    G#3:6 B3:2 D#4:8 | E4:2 C#4:2 D#4:12   | G#3:6 B3:2 E4:8  | F#4:2 D#4:2 E4:12     |
    G#3:6 C#4:2 G#4:8 | A#4:2 G4:2 G#4:12  | G3:6 A#3:2 A#4:8 | C#5:4 A#4:4 G4:2 D#4:6 `);
  // From one wall, and from the other wall.
  const HEY = tune(`
    G#4:4 F#4:2 D#4:2 r:2 F#4:2 G#4:4 | r:16 | G#4:4 F#4:2 D#4:2 r:2 F#4:2 G#4:4   | r:16 |
    D#4:4 C#4:2 B3:2 r:2 C#4:2 D#4:4 | r:16 | G4:4 F4:2 D#4:2 r:2 F4:2 G4:4 | A#4:4 r:4 D#4:4 r:4 `);
  const YOU = tune(`
    r:16 | A#4:4 G#4:2 F#4:2 r:2 G#4:2 A#4:4  | r:16 | C#5:4 A#4:2 F#4:2 r:2 A#4:2 C#5:4 |
    r:16 | F5:4 D#5:2 C#5:2 r:2 D#5:2 F5:4 | r:16 | G5:4 r:4 D#5:4 r:4            `);
  // On one leg.
  const HOPSCOTCH = tune(`
    D#4:1 r:1 D#4:1 r:1 C4:2 r:2 D#4:2 r:2 G#3:2 r:2   | r:4 C4:1 r:1 C#4:1 r:1 D#4:2 r:6  |
    F4:1 r:1 F4:1 r:1 C#4:2 r:2 F4:2 r:2 G#3:2 r:2 | r:4 C#4:1 r:1 D#4:1 r:1 F4:2 r:6  |
    G4:1 r:1 G4:1 r:1 D#4:2 r:2 A#4:2 r:2 D#4:2 r:2  | G#4:1 r:1 G#4:1 r:1 F4:2 r:2 C#4:2 r:2 F4:2 r:2 |
    D#4:1 r:1 F4:1 r:1 G4:2 r:2 G#4:2 r:2 C5:2 r:2 | A#4:2 r:6 D#4:4 r:4               `);
  // Past the sign that says the run is closed.
  const SNEAK = tune(`
    C5:2 r:2 C5:2 r:2 C#5:2 C5:2 G#4:4 | F4:2 r:2 G#4:2 r:2 C5:4 r:4 | G#4:2 r:2 G#4:2 r:2 A#4:2 C5:2 C#5:4 | C5:2 r:2 G#4:2 r:2 D#4:4 r:4  |
    C#5:2 r:2 C#5:2 r:2 D#5:2 C#5:2 A#4:4    | F4:2 r:2 A#4:2 r:2 C#5:4 r:4  | D#5:2 r:2 D#5:2 r:2 F5:2 D#5:2 A#4:4 | C#5:2 r:2 A#4:2 r:2 G4:4 r:4 `);
  // Up to the knees.
  const WADE = tune(`
    F4:6 D#4:2 C#4:8 | A#3:4 G#3:8 r:4  | D#4:6 C#4:2 C4:8 | A#3:4 G#3:8 r:4 |
    C#4:6 C4:2 A#3:8 | G#3:4 F3:8 r:4 | D#4:6 F4:2 G4:8 | A#4:4 C#4:8 r:4 `);
  const DRIFT = tune('F4:12 G#4:4 | G4:12 r:4 | D#4:12 G4:4 | F4:12 r:4 | F4:12 G#4:4 | A#4:12 r:4 | C5:8 A#4:4 G#4:4 | D#4:12 r:4');
  // The first bar again and again, always one stair further up. It is not more than a joke, but it does get one to the top.
  const STAIRS = tune(`
    D#4:3 C4:3 C#4:1 D4:1 D#4:4 r:4 | E4:3 C#4:3 D4:1 D#4:1 E4:4 r:4   | F4:3 D4:3 D#4:1 E4:1 F4:4 r:4 | F#4:3 D#4:3 E4:1 F4:1 F#4:4 r:4 |
    G4:3 E4:3 F4:1 F#4:1 G4:4 r:4 | G#4:3 F4:3 F#4:1 G4:1 G#4:4 r:4 | A#4:3 G4:3 G#4:2 A#4:4 r:4        | C#5:3 A#4:3 C5:2 C#5:4 r:4     `);
  // By the hut, with the boots open.
  const DRYING = tune(`
    D#4:6 C4:6 C#4:2 D4:2 | D#4:12 r:4 | F4:6 D#4:6 C4:4 | A#3:12 r:4 | D#4:6 C4:6 C#4:2 D4:2 | F4:12 r:4 | A#4:6 G#4:6 F4:4 | G4:12 r:4 `);
  // The finish. The towel twice more, from next door and from the door, and then down on the bench with it.
  const TOP = tune('C#4:3 A#3:3 C4:2 C#4:4 F#3:2 F#3:2 | G#4:3 F4:3 F#4:1 G4:1 G#4:4 C#4:2 C#4:2');
  const LATE = tune('D#5:16'), UP = tune('A#4:16');

  // Whatever the old band's snare plays, a small one of our own plays with it. The old one is only there for the weight.
  const drums = (o) => kit(o.snare ? { ...o, snap: o.snare } : o);
  const GROOVES = {
    // Where everybody else has a cymbal this one has two tom-toms, three and three and two: that is the whole idea of the beat.
    step: drums({
      kick: '9.......9.7..... | 9.......9.7...7.', snare: '....9.7.....9... | ....9.7.....9...', tub: '9..7..7.9..7..7. | 9..7..7.9..7.7.8', tum: '..6..6....6..6.. | ..6..6....6..6..', clap: '....7.7.....8... | ....7.7.....8...',
      hat: '................ | ................', open: '................ | ................', ride: '................ | ................', smash: '7............... | ................', ghost: '................ | ................',
    }),
    // The sun is out: toms away, cymbal here, and the guitar jumps in between the feet.
    stroll: drums({
      kick: '9.......9....... | 9.......9.....7.', snare: '....9.......9... | ....9.......9..6', tub: '................ | ..............7.', tum: '................ | ............7...', clap: '....7.......7... | ....7.......7.8.',
      hat: '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.5.', open: '................ | ................', ride: '8...6...8...6... | 8...6...8...6...', smash: '7............... | ................', ghost: '................ | ................',
    }),
    // The first one again, for the finish, with every cymbal there is.
    blast: drums({
      kick: '9.......9.7..... | 9.......9.7...7.', snare: '....9.7.....9... | ....9.7.....9...', tub: '9..7..7.9..7..7. | 9..7..7.9..7.7.8', tum: '..6..6....6..6.. | ..6..6....6..6..', clap: '....7.7.....8... | ....7.7.....8...',
      hat: '................ | ................', open: '................ | ................', ride: '8...6...8...6... | 8...6...8...6...', smash: '8.......6....... | 8.......6.......', ghost: '................ | ................',
    }),
    // Straight on, and the snare between the feet.
    steep: drums({
      kick: '9...9...9...9... | 9...9...9...9...', snare: '..8...8...8...8. | ..8...8...8...8.', tub: '8.558.558.558.55 | 8.558.558.558.85', tum: '................ | ............7.7.', clap: '................ | ................',
      hat: '................ | ................', open: '................ | ................', ride: '8...8...8...8... | 8...8...8...8...', smash: '8.......6....... | 8.......6.......', ghost: '................ | ................',
    }),
    bounce: drums({
      kick: '9.....9.9....... | 9.....9.9.......', snare: '....9.......9... | ....9.......9...', tub: '9.6.9.6......... | 9.6.9.6.9.6.....', tum: '........8.8.8... | ............8.88', clap: '............8... | ............8...',
      hat: '................ | ................', open: '................ | ................', ride: '7...7...7...7... | 7...7...7...7...', smash: '7............... | 7...............', ghost: '................ | ................',
    }),
    dodge: drums({
      kick: '9.9.....9...9... | 9...9...........', snare: '....9.......9... | ....9.......9.99', tub: '......7.......7. | ......7.8.8.....', tum: '..........6..... | ..............7.', clap: '............7... | ............8...',
      hat: '7.7.7...7...7... | 7...7...........', open: '................ | ................', ride: '7...7...7...7... | 7...7...7...7...', smash: '7............... | ................', ghost: '................ | ................',
    }),
    // Two halves of a coconut, or whatever it is that a pole makes on a stump.
    weave: drums({
      kick: '8.......6....... | 8.......6.....5.', clip: '7...5...7...5... | 7...5...7...5.4.', clop: '..6...6...6...6. | ..6...6...6...6.', tub: '......4.......4. | ......4.....4.4.', clap: '............6... | ............6...',
      hat: '................ | ................', ride: '5.......5....... | 5.......5.......',
    }),
    half: drums({
      kick: '9.........7..... | 9.........7..... ', snare: '........9....... | ........9.......', tub: '7.....5.....5.5. | 7.....5.....5.5.', tum: '................ | ............6...', clap: '........7....... | ........7.......',
      hat: '................ | ................', open: '................ | ................', ride: '7...5...7...5... | 7...5...7...5...', smash: '6............... | ................', ghost: '................ | ................',
    }),
    rest: drums({ kick: '7.......7....... | 7.......7.......', clip: '5...4...5...4... | 5...4...5...4.3.', clop: '..4...4...4...4. | ..4...4...4...4.', rim: '....5.......5... | ....5.......5...' }),
  };
  const out = { ride: '................', smash: '................', hat: '................', clap: '................' };
  const FILLS = [
    drums({ ...out, kick: '9...............', snare: '....9...........', tum: '......8.8.......', tub: '..........8.8.88', boing: '................' }),
    drums({ ...out, kick: '9.......9.......', snare: '....9...........', tum: '......9.9.9.....', tub: '9...........9.9.', boing: '................' }),
    drums({ ...out, kick: '9...............', snare: '....9.......8.99', tum: '................', tub: '9.......8.8.....', clap: '....9...........' }),
    drums({ ...out, kick: '9...............', snare: '................', tum: '................', tub: '9...............', boing: '....9...........' }), // everybody looks at the amplifier
  ];
  const NUDGE = kit({ tum: '............8.88' });

  const low = [note('D#1'), note('D2')], four = (bars, o) => ({ on: 'four', low, vel: 0.95, release: 0.03, bars: walk(bars), ...o }), chop = (bars, o) => ({ on: 'chop', chord: true, vel: 0.8, pan: -0.6, release: 0.05, need: 0.2, bars: strum(bars), ...o });
  const toot = (bars, o) => ({ on: 'toot', chord: true, vel: 0.7, pan: 0.6, release: 0.03, need: 0.5, bars: strum(bars), ...o });
  const PARTS = {
    roll:  four('R--R--5-R--R--n- | R--R--5-8--5--n-'), oompah: four('R---5---R---5--- | R---5---R-3-5-n-'), feet: four('R-R-R-R-R-R-R-R- | R-R-R-R-R-R-5-n-'), shout: four('R---R-R---5-R--- | R---R-R---5-n---'),
    hop:   four('R-..R...R...5... | R...........5-n-'), toes: four('R---..5---..R--- | R---..5---..n---'), slow: four('R-------5---n--- | R-------5---n---'), long: four('R--------------- | R-------5-----n-', { release: 0.08 }),
    skank: chop('..8...8...8...8. | ..8...8...8..68.'), slap: chop('....8.......8... | ....8.......8.6.'), dab: chop('........6....... | ........6.....5.', { vel: 0.65 }),
    pump:  toot('..7...7...7...7.'), hold: toot('8---------------', { need: 0, vel: 0.9, release: 0.15 }), chirp: toot('........8.8..... | ........8.8...8.', { vel: 0.9 }),
    fuzz:  { on: 'chug', chord: true, vel: 1, release: 0.02, need: 0.2, bars: strum('9-79-79-9-79-79-') },
    drip:  { on: 'twang', from: note('D#3'), vel: 0.4, tail: 0.5, need: 0, bars: pick('0.....2.....4... | 1.....3.....2...') },
  };
  const wood = { snap: NEVER, tub: NEVER, tum: NEVER, clap: NEVER, clip: NEVER, clop: NEVER, boing: NEVER, smash: NEVER }, still = { ...NODRUMS, ...wood }, far = { ...still, kick: 0, tub: 0, tum: 0 };
  const tw = (score, o) => ({ score, on: 'twang', vel: 0.95, ...o }), org = (score, o) => ({ score, on: 'organ', vel: 0.8, ...o }), glis = (at, o) => ({ score: LATE, on: 'glis', vel: 0.9, at, ...o }), whee = (at, o) => ({ score: UP, on: 'whee', vel: 0.8, at, ...o });
  const SECTIONS = {
    title: { chords: list('Ab Fm Db Eb Ab Fm Bbm Eb7'), parts: list('drip long hold'), need: still, takes: [[tw(DRYING, { vel: 0.75 })], [org(DRYING, { up: 12, vel: 0.35 })]], then: 'title' },
    intro: { chords: list('Ab Ab Db Db Eb Eb7'), groove: 'step', parts: list('roll'), need: far, takes: [[glis(0, { vel: 0.7 }), tw(TOWEL, { vel: 0.6, from: 16, to: 64 }), glis(80, { vel: 0.8 })]], lanes: { drum: [350, 600, 1000, 1900, 3600, 7000, 15000] }, then: 'build' },
    dropin: { chords: list('Ab Ab Db Eb7'), groove: 'step', parts: list('roll'), need: far, takes: [[glis(0, { vel: 0.8 }), tw(TOWEL, { vel: 0.7, from: 16, to: 48 })]], lanes: { drum: [500, 1100, 2600, 6000, 15000] }, then: 'build' },
    // A slide whistle. It had to be.
    build: { chords: list('Eb Eb Eb7 Eb7'), groove: 'steep', parts: list('feet'), need: { ...far, snare: NEVER }, takes: [[tw(tune('D#3:2 r:2 D#3:2 r:2 D#3:2 r:2 D#3:2 r:2 | D#3:2 r:2 D#3:2 r:2 G3:2 r:2 A#3:2 r:2 | C#4:2 r:2 C#4:2 r:2 D#4:2 r:2 G4:2 r:2 | A#4:8 r:8')), whee(40)]], lanes: { drum: [5000, 7000, 10000, 14000, 18000] }, gap: true, then: null },
    fall: { chords: list('Ab Ab Db Db Ab Fm Bbm Eb7'), groove: 'step', parts: list('roll slap'), drop: true, takes: [[tw(TOWEL), glis(120)], [tw(TOWEL), glis(28, { vel: 0.6 }), org(TOWEL, { up: 12, vel: 0.45, need: 'more' })], [org(TOWEL, { up: 12, to: 64 }), tw(TOWEL, { from: 64 }), glis(56, { vel: 0.7 })]] },
    sunrise: { chords: list('Db Ab Eb Ab Db Fm Bbm Eb7'), groove: 'stroll', parts: list('oompah skank'), drop: true, takes: [[org(SLUSH), tw(PUDDLES, { vel: 0.85 })], [org(SLUSH), tw(PUDDLES, { vel: 0.85 }), org(SLUSH, { down: 12, vel: 0.35, need: 'more' })]] },
    couloir: { chords: list('Abm Abm E E Dbm Dbm Eb7 Eb7'), groove: 'steep', parts: list('feet'), drop: true, dark: true, takes: [[{ score: CHASE, on: 'trem', vel: 1 }], [{ score: CHASE, on: 'trem', vel: 1 }, org(CHASE, { up: 12, vel: 0.5, from: 64 })], [{ score: CHASE, on: 'trem', vel: 1, from: 32 }, glis(0), glis(16, { vel: 0.7 })]] },
    gully: { chords: list('Ab Gb Ab Gb B Db Eb Eb7'), groove: 'bounce', parts: list('shout'), drop: true, takes: [[tw(HEY, { sway: -0.5 }), org(YOU, { sway: 0.6 })], [tw(HEY, { sway: -0.5 }), org(YOU, { sway: 0.6 }), tw(YOU, { sway: 0.3, down: 12, vel: 0.6 })]] },
    boulders: { chords: list('Ab Ab Db Db Eb Db Ab Eb7'), groove: 'dodge', parts: list('hop chirp'), drop: true, takes: [[tw(HOPSCOTCH)], [tw(HOPSCOTCH), org(HOPSCOTCH, { up: 12, vel: 0.6 })], [org(HOPSCOTCH, { up: 12, to: 64 }), tw(HOPSCOTCH, { from: 64 })]] },
    glades: { chords: list('Fm Fm Db Ab Bbm Bbm Eb Eb7'), groove: 'weave', parts: list('toes dab'), drop: true, takes: [[org(SNEAK, { vel: 0.75 })], [tw(SNEAK, { down: 12 })], [org(SNEAK, { vel: 0.75, to: 64 }), tw(SNEAK, { down: 12, from: 64 })]] },
    creek: { chords: list('Db Db Ab Ab Bbm Fm Eb Eb7'), groove: 'weave', parts: list('slow dab'), drop: true, takes: [[tw(WADE)], [tw(WADE), org(WADE, { up: 12, vel: 0.35, from: 64 })]] },
    open: { chords: list('Db Eb Cm Fm Db Eb Ab Ab'), groove: 'half', parts: list('long hold'), takes: [[tw(DRIFT, { vel: 0.85 })], [org(DRIFT, { up: 12, vel: 0.5 }), tw(DRIFT, { from: 64, vel: 0.8 })]] },
    climb: { chords: list('Ab A Bb B C Db Eb Eb7'), groove: 'steep', parts: list('feet'), takes: [[tw(STAIRS), org(STAIRS, { up: 12, vel: 0.6, from: 32 }), whee(104)]] },
    glory: { chords: list('Ab Ab Db Db Ab Fm Bbm Eb7'), groove: 'blast', parts: list('roll fuzz pump'), need: { smash: 0.3, clap: 0.2 }, drop: true, takes: [[tw(TOWEL), org(TOWEL, { up: 12, vel: 0.65 })], [tw(TOWEL), org(TOWEL, { up: 12, vel: 0.65 }), glis(120)]] },
    snowed: { chords: list('Abm Abm E E'), parts: list('drip'), need: still, takes: [[]], then: 'snowed' },
    dig: { chords: list('Db Db Eb Eb7'), groove: 'step', parts: list('feet'), need: { ...far, snare: NEVER }, takes: [[whee(40)]], lanes: { drum: [600, 1300, 3000, 7000, 15000] }, gap: true, then: null },
    summit: { chords: list('Gb Db'), parts: list('hold long'), need: still, takes: [[tw(TOP), org(TOP, { up: 12, vel: 0.6 }), glis(28, { vel: 0.7 })]], then: 'results' },
    results: { chords: list('Ab Db Ab Eb7 Fm Db Eb7 Ab'), groove: 'rest', parts: list('long dab drip'), need: { ...still, kick: 0, clip: 0, clop: 0, rim: 0, dab: 0 }, takes: [[tw(HOME(), { vel: 0.8 })], [org(HOME(), { up: 12, vel: 0.45 })]], then: 'results' },
  };
  function HOME() { return tune('D#4:4 C4:4 r:2 C#4:2 D#4:2 F4:2 | F4:6 D#4:2 C#4:4 r:4 | D#4:4 C4:4 r:2 A#3:2 C4:2 D#4:2 | C#4:6 C4:2 A#3:4 r:4 | C4:4 G#3:4 r:2 A#3:2 C4:2 D#4:2 | F4:6 G#4:2 F4:4 r:4 | D#4:4 C#4:4 r:2 C4:2 A#3:2 G3:2 | G#3:12 r:4'); }

  const PLAYLIST = {
    'Bunny slope': list('fall sunrise glades'), 'Summit bowl': list('fall sunrise fall open'), 'The gully': list('gully fall gully open'), 'Boulder field': list('boulders couloir boulders open'), Couloir: list('couloir boulders couloir open'),
    'The throat': list('boulders couloir'), Glades: list('glades fall glades sunrise'), 'The creek': list('creek open creek glades'), Deadfall: list('glades boulders'), 'Big timber': list('fall open glades sunrise'), 'Dark timber': list('glades creek open glades'),
    'Left and right': list('boulders glades boulders open'), Zigzag: list('boulders couloir boulders fall'), 'The roots': list('gully creek gully'), 'Root canal': list('gully fall gully'), Windfall: list('glades fall glades'), 'Close timber': list('boulders fall glades boulders'),
    'Breathing space': list('open sunrise open'), 'The split': list('boulders fall boulders'), 'The squeeze': list('boulders couloir boulders'), Matchsticks: list('couloir boulders couloir boulders'), 'Terrain park': list('sunrise gully fall couloir'), 'Jib yard': list('boulders sunrise gully'),
    'The pipe': list('gully open gully'), 'Kicker line': list('fall couloir sunrise'), 'The deck': list('sunrise fall'), Superpipe: list('gully couloir gully fall'), 'The bowl': list('open boulders sunrise'), 'Rail garden': list('sunrise gully open'),
    'Jump line': list('fall couloir boulders sunrise'), 'The monster': list('climb glory'), 'The big one': list('climb glory'), 'The gap': list('climb glory'), 'Home run': list('glory'), 'The cloud': list('open sunrise'), other: list('fall sunrise couloir open boulders glades'),
  };

  return {
    BAND: 'bolts', BPM: 156, SHIFT: -6, KEY: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10], HOME: 'Ab', CHORDS, SECTIONS, PLAYLIST, GROOVES, FILLS, NUDGE, PARTS, BASS: {}, COMPS: {}, LANES: list('smash snap tub tum clap clip clop boing'), RIPE: [3, 8], TURN: 4,
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, choir: NEVER, hat: 0.25, kick: 0.1, snare: 0.12, ghost: NEVER, open: NEVER, ride: 0.62, smash: 0.7, snap: 0.12, tub: 0.1, tum: 0.15, clap: 0.42, clip: 0.1, clop: 0.1, boing: 0.1, more: 0.55 },
    BARE: true, PUMP: 0.12, GAIN: -0.7, ECHO: 4,
    HOW: { twang: { hold: 1, release: 0.22 }, trem: { hold: 1, release: 0.12 }, organ: { hold: 0.9, release: 0.03 }, glis: { hold: 1, release: 0.2 }, whee: { hold: 1, release: 0.05 } },
    FADER: band.FADER,
    DESK: {
      ...Object.fromEntries(list('kick snare ghost rim hat open ride smash chug four').map((n) => [n, band.DESK[n]])),
      snare: [-15, 'drums', -20, 0], snap: [-9, 'drums', -14, 0],
      twang: [-11.9, 'tape', -14, -20], trem: [-10.8, 'tape', -15, 0], glis: [-14, 'tape', -12, -16], organ: [-10.3, 'tape', -13, -16], whee: [-17, 'tape', -10, -14], toot: [-10.5, 'riff', -16, 0], chop: [-8, 'riff', -15, 0],
      tub: [-8.8, 'drums', -16, 0], tum: [-10.2, 'drums', -14, 0], clap: [-15, 'drums', -14, 0], clip: [-6.5, 'drums', -13, 0], clop: [-6.5, 'drums', -13, 0], boing: [-11, 'drums', -10, -12],
    },
    RECIPES: {
      ...Object.fromEntries(list('kick snare hat smash four chug').map((n) => [n, band.RECIPES[n]])),
      // Struck hard near the bridge, so that it starts too high and settles, and on long notes a hand is on the lever.
      twang: { ...pitched([51, 56, 61, 66, 71, 76], 1.7, (p, f) => {
        const F = f / 2, amp = guitar(p, 4600, 0.9), s = string(p, F, amp, { len: 1.7, v: 0.8, ring: 3, dull: 0.4, pick: 0.42, at: 0.13, cut: 1.66 }), o = p.osc('triangle', F, [[0, 0], [0.004, 0.16], [0.6, 0.07], [1.66, 0]], amp);
        for (const d of [s.detune, o.detune]) { p.curve(d, [[0, 48], [0.07, 7], [0.4, 1]]); p.osc('sine', 5.1, [[0, 0], [0.42, 0], [0.75, 20], [1.69, 34]], d); }
      }), ch: 2 },
      // The same string, as many times a second as one can.
      trem: { ...pitched([57, 60, 63, 66, 69], 1.35, (p, f) => {
        const amp = guitar(p, 4200, 0.6);
        for (let i = 0; i < 14; i++) string(p, f / 2 * (1 + p.r.range(-0.0016, 0.0016)), amp, { len: 0.22, v: (i % 2 ? 0.45 : 0.6) * (0.8 + 0.03 * i), when: i * 0.0955 + p.r() * 0.006, ring: 1.4, dull: 0.4, pick: i % 2 ? 0.35 : 0.5, at: 0.13, cut: 0.2 });
      }), ch: 2 },
      // Down the whole neck with one finger.
      glis: { ...pitched([75], 1.4, (p, f) => {
        const amp = guitar(p, 4400, 0.7);
        for (let i = 0; i < 20; i++) string(p, f / 2 * 2 ** (-i / 12), amp, { len: 0.16, v: 0.7 - 0.02 * i, when: i * 0.042, ring: 0.8, dull: 0.35, pick: 0.55, at: 0.11, cut: 0.13 });
      }), ch: 2 },
      organ: { ...pitched([61, 66, 71, 76, 81, 86], 1.5, (p, f) => reeds(p, [f], p.amp([[0, 0], [0.004, 1], [1.43, 1], [1.49, 0]], p.hp(300, 0.6)), 0.5, 0.7)), ch: 2 },
      toot: { strum: true, len: 1.6, ch: 1, make: (p, c) => reeds(p, c.pad.map((m) => hz(m + 12)), p.amp([[0, 0], [0.004, 1], [0.12, 0.8], [1.52, 0.8], [1.59, 0]], p.hp(340, 0.6)), 0.2) },
      // Up across the thin strings and stopped at once. The springs go on for a moment.
      chop: { strum: true, len: 0.5, ch: 2, make(p, c) {
        const amp = p.hp(240, 0.6, guitar(p, 4400, 0.7));
        [...c.pad].reverse().forEach((m, i) => string(p, hz(m + 12), amp, { len: 0.2, v: 0.3, when: i * 0.005 + p.r() * 0.002, ring: 0.5, dull: 0.4, pick: 0.5, at: 0.13, cut: 0.13 }));
      } },
      whee: pitched([70], 1.5, (p, f) => {
        const pipe = p.hp(300, 0.6), up = (k) => [[0, f * k * 0.62], [0.25, f * k * 0.7], [1.36, f * k * 1.9], [1.48, f * k * 1.7]], a = [[0, 0], [0.05, 0.6], [1.3, 1], [1.48, 0]];
        for (const [k, v] of [[1, 0.6], [3, 0.05]]) { const o = p.osc('sine', up(k), louder(a, v), pipe); p.osc('sine', 7, [[0, 10], [1.4, 45]], o.detune); }
        p.noise(louder(a, 0.12), p.bp(up(2), 3, pipe), 'pink');
      }),
      // Somebody kicks the amplifier.
      boing: { variants: 2, ...shot(1, (p) => {
        const wet = tank(p, 0.9), k = p.r.range(0.94, 1.06), o = p.osc('sawtooth', [[0, 150 * k], [0.12, 235 * k], [0.7, 390 * k]], [[0, 0], [0.003, 0.5], [0.2, 0.34], [0.72, 0]], p.bp([[0, 420], [0.7, 1100]], 0.8, p.drive(2.4, wet)));
        p.osc('sine', [[0, 19 * k], [0.7, 10 * k]], [[0, 0], [0.01, 1100], [0.25, 500], [0.72, 40]], o.detune); p.noise([[0, 0], [0.001, 1.2], [0.02, 0]], p.bp(1500, 0.8, wet));
      }, 2) },
      clap: { variants: 3, ...shot(0.3, (p) => {
        for (const side of [-0.6, 0.6]) {
          const a = [[0, 0]]; let t = p.r() * 0.004; for (let i = 0; i < 3; i++) { a.push([t + 0.001, 0.8], [t + 0.007, 0.12]); t += p.r.range(0.009, 0.014); }
          p.noise([...a, [t + 0.001, 1], [t + 0.03, 0.3], [0.27, 0]], p.hp(700, 0.6, p.bp(p.r.range(1050, 1350), 0.8, p.pan(side, p.lp(7000, 0.5)))));
        }
      }, 2) },
      clip: { variants: 2, ...shot(0.12, (p) => coconut(p, 1030, -0.35), 2) }, clop: { variants: 2, ...shot(0.12, (p) => coconut(p, 720, 0.35), 2) },
      // A small drum pulled tight, in the same springs as the guitar.
      snap: { variants: 2, ...shot(0.6, (p) => {
        const out = p.hp(170, 0.6, p.drive(1.6, tank(p, 0.4))), k = p.r.range(0.985, 1.015);
        p.osc('triangle', [[0, 340 * k], [0.01, 268 * k], [0.1, 258 * k]], [[0, 0], [0.001, 0.8], [0.04, 0.3], [0.11, 0]], out);
        p.noise([[0, 0], [0.0008, 1.4], [0.012, 0.6], [0.05, 0.28], [0.14, 0]], p.hp(1800, 0.5, p.lp(8500, 0.5, out))); p.noise([[0, 0], [0.0004, 0.7], [0.006, 0]], p.bp(1300, 0.9, out));
      }, 2) },
      // Tuned, because they do most of the talking: the low one to the key note, the other one a fifth above it.
      tub: { variants: 3, ...shot(0.42, (p) => skin(p, 103.8, 0.35), 2) }, tum: { variants: 3, ...shot(0.36, (p) => skin(p, 155.6, -0.45), 2) },
    },
  };
};

// Through a clean amplifier that is turned up a little too far, and into the springs.
const guitar = (p, top, wet) => p.hp(70, 0.6, p.peak(210, 0.7, 5, p.peak(2200, 1, 2.5, p.drive(1.8, p.lp(top, 0.6, tank(p, wet))))));
const louder = (a, k) => a.map(([t, v]) => [t, v * k]);
// A reed organ with two switches on and a tremor that cannot be switched off. The upper stops can stand left and right of the lowest one, `wide` apart.
function reeds(p, notes, to, v, wide = 0) {
  const box = p.peak(1700, 0.8, 5, p.lp(5200, 0.5, to)), at = [box, wide ? p.pan(-wide, box) : box, wide ? p.pan(wide, box) : box];
  for (const f of notes) for (const [i, [type, k, a]] of [['square', 1, 0.5], ['square', 2, 0.32], ['triangle', 4, 0.2]].entries()) { const o = p.osc(type, f * k, a * v, at[i], k); p.osc('sine', 6.3, 11, o.detune); }
}
// A skin, a stick and a room. What the skin itself says is far too low for a telephone: there one hears the stick and the rings above it.
function skin(p, f, side) {
  const bus = p.drive(1.7, p.pan(side)), k = p.r.range(0.985, 1.015);
  p.osc('sine', [[0, f * 1.8 * k], [0.018, f * 1.15 * k], [0.25, f * k]], [[0, 0], [0.002, 1], [0.09, 0.5], [0.34, 0]], bus);
  for (const [r, v, d] of [[1.59, 0.36, 0.15], [2.14, 0.34, 0.13], [2.92, 0.32, 0.11], [4.06, 0.24, 0.08]]) p.osc('sine', [[0, f * r * 1.3 * k], [0.014, f * r * k]], [[0, 0], [0.002, v], [d, 0]], bus);
  p.noise([[0, 0], [0.0008, 1.5], [0.008, 0.4], [0.045, 0.1], [0.09, 0]], p.bp(p.r.range(1500, 2100), 0.6, bus)); p.noise([[0, 0], [0.003, 0.2], [0.25, 0]], p.bp(600, 0.5, p.room(0.3, bus)));
}
function coconut(p, f, side) {
  const out = p.pan(side), k = p.r.range(0.98, 1.02);
  p.osc('sine', f * k, [[0, 0], [0.0008, 0.9], [0.06, 0]], out); p.osc('sine', f * 2.4 * k, [[0, 0], [0.0006, 0.35], [0.03, 0]], out); p.noise([[0, 0], [0.0004, 0.5], [0.008, 0]], p.bp(f * 1.7, 1, out));
}
// A spring reverb, worked out. A click runs up and down a spring, and low notes run faster in it than high ones, so every time it comes back it has
// been pulled apart into a small upward "plip", longer every time. Two springs, a little different, one for each ear.
let SPRINGS;
function springs(rate) {
  if (SPRINGS?.sampleRate === rate) return SPRINGS;
  const n = rate * 0.8 | 0, b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate }), top = Math.min(3900, rate * 0.45);
  for (const ch of [0, 1]) {
    const d = b.getChannelData(ch);
    for (let k = 0; k < 13; k++) {
      const T = [0.0335, 0.041][ch] * (2 * k + 1), fade = 0.004 + T * 0.22, v = 0.8 ** k * (k % 2 ? -1 : 1) / Math.sqrt(fade), end = Math.min(n, (T + fade * 5) * rate);
      for (let i = Math.ceil(T * rate) + 1; i < end; i++) { const t = i / rate; d[i] += v * Math.exp((T - t) / fade) * Math.sin(2 * Math.PI * top * (Math.sqrt(t * t - T * T) - T * Math.acos(T / t))); }
    }
  }
  return SPRINGS = b;
}
// What goes in comes out dry in the middle and wet at the sides, `wet` times as loud.
function tank(p, wet) {
  const box = p.ctx.createConvolver(), dry = p.amp(1); box.buffer = springs(p.ctx.sampleRate); box.connect(p.hp(280, 0.6, p.amp(wet))); dry.connect(box);
  return dry;
}
