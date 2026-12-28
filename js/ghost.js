// The ghost: somebody's run down the mountain of the day, or your own best, once more, beside you. And the tape of the run you are on, which is what the
// next one will ride beside. Which run it is says daybook.js, how it is drawn others.js; what a state is and how two of them become a ride, wire.js.
//
// It goes by the ride's own clock: both leave the gate at 0, and what stops or slows the one does so with the other.
import { Track, slate, write, headOf } from './wire.js';
import { dress, readLook } from './looks.js';
import { sat, smooth, lerp } from './math.js';

const HZ = 4, MOST = 480 * HZ + 1;    // states a second, and how many: as in standings.js, which takes no more
const AHEAD = 1000;                   // ms the track is told of beforehand. Then it always knows the state before and the one after
const FAINT = 0.35, OUT = 1;          // how far it has faded all the way down, so that nobody takes it for somebody who is there, and in how many seconds it goes at the end
const ASIDE = 1.9, FROM = 12, TO = 60; // metres it stands to your right at the gate, where every run begins on the same spot, and from where to where that is undone
const WIDE = 2.4, TIGHT = 1.1;        // metres between you two at which it begins to make room, and at which next to nothing of it is left
const ID = 'ghost', WHITE = '#ffffff';

export class Ghost {
  constructor(game) { this.game = game; this.track = new Track(); this.who = null; this.run = null; this.tape = []; this.next = Infinity; this.clock = this.fed = this.over = 0; this.dotted = false; }

  // Who comes along on the next run, from Daybook.ghost(), or nobody.
  bring(g) {
    const { others } = this.game, tape = g?.states, had = others?.list.includes(this.who); this.run = null;
    if (!others || !(tape?.length > 1)) { if (had) others.remove(ID); this.who = null; return this.dot(null); }
    const name = g.me ? 'You' : g.name || 'Somebody', like = `${name} ${g.look}`;
    if (!had || this.like !== like) { this.who = others.add({ id: ID, outfit: dress(readLook(g.look)), name, solid: false }); this.who.snow = null; } // it leaves a track, but the cloud behind a hard turn would hide what comes: so none of that
    this.like = like; this.run = tape; this.over = headOf(tape[tape.length - 1]).at; this.who.shown = false;
  }
  start() { this.tape = []; this.next = 0; this.clock = this.fed = 0; this.track.clear(); this.fresh = true; }

  // ---- The tape -------------------------------------------------------------------------------------------------------------------------
  note(R) { const D = slate(); write(D, R, 1, Math.round(R.time * 1000)); this.tape.push(D); }
  take(R) {
    if (R.time < this.next || this.tape.length >= MOST) return; this.note(R); this.next = Math.max(this.next + 1 / HZ, R.time + 0.6 / HZ);
  }
  // Over the line: the last state is that very moment, and the one before it goes if it is all but the same.
  end(R) {
    const { tape } = this; if (tape.length > 1 && R.time * 1000 - headOf(tape[tape.length - 1]).at < 50) tape.pop();
    this.note(R); this.next = Infinity; return tape;
  }

  // ---- The ride -------------------------------------------------------------------------------------------------------------------------
  // Once a picture. Your clock stops at the line. Whoever is still on the way behind you gets down all the same.
  step(dt, R, game) {
    const { who, run, track } = this; if (!run) return;
    if (game.state !== 'run') { who.shown = false; return this.dot(null); }
    this.clock = game.over ? this.clock + dt : R.time; const now = this.clock * 1000, Q = who.R;
    for (; this.fed < run.length; this.fed++) { const { at } = headOf(run[this.fed]); if (at > now + AHEAD) break; track.take(run[this.fed], at); }
    if (!track.step(now + track.behind, dt * 1000)) return;
    const past = (now - this.over) / 1000, gone = sat(past / OUT); who.shown = gone < 1; if (!who.shown) return this.dot(null);
    if (track.cut || this.fresh) { this.fresh = false; who.posed = false; if (who.path) game.trails.forget(who.path); }
    track.pour(Q, game.world); if (past > 0) this.coast(Q, Math.min(past, OUT), game.world); else this.beside(Q, game.world);
    // Two who let it run ride the same line, and one would ride inside the other. You can see through it, and through more of it the closer it is.
    const near = Math.hypot(Q.pos[0] - R.pos[0], Q.pos[1] - R.pos[1], Q.pos[2] - R.pos[2]);
    who.faint = lerp(Math.max(FAINT, 0.88 * smooth(WIDE, TIGHT, near)), 1, gone); this.dot(Q.d);
  }
  // At the gate it stands next to you.
  beside(Q, world) {
    const x = Q.pos[0], z = Q.pos[2], off = ASIDE * smooth(TO, FROM, Q.d); if (off > 0) this.lay(Q, x + off, z, world);
  }
  // The tape ends on the line, at full speed. From there it slides on, slower and slower, and is gone before it stands.
  coast(Q, t, world) {
    const { ring, n } = this.track, { V } = ring[n - 1], way = t - 0.3 * t * t; Q.pos[0] = V[0]; Q.pos[1] = V[1]; Q.pos[2] = V[2]; this.lay(Q, V[0] + V[3] * way, V[2] + V[5] * way, world); Q.speed *= 1 - 0.6 * t; Q.t = t;
  }
  // The same height over the snow, somewhere else.
  lay(Q, x, z, world) { const y = world.heightAt(x, z), up = y - world.heightAt(Q.pos[0], Q.pos[2]); Q.pos[0] = x; Q.pos[1] += up; Q.pos[2] = z; Q.groundY = y; Q.d = -z; Q.altitude = Q.pos[1]; }
  dot(d) { if (d === null && !this.dotted) return; this.dotted = d !== null; this.game.ui.lobby?.dot(ID, d, WHITE); }
  reset() { this.fresh = true; }
}
