// Machine Room: the hall under the lift, running while everybody sleeps. F minor, 132, a kick on every beat.
// Dry and mechanical on purpose: one short line that squelches, a filter that takes its time, and hardly any chords.

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum }) => {
  const CHORDS = {
    Fm: chord('F1',  'F3 G#3 C4 D#4 G4'),   // Fm9, where it lives
    Gb: chord('F#1', 'F3 F#3 A#3 C#4 F4'),  // Gbmaj7: the half step up that makes it sound like trouble
    Db: chord('C#2', 'F3 G#3 C4 C#4 G#4'),  // Dbmaj7
    Cm: chord('C2',  'D#3 G3 A#3 C4 G4'),   // Cm7
  };

  // One bar of the line each, a sixteenth a word. A "!" is an accent, which the brighter of the two voices plays.
  const CELLS = {
    a: 'F3! . F3 F4 . F3 C4! . F3 . F3 D#4 . C4 F3 .',
    b: 'F3! . F3 F4 . F3 C4 . F3 G#3 F3 . D#4! . C4 .',
    c: 'F3 F3! . F4 F3 . F3 C4 . C#4! . C4 F3 . G#3 .',
    d: 'F3! F4 . F3 F3 D#4 . F3 C4! . F3 F4 . D#4 C4 .',
    e: 'F3! . . F3 . . F4 . F3 . . . C4 . . .',
    f: 'F3 G3 G#3 . F3 G#3 C4 . G#3 C4 D#4 . C4 D#4 F4! .',
    g: 'F3 . F3 . F4! . F3 . F3 . C4 . D#4! C#4 C4 .',
    h: 'C4! . C4 F4 . G#4 F4 . D#4 . C4 . A#3 . G#3 .',
    i: 'F4 . C4 . F4 . G#4! . F4 . C4 . D#4! . C4 .',
    j: 'F3! . D#3 F3 . . F3! F3 . G#3 . F3 C4! . A#3 G#3',
    k: '. . F4! . . F3 . . C4! . . F3 . . D#4! .',
    z: '. . . . . . . . . . . . . . . .',
  };
  const written = {};
  // Bars named one after the other, as the two tunes that play them: the plain notes and the accented ones.
  const riff = (bars, on = 'acid', o = {}) => {
    const [soft, loud] = written[bars] ||= [false, true].map((accent) => tune([...bars.replace(/ /g, '')]
      .flatMap((k) => CELLS[k].split(' ')).map((w) => (w !== '.' && w.endsWith('!') === accent ? `${w.replace('!', '')}:1` : 'r:1')).join(' ')));
    const vel = o.vel ?? 0.8, sway = o.sway ?? 0.3; // a little from side to side, or the whole works sits in one spot
    return [{ score: soft, on, ...o, sway, vel: vel * 0.82 }, { score: loud, on: on === 'acidlo' ? 'acid' : 'acidhi', ...o, sway, vel }];
  };

  // The filter over the line, a value for each bar line: from here to there, and there to the next, in even steps of the ear.
  const slide = (bars, ...stops) => Array.from({ length: bars + 1 }, (_, i) => {
    const x = i / bars * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(x));
    return Math.round(stops[k] * (stops[k + 1] / stops[k]) ** (x - k));
  });

  const rest = '................';
  const both = (a, b = a) => `${a} | ${b}`;
  const KICK = '9...9...9...9...', OFF = '..8...8...8...8.', BACK = '....7.......7...';
  const groove = (o) => kit({ kick: both(KICK), ...o });
  const GROOVES = {
    four:   groove({ open: both(OFF), hat: both('.3.3.3.3.3.3.3.3', '.3.3.3.3.3.3.344'), clap: both(rest, BACK), cog: both('................', '.......5........') }),
    drive:  groove({ open: both(OFF), hat: both('53.453.453.453.4'), clap: both(BACK), ride: both('..6...6...6...6.'), shaker: both('3.4.3.4.3.4.3.4.') }),
    roll:   groove({ open: both(OFF), hat: both('5353535353535353', '5353535364647586'), clap: both(BACK) }),
    tunnel: groove({ open: both(OFF), rim: both('.......6........', '.......6.....5..'), cog: both('...5.....5......', '...5.....5...4..'), clap: both(rest, '............6...') }),
    swing:  groove({ open: both(OFF), clap: both(BACK), cog: both('..5..5..5.......', '.........5..5..5'), hat: both('.4...4...4...4..') }),
    strobe: groove({ open: both(OFF), clap: both(BACK), rim: both('...5......5..5..', '...5..5...5.....'), shaker: both('5.355.355.355.35'), hat: both('...3...3...3...3') }),
    thin:   groove({ open: both(rest, OFF), hat: both('..5...5...5...5.'), cog: both('.........5......', '.....4...5......') }),
    air:    kit({ hat: both('..4...4...4...4.'), shaker: both('3.3.3.3.3.3.3.3.') }),
    rest:   kit({ kick: both('7.......7.......'), rim: both('....5.......5...'), hat: both('..4...4...4...4.') }),
  };
  const FILLS = [
    kit({ kick: '9...9...9...9...', snare: '............5.79', open: '..8...8...8.....', clap: '....7...........' }),
    kit({ kick: '9...9...9.......', snare: '........3.4.5678', clap: '....7...........', open: '..8...8.........' }),
    kit({ kick: '9...9...9...9.99', open: '..8...8...8.....', clap: '....7.......7...', rim: '.............66.' }),
    kit({ kick: '9...9...9...9...', cog: '........5.55.666', clap: '....7...........', open: '..8...8.........' }),
  ];

  // The bottom answers the kick from between the beats.
  const low = (...bars) => bars.map((s) => s.split(' ').map((w) => { const [d, len] = w.split(':'); return { d, len: +len }; }));
  const BASS = {
    off:  low('r:2 R:2 r:2 R:2 r:2 R:2 r:2 R:2', 'r:2 R:2 r:2 R:2 r:2 R:2 r:2 n:2'),
    roll: low('r:1 R:1 R:1 R:1 r:1 R:1 R:1 R:1 r:1 R:1 R:1 R:1 r:1 R:1 R:1 R:1', 'r:1 R:1 R:1 R:1 r:1 R:1 R:1 R:1 r:1 R:1 R:1 R:1 r:1 R:1 R:1 n:1'),
    deep: low('r:2 R:2 r:2 R:2 r:2 R:1 r:1 R:2 r:2', 'r:2 R:2 r:2 R:2 r:3 R:1 r:1 R:1 r:2'),
    hold: low('R:16', 'R:16'),
  };

  const PARTS = {
    // Stabs that are mostly echo, never on a beat.
    ping:  { on: 'smear', chord: true, vel: 0.85, need: 0.3, release: 0.05, bars: strum('...8............ | ................ | ...8......6..... | ................') },
    skip:  { on: 'smear', chord: true, vel: 0.85, need: 0.25, release: 0.05, bars: strum('......8......... | ..........7..... | ......8..6...... | ..............7.') },
    hum:   { on: 'hum', chord: true, vel: 0.85, attack: 0.25, release: 0.3, bars: strum('7--------------- ') },
  };

  const need = { ...NODRUMS, clap: NEVER, cog: NEVER, shaker: NEVER };
  const SECTIONS = {
    title: {
      chords: list('Fm Fm Fm Fm Fm Fm Fm Fm Db Db Db Db Fm Fm Cm Cm'), parts: list('hum ping'), loud: 1.8, need: { ...need, ping: 0 }, lanes: { riff: slide(16, 350, 2600, 600, 4200, 350) },
      takes: [riff('zzzzeeee eeaaeeab', 'acidlo'), riff('eeeekkee aabaeeee', 'acidlo')], then: 'title',
    },
    intro: {
      chords: list('Fm Fm Fm Fm Fm Fm Gb Gb'), groove: 'four', parts: list('hum'), need: { ...need, kick: 0, hat: 0, open: 0.5 },
      lanes: { drum: slide(8, 200, 900, 16000), riff: slide(8, 300, 3000) }, takes: [riff('eeeeaaab', 'acidlo')], then: 'build',
    },
    dropin: {
      chords: list('Fm Fm Gb Gb'), groove: 'four', parts: list('hum'), need: { ...need, kick: 0, hat: 0, open: 0 },
      lanes: { drum: slide(4, 500, 16000), riff: slide(4, 500, 4000) }, takes: [riff('eaab', 'acidlo')], then: 'build',
    },
    build: {
      chords: list('Fm Fm Fm Fm Fm Fm Gb Gb'), groove: 'roll', bass: 'off', low: 0.55, parts: list('hum'), need: { kick: 0, hat: 0, open: 0, clap: 0.1, snare: NEVER },
      lanes: { drum: slide(8, 2500, 18000), riff: slide(8, 600, 12000) }, takes: [riff('aacaccff')], riser: 4, gap: true, then: null,
    },

    // The floor itself.
    fall: {
      chords: list('Fm Fm Fm Fm Fm Fm Gb Gb Fm Fm Fm Fm Db Db Cm Cm'), groove: 'four', bass: 'off', parts: list('ping'), drop: true,
      lanes: { riff: slide(16, 1200, 2200, 9000, 2400, 800) },
      takes: [riff('aaabaaac aaabaadc'), riff('bgbgbgbc ddaddadf'), riff('jjajjjag aabaccdc')],
    },
    drive: {
      chords: list('Fm Fm Db Db Fm Fm Cm Cm Fm Fm Db Db Gb Gb Cm Cm'), groove: 'drive', bass: 'off', parts: list('skip'), drop: true,
      lanes: { riff: slide(16, 2500, 11000, 3000, 14000, 2500) },
      takes: [riff('ddgdddgf hhahhhaf'), riff('iiaiiibh ddcdddcf'), riff('cjcjcjcf gdgdgdhf')],
    },
    tunnel: {
      chords: list('Fm Fm Fm Fm Gb Gb Fm Fm Fm Fm Fm Fm Gb Gb Gb Gb'), groove: 'tunnel', bass: 'roll', dark: true, drop: true,
      lanes: { riff: slide(16, 700, 450, 3500, 600, 1800) },
      takes: [riff('cccbcccj cccbccjf'), riff('jjjzjjjc jjbzjjcf'), riff('akakakac bkbkbkdf')],
    },
    pendulum: {
      chords: list('Fm Fm Db Db Fm Fm Gb Gb Fm Fm Db Db Cm Cm Cm Cm'), groove: 'swing', bass: 'off', parts: list('ping'), drop: true,
      lanes: { riff: slide(16, 900, 6000, 1200, 8000, 1500, 7000, 900) },
      takes: [riff('gbgbgbgf hghghghf', 'acid', { sway: 0.6 }), riff('ikikikif gdgdgdhc', 'acid', { sway: 0.6 })],
    },
    strobe: {
      chords: list('Fm Fm Gb Gb Fm Fm Gb Gb Db Db Cm Cm Fm Fm Gb Gb'), groove: 'strobe', bass: 'deep', dark: true, drop: true,
      lanes: { riff: slide(16, 4000, 1000, 9000, 1500, 6000) },
      takes: [riff('kkdkkkdj kkgkkkgf'), riff('jdjdjdjf kakakakc'), riff('dkbkdkgf akjkakhf')],
    },
    // Room to breathe: the kick goes on, and most of the rest stands back.
    hypno: {
      chords: list('Fm Fm Fm Fm Db Db Db Db Fm Fm Fm Fm Cm Cm Gb Gb'), groove: 'thin', bass: 'deep', parts: list('skip hum'), drop: true,
      lanes: { riff: slide(16, 500, 3200, 800, 5000, 600) },
      takes: [riff('eeeaeeek eeeaeeeg', 'acidlo'), riff('iiiziiie iiikiiih', 'acidlo'), riff('eaeaekek zeaezegf')],
    },
    // The long way down and back: the kick leaves, the filter shuts, and opens again into the next section.
    breakdown: {
      chords: list('Db Db Db Db Cm Cm Gb Gb Db Db Db Db Gb Gb Gb Gb'), groove: 'air', bass: 'hold', low: 0.35, loud: 1.4, parts: list('hum ping'),
      need: { hat: 0, shaker: 0.4, kick: NEVER, snare: NEVER, clap: NEVER, ping: 0 },
      lanes: { riff: slide(16, 5000, 350, 600, 2500, 13000), pad: slide(16, 900, 500, 3000) },
      takes: [riff('iiiieeee aaaaccff'), riff('eeeezzee kkaaddff')], riser: 8, gap: true, then: 'slam',
    },
    slam: {
      chords: list('Fm Fm Fm Fm Gb Gb Fm Fm Fm Fm Fm Fm Db Db Cm Cm'), groove: 'drive', bass: 'roll', parts: list('ping'), drop: true,
      lanes: { riff: slide(16, 9000, 3000, 14000, 2500, 7000) },
      takes: [riff('aadaaadf ggdgggdh'), riff('bdbdbdbf cacacagf')],
    },
    climb: {
      chords: list('Db Db Db Db Gb Gb Gb Gb'), groove: 'roll', bass: 'off', parts: list('hum'), riser: 8,
      lanes: { riff: slide(8, 700, 15000) }, takes: [riff('eeaaccff'), riff('iiiihhff')],
    },
    glory: {
      chords: list('Fm Fm Db Db Fm Fm Cm Cm Fm Fm Db Db Gb Gb Cm Cm'), groove: 'drive', bass: 'roll', parts: list('skip'), drop: true, need: { clap: 0, ride: 0.3, shaker: 0.3, skip: 0 },
      lanes: { riff: slide(16, 6000, 15000, 5000, 16000, 7000) }, takes: [riff('hhdhhhdf iigiiigf'), riff('ddhdddif ggiggghf')],
    },

    snowed: { chords: list('Fm Fm Gb Gb'), parts: list('hum'), need, lanes: { pad: slide(4, 400, 800, 400), riff: slide(4, 300, 600, 300) }, takes: [riff('ezez', 'acidlo', { vel: 0.5 })], then: 'snowed' },
    dig: {
      chords: list('Fm Fm Gb Gb'), groove: 'four', bass: 'off', parts: list('hum'), need: { kick: 0, hat: 0, open: 0, snare: NEVER, clap: NEVER, cog: NEVER },
      lanes: { drum: slide(4, 300, 14000), riff: slide(4, 300, 6000) }, takes: [riff('eeaf', 'acidlo')], riser: 2, gap: true, then: null,
    },
    summit: { chords: list('Db Db'), bass: 'hold', parts: list('hum ping'), need: { ...need, ping: 0 }, takes: [[]], then: 'results' },
    results: {
      chords: list('Fm Fm Fm Fm Db Db Db Db Fm Fm Fm Fm Cm Cm Gb Gb'), groove: 'rest', bass: 'hold', low: 0.45, loud: 1.35, parts: list('hum ping'), need: { ...need, kick: 0, rim: 0, hat: 0, ping: 0 },
      lanes: { riff: slide(16, 500, 2200, 500, 1600, 500) }, takes: [riff('eeezeeek eeezeeei', 'acidlo'), riff('zzeezzek zzeezzee', 'acidlo')], then: 'results',
    },
  };

  // The line's one voice: a saw through a filter that rings and snaps shut on every note. How far it opens first is all that differs.
  const squelch = (from, to, q, drive) => pitched([48, 53, 58, 63, 68, 73], 0.5, (p, f) => {
    const out = p.hp(140, 0.5, p.drive(drive, p.lp([[0, from], [0.012, from * 0.8], [0.11, to], [0.48, to * 0.8]], q)));
    p.osc('sawtooth', f, [[0, 0], [0.002, 0.5], [0.09, 0.32], [0.48, 0]], out);
    p.osc('square', f, [[0, 0], [0.002, 0.14], [0.09, 0.08], [0.4, 0]], out, -5);
  });

  return {
    BPM: 132, SHIFT: -6, HOME: 'Fm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS, COMPS: {}, LANES: ['clap', 'cog', 'shaker'], RIPE: [4, 8], TURN: 4,
    PLAYLIST: {
      'Bunny slope': ['fall', 'drive', 'hypno'], 'Summit bowl': ['fall', 'drive', 'breakdown', 'hypno'], 'The gully': ['pendulum', 'fall', 'pendulum', 'breakdown'], 'Boulder field': ['strobe', 'fall', 'strobe', 'hypno'],
      Couloir: ['tunnel', 'hypno', 'tunnel', 'strobe'], 'The throat': ['strobe', 'tunnel'], Glades: ['hypno', 'fall', 'breakdown', 'drive'], 'The creek': ['hypno', 'breakdown', 'fall'], Deadfall: ['hypno', 'strobe', 'fall'],
      'Big timber': ['hypno', 'fall', 'breakdown', 'drive'], 'Dark timber': ['tunnel', 'hypno', 'breakdown', 'tunnel'], 'Left and right': ['pendulum', 'strobe', 'pendulum', 'hypno'], Zigzag: ['strobe', 'tunnel', 'strobe', 'fall'],
      'The roots': ['pendulum', 'hypno', 'pendulum'], 'Root canal': ['tunnel', 'pendulum', 'tunnel'], Windfall: ['hypno', 'fall', 'strobe'], 'Close timber': ['strobe', 'hypno', 'tunnel'], 'Breathing space': ['breakdown', 'hypno', 'slam'],
      'The split': ['strobe', 'fall', 'strobe'], 'The squeeze': ['tunnel', 'strobe', 'tunnel'], Matchsticks: ['tunnel', 'strobe', 'fall'],
      'Terrain park': ['drive', 'fall', 'pendulum', 'breakdown'], 'Jib yard': ['pendulum', 'strobe', 'drive'], 'The pipe': ['pendulum', 'breakdown', 'drive'], 'The deck': ['drive', 'fall'],
      Superpipe: ['pendulum', 'tunnel', 'pendulum', 'fall'], 'The bowl': ['breakdown', 'fall', 'drive'], 'Rail garden': ['drive', 'strobe', 'hypno'], 'Jump line': ['fall', 'drive', 'pendulum', 'slam'],
      'The monster': ['climb', 'glory'], 'Kicker line': ['drive', 'strobe', 'slam'], 'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['breakdown', 'hypno'],
      other: ['fall', 'drive', 'hypno', 'tunnel', 'breakdown', 'pendulum', 'strobe'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, ghost: NEVER, kick: 0.05, open: 0.2, hat: 0.35, snare: 0.14, clap: 0.3, cog: 0.4, rim: 0.3, shaker: 0.6, ride: 0.72 },
    PUMP: 0.8, ECHO: 3, BARE: true,
    HOW: { acidlo: { hold: 0.8, release: 0.014 }, acid: { hold: 0.85, release: 0.014 }, acidhi: { hold: 0.9, release: 0.02 } },
    FADER: { sub: -13.5, impact: -12, crash: -21, pad: -11 },
    DESK: {
      kick: [-12.5, 'drums', 0, 0], snare: [-10, 'drums', -20, 0], clap: [-9, 'drums', -20, 0], rim: [-12, 'drums', -22, -14], hat: [-10, 'drums', 0, 0], open: [-9, 'drums', 0, 0], ride: [-15, 'drums', 0, 0],
      cog: [-12, 'drums', -20, -9], shaker: [-14, 'drums', 0, 0],
      acidlo: [-6, 'riff', 0, -12, 130], acid: [-6, 'riff', -22, -10, 130], acidhi: [-6, 'riff', -20, -7, 130], smear: [-12, 'riff', -16, -5, 260], hum: [-20, 'pad', -12, 0, 170],
    },
    RECIPES: {
      acidlo: squelch(900, 180, 9, 1.6), acid: squelch(2400, 240, 14, 2), acidhi: squelch(5200, 420, 17, 2.6),
      smear: { strum: true, len: 0.5, ch: 2, make(p, c) {
        for (const side of [-0.6, 0.6]) {
          const out = p.lp([[0, 3200], [0.09, 700], [0.45, 400]], 5, p.hp(220, 0.5, p.pan(side)));
          c.pad.slice(1).forEach((m, i) => p.osc('sawtooth', hz(m), [[0, 0], [0.003, 0.2], [0.07, 0.08], [0.46, 0]], out, side * 7 + i));
        }
      } },
      // The hum of a shed full of machines, on whatever chord the night is in.
      hum: { strum: true, len: 2.6, ch: 2, make(p, c) {
        for (const side of [-0.8, 0.8]) {
          const out = p.lp(720, 3, p.hp(90, 0.5, p.pan(side)));
          [c.bass + 24, c.five + 24, c.pad[1], c.pad[3]].forEach((m, i) => p.osc(i % 2 ? 'square' : 'sawtooth', hz(m), [[0, 0], [0.05, 0.12], [2.55, 0.12], [2.6, 0]], out, side * 5 + i * 2));
        }
      } },
      // Hard and even: a click, a fast fall in pitch, and a tail that is gone before the next one.
      kick: shot(0.4, (p) => {
        const bus = p.drive(2.6);
        p.osc('sine', [[0, 340], [0.008, 180], [0.035, 82], [0.12, 52], [0.38, 45]], [[0, 0], [0.001, 1], [0.1, 0.8], [0.24, 0.35], [0.39, 0]], bus);
        p.noise([[0, 0], [0.0004, 0.7], [0.006, 0]], p.bp(4200, 0.8, bus));
      }),
      snare: shot(0.2, (p) => {
        p.osc('triangle', [[0, 330], [0.015, 215], [0.12, 195]], [[0, 0], [0.001, 0.8], [0.09, 0]]);
        p.noise([[0, 0], [0.001, 1], [0.04, 0.3], [0.17, 0]], p.hp(1600, 0.5, p.lp(8500, 0.4)));
      }),
      clap: { variants: 2, ...shot(0.18, (p) => {
        const out = p.bp(1700, 0.9, p.hp(700, 0.5));
        for (const t of [0, 0.01, 0.02]) { p.at = t; p.noise([[0, 0], [0.001, 1], [0.009, 0]], out); }
        p.at = 0.028; p.noise([[0, 0], [0.001, 0.9], [0.03, 0.25], [0.14, 0]], out); p.at = 0;
      }) },
      rim: shot(0.07, (p) => { p.osc('square', [[0, 1150], [0.02, 1100]], [[0, 0], [0.001, 0.6], [0.025, 0]], p.bp(1150, 2)); p.noise([[0, 0], [0.0005, 0.6], [0.008, 0]], p.bp(3200, 1.5)); }),
      hat: { variants: 3, ...shot(0.04, (p) => {
        const out = p.hp(8200, 0.8, p.lp(14000, 0.4)), len = 0.01 + p.r() * 0.006;
        for (const side of [-0.6, 0.6]) p.noise([[0, 0], [0.001, 1], [len, 0.2], [0.035, 0]], p.pan(side, out));
      }, 2) },
      open: shot(0.18, (p) => {
        const out = p.hp(7000, 0.7, p.lp(13500, 0.4));
        p.metal(470, [[0, 0], [0.002, 0.6], [0.1, 0.25], [0.16, 0]], out);
        for (const side of [-0.7, 0.7]) p.noise([[0, 0], [0.003, 0.9], [0.11, 0.45], [0.17, 0]], p.pan(side, out));
      }, 2),
      ride: shot(0.3, (p) => { const out = p.hp(5200, 0.6, p.lp(11500, 0.4)); p.metal(610, [[0, 0], [0.001, 0.8], [0.04, 0.3], [0.29, 0]], out); p.osc('sine', 3900, [[0, 0], [0.001, 0.04], [0.18, 0]]); }),
      // Something on the line that strikes the same spot every time.
      cog: { variants: 2, ...shot(0.12, (p) => {
        const f = p.r.range(0.98, 1.02);
        p.body([[830, 14, 2], [1370, 16, 1.6], [2910, 18, 1]], p.out, (b) => p.noise([[0, 0], [0.0005, 1], [0.006, 0]], b), f);
        p.osc('square', 830 * f, [[0, 0], [0.001, 0.12], [0.05, 0]], p.bp(1800, 2));
      }) },
      shaker: { variants: 2, ...shot(0.07, (p) => { for (const side of [-0.8, 0.8]) p.noise([[0, 0], [0.012, 0.6], [0.06, 0]], p.bp(6800, 1.4, p.pan(side))); }, 2) },
    },
  };
};
