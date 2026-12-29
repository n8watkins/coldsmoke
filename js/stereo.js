// The radio as it is pressed: the sign over every menu, the wheel of stations that it opens (on a phone a list), the board of the player's
// own songs, and the small wheel that a held button brings up on the way down. Which station is on is kept in dial.js, and it is only ever
// changed by asking the game: `station`.
import { h, picture, flag, ARROW } from './plates.js';
import { stationOf } from './stations.js';
import { markOf } from './marks.js';
import { ringOf, spot, aimed, around } from './wheel.js';

const AUDIO = 'audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac';
// Where the radio has a sign, or a button for it. The wardrobe and the room have no row for one, and on a phone get a small one in the corner.
const SIGNED = ['title', 'brief', 'pause', 'fitting', 'door', 'hall'];
const DEAD = 40; // how far from the middle somebody has to point before it is at a station, in sign units
const arrow = (way) => picture(`<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${ARROW[way]}"/></svg>`);
// What the two that are not on the ring are called on their plates.
const SHORT = { none: 'No music', own: 'Your own songs' };

export class Stereo {
  constructor(ui) {
    this.ui = ui; this.held = null; // { pick } while the wheel is up because a button is held
    this.shown = null;              // the station that somebody is pointing at, which the middle of the wheel tells of

    const twist = (by, label, way) => h('button', 'twist', { type: 'button', 'aria-label': label, onclick: () => this.tune(ui.dial.next(by, true)) }, arrow(way));
    // The sign.
    this.freq = h('b'); this.name = h('strong'); this.about = h('small'); this.cap = h('span', 'cap'); this.glyph = h('span', 'glyph');
    this.face = h('button', 'face', { type: 'button', 'aria-label': 'All radio stations', onclick: (e) => this.open(e.currentTarget) },
      this.freq, h('span', 'what', h('span', 'word', 'Radio', this.cap), this.name, this.about), this.glyph);
    this.sign = h('div', 'stereo', { role: 'group', 'aria-label': 'Radio', hidden: true }, h('i', 'post'),
      h('div', 'board set', twist(-1, 'Previous station', 'left'), this.face, twist(1, 'Next station', 'right')), this.silence());

    // The wheel.
    const own = (file) => { if (file.target.files.length) ui.fn('songs', [...file.target.files]); file.target.value = ''; };
    this.picker = h('input', '', { type: 'file', multiple: true, accept: AUDIO, hidden: true, tabIndex: -1, onchange: own });
    this.ringed = ringOf(ui.dial.stations);
    this.plates = [...this.ringed, ...['none', 'own'].map(stationOf).filter((s) => ui.dial.stations.includes(s))].map((s) => this.plate(s));
    this.quickPlates = this.ringed.map((s, i) => h('div', 'mini', { 'data-id': s.id }, h('kbd', '', i < 9 ? String(i + 1) : ''), markOf(s.id), h('span', '', s.name)));

    this.chips = [];
    this.quickName = h('strong'); this.quickHow = h('small');
    this.quick = h('div', 'quick', { hidden: true }, h('div', 'board hub', this.quickName, this.quickHow), ...this.quickPlates);
    this.quickPlates.forEach((el, i) => this.round(el, i, this.quickPlates.length));

    // Songs can be dropped on any menu. Taken or not, the browser must not open the file and leave the game for it.
    const files = (e) => e.dataTransfer?.types && [...e.dataTransfer.types].includes('Files');
    addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
    addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); if (ui.open && ui.dial.stations.some((s) => s.id === 'own')) ui.fn('songs', [...e.dataTransfer.files]); });
    addEventListener('pointermove', (e) => this.point(e), { passive: true });
    addEventListener('keydown', (e) => { const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (n && !this.quick.hidden && this.ringed[n - 1]) { e.preventDefault(); this.aim(this.ringed[n - 1].id); } });
  }

  // 'Sound is off', and the way to put it on again. Wherever the radio is shown.
  silence() {
    const on = () => { const { ui } = this; if (ui.settings.muted) { ui.setSettings({ muted: false }); ui.fn('mute', false); } if (!ui.settings.music) { ui.setSettings({ music: 0.7 }); ui.fn('volume', { music: 0.7, effects: ui.settings.effects }); } ui.sound('click'); };
    const el = h('p', 'silent', { hidden: true }, h('span', '', 'Sound is off'), h('button', '', { type: 'button', onclick: on }, 'Turn on'));
    (this.silent ||= []).push(el);
    return el;
  }

  plate(s) {
    const freq = h('b', '', s.freq), el = h('button', `plate ${SHORT[s.id] ? 'apart' : 'on-ring'}`, { type: 'button', role: 'radio', value: s.id, onclick: () => this.choose(s.id) },
      markOf(s.id), freq, h('span', 'what', h('strong', '', SHORT[s.id] || s.name), h('small', '', s.about)));
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.preview(s.id); });
    el.addEventListener('pointerleave', () => this.preview(null));
    el.addEventListener('focus', () => { this.preview(s.id); if (this.held) this.held.pick = s.id; });
    return el;
  }
  round(el, i, n) { const [x, y] = spot(i, n); el.style.setProperty('--x', x.toFixed(4)); el.style.setProperty('--y', y.toFixed(4)); }

  // A small button for the rows of boards, where there is no room for the sign. `always` also where there is.
  chip(always = false) {
    const freq = h('b'), el = h('button', `board small tune${always ? ' always' : ''}`, { type: 'button', onclick: (e) => this.open(e.currentTarget) }, markOf('radio'), h('span', '', 'Radio'), freq);
    this.chips.push(freq);
    return el;
  }

  // The two sheets: the wheel, and the songs on the shelf.
  sheets({ mark, go, cut, slider }) {
    const button = (cls, text, onclick) => h('button', `plain ${cls}`, { type: 'button', onclick: () => { this.ui.sound('click'); onclick(); } }, text);
    const skip = (by, label, way) => h('button', 'twist', { type: 'button', 'aria-label': label, onclick: () => this.ui.fn('skip', by) }, arrow(way));
    this.bigFreq = h('b'); this.bigName = h('strong'); this.bigAbout = h('small');
    this.mix = button('mix', 'Shuffle', () => { const on = !this.ui.dial.shuffle; this.ui.dial.setShuffle(on); this.ui.fn('shuffle', on); });
    this.mix.setAttribute('role', 'switch');
    this.listed = button('listed', 'Your songs', () => this.ui._songs());
    this.songctl = h('div', 'songctl', skip(-1, 'Previous song', 'left'), skip(1, 'Next song', 'right'), this.mix, this.listed);
    this.slide = slider('music', 'Music volume'); this.level = h('b');
    this.loudness = h('label', 'vol', h('span', '', 'Music'), this.slide, this.level);
    this.ring = h('div', 'ring', ...this.plates.filter((p) => p.className.includes('on-ring')));
    this.ringed.forEach((_, i) => this.round(this.ring.children[i], i, this.ringed.length));
    this.stations = h('div', 'stations', { role: 'radiogroup', 'aria-label': 'Radio station' }, this.ring);
    const apart = h('div', 'apart-row', ...this.plates.filter((p) => !p.className.includes('on-ring')));
    this.done = go('Done', () => this.ui._return());
    this.sheet = h('section', 'sheet dialing', { 'aria-label': 'Radio', onclick: (e) => { if ([this.sheet, this.stations, this.ring].includes(e.target)) this.ui._return(); } },
      mark('h2', 'mark', 'Radio', cut(62, 40), { max: 120 }), this.stations,
      h('div', 'board hub', h('div', 'now', { role: 'status' }, this.bigFreq, this.bigName, this.bigAbout), apart, this.songctl, this.loudness, this.silence(), this.picker),
      this.done);

    this.list = h('ul', 'board songs-list');
    this.shelved = h('section', 'sheet shelved', { 'aria-label': 'Your songs' }, mark('h2', 'mark', 'Your songs', cut(62, 40), { max: 112 }), this.list,
      h('div', 'board stays', button('add', 'Add songs', () => this.picker.click()), h('p', '', 'They stay on this device. Next visit, pick them again.')),
      go('Done', () => this.ui._return()));
    return { radio: this.sheet, songs: this.shelved };
  }

  // Ask for a station. The player's own with nothing on the shelf opens the file chooser at once, while this is still their own press.
  tune(id) {
    const { ui } = this;
    if (id === 'own' && !ui.dial.has) this.picker.click();
    ui.fn('station', id);
  }
  choose(id) { this.shown = null; this.tune(id); this.refresh(); }
  preview(id) { this.shown = id; this.tell(); }

  tell() {
    if (!this.bigFreq) return;
    const id = this.shown || this.ui.dial.id, { freq, name, about } = this.ui.dial.says(id);
    this.bigFreq.textContent = freq; this.bigName.textContent = id === 'none' ? SHORT.none : name; this.bigAbout.textContent = about;
  }

  refresh() {
    const { ui } = this, { dial, settings } = ui;
    if (!dial) return;
    const { freq, name, about } = dial.says(), quiet = !!settings.muted || !settings.music;
    this.freq.textContent = freq; this.name.textContent = dial.id === 'none' ? 'No music' : name; this.about.textContent = about;
    if (this.glyph.dataset.id !== dial.id) { this.glyph.dataset.id = dial.id; this.glyph.replaceChildren(markOf(dial.id)); }
    for (const el of this.chips) el.textContent = freq;
    for (const el of this.silent) el.hidden = !quiet;
    for (const p of this.plates) p.setAttribute('aria-checked', p.value === dial.id);
    if (!this.bigFreq) return;
    this.songctl.hidden = !dial.has; this.mix.setAttribute('aria-checked', dial.shuffle);
    this.loudness.hidden = quiet; this.level.textContent = Math.round((settings.music ?? 0) * 100);
    this.tell(); this.songsList();
  }

  songsList() {
    const { dial } = this.ui, was = this.listedAs, is = JSON.stringify([dial.names, dial.on, dial.id === 'own']);
    if (was === is || this.ui.aside !== 'songs') return;
    this.listedAs = is;
    const at = [...this.list.querySelectorAll('button')].indexOf(document.activeElement);
    this.list.replaceChildren(...(dial.names.length ? dial.names.map((name, i) => h('li', '',
      h('button', 'song', { type: 'button', ...(i === dial.on && dial.id === 'own' && { 'aria-current': 'true' }), onclick: () => { this.ui.sound('click'); this.ui.fn('song', i); } }, name),
      h('button', 'drop-song', { type: 'button', 'aria-label': `Remove ${name}`, onclick: () => { this.ui.sound('back'); this.ui.fn('unsong', i); } }, 'Remove'))) : [h('li', 'none', 'No songs yet.')]));
    if (at >= 0) { const all = this.list.querySelectorAll('button'); (all[Math.min(at, all.length - 1)] || this.shelved.querySelector('.add')).focus({ preventScroll: true }); }
  }

  // ---- Where it is shown --------------------------------------------------------------

  get up() { return SIGNED.includes(this.ui.screen) && !this.ui.aside; }
  // Whether what is on can be read without the board that passes.
  speaks() { return this.ui.aside === 'radio' || this.ui.aside === 'songs' || (this.up && this.ui.form !== 'tall' && this.ui.form !== 'short') || !this.quick.hidden; }

  sync() {
    const { ui } = this;
    this.sign.hidden = !this.up;
    this.sign.dataset.on = ui.screen || '';
    if (ui.screen !== 'ride') { this.quick.hidden = true; }
    if (ui.aside !== 'radio') { if (this.held && ui.screen !== 'ride') this.held = null; this.shown = null; }
    const listening = ui.aside === 'radio' || ui.aside === 'songs';
    if (listening !== !!this.listening) { this.listening = listening; ui.fn('audition', listening); }
    this.listedAs = null;
    this.refresh();
  }

  // ---- The wheel -----------------------------------------------------------------------

  get canOpen() { const { ui } = this; return !ui.aside && (SIGNED.includes(ui.screen) || ui.screen === 'results'); }
  open(opener) {
    const { ui } = this;
    if (!this.canOpen) return;
    const now = this.plates.find((p) => p.value === ui.dial.id) || this.plates[0];
    ui._cover('radio', opener, now);
    ui.input.aim = (x, y) => { const i = aimed(x, y, this.ringed.length); if (i != null && !this.listing) this.plates.find((p) => p.value === this.ringed[i].id).focus({ preventScroll: true }); };
    flag(ui.root, 'keys', ui.input.device === 'gamepad' || 'keys' in ui.root.dataset);
  }
  // Left and right go round the ring like a knob. False where that is not for us.
  turn(el, by) {
    if (this.listing || !el?.className?.includes('on-ring')) return false;
    const id = around(this.ringed.map((s) => s.id), el.value, by);
    this.plates.find((p) => p.value === id).focus({ preventScroll: true });
    return true;
  }

  // A page too small for a ring gets the list.
  fit(w, high, form, u) {
    const ringed = form === 'wide' && w >= 880 && high >= 540, unit = ringed ? Math.max(0.72, Math.min(w / 1100, high / 720, 1.7)) : u;
    this.listing = !ringed;
    for (const sheet of [this.sheet, this.shelved]) sheet.style.setProperty('--u', `${unit.toFixed(4)}px`);
    flag(this.sheet, 'list', !ringed);
    this.quick.style.setProperty('--u', `${Math.max(0.6, Math.min(u, w / 940, high / 620)).toFixed(4)}px`);
  }

  // ---- A button that is held -------------------------------------------------------------

  // On the ride a small wheel comes up and the ride goes on; over a menu the whole one. Let go, and what was pointed at is on.
  hold(down, by, meant = true) {
    const { ui } = this;
    if (down) {
      if (ui.screen === 'ride') { this.held = { pick: null, by }; this.quick.hidden = false; this.aim(null); }
      else if (this.canOpen) { this.open(document.activeElement); this.held = { pick: null, by }; }
      return;
    }
    const held = this.held, quick = !this.quick.hidden;
    this.held = null; this.quick.hidden = true;
    for (const p of this.plates) flag(p, 'aim', false);
    if (!held || !meant || !held.pick || (!quick && ui.aside !== 'radio')) return;
    this.tune(held.pick);
    if (!quick) ui._return();
  }
  aim(id) {
    if (this.held) this.held.pick = id;
    for (const el of this.quickPlates) flag(el, 'aim', el.dataset.id === id);
    for (const el of this.plates) flag(el, 'aim', !!this.held && el.value === id);
    for (const el of this.quickPlates) flag(el, 'on', el.dataset.id === this.ui.dial.id);
    if (!this.quick.hidden) {
      const { name } = this.ui.dial.says(id || this.ui.dial.id);
      this.quickName.textContent = name;
      this.quickHow.textContent = this.held?.by === 'pad' ? 'Point with the right stick' : 'Point, or press a number';
    } else this.preview(id);
  }
  // The mouse, from the middle of whichever wheel is up because a button is held.
  point(e) {
    if (!this.held || e.pointerType === 'touch') return;
    const quick = !this.quick.hidden;
    if (!quick && (this.listing || this.ui.aside !== 'radio')) return;
    const box = (quick ? this.quick : this.ring).getBoundingClientRect(), dx = e.clientX - (box.left + box.width / 2), dy = e.clientY - (box.top + box.height * (quick ? 0.5 : 0.47));
    const i = aimed(dx, dy, this.ringed.length, DEAD * this.ui.unit, 1.7);
    this.aim(i == null ? null : this.ringed[i].id);
  }
  // Once a frame on the ride, for the stick.
  frame() {
    if (this.quick.hidden || this.held?.by !== 'pad') return;
    const [x, y] = this.ui.input.stick, i = aimed(x, y, this.ringed.length, 0.6);
    if (i != null && this.ringed[i].id !== this.held.pick) this.aim(this.ringed[i].id);
  }
}
