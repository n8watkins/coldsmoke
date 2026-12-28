// What happens in a room, as plain logic: no sockets, no clock and no storage of its own, so tests/net.test.mjs can play a whole evening in a
// blink. room.js puts it on the network. A room only knows who is in, where they are going to ride and how each run went, and passes on what
// the riders say about themselves. It does not know the mountain and cannot tell whether a score was earned.
//
//   S      all there is to know, plain data that room.js keeps:
//          { code, next, people, hill, run, table, open }
//          people   { id, key, slot, name, look, gear, ready, on, here, gone, print, voice }   on: the run they are riding, or 0; gone: since when they
//                   are away; voice: whom they want to hear and to be heard by, NEAR, ALL, both or 0
//          hill     { n, level, seed, light }   where to: n goes up with every change
//          run      { n, hill, at }             the last run that was started, on which hill, and when. table: how it went for those who are down
//          open     true: nobody waits for anybody. The run is there as long as the hill is, and whoever is in goes down it when they like
//          before   { hill, run, table } of the last hill that somebody rode, while the host of an open one is only looking at others. last: the
//                   highest number that a run has had
//   io     send(id, string or bytes), close(id, code), save(), soon(ms): call release() in a moment
//
// From a browser: hello, me, ready, hill, open, print, go, on, down, off, voice, bye, and as bytes riders' states and what they say. To it: `in` once, then
// `room` with everything whenever something changes, `go` when a run starts, and the others' states and voices. In a big room `some` takes the place of
// `room` where only a little has changed.
import { WIRE, MOST, ROWS, NAME, SIZE, NEAR, ALL, EARSHOT, VOICES, PAUSE, isSaid, read, slate, N, cleanName, cleanKey, cleanLook, cleanGear, cleanHill, cleanResult, cleanPrint, samePrint, CLOSED } from '../js/wire.js';

export const AWAY = 10 * 60e3;       // ms somebody who is gone can come back to their place: a phone in a pocket, a closed lid
export const HOLD = 60e3;            // ms for which nobody else gets that place, however full it is: a lift, a tunnel
export const COUNT = 3400;           // ms from "Go" to the start: three, two, one
export const SHUT = 10 * 60e3;       // ms until an empty room is given up
export const OLD = 4 * 3600e3;       // ms that a room lasts at the most
// With everybody's state sent on to everybody, fifty riders would be 25,000 messages a second. So with more than FEW on the hill the room collects
// them, and each rider gets one message ten times a second with whoever is new in it: all who are close, the others now and then.
export const FEW = 6;                // riders up to whom every state goes on at once
const TICK = 95;                     // ms between two of those messages. No clock runs for them: the next state that comes in sees that it is time
const REACH = [[120, 0], [250, 190], [600, 390], [Infinity, 990]]; // metres to somebody, and ms between two states of them at that distance
const RIDES = 3000;                  // ms since their last state for which somebody is taken to be on the hill. Whoever is not gets none
const HUSH = 200;                    // ms between two rounds of news in a room of more than SMALL. Up to that everything is said whole and at once
export const SMALL = 8;
const TEXTS = 240;                   // of these a minute, from one person: no finger drums on a button faster than that for so long. States are counted in limits.js

export const newRoom = (code, now) => ({ code, made: now, idle: now, next: 1, people: [], hill: null, run: { n: 0, hill: 0, at: now - COUNT }, table: [], open: false, before: null, last: 0 });
const blank = () => ({ all: false, who: new Set(), gone: new Set(), rows: new Set() });

export class Party {
  constructor(S, io) {
    this.S = S; this.io = io; this.V = new Float64Array(N); this.D = slate(); this.bytes = new Uint8Array(this.D.buffer); this.said = new Map();
    this.riders = new Map(); this.on = []; this.pick = []; this.flushed = -Infinity; this.news = blank(); this.told = -Infinity; this.waiting = false; this.chief = this.host; this.ears = new Map(); // whom each of them hears, and since when not any more
  }
  get here() { return this.S.people.filter((p) => p.here); }
  // Whoever has been here longest picks the level and says go. When they are away the next one does, and gives it back when they return.
  get host() { return this.here[0]?.id || 0; }
  find(id) { return this.S.people.find((p) => p.id === id); }
  // A number that nobody has, neither in here nor on the table.
  fresh() { const { S } = this; for (;;) { const id = S.next; S.next = S.next % 250 + 1; if (!this.find(id) && !S.table.some((r) => r.id === id)) return id; } }

  // Somebody wants in. Gives them their place, or says why not (a number from CLOSED). Once room.js knows which line is theirs: greet.
  join(m, now, key) {
    const { S } = this; if (!m || m.t !== 'hello') return CLOSED.bad;
    if (m.v !== WIRE) return CLOSED.old;
    let p = typeof m.key === 'string' && m.key ? S.people.find((q) => q.key === m.key) : null;
    if (p?.here) this.io.close(p.id, CLOSED.taken); // the line they had is dead, or the page is open twice
    if (!p) {
      if (S.people.length >= MOST) { // a place that has been empty for a while goes to whoever comes, the one that has been empty longest first
        const gone = S.people.filter((q) => !q.here && now - q.gone >= HOLD).sort((a, b) => a.gone - b.gone)[0]; if (!gone) return CLOSED.full;
        S.people.splice(S.people.indexOf(gone), 1); this.strike(gone.id);
      }
      let slot = 0; while (S.people.some((q) => q.slot === slot)) slot++;
      p = { id: this.fresh(), key: cleanKey(m.key) || key, slot, on: 0, print: null }; S.people.push(p);
    }
    Object.assign(p, { name: this.called(cleanName(m.name) || 'Rider', p.id), look: cleanLook(m.look), gear: cleanGear(m.gear), ready: false, on: 0, here: true, gone: 0, voice: 0 }); // on and voice: whoever rides or listens says so again
    S.hill ||= { n: 1, ...(cleanHill(m.hill) || { level: 'first-tracks', seed: 1, light: 'bluebird' }) };
    return p;
  }
  // Nobody has the name of somebody who is here already: the second Ada is Ada 2.
  called(name, id) {
    const taken = new Set(this.S.people.filter((q) => q.id !== id).map((q) => q.name.toLowerCase())); let is = name;
    for (let n = 2; taken.has(is.toLowerCase()); n++) is = `${[...name].slice(0, NAME - 1 - String(n).length).join('').trimEnd()} ${n}`; return is;
  }
  greet(p, now) { this.io.send(p.id, JSON.stringify({ t: 'in', id: p.id, key: p.key, code: this.S.code })); if (this.S.people.length > SMALL) this.io.send(p.id, JSON.stringify(this.view())); this.tell(now, p); }
  // The line to somebody is gone. They keep their place for a while.
  lost(id, now) { const p = this.find(id); if (!p || !p.here) return; p.here = false; p.gone = now; p.ready = false; p.on = p.voice = 0; this.forget(id); if (!this.here.length) this.S.idle = now; this.tell(now, p); }
  leave(id, now) { const { S } = this, i = S.people.findIndex((p) => p.id === id); if (i < 0) return; S.people.splice(i, 1); this.forget(id); this.strike(id); if (!this.here.length) S.idle = now; this.tell(now); }
  // Their place is given up, and somebody else may get the number: nobody has silenced that one.
  strike(id) { this.news.gone.add(id); for (const q of this.S.people) if (q.shut?.includes(id)) q.shut = q.shut.filter((x) => x !== id); }

  forget(id) { this.said.delete(id); this.riders.delete(id); this.ears.delete(id); }

  // A short text from somebody who is in. False if it makes no sense: room.js keeps count of that.
  text(id, m, now) {
    const { S } = this, p = this.find(id); if (!p || !m || typeof m !== 'object') return false;
    let row = null; const host = id === this.host, count = this.said.get(id) || { from: now, n: 0 }; if (now - count.from > 60e3) { count.from = now; count.n = 0; } this.said.set(id, count); if (++count.n > TEXTS) return false;
    switch (m.t) {
      case 'me': p.name = this.called(cleanName(m.name) || p.name, id); p.look = cleanLook(m.look); p.gear = cleanGear(m.gear); break;
      case 'ready': p.ready = !!m.on; break;
      case 'hill': { const h = cleanHill(m); if (!h) return false; if (!host) return true; // they were not the host any more when this got here
        const { hill, run, table, before } = S, is = (q) => q && q.level === h.level && q.seed === h.seed && q.light === h.light; this.news.all = true; if (is(hill)) break; // there and back in one go: nothing has changed, they only want an answer
        const used = table.length > 0 || S.people.some((q) => q.on === run.n); S.hill = { n: hill.n + 1, ...h }; for (const q of S.people) { q.ready = false; q.print = null; }
        // The others ride on while the host looks at another mountain. Back at the one before, everything is as it was: the same run, and its table.
        // One guest who has dropped in on the other one does not change that. They are still written on the table of theirs, and nobody has come down it yet.
        if (S.open && !table.length && is(before?.hill)) Object.assign(S, { run: { ...before.run, hill: S.hill.n }, table: before.table, before: used ? { hill, run, table } : null });
        else if (is(run.down)) run.hill = S.hill.n; // starting together, and back where the last run went: whoever comes late can still go after the others
        else if (S.open) { this.begin(now - COUNT); S.before = used ? { hill, run, table } : before; } break; }
      case 'open': if (!host || S.open === !!m.on) return true; S.open = !!m.on; if (S.open && S.run.hill !== S.hill.n) this.begin(now - COUNT); for (const q of S.people) q.ready = false; this.news.all = true; break;
      case 'print': { const f = cleanPrint(m.p); if (!f) return false; if (m.n !== S.hill.n) return true; p.print = f; if (host) this.news.all = true; break; } // everybody is held against the host's
      case 'go': if (!host || S.open || S.run.hill === S.hill.n && now - S.run.at < COUNT) return true; // the other half of a double click would be a run that nobody is on
        if (this.waiting) this.release(now); // the mountain that they go down may still be on its way to them, and they would drop in on the one before
        this.begin(now); for (const q of S.people) q.ready = false; this.news.all = true;
        for (const q of this.here) this.io.send(q.id, JSON.stringify({ t: 'go', n: S.run.n, in: COUNT })); break;
      case 'on': if (!Number.isInteger(m.n) || m.n < 1 || m.n > Math.max(S.last || 0, S.run.n)) return true; p.on = m.n; p.ready = false; break; // also one that is long over for the rest: they are still on their way down it, and their line may have broken
      case 'off': p.on = 0; break;
      case 'down': { const r = cleanResult(m); if (!r) return false; const table = m.n === S.run.n ? S.table : m.n === S.before?.run.n ? S.before.table : null; if (!table || !p.on) { p.on = 0; break; } p.on = 0; // from a run that is over: nobody asks any more
        const was = table.find((q) => q.id === id), one = { id, slot: p.slot, name: p.name, ...r }, least = was && Math.min(r.time, was.fast ?? was.time); if (table === S.table) row = was || one; if (!was) this.write(one, table); else if (r.score > was.score) Object.assign(was, one);
        if (was) { delete was.fast; if (least < was.time) was.fast = least; } break; } // the ride with the most points. fast: their time on another one, if that was less
      case 'voice': p.voice = (m.near ? NEAR : 0) | (m.all ? ALL : 0); p.shut = (Array.isArray(m.shut) ? m.shut : []).slice(0, MOST).filter(Number.isInteger); break; // shut: whom they do not want to hear
      case 'bye': this.leave(id, now); this.io.close(id, 1000); return true;
      default: return false;
    }
    this.tell(now, p, row); return true;
  }
  // Down the hill that stands, from now on. An open mountain counts nothing down, so there it is from one COUNT ago: a Go right after it is no second half of a double click.
  begin(now) { const { S } = this; S.last = Math.max(S.last || 0, S.run.n) + 1; S.run = { n: S.last, hill: S.hill.n, at: now, down: S.hill }; S.table = []; S.before = null; }
  // Where people come and go all evening the table would never end: then the lowest of those who have left go first.
  write(row, table) { table.push(row); if (table.length <= ROWS) return; const low = [...table].sort((a, b) => a.score - b.score), out = low.find((r) => !this.find(r.id)) || low[0]; table.splice(table.indexOf(out), 1); this.news.all = true; }
  // How somebody rides, for the others on the hill. Read once before it goes on, so that no browser ever gets rubbish from here.
  state(id, buffer, now) {
    if (buffer.byteLength !== SIZE) return false;
    this.bytes.set(new Uint8Array(buffer)); if (!read(this.D, this.V)) return false;
    let r = this.riders.get(id); if (!r) this.riders.set(id, r = { id, bytes: new Uint8Array(SIZE), at: 0, run: 0, x: 0, z: 0, had: new Map() }); const comes = r.run !== this.bytes[2] || now - r.at >= RIDES;
    r.bytes.set(this.bytes); r.bytes[1] = id; r.at = now; r.run = this.bytes[2]; r.x = this.V[0]; r.z = this.V[2];
    if (comes) this.around(r, now);
    const { on } = this; on.length = 0; for (const q of this.riders.values()) if (now - q.at < RIDES) on.push(q); // had: when they were last sent the state of whom
    if (on.length <= FEW) { for (const q of on) if (q !== r && q.run === r.run) { this.io.send(q.id, r.bytes.slice()); q.had.set(id, now); } } else if (now - this.flushed >= TICK) this.flush(now);
    return true;
  }
  // Whoever comes onto the hill, or goes on after a pause, is told where all the others on their run are. Those who have stopped the game there say nothing themselves, but they can be heard.
  around(r, now) {
    const all = this.S.people.filter((p) => p.id !== r.id).map((p) => this.place(p, now)).filter((q) => q?.run === r.run); if (!all.length) return;
    const B = new Uint8Array(all.length * SIZE); all.forEach((q, i) => { B.set(q.bytes, i * SIZE); r.had.set(q.id, now); }); this.io.send(r.id, B);
  }
  // A room that has slept has forgotten where everybody was, and whoever has stopped the game does not say it again. So the line keeps the last of it, see room.js.
  last(id) { return this.riders.get(id)?.bytes; }
  recall(id, bytes) { this.bytes.set(bytes); if (read(this.D, this.V)) this.riders.set(id, { id, bytes, at: -Infinity, run: bytes[2], x: this.V[0], z: this.V[2], had: new Map() }); }
  // To each rider what is new of the others on their run, in one go.
  flush(now) {
    const { on, pick } = this; this.flushed = now;
    for (const q of on) {
      let n = 0;
      for (const r of on) {
        const had = q.had.get(r.id) ?? -Infinity; if (r === q || r.run !== q.run || r.at <= had) continue;
        const far = Math.hypot(r.x - q.x, r.z - q.z), [, wait] = REACH.find(([m]) => far < m); if (now - had < wait) continue;
        pick[n++] = r; q.had.set(r.id, now);
      }
      if (!n) continue; const all = new Uint8Array(n * SIZE); for (let i = 0; i < n; i++) all.set(pick[i].bytes, i * SIZE); this.io.send(q.id, all);
    }
  }
  // A tenth of a second of somebody's voice: straight on to everybody who wants to hear it and can. Nothing of it is kept here, nor looked into.
  talk(id, buffer, now) {
    const B = new Uint8Array(buffer).slice(); if (!isSaid(B)) return false; const p = this.find(id), to = B[3] & (p?.voice || 0); if (!to) return true; // turned off a moment ago
    B[1] = id;
    for (const q of this.S.people) {
      const on = q === p || !q.here || q.shut?.includes(id) ? 0 : to & (q.voice || 0); if (!(on & ALL || on & NEAR && this.near(p, q, now))) continue;
      let ears = this.ears.get(q.id); if (!ears) this.ears.set(q.id, ears = new Map());
      if (!(now - ears.get(id) < PAUSE)) { let n = 0; for (const [who, at] of ears) if (now - at < PAUSE) n++; else ears.delete(who); if (n >= VOICES) continue; }
      ears.set(id, now); this.io.send(q.id, B);
    }
    return true;
  }
  // Can they hear each other without a wire? On the hill it goes by metres, also for somebody who has stopped the game there. Whoever is not on it is in the room with the rest.
  near(p, q, now) { const a = this.place(p, now), b = this.place(q, now); return a && b ? a.run === b.run && Math.hypot(a.x - b.x, a.z - b.z) < EARSHOT : !a && !b && !p.on && !q.on; }
  place(p, now) { const r = this.riders.get(p.id); return r && (now - r.at < RIDES || p.on && r.run === (p.on & 255)) ? r : null; }
  // Give up places that nobody came back to. True when the room itself is done with.
  sweep(now) {
    const { S } = this, out = S.people.filter((p) => !p.here && now - p.gone >= AWAY); if (out.length) { S.people = S.people.filter((p) => !out.includes(p)); for (const p of out) this.strike(p.id); this.tell(now); }
    return now - S.made > OLD || (!this.here.length && now - S.idle > SHUT);
  }
  view() { const { S, host } = this; return { t: 'room', code: S.code, host, hill: S.hill, run: { n: S.run.n, hill: S.run.hill }, open: S.open, table: S.table, people: this.show(S.people) }; }
  show(people) { const mark = this.find(this.host)?.print; return people.map(({ id, slot, name, look, gear, ready, on, here, print, voice }) => ({ id, slot, name, look, gear, ready, on, here, voice: voice || 0, odd: !!mark && !!print && !samePrint(mark, print) })); }
  // Something has changed: about whom, and which row of the table.
  tell(now, p = null, row = null) {
    const { news } = this; this.io.save(); if (p) news.who.add(p.id); if (row) news.rows.add(row.id);
    if (this.host !== this.chief) { this.chief = this.host; news.all = true; }
    if (this.S.people.length <= SMALL || now - this.told >= HUSH) this.release(now); else if (!this.waiting) { this.waiting = true; this.io.soon(HUSH); }
  }
  // Say what there is to say.
  release(now) {
    const { S, news } = this; this.waiting = false; this.told = now; this.news = blank(); for (const id of news.who) if (this.find(id)) news.gone.delete(id);
    const s = JSON.stringify(news.all || S.people.length <= SMALL ? this.view() : { t: 'some', host: this.host, gone: [...news.gone], people: this.show(S.people.filter((p) => news.who.has(p.id))), table: S.table.filter((r) => news.rows.has(r.id)) });
    for (const p of this.here) this.io.send(p.id, s);
  }
}
