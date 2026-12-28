// What nobody sees when it goes wrong, because the page starts all the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const js = new URL('../js/', import.meta.url), files = readdirSync(js).filter((f) => f.endsWith('.js'));

// Riding through a gate once called what hands a mountain over to the next: two methods of the signs had one name, and the second counts.
test('no class has two methods of one name', () => {
  let many = 0;
  for (const f of files) {
    let of = null, had = new Map();
    readFileSync(new URL(f, js), 'utf8').split('\n').forEach((line, i) => {
      const c = /^(?:export )?(?:default )?class (\w+)/.exec(line); if (c) { of = c[1]; had = new Map(); return; } if (/^}/.test(line)) of = null;
      const m = of && /^  ((?:static )?(?:get |set )?)(?:async )?\*? ?(#?[a-zA-Z_]\w*)\(.*\{/.exec(line); if (!m) return;
      const name = m[1] + m[2]; many++; assert(!had.has(name), `${f}: ${of}.${name} in line ${had.get(name)} and again in line ${i + 1}`); had.set(name, i + 1);
    });
  }
  assert(many > 900, `only ${many} methods: this does not look where they are`);
});

// The brightness of the picture was once behind the two slashes: somebody had put the note into the middle of the line.
test('no note swallows the code behind it', () => {
  const lost = []; for (const f of files) readFileSync(new URL(f, js), 'utf8').split('\n').forEach((line, i) => { const note = /[;,{})]\s*\/\/\s(.*)$/.exec(line)?.[1]; if (note && /[\w\])]\s*[-+*/]?=\s*[^=].*;\s*$/.test(note)) lost.push(`${f}:${i + 1} ${note}`); });
  assert.deepEqual(lost, []);
});

// The pages in dev/ once asked view.js for something that had gone from there, and stayed black for days: nobody plays on them, so nobody said so.
test('every page in dev/ and every tool finds what it imports from the game', async () => {
  globalThis.matchMedia ||= () => ({ matches: false }); const lost = []; let many = 0;
  for (const dir of ['../dev/', '../tools/']) for (const f of readdirSync(new URL(dir, js)).filter((f) => /\.(html|m?js)$/.test(f))) {
    for (const [, names, from] of readFileSync(new URL(dir + f, js), 'utf8').matchAll(/import \{([^}]*)\} from '\.\.\/js\/([\w-]+\.js)'/g)) {
      const has = await import(new URL(from, js)); for (const n of names.split(',').map((q) => q.split(' as ')[0].trim()).filter(Boolean)) { many++; if (!(n in has)) lost.push(`${dir.slice(3)}${f}: ${n} from ${from}`); }
    }
  }
  assert(many > 60, `only ${many} names`); assert.deepEqual(lost, []);
});
