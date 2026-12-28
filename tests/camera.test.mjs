// The camera behind the rider, without a picture: where it puts them, and whether it ever jolts. Numbers are in half pictures: -1 is the
// bottom edge, 1 the top.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { levelOf } from '../js/levels.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Chase } from '../js/camera.js';
import { Bus } from '../js/bus.js';
import { qrot, smooth } from '../js/math.js';

const around = (p) => ({ at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } });
const worlds = {};
const world = (id, seed = levelOf(id).seed || 1) => worlds[id + seed] ||= (async () => { const p = planCourse(seed, levelOf(id)), region = around(p); return buildWorld(p, await sculpt(p, region, async () => {}), region, async () => {}); })();
const still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false });
const swing = (list) => Math.max(...list) - Math.min(...list), THIRD = 21; // pictures in a third of a second and a bit

// Ride with a camera behind. see() gets { R, t, Y: where the chest is in the picture, v: how fast the lens rises, clear: how far above the snow it is }
function film(w, control, see, { seconds = 300, hz = 60, mode = 0, from = 0 } = {}) {
  const bus = new Bus(), ph = new Physics(w, bus), R = ph.state, eye = new Chase(bus), dt = 1 / hz; let end = false, was = null; bus.on('finish', () => { end = true; }); eye.mode = mode;
  eye.setWorld(w); ph.start(); if (from) ph.respawn(from);
  for (let t = 0; t < seconds && !end; t += dt) {
    ph.step(control(R, dt), dt);
    const { pos, dir, up, fov, cut } = eye.update(R, dt), body = qrot(R.q, [0, 1, 0]), to = [0, 1, 2].map((i) => R.pos[i] + body[i] * 0.95 - pos[i]), on = (a) => to[0] * a[0] + to[1] * a[1] + to[2] * a[2];
    if (cut) was = null;
    see({ R, t, cut, eye, Y: on(up) / on(dir) / Math.tan(fov / 2), v: was === null ? null : (pos[1] - was) * hz, clear: pos[1] - w.heightAt(pos[0], pos[2]) }); was = pos[1];
  }
}

// The very first thing that happens on this mountain is a cliff. Its edge passes between the lens and the rider, and that used to throw the camera about.
test('over the first cliff the camera goes with the rider, whether they pop off the edge or just roll', async () => {
  for (const seed of [7, 11, 23, 42]) for (const pop of [false, true]) for (const hz of [60, 144]) {
    const w = await world('free', seed), Y = [], v = [], what = `mountain ${seed}, ${pop ? 'with a pop' : 'hands off'}, ${hz} Hz`; let air = 0, turns = 0, way = 0;
    film(w, (R) => ({ ...still(), jump: pop && R.mode === 'ground' && R.d > 2.6 && R.d < 5.6 }), (s) => {
      if (s.R.mode === 'air') air += 1 / hz; if (!air || s.R.d > 60) return; Y.push(s.Y); v.push(s.v);
      const go = s.v - s.R.vel[1]; if (Math.abs(go) > 3 && Math.sign(go) !== way) { turns++; way = Math.sign(go); }
    }, { seconds: 9, hz });
    let most = 0; const n = Math.round(THIRD * hz / 60); for (let i = Math.round(hz * 0.5); i + n < Y.length; i++) most = Math.max(most, swing(Y.slice(i, i + n)));
    assert.ok(air > 0.8, `${what}: ${air.toFixed(1)} s in the air`); assert.ok(most < (pop ? 0.5 : 0.25), `${what}: the rider swings through ${most.toFixed(2)} of half the picture`); assert.ok(turns <= 3, `${what}: the camera changes its mind ${turns} times`);
  }
});

test('down a whole run the rider stays in the picture, landings do not throw them about, and the lens stays out of the snow', async () => {
  for (const id of ['the-needle', 'finals-day', 'old-growth', 'top-to-bottom']) {
    const w = await world(id), pilot = new Autopilot(w, { seed: 21 }), lands = []; let fall = [], air = 0, after = 0, low = 9, far = 0, jolts = 0, v = null, mode = '';
    film(w, (R, dt) => pilot.control(R, dt), (s) => {
      const { R } = s, flying = R.mode === 'air'; low = Math.min(low, s.clear); far = Math.max(far, Math.abs(s.Y));
      if (s.cut) { fall = []; after = air = 0; }
      if (v !== null && s.v !== null && R.mode === mode && Math.abs(s.v - v) > 9) jolts++; v = s.v; mode = R.mode; // leaving the ground and coming back to it are meant to be felt
      if (flying) { air += 1 / 60; if (R.vel[1] >= 0) fall = []; else fall.push(s.Y); } else { if (air > 0.6 && R.mode === 'ground') after = 12; air = 0; if (after) fall.push(s.Y); }
      if (after && !--after) { let most = 0; for (let i = 0; i + THIRD <= fall.length; i++) most = Math.max(most, swing(fall.slice(i, i + THIRD))); lands.push(most); fall = []; }
    });
    lands.sort((a, b) => a - b); const usual = lands[lands.length >> 1], worst = lands.at(-1);
    assert.ok(lands.length > 3, `${id}: ${lands.length} landings`); assert.ok(usual < 0.25 && worst < 0.45, `${id}: on landing the rider swings through ${usual.toFixed(2)} of half the picture, at worst ${worst.toFixed(2)}`);
    assert.ok(low > 0.49, `${id}: ${low.toFixed(2)} m above the snow`); assert.ok(far < 0.8, `${id}: the rider gets to ${far.toFixed(2)}`); assert.ok(jolts <= 3, `${id}: ${jolts} jolts`);
  }
});

// How much of the rider is there to be seen, from the boots to the helmet, and how much is behind the snow?
function sight(w, { cam: { pos } }, R) {
  const up = qrot(R.q, [0, 1, 0]); let seen = 0;
  for (let j = 0; j <= 12; j++) {
    const h = 0.05 + j * 0.14, to = [0, 1, 2].map((i) => R.pos[i] + up[i] * h - pos[i]), n = Math.ceil(Math.hypot(...to) / 0.12); let free = 1;
    for (let i = 1; i < n && free; i++) { const [x, y, z] = pos.map((p, a) => p + to[a] * i / n); if (w.heightAt(x, z) > y + 0.02) free = 0; }
    seen += free / 13;
  }
  return seen;
}
test('over the first edge the rider does not drop out of sight, neither slowly nor with the camera far behind', async () => {
  for (const [id, seed] of [['top-to-bottom'], ['free', 3], ['free', 11], ['the-needle']]) for (const [what, mode, brake] of [['hands off', 0, 0], ['braking at first', 0, 0.4], ['the far camera', 2, 0]]) {
    const w = await world(id, seed); let t = 0, little = 0, none = 0, air = 0;
    film(w, (R, dt) => { t += dt; return { ...still(), pitch: t < brake ? -1 : 0 }; }, ({ R, eye }) => { if (R.d > 40) return; if (R.mode === 'air') air += 1 / 60; const seen = sight(w, eye, R); if (seen < 0.34) little += 1 / 60; if (seen < 0.01) none += 1 / 60; }, { seconds: 9, mode });
    assert.ok(air > 0.3, `${id} ${seed || ''}, ${what}: ${air.toFixed(1)} s in the air`); assert.ok(little < 0.25 && none < 0.03, `${id} ${seed || ''}, ${what}: hardly to be seen for ${little.toFixed(2)} s, not at all for ${none.toFixed(2)} s`);
  }
});

// Is there a stone of this size or bigger where the lens is? Half a metre inside its outline counts.
const swallowed = (w, [x, y, z], least) => { const D = w.rocks.data; let yes = false; w.rocksNear(x, z, 6, (i, q) => { const o = i * 8, r = D[o + 3], h = (y - D[o + 1]) / (r * D[o + 6]); if (r >= least && h < 1 && q < (r * Math.sqrt(1 - Math.max(h, 0) ** 2) - 0.5) ** 2) yes = true; }); return yes; };
test('whoever falls among stones as big as a hut, or hangs between them, or sits down there: the camera stays out of the stones', async () => {
  const w = await world('top-to-bottom'), field = w.plan.zones.find((q) => q.name === 'Boulder field'), D = w.rocks.data; let secs = 0, inside = 0, falls = 0;
  for (let from = field.d0 - 20; from <= field.d0 + 120; from += 10) for (const side of [-1, 1]) for (const [a, b] of [[0.2, 1.8], [0.2, 3.2]]) {
    let t = 0, down = false; film(w, () => { t += 1 / 60; return { ...still(), steer: t > a && t < b ? side : 0 }; }, ({ R, eye }) => { if (R.mode === 'crash' && !down) falls++; down = R.mode === 'crash'; secs += 1 / 60; if (swallowed(w, eye.cam.pos, 2)) inside += 1 / 60; }, { seconds: 7, from });
  }
  assert.ok(falls > 12, `only ${falls} falls`); assert.ok(inside < 2, `in a stone for ${inside.toFixed(1)} of ${secs.toFixed(0)} seconds`);
  let sat = 0, hidden = 0; for (let k = 0; k < 900 && sat < 40; k++) { // beside a big one, where there is room to sit
    const d = field.d0 + (k * 7.7) % 160, x = w.plan.at(w.plan.cx, d) - 24 + (k * 17.3) % 48; let open = true, big = false; w.rocksNear(x, -d, 7, (i, q) => { const r = D[i * 8 + 3], free = Math.sqrt(q) - r; if (free < 0.7) open = false; if (r > 2.5 && free < 3) big = true; }); if (!open || !big) continue;
    const ph = new Physics(w, new Bus()), R = ph.state, eye = new Chase(ph.bus); eye.setWorld(w); ph.start(); ph.respawn(d); ph.p.splice(0, 3, x, w.heightAt(x, -d), -d); ph.v.fill(0); ph.publish(1); eye.update(R, 1 / 60); ph.sit('sit'); R.restT = 0; sat++;
    let mine = 0; for (let t = 0; t < 14; t += 1 / 30) { ph.step(still(), 1 / 30); eye.update(R, 1 / 30); if (t > 1 && swallowed(w, eye.cam.pos, 1)) mine += 1 / 30; } if (mine > 5) hidden++;
  }
  assert.ok(sat >= 30, `only ${sat} sat down`); assert.ok(hidden <= 4, `${hidden} of ${sat} looked at the inside of a stone`);
});

test('paused, nothing moves: not even just after leaving the ground or coming back to it', async () => {
  const w = await world('the-needle'), pilot = new Autopilot(w, { seed: 21 }); let mode = '', since = 0, times = 0, most = 0;
  film(w, (R, dt) => pilot.control(R, dt), ({ R, eye }) => {
    if (R.mode !== mode) { mode = R.mode; since = 0; } else if (++since === 8 && (mode === 'air' || mode === 'ground')) { const at = [...eye.cam.pos]; for (let i = 0; i < 30; i++) eye.update(R, 0); times++; most = Math.max(most, Math.hypot(...eye.cam.pos.map((x, a) => x - at[a]))); }
  });
  assert.ok(times > 20, `${times} pauses`); assert.ok(most < 0.01, `the lens moves ${most.toFixed(2)} m`);
});
