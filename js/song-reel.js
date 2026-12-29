// Wet Sock Reel: everything is hung up over the stove to dry, so there is nothing to do but dance. A with a flat seventh, 138.
import band from './band-cabin.js';

export default (words) => {
  const { note, tune, kit, list, NODRUMS, NEVER, strum, walk, pick } = words, hut = band(words, 'strummed upstroke chuck picked banjo fiddle upright kick ghost snare rim hat open ride clap crash impact');

  // Two quick steps and a hop, down again, and the same once more a step lower: somebody chases a sock round the stove. The last half bar is not theirs, it
  // belongs to the hands and boots.
  const SOCK = tune(`
    E5:1 F#5:1 A5:2 F#5:2 E5:2 E5:1 C#5:1 B4:2 C#5:4 | D5:1 E5:1 G5:2 E5:2 D5:2 D5:1 B4:1 A4:2 B4:4 |
    E5:1 F#5:1 A5:2 B5:2 A5:2 C#6:4 A5:4             | B5:2 A5:1 F#5:1 E5:2 F#5:2 E5:2 C#5:2 B4:4    |
    E5:1 F#5:1 A5:2 F#5:2 E5:2 E5:1 C#5:1 B4:2 C#5:4 | D5:1 E5:1 G5:2 E5:2 D5:2 D5:1 B4:1 A4:2 B4:4 |
    F#5:1 G5:1 A5:2 F#5:2 D5:2 E5:2 F#5:2 D5:2 B4:2  | C#5:2 B4:1 C#5:1 A4:4 r:8                     `);
  // The other sock.
  const PAIR = tune(`
    C#5:1 D5:1 E5:2 D5:2 C#5:2 C#5:1 A4:1 G4:2 A4:4  | B4:1 C#5:1 D5:2 C#5:2 B4:2 B4:1 G4:1 F#4:2 G4:4 |
    C#5:1 D5:1 F#5:2 G5:2 F#5:2 A5:4 E5:4            | G#5:2 F#5:1 D5:1 B4:2 D5:2 B4:2 A4:2 G#4:4      |
    C#5:1 D5:1 E5:2 D5:2 C#5:2 C#5:1 A4:1 G4:2 A4:4  | B4:1 C#5:1 D5:2 C#5:2 B4:2 B4:1 G4:1 F#4:2 G4:4 |
    D5:1 E5:1 F#5:2 D5:2 A4:2 C#5:2 D5:2 B4:2 G4:2   | A4:2 G4:1 A4:1 E4:4 r:8                         `);
  // Up under the roof, where it is warm.
  const RAFTERS = tune(`
    A5:4 D6:6 B5:2 A5:4 | F#5:4 A5:4 F#5:8    | E5:4 A5:6 F#5:2 E5:4  | C#5:4 E5:4 C#5:8 |
    B4:4 D5:4 G5:6 A5:2 | B5:4 A5:4 G5:4 D5:4 | F#5:6 E5:2 D5:4 F#5:4 | E5:8 r:8         `);
  const EAVES = tune(`
    F#5:4 A5:6 G5:2 F#5:4 | D5:4 F#5:4 D5:8     | C#5:4 E5:6 D5:2 C#5:4 | A4:4 C#5:4 A4:8 |
    G4:4 B4:4 B4:6 D5:2   | G5:4 F#5:4 D5:4 B4:4 | D5:6 C#5:2 A4:4 D5:4  | C#5:8 r:8       `);
  // Down the chimney, one foot down and the hand back up, one foot down and the hand back up. Then the boots find something to stand on, together with the drum.
  const SOOT = tune(`
    B4:2 G4:1 B4:1 A4:2 F#4:1 A4:1 G4:2 E4:1 G4:1 F#4:2 D4:1 F#4:1    | E4:3 E4:3 G4:2 E4:4 r:4  |
    D5:2 B4:1 D5:1 C#5:2 A4:1 C#5:1 B4:2 G4:1 B4:1 A4:2 F#4:1 A4:1    | E4:3 A4:3 C#5:2 E5:4 r:4 |
    B4:2 G4:1 B4:1 A4:2 F#4:1 A4:1 G4:2 E4:1 G4:1 F#4:2 D4:1 F#4:1    | E4:3 G4:3 A4:2 B4:4 r:4  |
    F#5:2 D5:1 F#5:1 E5:2 C#5:1 E5:1 D5:2 B4:1 D5:1 C#5:2 A4:1 C#5:1  | C#5:3 B4:3 A4:2 E4:4 r:4 `);
  const DRAUGHT = tune('B5:12 A5:4 | G5:16 | B5:12 A5:2 G5:2 | E5:16 | B5:12 A5:4 | G5:8 B5:8 | D6:12 C#6:4 | C#6:8 r:8');
  // Mice in the pantry: a step, a stop, three quick ones. In the fourth bar somebody has heard something, and nobody moves.
  const PANTRY = tune(`
    B4:2 r:2 B4:1 C#5:1 D5:2 r:2 B4:2 G4:2 r:2   | A4:2 r:2 A4:1 B4:1 D5:2 r:4 F#5:2 r:2 |
    E5:2 r:2 E5:1 D5:1 C#5:2 r:2 A4:2 C#5:2 r:2  | E5:1 C#5:1 A4:2 r:12                  |
    B4:2 r:2 B4:1 C#5:1 D5:2 r:2 B4:2 G4:2 r:2   | A4:2 r:2 A4:1 B4:1 D5:2 r:4 F#5:2 r:2 |
    G#4:2 r:2 B4:2 r:2 E5:2 r:2 D5:2 r:2         | C#5:1 B4:1 A4:2 r:12                  `);
  const WOODBOX = tune(`
    B4:2 D5:2 F#5:4 E5:2 D5:2 C#5:2 D5:2 | B4:4 G4:2 B4:2 D5:6 r:2 | A4:2 D5:2 F#5:4 E5:2 D5:2 E5:2 F#5:2 | E5:4 C#5:2 A4:2 E5:6 r:2 |
    B4:2 D5:2 F#5:4 A5:2 F#5:2 E5:2 D5:2 | G5:4 D5:2 B4:2 D5:6 r:2 | E5:2 D5:2 B4:4 G#4:2 B4:2 D5:2 E5:2  | C#5:4 A4:4 r:8           `);
  const SNOW = tune('A5:12 F#5:4 | E5:16 | D5:8 B4:8 | C#5:12 r:4 | A5:8 D6:8 | C#6:12 A5:4 | B5:8 G5:8 | A5:12 r:4');
  const LADDER = tune('D5:1 E5:1 G5:2 E5:2 G5:2 B5:8 | E5:1 F#5:1 A5:2 F#5:2 A5:2 C#6:8 | F#5:1 A5:1 B5:2 A5:2 B5:2 D6:8 | B5:2 C#6:2 D6:2 B5:2 E6:8');
  // Afterwards, on the bench. The sock goes round once more, but nobody runs after it any longer: the same tune at half the speed.
  const BENCH = tune(`
    E5:2 F#5:2 A5:4 F#5:4 E5:4 | E5:2 C#5:2 B4:4 C#5:8     | D5:2 E5:2 G5:4 E5:4 D5:4 | D5:2 B4:2 A4:4 B4:8 |
    E5:2 F#5:2 A5:4 F#5:4 E5:4 | D5:2 E5:2 F#5:4 A5:8      | B5:4 A5:2 G#5:2 E5:4 B4:4 | C#5:4 B4:4 A4:8    `);

  const GROOVES = {
    step: kit({
      kick: '9...6...9...6... | 9...6...9...6.5.', clap: '....8.......8... | ....8.......8...', hat: '6.546.546.546.54 | 6.546.546.546.54', ghost: '..3...3...3...3. | ..3...3...3.3...',
      ride: '6.446.446.446.44 | 6.446.446.446.44', open: '..............5. | ................', snare: '................ | ................',
    }),
    steep: kit({
      kick: '9...8...9...8... | 9...8...9...8.6.', clap: '....8.......8... | ....8.......8.5.', hat: '6455645564556455 | 6455645564556455', ghost: '..4...4...4...4. | ..4...4...4.4...',
      ride: '6.546.546.546.54 | 6.546.546.546.54', open: '................ | ......5.........', snare: '................ | ................',
    }),
    soot: kit({
      kick: '9..8..9.9..8..8. | 9..8..9.9..8..85', clap: '....8.......8... | ....8.......8...', hat: '5.5.5.5.5.5.5.5. | 5.5.5.5.5.5.5.55', ghost: '..3..3..3.3..3.. | ..3..3..3.3..3..',
      ride: '6.446.446.446.44 | 6.446.446.446.44', open: '................ | ................', snare: '................ | ................',
    }),
    weave: kit({
      kick: '8.......7....... | 8.......7.....5.', clap: '....7.......7... | ....7.......7...', rim: '..6.....6.....6. | ..6.....6.....66', hat: '4...4.4.4...4.4. | 4...4.4.4...4.4.', ghost: '......3.......3. | ......3.......3.',
      ride: '5...5...5...5... | 5...5...5...5...', snare: '................ | ................',
    }),
    half: kit({ kick: '8.......5....... | 8.......5.......', clap: '........7....... | ........7.......', hat: '..4...4...4...4. | ..4...4...4.4.4.', ride: '4...4...4...4... | 4...4...4...4...' }),
    rest: kit({ kick: '6.......5....... | 6.......5.......', hat: '....4.......4... | ....4.......4.4.' }),
  };
  // What the hands and boots say when the tune stops to breathe.
  const FILLS = [
    kit({ kick: '9...6...9..9..9.', clap: '....8...8..8..8.', hat: '6.546.54........', snare: '................' }),
    kit({ kick: '9...6...9...9...', clap: '....8...8.8.888.', hat: '6.546.54........', snare: '................' }),
    kit({ kick: '9...6...55667789', clap: '....8.......8...', hat: '6.546.54........', snare: '................' }),
  ];
  const NUDGE = kit({ kick: '9...6...9...6.7.', clap: '....8.......8.8.', snare: '................' });

  const low = [note('E1'), note('G2')];
  const PARTS = {
    chop:   { on: 'chuck', chord: true, vel: 0.95, release: 0.02, pan: -0.45, bars: strum('..8...8...8...8. | ..8...8...8...8.') },
    flick:  { on: 'upstroke', chord: true, vel: 0.8, release: 0.03, pan: -0.45, need: 0.5, bars: strum('...5...5...5...5 | ...5...5...5.5.5') },
    ring:   { on: 'strummed', chord: true, vel: 0.85, release: 0.06, pan: -0.45, bars: strum('..8-..7-..8-..7- | ..8-..7-..8-..7-') },
    whole:  { on: 'strummed', chord: true, vel: 0.9, release: 0.12, pan: -0.45, bars: strum('8-------5------- ') },
    soft:   { on: 'strummed', chord: true, vel: 0.6, release: 0.08, pan: -0.45, bars: strum('....7---....6--- ') },
    two:    { on: 'upright', low, vel: 0.95, release: 0.05, bars: walk('R-..5-..R-..5-.. | R-..5-..R-..n-..') },
    stroll: { on: 'upright', low, vel: 0.9, release: 0.08, bars: walk('R---....5---.... | R---....5---..n-') },
    trot:   { on: 'upright', low, vel: 0.95, release: 0.05, bars: walk('R-.R3-..5-..3-.. | R-.R3-..5-..n-..') },
    push:   { on: 'upright', low, vel: 0.95, release: 0.04, bars: walk('R-.R-.R-R-.R-.5- | R-.R-.R-R-.R-.n-') },
    sit:    { on: 'upright', low, vel: 0.85, release: 0.15, bars: walk('R-------5------- ') },
    roll:   { on: 'banjo', from: note('C#4'), vel: 0.5, tail: 0.14, release: 0.03, pan: 0.5, need: 0.3, bars: pick('0123123201231232 | 0123123201231321') },
    drip:   { on: 'banjo', from: note('C#4'), vel: 0.5, tail: 0.3, release: 0.08, pan: 0.5, bars: pick('0...2...1...3... | 0...2...3...2...') },
  };
  const quiet = { ...NODRUMS, clap: NEVER, flick: NEVER, roll: NEVER };
  const line = (on, vel) => (score, o) => ({ score, on, vel, sway: -0.2, ...o }), fiddle = line('fiddle', 0.8), banjo = line('banjo', 0.85), picked = line('picked', 0.9), more = { need: 'more', vel: 0.55, sway: 0.5 };
  const SECTIONS = {
    title: { chords: list('A G A E A G D A'), parts: list('soft stroll'), need: quiet, takes: [[banjo(SOCK)], [picked(SOCK, { down: 12 }), fiddle(PAIR, { vel: 0.4 })]], then: 'title' },
    // From outside, through the door. Somebody opens it.
    intro: { chords: list('A G A E'), groove: 'step', parts: list('chop two'), need: { ...quiet, hat: 0, kick: 0, clap: 0 }, takes: [[banjo(SOCK, { to: 64 })]], lanes: { drum: [500, 700, 1500, 4000, 14000], riff: [600, 1000, 2400, 6000, 16000] }, then: 'build' },
    dropin: { chords: list('A G'), groove: 'step', parts: list('chop two'), need: { ...quiet, hat: 0, kick: 0, clap: 0 }, takes: [[banjo(SOCK, { to: 32 })]], lanes: { drum: [600, 3000, 14000], riff: [900, 4000, 16000] }, then: 'build' },
    build: { chords: list('D D E E'), groove: 'steep', parts: list('ring push'), need: { hat: 0, kick: 0, clap: 0, ghost: 0 }, takes: [[]], gap: true, then: null },
    fall: { chords: list('A G A E A G D A'), groove: 'step', parts: list('chop flick two roll'), drop: true, takes: [[fiddle(SOCK)], [fiddle(SOCK), fiddle(PAIR, more)], [banjo(SOCK, { to: 64 }), fiddle(SOCK, { from: 64 }), fiddle(PAIR, { from: 64, ...more })]] },
    sunrise: { chords: list('D D A A G G D A'), groove: 'steep', parts: list('ring flick two roll'), drop: true, takes: [[fiddle(RAFTERS), fiddle(EAVES, more)], [picked(RAFTERS, { to: 64, down: 12, vel: 1 }), fiddle(EAVES, { to: 64, ...more }), fiddle(RAFTERS, { from: 64 })]] },
    couloir: { chords: list('Em Em G A Em Em Bm A'), groove: 'soot', parts: list('chop push'), drop: true, dark: true, takes: [[banjo(SOOT), picked(SOOT, { down: 12, vel: 0.7 })], [banjo(SOOT), picked(SOOT, { down: 12, vel: 0.7 }), fiddle(DRAUGHT, { vel: 0.5 })]] },
    glades: { chords: list('G D A A G D E A'), groove: 'weave', parts: list('soft stroll'), drop: true, takes: [[banjo(PANTRY)], [picked(PANTRY), banjo(PANTRY, { from: 64, up: 12, vel: 0.5 })]] },
    creek: { chords: list('Bm G D A Bm G E A'), groove: 'weave', parts: list('chop trot'), drop: true, takes: [[picked(WOODBOX)], [fiddle(WOODBOX, { vel: 0.7 }), picked(WOODBOX, { from: 64, down: 12 })]] },
    open: { chords: list('D A G A D A G A'), groove: 'half', parts: list('whole sit drip'), takes: [[fiddle(SNOW, { vel: 0.6 })], [fiddle(SNOW, { from: 64, vel: 0.6 })]] },
    climb: { chords: list('G A Bm E'), groove: 'steep', parts: list('ring flick push roll'), need: { roll: 0, flick: 0 }, takes: [[fiddle(LADDER), fiddle(LADDER, { down: 12, need: 'more', vel: 0.5 })]] },
    glory: { chords: list('A G A E A G D A D D A A G G D A'), groove: 'steep', parts: list('ring flick two roll'), drop: true, need: { more: 0, roll: 0, flick: 0 }, takes: [[fiddle(SOCK), fiddle(PAIR, more), fiddle(RAFTERS, { at: 128 }), fiddle(EAVES, { at: 128, ...more })]] },
    snowed: { chords: list('Em G'), parts: list('whole'), need: quiet, takes: [[]], then: 'snowed' },
    dig: { chords: list('D E'), groove: 'steep', parts: list('chop push'), need: { kick: 0, hat: 0, clap: 0 }, takes: [[]], gap: true, then: null },
    summit: { chords: list('E A'), parts: list('whole sit'), need: quiet, takes: [[fiddle(tune('B4:1 C#5:1 D5:1 E5:1 F#5:2 G#5:2 B5:4 E5:4 | A5:12 r:4'))]], then: 'results' },
    results: { chords: list('A A G G A D E A'), groove: 'rest', parts: list('soft stroll drip'), need: { ...quiet, hat: 0, kick: 0 }, takes: [[picked(BENCH)], [fiddle(BENCH, { vel: 0.6 }), picked(BENCH, { down: 12, vel: 0.6 })]], then: 'results' },
  };

  return {
    ...hut, BPM: 138, LAZY: 0.12, SHIFT: 0, HOME: 'A', SECTIONS, GROOVES, FILLS, NUDGE, PARTS, PUMP: 0.3, GAIN: 0,
    NEED: { ...hut.NEED, hat: 0.05, kick: 0.08, snare: 0.1, clap: 0.2, rim: 0.2, ghost: 0.35, open: 0.5, ride: 0.66, more: 0.6 },
  };
};
