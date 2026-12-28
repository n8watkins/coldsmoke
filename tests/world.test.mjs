// The mountain: everything where it should be, and nothing where it should not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld, trunkRadius, TREE } from '../js/world.js';
import { smooth, DEG } from '../js/math.js';

// region.js needs a GPU. This stands in for it: a valley with the run down the middle.
async function makeWorld(seed) {
  const p = planCourse(seed);
  const region = {
    at(x, z) {
      const d = -z, u = Math.abs(x - p.at(p.cx, d));
      return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d));
    },
  };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}
const each = ({ n, data }, f) => { for (let i = 0; i < n; i++) f(...data.subarray(i * 8, i * 8 + 8)); };
const near = (a, b, tolerance, what) => {
  assert(Math.abs(a - b) <= tolerance, `${what}: ${a.toFixed(3)}, wanted ${b.toFixed(3)} give or take ${tolerance}`);
};

const TALL = { // how tall each kind of tree may be, in metres
  [TREE.TALL]: [13, 20], [TREE.LADEN]: [8, 13], [TREE.FIR]: [8, 15], [TREE.SAPLING]: [2, 4.5], [TREE.SNAG]: [5, 9],
};

for (const seed of [1, 7, 4242]) {
  const w = await makeWorld(seed), { plan } = w, { at, marks } = plan;

  test(`mountain ${seed}: the forest`, () => {
    assert(w.trees.n >= 30000 && w.trees.n <= 42000, `${w.trees.n} trees`);
    const count = [0, 0, 0, 0, 0], T = w.terrainAt;
    let closest = 1e9, crowd = 0, steepest = 0;
    each(w.trees, (x, y, z, height, yaw, variant, tint) => {
      const [lo, hi] = TALL[variant], d = -z;
      assert(height >= lo && height <= hi, `variant ${variant} is ${height} m tall`); assert(tint >= 0 && tint <= 1);
      count[variant]++;
      if (Math.abs(x) < 240) {
        steepest = Math.max(steepest, Math.hypot(T(x + 1.5, z) - T(x - 1.5, z), T(x, z + 1.5) - T(x, z - 1.5)) / 3);
        near(y, T(x, z), 0.65, 'foot of a tree');
      }
      if (d < marks.glade || d > marks.gladeEnd || variant === TREE.SAPLING) return;
      const off = Math.abs(x - w.lineX(d));
      closest = Math.min(closest, off); if (off < 12) crowd++;
    });
    for (let v = 0; v < 5; v++) assert(count[v] > 200, `only ${count[v]} of variant ${v}`);
    assert(count[TREE.SNAG] < 0.12 * w.trees.n, 'dead ones are rare');
    assert(steepest < Math.tan(50 * DEG), 'nothing grows on a cliff');
    assert(closest > 5, `a tree ${closest.toFixed(1)} m from the line`);
    assert(crowd > 40, `only ${crowd} trees close enough to scare anyone`);
  });

  test(`mountain ${seed}: rocks`, () => {
    assert(w.rocks.n > 120 && w.rocks.n < 700, `${w.rocks.n} rocks`);
    each(w.rocks, (x, y, z, radius) => assert(Math.abs(x - w.lineX(-z)) > radius + 0.4, 'going straight down the line never meets a rock'));
  });

  test(`mountain ${seed}: room to take off, land and grind`, () => {
    // Nothing within half metres to either side of (x, d), on something that runs m metres sideways for every metre down.
    const open = (x, d, half, what, m = 0) => {
      const look = (set) => (i) => {
        const on = -set.data[i * 8 + 2] - d, dx = Math.abs(set.data[i * 8] - x - m * on);
        assert(Math.abs(on) > 2 || dx >= half, `something solid ${dx.toFixed(1)} m to the side of ${what} at ${d.toFixed(0)}`);
      };
      w.treesNear(x, -d, half + 1, look(w.trees)); w.rocksNear(x, -d, half + 1, look(w.rocks));
    };
    for (const k of w.kickers) for (let s = -k.len - 30; s < (k.mega ? 200 : 110); s += 4) open(k.x, -k.z + s, 16, 'a kicker');
    // A lip needs its whole width clear, measured to the side of whatever stands there: before it, over it and where you land.
    for (const l of plan.lips) for (let s = -l.len - 14; s < 46; s += 2) {
      const d = l.d + s, x = l.flow ? w.lineX(d) : at(plan.cx, l.d) + l.u;
      const clear = (set, thick) => (i) => {
        const o = i * 8, dx = Math.abs(set.data[o] - x), room = dx - thick(o);
        assert(Math.abs(-set.data[o + 2] - d) > thick(o) || room >= l.w, `only ${room.toFixed(1)} m of the ${l.w} m to the side of the lip at ${l.d.toFixed(0)} are clear, ${s} m on`);
      };
      w.treesNear(x, -d, l.w + 1, clear(w.trees, (o) => trunkRadius(w.trees.data[o + 3]))); w.rocksNear(x, -d, l.w + 5, clear(w.rocks, (o) => w.rocks.data[o + 3]));
    }
    for (const r of w.rails) {
      const n = r.pts.length - 3, [x0, z0, x1, z1] = [r.pts[0], r.pts[2], r.pts[n], r.pts[n + 2]], m = (x1 - x0) / (z0 - z1);
      for (let i = 0; i < r.pts.length; i += 6) open(r.pts[i], -r.pts[i + 2], 15.5, `a ${r.kind}`, m);
      for (let s = 2; s < 50; s += 4) open(x1 + m * s, -z1 + s, 15.5, `the landing after a ${r.kind}`, m);
    }
    each(w.trees, (x, y, z) => {
      const d = -z, { lift } = plan;
      assert(!(d > lift.d0 && d < lift.d1 && Math.abs(x - lift.at(d)) < lift.clear), 'a tree under the lift');
      for (const v of plan.village) assert(Math.hypot(x - v.x, d - v.d) >= v.r, 'a tree in somebody\'s kitchen');
    });
  });

  test(`mountain ${seed}: kickers`, () => {
    assert.equal(w.kickers.filter((k) => k.mega).length, 1);
    for (const k of w.kickers) {
      const P = (a, b) => [k.x0 + k.fx * a - k.fz * b, k.z0 + k.fz * a + k.fx * b]; // a metres up the ramp, b to the right
      const top = (a, b = 0) => w.heightAt(...P(a, b)), snow = (a, b = 0) => w.terrainAt(...P(a, b));
      assert.equal(k.y.length, Math.round(k.len * 2) + 1);
      near(k.y[0], snow(0), 0.05, 'the foot meets the snow');
      near(Math.atan((k.y[1] - k.y[0]) / 0.5), Math.atan((snow(0.5) - snow(-1)) / 1.5), 0.06, 'and leaves it without a kink');
      near(Math.atan((top(k.len - 0.05) - top(k.len - 0.25)) / 0.2), k.lipAngle, 0.03, 'the angle at the lip');
      near(top(k.len - 0.01), k.lipY, 0.03, 'the lip');
      near(top(k.len - 1, k.w * 0.45), top(k.len - 1, -k.w * 0.45), 1e-3, 'flat across');
      for (const beyond of [[k.len + 0.3, 0], [k.len / 2, k.w / 2 + 0.2], [-1, 0]]) {
        assert.equal(top(...beyond), snow(...beyond)); assert.equal(w.deckAt(...P(...beyond)), -1);
      }
      const n = w.normalAt(...P(k.len - 0.5, 0)); near(Math.hypot(...n), 1, 1e-6, 'a unit normal'); assert(n[1] > 0.7);
    }
  });

  test(`mountain ${seed}: rails and logs`, () => {
    assert(new Set(w.rails.map((r) => r.kind)).size >= 4, 'a choice of things to slide');
    for (const { kind, pts, width } of w.rails) {
      const n = pts.length / 3, over = (i) => pts[i * 3 + 1] - w.terrainAt(pts[i * 3], pts[i * 3 + 2]);
      assert(over(0) < 0.62, `the start of a ${kind} is ${over(0).toFixed(2)} m up: too high to ride onto`); assert(width > 0.1 && width < 0.8);
      for (let i = 0; i < n; i++) assert(over(i) > (kind === 'log' ? -0.35 : 0.2) && over(i) < 1.6, `${kind} ${over(i).toFixed(2)} m over the snow`);
      for (let i = 1; i < n - 1; i++) assert(Math.abs(pts[i * 3 - 2] - 2 * pts[i * 3 + 1] + pts[i * 3 + 4]) < 0.12, `a jolt in a ${kind}`);
    }
  });

  test(`mountain ${seed}: the crevasse has solid lips`, () => {
    const { gap } = plan;
    for (let x = gap.x - 20; x <= gap.x + 20; x += 5) {
      const [near_, far, depth] = gap.edge(x);
      if (depth <= 0) continue;
      for (const d of [near_ - 0.3, near_ - 2, far + 0.3, far + 2]) {
        assert(w.terrainAt(x, -d) > at(plan.P, d) - 0.5, `the snow has fallen away at ${d.toFixed(1)}, ${x.toFixed(0)}`);
      }
      assert(w.terrainAt(x, -(near_ + far) / 2) < at(plan.P, (near_ + far) / 2) - 4, 'and in between it is a hole');
    }
  });

  test(`mountain ${seed}: the groomer is parked out of the way, and is solid`, () => {
    const { x, z } = w.groomer, off = (o) => Math.hypot(o.x - x, o.z - z), solid = [];
    assert(at(plan.groom, -z) > 0.9, 'on snow it has groomed'); assert(Math.abs(x - w.lineX(-z)) > 20, 'well off the line');
    assert(Math.min(...w.kickers.map(off)) > 24 && Math.min(...w.gates.map(off)) > 12, 'clear of jumps and gates');
    each(w.trees, (tx, ty, tz) => assert(Math.hypot(tx - x, tz - z) > 5.5, 'not in a tree'));
    for (let i = 0; i < w.posts.length; i += 4) if (Math.hypot(w.posts[i] - x, w.posts[i + 2] - z) < 3) solid.push(w.posts[i + 3]);
    assert.deepEqual(solid.map((r) => r > 2), [true, true, true]);
  });

  test(`mountain ${seed}: near queries miss nothing and invent nothing`, () => {
    for (const [set, query] of [[w.trees, w.treesNear], [w.rocks, w.rocksNear]]) for (let k = 0; k < 60; k++) {
      const x = -230 + ((k * 97) % 460), z = -(200 + ((k * 1031) % 3500)), r = 1 + (k % 9) * 3, want = [], got = [];
      for (let i = 0; i < set.n; i++) if ((set.data[i * 8] - x) ** 2 + (set.data[i * 8 + 2] - z) ** 2 < r * r) want.push(i);
      query(x, z, r, (i, q) => { got.push(i); near(q, (set.data[i * 8] - x) ** 2 + (set.data[i * 8 + 2] - z) ** 2, 1e-6, 'distance squared'); });
      assert.deepEqual(got.sort((a, b) => a - b), want);
    }
  });
}

test('the same seed is the same mountain, and another is not', async () => {
  const [a, b, c] = [await makeWorld(5), await makeWorld(5), await makeWorld(6)];
  assert.deepEqual(a.trees.data, b.trees.data); assert.deepEqual(a.rocks.data, b.rocks.data);
  assert.notDeepEqual(a.trees.data.slice(0, 80), c.trees.data.slice(0, 80));
  assert.equal(trunkRadius(10), 0.12 + 0.18);
});

test('whoever slides a log to its end can still get to the gate behind it', () => {
  const lost = [];
  for (const seed of [61, 72, 146, 272, 327, 7]) {
    const p = planCourse(seed), x = (d, u) => p.at(p.cx, d) + u, logs = p.rails.filter((r) => r.kind === 'log'); assert(logs.length > 0, `mountain ${seed} has none`);
    for (const l of logs) {
      const end = l.d + l.len, g = p.gates.find((g) => g.d > end), room = g ? g.d - end : 99, aside = g ? Math.abs(x(g.d, g.u) - x(l.d, l.u) - l.yaw * (g.d - l.d)) - g.w / 2 : 0;
      if (room < 18 && aside > 0.17 * room) lost.push(`mountain ${seed}, log at ${l.d.toFixed(0)}: the gate is ${room.toFixed(1)} m behind its end and ${aside.toFixed(1)} m to the side`); // further on there is time for a turn
    }
  }
  assert.deepEqual(lost, []);
});
