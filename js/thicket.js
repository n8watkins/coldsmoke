// Woods in which the trees are the game: no gates, no lane, every trunk where it was meant to stand.
//
// A part says how far apart the trees are (`stand`, metres) and puts down the ones that matter: rows that ask for left and right,
// two giants to aim between, an alley, trunks a storm has laid down. growing() fills in the rest, never closer together than it was
// told, and wayThrough() finds a line down that touches nothing. That line is the easy one of the run: who falls gets up on it.
// Everybody else finds their own. Both are done in slices, see slices.js.
import { rng, lerp, smooth, clamp, sat, TAU } from './math.js';
import { atOnce } from './slices.js';

const HAND = 2.5;   // a `stand` under this is none: there the old grid plants (world.js)
export const KIND = { TALL: 0, LADEN: 1, FIR: 2, SAPLING: 3, SNAG: 4 }; // as TREE in world.js
export const planted = (plan, d) => plan.at(plan.stand, d) > HAND;

// --- Parts, for PARTS in course.js. c is the builder -------------------------------------------------
const wood = (c) => (c.plan.wood ||= { trees: [], bare: [], via: [] });
// A tree somebody will remember. Without h and v it is one of the great old ones.
const tree = (c, d, u, o) => wood(c).trees.push({ d, u, h: c.r.range(20, 26), v: KIND.TALL, ...o });
// Open snow: an oval so many metres long and wide to either side of its middle.
const bare = (c, d, u, along, across) => wood(c).bare.push({ d, u, along, across });
// The easy line comes through here.
const via = (c, d, u) => wood(c).via.push([d, u]);
// The hill comes in steps: a short pitch and then a bench to turn on.
function steps(c, secs, slope, beat = 3.2) {
  for (let left = secs; left > 0.01; left -= beat) { const s = c.secs(Math.min(left, beat)); c.slope(s * 0.45, slope + 3); c.slope(s * 0.55, slope - 2.45); }
}

export const WOODS = {
  // The gate stands at the upper edge of the forest. The hill rolls over, and there they are.
  timberline(c, { top = 1000, W = 30, stand = 12, slope = 8, drop = 15 }) {
    c.top = top; c.plan.treeline = top + 420;
    c.shape({ W, wallH: 14, wallW: 80, rough: 0.35, room: 7, old: 1, treeIn: 1, treeOut: 1 }, 20);
    c.mark('glade', 0);
    c.slope(118, 6); c.slope(16, 5); c.slope(22, drop);
    c.shape({ stand }, 1, 8);
    bare(c, 4, 0, 26, 12); via(c, 8, 0);
    c.slope(c.secs(1), slope);
    c.calm(-60, 6);
  },

  // Just trees, so many metres apart at the top and so many at the bottom of it. rolls: how high the ground rises and falls.
  stand(c, { secs = 9, from = 0, to = 9, slope = 10, rolls = 0.5, W = 0 }) {
    const { r, plan } = c, a = c.d;
    if (W) c.shape({ W }, 50);
    if (from) c.shape({ stand: from }, 12);
    steps(c, secs, slope);
    c.shape({ stand: to }, c.d - a - 12, c.d - a - 12);
    if (rolls) for (let d = a + 24; d < c.d - 20; d += c.secs(r.range(1.9, 2.8))) plan.rollers.push({ d, u: r.range(-8, 8), len: c.secs(1.1), h: rolls * r.range(0.8, 1.2), w: 16 });
  },

  // Row after row, and the gaps of each are where the trees of the one above were: left, right, left, wherever you are on the hill.
  rows(c, { n = 6, beat = 1.25, gap = 8.5, slope = 10, shift = 0.5, loose = 1 }) {
    const { r } = c, W = c.now('W') + 6, u0 = r.range(-1, 1) * gap;
    for (let i = 0; i < n; i++) {
      c.slope(c.secs(beat), slope);
      for (let u = u0 % gap + (i % 2 ? shift * gap : 0) - Math.ceil(W / gap) * gap; u < W; u += gap) {
        const big = r() < 0.6;
        tree(c, c.d + r.range(-1.4, 1.4) * loose, u + r.range(-0.6, 0.6) * loose, big ? {} : { h: r.range(11, 16), v: KIND.FIR });
      }
      bare(c, c.d - c.secs(beat) / 2, 0, c.secs(beat) / 2 + 3.4, 200);
    }
    c.slope(6, slope);
  },

  // Two of the oldest trees in the wood, a gap to aim for between them, and thick trees to both sides. There is a way round, and it is longer.
  pinch(c, { gap = 5.5, u = 0, slope = 10, run = 1.6, wide = 10 }) {
    const { r } = c;
    c.slope(c.secs(run), slope + 1);
    const { d } = c;
    for (const s of [-1, 1]) {
      tree(c, d, u + s * gap / 2, { h: 27 });
      for (let q = gap / 2 + 2.7, i = 0; q < wide; q += r.range(2.5, 3), i++) tree(c, d + r.range(-0.5, 2.5) + i, u + s * q, i % 2 ? { h: r.range(9, 12), v: KIND.LADEN } : { h: r.range(12, 16), v: KIND.FIR });
    }
    bare(c, d - c.secs(run) * 0.5, u, c.secs(run) * 0.62, 7); bare(c, d + 11, u, 15, 7); bare(c, d, 0, 3.5, 60);
    via(c, d, u);
    c.slope(c.secs(0.9), slope - 1);
  },

  // Straight between two lines of old trunks, as if planted. The fast way down, if you hold still. The rest of the hill goes on beside it.
  alley(c, { secs = 2.4, gap = 5, apart = 6.5, slope = 11, u = 0 }) {
    const { r } = c, from = c.d;
    c.slope(c.secs(secs), slope);
    for (let d = from; d <= c.d; d += apart) for (const s of [-1, 1]) tree(c, d + r.range(-0.6, 0.6) + (s > 0) * apart * 0.3, u + s * (gap / 2 + r.range(0, 0.35)));
    bare(c, (from + c.d) / 2, u, (c.d - from) / 2 + 14, gap * 0.72);
    via(c, from + 4, u); via(c, c.d - 4, u);
  },

  // Where a storm has been: trunks lying down the hill to slide or jump, broken ones still standing around them.
  windfall(c, { n = 3, beat = 2.2, swing = 5, slope = 10 }) {
    const { r } = c; let s = r.sign();
    c.slope(c.secs(0.9), slope);
    for (let i = 0; i < n; i++, s = -s) {
      const { d } = c, u = s * swing * r.range(0.7, 1), len = r.range(10, 14);
      c.then(({ cx, rails, at }) => rails.push({ d, u, len, kind: 'log', yaw: (at(cx, d + len) - at(cx, d)) / len, clear: 3.4 }));
      bare(c, d + 7, u, 24, 4.4);
      if (i === 0) { via(c, d - 3, u); via(c, d + len, u); }
      for (const m of [-1, 1]) tree(c, d + r.range(-2, len), u + m * r.range(5, 6.5), { h: r.range(6, 9), v: KIND.SNAG });
      c.slope(c.secs(beat), slope);
    }
  },

  // A gully worn in between the roots of old trees, winding from one to the next. Its banks carry you round.
  roots(c, { n = 6, beat = 1.6, swing = 3.4, deep = 2.4, width = 9, slope = 10.5 }) {
    const { r } = c; let s = r.sign();
    c.shape({ pipe: width, trough: deep }, 40, 10);
    c.bottom.push([c.d, 0]);
    c.slope(c.secs(beat), slope);
    for (let i = 0; i < n; i++, s = -s) {
      const { d } = c;
      c.bottom.push([d, s * swing]);
      // It bends round one tree, and another stands high on the bank it swings up to.
      tree(c, d, -s * 2.4 + r.range(-0.4, 0.4)); tree(c, d + r.range(2, 5), s * (swing + 7.6 + r.range(0, 1.5)));
      if (r() < 0.6) tree(c, d + r.range(-4, 0), -s * (swing + 5.5 + r.range(0, 3)), { h: r.range(12, 17), v: KIND.FIR });
      bare(c, d, s * swing, c.secs(beat) * 0.62, 6.4); bare(c, d + 6, -s * 3.4, 6, 2.4); // nothing right behind the one you are looking at
      via(c, d, s * swing);
      c.slope(c.secs(beat), slope);
    }
    c.bottom.push([c.d, 0]);
    c.shape({ trough: 0 }, 34, 6);
  },

  // A clearing: sky, a drift to jump off, and time to breathe.
  clearing(c, { h = 1.1, len = 13, w = 10, slope = 10, steep = 21, run = 1.5, air = 1.5, wide = 19 }) {
    const from = c.d;
    c.slope(c.secs(run), slope);
    c.lip({ h, len, w, clear: 9 });
    const { d } = c;
    c.slope(6, slope); c.slope(c.secs(air), steep); c.slope(c.secs(0.9), slope);
    bare(c, (from + c.d) / 2 + 4, 0, (c.d - from) / 2 + 8, wide);
    via(c, d - len, 0); via(c, d + 6, 0);
    c.calm(from + 20);
    for (const s of [-1, 1]) if (c.r() < 0.7) tree(c, d + c.r.range(-20, 24), s * c.r.range(11.5, 14), { h: c.r.range(5, 8), v: KIND.SNAG });
  },

  // An island of rock with trees on it. One side is wide, on the other an alley runs straight past the rock.
  island(c, { secs = 2.6, slope = 11, gap = 4.6 }) {
    const { r } = c, s = r.sign(), from = c.slope(c.secs(1.3), slope), to = c.slope(c.secs(secs), slope);
    c.sign('fork', from - 30, 0, s > 0 ? { left: 'Easy', right: 'Tight' } : { left: 'Tight', right: 'Easy' });
    for (let d = from + 3; d < to - 2; d += r.range(5, 6.5)) c.rock(d, r.range(-1.6, 1.6), r.range(1.7, 2.9));
    for (let d = from + 5; d < to; d += 8) tree(c, d, r.range(-1.5, 1.5) + (r() < 0.5 ? 3.6 : -3.6) * 0.9, { h: r.range(9, 15), v: KIND.FIR });
    const u = s * (7.6 + gap / 2);
    for (let d = from; d <= to; d += 6.5) for (const m of [-1, 1]) tree(c, d + r.range(-0.6, 0.6) + (m > 0) * 2, u + m * (gap / 2 + r.range(0, 0.3)));
    const mid = (from + to) / 2, half = (to - from) / 2;
    bare(c, mid, u, half + 12, gap * 0.7); bare(c, mid, 0, half + 5, 5.6); bare(c, from - 22, 0, 26, 9);
    bare(c, mid, -s * 10.5, half + 6, 4.4);
    via(c, mid, -s * 10.5);
    c.slope(c.secs(0.8), slope);
  },
};

// --- Growing it --------------------------------------------------------------------------------------
// A place to look up what stands near a point without going through all of it.
function hash(cell) {
  const cells = new Map(), key = (i, k) => i * 4096 + k;
  return {
    add(o) { const k = key(Math.floor(o.d / cell) + 64, Math.floor(o.u / cell) + 256), list = cells.get(k); if (list) list.push(o); else cells.set(k, [o]); },
    some(d, u, reach, fn) {
      for (let i = Math.floor((d - reach) / cell) + 64, i1 = Math.floor((d + reach) / cell) + 64; i <= i1; i++) {
        for (let k = Math.floor((u - reach) / cell) + 256, k1 = Math.floor((u + reach) / cell) + 256; k <= k1; k++) for (const o of cells.get(key(i, k)) || []) if (fn(o)) return true;
      }
      return false;
    },
  };
}

// Fills plan.wood.trees: what the parts put down, then others wherever there is room for one, then small ones to brush through.
function* growing(plan) {
  const { wood, stand, W, at, lips, rails, signs, boulders } = plan, r = rng(plan.seed * 613 + 17), near = hash(6), { trees, bare } = wood;
  const [d0, d1] = span(plan);
  const taken = (d, u, more = 0) => bare.some((b) => ((d - b.d) / (b.along + more)) ** 2 + ((u - b.u) / (b.across + more)) ** 2 < 1)
    || lips.some((l) => d > l.d - l.len - 10 && d < l.d + 34 && Math.abs(u - l.u) < l.w + 1.5)
    || rails.some((q) => d > q.d - 12 && d < q.d + q.len + 20 && Math.abs(u - q.u) < 3.8)
    || boulders.some((b) => Math.hypot(d - b.d, u - b.u) < b.r + 1.6)
    || signs.some((s) => s.kind !== 'flag' && Math.abs(d - s.d) < 6 && Math.abs(Math.abs(u - s.u) - (s.w || 0) / 2) < 3);
  for (const t of trees) near.add(t);

  const most = W.reduce((m, w, i) => (stand[i] > HAND ? Math.max(m, w) : m), 0), wide = most + 7, tries = Math.round((d1 - d0) * wide * 2 * 0.5);
  for (let i = 0; i < tries; i++) {
    if ((i & 255) === 255) yield;
    const d = r.range(d0, d1), u = r.range(-wide, wide), gap = at(stand, d);
    if (gap < HAND || Math.abs(u) > at(W, d) + 7 || taken(d, u) || near.some(d, u, gap, (o) => Math.hypot(o.d - d, o.u - u) < gap)) continue;
    // Old ones for the most part, their bare trunks easy to see between. Where they stand further apart they are bigger.
    const k = r(), t = { d, u, ...(k < 0.62 ? { v: KIND.TALL, h: r.range(15, 19) + gap * r.range(0.1, 0.6) } : k < 0.8 ? { v: KIND.FIR, h: r.range(10, 15) } : k < 0.94 ? { v: KIND.LADEN, h: r.range(8, 12) } : { v: KIND.SNAG, h: r.range(5, 9) }) };
    trees.push(t); near.add(t);
    // Some have grown up in twos, so close together that nobody will think of going between.
    if (gap > 6.5 && r() < 0.3) { const a = r() * TAU, q = r.range(1, 1.5), o = { d: d + Math.sin(a) * q, u: u + Math.cos(a) * q, v: r() < 0.5 ? KIND.FIR : KIND.TALL, h: r.range(13, 17) }; trees.push(o); near.add(o); }
  }
  // Nobody gets killed by what they could not see: whatever has another trunk close below it is tall and bare at the foot.
  const hides = (t, more = 0) => near.some(t.d, t.u, 17, (o) => o.d > t.d + 2 && o.d < t.d + 17 && Math.abs(o.u - t.u) < 2.2 + more && o.v !== KIND.SAPLING);
  for (let i = 0; i < trees.length; i++) { const t = trees[i]; if ((t.v === KIND.LADEN || t.v === KIND.FIR) && hides(t)) { t.v = KIND.TALL; t.h = r.range(14, 19); } if ((i & 127) === 127) yield; }
  for (let i = 0, n = (d1 - d0) * wide * 2 / 90; i < n; i++) {
    if ((i & 63) === 63) yield;
    const d = r.range(d0, d1), u = r.range(-wide, wide), h = r.range(2, 3.6);
    if (at(stand, d) < HAND || taken(d, u, -1.5) || near.some(d, u, 2, (o) => Math.hypot(o.d - d, o.u - u) < 1.5) || hides({ d, u }, -0.8)) continue;
    trees.push({ d, u, v: KIND.SAPLING, h });
  }
  Object.assign(plan.wood, { d0, d1, W: most });
}
function span({ stand }) {
  let a = 0, b = stand.length - 1;
  while (a < b && stand[a] < HAND) a++;
  while (b > a && stand[b] < HAND) b--;
  return [a - 128, b - 128];
}

// --- A way through ------------------------------------------------------------------------------------
// Rows every STEP metres, cells CELL across, and how many cells over from one row to the next. One more or less from row to row is a
// bend that a board makes at 22 m/s with something in hand.
const STEP = 3, CELL = 0.4, MOST = 5, KS = MOST * 2 + 1, WISH = 3.4;

// The line with the most room beside it, as metres right of the middle for every metre of the run. Another seed likes other trees.
export const wayThrough = (plan, options) => atOnce(finding(plan, options));
export function* finding(plan, { seed = 0, via = plan.wood.via } = {}) {
  const { wood: { trees, d0, d1, W: most }, boulders, signs, W, at } = plan, from = Math.min(d0, 0), rows = Math.ceil((d1 + 20 - from) / STEP) + 1;
  const wide = Math.ceil((most + 2) / CELL), cols = wide * 2 + 1;
  const toll = new Float32Array(rows * cols), r = rng(seed * 97 + 3);
  // What it costs to pass a trunk: nothing from WISH metres on, more and more towards it, and too much where a board would touch it.
  const pass = (d, u, rad) => {
    const reach = rad + WISH;
    for (let i = Math.max(0, Math.ceil((d - reach - 1.5 - from) / STEP)); i < rows; i++) {
      const dd = Math.max(0, Math.abs(from + i * STEP - d) - STEP / 2); // a row stands for the ground halfway to the next
      if (dd >= reach) break;
      for (let j = Math.max(0, Math.ceil((u - reach) / CELL) + wide), j1 = Math.min(cols - 1, Math.floor((u + reach) / CELL) + wide); j <= j1; j++) {
        const q = Math.hypot(dd, (j - wide) * CELL - u) - rad;
        if (q < WISH) toll[i * cols + j] += q < 0.5 ? 400 + (0.5 - q) * 400 : (WISH - q) ** 2;
      }
    }
  };
  for (let i = 0; i < trees.length; i++) { const t = trees[i]; if (t.v !== KIND.SAPLING && t.d > from - 5) pass(t.d, t.u, 0.35 + 0.018 * t.h); if ((i & 63) === 63) yield; }
  for (const b of boulders) if (b.d > from && b.d < d1 + 25) pass(b.d, b.u, b.r + 0.4);
  for (const s of signs) if (s.w || s.kind === 'fork') for (const m of [-0.5, 0.5]) pass(s.d, s.u + m * (s.w || 0), 0.8);
  // Everybody has their own taste.
  if (seed) for (let i = 0; i < rows; i += 7) for (let n = 0; n < 5; n++) pass(from + (i + r() * 7) * STEP, r.range(-most, most), r.range(-2, 1.5));
  for (let i = 0; i < rows; i++) {
    const w = at(W, from + i * STEP) - 5;
    for (let j = 0; j < cols; j++) { const u = Math.abs(j - wide) * CELL; toll[i * cols + j] += 0.004 * u + (u > w ? (u - w) ** 2 * 0.5 : 0); }
    if ((i & 63) === 63) yield;
  }
  for (const [d, u] of via) { const i = Math.round((d - from) / STEP); if (i > 0 && i < rows) for (let j = 0; j < cols; j++) toll[i * cols + j] += Math.min(((j - wide) * CELL - u) ** 2 * 3, 400); }

  // From the top down: the cheapest way to be in each cell with each heading.
  let was = new Float32Array(cols * KS).fill(1e9), now = new Float32Array(cols * KS);
  const back = new Int8Array(rows * cols * KS);
  was[wide * KS + MOST] = 0;
  const row = (i) => {
    now.fill(1e9);
    for (let j = 0; j < cols; j++) for (let k = 0; k < KS; k++) {
      const q = was[j * KS + k];
      if (q >= 1e9) continue;
      for (let b = -1; b <= 1; b++) {
        const m = k + b, to = j + m - MOST;
        if (m < 0 || m >= KS || to < 0 || to >= cols) continue;
        const cost = q + toll[i * cols + to] + b * b * 0.9 + (m - MOST) ** 2 * 0.03, o = to * KS + m;
        if (cost < now[o]) { now[o] = cost; back[(i * cols + to) * KS + m] = b; }
      }
    }
    [was, now] = [now, was];
  };
  for (let i = 1; i < rows; i++) { row(i); if ((i & 7) === 7) yield; }
  let best = 0;
  for (let o = 0; o < was.length; o++) if (was[o] < was[best]) best = o;
  const u = new Float32Array(rows), m = new Float32Array(rows);
  for (let i = rows - 1, j = Math.floor(best / KS), k = best % KS; i >= 0; i--) {
    u[i] = (j - wide) * CELL; m[i] = (k - MOST) * CELL;
    const b = back[(i * cols + j) * KS + k]; j -= k - MOST; k -= b;
  }
  // Between the rows a curve that keeps its heading.
  return { from, to: from + (rows - 1) * STEP, cost: was[best], at(d) {
    const s = clamp((d - from) / STEP, 0, rows - 1.001), i = s | 0, t = s - i, a = m[Math.min(i + 1, rows - 1)], b = m[Math.min(i + 2, rows - 1)];
    const q = t * t * (3 - 2 * t);       // m[i] led here, m[i + 1] leads on
    return lerp(u[i], u[i + 1], q) + (t * (1 - t) * (1 - t) * (m[i] + a) / 2 - t * t * (1 - t) * (a + b) / 2);
  } };
}

// Grow the wood and lead the easy line through it.
export function* woodland(plan) {
  yield* growing(plan);
  const way = yield* finding(plan), { flow } = plan;
  for (let i = 0; i < flow.length; i++) {
    const d = i - 128;
    if (d < way.from || d > way.to + 60) continue;
    flow[i] = lerp(way.at(d), flow[i], smooth(way.to - 10, way.to + 60, d));
  }
}
