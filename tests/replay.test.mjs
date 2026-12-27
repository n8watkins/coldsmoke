// The replay keeps the biggest air of the run and plays it back frame for frame. No graphics needed.
import { planCourse, sculpt, Heightfield } from '../js/course.js';
import { REG_SPAN, REG_X0, REG_Z0 } from '../js/region.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Replay } from '../js/replay.js';
import { Cinema } from '../js/camera.js';
import { Bus } from '../js/bus.js';
import assert from 'node:assert/strict';

const seed = +(process.argv[2] || 7), plan = planCourse(seed), res = 1024, cell = REG_SPAN / res, H = new Float32Array(res * res);
for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) { const x = REG_X0 + i * cell, d = -(REG_Z0 - j * cell); H[j * res + i] = plan.at(plan.P, Math.max(-100, Math.min(3900, d))) + Math.abs(x) * 0.25; }
const region = new Heightfield(H, res, res, REG_X0, REG_Z0, cell);
const world = await buildWorld(plan, await sculpt(plan, region, async () => {}), region);

const bus = new Bus(), ride = new Physics(world, bus), pilot = new Autopilot(world, { seed: 1 }), replay = new Replay(bus), R = ride.state;
const airs = []; bus.on('land', (e) => airs.push(e.air)); let end = null; bus.on('finish', (r) => { end = r; });
ride.reset(); ride.start();
let t = 0, worst = 0, cuts = 0, last = null; const seen = [];
for (; t < 260 && !end; t += 1 / 60) {
  ride.step(pilot.control(R, 1 / 60), 1 / 60);
  const t0 = performance.now(); replay.update(R, 1 / 60); worst = Math.max(worst, performance.now() - t0);
  seen.push([R.pos[0], R.pos[1], R.pos[2]]);
  if (replay.best !== last) { last = replay.best; cuts++; }
}
assert(end, 'the autopilot reaches the finish'); assert(replay.best, 'a jump was kept');
const { best } = replay, top = Math.max(...airs);
assert(Math.abs(best.air - top) < 0.12, `kept ${best.air.toFixed(2)} s, biggest was ${top.toFixed(2)} s`);
assert(best.up > 0.5 && best.down > best.up && best.length >= best.down, 'the clip has a run-up, a flight and a landing');

// Play it at a third of real time: it must be smooth, stay on the recorded path and give back the events in order.
const names = []; let P = replay.rewind(), prev = [...P.pos], on = true, n = 0, jump = 0, off = 0, air = 0;
while (on) {
  on = replay.play(1 / 180, (name) => names.push(name)); P = replay.R; n++;
  jump = Math.max(jump, Math.hypot(P.pos[0] - prev[0], P.pos[1] - prev[1], P.pos[2] - prev[2])); prev = [...P.pos];
  if (P.mode === 'air') air++;
  if (n % 40 === 0) { let near = 1e9; for (const s of seen) near = Math.min(near, Math.hypot(s[0] - P.pos[0], s[1] - P.pos[1], s[2] - P.pos[2])); off = Math.max(off, near); }
  assert(n < 9000, 'the clip ends');
}
assert(jump < 0.6, `largest step ${jump.toFixed(2)} m`); assert(off < 0.5, `${off.toFixed(2)} m off the path ridden`);
assert(names.includes('takeoff') && names.includes('land') && names.indexOf('takeoff') < names.lastIndexOf('land'), names.join());
assert(replay.flight(0.5).mode === 'air', 'the middle of the flight is in the air');
replay.rewind(); assert.equal(replay.R.pos[0], best.frames[0].R.pos[0]);

{ // Two jumps in quick succession, the second one longer: it needs some of the moments for its run-up that the first one was cut from.
  const bus = new Bus(), two = new Replay(bus), S = { ...ride.state, pos: [0, 0, 0], vel: [0, 0, -15] };
  const go = (seconds, mode) => { for (let i = 0; i < seconds * 60; i++) { S.pos[2] -= 0.25; S.mode = mode; two.update(S, 1 / 60); } };
  const jump = (air) => { bus.emit('takeoff', { big: true }); go(air, 'air'); bus.emit('land', { air, quality: 'clean', impact: 5 }); };
  go(5, 'ground'); jump(1.2); go(1.3, 'ground'); const first = two.best, kept = JSON.stringify(first.frames);
  assert(first.frames.every((f) => two.ring.includes(f)), 'its moments are handed over: to copy them all at once is a hitch on a slow phone'); jump(2); go(4, 'ground'); const { frames, up } = two.best;
  assert(first && two.best !== first, 'the longer one is kept'); assert(Math.abs(up - first.up) < 0.1, `a run-up of ${up.toFixed(2)} s, the first jump had ${first.up.toFixed(2)}`);
  assert(Math.max(...frames.slice(1).map((f, i) => frames[i].R.pos[2] - f.R.pos[2])) < 1.1, 'and no hole in it');
  const too = JSON.stringify(frames); go(25, 'ground'); assert(kept === JSON.stringify(first.frames) && too === JSON.stringify(frames), 'nothing that comes later is written over a clip');
}

// Every camera that covers the jump has to see it: no snow or trees in the way, and not pointed straight up.
const cinema = new Cinema(), shots = []; cinema.setWorld(world);
for (let round = 0; round < 3; round++) {
  let R = replay.rewind(), on = true, n = 0, seen = 0, steep = 0; cinema.cover(replay);
  for (; on; R = replay.R) {
    const { pos, dir } = cinema.update(R, 1 / 60);
    if (!cinema.hold) { n++; if (cinema.clear(...pos, R.pos)) seen++; }
    steep = Math.max(steep, Math.asin(dir[1]) * 180 / Math.PI); on = replay.play(1 / 60);
  }
  shots.push(`${cinema.kind} ${Math.round(100 * seen / n)}%`);
  assert(n > 60, `the ${cinema.kind} camera hardly shows the rider`); assert(seen / n > 0.85, `the ${cinema.kind} camera sees ${seen} of ${n} frames`); assert(steep < 60, `the ${cinema.kind} camera looks up ${steep.toFixed(0)} degrees`);
}
console.log(`seed ${seed}: seen by ${shots.join(', ')}; ${t.toFixed(0)} s run, score ${end.score}, ${airs.length} landings, clip cut ${cuts}×, kept ${best.air.toFixed(2)} s air (${(air / 180).toFixed(1)} s of it plays), worst update ${worst.toFixed(2)} ms`);
