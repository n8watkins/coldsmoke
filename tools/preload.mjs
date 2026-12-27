#!/usr/bin/env node
// node tools/preload.mjs   writes the list of modules into index.html, so that a browser fetches them all at once. By itself it finds them
// in rounds, each only after the one before has been read: main.js, what that imports, what those import... Run it when a file joins or leaves js/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), START = '<!-- modules: node tools/preload.mjs -->\n', END = '<!-- /modules -->\n';

// Everything the page imports on its way up, nearest first.
export function modules() {
  const found = ['main.js'];
  for (const f of found) for (const [, g] of fs.readFileSync(path.join(root, 'js', f), 'utf8').matchAll(/^\s*(?:import|export)\b[^;'"]*?from\s*'\.\/([\w.-]+)'|^\s*import\s*'\.\/([\w.-]+)'/gm)) if (g && !found.includes(g)) found.push(g);
  return found;
}
export function page(html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')) {
  const list = START + modules().slice(1).map((f) => `<link rel="modulepreload" href="js/${f}">\n`).join('') + END, a = html.indexOf(START);
  return a < 0 ? html.replace('<style>', () => list + '<style>') : html.slice(0, a) + list + html.slice(html.indexOf(END) + END.length);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { fs.writeFileSync(path.join(root, 'index.html'), page()); console.log(`${modules().length} modules`); }
