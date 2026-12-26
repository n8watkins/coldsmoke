// The two competition levels: the superpipe (superpipe.js, wallride.js, pipebot.js), the line of jumps (finals.js), the tricks that belong
// there, and the judges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { PipeCam } from '../js/pipecam.js';
import { Judges, PANEL, FULL, hardness } from '../js/judges.js';
import { Goals } from '../js/goals.js';
import { describe as say } from '../js/tricks.js';
import { WALL, RADIUS, wallH, wallS, wallArc, alongWall, freshProbe } from '../js/superpipe.js';
import { LEVELS, ZONES } from '../js/levels.js';
import { Bus } from '../js/bus.js';
import { smooth, DEG } from '../js/math.js';

const worlds = {}, level = (id) => LEVELS.find((l) => l.id === id);
async function worldOf(id) {
  if (worlds[id]) return worlds[id];
  const p = planCourse(level(id).seed, level(id)), far = { at(x, z) { const d = -z, u = Math.abs(x - p.at(p.cx, d)); return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)); } };
  return (worlds[id] = buildWorld(p, await sculpt(p, far, async () => {}), far));
}
const PIPE = 'fifty-feet', SLOPE = 'finals-day', G = 10.5;

// One run. control: (R, dt) => input. each: called after every step.
function run(world, control, { hz = 60, most = 240, each = null, goals = null, judged = true } = {}) {
  const bus = new Bus(), J = new Judges(bus), T = goals && new Goals(bus), ph = new Physics(world, bus), R = ph.state, o = { hits: [], falls: [], airs: [], names: [], R, ph, J };
  if (judged) J.start(world.plan); if (T) { T.set(goals, [], world.plan); T.start(R); }
  bus.on('hit', (e) => o.hits.push(e)); bus.on('crash', (e) => o.falls.push(`${e.what} at ${R.d.toFixed(0)}`)); bus.on('finish', (e) => { o.end = e; }); bus.on('land', (e) => o.airs.push(e)); bus.on('trick', (e) => o.names.push(e.name));
  ph.start(); for (let i = 0; i < hz * most && !o.end; i++) { T?.update(R); ph.step(control(R, 1 / hz), 1 / hz); assert(R.pos.every(Number.isFinite) && R.vel.every(Number.isFinite), 'a number got lost at ' + R.time); each?.(R, ph, i); }
  o.goals = T?.report(); return o;
}
const pump = (R) => { const P = R.pipe; return P.on ? { steer: Math.sign(P.lean || 1) * (Math.abs(P.lean) < 1.18 ? 1 : 0), pitch: P.high < 0.75 ? 1 : 0 } : {}; };
const steerOnly = (R) => { const P = R.pipe; return P.on ? { steer: Math.sign(P.lean || 1) * (P.high < 0.6 ? 1 : 0) } : {}; };

// --- The shape -------------------------------------------------------------------------------------------
test('the walls are fifty feet, evenly bent and all but upright at the top', async () => {
  assert(Math.abs(WALL.high / 0.3048 - 50) < 0.1);
  let was = 0; const o = [0, 0, 0];
  for (let a = 0; a < wallArc(WALL.high); a += 0.05) {
    alongWall(a, o); assert(Math.abs(wallH(o[0]) - o[1]) < 1e-9, 'both ways of asking agree'); assert(o[2] >= was && o[2] - was < 0.05 / RADIUS + 1e-6, 'no kink'); was = o[2];
  }
  assert(was > 80 * DEG && was < 88 * DEG);
  assert(wallArc(WALL.high) - RADIUS * WALL.steep >= 1.9, 'the last two metres are straight');
  const { plan } = await worldOf(PIPE), pipe = plan.superpipe; let n = 0;
  for (let d = pipe.d0 + 2; d < pipe.end; d += 5) { assert(Math.abs(pipe.highAt(d) - WALL.high) < 0.35, `${pipe.highAt(d)} m high at ${d}`); n++; }
  assert(n > 90, 'long enough for a run'); assert(pipe.slope > 14 * DEG && pipe.slope < 18 * DEG);
});
test('the wall faces the way it should, and the map has a hole where it stands', async () => {
  const world = await worldOf(PIPE), pipe = world.plan.superpipe, o = freshProbe(), e = 1e-4;
  for (let d = pipe.d0 - 12; d < pipe.end; d += 7.3) for (const s of [-1, 1]) for (const h of [0.5, 3, 8, 12, 14.5]) {
    const x = pipe.x0 + s * (pipe.widthAt(d) + wallS(h)), P = (dx, dd) => { const y = pipe.heightAt(x + dx, -(d + dd)); return y; };
    const y = P(0, 0); if (y === undefined || pipe.highAt(d) < h + 0.5) continue;
    pipe.probe(x, y, -d, o); if (o.s > o.lip - 0.2) continue; assert(Math.abs(o.gap) < 1e-6, 'on the snow'); assert(Math.abs(Math.hypot(...o.n) - 1) < 1e-6);
    const sx = (P(e, 0) - P(-e, 0)) / (2 * e), sz = -(P(0, e) - P(0, -e)) / (2 * e), l = Math.hypot(sx, 1, sz); // square to the surface, measured
    if (Math.abs(sx) < 6) assert(o.n[0] * -sx / l + o.n[1] / l + o.n[2] * -sz / l > 0.999, `normal at ${d}, ${h} m up`);
    assert(world.heightAt(x, -d) === y, 'the world asks the pipe'); assert(world.field.at(x, -d) < y - 0.2, 'the map stays under it');
  }
});

// --- Riding it -------------------------------------------------------------------------------------------
test('up the wall costs what it should, and down again gives it back', async () => {
  const world = await worldOf(PIPE), pipe = world.plan.superpipe; let low = null, n = 0;
  run(world, () => ({}), { each(R) {
    const P = R.pipe; if (!P.on) { low = null; return; }
    const y = R.pos[1] + R.d * pipe.fall, h = R.speed ** 2 / 2 + G * R.pos[1]; // y: height with the slope of the hill taken out
    if (!low) low = { h, v: R.speed, t: R.time };
    if (R.time - low.t > 0.5) { const lost = (low.h - h) / (R.time - low.t); const v = R.speed, most = 0.0045 * v ** 3 + 0.05 * (G + v * v / RADIUS) * v; assert(lost > -12 && lost < most * 1.3 + 10, `gains or loses ${lost.toFixed(0)} J/kg a second at ${y}`); low = { h, v: R.speed, t: R.time }; n++; }
  } });
  assert(n > 60, 'was on the walls most of the time');
});
test('what goes up comes down on the same wall', async () => {
  const world = await worldOf(PIPE), pipe = world.plan.superpipe;
  for (const who of [() => ({}), pump, steerOnly]) {
    let from = 0, most = 0;
    const o = run(world, who, { each(R) { const P = R.pipe, u = R.pos[0] - pipe.x0; if (P.flying) { from = P.side; most = Math.max(most, Math.abs(u) - pipe.widthAt(R.d) - wallS(pipe.highAt(R.d))); } else if (from && P.on) { assert(u * from > 0, 'crossed over in the air'); from = 0; } } });
    assert.deepEqual(o.falls, []); assert(o.hits.length >= 10, `${o.hits.length} hits`); assert(most < 2.5, `${most.toFixed(1)} m out over the deck`);
    o.hits.forEach((h, i) => assert(!i || h.side !== o.hits[i - 1].side, 'from wall to wall'));
  }
});
test('riding it well pays: nothing, steering, pumping, letting go at the lip, all of it', async () => {
  const world = await worldOf(PIPE), mean = (o) => { const h = o.hits.map((x) => x.over).sort((a, b) => b - a).slice(0, 8); return h.reduce((a, b) => a + b, 0) / h.length; };
  const jump = (R) => { const P = R.pipe, o = pump(R); return P.on ? { ...o, steer: P.high < 0.8 ? o.steer : 0, jump: P.up > 2 && P.room / Math.max(R.speed, 4) < 0.7 && P.room > 1.5 } : o; };
  const steer = mean(run(world, steerOnly)), pumped = mean(run(world, pump)), good = mean(run(world, jump)), bot = new Autopilot(world, { seed: 1 }), top = mean(run(world, (R, dt) => bot.control(R, dt)));
  assert(steer > 3.5 && steer < 5.5, `only steering ${steer}`); assert(pumped > 5.5 && pumped < 8 && pumped > steer * 1.3, `pumping ${pumped}`); assert(good > 7 && good > pumped + 1.5, `with a pop ${good}`); assert(top > 10.5, `the bot ${top}`);
});
test('the same at every frame rate', async () => {
  const world = await worldOf(PIPE), runs = [30, 60, 120, 144].map((hz) => run(world, pump, { hz }));
  for (const o of runs) { assert.deepEqual(o.falls, []); for (let i = 0; i < 12; i++) assert(Math.abs(o.hits[i].over - runs[1].hits[i].over) < 0.5, `hit ${i}: ${o.hits[i].over} and ${runs[1].hits[i].over}`); }
});
test('the brake on a wall lets you down, on the flat it stops you, and nobody is caught on the deck', async () => {
  const world = await worldOf(PIPE), pipe = world.plan.superpipe;
  let since = 0, top = 0; const held = run(world, (R) => { if (R.pipe.on && R.pipe.high > 0.5) since ||= R.time; return since ? { pitch: -1 } : pump(R); }, { most: 60, each(R) { if (since && R.time - since > 4) top = Math.max(top, R.pipe.high); } });
  assert(since, 'got up a wall'); assert(top < 0.05, 'and came down it again'); assert.deepEqual(held.falls, []); assert(held.R.speed < 0.3, 'to a stop');
  // Set down on the deck, on both sides, anywhere: riding on brings you to the bottom.
  for (const s of [-1, 1]) for (const d of [pipe.d0 + 20, pipe.d0 + 210, pipe.end - 40]) for (const out of [2, 4.5]) {
    const x = pipe.x0 + s * (pipe.widthAt(d) + wallS(pipe.highAt(d)) + out); let placed = false;
    const o = run(world, () => ({ steer: placed ? 0 : 0 }), { most: 200, each(R, ph) { if (!placed) { placed = true; ph.p[0] = x; ph.p[2] = -d; ph.p[1] = world.heightAt(x, -d); ph.v[0] = ph.v[1] = 0; ph.v[2] = -3; } } });
    assert(o.end, `from the deck at ${d}, ${s}: only got to ${o.R.d.toFixed(0)}`); assert(o.falls.length <= 1, String(o.falls));
  }
});
test('nobody gets lost in there, whatever they press', async () => {
  const world = await worldOf(PIPE);
  for (let seed = 1; seed <= 6; seed++) {
    let s = seed * 7919, t = 0, o = {}; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const x = run(world, (R, dt) => { if ((t -= dt) < 0) { t = 0.15 + r() * 0.6; o = { steer: [-1, 0, 1][r() * 3 | 0], pitch: [-1, 0, 0, 1][r() * 4 | 0], jump: r() < 0.4, boost: r() < 0.2, grab: r() < 0.2 ? 'indy' : null }; } return o; }, { most: 400 });
    assert(x.end, `masher ${seed} is still at ${x.R.d.toFixed(0)}`);
  }
});

// --- The line of jumps -----------------------------------------------------------------------------------
test('every jump is bigger than the last, and whoever just rides lands on every landing', async () => {
  const world = await worldOf(SLOPE), { jumps } = world.plan; assert.equal(jumps.length, 5);
  jumps.forEach((j, i) => assert(!i || (j.air > jumps[i - 1].air && j.far > jumps[i - 1].far))); assert(jumps[4].air >= 4.7);
  const line = (R) => (R.mode === 'ground' ? Math.max(-1, Math.min(1, (world.lineX(R.d + 14) - R.pos[0]) * 0.12 - R.vel[0] * 0.05)) : 0);
  for (const [who, control] of [['nothing', () => ({})], ['steering', (R) => ({ steer: line(R) })], ['tucked', (R) => ({ steer: line(R), pitch: R.mode === 'ground' ? 1 : 0 })], ['jumping', (R) => ({ steer: line(R), jump: R.mode === 'ground' && jumps.some((j) => j.d - R.d < 14 && j.d - R.d > 1.2) })]]) {
    let at = 0, how = null; const down = [];
    const o = run(world, control, { each(R) { if (R.mode === 'air') { if (!how) { how = R.d; } at = R.d; } else if (how) { const j = jumps.find((q) => Math.abs(q.d - how) < 6); if (j) down.push([j, at - j.d]); how = null; } } });
    assert.deepEqual(o.falls, [], who); assert(o.end); assert.equal(down.length, 5, `${who} took ${down.length} jumps`);
    for (const [j, far] of down) assert(far > j.table * 0.98 && far < j.far * 1.12, `${who}: ${far.toFixed(0)} m, table ${j.table.toFixed(0)}, landing ends at ${j.far.toFixed(0)}`);
  }
});

// --- Tricks ----------------------------------------------------------------------------------------------
test('tricks have the names people use', () => {
  const name = (o) => say({ air: 3, ...o }).name.toLowerCase();
  assert.match(name({ flips: -1, half: 1 }), /rodeo 540/); assert.match(name({ flips: -1, half: 2 }), /cork 720/); assert.match(name({ flips: 1, half: 2 }), /misty 720/);
  assert.match(name({ flips: -2, half: 2 }), /^double cork 1080/); assert.match(name({ flips: -3, half: 2 }), /^triple cork 1440/);
  assert.match(name({ wall: 1, half: 2, dir: 1 }), /^alley-oop 360/); assert.match(name({ wall: 1, half: 1, dir: 1 }), /^air to fakie/); assert.match(name({ wall: 1, half: 2, dir: -1 }), /side 360/); assert.match(name({ wall: -1 }), /side air/);
  assert.doesNotMatch(name({ half: 2, dir: 1 }), /alley/, 'only off a wall');
});
test('stretching out is a move of its own, with the boost let go and pressed again in the air', async () => {
  const world = await worldOf(SLOPE), heard = [], bus = new Bus(), ph = new Physics(world, bus), R = ph.state; bus.on('*', (n, e) => { if (n === 'stretch' || n === 'grab') heard.push(n); if (n === 'trick' && e.kind === 'air' && e.air > 1.5) heard.push(e); });
  ph.start(); for (let i = 0; i < 60 * 24; i++) ph.step({ steer: 0, boost: R.mode === 'air' && R.air.t > 0.3 && R.air.eta > 0.6 }, 1 / 60);
  assert(heard.includes('stretch') && !heard.includes('grab')); const t = heard.find((e) => e.name); assert(t?.wide && !t.grab); assert.match(t.name, /eagle/i);
});
test('there is time for three flips off the last jump', async () => {
  const world = await worldOf(SLOPE), j = world.plan.jumps[4]; let flew = false;
  const o = run(world, (R) => { if (R.d < j.d - 30) return { pitch: R.mode === 'ground' ? 0.4 : 0 }; if (R.mode === 'ground') return { jump: j.d - R.d > 1.2 }; flew = true; return { pitch: Math.abs(R.air.flip) < 5.75 * Math.PI && R.d < j.d + 200 ? -1 : 0 }; });
  assert(flew); assert(o.names.some((n) => /^triple/i.test(n)), String(o.names)); assert.deepEqual(o.falls, []);
});

// --- Judges ----------------------------------------------------------------------------------------------
test('the marks add up to a hundred and say how', () => {
  assert.equal(PANEL.reduce((s, p) => s + p.of, 0), 100);
  const bus = new Bus(), J = new Judges(bus), said = []; J.start({ superpipe: {} }); bus.on('marks', (e) => said.push(e.total));
  const throwIt = (o, over = 14) => { bus.emit('trick', { kind: 'air', name: 'x', flips: 0, half: 0, spun: 0, quality: 'perfect', ...o }); bus.emit('land', { quality: 'perfect', air: 3, height: over, wall: 1 }); };
  throwIt({ name: 'Backside 360', way: 'backside', half: 2, spun: 1 }); const one = J.marks().total; throwIt({ name: 'Backside 360', way: 'backside', half: 2, spun: 1 }); const again = J.marks().total;
  throwIt({ name: 'Frontside 720 indy', way: 'frontside', half: 4, spun: 2, grab: 'indy' }); assert(J.marks().total - again > again - one, 'something new is worth more than the same again');
  for (const [i, grab] of ['melon', 'mute', 'tail', 'indy'].entries()) throwIt({ name: 'Double cork 1440 ' + grab, half: 4, flips: i % 2 ? 2 : -2, spun: 4, grab, isSwitch: i % 2 > 0 });
  for (let i = 0; i < 4; i++) throwIt({ name: 'Alley-oop 540 ' + i, way: 'uphill', half: 3, spun: 1.5, wide: true });
  const full = J.marks(); assert(full.total >= 95, JSON.stringify(full)); assert.equal(full.total, full.parts.reduce((s, p) => s + p.got, 0) - full.off); assert(full.parts.every((p) => p.got <= p.of));
  bus.emit('crash', {}); assert(J.marks().total < full.total - 3, 'a fall costs'); assert(said.every((x, i) => !i || x !== said[i - 1]), 'only speaks up when something changed');
  assert(hardness({ kind: 'grind', name: 'Boardslide' }) > hardness({ kind: 'grind', name: '50-50' }));
  const e = {}; bus.emit('finish', e); assert.equal(e.marks.total, J.marks().total); bus.emit('trick', { kind: 'air', name: 'late', spun: 9 }); assert.equal(J.hard.length, 11, 'after the finish nobody is looking');
});
test('both levels, by the bot, to the end, in good time, with marks, and the goals follow', async () => {
  for (const [id, marks, hits] of [[PIPE, 90, 9], [SLOPE, 80, 0]]) {
    const world = await worldOf(id), bot = (seed, skill) => { const b = new Autopilot(world, { seed, skill }); return (R, dt) => b.control(R, dt); };
    for (const seed of [1, 2, 3]) {
      const o = run(world, bot(seed, 1), { goals: level(id).goals }); assert(o.end, `${id} ${seed}`); assert(o.end.time > 45 && o.end.time < 100, `${id} takes ${o.end.time}`);
      assert(o.falls.length <= 1, String(o.falls)); assert(o.end.marks.total >= marks, `${id} ${seed}: ${JSON.stringify(o.end.marks)}`); assert(o.hits.length >= hits, `${o.hits.length} hits`);
      const mark = o.goals.find((g) => /marks/.test(g.text)); assert.equal(mark.done, o.end.marks.total >= 90, 'the goal goes by the same marks'); assert(o.goals[0].done && o.goals[1].done, JSON.stringify(o.goals));
      if (id === PIPE) assert(o.end.over > 12, 'over the lip is on the results');
    }
  }
  const world = await worldOf(PIPE), easy = run(world, steerOnly, { goals: level(PIPE).goals }); assert(easy.goals[0].done && !easy.goals[1].done && !easy.goals[2].done, 'steering is enough for the first goal and only for that'); assert(easy.end.marks.total < 60 && easy.end.marks.total > 10, String(easy.end.marks.total));
  assert.equal(run(world, pump, { judged: false }).end.marks, undefined, 'no judges, no marks');
});
test('the judges see the same run, on a board or on skis', async () => {
  for (const id of [PIPE, SLOPE]) for (const seed of [1, 2]) {
    const world = await worldOf(id), marks = (gear) => { const b = new Autopilot(world, { seed, skill: 1 }); return run(world, (R, dt) => b.control(R, dt), { each: (R) => { R.gear = gear; } }).end.marks; };
    assert.deepEqual(marks('ski'), marks('board'), `${id} ${seed}`);
  }
});

// --- The camera and the rest ------------------------------------------------------------------------------
test('the camera shows the rider and the lip they left, and never goes under the snow', async () => {
  const world = await worldOf(PIPE), pipe = world.plan.superpipe, bot = new Autopilot(world, { seed: 2 }), { Chase } = await import('../js/camera.js'), bus = new Bus(), cam = new Chase(bus); cam.setWorld(world);
  let n = 0, both = 0, jerk = 0, was = null;
  run(world, (R, dt) => bot.control(R, dt), { each(R) {
    const c = cam.update(R, 1 / 60), [x, y, z] = c.pos; assert(y > world.heightAt(x, z) + 0.4, `under the snow at ${R.d}`);
    const seen = (px, py, pz) => { const dx = px - x, dy = py - y, dz = pz - z, f = dx * c.dir[0] + dy * c.dir[1] + dz * c.dir[2], u = dx * c.up[0] + dy * c.up[1] + dz * c.up[2]; return f > 0 ? u / f / Math.tan(c.fov / 2) : 9; };
    if (R.d > pipe.d0) { const at = seen(R.pos[0], R.pos[1] + 0.9, R.pos[2]); assert(Math.abs(at) < 0.97, `the rider is out of the picture at ${R.d.toFixed(0)}: ${at.toFixed(2)}`); }
    if (R.pipe.flying && R.pipe.over > 1.5) { n++; const s = R.pipe.side, d = R.d + 6; if (Math.abs(seen(pipe.x0 + s * (pipe.widthAt(d) + wallS(WALL.high)), pipe.lipAt(d), -d)) < 1) both++; }
    if (was && !c.cut) { const j = Math.hypot(x - was[0], y - was[1], z - was[2]) * 60; if (process.env.SAY && j > 45) console.log("lens", R.d.toFixed(1), R.mode, R.speed.toFixed(0), j.toFixed(0), R.pipe.side, R.pipe.over.toFixed(1), x - was[0], y - was[1], z - was[2]); jerk = Math.max(jerk, j); } was = [x, y, z];
  } });
  assert(n > 600 && both / n > 0.9, `lip and rider together ${(both / n * 100).toFixed(0)}% of the time`); assert(jerk < 55, `the lens flies at ${jerk.toFixed(0)} m/s`);
  assert.equal(new PipeCam().update({}, {}, [0, 0, 0], { plan: {} }, 1 / 60, true, 1.8), 0, 'anywhere else it has nothing to say');
});
test('the list stays in order, and everything has a name and a tip', () => {
  LEVELS.forEach((l, i) => assert.equal(l.n, i + 1)); assert.equal(LEVELS.at(-1).id, 'free');
  const order = ['green', 'blue', 'black', 'double']; LEVELS.forEach((l, i) => assert(!i || order.indexOf(l.grade) >= order.indexOf(LEVELS[i - 1].grade), l.name));
  for (const z of ['The deck', 'Superpipe', 'The bowl', 'Rail garden', 'Jump line', 'The monster']) assert(ZONES[z]?.tip, z);
  assert(FULL.over > 8);
});
