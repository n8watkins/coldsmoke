// Chains Required: the night road up to the snow, two lamps in front and nobody behind. Night Groomer's band in a small car. F# minor, 122.
import groomer from './song-groomer.js';

export default (words) => {
  const { note, hz, chord, tune, kit, list, NEVER, NODRUMS, shot, pitched, strum, walk, pick } = words, band = groomer(words);
  // The lowest note stays where it is and so does the highest, and between them one voice comes down a hair at a time: E, D#, D, C#.
  const CHORDS = {
    'F#m': chord('F#1', 'A3 C#4 E4 G#4 C#5'),        // F#m9
    B:     chord('F#1', 'A3 B3 D#4 F#4 C#5', 'B1'),  // B9 over F#
    D:     chord('D2',  'F#3 A3 D4 E4 C#5'),         // Dmaj9
    'C#s': chord('C#2', 'G#3 B3 C#4 F#4 C#5'),       // C#7sus4
    'C#':  chord('C#2', 'G#3 B3 C#4 F4 C#5'),        // C#7
    E:     chord('E1',  'G#3 B3 E4 F#4 B4'),         // E(9)
    A:     chord('A1',  'A3 C#4 E4 B4 C#5'),         // A(9)
    Bm:    chord('B1',  'A3 B3 D4 F#4 B4'),          // Bm7
    'C#m': chord('C#2', 'G#3 B3 E4 G#4 B4'),         // C#m7
    G:     chord('F#1', 'G3 B3 D4 F#4 B4', 'B1'),    // G over F#: ice under the wheels
  };

  // The bends. Two short and one long, up one side and down the other, a step lower every time, and over the top at the end.
  // Every other time there is just enough road between them to change gear.
  const BENDS = tune(`
    A4:3 C#5:3 G#5:8 r:2 | F#5:3 E5:3 C#5:8 r:2 | A4:3 B4:3 F#5:8 r:2 | E5:3 D#5:3 B4:6 A4:2 G#4:2     |
    F#4:3 A4:3 E5:8 r:2  | D5:3 C#5:3 A4:6 B4:4 | C#5:3 E5:3 B5:8 r:2 | G#5:3 F5:3 C#5:4 r:2 B4:2 G#4:2 `);
  // The same bends in the morning, seen from the car park.
  const PARKED = tune(`
    A4:3 C#5:3 E5:8 r:2  | D5:3 C#5:3 A4:8 r:2  | F#4:3 A4:3 C#5:8 r:2 | B4:3 A4:3 F#4:4 r:2 E4:2 F#4:2 |
    A4:3 D5:3 F#5:8 r:2  | E5:3 D5:3 A4:8 r:2   | B4:3 E5:3 G#5:8 r:2  | F#5:3 E5:3 B4:4 r:4 G#4:2 `);
  // Somebody comes the other way: up close, and gone.
  const ONCOMING = tune(`
    r:2 F#5:2 A5:2 E6:2 D6:8  | r:2 E5:2 G#5:2 E6:2 C#6:8  | r:2 D5:2 F#5:2 C#6:2 B5:8   | C#6:4 B5:4 A5:6 r:2 |
    r:2 F#5:2 A5:2 E6:2 D6:8  | r:2 E5:2 G#5:2 C#6:2 B5:8  | r:2 F#5:2 G#5:2 D6:2 C#6:8  | B5:4 G#5:4 F5:6 r:2 `);
  // Nothing sudden now.
  const ICE = tune('C#5:16 | C#5:8 B4:8 | D5:16 | C#5:12 r:4 | F#5:16 | F#5:8 E5:8 | G5:16 | F5:12 r:4');
  // What the ruts in it do to the steering wheel.
  const RUTS = tune(`
    C#5:1 r:1 C#5:1 r:1 A5:2 F#5:2 r:4 G#5:2 E5:2 | C#5:1 r:1 C#5:1 r:1 A5:2 B5:2 C#6:6 r:2  |
    D5:1 r:1 D5:1 r:1 B5:2 G5:2 r:4 A5:2 F#5:2    | C#5:1 r:1 C#5:1 r:1 A5:2 G#5:2 F#5:6 r:2 |
    F#5:1 r:1 F#5:1 r:1 D6:2 B5:2 r:4 C#6:2 A5:2  | F#5:1 r:1 F#5:1 r:1 D6:2 C#6:2 B5:6 r:2  |
    D5:1 r:1 D5:1 r:1 B5:2 D6:2 r:4 B5:2 G5:2     | C#5:1 r:1 C#5:1 r:1 B5:2 G#5:2 F5:6 r:2  `);
  // The line down the middle, a dash at a time.
  const LANE = tune('r:8 E5:2 C#5:2 B4:2 r:2 | r:8 G#5:2 E5:2 C#5:2 r:2 | r:8 F#5:2 D#5:2 B4:2 r:2 | r:8 A5:2 F#5:2 D#5:2 r:2 | r:8 E5:2 C#5:2 A4:2 r:2 | r:8 F#5:2 D5:2 A4:2 r:2 | r:8 E5:2 C#5:2 G#4:2 r:2 | r:8 B5:2 G#5:2 F5:2 r:2');
  // The little glass studs in the middle of the road.
  const STUDS = tune(`
    D6:1 B5:1 F#5:2 r:4 B5:1 F#5:1 D5:2 r:4   | C#6:1 A5:1 E5:2 r:4 A5:1 E5:1 C#5:2 r:4 |
    A5:1 F#5:1 D5:2 r:4 F#5:1 D5:1 A4:2 r:4   | B5:1 G#5:1 E5:2 r:2 E5:2 G#5:2 B5:4 r:2 |
    D6:1 B5:1 F#5:2 r:4 B5:1 F#5:1 D5:2 r:4   | E6:1 C#6:1 A5:2 r:4 C#6:1 A5:1 E5:2 r:4 |
    C#6:1 G#5:1 F#5:2 r:4 B5:1 F#5:1 C#5:2 r:4 | C#6:1 G#5:1 F5:2 r:2 F5:2 G#5:2 B5:4 r:2 `);
  const MIRROR = tune('r:8 C#5:3 D5:5 | r:8 B4:3 C#5:5 | r:8 E5:3 F#5:5 | r:16 | r:8 F#5:3 B5:5 | r:8 A5:3 E5:5 | r:8 G#5:3 F#5:5 | r:16');
  // Everybody sounds the horn in a tunnel. The second one is the tunnel.
  const HORN = tune(`
    r:4 C#5:1 r:1 C#5:5 r:5 | r:4 F#5:1 r:1 F#5:5 r:5 | r:4 A4:1 r:1 A4:5 r:5 | r:4 D5:1 r:1 D5:5 r:5 |
    B4:3 C#5:3 D5:10 | D5:3 E5:3 F#5:10 | F#5:3 G#5:3 B5:10 | C#6:8 B5:4 G#5:4 `);
  // The lights on its ceiling, all the same distance apart, which is not the distance of the beat.
  const TILES = tune(`
    C#6:2 r:4 A5:2 r:4 F#5:2 r:2 | r:2 C#5:2 r:4 F#5:2 r:6 | D6:2 r:4 A5:2 r:4 F#5:2 r:2  | r:2 D5:2 r:4 F#5:2 r:6 |
    D6:2 r:4 B5:2 r:4 F#5:2 r:2  | r:2 D5:2 r:4 F#5:2 r:6  | C#6:2 r:4 B5:2 r:4 G#5:2 r:2 | r:2 C#5:2 r:4 F5:2 r:6 `);
  const PASS = tune('r:4 F#5:12 | G#5:14 r:2 | r:4 E5:4 C#6:8 | B5:12 r:4');
  const RAMP = tune('B4:4 F#5:12 | C#5:4 G#5:12 | D5:4 A5:12 | E5:4 B5:12');

  const GROOVES = {
    cruise: kit({
      kick: '9...9...9...9... | 9...9...9...9...', clap: '....8.......8... | ....8.......8...', snare: '................ | ................', ghost: '...............3 | .......3......4.',
      hat:  '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.6.44', open: '..7...7...7...7. | ..7...7...7...7.', shaker: '4353435343534353 | 4353435343534353', ride: '................ | ................',
    }),
    swift: kit({
      kick: '9...9...9...9... | 9...9...9...9..6', clap: '....8.......8... | ....8.......8...', snare: '....6.......6... | ....6.......6...', ghost: '.......3........ | .......3......4.',
      hat:  '5.7.5.7.5.7.5.7. | 5.7.5.7.5.7.5.7.', open: '..7...7...7...7. | ..7...7...7...7.', shaker: '5354535453545354 | 5354535453545354', ride: '7...7...7...7... | 7...7...7...7...',
    }),
    skid: kit({
      kick: '9..9....9.9..... | 9..9....9..9..6.', snare: '....8.......8... | ....8.......8...', clap: '................ | ................', ghost: '.......4.......3 | ..3....4........',
      hat:  '7.557.557.557.55 | 7.557.557.557.55', open: '................ | ..............6.', shaker: '3.4.3.4.3.4.3.4. | 3.4.3.4.3.4.3.4.', ride: '................ | ................',
    }),
    // The road goes through the woods, and the machine is out of gear.
    coast: kit({
      kick: '8.....5...8..... | 8.....5...8..5..', rim: '....7.......7... | ....7.......7.4.', snare: '................ | ................', clap: '................ | ................', ghost: '................ | ................',
      hat:  '4.6.4.6.4.6.4.6. | 4.6.4.6.4.6.4.6.', open: '................ | ................', shaker: '3.3.3.3.3.3.3.3. | 3.3.3.3.3.3.3.3.', ride: '................ | ................',
    }),
    half: kit({ kick: '9.........6..... | 9.............6.', snare: '........8....... | ........8.......', clap: '................ | ................', hat: '4.5.4.5.4.5.4.5. | 4.5.4.5.4.5.4.5.', ghost: '................ | ................', shaker: '3.4.3.4.3.4.3.4. | 3.4.3.4.3.4.3.4.' }),
    rest: kit({ kick: '7...7...7...7... | 7...7...7...7...', rim: '....5.......5... | ....5.......5...', hat: '..5...5...5...5. | ..5...5...5...5.' }),
  };
  const FILLS = [
    kit({ kick: '9...9...9.......', clap: '....8.......8.88', snare: '..............8.', open: '..7...7.........' }), kit({ kick: '9...9...........', clap: '....8...8.8.8.8.', snare: '............7.7.', open: '..7.............' }),
    kit({ kick: '9...9...9...9.9.', snare: '....7...7.7.7777', clap: '....8...........', open: '..7...7.........' }),
  ];

  const low = [note('E1'), note('D3')];
  const PARTS = {
    motor:  { on: 'piston', low, vel: 1, tail: -0.02, release: 0.018, bars: walk('RRRRRRRRRRRRRRRR | RRRRRRRRRRRRRR8R | RRRRRRRRRRRRRRRR | RRRRRRRR8RRR7R8R') },
    leap:   { on: 'piston', low, vel: 1, tail: -0.02, release: 0.018, bars: walk('RR8RRR8RRR8RRR8R | RR8RRR8RRR8RRRnn') },
    gravel: { on: 'piston', low, vel: 1, tail: -0.01, release: 0.018, bars: walk('R.RR.8.R.RR.7.8. | R.RR.8.R.R.5.7.n | R.RR.8.R.RR.7.8. | R.RR.8.8.7.5.3.n') },
    idle:   { on: 'piston', low, vel: 0.7, tail: -0.02, release: 0.018, bars: walk('R.R.R.R.R.R.R.R.') },
    roll:   { on: 'saw', low: [low[0], note('C#3')], vel: 0.9, release: 0.08, bars: walk('R-----8---R-5-.. | R-----8---5---n-') },
    long:   { on: 'saw', low: [low[0], note('C#3')], vel: 0.85, release: 0.15, bars: walk('R-------------..') },
    mist:   { on: 'haze', chord: true, vel: 0.85, release: 0.12, bars: strum('7---------------') },
    flick:  { on: 'poly', chord: true, vel: 0.8, need: 0.3, bars: strum('7..6..7..6..7.6. | ..7..6..7..6..7. | 7..6..7..6..7.6. | ..7..6..7.7.7.7.') },
    honk:   { on: 'poly', chord: true, vel: 0.9, need: 0, bars: strum('8..8..8...8..8.. | 8..8..8...8.8.8. | 8..8..8...8..8.. | 8.8.8..8..8.8.88') },
    dabs:   { on: 'poly', chord: true, vel: 0.7, need: 0, bars: strum('7.....6......... | 7.....6.....5...') },
    lamps:  { on: 'blip', from: note('F#4'), vel: 0.6, need: 0.62, sway: 0.6, release: 0.025, bars: pick('0.2.3.1.2.4.3.1. | 0.2.3.1.4.5.3.2.') },
    // Both blinkers on.
    hazard: { on: 'blip', from: note('F#4'), vel: 0.6, need: 0, sway: 0, bars: pick('2...0...2...0...') },
  };
  const need = { ...NODRUMS, clap: NEVER, shaker: NEVER, pass: NEVER, lamps: NEVER };
  const skid = (score, o) => ({ score, on: 'skid', vel: 0.85, ...o }), blip = (score, o) => ({ score, on: 'blip', vel: 0.8, ...o });
  const road = list('F#m F#m B B D D C#s C#');
  const SECTIONS = {
    title: { chords: road, parts: list('idle mist'), need, takes: [[skid(BENDS, { vel: 0.7 })], [blip(BENDS, { vel: 1.2 }), skid(BENDS, { from: 64, vel: 0.5 })]], lanes: { riff: Array(9).fill(420) }, then: 'title' },
    intro: { chords: list('F#m F#m B B'), groove: 'cruise', parts: list('motor mist'), need: { ...need, hat: 0, kick: 0.1, open: 0.2 }, takes: [[skid(BENDS, { to: 60, vel: 0.65 })]], lanes: { drum: [900, 1500, 4000, 9000, 16000], riff: [220, 380, 700, 1500, 4000] }, then: 'build' },
    dropin: { chords: list('D C#'), groove: 'cruise', parts: list('motor mist'), need: { ...need, hat: 0, kick: 0.1, open: 0.2 }, takes: [[skid(BENDS, { from: 80, to: 96, at: -80, vel: 0.75 }), skid(BENDS, { from: 112, at: -96, vel: 0.75 })]], lanes: { drum: [900, 3000, 12000], riff: [300, 900, 3000] }, then: 'build' },
    build: { chords: list('D E C#'), groove: 'swift', parts: list('leap mist lamps'), need: { hat: 0, kick: 0, clap: 0.1, snare: NEVER, shaker: 0, lamps: 0, open: NEVER, pass: NEVER }, takes: [[]], lanes: { drum: [2000, 5000, 10000, 18000], riff: [500, 1200, 3000, 9000] }, gap: true, riser: 2, then: null },
    fall: { chords: road, groove: 'cruise', parts: list('motor mist flick lamps'), drop: true, takes: [[skid(BENDS)], [skid(BENDS), blip(BENDS, { vel: 0.5 })], [skid(BENDS, { to: 64, down: 12, vel: 1 }), blip(LANE, { to: 64 }), skid(BENDS, { from: 64 })]] },
    sunrise: { chords: list('D C#m Bm A Bm E C#s C#'), groove: 'swift', parts: list('leap mist flick lamps'), drop: true, takes: [[skid(ONCOMING, { vel: 0.75 })], [skid(ONCOMING, { vel: 0.75 }), blip(ONCOMING, { down: 12, vel: 0.6 })], [skid(ONCOMING, { to: 64, down: 12, vel: 0.95 }), skid(ONCOMING, { from: 64, vel: 0.75 })]] },
    couloir: { chords: list('F#m F#m G F#m Bm Bm G C#'), groove: 'skid', parts: list('gravel mist'), drop: true, dark: true, takes: [[skid(ICE, { vel: 0.7 })], [blip(RUTS, { vel: 1.3 }), skid(ICE, { from: 64, vel: 0.6 })], [skid(RUTS, { down: 12, vel: 0.9 })]] },
    glades: { chords: list('Bm A D E Bm A C#s C#'), groove: 'coast', parts: list('roll mist dabs'), drop: true, takes: [[blip(STUDS, { vel: 1.4 })], [blip(STUDS, { vel: 1.3 }), skid(MIRROR, { vel: 0.55 })], [skid(MIRROR, { vel: 0.7 }), blip(STUDS, { from: 64, vel: 1.2 })]] },
    gully: { chords: list('F#m F#m D D G G C#s C#'), groove: 'cruise', parts: list('motor honk'), drop: true, takes: [[skid(HORN)], [blip(HORN, { to: 64, vel: 1.5 }), skid(HORN, { from: 64 }), skid(HORN, { at: 8, to: 56, vel: 0.35 })], [blip(TILES, { vel: 1.4 }), skid(HORN, { from: 64, down: 12, vel: 0.8 })]], lanes: { drum: [18000, 1100, 900, 900, 900, 1200, 2400, 7000, 18000], riff: [4000, 700, 600, 600, 600, 800, 1500, 4000, 12000] } },
    open: { chords: list('D E F#m A'), groove: 'half', parts: list('long mist dabs'), takes: [[skid(PASS, { vel: 0.65 })], [blip(STUDS, { from: 32, to: 64, at: -32, vel: 0.5 }), blip(STUDS, { from: 80, to: 96, at: -48, vel: 0.5 }), blip(STUDS, { from: 16, to: 32, at: 32, vel: 0.5 })]] },
    climb: { chords: list('Bm C#m D E'), groove: 'swift', parts: list('leap mist lamps'), need: { lamps: 0 }, riser: 2, takes: [[skid(RAMP)]] },
    glory: { chords: road, groove: 'swift', parts: list('leap mist flick lamps'), drop: true, need: { more: 0, clap: 0, lamps: 0.2, flick: 0 }, takes: [[skid(BENDS), skid(BENDS, { up: 12, vel: 0.28, need: 'more' }), blip(BENDS, { vel: 0.6 })]] },
    snowed: { chords: list('F#m D'), parts: list('mist hazard'), need, takes: [[]], then: 'snowed' },
    dig: { chords: list('D C#'), groove: 'swift', parts: list('motor mist'), need: { kick: 0, hat: 0, snare: NEVER, clap: 0, open: NEVER, pass: NEVER }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [200, 700, 5000] }, gap: true, then: null },
    summit: { chords: list('A'), parts: list('long mist dabs'), need, takes: [[]], then: 'results' },
    results: { chords: list('A A F#m F#m D D E E'), groove: 'rest', parts: list('long mist dabs'), need: { ...need, hat: 0, kick: 0, rim: 0 }, takes: [[skid(PARKED, { vel: 0.6 })], [blip(PARKED, { vel: 1.1 })]], then: 'results' },
  };

  return {
    ...band, BAND: 'groomer', BPM: 122, SHIFT: -5, HOME: 'F#m', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, LANES: ['clap', 'shaker', 'pass'],
    NUDGE: kit({ clap: '....8.......8..6', pass: '......7.........' }),
    NEED: { ...band.NEED, clap: 0.12, snare: 0.14, open: 0.25, shaker: 0.6, ride: 0.75, pass: 0.2 },
    BARE: true, PUMP: 1, ECHO: 3, GAIN: 0,
    HOW: { skid: { hold: 1, release: 0.05, glide: 0.11 }, blip: { hold: 1, release: 0.05 } },
    FADER: { impact: -11, crash: -18 },
    DESK: {
      ...Object.fromEntries(list('kick snare ghost rim hat open ride shaker').map((k) => [k, band.DESK[k]])),
      clap: [-9, 'drums', -14, 0], piston: [-7, 'riffBass', 0, 0], saw: [-13, 'riffBass', 0, 0], poly: [-7, 'riff', -14, -11], haze: [-10, 'pad', -14, 0], blip: [-10, 'riff', -14, -9], skid: [-12, 'tape', -13, -12], pass: [-15, 'tape', -12, 0],
    },
    RECIPES: {
      ...Object.fromEntries(list('kick snare clap hat open shaker blip saw').map((k) => [k, band.RECIPES[k]])),
      // One turn of the engine.
      piston: pitched([31, 36, 41, 46], 0.4, (p, f) => {
        const out = p.lp([[0, 900], [0.006, 4200], [0.07, 1900], [0.2, 850], [0.38, 400]], 3.4, p.drive(1.8, p.peak(520, 0.8, 5)));
        p.osc('sawtooth', f, [[0, 0], [0.003, 0.6], [0.14, 0.34], [0.38, 0]], out); p.osc('square', f, [[0, 0], [0.003, 0.24], [0.14, 0.12], [0.38, 0]], out, 9);
        p.osc('sine', f, [[0, 0], [0.004, 0.2], [0.16, 0.14], [0.38, 0]]);
      }),
      // Hollow, nearly without edges, and never quite where it was: it slides from note to note, and shakes only when it has stayed on one for a while.
      skid: pitched([55, 60, 65, 70, 75, 80, 85, 90], 2.3, (p, f) => {
        const out = p.lp([[0, f * 2.5], [0.05, Math.min(7000, f * 9)], [0.5, Math.min(5200, f * 6)], [2.3, Math.min(4200, f * 4.5)]], 1), a = (v) => [[0, 0], [0.012, v], [0.25, v * 0.88], [2.2, v * 0.8], [2.3, 0]];
        const all = [p.osc('square', f, a(0.46), out, -2), p.osc('sawtooth', f, a(0.16), out, 7), p.osc('triangle', f, a(0.1), out, -9)];
        for (const o of all) p.osc('sine', 5.2, [[0, 0.0001], [0.34, 0.0001], [0.8, 11], [2.3, 13]], o.detune);
      }),
      poly: { strum: true, len: 0.6, ch: 2, make(p, c) {
        for (const side of [-0.6, 0.6]) {
          const out = p.lp([[0, 3400], [0.12, 1200], [0.58, 500]], 1.6, p.hp(190, 0.5, p.pan(side)));
          c.pad.slice(1).forEach((m, i) => p.osc(i % 2 ? 'square' : 'sawtooth', hz(m), [[0, 0], [0.004, 0.2], [0.16, 0.1], [0.58, 0]], out, side * 9 + i * 2));
        }
      } },
      // What the lamps light up when there is nothing in front of them.
      haze: { strum: true, len: 2.4, ch: 2, make(p, c) {
        for (const side of [-0.8, 0.8]) {
          const out = p.lp([[0, 900], [0.5, 2200], [2.4, 1500]], 0.6, p.hp(170, 0.5, p.pan(side)));
          c.pad.forEach((m, i) => { for (const d of [-8, 6]) p.osc('sawtooth', hz(m), [[0, 0], [0.09, 0.11], [2.1, 0.1], [2.38, 0]], out, d + side * 4 + i * 1.5); });
          p.osc('triangle', hz(c.pad.at(-1) + 12), [[0, 0], [0.3, 0.05], [2.1, 0.05], [2.38, 0]], out, side * 6);
        }
      } },
      // Another car, from the left to the right, and lower when it has gone by.
      pass: { variants: 2, ...shot(1.7, (p) => {
        const f = [[0, 950], [0.7, 900], [0.95, 620], [1.7, 540]], hum = [[0, 132], [0.7, 130], [0.95, 104], [1.7, 100]];
        for (const [side, a] of [[-0.8, [[0, 0], [0.6, 0.9], [1.1, 0.12], [1.68, 0]]], [0.8, [[0, 0], [0.6, 0.12], [0.95, 0.9], [1.68, 0]]]]) { const out = p.pan(side); p.noise(a, p.bp(f, 0.7, out), 'pink'); p.osc('sawtooth', hum, a.map(([t, x]) => [t, x * 0.1]), p.lp(700, 0.5, out)); }
      }, 2) },
    },
  };
};
