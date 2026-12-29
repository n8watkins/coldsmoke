// The radio as the player sees it outside of its own page: what is on, in a line of the settings, on a board when a song begins, in the corner
// of the menus and under a thumb. What there is to choose from is in stations.js, the page in receiver.js, how it all sounds in tuner.js.
import { h, picture, flag, key } from './plates.js';
import { STATIONS, stationOf, homeOf, songLine } from './stations.js';
import { Receiver, NEXT } from './receiver.js';
import { Shelf } from './radio.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const AUDIO = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac';
const STAY = 4500; // ms a thumb has to make up its mind
export const radioMark = () => picture('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7.6 17.4 2l.9 1.7L11 7.6h9.5V20h-17V7.6zM8.6 17.4a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm5.6-6.7v1.9h4v-1.9zm0 3.6v1.9h4v-1.9z"/></svg>');
const next = () => picture(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${NEXT}"/></svg>`);

export class Dial {
  constructor(ui) {
    this.ui = ui; this.id = 'all'; this.song = null; this.turned = true; // was it the station that changed last, or the song
    this.has = 0; this.line = ''; this.shuffle = false; // how many songs the player brought along, and which of them is on
    this.stations = STATIONS.filter((s) => s.id !== 'own' || Shelf.works);
    this.picker = h('input', '', { type: 'file', multiple: true, accept: AUDIO, hidden: true, tabIndex: -1, onchange: (e) => { if (e.target.files.length) ui.fn('songs', [...e.target.files]); e.target.value = ''; } });
    const does = (name, value) => () => { ui.sound('click'); ui.fn(name, typeof value === 'function' ? value() : value); }, page = (e) => ui._radio(e.currentTarget);
    this.page = new Receiver(this);

    // What is on, which is the way to the page, and the next song beside it. Once as a line of the settings, and once in the corner of the menus that have room for it.
    const told = () => [h('b'), h('strong'), h('small')], door = (cls, words) => h('button', `onair ${cls}`, { type: 'button', onclick: page }, radioMark(), h('em', '', ...words)), skip = (cls) => h('button', cls, { type: 'button', 'aria-label': 'Next song', onclick: does('skip', 1) }, next());
    this.line1 = told(); this.door = door('', this.line1.slice(1)); this.row = h('div', 'radio', this.door, skip(''));
    this.line2 = told(); this.corner = h('div', 'corner', door('board', this.line2.slice(1)), skip('board'));

    // When a song begins.
    this.line3 = [h('b', 'let'), h('div', 'let'), h('p')]; this.board = h('div', 'note station', h('div', 'board', this.line3[0], h('div', '', ...this.line3.slice(1)), h('span', 'cap', this.cap = key('N'))));

    // Under a thumb: the button, and what it brings up. A thumb counts when it comes down, like on every button of the ride.
    this.button = h('button', 'tuner', { type: 'button', 'aria-label': 'Radio' }, radioMark());
    this.line4 = told(); const knob = (text, svg, fn) => this.press(h('button', '', { type: 'button' }, svg, h('span', '', text)), () => { fn(); this.stay(); });
    this.knobs = h('div', 'knobs', { hidden: true, role: 'group', 'aria-label': 'Radio' }, knob('Next song', next(), does('skip', 1)), knob('Next station', radioMark(), does('station', () => this.next())), h('p', 'board', ...this.line4));
    this.press(this.button, () => { ui.sound('click'); if (this.knobs.hidden) this.unfold(); else this.fold(); });
    this.write();
  }
  press(el, fn) {
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { e.preventDefault(); fn(); } }); el.addEventListener('click', fn);
    for (const type of ['touchstart', 'contextmenu']) el.addEventListener(type, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // so there is no click after a thumb, and no magnifier under it
    return el;
  }

  // The station after this one. On the ride the player's own is passed over while there is nothing on the shelf.
  next(by = 1, all = false) {
    const list = this.stations.filter((s) => all || s.id !== 'own' || this.has || s.id === this.id), n = list.length;
    return list[(list.findIndex((s) => s.id === this.id) + by + n) % n].id;
  }
  turn(id, song = null) { this.turned = id !== this.id; this.id = id; this.song = song; this.write(); }
  stock(count) { this.has = count; this.line = ''; this.write(); }
  setShuffle(on) { this.shuffle = on; this.page.write(); }
  // `line` is what plays from the shelf at the moment.
  write(line = this.line) {
    this.line = line; const put = (els, ...words) => els.forEach((el, i) => { el.textContent = words[i]; }), s = stationOf(this.id), now = this.said();
    const name = now.title === s.name ? now.about : s.name; for (const line of [this.line1, this.line2, this.line4]) put(line, s.freq, now.title, name);
    for (const el of [this.door, this.corner.firstChild]) el.setAttribute('aria-label', `Radio: ${now.title}, ${name}`); // the picture says so to everybody else
    const from = this.turned ? s : now; put(this.line3, from.freq, now.title, now.title === from.name ? now.about : from.name);
    this.page.write();
  }
  // What is on, in words: where it comes from, what it is called, and a line for where there is only one to spare.
  said() {
    const { id, song, line, has } = this, s = stationOf(id), { freq, name } = (id === 'all' && homeOf(song)) || s, title = (homeOf(song) && songLine(song).title) || (id === 'own' && line) || name;
    return { freq, name, title, about: id === 'own' ? line || (has ? `${has} ${has === 1 ? 'song' : 'songs'} on the shelf` : s.about) : title === name ? s.about : title };
  }

  // ---- The board, when a song begins ----
  // Up for a good two seconds, small, where the sign of a new part of the run hangs. The two take turns: a song that begins by itself waits for
  // the sign, and the sign gives way to a player who has just pressed something. Boards that say it anyway only give a start.
  show(asked = true) {
    const { ui, board, corner } = this, ride = ui.screen === 'ride', wait = ride ? ui.rideHud.signed - performance.now() : 0; clearTimeout(this.later);
    if (ui.aside === 'settings' || ui.aside === 'radio' || !this.knobs.hidden || (this.id === 'none' && !asked)) return; // and who wants no music need not hear of it on every run
    if (!ui.sign.hidden && corner.getClientRects().length) { if (!calm.matches) corner.firstChild.animate([{ transform: 'none' }, { transform: 'translateY(-5px)', offset: 0.3 }, { transform: 'translateY(2px)', offset: 0.6 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); return; }
    if (wait > 0 && !asked) { this.later = setTimeout(() => this.show(true), wait + 200); return; }
    if (wait > 0) ui.rideHud.unsign();
    const low = ui.screen === 'results' && (ui.form === 'wide' || ui.form === 'short'); if (low && !asked && ui.form === 'short' && ui.today.asking.getClientRects().length) return; // no corner is free while the page asks for a name
    flag(board, 'beside', !ride); flag(board, 'low', low); flag(board, 'hall', ui.screen === 'hall'); flag(ui.root, 'told', ride);
    const from = calm.matches ? 'none' : ui.form === 'tall' ? 'translateX(105%)' : low ? 'translateY(200%)' : 'translateY(-105%)', el = board.firstChild; for (const a of el.getAnimations()) a.cancel();
    this.up = performance.now(); el.animate([{ opacity: 1, transform: from, easing: 'cubic-bezier(.2, .6, .3, 1)' }, { opacity: 1, transform: 'none', offset: 0.09 }, { opacity: 1, transform: 'none', offset: 0.92, easing: 'cubic-bezier(.6, 0, 1, .6)' }, { opacity: calm.matches ? 0 : 1, transform: from }], { duration: 2800 }).onfinish = () => flag(ui.root, 'told', false);
  }
  // The sign of a new part of the run is about to go up. What has not been read yet comes again after it.
  yield() {
    const el = this.board.firstChild, up = el.getAnimations(); if (!up.length) return;
    for (const a of up) a.cancel(); flag(this.ui.root, 'told', false); if (performance.now() - this.up < 1400) this.later = setTimeout(() => this.show(false), 100);
  }

  // ---- Under a thumb ----
  // Upright the names of the tricks step down for it (ui.css). A prize that hangs below them follows as soon as they are there.
  unfold() { const { knobs } = this; for (const a of this.board.firstChild.getAnimations()) a.finish(); knobs.hidden = false; if (!calm.matches) knobs.animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 130, easing: 'ease-out' }); this.stay(); setTimeout(() => this.ui.rideHud.clear(), 170); }
  stay() { clearTimeout(this.folding); this.folding = setTimeout(() => this.fold(), STAY); }
  fold() { clearTimeout(this.folding); this.knobs.hidden = true; }
}
