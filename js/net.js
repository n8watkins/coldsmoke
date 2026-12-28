// The line to a room: opens it, keeps it, and gets it back when it is lost. What goes over it is in wire.js, what the game makes of it in
// together.js, the other end of it in worker/. Nothing here is started, and no address is asked for anything, before somebody presses a button.
//
//   roomsAt()      where the rooms are, or null where this page has none: then nobody is offered to ride together
//   Net            on     somebody wants to be in a room        live   and the line stands
//                  enter(code, me)   '' opens a new room. me: () => { name, look, gear, hill }, asked again whenever the line is laid afresh
//                  text(m)  ride(R, run, rate)  talk(bits, sound)  leave()   room   the last that was heard of the room, see room-logic.js
//                  say(what, data)   how it tells: 'in' 'room' 'go' 'state' 'talk' 'lost', and 'over' with the word why
import { WIRE, MOST, ROWS, CLOSED, slate, write, unpack, say, said, isSaid, cleanName, cleanLook, cleanGear, cleanHill, cleanResult, cleanCode, newKey } from './wire.js';

const HOMES = ['coldsmoke.n8builds.dev', 'coldsmoke.n8builds.workers.dev'];
const PING = 10e3, DEAF = 7e3;                 // ms between two "are you there", and how long to wait for the answer
const SLOW = 8e3;                              // ms for a line to stand, before trying afresh
const AGAIN = [400, 1000, 2000, 4000, 8000];   // ms until the next try, and the one after
const GIVE_UP = 11 * 60e3;                     // by then our place in the room is gone as well, see AWAY in room-logic.js
const WHY = Object.fromEntries(Object.entries(CLOSED).map(([word, n]) => [n, word]));

// The rooms live at the owner's own address, and on this machine under `npx wrangler dev` (port 8787, or any with ?rooms). A page served as
// plain files, or shown inside another page, has none. The address says which it is, so nobody has to be asked.
export function roomsAt(at = location, framed = self !== top) {
  if (framed) return null;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(at.hostname);
  if (!(HOMES.includes(at.hostname) || (local && (at.port === '8787' || new URLSearchParams(at.search).has('rooms'))))) return null;
  return `${at.protocol === 'https:' ? 'wss' : 'ws'}://${at.host}/room/`;
}
// When the rooms open again after a day that is used up: at midnight for the server, told by the clock on the wall here.
export const reopens = (now = Date.now()) => { const t = new Date(now); t.setUTCHours(24, 0, 0, 0); return t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
// What to send to a friend. Opening it costs the server nothing: it is the page, and the code is for the page to read.
export const linkTo = (code, at = location) => `${at.origin}${at.pathname}?room=${code}${new URLSearchParams(at.search).has('rooms') ? '&rooms' : ''}`;

export class Net {
  // open, now, keep: what a browser has, and what tests put in its place. keep: { get(code), set(code, key) }, our place in a room over a reload.
  constructor({ url, say, open = (u) => new WebSocket(u), now = () => performance.now(), keep = null, clock = true }) {
    Object.assign(this, { url, say, open, now, keep, clock }); this.D = slate(); this.on = this.live = false; this.room = null; this.code = ''; this.id = 0; this.trip = 80; this.count = this.talked = 0;
  }
  enter(code, me) {
    this.leave(); Object.assign(this, { on: true, code: cleanCode(code), me, id: 0, room: null, tries: 0, gone: null, again: 0 }); this.key = this.keep?.get(this.code) || newKey();
    if (this.clock) this.tick = setInterval(() => this.beat(), 500);
    this.dial();
  }
  leave() { if (this.live) this.text({ t: 'bye' }); if (this.on) this.keep?.set(this.code, null); this.stop(); }
  stop() { clearInterval(this.tick); const { ws } = this; this.ws = null; this.on = this.live = false; this.room = null; this.id = 0; if (ws) try { ws.close(1000); } catch { /* it was not open yet */ } }

  dial() {
    let ws; try { ws = this.open(this.url + (this.code || 'new')); } catch { return this.shut(0); }
    this.ws = ws; ws.binaryType = 'arraybuffer'; this.since = this.heard = this.sent = this.now(); this.asked = 0;
    ws.onopen = () => { if (ws === this.ws) ws.send(JSON.stringify({ t: 'hello', v: WIRE, ...this.me(), key: this.key })); };
    ws.onmessage = (e) => { if (ws === this.ws) this.hear(e.data); };
    ws.onclose = (e) => { if (ws === this.ws) this.shut(e.code); };
  }
  hear(data) {
    const now = this.heard = this.now();
    if (typeof data !== 'string') { const B = new Uint8Array(data); return isSaid(B) ? this.say('talk', said(B)) : unpack(data, (D) => this.say('state', D)); }
    if (data === 'pong') { if (this.asked) this.trip += (Math.min(now - this.asked, 2000) - this.trip) * (this.timed ? 0.4 : 1); this.timed = true; this.asked = 0; return; }
    let m; try { m = JSON.parse(data); } catch { return; }
    if (m?.t === 'in' && cleanCode(m.code)) {
      const back = this.id !== 0; this.id = m.id; this.key = String(m.key); this.code = m.code; this.keep?.set(m.code, this.key);
      this.live = true; this.tries = 0; this.gone = null; this.ping(now); this.say('in', { back });
    } else if (m?.t === 'room' || (m?.t === 'some' && this.room)) { const room = tidy(m.t === 'some' ? join(this.room, m) : m); if (room) { this.room = room; this.say('room', room); } } else if (m?.t === 'go' && Number.isInteger(m.n)) this.say('go', { n: m.n, at: now + Math.min(Math.max(+m.in || 0, 0), 10e3) - Math.min(this.trip / 2, 400) });
  }
  // The line is down. A number of ours says that there is no use in trying again.
  shut(code) {
    this.ws = null; const was = this.live, now = this.now(), why = WHY[code]; this.live = false; if (!this.on) return;
    if (why) { if (why !== 'old') this.keep?.set(this.code, null); this.stop(); return this.say('over', why); } // whoever has an old version loads the page again, and then they want their place back
    this.gone ??= now;
    if (now - this.gone > GIVE_UP || (!this.id && this.tries >= 2)) { this.stop(); return this.say('over', 'dead'); } // never got in at all: say so soon
    this.again = now + AGAIN[Math.min(this.tries++, AGAIN.length - 1)]; if (was) this.say('lost');
  }
  drop() { const { ws } = this; this.ws = null; try { ws?.close(); } catch { /* so be it */ } this.shut(0); }
  ping(now) { this.asked = this.sent = now; this.put('ping'); }
  // Twice a second: is everybody still there?
  beat() {
    if (!this.on) return; const now = this.now(), held = now - (this.beaten ?? now) - 1500; this.beaten = now;
    // A mountain was going up, or the page slept: what came in meanwhile has not been read yet. So judge next time, but do judge then, however slow the page is.
    if (held > 0 && !this.late) { this.late = true; this.since += held; if (this.live && now - this.sent > PING) this.put('ping'); return; } this.late = false;
    if (!this.ws) { if (now >= this.again) this.dial(); return; }
    if (!this.live) { if (now - this.since > SLOW) this.drop(); return; }
    if (this.asked && now - this.asked > DEAF && now - this.heard > DEAF) return this.drop();
    if (now - this.sent > PING) this.ping(now);
  }
  // The page is looked at again. A phone may have cut the line long ago and not have said so.
  wake() { if (!this.on) return; if (!this.ws) this.again = 0; else if (this.live) { this.ping(this.now()); this.asked = this.now() - DEAF + 2500; this.heard = Math.min(this.heard, this.asked); } this.beaten = this.now(); this.beat(); }

  put(data) { if (this.ws?.readyState === 1) this.ws.send(data); }
  text(m) { if (this.live) this.put(JSON.stringify(m)); }
  // How we ride. On a line that does not keep up a new state is worth more than a queue of old ones.
  ride(R, run, rate = 1) { if (this.live && !(this.ws.bufferedAmount > 400 + this.talked)) { this.put(write(this.D, R, run, this.now(), rate)); return true; } return false; }
  // What we say, a tenth of a second at a time. Half a second of it may wait for a line that stutters; what is older than that nobody needs any more.
  talk(bits, sound) { if (!this.live || this.ws.bufferedAmount > 5000) return false; this.put(say(bits, this.count = (this.count + 1) & 255, sound)); this.talked = 900; clearTimeout(this.hush); this.hush = setTimeout(() => { this.talked = 0; }, 400); return true; }
}

// In a big room only what is new is said: those who have come or changed, who has gone, and their rows of the table.
function join(room, { host, people, gone, table }) {
  const list = (x) => (Array.isArray(x) ? x.filter((y) => y && typeof y === 'object') : []), out = new Set(Array.isArray(gone) ? gone : []);
  const into = (old, fresh) => { const all = new Map(old.map((x) => [x.id, x])); for (const x of fresh) all.set(x.id, x); return [...all.values()]; };
  return { ...room, host, people: into(room.people.filter((p) => !out.has(p.id)), list(people)), table: into(room.table, list(table)) };
}
// What a room says about itself, with everything in it that could not be taken out. The room has looked at it as well, but this is what we go by.
const whole = (x, most = 1e6) => (Number.isInteger(x) && x >= 0 && x <= most ? x : 0);
export function tidy(m) {
  const hill = cleanHill(m.hill); if (!hill || !Array.isArray(m.people)) return null;
  const people = m.people.slice(0, MOST).filter((p) => p && whole(p.id, 255)).map((p) => ({ id: p.id, slot: whole(p.slot, MOST - 1), name: cleanName(p.name) || 'Rider', look: cleanLook(p.look), gear: cleanGear(p.gear), ready: !!p.ready, on: whole(p.on), here: !!p.here, voice: whole(p.voice, 3), odd: !!p.odd }));
  const table = (Array.isArray(m.table) ? m.table : []).slice(0, ROWS).map((r) => ({ ...cleanResult(r), ...(r?.fast >= 0 && r.fast < r.time ? { fast: r.fast } : {}), id: whole(r?.id, 255), slot: whole(r?.slot, MOST - 1), name: cleanName(r?.name) || 'Rider' })).filter((r) => r.score !== undefined);
  return { code: cleanCode(m.code), host: whole(m.host, 255), hill: { ...hill, n: whole(m.hill.n) }, run: { n: whole(m.run?.n), hill: whole(m.run?.hill) }, open: !!m.open, table, people };
}

// ---- Names ----------------------------------------------------------------------------------------------------------------------------
// Something to be called for whoever does not want to type, or has no keys to do it with. Nobody has to give a name of their own.
const HOW = ['Fast', 'Snowy', 'Lucky', 'Brave', 'Happy', 'Icy', 'Wild', 'Sunny', 'Quick', 'Frosty', 'Funky', 'Mighty'], WHO = ['Lynx', 'Marten', 'Otter', 'Raven', 'Badger', 'Moose', 'Owl', 'Hare', 'Fox', 'Yeti', 'Goat', 'Penguin', 'Bear', 'Wolf'];
export function anyName(random = Math.random) { for (;;) { const s = `${HOW[Math.floor(random() * HOW.length)]} ${WHO[Math.floor(random() * WHO.length)]}`; if (s.length <= 12) return s; } }
