// The wardrobe on skis: letters that can be read on every picture, a fitting room that shows the skis and nothing in front of them, small
// pictures of the right thing, coloured lumps of snow, and who stands in the shadow of the mountain.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// A GPU that says yes to everything, for the modules that would draw.
const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : any), apply: () => any, construct: () => any });
const fakeGL = new Proxy({}, { get: (t, k) => (k === 'getParameter' ? () => 16 : k === 'getExtension' ? () => null : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) });
globalThis.HTMLCanvasElement = class { static [Symbol.hasInstance]() { return true; } }; globalThis.Path2D = class {}; globalThis.document = { createElement: () => ({ getContext: () => any }) };
const { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => fakeGL, addEventListener() {} });
const { ROWS, READY, dress } = await import('../js/looks.js'), { signInks, legible, bright, contrast } = await import('../js/skis.js'), { Mirror } = await import('../js/mirror.js'), { SkiPose, SKI } = await import('../js/skipose.js'), { Chunks } = await import('../js/chunks.js');
const { TABS, tabOf } = await import('../js/wardrobe.js'), { pictureOf, drawn } = await import('../js/swatches.js'), { Terrain } = await import('../js/terrain.js'), { Rider } = await import('../js/rider.js'), { GEARS } = await import('../js/gear.js');
const { add, sub, dot, norm, mul, qrot } = await import('../js/math.js'), { X0, D0, MAP_W, MAP_H } = await import('../js/course.js');

test('the maker\'s name and badge can be read on every picture in every set of colours', () => {
  for (const d of ROWS.deck) for (const w of ROWS.way) {
    const o = dress({ ...READY[0].look, deck: d.id, way: w.id });
    for (const [where, { ink, line, at }] of Object.entries(signInks(o))) assert.ok(at > 2.6 || line && contrast(bright(line), bright(ink)) > 4, `${d.id} ${w.id} ${where}: ${at.toFixed(1)}`);
  }
});
test('the colour that was meant stays if it will do, and another takes over if it will not', () => {
  assert.deepEqual(legible(['#ffffff', '#000000'], ['#202020']).ink, '#ffffff'); assert.equal(legible(['#d8f020', '#ffffff', '#101010'], ['#ffffff']).ink, '#101010');
  const both = legible(['#ffffff', '#000000'], ['#ffffff', '#000000']); assert.ok(both.line && both.line !== both.ink);
});

// The mirror and the pose together, on a slope.
const hill = (x, z) => z * 0.2;
function room(calm) {
  const m = new Mirror(), P = new SkiPose(); m.calm = calm; m.set({ plan: {}, lineX: () => 0, heightAt: hill, treesNear() {}, trees: { data: [0, 0, 0] } }, [0.5, 0.2, 0.8]); m.R.gear = 'ski'; m.enter(); let c;
  return { m, P, go(s, each) { for (let i = 0; i < s * 60; i++) { c = m.update(1 / 60); P.solve(m.R, 1 / 60, { heightAt: hill, time: m.R.time }); each?.(c); } return c; } };
}
const onPicture = (c, p) => { const right = norm([-c.dir[2], 0, c.dir[0]]), up = c.up, d = sub(p, c.pos), z = dot(d, c.dir); return [dot(d, right) / z, dot(d, up) / z]; };
test('choosing a picture shows the tops of both skis, side on, with no pole in front of them, and they stay out of the snow', () => {
  for (const calm of [false, true]) for (const row of ['deck', 'way']) {
    const { m, P, go } = room(calm); go(2); m.show(row); go(4); let seen = 0;
    go(6, (c) => {
      const W = (q) => add(m.R.pos, qrot(P.whole.root, add(q, P.whole.shift))), box = [];
      for (const s of P.skis) { const at = W(s.at), up = qrot(P.whole.root, qrot(s.q, [0, 1, 0])); assert.ok(dot(up, norm(sub(c.pos, at))) > 0.8, 'turned towards you'); for (const a of [-1, 1]) for (const b of [-1, 1]) { const q = W(add(s.at, qrot(s.q, [a * 0.05, 0, b * SKI.half]))); assert.ok(q[1] > hill(q[0], q[2]) - 0.03, 'above the snow'); box.push(onPicture(c, q)); } }
      const lo = Math.min(...box.map((b) => b[0])), hi = Math.max(...box.map((b) => b[0])), top = Math.max(...box.map((b) => b[1])), low = Math.min(...box.map((b) => b[1])); assert.ok(hi - lo > 0.3, 'across the picture');
      for (const p of P.poles) for (let i = 0; i <= 12; i++) { const q = onPicture(c, add(p.top, mul(sub(p.tip, p.top), i / 12))); assert.ok(!(q[0] > lo && q[0] < hi && q[1] < top && q[1] > low), 'a pole in front of the skis'); } seen++;
    }); assert.ok(seen > 300);
  }
});
test('on the head, the hands, the trousers and the back no pole comes between you and what you choose', () => {
  for (const [row, part] of [['head', 'head'], ['hat', 'head'], ['lens', 'head'], ['main', 'chest'], ['back', 'chest']]) {
    const { m, P, go } = room(true); m.show(row); go(3); go(2, (c) => { const at = onPicture(c, P.points[part]), far = dot(sub(P.points[part], c.pos), c.dir); for (const p of P.poles) for (let i = 0; i <= 16; i++) { const q = add(p.top, mul(sub(p.tip, p.top), i / 16)), s = onPicture(c, q); if (dot(sub(q, c.pos), c.dir) < far) assert.ok(Math.hypot(s[0] - at[0], s[1] - at[1]) * far > 0.16, row); } });
  }
});
test('changing from one to the other in front of the mirror keeps the side that is shown', () => {
  const { m, go } = room(true); m.show('deck'); go(3); assert.ok(m.R.show > 0.9); m.R.gear = 'board'; m.shoe(); assert.equal(m.row, 'deck'); m.R.gear = 'ski'; m.act('angel'); go(1); m.shoe(); assert.equal(m.R.joy, 'angel'); assert.ok(m.view[6]); m.show('deck'); go(3); assert.ok(m.t < 0);
});

test('the small pictures show what is ridden, and each differs from the other', () => {
  for (const row of ['deck', 'joy']) for (const e of ROWS[row]) { const a = pictureOf(row, e.id, 'board'), b = pictureOf(row, e.id, 'ski'); assert.notEqual(a, b, `${row} ${e.id}`); for (const s of [a, b]) assert.ok(/^<svg/.test(s) && !/NaN|undefined/.test(s), `${row} ${e.id}`); assert.equal(pictureOf(row, e.id).replace(/cut\d+/g, ''), a.replace(/cut\d+/g, '')); }
  for (const row of ['head', 'back', 'trail']) if (drawn(row)) for (const e of ROWS[row]) assert.equal(pictureOf(row, e.id, 'ski').replace(/cut\d+/g, ''), pictureOf(row, e.id, 'board').replace(/cut\d+/g, ''));
  assert.equal(tabOf('gear'), TABS.find((t) => t.id === 'board')); assert.deepEqual(GEARS.map((g) => g.long), ['Snowboard', 'Skis']);
});

test('lumps the player throws take the colour of the trail, others stay white, and wet or icy ones stay what they are', () => {
  const c = new Chunks('low'), view = { planes: [[0, 0, 0, 9], [0, 0, 0, 9], [0, 0, 0, 9], [0, 0, 0, 9]], cam: { pos: [0, 0, 20] } };
  c.mine = true; c.lump(0, 1, 0, 0, 0, 0, 0.1, 0.5); c.shard(1, 1, 0, 0, 0, 0, 0.1); c.mine = false; c.lump(2, 1, 0, 0, 0, 0, 0.1, 0.5); c.plate(3, 1, 0, 0, 0, 0, 0.3);
  c.prepare(view); const wet = (k, i) => c.data[k][i * 12 + 11]; assert.deepEqual([wet(1, 0), wet(1, 1), wet(2, 0), wet(0, 0)], [4.5, 0.5, 6, 0]);
  c.kill(0); c.prepare(view); assert.equal(c.data[1][11], 0.5); // whoever moves up into a free place brings the colour along
});

test('riders stand in the shadow of the mountain like the snow does, without a step, and only the others dissolve near the lens', () => {
  const lit = new Uint8Array(MAP_W * MAP_H * 4).fill(255), at = (i, j) => (j * MAP_W + i) * 4, T = { lit, hillAt: Terrain.prototype.hillAt }; for (let j = 0; j < 20; j++) for (let i = 0; i < 50; i++) lit[at(i, j)] = 0;
  assert.equal(T.hillAt(X0 + 10, -(D0 + 5)), 0); assert.equal(T.hillAt(X0 + 80, -(D0 + 5)), 1); assert.ok(Math.abs(T.hillAt(X0 + 49.5, -(D0 + 5)) - 0.5) < 1e-6); assert.equal(T.hillAt(-1e6, 1e6), 0); assert.equal(T.hillAt(1e6, -1e6), 1); assert.equal(Terrain.prototype.hillAt.call({}, 0, 0), 1);
  const me = new Rider({ quality: 'low' }), you = new Rider({ like: me }); assert.equal(me.stand[1], 0); assert.ok(you.stand[1] > 1 && you.stand[1] < 2.5);
  me.pose.origin[0] = X0 + 10; me.pose.origin[2] = -(D0 + 5); me.prepare({ terrain: T }); assert.equal(me.stand[0], 0); me.prepare({}); assert.equal(me.stand[0], 1);
});
