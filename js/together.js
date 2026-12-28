// Riding together: what the game makes of a room. net.js keeps the line, lobby.js draws the boards, wire.js plays back how the others ride;
// this decides where everybody goes, when a run starts, who is to be seen on the hill and what is told about it.
//
//   on      we are in a room, or on the way back into it. Alone, none of what is here does anything at all
//   n       the shared run we are riding or have just ridden, 0 for none
//   out     the states of those who can be seen on the hill right now: the bears want to know, see Bears.whose()
//
// The game never waits for any of it: a run goes on when the line is down, and the others only see somebody fade away.
import { Net, roomsAt, linkTo, anyName, reopens } from './net.js';
import { MOST, NEAR, ALL, EARSHOT, Track, headOf, cleanCode, cleanName, printOf } from './wire.js';
import { Voice } from './voice.js';
import { LEVELS, TRIPS, levelOf } from './levels.js';
import { CONDITIONS } from './atmosphere.js';
import { dress, packLook, readLook } from './looks.js';
import { damp, sat } from './math.js';

// One for each place in the room: four that nobody mixes up, and then as far apart as so many can be. Yellow is always you.
export const COLOURS = ['#ff8a1f', '#35b4ff', '#ff62ab', '#9be24a', ...Array.from({ length: MOST - 4 }, (_, i) => { const h = (i * 137.5 + 265) % 310; return `hsl(${Math.round(h < 40 ? h : h + 50)}, ${[85, 60, 95][i % 3]}%, ${[66, 80, 56][i % 3]}%)`; })];
const APART = 1.9, ROW = 2;           // metres between two at the gate, and at the bottom, and between two rows of them
// Where somebody stands at the gate: four beside each other and two more outside them, then rows behind, each in the gaps of the one before.
export function placeOf(slot) { const i = slot % 11, back = i > 5; return { aside: (back ? [0, -1, 1, -2, 2][i - 6] : [-1.5, -0.5, 0.5, 1.5, -2.5, 2.5][i]) * APART, back: (Math.floor(slot / 11) * 2 + back) * ROW }; }
const SMALL = 8;                      // people up to whom everybody is told of everybody who comes, goes or gets down
const OFTEN = 100, SELDOM = 500;      // ms between two states: on the move, and standing about
const REACH = [[130, 1], [260, 2], [Infinity, 4]]; // metres to the nearest of the others, and how many times longer it may be when they are that far off
const LINGER = 60e3;                  // how long we stand at the bottom for those who are still on the way
const GONE = 3000;                    // ms without a word after which the room takes somebody to be off the hill, unless it knows better: see near() in room-logic.js
// Where somebody goes who would stand inside somebody else: metres to the right and down the hill, the nearest first.
const STEPS = Array.from({ length: 169 }, (_, i) => [(i % 13 - 6) * 0.6, (Math.floor(i / 13) - 6) * 0.6]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
const FADE = 1500, FADING = 0.7;      // ms without a word before somebody fades, and how many seconds that takes
const CHOSEN = 600;                   // ms after the last press before the others hear of another level

// What we wear, for the others, and what they wear, for us.
const packed = (settings) => packLook(settings.look);
const clothes = (look) => dress(readLook(look));

export class Together {
  constructor(game) {
    this.game = game; this.url = game.ui.lobby ? roomsAt() : null; this.able = !!this.url; this.n = 0; this.out = []; this.riders = new Map(); this.been = new Map(); this.want = null; this.start = 0; this.called = null; this.asking = false; this.ended = null; this.last = 0; this.sent = 0; this.told = null; this.spent = 0; this.nearest = 0;
    if (!this.able) return;
    const box = (code) => 'coldsmoke.room.' + code, keep = { get: (c) => { try { return c && sessionStorage.getItem(box(c)); } catch { return null; } }, set: (c, k) => { try { if (!c) return; if (k) sessionStorage.setItem(box(c), k); else sessionStorage.removeItem(box(c)); } catch { /* then a reload is a new start */ } } };
    this.net = new Net({ url: this.url, keep, say: (what, data) => (what === 'room' ? this.heard(data) : this[what](data)) });
    this.voice = new Voice({ audio: game.audio, send: (bits, sound) => this.net.talk(bits, sound), reach: () => this.reach(), where: (id) => this.where(id), tell: (near, all) => this.net.text({ t: 'voice', near, all, shut: [...this.voice.shut] }), change: () => this.voices(), meter: (x) => game.ui.talk.level(x), beat: () => this.net.beat() });
    this.voice.how = game.settings.talk; this.voice.volume = game.settings.voices;
    this.invited = game.query.get('room'); this.name = cleanName(game.store.get('name', '')); game.ui.lobby.offer(true);
    game.bus.on('finish', (r) => this.down(r)); this.D = null;
    game.bus.on('pause', () => { if (this.n) this.net.ride(game.ride.state, this.n); }); // from now on they say nothing: so once more where they stand
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.net.wake(); });
    addEventListener('online', () => this.net.wake());
  }
  get on() { return !!this.net?.on && !!this.net.room; }
  get room() { return this.net?.room || null; }
  get host() { return this.on && this.room.host === this.net.id; }
  get me() { return this.room?.people.find((p) => p.id === this.net.id) || null; }
  get place() { return this.n && this.me ? placeOf(this.me.slot) : { aside: 0, back: 0 }; }
  get many() { return this.room.people.length > SMALL; }
  get level() { return levelOf((this.want || this.room.hill).level); }
  // The mountain and the light of the room, for Game.choose: a level's own everywhere but on a free ride. null when we are on our own.
  at(level) { const h = this.on && (this.want || this.room.hill); return h && h.level === level.id ? h : null; }
  // Those without a finish, and the run of the day, are for one alone: a room gets the next level instead.
  hillOf(level) { const { game } = this; if (level.day || TRIPS.some((t) => t.id === level.id)) level = game.nextUp(); const light = level.light || game.settings.condition; return { level: level.id, seed: level.seed || game.settings.seed, light }; }

  // The picture is being built afresh, after it was lost or for another quality. There is nothing to draw in and nowhere to go until home().
  get shut() { const { busy, raising } = this.game; return busy && !raising; }

  // The one the game has chosen, wherever it came from.
  get stands() { const { level, seed, condition } = this.game; if (level.run || level.day) return this.hillOf(level); return { level: level.id, seed, light: condition.id }; }

  // ---- What the player presses -------------------------------------------------------------------------------------------------------
  // True when a press was about the room, so the game need not look at it.
  act(name, value) {
    if (!this.able) return false; const { game, net, room } = this;
    switch (name) {
      case 'together': this.ask(''); return true;
      case 'enter': this.enter(value); return true;
      case 'unask': this.asking = false; if (net.on) net.leave(); this.address(''); game.show(); return true;
      case 'ready': net.text({ t: 'ready', on: value }); return true;
      case 'hill': if (this.host) this.pick(value); return true;
      case 'open': if (this.host) net.text({ t: 'open', on: value }); return true;
      case 'again': if (!this.on) return false; if (room.open) this.drop(room.run.n); else if (this.host && !net.live) game.drop(); else if (this.host) { this.settle(); net.text({ t: 'go' }); } else { net.text({ t: 'ready', on: true }); this.lobby(); } return true;
      case 'go': if (this.host) { this.settle(); net.text({ t: 'go' }); } return true;
      case 'join': if (!this.on || !room.run.n) return true; if (this.want && this.host && room.open) { this.settle(); this.after = true; return true; } this.want = null; this.drop(room.run.n); return true; // down what has just been picked, but not before the room has said which run that is
      case 'lobby': if (this.on) this.lobby(); else game.title(); return true;
      case 'voice': this.wish(...value); return true;
    }
    if (!this.on) return false;
    if (name === 'quit') { if (this.shut) this.leave(); else if (game.state === 'brief') { this.leave(); game.title(); } else this.lobby(); return true; } // from the hill back to the others, and from there home, once there is a picture to go to
    if (name === 'start') { game.ui.lobby.press(); return true; }
    if (name === 'next' || name === 'level') return true; // where we ride is for the host to say, with 'hill'
    if (name === 'reroll') { if (this.host) this.pick(0, { reroll: true }); return true; }
    if (name === 'condition') { if (this.host) this.pick(0, { light: value }); return true; }
    if (name === 'dressed' || name === 'look' || name === 'gear') queueMicrotask(() => net.text({ t: 'me', name: this.name, look: packed(game.settings), gear: game.settings.gear }));
    return false;
  }
  ask(code, why) { this.asking = true; this.game.ui.lobby.ask({ name: this.name || (this.lent ||= anyName()), code, why, invited: !!code }); }
  enter({ name, code }) {
    const { game } = this; name = cleanName(name); if (name && name !== this.lent) { this.name = name; game.store.set('name', name); } else this.name = this.lent || (this.lent = anyName());
    this.code = code; this.told = null; this.game.ui.lobby.wait(code);
    this.net.enter(code, () => ({ name: this.name, look: packed(game.settings), gear: game.settings.gear, hill: game.state === 'brief' || (game.asked && game.asked === game.level) ? this.stands : this.hillOf(game.asked || game.nextUp()) })); // the one on the title: a link may have asked for another than the next
  }
  leave() { this.net.leave(); this.gone(); this.address(''); }
  // Somebody to wave at.
  near(R, far) { let best = null, d = far; for (const O of this.out) { const q = Math.hypot(O.pos[0] - R.pos[0], O.pos[2] - R.pos[2]); if (q < d) { d = q; best = O.pos; } } return best; }
  gone() { this.been.clear(); for (const r of this.riders.values()) this.part(r); this.out.length = 0; this.after = false; this.want = this.called = this.owed = null; clearTimeout(this.later); this.n = this.start = 0; this.voice.off(); this.voices(); }
  part(r) { this.voice.forget(r.id); this.game.others.remove(r.key); this.game.ui.lobby.dot(r.key, null); this.riders.delete(r.id); }
  address(code) { try { const u = new URL(location.href); if (code) u.searchParams.set('room', code); else u.searchParams.delete('room'); history.replaceState(null, '', u); } catch { /* the address stays as it was */ } }
  // The host goes through the levels. The mountain changes at once, the others hear of it when the choice stands.
  pick(way, { reroll, light } = {}) {
    const { game } = this, was = this.want || this.room.hill; let next;
    if (reroll) { game.reseed(); next = { ...was, seed: game.settings.seed }; } else if (light) next = { ...was, light };
    else { const i = LEVELS.findIndex((l) => l.id === was.level), to = LEVELS[(i + way + LEVELS.length) % LEVELS.length]; this.been.set(was.level, was); next = this.been.get(to.id) || this.hillOf(to); } // back at one that they have looked at it is that one, also if somebody else picked it
    this.want = next; this.after = false; clearTimeout(this.later); this.later = setTimeout(() => this.settle(), CHOSEN); game.brief(levelOf(next.level));
  }
  settle() { clearTimeout(this.later); if (this.want && this.host) this.net.text({ t: 'hill', level: this.want.level, seed: this.want.seed, light: this.want.light }); else this.want = null; }

  // ---- What the room says --------------------------------------------------------------------------------------------------------------
  in({ back }) {
    this.asking = false; this.address(this.net.code); this.back = back; if (!back) return; this.game.ui.note('Back with the others'); this.voice.again();
    if (this.want) this.settle();
    if (this.owed) { this.net.text({ t: 'on', n: this.owed.n }); this.net.text(this.owed); } if (this.riding) { this.net.text({ t: 'on', n: this.n }); this.net.ride(this.game.ride.state, this.n); } // in this order: whoever is down is not riding any more
  }
  lost() { this.game.ui.note('Lost the others. Trying again'); this.refresh(); }
  over(why) {
    if (this.shut) { this.ended = why; this.voice.off(); return; } // home() says so
    const { game } = this, was = this.told, busy = game.state === 'run' || game.state === 'pause' || game.state === 'results', { n } = this, last = game.state === 'results' && this.board();
    this.gone(); this.told = null; this.kept = last?.rows?.length ? { of: game.told, board: { ...last, still: [], on: false } } : null; // the table that is being looked at stays
    if (why !== 'dead' && why !== 'taken') this.address(why === 'over' || why === 'none' ? '' : this.code);
    if (busy) { this.n = n; game.ui.note(why === 'day' ? `No more rooms until ${reopens()}` : why === 'full' ? 'Somebody has taken your place' : 'The room has closed'); return this.refresh(); } // what is being ridden is ridden to the end
    if (game.state === 'fitting') game.leave(); this.asking = true; if (was) game.title(); this.ask(why === 'full' || why === 'dead' ? this.code || '' : '', why);
  }
  get riding() { const { state, over } = this.game; return this.n > 0 && (state === 'run' || state === 'pause') && !over; }
  // Everything there is to know, whenever anything changes.
  heard(room) {
    const { game, net } = this, was = this.told, first = !was; this.told = room; if (this.n && room.run.n === this.n) this.seen = room.table;
    if (this.want && (!this.host || same(this.want, room.hill))) { if (!this.host) clearTimeout(this.later); this.want = null; }
    for (const p of room.people) if (p.id !== net.id) this.meet(p);
    for (const [id, r] of this.riders) if (!room.people.some((p) => p.id === id)) this.part(r);
    if (this.owed && (room.run.n !== this.owed.n || room.table.some((t) => t.id === net.id && t.score >= Math.round(this.owed.score)))) this.owed = null; // it has got there
    this.voices(); if (was) this.news(was, room);
    if (this.shut) return; // home() looks at it then
    if (first) return this.lobby();
    if (this.after && !this.want) { this.after = false; if (game.state === 'brief' && room.run.n && room.run.hill === room.hill.n) return this.drop(room.run.n); }
    const { back } = this; this.back = false; if (back && game.state === 'brief' && !this.asking && room.run.n > was.run.n && room.run.hill === room.hill.n && was.people.find((p) => p.id === net.id)?.ready) return this.drop(room.run.n); // they went while we were off the line, and we had said that we were ready
    if (game.state === 'brief' && !this.want && !same(room.hill, this.stands)) game.brief(this.level); else this.refresh();
    this.vouch();
  }
  meet(p, up = !this.shut) {
    let r = this.riders.get(p.id); const { others } = this.game; if (!r) this.riders.set(p.id, r = { id: p.id, key: 'friend-' + p.id, track: new Track(), run: 0, person: p, who: null, step: STEPS[0], moved: [0, 0] });
    if (!up) { r.person = p; return; } // setWorld() makes their picture, once there is something to make it with
    if (!r.who || !others.list.includes(r.who)) { r.who = others.add({ id: r.key, outfit: clothes(p.look), name: p.name, colour: COLOURS[p.slot], solid: false }); r.who.shown = false; r.who.faint = 1; } else if (r.person.look !== p.look) r.who.dress(clothes(p.look));
    if (r.person.name !== p.name) r.who.call(p.name); r.person = p; if (!p.here) r.track.heard = Math.min(r.track.heard, performance.now() - FADE);
  }
  // A word about whoever comes, goes or gets down, for those who are riding: in the lobby it is all there to see. A page in the background loses
  // its line every other minute, because browsers let it do next to nothing: that is only news about somebody who was riding.
  news(was, room) {
    const { game: { ui }, net } = this, say = (text) => { if (this.game.state === 'run' || this.game.state === 'results') ui.note(text); };
    if (room.host === net.id && was.host !== net.id) say('Now you pick the levels'); if (this.many) return;
    for (const p of room.people) { if (p.id === net.id) continue; const o = was.people.find((q) => q.id === p.id); if (!o) { say(`${p.name} is here`); ui.sound('ready'); } else if (o.here && !p.here && o.on) { if (this.riders.has(p.id)) this.riders.get(p.id).missed = true; say(`${p.name} has lost the connection`); } else if (!o.here && p.here && this.riders.get(p.id)?.missed) { this.riders.get(p.id).missed = false; say(`${p.name} is back`); } }
    for (const o of was.people) if (!room.people.some((p) => p.id === o.id)) say(`${o.name} has left`);
    for (const t of room.table) if (t.id !== net.id && !was.table.some((q) => q.id === t.id) && room.run.n === was.run.n) say(`${t.name} is down: ${String(t.score).replace(/\B(?=(\d{3})+$)/g, ',')}`);
  }
  go({ n, at }) {
    this.called = { n, at }; const { game } = this; if (game.state === 'run' && game.over) game.bank(); // over the line, but not at the results yet: that run counts all the same
    if (this.shut) return; // they can go after the others from the room
    if (this.riding && !game.gate) return game.ui.note('The others are starting again'); // nobody is pulled off the hill: they can go after them later. Whoever still stands at the gate goes along
    this.drop(n);
  }
  state(D) { const { who, run } = headOf(D), r = this.riders.get(who); if (!r) return; if (r.run !== run) { r.run = run; r.track.clear(); } r.track.take(D, performance.now()); }
  // Do we stand on the same mountain? Once for each, as soon as it is up.
  vouch() {
    const { game, room } = this; if (!this.on || !this.net.live || !game.ready || this.want || this.vouched === `${room.code} ${this.net.id} ${room.hill.n}` || !same(room.hill, this.stands)) return;
    this.vouched = `${room.code} ${this.net.id} ${room.hill.n}`; if (this.known?.world !== game.world || this.known.light !== room.hill.light) this.known = { world: game.world, light: room.hill.light, print: printOf(game.world, room.hill.level, room.hill.light) };
    this.net.text({ t: 'print', n: room.hill.n, p: this.known.print });
  }

  // ---- Voices ------------------------------------------------------------------------------------------------------------------------------
  talk(said) { this.voice.hear(said); }
  // What was pressed on the boards of talk.js.
  wish(what, value) {
    const { voice, game } = this, { settings } = game; if (!this.on) return;
    if (what === 'press') return voice.press(...value); if (what === 'mute') return voice.mute(...value); if (what === 'near' || what === 'all') { if (value && settings.muted) game.ui.note(`Sound is off, voices too. ${game.input?.device === 'touch' ? 'Settings turn' : 'M turns'} it on`, 3600); return voice.turn(what, value); }
    if (what === 'how') { voice.way(value); settings.talk = voice.how; } else if (what === 'volume') { voice.loud(value); settings.voices = voice.volume; this.voices(); }
    game.save();
  }
  // The key for talking goes down or comes up, whatever is on the page.
  hold(down, when) { const { voice, game } = this; if (!this.on) return; if (voice.on) voice.press(down, when); else if (down && game.state === 'run') game.ui.note('Voices are off. Pause to turn them on', 2400); }
  // Are we on the hill, for the room and for the ear? Whoever stands down there or has stopped the game is.
  get up() { const { state } = this.game; return this.n > 0 && (state === 'run' || state === 'pause' || (this.end > 0 && performance.now() - this.end < LINGER + GONE)); }
  // Somebody else on the hill with us: the last we heard of where they are, or null. Like place() in room-logic.js, as nearly as it can be told from here:
  // whoever has gone quiet has stopped the game and stands where they were. But if it is we who have stopped it, it is us that nobody tells anything.
  spot({ id, on }) { const r = this.riders.get(id), T = r?.track; return T?.n && (T.quiet(performance.now()) < GONE || (on && r.run === (on & 255) && this.game.state !== 'pause')) ? { run: r.run, at: T.ring[T.n - 1].V } : null; }
  metres(spot) { const M = this.game.ride.state.pos; return Math.hypot(spot.at[0] - M[0], spot.at[2] - M[2]); }
  // For whom there is anybody who would hear us, NEAR | ALL. What nobody hears need not be sent.
  reach() {
    const { room, net, up, game } = this, run = this.n & 255; if (!net.live || !room) return 0; let to = 0;
    for (const p of room.people) {
      if (p.id === net.id || !p.here || !p.voice) continue; to |= p.voice & ALL; if (!(p.voice & NEAR) || to & NEAR) continue;
      // On our run, and we do not know where: they had stopped the game before we came, or we have. The room knows, and it decides.
      const s = this.spot(p), lost = () => p.on === this.n || (game.state === 'pause' && this.riders.get(p.id)?.run === run); if (up ? (s ? s.run === run && this.metres(s) < EARSHOT : lost()) : !s && !p.on) to |= NEAR;
    }
    return to;
  }
  // For the ear: how far off somebody is, and on which side. null when it does not matter, because one of us is not on the hill.
  where(id) {
    const { game } = this, p = this.up && this.room?.people.find((q) => q.id === id), s = p && this.spot(p); if (!s || s.run !== (this.n & 255)) return null;
    const M = game.ride.state.pos; return { far: this.metres(s), pan: game.state === 'results' ? 0 : game.others.side(s.at[0] - M[0], s.at[2] - M[2]) };
  }
  // Something about the voices is different now: the boards show it, and so does the name over somebody's head.
  voices() {
    const { voice, room, net, game: { ui } } = this, people = this.on ? room.people.filter((p) => p.id !== net.id && p.here && p.voice) : [];
    for (const r of this.riders.values()) if (r.who) r.who.speaks = voice.heard(r.id) && !voice.shut.has(r.id);
    ui.talk.show(this.on ? { on: voice.on, near: voice.near, all: voice.all, how: voice.how, mic: voice.mic, talking: voice.talking, still: voice.still, nobody: voice.nobody, late: voice.late, volume: voice.volume, me: net.id,
      people: people.map((p) => ({ id: p.id, name: p.name, colour: COLOURS[p.slot], voice: p.voice, talks: voice.heard(p.id), shut: voice.shut.has(p.id) })) } : null);
  }

  // ---- Where we are ---------------------------------------------------------------------------------------------------------------------
  // After loading, the first time and after the picture was rebuilt: back to the others, or to the title and, with a link in hand, to the door.
  home() { const { ended } = this; if (ended) { this.ended = null; this.game.title(); return this.over(ended); } if (this.on) return this.lobby(); this.game.title(); if (this.invited == null) return; const code = cleanCode(this.invited); this.invited = null; this.ask(code, code ? undefined : 'none'); } // a link that was cut off on the way says so, and does not open another room
  lobby() { this.after = false; if (this.n && this.net.live) this.net.text({ t: 'off' }); this.n = this.start = 0; this.asking = false; this.game.brief(this.level); }
  // The picture is gone, and with it the ride: the others hear of it at once, and not when there is a new one.
  off() { if (this.n && this.net?.live) this.net.text({ t: 'off' }); this.n = this.start = 0; }
  // The game has stopped for good, and nothing that comes over the line may wake it. The place in the room is kept for a page that is loaded again.
  stop() { clearTimeout(this.later); this.voice?.off(); this.net?.stop(); this.n = this.start = 0; this.want = this.owed = this.ended = null; }
  // Instead of the title or the briefing. True if there was something to show.
  show() {
    this.mind(); if (this.asking) return true; if (!this.on) return false; // the door stays open while a mountain goes up behind it
    this.game.ui.lobby.room(this.view()); this.vouch(); return true;
  }
  // The riders of company.js stay at home while friends are here.
  mind() { const { game } = this, alone = !this.on; if (alone !== (this.alone ?? true) && game.world && game.on) { this.alone = alone; game.company.setWorld(game.world, game.on); } }
  refresh() { const { game } = this; if (game.state === 'brief' && this.on && !this.asking) game.ui.lobby.room(this.view()); else if (game.state === 'results') { const b = this.board(), [r, all] = game.told; game.ui.lobby.table(b); if (!b?.on) game.ui._onward(r, all.goals, all.next, all.level); } } // the room is gone: the buttons of somebody alone
  view() {
    const { game, room, net } = this, { level } = game, late = !room.open && room.run.n > 0 && room.run.hill === room.hill.n && room.people.some((p) => p.on === room.run.n && p.here && p.id !== net.id);
    return { room, me: net.id, host: this.host, live: net.live, link: linkTo(net.code), level: game.card(level), light: game.condition.id, lights: CONDITIONS, mountain: game.mountainOf(game.seed), seed: game.seed, up: game.ready, eager: game.eager, late, colours: COLOURS };
  }
  // Who came down how, best first. Whoever is still up there is on it too.
  board() {
    if (!this.told && !this.n) return null; const room = this.room || this.told; if (!room) return this.kept?.of === this.game.told ? this.kept.board : null; if (!this.n) return null;
    const ours = room.run.n === this.n, rows = (ours ? room.table : room.open && this.seen || []).slice(), { me } = this, least = (r) => r.fast ?? r.time, mine = ours ? this.owed?.n === this.n && this.owed : room.open && this.done, at = rows.findIndex((r) => r.id === me?.id); // the host has taken an open mountain somewhere else: how it went down this one is there to be read all the same
    if (mine && me && (at < 0 || mine.score > rows[at].score)) { const was = rows[at] && least(rows[at]); rows.splice(at < 0 ? rows.length : at, 1, { ...mine, id: me.id, slot: me.slot, name: me.name, ...(was < mine.time && { fast: was }) }); } // the room has not heard of it yet
    const quick = rows.reduce((a, b) => (a && least(a) <= least(b) ? a : b), null), fast = quick && least(quick); rows.sort((a, b) => b.score - a.score);
    return { rows: rows.map((r, i) => ({ ...r, place: i + 1, first: r.time === fast && rows.length > 1, you: r.id === this.net.id })), open: room.open, gone: room.run.n !== this.n, moved: same(room.hill, this.stands) ? '' : levelOf(room.hill.level).name, // the room has gone on without this run
      still: room.people.filter((p) => p.here && p.on === this.n && p.id !== this.net.id), host: this.host, on: this.on, live: !!this.net?.live, colours: COLOURS, quick: quick && { name: quick.name, time: fast }, judged: !!this.game.level.judged };
  }

  // ---- A run ------------------------------------------------------------------------------------------------------------------------------
  drop(n) {
    const { game } = this, { level } = this; this.start = n; clearTimeout(this.later); this.want = null;
    if (game.state === 'fitting') game.leave(); // straight out of the wardrobe, in what was kept
    game.choose(level); if (game.ready && !game.busy) game.drop(); else { game.brief(level); game.eager = true; this.refresh(); } // brief() has it raised, if nobody has asked for that yet
  }
  // Game.drop is setting us at the gate. True if the start is still to be counted down.
  gate() {
    if (!this.on) { this.mind(); this.n = 0; return false; } const { run, hill } = this.room, now = run.hill === hill.n && same(hill, this.stands) ? run.n : 0; // the run that the others are on, if it is down this mountain
    this.n = this.start || now || this.n; this.start = 0; this.done = this.seen = null; this.end = 0; this.at0 = this.called?.n === this.n ? this.called.at : 0; this.sent = 0; // starting over while it is counted down is no head start
    this.net.text({ t: 'on', n: this.n }); for (const r of this.riders.values()) if (r.who) r.who.faint = 1; this.own = this.room.open; return this.own || this.at0 > performance.now();
  }
  // Seconds to the start. On an open mountain there is none: people stand about up there, and off somebody goes with a push.
  left(push) { return this.own ? (push ? 0 : Infinity) : Math.max(0, (this.at0 - performance.now()) / 1000); }
  down(r) { if (!this.n || !this.on) return; this.end = performance.now(); this.game.ride.stopD = this.berth(this.game.ride); const one = this.done = { t: 'down', n: this.n, score: r.score, time: r.time, marks: r.marks ? r.marks.total : null }; if (!(this.owed?.n === one.n && this.owed.score > one.score)) this.owed = one; this.net.text(one); } // owed until the room has it on its table: a line can be dead and not know
  // Where to pull up at the bottom: as far down as one would come to a halt anyway, or the nearest spot to it where nobody is standing yet.
  berth({ stopD, lineD, aside, world }) {
    const x = world.lineX(stopD) + aside, free = (d) => this.out.every((R) => R.mode !== 'finish' || Math.hypot(R.pos[0] - x, R.pos[2] + d) > 1.6);
    for (let i = 0; i < 40; i++) { const d = stopD + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.7; if (d > lineD + 24 && d < lineD + 66 && free(d)) return d; } return stopD;
  }

  setWorld() { this.alone = !this.on; for (const r of this.riders.values()) this.meet(r.person, true); } // the riders of an earlier picture went with it. company.js has just looked for itself
  reset() { for (const r of this.riders.values()) if (r.who) r.who.faint = 1; }
  // Once a frame on the hill: everybody to where they are by now.
  step(dt, R, game) {
    this.spent += dt;
    if (!this.riders.size) return; const now = performance.now(), held = now - this.last > 500, ms = Math.min(now - this.last, 1000); this.last = now; this.out.length = 0; // held: the page itself stood still, and what they have sent meanwhile is still waiting to be read
    const here = this.n > 0 && game.state === 'run'; let near = Infinity; this.beat = (this.beat || 0) + 1; const turns = this.riders.size > 12 ? 5 : 1, still = []; let i = 0; // the dots of a crowd move in turns
    for (const r of this.riders.values()) {
      const { who, track } = r; if (!who) continue;
      if (!here || r.run !== (this.n & 255) || !track.step(now, ms)) { who.shown = false; who.faint = 1; r.were = false; if (game.state === 'run') game.ui.lobby.dot(r.key, null); continue; }
      if (track.cut || !r.were) { who.posed = false; if (who.path) game.trails.forget(who.path); if (who.snow) who.snow.started = false; }
      track.pour(who.R, game.world); r.were = true;
      who.faint = sat(who.faint + (track.quiet(now) <= FADE ? -1 : held ? 0 : 1) * ms / 1000 / FADING); who.shown = who.faint < 1; if (who.shown && who.faint < 0.6) { this.out.push(who.R); near = Math.min(near, Math.hypot(who.R.pos[0] - R.pos[0], who.R.pos[2] - R.pos[2])); }
      if ((this.beat + i++) % turns === 0 || !who.shown) game.ui.lobby.dot(r.key, who.shown ? -who.R.pos[2] : null, COLOURS[r.person.slot]);
      if (who.shown && who.R.mode === 'finish' && who.R.speed < 3) still.push(r); else { r.step = STEPS[0]; r.moved.fill(0); }
    }
    if (here) { this.nearest = near; this.apart(still, R, ms / 1000, game.world); }
  }
  // Nobody bumps into anybody, so at the bottom two can come to a halt in one and the same spot. Then one of them is seen a step or two away from it.
  apart(still, R, dt, world) {
    const taken = R.mode === 'finish' ? [[R.pos[0], R.pos[2]]] : [];
    for (const r of still) {
      const { moved, who: { R: O } } = r, [x, , z] = O.pos, free = ([a, b]) => taken.every((p) => Math.hypot(x + a - p[0], z - b - p[1]) > 1); if (!free(r.step)) r.step = STEPS.find(free) || STEPS[0];
      taken.push([x + r.step[0], z - r.step[1]]); for (const i of [0, 1]) moved[i] = damp(moved[i], r.step[i], 4, dt); if (Math.abs(moved[0]) + Math.abs(moved[1]) < 0.01) continue;
      O.pos[0] += moved[0]; O.pos[2] -= moved[1]; const y = world.heightAt(O.pos[0], O.pos[2]) - world.heightAt(x, z); O.pos[1] += y; O.groundY += y;
    }
  }
  // Every frame, whatever is on the page: say how we ride.
  tell(now = performance.now()) {
    const { game, net } = this; if (!this.n || !net.live) return; const down = game.state === 'results' || (game.state === 'fitting' && game.from === 'results'); if (game.state !== 'run' && !down) return; // paused, or not on the hill: to the others we fade away
    const R = game.ride.state, busy = !down && (R.speed > 0.15 || R.mode === 'crash' || R.mode === 'air' || R.wave > 0 || R.cheer > 0 || (R.yay >= 0 && R.yay < 9) || (R.rest && R.restT < 2.5)), since = now - this.sent;
    const often = busy ? OFTEN * REACH.find(([m]) => this.nearest <= m)[1] : SELDOM; if (since < often - 4 || (down && now - this.end > LINGER)) return;
    if (down) R.t += Math.min(since, 1000) / 1000; // our own picture shows the ride again by now, but down there we are still standing
    const rate = since < 1500 ? Math.min(this.spent * 1000 / since, 1) : 1; this.spent = 0; // a slow device rides slower than the clock: say so, for the guess at what comes next
    if (net.ride(R, this.n, rate)) this.sent = since < 2 * often && busy ? this.sent + often : now;
  }
}
const same = (a, b) => a.level === b.level && a.seed === b.seed && a.light === b.light;
