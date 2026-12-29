// Last Chair, 105.9: the band in the hut where the last lift ends. A mirror ball, a wooden floor and twelve people on a stage for five.
//
// The songs share these instruments. One that is recorded once is there for all of them, so a song that wants another kick gets a kick
// of another name. `only` leaves out what a song does not play, so that nobody waits for a clavinet that is never touched.
import { string } from './strings.js';

export const only = (all, names) => Object.fromEntries(names.split(' ').map((k) => [k, all[k]]));

export default ({ hz, shot, pitched, choir, NEED, NEVER }) => {
  const swell = (f, at, wide) => Math.exp(-(((f - at) / wide) ** 2)); // where a wooden box likes to ring
  const skin = (f, slap, side) => ({ variants: 2, ...shot(0.26, (p) => {
    const out = p.pan(side), k = p.r.range(0.985, 1.015);
    p.osc('sine', [[0, f * 1.2 * k], [0.02, f * k]], [[0, 0], [0.0015, 0.9], [0.05, 0.48], [0.25, 0]], out); p.osc('sine', f * 1.58, [[0, 0], [0.001, 0.22], [0.06, 0]], out);
    p.noise([[0, 0], [0.0006, 0.55], [0.014, 0]], p.bp(slap, 0.9, out));
  }, 2) });
  const tom = (f, side) => shot(0.34, (p) => {
    const bus = p.drive(1.5, p.pan(side)); p.osc('sine', [[0, f * 1.9], [0.03, f * 1.15], [0.3, f * 0.94]], [[0, 0], [0.0015, 1], [0.1, 0.55], [0.32, 0]], bus);
    p.noise([[0, 0], [0.001, 0.45], [0.05, 0]], p.bp(f * 9, 0.6, bus));
  }, 2);
  // Several players at one desk, none of them quite together. `bell` is how far the mouth of the thing opens, in harmonics.
  const blow = (p, f, { sides, len, bell, box, scoop = 0.965, top = 6400, a = 0.26 }) => {
    for (const side of sides) {
      const slow = 0.012 + 0.012 * p.r(), out = p.lp([[0, f * 1.4], [slow + 0.02, Math.min(top, f * bell)], [0.16, Math.min(top * 0.8, f * bell * 0.8)], [len, Math.min(top * 0.65, f * bell * 0.6)]], 0.8, p.peak(box, 0.9, 5, p.pan(side)));
      const o = p.osc('sawtooth', [[0, f * scoop], [0.035 + 0.02 * p.r(), f]], [[0, 0], [slow, a], [0.09, a * 0.72], [len - 0.06, a * 0.62], [len - 0.01, 0]], out, side * 13);
      p.osc('sine', 5.1 + side, [[0, 0.0001], [0.28, 0.0001], [0.6, 11], [len, 11]], o.detune);
      p.noise([[0, 0], [0.01, 0.1], [0.05, 0]], p.bp(f * 3, 0.8, out), 'pink');
    }
  };
  // A hammer on three strings: the low partials ring, the high ones are gone before you know they were there.
  const waves = new WeakMap();
  const wave = (p, from, to) => {
    const all = waves.get(p.ctx) || waves.set(p.ctx, {}).get(p.ctx), key = `${from} ${to}`; if (all[key]) return all[key];
    const im = new Float32Array(to + 1); for (let h = from; h <= to; h++) im[h] = h ** -0.75 * Math.abs(Math.sin(Math.PI * h * 0.13)) * (h % 2 ? 1 : 0.8);
    return (all[key] = p.ctx.createPeriodicWave(new Float32Array(to + 1), im, { disableNormalization: true }));
  };
  // A stiff string is out of tune with itself, and the more so the higher you listen: that is what the last number does.
  const hammer = (p, f, to, v, len, cents = 0) => {
    const last = Math.max(3, Math.min(26, Math.floor(8200 / f))), ring = Math.min(len, 1.7 * (330 / f) ** 0.4), stiff = (f / 262) ** 1.2;
    for (const [from, upto, a, d, sharp] of [[1, 2, 1, ring, 0], [3, 6, 1, ring * 0.7, 4], [7, 13, 1, ring * 0.36, 15], [14, 26, 0.9, ring * 0.17, 42]]) {
      if (from > last) break;
      const o = p.ctx.createOscillator(); o.setPeriodicWave(wave(p, from, Math.min(upto, last))); o.frequency.value = f; o.detune.value = cents + sharp * Math.min(2, stiff); o.start(p.at);
      p.run(o, [[0, 0], [0.0018, v * a], [d * 0.2, v * a * 0.62], [d * 0.6, v * a * 0.21], [d - 0.004, 0]], to);
    }
  };

  return {
    BAND: 'chair', LANES: ['stomp', 'clap', 'tamb', 'shaker', 'conga', 'tumba', 'chk', 'tomhi', 'tomlo', 'zap', 'cow'], BASS: {}, COMPS: {},
    NEED: { ...NEED, reese: NEVER, arp: NEVER, brk: NEVER, comp: NEVER, hat: 0.08, kick: 0.1, stomp: 0.1, snare: 0.14, clap: 0.2, open: 0.24, chk: 0.3, tamb: 0.5, shaker: 0.45, ghost: 0.3, conga: 0.4, tumba: 0.4, ride: NEVER, tomhi: 0.2, tomlo: 0.2, zap: 0.35, cow: 0.3, more: 0.62 },
    HOW: {
      strings: { hold: 1, attack: 0.055, release: 0.07 }, swoop: { hold: 1, release: 0.12 }, brass: { hold: 0.92, release: 0.035 }, bones: { hold: 0.9, release: 0.03 },
      clav: { hold: 0.95, release: 0.02 }, tins: { hold: 1.2, release: 0.14 }, ivory: { hold: 1.3, release: 0.09 }, organ: { hold: 0.9, release: 0.03 },
    },
    FADER: { impact: -13, crash: -18, pad: -14 },
    DESK: {
      kick: [-7.5, 'drums', 0, 0], stomp: [-8.5, 'drums', 0, 0], snare: [-8.5, 'drums', -20, 0], clap: [-9.5, 'drums', -16, 0], ghost: [-20, 'drums', -22, 0], rim: [-15, 'drums', -14, 0],
      hat: [-17, 'drums', 0, 0], open: [-15, 'drums', 0, 0], tamb: [-22, 'drums', -22, 0], shaker: [-22, 'drums', 0, 0], conga: [-16, 'drums', -18, 0], tumba: [-15, 'drums', -18, 0], chk: [-20, 'tape', 0, 0],
      tomhi: [-13, 'drums', -16, 0], tomlo: [-12, 'drums', -16, 0], zap: [-19, 'tape', -12, -10], cow: [-20, 'drums', -20, 0], tss: [-15, 'drums', 0, 0], pop: [-9, 'drums', -14, 0],
      finger: [-12, 'riffBass', 0, 0], thumb: [-9, 'riffBass', 0, 0], tug: [-12, 'riffBass', -28, 0], organ: [-10, 'riffBass', 0, 0],
      scratch: [-14, 'riff', -22, 0], pizz: [-6.5, 'tape', -12, -14], clav: [-14, 'riff', -26, 0],
      strings: [-8, 'tape', -11, 0], swoop: [-13, 'tape', -9, 0], sigh: [-14, 'tape', -8, 0], brass: [-13, 'tape', -14, 0], bones: [-12, 'tape', -15, 0], stabs: [-13, 'riff', -14, 0],
      piano: [-9, 'riff', -17, 0], ivory: [-10, 'tape', -14, 0], tins: [-9, 'tape', -11, -16],
    },
    RECIPES: {
      // ---- Skins, tins and hands ----
      // A pillow in the drum and a felt beater: short, round, and out of the bass's way at once.
      kick: shot(0.3, (p) => {
        const bus = p.lp(6000, 0.5, p.drive(1.8)); p.osc('sine', [[0, 230], [0.012, 104], [0.05, 64], [0.26, 52]], [[0, 0], [0.0012, 1], [0.08, 0.72], [0.29, 0]], bus);
        p.noise([[0, 0], [0.0006, 0.55], [0.008, 0.2], [0.022, 0]], p.bp(3000, 0.7, bus));
      }),
      // The other one, for the big room: no beater, all floor.
      stomp: shot(0.44, (p) => {
        const bus = p.drive(2.1); p.osc('sine', [[0, 340], [0.009, 140], [0.035, 72], [0.12, 53], [0.4, 46]], [[0, 0], [0.001, 1], [0.16, 0.8], [0.43, 0]], bus);
        p.noise([[0, 0], [0.0005, 0.7], [0.006, 0.2], [0.018, 0]], p.hp(2600, 0.6, bus));
      }),
      snare: { variants: 2, ...shot(0.27, (p) => {
        const out = p.hp(160, 0.5, p.drive(1.7)); p.osc('triangle', [[0, 320], [0.012, 232], [0.14, 212]], [[0, 0], [0.001, 0.9], [0.1, 0]], out); p.osc('sine', 356, [[0, 0], [0.001, 0.32], [0.06, 0]], out);
        p.noise([[0, 0], [0.001, 1.1], [0.03, 0.5], [0.18, 0]], p.hp(900, 0.5, p.lp(5600, 0.4, out))); p.noise([[0, 0], [0.001, 0.7], [0.03, 0]], p.lp(6500, 0.4, p.room(0.5, p.amp(0.8, out))), 'pink');
      }, 2) },
      ghost: { variants: 3, ...shot(0.09, (p) => { p.osc('triangle', [[0, 260], [0.01, 215]], [[0, 0], [0.001, 0.5], [0.05, 0]]); p.noise([[0, 0], [0.002, 0.7], [0.08, 0]], p.bp(p.r.range(2600, 3400), 0.6)); }) },
      // Four people clap, and nobody at the same time.
      clap: { variants: 3, ...shot(0.26, (p) => {
        [[0, -0.5], [0.009, 0.4], [0.019, -0.15], [0.027, 0.6]].forEach(([t, side], i) => { p.at = t * p.r.range(0.8, 1.2); p.noise([[0, 0], [0.001, 1], [0.011, 0]], p.bp(p.r.range(1150, 1750), 0.9, p.hp(500, 0.5, p.pan(side)))); if (i === 3) p.noise([[0, 0], [0.001, 0.9], [0.05, 0.25], [0.22, 0]], p.bp(1500, 0.7, p.hp(600, 0.5)), 'pink'); });
        p.at = 0;
      }, 2) },
      rim: { variants: 2, ...shot(0.13, (p) => { const out = p.hp(280, 0.5, p.drive(1.4)); p.osc('triangle', [[0, 1620], [0.005, 1560]], [[0, 0], [0.0006, 0.7], [0.028, 0]], out); p.osc('sine', 455, [[0, 0], [0.0006, 0.6], [0.05, 0]], out); p.noise([[0, 0], [0.0005, 0.5], [0.035, 0]], p.bp(2800, 0.8, out)); }) },
      hat: { variants: 3, ...shot(0.06, (p) => { const out = p.hp(7200, 0.7, p.lp(13000, 0.4)); p.metal(p.r.range(530, 550), [[0, 0], [0.0008, 0.6], [0.03, 0]], out); p.noise([[0, 0], [0.0008, 0.8], [0.02, 0.25], [0.055, 0]], out); }) },
      // The foot lets go of it, it breathes in, and the foot is back before the next beat.
      open: { variants: 2, ...shot(0.25, (p) => {
        const out = p.hp([[0, 6300], [0.15, 6700], [0.24, 9000]], 0.6, p.lp(13000, 0.4)), a = (v) => [[0, 0], [0.002, v], [0.03, v * 0.6], [0.13, v * 0.7], [0.18, v * 0.45], [0.24, 0]];
        p.metal(540, a(0.55), out); p.noise(a(0.7), out);
      }) },
      tamb: { variants: 3, ...shot(0.15, (p) => { for (const f of [5300, 6900, 8700, 10400]) { const out = p.bp(f * p.r.range(0.98, 1.02), 11); p.noise([[0, 0], [0.002, 1], [0.02, 0.35], [0.024, 0.8], [0.14, 0]], out); } }) },
      shaker: { variants: 3, ...shot(0.1, (p) => { p.noise([[0, 0], [0.022, 0.6], [0.09, 0]], p.bp(p.r.range(6000, 7600), 1.3)); }) },
      conga: skin(318, 1900, 0.35), tumba: skin(212, 1300, -0.3), tomhi: tom(172, -0.35), tomlo: tom(112, 0.35),
      // The noise a lamp would make if it fell off the ceiling very elegantly.
      zap: shot(0.4, (p) => { p.osc('sine', [[0, 1250], [0.09, 520], [0.38, 135]], [[0, 0], [0.002, 0.9], [0.12, 0.5], [0.39, 0]]); p.osc('triangle', [[0, 1880], [0.09, 780], [0.3, 220]], [[0, 0], [0.002, 0.16], [0.28, 0]]); }),
      // A small grey box with sixteen buttons. It has never met a drummer: its cymbal stops as if somebody had shut a door, and its three hands clap to the millisecond.
      tss: shot(0.24, (p) => {
        const out = p.hp(5600, 0.8, p.lp(14000, 0.4)), a = (v) => [[0, 0], [0.0008, v], [0.15, v * 0.6], [0.205, v * 0.42], [0.215, 0]];
        p.metal(690, a(0.62), out); p.metal(455, a(0.5), out); p.noise(a(0.3), out);
      }),
      pop: shot(0.34, (p) => {
        for (const t of [0, 0.011, 0.022]) { p.at = t; for (const side of [-0.55, 0.55]) p.noise([[0, 0], [0.0008, 1.1], [0.0095, 0]], p.bp(1080, 1.3, p.hp(650, 0.6, p.pan(side)))); }
        for (const side of [-0.8, 0.8]) p.noise([[0, 0], [0.001, 0.9], [0.06, 0.3], [0.3, 0]], p.bp(1240, 0.8, p.hp(700, 0.6, p.pan(side)))); p.at = 0;
      }, 2),
      // Borrowed from the neighbour's best cow.
      cow: { variants: 2, ...shot(0.22, (p) => { const out = p.bp(1050, 0.8, p.hp(420, 0.6)); for (const f of [548, 822]) p.osc('square', f, [[0, 0], [0.0008, 0.6], [0.03, 0.22], [0.2, 0]], out); p.noise([[0, 0], [0.0005, 0.4], [0.008, 0]], out); }) },
      // A plectrum over six strings that a palm keeps quiet.
      chk: { variants: 4, ...shot(0.07, (p) => {
        const out = p.hp(700, 0.6, p.lp(7000, 0.5)); for (const [i, f] of [1350, 1900, 2700, 3600].entries()) { p.at = i * 0.0035 * p.r.range(0.7, 1.2); p.noise([[0, 0], [0.0008, 0.9], [0.022, 0]], p.bp(f * p.r.range(0.94, 1.06), 3, out)); } p.at = 0;
      }) },

      // ---- Below ----
      finger: pitched([28, 33, 38, 43, 48], 1.5, (p, f) => {
        const out = p.lp([[0, 3400], [0.12, 1500], [1.4, 800]], 0.6, p.drive(1.6));
        string(p, f, out, { len: 1.5, v: 0.75, ring: 2.6, dull: 0.5, pick: 0.5, at: 0.2, rate: 24000, cut: 1.48 });
        p.osc('sine', f, [[0, 0], [0.004, 0.6], [0.4, 0.42], [1.47, 0]], out); p.osc('triangle', f * 2, [[0, 0], [0.004, 0.18], [0.3, 0]], out);
      }),
      // Slapped with the side of the thumb, so that the string hits the last fret before it sings.
      thumb: pitched([28, 33, 38, 43], 1.1, (p, f) => {
        const out = p.comp(-20, 6, 4, 0.003, 0.09, p.drive(1.5)), eq = p.peak(520, 0.8, -4, p.peak(1900, 0.8, 3, p.lp([[0, 4200], [0.2, 2000], [1, 1300]], 0.5, out)));
        string(p, f, eq, { len: 1.1, v: 0.95, ring: 2.6, dull: 0.2, pick: 1, at: 0.4, cut: 1.08 });
        p.osc('sine', f, [[0, 0], [0.003, 0.62], [0.35, 0.42], [1.08, 0]], out); p.noise([[0, 0], [0.0006, 0.3], [0.009, 0]], p.bp(2800, 0.8, out));
      }),
      // And pulled off the wood with one finger, so that it snaps back.
      tug: pitched([40, 45, 50, 55], 0.7, (p, f) => {
        const out = p.hp(110, 0.5, p.peak(2300, 0.8, 4, p.lp([[0, 5600], [0.16, 2800], [0.7, 1600]], 0.5, p.drive(1.6))));
        string(p, f, out, { len: 0.7, v: 0.95, ring: 1.1, dull: 0.18, pick: 1, at: 0.11, cut: 0.68 }); p.osc('sine', f, [[0, 0], [0.002, 0.4], [0.25, 0.22], [0.68, 0]], out);
        p.noise([[0, 0], [0.0005, 0.5], [0.006, 0.14], [0.014, 0]], p.bp(3300, 0.7, out));
      }),
      // An organ that knocks. The low half of it is the bass of every hut that ever had a mirror ball.
      organ: pitched([28, 33, 38, 43, 48, 53, 58, 63, 68, 73], 0.7, (p, f) => {
        const out = p.lp(Math.min(7000, 1200 + f * 8), 0.5, p.drive(1.5));
        for (const [k, v, d, on] of [[1, 0.62, 0.68, 0.8], [2, 0.42, 0.68, 0.5], [3, 0.34, 0.2, 0.2], [4, 0.16, 0.6, 0.5], [6, 0.12, 0.09, 0.2], [9, 0.05, 0.05, 0.2]]) p.osc('sine', f * k, [[0, 0], [0.0025, v], [d * 0.3, v * on], [d, 0]], out);
        p.noise([[0, 0], [0.0006, 0.2], [0.006, 0]], p.bp(2400, 0.9, out));
      }),

      // ---- In the middle ----
      // One coil, no dirt, four thin strings, up and down all night.
      scratch: { strum: true, len: 0.42, ch: 2, make(p, c) {
        const out = p.hp(420, 0.6, p.peak(2600, 0.8, 5, p.lp(7600, 0.5, p.drive(1.25)))), L = p.pan(-0.8, out), R = p.pan(0.8, out);
        c.pad.slice(-4).forEach((m, i) => { const how = { len: 0.42, v: 0.5, ring: 1, dull: 0.24, pick: 0.85, at: 0.13, cut: 0.4 }; string(p, hz(m), L, { ...how, when: i * 0.0032 }); string(p, hz(m) * 1.0018, R, { ...how, when: 0.005 + i * 0.0032, at: 0.1 }); });
      } },
      // Violins without their bows.
      pizz: pitched([55, 60, 65, 70, 75, 80, 85], 0.55, (p, f) => {
        const out = p.hp(170, 0.5, p.peak(420, 1, 4, p.peak(1100, 1, 3, p.lp(5200, 0.5))));
        for (const [cents, when, v] of [[0, 0, 0.8], [5, 0.007, 0.5], [-6, 0.013, 0.45]]) string(p, f * 2 ** (cents / 1200), out, { len: 0.55, when, v, ring: 0.62, dull: 0.72, pick: 0.42, at: 0.27, cut: 0.53 });
      }),
      // Little rubber feet that push the strings onto the metal, and a wah that quacks once per note.
      clav: pitched([47, 52, 57, 62, 67, 72, 77, 82], 0.55, (p, f) => {
        const out = p.hp(190, 0.6, p.peak(1500, 1, 6, p.lp([[0, 1500], [0.014, 4600], [0.12, 2300], [0.5, 1300]], 1.8, p.drive(1.7))));
        string(p, f, out, { len: 0.55, v: 0.9, ring: 0.85, dull: 0.18, pick: 0.95, at: 0.1, cut: 0.54 }); string(p, f * 1.0025, out, { len: 0.55, v: 0.45, when: 0.001, ring: 0.7, dull: 0.2, pick: 0.95, at: 0.31, cut: 0.54 });
        p.noise([[0, 0], [0.0005, 0.35], [0.008, 0]], p.bp(2300, 1, out));
      }),
      // Every key at a place of its own, one to the left, the next one to the right, and the higher the further out: a piano as wide as the house.
      piano: { strum: true, len: 1.25, ch: 2, make(p, c) {
        const out = p.hp(120, 0.5, p.peak(2400, 0.7, 4, p.drive(2.4))), low = c.bass + (c.bass < 36 ? 24 : 12), all = [low, low + 12, ...c.pad, c.pad.at(-1) + 12];
        all.forEach((m, i) => { const x = (i % 2 ? 1 : -1) * (0.6 + 0.4 * i / (all.length - 1)), v = i < 2 ? 0.13 : m === all.at(-1) ? 0.07 : 0.11; hammer(p, hz(m), p.pan(x, out), v * 1.2, 1.25, -2); hammer(p, hz(m), p.pan(x * -0.5, out), v * 0.4, 1.25, 6); });
        p.noise([[0, 0], [0.0008, 0.2], [0.02, 0]], p.bp(900, 0.6, out), 'pink');
      } },
      ivory: pitched([55, 60, 65, 70, 75, 80, 85, 90], 1.3, (p, f) => {
        const out = p.peak(2600, 0.7, 4, p.drive(2)); hammer(p, f, out, 0.3, 1.3, -2.5); hammer(p, f, out, 0.26, 1.3, 2.5); p.noise([[0, 0], [0.0008, 0.12], [0.016, 0]], p.bp(1100, 0.6, out), 'pink');
      }),

      // ---- The sun ----
      // The lid of a barrel, hammered until it sang. Short notes ring. Long ones are rolled: two sticks with rubber noses, left and right, as fast as they go.
      tins: { ...pitched([65, 70, 75, 80, 85, 90], 1.5, (p, f) => {
        const blows = [[0, 1]]; for (let i = 0; i < 19; i++) blows.push([0.36 + i * 0.056, 0.13 + 0.09 * Math.min(1, i / 8)]);
        // Every blow adds to what is still ringing, each stick mostly on its own side. `d`: how long this part of the metal goes on.
        // Both sides have the same pitch, or the sum of them would go silent now and then on a telephone. What shimmers stands in the middle, a little sharp.
        for (const side of [-1, 1, 0]) {
          const out = p.hp(220, 0.5, p.peak(1150, 0.9, 3, p.lp(8200, 0.5, p.drive(1.15, p.pan(side * 0.5)))));
          const ring = (v, d, late) => {
            const a = [[0, 0]]; let level = 0, was = 0;
            for (const [i, [t, k]] of blows.entries()) { level *= Math.exp(-(t - was) / d); if (t) a.push([t, Math.max(1e-4, v * level)]); level = Math.hypot(level, k * (!i || !side ? 1 : i % 2 === (side > 0 ? 1 : 0) ? 1.25 : 0.5)); a.push([t + late, v * level]); was = t + late; }
            return [...a, [1.49, 0]];
          };
          const way = (k) => [[0, f * k * 1.006], [0.035, f * k]];
          if (!side) { p.osc('sine', way(1), ring(0.13, 0.5, 0.002), out, 5); p.osc('sine', way(2), ring(0.11, 0.3, 0.014), out, 6); continue; }
          for (const [k, v, d, late] of [[1, 0.28, 0.5, 0.002], [2, 0.28, 0.32, 0.014], [2.99, 0.09, 0.18, 0.003], [4.02, 0.14, 0.17, 0.005], [5.36, 0.06, 0.06, 0.001], [6.8, 0.05, 0.04, 0.001]]) if (f * k < 9500) p.osc('sine', way(k), ring(v, d, late), out);
          p.noise([[0, 0], [0.0007, 0.22], [0.011, 0]], p.bp(1500, 0.8, out), 'pink');
        }
      }), ch: 2 },

      // ---- Above ----
      // Sixteen violins, no two in tune with each other, which is why it sounds so expensive.
      strings: choir([56, 61, 66, 71, 76, 81, 86, 91], { cents: 27, width: 0.85, tone: (h, f) => h ** -0.9 * (0.45 + 0.9 * swell(f, 300, 130) + 0.8 * swell(f, 540, 190) + swell(f, 1200, 420) + 1.1 * swell(f, 2700, 900)) / (1 + (f / 5400) ** 3) }),
      // They slide up into it from the floor below. It takes them an eighth, so it is written an eighth early.
      swoop: { ...pitched([74, 79, 84, 89], 1.25, (p, f) => {
        for (const side of [-0.75, -0.3, 0.2, 0.7]) {
          const k = 1 + side * 0.005, at = 0.25 + 0.03 * p.r(), out = p.hp(300, 0.5, p.peak(2600, 0.8, 4, p.lp(Math.min(7000, f * 5), 0.5, p.pan(side))));
          const o = p.osc('sawtooth', [[0, f * 0.5 * k], [0.05, f * 0.52 * k], [at, f * k], [1.24, f * k]], [[0, 0], [0.05, 0.1], [at, 0.24], [0.8, 0.2], [1.24, 0]], out);
          p.osc('sine', 5.6 + side, [[0, 0.0001], [at + 0.05, 0.0001], [at + 0.3, 16], [1.24, 16]], o.detune);
        }
      }), ch: 2 },
      // And down again, all the way, like somebody who has sat down on a chairlift that was not there.
      sigh: { ...pitched([74, 79, 84], 1, (p, f) => {
        for (const side of [-0.7, -0.25, 0.3, 0.75]) {
          const k = 1 + side * 0.005, out = p.hp(260, 0.5, p.peak(2600, 0.8, 3, p.lp([[0, Math.min(6500, f * 5)], [0.98, 1200]], 0.5, p.pan(side))));
          p.osc('sawtooth', [[0, f * k], [0.16 + 0.03 * p.r(), f * k * 0.99], [0.98, f * k * 0.42]], [[0, 0], [0.03, 0.24], [0.25, 0.2], [0.98, 0]], out);
        }
      }), ch: 2 },
      brass: { ...pitched([55, 60, 65, 70, 75, 80, 85], 1.2, (p, f) => blow(p, f, { sides: [-0.45, 0.05, 0.5], len: 1.2, bell: 8, box: 1300 })), ch: 2 },
      bones: pitched([41, 46, 51, 56, 61, 66], 0.9, (p, f) => blow(p, f, { sides: [-0.02, 0.03], len: 0.9, bell: 11, box: 620, top: 3600, scoop: 0.95 })),
      stabs: { strum: true, len: 0.55, ch: 2, make(p, c) { c.pad.forEach((m, i) => blow(p, hz(m), { sides: [-0.7 + i * 0.12, 0.65 - i * 0.1], len: 0.55, bell: 7, box: 1200, a: 0.13 })); } },
    },
  };
};
