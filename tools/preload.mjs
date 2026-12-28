#!/usr/bin/env node
// node tools/preload.mjs   writes the list of modules into index.html, so that a browser fetches them all at once. By itself it finds them
// in rounds, each only after the one before has been read: main.js, what that imports, what those import... Run it when a file joins or leaves js/.
// And in the same way the list for the thread that paints the loading picture. It asks later than the page but needs its own first, so those of the page say that they can wait.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), START = '<!-- modules: node tools/preload.mjs -->\n', END = '<!-- /modules -->\n';

// Everything the page imports on its way up, nearest first.
export function modules(...from) {
  const found = from.length ? from : ['main.js'];
  for (const f of found) for (const [, g] of fs.readFileSync(path.join(root, 'js', f), 'utf8').matchAll(/^\s*(?:import|export)\b[^;'"]*?from\s*'\.\/([\w.-]+)'|^\s*import\s*'\.\/([\w.-]+)'/gm)) if (g && !found.includes(g)) found.push(g);
  return found;
}
const CAST = /(\/\*cast: node tools\/preload\.mjs\*\/)'[^']*'(\/\*end\*\/)/;
export const cast = () => modules('opening-worker.js', ...['rider', 'looks', 'pose', 'skipose', 'clothes', 'skis'].map((f) => f + '.js')); // the six it asks for itself, see `tailor`
export function page(html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')) {
  html = html.replace(CAST, (_, a, b) => `${a}'${cast().map((f) => f.slice(0, -3)).join(' ')}'${b}`);
  const list = START + modules().slice(1).map((f) => `<link rel=modulepreload href=js/${f} fetchpriority=low>\n`).join('') + END, a = html.indexOf(START);
  return a < 0 ? html.replace('<style>', () => list + '<style>') : html.slice(0, a) + list + html.slice(html.indexOf(END) + END.length);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { fs.writeFileSync(path.join(root, 'index.html'), page()); console.log(`${modules().length} modules`); }
