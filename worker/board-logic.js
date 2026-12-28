// The board of one day as plain logic: who is on it, where, and what has to be written down. No server in here; board.js gives it storage and looks at the ghosts first.
import { BOARD, PLACES, binOf, placeIn } from '../js/standings.js';
import { startOf } from '../js/days.js';

// What a day may cost. The free plan has 100,000 rows a day for everything the owner has there, counted from midnight UTC, and the boards of two days are open within one of those:
// 60,000 for the rooms (limits.js) and twice this.
export const WRITES = 16_000;
export const HOLD = 10e3;           // ms between two notes of the tally, as long as nobody new is on the board
export const PER = 12;              // places for everybody in one household, see houseOf in limits.js, or one could have them all
export const SHARE = 40;            // and none may use more than this part of the rows that are left: 390 on a fresh day, which are 195 better runs, and the less the emptier it gets. So one cannot
                                    // close the board for everybody, and it takes over two hundred of them together, where a plain 390 for each would be gone with 42
const ASKS = 120, WINDOW = 10 * 60e3, CROWD = 5000; // runs from one household in that many ms, kept in mind only, and of how many households

// S is all that is written down, but for the ghosts, which have a row each: one for each slot, so there are never more than there are places.
//   of, bins   how many have come down, and how many of them in which step, see binOf        rows   the best, best first
//   writes     rows written so far       ink   what each household has used of them: one of 4096 numbers stands for it, made with salt, which is gone with the day
//   out        who has been taken off    hushed   who has no name any more    away   the households that may not come back
// All of it is one value in the storage, which may have 2 MB. ink is 8 KB whatever happens, and nobody gets into out or hushed without two rows for a place first: 8,000 of them at the most, some 150 KB each.
export const HOUSES = 4096;
export const newBoard = (n) => ({ n, of: 0, bins: Array(64).fill(0), rows: [], writes: 0, rev: 0, ink: new Uint16Array(HOUSES), out: [], hushed: [], away: [], salt: crypto.randomUUID() });

export class Standings {
  constructor(S) { this.S = S; this.wrote = -Infinity; }
  // rev only ever goes up, also when the last few counts were lost with the memory: it is the time of the day in tenths of a second, or one more. So a page can tell the newer of two boards.
  turn(now) { const { S } = this; return S.rev = Math.max(S.rev + 1, Math.floor((now - startOf(S.n)) / 100)); }
  get full() { return this.S.writes >= WRITES; }
  spent(crowd) { return this.S.ink[crowd] >= (WRITES - this.S.writes) / SHARE; }
  banned(id, crowd) { return this.S.out.includes(id) || this.S.away.includes(crowd); }
  quiet(id) { return this.S.hushed.includes(id); }
  mine(id) { return this.S.rows.find((r) => r.id === id); }
  // Would this total get a place, or a better one? { gone: the row that makes way for it, if any }, or null. crowd: the number that stands for the household.
  room(id, crowd, total) {
    const { rows } = this.S, better = (r) => (total > r.total ? { gone: r } : null), mine = this.mine(id); if (mine) return better(mine);
    const theirs = rows.filter((r) => r.crowd === crowd); if (theirs.length >= PER) return better(theirs.at(-1));
    return rows.length < PLACES ? { gone: null } : better(rows.at(-1));
  }
  // Somebody has come down, and their ghost has been looked at if there is to be a place for them. What is to be written: { slot, tally }, slot -1 for no ghost.
  add(id, crowd, run, now) {
    const { S } = this, { rows, bins } = S, { total } = run, room = this.room(id, crowd, total), mine = this.mine(id), old = mine ? mine.total : run.was, called = this.quiet(id) ? '' : run.name; let row = null, news = false, name = false;
    // Everybody is counted once, with their best. Whoever is not on the board says themselves what that was: nobody gains anything by a lie there.
    if (old === null) { S.of++; bins[binOf(total)]++; news = true; } else if (total > old) { const a = binOf(old), b = binOf(total); if (a !== b) { if (bins[a]) bins[a]--; bins[b]++; news = true; } }
    if (mine && called !== mine.name) { mine.name = called; name = true; }
    if (room) {
      const { gone } = room, { gen, look, gear, score, time } = run; if (gone) rows.splice(rows.indexOf(gone), 1);
      row = { id, slot: gone ? gone.slot : this.free(), crowd, rev: 0, gen, name: called, look, gear, score, time, total };
      let i = rows.length; while (i > 0 && rows[i - 1].total < total) i--; rows.splice(i, 0, row); // behind those who had as much before
      S.of = Math.max(S.of, rows.length);
    }
    if (row || name || news) this.turn(now); if (row) row.rev = S.rev;
    const tally = !!row || name || (news && now - this.wrote >= HOLD); if (tally) this.wrote = now;
    if (row || name || news) S.ink[crowd] += row ? 2 : 1; // it is written down together with what it was for, and forgotten with it. Whoever is only counted pays as well, or one household could make up any number of people
    return { slot: row ? row.slot : -1, tally, news: !!row || name || news };
  }
  free() { const had = new Set(this.S.rows.map((r) => r.slot)); for (let i = 0; ; i++) if (!had.has(i)) return i; }
  // The owner's hand, on one number or a list. hush: the name goes and stays away, the run stays. off: the run goes, and that browser does not come back that day; a new one, or a private window, is somebody else.
  // all: everything else from the same household too, and after off nobody from there comes back that day. One number in 4096 is shared by chance, and behind the address of a telephone network or a school there are
  // strangers, so that is only for whoever will not stop. { n: how many rows it was, slots: those that are free now }.
  own(what, id, now, all = false) {
    const { S } = this, ids = [id].flat(), off = what === 'off', named = S.rows.filter((r) => ids.includes(r.id)), crowds = all ? [...new Set(named.map((r) => r.crowd))] : [], rows = all ? S.rows.filter((r) => crowds.includes(r.crowd)) : named;
    for (const r of rows) if (off) { S.of--; const b = binOf(r.total); if (S.bins[b]) S.bins[b]--; S.out.push(r.id); } else { r.name = ''; if (!this.quiet(r.id)) S.hushed.push(r.id); }
    if (off) { S.rows = S.rows.filter((r) => !rows.includes(r)); S.away.push(...crowds.filter((c) => !S.away.includes(c))); }
    if (rows.length) this.turn(now); return { n: rows.length, slots: off ? rows.map((r) => r.slot) : [] };
  }
  place(id, total) { return placeIn(this.S, id, total); }
  view() { const { n, rev, of, bins, rows } = this.S; return { v: BOARD, n, rev, of, bins, rows: rows.map(({ id, rev, gen, name, look, gear, score, time, total }) => ({ id, rev, gen, name, look, gear, score, time, total })) }; }
}

// How often each household has handed something in. Only in memory, and that is gone after ten quiet seconds: it holds up whoever hammers, but not somebody who stops for a breath now and then. What nobody gets round is
// S.ink, which is written down.
export class Asks {
  constructor() { this.who = new Map(); }
  may(house, now) { const { who } = this, a = who.get(house); if (a && now - a[0] <= WINDOW) return ++a[1] <= ASKS; if (who.size >= CROWD) who.delete(who.keys().next().value); who.set(house, [now, 1]); return true; }
}
