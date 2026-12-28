// The shaders on their way through the compiler, with browsers of every temper: nobody waits longer than they have to, and the loading picture
// may never stand still for good. And the list of files that the page asks for at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const DONE = 0x91B1, LINK = 0x8B82;
// parallel: can be asked how far it is. done(name, o): is that one through? log: what it was told, in order.
function driver({ parallel = true, done = () => true } = {}) {
  const log = [], o = { log, lost: false };
  o.gl = new Proxy({ LINK_STATUS: LINK, ACTIVE_UNIFORMS: 1, INVALID_INDEX: -1 }, { get: (t, k) => t[k] ?? ({
    getExtension: (e) => (e === 'KHR_parallel_shader_compile' && parallel ? { COMPLETION_STATUS_KHR: DONE } : null), getParameter: () => 16, isContextLost: () => o.lost,
    createShader: () => ({}), shaderSource: (s, text) => { s.name = /\/\/ (\S+)/.exec(text)?.[1]; }, attachShader: (p, s) => { p.name = s.name; },
    createProgram: () => ({}), linkProgram: (p) => { log.push('start ' + p.name); }, getUniformBlockIndex: () => -1, getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    getProgramParameter: (p, k) => { if (k === DONE) return o.lost ? null : done(p.name, o); if (k === LINK) { log.push('finish ' + p.name); return !o.lost; } return 0; },
  }[k] ?? (typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({}))) });
  return o;
}
const { initGL, Program } = await import('../js/gl.js'), { Compiler, FIRST } = await import('../js/view.js');
// Two that are needed at once, one large, one small, one in between, and one that can be spared.
const LIST = { noisetex: 10, region: 10, middle: 50, large: 900, small: 1, skis: 950 }, NAMES = Object.keys(LIST);
function make(d, opts) {
  initGL({ getContext: () => d.gl }); const all = NAMES.map((name) => new Program(name, '', `// ${name}\n${' '.repeat(LIST[name])}`)), c = new Compiler({ spare: [all.at(-1)], ...opts }); c.bar = [];
  c.tick = (p) => { c.bar.push(p); d.log.push('bar'); }; assert.deepEqual(d.log, [], 'nothing is handed over before the loading picture can move'); return c;
}
const ended = (d) => d.log.filter((l) => l.startsWith('finish')).map((l) => l.slice(7)), rising = (bar) => bar.every((p, i) => i === 0 || p > bar[i - 1]);

test('a browser that compiles on the side gets everything at once, and the mountain waits only for what it needs', async () => {
  // The large one is through only once the middle one has been fetched: two timers can both be over before anybody looks, on a machine that is busy.
  const ready = new Set(['noisetex', 'region', 'small']), d = driver({ done: (n, o) => ready.has(n) || (n === 'large' && o.log.includes('finish middle')) }), c = make(d);
  await c.first(c.tick); assert.deepEqual(ended(d), ['noisetex', 'region']); assert.deepEqual(d.log.filter((l) => l.startsWith('start')).map((l) => l.slice(6)).sort(), [...NAMES].sort());
  setTimeout(() => ready.add('middle'), 20); await c.rest(c.tick);
  assert.deepEqual(ended(d).slice(2), ['small', 'middle', 'large']); assert.ok(rising(c.bar)); // and nobody waited for the skis
});
test('what this mountain does not need is not even started, unless the browser has nothing better to do', async () => {
  const idle = (d) => { initGL({ getContext: () => d.gl }); const all = NAMES.map((name) => new Program(name, '', `// ${name}\n${' '.repeat(LIST[name])}`)), wall = new Program('wall', '', `// wall\n${' '.repeat(990)}`), c = new Compiler({ spare: [all.at(-1)], idle: [wall] }); c.tick = () => {}; return { c, wall }; };
  for (const parallel of [true, false]) { const d = driver({ parallel }), { c } = idle(d); await c.first(c.tick); await c.rest(c.tick); assert.equal(ended(d).length, 6); assert.ok(!d.log.some((l) => l.includes('wall'))); assert.equal(c.done, c.all, 'the bar goes to its end'); }
  const d = driver({ done: (n) => n !== 'large' }), { c, wall } = idle(d); await c.first(c.tick); assert.ok(c.aside); assert.equal(d.log.filter((l) => l.startsWith('start')).at(-1), 'start wall', 'the last of all'); assert.ok(!wall.ready);
});
test('one that does them in turn is through with all of them before the mountain, and the bar moves after each', async () => {
  const d = driver(), c = make(d); await c.first(c.tick); assert.deepEqual(ended(d).sort(), [...NAMES].sort()); assert.equal(c.bar.length, 6); assert.equal(c.bar.at(-1), 1); assert.ok(rising(c.bar));
  assert.deepEqual(d.log.slice(0, 6), ['start noisetex', 'finish noisetex', 'bar', 'start region', 'finish region', 'bar']);
  await c.rest(c.tick); assert.equal(c.bar.length, 6);
});
test('one that cannot be asked always has a few ahead, never all of them, and the bar moves after each', async () => {
  const d = driver({ parallel: false }), c = make(d, { ahead: 2 }); await c.first(c.tick); await c.rest(c.tick); assert.equal(ended(d).length, 6); assert.equal(c.bar.at(-1), 1); assert.ok(rising(c.bar));
  let out = 0, most = 0; for (const l of d.log) { if (l.startsWith('start')) most = Math.max(most, ++out); if (l.startsWith('finish')) out--; } assert.equal(most, 2);
  assert.deepEqual(d.log.slice(0, 3), ['start noisetex', 'finish noisetex', 'bar'], 'the bar moves after the very first one');
});
test('a driver that never says "done" is not waited for for ever', { timeout: 5000 }, async () => {
  const d = driver({ done: () => false }), c = make(d, { patience: 60 }); await c.first(c.tick); await c.rest(c.tick); assert.equal(c.bar.at(-1), 1); assert.equal(ended(d).length, 6);
});
test('when the picture is lost on the way, the wait ends and the game hears of it', { timeout: 5000 }, async () => {
  let asked = 0; const c = make(driver({ done: (n, o) => { if (++asked > 12) o.lost = true; return false; } })); await assert.rejects(c.first(c.tick), /failed/);
  const ready = new Set(['noisetex', 'region', 'small']), d = driver({ done: (n) => ready.has(n) }), later = make(d); await later.first(later.tick); setTimeout(() => { d.lost = true; }, 40); await assert.rejects(later.rest(later.tick), /failed/);
});
test('the shaders that the mountain waits for are there under those names', () => {
  const all = fs.readdirSync(new URL('../js/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8')).join('\n');
  for (const name of FIRST) assert.ok(all.includes(`new Program('${name}'`), name);
});
test('the page asks for all its files at once: if this fails, run node tools/preload.mjs', async () => {
  const { page, modules } = await import('../tools/preload.mjs'), html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.ok(modules().length > 70); assert.equal(html, page(html));
});
