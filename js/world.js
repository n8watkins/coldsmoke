// Everything on the mountain that can be ridden or hit: kicker decks, rails, trees and rocks,
// plus the height, normal and "what is near me" queries the ride is built on. No browser APIs in here.
//
//   heightAt(x, z)          snow plus kicker decks        terrainAt(x, z)   snow only
//   normalAt(x, z, out?)    unit normal of heightAt       deckAt(x, z)      index of the kicker deck underfoot, or -1
//   treesNear(x, z, r, cb)  cb(i, distance squared), i indexes trees.data in steps of 8. Same for rocksNear.
//   posts                   x, y at the snow, z, radius: lift towers, buildings, the groomer, floodlights, the legs of arches and masts, as solid as trunks
//   gates, signs            what stands along the run to read and to ride through, see ARCHITECTURE.md
//   groomer                 { x, y, z, yaw } or null
//   nets                    safety nets, which give and hold: see standNets(). penAt(d): half the width between those of the finish, Infinity where there are none
//   dents                   who is in one of them right now, where and how deep: physics.js fills this in, props.js draws the net that way
//   movers                  who else is out here, see ARCHITECTURE.md: { kind, x, y, z, r, tall, vx, vz, throws, hit? }, kept up to date by whoever moves them
import { planted } from './thicket.js';
import { withBreaks } from './slices.js';
import { rng, clamp, lerp, sat, smooth, DEG, TAU } from './math.js';
import { Noise } from './noise.js';
import { D0, MAP_H } from './course.js';
import { DECK, wallS } from './superpipe.js';

export const TREE = { TALL: 0, LADEN: 1, FIR: 2, SAPLING: 3, SNAG: 4 };
export const trunkRadius = (height) => 0.12 + 0.018 * height;

const SPAN_X = 900;         // forest reaches this far either side
const CLEAR = 16;           // metres kept free of trees and rocks either side of anything you jump or grind
const MAP_EDGE = 253;       // the 1 m map ends here, the regional mountain carries on
const TREES_MIN = 31500, TREES_MAX = 41500;

// coarse is the region at the one resolution every graphics setting has, for the forest beyond the map to be planted by.
export const buildWorld = (plan, field, region, tick = async () => {}, coarse = region) => withBreaks(building(plan, field, region, coarse), tick);
export function* building(plan, field, region, coarse = region) { // in slices: see slices.js
  const at = plan.at;
  const lineX = (d) => at(plan.cx, d) + at(plan.flow, d); // the flow line, in world x

  const lips = plan.gap && crevasseLips(plan);
  const { superpipe } = plan;
  const terrainAt = (x, z) => {
    if (!field.inside(x, z)) return region.at(x, z);
    if (superpipe) { const y = superpipe.heightAt(x, z); if (y !== undefined) return y; }
    const y = field.at(x, z);
    return lips && lips.near(x, z) ? lips.mend(x, z, y) : y;
  };

  // --- Kickers ----------------------------------------------------------------------------------
  const kickers = []; for (const k of plan.kickers) { kickers.push(makeKicker(k, plan, terrainAt)); yield 0.02; }
  const deckRow = new Uint8Array(MAP_H); // rows any deck touches, so most height queries skip the test
  for (const k of kickers) {
    for (let d = Math.floor(-k.z - k.len - 3); d <= -k.z + 3; d++) if (d - D0 >= 0 && d - D0 < MAP_H) deckRow[d - D0] = 1;
  }
  const overDeck = (x, z) => { const row = Math.floor(-z - D0); return row >= 0 && row < MAP_H && deckRow[row] === 1; };

  function heightAt(x, z) {
    let y = terrainAt(x, z);
    if (overDeck(x, z)) {
      for (let i = 0; i < kickers.length; i++) {
        const h = deckHeight(kickers[i], x, z);
        if (h > y) y = h;
      }
    }
    return y;
  }
  function deckAt(x, z) {
    if (!overDeck(x, z)) return -1;
    const y = terrainAt(x, z);
    for (let i = 0; i < kickers.length; i++) if (deckHeight(kickers[i], x, z) > y) return i;
    return -1;
  }
  function normalAt(x, z, out = [0, 1, 0]) {
    const i = deckAt(x, z);
    let gx, gz;
    if (i >= 0) { const k = kickers[i], s = deckSlope(k, x, z); gx = s * k.fx; gz = s * k.fz; }
    else {
      const e = 0.5;
      gx = (terrainAt(x + e, z) - terrainAt(x - e, z)) / (2 * e);
      gz = (terrainAt(x, z + e) - terrainAt(x, z - e)) / (2 * e);
    }
    const l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
    out[0] = -gx * l; out[1] = l; out[2] = -gz * l;
    return out;
  }

  // --- Rails and logs ---------------------------------------------------------------------------
  const rails = []; for (const [i, r] of plan.rails.entries()) { rails.push(makeRail(r, plan, terrainAt, rng(plan.seed * 131 + i * 17 + 7))); yield 0.05; }
  const gates = standGates(plan, terrainAt, lineX); yield 0.07;
  const signs = standSigns(plan, terrainAt); yield 0.09;
  const groomer = parkGroomer(plan, terrainAt, [[kickers, 24], [gates, 12], [signs.filter((s) => s.kind !== 'flag'), 26]]);
  yield 0.1;

  // --- Keep-clear map ---------------------------------------------------------------------------
  // For every metre of the run, how far either side of a centre must stay open.
  const zones = [];
  const keepClear = (d0, d1, x, half = CLEAR, fade = 14) => zones.push({ d0, d1, x, half, fade });
  for (const l of plan.lips) {
    if (l.clear) keepClear(l.d - l.len - 14, l.d + 42, lineX, l.clear, 7);
    else if (l.flow) keepClear(l.d - l.len - 16, l.d + 50, lineX, CLEAR, 7); // among the trees, so no more room than it takes
    else keepClear(l.d - l.len - 34, l.d + 66, () => at(plan.cx, l.d) + l.u, CLEAR + l.w * 0.6);
  }
  for (const c of plan.cliffs) keepClear(c.d - 26, c.d + 62, (d) => at(plan.cx, d) + c.u * 0.5, c.clear ?? CLEAR + 1);
  for (const k of kickers) keepClear(-k.z - k.len - 60, -k.z + (k.mega ? 230 : 130), () => k.x, CLEAR + k.w / 2);
  rails.forEach((r, i) => {
    const n = r.pts.length / 3 - 1, xa = r.pts[0], za = r.pts[2], xb = r.pts[n * 3], zb = r.pts[n * 3 + 2], { clear } = plan.rails[i];
    const m = (xb - xa) / (za - zb);
    keepClear(-za - 8, -zb + (clear ? 30 : 54), (d) => xa + m * (d + za), clear ?? CLEAR, 6); // and where you come down if you pop off the end
  });
  for (const g of gates) keepClear(g.d - 10, g.d + 10, () => g.x, g.w / 2 + 1, 5);
  for (const s of signs) if (s.kind !== 'flag') keepClear(-s.z - 5, -s.z + 5, () => s.x, 4 + (s.w || 0) / 2, 4);
  const lamps = plan.lamps || [];
  for (const l of lamps) keepClear(l.d - 3, l.d + 3, (d) => at(plan.cx, d) + l.u, 3.5, 2);
  if (groomer) keepClear(-groomer.z - 7, -groomer.z + 7, () => groomer.x, 5.5, 4);
  for (const o of plan.open) keepClear(o.d0, o.d1, (d) => at(plan.cx, d) + o.u, o.half);
  zones.sort((a, b) => a.d0 - b.d0);
  // The lift line and the village are cleared whatever the slope is doing.
  const { lift, village } = plan;
  const reserved = (x, d) => (d > lift.d0 - 14 && d < lift.d1 + 20 && Math.abs(x - lift.at(d)) < lift.clear)
    || village.some((v) => Math.hypot(x - v.x, d - v.d) < v.r);
  const blocked = (x, d, closer = 0) => {
    if (reserved(x, d)) return true;
    for (const q of zones) {
      if (d < q.d0 - q.fade || d > q.d1 + q.fade) continue;
      const taper = Math.min(sat((d - q.d0 + q.fade) / q.fade), sat((q.d1 + q.fade - d) / q.fade));
      if (Math.abs(x - q.x(d)) < (q.half - closer) * taper) return true;
    }
    return false;
  };

  // What stands where has to be the same on every graphics setting, so it is decided on ground that is: see field.bare in course.js.
  const bare = (x, z) => (Math.abs(x) >= 192 && field.bare ? field.bare(x, z) : terrainAt(x, z)), steepOf = (h) => (x, z, e) => Math.hypot(h(x + e, z) - h(x - e, z), h(x, z + e) - h(x, z - e)) / (2 * e);
  const steepness = steepOf(bare);

  const trees = yield* planting({ plan, terrainAt, bare, far: coarse, steepOf, steepness, blocked, reserved, lineX });
  const rocks = yield* scatterRocks({ plan, terrainAt, steepness, blocked, lineX });
  const posts = new Float32Array([
    ...lift.towers.flatMap((d) => [lift.at(d), terrainAt(lift.at(d), -d), -d, 0.55]),
    ...village.flatMap((v) => [v.x, terrainAt(v.x, -v.d), -v.d, 0.55 * Math.max(v.w, v.l)]),
    ...signs.flatMap((s) => (s.w ? legs(s, terrainAt) : s.kind === 'fork' ? [s.x, s.y, s.z, 0.35] : [])),
    ...lamps.flatMap((l) => { const x = at(plan.cx, l.d) + l.u; return [x, terrainAt(x, -l.d), -l.d, 0.2]; }), // padded: they shove, they do not kill
    ...(groomer ? [-2.3, 0, 2.3].flatMap((k) => [groomer.x + Math.sin(groomer.yaw) * k, groomer.y, groomer.z + Math.cos(groomer.yaw) * k, 2.1]) : []),
  ]);
  yield 0.96;
  const pen = plan.cloud?.below ? null : finishPen(plan); // no finish where the run goes on below, into a cloud and down the next mountain: nothing may stand in its way
  const treesNear = yield* near(trees), rocksNear = yield* near(rocks);

  return {
    plan, field, region,
    heightAt, terrainAt, normalAt, deckAt, lineX,
    kickers, rails, gates, signs, groomer, trees, rocks, posts, movers: [],
    nets: standNets(plan, pen), penAt: (d) => (pen ? penAt(pen, d - plan.marks.finish) : Infinity), dents: [freshDent(), freshDent(), freshDent()],
    treesNear, rocksNear,
  };
}

// --- Gates and signs -----------------------------------------------------------------------------
// A gate stands square to the line that leads through it.
function standGates(plan, terrainAt, lineX) {
  const count = [];
  const gates = plan.gates.map((g) => {
    const x = plan.at(plan.cx, g.d) + g.u, z = -g.d, slant = (lineX(g.d + 3) - lineX(g.d - 3)) / 6, l = Math.hypot(1, slant), i = count[g.run] ?? 0;
    count[g.run] = i + 1;
    return { x, y: terrainAt(x, z), z, d: g.d, w: g.w, nx: 1 / l, nz: slant / l, run: g.run, i, of: 0 };
  });
  for (const g of gates) g.of = count[g.run];
  return gates;
}
// Signs face the people coming down.
function standSigns({ signs, at, cx }, terrainAt) {
  return signs.map(({ d, u, ...what }) => {
    const x = at(cx, d) + u, z = -d, yaw = Math.atan2((at(cx, d - 6) - at(cx, d + 6)) / 12, 1);
    return { ...what, x, y: terrainAt(x, z), z, yaw };
  });
}
function legs({ x, z, yaw, w }, terrainAt) {
  return [-1, 1].flatMap((side) => {
    const lx = x + side * Math.cos(yaw) * w / 2, lz = z - side * Math.sin(yaw) * w / 2;
    return [lx, terrainAt(lx, lz), lz, 0.35];
  });
}
// --- Nets ----------------------------------------------------------------------------------------
// This is the one place that says where a safety net stands. props.js draws what is in this list and physics.js lets nobody through it.
//   { kind, pts, high, hex, box }: 'finish' | 'jump' | 'deck'; its poles [x, z] from one end to the other; metres; colour; [x0, x1, z0, z1] round it all
const POLES = 3.475, FLARE = 0.47, EDGE = 3; // metres between two of them; how far the wings of the finish open for every metre up the hill, and how close to the edge of the run
const ORANGE = 0xf0501f, BLUE = 0x1f66ad;
// Half the width of the finish, so many metres past the line. The nets lead everybody through the arch, so its legs stand behind them, and close further down.
const PEN = [[-46, 21], [-30, 17.6], [-15, 14.2], [-3, 11.6], [3, 11.6], [14, 15.8], [28, 18], [44, 19.6], [60, 20.6], [76, 20], [88, 14], [93, 5], [94, 0]];
// Wings reach from there to the edges of the run, however wide it is on this level. Whoever has left the run above them still passes outside, and has finished all the same.
function finishPen({ at, W, marks: { finish } }) {
  let [o, u] = PEN[0]; while (u < at(W, finish + o) - EDGE && o > -200) { o -= 0.25; u += FLARE * 0.25; }
  return [[o, u], ...PEN];
}
function penAt(pen, o) {
  if (!(o >= pen[0][0] && o <= 94)) return Infinity;
  let i = 1; while (o > pen[i][0]) i++;
  const [a, b] = [pen[i - 1], pen[i]];
  return lerp(a[1], b[1], (o - a[0]) / (b[0] - a[0] || 1));
}
function standNets(plan, pen) {
  const { at, cx, W, marks: { finish }, superpipe: pipe, jumps = [] } = plan, nets = [];
  const add = (kind, pts, high, hex, more) => { const [x, z] = [0, 1].map((k) => pts.map((p) => p[k])); nets.push({ kind, pts, high, hex, box: [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)], ...more }); };
  if (pen) { // down one side, round the bottom and up the other
    const rows = []; for (let o = 93; o > pen[0][0] + 1; o -= POLES) rows.unshift(o); rows.unshift(pen[0][0]);
    const wing = (s) => rows.map((o) => [at(cx, finish + o) + s * penAt(pen, o), -finish - o]);
    add('finish', [...wing(-1), [at(cx, finish + 94), -finish - 94], ...wing(1).reverse()], 1.35, ORANGE);
  }
  // Beside the landings of a line of jumps, where people stand to watch. The first two have them on one side only.
  jumps.forEach((j, i) => { for (const s of i > 1 ? [-1, 1] : [1]) {
    const pts = [], from = j.d + j.far * 0.42 + 3; for (let d = from; d <= from + 21 + i * 5; d += 4) pts.push([at(cx, d) + s * (at(W, d) - 5), -d]);
    add('jump', pts, 1.1, ORANGE, { jump: i, side: s });
  } });
  // On the deck of a superpipe one keeps everybody off the lip. Four fields of net, two open: whoever got behind it finds a way back into the pipe before long.
  if (pipe) for (const s of [-1, 1]) for (let d = pipe.d0 + 40, k = 0, to = pipe.end - 6; d < to; d += 27.75, k++) {
    const pts = []; for (let e = d; e <= Math.min(d + 18.5, to); e += 4.625) pts.push([pipe.x0 + s * (pipe.widthAt(e) + wallS(pipe.highAt(e)) + DECK * 0.6), -e]);
    if (pts.length > 1) add('deck', pts, 1.1, k % 2 ? ORANGE : BLUE, { side: s });
  }
  return nets;
}
// Where x, z is, seen from a net. o: off, metres to the right of it going from pole to pole, to the left below zero; nx, nz, the level way that is to its
// right from there; x, z, the point of it that is nearest; past, whether that is one of its ends and it stands beside nothing any more.
export function besideNet({ pts }, x, z, o) {
  let best = Infinity, n = 0, side = 0; o.past = false;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], ax = x - a[0], az = z - a[1], t = (ax * ex + az * ez) / (ex * ex + ez * ez), k = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = ax - ex * k, dz = az - ez * k, q = dx * dx + dz * dz;
    if (q < best) { best = q; n = i; side = ex * az - ez * ax; o.x = a[0] + ex * k; o.z = a[1] + ez * k; o.past = (t < 0 && !i) || (t > 1 && i + 2 === pts.length); }
  }
  const l = Math.sqrt(best), s = side < 0 ? -1 : 1;
  if (l > 1e-3 && !o.past) { o.nx = (x - o.x) / l * s; o.nz = (z - o.z) / l * s; o.off = l * s; return o; }
  const a = pts[n], b = pts[n + 1], ex = b[0] - a[0], ez = b[1] - a[1], w = 1 / Math.hypot(ex, ez); // right on it, or in line with its last stretch
  o.nx = -ez * w; o.nz = ex * w; o.off = side * w;
  return o;
}
// Where somebody is in a net right now, for it to be drawn that way: the point of it they push at, which way and how far, 0 when nobody does. See
// physics.js, which fills them in, and props.js, which lets the net swing back.
const freshDent = () => ({ by: null, x: 0, z: 0, nx: 0, nz: 0, deep: 0, held: false });

// The groomer stands where last night's shift ended: at the edge of the park, on the side the lift does not take. `away` lists what it
// must not stand next to, with how far off that is.
function parkGroomer({ at, cx, W, groom, lift, marks }, terrainAt, away) {
  for (let d = marks.park + 16; d < marks.finish - 120; d += 4) {
    if (at(groom, d) < 0.9) continue;
    const side = at(cx, d) > lift.at(d) ? 1 : -1, x = at(cx, d) + side * (at(W, d) - 9), z = -d;
    if (away.every(([things, far]) => things.every((o) => Math.hypot(o.x - x, o.z - z) > far))) return { x, y: terrainAt(x, z), z, yaw: side * 0.55 };
  }
  return null;
}

// --- The crevasse --------------------------------------------------------------------------------
// The 1 m map falls away a couple of metres outside the lips and an ice-wall mesh covers the seam. To the ride the snow
// must be solid right up to the lip, so there we use the run's own profile, which is dead smooth this close to a jump.
function crevasseLips(plan) {
  const { gap, at } = plan, HALF = 40, STEP = 0.5, n = (2 * HALF) / STEP + 1;
  const a = new Float32Array(n), b = new Float32Array(n), depth = new Float32Array(n);
  for (let i = 0; i < n; i++) [a[i], b[i], depth[i]] = gap.edge(gap.x - HALF + i * STEP);
  return {
    near: (x, z) => -z > gap.d0 - 10 && -z < gap.d1 + 10 && Math.abs(x - gap.x) < HALF - 1,
    mend(x, z, y) {
      const d = -z, f = (x - gap.x + HALF) / STEP, i = f | 0, t = f - i;
      if (depth[i] <= 0 && depth[i + 1] <= 0) return y;
      const out = Math.max(lerp(a[i], a[i + 1], t) - d, d - lerp(b[i], b[i + 1], t)); // metres outside the crevasse
      if (out <= 0 || out > 6.5) return y;
      const au = Math.abs(x - at(plan.cx, d));
      const snow = at(plan.P, d) + Math.min(au, at(plan.W, d) + 30) * au * 0.0011 * (1 - at(plan.groom, d) * 0.55);
      return lerp(snow, y, smooth(4.6, 6.4, out));
    },
  };
}

// --- Kicker decks --------------------------------------------------------------------------------
// A circular arc from the slope of the snow at the foot to the lip angle, so the ramp never jolts.
function makeKicker(k, plan, terrainAt) {
  const at = plan.at;
  const yaw = Math.atan((at(plan.cx, k.d) - at(plan.cx, k.d - k.len)) / k.len); // 0 = straight down the hill, + = right
  const fx = Math.sin(yaw), fz = -Math.cos(yaw);
  const x = at(plan.cx, k.d) + k.u, z = -k.d;               // centre of the lip
  const x0 = x - fx * k.len, z0 = z - fz * k.len;           // centre of the foot
  const y0 = terrainAt(x0, z0);
  const s0 = Math.sin(Math.atan((terrainAt(x0 + fx * 1.5, z0 + fz * 1.5) - terrainAt(x0 - fx * 1.5, z0 - fz * 1.5)) / 3));
  const s1 = Math.sin(k.lip * DEG);
  const o = {
    x, z, yaw, w: k.w, len: k.len, y: null, lipY: 0, lipAngle: k.lip * DEG, tone: k.tone ?? 1, mega: !!k.mega, air: k.air,
    fx, fz, x0, z0, y0, s0, bend: (s1 - s0) / k.len, c0: Math.sqrt(1 - s0 * s0),
  };
  const n = Math.round(k.len / 0.5) + 1;
  o.y = new Float32Array(n);
  for (let i = 0; i < n; i++) o.y[i] = arcHeight(o, (i / (n - 1)) * k.len);
  o.lipY = o.y[n - 1];
  return o;
}
const arcHeight = (k, a) => { const s = k.s0 + a * k.bend; return k.y0 + (k.c0 - Math.sqrt(1 - s * s)) / k.bend; };
// Deck height under (x, z), or -Infinity outside the footprint.
function deckHeight(k, x, z) {
  const dx = x - k.x0, dz = z - k.z0;
  const a = dx * k.fx + dz * k.fz;
  if (a < 0 || a > k.len) return -Infinity;
  const b = dz * k.fx - dx * k.fz;
  if (b > k.w * 0.5 || b < -k.w * 0.5) return -Infinity;
  return arcHeight(k, a);
}
function deckSlope(k, x, z) {
  const s = k.s0 + ((x - k.x0) * k.fx + (z - k.z0) * k.fz) * k.bend;
  return s / Math.sqrt(1 - s * s);
}

// --- Rails ---------------------------------------------------------------------------------------
// Height of the riding surface over the snow at each end and at the joints, as [fraction of length, metres].
const RAIL_SHAPE = {
  rail: { width: 0.12, keys: [[0, 0.45], [1, 0.78]] },
  box: { width: 0.6, keys: [[0, 0.45], [1, 0.65]] },
  kink: { width: 0.14, keys: [[0, 0.45], [0.32, 0.98], [0.66, 0.5], [1, 0.9]] },
  rainbow: { width: 0.46, arc: 0.72, keys: [[0, 0.45], [1, 0.45]] },
};
function makeRail(r, plan, terrainAt, rand) {
  const m = r.yaw ?? (plan.at(plan.cx, r.d + r.len) - plan.at(plan.cx, r.d)) / r.len; // sideways metres per metre downhill
  const x0 = plan.at(plan.cx, r.d) + r.u, k = 1 / Math.hypot(1, m);
  const X = (t) => x0 + m * k * r.len * t, Z = (t) => -r.d - k * r.len * t;
  const n = Math.round(r.len / 0.5), pts = new Float32Array((n + 1) * 3);
  const g0 = terrainAt(X(0), Z(0)), g1 = terrainAt(X(1), Z(1));
  let width, height;
  if (r.kind === 'log') {
    // A fallen tree: the root end is buried so you slide straight onto it, the top hangs over the slope.
    width = rand.range(0.4, 0.54);
    const y0 = g0 - 0.12;
    let y1 = g1 + rand.range(0.75, 1.2);
    for (let t = 0.3; t < 1; t += 0.05) y1 = Math.max(y1, y0 + (terrainAt(X(t), Z(t)) + 0.08 - y0) / t);
    y1 = Math.min(y1, g1 + 1.45);
    height = (t) => lerp(y0, y1, t);
  } else {
    const shape = RAIL_SHAPE[r.kind], arc = shape.arc || 0;
    width = shape.width;
    height = (t) => {
      let i = 0;
      while (i < shape.keys.length - 2 && t > shape.keys[i + 1][0]) i++;
      const [t0, h0] = shape.keys[i], [t1, h1] = shape.keys[i + 1];
      return lerp(g0, g1, t) + lerp(h0, h1, (t - t0) / (t1 - t0)) + arc * 4 * t * (1 - t);
    };
  }
  for (let i = 0; i <= n; i++) {
    // Average over a metre or so, which rounds the kinks just enough to ride.
    const t = i / n, e = Math.min(0.045, t, 1 - t);
    pts[i * 3] = X(t); pts[i * 3 + 2] = Z(t);
    pts[i * 3 + 1] = (height(t - e) + height(t - e * 0.5) + height(t) + height(t + e * 0.5) + height(t + e)) / 5;
  }
  if (r.kind === 'log') { // drifts bury some of it: ride over them, not through
    for (let i = 0; i <= n; i++) pts[i * 3 + 1] = Math.max(pts[i * 3 + 1], terrainAt(pts[i * 3], pts[i * 3 + 2]) + 0.03);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1, was = pts[1]; i < n; i++) {
        const y = pts[i * 3 + 1];
        pts[i * 3 + 1] = (was + 2 * y + pts[i * 3 + 4]) / 4;
        was = y;
      }
    }
  }
  let len = 0;
  for (let i = 1; i <= n; i++) len += Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2], pts[i * 3 + 2] - pts[i * 3 - 1]);
  return { kind: r.kind, pts, len, width };
}

// --- Trees ---------------------------------------------------------------------------------------
// x, y, z, height, yaw, variant, tint 0..1, lean (radians off vertical, toward yaw)
function* planting({ plan, terrainAt, bare, far, steepOf, steepness, blocked, reserved, lineX }) {
  const { at, treeline } = plan; // nothing grows much above that
  const N = new Noise(plan.seed * 53 + 29);
  let r = rng(plan.seed * 101 + 3);
  const data = new Float32Array(TREES_MAX * 8);
  let n = 0;

  const plant = (x, z, y, open, slope, old = 0) => { // y: how high it is, to go by. It stands on whatever ground is drawn there
    if (n >= TREES_MAX) return;
    const high = smooth(treeline - 210, treeline + 10, y); // 1 at the treeline: stunted, wind-dead
    const stand = N.fbm(x / 70 + 5, z / 70, 2);            // whole stands share a character
    const k = r();
    let v, h;
    if (k < lerp(0.012, 0.13, high)) { v = TREE.SNAG; h = r.range(5, 9); }
    else if (k < 0.13 + open * 0.16 + high * 0.14) { v = TREE.SAPLING; h = r.range(2, 4.5); }
    else {
      const m = r() + stand * 0.9 - high * 0.35 + old * 0.35;
      if (m > 0.6) { v = TREE.TALL; h = r.range(13, 20) + (old && old * r.range(1, 6)); }
      else if (m > 0.24) { v = TREE.LADEN; h = r.range(8, 13); }
      else { v = TREE.FIR; h = r.range(9, 15); }
      h = Math.max(h * lerp(1, 0.86, high), [13, 8, 9][v]);
    }
    put(x, terrainAt(x, z), z, h, v, slope);
  };
  const put = (x, y, z, h, v, slope) => {
    const o = n++ * 8;
    data[o] = x; data[o + 1] = y - 0.12 - slope * trunkRadius(h); data[o + 2] = z;
    data[o + 3] = h; data[o + 4] = r() * TAU; data[o + 5] = v; data[o + 6] = r();
    data[o + 7] = Math.pow(r(), 2.2) * (v === TREE.SNAG ? 0.2 : 0.07);
  };

  // The great trees first: they stand where the course wants them, right beside the gates, and the rest keep out of their way.
  const giants = plan.giants.map(({ d, u, h }) => ({ x: at(plan.cx, d) + u, d, h })).filter((g) => !blocked(g.x, g.d, 0.6));
  for (const { x, d, h } of giants) put(x, terrainAt(x, -d), -d, h, TREE.TALL, Math.min(steepness(x, -d, 1.5), 1));
  // Where the trees are the game every one of them stands where it was put (thicket.js), and the wild ones begin at the edge of the run.
  const rowsOf = new Map();
  for (const [i, w] of (plan.wood?.trees || []).entries()) {
    if ((i & 31) === 31) yield 0.1;
    const t = { ...w, x: at(plan.cx, w.d) + w.u }; if (blocked(t.x, t.d, 0.6)) continue;
    const s = Math.min(steepness(t.x, -t.d, 1.5), 1);
    put(t.x, terrainAt(t.x, -t.d), -t.d, t.h, t.v, s);
    for (let i = Math.floor((t.d - 3.4) / 8); i <= Math.floor((t.d + 3.4) / 8); i++) if (t.v !== TREE.SAPLING) rowsOf.has(i) ? rowsOf.get(i).push(t) : rowsOf.set(i, [t]);
  }
  const close = (x, d) => (g) => Math.abs(g.d - d) < 3.4 && Math.hypot(g.x - x, g.d - d) < 3.4;
  const crowded = (x, d) => giants.some(close(x, d)) || !!rowsOf.get(Math.floor(d / 8))?.some(close(x, d));

  // The run and its walls, on a 5 m grid thinned by a density field.
  const CELL = 5;
  let rows = 0;
  for (let d = D0 + 8; d < 3955; d += CELL) {
    const c = at(plan.cx, d), w = at(plan.W, d), dIn = at(plan.treeIn, d), dOut = at(plan.treeOut, d), old = at(plan.old, d), lane = at(plan.room, d), byHand = plan.wood && planted(plan, d);
    if (dIn + dOut > 0.01) for (let gx = -MAP_EDGE + 1; gx < MAP_EDGE; gx += CELL) {
      const roll = r(), x = gx + r.range(-1.75, 1.75), z = -(d + r.range(-1.75, 1.75));
      const u = x - c, edge = Math.abs(u) - (w + (byHand ? 7 : N.n2(z / 23, u > 0 ? 3 : 90) * 9));
      const clump = sat(0.55 + N.fbm(x / 34, z / 34, 3) * 1.75);
      let p, open = 0;
      if (edge > 0) {
        // Tight at the edge of the run, a natural wall, then thinner where nobody will look closely.
        p = dOut * lerp(0.93, 0.36, smooth(26, 72, edge)) * lerp(0.72, 1, clump);
      } else if (dIn > 0 && !byHand) {
        const off = Math.abs(x - lineX(-z)), room = lane * (1 + N.n2(z / 17, 41) * 0.177);
        if (off < room) continue;
        open = 1 - clump;
        p = lerp(lerp(0.07, 0.26, old), 0.5, clump * clump);
        p = lerp(p, 0.95, (1 - smooth(room + 2, room + 6, off)) * 0.95) * dIn; // crowd the line so you just miss them
      } else continue;
      if (roll > p || blocked(x, -z) || crowded(x, -z)) continue;
      const s = steepness(x, z, 1.5);
      if (s > 1.15) continue;
      plant(x, z, bare(x, z), open, Math.min(s, 1), old);
    }
    if ((++rows & 1) === 0) yield 0.1 + 0.6 * d / 3955;
  }

  // The flanks, sampled from the regional mountain. Spacing adapts to how much of it is below the treeline,
  // so every seed ends up with a similar number of trees.
  const farAt = (x, z) => far.at(x, z), farSteep = steepOf(farAt);
  const flankDensity = (x, z) => {
    const y = farAt(x, z), s = farSteep(x, z, 9);
    if (s > 1.12) return 0;
    const run = lerp(at(plan.treeOut, -z), 1, smooth(MAP_EDGE, MAP_EDGE + 160, Math.abs(x)));
    return smooth(treeline + 25, treeline - 90, y) * run * (1 - smooth(0.8, 1.12, s) * 0.7) * lerp(1, 0.55, smooth(500, SPAN_X, Math.abs(x)));
  };
  let area = 0;
  const probe = 30;
  for (let z = 120; z > -4000; z -= probe) {
    for (let x = MAP_EDGE + probe / 2; x < SPAN_X; x += probe) area += (flankDensity(x, z) + flankDensity(-x, z)) * probe * probe;
    yield 0.72;
  }
  const want = clamp(37000 - n, TREES_MIN - n + 1200, TREES_MAX - n - 600);
  // Two graphics cards do not agree on the last digits of the region. So the spacing comes in steps and every place throws its own dice:
  // where they differ over one tree, all the others stay where they are.
  const cell = Math.max(9, Math.ceil(Math.sqrt(area * 0.86 / Math.max(want, 1)) * 5) / 5);
  const row = (z) => { for (let gx = MAP_EDGE + cell / 2; gx < SPAN_X; gx += cell) for (let sd = -1; sd <= 1; sd += 2) {
    r = rng(Math.imul(Math.round(gx * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663) ^ (plan.seed * 101 + sd));
    const x = sd * gx + r.range(-0.42, 0.42) * cell, zz = z + r.range(-0.42, 0.42) * cell;
    if (Math.abs(x) < MAP_EDGE) continue;
    const p = flankDensity(x, zz);
    if (p <= 0 || r() > p * sat(0.86 + N.fbm(x / 60, zz / 60, 2) * 1.1) || reserved(x, -zz)) continue;
    plant(x, zz, farAt(x, zz), 0, 0.5);
  } };
  for (let z = 120, i = 0; z > -4000; z -= cell) { row(z); if ((++i & 1) === 0) yield 0.75 + 0.15 * (120 - z) / 4120; }
  return { n, data: data.slice(0, n * 8) };
}

// --- Rocks ---------------------------------------------------------------------------------------
// x, y (centre), z, radius, yaw, variant 0..5, squash (height over width), snow 0..1
function* scatterRocks({ plan, terrainAt, steepness, blocked, lineX }) {
  const { at } = plan, r = rng(plan.seed * 211 + 9), list = [];
  const put = (x, d, rad, { squash = r.range(0.55, 0.95), sink = r.range(0.1, 0.35), yaw = r() * TAU, kind = rad > 2.6 ? r.int(4, 5) : r.int(0, 3), snow = sat(r.range(0.15, 1.05)) } = {}) => {
    list.push(x, terrainAt(x, -d) + rad * squash * sink, -d, rad, yaw, kind, squash, snow);
  };
  // The ones that make a lane stand exactly where the plan wants them, and tall enough to be seen from far off.
  for (const b of plan.boulders) put(at(plan.cx, b.d) + b.u, b.d, b.r, { ...b, squash: b.squash ?? r.range(0.85, 1.15) });

  // The rest lie where they fell, out of everybody's way.
  const drop = (x, d, rad) => {
    if (d < 20 || Math.abs(x) > 236 || Math.abs(x - lineX(d)) < rad + 7 || blocked(x, d) || steepness(x, -d, 1.5) > 1.7) return false;
    for (let i = 0; i < list.length; i += 8) if (Math.hypot(list[i] - x, list[i + 2] + d) < (list[i + 3] + rad) * 0.75) return false;
    put(x, d, rad);
    return true;
  };
  for (const s of plan.scree) for (let i = 0; i < s.n; i++) {
    if ((i & 15) === 15) yield 0.93;
    // One big one, with smaller ones broken off around it.
    const d = r.range(s.d0, s.d1), side = r.sign(), big = r.range(...s.big);
    const x = at(plan.cx, d) + side * (r.range(s.u0, s.u1) + (s.wall ? at(plan.W, d) : 0));
    if (!drop(x, d, big)) continue;
    for (let k = r.int(0, s.bits); k > 0; k--) {
      const a = r() * TAU, q = big * r.range(1.1, 2.6);
      drop(x + Math.cos(a) * q, d + Math.sin(a) * q * 1.4, big * r.range(0.2, 0.55));
    }
  }
  return { n: list.length / 8, data: new Float32Array(list) };
}

// --- Spatial hash --------------------------------------------------------------------------------
// Re-orders set.data by 8 m cell so a query walks a couple of short runs of memory, then answers without allocating.
function* near(set) {
  const S = 8, x0 = -SPAN_X - 40, z0 = 160, W = Math.ceil((SPAN_X + 40) * 2 / S), H = Math.ceil((z0 + 4060) / S);
  const { n, data } = set;
  const start = new Int32Array(W * H + 1), cell = new Int32Array(n);
  const cx = (x) => clamp(Math.floor((x - x0) / S), 0, W - 1), cz = (z) => clamp(Math.floor((z0 - z) / S), 0, H - 1);
  for (let i = 0; i < n; i++) { cell[i] = cz(data[i * 8 + 2]) * W + cx(data[i * 8]); start[cell[i] + 1]++; if ((i & 8191) === 8191) yield 0.97; }
  for (let i = 0; i < W * H; i++) start[i + 1] += start[i];
  yield 0.98;
  const fill = start.slice(0, W * H), sorted = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) { const o = fill[cell[i]]++ * 8; for (let k = 0; k < 8; k++) sorted[o + k] = data[i * 8 + k]; if ((i & 8191) === 8191) yield 0.99; }
  data.set(sorted);
  return (x, z, r, cb) => {
    const a0 = cx(x - r), a1 = cx(x + r), b0 = cz(z + r), b1 = cz(z - r), rr = r * r;
    for (let b = b0; b <= b1; b++) {
      for (let i = start[b * W + a0], e = start[b * W + a1 + 1]; i < e; i++) {
        const dx = data[i * 8] - x, dz = data[i * 8 + 2] - z, q = dx * dx + dz * dz;
        if (q < rr) cb(i, q);
      }
    }
  };
}
