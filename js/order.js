// What is on, what was on before and what comes next. It knows songs and stations by their names and nothing of how they sound.
import { homeOf, songsOf } from './stations.js';

export class Order {
  // `list` names the songs of a station, `home` the station of a song.
  constructor({ list = (id) => songsOf(id).map((s) => s.id), home = (song) => homeOf(song)?.id, random = Math.random, clock = () => performance.now() } = {}) {
    Object.assign(this, { all: list, home, random, clock, bad: new Map() }); // bad: songs that could not be had, and until when nobody asks for them again
    this.station = 'all'; this.song = null; this.shuffle = false;
    this.heard = {}; // station: the song that was on last there
    this.been = {};  // station: which songs have been on since the last time all of them had, for whoever plays them in no order
    this.back = []; this.forth = []; this.then = null; // the way back, the way forward again, and what has been chosen to come next
  }
  // What can be played. A song that could not be had is left out for a while, unless there is no other.
  list(station = this.station) { const all = this.all(station), good = all.filter((id) => !this.skips(id)); return good.length ? good : all; }
  skips(id) { return this.bad.get(id) > this.clock(); }
  get mixed() { return this.station === 'all' || this.shuffle; }

  // A visit begins. The first song of all is there at once, so whoever left the dial on its station, or on all of them, hears that one.
  open(station) {
    this.station = station; const all = this.all(station), first = this.all('all')[0];
    return this.on(all.includes(first) ? first : this.next);
  }
  // Has it been on already: in this round, or as the last one here?
  known(song) { const been = this.been.all || []; return this.station === 'all' && !this.full(been) ? been.includes(song) : (this.station === 'all' ? been.at(-1) : this.heard[this.station]) === song; }

  // The dial goes to another station, which goes on after the song that was on there last.
  turn(station) { this.station = station; this.song = this.then = null; this.back = []; this.forth = []; return this.on(this.next); }
  // One song on, or back. Whoever has gone back comes forward again the same way.
  step(by = 1) {
    const { song } = this;
    if (by < 0) { const to = this.back.pop() || this.before(); if (to !== song) this.forth.push(song); return this.on(to); }
    const to = this.next; this.forth.pop(); if (to !== song) this.back.push(song); return this.on(to);
  }
  // Somebody wants this one, now.
  pick(song, station = this.all(this.station).includes(song) ? this.station : this.home(song)) {
    if (station !== this.station) { this.station = station; this.back = []; } else if (this.song && this.song !== song) this.back.push(this.song);
    this.forth = []; this.bad.delete(song); return this.on(song);
  }
  // What comes after this one. It is made up once and then kept to, because its instruments are being made meanwhile. But for the song that is on:
  // if that is all there is because the others are out of reach, this is thought over again every time.
  get next() {
    const to = this.forth.at(-1) ?? this.then ?? this.choose(); if (!this.forth.length && to !== this.song) this.then = to;
    return to;
  }
  // Somebody asks for another one now, and all the others here are said to be out of reach. Maybe they are not any more.
  again() { for (const id of this.all(this.station)) this.bad.delete(id); }
  mix(on) { this.shuffle = !!on; this.then = null; }
  // Nobody asks for these for so many milliseconds.
  avoid(songs, ms) { const until = this.clock() + ms; for (const id of songs) if (!(this.bad.get(id) > until)) this.bad.set(id, until); if (songs.includes(this.then)) this.then = null; }
  // A song that could not be had. It never was on.
  lost(song, ms = Infinity) {
    const others = (list) => list.filter((id) => id !== song); this.avoid([song], ms);
    this.back = others(this.back); this.forth = others(this.forth); for (const k in this.been) this.been[k] = others(this.been[k]);
    if (this.song === song) this.song = this.back.pop() ?? null;
  }
  // What another station would go on with, if that can be told.
  peek(station) { const all = this.list(station); return all[(all.indexOf(this.heard[station]) + 1) % all.length]; }

  // ---- Inside ----
  on(song) {
    const { station } = this, been = this.been[station] || [], round = this.full(been) ? [] : been.filter((id) => id !== song);
    this.been[station] = [...round, song];
    if (this.home(song)) this.heard[this.home(song)] = song;
    this.then = null; return (this.song = song);
  }
  full(been) { return this.list().every((id) => been.includes(id)); } // all have been on, and the next one begins a new round
  before() { const all = this.list(), i = all.indexOf(this.song); return this.mixed || !all.length ? this.song : all.at(i - 1); }
  choose() {
    const all = this.list(), { song } = this;
    if (all.length < 2) return all[0] ?? this.station; // nothing to choose from: a station with one song, or with none that we know of
    if (this.mixed) return this.deal(all);
    return all[(all.indexOf(song ?? this.heard[this.station]) + 1) % all.length];
  }
  // Any that has not been on yet, but never two of one station in a row. For that to work out in the end, no station may be left with more songs
  // than the others can keep apart: with n still to come, half of them, and one more if it may begin.
  deal(all) {
    const { home, song, random } = this, been = this.been[this.station] || [], last = home(song ?? been.at(-1)), some = (list, or) => (list.length ? list : or);
    const left = some(all.filter((id) => !been.includes(id)), all).filter((id) => id !== song), count = {};
    for (const id of left) count[home(id)] = (count[home(id)] || 0) + 1;
    const n = left.length - 1, fits = (id) => Object.entries(count).every(([k, c]) => (k === home(id) ? c - 1 <= n >> 1 : c <= n + 1 >> 1));
    const others = some(left.filter((id) => home(id) !== last), left), most = Math.max(...others.map((id) => count[home(id)]));
    const good = some(others.filter(fits), others.filter((id) => count[home(id)] === most));
    // A new round does not begin with what the old one ended with.
    const fresh = some(good.filter((id) => !this.back.slice(-(all.length / 3)).includes(id)), good);
    return fresh[Math.floor(random() * fresh.length)];
  }
}
