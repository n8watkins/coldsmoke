// What a level asks of you. Goals listens to the ride, keeps count, and says when one is reached.
// It knows nothing of screens or storage: the HUD hears `progress` and `goal`, the game remembers the ticks.

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const points = (n) => Math.round(n).toLocaleString('en-US');
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const MOVES = ['steer', 'jump', 'spin', 'flip', 'grab', 'grind'];
// Which of the six moves an event shows that the player can do.
export function movesIn(name, e) {
  if (name === 'gate') return e.streak >= 2 ? ['steer'] : [];
  if (name === 'pop') return e.power > 0.15 ? ['jump'] : [];
  if (name !== 'trick') return [];
  if (e.kind === 'grind') return ['grind'];
  return [e.half > 0 && 'spin', e.flips && 'flip', e.grab && 'grab'].filter(Boolean);
}

// text: the goal, as the briefing puts it. short: beside the count while riding. tip: how to go about it. move: where the list of
// moves explains it. of: how much it takes, 1 unless said otherwise. unit: how to write the count.
// hear(s, name, e, R): what an event does to the count; look(s, R): what a frame does. Both return the new count or undefined.
// Setting s.lost means that it cannot be reached any more in this run.
//
// No goal is reached by doing nothing: the rider alone gets down any run, past trees, over jumps and along rails that lie on the way.
// So what counts is what you did there: a trick over the jump, a tree or a wall that you steered to, points that you had a hand in.
export const DRIFTING = 3; // seconds since you last steered, jumped or grabbed, after which a tree goes by on its own (R.idle, see physics.js)
const STEERING = 0.12;     // and how much of the time you have to be steering, or a key held for a grab, or a tap now and then, would do (R.hands)
export const drifts = (R) => R?.idle > DRIFTING || R?.hands < STEERING;
const did = (e) => !!(e.kind === 'air' && (e.half || e.flips || e.grab || e.wide));
const near = (s, name, R) => (name === 'near' && !drifts(R) ? s.at + 1 : undefined);
// R, the key that puts you back on the track, is a way out of a fall and counts as one.
const fell = (name, e) => name === 'crash' || (name === 'respawn' && !!e?.asked);
const KINDS = {
  moves: {
    text: (g) => `Try all ${COUNT[g.n]} moves`, short: () => 'Moves tried', tip: () => 'Turn, jump, spin, flip, grab, grind. You will be told when.', move: 'steer',
    of: (g) => g.n, hear(s, name, e) { for (const m of movesIn(name, e)) s.seen.add(m); return s.seen.size; },
  },
  gates: {
    text: (g) => `Ride through ${g.n} gates`, short: () => 'Gates', tip: () => 'Pass between the poles, on the snow or in the air.', move: 'gates',
    of: (g) => g.n, hear: (s, name) => (name === 'gate' ? s.at + 1 : undefined),
  },
  near: {
    text: (g) => `Skim past ${g.n} trees or rocks`, short: () => 'Near misses', tip: () => 'Steer past them, closer than an arm’s length.', move: 'near',
    of: (g) => g.n, hear: (s, name, e, R) => near(s, name, R),
  },
  row: {
    text: (g) => `${cap(COUNT[g.n] || String(g.n))} near misses in one combo`, short: () => 'In a row', tip: () => 'Skim a tree every two seconds.', move: 'near',
    of: (g) => g.n, hear: (s, name, e, R) => (['bank', 'comboLost', 'crash', 'respawn'].includes(name) ? 0 : near(s, name, R)),
  },
  brakeless: { // a crash counts too: whoever does nothing at all never brakes either
    text: () => 'Never brake and never crash', short: () => 'Flawless', tip: () => 'Look two trees ahead, turn early.', move: 'steer',
    look(s, R) { if (!s.fault && R.mode === 'ground' && R.brake > 0.3) { s.lost = true; s.fault = 'You braked'; } },
    hear(s, name, e) { if (fell(name, e)) { s.lost = true; if (name !== 'crash') s.fault ||= 'You started over'; } return name === 'finish' && !s.lost ? 1 : undefined; },
  },
  clean: {
    text: () => 'Finish without a crash', short: () => 'No crash', tip: () => 'Lean back to brake when it gets tight.', move: 'brake',
    hear(s, name, e) { if (fell(name, e)) { s.lost = true; if (name !== 'crash') s.fault ||= 'You started over'; } return name === 'finish' && !s.lost ? 1 : undefined; },
  },
  grind: {
    text: (g) => `Do tricks on ${COUNT[g.n]} rails`, short: () => 'Rails', tip: () => 'Turn, or lean, once you are on it.', move: 'grind',
    of: (g) => g.n, hear: (s, name, e) => (name === 'trick' && e.kind === 'grind' && e.style !== '50-50' ? s.at + 1 : undefined),
  },
  flip: {
    text: (g) => (g.way === 'back' ? 'Land a backflip' : g.way === 'front' ? 'Land a front flip' : 'Land a flip'), short: (g) => (g.way === 'back' ? 'Backflip' : g.way === 'front' ? 'Front flip' : 'Flip'),
    tip: () => 'Take a big jump, and let go in time to land.', move: 'flip',
    hear: (s, name, e, R, g) => (name === 'trick' && e.flips && (!g.way || (g.way === 'back') === e.flips < 0) ? 1 : undefined),
  },
  spin: {
    text: (g) => `Land a ${g.deg} or bigger`, short: (g) => `${g.deg} spin`, tip: (g) => `${COUNT[g.deg / 360] || g.deg / 360} full turns in one jump: boost in, spin at once.`.replace(/^./, (c) => c.toUpperCase()), move: 'spin',
    hear: (s, name, e, R, g) => (name === 'trick' && e.half > 0 && e.half * 180 + Math.abs(e.flips) * 360 >= g.deg ? 1 : undefined),
  },
  score: {
    text: (g) => `Score ${points(g.n)}`, short: () => 'Points', tip: () => 'Link moves: the longer the combo, the more each one is worth.', move: 'combo', unit: 'points',
    of: (g) => g.n, look(s, R) { if (!(R.idle > 0) || R.tuck > 0.3 || R.brake > 0.3 || R.boosting) s.yours = true; },
    // Of every combo the part that you had a hand in: what was added since you last touched something, or right after. For whoever rides that is all of it.
    hear(s, name, e, R) {
      if (name === 'combo') { const sum = e.points || 0, more = sum - s.sum; s.sum = sum; if (s.yours || !(R.idle > DRIFTING)) s.mine += more; s.yours = false; }
      if (name === 'bank' || name === 'comboLost') { const share = s.sum > 0 ? s.mine / s.sum : 1; s.sum = s.mine = 0; if (name === 'bank') { s.gift += (e.total || 0) * (1 - share); return Math.round(R.score - s.gift); } }
      return undefined;
    },
  },
  drops: {
    text: (g) => `Land tricks off ${COUNT[g.n]} cliffs`, short: () => 'Cliffs', tip: () => 'Point it straight. A grab will do.', move: 'grab', on: 'cliff',
    of: (g) => g.n, hear: (s, name, e) => (name === 'land' && e.off === 'cliff' && s.did ? s.at + 1 : undefined),
  },
  gap: {
    text: () => 'Do a trick over the crevasse', short: () => 'Crevasse', tip: () => 'Take the big ramp in the middle: it carries you across.', move: 'jump', on: 'gap',
    hear: (s, name, e, R, g, plan) => (name === 'land' && s.did && plan?.gap && s.up < plan.gap.d0 && R.d > plan.gap.d1 - 3 ? 1 : undefined),
  },
  // For the pipe: a hit is an air over the lip and back down the same wall. A stop or a fall ends the row (wallride.js counts it).
  over: {
    text: (g) => `Go ${g.m} m over the lip`, short: () => 'Over the lip', tip: () => 'Tuck through the bend at the foot of the wall, let go at the lip.', move: 'pipe', unit: 'm',
    of: (g) => g.m, hear: (s, name, e) => (name === 'hit' ? Math.max(s.at, e.over) : undefined),
  },
  hits: {
    text: (g) => `${cap(COUNT[g.n] || String(g.n))} hits in a row`, short: () => 'Hits in a row', tip: () => 'Steer from wall to wall, over the lip each time, without a fall.', move: 'pipe',
    of: (g) => g.n, look(s, R) { if (!(R.idle > 0)) s.yours = true; },
    hear(s, name, e) { if (name === 'hit') { const n = (e.n > 1 ? s.at : 0) + (s.yours ? 1 : 0); s.yours = false; return n; } return fell(name, e) || name === 'respawn' ? 0 : undefined; },
  },
  jumps: {
    text: (g) => `Land a trick off all ${COUNT[g.n]} jumps`, short: () => 'Jumps', tip: () => 'Not round the ramps. A fall and you start again.', move: 'jump', on: 'jump',
    of: (g) => g.n, hear: (s, name, e) => (name === 'land' && s.did && (e.off === 'kicker' || e.off === 'mega') ? s.at + 1 : fell(name, e) ? 0 : undefined),
  },
  aloft: {
    text: (g) => `Fly for ${COUNT[g.s] || g.s} seconds`, short: (g) => `${g.s} s air`, tip: () => 'Tuck down the run-in. Let go of everything right at the edge.', move: 'jump', on: 'jump',
    hear: (s, name, e, R, g) => (name === 'land' && e.air >= g.s ? 1 : undefined),
  },
  // The judges (judges.js) give marks out of 100: 25 for height, 25 for how hard your tricks are, 20 for showing different things, 15 for
  // clean landings and 15 for a long row without a fall. Every fall costs four. It counts as it stands at the finish line, so until then it is only
  // ever nearly reached.
  mark: {
    text: (g) => `Get ${g.n} marks out of 100`, short: () => 'Marks', tip: () => 'High, hard, clean, and never the same trick twice.', move: 'judges', unit: 'marks',
    of: (g) => g.n, hear(s, name, e, R, g) { if (name === 'marks') { s.best = 0; return Math.min(e.total, g.n - 1); } if (name === 'finish' && e.marks) { s.best = 0; return e.marks.total; } return undefined; },
  },
  speed: {
    text: (g) => `Reach ${g.kmh} km/h`, short: () => 'Top speed', tip: () => 'Tuck, boost, and stay off the edges.', move: 'tuck', unit: 'km/h',
    of: (g) => g.kmh, look: (s, R) => (R.mode === 'crash' ? undefined : Math.max(s.at, R.speed * 3.6)),
  },
  time: {
    text: (g) => `Finish in under ${clock(g.s)}`, short: (g) => `Under ${clock(g.s)}`, tip: () => 'Straight lines, no braking. A crash costs four seconds.', move: 'tuck', unit: 's',
    of: (g) => g.s, look(s, R, g) { if (R.time > g.s) s.lost = true; s.used = Math.min(R.time, g.s); return undefined; },
    hear: (s, name, e, R, g) => (name === 'finish' && e.time <= g.s ? g.s : undefined),
  },
};

// The words for one goal, for screens that do not ride.
export const describeGoal = (g) => { const k = KINDS[g.kind]; return { text: k.text(g), short: k.short(g), tip: k.tip(g), move: k.move, on: k.on, of: k.of?.(g) ?? 1, unit: k.unit || 'count' }; };
export const medalFor = (n) => [null, 'bronze', 'silver', 'gold'][n] ?? null;

export class Goals {
  constructor(bus) {
    this.bus = bus; this.list = []; this.R = null; this.plan = null;
    bus.on('*', (name, e) => { if (this.on && name !== 'progress' && name !== 'goal') this.hear(name, e); });
  }
  // done: which of them were reached on an earlier run.
  set(goals, done = [], plan = null) {
    this.plan = plan; this.on = false;
    this.list = goals.map((goal, i) => ({ goal, kind: KINDS[goal.kind], ...describeGoal(goal), i, done: !!done[i], fresh: false, s: null }));
    for (const g of this.list) this.clear(g);
  }
  clear(g) { g.s = { at: 0, best: 0, seen: new Set(), lost: false, fault: '', used: 0, up: Infinity, did: false, yours: false, sum: 0, mine: 0, gift: 0 }; g.fresh = false; g.shown = 0; g.over = false; g.reached = false; }
  // A new run: counts go back to nothing, ticks stay.
  start(R) { this.R = R; this.on = true; for (const g of this.list) { g.done ||= g.fresh; this.clear(g); } }
  stop() { this.on = false; }

  hear(name, e) {
    for (const g of this.list) {
      if (name === 'takeoff') { g.s.up = this.R.d; g.s.did = false; } else if (name === 'trick') g.s.did ||= did(e);
      if (g.kind.hear) this.count(g, g.kind.hear(g.s, name, e, this.R, g.goal, this.plan));
    }
  }
  update(R) { if (this.on && R.mode !== 'finish') for (const g of this.list) if (g.kind.look) this.count(g, g.kind.look(g.s, R, g.goal)); }

  count(g, at) {
    const { s } = g;
    if (at !== undefined) { s.at = Math.min(at, g.of); s.best = Math.max(s.best, s.at); }
    // Report steps a reader can follow: every one of a count, whole seconds, every 5 km/h.
    const shown = g.unit === 's' ? Math.floor(s.used) : g.unit === 'km/h' ? Math.floor(s.at / 5) * 5 : g.unit === 'm' ? Math.floor(s.at) : s.at;
    const now = s.at >= g.of && !g.reached, news = now || shown !== g.shown || s.lost !== g.over;
    if (now) g.reached = true;
    g.shown = shown; g.over = s.lost;
    if (news) this.bus.emit('progress', { i: g.i, at: now ? g.of : shown, of: g.of, lost: s.lost && !g.done });
    if (now && !g.done) { g.fresh = true; this.bus.emit('goal', { i: g.i, text: g.text, done: this.done, of: this.list.length }); }
  }

  // How many are reached, now or on an earlier run.
  get done() { let n = 0; for (const g of this.list) if (g.done || g.fresh) n++; return n; }
  get medal() { return medalFor(this.done); }
  // For the briefing, the ride and the results. A row that broke off still counts here for as long as it was. fault: what lost it, if not a crash.
  report() {
    return this.list.map(({ text, short, tip, move, of, unit, done, fresh, s }) => ({ text, short, tip, move, of, unit, fault: s.fault, at: unit === 's' ? s.used : s.best, done: done || fresh, fresh, lost: s.lost && !done && !fresh }));
  }
}
