// Gondola Disco: the last cabin up has a mirror ball in it and nobody wants to get off. G dorian, 116.
import { string } from './strings.js';

export default ({ note, hz, chord, tune, kit, list, NEVER, NODRUMS, NEED, shot, pitched, strum, walk }) => {
  const CHORDS = {
    Gm: chord('G1',  'A#3 D4 F4 A4'),   // Gm9: home
    C9: chord('C2',  'A#3 D4 E4 G4'),   // the other half of the vamp
    F:  chord('F1',  'A3 C4 E4 G4'),    // Fmaj9
    Bb: chord('A#1', 'A3 D4 F4 A4'),    // Bbmaj7
    Am: chord('A1',  'G3 C4 E4 G4'),
    Dm: chord('D2',  'C4 E4 F4 A4'),
    Eb: chord('D#2', 'G3 A#3 D4 G4'),   // Ebmaj7, a lift from outside
    D7: chord('D2',  'F#3 C4 E4 A4'),   // the turn back home
  };

  // The main hook: short, high and late, with holes for the claps.
  const SWINGDOOR = tune(`
    r:2 D5:2 F5:1 G5:3 r:2 F5:2 D5:4 | E5:2 D5:2 r:2 C5:2 D5:2 E5:4 r:2 | r:2 D5:2 F5:1 G5:3 r:2 A5:2 A#5:2 A5:2 | G5:6 E5:2 r:8 |
    r:2 G5:2 A#5:1 D6:3 r:2 C6:2 A#5:4 | A5:2 G5:2 r:2 A5:2 C6:6 r:2 | A#5:3 A5:3 G5:2 F5:2 D5:2 F5:4 | F#5:3 A5:3 C6:2 A5:4 r:4 `);
  // The strings' chorus: long bows that climb.
  const CABLECAR = tune(`
    D5:6 F5:2 A5:8 | G5:6 A#5:2 D6:8 | C6:6 A5:2 E5:8 | F5:4 A5:4 D6:6 r:2 |
    D5:6 F5:2 A5:6 A#5:2 | C6:6 A#5:2 G5:4 E5:4 | A5:6 G5:2 F5:4 C5:4 | F#5:4 A5:4 C6:6 r:2 `);
  // Under the trees in the shade: a low clavinet that keeps repeating itself on purpose.
  const SHADOW = tune(`
    G4:2 r:1 G4:1 A#4:2 C5:2 r:2 D5:2 C5:2 A#4:2 | G4:2 r:1 G4:1 F4:2 G4:4 r:6 | G4:2 r:1 G4:1 A#4:2 D5:2 r:2 F5:2 D5:2 A#4:2 | D5:4 A#4:2 G4:4 r:6 |
    G4:2 r:1 G4:1 A#4:2 C5:2 r:2 D5:2 F5:2 G5:2 | F5:2 D5:2 C5:2 D5:4 r:6 | D#5:2 r:1 D#5:1 D5:2 A#4:2 r:2 G4:2 A#4:2 D5:2 | D5:2 r:2 C5:2 A4:2 F#4:4 r:4 `);
  // Bright and open, for the wide places.
  const SUNDECK = tune(`
    A5:3 G5:3 F5:2 r:2 C5:2 F5:4     | E5:3 G5:3 C6:2 r:4 A5:4       | D5:3 F5:3 A5:2 r:2 A#5:2 A5:4    | G5:3 E5:3 D5:2 E5:4 r:4       |
    C6:3 A5:3 F5:2 r:2 A5:2 C6:4     | E6:3 C6:3 A5:2 r:4 G5:4       | F5:3 A5:3 D6:2 r:2 C6:2 A5:4     | G5:4 A#5:4 D6:6 r:2           `);
  // Two cabins passing: the horns ask and the answer comes back lower.
  const PASSING = tune(`
    D5:2 D5:2 G5:4 r:8             | r:8 C5:2 E5:2 A4:4             | F5:2 F5:2 A#5:4 r:8              | r:8 E5:2 C5:2 A4:4            |
    D5:2 G5:2 A#5:4 r:8            | r:8 E5:2 G5:2 C5:4             | F5:2 A#5:2 D6:4 r:8              | r:4 F#5:2 A5:2 C6:6 r:2       `);
  // The menu and the board at the end: half the notes, on something round.
  const LASTRIDE = tune(`
    r:4 A#4:4 D5:6 F5:2 | E5:12 r:4 | r:4 D5:4 F5:6 A5:2 | G5:12 r:4 | r:4 F5:4 A5:6 F5:2 | E5:6 G5:2 E5:8 | D5:6 G5:2 A#5:8 | A5:6 F#5:2 D5:8 `);
  const PYLONS = tune('F5:4 A5:4 D6:8 | G5:4 A#5:4 E6:8 | A5:4 D6:4 F6:8 | A5:4 C6:4 F#6:8');

  const GROOVES = {
    // Four on the floor, the open hat on every "and".
    floor: kit({
      kick:  '9...9...9...9... | 9...9...9...9...', snare: '....8.......8... | ....8.......8...', clap: '....8.......8... | ....8.......8...', ghost: '................ | .......3........',
      hat:   '63.563.563.563.5 | 63.563.563.563.5', open:  '..8...8...8...8. | ..8...8...8...8.', shaker: '4243424342434243 | 4243424342434243', conga: '.......5..4..... | .......5..4...55',
    }),
    // Busier, for going down with intent: sixteenth hats and the drummer's left hand awake.
    fever: kit({
      kick:  '9...9...9...9... | 9...9...9...9..5', snare: '....9.......9... | ....9.......9...', clap: '....8.......8... | ....8.......8..6', ghost: '.......3.3.....3 | .......3.3......',
      hat:   '74.574.574.574.5 | 74.574.574.574.5', open:  '..8...8...8...8. | ..8...8...8...8.', shaker: '5354535453545354 | 5354535453545354', conga: '...4..5...4.55.. | ...4..5..4..5.55', cowbell: '6...5...6...5.5. | 6...5...6.5.5...',
    }),
    // Congas in front, the backbeat only on the claps.
    cabin: kit({
      kick:  '9...9...9...9... | 9...9...9...9...', clap: '....8.......8... | ....8.......8...', rim: '..........5..... | ..5.......5.....', ghost: '................ | ................',
      hat:   '7.5.7.5.7.5.7.54 | 7.5.7.5.7.54745.', open: '..............7. | ......7.......7.', shaker: '4353435343534353 | 4353435343534353', conga: '5..54.5.5..5.45. | 5..54.5.5.4555..', ride: '6...4...6...4... | 6...4...6...4...',
    }),
    half: kit({ kick: '9.......9....... | 9.......9.....6.', snare: '................ | ................', clap: '....7.......7... | ....7.......7...', hat: '5.3.5.3.5.3.5.3. | 5.3.5.3.5.3.5.35', shaker: '3.4.3.4.3.4.3.4. | 3.4.3.4.3.4.3.4.', ghost: '................ | ................' }),
    rest: kit({ kick: '7.......7....... | 7.......7.....4.', rim: '....6.......6... | ....6.......6...', hat: '4.3.4.3.4.3.4.3. | 4.3.4.3.4.3.4.3.', shaker: '3.3.3.3.3.3.3.3. | 3.3.3.3.3.3.3.3.' }),
  };
  const FILLS = [
    kit({ kick: '9...9...9...9...', snare: '....9.......9.79', clap: '....8.......8...', conga: '........5.5.5555', open: '..8...8.........' }),
    kit({ kick: '9...9...9.......', snare: '....9...........', clap: '....8...8.8.8888', open: '..8...8.........' }),
    kit({ kick: '9...9...9..9..9.', snare: '....9.....9..9.9', clap: '....8.......8...', cowbell: '........7.7.77..' }),
    kit({ kick: '9...9...........', snare: '....9...55667899', clap: '....8...........', hat: '74.574..........', open: '..8...8.........' }),
  ];

  // The bass is the singer here: octaves, pushes and little runs into the next chord. Four bars each, so it does not loop by the bar.
  const low = [note('E1'), note('G2')];
  const PARTS = {
    strut:  { on: 'thumb', low, vel: 0.95, bars: walk('R-.8..R..8.R.57. | R-.8..R..8.R.5n. | R-.8..R..8.R.57. | R..R8.7.5.R..3n.') },
    boogie: { on: 'thumb', low, vel: 0.92, bars: walk('R.8.R.8.R.8.R.8. | R.8.R.8.R.8.5.n. | R.8.R.8.R.8.R.8. | R.8.R.8.5.6.7.n.') },
    creep:  { on: 'thumb', low, vel: 0.92, bars: walk('R--R..7.8..R.... | R--R..7.8.75.n.. | R--R..7.8..R..8. | ..R.R.3.5.7.8.n.') },
    sprint: { on: 'thumb', low, vel: 0.9, bars: walk('R.R8.R5.R.R8.57. | R.R8.R5.R.875.n. | R.R8.R5.R.R8.57. | 8.75.R.5R.3.5.n.') },
    glide:  { on: 'thumb', low, vel: 0.85, release: 0.09, bars: walk('R-----..8.R-5--. | R-----..5---3.n-') },
    lull:   { on: 'thumb', low, vel: 0.7, release: 0.15, bars: walk('R---------..5--. ') },
    snap:   { on: 'pop', low: [note('E2'), note('G3')], vel: 0.7, need: 0.55, bars: walk('......8......... | ..............8. | ...8..........8. | ........8...8...') },
    // Right hand never stops; the left lets go.
    chick:  { on: 'chick', chord: true, vel: 0.9, release: 0.012, need: 0.1, sway: 0, pan: -0.45, bars: strum('..8.3.83..8.83.8 | ..8.3.83..8.8383 | ..8.3.83..8.83.8 | 8.38..83.38.8.83') },
    wink:   { on: 'chick', chord: true, vel: 0.85, release: 0.012, pan: 0.45, need: 0.5, bars: strum('....8.......8..5 | ....8..8....8... | ....8.......8..5 | ...8...8..8.8...') },
    easy:   { on: 'chick', chord: true, vel: 0.8, release: 0.02, pan: -0.3, bars: strum('..8...8...8...8. | ..8...8...8..85.') },
    throwit:{ on: 'chick', chord: true, vel: 0.85, release: 0.012, to: 'throw', bars: strum('..............8. | ................ | .......8........ | ................') },
    // String section: a push off the beat, then out of the way.
    stabs:  { on: 'section', chord: true, vel: 0.85, need: 0.3, release: 0.07, bars: strum('................ | ......8.8-...... | ................ | ..........8.8.9-') },
    jabs:   { on: 'section', chord: true, vel: 0.85, need: 0.2, release: 0.06, bars: strum('8-.....7-....... | ..........8-.7-. | 8-.....7-....... | ...8..8.....9--.') },
    velvet: { on: 'section', chord: true, vel: 0.55, release: 0.35, attack: 0.25, bars: strum('7--------------- ') },
  };
  const need = { ...NODRUMS, clap: NEVER, shaker: NEVER, conga: NEVER, cowbell: NEVER };
  const clav = (score, o) => ({ score, on: 'clav', vel: 0.8, ...o }), violins = (score, o) => ({ score, on: 'violins', vel: 0.75, ...o });
  const brass = (score, o) => ({ score, on: 'trumpets', vel: 0.75, ...o }), vibes = (score, o) => ({ score, on: 'vibes', vel: 0.8, ...o });
  const SECTIONS = {
    title: { chords: list('Gm C9 Dm C9 Bb Am Eb D7'), parts: list('lull velvet'), need, takes: [[vibes(LASTRIDE)], [vibes(LASTRIDE), violins(LASTRIDE, { vel: 0.25, from: 64 })]], then: 'title' },
    // The doors shut and you hear the party before you see it.
    intro: { chords: list('Gm C9 Gm C9'), groove: 'floor', parts: list('strut chick'), need: { ...need, hat: 0, kick: 0, chick: 0 }, takes: [[]], lanes: { drum: [300, 600, 1400, 4000, 16000], riff: [500, 900, 1600, 3200, 8000] }, then: 'build' },
    dropin: { chords: list('Eb D7'), groove: 'floor', parts: list('strut chick'), need: { ...need, hat: 0, kick: 0, chick: 0 }, takes: [[]], lanes: { drum: [700, 2500, 14000], riff: [700, 2000, 7000] }, then: 'build' },
    build: { chords: list('Bb C9 Dm D7'), groove: 'fever', parts: list('boogie chick velvet'), need: { hat: 0, kick: 0, clap: 0, shaker: 0, snare: NEVER, open: 0, chick: 0 }, takes: [[]], lanes: { drum: [1800, 4000, 8000, 13000, 18000], riff: [1200, 2000, 3500, 6000, 12000] }, gap: true, riser: 2, then: null },

    fall: { chords: list('Gm C9 Gm C9 Eb F Gm D7'), groove: 'floor', parts: list('strut chick stabs snap'), drop: true, takes: [[clav(SWINGDOOR)], [violins(SWINGDOOR), clav(SWINGDOOR, { from: 64, vel: 0.5, down: 12 })], [], [clav(SWINGDOOR, { from: 64 })]] },
    sunrise: { chords: list('Bb C9 Am Dm Bb C9 F D7'), groove: 'fever', parts: list('boogie chick wink jabs'), drop: true, takes: [[violins(CABLECAR)], [violins(CABLECAR), clav(CABLECAR, { down: 12, vel: 0.45, need: 'more' })], [brass(CABLECAR, { down: 12, to: 64 }), violins(CABLECAR, { from: 64 })]] },
    couloir: { chords: list('Gm Gm Eb Eb Gm Gm Eb D7'), groove: 'fever', parts: list('creep chick throwit'), drop: true, dark: true, takes: [[clav(SHADOW)], [clav(SHADOW), brass(SHADOW, { from: 64, vel: 0.5 })], []] },
    glades: { chords: list('F Am Bb C9 F Am Bb C9'), groove: 'cabin', parts: list('sprint easy wink'), drop: true, takes: [[vibes(SUNDECK)], [clav(SUNDECK, { down: 12 })], [vibes(SUNDECK, { to: 64 }), violins(SUNDECK, { from: 64 })]] },
    gully: { chords: list('Gm Am Bb Am Gm C9 Bb D7'), groove: 'floor', parts: list('sprint chick snap'), drop: true, takes: [[brass(PASSING)], [brass(PASSING), clav(PASSING, { down: 12, vel: 0.5 })]] },
    // Everybody sits out but the bass, the guitar and the hands.
    break: { chords: list('Gm C9 Gm C9 Gm C9 Eb D7'), groove: 'cabin', parts: list('creep chick throwit snap'), drop: true, takes: [[], [clav(SHADOW, { to: 64, vel: 0.6 })]], grow: 0.3 },
    open: { chords: list('Eb F Dm Gm'), groove: 'half', parts: list('glide easy velvet'), takes: [[], [vibes(LASTRIDE, { to: 64 })]] },

    climb: { chords: list('Bb C9 Dm D7'), groove: 'fever', parts: list('boogie chick jabs'), need: { chick: 0, open: 0.1 }, riser: 2, takes: [[brass(PYLONS, { down: 12 }), violins(PYLONS, { need: 'kick' })]] },
    glory: { chords: list('Gm C9 Gm C9 Eb F Gm D7'), groove: 'fever', parts: list('sprint chick wink jabs snap'), drop: true, need: { more: 0, clap: 0, conga: 0.2, cowbell: 0.3 }, takes: [[violins(SWINGDOOR), clav(SWINGDOOR, { down: 12, vel: 0.55 }), brass(SWINGDOOR, { from: 64, down: 12, vel: 0.5 })]] },

    snowed: { chords: list('Gm Eb'), parts: list('velvet'), need, takes: [[]], lanes: { riff: [900, 1400, 2000] }, then: 'snowed' },
    dig: { chords: list('Eb D7'), groove: 'floor', parts: list('boogie chick'), need: { kick: 0, hat: 0, clap: 0, snare: NEVER, chick: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [500, 1500, 8000] }, gap: true, then: null },
    summit: { chords: list('F'), parts: list('lull velvet'), need, takes: [[]], then: 'results' },
    results: { chords: list('Gm C9 Dm C9 Bb Am Eb D7'), groove: 'rest', parts: list('lull easy'), need: { ...need, hat: 0, kick: 0, rim: 0 }, takes: [[vibes(LASTRIDE)], []], then: 'results' },
  };

  return {
    BPM: 116, LAZY: 0.08, SHIFT: 3, HOME: 'Gm', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {}, LANES: ['clap', 'shaker', 'conga', 'cowbell'], RIPE: [2, 8], TURN: 4,
    PLAYLIST: {
      'Bunny slope': ['fall', 'sunrise', 'glades', 'break'], 'Summit bowl': ['sunrise', 'fall', 'open', 'break'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'break'],
      Couloir: ['couloir', 'open', 'break', 'gully'], 'The throat': ['couloir', 'break'], Glades: ['glades', 'sunrise', 'glades', 'open', 'fall'], 'The creek': ['glades', 'open', 'break'], Deadfall: ['break', 'glades', 'couloir'],
      'Big timber': ['glades', 'open', 'fall', 'sunrise'], 'Dark timber': ['couloir', 'break', 'open', 'glades'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'break', 'fall'],
      'The roots': ['gully', 'open', 'break'], 'Root canal': ['gully', 'break', 'couloir'], Windfall: ['glades', 'gully', 'fall'], 'Close timber': ['couloir', 'break', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'break'], 'The squeeze': ['couloir', 'gully', 'break'], Matchsticks: ['couloir', 'fall', 'break'],
      'Terrain park': ['sunrise', 'fall', 'gully', 'break'], 'Jib yard': ['break', 'gully', 'sunrise'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'break', 'sunrise', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['break', 'gully', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'],
      'The monster': ['climb', 'glory'], 'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'glades', 'break', 'gully', 'open', 'couloir'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, hat: 0.05, kick: 0.08, open: 0.2, clap: 0.12, snare: 0.3, ghost: 0.4, rim: 0.3, shaker: 0.45, conga: 0.5, ride: 0.72, cowbell: 0.8, more: 0.62 },
    PUMP: 0.55, ECHO: 3, GAIN: 0.9, BARE: true,
    HOW: { clav: { hold: 0.9, release: 0.035 }, violins: { hold: 0.95, release: 0.14, attack: 0.035 }, trumpets: { hold: 0.82, release: 0.05 }, vibes: { hold: 1.5, release: 0.2 } },
    FADER: { impact: -11, crash: -17 },
    DESK: {
      kick: [-9, 'drums', 0, 0], snare: [-11, 'drums', -16, 0], clap: [-9, 'drums', -13, 0], ghost: [-21, 'drums', -18, 0], rim: [-15, 'drums', -12, -18], hat: [-14, 'drums', 0, 0], open: [-13.5, 'drums', 0, 0], ride: [-18, 'drums', 0, 0],
      shaker: [-19, 'drums', 0, 0], conga: [-16, 'drums', -15, 0], cowbell: [-20, 'drums', -16, 0],
      thumb: [-12.5, 'riffBass', 0, 0], pop: [-17, 'riffBass', -20, 0], chick: [-9, 'riff', -18, 0], throw: [-10, 'riff', -12, -3], section: [-9, 'riff', -10, -18],
      clav: [-10, 'tape', -16, -10], violins: [-10, 'tape', -9, -14], trumpets: [-11, 'tape', -11, -12], vibes: [-11, 'tape', -9, -9],
    },
    RECIPES: {
      // Round underneath, with a filter that snaps shut so that every sixteenth can be counted.
      thumb: pitched([28, 33, 38, 43], 1.5, (p, f) => {
        const out = p.lp([[0, 300], [0.008, 1900], [0.09, 520], [1.4, 300]], 2, p.drive(1.6));
        p.osc('sawtooth', f, [[0, 0], [0.003, 0.4], [0.2, 0.25], [1.4, 0.18], [1.49, 0]], out, -3); p.osc('square', f, [[0, 0], [0.003, 0.22], [0.2, 0.12], [1.49, 0]], out, 4);
        p.osc('sine', f, [[0, 0], [0.004, 0.75], [0.4, 0.6], [1.4, 0.45], [1.49, 0]], p.drive(1.1)); p.osc('sine', f * 2, [[0, 0], [0.004, 0.2], [0.25, 0]]);
        p.noise([[0, 0], [0.0008, 0.18], [0.012, 0]], p.bp(1500, 0.8));
      }),
      // The same string pulled and let fly, an octave up.
      pop: pitched([40, 45, 50, 55], 0.4, (p, f) => {
        const out = p.hp(110, 0.6, p.peak(1400, 1, 6, p.lp([[0, 6000], [0.05, 2200], [0.38, 700]], 1.5, p.drive(1.8))));
        string(p, f, out, { len: 0.4, ring: 0.6, dull: 0.2, pick: 1, at: 0.09 }); p.osc('square', f, [[0, 0], [0.001, 0.25], [0.08, 0]], out);
      }),
      // Clean guitar close to the bridge, the chord strangled as soon as it has spoken.
      chick: { strum: true, len: 0.2, ch: 2, make(p, c) {
        const out = p.hp(420, 0.6, p.peak(2400, 0.9, 6, p.lp(7000, 0.5, p.drive(1.2))));
        const L = p.pan(-0.2, out), R = p.pan(0.2, out);
        c.pad.forEach((m, i) => { string(p, hz(m + 12), i % 2 ? R : L, { len: 0.2, v: 0.5, when: i * 0.0028, ring: 0.45, dull: 0.25, pick: 0.95, at: 0.1, cut: 0.11 }); });
        p.noise([[0, 0], [0.001, 0.16], [0.018, 0]], p.bp(3200, 0.9, out));
      } },
      // Eight violins in a cabin meant for six, biting on the way in.
      section: { strum: true, len: 1.8, ch: 2, make(p, c) {
        for (const side of [-0.75, 0.75]) {
          const out = p.lp([[0, 1500], [0.03, 6200], [0.25, 3800], [1.7, 2600]], 0.6, p.hp(330, 0.5, p.pan(side)));
          c.pad.forEach((m, i) => { for (const d of [-9, 8]) p.osc('sawtooth', hz(m + 12), [[0, 0], [0.018, 0.14], [0.22, 0.09], [1.7, 0.08], [1.79, 0]], out, d + side * 4 + i); });
        }
      } },
      violins: { ...pitched([62, 67, 72, 77, 82, 87, 91], 2.6, (p, f) => {
        for (const side of [-0.6, 0.6]) {
          const out = p.hp(350, 0.5, p.peak(2800, 0.8, 3, p.lp(Math.min(7000, f * 6), 0.6, p.pan(side)))), a = (v) => [[0, 0], [0.04, v], [0.5, v * 0.85], [2.5, v * 0.75], [2.58, 0]];
          const all = [p.osc('sawtooth', f, a(0.24), out, -9 + side * 5), p.osc('sawtooth', f, a(0.24), out, 8 + side * 5), p.osc('sawtooth', f * 2, a(0.07), out, side * 7)];
          for (const o of all) p.osc('sine', 5.6 + side * 0.5, [[0, 0.0001], [0.2, 0.0001], [0.55, 13], [2.6, 13]], o.detune);
        }
      }), ch: 2 },
      // A clavinet: a hard little string with a quack on the front.
      clav: pitched([55, 60, 65, 70, 75, 80, 85, 90], 1.1, (p, f) => {
        const out = p.hp(200, 0.6, p.lp([[0, 3000], [0.02, Math.min(7000, f * 9)], [0.14, Math.min(3200, f * 4)], [1.05, Math.min(2000, f * 2.5)]], 3, p.drive(1.4)));
        string(p, f, out, { len: 1.1, ring: 1.1, dull: 0.25, pick: 0.95, at: 0.12, v: 0.8 }); p.osc('square', f, [[0, 0], [0.002, 0.22], [0.18, 0.08], [1.08, 0]], out);
      }),
      trumpets: { ...pitched([52, 57, 62, 67, 72, 77, 82, 87], 1.6, (p, f) => {
        for (const side of [-0.5, 0, 0.5]) {
          const out = p.lp([[0, f * 1.5], [0.04, Math.min(6000, f * 7)], [0.2, Math.min(4000, f * 4.5)], [1.5, Math.min(2800, f * 3)]], 0.8, p.pan(side));
          p.osc('sawtooth', [[0, f * 0.96], [0.035, f]], [[0, 0], [0.018 + 0.01 * p.r(), 0.24], [0.2, 0.18], [1.5, 0.15], [1.59, 0]], out, side * 16);
        }
      }), ch: 2 },
      // Metal bars with the fans turning slowly.
      vibes: pitched([62, 67, 72, 77, 82, 87], 2.4, (p, f) => {
        const spin = p.amp(1); p.osc('sine', 5.2, 0.22, spin.gain);
        p.osc('sine', f, [[0, 0], [0.004, 0.8], [0.6, 0.35], [2.38, 0]], spin); p.osc('sine', f * 4, [[0, 0], [0.002, 0.18], [0.35, 0]], spin); p.osc('sine', f * 10, [[0, 0], [0.001, 0.05], [0.05, 0]]);
      }),
      kick: shot(0.34, (p) => {
        const bus = p.drive(1.6);
        p.osc('sine', [[0, 260], [0.012, 135], [0.06, 72], [0.27, 49]], [[0, 0], [0.001, 1], [0.11, 0.72], [0.31, 0]], bus); p.noise([[0, 0], [0.0006, 0.4], [0.01, 0]], p.bp(2600, 0.7, bus));
      }),
      // Dry and deep, with a cloth over it.
      snare: { variants: 2, ...shot(0.24, (p) => { const out = p.hp(150, 0.6, p.drive(1.5)); p.osc('triangle', [[0, 270], [0.015, 195], [0.14, 175]], [[0, 0], [0.001, 0.9], [0.11, 0]], out); p.noise([[0, 0], [0.001, 1.2], [0.04, 0.35], [0.2, 0]], p.hp(1300, 0.5, p.lp(7500, 0.4, out)), 'pink'); }) },
      clap: { variants: 3, ...shot(0.3, (p) => { const out = p.bp(1350, 0.8, p.hp(600, 0.5)), room = p.room(0.22, p.amp(0.5)); out.connect(room); for (const t of [0, 0.009, 0.019]) { p.at = t; p.noise([[0, 0], [0.001, 1], [0.011, 0]], out); } p.at = 0.027; p.noise([[0, 0], [0.001, 0.9], [0.04, 0.28], [0.2, 0]], out); p.at = 0; }, 2) },
      hat: { variants: 3, ...shot(0.06, (p) => { const out = p.hp(7600, 0.7, p.lp(13000, 0.4)); p.metal(p.r.range(480, 540), [[0, 0], [0.001, 0.5], [0.03, 0]], out); p.noise([[0, 0], [0.001, 0.8], [0.018 + 0.015 * p.r(), 0.2], [0.055, 0]], out); }) },
      // The "tss" between the kicks.
      open: shot(0.24, (p) => { const out = p.hp(6400, 0.6, p.lp(12500, 0.4)); p.metal(500, [[0, 0], [0.002, 0.45], [0.2, 0]], out); p.noise([[0, 0], [0.012, 0.8], [0.12, 0.35], [0.23, 0]], out); }),
      shaker: { variants: 3, ...shot(0.1, (p) => { p.noise([[0, 0], [0.02, 0.6], [0.09, 0]], p.bp(p.r.range(6000, 7400), 1.4)); }) },
      conga: { variants: 4, ...shot(0.3, (p) => { const f = [285, 285, 214, 380][Math.floor(p.r() * 4)]; p.osc('sine', [[0, f * 1.18], [0.015, f]], [[0, 0], [0.001, 0.9], [0.09, 0.3], [0.28, 0]]); p.osc('sine', f * 1.56, [[0, 0], [0.001, 0.25], [0.06, 0]]); p.noise([[0, 0], [0.0006, 0.35], [0.012, 0]], p.bp(1600, 0.8)); }) },
      cowbell: shot(0.22, (p) => { const out = p.bp(1100, 1.2, p.drive(1.5)); for (const f of [562, 845]) p.osc('square', f, [[0, 0], [0.001, 0.5], [0.04, 0.18], [0.21, 0]], out); }),
    },
  };
};
