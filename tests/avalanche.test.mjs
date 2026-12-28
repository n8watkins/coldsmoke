// The avalanche behind you (avalanche.js): when it breaks loose, that it stays close and is fair about it, and what happens once it has somebody.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Avalanche, SLIDE, after, noSlide, paceOf } from '../js/avalanche.js';
import { planCourse } from '../js/course.js';
import { CLOUD, cloudAt, legOf, seam } from '../js/chain.js';
import { AVALANCHE, ENDLESS, TRIPS, levelOf } from '../js/levels.js';
import { blankState } from '../js/physics.js';
import { Replay } from '../js/replay.js';
import { Bus } from '../js/bus.js';

const DT = 1 / 60, plans = new Map(), planOf = (n, run = 3) => { const k = `${run},${n}`; if (!plans.has(k)) { const l = legOf(run, n, { taste: 'chase' }); plans.set(k, planCourse(l.seed, l)); } return plans.get(k); };
// Somebody on their way down without a body: only how far they are and how fast. pace: in shares of how fast one goes there who lets it run.
class Ride {
  constructor({ pace = 1, still = true, chase = true, run = 3 } = {}) {
    this.pace = pace; this.run = run; this.n = 0; this.t = 0; this.way = 0; this.heard = []; this.bus = new Bus(); this.bus.on('*', (name, e) => this.heard.push([name, e]));
    const R = this.R = blankState(); R.mode = 'ground'; R.d = 0;
    this.game = { ride: { state: R, tricks: { outran: (g) => this.heard.push(['points', g]) }, sweep: (v) => { R.mode = 'crash'; this.swept = v; }, dugOut: () => { R.mode = 'ground'; this.dug = true; } }, bus: this.bus, still: { matches: still }, level: { chase }, world: { plan: planOf(0, run) }, endless: { far: 0, tally: () => { this.told = this.a.story; this.at = this.way + R.d; } }, replay: { keep: () => { this.kept = true; } }, settled: () => { this.settled = true; } };
    this.a = new Avalanche(this.game); this.a.begin(); this.speeds = paceOf(this.game.world.plan);
  }
  step(v = null) {
    const { R, game, a } = this, { plan } = game.world, i = Math.min(this.speeds.length - 1, Math.max(0, Math.round(R.d)));
    R.speed = v ?? this.speeds[i] * this.pace; if (R.mode === 'ground' && !this.dug) R.d += R.speed * DT;
    if (R.d >= plan.marks.finish) this.cross();
    a.step(DT); this.t += DT; return R.slide;
  }
  cross() { const from = this.game.world.plan, to = planOf(++this.n, this.run), by = seam(from, to, this.R.d); this.way += this.R.d - by.d; this.R.d = by.d; this.a.shift(by); this.game.world = { plan: to }; this.speeds = paceOf(to); }
  until(seconds, each = () => {}, v) { while (this.t < seconds && !this.a.took) { const S = this.step(v?.(this)); each(S, this); } return this; }
}

test('it breaks loose above them once they are on their way, or when they do not get going', () => {
  const r = new Ride(); r.until(60, (S) => { if (!S.on) assert(r.R.d < SLIDE.breaks); }); const slab = r.heard.find(([n]) => n === 'slab');
  assert(slab && slab[1].gap > 45 && slab[1].gap < 65, `${slab?.[1].gap} m`); assert.equal(r.heard.filter(([n]) => n === 'slab').length, 1);
  const s = new Ride(); s.until(SLIDE.wait + 0.1, () => {}, () => 4); assert(s.R.slide.on && s.R.d < SLIDE.breaks && s.R.slide.d >= SLIDE.edge, 'somebody who dawdles');
  const b = new Ride(); b.until(30, (S) => assert(!S.on), () => 0.1); b.until(60, () => {}, () => (b.R.slide.on ? null : 5)); assert(b.R.slide.on && !b.a.took, 'whoever holds the brake at the gate has it break above them, and not below: they can still get away');
  assert(b.heard.find(([n]) => n === 'slab')[1].gap > 28);
  const e = new Ride({ chase: false }); e.until(30); assert(!e.R.slide.on && !e.a.took && e.a.story === null, 'only on a run that has one');
});

test('where a ride begins in the cloud, further down the mountain, it has the same opening', () => {
  const r = new Ride(), { game, R } = r, plan = planOf(1), put = 64; game.world = { plan }; r.speeds = paceOf(plan); game.endless.gate = put; r.a.begin(); R.d = put; assert(cloudAt(plan, put) > 0.3); // as Game.drop() does it
  r.until(20, (S) => { if (S.on) return; r.quiet = r.t; assert(R.d - put < SLIDE.breaks); }, () => 9 + 4 * r.t); assert(r.quiet > 3 && r.quiet < 8, `${r.quiet} s after they set off`);
  const { gap } = r.heard.find(([n]) => n === 'slab')[1]; assert(gap > 45 && gap < 65, `${gap} m`); assert(R.slide.edge >= put + SLIDE.edge); assert.equal(cloudAt(plan, put + SLIDE.breaks), 0, 'under an open sky');
});

test('nobody is taken out of the sky, and under a jump it comes no closer than they are slow', () => {
  const r = new Ride(); r.until(40); while (r.R.slide.gap > 6 && r.t < 300) r.step(12); const { R } = r; assert(!r.a.took); R.mode = 'air'; R.height = 9; const low = R.slide.gap;
  for (let t = 0; t < 5; t += DT) { R.d += 7 * DT; r.step(0); assert(!r.a.took && R.slide.gap > 0 && R.slide.d < R.d, `${R.slide.gap}`); assert(R.slide.v < 12.5); } assert(R.slide.gap < low + 1, 'but it does not wait for them either');
  R.height = 1; R.mode = 'ground'; for (let t = 0; t < 4; t += DT) r.step(5); assert(r.a.took, 'on the ground it has them');
});

test('being set down on the far side of a crevasse gives them nothing: no lead, and no distance', () => {
  const r = new Ride(), { game: { endless }, R } = r; endless.way = 0; r.until(30); const gap = R.slide.gap, was = R.d, down = (d) => { r.bus.emit('respawn', { d }); R.d = d; r.a.step(0); };
  down(was + 124); assert(Math.abs(R.slide.gap - gap - SLIDE.up) < 1e-6, `${gap.toFixed(1)} m, and then ${R.slide.gap.toFixed(1)}`); assert(Math.abs(endless.way + R.d - was - SLIDE.up) < 1e-6, 'it does not count'); assert(r.a.down < 45);
  const way = endless.way, g = R.slide.gap; down(R.d + 6); assert.equal(endless.way, way, 'a fall is as it was'); assert(Math.abs(R.slide.gap - g - 6) < 1e-6);
  const e = new Ride(); e.game.endless.way = 0; e.bus.emit('respawn', { d: 64 }); assert.equal(e.game.endless.way, 0, 'nor is it anything to them where they set off');
});

test('it is never far off, and never faster than fair', () => {
  for (const pace of [0.55, 0.8, 1, 1.15, 1.3]) {
    const r = new Ride({ pace }); let near = 0, n = 0; r.until(600, (S) => { if (!S.on) return; assert(S.gap <= SLIDE.far + 1e-6 && (S.took || S.gap === r.R.d - S.d), `${S.gap}`); for (const k in S) assert(Number.isFinite(S[k]), k); assert(S.v < 60 && S.v >= 0); if (S.t > 40) { n++; if (S.gap < 45) near++; } });
    assert(r.a.took, `at ${pace} of the pace nobody was caught in ten minutes`); assert(n < 600 || near / n > 0.3, `at ${pace}: close only ${(100 * near / n).toFixed(0)} % of the time`);
  }
});

test('the better they ride, the further they get, on whatever mountain', () => {
  for (const run of [1, 3, 8]) {
    const far = [0.45, 0.7, 1, 1.3].map((pace) => { const r = new Ride({ pace, run }).until(900); return [r.at, r.t]; });
    for (let i = 1; i < far.length; i++) assert(far[i][0] > far[i - 1][0], `run ${run}: ${far.map(([d, t]) => `${d.toFixed(0)} m in ${t.toFixed(0)} s`).join(', ')}`);
    assert(far[0][1] > 58 && far[3][1] < 600, `whoever goes slowly has a minute, run ${run}: ${far.map(([, t]) => t.toFixed(0)).join(', ')} s`);
  }
});

test('whoever stops is done for, and a fall from far enough off is not the end', () => {
  const s = new Ride(); s.until(14); const from = s.t, gap = s.R.slide.gap; s.until(from + 30, () => {}, () => 0); assert(s.a.took && s.t - from < 14, `${gap.toFixed(0)} m away, and it took ${(s.t - from).toFixed(1)} s`);
  // A fall as physics.js has it: they slide on for two seconds, get up, and are at full speed four seconds later.
  const fall = (from) => { const f = new Ride(); f.until(30); while (Math.abs(f.R.slide.gap - from) > 1 && f.t < 200) f.step(); assert(f.t < 199, `never ${from} m away`); const t = f.t, v = f.R.speed; f.until(t + 9, () => {}, () => { const s = f.t - t; return s < 1.85 ? v * (1 - s / 1.85) : Math.min(9 + 5 * (s - 1.85), f.speeds[Math.max(0, Math.round(f.R.d))]); }); return f; };
  assert(!fall(62).a.took, 'from far enough off'); assert(fall(18).a.took, 'right in front of it');
});

test('a boost gets them away from it', () => {
  const by = (boost) => { const r = new Ride(); r.until(60); while (r.R.slide.gap > 30 && r.t < 200) r.step(); const g = r.R.slide.gap, t = r.t; r.until(t + 3.5, () => {}, () => (boost ? 40 : null)); return [g, r.R.slide.gap]; };
  const [a, b] = by(true), [c, d] = by(false); assert(Math.abs(a - c) < 1e-6 && b > d + 20 && b > a + 15, `${a.toFixed(0)} m: ${b.toFixed(0)} with a boost, ${d.toFixed(0)} without`);
});

test('in the cloud between two mountains it does not get them, and crossing over changes nothing', () => {
  for (const pace of [0.6, 1]) {
    const r = new Ride({ pace }); let was = 0, seen = 0; const cross = r.cross.bind(r); r.cross = () => { const g = r.R.d - r.R.slide.d, S = { ...r.R.slide }; cross(); assert(Math.abs(r.R.d - r.R.slide.d - g) < 1e-6 && r.R.slide.v === S.v, 'as far off as before'); seen++; };
    r.until(400, (S) => { const w = cloudAt(r.game.world.plan, r.R.d); if (w > 0.6 && was > 0.6) assert(!r.a.took, 'caught where one sees nothing'); was = w; }); assert(seen > 0 || pace < 1, 'never got to the next one');
  }
  // They ride out of one mountain and into the next at one speed: it must not think that they stood still, or flew.
  const r = new Ride(); r.until(300, () => { const { track, put } = r.a; if (r.n && r.R.slide.on) for (let i = 1; i < 60; i++) { const v = track[(put - i) & 511]; assert(v > 4 && v < 45, `${v} m/s, ${i} m back`); } }, () => null);
});

test('once it has them the run is worth what it was then, and it goes on without them', () => {
  const r = new Ride({ pace: 0.6 }); r.until(400); const { R, a } = r, S = R.slide; assert(a.took && r.kept && r.swept > 0 && r.told.caught && r.told.chased, 'told at once');
  let sat = 0; for (let t = 0; t < 20; t += DT) { const before = S.took; a.step(DT); if (!sat && r.dug) { sat = S.took; assert(before < SLIDE.sit && a.dark > 0.95, 'put down in the dark'); assert(S.d > R.d + 30, 'it is past them'); assert(r.settled); } }
  assert(sat && a.done && !S.on && a.took && a.dark === 0, 'it is gone, and they are still there'); assert.deepEqual(r.heard.filter(([n]) => ['buried', 'dugout'].includes(n)).map(([n]) => n), ['buried', 'dugout']);
  a.begin(); assert(!a.took && !S.on && S.took === 0 && a.on, 'once more'); a.stop(); assert(!a.took && a.story === null);
});

test('close calls count, once they are away from it', () => {
  const r = new Ride(); r.until(60); while (r.R.slide.gap > 12 && r.t < 300 && !r.a.took) r.step(r.speeds[Math.max(0, Math.round(r.R.d))] * 0.8); assert(!r.a.took); const n = r.heard.filter(([k]) => k === 'points').length; assert.equal(n, 0, 'not yet');
  while (r.R.slide.gap < SLIDE.away + 1 && r.t < 400) r.step(46); const p = r.heard.filter(([k]) => k === 'points'); assert.equal(p.length, 1); assert(p[0][1] < SLIDE.close); assert.equal(r.a.calls, 1); assert.equal(r.a.close, p[0][1]);
});

test('the look back at it is for the first time only, and not for everybody', () => {
  const c = new Ride({ still: false }); while (!c.R.slide.on) c.step(); assert(c.a.looking); c.R.slide.took = 0.1; assert(!c.a.looking, 'nor once it has them: time must not stand still then');
  const r = new Ride({ still: false }); let looked = 0; r.until(20, () => { if (r.a.looking) looked += DT; }); assert(Math.abs(looked - SLIDE.look) < 0.1, `${looked.toFixed(2)} s`); r.a.begin(); r.R.d = 0; r.t = 0; r.until(20, () => assert(!r.a.looking)); // seen it
  const s = new Ride({ still: true }); s.until(20, () => assert(!s.a.looking, 'with less movement asked for')); const k = new Ride({ still: false }); k.until(20, () => { if (k.a.looking && k.R.slide.t > 0.5) k.a.skip(); assert(!k.a.looking || k.R.slide.t <= 0.52); });
});

test('the distance it is after comes and goes, and shrinks', () => {
  let low = 1e9; for (let w = 0; w < 12; w++) { let a = 1e9, b = -1e9; for (let t = 0; t < SLIDE.wave; t += 0.1) { const x = after(w * SLIDE.wave + t); a = Math.min(a, x); b = Math.max(b, x); } assert(b - a > 1.8 * SLIDE.swell); assert(a < low); low = a; }
  assert(after(0) > 80 && low < -30, `${after(0)}, ${low}`);
});

test('it is a run like the endless one, over steep country first, and with nobody else about', () => {
  assert(TRIPS.includes(ENDLESS) && TRIPS.includes(AVALANCHE)); assert.equal(levelOf('avalanche'), AVALANCHE); assert(AVALANCHE.chase && !AVALANCHE.goals.length);
  for (let run = 1; run < 40; run++) { const l = legOf(run, 0, { taste: 'chase' }); assert(['summit', 'whole'].includes(l.kind), `run ${run} begins with ${l.kind}`); assert(!l.cloud?.above); const kinds = new Set(); for (let n = 0; n < 8; n++) kinds.add(legOf(run, n, { taste: 'chase' }).kind); assert.equal(kinds.size, 8, 'all of them before one comes again'); }
});

test('the picture for the board is one with the wall right behind them, in the air if it can be', () => {
  const R = blankState(), rep = new Replay(new Bus()); R.slide = { ...noSlide(), on: 1 }; R.mode = 'ground';
  for (let t = 0; t < 14; t += DT) { R.slide.gap = 60 - t * 4.3; R.d = t * 20; R.mode = t > 10.2 && t < 11 ? 'air' : 'ground'; R.height = R.mode === 'air' ? 2.5 : 0; rep.update(R, DT); }
  rep.keep(); assert(rep.best, 'nothing kept'); const f = rep.flight(0.5); assert(f.mode === 'air' && f.slide.gap > 8 && f.slide.gap < 18, `${f.mode}, ${f.slide.gap}`); const S = rep.rewind(); assert.equal(typeof S.slide.gap, 'number');
  const none = new Replay(new Bus()); none.keep(); assert.equal(none.best, null, 'taken right after a crossing: no picture, and no harm');
});
