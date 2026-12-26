// The radio as the player sees it: a line in the settings to choose a station, a board on the ride that says which one is on, and the songs
// they brought along themselves. What there is to choose from is in stations.js, how it sounds in audio.js.
import { h, picture, flag, ARROW } from './plates.js';
import { STATIONS, stationOf } from './stations.js';
import { Shelf } from './radio.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const AUDIO = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac';
const arrow = (way) => picture(`<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${ARROW[way]}"/></svg>`);
export const radioMark = () => picture('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7.6 17.4 2l.9 1.7L11 7.6h9.5V20h-17V7.6zM8.6 17.4a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm5.6-6.7v1.9h4v-1.9zm0 3.6v1.9h4v-1.9z"/></svg>');

export class Dial {
  constructor(ui) {
    this.ui = ui; this.id = 'front'; this.has = 0; // songs on the player's own shelf
    this.stations = STATIONS.filter((s) => s.id !== 'own' || Shelf.works);

    // The line in the settings.
    const step = (by, label, way) => h('button', 'twist', { type: 'button', 'aria-label': label, onclick: () => ui.fn('station', this.next(by, true)) }, arrow(way));
    this.freq = h('b'); this.name = h('strong'); this.about = h('small');
    this.picker = h('input', '', { type: 'file', multiple: true, accept: AUDIO, hidden: true, tabIndex: -1, onchange: (e) => { if (e.target.files.length) ui.fn('songs', [...e.target.files]); e.target.value = ''; } });
    this.pick = h('button', 'plain', { type: 'button', onclick: () => { ui.sound('click'); this.picker.click(); } }, 'Pick songs');
    this.mix = h('button', 'plain', { type: 'button', role: 'switch', onclick: () => { ui.sound('click'); this.setShuffle(!this.shuffle); ui.fn('shuffle', this.shuffle); } }, 'Shuffle');
    this.shelf = h('div', 'shelf', this.pick, this.mix, h('p', '', 'They stay on this device. Next visit, pick them again.'), this.picker);
    this.row = h('div', 'radio', step(-1, 'Previous station', 'left'), h('div', 'tuned', { role: 'status', 'aria-label': 'Radio station' }, this.freq, h('div', '', this.name, this.about)), step(1, 'Next station', 'right'), this.shelf);

    // The board on the ride.
    this.sayFreq = h('b', 'let'); this.sayName = h('div', 'let'); this.sayAbout = h('p');
    this.board = h('div', 'note station', h('div', 'board', this.sayFreq, h('div', '', this.sayName, this.sayAbout)));
    this.turn('front'); this.setShuffle(false);
  }

  // The station after this one. On the ride the player's own is passed over while there is nothing on the shelf.
  next(by = 1, all = false) {
    const list = this.stations.filter((s) => all || s.id !== 'own' || this.has || s.id === this.id), n = list.length;
    return list[(list.findIndex((s) => s.id === this.id) + by + n) % n].id;
  }
  known(id) { return id !== 'own' && this.stations.some((s) => s.id === id) ? id : 'front'; }

  turn(id) { this.id = id; this.shelf.hidden = id !== 'own'; this.write(); }
  stock(count) { this.has = count; this.write(); }
  setShuffle(on) { this.shuffle = on; this.mix.setAttribute('aria-checked', on); }

  // `song` is what plays from the shelf at the moment.
  write(song = '') {
    const s = stationOf(this.id), about = this.id !== 'own' ? s.about : song || (this.has ? `${this.has} ${this.has === 1 ? 'song' : 'songs'} on the shelf` : s.about);
    this.freq.textContent = this.sayFreq.textContent = s.freq; this.name.textContent = this.sayName.textContent = s.name;
    this.about.textContent = this.sayAbout.textContent = about;
    this.pick.textContent = this.has ? 'Pick others' : 'Pick songs';
  }
  // Makes room for the sign of a zone, which is up until then.
  make(until) { if (until > performance.now()) flag(this.board, 'under', true); }
  // Up for two seconds: on the ride under the middle of the top edge, or beside the button that was pressed. Over a menu it goes to the corner,
  // out of the way of the signpost. Settings say it themselves.
  show() {
    const { ui } = this;
    if (ui.aside === 'settings') return;
    flag(this.board, 'beside', ui.screen !== 'ride'); flag(this.board, 'under', false); this.make(ui.rideHud.signed);
    const from = calm.matches ? 'none' : ui.screen === 'ride' && ui.input.device === 'touch' ? 'translateX(12px)' : 'translateY(-12px)';
    this.board.firstChild.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none', offset: 0.07 }, { opacity: 1, transform: 'none', offset: 0.9 }, { opacity: 0, transform: 'none' }], { duration: 2300, easing: 'ease-out' });
  }
}
