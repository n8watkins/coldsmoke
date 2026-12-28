// The bears: where they live, what goes on in their heads, and what they do about you.
//
// Each has a place of its own that comes from the seed, a few metres off the line people ride, in plain sight from above. Left alone it
// sniffs about, digs, sits, scratches its back or sleeps. When somebody comes, it depends on who it is:
//   watch   looks up, follows you with its eyes, and that is all
//   roar    gets up on its hind legs and lets you have it as you go by
//   chase   comes after you: neck and neck for a while, then behind you, then it has had enough
//   mother  has cubs, stands between you and them, and roars on all fours
//   cub     romps about, runs to its mother when you come, harms nobody
// Bears get out of nobody's way, but they never stand where a rider could not go round them, and a chase never catches anyone who keeps riding.
//
// The bears are world.movers themselves: the physics, the autopilot and the other riders all go by that list.
import { TAU, clamp, sat, lerp, smooth, wrapPi, sign, rng, damp, sphereInFrustum } from './math.js';
import { trunkRadius, TREE } from './world.js';
import { BearPose } from './bearpose.js';
import { BearBody, coat } from './bear.js';
import { atOnce } from './slices.js';

const { sin, cos, atan2, max, min, abs, sqrt } = Math;
const len = (x, y, z = 0) => sqrt(x * x + y * y + z * z);
const OFF = [5, 13];        // metres from the line people ride
const SIGHT = [72, 60, 48, 36, 25, 15]; // from this far up the hill it ought to be in plain view
const AWAKE = 170;          // metres away at which a bear starts to live
const KINDS = [             // size, coat
  [1.32, 'brown'], [1.0, 'black'], [1.2, 'dark'], [1.08, 'cinnamon'], [1.26, 'honey'],
];
const FIRST = [0, 4, 3];    // the first one to be met is one of these: big, and light enough to stand out against the wood
const CHASE = { from: [1.2, 3.1], lasts: [4.2, 6.2], least: 7.5, most: 31, room: 75 }; // sets off so many seconds before you pass, the faster you are the sooner; seconds beside and behind you; m/s; metres of open hill it needs
const REACH = 1.15;         // this close to a chasing bear and it has you
const THROWS = 5.5;         // running into one harder than this is a crash
const BUMPS = 9;            // but shoulder to shoulder at a gallop it takes more
const WAYS = [0, 0.32, -0.32, 0.65, -0.65, 1.05, -1.05, 1.5, -1.5];

// --- Where they live ------------------------------------------------------------------------------------------------------------
// What has to stay clear: every jump with its run-in and its landing, every rail, the crevasse, the pipe, the gate and the finish. Calls back with
// from, to, x at d, how far to either side, and whether it is a thing one can simply walk round.
function eachLane({ plan, kickers, rails, signs, groomer, lineX }, cb) {
  const { at, cx } = plan;
  cb(-1e4, 75, lineX, 1e3); cb(plan.marks.finish - 45, 1e4, lineX, 1e3);
  for (const l of plan.lips) l.flow ? cb(l.d - l.len - 16, l.d + 46, lineX, 8) : cb(l.d - l.len - 34, l.d + 66, () => at(cx, l.d) + l.u, 10 + l.w * 0.6);
  for (const c of plan.cliffs) cb(c.d - 30, c.d + 66, (d) => at(cx, d) + c.u * 0.5, 16);
  for (const k of kickers) cb(-k.z - k.len - 55, -k.z + (k.mega ? 230 : 110), () => k.x, 9 + k.w / 2);
  for (const r of rails) { const n = r.pts.length - 3, a = r.pts[0], b = r.pts[n], da = -r.pts[2], db = -r.pts[n + 2]; cb(da - 14, db + 30, (d) => lerp(a, b, clamp((d - da) / max(db - da, 1), -0.5, 2)), 6.5); }
  for (const o of plan.open) cb(o.d0 - 12, o.d1 + 14, (d) => at(cx, d) + o.u, o.half + 4);
  if (plan.gap) cb(plan.gap.d0 - 70, plan.gap.d1 + 90, lineX, 1e3);
  for (const s of signs) cb(-s.z - 6, -s.z + 6, () => s.x, 3 + (s.w || 0) / 2, true);
  if (groomer) cb(-groomer.z - 9, -groomer.z + 9, () => groomer.x, 8, true);
}
export function lanesOf(world) {
  const lanes = []; eachLane(world, (d0, d1, x, half, small) => lanes.push({ d0, d1, x, half, small }));
  const inLane = (x, d, more = 0) => lanes.some((l) => d > l.d0 && d < l.d1 && abs(x - l.x(d)) < l.half + more);
  // Metres down the line before the next of them begins.
  const roomFrom = (d) => { let to = 400; for (const l of lanes) if (l.d1 > d && !l.small) to = min(to, max(0, l.d0 - d)); return to; };
  return { lanes, inLane, roomFrom };
}

// Can someone at (ax, ay, az) see that spot? Neither the hill nor the skirts of a tree in between.
function sees(world, ax, ay, az, bx, by, bz) {
  const n = 14, dx = bx - ax, dz = bz - az, L = len(dx, dz);
  for (let i = 1; i < n; i++) { const t = i / n; if (world.terrainAt(ax + dx * t, az + dz * t) > lerp(ay, by, t) - 0.1) return false; }
  let clear = true; const D = world.trees.data;
  world.treesNear(ax + dx / 2, az + dz / 2, L / 2 + 2, (i) => {
    const o = i * 8, tx = D[o] - ax, tz = D[o + 2] - az, k = (tx * dx + tz * dz) / L; if (!clear || k < 3 || k > L - 0.5) return;
    if (abs(tx * dz - tz * dx) / L < D[o + 3] * (D[o + 5] === TREE.SNAG ? 0.03 : 0.17) + 0.3) clear = false;
  });
  return clear;
}
// How many of the places up the hill it can be seen from.
export function inSight(world, x, z) {
  const d = -z, y = world.heightAt(x, z) + 1; let n = 0;
  for (const up of SIGHT) { const ax = world.lineX(d - up), az = z + up; if (sees(world, ax, world.heightAt(ax, az) + 2.8, az, x, y, z)) n++; }
  return n;
}

export const placeBears = (world, count) => atOnce(placing(world, count));
function* placing(world, count) { // in slices: see slices.js
  const { plan, lineX } = world, { at } = plan, r = rng(plan.seed * 613 + 77), { inLane, roomFrom } = lanesOf(world), out = [], D = world.trees.data;
  const finish = plan.marks.finish, top = 80, end = finish - 50;
  const free = (x, z, wide) => { let ok = true; world.treesNear(x, z, wide, () => { ok = false; }); if (ok) world.rocksNear(x, z, wide + 1, (i, q) => { if (q < (world.rocks.data[i * 8 + 3] + wide - 0.4) ** 2) ok = false; }); return ok; };
  const look = function* (d0, d1, want, apart, tries, room = 0, near = 0) {
    let best = null, found = 0;
    for (let k = 0; k < tries && found < 24; k++) {
      if (!(k & 31)) yield;
      const d = r.range(d0, d1), side = r.sign(), off = lerp(OFF[0], near || OFF[1], r() ** 1.7), x = lineX(d) + side * off, z = -d;
      if (roomFrom(d) < room || inLane(x, d) || abs(x - at(plan.cx, d)) > at(plan.W, d) + 7 || out.some((o) => abs(o.d - d) < apart) || world.gates.some((g) => abs(g.d - d) < 7 && abs(g.x - x) < g.w / 2 + 2.5)) continue;
      const e = 1.2, slope = len(world.terrainAt(x + e, z) - world.terrainAt(x - e, z), world.terrainAt(x, z + e) - world.terrainAt(x, z - e)) / (2 * e);
      if (slope > 0.9 || !free(x, z, 1.7)) continue;
      // A bear must not stand in the only gap there is: on the line itself and on its other side it is open.
      if (!free(lineX(d), z, 1.6)) continue;
      yield; const seen = inSight(world, x, z); if (seen < want) continue;
      const score = seen * 1.5 - abs(off - 6) * 0.35 - slope * 2 + r(); found++;
      if (!best || score > best.score) best = { d, x, z, side, off, seen, score, room: roomFrom(d) };
    }
    return best;
  };
  // The first one early on. Then one with open hill below it, to give chase. The others go where the gaps are widest.
  const add = (o, temper) => { if (o) out.push({ ...o, temper }); }, early = top + (end - top) * 0.13, all = [top, end];
  const best = function* (...tries) { for (const [d0, d1, want, apart, room, near] of tries) { const o = yield* look(d0, d1, want, apart, 800, room, near); if (o) return o; } return null; };
  if (count > 0) add(yield* best([top, early, 6, 0, 0, 7.5], [top, early, 5, 0, 0, 8], [top, early, 4, 0, 0, 8], [top, early * 1.6, 4, 0], [top, early, 3, 0], [top, early * 2, 2, 0], [...all, 1, 0]), 'roar');
  if (count > 1) { const from = early + 60; add(yield* best([from, end, 5, 150, CHASE.room * 1.7], [from, end, 4, 120, CHASE.room], [from, end, 3, 60, CHASE.room]), 'chase'); }
  const rest = r() < 0.5 ? ['mother', 'watch', 'roar', 'watch'] : ['watch', 'mother', 'watch', 'roar'];
  for (let n = 0; out.length < count && n < count; n++) {
    const ds = [top - 40, ...out.map((o) => o.d).sort((a, b) => a - b), end + 40], gaps = ds.slice(1).map((d, i) => [ds[i], d]).sort((a, b) => b[1] - b[0] - a[1] + a[0]);
    let o = null; for (const [a, b] of gaps) { const w = (b - a) * 0.22; if ((o = yield* best([a + w, b - w, 5, 35], [a + w, b - w, 4, 35]))) break; }
    add(o || (yield* best([...all, 3, 30], [...all, 1, 25])), rest[n % rest.length]);
  }
  out.sort((p, q) => p.d - q.d);
  const first = r.pick(FIRST);
  out.forEach((o, i) => {
    [o.size, o.coat] = KINDS[(first + i * 2) % KINDS.length]; o.yaw = r() * TAU; o.sleepy = o.temper === 'watch' && r() < 0.35;
    // A tree to scratch its back on.
    let far = 7; world.treesNear(o.x, o.z, 7, (k, q) => { const t = k * 8, x = D[t], z = D[t + 2], w = sqrt(q); if (w < far && D[t + 3] > 7 && D[t + 5] !== TREE.SAPLING && abs(x - lineX(-z)) > 5.5 && !inLane(x, -z)) { far = w; o.tree = { x, z, r: trunkRadius(D[t + 3]) }; } });
  });
  return out;
}

// --- One bear ---------------------------------------------------------------------------------------------------------------------
class Bear {
  constructor(world, spot, i, mother = null) {
    const { size, seed = i } = spot, cub = !!mother; this.world = world; this.spot = spot; this.i = i; this.mother = mother; this.cub = cub; this.temper = cub ? 'cub' : spot.temper; this.size = size;
    // What the physics and everyone else goes by.
    this.kind = 'bear'; this.x = spot.x; this.z = spot.z; this.y = 0; this.vx = this.vz = 0; this.r = 0.62 * size; this.tall = 1.25 * size; this.throws = cub ? Infinity : THROWS; this.near = cub ? 1.6 : 3;
    this.hit = (physics, into, thrown) => { this.by = physics; if (thrown) this.met = 'caught'; else if (this.act !== 'chase') this.met = 'bumped'; };
    this.pose = new BearPose({ size, head: cub ? 1.32 : lerp(1.1, 1, sat((size - 0.85) / 0.3)), seed: 1 + seed * 1.7 });
    this.A = { x: 0, z: 0, yaw: 0, speed: 0, turn: 0, pose: 'stand', freq: 0.9, look: [0, 0, 0], shake: 0, scrape: 0, rub: 0 };
    this.coat = coat(spot.coat); this.look = new Float32Array([0.5, 0, 1, spot.coat === 'black' && i % 2 ? 1 : 0]); this.flow = new Float32Array(3);
    this.away = 1e3; this.owed = 0; this.reset();
  }
  reset() {
    const { spot } = this; this.rand = rng(this.world.plan.seed * 389 + this.i * 53 + 11);
    this.x = spot.x; this.z = spot.z; this.y = this.world.heightAt(this.x, this.z); this.yaw = this.wantYaw = spot.yaw; this.speed = this.vx = this.vz = 0; this.way = this.think = this.stuck = this.turn = 0;
    this.act = ''; this.t = 0; this.long = 0; this.met = ''; this.heard = false; this.calm = 0; this.said = 0; this.live = false; this.over = false; this.goalX = this.x; this.goalZ = this.z;
    this.look[0] = 0.4 + 0.25 * this.rand(); this.idle(); this.t = this.rand() * 0.5 * this.long; this.pose.reset();
  }
  turnTo(act, long = 1e9) { this.act = act; this.t = 0; this.long = long; this.any = false; }
  // Nobody about. What shall we do?
  idle() {
    const { rand: r, spot, temper } = this; let what;
    if (this.cub) what = r.pick(['romp', 'romp', 'sit', 'stand', 'tumble']);
    else if (spot.sleepy) what = 'sleep';
    else what = r.pick(temper === 'watch' ? (spot.tree ? ['scratch', 'scratch', 'sit', 'sniff'] : ['sit', 'sit', 'sniff', 'amble']) : temper === 'mother' ? ['stand', 'sniff', 'sit'] : ['sniff', 'dig', 'amble', 'sniff', 'stand']);
    if (what === this.act && what === 'amble') what = 'sniff';
    this.turnTo(what, r.range(4, 9));
    if (what === 'amble' || what === 'romp') { const a = r() * TAU, k = what === 'romp' ? r.range(1.5, 4) : r.range(1.5, 3), o = this.mother || spot; this.aim(o.x + sin(a) * k, o.z + cos(a) * k); }
    if (what === 'scratch') { const T = spot.tree, s = sign(this.world.lineX(-T.z) - T.x), k = T.r + 0.70 * this.size; this.goalX = T.x + s * k; this.goalZ = T.z - 0.15; this.faceAt = s * Math.PI / 2; }
  }
  // Somewhere to walk to, but never up close to the line.
  aim(x, z) { const l = this.world.lineX(-z), o = this.spot.side; this.goalX = (x - l) * o < 4.6 ? l + 4.6 * o : x; this.goalZ = z; }
}

// --- All of them ------------------------------------------------------------------------------------------------------------------
export class Bears {
  // body: false leaves out everything that needs a graphics card.
  constructor({ quality = 'high', body = true } = {}) {
    this.body = body ? new BearBody({ quality }) : null; this.list = []; this.world = null; this.bus = null; this.later = 0; this.leapt = null;
    this.paw = { what: 'paw', x: 0, y: 0, z: 0, strength: 0, size: 1, dist: 0, pan: 0 }; this.spot = [0, 0, 0]; this.kick = [0, 0, 0];
    // Something in the way? Set up once, so that asking makes no garbage.
    this.ask = { x: 0, z: 0, dx: 0, dz: 0, far: 0, wide: 0, hit: 0, me: null };
    this.addTree = (i) => { const D = this.world.trees.data, o = i * 8; if (D[o + 5] !== TREE.SAPLING) this.block(D[o], D[o + 2], trunkRadius(D[o + 3])); };
    this.addRock = (i) => { const D = this.world.rocks.data, o = i * 8; this.block(D[o], D[o + 2], D[o + 3] * 0.8); };
    this.push = (i) => { const D = this.world.trees.data, o = i * 8; if (D[o + 5] !== TREE.SAPLING) this.shoulder(D[o], D[o + 2], trunkRadius(D[o + 3])); };
    this.pushRock = (i) => { const D = this.world.rocks.data, o = i * 8; this.shoulder(D[o], D[o + 2], D[o + 3] * 0.75); };
    this.ground = (x, z) => this.world.heightAt(x, z);
  }
  build(tick) { return this.body?.build(tick); }

  setWorld(world, level) { this.take(atOnce(this.raising(world, level))); }
  // The ones who live on another mountain, in slices. Nothing changes here until take() goes over to them.
  *raising(world, level) {
    const list = [], { inLane, roomFrom } = lanesOf(world);
    for (const s of yield* placing(world, level?.bears || 0)) {
      const m = new Bear(world, s, list.length); list.push(m); yield;
      if (s.temper !== 'mother') continue;
      for (let k = 0, n = 1 + (list.length + world.plan.seed) % 2; k < n; k++) { // the cubs keep to the far side of her
        const a = k ? 1.1 : -0.4, x = s.x + s.side * (1.9 + k), z = s.z + a * 1.6; list.push(new Bear(world, { ...s, x, z, yaw: a * 2, size: 0.46 + 0.05 * k, coat: s.coat }, list.length, m)); yield;
      }
    }
    return { world, list, inLane, roomFrom };
  }
  take(den) {
    for (const b of this.list) { const k = this.world.movers.indexOf(b); if (k >= 0) this.world.movers.splice(k, 1); }
    Object.assign(this, den); this.world.movers.push(...this.list); this.leapt = this.ask.me = null; this.later = 0;
  }
  reset() { for (const b of this.list) b.reset(); this.leapt = null; this.later = 0; }

  // One bear stands in front of the camera once before anybody looks, so that its programs and textures are ready.
  warm(R) { const b = this.list[0]; if (!b) return; b.reset(); this.moveTo(b, R.pos[0] + 2.5, R.pos[2] - 6); this.show(b, 1 / 60); b.live = true; this.warmed = b; }

  step(dt, R, game) {
    if (game.chase) game.chase.mate = null;
    if (!this.world || !this.list.length || dt <= 0) return;
    if (this.warmed) { this.warmed.reset(); this.warmed = null; }
    this.game = game; const physics = this.physics = R === game.ride?.state ? game.ride : R === game.demo?.state ? game.demo : null;
    this.bus = physics ? (physics === game.ride ? game.bus : game.demoBus) : null;
    const v = len(R.vel[0], R.vel[2]), fx = v > 1 ? R.vel[0] / v : 0, fz = v > 1 ? R.vel[2] / v : -1; // the way you look
    const mates = physics === game.ride && game.together?.out || NOBODY; // friends on the same hill, see whose()
    let mate = null; // the one the camera should not miss
    for (const b of this.list) {
      const Q = mates.length ? this.whose(b, R, mates) : R, yours = Q === R, dx = Q.pos[0] - b.x, dz = Q.pos[2] - b.z, dist = len(dx, dz);
      if (dist > AWAKE) { if (b.live) { b.live = false; b.reset(); } continue; }
      const mx = R.pos[0] - b.x, mz = R.pos[2] - b.z, far = yours ? dist : len(mx, mz), pan = clamp((mx * fz - mz * fx) / max(far, 3), -1, 1);
      b.live = true; b.dist = dist; b.pan = pan; b.ttp = dz / max(-Q.vel[2], 0.1); // seconds until you are level with it; negative once you are past
      b.pass = Q.pos[0] + Q.vel[0] * clamp(b.ttp, 0, 3) - b.x; // how far to its side you will go by
      this.physics = yours ? physics : null; this.yours = yours; this.far = far;
      this.mind(b, dt, Q, Q.mode === 'ground' || Q.mode === 'air' || Q.mode === 'grind'); this.walk(b, dt); b.dist = far;
      if (far < 70) this.show(b, dt); else if ((b.owed += dt) > 0.03) { this.show(b, b.owed); b.owed = 0; } // far away half as often will do
      b.look[2] = damp(b.look[2], sat(len(b.vx - R.vel[0], b.vz - R.vel[2]) / max(v, 4) * 1.15), 8, dt); // whoever runs along with you stays as sharp as you are
      if (!yours) continue;
      this.leap(b, R);
      if (SHOWS.has(b.act) && dist < (mate ? mate.dist : 40)) mate = b;
    }
    this.physics = physics; this.yours = true;
    if (game.chase) game.chase.mate = mate;
    if (this.leapt) this.landed(R, dt);
  }

  // Say something to everyone: sounds, words and points all start here.
  tell(what, b, more) {
    if (!this.yours) { if (!LOUD.has(what)) return; this.bus?.emit('bear', { what: what === 'chase' ? 'growl' : what, x: b.x, y: b.y + 1, z: b.z, size: b.size, cub: b.cub, dist: this.far, pan: b.pan }); return; } // it means somebody else: you hear it, no more
    this.bus?.emit('bear', { what, x: b.x, y: b.y + 1, z: b.z, size: b.size, cub: b.cub, dist: b.dist, pan: b.pan, ...more });
  }
  // On a shared run a bear minds whoever is nearest, and while it is busy with somebody it stays with them. Everybody's own machine plays the
  // bears, and all of them see the same riders, so all of them see it go after the same one. Only that one can be caught by it.
  whose(b, R, mates) {
    let best = R, least = len(R.pos[0] - b.x, R.pos[2] - b.z); const busy = SHOWS.has(b.act) || b.act === 'notice' || b.act === 'curious' || b.act === 'sniffing';
    if (busy && (b.after === R || mates.includes(b.after)) && len(b.after.pos[0] - b.x, b.after.pos[2] - b.z) < 60) return b.after;
    for (const Q of mates) { const l = len(Q.pos[0] - b.x, Q.pos[2] - b.z); if (l < least) { least = l; best = Q; } }
    return b.after = best;
  }

  // --- The mind of a bear --------------------------------------------------------------------------------------------------------
  mind(b, dt, R, riding) {
    const { A, rand: r } = b, prev = b.t; b.t += dt; b.calm = max(0, b.calm - dt);
    let pose = 'stand', freq = 0.8, look = 0, go = 0, face = null; A.shake = A.scrape = A.rub = 0;
    const to = atan2(R.pos[0] - b.x, -(R.pos[2] - b.z)), over = b.t > b.long, still = !!R.rest || (riding && R.speed < 1.5);
    const wide = b.temper === 'roar' && abs(R.pos[0] - this.world.lineX(R.d)) > 9 && abs(b.pass) > 9 && abs(b.x - b.spot.x) < 40; // they have a line of their own
    const coming = riding && b.ttp > -0.4 && (b.ttp < (wide ? 8 : 5) || b.dist < 30) && b.dist < 130 && R.speed > 2.5;
    const idling = IDLE.has(b.act);

    if (b.met) this.touched(b, R);
    else if (idling && b.calm <= 0) {
      if (coming && !b.cub) { b.turnTo('notice'); b.heard = false; }
      else if (coming && b.cub) b.turnTo('hide', 6);
      else if (still && b.dist < 45 && !b.cub && b.temper !== 'mother' && !b.spot.sleepy && this.mayGo(b, R)) b.turnTo('curious', 40);
    }

    switch (b.act) {
      // Left alone
      case 'stand': pose = 'stand'; look = 0; if (over) b.idle(); break;
      case 'sniff': pose = 'sniff'; if (sin(b.t * 1.7) > 0.93) pose = 'watch'; if (over) b.idle(); break;
      case 'dig': pose = 'dig'; A.scrape = sin(b.t * 0.9) > -0.3 ? 1 : 0; if (over) b.idle(); break;
      case 'sit': pose = 'sit'; if (over) b.idle(); break;
      case 'sleep': pose = 'sleep'; freq = 0.45; if (over && !b.spot.sleepy) b.idle(); break;
      case 'amble': case 'romp': go = b.act === 'romp' ? 3.4 : 1.0; if (this.arrived(b, 0.5) || over) b.idle(); break;
      case 'tumble': pose = b.t < b.long * 0.75 ? 'tumble' : 'sit'; freq = 1.3; if (over) b.idle(); break;
      case 'scratch':
        if (!b.leaning) { go = 1.0; if (this.arrived(b, 0.25)) b.leaning = true; else if (b.t > 8) { b.spot.tree = null; b.idle(); } }
        else { face = b.faceAt; if (abs(wrapPi(b.faceAt - b.yaw)) < 0.25) { pose = 'scratch'; A.rub = smooth(1, 2, b.t); freq = 0.7; } if (over && b.t > 14) b.idle(); }
        break;

      // Somebody is coming.
      case 'notice': {
        if (!b.heard && b.dist < 75) { b.heard = true; this.tell('snort', b); }
        look = 1; freq = 1.1; pose = b.temper === 'watch' && !b.spot.sleepy ? (b.sat ? 'sit' : 'watch') : 'watch'; if (abs(wrapPi(to - b.yaw)) > 1.1) face = to;
        const gone = b.ttp < -1.5 || !riding && b.dist > 12 || b.dist > 140, close = abs(b.pass) < 24;
        if (b.temper === 'roar' || b.temper === 'mother') {
          face = to;
          // A few steps nearer while there is time, so that nobody goes by without having seen it. Somebody who keeps well away from the line,
          // and in the woods nobody has to keep to it, is met where they will come by.
          if (b.temper === 'roar' && b.ttp > 2.1 && abs(b.pass) > 5.2 && !this.inLane(b.x + sign(b.pass) * 1.5, -b.z) && b.dist < 130) {
            const o = b.spot.side, l = this.world.lineX(-b.z); b.goalX = b.x + sign(b.pass) * (abs(b.pass) - 4.4); b.goalZ = b.z;
            if (!wide) { if ((b.goalX - l) * o < 4) b.goalX = l + 4 * o; if ((b.goalX - b.spot.x) * o > 1.5) b.goalX = b.spot.x + 1.5 * o; }
            if (!this.arrived(b, 0.6)) { go = wide ? 7 : 4.5; face = null; }
          }
          if (close && b.ttp < (b.temper === 'roar' ? 2.1 : 2.3) && b.ttp > 0) b.turnTo(b.temper === 'roar' ? 'rise' : 'warn');
        } else if (b.temper === 'chase' && close && b.ttp < clamp(R.speed / 12, CHASE.from[0], CHASE.from[1]) && b.ttp > -0.2 && R.speed > 6 && this.roomFrom(-b.z) > CHASE.room * 0.7) this.startChase(b, R);
        if (gone || (b.t > 9 && b.dist > 25)) this.done(b); else if (still && b.t > 2.5 && b.dist < 14) { if (b.temper !== 'mother' && this.mayGo(b, R)) b.turnTo('curious', 40); else if (b.t > 14) this.done(b); }
        break;
      }
      case 'rise': look = 1; pose = 'rear'; freq = 1.0; face = to; if (b.ttp < 1.25 || b.t > 2.6) { b.turnTo('roar', 1.7); this.tell('roar', b); } break;
      case 'roar': look = 0.8; pose = b.t < 1.35 ? 'roar' : 'rear'; freq = 1.7; A.shake = b.t < 1.35 ? smooth(0.05, 0.25, b.t) : 0; face = to; if (over && (b.ttp < -0.5 || b.t > 2.6)) b.turnTo('after', 1.6); break;
      case 'warn': look = 0.8; face = to; freq = 1.7; pose = b.t > 0.5 && b.t < 1.9 ? 'bawl' : 'watch'; A.shake = pose === 'bawl' ? 1 : 0; if (prev <= 0.5 && b.t > 0.5) this.tell('roar', b, { fours: true }); if (b.t > 2.4 && b.ttp < -0.5 || b.t > 5) b.turnTo('after', 1.4); break;
      case 'after': look = 1; pose = 'watch'; if (abs(wrapPi(to - b.yaw)) > 1.0) face = to; if (over) this.home(b); break;

      case 'chase': go = this.chase(b, dt, R, riding); break;
      case 'pant': pose = 'sit'; b.pose.puff = max(b.pose.puff, 0.75 * sat(1.4 - b.t / 7)); look = b.t < 3 ? 1 : 0; if (over) this.home(b); break;

      // It has you. That will do.
      case 'caught': look = 1; pose = b.t < 0.9 ? 'bawl' : 'sniff'; freq = 1.3; if (b.t > 0.9) look = 0; if (over) this.home(b); break;
      case 'bumped': look = 1; pose = 'bawl'; A.shake = 0.6; freq = 1.5; face = to; if (over) this.home(b); break;
      case 'leave': go = 1.25; if (this.arrived(b, 0.8) || over) b.idle(); break;

      // Somebody has stopped. What is that?
      case 'curious': {
        look = b.dist < 12 ? 0.8 : 0.4; const near = 1.75 * b.size + 0.2;
        if (!still) { this.startle(b, R); break; }
        const round = !b.any && this.comeRound(b, R, near * 1.45); if (round && b.stuck > 0.8 || b.t > 28) b.any = true; // no room there: then from wherever it is
        if (round || b.dist > near) { go = round ? (b.dist < 7 ? 1 : 1.35) : min(b.dist < 4 ? 0.7 : 1.35, 0.4 + (b.dist - near) * 0.8); if (!round) { b.goalX = R.pos[0]; b.goalZ = R.pos[2]; } if (sin(b.t * 0.8) > 0.8 && b.dist < 14) { go = 0; pose = 'watch'; } if (b.stuck > 1.5) this.done(b); }
        else { b.turnTo('sniffing', 13); this.tell('sniff', b); }
        if (over) this.done(b); break;
      }
      case 'sniffing':
        face = to; look = 0.6; pose = b.t % 4.6 < 3 ? 'nose' : 'watch'; freq = 0.8; if (pose === 'nose') { look = 1; pose = 'stand'; }
        if (!still) { this.startle(b, R); break; }
        if (b.t - b.said > 2.6) { b.said = b.t; this.tell('sniff', b); }
        if (b.t > b.long - 2.2) { pose = 'watch'; if (prev <= b.long - 2.2) this.tell('growl', b); } // fair warning
        if (over) { this.tell('growl', b); this.shove(b, R); }
        if (b.dist > 4) b.turnTo('curious', 30); break;
      case 'startled': look = 1; pose = 'bawl'; A.shake = 0.7; freq = 2; face = to; if (b.t > 0.35) { pose = 'rear'; } if (over) b.temper === 'chase' && R.speed > 6 && this.roomFrom(-b.z) > CHASE.room ? this.startChase(b, R) : this.home(b); break;

      case 'hide': { const m = b.mother, s = sign(b.x - R.pos[0]); b.goalX = m.x + sign(m.x - R.pos[0] || s) * 1.7 * m.size; b.goalZ = m.z + 0.5; if (!this.arrived(b, 0.5)) go = 4.2; else { look = 1; pose = 'watch'; } if (over && b.ttp < -1) b.idle(); break; }
    }
    if (b.act !== 'scratch') b.leaning = false;
    b.sat = b.act === 'sit' || (b.act === 'notice' && b.sat);
    b.throws = b.cub ? Infinity : b.act === 'chase' ? BUMPS : THROWS;
    b.go = go; b.face = face; A.pose = pose; A.freq = freq * (b.cub ? 1.2 : 1);
    // Eyes on the rider. One that sleeps, digs or is off somewhere looks where it is going.
    const L = A.look; L[2] = look; if (look > 0) { L[0] = wrapPi(to - b.yaw); L[1] = atan2(R.pos[1] + 0.9 - (b.y + (UP.has(pose) ? 1.9 : 0.95) * b.size), max(b.dist, 1)); }
    b.tall = damp(b.tall, (UP.has(pose) ? 2.15 : pose === 'sleep' ? 0.75 : 1.25) * b.size, 6, dt);
  }

  // Whoever sits there wants to see its face, not its behind: it does not stop between them and the camera but goes round them, r metres
  // off, by the way below them, to where it stands at their side. The camera has strolled round to one side by then and flies back up the
  // hill when they get up, so that is the side to be on: in the picture now, and out of the way later. True while it is on its way there.
  comeRound(b, R, r) {
    const c = this.game.cam?.pos, down = len(R.n[0], R.n[2]) > 0.03 ? atan2(R.n[2], R.n[0]) : -Math.PI / 2, turn = (x, z) => wrapPi(atan2(z, x) - down);
    const a = turn(b.x - R.pos[0], b.z - R.pos[2]), seen = c ? turn(R.pos[0] - c[0], R.pos[2] - c[2]) : 0, want = 1.1 * sign(abs(seen) > 0.25 ? seen : a);
    if (abs(a - want) < 0.4) return false;
    const to = down + a + clamp(want - a, -0.6, 0.6); b.goalX = R.pos[0] + cos(to) * r; b.goalZ = R.pos[2] + sin(to) * r; return true;
  }
  done(b) { b.calm = 3; b.idle(); }
  mayGo(b, R) { return b.dist < 45 && !this.inLane(R.pos[0], R.d) && abs(R.pos[1] - b.y) < 16; }
  home(b) { b.calm = 7; b.goalX = b.spot.x; b.goalZ = b.spot.z; if (len(b.x - b.spot.x, b.z - b.spot.z) > 25) { const l = this.world.lineX(-b.z), s = sign(b.x - l || b.spot.side); b.goalX = l + s * 8; b.goalZ = b.z + 3; } b.turnTo('leave', 14); }
  arrived(b, near) { return len(b.goalX - b.x, b.goalZ - b.z) < near; }

  // Somebody ran into it: the player, or one of the others, of which the player only hears as much as the distance lets through.
  touched(b, R) {
    const how = b.met; b.met = ''; if (b.act === 'caught') return;
    if (how === 'caught') { b.turnTo('caught', 2.6); const you = b.by === this.game.ride; if (you) this.yours = true; this.tell(you || this.physics && b.by === this.physics ? 'caught' : 'growl', b); } else if (!b.cub) { b.turnTo('bumped', 1.1); this.tell('growl', b); } else b.turnTo('hide', 3);
    b.speed = min(b.speed, 2);
  }
  startle(b, R) { b.turnTo('startled', 1.3); this.tell('growl', b); if (b.dist < 5) b.speed = -2.2; }
  // Enough company: a paw in the chest.
  shove(b, R) {
    const l = b.dist || 1, nx = (R.pos[0] - b.x) / l, nz = (R.pos[2] - b.z) / l; b.turnTo('caught', 2.6);
    if (this.physics && !(R.immune > 0) && b.dist < 4) { this.tell('caught', b, { by: 'shove' }); this.physics.crash('bear', 6, nx, nz); }
  }

  // Which side it takes goes by the way down, not by the way you happen to face.
  startChase(b, R) { b.turnTo('chase'); b.ran = false; b.grace = R.immune; b.side = sign(b.x - this.world.lineX(-b.z) - R.pos[0] + this.world.lineX(-R.pos[2]) || b.spot.side); b.beside = 0; b.lasts = b.rand.range(...CHASE.lasts); this.tell('chase', b); }
  // How fast to run, and where to. It runs beside you, on its own side, then drops in behind. Only somebody who lets it gets caught.
  chase(b, dt, R, riding) {
    const v = max(len(R.vel[0], R.vel[2]), 0.1), fx = v > 1 ? R.vel[0] / v : 0, fz = v > 1 ? R.vel[2] / v : -1, ex = b.x - R.pos[0], ez = b.z - R.pos[2];
    const ahead = ex * fx + ez * fz, across = (ex * -fz + ez * fx) * b.side; // -fz, fx points to the right of the way you are going
    const tight = sat((1 - (this.game.chase?.aspect ?? 1.78)) / 0.4); // on an upright phone there is no beside: there it runs further in front of you
    if (ahead < 8 + 3 * tight) b.beside += dt;
    if (!(R.idle > 0) || R.tuck > 0.3 || R.boosting) b.ran = true; // whoever only lets it happen has not outrun anybody
    const k = sat(b.beside / b.lasts), slow = v < CHASE.least, d = -b.z;
    if (R.immune > b.grace) { this.quit(b, R, false); return 0; } // put back on the track, out of its reach
    b.grace = R.immune;
    if (!riding) { if (R.mode === 'crash' && b.dist < 9) { b.turnTo('caught', 3); this.tell('caught', b); } else this.quit(b, R, false); return 0; }
    if (b.beside > b.lasts || (ahead < 0 && b.dist > 24) || b.dist > 130 || b.t > 12) { this.quit(b, R, b.beside > 0.4); return 0; }
    if (this.roomFrom(d) < 6 + b.speed * 0.9 || R.d > this.world.plan.marks.finish - 60) { this.quit(b, R, b.beside > 0.4); return 0; }
    if (b.dist < REACH + b.r * 0.6 && slow && abs(R.pos[1] - b.y) < 1.4 && b.t > 0.8) { // got you
      if (this.physics && !(R.immune > 0)) { const l = b.dist || 1; b.met = ''; b.turnTo('caught', 3); this.tell('caught', b, { by: 'chase' }); this.physics.crash('bear', 7, -ex / l, -ez / l); }
      return 0;
    }
    if (b.t - b.said > 1.5 && b.beside > 0.3) { b.said = b.t; this.tell('growl', b); }
    // Should you swing towards it, it swings away and lets you through: it wants you to run, not to trip over it.
    const closing = slow || ahead < -3.5 ? 0 : clamp((b.vx * fz - b.vz * fx) * b.side - 1, 0, 5);
    const lat = slow ? 0 : (ahead > 1.6 ? 3.5 - 0.9 * tight : lerp(3.0, 2.3, k)) + closing * 0.7, back = slow ? 0 : (k < 0.6 + 0.15 * tight ? 2.5 + 3.5 * tight : -3.6) - closing;
    const side = b.side * lat, on = slow ? 0.15 * v : max(0.7 * v + back, ahead + 7); // always further down the hill than it is itself
    b.goalX = R.pos[0] + fx * on - fz * side; b.goalZ = R.pos[2] + fz * on + fx * side;
    // While it is still in front of you it keeps to its side and never turns in.
    if (!slow && ahead > 0) { if (across < 2.6 - 0.6 * tight) b.goalX -= fz * b.side * 2.5; const l = this.world.lineX(-b.goalZ) + b.side * (3.6 - 0.9 * tight); if ((b.goalX - l) * b.side < 0) b.goalX = l; } // nor onto the line you are likely to take
    return clamp(v + clamp((back - ahead) * 0.9, -12, 3.5) - (k > 0.85 ? 2 : 0), CHASE.least, CHASE.most * sqrt(b.size));
  }
  quit(b, R, fled) {
    b.turnTo('pant', b.rand.range(6, 9)); b.calm = 12;
    if (!fled) return;
    this.tell('away', b, { points: b.ran ? this.physics?.tricks.fled?.() : 0 });
  }

  // --- Over the top ---------------------------------------------------------------------------------------------------------------
  leap(b, R) {
    if (R.mode !== 'air' || b.dist > b.r + 0.55 || R.pos[1] < b.y + b.tall - 0.15) return;
    if (this.leapt !== b) { this.leapt = b; this.later = 0; }
  }
  landed(R, dt) { // the points come when it has been landed, a moment after whatever else that jump was
    if (R.mode === 'air') return;
    if (R.mode === 'crash') { this.leapt = null; return; }
    if ((this.later += dt) < 0.7) return;
    const b = this.leapt; this.leapt = null; this.tell('over', b, { points: this.physics?.tricks.leapt?.(b.cub) });
  }

  // --- Getting about ---------------------------------------------------------------------------------------------------------------
  block(x, z, r) { const q = this.ask, ax = x - q.x, az = z - q.z, k = ax * q.dx + az * q.dz; if (k > -0.2 && k < q.hit + r && abs(ax * q.dz - az * q.dx) < r + q.wide) q.hit = max(0, k - r); }
  // How far it could go that way.
  clearFor(b, yaw, far) {
    const q = this.ask, w = this.world; q.x = b.x; q.z = b.z; q.dx = sin(yaw); q.dz = -cos(yaw); q.wide = 0.5 * b.size; q.hit = far;
    const mx = b.x + q.dx * far / 2, mz = b.z + q.dz * far / 2; w.treesNear(mx, mz, far / 2 + 1, this.addTree); w.rocksNear(mx, mz, far / 2 + 2, this.addRock);
    for (const o of this.list) if (o !== b && o.live) this.block(o.x, o.z, o.r);
    const P = w.posts; for (let i = 0; i < P.length; i += 4) if (abs(P[i + 2] - mz) < far) this.block(P[i], P[i + 2], P[i + 3]);
    return q.hit;
  }
  shoulder(x, z, r) { const b = this.ask.me, dx = b.x - x, dz = b.z - z, l = len(dx, dz) || 1e-3, k = r + 0.42 * b.size - l; if (k > 0) { b.x += dx / l * k; b.z += dz / l * k; } }

  walk(b, dt) {
    const { go } = b, fast = b.act === 'chase', x0 = b.x, z0 = b.z;
    if (go > 0) {
      const gx = b.goalX - b.x, gz = b.goalZ - b.z, want = atan2(gx, -gz);
      if ((b.think -= dt) <= 0) { // which way round what stands in the way
        b.think = 0.12; const far = max(2.2, b.speed * 0.75) + b.size, need = min(far, len(gx, gz)); let best = -1; b.way = 0;
        for (const w of WAYS) { const c = this.clearFor(b, want + w, far); if (c >= need * 0.98) { b.way = w; break; } if (c - abs(w) > best) { best = c - abs(w); b.way = w; } }
      }
      b.wantYaw = want + b.way;
    } else if (b.face !== null && b.face !== undefined) b.wantYaw = b.face; else b.wantYaw = b.yaw;
    const off = wrapPi(b.wantYaw - b.yaw), most = fast ? 2.4 : go > 0 ? 2.6 : 2.0, turn = clamp(off * 5, -most, most) * (go > 0 || abs(off) > 0.06 ? 1 : 0);
    b.turn = damp(b.turn || 0, turn, 10, dt); b.yaw = wrapPi(b.yaw + b.turn * dt);
    // It does not run where it is not facing yet.
    const top = go * (go > 0 ? sat(1.25 - abs(off) / 1.6) : 0), a = top > b.speed ? (fast ? 14 : 4) : (fast ? 7 : 9);
    b.speed += clamp(top - b.speed, -a * dt, a * dt);
    if (abs(b.speed) > 0.01) { b.x += sin(b.yaw) * b.speed * dt; b.z -= cos(b.yaw) * b.speed * dt; if (!(b.act === 'scratch')) { this.ask.me = b; this.world.treesNear(b.x, b.z, 1.6, this.push); this.world.rocksNear(b.x, b.z, 3.2, this.pushRock); } }
    b.stuck = go > 0.5 && len(b.x - x0, b.z - z0) < go * dt * 0.2 ? b.stuck + dt : 0;
    b.vx = (b.x - x0) / dt; b.vz = (b.z - z0) / dt; b.y = this.world.heightAt(b.x, b.z);
  }
  moveTo(b, x, z) { b.x = x; b.z = z; b.y = this.world.heightAt(x, z); }

  // --- What there is to see ---------------------------------------------------------------------------------------------------------
  show(b, dt) {
    const { A, pose, look } = b, { game, bus, paw, spot, kick } = this; A.x = b.x; A.z = b.z; A.yaw = b.yaw; A.speed = b.speed; A.turn = b.turn || 0;
    pose.solve(A, dt, this.ground); look[1] = sat(pose.x[8] * 2); // the jaw
    if (b.speed > 5 || A.shake > 0.3) look[0] = damp(look[0], 0.06, 1.6, dt); // the snow on its back flies off, or from behind it is a boulder
    b.flow[0] = damp(b.flow[0], -b.vx * 0.05, 6, dt); b.flow[2] = damp(b.flow[2], -b.vz * 0.05, 6, dt); b.flow[1] = -0.12 - 0.25 * b.speed / 20 * pose.gather;
    if (!bus && !game?.view) return;
    const fast = sat((b.speed - 3) / 9), P = game?.particles, T = game?.trails;
    if (b.dist < 60) for (let i = 0; i < 4; i++) {
      const hard = pose.fell[i]; if (!hard) continue;
      const f = pose.feet[i], front = i < 2, s = b.size; paw.x = f.x; paw.y = b.y; paw.z = f.z; paw.strength = hard; paw.size = s; paw.dist = b.dist; paw.pan = b.pan; if (b.speed > 0.6) bus?.emit('bear', paw);
      if (T && T.spls < 70) T.splat(f.x, f.z, (front ? 0.15 : 0.19) * s, 0.11 * s, sin(f.yaw), -cos(f.yaw), (0.07 + 0.09 * fast) * s, 0.35 + 0.4 * fast, 0);
      // The rest of the bear runs through what the front paws throw up, so that stays low and thin.
      if (P && fast > 0.1 && b.dist < 45) { spot[0] = f.x; spot[1] = pose.origin[1] + 0.08; spot[2] = f.z; kick[0] = b.vx * 0.32; kick[1] = 1.4 + 1.6 * fast; kick[2] = b.vz * 0.32; const w = front ? 0.45 : 1; P.puff(b.t * 60 + i & 3, spot[0] - b.vx * 0.02, spot[1], spot[2] - b.vz * 0.02, b.vx * 0.1, 0.4 + 0.5 * fast * w, b.vz * 0.1, 0.12 * s, (0.35 + 0.45 * fast * w) * s, 0.7, (0.3 + 0.25 * fast) * (front ? 0.6 : 1), 1.8, 1.2, 0); P.burst('grain', spot, kick, 8 * fast); if (fast > 0.5) P.burst('clump', spot, kick, 3); }
    }
    // Breath, which hangs in the cold.
    if (P && b.dist < 40) {
      const m = pose.mouth, loud = A.shake > 0.3; b.breath = (b.breath || 0) - dt;
      if (b.breath <= 0) { b.breath = loud ? 0.05 : pose.puff > 0.3 ? 0.42 : 2.6; const v = loud ? 3.4 : 0.8, sy = sin(b.yaw + pose.lookYaw), cy = cos(b.yaw + pose.lookYaw); P.puff(4 + (b.t * 7 & 1), m[0], m[1], m[2], sy * v + b.vx, loud ? 0.5 : 0.1, -cy * v + b.vz, 0.06, loud ? 0.5 : 0.3, loud ? 0.7 : 1.1, loud ? 0.16 : 0.10, 1.6, -0.15, 0); }
    }
  }
  // Hang this up in the view, among the casters and the solids.
  prepare(view) { const c = view.cam.pos; for (const b of this.list) b.away = b.live ? len(b.x - c[0], b.y + 0.8 - c[1], b.z - c[2]) : 1e4; }
  draw(pass) {
    if (!this.body?.near) return;
    const main = pass === 'main', planes = main ? this.game?.view.planes : pass.planes;
    for (const b of this.list) if (b.live && b.away < (main ? 400 : 130) && (!planes || sphereInFrustum(planes, b.x, b.y + 0.9 * b.size, b.z, 1.9 * b.size))) this.body.draw(pass, b);
  }
}
const NOBODY = [], LOUD = new Set(['roar', 'growl', 'snort', 'chase']);
const IDLE = new Set(['stand', 'sniff', 'dig', 'sit', 'sleep', 'amble', 'romp', 'tumble', 'scratch', 'leave']);
const SHOWS = new Set(['rise', 'roar', 'warn', 'chase', 'caught', 'bumped', 'startled']);
const UP = new Set(['rear', 'roar', 'scratch']);
