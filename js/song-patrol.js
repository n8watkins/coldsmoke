// Patrol Says Maybe: half past eight, a rope across the best run on the hill, and a siren that cannot make up its mind. G minor, 130.
import band, { beats, riff, glide, gate, steps, faders } from './band-drop.js';

const BPM = 130, LAZY = 0.14, STEP = 15 / BPM, BAR = 16 * STEP, SWING = LAZY * STEP;

export default (words) => {
  const { note, hz, chord, tune, kit, list, NEVER, NODRUMS, shot, pitched, strum, walk } = words, { wail, ...drop } = band(words), { drawbar, ...PLAYED } = drop.RECIPES; // no organ tunes today
  // `open` is how far the bass opens its mouth on this chord: a phrase starts with it nearly shut.
  const CHORDS = {
    Gc: { ...chord('G1', 'G3 A#3 D4 G4 D5'), open: 0.6 },
    Gm: { ...chord('G1', 'A#3 D4 F4 A#4 D5'), open: 1 },     // Gm7
    Gw: { ...chord('G1', 'D4 F4 A#4 D5 F5'), open: 1.7 },    // the same with its hat off
    Bb: { ...chord('A#1', 'A#3 D4 F4 A#4 D5'), open: 1.15 },
    C:  { ...chord('C2', 'G3 C4 E4 A#4 C5'), open: 1.4 },    // C7, borrowed from the sunny side
    Cm: { ...chord('C2', 'G3 C4 D#4 G4 C5'), open: 1 },
    Eb: { ...chord('D#2', 'A#3 D#4 G4 A#4 D5'), open: 1.2 }, // Ebmaj7
    F:  { ...chord('F2', 'A3 C4 F4 A4 C5'), open: 1.6 },
    D:  { ...chord('D2', 'A3 C4 F#4 A4 D5'), open: 1.5 },    // D7: the one that wants to go home
    Ab: { ...chord('G#1', 'G#3 C4 D#4 G#4 C5'), open: 0.8 }, // half a step too high, like the snow on the wind side
  };

  // Up, down, up, down, and then an answer that is not one.
  const SIREN = tune(`
    D5:3 G5:3 D5:3 G5:3 r:4   | A#5:2 G5:2 F5:2 D5:2 F5:5 r:3 | D5:3 F5:3 D5:3 F5:3 r:4    | G5:2 E5:2 C5:2 D5:2 E5:5 r:3 |
    D5:3 G5:3 D5:3 G5:3 A#5:4 | D6:2 A#5:2 C6:2 G5:2 A#5:5 r:3 | D#5:3 G5:3 D#5:3 G5:3 A#5:4 | C6:2 A5:2 A#5:2 F5:2 A5:5 r:3 `);
  // First one over the edge.
  const CORNICE = tune(`
    A#5:4 G5:2 A#5:6 r:4 | C6:4 A5:2 F5:6 r:4 | D6:4 A#5:2 G5:4 A#5:2 C6:4 | D6:4 C6:2 A#5:6 r:4 |
    A#5:4 G5:2 A#5:6 r:4 | C6:4 D6:2 F6:6 r:4 | D6:4 C6:2 A5:4 F#5:2 A5:4  | G5:8 r:8            `);
  // One heavy step, and slide back. Then up again, kicking every step twice, and one step higher than the last time.
  const BOOTPACK = tune(`
    G4:6 F4:2 D4:6 r:2  | r:2 D4:1 D4:1 F4:1 F4:1 G4:1 G4:1 A4:1 A4:1 A#4:4 r:2    | G#4:6 G4:2 D#4:6 r:2 | r:2 D4:1 D4:1 G4:1 G4:1 A4:1 A4:1 A#4:1 A#4:1 D5:4 r:2  |
    G4:6 F4:2 D4:6 r:2  | r:2 F4:1 F4:1 A#4:1 A#4:1 C5:1 C5:1 D5:1 D5:1 F5:4 r:2   | D#5:6 D5:2 C5:6 r:2 | r:2 A4:1 A4:1 C5:1 C5:1 D5:1 D5:1 F#5:1 F#5:1 A5:4 r:2 `);
  // Somebody counts the trees by knocking on them. One. Two, two. Three, three, three.
  const KNOCKING = tune(`
    D5:2 r:2 F5:1 F5:1 r:2 G5:1 G5:1 G5:2 r:4 | A5:1 A5:1 A5:1 A5:1 C6:2 A5:2 F5:4 r:4 | D5:2 r:2 G5:1 G5:1 r:2 A5:1 A5:1 A5:2 r:4    | A#5:1 A#5:1 A#5:1 A#5:1 A5:2 G5:2 D#5:4 r:4 |
    D5:2 r:2 F5:1 F5:1 r:2 G5:1 G5:1 G5:2 r:4 | A5:1 A5:1 A5:1 A5:1 C6:2 A5:2 F5:4 r:4 | E5:2 r:2 G5:1 G5:1 r:2 A#5:1 A#5:1 A#5:2 r:4 | D6:1 D6:1 D6:1 D6:1 G5:2 A#5:2 G5:4 r:4     `);
  // Hop, hop, and a long way through the air; then back down in a heap. A little higher every time.
  const SIDEHIT = tune(`
    D5:2 r:1 D5:2 r:2 A#5:5 r:4 | A5:1 G5:1 E5:2 r:2 G5:2 C5:4 r:4 | D5:2 r:1 D5:2 r:2 C6:5 r:4   | A#5:1 A5:1 G5:2 r:2 A5:2 E5:4 r:4  |
    D5:2 r:1 D5:2 r:2 A#5:5 r:4 | A5:1 G5:1 E5:2 r:2 G5:2 C5:4 r:4 | D#5:2 r:1 D#5:2 r:2 D6:5 r:4 | C6:1 A5:1 F#5:2 r:2 A5:2 D5:4 r:4 `);
  const UNDERTOW = tune(`
    r:4 G4:4 D#4:2 D4:2 C4:4 | D4:6 r:10     | r:4 G4:4 A#4:2 A4:2 G4:4 | F4:2 D4:6 r:8     |
    r:4 A#4:4 G4:2 F4:2 D#4:4 | F4:2 A4:6 r:8 | A#4:4 A4:2 G4:6 r:4      | F#4:4 A4:4 D4:4 r:4 `);
  // The menu and the ride home: the siren is a valley away and has all day.
  const FARAWAY = tune(`
    D5:6 G5:6 F5:4  | D#5:10 r:6     | D5:6 F5:6 D5:4   | C5:10 r:6 |
    D5:6 G5:6 A#5:4 | G5:6 D#5:4 r:6 | D#5:6 D5:2 C5:8  | D5:10 r:6 `);
  // And in the end it says yes.
  const YES = tune('D5:2 G5:2 D5:2 G5:2 D6:6 r:2');
  const RUNGS = tune('D#5:3 G5:3 D#5:3 G5:3 A#5:4 | F5:3 A5:3 F5:3 A5:3 C6:4 | G5:3 A#5:3 G5:3 A#5:3 D6:4 | A5:3 D6:3 A5:3 D6:3 F#6:4');

  const GROOVES = {
    step: kit({
      kick:   '9..8......9..7.. | 9..8......9...8.', snare: '....9.......9... | ....9.......9..6', ghost: '......4..3.....4 | ..3....4.3....4.', hat: '8.6.8.6.8.6.8.6. | 8.6.8.6.8.6.8.66', open: '..............7. | ......7.........',
      ride:   '8...8...8...8... | 8...8...8...8...', tamb: '5.7.5.7.5.7.5.7. | 5.7.5.7.5.7.5.77', one130: '9.......9....... | 9.......9.......', two130: '....9.......9... | ....9.......9...',
    }),
    steep: kit({
      kick:   '9..8..9...9..8.. | 9..8..9...9.8.8.', snare: '....9.......9... | ....9..6....9..7', ghost: '.......4.4.....3 | ..3......4.4....', hat: '8.7.8.7.8.7.8.7. | 8.7.8.7.8.7.8.77', open: '..7.......7..... | ..7.......7.....',
      ride:   '8...8...8...8... | 8...8...8...8...', tamb: '5575557555755575 | 5575557555755575', one130: '9.......9....... | 9.......9.......', two130: '....9.......9... | ....9.......9...',
    }),
    // Trees left and right: the snare stays in the hut.
    weave: kit({
      kick:   '9.....7...9..... | 9.....7...9...7.', snare: '............7... | ............7...', ghost: '....5..3.......4 | ....5..3.3......', hat: '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.55', open: '................ | ................',
      ride:   '7...7...7...7... | 7...7...7...7...', tamb: '..5...5...5...5. | ..5...5...5...5.', wood: '..7..7..6..7..6. | ..7..7..6.7.7.66', one130: '7.......7....... | 7.......7.......', two130: '....7.......7... | ....7.......7...',
    }),
    // Wall to wall: everything a sixteenth earlier than you think.
    bounce: kit({
      kick:   '9......9..9..... | 9......9..9..9..', snare: '....9......9.... | ....9......9...6', ghost: '..3...3......4.. | ..3...3......4..', hat: '8.6.8.6.8.6.8.6. | 8.6.8.6.8.6.8.6.', open: '.............7.. | .............7..',
      ride:   '8...8...8...8... | 8...8...8...8...', tamb: '..7...7...7...7. | ..7...7...7...7.', wick: '..............9. | ................', one130: '9.......9....... | 9.......9.......', two130: '....9.......9... | ....9.......9...',
    }),
    half: kit({ kick: '9......7........ | 9.........7.....', snare: '........9....... | ........9.......', ghost: '..............4. | .............4.4', hat: '7...5...7...5... | 7...5...7...5.5.', rub: '................ | ............8...', one130: '6............... | 6...............', two130: '........6....... | ........6.......' }),
    rest: kit({ kick: '8.........7..... | 8.........7...5.', snare: '....6.......6... | ....6.......6...', ghost: '.......3........ | .......3.3......', hat: '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.6.4.', one130: '6.......6....... | 6.......6.......', two130: '....6.......6... | ....6.......6...' }),
    door: kit({ one130: '9.......9....... | 9.......9.......', two130: '....9.......9... | ....9.......9...' }),
  };
  const none = '................';
  const FILLS = [
    kit({ kick: '9..8......9.....', snare: '....9...9.9.9999', ghost: none, hat: '8.6.8.6.........', open: none, two130: '....9...........' }),
    // The needle is lifted, wound back and dropped again.
    kit({ kick: '9..8............', snare: '....9...........', ghost: none, hat: '8.6.8...........', open: none, tamb: '5.7.5...........', ride: '8...8...........', one130: '9...............', two130: '....9...........', wood: none, wick: none, spin: '........9.......' }),
    kit({ kick: '9.9.9...9.9.....', snare: '......9...9.9.99', ghost: none, hat: '8.6.8.6.8.6.....', open: none, one130: '9.......9.......', two130: none }),
    kit({ kick: '9..8......9.....', snare: '....9.......9.9.', ghost: none, hat: '8.6.8.6.........', open: none, rub: '........9.......', wick: '............9.9.', two130: '....9...........' }),
  ];
  const NUDGE = kit({ kick: '9..8......9.....', snare: '....9.......9.79', wick: '......8.........' });

  // ---- The bass ----
  // A saw through a filter that is nearly shut and rings: every note throws it open, a hard one further, and a slide leaves it where it is. Under it a plain
  // sine keeps the floor in. A whole bar is recorded at once, because the slides are the point of it.
  const squelch = (line, how) => ({ strum: true, len: BAR + 0.01, ch: 1, make(p, c) {
    const notes = riff(c, line, how, { STEP, SWING }), mouth = [[0, 180]];
    notes.forEach((e, k) => {
      const f = hz(e.m + 12), rest = f * 2.8 * c.open ** 0.5, wide = Math.min(5200, f * (e.hard ? 17 : 10) * c.open);
      if (notes[k - 1]?.slide) mouth.push([e.t + 0.05, Math.min(4800, wide * 0.8)]); else mouth.push([e.t + 0.0005, rest], [e.t + 0.007, wide]);
      mouth.push([e.t + Math.max(0.06, e.len * (e.hard ? 0.75 : 0.95)), rest * 1.1]);
    });
    const out = p.drive(2.6, p.hp(80, 0.6, p.lp(6500, 0.5))), res = steps(p.lp(mouth, 16, steps(p.lp(mouth.map(([t, f]) => [t, f * 1.5]), 1, out)))), pitch = glide(notes, hz, 12), a = gate(notes, 0.42);
    p.osc('sawtooth', pitch, a, res); p.osc('square', pitch, gate(notes, 0.16), res, -7);
    p.osc('sine', glide(notes, hz), gate(notes, 0.5, 0.92)); p.osc('triangle', glide(notes, hz), gate(notes, 0.12, 0.92));
  } });

  const low = [note('G1'), note('G2')];
  const PARTS = {
    climbs: { on: 'climb', chord: true, vel: 0.95, release: 0.008, bars: strum('9--------------- | ................') },
    tops:   { on: 'top', chord: true, vel: 0.95, release: 0.008, bars: strum('................ | 9---------------') },
    rises:  { on: 'rise', chord: true, vel: 0.95, release: 0.008, bars: strum('9---------------') },
    sinks:  { on: 'squish', low, vel: 0.95, release: 0.02, bars: walk('R-.R..8.7.5..3R- | R-.R..8.7-8.5-7-') },
    skips:  { on: 'squish', low, vel: 0.9, release: 0.02, bars: walk('R..R..5...7.8... | R..R..5...8.7.5.') },
    trips:  { on: 'squish', low, vel: 0.95, release: 0.02, bars: walk('R.....8R..7.8... | R.....8R..5..78.') },
    // The same as `climbs`, `tops` and `answer`, heard through a wall.
    murmur: { on: 'climb', chord: true, vel: 0.6, release: 0.008, bars: strum('9--------------- | ................') },
    mumble: { on: 'top', chord: true, vel: 0.6, release: 0.008, bars: strum('................ | 9---------------') },
    mutter: { on: 'chop', chord: true, vel: 0.6, release: 0.008, bars: strum('............8.9- | ............7.89') },
    creeps: { on: 'squish', low, vel: 0.95, release: 0.02, bars: walk('R.RR..R.8.7.5.R. | R.RR..R.5.7.8.n.') },
    sits:   { on: 'squish', low, vel: 0.85, release: 0.06, bars: walk('R-------..5-7-8-') },
    hums:   { on: 'organ', chord: true, vel: 0.7, release: 0.1, bars: strum('7-------6-------') },
    answer: { on: 'chop', chord: true, vel: 0.9, need: 0.2, release: 0.008, bars: strum('............8.9- | ............7.89') },
    push:   { on: 'chop', chord: true, vel: 0.9, need: 0.2, release: 0.008, bars: strum('..8...8-..8...8- | ..8...8-..8.8.89') },
    crunch: { on: 'chop', chord: true, vel: 0.9, need: 0.2, release: 0.008, bars: strum('9-------..8..... | 9-----....8...88') },
    prods:  { on: 'chop', chord: true, vel: 0.85, need: 0.2, release: 0.006, bars: strum('9............8.. | 9............8.8') },
    hits:   { on: 'brass', chord: true, vel: 0.8, need: 0.5, release: 0.04, bars: strum('9-............9- | ......9-........') },
  };
  const need = { ...NODRUMS, one130: NEVER, two130: NEVER, tamb: NEVER, wood: NEVER, wick: NEVER, rub: NEVER, spin: NEVER };
  const twang = (score, o) => ({ score, on: 'twang', vel: 0.85, ...o }), tok = (score, o) => ({ score, on: 'tok', vel: 0.9, ...o }), horn = (score, o) => ({ score, on: 'horn', vel: 0.6, need: 'more', ...o });
  const SECTIONS = {
    // The menu: the record is on already, in the room next door.
    title: { chords: list('Gm Eb Bb F Gm Eb Cm D'), groove: 'door', parts: list('murmur mumble mutter'), need: { ...need, one130: 0, two130: 0 }, takes: [wail(FARAWAY, { vel: 0.6 }), [tok(FARAWAY, { vel: 0.8 })]], lanes: { drum: [2600, 2600, 3200, 4500, 3200, 2600, 2600, 3200, 4500], riff: [900, 1100, 1600, 2600, 1300, 900, 1100, 1600, 3000] }, then: 'title' },
    intro: { chords: list('Gc Gc Gm Gm'), groove: 'step', parts: list('climbs tops'), need: { ...need, one130: 0, two130: 0, hat: 0, wick: 0 }, takes: [[]], lanes: { drum: [500, 900, 1800, 5000, 14000], riff: [260, 400, 700, 1400, 3200] }, then: 'build' },
    dropin: { chords: list('Eb F'), groove: 'step', parts: list('rises'), need: { ...need, one130: 0, two130: 0, hat: 0 }, takes: [[]], lanes: { drum: [700, 2500, 12000], riff: [300, 900, 4000] }, then: 'build' },
    build: { chords: list('Eb F D'), groove: 'steep', parts: list('rises push'), need: { hat: 0, kick: 0, tamb: 0, one130: 0, two130: 0, snare: NEVER, push: 0 }, takes: [wail(RUNGS, { to: 48, vel: 0.6 })], lanes: { drum: [1500, 4000, 9000, 18000], riff: [500, 1200, 3000, 12000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('Gc Gm Bb C Gm Gw Eb F'), groove: 'step', parts: list('climbs tops answer'), drop: true, takes: [wail(SIREN), [...wail(SIREN), horn(SIREN, { down: 12 })], [twang(SIREN, { to: 64, down: 12 }), ...wail(SIREN, { from: 64 })]] },
    sunrise: { chords: list('Eb F Gm Bb Eb F D Gm'), groove: 'steep', parts: list('rises push hits'), drop: true, takes: [wail(CORNICE), [horn(CORNICE, { down: 12, vel: 0.85, need: undefined }), ...wail(CORNICE, { from: 64 })]] },
    couloir: { chords: list('Gc Gm Ab Gm Gc Gm Cm D'), groove: 'steep', parts: list('sinks crunch'), drop: true, dark: true, takes: [[twang(BOOTPACK)], [twang(BOOTPACK), ...[0, 32, 64, 96].flatMap((from) => wail(BOOTPACK, { from, to: from + 16, up: 12, vel: 0.45, need: 'more' }))]] },
    glades: { chords: list('Bb F Gm Eb Bb F C Gm'), groove: 'weave', parts: list('skips prods'), drop: true, takes: [[tok(KNOCKING, { sway: 0.5 })], [tok(KNOCKING, { sway: 0.5 }), twang(KNOCKING, { down: 12, vel: 0.6 })]] },
    gully: { chords: list('Gm C Gm C Gm C Eb D'), groove: 'bounce', parts: list('trips prods hits'), drop: true, takes: [[twang(SIDEHIT, { down: 12 }), tok(SIDEHIT, { vel: 0.5 })], [...wail(SIDEHIT)]] },
    creek: { chords: list('Cm Gm Cm Gm Eb F Gm D'), groove: 'rest', parts: list('creeps prods'), drop: true, takes: [wail(UNDERTOW, { up: 12, vel: 0.6 }), [twang(UNDERTOW, { up: 12 })]] },
    open: { chords: list('Gm Eb Cm D'), groove: 'half', parts: list('sits hums'), takes: [[], wail(FARAWAY, { to: 1 })] },
    climb: { chords: list('Eb F Gm D'), groove: 'steep', parts: list('rises push'), riser: 2, takes: [wail(RUNGS)] },
    glory: { chords: list('Gm Gw Bb C Gm Gw Eb F'), groove: 'steep', parts: list('climbs tops push hits'), drop: true, need: { more: 0, hits: 0, tamb: 0.3 }, takes: [[...wail(SIREN), horn(SIREN, { down: 12 })]] },
    snowed: { chords: list('Gm Eb'), parts: list('hums'), need, takes: [[]], lanes: { riff: [500, 700, 900] }, then: 'snowed' },
    dig: { chords: list('Eb D'), groove: 'steep', parts: list('rises'), need: { kick: 0, hat: 0, one130: 0, two130: 0, snare: NEVER, tamb: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [250, 900, 8000] }, gap: true, then: null },
    summit: { chords: list('Gw'), parts: list('hums sits'), need, takes: [[...wail(YES), horn(YES, { down: 12, vel: 0.7, need: undefined })]], then: 'results' },
    results: { chords: list('Gm Eb Bb F Gm Eb Cm D'), groove: 'rest', parts: list('sits hums'), need: { ...need, hat: 0, kick: 0, snare: 0, one130: 0, two130: 0 }, takes: [[tok(FARAWAY)], wail(FARAWAY, { vel: 0.5 })], then: 'results' },
  };

  return {
    ...drop, BPM, LAZY, SHIFT: -4, HOME: 'Gm', CHORDS, SECTIONS, GROOVES, FILLS, NUDGE, PARTS, LANES: [...drop.LANES, 'wood', 'one130', 'two130'], RIPE: [2, 8], TURN: 4, PUMP: 0.7, ECHO: 3, GAIN: -1.3,
    PLAYLIST: {
      'Bunny slope': ['fall', 'glades', 'sunrise'], 'Summit bowl': ['fall', 'sunrise', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'gully'], 'The throat': ['couloir', 'gully'], Glades: ['glades', 'fall', 'glades', 'open'], 'The creek': ['creek', 'open', 'glades'], Deadfall: ['gully', 'glades'],
      'Big timber': ['glades', 'open', 'creek', 'sunrise'], 'Dark timber': ['creek', 'glades', 'couloir'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'couloir', 'fall'],
      'The roots': ['creek', 'gully', 'creek'], 'Root canal': ['gully', 'creek', 'gully'], Windfall: ['glades', 'gully', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'couloir'], 'The squeeze': ['couloir', 'gully', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['fall', 'gully', 'sunrise', 'open'], 'Jib yard': ['gully', 'fall', 'glades'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['gully', 'sunrise', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'couloir', 'open', 'glades', 'gully'],
    },
    NEED: { ...drop.NEED, one130: 0.12, two130: 0.12, wood: 0.1 },
    DESK: { ...faders(drop.DESK, { snare: -2.5, hat: -3, open: -2, ride: -2, tamb: -3 }), one130: [-8, 'drums', 0, 0], two130: [-8, 'drums', 0, 0], wood: [-17, 'drums', -14, -20], climb: [-5, 'riffBass', 0, 0], top: [-5, 'riffBass', 0, 0], rise: [-5, 'riffBass', 0, 0], squish: [-5, 'riffBass', 0, 0] },
    RECIPES: {
      ...PLAYED,
      climb: squelch('R-.R.8R.3-4.#57.', 'x....x..//x./.x.'), top: squelch('R-.R.8R.4-5.7-8-', 'x....x..//x.//x.'), rise: squelch('R.R8R.R8R.R8R.57', 'x..x...x...x..x.'),
      // One mouthful of the same, for lines that do not slide.
      squish: pitched([31, 36, 41, 46], 0.9, (p, f) => {
        const mouth = [[0, f * 4], [0.006, Math.min(4200, f * 22)], [0.13, f * 6], [0.88, f * 3.2]], a = (v) => [[0, 0], [0.003, v], [0.3, v * 0.7], [0.89, 0]];
        const out = p.drive(2.4, p.hp(80, 0.6, p.lp(6000, 0.5))), res = steps(p.lp(mouth, 14, steps(p.lp(mouth.map(([t, x]) => [t, x * 1.5]), 1, out))));
        p.osc('sawtooth', f * 2, a(0.4), res); p.osc('square', f * 2, a(0.15), res, -7); p.osc('sine', f, a(0.5)); p.osc('triangle', f, a(0.12));
      }),
      wood: { variants: 2, ...shot(0.12, (p) => { const f = p.r.range(700, 1150); p.osc('sine', [[0, f * 1.1], [0.006, f]], [[0, 0], [0.0008, 1], [0.03, 0.3], [0.11, 0]]); p.osc('sine', f * 2.6, [[0, 0], [0.0006, 0.35], [0.02, 0]]); }) },
      one130: beats(BPM, { kick: '8...8...8...8..5', ghost: '...4..3....4.33.', hat: '8.6.8.6486.68.66' }, LAZY), two130: beats(BPM, { snare: '8...8...8...8...', ghost: '...4..43.3....54', hat: '7.6.7.647.6.7.66' }, LAZY),
    },
  };
};
