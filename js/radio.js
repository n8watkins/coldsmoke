// What a radio has besides its stations: the hiss between two of them, and a shelf for songs of your own.
import { clamp, rng } from './math.js';

const r = rng(94);

// A dial being turned: hiss that wanders, crackle, and the whistle of something passed on the way. Starts at once, sinks to a murmur if it has
// to go on for longer, and stops when the function it returns is called.
export function hiss({ p, ctx, radio }) {
  const t = ctx.currentTime, out = p.amp(0, radio), g = out.gain, f = r.range(1300, 2100), src = [];
  g.setTargetAtTime(0.2, t, 0.008); g.setTargetAtTime(0.05, t + 1.1, 0.4);
  p.at = t;
  const wide = p.hp(300, 0.5, p.lp(7000, 0.5, p.amp(0.5, out)));
  src.push(p.noise(0.5, wide, 'pink'), p.noise(0.9, p.bp([[0, f], [0.16, f * 2.2], [0.34, f * 0.7], [0.6, f * 1.5], [1.4, f]], 1.6, out)), p.noise(0.8, wide, 'crackle'));
  p.osc('sine', [[0, f * 1.6], [0.18, f * 0.45], [0.3, f * 0.3], [0.5, f * 1.1], [0.72, f * 0.2]], [[0, 0], [0.03, 0.12], [0.2, 0.05], [0.32, 0.1], [0.72, 0]], out);
  p.at = 0;
  return () => {
    const now = ctx.currentTime;
    g.cancelScheduledValues(now); g.setTargetAtTime(0, now, 0.05);
    for (const s of src) s.stop(now + 0.4);
  };
}

// Sound files from this device, played one after the other. The page reads them where they are: nothing is copied, sent or kept.
export class Shelf {
  // Some browsers have no file chooser to offer, and then there is no such station.
  static get works() { try { const i = document.createElement('input'); i.type = 'file'; return i.type === 'file' && !i.disabled && !!URL.createObjectURL; } catch { return false; } }

  static takes(f) { return /^(audio|video)\//.test(f.type) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|weba|webm)$/i.test(f.name); }

  constructor() { this.songs = []; this.order = []; this.bad = new Set(); this.at = 0; this.shuffle = false; this.playing = false; this.loud = 0; this.count = this.last = 0; this.onChange = null; }
  get now() { return this.songs[this.order[this.at]] || null; }
  get title() { return this.now ? nameOf(this.now) : ''; }
  get names() { return this.songs.map(nameOf); }
  get on() { return this.order.length ? this.order[this.at] : -1; } // which of `songs` it is

  fill(files) {
    this.stop();
    this.songs = [...files].filter(Shelf.takes);
    this.bad = new Set(); this.at = 0; this.sort();
    return this.songs.length;
  }
  // More on top of what is there. What is playing plays on; shuffled, the new ones are mixed in among what has yet to come.
  add(files) {
    const more = [...files].filter(Shelf.takes), from = this.songs.length;
    this.songs.push(...more);
    more.forEach((_, i) => this.order.splice(this.shuffle && this.order.length ? this.at + 1 + Math.floor(Math.random() * (this.order.length - this.at)) : this.order.length, 0, from + i));
    return more.length;
  }
  // One taken down again, by its place in `songs`. If it was the one playing, the one after it comes on.
  drop(i) {
    const at = this.order.indexOf(i), was = i === this.on;
    if (at < 0) return;
    this.songs.splice(i, 1);
    this.order = this.order.filter((k) => k !== i).map((k) => (k > i ? k - 1 : k));
    if (at < this.at) this.at--;
    if (this.at >= this.order.length) this.at = 0;
    if (!was || !this.playing) return;
    this.halt();
    if (this.songs.length) return this.play();
    this.playing = false; this.onChange?.();
  }
  // To one that somebody points out in the list.
  jump(i) {
    const at = this.order.indexOf(i);
    if (at < 0) return;
    this.at = at; this.bad.delete(this.now);
    if (this.playing) this.play();
  }
  // Shuffled or not, what is playing plays on.
  sort() {
    const now = this.order[this.at], all = this.songs.map((_, i) => i);
    if (this.shuffle) for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    if (this.shuffle && this.playing) { all.splice(all.indexOf(now), 1); all.unshift(now); }
    this.order = all; this.at = this.playing ? Math.max(0, all.indexOf(now)) : 0;
  }

  // Into the band's tape, so that the air, a crash and the pause do to these songs what they do to the game's own.
  wire(ctx, to) {
    if (this.ctx !== ctx) { this.ctx = ctx; this.gain = ctx.createGain(); this.gain.gain.value = 0.35; this.ear = ctx.createAnalyser(); this.wave = new Float32Array(2048); this.ear.fftSize = 2048; this.el = null; }
    this.gain.disconnect(); this.gain.connect(to);
  }
  async play() {
    const song = this.now, { ctx } = this;
    this.playing = !!song;
    if (!song) return;
    this.halt(); this.loud = 0.04; this.count = 0; // as loud as most songs are, until we have heard some of it
    if (!this.el) {
      const el = this.el = new Audio(); el.preload = 'auto';
      const s = ctx.createMediaElementSource(el); s.connect(this.gain); s.connect(this.ear);
      el.onended = () => this.next(); el.onerror = () => { if (this.url) this.open(this.now); };
    }
    this.url = URL.createObjectURL(song); this.el.src = this.url;
    this.onChange?.();
    if (ctx.state === 'running') this.go();
  }
  // Some phones only let a page start a file from inside a tap, and by now the tap is over. The band may play at any time, so the file goes that way.
  go() { const song = this.now; this.el.play().catch((e) => { if (e.name === 'NotAllowedError' && this.url && this.now === song) this.open(song); }); }
  // A page that may not play from an address made up on the spot can still read the file and unpack it, at the price of the memory.
  async open(song) {
    this.halt();
    try {
      const b = await this.ctx.decodeAudioData(await song.arrayBuffer());
      if (this.now !== song || !this.playing) return;
      const s = this.src = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.gain); s.connect(this.ear);
      s.onended = () => { if (this.src === s) this.next(); }; s.start();
    } catch { this.bad.add(song); if (this.now === song) this.next(); }
  }
  next(by = 1) {
    if (!this.playing || !this.songs.length) return;
    if (this.bad.size >= this.songs.length) { this.stop(); this.onChange?.('none'); return; }
    this.at += by;
    if (this.at >= this.order.length) { this.at = 0; if (this.shuffle) { this.playing = false; this.sort(); this.playing = true; } }
    if (this.at < 0) this.at = this.order.length - 1;
    if (this.bad.has(this.now)) return this.next(by);
    this.play();
  }
  halt() {
    if (this.url) { const { url } = this; this.url = null; this.el.pause(); this.el.removeAttribute('src'); this.el.load(); URL.revokeObjectURL(url); }
    if (this.src) { const s = this.src; this.src = null; s.stop(); s.disconnect(); }
  }
  stop() { if (this.playing) this.halt(); this.playing = false; }

  // The element has a clock of its own, so it has to be told when the page falls silent. And songs are made at all kinds of levels: a slow hand
  // on the fader brings each of them to about where the game's own are.
  tick() {
    if (!this.playing) return;
    const on = this.ctx.state === 'running';
    if (this.url && this.el.paused === on && !this.el.ended) { if (on) this.go(); else this.el.pause(); }
    const now = this.ctx.currentTime;
    if (!on || Math.abs(now - this.last) < 0.05) return;
    this.last = now;
    this.ear.getFloatTimeDomainData(this.wave);
    let e = 0; for (const x of this.wave) e += x * x;
    e /= this.wave.length;
    if (e < 1e-5) return; // a pause in the song is not a quiet song
    this.loud += (e - this.loud) * (e > 8 * this.loud ? 0.2 : Math.max(0.02, 1 / (2 + this.count++))); // quick at first, and when a quiet start turns loud
    const g = this.gain.gain, want = clamp(LEVEL / Math.sqrt(this.loud), 0.15, 2);
    g.setTargetAtTime(want, now, want < g.value ? 0.15 : 0.8);
  }
}
const nameOf = (song) => song.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
const LEVEL = 0.145; // station one, recorded and played from the shelf, comes out 0.9 dB quieter than when the band plays it: measured
