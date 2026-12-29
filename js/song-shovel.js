// Shovel It Yourself: four people, one shovel and three opinions. Blues in E, 98, in triplets: stamp, clap, stamp, clap.
// The bottleneck asks who is going to clear the path, twice, and then louder. Every time the mouth organ has the same answer.
import band from './band-cabin.js';

export default (words) => {
  const { note, kit, list, NODRUMS, NEVER } = words;
  const hut = band(words, 'strummed upstroke chuck picked growl slide harp puffs upright kick stomp ghost snare rim hat open ride clap crash impact');

  // Every beat is a triplet: its second step comes a third of a step late and its third step two thirds, see LAZY and ROLL below. So 2 2 is a long and a
  // short, 1 1 2 are three alike, and `lilt` lets every note last until the next one is due.
  const late = (i) => (i % 2 ? 1 : i % 4 ? 2 : 0) / 3, lilt = (line) => line.map((n, i) => ({ ...n, len: n.len + late(i + n.len) - late(i) }));
  const tune = (s) => lilt(words.tune(s)), [strum, walk, pick] = [words.strum, words.walk, words.pick].map((read) => (s) => read(s).map(lilt));

  // Everybody can sing the answer: shovel it, yourself.
  const ASK = tune(`
    E4:2 G4:2 A4:1 A#4:1 B4:6 G4:2 E4:2 | r:16 | E4:2 G4:2 A4:1 A#4:1 B4:6 G4:2 E4:2       | r:16 |
    F#5:6 E5:2 D5:2 B4:6 | E5:6 D5:2 B4:2 A4:6 | E4:2 G4:2 A4:1 A#4:1 B4:2 D5:4 B4:4       | r:16 `);
  const SHOVEL = tune(`
    r:16 | B5:1 A5:1 G5:2 r:2 A5:2 E5:8        | r:16 | B5:1 A5:1 G5:2 r:2 A5:2 E5:8         |
    r:16 | r:12 E5:2 G5:2                      | r:16 | B5:1 A5:1 F#5:2 r:2 A5:2 B5:4 r:4    `);
  const YOURSELF = tune('B5:1 A5:1 G5:2 r:2 A5:2 E5:8');
  // The dog joins in.
  const HOWL = tune(`
    E5:4 G5:8 E5:4       | C#5:2 E5:2 A5:8 r:4     | B5:8 A5:2 G5:2 E5:4  | D5:2 E5:2 B4:8 r:4  |
    E5:4 G5:8 E5:4       | C#5:2 E5:2 A5:4 C#6:8   | B5:6 A5:2 F#5:4 A5:4 | F#5:2 D#5:2 B4:8 r:4 `);
  const PUP = tune(`
    C#5:4 E5:8 C#5:4     | A4:2 C#5:2 E5:8 r:4     | G#5:8 D5:2 D5:2 B4:4 | B4:2 B4:2 G#4:8 r:4 |
    C#5:4 E5:8 C#5:4     | A4:2 C#5:2 E5:4 A5:8    | F#5:6 F#5:2 D#5:4 F#5:4 | D#5:2 B4:2 F#4:8 r:4 `);
  // It has snowed again in the night. One string, and no third to say how one is supposed to feel about it.
  const DRIFT = tune(`
    E4:4 r:2 E4:2 G4:2 E4:2 A4:1 A#4:1 A4:2  | G4:2 E4:2 D4:4 E4:4 r:4  | G4:4 r:2 G4:2 A4:2 G4:2 B4:1 A4:1 G4:2   | A4:2 G4:2 E4:4 A4:4 r:4  |
    E4:4 r:2 E4:2 G4:2 E4:2 A4:1 A#4:1 A4:2  | G4:2 E4:2 D4:4 E4:4 r:4  | D4:4 r:2 D4:2 F#4:2 D4:2 A4:1 G4:1 F#4:2 | A4:2 F#4:2 D#4:4 B4:4 r:4 `);
  const WIND = tune('B5:12 A5:4 | G5:12 r:4 | D6:12 B5:4 | C#6:8 E5:4 r:4 | B5:12 D6:4 | E6:12 r:4 | A5:8 F#5:8 | B5:12 r:4');
  // At the table, with the spoons.
  const LADLE = tune(`
    G4:1 G#4:1 B4:2 E5:2 D5:2 B4:2 G#4:2 B4:4 | C#5:2 A4:2 G4:2 A4:2 E4:4 r:4 | G4:1 G#4:1 B4:2 E5:2 F#5:2 G5:2 E5:2 D5:4 | F#5:2 D#5:2 B4:2 A4:2 F#4:4 r:4 |
    G4:1 G#4:1 B4:2 E5:2 D5:2 B4:2 G#4:2 B4:4 | C#5:2 E5:2 G5:2 E5:2 A5:4 r:4 | F#5:2 D#5:2 A4:2 B4:2 D#5:2 C#5:2 B4:4     | G4:1 G#4:1 E4:2 r:4 E5:4 r:4  `);
  // In the cellar, looking for the other shovel. Down there the bottleneck asks, up on the stairs somebody shrugs.
  const CELLAR = tune(`
    E3:2 G3:2 A3:2 B3:2 r:2 B3:2 D4:2 B3:2  | A3:2 G3:2 E3:4 r:8    | E3:2 G3:2 A3:2 B3:2 r:2 E4:2 D4:2 B3:2 | G3:2 A3:2 B3:4 r:8  |
    A3:2 C#4:2 D4:2 E4:2 r:2 E4:2 G4:2 E4:2 | D4:2 C#4:2 A3:4 r:8   | E3:2 G3:2 A3:2 B3:2 r:2 D4:2 E4:2 G4:2 | F#4:2 D#4:2 B3:4 r:8 `);
  const SHRUG = tune(`
    r:16 | r:8 E5:1 D5:1 B4:2 D5:4 | r:16 | r:8 G5:1 E5:1 D5:2 B4:4 | r:16 | r:8 E5:1 C#5:1 A4:2 G5:4 | r:16 | r:8 A5:1 F#5:1 D#5:2 B4:4`);
  // For a minute they all stop and look at it. It is rather beautiful.
  const WHITE = tune('C#5:12 B4:4 | A4:12 r:4 | B4:12 G#4:4 | E4:12 r:4 | F#5:8 D5:8 | E5:12 C#5:4 | B4:8 E5:8 | B4:12 r:4');
  const RUNGS = tune('E4:1 G4:1 A4:2 B4:2 D5:2 E5:8 | G4:1 A4:1 B4:2 D5:2 E5:2 G5:8 | A4:1 B4:1 C#5:2 E5:2 G5:2 A5:8 | B4:1 D#5:1 F#5:2 A5:2 F#5:2 B5:8');
  // The mouth organ is a train: it is coming, and it whistles.
  const TOOT = tune('r:12 G5:4 | r:4 G5:2 r:2 G5:8 | r:12 A5:4 | r:4 A5:2 r:10'), HOOT = tune('r:12 E5:4 | r:4 E5:2 r:2 E5:8 | r:12 F#5:4 | r:4 F#5:2 r:10');
  // Afterwards. The path is clear, nobody knows who did it.
  const CLEAR = tune('B4:4 G#4:4 E5:8 | C#5:4 A4:4 G4:8 | B4:4 D5:4 E5:4 G#4:4 | F#4:4 A4:4 B4:8 | C#5:4 E5:4 G5:8 | E5:4 D5:4 B4:8 | A4:4 F#4:4 D#5:4 F#4:4 | E4:12 r:4');

  const GROOVES = {
    path: kit({
      kick: '6.....5.6....... | 6.....5.6.....5.', stomp: '9.......9....... | 9.......9.......', clap: '....9.......9... | ....9.......9...', hat: '6.5.8.5.6.5.8.5. | 6.5.8.5.6.5.8.56',
      ghost: '..3.......3...3. | ..3.......3.....', ride: '5436443654364436 | 5436443654364436', open: '................ | ..............5.', snare: '................ | ................',
    }),
    drive: kit({
      kick: '6...7...6...7... | 6...7...6...7.6.', stomp: '9.......9....... | 9.......9.......', clap: '....9.......9... | ....9.......9.6.', hat: '7.657.657.657.65 | 7.657.657.657.65',
      ghost: '..4...4...4...4. | ..4...4...4...4.', ride: '6446644664466446 | 6446644664466446', open: '..........5..... | ..............5.', snare: '................ | ................',
    }),
    drift: kit({
      kick: '7...8...7...8.6. | 7...8...7...8...', stomp: '9.......8....... | 9.......8.......', clap: '............8... | ............8...', rim: '....6........... | ....6...........', hat: '..7...7...7...7. | ..7...7...7.757.',
      ghost: '..3..34...3..34. | ..3..34...3..34.', ride: '6...6...6...6... | 6...6...6...6...', snare: '................ | ................',
    }),
    table: kit({
      kick: '7.......6....... | 7.......6.....5.', clap: '............7... | ............7...', rim: '..6...6.6....6.. | ..6...6.6....656', hat: '7.567.567.567.56 | 7.567.567.567.56', ghost: '....4......34... | ....4......34...',
      ride: '5...5...5...5... | 5...5...5...5...', snare: '................ | ................',
    }),
    half: kit({ kick: '8.......5....... | 8.......5.....4.', clap: '........7....... | ........7.......', hat: '....4.4.....4... | ....4.4.....4.4.', ride: '4...4...4...4... | 4...4...4...4...' }),
    rest: kit({ kick: '6.......5....... | 6.......5.......', hat: '....4.4.....4... | ....4.4.....4.4.' }),
  };
  const FILLS = [
    kit({ kick: '8.....5.8...8...', clap: '....9.......888.', hat: '5.4.6.4.5.......', snare: '................' }),
    kit({ kick: '8.....5.8..88.8.', clap: '....9.....8...8.', hat: '5.4.6.4.........', snare: '................' }),
    kit({ kick: '8...8...888.888.', clap: '....9.......9...', hat: '5.4.6.4.........', snare: '................' }),
  ];
  const NUDGE = kit({ kick: '8.....5.8.....7.', clap: '....9.......9.8.', snare: '................' });

  const low = [note('E1'), note('G2')], heel = [note('E2'), note('G3')];
  const PARTS = {
    chop:   { on: 'chuck', chord: true, vel: 0.9, release: 0.02, pan: -0.45, loose: 0.012, bars: strum('....8.......8... | ....8.......8.5.') },
    flick:  { on: 'upstroke', chord: true, vel: 0.75, release: 0.03, pan: -0.45, need: 0.5, bars: strum('..5...6...5...6. | ..5...6...5...6.') },
    ring:   { on: 'strummed', chord: true, vel: 0.85, release: 0.05, pan: -0.45, loose: 0.012, bars: strum('8-5-7-5-8-5-7-5- | 8-5-7-5-8-5-7-6-') },
    whole:  { on: 'strummed', chord: true, vel: 1.15, release: 0.12, pan: -0.45, bars: strum('8-------5------- ') },
    soft:   { on: 'strummed', chord: true, vel: 0.6, release: 0.08, pan: -0.45, bars: strum('....7---....6--- ') },
    boogie: { on: 'growl', low: heel, vel: 0.8, release: 0.03, pan: 0.4, loose: 0.01, bars: walk('R-R-5-5-6-6-5-5- | R-R-5-5-6-6-n-5-') },
    chug:   { on: 'growl', low: heel, vel: 0.85, release: 0.03, pan: 0.4, bars: walk('R-R-....R-R-.... | R-R-....R-R-..n-') },
    stroll: { on: 'upright', low, vel: 0.95, release: 0.06, bars: walk('R---3---5---6--- | 8---6---5---3-n-') },
    stamp:  { on: 'upright', low, vel: 0.95, release: 0.06, bars: walk('R-....R-R-..5-.. | R-....R-R-..5-n-') },
    sit:    { on: 'upright', low, vel: 0.95, release: 0.15, bars: walk('R-------5------- ') },
    train:  { on: 'puffs', chord: true, vel: 0.8, release: 0.03, pan: 0.3, bars: strum('9.4.7.4.9.4.7.4. | 9.4.7.4.9.4.7.46') },
    drip:   { on: 'picked', from: note('E3'), vel: 0.8, tail: 0.4, release: 0.1, pan: 0.45, bars: pick('0...2...1...3... | 0...2...3...2...') },
    roll:   { on: 'picked', from: note('E3'), vel: 0.5, tail: 0.2, release: 0.06, pan: 0.45, need: 0.3, bars: pick('0.2.1.3.0.2.1.3. | 0.2.1.3.4.3.2.1.') },
  };
  const quiet = { ...NODRUMS, clap: NEVER, stomp: NEVER, flick: NEVER, roll: NEVER };
  const line = (on, vel, sway) => (score, o) => ({ score, on, vel, sway, ...o }), slide = line('slide', 0.9, -0.2), harp = line('harp', 0.8, 0.25), picked = line('picked', 0.9, 0), growl = line('growl', 0.8, 0.3), more = { need: 'more', vel: 0.55 };
  const SECTIONS = {
    title: { chords: list('E7 E7 A7 E7 B7 A7 E7 B7'), parts: list('soft sit'), need: quiet, takes: [[slide(ASK, { vel: 0.7 }), harp(SHOVEL, { vel: 0.6 })], [picked(ASK), harp(SHOVEL, { vel: 0.6 })]], then: 'title' },
    intro: { chords: list('E5 E5 A7 E5'), groove: 'path', parts: list('stamp'), need: { ...quiet, kick: 0, stomp: 0, clap: 0, hat: 0 }, takes: [[slide(ASK, { to: 48 }), harp(SHOVEL, { to: 64 })]], then: 'build' },
    dropin: { chords: list('E5 E5'), groove: 'path', parts: list('stamp'), need: { ...quiet, kick: 0, stomp: 0, clap: 0, hat: 0 }, takes: [[slide(ASK, { to: 32 }), harp(SHOVEL, { to: 32 })]], then: 'build' },
    build: { chords: list('A7 A7 B7 B7'), groove: 'drive', parts: list('train ring stamp'), need: { hat: 0, kick: 0, clap: 0, stomp: 0, ghost: 0 }, lanes: { drum: [16000, 16000, 16000, 16000, 16000], riff: [500, 1100, 2600, 7000, 16000] }, takes: [[harp(TOOT), harp(HOOT)]], gap: true, then: null },
    fall: { chords: list('E7 E7 A7 E7 B7 A7 E7 B7'), groove: 'path', parts: list('chop boogie stroll flick'), drop: true, takes: [
      [slide(ASK), harp(SHOVEL)], [harp(ASK, { up: 12 }), slide(SHOVEL, { down: 12 }), slide(ASK, more)], [slide(ASK), harp(SHOVEL), picked(ASK, { need: 'more', down: 12, vel: 0.6 }), slide(SHOVEL, { down: 12, need: 'more', vel: 0.7 })] ] },
    sunrise: { chords: list('A7 A7 E7 E7 A7 A7 B7 B7'), groove: 'drive', parts: list('ring stroll flick roll'), drop: true, takes: [[harp(HOWL), slide(PUP, more)], [slide(HOWL), harp(PUP, { ...more, vel: 0.45 })]] },
    couloir: { chords: list('E5 E5 G A E5 E5 D B7'), groove: 'drift', parts: list('stamp chop'), drop: true, dark: true, takes: [[slide(DRIFT), growl(DRIFT, { down: 12 })], [slide(DRIFT), growl(DRIFT, { down: 12 }), harp(WIND, { vel: 0.45 })]] },
    glades: { chords: list('E7 A7 E7 B7 E7 A7 B7 E7'), groove: 'table', parts: list('soft stroll'), drop: true, takes: [[picked(LADLE)], [harp(LADLE, { to: 64, vel: 0.7 }), picked(LADLE, { from: 64 }), harp(LADLE, { from: 64, ...more, vel: 0.4 })]] },
    creek: { chords: list('E7 E7 E7 E7 A7 A7 E7 B7'), groove: 'path', parts: list('chop chug stamp'), drop: true, takes: [[slide(CELLAR), harp(SHRUG, { vel: 0.65 })], [slide(CELLAR), picked(CELLAR, { up: 12, vel: 0.6 }), harp(SHRUG, { vel: 0.65 })]] },
    open: { chords: list('A A E7 E7 D A E7 B7'), groove: 'half', parts: list('whole sit drip'), takes: [[slide(WHITE, { vel: 1.05 })], [harp(WHITE), slide(WHITE, { down: 12, from: 64, vel: 0.8 })]] },
    climb: { chords: list('E5 G A7 B7'), groove: 'drive', parts: list('train ring stamp chug roll'), need: { roll: 0 }, takes: [[slide(RUNGS), harp(RUNGS, { ...more, up: 0 })]] },
    glory: { chords: list('E7 E7 A7 E7 B7 A7 E7 B7 A7 A7 E7 E7 A7 A7 B7 E7'), groove: 'drive', parts: list('ring boogie stroll flick'), drop: true, need: { more: 0, flick: 0 }, takes: [
      [slide(ASK), harp(SHOVEL), slide(SHOVEL, { down: 12, vel: 0.7 }), harp(HOWL, { at: 128, to: 112 }), slide(PUP, { at: 128, to: 112, vel: 0.6 }), harp(YOURSELF, { at: 240 }), slide(YOURSELF, { at: 240, down: 12 })]] },
    snowed: { chords: list('E5 G'), parts: list('whole'), need: quiet, takes: [[]], then: 'snowed' },
    dig: { chords: list('A7 B7'), groove: 'drive', parts: list('train chug stamp'), need: { kick: 0, hat: 0, clap: 0, stomp: 0 }, takes: [[]], gap: true, then: null },
    summit: { chords: list('B7 E7'), parts: list('whole sit'), need: quiet, takes: [[slide(tune('B4:1 D5:1 F#5:2 A5:2 F#5:2 D#5:2 F#5:2 B5:4 | E5:12 r:4')), harp(YOURSELF, { at: 16, vel: 0.7 })]], then: 'results' },
    results: { chords: list('E7 A7 E7 B7 A7 E7 B7 E7'), groove: 'rest', parts: list('soft sit drip'), need: { ...quiet, hat: 0, kick: 0 }, takes: [[picked(CLEAR)], [harp(CLEAR, { vel: 0.5 }), picked(CLEAR, { down: 12, vel: 0.6 })]], then: 'results' },
  };

  return {
    ...hut, BPM: 98, LAZY: 0.333, ROLL: 0.667, SHIFT: 2, KEY: [1, 2, 4, 6, 7, 8, 9, 10, 11], HOME: 'E7', SECTIONS, GROOVES, FILLS, NUDGE, PARTS, PUMP: 0.4, GAIN: 0.2, LATE: { clap: 0.016 },
    NEED: { ...hut.NEED, hat: 0.05, kick: 0.05, stomp: 0.1, snare: 0.1, clap: 0.12, rim: 0.2, ghost: 0.35, open: 0.5, ride: 0.66, more: 0.6 },
  };
};
