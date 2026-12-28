// The avalanche as one sees it: that it leaves rider and lens alone until it has them and then shuts at once, that it is the same after the world has jumped to
// the next mountain, that nothing is drawn where there is none, and that a ride never waits for it. How it looks, only pictures can tell: dev/wall.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { noSlide, SLIDE } from '../js/avalanche.js';
import { perspective, lookAt, smooth } from '../js/math.js';

const source = readFileSync(new URL('../js/wall.js', import.meta.url), 'utf8'), part = (a, b) => source.split(a)[1].split(b)[0];
// A GPU that says yes to everything, and writes down what it was asked to draw.
const said = { draws: 0, uses: 0 }; 
const fakeGL = new Proxy({}, { get: (t, k) => (k === 'getParameter' ? () => 16 : k === 'getExtension' ? () => null : k === 'getProgramParameter' ? (p, q) => (q === 7 ? 0 : true) : k === 'checkFramebufferStatus' ? () => 1 : /^draw(Arrays|Elements)/.test(k) ? () => { said.draws++; } : k === 'useProgram' ? () => { said.uses++; } : k === 'ACTIVE_UNIFORMS' ? 7 : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({})) });
globalThis.HTMLCanvasElement = class {  };
const { initGL } = await import('../js/gl.js'); initGL({ width: 8, height: 8, getContext: () => fakeGL, addEventListener() {} });
const { Wall, measure, blank, TALL, HOLE } = await import('../js/wall.js'), { FIRST } = await import('../js/view.js');

const slide = (o) => ({ ...noSlide(), on: 1, t: 20, v: 24, big: 1, roll: 400, edge: 20, d: 500, gap: 20, ...o });
const seen = (S, d = S.d + S.gap, x = 3) => measure(S, x, d, blank());
const view = (S) => ({ slide: S, rider: [3, 0, -(S.d + S.gap)], cam: { pos: [3, 3, -(S.d + S.gap) + 7] }, fwd: [0, -0.3, -0.95], cond: { air: [1, 1, 1, 1] }, terrain: { courseH: {}, courseM: {}, field: { at: (x, z) => z * 0.4 } } });
const post = { w: 640, h: 360, proj: new Float32Array(16), scene: { depth: {} }, hdr: { bind() {} } };
const asked = (f) => { const a = said.draws, b = said.uses; f(); return [said.draws - a, said.uses - b]; };

test('rider and lens stay clear until it has them, and then it shuts within 0.3 s', () => {
  for (const arms of [0, 0.5, 1]) for (const gap of [0.5, 8, 40]) assert.equal(seen(slide({ gap, arms })).hole, HOLE);
  assert.ok(HOLE >= 5, 'at least five metres to each side');
  let last = HOLE; for (let t = 0.02; t < 0.3; t += 0.02) { const { hole } = seen(slide({ gap: 0, took: t })); assert.ok(hole <= last); last = hole; }
  const m = seen(slide({ gap: -1, took: 0.3 })); assert.ok(m.hole < -50); assert.equal(m.shut, 1); assert.ok(m.haze > 0.99);
});

test('its arms reach past them, up to 22 m ahead, and are gone once it has them', () => {
  const ahead = (arms) => { const m = seen(slide({ arms, gap: 12 })); return m.them - m.tip; }; // metres down the hill from the rider
  assert.ok(Math.abs(ahead(1) - 22) < 1e-9); assert.ok(ahead(1) > ahead(0.5) && ahead(0.5) > ahead(0)); assert.ok(ahead(0) < 0, 'they come from behind'); assert.ok(seen(slide({ arms: 1, gap: 12 })).arms > 0.9);
  assert.equal(seen(slide({ arms: 0 })).arms, 0); assert.equal(seen(slide({ arms: 0 })).loose, 0); assert.equal(seen(slide({ arms: 1, took: 0.5, gap: -5 })).arms, 0);
});

test('the jump of the world to the next mountain changes nothing about it', () => {
  const a = slide({ arms: 0.8 }), b = { ...a, d: a.d - 5000, edge: a.edge - 5000 }, m = seen(a), n = seen(b);
  for (const k in m) if (k !== 'front' && k !== 'edge') assert.equal(n[k], m[k], k); assert.equal(m.front - n.front, 5000);
});

test('it grows as it wakes, none of it is above where the slope broke, and afterwards it runs on with an end to it', () => {
  let last = 0; for (let big = 0; big <= 1; big += 0.1) { const { tall } = seen(slide({ big })); assert.ok(tall > last); last = tall; } assert.ok(Math.abs(last - TALL) < 1e-6);
  assert.ok(TALL >= 14 && TALL <= 20); const m = seen(slide({ d: 40, edge: 20, gap: 60, t: 2 })); assert.ok(m.back <= 40 - 20 + 6, `${m.back}`);
  const g = seen(slide({ took: 3, gap: -60 })); assert.equal(g.left, 1); assert.equal(g.haze, 0); assert.ok(g.back > 15 && g.back < 60 - 5, 'the end of it is past the rider');
  for (const took of [0, 0.1, 1, 1.3, 5, 60]) for (const big of [0, 1]) for (const gap of [90, 8, 0, -300]) for (const v of Object.values(seen(slide({ took, big, gap })))) assert.ok(typeof v === 'boolean' || Number.isFinite(v));
});

test('where there is no avalanche it costs nothing, and where there is one it is drawn', () => {
  const w = new Wall({ quality: 'medium' }); w.bake({ noise: {} }); const shade = { shadow: 0, viewProj: new Float32Array(16) };
  const all = (S) => asked(() => { const v = view(S); w.prepare(v, 1 / 60); w.draw(shade); w.draw({ ...shade, shadow: 2 }); w.draw('main'); w.draw('fx', post); w.over.draw('fx', post); });
  assert.deepEqual(all(noSlide()), [0, 0]); const [draws] = all(slide({})); assert.ok(draws >= 4 && draws <= 9, `${draws}`); assert.deepEqual(all(noSlide()), [0, 0]);
  // The cloud is drawn once: under the spray, or over everything when it has them.
  const once = (S) => { w.prepare(view(S), 1 / 60); return [asked(() => w.draw('fx', post))[0], asked(() => w.over.draw('fx', post))[0]]; };
  assert.deepEqual(once(slide({})), [2, 0]); assert.equal(w.R.uSide, 15); w.draw('fx', { ...post, w: 360, h: 640 }); assert.ok(w.R.uSide >= 9 && w.R.uSide < 11, 'closer in on a phone held upright, but not in the way'); assert.deepEqual(once(slide({ took: 0.2, gap: -2 })), [0, 2]); assert.deepEqual(once(slide({ took: 3, gap: -70 })), [2, 0]);
  assert.ok(asked(() => { w.prepare(view(slide({ took: 9, on: 0 }))); w.draw('main'); })[0] > 0, 'what it has left behind stays');
});

test('a ride does not wait for its shaders: until they are there it is not drawn', () => {
  assert.ok(FIRST.has('wall-vol')); const w = new Wall({ quality: 'low' }); w.bake({ noise: {} }); let there = false; for (const p of w.programs) p.compiled = () => there;
  w.prepare(view(slide({}))); assert.equal(w.shown, false); w.trying = true; w.prepare(view(noSlide())); assert.equal(w.shown, true, 'behind the loading picture it is waited for'); w.trying = false; w.able = false; for (const p of w.programs) p.ready = false; there = true; w.prepare(view(slide({}))); assert.equal(w.shown, true);
});

test('somebody who wants less going on gets no snow over their head', () => {
  const w = new Wall({ quality: 'low' }); w.bake({ noise: {} }); let most = 0, calm = 0;
  for (let roll = 0; roll < 900; roll += 9) { const v = view(slide({ arms: 1, roll })); w.calm = false; w.prepare(v); most = Math.max(most, w.R.uK[3]); w.calm = true; w.prepare(v); calm = Math.max(calm, w.R.uK[3]); }
  assert.ok(most > 0.5); assert.equal(calm, 0);
});

test('the shade of the spray and the snow that blows over the ground lie under the cloud, not on it', async () => {
  const order = (await import('node:fs')).readFileSync(new URL('../js/game.js', import.meta.url), 'utf8').match(/view\.clouds\.push\(([^)]*)\)/)[1].split(', ');
  assert.deepEqual(order, ['this.particles.floor', 'this.wall', 'this.particles', 'this.wall.over']);
  const { Particles } = await import('../js/particles.js'), P = new Particles({ quality: 'low' }); P.tex = { noise: {} }; P.shade = 1; const [a] = asked(() => P.floor.draw('fx', post)); assert.equal(a, 1); P.shade = P.veil = 0; assert.equal(asked(() => P.floor.draw('fx', post))[0], 0);
});

test('spray that the avalanche has run over is not painted onto its face', async () => {
  const { Particles } = await import('../js/particles.js'), P = new Particles({ quality: 'low' }), dims = (S) => { for (let i = 0; i < 3; i++) { P.order[i] = i; P.P.dim[i] = 1; P.P.z[i] = [-120, -100, -80][i]; } P.swallow(S, 3); return Array.from(P.P.dim.slice(0, 3)); };
  const [ahead, , inside] = dims({ on: 1, d: 100, took: 0 }); assert.equal(ahead, 1); assert.equal(inside, 0);
  for (const S of [undefined, { on: 0, d: 100, took: 0 }, { on: 1, d: 100, took: 2 }]) assert.deepEqual(dims(S), [1, 1, 1]);
});

test('the crown is not cut off along the points of the small picture', async () => {
  const lift = (await import('node:fs')).readFileSync(new URL('../js/wall.js', import.meta.url), 'utf8').split('const LIFT_FS')[1].split('}`')[0];
  assert.ok(lift.includes('#ifdef SOFT') && lift.indexOf('discard') > lift.indexOf('#endif'), 'nothing may be thrown away before the smooth curve is known: it reaches further than the four nearest points');
});

test('it follows nothing but the slide: the same slide twice is the same picture', () => {
  const w = new Wall({ quality: 'low' }); w.bake({ noise: {} }); const S = slide({ arms: 0.7 }), of = () => JSON.stringify([w.U.uF, w.U.uG, w.U.uA, w.R.uK, w.R.uTurn]);
  w.prepare(view(S), 1 / 60); const a = of(); w.prepare(view(slide({ d: 900, roll: 70 })), 1 / 60); assert.notEqual(of(), a); w.prepare(view(S), 1 / 7); assert.equal(of(), a);
});

test('one sees the slope crack first, and the cloud rises behind that before one looks ahead again', () => {
  const at = (t) => seen({ ...slide({ t, big: smooth(0, SLIDE.grow, t) ** 0.6, edge: 12, d: 12 + 2 * t, gap: 45 }) });
  for (let t = 0; t <= 0.9; t += 0.1) { const m = at(t); assert.ok(m.back < -5 && m.tall < 1, `${t} s: ${m.back} ${m.tall}`); } // less than -5, and there is not even the tongue at its foot
  const m = at(SLIDE.look); assert.ok(m.tall > 4 && m.back > 6, `${m.tall} ${m.back}`); let last = 0; for (let t = 0; t < 12; t += 0.1) { const { tall } = at(t); assert.ok(tall >= last - 1e-9); last = tall; } assert.ok(last > 0.99 * TALL);
});

test('it is not laid over the picture while none of it is in there, and always while some of it is', () => {
  const w = new Wall({ quality: 'low' }); w.bake({ noise: {} }); let left = 0, drawn = 0;
  const look = (S, yaw, tilt, aspect, off = 6) => { const v = view(S), dir = [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(yaw) * Math.cos(tilt)], { pos } = v.cam; pos[2] = v.rider[2] + off; v.fwd = dir; v.proj = perspective(1.1, aspect, 0.1, 4000); v.view = lookAt(pos, pos.map((p, i) => p + dir[i]), [0, 1, 0]); w.prepare(v); return asked(() => w.draw('fx', post))[0]; };
  assert.equal(look(slide({ gap: 70 }), 0, -0.3, 1.78), 0, 'far behind somebody who looks ahead'); assert.equal(look(slide({ gap: 70, arms: 0.008 }), 0, -0.3, 1.78), 0, 'also after a close call, for its arms never go quite to nothing');
  assert.equal(look(slide({ gap: 70 }), Math.PI, 0, 1.78), 2, 'they look round'); assert.equal(look(slide({ gap: 70, arms: 0.3 }), 0, -0.3, 1.78), 2, 'its arms are there'); assert.equal(look(slide({ gap: 20 }), 0, -0.3, 1.78), 2, 'it is close'); assert.equal(look(slide({ gap: -2, took: 0.1 }), 0, -0.3, 1.78) + asked(() => w.over.draw('fx', post))[0], 2, 'it has them');
  for (let i = 0; i < 400; i++) {
    const r = (k) => Math.abs(Math.sin(i * 12.9 + k * 78.2) * 43758.5) % 1, S = slide({ gap: 25 + 60 * r(1) }), yaw = 6.283 * r(2), tilt = -1.2 + 1.8 * r(3), aspect = r(4) < 0.5 ? 1.78 : 0.46;
    if (look(S, yaw, tilt, aspect)) { drawn++; continue; } left++; const { cam, proj, view: V } = w.look; assert.ok(S.d + cam.pos[2] < -30);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) assert.ok(sx / proj[0] * V[8] + sy / proj[5] * V[9] - V[10] < 1e-6, `a corner of the picture looks up the hill, ${i}`);
  }
  assert.ok(left > 30 && drawn > 200, `${left} ${drawn}`);
});

test('what it drives along is broken snow and not snowballs: half of it plates', () => {
  const w = new Wall({ quality: 'high' }); w.bake({ noise: {} }); const n = {}; for (const k of ['lump', 'plate']) w[k] = { draw: (q) => { n[k] = [q, w.B.uLie]; } };
  for (const [S, lie] of [[slide({}), 0], [slide({ took: 3, gap: -70 }), 1]]) { w.prepare(view(S)); w.draw('main'); assert.ok(Math.abs(n.lump[0] - n.plate[0]) <= 1 && n.lump[0] > 100); assert.equal(n.lump[1], lie); assert.ok(n.plate[1] > lie && n.plate[1] < lie + 0.5, 'dice of their own, or every plate would lie in a lump'); }
});

test('snow that streams over the ground is not painted onto the rider, a post or a stone', () => {
  const loose = part('void loose(', '\n}'); assert.ok(loose.includes('groundY(p.xz)'), 'the map is too coarse to tell the ground from somebody on it'); assert.ok(!/dFd[xy]/.test(loose), 'a slope out of neighbouring points breaks up into blocks on a body'); assert.ok(loose.includes('uHb.xz'), 'and none round the board');
});

test('the ray goes in small steps where the arms are seen edge on, and still gets through them to the crown behind', () => {
  const ray = part('const RAY_FS', '}`;'), [a, b] = [ray.match(/ mn=(.*?), e=env/)[1], ray.match(/ mn\*=(.*?);/)[1]], step = new Function('t', 'i', 'STEPS', 'gArm', 'behind', 'SLOW', 'float', 'smoothstep', 'mix', 'max', `return (${a})*(${b})`);
  const at = (...q) => step(...q, 44 / q[2], Number, (lo, hi, x) => smooth(lo, hi, x), (x, y, k) => x + (y - x) * k, Math.max), far = (n, arm, back) => { let t = 8; for (let i = 0; i < n; i++) t += at(t, i, n, arm, back); return t; };
  for (const n of source.match(/steps: \d+/g).map((q) => +q.slice(7))) {
    for (let i = 0; i < n * 0.3; i++) assert.equal(at(10, i, n, 1, 0), at(10, i, n, 0, 1), 'ahead no wider than anywhere else, or they fall into scraps');
    for (const back of [0, 1]) assert.ok(far(n, 1, back) > 90, `${n} steps: ${far(n, 1, back).toFixed(0)} m`);
  }
});

test('a floodlight does not burn it out', () => {
  const [, f] = part('const RAY_FS', '}`;').match(/C\+=A\*l\*(.*?);/); // however bright the lamp is, it adds less than the whole of one light, and less still where the cloud is dark
  const add = (l, lum) => { const clamp = (x, a, b) => Math.min(Math.max(x, a), b), js = f.replace(/dot\(C,vec3\(0\.33\)\)/, 'lum').replace(/dot\(sky\+sunC\*0\.3,vec3\(0\.33\)\)/, '1').replace(/max\(l\.r,max\(l\.g,l\.b\)\)/, 'l').replace(/\bmax\(/g, 'Math.max('); return l * new Function('lum', 'A', 'l', 'clamp', `return ${js}`)(lum, 1, l, clamp); };
  assert.ok(add(100, 1) < 0.7); assert.ok(add(100, 0.4) < 0.5 * add(100, 1), 'its folds stay'); assert.ok(add(0.1, 1) > 0.08, 'a dim one shines as before');
});

test('whoever is in it is rolled over by it, but not if they want less going on', () => {
  const w = new Wall({ quality: 'low' }); w.bake({ noise: {} }); const at = (roll) => { w.prepare(view(slide({ took: 0.4, gap: -3, roll }))); return w.R.uTurn; }; assert.ok(at(420) - at(400) > 1); w.calm = true; assert.equal(at(420), at(400));
});

test('what little of it is missing beside an outline is put back, or there is a bright rim', () => {
  const [, a, b] = part('const LIFT_FS', '}`;').match(/k=smoothstep\(([\d.]+),([\d.]+),/); assert.ok(+a <= 0.02 && +b <= 0.1, `${a} ${b}`);
});
