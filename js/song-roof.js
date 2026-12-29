// The Roof Unloads: somebody knocks, and the bass answers in the same rhythm. Then the knocking comes from half a step higher up, and the floor goes with it.
// G sharp minor, 134, and a snare on the three you could park in.
import band from './band-whumpf.js';

export default (words) => {
  const { note, chord, tune, kit, list, NEVER, NODRUMS, NEED, strum, walk, pick } = words;
  const CHORDS = {
    Gs: chord('G#1', 'B3 D#4 F#4 A#4'),        // G#m9
    A:  chord('A1',  'G#3 C#4 E4 B4'),         // Amaj9: the floor, half a step too high
    B:  chord('B1',  'A#3 C#4 D#4 F#4'),       // Bmaj9: and another step
    Ds: chord('D#2', 'A#3 C#4 E4 G4'),         // D#7 with a flat nine: down it all comes
    Cs: chord('C#2', 'B3 D#4 F4 G#4'),         // C#9, major: a window that nobody expected
    Cm: chord('C#2', 'B3 D#4 E4 G#4'),         // C#m9
    E:  chord('E1',  'G#3 B3 D#4 F#4'),        // Emaj9
    Fs: chord('F#1', 'A#3 C#4 E4 G#4'),        // F#9
    D:  chord('D2',  'A3 C#4 F#4 A4'),         // Dmaj7, as far from home as it gets
  };

  // Three, three, two, and a hole for the snare. A bar of it, and then a bar to listen. Two stairs up, and off the edge.
  const KNOCK = tune(`
    G#5:3 B5:3 D#5:2 r:2 F#5:2 D#5:4 | r:16 | A5:3 C#6:3 E5:2 r:2 G#5:2 E5:4 | r:16 |
    B5:3 D#6:3 F#5:2 r:2 A#5:2 F#5:4 | r:16 | C#6:3 B5:3 A5:2 r:2 G#5:2 E5:4 | r:8 A#5:2 C#6:2 G5:4 `);
  // The other side of the door, same knock upside down.
  const PARDON = tune(`
    D#6:3 B5:3 G#5:2 r:2 A#5:2 B5:4  | r:16 | E6:3 C#6:3 A5:2 r:2 B5:2 C#6:4 | r:16 |
    F#6:3 D#6:3 B5:2 r:2 C#6:2 D#6:4 | r:16 | C#6:3 E6:3 A5:2 r:2 B5:2 G#5:4 | r:8 C#6:2 A#5:2 D#5:4 `);
  // Whoever it is that hums in there while the bass is asleep.
  const BEHIND = tune('r:16 | D#5:6 C#5:2 B4:8 | r:16 | E5:6 D#5:2 C#5:8 | r:16 | F#5:6 E5:2 D#5:8 | r:16 | G5:8 A#4:8');
  // The whole roof at once: it comes down with the snare, on the three. The tune holds on to its one high note, and the chords slide away under it.
  const EAVES = tune(`
    r:4 B4:2 D#5:2 G#5:8 | r:4 F#5:2 E5:2 G#5:8  | r:4 E5:2 C#5:2 G#5:8  | A#5:3 B5:3 A#5:2 F#5:8 |
    r:4 B4:2 D#5:2 G#5:8 | r:4 F#5:2 G#5:2 B5:8  | r:4 A#5:2 B5:2 C#6:8  | C#6:3 A#5:3 G5:2 D#5:8 `);
  // Every time the tune sits down on it, a few shingles come off.
  const SHINGLES = tune(`
    r:10 E6:1 D#6:1 B5:2 G#5:2 | r:10 E6:1 D#6:1 B5:2 G#5:2 | r:10 E6:1 C#6:1 B5:2 E5:2  | r:10 E6:1 C#6:1 A#5:2 G#5:2 |
    r:10 E6:1 D#6:1 B5:2 G#5:2 | r:10 F#6:1 E6:1 C#6:2 B5:2 | r:10 E6:1 C#6:1 A#5:2 G5:2 | r:4 D#5:1 E5:1 G5:2 A#5:2 C#6:2 D#6:4 `);
  // A question, and a while later the last two words of it again, from the window sill.
  const TAPS = tune(`
    r:2 D#6:2 B5:2 G#5:2 r:2 A#5:2 B5:4  | r:10 F5:2 G#5:4  | r:2 D#6:2 B5:2 G#5:2 r:2 B5:2 D#6:4 | r:10 F5:2 D#5:4 |
    r:2 B5:2 G#5:2 E5:2 r:2 F#5:2 G#5:4  | r:10 G#5:2 A#5:4 | r:2 C#6:2 B5:2 A5:2 r:2 G#5:2 E5:4  | G5:4 A#5:4 D#5:8 `);
  const SHADE = tune('D#5:12 B4:4 | F5:12 D#5:4 | D#5:12 F#5:4 | F5:16 | G#5:12 F#5:4 | F#5:12 D#5:4 | E5:8 C#5:8 | D#5:8 G4:8');
  // Down in the gully the bass speaks first, and what comes back is short. A fourth, and from the wrong end of the world a fifth.
  const WHO = tune('r:10 D#5:2 G#5:4 | r:10 D#5:2 B5:4 | r:10 D5:2 A5:4 | r:10 D5:2 F#5:4 | r:10 D#5:2 G#5:4 | r:10 F#5:2 D#6:4 | r:10 C#6:2 E6:4 | r:8 G5:4 E5:4');
  const NOBODY = tune('r:10 G#5:2 D#5:4 | r:10 B5:2 F#5:4 | r:10 A5:2 C#6:4 | r:10 F#5:2 D5:4 | r:10 D#6:2 B5:4 | r:10 A#5:2 F#5:4 | r:10 E5:2 C#6:4 | r:8 A#5:4 C#6:4');
  // Three steps down and a long one up, and later all of it half a step higher. Half asleep: whoever sings it is late for every bar.
  const GUTTER = tune(`
    r:2 B4:6 A#4:4 G#4:4 | r:2 D#5:12 r:2 | r:2 C#5:6 B4:4 A#4:4  | r:2 G#4:12 r:2 |
    r:2 C#5:6 B4:4 A4:4  | r:2 E5:12 r:2  | r:2 D#5:6 C#5:4 A#4:4 | r:2 G4:12 r:2  `);
  const STAMP = tune(`
    G#5:2 G#5:2 D#5:2 B5:2 r:2 A#5:2 G#5:4 | r:16 | G#5:2 G#5:2 F5:2 C#6:2 r:2 B5:2 G#5:4 | r:16 |
    G#5:2 G#5:2 D#5:2 B5:2 r:2 C#6:2 D#6:4 | r:16 | C#6:2 C#6:2 A5:2 E5:2 r:2 G#5:2 A5:4  | G5:2 G5:2 A#5:2 C#6:2 r:2 E6:2 D#6:4 `);
  const STOMP = tune(`
    D#6:2 D#6:2 G#5:2 B5:2 r:2 A#5:2 G#5:4 | r:16 | C#6:2 C#6:2 F5:2 G#5:2 r:2 B5:2 C#6:4 | r:16 |
    D#6:2 D#6:2 G#5:2 B5:2 r:2 F#5:2 D#5:4 | r:16 | E6:2 E6:2 A5:2 C#6:2 r:2 B5:2 C#6:4   | A#5:2 A#5:2 D#5:2 G5:2 r:2 C#6:2 D#6:4 `);
  const LADDER = tune('F#5:3 B5:3 D#5:2 r:2 F#5:2 B5:4 | G#5:3 C#6:3 F5:2 r:2 G#5:2 C#6:4 | A5:3 D6:3 F#5:2 r:2 A5:2 D6:4 | A#5:3 D#6:3 G5:2 r:2 A#5:2 D#6:4');
  const FLOAT = tune('C#5:12 E5:4 | G#5:16 | F#5:12 D#5:4 | C#5:16');
  // Somebody else's roof, on the other side of the valley.
  const FARAWAY = tune('r:4 E5:3 G#5:3 C#5:6 | r:16 | r:4 D#5:3 F#5:3 A#4:6 | r:16');
  // Afterwards, with a mug: the same knock, and this time somebody opens.
  const INSIDE = tune(`
    D#5:3 F#5:3 B4:2 r:2 C#5:2 D#5:4 | D#5:3 F#5:3 B4:2 r:2 A#4:2 B4:4  | G#5:3 B5:3 E5:2 r:2 F#5:2 G#5:4 | G#5:3 B5:3 E5:2 r:2 D#5:2 E5:4 |
    C#6:3 B5:3 A5:2 r:2 G#5:2 E5:4   | C#6:3 A#5:3 G#5:2 r:2 E5:2 F#5:4 | D#5:3 F#5:3 B4:2 r:2 C#5:2 A#4:4 | B4:16 `);

  const GROOVES = {
    step: kit({ kick: '9.........7..... | 9..8..7.....8...', blast: '........9....... | ........9.......', hat: '..5...5.....5.5. | ..5...5...5...5.', tri134: '............6... | ................', shovel: '...5............ | ..............6.', open: '....6........... | ....6.......6...', tic: '.3.3.3.3.3.3...3 | .3.3.3.3.3.3.3.3' }),
    steep: kit({ kick: '9.....8...8..... | 9.....8......8..', blast: '........9....... | ........9.......', hat: '5.5.5.5...5.5.5. | 5.5.5.5...5.5.5.', tri134: '..............7. | ..6.............', run134: '................ | ............7...', shovel: '....6.....6..... | ....6...........', tic: '.3.3.3.3.3.3.3.. | .3...3.3.3.3....' }),
    weave: kit({ kick: '8.........6..... | 8......5........', rim: '........8.....5. | ........8..4....', shovel: '....5.......5... | ....5.......5..4', hat: '..4...4...4...4. | ..4...4...4.4.4.', tic: '...3...3...3...3 | ...3...3...3.3.3' }),
    half: kit({ kick: '9............... | 9..............6', blast: '........8....... | ........8.......', hat: '4...4...4...4... | 4...4...4...4...', tic: '..3...3...3...3. | ..3...3...3...3.' }),
    hop: kit({ kick: '9.9...8......... | 9.........8..7..', blast: '........9....... | ........9.......', hat: '5.5.5.5...5.5.5. | ..5...5...5...5.', shovel: '................ | ......6.......6.', tri134: '............7... | ................', open: '................ | ....6...........', tic: '.3.3.3.3.3.....3 | .3.3.3.3.3.3.3.3' }),
    rest: kit({ kick: '7............... | 7.........5.....', rim: '........7....... | ........7.......', hat: '..3...3...3...3. | ..3...3...3...3.' }),
  };
  const FILLS = [
    kit({ kick: '9.......8.......', blast: '................', snare: '........7..7..7.', hat: '..5...5.........', shovel: '................', tri134: '................', run134: '................', open: '................', shed: '........9.......', tic: '.3.3............' }),
    kit({ kick: '9...............', blast: '........9.......', snare: '............5678', hat: '..5...5.........', shovel: '................', tri134: '................', run134: '....8...........', open: '................', shed: '................', tic: '.3.3............' }),
    kit({ kick: '9..9..9.........', blast: '........9.......', hat: '................', shovel: '............7.7.', tri134: '................', run134: '................', open: '................', shed: '........8.......', tic: '................' }),
  ];

  // What the bass says: word.step:sixteenths. Every word is an instrument, so every word becomes a part of its own.
  const low = [note('E1'), note('D#2')], SPOKEN = {};
  const speech = (name, text, o) => {
    const said = {}; let at = 0; const bars = text.split('|').length;
    for (const w of text.replaceAll('|', ' ').trim().split(/\s+/)) {
      const [, word, step, len] = w.match(/^(\w+?)(?:\.(\w))?:(\d+)$/);
      if (word !== 'r') (said[word] ||= Array(bars * 16).fill('.')).splice(at, +len, step, ...Array(len - 1).fill('-'));
      at += +len;
    }
    SPOKEN[name] = Object.keys(said).map((w) => `${name}_${w}`);
    return Object.fromEntries(Object.entries(said).map(([w, s]) => [`${name}_${w}`, { on: w, low, vel: 1, release: 0.012, need: 0.1, bars: walk(s.join('').match(/.{16}/g).join('|')), ...o }]));
  };
  const voices = [0, 1, 2], blow = { on: 'brass', chord: true, vel: 0.9, release: 0.06 };
  const PARTS = {
    ...speech('answer', `
      r:14 wah2.5:2 | wow3.R:3 yoi3.3:3 wah2.R:2 r:2 owe2.7:2 yow4.R:4 | r:16 | wow3.R:3 yoi3.3:3 wah2.5:2 r:2 wub4.R:4 owe2.R:2 |
      r:14 wah2.7:2 | wow3.R:3 yoi3.3:3 wah2.5:2 r:2 owe2.3:2 grr4.R:4 | r:16 | yoi3.R:3 yoi3.3:3 wah2.5:2 r:8 `),
    ...speech('sway', `
      yow4.R:4 wub4.R:4 r:2 wah2.R:2 owe2.R:2 r:2 | yow4.R:4 wub4.R:4 r:2 wah2.5:2 owe2.7:2 r:2 | yow4.R:4 wub4.R:4 r:2 wah2.R:2 owe2.3:2 r:2 | yaw8.R:8 r:2 grr4.R:4 r:2 `),
    ...speech('first', `
      wub4.R:4 wow3.R:3 r:9 | wub4.R:4 yoi3.R:3 r:9 | wub4.R:4 wow3.3:3 r:9 | grr4.R:4 grr4.R:4 r:8 `),
    ...speech('mumble', 'r:10 wah2.R:2 owe2.R:2 r:2 | r:16 | r:10 wah2.R:2 owe2.5:2 r:2 | r:8 yaw8.R:8'),
    // Among the trees it keeps its voice down: one word, and a while later another.
    ...speech('mutter', `
      wow3.R:3 r:7 wah2.R:2 owe2.5:2 r:2 | yoi3.R:3 r:4 owe2.7:2 r:7 | wow3.R:3 r:7 wah2.3:2 owe2.R:2 r:2 | wub4.R:4 r:6 wah2.7:2 r:4 `, { vel: 1.1 }),
    ...speech('yawn', 'yaw8.R:8 r:8 | r:4 wow3.5:3 r:1 yaw8.R:8'),
    ...speech('stamp', `
      wah2.R:2 wah2.R:2 owe2.5:2 wah2.3:2 r:2 owe2.7:2 yow4.R:4 | grr4.R:4 wub4.R:4 r:2 wah2.R:2 yow4.R:4 | wah2.R:2 wah2.R:2 owe2.5:2 wah2.5:2 r:2 owe2.3:2 yow4.R:4 | wub4.R:4 wub4.R:4 r:2 owe2.5:2 grr4.R:4 `),
    ...speech('hurry', 'yaw8.R:8 yaw8.R:8 | yow4.R:4 yow4.R:4 yow4.R:4 yow4.R:4 | wub4.R:4 wub4.R:4 wub4.R:4 wub4.R:4 | grr4.R:4 grr4.R:4 grr4.R:4 grr4.R:4'),
    hits:   { ...blow, need: 0.4, bars: strum('9--.....7-...... | 9--......8--....') },
    calls:  { ...blow, need: 0.55, bars: strum('........ ........ | ............7-6- | ................ | ....7-......7--.') },
    swell:  { ...blow, vel: 0.6, bars: strum('7------.........') },
    // Short, so that the knocking stands in an empty yard and the answer fills it.
    floor:  { on: 'long', low, vel: 0.9, release: 0.03, bars: walk('R---......R-.... | ................') },
    heel:   { on: 'long', low, vel: 0.9, release: 0.03, bars: walk('..........R--... | ..........R--5--') },
    sill:   { on: 'long', low, vel: 0.8, release: 0.03, bars: walk('R---------...... | R---------....n-') },
    deep:   { on: 'long', low, vel: 0.7, release: 0.03, bars: walk('R---------------') },
    drops:  { on: 'knock', from: note('A#4'), vel: 0.3, sway: 0.6, bars: pick('....2.....1..... | ......3.......0. | ....1.....2..... | ..3.......0.....') },
    // What comes off the edge once it has started. Only where the bass is not in the middle of a sentence.
    flurry: { on: 'knock', from: note('F5'), vel: 0.26, need: 0.7, sway: 0.7, bars: pick('0.1.2.3.4.3.2.1. | ........3.2.1.0.') },
    ...Object.fromEntries(voices.map((i) => [`hum${i}`, { on: 'hum', from: note('G3'), vel: 0.45, need: 0.3, attack: 0.14, release: 0.16, pan: (i - 1) * 0.4, bars: pick(`${i}---------------`) }])),
  };
  const parts = (s) => list(s).flatMap((n) => (n === 'hum' ? voices.map((i) => n + i) : SPOKEN[n] || n));
  const hush = (s) => Object.fromEntries(parts(s).map((n) => [n, 0]));
  const need = { ...NODRUMS, blast: NEVER, tic: NEVER, shovel: NEVER, tri134: NEVER, run134: NEVER, shed: NEVER };
  const knock = (score, o) => ({ score, on: 'knock', vel: 0.9, ...o }), hum = (score, o) => ({ score, on: 'hum', vel: 1.2, ...o });
  const SECTIONS = {
    title: { chords: list('Gs Gs A A B B A Ds'), parts: parts('deep hum drops'), need: { ...need, ...hush('hum') }, takes: [[knock(KNOCK, { vel: 0.7 }), hum(BEHIND)], [knock(PARDON, { vel: 0.6 }), hum(BEHIND)]], then: 'title' },
    intro: { chords: list('Gs Gs A Ds'), groove: 'half', parts: parts('sill mumble hum'), need: { ...need, ...hush('sill hum mumble'), hat: 0 }, takes: [[knock(KNOCK, { to: 48 })]], lanes: { drum: [500, 900, 1700, 3600, 8000], riff: [500, 800, 1300, 2200, 4000] }, then: 'build' },
    dropin: { chords: list('A Ds'), groove: 'half', parts: parts('mumble hum'), need: { ...need, ...hush('hum mumble'), hat: 0 }, takes: [[knock(KNOCK, { from: 96, at: -96 })]], lanes: { drum: [700, 2200, 8000], riff: [600, 1500, 4000] }, then: 'build' },
    build: { chords: list('Cm Ds'), groove: 'steep', parts: parts('hurry'), need: { ...hush('hurry'), hat: 0, kick: NEVER, blast: NEVER, snare: 0, tri134: 0 }, takes: [[]], lanes: { drum: [3000, 9000, 18000], riff: [900, 3000, 9000] }, gap: true, then: null },
    fall: { chords: list('Gs Gs A A B B A Ds'), groove: 'step', parts: parts('floor answer calls flurry'), drop: true, takes: [[knock(KNOCK)], [knock(KNOCK), knock(KNOCK, { down: 12, vel: 0.5 })], [knock(PARDON)], [hum(PARDON, { down: 12 }), knock(KNOCK, { from: 64 })]] },
    sunrise: { chords: list('E Cm A Fs E Cm Ds Ds'), groove: 'steep', parts: parts('sway hits flurry'), drop: true, takes: [[hum(EAVES), knock(EAVES, { vel: 0.7 })], [hum(EAVES), knock(SHINGLES, { vel: 0.6 })], [knock(EAVES, { to: 64 }), knock(SHINGLES, { from: 64, vel: 0.8 }), hum(EAVES, { from: 64 })]] },
    glades: { chords: list('Gs Cs Gs Cs E B A Ds'), groove: 'weave', parts: parts('mutter drops'), need: { drops: 0.55 }, drop: true, takes: [[knock(TAPS)], [knock(TAPS), hum(SHADE)], [hum(SHADE, { to: 64 }), knock(TAPS, { from: 64 }), knock(TAPS, { down: 12, from: 64, vel: 0.5 })]] },
    couloir: { chords: list('Gs Gs D D Gs Gs A Ds'), groove: 'steep', parts: parts('first heel calls'), drop: true, dark: true, takes: [[knock(WHO)], [knock(NOBODY)], [knock(WHO), hum(NOBODY, { down: 12, at: 0 })], [knock(NOBODY, { to: 64 }), knock(WHO, { from: 64 })]] },
    boulders: { chords: list('Gs Gs Cs Cs Gs Gs A Ds'), groove: 'hop', parts: parts('stamp calls'), drop: true, takes: [[knock(STAMP)], [knock(STAMP), knock(STAMP, { down: 12, vel: 0.5 })], [knock(STOMP)], [knock(STOMP, { to: 64 }), knock(STAMP, { from: 64 })]] },
    creek: { chords: list('Gs E Gs E A Fs Ds Ds'), groove: 'half', parts: parts('yawn drops'), need: { drops: 0.55 }, drop: true, takes: [[hum(GUTTER)], [hum(GUTTER), knock(NOBODY, { to: 16, vel: 0.5 }), knock(NOBODY, { from: 112, vel: 0.5 })], [knock(GUTTER, { up: 12, vel: 0.8 }), hum(GUTTER, { from: 64 })]] },
    open: { chords: list('A E B Fs'), groove: 'half', parts: parts('deep hum drops'), takes: [[knock(FARAWAY, { vel: 0.8 }), hum(FLOAT, { down: 12, from: 32 })], [hum(FARAWAY), knock(FARAWAY, { at: 16, to: 48, vel: 0.6 })]] },
    climb: { chords: list('B Cs D Ds'), groove: 'steep', parts: parts('hurry'), need: hush('hurry'), takes: [[knock(LADDER)]] },
    glory: { chords: list('Gs Gs A A B B A Ds'), groove: 'steep', parts: parts('floor answer calls hum flurry'), drop: true, need: hush('hum calls flurry'), takes: [[knock(KNOCK), hum(PARDON, { down: 12 })]] },
    snowed: { chords: list('Cm Gs'), parts: parts('hum'), need: { ...need, ...hush('hum') }, takes: [[]], lanes: { riff: [400, 600, 900] }, then: 'snowed' },
    dig: { chords: list('Cm Ds'), groove: 'half', parts: parts('hurry'), need: { ...hush('hurry'), hat: 0, kick: 0, blast: 0 }, takes: [[]], lanes: { drum: [500, 2200, 14000], riff: [400, 1500, 6000] }, gap: true, then: null },
    summit: { chords: list('E Fs'), parts: parts('deep hum'), need: { ...need, ...hush('hum') }, takes: [[]], then: 'results' },
    results: { chords: list('B Gs E Cm A Fs B B'), groove: 'rest', parts: parts('deep hum'), need: { ...need, ...hush('hum'), hat: 0, kick: 0, rim: 0 }, takes: [[knock(INSIDE, { vel: 0.8 })]], then: 'results' },
  };

  return {
    ...band(words, 'long kick blast snare rim hat open tic shovel shed tri134 run134 wow3 yoi3 wah2 owe2 yow4 wub4 grr4 yaw8 knock brass hum'),
    BPM: 134, LAZY: 0.2, SHIFT: -3, HOME: 'Gs', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, BASS: {}, COMPS: {},
    NUDGE: kit({ kick: '9..8..7.........', blast: '........9.......', shovel: '....6.......6.6.', run134: '............7...', tri134: '................', open: '................', tic: '.3.3.3.3.3.3....' }),
    PLAYLIST: {
      'Bunny slope': ['fall', 'glades', 'sunrise'], 'Summit bowl': ['sunrise', 'fall', 'open', 'boulders'], 'The gully': ['couloir', 'creek', 'open', 'boulders'], 'Boulder field': ['boulders', 'sunrise', 'fall'],
      Couloir: ['couloir', 'fall', 'open', 'boulders'], 'The throat': ['couloir', 'boulders'], Glades: ['glades', 'sunrise', 'open', 'fall'], 'The creek': ['creek', 'glades', 'open'], Deadfall: ['boulders', 'couloir', 'glades'],
      'Big timber': ['glades', 'fall', 'creek', 'sunrise'], 'Dark timber': ['creek', 'couloir', 'glades', 'couloir'], 'Left and right': ['glades', 'boulders', 'fall'], Zigzag: ['boulders', 'couloir', 'fall'],
      'The roots': ['glades', 'creek', 'sunrise'], 'Root canal': ['creek', 'couloir', 'boulders'], Windfall: ['fall', 'glades', 'boulders'], 'Close timber': ['glades', 'couloir', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['fall', 'couloir'], 'The squeeze': ['couloir', 'boulders', 'glades'], Matchsticks: ['boulders', 'fall', 'couloir'],
      'Terrain park': ['fall', 'boulders', 'sunrise', 'couloir'], 'Jib yard': ['boulders', 'fall', 'couloir'], 'The pipe': ['creek', 'sunrise', 'open'], 'Kicker line': ['sunrise', 'boulders', 'fall'],
      'The deck': ['fall', 'sunrise'], Superpipe: ['creek', 'boulders', 'couloir', 'fall'], 'The bowl': ['sunrise', 'open', 'creek'], 'Rail garden': ['glades', 'fall', 'open'], 'Jump line': ['boulders', 'sunrise', 'fall', 'creek'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'boulders', 'glades', 'open', 'couloir', 'creek'],
    },
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, choir: NEVER, hat: 0.1, kick: 0.05, blast: 0.05, snare: 0.05, rim: 0.05, ghost: NEVER, tic: 0.5, tri134: 0.35, run134: 0.45, shovel: 0.38, shed: 0.1, open: 0.5, ride: NEVER, more: 0.62 },
    PUMP: 0.3, ECHO: 3, GAIN: 2.7,
  };
};
