#!/usr/bin/env node
// A mountain full of people for the server: so many riders in one room, each on a line of their own, and what that costs and what gets through.
//   npx wrangler dev --local --port 8787                in one window, then
//   node tools/crowd.mjs [PEOPLE] [SECONDS] [PORT] [together|spread]        64 riders, 20 seconds, all at once or one after the other
//   node tools/crowd.mjs 40 600 8787 open               40 of them on an open mountain for ten minutes, and a link: come and ride with them. LEVEL=id: another mountain
//   VOICES=8 node tools/crowd.mjs 64 20                                    all of them have their voices on, and eight talk without a break
// They are rides of the autopilot, sent ten times a second as the game does it. No browser and no picture.
import { readdirSync, readFileSync } from 'node:fs';
import * as W from '../js/wire.js';
import { planCourse, sculpt } from '../js/course.js';
import { buildWorld } from '../js/world.js';
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { levelOf } from '../js/levels.js';
import { smooth } from '../js/math.js';
import { OUTFITS } from '../js/rider.js';
import { packLook, readLook } from '../js/looks.js';
import { placeOf } from '../js/together.js';
import { PIECE, weigh } from '../js/speech.js';

const [many = 64, secs = 20, port = 8787, how = 'spread'] = process.argv.slice(2), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), url = `ws://localhost:${port}/room/`, talkers = +process.env.VOICES || 0;
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; }, f1 = (x) => x.toFixed(1);

// A few rides, as the bytes that go over the wire.
const level = levelOf(process.env.LEVEL || 'first-tracks'), plan = planCourse(level.seed, level), around = { at(x, z) { const d = -z, u = Math.abs(x - plan.at(plan.cx, d)); return plan.at(plan.P, d) + plan.at(plan.wallH, d) * smooth(0, 1, (u - plan.at(plan.W, d)) / plan.at(plan.wallW, d)); } };
const world = await buildWorld(plan, await sculpt(plan, around, async () => {}), around, async () => {}), rides = [];
for (let s = 0; s < 8; s++) { const ph = new Physics(world, new Bus()), pilot = new Autopilot(world, { seed: s + 1 }), ride = []; ph.reset(); ph.start(); for (let i = 0; i < 60 * 200 && ph.state.mode !== 'finish'; i++) { ph.step(pilot.control(ph.state, 1 / 60), 1 / 60); if (i % 6 === 0) { const D = W.slate(); W.write(D, ph.state, 1, 0); ride.push(new Uint8Array(D.buffer)); } } const { score, time } = ph.tricks.results(); rides.push(Object.assign(ride, { score, time })); }

// How much work the server has had, by the clock of the system: every process of workerd.
const work = () => { let t = 0; for (const p of readdirSync('/proc')) if (/^\d+$/.test(p)) try { if (!readFileSync(`/proc/${p}/cmdline`, 'utf8').includes('workerd')) continue; const s = readFileSync(`/proc/${p}/stat`, 'utf8'), v = s.slice(s.lastIndexOf(')') + 2).split(' '); t += (+v[11] + +v[12]) / 100; } catch { /* gone */ } return t; };

const NAMES = 'Ada Ben Mika Zoe Priya Lars Kiko Tom Nadia Oskar Bea Yuki Eli Farid Gwen Hugo Ines Joao Karl Lena'.split(' ');
const people = [], lag = [[], [], [], []], gap = [[], [], [], []], REACH = [120, 250, 600, Infinity]; let told = 0, said = 0, bytes = 0, goes = 0, counting = false; const speech = { n: 0, bytes: 0, late: [], lost: 0 };
async function come(i, code) {
  const p = { i, got: new Map(), ears: new Map(), room: null, ride: rides[i % rides.length], at: how === 'together' ? 0 : Math.floor((i / many) * rides[i % rides.length].length * 0.7) }; people.push(p);
  p.ws = new WebSocket(url + (code || 'new'), { headers: { origin: 'http://localhost:' + port } }); p.ws.binaryType = 'arraybuffer';
  await new Promise((ok, no) => {
    p.ws.onopen = () => p.ws.send(JSON.stringify({ t: 'hello', v: W.WIRE, name: NAMES[i % NAMES.length] + (i < NAMES.length ? '' : ' ' + Math.floor(i / NAMES.length + 1)), look: packLook(readLook(i % OUTFITS.length)), gear: i % 3 ? 'board' : 'ski', hill: { level: level.id, seed: level.seed, light: 'bluebird' }, key: W.newKey() }));
    p.ws.onclose = (e) => { no(new Error(`${i}: closed with ${e.code}`)); p.shut = e.code; };
    p.ws.onmessage = (e) => {
      const now = performance.now();
      if (typeof e.data === 'string') { if (counting) { said += e.data.length; told++; } const m = JSON.parse(e.data); if (m.t === 'in') { p.id = m.id; p.code = m.code; } else if (m.t === 'room') { p.room = m; ok(); } else if (m.t === 'some') for (const q of m.people) { const o = p.room.people.findIndex((x) => x.id === q.id); if (o < 0) p.room.people.push(q); else p.room.people[o] = q; } return; }
      const B = new Uint8Array(e.data); if (B[0] === 2) { // somebody's voice: when it was said is written where the sound would be
        const { who, count, sound } = W.said(B), was = p.ears.get(who); p.ears.set(who, count); if (!counting) return; speech.n++; speech.bytes += B.length; speech.late.push(now - new DataView(sound.slice(0, 8).buffer).getFloat64(0)); if (was !== undefined) speech.lost += (count - was + 255) % 256; return; }
      if (counting) { bytes += e.data.byteLength; goes++; }
      W.unpack(e.data, (D) => { const { who, at } = W.headOf(D), x = D.getFloat32(W.HEAD, true), z = D.getFloat32(W.HEAD + 8, true), was = p.got.get(who); if (counting && p.x !== undefined) { const k = REACH.findIndex((r) => Math.hypot(x - p.x, z - p.z) < r); lag[k].push(now - at); if (was) gap[k].push(now - was); } p.got.set(who, now); });
    };
  });
  return p;
}
const first = await come(0), { code } = first; for (let i = 1; i < many; i += 8) { await Promise.all(Array.from({ length: Math.min(8, many - i) }, (_, k) => come(i + k, code))); }
await sleep(400); console.log(`${people.length} people in room ${code}, everybody knows of ${Math.min(...people.map((p) => p.room.people.length))} to ${Math.max(...people.map((p) => p.room.people.length))}`);
const open = how === 'open', say = (p, m) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(m)); }; say(first, open ? { t: 'open', on: true } : { t: 'go' }); await sleep(100); for (const p of people) { say(p, { t: 'on', n: 1 }); if (talkers) say(p, { t: 'voice', near: true, all: true }); }
if (open) { console.log(`Come and ride with them: http://localhost:${process.env.PAGE || port}/?room=${code}`); for (const p of people) p.at = Math.floor(Math.random() * (p.ride.length + 200)) - 200; } // all over the hill, some up at the gate, some for a moment and some for half a minute

// From the gate down, and on an open mountain straight up again.
const t0 = performance.now(), timers = people.map((p, i) => {
  const own = placeOf(i), go = () => {
    if (open && p.at === p.ride.length) say(p, { t: 'down', n: 1, score: Math.round(p.ride.score * (0.6 + Math.random() * 0.8)), time: p.ride.time * (0.95 + Math.random() * 0.2) }); if (open && p.at > p.ride.length + 60) { p.at = -Math.floor(Math.random() * 200); p.ride = rides[Math.floor(Math.random() * rides.length)]; say(p, { t: 'on', n: 1 }); }
    const k = p.at++; if (k < 0 && k % 5) return; const b = p.ride[Math.max(0, Math.min(k, p.ride.length - 1))].slice(), D = new DataView(b.buffer), near = Math.max(0, 1 - k / 60); D.setUint32(4, performance.now(), true);
    if (open && near) { const f = Math.min(1, near), x = D.getFloat32(W.HEAD, true), z = D.getFloat32(W.HEAD + 8, true), to = [x + own.aside * f, z + own.back * f]; D.setFloat32(W.HEAD, to[0], true); D.setFloat32(W.HEAD + 4, D.getFloat32(W.HEAD + 4, true) + world.heightAt(...to) - world.heightAt(x, z), true); D.setFloat32(W.HEAD + 8, to[1], true); }
    p.x = D.getFloat32(W.HEAD, true); p.z = D.getFloat32(W.HEAD + 8, true); if (p.ws.readyState === 1) p.ws.send(b); }; return setTimeout(() => { go(); timers[i] = setInterval(go, 100); }, (i * 37) % 100); });
const mouths = people.slice(many - talkers).map((p) => { let n = 0; return setInterval(() => { const sound = new Uint8Array(weigh(PIECE)); new DataView(sound.buffer).setFloat64(0, performance.now()); if (p.ws.readyState === 1) p.ws.send(W.say(W.NEAR | W.ALL, n = (n + 1) & 255, sound)); }, 100); });
await sleep(2000); counting = true; const w0 = work(), t1 = performance.now(); await sleep(secs * 1000); counting = false; const w1 = work(), t = (performance.now() - t1) / 1000; for (const x of [...timers, ...mouths]) { clearInterval(x); clearTimeout(x); }
console.log(`in: ${Math.round(many * 10)} states a second. out: ${f1(goes / t)} messages a second, each rider ${f1(goes / t / many)} a second and ${f1(bytes / t / many / 1000)} kB/s; ${told} pieces of news, ${f1(said / 1000 / many)} kB each`);
console.log(`the server: ${f1((w1 - w0) / t * 100)} % of one core, ${((w1 - w0) / t / ((many + talkers) * 10) * 1000).toFixed(3)} ms for a message`);
if (talkers) console.log(`voices: ${talkers} talk, everybody hears ${f1(speech.n / t / many / 10)} of them, ${f1(speech.bytes / t / many / 1000)} kB/s; on the way ${f1(pct(speech.late, 0.5))} ms, 95 of 100 under ${f1(pct(speech.late, 0.95))}, at most ${f1(pct(speech.late, 1))}; ${speech.lost} pieces of ${speech.n} lost`);
REACH.forEach((r, k) => { if (lag[k].length) console.log(`${r === Infinity ? 'further off' : 'within ' + r + ' m'}: ${f1(lag[k].length / t / many)} states a second each, on the way ${f1(pct(lag[k], 0.5))} ms, 95 of 100 under ${f1(pct(lag[k], 0.95))}, at most ${f1(pct(lag[k], 1))}; from one to the next ${f1(pct(gap[k], 0.5))} ms, 95 of 100 under ${f1(pct(gap[k], 0.95))}`); });
const shut = people.filter((p) => p.shut); if (shut.length) console.log(`${shut.length} were shown out: ${[...new Set(shut.map((p) => p.shut))]}`);
for (const p of people) { p.ws.onclose = null; p.ws.close(1000); } process.exit(shut.length ? 1 : 0);
