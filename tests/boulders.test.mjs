// The boulder field: rocks of every size lying thick, three ways between them that are open on every mountain, and a reason to take each of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { boulder, rockMesh } from '../js/props.js';
import { CAST } from '../js/company.js';
import { Bus } from '../js/bus.js';
import { levelOf } from '../js/levels.js';
import { lerp, smooth } from '../js/math.js';

// region.js needs a GPU. This stands in for it: a valley with the run down the middle. Every mountain is built once for all tests.
const built = new Map(), makeWorld = (seed, id = '') => built.get(seed + id) ?? built.set(seed + id, build(seed, id)).get(seed + id);
async function build(seed, id) {
  const level = id ? levelOf(id) : undefined, p = planCourse(seed ?? level.seed, level), region = { at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}
// Where it is and where its lanes run, taken from the flags, as a rider would. 0: the wide one, 1: over the slab, 2: down the crack.
function field(w) {
  const { plan } = w, slab = plan.lips.find((l) => l.side), from = slab.d - 56, cx = (d) => plan.at(plan.cx, d), flags = [0, 1, 2].map((t) => w.signs.filter((q) => q.kind === 'flag' && q.tone === t && -q.z > from && -q.z < from + 175));
  const mid = (list) => list.reduce((a, q) => a + q.x - cx(-q.z), 0) / list.length, to = Math.max(...flags[0].map((q) => -q.z)) + 6, rocks = [];
  for (let i = 0; i < w.rocks.n; i++) { const [x, , z, r] = w.rocks.data.subarray(i * 8, i * 8 + 4), d = -z; if (d > from - 5 && d < to + 5 && Math.abs(x - cx(d)) < plan.at(plan.W, d)) rocks.push({ d, r, u: x - cx(d) }); }
  return { from, to, slab: slab.d, flags, rocks, cx, SLAB: mid(flags[1]), CRACK: mid(flags[2]), wide: (d) => w.lineX(d) - cx(d) };
}
// Somebody who takes that lane and does nothing on the way. Not steering round the walls of the crack, or they would never go in.
function takes(w, lane, { from, to, cx, CRACK }, seed) {
  const pilot = new Autopilot(lane === 1 ? w : Object.assign(Object.create(w), { rocksNear() {} }), { seed, skill: 1, tricks: false });
  if (lane !== 1) for (let i = 0; i < pilot.line.length; i++) { const d = i - 128, k = lane ? smooth(from - 16, from + 50, d) * (1 - smooth(to - 8, to + 40, d)) : 0; if (d > from - 90 && d < to + 60) pilot.line[i] = lerp(w.lineX(d), cx(d) + CRACK, k); }
  return pilot;
}
const SEEDS = [1, 2, 3, 5, 8, 13, 42, 100, 2024, 31337, 987654], fields = async function* () { for (const s of SEEDS) yield [`mountain ${s}`, await makeWorld(s)]; yield ['The Needle', await makeWorld(null, 'the-needle')]; };

test('there are rocks from knee-high to as big as a hut on every mountain, and no stretch of it is empty', async () => {
  for await (const [name, w] of fields()) {
    const { from, to, rocks } = field(w), of = (a, b) => rocks.filter((q) => q.r >= a && q.r < b).length;
    assert(of(3.5, 9) >= 8, `${name}: ${of(3.5, 9)} as big as a hut`); assert(of(1, 3.5) >= 40, `${name}: ${of(1, 3.5)} between`); assert(of(0, 0.9) >= 70, `${name}: ${of(0, 0.9)} knee-high`);
    for (let d = from + 8; d < to - 24; d += 4) { const n = rocks.filter((q) => q.r > 1 && q.d >= d && q.d < d + 24).length; assert(n >= 5, `${name}: only ${n} rocks to speak of from ${(d - from).toFixed(0)} to ${(d + 24 - from).toFixed(0)} m into it`); }
    let near = 0; for (const q of rocks) if (rocks.some((o) => o !== q && Math.hypot(o.d - q.d, o.u - q.u) < (o.r + q.r) * 1.25 + 0.5)) near++; // in heaps, not sown evenly
    assert(near > rocks.length * 0.6, `${name}: only ${near} of ${rocks.length} lie by another`);
  }
});
test('its three lanes are open, flagged in time to choose, and the crack is as narrow as it looks', async () => {
  for await (const [name, w] of fields()) {
    const { from, to, slab, flags, rocks, SLAB, CRACK, wide } = field(w);
    for (const q of rocks) {
      const what = `${name}: a rock of ${q.r.toFixed(1)} m, ${(q.d - from).toFixed(0)} m into it, leaves`, a = Math.abs(q.u - wide(q.d)) - q.r, b = Math.abs(q.u - SLAB) - q.r;
      assert(a > 7, `${what} ${a.toFixed(1)} m beside the middle of the wide lane`); if (q.d > from + 12 && q.d < slab + 60) assert(b > 6, `${what} ${b.toFixed(1)} m beside the middle of the slab lane`);
    }
    const gaps = []; for (let d = from + 62; d < to - 4; d += 0.5) { // the crack, half a metre at a time: how far to the rock on either side
      let left = -9, right = 9; for (const q of rocks) { const e = Math.abs(q.d - d), u = q.u - CRACK; if (e >= q.r) continue; const h = Math.sqrt(q.r * q.r - e * e); if (u < 0) left = Math.max(left, u + h); else right = Math.min(right, u - h); }
      assert(right - left > 3.5, `${name}: ${(right - left).toFixed(1)} m between the rocks, ${(d - from).toFixed(0)} m into it`); gaps.push(right - left);
    }
    const mean = gaps.reduce((s, g) => s + g, 0) / gaps.length; assert(mean < 11, `${name}: the crack is ${mean.toFixed(1)} m wide on average`);
    for (const list of flags) { assert(list.length >= 4 && list.length % 2 === 0, `${name}: ${flags.map((l) => l.length)} flags`); assert(Math.min(...list.map((q) => -q.z)) < from + 36, `${name}: a lane is marked too late to take it`); }
  }
});
test('between two rocks there is room for somebody, or none at all: next to no gap only looks like a way through', async () => {
  let all = 0, n = 0;
  for await (const [name, w] of fields()) {
    const { from, to } = field(w), rocks = w.plan.boulders.filter((q) => q.d > from - 5 && q.d < to + 5 && Math.abs(q.u) < 28); let tight = 0; // further out the loose ones lie among them
    for (const [i, a] of rocks.entries()) for (const b of rocks.slice(i + 1)) { const room = Math.hypot(a.d - b.d, a.u - b.u) - 0.94 * (a.r + b.r); if (room > 0.02 && room < 0.55) tight++; }
    assert(tight <= 5, `${name}: ${tight} gaps too narrow for anybody`); all += tight; n++;
  }
  assert(all < n * 1.5, `${all} gaps too narrow for anybody on ${n} mountains`);
});
test('a steady rider gets down each of them on their feet, and the crack is what pays', async () => {
  const H = 1 / 60, sum = [{ near: 0, points: 0, in: 0, n: 0 }, { near: 0, points: 0, in: 0, n: 0 }, { near: 0, points: 0, in: 0, n: 0 }];
  for (const seed of [3, 5, 42, 2024]) {
    const w = await makeWorld(seed), f = field(w), { from, to, slab, cx, SLAB, CRACK } = f;
    for (const lane of [0, 1, 2]) for (const bot of [1, 2]) {
      const bus = new Bus(), P = new Physics(w, bus), pilot = takes(w, lane, f, bot), R = P.state, S = sum[lane]; let least = 99;
      bus.on('crash', (e) => { if (R.d > from - 5 && R.d < to) assert.fail(`mountain ${seed}, lane ${lane}: into a ${e.what}, ${(R.d - from).toFixed(0)} m into it`); });
      bus.on('near', (e) => { if (R.d > from && R.d < to) { S.near++; S.points += e.points; } });
      P.start(); let t = 0, flew = false; for (; t < 90 && R.d < to; t += H) {
        P.step(pilot.control(R, H), H); const u = R.pos[0] - cx(R.d); if (lane === 2 && R.d > from + 62 && R.d < to - 8) least = Math.min(least, 4 - Math.abs(u - CRACK)); if (lane === 1 && R.mode === 'air' && R.d > slab && R.d < slab + 30 && Math.abs(u - SLAB) < 6) flew = true;
      }
      assert(R.d >= to, `mountain ${seed}, lane ${lane}: got as far as ${(R.d - from).toFixed(0)} m into it`); S.n++; if (lane === 0 || (lane === 1 ? flew : least > 0)) S.in++;
    }
  }
  for (const [i, s] of sum.entries()) assert(s.in > s.n * 0.7, `lane ${i}: only ${s.in} of ${s.n} rode it`);
  assert(sum[2].near >= 2 * sum[2].n, `${sum[2].near} near misses in ${sum[2].n} runs down the crack`); assert(sum[2].points > 3 * Math.max(sum[0].points, 1), `the crack pays ${sum[2].points}, the wide lane ${sum[0].points}`);
});
test('no rock is a surprise: from the wide lane and from the slab each can be seen in time, past the drifts and whatever else the snow does', async () => {
  for (const [seed, id] of [[1], [8], [42], [2024], [31337], [null, 'the-needle'], [2, 'the-needle']]) {
    const w = await makeWorld(seed, id), f = field(w);
    for (const lane of [0, 1]) {
      const P = new Physics(w, new Bus()), pilot = takes(w, lane, f, 1), R = P.state, track = []; P.start();
      for (let k = 0; k < 60 * 120 && R.d < f.to + 40; k++) { if (k % 3 === 0) track.push({ d: R.d, x: R.pos[0], y: R.pos[1], h: R.height }); P.step(pilot.control(R, 1 / 60), 1 / 60); }
      const sees = (i, x, y, z) => { // from where the camera is by then, over the snow in between
        const a = track[i - 1], b = track[i + 1], o = track[i], l = Math.hypot(b.x - a.x, b.d - a.d) || 1, X = o.x - (b.x - a.x) / l * 5.7, Z = -o.d + (b.d - a.d) / l * 5.7, Y = o.h > 1 ? o.y + 2.2 : w.heightAt(X, Z) + 1.5, n = Math.ceil(Math.hypot(x - X, z - Z) / 1.5);
        for (let k = 1; k < n; k++) if (w.heightAt(X + (x - X) * k / n, Z + (z - Z) * k / n) > Y + (y - Y) * k / n) return false;
        return true;
      };
      for (const q of w.plan.boulders) {
        const x = f.cx(q.d) + q.u, i = track.findIndex((o) => o.d >= q.d); if (q.d < f.from || i < 90 || Math.abs(track[i].x - x) > 40) continue;
        let seen = 0; for (let k = i - 80; k <= i - 20; k += 2) if (sees(k, x, w.terrainAt(x, -q.d) + q.r, -q.d)) seen += 0.1; // from four seconds to one second before
        assert(seen > 0.65, `${id || 'mountain'} ${seed ?? ''}, lane ${lane}: a rock of ${q.r.toFixed(1)} m, ${(q.d - f.from).toFixed(0)} m into it and ${q.u.toFixed(0)} m from the middle, is seen for ${seen.toFixed(1)} s`);
      }
    }
  }
});
test('everybody rides in under its arch, whatever line they keep: no leg stands in their way, and no rock lies on its feet', async () => {
  const H = 1 / 60, archOf = (w) => w.signs.find((q) => q.kind === 'arch' && q.zone === 'Boulder field');
  for await (const [name, w] of fields()) {
    const a = archOf(w), c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    for (const k of [-1, 1]) for (const [u, v] of [[0, 0], [2.5, 0], [0.5, -2.3]]) { // the leg and what props it, see tower() in signs.js
      const o = k * (a.w / 2 + u), x = a.x + o * c + v * s, z = a.z - o * s + v * c;
      w.rocksNear(x, z, 7, (i, q) => { const gap = Math.sqrt(q) - w.rocks.data[i * 8 + 3]; assert(gap > 1, `${name}: a rock ${gap.toFixed(1)} m from the foot at ${o.toFixed(0)}`); });
    }
  }
  for (const [seed, id] of [[1], [5], [8], [null, 'the-needle']]) for (const who of CAST) { // the other riders, each by their own habits. They look out for trees, rocks and people, not for posts
    const w = await makeWorld(seed, id), a = archOf(w), P = new Physics(w, new Bus()), R = P.state, pilot = new Autopilot(w, { ...who, seed: 1 }), say = `${id || 'mountain ' + seed}, ${who.id}: `; pilot.lane = who.lane; P.start(); if (id) P.respawn(-a.z - 300);
    for (let k = 0, d = R.d; k < 60 * 90 && R.d < 20 - a.z; k++) {
      P.step(pilot.control(R, H), H); assert(!(R.mode === 'crash' && R.crash.what === 'post'), say + `into a post at ${R.d.toFixed(0)} m`);
      if (d < -a.z && R.d >= -a.z) { const u = Math.abs(R.pos[0] - a.x); assert(u < a.w / 2 - 2, say + `${u.toFixed(1)} m from the middle, the leg is at ${a.w / 2}`); } d = R.d;
    }
    assert(R.d > -a.z, say + `got as far as ${R.d.toFixed(0)} m`);
  }
});

// A rock and its snow seen from above, every two centimetres: how high either comes, as the shader puts them for a rock of one metre with that much snow on it. Snow is material 8.
const N = 140;
function above(kind, far, much) {
  const G = rockMesh(boulder(kind), far, kind * 13 + 5), rock = new Float32Array(N * N).fill(-9), snow = rock.slice(), y = (i) => G.f[i * 8 + 1] + (G.u[i * 32 + 20] === 8 ? G.b[i * 32 + 15] / 127 * 0.39 * much - 0.03 : 0);
  for (let t = 0; t < G.ni; t += 3) {
    const [a, b, c] = G.idx.subarray(t, t + 3), H = G.u[a * 32 + 20] === 8 ? snow : rock, [ax, az, bx, bz, cx, cz] = [a, b, c].flatMap((i) => [G.f[i * 8], G.f[i * 8 + 2]]).map((q) => q * 50 + N / 2), E = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (E) for (let i = Math.ceil(Math.max(0, Math.min(ax, bx, cx))); i < N && i <= Math.max(ax, bx, cx); i++) for (let j = Math.ceil(Math.max(0, Math.min(az, bz, cz))); j < N && j <= Math.max(az, bz, cz); j++) {
      const v = ((i - ax) * (cz - az) - (cx - ax) * (j - az)) / E, w = ((bx - ax) * (j - az) - (i - ax) * (bz - az)) / E; if (v >= 0 && w >= 0 && v + w <= 1) H[i * N + j] = Math.max(H[i * N + j], y(a) + (y(b) - y(a)) * v + (y(c) - y(a)) * w);
    }
  }
  return { rock, snow };
}
// A piece of it that faces the other way than it is lit is not drawn, and one looks through it at whatever is behind the rock.
test('the snow on a rock has its right side out, its lower edge too', () => {
  for (let kind = 0; kind < 6; kind++) for (const far of [0, 1]) {
    const G = rockMesh(boulder(kind), far, kind * 13 + 5), at = (i) => [G.f[i * 8], G.f[i * 8 + 1] + G.b[i * 32 + 15] / 127 * 0.33, G.f[i * 8 + 2]]; let all = 0, over = 0;
    for (let t = 0; t < G.ni; t += 3) {
      const v = [...G.idx.subarray(t, t + 3)]; if (G.u[v[0] * 32 + 20] !== 8) continue; const [a, b, c] = v.map(at), e = b.map((x, i) => x - a[i]), f = c.map((x, i) => x - a[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const size = Math.hypot(...n), lit = [0, 1, 2].reduce((sum, k) => sum + n[k] * v.reduce((q, i) => q + G.b[i * 32 + 12 + k], 0), 0); all += size; if (lit < 0) over += size;
    }
    assert(all > 0.5 && over < all * 0.05, `kind ${kind}, ${far ? 'plain' : 'close by'}: ${(over / all * 100).toFixed(1)} % of the snow is turned over`);
  }
});

test('snow lies on every flat part of a rock, however little there is, and in the cracks of one that the frost has split: nothing dark sticks out of it', () => {
  const round = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
  for (let kind = 0; kind < 6; kind++) for (const far of [0, 1]) {
    const { rock, snow } = above(kind, far, 0.3), of = `kind ${kind}, ${far ? 'plain' : 'close by'}`; let flat = 0, bare = 0, crack = 0, open = 0;
    for (let i = 8; i < N - 8; i++) for (let j = 8; j < N - 8; j++) {
      const k = i * N + j, at = ([a, b], far) => rock[Math.round(i + a * far) * N + Math.round(j + b * far)], here = rock[k];
      if (round.every((q) => Math.abs(at(q, 8) - here) < 0.09 && Math.abs(at(q, 4) - here) < 0.05)) { flat++; if (snow[k] < here) bare++; }
      // In a crack it goes down between two sides, each no more than a hand away. The snow has to come up to the lower one.
      const side = (q) => Math.max(at(q, 2), at(q, 3), at(q, 4), at(q, 5)), low = Math.max(...round.slice(0, 4).map(([a, b]) => Math.min(side([a, b]), side([-a, -b])))); if (low > 0.35 && here < low - 0.08) { crack++; if (snow[k] < low - 0.06) open++; }
    }
    assert(bare < flat * 0.01, `${of}: ${(bare / flat * 100).toFixed(0)} % of what is flat has no snow`); if (kind === 4) assert(crack > 100 && open < crack * 0.2, `${of}: ${(open / crack * 100).toFixed(0)} % of the cracks lie open`);
  }
});
