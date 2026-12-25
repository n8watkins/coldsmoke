// Faults that were in the game once and must not come back. Each test carries the name its fault had in the report.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { levelOf } from '../js/levels.js';
import { smooth } from '../js/math.js';

// The mountain around the run: as the plan has it, and with something more, as another graphics card or another setting would see it.
const around = (p, more = 0) => ({ at(x, z) {
  const d = -z, u = Math.abs(x - p.at(p.cx, d));
  return p.at(p.P, d) + p.at(p.wallH, d) * smooth(0, 1, (u - p.at(p.W, d)) / p.at(p.wallW, d)) + more * Math.sin(x * 0.37) * Math.sin(z * 0.29);
} });
const worlds = {};
const world = (id, more = 0) => worlds[id + more] ||= (async () => {
  const level = levelOf(id), p = planCourse(level.seed || 1, level), region = around(p, more);
  return buildWorld(p, await sculpt(p, region, async () => {}), region, async () => {}, around(p));
})();

test('ride-7: trees, rocks and posts stand in the same places on every graphics setting', async () => {
  for (const id of ['old-growth', 'the-needle', 'top-to-bottom']) {
    const a = await world(id), b = await world(id, 3), places = (w) => ['trees', 'rocks', 'posts'].map((k) => {
      const D = w[k].data || w[k], n = w[k].data ? 8 : 4, out = [];
      for (let i = 0; i < D.length; i++) if (i % n !== 1) out.push(D[i]); // all but how high the ground is there
      return out;
    });
    assert.ok(Math.abs(a.terrainAt(225, -900) - b.terrainAt(225, -900)) + Math.abs(a.terrainAt(-215, -1500) - b.terrainAt(-215, -1500)) > 0.1, 'the two do differ');
    assert.deepEqual(places(a), places(b), id);
    for (let d = 0; d < 3900; d += 50) for (const x of [-190, -60, 0, 77, 190]) assert.equal(a.heightAt(x, -d), b.heightAt(x, -d), 'the run is the same');
  }
});
