// Loose Bolts: two guitars, one bass, and a drummer who has had too much cocoa. E minor, 178.
import { string } from './strings.js';

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk, pick }) => {
  // The guitars play bare fifths on the bass note. What is written here is for everything that sings on top, and for the clean guitar.
  const CHORDS = {
    Em: chord('E1',  'E3 B3 D4 G4 B4'),
    G:  chord('G1',  'G3 B3 D4 G4 A4'),
    A:  chord('A1',  'E3 A3 B3 E4 A4'),    // neither major nor minor
    As: chord('A1',  'E3 A3 C#4 E4 A4'),   // major after all
    C:  chord('C2',  'G3 C4 E4 G4 B4'),
    D:  chord('D2',  'A3 D4 F#4 A4 E5'),
    B:  chord('B1',  'F#3 B3 D#4 F#4 B4'),
    Bm: chord('B1',  'F#3 B3 D4 F#4 A4'),
    Bb: chord('A#1', 'F3 A#3 D4 F4 A#4'),  // the wrong one, on purpose
    F:  chord('F1',  'F3 A3 C4 F4 A4'),
  };

  // The one to shout along to.
  const BOLT = tune(`
    B4:4 D5:4 G5:4 F#5:2 G5:2 | A5:6 F#5:2 D5:8       |
    G5:4 F#5:2 E5:2 B4:4 D5:4 | E5:12 r:4             |
    B4:4 D5:4 G5:4 F#5:2 G5:2 | A5:6 B5:2 A5:4 F#5:4  |
    G5:4 E5:4 G5:4 A5:4       | F#5:6 E5:2 D5:8       `);
  // Low down, for steep places.
  const RATCHET = tune(`
    E4:3 E4:1 G4:2 E4:2 A4:3 G4:1 E4:4   | E4:3 E4:1 G4:2 E4:2 D4:4 B3:4  |
    G4:3 G4:1 B4:2 G4:2 D5:4 B4:4        | A4:3 A4:1 C5:2 A4:2 E5:4 D5:4  |
    E4:3 E4:1 G4:2 E4:2 A4:3 G4:1 E4:4   | E4:3 E4:1 G4:2 B4:2 D5:4 E5:4  |
    A#4:3 A#4:1 D5:2 A#4:2 F5:4 D5:4     | A4:3 A4:1 C5:2 E5:2 G5:4 A5:4  `);
  // A question shouted from one side of the gully, and the answer from the other.
  const HOLLER = tune(`
    E5:2 D5:2 B4:4 r:8 | D5:2 B4:2 G4:4 r:8 | F#5:2 E5:2 D5:4 r:8    | E5:2 D5:2 A4:4 r:4 B4:2 D5:2 |
    E5:2 D5:2 B4:4 r:8 | G5:2 D5:2 B4:4 r:8 | A5:2 F#5:2 D5:4 r:8    | E5:4 C#5:8 A4:4 `);
  const SPRINT = tune(`
    G5:2 E5:2 B4:2 E5:2 G5:2 A5:2 G5:2 E5:2 | F#5:2 D5:2 A4:2 D5:2 F#5:4 D5:4 | E5:2 C5:2 G4:2 C5:2 E5:2 G5:2 E5:2 C5:2 | D5:4 B4:4 G4:4 B4:4 |
    G5:2 E5:2 B4:2 E5:2 G5:2 A5:2 B5:4      | A5:2 F#5:2 D5:2 F#5:2 A5:8      | G5:4 A5:4 B5:4 G5:4                     | F#5:4 D#5:4 B4:8 `);
  const CHAIN = tune('E5:4 A5:4 E5:8 | F#5:4 B5:4 F#5:8 | G5:4 C6:4 G5:8 | A5:4 D6:4 A5:8');
  // The menu: the same shout, told quietly by the fire.
  const SPARKS = tune(`
    G4:6 B4:6 D5:4 | E5:12 r:4 | D5:6 B4:6 G4:4 | A4:12 r:4 | G4:6 B4:6 D5:4 | G5:12 r:4 | E5:6 C#5:6 A4:4 | A4:12 r:4 `);

  // What is left when the band lets go for a moment.
  const HAZE = tune(`
    G4:4 C5:4 E5:8 | F#5:6 E5:2 D5:8 | B4:4 E5:4 G5:8 | F#5:4 E5:12 | G4:4 C5:4 G5:8 | A5:6 F#5:2 D5:8 | D5:4 G5:4 B5:8 | A5:4 G5:12 `);

  const GROOVES = {
    step: kit({
      kick:  '9.....7.9.7..... | 9.....7.9...7.7.', snare: '....9.......9... | ....9.......9...', ghost: '.........2.....2 | .......2.....2..',
      hat:   '8.6.8.6.8.6.8.6. | 8.6.8.6.8.6.8.6.', open: '................ | ..............7.', ride: '9...7...9...7... | 9...7...9...7...', smash: '6...4...6...4... | 6...4...6...4...',
    }),
    // Twice as many snares as is polite.
    dodge: kit({
      kick:  '9...8...9...8... | 9...8...9..88...', snare: '..9...9...9...9. | ..9...9...9...9.', hat: '7...7...7...7... | 7...7...7...7...', open: '................ | ................', ride: '8.8.8.8.8.8.8.8. | 8.8.8.8.8.8.8.8.', smash: '................ | ................',
    }),
    // Everybody on the riff.
    steep: kit({
      kick:  '9..99.9.9..9.... | 9..99.9.9.......', snare: '....9.......9... | ....9.......9.77', ghost: '................ | ..........2.....', hat: '................ | ................', open: '................ | ................', low: '................ | ................',
      ride:  '8...8...8...8... | 8...8...8...8...', smash: '8...6...8...6... | 8...6...8...6...',
    }),
    weave: kit({
      kick:  '9.......9.7..... | 9.......9...7...', rim: '....7.......7... | ....7.......7..5', ghost: '.......2.......2 | .......2..2.....', hat: '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.646.', open: '................ | ................', ride: '7...5...7...5... | 7...5...7...5...',
    }),
    // Toms: the whole kit stamps its feet.
    bounce: kit({
      kick:  '9.....9.9....... | 9.....9.9.......', snare: '....9.......9... | ....9.......9...', high: '..............6. | ............6.6.', mid: '......6......... | ......6.........', low: '7.7.......7.7... | 7.7.......7.....', hat: '................ | ................',
      open:  '................ | ................', ride: '....6.......6... | ....6.......6...', smash: '7............... | ................',
    }),
    half: kit({ kick: '9.........9..... | 9.....7...9.....', snare: '........9....... | ........9.......', ghost: '................ | .............3..', hat: '................ | ................', open: '................ | ................', ride: '8...6...8...6... | 8...6...8...6...', smash: '8.......6....... | 8.......6.......' }),
    rest: kit({ kick: '7.......7....... | 7.......7.7.....', rim: '....6.......6... | ....6.......6...', hat: '5.3.5.3.5.3.5.3. | 5.3.5.3.5.3.5.3.' }),
  };
  const FILLS = [
    kit({ kick: '9.......9.......', snare: '....9.......9999', high: '................', mid: '................', low: '................', hat: '8.6.8.6.8.......' }),
    kit({ kick: '9.......9.......', snare: '....9...99......', high: '..........99....', mid: '............99..', low: '..............99', hat: '8.6.8.6.........' }),
    kit({ kick: '9.9.9.9.9.......', snare: '........9.9.9.99', low: '9.9.9.9.........', hat: '................' }),
    kit({ kick: '9...............', snare: '....9...........', high: '................', mid: '................', low: '................', hat: '........8.8.8.8.' }), // and stop
  ];

  const low = [note('E1'), note('D#2')];
  const PARTS = {
    ring:   { on: 'gtr', chord: true, vel: 0.95, release: 0.03, need: 0.12, bars: strum('9-----7-9---7--- | 9-----7-9-7-7---') },
    down:   { on: 'gtr', chord: true, vel: 0.9, release: 0.03, need: 0.12, bars: strum('9-7-9-7-9-7-9-7- | 9-7-9-7-9-7-9-7-') },
    stomp:  { on: 'gtr', chord: true, vel: 1, release: 0.02, need: 0.1, bars: strum('9--.......9-9-.. | 9--.......9-9---') },
    whole:  { on: 'gtr', chord: true, vel: 0.85, release: 0.08, need: 0.2, bars: strum('9---------------') },
    chug:   { on: 'chug', chord: true, vel: 0.95, release: 0.02, need: 0.1, bars: strum('9.77977.9.779.7. | 9.77977.9.7.9.9.') },
    tick:   { on: 'chug', chord: true, vel: 0.8, release: 0.02, need: 0.3, bars: strum('8.6.6.6.8.6.6.6.') },
    root:   { on: 'four', low, vel: 0.95, release: 0.02, bars: walk('R-R-R-R-R-R-R-R- | R-R-R-R-R-R-5-n-') },
    pedal:  { on: 'four', low, vel: 0.95, release: 0.02, bars: walk('R-RRR-R-R-RRR-R- | R-RRR-R-R-R-R-R-') },
    walk:   { on: 'four', low, vel: 0.95, release: 0.02, bars: walk('R---R-5-8---5-R- | R---R-5-6-5-3-n-') },
    long:   { on: 'four', low, vel: 0.9, release: 0.06, bars: walk('R-------------.. | R-------5-----n-') },
    pickin: { on: 'clean', from: note('E3'), vel: 0.6, tail: 0.5, release: 0.15, bars: pick('0...2...4...3... | 1...3...4...2...') },
    picks:  { on: 'clean', from: note('E3'), vel: 0.55, tail: 0.15, release: 0.08, need: 0.05, sway: 0.4, bars: pick('0.2.4.3.2.4.3.2. | 1.3.4.2.3.1.2.3.') },
  };
  const need = { ...NODRUMS, smash: NEVER, high: NEVER, mid: NEVER, low: NEVER }, dry = { ring: NEVER, down: NEVER };
  const lead = (score, o) => ({ score, on: 'lead', vel: 0.85, ...o }), clean = (score, o) => ({ score, on: 'clean', vel: 0.9, ...o }), both = (score, o) => ({ score, on: 'lead2', vel: 0.6, need: 'more', ...o });
  const SECTIONS = {
    title: { chords: list('Em C G D Em C As D'), parts: list('pickin long'), need, takes: [[clean(SPARKS, { up: 0 })], [clean(SPARKS, { up: 12, vel: 0.6 })]], then: 'title' },
    intro: { chords: list('Em Em G A Em Em'), groove: 'steep', parts: list('chug'), need: { ...need, chug: 0, hat: 0 }, takes: [[lead(RATCHET, { vel: 0.7 })]], lanes: { drum: [800, 1200, 2000, 3500, 6000, 9000, 14000], riff: [500, 800, 1300, 2200, 3800, 6500, 12000] }, then: 'build' },
    dropin: { chords: list('Em Em G A'), groove: 'steep', parts: list('chug'), need: { ...need, chug: 0, hat: 0 }, takes: [[lead(RATCHET, { vel: 0.7 })]], lanes: { drum: [1200, 2400, 5000, 9000, 14000], riff: [700, 1300, 2600, 5200, 12000] }, then: 'build' },
    build: { chords: list('C C D D'), groove: 'bounce', parts: list('stomp root'), need: { kick: 0, snare: NEVER, low: 0, mid: 0, high: 0, smash: NEVER, stomp: 0 }, takes: [[]], lanes: { drum: [9000, 11000, 13000, 16000, 18000] }, gap: true, then: null },
    fall: { chords: list('G D Em C G D C D'), groove: 'step', parts: list('ring root'), drop: true, takes: [[lead(BOLT, { from: 64 })], [lead(BOLT), both(BOLT, { down: 12 })], [lead(SPRINT, { to: 32 }), lead(BOLT, { from: 64 }), both(BOLT, { from: 64, down: 12 })]] },
    sunrise: { chords: list('C G D Em C G B B'), groove: 'step', parts: list('down walk'), drop: true, takes: [[lead(WHISTLE())], [lead(WHISTLE()), both(WHISTLE(), { down: 12 })], [clean(WHISTLE(), { to: 64 }), lead(WHISTLE(), { from: 64 }), both(WHISTLE(), { from: 64, down: 12 })]] },
    couloir: { chords: list('Em Em G A Em Em Bb A'), groove: 'steep', parts: list('chug pedal'), drop: true, dark: true, takes: [[lead(RATCHET)], [lead(RATCHET), both(RATCHET, { up: 12, to: 112 })], [lead(RATCHET, { from: 64 })]] },
    boulders: { chords: list('Em D C G Em D C B'), groove: 'dodge', parts: list('down root'), drop: true, takes: [[lead(SPRINT)], [lead(SPRINT), both(SPRINT, { down: 12 })], [clean(SPRINT, { to: 64 }), lead(SPRINT, { from: 64 })]] },
    gully: { chords: list('A A C C D D Em Em'), groove: 'bounce', parts: list('stomp pedal'), drop: true, takes: [[lead(HOLLERS())], [lead(HOLLERS()), both(HOLLERS(), { down: 12 })], [clean(HOLLERS(), { to: 64 }), lead(HOLLERS(), { from: 64 })]] },
    glades: { chords: list('Em G D A Em G D As'), groove: 'weave', parts: list('picks walk tick'), drop: true, takes: [[clean(HOLLER, { vel: 1 })], [lead(HOLLER, { vel: 0.7 })], []] },
    open: { chords: list('C D Em Em C D G G'), groove: 'half', parts: list('whole long picks'), takes: [[], [lead(HAZE, { vel: 0.7 })]] },
    climb: { chords: list('A B C D'), groove: 'bounce', parts: list('down pedal'), takes: [[lead(CHAIN), both(CHAIN, { down: 12, need: 'kick' })]] },
    glory: { chords: list('G D Em C G D C D'), groove: 'step', parts: list('down root'), need: { more: 0, smash: 0.3 }, drop: true, takes: [[lead(BOLT), both(BOLT, { down: 12 })], [lead(BOLT), clean(BOLT, { vel: 0.6 })]] },
    snowed: { chords: list('Em Em C C'), parts: list('pickin'), need, takes: [[]], then: 'snowed' },
    dig: { chords: list('C D Em Em'), groove: 'step', parts: list('tick root'), need: { kick: 0, snare: 0, hat: 0, tick: 0, smash: NEVER, ride: NEVER }, takes: [[]], lanes: { drum: [700, 1400, 3000, 7000, 15000], riff: [500, 1000, 2400, 6000, 12000] }, gap: true, then: null },
    summit: { chords: list('C D'), parts: list('whole long'), need: { ...need, whole: 0 }, takes: [[]], then: 'results' },
    results: { chords: list('G D Em C G Bm C D'), groove: 'rest', parts: list('pickin long'), need: { ...need, hat: 0, kick: 0, rim: 0 }, takes: [[clean(BOLT, { vel: 0.8 })], []], then: 'results' },
  };
  // Tunes for two pages only.
  function WHISTLE() {
    return tune(`
      E5:4 G5:4 E5:2 D5:2 C5:4 | D5:6 B4:2 G4:8 | F#5:4 A5:4 F#5:2 E5:2 D5:4 | E5:6 G5:2 B4:8 |
      E5:4 G5:4 E5:2 D5:2 C5:4 | D5:4 G5:4 B5:8 | F#5:4 D#5:4 F#5:4 B5:4     | A5:4 F#5:4 D#5:8 `);
  }
  function HOLLERS() {
    return tune(`
      A4:2 C5:2 E5:4 r:8 | E5:2 D5:2 A4:4 r:8 | C5:2 E5:2 G5:4 r:8 | G5:2 E5:2 C5:4 r:8 |
      D5:2 F#5:2 A5:4 r:8 | A5:2 F#5:2 D5:4 r:8 | E5:2 G5:2 B5:4 r:4 A5:2 G5:2 | E5:4 D5:4 B4:8 `);
  }

  return {
    BPM: 178, SHIFT: 5, HOME: 'Em', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['smash', 'high', 'mid', 'low'], RIPE: [3, 8], TURN: 4,
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['fall', 'sunrise', 'fall', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['boulders', 'couloir', 'boulders', 'open'],
      Couloir: ['couloir', 'boulders', 'couloir', 'open'], 'The throat': ['boulders', 'couloir'], Glades: ['glades', 'fall', 'glades', 'sunrise'], 'The creek': ['glades', 'open', 'glades'], Deadfall: ['glades', 'boulders'],
      'Big timber': ['fall', 'open', 'glades', 'sunrise'], 'Dark timber': ['glades', 'fall', 'open', 'glades'], 'Left and right': ['boulders', 'glades', 'boulders', 'open'], Zigzag: ['boulders', 'couloir', 'boulders', 'fall'],
      'The roots': ['gully', 'open', 'gully'], 'Root canal': ['gully', 'fall', 'gully'], Windfall: ['glades', 'fall', 'glades'], 'Close timber': ['boulders', 'fall', 'glades', 'boulders'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['boulders', 'fall', 'boulders'], 'The squeeze': ['boulders', 'couloir', 'boulders'], Matchsticks: ['couloir', 'boulders', 'couloir', 'boulders'],
      'Terrain park': ['sunrise', 'gully', 'fall', 'couloir'], 'Jib yard': ['couloir', 'sunrise', 'gully'], 'The pipe': ['gully', 'open', 'gully'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'boulders', 'sunrise'], 'Rail garden': ['sunrise', 'gully', 'open'], 'Jump line': ['fall', 'couloir', 'boulders', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'couloir', 'open', 'boulders', 'glades'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, choir: NEVER, hat: 0.1, kick: 0.1, snare: 0.12, ghost: 0.4, open: 0.3, ride: 0.62, smash: 0.7, high: 0.2, mid: 0.2, low: 0.2, more: 0.6 },
    BARE: true, PUMP: 0.12, GAIN: -1.6, ECHO: 4, LATE: { snare: 0.003 },
    HOW: { lead: { hold: 0.96, release: 0.05 }, lead2: { hold: 0.96, release: 0.05 }, clean: { hold: 1.3, release: 0.2 } },
    FADER: { impact: -11, crash: -13 },
    DESK: {
      kick: [-8, 'drums', 0, 0], snare: [-9, 'drums', -20, 0], ghost: [-18, 'drums', -20, 0], rim: [-14, 'drums', -14, 0], hat: [-19, 'drums', 0, 0], open: [-18, 'drums', 0, 0], ride: [-19, 'drums', -20, 0], smash: [-19, 'drums', -18, 0],
      high: [-11, 'drums', -16, 0], mid: [-11, 'drums', -16, 0], low: [-10, 'drums', -16, 0],
      gtr: [-12.5, 'riff', -20, 0], chug: [-11.5, 'riff', -22, 0], four: [-11, 'bass', 0, 0], lead: [-15.5, 'tape', -14, -13], lead2: [-18, 'tape', -14, -16], clean: [-9.5, 'tape', -11, -16],
    },
    RECIPES: {
      // Two takes of the same chord, one in each ear, through amplifiers that have had enough.
      gtr: { strum: true, len: 2.9, ch: 2, make(p, c) {
        const f = hz(note('E2') + (c.bass - note('E1') + 120) % 12);
        for (const side of [-0.85, 0.85]) {
          const amp = stack(p, 26, p.pan(side));
          [1, 1.5, 2].forEach((k, i) => string(p, f * k * (1 + side * 0.0006), amp, { len: 2.9, v: 0.5, when: 0.003 + i * 0.006 + p.r() * 0.004, ring: 4.5, dull: 0.25, pick: 0.8, rate: 24000 }));
        }
      } },
      // The same with the heel of the hand on the strings.
      chug: { strum: true, len: 0.24, ch: 2, make(p, c) {
        const f = hz(note('E2') + (c.bass - note('E1') + 120) % 12);
        for (const side of [-0.85, 0.85]) {
          const amp = p.peak(120, 1, 5, stack(p, 20, p.pan(side)));
          [1, 1.5].forEach((k, i) => string(p, f * k, amp, { len: 0.24, v: 0.6, when: i * 0.003 + p.r() * 0.002, ring: 0.28, dull: 0.8, pick: 0.55, cut: 0.22, rate: 24000 }));
        }
      } },
      // Sings because it is far too loud: squashed first, so that it does not die away.
      lead: pitched([47, 52, 57, 62, 67, 72, 77, 82, 87], 2, lead1),
      lead2: pitched([47, 52, 57, 62, 67, 72, 77, 82, 87], 2, lead1),
      clean: { ...pitched([52, 57, 62, 67, 72, 77, 82, 87], 2, (p, f) => {
        for (const side of [-0.6, 0.6]) string(p, f * (1 + side * 0.0016), p.hp(110, 0.5, p.lp(5200, 0.5, p.pan(side))), { len: 2, v: 0.6, when: side > 0 ? 0.012 : 0, ring: 2.4, dull: 0.5, pick: 0.55, at: 0.12, cut: 1.95 });
      }), ch: 2 },
      four: pitched([28, 33, 38, 43], 1.6, (p, f) => {
        const out = p.lp(2600, 0.5, p.drive(2.4, p.hp(32, 0.6)));
        string(p, f, p.peak(75, 0.8, 5, p.peak(850, 1, 4, out)), { len: 1.6, v: 0.8, ring: 2.6, dull: 0.7, pick: 0.55, at: 0.1, cut: 1.55 });
        p.osc('sine', f, [[0, 0], [0.006, 0.5], [0.4, 0.3], [1.55, 0]], out);
      }),
      kick: shot(0.3, (p) => {
        const bus = p.drive(1.9);
        p.osc('sine', [[0, 260], [0.012, 120], [0.05, 74], [0.2, 56]], [[0, 0], [0.001, 1], [0.05, 0.8], [0.24, 0]], bus); p.noise([[0, 0], [0.0006, 0.8], [0.006, 0.2], [0.02, 0]], p.bp(3800, 0.6, bus));
        p.noise([[0, 0], [0.004, 0.1], [0.22, 0]], p.lp(900, 0.5, p.room(0.2, bus)));
      }),
      snare: { variants: 3, ...shot(0.6, (p) => {
        const bus = p.hp(130, 0.6, p.drive(2)), wires = p.hp(1200, 0.5, p.lp(9000, 0.4, bus)), k = p.r.range(0.97, 1.03);
        p.osc('triangle', [[0, 330 * k], [0.01, 225 * k], [0.12, 205 * k]], [[0, 0], [0.001, 1], [0.05, 0.5], [0.18, 0]], bus); p.osc('sine', 412 * k, [[0, 0], [0.001, 0.3], [0.09, 0]], bus);
        p.noise([[0, 0], [0.001, 2.2], [0.02, 1.1], [0.1, 0.5], [0.24, 0]], wires, 'pink'); p.noise([[0, 0], [0.0005, 0.9], [0.012, 0]], p.bp(2400, 0.8, bus));
        p.noise([[0, 0], [0.003, 0.5], [0.3, 0]], p.bp(1200, 0.4, p.room(0.55, bus)));
      }, 2) },
      hat: { variants: 3, ...shot(0.09, (p) => { const out = p.hp(6200, 0.7, p.lp(12500, 0.4)); p.metal(p.r.range(400, 440), [[0, 0], [0.001, 0.8], [0.05, 0]], out); p.noise([[0, 0], [0.001, 0.8], [0.015, 0.3], [0.08, 0]], out); }) },
      smash: { variants: 2, ...shot(0.9, (p) => { for (const side of [-0.6, 0.6]) { const out = p.hp(3800, 0.5, p.lp(11000, 0.4, p.pan(side))); p.metal(p.r.range(330, 380), [[0, 0], [0.002, 0.9], [0.15, 0.4], [0.85, 0]], out); p.noise([[0, 0], [0.002, 0.7], [0.1, 0.3], [0.8, 0]], out); } }, 2) },
      high: tom(168, -0.4), mid: tom(124, 0), low: tom(88, 0.45),
    },
  };

  function lead1(p, f) {
    const squash = p.comp(-34, 6, 12, 0.002, 0.12, stack(p, 14)), k = 1 / (1 + (f / 900) ** 2);
    const s = string(p, f, p.lp(900 + 2600 * k, 0.6, p.amp(1.3, squash)), { len: 2, ring: 5, dull: 0.3, pick: 0.6, at: 0.22, cut: 1.98 });
    p.osc('sine', 5.6, [[0, 0.0001], [0.25, 0.0001], [0.5, 11], [2, 11]], s.detune); // the finger starts to shake once it is sure of the note
  }
  function tom(f, side) {
    return shot(0.5, (p) => {
      const bus = p.drive(1.6, p.pan(side));
      p.osc('sine', [[0, f * 1.9], [0.02, f * 1.2], [0.3, f]], [[0, 0], [0.002, 1], [0.12, 0.5], [0.42, 0]], bus); p.noise([[0, 0], [0.001, 0.5], [0.012, 0.1], [0.05, 0]], p.bp(1900, 0.7, bus));
      p.noise([[0, 0], [0.003, 0.14], [0.3, 0]], p.bp(700, 0.5, p.room(0.35, bus)));
    }, 2);
  }
};

// Preamp, power amp, and a paper cone that knows nothing above 5 kHz.
const stack = (p, gain, to = p.out) => {
  const cone = p.hp(85, 0.7, p.peak(2400, 1, 0.5, p.peak(420, 0.9, -1, p.lp(3900, 0.8, p.lp(4800, 0.7, to)))));
  return p.hp(120, 0.5, p.amp(gain / 10, p.drive(6, p.lp(6500, 0.5, p.amp(1.2, p.drive(2.5, cone))))));
};
