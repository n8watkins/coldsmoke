#!/usr/bin/env node
// Rides the mountains of the coming days ahead, so that nobody has to on the day, and writes js/days-table.js.
//   node tools/days.mjs                 go on from where the table ends, until it holds three years
//   node tools/days.mjs --from=20900    the generator has changed: throw away day 20900 and all that follow, and make them again
//   --days=1096   how many days the table is to hold in the end, counted from its first     --jobs=2   how many ride at the same time
//   --minutes=1.7 stop after that long. What is done is written down: the same call without --from goes on from there
// Ten riders go down every mountain. Where four of them fall within the same few metres the mountain is unfair, and the day gets the next one. So it
// does if somebody never gets down, or if a mountain of that name has been there in the last two months.
import fs from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { planCourse, sculpt, shoulder } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { clamp, rng } from '../js/math.js';
import { dayLevel, timeOf } from '../js/daily.js';
import { FROM, TABLE } from '../js/days-table.js';

export const FILE = fileURLToPath(new URL('../js/days-table.js', import.meta.url)), DAYS = 1096, NAMES = 60, TRIES = 10;
const SPOT = 15, MANY = 4, LIMIT = 300; // metres that are one place, how many may not fall there, and seconds before we give up on somebody

export async function build(level) { const p = planCourse(level.seed, level), region = { at: (x, z) => shoulder(p, x, -z) }; return buildWorld(p, await sculpt(p, region, async () => {}), region); }

// ---- The riders ----
const still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false }), push = (x) => (Math.abs(x) > 0.3 ? Math.sign(x) : 0);
const ease = (x, want, dt) => { const k = (want === 0 || want * x < 0 ? 17 : 9) * dt; return x + clamp(want - x, -k, k); };
const bot = (w, o) => { const b = new Autopilot(w, o); return (R, dt) => b.control(R, dt); };
// Knows what to do, but sees everything a fifth of a second late, has only keys to do it with, and an unsteady hand.
function byHand(rider, seed, late = 0.22) {
  const now = still(), r = rng(seed * 99 + 7), seen = []; let t = 0, shake = 0, key = 0;
  return (R, dt) => {
    t += dt; seen.push({ t, ...rider(R, dt) }); while (seen.length > 1 && seen[1].t <= t - late) seen.shift();
    const then = seen[0].t > t - 0.2 ? still() : seen[0]; shake += (r.range(-0.9, 0.9) - shake * 2.2) * dt * 4;
    const s = then.steer + shake * 0.28; if (key === 0 || Math.abs(s) < 0.12 || s * key < 0) key = push(s); // a key stays down until it is clearly wrong
    return Object.assign(now, then, { steer: ease(now.steer, R.mode === 'ground' ? key : push(then.steer), dt), pitch: ease(now.pitch, push(then.pitch), dt) });
  };
}
const flatOut = (rest) => (R, dt) => { const o = rest(R, dt); return R.mode === 'ground' ? { ...o, pitch: 1, boost: R.boost > 0.25 || o.boost } : o; };
export const RIDERS = {
  careful: (w) => bot(w, { tricks: false }), trickster: (w, seed) => bot(w, { seed }), racer: (w, seed) => flatOut(bot(w, { seed, tricks: false })), both: (w, seed) => flatOut(bot(w, { seed })),
  human: (w, seed) => byHand(bot(w, { skill: 0.5, seed }), seed), beginner: (w, seed) => byHand(bot(w, { skill: 0.3, seed, pace: 14 }), seed), dawdler: (w, seed) => bot(w, { seed, pace: 13 }),
};
const TEN = [['careful', 1], ['trickster', 1], ['trickster', 2], ['trickster', 3], ['both', 1], ['both', 2], ['racer', 1], ['human', 1], ['human', 2], ['dawdler', 1]];
// One run: where they fell, and how it went, null if they never got down.
export function ride(w, control, { dt = 1 / 60, look = () => {} } = {}) {
  const bus = new Bus(), ph = new Physics(w, bus), R = ph.state, falls = []; let result = null;
  bus.on('crash', () => falls.push(R.d)); bus.on('finish', (e) => { result = e; });
  ph.start(); for (let t = 0; t < LIMIT && !result; t += dt) { ph.step(control(R, dt), dt); look(R, ph, t); }
  return { falls, result, R };
}
// The most riders who fell within the same few metres.
export function worst(rides) {
  const all = rides.flatMap((r, who) => r.falls.map((d) => ({ d, who }))); let most = 0;
  for (const { d } of all) most = Math.max(most, new Set(all.filter((f) => f.d >= d && f.d < d + SPOT).map((f) => f.who)).size);
  return most;
}
export async function check(n, k) {
  const w = await build(dayLevel(n, k)), rides = TEN.map(([who, seed]) => ride(w, RIDERS[who](w, seed)));
  return { n, k, fair: rides.every((r) => r.result) && worst(rides) < MANY, par: timeOf(w.plan) };
}

// ---- The table ----
export const text = (from, table) => `// Made by tools/days.mjs, not by hand. For every day from FROM on four digits: which try gave a fair mountain, and its par time in seconds.\nexport const FROM = ${from}; // ${new Date(from * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}\nexport const TABLE = '${table}';\n`;

async function main() {
  globalThis.matchMedia ||= () => ({ matches: false }); const { mountainName } = await import('../js/hud.js');
  const arg = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), num = (k, d) => (k in arg ? +arg[k] : d), t0 = Date.now(), stop = t0 + num('minutes', 1.7) * 60e3;
  const cut = num('from', FROM + TABLE.length / 4); if (!(cut >= FROM && cut <= FROM + TABLE.length / 4)) throw new Error(`The table goes from ${FROM} to ${FROM + TABLE.length / 4 - 1}: it can only go on from in there`);
  const end = FROM + num('days', Math.max(DAYS, TABLE.length / 4)); let table = TABLE.slice(0, (cut - FROM) * 4), n = cut;
  // Which name a day has depends on the days before it, whether it is fair does not. So those who ride go ahead with the first try of the next days, and the table follows.
  const jobs = Math.max(1, num('jobs', Math.min(2, cpus().length - 1))), done = new Map(), key = (day, k) => `${day}/${k}`;
  const hands = Array.from({ length: jobs }, () => new Worker(new URL(import.meta.url))), free = [...hands], queue = [];
  const give = () => { while (free.length && queue.length) free.pop().postMessage(queue.shift()); };
  for (const h of hands) { h.on('message', (r) => { done.get(key(r.n, r.k)).ready(r); free.push(h); give(); }); h.on('error', (e) => { throw e; }); }
  const ask = (day, k, soon) => { const id = key(day, k); if (!done.has(id)) { let ready; const p = new Promise((r) => { ready = r; }); p.ready = ready; done.set(id, p); queue[soon ? 'unshift' : 'push']([day, k]); give(); } return done.get(id); };
  const names = []; for (let d = Math.max(FROM, n - NAMES); d < n; d++) names.push(mountainName(d + 100000 * +table[(d - FROM) * 4]));
  const save = () => fs.writeFileSync(FILE, text(FROM, table));
  for (; n < end && Date.now() < stop; n++) {
    for (let d = n; d < Math.min(end, n + jobs * 2); d++) if (d > n || !names.includes(mountainName(d))) ask(d, 0);
    let k = 0, r = null;
    for (; k < TRIES; k++) { const name = mountainName(n + 100000 * k); if (names.includes(name)) { console.log(`${n}/${k}: ${name} was there not long ago`); continue; } r = await ask(n, k, true); if (r.fair) break; console.log(`${n}/${k}: ${dayLevel(n, k).kind} is unfair`); }
    if (k === TRIES) throw new Error(`Day ${n} has no fair mountain in ${TRIES} tries. Look at dayLevel(${n})`);
    table += k + String(r.par).padStart(3, '0'); names.push(mountainName(n + 100000 * k)); if (names.length > NAMES) names.shift();
    if ((n - cut) % 10 === 9) save();
  }
  save(); for (const h of hands) h.terminate();
  console.log(`${table.length / 4} of ${end - FROM} days, until ${new Date((FROM + table.length / 4 - 1) * 864e5).toISOString().slice(0, 10)}. ${((Date.now() - t0) / 1000 / Math.max(1, n - cut)).toFixed(2)} s a day.${n < end ? ` Not all of them yet, go on with: node tools/days.mjs --days=${end - FROM}` : ''}`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { if (isMainThread) await main(); else parentPort.on('message', async ([n, k]) => parentPort.postMessage(await check(n, k))); }
