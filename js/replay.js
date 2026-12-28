// Remembers the last few seconds of the ride, keeps the biggest air of the run, and plays it back.
// Everything that draws the rider reads only the rider state, so a replay is just that state fed in again.
const EVERY = 1 / 62, KEEP = 660;       // samples per second, samples held
const BEFORE = 0.9, AFTER = 1.0;        // seconds either side of the jump

// Copy a tree of numbers, strings, arrays and plain objects into one of the same shape, reusing what is there.
function copy(o, s) {
  for (const k in s) {
    const v = s[k];
    if (v && typeof v === 'object') { if (!o[k] || typeof o[k] !== 'object') o[k] = Array.isArray(v) ? [] : {}; copy(o[k], v); } else o[k] = v;
  }
  return o;
}
function blend(o, a, b, t) {
  for (const k in a) {
    const x = a[k], y = b[k];
    if (typeof x === 'number') o[k] = typeof y === 'number' ? x + (y - x) * t : x;
    else if (x && typeof x === 'object') { if (!o[k] || typeof o[k] !== 'object') o[k] = Array.isArray(x) ? [] : {}; if (y && typeof y === 'object') blend(o[k], x, y, t); else copy(o[k], x); } else o[k] = x;
  }
  return o;
}

export class Replay {
  constructor(bus) {
    this.ring = []; this.reset();
    bus.on('takeoff', (e) => { if (this.live) { this.up = this.clock; this.note('takeoff', e); } });
    bus.on('land', (e) => {
      if (!this.live) return;
      this.note('land', e);
      if (e.air > this.record && this.up !== null) { this.record = e.air; this.want = { from: this.up - BEFORE, up: this.up, down: this.clock, to: this.clock + AFTER, air: e.air }; }
      this.up = null;
    });
    bus.on('pop', (e) => { if (this.live) this.note('pop', e); });
    bus.on('respawn', () => { if (this.live && this.want) this.cut(this.clock); });
  }
  reset() { this.clock = 0; this.since = 1; this.n = 0; this.up = null; this.record = 1.1; this.want = null; this.best = null; this.events = []; this.live = false; }
  note(name, data) { this.events.push({ at: this.clock, name, data }); if (this.events.length > 60) this.events.shift(); }

  // Once per frame while riding.
  update(R, dt) {
    this.live = true;
    this.clock += dt; this.since += dt;
    if (this.since >= EVERY) {
      this.since = 0;
      const i = this.n++ % KEEP; let f = this.ring[i]; if (!f || f.kept) f = this.ring[i] = { at: 0, R: {}, kept: false }; // what a clip was given is never written again
      f.at = this.clock; copy(f.R, R);
    }
    if (this.want && this.clock >= this.want.to) this.cut(this.want.to);
  }
  // Lift the jump out of the ring so later riding cannot overwrite it. Its moments stay in there as well: the next jump may need some of
  // them for its run-up. None is copied, as a few hundred of them at once would be a hitch on a slow phone.
  cut(end) {
    const { from, up, down, air } = this.want, frames = [];
    this.want = null;
    for (let i = Math.max(0, this.n - KEEP); i < this.n; i++) {
      const f = this.ring[i % KEEP];
      if (f.at >= from && f.at <= end) { f.kept = true; frames.push(f); }
    }
    if (frames.length > 20) this.best = { frames, up: up - frames[0].at, down: down - frames[0].at, length: frames[frames.length - 1].at - frames[0].at, air, events: this.events.filter((e) => e.at >= frames[0].at && e.at <= end).map((e) => ({ ...e, at: e.at - frames[0].at })) };
  }

  // An avalanche has them. The last moment before it that makes a picture: with the wall close behind, and if they were in the air just then, all the better.
  keep() {
    const from = this.ring[Math.max(0, this.n - KEEP) % KEEP]?.at ?? 0; let at = null, most = -9;
    for (let i = Math.max(0, this.n - KEEP); i < this.n; i++) {
      const f = this.ring[i % KEEP], { mode, slide, height } = f.R; if (f.at < from + 1.2 || mode === 'crash' || !slide.on) continue;
      const s = -Math.abs(Math.log(Math.max(slide.gap, 1) / 12)) + (mode === 'air' ? Math.min(0.9, 0.3 * height) : 0); if (s > most) { most = s; at = f.at; }
    }
    if (at === null) return;
    this.want = { from: at - 1.1, up: at - 0.01, down: at + 0.01, to: at + 0.1, air: 0 }; this.cut(at + 0.1); this.live = false;
  }

  // ---- Playback -------------------------------------------------------------------------
  rewind() { this.live = false; this.pos = 0; this.i = 0; this.e = 0; this.R = copy({}, this.best.frames[0].R); return this.R; }
  // Move on by dt; past events are passed to `emit` as they come up. Returns false when the clip is over.
  play(dt, emit) {
    const { frames, events, length } = this.best, t0 = frames[0].at;
    this.pos += dt;
    const t = Math.min(this.pos, length - 1e-3);
    while (this.i < frames.length - 2 && frames[this.i + 1].at - t0 <= t) this.i++;
    const a = frames[this.i], b = frames[this.i + 1], R = this.R;
    blend(R, a.R, b.R, Math.min(1, Math.max(0, (t + t0 - a.at) / (b.at - a.at || 1))));
    const q = R.q, l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; for (let i = 0; i < 4; i++) q[i] /= l;
    while (this.e < events.length && events[this.e].at <= t) { const e = events[this.e++]; if (emit) emit(e.name, e.data); }
    return this.pos < length;
  }
  // The state at one moment of the clip, 0..1 through the flight.
  flight(k) { const { frames, up, down } = this.best, t = frames[0].at + up + (down - up) * k; return frames.reduce((p, f) => (Math.abs(f.at - t) < Math.abs(p.at - t) ? f : p)).R; }
}
