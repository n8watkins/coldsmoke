// node run.mjs  env ROOT, FLAGS, Q (query), W, H, DELAY(ms on js files), SET (settings json), CALM, N ; prints one line of JSON per load
import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
const E = process.env, root = E.ROOT || 'SCRATCH/w-load-page', { serve } = await import(root + '/tools/serve.mjs');
const asked = []; let t0 = 0;
const sv = await serve(0, (q, s) => { asked.push([Date.now() - t0, q.url]); if (E.DELAY && !q._late && /\.js/.test(q.url)) { q._late = true; setTimeout(() => { sv.emit('request', q, s); }, +E.DELAY); asked.pop(); return true; } return false; });
const b = await chromium.launch({ ...(E.HEAD && { channel: 'chromium', headless: false }), args: (E.FLAGS || '').split(' ').filter(Boolean) });
for (let n = 0; n < +(E.N || 1); n++) {
  const c = await b.newContext({ viewport: { width: +(E.W || 1280), height: +(E.H || 720) }, reducedMotion: E.CALM ? 'reduce' : 'no-preference' }), p = await c.newPage();
  if (E.SET) await c.addInitScript((s) => { if (!localStorage.getItem('coldsmoke.settings')) localStorage.setItem('coldsmoke.settings', s); }, E.SET);
  if (E.INIT) await c.addInitScript(E.INIT);
  await p.addInitScript((V) => {
    const L = window.__L = { msg: [], long: [], title: 0 }, W = window.Worker; const say = (k) => L.msg.push([Math.round(performance.now()), k]);
    if (W) window.Worker = class extends W { constructor(...a) { super(...a); say('worker made'); this.addEventListener('message', ({ data }) => say('msg ' + Object.keys(data || {}).map((k) => (typeof data[k] === 'number' || typeof data[k] === 'string' || data[k] === true ? k + '=' + String(data[k]).slice(0, 60) : k)).join())); } };
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) L.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'], buffered: true }); } catch {}
    if (V > 2) { let was = ''; new MutationObserver(() => { const t = [...document.querySelectorAll('.step')].map((e) => e.textContent.replace(/\d+%/, '')).join('|'); if (t !== was) { was = t; L.msg.push([Math.round(performance.now()), '## ' + t]); } }).observe(document, { childList: true, subtree: true, characterData: true }); }
    const look = () => { const r = !L.title && document.querySelector('.front .runs'); if (r && r.offsetHeight > 0) { L.title = Math.round(performance.now()); requestAnimationFrame(() => requestAnimationFrame(() => { L.seen = Math.round(performance.now()); })); } };
    new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true }); look();
  }, +(E.V || 0));
  p.on('console', (m) => { const t = m.text(); if (!/GPU stall|GL Driver|ERR_|Failed to load/.test(t)) console.error('  ', t.slice(0, 500)); }); p.on('pageerror', (e) => console.error('ERR', e.message.slice(0, 900)));
  asked.length = 0; t0 = Date.now(); await p.goto(`http://localhost:${sv.address().port}/index.html?${E.Q ?? 'q=low'}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => __L.seen, null, { timeout: 110000, polling: 200 }).catch((e) => console.error('no title')); await new Promise((r) => setTimeout(r, 400));
  const o = await p.evaluate(() => ({ ...__L, fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0) }));
  const all = o.long.filter((l) => l[0] < o.title), film = await p.evaluate(() => document.getElementById('film')?.hidden);
  console.log(JSON.stringify({ title: o.title, seen: o.seen, fcp: o.fcp, blocked: all.reduce((s, l) => s + l[1], 0), longest: Math.max(0, ...all.map((l) => l[1])), film }) + (E.V ? '\n' + o.msg.map((m) => m.join(' ')).join('\n') + '\n' + o.long.filter((l) => l[1] > 300).map((l) => l.join('+')).join(' ') : ''));
  if (E.V == 2) console.log(asked.map((a) => a.join(' ')).join('\n'));
  await c.close();
}
await b.close(); sv.close(); process.exit(0);
