// Cabin Strings: five people and no socket. Somebody's boot keeps the time, everybody else picks as fast as they dare. G major, 146.
import { string } from './strings.js';

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk, pick }) => {
  const CHORDS = {
    G:  chord('G1', 'G3 B3 D4 G4'),
    C:  chord('C2', 'G3 C4 E4 G4'),
    D:  chord('D2', 'A3 D4 F#4 A4'),
    D7: chord('D2', 'A3 C4 D4 F#4'),
    Em: chord('E1', 'G3 B3 E4 G4'),
    Am: chord('A1', 'A3 C4 E4 A4'),
    Bm: chord('B1', 'F#3 B3 D4 F#4'),
    B7: chord('B1', 'A3 B3 D#4 F#4'),
    F:  chord('F1', 'A3 C4 F4 A4'),     // the old-time flat seventh
  };

  // Every tune is eight bars or four, and belongs to the chords of the page that plays it.
  // The fiddle's own, over G G C G G Em D G.
  const KINDLING = tune(`
    D5:2 B4:2 D5:2 E5:2 G5:4 D5:4           | E5:2 D5:2 B4:2 A4:2 G4:4 B4:2 D5:2 | E5:4 G5:2 E5:2 C5:2 D5:2 E5:4      | D5:6 B4:2 G4:4 r:4                |
    D5:2 G5:2 B5:4 A5:2 G5:2 E5:2 D5:2      | E5:4 B4:2 E5:2 G5:4 F#5:2 E5:2     | F#5:2 A5:2 F#5:2 D5:2 E5:2 F#5:2 A4:4 | B4:2 A4:2 G4:8 r:4            `);
  // A reel that never stops for breath, over G D Em C G D C G.
  const SPLITWOOD = tune(`
    G4:2 B4:2 D5:2 B4:2 G5:2 D5:2 B4:2 D5:2  | A4:2 D5:2 F#5:2 D5:2 A5:2 F#5:2 D5:2 F#5:2 | G5:2 F#5:2 E5:2 B4:2 G4:2 B4:2 E5:2 G5:2 | E5:2 G5:2 C6:2 G5:2 E5:2 C5:2 D5:2 E5:2 |
    D5:2 B4:2 G4:2 B4:2 D5:2 G5:2 B5:2 G5:2  | A5:2 F#5:2 D5:2 E5:2 F#5:2 A5:2 B5:2 A5:2  | G5:2 E5:2 C5:2 E5:2 G5:2 A5:2 G5:2 E5:2  | D5:2 E5:2 D5:2 B4:2 G4:4 r:4            `);
  // For the narrow places, over Em Em D D C C B7 Em.
  const NIGHTFALL = tune(`
    B4:3 B4:1 E5:4 D5:2 B4:2 E5:4 | G5:4 F#5:2 E5:2 B4:6 r:2 | A4:3 A4:1 D5:4 C5:2 A4:2 D5:4 | F#5:4 E5:2 D5:2 A4:6 r:2 |
    G4:2 C5:2 E5:2 G5:2 E5:4 G5:4 | A5:2 G5:2 E5:2 D5:2 C5:6 r:2 | B4:2 D#5:2 F#5:4 A5:4 F#5:4 | G5:2 F#5:2 E5:8 r:4      `);
  // Down by the water, over G Bm C G Am Am D D.
  const MEANDER = tune(`
    B4:6 D5:2 G5:8 | F#5:6 E5:2 D5:8 | E5:6 G5:2 C6:4 B5:2 A5:2 | G5:6 D5:2 B4:8 | C5:6 E5:2 A5:8 | G5:4 E5:4 C5:8 | D5:6 E5:2 F#5:8 | A5:8 F#5:4 D5:4 `);
  // On the porch, before anybody is in a hurry, over G C G D Em C D G.
  const PORCH = tune(`
    D5:8 B4:4 D5:4 | E5:8 G5:8 | D5:6 B4:2 G4:8 | A4:8 D5:4 F#5:4 | G5:8 E5:4 B4:4 | C5:6 E5:2 G5:8 | F#5:4 E5:4 D5:4 A4:4 | G4:12 r:4 `);
  // The banjo calls the others out, over G G D D.
  const HOLLER = tune(`
    D4:2 G4:2 B4:2 D5:2 G5:4 D5:4 | B4:2 D5:2 G5:2 B5:2 D6:4 r:4 | A4:2 D5:2 F#5:2 A5:2 F#5:4 D5:4 | E5:2 F#5:2 A5:2 B5:2 C6:2 B5:2 A5:2 F#5:2 `);
  const LADDER = tune(`
    C5:2 E5:2 G5:4 E5:2 G5:2 C6:4 | D5:2 F#5:2 A5:4 F#5:2 A5:2 D6:4 | E5:2 G5:2 B5:4 G5:2 B5:2 E6:4 | F#5:2 A5:2 D6:4 A5:2 F#5:2 D5:4 `);
  // Long notes for a mandolin that will not let go, over C G Am D.
  const SMOKE = tune(`E5:16 | D5:16 | C5:8 E5:8 | F#5:8 A5:8`);
  // By the last of the fire, over G Em C D G C D G.
  const EMBERS = tune(`
    B4:8 D5:8 | G5:12 E5:4 | E5:8 C5:8 | D5:12 r:4 | D5:8 G5:8 | E5:6 D5:2 C5:8 | A4:8 F#5:8 | G5:12 r:4 `);

  const GROOVES = {
    // Boot on one and three, hands on two and four, thimbles all the way.
    step: kit({ kick: '9.......8....... | 9.......8.....5.', snare: '....8.......8... | ....8.......8...', hat: '6.3.7.3.6.3.7.3. | 6.3.7.3.6.3.7.34', spoons: '................ | ............6.67' }),
    steep: kit({ kick: '9...7...9...7... | 9...7...9...7.6.', snare: '....9.......9... | ....9.......9.7.', hat: '7343734373437343 | 7343734373437345', spoons: '......5.......5. | ......5.....6.66' }),
    weave: kit({ kick: '9.........8..... | 8.....7...8.....', snare: '....7.......8..5 | ....7..5....8...', hat: '5.2.6.2.5.2.6.2. | 5.2.6.2.5.2.6.2.', spoons: '..5.....5.....5. | ..5.....5..5....' }),
    half: kit({ kick: '8............... | 8.........5.....', snare: '........7....... | ........7.......', hat: '4...5...4...5... | 4...5...4...5...', spoons: '................ | ..............45' }),
    rest: kit({ kick: '7.......6....... | 7.......6.......', hat: '3...4...3...4... | 3...4...3...4...' }),
  };
  const FILLS = [
    kit({ kick: '9.......9.......', snare: '....8.....8.8.99', hat: '6.3.7.3.6.......', spoons: '............5555' }),
    kit({ kick: '9...9...9...9...', snare: '....8.......9.9.', hat: '6.3.7.3.........', spoons: '........45566789' }),
    kit({ kick: '9.........9.9...', snare: '....8..8..8.....', hat: '6.3.7.3.6.3.....', spoons: '..........6.6.88' }),
  ];

  const low = [note('E1'), note('G2')], thumb = [note('E2'), note('G3')];
  const PARTS = {
    // Banjo rolls: three fingers, always moving. The numbers climb the chord from the fourth string.
    roll:   { on: 'banjo', from: note('G3'), vel: 0.6, release: 0.03, sway: 0.15, bars: pick('2463246324632463 | 1364136413641364 | 2456245624562456 | 6426426424642463') },
    drive:  { on: 'banjo', from: note('G3'), vel: 0.65, release: 0.03, need: 0.3, bars: pick('3646364636463646 | 2545254525452545 | 3656365646564656 | 6346634663466346') },
    amble:  { on: 'banjo', from: note('G3'), vel: 0.55, release: 0.04, bars: pick('2.4.6.3.2.4.6.3. | 1.3.6.4.1.3.6.4.') },
    // Guitar: a thumbed bass note on the beat, the rest of the hand after it.
    thumb:  { on: 'flattop', low: thumb, vel: 0.8, release: 0.04, bars: walk('R-.....5-....... | R-.....5-.....n-') },
    brush:  { on: 'gtr', chord: true, vel: 0.8, release: 0.03, bars: strum('....7.......7.5. | ....7.....5.7.5.') },
    ring:   { on: 'gtr', chord: true, vel: 0.7, release: 0.2, tail: 0.2, bars: strum('7---------------') },
    chop:   { on: 'chop', chord: true, vel: 0.9, release: 0.02, need: 0.15, bars: strum('....9.......9... | ....9.......9.6.') },
    chug:   { on: 'chop', chord: true, vel: 0.85, release: 0.02, bars: strum('..8.5.8...8.5.8. | ..8.5.8...8.5.86') },
    two:    { on: 'upright', low, vel: 0.95, release: 0.05, loose: 0.006, bars: walk('R-----..5-----.. | R-----..5---..n-') },
    walkin: { on: 'upright', low, vel: 0.95, release: 0.04, loose: 0.006, bars: walk('R--.3--.5--.6-n- | R--.5--.3--.5-n- | R--.R--.5--.5-n- | 8--.6--.5--.3-n-') },
    deep:   { on: 'upright', low, vel: 0.8, release: 0.2, bars: walk('R--------------- | R-----------5-n-') },
    saw:    { on: 'fiddle', from: note('G3'), vel: 0.3, release: 0.15, attack: 0.08, pan: 0.5, bars: pick('2-------3-------') },
    spark:  { on: 'mando', from: note('G4'), vel: 0.35, need: 0.5, sway: 0.5, bars: pick('......4.....5.4. | ..5.......4.3...') },
  };
  const need = { ...NODRUMS, spoons: NEVER, drive: NEVER, chop: NEVER, spark: NEVER };
  const lead = (on, vel) => (score, o) => ({ score, on, vel, ...o });
  const fiddle = lead('fiddle', 0.8), banjo = lead('banjo', 0.85), mando = lead('mando', 0.9), trem = lead('trem', 0.75);

  const SECTIONS = {
    title: { chords: list('G C G D Em C D G'), parts: list('amble deep'), need, takes: [[fiddle(PORCH, { vel: 0.65 })], [trem(PORCH)], [mando(PORCH, { to: 64 }), fiddle(PORCH, { from: 64, vel: 0.65 })]], then: 'title' },
    intro: { chords: list('G G D D'), groove: 'step', parts: list('ring deep'), need: { ...need, snare: NEVER, hat: 0, kick: 0 }, takes: [[banjo(HOLLER)]], lanes: { drum: [900, 2500, 6000, 12000, 18000], riff: [1500, 3000, 6000, 10000, 16000] }, then: 'build' },
    dropin: { chords: list('D D7'), groove: 'step', parts: list('ring deep'), need: { ...need, hat: 0 }, takes: [[banjo(HOLLER, { from: 32, at: -32 })]], lanes: { drum: [2500, 7000, 18000], riff: [3000, 7000, 16000] }, then: 'build' },
    build: { chords: list('C D'), groove: 'steep', parts: list('chug two drive'), need: { kick: 0, hat: 0, snare: 0, spoons: 0, drive: 0 }, takes: [[]], lanes: { drum: [3000, 8000, 18000], riff: [2500, 6000, 16000] }, gap: true, then: null },
    // The big ones. Each time round somebody else takes the tune and the rest get behind.
    fall: { chords: list('G G C G G Em D G'), groove: 'step', parts: list('roll thumb brush two chop'), drop: true,
      takes: [[fiddle(KINDLING)], [mando(KINDLING), fiddle(KINDLING, { from: 96 })], [fiddle(KINDLING, { to: 64 }), mando(KINDLING, { from: 64 })], [fiddle(KINDLING), mando(KINDLING, { down: 12, need: 'more' })]] },
    sunrise: { chords: list('G D Em C G D C G'), groove: 'steep', parts: list('thumb brush walkin chop spark'), drop: true,
      takes: [[banjo(SPLITWOOD)], [fiddle(SPLITWOOD)], [mando(SPLITWOOD, { to: 64 }), banjo(SPLITWOOD, { from: 64 })], [banjo(SPLITWOOD, { to: 64 }), fiddle(SPLITWOOD, { from: 64 })]] },
    couloir: { chords: list('Em Em D D C C B7 Em'), groove: 'steep', parts: list('drive chug two'), drop: true, dark: true,
      takes: [[fiddle(NIGHTFALL)], [mando(NIGHTFALL), fiddle(NIGHTFALL, { from: 64, vel: 0.5 })], [fiddle(NIGHTFALL, { down: 12 }), mando(NIGHTFALL, { from: 64 })]] },
    glades: { chords: list('G G C G G Em D G'), groove: 'weave', parts: list('roll thumb chop walkin'), drop: true,
      takes: [[mando(KINDLING, { to: 64 })], [mando(KINDLING, { from: 64 })], [], [fiddle(KINDLING, { from: 64 })]] },
    creek: { chords: list('G Bm C G Am Am D D'), groove: 'weave', parts: list('amble thumb brush two'), drop: true,
      takes: [[fiddle(MEANDER)], [trem(MEANDER)], [mando(MEANDER, { to: 64 }), fiddle(MEANDER, { from: 64 })]] },
    // Only the pickers: the breakdown.
    barn: { chords: list('G G F C G G D G'), groove: 'step', parts: list('drive thumb chug walkin'), drop: true, takes: [[], [mando(SMOKE, { at: 64, vel: 0.6 })]], need: { drive: 0 } },
    open: { chords: list('C G Am D'), groove: 'half', parts: list('amble ring deep saw'), takes: [[trem(SMOKE)], [], [fiddle(SMOKE, { vel: 0.55 })]] },
    climb: { chords: list('C D Em D'), groove: 'steep', parts: list('drive chug walkin'), need: { drive: 0 }, takes: [[fiddle(LADDER)], [mando(LADDER), fiddle(LADDER, { down: 12 })]] },
    glory: { chords: list('G G C G G Em D G'), groove: 'steep', parts: list('drive thumb brush walkin chop'), drop: true, need: { more: 0, drive: 0, chop: 0 },
      takes: [[fiddle(KINDLING), mando(KINDLING, { down: 12, vel: 0.6 })], [fiddle(KINDLING), mando(KINDLING)]] },
    snowed: { chords: list('Em C Am D'), parts: list('ring deep'), need, takes: [[], [trem(SMOKE, { vel: 0.4, down: 12, to: 16 })]], then: 'snowed' },
    dig: { chords: list('C D'), groove: 'step', parts: list('chug two'), need: { kick: 0, hat: 0, snare: 0, spoons: NEVER, chop: 0 }, takes: [[]], lanes: { drum: [700, 2600, 14000], riff: [900, 2500, 12000] }, gap: true, then: null },
    summit: { chords: list('G'), parts: list('ring deep saw'), need, takes: [[]], then: 'results' },
    results: { chords: list('G Em C D G C D G'), groove: 'rest', parts: list('amble deep'), need: { ...need, hat: 0, kick: 0 }, takes: [[mando(EMBERS)], [fiddle(EMBERS, { vel: 0.6 })], [trem(EMBERS)]], then: 'results' },
  };

  // A box of thin wood: the air inside booms low, the top answers higher up.
  const box = (p, to = p.out, air = 220, top = 2600) => p.hp(90, 0.6, p.peak(air, 1.2, 5, p.peak(top, 0.9, 3, p.lp(7500, 0.4, to))));
  // Mandolin strings come in pairs that never quite agree.
  const course = (p, f, to, o) => { for (const [k, late] of [[1, 0], [1.004, 0.004]]) string(p, f * k, to, { ...o, when: (o.when || 0) + late, v: (o.v ?? 1) * 0.6 }); };

  return {
    BPM: 146, LAZY: 0.1, SHIFT: 5, HOME: 'G', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['spoons'], RIPE: [3, 8], TURN: 4,
    PLAYLIST: {
      'Bunny slope': ['fall', 'creek', 'sunrise'], 'Summit bowl': ['fall', 'sunrise', 'open', 'barn'], 'The gully': ['barn', 'sunrise', 'glades', 'open'], 'Boulder field': ['couloir', 'barn', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'barn'], 'The throat': ['couloir', 'barn'], Glades: ['glades', 'creek', 'fall', 'open'], 'The creek': ['creek', 'open', 'glades'], Deadfall: ['creek', 'couloir', 'glades'],
      'Big timber': ['glades', 'creek', 'fall', 'open', 'sunrise'], 'Dark timber': ['creek', 'glades', 'couloir'], 'Left and right': ['couloir', 'glades', 'barn'], Zigzag: ['couloir', 'barn', 'sunrise'],
      'The roots': ['creek', 'open', 'glades'], 'Root canal': ['creek', 'couloir', 'barn'], Windfall: ['creek', 'fall', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'creek', 'sunrise'],
      'The split': ['couloir', 'fall', 'barn'], 'The squeeze': ['couloir', 'barn', 'creek'], Matchsticks: ['couloir', 'sunrise', 'couloir'],
      'Terrain park': ['sunrise', 'barn', 'fall', 'open'], 'Jib yard': ['barn', 'sunrise', 'glades'], 'The pipe': ['sunrise', 'open', 'barn'], 'Kicker line': ['fall', 'barn', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['barn', 'fall', 'couloir', 'glades'], 'The bowl': ['open', 'sunrise', 'creek'], 'Rail garden': ['sunrise', 'glades', 'open'], 'Jump line': ['fall', 'barn', 'couloir', 'sunrise'],
      'The monster': ['climb', 'glory'], 'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'creek'],
      other: ['fall', 'sunrise', 'creek', 'barn', 'glades', 'open', 'couloir'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, ghost: NEVER, rim: NEVER, open: NEVER, ride: NEVER, kick: 0.08, hat: 0.15, snare: 0.3, spoons: 0.5, more: 0.6 },
    BARE: true, CALM: true, PUMP: 0, ECHO: 4, GAIN: 4, LATE: { snare: 0.004 },
    HOW: { fiddle: { hold: 0.94, release: 0.035, attack: 0.02 }, banjo: { hold: 1.5, release: 0.08 }, mando: { hold: 1.4, release: 0.06 }, trem: { hold: 0.95, release: 0.04 } },
    FADER: { impact: -18, crash: -13 },
    DESK: {
      kick: [-11, 'drums', -22, 0], snare: [-12, 'drums', -14, 0], hat: [-24, 'drums', 0, 0], spoons: [-18, 'drums', -16, 0], crash: [-14, 'drums', -14, 0],
      banjo: [-10, 'riff', -18, -24], gtr: [-12, 'riff', -18, 0], flattop: [-12, 'riff', -20, 0], chop: [-12, 'riff', -20, 0], upright: [-13, 'bass', 0, 0],
      fiddle: [-9.5, 'tape', -11, -20], mando: [-8, 'tape', -13, -18], trem: [-9.5, 'tape', -11, -18], bell: [-14, 'tape', -9, -7],
    },
    RECIPES: {
      // A skin head under steel strings: hard pick by the bridge, nasal, and gone quickly.
      banjo: pitched([55, 59, 62, 67, 71, 74, 79, 83], 1, (p, f) => {
        const out = p.hp(230, 0.6, p.peak(750, 1.4, 6, p.peak(2600, 1.4, 5, p.lp(5600, 0.5))));
        string(p, f, out, { len: 1, v: 0.9, ring: 1.1, dull: 0.12, pick: 0.95, at: 0.07, cut: 0.98 });
        p.noise([[0, 0], [0.0006, 0.3], [0.014, 0]], p.bp(1500, 1.2, out)); // the head, under the pick
      }),
      mando: pitched([55, 60, 65, 70, 75, 80, 85], 0.9, (p, f) => course(p, f, box(p, p.out, 420, 3200), { len: 0.9, ring: 1, dull: 0.3, pick: 0.8, at: 0.12, cut: 0.88 })),
      // One held note is a great many short ones, down and up.
      trem: pitched([55, 60, 65, 70, 75, 80], 2, (p, f) => {
        const out = box(p, p.out, 420, 3200), gap = 15 / 146 / 2;
        for (let i = 0; i * gap < 1.9; i++) course(p, f, out, { len: 0.14, when: i * gap, v: (i % 2 ? 0.6 : 0.8) * p.r.range(0.85, 1), ring: 0.6, dull: 0.35, pick: 0.65, at: 0.14, cut: 0.1 });
      }),
      // The off-beat of a bluegrass mandolin: struck and strangled.
      chop: { strum: true, len: 0.16, ch: 2, make(p, c) {
        const out = box(p, p.pan(0.35), 330, 2100);
        c.pad.forEach((m, i) => string(p, hz(m + 12), out, { len: 0.16, v: 0.55, when: i * 0.003, ring: 0.3, dull: 0.55, pick: 0.85, at: 0.1, cut: 0.075 }));
        p.noise([[0, 0], [0.001, 0.25], [0.035, 0]], p.bp(1900, 0.9, out));
      } },
      gtr: { strum: true, len: 1.6, ch: 2, make(p, c) {
        const out = box(p, p.pan(-0.4), 200, 2800);
        [c.pad[0] - 12, ...c.pad].forEach((m, i) => string(p, hz(m), out, { len: 1.6, v: 0.45, when: i * 0.008, ring: 1.8, dull: 0.4, pick: 0.7, at: 0.13, cut: 1.55 }));
      } },
      flattop: { ...pitched([40, 45, 50, 55], 1.1, (p, f) => { string(p, f, box(p, p.pan(-0.3), 180, 2200), { len: 1.1, ring: 1.2, dull: 0.5, pick: 0.6, at: 0.16, cut: 1.05 }); }), ch: 2 },
      // Gut strings slapped a little: the finger, then a deep thump that does not last.
      upright: pitched([28, 33, 38, 43], 1.2, (p, f) => {
        const out = p.hp(34, 0.6, p.peak(110, 0.9, 4, p.lp([[0, 2200], [0.08, 700], [1.1, 420]], 0.6)));
        string(p, f, out, { len: 1.2, v: 0.7, ring: 1.3, dull: 0.75, pick: 0.45, at: 0.22, cut: 1.15 });
        p.osc('sine', f, [[0, 0], [0.008, 0.6], [0.25, 0.3], [1.15, 0]], out);
        p.noise([[0, 0], [0.001, 0.25], [0.02, 0]], p.bp(1400, 1, out));
      }),
      // A bow catches the string from a shade below, and the hand starts to rock once the note has settled.
      fiddle: pitched([55, 60, 65, 70, 75, 80, 85], 2.2, (p, f) => {
        const out = p.hp(190, 0.6, p.peak(300, 1.4, 4, p.peak(1150, 1.2, 3, p.peak(2700, 1.4, 5, p.lp(Math.min(6500, 3000 + f * 3), 0.5)))));
        for (const cents of [-3, 4]) {
          const o = p.osc('sawtooth', [[0, f * 0.975], [0.06, f]], [[0, 0], [0.03, 0.3], [0.25, 0.24], [2.1, 0.22], [2.18, 0]], out, cents);
          p.osc('sine', 5.9, [[0, 0.0001], [0.18, 0.0001], [0.45, 17], [2.2, 17]], o.detune);
        }
        p.noise([[0, 0], [0.012, 0.22], [0.08, 0.05], [2.1, 0.04], [2.18, 0]], p.bp(Math.min(7000, f * 4), 1, out), 'pink'); // rosin
      }),
      // In the air the bells are the mandolin's highest frets.
      bell: pitched([74, 79, 86, 91, 96], 1.1, (p, f) => course(p, f, p.hp(500, 0.5), { len: 1.1, ring: 1.4, dull: 0.25, pick: 0.6, at: 0.2, cut: 1.05 })),
      // A boot on floorboards over a hollow floor.
      kick: shot(0.35, (p) => {
        const out = p.lp(3000, 0.4, p.drive(1.4));
        p.osc('sine', [[0, 150], [0.015, 90], [0.09, 68], [0.3, 60]], [[0, 0], [0.002, 1], [0.07, 0.5], [0.32, 0]], out);
        p.noise([[0, 0], [0.001, 0.7], [0.03, 0]], p.bp(240, 1.2, out)); p.noise([[0, 0], [0.0008, 0.3], [0.01, 0]], p.bp(1700, 0.8, out));
        p.noise([[0, 0], [0.003, 0.12], [0.18, 0]], p.lp(600, 0.6, p.room(0.2, out)));
      }),
      // Several people clapping, none of them exactly together.
      snare: { variants: 3, ...shot(0.3, (p) => {
        for (const side of [-0.6, -0.1, 0.25, 0.7]) {
          const out = p.hp(500, 0.6, p.pan(side)), at = p.r.range(0, 0.016);
          p.noise([[0, 0], [at + 0.001, 0], [at + 0.002, 0.8], [at + 0.012, 0.2], [at + 0.07, 0]], p.bp(p.r.range(1000, 1700), 1.3, out));
          p.noise([[0, 0], [at + 0.002, 0], [at + 0.004, 0.14], [0.26, 0]], p.bp(1300, 0.6, p.room(0.18, out)));
        }
      }, 2) },
      // A thimble dragged over a washboard.
      hat: { variants: 4, ...shot(0.09, (p) => {
        const out = p.hp(2500, 0.6, p.lp(9000, 0.4)), f = p.r.range(3200, 4200);
        for (let i = 0; i < 4; i++) { const at = i * 0.011; p.noise([[0, 0], [at + 0.0005, 0], [at + 0.001, 0.8 - i * 0.12], [at + 0.008, 0]], p.bp(f + i * 260, 3, out)); }
      }) },
      spoons: { variants: 3, ...shot(0.12, (p) => {
        const out = p.hp(700, 0.5, p.pan(-0.55)), f = p.r.range(2100, 2350);
        for (const at of [0, 0.019]) for (const [k, v] of [[1, 0.6], [1.47, 0.4], [2.6, 0.2]]) p.osc('sine', f * k, [[0, 0], [at + 0.0002, 0], [at + 0.001, v], [at + 0.017, 0]], out);
      }, 2) },
      // Everybody at once: a stamp and a tambourine, where another band would have a cymbal.
      crash: shot(0.7, (p) => {
        p.osc('sine', [[0, 140], [0.04, 74], [0.3, 58]], [[0, 0], [0.002, 0.8], [0.35, 0]]);
        for (const side of [-0.5, 0.5]) {
          const out = p.hp(5000, 0.5, p.lp(11000, 0.4, p.pan(side)));
          p.noise([[0, 0], [0.002, 0.6], [0.05, 0.15], [0.09, 0.4], [0.14, 0.1], [0.19, 0.3], [0.6, 0]], out);
          p.metal(p.r.range(520, 600), [[0, 0], [0.002, 0.25], [0.5, 0]], out);
        }
      }, 2),
    },
  };
};
