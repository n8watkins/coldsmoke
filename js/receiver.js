// The radio page: the set on one side, with the whole dial as a ridge at night and a mast for every station, and on the other all there is to
// hear, a card for each station with its songs. What is on and the smaller boards are in dial.js, and how it sounds is up to tuner.js.
import { h, picture, flag, num } from './plates.js';
import { stationOf, songsOf, homeOf } from './stations.js';
import { clamp, rng } from './math.js';

const icon = (path) => picture(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`);
export const NEXT = 'M3 4v16l8.5-6.4V20L20 13.4V20h2.5V4H20v6.6L11.5 4v6.4z', BACK = 'M21 4v16l-8.5-6.4V20L4 13.4V20H1.5V4H4v6.6L12.5 4v6.4z';
const LOUD = 'M2 8.5h4.5L13 3v18l-6.5-5.5H2zM15.8 7.2l1.7-1.7a9.2 9.2 0 0 1 0 13l-1.7-1.7a6.8 6.8 0 0 0 0-9.6z';

// ---- The dial, as a picture --------------------------------------------------------------------------

// In its own units: as wide as the signpost, the line the mountains stand on and the scale begins at, and the lower edge.
const WIDE = 440, FOOT = 162, LOW = 190, LAND = 16;
const along = (freq) => 28 + (clamp(+freq || 98, 87.7, 107.9) - 87.7) / 20.2 * 384;

function ridge(list) {
  const r = rng(LAND), n = (v) => v.toFixed(1), tops = list.map((s) => ({ x: along(s.freq), y: FOOT - r.range(34, 62) })).sort((a, b) => a.y - b.y); // the low ones stand in front
  const peak = ({ x, y }) => {
    const d = FOOT - y, a = d * r.range(0.8, 1.15), b = d * r.range(0.8, 1.1), at = (u, v) => `${n(x + u)} ${n(y + v * d)}`, right = `L${at(b * 0.46, 0.47)} ${at(b * 0.34, 0.4)}`;
    return `<path fill="#a9c3d8" d="M${at(-a, 1)}L${at(-a * 0.52, 0.56)} ${at(-a * 0.4, 0.46)} ${at(0, 0)}L${at(b * 0.34, 0.4)} ${at(b * 0.46, 0.47)} ${at(b, 1)}z"/>
<path fill="#4a6b8c" d="M${at(0, 0)}L${at(-d * 0.07, 0.26)} ${at(d * 0.06, 0.4)} ${at(-d * 0.09, 0.6)} ${at(d * 0.07, 0.74)} ${at(-d * 0.02, 1)}L${at(b, 1)}${right}z"/>
<path stroke="#c3d9d6" stroke-width="1.7" d="M${at(0, 0)}v-15M${at(-4.2, 0)}m0-6h8.4M${at(-2.8, 0)}m0-10.5h5.6"/><circle class="lamp" cx="${n(x)}" cy="${n(y - 16)}" r="2.3"/>`;
  };
  const far = [0, 34, 71, 96, 140, 178, 206, 251, 290, 322, 361, 398, 440].map((x, i) => `${x} ${n(FOOT - (i % 2 ? r.range(26, 44) : r.range(8, 20)))}`).join(' ');
  const trees = Array.from({ length: 34 }, () => { const x = r() * WIDE, s = r.range(2.6, 4.8); return `M${n(x)} ${n(FOOT + 1 - s * 3.4)}l${n(s)} ${n(s * 3.6)}h-${n(s * 2)}z`; }).join('');
  const stars = Array.from({ length: 26 }, () => `<circle cx="${n(r() * WIDE)}" cy="${n(r() * 84)}" r="${n(r.range(0.5, 1.1))}"/>`).join('');
  const marks = Array.from({ length: 21 }, (_, i) => `M${n(along(88 + i))} ${FOOT}v${i % 4 ? 5 : 9}`).join(''), numbers = [88, 92, 96, 100, 104, 108].map((f) => `<text x="${n(along(f))}" y="${LOW - 6}">${f}</text>`).join('');
  return { tops, svg: picture(`<svg viewBox="0 0 ${WIDE} ${LOW}" aria-hidden="true"><path fill="#0d2036" d="M0 0h${WIDE}v${FOOT}H0z"/><g fill="#f4f8fb">${stars}</g>
<path fill="#1d7f6a" d="M0 66C70 14 130 78 214 44S338 22 440 52v26c-88-22-150 10-226 26S76 74 0 104z"/><path fill="#35c987" d="M0 74C70 28 132 84 214 56s124-26 226-2v9c-90-20-148 10-226 21S72 54 0 90z"/>
<path fill="#22405f" d="M0 ${FOOT}V${FOOT - 12}L${far} V${FOOT}z"/>${tops.map(peak).join('')}
<g class="waves" fill="none" stroke="#ffc21a" stroke-width="2.6" stroke-linecap="round">${[8, 14, 20].map((d) => { const k = n(d * 0.72); return `<path d="M-${k}-${k}a${d} ${d} 0 0 0 0 ${k * 2}M${k}-${k}a${d} ${d} 0 0 1 0 ${k * 2}"/>`; }).join('')}</g>
<path fill="#0b211b" d="M0 ${FOOT - 3}q60-5 120-1t120-2 200 3V${LOW}H0z${trees}"/><path fill="#cf2e24" d="M424 ${FOOT + 2}v-9l7-6 7 6v9z"/><path fill="#ffc21a" d="M429 ${FOOT - 5}h4v4h-4z"/>
<path stroke="#c3d9d6" stroke-width="1.6" d="${marks}"/><g fill="#c3d9d6" text-anchor="middle">${numbers}</g></svg>`) };
}

// ---- The page -------------------------------------------------------------------------------------------

export class Receiver {
  constructor(dial) { this.dial = dial; this.ui = dial.ui; this.senders = new Map(); this.tunes = new Map(); }

  // Called while the signpost is built, with its tools.
  sheet({ mark, go }) {
    const { ui, dial } = this, does = (name, value) => () => { ui.sound('click'); ui.fn(name, value); };
    this.list = dial.stations.filter((s) => s.id !== 'none' && s.id !== 'own' && s.id !== 'all');

    // The set.
    const { svg, tops } = ridge(this.list); this.waves = svg.querySelector('.waves'); this.tops = tops; this.needle = h('i', 'needle');
    this.view = h('div', 'ridge', { onclick: (e) => this.turn(e) }, svg, this.needle);
    this.freq = h('b'); this.from = h('span'); this.title = h('div', 'let'); this.more = h('small');
    this.back = h('button', '', { type: 'button', 'aria-label': 'Previous song', onclick: does('skip', -1) }, icon(BACK));
    this.on = h('button', '', { type: 'button', onclick: does('skip', 1) }, h('span', '', 'Next song'), icon(NEXT));
    this.mix = h('button', '', { type: 'button', role: 'switch', onclick: () => { ui.sound('click'); dial.setShuffle(!dial.shuffle); ui.fn('shuffle', dial.shuffle); } }, 'Shuffle');
    this.volume = h('input', 'slide', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': 'Music volume', onchange: () => ui.sound('click'),
      oninput: (e) => { ui.setSettings({ music: e.target.value / 100 }); ui.fn('volume', { music: ui.settings.music, effects: ui.settings.effects }); } });
    this.hush = h('button', '', { type: 'button', hidden: true, onclick: () => { ui.setSettings({ muted: false }); ui.fn('mute', false); ui.sound('click'); } }, 'Sound is off. Turn it on');
    const set = h('div', 'board set', this.view, h('div', 'playing', { role: 'status' }, h('p', '', this.freq, this.from, this.more), this.title), h('div', 'turns', this.back, this.on, this.mix), h('div', 'loudness', icon(LOUD), this.volume, this.hush));

    // The programme.
    this.bars = h('i', 'bars', h('i'), h('i'), h('i'));
    const card = (s, ...more) => h('div', 'card', { role: 'group', 'aria-label': s.name, 'data-station': s.id }, this.sender(s), ...more); // not a class: "drop" is a button already
    const cards = this.list.map((s) => card(s, ...s.songs.map((x) => this.tune(x, s))));
    this.picker = dial.picker; this.pick = h('button', 'tune', { type: 'button', onclick: () => { ui.sound('click'); this.picker.click(); } }, h('span', '', 'Pick songs'));
    const [all, none, own] = ['all', 'none', 'own'].map((id) => dial.stations.find((s) => s.id === id));
    this.programme = h('div', 'programme', { onscroll: () => this.long() }, all && card(all), h('div', 'cards', ...cards),
      h('div', 'cards ends', none && card(none), own && card(own, this.pick, h('p', '', 'They stay on this device. Next visit, pick them again.'), this.picker)));
    if (all) this.senders.get('all').append(h('small', 'sum', `${num(songsOf('all').length)} songs`));

    const beside = () => (ui.form === 'pane' ? 250 : ui.column());
    return this.el = h('section', 'sheet receiver', { 'aria-label': 'Radio' }, mark('h2', 'mark', 'Radio', () => (ui.form === 'short' ? 46 : ui.form === 'tall' ? 48 : 74), { max: 120 }, beside), set, go('Done', () => ui._return(), beside), this.programme);
  }

  // The head of a card: turns the dial there. Where there is nothing to hear yet, it asks for some.
  sender(s) {
    const { ui, dial } = this, name = h('span', 'let'), about = h('span', 'about', s.about), b = h('button', 'sender', { type: 'button', value: s.id, onclick: () => {
      ui.sound('click'); if (s.id === 'own' && !dial.has) this.picker.click(); else if (s.id !== dial.id) ui.fn('station', s.id);
    } }, h('b', '', s.freq), h('span', 'what', name, about));
    this.paint(name, s.name, () => this.wide(s) - 80, () => (ui.form === 'tall' ? 19 : 21), { max: 92 });
    this.senders.set(s.id, b); if (s.id === 'own') this.mine = about; return b;
  }
  tune(x, s) {
    const { ui, dial } = this, b = h('button', 'tune', { type: 'button', value: x.id, onclick: () => { ui.sound('click'); if (x.id !== dial.song) ui.fn('song', { song: x.id, station: dial.id === 'all' ? 'all' : s.id }); } }, h('span', '', x.title));
    this.tunes.set(x.id, b); return b;
  }

  // ---- Sizes, in sign units. The page itself is laid out in ui.css ----
  get room() { const { ui } = this; return ui.form === 'wide' ? (ui.width - 56 * ui.unit) / ui.menu - 534 : ui.form === 'short' ? (ui.width - 28) / ui.unit - 438 : ui.room; }
  // How many cards stand side by side, and how wide they are. The ones that are not in the grid have half the page, or all of it.
  get cols() { return this.ui.form === 'tall' ? 2 : Math.max(2, Math.floor((this.room + 8) / 220)); }
  wide(s) { const n = s.id === 'all' ? 1 : s.id === 'none' || s.id === 'own' ? 2 : this.cols; return (this.room - 8 * (n - 1)) / n; }
  fit() { this.programme.style.setProperty('--cols', this.cols); }
  // While the signpost is being built nobody knows yet how large it will be.
  paint(...sign) { const { ui } = this; if (ui._later) ui._later.push(() => ui.letters.paint(...sign)); else ui.letters.paint(...sign); }

  // ---- What is on ----
  write() {
    if (!this.programme) return;
    const { ui, dial } = this, { id, song, has } = dial, now = dial.said(), mixed = id === 'all', still = id === 'none' || (id === 'own' && !has), mast = this.tops.length && homeOf(song);
    for (const [key, b] of this.senders) b.setAttribute('aria-pressed', key === id);
    const row = this.tunes.get(song), was = this.programme.querySelector('[aria-current]');
    if (row !== was) { was?.removeAttribute('aria-current'); row?.setAttribute('aria-current', 'true'); if (row) row.append(this.bars); else this.bars.remove(); }
    this.freq.textContent = now.freq; this.from.textContent = now.name; this.under(); this.paint(this.title, now.title, () => this.set(), () => (ui.form === 'wide' ? 40 : 32), { max: 108 });
    const x = id === 'none' ? 8 : id === 'own' ? 431 : along(mast?.freq), top = this.tops.find((t) => t.x === x);
    this.needle.style.transform = `translateX(${(x / WIDE * 100).toFixed(2)}%)`; this.waves.setAttribute('transform', top ? `translate(${top.x} ${top.y - 16})` : `translate(431 ${FOOT - 16})`);
    flag(this.view, 'off', still); this.back.disabled = still; this.on.disabled = still && id !== 'none'; // where there is no music, the next song is the first
    this.mix.disabled = mixed || id === 'none'; this.mix.textContent = mixed ? 'Shuffled' : 'Shuffle'; this.mix.setAttribute('aria-checked', mixed || dial.shuffle);
    this.pick.firstChild.textContent = has ? 'Pick others' : 'Pick songs'; if (this.mine) this.mine.textContent = id === 'own' || dial.line ? dial.line || now.about : has ? now.about : stationOf('own').about;
    if (row && ui.aside === 'radio') this.see(row, true);
  }
  // Room for the title on the set.
  set() { const { ui } = this; return ui.form === 'pane' ? ui.room / 2 - 40 : (ui.form === 'tall' ? ui.room : ui.form === 'short' ? 420 : 440) - 36; }
  heed({ music, muted }) { if (!this.volume) return; this.volume.value = Math.round(music * 100); this.volume.style.setProperty('--at', music); this.volume.hidden = !!muted; this.hush.hidden = !muted; }
  // It takes a moment until the band has the instruments for another song. What is over at once is not worth a word.
  waits(on) { clearTimeout(this.soon); if (on) this.soon = setTimeout(() => this.wait(true), 150); else this.wait(false); }
  wait(on) { this.waiting = on; if (this.el) flag(this.el, 'waits', on); this.under(); }
  under() { if (this.more) this.more.textContent = this.waiting ? 'Tuning up' : this.dial.id === 'all' ? stationOf('all').name : ''; }

  // Comes up with the ring on what is playing, and with that in sight.
  open() { this.write(); const first = this.tunes.get(this.dial.song) || this.senders.get(this.dial.id); setTimeout(() => { this.see(first); this.long(); }); return first; }
  see(el, slowly) {
    const { programme: p } = this, card = el?.closest('.card'); if (!card || !p.clientHeight) return;
    const a = card.offsetTop, b = a + card.offsetHeight, edge = 30; if (a >= p.scrollTop && b <= p.scrollTop + p.clientHeight) return;
    p.scrollTo({ top: a < p.scrollTop || b - a > p.clientHeight ? a - edge : b - p.clientHeight + edge, behavior: slowly && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  long() { const { ui, programme } = this; flag(programme, 'more', ui._scrolls(programme, 1)); flag(programme, 'less', ui._scrolls(programme, -1)); }

  // A finger on the picture turns the dial to the mast that is nearest, or to one of its ends.
  turn(e) {
    const r = this.view.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * WIDE, { dial, ui } = this;
    const spots = [...this.list.map((s) => [along(s.freq), s.id]), [6, 'none'], ...(dial.has ? [[434, 'own']] : [])], [, id] = spots.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
    ui.sound('click'); if (id !== dial.id) ui.fn('station', id);
  }
}
