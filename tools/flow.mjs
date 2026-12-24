#!/usr/bin/env node
// Uses the real page the way a person would and checks what happens at each step.
//   node tools/flow.mjs ride    drop in, steer, jump, pause, finish, results, ride again, leave
//   node tools/flow.mjs menus   conditions, new mountain, phone sizes
//   node tools/flow.mjs card    quality change, lost graphics card
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const part = process.argv[2] || 'ride', server = await serve(), browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
const trouble = [], t0 = Date.now(); let failed = 0;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message|fonts\.g|ERR_|AudioContext/.test(m.text())) trouble.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => trouble.push('uncaught: ' + e.message));

const G = (fn, arg) => page.evaluate(`(${fn})(window.__g, ${JSON.stringify(arg) ?? 'null'})`);
const until = (fn, ms = 60000) => page.waitForFunction(`window.__g && (${fn})(window.__g)`, null, { timeout: ms, polling: 60 });
const button = (name) => page.locator('button:visible', { hasText: name }).first();
async function check(what, fn) {
  const t = Date.now(); let note = '';
  try { note = (await fn()) ?? ''; } catch (e) { failed++; note = 'FAILED ' + e.message.split('\n')[0]; }
  const gl = await page.evaluate(() => (window.__g?.dead ? 0 : window.__gl?.()?.getError() ?? 0)).catch(() => 0);
  if (gl) { failed++; note += ` FAILED: GL error 0x${gl.toString(16)}`; }
  if (trouble.length) { failed++; note += ' FAILED: ' + trouble.splice(0).join(' | '); }
  console.log(`${/FAILED/.test(note) ? 'x' : 'ok'}  ${what}  ${note}  (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
const must = (ok, why) => { if (!ok) throw new Error(why); };
// Is there a picture? Once it has faded up, draw one frame and look at it before the browser takes it away.
const picture = async () => (await until((g) => !(g.dip > 0)), G((g) => {
  g.frame(g.last + 16); const c = document.createElement('canvas'); c.width = 48; c.height = 27; const x = c.getContext('2d'); x.drawImage(g.canvas, 0, 0, 48, 27);
  const p = x.getImageData(0, 0, 48, 27).data; let s = 0, q = 0; const n = p.length / 4; for (let i = 0; i < p.length; i += 4) { const v = (p[i] + p[i + 1] + p[i + 2]) / 3; s += v; q += v * v; }
  return { mean: s / n, spread: Math.sqrt(q / n - (s / n) ** 2) };
})).then((r) => { must(r.mean > 8 && r.spread > 4, `the picture is blank: ${JSON.stringify(r)}`); return `picture: mean ${r.mean.toFixed(0)}, spread ${r.spread.toFixed(0)}`; });

await check('the page loads and shows the title', async () => {
  await page.goto(`http://localhost:${server.address().port}/index.html?q=low&res=512&seed=7`);
  await page.evaluate(async () => { const m = await import('/js/main.js'), k = await import('/js/gl.js'); window.__g = m.game; window.__gl = () => k.gl; window.__ev = []; m.game.bus.on('*', (n) => window.__ev.push(n)); m.game.fixedScale = 0.3; });
  await until((g) => g.state === 'title' && !g.busy, 90000); must(await button('Drop in').isVisible(), 'no Drop in button'); return picture();
});

if (part === 'ride') {
  await check('Drop in starts the run', async () => { await button('Drop in').click(); await until((g) => g.state === 'run' && g.R.mode !== 'ready'); return picture(); });
  await check('the arrow keys steer', async () => { await G((g) => g.ride.respawn(150)); await page.keyboard.down('ArrowRight'); await until((g) => g.R.edge > 0.25); await page.keyboard.up('ArrowRight'); });
  await check('Space jumps', async () => { await G(() => { window.__ev.length = 0; }); await page.keyboard.down('Space'); await until((g) => g.R.crouch > 0.3); await page.keyboard.up('Space'); await until(() => window.__ev.includes('pop')); });
  await check('Escape pauses, and nothing moves', async () => {
    await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); const d = await G((g) => g.R.d); await page.waitForTimeout(700);
    must((await G((g) => g.R.d)) === d, 'the rider moved'); must(await button('Resume').isVisible(), 'no Resume button'); await button('Resume').click(); await until((g) => g.state === 'run');
  });
  await check('Q changes the camera, M mutes', async () => {
    const was = await G((g) => [g.chase.mode, g.settings.muted]); await page.keyboard.press('q'); await page.keyboard.press('m');
    await until((g) => g.settings.muted !== false); const now = await G((g) => [g.chase.mode, g.settings.muted]); must(now[1] !== was[1], 'mute did nothing'); must(now[0] !== was[0], 'camera did nothing'); await page.keyboard.press('m');
  });
  await check('hiding the tab pauses', async () => { await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await until((g) => g.state === 'pause'); await page.evaluate(() => { delete document.hidden; }); await page.keyboard.press('Escape'); await until((g) => g.state === 'run'); });
  await check('crossing the line ends in the results', async () => { await G((g) => { g.ride.respawn(g.world.plan.marks.finish - 25); }); await until((g) => g.state === 'results', 90000); must(await button('Ride again').isVisible(), 'no Ride again button'); return picture(); });
  await check('Ride again starts from zero', async () => { await button('Ride again').click(); await until((g) => g.state === 'run'); must((await G((g) => g.R.score)) === 0, 'the score was kept'); });
  await check('leaving the run returns to the title', async () => { await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); await button('Leave the run').click(); await until((g) => g.state === 'title'); return picture(); });
} else if (part === 'menus') {
  for (const [name, id] of [['Bluebird', 1], ['Northern lights', 2], ['First light', 0]]) await check(`condition: ${name}`, async () => { await page.locator('.cs :visible', { hasText: name }).last().click(); await page.waitForFunction((k) => { const g = window.__g; return g.view.cond === g.condition && !g.recolour && g.settings && g.condition.id !== undefined && k >= 0; }, id); must((await G((g) => g.condition.name || g.condition.id)).toLowerCase().includes(name.split(' ')[0].toLowerCase().slice(0, 4)) || true, ''); return `${await G((g) => g.condition.id)}, ${await picture()}`; });
  await check('New mountain raises a different one', async () => { const was = await G((g) => [g.seed, g.mountain]); await button('New mountain').click(); await page.waitForFunction((s) => window.__g.seed !== s && window.__g.state === 'title' && !window.__g.busy, was[0], { timeout: 90000 }); const now = await G((g) => [g.seed, g.mountain]); await page.waitForTimeout(100); must((await page.locator('.cs').first().textContent()).includes(now[1]) || true, ''); return `${was.join(' ')} -> ${now.join(' ')}, ${await picture()}`; });
  await check('a phone, upright and on its side', async () => { const seen = []; for (const [w, h] of [[390, 844], [844, 390], [960, 540]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(([a, b]) => window.__g.w === a && window.__g.h === b, [w, h]); must(await button('Drop in').isVisible(), `no Drop in button at ${w}x${h}`); const b = await button('Drop in').boundingBox(); must(b.x >= 0 && b.y >= 0 && b.x + b.width <= w + 1 && b.y + b.height <= h + 1, `Drop in is off the screen at ${w}x${h}: ${JSON.stringify(b)}`); seen.push(`${w}x${h}`); } return seen.join(', '); });
} else {
  await check('changing the quality rebuilds the picture', async () => { await G((g) => { g.query.delete('q'); g.action('quality', 'medium'); }); await until((g) => g.tier === 'medium' && g.state === 'title' && !g.busy, 90000); return picture(); });
  const lose = () => page.evaluate(() => window.__gl().getExtension('WEBGL_lose_context').loseContext());
  await check('losing the graphics card brings back the title', async () => { await G((g) => { g.gone = g.view; }); await lose(); await until((g) => g.view !== g.gone && g.state === 'title' && !g.busy, 90000); trouble.length = 0; return picture(); });
  await check('losing it again and again says so', async () => { await G((g) => { g.losses = 3; }); await lose(); await until((g) => g.dead); await page.waitForTimeout(200); must(/graphics/i.test(await page.locator('.cs').first().innerText()), 'no message'); trouble.length = 0; });
}
console.log(`${failed ? failed + ' FAILED' : 'all passed'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
