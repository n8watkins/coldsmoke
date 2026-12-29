// Candle and a Half: that is how long the evening lasts. Snow outside, fire inside, nobody has to be anywhere. F, 86, a guitar without a pick, one fiddle and
// the squeezebox. Hardly anybody drums: a heel, a knuckle on the guitar, and a thimble on the washboard as soon as somebody rides.
import band from './band-cabin.js';

export default (words) => {
  const { note, tune, kit, list, NODRUMS, NEVER, strum, walk, pick } = words;
  const hut = band(words, 'thumb strummed fiddle squeeze bellows upright kick ghost snare rim hat ride crash impact dust');

  // A flame in a room with a draught: it flickers, four quick notes, and then it stands still. The middle of the flicker never moves, A G A, that is the
  // wick; the tip gets a little higher every time, C, D, F. In the second half it leans the other way and comes down again.
  const WICK = tune(`
    F4:2 A4:2 G4:2 A4:2 C5:8 | A#4:2 A4:2 G4:2 A4:2 D5:8  | C5:2 A4:2 G4:2 A4:2 F5:6 E5:2       | D5:6 C5:2 A#4:4 r:4      |
    F5:2 E5:2 D5:2 E5:2 A4:8 | E5:2 D5:2 C5:2 D5:2 G4:8   | A#4:2 A4:2 G4:2 A4:2 A#4:4 D5:4     | C5:12 r:4                `);
  // The half one says the same half a bar later, while the whole one stands still.
  const HALF = tune(`
    C4:8 F4:2 A4:2 G4:2 A4:2 | D4:8 A#4:2 A4:2 G4:2 A4:2  | F4:8 C5:2 A4:2 G4:2 A4:2            | F4:8 D4:4 F4:4           |
    D4:8 F4:2 E4:2 D4:2 E4:2 | C4:8 E4:2 D4:2 C4:2 D4:2   | D4:8 G4:4 A#4:4                     | G4:8 E4:4 r:4            `);
  // Somebody puts a log on.
  const SPARKS = tune(`
    D5:2 F5:2 A5:6 G5:2 F5:4 | E5:2 G5:2 C6:6 A5:2 G5:4    | A5:6 G5:2 E5:4 C5:4                 | F5:6 E5:2 D5:4 A4:4      |
    D5:2 F5:2 A5:6 G5:2 F5:4 | C5:2 F5:2 A5:4 C6:4 A5:4    | A#5:6 A5:2 G5:4 D5:4                | E5:4 G5:4 C5:4 r:4       `);
  const SMOKE = tune(`
    A#4:2 D5:2 F5:6 D5:2 D5:4 | C5:2 E5:2 G5:6 F5:2 E5:4   | C5:6 C5:2 C5:4 A4:4                 | A4:6 A4:2 F4:4 F4:4      |
    A#4:2 D5:2 F5:6 D5:2 D5:4 | A4:2 C5:2 F5:4 A5:4 F5:4   | D5:6 D5:2 A#4:4 A#4:4               | C5:4 E5:4 G4:4 r:4       `);
  // What the same flame looks like on the wall behind: it limps, three, three and two, and it is much too big.
  const SHADOW = tune(`
    D4:3 F4:3 E4:2 F4:3 A4:5 | G4:3 F4:3 E4:2 D4:8        | D4:3 F4:3 E4:2 F4:3 A#4:5           | A4:3 G4:3 F4:2 D4:5 r:3  |
    D4:3 G4:3 F4:2 G4:3 D5:5 | C5:3 A#4:3 A4:2 G4:8       | E4:3 A4:3 G4:2 A4:3 C#5:5           | E5:3 D5:3 C#5:2 A4:5 r:3 `);
  // Wax: one drop, one waits for it, and then it runs down and stops. The guitar counts along.
  const WAX = tune(`
    C5:2 r:2 C5:2 A#4:2 A4:2 F4:2 r:4 | A4:2 r:2 A4:2 G4:2 F4:2 C4:2 r:4   | D5:2 r:2 D5:2 C5:2 A#4:2 F4:2 r:4  | C5:2 D5:2 E5:4 G4:4 r:4 |
    F5:2 r:2 F5:2 E5:2 D5:2 A4:2 r:4  | D5:2 r:2 D5:2 C5:2 A#4:2 G4:2 r:4  | E4:2 G4:2 C5:2 E5:2 G5:4 E5:2 C5:2 | F5:2 r:2 C5:2 r:2 F4:4 r:4 `);
  // Melt water under the floor. The bass does not move for four bars, and nobody minds.
  const DRIP = tune(`
    F4:6 G4:2 A4:4 C5:4      | A#4:6 A4:2 F4:8             | F4:6 G4:2 A4:4 F4:4                 | D4:12 r:4                |
    D4:6 E4:2 F4:4 A4:4      | A#4:6 A4:2 F4:4 D4:4        | G4:4 A4:4 A#4:4 D5:4                | C5:6 A#4:2 G4:4 E4:4     `);
  // It still snows. One can see it as far as the light from the window goes.
  const WINDOW = tune('F5:12 D5:4 | C5:12 r:4 | G5:8 F5:4 D5:4 | A4:12 r:4 | D5:8 F5:8 | A5:12 G5:4 | A#5:8 A5:4 G5:4 | G5:8 E5:4 r:4');
  const PANES = tune('A#4:12 A#4:4 | A4:12 r:4 | A#4:8 A#4:4 G4:4 | F4:12 r:4 | A#4:8 D5:8 | F5:12 C5:4 | D5:8 D5:4 A#4:4 | C5:8 G4:4 r:4');
  const STAIRS = tune('G4:2 A#4:2 D5:4 A#4:2 D5:2 G5:4 | A4:2 C5:2 E5:4 C5:2 E5:2 A5:4 | A#4:2 D5:2 F5:4 D5:2 F5:2 A#5:4 | C5:2 E5:2 G5:4 E5:2 G5:2 C6:4');
  // Where the tune takes a breath, the guitar says something. Up the first time, and down again the second.
  const REPLY = tune('r:16 | r:16 | r:16 | r:8 D4:2 F4:2 A#4:2 C5:2 | r:16 | r:16 | r:16 | r:6 C5:2 A#4:2 G4:2 E4:2 G4:2');
  // One note that stays while everything under it sinks, and gives way in the end.
  const NIGHT = tune('D4:16 | D4:16 | D4:16 | D4:16 | D4:16 | D4:16 | C#4:16 | C#4:12 r:4');
  const MATCH = tune('D4:2 F4:2 A#4:4 D5:4 F5:4 | E5:2 G5:2 C6:4 r:8');
  // Nobody has blown it out. Now and then it still flickers.
  const EMBERS = tune(`
    A4:6 C5:2 F5:8           | E5:6 C5:2 G4:8             | F4:2 A4:2 G4:2 A4:2 D5:8            | C5:6 A4:2 E4:8           |
    D5:6 F5:2 D5:4 A#4:4     | C5:8 A4:8                  | A#4:2 A4:2 G4:2 A4:2 D5:8           | C5:10 r:6                `);

  // `kick` is a heel, `ghost` the flat of a hand on the guitar, `rim` a knuckle. A small speaker never plays the heel: there the hands have to keep the time.
  const GROOVES = {
    rock: kit({ // the chair, not the music
      kick: '6.....3.5....... | 6.....3.5.....4.', ghost: '....6.......6... | ....6.......6..4', rim: '..4...4...4...4. | ..4...4...4.4...', ride: '4.345.344.345.34 | 4.345.344.345.34', hat: '..5...5...5...5. | ..5...5...5..35.',
    }),
    lift: kit({
      kick: '6...4...6...4... | 6...4...6...4.4.', ghost: '....7..3....7... | ....7..3....7.3.', rim: '..4..4....4..4.. | ..4..4....4..4.4', ride: '5.345.345.345.34 | 5.345.345.345.34', hat: '..5...5...5...5. | ..5...5...5.5.5.',
    }),
    tread: kit({
      kick: '7..5..5.7..5..5. | 7..5..5.7..5..56', ghost: '....6.......6... | ....6.......6.45', rim: '.4.....4.4.....4 | .4.....4.4.4...4', ride: '5..4..4.5..4..4. | 5..4..4.5..4.54.', hat: '..5...5...5...5. | ..5...5...5...5.',
    }),
    count: kit({
      kick: '6.......5....... | 6.......5.....4.', rim: '..6.6..6..6.6..6 | ..6.6..6..6.6.66', ghost: '......4.......4. | ......4.......4.', ride: '4...4...4...4... | 4...4...4...4...', hat: '4...5...4...5... | 4...5...4...5.4.',
    }),
    drip: kit({
      kick: '6.......3....... | 6.......3.....3.', rim: '....5..4....5... | ....5..4..3.5...', ghost: '..........4..... | ................', ride: '..4...4...4...4. | ..4...4...4...4.', hat: '......5.......5. | ......5.....5.5.',
    }),
    half: kit({ kick: '6.......3....... | 6.......3.......', ghost: '........6....... | ........6.....3.', ride: '4...4...4...4... | 4...4...4...4...' }),
    rest: kit({ kick: '5.......4....... | 5.......4.......', ghost: '....4.......4... | ....4.......4...' }),
  };
  const FILLS = [
    kit({ kick: '6.....3.5..5..5.', ghost: '....6...5.45.456', rim: '..4...4.........' }),
    kit({ kick: '6.....3.5...5...', ghost: '....6.....5.5.5.', rim: '..4...4..4.4.4.4' }),
  ];
  const NUDGE = kit({ kick: '6.....3.5.....5.', ghost: '....6.......6.45' });

  // The guitar stays below the tune, on its four low strings.
  const low = [note('E1'), note('G2')], from = note('C3');
  const PARTS = {
    drops:  { on: 'thumb', from, vel: 0.52, tail: 0.35, release: 0.07, loose: 0.008, pan: -0.4, bars: pick('0.2.3.2.1.2.3.2. | 0.2.3.2.1.3.4.3.') },
    rain:   { on: 'thumb', from, vel: 0.4, tail: 0.25, release: 0.06, loose: 0.008, pan: 0.45, need: 0.42, bars: pick('...4.4.3...4.4.3 | ...4.4.3...5.5.4') },
    ripple: { on: 'thumb', from, vel: 0.5, tail: 0.1, release: 0.06, sway: 0.4, bars: pick('0120120120120121 | 0120120120123210') },
    // One guitar alone, before the others have put their cups down: the thumb has to be the bass as well.
    alone:  { on: 'thumb', low: [note('E2'), note('D#3')], vel: 0.58, tail: 0.3, release: 0.08, bars: walk('R-------5------- ') },
    slow:   { on: 'thumb', from: note('F3'), vel: 0.55, tail: 0.5, release: 0.07, pan: -0.4, bars: pick('0...2...3...2... | 0...2...4...3...') },
    steps:  { on: 'thumb', from: note('A2'), vel: 0.85, tail: 0.1, release: 0.05, pan: -0.4, bars: pick('0..2..1.0..2..3. | 0..2..1.0..3..2.') },
    whole:  { on: 'strummed', chord: true, vel: 1.1, release: 0.08, pan: -0.4, bars: strum('6---8-4---4-8-4- | 6---8-4---4-8-54') },
    sigh:   { on: 'bellows', chord: true, vel: 0.9, release: 0.08, pan: 0.35, bars: strum('7-------6------- ') },
    pah:    { on: 'bellows', chord: true, vel: 0.9, release: 0.04, pan: 0.35, need: 0.66, bars: strum('..6...6...6...6. | ..6...6...6...66') },
    hum:    { on: 'upright', low, vel: 0.95, release: 0.08, bars: walk('R-----5-8---5--- | R-----5-R---n---') },
    stride: { on: 'upright', low, vel: 0.95, release: 0.06, bars: walk('R---3---5---3--- | R---3---5---n---') },
    two:    { on: 'upright', low, vel: 0.95, release: 0.05, bars: walk('R--...5-R--...5- | R--...5-R--...n-') },
    still:  { on: 'upright', low, vel: 0.9, release: 0.08, bars: walk('R-----R-R---R-R- | R-----R-R---5---') },
    tread:  { on: 'upright', low, vel: 0.95, release: 0.05, bars: walk('R-.R-.5-R-.5-.8- | R-.R-.5-R-.5-.n-') },
    doze:   { on: 'upright', low, vel: 0.7, release: 0.12, bars: walk('R-------5------- ') },
    sit:    { on: 'upright', low, vel: 0.9, release: 0.12, bars: walk('R-------5------- ') },
  };
  const quiet = { ...NODRUMS, rain: NEVER, pah: NEVER };
  const line = (on, vel, sway) => (score, o) => ({ score, on, vel, sway, ...o }), fiddle = line('fiddle', 1, 0.2), squeeze = line('squeeze', 0.85, -0.25), thumb = line('thumb', 1, 0), more = { need: 'more', vel: 0.5 }, reply = thumb(REPLY, { need: 'rain', vel: 0.75, sway: 0.4 });
  const TUNE = list('F Gm FA A# Dm Am Gm C'), HIGH = list('A# C Am Dm A# FA Gm C');
  const SECTIONS = {
    title: { chords: TUNE, parts: list('slow doze'), need: quiet, loud: 0.8, takes: [[thumb(WICK)], [thumb(WICK, { to: 64 }), squeeze(WICK, { from: 64, vel: 0.6 }), thumb(HALF, { from: 64, vel: 0.7 })]], then: 'title' },
    intro: { chords: list('F Gm FA A#'), groove: 'rock', parts: list('alone drops rain'), need: { ...quiet, ghost: 0.5, rain: 0.5 }, takes: [[fiddle(WICK, { to: 64 })]], then: 'build' },
    dropin: { chords: list('F Gm'), groove: 'rock', parts: list('alone drops rain'), need: { ...quiet, ghost: 0.5, rain: 0.5 }, takes: [[fiddle(WICK, { to: 32 })]], then: 'build' },
    build: { chords: list('A# C'), groove: 'lift', parts: list('drops whole still'), need: { kick: 0, ghost: 0, rim: 0 }, loud: 0.8, takes: [[squeeze(MATCH)]], gap: true, then: null },
    fall: { chords: TUNE, groove: 'rock', parts: list('drops rain sigh pah hum'), drop: true, takes: [
      [fiddle(WICK), squeeze(HALF, more), reply], [squeeze(WICK), fiddle(HALF, more), reply], [thumb(WICK, { to: 64 }), fiddle(HALF, { to: 64, vel: 0.5 }), fiddle(WICK, { from: 64 }), squeeze(HALF, { from: 64, ...more })] ] },
    sunrise: { chords: HIGH, groove: 'lift', parts: list('whole rain stride'), drop: true, takes: [[squeeze(SPARKS), fiddle(SMOKE, more)], [fiddle(SPARKS), squeeze(SMOKE, more)]] },
    couloir: { chords: list('Dm Dm A# A# Gm Gm A7 A7'), groove: 'tread', parts: list('steps tread'), drop: true, dark: true, takes: [[fiddle(SHADOW), squeeze(NIGHT, { vel: 0.5 })], [squeeze(SHADOW), squeeze(NIGHT, { vel: 0.45 }), fiddle(SHADOW, { up: 12, ...more })]] },
    glades: { chords: list('F FA A# C Dm Gm C F'), groove: 'count', parts: list('two pah'), drop: true, need: { pah: 0.3, rim: 0.1 }, takes: [[thumb(WAX)], [thumb(WAX), squeeze(WAX, { from: 64, vel: 0.5 })]] },
    creek: { chords: list('F A#F F A#F Dm A# Gm C'), groove: 'drip', parts: list('ripple still'), drop: true, need: { rim: 0.2 }, takes: [[squeeze(DRIP)], [fiddle(DRIP), squeeze(DRIP, { from: 64, up: 12, ...more })]] },
    open: { chords: list('A# F Gm Dm A# F Gm C'), groove: 'half', parts: list('slow sigh sit'), takes: [[fiddle(WINDOW, { vel: 0.75 })], [squeeze(WINDOW, { vel: 0.7 }), fiddle(PANES, { vel: 0.5 })]] },
    climb: { chords: list('Gm Am A# C'), groove: 'tread', parts: list('drops rain whole tread'), need: { rain: 0 }, takes: [[fiddle(STAIRS), squeeze(STAIRS, { ...more, down: 12 })]] },
    glory: { chords: [...TUNE, ...HIGH], groove: 'lift', parts: list('rain whole pah stride'), drop: true, need: { more: 0, rain: 0, pah: 0, ride: 0 }, loud: 0.85, takes: [[squeeze(WICK), fiddle(WICK, { up: 12, vel: 0.55 }), thumb(HALF), squeeze(SPARKS, { at: 128 }), fiddle(SMOKE, { at: 128, vel: 0.65 })]] },
    snowed: { chords: list('Dm Am'), parts: list('sigh slow'), need: quiet, takes: [[]], then: 'snowed' },
    dig: { chords: list('Gm C'), groove: 'rock', parts: list('drops rain whole still'), need: { kick: 0, ghost: 0, rim: 0, rain: 0 }, takes: [[]], gap: true, then: null },
    summit: { chords: list('C F'), parts: list('sigh whole sit'), need: quiet, takes: [[fiddle(tune('A#4:2 A4:2 G4:2 A4:2 C5:4 E5:4 | F5:12 r:4')), squeeze(tune('G4:8 E4:4 A#4:4 | A4:12 r:4'), { vel: 0.6 })]], then: 'results' },
    results: { chords: list('F CE Dm Am A# F Gm C'), groove: 'rest', parts: list('slow sit sigh'), need: { ...quiet, kick: 0, ghost: 0 }, takes: [[thumb(EMBERS)], [squeeze(EMBERS, { vel: 0.6 })]], then: 'results' },
  };

  return {
    ...hut, BPM: 86, LAZY: 0.1, SHIFT: 3, KEY: [0, 2, 4, 5, 7, 9, 10], HOME: 'F', SECTIONS, GROOVES, FILLS, NUDGE, PARTS, PUMP: 0.1, GAIN: 0.3, DUST: 1,
    HOW: { ...hut.HOW, fiddle: { hold: 0.98, release: 0.07, attack: 0.05 }, thumb: { hold: 1.5, release: 0.08 } }, // a slower bow than in the reel
    DESK: { ...hut.DESK, kick: [-7, 'drums', 0, 0], ghost: [-3.5, 'drums', -16, 0], rim: [-3, 'drums', -12, 0], ride: [-11.5, 'drums', -20, 0], hat: [-12, 'drums', -18, 0], snare: [-18, 'drums', -14, 0], crash: [-27, 'drums', -20, 0], impact: [-18, 'drums', -12, 0] }, // and everybody is a little careful
    NEED: { ...hut.NEED, kick: 0.05, snare: 0.1, ghost: 0.15, rim: 0.25, more: 0.56, ride: 0.5, hat: 0.78, clap: NEVER },
  };
};
