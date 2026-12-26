// The boards of riding together: the door, where one says what to be called, and the room, with who is there and where it goes. Also the count
// of three, the dots of the others on the map and the table at the bottom. What the presses mean is for together.js; the signs are the ones of hud.js.
// Names come from other people. They only ever get onto a board as text.
import { h, picture, flag, num, clock, codeSvg, viewOf, GRADE, key } from './plates.js';
import { LETTERS, MOST, NAME, cleanName, cleanCode } from './wire.js';
import { anyName } from './net.js';

const WHY = {
  full: 'That room is full. Four can ride together.', none: 'There is no room with that code. Look at it once more.', over: 'That room has closed. You can make a new one.',
  old: 'This page is older than the one your friends have. Load it again.', day: 'That was a lot of riding for one day. Rooms open again tomorrow.', dead: 'No way through to the room. Try once more in a moment.',
  taken: 'You are in that room in another window.', fast: 'That was a bit much at once. Wait a few minutes, then try again.', bad: 'The room let go of you. Come in again.',
};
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
    this.card = h('div', 'board snow room', h('span', '', 'Room'), this.codeText, this.invite, this.link);
    this.people = h('ul', 'people', { 'aria-label': 'Who is here' }); this.rows = Array.from({ length: MOST }, () => { const dot = h('i'), name = h('span', 'who'), note = h('b'), el = h('li', 'board', dot, name, note); this.people.append(el); return { el, dot, name, note }; });
    this.odd = h('p', 'board red small', { hidden: true }, 'Somebody here has another version of the game, so you may see them ride through trees. Loading both pages again helps.');
    this.mainText = h('span', 'let'); this.mainNote = new Text(); this.mainKey = h('span', 'cap');
    this.main = h('button', 'finger go drop', { type: 'button', onclick: () => this.press() }, h('i'), h('span', 'word', this.mainText, h('span', 'under', this.mainNote)), this.mainKey);
    this.follow = small('Go after them', send('join', undefined, 'start'));
    this.hall = h('section', 'sheet hall', { 'aria-label': 'Your room' }, this.plate, this.wild, this.card, this.people, this.odd, this.main,
      h('div', 'row more four', small('Leave', send('quit', undefined, 'back')), this.follow, learn('Moves'), ui.dressing(), small('Settings', (e) => ui._settings(e))));

    for (const el of [this.why, this.coder, this.odd]) this._out(el, true);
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
    const { ui, code, typed } = this; this.hello.textContent = code ? `You are invited to room ${code}.` : typed ? 'Your friend sees the code in their room.' : 'Up to four friends on one mountain, each on their own screen.';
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
    const list = [...room.people].sort((a, b) => a.slot - b.slot);
    this.rows.forEach((r, i) => {
      const p = list[i], mine = p?.id === v.me; r.el.dataset.is = p ? (p.here ? 'here' : 'away') : 'free'; r.el.style.setProperty('--dot', p ? (mine ? 'var(--yellow)' : v.colours[p.slot]) : 'transparent');
      r.name.textContent = p ? p.name : i === 1 && list.length === 1 ? 'Waiting for friends' : 'Free place'; flag(r.el, 'ready', !!p?.ready && p.here && p.id !== room.host);
      r.note.textContent = !p ? '' : !p.here ? 'Lost the connection' : p.on ? 'On the mountain' : p.id === room.host ? (mine ? 'You pick the level' : 'Picks the level') : p.ready ? 'Ready' : mine ? 'You' : 'Not ready yet';
    });
    this._out(this.odd, !room.people.some((p) => p.odd && p.here));
    // The one thing to do now.
    const boss = room.people.find((p) => p.id === room.host), here = room.people.filter((p) => p.here && p.id !== room.host), ready = here.filter((p) => p.ready).length;
    const [text, note, name, value] = !v.live ? ['One moment', 'Lost the connection. Trying again', null] : v.eager ? ['Dropping in', v.up ? 'Here we go' : 'As soon as the mountain is up', null]
      : host ? ['Go', !here.length ? 'Alone for now. Friends can join later' : v.late ? 'Everybody starts again at the top' : ready === here.length ? 'Everybody is ready' : `${ready} of ${here.length} ready`, 'go']
      : v.late ? ['Drop in', 'The others are on the way down', 'join'] : me?.ready ? ['Ready', `Waiting for ${boss?.name || 'the others'}`, 'ready', false] : ["I'm ready", `${boss?.name || 'Somebody'} says when`, 'ready', true];
    this.does = name && (() => { ui.sound(name === 'go' || name === 'join' ? 'start' : 'click'); ui.fn(name, value); });
    this.follow.hidden = !(host && v.late); flag(this.main, 'wait', !v.up && (v.eager || !host)); flag(this.main, 'eager', v.eager); flag(this.main, 'idle', name === 'ready' && value === false); if (v.up) this.main.style.setProperty('--p', 1);
    const tight = () => (ui.input.device === 'touch' ? 74 : 150); L.paint(this.mainText, text, () => (short() ? 420 : wide()) - tight(), () => (short() ? 38 : 46), { max: 118 }); this.mainNote.data = note;
    this.mainKey.replaceChildren(...{ keyboard: [key('Enter')], gamepad: [h('kbd', 'round', 'A')], touch: [] }[ui.input.device]);
    if (first && ui.aside && this.mine) return; if (!first) return ui.aside ? undefined : ui._settle();
    ui._clear(); ui.screen = 'hall'; ui._raise('hall'); ui._menu(ui.sign, host && !here.length ? this.invite : this.main); ui._deaf(400);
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
    const { ui, counter } = this, n = Math.ceil(s); if (n === this.at) return; this.at = n; if (!counter.isConnected) ui.rideHud.el.append(counter);
    counter.hidden = false; counter.textContent = n > 0 ? String(Math.min(n, 3)) : 'Go'; ui.sound(n > 0 ? 'hover' : 'start');
    const [big, small] = calm.matches ? ['none', 'none'] : ['scale(1.5)', 'scale(.9)'], a = counter.animate([{ opacity: 0, transform: big }, { opacity: 1, transform: 'none', offset: 0.18 }, { opacity: 1, transform: 'none', offset: 0.7 }, { opacity: 0, transform: small }], { duration: n > 0 ? 960 : 800, fill: 'forwards' });
    if (n <= 0) a.onfinish = () => { counter.hidden = true; this.at = -1; };
  }
  uncount() { this.at = -1; this.counter.hidden = true; }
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
    const { ui, table_: el } = this; el.hidden = !b || !(b.rows.length + b.still.length); if (!b) return; if (el.parentNode !== ui.tally) ui.tally.prepend(el);
    const dot = (p, you) => { const i = h('i'); i.style.setProperty('--dot', you ? 'var(--yellow)' : b.colours[p.slot]); return i; }, multi = b.rows.length > 1;
    el.replaceChildren(h('p', '', h('span', '', 'Your room'), h('span', '', multi ? 'Most points first' : '')), h('dl', '', ...b.rows.map((r, i) => {
      const row = h('div', '', h('dt', '', h('b', '', String(i + 1)), dot(r, r.you), h('span', 'who', r.name)), h('dd', '', h('b', '', num(r.score)), b.judged && r.marks != null ? h('span', '', `${r.marks} marks`) : null, h('span', r.first ? 'first' : '', clock(r.time)))); flag(row, 'you', r.you); return row;
    }), ...b.still.map((p) => { const row = h('div', '', h('dt', '', h('b', '', ''), dot(p, false), h('span', 'who', p.name)), h('dd', '', h('span', '', 'Still riding'))); flag(row, 'still', true); return row; })),
    ...(multi ? [h('p', 'fast', h('span', '', `Fastest: ${b.rows.find((r) => r.first)?.name || ''}`))] : []));
    if (b.on) this._onward(b); ui._more();
  }
  _onward(b) {
    const { ui } = this, L = ui.letters, [text, note] = b.host ? ['Again', b.still.length ? 'Everybody starts again at the top' : 'The same run, all together'] : ['Ready again', 'Back to your room'];
    L.paint(ui.onwardText, text, () => ui.wing(ui.broad(true)) - (ui.input.device === 'touch' ? 74 : 150), () => (ui.form === 'short' ? 40 : 46), { max: 118 }); ui.onwardNote.data = note;
    ui.onward.onclick = () => { ui.sound(b.host ? 'start' : 'click'); ui.fn('again'); };
    if (this.others && this.others === ui.others.firstChild && this.boss === b.host) return; this.boss = b.host; const button = (label, name) => h('button', 'board small', { type: 'button', onclick: () => { ui.sound('back'); ui.fn(name); } }, label);
    ui.others.replaceChildren(this.others = button(b.host ? 'Another level' : 'Back to the room', 'lobby'), ui.dressing());
  }
}
