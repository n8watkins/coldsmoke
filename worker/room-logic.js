// What happens in a room, as plain logic: no sockets, no clock and no storage of its own, so tests/net.test.mjs can play a whole evening in a
// blink. room.js puts it on the network. A room only knows who is in, where they are going to ride and how each run went, and passes on what
// the riders say about themselves. It does not know the mountain and cannot tell whether a score was earned.
//
//   S      all there is to know, plain data that room.js keeps:
//          { code, next, people, hill, run, table }
//          people   { id, key, slot, name, look, gear, ready, on, here, gone, print }   on: the run they are riding, or 0; gone: since when they are away
//          hill     { n, level, seed, light }   where to: n goes up with every change
//          run      { n, hill, at }             the last run that was started, on which hill, and when. table: how it went for those who are down
//   io     send(id, string or bytes), close(id, code), save()
//
// From a browser: hello, me, ready, hill, print, go, on, down, off, bye, and riders' states as bytes. To it: `in` once, then `room` with everything
// whenever something changes, `go` when a run starts, and the others' states.
import { WIRE, MOST, read, slate, N, cleanName, cleanKey, cleanLook, cleanGear, cleanHill, cleanResult, cleanPrint, samePrint, CLOSED } from '../js/wire.js';

export const AWAY = 10 * 60e3;       // ms somebody who is gone can come back to their place: a phone in a pocket, a closed lid
export const HOLD = 60e3;            // ms for which nobody else gets that place, however full it is: a lift, a tunnel
export const COUNT = 3400;           // ms from "Go" to the start: three, two, one
export const SHUT = 10 * 60e3;       // ms until an empty room is given up
export const OLD = 4 * 3600e3;       // ms that a room lasts at the most
const TEXTS = 240;                   // of these a minute, from one person: no finger drums on a button faster than that for so long. States are counted in limits.js

export const newRoom = (code, now) => ({ code, made: now, idle: now, next: 1, people: [], hill: null, run: { n: 0, hill: 0, at: now - COUNT }, table: [] });

export class Party {
  constructor(S, io) { this.S = S; this.io = io; this.V = new Float64Array(N); this.D = slate(); this.bytes = new Uint8Array(this.D.buffer); this.said = new Map(); }
  get here() { return this.S.people.filter((p) => p.here); }
  // Whoever has been here longest picks the level and says go. When they are away the next one does, and gives it back when they return.
  get host() { return this.here[0]?.id || 0; }
  find(id) { return this.S.people.find((p) => p.id === id); }

  // Somebody wants in. Gives them their place, or says why not (a number from CLOSED). Once room.js knows which line is theirs: greet.
  join(m, now, key) {
    const { S } = this; if (!m || m.t !== 'hello') return CLOSED.bad;
    if (m.v !== WIRE) return CLOSED.old;
    let p = typeof m.key === 'string' && m.key ? S.people.find((q) => q.key === m.key) : null;
    if (p?.here) this.io.close(p.id, CLOSED.taken); // the line they had is dead, or the page is open twice
    if (!p) {
      if (S.people.length >= MOST) { // a place that has been empty for a while goes to whoever comes, the one that has been empty longest first
        const gone = S.people.filter((q) => !q.here && now - q.gone >= HOLD).sort((a, b) => a.gone - b.gone)[0]; if (!gone) return CLOSED.full;
        S.people.splice(S.people.indexOf(gone), 1);
      }
      p = { id: S.next, key: cleanKey(m.key) || key, slot: [0, 1, 2, 3].find((i) => !S.people.some((q) => q.slot === i)), on: 0, print: null }; S.next = S.next % 250 + 1; S.people.push(p);
    }
    Object.assign(p, { name: cleanName(m.name) || 'Rider', look: cleanLook(m.look), gear: cleanGear(m.gear), ready: false, here: true, gone: 0 });
    S.hill ||= { n: 1, ...(cleanHill(m.hill) || { level: 'first-tracks', seed: 1, light: 'bluebird' }) };
    return p;
  }
  greet(p) { this.io.send(p.id, JSON.stringify({ t: 'in', id: p.id, key: p.key, code: this.S.code })); this.tell(); }
  // The line to somebody is gone. They keep their place for a while.
  lost(id, now) { const p = this.find(id); if (!p || !p.here) return; p.here = false; p.gone = now; p.ready = false; p.on = 0; this.said.delete(id); if (!this.here.length) this.S.idle = now; this.tell(); }
  leave(id, now) { const { S } = this, i = S.people.findIndex((p) => p.id === id); if (i < 0) return; S.people.splice(i, 1); this.said.delete(id); if (!this.here.length) S.idle = now; this.tell(); }

  // A short text from somebody who is in. False if it makes no sense: room.js keeps count of that.
  text(id, m, now) {
    const { S } = this, p = this.find(id); if (!p || !m || typeof m !== 'object') return false;
    const host = id === this.host, count = this.said.get(id) || { from: now, n: 0 }; if (now - count.from > 60e3) { count.from = now; count.n = 0; } this.said.set(id, count); if (++count.n > TEXTS) return false;
    switch (m.t) {
      case 'me': p.name = cleanName(m.name) || p.name; p.look = cleanLook(m.look); p.gear = cleanGear(m.gear); break;
      case 'ready': p.ready = !!m.on; break;
      case 'hill': { const h = cleanHill(m); if (!h) return false; if (!host) return true; // they were not the host any more when this got here
        S.hill = { n: S.hill.n + 1, ...h }; for (const q of S.people) { q.ready = false; q.print = null; } break; }
      case 'print': { const f = cleanPrint(m.p); if (!f) return false; if (m.n !== S.hill.n) return true; p.print = f; break; }
      case 'go': if (!host || S.run.hill === S.hill.n && now - S.run.at < COUNT) return true; // the other half of a double click would be a run that nobody is on
        S.run = { n: S.run.n + 1, hill: S.hill.n, at: now }; S.table = []; for (const q of S.people) q.ready = false;
        for (const q of this.here) this.io.send(q.id, JSON.stringify({ t: 'go', n: S.run.n, in: COUNT })); break;
      case 'on': if (m.n !== S.run.n) return true; p.on = S.run.n; p.ready = false; break;
      case 'off': p.on = 0; break;
      case 'down': { const r = cleanResult(m); if (!r) return false; if (m.n !== S.run.n || !p.on) { p.on = 0; break; } p.on = 0; // from a run that is over: nobody asks any more
        const was = S.table.find((q) => q.id === id), row = { id, slot: p.slot, name: p.name, ...r }; if (!was) S.table.push(row); else if (r.score > was.score) Object.assign(was, row); break; }
      case 'bye': this.leave(id, now); this.io.close(id, 1000); return true;
      default: return false;
    }
    this.tell(); return true;
  }
  // How somebody rides, to all the others. Read once before it goes on, so that no browser ever gets rubbish from here.
  state(id, buffer) {
    if (buffer.byteLength !== this.bytes.length) return false;
    this.bytes.set(new Uint8Array(buffer)); if (!read(this.D, this.V)) return false;
    this.bytes[1] = id; for (const p of this.S.people) if (p.here && p.id !== id) this.io.send(p.id, this.bytes); return true;
  }
  // Give up places that nobody came back to. True when the room itself is done with.
  sweep(now) {
    const { S } = this, n = S.people.length; S.people = S.people.filter((p) => p.here || now - p.gone < AWAY); if (S.people.length !== n) this.tell();
    return now - S.made > OLD || (!this.here.length && now - S.idle > SHUT);
  }
  view() {
    const { S, host } = this, mark = this.find(host)?.print;
    return { t: 'room', code: S.code, host, hill: S.hill, run: { n: S.run.n, hill: S.run.hill }, table: S.table,
      people: S.people.map(({ id, slot, name, look, gear, ready, on, here, print }) => ({ id, slot, name, look, gear, ready, on, here, odd: !!mark && !!print && !samePrint(mark, print) })) };
  }
  tell() { const s = JSON.stringify(this.view()); for (const p of this.here) this.io.send(p.id, s); this.io.save(); }
}
