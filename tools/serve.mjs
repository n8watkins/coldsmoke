#!/usr/bin/env node
// node tools/serve.mjs [port]   serves the game at http://localhost:8080 (any static file server does the same job)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

// `before(request, response)` may answer first by returning true.
export function serve(port = 0, before = null) {
  return new Promise((done) => {
    const server = http.createServer((q, s) => {
      if (before && before(q, s)) return;
      let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
      if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
      s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(s);
    }).listen(port, () => done(server));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(+process.argv[2] || 8080);
  console.log(`Coldsmoke is at http://localhost:${server.address().port}`);
}
