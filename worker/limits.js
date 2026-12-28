// What keeps the rooms cheap, whatever anybody sends. Every message costs something before it is looked at, so they are counted first.
//
// The bill: Cloudflare counts 20 messages that come in to a room as one request, and the time that a room is awake. A room sleeps between
// messages and is not paid for then (no timers, sockets that hibernate). One person riding sends 10 states a second, so four people who ride
// for an hour without a break send 144,000 messages, which are 7,200 requests. See ARCHITECTURE.md for the rest of the sum.
export const DAY = 1_000_000;       // messages that all rooms together take in a day: 50,000 requests, seven hours of four people riding all the time, or 33 minutes of fifty. MESSAGES in wrangler.jsonc sets another number
export const SLICE = 4000;          // messages after which a room reports how many it has had, and asks whether it may go on
export const ROOMS = 400;           // new rooms in a day
export const OPENS = 8, TRIES = 512; // new rooms, and tries to get into one, for one address in WINDOW: a whole school class may sit behind one address, and every line that is lost is one more try for each of them
export const WINDOW = 10 * 60e3;
// The free plan also has an end to what is written: 100,000 rows a day for everything the owner has there, and then nothing of the kind starts any more until
// midnight. So all rooms together stop short of that, and one room cannot write without end either.
export const WRITES = 60_000;       // rows that all rooms together write in a day
const INK = 60; export const REFILL = 6e3; // rows that one room may write at once, and ms until it has one more. Four people who start one run after the other need nine a minute
export const ink = (S, now) => { const k = S.ink ||= { left: INK, at: now }, more = Math.floor(Math.max(0, now - k.at) / REFILL); k.left = Math.min(INK, k.left + more); k.at = k.left === INK ? now : k.at + more * REFILL; if (k.left < 1) return false; k.left--; return true; };

// One person's messages: 60 at once, then 30 a second. The game sends 10, and 10 more of somebody who talks. Whoever keeps on sending more is shown out, but not
// for a line that stood still, in a lift or a tunnel: then everything that was sent meanwhile comes in at once. A browser takes up to 17 seconds to give such a
// line up, and as much is forgiven, of somebody who rides and talks.
const BURST = 60, RATE = 30, STRIKES = 300;
export const DEAF = 1000; // messages after somebody has been told to go. Some are still on their way then, but nobody has that many on the way
export class Bucket {
  constructor(now) { this.left = BURST; this.at = now; this.strikes = 0; this.after = 0; }
  take(now) { this.left = Math.min(BURST, this.left + Math.max(0, now - this.at) / 1000 * RATE); this.at = now; if (this.left >= 1) { this.left--; this.strikes = Math.max(0, this.strikes - 0.05); return true; } this.strikes++; return false; }
  // Something that makes no sense, twelve times, and they are out as well.
  bad() { this.strikes += STRIKES / 12; }
  get out() { return this.strikes >= STRIKES; }
}

// The day's account of all rooms. D: { day, messages, rooms, writes, salt, who }, which day.js keeps: all of it, because its memory is gone after ten
// quiet seconds. who: how often each address has asked, for as long as that counts, and under a number that is made with the salt of the day instead of the address.
const blank = (day) => ({ day, messages: 0, rooms: 0, writes: 0, salt: Math.random().toString(36).slice(2), who: {} });
const mask = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
const CROWD = 3000; // of them at once: then the oldest go
export class Ledger {
  // most: messages a day, if it is not DAY.
  constructor(D, now, most = DAY) { this.D = { ...blank(''), ...D }; this.most = most; this.turn(now); }
  turn(now) { const day = new Date(now).toISOString().slice(0, 10); if (day !== this.D.day) this.D = blank(day); }
  get spent() { return this.D.messages >= this.most || this.D.writes >= WRITES; }
  // May this address open a room, or try to get into one? 'yes', 'day' when there is nothing left for today, 'slow' when it has asked too often.
  ask(what, address, now) {
    this.turn(now); if (this.spent || (what === 'open' && this.D.rooms >= ROOMS)) return 'day';
    const { who, salt } = this.D, key = what[0] + mask(salt + address); let n = 0; for (const k in who) if (now - who[k][0] > WINDOW) delete who[k]; else n++;
    const c = who[key]; if (!c) { if (n >= CROWD) delete who[Object.keys(who)[0]]; who[key] = [now, 1]; } else if (c[1] >= (what === 'open' ? OPENS : TRIES)) return 'slow'; else c[1]++;
    if (what === 'open') this.D.rooms++;
    return 'yes';
  }
  // A room has had that many messages and written that many rows. False: it is to close.
  spend(n, writes, now) { this.turn(now); this.D.messages += n; this.D.writes += writes; return !this.spent; }
}
// Everybody behind one connection is one address. In the newer kind of address one household has as many as it likes, so only its first half counts.
export const addressOf = (ip) => { const s = String(ip || '').slice(0, 64); if (!s.includes(':')) return s; const [a, b] = s.split('::'), head = a.split(':').filter(Boolean), tail = b === undefined ? [] : b.split(':').filter(Boolean); return [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).join(':'); };
// For the board of the day, where whoever has many addresses would have many places. Providers give a home up to 256 of those halves (a /56), so there the first seven of its sixteen bytes count. Not fewer: on a telephone
// network that would already be thousands of people.
export const houseOf = (ip) => { const g = addressOf(ip).split(':'); return g.length < 4 ? g.join(':') : [...g.slice(0, 3), (parseInt(g[3], 16) >> 8).toString(16)].join(':'); };
