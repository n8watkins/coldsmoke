// The rider standing in front of you while you choose what to wear: where on the hill, how they are lit, which side they show and how close
// you get. The real rider in the real picture; the only thing made for the occasion is the state they stand in.
//
//   m.set(world, sun, sunAt)   finds a place on this mountain, in this light. `sun` points at whatever lights it, sunAt(x, z) says how much of it gets there.
//   m.show(row)         somebody is choosing something of that row of looks.js: turn that side round, come as close as it takes
//   m.act(joy)          have them do that celebration. The place is kept clear for it.
//   m.turn(by)          turned by hand, in radians. Left alone they turn slowly by themselves, unless m.calm.
//   m.update(dt)        moves m.R on and returns the camera. m.frame: the space the menu leaves free, see UI.opening. m.aspect: of the picture.
import { CLOUD } from './chain.js';
import { aimAt } from './camera.js';
import { blankState } from './physics.js';
import { joyOf, lasts } from './party.js';
import { clamp, damp, smooth, wrapPi, qaxis, qmul, qrot, qframe, norm, DEG } from './math.js';

const Y = [0, 1, 0], X = [1, 0, 0], { sin, cos, PI, hypot, atan2 } = Math;
const LENS = 26 * DEG, AWAY = 0.62; // a long lens flatters; how far round from the sun the camera stands
// For each row: which way they face (0 looks at you, to the right of it is positive), how much of them fills the free space (metres, up and
// across), how high above the snow its middle is, whether they tip the board up to show what is on it, how much higher than usual
// the lens is, and how far behind them the middle of the picture lies.
const VIEWS = {
  all: [0.45, 2.25, 1.5, 0.92], cut: [0.35, 1.5, 1.25, 1.18], main: [0.35, 1.6, 1.3, 1.12], second: [0.35, 1.6, 1.3, 1.12], head: [0.5, 0.82, 0.8, 1.60], hat: [0.75, 0.82, 0.8, 1.60], lens: [0.3, 0.72, 0.75, 1.60],
  pants: [0.5, 1.6, 1.4, 0.70], hands: [0.45, 1.75, 1.4, 0.80], deck: [0, 1.55, 1.8, 0.50, 1], way: [0, 1.55, 1.8, 0.50, 1], back: [2.55, 1.75, 1.4, 1.08], trail: [0.7, 2.6, 2.6, 0.85], joy: [0.15, 2.9, 2.5, 1.05],
  down: [-1.0, 1.7, 2.5, 0.20, 0, 4.2, 0.8], // for whoever lies in the snow: from the front there is a board in the way
};

// On skis: two narrow tops instead of a wide one, so they are seen from higher up; poles that reach far above the head; and who lies in the
// snow has both skis across in front of them.
const ON_SKIS = { deck: [0, 1.35, 1.95, 0.30, 1, 1.5], way: [0, 1.35, 1.95, 0.30, 1, 1.5], joy: [0.15, 3.6, 2.7, 1.45], down: [-1.5, 1.8, 2.7, 0.16, 0, 5.6, 0.75] };

export class Mirror {
  constructor() {
    this.cam = { pos: [0, 0, 0], dir: [0, 0, -1], up: [0, 1, 0], fov: LENS, cut: true };
    this.R = blankState(); this.frame = [0, 0, 1]; this.aspect = 1.78; this.world = null; this.fresh = true; this.at = [0, 0, 0]; this.dist = 8; this.show('all');
  }
  set(world, sun, sunAt = null) {
    this.world = world; this.sun = sun; const az = atan2(sun[0], sun[2]), posts = [...(world.posts || []), ...(world.gates || []).flatMap((g) => [-1, 1].flatMap((s) => [g.x + s * g.w / 2 * g.nx, g.y, g.z + s * g.w / 2 * g.nz, 0.9]))], lamps = world.plan.lamps || []; let best = -1e9;
    const lit = (d, x, z) => { let k = 0; for (const l of lamps) k += Math.max(0, 1 - hypot(l.d - d, world.lineX(l.d) + l.u - x) / 40); return k * 14; }; // right under a floodlight everything is white
    const top = world.plan.cloud?.above ? CLOUD.open : 26; // out of any cloud
    // Below whatever stands about at the start: level snow with room all round, nothing between it and the camera, and something far off behind.
    for (let i = 0; i < 168; i++) {
      const d = top + (i % 24) * 5, side = ((i / 24 | 0) - 3) * 3.5, x = world.lineX(d) + side, z = -d, y = world.heightAt(x, z);
      const n = norm([world.heightAt(x - 1, z) - world.heightAt(x + 1, z), 2, world.heightAt(x, z - 1) - world.heightAt(x, z + 1)]); let free = 9; world.treesNear(x, z, 9, (t, q) => { free = Math.min(free, Math.sqrt(q)); });
      for (let p = 0; p < posts.length; p += 4) free = Math.min(free, hypot(posts[p] - x, posts[p + 2] - z) - posts[p + 3]);
      if (world.deckAt && world.deckAt(x, z) > y - 0.5) continue;
      let light = sunAt ? sunAt(x, z) : 1; const flat = hypot(sun[0], sun[2]) || 1e-3, T = world.trees.data; // the tops of the trees between them and the sun
      for (let u = 4; u < 90 && light > 0.05; u += 3.5) { const top = y + 1 + u * sun[1] / flat; world.treesNear(x + sun[0] / flat * u, z + sun[2] / flat * u, 2.4, (t) => { if (T[t + 1] + T[t + 3] > top) light *= 0.45; }); }
      for (const s of [1, -1]) {
        const a = az + s * AWAY, D = 14; let clear = 0; const ux = sin(a), uz = cos(a);
        for (let p = 0; p < posts.length; p += 4) { const px = posts[p] - x, pz = posts[p + 2] - z, on = px * ux + pz * uz; if (on > 0 && on < D + 1 && Math.abs(px * uz - pz * ux) < 1.4 + on * 0.16 + posts[p + 3]) clear -= 12; } // nothing stands in the picture
        for (let k = 1; k <= 8; k++) { const u = k / 8, h = y + 1 - world.heightAt(x + sin(a) * D * u, z + cos(a) * D * u); clear += clamp(h, -2, 1.2); world.treesNear(x + sin(a) * D * u, z + cos(a) * D * u, 2, () => { clear -= 3; }); }
        const drop = y - world.heightAt(x - sin(a) * 40, z - cos(a) * 40); // the ground falls away behind them: sky and mountains, not a wall of snow
        const score = n[1] * 30 - Math.max(0, 0.965 - n[1]) * 200 + Math.min(free, 7) * 0.8 + clear + clamp(drop, -14, 10) * 0.35 - d * 0.03 + light * 14 - lit(d, x, z) - (free < 2.4 ? 20 : 0);
        if (score > best) { best = score; this.clear = clear; this.spot = [x, y, z]; this.n = n; this.az = a; }
      }
    }
    this.enter();
  }
  // Starts over: standing, seen as a whole.
  enter() { this.fresh = true; this.yaw = 0; this.spin = 0; this.idle = 9; this.tip = 0; this.sway = 0; this.t = -1; this.show('all'); Object.assign(this.R, { mode: 'ready', t: 0, speed: 0, joy: 'cheer', yay: -1, wave: 0 }); }
  show(row) { this.view = this.of(row); this.row = row; this.want = this.view[0]; this.idle = 0; if (row !== 'joy') this.t = -1; }
  of(row) { return (this.R.gear === 'ski' && ON_SKIS[row]) || VIEWS[row] || VIEWS.all; }
  // On something else all of a sudden: the same side of it.
  shoe() { const { t } = this; if (t >= 0) this.act(this.R.joy); else this.show(this.row); }
  act(joy) { this.show('joy'); if (joyOf(joy).down) { this.view = this.of('down'); this.want = this.view[0]; } this.R.joy = joy; this.t = 0; }
  // By night somebody holds a lamp for them, from beside the camera, or there would be no colours to choose.
  get lamp() {
    const a = this.az + 0.55, L = this.light ||= { pos: [0, 0, 0], dir: [0, 0, 0], power: 0.62 }, s = this.spot; L.pos[0] = s[0] + sin(a) * 4.2; L.pos[1] = s[1] + 2.9; L.pos[2] = s[2] + cos(a) * 4.2;
    for (let i = 0; i < 3; i++) L.dir[i] = s[i] + (i === 1 ? 0.95 : 0) - L.pos[i]; const n = hypot(L.dir[0], L.dir[1], L.dir[2]); for (let i = 0; i < 3; i++) L.dir[i] /= n; return L;
  }
  turn(by) { this.yaw += by; this.spin = clamp(by * 30, -5, 5); this.want = null; this.idle = 0; }

  update(dt) {
    const { R, cam, view, world, spot, frame } = this, k = this.fresh ? 1 : 0, ease = (a, b, r) => (k ? b : damp(a, b, r, dt)); this.idle += dt; R.time += dt; R.t += dt;
    const busy = this.t >= 0;
    if (busy && (this.t += dt) > lasts(R.joy) + 0.9) this.t = this.idle > 40 ? -1 : 0; // again, for as long as somebody is choosing
    if (busy !== (R.mode === 'finish') || (busy && this.t < dt * 1.5)) { R.mode = busy ? 'finish' : 'ready'; R.t = busy ? 0.9 : 0; }
    R.yay = busy && this.t <= lasts(R.joy) ? this.t : -1; if (R.joy === 'cheer' && busy) R.t = this.t + 0.9;
    // To the side that is asked for, and round and round once nobody asks for any.
    if (this.want !== null) { const off = wrapPi(this.want - this.yaw); this.spin = ease(this.spin, clamp(off * 4, -4, 4), 9); if (Math.abs(off) < 0.02 && this.idle > (view[4] ? 6 : 3.5) && !busy) this.want = null; }
    else this.spin = ease(this.spin, view[4] || busy || this.calm || this.idle < 1.2 ? 0 : 0.42, this.idle < 1.2 ? 3 : 0.8);
    if (view[4] && this.want === null && this.idle > 5) this.want = view[0]; // the board comes back to where it is seen best
    if (k) this.yaw = this.want ?? 0; else this.yaw += this.spin * dt;
    // Heels up, on the toe edge, so that the picture on the board faces you, rocking a little so that the light runs along it.
    this.tip = ease(this.tip, view[4] && !busy ? 1 : 0, 5); const rock = this.calm ? 0 : 1, tip = this.tip * (0.50 + 0.05 * rock * sin(R.time * 1.3)), n = this.n;
    const face = this.az + this.yaw + (this.tip > 0.5 ? 0.10 * rock * sin(R.time * 0.7) : 0), ski = R.gear === 'ski', side = ski ? this.tip * PI / 2 : PI / 2; // on a board they stand sideways and the chest looks over the toe edge, on skis along them, but side on to show the skis
    let q = qframe(n, [sin(face + side), 0, cos(face + side)]);
    if (ski) R.show = this.tip * (1 + 0.10 * rock * sin(R.time * 1.3)); else if (tip > 0.001) q = qmul(q, qaxis(X, tip)); // skis roll by themselves, see skipose.js
    R.q = q; R.n = n; R.edge = ski ? 0 : 0.5 * this.tip; R.toe = R.edge; R.vel[0] = R.vel[1] = R.vel[2] = 0; R.height = 0; R.groundY = spot[1]; R.d = -spot[2];
    const lift = ski ? 0 : sin(tip) * 0.13; R.pos[0] = spot[0]; R.pos[1] = spot[1] + lift; R.pos[2] = spot[2];

    const half = LENS / 2, free = clamp(frame[2] || 1, 0.25, 1), across = Math.max(0.35, (1 - Math.abs(frame[0])) * this.aspect) * 0.94; // what the menu leaves, in half-screens: up it is `free`
    const D = clamp(Math.max(view[1] / 2 / (Math.tan(half) * free * 0.9), view[2] / 2 / (Math.tan(half) * across)), 2.2, 26); this.D = ease(this.D, D, 3.2);
    this.high = ease(this.high, view[3], 3.2); this.over = ease(this.over, view[5] || 0, 3.2); this.behind = ease(this.behind, view[6] || 0, 3.2);
    const a = this.az, sx = spot[0] - sin(face) * this.behind, sz = spot[2] - cos(face) * this.behind, x = sx + sin(a) * this.D, z = sz + cos(a) * this.D, y = Math.max(spot[1] + this.high * 0.9 + 0.1 + this.tip * 1.1 + this.over, world.heightAt(x, z) + 0.45); cam.pos[0] = x; cam.pos[1] = y; cam.pos[2] = z;
    for (let i = 0; i < 2; i++) this.at[i] = ease(this.at[i], frame[i], 6);
    const dy = spot[1] + this.high - y, dist = hypot(this.D, dy); this.dist = dist;
    aimAt(cam, atan2(sx - x, z - sz) - Math.atan(this.at[0] * Math.tan(half) * this.aspect), Math.asin(dy / dist) - Math.atan(this.at[1] * Math.tan(half)), 0);
    cam.fov = LENS; cam.cut = this.fresh;
    // They look at you as long as they do not have to turn their head right round for it.
    const see = busy ? null : (this.eye ||= [0, 0, 0]); if (see) { see[0] = x; see[1] = y; see[2] = z; } R.look = see && Math.abs(wrapPi(this.yaw)) < 1.5 ? see : null;
    this.fresh = false; return cam;
  }
}
