// First Tracks teaches the six moves by having you do them. When the moment for a move comes, time almost stops until the right
// key is down, because nobody can read a sign at 80 km/h. Then it runs on, and slows once more when it is time to let go.
// It never waits for ever, and it does not teach what you have shown you can do.
//
// The hill says where: plan.lessons = [{ id, d0, d1 }], each stretch with at least two chances. This says when, through the `lesson`
// event, and `time` is how fast the world should run. What to press on which device is for the HUD to put in words.
import { movesIn } from './goals.js';
import { clamp } from './math.js';

const STILL = 0.07, LAST = 0.14;    // how fast time runs while it waits for a key to go down, and to come up
const EASY = 0.72;                  // and in between, while a new move is under way
const WAIT = 7, WAIT_UP = 3.5;      // seconds of the player's time before the world moves on without them
const LEAD = 3;                     // seconds before a stretch begins that it is announced
const READ = 1.7;                   // seconds that "that's it" stays up
const OK = { perfect: 1, clean: 1 };

export class Lessons {
  constructor(bus) {
    this.bus = bus; this.list = []; this.time = 1; this.on = false;
    bus.on('*', (name, e) => { if (this.on && name !== 'lesson') this.hear(name, e); });
  }
  // known: moves that need no teaching any more.
  set(world, known = []) {
    const { plan } = world; this.world = world; this.on = false; this.time = 1;
    this.list = (plan.lessons || []).map((l, i, all) => ({ ...l, n: i + 1, of: all.length, known: known.includes(l.id), done: false }));
    const lips = [...plan.lips, ...plan.kickers].map((k) => ({ d: k.d })).sort((a, b) => a.d - b.d);
    const rails = world.rails.map((r) => ({ d: -r.pts[2], x: r.pts[0] })).sort((a, b) => a.d - b.d);
    this.spots = { steer: world.gates || [], jump: lips, spin: lips, flip: lips, grab: lips, grind: rails };
  }
  start() {
    this.on = this.list.length > 0; this.time = 1; this.now = null; this.state = null; this.way = null;
    this.up = 0; this.waited = 0; this.tally = {}; this.tried = false; this.first = null;
    for (const l of this.list) l.done = l.known;
  }
  stop() { this.on = false; this.time = 1; this.say(null); }

  hear(name, e) {
    for (const m of movesIn(name, e)) {
      this.tally[m] = (this.tally[m] || 0) + 1;
      const l = this.now;
      if (l && l.id === m && this.state !== 'done' && this.state !== 'next') this.finish(l);
      // Someone who has done it twice of their own accord does not need to be told.
      else if (this.tally[m] >= 2) for (const o of this.list) if (o.id === m && o !== l) o.done = true;
    }
    if ((name === 'land' || name === 'crash' || name === 'grindEnd') && this.now && !this.now.done && this.tried) this.missed();
  }
  finish(l) { l.done = true; this.say(l, 'done'); this.up = READ; }
  missed() { this.tried = false; if (this.now.id !== 'steer') this.say(this.now, this.left(this.now) ? 'again' : null); this.up = READ; }

  say(l, state = null, more = null) {
    const way = more?.way || null;
    if (l === this.now && state === this.state && way === this.way) return;
    if (state !== this.state) this.waited = 0;
    this.now = l; this.state = state; this.way = way;
    this.bus.emit('lesson', { id: state ? l.id : null, n: l?.n ?? 0, of: this.list.length, state, way });
  }

  // The next place in this lesson's stretch to do the move.
  chance(l, d) { for (const s of this.spots[l.id]) if (s.d > d && s.d >= l.d0 && s.d <= l.d1) return s; return null; }
  left(l) { return !!this.chance(l, this.d + 12); }

  // R: the rider, keys: what the player holds, dt: the player's own seconds. Sets `time`.
  update(R, keys, dt) {
    this.time = 1;
    if (!this.on || R.mode === 'ready') return;
    this.d = R.d; this.up -= dt;
    if (R.mode === 'finish') { this.on = false; this.say(null); return; }
    if (this.state === 'done' && this.up > 0) return; // let them enjoy it
    // The stretch ends at its last take-off, but the lesson ends when the board is back on the snow.
    const l = this.tried && this.now && !this.now.done && R.mode !== 'ground' ? this.now : this.list.find((k) => !k.done && R.d < k.d1);
    if (!l || R.d < l.d0 - LEAD * Math.max(R.speed, 8)) { if (this.up <= 0 || this.state !== 'again') this.say(null); return; }
    if (l !== this.now) { this.tried = false; this.say(l, 'next'); }
    if (R.mode === 'crash' || R.rest || R.d < l.d0 - 6) return; // sat down in the middle of it: no hurry
    this[l.id](l, R, keys, dt);
  }

  // Hold the world still until it is done, within reason.
  wait(l, state, dt, way, most = state === 'release' ? WAIT_UP : WAIT, pace = state === 'release' ? LAST : STILL) {
    this.say(l, state, { way }); this.tried = true;
    if ((this.waited += dt) < most) this.time = pace;
  }

  steer(l, R, keys, dt) {
    const g = this.chance(l, R.d + 1); if (!g || R.mode !== 'ground') return;
    const t = (g.d - R.d) / Math.max(R.speed, 6), off = g.x - R.pos[0] - R.vel[0] * t, way = off > 0 ? 'right' : 'left';
    if (t > 1.7) return;
    if (Math.abs(off) < g.w * 0.3) { if (this.state !== 'next') this.say(l, 'hold', this); } // on line: let go
    else if (keys.steer * off > 0.3 * Math.abs(off) || g !== (this.first ||= g)) this.say(l, 'now', { way }); // on the way there: keep at it
    else this.wait(l, 'now', dt, way); // only the first gate is worth stopping the world for
  }

  jump(l, R, keys, dt) {
    const s = this.chance(l, R.d - 1.5); if (!s || R.mode !== 'ground') return;
    const t = (s.d - R.d) / Math.max(R.speed, 6);
    if (keys.jump) { // crouched: ride on to the edge, then let go
      if (t < 0.11) this.wait(l, 'release', dt); else { this.tried = true; this.say(l, 'hold'); if (t < 1.2) this.time = EASY; }
    } else if (t < 0.8 && t > 0.05) this.wait(l, 'now', dt);
  }

  spin(l, R, keys, dt) { this.turn(l, R, keys.steer, dt, Math.abs(R.air.spin), 0.75, 2.1, 2.75); }
  flip(l, R, keys, dt) { this.turn(l, R, keys.pitch, dt, Math.abs(R.air.flip), 1.12, 3.4, 5.1, 'back'); }
  // A rotation: press, keep holding, let go. need: seconds of air it takes. soon: radians after which a safe landing is worth taking,
  // sure: radians at which to let go whatever the rider thinks.
  turn(l, R, stick, dt, turned, need, soon, sure, way) {
    const a = R.air;
    if (R.mode !== 'air' || a.t < 0.1) return;
    const held = Math.abs(stick) > 0.3;
    if (!held && turned < 0.5) { if (a.eta > need && a.free) this.wait(l, 'now', dt, way); return; }
    if (!held) { if (this.state === 'release' || this.state === 'now') this.say(l, 'hold'); return; } // let go: nothing to add
    this.tried = true;
    const part = turned % Math.PI; // of the half turn (or half flip) under way
    if (turned > sure || (turned > soon && (a.now ? OK[a.now] && part > 1.4 : false))) this.wait(l, 'release', dt, way);
    else { this.say(l, 'hold', { way }); this.time = EASY; }
  }

  grab(l, R, keys, dt) {
    const a = R.air;
    if (R.mode !== 'air' || a.t < 0.12) return;
    if (!keys.grab) { if (a.eta > 0.6) this.wait(l, 'now', dt); return; }
    this.tried = true; this.say(l, a.eta < 0.3 ? 'release' : 'hold'); this.time = EASY;
  }

  grind(l, R, keys, dt) {
    if (R.mode === 'grind') { this.tried = true; this.say(l, 'hold'); return; }
    if (R.mode !== 'ground') return;
    // The rail that takes the least steering to reach.
    let best = null, off = 0;
    for (const s of this.spots.grind) {
      if (s.d < R.d + 2 || s.d > l.d1) continue;
      const t = (s.d - R.d) / Math.max(R.speed, 6); if (t > 2) break;
      const o = s.x - R.pos[0] - R.vel[0] * t; if (!best || Math.abs(o) < Math.abs(off)) { best = { s, t }; off = o; }
    }
    if (!best) return;
    // Turning takes time to work, so here the world only slows down.
    if (Math.abs(off) > 0.9) this.wait(l, 'now', dt, off > 0 ? 'right' : 'left', 5, clamp(best.t * 0.4, 0.3, 0.6));
    else { this.say(l, 'hold'); this.tried = true; this.time = EASY; }
  }
}
