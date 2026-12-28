// The runs of the day as this browser knows them: the own best, the board, and who rides beside you. It is the only one that talks to worker/boards.js about it, and
// everything it has to say is in state() and result(). No page in here and no game.
//
// Nobody ever waits for the server. The mountain comes from the number of the day, the own best and its ghost from the storage; the board comes along when it comes.
// Without one it all goes the same way, only alone. A run that could not be handed in is owed, and goes out at the next visit.
import { BOARD, PLACES, PACKED, MOST, pack, unpack, letter, cleanRun, boardName, placeIn, canPack, shown } from './standings.js';
import { DAYMS, LATE, GEN, dayOf, startOf, parOf, totalOf } from './days.js';
import { SIZE, cleanName, cleanLook, cleanGear, newKey } from './wire.js';
import { roomsAt, anyName } from './net.js';
import { addDays } from './keep.js';

const FRESH = 60e3;                  // ms that a board is good for
const SLOW = 6e3, SLOWER = 15e3;     // ms to wait for an answer, and for one to a ghost that has to go up first: nobody stands there waiting for that
const HOLD = 10 * 60e3, PAUSE = 30e3; // ms to leave the server alone after it has said that it is too much, and after it only had no time for us: that is over as soon as a new version is up
const WRONG = 5 * 60e3;              // ms that a clock may be out before we go by the server's
const NEVER = [400, 410, 413, 422, 426]; // no use in trying that run again

// Where the board is, or null where this page has none: with the rooms, see roomsAt().
export const boardAt = () => { try { return roomsAt()?.replace(/^ws/, 'http').replace(/room\/$/, 'day/') ?? null; } catch { return null; } }; // outside a page there is no address to go by

const code = (B) => { let s = ''; for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode(...B.subarray(i, i + 8192)); return btoa(s); };
const uncode = (s) => { try { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { return null; } };
const copy = (states) => { const all = new Uint8Array(states.length * SIZE); return states.map((D, i) => { all.set(new Uint8Array(D.buffer, D.byteOffset, SIZE), i * SIZE); return new DataView(all.buffer, i * SIZE, SIZE); }); }; // whoever keeps a ride may write the next one over it
const whole = (x, most = 1e9) => (Number.isInteger(x) && x >= 0 && x <= most ? x : 0);
// A board as it came, with everything in it that could not be taken out; null if it is none.
function tidy(m, n) {
  if (!m || m.n !== n || !Array.isArray(m.rows) || !Array.isArray(m.bins) || m.bins.length !== 64) return null;
  const rows = m.rows.slice(0, PLACES).filter((r) => r && /^[0-9a-f]{16}$/.test(r.id) && r.time > 0).map((r) => ({ id: r.id, rev: whole(r.rev), gen: whole(r.gen), name: cleanName(r.name), look: cleanLook(r.look), gear: cleanGear(r.gear), score: whole(r.score), time: +r.time, total: whole(r.total) }));
  return { n, rev: whole(m.rev), of: Math.max(rows.length, whole(m.of)), bins: m.bins.map((x) => whole(x)), rows };
}

export class Daybook {
  // now, fetch: what tests put in their place. changed: something new is to be seen in state() or result().
  constructor({ store, url = boardAt(), fetch = (...a) => globalThis.fetch(...a), now = Date.now, changed = () => {} }) {
    Object.assign(this, { store, url, fetch, now, changed }); this.off = 0; this.can = canPack(); this.D = addDays(store.get('days', {}), {});
    this.views = new Map(); this.why = new Map(); this.waits = new Map(); this.hands = new Map(); this.tapes = new Map(); // all by day: the board; what came in the way; questions and runs that are on their way; the own best ride
    this.had = null; this.lost = new Set(); this.told = new Set(); this.quiet = new Set(); this.absent = new Map(); this.hold = 0; this.pick = undefined; this.last = null; this.asks = null; this.sure = false;
  }
  get time() { return this.now() + this.off; }
  get n() { return dayOf(this.time); }
  mine(n) { return this.D.days[n] || null; }
  row(n) { const id = this.mine(n)?.id; return (id && this.views.get(n)?.rows.find((r) => r.id === id)) || null; }

  // ---- What the game calls ----------------------------------------------------------------------------------------------------------------
  // On the title. Whoever has not ridden today asks for nothing: a first visit is no business of the server's.
  async peek() { this.read(); const { n } = this; await this.calm(async () => { await Promise.all([this.before(n), this.owe(n), this.mine(n) && this.look(n)]); await this.owe(n); }); }
  // On the briefing: everything there is to know. It is done after six seconds at the latest, whatever may still come in later.
  async open() {
    this.read(); let bell; const late = new Promise((go) => { bell = setTimeout(go, SLOW); });
    await Promise.race([late, this.calm(async () => {
      let { n } = this; await this.tape(n); this.changed(); await Promise.all([this.before(n), this.owe(n), this.look(n)]);
      if (this.n !== n) { n = this.n; await this.tape(n); await this.look(n); } // our clock was wrong, and now we know
      await this.owe(n); await Promise.all([this.bring(), this.views.get(n)?.rows.length === 0 && this.look(n - 1)]);
    })]); clearTimeout(bell);
  }
  // What yesterday is still owed, in the half hour that it takes anything. Whether that is a name can only be told from its board.
  async before(n) { if (this.mine(n - 1)?.id && this.D.name !== null && this.time < startOf(n) + LATE) await this.look(n - 1); await this.owe(n - 1); }
  see() { if (this.D.seen !== this.n) this.keep({ seen: this.n }); }
  // Somebody is down. n: the day on which they left the gate. What this returns is for the board that comes up now; packing, storing and handing in go on behind it.
  // A run too long for the board is none of the day's: as the best of it, it would keep every later one that has fewer points off the board.
  finish({ n, score, time, look, gear, states }) {
    this.read(); score = Math.round(score); time = Math.round(time * 100) / 100; const total = totalOf(score, time, n), old = this.mine(n), was = old ? old.total : 0, long = time > MOST, fresh = !long && (!old || total > was); this.last = { n, score, time, total, was, fresh, ...(long && { long }) }; this.asks = null;
    if (fresh) { this.keep({ days: { [n]: { score, time, total } } }); this.why.delete(n); this.tapes.set(n, states?.length > 1 ? { n, total, look, gear, states: copy(states) } : null); }
    this.calm(async () => { await new Promise((go) => setTimeout(go, 0)); if (fresh) await this.save(n); await this.owe(n, true); this.question(n); if (this.why.get(n) !== 'down' || !this.views.has(n)) { await this.look(n); this.question(n); } await this.bring(); });
    return { total, was, fresh };
  }
  // The answer to `ask`. '': they would rather have none.
  sign(name) {
    name = cleanName(name); const good = boardName(name); if (name && !good) { this.asks = { text: this.lend(), refused: true }; return this.changed(); }
    this.asks = null; this.told.clear(); this.keep({ name: good }); this.calm(() => this.owe(this.last?.n ?? this.n, true)); this.changed();
  }
  // Whoever is on the board without ever having said what to call them is asked, once a day. The run counts whether they answer or not. That they have been asked is written down
  // in result(), once it is in front of them: the board may answer when they are long on their way down again.
  question(n) { if (this.D.name === null && this.D.asked !== n && !this.asks && this.last?.n === n && this.row(n) && !this.quiet.has(n)) { this.asks = { text: this.lend(), refused: false, first: true }; this.changed(); } }
  rename() { if (this.quiet.has(this.last?.n)) return; this.asks = { text: this.D.name || this.lend(), refused: false }; this.changed(); }
  // Who comes along: one on the board, 'me', null for nobody, or undefined for whoever it would be anyway.
  choose(who) { this.pick = who; this.changed(); this.calm(() => this.bring()); }

  // ---- What there is to see ---------------------------------------------------------------------------------------------------------------
  state() { return this.day(this.n); }
  // For the board at the bottom, and only for that.
  result() {
    const { last, asks } = this; if (!last) return this.state(); const { n, ...run } = last, day = this.day(n), rows = this.views.get(n)?.rows || [], i = rows.indexOf(this.row(n)), { mine, board } = day, job = this.due(n, true), on = this.hands.has(n) || (!this.why.has(n) && ((!!job && !job.name) || (this.waits.has(n) && !!mine && !mine.place)));
    if (on) { board.state = 'wait'; if (mine) mine.place = null; } // it is on its way: where that puts them they will know in a moment
    else if (!board.why && mine?.place) board.why = this.quiet.has(n) ? 'hushed' : job && !asks ? 'name' : ''; // the run is there, but not under the name it should have
    if (asks?.first && !on) { asks.first = false; this.keep({ asked: n }); }
    const near = (k) => (on || !rows[k] ? null : this.line(n, rows[k], k));
    return { ...day, run: { ...run, percent: Math.round((parOf(n) / run.time - 1) * 100) }, above: i >= 0 ? near(i - 1) : mine?.place > PLACES ? near(rows.length - 1) : null, below: i >= 0 ? near(i + 1) : null, ask: on || !asks ? null : asks.text, refused: !!asks?.refused, turned: n !== this.n, owed: !!job && !job.name };
  }
  line(n, r, i) { return { id: r.id, place: i + 1, name: r.name, total: r.total, time: r.time, you: r.id === this.mine(n)?.id }; }
  day(n) {
    const e = this.mine(n), view = this.views.get(n), best = this.views.get(n - 1)?.rows[0], w = this.want(n);
    return {
      n, seen: this.D.seen === n, mine: e && { score: e.score, time: e.time, total: e.total, place: this.place(n) }, board: this.board(n),
      beside: !w ? null : w === 'me' ? { id: 'me' } : { id: w.id, place: view.rows.indexOf(w) + 1, name: w.name, total: w.total }, yesterday: best ? { n: n - 1, name: best.name, total: best.total } : null,
    };
  }
  // Only what the server has said. Whoever is not among the hundred is told about where they are.
  place(n) { const e = this.mine(n), view = this.views.get(n), r = this.row(n); if (r) return view.rows.indexOf(r) + 1; return e?.id && view?.rows.length === PLACES && e.sent <= view.rows[PLACES - 1].total ? placeIn(view, e.id, e.sent) : null; }
  board(n) {
    if (!this.url) return { state: 'off', why: 'none', of: 0, rows: [] }; const view = this.views.get(n), why = this.why.get(n) || (this.can ? '' : 'browser');
    if (!view) return { state: this.waits.has(n) || this.hands.has(n) || !this.why.has(n) ? 'wait' : 'off', why, of: 0, rows: [] };
    // Ten of them: the first ten, or for somebody further down the first four and the six around them.
    const { rows } = view, i = rows.indexOf(this.row(n)), all = rows.map((_, k) => k), some = i < 10 ? all.slice(0, 10) : [...all.slice(0, 4), ...all.slice(Math.min(i - 3, rows.length - 6)).slice(0, 6)];
    return { state: 'ok', why, of: view.of, rows: some.map((k) => this.line(n, rows[k], k)) };
  }

  // ---- Who rides beside you ---------------------------------------------------------------------------------------------------------------
  // A row, 'me' or null. The rule: the one just above. Whoever leads, or is not on the board, rides against themselves; and on the first run of a day it is somebody
  // who was about as fast as the mountain is meant to be ridden: the last on the board is behind you at once, and the best out of sight in ten seconds.
  want(n = this.n) {
    const { pick } = this, me = this.tapes.get(n) ? 'me' : null, own = this.row(n), all = this.views.get(n)?.rows || [], rows = this.can ? all.filter((r) => shown(r) && r !== own && !this.lost.has(r.id + r.rev)) : [];
    if (pick === null) return null; if (me && (pick === 'me' || (pick && pick === own?.id))) return me;
    const at = all.indexOf(own), above = (r) => at < 0 || all.indexOf(r) < at, chosen = pick && rows.find((r) => r.id === pick && above(r)); if (chosen) return chosen; // once they have been passed it goes by the rule again
    if (at >= 0) return rows.filter(above).at(-1) || me; if (this.mine(n) && me) return me;
    const par = parOf(n); return rows.reduce((a, r) => (!a || Math.abs(r.time - par) < Math.abs(a.time - par) ? r : a), null);
  }
  // Right now: whoever is meant to come along if they are here already, else the last one we had today.
  ghost() {
    const { n, had } = this, w = this.want(n), t = this.tapes.get(n), me = () => (t ? { id: 'me', name: '', look: t.look, gear: t.gear, me: true, states: t.states } : null);
    return !w ? null : w === 'me' ? me() : had?.n === n ? had.ghost : me();
  }
  // Fetches them, as soon as it is clear who it is: at 'Again' there is no time for it.
  async bring() {
    let again = true;
    for (let i = 0; i < 3; i++) {
      const { n } = this, w = this.want(n); if (!w || w === 'me' || this.fetching === w.id + w.rev || (this.had?.n === n && this.had.id === w.id && this.had.rev === w.rev)) break;
      this.fetching = w.id + w.rev; const a = await this.ask(`${n}/${w.id}/${w.rev}`, {}, SLOWER, true), states = a?.status === 200 ? await unpack(a.data) : null; this.fetching = ''; if (!a && again) { again = false; continue; } if (!a || (a.status !== 200 && a.status !== 404)) break;
      if (states) this.had = { n, id: w.id, rev: w.rev, ghost: { id: w.id, name: w.name, look: w.look, gear: w.gear, me: false, states } }; else this.lost.add(w.id + w.rev); // gone meanwhile: then the next one
      this.changed();
    }
  }

  // ---- What is remembered -----------------------------------------------------------------------------------------------------------------
  // sure: the server has told us what day it is. Before that nothing is thrown away because of it: it may be our clock that is wrong.
  read() { this.D = addDays(this.D, this.store.get('days', {})); } // another tab may have ridden as well
  keep(news) { const { n } = this; this.read(); this.D = addDays(this.D, news); if (this.sure) for (const k in this.D.days) if (Math.abs(k - n) > 2) delete this.D.days[k]; this.store.set('days', this.D); }
  // The own best ride of a day, out of the storage if need be.
  async tape(n) {
    const t = this.tapes.get(n), best = this.mine(n)?.total; if (best === undefined || t?.total >= best || !this.can) return t || null; const s = this.store.get('day-tape', null);
    if (!s || s.n !== n || s.gen !== GEN || s.total !== best || typeof s.B !== 'string') return t || null; const B = uncode(s.B), states = B && await unpack(B); if (!states) return t || null;
    if (!(this.tapes.get(n)?.total >= best)) this.tapes.set(n, { n, total: best, look: cleanLook(s.look), gear: cleanGear(s.gear), states, B }); return this.tapes.get(n);
  }
  async save(n) {
    const t = this.tapes.get(n); if (!t || t.B || !this.can) return; t.B = await pack(t.states); const s = this.store.get('day-tape', null);
    if (!(s?.n > n && s.n <= this.n) && !(s?.n === n && s.gen === GEN && s.total >= t.total)) this.store.set('day-tape', { n, gen: GEN, total: t.total, look: t.look, gear: t.gear, B: code(t.B) });
  }

  // ---- The line to the server -------------------------------------------------------------------------------------------------------------
  // Whatever goes wrong in here, nobody's ride does. done: when all of it is through, which only the tests want to know.
  calm(f) { const { done } = this, p = (async () => { try { await f(); } catch (e) { console.warn('The board of the day:', e); } this.changed(); })(); this.done = p.then(() => done); return p; }
  // null when nothing came, or not in time.
  async ask(path, o, ms, bytes) {
    const stop = new AbortController(); let bell; const late = new Promise((go) => { bell = setTimeout(() => { stop.abort(); go(null); }, ms); });
    const come = async () => { const r = await this.fetch(this.url + path, { ...o, signal: stop.signal }), { status } = r; if (bytes) return { status, data: status === 200 ? new Uint8Array(await r.arrayBuffer()) : null }; const text = await r.text(); let data = null; try { data = JSON.parse(text); } catch { /* an error page */ } return { status, data, date: Date.parse(r.headers.get('date')), new: /no-store/.test(r.headers.get('cache-control')) }; };
    let a = null; try { a = await Promise.race([come(), late]); } catch { /* no line */ } clearTimeout(bell); if (a && !bytes) this.tune(a); return a;
  }
  // What time it is there. A clock that is a little out is left alone, unless it says another day; but an answer that somebody has kept for a minute must not turn the day back.
  tune({ date, data, new: now }) {
    const ours = this.now(), d = date - ours, today = data?.today;
    if (!Number.isNaN(d)) this.sure = true; if (Math.abs(d) > WRONG) this.off = d; else if (now && !Number.isNaN(d)) this.off = dayOf(ours) === dayOf(ours + d) ? 0 : d; else if (Math.abs(this.off) > WRONG && !Number.isNaN(d)) this.off = 0;
    if (Number.isNaN(d) && Number.isInteger(today) && Math.abs(today - 2e4) < 2e4 && today !== this.n) this.off += (today - this.n) * DAYMS;
  }
  // The board of a day, unless the one we have is new enough. Asked once for however many want it.
  look(n) {
    if (!this.url || n > this.n) return; const view = this.views.get(n); if (view && this.now() - view.at < FRESH && this.now() >= view.at) return; if (this.waits.has(n)) return this.waits.get(n);
    const p = (async () => {
      let a = await this.ask(n, {}, SLOW); if (this.take(n, a) && this.missed(n)) { a = await this.ask(n, { cache: 'reload' }, SLOW); if (this.take(n, a) && this.missed(n)) this.absent.set(n, this.mine(n).sent); }
      if (!this.views.has(n)) this.why.set(n, a?.data?.v > BOARD ? 'old' : 'down'); else if (this.why.get(n) === 'down' && !this.due(n)) this.why.delete(n);
    })().finally(() => { this.waits.delete(n); this.changed(); });
    this.waits.set(n, p); this.changed(); return p;
  }
  // Of two boards the one with the higher number: what the browser has kept for a minute may be older than what came back when we handed in.
  take(n, a) { const m = a?.status === 200 && a.data?.v === BOARD ? tidy(a.data, n) : null, had = this.views.get(n); if (!m) return false; if (!had || m.rev >= had.rev) this.views.set(n, Object.assign(m, { at: this.now() })); else had.at = this.now(); for (const k of this.views.keys()) if (k < this.n - 3) this.views.delete(k); return true; }
  // We are on the board and not on this one: then it is from before. Unless the server itself has left us out, as it does with the thirteenth of one address.
  missed(n) { const e = this.mine(n), { rows } = this.views.get(n); return !!e?.id && !this.row(n) && this.absent.get(n) !== e.sent && (rows.length < PLACES || e.sent > rows[PLACES - 1].total); }

  // What the server should hear about that day: a run it does not know, or the name for one it does. now: whatever the time is, somebody has just come down.
  due(n, now = false) {
    const e = this.mine(n), { D } = this; if (!e || !this.url || !this.can || n > this.n || (!now && (this.time >= startOf(n + 1) + LATE || this.now() < this.hold))) return null;
    if (e.total > e.sent && cleanRun({ v: BOARD, gen: GEN, key: '0'.repeat(32), ...e }, n)) return { run: e, name: false };
    const r = this.row(n); return r && D.name !== null && D.name !== r.name && !this.told.has(n) ? { run: r, name: true } : null;
  }
  owe(n, now = false) {
    if (this.hands.has(n)) return this.hands.get(n).then(() => this.owe(n, now)); if (!this.due(n, now)) return;
    const p = (async () => { let bare = true; for (let i = 0, job; i < 5 && (job = this.due(n, now)); i++) { const how = await this.hand(n, job, bare); if (how === 'send') bare = false; else if (!how) break; } })().finally(() => { this.hands.delete(n); this.changed(); });
    this.hands.set(n, p); this.changed(); return p;
  }
  // One run, or one name. bare: a run that is certainly not among the hundred goes without its ghost. True: go on; false: leave it for now; 'send': it wants the ghost after all.
  async hand(n, { run, name }, bare) {
    if (!this.D.key) this.keep({ key: newKey() }); const { key, name: called } = this.D, e = this.mine(n), view = this.views.get(n), out = name || (bare && view?.rows.length === PLACES && run.total <= view.rows[PLACES - 1].total && this.now() - view.at < FRESH), t = out ? null : await this.tape(n);
    if (t && !t.B) await this.save(n); const B = t?.total === run.total && t.B?.length <= PACKED ? t.B : null, sent = (more) => this.keep({ days: { [n]: { ...run, ...more } } });
    const a = await this.ask(n, { method: 'POST', body: letter({ v: BOARD, gen: GEN, key, name: called || '', look: t?.look ?? run.look ?? 0, gear: t?.gear ?? run.gear ?? 'board', score: run.score, time: run.time, was: e.id ? e.sent : null }, B) }, SLOWER), why = a?.data?.why;
    if (a?.status === 200 && /^[0-9a-f]{16}$/.test(a.data?.id)) {
      sent({ id: a.data.id, sent: run.total }); this.take(n, { status: 200, data: a.data.board }); this.why.delete(n); this.told.add(n); if (!this.row(n)) this.absent.set(n, run.total);
      if (a.data.quiet === true) { this.quiet.add(n); if (this.last?.n === n) this.asks = null; } // the owner has taken the name off, and no other one goes up that day: so there is nothing to ask
      else if (called && !a.data.name && this.D.name === called) this.asks = { text: this.lend(), refused: true };
      return true;
    }
    if (a?.status === 429 || a?.status === 503) this.hold = this.now() + (a.status === 429 || why === 'full' ? HOLD : PAUSE);
    if (name) { if (NEVER.includes(a?.status) || a?.status === 409) this.told.add(n); return false; } // it is owed until somebody has said something to it
    if (a?.status === 409 && out) return 'send';
    // 409 all the same: the ghost is gone, out of a storage that was full. Then this run stays here.
    if (NEVER.includes(a?.status) || a?.status === 409) { sent({ sent: run.total }); this.why.set(n, { 410: 'over', 426: 'old' }[a.status] || ''); return a.status !== 426 && a.status !== 410; }
    this.why.set(n, why === 'full' ? 'full' : why === 'day' && n < this.n ? 'over' : 'down'); return false;
  }
  // Something to be called: what they are called in a room, or a name made up for them.
  lend() { return boardName(this.store.get('name', '')) || anyName(); }
}
