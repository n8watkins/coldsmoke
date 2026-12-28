// Two camera operators. Chase rides behind the player; Cinema shoots the title screen and the results.
// Both return { pos, dir, up, fov, cut } and never let the lens go under the snow.
import { joyOf } from './party.js';
import { clamp, sat, lerp, smooth, damp, wrapPi, qrot, rng, DEG, TAU } from './math.js';
import { PipeCam } from './pipecam.js';
import { BackCam, reach, seated } from './backcam.js';

const MODES = [
  { id: 'chase', back: 4.7, clear: 1.55, fov: 56, place: 0.40 },
  { id: 'close', back: 3.1, clear: 1.2, fov: 66, place: 0.44 },
  { id: 'far', back: 8.4, clear: 2.8, fov: 52, place: 0.30 },
];
const CHEST = 0.95; // what the camera tracks: metres above the board
const SINK = 0.05;  // how far below their place in the picture they may fall, in half pictures

// The point a camera follows: where the board would be if the rider stood straight up. In a flip the body turns about its own
// middle and swings the board round it, and only that middle flies a smooth curve.
function follow(me, R, dt, cut) {
  const [x, y, z, w] = R.q, loose = R.mode === 'air' || R.mode === 'crash' ? 0.9 : 0, P = me.P;
  const m = me.loose = cut ? loose : damp(me.loose, loose, 9, dt);
  P[0] = R.pos[0] + 2 * (x * y - w * z) * m; P[1] = R.pos[1] - 2 * (x * x + z * z) * m; P[2] = R.pos[2] + 2 * (y * z + w * x) * m;
  return P;
}
const upright = (R) => follow({ P: [0, 0, 0] }, R, 0, true);

// Smooth noise for hand-held shake.
const wob = (t, k) => Math.sin(t * 13.1 + k * 7.7) * 0.5 + Math.sin(t * 23.7 + k * 3.1) * 0.3 + Math.sin(t * 41.3 + k * 5.3) * 0.2;

export class Chase {
  aspect = 1.78; mate = null; glance = 0; // the shape of the picture; whoever is close by and ought to be in it, { x, z }; how far to their side we look
  turned = false; broke = false; real = null; // are they looking over their shoulder; because the slope has just broken up there; the seconds this picture took on their clock, when that is not the one of the ride
  constructor(bus) {
    this.P = [0, 0, 0]; this.mode = 0; this.t = 0; this.trauma = 0; this.cam = { pos: [0, 0, 0], dir: [0, 0, -1], up: [0, 1, 0], fov: 1, cut: true };
    bus.on('land', (e) => { this.trauma = Math.min(1, this.trauma + sat((e.impact - 2.5) / 13) * 0.8); this.dip = -sat(e.impact / 14) * 1.5; });
    bus.on('crash', (e) => { this.trauma = Math.min(1, 0.45 + e.impact / 40); });
    bus.on('buried', () => { this.trauma = 1; });
    bus.on('pop', (e) => { this.dip = 0.35 * e.power; });
    bus.on('brush', () => { this.trauma = Math.min(1, this.trauma + 0.22); });
    bus.on('respawn', () => { this.fresh = true; });
    this.fresh = true; this.pipe = new PipeCam(); this.rear = new BackCam(); this.shake = [0, 0, 0]; this.ask = {}; this.dip = 0; this.sag = 0; this.sagV = 0; this.lift = this.low = this.near = this.fete = this.round = this.roundV = this.idle = this.way = this.shy = this.y = 0; this.back = MODES[0].back;
  }
  setWorld(world) { this.world = world; this.fresh = true; }
  // Rider and lens are x, y, z metres from where they were, on another mountain perhaps, and nobody is to see it: chain.js.
  shift(world, { x, y, z }) { const { pos } = this.cam; this.world = world; this.y += y; pos[0] += x; pos[1] += y; pos[2] += z; }
  cycle() { this.mode = (this.mode + 1) % MODES.length; }
  reset() { this.fresh = true; this.trauma = 0; }

  update(R, dt) {
    const { cam, world } = this, M = MODES[this.mode], cut = this.fresh, P = follow(this, R, dt, cut);
    this.t += dt;
    if (seated(R)) { this.fresh = false; const s = this.shake; s[0] = 0.004 * wob(this.t * 0.11, 1) * !this.calm; s[1] = 0.004 * wob(this.t * 0.09, 2) * !this.calm; s[2] = 0; return this.rear.sitting(cam, R, world, this.asked(0, dt), cut); }
    const flying = R.mode === 'air', down = R.mode === 'crash', v = R.speed, { slide: S } = R, taken = S?.took > 0; // an avalanche has them: stay with them in there

    // Follow where the rider is going, not where the board points, so spins read as spins.
    const vh = Math.hypot(R.vel[0], R.vel[2]);
    let want = vh > 1.2 ? Math.atan2(R.vel[0], -R.vel[2]) : this.yaw ?? 0;
    want += R.edge * 0.07 * sat(v / 14) * (flying ? 0 : 1);
    const { rest } = R, sitting = rest === 'sit' || rest === 'kneel', fall = Math.hypot(R.n[0], R.n[2]);
    if (rest && fall > 0.03) want = Math.atan2(R.n[0], -R.n[2]); // no speed to follow, so be where they are bound to go
    if (cut) this.yaw = want;
    const turn = wrapPi(want - this.yaw);
    // Do not turn to where a stone as big as a hut would hide them, or swallow us. Whoever falls is thrown about, and following that is how we got in there. But the further they ride off to the side, the less it counts.
    const stone = cut ? 0 : sat((this.behind(P, this.yaw + clamp(turn, -0.3, 0.3)) - Math.max(this.behind(P, this.yaw), -0.8)) / 0.5) * (down ? 1 : 1 - smooth(0.5, 1, Math.abs(turn)));
    this.shy = cut ? 0 : damp(this.shy, stone, 6, dt);
    this.yaw += turn * (1 - Math.exp(-(flying ? 1.9 : down ? 1.2 : rest ? 1.6 : 4.4) * dt)) * (1 - this.shy);
    this.wait(R, sitting, dt, cut);
    const up = 0.4 * this.low; // whoever is down sits that far up the hill from the board
    P[0] -= Math.sin(this.yaw) * up; P[1] += fall / Math.max(R.n[1], 0.5) * up; P[2] += Math.cos(this.yaw) * up;

    // Pull back as speed builds, further in the air so the whole trick stays in frame.
    const grindy = R.mode === 'grind' ? 1 : 0;
    const fete = this.fete = cut ? 0 : damp(this.fete, R.mode === 'finish' && R.yay >= 0 && R.speed < 3 && !this.calm ? 1 : 0, 1.8, dt); // they are the picture now
    const wantBack = M.back - (this.floor ? 1.9 : 1.1) * fete - this.low * (0.2 + 0.9 * sat(Math.abs(this.round))) + 1.0 * smooth(8, 34, v) + (flying ? 0.5 + 1.1 * sat(R.height / 14) : 0) + (R.boosting ? 0.6 : 0) + (taken ? -0.9 : down ? 1.6 : 0);
    this.back = cut ? wantBack : damp(this.back, wantBack, flying ? 1.7 : 3, dt);
    this.side = cut ? 0 : damp(this.side, grindy * 1.35, 2.5, dt);

    const sx = Math.sin(this.yaw + this.round), cz = -Math.cos(this.yaw + this.round);
    const px = P[0] - sx * this.back + -cz * this.side, pz = P[2] - cz * this.back + sx * this.side;

    // Height: ride a fixed distance over the snow behind the rider, or hang just above them in the air.
    const snow = world.heightAt(px, pz);
    let over = snow + M.clear + (this.floor ? (R.gear === 'ski' ? 2.0 : 1.1) * fete : 0) - 0.45 * this.low - P[1];
    if (flying) over = lerp(over, CHEST + 0.75 + 0.05 * this.back, sat(R.height / 2.2));
    // Before they touch down it goes to where it must be then, above a slope that drops away under them: afterwards there is no time.
    const { eta, landing: L } = R.air, soon = flying && !world.plan.superpipe ? 1 - smooth(0.05, 1.3, eta) : 0;
    if (soon) over = lerp(over, world.heightAt(L[0] - sx * this.back, L[2] - cz * this.back) + M.clear - L[1], soon);
    over = clamp(over, 0.9, 9);
    this.over = cut ? over : damp(this.over, over, flying ? lerp(2.2, 5, soon) : 5.5, dt);
    // The rider drops or pops, the camera arrives a moment later.
    this.sagV += (-this.sag * 95 - this.sagV * 13 + this.dip * 60) * dt; this.sag += this.sagV * dt; this.dip *= Math.exp(-dt * 16);
    let y = P[1] + this.over + this.sag * 0.55;

    // Nothing may come between lens and rider.
    const free = y;
    const chest = CHEST - 0.45 * this.low - (this.floor ? 0.8 * fete : 0);
    for (let i = 1; i <= 3; i++) {
      const k = i / 4, gx = lerp(px, P[0], k), gz = lerp(pz, P[2], k), need = world.heightAt(gx, gz) + 0.35;
      const line = lerp(y, P[1] + chest, k);
      if (line < need) y += (need - line) / (1 - k);
    }
    this.held = cut ? 0 : damp(this.held, sat((y - free) / 0.5), 14, dt); // an edge between the two: stay up there and look over it, instead of falling with them
    y = Math.max(y, snow + 0.75);
    if (world.plan.superpipe) { const y0 = P[1] + this.over + this.sag * 0.55; this.lift = Math.max(y - y0, cut ? 0 : damp(this.lift, y - y0, 5, dt)); y = y0 + this.lift; } // off a lip, what held us up is gone from one picture to the next
    // In the air it moves with the rider and only eases over to where it should be: an edge that passes between the two is no jolt.
    this.soft = cut || world.plan.superpipe ? 0 : damp(this.soft, flying ? 1 : 0, flying ? 30 : 4, dt); // a superpipe has its own way, above
    if (!cut && !dt) y = this.y; // paused, and nothing moves
    else if (!cut) { const along = this.y + R.vel[1] * (R.vel[1] < 0 ? 1 - this.held : 1) * dt * this.soft, e = y - along; y = lerp(y, along + e * (1 - Math.exp(-(e > 0 ? 12 : 3) * dt)), this.soft); y = Math.max(lerp(y, -under(-y, -snow - 0.6, 1.1), this.soft), snow + 0.5); }
    this.y = y;
    cam.pos[0] = px; cam.pos[1] = y; cam.pos[2] = pz;

    const fov = M.fov + 13 * smooth(9, 36, v) + (R.boosting ? 6 : 0) - (flying && R.air.big ? 5 : 0);
    this.fov = cut ? fov : damp(this.fov, fov + this.aside(R, px, pz, P, dt, cut), 2.8, dt);

    // Aim so the rider sits low in the frame with the mountain above them. In the air they rise toward the middle.
    const dx = P[0] - px, dz = P[2] - pz, dist = Math.hypot(dx, dz), dy = P[1] + chest - y;
    const place = lerp(M.place, 0.02, fete) - 0.05 * this.low - (flying ? 0.20 * sat(R.height / 5) : 0);
    this.place = cut ? place : damp(this.place, place, 2.4, dt);
    const half = this.fov * DEG * 0.5;
    let pitch = Math.atan2(dy, dist) + Math.atan(this.place * Math.tan(half));
    // In a big air, tilt down to keep the landing in the picture, for that is what the player is timing, but never so far that
    // the rider leaves the upper middle of it.
    if (flying && R.air.big) {
      const [lx, ly, lz] = R.air.landing, see = Math.atan2(ly - y, Math.hypot(lx - px, lz - pz)) + Math.atan(0.78 * Math.tan(half));
      pitch = lerp(Math.min(pitch, Math.max(see, Math.atan2(dy, dist) - Math.atan(0.34 * Math.tan(half)))), pitch, soon);
    }
    pitch = clamp(pitch, -58 * DEG, 24 * DEG);
    if (flying && !this.flew) this.ease = 1; // set off gently: the landing they are to look at comes up all at once
    this.flew = flying; this.ease = cut ? 9 : damp(this.ease, flying ? 3.6 : 9, flying ? 5 : 2.5, dt);
    this.pitch = cut ? pitch : damp(this.pitch, pitch, this.ease, dt);
    // Off a cliff the rider drops faster than that. They may sink this far and no further, or they would be behind the keys.
    const tilt = under(this.pitch, Math.atan2(dy, dist) + Math.atan((this.place + SINK) * Math.tan(half)), 3 * DEG);
    const aim = Math.atan2(dx, -dz) + this.glance;

    // Edge lean, landing thump, and a trace of vibration at speed.
    const roll = -R.edge * 0.055 * sat(v / 18) * (flying ? 0.3 : 1);
    this.roll = cut ? 0 : damp(this.roll, roll, 4, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    if (taken) this.trauma = Math.max(this.trauma, 0.8 * smooth(1.4, 0.2, S.took));
    this.near = cut ? 0 : damp(this.near, S?.on && !taken ? smooth(46, 8, S.gap) * S.big : 0, 1.6, dt); // the ground trembles under something as heavy as that, long before one sees it
    const s = this.calm ? 0 : this.trauma * this.trauma, buzz = this.calm ? 0 : (flying ? 0.15 : 1) * smooth(16, 40, v) * 0.0019 + (flying ? 0.5 : 1) * this.near * 0.0042, k = s * 0.045 + buzz, r = s * 0.05 + (this.calm ? 0 : 0.003 * this.near);
    const a = aim + wob(this.t, 1) * k, p = tilt + wob(this.t * 1.1, 2) * k, ro = this.roll + wob(this.t, 3) * r;
    aimAt(cam, a, p, ro);
    cam.fov = this.fov * DEG; cam.cut = cut;
    if (world.plan.superpipe && this.pipe.update(cam, R, P, world, dt, cut, this.aspect)) aimAt(cam, this.pipe.yaw + wob(this.t, 1) * k, this.pipe.tilt + wob(this.t * 1.1, 2) * k, ro * (1 - this.pipe.k));
    this.look(R, P, dt, cut, ro, a - aim, p - tilt, wob(this.t, 3) * r);
    this.fresh = false;
    return cam;
  }
  // Round to the front of them for whoever looks back: backcam.js does that, on top of what we show.
  look(R, P, dt, cut, roll, sa, sp, sr) {
    const { shake } = this; shake[0] = sa; shake[1] = sp; shake[2] = sr; this.rear.update(this.cam, R, P, this.world, this.asked(roll, dt), cut);
  }
  asked(roll, dt) { const { ask } = this; ask.turned = this.turned; ask.broke = this.broke; ask.yaw = this.yaw; ask.calm = !!this.calm; ask.aspect = this.aspect; ask.dt = this.real ?? dt; ask.shake = this.shake; ask.roll = roll; return ask; }
  // How deep the line from the rider to us would run into such a stone if we stood in that direction, in metres: below 0 it passes that far beside it, or over it. least: how big it has to be to count.
  behind(P, yaw, least = 2) {
    const { world, back } = this, D = world.rocks?.data, sx = Math.sin(yaw), cz = -Math.cos(yaw); let most = -9;
    world.rocksNear?.(P[0] - sx * back / 2, P[2] - cz * back / 2, back / 2 + 6, (i) => {
      const o = i * 8, r = D[o + 3]; if (r < least) return;
      const dx = D[o] - P[0], dz = D[o + 2] - P[2], k = clamp(-dx * sx - dz * cz, 0, back), h = (lerp(P[1] + CHEST, this.y, k / back) - D[o + 1]) / (r * D[o + 6]); // where on the line it is closest, and how high up the stone that is
      most = Math.max(most, r * Math.sqrt(Math.max(0, 1 - Math.max(h, 0) ** 2)) - Math.hypot(dx + sx * k, dz + cz * k));
    });
    return most;
  }
  // Somebody sitting in the snow: come down to them, and after a while stroll round to where both they and the valley are in the
  // picture, unless there is no room or they would rather have a still picture. Rolling over does not bother us, but the moment they
  // stir to leave go straight back, for they will be off in half a second.
  // And somebody who has something to celebrate at the bottom is worth walking round to the front of.
  wait(R, sitting, dt, cut) {
    const party = R.mode === 'finish' && R.yay >= 0 && R.speed < 3, stay = party ? !this.calm : sitting && !this.calm && R.crouch < 0.01 && (R.restT > 2.5 || (this.idle > 0 && R.restWas !== 'stand'));
    this.low = cut ? +sitting : damp(this.low, sitting ? 1 : 0, sitting ? 2 : 5, dt);
    if (stay && !this.idle) { const a = this.room(R, 1), b = this.room(R, -1); this.way = Math.max(a, b) < 4 ? 0 : a >= b ? 1 : -1; this.front = 0; this.floor = party && !!joyOf(R.joy).down; if (party) { // almost to where the chest looks: over the toe edge on a board, along the skis on skis. Those may point straight down the hill, and then go round where there is room
      const ski = R.gear === 'ski', c = qrot(R.q, ski ? [1, 0, 0] : [0, 0, 1]), f = wrapPi(Math.atan2(-c[0], c[2]) - this.yaw), s = ski && Math.abs(f) > 2.4 ? this.way || Math.sign(f) : Math.sign(f);
      this.front = (s * f < 0 ? f + s * 2 * Math.PI : f) - s * (this.floor ? (ski ? 1.3 : 1.05) : 0.35);
    } }
    this.idle = stay ? this.idle + dt : 0; // seconds we have been at it
    if (stay) {
      const to = party ? this.front : this.way * (1.05 + 0.3 * Math.sin(this.idle * 0.13)), v = party ? clamp((to - this.round) * 1.6, -1.5, 1.5) : this.barred(R, to) ? 0 : clamp((to - this.round) * 0.5, -0.26, 0.26) * smooth(0, 2.5, this.idle);
      this.roundV = damp(this.roundV, v, party ? 3 : 2, dt); this.round += this.roundV * dt;
    } else if (this.round || this.roundV) { // a spring without a swing
      const w = 7; let left = Math.min(dt, 0.1);
      while (left > 0) { const h = Math.min(left, 1 / 120); this.roundV += (-w * w * this.round - 2 * w * this.roundV) * h; this.round += this.roundV * h; left -= h; }
      if (Math.abs(this.round) < 1e-4 && Math.abs(this.roundV) < 1e-3) this.round = this.roundV = 0;
    }
    if (cut) this.round = this.roundV = 0;
  }
  // Would the next few steps on the way there take us behind a stone? Whoever is behind one already may go on.
  barred(R, to) { const at = this.yaw + this.round, now = this.behind(R.pos, at, 0.8); return now < 0 && this.behind(R.pos, at + 0.2 * Math.sign(to - this.round), 0.8) > Math.max(now, -0.4); }
  // How much space there is on one side: no trees, no wall of snow, and no stone to speak of.
  room(R, side) {
    const { world } = this, [x, y, z] = R.pos; let free = 0;
    for (let i = 1; i <= 6; i++) {
      const a = this.yaw + side * i * 0.33, d = 4.5, px = x - Math.sin(a) * d, pz = z + Math.cos(a) * d; let ok = world.heightAt(px, pz) - y < 2.4 && this.behind(R.pos, a, 0.8) < -0.3;
      world.treesNear?.(px, pz, 2, () => { ok = false; });
      free += ok ? 1 : 0;
    }
    return free;
  }
  // An upright phone sees fifteen degrees to each side, so a bear galloping along at your shoulder would never be in the picture. Turn
  // towards it as far as the rider can spare, and open the lens a little: returns by how much. A wide picture has them both as it is.
  aside(R, px, pz, P, dt, cut) {
    const { mate } = this, half = Math.atan(Math.tan(this.fov * DEG * 0.5) * this.aspect), most = Math.min(0.6 * half, 0.2); let want = 0;
    if (mate && R.mode !== 'air' && !cut && !this.rear.k) {
      const a = wrapPi(Math.atan2(mate.x - px, pz - mate.z) - Math.atan2(P[0] - px, pz - P[2])), over = Math.abs(a) - 0.6 * half;
      want = Math.sign(a) * clamp(over, 0, most) * smooth(0.4 * half + most + 0.25, 0.4 * half + most, over); // and not for one that would stay out of it all the same
    }
    this.glance = cut ? 0 : damp(this.glance, want, want ? 3.5 : 2, dt);
    return 11 * sat(Math.abs(this.glance) / most) * sat((1 - this.aspect) / 0.4);
  }
}

// x, but never above `top`. It bends towards it over the last `soft` instead of bumping into it.
function under(x, top, soft) { const k = clamp((x - top) / soft, -1, 1); return Math.min(x, top) - soft * (1 - Math.abs(k)) ** 2 / 4; }

// yaw 0 looks straight down the hill, + right; pitch + up; roll + clockwise.
export function aimAt(cam, yaw, pitch, roll) {
  const c = Math.cos(pitch), s = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
  cam.dir[0] = sy * c; cam.dir[1] = s; cam.dir[2] = -cy * c;
  // up = (perpendicular to dir in the vertical plane) rotated about dir
  cam.up[0] = -sy * s * cr + cy * sr; cam.up[1] = c * cr; cam.up[2] = cy * s * cr + sy * sr;
}

// Shots for the title and the results. `frame` is the space the menu leaves free: where its middle is, [right, up] in half-screens, and how
// high it is as a part of the screen.
export class Cinema {
  constructor() { this.cam = { pos: [0, 0, 0], dir: [0, 0, -1], up: [0, 1, 0], fov: 1, cut: true }; this.r = rng(77); this.t = 99; this.frame = [0, 0]; this.at = [0, 0, 0]; this.P = [0, 0, 0]; }
  setWorld(world) { this.world = world; this.reset(); }
  reset() { this.t = 99; this.kind = null; this.jump = null; }

  open(x, z, room) { let ok = true; this.world.treesNear(x, z, room, () => { ok = false; }); return ok; }
  // Nothing between the lens and the rider: no snow, no tree.
  clear(ax, ay, az, P) {
    const { world } = this, D = world.trees.data, h = P[1] + CHEST, n = clamp(Math.ceil(Math.hypot(P[0] - ax, P[2] - az) / 2.5), 8, 30);
    let ok = true;
    for (let i = 1; i < n && ok; i++) {
      const k = i / n, x = lerp(ax, P[0], k), y = lerp(ay, h, k), z = lerp(az, P[2], k);
      if (world.heightAt(x, z) > y - 0.25) return false;
      world.treesNear(x, z, 2.5, (t, q) => { const o = t * 8, top = D[o + 1] + D[o + 3] - y, crown = 0.3 + top * 0.2; if (top > 0 && q < crown * crown) ok = false; });
    }
    return ok;
  }
  // Somebody with a long lens beside the jump. Of many places on the snow, take the one that sees most of the flight from a
  // little below with the valley behind it, and wait with the lens where the rider first comes into view.
  stand() {
    const { r, world, jump } = this, path = [];
    for (let i = 0; i < 12; i++) path.push(upright(jump.flight(i * 0.11 - 0.2)));
    const A = path[6], B = path[7], l = Math.hypot(B[0] - A[0], B[2] - A[2]) || 1, fx = (B[0] - A[0]) / l, fz = (B[2] - A[2]) / l;
    let best = 4;
    for (let i = 0; i < 48; i++) {
      const on = r.range(-45, 45), off = r.range(8, 30) * (i % 2 ? -1 : 1), x = A[0] + fx * on - fz * off, z = A[2] + fz * on + fx * off, y = world.heightAt(x, z) + 1.5;
      if (!this.open(x, z, 3)) continue;
      let score = 0, first = null;
      for (const p of path) {
        if (!this.clear(x, y, z, p)) { if (first) score -= 0.7; continue; }
        const dz = p[2] - z, far = Math.hypot(p[0] - x, dz), up = (p[1] + CHEST - y) / far;
        first ||= p;
        score += (1 - smooth(0.4, 1.1, up)) * (1 - 0.7 * smooth(-0.1, -0.6, up)) * (0.65 - 0.35 * dz / far) * (1 - 0.85 * smooth(25, 85, far));
      }
      if (score > best) { best = score; this.spot = [x, y, z]; this.hold = first; }
    }
    return best > 4;
  }

  pick(R) {
    const { r, world, world: { plan } } = this, d = R.d, v = Math.max(R.speed, 6), side = r() < 0.6 ? 1 : -1;
    let kind;
    if (R.mode === 'ready') kind = 'gate';
    else if (this.jump) kind = ['side', 'stand', 'quarter'][this.turn++ % 3];
    else {
      // Look down the valley wherever there is a view; look back up the hill only where trees or walls fill the frame.
      const deep = d > plan.marks.chute && d < plan.marks.gladeEnd;
      const kinds = R.mode === 'crash' || R.mode === 'finish' ? ['side'] : deep ? ['lead', 'quarter', 'behind', 'side'] : ['quarter', 'fixed', 'drone', 'quarter', 'side', 'fixed', 'behind'];
      kind = r.pick(kinds); if (kind === this.kind) kind = r.pick(kinds);
    }
    this.kind = kind; this.hold = null; this.t = 0; this.life = kind === 'gate' ? 1e9 : this.jump ? 1e9 : r.range(4.5, 7); this.sgn = side;
    this.a = r.range(0.35, 0.8) * side; this.zoom = r.range(0.85, 1.15);
    if (kind === 'fixed') {
      // Stand beside the line some way down the hill and let them ride past.
      for (let i = 0; i < 8; i++) {
        const fd = d + v * r.range(2.2, 3.2), pipe = plan.superpipe, x = pipe && fd > pipe.d0 && fd < pipe.end ? pipe.x0 + side * r.range(0, 4) : world.lineX(fd) + side * r.range(6, 13), z = -fd; // on the floor of a pipe, for there you see both walls
        if (!this.open(x, z, 3.5)) continue;
        const y = world.heightAt(x, z) + r.range(0.7, 2.2); if (pipe && !this.clear(x, y, z, R.pos)) continue;
        this.spot = [x, y, z]; this.life = 8; return;
      }
      this.kind = 'quarter';
    } else if (kind === 'stand' && !this.stand()) this.kind = 'side';
  }

  update(R, dt) {
    const { cam, world } = this; let cut = false;
    this.t += dt;
    const passed = this.kind === 'fixed' && -R.pos[2] > -this.spot[2] + 16, left = this.kind === 'gate' && R.mode !== 'ready';
    const pipe = world.plan.superpipe, lost = pipe && this.kind && this.t > 0.5 && (this.kind !== 'gate' && this.kind !== 'orbit') && !this.jump && !this.clear(...cam.pos, R.pos); // behind the edge of a pipe
    if (this.t > this.life || !this.kind || passed || left || lost || (this.wasCrash && R.mode === 'ground')) { this.pick(R); cut = true; }
    this.wasCrash = R.mode === 'crash';
    if (this.anew) { cut = true; this.anew = false; } // it is another place altogether, and nothing glides there from where we were
    const P = follow(this, R, dt, cut);
    const vh = Math.hypot(R.vel[0], R.vel[2]), want = vh > 1 ? Math.atan2(R.vel[0], -R.vel[2]) : this.yaw ?? 0;
    this.yaw = cut || this.yaw == null ? want : this.yaw + wrapPi(want - this.yaw) * (1 - Math.exp(-1.6 * dt));
    // a: how far round from straight behind the camera stands. h: metres above the snow.
    let a = 0, back = 5, h = 1.3, fov = 42;
    if (this.kind === 'gate') { this.yaw = 0; a = 0.05 + this.t * 0.006; back = 7.4 - 2.2 * (1 - Math.exp(-this.t * 0.13)); h = 2.35; fov = 44; }
    else if (this.kind === 'quarter') { a = this.a; back = 5.0 * this.zoom; h = 1.25; fov = 46; }
    else if (this.kind === 'lead') { a = Math.PI + this.a * 0.75; back = 5.6 * this.zoom; h = 1.15; fov = 40; }
    else if (this.kind === 'side') { a = this.sgn * (1.2 + 0.12 * Math.sin(this.t * 0.5)); back = 6.0 * this.zoom; h = 1.2; fov = 38; }
    else if (this.kind === 'behind') { a = this.a * 0.4; back = 4.6 * this.zoom; h = 1.5; fov = 52; }
    else if (this.kind === 'drone') { a = this.a * 0.5 + this.t * 0.05 * this.sgn; back = 15 * this.zoom; h = 7.5; fov = 40; }
    else if (this.kind === 'orbit') { a = this.a0 + this.t * 0.11; back = 5.4; h = 0.95 + 0.25 * Math.sin(this.t * 0.2); fov = 38; }
    const down = this.kind === 'orbit' && seated(R) ? 1 : 0; if (down) { a = this.a0 + 1.5 * Math.sin(this.t * 0.07) * (this.a0 > 0 ? 1 : -1); back = 4.3; h = 0.8 + 0.25 * Math.sin(this.t * 0.2); fov = 36; } // half of them is under the snow; and to and fro in front of them, for from up the hill one would only see snow
    const still = this.kind === 'fixed' || this.kind === 'stand';
    // The whole rider has to fit into the space there is: half by stepping back, half with a wider lens.
    const wide = Math.tan(fov * DEG * 0.5), tight = Math.sqrt(Math.max(1, 1.15 / (this.frame[2] || 1) / (back * wide)));
    if (tight > 1) { back *= tight; fov = 2 * Math.atan(wide * tight) / DEG; }
    if (down) { // they sit wherever it left them, so whatever stands around there is stepped inside of, and looked over
      const y = this.yaw + a, room = clamp(Math.min(reach(world, P[0], P[1] + 0.6, P[2], -Math.sin(y), Math.cos(y), back + 0.5, h - 0.6), reach(world, P[0], P[1] + 0.6, P[2], -Math.sin(y + 0.25), Math.cos(y + 0.25), back + 0.5, h - 0.6)), 1.7, back);
      this.near = cut ? room : damp(this.near, room, room < this.near ? 2.5 : 0.7, dt); h += 0.35 * (back - this.near); back = this.near;
    }
    // Keep the aim a touch behind the rider, as a person panning a camera would.
    if (this.hold && P[2] <= this.hold[2]) this.hold = null;
    const A = this.hold || P;
    for (let i = 0; i < 3; i++) this.at[i] = cut ? A[i] : damp(this.at[i], A[i], 45, dt);
    if (still) { cam.pos[0] = this.spot[0]; cam.pos[1] = this.spot[1]; cam.pos[2] = this.spot[2]; }
    else {
      const y = this.yaw + a, x = P[0] - Math.sin(y) * back, z = P[2] + Math.cos(y) * back;
      const up = Math.max(world.heightAt(x, z) + h, P[1] + (R.mode === 'air' ? 0.2 : down ? -1.2 : h * 0.8));
      this.py = cut ? up : this.py + (up - this.py) * (1 - Math.exp(-7 * dt));
      cam.pos[0] = x; cam.pos[1] = Math.max(this.py, world.heightAt(x, z) + 0.6); cam.pos[2] = z;
    }
    const dx = this.at[0] - cam.pos[0], dy = this.at[1] + 0.92 - 0.44 * down - cam.pos[1], dz = this.at[2] - cam.pos[2], dist = Math.hypot(dx, dy, dz);
    if (still) fov = clamp(2 * Math.atan(2.9 / dist) / DEG, 4.5, 52);
    this.fov = cut ? fov : damp(this.fov, fov, 5, dt);
    const half = this.fov * DEG * 0.5, asp = this.aspect || 1.78, [fx, fy] = this.frame;
    const drift = 0.004 * (this.fov / 40);
    aimAt(cam, Math.atan2(dx, -dz) - Math.atan(fx * Math.tan(half) * asp) + wob(this.t * 0.11, 1) * drift, Math.asin(clamp(dy / dist, -1, 1)) - Math.atan(fy * Math.tan(half)) + wob(this.t * 0.09, 2) * drift, 0);
    cam.fov = this.fov * DEG; cam.cut = cut; this.dist = dist;
    return cam;
  }
  orbit() { this.kind = 'orbit'; this.anew = true; this.wasCrash = false; this.jump = null; this.t = 0; this.life = 1e9; this.a0 = Math.PI * 0.86 * (this.r() < 0.5 ? 1 : -1); this.yaw = null; }
  // Cover a recorded jump, from a new place each time round.
  cover(replay) {
    if (this.clip !== replay.best) { this.clip = replay.best; this.turn = 0; }
    this.jump = replay; this.kind = null; this.t = 99; this.yaw = null;
  }

  // One still of the rider mid-flight: close, a little below, looking down the valley with the light coming across.
  still(R, sun) {
    const { world } = this, P = upright(R), V = R.vel, yaw = Math.atan2(V[0], -V[2]), side = sun[0] > 0 ? -1 : 1;
    const cam = { pos: [0, 0, 0], dir: [0, 0, -1], up: [0, 1, 0], fov: 40 * DEG, cut: true };
    for (const a of [0.95, 0.7, 0.45, -0.7, -0.95, 0.15]) for (const h of [-0.7, 0.1, 1.2]) {
      const y = yaw - a * side, x = P[0] - Math.sin(y) * 4.4, z = P[2] + Math.cos(y) * 4.4, py = Math.max(P[1] + h, world.heightAt(x, z) + 0.7);
      cam.pos = [x, py, z];
      const dx = P[0] - x, dy = P[1] + 0.8 - py, dz = P[2] - z;
      aimAt(cam, Math.atan2(dx, -dz) + 0.07 * side, Math.atan2(dy, Math.hypot(dx, dz)) + 0.02, 0.03 * side);
      if (this.open(x, z, 1.6) && this.clear(x, py, z, P)) return cam;
    }
    return cam;
  }
  // The same of somebody with an avalanche behind them: from down the hill and low, so that it stands over them. Every place is asked how much of the rider one sees from
  // there, and how much of the avalanche, and the best is taken: somewhere between trees, stones and signs there is always one.
  flight(R) {
    const { world } = this, P = upright(R), gap = Math.max(R.slide?.gap ?? 0, 14), d = -P[2] - gap, X = world.lineX(d), up = Math.atan2(X - P[0], -gap - 16), cam = { pos: [0, 0, 0], dir: [0, 0, 1], up: [0, 1, 0], fov: 50 * DEG, cut: true };
    let most = -1e9, side = 1;
    for (const far of [5.2, 4.2, 3.2]) for (const a of [0.42, -0.42, 0.75, -0.75, 0.12, -0.12, 1.1, -1.1]) for (const h of [-1.2, -0.4, 0.5, 1.3]) {
      const y = up + a, sx = -Math.sin(y), cz = Math.cos(y), x = P[0] + sx * far, z = P[2] + cz * far, py = Math.max(P[1] + h, world.heightAt(x, z) + 0.55);
      let s = 4 * reach(world, P[0], P[1] + 1.2, P[2], sx, cz, far, py - P[1] - 1.2) / far + 2 * reach(world, P[0], P[1] + 0.5, P[2], sx, cz, far, py - P[1] - 0.5) / far - 0.5 * Math.abs(Math.abs(a) - 0.42) - 0.35 * Math.abs(py - P[1] + 0.6) - 0.25 * (5.2 - far);
      if (!this.open(x, z, 1.6)) s -= 0.8;
      const near = (gx, gz) => { const l = (gz - z) * -cz - (gx - x) * sx, o = Math.abs((gx - x) * cz - (gz - z) * sx); if (l > -0.5 && l < far + 1.5 && o < 1.2 + l) s -= 1.1 * (1 - l / (far + 4)); }; // a flag or a board large in the foreground
      for (const g of world.gates || []) if (Math.abs(g.d + z) < 9) { near(g.x - g.w / 2, -g.d); near(g.x + g.w / 2, -g.d); } for (const g of world.signs || []) if (Math.abs(g.z - z) < 9) near(g.x, g.z);
      for (const o of [-14, 0, 14]) { const wx = X + o, wy = world.heightAt(wx, -d) + 8; let free = 1; for (let i = 1; i < 8 && free; i++) if (world.heightAt(lerp(x, wx, i / 8), lerp(z, -d, i / 8)) > lerp(py, wy, i / 8)) free = 0; s += 0.5 * free; }
      if (s > most) { most = s; cam.pos = [x, py, z]; side = Math.sign(a); }
    }
    const [x, y, z] = cam.pos, dx = P[0] - x, dy = P[1] + 0.8 - y, dz = P[2] - z;
    aimAt(cam, Math.atan2(dx, -dz) - 0.24 * side, Math.atan2(dy, Math.hypot(dx, dz)) + 0.17, 0.03 * side);
    return cam;
  }
}
