// The shaders on their way through the compiler, with drivers of every temper: the loading picture may never stand still for good.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const DONE = 0x91B1, LINK = 0x8B82;
// parallel: can be asked how far it is. done(n): is program n through? log: what it was told, in order.
function driver({ parallel = true, done = () => true } = {}) {
  const log = [], o = { log, lost: false }; let n = 0;
  o.gl = new Proxy({ LINK_STATUS: LINK, ACTIVE_UNIFORMS: 1, INVALID_INDEX: -1 }, { get: (t, k) => t[k] ?? ({
    getExtension: (e) => (e === 'KHR_parallel_shader_compile' && parallel ? { COMPLETION_STATUS_KHR: DONE } : null), getParameter: () => 16, isContextLost: () => o.lost,
    createProgram: () => ({ n: n++ }), linkProgram: (p) => { log.push('start ' + p.n); }, getUniformBlockIndex: () => -1, getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    getProgramParameter: (p, k) => { if (k === DONE) return o.lost ? null : done(p.n, o); if (k === LINK) { log.push('finish ' + p.n); return !o.lost; } return 0; },
  }[k] ?? (typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({}))) });
  return o;
}
const { initGL, Program } = await import('../js/gl.js'), { compileAll } = await import('../js/view.js');
async function load(d, count, patience) {
  initGL({ getContext: () => d.gl }); for (let i = 0; i < count; i++) new Program('p' + i, '', '');
  assert.deepEqual(d.log, [], 'nothing is handed over before the loading picture can move'); const bar = []; await compileAll((p) => { bar.push(p); d.log.push('bar'); }, patience); return bar;
}

test('a driver that takes one after the other is given one at a time, and the bar moves after each', async () => {
  for (const parallel of [true, false]) {
    const d = driver({ parallel }), bar = await load(d, 4);
    assert.deepEqual(d.log, [0, 1, 2, 3].flatMap((i) => ['start ' + i, 'finish ' + i, 'bar'])); assert.deepEqual(bar, [0.25, 0.5, 0.75, 1]);
  }
});
test('a driver that can do many at once gets them all, and a slow one holds up nobody else', async () => {
  let asked = 0; const d = driver({ done: (n) => ++asked > (n === 0 ? 12 : 4) }), bar = await load(d, 4);
  assert.deepEqual(d.log.slice(0, 4), ['start 0', 'start 1', 'start 2', 'start 3']); assert.equal(d.log.at(-2), 'finish 0'); assert.equal(bar.length, 4); assert.equal(bar.at(-1), 1);
});
test('a driver that never says "done" is not waited for for ever', { timeout: 5000 }, async () => {
  const bar = await load(driver({ done: () => false }), 3, 60); assert.equal(bar.at(-1), 1);
});
test('when the picture is lost on the way, the wait ends and the game hears of it', { timeout: 5000 }, async () => {
  let asked = 0; await assert.rejects(load(driver({ done: (n, o) => { if (++asked > 6) o.lost = true; return false; } }), 3), /failed/);
});
