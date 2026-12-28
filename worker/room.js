// One room: a Durable Object that holds the sockets of everybody in it. Everything it decides is in room-logic.js and limits.js; here are only
// the sockets, the storage and the alarm. The sockets hibernate: between two messages the object may sleep, and nobody pays for that, so
// nothing in here waits but for news in a big room, a fifth of a second (`soon`), and for ink, six seconds (`keep`). Pings are answered without waking it.
import { DurableObject } from 'cloudflare:workers';
import { Party, newRoom, SHUT } from './room-logic.js';
import { Bucket, DEAF, REFILL, SLICE, ink } from './limits.js';
import { CLOSED, LONGEST, MOST } from '../js/wire.js';

const LOOK = 60e3;     // ms between two looks round: is anybody still there?
const DEAD = 75e3;     // ms without a ping, which browsers send every 10 s, and once a minute for a page that nobody looks at, after which a socket is dead whatever it says
const HELLO = 10e3;    // ms to say who you are
const NOTED = 250;     // ms between two notes of where a rider is. They are kept with the line and cost nothing
const ASLEEP = 25e3;   // ms without a ping after which nobody's ride and nobody's voice goes there any more. A phone that has stopped reads nothing, and all that would pile up in here

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.buckets = new Map(); this.count = 0; this.wrote = 0; this.party = null;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { const S = await ctx.storage.get('room'); if (S) this.wake(S); });
  }
  // Back from sleep, or from a new version of the server: whoever has a socket is here, and nobody else.
  wake(S) {
    this.socks = new Map(); const known = new Set(S.people.map((p) => p.id));
    for (const ws of this.ctx.getWebSockets()) { const id = ws.deserializeAttachment()?.id; if (id && known.has(id)) this.socks.set(id, ws); else if (id) this.shut(ws, 1012); } // came in after the last thing that was written: they dial again
    for (const p of S.people) if (p.here && !this.socks.has(p.id)) { p.here = false; p.gone = S.idle = Date.now(); p.on = p.voice = 0; p.ready = false; this.dirty = true; } // if nobody is left, the room is empty from now on, and not since it was made
    this.party = new Party(S, {
      send: (id, what) => { const ws = this.socks.get(id); try { if (ws && (typeof what === 'string' || !(Date.now() - this.pinged(ws) > ASLEEP))) ws.send(what); } catch { /* on its way out: webSocketClose will say so */ } },
      close: (id, code) => { const ws = this.socks.get(id); this.socks.delete(id); if (ws) this.shut(ws, code); },
      save: () => { this.dirty = true; },
      soon: (ms) => { const { party } = this; setTimeout(() => { if (this.party === party && party.waiting) party.release(Date.now()); }, ms); },
    });
    for (const [id, ws] of this.socks) { const { last } = ws.deserializeAttachment(); if (last) this.party.recall(id, last); }
  }
  // When the last ping came, or NaN if none has come yet.
  pinged(ws) { return +(this.ctx.getWebSocketAutoResponseTimestamp(ws) ?? NaN); }
  shut(ws, code) { ws.serializeAttachment({ id: 0, done: true }); this.buckets.delete(ws); try { ws.close(code, ''); } catch { /* gone already */ } }
  // Closing does not end a line whose other end never answers: what is sent there still comes in, and is paid for. Only the end of the whole object does that. It costs everybody
  // else in the room the line as well, and a second later they are back in their places. Nothing comes in while the last things are written down.
  cut() { return this.ctx.blockConcurrencyWhile(async () => { if (this.dirty && this.party) await this.put(); await this.report(); this.ctx.abort('a line that does not hang up'); }); }
  // Whoever makes a room write without end finds it dry, and so do fifty who come at once: then what has changed waits until there is ink again, and the room does not
  // go to sleep over it, or it would have forgotten. `now` at the look round, which always writes.
  async keep(now = 0) {
    if (!this.dirty || !this.party) return; if (ink(this.party.S, Date.now()) || now) { this.dirty = false; await this.put(); return; }
    this.dry ||= setTimeout(() => { this.dry = 0; this.ctx.waitUntil(this.keep()); }, REFILL);
  }
  put() { this.wrote++; return this.ctx.storage.put('room', this.party.S); }
  look(at) { this.wrote++; return this.ctx.storage.setAlarm(at); }

  // From index.js, which has looked at who is asking. x-new: open this room; 409 if there is one of that name.
  async fetch(request) {
    const code = new URL(request.url).pathname.slice(-4), open = request.headers.get('x-new');
    if (open && this.party) return new Response(null, { status: 409 });
    if (open) { this.wake(newRoom(code, Date.now())); await this.put(); }
    if (!this.party) return new Response(null, { status: 404 });
    if (this.ctx.getWebSockets().filter((ws) => !ws.deserializeAttachment()?.done).length > 2 * MOST + 16) return new Response(null, { status: 429 }); // twice: everybody's line may break at once, and the old ones take a while to die
    const { 0: theirs, 1: ours } = new WebSocketPair(); this.ctx.acceptWebSocket(ours); ours.serializeAttachment({ id: 0, at: Date.now() });
    const due = await this.ctx.storage.getAlarm(); if (!due || due > Date.now() + LOOK) await this.look(Date.now() + LOOK); // put off at every knock, it would never come where somebody knocks every minute
    return new Response(null, { status: 101, webSocket: theirs });
  }

  async webSocketMessage(ws, data) {
    const now = Date.now(); let b = this.buckets.get(ws); if (!b) this.buckets.set(ws, b = new Bucket(now));
    if (++this.count >= SLICE) this.ctx.waitUntil(this.report());
    const who = ws.deserializeAttachment(); if (!who || who.done || !this.party) return ++b.after === DEAF ? this.cut() : undefined;
    if (!b.take(now)) { if (b.out) this.drop(ws, who, CLOSED.fast, now); if (b.out || typeof data !== 'string') return this.keep(); } // words come through, up to so many a minute: one of them may be a result
    let ok = false;
    if (typeof data !== 'string') {
      const talk = new Uint8Array(data)[0] === 2; ok = !!who.id && (talk ? this.party.talk(who.id, data, now) : this.party.state(who.id, data, now));
      if (ok && !talk && !(now - who.at < NOTED)) ws.serializeAttachment({ id: who.id, at: now, last: this.party.last(who.id) });
    }
    else if (data.length <= LONGEST) {
      let m = null; try { m = JSON.parse(data); } catch { /* rubbish */ }
      if (who.id) ok = this.party.text(who.id, m, now);
      else { // not in yet, so this has to be the hello
        const p = this.party.join(m, now, crypto.randomUUID()); if (typeof p === 'number') return this.shut(ws, p);
        this.socks.set(p.id, ws); ws.serializeAttachment({ id: p.id }); this.party.greet(p, now); return this.keep();
      }
    }
    if (!ok) { b.bad(); if (b.out) this.drop(ws, who, CLOSED.bad, now); }
    if (this.dirty) return this.keep(); // riding never gets here: nothing is written while people ride
  }
  drop(ws, who, code, now) { if (who.id && this.socks.get(who.id) === ws) { this.socks.delete(who.id); this.party.lost(who.id, now); } this.shut(ws, code); }
  async webSocketClose(ws) { const who = ws.deserializeAttachment(); if (who?.id && this.party && this.socks.get(who.id) === ws) { this.socks.delete(who.id); this.party.lost(who.id, Date.now()); } this.buckets.delete(ws); return this.keep(); }
  webSocketError(ws) { return this.webSocketClose(ws); }

  async report() {
    const n = this.count, rows = this.wrote; this.count = this.wrote = 0; if (!n && !rows) return;
    if (!await this.env.DAY.get(this.env.DAY.idFromName('day')).spend(n, rows)) await this.over(CLOSED.day);
  }
  // Once a minute while somebody is in: let go of sockets that have died without a word, and of the room itself when it is done with.
  async alarm() {
    if (!this.party) return; const now = Date.now();
    for (const ws of this.ctx.getWebSockets()) {
      const who = ws.deserializeAttachment();
      if (who?.done) continue; if (!who?.id) { if (now - (who?.at || 0) > HELLO) this.shut(ws, CLOSED.bad); } else if (now - this.pinged(ws) > DEAD) this.drop(ws, who, 1001, now);
    }
    await this.report(); if (!this.party) return;
    if (this.party.sweep(now)) return this.over(CLOSED.over);
    await this.keep(now); await this.look(this.party.host ? now + LOOK : this.party.S.idle + SHUT + 1000);
  }
  async over(code) {
    for (const ws of this.ctx.getWebSockets()) this.shut(ws, code);
    this.party = null; this.dirty = false; await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll();
  }
}
