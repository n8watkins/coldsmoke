// Somebody on skis: does the body hold together, do the skis lie on the snow, and is it still the same ride?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SkiPose, SKI } from '../js/skipose.js';
import { Pose, SIDES, HAND, JOINT, B as BONES } from '../js/pose.js';
import { mitt } from '../js/sdf.js';
import { DEG, TAU, add, sub, mul, dot, len, norm, qrot, qconj, qmul, qaxis, qframe, smooth } from '../js/math.js';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics, blankState } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { describe as say, Tricks } from '../js/tricks.js';
import { MOVES, moveOf, tile } from '../js/moves.js';
import { GEARS, known, said, SKI_TRICKS } from '../js/gear.js';
import { LEVELS } from '../js/levels.js';
import { freshProbe } from '../js/superpipe.js';
import { JOYS } from '../js/party.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], RIGID = 1e-3;

// ---- the bench: a state held still on a hill of our choosing --------------------------------------------
const HILLS = {
  flat: () => 1500,
  steep: (x, z) => 1500 + Math.tan(36 * DEG) * z,
  across: (x, z) => 1500 + 0.45 * x + 0.3 * z,
  bumpy: (x, z) => 1500 + 0.35 * z + 0.10 * Math.sin(x * 1.7 + 0.4) + 0.12 * Math.sin(z * 1.3) + 0.05 * Math.sin(x * 3.1 - z * 2.3),
};
const grab = (id, tweak = 0, o = {}) => ({ mode: 'air', h: 3, grab: { id, name: id, t: 1, tweak }, eta: 1.2, at: 0.8, ...o });
const GROUND = {
  ride: {}, slow: { speed: 6 }, still: { speed: 0 }, switch: { isSwitch: true },
  right: { speed: 24, edge: 1, carve: 1 }, left: { speed: 24, edge: -1, carve: 1 }, soft: { edge: 0.5, carve: 0.6 },
  sright: { speed: 24, edge: 1, carve: 1, isSwitch: true }, sleft: { speed: 24, edge: -1, carve: 1, isSwitch: true },
  tuck: { speed: 30, tuck: 1 }, brake: { speed: 10, brake: 1, slip: 1, yaw: 80, edge: -0.55, carve: 0.5 }, load: { crouch: 1 }, soak: { absorb: 1 }, long: { absorb: -1 },
  ready: { mode: 'ready', speed: 0 }, stop: { mode: 'finish', speed: 1, yaw: 80, at: 0.4, brake: 1 }, pump: { mode: 'finish', speed: 0, yaw: 80, at: 2 }, cheer: { mode: 'finish', speed: 0, yaw: 80, at: 4 },
  wave: { mode: 'ready', speed: 0, yaw: 90, wave: 1 }, hurray: { mode: 'ready', speed: 0, yaw: 90, cheer: 1 }, rwave: { speed: 14, wave: 1 }, rcheer: { speed: 14, cheer: 1 }, look: { mode: 'ready', speed: 0, look: [6, 1.5, 9] },
};
const GRABS = { safety: grab('indy'), safety1: grab('indy', 1), stale: grab('melon'), method: grab('method', 1), mute: grab('mute'), mute1: grab('mute', 1), japan: grab('japan', 1), tail: grab('tail'), tail1: grab('tail', 1), nose: grab('nose'), nose1: grab('nose', 1), eagle: grab('eagle'), eagle1: grab('eagle', 1), smute: grab('mute', 0.3, { isSwitch: true }) };
const AIR = {
  pop: { mode: 'air', h: 0.5, at: 0.08, eta: 1.4 }, air: { mode: 'air', h: 3, at: 0.8, eta: 1.1 }, reach: { mode: 'air', h: 0.8, at: 1.6, eta: 0.16 }, spin: { mode: 'air', h: 3, at: 0.8, eta: 1.1, spinning: 6.5 }, spinr: { mode: 'air', h: 3, at: 0.8, eta: 1.1, spinning: -6.5 },
  flip: { mode: 'air', h: 3.4, at: 0.8, eta: 1.1, flipping: 5, flip: 150 }, cork: { mode: 'air', h: 3.4, at: 0.8, eta: 1.1, flipping: -5, flip: 200, spinning: 5 }, ...GRABS,
};
const RAIL = { fifty: { mode: 'grind', h: 0.5, speed: 14 }, box: { mode: 'grind', h: 0.5, speed: 14, kind: 'box' }, slide: { mode: 'grind', h: 0.5, speed: 14, yaw: 90, style: 'boardslide' }, tips: { mode: 'grind', h: 0.5, speed: 12, style: 'nosepress' }, tails: { mode: 'grind', h: 0.5, speed: 12, style: 'tailpress' } };
const POSES = { ...GROUND, ...AIR, ...RAIL };

const normal = (h, x, z) => norm([h(x - 0.6, z) - h(x + 0.6, z), 1.2, h(x, z - 0.6) - h(x, z + 0.6)]);
function* hold(p, h = HILLS.flat, { frames = 90, x = 0, z = 0 } = {}) {
  const R = Object.assign(blankState(), { gear: 'ski', mode: p.mode || 'ground', speed: p.speed ?? 18, immune: 0 }), pose = new SkiPose(), env = { time: 3, heightAt: h, wind: [0, 0, 0] }, dt = 1 / 60;
  for (const k of ['edge', 'carve', 'slip', 'crouch', 'absorb', 'tuck', 'brake', 'wave', 'cheer']) R[k] = p[k] || 0;
  R.isSwitch = !!p.isSwitch; R.powder = 0.3; R.grind = { kind: p.kind || 'rail', t: 1, style: p.style || '50-50', balance: 0 };
  for (let i = 0; i < frames; i++) {
    const back = (i - frames + 1) * dt, yaw = (p.yaw || 0) + (p.isSwitch ? 180 : 0), n = normal(h, x, z);
    const base = qframe(n, qrot(qaxis(Y, -yaw * DEG), [0, 0, -1])), roll = (p.edge || 0) * (p.isSwitch ? -36.7 : 36.7) * DEG;
    R.q = qmul(qmul(base, qaxis(Y, (p.spinning || 0) * back)), qmul(qaxis(Z, -((p.flip || 0) * DEG + (p.flipping || 0) * back)), qaxis(X, roll)));
    R.n = n; R.t = p.at ?? 2 + i * dt; R.time = env.time += dt; R.groundY = h(x, z); R.height = p.h || 0;
    R.pos = [x, R.groundY + R.height, z]; R.vel = mul(norm([0, n[2] / n[1], -1]), R.speed); R.toe = p.isSwitch ? -R.edge : R.edge;
    R.air = { ...R.air, t: p.at ?? 1, eta: p.eta ?? 1, grab: p.grab || null }; R.look = p.look ? add(R.pos, p.look) : null;
    pose.solve(R, dt, env); yield { R, pose, last: i === frames - 1 };
  }
}
const settle = (p, h, o) => { let last; for (last of hold(p, h, o)); return last; };

// ---- what must be true of any body ----------------------------------------------------------------------
const angle = (a, b, c) => Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(a, b)), norm(sub(c, b)))))) / DEG; // at b
const finite = (a, what) => { for (const v of a) assert.ok(Number.isFinite(v), `${what} is not a number`); };
const gapOf = (a, b, c, d) => { // between two straight sticks
  let least = 9; for (let i = 0; i <= 16; i++) for (let j = 0; j <= 16; j++) least = Math.min(least, len(sub(add(a, mul(sub(b, a), i / 16)), add(c, mul(sub(d, c), j / 16))))); return least;
};
const world = (R, pose, p) => add(R.pos, qrot(pose.root, p));

const up = (pose, p) => add(p, [0, pose.rise, 0]);
const ball = (R, pose, k) => add(R.pos, [...pose.balls.slice(k * 4, k * 4 + 3)]); // head, chest, hips
const end = (R, pose, i, a) => world(R, pose, up(pose, add(pose.skis[i].at, qrot(pose.skis[i].q, [0, 0, a])))); // a: metres ahead of the boot

function sound(R, pose, name, { doll = false, steep = false } = {}) {
  finite(pose.m, name); finite(pose.bends, name);
  for (let i = 0; i < 2; i++) {
    const leg = pose.legs[i], arm = pose.arms[i], ski = pose.skis[i], L = SIDES[i], who = `${name}, ${i ? 'right' : 'left'}`;
    const say = (ok, what, v) => assert.ok(ok, `${who}: ${what} (${[].concat(v).map((x) => x.toFixed(2))})`);
    // The foot is in the binding, and the bones between it and the hip have not stretched. In a tumble it comes up to 6.4 cm off for a frame, measured over 160 rides on 40 mountains.
    say(len(sub(leg.W, ski.p)) < (doll ? 0.07 : RIGID), 'the foot has left the binding', len(sub(leg.W, ski.p)));
    if (!doll) say(Math.abs(len(sub(leg.S, leg.E)) - L.lt) < RIGID && Math.abs(len(sub(leg.E, leg.W)) - L.ls) < RIGID, 'the leg has stretched', [len(sub(leg.S, leg.E)), len(sub(leg.E, leg.W))]);
    const knee = 180 - angle(leg.S, leg.E, leg.W), elbow = 180 - angle(arm.S, arm.E, arm.W); say(knee < (doll ? 150 : 146), 'knee folded', knee); say(elbow < 158, 'elbow folded', elbow);
    if (doll) continue;
    // A knee bends forward and hardly sideways, seen from the ski under it.
    const mid = add(leg.S, mul(sub(leg.W, leg.S), L.lt / (L.lt + L.ls))), out = qrot(qconj(ski.q), sub(leg.E, mid));
    if (knee > 25) { say(out[2] > 0.04, 'the knee bends backward', out); say(Math.abs(Math.atan2(out[0], out[2])) < 40 * DEG, 'the knee bends sideways', out); }
    // Ski boots are stiff.
    const shin = qrot(qconj(ski.q), norm(sub(leg.E, leg.W))), fore = Math.atan2(shin[2], shin[1]) / DEG, side = Math.asin(shin[0]) / DEG;
    say(fore > -26 && fore < (steep ? 85 : 72) && Math.abs(side) < (steep ? 52 : 32), 'the ankle is broken', [fore, side]);
    // Neither poles nor arms go through the head, the chest or the hips; and poles stay out of the snow but for the tip.
    const pole = pose.poles[i], E = world(R, pose, up(pose, arm.E)), W = world(R, pose, up(pose, arm.W));
    for (const [k, r] of [[0, 0.17], [1, 0.17], [2, 0.19]]) { const c = ball(R, pose, k); say(gapOf(pole.top, pole.tip, c, c) > r, 'a pole in the body', [k, gapOf(pole.top, pole.tip, c, c)]); say(gapOf(E, W, c, c) > r, 'an arm in the body', [k, gapOf(E, W, c, c)]); }
  }
  if (!doll) assert.ok(gapOf(end(R, pose, 0, -SKI.half), end(R, pose, 0, SKI.half), end(R, pose, 1, -SKI.half), end(R, pose, 1, SKI.half)) > 0.075, `${name}: one ski through the other`);
}
const deep = (R, pose, h) => Math.max(...pose.poles.map((p) => h(p.tip[0], p.tip[2]) - p.tip[1]));

test('the body holds together in every pose, on every hill', () => {
  for (const [where, h] of Object.entries(HILLS)) for (const [name, p] of Object.entries(POSES)) {
    for (const { R, pose, last } of hold(p, h)) { finite(pose.m, name); if (last) { sound(R, pose, `${name} on ${where}`, { steep: where !== 'flat' }); assert.ok(deep(R, pose, h) < 0.08, `${name} on ${where}: a pole ${deep(R, pose, h).toFixed(2)} m into the snow`); } }
  }
});

test('it holds together when the first anybody sees of a skier is the middle of something', () => {
  for (const [name, p] of Object.entries(POSES)) { const { R, pose } = settle(p, HILLS.steep, { frames: 1 }); finite(pose.m, name); finite(pose.bends, name); assert.ok(R.gear === 'ski'); }
});

test('skis and board can be changed in the middle of anything, a fall too', () => {
  const world = { heightAt: (x, z) => 0.3 * z }, bodies = { ski: new SkiPose(), board: new Pose() }, at = (z) => [0, world.heightAt(0, z), z];
  const R = Object.assign(blankState(), { q: qframe(Y, [0, 0, -1]), n: norm([0, 1, 0.3]), vel: [0, -3, -10], speed: 10 });
  for (const [z, mode] of [[0, 'crash'], [-900, 'ground'], [-901, 'crash'], [-1800, 'air'], [-1801, 'crash']]) for (const gear of ['board', 'ski', 'board', 'ski']) {
    Object.assign(R, { mode, gear, pos: at(z), t: 0.5 }); const body = bodies[gear]; body.reset();
    for (let i = 0; i < 12; i++) { body.solve(R, i ? 1 / 60 : 0, world); finite(body.m, `${gear}, ${mode}`); assert.ok(len(sub(body.points.chest, R.pos)) < 2, `${gear}, ${mode} at ${z}: the body is ${len(sub(body.points.chest, R.pos)).toFixed(1)} m away`); }
  }
});

test('both skis lie on the snow, tip to tail, on flat, steep and bumpy ground', () => {
  for (const [where, h] of Object.entries(HILLS)) for (const [name, p] of Object.entries(GROUND)) for (const [x, z] of [[0, 0], [1.3, -2.1], [-0.7, 4.4]]) {
    const { R, pose } = settle(p, h, { x, z }), most = where === 'bumpy' ? 0.10 : 0.075;
    for (let i = 0; i < 2; i++) for (const a of [0, 0.5, -0.5]) {
      const P = end(R, pose, i, a), off = P[1] - h(P[0], P[2]); // the middle of the base: on edge it stands as high as the ski is wide
      assert.ok(off > -0.015 && off < most, `${name} on ${where}: ${i ? 'right' : 'left'} ski, ${a} m from the boot, is ${off.toFixed(3)} m off the snow`);
    }
  }
});

test('skis turn together, and the poles are planted between short turns', () => {
  const { pose } = settle(GROUND.right); const [a, b] = pose.skis.map((s) => qrot(s.q, Y)); assert.ok(dot(a, b) > 0.985, 'both on the same edge');
  assert.ok(dot(...pose.skis.map((s) => qrot(s.q, Z))) > 0.995, 'and side by side'); assert.ok(a[0] < -0.25, 'leaning to the right');
  // Eight turns, one every 1.1 s: a touch for each after the first, on the inside of the new turn.
  const R = Object.assign(blankState(), { gear: 'ski', mode: 'ground', speed: 12, q: qframe(Y, [0, 0, -1]), n: Y, vel: [0, 0, -12] }), body = new SkiPose(), sides = [];
  for (let i = 0, taps = 0; i < 60 * 8.8; i++) { R.t = 3 + i / 60; R.toe = R.edge = 0.8 * Math.sin(i / 60 / 1.1 * Math.PI); R.carve = 0.5; body.solve(R, 1 / 60, { heightAt: () => 0 }); if (body.taps > taps) { taps = body.taps; sides.push(body.plant.side); assert.equal(body.plant.side, R.edge > 0 ? 1 : 0); } }
  assert.equal(sides.length, 7); for (let i = 1; i < sides.length; i++) assert.notEqual(sides[i], sides[i - 1]);
});

test('in the superpipe the skis lie on the wall, however steep it gets', async () => {
  const level = LEVELS.find((l) => l.id === 'fifty-feet'), w = await mountain(level.seed, level), pipe = w.plan.superpipe, ph = new Physics(w, new Bus()), bot = new Autopilot(w, { seed: 3 }), R = ph.state, pose = new SkiPose(), o = freshProbe();
  R.gear = 'ski'; ph.start(); let steep = 0, flung = 0;
  for (let i = 0; i < 60 * 75 && R.mode !== 'finish'; i++) {
    ph.step(bot.control(R, 1 / 60), 1 / 60); pose.solve(R, 1 / 60, w); finite(pose.m, `at ${R.time.toFixed(2)} s`); if (pose.w.wide > 0.5) flung++;
    if (R.mode !== 'ground' || !R.pipe.on || R.t < 0.25) continue;
    const slope = Math.acos(R.n[1]) / DEG; if (slope > 70) steep++;
    for (let s = 0; s < 2; s++) for (const a of [0, 0.5, -0.5]) { const P = end(R, pose, s, a); pipe.probe(...P, o); assert.ok(o.gap > -0.06 && o.gap < 0.09, `${R.time.toFixed(2)} s, ${slope.toFixed(0)} degrees: ${s ? 'right' : 'left'} ski, ${a} m from the boot, is ${o.gap.toFixed(3)} m off the wall`); }
  }
  assert.ok(steep > 100, `${steep} frames near the top`); assert.ok(flung > 20, 'stretched out somewhere');
});

// ---- celebrations -------------------------------------------------------------------------------------------
// The whole of each, measured sixty times a second on either thing: how deep anything gets, how near what must stay apart, how suddenly it moves.
function party(gear, id, h, ride) {
  const n = normal(h, 0, 0), R = Object.assign(blankState(), { gear, mode: ride ? 'ground' : 'finish', speed: ride ? 14 : 0, joy: id, yay: -1, n, pos: [0, h(0, 0), 0], groundY: h(0, 0) }), pose = gear === 'ski' ? new SkiPose() : new Pose(), P = pose.points;
  R.q = qframe(n, qrot(qaxis(Y, -80 * DEG), [0, 0, -1])); if (ride) R.vel = [0, 0, -14];
  const o = { body: 9, ski: 9, tip: 9, boots: 0, handChest: 9, handHead: 9, poleHead: 9, poleBody: 9, jump: 0, still: 0 }, low = (k, v) => { if (v < o[k]) o[k] = v; }, off = (p) => p[1] - h(p[0], p[2]); let was = null, speed = null, rest = null;
  const to = (a, b, c) => { let m = 9; for (let i = 0; i <= 20; i++) m = Math.min(m, len(sub(add(a, mul(sub(b, a), i / 20)), c))); return m; }, T = ride ? 3 : JOYS[id].long + 3.4;
  for (let i = -120; i <= T * 60; i++) {
    const t = i / 60; R.time = t + 5; R.t = ride ? 5 : Math.max(0, t + 0.9); R.yay = t < 0 || ride && t > 1.9 ? -1 : t; pose.solve(R, 1 / 60, { heightAt: h, time: R.time, wind: [0, 0, 0] }); finite(pose.m, id);
    const hands = [P.handL, P.handR], now = [P.head, P.hips, ...hands].map((p) => p.slice()); if (i === -1) rest = now; if (i < 0) continue;
    for (let k = 0; k < 9; k++) low('body', off(ball(R, pose, k)) - pose.balls[k * 4 + 3]);
    for (const q of hands) { low('handChest', len(sub(q, ball(R, pose, 1)))); low('handHead', len(sub(q, ball(R, pose, 0)))); }
    if (gear === 'ski') {
      const { root, shift } = pose.whole, W = (p) => add(R.pos, qrot(root, add(p, shift)));
      pose.skis.forEach((s, k) => { for (const a of [-SKI.half, SKI.half]) low('ski', off(W(add(s.at, qrot(s.q, [0, 0, a]))))); o.boots = Math.max(o.boots, len(sub(pose.legs[k].W, s.p))); });
      for (const p of pose.poles) { low('tip', off(p.tip)); low('poleHead', to(p.top, p.tip, ball(R, pose, 0)) - pose.balls[3]); for (const k of [1, 2]) low('poleBody', to(p.top, p.tip, ball(R, pose, k)) - pose.balls[k * 4 + 3]); }
    }
    if (was) { const v = now.map((p, k) => mul(sub(p, was[k]), 60)); if (speed) v.forEach((q, k) => { o.jump = Math.max(o.jump, len(sub(q, speed[k]))); }); speed = v; } was = now;
  }
  o.still = ride ? Math.max(...was.map((p, k) => len(sub(p, rest[k])))) : 0; o.up = P.head[1] - R.pos[1]; return o;
}
test('every celebration on skis: nothing deeper in the snow than on a board, nothing through the body, no jump, and back on their feet', () => {
  for (const [hill, h] of [['flat', HILLS.flat], ['slope', (x, z) => 1500 + 0.2 * z + 0.06 * x]]) for (const id of Object.keys(JOYS)) for (const ride of [false, true]) {
    const a = party('board', id, h, ride), b = party('ski', id, h, ride), at = `${id} ${ride ? 'on the move' : 'at the bottom'}, ${hill}`, say = (k) => `${at}: ${k} ${b[k].toFixed(3)}, on a board ${a[k].toFixed(3)}`;
    assert.ok(b.body > Math.min(a.body, 0) - 0.04, say('body')); assert.ok(b.ski > -0.03, say('ski')); assert.ok(b.tip > -0.08, say('tip')); assert.ok(b.boots < 0.01, say('boots'));
    assert.ok(b.handChest > 0.3, say('handChest')); assert.ok(b.handHead > 0.26, say('handHead')); assert.ok(b.poleHead > 0.05, say('poleHead')); assert.ok(b.poleBody > 0.02, say('poleBody'));
    assert.ok(b.jump < Math.max(6, a.jump * 1.25), say('jump')); assert.ok(b.up > 1.2, say('up')); if (ride) assert.ok(b.still < 0.12, say('still'));
  }
});

// ---- a whole ride ------------------------------------------------------------------------------------------
async function mountain(seed, level) { // as in the tests of the physics: a plain valley round the run
  const p = planCourse(seed, level), region = { at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } };
  return buildWorld(p, await sculpt(p, region, async () => {}), region);
}
// All that a ride has said, but for what the tricks are called.
const heard = (bus) => { const log = []; bus.on('*', (name, data) => log.push(name + JSON.stringify(data ?? null, (k, v) => (/^(name|names|detail|style)$/.test(k) && name !== 'zone' ? undefined : typeof v === 'number' ? +v.toFixed(6) : v)))); return log; };

test('the ride is the same on either, to the last digit, and the skier comes down it in one piece', { timeout: 120000 }, async () => {
  const world = await mountain(3), runs = ['board', 'ski'].map((gear) => { const bus = new Bus(), log = heard(bus), ride = new Physics(world, bus); ride.state.gear = gear; ride.start(); return { ride, log, bot: new Autopilot(world, { seed: 3 }), R: ride.state }; });
  const [a, b] = runs, pose = new SkiPose(), dt = 1 / 60; let wrecks = 0, was = '', still = 0, spent = 0;
  for (let i = 0; i < 60 * 150 && a.R.mode !== 'finish'; i++) {
    for (const r of runs) { const o = r.bot.control(r.R, dt); if (i > 1200 * (wrecks + 1) && wrecks < 3 && r.R.mode === 'air') { o.pitch = 1; o.steer = 0.4; o.grab = null; } r.ride.step(o, dt); } // now and then they get one wrong
    const t = performance.now(); pose.solve(b.R, dt, world); spent += performance.now() - t;
    for (const k of ['pos', 'vel', 'q']) for (let j = 0; j < a.R[k].length; j++) assert.equal(a.R[k][j], b.R[k][j]);
    if (b.R.mode === 'crash' && was !== 'crash') wrecks++; was = b.R.mode;
    const doll = b.R.mode === 'crash' || pose.w.kneel > 0.02; finite(pose.m, `frame ${i}`); if (i % 5 === 0) sound(b.R, pose, `frame ${i}, ${b.R.mode}`, { doll: true });
    if (!doll && b.R.mode === 'ground' && b.R.t > 0.6 && pose.landed > 0.6) { still++; assert.ok(deep(b.R, pose, world.heightAt) < 0.14, `frame ${i}: a pole ${deep(b.R, pose, world.heightAt).toFixed(2)} m into the snow`); }
  }
  assert.deepEqual(a.log, b.log); assert.ok(a.R.d > 600 && still > 500, `${a.R.d.toFixed(0)} m, ${still} frames on the snow`); assert.ok(wrecks > 0, 'somebody has to fall');
  assert.equal(a.R.score, b.R.score);
});

test('sitting, kneeling, standing and setting off again', async () => {
  const world = await mountain(5);
  for (const how of ['stand', 'sit', 'kneel']) {
    const ride = new Physics(world, new Bus()), R = ride.state, pose = new SkiPose(); R.gear = 'ski'; ride.start(); ride.respawn(400); ride.sit(how);
    const go = (o, secs) => { for (let i = 0; i < secs * 60; i++) { ride.step({ steer: 0, pitch: 0, jump: false, grab: null, boost: false, ...o }, 1 / 60); pose.solve(R, 1 / 60, world); finite(pose.m, how); } };
    go({}, 4); assert.equal(R.rest, how); for (let i = 0; i < 2; i++) assert.ok(len(sub(pose.legs[i].W, pose.skis[i].p)) < RIGID, how);
    const hips = world.heightAt(pose.points.hips[0], pose.points.hips[2]), off = pose.points.hips[1] - hips; assert.ok(how === 'sit' ? off < 0.35 : off > 0.3, `${how}: hips ${off.toFixed(2)} m off the snow`);
    go({ jump: true }, 0.3); go({}, 4); assert.equal(R.rest, null); assert.ok(R.speed > 1, `${how}: rides on at ${R.speed.toFixed(1)}`);
  }
});

// ---- words -------------------------------------------------------------------------------------------------
test('a hand comes off the knee or out of the snow to wave, whenever that is', () => {
  for (const rest of ['sit', 'kneel']) for (const key of ['wave', 'cheer']) for (let from = 80; from < 1600; from += 190) {
    const R = Object.assign(blankState(), { gear: 'ski', mode: 'ground', speed: 0, vel: [0, 0, 0], rest, restWas: null, restT: 0, n: [0, 1, 0], pos: [0, 1500, 0], groundY: 1500 }), P = new SkiPose(); let top = 0;
    for (let i = 0; i < from + 80; i++) { R.time += 1 / 60; R.t += 1 / 60; R.restT += 1 / 60; if (i > from) R[key] = 1; P.solve(R, 1 / 60, { heightAt: HILLS.flat, time: R.time, wind: [0, 0, 0] }); if (i > from + 40) top = Math.max(top, P.points.handL[1] - 1500); }
    assert.ok(top > 0.95, `${rest} ${key} ${from}: ${top.toFixed(2)}`);
  }
});
test('every trick has a name on skis, and the same points', () => {
  const name = (o) => say({ ...o, gear: 'ski' }).name;
  for (const id of ['indy', 'melon', 'mute', 'tail', 'nose']) assert.ok(SKI_TRICKS.grabs[id].name && SKI_TRICKS.grabs[id].how);
  assert.match(name({ half: 2, dir: -1 }), /^Left 360/); assert.match(name({ half: 3, dir: 1 }), /^Right 540/); assert.equal(name({ grab: { id: 'indy', name: 'safety' } }), 'Safety grab'); assert.equal(name({ grab: { id: 'japan', name: 'japan' } }), 'Japan air');
  for (const flips of [-2, -1, 0, 1]) for (let half = 0; half < 6; half++) for (const dir of [-1, 1]) for (const isSwitch of [false, true]) for (const g of [null, 'indy', 'melon', 'method', 'mute', 'japan', 'tail', 'nose']) {
    const o = { flips, half, dir, isSwitch, gear: 'ski', grab: g && { id: g === 'method' ? 'melon' : g === 'japan' ? 'mute' : g, name: { indy: 'safety', melon: 'stale' }[g] || g } }, b = say(o);
    assert.ok(b.name && !/undefined|indy|melon|frontside|backside|wildcat|tamedog|board/i.test(b.name + b.detail), `${b.name}, ${b.detail}`);
  }
  // The same jumps, judged.
  const [a, b] = ['board', 'ski'].map((gear) => {
    const R = Object.assign(blankState(), { gear, speed: 20 }), bus = new Bus(), log = [], T = new Tricks(R, bus); bus.on('trick', (e) => log.push(e.points));
    for (const id of ['indy', 'melon', 'mute', 'tail', null]) for (const secs of [0.4, 1.3]) for (const half of [0, 1, 2, 5]) for (const flips of [-1, 0, 1]) {
      for (let t = 0; t < secs; t += 1 / 60) T.grab(id, false, 1 / 60);
      R.air.spin = half * Math.PI; R.air.flip = flips * TAU; T.land({ quality: 'clean', air: 2, height: 3, wasSwitch: false, minor: false }); for (let t = 0; t < 1; t += 1 / 60) T.tick(1 / 60, true);
    }
    return { log, score: R.score };
  });
  assert.ok(a.log.length > 60 && a.log.some((x) => x > 0)); assert.deepEqual(a, b);
});
test('every way of sliding has its own name on skis', () => {
  const names = (gear) => ['rail', 'box', 'kink', 'rainbow', 'log'].flatMap((kind) => ['50-50', 'boardslide', 'nosepress', 'tailpress'].map((style) => {
    const R = Object.assign(blankState(), { gear }), bus = new Bus(), T = new Tricks(R, bus); let got = null; bus.on('trick', (e) => { got = e; });
    T.grind(kind, { [style]: 1 }, 1); assert.ok(got, `${kind}, ${style}`); return got.name;
  }));
  const ski = names('ski'), board = names('board'); assert.equal(new Set(ski).size, 20); assert.equal(new Set(board).size, 20);
  assert.equal(ski[0], 'Rail slide'); assert.equal(ski[1], 'Sideways rail slide'); assert.equal(board[0], '50-50 rail'); assert.doesNotMatch(ski.join() + board.join(), /[*]|undefined/); assert.doesNotMatch(ski.join(), /board|50/i);
});
test('nothing said to a skier speaks of a board', () => {
  assert.deepEqual(GEARS.map((g) => g.id), ['board', 'ski']); assert.equal(known('ski'), 'ski'); for (const odd of [undefined, null, 'sledge', 7]) assert.equal(known(odd), 'board');
  assert.equal(said('Hold on to the board', 'ski'), 'Hold on to a ski'); assert.equal(said('Hold on to the board', 'board'), 'Hold on to the board');
  for (const m of MOVES) { assert.doesNotMatch(JSON.stringify(moveOf(m.id, 'ski')).replace(/\{\w+\}/g, ''), /\bboard\b|Indy:|Melon/i, m.id); assert.deepEqual(moveOf(m.id), m); const t = tile(m.id, 'ski'); if (t) assert.doesNotMatch(t, /NaN|undefined/); }
});

test('a left hand on the left arm and a right hand on the right one', () => {
  // As the body is built: arms down, palms to the thighs, so the thumbs point forward and the glove is thicker there than behind.
  assert.ok(HAND.palm[0] < -0.5 && HAND.thumb[2] > 0.5, `the thumb points ${HAND.thumb.map((v) => v.toFixed(2))}`);
  const beside = (t) => mitt(...JOINT.wrist.map((v, a) => v + HAND.along[a] * 0.066 + HAND.palm[a] * 0.014 + HAND.thumb[a] * t)); assert.ok(beside(0.06) < 0 && beside(-0.06) > 0, 'the glove has its thumb behind');
  // And round a pole: the thumb is on top, the palm on the inside, so the pole stands nearer to the body than the wrist does.
  for (const name of ['still', 'ready', 'ride', 'slow', 'long']) {
    const { pose } = settle(GROUND[name]), inv = qconj(pose.root), side = qrot(pose.qc, X);
    for (const [i, s] of [[0, 1], [1, -1]]) {
      const L = SIDES[i], hand = pose.bones[BONES[i ? 'handR' : 'handL']].q, up = mul(qrot(inv, pose.poles[i].d), -1), who = `${name}, ${i ? 'right' : 'left'}`;
      assert.ok(dot(qrot(hand, L.thumb), up) > 0.5, `${who}: the thumb is not on top of the pole`); assert.ok(dot(qrot(hand, L.palm), side) * s < -0.2, `${who}: the palm looks away from the body`);
    }
  }
});
