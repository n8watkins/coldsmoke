// The safety nets: they hold whoever comes into them, at any speed and any way up, take the speed out of them, turn them along and let them go again.
// And the rope of the lift, which is drawn the same way as theirs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld, besideNet } from '../js/world.js';
import { Physics, RIDE } from '../js/physics.js';
import { Bus } from '../js/bus.js';
import { LEVELS, levelOf } from '../js/levels.js';
import { DECK, wallS } from '../js/superpipe.js';
import { rng, smooth } from '../js/math.js';

// Enough of WebGL2 to say yes to everything. It keeps what is sent to be drawn, in one go or piece by piece.
const sent = [], any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), apply: () => any, construct: () => any });
const fakeGL = new Proxy({}, { get: (t, k) => (k === 'getParameter' ? () => 16 : k === 'getExtension' ? () => null : k === 'bufferData' ? (to, data) => { if (data instanceof Float32Array) sent.push(data); } : k === 'bufferSubData' ? (to, from, data) => { if (!from && data instanceof Float32Array) sent.push(data); } : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) });
globalThis.HTMLCanvasElement = class { static [Symbol.hasInstance]() { return true; } }; globalThis.Path2D = class {}; globalThis.document = { createElement: () => ({ getContext: () => any }) };
const { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => fakeGL, addEventListener() {} });
const { Props } = await import('../js/props.js');

// region.js needs a GPU. This stands in for it: a valley with the run down the middle, its walls so many times as high as planned.
async function makeWorld(id, high = 1) {
  const level = levelOf(id), p = planCourse(level.seed, level), region = { at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + high * p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}
const made = new Map(), on = async (id) => { if (!made.has(id)) made.set(id, await makeWorld(id)); return made.get(id); };
// Everything drawn as a line: twelve numbers for each point, see ROPE_VS in props.js. The last one is 6 for the mesh of a net and 0 for a plain rope.
function drawn(w, quality) {
  const props = new Props({ quality }); props.bake({}); sent.length = 0; props.setWorld(w);
  const list = sent.find((a) => a.length % 12 === 0 && a.every(Number.isFinite) && a.some((v, i) => i % 12 === 11 && v === 6)); assert(list, `${quality}: no net is drawn`);
  return { props, points: Array.from({ length: list.length / 12 }, (_, i) => list.subarray(i * 12, i * 12 + 12)) };
}
const ALL = [['top-to-bottom', 'finish'], ['finals-day', 'jump'], ['fifty-feet', 'deck']]; // where to find each kind

// --- Throwing people ------------------------------------------------------------------------------------------
const H = 1 / 60, at = {};
// Somebody on the snow at x, z, or `up` metres over it, going vx, vz.
function put(w, mode, x, z, vx, vz, up = 0) {
  const P = new Physics(w, new Bus()), y = w.heightAt(x, z), { v, c, N } = P; P.falls = 0; P.bus.on('crash', () => { P.falls++; });
  P.reset(); P.start(); P.setMode(mode === 'finish' ? 'finish' : 'ground'); P.p.splice(0, 3, x, y, z); P.pushing = 0; P.stuckD = -z; P.was = P.p.slice(); P.yaw = Math.atan2(vx, -vz);
  P.snowNormal(x, z, 0, 0.85, N); P.up = N.slice();
  const go = (vy = 0) => { v[0] = vx; v[2] = vz; v[1] = vy - (N[0] * vx + N[2] * vz) / N[1]; }; go();
  if (mode === 'finish') { P.lineD = -z; P.stopD = -z + 45; }
  if (mode === 'air') P.takeoff(); if (mode === 'crash') P.crash('ground', 5); P.falls = 0;
  if (mode === 'air' || mode === 'crash') { c[0] = x; c[1] = y + RIDE.com + up; c[2] = z; go(1); }
  return P;
}
// A place on a net: the point, the way along it down the hill, and the way across it, away from side `s`.
function spot(net, r, s) {
  const i = Math.floor(r() * (net.pts.length - 1)), t = r(), [a, b] = [net.pts[i], net.pts[i + 1]], x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
  besideNet(net, x, z, at); const down = at.nx > 0 ? -1 : 1; return { x, z, along: [-at.nz * down, at.nx * down], across: [-at.nx * s, -at.nz * s] };
}
// Ride on for so many seconds. How far in they were, how slow it made them, whether they got through under the upper rope, and what they were doing when it let go of them.
function follow(w, P, net, s, seconds, hands = () => ({ steer: 0, pitch: 0 })) {
  const out = { deep: 0, inside: 0, slow: Infinity, through: false, over: false, left: null };
  for (let t = 0; t < seconds; t += H) {
    const down = P.state.mode === 'crash'; P.step(hands(t), H); if (down && P.state.mode !== 'crash') break; // back on their feet, and on the line
    const flying = P.state.mode === 'air' || P.state.mode === 'crash', q = flying ? P.c : P.p; besideNet(net, q[0], q[2], at); if (at.past) break;
    const off = at.off * s, foot = q[1] - (flying ? RIDE.com : 0) - w.terrainAt(at.x, at.z);
    if (off < 0.2 && foot > net.high - 0.35) out.over = true;
    if (off < -1.25) { out.through = !out.over; break; }
    if (P.net.deep > 0) { out.deep = Math.max(out.deep, P.net.deep); out.inside += H; out.slow = Math.min(out.slow, Math.hypot(P.v[0], P.v[2])); out.left = null; } else if (out.inside && !out.left) out.left = { v: P.v.slice(), into: -(P.v[0] * at.nx + P.v[2] * at.nz) * s, yaw: P.yaw, nx: at.nx * s, nz: at.nz * s };
  }
  return out;
}

// --- Where they stand -------------------------------------------------------------------------------------------
test('every finish has a net from one edge of the run round to the other, with room to ride in and nothing hard in the way of those it holds', async () => {
  for (const { id } of LEVELS) {
    const w = await on(id), { plan, posts } = w, f = plan.marks.finish, u = (x, z) => Math.abs(x - plan.at(plan.cx, -z)), nets = w.nets.filter((n) => n.kind === 'finish');
    if (plan.cloud?.below) { assert.equal(nets.length, 0, id); assert.equal(w.penAt(f), Infinity); continue; } // no finish there, the run goes on
    assert.equal(nets.length, 1, id); const { pts } = nets[0];
    for (const [x, z] of [pts[0], pts[pts.length - 1]]) assert(u(x, z) > plan.at(plan.W, -z) - 4, `${id}: a rider could pass ${(plan.at(plan.W, -z) - u(x, z)).toFixed(1)} m wide of it`);
    assert(w.penAt(f) > 9 && w.penAt(f) < 15, `${id}: ${w.penAt(f)} m either side of the middle at the line`); assert.equal(w.penAt(f - 300), Infinity);
    for (let i = 0; i < posts.length; i += 4) {
      const [x, , z, r] = posts.subarray(i, i + 4), o = -z - f; if (z > pts[0][1] || o > 92 || w.signs.some((q) => q.w && Math.hypot(q.x - x, q.z - z) < q.w / 2 + 0.6)) continue; // an arch over the run has its legs on the run
      assert(u(x, z) - r > w.penAt(-z) - 0.1, `${id}: something solid stands ${(w.penAt(-z) - u(x, z) + r).toFixed(2)} m inside the net, ${o.toFixed(0)} m past the line`);
    }
  }
});
test('a mountain that goes on below its finish has nothing standing across the way down', async () => {
  const level = levelOf('top-to-bottom'), p = planCourse(level.seed, level), region = { at: (x, z) => p.at(p.P, -z) }; p.cloud = { below: true };
  const w = await buildWorld(p, await sculpt(p, region, async () => {}), region), f = p.marks.finish; assert.equal(w.nets.filter((n) => n.kind === 'finish').length, 0); assert.equal(w.penAt(f + 60), Infinity);
});
test('they stand the same whatever the mountains around look like, for those differ from one graphics card to the next', async () => {
  const [a, b] = [await on('finals-day'), await makeWorld('finals-day', 0.8)]; assert.deepEqual(a.nets, b.nets);
  assert.equal(a.nets.filter((n) => n.kind === 'jump').length, 8);
});
test('they are drawn where they stand, whole and nowhere else, and people stand behind them', async () => {
  for (const [id] of ALL) for (const quality of ['low', 'high']) {
    const w = await on(id), { props, points } = drawn(w, quality), mesh = points.filter((q) => q[11] === 6);
    for (const q of mesh) {
      const net = w.nets.find((n) => { besideNet(n, q[0], q[2], at); return Math.abs(at.off) < 0.02; }); assert(net, `${id}, ${quality}: a net is drawn at ${q[0].toFixed(1)}, ${q[2].toFixed(1)}, where none stands`);
      const foot = q[1] - w.terrainAt(q[0], q[2]), high = q[5] - w.terrainAt(q[0], q[2]); assert(Math.abs(foot) < 0.35 && Math.abs(high - net.high) < 0.35, `${id}: drawn from ${foot.toFixed(2)} to ${high.toFixed(2)} m, ${net.high} high`);
    }
    for (const { kind, pts } of w.nets) for (const [x, z] of pts) assert(mesh.some((q) => Math.hypot(q[0] - x, q[2] - z) < 0.02), `${id}, ${quality}: a ${kind} net holds people at ${x.toFixed(1)}, ${z.toFixed(1)}, and none is to be seen there`);
    for (let i = 0; i < props.men.length; i += 8) {
      const [x, , z] = props.men.subarray(i, i + 3), o = -z - w.plan.marks.finish; if (o < -34 || o > 80 || Math.abs(w.terrainAt(x, z) - props.men[i + 1]) > 0.5) continue; // the rest sit on the lift
      assert(Math.abs(x - w.plan.at(w.plan.cx, -z)) > w.penAt(-z) + 0.5, `${id}: somebody stands on the run, ${o.toFixed(0)} m past the line`);
    }
  }
});
test('the rope of the lift is one line without a gap, up one side and down the other, on every setting', async () => {
  const w = await on('top-to-bottom'), { lift } = w.plan;
  for (const quality of ['low', 'medium', 'high']) {
    const runs = [[]]; for (const q of drawn(w, quality).points) if (q[11] === 0) { runs[runs.length - 1].push(q); if (q[3] < 0) runs.push([]); } // below zero: it ends here
    const ropes = runs.filter((q) => q.length > 9 && Math.abs(q[0][2] - q[q.length - 1][2]) > (lift.d1 - lift.d0) * 0.9); assert.equal(ropes.length, 2, `${quality}: ${ropes.length} ropes from one end to the other`);
    const [a, b] = ropes.map((q) => q[0][0] - lift.at(-q[0][2])); assert(a * b < 0 && Math.abs(a + b) < 0.1, `${quality}: ${a.toFixed(1)} and ${b.toFixed(1)} m beside the middle`);
    for (const rope of ropes) for (let i = 1; i < rope.length; i++) {
      const [p, q] = [rope[i - 1], rope[i]], far = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), bend = Math.acos(Math.min(1, p[4] * q[4] + p[5] * q[5] + p[6] * q[6])) * 57.3;
      const held = [lift.d0, lift.d1, ...lift.towers].some((d) => Math.abs(d + q[2]) < 10); // over the wheels of a tower it may bend, in between it hangs
      assert(far > 0.1 && far < 12 && bend < (held ? 15 : 3), `${quality}: a step of ${far.toFixed(1)} m and ${bend.toFixed(1)} degrees at ${(-q[2]).toFixed(0)}`); assert(q[1] - w.terrainAt(q[0], q[2]) > 3, `${quality}: ${(q[1] - w.terrainAt(q[0], q[2])).toFixed(1)} m over the snow`);
    }
  }
});

// --- What they do -------------------------------------------------------------------------------------------------
test('nobody gets through one: riding, falling, flying or pulling up, from either side, at any speed and any angle', async () => {
  const r = rng(77); let throws = 0, held = 0, over = 0;
  for (const [id, kind] of ALL) {
    const w = await on(id), nets = w.nets.filter((n) => n.kind === kind);
    for (const mode of ['ground', 'crash', 'air', ...(kind === 'finish' ? ['finish'] : [])]) for (const speed of [3, 8, 15, 25, 35, 50, 80, 120]) for (let k = 0; k < 14; k++) {
      const net = nets[Math.floor(r() * nets.length)], s = k % 2 ? 1 : -1, { x, z, along, across } = spot(net, r, s), square = r.range(0.1, 1), fw = mode === 'crash' && r() < 0.3 ? -1 : 1;
      const v = [0, 1].map((i) => (along[i] * fw * Math.sqrt(1 - square * square) + across[i] * square) * speed); if (mode !== 'crash' && v[1] > speed * 0.2) continue; // nobody rides up the hill
      if (kind === 'finish' && (mode === 'ground' || mode === 'air') && -z > w.plan.marks.finish - 3) continue; // there they are pulling up
      const back = (0.6 + speed * 0.06) / Math.max(speed, 1), P = put(w, mode, x - v[0] * back, z - v[1] * back, ...v, mode === 'air' ? r.range(0, 0.4) : 0); besideNet(net, P.p[0], P.p[2], at); if (at.past || at.off * s < 0.35) continue;
      const o = follow(w, P, net, s, 4), what = `${mode} at ${speed} m/s into a ${kind} net, ${(Math.asin(square) * 57.3).toFixed(0)} degrees to it`; throws++; if (o.inside) held++; if (o.over) over++;
      assert(!o.through, `through: ${what}`); assert(o.deep < RIDE.netGive + 0.25, `${o.deep.toFixed(2)} m in: ${what}`);
      if (mode !== 'finish') assert(o.inside < 3, `${o.inside.toFixed(1)} s in it: ${what}`);
      else if (!o.over) { follow(w, P, net, s, 5); assert(P.state.speed < 0.5 && P.net.deep < 0.05, `not at rest beside it after 9 s, but ${P.net.deep.toFixed(2)} m in at ${P.state.speed.toFixed(1)} m/s: ${what}`); } // they lean on it while they pull up
      if (mode === 'ground' || mode === 'finish') assert.equal(P.falls, 0, `knocked over: ${what}`);
    }
  }
  assert(throws > 500 && held > throws * 0.5, `${throws} thrown, ${held} held: this did not test much`); assert(over < throws * 0.4, `${over} of ${throws} went over the top`);
});
test('whoever comes square loses their speed, whoever comes along it keeps most of theirs, and nobody leaves faster than they came', async () => {
  const w = await on('top-to-bottom'), net = w.nets[0], r = rng(5), left = { 10: [0.85, 1.01], 30: [0.6, 0.88], 60: [0.15, 0.55], 85: [-1, 0.2] }; // at how many degrees to it, and what part of their speed they still have at the slowest moment
  for (const [angle, [least, most]] of Object.entries(left)) for (const speed of [12, 24]) {
    const s = 1, kept = []; for (let k = 0; k < 24; k++) { // from the inside, where the hill leads into it
      const { x, z, along, across } = spot(net, r, s), a = angle / 57.3, v = [0, 1].map((i) => (along[i] * Math.cos(a) + across[i] * Math.sin(a)) * speed), back = 1.2 / Math.sin(a) / speed;
      if (-z - w.plan.marks.finish > -8 || v[1] > 0) continue; // a wing, with the hill going on beside it
      const P = put(w, 'ground', x - v[0] * back, z - v[1] * back, ...v), o = follow(w, P, net, s, 5); if (!o.left) continue;
      const after = Math.hypot(o.left.v[0], o.left.v[2]); kept.push(o.slow / speed); assert(after < speed + 0.5 + 5 * o.inside, `came at ${speed} m/s, left at ${after.toFixed(1)} after ${o.inside.toFixed(1)} s`); // the hill does go on in there
      assert(o.left.into < 0.5, `still going into it at ${o.left.into.toFixed(1)} m/s when it let go`);
      const facing = Math.sin(o.left.yaw) * o.left.nx - Math.cos(o.left.yaw) * o.left.nz; assert(facing > -0.25, `left facing it, ${(Math.asin(-facing) * 57.3).toFixed(0)} degrees`);
    }
    const mean = kept.reduce((q, x) => q + x, 0) / kept.length; assert(kept.length > 3, `${angle} degrees: only ${kept.length} came out of it`);
    assert(mean > least && mean < most, `${angle} degrees at ${speed} m/s: kept ${(mean * 100).toFixed(0)} % of it, wanted ${least * 100} to ${most * 100}`);
  }
});
test('leaning into it does not keep anybody there, and letting go is enough to ride on to the line', async () => {
  const w = await on('top-to-bottom'), f = w.plan.marks.finish, net = w.nets[0];
  for (const side of [-1, 1]) for (const o of [-55, -30, -12]) for (const speed of [2, 14]) {
    const d = f + o, pen = w.penAt(d), x = w.plan.at(w.plan.cx, d) + side * (pen - 1.5), P = put(w, 'ground', x, -d, side * speed * 0.6, -speed * 0.8); let done = false; P.bus.on('finish', () => { done = true; });
    besideNet(net, x, -d, at); const s = Math.sign(at.off); let t = 0;
    for (; t < 4 && !done; t += H) { P.step({ steer: side, pitch: 0 }, H); besideNet(net, P.p[0], P.p[2], at); assert(at.past || at.off * s > -1.2, `${side}, ${o}: leaned right through it`); }
    for (; t < 40 && !done; t += H) P.step({ steer: 0, pitch: 1 }, H);
    assert(done, `from ${o} m, side ${side}, ${speed} m/s: still ${(f - P.state.d).toFixed(0)} m short of the line after ${t.toFixed(0)} s, ${P.state.mode}`);
  }
});
test('whoever comes straight across the run into a wing of it is led down to the line, not up the hill and then put back, whether they let go of the key or not', async () => {
  for (const id of ['old-growth', 'elbow-room', 'top-to-bottom']) {
    const w = await on(id), f = w.plan.marks.finish; let across = 0;
    for (const secs of [0.3, 99]) for (const side of [-1, 1]) for (const hard of [0.7, 1]) for (let from = 30; from <= 80; from += 5) {
      const P = new Physics(w, new Bus()), R = P.state; let fell = false, back = null, touch = Infinity, first = 0, way = 0, up = 0, t = 0; P.start(); P.respawn(f - from); P.bus.on('crash', () => { fell = true; }); P.bus.on('respawn', (e) => { back = e; });
      for (; t < 30 && R.mode !== 'finish' && !fell && !back; t += H) {
        const going = Math.atan2(P.v[0], -P.v[2]) * 57.3; P.step({ steer: t < touch + secs ? side * hard : 0, pitch: 0 }, H);
        if (touch === Infinity && P.net.deep > 0) { touch = t; way = Math.abs(going); first = R.d; } if (touch < Infinity && !back) up = Math.max(up, first - R.d);
      }
      if (touch === Infinity || fell) continue; if (way > 65) across++;
      const what = `${id}, from ${from} m before the line, ${way.toFixed(0)} degrees off the way down, ${secs > 9 ? 'the key held all the time' : 'the key let go after 0.3 s'}`;
      assert(!back, `${what}: put back ${(t - touch).toFixed(1)} s after the touch, asked: ${back?.asked}`); assert(up < 1, `${what}: ${up.toFixed(1)} m back up the hill`); assert.equal(R.mode, 'finish', `${what}: ${(f - R.d).toFixed(0)} m short of the line after ${t.toFixed(0)} s`);
    }
    assert(across >= 12, `${id}: only ${across} came across the hill`);
  }
});
test('whoever gets behind the net on the deck of a pipe is soon back in there, wherever it happens: there is a gap within reach', async () => {
  const w = await on('fifty-feet'), pipe = w.plan.superpipe, lip = (d) => pipe.widthAt(d) + wallS(pipe.highAt(d)); let ways = 0;
  for (let d = pipe.d0 + 36; d < pipe.end - 10; d += 9) for (const s of [-1, 1]) for (const turn of [-0.9, 0, 0.9]) {
    const P = put(w, 'ground', pipe.x0 + s * (lip(d) + DECK * 0.6 + 2), -d, s * Math.sin(turn) * 5, -Math.cos(turn) * 5); let t = 0, back = false; P.bus.on('respawn', () => { back = true; });
    for (; t < 20 && !back && P.state.mode !== 'finish' && Math.abs(P.p[0] - pipe.x0) > lip(-P.p[2]) - 1; t += H) P.step({ steer: -s * 0.9, pitch: 0 }, H);
    ways++; assert(!back && t < 8, `behind it at ${d.toFixed(0)} on the ${s < 0 ? 'left' : 'right'}: ${back ? 'put back by the game' : 'back in the pipe'} after ${t.toFixed(1)} s`);
  }
  assert(ways > 300, `${ways} ways back: this did not test much`);
});
test('it is pushed out where somebody is in it and only then, for those who draw it', async () => {
  const w = await makeWorld('top-to-bottom'), f = w.plan.marks.finish, d = f - 30, x = w.plan.at(w.plan.cx, d) + w.penAt(d) - 2; assert.equal(w.dents.length, 3); assert(w.dents.every((q) => !q.held));
  const P = put(w, 'ground', x, -d, 8, -14); let most = 0;
  for (let t = 0; t < 4; t += H) {
    P.step({ steer: 0, pitch: 0 }, H); const q = w.dents.find((e) => e.held); assert.equal(!!q, P.net.deep > 0); if (!q) continue;
    most = Math.max(most, q.deep); besideNet(w.nets[0], q.x, q.z, at); assert(Math.abs(at.off) < 0.02); assert(Math.abs(Math.hypot(q.nx, q.nz) - 1) < 1e-3); assert(q.nx > 0, 'pushed towards us');
  }
  assert(most > 0.3, `only ${most.toFixed(2)} m`); assert(w.dents.every((q) => !q.held));
});
