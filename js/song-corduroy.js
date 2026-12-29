// Moon on Corduroy: the slope is done, the machine is parked, and nobody has been on it yet. Night Groomer's band, half asleep. E major, 90.
import groomer from './song-groomer.js';

export default (words) => {
  const { note, hz, chord, tune, kit, list, NEVER, NODRUMS, shot, pitched, strum, walk, pick } = words, band = groomer(words);
  // Wide ones, all with E or B in them, so that the bells can say the same thing over most of them.
  const CHORDS = {
    E:     chord('E1',  'B3 D#4 F#4 G#4 B4'),        // Emaj9
    C:     chord('C2',  'B3 E4 F#4 G4 B4'),          // Cmaj7#11: the same slope when a cloud has gone by
    A:     chord('A1',  'A3 C#4 E4 G#4 B4'),         // Amaj9
    Am:    chord('A1',  'A3 C4 E4 F#4 B4'),          // Am6/9
    'F#m': chord('F#1', 'A3 C#4 E4 G#4 C#5'),        // F#m9
    B:     chord('B1',  'B3 C#4 E4 F#4 B4'),         // B(9)sus4
    B7:    chord('B1',  'A3 C#4 D#4 F#4 B4'),        // B9
    'C#m': chord('C#2', 'B3 D#4 E4 G#4 B4'),         // C#m9
    'G#m': chord('G#1', 'B3 D#4 F#4 G#4 B4'),        // G#m7
    G7:    chord('G#1', 'G#3 C4 D#4 F#4 C5'),        // G#7: something moved between the trees
  };

  // An octave up and down again by the wide steps: the same four bells, whatever the light does. Only the answer to them changes, and later on they climb.
  const STRIPES = tune(`
    B4:2 B5:4 F#5:2 E5:8  | r:4 F#5:2 A5:2 G#5:8 | B4:2 B5:4 F#5:2 E5:8  | r:4 F#5:2 A5:2 G5:8  |
    C#5:2 C#6:4 B5:2 E5:8 | r:4 F#5:2 B5:2 A5:8  | E5:2 E6:4 C#6:2 A5:8  | r:4 B5:2 C#6:2 D#6:8 `);
  const RISING = tune(`
    C#6:8 B5:4 G#5:4 | F#5:12 r:4 | B5:8 G#5:4 F#5:4 | E5:12 r:4 | A5:8 B5:4 C#6:4 | D#6:12 r:4 | E6:8 B5:8 | C#6:4 B5:4 F#5:8 `);
  const FLAKES = tune(`
    E6:2 B5:2 G#5:2 r:2 F#5:2 B5:2 r:4  | D#6:2 B5:2 F#5:2 r:2 E5:2 F#5:2 r:4 | C#6:2 A5:2 E5:2 r:2 F#5:2 A5:2 r:4 | B5:2 G#5:2 E5:2 r:2 F#5:4 r:4  |
    C#6:2 G#5:2 E5:2 r:2 D#5:2 G#5:2 r:4 | B5:2 G#5:2 D#5:2 r:2 E5:2 G#5:2 r:4 | A5:2 E5:2 C#5:2 r:2 E5:2 F#5:2 G#5:4 | F#5:2 D#5:2 B4:2 r:2 F#5:8 `);
  const TOLL = tune('C#5:16 | G#4:8 B4:8 | C5:16 | A4:8 E4:8 | C#5:16 | F#4:8 A4:8 | D#5:16 | C5:12 r:4');
  // Somebody shouts across the valley, and the valley takes its time.
  const VALLEY = tune('F#5:2 B5:4 G#5:6 r:4 | r:16 | F#5:2 B5:4 G5:6 r:4 | r:16 | G#5:2 C#6:4 A5:6 r:4 | r:16 | F#5:2 C6:4 A5:8 r:2 | F#5:2 B5:4 D#6:8 r:2');
  const REPLY = tune('r:16 | r:4 F#5:2 B5:4 G#5:6 | r:16 | r:4 F#5:2 B5:4 G5:6 | r:16 | r:4 G#5:2 C#6:4 A5:6 | r:16 | r:8 D#5:2 F#5:2 B5:4');
  const LAMPS = tune('B5:12 G#5:4 | F#5:16 | C#6:12 A5:4 | B5:16');
  const LADDER = tune('A4:2 A5:4 B5:2 C#6:8 | A4:2 A5:4 B5:2 C6:8 | B4:2 B5:4 D#6:2 E6:8 | D#5:2 D#6:4 C#6:2 D#6:8');
  const PARKED = tune(`
    B4:4 B5:8 F#5:4 | E5:12 r:4 | F#5:4 A5:4 G#5:8 | E5:12 r:4 | C#5:4 C#6:8 B5:4 | E5:12 r:4 | F#5:4 A5:4 C#6:8 | B5:12 r:4 `);

  const GROOVES = {
    moon: kit({
      kick: '9.........5..... | 9.....6.......4.', slam: '........9....... | ........9.......', snare: '................ | ................', ghost: '......2......... | .............3..',
      hat:  '6...4...6...4... | 6...4...6...4.4.', shaker: '3.4.3.4.3.4.3.4. | 3.4.3.4.3.4.343.', ride: '7.......5....... | 7.......5...5...', high: '................ | ................', mid: '................ | ..............6.', low: '................ | ...............7', open: '................ | ................',
    }),
    // Something large walks past behind the trees.
    giant: kit({
      kick: '9..........7.... | 9..........7....', slam: '........9....... | ........9.......', low: '......7......... | ......7.....7...', mid: '.............6.. | ..........6...6.', high: '................ | ................', snare: '................ | ................',
      hat:  '5.5.5.5.5.5.5.5. | 5.5.5.5.5.5.5.5.', shaker: '4.4.4.4.4.4.4.4. | 4.4.4.4.4.4.4.4.', ride: '................ | ................', ghost: '................ | ................', open: '................ | ..............5.',
    }),
    flakes: kit({
      kick: '7.........4..... | 7.........4...3.', rim: '........6....... | ........6.....3.', slam: '................ | ................', snare: '................ | ................', hat: '4.3.5.3.4.3.5.3. | 4.3.5.3.4.3.5.33',
      shaker: '2.3.2.3.2.3.2.3. | 2.3.2.3.2.3.2.3.', ghost: '................ | ................', ride: '................ | ................', high: '................ | ................', mid: '................ | ................', low: '................ | ................', open: '................ | ................',
    }),
    wide: kit({
      kick: '9.......5.9..... | 9.......5.9...6.', slam: '....8.......9... | ....8.......9...', snare: '................ | ................', ghost: '.......2.......2 | .......2..2.....', hat: '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.6.44', ride: '7...7...7...7... | 7...7...7...7...',
      shaker: '4343434343434343 | 4343434343434343', high: '................ | ................', mid: '................ | ..............6.', low: '................ | ...............7', open: '..............5. | ................',
    }),
    half: kit({ kick: '8............... | 8.........4.....', slam: '................ | ........7.......', hat: '4...3...4...3... | 4...3...4...3...', shaker: '2.3.2.3.2.3.2.3. | 2.3.2.3.2.3.2.3.' }),
    rest: kit({ kick: '6............... | 6.........3.....', rim: '........5....... | ........5.......', hat: '4...3...4...3... | 4...3...4...3...' }),
  };
  const FILLS = [
    kit({ kick: '9.........5.....', slam: '........9.......', high: '..........7.7...', mid: '............7.7.', low: '..............79' }), kit({ kick: '9...............', slam: '........9.......', low: '..........8..8.8', hat: '6...4...........' }),
    kit({ kick: '9.........9...9.', slam: '........9...8.9.', high: '...............6' }),
  ];

  const low = [note('E1'), note('D#2')];
  const PARTS = {
    veil:   { on: 'veil', chord: true, vel: 0.85, release: 0.35, bars: strum('7---------------') },
    keel:   { on: 'deep', low, vel: 1, release: 0.12, bars: walk('R---------5---R- | R-----5-----n---') },
    tread:  { on: 'deep', low, vel: 1, release: 0.06, bars: walk('R-----R-..5-R-.. | R-----R-..5-3-n-') },
    stride: { on: 'deep', low, vel: 1, release: 0.06, bars: walk('R---R---5---8--- | R---R---5---3-n-') },
    under:  { on: 'deep', low, vel: 0.75, release: 0.3, bars: walk('R---------------') },
    twinkle: { on: 'toll', from: note('B5'), vel: 0.2, need: 0.4, sway: 0.7, bars: pick('..0...2...1..... | ....3...1...2...') },
    ripple: { on: 'blip', from: note('G#4'), vel: 0.5, need: 0.62, sway: 0.6, bars: pick('0.1.2.3.4.3.2.1. | 0.1.2.4.5.4.2.1.') },
  };
  const need = { ...NODRUMS, slam: NEVER, clap: NEVER, shaker: NEVER, high: NEVER, mid: NEVER, low: NEVER, twinkle: NEVER, ripple: NEVER };
  const toll = (score, o) => ({ score, on: 'toll', vel: 0.8, ...o }), airy = (score, o) => ({ score, on: 'airy', vel: 0.7, ...o });
  const round = list('E E C C A A F#m B7');
  const SECTIONS = {
    title: { chords: round, parts: list('veil under'), need, takes: [[toll(STRIPES)], [airy(STRIPES, { vel: 0.5 }), toll(STRIPES, { from: 64 })]], loud: 0.72, then: 'title' },
    intro: { chords: list('E E C C'), groove: 'moon', parts: list('veil keel'), need: { ...need, hat: 0, kick: 0.05, slam: 0.05 }, takes: [[toll(STRIPES, { to: 64 })]], lanes: { drum: [500, 900, 2000, 5000, 14000], riff: [700, 1200, 2200, 4000, 9000] }, then: 'build' },
    dropin: { chords: list('A B7'), groove: 'moon', parts: list('veil keel'), need: { ...need, hat: 0, kick: 0.05, slam: 0.05 }, takes: [[toll(STRIPES, { from: 64, to: 80, at: -64 }), toll(STRIPES, { from: 112, at: -96 })]], lanes: { drum: [700, 2500, 12000], riff: [900, 2200, 9000] }, then: 'build' },
    build: { chords: list('Am B7'), groove: 'giant', parts: list('veil keel ripple'), need: { hat: 0, kick: 0, slam: NEVER, low: 0, mid: 0, high: 0, shaker: 0, snare: NEVER, ripple: 0, twinkle: NEVER }, takes: [[]], lanes: { drum: [2500, 7000, 18000], riff: [1500, 4000, 14000] }, gap: true, riser: 2, then: null },
    fall: { chords: round, groove: 'moon', parts: list('veil keel ripple'), drop: true, takes: [[toll(STRIPES)], [toll(STRIPES), airy(STRIPES, { down: 12, vel: 0.5 })], [airy(STRIPES, { to: 64 }), toll(STRIPES, { from: 64 })]] },
    sunrise: { chords: list('A B7 G#m C#m F#m G#m C B'), groove: 'wide', parts: list('veil stride twinkle ripple'), drop: true, takes: [[airy(RISING)], [airy(RISING), toll(RISING, { down: 12, vel: 0.5 })], [toll(RISING, { to: 64 }), airy(RISING, { from: 64 })]] },
    couloir: { chords: list('C#m C#m Am Am F#m F#m G7 G7'), groove: 'giant', parts: list('veil tread'), drop: true, dark: true, takes: [[toll(TOLL, { vel: 1 })], [airy(TOLL, { vel: 0.8 }), toll(TOLL, { up: 12, vel: 0.35 })], [toll(TOLL, { to: 64 }), airy(TOLL, { from: 64, up: 12, vel: 0.5 })]] },
    glades: { chords: list('E B A E C#m G#m A B7'), groove: 'flakes', parts: list('keel twinkle'), drop: true, takes: [[toll(FLAKES)], [toll(FLAKES), airy(TOP(), { vel: 0.45 })], [toll(FLAKES, { from: 64 }), airy(TOP(), { vel: 0.6 })]] },
    gully: { chords: list('E E C C A A Am B7'), groove: 'giant', parts: list('veil tread twinkle'), drop: true, takes: [[airy(VALLEY), toll(REPLY, { vel: 0.5 })], [toll(VALLEY), airy(REPLY, { vel: 0.6 })]] },
    open: { chords: list('E C A Am'), groove: 'half', parts: list('veil under twinkle'), takes: [[toll(LAMPS, { vel: 0.6 })], []] },
    climb: { chords: list('A Am E B7'), groove: 'wide', parts: list('veil stride ripple'), need: { ripple: 0 }, riser: 2, takes: [[toll(LADDER), airy(LADDER, { vel: 0.5 })]] },
    glory: { chords: round, groove: 'wide', parts: list('veil stride ripple twinkle'), drop: true, need: { more: 0, ripple: 0.2, twinkle: 0 }, takes: [[toll(STRIPES), airy(STRIPES, { vel: 0.55 }), toll(STRIPES, { down: 12, vel: 0.4 })]] },
    snowed: { chords: list('C#m Am'), parts: list('veil'), need, takes: [[]], loud: 0.9, lanes: { riff: [500, 800, 1200] }, then: 'snowed' },
    dig: { chords: list('A B7'), groove: 'giant', parts: list('veil keel'), need: { kick: 0, hat: 0, low: 0, mid: 0, snare: NEVER, slam: NEVER }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [700, 2000, 9000] }, gap: true, then: null },
    summit: { chords: list('E'), parts: list('veil under'), need, takes: [[]], then: 'results' },
    results: { chords: list('E E A A C#m A F#m B'), groove: 'rest', parts: list('veil under twinkle'), need: { ...need, hat: 0, kick: 0, rim: 0, twinkle: 0 }, takes: [[airy(PARKED, { vel: 0.6 })], [toll(PARKED, { vel: 0.7 })]], then: 'results' },
  };
  // One long line over the flakes.
  function TOP() { return tune('G#4:16 | F#4:16 | E4:16 | G#4:16 | G#4:16 | F#4:12 D#4:4 | E4:8 C#4:8 | D#4:16'); }

  return {
    ...band, BAND: 'groomer', BPM: 90, SHIFT: 2, HOME: 'E', CHORDS, SECTIONS, GROOVES, FILLS, PARTS, LANES: ['slam', 'shaker', 'high', 'mid', 'low'], RIPE: [2, 8], TURN: 2,
    NUDGE: kit({ slam: '........9.......', kick: '9.........5...6.', low: '..............6.' }), BARE: true,
    NEED: { ...band.NEED, slam: 0.12, hat: 0.08, shaker: 0.45, ghost: 0.35, ride: 0.72, high: 0.2, mid: 0.2, low: 0.2 },
    PUMP: 0.6, ECHO: 3, GAIN: 0.7, WOW: [0.0008, 0.4],
    HOW: { toll: { hold: 2.2, release: 0.35 }, airy: { hold: 1, release: 0.14, glide: 0.07 } },
    FADER: { impact: -10, crash: -17 },
    DESK: {
      ...Object.fromEntries(list('snare ghost rim open ride').map((k) => [k, band.DESK[k]])),
      kick: [-8.5, 'drums', -20, 0], slam: [-7, 'drums', -12, 0], deep: [-13, 'riffBass', 0, 0], veil: [-6.5, 'riff', -13, 0], toll: [-9, 'tape', -9, -10], airy: [-11, 'tape', -9, -14], blip: [-10, 'riff', -12, -9], hat: [-8, 'drums', -20, 0], shaker: [-13, 'drums', 0, 0], high: [-11, 'drums', -10, 0], mid: [-11, 'drums', -10, 0], low: [-10, 'drums', -10, 0],
    },
    RECIPES: {
      ...Object.fromEntries(list('kick snare hat open shaker blip high mid low').map((k) => [k, band.RECIPES[k]])),
      // Large bells, struck with something soft.
      toll: pitched([52, 59, 66, 73, 80, 87], 3.6, (p, f) => {
        p.fm(f, 3.5, [[0, 1.5], [0.3, 0.6], [3.5, 0.06]], [[0, 0], [0.004, 0.5], [0.9, 0.2], [3.58, 0]]); p.fm(f * 1.0017, 1, [[0, 0.7], [0.5, 0.25], [3.5, 0.05]], [[0, 0], [0.006, 0.34], [1.2, 0.16], [3.58, 0]]);
        p.osc('sine', f * 2.756, [[0, 0], [0.002, 0.1], [0.7, 0]]);
      }),
      // As wide as the slope: every note once on the left and once on the right, and neither quite in tune with the other.
      veil: { strum: true, len: 3.3, ch: 2, make(p, c) {
        for (const side of [-0.85, 0.85]) {
          const out = p.lp([[0, 420], [0.55, 1900], [1.6, 1500], [3.3, 900]], 0.7, p.hp(150, 0.5, p.pan(side)));
          c.pad.forEach((m, i) => { for (const d of [-6, 7]) p.osc('sawtooth', hz(m), [[0, 0], [0.22 + i * 0.05, 0.12], [2.7, 0.09], [3.28, 0]], out, d + side * 5 + i); });
          p.osc('triangle', hz(c.pad.at(-1) + 12), [[0, 0], [0.7, 0.07], [2.7, 0.05], [3.28, 0]], out, side * 8);
        }
      } },
      deep: pitched([28, 33, 38, 43], 2.8, (p, f) => {
        const a = (v) => [[0, 0], [0.012, v], [0.5, v * 0.85], [2.7, v * 0.6], [2.8, 0]], out = p.lp([[0, 500], [0.02, 1500], [0.4, 760], [2.8, 460]], 1.4, p.drive(1.6, p.peak(190, 0.7, 6)));
        p.osc('sawtooth', f, a(0.6), out); p.osc('sawtooth', f, a(0.13), out, 5);
      }),
      // Hardly there: a tone, some breath, and no beginning.
      airy: pitched([52, 59, 66, 73, 80, 87], 3, (p, f) => {
        const a = (v) => [[0, 0], [0.09, v], [0.5, v], [2.7, v * 0.8], [3, 0]], out = p.lp(Math.min(5200, f * 6), 0.5);
        const all = [p.osc('triangle', f, a(0.6), out, -3), p.osc('sawtooth', f, a(0.1), out, 5), p.osc('sine', f * 2, a(0.12), out, 3)];
        for (const o of all) p.osc('sine', 4.8, [[0, 0.0001], [0.4, 0.0001], [1, 10], [3, 12]], o.detune); p.noise(a(0.3), p.bp(f * 2, 2.5, out), 'pink');
      }),
      // The barn door again, but the barn is the whole valley, and it is shut a good deal later.
      slam: { variants: 2, ...shot(0.75, (p) => {
        const gate = p.amp([[0, 1], [0.46, 0.75], [0.54, 0]], p.hp(120, 0.6)), bus = p.drive(1.8, gate);
        p.osc('triangle', [[0, 260], [0.025, 172], [0.25, 150]], [[0, 0], [0.001, 1], [0.2, 0]], bus); p.noise([[0, 0], [0.001, 1.5], [0.06, 0.5], [0.24, 0]], p.hp(700, 0.5, p.lp(7000, 0.4, bus)), 'pink');
        p.noise([[0, 0], [0.002, 0.9], [0.08, 0]], p.lp(5200, 0.4, p.room(4, p.amp(26, gate))), 'pink');
      }, 2) },
    },
  };
};
