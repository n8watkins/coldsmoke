// Second Thermos: old drums, a round bass, and three cornets who have found two notes half a step apart and like them. B flat minor, 92.
import band from './band-whumpf.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, NEED, strum, walk, pick } = words;
  const CHORDS = {
    Bbm: chord('A#1', 'G#3 C4 C#4 F4'),          // Bbm9
    Gb:  chord('F#1', 'A#3 C#4 F4 G#4'),         // Gbmaj9
    Ebm: chord('D#2', 'F#3 A#3 C#4 F4'),         // Ebm9
    F7:  chord('F1',  'A3 C4 D#4 G#4'),          // F7 with a sharp nine: sweet and sour in one cup
    Db:  chord('C#2', 'F3 G#3 C4 D#4'),          // Dbmaj9
    As:  chord('G#1', 'F#3 A#3 C4 F4'),          // Ab13
    Ch:  chord('C2',  'A#3 C4 D#4 F#4', 'F#2'),  // Cm7b5
    Ba:  chord('G#1', 'A#3 C#4 F4 G#4', 'C#2'),  // Bbm with its seventh in the cellar
    Gd:  chord('G1',  'A#3 C#4 F4 G4', 'C#2'),   // Gm7b5, one step further down
  };

  // The hook: a sigh of half a step, a jump, and the same sigh again on the way home. Later a fourth higher, and once an octave up.
  // The floor climbs under the first half; when the tune starts again it finds another floor there, and that one goes down.
  const LID = tune(`
    C#5:2 C5:2 r:2 F5:4 D#5:2 C5:4   | r:2 C#5:2 C5:2 A#4:6 r:4  | F#5:2 F5:2 r:2 A#5:4 G#5:2 F5:4  | r:2 F#5:2 F5:2 D#5:6 r:4 |
    C#5:2 C5:2 r:2 F5:4 G#5:2 A#5:4  | r:2 C#6:2 C6:2 A#5:6 r:4  | F#5:2 F5:2 r:2 A#5:4 G#5:2 F#5:4 | r:2 F#5:2 F5:2 C5:6 r:4  `);
  const SECOND = tune(`
    A#4:2 G#4:2 r:2 C#5:4 C5:2 G#4:4 | r:2 A#4:2 G#4:2 F4:6 r:4  | D#5:2 C#5:2 r:2 F#5:4 F5:2 C#5:4 | r:2 D#5:2 C5:2 A4:6 r:4  |
    A#4:2 G#4:2 r:2 C#5:4 D#5:2 F5:4 | r:2 A#5:2 G#5:2 F5:6 r:4  | D#5:2 C#5:2 r:2 F#5:4 F5:2 D#5:4 | r:2 D#5:2 C5:2 A4:6 r:4  `);
  // The same two notes the other way round.
  const REFILL = tune(`
    C5:2 C#5:2 r:2 F5:4 G#5:2 A#5:4  | r:2 A#5:2 G#5:2 F5:6 r:4  | F5:2 F#5:2 r:2 A#5:4 G#5:2 C#6:4 | r:2 G#5:2 F5:2 D#5:6 r:4 |
    C5:2 C#5:2 r:2 F5:4 D#5:2 C#5:4  | r:2 D#5:2 G#5:2 F5:6 r:4  | F5:2 F#5:2 r:2 C6:4 A#5:2 F#5:4  | r:2 A5:2 C6:2 A5:6 r:4   `);
  // What comes out: long and warm, and in no hurry about it.
  const POUR = tune(`
    F5:3 F#5:5 A#5:6 r:2 | G#5:3 F#5:3 F5:6 r:4        | D#5:3 F5:5 C6:6 r:2 | A#5:3 G#5:3 F5:6 r:4 |
    F5:3 F#5:5 A#5:8     | C6:3 C#6:3 C6:2 G#5:6 r:2   | A5:3 F5:5 C6:8      | C6:3 A5:5 F5:6 r:2   `);
  const SPOONS = tune(`
    r:2 F5:1 F5:1 D#5:2 F5:2 r:2 C#5:2 A#4:4   | r:2 F5:1 F5:1 D#5:2 C#5:2 r:2 G#4:2 A#4:4  | r:2 A#5:1 A#5:1 G#5:2 A#5:2 r:2 F#5:2 D#5:4 | r:2 A#5:1 A#5:1 G#5:2 F#5:2 r:2 C#5:2 D#5:4 |
    r:2 C#6:1 C#6:1 A#5:2 C#6:2 r:2 G#5:2 F5:4 | r:2 C#6:1 C#6:1 A#5:2 G#5:2 r:2 F5:2 C#5:4 | r:2 F#5:1 F#5:1 D#5:2 F#5:2 r:2 A#5:2 F#5:4 | r:2 A5:1 A5:1 C6:2 A5:2 r:2 F5:2 D#5:4     `);
  // Everybody on one bench, stamping: a bar all together, and a bar for whoever has breath left.
  const BENCH = tune(`
    A#4:2 r:2 C#5:1 C#5:1 A#4:2 r:2 D#5:2 C#5:4 | r:4 F5:2 D#5:2 C#5:2 A#4:2 r:4  | D#5:2 r:2 F#5:1 F#5:1 D#5:2 r:2 G#5:2 F#5:4 | r:4 F5:2 D#5:2 C#5:2 A#4:2 r:4 |
    A#4:2 r:2 C#5:1 C#5:1 A#4:2 r:2 F5:2 G#5:4  | r:4 A#5:2 G#5:2 F5:2 C#5:2 r:4  | A#5:2 r:2 A#5:1 A#5:1 G#5:2 r:2 F5:2 C#5:4  | r:4 D#5:2 F5:2 G#5:2 A5:2 r:4  `);
  const STEAM = tune(`
    A#4:10 C#5:2 D#5:4 | F5:12 r:4 | D#5:10 C#5:2 C5:4 | G#4:12 r:4 | A#4:10 C#5:2 D#5:4 | F#5:12 r:4 | F5:10 D#5:2 C5:4 | A4:12 r:4 `);
  // One note it cannot leave alone, and the floor going down under it.
  const DRAUGHT = tune(`
    F5:2 r:2 F5:2 G#5:4 F5:2 r:4 | F5:2 r:2 F5:2 G#5:4 D#5:2 r:4 | F5:2 r:2 F5:2 A#5:4 F5:2 C#5:4 | F5:2 r:2 F5:2 A#5:4 G#5:2 F5:4 |
    F5:2 r:2 F5:2 G#5:4 F5:2 r:4 | F5:2 r:2 F5:2 A#5:4 G#5:2 r:4 | F5:2 r:2 F5:2 C#6:4 A#5:2 G5:4 | F5:2 r:2 F5:2 A5:4 C6:6        `);
  // The same sigh as in the hook, from the far side of the valley.
  const HORIZON = tune('F#5:4 F5:12 | r:4 C#5:4 A#4:8 | D#5:4 C5:12 | r:4 A4:4 C5:8');
  const STAIRS = tune('D#5:2 F5:2 r:2 F#5:4 F5:2 A#5:4 | F5:2 F#5:2 r:2 A5:4 F#5:2 C6:4 | F#5:2 G#5:2 r:2 A#5:4 G#5:2 C#6:4 | G#5:2 A#5:2 r:2 C6:4 A#5:2 C6:4');
  // On the bench outside, afterwards, in the major key that was in the flask all along.
  const DREGS = tune(`
    F5:2 D#5:2 r:2 G#5:4 F5:2 D#5:4 | r:2 F5:2 D#5:2 C#5:6 r:4 | A#5:2 G#5:2 r:2 C#6:4 A#5:2 G#5:4 | r:2 A#5:2 G#5:2 F5:6 r:4 |
    F5:2 D#5:2 r:2 G#5:4 A#5:2 C6:4 | r:2 A#5:2 G#5:2 F5:6 r:4 | F#5:2 F5:2 r:2 A#5:4 F#5:2 D#5:4  | r:2 F5:2 D#5:2 C5:6 r:4  `);

  // `kick` is only the floor under the old one, and what the bass makes room for.
  const GROOVES = {
    step: kit({
      oldkick: '9......6..8..... | 9.6.......8..5..', kick: '5......3..5..... | 5.3.......5..3..', oldsnare: '....9.......9..3 | ....9..3....9...',
      oldhat: '7.5.7.5.7.5.7.55 | 7.5.7.557.5.7...', oldopen: '................ | ..............6.', cup: '..........5..... | ......4.........',
      rattle: '3.543.543.543.54 | 3.543.543.543.5.', clap: '....7.......7... | ....7.......7...',
    }),
    stroll: kit({
      oldkick: '9.....5...8..... | 9.....5..68.....', kick: '5.....3...5..... | 5.....3..35.....', oldsnare: '....9..2....9... | ....9.......9.24',
      oldhat: '6..56..56..56..5 | 6..56..56..56...', oldopen: '..5.......5..... | ..5.......5...6.', cup: '................ | ................',
      rattle: '4..54..54..54..5 | 4..54..54..54...', clap: '....7.......7... | ....7.......7...',
    }),
    weave: kit({
      oldkick: '8.........7..... | 8.....6...7.....', kick: '4.........4..... | 4.....3...4.....', rim: '....8.......8... | ....8.....4.8...', cup: '..5...5...5...5. | ..5...5..45...5.',
      oldhat: '4...4...4...4... | 4...4...4...4.4.', rattle: '...4...4...4...4 | ...4...4...4...4',
    }),
    stomp: kit({
      oldkick: '9.....8...8..... | 9...............', kick: '5.....5...5..... | 5...............', oldsnare: '....9..2.2..9... | ....9..2.2..9..4', clap: '............7... | ............7...',
      oldhat: '7.7.7.7.7.7.7.7. | 7.557.557.557.5.', oldopen: '................ | ..............6.', edge: '................ | 8..7..8.........', rattle: '..6...6...6...6. | ..6...6...6...6.',
    }),
    steep: kit({
      oldkick: '9..6...6..8..6.. | 9..6...6..8.6...', kick: '5..3...3..5..3.. | 5..3...3..5.3...', oldsnare: '....9..2.3..9..2 | ....9..2.3..9.33',
      oldhat: '7.557.557.557.55 | 7.557.557.557...', oldopen: '................ | ..............7.', cup: '................ | ................',
      rattle: '4.534.534.534.53 | 4.534.534.534.5.', clap: '....7.......7... | ....7.......7...',
    }),
    half: kit({ oldkick: '9.........5..... | 9......5........', kick: '5.........3..... | 5......3........', oldsnare: '........9....... | ........9......3', oldhat: '5...4...5...4... | 5...4...5...4.4.', cup: '......5.....4... | ......5.........', rattle: '..4...4...4...4. | ..4...4...4...4.' }),
    // Half a bar of nothing but an edge going back and forth, and then everybody. (`snare: NEVER` keeps the fills out of it.)
    lead: kit({ oldkick: '9......6..8..... | 9.6.............', kick: '5......3..5..... | 5.3.............', oldsnare: '....9.......9..3 | ....9...........', oldhat: '7.5.7.5.7.5.7.55 | 7.5.7...........', edge: '................ | ........8..7..9.' }),
    rest: kit({ oldkick: '7.........5..... | 7.........5.....', rim: '....7.......7... | ....7.......7..3', oldhat: '4.3.4.3.4.3.4.3. | 4.3.4.3.4.334.3.' }),
  };
  const FILLS = [
    kit({ oldkick: '9.6.....8.......', kick: '5.3.....5.......', oldsnare: '....9.......5678', oldhat: '7.5.7.5.7.......', oldopen: '................', cup: '................', edge: '................', rattle: '3.543.5.........' }),
    kit({ oldkick: '9......6........', kick: '5......3........', oldsnare: '....9...........', oldhat: '7.5.7...........', oldopen: '................', cup: '................', edge: '........8..7..9.', rattle: '3.543...........' }),
    kit({ oldkick: '9......6..8..6..', kick: '5......3..5..3..', oldsnare: '....9..5.6..9..7', oldhat: '7.5.7.5.7.5.7...', oldopen: '..............7.', cup: '................', edge: '................', rattle: '3.543.5.........' }),
  ];

  const low = [note('F1'), note('D#3')], thumb = { on: 'belly', low, vel: 0.95, release: 0.035, loose: 0.006 }, wax = { on: 'wax', chord: true, vel: 0.85, release: 0.05 }, voices = [0, 1, 2];
  const PARTS = {
    // The bass
    under:  { ...thumb, bars: walk('R-----.R..8-7-5- | R-----.R..3-5-n- | R-----.R..R-7-8- | R---..5-7-..8-n- | R-----.R..5-7-8- | R---..3-5-..3-n- | R-----.R..8-5-3- | R-..R-..5-7-8-n-') },
    amble:  { ...thumb, bars: walk('R---3---5---7-8- | R---8-7-5---3-n- | R---3---5---8-7- | R---8---7-5-3-n- | R---3---5-8-7-5- | R-5-8---7-5-3-n- | R---3---5---7--- | 8---7---5-3-R-n-') },
    tiptoe: { ...thumb, vel: 0.85, bars: walk('R--...R-..R---.. | R--...R-..5---n- ') },
    bench:  { ...thumb, bars: walk('R-..33R-..5-3--- | ....5-5-3-R-..n-') },
    cellar: { ...thumb, bars: walk('R---..R-R---8-R- | R---..R-R---5-n-') },
    sink:   { ...thumb, vel: 0.9, bars: walk('R-------....R-5- | R-----------..n-') },
    trot:   { ...thumb, bars: walk('R-8-R-8-R-8-R-8- | R-8-R-8-R-8-R-n-') },
    deep:   { ...thumb, vel: 0.75, bars: walk('R---------------') },
    // The record
    chop:   { ...wax, bars: strum('8-----..5---.... | 8---......6--...') },
    skank:  { ...wax, vel: 0.75, bars: strum('..7-..5-..7-..6- | ..7-..5-..7-....') },
    slab:   { ...wax, vel: 0.75, bars: strum('8-------6-------') },
    prick:  { ...wax, vel: 0.7, bars: strum('8-..8-..6-..8-.. | 8-..8-..6-..8-6-') },
    // The rest of the brass
    hits:   { on: 'brass', chord: true, vel: 1.2, release: 0.05, need: 0.45, bars: strum('................ | ............8-6- | ................ | ............7-9-') },
    swell:  { on: 'brass', chord: true, vel: 0.8, release: 0.1, need: 0.55, bars: strum('6-------........') },
    stamps: { on: 'brass', chord: true, vel: 1.1, release: 0.04, need: 0.4, bars: strum('9-..55..........  | ................') },
    // A string that has something to add whenever the cornets breathe
    lick:   { on: 'gut', from: note('A#4'), vel: 0.5, need: 0.5, sway: 0.4, loose: 0.008, bars: pick('................ | ............3.21 | ................ | ............5.43 | ................ | ..............34 | ................ | ..............32') },
    drips:  { on: 'gut', from: note('A#4'), vel: 0.42, need: 0.15, sway: 0.5, bars: pick('....2.......1... | ......3.....0... | ....1.....4..... | ..3.......2.....') },
    fidget: { on: 'gut', from: note('F4'), vel: 0.5, need: 0.7, sway: 0.6, loose: 0.008, bars: pick('..1.2...3.2.1... | ....2.1...0.1.2.') },
    ...Object.fromEntries(voices.map((i) => [`hum${i}`, { on: 'hum', from: note('F#3'), vel: 0.6, need: 0.35, attack: 0.16, release: 0.18, pan: (i - 1) * 0.4, bars: pick(`${i}---------------`) }])),
  };
  const parts = (s) => list(s).flatMap((n) => (n === 'hum' ? voices.map((i) => n + i) : n)), hush = (s) => Object.fromEntries(parts(s).map((n) => [n, 0]));
  const old = ['oldkick', 'oldsnare', 'oldhat', 'oldopen', 'cup', 'rattle', 'edge', 'clap'], need = { ...NODRUMS, ...Object.fromEntries(old.map((k) => [k, NEVER])) };
  const cornet = (score, o) => ({ score, on: 'cornet', vel: 0.9, ...o }), gut = (score, o) => ({ score, on: 'gut', vel: 0.9, ...o }), hum = (score, o) => ({ score, on: 'hum', vel: 1.1, ...o });
  const low2 = { vel: 0.55 };
  const round = list('Bbm Db Ebm F7 Gb Db Ch F7');
  const SECTIONS = {
    title: { chords: round, parts: parts('deep slab hum'), need: { ...need, ...hush('hum') }, takes: [[gut(LID, { vel: 0.8 })], [cornet(LID, { vel: 0.42 })]], then: 'title' },
    intro: { chords: round.slice(0, 4), groove: 'rest', parts: parts('deep slab'), need: { ...need, oldhat: 0, rim: 0 }, takes: [[gut(LID, { to: 64, vel: 0.8 })]], lanes: { drum: [600, 1000, 1900, 3800, 8000], riff: [600, 900, 1400, 2300, 4000] }, then: 'build' },
    dropin: { chords: list('Ebm F7'), groove: 'rest', parts: parts('deep slab'), need: { ...need, oldhat: 0, rim: 0 }, takes: [[gut(LID, { from: 32, at: -32, to: 64, vel: 0.8 })]], lanes: { drum: [800, 2400, 8000], riff: [700, 1600, 4000] }, then: 'build' },
    build: { chords: list('Ebm F7'), groove: 'lead', parts: parts('chop trot'), need: { snare: NEVER, oldhat: 0, oldkick: 0, oldsnare: 0, edge: 0, kick: 0 }, takes: [[]], lanes: { drum: [900, 6000, 18000], riff: [700, 2600, 14000] }, then: null },
    fall: { chords: round, groove: 'step', parts: parts('under chop hits fidget'), drop: true, takes: [[cornet(LID)], [cornet(LID), cornet(SECOND, low2)], [cornet(REFILL), hum(SECOND, { vel: 0.7 })], [gut(LID, { to: 64 }), cornet(LID, { from: 64 }), cornet(SECOND, { ...low2, from: 64 })]] },
    sunrise: { chords: list('Ebm As Db Bbm Ebm As F7 F7'), groove: 'stroll', parts: parts('amble skank swell lick'), drop: true, takes: [[cornet(POUR)], [cornet(POUR), hum(POUR)], [hum(POUR, { to: 64 }), cornet(POUR, { from: 64 }), hum(POUR, { from: 64, down: 12 })]] },
    glades: { chords: list('Bbm Bbm Ebm Ebm Gb Gb Ch F7'), groove: 'weave', parts: parts('tiptoe skank'), drop: true, need: { oldsnare: NEVER }, takes: [[gut(SPOONS)], [gut(SPOONS), gut(SPOONS, { down: 12, vel: 0.5 })], [gut(SPOONS, { to: 64 }), cornet(SPOONS, { from: 64, down: 12, vel: 0.6 })]] },
    boulders: { chords: list('Bbm Bbm Ebm Bbm Bbm Bbm Gb F7'), groove: 'stomp', parts: parts('bench stamps fidget'), drop: true, need: { clap: 0.4 }, takes: [[cornet(BENCH)], [cornet(BENCH), gut(BENCH, { down: 12 })], [gut(BENCH, { to: 64 }), cornet(BENCH, { from: 64 })]] },
    couloir: { chords: list('Bbm Ba Gd Gb Bbm Ba Gd F7'), groove: 'steep', parts: parts('cellar prick fidget'), drop: true, dark: true, takes: [[gut(DRAUGHT)], [gut(DRAUGHT), cornet(DRAUGHT, { down: 12, vel: 0.5 })], [cornet(DRAUGHT, { vel: 0.75 })]] },
    creek: { chords: list('Ebm Ebm As As Gb Ch F7 F7'), groove: 'half', parts: parts('sink slab'), drop: true, takes: [[cornet(STEAM, { vel: 0.75 })], [hum(STEAM), cornet(STEAM, { from: 64, vel: 0.6 })], [gut(STEAM), hum(STEAM, { down: 12 })]] },
    open: { chords: list('Ebm Gb Db F7'), groove: 'rest', parts: parts('deep slab hum drips'), need: { ...need, rim: 0.3, oldhat: 0.2, oldkick: 0.2 }, loud: 1.4, takes: [[hum(HORIZON)], [cornet(HORIZON, { vel: 0.5 })]] },
    climb: { chords: list('Ebm F7 Gb As'), groove: 'steep', parts: parts('trot prick swell'), need: hush('swell'), takes: [[cornet(STAIRS)]] },
    glory: { chords: round, groove: 'steep', parts: parts('under chop hits hum fidget'), drop: true, need: { ...hush('hum hits'), clap: 0 }, takes: [[cornet(LID), cornet(SECOND, low2), hum(LID, { vel: 0.8 })]] },
    snowed: { chords: list('Ebm Gb'), parts: parts('hum slab'), need: { ...need, ...hush('hum') }, takes: [[]], lanes: { riff: [400, 600, 900] }, then: 'snowed' },
    dig: { chords: list('Ebm F7'), groove: 'lead', parts: parts('trot chop'), need: { snare: NEVER, oldhat: 0, oldkick: 0, oldsnare: 0, edge: 0, kick: 0 }, takes: [[]], lanes: { drum: [500, 2400, 14000], riff: [400, 1500, 9000] }, then: null },
    summit: { chords: list('Gb As'), parts: parts('deep slab hum'), need: { ...need, ...hush('hum') }, takes: [[]], then: 'results' },
    results: { chords: list('Db Bbm Gb As Db Bbm Ebm As'), groove: 'rest', parts: parts('deep slab hum'), need: { ...need, ...hush('hum'), oldhat: 0, oldkick: 0, rim: 0, kick: 0 }, takes: [[gut(DREGS)], [cornet(DREGS, { vel: 0.5 })]], then: 'results' },
  };

  return {
    ...band(words, 'kick clap snare rim oldkick oldsnare oldhat oldopen cup rattle edge dust belly wax cornet brass gut hum'),
    BPM: 92, LAZY: 0.28, SHIFT: -1, HOME: 'Bbm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {},
    NUDGE: kit({ oldkick: '9......6..8..6..', kick: '5......3..5..3..', oldsnare: '....9..3.4..9..5' }),
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades'], 'Summit bowl': ['sunrise', 'fall', 'open', 'boulders'], 'The gully': ['couloir', 'creek', 'open', 'fall'], 'Boulder field': ['boulders', 'fall', 'sunrise'],
      Couloir: ['couloir', 'fall', 'open', 'boulders'], 'The throat': ['couloir', 'boulders'], Glades: ['glades', 'sunrise', 'open', 'fall'], 'The creek': ['creek', 'glades', 'open'], Deadfall: ['boulders', 'couloir', 'glades'],
      'Big timber': ['glades', 'fall', 'creek', 'sunrise'], 'Dark timber': ['creek', 'couloir', 'glades', 'couloir'], 'Left and right': ['glades', 'boulders', 'fall'], Zigzag: ['boulders', 'couloir', 'fall'],
      'The roots': ['glades', 'creek', 'sunrise'], 'Root canal': ['creek', 'couloir', 'boulders'], Windfall: ['fall', 'glades', 'boulders'], 'Close timber': ['glades', 'couloir', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['fall', 'couloir'], 'The squeeze': ['couloir', 'boulders', 'glades'], Matchsticks: ['boulders', 'fall', 'couloir'],
      'Terrain park': ['fall', 'boulders', 'sunrise', 'couloir'], 'Jib yard': ['boulders', 'fall', 'couloir'], 'The pipe': ['creek', 'sunrise', 'open'], 'Kicker line': ['sunrise', 'boulders', 'fall'],
      'The deck': ['fall', 'sunrise'], Superpipe: ['creek', 'boulders', 'couloir', 'fall'], 'The bowl': ['sunrise', 'open', 'creek'], 'Rail garden': ['glades', 'fall', 'open'], 'Jump line': ['boulders', 'sunrise', 'fall', 'creek'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'boulders', 'glades', 'open', 'couloir', 'creek'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, ghost: NEVER, ride: NEVER, hat: NEVER, open: NEVER, kick: 0.05, snare: 0.05, rim: 0.05, clap: 0.72, oldkick: 0.05, oldsnare: 0.05, oldhat: 0.1, oldopen: 0.45, cup: 0.4, rattle: 0.5, edge: 0.38, more: 0.62 },
    PUMP: 0.5, ECHO: 3, WOW: [0.0009, 0.5], DUST: 1, LATE: { oldsnare: 0.014, rim: 0.012, oldhat: 0.005, cup: 0.006 }, GAIN: 0.5,
  };
};
