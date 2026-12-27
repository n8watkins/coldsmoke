// The wardrobe. The rider stands in the snow on one side of the page, the real one, see mirror.js, and beside them is a board for everything
// there is to choose. Whatever is picked is on them at once. What has yet to be won can be tried on as well: then a line says how to win it, and
// it comes off again with the next choice, or on the way out.
//
//   closet.open({ look, row, gear })   put up the boards, with what they are wearing. row: what to open it at
//   closet.close()                     take them down
//   closet.opening                     the space left for the rider, as UI.opening has it
// It asks `earn` (earn.js) what is open and tells the game: 'look' wear this, 'try' only for show, 'view' what to turn to, 'act' which
// celebration to do, 'turn' by hand, 'dressed' done.
import { ROWS, READY, PRIZES, dress, change, readLook, readyOf, randomLook, same, prizeOf, entry } from './looks.js';
import { h, picture, flag, bust, num, key } from './plates.js';
import { drawn, pictureOf, paintOf, outfitVars, LOCK } from './swatches.js';
import { riding } from './moves.js';
import { GEARS } from './gear.js';

// The tabs, and what is on each: the row in looks.js and what to call it. The gear is a choice for the game, not of clothes.
export const TABS = [
  { id: 'whole', name: 'Outfits', rows: [] },
  { id: 'jacket', name: 'Jacket', rows: [['cut', 'Jacket'], ['main', 'Colour'], ['second', 'Second colour']] },
  { id: 'head', name: 'Head', rows: [['head', 'On your head'], ['hat', 'Colour'], ['lens', 'Goggles']] },
  { id: 'legs', name: 'Legs', rows: [['pants', 'Trousers'], ['hands', 'Gloves and boots']] },
  { id: 'board', name: 'Board', rows: [['deck', 'Picture'], ['way', 'Colours']] },
  { id: 'extras', name: 'Extras', rows: [['back', 'On your back'], ['trail', 'Flying snow'], ['joy', 'Celebration']] },
];
export const tabOf = (row) => TABS.find((t) => t.rows.some(([r]) => r === row) || (t.id === 'board' && row === 'gear'));
// How far somebody has got with a prize, in a few words. Nothing when it is all or nothing.
export const progress = (p, at) => (p.of === 1 ? '' : { count: `${num(at)} of ${num(p.of)}`, points: `Best ${num(at)}`, 's': `${num(at)} of ${p.of} s`, m: `Best ${+at.toFixed(1)} m`, 'km/h': `Best ${num(at)} km/h` }[p.unit]);

export class Closet {
  constructor(ui) {
    this.ui = ui; this.earn = null; this.look = readLook(0); this.shown = this.look; this.tab = TABS[0]; this.row = 'all'; this.past = []; this.gear = null;
    this.mark = h('h2', 'board mark', this.markText = h('span', 'let'));
    this.tabs = h('div', 'tabs', { role: 'tablist', 'aria-label': 'What to change' }, ...TABS.map((t) => h('button', 'board', { type: 'button', role: 'tab', value: t.id, onclick: () => { ui.sound('click'); this.turnTo(t.id); } }, t.name)));
    this.rows = h('div', 'rows', { role: 'tabpanel' });
    this.tag = h('p', 'board snow tag', { role: 'status' });
    this.doneText = h('span', 'let');
    this.done = h('button', 'finger go', { type: 'button', onclick: () => this.leave() }, this.doneText);
    this.back = h('button', 'board small', { type: 'button', onclick: () => this.undo() }, 'Undo');
    this.stage = h('div', 'stage', { 'aria-hidden': 'true' });
    this.rack = h('div', 'rack', h('div', 'post'), this.mark, this.tabs, this.rows, this.tag, h('div', 'end', this.done, this.back));
    this.el = h('section', 'closet', { 'aria-label': 'Wardrobe', hidden: true }, this.stage, this.rack);
    // Drag anywhere beside the boards and they turn with the hand.
    let at = null; const { stage } = this, off = (e) => { if (e.pointerId === at?.id) at = null; };
    stage.addEventListener('pointerdown', (e) => { at = { id: e.pointerId, x: e.clientX }; try { stage.setPointerCapture(e.pointerId); } catch { /* already lifted */ } });
    stage.addEventListener('pointermove', (e) => { if (e.pointerId !== at?.id) return; const by = (e.clientX - at.x) * 0.0095; at.x = e.clientX; if (by) ui.fn('turn', by); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, off);
  }

  open({ look, row = null, gear = null } = {}) {
    this.look = this.shown = readLook(look); this.past.length = 0; this.seen = new Set(); this.under = null; this.tried = null; this.gear = gear; this.call(); const { own } = this.ui.settings; this.own = readyOf(this.look) < 0 ? this.look : own ? readLook(own) : null;
    this.el.hidden = false; this.turnTo((tabOf(row) || TABS[0]).id, row); this.letter();
  }
  close() { this.el.hidden = true; }
  saw(key) { return [...this.seen].some((r) => ROWS[r].some((e) => e.prize && prizeOf(r, e.id) === key)); } // was the tab open that this prize is in
  letter() {
    const { ui } = this, { letters, form } = ui, short = form === 'short';
    letters.paint(this.markText, 'Wardrobe', () => 300, () => (form === 'tall' ? 34 : short ? 40 : 54), { max: 118 });
    letters.paint(this.doneText, 'Done', () => 200, () => (short || form === 'tall' ? 38 : 48), { max: 128 });
  }

  // ---- The boards ---------------------------------------------------------------------------------
  turnTo(id, row = null) {
    const t = this.tab = TABS.find((x) => x.id === id) || TABS[0]; if (this.tried) this.untry(); for (const [r] of t.rows) this.seen.add(r); // the dots in the other tabs stay for next time
    for (const b of this.tabs.children) { const on = b.value === t.id; b.setAttribute('aria-selected', on); }
    this.rows.replaceChildren(...(t.rows.length ? [t.id === 'board' && this.gear ? this.gears() : null, ...t.rows.map(([r, name]) => this.board(r, name))].filter(Boolean) : this.whole()));
    this.rows.scrollTop = 0; this.rows.dataset.of = t.id; this.attend(row || t.rows[0]?.[0] || 'all'); this.mind(); this.ui._settle();
  }
  // One row of choices: small pictures where shape counts, plain colour where it does not.
  board(row, name) {
    const said = h('b', ''), cells = ROWS[row].map((e) => {
      const b = h('button', 'cell', { type: 'button', role: 'radio', value: e.id, 'aria-label': e.name, title: e.name, onclick: () => this.pick(row, e) });
      if (drawn(row)) b.append(picture(pictureOf(row, e.id, this.gear))); else b.append(h('i', '', { style: `background:${paintOf(row, e)}` }));
      return b;
    });
    const n = cells.length, across = n > 14 ? 10 : n > 8 ? Math.ceil(n / 2) : n;
    const el = h('div', 'board pick', { 'data-row': row }, h('p', '', h('span', '', name), said), h('div', drawn(row) ? 'cells shapes' : 'cells', { role: 'radiogroup', 'aria-label': name, style: `--n:${across}` }, ...cells));
    el.said = said; return el;
  }
  // The finished outfits, the one they made themselves, and one that fate picks.
  whole() {
    const { ui } = this, choice = (o, name, pick, value) => h('button', 'cell', { type: 'button', role: 'radio', value, 'aria-label': name, onclick: pick }, picture(bust(o)), h('span', '', name));
    const take = (l) => () => { ui.sound('click'); this.put({ ...l, trail: this.look.trail, joy: this.look.joy }); };
    return [h('div', 'board pick', { 'data-row': 'ready' }, h('p', '', h('span', '', 'Ready to wear')), h('div', 'cells outfits', { role: 'radiogroup', 'aria-label': 'Outfits' }, ...READY.map((r, i) => choice(dress(i), r.name, take(r.look), i)),
      choice(dress(this.own || this.look), 'Your own', () => { ui.sound('click'); if (this.own) this.put(this.own); else this.turnTo('jacket'); }, 'own'))),
    h('button', 'board chance', { type: 'button', onclick: () => this.surprise() }, picture('<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#ffc21a" d="M6 6h28v28H6z"/><g fill="#0b211b"><circle cx="13.5" cy="13.5" r="3.2"/><circle cx="26.5" cy="13.5" r="3.2"/><circle cx="20" cy="20" r="3.2"/><circle cx="13.5" cy="26.5" r="3.2"/><circle cx="26.5" cy="26.5" r="3.2"/></g></svg>'), h('span', '', h('b', '', 'Surprise me'), 'A new outfit every time'))];
  }
  // First in its tab, because what the pictures below it lie on hangs on it.
  gears() {
    const { ui } = this, el = h('div', 'board pick', { 'data-row': 'gear' }, h('p', '', h('span', '', 'Ride on')), h('div', 'choices', { role: 'radiogroup', 'aria-label': 'Ride on' },
      ...GEARS.map(({ id, long }) => h('button', '', { type: 'button', role: 'radio', value: id, 'aria-label': long, 'aria-checked': id === this.gear, onclick: () => { ui.sound('click'); if (id !== this.gear) this.shoe(id); this.attend('gear'); } }, picture(riding(id)), h('span', '', long)))));
    return el;
  }
  // Board or skis: they are on them at once, and every picture that shows one now shows the other.
  shoe(id) {
    const { ui } = this; this.gear = id; ui.setSettings({ gear: id }); ui.fn('gear', id); this.call();
    for (const el of this.rows.querySelectorAll('.pick')) {
      const { row } = el.dataset; if (row === 'gear') for (const b of el.lastChild.children) b.setAttribute('aria-checked', b.value === id);
      else if (row === 'deck' || row === 'joy') for (const b of el.querySelectorAll('.cell')) b.firstChild.replaceWith(picture(pictureOf(row, b.value, id)));
    }
  }
  call() { for (const b of this.tabs.children) if (b.value === 'board') b.textContent = GEARS.find((g) => g.id === (this.gear || 'board')).name; }

  // Marks what is on, what is locked and what is new, and says so on the tag.
  mind() {
    const { earn, shown, look, ui } = this, fresh = new Set(earn?.fresh || []), isNew = (row, id) => fresh.has(prizeOf(row, id));
    outfitVars(this.el, dress(shown));
    for (const el of this.rows.querySelectorAll('.pick')) {
      const { row } = el.dataset; if (row === 'gear') continue;
      if (row === 'ready') { const at = readyOf(shown), v = at < 0 ? 'own' : String(at); for (const b of el.querySelectorAll('.cell')) b.setAttribute('aria-checked', b.value === v); const own = el.querySelector('[value="own"]'); if (this.own) own.replaceChild(picture(bust(dress(this.own))), own.firstChild); flag(own, 'empty', !this.own); continue; }
      for (const b of el.querySelectorAll('.cell')) {
        const open = !earn || earn.open(row, b.value), on = shown[row] === b.value;
        b.setAttribute('aria-checked', on); flag(b, 'locked', !open); flag(b, 'new', isNew(row, b.value));
        if (!open && !b.querySelector('.lock')) b.append(picture(LOCK)); else if (open) b.querySelector('.lock')?.remove();
      }
      const e = entry(row, shown[row]); el.said.textContent = e.name;
    }
    for (const b of this.tabs.children) flag(b, 'new', TABS.find((t) => t.id === b.value).rows.some(([r]) => ROWS[r].some((e) => e.prize && isNew(r, e.id))));
    this.back.disabled = !this.past.length; this.say(); flag(this.el, 'trying', !same(shown, look));
  }
  say() {
    const { tag, tried, earn, ui } = this, p = tried && PRIZES.find((x) => x.key === prizeOf(tried.row, tried.id));
    flag(tag, 'locked', !!p);
    if (p) {
      const at = earn.at(p), said = progress(p, at);
      tag.replaceChildren(picture(LOCK), h('span', '', h('b', '', p.name), p.how), ...(said ? [h('span', 'far', h('i', '', { style: `--at:${Math.min(1, at / p.of).toFixed(3)}` }), said)] : []));
      return;
    }
    const left = earn ? PRIZES.filter((x) => !earn.has(x.key)).length : 0, d = ui.input.device;
    tag.replaceChildren(h('span', '', ...(d === 'gamepad' ? [h('kbd', 'round', 'LB'), ' ', h('kbd', 'round', 'RB'), ' to turn around'] : d === 'touch' ? ['Drag to turn around'] : ['Drag, or press ', key(ui.input.printed('Q')), ' ', key(ui.input.printed('E')), ' to turn around'])), h('span', 'left', left ? `${PRIZES.length - left} of ${PRIZES.length} won` : 'You won everything'));
  }

  // ---- Choosing -----------------------------------------------------------------------------------
  attend(row) { this.row = row; this.ui.fn('view', row); }
  pick(row, e) {
    const { ui, earn } = this, open = !earn || earn.open(row, e.id); ui.sound(open ? 'click' : 'back');
    if (row === 'cut' && e.id === 'bear' && this.shown.cut !== 'bear') this.under = this.look;
    const next = change(this.look, row, e.id, this.under);
    if (open) this.put(next, row); else { this.tried = { row, id: e.id }; this.shown = next; ui.fn('try', next); this.mind(); }
    this.attend(row); if (row === 'joy') ui.fn('act', e.id);
  }
  put(next, row = null) {
    if (!same(next, this.look)) { this.past.push(this.look); if (this.past.length > 40) this.past.shift(); }
    this.look = this.shown = readLook(next); this.tried = null; if (readyOf(this.look) < 0) this.own = this.look;
    this.ui.fn('look', this.look); this.mind(); if (!row) this.attend('all');
  }
  untry() { this.tried = null; this.shown = this.look; this.ui.fn('try', null); this.mind(); }
  undo() { if (!this.past.length) return; this.ui.sound('back'); const held = document.activeElement === this.back, was = this.past.pop(), keep = this.past.length; this.put(was, this.row === 'all' ? null : this.row); this.past.length = keep; this.mind(); if (held && this.back.disabled) this.done.focus({ preventScroll: true }); }
  surprise() {
    const { earn } = this; let l, n = 0; do l = randomLook(1 + Math.floor(Math.random() * 1e6), (k) => !earn || earn.has(k)); while (n++ < 5 && dress(l).main === dress(this.look).main);
    this.ui.sound('start'); this.put(l);
  }
  leave() { this.ui.sound('back'); this.ui.fn('dressed'); }

  // ---- The page -----------------------------------------------------------------------------------
  get opening() {
    const { ui: { form, width, height }, rack } = this, to = rack.offsetTop + this.tabs.offsetTop;
    return form === 'wide' || form === 'short' ? [(rack.offsetLeft + rack.offsetWidth) / width, 0, 1] : [0, 1 - to / height, to / height]; // beside the boards, or above them
  }
}
