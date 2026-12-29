// Cold Front, the rest of the band. The first song keeps its instruments in audio.js, and what is common there (pads, reese, sub, the clean kick and
// snare) belongs to every song of this station too. These came in with the second song and the third. A song takes the ones it plays: see `some`.
export default ({ hz, shot, pitched, strike }) => {
  const louder = (a, k) => a.map(([t, v]) => [t, v * k]);

  const RECIPES = {
    // ---- A small old drum kit in a stairwell, for breaks that are played and not printed ----
    // Tuned high, so it cracks above the clean snare instead of fighting it for the same place.
    crk: { variants: 2, ...shot(0.4, (p) => {
      const out = p.hp(190, 0.6, p.lp(8800, 0.4)), dry = p.drive(2.2, out), both = p.amp(1, dry), k = p.r.range(0.985, 1.015);
      both.connect(p.room(0.36, p.amp(0.15, out)));
      p.osc('triangle', [[0, 470 * k], [0.012, 322 * k], [0.15, 306 * k]], [[0, 0], [0.001, 0.7], [0.045, 0.34], [0.16, 0]], both);
      p.osc('sine', [[0, 700 * k], [0.01, 548 * k]], [[0, 0], [0.001, 0.22], [0.09, 0]], both);
      p.osc('sine', [[0, 300], [0.02, 196]], [[0, 0], [0.001, 0.5], [0.07, 0]], both);
      p.noise([[0, 0], [0.001, 1.7], [0.02, 0.8], [0.08, 0.36], [0.27, 0]], p.hp(1500, 0.5, p.lp(7800, 0.5, both)), 'pink');
      p.noise([[0, 0], [0.0005, 0.8], [0.012, 0]], p.bp(2600, 0.7, both));
    }, 2) },
    // The same drum, brushed by a stick on its way somewhere else.
    tap: { variants: 3, ...shot(0.16, (p) => {
      const out = p.hp(210, 0.5, p.lp(5000, 0.5)), k = p.r.range(0.96, 1.05);
      p.osc('triangle', [[0, 400 * k], [0.012, 314 * k], [0.1, 300 * k]], [[0, 0], [0.002, 0.55], [0.08, 0]], out);
      p.noise([[0, 0], [0.002, 0.9], [0.02, 0.36], [0.13, 0]], p.hp(1400, 0.5, out), 'pink');
    }) },
    // Hats that have seen a few winters: darker than the clean ones, never twice the same length.
    shuf: { variants: 4, ...shot(0.12, (p) => {
      const out = p.hp(4800, 0.6, p.lp(10500, 0.5)), len = p.r.range(0.045, 0.085);
      p.metal(p.r.range(330, 390), [[0, 0], [0.001, 0.45], [len, 0]], out);
      for (const side of [-0.7, 0.7]) p.noise([[0, 0], [0.0015, 0.6], [0.014, 0.24], [len * 1.3, 0]], p.pan(side, out));
    }, 2) },
    // A snare played backwards. It is half a bar long and sucks the next one in.
    rev: shot(0.74, (p) => {
      const a = [[0, 0.003], [0.45, 0.09], [0.68, 0.7], [0.722, 1], [0.734, 0]];
      for (const side of [-0.6, 0.6]) p.noise(a, p.bp([[0, 800], [0.72, 2500]], 0.6, p.hp(420, 0.5, p.lp(7000, 0.5, p.pan(side)))), 'pink');
      p.osc('triangle', 314, louder(a, 0.3));
    }, 2),

    // ---- What sings ----
    // Somebody whistling, hands in pockets: hardly more than a sine with breath around it, a scoop up to every note, and a slow shake that
    // only comes when a note is held.
    whistle: pitched([67, 71, 75, 79, 83], 2.1, (p, f) => {
      const body = p.amp([[0, 0], [0.04, 0.7], [0.15, 1], [1.7, 0.86], [2.08, 0]], p.hp(320, 0.5));
      for (const [k, a] of [[1, 1], [2, 0.075], [3, 0.02]]) {
        const o = p.osc('sine', [[0, f * k * 0.935], [0.045, f * k * 1.004], [0.1, f * k]], a, body);
        p.osc('sine', 4.8, [[0, 0], [0.3, 0], [0.85, 23], [2.08, 30]], o.detune); p.flutter(o.detune, 10, 0.5);
      }
      p.noise([[0, 0], [0.02, 1.1], [0.12, 0.5], [2.08, 0.3]], p.bp(f, 7, body), 'pink');
      p.noise([[0, 0], [0.025, 0.05], [0.2, 0.018], [2.08, 0.012]], p.bp(f * 2.6, 1.4, body));
    }),
    // A piano with felt between hammer and string, as it is played late at night. Its partials are a little sharp, as a stiff wire's are.
    felt: { ...pitched([52, 58, 64, 70, 76, 82], 1.9, (p, f) => {
      const out = p.hp(70, 0.5, p.lp(3800, 0.4)), keep = (330 / f) ** 0.35;
      for (let h = 1; h < 9; h++) {
        const g = f * h * Math.sqrt(1 + 0.0005 * h * h), a = h ** -0.9 * Math.exp(-0.34 * h) * (h === 7 ? 0.3 : 1), d = Math.min(1.85, 2.6 * keep / h ** 0.75);
        for (const [cents, side] of [[-0.9, -0.5], [1.1, 0.5]]) p.osc('sine', g, [[0, 0], [0.004 + 0.002 / h, a], [d * 0.12, a * 0.55], [d, 0]], p.pan(h % 2 ? side : -side, out), cents);
      }
      p.noise([[0, 0], [0.002, 0.5], [0.03, 0.12], [0.09, 0]], p.lp(520, 0.7, out)); p.osc('sine', [[0, 120], [0.05, 82]], strike(0.12, 0.08), out);
    }), ch: 2 },
    // A bow on a low string, one player, far down the hall.
    cello: pitched([48, 53, 58, 63, 68], 2, (p, f) => {
      const a = [[0, 0], [0.07, 0.72], [0.22, 1], [1.5, 0.82], [1.97, 0]], out = p.hp(75, 0.6, p.lp([[0, 700], [0.18, 2300], [1.9, 1500]], 0.6, p.amp(a))), wood = p.amp(1, p.amp(0.55, out));
      p.body([[235, 3, 1], [440, 4, 0.9], [720, 5, 0.65], [1240, 5, 0.4]], out, (b) => wood.connect(b));
      for (const cents of [-5, 4]) {
        const o = p.osc('sawtooth', [[0, f * 0.985], [0.07, f]], 0.5, wood, cents);
        p.osc('sine', 5.3, [[0, 0], [0.25, 0], [0.7, 13], [1.97, 16]], o.detune); p.flutter(o.detune, 7, 0.8);
      }
      p.noise([[0, 0], [0.03, 0.5], [0.2, 0.16], [1.97, 0.1]], p.bp(1900, 0.8, out), 'pink');
    }),
    // A stick on a hollow trunk that happens to be in tune.
    wood: pitched([56, 63, 70, 77, 84], 0.6, (p, f) => {
      p.osc('sine', f, [[0, 0], [0.0025, 1], [0.12, 0.45], [0.58, 0]]); p.osc('sine', f * 3.93, [[0, 0], [0.001, 0.34], [0.09, 0]]); p.osc('sine', f * 9.2, [[0, 0], [0.0008, 0.1], [0.025, 0]]);
      p.noise([[0, 0], [0.001, 0.5], [0.018, 0]], p.bp(f * 2, 2)); p.noise([[0, 0], [0.004, 0.16], [0.14, 0]], p.bp(f, 6), 'pink');
    }),
    // The deep chord: every finger twice, once for each ear and a hair apart, behind a filter that sinks shut, and its root an octave up from the
    // sub so that a telephone knows about the bass too. A chord may have more fingers for it (`all`) than the pads should hold.
    deep: { strum: true, len: 2, ch: 2, make(p, c) {
      const out = p.hp(88, 0.6, p.drive(1.25)), ears = [-0.8, 0.8].map((x) => p.lp([[0, 750], [0.025, 3100], [0.3, 1350], [1.7, 480]], 1, p.pan(x, out))), a = [[0, 0], [0.01, 1], [0.18, 0.62], [1, 0.27], [1.98, 0]];
      (c.all || c.pad).forEach((m, i) => {
        const f = hz(m), g = 0.17 - 0.014 * i;
        ears.forEach((e, k) => { p.osc('sawtooth', f, louder(a, g), e, k ? 8 : -8); p.osc('triangle', f, louder(a, g * 0.8), e, k ? -3 : 3); });
        p.fm(f, 3, [[0, 0.5], [0.12, 0.05]], louder([[0, 0], [0.002, 1], [0.3, 0]], g * 0.3), out);
      });
      p.osc('triangle', hz(c.bass + 12), louder(a, 0.17), out);
    } },

    // ---- The bear ----
    // It sounds two octaves lower than it is written, so that a bass line can be put down like any other tune. Every note is one turn in its sleep:
    // the mouth opens and shuts within three sixteenths, the breath rattles, and the sine underneath is its weight.
    growl: { ...pitched([53, 57, 61, 65], 0.66, (p, f) => {
      const F = f / 4, a = [[0, 0], [0.005, 1], [0.34, 0.85], [0.64, 0]], fur = p.hp(120, 0.7, p.lp(4200, 0.5, p.amp(0.5)));
      p.osc('sine', F, louder(a, 0.7));
      for (const [side, k] of [[-0.55, 1], [0.55, 1.09]]) {
        const teeth = p.drive(2.2, p.amp(a, p.pan(side, fur))), throat = p.amp(1, p.lp([[0, 150], [0.085, 700 * k], [0.25, 220]], 0.8, p.amp(0.45, teeth))), cords = p.amp(1, p.drive(3, throat));
        for (const [shut, wide, q, g] of [[270, 760, 5, 4], [640, 1500, 6, 6], [2100, 2700, 5, 4]]) throat.connect(p.bp([[0, shut], [0.085, wide * k], [0.25, shut * 1.1]], q, p.amp(g, teeth)));
        p.osc('triangle', 24, [[0, 0], [0.05, 0.4], [0.6, 0.25]], cords.gain);
        p.osc('sawtooth', F, 0.5, cords, 16 * side); p.osc('sawtooth', F * 2, 0.3, cords, -12 * side); p.osc('square', F * 3, 0.12, cords, 10 * side);
      }
    }), ch: 2 },
    // The answer. It has opened one eye: from behind the teeth to wide open, and then it runs out of breath.
    snarl: { ...pitched([56, 60, 64, 68], 0.8, (p, f) => {
      const F = f / 4, a = [[0, 0], [0.008, 1], [0.42, 0.8], [0.78, 0]], fall = (k) => [[0, F * k * 1.4], [0.06, F * k], [0.5, F * k], [0.78, F * k * 0.8]], fur = p.hp(150, 0.7, p.lp(5200, 0.5, p.amp(0.55)));
      p.osc('sine', fall(1), louder(a, 0.55));
      for (const [side, k] of [[-0.7, 1], [0.7, 1.06]]) {
        const teeth = p.drive(2.6, p.amp(a, p.pan(side, fur))), throat = p.amp(1, p.lp(260, 0.8, p.amp(0.35, teeth))), cords = p.amp(1, p.drive(3.5, throat));
        for (const [sweep, q, g] of [[[310, 850, 460], 6, 5], [[2250, 1250, 800], 8, 8], [[3000, 2600, 2300], 8, 5]]) throat.connect(p.bp([[0, sweep[0]], [0.17, sweep[1] * k], [0.55, sweep[2]]], q, p.amp(g, teeth)));
        p.osc('triangle', [[0, 34], [0.7, 17]], [[0, 0], [0.05, 0.45], [0.78, 0.4]], cords.gain);
        p.osc('sawtooth', fall(1), 0.5, cords, 14 * side); p.osc('sawtooth', fall(2), 0.35, cords, -10 * side); p.osc('square', fall(3), 0.15, cords, 9 * side);
      }
    }), ch: 2 },
    // An alphorn on the other side of the valley, four metres long and blown too hard.
    alp: { ...pitched([53, 58, 63, 68, 73, 78], 1.4, (p, f) => {
      const a = [[0, 0], [0.035, 0.75], [0.12, 1], [0.9, 0.82], [1.37, 0]], out = p.hp(160, 0.6, p.peak(480, 1.1, 4, p.peak(1250, 1.3, 4, p.lp(3600, 0.6)))), bell = p.drive(1.8, out);
      for (const side of [-1, 1]) {
        const lip = p.amp(a, p.lp([[0, f * 1.5], [0.07, f * 7], [0.4, f * 4.2], [1.37, f * 2]], 1, p.pan(side * 0.45, bell)));
        const o = p.osc('sawtooth', [[0, f * 0.9], [0.05, f * 1.006], [0.11, f]], 0.45, lip, side * 6);
        p.osc('triangle', [[0, f * 0.45], [0.05, f * 0.5]], 0.25, lip, side * -3); p.osc('sine', 5.1, [[0, 0], [0.35, 0], [0.8, 12], [1.37, 15]], o.detune); p.flutter(o.detune, 8, 0.7);
      }
      p.noise([[0, 0], [0.012, 0.3], [0.09, 0.05], [1.37, 0.02]], p.bp(f * 2.2, 1.2, out), 'pink');
    }), ch: 2 },
    // And something else that lives up here. It slides up to its note, stays, and lets go.
    howl: pitched([68, 73, 78], 1.5, (p, f) => {
      const a = [[0, 0], [0.12, 0.5], [0.4, 1], [0.95, 0.8], [1.48, 0]], slide = (k) => [[0, f * k * 0.66], [0.3, f * k * 1.01], [0.42, f * k], [1, f * k], [1.48, f * k * 0.72]], out = p.hp(260, 0.6), mouth = p.amp(a, p.amp(0.35, out));
      p.body([[430, 3, 1], [880, 5, 0.8], [2300, 6, 0.12]], out, (b) => mouth.connect(b));
      for (const [k, v] of [[1, 0.6], [2, 0.3], [3, 0.14], [4, 0.06]]) { const o = p.osc('sine', slide(k), v, mouth); p.osc('sine', 5.6, [[0, 0], [0.4, 0], [0.8, 16], [1.48, 24]], o.detune); p.flutter(o.detune, 12, 0.6); }
      p.noise([[0, 0], [0.1, 0.12], [0.5, 0.05], [1.48, 0.03]], p.bp(slide(1.5), 2, out), 'pink');
    }),
    // The clean snare with a door behind it: a thick knock, and a room that is shut before it has finished.
    whip: { variants: 2, ...shot(0.26, (p) => {
      const out = p.hp(150, 0.6, p.lp(8200, 0.4)), dry = p.drive(3, out), k = p.r.range(0.985, 1.015);
      p.osc('triangle', [[0, 410 * k], [0.014, 214 * k], [0.12, 198 * k]], [[0, 0], [0.001, 0.9], [0.06, 0.42], [0.14, 0]], dry);
      for (const side of [-0.75, 0.75]) p.noise([[0, 0], [0.001, 1.1], [0.02, 0.6], [0.125, 0.42], [0.15, 0]], p.hp(1100, 0.5, p.lp(6800, 0.5, p.pan(side, dry))), 'pink');
      p.noise([[0, 0], [0.0005, 1], [0.01, 0]], p.bp(3200, 0.8, dry));
    }, 2) },
    // A spanner on a lift pylon.
    clank: { variants: 3, ...shot(0.4, (p) => {
      const out = p.hp(380, 0.6, p.lp(6500, 0.5)), hit = p.drive(1.8, out), k = p.r.range(0.94, 1.06);
      for (const [f, d, a, side] of [[466, 0.34, 0.5, -0.4], [739, 0.26, 0.42, 0.5], [1187, 0.2, 0.36, -0.6], [1960, 0.13, 0.26, 0.3], [2790, 0.07, 0.2, 0.7]]) p.osc('sine', f * k, [[0, 0], [0.0008, a], [d, 0]], p.pan(side, hit));
      p.noise([[0, 0], [0.0005, 0.7], [0.012, 0]], p.bp(1800, 0.8, hit));
    }, 2) },
  };

  // [dB, group, hall, echo, high-pass]
  const DESK = {
    crk: [-5.5, 'drums', -15, 0], tap: [-5, 'drums', -16, 0], shuf: [-8, 'drums', -26, 0], rev: [-13, 'drums', -10, 0],
    whistle: [-16, 'tape', -5.5, -7.5], felt: [-12.5, 'tape', -11, -13], cello: [-9, 'tape', -11, -18], wood: [-9.5, 'tape', -13, -12], deep: [-7, 'pad', -10, -11],
    growl: [-8, 'riffBass', -30, 0], snarl: [-9, 'riffBass', -20, -20], alp: [-11.2, 'tape', -7, -10], howl: [-12.5, 'tape', -4, -7], whip: [-10, 'drums', -20, 0], clank: [-9.5, 'drums', -12, -14],
  };
  const HOW = { whistle: { hold: 0.98, release: 0.1 }, felt: { hold: 1.4, release: 0.09 }, cello: { hold: 1, release: 0.13 }, growl: { hold: 0.94, release: 0.02 }, snarl: { hold: 0.96, release: 0.03 }, alp: { hold: 0.98, release: 0.09 }, howl: { hold: 1, release: 0.16 } };

  // Only what a song really plays has to be made before it can come on.
  const some = (names) => Object.fromEntries(names.map((n) => [n, RECIPES[n]]));
  return { BAND: 'front', LANES: ['crk', 'tap', 'shuf', 'rev', 'whip', 'clank'], RECIPES, DESK, HOW, some };
};
