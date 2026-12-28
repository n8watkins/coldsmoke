// The boards of riding together: the door, where one says what to be called, and the room, with who is there and where it goes. Also the count
// of three, the dots of the others on the map and the table at the bottom. What the presses mean is for together.js; the signs are the ones of hud.js.
// Names come from other people. They only ever get onto a board as text.
import { h, picture, flag, num, clock, codeSvg, viewOf, GRADE, key } from './plates.js';
import { LETTERS, MOST, NAME, cleanName, cleanCode } from './wire.js';
import { anyName, reopens } from './net.js';
import { says } from './talk.js';

const WHY = {
  full: `That room is full: ${MOST} are in it. Try again in a while, or make a new one.`, none: 'There is no room with that code. Look at it once more.', over: 'That room has closed. You can make a new one.',
  old: 'This page is older than the one your friends have. Load it again.', dead: 'No way through to the room. Try once more in a moment.',
  taken: 'You are in that room in another window.', fast: 'That was a bit much at once. Wait a few minutes, then try again.', bad: 'The room let go of you. Come in again.',
  get day() { return `The rooms are used up for today: there is a limit for everybody together. They open again at ${reopens()}.`; },
};
const PLACES = 4, CROWD = 12;         // rows in a small room, taken or free, and names on the board at the bottom
const missing = (n) => `${n > 1 ? n : 'One'} still riding would miss the start`; // nobody is pulled off the hill for it
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const west = '<svg viewBox="0 0 10 10" aria-hidden="true"><path fill="currentColor" d="M7.5 0 2 5l5.5 5z"/></svg>', east = '<svg viewBox="0 0 10 10" aria-hidden="true"><path fill="currentColor" d="M2.5 0 8 5l-5.5 5z"/></svg>';

export class Lobby {
  constructor(ui) { this.ui = ui; this.code = ''; this.typed = false; this.dots = new Map(); this.off = new Set(); this.at = -1; }

  // Called while the signpost is built, with its tools.
  sheets({ mark, button, go, learn, cut, names }) {
    this.names = names;
    const { ui } = this, L = ui.letters, send = (name, value, sound = 'click') => () => { ui.sound(sound); ui.fn(name, value); }, small = (text, onclick) => button('', text, onclick);
    this.doors = [0, 1].map(() => small('Ride together', send('together'))); for (const b of this.doors) { b.hidden = true; b.classList.add('mates'); }

    // The door.
    this.why = h('p', 'board red small', { role: 'alert', hidden: true }); this.hello = h('p', 'board snow small');
    this.name = h('input', 'let', { type: 'text', maxLength: NAME, autocomplete: 'off', spellcheck: false, 'aria-label': 'Your name', enterKeyHint: 'go' });
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.code) { e.preventDefault(); this._enter(); } }); // the keyboard on the screen of an Android phone does not say which key it was, and input.js goes by that
    this.name.setAttribute('autocapitalize', 'words'); this.name.setAttribute('data-1p-ignore', '');
    const namer = h('div', 'board field', h('label', '', h('span', '', 'What should we call you?'), this.name), small('Another name', () => { ui.sound('click'); const was = this.name.value; do this.name.value = anyName(); while (this.name.value === was); }));
    this.codeIn = h('input', 'let', { type: 'text', maxLength: 8, autocomplete: 'off', spellcheck: false, inputMode: 'none', 'aria-label': 'Code of the room', oninput: () => this._typed() }); // none: its letters are on the board below, and a keyboard would cover them
    this.pad = h('div', 'letters', { role: 'group', 'aria-label': 'Letters' }, ...[...LETTERS].map((l) => h('button', '', { type: 'button', onclick: () => { ui.sound('hover'); if (this.codeIn.value.length < 4) this.codeIn.value += l; this._typed(); } }, l)),
      h('button', 'rub', { type: 'button', 'aria-label': 'Rub out', onclick: () => { ui.sound('back'); this.codeIn.value = this.codeIn.value.slice(0, -1); this._typed(); } }, picture(west)));
    this.coder = h('div', 'board field code-field', h('label', '', h('span', '', 'Code of the room'), this.codeIn), this.pad);
    this.enter = go('Make a room', () => this._enter()); this.enterText = this.enter.firstChild; this.enterWidth = () => ui.column() - 24;
    this.other = small('', () => this._other());
    this.door = h('section', 'sheet door', { 'aria-label': 'Ride together' }, mark('h2', 'mark', 'Ride together', cut(64, 46), { max: 112 }), this.hello, this.why, namer, this.coder, this.enter, h('div', 'row more', this.other, small('Not now', send('unask', undefined, 'back'))));

    // The room. Whoever made it goes through the levels with the two arrows; everybody else sees where it is going.
    this.sign = h('span'); this.number = new Text(); this.title = h('span', 'let'); this.about = new Text();
    const turn = (way, svg, label) => h('button', 'turn', { type: 'button', 'aria-label': label, onclick: send('hill', way) }, picture(svg)); this.turns = [turn(-1, west, 'Level before'), turn(1, east, 'Next level')];
    this.plate = h('h2', 'board plate', this.turns[0], h('span', 'code', this.sign, h('b', '', this.number)), h('span', 'what', this.title, h('span', 'about', this.about)), this.turns[1]);
    this.peak = h('span', 'let'); this.fresh = small('New mountain', send('reroll', 'title')); this.lights = h('div', 'tiles', { role: 'radiogroup', 'aria-label': 'Light' });
    this.wild = h('div', 'wild', h('div', 'row', h('p', 'board snow name', this.peak), this.fresh), this.lights);
    this.codeText = h('b', 'let'); this.link = h('input', '', { type: 'text', readOnly: true, 'aria-label': 'Link to this room', hidden: true });
    this.invite = h('button', 'board small yellow', { type: 'button', onclick: () => this._send() });
    this.many = new Text('Room'); this.ways = h('div', 'ways', { role: 'radiogroup', 'aria-label': 'How it starts' }, ...[['Start together', false], ['Open mountain', true]].map(([text, on]) => h('button', 'board small', { type: 'button', role: 'radio', value: String(on), onclick: send('open', on) }, text)));
    this.card = h('div', 'board snow room', h('span', '', this.many), this.codeText, this.invite, this.link);
    this.people = h('ul', 'people', { 'aria-label': 'Who is here', tabIndex: -1, onscroll: () => this._long() }); this.rows = [];
    this.odd = h('p', 'board red small', { hidden: true }, 'Somebody here has another version of the game, so you may see them ride through trees. Load this page again. If that changes nothing, theirs is the older one.');
    this.mainText = h('span', 'let'); this.mainNote = new Text(); this.mainKey = h('span', 'cap');
    this.main = h('button', 'finger go drop', { type: 'button', onclick: () => this.press() }, h('i'), h('span', 'word', this.mainText, h('span', 'under', this.mainNote)), this.mainKey);
    this.follow = small('Go after them', send('join', undefined, 'start'));
    this.hall = h('section', 'sheet hall', { 'aria-label': 'Your room' }, this.plate, this.wild, this.card, this.ways, ui.talk.row(), this.people, this.odd, this.main,
      h('div', 'row more four', small('Leave', send('quit', undefined, 'back')), this.follow, learn('Moves'), ui.dressing(), small('Settings', (e) => ui._settings(e))));

    for (const el of [this.why, this.coder, this.odd, this.ways]) this._out(el, true);
    this.push = h('div', 'board'); this.waits = h('div', 'coach waits', { hidden: true }, this.push);
    this.table_ = h('div', 'board mates-table', { hidden: true }); this.counter = h('div', 'count let', { hidden: true, 'aria-live': 'assertive' });
    return { door: this.door, hall: this.hall };
  }
  // There are rooms where this page comes from.
  offer(on) { for (const b of this.doors) b.hidden = !on; }
  // Raising a sheet puts up every board on it, but for the ones in `off`.
  _out(el, off) { el.hidden = off; if (off) this.off.add(el); else this.off.delete(el); }
  get mine() { return this.ui.screen === 'door' || this.ui.screen === 'hall'; }

  // What the boards leave free, for whoever rides behind them.
  opening({ upright, band, under, over, past }) {
    const { ui } = this, seen = (...els) => els.filter((e) => e.getClientRects().length), low = (...els) => Math.max(...seen(...els).map(under)), { height } = ui;
    if (ui.screen === 'door') return upright ? band(0, low(this.hello, this.why, this.coder, this.name.closest('.field')), over(this.enter)) : band(this.typed && ui.form === 'short' ? 0 : past(this.enter), 0, height);
    return upright ? band(0, under(this.plate), over(seen(this.wild, this.card)[0])) : ui.form === 'short' ? band(past(this.main), low(this.people), height) : band(past(this.main), 0, height);
  }

  // ---- The door ---------------------------------------------------------------------------------------------------------------------------
  ask({ name, code, why }) {
    const { ui } = this, first = ui.screen !== 'door' || ui.aside; this.busy = false; this.old = why === 'old';
    if (first && !(why && this.name.value)) this.name.value = name; if (code || !why) { this.code = code; this.typed = false; }
    this._out(this.why, !why); this.why.textContent = WHY[why] || WHY.dead; this._door();
    if (first) { ui._clear(); ui.screen = 'door'; ui._raise('door'); }
    // With a keyboard one can type at once, over the name that is there. On a phone nothing jumps up before it is asked for.
    const start = why === 'none' && this.typed ? this.codeIn : ui.input.device === 'keyboard' && !why ? this.name : this.enter; ui._menu(ui.sign, start); if (start !== this.enter) start.select();
  }
  _door() {
    const { ui, code, typed } = this; this.hello.textContent = code ? `You are invited to room ${code}.` : typed ? 'Your friend sees the code in their room.' : `Up to ${MOST} people on one mountain, each on their own screen.`;
    this._out(this.coder, !typed); if (typed && !this.codeIn.value) this._typed(); this.other.textContent = typed || code ? 'Make a new room' : 'I have a code'; this.other.hidden = this.busy;
    ui.letters.paint(this.enterText, this.busy ? 'One moment' : this.old ? 'Load it again' : code || typed ? 'Join' : 'Make a room', this.enterWidth, () => (ui.form === 'short' ? 40 : 54), { max: 128 }); flag(this.enter, 'busy', this.busy); if (ui.screen === 'door') ui._settle();
  }
  // Another way in: from the invitation or the code to a room of one's own, and from there to the code.
  _other() { const { ui } = this; ui.sound('click'); this.typed = !this.typed && !this.code; this.code = this.codeIn.value = ''; this._out(this.why, true); this._door(); if (this.typed && ui.input.device === 'keyboard') this.codeIn.focus({ preventScroll: true }); }
  _typed() { const s = [...this.codeIn.value.toUpperCase()].filter((l) => LETTERS.includes(l)).join('').slice(0, 4); if (this.codeIn.value !== s) this.codeIn.value = s; this.codeIn.placeholder = '····'; }
  _enter() {
    const { ui } = this; if (this.busy) return; if (this.old) return location.reload();
    const code = this.typed ? cleanCode(this.codeIn.value) : this.code; if (this.typed && !code) { this._out(this.why, false); this.why.textContent = 'The code has four letters or numbers.'; ui.sound('back'); this.codeIn.focus({ preventScroll: true }); return ui._settle(); }
    ui.sound('click'); ui.fn('enter', { name: cleanName(this.name.value), code });
  }
  wait() { this.busy = true; this._out(this.why, true); this._door(); if (this.name === document.activeElement || this.codeIn === document.activeElement) this.enter.focus({ preventScroll: true }); }

  // ---- The room ---------------------------------------------------------------------------------------------------------------------------
  room(v) {
    const { ui } = this, L = ui.letters, { room, level, host } = v, first = ui.screen !== 'hall', free = !level.light, me = room.people.find((p) => p.id === v.me), short = () => ui.form === 'short', wide = () => ui.broad(true);
    this.view = v; ui.level = level;
    for (const t of this.turns) t.hidden = !host;
    if (this.on !== `${level.id} ${host}` || first) { this.on = `${level.id} ${host}`; this.sign.innerHTML = codeSvg(level.grade); this.number.data = level.n; this.about.data = `${GRADE[level.grade]}. ${level.about}`; L.paint(this.title, level.name, () => (short() ? 420 : wide()) - (host ? 232 : 112), () => (short() ? 34 : 46), { max: 112 }); }
    this._out(this.wild, !free);
    if (free) {
      L.paint(this.peak, v.mountain, () => (short() ? 420 : wide()) - (host ? 190 : 44), () => (short() ? 24 : 28), { max: 116 }); this.fresh.hidden = !host;
      if (!this.lights.children.length) this.lights.append(...v.lights.map((c) => h('button', 'tile', { type: 'button', role: 'radio', value: c.id, onclick: () => { ui.sound('click'); ui.fn('condition', c.id); } }, picture(viewOf(c.id)), h('span', '', this.names[c.id]))));
      for (const t of this.lights.children) { t.setAttribute('aria-checked', t.value === v.light); t.hidden = !host && t.value !== v.light; t.disabled = !host; }
    }
    if (this.codeText.textContent !== room.code) { L.paint(this.codeText, room.code, () => 150, () => (short() ? 34 : 44), { max: 110 }); this.link.hidden = true; }
    this.link.value = v.link; this.invite.textContent = this.share() ? 'Send link' : 'Copy link';
    this._out(this.ways, !host); for (const t of this.ways.children) t.setAttribute('aria-checked', t.value === String(!!room.open));
    this._people(v);
    this._out(this.odd, !room.people.some((p) => p.odd && p.here));
    // The one thing to do now.
    const boss = room.people.find((p) => p.id === room.host), here = room.people.filter((p) => p.here && p.id !== room.host), ready = here.filter((p) => p.ready).length, riding = room.people.filter((p) => p.on && p.here && p.id !== v.me).length;
    const [text, note, name, value] = !v.live ? ['One moment', 'Lost the connection. Trying again', null] : v.eager ? ['Dropping in', v.up ? 'Here we go' : 'As soon as the mountain is up', null]
      : room.open ? ['Drop in', riding ? `${riding} on the mountain right now` : 'Whenever you like', 'join']
      : host ? ['Go', !here.length ? 'Alone for now. Friends can join later' : v.late ? missing(riding) : ready === here.length ? 'Everybody is ready' : `${ready} of ${here.length} ready`, 'go']
      : v.late ? ['Drop in', 'The others are on the way down', 'join'] : me?.ready ? ['Ready', `Waiting for ${boss?.name || 'the others'}`, 'ready', false] : ["I'm ready", `${boss?.name || 'Somebody'} says when`, 'ready', true];
    this.does = name && (() => { ui.sound(name === 'go' || name === 'join' ? 'start' : 'click'); ui.fn(name, value); });
    this.follow.hidden = !(host && v.late); flag(this.main, 'wait', !v.up && (v.eager || !host)); flag(this.main, 'eager', v.eager); flag(this.main, 'idle', name === 'ready' && value === false); if (v.up) this.main.style.setProperty('--p', 1);
    const tight = () => (ui.input.device === 'touch' ? 74 : 150); L.paint(this.mainText, text, () => (short() ? 420 : wide()) - tight(), () => (short() ? 38 : 46), { max: 118 }); this.mainNote.data = note;
    if (this.signed !== ui.input.device) this.mainKey.replaceChildren(...{ keyboard: [key('Enter')], gamepad: [h('kbd', 'round', 'A')], touch: [] }[this.signed = ui.input.device]); // a sign made anew under the mouse takes the click with it
    if (first && ui.aside && this.mine) return; if (!first) return ui.aside ? undefined : ui._settle();
    ui._clear(); ui.screen = 'hall'; ui._raise('hall'); ui._menu(ui.sign, host && !here.length ? this.invite : this.main); ui._deaf(400);
  }
  // Who is here: with a few of them a row each and the places that are free, with many a list in two columns to scroll through, the host and
  // oneself on top. Only what has changed is touched: in a big room there is news five times a second.
  _people({ me, colours, room }) {
    const { rows, people: el, ui } = this, order = (p) => (p.id === room.host ? -2 : p.id === me ? -1 : p.slot), list = room.people.length > PLACES ? [...room.people].sort((a, b) => order(a) - order(b)) : [...room.people].sort((a, b) => a.slot - b.slot), many = list.length > PLACES, need = Math.max(list.length, PLACES), own = room.people.find((p) => p.id === me)?.voice;
    this.fresher = true; if (this.crowd !== many) { this.crowd = many; flag(el, 'many', many); el.tabIndex = many ? 0 : -1; } const n = many ? `${list.filter((p) => p.here).length} here` : 'Room'; if (this.many.data !== n) this.many.data = n;
    while (rows.length < need) { const name = h('span', 'who'), note = h('b'), li = h('li', 'board', h('i'), name, ...says(), note); el.append(li); rows.push({ el: li, name, note, was: '' }); }
    rows.forEach((r, i) => {
      const p = list[i], mine = p?.id === me, boss = p?.id === room.host, is = !p ? (i < need ? 'free' : 'none') : p.here ? 'here' : 'away', ready = !!p?.ready && p.here && !boss && !room.open;
      const note = !p ? '' : many ? (!p.here ? 'Away' : p.on ? 'Riding' : boss ? 'Host' : ready ? 'Ready' : mine ? 'You' : '') : !p.here ? 'Lost the connection' : p.on ? 'On the mountain' : boss ? (mine ? 'You pick the level' : 'Picks the level') : ready ? 'Ready' : mine ? 'You' : room.open ? 'Not riding' : 'Not ready yet';
      const name = p ? p.name : i === 1 && list.length === 1 ? 'Waiting for friends' : 'Free place', dot = p ? (mine ? 'var(--yellow)' : colours[p.slot]) : 'transparent', talks = !!p?.here && p.voice > 0 && (mine || !own || (p.voice & own) > 0), now = /* with ours on, those we share one with */ [is, ready, note, name, dot, talks, p?.id].join(); if (now === r.was) return; r.was = now;
      r.el.hidden = is === 'none'; r.el.dataset.is = is; r.el.style.setProperty('--dot', dot); r.name.textContent = name; r.note.textContent = note; flag(r.el, 'ready', ready); flag(r.el, 'voice', talks); r.el.who = p?.id;
    });
    this.mouths(ui.talk.v); this._long();
  }
  // It goes on below, or above: the edge fades there.
  _long() { const { people: el, ui } = this; for (const [name, way] of [['more', 1], ['less', -1]]) flag(el, name, !!this.crowd && ui._scrolls(el, way)); }
  // Whoever is talking right now, wherever their name stands: in the room and on the table at the bottom. v: see talk.js.
  mouths(v) {
    const now = new Set(v?.on ? v.people.filter((p) => p.talks && !p.shut).map((p) => p.id) : []); if (v?.talking && !v.late) now.add(v.me); const is = [...now].join();
    if (is === this.loud && !this.fresher) return; this.loud = is; this.fresher = false; for (const el of [...this.rows.map((r) => r.el), ...this.table_.querySelectorAll('dl > div')]) {
      const on = now.has(el.who), word = on ? 'Talking' : 'voice' in el.dataset ? 'Voice on' : '', aloud = el.querySelector('.aloud'); flag(el, 'talks', on); if (aloud.textContent !== word) aloud.textContent = word;
    }
    // Of a crowd only the best have a row on the table. The rest are named in its last line.
    const foot = this.table_.querySelector('.fast span'), rows = foot && [...this.table_.querySelectorAll('dl > div')].map((e) => e.who), far = foot && v?.on ? v.people.filter((p) => now.has(p.id) && !rows.includes(p.id)) : [];
    if (foot) { foot.was ??= foot.textContent; const s = far.length ? `Talking: ${far.map((p) => p.name).join(', ')}` : foot.was; if (foot.textContent !== s) foot.textContent = s; }
  }
  press() { this.does?.(); }
  // The mountain goes up behind the boards. True when they are showing, so that no loading picture is put in front of them.
  raising(p) { if (this.ui.screen === 'hall') this.main.style.setProperty('--p', p); return this.mine; }

  share() { return this.ui.input.device === 'touch' && !!navigator.share; }
  async _send() {
    const { ui, view } = this; ui.sound('click');
    if (this.share()) { try { await navigator.share({ title: 'Coldsmoke', text: `Ride with me on Coldsmoke. Room ${view.room.code}`, url: view.link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(view.link); this.invite.textContent = 'Copied'; ui.note('Link copied. Send it to a friend'); clearTimeout(this.said); this.said = setTimeout(() => { this.invite.textContent = this.share() ? 'Send link' : 'Copy link'; }, 2200); } catch { this.link.hidden = false; this.link.focus(); this.link.select(); ui._settle(); } // no clipboard here: there it is, to be copied by hand
  }

  // ---- On the hill ------------------------------------------------------------------------------------------------------------------------
  // Three, two, one. `s` is how long it still is.
  count(s) {
    const { ui, counter } = this; if (s === Infinity) return this._waits(true); if (this.waiting) { this._waits(false); if (s <= 0) return; }
    const n = Math.ceil(s); if (n === this.at) return; this.at = n; if (!counter.isConnected) ui.rideHud.el.append(counter);
    counter.hidden = false; counter.textContent = n > 0 ? String(Math.min(n, 3)) : 'Go'; ui.sound(n > 0 ? 'hover' : 'start');
    const [big, small] = calm.matches ? ['none', 'none'] : ['scale(1.5)', 'scale(.9)'], a = counter.animate([{ opacity: 0, transform: big }, { opacity: 1, transform: 'none', offset: 0.18 }, { opacity: 1, transform: 'none', offset: 0.7 }, { opacity: 0, transform: small }], { duration: n > 0 ? 960 : 800, fill: 'forwards' });
    if (n <= 0) a.onfinish = () => { counter.hidden = true; this.at = -1; };
  }
  uncount() { this.at = -1; this.counter.hidden = true; this._waits(false); }
  // On an open mountain: up at the gate until one pushes off.
  _waits(on) {
    const { ui, waits } = this, { device } = ui.input; if (on === !!this.waiting && (!on || this.waiting === device)) return; this.waiting = on && device; waits.hidden = !on; if (!on) return;
    this.push.replaceChildren(h('p', '', ...ui.words(device === 'touch' ? 'Tap {jump} to drop in' : '{jump} Drop in').map((w) => (typeof w === 'string' ? h('span', '', w.trim()) : w))), h('small', '', 'Whenever you like')); if (!waits.isConnected) ui.rideHud.el.append(waits);
  }
  // Where somebody else is on the little map. With no `d` they are not on it.
  dot(id, d, colour) {
    const hud = this.ui.rideHud; let el = this.dots.get(id); if (d == null) { if (el && !el.hidden) el.hidden = true; return; }
    if (!el) { this.dots.set(id, el = h('i', 'mate')); el.x = -99; } if (el.colour !== colour) el.style.setProperty('--dot', el.colour = colour);
    if (!hud.heightAt) return; if (el.parentNode !== hud.map) { hud.map.insertBefore(el, hud.dot); el.x = -99; } if (el.hidden) el.hidden = false;
    const x = Math.min(Math.max(d / hud.span, 0), 1) * 100; if (Math.abs(x - el.x) < 0.12) return; el.x = x; el.style.transform = `translate(${x.toFixed(2)}%, ${(hud.heightAt(d) / 92 * 100).toFixed(2)}%)`;
  }

  // ---- At the bottom ------------------------------------------------------------------------------------------------------------------------
  // `b` as Together.board() has it, or null after a run on one's own.
  table(b) {
    const { ui, table_: el } = this; el.hidden = !b || !(b.rows.length + b.still.length || b.gone); if (!b) return; if (el.parentNode !== ui.tally) ui.tally.prepend(el);
    const dot = (p, you) => { const i = h('i'); i.style.setProperty('--dot', you ? 'var(--yellow)' : b.colours[p.slot]); return i; }, multi = b.rows.length > 1;
    const mine = b.rows.findIndex((r) => r.you), top = b.rows.length <= CROWD ? b.rows : [...b.rows.slice(0, CROWD - (mine >= CROWD)), ...(mine >= CROWD ? [b.rows[mine]] : [])], left = b.rows.length - top.length, crowd = b.still.length > PLACES, still = crowd || b.gone ? [] : b.still; // of a crowd the best, and oneself
    flag(el, 'many', b.rows.length > 9); el.replaceChildren(h('p', '', h('span', '', 'Your room'), h('span', '', multi ? 'Most points first' : '')), h('dl', '', ...top.map((r) => {
      const row = h('div', '', h('dt', '', h('b', '', String(r.place)), dot(r, r.you), h('span', 'who', r.name), ...says()), h('dd', '', h('b', '', num(r.score)), b.judged && r.marks != null ? h('span', '', `${r.marks} marks`) : null, h('span', r.first ? 'first' : '', clock(r.time)))); flag(row, 'you', r.you); row.who = r.id; return row;
    }), ...still.map((p) => { const row = h('div', '', h('dt', '', h('b', '', ''), dot(p, false), h('span', 'who', p.name), ...says()), h('dd', '', h('span', '', 'Still riding'))); flag(row, 'still', true); row.who = p.id; return row; })),
    ...(b.gone ? [h('p', 'fast', b.moved ? 'The room has gone on to another mountain' : 'The others have started again, so this run is not on the table')]
      : multi || crowd ? [h('p', 'fast', h('span', '', multi ? `Fastest: ${b.quick.name}, ${clock(b.quick.time)}` : ''), h('span', '', [left && `${left} more`, crowd && `${b.still.length} still riding`].filter(Boolean).join(', ')))] : []));
    this.fresher = true; this.mouths(ui.talk.v); if (b.on) this._onward(b); ui._more();
  }
  _onward(b) {
    const { ui } = this, L = ui.letters, [text, note] = b.open ? ['Again', b.moved ? `The room is on ${b.moved} now` : 'Straight back up to the gate'] : b.host ? ['Again', b.still.length ? missing(b.still.length) : 'The same run, all together'] : ['Ready again', 'Back to your room'];
    L.paint(ui.onwardText, text, () => ui.wing(ui.broad(true)) - (ui.input.device === 'touch' ? 74 : 150), () => (ui.form === 'short' ? 40 : 46), { max: 118 }); ui.onwardNote.data = note;
    ui.onward.onclick = () => { ui.sound(b.host || b.open ? 'start' : 'click'); ui.fn('again'); };
    const way = this.others ||= h('button', 'board small', { type: 'button', onclick: () => { ui.sound('back'); ui.fn('lobby'); } }), says = b.host ? 'Another level' : 'Back to the room'; if (way.textContent !== says) way.textContent = says;
    if (way.parentNode !== ui.others) ui.others.replaceChildren(way, ui.dressing(), ui.talk.below); // once, and then they stay: somebody may be holding the button to talk with when the host changes
  }
}
