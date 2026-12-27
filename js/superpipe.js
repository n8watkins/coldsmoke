// The superpipe: walls fifty feet high, far too steep for the 1 m map. So it is an exact surface of its own, as the kickers are.
//
// Across, every wall is the same: flat snow, a quarter of a circle, and the last two metres dead straight and all but upright. How high it
// goes is only a question of where it is cut off: there the lip is, and behind it the deck, which is the hill as the plan has it. The
// flat between the walls has a round top end and may widen into a bowl. Everything follows from one number, how far you are from the flat.
//
//   s   metres from the edge of the flat, square to it and level, below zero out on the flat
//   h   metres above the floor, straight up
//
// It runs dead straight down a hill of one slope. This file is its shape, the part of a course that builds it (PIPES), and the hole in the
// snow map it stands in. How it is ridden: wallride.js. What it looks like: pipework.js.
import { DEG, clamp, lerp, smooth } from './math.js';

export const WALL = { high: 15.24, flat: 5, steep: 83 * DEG, straight: 2 }; // fifty feet; half the width of the flat; at the lip; metres of straight wall
export const DECK = 5;        // metres of deck behind the lip that belong to it, before the snow of the hill takes over
const { high, flat, steep, straight } = WALL, SIN = Math.sin(steep), COS = Math.cos(steep), TAN = SIN / COS;
export const RADIUS = (high - straight * SIN) / (1 - COS);
const TOPX = RADIUS * SIN, TOPH = RADIUS * (1 - COS), ARC = RADIUS * steep; // where the circle ends and the straight begins

// Height of the wall s metres out.
export const wallH = (s) => (s <= 0 ? 0 : s < TOPX ? RADIUS - Math.sqrt(RADIUS * RADIUS - s * s) : TOPH + (s - TOPX) * TAN);
// How far out it is h metres high, and how many metres of snow lead up there.
export const wallS = (h) => (h <= 0 ? 0 : h < TOPH ? Math.sqrt(RADIUS * RADIUS - (RADIUS - h) ** 2) : TOPX + (h - TOPH) / TAN);
export const wallArc = (h) => (h <= 0 ? 0 : h < TOPH ? RADIUS * Math.acos(1 - h / RADIUS) : ARC + (h - TOPH) / SIN);
// The same the other way round, for drawing it: a metres of snow from the flat. out: s, h, angle.
export function alongWall(a, out) {
  if (a <= 0) { out[0] = a; out[1] = out[2] = 0; return out; }
  const t = Math.min(a, ARC) / RADIUS, more = Math.max(0, a - ARC);
  out[0] = RADIUS * Math.sin(t) + more * COS; out[1] = RADIUS * (1 - Math.cos(t)) + more * SIN; out[2] = t;
  return out;
}

export const freshProbe = () => ({ s: 0, h: 0, a: 0, angle: 0, gap: 0, n: [0, 1, 0], ox: 0, od: 0, side: 1, high: 0, lip: 0, arc: 0 });

// spec: { d0: the middle of the round end, end: where the walls begin to sink, d1: where the walls have sunk into the hill, bowls: [{ d, len, w }] }. The floor starts `high`
// below the hill at d0 and falls by `fall` metres a metre.
export function makePipe(plan, { d0, end, d1, fall, bowls = [] }) {
  const { at, P } = plan, x0 = at(plan.cx, d0), y0 = at(P, d0) - high, top = d0 - flat - TOPX - 1 - DECK;
  const floorAt = (d) => y0 - (d - d0) * fall;
  const highAt = (d) => Math.max(0, at(P, d) - floorAt(d)); // how high the walls are here: right up to the hill
  // Half the width of the flat, and how fast that changes. A bowl is one swing of a cosine.
  const widthAt = (d) => { let w = flat; for (const b of bowls) { const t = (d - b.d) / b.len; if (t > 0 && t < 1) w += b.w * (0.5 - 0.5 * Math.cos(t * 2 * Math.PI)); } return w; };
  const widens = (d) => { let w = 0; for (const b of bowls) { const t = (d - b.d) / b.len; if (t > 0 && t < 1) w += b.w * Math.PI / b.len * Math.sin(t * 2 * Math.PI); } return w; };

  // How far (x, d) is from the flat, and in o which way is out: ox, od.
  function out(x, d, o) {
    const u = x - x0; o.side = u < 0 ? -1 : 1;
    if (d < d0) { const r = Math.hypot(u, d0 - d) || 1e-6; o.ox = u / r; o.od = (d - d0) / r; return r - flat; }
    const w = widens(d), c = 1 / Math.hypot(1, w);
    o.ox = o.side * c; o.od = -w * c;
    return (Math.abs(u) - widthAt(d)) * c;
  }
  const scratch = freshProbe();
  const inside = (x, d, more = 0) => d > top && d < d1 && Math.abs(x - x0) < 60 && out(x, d, scratch) < wallS(highAt(d)) + more;

  // Everything about a point: the wall next to it, how far off that is (gap, square to it, below zero under the snow) and which way it
  // faces (n). The wall is taken to carry on past its lip, which only the flight home needs.
  function probe(x, y, z, o) {
    const d = -z, s = o.s = out(x, d, o), h = o.h = y - floorAt(d);
    let gap;
    if (s <= 0) { o.angle = 0; o.a = s; gap = h; }
    else {
      const t = Math.atan2(s, RADIUS - h);
      if (t < steep) { o.angle = t; o.a = RADIUS * t; gap = RADIUS - Math.hypot(s, RADIUS - h); }
      else { o.angle = steep; o.a = ARC + (s - TOPX) * COS + (h - TOPH) * SIN; gap = (h - TOPH) * COS - (s - TOPX) * SIN; }
    }
    const sn = Math.sin(o.angle), cs = Math.cos(o.angle), { n } = o;
    n[0] = -sn * o.ox; n[1] = cs; n[2] = sn * o.od - cs * fall;
    const l = 1 / Math.hypot(n[0], n[1], n[2]);
    n[0] *= l; n[1] *= l; n[2] *= l; o.gap = gap * l;
    o.high = highAt(d); o.lip = wallS(o.high); o.arc = wallArc(o.high);
    return o;
  }

  return {
    d0, end, d1, x0, y0, fall, top, flat, bowls, floorAt, highAt, widthAt, widens, out, inside, probe,
    lipAt: (d) => floorAt(d) + highAt(d),
    slope: Math.atan(fall), last: d1 - 60, // from here on the walls are too low to bother with
    // Height of the snow, or nothing where the map knows better.
    heightAt(x, z) {
      const d = -z;
      if (d <= top || d >= d1 || Math.abs(x - x0) > 60) return undefined;
      const s = out(x, d, scratch), hi = highAt(d), lip = wallS(hi);
      return s < lip ? floorAt(d) + wallH(s) : s < lip + DECK ? floorAt(d) + hi : undefined;
    },
    // Dig the hole for it, and lay the deck dead flat before it runs out into the hill. The map keeps well below the walls: seen from
    // afar it is made of big triangles.
    *dig(H, W, X0, D0) {
      const row = (d) => { for (let x = Math.ceil(x0 - 62); x < x0 + 62; x++) {
        const i = (d - D0) * W + x - X0, deck = at(P, d), hi = highAt(d), k = smooth(0.1, 2.5, hi), over = out(x, d, scratch) - wallS(hi);
        const y = over < 0 ? floorAt(d) + wallH(over + wallS(hi)) - lerp(0.04, 3, k) : deck - k * (over < 1.2 ? 2.5 : 0.5 * (1 - smooth(2, 4, over)));
        H[i] = lerp(y, H[i], smooth(11, 22, over));
      } };
      for (let d = Math.ceil(top - 24); d <= d1; d++) { row(d); if ((d & 7) === 7) yield 0.975; }
    },
  };
}

// --- The part of a course, for PARTS in course.js. c is the builder ------------------------------------------
export const PIPES = {
  // The gate stands on the deck. The easy line keeps to the left of the pipe and swings in over its lip: from there on it is wall to wall.
  superpipe(c, { top = 760, long = 600, slope = 15.5, run = 58, bowl = 0.52, wide = 9, lamps = 7 }) {
    c.top = top; c.plan.treeline = top + 420; c.lit = 1;
    c.zone('The deck', { from: -40 });
    c.shape({ W: 36, wallH: 12, wallW: 60, rough: 0.05, groom: 1, treeOut: 1 }, 20);
    c.slope(118, 6); c.slope(8, 8); c.mark('park', 0);
    c.slope(run, 13);
    c.slope(12, slope);
    const d0 = c.d + 24, from = d0 - 20, end = d0 + long, sink = 84, bowls = [{ d: d0 + long * bowl - 55, len: 110, w: wide }];
    c.lead(0, 12); c.lead(-27, from - 6); c.lead(-27, from + 6); c.lead(0, from + 44);
    c.zone('Superpipe', { from: d0 - 34 });
    c.slope(end - c.d, slope);
    // The deck comes down to the floor, gently at both ends.
    const fall = Math.tan(slope * DEG);
    for (let i = 0; i < sink; i++) { const t = (i + 0.5) / sink; c.slope(1, Math.atan(fall + high / sink * 6 * t * (1 - t)) / DEG); }
    c.slope(10, slope);
    c.v = 19;
    c.zone('The bowl', { from: bowls[0].d - 4 }); c.zone('Superpipe', { from: bowls[0].d + bowls[0].len });
    c.calm(-60, end + sink + 10);
    c.plan.marks.parkEnd = c.d;
    c.plan.open.push({ d0: 14, d1: end + sink + 20, u: 0, half: 44 }); // nobody needs a tree on the deck
    c.plan.open.push({ d0: end + sink - 14, d1: end + sink + 100, u: 0, half: 84 }); // nor where somebody ends up who comes out of it still on an edge
    c.then((plan) => {
      const pipe = plan.superpipe = makePipe(plan, { d0, end, d1: end + sink - 2, fall, bowls });
      // From up here one sees best: where the company (company.js) sits to watch, between the lip and the net.
      plan.perches = []; for (let d = d0 + 46, s = 1; d < end - 20; d += 24, s = -s) plan.perches.push({ d, x: pipe.x0 + s * (pipe.widthAt(d) + wallS(high) + 1.7) });
      for (let i = 0; i < lamps; i++) for (const m of [-1, 1]) { // in pairs, looking across at each other's wall
        const d = lerp(from - 4, end + 14, i / (lamps - 1));
        (plan.lamps ||= []).push({ d, u: m * (pipe.widthAt(d) + wallS(high) + 13), to: { d: d + 4, u: 0 }, h: 17, power: 1.25, hue: [0.80, 0.93, 1.06] });
      }
    });
  },
};
