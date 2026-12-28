// The board of one day: a Durable Object of its own for each, so that throwing a day away is one call. What it decides is in board-logic.js; here are only the storage, the
// ghosts and the alarm. Looking writes nothing, so a day that nobody has ridden leaves no trace. It never asks day.js and never tells it anything: rooms and board cannot shut each other out.
import { DurableObject } from 'cloudflare:workers';
import { Standings, Asks, newBoard } from './board-logic.js';
import { opened, unpack, doubts } from '../js/standings.js';
import { DAYMS, GEN, startOf } from '../js/days.js';

const KEEP = 2 * DAYMS; // ms that a board stays after its day is over
const no = (status, why) => ({ status, text: JSON.stringify({ why }) });
const digest = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

export class Board extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.asks = new Asks(); ctx.blockConcurrencyWhile(() => this.load()); }
  async load() { const S = await this.ctx.storage.get('board'); this.b = S ? new Standings(S) : null; this.text = ''; }

  // As text, and kept: most of what is ever asked here is to be shown it once more.
  view(n) { return this.text ||= JSON.stringify((this.b || new Standings(newBoard(n))).view()); }
  async ghost(id, rev) { const r = this.b?.mine(id); return r?.rev === rev ? (await this.ctx.storage.get('g' + r.slot))?.B ?? null : null; }

  // Somebody hands in a run. house: whom it came from, B: the letter, see standings.js. The key in it stays in here: what everybody gets to see is a number made of it, another one every day.
  async hand(n, house, B) {
    if (!this.asks.may(house, Date.now())) return no(429, 'slow');
    const o = opened(B, n); if (!o) return no(400, 'run'); const { run } = o;
    if (run.gen !== GEN) return run.gen < GEN ? no(426, 'old') : no(503, 'off'); // from a page newer than us: we are just being replaced
    const board = () => this.b ||= new Standings(newBoard(n)); // nothing is written down before there is somebody on it
    const id = Array.from((await digest(n + run.key)).subarray(0, 8), (x) => x.toString(16).padStart(2, '0')).join(''), h = await digest(board().S.salt + house), crowd = (h[0] << 4) | (h[1] >> 4); // one of 4096 (HOUSES), so it is nobody's address
    let ghost = null; const shut = () => (board().banned(id, crowd) ? no(400, 'run') : board().full ? no(503, 'full') : board().spent(crowd) ? no(429, 'full') : null), wants = () => board().room(id, crowd, run.total);
    // Unpacking is most of the work, so it is only done for whoever gets a place.
    if (!shut() && wants()) { if (!o.ghost) return no(409, 'send'); const states = await unpack(o.ghost); if (!states || doubts(states, run)) return no(422, 'ghost'); ghost = o.ghost; }
    // From here on nothing waits until all of it is on its way to the storage. Others may have come in meanwhile, so everything is asked again.
    const not = shut(); if (not) return not; if (!ghost && wants()) return no(409, 'send');
    const b = board(), { S } = b, a = b.add(id, crowd, run, Date.now()); if (a.news) this.text = '';
    if (a.tally) { const rows = { board: S }; if (a.slot >= 0) rows['g' + a.slot] = { rev: S.rev, B: ghost }; if (!await this.write(rows)) return no(503, 'full'); }
    const quiet = b.quiet(id); // the owner has taken their name off: the page then need not ask for another one
    return { status: 200, text: `{"id":"${id}","place":${b.place(id, run.total)},"name":${JSON.stringify(quiet ? '' : run.name)},${quiet ? '"quiet":true,' : ''}"board":${this.view(n)}}` };
  }
  // All in one go or not at all, and no answer leaves before it is safe. The first time with the end of it all: two days after the day is over.
  async write(rows, gone = []) {
    const { S } = this.b, first = !S.writes; S.writes += Object.keys(rows).length + first + gone.length;
    try { const all = [this.ctx.storage.put(rows)]; if (first) all.push(this.ctx.storage.setAlarm(startOf(S.n + 1) + KEEP)); if (gone.length) all.push(this.ctx.storage.delete(gone)); await Promise.all(all); return true; }
    catch (e) { console.error('board', S.n, String(e)); await this.ctx.blockConcurrencyWhile(() => this.load()); return false; } // the free plan's day is used up, say: then nobody is to see a place that is not written down
  }
  // The owner takes names or runs off. How many there were, or null when it could not be written down.
  async own(n, what, ids, all) { const { n: many, slots } = this.b?.own(what, ids, Date.now(), all) || { n: 0 }; if (!many) return 0; this.text = ''; return await this.write({ board: this.b.S }, slots.map((s) => 'g' + s)) ? many : null; }
  async alarm() { await this.ctx.storage.deleteAll(); this.b = null; this.text = ''; }
}
