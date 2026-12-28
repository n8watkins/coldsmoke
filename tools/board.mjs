#!/usr/bin/env node
// The board of the day from outside.
//   node tools/board.mjs list [DAY]            who is on it, with the number that the next two want. DAY: 20815, say, or -1 for yesterday
//   node tools/board.mjs hush NUMBER [DAY]     takes the name off, for that day. The run stays
//   node tools/board.mjs off NUMBER [DAY]      takes the run off, and that browser cannot come back that day. A new one can, and so can a private window: they are somebody else to the board
// Both take several numbers in one go, and the word all for everything on the board from the same household as those. After "off NUMBER all" nobody from there gets on the board again that day. That may hit strangers: a school,
// everybody behind one address of a telephone network, and one household in 4096 by chance. So it is for whoever will not stop.
//   node tools/board.mjs try [PEOPLE]          only with the server on this machine: that many hand in rides of the autopilot (300), and what it has to work for them
// hush and off want the owner's key in OWNER_KEY, the same that was once given to: npx wrangler secret put OWNER_KEY
// BOARD=http://localhost:8787 asks the server that `npx wrangler dev` runs. What others see changes within a minute, and a page that is open when it asks again.
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HZ, letter, pack, unpack, doubts } from '../js/standings.js';
import { GEN, dayOf } from '../js/days.js';
import { FIELDS, SIZE, newKey, slate, write } from '../js/wire.js';
import { Bus } from '../js/bus.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { levelOf } from '../js/levels.js';
import { planCourse, sculpt, shoulder } from '../js/course.js';
import { buildWorld } from '../js/world.js';

export async function raise(id, seed) { const level = levelOf(id), plan = planCourse(seed || level.seed, level), region = { at: (x, z) => shoulder(plan, x, -z) }; return buildWorld(plan, await sculpt(plan, region, async () => {}), region); }
// One ride and its ghost, kept as the game keeps it: { run: { score, time }, states }, or null for whoever does not get down in time. reset: seconds between two presses of the key that puts you back on your feet.
export function record(world, control, { fps = 60, reset = 0, limit = 479 } = {}) {
  const bus = new Bus(), ph = new Physics(world, bus), R = ph.state, states = [], note = () => { const D = slate(); write(D, R, 0, Math.round(R.time * 1000)); states.push(D); }; let res = null, next = 0, press = reset, falls = 0;
  bus.on('finish', (r) => { res = r; }); bus.on('crash', () => { falls++; }); ph.reset(); ph.start();
  for (let i = 0; i < fps * limit && !res; i++) { if (R.time >= next) { note(); next = Math.max(next + 1 / HZ, R.time + 0.6 / HZ); } ph.step(control(R, 1 / fps), 1 / fps); if (reset && R.time > press && !res) { press += reset; ph.respawn(R.d, true); } }
  if (!res) return null; if (R.time - states.at(-1).getUint32(4, true) / 1000 < 0.05) states.pop(); note();
  return { run: { score: res.score, time: Math.round(res.time * 100) / 100 }, states, falls };
}
const SCORE = FIELDS.find((f) => f.name === 'score').at;
export const copy = (states) => states.map((D) => new DataView(D.buffer.slice(D.byteOffset, D.byteOffset + SIZE)));
// The same ride with fewer points, for a board full of people.
export function poorer({ run, states }, by) { const S = copy(states); for (const D of S) D.setUint32(SCORE, Math.round(D.getUint32(SCORE, true) * by), true); return { run: { ...run, score: S.at(-1).getUint32(SCORE, true) }, states: S }; }

async function main([what = 'list', ...more]) {
  const at = (process.env.BOARD || 'https://coldsmoke.n8builds.dev').replace(/\/$/, ''), today = dayOf(Date.now()), day = (s) => (s === undefined ? today : +s <= 0 ? today + +s : +s), num = (x) => x.toLocaleString('en');
  const say = async (path, o) => { const r = await fetch(at + path, o), text = await r.text(); let m; try { m = JSON.parse(text); } catch { throw new Error(`${r.status}: ${text.slice(0, 200)}`); } return { status: r.status, m }; };
  if (what === 'list') {
    const n = day(more[0]), { status, m } = await say('/day/' + n); if (status !== 200) return console.log(status, m.why);
    console.log(`Day ${n}: ${num(m.of)} have come down`); m.rows.forEach((r, i) => console.log(`${String(i + 1).padStart(3)}  ${r.id}  ${(r.name || '(nobody)').padEnd(12)}  ${num(r.total).padStart(9)}   ${num(r.score)} points in ${r.time.toFixed(1)} s${r.gen === GEN ? '' : ', on the mountain before'}`));
  } else if (what === 'hush' || what === 'off') {
    const ids = more.filter((s) => /^[0-9a-f]{16}$/.test(s)), all = more.includes('all'), [d, ...odd] = more.filter((s) => s !== 'all' && !ids.includes(s)); if (!ids.length || odd.length || (d !== undefined && !/^(-\d|0|\d{5})$/.test(d))) throw new Error(`node tools/board.mjs ${what} NUMBER... [all] [DAY]: the numbers are in the list`); if (!process.env.OWNER_KEY) throw new Error('This needs the owner\'s key: OWNER_KEY=... node tools/board.mjs ...');
    const { status, m } = await say(`/day/${day(d)}/${what}`, { method: 'POST', body: JSON.stringify({ id: ids, all }), headers: { authorization: 'Bearer ' + process.env.OWNER_KEY } });
    console.log(status === 200 ? `Done: ${m.done} of them.` : { 403: 'That is not the key.', 404: m.why === 'what' ? 'The server knows no key yet: npx wrangler secret put OWNER_KEY' : 'There is nobody of that number.' }[status] || `${status} ${m.why}`); process.exitCode = +(status !== 200);
  } else if (what === 'try') {
    if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(at)) throw new Error('Only for the server on this machine: BOARD=http://localhost:8787 node tools/board.mjs try');
    // The work of every process of workerd, or of the one in PID, in ms.
    const pids = () => (process.env.PID ? [process.env.PID] : readdirSync('/proc').filter((p) => { try { return /^\d+$/.test(p) && readFileSync(`/proc/${p}/cmdline`, 'utf8').includes('workerd'); } catch { return false; } }));
    const work = () => { let t = 0; for (const p of pids()) try { for (const k of readdirSync(`/proc/${p}/task`)) t += +readFileSync(`/proc/${p}/task/${k}/schedstat`, 'utf8').split(' ')[0] / 1e6; } catch { /* gone, or not a Linux */ } return t; };
    const many = +more[0] || 300, world = await raise('free', 202), rides = []; for (let s = 1; rides.length < 6 && s < 20; s++) { const p = new Autopilot(world, { seed: s }), r = record(world, (R, dt) => p.control(R, dt)); if (r && !doubts(r.states, r.run)) rides.push(r); }
    const hands = []; for (let i = 0; i < many; i++) { const r = poorer(rides[i % rides.length], 0.3 + Math.random() * 0.7); hands.push({ json: { v: 1, gen: GEN, key: newKey(), name: 'Rider ' + (i + 1), look: 3, gear: i % 3 ? 'board' : 'ski', ...r.run, was: null }, ghost: await pack(r.states) }); }
    const measure = async (name, n, f) => { const lag = [], t0 = work(), codes = {}; for (let i = 0; i < n; i++) { const t = performance.now(), s = await f(i); lag.push(performance.now() - t); codes[s] = (codes[s] || 0) + 1; } const t = work() - t0; lag.sort((a, b) => a - b); console.log(`${name}: ${n} times, ${(t / n).toFixed(2)} ms of work each, answered after ${lag[n >> 1].toFixed(1)} ms, ${lag[Math.floor(n * 0.95)].toFixed(1)} for 95 of 100. Answers: ${JSON.stringify(codes)}`); };
    const hand = (i, ghost, m) => say('/day/' + today, { method: 'POST', body: letter({ ...hands[i].json, ...m }, ghost), headers: { origin: 'http://localhost', 'cf-connecting-ip': `10.${i >> 8}.${i & 255}.1` } }).then(({ status, m }) => status + (m.why ? ' ' + m.why : ''));
    await measure('handed in, with the ghost', many, (i) => hand(i, hands[i].ghost)); await measure('without one, for whoever is not on it', many, (i) => hand(i, null, { key: newKey(), score: 100 }));
    const { m: B } = await say('/day/' + today); await measure('looked at', many, () => say('/day/' + today).then((r) => r.status)); let wrong = 0;
    await measure('ghosts', Math.min(many, 500), async (i) => { const r = B.rows[i % B.rows.length], a = await fetch(`${at}/day/${today}/${r.id}/${r.rev}`), s = await unpack(new Uint8Array(await a.arrayBuffer())); if (!s || doubts(s, r)) wrong++; return a.status; });
    console.log(`The board: ${B.of} have come down, ${B.rows.length} are on it, ${JSON.stringify(B).length} bytes; a ghost is ${Math.round(hands.reduce((n, h) => n + h.ghost.length, 0) / many)} bytes on average, and ${wrong} did not belong to their run`);
  } else throw new Error('node tools/board.mjs list | hush | off | try');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1; });
