#!/usr/bin/env node
// Films the autopilot riding the real game, frame by frame, so the clip is smooth however slowly this machine draws.
//   node tools/record.mjs out.mp4 seed=7 cond=1 from=1050 length=8        needs Playwright and ffmpeg
//   from, at        start this far down the run (metres), then skip this many seconds
//   length, fps     seconds and frames per second (30)
//   size, q, res    960x540, high, and the detail of the far mountains (as the game's own ?res)
//   bot, hud        another rider (1, 2, ...); hud=0 hides the signs
// The end of the name decides the format: .mp4, .webp or .gif
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const out = process.argv[2] || 'coldsmoke.mp4', arg = Object.fromEntries(process.argv.slice(3).map((a) => a.split('=')));
const num = (k, d) => (k in arg ? +arg[k] : d), fps = num('fps', 30), frames = Math.round(num('length', 8) * fps), [width, height] = (arg.size || '960x540').split('x').map(Number);

const server = await serve(), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 }), t0 = Date.now();
page.on('pageerror', (e) => { console.error('uncaught:', e.message); process.exitCode = 1; });
// Whoever rides here needs no hints.
await page.addInitScript(() => localStorage.setItem('coldsmoke.learned', JSON.stringify({ jump: 1, grab: 1, boost: 1, spin: 1, steer: 1 })));
const query = new URLSearchParams({ seed: num('seed', 7), cond: num('cond', 0), q: arg.q || 'high', ...(arg.res && { res: arg.res }) });
await page.goto(`http://localhost:${server.address().port}/dev/play.html?${query}`);
await page.waitForFunction('window.__ready || window.__error', null, { timeout: 280000, polling: 200 });
const wrong = await page.evaluate(() => window.__error); if (wrong) throw new Error(wrong);

await page.evaluate(async ({ from, at, bot, hud }) => {
  const { Physics } = await import('/js/physics.js'), { Autopilot } = await import('/js/autopilot.js'), g = window.__game, H = 1 / 60;
  g.held = true; g.fixedScale = 1; g.fit();
  g.ride = new Physics(g.world, g.bus); g.pilot = new Autopilot(g.world, { seed: bot }); g.bot = true; g.drop();
  if (from) g.ride.respawn(from);
  if (!hud) document.getElementById('ui').style.visibility = 'hidden';
  // Everything that moves by itself moves by our clock instead.
  const none = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() }, held = new WeakSet();
  const signs = () => {
    for (const a of document.getAnimations()) {
      if (!held.has(a)) { held.add(a); a.pause(); a.currentTime = 0; }
      const end = a.effect.getComputedTiming().endTime, t = (a.currentTime || 0) + H * 1000;
      if (t >= end) a.finish(); else a.currentTime = t;
    }
  };
  const step = () => { const cam = g.advance(H, none); g.ui.update(g.R, H); signs(); return cam; };
  // Tracks and spray are only worth drawing for the last few seconds before the clip.
  const update = { trails: g.trails.update, particles: g.particles.update };
  for (const k in update) g[k].update = () => {};
  for (let t = 0; t < at - 3.5; t += H) step();
  g.trails.reset(); for (const k in update) g[k].update = update[k];
  for (let t = Math.max(0, at - 3.5); t < at; t += H) step();
  window.__shoot = (n) => { let cam; for (let i = 0; i < n; i++) cam = step(); g.paint(cam); return g.state; };
}, { from: num('from', 0), at: num('at', 0), bot: num('bot', 1), hud: num('hud', 1) });

const codec = { mp4: ['-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'], webp: ['-c:v', 'libwebp_anim', '-q:v', '62', '-compression_level', '6', '-loop', '0'], gif: ['-loop', '0'] }[out.split('.').pop()];
const film = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', '-', ...codec, out], { stdio: ['pipe', 'inherit', 'inherit'] });
console.log(`ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await page.evaluate((n) => window.__shoot(n), 1);
for (let i = 0; i < frames; i++) {
  await page.evaluate((n) => window.__shoot(n), Math.round(60 / fps));
  const picture = await page.screenshot({ type: 'jpeg', quality: 95 });
  if (!film.stdin.write(picture)) await new Promise((go) => film.stdin.once('drain', go));
  if (i % fps === fps - 1) console.log(`${(i + 1) / fps} s of film after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
film.stdin.end(); await new Promise((go) => film.once('close', go));
await browser.close(); server.close();
