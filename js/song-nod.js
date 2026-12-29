// Loose Bolts: Nod If You're Cold. One riff, as heavy as the groomer, on strings let down until they flap. The drummer hits half as
// often and twice as hard, somebody has brought a cow bell, and above it all there is a tune that everybody knows the second time. D minor, 128:
// at 120 the threes of this song ticked exactly as fast as the twos of the old one, and going from one to the other one heard no change.
import bolts from './song-bolts.js';
import { string } from './strings.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, walk, pick } = words, band = bolts(words);

  // Three steps to a beat. The second sixteenth of each comes a third of one late and the third two thirds (LAZY and ROLL), so '999.' is a triplet,
  // '9.9.' limps, and the fourth is a breath before the next beat. A note lasts as long as it is written only if both its ends are moved as well.
  const LIMP = [0, 1 / 3, 2 / 3, 1 / 3], limp = (bar) => bar.map((n, i) => n && { ...n, len: n.len + LIMP[(i + n.len) % 4] - LIMP[i % 4] }), song = (s) => limp(tune(s)), hand = (bars) => bars.map(limp);

  const CHORDS = {
    Dm: chord('D1',  'F3 A3 D4 F4 A4'),
    Gd: chord('D1',  'G3 A#3 D4 G4 A#4', 'G1'), // G minor, but the D stays where it is
    Bb: chord('A#1', 'F3 A#3 D4 F4 A#4'),
    C:  chord('C2', 'G3 C4 E4 G4 C5'),
    F:  chord('F1', 'F3 A3 C4 F4 A4'),
    Gm: chord('G1',  'G3 A#3 D4 G4 A#4'),
    G:  chord('G1',  'G3 B3 D4 G4 B4'),         // the light, whenever it comes in
    A:  chord('A1',  'A3 C#4 E4 A4 C#5'),
    Eb: chord('D#1', 'G3 A#3 D#4 G4 A#4'),      // a stair that is not on the plan
    D:  chord('D1',  'F#3 A3 D4 F#4 A4'),         // major, now that everybody is inside
  };

  // Riffs are written two octaves above what they sound.
  // Doom, da DAH-dah. Every other bar the head goes down a little less far, then it is lifted, and dropped.
  const NOD = song(`
    D4:5 r:1 D4:2 A#4:2 A4:5 r:1                | D4:5 r:1 D4:2 G#4:2 G4:5 r:1           |
    D4:5 r:1 D4:2 F4:2 G4:2 G#4:2 A4:1 r:1     | C5:2 A4:2 G4:2 F4:2 D4:5 r:3         |
    D4:5 r:1 D4:2 A#4:2 A4:5 r:1                | D4:5 r:1 D4:2 G#4:2 G4:5 r:1           |
    A#4:5 r:1 A#4:2 C5:5 r:1 C5:2             | C#5:3 r:5 D5:3 r:5                      `);
  // What one sings to it. It holds on where the riff moves and moves where the riff holds on: up a fifth and stay, over the top and down and stay.
  // In the fourth bar it waits until the riff has run down the stairs. The second time it does not come down.
  const COLD = song(`
    D5:4 F5:2 D5:2 A5:7 r:1 | A#5:4 A5:2 G5:2 D5:7 r:1  | F5:4 G5:2 F5:2 D5:7 r:1  | r:8 A4:2 C5:2 D5:3 r:1 |
    D5:4 F5:2 D5:2 A5:7 r:1 | A#5:4 A5:2 A#5:2 D6:7 r:1 | D6:4 C6:2 A#5:2 C6:6 G5:2 | A5:12 r:4 `);
  const COLDER = song(`
    A4:4 D5:2 A4:2 F5:7 r:1 | G5:4 F5:2 D5:2 A#4:7 r:1 | D5:4 E5:2 D5:2 A4:7 r:1     | r:8 F4:2 G4:2 A4:3 r:1 |
    A4:4 D5:2 A4:2 F5:7 r:1 | G5:4 F5:2 G5:2 A#5:7 r:1 | A#5:4 G5:2 F5:2 G5:6 E5:2  | E5:12 r:4 `);
  // The wide one, for when the clouds open. The third chord is the one that lets the light in, and the fourth takes a little of it back.
  const ALP = song(`
    F5:8 A5:7 r:1 | G5:4 E5:2 G5:2 C6:7 r:1 | B5:8 D6:4 B5:4      | A#5:6 A5:2 F5:7 r:1 |
    F5:8 A5:7 r:1 | G5:4 E5:2 G5:2 E6:7 r:1  | D6:4 B5:4 G5:4 B5:4 | C#6:8 E6:6 r:2 `);
  const ALPS = song(`
    C5:8 F5:7 r:1 | E5:4 C5:2 E5:2 G5:7 r:1  | G5:8 B5:4 G5:4      | D5:6 D5:2 A#4:7 r:1 |
    C5:8 F5:7 r:1 | E5:4 C5:2 E5:2 C6:7 r:1 | B5:4 G5:4 D5:4 G5:4 | A5:8 C#6:6 r:2 `);
  const SOLO = song(`
    r:16 | r:16 | r:16 | r:16 | D5:1 F5:1 G5:2 A5:5 r:1 G5:2 A5:1 C6:1 D6:1 r:1 | D6:6 C6:2 A#5:4 G5:3 r:1 |
    A#5:1 A5:1 F5:2 A#5:1 A5:1 F5:2 C6:1 A#5:1 G5:2 C6:1 A#5:1 G5:2           | C#6:6 D6:2 E6:7 r:1        `);
  // Something has come loose further up.
  const SLIP = song(`
    r:4 F4:3 r:5 G#4:2 G4:2   | r:4 F4:3 r:5 D#4:2 D4:2  | r:4 A#4:3 r:5 C5:2 A#4:2 | r:4 A4:3 r:5 C#5:2 A4:2 |
    r:4 F4:3 r:5 G#4:2 G4:2   | r:4 F4:3 r:5 C5:2 A4:2  | r:4 D#4:3 r:5 G4:2 D#4:2  | A4:2 A4:2 A4:2 A4:2 C#5:3 r:5 `);
  const LOOK = song(`
    D5:8 F5:8  | A5:12 G#5:3 r:1 | F5:8 A#5:8   | A5:4 E5:4 C#5:7 r:1 | D5:8 F5:8 | A5:8 C6:8 | A#5:12 G5:4 | A5:8 r:8 `);
  // Three steps at a time.
  const SPILL = song(`
    D6:1 C6:1 A5:2 C6:1 A5:1 G5:2 A5:1 G5:1 F5:2 G5:1 F5:1 D5:2     | F5:4 D5:4 F5:4 G#5:2 G5:2 |
    A#5:1 A5:1 F5:2 A5:1 F5:1 D5:2 F5:1 D5:1 A#4:2 D5:3 r:1          | E5:4 A5:4 C#6:7 r:1          |
    D6:6 C6:2 A5:4 F5:4                                              | G5:1 F5:1 D5:2 G5:1 F5:1 D5:2 G5:1 F5:1 D5:2 G5:1 F5:1 D5:2 |
    A#5:1 G5:1 D#5:2 G5:1 D#5:1 A#4:2 D#5:4 G5:4                        | A5:4 C#6:4 E6:7 r:1          `);
  // Everybody jumps at once, and then nobody dares to.
  const HOP = song(`
    D4:2 D4:1 r:5 F4:2 D4:1 r:5   | G4:2 F4:2 D4:3 r:5 A4:1 A4:1 A4:1 r:1     | G4:2 G4:1 r:5 A#4:2 G4:1 r:5   | C5:2 A#4:2 G4:3 r:5 D5:1 D5:1 D5:1 r:1 |
    D4:2 D4:1 r:5 F4:2 D4:1 r:5   | C5:2 C5:1 r:5 G4:2 C5:1 r:5             | A#4:2 A#4:1 r:5 F4:2 A#4:1 r:5 | A4:3 r:1 A4:3 r:1 C#5:4 r:4              `);
  const HOPPED = song(`
    r:4 A5:2 F5:1 r:5 D5:2 F5:1 r:1 | r:8 G5:1 G#5:1 A5:2 r:4 | r:4 A#5:2 G5:1 r:5 D5:2 G5:1 r:1   | r:8 A#5:1 B5:1 C6:2 r:4 |
    r:4 F5:2 A5:1 r:5 C6:2 A5:1 r:1 | r:4 G5:2 E5:1 r:5 C5:2 E5:1 r:1 | r:4 F5:2 D5:1 r:5 A#4:2 D5:1 r:1 | r:2 E5:1 r:3 E5:1 r:1 A5:6 r:2 `);
  // Two knocks on one wall and a long slide down it; and the others, from the other wall, three on the beat as if they were pulling a rope.
  const HEAVE = song(`
    D5:3 r:1 D5:3 r:1 A5:6 F5:2  | D5:4 r:12  | C5:3 r:1 C5:3 r:1 G5:6 E5:2 | C5:4 r:12 |
    A#4:3 r:1 D5:3 r:1 F5:6 D5:2 | A#5:4 r:12 | C#6:3 r:1 A5:3 r:1 E5:6 A5:2   | C#5:4 r:12 `);
  const HO = song(`
    r:16 | r:4 D5:3 r:1 F5:3 r:1 D5:4  | r:16 | r:4 C5:3 r:1 E5:3 r:1 C5:4 |
    r:16 | r:4 A#4:3 r:1 D5:3 r:1 F5:4 | r:16 | r:4 A4:3 r:1 C#5:3 r:1 E5:4 `);
  // Nobody here but us trees.
  const TIPTOE = song(`
    A4:6 C5:2 D5:8  | F5:6 E5:2 D5:4 C5:4 | D5:6 A#4:2 G4:8 | A#4:6 C5:2 D5:8 | F5:6 D5:2 A#4:8 | C5:6 D5:2 F5:8 | G5:6 F5:2 D5:4 A#4:4 | C#5:8 E5:6 r:2 `);
  const THAW = song('F5:12 D5:4 | A#4:14 r:2 | C5:12 A4:4 | F5:14 r:2 | G5:12 A#5:4 | A5:8 F5:8 | E5:12 G5:4 | E5:14 r:2');
  // The night over the valley, two bars to a chord, and one note in it that is lighter than it ought to be.
  const WIDE = song(`
    D5:12 E5:4      | F5:12 A5:4    | B5:12 A5:4    | G5:14 r:2 |
    F5:8 A#5:8     | A5:12 F5:4    | D5:8 F5:8    | E5:14 r:2 `);
  // The wide one again, with the boots off.
  const SOCKS = song(`
    F5:8 A5:7 r:1 | G5:4 E5:2 G5:2 C6:7 r:1 | B5:8 D6:4 B5:4      | A#5:6 A5:2 F5:7 r:1 |
    F5:8 A5:7 r:1 | G5:4 E5:2 G5:2 C6:7 r:1 | D6:4 B5:4 G5:4 A5:4 | F#5:14 r:2 `);
  // Stair by stair, and the riff has to be carried up as well.
  const HAUL = song(`
    D4:5 r:1 D4:2 A#4:2 A4:5 r:1 | D#4:5 r:1 D#4:2 B4:2 A#4:5 r:1 | F4:5 r:1 F4:2 C#5:2 C5:5 r:1 | G4:5 r:1 G4:2 D#5:2 D5:5 r:1 | A4:5 r:1 A4:2 F5:2 E5:5 r:1 | A4:2 A4:2 A4:2 A4:2 C#5:3 r:5 `);
  const HAULED = song('D5:16 | D#5:16 | F5:16 | G5:16 | A5:16 | A5:8 C#6:4 r:4');
  const BRACE = song('A#4:2 A#4:2 r:4 A#4:2 A#4:2 r:4 | C5:2 C5:2 r:4 C5:2 C5:2 C5:2 C5:2 | C#5:2 C#5:2 C#5:2 C#5:2 r:8');

  const GROOVES = {
    step: kit({
      kick: '9.....8...8..... | 9.....8...8...7.', snare: '........9....... | ........9.......', slam: '........9....... | ........9.......', ghost: '..3.2.....3.2... | ..3.2.....3.2.2.', cow: '8...6...8...6... | 8...6...8...6...',
      hat: '7.4.7.4.7.4.7.4. | 7.4.7.4.7.4.7.4.', ride: '9...7...9...7... | 9...7...9...7...', smash: '8...6...8...6... | 8...6...8...6...',
    }),
    wide: kit({
      kick: '9.....9.....8.8. | 9.....9.....9...', snare: '........9....... | ........9.......', slam: '........9....... | ........9.......', ghost: '..2.2.....3..... | ..2.2.....3.....',
      hat: '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.6.4.', ride: '8...8...8...8... | 8...8...8...8...', smash: '9...7...8...7... | 9...7...8...7...',
    }),
    // Both feet.
    steep: kit({
      kick: '999.....999..... | 999.....999...8.', snare: '....9.......9... | ....9.......9...', slam: '....6.......7... | ....6.......7...', hat: '8...8...8...8... | 8...8...8...8...', ride: '9...9...9...9... | 9...9...9...9...', smash: '8.......7....... | 8.......7.......',
    }),
    // One cow, alone.
    dodge: kit({
      kick: '9.9.....9.9..... | 9.9.9.......999.', snare: '........9....... | ........9.......', slam: '........7....... | ........9.......', cow: '....9.......9... | ......8.........', ride: '8...8...8...8... | 8...8...8...8...', smash: '8.......8....... | 8.......8.......',
    }),
    bounce: kit({
      kick: '9.......9....... | 9.......9.....8.', snare: '........9....... | ........9.......', slam: '........8....... | ........8.......', low: '9...999......... | 9...999.........', mid: '............999. | ............99..', high: '................ | ..............9.',
      ride: '....7.......7... | ....7.......7...', smash: '8.......8....... | 8.......8.......',
    }),
    weave: kit({
      kick: '8.....6......... | 8.....6...6.....', rim: '........8....... | ........8.....4.', cow: '4.......3....... | 4.......3...2...', hat: '6.3.5.3.6.3.5.3. | 6.3.5.3.6.3.5.3.', ride: '5.......5....... | 5.......5.......',
    }),
    half: kit({ kick: '9.........7..... | 9.....7...7.....', snare: '........8....... | ........8.......', slam: '........9....... | ........9.......', hat: '................ | ................', ride: '7...5...7...5... | 7...5...7...5...', smash: '7............... | ................' }),
    rest: kit({ kick: '7.......5....... | 7.......5.....4.', rim: '....5.......5... | ....5.......5...', hat: '5.3.5.3.5.3.5.3. | 5.3.5.3.5.3.5.3.', cow: '................ | ..............3.' }),
  };
  const out = { hat: '................', ride: '................', smash: '................', ghost: '................', cow: '................', low: '................', mid: '................', high: '................' };
  const FILLS = [
    kit({ ...out, kick: '9.......9.......', snare: '........9.......', slam: '9.......9.......', cow: '....9.......9...' }), // everybody waits for the cow
    kit({ ...out, kick: '9.......9.......', snare: '........9.......', high: '....999.........', mid: '............9...', low: '.............99.' }),
    kit({ ...out, kick: '9.......9.......', snare: '........9...999.', low: '....999.........' }),
    kit({ ...out, kick: '9.......9.......', snare: '......9.9.......', slam: '........9.......', mid: '............99..', low: '..............9.' }),
  ];
  const NUDGE = kit({ ride: '9...7...9.......', smash: '8...6...8.......' }); // a breath

  const low = [note('D1'), note('C#2')], deep = [note('D4'), note('C#5')];
  const PARTS = {
    ring:   { on: 'slab', low: deep, vel: 0.9, release: 0.05, need: 0.1, bars: hand(walk('R----.R-R------. | R----.R-R---n--.')) },
    hold:   { on: 'slab', low: deep, vel: 0.8, release: 0.1, need: 0.15, bars: hand(walk('R--------------.')) },
    heave:  { on: 'slab', low: deep, vel: 0.95, release: 0.04, need: 0.1, bars: hand(walk('R---....R---.... | R---....R-..R-n-')) },
    gallop: { on: 'stomp', low: deep, vel: 1, release: 0.02, need: 0.1, bars: hand(walk('RRR.....RRR.....')) },
    creep:  { on: 'stomp', low: deep, vel: 0.8, release: 0.03, need: 0.15, bars: hand(walk('R.....R.....R.R. | R.....R.........')) },
    four:   { on: 'four', low, vel: 0.95, release: 0.04, bars: hand(walk('R-----R-5-----R- | R-----R-5---n---')) },
    long:   { on: 'four', low, vel: 0.9, release: 0.08, bars: walk('R--------------- | R-------5-------') },
    drip:   { on: 'clean', from: note('A3'), vel: 0.62, tail: 0.5, release: 0.15, bars: hand(pick('0.2.4...3.2..... | 1.3.4...2.3.....')) },
    brook:  { on: 'clean', from: note('A3'), vel: 0.52, tail: 0.12, release: 0.1, sway: 0.4, bars: hand(pick('024.531.246.432. | 135.642.135.420.')) },
  };
  const dry = { ...NODRUMS, slam: NEVER, cow: NEVER, smash: NEVER, high: NEVER, mid: NEVER, low: NEVER }, far = { ...dry, kick: 0, cow: 0, hat: 0 };
  const slab = (score, o) => ({ score, on: 'slab', vel: 0.95, ...o }), wail = (score, o) => ({ score, on: 'wail', vel: 0.85, ...o }), also = (score, o) => wail(score, { vel: 0.6, need: 'more', ...o });
  const slide = (score, o) => ({ score, on: 'slide', vel: 0.85, ...o }), crowd = (score, o) => ({ score, on: 'crowd', vel: 0.8, down: 12, ...o });
  const FALL = list('Dm Gd Dm Dm Dm Gd Bb A');
  const SECTIONS = {
    title: { chords: list('Dm Dm G G Bb Bb Dm A'), loud: 1.25, parts: list('drip long'), need: dry, takes: [[slide(WIDE, { vel: 0.9 })], [crowd(WIDE, { vel: 0.55 })]], then: 'title' },
    // It comes up the valley, and one hears the cow first.
    intro: { chords: list('Dm Gd Dm Dm'), groove: 'step', need: far, takes: [[slab(NOD)]], lanes: { drum: [900, 1400, 2400, 5000, 14000], riff: [260, 420, 800, 2000, 9000] }, then: 'build' },
    dropin: { chords: list('Dm Gd Dm'), groove: 'step', need: far, takes: [[slab(NOD)]], lanes: { drum: [1200, 2200, 5000, 14000], riff: [350, 700, 1800, 9000] }, then: 'build' },
    build: { chords: list('Bb C A'), groove: 'steep', need: { ...far, snare: NEVER, cow: NEVER }, takes: [[slab(BRACE)]], lanes: { drum: [6000, 9000, 13000, 18000] }, gap: true, then: null },
    fall: { chords: FALL, groove: 'step', drop: true, takes: [[slab(NOD), wail(COLD)], [slab(NOD), wail(COLD), crowd(COLD, { to: 64, vel: 0.85 }), also(COLDER, { from: 64 })], [slab(NOD), crowd(COLD, { to: 64 }), wail(SOLO)], [slab(NOD), crowd(COLD), wail(COLD, { from: 64 })]] },
    sunrise: { chords: list('F C G Bb F C G A'), groove: 'wide', parts: list('ring'), drop: true, takes: [[wail(ALP), also(ALPS)], [wail(ALP), crowd(ALP, { to: 64, vel: 0.7 }), crowd(ALPS, { from: 64, vel: 0.7 })], [crowd(ALP, { to: 64 }), wail(ALP, { from: 64 }), crowd(ALPS, { from: 64, vel: 0.7 })]] },
    couloir: { chords: list('Dm Dm Bb A Dm Dm Eb A'), groove: 'steep', parts: list('gallop'), drop: true, dark: true, takes: [[slab(SLIP), wail(LOOK, { from: 64 })], [slab(SLIP), wail(LOOK)], [slab(SLIP), wail(SPILL)]] },
    boulders: { chords: list('Dm Dm Gm Gm Dm C Bb A'), groove: 'dodge', drop: true, takes: [[slab(HOP)], [slab(HOP), wail(HOPPED)], [slab(HOP), crowd(HOPPED, { to: 64 }), wail(HOPPED, { from: 64 })]] },
    gully: { chords: list('Dm Dm C C Bb Bb A A'), groove: 'bounce', parts: list('heave'), drop: true, takes: [[wail(HEAVE, { sway: -0.5 }), slide(HO, { sway: 0.5, vel: 1 })], [wail(HEAVE, { sway: -0.5 }), crowd(HO, { sway: 0.5, vel: 0.95 })], [crowd(HEAVE, { sway: -0.5, vel: 0.95 }), wail(HO, { sway: 0.5 })]] },
    glades: { chords: list('Dm Dm Gm Gm Bb F Gm A'), loud: 1.25, groove: 'weave', parts: list('four creep'), drop: true, takes: [[crowd(TIPTOE, { to: 64, vel: 0.75 }), slide(TIPTOE, { from: 64, vel: 1.1 })], [slide(TIPTOE, { vel: 1.1 })], [slide(TIPTOE, { to: 64, vel: 1.1 }), crowd(TIPTOE, { from: 64, vel: 0.75 })]] },
    creek: { chords: list('Bb Bb F F Gm Dm C A'), groove: 'weave', parts: list('long brook'), drop: true, takes: [[crowd(THAW, { to: 64, vel: 0.7 }), slide(THAW, { from: 64, vel: 1.1 })], [slide(THAW, { vel: 1.1 })]] },
    open: { chords: list('Dm Dm G G Bb Bb Dm A'), groove: 'half', parts: list('hold drip'), takes: [[slide(WIDE)], [crowd(WIDE, { vel: 0.7 }), slide(WIDE, { from: 64 })]] },
    climb: { chords: list('Dm Eb F G A A'), groove: 'bounce', takes: [[slab(HAUL), wail(HAULED), crowd(HAULED, { vel: 0.6 })]] },
    glory: { chords: FALL, groove: 'step', need: { more: 0, smash: 0.3 }, drop: true, takes: [[slab(NOD), wail(COLD), also(COLDER), crowd(COLD, { vel: 0.7 })], [slab(NOD), wail(COLD), also(COLDER), crowd(COLD, { vel: 0.7 })]] },
    snowed: { chords: list('Dm Dm Bb Bb'), parts: list('drip'), need: dry, takes: [[]], then: 'snowed' },
    dig: { chords: list('Dm Eb Gm A'), groove: 'step', parts: list('gallop'), need: { ...far, snare: NEVER, gallop: 0 }, takes: [[]], lanes: { drum: [600, 1300, 3000, 7000, 15000], riff: [400, 800, 1800, 5000, 12000] }, gap: true, then: null },
    summit: { chords: list('Bb C'), parts: list('hold'), need: { ...dry, hold: 0 }, takes: [[crowd(song('F5:6 G5:2 A5:4 A#5:4 | C6:14 r:2'), { vel: 0.75 })]], then: 'results' },
    results: { chords: list('F C G Bb F C G D'), groove: 'rest', parts: list('long drip'), need: { ...dry, kick: 0, rim: 0, hat: 0, cow: 0 }, takes: [[slide(SOCKS, { vel: 1 })], [crowd(SOCKS, { vel: 0.55 })]], then: 'results' },
  };

  return {
    BAND: 'bolts', BPM: 128, LAZY: 1 / 3, ROLL: 2 / 3, SHIFT: 3, KEY: [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11], HOME: 'Dm', CHORDS, SECTIONS, GROOVES, FILLS, NUDGE, PARTS, BASS: {}, COMPS: {}, LANES: list('smash high mid low cow slam'),
    PLAYLIST: { ...band.PLAYLIST, 'The creek': list('creek open creek glades'), 'Dark timber': list('glades creek open glades'), 'The roots': list('gully creek gully') },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, choir: NEVER, hat: 0.1, kick: 0.1, snare: 0.12, slam: 0.12, ghost: 0.4, open: NEVER, cow: 0.1, ride: 0.62, smash: 0.7, high: 0.15, mid: 0.15, low: 0.15, more: 0.55 },
    BARE: true, PUMP: 0.12, GAIN: -1.1, ECHO: 4, LATE: { snare: 0.009, slam: 0.009 },
    HOW: { slab: { hold: 1, release: 0.035 }, wail: { hold: 1, release: 0.06 }, slide: { hold: 1, release: 0.2 }, crowd: { hold: 0.97, release: 0.08 } },
    FADER: band.FADER,
    DESK: {
      ...Object.fromEntries(list('kick snare ghost rim hat open ride smash high mid low four clean').map((n) => [n, band.DESK[n]])),
      hat: [-16.5, 'drums', 0, 0], ride: [-16.5, 'drums', -20, 0], smash: [-17, 'drums', -18, 0],
      slab: [-6.6, 'riff', -21, 0], stomp: [-8.4, 'riff', -25, 0], wail: [-12.8, 'tape', -14, -13], slide: [-11, 'tape', -11, -13], crowd: [-13, 'tape', -11, -20], cow: [-11, 'drums', -14, -20], slam: [-8.5, 'drums', -14, 0], snare: [-10.5, 'drums', -20, 0],
    },
    RECIPES: {
      ...Object.fromEntries(list('kick snare hat smash high mid low four clean').map((n) => [n, band.RECIPES[n]])),
      // One finger across three strings that are tuned as low as they go, twice, and between the two a bass that has no manners.
      slab: { ...pitched([60, 63, 66, 69, 72], 2.5, (p, f) => {
        const F = f / 4;
        for (const side of [-0.85, 0.85]) {
          const amp = cliff(p, 24, p.pan(side, p.amp([[0, 1], [2.2, 1], [2.46, 0]])));
          [1, 1.5, 2].forEach((k, i) => string(p, F * k * (1 + side * 0.0008), amp, { len: 2.5, v: [0.65, 0.45, 0.35][i], when: 0.002 + i * 0.005 + p.r() * 0.004, ring: 7, dull: 0.3, pick: 0.7, rate: 24000 }));
        }
        tail(p, F, 2.5);
      }), ch: 2 },
      // The same with the heel of the hand on it.
      stomp: { ...pitched([60, 66, 72], 0.32, (p, f) => {
        const F = f / 4;
        for (const side of [-0.85, 0.85]) {
          const amp = cliff(p, 20, p.pan(side));
          [1, 1.5].forEach((k, i) => string(p, F * k, amp, { len: 0.32, v: 0.7, when: i * 0.003 + p.r() * 0.002, ring: 0.3, dull: 0.8, pick: 0.6, cut: 0.28, rate: 24000 }));
        }
        tail(p, F, 0.32);
      }), ch: 2 },
      // A fuzz with a foot on the wah: every note opens its mouth, and the long ones begin to howl an octave up.
      wail: pitched([64, 69, 74, 79, 84], 2.5, (p, f) => {
        const top = Math.max(1, f / 420), wow = [[0, 520 * top], [0.13, 1450 * top], [0.6, 1100 * top], [2.5, 900 * top]], out = p.hp(200, 0.5, p.lp(6500, 0.6)), box = p.ctx.createGain();
        box.connect(p.bp(wow, 1.1, p.amp(1.6, out))); box.connect(p.lp(1100 * top, 0.7, p.amp(0.35, out))); box.connect(p.hp(2600, 0.6, p.amp(0.4, out)));
        const s = string(p, f, p.lp(3400 * top, 0.6, p.comp(-34, 6, 12, 0.002, 0.14, p.amp(1.4, p.drive(6, box)))), { len: 2.5, ring: 6, dull: 0.3, pick: 0.55, at: 0.25, cut: 2.46 });
        p.osc('sine', 5.2, [[0, 0], [0.28, 0], [0.7, 20], [2.5, 26]], s.detune); p.osc('sine', f * 2, [[0, 0], [0.6, 0], [1.5, 0.12], [2.46, 0]], out);
      }),
      // A bottle neck on one string, a long way off.
      slide: pitched([66, 71, 76, 81], 2.5, (p, f) => {
        const amp = p.hp(120, 0.6, p.peak(900, 0.8, 3, p.drive(1.6, p.lp(3600, 0.6)))), s = string(p, f, amp, { len: 2.5, v: 0.8, ring: 4, dull: 0.45, pick: 0.35, at: 0.3, cut: 2.46 }), o = p.osc('triangle', f, [[0, 0], [0.05, 0.2], [0.9, 0.14], [2.46, 0]], amp);
        for (const d of [s.detune, o.detune]) { p.curve(d, [[0, -130], [0.03, -105], [0.1, 0]]); p.osc('sine', 4.8, [[0, 0], [0.4, 0], [0.9, 22], [2.5, 30]], d); }
      }),
      // Everybody who has a cup of something in their hand. They do not know the words, because there are none.
      crowd: { ...pitched([57, 63, 69], 2.3, (p, f) => {
        for (const side of [-0.7, 0, 0.7]) {
          const throat = p.ctx.createGain(), to = p.pan(side); for (const [F, q, v] of [[470, 4.5, 1], [840, 6, 0.6], [2500, 6, 0.09]]) throat.connect(p.bp(F * p.r.range(0.95, 1.05), q, p.amp(v, to)));
          for (let i = 0; i < 3; i++) {
            p.at = p.r() * 0.045; // nobody starts at quite the same moment, and nobody quite on the note
            const o = p.osc('sawtooth', f * p.r.range(0.99, 1.01), [[0, 0], [0.06, 0.4], [2, 0.36], [2.24, 0]], throat);
            p.curve(o.detune, [[0, -p.r.range(60, 160)], [0.1, 0]]); p.osc('sine', p.r.range(4.4, 5.9), [[0, 0], [0.35, 0], [0.9, p.r.range(12, 24)], [2.24, 20]], o.detune);
          }
          p.at = 0; p.noise([[0, 0], [0.08, 0.05], [2.28, 0]], throat, 'pink');
        }
      }), ch: 2 },
      // Hammered out of sheet iron by somebody who had never seen a bell. It is in tune by accident.
      cow: { variants: 2, ...shot(0.5, (p) => {
        const k = 1.1225 * p.r.range(0.99, 1.01), out = p.hp(300, 0.6);
        for (const [f, v, d] of [[523, 0.6, 0.42], [786, 0.5, 0.3], [1190, 0.22, 0.16], [1735, 0.16, 0.1], [2480, 0.08, 0.06]]) p.osc('triangle', f * k, [[0, 0], [0.0008, v], [d * 0.25, v * 0.35], [d, 0]], out);
        p.noise([[0, 0], [0.0004, 0.6], [0.006, 0]], p.bp(1500, 0.9, out));
      }) },
      // What the hall says to the snare.
      slam: { variants: 2, ...shot(1.1, (p) => {
        const hall = p.hp(180, 0.6, p.lp(3200, 0.5, p.room(1, p.amp(9))));
        p.noise([[0, 0], [0.001, 1.6], [0.03, 0.5], [0.12, 0]], hall, 'pink'); p.osc('sine', [[0, 190], [0.03, 120], [0.3, 88]], [[0, 0], [0.002, 0.5], [0.16, 0.2], [0.42, 0]]);
      }, 2) },
    },
  };
};

// A fuzz box and an amplifier the size of the hut: all chest, and just enough teeth to be heard from a telephone. The old song's guitars are the bright
// ones on this station, these are the dark ones.
const cliff = (p, gain, to) => {
  const cone = p.hp(58, 0.8, p.peak(110, 0.8, 5, p.peak(380, 1, -2.5, p.peak(1500, 0.9, 2.5, p.lp(2500, 0.8, p.lp(3600, 0.7, to))))));
  return p.hp(90, 0.5, p.amp(gain / 10, p.drive(7, p.lp(5200, 0.5, p.amp(1.2, p.drive(2.4, cone))))));
};
// The bass, an octave under the guitars.
function tail(p, F, len) {
  const out = p.hp(34, 0.7, p.lp(1200, 0.5, p.amp(2, p.drive(2.2))));
  string(p, F / 2, p.peak(70, 0.8, 4, out), { len, v: 0.6, ring: 4, dull: 0.6, pick: 0.5, at: 0.1, cut: len * 0.98, rate: 24000 });
  p.osc('sine', F, [[0, 0], [0.006, 0.95], [len * 0.35, 0.7], [len * 0.98, 0]], p.amp(1.7, p.hp(34, 0.7)));
}
