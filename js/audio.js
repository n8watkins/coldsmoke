// Coldsmoke's sound: music, wind, snow and every landing, synthesised here. There are no samples on disk.
//
//   1  Time, pitch, small tools
//   2  The song      the very first one: chords, tunes, grooves and sections, written as little text scores
//   3  Samples       recipes for instruments, drums and effects, rendered once after the first click
//   4  Mixer         buses, ducking, echo, reverb, the master chain
//   5  Band          plays the song just ahead of the audio clock and follows the ride
//   6  Mountain      wind, board, rails, boost and one-shots
//   7  GameAudio     the class the game talks to
//
// All the other songs are in files of their own, see stations.js. When one of them is on, and what comes after it, is up to tuner.js.
//
// Sections 3 to 6 do not care whether their context is live or offline, so dev/audio.html can render a
// whole run faster than real time and we can measure the mix instead of guessing at it.
import { clamp, sat, lerp, smooth, damp, rng, TAU } from './math.js';
import { songLine } from './stations.js';
import { Tuner } from './tuner.js';
import { SLIDE } from './avalanche.js';

// ================================================================================================
// 1. Time, pitch, small tools
// ================================================================================================

const BPM = 172;
const STEP = 15 / BPM;        // a sixteenth, 87 ms
const BAR = 16 * STEP;        // 1.395 s
const SWING = 0.12 * STEP;    // odd sixteenths sit back a touch, the way a drummer's ghost notes do

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const dB = (x) => 10 ** (x / 20);
const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const note = (s) => SEMITONE[s[0]] + (s[1] === '#' ? 1 : 0) + 12 * (+s.at(-1) + 1);

// ================================================================================================
// 2. The song
// ================================================================================================
// D major, 172 BPM. The whole run avoids a D chord in root position: the harmony keeps leaning on G, A, B
// and F#, always about to arrive, and only the finish line lets it land.

// Pads are voiced so that from chord to chord each finger moves a step or not at all. The third argument is the
// bass's alternative note, for chords that stand on something other than their root.
const chord = (bass, pad, five) => ({ bass: note(bass), five: five ? note(five) : note(bass) + 7, pad: pad.split(' ').map(note) });
const CHORDS = {
  G:  chord('G1',  'B3 D4 F#4 A4 D5'),         // Gmaj9
  F:  chord('F#1', 'A3 C#4 E4 B4 C#5'),        // F#m11: low voices step down, the top steps up
  E:  chord('E1',  'G3 D4 F#4 B4 D5'),         // Em9
  As: chord('A1',  'G3 D4 F#4 B4 E5'),         // A13sus4
  A7: chord('A1',  'G3 C#4 F#4 B4 E5'),        // A13: only the suspended D moves
  A:  chord('A1',  'C#4 E4 F#4 B4 E5'),        // A6/9
  B:  chord('B1',  'D4 F#4 A4 C#5 F#5'),       // Bm9
  F2: chord('F#1', 'C#4 E4 A4 B4 E5'),         // F#m11, voiced to come down from Bm9
  Df: chord('F#1', 'C#4 E4 A4 D5 E5', 'A1'),   // Dmaj9 over its third
  Dl: chord('F#1', 'A3 C#4 E4 A4 D5', 'A1'),   // the same, lower
  Bl: chord('B1',  'A3 D4 F#4 C#5 E5'),        // Bm11, lower
  Ac: chord('C#2', 'C#4 E4 A4 B4 E5', 'E1'),   // A over C#, a rung on the way up
  Ah: chord('A1',  'D4 E4 G4 B4 E5'),          // A9sus4, held high
  // The couloir: the top hardly moves while the bass sinks under it, B, G, E, F#.
  Gc: chord('G1',  'D4 F#4 B4 C#5 F#5'),       // Gmaj7#11
  Ec: chord('E1',  'D4 G4 B4 D5 F#5'),         // Em9
  Fs: chord('F#1', 'C#4 F#4 B4 E5 F#5'),       // F#7sus4
  F7: chord('F#1', 'C#4 F#4 A#4 E5 F#5'),      // F#7: the one note from outside the key, so this place bites
  // The finish line: flat six, flat seven, home, and every voice climbs all the way.
  b6: chord('A#1', 'D4 F4 A4 C5 F5'),          // Bbmaj9
  b7: chord('C2',  'E4 G4 A4 D5 G5'),          // C6/9
  Dh: chord('D2',  'F#4 A4 C#5 E5 A5'),        // Dmaj9
  Gh: chord('G1',  'D4 F#4 A4 B4 F#5'),        // Gmaj9, high
  D:  chord('D2',  'C#4 E4 F#4 A4 E5'),        // Dmaj9, settled
  Gm: chord('G1',  'A#3 D4 E4 A4 D5'),         // Gm6/9, a borrowed sigh before home
};

// Tunes: 'D5:3 r:2 A5:11' is note:length in sixteenths. Bar lines are for the reader.
const tune = (s) => {
  const out = []; let at = 0, was = 0;
  for (const word of s.split(/[\s|]+/)) if (word) {
    const [n, len] = word.split(':'), m = n === 'r' ? 0 : note(n);
    if (m) out[at] = { note: m, len: +len, slide: was && was - m }; // how far away the note is that it follows on from, for instruments that glide
    was = m; at += +len;
  }
  return out;
};

// The hook. A leap up to the summit, then a slalom back down in thirds. The low note of each leap sinks
// D, C#, B with the chords while the summit stays put, until the last phrase climbs out over the top.
const SLALOM = tune(`
  D5:3 A5:5 F#5:3 G5:3 E5:2   | F#5:3 D5:3 E5:2 B4:8  |
  C#5:3 A5:5 F#5:3 E5:3 C#5:2 | E5:3 C#5:3 B4:2 A4:8  |
  B4:3 G5:5 F#5:3 G5:3 D5:2   | F#5:3 D5:3 E5:2 B4:8  |
  D5:3 B5:5 A5:3 F#5:3 E5:2   | F#5:3 A5:3 B5:2 C#6:8 `);

// The answer: long, short, long. Broad where the slalom is busy, so the two can play together.
const SUNRISE = tune(`
  A5:6 B5:2 D6:8  | B5:6 A5:2 F#5:8 |
  A5:6 B5:2 C#6:8 | B5:6 A5:2 E5:8  |
  A5:6 B5:2 D6:8  | C#6:6 B5:2 F#5:8 |
  E5:6 F#5:2 A5:8 | F#5:6 E5:2 D5:8 `);

// The slalom bent to fit under the answer, for the last stretch: both tunes at once.
const TOGETHER = tune(`
  D5:3 A5:5 F#5:3 G5:3 E5:2   | F#5:3 D5:3 E5:2 B4:8  |
  C#5:3 A5:5 F#5:3 E5:3 C#5:2 | E5:3 C#5:3 B4:2 A4:8  |
  B4:3 F#5:5 D5:3 F#5:3 C#5:2 | D5:3 B4:3 C#5:2 A4:8  |
  C#5:3 B5:5 A5:3 F#5:3 E5:2  | F#5:3 A5:3 B5:2 C#6:8 `);

const GLADE = tune(`
  B4:3 D5:3 F#5:2 G5:4 F#5:2 D5:2 | E5:3 C#5:3 B4:2 F#5:8 |
  A5:3 F#5:3 E5:2 C#5:4 E5:4      | D5:6 F#5:2 A5:8       |
  B5:3 A5:3 F#5:2 D5:8            | A5:3 F#5:3 E5:2 C#5:8 |
  G5:3 F#5:3 D5:2 B4:8            | D5:4 E5:4 F#5:4 A5:4  `);

// A figure that will not move while the bass sinks under it.
const ICEFALL = tune(`
  B4:3 F#5:3 C#5:2 D5:3 F#5:3 C#5:2  | B4:3 F#5:3 C#5:2 D5:3 F#5:3 C#5:2 |
  B4:3 F#5:3 C#5:2 D5:3 F#5:3 C#5:2  | B4:3 F#5:3 C#5:2 D5:3 F#5:3 C#5:2 |
  B4:3 F#5:3 D5:2 E5:3 F#5:3 D5:2    | B4:3 F#5:3 D5:2 E5:3 F#5:3 D5:2   |
  B4:3 F#5:3 C#5:2 E5:3 F#5:3 C#5:2  | A#4:3 F#5:3 C#5:2 E5:3 F#5:3 A#5:2 `);

// The slalom again, but this time it finds its way home to D.
const HOME = tune(`
  D5:3 A5:5 F#5:3 G5:3 E5:2 | F#5:3 D5:3 E5:2 D5:8  |
  r:16                      | r:8 C#5:3 D5:3 F#5:2  |
  B4:3 G5:5 F#5:3 D5:3 E5:2 | F#5:3 D5:3 B4:2 A4:8  |
  r:16                      | r:8 B4:3 D5:3 E5:2    |
  F#5:3 A5:5 F#5:3 E5:3 D5:2 | E5:3 C#5:3 D5:2 A4:8 |
  r:8 E5:3 F#5:3 A5:2       | C#5:16                |
  B4:3 D5:5 F#5:8           | A#4:3 D5:5 E5:8       |
  D5:16                     | r:16                  `);

// A ladder to the biggest jump on the mountain: the same shape, each time from one rung higher.
const RUNGS = tune(`
  B4:3 D5:3 F#5:2 A5:8 | C#5:3 E5:3 A5:2 B5:8 | D5:3 E5:3 G5:2 B5:3 A5:3 G5:2 | B5:3 D6:3 B5:2 E6:8 `);

// The gully: up one wall, down the other, a little higher each time. Half of every bar is left empty, because the gates
// sing there.
const PENDULUM = tune(`
  B4:3 D5:3 F#5:2 A5:3 r:5  | A5:3 F#5:3 E5:2 C#5:3 r:5  |
  D5:3 F#5:3 A5:2 B5:3 r:5  | B5:3 A5:3 F#5:2 E5:3 r:5   |
  F#5:3 A5:3 C#6:2 D6:3 r:5 | C#6:3 B5:3 A5:2 E5:3 r:5   |
  A5:3 B5:3 D6:2 F#6:3 r:5  | E6:3 D6:3 B5:2 A5:5 B5:3   `);

// Boulders: a zigzag in quick, short steps that keeps changing its mind.
const ZIGZAG = tune(`
  B4:2 F#5:1 r:2 D5:2 r:1 G5:2 F#5:1 r:2 D5:2 r:1   | A4:2 E5:1 r:2 C#5:2 r:1 F#5:2 E5:1 r:2 C#5:2 r:1  |
  B4:2 F#5:1 r:2 D5:2 r:1 A5:2 F#5:1 r:2 D5:2 r:1   | B4:2 E5:1 r:2 C#5:2 r:1 A5:2 E5:1 r:2 F#5:2 r:1   |
  D5:2 G5:1 r:2 F#5:2 r:1 B5:2 G5:1 r:2 F#5:2 r:1   | C#5:2 F#5:1 r:2 E5:2 r:1 A5:2 F#5:1 r:2 E5:2 r:1  |
  D5:2 A5:1 r:2 F#5:2 r:1 C#6:2 A5:1 r:2 F#5:2 r:1  | E5:2 B5:1 r:2 G5:2 r:1 D6:2 B5:1 r:2 E6:3         `);

// The hook in brief, for runs that start further down and have no time for a long hello.
const DROPIN = tune(`
  D5:3 A5:5 F#5:3 G5:3 E5:2 | E5:3 C#5:3 B4:2 A4:8 | B4:3 G5:5 F#5:3 G5:3 D5:2 | F#5:3 A5:3 B5:2 C#6:8 `);

// Goals: a bugle call, and it grows with every one reached. Written in D and bent to the chord of the moment (`Band.goal`).
const CALLS = [
  tune('A4:3 D5:3 F#5:2 A5:10'),
  tune('A4:3 D5:3 F#5:2 A5:3 F#5:1 A5:10'),
  tune('A4:3 D5:3 F#5:2 A5:3 F#5:3 A5:2 D6:16'),
];

// Drums and comping: one character a sixteenth, 1 to 9 is how hard, two bars to a groove.
const hits = (s) => [...s.replace(/[ |]/g, '')].map((c) => (c === '.' ? 0 : c / 9));
const kit = (o) => Object.fromEntries(Object.entries(o).map(([k, s]) => [k, hits(s)]));

const GROOVES = {
  // Two-step: the kick leaves a hole before the second snare and the sub rolls through it.
  step: kit({
    kick:  '9.........8..... | 9.....5...8.....',
    snare: '....9.......9... | ....9.......9...',
    ghost: '.......4.3.....3 | ..2....4.3....3.',
    hat:   '7.4.6.427.4.6.4. | 7.4.6.4.7.426.4.',
    open:  '..............6. | ..5...........6.',
    ride:  '8...5...8...5... | 8...5...8...5...',
  }),
  // Steeper: the kick pushes and a rim answers. Nothing swings here.
  steep: kit({
    kick:  '9..6......8..... | 9..6..7...8....5',
    snare: '....9.......9... | ....9.......9...',
    ghost: '..........3....2 | .......3.2......',
    rim:   '......5........5 | ......5..5......',
    hat:   '6464646464646464 | 6464646464646464',
    open:  '..6............. | ..6.......5.....',
    ride:  '8.4.6.4.8.4.6.4. | 8.4.6.4.8.4.6.4.',
  }),
  // Led by the break, light on the kick, for threading trees.
  weave: kit({
    kick:  '8.6.......7..... | 8.6.......7..5..',
    snare: '....8.......9... | ....8.......9...',
    ghost: '.......4.4.....4 | .3.....4.4....4.',
    hat:   '5.3.5.325.3.5.3. | 5.3.5.3.5.325.3.',
    open:  '..5............. | ..........5.....',
    ride:  '7.4.6.4.7.4.6.4. | 7.4.6.4.7.4.6.4.',
  }),
  // The kick bounces and the hats sit on the off-beats, so it swings from side to side.
  bounce: kit({
    kick:  '9.....7...8..... | 9..7......8...6.',
    snare: '....9.......9... | ....9.......9..3',
    ghost: '..4....3..4....2 | ..4....3.4.....2',
    rim:   '...5..5......5.. | ...5..5....5..5.',
    hat:   '3.7.3.7.3.7.3.7. | 3.7.3.7.3.7.437.',
    open:  '..6.......6..... | ..6.......6...6.',
    ride:  '..7...7...7...7. | ..7...7...7...7.',
  }),
  // Light feet: hats and rims in threes across the beat, so the weight never falls where you expect it.
  dodge: kit({
    kick:  '8..7......7..... | 8.....7...7..7..',
    snare: '....8.......9... | ....8.......9...',
    ghost: '.......4.4.....4 | .4.....4.4.4....',
    rim:   '..6..6....6..6.. | ..6..6..6...6..6',
    hat:   '7.35.35.7.35.35. | 7.35.35.7.353535',
    open:  '..............5. | ......5.........',
    ride:  '7..4..7..4..7.4. | 7..4..7..4..7.4.',
  }),
  // Half time: same clock, twice the room.
  half: kit({
    kick:  '9.............6. | 9.....6.........',
    snare: '........9....... | ........9......3',
    ghost: '....2......3..2. | ....2.....3.....',
    hat:   '5354535453545354 | 5354535453545354',
    open:  '......5......... | ..............5.',
    ride:  '7.......5....... | 7.......5.......',
  }),
  // After the finish: barely more than a pulse.
  rest: kit({
    kick:  '7.........5..... | 7.........5..5..',
    rim:   '....6.......6... | ....6.......6..3',
    hat:   '4.2.3.2.4.2.3.2. | 4.2.3.2.4.2.3.2.',
  }),
};

// One bar each. `chop` re-orders slices of the break: a slice index per eighth, or per sixteenth if there are 16.
const FILLS = [
  { ...kit({ kick: '9.........9..7..', snare: '....9..6.6..9.78', hat: '7.4.6.4.7.4.....' }) },
  { ...kit({ kick: '9.....8.........', snare: '....9....5678889' }), chop: [0, 1, 2, 3, 2, 2, 6, 7] },
  { ...kit({ kick: '9..9..9.........', snare: '....9.....9.9.99' }), chop: [0, 0, 2, 0, 0, 2, 6, 6] },
  { ...kit({ kick: '9...............', snare: '....9...........' }), chop: [0, 1, 2, 3, 4, 4, 4, 4, 4, 4, 12, 12, 12, 12, 12, 12] },
];
const NUDGE = kit({ kick: '9.........8.....', snare: '....9.......9.68' }); // the small one, halfway through a phrase

// Bass: R root, 5 fifth, 8 octave, n the fifth of the chord that comes next, which pulls the ear into it.
const bass = (...bars) => bars.map((s) => s.split(' ').map((w) => { const [d, len] = w.split(':'); return { d, len: +len }; }));
const BASS = {
  roll:  bass('R:3 R:3 R:4 R:3 5:3', 'R:3 R:3 R:2 5:2 R:3 n:3'),
  long:  bass('R:10 R:6', 'R:10 5:3 n:3'),
  drive: bass('R:2 r:1 R:3 R:2 r:2 R:3 8:3', 'R:2 r:1 R:3 R:2 r:2 R:2 5:2 n:2'),
  walk:  bass('R:3 R:3 5:4 R:3 n:3', 'R:3 R:3 8:4 5:3 n:3'),
  hop:   bass('R:3 5:3 R:2 r:2 R:3 5:3', 'R:3 5:3 R:2 r:2 5:3 n:3'),
  dart:  bass('R:2 r:1 R:2 r:3 5:2 r:1 R:3 r:2', 'R:2 r:1 R:2 r:3 R:2 r:1 5:2 n:3'),
  half:  bass('R:12 r:2 5:2', 'R:6 r:2 R:5 n:3'),
  hold:  bass('R:16', 'R:16'),
};

// Chopped keys, and how loud a stab is.
const STAB = 1.45;
const COMPS = {
  fall:   ['7..5..7...6.5...', '7..5..7.5...6..4'].map(hits),
  lift:   ['7.....6...7.....', '..6...7...6..5..'].map(hits),
  glade:  ['..6..4..7.....5.', '6..5...6....5.4.'].map(hits),
  swing:  ['7..5............', '........7..5....'].map(hits),
  dart:   ['..6..5....6.....', '..6..5......6.4.'].map(hits),
  sparse: ['6.........5.....', '......5.........'].map(hits),
};

// How hot the ride must be before a layer joins in, 0 to 1. Sections can move the bar.
const NEED = {
  hat: 0.1, kick: 0.2, snare: 0.2, rim: 0.2, ghost: 0.3, brk: 0.42, open: 0.45, ride: 0.68,
  comp: 0.05, reese: 0.36, arp: 0.52, dub: 0.6, choir: 0.74,
};
const NEVER = 9;
const NODRUMS = { hat: NEVER, kick: NEVER, snare: NEVER, ghost: NEVER, rim: NEVER, brk: NEVER, open: NEVER, ride: NEVER };

// Sections are eight bars unless they say otherwise. `takes` are the tunes, one set for each time the section comes round,
// so the second visit never repeats the first. Lanes are filter moves, one value a bar. `then` is what follows; without
// it the mountain decides. `drop` marks the ones big enough to land a jump on. A tune can start late or part way in
// (`at`), play only a part (`from`, `to`), move an octave (`up`, `down`) or wait for the ride to heat up (`need`).
// `low` is how much of the sub to let through: a drop only drops if the floor was missing before it. `root` puts the
// chord's bass note into the pads instead, for warmth without weight. `grow` turns up the heat from bar to bar, and `sway`
// carries a tune from one ear to the other and back.
const list = (s) => s.split(' ');
const SECTIONS = {
  title: {
    chords: list('G G F F E E As A7 G G A A B B F2 Df'), bass: null, comp: null, need: { ...NODRUMS, reese: NEVER, arp: NEVER, choir: 0 },
    takes: [
      [{ score: SLALOM, on: 'bell', vel: 0.8 }, { score: SUNRISE, on: 'voice', vel: 0.35, at: 128, down: 12 }],
      [
        { score: SLALOM, on: 'keys', vel: 0.55 }, { score: TOGETHER, on: 'bell', vel: 0.7, at: 128 },
        { score: SUNRISE, on: 'voice', vel: 0.35, at: 128, down: 12 },
      ],
    ],
    frost: 0.5, pad: 1.5, root: 0.4, loud: 1.6, then: 'title',
  },
  // Drop-in: the hook in fragments, the drums still behind the ridge.
  intro: {
    chords: list('G G F F E As'), groove: 'step', bass: 'hold', low: 0.3, comp: 'sparse',
    need: { kick: NEVER, snare: NEVER, ghost: NEVER, hat: 0, brk: 0, open: NEVER, ride: NEVER, reese: NEVER, arp: NEVER },
    takes: [[{ score: SLALOM, on: 'bell', vel: 0.7, from: 32 }]],
    lanes: { drum: [260, 340, 480, 750, 1200, 2000, 3200], pad: [500, 750, 1050, 1450, 1950, 2600, 3400] },
    then: 'build',
  },
  // The same for a run that starts further down the mountain: shorter, and already on its feet.
  dropin: {
    chords: list('G F E A7'), groove: 'step', bass: 'hold', low: 0.35, comp: 'sparse',
    need: { kick: NEVER, snare: NEVER, ghost: NEVER, hat: 0, brk: 0, open: NEVER, ride: NEVER, reese: NEVER, arp: NEVER },
    takes: [[{ score: DROPIN, on: 'bell', vel: 0.75 }]],
    lanes: { drum: [400, 650, 1100, 1900, 3200], pad: [700, 1100, 1700, 2500, 3400] },
    then: 'build',
  },
  // The bass climbs E, F#, G, A while the filter opens: every bar is a rung nearer the drop.
  build: {
    chords: list('E F G As'), groove: 'step', bass: 'long', low: 0.5, comp: 'fall',
    need: { kick: 0, snare: NEVER, ghost: 0, hat: 0, brk: 0, open: 0, ride: NEVER, reese: 0, arp: 0 },
    takes: [[]], lanes: { drum: [3200, 5000, 8000, 13000, 18000], pad: [2200, 2800, 3500, 4600, 6000] }, riser: 4, gap: true, then: null,
  },

  // On the way down: a groove for every kind of country, and a few to travel in.
  fall: {
    chords: list('G G F F E E As A7'), groove: 'step', bass: 'roll', comp: 'fall',
    takes: [
      [{ score: SLALOM, on: 'bell', vel: 0.85, from: 64 }],
      [{ score: SLALOM, on: 'bell', vel: 0.95 }, { score: SLALOM, on: 'pluck', vel: 0.5, need: 'dub' }],
      [{ score: SLALOM, on: 'pluck', vel: 0.8 }, { score: SLALOM, on: 'bell', vel: 0.8, from: 64, up: 12 }],
    ],
    drop: true,
  },
  sunrise: {
    chords: list('G G A A B B F2 Df'), groove: 'step', bass: 'long', comp: 'lift',
    takes: [
      [{ score: SUNRISE, on: 'voice', vel: 0.9 }],
      [{ score: SUNRISE, on: 'voice', vel: 0.9 }, { score: SUNRISE, on: 'bell', vel: 0.6, need: 'dub' }],
    ],
    need: { ride: 0.55, choir: 0.6 }, drop: true,
  },
  couloir: {
    chords: list('B B Gc Gc Ec Ec Fs F7'), groove: 'steep', bass: 'drive', comp: null,
    takes: [
      [{ score: ICEFALL, on: 'pluck', vel: 0.75 }],
      [{ score: ICEFALL, on: 'pluck', vel: 0.75 }, { score: ICEFALL, on: 'bell', vel: 0.5, up: 12, from: 64 }],
    ],
    need: { reese: 0.1, brk: 0.55, arp: NEVER }, dark: true, drop: true,
  },
  // From wall to wall: two chords swinging back and forth, and every swing goes higher.
  gully: {
    chords: list('G A G A B Ac B Ah'), groove: 'bounce', bass: 'hop', comp: 'swing', sway: 0.6,
    takes: [
      [{ score: PENDULUM, on: 'pluck', vel: 0.9, sway: 0.75 }],
      [{ score: PENDULUM, on: 'keys', vel: 0.8, sway: 0.6 }, { score: PENDULUM, on: 'bell', vel: 0.6, sway: 0.75, from: 64 }],
    ],
    need: { brk: 0.5, reese: 0.5, ghost: 0.2, arp: 0.62 }, grow: 0.3, riser: 2, drop: true,
  },
  // Never two bars on the same chord.
  boulders: {
    chords: list('E F G F E F Bl As'), groove: 'dodge', bass: 'dart', comp: 'dart',
    takes: [
      [{ score: ZIGZAG, on: 'pluck', vel: 0.85 }],
      [{ score: ZIGZAG, on: 'pluck', vel: 0.85, to: 64 }, { score: ZIGZAG, on: 'keys', vel: 0.85, from: 64 }],
    ],
    need: { brk: 0.4, reese: 0.5, arp: NEVER }, dark: true, drop: true,
  },
  glades: {
    chords: list('E A7 Dl Bl G F E As'), groove: 'weave', bass: 'walk', comp: 'glade',
    takes: [
      [{ score: GLADE, on: 'keys', vel: 0.9 }],
      [{ score: GLADE, on: 'keys', vel: 0.9, to: 64 }, { score: GLADE, on: 'bell', vel: 0.9, from: 64 }],
      [],
    ],
    need: { brk: 0.15, reese: 0.6 }, drop: true,
  },
  open: {
    chords: list('G G Dl Dl E E As A7'), groove: 'half', bass: 'half', comp: 'sparse',
    takes: [
      [{ score: SUNRISE, on: 'voice', vel: 0.55, down: 12, to: 32 }, { score: SLALOM, on: 'bell', vel: 0.7, from: 96 }],
      [{ score: SLALOM, on: 'bell', vel: 0.8, from: 64 }],
    ],
    need: { arp: 0.2, brk: 0.6, reese: 0.3 },
  },
  // Up to the mega jump: the bass walks up the scale and stops one step short of home.
  climb: {
    chords: list('E F G A B Ac Ah Ah'), groove: 'steep', bass: 'long', comp: 'fall',
    takes: [[{ score: RUNGS, on: 'pluck', vel: 0.8, at: 64 }, { score: RUNGS, on: 'bell', vel: 0.6, at: 64 }]],
    need: { reese: 0.2, arp: 0.3 }, riser: 8,
  },

  // The way home, after the mega jump: everything the song has, all at once.
  glory: {
    chords: list('G G A A B B F2 Df'), groove: 'step', bass: 'roll', comp: 'fall',
    takes: [[
      { score: SUNRISE, on: 'voice', vel: 1 }, { score: TOGETHER, on: 'bell', vel: 0.85 },
      { score: TOGETHER, on: 'pluck', vel: 0.5, need: 'dub' },
    ]],
    need: { ride: 0.4, choir: 0.4, arp: 0.4, reese: 0.2, open: 0.3 }, drop: true,
  },

  // After a crash: a held breath, then the kit comes back piece by piece.
  snowed: {
    chords: list('E E G G'), bass: 'hold', low: 0.35, need: { ...NODRUMS, reese: NEVER, arp: NEVER },
    takes: [[{ score: SLALOM, on: 'bell', vel: 0.5, at: -64 }]], frost: 0.5, loud: 1.3,
    lanes: { pad: [600, 700, 900, 1200, 1500] }, then: 'snowed',
  },
  dig: {
    chords: list('E F G As'), groove: 'step', bass: 'long', low: 0.6, comp: 'fall',
    need: { kick: 0, snare: 0, hat: 0, ghost: NEVER, brk: 0, open: NEVER, ride: NEVER, reese: NEVER, arp: NEVER },
    takes: [[]], lanes: { drum: [500, 1000, 2200, 5000, 14000], pad: [1200, 1700, 2400, 3400, 4500] }, riser: 2, gap: true, then: null,
  },

  // The finish line, and what is left of the song afterwards.
  summit: { chords: list('b6 b7'), bass: 'hold', need: { ...NODRUMS, reese: 0, arp: 0, choir: 0 }, takes: [[]], then: 'results' },
  results: {
    chords: list('Dh Dh B B Gh Gh Ah Ah D D F2 F2 G Gm D Ah'), groove: 'rest', bass: 'long', low: 0.7, comp: 'sparse',
    need: { hat: 0, kick: 0, rim: 0, ghost: NEVER, snare: NEVER, brk: NEVER, open: NEVER, ride: NEVER, reese: NEVER, arp: NEVER, choir: NEVER },
    takes: [[{ score: HOME, on: 'bell', vel: 0.8 }], [{ score: HOME, on: 'keys', vel: 0.8 }]], lanes: null, pad: 1.2, then: 'results',
  },
};

// Which grooves belong to which part of the mountain (names from course.js). The song follows the ride down.
const PLAYLIST = {
  'Bunny slope': ['fall', 'sunrise', 'fall', 'open'],
  'Summit bowl': ['fall', 'sunrise', 'fall', 'open'],
  'The gully': ['gully', 'sunrise', 'gully', 'open'],
  'Boulder field': ['boulders', 'fall', 'boulders', 'open'],
  Couloir: ['couloir', 'open', 'couloir', 'fall'],
  'The throat': ['boulders', 'couloir', 'boulders'], // left, right, left between the teeth, then straight down
  Glades: ['glades', 'open', 'fall', 'glades', 'sunrise'],
  'The creek': ['glades', 'open', 'glades'],
  Deadfall: ['glades', 'fall', 'glades'],
  'Big timber': ['glades', 'open', 'fall', 'glades', 'sunrise'],
  'Dark timber': ['glades', 'fall', 'open', 'glades'],
  'Left and right': ['boulders', 'glades', 'boulders', 'open'], // its bass darts from side to side
  Zigzag: ['boulders', 'couloir', 'boulders', 'fall'],
  'The roots': ['gully', 'open', 'gully'],
  'Root canal': ['gully', 'fall', 'gully'],
  Windfall: ['glades', 'fall', 'glades'],
  'Close timber': ['boulders', 'fall', 'glades', 'boulders'],
  'Breathing space': ['open', 'sunrise', 'open'],
  'The split': ['boulders', 'fall', 'boulders'],
  'The squeeze': ['boulders', 'couloir', 'boulders'],
  Matchsticks: ['couloir', 'boulders', 'couloir', 'boulders'],
  'Terrain park': ['sunrise', 'fall', 'open', 'couloir'],
  'Jib yard': ['couloir', 'fall', 'sunrise', 'open'],
  'The pipe': ['gully', 'open', 'gully'], // wall to wall, like the gully
  'The deck': ['sunrise', 'fall'],
  Superpipe: ['gully', 'couloir', 'gully', 'fall'], // the same swing, twice as wide
  'The bowl': ['open', 'boulders', 'sunrise'],
  'Rail garden': ['sunrise', 'couloir', 'open'],
  'Jump line': ['fall', 'couloir', 'gully', 'sunrise'],
  'The monster': ['climb', 'glory'],
  'Kicker line': ['couloir', 'sunrise', 'fall'],
  'The big one': ['climb', 'glory'],
  'The gap': ['climb', 'glory'],
  'Home run': ['glory'], // whatever happens there, it is the end of the story
  'The cloud': ['open', 'sunrise'],
  other: ['fall', 'sunrise', 'glades', 'open', 'sunrise', 'couloir'],
};

// All of that in one hand. The band plays whatever song it is given, so a station that brings the same things can take over at any
// bar line: see "A song" in stations.js for what each of them means, and what else there can be.
const SONG = {
  id: 'front', STEP, BAR, SWING, TICK: STEP, CHORDS, SECTIONS, PLAYLIST, GROOVES, FILLS, NUDGE, BASS, COMPS, NEED,
  HOME: 'G', RIPE: [3, 8], TURN: 4, KEY: [1, 2, 4, 6, 7, 9, 11], SHIFT: 0,
};
// The words a station's song is written in. It is only read when somebody first tunes in to it.
const WORDS = () => ({ note, hz, chord, tune, hits, kit, bass, list, NEED, NEVER, NODRUMS, shot, loop, pitched, choir, strike, vowel, SONG, strum, walk, pick, dB });
// Lines for one hand, a character a sixteenth: something is struck there, - holds it, . is a rest. In `strum` it says how hard, 1 to 9,
// in `walk` which step of the chord (see degreeOf), and in `pick` which note of the chord counting up, 0 to 9 and then a, b.
const hand = (s, read) => {
  const bars = s.split('|').map((b) => [...b.replace(/ /g, '')]), out = bars.map((b) => Array(b.length)); let last = null;
  bars.forEach((bar, b) => bar.forEach((c, i) => {
    if (c === '-') { if (last) last.len++; } else if (c === '.') last = null; else out[b][i] = last = { len: 1, ...read(c, i) };
  }));
  return out;
};
const beat = (i) => (i % 4 === 0 ? 1 : i % 2 === 0 ? 0.88 : 0.76);
const strum = (s) => hand(s, (c) => ({ v: c / 9 }));
const walk = (s) => hand(s, (d, i) => ({ d, v: beat(i) }));
const pick = (s) => hand(s, (c, i) => ({ d: parseInt(c, 12), v: beat(i) }));
const written = { [songLine('').id]: SONG };
// Most songs are in files of their own, so the page does not have to wait for them. This one fetches what is missing.
export async function readSong(id) {
  const line = songLine(id); if (written[line.id]) return written[line.id];
  const words = WORDS(), it = await line.write(words);
  return ready(line.id, it.default ? it.default(words) : it);
}
// A song that has been read, by its name or that of a station, which stands for the first one there.
export function songOf(id) {
  const line = songLine(id); if (written[line.id]) return written[line.id];
  const it = line.write(WORDS()); if (it.then) { it.catch(() => {}); throw new Error(`Nobody has read the song "${line.id}" yet, see readSong`); }
  return ready(line.id, it);
}
function ready(id, it) {
  if (written[id]) return written[id];
  const song = { TICK: 0, HOME: 'home', RIPE: [2, 4], TURN: 2, SHIFT: 0, NUDGE, ...it, id };
  song.STEP = 15 / song.BPM; song.BAR = 16 * song.STEP; song.SWING = (song.LAZY || 0) * song.STEP; song.SHUFFLE = (song.ROLL || 0) * song.STEP;
  // Chimes and calls want sixteenths of about a tenth of a second, whatever the song's own are.
  song.TICK = song.STEP / Math.max(1, Math.round(song.STEP / 0.08));
  song.NEED = { ...song.NEED }; for (const [name, part] of Object.entries(song.PARTS || {})) song.NEED[name] ??= part.need ?? 0;
  song.KEY ||= SONG.KEY.map((n) => (n + song.SHIFT + 12) % 12);
  // Chimes climb a chord step by step. The first song's have five notes in them, these three or four, and would be out of hearing in no time.
  for (const c of Object.values(song.CHORDS)) c.rungs = [...scaleOf(c, song)];
  return (written[id] = song);
}

// ================================================================================================
// 3. Samples
// ================================================================================================

// A few words for building sound out of oscillators, noise, filters and envelopes. The same words build
// the recipes below in an offline context and the mixer in the live one. Each takes the node it feeds
// as its last argument, so a patch reads from source to speaker, inside out.
class Patch {
  constructor(ctx, raw, seed = 1, live = false) { Object.assign(this, { ctx, raw, live, out: ctx.destination, at: 0, r: rng(seed) }); }

  // Envelopes and sweeps are lists of [seconds, value]. Falls are exponential, all the way down when the last
  // value is 0, because that is how struck things ring and die.
  curve(param, pts) {
    if (typeof pts === 'number') { param.value = pts; return; }
    param.setValueAtTime(pts[0][1], this.at + pts[0][0]);
    for (let i = 1; i < pts.length; i++) {
      const [t, v] = pts[i], was = pts[i - 1][1], at = this.at + t;
      if (v > 0 && was > 0) param.exponentialRampToValueAtTime(v, at);
      else if (v === 0 && was > 0 && i === pts.length - 1) {
        param.exponentialRampToValueAtTime(was * 0.002, at - 0.002); param.linearRampToValueAtTime(0, at);
      } else param.linearRampToValueAtTime(v, at);
    }
  }
  amp(a, to = this.out) { const g = this.ctx.createGain(); this.curve(g.gain, a); g.connect(to); return g; }
  filter(type, f, q, to = this.out, gain = 0) {
    const b = this.ctx.createBiquadFilter();
    b.type = type; b.Q.value = q; b.gain.value = gain; this.curve(b.frequency, f); b.connect(to);
    if (this.live) b.frequency.automationRate = 'k-rate'; // a third of the price, and nobody hears 3 ms steps
    return b;
  }
  lp(f, q, to) { return this.filter('lowpass', f, q, to); }
  hp(f, q, to) { return this.filter('highpass', f, q, to); }
  bp(f, q, to) { return this.filter('bandpass', f, q, to); }
  peak(f, q, gain, to) { return this.filter('peaking', f, q, to, gain); }
  pan(x, to = this.out) { const s = this.ctx.createStereoPanner(); s.pan.value = x; s.connect(to); return s; }

  run(src, a, to) { src.connect(this.amp(a, to)); if (typeof a !== 'number') src.stop(this.at + a.at(-1)[0]); return src; }
  osc(type, f, a, to, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.detune.value = detune; this.curve(o.frequency, f); o.start(this.at);
    return this.run(o, a, to);
  }
  noise(a, to, kind = 'white', rate = 1) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.raw[kind]; s.loop = true; s.playbackRate.value = rate; s.start(this.at, this.r() * s.buffer.duration);
    return this.run(s, a, to);
  }
  // Random wobble for a parameter: about 16 * rate changes a second.
  flutter(param, depth, rate = 1) { this.noise(depth, param, 'drift', rate); }
  fm(f, ratio, index, a, to) {
    const car = this.osc('sine', f, a, to), end = a.at(-1)[0];
    this.osc('sine', f * ratio, index.map(([t, i]) => [Math.min(t, end), i * f * ratio]), car.frequency);
  }
  // Six clashing squares: the old drum-machine recipe for brass.
  metal(f, a, to) {
    const g = this.amp(a, to), end = a.at(-1)[0];
    for (const k of [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523]) this.osc('square', f * k, [[0, 0.16], [end, 0.16]], g);
  }
  // The notes a solid thing gives off when it is rubbed or knocked: [frequency, q, level] each, all given the same `feed`.
  body(notes, to, feed, tune = 1) { for (const [f, q, a] of notes) feed(this.bp(f * tune, q, this.amp(a, to))); }

  shaper(fn, to = this.out, span = 1, over = 'none') {
    const w = this.ctx.createWaveShaper(), n = 2049, c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = fn((i / (n - 1) * 2 - 1) * span);
    w.curve = c; w.oversample = over; w.connect(to);
    return span === 1 ? w : this.amp(1 / span, w);
  }
  drive(k, to) { return this.shaper((x) => Math.tanh(x * k) / Math.tanh(k), to, 1, '4x'); }
  comp(threshold, knee, ratio, attack, release, to = this.out) {
    const c = this.ctx.createDynamicsCompressor();
    c.threshold.value = threshold; c.knee.value = knee; c.ratio.value = ratio; c.attack.value = attack; c.release.value = release;
    c.connect(to);
    return c;
  }
  // A short, dense room, for drums that should sound played rather than printed.
  room(seconds, to = this.out) {
    const n = seconds * this.ctx.sampleRate | 0, b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: this.ctx.sampleRate });
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (this.r() * 2 - 1) * Math.exp(-6 * i / n); }
    const v = this.ctx.createConvolver(); v.buffer = b; v.connect(to);
    return v;
  }
}

// Raw material every recipe shares.
function rawNoise(rate) {
  const r = rng(77), n = Math.floor(rate * 3), make = (len = n, sr = rate) => new AudioBuffer({ length: len, sampleRate: sr });
  const white = make(), pink = make(), crackle = make(), drift = make();
  const w = white.getChannelData(0), p = pink.getChannelData(0), c = crackle.getChannelData(0), d = drift.getChannelData(0);
  let a0 = 0, a1 = 0, a2 = 0;
  for (let i = 0; i < n; i++) {
    const x = w[i] = r() * 2 - 1;
    a0 = 0.99765 * a0 + x * 0.099046; a1 = 0.963 * a1 + x * 0.2965164; a2 = 0.57 * a2 + x * 1.0526913; // Paul Kellet's pink filter
    p[i] = (a0 + a1 + a2 + x * 0.1848) * 0.16;
  }
  // Snow, bark and gravel are thousands of tiny breaks, not a hiss.
  for (let i = 0; i < n; i += 1 + Math.floor(-Math.log(1 - r()) * rate / 900)) c[i] = (r() < 0.5 ? -1 : 1) * r() ** 3;
  // Slow random curve for wobble.
  const hop = Math.floor(rate / 16); let v0 = 0, v1 = 0;
  for (let i = 0; i < n; i++) {
    const k = i % hop, t = k / hop;
    if (k === 0) { v0 = v1; v1 = i + 2 * hop >= n ? 0 : r() * 2 - 1; }
    d[i] = v0 + (v1 - v0) * t * t * (3 - 2 * t);
  }
  return { white, pink, crackle, drift };
}

// In-place inverse FFT, no scaling.
function ifft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, wr = Math.cos(TAU / len), wi = Math.sin(TAU / len);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let a = i, b = i + half; a < i + half; a++, b++) {
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

// PADsynth, Nasca Octavian Paul's idea: draw every harmonic as a soft bump in the spectrum, give each bin
// a random phase and transform back. It sounds like an endless ensemble, and it loops without a seam because
// an inverse FFT is periodic by nature. Real and imaginary parts carry two signals, so one transform is stereo.
function ensemble(f0, { tone, cents, width }, seed) {
  const N = 1 << 16, rate = 24000, r = rng(seed), re = new Float64Array(N), im = new Float64Array(N), amp = new Float64Array(N / 2);
  for (let h = 1; h * f0 < rate * 0.45; h++) {
    const a = tone(h, h * f0);
    if (a < 1e-4) continue;
    const c = h * f0 * N / rate, s = Math.max(1.5, c * (2 ** (cents / 1200) - 1) * 0.5); // middle and spread, in bins
    const lo = Math.max(1, Math.floor(c - 4 * s)), hi = Math.min(N / 2 - 1, Math.ceil(c + 4 * s));
    for (let k = lo; k <= hi; k++) amp[k] += a / Math.sqrt(s) * Math.exp(-0.5 * ((k - c) / s) ** 2);
  }
  for (let k = 1; k < N / 2; k++) if (amp[k] > 1e-6) {
    const p = r() * TAU, q = r() * TAU, a = amp[k];
    const mr = Math.cos(p) * a, mi = Math.sin(p) * a, sr = Math.cos(q) * a * width, si = Math.sin(q) * a * width;
    const lr = mr + sr, li = mi + si, rr = mr - sr, ri = mi - si;
    re[k] = lr - ri; im[k] = li + rr; re[N - k] = lr + ri; im[N - k] = rr - li;
  }
  ifft(re, im);
  const b = new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: rate });
  b.getChannelData(0).set(re); b.getChannelData(1).set(im);
  return level(b, 0.2, true);
}

// Scale a buffer to a known peak, or a known RMS for things that go on and on.
function level(buf, to, rms) {
  let m = 0, n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) for (const x of buf.getChannelData(c)) if (rms) { m += x * x; n++; } else m = Math.max(m, Math.abs(x));
  const k = to / ((rms ? Math.sqrt(m / n) : m) || 1);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; }
  return buf;
}

// Kinds of recipe. Shots play once. Loops are rendered long and folded over their own tail.
const shot = (len, make, ch = 1) => ({ len, make, ch });
const loop = (len, make, ch = 2) => ({ len, make, ch, loop: true });
const pitched = (roots, len, make) => ({ roots, len, make, ch: 1 });
const choir = (roots, profile) => ({ roots, profile, loop: true });

const strike = (peak, len) => [[0, 0], [0.002, peak], [len, 0]];
const vowel = (f) => [[850, 330, 1], [1250, 260, 0.6], [2900, 500, 0.12]].reduce((v, [c, w, a]) => v + a * Math.exp(-(((f - c) / w) ** 2)), 0.05);

const RECIPES = {
  // ---- Instruments ----
  pad:   choir([55, 59, 62, 66, 69, 73, 76, 79], { cents: 34, width: 0.8, tone: (h, f) => h ** -1.15 * (h % 2 ? 1 : 0.8) / (1 + (f / 4200) ** 2) }),
  voice: choir([66, 71, 76, 81, 86], { cents: 20, width: 0.55, tone: (h, f) => h ** -0.7 * vowel(f) }), // almost singing "ah"
  glass: choir([74, 79, 85, 90], { cents: 9, width: 0.9, tone: (h) => [0, 1, 0.3, 0.32, 0.05, 0.12, 0.03, 0.05][h] || 0 }),

  // Ice bell: a soft fundamental with a few glassy partials that melt quickly, so it sparkles without ringing on in the ear's sore spot.
  bell: pitched([62, 69, 76, 83, 90], 1.8, (p, f) => {
    const soft = (r) => 1 / (1 + (f * r / 3600) ** 2);
    for (const [r, a, d] of [[1, 1, 1.75], [2, 0.4, 1], [3.01, 0.16, 0.5], [4.24, 0.2, 0.28], [5.43, 0.13, 0.16], [8.93, 0.06, 0.07]]) {
      p.osc('sine', f * r, strike(a * soft(r), d), p.out, 1.5); p.osc('sine', f * r, strike(a * soft(r) * 0.3, d * 0.8), p.out, -2);
    }
    p.noise([[0, 0], [0.001, 0.25], [0.012, 0]], p.bp(3000, 1));
  }),
  // Electric piano: FM at 1:1 for the body, a high tine that is gone in a blink. A late, mistuned copy on each side
  // makes it as wide as the valley, and since that is in the sample it costs nothing to play.
  keys: { ...pitched([50, 55, 60, 65, 70, 75, 80], 1.6, (p, f0) => {
    for (const [side, late, cents, gain] of [[0, 0, 0, 0.8], [-1, 0.0113, 5, 0.5], [1, 0.0171, -6, 0.5]]) {
      const f = f0 * 2 ** (cents / 1200);
      const out = p.lp(3400, 0.4, p.hp(140, 0.5, p.pan(side, p.amp(gain)))); // the high-pass is for the DC that 1:1 FM leaves behind
      p.at = late;
      p.fm(f, 1, [[0, 1.5], [0.18, 0.7], [1.5, 0.15]], [[0, 0], [0.003, 1], [0.3, 0.45], [1.55, 0]], out);
      p.fm(f, 2, [[0, 0.5], [0.4, 0.05]], [[0, 0], [0.003, 0.25], [0.9, 0]], out);
      p.fm(f, 14, [[0, 0.5], [0.06, 0.02]], [[0, 0], [0.001, 0.12], [0.16, 0]], out);
      p.at = 0;
    }
  }), ch: 2 },
  // The air between two gate poles, singing one note as you go through: a vibraphone bar with breath around it. A bar's second
  // mode is two octaves up, which is what tells it from a beep, and its shimmer keeps time with the song's eighths.
  chime: pitched([62, 69, 76, 83, 90], 1.5, (p, f) => {
    const soft = 1 / (1 + (f / 1500) ** 2), shimmer = p.amp(1);
    p.osc('sine', 1 / (2 * STEP), 0.14, shimmer.gain);
    for (const [a, cents] of [[0.8, 1], [0.2, -4]]) p.osc('sine', f, [[0, 0], [0.007, a], [0.3, a * 0.5], [1.45, 0]], shimmer, cents);
    p.osc('sine', f * 2, [[0, 0], [0.006, 0.12], [0.5, 0]], shimmer);
    p.osc('sine', f * 4, [[0, 0], [0.003, 0.2 * soft], [0.22, 0]]);
    for (const [k, a] of [[1, 1.5], [2, soft]]) p.noise([[0, 0], [0.03, a], [0.12, a * 0.35], [0.5, 0]], p.bp(f * k, 14), 'pink');
  }),
  // A horn, far enough away to be warm. Only a goal gets to use it.
  horn: pitched([52, 58, 64, 70, 76], 1.7, (p, f) => {
    const out = p.lp([[0, f * 1.5], [0.05, f * 6.5], [0.35, f * 4], [1.6, f * 1.6]], 0.7, p.hp(120, 0.5));
    const a = [[0, 0], [0.03, 1], [0.16, 0.72], [0.9, 0.5], [1.65, 0]];
    for (const cents of [-7, 0, 6]) p.osc('sawtooth', f, a, out, cents);
    p.noise([[0, 0], [0.012, 0.25], [0.07, 0]], p.bp(f * 2.5, 2, out)); // lips, just before the note speaks
  }),
  // Two saws behind a filter that snaps shut.
  pluck: pitched([62, 67, 72, 77, 82, 87, 92, 97], 0.42, (p, f) => {
    const out = p.lp([[0, 5200], [0.03, 2600], [0.15, 900], [0.4, 500]], 1.2, p.hp(160, 0.5));
    const a = [[0, 0], [0.003, 1], [0.08, 0.5], [0.4, 0]];
    p.osc('sawtooth', f, a, out, 7); p.osc('sawtooth', f, a, out, -7); p.osc('triangle', f, a, out);
  }),
  // Reese: detuned saws whose beating is an exact number of cycles in two bars, so the growl loops without a seam.
  reese: {
    roots: [40, 44, 48], len: 2 * BAR, ch: 2, loop: 'exact', make(p, f) {
      const T = 2 * BAR, cyc = Math.round(f * T), body = p.lp(2200, 0.5, p.drive(2.6, p.lp(3200, 0.5, p.hp(85, 0.6))));
      for (const [side, off] of [[-1, -3], [-1, 1], [-1, 4], [1, -4], [1, -1], [1, 3], [0, 0]]) {
        p.at = p.r() * 0.05; // staggered starts, or every saw would line up again at the loop point
        p.osc('sawtooth', (cyc + off) / T, 0.22, side ? p.pan(side * 0.8, body) : body);
      }
    },
  },

  // ---- Drums ----
  // The punch is at 80 to 120 Hz, above the sub: the two share the bottom instead of fighting for it.
  kick: shot(0.3, (p) => {
    const bus = p.drive(1.7);
    p.osc('sine', [[0, 480], [0.007, 225], [0.025, 118], [0.07, 82], [0.2, 58]], [[0, 0], [0.001, 1], [0.055, 0.85], [0.11, 0.36], [0.26, 0]], bus);
    p.noise([[0, 0], [0.0005, 0.55], [0.005, 0.1], [0.018, 0]], p.bp(3400, 0.5, bus));
  }),
  snare: shot(0.5, (p) => {
    const bus = p.hp(140, 0.6, p.drive(1.9)), wires = p.hp(1100, 0.5, p.lp(9500, 0.4, bus));
    p.osc('sine', [[0, 380], [0.01, 240], [0.12, 196]], [[0, 0], [0.001, 0.8], [0.03, 0.55], [0.16, 0]], bus);
    p.osc('triangle', [[0, 580], [0.008, 410], [0.09, 340]], [[0, 0], [0.001, 0.35], [0.08, 0]], bus);
    p.noise([[0, 0], [0.001, 2.6], [0.018, 1.3], [0.09, 0.7], [0.32, 0]], wires, 'pink');
    p.noise([[0, 0], [0.001, 0.5], [0.02, 0.2], [0.2, 0]], p.hp(4500, 0.5, wires));
    p.noise([[0, 0], [0.0004, 1.1], [0.01, 0.2], [0.035, 0]], p.bp(1800, 0.8, bus));
    p.noise([[0, 0], [0.004, 0.2], [0.45, 0]], p.bp(1500, 0.4, p.room(0.4, bus)));
  }, 2),
  ghost: shot(0.2, (p) => {
    p.osc('sine', [[0, 300], [0.012, 215], [0.1, 185]], [[0, 0], [0.002, 0.7], [0.07, 0]]);
    p.noise([[0, 0], [0.002, 0.6], [0.02, 0.25], [0.14, 0]], p.hp(1400, 0.5, p.lp(6500, 0.5)));
  }),
  rim: shot(0.14, (p) => {
    p.osc('triangle', [[0, 1750], [0.02, 1650]], strike(0.6, 0.035)); p.osc('sine', 520, strike(0.8, 0.05));
    p.noise(strike(0.3, 0.02), p.bp(2600, 1.2));
  }),
  // Cymbals are two different hisses around one clang, so they are wide without falling apart in mono.
  hat: { variants: 3, ...shot(0.08, (p) => {
    const out = p.hp(7200, 0.8, p.lp(14500, 0.4)), len = 0.045 + p.r() * 0.02;
    p.metal(p.r.range(380, 460), [[0, 0], [0.001, 0.7], [len * 0.8, 0]], out);
    for (const side of [-0.8, 0.8]) p.noise([[0, 0], [0.001, 0.7], [0.012, 0.3], [len, 0]], p.pan(side, out));
  }, 2) },
  open: shot(0.3, (p) => {
    const out = p.hp(6800, 0.7, p.lp(14000, 0.4));
    p.metal(415, [[0, 0], [0.002, 0.8], [0.08, 0.4], [0.26, 0]], out);
    for (const side of [-0.9, 0.9]) p.noise([[0, 0], [0.002, 0.6], [0.06, 0.35], [0.28, 0]], p.pan(side, out));
  }, 2),
  ride: shot(0.55, (p) => {
    const out = p.hp(5600, 0.6, p.lp(13000, 0.4));
    p.metal(530, [[0, 0], [0.001, 0.8], [0.05, 0.3], [0.54, 0]], p.pan(0.25, out));
    p.metal(551, [[0, 0], [0.001, 0.4], [0.05, 0.2], [0.5, 0]], p.pan(-0.5, out));
    for (const side of [-0.9, 0.9]) p.noise([[0, 0], [0.002, 0.25], [0.03, 0.09], [0.4, 0]], p.pan(side, out));
    p.osc('sine', 3120, strike(0.03, 0.3)); p.osc('sine', 4630, strike(0.02, 0.2));
  }, 2),
  crash: shot(2.4, (p) => {
    for (const side of [-0.8, 0.8]) {
      const out = p.hp(3600, 0.5, p.lp(12500, 0.4, p.pan(side)));
      p.noise([[0, 0], [0.003, 0.8], [0.2, 0.35], [2.3, 0]], out);
      p.metal(p.r.range(300, 340), [[0, 0], [0.003, 0.8], [0.3, 0.3], [1.9, 0]], out);
    }
  }, 2),
  // Two bars of a played break: its own small kit, in a room, squashed. It sits behind the clean drums as glue, and fills cut it up.
  brk: { len: 2 * BAR, ch: 2, make(p) {
    const out = p.hp(150, 0.6, p.lp(10500, 0.4)), squash = p.comp(-26, 8, 6, 0.004, 0.09, p.drive(1.6, out));
    const dry = p.amp(0.9, squash), wet = p.room(0.32, p.amp(0.10, squash));
    const both = p.amp(1, dry); both.connect(wet);
    const play = {
      K(v) {
        p.osc('sine', [[0, 190], [0.02, 95], [0.16, 58]], [[0, 0], [0.002, v], [0.05, v * 0.6], [0.17, 0]], both);
        p.noise([[0, 0], [0.001, v * 0.25], [0.015, 0]], p.bp(2200, 0.7, both));
      },
      S(v) {
        p.osc('triangle', [[0, 290], [0.015, 208], [0.12, 180]], [[0, 0], [0.002, v * 0.7], [0.12, 0]], both);
        p.noise([[0, 0], [0.001, v * 0.8], [0.03, v * 0.35], [0.2, 0]], p.hp(1300, 0.5, p.lp(3000 + 6000 * v, 0.5, both)));
      },
      H(v) { p.noise([[0, 0], [0.001, v * 0.5], [0.01, v * 0.2], [0.05 + v * 0.04, 0]], p.hp(6500, 0.7, both)); },
    };
    const part = kit({
      K: '9.7.......87.... | 8.6...3...8.....',
      S: '....9..2.3..9..4 | .2..9..3.2..8.35',
      H: '7.6.7.6.7.636.6. | 7.637.6.7.6.7.63',
    });
    for (const [k, v] of Object.entries(part)) v.forEach((x, i) => { if (x) { p.at = i * STEP + (i % 2 ? SWING : 0) + p.r() * 0.004; play[k](x ** 1.3); } });
  } },
  // Something large landing in deep snow, for drops.
  impact: shot(1.8, (p) => {
    const bus = p.drive(1.5);
    p.osc('sine', [[0, 150], [0.06, 66], [0.8, 36]], [[0, 0], [0.004, 1], [0.12, 0.7], [0.85, 0]], bus);
    for (const side of [-0.7, 0.7]) p.noise([[0, 0], [0.003, 0.6], [0.15, 0.2], [1.7, 0]], p.lp([[0, 5000], [0.3, 1200], [1.6, 300]], 0.5, p.pan(side, bus)));
  }, 2),

  // ---- Mountain: loops ----
  gale: loop(5, (p) => {
    const out = p.hp(38, 0.7);
    for (const side of [-1, 1]) { const g = p.amp(1, p.pan(side, out)); p.noise(1, g, 'pink'); p.flutter(g.gain, 0.3, 0.2); }
  }),
  // Powder: the softest sound in the game, a hush with grains in it.
  hiss: loop(3, (p) => {
    for (const side of [-0.8, 0.8]) {
      const g = p.amp(1, p.pan(side)); p.flutter(g.gain, 0.35, 0.7);
      p.noise(1, p.lp(1700, 0.4, p.hp(140, 0.5, g)), 'pink'); p.noise(2.2, p.bp(2100, 0.5, p.amp(0.5, g)), 'crackle', 0.8);
    }
  }),
  // Groomed: corduroy ripping under the edge.
  rip: loop(3, (p) => {
    for (const side of [-0.6, 0.6]) {
      const g = p.amp(0.8, p.pan(side)); p.flutter(g.gain, 0.4, 1.6);
      p.noise(0.8, p.bp(1200, 0.45, g)); p.noise(3, p.bp(1700, 0.6, g), 'crackle', 1.2); p.noise(1.1, p.bp(190, 0.7, g), 'pink');
    }
  }),
  // Ice: an edge skipping, forty small knocks a second.
  ice: loop(3, (p) => {
    for (const side of [-0.5, 0.5]) {
      const g = p.amp(0.5, p.pan(side)); p.flutter(g.gain, 0.5, 2.6);
      for (const [f, q, a] of [[620, 5, 2.6], [1080, 6, 2.2], [1650, 7, 1.5], [2350, 6, 0.6]]) p.noise(a * 3, p.bp(f, q, g), 'crackle', 0.55 + p.r() * 0.1);
      p.noise(0.4, p.bp(1700, 0.7, g)); p.noise(0.9, p.bp(210, 0.8, g), 'pink');
    }
  }),
  // Rails. Scrape noise and grit pushed through each thing's own resonances.
  steel: loop(2.5, (p) => {
    for (const side of [-0.5, 0.5]) {
      const g = p.amp(1, p.pan(side)); p.flutter(g.gain, 0.25, 1.4);
      const ring = [[392, 30, 1], [873, 45, 1.3], [1540, 55, 1], [2290, 60, 0.5], [3480, 60, 0.16]];
      p.body(ring, g, (b) => { p.noise(1.4, b); p.noise(5, b, 'crackle'); }, 1 + side * 0.004);
      p.noise(0.16, p.bp(1900, 0.6, g));
    }
  }),
  box: loop(2.5, (p) => {
    for (const side of [-0.5, 0.5]) {
      const g = p.amp(1, p.pan(side)); p.flutter(g.gain, 0.3, 1.2);
      p.body([[178, 5, 1.6], [330, 6, 1], [610, 3, 0.7]], g, (b) => { p.noise(0.7, b, 'pink'); p.noise(1.6, b, 'crackle', 0.6); });
      p.noise(0.4, p.bp(1050, 0.6, g));
    }
  }),
  log: loop(2.5, (p) => {
    for (const side of [-0.5, 0.5]) {
      const g = p.amp(1, p.pan(side)); p.flutter(g.gain, 0.4, 2);
      const hollow = [[112, 8, 2], [196, 9, 1.8], [305, 10, 1.3], [452, 9, 0.9], [760, 6, 0.5]];
      p.body(hollow, g, (b) => { p.noise(4, b, 'crackle', 0.35); p.noise(0.5, b, 'pink'); });
      p.noise(0.8, p.bp(1300, 0.7, g), 'crackle', 1.2);
    }
  }),
  roar: loop(3, (p) => {
    for (const side of [-0.8, 0.8]) {
      const g = p.amp(1, p.pan(side)); p.flutter(g.gain, 0.3, 2.4);
      p.noise(1.4, p.lp(420, 1.4, p.hp(70, 0.7, g)), 'pink'); p.noise(0.7, p.bp(900, 0.5, g), 'pink'); p.noise(0.14, p.bp(2400, 0.6, g));
    }
  }),

  // ---- Mountain: one-shots ----
  tick: shot(0.05, (p) => { p.osc('sine', [[0, 1480], [0.04, 1175]], strike(1, 0.045)); }),
  // Boots and bindings taking load: stick and slip, a slow saw knocking on leathery resonances.
  creak: shot(0.42, (p) => {
    const g = p.amp([[0, 0], [0.05, 0.8], [0.22, 0.5], [0.4, 0]]), saw = p.amp(1, p.bp(540, 6, g));
    saw.connect(p.bp(960, 8, g)); saw.connect(p.bp(1520, 9, p.amp(0.5, g)));
    p.osc('sawtooth', [[0, 34], [0.16, 58], [0.4, 41]], 0.8, saw); p.noise(0.1, p.bp(1200, 0.8, g));
  }),
  pop: shot(0.3, (p) => {
    p.osc('sine', [[0, 230], [0.025, 128], [0.18, 72]], [[0, 0], [0.002, 1], [0.05, 0.5], [0.2, 0]]);
    p.noise([[0, 0], [0.001, 0.9], [0.018, 0.25], [0.07, 0]], p.bp(720, 0.9));
    p.noise([[0, 0], [0.012, 0.22], [0.28, 0]], p.hp(1800, 0.5, p.lp(6000, 0.5)));
  }),
  lift: shot(1, (p) => {
    p.noise([[0, 0], [0.09, 1], [0.35, 0.35], [0.95, 0]], p.bp([[0, 240], [0.16, 950], [0.9, 380]], 0.8));
    p.noise([[0, 0], [0.12, 0.25], [0.6, 0]], p.bp([[0, 900], [0.2, 2600], [0.6, 1200]], 0.7));
  }),
  // Something solid going past your ear: the pitch falls through it, a push of air under it, needles flicking.
  pass: { variants: 2, ...shot(0.6, (p) => {
    p.noise([[0, 0], [0.028, 2.6], [0.1, 1.3], [0.58, 0]], p.bp([[0, 1300], [0.035, 1900], [0.14, 720], [0.5, 240]], 1.2));
    p.noise([[0, 0], [0.025, 1.1], [0.14, 0.4], [0.4, 0]], p.lp([[0, 700], [0.3, 180]], 0.9));
    p.osc('sine', [[0, 128], [0.12, 64], [0.3, 46]], [[0, 0], [0.02, 0.6], [0.1, 0.3], [0.34, 0]]);
    const needles = p.amp(0, p.hp(1500, 0.5, p.lp(4800, 0.5)));
    p.osc('square', [[0, 44], [0.3, 24]], [[0, 0], [0.004, 0.8], [0.05, 0.5], [0.3, 0]], needles.gain); p.noise(0.8, needles);
  }) },
  // The cloth of a gate, fluttering as you go by.
  flag: { variants: 2, ...shot(0.32, (p) => {
    const cloth = p.amp(0.4, p.hp(420, 0.5, p.bp([[0, 900], [0.05, 1500], [0.3, 700]], 0.6)));
    p.osc('triangle', [[0, 40], [0.3, 22]], [[0, 0], [0.004, 0.6], [0.31, 0.4]], cloth.gain);
    p.noise([[0, 0], [0.014, 1], [0.12, 0.45], [0.31, 0]], cloth);
  }) },
  glove: shot(0.2, (p) => {
    p.noise([[0, 0], [0.0015, 1.6], [0.016, 0.5], [0.07, 0]], p.bp(950, 0.7));
    p.osc('sine', [[0, 260], [0.03, 165]], [[0, 0], [0.002, 0.55], [0.06, 0]]);
    p.noise([[0, 0], [0.035, 0], [0.055, 1.6], [0.19, 0]], p.bp(2100, 0.6), 'crackle', 2); // and the fabric after it
  }),
  thump: shot(0.5, (p) => {
    const bus = p.drive(1.4);
    p.osc('sine', [[0, 150], [0.035, 78], [0.35, 42]], [[0, 0], [0.003, 1], [0.09, 0.6], [0.45, 0]], bus);
    p.noise([[0, 0], [0.003, 1.5], [0.07, 0.5], [0.32, 0]], p.lp([[0, 1500], [0.12, 340]], 0.6, bus));
  }),
  // Snow thrown up and falling back.
  burst: shot(1, (p) => {
    for (const side of [-0.7, 0.7]) {
      const out = p.pan(side);
      p.noise([[0, 0], [0.018, 1], [0.12, 0.42], [0.95, 0]], p.hp(300, 0.5, p.lp([[0, 3400], [0.4, 1500], [0.9, 800]], 0.5, out)));
      p.noise([[0, 0], [0.03, 1.6], [0.3, 0.7], [0.8, 0]], p.bp(2300, 0.5, out), 'crackle', 1.6);
    }
  }, 2),
  slap: shot(0.16, (p) => {
    p.osc('triangle', [[0, 340], [0.02, 255]], [[0, 0], [0.001, 0.8], [0.06, 0]]);
    p.noise([[0, 0], [0.001, 1], [0.012, 0.3], [0.05, 0]], p.bp(680, 1.1)); p.noise([[0, 0], [0.001, 0.3], [0.03, 0]], p.bp(1900, 0.8));
  }),
  // The perfect landing: a low note, tuned at play time to the root of the chord. Rendered at A1.
  boom: shot(1.1, (p) => {
    const bus = p.drive(1.5);
    p.osc('sine', [[0, 165], [0.05, 70], [0.12, 55], [1, 55]], [[0, 0], [0.003, 1], [0.12, 0.8], [1.05, 0]], bus);
    p.osc('sine', 110, [[0, 0], [0.004, 0.3], [0.5, 0]], bus);
  }),
  rattle: shot(0.5, (p) => {
    for (const [t, v] of [[0, 1], [0.052, 0.55], [0.1, 0.8], [0.143, 0.45], [0.182, 0.55], [0.24, 0.3], [0.31, 0.2]]) {
      p.at = t;
      p.noise([[0, 0], [0.001, v], [0.01, v * 0.3], [0.035, 0]], p.bp(p.r.range(520, 900), 2.2));
      p.osc('triangle', p.r.range(210, 320), [[0, 0], [0.001, v * 0.6], [0.04, 0]]);
    }
  }),
  // Branches: a handful of whips, then the snow they were holding.
  branch: { variants: 2, ...shot(1.3, (p) => {
    for (let i = 0; i < 9; i++) {
      p.at = i * 0.028 + p.r() * 0.02; const v = p.r.range(0.4, 1);
      p.noise([[0, 0], [0.008, v], [0.06, 0]], p.bp(p.r.range(1100, 2900), 1.2));
      p.osc('triangle', p.r.range(170, 420), [[0, 0], [0.001, v * 0.18], [0.03, 0]]);
    }
    p.at = 0; p.noise([[0, 0], [0.02, 1.4], [0.3, 0.2], [0.4, 0]], p.bp(1900, 0.7), 'crackle', 1.5);
    p.noise([[0, 0], [0.15, 0], [0.35, 0.22], [1.28, 0]], p.hp(900, 0.5, p.lp(3600, 0.5)));
  }) },
  thud: { variants: 2, ...shot(0.45, (p) => {
    const f = p.r.range(80, 100);
    p.osc('sine', [[0, f * 1.5], [0.03, f], [0.3, f * 0.5]], [[0, 0], [0.004, 1], [0.1, 0.45], [0.4, 0]]);
    p.noise([[0, 0], [0.004, 0.9], [0.06, 0.25], [0.25, 0]], p.lp([[0, 900], [0.2, 200]], 0.7));
  }) },
  // A padded pole. Foam gives way slowly, so the blow has no edge: a thump, and the air pressed out of the padding.
  foam: { variants: 2, ...shot(0.36, (p) => {
    const f = p.r.range(104, 118), pad = p.lp(1100, 0.5);
    p.osc('sine', [[0, f * 1.5], [0.05, f], [0.3, f * 0.6]], [[0, 0], [0.008, 0.6], [0.07, 0.3], [0.3, 0]], pad);
    p.noise([[0, 0], [0.012, 2.8], [0.06, 0.8], [0.34, 0]], p.lp([[0, 1000], [0.18, 300]], 0.6, p.hp(200, 0.5, pad)));
    p.noise([[0, 0], [0.009, 1.9], [0.05, 0.4], [0.16, 0]], p.bp(430, 0.9, pad));
  }) },
  // The wood behind the padding takes the load and says so: stick and slip again, like the boots, but slower and in a thick pole.
  grunt: { variants: 2, ...shot(0.32, (p) => {
    const g = p.amp([[0, 0], [0.025, 1], [0.12, 0.5], [0.3, 0]]), saw = (to) => p.osc('sawtooth', [[0, 36], [0.08, 58], [0.3, 38]], 0.8, to);
    p.body([[305, 8, 0.9], [480, 10, 1], [770, 9, 0.7]], g, saw, p.r.range(0.94, 1.06));
  }) },
  crack: shot(0.4, (p) => {
    for (const [t, v] of [[0, 1], [0.034, 0.6], [0.09, 0.35]]) {
      p.at = t;
      p.body([[430, 6, 2.2], [790, 7, 2.2], [1260, 6, 2.2]], p.out, (b) => p.noise([[0, 0], [0.001, v], [0.02, v * 0.3], [0.12, 0]], b));
      p.noise([[0, 0], [0.0005, v * 0.6], [0.012, 0]], p.bp(2400, 0.6));
    }
  }),
  clack: shot(0.3, (p) => {
    for (const [t, v] of [[0, 1], [0.06, 0.4]]) {
      p.at = t;
      for (const [f, d] of [[540, 0.09], [980, 0.06], [1570, 0.04], [2350, 0.025]]) p.osc('sine', f * (1 + t), strike(v * 0.5, d));
      p.noise(strike(v * 0.7, 0.02), p.bp(1700, 0.7));
    }
  }),
  // Board on a steel tube: the same notes the rail sings while you slide it, struck.
  clank: shot(0.7, (p) => {
    for (const [f, a, d] of [[392, 0.7, 0.6], [873, 0.6, 0.45], [1540, 0.3, 0.26], [2290, 0.12, 0.14]]) {
      p.osc('sine', f, strike(a, d)); p.osc('sine', f * 1.007, strike(a * 0.4, d * 0.8));
    }
    p.osc('sine', [[0, 190], [0.04, 120]], strike(0.8, 0.07)); p.noise([[0, 0], [0.0008, 0.9], [0.01, 0.2], [0.04, 0]], p.bp(1300, 0.7));
  }),
  ignite: shot(1, (p) => {
    p.noise([[0, 0], [0.02, 1], [0.2, 0.5], [0.95, 0]], p.lp([[0, 260], [0.12, 2600], [0.9, 500]], 1.6, p.hp(50, 0.6)), 'pink');
    p.osc('sine', [[0, 60], [0.12, 145], [0.6, 60]], [[0, 0], [0.01, 0.8], [0.2, 0.4], [0.7, 0]]);
  }),
  vent: shot(0.7, (p) => { p.noise([[0, 0], [0.01, 1], [0.2, 0.35], [0.65, 0]], p.bp([[0, 1700], [0.5, 320]], 0.8)); }),
  // Falling into the gap: the wind takes over and the ground arrives late.
  fall: shot(1.5, (p) => {
    p.noise([[0, 0], [0.5, 0.5], [1.1, 1], [1.16, 0]], p.bp([[0, 420], [1.1, 1500]], 1.1));
    p.at = 1.14; p.osc('sine', [[0, 90], [0.3, 38]], [[0, 0], [0.005, 1], [0.34, 0]]);
  }),

  // ---- Bears ----
  bearRoar: { variants: 2, ...shot(2, (p) => {
    const f = p.r.range(0.94, 1.06);
    throat(p, { f0: [[0, 62 * f], [0.16, 128 * f], [0.7, 112 * f], [1.3, 78 * f], [1.9, 46 * f]], a: [[0, 0], [0.05, 0.6], [0.18, 1], [0.95, 0.9], [1.5, 0.4], [1.95, 0]],
      open: [[0, 320], [0.2, 720], [0.9, 600], [1.9, 280]], rough: 0.75, air: 1.6 });
    p.osc('sine', [[0, 70], [0.2, 52], [1.4, 38]], [[0, 0], [0.08, 0.16], [0.8, 0.12], [1.5, 0]]); // the part you feel
  }) },
  bearGrowl: { variants: 3, ...shot(1.1, (p) => {
    const f = p.r.range(0.88, 1.12);
    throat(p, { f0: [[0, 48 * f], [0.3, 62 * f], [1, 42 * f]], a: [[0, 0], [0.12, 0.8], [0.45, 1], [1.05, 0]], open: [[0, 260], [0.4, 430], [1, 250]], rough: 0.95, air: 0.6 });
  }) },
  // Out through the nose: air, and lips that flap.
  bearSnort: { variants: 2, ...shot(0.5, (p) => {
    const flap = p.amp(0.55, p.hp(90, 0.6)); p.osc('triangle', [[0, 34], [0.4, 21]], [[0, 0.45], [0.45, 0.2]], flap.gain);
    p.noise([[0, 0], [0.015, 1], [0.1, 0.5], [0.45, 0]], p.bp([[0, 900], [0.4, 420]], 1.1, flap), 'pink'); p.noise([[0, 0], [0.01, 0.35], [0.2, 0]], p.bp(2300, 1.2, flap));
  }) },
  // Two quick breaths in, close by.
  bearSniff: { variants: 2, ...shot(0.7, (p) => { for (const t of [0, 0.3]) { p.at = t; p.noise([[0, 0], [0.09, 1], [0.2, 0]], p.bp([[0, 900], [0.2, 2100]], 1.6), 'pink'); } p.at = 0; }) },
  // Two hundred kilos on one foot, in snow.
  bearPaw: { variants: 4, ...shot(0.26, (p) => {
    p.osc('sine', [[0, 130 * p.r.range(0.9, 1.1)], [0.1, 58]], [[0, 0], [0.004, 0.6], [0.13, 0]]);
    p.noise([[0, 0], [0.012, 0.8], [0.08, 0.3], [0.24, 0]], p.bp(p.r.range(500, 800), 0.8), 'pink'); p.noise([[0, 0], [0.02, 1.4], [0.18, 0]], p.lp(2600, 0.5), 'crackle');
  }) },

  // ---- The avalanche ----
  // Three loops of lengths that never line up, one for each distance. Everything low is pressed through a soft ceiling, which gives it overtones: a phone
  // plays nothing below 200 Hz, and the ear puts the bottom back by itself.
  rumble: loop(7, (p) => {
    for (const side of [-0.7, 0.7]) {
      const g = p.amp(1, p.pan(side)), hot = p.drive(3, p.hp(48, 0.7, p.lp(700, 0.5, g))), mass = p.amp(1.5, hot);
      p.noise(1.5, p.lp(75, 1.1, mass), 'pink'); p.noise(0.7, p.bp(135, 0.9, mass), 'pink'); p.flutter(mass.gain, 0.9, 0.35); p.flutter(g.gain, 0.4, 0.12);
      p.body([[58, 3, 3], [96, 3, 2.6], [170, 3, 2.2], [290, 3, 1.5]], hot, (b) => p.noise(5, b, 'crackle', 0.03 + p.r() * 0.01)); // what tumbles in it
    }
  }),
  churn: loop(5.3, (p) => {
    for (const side of [-0.8, 0.8]) {
      const g = p.amp(1, p.pan(side)), hot = p.drive(1.6, g), roll = p.amp(1, hot), grit = p.amp(0.7, hot); p.flutter(roll.gain, 0.5, 0.5); p.flutter(grit.gain, 0.6, 1.1);
      p.noise(1.3, p.bp(260, 0.5, roll), 'pink'); p.noise(1, p.bp(620, 0.5, roll), 'pink'); p.noise(0.5, p.bp(1700, 0.5, grit), 'pink'); p.noise(0.16, p.bp(3600, 0.5, grit));
      p.noise(2.6, p.bp(480, 0.8, grit), 'crackle', 0.12); p.noise(1.6, p.bp(1200, 0.7, grit), 'crackle', 0.4);
    }
  }),
  // The powder on top: air torn to pieces.
  spray: loop(4.1, (p) => {
    for (const side of [-0.9, 0.9]) {
      const g = p.amp(0.8, p.pan(side)), out = p.lp(9000, 0.4, g); p.flutter(g.gain, 0.55, 0.9);
      const torn = p.amp(0.6, out); p.flutter(torn.gain, 0.8, 2.2);
      p.noise(0.7, p.bp(2600, 0.5, torn)); p.noise(0.4, p.hp(3800, 0.5, torn)); p.noise(1.8, p.bp(3100, 0.5, out), 'crackle', 1.7); p.noise(0.5, p.bp(1500, 0.6, out), 'pink');
    }
  }),
  // The slope settles: a wide soft blow with no edge to it, that is felt before it is heard.
  whumpf: shot(2.6, (p) => {
    const bus = p.drive(2);
    p.osc('sine', [[0, 104], [0.1, 60], [0.5, 42], [2.2, 33]], [[0, 0], [0.022, 0.8], [0.22, 0.42], [0.8, 0.14], [2.4, 0]], bus);
    p.osc('triangle', [[0, 290], [0.1, 185], [0.6, 118]], [[0, 0], [0.018, 0.7], [0.25, 0.42], [1.2, 0]], bus);
    for (const side of [-0.8, 0.8]) p.noise([[0, 0], [0.024, 2.4], [0.16, 1.1], [0.9, 0.35], [2.5, 0]], p.lp([[0, 1300], [0.12, 700], [1, 340], [2.4, 160]], 0.6, p.pan(side, bus)), 'pink');
  }, 2),
  // And cracks, from one side to the other, faster and faster.
  split: shot(2.1, (p) => {
    for (let i = 0; i < 24; i++) {
      const x = i / 23, v = (1 - 0.5 * x) * p.r.range(0.25, 1); p.at = 1.25 * x ** 0.72 + p.r() * 0.05; const to = p.pan(clamp(-0.95 + 1.9 * x + p.r.range(-0.1, 0.1), -1, 1)), f = p.r.range(0.75, 1.3);
      p.body([[430, 2.5, 1.6], [900, 3, 1.6], [1750, 3, 1.5]], to, (b) => p.noise([[0, 0], [0.001, v], [0.018, v * 0.3], [0.11, 0]], b), f);
      p.noise([[0, 0], [0.0005, v * 0.5], [0.012, 0]], p.bp(3000, 0.6, to)); p.osc('triangle', [[0, 240 * f], [0.05, 130 * f]], [[0, 0], [0.001, v * 0.16], [0.05, 0]], to);
    }
    p.at = 0;
    for (const [side, from, top, to] of [[-0.9, 0.02, 0.12, 0.8], [0, 0.2, 0.55, 1.3], [0.9, 0.5, 1.0, 2]]) p.noise([[0, 0], [from, 0.02], [top, 1.5], [to, 0]], p.bp([[0, 2300], [1.4, 1100]], 0.6, p.pan(side)), 'crackle', 1.3);
  }, 2),
  // A trunk that gives way: a few fibres first, then all of them, then the crown comes down.
  snap: { variants: 3, ...shot(1.7, (p) => {
    const f = p.r.range(0.8, 1.2), at = p.r.range(0.1, 0.2);
    for (const [t, v] of [[0, 0.25], [at * 0.55, 0.35], [at, 1], [at + 0.03, 0.75], [at + 0.085, 0.45], [at + 0.17, 0.25]]) {
      p.at = t; p.body([[300, 3, 2], [580, 3.5, 2.2], [1120, 3.5, 2.2], [2100, 3, 1.5]], p.out, (b) => p.noise([[0, 0], [0.001, v], [0.022, v * 0.35], [0.16, 0]], b), f);
      if (v > 0.7) p.osc('triangle', [[0, 210 * f], [0.06, 105 * f]], [[0, 0], [0.001, v * 0.35], [0.12, 0]]);
    }
    p.at = at; p.noise([[0, 0], [0.2, 0.1], [0.55, 0.42], [1.3, 0]], p.hp(420, 0.5, p.lp([[0, 1500], [0.6, 2900], [1.3, 900]], 0.5))); p.noise([[0, 0], [0.25, 0.3], [0.7, 0.9], [1.3, 0]], p.bp(1500, 0.6), 'crackle', 0.9);
  }) },
  // A block the size of a car, that lands and goes on.
  block: { variants: 3, ...shot(1.1, (p) => {
    const bus = p.drive(2.2), f = p.r.range(0.85, 1.15), again = p.r.range(0.24, 0.42);
    for (const [t, v] of [[0, 1], [again, 0.45]]) {
      p.at = t; p.osc('sine', [[0, 125 * f], [0.05, 66 * f], [0.4, 44 * f]], [[0, 0], [0.006, v * 0.7], [0.1, v * 0.25], [0.4, 0]], bus); p.osc('triangle', [[0, 270 * f], [0.05, 150 * f], [0.3, 110 * f]], [[0, 0], [0.004, v * 0.4], [0.22, 0]], bus);
      p.noise([[0, 0], [0.005, v * 2], [0.09, v * 0.8], [0.6, 0]], p.lp([[0, 1500], [0.2, 420], [0.5, 200]], 0.6, bus), 'pink'); p.noise([[0, 0], [0.02, v * 1.4], [0.35, 0]], p.bp(900, 0.6, bus), 'crackle', 0.7);
    }
  }) },
  // It closes over them: all of it at once, and then it goes under.
  swallow: shot(1.7, (p) => {
    const bus = p.drive(1.6); p.osc('sine', [[0, 88], [0.3, 52], [1.3, 32]], [[0, 0], [0.05, 0.9], [0.5, 0.6], [1.6, 0]], bus); p.osc('triangle', [[0, 180], [0.4, 105], [1, 80]], [[0, 0], [0.04, 0.4], [0.8, 0]], bus);
    for (const side of [-0.85, 0.85]) {
      const to = p.lp([[0, 2600], [0.16, 7000], [0.5, 2400], [0.95, 320], [1.6, 120]], 0.6, p.pan(side, bus));
      p.noise([[0, 0], [0.12, 1], [0.5, 0.7], [1.6, 0]], to); p.noise([[0, 0], [0.08, 2.4], [0.6, 1.2], [1.2, 0]], to, 'crackle', 0.8);
    }
  }, 2),
  // From inside: a heart, and somebody who gets air again.
  heart: shot(0.75, (p) => {
    const bus = p.drive(2, p.lp(520, 0.6));
    for (const [t, v, f] of [[0, 1, 1], [0.27, 0.62, 1.16]]) { p.at = t; p.osc('sine', [[0, 98 * f], [0.05, 62 * f], [0.2, 48 * f]], [[0, 0], [0.012, v], [0.07, v * 0.5], [0.24, 0]], bus); p.osc('triangle', [[0, 200 * f], [0.05, 135 * f]], [[0, 0], [0.01, v * 0.35], [0.1, 0]], bus); }
  }),
  gasp: shot(2.3, (p) => {
    for (const [f, q, a] of [[720, 3, 1], [1500, 4, 0.7], [2700, 3, 0.3]]) {
      p.noise([[0, 0], [0.09, 0.35], [0.42, 1.4], [0.6, 0]], p.bp([[0, f * 0.8], [0.45, f * 1.25]], q, p.amp(a)), 'pink'); // in, all at once
      p.noise([[0, 0], [0.95, 0], [1.1, 0.6], [1.45, 0.3], [2.2, 0]], p.bp([[0, f], [1, f], [2.1, f * 0.62]], q, p.amp(a)), 'pink'); // and out
    }
  }),
  // It falls back: the air it was pushing goes past and is gone.
  letgo: shot(2, (p) => {
    for (const side of [-0.85, 0.85]) p.noise([[0, 0], [0.22 + 0.06 * side, 1], [0.7, 0.4], [1.9, 0]], p.bp([[0, 520], [0.24, 1500], [1.1, 480], [1.9, 220]], 0.7, p.pan(side)), 'pink');
    p.osc('sine', [[0, 147], [1.6, 110]], [[0, 0], [0.3, 0.28], [1.7, 0]]); p.osc('sine', [[0, 220], [1.4, 165]], [[0, 0], [0.25, 0.12], [1.2, 0]]);
  }, 2),
};
// A big animal's voice: a low note whose folds never quite agree, so that every other beat comes out weaker and it rattles, pressed through
// a mouth that opens and shuts. `rough` is how much it rattles, `air` how much is breath, `open` where the lowest ring of the mouth lies.
function throat(p, { f0, a, open, rough, air }) {
  const end = a.at(-1)[0], out = p.drive(2.6, p.lp(4200, 0.5, p.hp(130, 0.7))), body = p.amp(a, out), rattle = p.amp(1 - rough * 0.5, body), of = (k) => f0.map(([t, v]) => [t, v * k]);
  p.osc('sawtooth', of(0.5), [[0, rough * 0.5], [end, rough * 0.5]], rattle.gain); p.osc('sine', of(0.27), [[0, rough * 0.3], [end, rough * 0.3]], rattle.gain); p.flutter(rattle.gain, rough * 0.35, 2);
  for (const [k, q, g] of [[1, 2.6, 2.4], [1.85, 3.2, 2], [3.7, 4, 1.3]]) {
    const ring = p.bp(open.map(([t, v]) => [t, v * k]), q, p.amp(g, rattle));
    for (const cents of [-22, 0, 31]) { const o = p.osc('sawtooth', f0, [[0, 0.5], [end, 0.5]], ring, cents); p.flutter(o.detune, 120, 2.5); }
    p.noise([[0, air], [end, air]], ring, 'pink');
  }
  p.osc('triangle', f0, [[0, 0.14], [end, 0.14]], rattle);
}

const seedOf = (name) => { let h = 7; for (const c of name) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

class Bank {
  constructor(rate) { this.rate = rate; this.raw = rawNoise(rate); this.got = {}; this.turn = {}; this.since = this.gap = 0; this.making = {}; this.owned = {}; this.wanted = new Set(); }

  // Rendered on the browser's own threads, a few at a time, in the order given, until `going` says that nobody is waiting for them any more.
  async load(names, recipes = RECIPES, { gently = false, hands = gently ? 2 : 3, going = () => true } = {}) {
    const queue = [...names], worker = async () => {
      while (queue.length && going()) {
        const n = queue.shift(); if (this.got[n]) continue;
        await (this.making[n] ||= this.cook(n, recipes[n], gently).then((all) => { this.got[n] = all; }).finally(() => { delete this.making[n]; }));
      }
    };
    await Promise.all(Array.from({ length: hands }, worker));
  }
  // What a song brings along, by the names its recordings go by. A thing recorded for one song of a band is there for all of them. Whatever is
  // struck as a whole chord is recorded as one, 'chug Em', 'chug G' and so on for the chords of every section that asks for it, and what
  // counts there are the notes, since two songs may well call the same chord by different names.
  list(song) {
    const all = {}, band = song.BAND || song.id; song.OWN = {};
    for (const [name, spec] of Object.entries(song.RECIPES || {})) {
      if (!spec.strum) { all[song.OWN[name] = `${band}.${name}`] = spec; continue; }
      const users = Object.values(song.SECTIONS).filter((s) => s.parts?.some((p) => song.PARTS[p].chord && song.PARTS[p].on === name));
      for (const id of new Set(users.flatMap((s) => s.chords))) {
        const c = song.CHORDS[id];
        all[song.OWN[`${name} ${id}`] = `${band}.${name} ${c.bass}/${c.five} ${c.pad}`] = { ...spec, seed: `${band}.${name} ${id}`, make: (p) => spec.make(p, c) };
      }
    }
    return all;
  }
  // Has it made, unless somebody else has already. Says whether everything is there now, which it is not if nobody waited for the end of it.
  async own(song, how) {
    const all = this.list(song), names = Object.keys(all);
    for (const n of names) this.owned[n] = true;
    this.wanted.add(names); await this.load(names, all, { gently: true, ...how }).finally(() => this.wanted.delete(names));
    return names.every((n) => this.got[n]);
  }
  has(song) { return Object.keys(this.list(song)).every((n) => this.got[n]); }
  size(names = Object.keys(this.got)) { return names.reduce((sum, n) => sum + (this.got[n] || []).reduce((s, { buf: b }) => s + b.length * b.numberOfChannels * 4, 0), 0); }
  // Lets go of what is not needed. The first two songs of the list, the one that is on and the one that comes next, stay whatever they take, the
  // rest for as long as there is room for them, in bytes. What a song is just being made with stays as well: somebody is waiting for the whole of it.
  keep(songs, room) {
    const stay = new Set(); let sum = 0;
    for (const [i, song] of songs.entries()) {
      const more = Object.keys(this.list(song)).filter((n) => !stay.has(n)), size = this.size(more);
      if (i > 1 && sum + size > room) break;
      for (const n of more) stay.add(n); sum += size;
    }
    for (const names of this.wanted) for (const n of names) stay.add(n);
    for (const n of Object.keys(this.owned)) if (!stay.has(n) && !this.making[n]) { delete this.got[n]; delete this.owned[n]; }
    return sum;
  }
  async cook(name, spec, gently) {
    const seed = seedOf(spec.seed || name), takes = [];
    if (spec.profile) {
      for (const root of spec.roots) {
        takes.push({ root, loop: true, buf: ensemble(hz(root), spec.profile, seed + root) });
        await this.breathe();
      }
      return takes;
    }
    if (gently) { // somebody is riding meanwhile: one after the other, with room for the picture in between, and never more than two on the way
      for (const [i, root] of (spec.roots || Array(spec.variants || 1).fill(0)).entries()) {
        await this.breathe();
        takes.push({ root, loop: !!spec.loop, buf: await this.render(spec, seed + (spec.roots ? root : i), spec.roots && hz(root), true) });
      }
      return takes;
    }
    if (spec.roots) return Promise.all(spec.roots.map(async (root) => ({ root, loop: !!spec.loop, buf: await this.render(spec, seed + root, hz(root)) })));
    for (let i = 0; i < (spec.variants || 1); i++) takes.push({ root: 0, loop: !!spec.loop, buf: await this.render(spec, seed + i) });
    return takes;
  }
  // Ensembles are made on the main thread, so let the page draw in between. On a slow page every breath costs a whole
  // frame, so there they come further apart, or it would be a long wait for the music.
  async breathe() {
    const now = performance.now();
    if (now - this.since < this.gap / 4) return;
    await new Promise((ok) => setTimeout(ok));
    this.since = performance.now(); this.gap = this.since - now;
  }
  async render({ len, ch, make, loop }, seed, f, gently) {
    const { rate } = this, n = Math.round(len * rate), fold = loop === 'exact' ? n : loop ? Math.round(0.4 * rate) : 0;
    const c = new OfflineAudioContext(ch, n + fold, rate);
    const p = new Patch(c, this.raw, seed); if (gently) p.later = [];
    make(p, f);
    for (const string of p.later || []) { await this.breathe(); string(); } // a chord is six of them, too much for one go
    const raw = await c.startRendering();
    if (!loop) return level(raw, 0.9);
    // Exact loops keep the second lap, once filters have settled. Noise folds its tail over its head at equal power.
    const out = new AudioBuffer({ length: n, numberOfChannels: ch, sampleRate: rate });
    for (let k = 0; k < ch; k++) {
      const a = raw.getChannelData(k), d = out.getChannelData(k);
      if (loop === 'exact') d.set(a.subarray(n));
      else {
        d.set(a.subarray(0, n));
        for (let i = 0; i < fold; i++) { const x = i / fold * TAU / 4; d[i] = a[i] * Math.sin(x) + a[n + i] * Math.cos(x); }
      }
    }
    return level(out, 0.2, true);
  }
  // Chords that are always struck together are baked together, so a stab costs one voice instead of four.
  async stabs() {
    for (const id of new Set(Object.values(SECTIONS).flatMap((s) => (s.comp ? s.chords : [])))) {
      const make = (p) => CHORDS[id].pad.slice(1).forEach((m, i) => {
        const s = this.take('keys', m), b = p.ctx.createBufferSource();
        b.buffer = s.buf; b.playbackRate.value = 2 ** ((m - s.root) / 12); b.connect(p.out); b.start(i * 0.004); // a hair of a strum
      });
      this.got['stab ' + id] = [{ root: 0, buf: await this.render({ len: 0.5, ch: 2, make }, 1) }];
    }
  }
  // Round-robin through variants, or the nearest root for pitched things.
  take(name, midi) {
    const all = this.got[name];
    if (!all) return null;
    if (midi === undefined) return all[(this.turn[name] = (this.turn[name] | 0) + 1) % all.length];
    let best = all[0];
    for (const s of all) if (Math.abs(s.root - midi) < Math.abs(best.root - midi)) best = s;
    return best;
  }
}

// ================================================================================================
// 4. Mixer
// ================================================================================================

// Fader positions in dB, set by measuring rendered stems.
const FADER = {
  kick: -8, snare: -9, ghost: -16, rim: -15, hat: -13, open: -13, ride: -16, crash: -15, brk: -12, impact: -9,
  sub: -12, reese: -9, pad: -11, comp: -13, bell: -14, pluck: -17, voice: -13, arp: -19, halo: -17,
  wind: -11, board: -7, grind: -9, boost: -12, shots: -7, sting: -14, line: -13, breath: -13, ui: -16,
  slide: -4, tumble: -6, inside: -13,
};

// The hall. A short generated burst of noise smears every sound into a cloud, then eight delay lines that all
// feed each other keep the cloud in the air. One long impulse response would cost four times as much, and this
// way the decay is a knob: in a big jump the valley simply gets longer.
class Hall {
  constructor(p, to) {
    const { ctx } = p, rate = ctx.sampleRate, n = Math.floor(rate * 0.085), r = rng(31);
    const burst = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: rate });
    for (let c = 0; c < 2; c++) {
      const d = burst.getChannelData(c);
      for (let i = 0; i < n; i++) { const x = i / n; d[i] = (r() * 2 - 1) * Math.min(1, x * 9) * (1 - x) ** 1.5 * (r() < 0.25 + x ? 1 : 0.15); }
    }
    this.out = p.amp(1, to);
    const cloud = ctx.createConvolver(), split = ctx.createChannelSplitter(2), out = ctx.createChannelMerger(2), mix = ctx.createGain();
    mix.gain.value = -2 / 8; cloud.buffer = burst; cloud.connect(split); cloud.connect(p.amp(0.5, this.out)); out.connect(this.out);
    this.in = p.hp(170, 0.5, cloud);
    // Half of the lines drift, some up while others go down, so the tail never settles into ringing at one pitch.
    const lfo = ctx.createOscillator(), sway = [0.0006, -0.0005].map((x) => { const g = ctx.createGain(); g.gain.value = x; lfo.connect(g); return g; });
    lfo.frequency.value = 0.37; lfo.start();
    this.lines = [41.3, 47.9, 53.7, 61.1, 68.3, 76.9, 84.7, 93.1].map((ms, i) => {
      const s = ms / 1000, d = ctx.createDelay(0.2), damp = ctx.createIIRFilter([0.62], [1, -0.38]), g = ctx.createGain();
      d.delayTime.value = s; split.connect(d, i % 2); d.connect(damp); damp.connect(g);
      g.connect(d); g.connect(mix); mix.connect(d); g.connect(out, 0, i % 2); // Householder feedback: lossless apart from g
      if (i % 2 === 0) sway[i / 2 % 2].connect(d.delayTime);
      return { g: g.gain, s };
    });
    for (const l of this.lines) l.g.value = 10 ** (-3 * l.s / 2.6);
  }
  decay(seconds, t, tc) { for (const l of this.lines) l.g.setTargetAtTime(10 ** (-3 * l.s / seconds), t, tc); }
}

// Smooth control for per-frame values: only talks to the audio thread when something has really moved.
class Knob {
  constructor(ctx, param, tc = 0.05) { this.ctx = ctx; this.p = param; this.tc = tc; this.v = param.value; }
  set(v, tc = this.tc) {
    if (Math.abs(v - this.v) <= 0.004 * Math.abs(this.v) + 1e-5) return;
    this.v = v; this.p.setTargetAtTime(v, this.ctx.currentTime, tc);
  }
}

class Mixer {
  constructor(ctx, raw) {
    this.ctx = ctx;
    const p = this.p = new Patch(ctx, raw, 1, true), at = (name, to) => p.amp(dB(FADER[name]), to), knob = (n, tc) => new Knob(ctx, n, tc);

    // Master: glue, limiter, then a soft ceiling at -1.2 dBFS that nothing gets past.
    // Compressor nodes add make-up gain of their own; the trims take it back out.
    this.out = p.amp(1);
    const knee = 0.62, top = 0.87, bend = (a) => (a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
    const ceiling = p.shaper((x) => Math.sign(x) * bend(Math.abs(x)), this.out, 2);
    const limit = p.comp(-7, 0, 20, 0.001, 0.07, p.amp(dB(-1.2), ceiling));
    this.master = p.comp(-17, 10, 2, 0.018, 0.2, p.amp(dB(-3.2), limit));
    this.talk = p.amp(1, limit); // what people say to each other (voice.js): past the glue, or every word would pull at the music
    this.mute = knob(this.out.gain, 0.015);

    // Group volumes. The sends have their own, so turning the music down takes its tails with it.
    // All of the world, music included, comes through a layer of snow, which is wide open as long as nobody lies under it. What is heard inside of the helmet
    // does not, nor do the buttons.
    this.sky = ctx.sampleRate / 2; const over = p.lp(this.sky, 0.5, p.amp(1, this.master)), loud = p.amp(1, over); this.over = [knob(over.frequency, 0.05), knob(loud.gain, 0.05)];
    const yields = p.amp(1, loud); this.yields = knob(yields.gain, 0.5); // the music steps back from a wall of snow
    this.music = p.amp(1, yields); this.sfx = p.amp(1, loud); this.inner = p.amp(1, this.master);
    this.hall = new Hall(p, loud); this.verb = this.hall.in;
    this.echoes = p.amp(0.8, loud); this.echoes2 = p.amp(0.25, this.verb);
    this.mVerb = p.amp(1, this.verb); this.sVerb = p.amp(1, this.verb); this.sEcho = p.amp(1); this.sEcho.disconnect();
    this.wash = p.amp(1, this.mVerb); // opens up when the rider does

    // Music: everything with weight goes through `tape` (which can grind to a halt) and `lid` (which shuts in the air).
    this.stage = p.amp(1, this.music);
    const lid2 = p.lp(20000, 0.5, this.stage), lid1 = this.lid = p.lp(20000, 0.7, lid2);
    this.lids = [lid1.frequency, lid2.frequency];
    this.radio = p.amp(1, this.master); // the hiss between two stations
    this.gone = []; this.much = 1; // desks that still ring, and how loud the music is
    this.desk(SONG);
    this.hill();
  }

  // The channels a song is played on. One that comes on brings a desk of its own, and the one before it is taken down: at once, or, if there
  // are any seconds to `fade`, it falls silent from `t` on and goes when its last echo has died away. Then it opens at `t` too.
  desk(song, t = 0, fade = 0) {
    const { ctx, p } = this, fader = { ...FADER, ...song.FADER }, at = (name, to) => p.amp(dB(fader[name]), to);
    if (this.level) {
      const { level, sub, ways, motors, mEcho } = this;
      this.gone.push({ ways, motors, mEcho, end: fade ? t + fade + 6 : 0 });
      if (fade) { sub.gain.setTargetAtTime(0, t - 0.004, 0.002); level.gain.cancelScheduledValues(t); level.gain.setTargetAtTime(0, t, fade / 5); } else this.clear(0);
    }
    this.motors = []; this.answer((song.ECHO || 3) * song.STEP);
    this.level = p.amp(1, song.GAIN ? p.amp(dB(song.GAIN), this.lid) : this.lid);
    if (fade) { this.level.gain.value = 0; this.level.gain.setValueAtTime(1, t); }
    this.tape = ctx.createDelay(1); this.tape.connect(song.WOW ? this.wow(song.WOW) : this.level);
    this.drumCut = p.lp(18000, 0.6, this.tape);
    this.drums = p.amp(1, this.drumCut);
    for (const k of ['kick', 'snare', 'ghost', 'rim', 'hat', 'open', 'ride', 'crash', 'brk', 'impact']) this[k] = at(k, this.drums);
    this.duckBass = p.amp(1, this.tape); this.duckPad = p.amp(1, this.tape);
    this.sub = at('sub', this.duckBass);
    this.reeseCut = this.reese = p.lp(500, 1.1, at('reese', this.duckBass));
    this.padCut = this.pad = p.lp(2600, 0.5, at('pad', this.duckPad));
    this.keys = this.comp = at('comp', this.duckPad);
    this.voice = at('voice', this.duckPad);
    this.bell = at('bell', this.tape); this.pluck = at('pluck', this.tape); this.arp = at('arp', this.tape);
    this.flicker = [p.pan(-0.5, this.arp), p.pan(0.5, this.arp)]; // the arpeggio's two sides
    this.halo = at('halo', this.music); // never filtered: this is the light above the clouds
    this.breath = p.lp(900, 0.5, at('breath', this.stage)); // what goes on when the tape has stopped
    // How much of each goes to the hall and to the echo, in dB.
    const send = (from, verb, echo) => {
      if (verb) { const way = p.amp(dB(verb), this.wash); from.connect(way); this.ways.push(way); }
      if (echo) from.connect(p.amp(dB(echo), this.mEcho));
    };
    this.ways.push(this.level, this.halo, this.breath); // whatever leads out of here
    send(this.snare, -17); send(this.ghost, -14); send(this.rim, -10, -14); send(this.crash, -14); send(this.impact, -14);
    send(this.padCut, -20); send(this.comp, -24, -26); send(this.voice, -8, -12); send(this.halo, -2, -8);
    send(this.bell, -9, -5); send(this.pluck, -12, -8); send(this.arp, -8, -4);
    // What else this song wants, or wants otherwise: [dB, group, hall, echo, high-pass].
    const groups = { drums: this.drums, bass: this.duckBass, pad: this.duckPad, tape: this.tape, stage: this.stage };
    if (song.DESK) { groups.riff = p.lp(18000, 0.6, this.duckPad); groups.riffBass = p.lp(18000, 0.6, this.duckBass); } // for sections that open up slowly
    this.riffs = song.DESK ? [groups.riff, groups.riffBass] : [];
    for (const [name, [db, to, verb, echo, cut]] of Object.entries(song.DESK || {})) {
      const out = p.amp(dB(db), groups[to]);
      send(out, verb, echo); this[name] = cut ? p.hp(cut, 0.5, out) : out;
    }
    if (song.SILENT) this.impact = this.crash = this.halo = this.breath = null; // nothing for landings and jumps to play on either
  }
  // Echo: ping-pong in dotted eighths, unless the song says otherwise, so every bell answers itself across the beat. Each desk has one of its own,
  // or the last words of a song would come back in the time of the next.
  answer(time) {
    const { ctx, p } = this, both = ctx.createChannelMerger(2); both.connect(this.echoes); both.connect(this.echoes2);
    const L = ctx.createDelay(1), R = ctx.createDelay(1); L.delayTime.value = R.delayTime.value = time;
    L.connect(both, 0, 0); R.connect(both, 0, 1);
    const echo = p.hp(420, 0.5, L);
    L.connect(p.amp(0.62, R)); R.connect(p.amp(0.5, p.lp(3600, 0.4, L)));
    this.mEcho = p.amp(this.much, echo); this.sEcho.disconnect(); this.sEcho.connect(echo); this.ways = [both];
  }
  // Desks nobody plays on any more.
  clear(now) {
    for (const d of this.gone) if (d.end <= now) { for (const m of d.motors) m.stop(); for (const w of d.ways) w.disconnect(); d.off?.(); d.off = null; d.done = true; }
    if (this.gone[0]?.done || this.gone.at(-1)?.done) this.gone = this.gone.filter((d) => !d.done);
  }
  // How loud the music is, with everything it leaves in the hall and the echo.
  loud(v, t, tc) { this.much = v; for (const g of [this.music, this.mVerb, this.mEcho, ...this.gone.map((d) => d.mEcho)]) g.gain.setTargetAtTime(v, t, tc); }
  // A tape machine that has seen better days: the whole song drifts by a few cents, slowly and never quite evenly.
  wow([depth, rate]) {
    const { ctx, p } = this, d = ctx.createDelay(0.1); d.delayTime.value = 0.02; d.connect(this.level);
    this.motors.push(p.osc('sine', rate, depth, d.delayTime), p.osc('sine', rate * 7.3, depth * 0.05, d.delayTime), p.noise(depth * 0.7, d.delayTime, 'drift', 0.12));
    return d;
  }

  // Mountain.
  hill() {
    const { p } = this, at = (name, to) => p.amp(dB(FADER[name]), to);
    const send = (from, verb, echo, v, e) => { from.connect(p.amp(dB(verb), v)); if (echo) from.connect(p.amp(dB(echo), e)); };
    this.wind = at('wind', this.sfx); this.board = at('board', this.sfx); this.grind = at('grind', this.sfx); this.boost = at('boost', this.sfx);
    this.shots = at('shots', this.sfx); this.sting = at('sting', this.sfx); this.ui = at('ui', this.inner); this.inside = at('inside', this.inner);
    this.line = at('line', this.sfx); // gates
    this.far = p.amp(1, this.shots); // one-shots that should echo off the valley
    send(this.far, -15, 0, this.sVerb); send(this.sting, -9, -7, this.sVerb, this.sEcho); send(this.grind, -20, 0, this.sVerb);
    send(this.line, -7, -9, this.sVerb, this.sEcho);
    this.slide = at('slide', this.sfx); this.tumble = at('tumble', this.sfx); send(this.tumble, -13, 0, this.sVerb); // the avalanche, and what comes down in it
  }
  // How deep under the snow the ears are, 0 to 1, and how loud the world is besides.
  bury(w, loud = 1) { this.over[0].set(this.sky * (150 / this.sky) ** w); this.over[1].set(loud * (1 - 0.94 * w)); }

  // Kicks push the pads and bass aside for a moment; that is most of what makes the groove breathe.
  pump(t, hard = 1) {
    for (const [g, depth, back] of [[this.duckBass.gain, 0.42, 0.045], [this.duckPad.gain, 0.6, 0.09]]) {
      g.setTargetAtTime(lerp(1, depth, hard), t - 0.004, 0.003); g.setTargetAtTime(1, t + 0.055, back);
    }
  }
  // The band leans back so that one sound from the mountain can have the stage.
  bow(depth, hold = 0.07, back = 0.11, t = this.ctx.currentTime) {
    const g = this.stage.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.008); g.setTargetAtTime(1, t + hold, back);
  }
  shut(f, t, tc) { for (const l of this.lids) l.setTargetAtTime(f, t, tc); }
  // A record being stopped by hand: a delay line that lengthens faster and faster, until there is nothing left to hear.
  brake(t, len) {
    const d = this.tape.delayTime, g = this.level.gain;
    for (let i = 0; i <= 8; i++) { const x = i / 8; i ? d.linearRampToValueAtTime(x * x * len * 0.5, t + x * len) : d.setValueAtTime(0, t); }
    g.setTargetAtTime(0, t + len * 0.55, len * 0.12);
  }
  // Ready to play again. Only ever while it is silent.
  rewind(t, tc) { this.tape.delayTime.setValueAtTime(0, t); this.level.gain.setTargetAtTime(1, t + 0.002, tc); }
  // The hand comes off early, half way through the braking perhaps: a blink of silence, and it is back at full speed.
  unbrake(t) {
    const d = this.tape.delayTime, g = this.level.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.003);
    if (d.cancelAndHoldAtTime) d.cancelAndHoldAtTime(t); else d.cancelScheduledValues(t);
    this.rewind(t, 0.002);
  }
}

// ================================================================================================
// 5. Band
// ================================================================================================

const APART = ['climb', 'glory', 'snowed', 'dig', 'summit']; // pages that no other song may follow
const ladder = (pad, from, n) => { // chord tones upward from a note, as many as asked
  const set = new Set(pad.map((m) => m % 12)), out = [];
  for (let m = from; out.length < n; m++) if (set.has(m % 12)) out.push(m);
  return out;
};
// The notes one can sing over a chord without rubbing: the key and the chord's own, less anything a semitone above one of the
// chord's, or a stranger a semitone below. Nearly always five are left, which is why a climb through them sounds like a tune.
const scaleOf = (c, { KEY } = SONG) => {
  const tones = new Set([...c.pad, c.bass].map((m) => m % 12)), has = (n) => tones.has((n + 12) % 12);
  return new Set([...KEY, ...tones].filter((n) => !has(n - 1) && (has(n) || !has(n + 1))));
};
// A plain triad to blow a horn call on, the brightest that this chord can carry: D, A, F#, F, C, or D without its third.
const TRIADS = [[2, 6, 9], [9, 1, 4], [6, 10, 1], [5, 9, 0], [0, 4, 7], [2, 7, 9]];
const triadOf = (c, song = SONG) => {
  const key = (n) => (n + song.SHIFT + 12) % 12;
  if (c.bass % 12 === key(2)) return [6, 9].map(key); // home: its own seventh is in the way of a D on top
  const safe = scaleOf(c, song);
  return TRIADS.map((t) => t.map(key)).find((t) => t.every((n) => safe.has(n))) || [...safe];
};

// A step of a line for one hand: R root, 3 5 6 7 the chord's own, 8 the octave, n the note under or over the next root that leads there.
const degreeOf = (d, c, next, [lo, hi]) => {
  const root = lo + (c.bass - lo + 120) % 12, has = (k) => c.pad.some((m) => (m - c.bass + 120) % 12 === k);
  if (d === 'n') { const to = lo + (next - lo + 120) % 12; return to + (to - 1 >= lo && root <= to ? -1 : to < hi ? 1 : -1); }
  const m = root + (d === 'R' ? 0 : d === '8' ? 12 : d === '5' ? (c.five - c.bass + 120) % 12 : d === '6' ? 9 : d === '7' ? (has(11) ? 11 : 10) : has(4) || !has(3) ? 4 : 3);
  return m > hi ? m - 12 : m;
};

class Band {
  constructor(ctx, mix, bank, lite) {
    Object.assign(this, { ctx, mix, bank, song: SONG, max: lite ? 40 : 72, room: 40, r: rng(5) });
    this.voices = []; this.pads = []; this.on = {}; this.visits = {}; this.changes = [];
    this.heat = 0.5; this.cap = 1; this.zone = 'other'; this.turn = 0; this.floating = false; this.touch = 0;
    this.name = null; this.pos = 0; this.t = 0; this.pending = null; this.cutAt = 0; this.past = []; this.began = 0;
    this.since = 0; this.landed = false; this.back = 0; // when this tune began, was there a big landing yet, where to go on after a jump
    this.still = null; this.dipped = false; // time stands still, or nearly: see `hold` and `dip`
    this.white = 0;                         // how deep in a cloud: see `veil`
    this.heir = null; this.handing = this.slowing = this.aloft = false; // the song that takes over at the end of a page, whether this bar leads up to it and how, is the board off the snow
    this.place = null; // where the music was before somebody began to choose by ear, see `listen`
    this.rung = 0; this.proud = 0;          // how far up the stairs the gates have come; when the last horn call is over
    this.onNote = null; // dev tools draw the piano roll from this
    // The sub is one oscillator for the whole game: it glides and never clicks.
    const o = this.osc = ctx.createOscillator(), a = this.subAmp = ctx.createGain();
    o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(4), new Float32Array([0, 1, 0.16, 0.05]), { disableNormalization: true }));
    o.frequency.value = 49; a.gain.value = 0; o.connect(a); a.connect(mix.sub); o.start();
  }

  // ---- Transport ----
  begin(name, t) { this.name = name; this.sec = this.song.SECTIONS[name]; this.pos = 0; this.t = this.began = this.since = t; this.enter(); }
  enter() { this.take = this.visits[this.name] | 0; this.visits[this.name] = this.take + 1; this.cutAt = this.sec.chords.length; }
  // Another song. Its instruments are ready, and it comes in at `t` with the music that belongs here: the same page of the story if this is one
  // that every song has, or else a big tune for this part of the mountain. Between two stations nobody hears the old one any more, and it is
  // simply cut off. With `fade` it plays up to `t`, rings on for that many seconds, and the new one answers it with a bang.
  tune(song, t = this.ctx.currentTime + 0.03, { page, fade = 0 } = {}) {
    const { mix, floating, dipped, still, name } = this, { sub } = mix; if (this.place) page ||= 'fall';
    this.tear(t); for (const v of [...(this.halo || []), this.dust]) if (v) this.release(v, t, 0.05);
    for (const v of this.voices) if (!v.free && !v.held) { if (fade) { v.src.stop(t + fade); v.end = Math.min(v.end, t + fade); } else { v.out.disconnect(); v.end = 0; } } // or it would go on ringing in the hall
    this.song = song; mix.desk(song, t, fade); this.subAmp.connect(mix.sub);
    if (fade) mix.gone.at(-1).off = () => this.subAmp.disconnect(sub); else this.subAmp.disconnect(sub);
    this.on = {}; this.visits = {}; this.turn = 0; this.back = 0; this.halo = this.fill = null; if (!fade) { this.changes = []; this.chord = null; }
    const story = page || (['title', 'results', 'snowed', 'dig'].includes(name) ? name : name === 'summit' ? 'results' : null), next = story || this.follow(true);
    if (!story || page === 'fall') { this.visits[next] = 1; this.landed = true; this.heat = Math.max(this.heat, 0.62); this.cap = Math.max(this.cap, 0.62); }
    this.begin(next, t); if (fade) this.drop = true;
    this.dust = song.DUST ? this.play('dust', undefined, t, song.DUST, mix.dust, { attack: 0.4, dear: true, free: true }) : null;
    if (floating) { mix.drums.gain.value = 0.12; this.halo = this.glow(0.22, 0.5); }
    if (still && !page) this.hold(); else if (dipped && !page) this.dip();
  }
  // Change section at the next bar line.
  go(name) { this.pending = name === this.name ? null : name; }

  run(horizon) {
    if (!this.sec) return;
    const now = this.ctx.currentTime;
    this.reap(now); this.mix.clear(now);
    this.room = this.max + 16 * horizon; // notes that are only written down yet weigh next to nothing
    // After a long stall, catch up silently instead of playing everything at once.
    while (this.t < now - 0.03) { if (this.pos % 16 === 0 && !this.still) this.bar(now); this.advance(); }
    while (this.t < now + horizon) { this.step(this.t); this.advance(); }
  }
  advance() {
    const { STEP } = this.song;
    this.t += STEP * (this.floating && !this.still ? this.lean() : 1); this.pos++;
    if (this.pos % 16 || this.still) return;
    if (this.handing && (this.pending || !this.settled || !this.heir)) this.stay(this.t);
    if (this.pending) { this.jump(this.pending); this.pending = null; }
    else if (this.floating) { if (this.pos / 16 >= this.sec.chords.length) this.pos = 0; } // what comes next is for the landing to say
    else if (this.pos / 16 >= this.cutAt) { if (this.handing) this.hand(); else this.jump(this.sec.then || this.follow()); }
  }
  // Is this a page that another song may follow? The end of a tune, and nothing going on that wants to hear this one to its end: a jump, a fall,
  // a horn call, time that stands still, the climb to something big or the way home.
  get settled() { const { sec, name } = this; return !this.floating && !this.aloft && (!sec.then || sec.then === name) && this.idle(this.t); }
  idle(t) { return !this.still && !this.dipped && this.proud < t && !APART.includes(this.name) && !this.song.PLAYLIST[this.zone]?.includes('glory'); }
  // The heir takes over, here and now. What led up to it has been playing for a bar, see `bar`.
  hand() {
    const { heir, t } = this; this.heir = null; this.handing = this.slowing = false;
    this.tune(heir, t, { fade: this.quiet ? 2 : 0.6 }); this.onHand?.(heir, t);
  }
  // Or it does not after all, because somebody jumps or falls at the last moment.
  stay(t = this.ctx.currentTime) { if (this.slowing) this.mix.unbrake(t); this.handing = this.slowing = false; }
  get quiet() { const { groove } = this.sec; return !groove || groove === 'rest'; }
  // `drop` remembers that the last section ended in silence, which the next one has to answer with a bang.
  jump(name) {
    if (this.sec.then !== name) this.since = this.t; // a hello and its build-up are one tune
    this.drop = this.sec.gap; this.name = name; this.sec = this.song.SECTIONS[name]; this.pos = 0; this.enter();
  }
  // What this part of the mountain wants next. A landing asks for something big, and never what is already playing.
  follow(drop) {
    const { SECTIONS, PLAYLIST } = this.song;
    const all = PLAYLIST[this.zone] || PLAYLIST.other;
    for (let i = 0; i < all.length; i++) { const n = all[this.turn++ % all.length]; if (n !== this.name && (!drop || SECTIONS[n].drop)) return n; }
    return drop && !this.sec.drop ? 'fall' : this.name;
  }
  // Has the present tune had its say, or may a landing not change it yet? Eight bars, but only three while the run is still waiting
  // for its first drop. The tune that leads home never has to wait.
  ripe(t) {
    const { name, sec, zone } = this, first = !this.landed || sec.lanes; // under a moving filter there is no tune yet to tire of
    const { BAR, PLAYLIST, RIPE } = this.song;
    return Math.round((t - this.since) / BAR) >= RIPE[first ? 0 : 1] || (name !== 'glory' && !!PLAYLIST[zone]?.includes('glory'));
  }
  // Where in the tune the ear is: the pen is always a little ahead of it, and may have turned the page already.
  get heard() {
    const now = this.ctx.currentTime, at = this.past.filter((b) => b.t <= now).at(-1);
    return at && at.pos <= this.pos ? at.pos : this.pos;
  }
  // Next time the music crosses a multiple of `div` sixteenths. The last few beats may have been stretched, so look them up.
  grid(div, after = this.ctx.currentTime + 0.012) {
    const { STEP } = this.song;
    for (const b of this.past) if (b.t >= after && b.pos % div === 0) return b.t;
    let { t, pos } = this;
    while (t < after || pos % div) { t += STEP; pos++; }
    return t;
  }
  // The next moment a chime can speak without falling out of time. In a slow song that is not a sixteenth but half of one.
  soon(after) {
    const { STEP, TICK } = this.song; let t = this.grid(1, after);
    if (TICK < STEP) while (t - TICK >= Math.max(after ?? 0, this.ctx.currentTime)) t -= TICK;
    return t;
  }
  // The band watches the rider fall: ticks squeeze or stretch by a hair so that touchdown lands exactly on one of them.
  lean() {
    const { STEP } = this.song;
    const left = (this.touch - this.t) / STEP, odd = this.pos % 2, n = Math.max(2 - odd, 2 * Math.round((left - odd) / 2) + odd);
    return left > 0 ? clamp(left / n, 0.84, 1.18) : 1;
  }
  // Tear up what is already written from `t` on, and be ready to write there.
  tear(t) {
    const { mix } = this;
    this.past = this.past.filter((b) => b.t < t);
    for (const v of this.voices) {
      if (v.free) continue;
      if (v.t >= t - 0.002) { v.out.disconnect(); v.end = 0; }
      else if (v.held && v.end > t) this.release(v, t, 0.05);
    }
    this.pads.length = 0; if (this.handing) this.stay(t);
    for (const n of [this.osc, mix.drumCut, mix.padCut, mix.reeseCut]) n.frequency.cancelScheduledValues(t);
    for (const [n, rest] of [[this.subAmp, 0], [mix.duckBass, 1], [mix.duckPad, 1]]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(rest, t, 0.01); }
    this.changes = this.changes.filter((c) => c.t < t);
    this.t = t; this.pending = null;
    if (this.still || this.dipped) this.loosen(t);
  }
  // Start `name` at `t`, on a downbeat, whatever bar we were in.
  rebar(t, name) { this.tear(t); this.jump(name); }

  // ---- Voices ----
  // Nothing that was promised for later is played, such as the end of a horn call when the player walks away from it.
  hush(t) { for (const v of this.voices) if (v.free && v.t > t) { v.out.disconnect(); v.end = 0; } this.proud = 0; }
  reap(now) { let n = 0; for (const v of this.voices) if (v.end > now) this.voices[n++] = v; else v.out.disconnect(); this.voices.length = n; }
  release(v, t, tc) { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, tc); v.end = t + tc * 7; v.src.stop(v.end); }

  // One sampled note. Without `hold` it rings for as long as the sample does. `dear` notes play even when the band is
  // at full stretch, and `free` ones are not part of the score, so tearing up the page leaves them ringing. With `glide` it sets out
  // `slide` semitones away and gets there after so many seconds.
  play(name, midi, t, vel, to, { hold, attack = 0, release = 0.03, dear = false, free = false, from = 0, rate = 1, pan, glide = 0, slide = 0 } = {}) {
    const s = to && this.bank.take(this.song.OWN?.[name] || name, midi);
    if (!s || (!dear && this.voices.length >= this.room)) return null;
    if (this.onNote) this.onNote(name, midi, t, hold, vel, to);
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), k = rate * (midi === undefined ? 1 : 2 ** ((midi - s.root) / 12));
    src.buffer = s.buf; src.playbackRate.value = k;
    if (glide && slide) { src.playbackRate.setValueAtTime(k * 2 ** (slide / 12), t); src.playbackRate.exponentialRampToValueAtTime(k, t + glide); }
    // Attacks are curves toward a target, not ramps: a cancelled ramp jumps back to where it began, and that is a click.
    if (attack) { g.gain.value = 0; g.gain.setTargetAtTime(vel, t, attack / 3); } else g.gain.value = vel;
    let out = g;
    if (pan) { out = c.createStereoPanner(); out.pan.value = pan; g.connect(out); }
    src.connect(g); out.connect(to);
    if (s.loop) { src.loop = true; from = this.r() * s.buf.duration; }
    src.start(t, from);
    const v = { src, g, out, t, free, end: s.loop ? Infinity : t + (s.buf.duration - from) / k, held: s.loop || hold !== undefined };
    if (hold !== undefined) { const off = t + Math.max(hold, attack); g.gain.setTargetAtTime(0, off, release); v.end = off + release * 7; src.stop(v.end); }
    this.voices.push(v);
    return v;
  }
  // A drum: no two are quite as hard, or quite the same size.
  hit(name, t, vel, to = this.mix[name], o) {
    t += this.song.LATE?.[name] || 0;
    this.play(name, undefined, t, vel ** 1.4 * this.r.range(0.92, 1.05), to, { rate: this.r.range(0.985, 1.015), ...o });
  }

  // Filtered noise from one place to another, for risers and falls.
  sweep(t, len, f0, f1, g0, g1, to = this.mix.impact) {
    if (!to || this.song.CALM) return;
    const p = this.mix.p, g = p.amp(1, to); p.at = t;
    const src = p.noise([[0, g0], [len, g1], [len + 0.03, 0]], p.bp([[0, f0], [len, f1]], 1.1, g));
    p.at = 0; this.voices.push({ src, g, out: g, t, end: t + len + 0.05, held: true });
  }

  // ---- Playing ----
  step(t) {
    const { SWING } = this.song, s = this.pos % 16, late = s % 2 ? SWING : s % 4 === 2 ? this.song.SHUFFLE || 0 : 0;
    this.past.push({ t, pos: this.pos }); if (this.past.length > 32) this.past.shift();
    if (this.still) { this.heart(t); return; }
    if (s === 0) this.bar(t);
    if (this.floating) { this.drift(s, t); return; }
    this.drums(s, t + late); this.bass(s, t); this.keys(s, t + late); this.tunes(t + late); this.frost(s, t + late); this.parts(s, t + late);
  }

  bar(t) {
    const { BAR, STEP, CHORDS, GROOVES, FILLS, NUDGE, NEED, HOME } = this.song;
    const { sec, mix } = this, b = this.pos / 16, name = sec.chords[b], c = CHORDS[name], last = b === this.cutAt - 1;
    const grown = (sec.grow || 0) * b / sec.chords.length;
    this.b = b; this.chord = c; this.nextRoot = CHORDS[sec.chords[b + 1] || HOME].bass;
    this.changes.push({ t, c }); if (this.changes.length > 4) this.changes.shift();
    // Layers join a little above their mark and leave a little below it, so they never flicker.
    this.lvl = Math.min(this.heat + grown, this.cap);
    for (const k in NEED) { const n = sec.need?.[k] ?? NEED[k]; this.on[k] = this.lvl >= n - (this.on[k] ? 0.05 : 0); }

    const lanes = sec.lanes || {}, slow = BAR / 2.2, open = sec.dark ? 1500 : 2400;
    mix.drumCut.frequency.setTargetAtTime(lanes.drum ? lanes.drum[b + 1] : 18000, t, lanes.drum ? slow : 0.05);
    mix.padCut.frequency.setTargetAtTime(lanes.pad ? lanes.pad[b + 1] : open * (0.7 + 1.1 * this.lvl) * (b % 4 === 3 ? 1.25 : 1), t, slow);

    for (const f of mix.riffs) f.frequency.setTargetAtTime(lanes.riff ? lanes.riff[b + 1] : 18000, t, lanes.riff ? slow : 0.05);

    if (b === 0 || sec.chords[b - 1] !== name || !this.pads.length) this.changePads(t, c);
    if (this.floating) return;

    const g = this.groove = GROOVES[sec.groove];
    this.fill = null;
    if (g && this.on.snare && sec.groove !== 'half') this.fill = last ? FILLS[Math.floor(this.r() * FILLS.length)] : b % 4 === 3 ? { ...NUDGE } : null;
    if (b === 0 && g && this.on.kick && sec.groove !== 'rest') { this.hit('crash', t, 0.9); if (this.drop) this.play('impact', undefined, t, 0.8, mix.impact); }
    this.handing = last && !!this.heir && this.settled;
    if (this.handing && !this.quiet && !sec.gap) { // a hand on the tape, or a wave that everything holds its breath for
      if (this.song.CALM) { this.slowing = true; mix.brake(t + 12 * STEP, 4 * STEP); } else this.sweep(t, BAR - STEP, 380, 5200, 0.004, 0.32);
    }
    else if (sec.riser && b === sec.chords.length - sec.riser) this.sweep(t, sec.riser * BAR - 2 * STEP, 380, 5200, 0.004, 0.32);
    else if (last && g && this.on.kick && sec.groove !== 'rest') this.sweep(t + BAR / 2, BAR / 2, 700, 4200, 0.003, 0.16);
    this.reeseBar(t);
  }

  changePads(t, c) {
    const { pad: lush = 1, loud = 1, root } = this.sec;
    for (const v of this.pads) this.release(v, t, 0.16 * lush);
    this.pads.length = 0;
    if (this.song.BARE) return; // a band without a string section
    const add = (v) => { if (v) this.pads.push(v); };
    c.pad.forEach((m, i) => add(this.play('pad', m, t, (0.36 - i * 0.03) * loud, this.mix.pad, { attack: 0.09 * lush ** 4, dear: true })));
    if (root) add(this.play('pad', c.bass + 12, t, root * loud, this.mix.pad, { attack: 0.3 }));
    if (this.on.choir) for (const m of c.pad.slice(1, 4)) add(this.play('voice', m + 12, t, 0.09, this.mix.voice, { attack: 0.5 }));
  }

  drums(s, t) {
    const { on, groove: g, fill, mix } = this;
    if (!g) return;
    const i = (this.b % 2) * 16 + s;
    if (this.hushed(s)) return;
    const pick = (k) => (on[k] ? (fill && fill[k] ? fill[k][s] : g[k]?.[i]) || 0 : 0);
    const k = pick('kick'), sn = pick('snare'), gh = pick('ghost'), h = pick('hat'), o = pick('open'), r = pick('ride'), rim = pick('rim');
    if (k) { this.hit('kick', t, k, mix.kick, { dear: true }); mix.pump(t, k * (this.song.PUMP ?? 1)); }
    if (sn) {
      this.hit('snare', t, sn, mix.snare, { dear: true });
      mix.duckPad.gain.setTargetAtTime(0.8, t, 0.003); mix.duckPad.gain.setTargetAtTime(1, t + 0.04, 0.05);
    }
    if (gh && !sn) this.hit('ghost', t, gh);
    if (rim) this.hit('rim', t, rim);
    if (h) this.hit('hat', t, h);
    if (o) this.hit('open', t, o);
    if (r) this.hit('ride', t, r);
    for (const lane of this.song.LANES || []) { const v = pick(lane); if (v) this.hit(lane, t, v); }
    const roll = this.pos - (this.sec.chords.length - 2) * 16;
    if (this.sec.gap && roll >= 0) this.hit('snare', t, 0.2 + 0.035 * roll, mix.snare); // louder and louder, into the gap
    if (on.brk) {
      const chop = fill?.chop;
      if (chop) { const per = 16 / chop.length; if (s % per === 0) this.slice(t, chop[s / per], per); }
      else if (s === 0) this.slice(t, (this.b % 2) * 16, this.holding ? 8 : 16);
    }
  }
  // The held breath before a drop, or before another song: half a bar, and there the bass and the chords wait as well.
  hushed(s) { return s >= 8 && ((this.sec.gap && this.b === this.sec.chords.length - 1) || this.holding); }
  get holding() { return this.handing && !this.song.CALM && !this.quiet; }
  slice(t, from, len) { const { STEP } = this.song; this.play('brk', undefined, t, 1, this.mix.brk, { from: from * STEP, hold: len * STEP - 0.006, attack: 0.002, release: 0.003 }); }

  bass(s, t) {
    const { STEP, BASS } = this.song;
    const line = BASS[this.sec.bass];
    if (!line || (s >= 8 && this.holding)) return;
    let at = 0;
    for (const n of line[this.b % 2]) {
      if (at === s) {
        if (n.d === 'r') return;
        let m = n.d === 'n' ? this.nextRoot + 7 : n.d === '5' ? this.chord.five : this.chord.bass + (n.d === '8' ? 12 : 0);
        while (m > 43) m -= 12;
        const end = t + n.len * STEP - 0.034, a = this.subAmp.gain, { low = 1 } = this.sec;
        if (this.onNote) this.onNote('sub', m, t, n.len * STEP, 1);
        this.osc.frequency.setTargetAtTime(hz(m), t, 0.005);
        a.setTargetAtTime(low, t, 0.004); a.setTargetAtTime(0.66 * low, t + 0.05, 0.09); a.setTargetAtTime(0, end, 0.008);
        return;
      }
      at += n.len;
    }
  }
  // The reese holds under the sub and opens its mouth twice a bar, wider the faster you go.
  reeseBar(t) {
    if (!this.on.reese) return;
    const { STEP } = this.song;
    const root = this.chord.bass, m = root + 12 > 48 ? root : root + 12, wide = (this.sec.dark ? 1.5 : 1) * (0.55 + 1.3 * this.lvl);
    const mouth = (f, step, tc) => this.mix.reeseCut.frequency.setTargetAtTime(f * wide, t + step * STEP, tc);
    if (this.holding) { this.play('reese', m, t, 0.8, this.mix.reese, { attack: 0.02, hold: 8 * STEP - 0.03, release: 0.02 }); mouth(700, 0, 0.12); return; }
    this.play('reese', m, t, 0.8, this.mix.reese, { attack: 0.02, hold: 10 * STEP - 0.03, release: 0.02 });
    this.play('reese', m, t + 10 * STEP, 0.7, this.mix.reese, { attack: 0.012, hold: 5 * STEP, release: 0.02 });
    mouth(700, 0, 0.12); mouth(260, 5, 0.16); mouth(900, 10, 0.09); mouth(300, 13, 0.1);
  }

  keys(s, t) {
    const { STEP, COMPS } = this.song;
    const c = COMPS[this.sec.comp];
    if (!c || !this.on.comp || (s >= 8 && this.holding)) return;
    const v = c[this.b % 2][s];
    const { sway = 0 } = this.sec, pan = (s < 8 ? -sway : sway) * (this.b % 2 ? -1 : 1);
    if (v) this.play('stab ' + this.sec.chords[this.b], undefined, t, v ** 1.3 * STAB, this.mix.comp, { hold: (s % 4 ? 1.6 : 2.4) * STEP, release: 0.05, pan });
  }
  tunes(t) {
    const { STEP, HOW } = this.song;
    const takes = this.sec.takes, set = takes[this.take % takes.length];
    for (const l of set) {
      const i = this.pos - (l.at || 0), n = l.score[i];
      if (!n || i < (l.from || 0) || i >= (l.to || 1e9) || (l.need && !this.on[l.need])) continue;
      const m = n.note + (l.up || 0) - (l.down || 0), accent = l.vel * (this.sec.loud || 1) * (this.pos % 16 === 0 ? 1 : 0.88);
      // One bar takes it from left to right, the next one back again.
      const pan = l.sway && l.sway * Math.cos(Math.min(1, this.pos % 16 / 9) * Math.PI) * (this.b % 2 ? 1 : -1);
      if (l.on === 'voice') this.play('voice', m, t, accent * 0.5, this.mix.voice, { attack: 0.05, hold: n.len * STEP, release: 0.09, dear: true });
      else this.play(l.on, m, t, accent, this.mix[l.on], { dear: true, pan, ...(l.on === 'keys' && { hold: n.len * STEP * 1.2, release: 0.1 }), ...(HOW?.[l.on] && { ...HOW[l.on], slide: n.slide, hold: n.len * STEP * HOW[l.on].hold }) });
    }
  }
  // What the other hands of a song play: a line a bar, against whatever chord that bar has. See "Parts" in stations.js.
  parts(s, t) {
    const { parts } = this.sec, { PARTS, STEP } = this.song, c = this.chord;
    if (!parts || this.hushed(s)) return;
    for (const name of parts) {
      const part = PARTS[name], n = this.on[name] && part.bars[this.b % part.bars.length][s];
      if (!n) continue;
      const { on, vel = 1, tail = 0, release = 0.04, attack = 0, pan = 0, sway = 0, late = 0, loose = 0 } = part, to = this.mix[part.to || on];
      const v = vel * n.v, o = { hold: n.len * STEP + tail, release, attack, dear: part.dear, pan: sway ? (s % 4 < 2 ? -sway : sway) : pan }, at = t + late + (loose && this.r() * loose);
      if (part.chord) { this.play(`${on} ${this.sec.chords[this.b]}`, undefined, at, v, to, o); continue; }
      const m = part.low ? degreeOf(n.d, c, this.nextRoot, part.low) : ladder(c.pad, part.from, 12)[n.d];
      if (m) this.play(on, m, at, v, to, o);
    }
  }
  // Frost: high chord tones flickering in sixteenths when things are fast, or a few stray crystals when they are not.
  frost(s, t) {
    const { r, mix } = this, up = ladder(this.chord.pad, 76, 8), { frost } = this.sec;
    if (!this.on.arp) {
      if (frost && r() < frost * 0.16) { const m = up[Math.floor(r() * 8)]; this.play('bell', m > 96 ? m : m + 12, t, r.range(0.08, 0.3), mix.arp, { pan: r.range(-0.8, 0.8) }); }
      return;
    }
    const order = [0, 2, 4, 1, 3, 5, 2, 4, 6, 3, 5, 7, 4, 2, 5, 3], accent = s % 3 === 0 ? 1 : 0.55;
    this.play('pluck', up[order[(s + this.b * 5) % 16]], t, accent * r.range(0.7, 1), mix.flicker[s % 2]);
  }
  // In the air: no drums, no bass, a tick to hold on to and bells falling upward.
  drift(s, t) {
    if (this.paused) return;
    if (s % 2 === 0) this.hit('hat', t, s % 4 ? 0.3 : 0.42, this.mix.halo);
    if (s % 3 === 0) this.play('bell', ladder(this.chord.pad, 78, 9)[Math.min(8, this.airNote++)], t, 0.4, this.mix.halo, { pan: s % 2 ? 0.6 : -0.6 });
  }

  // ---- Reacting to the ride ----
  chordAt(t) {
    const { STEP, CHORDS, HOME } = this.song;
    let c = this.chord;
    for (const x of this.changes) if (x.t <= t + 0.001) c = x.c;
    if (t < this.t || !this.sec || this.still) return c || CHORDS[HOME];
    // Not played yet, so look it up on the page, or on the next one.
    const { chords } = this.sec, bar = Math.floor((this.pos + Math.round((t - this.t) / STEP)) / 16);
    if (this.floating) return CHORDS[chords[bar % chords.length]];
    const end = this.pending ? Math.floor(this.pos / 16) + 1 : this.cutAt;
    return CHORDS[bar < end ? chords[bar] : this.coming().chords[bar - end]] || c || CHORDS[HOME];
  }
  // The section after this one, without turning the page.
  coming() { const { turn } = this, name = this.pending || this.sec.then || this.follow(); this.turn = turn; return this.song.SECTIONS[name]; }
  // The filter over the band: open, or closed as far as the moment asks for.
  get lid() { return this.still ? 300 : this.floating ? 420 : this.dipped ? 620 : 20000 * 0.045 ** this.white; }
  // The chord of the moment as light: glass, an octave up, above the filter. It stays until somebody puts it out.
  glow(vel, attack) {
    const now = this.ctx.currentTime, { halo } = this.mix, light = { attack, dear: true, free: true };
    return this.chordAt(now).pad.slice(1).map((m) => this.play('glass', m + 12, now + 0.05, vel, halo, light)).filter(Boolean);
  }

  float() {
    const now = this.ctx.currentTime, { mix } = this; if (this.handing) this.stay(now);
    // The tune waits below. A phrase that the jump cuts short will start over, one that was nearly done gives way to the next.
    this.back = Math.round(this.heard / 32) * 32;
    this.floating = true; this.airNote = 0;
    mix.shut(this.lid, now, 0.16); mix.wash.gain.setTargetAtTime(1.6, now, 0.3); mix.hall.decay(7, now, 0.3);
    mix.drums.gain.cancelScheduledValues(now); mix.drums.gain.setTargetAtTime(0.12, now, 0.12);
    this.subAmp.gain.cancelScheduledValues(now); this.subAmp.gain.setTargetAtTime(0, now, 0.12);
    this.halo = this.glow(0.22, 0.5);
  }
  settle(t, tc = 0.02) {
    const { mix } = this;
    this.floating = this.dipped = false;
    for (const l of mix.lids) l.cancelScheduledValues(t);
    mix.shut(this.lid, t, tc); mix.wash.gain.cancelScheduledValues(t); mix.wash.gain.setTargetAtTime(1 + 0.6 * this.white, t, 0.1); mix.hall.decay(2.6, t, 0.1);
    mix.drums.gain.cancelScheduledValues(t); mix.drums.gain.setTargetAtTime(1, t, 0.004);
    for (const v of this.halo || []) this.release(v, t, 0.12);
    this.halo = null;
  }
  // The landing is the drop: whatever bar we were in, touchdown is beat one of a new phrase. The ticks have been leaning
  // toward this moment, so there is nearly always one within a blink of it. If not, the snow outranks the click track.
  // Where jumps come thick and fast, a new tune every time would be a mess, so most landings bring the old one back.
  land({ quality = 'clean' }) {
    if (!this.floating) return;
    const now = this.ctx.currentTime + 0.004, beat = this.grid(2, now), t = beat - now < 0.05 ? beat : now;
    const fresh = this.ripe(t) || this.back >= this.cutAt * 16;
    if (fresh && this.heir && this.idle(t)) { // a song that has been on for long enough: whoever jumps all the time may never let it come to the end of a page
      this.tear(t); this.settle(t); this.hand(); this.drop = false;
    } else if (fresh) {
      const next = this.follow(true);
      this.visits[next] ||= 1; // straight into the full version, tune and all
      this.rebar(t, next);
    } else { this.tear(t); this.pos = this.back; }
    this.landed = true; if (this.floating) this.settle(t);
    this.heat = Math.max(this.heat, quality === 'sketchy' ? 0.5 : 0.72);
    this.play('impact', undefined, t, quality === 'perfect' ? 1 : quality === 'clean' ? 0.8 : 0.5, this.mix.impact, { dear: true });
    if (!fresh && (this.pos || !this.on.kick)) this.hit('crash', t, 0.9); // the top of a page brings its own
  }
  crash() {
    const now = this.ctx.currentTime; if (this.handing) this.stay(now);
    if (!this.still) { this.mix.brake(now, 0.7); this.mix.rewind(now + 0.95, 0.25); }
    if (this.floating) this.settle(now + 0.9, 0.4);
    this.rebar(this.grid(4, now + 0.95), 'snowed');
    this.heat = 0.2; this.cap = 0.3;
  }
  respawn() { if (this.name === 'snowed') this.go('dig'); }

  // In a cloud, w deep, the band is somewhere behind it. Whoever comes out has all of it in front of them again. While the moment has a lid of its own it
  // keeps that, and looks here when it lets go.
  veil(w) {
    if (w === this.white || (w > 0 && w < 1 && Math.abs(w - this.white) < 0.02)) return;
    const now = this.ctx.currentTime, { mix } = this; this.white = w;
    if (this.still || this.floating || this.dipped) return;
    mix.wash.gain.setTargetAtTime(1 + 0.6 * w, now, 0.2); if (!this.paused) mix.shut(this.lid, now, 0.12);
  }

  // A lesson slows time, and the beat goes on under water.
  dip() { if (!this.still && !this.dipped) { this.dipped = true; this.mix.shut(this.lid, this.ctx.currentTime, 0.05); } }
  // Or it stops time until the right key goes down, so the song stops too: the tape sinks to a standstill, and what is left is
  // the chord it stopped on, as light, a bare fifth far below, and a slow heart for as long as it takes.
  hold() {
    if (this.still) return;
    this.dipped = false; if (this.handing) this.stay();
    const now = this.ctx.currentTime, { mix, heard: pos } = this, c = this.chordAt(now), glow = this.floating ? [] : this.glow(0.2, 0.3);
    this.tear(now + 0.25);
    this.still = { pos, glow, from: now };
    mix.brake(now, 0.42); mix.shut(this.lid, now, 0.1);
    for (const m of [c.bass + 12, c.five + 12]) glow.push(this.play('pad', m, now + 0.15, 0.5, mix.breath, { attack: 0.5, dear: true, free: true }));
    this.t = now + 0.5; this.pos = 0;
  }
  heart(t) { const n = this.pos % 12; if (n === 0 || n === 3) this.play('thud', undefined, t, n ? 0.34 : 0.55, this.mix.breath, { dear: true, rate: 0.9 }); }
  // Whoever ends it, and for whatever reason, leaves things as they found them.
  loosen(t) {
    const { still, mix } = this;
    this.still = null; this.dipped = false;
    if (still) { mix.unbrake(t); for (const v of still.glow) if (v) this.release(v, t, 0.1); }
    mix.shut(this.lid, t, 0.012);
  }
  // Time runs again, and the song is back in the same instant, from the top of the bar it stopped in: all it has lost is a
  // breath. If its drums were still behind the ridge, this is what they were waiting for.
  resume() {
    const now = this.ctx.currentTime, t = now + 0.014, { mix } = this;
    if (this.dipped) this.loosen(now);
    if (!this.still) return;
    const { pos, from } = this.still, early = !!this.sec.lanes;
    this.since += t - from; this.past.length = 0; // for the tune, too, no time has passed
    if (early && !this.floating) { const next = this.follow(true); this.visits[next] ||= 1; this.rebar(t, next); }
    else { this.tear(t); this.pos = pos - pos % 16; }
    if (this.floating) return; // still in the air: the ticks go on, and the landing will do the rest
    this.heat = Math.max(this.heat, 0.62);
    this.play('impact', undefined, t, 0.75, mix.impact, { dear: true });
    if (this.pos) this.hit('crash', t, 0.9); // a new section brings its own
  }

  // Drop-in. Whatever was playing, the run starts on the next beat with a clean page, and with another song if there is one.
  start(song = this.song) {
    const t = this.grid(4);
    if (this.floating) this.settle(this.ctx.currentTime, 0.1);
    this.visits = {}; this.zone = 'other'; this.turn = 0; this.cap = 1; this.rung = 0; this.began = t; this.landed = false; this.place = null;
    this.hush(t); if (song === this.song) this.rebar(t, 'intro'); else { this.tune(song, t, { page: 'intro', fade: 0.5 }); this.drop = false; }
  }
  // Somebody chooses by ear, so they get the main tune at full strength, wherever the ride is. Afterwards the music goes back to where it belongs.
  listen(on, t = this.ctx.currentTime + 0.03) {
    if (on === !!this.place) return;
    if (on) {
      const { name, zone, floating, dipped, still, cap } = this; this.place = { name, zone, floating, dipped, still, cap };
      if (floating) this.settle(t); this.zone = 'other'; this.cap = 1; this.heat = 0.9;
      this.tune(this.song, t, { fade: 0.3 }); this.drop = false;
    } else {
      const { still, ...was } = this.place; this.place = null; Object.assign(this, was);
      this.tune(this.song, t, { fade: 0.3 }); this.drop = false; if (still) this.hold();
    }
  }
  // Back to the menus. A beat that is still going stops at the next one, a quiet page is played to the end of the bar, and then
  // the title opens up.
  leave() {
    const { mix } = this, t = this.grid(this.still || this.sec.groove !== 'rest' ? 4 : 16);
    this.hush(t); this.pending = null;
    if (this.floating) this.settle(t, 0.1);
    if (this.name !== 'title' || this.still) this.rebar(t, 'title');
    this.dipped = false; mix.shut(this.lid, t, 0.12);
  }
  enterZone(name) {
    if (name === this.zone) return;
    const { PLAYLIST, FILLS, TURN } = this.song;
    // Runs that start below the summit are short, so their hello is too. Only the one at night starts in a park, and it opens with
    // the darkest groove the park has.
    const short = this.zone === 'other' && this.name === 'intro' && this.pos < 16 && !['Bunny slope', 'Summit bowl', 'The gully'].includes(name);
    this.zone = name; this.turn = short && name === 'Terrain park' ? Math.max(0, PLAYLIST[name].indexOf('couloir')) : 0;
    if (short) { this.rebar(Math.max(this.began, this.ctx.currentTime + 0.004), 'dropin'); return; }
    if (this.sec.then || this.sec.lanes || PLAYLIST[name]?.includes(this.name)) return;
    // The page may have been turned a moment ago, and nobody has heard the new one yet: then it is not too late for another.
    if (this.since > this.ctx.currentTime + 0.004) { this.rebar(this.since, this.follow()); return; }
    // Do not sit out a long phrase on the wrong side of the mountain: turn the corner at the next four-bar line. On the home
    // stretch there is no time even for that, so the fill comes now and the next bar is home.
    const home = name === 'Home run', bar = (this.floating ? this.back : this.still ? this.still.pos : this.pos) / 16;
    this.cutAt = Math.min(this.cutAt, home ? Math.ceil(bar + 0.3) : Math.ceil((bar + 1) / TURN) * TURN);
    if (home && this.on.snare && this.sec.groove !== 'half') this.fill = FILLS[0];
  }
  finish() {
    const t = this.grid(4), { BAR } = this.song;
    this.rebar(t, 'summit'); if (this.floating) this.settle(t);
    const bars = this.sec.chords.length;
    [[0.7, 0.8], [0.9, 1], [1, 1]].slice(-1 - bars).forEach(([boom, crash], i) => {
      this.play('impact', undefined, t + i * BAR, boom, this.mix.impact, { dear: true }); this.hit('crash', t + i * BAR, crash);
    });
    this.sweep(t, bars * BAR - 0.05, 300, 4000, 0.003, 0.22);
    this.heat = 0.6;
  }

  // Riding a line. Every gate is the next step up the scale of whatever chord it falls on, and the stairs never end: as on
  // Shepard's, the octave below fades in while the one above fades out, so gate twenty is a step up from gate nineteen and yet
  // no shriller. What does grow is the company: a second voice, then a choir, then a spark. The last gate of a clean string
  // finds the nearest way home.
  gate({ i = 0, of = 1, streak = 1, side = 0 }) {
    // A tick that has only just gone by is close enough, so nothing waits longer than 65 ms.
    const STEP = this.song.TICK;
    const now = this.ctx.currentTime, t = Math.max(now + 0.004, this.soon(now - 0.022)), c = this.chordAt(t), scale = scaleOf(c, this.song);
    const to = this.mix.line, more = { dear: true, free: true, pan: clamp(side, -1, 1) * 0.55 }, wide = { ...more, pan: -0.6 * more.pan };
    const climb = (m, by) => { do m += by; while (!scale.has(m % 12)); return m; };
    const firm = [...c.pad, c.bass].map((m) => m % 12).filter((n) => scale.has(n)), home = [2, 9, 6].map((n) => (n + this.song.SHIFT + 12) % 12).find((n) => firm.includes(n));
    const done = streak >= of && i === of - 1;
    let m = streak > 1 && this.rung ? climb(this.rung, 1) : climb(70, 1);
    if (done && home !== undefined) while (m % 12 !== home) m = climb(m, 1);
    this.rung = m > 81 ? m - 12 : m;

    const warm = sat((streak - 1) / 12), middle = 74 + 4 * warm;
    const bar = (n, v, dt = 0, o = more) => {
      for (const k of [n - 12, n, n + 12]) {
        const near = Math.exp(-0.5 * ((k - middle) / 6.5) ** 2);
        if (near > 0.14) this.play('chime', k, t + dt, v * near, to, o);
      }
    };
    if (done) { // a strum up to it, and voices that open under it
      const under = ladder(firm, this.rung - 17, 12).filter((n) => n < this.rung - 2).slice(-4);
      under.forEach((n, k) => this.play('chime', n, t + k * 0.022, 0.5, to, { ...wide, pan: (k - 1.5) * 0.35 }));
      for (const n of [...under.slice(-2), this.rung]) this.play('voice', n, t + 0.05, 0.11, to, { ...wide, attack: 0.12, hold: 6 * STEP, release: 0.3 });
      bar(this.rung, 0.85, STEP); this.play('bell', this.rung + 12, t + 4 * STEP, 0.16, to, wide);
      return;
    }
    bar(this.rung, 0.62 + 0.16 * warm);
    if (streak > 3) bar(climb(climb(this.rung, -1), -1), 0.3, 0.012, wide);
    if (streak > 7) this.play('voice', this.rung, t, 0.09 * warm, to, { ...wide, attack: 0.04, hold: 3 * STEP, release: 0.16 });
    if (streak > 11) this.play('bell', this.rung + 12, t + 3 * STEP, 0.14, to, wide);
  }
  // Is the climb over? Says how far it had come, so that a small loss makes a small sound.
  slip() { const far = this.rung > 0; this.rung = 0; return far; }

  // A goal is reached: a horn call on the next beat, over whatever is playing, bent to the chords it passes. The last goal of
  // all gets the long one, with the whole valley behind it. At the finish it is timed to come home together with the song.
  goal({ done = 1, of = 3 }) {
    const all = done >= of, call = CALLS[all ? 2 : clamp(done, 1, 2) - 1], notes = [], { mix } = this, to = mix.sting;
    call.forEach((n, at) => notes.push({ ...n, note: n.note + this.song.SHIFT, at }));
    const STEP = this.song.TICK, now = this.ctx.currentTime, home = this.t + (this.sec.chords.length * 16 - this.pos) * this.song.STEP - notes.at(-1).at * STEP, o = { dear: true, free: true };
    const t = this.name === 'summit' && home > now ? home : this.grid(4, Math.max(now + 0.012, this.proud));
    let was = 0, prev = 0;
    for (const n of notes) {
      const at = t + n.at * STEP, set = triadOf(this.chordAt(at), this.song), up = Math.sign(n.note - was), end = n === notes.at(-1);
      let m = 0; // the nearest note of the triad that goes the way the tune goes
      for (let k = 60; k < 96; k++) if (set.includes(k % 12) && (!prev || (k - prev) * up > 0) && Math.abs(k - n.note) < Math.abs(m - n.note)) m = k;
      const under = [...Array(9).keys()].map((k) => m - 3 - k).find((k) => set.includes(k % 12)), hold = n.len * STEP * (end ? 1 : 0.8);
      const horn = (k, v, pan) => this.play('horn', k - 12, at, v, to, { ...o, pan, hold, release: end ? 0.3 : 0.05 });
      horn(m, 0.75 + 0.1 * done, 0.12); if (done > 1 || end) horn(under, 0.55, -0.3);
      this.play('bell', m, at, 0.4, to, { ...o, pan: 0.25 });
      if (end) {
        for (const k of [m - 12, under, m]) this.play('voice', k, at, all ? 0.3 : 0.16, to, { ...o, attack: 0.06, hold: hold * 0.8, release: 0.4 });
        this.play('boom', undefined, at, all ? 0.6 : 0.3, to, { ...o, rate: hz(this.chordAt(at).bass) / 55 });
        if (all) { // and it rains stars
          this.hit('crash', at, 1, mix.crash, o);
          ladder(this.chordAt(at).rungs || [...set], m + 1, 7).forEach((k, x) => this.play('bell', k, at + (x + 2) * STEP, 0.4 - 0.04 * x, to, { ...o, pan: x % 2 ? 0.7 : -0.7 }));
        }
        this.proud = at + 4 * STEP;
      }
      was = n.note; prev = m;
    }
    mix.bow(all ? 0.66 : 0.76, this.proud - t, 0.35, t);
    if (all) this.heat = 0.9;
  }

  // Stingers speak the chord of the moment, on the grid, and start higher the bigger the multiplier.
  sting(kind, { points = 0, mult = 1 } = {}, wait = 0) {
    const STEP = this.song.TICK;
    const t = this.soon() + wait * STEP, c = this.chordAt(t), up = ladder(c.rungs || c.pad, 69, 16), k = clamp(Math.round(mult) - 1, 0, 7), to = this.mix.sting;
    const say = (on, m, dt, v, o) => this.play(on, m, t + dt, v, to, { dear: true, free: true, ...o });
    const bell = (m, dt, v, pan) => say('bell', m, dt, v, { pan });
    if (kind === 'trick') { // three to five notes, climbing
      const n = points > 900 ? 5 : points > 350 ? 4 : 3;
      for (let i = 0; i < n; i++) { bell(up[k + i + 1], i * STEP, 0.55 + 0.1 * i, i % 2 ? 0.35 : -0.35); say('pluck', up[k + i], i * STEP, 0.4); }
    } else if (kind === 'combo') {
      bell(up[k + 3], 0, 0.5, 0.3); bell(up[k + 5], STEP, 0.6, -0.3);
    } else if (kind === 'bank') { // a harp chord with two sparks after it
      up.slice(k, k + 6).forEach((m, i) => { bell(m, i * 0.028, 0.75, (i - 2.5) * 0.25); say('pluck', m - 12, i * 0.028, 0.5); });
      bell(up[k + 8], 3 * STEP, 0.6, 0.4); bell(up[k + 9], 6 * STEP, 0.4, -0.4);
    } else if (kind === 'lost') { // falling, and going flat as it falls
      const sigh = [['pluck', up[3], 0.7, 0.98], ['pluck', up[1], 0.7, 0.965], ['keys', up[0] - 12, 0.6, 0.95]];
      sigh.forEach(([on, m, v, rate], i) => say(on, m, i * 2 * STEP, v, { rate }));
    } else if (kind === 'near') {
      bell(up[Math.min(12, 5 + k)] + 12, 0, 0.32);
    } else if (kind === 'ready') {
      bell(up[4], 0, 0.7, -0.3); bell(up[6], STEP * 2, 0.8, 0.3); this.sweep(t, 0.35, 900, 3800, 0.01, 0.06, to);
    } else if (kind === 'zone') {
      bell(up[1], 0, 0.5, -0.4); bell(up[3], 2 * STEP, 0.5, 0.4); bell(up[5], 4 * STEP, 0.6);
    } else if (kind === 'done') { // a lesson learned: two notes that say yes
      const near = (m) => ladder(triadOf(this.chordAt(t), this.song), m, 1)[0], lo = near(73), hi = near(lo + 4);
      say('chime', lo, 0, 0.8, { pan: -0.2 }); say('keys', lo - 12, 0, 0.5, { hold: 0.15 });
      say('chime', hi, 2 * STEP, 1, { pan: 0.2 }); say('keys', hi - 12, 2 * STEP, 0.6); say('keys', lo, 2 * STEP, 0.4);
    }
  }
}

// ================================================================================================
// 6. Mountain
// ================================================================================================

// What each kind of rail sounds like. Kinked rails are tubes too, and a rainbow is a bent box.
const MADE_OF = { rail: 'steel', kink: 'steel', box: 'box', rainbow: 'box', log: 'log' };
// The first knock of a crash: what, how loud and how fast. A lift tower, a wall or a parked groomer is as hard as rock, but bigger.
const KNOCK = { tree: ['crack', 0.7, 0.85], rock: ['clack', 0.7, 0.85], wall: ['clack', 0.7, 0.85], post: ['clack', 1.3, 0.6], ground: ['slap', 0.7, 0.85], bear: ['slap', 1, 0.6], rider: ['slap', 0.9, 0.95] };

// The avalanche, see avalanche.js. The camera looks away from it, so most of the time the ears are all that knows how close it is. What it sounds like follows
// from where it is and from nothing else, so there is nothing to put right when a ride is paused, begun again or left: `out` is how loud its three parts are, how
// bright, how much music gives way, how deep somebody lies under it, and how much there is to be afraid of. S: the rider's `slide`, null where it is not to be heard.
export function roarOf(S, out = {}) {
  if (!S) return Object.assign(out, { low: 0, churn: 0, spray: 0, cut: 300, give: 1, deep: 0, world: 1, fear: 0, far: 999 });
  const { took, big } = S, { dark, sit, gone: lost } = SLIDE, past = took >= sit, far = Math.abs(S.gap), gone = took ? 1 - smooth(200, lost - 25, far) : 1, k = big * gone, near = 1 / (1 + (far / 38) ** 1.8), dull = 1 / (1 + (far / 29) ** 1.7);
  out.far = far; out.low = k * (past ? 1.4 : 1) / (1 + (far / 64) ** 1.5); out.churn = k * near; out.spray = past ? 0 : k * smooth(31, 5, far) ** 1.2;
  out.cut = 340 + 5600 * dull ** 2.2; // the air eats what is high first
  out.fear = took ? 0 : big * smooth(72, 12, far); out.give = took ? 0.55 + 0.45 * smooth(6, 14, took) : 1 - big * (0.12 * smooth(55, 30, far) + 0.33 * smooth(29, 8, far));
  out.deep = smooth(0.32, dark - 0.15, took) * (1 - smooth(sit + 0.05, sit + 1.65, took)); out.world = 1 - 0.4 * smooth(dark, sit, took) * (1 - smooth(3, 9, took)); // the world comes back quiet
  return out;
}
// Where there are trees for it to break. Up on the ridge there are only blocks.
const BARE = new Set(['Summit bowl', 'Couloir', 'The throat', 'Boulder field', 'The gap']), PARK = new Set(['Terrain park', 'Jib yard', 'The pipe', 'The deck', 'Superpipe', 'The bowl', 'Rail garden', 'Bunny slope']);
const INSIDE = [[SLIDE.dark - 0.25, 'heart', 0.7, 1], [SLIDE.sit + 0.17, 'gasp', 0.55, 1], [SLIDE.sit + 0.5, 'heart', 0.42, 0.97], [SLIDE.sit + 1.6, 'heart', 0.24, 0.93]]; // seconds after it has them, what, how loud, how fast

class Rumble {
  constructor(mountain) { Object.assign(this, { mountain, on: false, out: roarOf(null), next: 0, still: 0, took: 0, nodes: null, k: null }); }
  // Its nodes are there while it is, and not before or after: most rides do without.
  wake() {
    const { ctx, bank, mix, r } = this.mountain, { p } = mix, k = this.k = {}, all = this.nodes = [], names = ['rumble', 'churn', 'spray'];
    const knob = (name, param, tc) => { k[name] = new Knob(ctx, param, tc); }, bright = p.lp(300, 0.5, mix.slide); knob('cut', bright.frequency, 0.2); all.push(bright);
    for (const name of names) {
      const s = ctx.createBufferSource(), g = p.amp(0, name === 'churn' ? bright : mix.slide); s.buffer = bank.take(name).buf; s.loop = true; s.connect(g); s.start(0, r() * s.buffer.duration);
      knob(name, g.gain, 0.14); knob(name + 'R', s.playbackRate, 0.6); all.push(g, s);
    }
  }
  rest() { for (const n of this.nodes) { n.stop?.(); n.disconnect(); } this.nodes = this.k = null; }
  // What still falls does not go on falling into a pause or the next ride.
  hush() { const { mix } = this.mountain; this.mountain.hush([mix.tumble, mix.inside]); }

  // Every frame. dt: real seconds. zone: where they are. back: how far round somebody is looking at it, 0..1. white: how deep in a cloud.
  update(S, dt, zone, back = 0, white = 0) {
    const { mountain: m, out: o } = this, { mix, bank, r } = m, now = m.ctx.currentTime; roarOf(S, o);
    if (!S && this.on) this.hush(); if (!S) this.took = 0; this.on = !!S;
    mix.yields.set(o.give); mix.bury(o.deep, o.world);
    if (!this.nodes) { if (o.low <= 0.001 || !(bank.got.rumble && bank.got.churn && bank.got.spray)) return; this.still = 0; this.wake(); }
    const { k } = this, fade = S ? 0.14 : 0.09; this.still = S && o.low > 0.001 ? 0 : this.still + dt; if (this.still > 1) { this.rest(); return; }
    // Slow swells that never line up, and it breathes the faster the closer it is.
    const a = Math.sin(now * 0.47), b = Math.sin(now * 0.83 + 1.3), c = Math.sin(now * 1.57 + 4), d = Math.sin(now * 2.9 + 0.6), turn = 1 + 0.25 * back, fog = 1 - 0.35 * white;
    k.rumble.set(o.low * (0.85 + 0.2 * a + 0.15 * c) * turn, fade); k.churn.set(1.05 * o.churn * (0.76 + 0.22 * b + 0.18 * c - 0.08 * a) * turn * fog, fade); k.spray.set(0.85 * o.spray * (0.6 + 0.27 * c + 0.3 * d * b) * turn * fog, fade);
    k.cut.set(o.cut * (1 + 0.18 * b + 0.1 * d) * (1 + 0.35 * back) * fog); k.rumbleR.set(0.96 + 0.05 * b); k.churnR.set(0.93 + 0.06 * a + 0.1 * o.churn); k.sprayR.set(0.95 + 0.08 * c + 0.1 * o.spray);
    if (!S) return;
    const was = this.took; this.took = S.took; if (S.took) for (const [at, what, loud, rate] of INSIDE) if (was < at && S.took >= at) m.fire(what, loud, { rate, to: mix.inside });
    // Trees and blocks. Far off a dull knock now and then, close by one after the other.
    if ((this.next -= dt * S.big) > 0 || S.took && S.took < SLIDE.sit + 0.75 || o.low < 0.12) return;
    const near = 1 / (1 + (o.far / 26) ** 1.4), tree = r() < (BARE.has(zone) ? 0 : PARK.has(zone) ? 0.35 : 0.68); this.next = lerp(0.9, 5.4, smooth(4, 88, o.far)) * r.range(0.55, 1.6);
    m.fire(tree ? 'snap' : 'block', (tree ? 1.5 : 1.3) * near * r.range(0.6, 1), { rate: r.range(0.72, 1.1), pan: r.range(-0.95, 0.95), lp: (700 + 8000 * near ** 1.3) * fog, to: mix.tumble });
  }
  slab() { const { mountain: m } = this, { tumble } = m.mix; m.fire('whumpf', 1.15, { to: tumble }); m.fire('split', 1.5, { at: 0.24, lp: 6000, to: tumble }); m.mix.bow(0.4, 1.2, 0.7); this.next = 2.5; }
  outran() { this.mountain.fire('letgo', 0.5, { to: this.mountain.mix.tumble }); }
  buried() { this.mountain.fire('swallow', 0.85, { to: this.mountain.mix.tumble }); }
}

class Mountain {
  constructor(ctx, mix, bank, band) {
    Object.assign(this, { ctx, mix, bank, band, r: rng(8), shots: [], white: 0 });
    const p = mix.p, k = this.k = {}, knob = (name, param, tc) => { k[name] = new Knob(ctx, param, tc); };
    const start = (name) => {
      const s = ctx.createBufferSource();
      s.buffer = bank.take(name).buf; s.loop = true; s.start(0, this.r() * s.buffer.duration);
      return s;
    };

    // Wind: one gale through three windows. The low one is pressure, the middle one speed, the top one height.
    const gale = start('gale'), sway = p.pan(0, mix.wind);
    knob('sway', sway.pan, 0.2); knob('galeR', gale.playbackRate, 0.09);
    for (const [name, type, f, q] of [['low', 'lowpass', 220, 0.7], ['mid', 'bandpass', 600, 0.75], ['high', 'bandpass', 2400, 0.5]]) {
      const g = p.amp(0, sway), b = p.filter(type, f, q, g);
      gale.connect(b); knob(name, g.gain, 0.08); knob(name + 'F', b.frequency, 0.1);
    }

    // Board on snow: three surfaces into one edge filter, leaning to whichever side the edge is on.
    const lean = p.pan(0, mix.board), edge = p.lp(3000, 0.6, lean);
    knob('lean', lean.pan, 0.08); knob('edge', edge.frequency, 0.05);
    for (const name of ['hiss', 'rip', 'ice']) {
      const g = p.amp(0, edge), s = start(name);
      s.connect(g); knob(name, g.gain, 0.045); knob(name + 'R', s.playbackRate, 0.1);
    }

    // Somebody else's edge, close by: the same snow, duller, from their side.
    const beside = p.pan(0, mix.board), theirs = p.amp(0, beside), dull = p.lp(1500, 0.5, theirs), other = start('rip');
    other.connect(dull); knob('other', theirs.gain, 0.08); knob('otherP', beside.pan, 0.08); knob('otherR', other.playbackRate, 0.1); this.other = null;
    // The second ski, never quite in step with the first.
    const left = p.pan(0, mix.board), second = p.amp(0, left), thin = p.bp(3400, 0.6, second), ski = start('rip');
    ski.connect(thin); knob('twin', second.gain, 0.05); knob('twinP', left.pan, 0.08); knob('twinR', ski.playbackRate, 0.1); knob('twinF', thin.frequency, 0.05);

    const roar = start('roar'), rg = p.amp(0, mix.boost), rf = p.lp(500, 1.2, rg);
    roar.connect(rf); knob('roar', rg.gain, 0.07); knob('roarF', rf.frequency, 0.25); knob('roarR', roar.playbackRate, 0.09);
    // Air rushing up to meet you: rises with the time left to landing.
    const rush = start('gale'), ug = p.amp(0, mix.wind), uf = p.bp(700, 1.3, ug);
    rush.connect(uf); knob('rush', ug.gain, 0.04); knob('rushF', uf.frequency, 0.05);
    // A slide of loose snow running beside you: a hiss with a rumble under it. See sluff.js.
    const slide = p.pan(0, mix.board), sg = p.amp(0, slide), sf = p.lp(700, 0.6, sg), loose = start('rip'), under = start('gale'), ul = p.lp(140, 0.8, sg);
    loose.playbackRate.value = 0.5; loose.connect(sf); under.connect(ul); knob('slide', sg.gain, 0.12); knob('slideP', slide.pan, 0.15); knob('slideF', sf.frequency, 0.15); this.snow = null;
    this.pace = 1; this.crouch = 0; this.held = 0; this.lit = false; this.nears = 0; this.nearAt = -9; this.grabAt = -9;
    this.rumble = new Rumble(this);
  }

  // One-shots: `rate` bends pitch and length together, which is what size does to real things.
  fire(name, gain, { rate = 1, pan = 0, to = this.mix.shots, at = 0, glide = 0, lp = 0 } = {}) {
    const s = this.bank.take(name);
    if (!s || gain <= 0.002) return;
    const c = this.ctx, t = c.currentTime + at, src = c.createBufferSource(), g = c.createGain();
    let tail = g;
    src.buffer = s.buf; src.playbackRate.value = rate * this.r.range(0.96, 1.04); g.gain.value = gain; src.connect(g);
    if (lp) { const f = c.createBiquadFilter(); f.frequency.value = lp; f.Q.value = 0.5; g.connect(f); tail = f; }
    if (pan || glide) {
      const q = c.createStereoPanner(); q.pan.setValueAtTime(pan, t); tail.connect(q); tail = q;
      if (glide) q.pan.linearRampToValueAtTime(clamp(pan + glide, -1, 1), t + 0.16);
    }
    tail.connect(to); src.start(t);
    this.shots.push({ tail, g, to, end: t + s.buf.duration / (rate * 0.95) });
    if (this.shots.length > 40) this.shots.shift().tail.disconnect();
  }

  // Time stands still, so nothing that happened before may go on sounding. Not even a bear.
  hush(only) { const t = this.ctx.currentTime; for (const s of this.shots) if (only ? only.includes(s.to) : s.to !== this.mix.ui) s.g.gain.setTargetAtTime(0, t, 0.04); }

  // Every frame. `ride` is false on menus and when paused: the board and the speed go away, the mountain stays.
  update(R, dt, ride) {
    const { k, ctx } = this, now = ctx.currentTime;
    let n = 0; for (const s of this.shots) if (s.end > now) this.shots[n++] = s; else s.tail.disconnect(); this.shots.length = n;

    // Gusts: three slow waves that never line up.
    const gust = 0.5 + 0.22 * Math.sin(now * 0.43) + 0.17 * Math.sin(now * 0.71 + 2) + 0.11 * Math.sin(now * 1.37 + 4);
    const R0 = ride && R ? R : null, v = R0 ? R0.speed || 0 : 0, mode = R0 ? R0.mode : '', air = mode === 'air';
    const fast = sat(v / 37), high = air ? sat((R0.height || 0) / 8) : 0, big = air && R0.air?.big, tuck = R0?.tuck || 0;
    // With nothing underfoot the wind is all there is, so it takes over the higher you go.
    const open = 1 + (big ? 0.5 : 0) + high;
    // When a lesson slows time down, air and snow sink with it: slower, darker, further away.
    const pace = ride ? lerp(0.32, 1, this.pace) : 1, lull = pace ** 0.7, veil = 1 - 0.55 * this.white; // there is no wind to speak of in a cloud
    k.low.set((-0.16 - 0.22 * gust - 0.5 * fast ** 1.5) * lull * veil); // upside down, or it would cancel the middle window where they overlap
    k.mid.set((0.05 + 0.14 * gust * gust + 0.8 * fast ** 1.6 * (0.8 + 0.4 * gust) * open * (1 - 0.25 * tuck)) * lull * veil);
    k.high.set((0.012 * gust + 0.26 * fast ** 2 * open) * lull * lull * veil * veil);
    k.lowF.set(150 + 160 * fast + 60 * gust);
    k.midF.set((360 + 1000 * fast + 180 * gust + 260 * high + 200 * tuck) * lull);
    k.highF.set((1900 + 900 * fast) * lull);
    k.galeR.set(pace); k.roarR.set(pace);
    k.sway.set(0.25 * Math.sin(now * 0.31) - 0.25 * (R0?.edge || 0) * fast);

    const ground = mode === 'ground' ? 1 : 0, roll = smooth(0, 16, v), carve = R0?.carve || 0, slip = R0?.slip || 0;
    const bite = ground * roll * (0.3 + 0.55 * carve + 0.75 * slip) * lull, ice = R0?.surface === 'ice', deep = R0?.powder || 0;
    const soft = R0?.surface === 'powder' ? Math.max(0.6, deep) : deep * 0.5;
    k.hiss.set(ice ? 0 : bite * soft * 1.1);
    const S = ride && this.snow, hard = S ? S.ice : 0, wet = S ? S.wet : 0; // where we are has a say: hard snow scrapes, wet snow is dull
    k.rip.set(ice ? bite * 0.2 : bite * (1 - soft) * 0.9 * (1 - 0.45 * hard));
    k.ice.set(ice ? bite * 0.8 : bite * (1 - soft) * 0.42 * hard);
    k.slide.set(S ? 0.85 * S.slide * lull : 0); if (S && S.slide > 0.01) { k.slideP.set(0.7 * S.pan); k.slideF.set((420 + 1100 * S.slide) * lull); }
    k.hissR.set((0.8 + 0.35 * roll) * pace); k.ripR.set((0.72 + 0.45 * roll + 0.12 * carve - 0.16 * slip) * pace); k.iceR.set((0.75 + 0.5 * roll) * pace);
    k.edge.set((900 + 2400 * roll + 1900 * carve - 900 * slip) * lull * (1 - 0.45 * wet));
    k.lean.set(0.3 * (R0?.edge || 0));
    // Two narrow edges in place of one long one: thinner, brighter, and one a little behind the other.
    const skis = R0?.gear === 'ski' ? 1 : 0; k.twin.set(skis * bite * (ice ? 0.35 : 0.75 - 0.35 * soft));
    if (skis) {
      k.hiss.set(ice ? 0 : bite * soft * 0.85); k.rip.set(ice ? bite * 0.2 : bite * (1 - soft) * 0.65); k.ripR.set((0.86 + 0.52 * roll + 0.14 * carve - 0.14 * slip) * pace); k.hissR.set((0.95 + 0.4 * roll) * pace);
      k.edge.set((1300 + 3000 * roll + 2300 * carve - 1100 * slip) * lull); k.twinR.set((1.02 + 0.60 * roll + 0.10 * carve + 0.03 * Math.sin(now * 2.7)) * pace); k.twinF.set((2300 + 2200 * roll + 1200 * carve) * lull); k.twinP.set(-0.28 + 0.2 * (R0.edge || 0)); k.lean.set(0.22 + 0.2 * (R0.edge || 0));
    }

    const O = ride && this.other; k.other.set(O ? O.gain * 0.55 * lull : 0); if (O && O.gain > 0) { k.otherP.set(O.pan); k.otherR.set((0.66 + 0.4 * smooth(0, 16, O.speed)) * (1 - 0.3 * O.soft) * pace); }

    this.grind(mode === 'grind' ? R0 : null, v, now);
    // An empty meter with the button held flickers on and off many times a second, so a boost must last to be heard.
    const boosting = !!R0?.boosting; if (boosting) this.held += dt;
    if (this.held > 0.05 && !this.lit) { this.lit = true; this.fire('ignite', 0.8, { to: this.mix.far }); }
    if (!boosting) { if (this.held > 0.3) this.fire('vent', 0.35); this.held = 0; this.lit = false; }
    k.roar.set(boosting ? 0.8 * lull : 0, boosting ? 0.05 : 0.14); k.roarF.set(boosting ? 700 + 1500 * smooth(0, 1.6, this.held) : 300);
    const near = big ? sat(1 - (R0.air.eta || 0) / 1.3) : 0;
    k.rush.set(near ** 2 * 0.55, near ? 0.05 : 0.02); k.rushF.set(500 + 2300 * near * near);

    const c = R0?.crouch || 0;
    if (c > 0.35 && this.crouch <= 0.35 && ground) this.fire('creak', 0.2 + 0.15 * this.r(), { rate: this.r.range(0.85, 1.1) * (skis ? 1.3 : 1) });
    this.crouch = c;
  }

  grind(R, v, now) {
    const kind = R && (MADE_OF[R.grind.kind] || 'steel');
    if (kind !== this.rail) {
      if (this.scrape) { this.scrape.g.gain.setTargetAtTime(0, now, 0.03); this.scrape.s.stop(now + 0.3); this.scrape = null; }
      this.rail = kind;
      const take = kind && this.bank.take(kind);
      if (take) {
        const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); g.gain.value = 0;
        s.buffer = take.buf; s.loop = true; s.connect(g); g.connect(this.mix.grind); s.start(now, this.r() * take.buf.duration);
        this.scrape = { s, g, level: new Knob(this.ctx, g.gain, 0.03), rate: new Knob(this.ctx, s.playbackRate, 0.06) };
      }
    }
    if (this.scrape && R) {
      const wob = Math.abs(R.grind.balance || 0), side = R.grind.style === 'boardslide' ? 1.2 : 1;
      this.scrape.level.set((0.45 + 0.5 * smooth(2, 18, v)) * side * (1 + 0.2 * wob)); this.scrape.rate.set(0.8 + 0.4 * smooth(2, 24, v) + 0.08 * wob + (R.gear === 'ski' ? 0.09 : 0));
    }
  }

  // The tip of a pole on the snow: a tick on something hard, hardly more than a breath in powder.
  pole({ side = 1, hard = 0.6 }) { this.fire('clack', 0.05 + 0.13 * hard, { rate: this.r.range(2.0, 2.5), pan: side * 0.35, lp: 2200 + 7000 * hard }); this.fire('burst', 0.05, { rate: 2, pan: side * 0.35 }); }
  pop({ power = 0.5, perfect }) { this.fire('pop', 0.45 + 0.4 * power, { rate: 1.1 - 0.2 * power }); if (perfect) this.fire('tick', 0.3, { rate: 1.3 }); }
  takeoff({ speed = 15, big, kicker }) {
    this.fire('lift', (0.3 + 0.4 * sat(speed / 30)) * (big ? 1.3 : 0.8), { rate: big ? 0.85 : 1.15, to: this.mix.far });
    if (kicker) this.fire('slap', 0.3, { rate: 0.9 });
  }
  land({ quality = 'clean', impact = 4 }) {
    const w = sat((impact - 1) / 11), { far } = this.mix;
    if (!this.band.floating) this.mix.bow(1 - 0.4 * w, 0.03, 0.09); // after a big air the band makes its own entrance
    this.fire('thump', 0.12 + 0.9 * w ** 0.8, { rate: 1.25 - 0.45 * w, to: far });
    this.fire('burst', 0.12 + 1.1 * w, { rate: 1.15 - 0.3 * w, to: far });
    if (quality === 'perfect') this.fire('boom', 0.3 + 0.7 * w, { rate: hz(this.band.chordAt(this.ctx.currentTime).bass) / 55, to: far });
    else this.fire('slap', 0.12 + 0.5 * w, { rate: 1.15 - 0.25 * w });
    if (quality === 'sketchy') this.fire('rattle', 0.6, { rate: 0.95 });
  }
  // Hips or knees into the snow.
  plop({ how, over }) {
    const { far } = this.mix, k = over ? 0.6 : 1;
    this.fire('thump', 0.30 * k, { rate: how === 'kneel' ? 1.5 : 1.25, to: far, lp: 900 });
    this.fire('burst', 0.22 * k, { rate: 1.35, to: far, lp: 2600 });
    this.fire('glove', 0.5, { rate: this.r.range(0.7, 0.85), at: 0.05 });
  }
  // Coming down on something built, not on snow.
  catch(kind) {
    const on = MADE_OF[kind] || 'steel', { far } = this.mix;
    if (on === 'steel') this.fire('clank', 0.5, { rate: this.r.range(0.94, 1.02), to: far });
    if (on === 'log') this.fire('thud', 0.7, { rate: 1.4, to: far });
    this.fire('slap', on === 'box' ? 0.8 : 0.45, { rate: on === 'box' ? 0.85 : 1.15 });
  }
  // Changing grip in the same air is a smaller sound than catching the board.
  grab() {
    const now = this.ctx.currentTime, again = now - this.grabAt < 2; this.grabAt = now;
    this.fire('glove', again ? 0.8 : 1.5, { rate: this.r.range(0.88, 1.12) * (again ? 1.2 : 1), pan: this.r.range(-0.2, 0.2) });
  }
  // Arms wide: the jacket fills and flaps.
  stretch() { this.fire('flag', 0.32, { rate: this.r.range(0.7, 0.85) }); }
  near({ dist = 1, side = 1, what }) {
    const now = this.ctx.currentTime, close = 1 - sat(dist / 3);
    this.nears = now - this.nearAt < 4 ? this.nears + 1 : 0; this.nearAt = now;
    this.fire('pass', 1.1 + 0.7 * close, { rate: (what === 'rock' ? 0.85 : 1) * (1.06 - 0.15 * close), pan: side * 0.25, glide: side * 0.7, to: this.mix.far });
    this.mix.bow(0.62 - 0.12 * close);
  }
  // The poles of a gate: cloth on the side you pass, right away, since the note it sings has to wait for the beat.
  gate({ side = 0 }) { this.fire('flag', 0.2, { rate: this.r.range(0.95, 1.2), pan: clamp(side, -1, 1) * 0.7 }); }
  // Bears, see bears.js. How far off it is and on which side comes with the news.
  bear({ what, dist = 10, pan = 0, size = 1, cub, strength = 1 }) {
    const { far } = this.mix, near = 1 / (1 + (dist / 11) ** 1.5), rate = (cub ? 1.75 : 1.12) - 0.14 * size, lp = clamp(16000 / (1 + dist / 12), 900, 15000), at = { pan: pan * 0.85, rate, lp, to: far };
    if (what === 'paw') this.fire('bearPaw', 0.9 * strength * near * near * size, at);
    else if (what === 'roar') this.fire('bearRoar', 2 * Math.max(near, 0.45), at);
    else if (what === 'chase') this.fire('bearGrowl', 1.2 * Math.max(near, 0.35), { ...at, rate: rate * 1.15 });
    else if (what === 'growl') this.fire('bearGrowl', 0.95 * near, at);
    else if (what === 'caught') { this.fire('bearGrowl', 1, { ...at, rate: rate * 1.2 }); this.fire('thump', 0.8, { pan }); }
    else if (what === 'snort' || what === 'away') this.fire('bearSnort', (what === 'away' ? 0.7 : 0.8) * Math.max(near, 0.16), at);
    else if (what === 'sniff') this.fire('bearSniff', 0.6 * near, at);
  }
  // A knock on wood from the next room. The gate after that is not worth even as much.
  gateMiss(lost) { this.fire('slap', lost ? 0.42 : 0.18, { rate: 0.72, lp: 700 }); }
  brush({ strength = 0.5, what }) {
    const s = sat(strength), rate = this.r.range(0.9, 1.1), pan = this.r.range(-0.4, 0.4), { far } = this.mix;
    if (what === 'post') { this.fire('clack', 0.3 + 0.4 * s, { rate: rate * KNOCK.post[2], pan, to: far }); return; }
    if (what !== 'leg') { this.fire('branch', 0.4 + 0.6 * s, { rate, pan, to: far }); return; }
    // The leg of an arch is padded. A light touch is all foam; the harder the blow, the more of it reaches the pole.
    this.fire('foam', 0.5 + 1.2 * s, { rate: rate * (1.15 - 0.2 * s), pan: pan / 2 });
    this.fire('grunt', 1.3 * s * s, { rate, pan: pan / 2, at: 0.04 });
    this.mix.bow(1 - 0.4 * s, 0.12, 0.12);
  }
  // A tumble is never the same twice: thuds and thrown snow, closer together as the body slows, all of it under a coat of snow.
  crash({ what, impact = 8 }) {
    const { far } = this.mix, w = sat(impact / 18);
    if (what === 'gap') { this.fire('fall', 0.9, { to: far }); return; }
    const [knock, loud, rate] = KNOCK[what] || KNOCK.ground;
    this.fire(knock, loud, { rate, to: far });
    if (what === 'tree') this.fire('branch', 0.8, { to: far, at: 0.05 });
    let t = 0;
    for (let i = 0; i < 5; i++) {
      const v = (0.7 + 0.5 * w) * 0.8 ** i;
      this.fire('thud', v, { at: t, rate: this.r.range(0.8, 1.15), pan: this.r.range(-0.4, 0.4), to: far, lp: 700 });
      this.fire('burst', v * 0.6, { at: t + 0.01, rate: this.r.range(0.75, 1), pan: this.r.range(-0.5, 0.5), to: far, lp: 1500 });
      t += this.r.range(0.2, 0.34) * (1 - i * 0.12);
    }
  }
  ui({ kind }) {
    const { ui } = this.mix, t = this.ctx.currentTime, n = (m, v, dt = 0, on = 'bell') => {
      const x = this.band.play(on, note(m) + this.band.song.SHIFT, t + dt, v, ui, { dear: true, free: true });
      if (x) x.t = t; // promised now: the ride that this very button starts must not cut it short
    };
    if (kind === 'hover') this.fire('tick', 0.35, { to: ui });
    else if (kind === 'click') { n('A5', 0.5); n('D6', 0.5, 0.045); }
    else if (kind === 'back') { n('F#5', 0.5); n('B4', 0.5, 0.06); }
    else if (kind === 'start') { ['D5', 'A5', 'E6', 'F#6'].forEach((m, i) => n(m, 0.6, i * 0.06)); this.fire('lift', 0.6, { to: this.mix.far, rate: 0.8 }); }
  }
}

// ================================================================================================
// 7. GameAudio
// ================================================================================================

// What the title screen and the first second of a run need. The rest arrives a moment later.
const FIRST = ['tick', 'gale', 'pad', 'bell', 'voice', 'lift', 'hiss', 'rip', 'ice', 'roar'], ROARS = ['rumble', 'churn', 'spray', 'whumpf', 'split', 'swallow', 'heart', 'gasp', 'letgo', 'snap', 'block']; // these are for the avalanche alone, see `expect`
const THEN = Object.keys(RECIPES).filter((n) => !FIRST.includes(n) && !ROARS.includes(n));
// Which scoring sound speaks when several things happen in one frame.
const RANK = ['combo', 'zone', 'near', 'trick', 'bank', 'lost', 'done', 'goal'];

export class GameAudio {
  constructor(bus) {
    this.vol = { music: 0.7, sfx: 0.8 }; this.muted = false; this.scene = 'title'; this.ctx = null; this.ready = null; this.errors = 0;
    this.heat = 0.3; this.force = null; // set `force` to 0..1 to hold the intensity still (dev/audio.html)
    this.airborne = false; this.eta = this.clock = this.fell = this.took = 0; this.said = this.down = this.passed = null; this.full = false; this.mult = 1;
    this.held = false; this.low = 1; // see `hold` and `duck`
    this.taken = this.wild = false; this.made = null; this.back = 0; // has the avalanche got them; how far round the camera is looking at it, 0..1; is there one on this run, and its sounds
    this.onair = 1; this.tuner = new Tuner(this, readSong); // the radio. Nothing is on the air between two stations
    this.lesson = null; this.raced = 0; this.pace = 1; this.seen = 0; // what is being taught, the run clock, how fast it runs, the last frame
    const on = (name, fn) => bus.on(name, (d) => this.safe(() => { if (this.mountain && this.awake()) fn(d || {}, this.mountain, this.band); }));
    on('start', (e, m, b) => { this.tuner.ride(); this.airborne = this.taken = false; this.lesson = null; this.heat = 0.3; this.mult = 1; });
    on('pop', (e, m) => m.pop(e));
    on('plant', (e, m) => m.pole(e));
    on('takeoff', (e, m) => m.takeoff(e));
    on('land', (e, m, b) => { this.down = e; b.land(e); this.airborne = false; });
    on('plop', (e, m) => m.plop(e));
    on('grab', (e, m) => m.grab(e)); on('stretch', (e, m) => m.stretch());
    on('brush', (e, m) => m.brush(e));
    on('crash', (e, m, b) => { this.airborne = false; if (e.what !== 'slide') { m.crash(e); b.crash(); } }); // 'buried' comes right after it
    on('respawn', (e, m, b) => { if (!this.taken) b.respawn(); });
    // The avalanche. Once it has them, the song does not come back to its feet: it stays on its quiet page until the board comes up.
    on('slab', (e, m) => m.rumble.slab());
    on('outran', (e, m) => m.rumble.outran());
    on('buried', (e, m, b) => { this.taken = true; m.rumble.buried(); if (b.name !== 'snowed') b.crash(); });
    on('grindStart', (e, m) => { this.down = null; m.catch(e.kind); });
    on('grindEnd', (e, m) => m.fire('slap', 0.35, { rate: 1.3 }));
    on('ui', (e, m) => m.ui(e));
    // One landing can score a combo, a trick and a bank in the same frame, before the band has even heard of it.
    // So scoring sounds are only noted here, and `speak` plays the best of them when the frame is over.
    on('combo', (e) => { this.mult = e.mult || 1; this.say('combo', e); });
    on('trick', (e) => { if (e.kind !== 'gates') this.say('trick', e); }); // a clean line has already found its way home
    on('gate', (e, m) => { this.passed = e; m.gate(e); });
    on('bear', (e, m) => m.bear(e));
    on('gateMiss', (e, m, b) => m.gateMiss(b.slip()));
    on('goal', (e) => this.say('goal', e));
    on('lesson', ({ state }) => {
      this.lesson = state === 'now' || state === 'release' ? state : null;
      if (!this.lesson && this.scene === 'run') this.carryOn();
      if (state === 'done') this.say('done', {});
    });
    on('near', (e, m) => { m.near(e); this.say('near', { mult: 1 + m.nears }); });
    on('bank', (e) => { this.say('bank', e); this.mult = 1; });
    on('comboLost', (e) => { this.say('lost', e); this.mult = 1; });
    on('zone', (e, m, b) => { if (b.zone !== 'other') this.say('zone', e); b.enterZone(e.name); });
    on('boostReady', () => { this.full = true; });
    on('finish', (e, m, b) => { // it has a fanfare of its own, and only a goal may join in
      b.finish(); this.airborne = this.full = false;
      if (this.said?.kind !== 'goal') this.said = null;
    });
    // The click that starts a run often starts the sound too. Its chime plays as soon as there is something to play it on.
    bus.on('ui', (e) => { this.hello = !this.mountain && e?.kind === 'start'; });
    // Browsers only allow sound after a click or a key, so the first one anywhere on the page will do.
    const knock = () => { if (navigator.userActivation?.hasBeenActive !== false) this.unlock(); };
    for (const type of ['click', 'touchend', 'keydown']) addEventListener(type, knock, { capture: true, passive: true });
  }
  say(kind, e) { if (!this.said || RANK.indexOf(kind) >= RANK.indexOf(this.said.kind)) this.said = { mult: this.mult, ...e, kind }; }
  speak(band) {
    const { said, passed } = this;
    // The same goes for landings: one that turns out to be on a rail should not throw up snow.
    if (this.down) this.mountain.land(this.down);
    this.down = null;
    if (passed) band.gate(passed);
    if (said?.kind === 'goal') band.goal(said);
    else if (said && !(passed && RANK.indexOf(said.kind) < RANK.indexOf('trick'))) band.sting(said.kind, said, passed ? 4 : 0); // a gate is its own reward
    if (this.full) band.sting('ready', {}, said ? 6 : 0);
    this.said = this.passed = null; this.full = false;
  }
  // First Tracks stops time while it says which key to press, and slows it once more when it is time to let go. Not always, and
  // not for ever, so what the song does is up to the run clock. Going on again is not: the right key brings it back at once.
  watch(R, dt, band) {
    const ran = R.time - this.raced; this.raced = R.time;
    this.pace = this.lesson && dt > 0 ? clamp(ran / dt || 0, 0, 1) : 1;
    this.mountain.pace = this.pace;
    if (!this.lesson) return;
    if (this.pace < 0.16 && this.lesson === 'now') band.hold(); else if (this.pace < 0.66) band.dip(); else if (this.pace > 0.9) this.carryOn();
  }
  carryOn() {
    const { band, mountain, mix } = this;
    if (band.still) mountain.fire('lift', 0.75, { rate: 1.25, to: mix.far }); // the air is back too
    band.resume();
  }

  // Sound is a luxury. One bad number is shrugged off; if things keep breaking, the game carries on in silence.
  safe(fn) { if (!this.dead) try { return fn(); } catch (e) { this.fail(e, 5); } }
  // After too many errors nobody steers the sound any more. Then nobody could turn it off either, so rather none at all.
  fail(e, limit = 0) { if (!this.errors++) console.warn('Audio trouble:', e); if (this.errors <= limit || this.dead) return; this.dead = true; try { this.mix?.master.disconnect(); } catch { /* there was none */ } }
  awake() { return this.offline || this.ctx.state === 'running'; }

  unlock() {
    this.safe(() => {
      this.wanted = true;
      if (this.muted && !this.held) return; // no need to wake anything for silence
      if (!this.ctx) {
        const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Ctx) return;
        // 20 ms of buffer: too short to feel, long enough to ride out a busy frame. High-end sound cards ask for 96 or
        // 192 kHz, which would double or quadruple all the work below for bats.
        const make = (o) => new Ctx({ latencyHint: 0.02, ...o });
        let ctx = make();
        if (ctx.sampleRate > 50000) { ctx.close(); ctx = make({ sampleRate: 48000 }); }
        this.attach(ctx);
        // Frames stop when the page is busy, so the band also has a clock of its own.
        setInterval(() => this.safe(() => this.tick()), 50);
        document.addEventListener('visibilitychange', () => this.safe(() => { if (this.held) this.setVolume(); else if (document.hidden) ctx.suspend(); if (!document.hidden) this.wake(); }));
      }
      this.wake();
    });
  }
  // Browsers may refuse until the next click, and phones put the context to sleep after a call. Both are fine: ask again then.
  wake() { if ((!this.muted || this.held) && !this.offline && this.ctx.state !== 'running') this.ctx.resume()?.catch?.(() => {}); }
  // People are talking to each other, or want to: then the sound card stays awake, also while the game is silent or another page is looked at. The
  // game itself is not heard there. Without a context yet, there is one now.
  hold(on) { this.held = on; this.low = 1; if (on) this.unlock(); this.setVolume({}, 0.3); this.safe(() => { if (!on && this.ctx && !this.offline && (this.muted || document.hidden)) this.ctx.suspend(); }); }
  // How much of the game is left while people talk: 1 is all of it. For somebody who says something the music steps back and the mountain a little (0.35), while
  // the browser gets to know our microphone everything does (0.1), and then it comes back slowly.
  duck(to) { const { low } = this; if (to === low) return; this.low = to; this.setVolume({}, to < low ? 0.09 : low < 0.2 ? 1 : 0.4); }

  // Builds the engine on any context. Resolves when every sample is in.
  attach(ctx) {
    this.ctx = ctx; this.offline = ctx instanceof OfflineAudioContext;
    const lite = this.lite = !this.offline && (globalThis.matchMedia?.('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) < 4);
    const bank = this.bank = new Bank(ctx.sampleRate);
    this.mix = new Mixer(ctx, bank.raw);
    this.setVolume(this.vol); this.mix.mute.set(this.muted ? 0 : 1);
    if (!this.offline) this.tuner.open(); // whoever left another station on hears nothing of the first song
    this.ready = (async () => {
      await bank.load(FIRST);
      const rest = bank.load(THEN).then(() => bank.stabs());
      if (this.offline) await rest;
      const band = this.band = new Band(ctx, this.mix, bank, lite);
      band.begin(this.scene === 'run' ? 'intro' : this.scene === 'results' ? 'results' : 'title', ctx.currentTime + 0.1);
      this.mountain = new Mountain(ctx, this.mix, bank, band);
      if (this.hello) this.mountain.ui({ kind: 'start' });
      this.tuner.start(band);
      await rest; this.complete = true;
    })().catch((e) => this.fail(e));
    if (this.wild) this.expect(); // they set off without any sound, and turned it on later
    return this.ready;
  }

  // There is an avalanche on this run: its sounds are made while they set off, once a visit. Everybody else does without the wait and the 12 MB.
  expect() { this.wild = true; return this.made ||= this.ready?.then(() => this.bank.load(ROARS, RECIPES, { gently: true })).catch((e) => { this.made = null; this.fail(e, 5); }); }

  // On a ride the band writes 0.2 s ahead, so that it can turn on a sixpence. A menu may have a mountain to raise, which can keep the
  // page busy for a second or two at a time: there it writes further ahead, and if frames stop coming, the wind is told to settle.
  tick() {
    const { band, ctx } = this;
    if (band) this.shelf.tick(); // it wants to know about the silence too
    if (!band || !this.awake()) return;
    this.tuner.tick();
    band.run(this.scene === 'run' || this.scene === 'pause' ? 0.2 : 2);
    if (this.mountain && ctx.currentTime - this.seen > 0.6) { this.mountain.update(null, 0, false); this.mountain.rumble.update(null, 0.05); }
  }

  setScene(name) {
    if (name === this.scene) return;
    const was = this.scene; this.scene = name;
    this.safe(() => {
      const { band, mix, ctx } = this;
      if (!band) return;
      if (name !== 'pause') this.tuner.listen(false);
      band.paused = name === 'pause'; // in the middle of a jump the bells wait too
      if (name === 'title') { this.airborne = this.taken = false; this.said = this.passed = null; band.leave(); return; }
      if (name === 'pause') { mix.shut(360, ctx.currentTime, 0.12); this.mountain?.hush(); }
      else if (was === 'pause') mix.shut(band.lid, ctx.currentTime, 0.12);
      if (name === 'results') { if (band.floating) { this.airborne = false; band.settle(ctx.currentTime, 0.1); } if (band.name !== 'summit') band.go('results'); } // a run without a finish may end in the middle of a jump
    });
  }

  update(R, dt) {
    this.safe(() => {
      if (!this.mountain || !this.awake()) return;
      const { band } = this, ride = this.scene === 'run' && !!R;
      this.seen = this.ctx.currentTime;
      if (ride) this.watch(R, dt, band);
      this.mountain.other = this.other; // see others.js
      this.mountain.snow = this.snow; // see `heard` in particles.js
      const white = ride ? this.white || 0 : 0; this.mountain.white = white; band.veil(white); // see air() in endless.js
      this.mountain.update(R, dt, ride);
      const S = R?.slide; this.mountain.rumble.update(S?.on && (ride || (this.scene === 'results' && S.took)) ? S : null, dt, R?.zone, this.back, white); // the board has it go on down the valley; a replay is without
      band.aloft = ride && R.mode === 'air';
      if (ride) this.follow(R, dt, band); else this.heat = band.place ? 0.9 : 0.5;
      this.speak(band);
      band.heat = this.force ?? Math.max(this.heat, band.heat > this.heat ? damp(band.heat, this.heat, 0.12, dt) : 0);
      this.tick();
    });
  }

  // Turn the ride into one number the band can feel, and spot the moments that change the song.
  follow(R, dt, band) {
    const v = R.speed || 0, mult = R.combo?.mult || 1, { mode } = R, air = mode === 'air', eta = R.air?.eta || 0;
    this.taken = R.slide?.took > 0; // from the ride itself: whoever is muted hears of no event, neither that it has them nor that they set off again
    const want = R.rest ? 0.26 - 0.16 * smooth(1, 6, R.restT) : 0.26 + 0.42 * smooth(4, 34, v) + 0.16 * sat((mult - 1) / 5) + (R.boosting ? 0.2 : 0) + 0.05 * (R.carve || 0);
    const { fear } = this.mountain.rumble.out, hot = this.taken ? 0.12 : Math.max(want, fear && 0.3 + 0.68 * fear); // the closer the avalanche, the more of the band is on its feet
    this.heat = damp(this.heat, hot, hot > this.heat ? 1.4 : 0.3, dt);
    band.cap = Math.min(1, band.cap + dt * (mode === 'crash' ? 0 : 0.09));

    const now = this.ctx.currentTime;
    if (air && R.air?.big && !this.airborne && band.sec.groove) {
      this.airborne = true; this.eta = eta; this.clock = now; this.fell = this.took = 1 / 6;
      band.float();
    }
    if (band.floating && air) {
      // When will we touch down? Big airs run in slow motion that lets go just before landing, and a slow machine
      // stretches them further, so compare how fast the time to landing shrinks with how fast the audio clock runs.
      const lap = now - this.clock, keep = Math.exp(-6 * lap);
      if (lap < 0.25) { this.fell = this.fell * keep + clamp(this.eta - eta, 0, 0.05); this.took = this.took * keep + lap; }
      const pace = clamp(this.fell / this.took, 0.4, 1.2);
      this.eta = eta; this.clock = now;
      band.touch = now + eta / lerp(1, pace, sat(eta / 1.2));
    }

    // Safety nets, for when an event never came, or came before there was anyone to hear it.
    if (R.zone) band.enterZone(R.zone);
    if (band.floating && !air) { this.airborne = false; band.land({}); }
    if (band.name === 'snowed' && mode !== 'crash' && v > 3 && !this.taken) band.respawn();
    if ((band.name === 'title' || band.name === 'results') && mode !== 'ready' && mode !== 'finish' && !band.pending) band.go('intro');
  }

  // ---- The radio ----
  // What the game asks of it, see tuner.js: another station, the next song or the one before, a certain song, any order, and the real thing
  // instead of the quiet pages while somebody chooses by ear.
  get station() { return this.tuner.order.station; }
  get shelf() { return this.tuner.shelf; }
  tune(id, quiet) { return this.tuner.tune(id, { quiet }); }
  skip(by) { return this.tuner.skip(by); }
  pick(song, station) { return this.tuner.pick(song, station); }
  mixed(on) { this.tuner.mixed(on); }
  listen(on) { this.safe(() => this.tuner.listen(!!on)); }
  tuned(id) { return this.tuner.tuned(id); }

  setVolume({ music = this.vol.music, sfx = this.vol.sfx } = {}, tc = 0.03) {
    this.vol = { music, sfx };
    this.safe(() => {
      if (!this.mix) return;
      const { mix, ctx, low } = this, t = ctx.currentTime, away = this.held && document.hidden ? 0 : 1, m = music ** 1.5 * low * away, s = sfx ** 1.5 * (low < 0.2 ? low : 0.4 + 0.6 * low) * away; // so the sliders feel even
      mix.loud(m * this.onair, t, tc);
      mix.radio.gain.setTargetAtTime(m, t, tc);
      for (const g of [mix.sfx, mix.inner, mix.sVerb, mix.sEcho]) g.gain.setTargetAtTime(s, t, tc);
    });
  }
  // Muted means asleep, so silence costs nothing.
  setMuted(m) {
    this.muted = !!m;
    if (!m && this.wanted && !this.ctx) this.unlock();
    this.safe(() => {
      if (!this.mix || this.offline) return;
      this.wake(); this.mix.mute.set(m ? 0 : 1);
      if (m) setTimeout(() => this.safe(() => { if (this.muted && !this.held) this.ctx.suspend(); }), 200);
    });
  }
}
