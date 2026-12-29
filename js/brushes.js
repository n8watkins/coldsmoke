// Brushes, for songs that should not wake anybody: wires going round on the skin, wires laid flat on it, and a cymbal that is only touched.
export const brushes = ({ shot, strike, pitched }) => ({
  swish: { variants: 3, ...shot(0.8, (p) => { for (const side of [-0.6, 0.6]) p.noise([[0, 0], [0.2 + 0.1 * p.r(), 0.7], [0.45, 0.3], [0.78, 0]], p.hp(1300, 0.5, p.lp(5200, 0.4, p.pan(side)))); }, 2) },
  tap: { variants: 3, ...shot(0.22, (p) => {
    const skin = p.r.range(195, 210); p.osc('sine', [[0, skin * 1.5], [0.012, skin]], [[0, 0], [0.002, 0.5], [0.09, 0]]);
    for (const side of [-0.4, 0.4]) { const out = p.hp(700, 0.5, p.lp(6800, 0.4, p.pan(side))); p.noise([[0, 0], [0.003, 0.9], [0.03, 0.4], [0.2, 0]], out, 'pink'); p.noise([[0, 0], [0.002, 0.35], [0.05, 0]], out); }
  }, 2) },
  ping: { variants: 2, ...shot(1.2, (p) => {
    const out = p.hp(2800, 0.5, p.lp(9000, 0.4)); p.metal(p.r.range(500, 520), [[0, 0], [0.001, 0.7], [0.07, 0.2], [1.18, 0]], out);
    for (const [f, a] of [[2870, 0.1], [4310, 0.07]]) p.osc('sine', f, strike(a, 0.7), out); p.noise([[0, 0], [0.001, 0.9], [0.012, 0]], p.bp(5200, 0.7, out));
  }) },
  // And whoever plays the double bass next to them. The band's own bass is all string, and a phone leaves nothing of it: this one has its box
  // with it, so the overtones ring on for a while, each a little shorter than the one below.
  doghouse: pitched([29, 34, 39, 44, 49], 1.6, (p, f) => {
    const out = p.lp([[0, 2400], [0.08, 1500], [1.5, 600]], 0.5, p.peak(230, 0.9, 3, p.drive(1.5)));
    p.osc('sine', f, [[0, 0], [0.006, 1], [0.25, 0.7], [1.55, 0]], out);
    for (const [k, v, len] of [[2, 0.36, 1.3], [3, 0.26, 0.95], [4, 0.2, 0.7], [5, 0.14, 0.55], [6, 0.1, 0.45], [8, 0.06, 0.3]]) p.osc('sine', f * k * (1 + k * k * 0.00015), [[0, 0], [0.004, v], [len * 0.4, v * 0.5], [len, 0]], out);
    p.noise([[0, 0], [0.002, 0.2], [0.02, 0]], p.bp(900, 1, out)); // the finger
  }),
});
