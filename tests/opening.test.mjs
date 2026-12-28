// The ride behind the loading boards: that they can be seen, land what they jump, and that the page stands without any of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Ride, SPAN, JUMPS, TAKES, ground, line, lens, plant, aim, find, tripod, FLAKES, STRIDE } from '../js/opening-ride.js';
import { Figure } from '../js/opening-figure.js';
import { formOf, placeIn, film } from '../js/opening.js';
import { Rider } from '../js/rider.js';
import { Pose } from '../js/pose.js';
import { SkiPose } from '../js/skipose.js';
import { dress } from '../js/looks.js';

const file = (f) => readFileSync(new URL(f, import.meta.url), 'utf8'), SIZES = [[1280, 720], [390, 844], [844, 390], [360, 640], [2560, 1080], [820, 1180]];

for (const gear of ['board', 'ski']) test(`${gear}: twice down the hill, always on the snow or above it, and in the picture`, () => {
  const ride = new Ride({ gear }), pose = ride.pose = gear === 'ski' ? new SkiPose() : new Pose(); ride.at(2); let over = 0, air = 0, high = 0;
  for (let i = 0; i < 60 * 95; i++) {
    const before = [...ride.R.pos], by = ride.step(1 / 60), { pos, mode } = ride.R; if (by) { over++; before[1] += by.y; before[2] += by.z; }
    assert(Math.hypot(...pos.map((v, k) => v - before[k])) < 0.7, `a jump of the picture at ${ride.s}`);
    const h = pos[1] - ground(pos[0], ride.s); assert(h > -0.05, `${h} under the snow at ${ride.s}`); high = Math.max(high, h); if (mode === 'air') air++; else assert(h < 0.12, `${h} above the snow at ${ride.s}, and not jumping`);
    if (i % 10) continue; assert(pose.m.every(Number.isFinite) && ride.flakes.every(Number.isFinite), `no numbers at ${ride.s}`);
    for (const [w, h] of SIZES) { const box = find(pose.origin, aim(lens(ride.s), w / h, placeIn(w, h), 0), w / h); assert(box && Math.abs(box[0]) < 0.85 && Math.abs(box[1]) < 0.85 && box[2] > 0.1, `out of the picture of ${w} by ${h} at ${ride.s}: ${box}`); }
  }
  assert(over >= 2 && high > 1.5 && air > 60 * 8, `${over} times round, ${high} m high, ${air / 60} s in the air`);
});

test('no tree stands in the way, neither of them nor of the camera', () => {
  const trees = plant(); assert(trees.length > 1000, `${trees.length} trees`);
  for (let s = 0; s < SPAN; s += 0.5) { const { eye } = lens(s); for (const t of trees) if (Math.abs(t.s - s) < 12) { const them = Math.hypot(t.x - line(s), t.s - s), us = Math.hypot(t.x - eye[0], t.s + eye[2]); assert(them > 1.8, `one is ${them} m from their line at ${s}`); assert(us > 0.75, `one is ${us} m from the camera at ${s}`); } }
});

test('every take of the flip book has them in it for a while, on every page', () => {
  for (const [w, h] of SIZES) for (const take of TAKES) {
    const ride = new Ride(), to = aim(tripod(take), w / h, placeIn(w, h)); ride.at(take.from - 14); let seen = 0; while (ride.s < take.to) { ride.step(1 / 60); const box = find(ride.R.pos, to, w / h); if (ride.s > take.from && box) seen++; }
    assert(seen > 45, `${w} by ${h}, the take from ${take.from}: ${seen} sixtieths`);
  }
  for (const j of JUMPS) assert(j.at < j.end);
});

test('a page of the flip book has somebody on it, in their own colours', async () => {
  const maker = Object.assign(Object.create(Rider.prototype), { low: true, ski: {}, upload: (b) => b, setOutfit() {} }); await maker.build(async () => {});
  const paint = (look) => {
    const art = { width: 8, height: 8, getContext: () => ({ getImageData: () => ({ width: 8, height: 8, data: new Uint8ClampedArray(256).fill(200) }) }) }, cell = 64, figure = new Figure({ meshes: [maker.mesh], outfit: { ...dress(0), ...look }, art, hide: 0 }, cell), sheet = new Uint8ClampedArray(cell * cell * 2 * 4), ride = new Ride(); ride.pose = new Pose(); ride.at(16);
    const to = aim(tripod(TAKES[0]), 16 / 9, [0.3, -0.1]); while (ride.s < 55) ride.step(1 / 60); figure.draw(ride, to, find(ride.pose.origin, to, 16 / 9), 16 / 9, sheet, 2, 1);
    let solid = 0, red = 0, other = 0, rim = 0; for (let y = 0; y < cell; y++) for (let x = 0; x < cell * 2; x++) { const i = (y * cell * 2 + x) * 4; if (x < cell) other += sheet[i + 3]; else { if (sheet[i + 3] > 200) { solid++; if (sheet[i] > sheet[i + 2] * 1.6) red++; } if (x === cell || !y || y === cell - 1 || x === cell * 2 - 1) rim += sheet[i + 3]; } }
    assert.equal(other, 0, 'the page beside it is not empty'); assert.equal(rim, 0, 'its edge can be seen'); return { solid, red };
  };
  const red = paint({}), blue = paint({ main: '#2040f0', second: '#2040f0' }); assert(red.solid > 60, `${red.solid} points of ${64 * 64}`); assert(red.red > blue.red + 15, `${red.red} red ones, and in blue clothes ${blue.red}`);
});

test('flakes: a full number of them, and none is left behind', () => { const ride = new Ride(); assert.equal(ride.flakes.length, FLAKES * STRIDE); for (let i = 0; i < 600; i++) ride.step(1 / 60); let n = 0; for (let i = 4; i < ride.flakes.length; i += STRIDE) if (ride.flakes[i] > 0) n++; assert(n > 60 && n < FLAKES, `${n} in the air`); });

test('the form of a page', () => { assert.deepEqual(SIZES.map(([w, h]) => formOf(w, h).form), ['wide', 'tall', 'short', 'tall', 'wide', 'pane']); for (const [w, h] of SIZES) { const { u, menu, room } = formOf(w, h); assert(u > 0.5 && u < 2 && menu > 0.5 && room > 280, `${w} by ${h}: ${u} ${menu} ${room}`); } });

test('without a page there is no ride, and nobody waits for one', () => { assert.equal(film.on, false); film.start(); assert.equal(film.on, false); film.end(); film.end(300); assert.equal(film.soon(), null); assert.equal(film.handOver(), false); });

test('the ride comes before everything else, and asks for nothing', () => {
  const page = file('../index.html'), at = (s) => { const i = page.indexOf(s); assert(i > 0, `${s} is not in index.html`); return i; };
  assert(at('id="film"') < at('js/ui.css') && at('js/ui.css') < at('src="js/opening.js"') && at('src="js/opening.js"') < at('modulepreload') && at('modulepreload') < at('src="js/main.js"'));
  const first = page.slice(0, page.indexOf('js/ui.css')); assert(/class="us"/.test(first) && /@keyframes us/.test(first) && /prefers-reduced-motion/.test(first), 'somebody rides before the first file is there');
  assert(!/^import/m.test(file('../js/opening.js')), 'opening.js waits for another file');
  for (const f of ['opening-worker', 'opening-scene', 'opening-figure', 'opening-ride']) for (const [, from] of file(`../js/${f}.js`).matchAll(/^import .* from '\.\/([\w-]+)\.js'/gm)) assert(['math', 'noise', 'sky', 'glsl'].includes(from) || from.startsWith('opening-'), `${f}.js asks for ${from}.js before anybody can be seen`); // the clothes come later
});
