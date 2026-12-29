// The radio: which station is on, the songs the player brought along, and the board that says so for two seconds. The sign, the wheel and
// the lists that are pressed are in stereo.js. What there is to choose from is in stations.js, how it sounds in audio.js.
import { h, flag } from './plates.js';
import { STATIONS, stationOf } from './stations.js';
import { Shelf } from './radio.js';
import { markOf } from './marks.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const radioMark = () => markOf('radio');

export class Dial {
  constructor(ui) {
    this.ui = ui; this.id = 'front'; this.has = 0; // songs on the player's own shelf
    this.names = []; this.on = -1; this.song = ''; this.shuffle = false; // them, which of them is up, and what a file is called while it plays
    this.stations = STATIONS.filter((s) => s.id !== 'own' || Shelf.works);

    // The board on the ride, with the stations on either side of it.
    this.sayFreq = h('b', 'let'); this.sayName = h('div', 'let'); this.sayAbout = h('p');
    this.before = h('span'); this.after = h('span');
    this.board = h('div', 'note station', h('div', 'board', this.sayFreq, h('div', '', this.sayName, this.sayAbout), h('div', 'sides', this.before, this.after)));
    this.turn('front');
  }

  // The station after this one. On the ride the player's own is passed over while there is nothing on the shelf.
  next(by = 1, all = false) {
    const list = this.stations.filter((s) => all || s.id !== 'own' || this.has || s.id === this.id), n = list.length;
    return list[(list.findIndex((s) => s.id === this.id) + by + n) % n].id;
  }
  known(id) { return id !== 'own' && this.stations.some((s) => s.id === id) ? id : 'front'; }

  turn(id) { this.id = id; this.write(); }
  stock(count, names = [], on = -1) { this.has = count; this.names = names; this.on = on; this.write(this.song); }
  setShuffle(on) { this.shuffle = on; this.ui.stereo?.refresh(); }

  // What a station is, in words. `song` is what plays from the shelf at the moment.
  says(id = this.id) {
    const s = stationOf(id);
    return id !== 'own' ? s : { ...s, about: (this.id === 'own' && this.song) || (this.has ? `${this.has} ${this.has === 1 ? 'song' : 'songs'} on the shelf` : s.about) };
  }
  write(song = '') {
    this.song = song;
    const { freq, name, about } = this.says();
    this.sayFreq.textContent = freq; this.sayName.textContent = name; this.sayAbout.textContent = about;
    this.before.textContent = `\u25c2 ${stationOf(this.next(-1)).name}`; this.after.textContent = `${stationOf(this.next(1)).name} \u25b8`;
    this.ui.stereo?.refresh();
  }
  // Makes room for the sign of a zone, which is up until then.
  make(until) { if (until > performance.now()) flag(this.board, 'under', true); }
  // Up for two seconds: on the ride under the middle of the top edge, or beside the button that was pressed. Over a menu it goes to the corner,
  // out of the way of the signpost. Where the radio's own sign or its wheel is up, they say it themselves.
  show() {
    const { ui } = this;
    if (ui.stereo?.speaks()) return;
    flag(this.board, 'beside', ui.screen !== 'ride'); flag(this.board, 'under', false); this.make(ui.rideHud.signed);
    const from = calm.matches ? 'none' : ui.screen === 'ride' && ui.input.device === 'touch' ? 'translateX(12px)' : 'translateY(-12px)';
    this.board.firstChild.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none', offset: 0.07 }, { opacity: 1, transform: 'none', offset: 0.9 }, { opacity: 0, transform: 'none' }], { duration: 2300, easing: 'ease-out' });
  }
}
