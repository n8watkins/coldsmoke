// The run that never ends, as the game plays it. While somebody rides one mountain the next goes up beside it, a few milliseconds of every
// picture, and in the cloud between the two they are taken over to it. Why nobody feels that, and what comes after what, is in chain.js.
import { gl } from './gl.js';
import { planning, sculpting } from './course.js';
import { building } from './world.js';
import { surveying, COARSE } from './region.js';
import { Autopilot } from './autopilot.js';
import { CONDITIONS, lighting } from './atmosphere.js';
import { ENDLESS, TRIPS } from './levels.js';
import { mountainName } from './hud.js';
import { Slices } from './slices.js';
import { CLOUD, clearIn, cloudAt, legOf, seam } from './chain.js';
import { clamp, damp, lerp, norm, smooth } from './math.js';

const EDGE = 64;     // metres down a mountain with a cloud above it where a ride begins: in the last of it
const LEAST = 50;    // metres somebody has to have come for a board at the end
const AGAIN = 3;     // so many mountains may come to nothing before the game gives up

export class Endless {
  constructor(game) {
    Object.assign(this, { game, on: false, next: null, slices: null, made: [], legs: new Map(), skies: new Map(), here: null, was: null, to: null, k: 0, way: 0, far: 0, n: 0, before: null, hard: false });
    this.mix = { cond: {}, light: {} };
  }

  // ---- Which mountains ----------------------------------------------------------------------------
  // One object for each, because the game goes by which one stands.
  leg(run, n, taste, first, of = ENDLESS) {
    const key = [of.id, run, n, taste, first].join(), { legs } = this;
    if (!legs.has(key)) { if (legs.size > 60) legs.clear(); legs.set(key, { ...of, ...legOf(run, n, { taste, light: first }), id: of.id, run, taste, first, ...(of.chase && { bears: 0, company: 0 }) }); } // with an avalanche behind you there is nobody else out
    return legs.get(key);
  }
  // What the settings ask for, or a link: ?level=endless&seed=12 is run 12. The avalanche asks nobody what they would like.
  first(of = ENDLESS) {
    const { query, settings } = this.game, link = query.get('level') === of.id, light = link && CONDITIONS[query.get('cond') ?? -1]?.id;
    return this.leg((link && +query.get('seed')) || settings.seed, 0, of.chase ? 'chase' : settings.taste, light || settings.condition, of);
  }

  // ---- The ride -----------------------------------------------------------------------------------
  // Somebody sets off, down the mountain that stands.
  begin() {
    this.stop(); const { game } = this, { level, view } = game; if (!level.run) return;
    const { best, far = 0 } = game.entry(); this.before = { best, far };
    this.on = true; this.n = 1; this.far = 0; this.way = -this.gate; this.lost = 0;
    this.here = { cond: view.cond, light: view.light }; this.skies.set(this.here.cond.id, this.here);
    this.raise(this.after(level));
  }
  after({ id, run, leg, taste, first }) { return this.leg(run, leg + 1, taste, first, TRIPS.find((t) => t.id === id)); }
  // With another mountain above it, a mountain has no gate: there a ride begins where one comes out of the cloud.
  get gate() { return this.game.world.plan.cloud?.above ? EDGE : 0; }
  raise(level) {
    this.slices = new Slices(this.beside(level), (next) => { this.next = next; }, (e) => {
      if (gl?.isContextLost()) return; // then nothing can be built, and the game is about to start the picture afresh
      if (++this.lost > AGAIN) { this.note(); return this.game.fail(e); }
      console.warn(e); this.clear(); this.raise(this.after(level));
    });
  }
  // Everything the next mountain needs, in slices (slices.js). Nothing of it is seen, heard or felt before over() goes there.
  *beside(level) {
    const { game } = this, { view, regionP, coarseP } = game, keep = (part) => { this.made.push(part); return part; };
    const sky = this.to = yield* this.sky(level.light), { sun } = sky.light;
    const plan = yield* planning(level.seed, level), region = yield* surveying(plan, regionP.res, regionP), coarse = coarseP === regionP ? region : yield* surveying(plan, COARSE, coarseP);
    const field = yield* sculpting(plan, region), world = yield* building(plan, field, region, coarse);
    const ground = keep(view.terrain.twin()); yield* ground.raising(plan, field, region); yield* ground.lighting(sun, world.trees);
    const forest = keep(game.forest.twin()); yield* forest.raising(world); yield* forest.lighting(sun);
    const props = keep(game.props.twin()); yield* props.raising(world); props.soften(ground);
    const signs = keep(game.signs.twin()); yield* signs.raising(world);
    const plumes = yield* game.particles.surveying(world, region), bears = yield* game.bears.raising(world, level), company = yield* game.company.raising(world);
    return { level, sky, world, ground, forest, props, signs, plumes, bears, company, pilot: yield* Autopilot.rising(world, { seed: level.seed }) };
  }
  *sky(id) {
    if (!this.skies.has(id)) { const cond = CONDITIONS.find((c) => c.id === id) || CONDITIONS[0]; this.skies.set(id, { cond, light: yield* lighting(cond) }); }
    return this.skies.get(id);
  }
  // Once a picture. Where there is nothing but white to look at, and while the ride stands still, nobody minds if it takes a little longer. A picture
  // that comes late for it (hard), or for a piece of work that could not be cut any smaller, does not mean that the card has too many dots to paint.
  work(real) {
    const { slices, game } = this; this.hard = false; if (!this.on || !slices || slices.done) return;
    const still = game.state === 'pause', white = !still && game.view.white > 0.97, from = performance.now(); slices.run(still ? 8 : white ? 12 : clamp(real * 120, 1, 4)); this.hard = white || performance.now() - from > 6;
  }

  // After every step of the ride: is this as far as this mountain goes? If the next is not there yet, the cloud goes on.
  step() {
    if (!this.on) return;
    const { ride, world, avalanche } = this.game, { d } = ride.state, { finish } = world.plan.marks; if (!avalanche?.took) this.far = Math.max(this.far, this.way + d); // the rest of the way one is carried
    if (d >= finish && this.next) this.over(this.next);
    else if (d >= finish + CLOUD.lap + CLOUD.land) { const by = seam(world.plan, world.plan, d); this.way += d - by.d; this.along(world, by); this.game.company.along(by); }
  }
  // Whoever rides, the camera, their tracks and what flies about them, x, y and z metres on.
  along(world, by) {
    const { ride, rider, chase, trails, particles, view, avalanche } = this.game;
    ride.carry(world, by); avalanche?.shift(by); rider.pose.shift(by); chase.shift(world, by); trails.shift(by); particles.shift(world, by); view.shift(by);
  }
  over(next) {
    const { game } = this, { view, ride } = game, { world, level, sky } = next, { d } = ride.state, by = seam(game.world.plan, world.plan, d);
    this.along(world, by); this.way += d - by.d; this.n++;
    // The mountain. What drew the last one draws this one now, and what stood there is given back.
    view.terrain.take(next.ground); view.trees = world.trees; game.forest.take(next.forest); game.props.take(next.props); game.signs.take(next.signs); game.pipework.setWorld(world); game.particles.hoist(next.plumes);
    this.made.length = 0; this.next = null;
    // Everybody on it, and whoever has to know where they are.
    game.others.setWorld(world); game.company.take(next.company, by); game.bears.take(next.bears);
    game.cinema.setWorld(world); game.mirror.world = null; game.demo.settle(world); game.pilot = next.pilot; game.pilot.lastD = by.d; game.replay.reset();
    Object.assign(game, { world, level, on: level, seed: level.seed, mountain: mountainName(level.seed), condition: sky.cond });
    // The sky behind the white. What is left of the old light goes by itself, see air().
    this.to = null; if (sky !== this.here) { this.was = this.here; this.k = 1 - this.k; this.here = sky; view.atmos.set(sky.cond, sky.light); } else { this.was = null; this.k = 0; }
    this.note(); game.ui.further(world.plan, { name: game.mountain, n: this.n });
    this.raise(this.after(level));
  }

  // ---- The cloud ----------------------------------------------------------------------------------
  // How deep in it whoever we look at is, wherever that is: on a ride, behind a menu, in the wardrobe. And if the light of the next mountain is
  // another one, it changes in there, half of it on the way in and half on the way out.
  air(R, dt) {
    const { game } = this, { view, company, world } = game, w = view.white = world.plan.cloud ? cloudAt(world.plan, -R.pos[2]) : 0;
    view.snowfall = w > 0.01 ? Math.max(view.cond.snowfall, 0.5 * w) : undefined; if (company) company.clear = clearIn(w);
    if (!this.on) return;
    const { finish } = world.plan.marks, up = R.d < finish / 2, other = up ? this.was : this.to, near = other && other !== this.here && (up ? R.d < CLOUD.open : R.d > finish - CLOUD.close);
    this.k = damp(this.k, near ? 0.5 * smooth(0.3, 1, w) : 0, 3, dt);
    if (this.k > 0.004 && other) { between(this.here, other, this.k, this.mix); view.cond = this.mix.cond; view.light = this.mix.light; return; }
    this.k = 0; view.cond = this.here.cond; view.light = this.here.light;
  }

  // ---- The end ------------------------------------------------------------------------------------
  // Written down as it goes: on every new mountain, whenever the ride stands still, and however it ends. Nobody knows beforehand when they will have
  // had enough, and a page may be closed or lose its graphics at any time.
  note(score = this.game.ride.state.score) {
    const { game } = this, e = game.entry(); if (!this.on || game.bot) return;
    e.far = Math.max(e.far || 0, Math.round(this.far)); e.best = Math.max(e.best, score); game.keep('levels');
  }
  // What it came to, for the board at the end.
  tally() {
    const { game, before } = this, r = game.result = { ...game.ride.tricks.results(), far: this.far, mountains: this.n, ...game.avalanche?.story };
    this.note(r.score); game.banked = { best: before.best, isNew: r.score > before.best, far: before.far, farther: r.far > before.far }; game.bus.emit('enough', r);
  }
  // Enough for today. False if there is nothing to look back on.
  leave() { if (!this.on || this.far < LEAST) return false; if (!this.game.avalanche?.took) this.tally(); this.game.results(); return true; }
  // Whatever was going up beside the ride is left as it is.
  stop() {
    if (!this.on) return;
    const { view } = this.game; this.note(); this.on = false; this.clear(); this.was = this.to = null; this.k = 0;
    if (this.here) { view.cond = this.here.cond; view.light = this.here.light; }
  }
  clear() { this.slices?.drop(); this.slices = this.next = null; for (const part of this.made.splice(0)) part.free(); }
}

// Two skies at once, k of the second. Which way the light falls on the mountain, and what hangs in the sky, is that of the first: only the bright patch in the
// cloud wanders over to where it will be (`toward`). By day there is ten times as much light as by night, and a tenth of that is still a night's worth: so the
// light goes in steps that look alike, or dusk would fall at once.
const lum = ({ skyE: s, sunCol: c }) => 0.3 * (s[0] + 0.3 * c[0]) + 0.6 * (s[1] + 0.3 * c[1]) + 0.1 * (s[2] + 0.3 * c[2]);
export const share = (p, q, k) => (Math.abs(q / p - 1) < 0.01 ? k : (p * (q / p) ** k - p) / (q - p)); // how much of q makes k of the way from p to it
export function between(a, b, k, to) {
  Object.assign(to.cond, a.cond); Object.assign(to.light, a.light); to.light.toward = norm(a.light.sun.map((x, i) => lerp(x, b.light.sun[i], k)));
  for (const [out, p, q, by, names] of [[to.cond, a.cond, b.cond, k, ['exposure', 'haze', 'snowfall', 'night', 'dusk', 'air', 'tint', 'grade', 'glow']], [to.light, a.light, b.light, share(lum(a.light), lum(b.light), k), ['sunCol', 'sh', 'skyE']]])
    for (const n of names) out[n] = typeof p[n] === 'number' ? lerp(p[n], q[n], by) : p[n].map((x, i) => lerp(x, q[n][i], by));
}
