// The run: a slope profile, a centreline, and everything placed along it.
// Course space is (d, u): d metres downhill from the gate, u metres right of the centreline.
// World space is x right, y up, z = -d.
//
// A run is put together from parts, named in the `course` of its level (levels.js). Each part lays its own stretch of hill and
// puts on it what belongs there. It knows nothing of the others, so they can come in any order: see PARTS.
import { rng, smooth, lerp, clamp, sat, sign, DEG, TAU } from './math.js';
import { Noise } from './noise.js';
import { CLOUDS } from './chain.js';
import { WOODS, woodland } from './thicket.js';
import { atOnce, withBreaks } from './slices.js';
import { PIPES } from './superpipe.js';
import { FINALS } from './finals.js';

export const MAP_W = 512, MAP_H = 4096; // 1 m texels
export const D0 = -128, X0 = -256;
const END = D0 + MAP_H;
const FULL = ['cornice', 'gully', 'lip', 'boulders', 'rollers', 'fork', 'couloir', 'glades', { part: 'jump', size: 0 }, 'jibs', { part: 'jump', size: 1 }, 'jibs',
  { part: 'jump', size: 2 }, 'gap', 'home']; // the whole mountain, for a level that names no parts

// What a part can set about the ground. It holds until a later part says otherwise. W is half the width of the run, wallH and wallW
// the height and width of its walls, trough the depth of the gully and pipe how far from its bottom the walls are steepest, weave how
// many metres the easy line swings, room how far from it the trees begin. The rest are 0 to 1: rock in the walls, lumps in the snow,
// grooming, trees on the run and beside it, how old the forest is, and how much the run winds. stand is the odd one out: metres between
// the trees where each of them is placed by hand (thicket.js), 0 elsewhere.
const GROUND = { W: 34, wallH: -10, wallW: 90, trough: 0, pipe: 12.5, weave: 0, room: 6.2, rocky: 0, rough: 0.7, groom: 0, treeIn: 0, treeOut: 0, old: 0, bend: 0, stand: 0 };
const MARKS = ['chute', 'chuteEnd', 'glade', 'gladeEnd', 'park', 'parkEnd', 'mega', 'finish']; // from the top down
const JIBS = ['rail', 'box', 'kink', 'rainbow'];
const VALLEY = 95; // about how high its floor lies (region.js)

const tan = (deg) => Math.tan(deg * DEG);
const everyMetre = (f) => Float32Array.from({ length: MAP_H }, (_, i) => f(i + D0));
const at = (arr, q) => { const i = clamp(q - D0, 0, MAP_H - 1.001), a = i | 0; return arr[a] + (arr[a + 1] - arr[a]) * (i - a); };
// Eases from one [d, value] to the next.
function valueAt(frames, d) {
  let k = 0;
  while (k < frames.length - 1 && d >= frames[k + 1][0]) k++;
  const [d0, a] = frames[k], next = frames[k + 1];
  return next ? lerp(a, next[1], smooth(d0, next[0], d)) : a;
}
// Metres flown by somebody who leaves an edge at v m/s on a slope of up, above ground that falls away by down, and h lower to begin with.
function flight(v, up, down, h = 0) {
  const g = 10.5, vx = v / Math.hypot(1, up), fall = vx * (up + down);
  return vx * (fall + Math.sqrt(fall * fall + 2 * g * h)) / g;
}

// --- The builder ---------------------------------------------------------------------------------
class Builder {
  constructor(seed) {
    this.r = rng(seed * 7919 + 13);
    this.d = D0;                                    // where the next part begins
    this.v = 7.5;                                   // how fast somebody is going there who just lets it run
    this.top = 1500;                                // height of the gate
    this.fallen = 0;                                // metres the run has come down since
    this.lit = 0;                                   // at night: on which side the last floodlight stands, -1 or 1
    this.angles = new Float32Array(MAP_H);
    this.frames = Object.fromEntries(Object.entries(GROUND).map(([k, v]) => [k, [[D0, v]]]));
    this.easy = [[D0, 0]]; this.bottom = [[D0, 0]]; // [d, u] the easy line and the bottom of the gully pass through
    this.later = []; this.strings = 0;
    this.plan = {
      seed, zones: [], marks: {}, calm: [], treeline: 1070, gap: null, lift: null, village: [], at,
      lips: [], cliffs: [], rollers: [], kickers: [], rails: [], pillows: [], // things to ride
      boulders: [], scree: [], open: [], giants: [],                          // rocks one by one, places strewn with them, lanes without, great trees
      gates: [], signs: [], lessons: [],
    };
  }

  // Lay n metres at an angle, in degrees. Returns where that ends.
  slope(n, angle) {
    const a = angle * DEG, grip = lerp(0.068, 0.045, this.now('groom'));
    for (n = Math.round(n); n > 0; n--, this.d++) {
      if (this.d < END) this.angles[this.d - D0] = angle;
      // Gravity, friction and drag as in RIDE (physics.js).
      const pull = 10.5 * (Math.sin(a) - grip * Math.cos(a)) - 0.0041 * this.v * this.v;
      if (this.d >= 0) { this.v = Math.sqrt(Math.max(this.v * this.v + 2 * pull / Math.cos(a), 25)); this.fallen += tan(angle); }
    }
    return this.d;
  }
  // Metres covered in t seconds at the speed people have here: rhythm is laid out by the clock, not by the metre.
  secs(t) { return this.v * t; }
  about(x, spread) { return x + this.r.range(-spread, spread); }

  // Ease the ground into another shape over so many metres, from here or from a little further up.
  shape(to, over = 60, back = 0) {
    const from = this.d - back;
    for (const k in to) {
      const f = this.frames[k], was = valueAt(f, from);
      while (f.length > 1 && f[f.length - 1][0] >= from) f.pop();
      f.push([from, was], [from + over, to[k]]);
    }
  }
  now(name) { return valueAt(this.frames[name], this.d); }
  // The easy line, the one you are on if you do nothing, passes u metres right of the middle here.
  lead(u, d = this.d) { this.easy.push([d, u]); }
  // Straight and even ground, so that jumps line up.
  calm(from, to = this.d) { this.plan.calm.push([from, to]); }
  // What can only be placed once the run is bent into shape.
  then(fn) { this.later.push(fn); }
  // A chairlift beside the run, from just below the finish to la metres from the top.
  lift(la) { this.then((plan) => { plan.lift = chairlift(plan, la ?? Math.min(plan.marks.park - 46, plan.marks.finish - 360)); }); }

  within(name) { const { zones } = this.plan; return zones[zones.length - 1]?.name === name; }
  zone(name, { arch = 0, from = this.d } = {}) {
    const { zones } = this.plan, was = zones[zones.length - 1];
    if (was?.name === name) return;
    if (was) was.d1 = from;
    zones.push({ name, d0: from, d1: END });
    if (arch) this.sign('arch', from, 0, { zone: name, w: arch });
  }
  mark(name, d = this.d) { this.plan.marks[name] ??= d; }
  sign(kind, d, u, more) { this.plan.signs.push({ kind, d, u, ...more }); }
  gate(run, d, u, w = 5) { this.plan.gates.push({ d, u, w, run }); }
  rock(d, u, r) { this.plan.boulders.push({ d, u, r }); }
  giant(d, u, h = this.r.range(21, 27)) { this.plan.giants.push({ d, u, h }); }
  // A wind lip here: the snow swept up into a ramp h high over len metres.
  lip(o) { this.plan.lips.push({ d: this.d, u: 0, len: 14, h: 1, w: 10, ...o }); }
  cliff(o) { this.plan.cliffs.push({ d: this.d, u: 0, w: 25, h: 5, ...o }); }
  // At night a floodlight beside the run, first on one side and then on the other: one for every place where something happens, and
  // the dark in between. Each is a cost on weak machines, so a dozen or so have to do for a whole run.
  lamp(d, side = (this.lit = -this.lit)) {
    if (this.lit) this.then((plan) => (plan.lamps ||= []).push({ d, u: side * (at(plan.W, d) + 1.2) }));
  }
  // A half-pipe of snow. It snakes away from its gates, so riding from one to the next takes you up one wall and then the other.
  pipe({ gates, beat, swing, deep, slope, w = 5, snake = 0.65 }) {
    this.shape({ trough: deep }, 44, 30);
    const run = this.strings++, s = this.r.sign();
    this.lead(0); this.bottom.push([this.d, 0]); this.gate(run, this.d, 0, w + 1);
    this.slope(this.secs(beat * 0.9), slope);
    for (let i = 0; i < gates; i++) {
      const u = (i % 2 ? -s : s) * swing * (i ? 1 : 0.8);
      this.lead(u); this.bottom.push([this.d, -u * snake]); this.gate(run, this.d, u, w);
      this.slope(this.secs(beat), slope);
    }
    this.lead(0); this.bottom.push([this.d, 0]);
    this.shape({ trough: 0 }, 34, 6);
  }
  // What has been put down since `from` is where a move can be learned. The stretch is announced three seconds before the first chance,
  // but not before the last one of the lesson above it has been landed.
  lesson(id, from) {
    const { gates, lips, kickers, rails, lessons } = this.plan;
    const all = ({ steer: gates, grind: rails }[id] || [...lips, ...kickers]).filter((s) => s.d >= from).sort((a, b) => a.d - b.d), first = all[0].d;
    const d0 = Math.max(first - this.secs(3), (lessons[lessons.length - 1]?.d1 ?? 0) + 4);
    lessons.push({ id, d0, d1: all[all.length - 1].d + 6 });
    // You ride in under its name, wide enough for both lanes of a jump: its legs are solid. Not so close to an arch that one hides the other.
    let d = Math.max(18, first - 48);
    for (const s of this.plan.signs) if (s.kind === 'arch' && Math.abs(s.d - d) < 45) d = s.d + 45;
    this.sign('lesson', d, 0, { id, w: 30 });
  }
}

// Whether somebody who rides through one gate can see the next, or only the brow in between.
function inView(P, from, to) {
  const eye = from - 5.7, a = at(P, eye) + 1.5, b = at(P, to) + 1.2;
  for (let d = from; d < to; d += 2) if (at(P, d) > lerp(a, b, (d - eye) / (to - eye)) - 0.2) return false;
  return true;
}

// The angle a kicker has to end at to keep somebody in the air for t seconds who leaves it at v m/s and does nothing: over ground that
// falls away by near for the first few metres and by steep from there.
function lipFor(t, v, len, near, steep) {
  const tail = 8;
  let lip = -12;
  for (let left = -1; left < 0 && lip < 24; lip += 0.25) {
    const a = lip * DEG, x = v * Math.cos(a) * t, h = len * (Math.sin(a) + Math.sin(near * DEG)) / 2;
    left = h + v * Math.sin(a) * t - 5.25 * t * t + Math.min(x, tail) * tan(near) + Math.max(0, x - tail) * tan(steep);
  }
  return lip;
}

// --- The parts -----------------------------------------------------------------------------------
// c is the run so far. What follows is what a level can ask for, and what it gets if it does not say.
const PARTS = {
  ...WOODS, // levels made of trees
  ...PIPES, // and of a very big pipe
  ...FINALS, // rails, and jumps that keep growing
  ...CLOUDS, // and what joins one mountain to the next

  // The gate stands on a ledge that carries on while the mountain falls away beneath it, and breaks off. Two seconds in you are in the air.
  cornice(c, { top = 1500, edge = 7.5, steep = 39, land = 46, W = 42, wallH = 0, wallW = 90, rocky = 0 }) {
    c.top = top;
    c.zone('Summit bowl', { from: -40 });
    c.shape({ W, wallH, wallW, rough: 0.06, rocky }, 118);
    c.slope(108, 14); c.slope(20, 3);
    c.cliff({ d: edge, w: 27, hold: 4 });
    c.slope(land, steep); c.slope(14, 27);
    c.calm(-60);
  },

  // The wind has carved a gully between rocks.
  gully(c, { gates = 7, beat = 1.35, swing = 3.8, deep = 5.5, slope = 15.5 }) {
    c.zone('The gully');
    c.shape({ W: 40, wallH: 20, wallW: 70, rough: 0.35, bend: 0.7 }, 70, 20);
    const from = c.d;
    c.pipe({ gates, beat, swing, deep, slope });
    c.shape({ bend: 0 }, 34, 6);
    for (let d = from + 6; d < c.d - 10; d += c.r.range(9, 15)) c.plan.scree.push({ d0: d, d1: d + 4, u0: 25, u1: 38, n: 2, big: [1.4, 3.8], bits: 2 });
  },

  // A wind lip right across the line, thrown up by the ground itself, and room to come down.
  lip(c, { h = 1.7, len = 16, w = 11, flat = 12.5, steep = 28, run = 1.3 }) {
    const from = c.slope(c.secs(run), flat);
    c.lip({ h, len, w });
    c.sign('jump', from - 46, w + 3, { what: 'jump' });
    c.slope(8, flat); c.slope(flight(c.v * 1.2, 2 * h / len - tan(flat) + 0.12, tan(steep), h), steep);
    c.calm(from - 40);
  },

  // Rocks from knee-high to as big as a hut, lying in heaps, and three ways between them, each with flags of its own. The wide lane winds
  // past the biggest and asks for nothing. On one side a slab throws you clear of it all. On the other the rocks stand so close that you
  // could touch them left and right: every one you shave past in there counts.
  boulders(c, { secs = 5.5, slope = 22 }) {
    const { r, plan } = c, s = r.sign(), CRACK = s * 18.5, SLAB = -s * 21.5, BEND = s * 2.6, ARCH = 56;
    c.zone('Boulder field', { arch: ARCH }); // all three ways lead through it, and its legs stand where nobody rides
    c.shape({ W: 38, wallH: 26, wallW: 46, rocky: 0.8, rough: 0.5 }, 70, 50);
    const from = c.d, n = Math.max(3, Math.round(c.secs(secs) / 12)), len = n * 12, to = from + len, slab = from + 56, mouth = from + 62;
    for (let i = 6 * n - 6; i > 0; i--) r(); // the rocks have dice of their own, so that all that lies below stays as it is
    // How the wide lane bends: away from the slab first, then away from the crack. The same ease as in pendulum().
    const wide = (d) => { const q = clamp((d - from) / len * 4, 0, 4); return BEND * (q < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * q) : q < 3 ? Math.cos(Math.PI * (q - 1) / 2) : -0.5 - 0.5 * Math.cos(Math.PI * (q - 3))); };
    for (const [q, u] of [[0, 0], [1, BEND], [3, -BEND], [4, 0]]) c.lead(u, from + len * q / 4);

    const dice = rng(plan.seed * 977 + 31), lie = [], heaps = [], put = (d, u, r, more) => lie.push({ d, u, r, ...more });
    // Would a rock of size q leave the lanes and the feet of the arch free here, and is it not inside another one?
    const fits = (d, u, q, spare = 0, crack = 2.4, among = lie) => {
      if (d < from + 4 + q && Math.abs(Math.abs(u) - ARCH / 2 - 1.5) < q + 2.5) return false;
      if (Math.abs(u - wide(d)) < q + 7.4 + spare || Math.abs(u - SLAB) < q + 6.6 + spare || (Math.abs(u - CRACK) < q + crack && d > mouth - 20)) return false;
      for (const o of among) if (Math.abs(d - o.d) < o.r + q && (d - o.d) ** 2 + (u - o.u) ** 2 < (Math.max(o.r, q) + Math.min(o.r, q) * 0.35) ** 2) return false;
      return true;
    };
    // One big rock on a drift of snow. What leans on it and what has broken off it comes last.
    const heap = (d, u, q, mates = 3, crumbs = 5) => { put(d, u, q, { squash: dice.range(0.78, 1.04), sink: dice.range(-0.28, 0.12), snow: dice.range(0.55, 1) }); heaps.push({ d: d - q * 0.15, u, r: q * 1.35, h: q * 0.2, q, mates, crumbs }); };
    // The crack: its walls reach in from alternate sides, a hut now and then among them. A steady hand gets through, a nervous one does not.
    const walls = [];
    for (let i = 0, d = mouth; d < to - 4; i++, d += 12) for (const m of [1, -1]) {
      const near = (i % 2 ? 1 : -1) === m, room = (Math.abs(CRACK - wide(d)) - 9) / 2, q = Math.min(near ? [4.3, 4.2, 2.1][i % 3] * dice.range(0.92, 1) : dice.range(1.3, 2.2), m < 0 ? room : 9);
      walls.push([d + dice.range(-1.5, 1.5), CRACK + m * s * (q + (near ? dice.range(1.2, 1.4) : dice.range(2.9, 3.5))), q]);
    }
    for (const [d, u, q] of walls.sort((a, b) => b[2] - a[2])) if (fits(d, u, q, 0, 0)) heap(d, u, q, q > 3 ? 3 : 1, q > 3 ? 5 : 2);
    // Two huts keep the slab and the wide lane apart. Past them nothing does: whoever flew off the slab has room to come back.
    for (const [q, size] of [[44, 4.3], [58, 3.4]]) { const a = SLAB + s * 6.7, b = wide(from + q) - s * 7.5, o = Math.min(Math.abs(b - a) / 2, size); heap(from + q, lerp(a, b, 0.5), o, 3, 4); }
    // The crack and the wide lane, once that has bent away, have a whole ridge between them.
    for (let d = mouth + 26; d < to - 6; d += 25) { const q = Math.min(4.3, (Math.abs(CRACK - wide(d)) - 11.5) / 2); if (q > 1.2) heap(d + dice.range(-2, 2), wide(d) + s * (7.6 + q), q, 3, 4); }
    // Down both edges of the run, and first of all at the top, where they frame what is to come. Not where the slab throws people.
    for (const m of [-1, 1]) for (let d = from + (m === s ? 13 : 18); d < to; d += m === s ? 21 : 18) {
      const q = dice.range(2.4, 4.4), free = d < slab - 4 || d > slab + 74 ? 7 : 16, u = m === s ? CRACK + s * (q + dice.range(8, 15)) : SLAB - s * (q + free + dice.range(0, 5)), x = d + dice.range(-3, 3);
      if (fits(x, u, q)) heap(x, u, q, 3, 6);
    }
    // What leans on a big rock, and what has broken off it and lies about in front of it and beside it. In the lee of the drifts anything small
    // would be lost on everybody, and a trap besides: from the wide lane and from the slab it has to be in view two seconds before you are there,
    // and one and a quarter.
    const snow = (b, d, u) => { const p = (d - b.d) / b.r; return b.h * (1 - smooth(0.15, 1.05, Math.sqrt((p > 0 ? p * 1.25 : p * 0.75) ** 2 + ((u - b.u) / b.r) ** 2))); }; // as in sculpt()
    const by = heaps.map((b) => heaps.filter((o) => (o.d - b.d) ** 2 + (o.u - b.u) ** 2 < (o.r + b.r) ** 2)); // drifts that run into each other, itself among them
    const hidden = (d, u, q) => {
      if (q < 1.3) for (const far of [38, 60]) for (const e of [wide(d - far), SLAB * (1 - smooth(slab + 40, slab + 105, d - far))]) for (let i = 0; i < heaps.length; i++) {
        const b = heaps[i]; if (b.d > d + b.r || b.d < d - 45) continue;
        const k = clamp(((b.d - d + far) * far + (b.u - e) * (u - e)) / (far * far + (u - e) ** 2), 0, 1); // where the line of sight comes closest to its middle
        for (let t = k, n = 0; n < 2 && t < 0.98; n++, t += b.r * 0.5 / far) { let y = 0; for (const o of by[i]) y += snow(o, d - far * (1 - t), lerp(e, u, t)); if (y > lerp(1.2, q - 0.2, t)) return true; }
      }
      return false;
    };
    for (const loose of [false, true]) for (const b of heaps) for (let i = 0, k = 0; i < 40 && k < (loose ? b.crumbs : b.mates); i++) {
      const { q } = b, a = dice.range(-1, 1) * (loose ? 2.3 : Math.PI), o = loose ? dice.range(0.34, 0.9) : q * dice.range(0.3, 0.58), e = loose ? q * dice.range(1.15, 2.1) + o : q * 0.86 + o * dice.range(0.5, 1);
      const d = b.d + q * 0.15 - Math.cos(a) * e, u = b.u + Math.sin(a) * e; if (Math.abs(u) > 44 || !fits(d, u, o, loose ? 0.9 : 0.3, loose ? 3.2 : 2.4) || hidden(d, u, o)) continue;
      put(d, u, o, { squash: dice.range(loose ? 0.6 : 0.7, loose ? 0.95 : 1), sink: dice.range(loose ? -0.2 : -0.1, 0.15) }); k++;
    }
    plan.boulders.push(...lie); for (const { d, u, r, h } of heaps) plan.pillows.push({ d, u, r, h });
    // Two stones touch, or somebody fits in between. Anything less looks like a way and is none, so a stone that leaves such a gap moves over to the nearest place
    // where it leaves none. Moved, not thrown again: with one more or less, the dice in world.js would fall differently for all that lies further down. And not
    // at the edges, where the loose ones of world.js come to lie among them.
    const tight = (o, d, u, q) => { const far = (d - o.d) ** 2 + (u - o.u) ** 2, solid = 0.94 * (o.r + q); return far > solid ** 2 && far < (solid + 0.6) ** 2; };
    for (const a of lie.slice(heaps.length).filter((o) => Math.abs(o.u) < 30).sort((p, q) => p.r - q.r)) c.then(() => {
      const { d, u, r } = a, few = r < 0.9, by = lie.filter((o) => o !== a && Math.max(Math.abs(d - o.d), Math.abs(u - o.u)) < o.r + r + 2.4), free = (x, y) => !by.some((o) => tight(o, x, y, r));
      if (!free(d, u)) for (let i = 1; i < 200; i++) {
        const t = i * 2.4, e = 0.12 * Math.sqrt(i), x = d + Math.cos(t) * e, y = u + Math.sin(t) * e;
        if (Math.abs(y) < 30 && fits(x, y, r, few ? 0.9 : 0.3, few ? 3.2 : 2.4, by) && free(x, y) && !hidden(x, y, r)) { a.d = x; a.u = y; break; }
      }
    });

    for (let i = 0; i < n; i++) for (const m of [-1, 1]) { const d = from + 10 + i * 12; c.sign('flag', d, wide(d) + m * 6.2, { tone: 0 }); }
    for (const m of [-1, 1]) for (const q of [32, 48]) c.sign('flag', from + q, CRACK + m * 1.9, { tone: 2 });
    for (const m of [-1, 1]) for (const q of [22, 38]) c.sign('flag', from + q, SLAB + m * 4.6, { tone: 1 });
    plan.lips.push({ d: slab, u: SLAB, len: 11, h: 1.15, w: 5, side: true });
    for (const [u, half] of [[SLAB, 7.5], [0, 10], [CRACK, 5]]) plan.open.push({ d0: from - 30, d1: to + 20, u, half });
    plan.scree.push({ d0: from + 12, d1: to + 6, u0: 31, u1: 46, n: 36, big: [1.2, 3.8], bits: 3 });
    c.slope(to - from, slope);
    c.calm(from - 10);
  },

  // Bumps in a row, a beat apart: soak them up, or jump one and come down on the back of the next.
  rollers(c, { n = 3, beat = 1, h = 1.3, w = 15, slope = 17, run = 0.8 }) {
    const from = c.d;
    c.lead(0); c.slope(c.secs(run), slope);
    for (let i = 0; i < n; i++) {
      const len = c.secs(beat);
      c.plan.rollers.push({ d: c.d + len / 2, u: 0, len, h, w });
      c.slope(len, slope);
    }
    c.calm(from);
  },

  // One big lip on one side of a spine of rock, two small ones in a row on the other. The easy line takes the small ones.
  fork(c, { slope = 16, steep = 25 }) {
    const s = c.r.sign(), side = 10.5, from = c.d, words = ['Double', 'Big'];
    c.lead(0, from - 26); // early, or somebody who only looks on rides into the rocks
    c.slope(c.secs(2.1), slope);
    const d = c.d;
    c.sign('fork', d - 32, 0, s > 0 ? { left: words[0], right: words[1] } : { left: words[1], right: words[0] });
    c.lead(-s * side, d - 20); c.lead(-s * side, d + 56); c.lead(0, d + 104);
    c.lip({ u: s * side, len: 19, h: 2.1, w: 7.5 });
    c.lip({ d: d - 4, u: -s * side, len: 12, h: 0.95, w: 7.5 }); c.lip({ d: d + 44, u: -s * side, len: 12, h: 0.95, w: 7.5 });
    for (let q = d - 28; q < d + 7; q += c.r.range(3.2, 4.6)) c.rock(q, c.r.range(-0.5, 0.5), lerp(1, 2.2, smooth(d - 32, d - 10, q)) * c.r.range(0.85, 1.1));
    c.slope(6, slope); c.slope(86, steep);
    c.calm(from);
  },

  // Rock walls close in, and the floor drops away beneath you once for every height in cliffs.
  couloir(c, { cliffs = [6.2, 5.2], W = 35, steep = 30 }) {
    const { r, plan } = c, from = c.d;
    c.mark('chute');
    c.zone('Couloir', { arch: 36 });
    c.shape({ rocky: 1 }, 100, 110); c.shape({ W, wallH: 48, wallW: 33, weave: 5, rough: 1, bend: 1 }, 90, 90);
    c.slope(16, steep - 3);
    cliffs.forEach((h, i) => {
      c.slope(34, i ? 23 : steep - 3);
      c.cliff({ u: r.range(-4, 4), h: c.about(h, 0.5), w: W * 0.72 });
      c.sign('jump', c.d - 52, sign(r.range(-1, 1)) * 13, { what: 'cliff' });
      c.slope(88, steep);
    });
    c.shape({ treeOut: 0.18 }, 100, 60);
    c.slope(48, 21);
    c.mark('chuteEnd');
    c.shape({ rocky: 0 }, 80, 40);
    plan.scree.push({ d0: from - 40, d1: c.d + 20, u0: -9, u1: 20, n: Math.round((c.d - from) / 9), big: [0.9, 3.8], bits: 3, wall: true });
    for (const k of plan.cliffs) if (k.d > from) plan.scree.push({ d0: k.d - 7, d1: k.d + 12, u0: k.w - 6, u1: k.w + 12, n: 16, big: [0.8, 2.8], bits: 2 });
  },

  // Down through the trees on a winding line, threaded with gates, logs to slide and lips in small clearings.
  glades(c, { steps = [23, 16, 22, 15, 24, 17, 21, 17], lips = [2, 5], weave = 21, W = 66 }) {
    const { plan } = c, n = 97, clear = [], enter = c.d + 10;
    c.zone('Glades', { arch: 36 });
    c.shape({ W, wallH: 20, wallW: 78, weave, rough: 1, bend: 1 }, 100, 20); c.shape({ treeIn: 0.35, treeOut: 0.7 }, 80);
    c.slope(c.about(84, 8), 16);
    c.mark('glade');
    c.shape({ treeIn: 1, treeOut: 1 }, 130);
    const from = c.d;
    steps.forEach((angle, i) => {
      if (lips.includes(i)) { c.lip({ d: c.d + 8, len: 11, h: 0.9, w: 7, flow: true }); clear.push(c.d + 8); }
      c.slope(c.about(n, 8), angle);
    });
    c.shape({ treeIn: 0 }, 70, 70); c.shape({ weave: 0 }, 100, 60);
    c.mark('gladeEnd');
    const to = c.d, v = c.v, r = c.r, first = c.strings; c.strings += lips.length + 1;
    c.then(({ flow, cx, P, rails, pillows, gates }) => {
      const along = (q) => at(flow, q) + at(cx, q);
      // Everything on the line comes a beat apart: gates that lead to a log, a lip, and on.
      for (let q = enter, k = 0, run = first, last = null, free = 0, log = null; q < to + 16;) { // last: the gate before, free: past whatever came after it
        const lip = clear.find((d) => q > d - 30 && q < d + 50);
        if (lip) { q = lip + 52; run++; k = 0; last = null; continue; }
        if (k % 4 === 3 && q > from && q < to - 60 && !clear.some((d) => q > d - 50 && q < d)) {
          const len = r.range(10, 15), u = at(flow, q) + r.sign() * r.range(1.5, 3.5);
          rails.push(log = { d: q, u, len, kind: 'log', yaw: (along(q + 12) - along(q)) / 12 });
          free = q + len + 4; q += len + v * 0.9;
        } else {
          // Up onto the brow that would hide it, but never so close behind a log that somebody who has slid it to its end could no longer get there.
          const aside = (p) => log && Math.abs(along(p) - at(cx, log.d) - log.u - log.yaw * (p - log.d)) - 2.7 > 0.16 * (p - log.d - log.len);
          while (last && q > Math.max(last + 24, free) && !inView(P, last, q) && !aside(q - 1)) q--;
          gates.push({ d: q, u: at(flow, q), w: 5.4, run }); last = q; log = null; free = 0; q += v * 1.45;
        }
        k++;
      }
      for (let q = from + 30; q < to - 30; q += r.range(17, 30)) {
        const pr = r.range(2.8, 5.2), u = at(flow, q) + r.sign() * r.range(0, 15), h = pr * r.range(0.13, 0.19); // any steeper and they kick like a ramp
        const near = (d, du) => q > d - pr * 1.6 - 1 && q < d + pr * 1.6 + 1 && Math.abs(u - du) < pr + 4;
        if (rails.some((l) => l.kind === 'log' && [0, 0.5, 1].some((k) => near(l.d + l.len * k, l.u))) || gates.some((g) => near(g.d, g.u))) continue;
        pillows.push({ d: q, u, r: pr, h });
      }
    });
    plan.scree.push({ d0: from - 40, d1: to - 60, u0: 10, u1: 62, n: 26, big: [0.7, 1.9], bits: 1 });
  },

  // Two kickers side by side, the bigger one worth more, and a long landing under both.
  jump(c, { size = 0, run = 46 }) {
    const s = c.r.sign(), first = c.plan.marks.park === undefined;
    c.zone('Terrain park', { arch: 34 });
    if (first) {
      c.shape({ W: 45, wallH: 11, wallW: 52, rough: 0.06, groom: 1, bend: 1 }, 46);
      c.slope(30, 14);
      c.mark('park');
    }
    const from = c.slope(run, 13.5);
    c.plan.kickers.push({ d: from, u: -s * 9.5, w: 7, len: 9 + size, lip: -4 + size, tone: 0 }, { d: from, u: s * 9.5, w: 8, len: 11 + size * 1.5, lip: size, tone: 1 });
    c.sign('jump', from - 52, s * 17, { what: 'jump' });
    c.slope(8 + size * 2, 9); c.slope(88 + size * 8, 24 + size * 0.5); c.slope(14, 20);
    c.calm(from - 70);
    c.plan.marks.parkEnd = c.d;
  },

  // A yard full of rails: whatever line you are on, there is one.
  jibs(c, { n = 105 }) {
    const { r } = c, from = c.d, i0 = r.int(0, 3), kind = (i) => JIBS[(i0 + i) % 4];
    c.slope(n, 15);
    c.plan.rails.push({ d: from + 14, u: -9, len: 22, kind: kind(0) }, { d: from + 22, u: 0.5, len: 26, kind: kind(1) },
      { d: from + 14, u: 10, len: 22, kind: kind(2) }, { d: from + 58, u: r.sign() * 5, len: 28, kind: kind(3) });
    c.calm(from - 10, c.d + 10);
    c.plan.marks.parkEnd = c.d;
  },

  // Four seconds in the air over a crevasse. Gates down the run-in carry you to it at full speed.
  gap(c) {
    const { plan, r } = c;
    c.zone('The gap', { arch: 34 });
    c.shape({ rough: 0.5, groom: 1 }, 60);
    c.slope(36, 20);
    const run = c.strings++, pitch = c.about(180, 8), from = c.d;
    for (let i = 0; i < 6; i++) c.gate(run, from - 46 + i * 38, 0, 8 - i * 0.5);
    c.shape({ rough: 0.08, W: 44, wallH: 13 }, pitch - 40);
    c.slope(pitch, 28.5); c.slope(14, 20); c.slope(48, 12); // eased, or at full speed the bend at the foot of it jolts
    c.mark('mega');
    const d = c.d;
    plan.kickers.push({ d, u: 0, w: 21, len: 21, lip: 9, tone: 2, mega: true });
    c.sign('jump', d - 60, r.sign() * 15, { what: 'gap' });
    c.slope(26, 7); c.slope(136, 33.5); c.slope(28, 24);
    c.shape({ W: 48, wallH: 11 }, 200, 200);
    c.calm(d - 110, d + 230);
    c.then(() => { plan.gap = crevasse(plan, d); });
  },

  // --- a couloir to be afraid of ---

  // The walls come closer from drop to drop, every drop is higher than the one before, and none shows what lies below it. Before the
  // last drop of `cliffs` the couloir is no wider than a road, with teeth of rock reaching in from both sides.
  needle(c, { cliffs = [4, 5.2, 6.5], wide = [19, 15, 10.5], steep = 32, run = 1.7, teeth = 5, beat = 1.05 }) {
    const { r } = c;
    c.plan.treeline = c.top - 700; // nothing grows on ground like this
    c.mark('chute');
    c.zone('Couloir', { arch: 30 });
    cliffs.forEach((h, i) => {
      const W = wide[i], last = i === cliffs.length - 1;
      c.shape({ W, wallH: 62, wallW: 31, rocky: 1, rough: 0.7, bend: 1.7 }, 70, 24);
      c.slope(c.secs(run), steep);
      if (last) {
        c.zone('The throat', { arch: 22 });
        for (let k = 0, s = r.sign(); k < teeth; k++, s = -s) {
          const d = c.slope(c.secs(beat), steep), big = r.range(2, 3.2);
          c.lead(-s * 0.9); c.rock(d, s * (big + r.range(2.7, 3.3)), big);
        }
        c.slope(c.secs(0.8), steep);
      }
      c.lead(0);
      c.slope(26, 21);
      c.cliff({ h, w: W + 9 });
      c.calm(c.d - 24, c.d + 60);
      c.slope(7, 21); c.slope(c.secs(2.8), steep + 3); // even up to the edge: were it to bend over before, you would leave the snow too early
    });
  },

  // Straight, and steeper than anything above it. At its foot the walls all but close, and right behind that gap the mountain stops.
  eye(c, { pitch = 3.3, steep = 37, h = 8, gap = 4.2 }) {
    c.shape({ W: 13, wallH: 66, wallW: 34, bend: 0.4 }, 60, 20);
    c.slope(c.secs(pitch), steep);
    c.slope(24, 24);
    c.shape({ W: gap, wallH: 46, wallW: 17 }, 46, 58);
    for (const s of [-1, 1]) { const big = c.r.range(2.2, 3); c.rock(c.about(c.d - 8, 1.5), s * (gap + 1.6 + big), big); }
    c.cliff({ h, w: 24 });
    c.calm(c.d - 60, c.d + 90);
    c.shape({ W: 44, wallH: 26, wallW: 60, rocky: 0.5, bend: 0.5 }, 60, -4);
    c.slope(7, 24); c.slope(c.secs(3), steep - 2); c.slope(24, 27);
    c.mark('chuteEnd');
  },

  // --- an old forest ---

  // The gate stands on a logging road along the hill. Its bank falls away into the trees.
  road(c, { top = 1000, edge = 9.5, steep = 33, land = 20, W = 44, room = 5 }) {
    c.top = top; c.plan.treeline = top + 400; // it takes shelter to grow this old
    c.zone('Glades', { from: -40 });
    c.shape({ W, wallH: 16, wallW: 80, rough: 0.5, room, old: 1, treeIn: 1, treeOut: 1 }, 20);
    c.mark('glade', 0);
    c.slope(118, 7); c.slope(13, 4);
    c.lead(0, edge); c.lead(0, edge + 10);
    c.cliff({ d: edge, w: 15, hold: 4, clear: 6.5 });
    for (const s of [-1, 1]) c.giant(c.about(edge + 4, 1), s * c.about(6.6, 0.4));
    c.slope(land, steep); c.slope(14, 20);
    c.calm(-60);
  },

  // Gates between old trees, one to the left and one to the right: each hangs between two giants.
  wood(c, { gates = 8, beat = 1.7, swing = 3.4, w = 5, loose = 1, room = 4.6, slope = 10.5, bend = 1, clumps = 0.5 }) {
    const { r } = c, run = c.strings++;
    let s = r.sign();
    c.shape({ room, bend, treeIn: 1 }, 40, 10);
    for (let i = 0; i < gates; i++, s = -s) {
      const u = s * swing * (i ? r.range(0.75, 1.15) : 0.5);
      c.lead(u); c.gate(run, c.d, u, w);
      // The outer one hugs its pole. The inner one leaves room for those who come late from the other side.
      c.giant(c.d + r.range(0, 2.5), u + s * (w / 2 + 0.45 + loose * r.range(0, 0.7)));
      if (i % 3 !== 2) c.giant(c.d + r.range(-1, 1), u - s * (w / 2 + 1 + loose * r.range(0.3, 1.2)));
      // The hill goes down in steps: a short pitch, then a bench to turn on.
      const next = c.d + c.secs(beat) * r.range(0.95, 1.05);
      c.slope((next - c.d) * 0.4, slope + 5); c.slope(next - c.d, slope - 2.5);
      if (r() < clumps) c.plan.pillows.push({ d: next - c.secs(beat) * 0.5, u: r.range(-2, 2), r: r.range(2.6, 3.8), h: r.range(0.38, 0.6) });
    }
    c.lead(0);
  },

  // A lip the wind has built in a small clearing.
  hop(c, { h = 0.9, len = 11, w = 6.5, slope = 10, steep = 19, run = 1 }) {
    const from = c.d;
    c.lead(0); c.slope(c.secs(run), slope);
    c.lip({ h, len, w, clear: 8.5 });
    c.slope(6, slope); c.slope(c.secs(1.3), steep); c.slope(c.secs(1), slope);
    c.lead(0); c.calm(from);
  },

  // A creek bed under the snow, trees along both its banks.
  creek(c, { gates = 7, beat = 1.5, swing = 3.4, deep = 3.2, width = 8.5, slope = 11 }) {
    c.zone('The creek', { arch: 22 });
    c.shape({ room: 8, pipe: width, bend: 1 }, 40);
    c.slope(c.secs(1.2), slope);
    c.pipe({ gates, beat, swing, deep, slope });
  },

  // Where a storm has been: one fallen trunk after another, and the line goes over them.
  deadfall(c, { n = 4, beat = 2.4, swing = 2, slope = 11 }) {
    const { r } = c; let s = r.sign();
    c.zone('Deadfall', { arch: 22 });
    c.shape({ room: 5.4, bend: 0.4 }, 40);
    c.lead(0); c.slope(c.secs(1.3), slope);
    for (let i = 0; i < n; i++, s = -s) {
      const d = c.d, u = s * swing, len = r.range(10, 14);
      c.lead(u, d - 4); c.lead(u, d + len);
      c.then(({ cx, rails }) => rails.push({ d, u, len, kind: 'log', yaw: (at(cx, d + len) - at(cx, d)) / len, clear: 5.2 }));
      c.slope(c.secs(beat), slope);
    }
    c.lead(0);
  },

  // --- for beginners: wide, groomed, and nothing on it that hurts ---

  // The gate stands at the edge of a meadow among the trees.
  meadow(c, { top = 500, W = 30 }) {
    c.top = top;
    c.zone('Bunny slope', { from: -40 });
    c.shape({ W, wallH: 9, wallW: 55, rough: 0.08, groom: 1, treeOut: 0.8 }, 20);
    c.slope(126, 5); c.slope(26, 13);
  },

  // Gates to one side and to the other: you have to turn for every one. With `soft` there is one on the way back in between, so that
  // whoever has made the first is nearly through the second.
  slalom(c, { gates = 7, soft = false, beat = 2, swing = 4.6, w = 7, slope = 8, W = 30, bend = 0, trees = 0.8, run = 1.6 }) {
    const string = c.strings++, s = c.r.sign(), swings = soft ? [1, 0.2, -1, -0.2] : [1, -1];
    c.shape({ W, bend, treeOut: trees }, 50, 10);
    c.slope(c.secs(run), slope);
    for (let i = 0; i < gates; i++) { c.gate(string, c.d, s * swing * swings[i % swings.length], w); c.slope(c.secs(beat), slope); }
    c.shape({ bend: 0 }, 50);
  },

  // Low wind lips right across the run, far enough apart to get ready for each.
  bumps(c, { n = 3, beat = 2.5, h = 0.9, len = 11, w = 15, slope = 8, steep = 14, run = 2.1 }) {
    const from = c.d;
    c.slope(c.secs(run), slope);
    for (let i = 0; i < n; i++) { const next = c.d + c.secs(beat); c.lip({ h, len, w }); c.slope(5, slope); c.slope(c.secs(beat * 0.45), steep); c.slope(next - c.d, slope); }
    c.calm(from);
  },

  // Kickers given by the seconds they keep somebody in the air who does nothing. The one on the easy line is as wide as a barn door, and
  // beside it stands a bigger one for those who want more. Each has a gate to line up on.
  // With `poles: false`, a short `run` and a short `land` they become a line in which every landing is the run-in to the next.
  ramps(c, { n = 2, air = 1.2, grow = 0, more = 0.35, len = 9, slope = 7.5, steep = 19, run = 2, land = 1.6, W = 42, trees = 0.45, poles = true }) {
    const { marks } = c.plan, easy = c.strings, hard = easy + 1;
    if (poles) c.strings += 2;
    c.shape({ W, wallH: 10, rough: 0.06, groom: 1, treeOut: trees }, 60, 10);
    if (c.within('Terrain park')) c.mark('park');
    for (let i = 0, s = c.r.sign(); i < n; i++, s = -s, air += grow) {
      const from = c.d, d = c.slope(c.secs(run), slope), v = c.v, kick = (t, l) => ({ d, len: l, lip: lipFor(t, v, l, slope, steep) });
      c.plan.kickers.push({ ...kick(air, len), u: -s * 2, w: 11, tone: 0 }, { ...kick(air + more, len + 2), u: s * 9.5, w: 8, tone: 1 });
      if (poles) { c.gate(easy, d - len - c.secs(0.9), -s * 2, 8); c.gate(hard, d - len - c.secs(0.9), s * 9.5, 6.5); }
      c.lamp(d + v * air * 0.4); // it reaches the lip and the landing
      c.slope(8, slope); c.slope(v * air * land + 6, steep); c.slope(12, 13);
      c.calm(from);
    }
    if (marks.park !== undefined) marks.parkEnd = c.d;
  },

  // Rows of rails side by side, so close that every line down the hill meets one.
  yard(c, { rows = 3, lanes = 5, apart = 5.2, len = 16, slope = 9, run = 1.7 }) {
    const { r } = c, from = c.d, i0 = r.int(0, 3);
    for (let k = 0; k < rows; k++) {
      c.slope(c.secs(run), slope);
      for (let i = 0; i < lanes; i++) {
        const kind = k === 0 ? 'box' : JIBS[(i0 + i + k) % 4];
        c.plan.rails.push({ d: c.d + (i % 2 ? 4 : 0), u: (i - (lanes - 1) / 2) * apart, len, kind });
      }
      if (k === rows >> 1) c.lamp(c.d + len * 0.4);
      c.slope(len, slope);
    }
    c.slope(12, slope);
    c.calm(from);
    c.plan.marks.parkEnd = c.d;
  },

  // --- a park at night ---

  // The gate stands on top of a start hill, with the lights already on: straight down it and up the first kicker.
  hill(c, { top = 900, run = 17, steep = 31, W = 30 }) {
    c.top = top; c.plan.treeline = top + 250; c.lit = 1;
    c.zone('Terrain park', { from: -40 });
    c.shape({ W, wallH: 10, wallW: 60, rough: 0.06, groom: 1, treeOut: 1 }, 20);
    c.slope(120, 6); c.slope(5, 3);
    c.mark('park', 0);
    c.slope(run, steep);
    c.calm(-60);
  },

  // A half-pipe cut into the park, its walls groomed: up one, jump, come down on it, and up the other.
  halfpipe(c, { gates = 7, beat = 1.5, swing = 4.6, deep = 5, width = 10.5, slope = 11, snake = 0.3 }) {
    c.zone('The pipe', { arch: 30 });
    c.shape({ pipe: width }, 40);
    const from = c.slope(c.secs(1), slope);
    c.pipe({ gates, beat, swing, deep, slope, w: 5.5, snake });
    c.lamp(lerp(from, c.d, 0.25)); c.lamp(lerp(from, c.d, 0.72));
    c.plan.marks.parkEnd = c.d;
  },

  // The biggest kicker of the night, alone in the middle and so wide that nobody can miss it.
  big(c, { air = 2.8, len = 16, w = 19, slope = 9, steep = 29, run = 1.7 }) {
    const from = c.d;
    c.lead(0);
    c.slope(c.secs(run * 0.6), 22); c.slope(c.secs(run * 0.4), slope);
    c.mark('mega');
    const { d, v } = c;
    c.plan.kickers.push({ d, u: 0, w, len, lip: lipFor(air, v, len, slope, steep), tone: 2, mega: true });
    c.sign('jump', d - 50, c.r.sign() * 15, { what: 'jump' });
    c.lamp(d - 2); c.lamp(d + v * air * 0.8);
    c.slope(8, slope); c.slope(v * air * 1.25 + 6, steep); c.slope(16, 19);
    c.calm(from);
    c.plan.marks.parkEnd = c.d;
  },

  // One last thing to jump off in front of the crowd, and the finish.
  home(c, { chalets = 20, beyond = 1.2, reach = 420, lift = null, last = 1.1 }) {
    const { plan } = c;
    c.zone('Home run', { arch: 34 });
    c.mark('gladeEnd');
    c.shape({ rough: 0.08, groom: 1, bend: 0.4, W: 58, wallH: 5, wallW: 70 }, 170); c.shape({ treeIn: 0 }, 30); c.shape({ stand: 0 }, 1);
    if (last) {
      c.slope(28, 14);
      c.lip({ len: 15, h: last, w: 14 }); c.calm(c.d - 60, c.d + 70);
      c.slope(8, 14); c.slope(c.secs(2.1), 21);
    }
    c.slope(c.secs(last ? 1.5 : 1), 11); c.slope(c.secs(last ? 1.1 : 0.7), 7);
    c.shape({ bend: 0 }, 40);
    c.mark('finish');
    c.shape({ treeOut: 0.55 }, 40);
    c.slope(60, 5);
    c.shape({ groom: 0, treeOut: 0.15, rough: 0.4, W: 90, wallH: 0, wallW: 90 }, 300);
    if (beyond > 5) c.slope(40, 2);
    c.slope(Math.min(Math.max(c.top - c.fallen - VALLEY, 0) / tan(beyond), END - c.d), beyond);
    c.slope(END - c.d, 0.3);
    c.lift(lift); c.then(() => { plan.village = village(plan, chalets, reach); });
  },
};

export const planCourse = (seed, level) => atOnce(planning(seed, level));
export function* planning(seed, level) { // in slices: see slices.js
  const c = new Builder(seed), { plan, r } = c;
  for (const item of level?.course || FULL) {
    const { part, zone, teach, ...options } = typeof item === 'string' ? { part: item } : item, from = c.d;
    if (zone) c.zone(zone, { arch: 34, from: from - (teach ? 62 : 0) }); // room for the sign of the lesson
    PARTS[part](c, options);
    if (teach) c.lesson(teach, from);
    yield;
  }
  for (let i = MARKS.length - 1; i >= 0; i--) plan.marks[MARKS[i]] ??= plan.marks[MARKS[i + 1]]; // no such part: both its ends in one place
  if (level) { plan.level = level.id; plan.help = level.help ?? 1; } // see instinct() in physics.js

  // --- The profile: slopes ease into each other over a few metres -----------------------------------
  const P = new Float32Array(MAP_H), slope = new Float32Array(MAP_H);
  for (let i = 0; i < MAP_H; i++) {
    let s = 0, w = 0;
    for (let k = -7; k <= 7; k++) { const q = Math.exp(-k * k / 18); s += tan(c.angles[clamp(i + k, 0, MAP_H - 1)]) * q; w += q; }
    slope[i] = s / w; if ((i & 511) === 511) yield;
  }
  P[-D0] = c.top;
  for (let i = -D0 + 1; i < MAP_H; i++) P[i] = P[i - 1] - (slope[i] + slope[i - 1]) * 0.5;
  for (let i = -D0 - 1; i >= 0; i--) P[i] = P[i + 1] + (slope[i] + slope[i + 1]) * 0.5;

  const ground = {};
  for (const k in c.frames) { ground[k] = everyMetre((d) => valueAt(c.frames[k], d)); yield; }
  const still = everyMetre((d) => {
    let s = 0;
    for (const [a, b] of plan.calm) s = Math.max(s, smooth(a - 50, a, d) * (1 - smooth(b, b + 50, d)));
    for (const l of plan.lips) if (l.flow) s = Math.max(s, 0.75 * smooth(l.d - 36, l.d - 16, d) * (1 - smooth(l.d + 34, l.d + 60, d)));
    return s;
  });
  yield;

  // --- The centreline, and the easy line down it -----------------------------------------------------
  const wave = [0, 0, 0, 0].map(() => r.range(0, 6.28)), cx = new Float32Array(MAP_H), flow = new Float32Array(MAP_H);
  for (let i = -D0, x = 0; i < MAP_H; i++) {
    const d = i + D0, k = (1 - still[i]) * ground.bend[i];
    x += (Math.sin(d / 118 + wave[0]) * 0.26 + Math.sin(d / 61 + wave[1]) * 0.15) * k - x * 0.0011 * k;
    cx[i] = x;
    flow[i] = ground.weave[i] * (1 - still[i]) * (Math.sin(d / 37 + wave[2]) * 0.72 + Math.sin(d / 23.5 + wave[3]) * 0.28);
  }
  for (let pass = 0; pass < 3; pass++) { // so that its bends can be ridden
    const src = flow.slice();
    for (let i = 0; i < MAP_H; i++) { let s = 0; for (let k = -9; k <= 9; k++) s += src[clamp(i + k, 0, MAP_H - 1)]; flow[i] = s / 19; }
    yield;
  }
  const easy = pendulum(c.easy), bottom = pendulum(c.bottom);
  for (let i = 0; i < MAP_H; i++) flow[i] += easy[i];
  for (const l of plan.lips) if (l.flow) l.u = at(flow, l.d);
  yield;

  Object.assign(plan, { P, slope, cx, flow, still, bottom, ...ground });
  for (const k of plan.cliffs) if (k.hold) k.h = ledge(plan, k, k.d);
  for (const fn of c.later) { fn(plan); yield; }
  plan.gates.sort((a, b) => a.d - b.d);
  if (plan.wood) yield* woodland(plan);
  return plan;
}

// From one [d, u] to the next with the ease of a pendulum, which is how a board swings from edge to edge.
function pendulum(keys) {
  keys = keys.slice().sort((a, b) => a[0] - b[0]);
  let k = 0;
  return everyMetre((d) => {
    while (k < keys.length - 1 && d >= keys[k + 1][0]) k++;
    const [d0, a] = keys[k], [d1, b] = keys[k + 1] || keys[k];
    return d1 > d0 ? lerp(a, b, 0.5 - 0.5 * Math.cos(Math.PI * sat((d - d0) / (d1 - d0)))) : a;
  });
}

// How far a ledge that holds its angle has come to stand above the mountain falling away beneath it, d metres down.
function ledge({ P, slope }, { hold }, d) {
  const s = tan(hold);
  let q = -10;
  while (at(slope, q) < s) q++;
  return Math.max(0, at(P, q) - s * (d - q) - at(P, d));
}

// The crevasse under the big kicker: edge(x) gives where its uphill and downhill lips run and how deep it is there.
function crevasse({ seed, cx }, mega) {
  const N = new Noise(seed * 31 + 6), gap = { d0: mega + 4, d1: mega + 25, u0: -36, u1: 36, x: at(cx, mega + 14), depth: 26 };
  gap.edge = (wx) => {
    const u = wx - gap.x, t = 1 - smooth(19, 36, Math.abs(u)), half = ((gap.d1 - gap.d0) / 2) * t, mid = (gap.d0 + gap.d1) / 2;
    const a = N.n2(u / 11, 3.3) * 1.7 + N.n2(u / 4.1, 8.1) * 0.4, b = N.n2(u / 12, 13.7) * 1.9 + N.n2(u / 4.5, 18.1) * 0.4;
    return [mid - half + a * t, mid + half + b * t, gap.depth * Math.min(1, t * 1.7)];
  };
  return gap;
}

// A chairlift runs dead straight from the base to where the easy riding starts, on whichever side needs the smaller detour.
function chairlift({ cx, W, cloud, marks: { finish } }, la) {
  const lb = finish + (cloud?.below ? -30 : 34); // in a cloud it ends above the line: the next mountain does not have it
  const lift = [-1, 1].map((side) => {
    const a = at(cx, la) + side * (at(W, la) + 9), b = at(cx, lb) + side * 50;
    let push = 0;
    for (let q = la; q <= lb; q += 4) push = Math.max(push, at(W, q) + 8 - side * (lerp(a, b, (q - la) / (lb - la)) - at(cx, q)));
    return { side, push, d0: la, d1: lb, x0: a + side * push, x1: b + side * push, clear: 8 };
  }).sort((a, b) => a.push - b.push)[0];
  const n = Math.max(3, Math.round((lb - la) / 110));
  lift.at = (q) => lerp(lift.x0, lift.x1, (q - la) / (lb - la));
  lift.towers = Array.from({ length: n + 1 }, (_, i) => lerp(la + 26, lb - 26, i / n));
  return lift;
}

// The village at the foot: a lodge facing the finish and chalets scattered down the valley.
// Each is { x, d, w (across the ridge), l (along it), floors, yaw, kind, r (keep-clear radius) }.
function village({ seed, cx, lift, marks: { finish } }, chalets, reach) {
  const r = rng(seed * 379 + 5), x = at(cx, finish), list = [{ x: x - lift.side * 66, d: finish + 52, w: 15, l: 30, floors: 3, yaw: lift.side * 0.5, kind: 'lodge', r: 22 }];
  for (let i = 0; i < 400 && list.length <= chalets; i++) {
    const vd = finish + r.range(28, reach), vx = x + r.sign() * r.range(54, 175), w = r.range(8, 11.5), l = w * r.range(1.1, 1.5), rad = 12 + l * 0.35;
    if (Math.abs(vx - lift.at(Math.min(vd, lift.d1))) < 26 && vd < lift.d1 + 34) continue;
    if (list.some((v) => Math.hypot(v.x - vx, v.d - vd) < v.r + rad)) continue;
    list.push({ x: vx, d: vd, w, l, floors: r.int(1, 2), yaw: r.range(-0.7, 0.7) + (r() < 0.4 ? Math.PI / 2 : 0), kind: 'chalet', r: rad });
  }
  return list;
}

// --- Heightfield ---------------------------------------------------------------------
const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

export class Heightfield {
  constructor(H, w, h, x0, z0, cell) { Object.assign(this, { H, w, h, x0, z0, cell }); } // z decreases with row
  inside(x, z, m = 2) {
    const i = (x - this.x0) / this.cell, k = (this.z0 - z) / this.cell;
    return i >= m && k >= m && i < this.w - 1 - m && k < this.h - 1 - m;
  }
  at(x, z) {
    const { H, w, h, cell } = this;
    const i = clamp((x - this.x0) / cell, 1, w - 3), k = clamp((this.z0 - z) / cell, 1, h - 3);
    const a = i | 0, b = k | 0, fx = i - a, fy = k - b;
    let o = (b - 1) * w + a - 1;
    const r0 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx); o += w;
    const r1 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx); o += w;
    const r2 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx); o += w;
    const r3 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx);
    return cr(r0, r1, r2, r3, fy);
  }
}

// The gully across: hardly rising in the middle, steeper and steeper, then rounded off at the rim. 0 at the bottom, 1 on the shoulder.
function bank(q) {
  if (q < 0.8) return Math.pow(q, 2.2);
  return q < 1.26 ? 1 - (1.26 - q) * (1.26 - q) * 1.83 : 1;
}

// The mountain beside the run as the plan has it: its own cross-section, carried on outward. The region is drawn by the graphics card, at
// a resolution that goes with the graphics setting. This comes out the same to the last digit wherever it is worked out.
export const shoulder = ({ P, cx, W, wallH, wallW }, x, d) => at(P, d) + at(wallH, d) * smooth(0, 1, (Math.abs(x - at(cx, d)) - at(W, d)) / at(wallW, d));

const RIM = 70; // columns along each edge of the map, more than those in which it goes over into the region
// Fill the 1 m course map from the plan, blending into the regional mountain at its edges.
// Everything here is worked out with shoulder() in place of the region, which is laid in at the very end. field.bare(x, z) is the ground
// from before that: ask it where something stands, or it stands elsewhere on another graphics setting.
export const sculpt = (plan, region, tick) => withBreaks(sculpting(plan, region), tick);
export function* sculpting(plan, region) {
  const { P, cx, W, wallH, wallW, rough, still, groom, rocky, trough, pipe, bottom } = plan;
  const N = new Noise(plan.seed * 31 + 5);
  const H = new Float32Array(MAP_W * MAP_H);
  const shape = (row) => {
    const d = row + D0, z = -d, p = P[row], c = cx[row], w = W[row], wh = wallH[row], ww = wallW[row], deep = trough[row], rock = rocky[row];
    const calm = 1 - still[row] * 0.86, ro = rough[row], gr = groom[row], { cloud, marks: { finish } } = plan;
    const lumps = 0.3 * (1 - Math.max(cloud?.above ? smooth(90, 50, d) : 0, cloud?.below ? smooth(finish - 60, finish - 20, d) : 0)) + ro; // none in a cloud, where one mountain has to be like the next
    for (let col = 0; col < MAP_W; col++) {
      const x = col + X0, u = x - c, au = Math.abs(u);
      const ax = Math.abs(x);
      const k = smooth(196, 250, ax);
      let y = 0;
      if (k < 1) {
        const side = smooth(0, 1, (au - w) / ww);
        y = p + wh * side + Math.min(au, w + 30) * au * 0.0011 * (1 - gr * 0.55);
        if (deep > 0) y += deep * bank(Math.abs(u - bottom[row]) / pipe[row]);
        const inRun = 1 - smooth(w - 14, w + 24, au);
        const a = ro * lerp(1, calm, inRun);
        y += N.n2(x / 47, z / 47) * 3.4 * a + N.n2(x / 19 + 40, z / 23) * 1.05 * a;
        y += N.n2(x / 7.3, z / 8.1 + 11) * 0.2 * a;
        if (side > 0) {
          y += N.n2(x / 31 + 9, z / 31) * 5 * side * lumps + N.n2(x / 11, z / 11 + 70) * 1.5 * side * lumps;
          if (rock > 0) {
            const q = Math.min(side * (1.25 - side) * 3.4, 1) * rock;
            y += (N.ridged(x / 38, z / 30, 4) - 0.45) * 17 * q + (N.ridged(x / 9, z / 9 + 5, 3) - 0.4) * 3.0 * q;
            // Tilted beds of rock weather into steps: a short cliff, then a ledge that holds snow.
            // Uneven ones: beds vary in thickness and pinch out, or from a distance the wall looks combed.
            const t = y + x * 0.22 + z * 0.10, bed = t / 8.5 + N.n2(t / 33, x / 85 + 7) * 1.7 + N.n2(x / 41, z / 41 + 3) * 1.1, f = bed - Math.floor(bed);
            const kept = smooth(-0.22, 0.30, N.n2(x / 27 + 5, z / 21) + 0.6 * N.n2(x / 70, z / 70 + 2));
            y += (smooth(0.12, 0.62, f) - f) * 8.5 * 0.80 * kept * Math.min(1, q * 1.2);
          }
        }
      }
      if (k > 0) { const g = shoulder(plan, x, d); y = k < 1 ? lerp(y, g, k) : g; }
      H[row * MAP_W + col] = y;
    }
  };
  for (let row = 0; row < MAP_H; row++) { shape(row); if ((row & 3) === 3) yield row / MAP_H; }

  const edit = function* (d0, d1, u0, u1, fn) {
    for (let q = Math.floor(d0); q <= Math.ceil(d1); q++) {
      const row = q - D0; if (row < 0 || row >= MAP_H) continue;
      const c = cx[row];
      for (let col = Math.max(0, Math.floor(c + u0 - X0)); col <= Math.min(MAP_W - 1, Math.ceil(c + u1 - X0)); col++) {
        const o = row * MAP_W + col;
        H[o] += fn(q, col + X0 - c);
      }
      if ((q & 3) === 3) yield 0.97;
    }
  };
  // Cliffs: the snow holds up while the hill drops away under it, then breaks off along a ragged edge. Straight ahead the edge is
  // where the plan says it is.
  for (const k of plan.cliffs) {
    const { hold } = k, len = hold ? 0 : k.h * 9.5, reach = hold ? 12 : 8; // the higher, the longer it takes to rise: never a ramp
    yield* edit(k.d - len - reach - 30 * !!hold, k.d + reach, k.u - k.w - 14, k.u + k.w + 14, (d, u) => {
      const v = Math.abs(u - k.u), lat = 1 - smooth(k.w - 5, k.w + 7, v + N.n2(d / 9, u / 9) * 5);
      if (lat <= 0) return 0;
      const ragged = smooth(2, 10, v), edge = k.d + ragged * (N.n2(u / 8, k.d) * 5 + N.n2(u / 2.7, k.d + 9) * 1.4) + (hold ? 3.5 * smooth(5, 13, v) : 0);
      const s = hold ? 0 : (d - edge + len) / len, here = hold ? ledge(plan, k, d) : k.h * (s > 0 ? s * s : 0);
      return here * (1 - smooth(edge - 0.2, edge + 1.6, d)) * lat;
    });
  }
  // Wind lips: a long smooth ramp with an abrupt lee side.
  for (const l of plan.lips) {
    yield* edit(l.d - l.len - 2, l.d + 3, l.u - l.w - 5, l.u + l.w + 5, (d, u) => {
      const v = Math.abs(u - l.u), edge = l.d - v * v * 0.018, s = (d - edge + l.len) / l.len;
      return s <= 0 ? 0 : l.h * (s < 1 ? s * s : Math.max(0, 1 - (d - edge) / 1.3)) * (1 - smooth(l.w * 0.55, l.w, v));
    });
  }
  for (const b of plan.rollers) {
    yield* edit(b.d - b.len / 2, b.d + b.len / 2, b.u - b.w - 9, b.u + b.w + 9, (d, u) => {
      const s = (d - b.d) / b.len;
      return Math.abs(s) > 0.5 ? 0 : b.h * (0.5 + 0.5 * Math.cos(s * TAU)) * (1 - smooth(b.w - 6, b.w + 8, Math.abs(u - b.u)));
    });
  }
  for (const b of plan.pillows) {
    yield* edit(b.d - b.r * 1.6, b.d + b.r * 1.6, b.u - b.r * 1.4, b.u + b.r * 1.4, (d, u) => {
      const s = (d - b.d) / b.r, t = (u - b.u) / b.r;
      return b.h * (1 - smooth(0.15, 1.05, Math.hypot(s > 0 ? s * 1.25 : s * 0.75, t)));
    });
  }
  // The crevasse. Its ice walls are a mesh (props.js) that follows gap.edge, so the snow here drops away just outside
  // those lips and the mesh covers the seam.
  const { gap } = plan;
  if (gap) for (let row = Math.floor(gap.d0 - 8 - D0); row <= gap.d1 + 8 - D0; row++) {
    for (let col = Math.max(0, Math.floor(gap.x + gap.u0 - 4 - X0)); col <= Math.min(MAP_W - 1, gap.x + gap.u1 + 4 - X0); col++) {
      const [a, b, depth] = gap.edge(col + X0), d = row + D0;
      if (depth > 0) H[row * MAP_W + col] -= depth * (1 - smooth(1.0, 2.3, Math.max(a - d, d - b)));
    }
  }

  if (plan.superpipe) yield* plan.superpipe.dig(H, MAP_W, X0, D0);
  const field = new Heightfield(H, MAP_W, MAP_H, X0, -D0, 1), rims = [];
  for (const col of [0, MAP_W - RIM]) {
    const S = new Float32Array(RIM * MAP_H), blend = (row) => {
      for (let i = 0; i < RIM; i++) {
        const o = row * MAP_W + col + i, x = col + i + X0, k = smooth(196, 250, Math.abs(x));
        S[row * RIM + i] = H[o];
        if (k > 0) H[o] += (region.at(x, -row - D0) - shoulder(plan, x, row + D0)) * k;
      }
    };
    for (let row = 0; row < MAP_H; row++) { blend(row); if ((row & 15) === 15) yield 0.98; }
    rims.push(new Heightfield(S, RIM, MAP_H, X0 + col, -D0, 1));
  }
  field.bare = (x, z) => !field.inside(x, z) ? shoulder(plan, x, -z) : Math.abs(x) < 192 ? field.at(x, z) : rims[x < 0 ? 0 : 1].at(x, z);
  return field;
}
