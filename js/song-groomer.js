// Night Groomer: the big machine goes up the empty slope with all its lamps on. C minor, 108.

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk, pick }) => {
  const CHORDS = {
    Cm: chord('C2',  'G3 C4 D#4 G4 D5'),    // Cm add9
    Ab: chord('G#1', 'G#3 C4 D#4 G4 C5'),   // Abmaj7
    Eb: chord('D#2', 'G3 A#3 D#4 F4 A#4'),
    Bb: chord('A#1', 'F3 A#3 D4 F4 C5'),
    Fm: chord('F1',  'G#3 C4 D#4 F4 C5'),   // Fm7
    Gm: chord('G1',  'F3 A#3 D4 G4 A#4'),   // Gm7
    Gs: chord('G1',  'G3 C4 D4 G4 C5'),     // Gsus4
    G:  chord('G1',  'G3 B3 D4 G4 B4'),     // the one that wants to go home
    Db: chord('C#2', 'F3 G#3 C4 F4 G#4'),   // Dbmaj7: the road bends
  };

  const HEADLAMP = tune(`
    G5:6 F5:2 D#5:2 C5:6  | C5:4 D#5:4 G5:6 F5:2  | D#5:6 F5:2 G5:4 A#5:4 | F5:12 r:4        |
    G5:6 F5:2 D#5:2 C5:6  | C5:4 D#5:4 G#5:6 G5:2 | F5:4 G#5:4 C6:6 A#5:2 | B5:8 G5:8        `);
  const SKYLINE = tune(`
    C6:4 A#5:4 G#5:4 D#5:4 | F5:6 D5:2 A#4:8 | G5:4 A#5:4 D#5:8 | D#5:4 D5:4 C5:8   |
    C6:4 A#5:4 G#5:4 C6:4  | D6:6 C6:2 A#5:8 | C6:6 D6:2 G5:8   | B5:4 G5:4 D5:8    `);
  const TRACKS = tune(`
    C5:3 C5:3 D#5:2 G5:4 F5:4    | D#5:3 D#5:3 D5:2 C5:8   | F5:3 F5:3 G#5:2 C6:4 A#5:4 | G#5:3 G#5:3 G5:2 F5:8 |
    G#5:3 G#5:3 C6:2 D#6:4 C6:4  | A#5:3 A#5:3 G#5:2 F5:8  | G5:3 G5:3 C6:2 D6:4 C6:4   | B5:6 G5:2 D5:8        `);
  // Reflectors on the trees, one after the other.
  const REFLECTORS = tune(`
    D#5:2 G5:2 A#5:2 r:2 G5:4 r:4  | D5:2 F5:2 A#5:2 r:2 G5:4 r:4 | C5:2 D#5:2 G#5:2 r:2 G5:4 r:4 | D#5:2 G5:2 A#5:2 r:2 F5:4 D#5:4 |
    C5:2 F5:2 G#5:2 r:2 C6:4 r:4   | C5:2 D#5:2 G5:2 r:2 C6:4 r:4 | D5:2 F5:2 A#5:2 r:2 D6:4 r:4  | C6:4 A#5:4 F5:8                 `);
  // The menu and the ride home: half as many notes, twice as long.
  const DASHBOARD = tune(`
    G5:8 D#5:8  | C5:12 D5:4 | D#5:8 G5:8 | F5:14 r:2 | G#5:8 F5:8 | G5:12 D#5:4 | D5:8 F5:8 | D5:8 B4:8 `);
  const LADDER = tune('G#4:4 C5:4 D#5:8 | A#4:4 D5:4 F5:8 | C5:4 D#5:4 G5:8 | D5:4 G5:4 B5:8');

  const GROOVES = {
    step: kit({
      kick:  '9.......9.9..... | 9.......9.....7.', snare: '....9.......9... | ....9.......9...', clap: '....7.......7... | ....7.......7...', ghost: '................ | ...............4',
      hat:   '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.54', open: '................ | ..............7.', ride: '..7...7...7...7. | ..7...7...7...7.', shaker: '4353435343534353 | 4353435343534353',
    }),
    // A straight four, for going downhill with intent.
    steep: kit({
      kick:  '9...9...9...9... | 9...9...9...9.7.', snare: '....9.......9... | ....9.......9...', clap: '....7.......7... | ....7.......7..5', ghost: '................ | ................',
      hat:   '..8...8...8...8. | ..8...8...8...8.', open: '................ | ................', ride: '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.5.', shaker: '5354535453545354 | 5354535453545354',
    }),
    weave: kit({
      kick:  '9.....7...9..... | 9.....7...9...5.', rim: '....8.......8... | ....8.......8.5.', clap: '................ | ............6...', ghost: '................ | ................',
      hat:   '6.446.446.446.44 | 6.446.446.446.44', open: '..............6. | ................', ride: '7...5...7...5... | 7...5...7...5...', shaker: '3.3.3.3.3.3.3.3. | 3.3.3.3.3.3.3.3.',
    }),
    bounce: kit({
      kick:  '9..9..9...9..... | 9..9..9...9.9...', snare: '....9.......9... | ....9.......9...', clap: '....7.......7... | ....7.......7...', ghost: '................ | ................',
      hat:   '7.7.7.7.7.7.7.7. | 7.7.7.7.7.7.7.7.', open: '................ | ..............7.', ride: '..7...7...7...7. | ..7...7...7...7.', high: '..............7. | ............7...', mid: '................ | .............7..', low: '...............7 | ..............7.',
    }),
    half: kit({ kick: '9.........7..... | 9..............7', snare: '........9....... | ........9.......', clap: '................ | ................', hat: '5...5...5...5... | 5...5...5...5.5.', ghost: '................ | ................', shaker: '3.4.3.4.3.4.3.4. | 3.4.3.4.3.4.3.4.' }),
    rest: kit({ kick: '7.......7....... | 7.......7.....5.', rim: '....6.......6... | ....6.......6...', hat: '4.3.4.3.4.3.4.3. | 4.3.4.3.4.3.4.3.' }),
  };
  const FILLS = [
    kit({ kick: '9.......9.......', snare: '....9.......9.99', clap: '....7...........', high: '........9.......', mid: '..........9.....', low: '...........9....', hat: '7.5.7.5.........' }),
    kit({ kick: '9.......9.......', snare: '....9...........', clap: '....7...........', high: '........99......', mid: '..........99....', low: '............99.9', hat: '7.5.7.5.........' }),
    kit({ kick: '9...9...9...9...', snare: '....9...9.9.9999', clap: '....7...7...7...', hat: '7.5.7.5.7.5.....' }),
    kit({ kick: '9...............', snare: '....9...........', clap: '....7.......7.7.', hat: '7.5.7.5.........' }),
  ];

  const low = [note('F1'), note('G2')];
  const PARTS = {
    eight: { on: 'saw', low, vel: 0.95, need: 0.05, bars: walk('R-R-R-R-R-R-R-R- | R-R-R-R-R-R-8-n-') },
    trot:  { on: 'saw', low, vel: 0.95, need: 0.05, bars: walk('R.RRR.RRR.RRR.RR | R.RRR.RRR.RR8.n.') },
    leap:  { on: 'saw', low, vel: 0.95, need: 0.05, bars: walk('R..R..8.R.R.8.R. | R..R..8.R.R.5.n.') },
    long:  { on: 'saw', low, vel: 0.95, release: 0.1, bars: walk('R-------------.. | R---------..5-n-') },
    under: { on: 'saw', low, vel: 0.6, release: 0.2, bars: walk('R--------------- ') },
    run:   { on: 'blip', from: note('G4'), vel: 0.75, need: 0.35, sway: 0.55, bars: pick('0123210123432101 | 0213243543210213') },
    lamps: { on: 'blip', from: note('C5'), vel: 0.78, need: 0, sway: 0.7, bars: pick('0..2..4..3..1.2. | 1..3..5..4..2.0.') },
    hits:  { on: 'brass', chord: true, vel: 0.9, need: 0.15, release: 0.06, bars: strum('9--..........8-- | ......7--.......') },
    push:  { on: 'brass', chord: true, vel: 0.9, need: 0.15, release: 0.06, bars: strum('9-----7-----8--- | ..7---8-....7-8-') },
    swell: { on: 'brass', chord: true, vel: 0.95, need: 0.1, release: 0.3, bars: strum('7--------------- ') },
  };
  const need = { ...NODRUMS, clap: NEVER, shaker: NEVER, high: NEVER, mid: NEVER, low: NEVER };
  const lead = (score, o) => ({ score, on: 'lead', vel: 0.8, ...o }), glow = (score, o) => ({ score, on: 'glow', vel: 0.8, ...o }), high = (score, o) => ({ score, on: 'lead2', vel: 0.5, need: 'more', ...o });
  const SECTIONS = {
    title: { chords: list('Cm Ab Eb Bb Fm Cm Gs G'), parts: list('under lamps'), need, takes: [[glow(DASHBOARD, { vel: 0.7 })], [glow(DASHBOARD, { vel: 0.7 }), lead(DASHBOARD, { down: 12, vel: 0.5 })]], then: 'title' },
    intro: { chords: list('Cm Cm Ab Bb'), groove: 'step', parts: list('eight lamps'), need: { ...need, eight: 0, hat: 0 }, takes: [[glow(DASHBOARD, { to: 32 })]], lanes: { drum: [700, 1500, 4000, 9000, 16000], pad: [700, 1100, 1700, 2600, 3600], riff: [300, 600, 1300, 3000, 7000] }, then: 'build' },
    dropin: { chords: list('Ab Bb'), groove: 'step', parts: list('eight lamps'), need: { ...need, eight: 0, hat: 0 }, takes: [[]], lanes: { drum: [900, 3000, 12000], pad: [900, 1700, 3200], riff: [400, 1200, 5000] }, then: 'build' },
    build: { chords: list('Fm Gs G'), groove: 'steep', parts: list('eight run'), need: { hat: 0, kick: 0, clap: 0.1, snare: NEVER, shaker: 0, run: 0, eight: 0 }, takes: [[]], lanes: { drum: [2000, 5000, 10000, 18000], pad: [1500, 2200, 3200, 4600], riff: [900, 1800, 4000, 12000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('Cm Ab Eb Bb Cm Ab Fm G'), groove: 'step', parts: list('eight hits run'), drop: true, takes: [[lead(HEADLAMP)], [lead(HEADLAMP), glow(HEADLAMP, { up: 12, vel: 0.4, need: 'more' })], [lead(HEADLAMP, { from: 64 })]] },
    sunrise: { chords: list('Ab Bb Eb Cm Ab Bb Gs G'), groove: 'step', parts: list('leap push run'), drop: true, takes: [[lead(SKYLINE)], [glow(SKYLINE), high(SKYLINE, { down: 12 })]] },
    couloir: { chords: list('Cm Cm Fm Fm Ab Bb Gs G'), groove: 'steep', parts: list('trot hits run'), drop: true, dark: true, takes: [[lead(TRACKS)], [lead(TRACKS, { down: 12, vel: 0.9 }), high(TRACKS)], [glow(TRACKS)]] },
    glades: { chords: list('Eb Gm Ab Eb Fm Cm Bb Bb'), groove: 'weave', parts: list('leap lamps swell'), drop: true, takes: [[glow(REFLECTORS)], [glow(REFLECTORS), lead(REFLECTORS, { down: 12, from: 64, vel: 0.6 })], [lead(REFLECTORS)]] },
    gully: { chords: list('Fm Fm Db Db Cm Cm Gm G'), groove: 'bounce', parts: list('trot push'), drop: true, takes: [[lead(TUNNEL())], [lead(TUNNEL()), high(TUNNEL(), { down: 12 })]] },
    open: { chords: list('Ab Ab Eb Bb'), groove: 'half', parts: list('long lamps swell'), takes: [[], [glow(DASHBOARD, { to: 1 })]] },
    climb: { chords: list('Ab Bb Cm G'), groove: 'steep', parts: list('trot run'), need: { run: 0 }, riser: 2, takes: [[lead(LADDER), high(LADDER, { up: 12, to: 48, need: 'kick' })]] },
    glory: { chords: list('Cm Ab Eb Bb Cm Ab Fm G'), groove: 'steep', parts: list('trot push run'), drop: true, need: { more: 0, clap: 0, run: 0.2 }, takes: [[lead(HEADLAMP), high(HEADLAMP, { down: 12 }), glow(HEADLAMP, { up: 12, vel: 0.35 })]] },
    snowed: { chords: list('Cm Ab'), parts: list('lamps'), need, takes: [[]], lanes: { pad: [500, 800, 1100] }, then: 'snowed' },
    dig: { chords: list('Fm G'), groove: 'steep', parts: list('eight'), need: { kick: 0, hat: 0, snare: NEVER, clap: 0, eight: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], pad: [900, 1900, 3600], riff: [300, 1000, 8000] }, gap: true, then: null },
    summit: { chords: list('Eb'), parts: list('long swell'), need: { ...need, swell: 0 }, takes: [[]], then: 'results' },
    results: { chords: list('Cm Ab Eb Bb Fm Cm Gs G'), groove: 'rest', parts: list('long lamps'), need: { ...need, hat: 0, kick: 0, rim: 0 }, takes: [[glow(DASHBOARD)], []], then: 'results' },
  };
  function TUNNEL() {
    return tune(`
      F5:2 G#5:2 C6:4 r:8  | A#5:2 G#5:2 F5:4 r:4 C5:4 | F5:2 G#5:2 C#6:4 r:8 | C6:2 G#5:2 F5:4 r:8   |
      G5:2 C6:2 D#6:4 r:8  | D6:2 C6:2 G5:4 r:4 D#5:4  | F5:2 A#5:2 D6:4 r:8  | D6:4 B5:4 G5:8        `);
  }

  return {
    BPM: 108, SHIFT: 1, HOME: 'Cm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['clap', 'shaker', 'high', 'mid', 'low'], RIPE: [2, 8], TURN: 4,
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['sunrise', 'fall', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'gully'], 'The throat': ['couloir', 'gully'], Glades: ['glades', 'sunrise', 'glades', 'open'], 'The creek': ['glades', 'open', 'sunrise'], Deadfall: ['gully', 'glades'],
      'Big timber': ['glades', 'open', 'fall', 'sunrise'], 'Dark timber': ['glades', 'fall', 'open', 'glades'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'couloir', 'fall'],
      'The roots': ['gully', 'open', 'gully'], 'Root canal': ['gully', 'fall', 'gully'], Windfall: ['glades', 'gully', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'couloir'], 'The squeeze': ['couloir', 'gully', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['sunrise', 'fall', 'gully', 'open'], 'Jib yard': ['gully', 'fall', 'sunrise'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['sunrise', 'gully', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'couloir', 'open', 'glades', 'gully'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, hat: 0.08, kick: 0.1, snare: 0.14, clap: 0.45, shaker: 0.6, ride: 0.72, ghost: 0.3, open: 0.4, high: 0.2, mid: 0.2, low: 0.2, more: 0.62 },
    PUMP: 0.75, ECHO: 3, GAIN: 0.9,
    HOW: { lead: { hold: 0.97, release: 0.08 }, lead2: { hold: 0.97, release: 0.08 }, glow: { hold: 1.4, release: 0.25 } },
    FADER: { impact: -11, crash: -17, pad: -11 },
    DESK: {
      kick: [-9.5, 'drums', 0, 0], snare: [-6.5, 'drums', -18, 0], clap: [-11.5, 'drums', -14, 0], ghost: [-20, 'drums', -18, 0], rim: [-14, 'drums', -12, -18], hat: [-14, 'drums', 0, 0], open: [-15, 'drums', 0, 0], ride: [-16, 'drums', 0, 0], shaker: [-18, 'drums', 0, 0],
      high: [-13, 'drums', -14, 0], mid: [-13, 'drums', -14, 0], low: [-12, 'drums', -14, 0],
      saw: [-14, 'riffBass', 0, 0], blip: [-14, 'riff', -14, -9], brass: [-11, 'riff', -13, 0], lead: [-11, 'tape', -13, -11], lead2: [-14, 'tape', -12, -12], glow: [-11, 'tape', -9, -9],
    },
    RECIPES: {
      // One oscillator and a half through a filter that opens like a mouth, once per note.
      saw: pitched([29, 34, 39, 44], 2.3, (p, f) => {
        const out = p.lp([[0, 240], [0.012, 2200], [0.16, 720], [2.2, 440]], 3.2, p.drive(1.5));
        p.osc('sawtooth', f, [[0, 0], [0.003, 0.5], [2.28, 0.4], [2.3, 0]], out, -4); p.osc('sawtooth', f, [[0, 0], [0.003, 0.42], [2.28, 0.34], [2.3, 0]], out, 6);
        p.osc('sine', f, [[0, 0], [0.004, 0.36], [2.28, 0.32], [2.3, 0]], p.drive(1.2));
      }),
      lead: pitched([53, 58, 63, 68, 73, 78, 83, 88], 2.4, lead1), lead2: pitched([53, 58, 63, 68, 73, 78, 83, 88], 2.4, lead1),
      blip: pitched([67, 72, 77, 82, 87], 0.4, (p, f) => {
        const out = p.lp([[0, 5200], [0.09, 1300], [0.38, 500]], 2);
        p.osc('square', f, [[0, 0], [0.002, 0.4], [0.16, 0.16], [0.39, 0]], out); p.osc('sawtooth', f, [[0, 0], [0.002, 0.3], [0.2, 0.1], [0.39, 0]], out, 8);
      }),
      // Glass over a lamp: the soft voice of the menu and the woods.
      glow: { ...pitched([58, 63, 68, 73, 78, 83, 88, 93], 2.6, (p, f) => {
        for (const side of [-0.55, 0.55]) {
          const g = p.pan(side), k = 1 + side * 0.0022;
          p.fm(f * k, 2, [[0, 1.4], [0.35, 0.4], [2.5, 0.1]], [[0, 0], [0.006, 0.55], [0.7, 0.32], [2.58, 0]], g); p.osc('triangle', f * k, [[0, 0], [0.02, 0.24], [2.58, 0]], g);
        }
      }), ch: 2 },
      brass: { strum: true, len: 2.4, ch: 2, make(p, c) {
        for (const side of [-0.7, 0.7]) {
          const out = p.lp([[0, 500], [0.035, 3600], [0.3, 1700], [2.3, 900]], 0.8, p.hp(170, 0.5, p.pan(side)));
          c.pad.forEach((m, i) => { for (const d of [-7, 6]) p.osc('sawtooth', hz(m), [[0, 0], [0.012, 0.15], [0.4, 0.1], [2.38, 0]], out, d + side * 3 + i); });
        }
      } },
      kick: shot(0.36, (p) => {
        const bus = p.drive(1.7);
        p.osc('sine', [[0, 320], [0.012, 130], [0.06, 66], [0.28, 47]], [[0, 0], [0.001, 1], [0.12, 0.75], [0.33, 0]], bus); p.noise([[0, 0], [0.0006, 0.5], [0.01, 0]], p.bp(3000, 0.7, bus));
      }),
      // A plate as large as a barn, and somebody slams the door on it.
      snare: { variants: 2, ...shot(0.46, (p) => {
        const gate = p.amp([[0, 1], [0.3, 0.8], [0.345, 0]], p.hp(140, 0.6)), bus = p.drive(1.8, gate);
        p.osc('triangle', [[0, 300], [0.02, 195], [0.2, 172]], [[0, 0], [0.001, 1], [0.14, 0]], bus); p.noise([[0, 0], [0.001, 1.6], [0.05, 0.5], [0.2, 0]], p.hp(900, 0.5, p.lp(8200, 0.4, bus)), 'pink');
        p.noise([[0, 0], [0.002, 0.8], [0.06, 0]], p.lp(6500, 0.4, p.room(1.4, p.amp(0.9, gate))), 'pink');
      }, 2) },
      clap: { variants: 2, ...shot(0.3, (p) => { const out = p.bp(1500, 0.7, p.hp(600, 0.5)); for (const t of [0, 0.011, 0.023]) { p.at = t; p.noise([[0, 0], [0.001, 1], [0.012, 0]], out); } p.at = 0.032; p.noise([[0, 0], [0.001, 1], [0.05, 0.3], [0.24, 0]], out); p.at = 0; }, 1) },
      hat: { variants: 2, ...shot(0.07, (p) => { const out = p.hp(7400, 0.7, p.lp(13000, 0.4)); p.metal(520, [[0, 0], [0.001, 0.7], [0.04, 0]], out); p.noise([[0, 0], [0.001, 0.8], [0.055, 0]], out); }) },
      open: shot(0.34, (p) => { const out = p.hp(6800, 0.6, p.lp(12000, 0.4)); p.metal(520, [[0, 0], [0.001, 0.6], [0.3, 0]], out); p.noise([[0, 0], [0.001, 0.6], [0.3, 0]], out); }),
      shaker: { variants: 2, ...shot(0.09, (p) => { p.noise([[0, 0], [0.02, 0.6], [0.08, 0]], p.bp(7200, 1.2)); }) },
      high: tom(190, -0.5), mid: tom(140, 0), low: tom(98, 0.5),
    },
  };

  // Two saws a hair apart and a square an octave down. The filter eases with the pitch, so the top never bites.
  function lead1(p, f) {
    const out = p.lp([[0, Math.min(5200, f * 3)], [0.05, Math.min(6200, f * 7)], [0.5, Math.min(4600, f * 4.5)], [2.4, Math.min(3600, f * 3.5)]], 1.1), a = (v) => [[0, 0], [0.012, v], [0.2, v * 0.85], [2.34, v * 0.8], [2.4, 0]];
    const all = [p.osc('sawtooth', f, a(0.34), out, -6), p.osc('sawtooth', f, a(0.34), out, 6), p.osc('square', f / 2, a(0.14), out)];
    for (const o of all) p.osc('sine', 5.4, [[0, 0.0001], [0.28, 0.0001], [0.6, 9], [2.4, 9]], o.detune);
  }
  function tom(f, side) {
    return shot(0.42, (p) => { const gate = p.amp([[0, 1], [0.3, 0.8], [0.36, 0]], p.pan(side)), bus = p.drive(1.4, gate); p.osc('sine', [[0, f * 2.4], [0.05, f * 1.25], [0.35, f * 0.9]], [[0, 0], [0.001, 1], [0.35, 0]], bus); p.noise([[0, 0], [0.001, 0.4], [0.2, 0]], p.bp(f * 6, 0.6, bus), 'pink'); }, 2);
  }
};
