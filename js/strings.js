// A plucked string, worked out sample by sample (Karplus and Strong's idea): a burst of noise as long as one period goes round and round
// a delay line and loses a little of its top every time. Web Audio's own delays cannot be made short enough for that.
//
// `ring` is how long it sounds, `dull` how fast the top goes, 0 to 1, `pick` how hard the plectrum is, `at` where along the string it strikes.
// A string that ends in a dark amplifier can be worked out at half the `rate` for half the price.
export function pluck(p, f, len, { ring = 3, dull = 0.35, pick = 0.6, at = 0.17, rate = p.ctx.sampleRate } = {}) {
  const { r } = p, n = Math.round(len * rate), out = new Float32Array(n), b = 0.5 * dull;
  let N = Math.floor(rate / f - b), d = rate / f - b - N; if (d < 0.15) { N--; d++; }
  const a = (1 - d) / (1 + d), g = 10 ** (-3 / (f * ring)), comb = Math.max(1, Math.round(N * at)), burst = new Float32Array(N);
  let lp = 0, dc = 0;
  for (let i = 0; i < N; i++) { lp += (r() * 2 - 1 - lp) * (0.15 + 0.85 * pick); burst[i] = lp; dc += lp / N; }
  let prev = 0, ax = 0, ay = 0;
  for (let i = 0; i < n; i++) {
    let x = i < N ? burst[i] - dc - (i >= comb ? burst[i - comb] - dc : 0) : 0;
    if (i >= N) { const y = out[i - N], s = g * ((1 - b) * y + b * prev); prev = y; ay = a * s + ax - a * ay; ax = s; x += ay; }
    out[i] = x;
  }
  const buf = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: rate }); buf.getChannelData(0).set(out);
  return buf;
}
// The same, played into a node: at once or after `when` seconds, `v` loud, and stopped by a palm if `cut` is given.
export function string(p, f, to, { len = 2, v = 1, when = 0, cut, ...how } = {}) {
  const s = p.ctx.createBufferSource(), work = () => { s.buffer = pluck(p, f, len, how); };
  if (p.later) p.later.push(work); else work(); // see Bank.render in audio.js
  s.connect(p.amp(cut ? [[0, v], [when + cut * 0.6, v], [when + cut, 0]] : v, to)); s.start(p.at + when);
  return s;
}
