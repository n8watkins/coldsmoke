// The fourth camera operator: for whoever looks round while they ride (F), for the moment the slope breaks above them, and for whoever the avalanche
// has let go of. Chase (camera.js) works on underneath as if nothing were, so that when they look ahead again everything is where it would have been.
import { SLIDE } from './avalanche.js';
import { aimAt } from './camera.js';
import { TREE } from './world.js';
import { clamp, damp, lerp, sat, smooth, wrapPi, DEG } from './math.js';

const CHEST = 0.95, LENS = 0.45, ROUND = 2.68; // the chest over the board; the room a lens needs around it; how far round from behind them it goes, radians
const LOOK = { far: 4.7, high: 0.95, fov: 58, quick: 15 }, BREAK = { far: 5.6, high: 0.8, fov: 52, quick: 10 }; // metres off, metres over the snow, degrees, and how quick it is about it

// How far from x, y, z a lens can go in one direction, at most `far` metres, before a slope, a trunk, a stone or a post stands in the way or it stands in one.
// up: how much higher it is by then. No garbage, for this is asked several times in every picture.
const Q = { x: 0, y: 0, z: 0, sx: 0, cz: 0, far: 0, up: 0, free: 0, D: null, rocks: null };
function stop(k, off, r) { if (off < r && k > 0.3) Q.free = Math.min(Q.free, k - Math.sqrt(r * r - off * off)); }
function beside(x, z, r) { const dx = x - Q.x, dz = z - Q.z, k = dx * Q.sx + dz * Q.cz; if (k > -r && k < Q.far + r) stop(k, Math.abs(dx * Q.cz - dz * Q.sx), r); }
function tree(i) {
  const o = i * 8, { D } = Q, top = D[o + 1] + D[o + 3] - Q.y; if (top < 0) return;
  beside(D[o], D[o + 2], LENS + 0.12 + 0.018 * D[o + 3] + (D[o + 5] === TREE.SNAG ? 0 : 0.09 * Math.min(top, 9))); // the lower boughs one may brush, but not stand in
}
function rock(i) { const o = i * 8, { rocks: D } = Q, r = D[o + 3], h = sat((Q.y - D[o + 1]) / (r * D[o + 6] || 1)); beside(D[o], D[o + 2], r * Math.sqrt(1 - h * h) + LENS); }
export function reach(world, x, y, z, sx, cz, far, up = 0) {
  Q.x = x; Q.y = y; Q.z = z; Q.sx = sx; Q.cz = cz; Q.far = Q.free = far; Q.up = up; Q.D = world.trees?.data; Q.rocks = world.rocks?.data;
  const mx = x + sx * far / 2, mz = z + cz * far / 2, { posts, signs, gates } = world;
  world.treesNear?.(mx, mz, far / 2 + 2.5, tree); world.rocksNear?.(mx, mz, far / 2 + 7, rock);
  if (posts) for (let i = 0; i < posts.length; i += 4) if (Math.abs(posts[i + 2] - mz) < far + 3) beside(posts[i], posts[i + 2], posts[i + 3] + LENS);
  if (signs) for (const s of signs) if (s.kind === 'fork' && Math.abs(s.z - mz) < far + 3) beside(s.x, s.z, 1.5); // the arrows on it are as wide as that
  if (gates) for (const g of gates) if (Math.abs(g.d + mz) < far + 3) { beside(g.x - g.w / 2, -g.d, 0.8); beside(g.x + g.w / 2, -g.d, 0.8); } // cloth between two sticks
  for (let k = 0.8; k < Q.free; k += 0.4) if (world.heightAt(x + sx * k, z + cz * k) > y + up * k / far - 0.2) { Q.free = k - 0.4; break; }
  return Math.max(0, Q.free);
}
// Which way the run goes at d, as a yaw.
const runs = (world, d, by = 22) => Math.atan((world.lineX(d + by) - world.lineX(d - by)) / (2 * by));
// Turn from the rider towards what else is to be seen, but keep them in the picture: they come to stand at a third.
const third = (off, half) => clamp(off * 0.6, -0.42 * half, 0.42 * half);

const AHEAD = [0, 0.17, 0.34]; // seconds
export class BackCam {
  k = 0; v = 0; hand = 1; tight = 0; soon = 4.5; high = 0; lift = 0; far = 4.5; base = 0; fresh = true;

  // Which side has more room, all the way they are going to go while they look.
  side(R, P, world, L, secs) {
    let best = this.hand, most = -1;
    for (const s of [this.hand, -this.hand]) {
      let sum = 0; for (let i = 0; i < 6; i++) {
        const t = secs * i / 5, x = P[0] + R.vel[0] * t, z = P[2] + R.vel[2] * t, y = i ? world.heightAt(x, z) + CHEST : P[1] + CHEST, a = this.base + s * (i ? ROUND : 1.5);
        sum += reach(world, x, y, z, -Math.sin(a), Math.cos(a), L.far, -0.6);
      }
      if (sum > most + 0.5) { most = sum; best = s; }
    }
    return best;
  }
  // cam: what Chase would show, changed in place. ask: { turned, broke, yaw, calm, aspect, dt } with the seconds of whoever looks, not of the ride,
  // for time all but stands still while it breaks. Returns how far round we are, 0 to 1.
  update(cam, R, P, world, ask, cut) {
    const { turned, broke, yaw, calm, aspect, dt } = ask, to = turned ? 1 : 0; if (broke && turned) this.broke = true; else if (!this.k) this.broke = false;
    if (!to && !this.k) { this.fresh = true; return 0; }
    const L = this.broke ? BREAK : LOOK, d = R.d ?? -P[2], along = runs(world, d), base = along + 0.35 * clamp(wrapPi(yaw - along), -1.2, 1.2), first = this.fresh || cut; // mostly the way the run goes: whoever swings from side to side does not swing the lens with them
    this.base = first ? base : this.base + wrapPi(base - this.base) * (1 - Math.exp(-3 * dt));
    if (first) { this.fresh = false; this.tight = this.lift = 0; this.hand = this.side(R, P, world, L, this.broke ? 0.8 : 1.2); }
    if (cut || calm) { if (this.k !== to) cam.cut = true; this.k = to; this.v = 0; if (!to) return 0; } // with less movement asked for one is simply there, and back again
    else for (let left = Math.min(dt, 0.1), w = turned ? L.quick : 14; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += (w * w * (to - this.k) - 2 * w * this.v) * h; this.k += this.v * h; }
    if (!to && this.k < 2e-3) { this.k = this.v = 0; this.fresh = true; return 0; }
    const k = sat(this.k), { pos, dir } = cam, air = R.mode === 'air', chest = P[1] + CHEST;

    // Straight in front of them there is always room, for that is where they are going. So the less there is beside that, the closer we keep to it.
    const { vel } = R, see = (a) => { // now and in a moment, so that it gives way before it has to
      let q = L.far; for (const t of AHEAD) { const x = P[0] + vel[0] * t, z = P[2] + vel[2] * t; q = Math.min(q, reach(world, x, t ? Math.max(chest + vel[1] * t, world.heightAt(x, z) + CHEST) : chest, z, -Math.sin(a), Math.cos(a), L.far + 0.4, this.high - CHEST)); } return q;
    };
    const room = see(this.base + this.hand * ROUND), tight = 1 - smooth(1.6, L.far, room); this.tight = first ? tight : damp(this.tight, tight, tight > this.tight ? 14 : 2, dt);
    const round = this.hand * lerp(ROUND, 3.05, this.tight), far = clamp(this.tight > 0.05 ? see(this.base + round) : room, 1.9, L.far); this.soon = first ? far : damp(this.soon, far, far < this.soon ? 26 : 4, dt); this.far = first ? far : damp(this.far, this.soon, this.soon < this.far ? 16 : 3, dt); // through two of them, so that it sets off gently
    // Round them, from where Chase is.
    const x0 = P[0] - pos[0], z0 = P[2] - pos[2], r0 = Math.hypot(x0, z0), a0 = Math.atan2(x0, -z0), y0 = pos[1] - P[1], turn = round + wrapPi(this.base - a0), a = a0 + k * turn, sx = -Math.sin(a), cz = Math.cos(a);
    let r = lerp(r0, this.far, k) * (1 - 0.3 * Math.sin(Math.PI * k)); if (k < 0.98) r = lerp(r, Math.max(Math.min(r, reach(world, P[0], chest, P[2], sx, cz, r, lerp(y0, this.high, k) - CHEST)), Math.min(r, 1.1)), smooth(0, 0.12, k)); // past their shoulder, close enough to miss the trees there, but where it starts and ends is no business of ours
    const x = P[0] + sx * r, z = P[2] + cz * r, snow = world.heightAt(x, z), high = clamp(snow + L.high - P[1], -2.2, 3), want = air ? Math.max(high, lerp(high, -0.1, sat(R.height / 2))) : high;
    this.high = first ? want : damp(this.high, want, 8, dt);
    let y = P[1] + lerp(y0, this.high, k), need = 0;
    for (let i = 1; i <= 5; i++) { const q = i / 6, over = world.heightAt(lerp(x, P[0], q), lerp(z, P[2], q)) + 0.3 - lerp(y, chest, q); if (over > 0) need = Math.max(need, over / (1 - q)); } // a lip between us: over it
    this.lift = Math.max(need, first ? 0 : damp(this.lift, need, 4, dt)); y = Math.max(y + this.lift * k, snow + 0.55);

    // Where they are from here, and what they look round for: where it broke, or how high it stands behind them, or only the way they have come.
    const S = R.slide, on = !!S?.on, up = on ? (this.broke ? S.edge : clamp(S.d, d - 70, d - 6)) : d - 40, ux = world.lineX(up), tall = on && !this.broke ? 11 * S.big : 1.5;
    const dx = P[0] - x, dz = P[2] - z, flat = Math.hypot(dx, dz) || 1, there = Math.atan2(dx, -dz), e = Math.atan2(chest - y, flat), wide = lerp(cam.fov, L.fov * DEG, k), half = Math.tan(wide / 2), across = Math.atan(half * aspect);
    const off = third(wrapPi(Math.atan2(ux - x, z + up) - there), across), top = Math.atan2(world.heightAt(ux, -up) + tall - y, Math.hypot(ux - x, up + z));
    const tilt = clamp(top - Math.atan(0.74 * half), e + Math.atan(0.36 * half), e + Math.atan(0.60 * half));
    this.off = first ? off : damp(this.off, off, 6, dt); this.tilt = first ? tilt - e : damp(this.tilt, tilt - e, 6, dt);
    const was = wrapPi(Math.atan2(dir[0], -dir[2]) - a0), e0 = Math.atan2(chest - pos[1], r0), nod = Math.asin(clamp(dir[1], -1, 1)) - e0;
    pos[0] = x; pos[1] = y; pos[2] = z; cam.fov = wide;
    aimAt(cam, there + lerp(was, this.off + ask.shake[0], k), clamp(e + lerp(nod, this.tilt + ask.shake[1], k), -58 * DEG, 50 * DEG), ask.roll * (1 - k) + ask.shake[2] * k);
    return k;
  }

  // They sit in what it left behind. Low, close behind one shoulder, and we look after it down the valley with them. A little closer all the while.
  sitting(cam, R, world, ask, cut) {
    const { calm, aspect, dt } = ask, P = R.pos, d = R.d ?? -P[2], S = R.slide, HEAD = 0.55, N = R.n, up = Math.hypot(N[0], N[2]) || 1, by = 0.55 * smooth(0.02, 0.1, up) / up, hx = P[0] - N[0] * by, hz = P[2] - N[2] * by; // up the hill from the board is where they sit, as in rubble()
    if (cut || !this.seat) {
      const way = Math.atan2(world.lineX(d + 60) - P[0], 60); let most = -1e9;
      for (const s of [1, -1]) for (const o of [0.42, 0.75, 0.2, 1.1]) for (const high of [0.85, 1.4, 2.1]) {
        const a = way + s * o, x = hx - Math.sin(a) * 2.5, z = hz + Math.cos(a) * 2.5, y = world.heightAt(x, z) + high, l = 26, ahead = P[1] + 2.4 - y, dx = world.lineX(d + 60) - x, m = Math.hypot(dx, d + 60 + z);
        const near = reach(world, hx, P[1] + HEAD, hz, -Math.sin(a), Math.cos(a), 2.7, y - P[1] - HEAD), view = reach(world, x, y, z, dx / m, -(d + 60 + z) / m, l, world.heightAt(P[0] + Math.sin(way) * l, P[2] - Math.cos(way) * l) + 1.5 - y);
        const score = Math.min(near, 2.5) * 4 + Math.min(view, l) * 0.12 - Math.abs(o - 0.42) - 1.1 * (high - 0.85); if (score > most) { most = score; this.seat = { way, a: s * o, high, t: 0, y: null, off: null }; }
      }
    }
    const C = this.seat; C.t += dt; const a = C.way + C.a, r = (calm ? 2.5 : 2.62 - 0.4 * smooth(0, 6, C.t)) + Math.max(0, 1 - aspect), x = hx - Math.sin(a) * r, z = hz + Math.cos(a) * r, snow = world.heightAt(x, z), y = Math.max(snow + C.high, P[1] + 0.5);
    const half = Math.tan(24 * DEG), across = Math.atan(half * aspect), side = clamp(across - 0.2, 0.02, 0.44 * across), dx = hx - x, dz = hz - z, there = Math.atan2(dx, -dz), e = Math.atan2(P[1] + HEAD - y, Math.hypot(dx, dz));
    const at = clamp(S.d, d + 25, d + 160), ax = world.lineX(at), off = clamp(wrapPi(Math.atan2(ax - x, z + at) - there), -side, side), top = Math.atan2(world.heightAt(ax, -at) + 3 - y, Math.hypot(ax - x, at + z));
    const tilt = clamp(top - Math.atan(0.12 * half), e + Math.atan(0.14 * half), e + Math.atan(0.44 * half));
    C.off = C.off === null ? off : damp(C.off, off, 1.5, dt); C.tilt = C.tilt === undefined ? tilt : damp(C.tilt, tilt, 1.5, dt);
    cam.pos[0] = x; cam.pos[1] = y; cam.pos[2] = z; cam.fov = 48 * DEG; cam.cut = cut; aimAt(cam, there + C.off + ask.shake[0], C.tilt + ask.shake[1], ask.shake[2]);
    return cam;
  }
}
// Does it have them, and has it put them down?
export const seated = (R) => R.slide?.took >= SLIDE.sit && !!R.rest;
