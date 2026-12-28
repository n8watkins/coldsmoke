// The run on which the mountain comes after you. Right below the gate the slope gives way, and from there a wall of snow runs down behind
// whoever rides, over one mountain after another (endless.js), until it has them. How far they get is what counts.
//
// Here is where its front is, how fast it goes, and what happens once it has them. What it looks like is in wall.js. All there is to know
// about it stands in `R.slide`, a part of the state of the rider like any other, so that a replay and the picture on the results have it too.
//
// How fast it is. It goes over every metre about as fast as they went over it themselves: so it is right behind a beginner and right behind somebody
// who is good, and nobody gets caught because a park is flat. But only within what such a thing can do. It never goes at a crawl, so whoever stops is
// done for. And it has no boost: what they gain with one is theirs. That is what tricks are for.
// On top of that it wants to be closer. The distance it is after goes up and down in waves, so there is a time to be afraid and a time to breathe,
// and it shrinks all the while. Somewhere in the third minute it is after them at the bottom of every wave, and from then on every boost counts.
// In the cloud between two mountains it comes no closer. There one sees nothing, so there nobody is caught. Nor does it while they are high up in the air:
// nobody up there can do anything about how fast they are, and it is no fun to be buried in the sky. It waits under them, and has them if they come down in it.
// A fall costs 20 to 50 metres, the faster the more. From further off one gets away with it.
import { CLOUD, cloudAt } from './chain.js';
import { clamp, damp, lerp, sat, smooth } from './math.js';

export const SLIDE = {
  edge: 9, breaks: 57,            // metres below the start where the slope gives way at the least, and how far down they are by then
  wait: 12, clear: 40,            // the seconds after which it does for whoever dawdles, once they are so far down: before that it would break below them. Who never sets off is left alone
  above: 48, lower: 8,            // it is that far above them if it can be, and no more than so much below `edge`: right under the skyline one sees little of it
  look: 1.8,                      // seconds one looks back at it when it breaks
  wake: 2.8, grow: 9,             // seconds until it is up to speed, and until it stands as high as it gets
  least: 0.45, more: 0.0018, most: 1.12, // as slow and as fast as it goes, in shares of how fast somebody goes there who lets it run. And the first grows, every second
  pull: 0.1,                      // m/s more or less for every metre that it is too far off or too close
  after: 62, closer: 0.25,        // the distance it is after, metres, and how much less that gets every second
  wave: 25, swell: 28,            // seconds from one wave to the next, metres up and down
  far: 105,                       // it is never further behind than this
  near: 30, slow: 0.12,           // from so close it takes longer about the rest, by so much at the very end: one can feel it for a while before it is there
  creep: 9,                       // m/s it does at least in a cloud, whoever sits down in there
  high: 3,                        // metres above the snow from which on it cannot have them
  up: 6,                          // metres further down that everybody is put after a fall. That much of its lead it does lose
  close: 16, away: 40,            // a close call: that near, and then this far again
  dark: 1.15, sit: 1.45, over: 5.7, // seconds after it has them: all is dark, they sit in what is left of it, the board comes up
  gone: 420,                      // metres past them where it is out of sight
};
const T = SLIDE, WAY = 512; // metres of their way that it remembers

// The distance it is after, t seconds after it broke. It comes for longer than it stays back.
export function after(t) {
  const x = (t % T.wave) / T.wave, w = x < 0.6 ? -Math.cos((x / 0.6) * Math.PI) : Math.cos(((x - 0.6) / 0.4) * Math.PI);
  return T.after - T.closer * t - T.swell * w;
}

// How fast somebody is on every metre of a run who just lets it run, m/s: the same sum as in Builder.slope(), course.js, but over the ground as it came out.
export function paceOf(plan) {
  const { P, groom, at, marks, cloud } = plan, out = new Float32Array(Math.ceil(marks.finish) + 1); let v = cloud?.above ? CLOUD.v : 7.5;
  for (let d = 0; d < out.length; d++) {
    const drop = at(P, d) - at(P, d + 1), a = Math.atan(drop), grip = lerp(0.068, 0.045, at(groom, d));
    v = Math.sqrt(Math.max(v * v + 2 * (10.5 * (Math.sin(a) - grip * Math.cos(a)) - 0.0041 * v * v) / Math.cos(a), 25)); out[d] = v;
  }
  return out;
}

// What a rider knows of it. Numbers only, see blend() in replay.js. on: it is on its way. t: seconds since the slope broke. d: how far down the mountain
// its front is, metres. v: how fast, m/s. gap: metres between it and them, from its thick part. big: how much of its height it has, 0..1. roll: metres its
// billows have rolled. arms: how far it reaches past them on both sides, 0..1. edge: where the slope broke, metres down. took: seconds since it has them, 0 until then.
export const noSlide = () => ({ on: 0, t: 0, d: -999, v: 0, gap: 999, big: 0, roll: 0, arms: 0, edge: -999, took: 0 });

export class Avalanche {
  constructor(game) { Object.assign(this, { game, on: false, seen: false, done: false, pace: null, of: null, track: new Float32Array(WAY) }); this.clear(); game.bus?.on('respawn', ({ d }) => this.carried(d)); }
  clear() { Object.assign(this, { waited: 0, least: T.away, calls: 0, close: 0, way: 0, put: 0, was: 0, down: 0, from: 0, done: false }); this.track.fill(0); }

  // Somebody sets off on a run that has one.
  begin() { const { game } = this, R = game.ride.state; Object.assign(R.slide, noSlide()); this.clear(); this.on = !!game.level.chase; this.was = R.d; this.from = game.endless.gate || 0; } // they are only put down there in a moment
  stop() { this.on = false; }
  // Has it got them? Then nobody rides any more, and the ride is over in a moment.
  get took() { return this.on && this.game.ride.state.slide.took > 0; }
  // For the board at the end: did it get them, how often did they get away once it was close, and how close was that, metres.
  get story() { return this.on ? { chased: true, caught: this.took, calls: this.calls, close: this.close } : null; }

  // Everything has moved, x, y and z metres: see Endless.along().
  shift({ z }) { const S = this.game.ride.state.slide; this.way += z; this.was -= z; if (S.on) { S.d -= z; S.edge -= z; } }

  // Somebody is set down again somewhere else, before the ride has got there. After a fall, or with the key, that is a few metres on. But right before a crevasse
  // it is on the far side of it, and those hundred metres are no lead and no distance that anybody has ridden: it comes along, and they do not count.
  carried(d) {
    const { game } = this, R = game.ride.state, S = R.slide, by = d - R.d - T.up; if (!this.on || !S.on || S.took || by <= 0) return;
    S.d += by; this.was += by; game.endless.way -= by;
  }

  // How fast somebody would be there who lets it run. It is long and heavy, so it does not follow every bump.
  paceAt(d) {
    const { plan } = this.game.world; if (this.of !== plan) { this.of = plan; this.pace = paceOf(plan); }
    const { pace } = this, n = pace.length; let sum = 0;
    for (let q = -30; q <= 30; q += 10) { const i = Math.round(d + q); sum += i < 0 || i >= n ? CLOUD.v : pace[i]; }
    return sum / 7;
  }
  // How fast they came down over every metre of the way: written down as they go, and read again when it gets there. How fast they were across it does not
  // count, or it would shoot through a pipe in which they go from wall to wall. Whoever lies somewhere for a while has been slow there.
  follow(R, dt) {
    if (dt <= 0) return;
    const { track } = this, i = Math.round(this.way + R.d); this.down = damp(this.down, clamp((R.d - this.was) / dt, 0, 60), 12, dt); this.was = R.d;
    if (i < this.put - 1) this.put = i + 1; else track[i & (WAY - 1)] = Math.min(track[i & (WAY - 1)], this.down); // set back up the hill, they do that piece once more
    for (; this.put <= i; this.put++) track[this.put & (WAY - 1)] = this.down;
  }
  // Where it is now, and not where they are: it does not slow down because somebody further down has just fallen over.
  theirs(S) { let sum = 0; for (let q = -2; q <= 2; q++) sum += this.track[Math.round(this.way + Math.min(S.d + 1.5 * q, S.d + S.gap)) & (WAY - 1)]; return sum / 5; }

  // On by dt seconds, after the ride has moved by t. The two differ while everybody looks at it break.
  step(dt, t = dt) {
    if (!this.on) return;
    const { game } = this, { plan } = game.world, R = game.ride.state, S = R.slide; this.follow(R, t);
    if (!S.on) {
      if (S.took) return void (S.took += dt); // it is long gone
      const down = R.d - this.from; this.waited += dt; if (down < T.breaks && (this.waited < T.wait || down < T.clear)) return;
      const edge = this.from + clamp(down - T.above, T.edge, T.edge + T.lower); Object.assign(S, noSlide(), { on: 1, edge, d: Math.max(edge, R.d - T.far) }); S.gap = R.d - S.d;
      game.bus.emit('slab', { gap: S.gap });
    }
    S.t += dt; S.big = smooth(0, T.grow, S.t) ** 0.6; S.roll += S.v * 0.55 * dt;
    if (S.took) return this.buried(R, S, dt);
    if (S.t >= T.look) this.seen = true;
    // How fast.
    const pace = this.paceAt(S.d), least = pace * (T.least + T.more * S.t);
    let want = Math.max(least, Math.min(this.theirs(S), pace * T.most) + T.pull * (S.gap - after(S.t))) * smooth(0, T.wake, S.t) * (1 - T.slow * (1 - sat(S.gap / T.near)));
    const up = R.mode === 'air' && R.height > T.high; if (up) { want = Math.min(want, this.down); S.v = Math.min(S.v, Math.max(this.down, T.creep)); }
    if (cloudAt(plan, R.d) > 0.4) want = Math.min(want, Math.max(this.down * 0.98, T.creep));
    S.v = damp(S.v, want, 1.4, dt); S.d = Math.max(S.d + S.v * dt, R.d - T.far); if (up) S.d = Math.min(S.d, R.d - 0.5); S.gap = R.d - S.d;
    S.arms = damp(S.arms, smooth(62, 20, S.gap), 1.6, dt);
    // Close calls count once they are away from it again.
    this.least = Math.min(this.least, S.gap);
    if (S.gap > T.away) {
      if (this.least < T.close) { this.close = this.calls++ ? Math.min(this.close, this.least) : this.least; game.bus.emit('outran', { gap: this.least }); game.ride.tricks.outran(this.least); }
      this.least = T.away;
    }
    if (S.gap <= 0) this.take(R, S);
  }

  // It has them. What the run was worth is known now, and the rest is only to look at.
  take(R, S) {
    const { game } = this; S.took = 1e-3; S.gap = 0;
    game.endless.tally(); game.replay.keep(R); game.ride.sweep(S.v);
    game.bus.emit('buried', { far: game.endless.far });
  }
  // First it takes them along, until all is dark. Then they sit in what it left behind, and it goes on down the valley without them.
  buried(R, S, dt) {
    const { game } = this, was = S.took; S.took += dt;
    S.v = damp(S.v, 27, 0.5, dt); S.d += S.v * dt; S.arms = damp(S.arms, 0, 1.5, dt);
    if (was < T.sit && S.took >= T.sit) { game.ride.dugOut(); game.settled(); S.d = Math.max(S.d, R.d + 34); game.bus.emit('dugout', {}); }
    S.gap = R.d - S.d;
    if (S.took > T.over) this.done = true;
    if (S.d > R.d + T.gone) S.on = 0;
  }
  // The first time on a visit one gets to see it break: the lens turns round for a moment, and time all but stands still, only not up there. Not for whoever
  // would rather have a still picture, and a jump or Enter ends it.
  get looking() { if (!this.on || this.seen || this.game.still.matches) return false; const { slide } = this.game.ride.state; return !!slide.on && !slide.took && slide.t < T.look; }
  skip() { if (this.looking) this.seen = true; else if (this.took && this.game.ride.state.slide.took > T.sit + 1) this.done = true; }
  // How dark it is around them, 0..1: the picture goes black over the moment in which they are put on the snow.
  get dark() { const { on, took } = this.game.ride.state.slide; return on && took ? smooth(T.dark - 0.75, T.dark, took) * (1 - smooth(T.sit + 0.05, T.sit + 0.9, took)) : 0; }
}
