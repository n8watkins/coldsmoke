// Low Rumble: a bass so low the snow moves off the branches, a clap on every third beat and hats that will not sit still. C sharp minor,
// 142, felt at 71.

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum }) => {
  // `to` is where the bass slides to on this chord. It is kept apart from the fifth, which the pause screen holds as a drone.
  const slid = (c, to) => ({ ...c, to: note(to) });
  const CHORDS = {
    Cm: slid(chord('C#1', 'G#3 C#4 E4 G#4 B4'), 'E1'),    // C#m7
    Ch: slid(chord('C#1', 'E4 G#4 C#5 D#5 E5'), 'G#1'),   // C#m add9, held high
    A:  slid(chord('A1',  'G#3 C#4 E4 G#4 C#5'), 'G#1'),  // Amaj7: the slide falls a semitone, the darkest step there is
    Fm: slid(chord('F#1', 'A3 C#4 E4 F#4 A4'), 'G#1'),    // F#m7
    Gs: slid(chord('G#1', 'F#3 C4 D#4 F#4 C5'), 'C#2'),   // G#7, the one that pulls home
    D:  slid(chord('D2',  'F#3 A3 C#4 F#4 A4'), 'C#2'),   // Dmaj7, a step above home: the wall leaning over
    E:  slid(chord('E1',  'G#3 B3 E4 F#4 B4'), 'C#2'),    // E add9: daylight
    B:  slid(chord('B1',  'F#3 B3 D#4 F#4 B4'), 'F#1'),
  };

  // The hook: three knocks and a long way down.
  const TOLL = tune(`
    G#5:3 r:3 G#5:2 E5:6 r:2 | r:4 C#5:2 D#5:2 E5:8  | A5:3 r:3 A5:2 E5:6 r:2   | D#5:10 C5:4 r:2  |
    G#5:3 r:3 G#5:2 C#6:6 r:2 | r:4 B5:2 G#5:2 E5:8  | A5:4 G#5:4 F#5:8         | G#5:6 F#5:4 D#5:6 `);
  // The same three knocks, answered from further off.
  const ECHOES = tune(`
    r:16 | C#6:3 r:3 C#6:2 G#5:8 | r:16 | E5:3 r:3 E5:2 D#5:8 |
    r:16 | B5:3 r:3 B5:2 G#5:8   | r:8 C#6:4 A5:4 | C6:12 r:4 `);
  // A thin high line that never quite lands, for the open places.
  const WIRE = tune(`
    C#6:12 B5:4 | G#5:14 r:2 | A5:12 G#5:4 | D#5:14 r:2 | E5:8 G#5:8 | C#6:14 r:2 | A5:8 F#5:8 | G#5:14 r:2 `);
  // For the chute: the same small figure over and over while the floor moves under it. Over C sharp minor and D.
  const PICKS = tune(`
    C#5:2 r:1 G#4:2 r:1 E5:2 C#5:2 r:2 G#4:2 r:2 | C#5:2 r:1 G#4:2 r:1 E5:2 D#5:2 r:2 C#5:2 r:2 |
    C#5:2 r:1 A4:2 r:1 F#5:2 C#5:2 r:2 A4:2 r:2  | D5:2 r:1 A4:2 r:1 F#5:2 E5:2 r:2 D5:2 r:2    |
    C#5:2 r:1 G#4:2 r:1 E5:2 C#5:2 r:2 G#4:2 r:2 | E5:2 r:1 C#5:2 r:1 G#5:2 E5:2 r:2 C#5:2 r:2  |
    D5:2 r:1 A4:2 r:1 F#5:2 A5:2 r:2 F#5:2 r:2   | C5:2 r:1 G#4:2 r:1 D#5:2 F#5:2 r:2 D#5:2 r:2 `);
  // Trees: a knock on one trunk, then on another.
  const TRUNKS = tune(`
    E5:2 r:2 C#5:2 r:4 G#5:4 r:2 | r:16 | C#5:2 r:2 A4:2 r:4 E5:4 r:2 | r:8 F#5:2 E5:2 D#5:4 |
    E5:2 r:2 C#5:2 r:4 B5:4 r:2  | r:16 | A5:2 r:2 F#5:2 r:4 C#5:4 r:2 | r:8 C5:2 D#5:2 G#5:4 `);
  const LADDER = tune('C#5:4 E5:4 G#5:8 | D#5:4 F#5:4 B5:8 | E5:4 G#5:4 C#6:8 | G#5:4 C6:4 D#6:8');

  // Half time: the clap falls once a bar, on the eighth sixteenth. The quick things are samples of their own (roll, trip, buzz), since the
  // grid only goes down to sixteenths.
  const GROOVES = {
    step: kit({
      kick:  '9.....6...8..... | 9.........7..6..', snare: '........9....... | ........9.......', clap: '........8....... | ........8.......',
      hat:   '7.4.6.4.7.4.6... | 7.4.6...7.4.....', roll: '..............6. | ......7.........', trip: '................ | ............7...',
      open:  '................ | ................', wood: '...5............ | ..........4.....',
    }),
    heavy: kit({
      kick:  '9..7......8...6. | 9......7..9..7..', snare: '........9....... | ........9......5', clap: '........9....... | ........9.......',
      hat:   '7.4.7.4.7.4..... | 7.4...4.7.4.....', roll: '......5......... | ................', trip: '............7... | ..6.............', buzz: '................ | ............8...',
      open:  '................ | ................',
    }),
    skitter: kit({
      kick:  '9..........6.... | 9.....7.......6.', rim: '...5......5..... | ...........5...4', clap: '........8....... | ........8.......', snare: '................ | ................',
      hat:   '7...7.4.7.4.7... | 7.4.7...7...7.4.', roll: '..6...........6. | ......6.....6...', trip: '................ | ..............6.', wood: '......5.....4... | ..4.......5.....',
    }),
    swing: kit({
      kick:  '9.....8.....7... | 9.....8..7......', snare: '........9....... | ........9.......', clap: '........8....... | ........8.....7.',
      hat:   '7.....7.....7... | 7.....7.....7...', trip: '..6.......6..... | ..6.......6.....', roll: '..............6. | ................', open: '................ | ..............7.',
    }),
    half: kit({
      kick:  '9............... | 9.........6.....', rim: '........7....... | ........7.......', hat: '5...4...5...4... | 5...4...5...4.4.', roll: '................ | ..............5.', wood: '............4... | ......4.........',
    }),
    rest: kit({ kick: '8............... | 7.........5.....', clap: '........5....... | ........5.......', hat: '4...3...4...3... | 4...3...4...3...' }),
  };
  // A fill only takes over the drums it names, for one bar: the hats mostly run away.
  const FILLS = [
    kit({ kick: '9.....6...8.....', hat: '7.4.6.4.........', roll: '........6.7.....', buzz: '............8.9.' }),
    kit({ kick: '9...............', snare: '........9.....68', hat: '7.4.7.4.7.......', trip: '..........6.7...' }),
    kit({ kick: '9.........8.8...', hat: '7.4.7.4.........', trip: '........5.6.7.8.' }),
    kit({ kick: '9......7........', snare: '........9..5.7.9', hat: '7.4.7.4.........', buzz: '............7...' }),
  ];

  // The bass: a chord part, so every chord has its own samples and can slide its own way.
  const bass = (on, ...bars) => ({ on, chord: true, vel: 1, release: 0.03, need: 0.05, bars: strum(bars.join(' | ')) });
  const PARTS = {
    // Under the drop: long notes on the kicks, with a slide at the end of the phrase.
    // Not called like any drum: the two share their names in NEED, and the hat roll would decide when the bass comes in.
    under:  bass('long808', '9-----9---9-----', '9---------7--9--', '9-----9---9-----', '9-------9-------'),
    glide:  bass('up808',   '................', '................', '................', '9---------------'),
    stomp:  bass('long808', '9--9------9---9-', '9------9--9--9--', '9--9------9---9-', '9------9--......'),
    plunge: bass('dive808', '................', '................', '................', '..........9-----'),
    creep:  bass('long808', '9----------9----', '9-----9-------9-', '9----------9----', '9-----9---......'),
    creepUp: bass('up808',  '................', '................', '................', '..........9-----'),
    sway:   bass('up808',   '9-----8-----9---', '9-----8--9------'),
    slam:   bass('dive808', '9---------......', '9---------......'),
    after:  bass('long808', '..........8--8--', '..........8--9--'),
    deep:   { ...bass('long808', '9---------------', '8---------------'), vel: 0.8, release: 0.3 },
    // Cold horns a long way down the valley.
    stab:   { on: 'horns', chord: true, vel: 0.9, need: 0.15, release: 0.08, bars: strum('9--............. | ................ | 8--......7--.... | ................') },
    jab:    { on: 'horns', chord: true, vel: 0.8, need: 0.15, release: 0.06, bars: strum('..........7-.... | 8-...........7-.') },
    drone:  { on: 'murk', chord: true, vel: 0.9, need: 0, release: 0.5, attack: 0.15, bars: strum('8--------------- ') },
  };

  const need = { ...NODRUMS, clap: NEVER, roll: NEVER, trip: NEVER, buzz: NEVER, wood: NEVER };
  const toll = (score, o) => ({ score, on: 'toll', vel: 0.85, ...o }), wire = (score, o) => ({ score, on: 'wail', vel: 0.7, ...o }), felt = (score, o) => ({ score, on: 'felt', vel: 0.85, ...o });
  const SECTIONS = {
    title: { chords: list('Cm Cm A Gs Cm Cm Fm Gs'), parts: list('drone deep'), need: { ...need, deep: 0 }, takes: [[toll(TOLL, { vel: 0.7 })], [wire(WIRE), toll(ECHOES, { vel: 0.5 })]], then: 'title' },
    intro: { chords: list('Cm Cm A Gs'), groove: 'skitter', parts: list('drone deep'), need: { ...need, hat: 0, roll: 0, wood: 0 }, takes: [[toll(TOLL, { to: 64 })]], lanes: { drum: [800, 1600, 4000, 9000, 16000], riff: [500, 900, 1600, 3000, 6000] }, then: 'build' },
    dropin: { chords: list('A E'), groove: 'skitter', parts: list('drone deep'), need: { ...need, hat: 0, roll: 0 }, takes: [[toll(TOLL, { from: 64, at: -64 })]], lanes: { drum: [1000, 3500, 14000], riff: [700, 2000, 5000] }, then: 'build' },
    build: { chords: list('Fm Gs'), groove: 'half', parts: list('drone'), need: { hat: 0, kick: NEVER, roll: 0, trip: 0, snare: NEVER, clap: NEVER, rim: 0, wood: 0 }, takes: [[toll(ECHOES, { from: 16, to: 48, at: -16 })]], lanes: { drum: [2500, 7000, 18000], riff: [1200, 3000, 8000] }, gap: true, riser: 2, then: null },

    fall: { chords: list('Cm Cm A Gs Cm Cm Fm Gs'), groove: 'step', parts: list('under glide stab'), drop: true, takes: [[toll(TOLL)], [toll(TOLL), wire(WIRE, { vel: 0.35, need: 'more' })], [toll(ECHOES)], [toll(TOLL, { to: 64 }), felt(TOLL, { from: 64, down: 12 })]] },
    crush: { chords: list('Cm Cm D D Cm Cm D Gs'), groove: 'heavy', parts: list('stomp plunge jab'), drop: true, dark: true, takes: [[felt(PICKS)], [felt(PICKS, { to: 64 }), toll(PICKS, { from: 64 })], []] },
    sunrise: { chords: list('E B A Cm E B Fm Gs'), groove: 'step', parts: list('under stab'), drop: true, takes: [[wire(WIRE)], [wire(WIRE), felt(TRUNKS, { need: 'more' })], [toll(ECHOES)]] },
    chute: { chords: list('Cm Cm D D Cm Cm D Gs'), groove: 'heavy', parts: list('creep creepUp jab'), drop: true, dark: true, takes: [[toll(PICKS, { vel: 0.7 })], [felt(PICKS), wire(WIRE, { vel: 0.35, from: 64 })], [felt(PICKS, { from: 64 })]] },
    trees: { chords: list('Cm Cm A Fm Cm Cm Fm Gs'), groove: 'skitter', parts: list('creep glide stab'), drop: true, takes: [[felt(TRUNKS)], [toll(TRUNKS)], [toll(TRUNKS, { to: 64 }), felt(TRUNKS, { from: 64 })], []] },
    swing: { chords: list('Cm A Fm Gs Cm A D Gs'), groove: 'swing', parts: list('sway jab'), drop: true, takes: [[toll(TOLL)], [felt(TOLL, { down: 12 }), toll(ECHOES, { vel: 0.6 })], []] },
    open: { chords: list('A E A E Fm Fm Fm Gs'), groove: 'half', parts: list('drone deep'), need: { deep: 0 }, takes: [[wire(WIRE)], [toll(ECHOES)], []] },
    climb: { chords: list('A B Cm Gs'), groove: 'skitter', parts: list('drone after'), riser: 2, takes: [[felt(LADDER), toll(LADDER, { vel: 0.5, need: 'more' })]] },
    glory: { chords: list('Cm Cm A Gs Cm Cm Fm Gs'), groove: 'heavy', parts: list('slam after stab'), drop: true, need: { more: 0, roll: 0, trip: 0, buzz: 0 }, takes: [[toll(TOLL), wire(WIRE, { vel: 0.5 }), felt(TOLL, { down: 12, vel: 0.5 })]] },
    snowed: { chords: list('Cm D'), parts: list('drone'), need, takes: [[]], lanes: { riff: [500, 700, 900] }, then: 'snowed' },
    dig: { chords: list('Fm Gs'), groove: 'half', parts: list('drone deep'), need: { kick: 0, hat: 0, rim: 0, snare: NEVER, clap: NEVER, roll: NEVER, trip: NEVER, deep: 0 }, takes: [[]], lanes: { drum: [600, 2500, 14000], riff: [600, 1800, 7000] }, gap: true, then: null },
    summit: { chords: list('E'), parts: list('drone deep'), need: { ...need, deep: 0 }, takes: [[]], then: 'results' },
    results: { chords: list('Cm Cm A Gs Cm Cm Fm Gs'), groove: 'rest', parts: list('drone deep'), need: { ...need, hat: 0, kick: 0, clap: 0, deep: 0 }, takes: [[toll(ECHOES)], [wire(WIRE)], [toll(TOLL, { vel: 0.7 })]], then: 'results' },
  };

  return {
    BPM: 142, SHIFT: 2, HOME: 'Cm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['clap', 'roll', 'trip', 'buzz', 'wood'], RIPE: [4, 12], TURN: 4,
    // The common small fill puts a snare on two and four, which would undo the half time.
    NUDGE: kit({ kick: '9.........8..7..', snare: '........9.....6.' }),
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'trees'], 'Summit bowl': ['fall', 'sunrise', 'open'], 'The gully': ['swing', 'fall', 'swing', 'open'], 'Boulder field': ['crush', 'trees', 'chute'],
      Couloir: ['chute', 'open', 'chute', 'crush'], 'The throat': ['crush', 'chute'], Glades: ['trees', 'fall', 'trees', 'open'], 'The creek': ['trees', 'open', 'sunrise'], Deadfall: ['trees', 'crush'],
      'Big timber': ['trees', 'open', 'fall', 'sunrise'], 'Dark timber': ['chute', 'trees', 'open', 'trees'], 'Left and right': ['swing', 'trees', 'swing', 'open'], Zigzag: ['crush', 'swing', 'chute', 'fall'],
      'The roots': ['swing', 'open', 'trees'], 'Root canal': ['swing', 'chute', 'swing'], Windfall: ['trees', 'swing', 'trees'], 'Close timber': ['crush', 'trees', 'chute'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['crush', 'fall', 'chute'], 'The squeeze': ['chute', 'crush', 'chute'], Matchsticks: ['chute', 'crush', 'fall'],
      'Terrain park': ['sunrise', 'fall', 'swing', 'open'], 'Jib yard': ['swing', 'crush', 'fall'], 'The pipe': ['swing', 'open', 'sunrise'], 'Kicker line': ['fall', 'crush', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['swing', 'crush', 'swing', 'fall'], 'The bowl': ['open', 'trees', 'sunrise'], 'Rail garden': ['sunrise', 'swing', 'open'], 'Jump line': ['fall', 'crush', 'swing', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'crush', 'sunrise', 'open', 'trees', 'chute'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, hat: 0.06, kick: 0.1, snare: 0.16, clap: 0.16, roll: 0.3, trip: 0.45, buzz: 0.55, wood: 0.35, open: 0.4, more: 0.62 },
    BARE: true, PUMP: 0.55, ECHO: 3, GAIN: 1.4,
    HOW: { wail: { hold: 0.96, release: 0.12, attack: 0.05 }, felt: { hold: 1.3, release: 0.1 } },
    FADER: { impact: -10, crash: -18 },
    DESK: {
      kick: [-9.5, 'drums', 0, 0], snare: [-7, 'drums', -15, 0], clap: [-8, 'drums', -13, 0], rim: [-13, 'drums', -14, -14], ghost: [-20, 'drums', 0, 0], hat: [-10.5, 'drums', 0, 0], open: [-17, 'drums', -20, 0], ride: [-18, 'drums', 0, 0],
      roll: [-11.5, 'drums', 0, 0], trip: [-11.5, 'drums', -22, 0], buzz: [-12.5, 'drums', -20, 0], wood: [-17, 'drums', -12, -10],
      long808: [-15.5, 'bass', 0, 0], up808: [-15.5, 'bass', 0, 0], dive808: [-15.5, 'bass', 0, 0],
      horns: [-13, 'riff', -10, -14], murk: [-14.5, 'riff', -10, 0], toll: [-9.5, 'tape', -9, -9], wail: [-15, 'tape', -9, -10], felt: [-10.5, 'tape', -11, -13],
    },
    RECIPES: {
      // Root, held. Slid up to the chord's other note. Dropped onto the root from an octave and more above.
      long808: eight((c, f) => [[0, f * 2.6], [0.035, f], [3.4, f]]),
      up808: eight((c, f) => { const to = hz(c.to); return [[0, f * 2.6], [0.035, f], [0.6, f], [0.82, to], [3.4, to]]; }),
      dive808: eight((c, f) => [[0, f * 4], [0.05, f * 2.4], [0.34, f], [3.4, f]]),
      horns: { strum: true, len: 1.4, ch: 2, make(p, c) {
        for (const side of [-0.6, 0.6]) {
          const out = p.lp([[0, 350], [0.05, 1700], [0.3, 800], [1.3, 450]], 1, p.hp(150, 0.5, p.pan(side)));
          c.pad.slice(0, 3).forEach((m, i) => { for (const d of [-9, 8]) p.osc('sawtooth', hz(m), [[0, 0], [0.025, 0.16], [0.4, 0.11], [1.38, 0]], out, d + side * 4 + i); });
        }
      } },
      // The air under an overhang: the chord, dull and slow to move.
      murk: { strum: true, len: 3.6, ch: 2, make(p, c) {
        for (const side of [-0.75, 0.75]) {
          const out = p.lp([[0, 420], [1.6, 800], [3.5, 450]], 0.7, p.hp(170, 0.5, p.pan(side)));
          c.pad.slice(0, 4).forEach((m, i) => p.osc(i % 2 ? 'sawtooth' : 'triangle', hz(m), [[0, 0], [0.4, 0.2], [3.1, 0.18], [3.58, 0]], out, side * 8 + i * 2));
        }
      } },
      // A small bell that was left out all winter: one of its partials is where no bell maker would put it.
      toll: { ...pitched([58, 65, 72, 79, 86], 1.9, (p, f) => {
        for (const side of [-0.45, 0.45]) {
          const out = p.lp([[0, 5000], [0.5, 2000], [1.8, 900]], 0.6, p.pan(side)), k = 1 + side * 0.004;
          p.fm(f * k, 3.53, [[0, 1.1], [0.25, 0.3], [1.8, 0.05]], [[0, 0], [0.003, 0.6], [0.4, 0.26], [1.88, 0]], out);
          p.osc('triangle', f * k / 2, [[0, 0], [0.01, 0.18], [1.2, 0]], out);
        }
      }), ch: 2 },
      // A whistle of wind through a fence, sliding up into its note.
      wail: pitched([63, 70, 77, 84, 89], 2.2, (p, f) => {
        const out = p.lp(3800, 0.5), a = [[0, 0], [0.09, 0.8], [0.5, 0.65], [2, 0.55], [2.18, 0]], shake = [[0, 0.0001], [0.3, 0.0001], [0.8, f * 0.009], [2.2, f * 0.009]];
        for (const [type, k, v] of [['sine', 1, 1], ['triangle', 1.004, 0.4], ['sine', 2, 0.08]]) {
          const o = p.osc(type, [[0, f * k * 0.94], [0.12, f * k]], a.map(([t, x]) => [t, x * v]), out);
          p.osc('sine', 5.2, shake.map(([t, x]) => [t, x * k]), o.frequency);
        }
        p.noise([[0, 0], [0.1, 0.3], [2.1, 0.12], [2.18, 0]], p.bp(f, 9, out), 'pink');
      }),
      // A piano with a blanket over it.
      felt: pitched([60, 67, 74, 81, 86], 1.4, (p, f) => {
        const out = p.lp([[0, 2600], [0.08, 1400], [1.3, 600]], 0.7, p.hp(130, 0.5));
        for (const [k, v, d] of [[1, 1, 1.35], [2.003, 0.35, 0.7], [3.01, 0.12, 0.35]]) p.osc('triangle', f * k, [[0, 0], [0.004, v], [d, 0]], out);
        p.noise([[0, 0], [0.002, 0.3], [0.025, 0]], p.bp(700, 1, out));
      }),
      // Short and clicky on top, so it is heard apart from the bass it shares its moment with.
      kick: shot(0.26, (p) => {
        const bus = p.drive(2);
        p.osc('sine', [[0, 420], [0.012, 160], [0.05, 70], [0.22, 45]], [[0, 0], [0.001, 1], [0.08, 0.6], [0.24, 0]], bus); p.noise([[0, 0], [0.0006, 0.6], [0.008, 0]], p.bp(2800, 0.7, bus));
      }),
      snare: { variants: 2, ...shot(0.4, (p) => {
        const bus = p.hp(150, 0.6, p.drive(2));
        p.osc('triangle', [[0, 330], [0.02, 205], [0.12, 180]], [[0, 0], [0.001, 0.9], [0.1, 0]], bus);
        p.noise([[0, 0], [0.001, 1.7], [0.04, 0.6], [0.24, 0]], p.hp(1100, 0.5, p.lp(9000, 0.4, bus)), 'pink');
        p.noise([[0, 0], [0.005, 0.25], [0.38, 0]], p.bp(1700, 0.5, p.room(0.5, bus)));
      }, 2) },
      clap: { variants: 2, ...shot(0.34, (p) => {
        const out = p.bp(1350, 0.8, p.hp(500, 0.5));
        for (const t of [0, 0.01, 0.021]) { p.at = t; p.noise([[0, 0], [0.001, 1.2], [0.011, 0]], out); }
        p.at = 0.031; p.noise([[0, 0], [0.001, 1.1], [0.05, 0.35], [0.28, 0]], out); p.at = 0;
      }, 2) },
      hat: { variants: 3, ...shot(0.05, (p) => { tip(p, p.hp(7600, 0.8, p.lp(13500, 0.4)), 0, 0.8); }, 2) },
      // Two thirty-seconds; three triplets across an eighth; six across an eighth, getting louder.
      roll: { variants: 2, ...shot(0.11, (p) => { const out = p.hp(7600, 0.8, p.lp(13500, 0.4)); for (let i = 0; i < 2; i++) tip(p, out, i * 0.0528, 0.8 - i * 0.2); }, 2) },
      trip: { variants: 2, ...shot(0.2, (p) => { const out = p.hp(7600, 0.8, p.lp(13500, 0.4)); for (let i = 0; i < 3; i++) tip(p, out, i * 0.0704, 0.8 - i * 0.12); }, 2) },
      buzz: { variants: 2, ...shot(0.22, (p) => { const out = p.hp(7600, 0.8, p.lp(13500, 0.4)); for (let i = 0; i < 6; i++) tip(p, out, i * 0.0352, 0.4 + i * 0.1); }, 2) },
      open: shot(0.3, (p) => { const out = p.hp(6800, 0.6, p.lp(12000, 0.4)); p.metal(470, [[0, 0], [0.001, 0.5], [0.28, 0]], out); p.noise([[0, 0], [0.001, 0.6], [0.28, 0]], out); }),
      rim: shot(0.12, (p) => { p.osc('triangle', [[0, 1900], [0.02, 1750]], [[0, 0], [0.001, 0.7], [0.03, 0]]); p.noise([[0, 0], [0.001, 0.6], [0.018, 0]], p.bp(3200, 1.4)); }),
      wood: { variants: 2, ...shot(0.16, (p) => { const f = p.r.range(690, 760); p.osc('sine', [[0, f * 1.2], [0.012, f]], [[0, 0], [0.001, 0.8], [0.12, 0]]); p.osc('sine', f * 2.7, [[0, 0], [0.001, 0.2], [0.04, 0]]); }) },
    },
  };

  // The long bass: a sine pushed into the red, so that a phone, which has no bottom at all, still hears its overtones.
  function eight(shape) {
    return { strum: true, len: 3.4, ch: 1, make(p, c) {
      const f = hz(c.bass), line = shape(c, f), out = p.lp(1100, 0.5, p.hp(28, 0.7, p.drive(2.4)));
      p.osc('sine', line, [[0, 0], [0.004, 1], [0.5, 0.82], [2, 0.55], [3.38, 0]], out);
      p.osc('sine', line.map(([t, x]) => [t, x * 2]), [[0, 0], [0.004, 0.22], [0.6, 0.1], [3.38, 0]], out);
    } };
  }
  // One tick of a hat, a little to each side.
  function tip(p, out, at, v) {
    p.at = at;
    p.metal(p.r.range(420, 500), [[0, 0], [0.001, 0.5 * v], [0.024, 0]], out);
    for (const side of [-0.6, 0.6]) p.noise([[0, 0], [0.001, 0.8 * v], [0.03, 0]], p.pan(side, out));
    p.at = 0;
  }
};
