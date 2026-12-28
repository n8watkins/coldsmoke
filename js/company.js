// The other riders on the hill who nobody steers: each has a body of their own (Physics), a bot to ride it (Autopilot) and a character.
// others.js draws them. This says who comes along, where they are set down, and how they behave towards the player and each other.
//
// There are only a few of them, and a run is long, so they are cast afresh as it goes: whoever has been left behind or has got too far
// ahead leaves the hill and comes back somewhere else, and neither may happen where the player can see it (see `sees`).
// Nothing they do reaches the player's score, sound or camera: their buses have nobody listening.
import { Physics } from './physics.js';
import { Autopilot } from './autopilot.js';
import { OUTFITS } from './rider.js';
import { Bus } from './bus.js';
import { clamp, damp, sign, smooth, rng } from './math.js';
import { atOnce } from './slices.js';

const MOST = { low: 2, medium: 3, high: 4 };
const SEEN = 420;            // metres: beyond it nobody is drawn, see FAR in others.js
const MARGIN = 0.2;          // radians outside the picture that still count as in it: the camera may be turning
const LATE = 48, EARLY = 360; // metres behind and ahead of the player at which somebody is done here
const APART = 5.2;           // metres they mean to leave between themselves and the player when one of the two goes by
const THROWS = 6.5;         // how fast two have to meet, m/s, before both go down
const WAVES = 34, AFAR = 74; // metres from which somebody waiting looks up and waves; an upright phone has lost sight of them long before the first
const REST = ['sit', 'kneel', 'sit', 'stand'];
const STILL = { steer: 0, pitch: 0, jump: false, grab: null, boost: false };

// Clothes: one of the outfits in the wardrobe, dyed. They are mostly seen from behind and against dark trees, so helmet and pack are bright.
const dye = (i, o) => ({ ...OUTFITS[i % OUTFITS.length], ...o });

// pace, swing, tricks, skill, nerve: see Autopilot. lane: metres off the line everybody takes. falls: seconds between two tumbles, about.
// rests: how fond they are of sitting beside the run. gear: on skis, if it says so.
export const CAST = [
  { id: 'cruiser', pace: 13, swing: [7, 54], tricks: false, skill: 1, lane: 6, rests: 0.6,
    outfit: dye(0, { cut: 1, main: '#d8232f', second: '#f7f1e6', accent: '#1c1f27', pant: '#23272f', pant2: '#15181d', shell: '#f7f1e6', shell2: '#d8232f', neck: '#1c1f27', pack: '#f7f1e6', pack2: '#d8232f', mitt: '#1f2228', palm: '#5b4632', boot: '#2a2d34', boot2: '#d8232f', ink: '#1c1f27', board: ['#f7f1e6', '#d8232f', '#8e1420', '#1c1f27', '#f7f1e6'] }) },
  { id: 'racer', gear: 'ski', pace: Infinity, swing: null, tricks: true, skill: 1, nerve: 1, lane: 0, rests: 0.1,
    outfit: dye(2, { cut: 2, main: '#f4f6f8', second: '#1766d8', accent: '#ff7a1a', pant: '#1a2c52', pant2: '#101b33', shell: '#1766d8', shell2: '#ff7a1a', neck: '#ff7a1a', pack: '#ff7a1a', pack2: '#1a2c52', mitt: '#1766d8', palm: '#101b33', boot: '#f4f6f8', boot2: '#1766d8', ink: '#101b33', board: ['#1766d8', '#f4f6f8', '#9fb6d6', '#ff7a1a', '#f4f6f8'] }) },
  { id: 'learner', pace: 10.5, swing: [5, 36], tricks: false, skill: 0.3, lane: -7, falls: 16, rests: 0.7,
    outfit: dye(1, { cut: 0, main: '#ffc21f', second: '#ffffff', accent: '#2b8fd6', pant: '#2b8fd6', pant2: '#1d6aa3', shell: '#ffffff', shell2: '#ffc21f', neck: '#2b8fd6', pack: '#ff6f4d', pack2: '#ffffff', mitt: '#2b8fd6', palm: '#1d4f7a', boot: '#e9e6df', boot2: '#2b8fd6', ink: '#1d4f7a', board: ['#8fd3f5', '#ffc21f', '#ff6f4d', '#2b8fd6', '#ffffff'] }) },
  { id: 'park', pace: 21, swing: [4, 62], tricks: true, skill: 0.9, nerve: 1, lane: 0, rests: 0.35,
    outfit: dye(3, { cut: 3, main: '#0aa36f', second: '#1a1c22', accent: '#f5f03a', pant: '#8a8f98', pant2: '#5c6068', shell: '#f5f03a', shell2: '#1a1c22', neck: '#f5f03a', pack: '#f5f03a', pack2: '#1a1c22', mitt: '#1a1c22', palm: '#4a4d55', boot: '#1a1c22', boot2: '#f5f03a', ink: '#1a1c22', board: ['#f5f03a', '#0aa36f', '#067a53', '#1a1c22', '#f5f03a'] }) },
  { id: 'elder', gear: 'ski', pace: 17, swing: [9, 86], tricks: false, skill: 1, lane: 4, rests: 0.5,
    outfit: dye(1, { cut: 1, main: '#0fb3b8', second: '#fff3d6', accent: '#ff7d3b', pant: '#2e3a4d', pant2: '#1f2836', shell: '#ff7d3b', shell2: '#fff3d6', neck: '#e7dcc6', pack: '#ffb13d', pack2: '#e7dcc6', mitt: '#8a6a45', palm: '#5b4632', boot: '#6b533a', boot2: '#2e3a4d', ink: '#1f2836', board: ['#e7dcc6', '#8c2f39', '#6a7f9a', '#2e3a4d', '#e7dcc6'] }) },
  { id: 'chancer', gear: 'ski', pace: 25, swing: [3, 70], tricks: true, skill: 0.35, nerve: 0.8, lane: 0, falls: 40, rests: 0.2,
    outfit: dye(3, { cut: 0, main: '#ff5fa2', second: '#ffe9f1', accent: '#38c6d9', pant: '#38405c', pant2: '#262c42', shell: '#38c6d9', shell2: '#ffffff', neck: '#ffffff', pack: '#ffffff', pack2: '#ff5fa2', mitt: '#38c6d9', palm: '#262c42', boot: '#ffffff', boot2: '#ff5fa2', ink: '#262c42', board: ['#ffd1e3', '#ff5fa2', '#38c6d9', '#38405c', '#ffffff'] }) },
];
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const alike = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 105; };

export class Company {
  // wanted: () => false while friends are on the hill: then nobody is cast.
  // others: who draws them. quality: how many the device can take. wears: () => what the player has on, so that nobody turns up in the same.
  constructor(others, { quality = 'high', wears = () => 0, wanted = () => true } = {}) {
    this.others = others; this.most = MOST[quality] ?? 4; this.wears = wears; this.wanted = wanted; this.mates = []; this.turn = 0;
    this.eye = { pos: [0, 0, 0], dir: [0, 0, -1] }; this.P = { x: 0, y: 0, d: 0, vx: 0, vd: 0, air: 0, big: 0 }; this.tempo = 18; this.last = 0; this.cone = 0.5; this.hails = WAVES;
    this.clear = Infinity; // as far as the air lets one see: not far in a cloud, see endless.js
  }

  setWorld(world, level) {
    this.world = world; this.level = level; this.shy = !!level?.lessons; this.turn = 0; this.waits = null;
    for (const m of this.mates) this.others.remove(m.id);
    this.mates.length = 0;
    this.dressed = this.wears();
    const many = this.wanted() ? Math.min(level?.company || 0, this.most) : 0; if (!many) return;
    for (const c of this.pick(many)) {
      const n = this.mates.length, side = n % 2 ? -1 : 1, off = side * (6 + n * 1.7);
      const mine = this.theirs(world, off), ph = new Physics(mine, new Bus()), m = { id: 'bot-' + c.id, c, ph, R: ph.state, pilot: new Autopilot(mine, { ...c, seed: n + 1 }), off, act: 'off', t: 0, met: false, side, lane: c.lane, ideas: 0, rest: 0, fall: 0, hail: 0, joy: 0, along: 0, wait: 0, rested: 0, tired: 0, role: '', look: [0, 0, 0] };
      ph.respawn = () => this.down(m); // picks themselves up where they lie, rather than being put back on the line
      m.person = this.others.add({ id: m.id, outfit: c.outfit, R: m.R, throws: THROWS, hit: (by, into, thrown) => this.bumped(m, by, into, thrown) });
      m.R.gear = c.gear || 'board';
      ph.self = m.pilot.self = m.person.mover; m.person.shown = false;
      this.mates.push(m);
    }
    this.waits = this.places();
  }
  // The mountain as one of them knows it: they pull up beside the player at the bottom, not in the same spot. In a cloud nobody pulls up.
  theirs(world, off) {
    const { marks: { finish }, cloud } = world.plan;
    return Object.assign(Object.create(world), cloud?.below ? {} : { lineX: (d) => world.lineX(d) + (d > finish - 40 ? off * smooth(finish - 40, finish + 25, d) : 0) });
  }
  // The run goes on to another mountain. What they have to know about it takes a while: raising() finds it out in slices, and take() goes there.
  // Whoever is close to the player comes along, by x, y and z, also somebody just getting up. The others are gone, which nobody sees in a cloud, and come back in later.
  *raising(world) {
    const pilots = []; for (const [n, m] of this.mates.entries()) pilots.push(yield* Autopilot.rising(this.theirs(world, m.off), { ...m.c, seed: n + 1 }));
    return { world, pilots, waits: yield* this.placing(world) };
  }
  take({ world, pilots, waits }, by) {
    this.mates.forEach((m, n) => { const { self, lane, calm, every, pace, steer, stickX, stickY, was } = m.pilot; m.pilot = Object.assign(pilots[n], { self, lane, calm, every, pace, steer, stickX, stickY, was }); });
    this.world = world; this.waits = waits; this.along(by);
  }
  // Also when the same cloud goes on because the next mountain is not there yet, see chain.js.
  along(by) {
    const { P } = this;
    this.mates.forEach((m, n) => {
      const { ph, R, pilot } = m, near = m.act !== 'off' && Math.abs(R.d - P.d - 13) < 27 && Math.abs(R.pos[0] - P.x) < 30;
      if (near) { ph.carry(pilot.world, by); m.person.rider.pose.shift(by); pilot.lastD = R.d; } else { if (ph.world !== pilot.world) ph.settle(pilot.world); if (m.act !== 'off') this.off(m, 1 + n); }
    });
    P.x += by.x; P.y += by.y; P.d -= by.z;
  }
  // Always somebody slow to catch and somebody fast to be passed by, and nobody dressed like the player.
  pick(many) {
    const r = rng(this.world.plan.seed * 13 + 3), o = this.wears(), main = (typeof o === 'object' ? o : OUTFITS[o % OUTFITS.length])?.main || '#000000';
    const deck = CAST.filter((c) => !alike(c.outfit.main, main)); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const out = []; for (let i = 0; out.length < Math.min(many, deck.length); i++) { const fast = i % 2 === 1, k = deck.findIndex((c) => !out.includes(c) && c.pace > 20 === fast); out.push(k < 0 ? deck.find((c) => !out.includes(c)) : deck[k]); }
    return out;
  }

  // Where one can sit beside the run: off the line, on snow that is not too steep, with nothing solid about, and nowhere near where jumps start or end.
  places() { return atOnce(this.placing(this.world)); }
  *placing(w) {
    const { plan } = w, { at } = plan, { finish, mega } = plan.marks, out = [], r = rng(plan.seed + 77);
    const busy = [...w.kickers.map((k) => [-k.z - 25, -k.z + 75 + (k.mega ? 60 : 0)]), ...w.rails.map((q) => [-q.pts[2] - 12, -q.pts[q.pts.length - 1] + 14]), ...plan.lips.map((l) => [l.d - 6, l.d + 26]), ...plan.cliffs.map((c) => [c.d - 12, c.d + 48])];
    if (plan.gap) busy.push([mega - 120, plan.gap.d1 + 60]);
    if (plan.superpipe) { busy.push([plan.superpipe.top - 10, plan.superpipe.d1]); out.push(...plan.perches); } // nobody sits at the foot of a wall: they watch from the deck
    for (let d = 12; d < finish - 50; d += 9) {
      yield; if (busy.some(([a, b]) => d > a && d < b)) continue;
      const W = at(plan.W, d), s = r.sign();
      for (const k of [s, -s]) {
        const line = w.lineX(d), c = at(plan.cx, d), x = clamp(line + k * (this.shy ? r.range(11, 15) : r.range(7.5, 12)), c - W + 2.5, c + W - 2.5), off = Math.abs(x - line); if (off < 6 || !this.free(x, d, 2.6, w)) continue;
        const rise = w.heightAt(x, -d + 1.5) - w.heightAt(x, -d - 1.5), tilt = Math.abs(w.heightAt(x + 1.5, -d) - w.heightAt(x - 1.5, -d)); if (rise / 3 > 0.75 || tilt / 3 > 0.45) continue;
        out.push({ d, x }); break;
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }
  free(x, d, r, w = this.world) {
    let ok = w.deckAt(x, -d) < 0;
    w.treesNear(x, -d, r, () => { ok = false; }); w.rocksNear(x, -d, r + 3, (i, q) => { if (Math.sqrt(q) < w.rocks.data[i * 8 + 3] + r) ok = false; });
    const P = w.posts; for (let i = 0; ok && i < P.length; i += 4) if (Math.hypot(P[i] - x, P[i + 2] + d) < P[i + 3] + r) ok = false;
    return ok;
  }

  // ---- What the player can see -----------------------------------------------------------------------------
  // Of somebody standing at x, z: outside the picture, too far off or behind a rise, they are out of sight. What trees hide counts as seen.
  sees(x, z) {
    const { pos: E, dir: D } = this.eye, y = this.world.heightAt(x, z) + 2.1, dx = x - E[0], dy = y - E[1], dz = z - E[2], l = Math.hypot(dx, dy, dz);
    if (l > Math.min(SEEN, this.clear)) return false;
    if (l < 14) return true;
    if ((dx * D[0] + dy * D[1] + dz * D[2]) / l < this.cone) return false;
    const n = Math.min(60, Math.ceil(l / 4));
    for (let i = 1; i < n; i++) { const t = i / n; if (this.world.heightAt(E[0] + dx * t, E[2] + dz * t) > E[1] + dy * t + 0.25) return false; }
    return true;
  }
  watch(R, game) {
    const { eye, P } = this, cam = game?.cam, sp = Math.hypot(R.vel[0], R.vel[2]);
    this.hails = cam && game.w < game.h ? AFAR : WAVES;
    if (cam) {
      for (let i = 0; i < 3; i++) { eye.pos[i] = cam.pos[i]; eye.dir[i] = cam.dir[i]; }
      this.cone = Math.cos(Math.min(1.5, Math.max(1.05, Math.atan(Math.tan((cam.fov || 1) / 2) * Math.hypot(1, game.w / game.h || 1.78)) + MARGIN))); // out to the corners, at whatever shape the picture has
    }
    else { // no camera yet, or a test: from behind and above, the way they are going
      const k = sp > 1.5 ? 1 / sp : 0, fx = k ? R.vel[0] * k : 0, fz = k ? R.vel[2] * k : -1, l = Math.hypot(1, 0.3);
      eye.dir[0] = fx / l; eye.dir[1] = -0.3 / l; eye.dir[2] = fz / l; eye.pos[0] = R.pos[0] - fx * 6; eye.pos[1] = R.pos[1] + 2.6; eye.pos[2] = R.pos[2] - fz * 6;
    }
    P.x = R.pos[0]; P.y = R.pos[1]; P.d = -R.pos[2]; P.vx = R.vel[0]; P.vd = -R.vel[2];
  }

  // ---- Coming and going -------------------------------------------------------------------------------------
  // Somebody has set off, or the picture has cut elsewhere: spread out down the run from there.
  reset(R) {
    if (!this.world) return;
    if (this.dressed !== this.wears()) this.setWorld(this.world, this.level); // the player may have changed clothes
    this.watch(R); this.tempo = 20; this.last = 0; this.P.air = this.P.big = 0; this.turn++;
    this.r = rng(this.world.plan.seed * 7 + this.turn * 101);
    this.mates.forEach((m, i) => { m.act = 'off'; m.met = false; m.wait = m.along = m.way = m.duck = m.rested = m.tired = m.joy = m.hail = 0; m.wayFor = null; m.person.shown = false; m.R.wave = m.R.cheer = 0; m.R.look = null; });
    // The picture is new, so nobody can tell who was there a moment ago.
    const from = this.P.d; let d = from + (this.shy ? 60 : 55);
    this.mates.forEach((m, i) => {
      if (this.shy ? true : m.c.rests > this.r() * 1.3) this.sitDown(m, d, d + 130) || this.setOff(m, d + 20, m.c.lane);
      else this.setOff(m, d, m.c.lane);
      d += 95 + this.r() * 45;
    });
  }
  // Where the closest of them is within `far` metres, for somebody to look at. Null when there is nobody.
  near(R, far) { let best = null, d = far; for (const m of this.mates) if (m.act !== 'off') { const q = Math.hypot(m.R.pos[0] - R.pos[0], m.R.pos[2] - R.pos[2]); if (q < d) { d = q; best = m.R.pos; } } return best; }
  // The player waves: whoever is near enough to see it waves back, one after the other.
  greeted() { let n = 0; for (const m of this.mates) if (m.act !== 'off' && m.R.mode !== 'crash' && Math.hypot(m.R.pos[0] - this.P.x, m.R.d - this.P.d) < 45) m.hail = 2.2 + 0.35 * n++; return n; }
  off(m, wait) { m.act = 'off'; m.wait = wait; m.person.shown = false; m.role = ''; m.R.wave = m.R.cheer = 0; m.R.look = null; }

  // On the snow at x and d, going at so many m/s.
  put(m, x, d, speed) {
    const { ph } = m, w = ph.world, { p, v } = ph;
    Physics.prototype.respawn.call(ph, d); // leaves everything tidy, but thinks of a place of its own
    p[0] = x; p[1] = w.heightAt(x, -d); p[2] = -d; ph.was[0] = x; ph.was[1] = p[1]; ph.was[2] = -d;
    ph.yaw = Math.atan((w.lineX(d + 8) - w.lineX(d)) / 8); ph.snowNormal(x, -d, ph.yaw, 0.85, ph.up); for (let i = 0; i < 3; i++) ph.N[i] = ph.up[i];
    ph.planeAxes(ph.yaw, ph.N); for (let i = 0; i < 3; i++) v[i] = ph.F[i] * speed;
    ph.stuckD = d; ph.stuckT = 0; m.R.immune = 0; ph.publish(0); m.person.mover.throws = THROWS;
  }
  // hidden: only if the player cannot see it.
  setOff(m, d, lane = 0, speed = Math.min(m.c.pace, 24), hidden = false) {
    const { world: w } = this, { gap, marks } = w.plan;
    if (d < 6 || d > marks.finish - 60 || (gap && d > marks.mega - 240 && d < gap.d1 + 25)) return false;
    m.pilot.lane = m.lane = lane; const x = this.hold(m.pilot.lineAt(d), d);
    if ((hidden && this.sees(x, -d)) || !this.free(x, d, 1.6) || !this.free(x, d + 5, 1.4) || this.mates.some((o) => o !== m && o.act !== 'off' && Math.hypot(o.R.pos[0] - x, o.R.d - d) < 9)) return false;
    this.put(m, x, d, speed); m.pilot.lastD = d; m.pilot.think = 0; m.pilot.sidestep = 0;
    m.act = 'ride'; m.t = 0; m.fall = this.r.range(0.4, 1.3) * (m.c.falls || 1e9); m.along = 0; m.person.shown = true; return true;
  }
  sitDown(m, from, to, test) {
    const L = this.waits; let best = null, k = this.r() * L.length | 0;
    for (let i = 0; i < L.length; i++) { const s = L[(i + k) % L.length]; if (s.d < from || s.d > to || this.mates.some((o) => o !== m && o.act !== 'off' && Math.hypot(o.R.pos[0] - s.x, o.R.d - s.d) < 2.2) || (test && this.sees(s.x, -s.d)) || this.wild(s)) continue; best = s; break; }
    if (!best) return false;
    this.put(m, best.x, best.d, 0); m.ph.sit(this.r.pick(REST)); m.pilot.lastD = best.d;
    m.act = 'wait'; m.t = 0; m.rest = this.r.range(0.3, 1.6); m.rested = this.shy ? 30 : 34; m.person.shown = true; return true;
  }
  // Nobody sits down for a rest next to a bear.
  wild(s) { const M = this.world.movers; for (let i = 0; i < M.length; i++) if (M[i].kind !== 'rider' && Math.hypot(M[i].x - s.x, M[i].z + s.d) < 16) return true; return false; }
  go(m, way = 0) {
    m.act = 'ride'; m.t = 0; m.fall = this.r.range(0.5, 1.3) * (m.c.falls || 1e9);
    m.ph.go(way);
  }
  // After a fall, or stuck somewhere. Down the crevasse is out of sight, and the only way out of there is by the lift.
  down(m) {
    const { ph, R } = m, fell = R.mode === 'crash', at = fell || R.mode === 'air' ? ph.c : ph.p, d = -at[2], x = at[0];
    if ((fell && R.crash.what === 'gap') || !this.world.plan || Math.abs(x) > 225) return this.off(m, 2);
    this.put(m, x, d, 0); m.ph.sit('sit'); m.act = 'wait'; m.t = 0; m.rest = this.r.range(1.4, 2.8); m.role = 'up';
  }
  // The player, or another of them, ran into this one.
  bumped(m, by, into, thrown) {
    const { ph, R } = m, dx = R.pos[0] - by.p[0], dz = R.pos[2] - by.p[2], l = Math.hypot(dx, dz) || 1;
    if (R.mode === 'crash') return;
    if (R.mode === 'ready' || R.rest) { if (!thrown) { R.wobble = 1; return; } }
    if (thrown) { ph.v[0] += dx / l * into * 0.5; ph.v[2] += dz / l * into * 0.5; ph.crash('rider', into, 0, 0); m.act = 'ride'; m.t = 0; } else R.wobble = Math.max(R.wobble, 0.9);
  }
  // Keep to the run.
  hold(x, d) { const { plan } = this.world, c = plan.at(plan.cx, d), W = Math.max(plan.at(plan.W, d) - 3, 2.6); return clamp(x, c - W, c + W); }

  // Where to come back in: from behind for whoever is quicker than the player, at the roadside or further down for the rest. All of it out of sight.
  cast(m) {
    const { P, r } = this, { finish } = this.world.plan.marks, slow = this.tempo < Math.min(m.c.pace, 24) - 5, fast = m.c.pace > 20 || slow; if (P.d > finish - 130) return;
    if (this.shy) { if (m.rested > 0) return; this.sitDown(m, P.d + 45, P.d + 330, true); return; }
    if (fast && P.d > (slow ? 45 : 90) && P.d < finish - 260 && this.last <= 0 && !this.mates.some((o) => o.role === 'pass')) {
      for (let k = 0; k < 4; k++) {
        const d = P.d - r.range(30, 56), side = r.sign(), lane = side * r.range(3, 8);
        if (this.setOff(m, d, lane, Math.max(this.tempo + 5, 14), true)) { m.role = 'pass'; m.pass = side; this.last = 16; return; }
      }
    }
    if (this.tempo < 6 && P.d > 45) return; // the player has stopped: nobody further down would ever be met, so wait for a chance to come by
    if (m.rested <= 0 && r() < m.c.rests && this.sitDown(m, P.d + 60, P.d + 330, true)) { m.role = 'wait'; return; }
    for (let k = 0; k < 6; k++) { const d = P.d + 60 + r() * (k < 4 ? 180 : 300); if (this.setOff(m, d, m.c.lane, undefined, true)) { m.role = 'ahead'; return; } }
  }

  // ---- Every frame ---------------------------------------------------------------------------------------------
  step(dt, R, game) {
    if (!this.mates.length || !(dt > 0) || game?.state === 'results') return;
    this.watch(R, game); const { P } = this, riding = R.mode !== 'ready' && R.mode !== 'finish';
    if (riding && R.mode !== 'crash') this.tempo = damp(this.tempo, clamp(P.vd, 4, 40), 0.35, dt);
    this.last -= dt;
    // Something worth a cheer: a long time in the air, landed.
    P.big = Math.max(0, P.big - dt); if (R.mode === 'air') P.air = R.air.t; else { if (P.air > 1.4 && R.mode === 'ground') P.big = 1.2; P.air = 0; }
    for (const m of this.mates) {
      m.rested -= dt; if (m.act === 'off') { if ((m.wait -= dt) <= 0 && riding) { this.cast(m); if (m.act === 'off') m.wait = 0.35; } continue; }
      m.t += dt; if ((m.ideas -= dt) <= 0) { m.ideas = 0.1; this.mind(m); if (m.act === 'off') continue; }
      if (m.act === 'wait') this.waitUp(m);
      this.move(m, dt);
      this.greet(m, dt);
    }
  }
  move(m, dt) {
    const { ph, R, pilot } = m, { P } = this; if (m.act === 'wait') return ph.step(STILL, dt);
    pilot.lane += clamp(m.lane - pilot.lane, -8 * dt, 8 * dt);
    const o = pilot.control(R, dt);
    if (m.hold > 0 && R.mode === 'ground') { o.pitch = -m.hold; o.boost = false; o.jump = false; } else if (m.rush && R.mode === 'ground' && R.speed < m.rush) { R.boost = Math.max(R.boost, 0.3); o.boost = true; }
    if (m.act === 'ride' && (m.fall -= dt) <= 0 && R.mode === 'ground' && this.clearOf(m)) { m.fall = this.r.range(0.7, 1.4) * m.c.falls; ph.crash('ground', 6); }
    if (R.mode === 'crash' && R.crash.t < 1.5) { const way = this.under(m); if (way && ph.v[0] * way < 4.5) ph.v[0] += way * 16 * dt; } // slides out of the way
    ph.step(o, dt);
    // Nobody is ever run down from behind. Whatever goes wrong above, whoever is above the player and not clear of them slows to their speed,
    // and the worst that can come of it is a nudge.
    const gap = P.d - R.d, off = Math.abs(R.pos[0] - P.x), { v } = ph, over = gap > 0 && gap < 14 && off < 2.4 && -v[2] - P.vd - Math.max(0, gap - 3) * 0.7;
    if (over > 0) { const k = 1 - Math.min(over / Math.max(-v[2], 1), 9 * dt); v[0] *= k; v[1] *= k; v[2] *= k; }
    // And somebody about to be run down looks over their shoulder and hops aside. It saves them from an accident, not from a player who means it.
    const soon = -gap / Math.max(P.vd + v[2], 1);
    if (gap < 0 && soon < 1 && R.mode === 'ground' && P.vd + v[2] > 2) { const miss = R.pos[0] - P.x + (v[0] - P.vx) * soon; if (Math.abs(miss) < 1.9) v[0] += (Math.abs(miss) > 0.2 ? sign(miss) : m.side) * 8 * dt; }
    // Somebody who comes from above, or who went down a moment ago right in front of the player, only costs them their balance.
    m.person.mover.throws = (R.mode === 'crash' ? R.crash.t < 1.6 : gap > -0.5 && R.speed > 3) ? 1e3 : THROWS;
  }
  // Down on the snow with the player bearing down on them: which side is out of it, or 0.
  under(m) {
    const { P, world: w } = this, { R } = m, gap = R.d - P.d; if (gap < 0 || gap > 12 + P.vd * 2.6) return 0;
    const along = w.lineX(R.d) + P.x - w.lineX(P.d), ahead = P.x + P.vx * gap / Math.max(P.vd, 4), x = R.pos[0], lo = Math.min(along, ahead) - 3, hi = Math.max(along, ahead) + 3;
    if (x < lo || x > hi) return 0;
    const way = x - lo < hi - x ? -1 : 1; if (hi - lo < 9 || !m.duck) m.duck = way; return m.duck;
  }
  // A tumble is only funny out of everybody's way, and only if somebody sees it.
  clearOf(m) { const g = m.R.d - this.P.d; return R_OK(m.R) && g > 30 && g < 110 && Math.abs(m.R.pos[0] - this.P.x) > 5 && Math.abs(m.R.pos[0] - this.world.lineX(m.R.d + 8)) > 6 && this.sees(m.R.pos[0], m.R.pos[2]); }

  // What to do about the player and the others: ten times a second is plenty.
  mind(m) {
    const { P, tempo } = this, { R, c, pilot } = m, ahead = R.d - P.d, dist = Math.hypot(R.pos[0] - P.x, ahead), seen = this.sees(R.pos[0], R.pos[2]);
    if (dist < 32 && seen) m.met = true;
    if (!seen && dist > 20 && (ahead < -LATE || ahead > EARLY) && P.d < this.world.plan.marks.finish - 60) return this.off(m, 0.5);
    pilot.every = dist < 60 ? 0.07 : 0.16; m.hold = 0; m.rush = 0; pilot.calm = 1; pilot.pace = c.pace;
    if (m.act !== 'ride' || R.mode === 'finish') return;
    let lane = c.lane;
    // Somebody ahead who has not been met yet dawdles until they are, and whoever comes from behind means to get by.
    if (ahead > 40 && !m.met && tempo >= 6) pilot.pace = Math.min(c.pace, Math.max(9, tempo - 5));
    // Two who have ridden side by side for a while part again: one lets it run, the other takes it easy.
    m.along = dist < 32 ? m.along + 0.1 : 0; if (m.along > 14) pilot.pace = ahead > 0 ? Math.max(pilot.pace, tempo + 6) : Math.min(pilot.pace, Math.max(8, tempo - 5));
    // In the throat of a couloir there is no room to be slow in.
    if (ahead > 0 && ahead < 130 && this.narrow(R.d)) pilot.pace = Math.max(pilot.pace, tempo);
    if (m.role === 'pass') { if (ahead > 30) m.role = 'ahead'; else { pilot.pace = Math.max(c.pace, tempo + 7); m.rush = P.vd + 7; lane = m.pass * APART; } }
    const base = this.world.plan.at(pilot.line, R.d);
    for (const o of this.mates) if (o !== m && o.act !== 'off' && o.R.d >= R.d) lane = this.giveWay(m, o, o.R.pos[0], o.R.d, o.R.vel[0], -o.R.vel[2], 3.2, lane);
    lane = this.giveWay(m, this, P.x, P.d, P.vx, P.vd, APART, lane); // the player has the last word
    m.lane = this.hold(base + lane, R.d) - base;
  }
  narrow(d) { const { plan } = this.world; return Math.min(plan.at(plan.W, d), plan.at(plan.W, d + 60)) < 10; }
  // Room for somebody else on the hill, as metres to the side of one's own line. Everybody follows the bends of the run, so who is where is
  // measured from its flow line. Both the one above and the one below move over, in good time, and then keep straight.
  giveWay(m, who, x, d, vx, vd, room, lane) {
    const { world: w } = this, { R, pilot } = m, player = who === this, gap = d - R.d, mine = -R.vel[2]; // gap > 0: they are below me
    const closing = gap > 0 ? mine - vd : vd - mine, far = Math.abs(gap), t = far / Math.max(closing, 0.5);
    if (far > 48 + Math.max(closing, 0) || (t > 3.6 && far > 11)) return lane;
    const here = w.lineX(d), bend = (w.lineX(d + 4) - here) / 4, side = x - here + (vx - bend * vd) * Math.min(t, 0.9), off = R.pos[0] - w.lineX(R.d) - side;
    pilot.calm = 0.15;
    let way = Math.abs(off) > 0.8 ? sign(off) : m.wayFor === who ? m.way : side > 0 ? -1 : 1; // once made up, a mind stays made up
    if (Math.abs(off) < room && Math.abs(this.hold(here + side + way * room, d) - here - side) < room * 0.6) way = -way; // no room there
    m.way = way; m.wayFor = who;
    // Their own line may lead them across in front: what counts is all of it until the two have passed.
    const on = Math.min(Math.max(mine, 4) * Math.min(t, 2.2) + 12, 70), { plan } = w;
    for (let k = 0; k <= 4; k++) { const at = R.d + on * k / 4, want = w.lineX(at) + side + way * room - plan.at(pilot.line, at); lane = way > 0 ? Math.max(lane, want) : Math.min(lane, want); }
    // Too close behind and not yet clear: sit up and wait for room.
    if (gap > 0 && gap < 16 + closing && Math.abs(off) < (player ? 3.6 : 2.2) && closing > -1) { m.hold = clamp(0.35 + closing * 0.12, 0, 1); m.rush = 0; }
    return lane;
  }

  // Beside the run: look up when the player comes, wave, and set off after them when they have gone by.
  waitUp(m) {
    const { P } = this, { R } = m, gone = P.d - R.d;
    if (m.role === 'up') { if (m.t > m.rest) { m.role = 'ahead'; this.go(m); } return; }
    // The player has sat down as well: nobody waits for ever. Ride on, and come by again from above.
    const given = !this.shy && this.tempo < 6 && gone < -WAVES && m.t > 6 + m.rest * 6;
    if (given || (gone > 3 + m.rest * 9 && this.level && !(this.shy && gone < 26))) this.go(m, this.world.lineX(R.d) > R.pos[0] ? 1 : -1);
  }
  greet(m, dt) {
    const { P } = this, { R } = m, dist = Math.hypot(R.pos[0] - P.x, R.d - P.d), still = m.act === 'wait' && m.role !== 'up', { hails } = this, near = dist < hails + 12;
    if (still && near || (R.mode === 'finish' && dist < 40)) { const l = R.look || (R.look = m.look); l[0] = P.x; l[1] = P.y + 1.2; l[2] = -P.d; } else R.look = null;
    const calm = still || R.mode === 'finish' || (R.mode === 'ground' && R.speed < 16);
    m.tired -= dt; if (P.big > 0 && dist < 60 && calm && m.tired <= 0) { m.joy = still ? 2 : 1.3; m.tired = 8; }
    if (still && dist < hails && P.d < R.d + 2 && !m.hail) m.hail = 2.6;
    if (still && dist > hails + 20) m.hail = 0;
    m.joy = Math.max(0, m.joy - dt); if (m.hail > 0) m.hail = Math.max(1e-3, m.hail - dt);
    R.cheer = damp(R.cheer, m.joy > 0 ? 1 : 0, 9, dt); R.wave = damp(R.wave, m.hail > 0.05 && m.joy <= 0 ? 1 : 0, 7, dt);
  }
}
const R_OK = (R) => R.surface !== 'metal' && R.surface !== 'wood' && R.speed > 5;
