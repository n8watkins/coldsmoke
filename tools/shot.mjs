#!/usr/bin/env node
// node tools/shot.mjs 'page.html?query' out.png [width] [height] [--eval 'js'] [--timeout ms]
// Serves the repo on a free port, opens the page headless, waits for window.__ready, saves a screenshot.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const evalJs = opt('eval', null), timeout = +opt('timeout', 180000);
const [page = 'index.html', out = 'shot.png', w = 1280, h = 720] = argv;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
// /cache/* is a scratch store so dev pages can reuse slow bakes between runs.
const cache = path.join(os.tmpdir(), 'coldsmoke-cache');
fs.mkdirSync(cache, { recursive: true });
const server = http.createServer((q, s) => {
  if (q.url.startsWith('/cache/')) {
    const f = path.join(cache, path.basename(q.url));
    if (q.method === 'POST') { const w = fs.createWriteStream(f + '.' + process.pid); q.pipe(w); w.on('finish', () => { fs.renameSync(f + '.' + process.pid, f); s.end('ok'); }); return; }
    if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': 'application/octet-stream' }); fs.createReadStream(f).pipe(s); return;
  }
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(s);
}).listen(0, async () => {
  const b = await chromium.launch();
  let code = 0;
  try {
    const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
    p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver Message/.test(t)) console.log(`[${m.type()}] ${t}`); });
    p.on('pageerror', (e) => { console.log('[pageerror]', e.message); code = 1; });
    const t0 = Date.now();
    await p.goto(`http://localhost:${server.address().port}/${page}`);
    await p.waitForFunction(() => window.__ready || window.__error, null, { timeout, polling: 100 });
    const err = await p.evaluate(() => window.__error);
    if (err) { console.log('[error]', err); code = 1; }
    if (evalJs) console.log('eval:', JSON.stringify(await p.evaluate(evalJs)));
    const log = await p.evaluate(() => window.__log);
    if (log) console.log(log);
    await p.screenshot({ path: out, timeout: 120000 });
    console.log(`${out} after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } catch (e) { console.log('[harness]', e.message); code = 1; }
  await b.close(); server.close(); process.exit(code);
});
