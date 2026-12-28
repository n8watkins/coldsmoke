// The run that never ends: one mountain after another, and a cloud in between.
//
// A course is one fixed map of four kilometres (course.js), so an endless run is a chain of them. At its foot every mountain goes into a
// cloud, and at the top of the next one the run comes out of it. In there the snow of both is the same: straight, even and groomed, one
// slope and one width. So whoever is moved from the one to the other in the middle of it feels nothing, see seam(), and can be moved
// back up the same cloud for as long as the next mountain is not there yet.
//
// What comes after what is decided here too. legOf(run, n) is leg n of a run, the same for everybody who asks.
import { rng, smooth, clamp } from './math.js';

export const CLOUD = {
  slope: 13, v: 21.5, // degrees, and how fast somebody goes there who just lets it run, m/s
  open: 100,          // metres from the gate of a mountain to where the cloud above it is gone
  close: 90,          // metres over which the one at its foot closes in: from there to the finish
  deep: 230,          // and how far it goes on below that
  land: 12,           // where somebody comes out on the next mountain who has got to the finish of this one
  lap: 48,            // how far up they are moved if it is not there yet
};
// The snow in it, see GROUND in course.js.
const EVEN = { W: 44, wallH: 6, wallW: 70, trough: 0, pipe: 12.5, weave: 0, room: 6.2, rocky: 0, rough: 0, groom: 1, treeIn: 0, treeOut: 0, old: 0, bend: 0, stand: 0 };
const VALLEY = 95; // as in course.js

// How deep in a cloud somebody is, d metres down: 0 under an open sky, 1 where there is nothing but white.
export const cloudAt = ({ cloud, marks }, d) => (cloud ? Math.max(cloud.above ? 1 - smooth(CLOUD.land + 14, CLOUD.open, d) : 0, cloud.below ? smooth(marks.finish - CLOUD.close, marks.finish, d) : 0) : 0);

// What that does to the eye, w deep in it: metres of clear air round the lens, how much there is in every metre beyond them, and how far one can see.
export const CLEAR = 4, thickness = (w) => 0.15 * w * w * w, clearIn = (w) => (w > 0.05 ? CLEAR * w + 3 / thickness(w) : Infinity);

// How far to move somebody who is d metres down mountain a to have them at the same place in the cloud, but on mountain b: x, y and z.
// With b the same as a: so many metres back up.
export function seam(a, b, d) {
  const to = a === b ? d - CLOUD.lap : CLOUD.land + clamp(d - a.marks.finish, 0, CLOUD.land);
  return { d: to, x: b.at(b.cx, to) - a.at(a.cx, d), y: b.at(b.P, to) - a.at(a.P, d), z: d - to };
}

// --- Parts, for PARTS in course.js. c is the builder -------------------------------------------------
// What the ground has to be like for what follows, wherever it comes from: the rest of what a part before it may have left behind goes.
const PLAIN = { trough: 0, weave: 0, room: 6.2, rocky: 0, treeIn: 0, treeOut: 0, old: 0, bend: 0, stand: 0, groom: 0 };
const LANDS = {
  rock: { W: 42, wallH: 14, wallW: 84, rough: 0.35 },
  timber: { W: 30, wallH: 14, wallW: 80, rough: 0.35, room: 7, old: 1, treeIn: 1, treeOut: 1 },
  growth: { W: 44, wallH: 16, wallW: 80, rough: 0.5, room: 5, old: 1, treeIn: 1, treeOut: 1 },
  park: { W: 32, wallH: 10, wallW: 60, rough: 0.06, groom: 1, treeOut: 1 },
  finals: { W: 34, wallH: 9, wallW: 64, rough: 0.05, groom: 1, treeOut: 0.8 },
  meadow: { W: 30, wallH: 9, wallW: 55, rough: 0.08, groom: 1, treeOut: 0.8 },
};

export const CLOUDS = {
  // Out of the cloud: what every mountain begins with that has another one above it.
  out(c) {
    const { plan } = c;
    c.top = 1500; c.v = CLOUD.v;
    c.zone('The cloud', { from: -40 });
    c.shape(EVEN, 0);
    (plan.cloud ||= {}).above = true;
    c.slope(CLOUD.open - c.d, CLOUD.slope);
    c.calm(-200);
  },

  // Over a brow, and the country changes: `to` is one of LANDS, `zone` what the arch says.
  link(c, { to, zone, W, stand = 0, steep = 24, run = 1.6 }) {
    const { plan } = c, trees = LANDS[to].treeIn || LANDS[to].treeOut;
    if (zone) c.zone(zone, { arch: Math.min(34, (W ?? LANDS[to].W) + 2) });
    // Trees start where the first ones are wanted, small and torn by the wind if there was rock above them.
    if (trees) plan.treeline = c.rocky ? Math.min(plan.treeline, c.top - c.fallen + 60) : c.top + 420;
    c.rocky = c.rocky || to === 'rock';
    c.lead(0);
    c.shape({ ...PLAIN, ...LANDS[to], ...(W && { W }) }, 70);
    c.slope(c.secs(run * 0.7), steep); c.slope(c.secs(run * 0.3), 14);
    c.lead(0);
    if (LANDS[to].treeIn) c.mark('glade');
    if (to === 'park' || to === 'finals') c.mark('park');
    if (stand) c.shape({ stand }, 1);
  },

  // Into the cloud at the foot of the mountain, so high up that it lies where the cloud sea of the day does. Nothing stands in there.
  into(c, { base = 430, beyond = 22 }) {
    const { plan } = c;
    c.shape({ stand: 0 }, 1); c.shape({ treeIn: 0 }, 30);
    c.mark('gladeEnd');
    c.lead(0);
    c.shape(EVEN, 80);
    c.slope(40, 16); c.slope(44, CLOUD.slope);
    c.zone('The cloud');
    (plan.cloud ||= {}).below = true;
    const from = c.d;
    c.slope(CLOUD.close, CLOUD.slope);
    c.mark('finish');
    // Only now is it known how high the gate has to stand.
    const top = base + c.fallen; plan.treeline += top - c.top; c.top = top;
    c.slope(CLOUD.deep, CLOUD.slope);
    c.calm(from);
    c.slope(Math.max(c.top - c.fallen - VALLEY, 0) / Math.tan(beyond * Math.PI / 180), beyond);
    c.slope(4096, 0.3); // the valley floor, to the edge of the map
    c.lift();
  },
};

// --- What comes after what ----------------------------------------------------------------------------
// Whole mountains, from the top down: rock first, then trees, then a park, because that is how trees grow and marks are read. `gate` is what
// a run starts with if this is its first mountain. r is the dice of the leg.
const some = (r, list, n) => { const a = list.slice(); while (a.length > n) a.splice(r.int(0, a.length - 1), 1); return a; };
const LINE = { part: 'ramps', run: 1.1, land: 1.25, slope: 8.5, steep: 21, W: 32, trees: 1, poles: false }, ROW = { part: 'yard', rows: 1, run: 0.5 };
export const LEGS = {
  // The big mountain: a gully, rocks, cliffs, and out among the trees.
  summit: { gate: 'cornice', link: { to: 'rock', zone: 'Summit bowl' }, bears: 3, course: (r) => [
    'gully', ...some(r, ['lip', 'boulders', 'rollers', 'fork'], 3), { part: 'couloir', cliffs: r() < 0.5 ? [5.6, 4.8] : [6.2] }, { part: 'glades', steps: [22, 16, 21, 15, 20].slice(0, r.int(4, 5)), lips: [2] }] },
  // Trees and nothing but trees: find your own way.
  timber: { gate: 'timberline', link: { to: 'timber', zone: 'Big timber', stand: 12 }, bears: 4, help: 0.45, course: (r) => [
    { part: 'stand', secs: 8, from: 12, to: 10, slope: 10.5 }, { part: 'rows', zone: 'Left and right', n: r.int(5, 7), beat: 1.4, gap: 10, slope: 10.5 }, 'clearing', { part: 'stand', secs: 6, from: 9.5, to: 8.5, slope: 11 },
    ...some(r, [{ part: 'roots', zone: 'The roots' }, { part: 'windfall', zone: 'Windfall' }, { part: 'island', zone: 'The split' }], 2), { part: 'clearing', zone: 'Breathing space', h: 1.3 },
    { part: 'stand', zone: 'Close timber', secs: 6, from: 8.5, to: 7.8, slope: 11 }, ...(r() < 0.5 ? [{ part: 'pinch', gap: 6.5 }] : [{ part: 'alley', gap: 5.6 }]), { part: 'stand', secs: 4, from: 8, to: 9, slope: 10 }] },
  // Gates between old trees, a creek, fallen trunks.
  growth: { gate: 'road', link: { to: 'growth', zone: 'Glades' }, bears: 4, help: 0.7, course: (r) => [
    { part: 'wood', gates: 7, swing: 3, beat: 1.8, room: 5 }, 'hop', ...(r() < 0.5 ? ['creek', { part: 'wood', gates: 5, swing: 3.4, w: 5, loose: 0.7 }, 'deadfall'] : ['deadfall', { part: 'wood', gates: 5, swing: 3.4, w: 5, loose: 0.7 }, 'creek']),
    { part: 'hop', h: 1.2 }, { part: 'wood', gates: 6, swing: 3.4, w: 4.8, loose: 0.5, room: 4.6 }] },
  // A park: jumps, rails, a pipe and one very big jump.
  park: { gate: 'hill', link: { to: 'park', zone: 'Terrain park' }, course: (r) => [
    { ...LINE, air: 1.4, grow: 0.15 }, { part: 'yard', zone: 'Jib yard', run: 0.8 }, ...(r() < 0.6 ? ['halfpipe'] : [{ ...LINE, n: 1, air: 1.6 }, ROW]),
    { ...LINE, zone: 'Kicker line', n: 1, air: 1.5 }, ROW, { ...LINE, air: 1.7, grow: 0.2 }, { part: 'big', zone: 'The big one' }] },
  // Rails, and then jumps that keep growing.
  finals: { gate: null, link: { to: 'finals', zone: 'Rail garden' }, course: (r) => [{ part: 'garden', gate: false, rows: 3 }, { part: 'boosters', ...(r() < 0.5 ? { airs: [2, 2.6, 3.3, 4], steep: [22, 26, 30, 34], drop: [14, 17, 19, 21], run: [1.9, 1.9, 2.1, 2.3] } : {}) }] },
  // Straight down between walls.
  needle: { gate: { part: 'cornice', edge: 7, steep: 45, land: 44, W: 22, wallH: 44, wallW: 32, rocky: 1 }, link: { to: 'rock', zone: 'Summit bowl', W: 26, steep: 30, run: 2.2 }, course: () => [
    { part: 'needle', cliffs: [4, 5.2, 6] }, 'eye', { part: 'boulders', secs: 6, slope: 18 }, 'rollers'] },
  // Wide and easy, gates and small jumps.
  meadow: { gate: 'meadow', link: { to: 'meadow', zone: 'Bunny slope', steep: 15 }, course: (r) => [
    { part: 'slalom', gates: 7, slope: 9 }, { part: 'bumps', slope: 9 }, { ...LINE, n: 2, air: 1.3, poles: true, run: 1.6 }, { part: 'slalom', zone: 'Glades', gates: 6, swing: 4.2, w: 6.5, W: 24, bend: 1, trees: 1, slope: 10 },
    ...(r() < 0.5 ? [{ part: 'yard', zone: 'Jib yard' }] : [{ part: 'bumps', slope: 10, h: 1.1 }]), { ...LINE, zone: 'Kicker line', n: 1, air: 1.8 }] },
  // Everything at once, down to the crevasse.
  whole: { gate: 'cornice', link: { to: 'rock', zone: 'Summit bowl' }, bears: 2, course: (r) => [
    ...some(r, ['gully', 'fork', 'rollers'], 2), { part: 'glades', steps: [22, 15, 21, 16], lips: [2] }, { part: 'jump', size: 0 }, 'jibs', { part: 'jump', size: 2 }, 'gap'] },
};

// What somebody can ask for.
export const TASTES = [
  { id: 'mix', name: 'Everything', legs: ['summit', 'timber', 'park', 'growth', 'whole', 'meadow', 'finals', 'needle'] },
  { id: 'trees', name: 'Trees', legs: ['growth', 'timber'] },
  { id: 'jumps', name: 'Jumps', legs: ['park', 'meadow', 'finals'] },
  { id: 'steep', name: 'Steep', legs: ['summit', 'needle', 'whole'] },
];
// With an avalanche behind you: it breaks loose where it is steep and open, and only then does the forest come.
const CHASE = { id: 'chase', legs: ['summit', 'meadow', 'growth', 'park', 'whole', 'timber', 'finals', 'needle'], first: ['summit', 'whole'] };
const HARD = ['needle', 'finals'];               // not to begin with
const DAY = ['bluebird', 'bluebird', 'aurora', 'dawn']; // time goes by while you are in a cloud
const DECK = { dawn: 640, bluebird: 430, aurora: 520 }; // where the cloud sea lies, as in atmosphere.js

// The kinds of country in the order of a run: all of them once before any comes again, and never one twice in a row.
function kindOf(run, n, { legs, first }) {
  let last = null, bag = [];
  for (let i = 0, round = 0; i <= n; i++) {
    if (!bag.length) {
      const r = rng(run * 613 + round * 29 + 5); bag = legs.map((k) => [r(), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
      if (!round) while (first ? !first.includes(bag[0]) : HARD.includes(bag[0]) && legs.some((k) => !HARD.includes(k))) bag.push(bag.shift());
      if (bag.length > 1 && bag[0] === last) bag.push(bag.shift());
      round++;
    }
    last = bag.shift();
  }
  return last;
}

// Leg n of a run, as a level (levels.js) that planCourse() can lay out.
export function legOf(run, n, { taste = 'mix', light = 'bluebird' } = {}) {
  const kind = kindOf(run, n, [...TASTES, CHASE].find((t) => t.id === taste) || TASTES[0]), r = rng(run * 8191 + n * 131 + 17), leg = LEGS[kind];
  const sky = DAY[(Math.max(0, DAY.indexOf(light)) + n) % DAY.length], seed = 1 + r.int(0, 99998), { gate } = leg;
  const top = n ? ['out', { part: 'link', ...leg.link }] : gate ? [gate] : ['meadow', { part: 'link', ...leg.link }];
  return { id: 'endless', leg: n, kind, seed, light: sky, company: 2, bears: leg.bears || 0, help: leg.help ?? 1, goals: [], course: [...top, ...leg.course(r), { part: 'into', base: DECK[sky] - 10 }] };
}
