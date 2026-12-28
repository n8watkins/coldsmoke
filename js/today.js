// The boards of the run of the day: its place on the title, the best of the day on the briefing, and at the bottom where that puts you and under what
// name. Who has ridden and what it was worth is for daybook.js, which mountain it is for daily.js; nothing here asks anybody anything.
// Names come from other people. They only ever get onto a board as text.
//
//   day: { n, seen, mine: null | { score, time, total, place }, board: { state: 'off' | 'wait' | 'ok', why, of, rows }, beside: null | { id, place, name, total }, yesterday,
//          and at the bottom also run: { score, time, total, percent, fresh, was }, above, below, ask, refused, turned }     a row: { id, place, name, total, time, you }
import { h, picture, flag, num, clock, viewOf } from './plates.js';
import { NAME, cleanName } from './wire.js';
import { parOf, seedOf, startOf } from './days.js';

// ---- Words ---------------------------------------------------------------------------------------------

const MONTHS = 'January, February, March, April, May, June, July, August, September, October, November, December'.split(', '), PLACES = 100; // so many the board keeps; whoever is further down is counted, and not to the last one
export const nth = (n) => `${num(n)}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
// The leaf of the calendar has the same date for everybody. When the next one comes is told by the clock on the wall here.
export const dateOf = (n) => { const t = new Date(startOf(n)), month = MONTHS[t.getUTCMonth()]; return { n: t.getUTCDate(), mon: month.slice(0, 3), text: `${t.getUTCDate()} ${month}` }; };
export const untilOf = (n) => new Date(startOf(n + 1)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const named = (r) => cleanName(r.name), calls = (r) => (r.you ? 'You' : named(r) || 'Somebody');
const people = (n) => (n === 1 ? '1 person' : `${num(n)} people`);
const stands = ({ mine, board }) => (board.state === 'ok' && mine?.place) || 0;
const placed = (place, of) => (place > PLACES ? `About ${nth(place)}` : nth(place)) + ` of ${num(Math.max(of || 0, place))}`;

// On the title, under the name of the mountain. Nobody else's name: this is the first thing that everybody sees.
export function says(day, about) {
  const place = stands(day), { mine, board: { of } } = day; if (!mine) return about; if (!place) return `Your best today: ${num(mine.total)}`;
  return place > 1 ? (place > PLACES ? placed(place, of) : `You are ${placed(place, of)} today`) : of > 1 ? `You lead, ${people(of - 1)} behind you` : 'You are the only one so far';
}
// What is missing to the one above.
export const more = ({ mine, above }) => { const name = named(above), n = num(Math.max(1, above.total - mine.total + 1)); return name ? `${n} more and you pass ${name}` : `${n} more for ${nth(above.place)}`; };
const next = (n) => `A new mountain comes at ${untilOf(n)}`;
// Under Drop in.
export function note(day) {
  const place = stands(day), { mine, n, board } = day; if (!place) return next(n); if (place === 1) return 'Nobody is above you';
  const above = board.rows.find((r) => r.place === place - 1); return above ? more({ mine, above }) : `Your best today is ${num(mine.total)}`;
}
// It is a run of theirs and not they themselves: there is a Ride together as well, and that is with people who are there. at: their place, where the list does not show it.
export const besideYou = (b, at = 0) => `Beside you: ${!b ? 'nobody' : b.id === 'me' ? 'your own best run' : !named(b) && b.place ? `number ${b.place}'s best run` : `${named(b) || 'somebody'}'s best run${at ? `, ${nth(at)}` : ''}`}`;

// Why there is no board, or why somebody is not on it.
const WHY = { none: 'This copy of the game has no board.', full: 'The board is used up for today: there is a limit for everybody together.', old: 'This page is older than the board. Load it again.', over: 'The board of that day has closed.', browser: 'This browser cannot put you on the board.', hushed: 'The board shows no name for you today.', name: 'No answer. Your name goes up the next time you come by.' };
const NONE = 'No board right now', KEPT = 'Your best stays on this device.';
// Where the rows would be, a sentence to a line.
export function empty({ mine, n, board: { state, why }, yesterday }, mountainName) {
  const best = mine && `Your best today: ${num(mine.total)} in ${clock(mine.time)}.`; if (state === 'wait') return ['Looking who has been down it', best].filter(Boolean);
  if (state !== 'ok') return [WHY[why] || `${NONE}.`, !/old|full/.test(why) && 'Everybody still rides the same mountain today.', best].filter(Boolean);
  return [mine ? 'Nobody else has been down it yet today.' : 'Nobody has been down it yet today.', best || (yesterday && `Yesterday it was ${mountainName(seedOf(yesterday.n ?? n - 1))}, and the best was ${named(yesterday) || 'Somebody'} with ${num(yesterday.total)}.`)].filter(Boolean);
}

// At the bottom. On the plate: where that puts them.
export function where(day) {
  const place = stands(day), { text } = dateOf(day.n), when = day.turned ? `on ${text}` : 'today'; if (!place) return `Run of the day, ${text}`;
  return place > 1 ? `${placed(place, day.board.of)} ${when}` : day.board.of > 1 ? `Nobody was better ${when}` : `First one down ${when}`;
}
// Under the number: what the time made of the points.
export const made = ({ score, percent: p }) => `${num(score)} points${!p || !score ? '' : p > 0 ? `, ${p}% more for the speed` : `, ${-p}% less for the time`}`;
export const fits = ({ run: { was, fresh, long }, mine }) => (!was ? (long ? 'Too long to count' : 'Your first today') : fresh ? `Your best today, up from ${num(was)}` : `Your best today is ${num(mine?.total ?? was)}`);
// What else there is to say, '' if that is nothing. rode: the day turned on the way down, and not while they stood here reading.
export function late(day, rode = true) {
  const { board: { state, why }, run, turned, owed = true } = day, place = stands(day), turn = turned ? `The day ${rode ? 'turned while you were riding' : 'has turned'}. ` : '';
  if (run?.long) return `${turn}Only runs of up to eight minutes count.`;
  if (why === 'over') return turn ? `${turn}The board had closed.` : `${WHY.over} ${KEPT}`;
  if (state === 'wait') return `${turn}Looking where that puts you`;
  if (state === 'ok' && !why) return !place ? `${turn}Your best got no place on the board. It stays on this device.` : turn && `${turn}It still counted.`; // too many from one address, or the board would not have it
  if (/old|hushed|name/.test(why)) return turn + WHY[why]; if (WHY[why]) return `${turn}${WHY[why]} ${KEPT}`;
  return `${turn}${state === 'ok' ? 'The board did not answer' : NONE}.${owed ? ' Your best goes up the next time you come by.' : ''}`; // see daybook.js: what is up there already is not owed
}
// The yellow button: [what it says, why, what it asks for].
export function onward(day) {
  const place = stands(day), { above, mine, turned, n } = day; if (turned) return ["Today's mountain", 'There is a new one by now', 'level', 'day'];
  return ['Again', !place ? next(n) : place === 1 ? 'You have only yourself to beat' : above ? more({ mine, above }) : 'Only your best run counts', 'restart', 'results'];
}

// ---- Boards --------------------------------------------------------------------------------------------

export const leaf = (n) => { const { n: day, mon } = dateOf(n); return h('span', 'leaf', h('i', '', mon), h('b', '', String(day))); };

export class Today {
  constructor(ui, mountainName) { Object.assign(this, { ui, mountainName, day: null, level: null, up: false, known: new Map() }); }

  // Called while the signpost is built, with its tools.
  boards({ button }) {
    const { ui } = this;
    // On the title it always hangs in the same place, under the wordmark.
    this.sign = h('button', 'run board day', { type: 'button', value: 'day', onclick: () => { ui.sound('click'); ui.fn('level', 'day'); } }); this.said = new Text();
    // On the briefing: the best of the day, and who comes along.
    this.many = h('span'); this.rows = h('ul', 'list', { role: 'radiogroup', 'aria-label': 'Who rides beside you', onscroll: () => this._long() });
    this.card = h('div', 'board today', h('p', '', h('span', '', "Everybody's best today"), this.many), this.rows, this.empty = h('p', 'empty', { role: 'status' }), this.rule = h('p', 'rules'));
    this.with = h('p', 'board snow small'); this.alone = button('', '', () => { ui.sound('click'); ui.fn('beside', this.day.beside ? null : this._pick()); });
    this.beside = h('div', 'row beside', this.with, this.alone);
    // At the bottom: the one above, you, the one below, and under what name.
    this.near = h('ul', 'near-me', { 'aria-label': 'Where that puts you' }); this.late = h('p', 'board snow small', { role: 'status' });
    this.name = h('input', 'let', { type: 'text', maxLength: NAME, autocomplete: 'off', spellcheck: false, 'aria-label': 'Your name on the board', 'aria-describedby': 'under-what-name', enterKeyHint: 'done' }); this.name.setAttribute('autocapitalize', 'words'); this.name.setAttribute('data-1p-ignore', '');
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.code) { e.preventDefault(); this.put(); } }); // the keyboard on the screen of an Android phone does not say which key it was, see lobby.js
    this.why = h('p', '', { id: 'under-what-name', role: 'status' }); this.asking = h('div', 'board field naming', this.why, h('label', '', this.name), button('', 'Put it up', () => this.put()), button('', 'No name', () => { ui.sound('back'); ui.fn('sign', ''); }));
    this.aloud = h('p', 'aloud', { role: 'status' }); // where that puts you is on the plate and in the list, and nobody who has the page read to them would hear of it
    this.place = h('div', 'placed', this.near, this.late, this.aloud, this.asking); this.place.hidden = true;
    this.change = button('', '', () => { ui.sound('click'); this.wants = true; ui.fn('rename'); });
  }
  put() { this.ui.sound('click'); this.ui.fn('sign', cleanName(this.name.value)); }

  // News from the board, whenever it comes: only the boards of the day change. Nothing is thrown at the post again, and the ring and the yellow stay where they are.
  news(day) {
    const { ui } = this, { screen } = ui;
    if (screen === 'title' && !this.sign.hidden && day.n === this.level.day) this.said.data = this._line(day);
    if (screen === 'brief' && ui.level.id === 'day' && day.n === ui.level.day) { this.brief(day); if (!ui.waiting) ui.dropNote.data = note(day); ui._settle(); }
    if (screen === 'results' && !this.place.hidden && day.run && day.n === this.day.n) {
      const { onward: go } = ui, was = go.offsetTop, top = ui.resultsEl.children[2].offsetTop; this._results(day); ui._day(); ui._settle(); ui._more();
      if (go.offsetTop !== was || ui.resultsEl.children[2].offsetTop !== top) ui.deaf.clicks = Math.max(ui.deaf.clicks, performance.now() + 400); // a thumb on its way to the yellow button would meet something else
    }
  }

  // ---- The title ----------------------------------------------------------------------------------------
  // up: it is the yellow one, when there is something new to see.
  title(today) {
    const { ui, sign } = this; ui._absent('title', sign, !today); if (!today) return;
    const { level, day, up } = today, name = h('span', 'let'); Object.assign(this, { level, up: !!up }); ui.letters.forget(sign); sign.className = up ? 'run finger day' : 'run board day'; this.said.data = this._line(day);
    ui.letters.paint(name, level.mountain, () => (up ? { wide: 270, short: 250, tall: ui.room - 150, pane: 440 } : { wide: 360, short: 330, tall: ui.room - 110, pane: 204 })[ui.form], () => (ui.form === 'short' ? (up ? 32 : 21) : up ? 38 : 25), { max: up ? 104 : 92 });
    sign.replaceChildren(h('span', 'code', leaf(level.day)), h('span', 'what', name, up ? h('span', 'about', 'Run of the day, the same for everybody') : null, h('span', 'asks', h('span', '', this.said))), h('span', 'sky', picture(viewOf(level.light))), ...(up ? [h('b', 'tab', 'Today')] : []));
  }
  _line(day) { const line = says(day, this.level.about); return this.up ? line : `Run of the day. ${line}`; }

  // ---- The briefing -------------------------------------------------------------------------------------
  brief(day) {
    const { board: { state, why, of = 0, rows = [] }, beside, mine } = day, some = state === 'ok' && rows.length > 0; this.day = day; if (beside) this.last = beside.id;
    this.many.textContent = some ? `${people(Math.max(of, rows.length))} so far` : ''; this.rows.hidden = !some; this.empty.hidden = some; this.ui._absent('brief', this.beside, !beside && !this._pick());
    if (some) this._rows(rows, beside); else this.empty.replaceChildren(...empty(day, this.mountainName).map((t) => h('span', '', t)));
    this.rule.textContent = some && mine && why ? WHY[why] || 'The board did not answer. Your best is not on it yet.' : 'The same tricks in half the time count double.';
    this.with.textContent = besideYou(beside, some && beside && !rows.some((r) => r.id === beside.id) ? beside.place : 0); this.alone.textContent = beside ? 'Ride alone' : 'Take somebody';
  }
  // Every row stays the same button for as long as its rider is among them: somebody may have a finger on it when the board changes.
  _rows(list, beside) {
    const { rows, known, ui } = this, at = document.activeElement, held = !!at && rows.contains(at); flag(rows, 'far', list.at(-1).place > 99);
    this.known = new Map(list.map((r, i) => [r.id, this._row(known.get(r.id), r, beside, i > 0 && r.place > list[i - 1].place + 1)])); const now = [...this.known.values()], old = rows.children;
    if (old.length !== now.length || now.some((li, i) => li !== old[i])) { rows.replaceChildren(...now); if (held) (rows.contains(at) ? at : ui.dropIn).focus({ preventScroll: true }); }
  }
  _row(li, r, beside, gap) {
    li ||= h('li', '', h('button', 'one', { type: 'button', role: 'radio' }, h('b'), h('span', 'who'), h('span', 'sum'), h('span', 'time')));
    const one = li.firstChild, id = r.you ? 'me' : r.id, on = !!beside && beside.id === id, text = [String(r.place), calls(r), num(r.total), clock(r.time)]; one.value = id; one.setAttribute('aria-checked', String(on)); one.onclick = () => { this.ui.sound('click'); this.ui.fn('beside', id); };
    [...one.children].forEach((e, i) => { if (e.textContent !== text[i]) e.textContent = text[i]; }); flag(li, 'you', !!r.you); flag(li, 'with', on); flag(li, 'none', !r.you && !named(r)); flag(li, 'gap', gap); return li;
  }
  // Whom to take along after having ridden alone: the one from before, who need not be among the ten in the list, or the one just above, or oneself, or somebody about as fast as one should be.
  _pick() {
    const { mine, n, board: { state, rows = [] } } = this.day, others = state === 'ok' ? rows.filter((r) => !r.you) : [], par = parOf(n), off = (r) => Math.abs(r.time - par); if (this.last === 'me' ? mine : this.last && others.length) return this.last;
    return others.find((r) => r.place === mine?.place - 1)?.id || (mine ? 'me' : others.reduce((a, b) => (a && off(a) <= off(b) ? a : b), null)?.id || null);
  }
  // Where the list has less room than it needs it shows whole rows only, and the one who comes along is among them. The first one always is, see ui.css.
  settle() {
    const { rows } = this, each = rows.hidden ? 0 : rows.firstChild?.offsetHeight; rows.style.maxHeight = ''; if (!each) return;
    const all = rows.children.length, n = Math.min(all, Math.max(1, Math.floor((rows.clientHeight + 1) / each))), i = [...rows.children].findIndex((li) => 'with' in li.dataset); if (n < all) rows.style.maxHeight = `${n * each}px`;
    const now = `${i} of ${all}, ${n} in sight`, top = Math.round(rows.scrollTop / each), slot = i - top; if (now !== this.seen && i >= 0 && (slot < (top ? 1 : 0) || slot >= n)) rows.scrollTop = Math.max(0, Math.min(all - n, i + (n > 2 ? 2 : 1) - n)) * each;
    this.seen = now; this._long();
  }
  _long() { const { ui, rows } = this; flag(rows, 'more', ui._scrolls(rows, 1)); flag(rows, 'less', ui._scrolls(rows, -1)); }

  // ---- At the bottom -----------------------------------------------------------------------------------
  // r: the run it is about, always the same object for one run.
  results(day, r) { this.place.hidden = !day; if (!day) return; if (r !== this.r) { Object.assign(this, { r, rode: day.turned, wants: false }); this.aloud.textContent = ''; } this.asking.hidden = true; this._results(day); }
  _results(day) {
    const { ui, near } = this, place = stands(day), { mine, board, above, below, ask, refused, turned } = day, me = place && (board.rows || []).find((r) => r.you), name = me ? named(me) : ''; this.day = day;
    near.replaceChildren(...(place ? [above, { ...mine, place, you: true }, below] : []).filter(Boolean).map((r) => {
      const li = h('li', 'board', h('b', 'pos', nth(r.place)), h('span', 'who', r.you ? name || 'You' : calls(r)), h('span', 'sum', num(r.total)), h('span', 'time', r.time ? clock(r.time) : '')); flag(li, 'you', !!r.you); flag(li, 'fresh', !!r.you && day.run.fresh); flag(li, 'none', !r.you && !named(r)); return li;
    })); near.hidden = !place;
    const more = late(day, this.rode); this.late.hidden = !more; if (this.late.textContent !== more) this.late.textContent = more;
    if (place && this.aloud.textContent !== where(day)) this.aloud.textContent = where(day);
    // A name that is being typed is left alone, whatever the board says meanwhile. When the field goes, the ring is back on the yellow button.
    const { asking } = this, open = ask != null, came = open && asking.hidden, lost = !open && asking.contains(document.activeElement); const asks = refused ? 'The board would rather not have that one. Another?' : 'You are on the board. Under what name? Everybody can read it.'; if (this.why.textContent !== asks) this.why.textContent = asks;
    if (came) this.name.value = ask; asking.hidden = !open; this.change.hidden = open || !place || place > PLACES || turned || !!board.why && board.why !== 'name'; this.change.textContent = name ? 'Change name' : 'Add a name';
    if (came && this.wants) { this.name.focus({ preventScroll: true }); this.name.select?.(); } else if (lost) ui.onward.focus({ preventScroll: true }); if (came) this.wants = false;
  }
}
