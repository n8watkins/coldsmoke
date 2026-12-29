// The two on the hill behind the loading boards: what they stand on lies on the snow and not in it, they never get in each other's way, and nobody is behind the signs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ride, SPAN, START, JUMPS, ROWS, COLS, snow, ground, place, mate, lag, lens, aim } from '../js/opening-ride.js';
import { placeIn } from '../js/opening.js';
import { Rider } from '../js/rider.js';
import { Pose } from '../js/pose.js';
import { SkiPose } from '../js/skipose.js';

const maker = Object.assign(Object.create(Rider.prototype), { low: true, ski: {}, upload: (b) => b, setOutfit() {} }); await maker.build(async () => {});
// Every corner of boots, bindings and board of a body in this pose, as the graphics card would place them, and how far each is above the painted snow.
const LOW = [5, 15, 16, 17, 18, 19], FEET = {}; // boots, what holds them, deck, base and edge
function feet(gear) {
  if (FEET[gear]) return FEET[gear]; const b = gear === 'ski' ? maker.skier().mesh : maker.mesh, out = []; for (let i = 0; i < b.n; i++) if (LOW.includes(b.info[i * 4])) out.push(i); return FEET[gear] = { b, out };
}
function clear({ pose, R }) {
  const { b, out } = feet(R.gear), ski = R.gear === 'ski', { m, origin } = pose, low = { boot: 9, board: 9 };
  for (const i of out) {
    const part = b.info[i * 4], x = b.pos[i * 3], z = b.pos[i * 3 + 2], flat = part > 16; let y = b.pos[i * 3 + 1]; const w = [0, 0, 0];
    if (flat && ski) { const l = z - 0.045, a = Math.max(Math.abs(l) - 0.24, 0) / 0.62; y += pose.bends[(x > 0 ? 0 : 2) + (l > 0 ? 0 : 1)] * a * a; } else if (flat) { const a = Math.max(Math.abs(x) - 0.35, 0) / 0.43; y += pose.flex[x > 0 ? 0 : 1] * a * a; }
    for (let j = 0; j < 4; j++) { const k = b.wt[i * 4 + j] / 255, o = b.bone[i * 4 + j] * 12; if (k) for (let c = 0; c < 3; c++) w[c] += k * (m[o + c * 4] * x + m[o + c * 4 + 1] * y + m[o + c * 4 + 2] * z + m[o + c * 4 + 3]); }
    const h = w[1] + origin[1] - snow(w[0] + origin[0], -w[2] - origin[2]), k = flat ? 'board' : 'boot'; if (h < low[k]) low[k] = h;
  }
  return low;
}
const BITE = 0.03; // as deep as an edge is allowed to be in the snow, in a turn and when it lands

for (const gear of ['board', 'ski']) test(`${gear}: every metre of the way, board and boots lie on the snow`, () => {
  const ride = new Ride({ gear }); ride.pose = gear === 'ski' ? new SkiPose() : new Pose(); const deep = [], loose = []; let next = ride.s;
  for (let went = 0; went < SPAN + 20;) {
    const s = ride.s, over = ride.step(1 / 60); went += ride.s - s + (over ? SPAN : 0); if (over) next -= SPAN; if (ride.s < next) continue;
    const close = JUMPS.some((j) => ride.s > j.at - 14 && ride.s < j.at + 4 || Math.abs(ride.s - j.end) < 4); next = ride.s + (close ? 0 : 1); // every picture of a run-up and of a landing
    for (const [name, one] of [['ours', ride], ['theirs', ride.mate]]) {
      const { boot, board } = clear(one), at = `${name} at ${one.s.toFixed(1)}`, turn = one.R.mode === 'ground' ? BITE : 0.004;
      if (board < -turn) deep.push(`${at}: board ${(board * 100).toFixed(1)} cm`); if (boot < -0.004) deep.push(`${at}: boot ${(boot * 100).toFixed(1)} cm`); if (one.R.mode === 'ground' && Math.min(boot, board) > 0.012) loose.push(`${at}: ${(board * 100).toFixed(1)} cm over it`);
    }
  }
  assert.equal(deep.length, 0, `${deep.length} times in the snow: ${deep.slice(0, 12).join('; ')}`); assert.equal(loose.length, 0, `${loose.length} times over it: ${loose.slice(0, 8).join('; ')}`);
});

// Some corners of a whole body, to see where on the page it is.
const some = (gear) => { const b = gear === 'ski' ? maker.skier().mesh : maker.mesh, out = []; for (let i = 0; i < b.n; i += 23) out.push(i); return ({ pose: { m, origin } }) => out.map((i) => { const p = [b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2], 1], w = [...origin]; for (let j = 0; j < 4; j++) { const k = b.wt[i * 4 + j] / 255, o = b.bone[i * 4 + j] * 12; for (let c = 0; c < 3; c++) for (let q = 0; q < 4; q++) w[c] += k * m[o + c * 4 + q] * p[q]; } return w; }); };
const PAGES = [[1280, 720, 0.431, 0.252], [390, 844, 0.969, 0.136], [844, 390, 0.463, 0.304]]; // and how far the signs reach from the left and from the top
for (const gear of ['board', 'ski']) test(`${gear}: the friend is there, never in front of us and never too close, and we are never behind the signs`, () => {
  const ride = new Ride({ gear }), body = some(gear), seen = PAGES.map(() => 0); ride.pose = gear === 'ski' ? new SkiPose() : new Pose(); let n = 0;
  for (let went = 0, next = 0; went < SPAN;) {
    const s = ride.s, over = ride.step(1 / 60); went += ride.s - s + (over ? SPAN : 0); if (went < next) continue; next += 2; n++; const us = body(ride), them = body(ride.mate), at = `at ${ride.s.toFixed(0)}`;
    let close = 9; for (const p of us) for (const q of them) close = Math.min(close, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); assert(close > 0.8, `${close.toFixed(2)} m between them ${at}`);
    PAGES.forEach(([w, h, right, low], k) => {
      const { vp: m } = aim(lens(ride.s, w / h), w / h, placeIn(w, h), 0), on = (list) => list.map((p) => { const [x, y, d] = [0, 1, 3].map((r) => m[r] * p[0] + m[r + 4] * p[1] + m[r + 8] * p[2] + m[r + 12]); return [(x / d + 1) / 2, (1 - y / d) / 2, d]; }), a = on(us), b = on(them), far = (l) => l.reduce((v, p) => v + p[2], 0) / l.length;
      assert(!a.some(([x, y]) => x < right && y < low), `${w} by ${h}: behind the signs ${at}`); const tall = Math.max(...a.map((p) => p[1])) - Math.min(...a.map((p) => p[1])); assert(tall > (w > h ? 0.13 : 0.09), `${w} by ${h}: ${tall.toFixed(2)} of the page tall ${at}`);
      const over = b.filter((p) => a.some((q) => Math.abs(p[0] - q[0]) * w / h < 0.02 && Math.abs(p[1] - q[1]) < 0.02)).length / b.length; if (far(b) < far(a)) assert(over < 0.06, `${w} by ${h}: the friend covers us ${at}`);
      if (b.filter(([x, y]) => x > 0 && x < 1 && y > 0 && y < 1 && !(x < right && y < low)).length / b.length - over > 0.5) seen[k]++;
    });
  }
  assert(seen[0] > 0.8 * n && seen[1] > 0.8 * n && seen[2] > 0.8 * n, `the friend is to be seen in ${seen.map((v) => Math.round(v / n * 100))} % of the pictures`);
});

test('the film begins with a turn and is in the air within two seconds, and we meet the same slope as it is painted', () => {
  const ride = new Ride(); ride.pose = new Pose(); assert(Math.abs(ride.s - START) < 0.5 && ride.R.mode === 'ground' && ride.flakes.some((v, i) => i % 8 === 4 && v > 0), 'the first picture has no snow in the air'); let t = 0; while (ride.R.mode === 'ground') { ride.step(1 / 60); t += 1 / 60; } assert(t < 2, `${t} s to the first jump`);
  for (let i = 0; i < ROWS.length - 1; i += 7) for (let k = 30; k < COLS.length - 30; k += 5) assert(Math.abs(snow(COLS[k], ROWS[i]) - ground(COLS[k], ROWS[i])) < 1e-6); for (let s = 0; s < SPAN; s += 3) { const f = mate(s), o = place(s); assert(Math.hypot(f.x - o.x, lag(s)) > 1.8, `the friend rides into us at ${s}`); }
});
