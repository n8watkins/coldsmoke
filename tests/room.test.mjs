// worker/room.js itself: the lines, the storage and the alarm of a room, with stand-ins for what Cloudflare brings along. What a room decides is in tests/net.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as W from '../js/wire.js';
import { DEAF } from '../worker/limits.js';
import { SHUT } from '../worker/room-logic.js';
import { blankState } from '../js/physics.js';

const HERE = new URL('../worker/', import.meta.url), stand = `class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } } class Response { constructor(body, o) { this.status = o.status; this.webSocket = o.webSocket; } } class WebSocketRequestResponsePair {}
class WebSocketPair { constructor() { this[0] = {}; this[1] = { said: [], code: 0, serializeAttachment(a) { this.a = structuredClone(a); }, deserializeAttachment() { return this.a; }, send(m) { this.said.push(m); }, close(c) { this.code ||= c; } }; this[0].ours = this[1]; } }`;
const text = (await readFile(new URL('room.js', HERE), 'utf8')).replace(/^import .* from 'cloudflare:workers';$/m, stand).replace(/from '(\.[^']+)'/g, (_, p) => `from '${new URL(p, HERE)}'`);
const { Room } = await import('data:text/javascript,' + encodeURIComponent(text));

// A room with a clock of its own. people: their lines, as the room sees them.
async function place() {
  const box = new Map(), lines = [], day = { messages: 0, rows: 0, full: false }; let alarm = null, now = 1e6, end = null; const real = Date.now; Date.now = () => now;
  const ctx = {
    storage: { get: async (k) => structuredClone(box.get(k)), put: async (k, v) => { box.set(k, structuredClone(v)); }, getAlarm: async () => alarm, setAlarm: async (at) => { alarm = at; }, deleteAlarm: async () => { alarm = null; }, deleteAll: async () => { box.clear(); } },
    getWebSockets: () => lines.filter((l) => !l.gone), acceptWebSocket: (l) => { lines.push(l); }, setWebSocketAutoResponse() {}, getWebSocketAutoResponseTimestamp: (l) => l.ping ?? null, blockConcurrencyWhile: (f) => f(), waitUntil() {}, abort: (why) => { end = why; },
  };
  const env = { DAY: { idFromName: () => 0, get: () => ({ spend: async (n, rows) => { day.messages += n; day.rows += rows; return !day.full; } }) } }; let room; const begin = async () => { room = new Room(ctx, env); for (let i = 0; i < 9; i++) await 0; }; await begin();
  const knock = async (open) => { const r = await room.fetch({ url: 'https://x/room/BCDF', headers: { get: () => (open ? '1' : null) } }); return r.webSocket?.ours || r.status; };
  const r = {
    lines, day, box, knock, get room() { return room; }, get alarm() { return alarm; }, get end() { return end; }, get now() { return now; },
    // Time goes by, and the alarm goes off when it is due. Everybody whose page is alive sends a ping every ten seconds.
    wait: async (ms) => { for (const until = now + ms; now < until;) { now = Math.min(until, now + 1000); for (const l of lines) if (l.alive && !l.gone && now % 10e3 < 1000) l.ping = now; if (alarm && now >= alarm) { alarm = null; await room.alarm(); } } },
    come: async (name, more, l) => { l ||= await knock(!lines.length); if (typeof l === 'number') return l; l.alive = true; l.ping = now; await room.webSocketMessage(l, JSON.stringify({ t: 'hello', v: W.WIRE, name, look: 1, gear: 'board', hill: { level: 'old-growth', seed: 5, light: 'dawn' }, ...more })); l.id = l.a.id; return l; },
    say: (l, m) => room.webSocketMessage(l, typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m)),
    last: (l, t) => l.said.filter((m) => typeof m === 'string' && m[0] === '{').map((m) => JSON.parse(m)).filter((m) => m.t === t).at(-1),
    leave: () => { Date.now = real; },
    sleep: begin, // and wakes up again: of what it had in its head only what is written down is left, and what the lines keep
  };
  return r;
}

test('a host whose phone has died is let go of after a minute, also where somebody is at the door all the time', async () => {
  const r = await place(); try {
    const ada = await r.come('Ada'), ben = await r.come('Ben'); assert.equal(r.last(ben, 'room').host, ada.id); ada.alive = false;
    for (let i = 0; i < 6; i++) { await r.wait(20e3); const l = await r.knock(); await r.wait(2e3); l.gone = true; await r.room.webSocketClose(l); }
    assert.equal(r.last(ben, 'room').host, ben.id); assert.equal(r.last(ben, 'room').people.find((p) => p.id === ada.id).here, false); assert(ada.code, 'and their line is closed');
    assert(r.alarm > r.now && r.alarm <= r.now + 60e3, 'there is always a next look round');
  } finally { r.leave(); }
});

test('whoever floods a room is told to go, and a line that goes on after that is cut', async () => {
  const r = await place(); try {
    await r.come('Ada'); const eve = await r.come('Eve'), junk = new ArrayBuffer(1); let n = 0; while (!eve.code && n < 1000) { await r.say(eve, junk); n++; } assert.equal(eve.code, W.CLOSED.bad); assert(n < 60, n);
    assert.equal(r.end, null); await r.say(await r.come('Eve'), junk); for (let i = 1; i < DEAF; i++) await r.say(eve, junk); assert.equal(r.end, null, 'what was still on its way does no harm'); await r.say(eve, junk); assert(r.end);
    assert(r.day.messages >= DEAF && r.day.messages < DEAF + 100, 'and all of it is in the account of the day'); assert(r.box.get('room').people.some((p) => p.name === 'Ada'), 'the room is written down, so everybody finds their place again');
  } finally { r.leave(); }
});

test('a line that stood still for seconds loses neither the result nor the place', async () => {
  const r = await place(); try {
    const ada = await r.come('Ada'), ben = await r.come('Ben'), D = W.slate(), one = () => { W.write(D, blankState(), 1, r.now); return D.buffer.slice(0); };
    await r.say(ada, { t: 'go' }); await r.wait(4000); for (const l of [ada, ben]) await r.say(l, { t: 'on', n: 1 });
    for (let i = 0; i < 50; i++) { await r.say(ada, one()); await r.wait(100); } // five seconds down the hill, then into a tunnel
    await r.wait(9000); for (let i = 0; i < 90; i++) { await r.say(ada, one()); if (i === 80) await r.say(ada, { t: 'down', n: 1, score: 4800, time: 91 }); }
    const { table, people } = r.last(ben, 'room'); assert.deepEqual(table.map((q) => [q.name, q.score]), [['Ada', 4800]]); assert.equal(people.find((p) => p.id === ada.id).on, 0); assert.equal(ada.code, 0);
    await r.wait(20e3); for (let i = 0; i < 150; i++) await r.say(ada, one()); assert.equal(ada.code, 0, 'and nobody is taken for a flood after a long one');
  } finally { r.leave(); }
});

test('a room reports what it has used, and closes when the day has none left', async () => {
  const r = await place(); try {
    const ada = await r.come('Ada'); await r.come('Ben'); for (let i = 0; i < 50; i++) { await r.say(ada, { t: 'ready', on: i % 2 }); await r.wait(100); }
    await r.wait(61e3); assert.equal(r.day.messages, 52); assert(r.day.rows > 50 && r.day.rows < 60, r.day.rows); assert(r.lines.every((l) => !l.code));
    r.day.full = true; await r.say(ada, { t: 'ready', on: true }); await r.wait(61e3); assert(r.lines.every((l) => l.code === W.CLOSED.day), 'everybody is told why'); assert.equal(r.box.size, 0); assert.equal(r.alarm, null); assert.equal(await r.knock(), 404);
  } finally { r.leave(); }
});

test('fifty who come at once are written down in the end, though the room has long run dry', async () => {
  const r = await place(), later = []; const real = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => { later.push({ f, at: r.now + ms }); return later.length; }; const tick = async (ms) => { for (let t = 0; t < ms; t += 1000) { await r.wait(1000); for (const l of later.splice(0)) if (l.at <= r.now) l.f(); else later.push(l); } };
  try {
    for (let i = 0; i < W.MOST; i++) await r.come('P' + i); for (let i = 1; i < W.MOST; i++) await r.say(r.lines[i], { t: 'ready', on: true });
    const before = r.box.get('room').people; assert(before.filter((p) => p.ready).length < W.MOST - 1, 'there is not ink enough for all that at once'); await tick(8e3);
    const S = r.box.get('room'); assert.equal(S.people.length, W.MOST); assert.equal(S.people.filter((p) => p.ready).length, W.MOST - 1, 'and long before the next look round it is all there'); assert(r.day.rows + r.room.wrote < 90, 'without a row for each of them');
  } finally { globalThis.setTimeout = real; r.leave(); }
});

test('sixty-four whose lines all break at once get back in while the old lines are still dying', async () => {
  const r = await place(); try {
    for (let i = 0; i < W.MOST; i++) await r.come('P' + i, { key: String(i).padStart(32, 'a') }); const old = [...r.lines]; for (const l of old) l.alive = false;
    await r.wait(3000); const fresh = []; for (let i = 0; i < W.MOST; i++) { const l = await r.knock(); assert.equal(typeof l, 'object', `${i} is turned away with ${l}`); fresh.push(l); } // all of them dial before the first has said who they are
    for (let i = 0; i < W.MOST; i++) { await r.come('P' + i, { key: String(i).padStart(32, 'a') }, fresh[i]); assert.equal(fresh[i].id, old[i].id, 'and it is their own place'); }
    assert.equal(r.lines.filter((l) => !l.code).length, W.MOST); const l = await r.come('One more'); assert.equal(l.code, W.CLOSED.full);
  } finally { r.leave(); }
});

test('nothing piles up for a phone that has stopped: no voices any more after a while, and news as ever', async () => {
  const r = await place(); try {
    const ada = await r.come('Ada'), ben = await r.come('Ben'), cem = await r.come('Cem'), piece = () => W.say(W.ALL, 0, new Uint8Array(100)).buffer, heard = (l) => l.said.filter((m) => typeof m !== 'string').length;
    for (const l of [ada, ben, cem]) await r.say(l, { t: 'voice', near: true, all: true }); for (let i = 0; i < 20; i++) { await r.say(ada, piece()); await r.wait(100); } assert.equal(heard(ben), 20); assert.equal(heard(cem), 20);
    ben.alive = false; await r.wait(26e3); for (let i = 0; i < 20; i++) { await r.say(ada, piece()); await r.wait(100); } assert.equal(heard(ben), 20); assert.equal(heard(cem), 40); const n = ben.said.length; await r.say(ada, { t: 'ready', on: true }); assert.equal(ben.said.length, n + 1);
    ben.alive = true; await r.wait(11e3); await r.say(ada, piece()); assert.equal(heard(ben), 21, 'and when it wakes up again it goes on');
  } finally { r.leave(); }
});

test('a room that has slept still knows where those stand who have stopped the game, and who can hear whom', async () => {
  const r = await place(); try {
    const [ada, ben, cem, dan] = [await r.come('Ada'), await r.come('Ben'), await r.come('Cem'), await r.come('Dan')], all = [ada, ben, cem, dan], heard = () => { const h = all.filter((l) => l.said.some((m) => m instanceof Uint8Array && m[0] === 2)).map((l) => l.id); for (const l of all) l.said.length = 0; return h; }, says = (l) => r.say(l, W.say(W.NEAR, 0, new Uint8Array(100)).buffer);
    const at = (l, z) => { const R = blankState(), D = W.slate(); R.pos = [0, 0, z]; W.write(D, R, 1, r.now); return r.say(l, D.buffer); };
    for (const l of all) await r.say(l, { t: 'voice', near: true, all: false }); await r.say(ada, { t: 'go' }); await r.wait(4000); for (const l of [ada, ben, cem]) await r.say(l, { t: 'on', n: 1 });
    for (let i = 0; i < 40; i++) { await at(ada, -260 - i); await at(ben, -300 - i); await at(cem, -500 - i); await r.wait(100); } // then all three stop to talk, and Dan has stayed in the lobby
    for (const nap of [false, true]) { await r.wait(120e3); if (nap) await r.sleep(); heard(); await says(ada); assert.deepEqual(heard(), [ben.id], nap ? 'after the nap as before it' : 'before the nap'); await says(cem); assert.deepEqual(heard(), [], 'too far away'); await says(dan); assert.deepEqual(heard(), [], 'nobody is with them in the lobby'); }
    await r.say(ben, { t: 'off' }); heard(); await says(dan); assert.deepEqual(heard(), [ben.id]); await says(ada); assert.deepEqual(heard(), []);
  } finally { r.leave(); }
});

test('a new version of the server takes everybody\'s line, and the room is there when they dial again', async () => {
  const r = await place(), key = (i) => String(i).padStart(32, 'a'); try {
    const ada = await r.come('Ada', { key: key(1) }); await r.come('Ben', { key: key(2) }); await r.say(ada, { t: 'go' }); await r.say(ada, { t: 'on', n: 1 }); await r.say(ada, { t: 'down', n: 1, score: 4800, time: 91 }); await r.wait(2 * SHUT);
    for (const l of r.lines) l.gone = true; await r.sleep(); await r.wait(100e3); assert(r.box.size, 'nobody has been away for long'); // an evening in there, and only now it is empty
    const back = await r.come('Ada', { key: key(1) }); assert.equal(back.code, 0); assert.equal(back.id, ada.id); assert.deepEqual(r.last(back, 'room').table.map((q) => q.score), [4800]);
    back.gone = true; await r.room.webSocketClose(back); await r.wait(SHUT + 120e3); assert.equal(r.box.size, 0, 'and nobody comes any more');
  } finally { r.leave(); }
});
