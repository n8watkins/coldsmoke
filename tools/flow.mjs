#!/usr/bin/env node
// Uses the real page the way a person would and checks what happens at each step.
//   node tools/flow.mjs ride            choose a level, read the briefing, drop in, steer, jump, pause, finish, go on to the next one, leave
//   node tools/flow.mjs menus           every briefing, Free Ride's mountains and lights, phone sizes, the wardrobe
//   node tools/flow.mjs endless         the run without a finish: from one mountain to the next, a pause, the end of it, once more, and what is remembered
//   node tools/flow.mjs avalanche       the run with one behind you: its sign, the look back, a pause, a crossing, how it ends either way, and what is remembered
//   node tools/flow.mjs daily [up|gone]  the run of the day: title, briefing, who rides beside you, results, under what name; with a board (up), and with one that is down or never answers (gone)
//   node tools/flow.mjs lessons [touch] a beginner who does what the boards of First Tracks say, and nothing else
//   node tools/flow.mjs levels [id..]   a bot rides every level to the end, with the screen watched all the way
//   node tools/flow.mjs gear            board or skis: from the title, in the middle of a run, and after coming back another day
//   GEAR=ski node tools/flow.mjs ...     any of them on skis
//   node tools/flow.mjs radio           the radio: its page, songs and stations with mouse, keys and a thumb, on the title, on the ride and on the pause, and the next day
//   node tools/flow.mjs card            quality change, lost graphics card
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { serve } from './serve.mjs';
import { AVALANCHE, LEVELS, ENDLESS } from '../js/levels.js';
import { MOVES, describeGoal } from '../js/goals.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const [part = 'ride', ...only] = process.argv.slice(2), server = await serve(0, (q, s) => board(q, s)), browser = await chromium.launch();
// A board of the day that says what it is told to: 'ok', 'down' or 'never'. What a real one takes and refuses is in tests/board.test.mjs.
const hall = { mode: 'ok', asked: 0, handed: [], rows: ['Maja', 'Frosty Otter', 'Tom', '', 'Ida'].map((name, i) => ({ id: `${i}`.repeat(16), rev: 1, gen: 1, name, look: '', gear: 'board', score: 60000 - i * 9000, time: 120, total: 60000 - i * 9000 })) };
function board(q, s) {
  const n = +/^\/day\/(\d+)/.exec(q.url)?.[1]; if (!n) return false; hall.asked++;
  const tell = (code, m) => { s.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); s.end(JSON.stringify(m)); }, view = () => ({ v: 1, n, rev: hall.handed.length + 1, of: hall.rows.length, bins: Array(64).fill(0), rows: hall.rows });
  if (hall.mode === 'never') return true; if (hall.mode === 'down') { tell(503, { why: 'off' }); return true; } if (/^\/day\/\d+\//.test(q.url)) { ghost(n).then((B) => { s.writeHead(200, { 'content-type': 'application/octet-stream' }); s.end(B); }); return true; } if (q.method === 'GET') { tell(200, view()); return true; }
  const parts = []; q.on('data', (d) => parts.push(d)).on('end', () => {
    const all = Buffer.concat(parts), m = JSON.parse(all.subarray(2, 2 + all.readUInt16LE(0))), id = createHash('sha256').update(n + m.key).digest('hex').slice(0, 16), total = m.score; hall.handed.push(m); // in this one the time does not matter
    hall.rows = [...hall.rows.filter((o) => o.id !== id), { id, rev: hall.handed.length, gen: m.gen, name: m.name, look: m.look, gear: m.gear, score: m.score, time: m.time, total }].sort((a, b) => b.total - a.total); tell(200, { id, place: hall.rows.findIndex((o) => o.id === id) + 1, name: m.name, board: view() });
  }); return true;
}
// Everybody on it has ridden like the autopilot, on the mountain that is up today.
let tape; const ghost = (n) => (tape ||= (async () => {
  const [{ dayLevel }, { build }, { taped }, { pack }] = await Promise.all(['../js/daily.js', './days.mjs', '../tests/madeup.mjs', '../js/standings.js'].map((f) => import(f))); return Buffer.from(await pack(taped(await build(dayLevel(n))).states));
})());
if (part === 'daily') await ghost((await import('../js/days.js')).dayOf(Date.now())); // it takes longer than the page would wait for an answer
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
const trouble = [], t0 = Date.now(); let failed = 0;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message|fonts\.g|ERR_|AudioContext/.test(m.text()) && !(hall.mode === 'down' && /503/.test(m.text()))) trouble.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => trouble.push('uncaught: ' + e.message));

const G = (fn, arg) => page.evaluate(`(${fn})(window.__g, ${JSON.stringify(arg) ?? 'null'})`);
const until = (fn, ms = 60000) => page.waitForFunction(`window.__g && (${fn})(window.__g)`, null, { timeout: ms, polling: 60 });
const button = (name) => page.locator('button:visible', { hasText: name }).first();
// A screen that has just come up ignores clicks for a moment, so that one meant for the last screen does not go through.
const click = async (name) => { await page.waitForTimeout(720); await button(name).click(); };
const read = () => page.locator('.cs').first().innerText();
const must = (ok, why) => { if (!ok) throw new Error(why); };
async function check(what, fn) {
  const t = Date.now(); let note = '';
  try { note = (await fn()) ?? ''; } catch (e) { failed++; note = 'FAILED ' + e.message.split('\n')[0]; }
  const gl = await page.evaluate(() => (window.__g?.dead ? 0 : window.__gl?.()?.getError() ?? 0)).catch(() => 0);
  if (gl) { failed++; note += ` FAILED: GL error 0x${gl.toString(16)}`; }
  if (trouble.length) { failed++; note += ' FAILED: ' + trouble.splice(0).join(' | '); }
  console.log(`${/FAILED/.test(note) ? 'x' : 'ok'}  ${what}  ${note}  (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}
// Is there a picture? Once it has faded up, draw one frame and look at it before the browser takes it away.
const picture = async () => (await until((g) => !(g.dip > 0)), G((g) => {
  g.frame(g.last + 16); const c = document.createElement('canvas'); c.width = 48; c.height = 27; const x = c.getContext('2d'); x.drawImage(g.canvas, 0, 0, 48, 27);
  const p = x.getImageData(0, 0, 48, 27).data; let s = 0, q = 0; const n = p.length / 4; for (let i = 0; i < p.length; i += 4) { const v = (p[i] + p[i + 1] + p[i + 2]) / 3; s += v; q += v * v; }
  return { mean: s / n, spread: Math.sqrt(q / n - (s / n) ** 2) };
})).then((r) => { must(r.mean > 8 && r.spread > 4, `the picture is blank: ${JSON.stringify(r)}`); return `picture: mean ${r.mean.toFixed(0)}, spread ${r.spread.toFixed(0)}`; });
// From the title to the briefing of a level, with its mountain standing behind it.
const choose = async (level) => { await click(level.name); await until((g) => g.state === 'brief' && g.ready && !g.busy, 90000); must(await button('Drop in').isVisible(), 'no Drop in button'); };
const dropIn = async () => { await click('Drop in'); await until((g) => g.state === 'run' && g.R.mode !== 'ready'); };

const known = () => page.evaluate(async () => { const m = await import('/js/main.js'), k = await import('/js/gl.js'); window.__g = m.game; window.__gl = () => k.gl; window.__ev = []; m.game.bus.on('*', (n) => window.__ev.push(n)); m.game.fixedScale = 0.3; });
await check('the page loads and shows the title', async () => {
  await page.goto(`http://localhost:${server.address().port}/index.html?q=low&res=512${part === 'daily' ? '&rooms' : ''}${process.env.GEAR ? '&gear=' + process.env.GEAR : ''}`);
  await known(); await until((g) => g.state === 'title' && !g.busy, 90000); for (const l of LEVELS) must(await button(l.name).isVisible(), `${l.name} is not on the title`); return picture();
});

// Time without drawing: `steps` sixtieths of a second at once, painting one in 40 of them. `window.__hands(game, said)` lists the
// keys to hold; they are pressed as real keys, or as thumbs on the glass.
const run = (steps) => G((g, steps) => {
  const seen = window.__seen ||= { t: 0, down: [] }, on = (c) => seen.down.includes(c), key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
  const hold = (codes) => { for (const c of codes) if (!on(c) && !window.__touch) key('keydown', c); for (const c of seen.down) if (!codes.includes(c) && !window.__touch) key('keyup', c); seen.down = codes;
    if (window.__touch) g.input.setTouch({ steer: on('ArrowRight') - on('ArrowLeft'), pitch: on('ArrowUp') - on('ArrowDown'), jump: on('Space'), boost: false, grab: on('KeyJ') ? 'indy' : null }); };
  g.held = true;
  for (let i = 0; i < steps && g.state === 'run'; i++) {
    if (window.__hands) { hold(window.__hands(g, window.__said)); window.__said.since += 1 / 60; }
    g.input.last = performance.now() - 1000 / 60; const cam = g.advance(1 / 60); g.ui.update(g.R, 1 / 60); seen.t += 1 / 60;
    if (seen.t * 60 % 40 < 1) g.paint(cam);
  }
  return { state: g.state, d: g.R.d, t: seen.t, mode: g.R.mode };
}, steps);
const ride = async (limit) => { for (;;) { const s = await run(240); if (s.state !== 'run') { await G((g) => { g.held = false; g.last = performance.now(); }); return s; } must(s.t < limit, `still at ${s.d.toFixed(0)} m (${s.mode}) after ${s.t.toFixed(0)} s`); } };
const finish = async () => { await G((g) => { window.__seen = null; g.ride.respawn(g.world.plan.marks.finish - 25); }); must((await ride(60)).state === 'results', 'no results after the finish'); };

// Everything you may want to press has to be on the screen, whatever its shape. The list of levels scrolls.
const sizes = async (names) => { const seen = []; for (const [w, h] of [[390, 844], [844, 390], [360, 640], [960, 540]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(([a, b]) => window.__g.w === a && window.__g.h === b, [w, h]); await page.waitForTimeout(900);
  for (const name of names) { must(await button(name).isVisible(), `no ${name} button at ${w}x${h}`); await button(name).scrollIntoViewIfNeeded(); const b = await button(name).boundingBox(); must(b.x >= 0 && b.y >= 0 && b.x + b.width <= w + 1 && b.y + b.height <= h + 1, `${name} is off the screen at ${w}x${h}: ${JSON.stringify(b)}`); }
  seen.push(`${w}x${h}`); } return seen.join(', '); };

if (part === 'ride') {
  const [first, second] = LEVELS;
  await check('a level opens its briefing', async () => { await choose(first); const said = await read(); for (const goal of first.goals) must(said.includes(describeGoal(goal).text), `the briefing does not say "${describeGoal(goal).text}"`); return picture(); });
  await check('back to all levels, and in again', async () => { await click('All levels'); await until((g) => g.state === 'title'); await choose(first); });
  await check('Drop in starts the run', async () => { await dropIn(); return picture(); });
  await check('the arrow keys steer', async () => { await G((g) => { g.lessons.stop(); g.ride.respawn(150); }); await page.keyboard.down('ArrowRight'); await until((g) => g.R.edge > 0.25); await page.keyboard.up('ArrowRight'); });
  await check('Space jumps', async () => { await G(() => { window.__ev.length = 0; }); await page.keyboard.down('Space'); await until((g) => g.R.crouch > 0.3); await page.keyboard.up('Space'); await until(() => window.__ev.includes('pop')); });
  await check('Escape pauses, and nothing moves', async () => {
    await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); const d = await G((g) => g.R.d); await page.waitForTimeout(700);
    must((await G((g) => g.R.d)) === d, 'the rider moved'); must(await button('Resume').isVisible(), 'no Resume button'); await click('Resume'); await until((g) => g.state === 'run');
  });
  await check('Q changes the camera, M mutes', async () => {
    const was = await G((g) => [g.chase.mode, g.settings.muted]); await page.keyboard.press('q'); await page.keyboard.press('m');
    await until((g) => g.settings.muted !== false); const now = await G((g) => [g.chase.mode, g.settings.muted]); must(now[1] !== was[1], 'mute did nothing'); must(now[0] !== was[0], 'camera did nothing'); await page.keyboard.press('m');
  });
  await check('hiding the tab pauses', async () => { await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await until((g) => g.state === 'pause'); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await click('Resume'); await until((g) => g.state === 'run'); });
  await check('crossing the line ends in the results', async () => { await finish(); must(await button(`Next: ${second.name}`).isVisible(), 'no way on to the next level'); must(await button('All levels').isVisible(), 'no way back to all levels'); return picture(); });
  await check('riding again starts from zero', async () => { await click(/Ride again|Try again/); await until((g) => g.state === 'run'); must((await G((g) => g.R.score)) === 0, 'the score was kept'); await finish(); });
  await check('the next level comes with its own mountain', async () => { const was = await G((g) => g.seed); await click(`Next: ${second.name}`); await until((g) => g.state === 'brief' && g.ready && !g.busy, 90000); must((await G((g) => g.seed)) !== was, 'the mountain is the same'); must((await read()).includes(second.name), 'the briefing is of another level'); return picture(); });
  await check('leaving the run returns to the levels', async () => { await dropIn(); await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); await click('Leave the run'); await until((g) => g.state === 'title' || g.state === 'brief'); return picture(); });
} else if (part === 'menus') {
  for (const level of LEVELS) await check(`the briefing of ${level.name}`, async () => {
    if (await G((g) => g.state) !== 'title') { await click('All levels'); await until((g) => g.state === 'title'); }
    await choose(level); const said = await read(); must(said.includes(level.name), 'its name is missing');
    for (const g of level.goals) must(said.includes(describeGoal(g).text) || (g.kind === 'score' && said.includes(g.n.toLocaleString('en-US'))), `it does not say "${describeGoal(g).text}"`); return picture();
  });
  for (const [name, id] of [['Bluebird', 1], ['Northern lights', 2], ['First light', 0]]) await check(`Free Ride: ${name}`, async () => { await page.locator('.cs :visible', { hasText: name }).last().click(); await page.waitForFunction((k) => { const g = window.__g; return g.view.cond === g.condition && !g.recolour && g.condition.id === ['dawn', 'bluebird', 'aurora'][k] && !(g.dip > 0); }, id, { timeout: 60000 }); return picture(); });
  await check('Free Ride: a mountain of its own, and another one each time', async () => {
    const taken = LEVELS.filter((l) => l.seed).map((l) => l.seed), seen = [await G((g) => g.seed)], free = LEVELS.at(-1);
    for (let i = 0; i < 2; i++) { await click('All levels'); await until((g) => g.state === 'title'); await choose(free); seen.push(await G((g) => g.seed)); }
    must(new Set(seen).size === seen.length && !seen.some((s) => taken.includes(s)), `mountains ${seen.join(', ')}`); return `mountains ${seen.join(', ')}`;
  });
  await check('Free Ride: New mountain raises a different one', async () => { const was = await G((g) => [g.seed, g.mountain]); await click('New mountain'); await page.waitForFunction((s) => window.__g.seed !== s && window.__g.state === 'brief' && window.__g.ready && !window.__g.busy, was[0], { timeout: 90000 }); return picture(); });
  await check('the briefing on a phone, upright and on its side', () => sizes(['Drop in', 'All levels', 'New mountain']));
  await check('all levels on a phone, upright and on its side', async () => { await click('All levels'); await until((g) => g.state === 'title'); return sizes(LEVELS.map((l) => l.name)); });
  await check('how far somebody has come fits on its board, however wide the page', async () => {
    await G((g) => { for (const e of document.querySelectorAll('.trips .asks')) e.textContent = 'Farthest: 123.4\u00a0km'; }); const seen = [];
    for (const [width, height] of [[820, 1080], [700, 860], [1280, 720], [960, 540], [390, 844], [360, 640], [844, 390], [667, 375]]) {
      await page.setViewportSize({ width, height }); await page.waitForFunction(([a, b]) => window.__g.w === a && window.__g.h === b, [width, height]); await page.waitForTimeout(200);
      const out = await page.evaluate(() => [...document.querySelectorAll('.trips .run')].map((b) => { const box = b.getBoundingClientRect(), words = document.createRange(); words.selectNodeContents(b.querySelector('.asks')); return words.getBoundingClientRect().right - box.right; })); must(out.length === 2 && out.every((o) => o < 0), `cut off at ${width}x${height}: ${out}`); seen.push(`${width}x${height}`);
    } await page.setViewportSize({ width: 960, height: 540 }); return seen.join(', ');
  });
  // Opened while the mountain is still going up, the wardrobe has to stay, and somebody has to stand in it once there is snow to stand on.
  await check('the wardrobe: opened while a level loads, something changed, tried and taken back, on every shape of page', async () => {
    const back = async (s) => { await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForFunction((k) => window.__g.state === k, s); }, look = () => G((g) => ({ ...g.settings.look })), cell = (row, i) => page.locator(`[data-row="${row}"] .cell`).nth(i).click();
    await page.locator('button:visible', { hasText: LEVELS[2].name }).first().click(); await click('Wardrobe'); await until((g) => g.state === 'fitting'); await until((g) => g.ready && !g.busy && g.R === g.mirror.R, 90000); const was = await look();
    const shapes = await sizes(['Outfits', 'Extras', 'Surprise me', 'Done']); await click('Head'); await cell('head', 3); must((await G((g) => g.rider.wear.head)) === 'ears', 'nothing to see of what is tried on'); must((await look()).head === was.head, 'kept something that has yet to be won');
    await click('Jacket'); await cell('main', 13); const now = await look(); must(now.main !== was.main, 'no other colour'); await back('brief'); must((await G((g) => g.rider.wear.head)) === was.head, 'still wearing what was only tried on'); must((await look()).main === now.main, 'forgot the colour'); await back('title'); return shapes;
  });
} else if (part === 'endless' || part === 'avalanche') {
  const stands = (ms = 90000) => until((g) => g.state === 'brief' && g.ready && !g.busy, ms), hill = () => G((g) => [g.seed, g.level.kind, g.level.taste, g.endless.first() === g.level]);
  // The next mountain all at once, and then down to the cloud and through it, with nobody at the keys.
  const onwards = async () => {
    await page.evaluate(async () => { const e = window.__g.endless; while (!e.next && e.on) { e.slices.run(40); await new Promise((ok) => setTimeout(ok)); } });
    const n = await G((g) => { const e = g.endless, { way } = e; g.ride.respawn(g.world.plan.marks.finish - 60); e.way = way; return e.n; }); // with an avalanche about, being set down further on does not count: here it is to
    for (let i = 0; (await G((g) => g.endless.n)) === n; i++) { must(i < 12, 'the next mountain never came'); must((await run(60)).state === 'run', 'the run ended'); }
    await G((g) => { g.held = false; g.last = performance.now(); });
  };
  if (part === 'avalanche') {
    const behind = () => page.locator('.behind').innerText().then((s) => s.replace(/\s+/g, ' ').trim()), wall = (gap) => G((g, m) => { const S = g.R.slide; S.d = g.R.d - m; S.gap = m; }, gap), still = () => G((g) => { g.held = false; g.last = performance.now(); });
    // Down the hill without drawing much of it, until this is so.
    const till = async (fn, why, most = 40) => { for (let i = 0; !await G(fn); i++) { must(i < most, why); must((await run(30)).state === 'run' || await G(fn), `${why}: the run ended`); } };
    await check('the arrow keys reach it on the title', async () => {
      await page.waitForTimeout(720); await page.locator('.cs button:visible', { hasText: ENDLESS.name }).first().focus(); await page.keyboard.press('ArrowRight'); const on = await page.evaluate(() => document.activeElement?.value); must(on === AVALANCHE.id, `the ring is on ${on}`);
      const seen = await sizes([ENDLESS.name, AVALANCHE.name]); await page.setViewportSize({ width: 960, height: 540 }); return seen;
    });
    await check('its briefing says what to know, and asks for no kind of country', async () => { await choose(AVALANCHE); const said = await read(); for (const s of ['It comes from above', 'Tricks fill your boost', 'Boost gets you away', '20 to 50 m', 'to look back', 'First light']) must(said.includes(s), `it does not say "${s}"`); must(!/Jumps\n|Farthest/.test(said), 'tastes, or a record already'); return picture(); });
    await check('another light, and another mountain', async () => { await page.locator('.cs :visible', { hasText: 'Bluebird' }).last().click(); await until((g) => g.level.light === 'bluebird'); await stands(); const [was] = await hill(); await click('New mountain'); await page.waitForFunction((s) => window.__g.seed !== s, was); await stands(); });
    await check('on a phone, upright and on its side', async () => { const s = await sizes(['Drop in', 'All levels', 'New mountain', 'Settings']); await page.setViewportSize({ width: 960, height: 540 }); return s; });
    await check('it breaks loose once they are under way, and a sign says how far behind it is', async () => {
      await dropIn(); must(!await page.locator('.behind').isVisible(), 'a sign with nothing behind them'); await till((g) => g.R.slide.on && g.R.slide.t > 0.5, 'it never broke loose'); must(/Avalanche!/.test(await read()), 'nothing says so'); must(await page.locator('.behind').isVisible(), 'no sign');
      const said = await behind(), gap = await G((g) => g.R.slide.gap); must(Math.abs(parseInt(said) - gap) < 8 && /m behind/.test(said), `${said}, and it is ${gap.toFixed(0)} m`); return said;
    });
    await check('yellow when it is close, red when it is very close', async () => { const seen = []; for (const [m, want] of [[70, 'far'], [32, 'near'], [14, 'dire']]) { await wall(m); await run(16); const is = await page.locator('.behind').getAttribute('data-near'); must(is === want, `${m} m: ${is}`); seen.push(await behind()); } await wall(70); return seen.join(', '); });
    await check('holding F looks back', async () => { await still(); await page.keyboard.down('f'); await until((g) => g.input.out.back && g.chase.turned); await page.keyboard.up('f'); await until((g) => !g.input.out.back); });
    await check('holding the sign does too, on glass', async () => {
      const now = () => G((g) => g.input.out.back), size = page.viewportSize(); await wall(70); await G((g) => { g.input.device = 'touch'; g.input.onDevice(); }); const seen = [];
      const finger = (type, x, y) => page.evaluate(([t, a, b]) => document.elementFromPoint(a, b).dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: a, clientY: b, bubbles: true, cancelable: true })), [type, x, y]);
      for (const [width, height] of [[360, 640], [390, 844], [667, 375], [844, 390]]) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(700);
        for (const m of [30, 14]) { await wall(m); await run(16); await still(); await page.waitForTimeout(400); const s = await page.locator('.behind').boundingBox(); must(s.x > width * 0.68 && s.width < 100, `at ${m} m it stands in the way at ${width}x${height}: from ${s.x.toFixed(0)}, ${s.width.toFixed(0)} wide`); }
        await wall(70); await run(16); await still(); const b = await page.locator('.behind').boundingBox(); must(b && b.x >= 0 && b.x + b.width <= width && b.y >= 0 && b.y + b.height <= height, `not on the screen at ${width}x${height}`);
        for (const p of await page.locator('.touch .pad:visible').all()) { const q = await p.boundingBox(); must(q.x > b.x + b.width || q.x + q.width < b.x || q.y > b.y + b.height || q.y + q.height < b.y, `a button lies across it at ${width}x${height}`); }
        const x = b.x + b.width / 2, y = b.y + b.height / 2; await finger('pointerdown', x, y); await page.waitForTimeout(200); must(await now(), `nothing at ${width}x${height}`); await finger('pointerup', x, y); await page.waitForTimeout(200); must(!await now(), 'it stays'); seen.push(`${width}x${height}`);
      }
      await G((g) => { g.input.device = 'keyboard'; g.input.onDevice(); }); await page.setViewportSize(size); return seen.join(', ');
    });
    await check('on to the next mountain, with it still behind them', async () => { await wall(80); const was = await hill(); await onwards(); must((await hill())[0] !== was[0] && await G((g) => g.R.slide.on && !g.R.slide.took), 'it is gone, or has them'); await run(20); must(/Mountain 2/.test(await read()), 'nothing says where they are'); return behind(); });
    await check('a pause says how far it was', async () => { await still(); await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); const said = await read(); must(/km, mountain 2/.test(said) && /look back/.test(said), said.slice(0, 300)); await click('Resume'); await until((g) => g.state === 'run'); });
    await check('it has them: no sign, no board about a crash, and then how far it was', async () => {
      await wall(0.05); await G((g) => { g.R.slide.d += 1; }); await till((g) => g.R.slide.took > 0.2, 'it never had them'); must(!await page.locator('.behind').isVisible(), 'the sign is still there'); const now = await page.locator('.earn .now > *').allInnerTexts(); must(!now.length, `a board about it: ${now}`);
      for (let i = 0; await G((g) => g.state === 'run'); i++) { must(i < 30, 'no results'); await run(30); } await still(); await until((g) => g.state === 'results'); const said = await read(); for (const s of ['It got you', 'On mountain 2', 'Your first', 'Close calls', 'Closest', 'Ride again', 'New mountain', 'All levels']) must(said.includes(s), `it does not say "${s}": ${said.slice(0, 300)}`);
      // On its side a phone shows one row of facts, and it has to be the one with the two numbers of this run.
      const size = page.viewportSize(); for (const [width, height] of [[844, 390], [667, 375]]) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(700); const [end, ...rows] = await page.evaluate(() => [document.querySelector('.tally'), ...[...document.querySelectorAll('.facts .board')].slice(0, 2)].map((e) => [e.getBoundingClientRect().bottom, e.innerText]));
        for (const [at, text] of rows) must(/Close calls|Closest/.test(text) && at <= end[0] + 1, `${text} ends at ${at.toFixed(0)} of ${end[0].toFixed(0)}, ${width}x${height}`);
      }
      await page.setViewportSize(size); return picture();
    });
    await check('once more, and whoever stops by themselves is told so', async () => {
      await click('Ride again'); await until((g) => g.state === 'run'); await till((g) => g.R.slide.on && g.endless.far > 250, 'not under way'); must(!await page.locator('.cs[data-taken]').count(), 'the signs are still gone'); await still(); await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); await click('End the run'); await until((g) => g.state === 'results');
      const said = await read(); must(/Called it a day/.test(said) && /It never got you/.test(said) && /Your farthest: \d/.test(said), said.slice(0, 300));
    });
    await check('it is remembered the next day', async () => {
      await page.reload(); await page.evaluate(async () => { const m = await import('/js/main.js'), k = await import('/js/gl.js'); window.__g = m.game; window.__gl = () => k.gl; m.game.fixedScale = 0.3; }); await until((g) => g.state === 'title' && !g.busy, 90000);
      const said = await button(AVALANCHE.name).innerText(), other = await button(ENDLESS.name).innerText(); must(/Farthest: \d/.test(said) && !/Farthest/.test(other), `${said}; ${other}`); await choose(AVALANCHE); must(/Farthest/.test(await read()), 'the briefing does not know it'); return said.replace(/\s+/g, ' ');
    });
  } else {
  await check('the briefing says what it is, and what to ask for', async () => { await choose(ENDLESS); const said = await read(); for (const s of ['No goals and no clock', 'Everything', 'Trees', 'Jumps', 'Steep']) must(said.includes(s), `it does not say "${s}"`); return picture(); });
  await check('another kind of country is another mountain', async () => {
    // One run in six begins with the same kind of mountain either way: then ask for a new one first.
    const same = () => page.evaluate(async () => { const g = window.__g, { legOf } = await import('/js/chain.js'); return legOf(g.level.run, 0, { taste: 'jumps' }).kind === g.level.kind; });
    for (let i = 0; i < 9 && await same(); i++) { const [seed] = await hill(); await click('New mountain'); for (const t = Date.now(); (await hill())[0] === seed && Date.now() - t < 20000;) await page.waitForTimeout(100); await stands(); }
    const was = await hill(); await click('Jumps'); await until((g) => g.level.taste === 'jumps'); await stands(); const now = await hill(); must(now[1] !== was[1] && now[3], now.join()); return `${was[1]}, then ${now[1]}`;
  });
  await check('another light', async () => { await page.locator('.cs :visible', { hasText: 'Northern lights' }).last().click(); await until((g) => g.level.light === 'aurora'); await stands(); must(await G((g) => g.view.cond.id) === 'aurora', 'the sky is another one'); return picture(); });
  await check('on a phone, upright and on its side', async () => { const s = await sizes(['Drop in', 'All levels', 'New mountain', 'Everything', 'Steep']); await page.setViewportSize({ width: 960, height: 540 }); return s; });
  await check('the next mountain goes up while somebody rides', async () => { await dropIn(); await until((g) => g.endless.on && g.endless.slices.spent > 5); return `${await G((g) => g.endless.slices.longest.toFixed(1))} ms at most in one piece`; });
  await check('through the cloud and on, and nothing says that this was it', async () => {
    const was = await hill(); await onwards(); const now = await hill(); must(now[0] !== was[0], 'the same mountain'); must(await G((g) => g.R === g.ride.state && g.endless.far > 1000 && g.view.cond.id === g.level.light), 'not where they should be'); must(!/All levels/.test(await read()), 'there is a board'); return `${was[1]}, then ${now[1]}; ${await picture()}`;
  });
  await check('a pause says how far it was, and writes it down', async () => {
    await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); const said = await read(); must(/km, mountain 2/.test(said), said.slice(0, 200)); const far = await G((g) => g.endless.far); must(Math.abs(await G((g) => g.entry().far) - far) < 1, 'not written down'); return `${far.toFixed(0)} m`;
  });
  await check('the end of it has a board', async () => { await click('End the run'); await until((g) => g.state === 'results'); const said = await read(); for (const s of ['Over 2 mountains', 'Your first']) must(said.includes(s), `it does not say "${s}": ${said.slice(0, 300)}`); for (const s of ['Ride again', 'New mountain', 'All levels']) must(await button(s).isVisible(), `no ${s}`); return picture(); });
  await check('once more, from the top of the mountain that stands', async () => { const was = await hill(); await click('Ride again'); await until((g) => g.state === 'run' && g.endless.on); const now = await hill(); must(now[0] === was[0], 'another mountain'); const [d, far, n] = await G((g) => [g.R.d, g.endless.far, g.endless.n]); must(d < 160 && far < 100 && n === 1, `${d} m down, ${far} m on the clock, mountain ${n}`); });
  await check('whoever gives up at once is back with the levels', async () => { await G((g) => { g.endless.far = 20; g.R.d = 64; }); await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); await G((g) => { g.endless.far = 20; }); await click('End the run'); await until((g) => g.state === 'title'); must(/Farthest: \d/.test(await read()), 'the farthest is not on the title'); return picture(); });
  await check('it is remembered the next day, and New mountain is another run', async () => {
    await page.reload(); await page.evaluate(async () => { const m = await import('/js/main.js'), k = await import('/js/gl.js'); window.__g = m.game; window.__gl = () => k.gl; m.game.fixedScale = 0.3; });
    await until((g) => g.state === 'title' && !g.busy, 90000); must(/Farthest: \d/.test(await read()), 'forgotten'); await choose(ENDLESS); must(/Farthest/.test(await read()), 'the briefing does not know it'); const was = await hill(); must(was[2] === 'jumps', 'the kind of country is forgotten');
    await click('New mountain'); await page.waitForFunction((s) => window.__g.seed !== s, was[0]); await stands(); return `${was[1]}, then ${(await hill())[1]}`;
  });
  }
} else if (part === 'daily') {
  const sign = page.locator('button[value="day"]:visible'), sheet = page.locator('.sheet.brief'), beside = page.locator('.beside:visible'), rows = page.locator('.today [role="radio"]:visible'), oneYellow = async () => { const n = await page.locator('.finger:visible').count(); must(n === 1, `${n} yellow boards`); };
  const open = async () => { await page.waitForTimeout(720); await sign.click(); await until((g) => g.state === 'brief' && g.ready && !g.busy, 90000); must((await sheet.innerText()).includes('Run of the day'), 'the briefing is of something else'); };
  // All the way down, with points and a time that somebody could have had: a run of a few seconds is not handed in.
  const down = async (score) => { await G((g, n) => { g.R.score = n; g.R.time = 151; }, score); await finish(); }, again = async () => { await page.reload(); await known(); await until((g) => g.state === 'title' && !g.busy, 90000); };
  await check('it stands on the title, once and in nobody\'s name, on every shape of page', async () => {
    must((await sign.count()) === 1, `${await sign.count()} signs`); await oneYellow(); const said = await read(); must(/run of the day/i.test(said), 'nothing says so'); must(!/Maja|Otter/.test(said), 'the name of a stranger'); must(!hall.asked, 'it asked the board although nobody has ridden');
    const seen = []; for (const [width, height] of [[820, 1080], [390, 844], [844, 390], [360, 640], [667, 375], [960, 540]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(500); const b = await sign.boundingBox(); must(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height, `off the screen at ${width}x${height}`); await oneYellow(); seen.push(`${width}x${height}`); } return seen.join(', ');
  });
  if (only[0] !== 'gone') {
  await check('its briefing: the best of today, and nothing to choose but who comes along', async () => {
    await open(); await sheet.getByText('Maja').first().waitFor(); const said = await sheet.innerText(); for (const s of ['5 people so far', 'Somebody', 'half the time count double', 'A new mountain comes at']) must(said.includes(s), `it does not say "${s}"`); must(!/New mountain|Ride together|Reach|First light/.test(said), said); must((await rows.count()) === 5, `${await rows.count()} rows`); await oneYellow(); return picture();
  });
  await check('who rides beside you: somebody from the list, or nobody', async () => {
    const on = () => page.locator('.today [aria-checked="true"]:visible').count(); await page.waitForTimeout(720); await rows.nth(2).click(); await beside.getByText('Tom').waitFor(); must((await on()) === 1, `${await on()} chosen`);
    await button('Ride alone').click(); await beside.getByText('nobody').waitFor(); must((await on()) === 0, 'still chosen'); await button('Take somebody').click(); await beside.getByText('Tom').waitFor();
  });
  await check('on a phone, upright and on its side', async () => { const s = await sizes(['Drop in', 'All levels', 'Settings', 'Ride alone']); await page.setViewportSize({ width: 960, height: 540 }); return s; });
  await check('down it goes, and the results say where that puts you', async () => {
    await dropIn(); await until((g) => g.others.list.some((p) => p.id === 'ghost' && p.name === 'Tom')); await page.waitForTimeout(3000); await page.screenshot({ path: process.env.GHOST || '/dev/null', type: 'png' });
    const gap = await G((g) => { const p = g.others.list.find((o) => o.id === 'ghost'); return Math.hypot(p.R.pos[0] - g.R.pos[0], p.R.pos[2] - g.R.pos[2]); }); must(gap < 60, `the ghost is ${gap | 0} m away after three seconds`); await down(41000); await page.locator('.plate:visible').getByText('4th of 6 today').waitFor(); const said = await read(); for (const s of ['Your first today', 'Under what name?', 'Tom', 'more and you pass Tom']) must(said.includes(s), `it does not say "${s}"`); await oneYellow(); must(!/New mountain/.test(said), 'another mountain on the run of the day'); return picture(); });
  await check('the question for a name and what has been won leave the buttons on the page', async () => { 
    // Measured as it stands: sizes() would scroll to them first, and then nothing is ever off the page.
    const seen = []; for (const [w, h] of [[844, 390], [667, 375], [390, 844], [360, 640]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700); for (const name of ['All levels', 'Wardrobe', 'No name']) { const b = await button(name).boundingBox(); must(b && b.y + b.height <= h - 8, `${name} ends ${b && Math.round(h - b.y - b.height)} px above the edge at ${w}x${h}`); } seen.push(`${w}x${h}`); }
    await page.setViewportSize({ width: 960, height: 540 }); return seen.join(', ');
  });
  await check('Enter in the field puts the name up and does not start a run', async () => { const n = hall.handed.length; await page.locator('.naming input').fill('Pip'); await page.waitForTimeout(720); await page.keyboard.press('Enter'); await page.locator('.near-me').getByText('Pip').waitFor(); must((await G((g) => g.state)) === 'results', 'it rides'); must(hall.handed.length > n && hall.handed.at(-1).name === 'Pip', 'the board never heard'); must(!await page.locator('.naming').isVisible(), 'it still asks'); });
  await check('once more, and a worse run changes nothing', async () => { await click('Again'); await until((g) => g.state === 'run'); must((await G((g) => g.R.score)) < 41000, 'the score was kept'); await down(1200); await page.getByText('Your best today is').waitFor(); must((await read()).includes('4th of 6 today'), 'another place'); must(!/Under what name/.test(await read()), 'it asks again'); });
  await check('the title knows how it stands', async () => { await click('All levels'); await until((g) => g.state === 'title'); await sign.getByText('You are 4th of 6 today').waitFor(); await oneYellow(); return picture(); });
  }
  if (only[0] !== 'up') {
  const late = page.locator('.placed [role="status"]:visible');
  await check('a board that is down: the mountain is there all the same', async () => { hall.mode = 'down'; await again(); await open(); await sheet.getByText('No board right now').waitFor(); await dropIn(); await down(50000); await late.getByText(/No board right now|did not answer/).waitFor(); await oneYellow(); return picture(); });
  await check('a board that never answers keeps nobody waiting', async () => { hall.mode = 'never'; await again(); must(/Your best today: \d/.test(await sign.innerText()), await sign.innerText()); await open(); must(/Looking who has been down it|No board right now/.test(await sheet.innerText()), await sheet.innerText()); await dropIn(); await down(20000); await late.getByText(/Looking where that puts you|No board right now|did not answer/).waitFor(); must(await button('Again').isVisible(), 'no way on'); return picture(); });
  await check('and what was owed goes up once it is back', async () => { hall.mode = 'ok'; await again(); await sign.getByText('You are 3rd of 6 today').waitFor({ timeout: 20000 }); must(hall.handed.at(-1).score === 50000, `${hall.handed.at(-1).score}`); });
  }
} else if (part === 'lessons') {
  await check('First Tracks, by somebody who only does what the boards say', async () => {
    await page.evaluate((touch) => {
      window.__touch = touch; window.__said = { id: null, state: null, since: 0 }; const boards = window.__boards = {}; let held = [];
      window.__g.bus.on('lesson', (e) => { window.__said = { ...e, since: 0 }; });
      window.__hands = (g, { id, state, way, since }) => {
        const R = g.R, side = way === 'left' ? 'ArrowLeft' : 'ArrowRight';
        if (state && since > 0.3) { const said = (document.querySelector('.lesson')?.innerText || '').replace(/\s+/g, ' ').trim(); if (!Object.values(boards[id] ||= {}).includes(said)) boards[id][`${state}${boards[id][state] ? ' ' + Object.keys(boards[id]).length : ''}`] = said; }
        // Half a second to read, then do it; let go when it says so.
        if (state === 'now' && since > 0.6) held = { steer: [side], grind: [side], spin: ['ArrowRight'], flip: ['ArrowDown'], jump: ['Space'], grab: ['KeyJ'] }[id];
        else if ((state === 'release' && since > 0.3) || !['now', 'hold', 'release'].includes(state) || (state === 'hold' && (id === 'steer' || id === 'grind'))) held = [];
        if (R.mode !== 'ground' || !['spin', 'flip', 'grab'].includes(id)) return held;
        // "Ride straight over it": taps towards the middle of the ramp.
        const ramp = g.world.kickers.filter((k) => -k.z0 > R.d + 3 && -k.z0 < R.d + 90).sort((a, b) => Math.abs(a.x0 - R.pos[0]) - Math.abs(b.x0 - R.pos[0]))[0];
        const off = ramp ? ramp.x0 - R.pos[0] - R.vel[0] * Math.min((-ramp.z0 - R.d) / Math.max(R.speed, 6), 1) : 0;
        return Math.abs(off) > 0.8 && window.__seen.t * 4 % 1 < Math.abs(off) / 5 ? [off > 0 ? 'ArrowRight' : 'ArrowLeft'] : [];
      };
    }, only[0] === 'touch');
    await choose(LEVELS[0]); await dropIn(); const s = await ride(260), done = await G((g) => ({ known: g.known, medal: g.goals.medal, goals: g.goals.report().map((k) => [k.short, k.done ? 'done' : `${k.at} of ${k.of}`]) })), boards = await page.evaluate(() => window.__boards);
    for (const m of MOVES) { must(done.known.includes(m), `never learned to ${m}`); must(boards[m]?.now || boards[m]?.hold, `no board said how to ${m}`); }
    console.log(MOVES.map((m) => `      ${m.padEnd(6)} ${Object.entries(boards[m]).map(([k, v]) => `${k}: "${v}"`).join('  ')}`).join('\n'));
    return `${s.t.toFixed(0)} s, ${done.goals.map((g) => g.join(' ')).join(', ')}, medal ${done.medal}`;
  });
  await check('the results show what was reached', async () => { must(/six moves|6 moves/i.test(await read()), 'the first goal is missing'); return picture(); });
} else if (part === 'gear') {
  const pick = async (name) => { const b = page.locator(`[aria-label="Board or skis"] [aria-label="${name}"]:visible`); await page.waitForTimeout(720); await b.click(); await until(`(g) => g.settings.gear === '${name === 'Skis' ? 'ski' : 'board'}'`); must(await b.getAttribute('aria-checked') === 'true', `${name} is not marked`); };
  const feet = () => G((g) => [g.settings.gear, g.R.gear, g.rider.gear, g.signs.gear].join(' '));
  await check('skis from the title', async () => { await click('Settings'); await pick('Skis'); await until((g) => g.rider.gear === 'ski'); must(await feet() === 'ski ski ski ski', await feet()); await click('Done'); return picture(); });
  await check('a level on skis says nothing of a board', async () => { await choose(LEVELS[0]); await dropIn(); must(await feet() === 'ski ski ski ski', await feet()); await G((g) => { window.__g.held = false; }); return picture(); });
  await check('back to the board while paused, and on', async () => {
    await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); await click('Settings'); await pick('Board'); must(await feet() === 'board board board board', await feet());
    const d = await G((g) => g.R.d); await pick('Skis'); must((await G((g) => g.R.d)) === d, 'the rider moved'); await click('Done'); await click('Resume'); await until((g) => g.state === 'run'); must(await feet() === 'ski ski ski ski', await feet()); return picture();
  });
  await check('starting again, and down to the results', async () => { await page.keyboard.press('r'); await until((g) => g.state === 'run'); must(await feet() === 'ski ski ski ski', await feet()); await finish(); must(!/\bboard/i.test(await read()), 'the results talk of a board'); return picture(); });
  await check('skis are still there the next day', async () => {
    await page.reload(); await page.evaluate(async () => { const m = await import('/js/main.js'), k = await import('/js/gl.js'); window.__g = m.game; window.__gl = () => k.gl; m.game.fixedScale = 0.3; });
    await until((g) => g.state === 'title' && !g.busy, 90000); must(await feet() === 'ski ski ski ski', await feet()); return picture();
  });
} else if (part === 'radio') {
  const { songsOf, stationOf, songLine } = await import('../js/stations.js'), all = songsOf('all').map((s) => s.id), first = stationOf(songLine(all[0]) && 'front'), [thaw] = songsOf('thaw'), sheet = () => page.locator('.sheet.receiver:visible');
  const on = () => G(({ audio: { band, onair, errors, dead, tuner }, ui, settings }) => ({ song: onair ? band.song.id : null, page: band.name, dial: ui.dial.id, says: ui.dial.said().title, saved: settings.dial, wants: tuner.order.song, errors, dead: !!dead }));
  // From the press until the band plays it. Without a graphics card a picture takes all there is of the machine, and instruments made beside it would take ten times as long as they do for a player, because every recording waits for a picture. So in the menus it is held, and on the ride the pictures are counted.
  const plays = async (song, press, held = true) => { await G((g, held) => { window.__t = performance.now(); window.__took = window.__shots = 0; const count = () => { if (!window.__took) { window.__shots++; requestAnimationFrame(count); } }; count(); g.held = held; }, held); await press(); if (!song) song = (await on()).wants; await page.waitForFunction((id) => { const a = window.__g.audio; return a.onair && a.band.song.id === id && a.ctx.currentTime >= a.band.began && ((window.__took = performance.now() - window.__t), true); }, song, { timeout: held ? 30000 : 120000, polling: 20 }); await G((g) => { g.held = false; g.last = performance.now(); }); const now = await on(); must(!now.errors && !now.dead, `the sound has had ${now.errors} faults`); must(now.says === songLine(song).title, `the radio says "${now.says}", and it is "${songLine(song).title}"`); return `${songLine(song).title} after ${(await page.evaluate(() => window.__took) / 1000).toFixed(1)} s${held ? '' : ` and ${await page.evaluate(() => window.__shots)} pictures`}`; };
  await check('the title has a radio, and the page has every station and every song', async () => {
    await click('Radio'); must(await sheet().isVisible(), 'no page'); const said = (await sheet().innerText()).toLowerCase(); for (const id of all) must(said.includes(songLine(id).title.toLowerCase()), `${songLine(id).title} is not on it`);
    await until((g) => g.audio.band && g.audio.complete); const s = await on(); must(s.dial === 'all' && s.song === all[0], `it begins with ${s.song} on ${s.dial}`); const loud = await G(({ audio: { band } }) => [!!band.place, band.name]); must(loud[0] && !['title', 'intro', 'results', 'summit'].includes(loud[1]), `the band does not play out loud, but "${loud[1]}"`); return `${all.length} songs`;
  });
  await check('a tap on a song plays it', async () => plays(thaw.id, () => click(thaw.title)));
  await check('the next one, and back', async () => `${await plays(null, () => click('Next song'))}, ${await plays(thaw.id, () => page.locator('[aria-label="Previous song"]:visible').click())}`);
  await check('another station', async () => { const s = stationOf('bolts'), t = await plays(s.songs[0].id, () => page.locator('[data-station="bolts"] .sender').click()); must((await on()).saved === 'bolts', 'and it is not kept'); return t; });
  await check('Done, and the band is back in its place; N and T work without the page', async () => { await click('Done'); must(!(await sheet().isVisible()), 'the page stays'); await until((g) => g.audio.band.name === 'title'); return `${await plays(null, () => page.keyboard.press('t'))}, ${await plays(null, () => page.keyboard.press('n'))}`; });
  await check('a run begins with another song than the last one', async () => {
    await page.locator('.corner .onair:visible, .wave:visible').first().click(); await plays(null, () => page.locator('[data-station="all"] .sender').click()); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await choose(LEVELS[0]); await dropIn(); await until((g) => ['intro', 'dropin'].includes(g.audio.band.name)); const a = (await on()).song;
    await until((g) => g.audio.tuner.plan?.song, 90000); await finish(); await click(/Ride again|Try again|Next/).catch(() => {}); if (await G((g) => g.state) === 'brief') await dropIn(); await until((g) => g.state === 'run'); await until((g) => ['intro', 'dropin'].includes(g.audio.band.name) && g.audio.ctx.currentTime > g.audio.band.began); const b = (await on()).song; must(a !== b, `twice ${a}`); return `${a}, then ${b}`;
  });
  await check('N in the middle of a run: it goes on, and a board says what is on', async () => { const t = await plays(null, () => page.keyboard.press('n'), false); must(await G((g) => g.state) === 'run', 'the ride has stopped'); const s = await page.locator('.note.station').innerText(); must(s.toLowerCase().includes((await on()).says.toLowerCase()), `the board says "${s}"`); return `${t}; ${await picture()}`; });
  await check('three minutes later it hands over by itself', async () => { await G((g) => { g.lessons.stop(); g.bot = true; }); await until((g) => g.audio.tuner.plan?.song, 90000); const next = await G((g) => { g.audio.tuner.from = -1e3; return g.audio.tuner.order.next; }); await page.waitForFunction((id) => window.__g.audio.band.song.id === id, next, { timeout: 90000 }); await page.waitForFunction((t) => window.__g.ui.dial.said().title === t, songLine(next).title, { timeout: 3000 }); // the band writes ahead, and the board waits for the beat
    const s = await on(); await G((g) => { g.bot = false; }); must(!s.errors, `${s.errors} faults`); return songLine(next).title; });
  await check('on the pause, with keys alone', async () => {
    await page.keyboard.press('Escape'); await until((g) => g.state === 'pause'); await page.waitForTimeout(700); const at = () => page.evaluate(() => (document.activeElement.closest('.corner') ? 'corner' : document.activeElement.innerText.trim())), go = async (key, n = 1) => { while (n--) await page.keyboard.press(`Arrow${key}`); return at(); };
    let was = await go('Down', 5); for (let next; (next = await go('Right')) !== 'corner'; was = next) must(next !== was, 'the corner is out of reach'); await go('Right', 2); must((await go('Left', 2)) === was, 'and the way out of it does not lead back');
    for (let i = 0; i < 6 && was !== 'Radio'; i++) was = await go('Left'); must(was === 'Radio', `the row ends with ${was}`);
    await page.keyboard.press('Enter'); await sheet().waitFor({ timeout: 3000 }); await page.waitForTimeout(400); const { song: is } = await on(), pick = () => page.evaluate(() => document.activeElement.value), other = (id) => all.includes(id) && id !== is; await go('Down', 2); for (let i = 0; i < 5 && !other(await pick()); i++) await go('Up'); // below the last station there is no song
    const song = await pick(); must(other(song), `the keys lead to ${song}`); const t = await plays(song, () => page.keyboard.press('Enter')); await page.keyboard.press('Escape'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await until((g) => g.state === 'run'); return t;
  });
  await check('with a thumb, on phones of three shapes', async () => {
    const seen = []; for (const [w, h] of [[390, 844], [844, 390], [360, 640]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForFunction(([a, b]) => window.__g.w === a && window.__g.h === b, [w, h]); await G((g) => { g.input.device = 'touch'; g.ui.dial.fold(); }); if (await G((g) => g.state) === 'pause') { await click('Resume'); await until((g) => g.state === 'run'); await G((g) => { g.input.device = 'touch'; }); }
      const thumb = async (sel) => { await page.locator(sel).first().dispatchEvent('pointerdown', { pointerType: 'touch', bubbles: true }); }; await thumb('.tuner'); must(await page.locator('.knobs').isVisible(), `nothing comes up at ${w}x${h}`); const b = await page.locator('.knobs').boundingBox(); must(b.x >= 0 && b.y >= 0 && b.x + b.width <= w && b.y + b.height <= h, `it is off the screen at ${w}x${h}`); seen.push(await plays(null, () => thumb('.knobs button:nth-child(1)'), false)); } return seen.join(', ');
  });
  await check('the same station the next day, and not the song it ended with', async () => {
    await G((g) => { g.action('station', 'boots'); }); await until((g) => g.settings.dial === 'boots' && g.audio.onair); await page.setViewportSize({ width: 960, height: 540 }); await page.reload(); await page.evaluate(async () => { const m = await import('/js/main.js'), k = await import('/js/gl.js'); window.__g = m.game; window.__gl = () => k.gl; window.__ev = []; m.game.fixedScale = 0.3; });
    await until((g) => g.state === 'title' && !g.busy, 90000); must((await G((g) => g.ui.dial.id)) === 'boots', 'another station'); await page.mouse.click(600, 20); await until((g) => g.audio.onair && g.audio.band, 60000); const s = await on(); must(stationOf('boots').songs.some((x) => x.id === s.song), `${s.song} is on`); return s.song;
  });
} else if (part === 'levels') {
  for (const level of LEVELS.filter((l) => !only.length || only.includes(l.id))) await check(level.name, async () => {
    if (await G((g) => g.state) !== 'title') { await click('All levels'); await until((g) => g.state === 'title'); }
    await page.evaluate(() => { window.__seen = null; window.__ev.length = 0; }); await choose(level); await G((g) => { g.bot = true; }); await dropIn(); const s = await ride(330); await G((g) => { g.bot = false; });
    const r = await G((g) => ({ score: g.result.score, crashes: g.result.crashes, medal: g.goals.medal, goals: g.goals.report().map((k) => [k.short, k.done ? 'done' : `${k.at} of ${k.of}`]) })), text = await read();
    must(text.includes('All levels'), 'no results'); return `${s.t.toFixed(0)} s, ${r.score} points, ${r.crashes} crashes, ${r.goals.map((g) => g.join(' ')).join(', ')}, medal ${r.medal}; ${await picture()}`;
  });
} else {
  await check('changing the quality rebuilds the picture', async () => { await G((g) => { g.query.delete('q'); g.action('quality', 'medium'); }); await until((g) => g.tier === 'medium' && g.state === 'title' && !g.busy, 90000); return picture(); });
  const lose = () => page.evaluate(() => window.__gl().getExtension('WEBGL_lose_context').loseContext());
  await check('losing the graphics card brings back the title', async () => { await G((g) => { g.gone = g.view; }); await lose(); await until((g) => g.view !== g.gone && g.state === 'title' && !g.busy, 90000); trouble.length = 0; return picture(); });
  await check('losing it again and again goes on with the lightest picture', async () => { await G((g) => { g.gone = g.view; g.losses = [1, 2, 3].map(() => performance.now()); }); await lose(); await until((g) => g.view !== g.gone && g.state === 'title' && !g.busy && g.tier === 'low', 90000); trouble.length = 0; return picture(); });
  await check('one that never comes back says so', async () => { await page.evaluate(() => { const P = HTMLCanvasElement.prototype, was = P.getContext; P.getContext = function (k, ...a) { return /webgl/.test(k) ? null : was.call(this, k, ...a); }; }); await lose(); await until((g) => g.stopped, 60000); await page.waitForTimeout(200); must(/graphics/i.test(await read()) && /reload/i.test(await read()), 'no message'); trouble.length = 0; });
}
console.log(`${failed ? failed + ' FAILED' : 'all passed'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
