// Riding together: what the game makes of a room. net.js keeps the line, lobby.js draws the boards, wire.js plays back how the others ride;
// this decides where everybody goes, when a run starts, who is to be seen on the hill and what is told about it.
//
//   on      we are in a room, or on the way back into it. Alone, none of what is here does anything at all
//   n       the shared run we are riding or have just ridden, 0 for none
//   out     the states of those who can be seen on the hill right now: the bears want to know, see Bears.whose()
//
// The game never waits for any of it: a run goes on when the line is down, and the others only see somebody fade away.
import { Net, roomsAt, linkTo, anyName } from './net.js';
import { Track, headOf, cleanCode, cleanName, printOf } from './wire.js';
import { ENDLESS, LEVELS, levelOf } from './levels.js';
import { CONDITIONS } from './atmosphere.js';
import { dress, packLook, readLook } from './looks.js';
import { sat } from './math.js';

export const COLOURS = ['#ff8a1f', '#35b4ff', '#ff62ab', '#9be24a']; // one for each place in the room. Yellow is always you
const APART = 1.9;                    // metres between two at the gate, and at the bottom
const OFTEN = 100, SELDOM = 500;      // ms between two states: on the move, and standing about
const LINGER = 60e3;                  // how long we stand at the bottom for those who are still on the way
const FADE = 1500, FADING = 0.7;      // ms without a word before somebody fades, and how many seconds that takes
const CHOSEN = 600;                   // ms after the last press before the others hear of another level

// What we wear, for the others, and what they wear, for us.
const packed = (settings) => packLook(settings.look);
const clothes = (look) => dress(readLook(look));

export class Together {
  constructor(game) {
    this.game = game; this.url = game.ui.lobby ? roomsAt() : null; this.able = !!this.url; this.n = 0; this.out = []; this.riders = new Map(); this.want = null; this.start = 0; this.called = null; this.asking = false; this.ended = null; this.last = 0; this.sent = 0; this.told = null; this.spent = 0;
    if (!this.able) return;
    const box = (code) => 'coldsmoke.room.' + code, keep = { get: (c) => { try { return c && sessionStorage.getItem(box(c)); } catch { return null; } }, set: (c, k) => { try { if (!c) return; if (k) sessionStorage.setItem(box(c), k); else sessionStorage.removeItem(box(c)); } catch { /* then a reload is a new start */ } } };
    this.net = new Net({ url: this.url, keep, say: (what, data) => (what === 'room' ? this.heard(data) : this[what](data)) });
    this.invited = game.query.get('room'); this.name = cleanName(game.store.get('name', '')); game.ui.lobby.offer(true);
    game.bus.on('finish', (r) => this.down(r)); this.D = null;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.net.wake(); });
    addEventListener('online', () => this.net.wake());
  }
  get on() { return !!this.net?.on && !!this.net.room; }
  get room() { return this.net?.room || null; }
  get host() { return this.on && this.room.host === this.net.id; }
  get me() { return this.room?.people.find((p) => p.id === this.net.id) || null; }
  get aside() { return this.n && this.me ? (this.me.slot - 1.5) * APART : 0; }
  get level() { return levelOf((this.want || this.room.hill).level); }
  // The mountain and the light of the room, for Game.choose: a level's own everywhere but on a free ride. null when we are on our own.
  at(level) { const h = this.on && (this.want || this.room.hill); return h && h.level === level.id ? h : null; }
  hillOf(level) { const { game } = this; if (level.id === ENDLESS.id) level = game.nextUp(); const light = level.light || game.settings.condition; return { level: level.id, seed: level.seed || game.settings.seed, light }; }

  // The picture is being built afresh, after it was lost or for another quality. There is nothing to draw in and nowhere to go until home().
  get shut() { const { busy, raising } = this.game; return busy && !raising; }

  // The one the game has chosen, wherever it came from.
  get stands() { const { level, seed, condition } = this.game; if (level.id === ENDLESS.id) return this.hillOf(level); return { level: level.id, seed, light: condition.id }; }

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
      case 'again': if (!this.on) return false; if (this.host && !net.live) game.drop(); else if (this.host) { this.settle(); net.text({ t: 'go' }); } else { net.text({ t: 'ready', on: true }); this.lobby(); } return true;
      case 'go': if (this.host) { this.settle(); net.text({ t: 'go' }); } return true;
      case 'join': if (this.on && room.run.n) this.drop(room.run.n); return true;
      case 'lobby': if (this.on) this.lobby(); else game.title(); return true;
    }
    if (!this.on) return false;
    if (name === 'quit') { if (game.state === 'brief') { this.leave(); game.title(); } else this.lobby(); return true; } // from the hill back to the others, and from there home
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
  gone() { for (const r of this.riders.values()) this.part(r); this.out.length = 0; this.want = this.called = this.owed = null; clearTimeout(this.later); this.n = this.start = 0; }
  part(r) { this.game.others.remove(r.key); this.game.ui.lobby.dot(r.key, null); this.riders.delete(r.id); }
  address(code) { try { const u = new URL(location.href); if (code) u.searchParams.set('room', code); else u.searchParams.delete('room'); history.replaceState(null, '', u); } catch { /* the address stays as it was */ } }
  // The host goes through the levels. The mountain changes at once, the others hear of it when the choice stands.
  pick(way, { reroll, light } = {}) {
    const { game } = this, was = this.want || this.room.hill; let next;
    if (reroll) { game.reseed(); next = { ...was, seed: game.settings.seed }; } else if (light) next = { ...was, light };
    else { const i = LEVELS.findIndex((l) => l.id === was.level); next = this.hillOf(LEVELS[(i + way + LEVELS.length) % LEVELS.length]); }
    this.want = next; clearTimeout(this.later); this.later = setTimeout(() => this.settle(), CHOSEN); game.brief(levelOf(next.level));
  }
  settle() { clearTimeout(this.later); if (this.want && this.host) this.net.text({ t: 'hill', level: this.want.level, seed: this.want.seed, light: this.want.light }); else this.want = null; }

  // ---- What the room says --------------------------------------------------------------------------------------------------------------
  in({ back }) {
    this.asking = false; this.address(this.net.code); this.back = back; if (!back) return; this.game.ui.note('Back with the others');
    if (this.want) this.settle();
    if (this.riding) this.net.text({ t: 'on', n: this.n }); if (this.owed) { this.net.text({ t: 'on', n: this.n }); this.net.text(this.owed); } }
  lost() { this.game.ui.note('Lost the others. Trying again'); this.refresh(); }
  over(why) {
    if (this.shut) { this.ended = why; return; } // home() says so
    const { game } = this, was = this.told, busy = game.state === 'run' || game.state === 'pause' || game.state === 'results', { n } = this; this.gone(); this.told = null; if (why !== 'dead' && why !== 'taken') this.address(why === 'over' || why === 'none' ? '' : this.code);
    if (busy) { this.n = n; game.ui.note(why === 'day' ? 'No more rooms today' : why === 'full' ? 'Somebody has taken your place' : 'The room has closed'); return this.refresh(); } // what is being ridden is ridden to the end
    if (game.state === 'fitting') game.leave(); this.asking = true; if (was) game.title(); this.ask(why === 'full' || why === 'dead' ? this.code || '' : '', why);
  }
  get riding() { const { state, over } = this.game; return this.n > 0 && (state === 'run' || state === 'pause') && !over; }
  // Everything there is to know, whenever anything changes.
  heard(room) {
    const { game, net } = this, was = this.told, first = !was; this.told = room;
    if (this.want && (!this.host || same(this.want, room.hill))) { if (!this.host) clearTimeout(this.later); this.want = null; }
    for (const p of room.people) if (p.id !== net.id) this.meet(p);
    for (const [id, r] of this.riders) if (!room.people.some((p) => p.id === id)) this.part(r);
    if (this.owed && (room.run.n !== this.owed.n || room.table.some((t) => t.id === net.id))) this.owed = null; // it has got there
    if (was) this.news(was, room);
    if (this.shut) return; // home() looks at it then
    if (first) return this.lobby();
    const { back } = this; this.back = false; if (back && game.state === 'brief' && !this.asking && room.run.n > was.run.n && was.people.find((p) => p.id === net.id)?.ready) return this.drop(room.run.n); // they went while we were off the line, and we had said that we were ready
    if (game.state === 'brief' && !this.want && !same(room.hill, this.stands)) game.brief(this.level); else this.refresh();
    this.vouch();
  }
  meet(p, up = !this.shut) {
    let r = this.riders.get(p.id); const { others } = this.game; if (!r) this.riders.set(p.id, r = { id: p.id, key: 'friend-' + p.id, track: new Track(), run: 0, person: p, who: null });
    if (!up) { r.person = p; return; } // setWorld() makes their picture, once there is something to make it with
    if (!r.who || !others.list.includes(r.who)) { r.who = others.add({ id: r.key, outfit: clothes(p.look), name: p.name, colour: COLOURS[p.slot], solid: false }); r.who.shown = false; r.who.faint = 1; } else if (r.person.look !== p.look) r.who.dress(clothes(p.look));
    if (r.person.name !== p.name) r.who.call(p.name); r.person = p; if (!p.here) r.track.heard = Math.min(r.track.heard, performance.now() - FADE);
  }
  // A word about whoever comes, goes or gets down, for those who are riding: in the lobby it is all there to see. A page in the background loses
  // its line every other minute, because browsers let it do next to nothing: that is only news about somebody who was riding.
  news(was, room) {
    const { game: { ui }, net } = this, say = (text) => { if (this.game.state === 'run' || this.game.state === 'results') ui.note(text); };
    for (const p of room.people) { if (p.id === net.id) continue; const o = was.people.find((q) => q.id === p.id); if (!o) { say(`${p.name} is here`); ui.sound('ready'); } else if (o.here && !p.here && o.on) { this.riders.get(p.id).missed = true; say(`${p.name} has lost the connection`); } else if (!o.here && p.here && this.riders.get(p.id).missed) { this.riders.get(p.id).missed = false; say(`${p.name} is back`); } }
    for (const o of was.people) if (!room.people.some((p) => p.id === o.id)) say(`${o.name} has left`);
    for (const t of room.table) if (t.id !== net.id && !was.table.some((q) => q.id === t.id) && room.run.n === was.run.n) say(`${t.name} is down: ${String(t.score).replace(/\B(?=(\d{3})+$)/g, ',')}`);
    if (room.host === net.id && was.host !== net.id) say('Now you pick the levels');
  }
  go({ n, at }) {
    this.called = { n, at }; const { game } = this; if (game.state === 'run' && game.over) game.bank(); // over the line, but not at the results yet: that run counts all the same
    if (this.shut) return; // they can go after the others from the room
    if (this.riding) return this.game.ui.note('The others are starting again'); // nobody is pulled off the hill: they can go after them later
    this.drop(n);
  }
  state(D) { const { who, run } = headOf(D), r = this.riders.get(who); if (!r) return; if (r.run !== run) { r.run = run; r.track.clear(); } r.track.take(D, performance.now()); }
  // Do we stand on the same mountain? Once for each, as soon as it is up.
  vouch() {
    const { game, room } = this; if (!this.on || !this.net.live || !game.ready || this.want || this.vouched === `${room.code} ${this.net.id} ${room.hill.n}` || !same(room.hill, this.stands)) return;
    this.vouched = `${room.code} ${this.net.id} ${room.hill.n}`; if (this.known?.world !== game.world || this.known.light !== room.hill.light) this.known = { world: game.world, light: room.hill.light, print: printOf(game.world, room.hill.level, room.hill.light) };
    this.net.text({ t: 'print', n: room.hill.n, p: this.known.print });
  }

  // ---- Where we are ---------------------------------------------------------------------------------------------------------------------
  // After loading, the first time and after the picture was rebuilt: back to the others, or to the title and, with a link in hand, to the door.
  home() { const { ended } = this; if (ended) { this.ended = null; this.game.title(); return this.over(ended); } if (this.on) return this.lobby(); this.game.title(); if (this.invited == null) return; const code = cleanCode(this.invited); this.invited = null; this.ask(code, code ? undefined : 'none'); } // a link that was cut off on the way says so, and does not open another room
  lobby() { if (this.n && this.net.live) this.net.text({ t: 'off' }); this.n = this.start = 0; this.owed = null; this.asking = false; this.game.brief(this.level); }
  // The picture is gone, and with it the ride: the others hear of it at once, and not when there is a new one.
  off() { if (this.n && this.net?.live) this.net.text({ t: 'off' }); this.n = this.start = 0; this.owed = null; }
  // The game has stopped for good, and nothing that comes over the line may wake it. The place in the room is kept for a page that is loaded again.
  stop() { clearTimeout(this.later); this.net?.stop(); this.n = this.start = 0; this.want = this.owed = this.ended = null; }
  // Instead of the title or the briefing. True if there was something to show.
  show() {
    this.mind(); if (this.asking) return true; if (!this.on) return false; // the door stays open while a mountain goes up behind it
    this.game.ui.lobby.room(this.view()); this.vouch(); return true;
  }
  // The riders of company.js stay at home while friends are here.
  mind() { const { game } = this, alone = !this.on; if (alone !== (this.alone ?? true) && game.world && game.on) { this.alone = alone; game.company.setWorld(game.world, game.on); } }
  refresh() { const { game } = this; if (game.state === 'brief' && this.on && !this.asking) game.ui.lobby.room(this.view()); else if (game.state === 'results') { const b = this.board(), [r, all] = game.told; game.ui.lobby.table(b); if (!b) game.ui._onward(r, all.goals, all.next, all.level); } } // the room is gone: the buttons of somebody alone
  view() {
    const { game, room, net } = this, { level } = game, late = room.run.n > 0 && room.run.hill === room.hill.n && room.people.some((p) => p.on === room.run.n && p.here && p.id !== net.id);
    return { room, me: net.id, host: this.host, live: net.live, link: linkTo(net.code), level: game.card(level), light: game.condition.id, lights: CONDITIONS, mountain: game.mountainOf(game.seed), seed: game.seed, up: game.ready, eager: game.eager, late, colours: COLOURS };
  }
  // Who came down how, best first. Whoever is still up there is on it too.
  board() {
    if (!this.told && !this.n) return null; const room = this.room || this.told; if (!room || !this.n) return null;
    const rows = room.run.n === this.n ? room.table.slice() : [], { me, owed } = this; if (owed && me && room.run.n === this.n && !rows.some((r) => r.id === me.id)) rows.push({ ...owed, id: me.id, slot: me.slot, name: me.name }); // the room has not heard of it yet
    const fast = Math.min(...rows.map((r) => r.time)); rows.sort((a, b) => b.score - a.score);
    return { rows: rows.map((r) => ({ ...r, first: r.time === fast && rows.length > 1, you: r.id === this.net.id })), still: room.people.filter((p) => p.here && p.on === this.n && p.id !== this.net.id), host: this.host, on: this.on, live: !!this.net?.live, colours: COLOURS, judged: !!this.game.level.judged };
  }

  // ---- A run ------------------------------------------------------------------------------------------------------------------------------
  drop(n) {
    const { game } = this, { level } = this; this.start = n; this.owed = null; clearTimeout(this.later); this.want = null;
    if (game.state === 'fitting') game.leave(); // straight out of the wardrobe, in what was kept
    game.choose(level); if (game.ready && !game.busy) game.drop(); else { if (game.state !== 'brief') game.brief(level); game.eager = true; this.refresh(); }
  }
  // Game.drop is setting us at the gate. True if the start is still to be counted down.
  gate() {
    if (!this.on) { this.mind(); this.n = 0; return false; } const { run, hill } = this.room, now = run.hill === hill.n && same(hill, this.stands) ? run.n : 0; // the run that the others are on, if it is down this mountain
    this.n = this.start || now || this.n; this.start = 0; this.owed = null; this.end = 0; this.at0 = this.called?.n === this.n ? this.called.at : 0; this.sent = 0; // starting over while it is counted down is no head start
    this.net.text({ t: 'on', n: this.n }); for (const r of this.riders.values()) if (r.who) r.who.faint = 1; return this.at0 > performance.now();
  }
  // Seconds to the start.
  left() { return Math.max(0, (this.at0 - performance.now()) / 1000); }
  down(r) { if (!this.n || !this.on) return; this.end = performance.now(); this.owed = { t: 'down', n: this.n, score: r.score, time: r.time, marks: r.marks ? r.marks.total : null }; this.net.text(this.owed); } // owed until the room has it on its table: a line can be dead and not know

  setWorld() { this.alone = !this.on; for (const r of this.riders.values()) this.meet(r.person, true); } // the riders of an earlier picture went with it. company.js has just looked for itself
  reset() { for (const r of this.riders.values()) if (r.who) r.who.faint = 1; }
  // Once a frame on the hill: everybody to where they are by now.
  step(dt, R, game) {
    this.spent += dt;
    if (!this.riders.size) return; const now = performance.now(), ms = Math.min(now - this.last, 1000); this.last = now; this.out.length = 0;
    const here = this.n > 0 && game.state === 'run';
    for (const r of this.riders.values()) {
      const { who, track } = r; if (!who) continue;
      if (!here || r.run !== (this.n & 255) || !track.step(now, ms)) { who.shown = false; who.faint = 1; r.were = false; if (game.state === 'run') game.ui.lobby.dot(r.key, null); continue; }
      if (track.cut || !r.were) { who.posed = false; if (who.path) game.trails.forget(who.path); if (who.snow) who.snow.started = false; }
      track.pour(who.R, game.world); r.were = true;
      who.faint = sat(who.faint + (track.quiet(now) > FADE ? 1 : -1) * ms / 1000 / FADING); who.shown = who.faint < 1; if (who.shown && who.faint < 0.6) this.out.push(who.R); game.ui.lobby.dot(r.key, who.shown ? -who.R.pos[2] : null, COLOURS[r.person.slot]);
    }
  }
  // Every frame, whatever is on the page: say how we ride.
  tell(now = performance.now()) {
    const { game, net } = this; if (!this.n || !net.live) return; const down = game.state === 'results' || (game.state === 'fitting' && game.from === 'results'); if (game.state !== 'run' && !down) return; // paused, or not on the hill: to the others we fade away
    const R = game.ride.state, busy = !down && (R.speed > 0.15 || R.mode === 'crash' || R.mode === 'air' || R.wave > 0 || R.cheer > 0 || (R.yay >= 0 && R.yay < 9) || (R.rest && R.restT < 2.5)), since = now - this.sent;
    if (since < (busy ? OFTEN : SELDOM) - 4 || (down && now - this.end > LINGER)) return;
    if (down) R.t += Math.min(since, 1000) / 1000; // our own picture shows the ride again by now, but down there we are still standing
    const rate = since < 1500 ? Math.min(this.spent * 1000 / since, 1) : 1; this.spent = 0; // a slow device rides slower than the clock: say so, for the guess at what comes next
    if (net.ride(R, this.n, rate)) this.sent = since < 2 * OFTEN && busy ? this.sent + OFTEN : now;
  }
}
const same = (a, b) => a.level === b.level && a.seed === b.seed && a.light === b.light;
