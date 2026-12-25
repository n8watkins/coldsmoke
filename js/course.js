// The run: a slope profile, a centreline, and everything placed along it.
// Course space is (d, u): d metres downhill from the gate, u metres right of the centreline.
// World space is x right, y up, z = -d.
//
// A run is put together from parts, named in the `course` of its level (levels.js). Each part lays its own stretch of hill and
// puts on it what belongs there. It knows nothing of the others, so they can come in any order: see PARTS.
import { rng, smooth, lerp, clamp, sat, sign, DEG, TAU } from './math.js';
import { Noise } from './noise.js';

export const MAP_W = 512, MAP_H = 4096; // 1 m texels
export const D0 = -128, X0 = -256;
const END = D0 + MAP_H;
const FULL = ['cornice', 'gully', 'lip', 'boulders', 'rollers', 'fork', 'couloir', 'glades', { part: 'jump', size: 0 }, 'jibs', { part: 'jump', size: 1 }, 'jibs',
  { part: 'jump', size: 2 }, 'gap', 'home']; // the whole mountain, for a level that names no parts

// What a part can set about the ground. It holds until a later part says otherwise. W is half the width of the run, wallH and wallW
// the height and width of its walls, trough the depth of the gully, weave how many metres the easy line swings. The rest are 0 to 1:
// rock in the walls, lumps in the snow, grooming, trees on the run and beside it, and how much the run winds.
const GROUND = { W: 34, wallH: -10, wallW: 90, trough: 0, weave: 0, rocky: 0, rough: 0.7, groom: 0, treeIn: 0, treeOut: 0, bend: 0 };
const MARKS = ['chute', 'chuteEnd', 'glade', 'gladeEnd', 'park', 'parkEnd', 'mega', 'finish']; // from the top down
const JIBS = ['rail', 'box', 'kink', 'rainbow'];
const PIPE = 12.5; // metres from the bottom of the gully to where its walls are steepest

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
    this.angles = new Float32Array(MAP_H);
    this.frames = Object.fromEntries(Object.entries(GROUND).map(([k, v]) => [k, [[D0, v]]]));
    this.easy = [[D0, 0]]; this.bottom = [[D0, 0]]; // [d, u] the easy line and the bottom of the gully pass through
    this.later = []; this.strings = 0;
    this.plan = {
      seed, zones: [], marks: {}, calm: [], treeline: 1070, gap: null, lift: null, village: [], at,
      lips: [], cliffs: [], rollers: [], kickers: [], rails: [], pillows: [], // things to ride
      boulders: [], scree: [], open: [],                                      // rocks one by one, places strewn with them, lanes without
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
      if (this.d >= 0) this.v = Math.sqrt(Math.max(this.v * this.v + 2 * pull / Math.cos(a), 25));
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
  // A wind lip here: the snow swept up into a ramp h high over len metres.
  lip(o) { this.plan.lips.push({ d: this.d, u: 0, len: 14, h: 1, w: 10, ...o }); }
  cliff(o) { this.plan.cliffs.push({ d: this.d, u: 0, w: 25, h: 5, ...o }); }
}

// --- The parts -----------------------------------------------------------------------------------
// c is the run so far. What follows is what a level can ask for, and what it gets if it does not say.
const PARTS = {
  // The gate stands on a ledge that carries on while the mountain falls away beneath it, and breaks off. Two seconds in you are in the air.
  cornice(c, { top = 1500, edge = 7.5, steep = 39, land = 46 }) {
    c.top = top;
    c.zone('Summit bowl', { from: -40 });
    c.shape({ W: 42, wallH: 0, rough: 0.06 }, 118);
    c.slope(108, 14); c.slope(20, 3);
    c.cliff({ d: edge, w: 27, hold: 4 });
    c.slope(land, steep); c.slope(14, 27);
    c.calm(-60);
  },

  // A snaking natural half-pipe. It bends away from the gates, so riding from one to the next takes you up one wall and then the other.
  gully(c, { gates = 7, beat = 1.35, swing = 3.8, deep = 5.5, slope = 15.5 }) {
    c.zone('The gully');
    c.shape({ W: 40, wallH: 20, wallW: 70, rough: 0.35, bend: 0.7 }, 70, 20);
    c.shape({ trough: deep }, 44, 30);
    const from = c.d, run = c.strings++, s = c.r.sign();
    c.lead(0); c.bottom.push([c.d, 0]); c.gate(run, c.d, 0, 6);
    c.slope(c.secs(beat * 0.9), slope);
    for (let i = 0; i < gates; i++) {
      const u = (i % 2 ? -s : s) * swing * (i ? 1 : 0.8);
      c.lead(u); c.bottom.push([c.d, -u * 0.65]); c.gate(run, c.d, u, 5);
      c.slope(c.secs(beat), slope);
    }
    c.lead(0); c.bottom.push([c.d, 0]);
    c.shape({ trough: 0, bend: 0 }, 34, 6);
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

  // Rocks as big as cars and three ways through. The wide lane goes straight on. On one side a slab throws you clear of the rocks,
  // on the other a crack is so narrow that you could touch both its walls.
  boulders(c, { secs = 5.5, slope = 22 }) {
    const { r, plan } = c, s = r.sign(), CRACK = s * 16.5, SLAB = -s * 18.5;
    c.zone('Boulder field', { arch: 36 });
    c.shape({ W: 38, wallH: 26, wallW: 46, rocky: 0.8, rough: 0.5 }, 70, 50);
    const from = c.d, n = Math.max(3, Math.round(c.secs(secs) / 12)), to = from + n * 12, slab = from + 56;
    const wide = (d) => 1.8 * Math.sin((d - from) / (to - from) * TAU); // how the easy lane bends
    for (let i = 0; i <= 4; i++) c.lead(wide(lerp(from, to, i / 4)), lerp(from, to, i / 4));
    for (let i = 0; i < n; i++) { // the flags begin before the rocks do, to give time to choose
      const d = from + 14 + i * 12, near = i % 2 ? 1 : -1;
      for (const m of [-1, 1]) c.sign('flag', d - 4, wide(d - 4) + m * 5.4, { tone: 0 });
      if (i < 2) continue;
      // Down the crack they reach in from alternate sides: a steady hand gets through, a nervous one does not.
      for (const m of [-1, 1]) {
        const big = m === near ? r.range(1.4, 2.2) : r.range(1.7, 2.8);
        c.rock(d + r.range(-1.8, 1.8), CRACK + m * (big + (m === near ? r.range(1.15, 1.45) : r.range(2.4, 3.2))), big);
      }
      // Past the slab nothing divides the lanes any more: whoever flew off it has room to come back.
      if (d < slab + 4) { const big = r.range(1.4, 2.4); c.rock(d + 5 + r.range(-2, 2), wide(d) - s * (big + r.range(6.5, 7.2)), big); }
    }
    for (const m of [-1, 1]) for (const q of [14, 28]) c.sign('flag', from + q, CRACK + m * 1.9, { tone: 2 });
    plan.lips.push({ d: slab, u: SLAB, len: 11, h: 1.15, w: 5, side: true });
    for (const [u, half] of [[SLAB, 7.5], [0, 6], [CRACK, 5]]) plan.open.push({ d0: from - 30, d1: to + 20, u, half });
    plan.scree.push({ d0: from - 10, d1: to + 6, u0: 21, u1: 42, n: 34, big: [1.2, 3.6], bits: 3 });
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
    c.then(({ flow, cx, rails, pillows, gates }) => {
      const along = (q) => at(flow, q) + at(cx, q);
      // Everything on the line comes a beat apart: gates that lead to a log, a lip, and on.
      for (let q = enter, k = 0, run = first; q < to + 16;) {
        const lip = clear.find((d) => q > d - 30 && q < d + 50);
        if (lip) { q = lip + 52; run++; k = 0; continue; }
        if (k % 4 === 3 && q > from && q < to - 60 && !clear.some((d) => q > d - 50 && q < d)) {
          const len = r.range(10, 15), u = at(flow, q) + r.sign() * r.range(1.5, 3.5);
          rails.push({ d: q, u, len, kind: 'log', yaw: (along(q + 12) - along(q)) / 12 });
          q += len + v * 0.9;
        } else { gates.push({ d: q, u: at(flow, q), w: 5.4, run }); q += v * 1.45; }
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

  // One last thing to jump off in front of the crowd, and the finish.
  home(c, { chalets = 20, beyond = 1.2, lift = null }) {
    const { plan } = c;
    c.zone('Home run', { arch: 34 });
    c.shape({ rough: 0.08, groom: 1, bend: 0.4, W: 58, wallH: 5, wallW: 70 }, 170);
    c.slope(28, 14);
    c.lip({ len: 15, h: 1.1, w: 14 }); c.calm(c.d - 60, c.d + 70);
    c.slope(8, 14); c.slope(58, 21); c.slope(44, 11); c.slope(38, 7);
    c.shape({ bend: 0 }, 40);
    c.mark('finish');
    c.shape({ treeOut: 0.55 }, 40);
    c.slope(60, 5);
    c.shape({ groom: 0, treeOut: 0.15, rough: 0.4, W: 90, wallH: 0, wallW: 90 }, 300);
    if (beyond > 5) c.slope(40, 2);
    c.slope(Math.max(END - c.d, 0), beyond);
    c.then(() => { plan.lift = chairlift(plan, lift ?? plan.marks.park - 46); plan.village = village(plan, chalets); });
  },
};

export function planCourse(seed, level) {
  const c = new Builder(seed), { plan, r } = c;
  for (const item of level?.course || FULL) {
    const { part, ...options } = typeof item === 'string' ? { part: item } : item;
    PARTS[part](c, options);
  }
  for (let i = MARKS.length - 1; i >= 0; i--) plan.marks[MARKS[i]] ??= plan.marks[MARKS[i + 1]]; // no such part: both its ends in one place
  if (level) plan.level = level.id;

  // --- The profile: slopes ease into each other over a few metres -----------------------------------
  const P = new Float32Array(MAP_H), slope = new Float32Array(MAP_H);
  for (let i = 0; i < MAP_H; i++) {
    let s = 0, w = 0;
    for (let k = -7; k <= 7; k++) { const q = Math.exp(-k * k / 18); s += tan(c.angles[clamp(i + k, 0, MAP_H - 1)]) * q; w += q; }
    slope[i] = s / w;
  }
  P[-D0] = c.top;
  for (let i = -D0 + 1; i < MAP_H; i++) P[i] = P[i - 1] - (slope[i] + slope[i - 1]) * 0.5;
  for (let i = -D0 - 1; i >= 0; i--) P[i] = P[i + 1] + (slope[i] + slope[i + 1]) * 0.5;

  const ground = {};
  for (const k in c.frames) ground[k] = everyMetre((d) => valueAt(c.frames[k], d));
  const still = everyMetre((d) => {
    let s = 0;
    for (const [a, b] of plan.calm) s = Math.max(s, smooth(a - 50, a, d) * (1 - smooth(b, b + 50, d)));
    for (const l of plan.lips) if (l.flow) s = Math.max(s, 0.75 * smooth(l.d - 36, l.d - 16, d) * (1 - smooth(l.d + 34, l.d + 60, d)));
    return s;
  });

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
  }
  const easy = pendulum(c.easy), bottom = pendulum(c.bottom);
  for (let i = 0; i < MAP_H; i++) flow[i] += easy[i];
  for (const l of plan.lips) if (l.flow) l.u = at(flow, l.d);

  Object.assign(plan, { P, slope, cx, flow, still, bottom, ...ground });
  for (const k of plan.cliffs) if (k.hold) k.h = ledge(plan, k, k.d);
  for (const fn of c.later) fn(plan);
  plan.gates.sort((a, b) => a.d - b.d);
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
function chairlift({ cx, W, marks: { finish } }, la) {
  const lb = finish + 34;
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
function village({ seed, cx, lift, marks: { finish } }, chalets) {
  const r = rng(seed * 379 + 5), x = at(cx, finish), list = [{ x: x - lift.side * 66, d: finish + 52, w: 15, l: 30, floors: 3, yaw: lift.side * 0.5, kind: 'lodge', r: 22 }];
  for (let i = 0; i < 400 && list.length <= chalets; i++) {
    const vd = finish + r.range(28, 420), vx = x + r.sign() * r.range(54, 175), w = r.range(8, 11.5), l = w * r.range(1.1, 1.5), rad = 12 + l * 0.35;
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
function pipe(q) {
  if (q < 0.8) return Math.pow(q, 2.2);
  return q < 1.26 ? 1 - (1.26 - q) * (1.26 - q) * 1.83 : 1;
}

// Fill the 1 m course map from the plan, blending into the regional mountain at its edges.
export async function sculpt(plan, region, tick) {
  const { P, cx, W, wallH, wallW, rough, still, groom, rocky, trough, bottom } = plan;
  const N = new Noise(plan.seed * 31 + 5);
  const H = new Float32Array(MAP_W * MAP_H);
  for (let row = 0; row < MAP_H; row++) {
    const d = row + D0, z = -d, p = P[row], c = cx[row], w = W[row], wh = wallH[row], ww = wallW[row], deep = trough[row], rock = rocky[row];
    const calm = 1 - still[row] * 0.86, ro = rough[row], gr = groom[row];
    for (let col = 0; col < MAP_W; col++) {
      const x = col + X0, u = x - c, au = Math.abs(u);
      const ax = Math.abs(x);
      const k = smooth(196, 250, ax);
      let y = 0;
      if (k < 1) {
        const side = smooth(0, 1, (au - w) / ww);
        y = p + wh * side + Math.min(au, w + 30) * au * 0.0011 * (1 - gr * 0.55);
        if (deep > 0) y += deep * pipe(Math.abs(u - bottom[row]) / PIPE);
        const inRun = 1 - smooth(w - 14, w + 24, au);
        const a = ro * lerp(1, calm, inRun);
        y += N.n2(x / 47, z / 47) * 3.4 * a + N.n2(x / 19 + 40, z / 23) * 1.05 * a;
        y += N.n2(x / 7.3, z / 8.1 + 11) * 0.2 * a;
        if (side > 0) {
          y += N.n2(x / 31 + 9, z / 31) * 5 * side * (0.3 + ro) + N.n2(x / 11, z / 11 + 70) * 1.5 * side * (0.3 + ro);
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
      if (k > 0) { const g = region.at(x, z); y = k < 1 ? lerp(y, g, k) : g; }
      H[row * MAP_W + col] = y;
    }
    if ((row & 511) === 511) await tick(row / MAP_H);
  }

  const edit = (d0, d1, u0, u1, fn) => {
    for (let q = Math.floor(d0); q <= Math.ceil(d1); q++) {
      const row = q - D0; if (row < 0 || row >= MAP_H) continue;
      const c = cx[row];
      for (let col = Math.max(0, Math.floor(c + u0 - X0)); col <= Math.min(MAP_W - 1, Math.ceil(c + u1 - X0)); col++) {
        const o = row * MAP_W + col;
        H[o] += fn(q, col + X0 - c);
      }
    }
  };
  // Cliffs: the snow holds up while the hill drops away under it, then breaks off along a ragged edge. Straight ahead the edge is
  // where the plan says it is.
  for (const k of plan.cliffs) {
    const { hold } = k, len = hold ? 0 : k.h * 9.5, reach = hold ? 12 : 8; // the higher, the longer it takes to rise: never a ramp
    edit(k.d - len - reach - 30 * !!hold, k.d + reach, k.u - k.w - 14, k.u + k.w + 14, (d, u) => {
      const v = Math.abs(u - k.u), lat = 1 - smooth(k.w - 5, k.w + 7, v + N.n2(d / 9, u / 9) * 5);
      if (lat <= 0) return 0;
      const ragged = smooth(2, 10, v), edge = k.d + ragged * (N.n2(u / 8, k.d) * 5 + N.n2(u / 2.7, k.d + 9) * 1.4) + (hold ? 3.5 * smooth(5, 13, v) : 0);
      const s = hold ? 0 : (d - edge + len) / len, here = hold ? ledge(plan, k, d) : k.h * (s > 0 ? s * s : 0);
      return here * (1 - smooth(edge - 0.2, edge + 1.6, d)) * lat;
    });
  }
  // Wind lips: a long smooth ramp with an abrupt lee side.
  for (const l of plan.lips) {
    edit(l.d - l.len - 2, l.d + 3, l.u - l.w - 5, l.u + l.w + 5, (d, u) => {
      const v = Math.abs(u - l.u), edge = l.d - v * v * 0.018, s = (d - edge + l.len) / l.len;
      return s <= 0 ? 0 : l.h * (s < 1 ? s * s : Math.max(0, 1 - (d - edge) / 1.3)) * (1 - smooth(l.w * 0.55, l.w, v));
    });
  }
  for (const b of plan.rollers) {
    edit(b.d - b.len / 2, b.d + b.len / 2, b.u - b.w - 9, b.u + b.w + 9, (d, u) => {
      const s = (d - b.d) / b.len;
      return Math.abs(s) > 0.5 ? 0 : b.h * (0.5 + 0.5 * Math.cos(s * TAU)) * (1 - smooth(b.w - 6, b.w + 8, Math.abs(u - b.u)));
    });
  }
  for (const b of plan.pillows) {
    edit(b.d - b.r * 1.6, b.d + b.r * 1.6, b.u - b.r * 1.4, b.u + b.r * 1.4, (d, u) => {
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

  return new Heightfield(H, MAP_W, MAP_H, X0, -D0, 1);
}
