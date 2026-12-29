// The hands on the radio: which song is on, which one comes next and how one gives way to the other. What there is to play is in stations.js, in
// what order in order.js, and who plays it is the band in audio.js.
import { Order } from './order.js';
import { hiss, Shelf } from './radio.js';
import { STATIONS } from './stations.js';

const LONG = 180;                // seconds after which a song makes room for the next, as soon as a page of it ends
const BRAKE = 0.42, BREATH = 0.04; // a hand stops the record, and the new one drops
const LATE = 7e3;                // ms after which nobody waits for a file any more
const AWAY = 20e3, BROKEN = 300e3, REST = 10e3; // ms until a song is asked for again that was out of reach, or that could not be made, and until the next one is made beforehand after that
const ROOM = { small: 64e6, large: 144e6 }; // bytes for the instruments of songs, on a phone and elsewhere. A band is 9 to 27 MB, so two of them fit anywhere

export class Tuner {
  // `read` fetches a song by its name.
  constructor(audio, read) {
    Object.assign(this, { audio, read }); this.order = new Order(); this.shelf = new Shelf();
    this.on = null;     // the song that plays
    this.plan = null;   // the one after it: { id, song }, and there is a `song` as soon as its instruments are made
    this.kept = [];     // songs whose instruments are still there, the last one played first
    this.got = new Set(); // songs whose files are here
    this.at = null;     // the station the one that plays came on
    this.tries = 0; this.rests = 0; // how many songs in a row were not to be had, and until when nothing is made beforehand
    this.turns = 0;     // counts what is asked for, so that somebody who has been waiting knows that it is out of date
    this.waits = false; // is somebody waiting for a song right now
    this.from = 0; this.riding = this.ridden = false; this.owed = 0; // when it began, is there a run, has one heard it, since when one waits for another
    this.calm = this.last = 0; // for how long the picture has been running smoothly
    this.onSong = null; // told what is on, or about to be: { station, song, asked }, and whether the player has asked for it
    this.onWait = null; // told when somebody begins to wait for a song, and when that is over
    this.onLost = null; // told when there is none but the one that was on, and whether that is because of the line
  }
  get between() { return !this.audio.onair; }
  get busy() { return this.waits; }
  set busy(on) { if (on !== this.waits) { this.waits = on; this.onWait?.(on); } }

  // What is kept from one visit to the next, and how it comes back.
  get memory() { const { heard, been } = this.order, known = (id) => this.order.all('all').includes(id); return { heard: Object.fromEntries(Object.entries(heard).filter(([, id]) => known(id))), been: (been.all || []).filter(known) }; }
  remember({ dial, heard, been, shuffle }) {
    const { order } = this; Object.assign(order, { station: dial, heard: { ...heard }, been: { all: [...been] } }); this.mixed(shuffle); this.first();
  }
  // What a visit begins with. The first song of all is made while the mountain is, so it is there at once, on every station that has it.
  first() { const { order } = this; this.stale = order.known(FIRST()); order.open(order.station); }

  // ---- A visit begins ----
  // Before there is a band: whoever left the dial on another station hears nothing of the first song.
  open() { const { order, audio } = this; if (!order.song) this.first(); audio.onair = +(order.song === FIRST()); audio.setVolume(); }
  start(band) {
    const { order, audio } = this, now = audio.ctx.currentTime;
    band.onHand = (song, t) => { if (order.next !== song.id) { order.forth = []; order.then = song.id; } order.step(); this.begun(song, t); };
    this.on = band.song; this.at = order.song === this.on.id ? order.station : order.home(this.on.id); this.from = this.last = now; this.kept = [this.on]; this.ridden = this.stale;
    if (audio.scene === 'run') { this.riding = true; if (this.stale) this.owed = now; } // the click that dropped in was the one that woke the sound
    if (this.listening) { this.listening = false; this.listen(true); }
    if (this.between) this.through(true); else if (!audio.offline) this.tell(false);
  }

  // ---- What the player asks for ----
  tune(station, { song, quiet = false } = {}) { if (song) this.order.pick(song, station); else this.order.turn(station); this.tell(); return this.through(quiet); }
  // The next song, or the one before. Whoever has no music on and asks for the next song wants some, and the player's own go their own way.
  skip(by = 1) {
    const { order, shelf } = this;
    if (order.station === 'own') { shelf.next(by); this.tell(); return; }
    if (order.station === 'none') return this.tune('all');
    if (by > 0 && order.next === order.song) order.again();
    order.step(by); this.tell(); return this.between ? this.through() : this.over();
  }
  pick(song, station) {
    const was = this.order.station; this.order.pick(song, station); this.tell();
    return this.between || was !== this.order.station ? this.through() : this.over();
  }
  mixed(on) { this.order.mix(on); this.shelf.shuffle = !!on; this.shelf.sort(); }

  // ---- From one song to another ----
  // To another station: hiss at once, and under it whatever that song needs is made. Then the band comes in with it, on a downbeat, at the right
  // place for where the ride is by now. Somebody who turns the dial on and on is only waited for, and nothing is made for stations they pass.
  async through(quiet = false, again = false) {
    const { audio, order } = this, { band, mix } = audio, turn = ++this.turns, here = () => turn === this.turns && !audio.dead;
    if (!band) { if (mix) { audio.onair = +(order.song === FIRST()); audio.setVolume(); } return; } // `start` sees to it
    if (!again) this.tries = 0;
    const since = performance.now(), wait = (ms) => new Promise((ok) => { setTimeout(ok, Math.max(0, since + ms - performance.now())); }), id = order.song;
    try {
      this.busy = true; audio.onair = 0; audio.setVolume(); this.shelf.stop(); if (!quiet) this.hiss ||= hiss(mix);
      this.fetch(id).catch(() => {}); // it can be on its way meanwhile
      await wait(quiet || again ? 0 : 320); if (!here()) return;
      const song = await this.make(id, { going: here }); if (!here()) return;
      await wait(quiet || again ? 0 : 720); if (!here()) return;
      band.tune(song); if (id === 'own') { this.shelf.wire(audio.ctx, mix.tape); this.shelf.play(); }
      audio.onair = 1; audio.setVolume(); this.quiet(); this.begun(song); this.door();
    } catch (e) { if (this.lost(id, e, here)) return this.through(quiet, true); }
  }
  // To another song of the same station: the old one plays on until the instruments of the new one are there. Then a hand stops the record, and
  // the new one drops. Where time stands still there is no record to stop.
  async over(again = false) {
    const { audio, order } = this, { band, mix, ctx } = audio, turn = ++this.turns, here = () => turn === this.turns && !audio.dead, id = order.song;
    if (!band) return this.through(); if (!again) this.tries = 0;
    try {
      this.busy = true; const song = this.plan?.id === id && this.plan.song || await this.make(id, { going: here }); if (!here()) return;
      const now = ctx.currentTime;
      if (band.still || band.dipped) band.tune(song, now + 0.03, { fade: 0.05 });
      else { band.stay(); mix.tape.delayTime.cancelScheduledValues(now); mix.brake(now, BRAKE); band.tune(song, now + BRAKE + BREATH, { fade: 0.05 }); }
      this.begun(song, band.began); this.door();
    } catch (e) { if (this.lost(id, e, here)) return this.over(true); }
  }
  // A run begins, and with another song than the last one. One that no ride has heard yet is as good as another: it was waiting on the title
  // page, or somebody has just picked it. If the next is not ready, the old one starts again and gives way as soon as it can.
  ride() {
    const { audio: { band, ctx }, order, plan } = this, more = this.on && order.next !== this.on.id; this.riding = true;
    if (this.ridden && more && !this.busy && plan?.song && plan.id === order.next) { order.step(); band.start(plan.song); this.begun(plan.song, band.began); return; }
    band.start(); this.from = this.telling = band.began; if (this.ridden && more && !this.busy) this.owed = ctx.currentTime;
  }

  // ---- Fifty milliseconds later ----
  tick() {
    const { audio, order } = this, { band, ctx, scene } = audio, now = ctx.currentTime, dt = now - this.last; this.last = now;
    if (audio.offline) return;
    if (now >= this.telling) { this.telling = Infinity; this.tell(false); }
    if (scene === 'title' || scene === 'results') this.riding = false; else if (scene === 'run' && this.riding && now > this.from) this.ridden = true;
    // Frames that keep coming say that nothing heavy is going on, like a mountain being raised.
    this.calm = now - audio.seen < 0.6 && dt < 0.6 ? this.calm + dt : 0;
    if (this.busy || this.between) { band.heir = null; return; }
    this.ahead();
    const { plan } = this, ready = plan?.song && plan.id === order.next && plan.song !== this.on;
    if (ready && this.owed && now - this.owed < 4 && scene === 'run' && ['intro', 'dropin'].includes(band.name)) { order.step(); band.start(plan.song); this.begun(plan.song, band.began); return; } // hardly begun yet
    band.heir = ready && (this.owed || now - this.from > LONG) && (scene !== 'pause' || band.place) ? plan.song : null;
  }
  // What comes next is made beforehand, by one hand and only while the picture runs smoothly. Then the file of the next station is fetched, too.
  ahead() {
    const { order, audio } = this, id = order.next;
    if (this.plan?.id === id || !audio.complete || this.calm < 1.5 || performance.now() < this.rests) return;
    const plan = this.plan = { id, song: null }, going = () => this.plan === plan && !this.busy && this.calm > 0;
    if (id === this.on?.id) return;
    this.make(id, { hands: 1, going }).then((song) => {
      if (this.plan !== plan) return;
      if (!song || this.busy) { this.plan = null; return; } // interrupted: what has been made is there, and the rest comes later
      plan.song = song; this.kept = [...this.kept.filter((s) => s !== song), song]; this.tidy();
      const all = STATIONS.filter((s) => s.songs?.some((x) => x.title)), then = all[(all.findIndex((s) => s.id === order.station) + 1) % all.length]; this.fetch(order.peek(then.id)).catch(() => {});
    }, (e) => { if (this.plan === plan) this.plan = null; order.lost(id, e.away ? AWAY : BROKEN); this.trouble(id, e); this.rests = performance.now() + REST; });
  }
  // The file, if it comes in time. One that comes later is there for the next time.
  async fetch(id) {
    let bell; const late = new Promise((_, no) => { bell = setTimeout(no, this.tries ? LATE / 3 : LATE, new Error('It takes too long')); });
    try { const song = await Promise.race([this.read(id), late]); this.got.add(id); return song; } catch (e) { e.away = true; throw e; } finally { clearTimeout(bell); }
  }
  // The song, with its instruments. Nothing if nobody waits for it any more. One that has been on lately needs no file.
  async make(id, how) {
    const song = this.kept.find((s) => s.id === id) || await this.fetch(id);
    while (how.going()) if (await this.audio.bank.own(song, how)) return song;
    return null;
  }
  begun(song, t = this.audio.ctx.currentTime) {
    this.on = song; this.at = this.order.station; this.plan = null; this.busy = this.ridden = false; this.owed = this.tries = 0; this.from = t;
    this.kept = [song, ...this.kept.filter((s) => s !== song)]; this.tidy();
    if (this.said?.song !== song.id || performance.now() - this.saidAt > 1500) this.telling = t; // or it has been said a moment ago
  }
  tidy() {
    const { on, plan, kept, audio } = this, list = [...new Set([on, plan?.song || on, ...kept])];
    audio.bank.keep(list, audio.lite ? ROOM.small : ROOM.large); this.kept = kept.filter((s) => s === on || audio.bank.has(s));
  }

  // ---- When something does not work ----
  // A song that cannot be fetched or made is left out for a while, and the next one tried. Three in a row, and it is not the songs: there is no
  // line, or no memory left. Then only what is here already will do. And if there is nothing of that either, on this station, it is what was on
  // before: that has not stopped playing, or can at least come back, because its instruments are always kept. Says whether to try again.
  lost(id, e, here) {
    this.trouble(id, e); if (!here()) return false;
    const { order, on, kept, got } = this, ms = e.away ? AWAY : BROKEN; this.busy = false; if (id === on.id) { this.quiet(); return false; }
    order.lost(id, ms); if (++this.tries > 2) order.avoid(order.all('all').filter((s) => !kept.some((k) => k.id === s) && !(e.away && got.has(s))), ms);
    if (order.list().some((s) => s !== on.id && !order.skips(s))) { order.step(); this.tell(); return true; }
    order.pick(on.id, this.at); this.tell(false); this.onLost?.(!!e.away); return this.between;
  }
  // None of it is a fault of the sound itself, which goes on with what it has: see `fail` in audio.js.
  trouble(id, e) { console.warn(`The song "${id}" ${e.away ? 'is out of reach' : 'cannot be played'}:`, e); }

  // ---- Small things ----
  quiet() { this.hiss?.(); this.hiss = null; }
  tell(asked = true) { const { order } = this; this.said = { station: order.station, song: order.song, asked }; this.saidAt = performance.now(); this.onSong?.(this.said); }
  // On the pause everything sounds as if from next door, and nobody can choose like that. So the door stays open for a while.
  door() {
    const { audio } = this, { mix, ctx, band } = audio, turn = this.turns; if (audio.scene !== 'pause' || band.place) return;
    const door = (open) => { band.paused = !open; mix.shut(open ? 12000 : 360, ctx.currentTime, open ? 0.05 : 0.5); }; // in the middle of a jump the bells ring for them, too
    door(true); setTimeout(() => { if (turn === this.turns && audio.scene === 'pause' && !band.place) door(false); }, 9000);
  }
  // Or for as long as somebody is choosing by ear.
  listen(on) {
    const { band, mix, ctx, scene } = this.audio, was = this.listening; this.listening = on; if (!band || on === !!was) return;
    band.listen(on); band.paused = scene === 'pause' && !on; if (this.on.id === 'own') this.shelf.wire(ctx, mix.tape); // which is another one now
    mix.shut(on ? 20000 : scene === 'pause' ? 360 : band.lid, ctx.currentTime, 0.08);
  }
  // The same without the ceremony, for the desk and the tests: `id` is a song, or a station and its first one.
  async tuned(id) {
    const { audio, order } = this, song = await this.read(id); await audio.bank.own(song); order.pick(song.id);
    audio.band.tune(song); this.begun(song); if (song.id === 'own') { this.shelf.wire(audio.ctx, audio.mix.tape); this.shelf.play(); }
  }
}
const FIRST = () => STATIONS.find((s) => s.songs).songs[0].id;
