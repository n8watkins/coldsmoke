#!/usr/bin/env node
// Two people on one mountain, over a bad line: two browsers, the real server on this machine, and between them a wire that is slow and stalls.
//   npx wrangler dev --local --port 8787                in one window, then
//   node tools/together.mjs run [PORT]                  a room, a link, a name, a countdown, a ride
//   node tools/together.mjs end [PORT]                  the finish, the table, and once more
//   node tools/together.mjs lost [PORT]                 one of them loses the line in mid-run and gets it back, drops out, comes in later
//   node tools/together.mjs doors [PORT]                every way in and what can go wrong there; the code without a keyboard; and alone nothing is asked for
//   SHOTS=dir  LEVEL=id  SECONDS=n  FULL=1 (1280 x 720)  put the pictures there, ride that level, ride that long
import net from 'node:net';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [part = 'run', port = 8787] = process.argv.slice(2), dir = process.env.SHOTS, level = process.env.LEVEL || 'old-growth', secs = +process.env.SECONDS || 12, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = Date.now();
if (dir) fs.mkdirSync(dir, { recursive: true });

// ---- The wire: 50 to 150 ms each way, so 100 to 300 from one browser to the other, in order, as TCP keeps it, and now and then nothing at all for a while. That is what loss looks like from in here.
const pipes = []; let bad = false;
const wire = net.createServer((near) => {
  const far = net.connect(+port, 'localhost'), p = { near, far, up: true, room: false }; pipes.push(p); near.setNoDelay(); far.setNoDelay();
  const slow = (from, to) => { const queue = []; let due = 0, on = false; const next = () => { on = false; while (queue.length && queue[0][0] <= Date.now()) { const b = queue.shift()[1]; if (p.up && !to.destroyed) to.write(b); } if (queue.length && !on) { on = true; setTimeout(next, Math.max(1, queue[0][0] - Date.now())); } }; // one timer at a time: two could swap places
    from.on('data', (b) => { if (from === near && String(b.subarray(0, 40)).includes('/room/')) p.room = true; if (!p.room || !bad) return to.write(b); const now = Date.now(); due = Math.max(due, now + 50 + Math.random() * 100 + (Math.random() < 0.006 ? 700 : 0)); queue.push([due, b]); if (!on) next(); }); };
  slow(near, far); slow(far, near); for (const s of [near, far]) { s.on('error', () => {}); s.on('close', () => { p.up = false; near.destroy(); far.destroy(); }); }
});
await new Promise((r) => wire.listen(0, r)); const home = `http://localhost:${wire.address().port}/`, plain = await serve();

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), trouble = []; let failed = 0;
const must = (ok, why) => { if (!ok) throw new Error(why); };
async function check(what, fn) {
  const t = Date.now(); let note = ''; try { note = (await fn()) ?? ''; } catch (e) { failed++; note = 'FAILED ' + e.message.split('\n')[0]; for (const f of friends) note += `\n      ${f.name}: ${await f.g((g) => `${(performance.now() / 1000).toFixed(1)} ${g.state} ${g.ui.screen} busy ${g.busy} ready ${g.ready} eager ${g.eager} ${window.__net?.join(', ')} heard ${Math.round(performance.now() - g.together.net.heard)} ms ago, ready state ${g.together.net.ws?.readyState}`).catch(() => 'gone')}`; }
  if (trouble.length) { failed++; note += ' FAILED: ' + trouble.splice(0).join(' | '); } console.log(`${/FAILED/.test(note) ? 'x' : 'ok'}  ${what}  ${note}  (${((Date.now() - t) / 1000).toFixed(1)} s, at ${((Date.now() - t0) / 1000).toFixed(0)})`);
}
// Somebody with a browser of their own. The game is moved on by the clock and painted seldom, or two of them would be too much for a machine without a graphics card.
const friends = [];
class Friend {
  constructor(name, { width = process.env.FULL ? 1280 : 640, height = process.env.FULL ? 720 : 360, touch = false, query = '' } = {}) { Object.assign(this, { name, width, height, touch, query, asked: [] }); friends.push(this); }
  async open(url) {
    this.context = await browser.newContext({ viewport: { width: this.width, height: this.height }, deviceScaleFactor: 1, hasTouch: this.touch, isMobile: this.touch, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = this.page = await this.context.newPage(); page.on('request', (r) => this.asked.push(r.url())); page.on('websocket', (w) => this.asked.push(w.url()));
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver Message|fonts\.g|ERR_FAILED|ERR_NAME|ERR_TUNNEL|ERR_PROXY|ERR_CONN|ERR_INTERNET|ERR_CERT|AudioContext|WebSocket connection/.test(m.text())) trouble.push(`${this.name}: ${m.text().slice(0, 200)}`); }); page.on('pageerror', (e) => trouble.push(`${this.name}: ${e.message}`));
    await page.addInitScript(() => { window.__raf = window.requestAnimationFrame.bind(window); });
    await page.goto(`${url}${url.includes('?') ? '&' : '?'}q=low&res=512${this.query}`);
    await page.evaluate(async () => { const g = window.__g = (await import('/js/main.js')).game; window.__log = []; const N = g.together.net; if (N) { const say = N.say; window.__net = []; N.say = (w, d) => { if (w !== 'state') window.__net.push(`${(performance.now() / 1000).toFixed(1)} ${w}`); say(w, d); }; } g.bus.on('*', (n) => window.__log.push([Date.now(), n])); });
    await this.until((g) => g.state === 'title' && !g.busy, 100000);
    await page.evaluate(() => { const g = window.__g; g.held = true; let last = performance.now(), drawn = 0; window.__mine = []; window.__theirs = [];
      const go = () => { const now = performance.now(); if (g.busy || g.dead) { last = now; return; } let dt = Math.min((now - last) / 1000, 1.5); last = now; let cam;
        for (; dt > 0.001; dt -= 1 / 30) { g.input.last = performance.now() - 33; cam = g.advance(Math.min(dt, 1 / 30)); g.ui.update(g.R, Math.min(dt, 1 / 30)); if (g.state === 'run' && g.R.mode !== 'ready') window.__mine.push([Date.now() - Math.max(0, dt - 1 / 30) * 1000, ...g.R.pos, g.R.mode]); } g.last = performance.now(); g.together.tell();
        for (const r of g.together.riders.values()) if (r.who?.shown) window.__theirs.push([Date.now(), ...r.who.R.pos, r.who.R.mode, r.who.faint, r.track.behind]);
        if (cam && now - drawn > (window.__every ?? 6000)) { drawn = now; if (!g.sized) g.fit(); g.paint(cam); } };
      setInterval(go, 25); });
    return this;
  }
  g(fn, arg) { return this.page.evaluate(`(${fn})(window.__g, ${JSON.stringify(arg) ?? 'null'})`); }
  until(fn, ms = 60000) { return this.page.waitForFunction(`window.__g && (${fn})(window.__g)`, null, { timeout: ms, polling: 50 }); }
  button(name) { return this.page.locator('button:visible', { hasText: name }).first(); }
  async click(name) { await this.page.waitForTimeout(720); await this.button(name).click(); }
  read() { return this.page.locator('.cs').first().innerText(); }
  async says(...what) { const said = await this.read(); for (const w of what) must(said.replace(/\s+/g, ' ').toLowerCase().includes(w.toLowerCase()), `${this.name} does not see "${w}", but: ${said.replace(/\s+/g, ' ').slice(0, 300)}`); }
  code() { return this.g((g) => g.together.net.code); }
}
// Painted twice, a frame apart: how much is smeared goes by what moved since the last picture.
const shot = async (name, ...who) => { if (!dir) return; for (const f of who) { await f.g((g) => { window.__every = 1e9; g.paint(g.cam); const cam = g.advance(1 / 60); g.ui.update(g.R, 1 / 60); g.paint(cam); }); } await Promise.all(who.map((f) => f.page.screenshot({ path: `${dir}/${name}-${f.name.toLowerCase()}.png` }))); for (const f of who) await f.g(() => { window.__every = 6000; }); };
// How far from the truth is what one sees of the other, along the way the other really went, and how even is it?
async function compare(a, b) { // b looks at a
  const [real, seen] = await Promise.all([a.g(() => window.__mine), b.g(() => window.__theirs)]); must(seen.length > 20, `${b.name} never saw ${a.name}`); let off = 0, worst = 0, late = 0, n = 0, jerk = 0;
  for (let i = 1; i < seen.length; i++) { const s = seen[i]; if (s[5] > 0) continue; let best = Infinity, when = 0;
    for (let j = 1; j < real.length; j++) { const p = real[j - 1], q = real[j]; if (q[0] < s[0] - 2500 || p[0] > s[0]) continue; const vx = q[1] - p[1], vy = q[2] - p[2], vz = q[3] - p[3], l = vx * vx + vy * vy + vz * vz || 1, k = Math.max(0, Math.min(1, ((s[1] - p[1]) * vx + (s[2] - p[2]) * vy + (s[3] - p[3]) * vz) / l)), d = Math.hypot(s[1] - p[1] - vx * k, s[2] - p[2] - vy * k, s[3] - p[3] - vz * k); if (d < best) { best = d; when = s[0] - (p[0] + (q[0] - p[0]) * k); } }
    if (best < Infinity) { off += best; worst = Math.max(worst, best); late += when; n++; } }
  return { off: off / n, worst, late: late / n, n, text: `${b.name} saw ${a.name} ${n} times, ${(off / n).toFixed(2)} m from where they really went (at worst ${worst.toFixed(2)} m) and ${(late / n).toFixed(0)} ms later` };
}
const pick = async (host, id) => { for (let i = 0; i < 12 && (await host.g((g) => g.level.id)) !== id; i++) { await host.page.waitForTimeout(80); await host.page.locator('.turn:visible').last().click(); } };
const both = async (a, b) => {
  await check('both pages load, each with a button for it', async () => { await a.open(home + '?rooms'); must(await a.button('Ride together').isVisible(), 'no button'); must(!a.asked.some((u) => u.includes('/room')), 'a room was asked for before anybody wanted one'); });
  await check('a room, a name, a code', async () => { await a.click('Ride together'); await a.page.locator('input:visible').first().fill('Ada'); await shot('door', a); await a.page.keyboard.press('Enter'); await a.until((g) => g.ui.screen === 'hall'); await a.says('Room', await a.code(), 'Ada', 'Waiting for friends'); return a.code(); });
  await check('the other one opens the link and comes in', async () => { bad = true; await b.open(`${home}?rooms&room=${await a.code()}`); await b.says('You are invited to room'); await b.g((g) => { g.ui.fn('look', { ...g.settings.look, cut: 'band', main: 'pine', second: 'sun', pants: 'khaki', hat: 'sun' }); g.ui.fn('gear', 'ski'); }); must(!b.asked.some((u) => u.includes('/room/')), 'the room was asked for before a name was given'); await b.page.locator('input:visible').first().fill('Ben'); await shot('invited', b); await b.click('Join'); await b.until((g) => g.ui.screen === 'hall'); await sleep(900); await a.says('Ada', 'Ben'); await b.says('Ada', 'Ben'); });
  await check('the host picks the level, the other one goes along, and it is the same mountain', async () => { await pick(a, level); await a.until((g) => g.ready && !g.busy, 90000); await b.until((g) => g.ready && !g.busy && g.level.id === g.together.room.hill.level, 90000); await sleep(1500);
    const [m, k] = await Promise.all([a, b].map((f) => f.g((g) => [g.level.id, g.seed, g.condition.id, g.together.known?.print.join()]))); must(m.join() === k.join(), `${m} and ${k}`); must(!(await a.g((g) => g.together.room.people.some((p) => p.odd))), 'they are told that their versions differ'); return m.slice(0, 3).join(', '); });
};
// Enter, as the sign on the yellow arrow says, whatever has been clicked before.
const start = async (a, b) => { await b.click("I'm ready"); await sleep(700); await a.says('Ready'); await shot('room', a, b); await a.click('Copy link'); await a.page.keyboard.press('Enter'); await Promise.all([a, b].map((f) => f.until((g) => g.state === 'run'))); };
const bot = (...who) => Promise.all(who.map((f, i) => f.g((g, i) => { g.bot = true; g.pilot.lane = i ? 2.4 : -1.6; g.pilot.wide = 0; window.__mine.length = window.__theirs.length = 0; }, i)));

if (part === 'run') {
  const a = new Friend('Ada'), b = new Friend('Ben', process.env.PHONE ? { width: 390, height: 844, touch: true } : {});
  await both(a, b);
  await check('three, two, one, together', async () => { await start(a, b); await bot(a, b); await sleep(900); await shot('gate', a, b); await Promise.all([a, b].map((f) => f.until((g) => g.R.mode !== 'ready'))); const [p, q] = await Promise.all([a, b].map((f) => f.g((g) => Date.now() - performance.now() + g.together.at0))), d = Math.round(Math.abs(p - q)); must(d < 400, `${d} ms apart`); return `${d} ms apart`; }); // when the count is up, not when the first picture after it is painted: here that can take a second
  await check(`both ride for ${secs} s, and each sees the other`, async () => { await sleep(secs * 500); await shot('ride', a, b); await sleep(secs * 500); await shot('ride2', a, b); const p = await compare(a, b), q = await compare(b, a); must(p.off < 0.5 && q.off < 0.5, `${p.text}; ${q.text}`); return `${p.text}; ${q.text}`; });
  await check('side by side', async () => { const d = await a.g((g) => g.world.plan.zones[1].d0 + 20); await b.g((g, d) => g.ride.respawn(d + 14), d); await a.g((g, d) => g.ride.respawn(d), d); await sleep(3500); must(await a.g((g) => g.together.out.length === 1), 'Ada does not see Ben'); await shot('near', a, b); await sleep(1500); await shot('near2', a, b); });
  await check('nobody of company.js is about, and nobody bumps', async () => { for (const f of [a, b]) must(await f.g((g) => g.company.mates.length === 0 && g.others.list.length === 1), `${f.name} has others: ${await f.g((g) => g.others.list.map((o) => o.id + ' ' + o.name).join() + ' / ' + g.company.mates.length + ' / ' + g.together.room.people.map((p) => p.id + p.name + p.here).join())}`); });
} else if (part === 'end') {
  const a = new Friend('Ada'), b = new Friend('Ben'); await both(a, b); await check('off they go', async () => { await start(a, b); await bot(a, b); await sleep(5000); });
  await check('down, and the table says who did what', async () => { await a.g((g) => g.ride.respawn(g.world.plan.marks.finish - 30)); await a.until((g) => g.state === 'results', 40000); await a.says('Your room', 'Ada', 'Ben', 'Still riding', 'Again'); await shot('first', a); await b.g((g) => g.ride.respawn(g.world.plan.marks.finish - 30)); await b.until((g) => g.state === 'results', 40000); await sleep(1200); await a.says('Fastest'); await b.says('Fastest', 'Ready again'); await shot('table', a, b); });
  await check('and again', async () => { await b.click('Ready again'); await b.until((g) => g.ui.screen === 'hall'); await sleep(500); await a.click('Again'); await Promise.all([a, b].map((f) => f.until((g) => g.state === 'run' && g.R.mode !== 'ready'))); });
  await check('Esc on the table goes back into the room, and not out of it', async () => { await b.g((g) => g.ride.respawn(g.world.plan.marks.finish - 30)); await b.until((g) => g.state === 'results', 40000); await sleep(1200); await b.page.keyboard.press('Escape'); await b.until((g) => g.ui.screen !== 'results', 5000); await sleep(900); must(await b.g((g) => g.ui.screen === 'hall' && g.together.net.on), `Ben is at ${await b.g((g) => g.ui.screen)}`); });
} else if (part === 'lost') {
  const a = new Friend('Ada'), b = new Friend('Ben'); await both(a, b);
  await check('off they go', async () => { await start(a, b); await bot(a, b); await sleep(7000); must(await a.g((g) => g.together.out.length === 1), 'Ada does not see Ben'); });
  await check('Ben loses the line: he fades, and rides on', async () => { const d = await b.g((g) => g.R.d); for (const p of pipes) if (p.room && p !== pipes.find((q) => q.room)) p.near.destroy(); wire.close(); await a.until((g) => ![...g.together.riders.values()][0]?.who.shown, 6000); await shot('faded', a); await sleep(1500); must(await b.g((g) => g.state === 'run'), 'Ben is not riding'); must((await b.g((g) => g.R.d)) !== d, 'Ben stands still'); });
  await check('and he is back by himself', async () => { await new Promise((r) => wire.listen(new URL(home).port, r)); await b.until((g) => g.together.net.live, 15000); await a.until((g) => g.together.out.length === 1, 8000); });
  await check('he goes back to the room, and drops in again from the top', async () => { await b.page.keyboard.press('Escape'); await b.click('Leave the run'); await b.until((g) => g.ui.screen === 'hall'); await sleep(900); await b.says('Drop in', 'On the mountain'); await shot('late', b); await b.click('Drop in'); await b.until((g) => g.state === 'run' && g.R.mode !== 'ready'); });
  await check('the host leaves, and the other one picks from then on', async () => { await a.page.keyboard.press('Escape'); await a.click('Leave the run'); await a.until((g) => g.ui.screen === 'hall'); await a.click('Leave'); await a.until((g) => g.state === 'title' && g.ui.screen === 'title'); must(!(await a.g((g) => g.together.net.on)), 'still in'); must(!(new URL(a.page.url())).searchParams.has('room'), 'the code is still in the address'); await b.until((g) => g.together.host, 5000); must(await b.g((g) => g.state === 'run'), 'Ben was thrown off the hill'); });
  await check('alone the others are back on the hill', async () => { must(await a.g((g) => g.company.mates.length > 0 && g.others.list.length === g.company.mates.length), 'nobody of company.js'); });
} else if (part === 'doors') {
  const a = new Friend('Ada'), p = new Friend('Plain');
  await check('from a plain file server there is no such button', async () => { await p.open(`http://localhost:${plain.address().port}/index.html`); must(!(await p.button('Ride together').count()), 'there is one'); must(!p.asked.some((u) => /\/room/.test(u)), 'a room was asked for'); await p.page.close(); });
  await check('a room that is not there', async () => { await a.open(`${home}?rooms&room=BBBB`); await a.says('You are invited to room BBBB'); await a.click('Join'); await a.page.waitForFunction(() => /no room with that code/.test(document.body.innerText)); await a.says('There is no room with that code'); await shot('none', a); });
  await check('the code without a keyboard', async () => { await a.click('Make a new room'); await a.click('I have a code'); for (const l of 'QRST') await a.page.locator('.letters button:visible', { hasText: l }).first().click(); must((await a.page.locator('input:visible').last().inputValue()) === 'QRST', 'not what was pressed'); await shot('code', a); });
  await check('writing a name leaves the game alone', async () => { const box = a.page.locator('input:visible').first(); await box.fill(''); await box.press('h'); await box.press('p'); await box.press('w'); await box.press(' '); await box.press('m'); must((await box.inputValue()) === 'hpw m', await box.inputValue()); must(await a.g((g) => !g.settings.muted && !g.ui.aside), 'a key went to the game'); });
  await check('and back to the title', async () => { await a.page.keyboard.press('Escape'); await a.until((g) => g.ui.screen === 'title'); });
}
console.log(failed ? `${failed} FAILED` : 'all right'); await browser.close(); wire.close(); plain.close(); process.exit(failed ? 1 : 0);
