// The band of Whumpf, 107.3. Bass drums so long that they carry the bass line, claps and snares in three sizes, hats that roll, cold bells,
// a bass with something to say, and brass. A song takes the instruments it plays and leaves the rest in the van: `band(words, 'long clap')`.
import { string } from './strings.js';

export default ({ shot, loop, pitched, choir }, only) => {
  // ---- Bass drums ----
  // One sine, pressed twice: gently for the floor, and flat for a band of overtones above it. A phone cannot play the note itself, but the
  // ear works it out from those. `pitch` says where it goes once the stick has left the skin, as [seconds, times the note].
  const press = (p, k, lean, to) => p.shaper((x) => Math.tanh(k * x + lean) - Math.tanh(lean), to, 1, '4x');
  const skin = (len, pitch) => (p, f) => {
    const out = p.hp(26, 0.6, p.amp([[0, 1], [0.08, 0.86], [len * 0.75, 0.5], [len, 0]])), stick = p.amp(1, press(p, 2.6, 0.5, p.lp(900, 0.5, out))), at = pitch[0][1];
    stick.connect(press(p, 9, 1.3, p.hp(210, 0.7, p.lp(620, 0.6, p.lp(1500, 0.5, p.amp(0.8, out))))));
    p.osc('sine', [[0, f * at * 5], [0.01, f * at * 2.1], [0.04, f * at], ...pitch.map(([t, k]) => [t, f * k])], [[0, 0], [0.002, 1], [0.5, 0.86], [len * 0.8, 0.5], [len, 0]], stick);
    p.noise([[0, 0], [0.0008, 0.35], [0.014, 0]], p.bp(1900, 0.7, out), 'pink');
  };

  // ---- Hats ----
  const tick = (p, v, out, size = 1) => {
    p.metal(410 * size, [[0, 0], [0.0008, 0.7 * v], [0.034, 0]], out);
    p.noise([[0, 0], [0.0008, 0.9 * v], [0.009, 0.3 * v], [0.042, 0]], out);
  };
  // Finer than the score can write, so every roll is recorded in one piece, at the tempo of one song: `n` ticks in `steps` sixteenths,
  // from one loudness to another, up or down in size, and from one side of the room to the other.
  const roll = (bpm, n, steps, [v0, v1], [s0, s1], side) => shot(steps * 15 / bpm + 0.03, (p) => {
    for (let i = 0; i < n; i++) { const x = i / (n - 1); p.at = i * steps * 15 / bpm / n; tick(p, v0 + (v1 - v0) * x, p.hp(6900, 0.8, p.lp(12500, 0.4, p.pan(side * (2 * x - 1)))), s0 * (s1 / s0) ** x); }
    p.at = 0;
  }, 2);

  // ---- The bass that talks ----
  // What makes a buzz a vowel is where it is loud: three places, and the mouth moves them. Each word is a path through these, given as
  // [how far through the word, vowel, how far open], at the tempo of the second song, with a plain sine under it that says nothing.
  const MOUTH = { m: [250, 640, 2200], u: [310, 780, 2250], o: [470, 880, 2400], a: [780, 1280, 2600], e: [520, 1850, 2700], i: [290, 2250, 3000] };
  const say = (steps, path, bend) => ({ ...pitched([30, 32, 34, 36, 38, 40], steps * 15 / 134 + 0.02, (p, f) => {
    const len = steps * 15 / 134, at = (k) => path.map(([x, v]) => [x * len, MOUTH[v][k]]), open = (k, more = 0) => path.map(([x, , a]) => [x * len, k * a ** (1 + more)]), pitch = (bend || [[0, 1]]).map(([x, k]) => [x * len, k]);
    const out = p.amp([[0, 0], [0.004, 1], [len - 0.03, 0.9], [len + 0.02, 0]]);
    p.osc('sine', pitch.map(([t, k]) => [t, f * k]), [[0, 0], [0.003, 0.62], [len, 0.55], [len + 0.02, 0]], out);
    for (const side of [-1, 1]) {
      const lips = p.hp(130, 0.7, p.lp(open(5400), 0.6, p.amp(open(1, 0.4), p.pan(side * 0.55, out)))), teeth = p.shaper((x) => Math.tanh(2.4 * x + 0.35) - 0.336, lips, 1, '4x');
      const throat = p.amp(1, p.bp(at(0), 5, p.amp(4, teeth))); throat.connect(p.bp(at(1), 7, p.amp(6, teeth))); throat.connect(p.bp(at(2), 8, p.amp(4.5, teeth)));
      for (const [type, k, v, cents] of [['sawtooth', 1, 0.5, 9], ['sawtooth', 2, 0.4, -6], ['square', 1, 0.18, -14]]) p.osc(type, pitch.map(([t, b]) => [t, f * k * b]), [[0, v], [len + 0.02, v]], throat, cents * side);
    }
  }), ch: 2 });
  // The same mouthful `n` times over.
  const again = (n, path) => [...Array(n).keys()].flatMap((i) => path.map(([x, v, a]) => [(i + x) / n, v, a]));

  // ---- Off an old record ----
  // A cheap sampler has only so many steps from silence to loud. Quiet things fall between them, and that is the dust.
  const grit = (p, steps, to) => p.shaper((x) => Math.round(Math.tanh(1.5 * x) * steps) / steps, to);

  const all = {
    long: [[-7, 'riffBass', 0, 0], pitched([29, 34, 39], 2.4, skin(2.4, [[0.06, 1], [2.4, 0.985]]))],
    // Holds its note for four sixteenths at 142 and then slides up an octave.
    rise: [[-7, 'riffBass', 0, 0], pitched([29, 34, 39], 1.4, skin(1.4, [[0.06, 1], [0.42, 1], [0.56, 2], [1.4, 2]]))],
    // Comes down from the octave above, like a boot into deep snow.
    dive: [[-7, 'riffBass', 0, 0], pitched([29, 34, 39], 1.6, skin(1.6, [[0.05, 2], [0.1, 1.9], [0.27, 1], [1.6, 0.985]]))],
    kick: [[-9.5, 'drums', 0, 0], shot(0.26, (p) => {
      const bus = p.drive(1.8);
      p.osc('sine', [[0, 760], [0.006, 240], [0.028, 104], [0.09, 62], [0.24, 48]], [[0, 0], [0.0008, 1], [0.05, 0.8], [0.12, 0.3], [0.24, 0]], bus);
      p.noise([[0, 0], [0.0005, 0.6], [0.006, 0.1], [0.016, 0]], p.bp(3600, 0.6, bus));
    })],

    // ---- What falls on the three ----
    // Eight hands, none of them quite together.
    clap: [[-7.5, 'drums', -15, 0], { variants: 2, ...shot(0.42, (p) => {
      for (const side of [-0.7, 0.7]) {
        const out = p.hp(700, 0.6, p.peak(1250, 1.1, 7, p.lp(8200, 0.4, p.pan(side))));
        for (const t of [0, 0.008, 0.0155]) { p.at = t + p.r() * 0.002; p.noise([[0, 0], [0.0006, 0.9 + 0.3 * p.r()], [0.009, 0]], out); }
        p.at = 0.023; p.noise([[0, 0], [0.001, 1], [0.05, 0.32], [0.17, 0.09], [0.37, 0]], out); p.at = 0;
      }
    }, 2) }],
    snare: [[-12, 'drums', -18, 0], { variants: 2, ...shot(0.24, (p) => {
      const bus = p.hp(150, 0.6, p.drive(1.8));
      p.osc('sine', [[0, 420], [0.01, 250], [0.1, 205]], [[0, 0], [0.0008, 0.9], [0.03, 0.4], [0.1, 0]], bus); p.osc('triangle', [[0, 620], [0.01, 390], [0.06, 345]], [[0, 0], [0.0008, 0.35], [0.05, 0]], bus);
      p.noise([[0, 0], [0.0008, 1.3], [0.014, 0.6], [0.08, 0.25], [0.22, 0]], p.hp(1700, 0.5, p.lp(10500, 0.4, bus)));
    }) }],
    rim: [[-12, 'drums', -12, -16], shot(0.12, (p) => {
      p.osc('triangle', [[0, 1320], [0.02, 1240]], [[0, 0], [0.001, 0.7], [0.04, 0]]); p.osc('sine', 430, [[0, 0], [0.001, 0.8], [0.06, 0]]); p.noise([[0, 0], [0.0006, 0.5], [0.014, 0]], p.bp(2300, 1));
    })],
    hat: [[-11.5, 'drums', 0, 0], { variants: 3, ...shot(0.06, (p) => { tick(p, 1, p.hp(6900, 0.8, p.lp(12500, 0.4)), p.r.range(0.96, 1.05)); }) }],
    open: [[-14, 'drums', -22, 0], shot(0.34, (p) => {
      const out = p.hp(6200, 0.7, p.lp(11500, 0.4)); p.metal(410, [[0, 0], [0.001, 0.6], [0.1, 0.35], [0.32, 0]], out); p.noise([[0, 0], [0.001, 0.8], [0.07, 0.35], [0.32, 0]], out);
    })],
    // The small change between the big ones, now on this side and now on that, for when it gets quick.
    tic: [[-16, 'drums', -20, 0], { variants: 4, ...shot(0.05, (p) => { tick(p, 0.8, p.hp(7600, 0.8, p.lp(12000, 0.4, p.pan(p.r.range(-0.7, 0.7)))), p.r.range(1.15, 1.35)); }, 2) }],
    tri142: [[-11.5, 'drums', 0, 0], roll(142, 3, 2, [0.75, 1], [1, 1], 0.35)], run142: [[-11, 'drums', 0, 0], roll(142, 8, 4, [0.45, 1], [0.92, 1.12], -0.6)], zip142: [[-12, 'drums', 0, 0], roll(142, 6, 2, [1, 0.5], [1.15, 0.8], 0.6)],

    // A snare with a car park round it, and the door of the car park.
    blast: [[-4.5, 'drums', -14, 0], { variants: 2, ...shot(1.15, (p) => {
      const mid = p.drive(2);
      p.osc('sine', [[0, 480], [0.012, 236], [0.2, 172]], [[0, 0], [0.0008, 0.7], [0.06, 0.4], [0.26, 0]], mid); p.osc('triangle', [[0, 700], [0.01, 372], [0.12, 330]], [[0, 0], [0.0008, 0.35], [0.12, 0]], mid);
      p.noise([[0, 0], [0.0006, 1.2], [0.012, 0.35], [0.06, 0]], p.bp(2600, 0.6, mid));
      for (const side of [-0.9, 0.9]) {
        const wall = p.hp(260, 0.6, p.lp([[0, 9000], [0.25, 5200], [1.1, 1500]], 0.4, p.pan(side)));
        p.noise([[0, 0], [0.002, 1], [0.05, 0.6], [0.36, 0.34], [0.44, 0.08], [1.1, 0]], wall); p.noise([[0, 0], [0.004, 1], [0.4, 0.5], [0.5, 0]], wall, 'pink');
      }
    }, 2) }],
    // Somebody clearing the steps next door.
    shovel: [[-11, 'drums', -12, -14], { variants: 2, ...shot(0.3, (p) => {
      const out = p.hp(900, 0.6, p.lp(7000, 0.5));
      for (const [f, a, d] of [[1130, 0.5, 0.24], [1790, 0.4, 0.16], [2710, 0.3, 0.12], [3920, 0.16, 0.08]]) p.osc('sine', f * p.r.range(0.98, 1.02), [[0, 0], [0.001, a], [d, 0]], out);
      p.noise([[0, 0], [0.0006, 0.5], [0.02, 0.16], [0.09, 0]], p.bp([[0, 5200], [0.09, 2600]], 0.8, out));
    }) }],
    // Eight sixteenths of snow on its way down a tin roof, and then it is down.
    shed: [[-10, 'drums', -14, 0], shot(1.75, (p) => {
      const T = 120 / 134;
      for (const side of [-0.6, 0.6]) {
        p.noise([[0, 0], [0.04, 0.015], [T - 0.05, 0.9], [T, 0]], p.bp([[0, 5600], [T, 900]], 0.8, p.pan(side))); p.noise([[0, 0], [0.05, 0.2], [T - 0.05, 3], [T, 0]], p.bp([[0, 3800], [T, 700]], 0.6, p.pan(side)), 'crackle');
        p.at = T; p.noise([[0, 0], [0.003, 0.9], [0.06, 0.3], [0.8, 0]], p.lp([[0, 2200], [0.1, 700], [0.8, 200]], 0.5, p.pan(side)), 'pink'); p.at = 0;
      }
      p.at = T; p.osc('sine', [[0, 120], [0.03, 66], [0.6, 40]], [[0, 0], [0.003, 0.5], [0.12, 0.3], [0.7, 0]]); p.at = 0;
    }, 2)],
    tri134: [[-12, 'drums', 0, 0], roll(134, 3, 2, [0.7, 1], [0.94, 1], -0.4)], run134: [[-12, 'drums', 0, 0], roll(134, 6, 4, [0.4, 1], [1.05, 0.9], 0.6)],

    // ---- Drums off an old record ----
    oldkick: [[-8.5, 'drums', -26, 0], shot(0.36, (p) => {
      const mid = p.peak(170, 0.9, 7, p.drive(2.2, grit(p, 30, p.lp(3600, 0.6))));
      p.osc('sine', [[0, 360], [0.008, 158], [0.05, 84], [0.32, 50]], [[0, 0], [0.001, 1], [0.09, 0.75], [0.2, 0.3], [0.35, 0]], mid);
      p.noise([[0, 0], [0.0008, 1.4], [0.012, 0.3], [0.06, 0]], p.lp(2800, 0.5, mid), 'pink');
    })],
    // With the room the drummer sat in.
    oldsnare: [[-6.5, 'drums', -18, 0], { variants: 2, ...shot(0.36, (p) => {
      const mid = p.drive(1.6, grit(p, 26, p.lp(7400, 0.5))), room = p.bp(1300, 0.5, p.room(0.3, mid));
      p.osc('sine', [[0, 340], [0.012, 214], [0.14, 180]], [[0, 0], [0.001, 0.8], [0.05, 0.4], [0.17, 0]], mid); p.osc('triangle', [[0, 520], [0.01, 368], [0.08, 325]], [[0, 0], [0.001, 0.35], [0.08, 0]], mid);
      p.noise([[0, 0], [0.001, 2], [0.02, 1], [0.11, 0.4], [0.3, 0]], p.hp(650, 0.5, mid), 'pink'); p.noise([[0, 0], [0.001, 0.5], [0.05, 0.2], [0.2, 0]], p.hp(3000, 0.5, mid));
      p.noise([[0, 0], [0.004, 0.5], [0.05, 0.12], [0.1, 0]], room);
    }, 2) }],
    oldhat: [[-9.5, 'drums', -24, 0], { variants: 3, ...shot(0.08, (p) => {
      const out = grit(p, 22, p.hp(3900, 0.6, p.lp(8200, 0.6))), k = p.r.range(0.95, 1.05);
      p.metal(345 * k, [[0, 0], [0.001, 0.6], [0.05, 0]], out); p.noise([[0, 0], [0.001, 0.9], [0.014, 0.35], [0.07, 0]], out);
    }) }],
    oldopen: [[-13, 'drums', -20, 0], shot(0.4, (p) => {
      const out = grit(p, 22, p.hp(3700, 0.6, p.lp(8000, 0.6))); p.metal(345, [[0, 0], [0.001, 0.5], [0.16, 0.3], [0.38, 0]], out); p.noise([[0, 0], [0.001, 0.7], [0.1, 0.35], [0.38, 0]], out);
    })],
    // The lid of a flask, put down on a bench.
    cup: [[-13, 'drums', -12, -15], { variants: 2, ...shot(0.26, (p) => {
      for (const [f, a, d] of [[1240, 0.6, 0.2], [2090, 0.35, 0.24], [3370, 0.14, 0.12]]) p.osc('sine', f * p.r.range(0.985, 1.015), [[0, 0], [0.001, a], [d, 0]]);
      p.osc('sine', [[0, 420], [0.03, 300]], [[0, 0], [0.001, 0.5], [0.05, 0]]); p.noise([[0, 0], [0.0008, 0.4], [0.012, 0]], p.bp(2400, 0.8));
    }) }],
    // Two lumps of sugar in an empty flask.
    rattle: [[-13, 'drums', -14, -17], { variants: 3, ...shot(0.13, (p) => {
      const out = grit(p, 26, p.hp(1900, 0.6, p.lp(7200, 0.6, p.pan(0.4))));
      p.noise([[0, 0], [0.016, 0.4], [0.04, 0.9], [0.055, 0.25], [0.12, 0]], p.bp(p.r.range(4200, 5200), 1.3, out)); p.noise([[0, 0], [0.03, 1.4], [0.07, 0]], p.bp(2900, 2.5, out), 'crackle');
    }, 2) }],
    // An edge on hard snow, there and back. Nothing up here comes closer to a hand on a record.
    edge: [[-12, 'drums', -16, -18], { variants: 3, ...shot(0.31, (p) => {
      const out = p.peak(1250, 0.9, 6, p.hp(360, 0.6, p.lp(5600, 0.5))), k = p.r.range(0.85, 1.2);
      for (const [t, d, quick] of [[0, 0.11, 1.5], [0.135, 0.15, 1.2]]) {
        const hand = (f) => [[0, f * 0.3], [d * 0.45, f * quick], [d, f * 0.35]], a = (v) => [[0, 0], [0.005, v], [d * 0.8, v * 0.8], [d, 0]];
        p.at = t; for (const f of [233, 349, 415]) p.osc('sawtooth', hand(f * k), a(0.28), out);
        p.noise(a(1), p.bp(hand(2100 * k), 1.2, out));
      }
      p.at = 0;
    }) }],
    // One turn of the record, with the scratch that comes round every time.
    dust: [[-33, 'stage', 0, 0], loop(1.8, (p) => {
      p.noise(0.8, p.bp(2300, 0.4), 'crackle', 0.33); p.noise(0.05, p.hp(1500, 0.5), 'pink');
      for (const [t, v] of [[0.3, 2.4], [0.345, 1.2], [1.1, 1.5]]) { p.at = t; p.noise([[0, 0], [0.0008, v], [0.007, 0]], p.bp(1900, 0.8)); }
      p.at = 0;
    }, 1)],

    // ---- Words ----
    wow3: [[-6, 'riffBass', 0, 0], say(3, [[0, 'u', 0.5], [0.42, 'a', 1], [1, 'u', 0.4]])],
    yoi3: [[-6, 'riffBass', 0, 0], say(3, [[0, 'i', 0.6], [0.35, 'o', 1], [0.55, 'o', 1], [1, 'i', 0.6]])],
    wah2: [[-6, 'riffBass', 0, 0], say(2, [[0, 'm', 0.3], [0.5, 'a', 1], [1, 'a', 0.8]])],
    owe2: [[-6, 'riffBass', 0, 0], say(2, [[0, 'a', 1], [0.35, 'o', 0.9], [1, 'm', 0.25]])],
    yow4: [[-6, 'riffBass', 0, 0], say(4, [[0, 'i', 0.7], [0.3, 'a', 1], [0.55, 'a', 1], [1, 'u', 0.3]], [[0, 1], [0.6, 1], [1, 0.75]])],
    wub4: [[-6, 'riffBass', 0, 0], say(4, again(3, [[0, 'm', 0.2], [0.45, 'a', 1], [0.98, 'm', 0.2]]))],
    grr4: [[-6, 'riffBass', 0, 0], say(4, again(8, [[0, 'u', 0.25], [0.5, 'e', 1], [0.98, 'u', 0.25]]))],
    yaw8: [[-7, 'riffBass', 0, 0], say(8, [[0, 'm', 0.3], [0.22, 'i', 0.8], [0.5, 'o', 1], [0.78, 'a', 0.9], [1, 'u', 0.3]])],

    // ---- Tunes ----
    // Somebody at the door of the hut: hollow, dark and short.
    knock: [[-9, 'tape', -12, -10], pitched([55, 60, 65, 70, 75, 80, 85], 0.62, (p, f) => {
      const lid = (k) => Math.min(7000, 500 + f * k), out = p.lp([[0, lid(8)], [0.03, lid(5)], [0.16, lid(2)], [0.6, lid(0.8)]], 2);
      p.osc('square', f, [[0, 0], [0.0015, 0.55], [0.1, 0.3], [0.6, 0]], out, 5); p.osc('sawtooth', f, [[0, 0], [0.0015, 0.36], [0.08, 0.16], [0.5, 0]], out, -6); p.osc('sine', f / 2, [[0, 0], [0.002, 0.16], [0.14, 0.08], [0.5, 0]]);
      p.osc('sine', [[0, f * 4.2], [0.012, f * 3]], [[0, 0], [0.0008, 0.4], [0.03, 0]], out);
    })],
    // A bell with frost on it: the partials of a bar rather than a cup, the octave below humming along, and nothing left above that could sting.
    tine: [[-11.5, 'tape', -9, -9], pitched([58, 64, 70, 76, 82, 88], 2.4, (p, f) => {
      const out = p.lp(6000, 0.4);
      for (const [r, a, d] of [[0.5, 0.22, 1.3], [1, 1, 2.35], [2, 0.26, 1.3], [2.76, 0.5, 1], [4.1, 0.2, 0.5], [5.4, 0.42, 0.42], [8.93, 0.2, 0.12]]) {
        const v = a / (1 + (f * r / 3300) ** 2), e = (k) => [[0, 0], [r < 1 ? 0.012 : 0.0015, v * k], [d * 0.38, v * k * 0.36], [d, 0]];
        p.osc('sine', f * r, e(0.8), out, 3); p.osc('sine', f * r, e(0.35), out, -5);
      }
      p.noise([[0, 0], [0.0006, 0.3], [0.007, 0]], p.bp(2700, 1, out));
    })],
    // A string with a mitten on it.
    gut: [[-10, 'riff', -13, -13], pitched([53, 58, 63, 68, 73, 78, 83], 1.1, (p, f) => {
      const out = p.hp(120, 0.5, p.lp([[0, 2600], [0.1, 1200], [1.1, 600]], 0.6, p.peak(240, 1, 3)));
      string(p, f, out, { len: 1.1, ring: 1.1, dull: 0.85, pick: 0.3, at: 0.31, cut: 1.1 });
      p.osc('triangle', f, [[0, 0], [0.002, 0.3], [0.4, 0.06], [0.9, 0]], out);
    })],
    // The other bass: a thumb on a thick string, and round. The overtones for the phone are the same trick as in the long drums.
    belly: [[-9.2, 'riffBass', 0, 0], pitched([29, 34, 39, 44, 49], 1.6, (p, f) => {
      const out = p.hp(28, 0.6, p.amp([[0, 0], [0.006, 1], [0.14, 0.82], [1.2, 0.5], [1.58, 0]])), skin = p.amp(1, press(p, 1.6, 0.35, p.lp(700, 0.5, out)));
      skin.connect(press(p, 6, 1.1, p.hp(200, 0.7, p.lp(950, 0.6, p.amp(0.58, out)))));
      p.osc('sine', [[0, f * 1.06], [0.03, f]], 0.8, skin); p.osc('triangle', f, 0.3, p.lp([[0, f * 10], [0.06, f * 5], [0.5, f * 2.5]], 0.8, skin));
      p.noise([[0, 0], [0.0015, 0.3], [0.02, 0]], p.lp(1100, 0.8, out), 'pink');
    })],
    // A chord cut out of somebody's old record: piano and strings at once, and the needle is not what it was.
    wax: [[-6.5, 'riff', -13, -18], { strum: true, len: 0.95, ch: 2, make(p, c) {
      const out = grit(p, 44, p.hp(200, 0.6, p.peak(900, 0.7, 4, p.lp([[0, 2900], [0.3, 1900], [0.95, 1300]], 0.7)))), sides = [p.pan(-0.5, out), p.pan(0.5, out)], tired = p.amp(9);
      tired.disconnect(); p.noise(1, tired, 'drift', 0.4);
      for (const [i, m] of c.pad.entries()) {
        const f = 440 * 2 ** ((m - 69) / 12);
        for (const [type, k, v, a, len] of [['triangle', 1, 0.3, 0.002, 0.9], ['sine', 2, 0.12, 0.002, 0.5], ['sawtooth', 1, 0.09, 0.05, 0.94]]) {
          const o = p.osc(type, [[0, f * k * 0.985], [0.05, f * k]], [[0, 0], [a, v], [len * 0.4, v * 0.6], [len, 0]], sides[(i + (a > 0.01)) % 2], a > 0.01 ? 7 : -3);
          tired.connect(o.detune);
        }
      }
    } }],
    // Three cornets on a balcony. They find the note from just below, open up, and only then start to shake a little.
    cornet: [[-7.5, 'tape', -11, -14], { ...pitched([55, 60, 65, 70, 75, 80], 1.5, (p, f) => {
      const top = (k) => Math.min(5600, 260 + f * k);
      for (const [side, cents, late, v] of [[0, 0, 0, 0.5], [-0.55, -8, 0.011, 0.34], [0.55, 9, 0.017, 0.34]]) {
        p.at = late;
        const out = p.peak(1150, 0.9, 5, p.lp([[0, top(1.5)], [0.045, top(9)], [0.22, top(5.5)], [1.45, top(3.8)]], 0.9, p.hp(170, 0.5, p.pan(side))));
        const reed = p.osc('sawtooth', [[0, f * 0.965], [0.05, f * 1.002], [0.09, f]], [[0, 0], [0.028, v], [0.09, v * 1.15], [0.3, v * 0.85], [1.4, v * 0.7], [1.47, 0]], out, cents);
        p.osc('sine', 5.2 + side, [[0, 0], [0.32, 0], [0.75, f * 0.0055], [1.47, f * 0.0055]], reed.frequency);
        p.noise([[0, 0], [0.012, 0.1 * v], [0.06, 0.02 * v], [1.4, 0]], p.bp(1900, 0.7, out));
      }
      p.at = 0;
    }), ch: 2 }],
    // The rest of them, on the floor below, all on one chord.
    brass: [[-11, 'riff', -12, -18], { strum: true, len: 0.95, ch: 2, make(p, c) {
      const mid = p.drive(1.6, p.hp(90, 0.6));
      for (const side of [-1, 1]) {
        const bell = p.lp([[0, 320], [0.035, 2700], [0.2, 1500], [0.9, 700]], 0.8, p.peak(720, 0.8, 4, p.pan(side * 0.45, mid)));
        for (const [i, m] of [c.bass + 12 < 40 ? c.bass + 24 : c.bass + 12, ...c.pad].entries()) {
          const f = 440 * 2 ** ((m - 69) / 12), v = i ? 0.17 : 0.24;
          p.at = 0.004 * i * (1 + side * 0.5); p.osc('sawtooth', [[0, f * 0.975], [0.04, f]], [[0, 0], [0.018, v], [0.12, v * 0.72], [0.8, v * 0.4], [0.93, 0]], bell, side * 7);
        }
        p.at = 0;
      }
    } }],
    // Twenty people humming on the far side of the valley.
    hum: [[-15, 'riff', -11, 0], choir([55, 60, 65, 70, 75, 80], { cents: 22, width: 0.75, tone: (h, f) => h ** -0.8 * (0.04 + Math.exp(-(((f - 420) / 260) ** 2)) + 0.4 * Math.exp(-(((f - 950) / 260) ** 2)) + 0.03 * Math.exp(-(((f - 2600) / 400) ** 2))) })],
  };

  const names = only ? only.split(' ') : Object.keys(all), pack = (i) => Object.fromEntries(names.map((n) => [n, all[n][i]]));
  return {
    BAND: 'whumpf', BARE: true, CALM: true,
    LANES: names.filter((n) => /^(clap|tic|tri|run|zip|blast|shovel|shed|old|cup|rattle|edge)/.test(n)),
    HOW: { cornet: { hold: 0.95, release: 0.05 }, tine: { hold: 1.6, release: 0.3 }, knock: { hold: 1.4, release: 0.06 }, gut: { hold: 1.5, release: 0.1 }, hum: { hold: 0.98, release: 0.14, attack: 0.07 } },
    FADER: { impact: -11, crash: -18 },
    DESK: pack(0), RECIPES: pack(1),
  };
};
