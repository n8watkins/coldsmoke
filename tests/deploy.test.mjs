// What a push to main puts on the web. A mistake in wrangler.jsonc is not seen by anything that runs here: a trial run of wrangler takes it, and then the real one fails or
// throws the rooms away. So what must hold is written down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const at = (p) => new URL('../' + p, import.meta.url), text = readFileSync(at('wrangler.jsonc'), 'utf8'), C = JSON.parse(text.replace(/^\s*\/\/.*$/gm, ''));

test('every kind of object that the server uses exists, and is announced exactly once', () => {
  const index = readFileSync(at(C.main), 'utf8'), out = [...index.matchAll(/^export \{ (\w+) \} from '(\.\/[\w-]+\.js)';$/gm)].map(([, name, file]) => { assert.match(readFileSync(new URL(file, at(C.main)), 'utf8'), new RegExp(`^export class ${name} extends DurableObject`, 'm')); return name; });
  const used = C.durable_objects.bindings.map((b) => b.class_name), news = C.migrations.flatMap((m) => m.new_sqlite_classes); assert.deepEqual([...used].sort(), [...out].sort()); assert.deepEqual([...news].sort(), [...used].sort()); assert.equal(new Set(news).size, news.length); assert.deepEqual(C.durable_objects.bindings.map((b) => b.name), ['ROOM', 'DAY', 'BOARD']);
});

test('what has happened stays written as it was: the first entry is live, and nothing is ever deleted', () => {
  assert.deepEqual(C.migrations[0], { tag: 'v1', new_sqlite_classes: ['Room', 'Day'] }); assert.deepEqual(C.migrations[1], { tag: 'v2', new_sqlite_classes: ['Board'] }); assert.equal(new Set(C.migrations.map((m) => m.tag)).size, C.migrations.length);
  for (const m of C.migrations) assert.deepEqual(Object.keys(m), ['tag', 'new_sqlite_classes'], 'deleted_classes throws away everything that is stored, and the others move it'); assert.doesNotMatch(text, /deleted_classes|renamed_classes|transferred_classes/); assert.equal(C.name, 'coldsmoke');
});

test('the server is asked for rooms and boards, and every file it is made of is there', () => {
  assert.deepEqual(C.assets.run_worker_first.filter((p) => !p.startsWith('!')), ['/room/*', '/day/*']);
  const seen = new Set(), walk = (url) => { if (seen.has(url.href)) return; seen.add(url.href); assert(existsSync(url), url.href); for (const [, p] of readFileSync(url, 'utf8').matchAll(/^(?:import|export) .*from '(\.[^']+)';/gm)) walk(new URL(p, url)); }; walk(at(C.main));
  const size = [...seen].reduce((n, u) => n + readFileSync(new URL(u)).length, 0); assert(seen.size >= 12 && size < 250e3, `${seen.size} files, ${size} bytes: the free plan ends at a megabyte, packed`); assert(![...seen].some((u) => /course|physics|world/.test(u)), 'and nothing of the game itself');
});
