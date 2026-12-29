// Everything drawn over the canvas: loading, title, the ride, pause, results and the on-screen controls.
//
// It is all trail signage: flat boards with lettering cut to fit them. Yellow means now (the trick that just landed, the one
// button that matters), spruce is standing information, red is trouble, and a pointed end always points at something.
// Sizes are in sign units (`--u` in ui.css), so one set of numbers covers a phone and a cinema display.
import { rng, clamp, lerp } from './math.js';
import { stickSteer, stickPitch } from './input.js';
import { planCourse } from './course.js';
import { AVALANCHE, ENDLESS, TRIPS, ZONES, levelOf } from './levels.js';
import { TASTES } from './chain.js';
import { medalFor } from './goals.js';
import { MOVES, SCENE, moveOf, riding, scene, tile } from './moves.js';
import { GEARS, NAMES, known, said } from './gear.js';
import { RunMap } from './runmap.js';
import { Dial, radioMark } from './dial.js';
import { Stereo } from './stereo.js';
import { Lobby } from './lobby.js';
import { Today, fits, leaf, made, note, onward, where } from './today.js';
import { dayLevel } from './daily.js';
import { Talk } from './talk.js';
import { Closet } from './wardrobe.js';
import { pictureOf, outfitVars } from './swatches.js';
import { READY, dress, putOn, readLook, readyOf, same } from './looks.js';
import { h, picture, flag, num, clock, count, away, units, CODE_COLOUR, GRADE, codeSvg, codeOf, viewOf, countryOf, bust, medalDisc, tick, ARROW, ARROWS, key, stickCap, LEFT_HAND, ON_ARROWS, ON_PAD, UNDER_THUMB, PUSH,
  LIGHTS, lamp, POSTER, trail, trailMap } from './plates.js';

const FONTS = 'https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,800&family=Overpass:wght@600..700&display=swap';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- Small helpers ------------------------------------------------------------------------------

// Bars are driven every frame, from strings made once.
const SCALE_X = Array.from({ length: 101 }, (_, i) => `scaleX(${i / 100})`);
const SCALE_Y = Array.from({ length: 101 }, (_, i) => `scaleY(${i / 100})`);

// ---- Lettering ----------------------------------------------------------------------------------

const NARROW = 50, WIDE = 150; // ends of the typeface's width axis, in percent
const ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -,.+\'éèêôäöüøå';

// A signwriter fits a name to its board by changing the width of the letters, not their height. The type is a variable
// font, so we can do the same. Its width axis is linear: two readings per character, taken once, give the length of any
// line at any setting, and nothing has to be measured during the ride. With a fallback font, size does the job instead.
class Signwriter {
  constructor(root) {
    this.root = root;
    this.em = new Map();     // character -> [advance at NARROW, advance at WIDE], in ems
    this.signs = new Map();  // lettering that stays up, redone when the font arrives
    this.measure(ALPHABET);
  }

  measure(text) {
    const box = h('div', 'let'), rows = [];
    box.style.cssText = 'position:absolute;visibility:hidden;width:0;height:0;overflow:hidden;font-size:50px';
    for (const ch of new Set(text)) for (const stretch of [NARROW, WIDE]) {
      const s = h('span', '', ch.repeat(10));
      s.style.cssText = `position:absolute;font-stretch:${stretch}%`;
      box.append(s);
      rows.push([ch, s]);
    }
    this.root.append(box);
    for (let i = 0; i < rows.length; i += 2) this.em.set(rows[i][0], [rows[i][1], rows[i + 1][1]].map((s) => s.getBoundingClientRect().width / 500));
    box.remove();
  }

  // One line across `width`, at `size` if it can be done. Short names may `grow` taller to fill the board.
  fit(text, width, size, { grow = 1, max = WIDE } = {}) {
    let a = 0, b = 0;
    for (const ch of text) { if (!this.em.has(ch)) this.measure(ch); const w = this.em.get(ch); a += w[0]; b += w[1]; }
    const supple = b > a * 1.2, at = (stretch) => (supple ? a + (b - a) * (stretch - NARROW) / (WIDE - NARROW) : a);
    if (at(max) * size < width) size = Math.min(size * grow, width / at(max));
    const stretch = supple ? clamp(NARROW + (WIDE - NARROW) * (width / size - a) / (b - a), NARROW, max) : 100;
    return { text, stretch, size: Math.min(size, width / at(stretch)) };
  }

  // One line while the letters stay comfortable, otherwise two, broken where both fill the board best.
  lines(text, width, size) {
    const one = this.fit(text, width, size, { grow: 1.3 }), words = text.split(' ');
    if (words.length < 2 || (one.size > size * 0.99 && one.stretch >= 64)) return [one];
    let best = null, least = Infinity;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i), words.slice(i)].map((w) => this.fit(w.join(' '), width, size));
      const cost = pair.reduce((s, l) => s + Math.abs(l.stretch - 92) + (size / l.size - 1) * 500, 0);
      if (cost < least) { least = cost; best = pair; }
    }
    return best;
  }

  put(el, line) {
    el.textContent = line.text;
    el.style.fontSize = units(line.size);
    el.style.fontStretch = `${line.stretch.toFixed(1)}%`;
    return el;
  }

  // Lettering that stays on the wall: remembered so it can be cut again for a new font or a new width.
  // `width` and `size` can be functions, for boards that change with the form of the page.
  paint(el, text, width, size, options) {
    this.signs.set(el, { text, width, size, options });
    const now = (v) => (typeof v === 'function' ? v() : v);
    return this.put(el, this.fit(text, now(width), now(size), options));
  }
  forget(box) { for (const el of box.querySelectorAll('.let')) this.signs.delete(el); }
  repaint() { for (const [el, s] of this.signs) this.paint(el, s.text, s.width, s.size, s.options); }
  recut() { this.em.clear(); this.measure(ALPHABET); this.repaint(); }
}

// ---- Movement -----------------------------------------------------------------------------------

// Boards are hammered on: thrown at the post, a hard stop, a short rattle. `power` is how hard, `turn` which way it tips.
function slam(el, delay = 0, power = 1, turn = 1) {
  if (calm.matches) return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay, fill: 'backwards' });
  return el.animate([
    { opacity: 0, transform: `translate(${-26 * power * turn}px, ${-22 * power}px) rotate(${-5 * power * turn}deg) scale(${1 + 0.42 * power})`, easing: 'cubic-bezier(.5, 0, .9, .5)' },
    { opacity: 1, offset: 0.18 },
    { opacity: 1, transform: `translateY(2px) rotate(${0.9 * power * turn}deg) scale(${1 - 0.025 * power})`, offset: 0.42, easing: 'ease-out' },
    { transform: `rotate(${-0.45 * power * turn}deg) scale(${1 + 0.012 * power})`, offset: 0.68, easing: 'ease-in-out' },
    { opacity: 1, transform: 'none' },
  ], { duration: 270, delay, fill: 'backwards' });
}

// Knocked loose at one end, then gone.
function fall(el, delay = 0, turn = 1) {
  const o = { duration: calm.matches ? 120 : 330, delay, fill: 'forwards' };
  if (calm.matches) return el.animate([{ opacity: 1 }, { opacity: 0 }], o);
  return el.animate([
    { opacity: 1, transform: 'none', easing: 'cubic-bezier(.2, 0, .7, .6)' },
    { opacity: 1, transform: `translate(2px, 8px) rotate(${6 * turn}deg)`, offset: 0.36, easing: 'cubic-bezier(.4, 0, 1, .8)' },
    { opacity: 0, transform: `translate(${18 * turn}px, 150px) rotate(${19 * turn}deg)` },
  ], o);
}

// Paid in: up into the score, and gone.
function rise(el, delay = 0) {
  const there = calm.matches ? 'none' : 'translateY(-50px) scale(.75)';
  return el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: there }], { duration: 190, delay, easing: 'ease-in', fill: 'forwards' });
}

const bump = (el, by = 1.16) => calm.matches || el.animate([{ transform: `scale(${by})` }, { transform: 'scale(.985)', offset: 0.6 }, { transform: 'none' }], { duration: 230, easing: 'ease-out' });

// ---- Words and pictures -------------------------------------------------------------------------

// What went wrong, and what to do about it next time.
const CRASH = {
  tree: ['Hit a tree', 'Hold {down} to slow down where they stand close.'],
  rock: ['Hit a rock', 'Steer round it, or jump over it.'],
  wall: ['Rode into the rock', 'Steer along a wall, not at it.'],
  post: ['Hit something solid', 'Steer round it.'], // a lift tower, a building, the groomer, a sign
  bear: ['Ran into a bear', 'Give them room. They were here first.'],
  chase: ['Caught by a bear', 'Keep riding and it gives up.'],
  shove: ['Shoved by a bear', 'When it growls, it is time to go.'],
  rider: ['Ran into another rider', 'Whoever is in front has the right of way.'],
  gap: ['Fell in the crevasse', 'Take the big ramp in the middle. It carries you across.'],
  sideways: ['Landed sideways', 'Let go of the spin a little sooner.'],
  over: ['Flipped too far', 'Let go of the flip a little sooner.'],
  short: ['Not all the way round', 'Let go sooner, or save the flip for a bigger jump.'],
  hard: ['Landed too hard', 'Brake a little before you take off.'],
  ground: ['Bad landing'],
};
// How the avalanche behind them is to be taken: from here on it is close, and from here on there is nothing else to think of. It has to be a little
// further off again before the sign calms down, or it would flicker.
const CLOSE = 45, DIRE = 20;
export const nearBy = (gap, was = 'far') => (gap < DIRE + (was === 'dire') * 3 ? 'dire' : gap < CLOSE + (was !== 'far') * 4 ? 'near' : 'far');
// And what the board at the end says of it: it had them, or they had had enough before that. [how it went, where]
const fate = ({ caught, mountains: n }) => (caught ? ['It got you', n > 1 ? `On mountain ${n}` : 'On the first mountain'] : ['Called it a day', `It never got you${n > 1 ? ` in ${n} mountains` : ''}`]);
const LANDING = { perfect: 'Perfect landing', clean: 'Clean landing', sketchy: 'Sketchy landing' };
const NEAR = { tree: 'Tree', rock: 'Rock', bear: 'Bear', rider: 'Rider' };
const CONDITIONS = { dawn: 'First light', bluebird: 'Bluebird', aurora: 'Northern lights' };

// A goal where there is little room: '15 gates', 'Backflip', '130 km/h'. Three of a kind share the last one's word.
const ask = (g) => (g.unit === 'points' ? `${num(g.of)} points` : g.unit === 'km/h' ? `${g.of} km/h` : g.unit === 'count' && g.of > 1 ? `${g.of} ${g.short.toLowerCase().replace(' tried', '')}` : g.short);
const asks = (goals) => goals.map((g, i) => (i < goals.length - 1 && goals.every((o) => o.unit === 'points') ? num(g.of) : ask(g)));
// How it stands on the way: [its name, how far along].
function stands({ short, unit, of, at = 0, done, lost }) {
  if (done || lost) return [short, lost ? 'Next time' : ''];
  if (unit === 's') return [short, `${clock(Math.max(0, of - at))} left`];
  return [short, unit === 'count' && of === 1 ? '' : `${num(Math.floor(at))}/${num(of)}${unit === 'km/h' ? ' km/h' : unit === 'm' ? ' m' : ''}`];
}
// And once the run is over: what was missing.
function missed({ unit, of, at = 0, lost, fault }, r) {
  if (unit === 'points') return r.score >= of ? `${num(at)} by your own hand` : `${num(of - at)} to go`; // the mountain hands out some by itself, see goals.js
  if (unit === 's') { const over = Math.max(1, Math.ceil(r.time - of)); return `${over < 60 ? `${over} s` : clock(over)} too slow`; }
  if (unit === 'km/h') return `${num(Math.floor(at))} km/h`;
  if (unit === 'm') return `${at.toFixed(1)} m`;
  if (unit === 'marks') return `${num(at)} marks`;
  if (of > 1) return `${num(at)} of ${num(of)}`;
  return lost ? fault || (count(r.crashes) === 1 ? '1 crash' : `${count(r.crashes)} crashes`) : 'Not yet';
}
// From 0 to 1: how close it was.
function nearly({ unit, of, at = 0, lost, fault }, r) {
  if (unit === 's') return clamp(1 - (r.time - of) / of * 2, 0, 1);
  if (unit === 'km/h') return clamp((at / of - 0.5) * 2, 0, 1);
  if (of > 1) return clamp(at / of, 0, 1);
  return lost && !fault && count(r.crashes) === 1 ? 0.8 : 0;
}
const low = (text) => text[0].toLowerCase() + text.slice(1), high = (text) => text[0].toUpperCase() + text.slice(1);
const alike = (goals) => goals.length > 1 && goals.every((g) => g.tip === goals[0].tip);

// ---- Mountain names -----------------------------------------------------------------------------

// Peaks are named for what they look like, what lives on them, who first climbed them and who had the map that day.
// `w` is how often each tradition comes up.
const words = (list) => list.split(', ');
const PLACES = [
  { w: 6, join: ' ', first: words('Kestrel, Raven, Marten, Lynx, Goshawk, Ermine, Osprey, Magpie, Wolverine, Heron, Badger, Stag, Lantern, Copper, Ember, Juniper, Harrier, Tamarack, Rowan, Bramble, Flint, Cinder, Sable, Larch, Bracken, Candle'),
    last: words('Horn, Spire, Crown, Shoulder, Tooth, Dome, Ridge, Head, Step, Fang, Needle, Table, Blade, Beak, Notch, Anvil') },
  { w: 4, join: '', first: words('Mount Alder, Mount Winter, Mount Ash, Mount Thorn, Mount Hart, Mount Pen, Mount Kil, Mount Dun, Mount Wether, Mount Stan, Mount Hol, Mount Brack, Mount Carn, Mount Ravens, Mount Ostler'),
    last: words('bourne, worth, more, hallow, wick, croft, den, stead, mere, garth, shaw') },
  { w: 2, join: ' ', first: ['The'], last: words("Bellringer, Ferryman, Old Weaver, Night Watchman, Tollkeeper, Candlestick, Quiet Brother, Long Sister, Lamplighter, Broken Anvil, Sleeping Hound, Pilgrim, Crooked Steeple, Winter King, Patient Monk, Blind Fiddler, Stonecutter, Iron Bishop, Three Aunts, Last Witness, Empty Chair, Clockmaker, Glassblower, Two Judges, Ploughman, Weathercock") },
  { w: 2, join: "'s ", first: words('Widow, Miller, Shepherd, Tinker, Drummer, Surveyor, Trapper, Sexton, Piper, Hermit, Smuggler, Falconer'), last: words('Crown, Tooth, Chair, Needle, Ladder, Shoulder, Step, Table, Bell, Pulpit, Hat, Elbow') },
  { w: 3, join: ' ', first: words('Aiguille, Pointe, Tête, Grand Bec, Dent, Roc, Crête, Pic'),
    last: words("du Vieux Loup, du Renard, du Berger, de Minuit, des Trois Vents, de la Lanterne, du Grand Tétras, de la Belette, du Sonneur, des Corbeaux, du Braconnier, du Meunier, du Colporteur, de l'Hermine, de la Chouette, du Charbonnier, du Vent Fou") },
  { w: 3, join: '', first: words('Dohlen, Glocken, Schatten, Krähen, Wolken, Hasen, Nacht, Frost, Föhren, Mönchs, Fuchs, Stern, Silber, Eulen, Luchs, Marder'), last: words('horn, spitze, kogel, kopf, nadel, wand, stein, zahn, joch') },
  { w: 2, join: ' ', first: words('Cima, Punta, Corno, Becco, Torre'), last: words("della Volpe, del Corvo, dei Tre Venti, dell'Alba, della Civetta, del Fabbro, della Lince, del Campanaro, delle Rondini, del Gelo, della Lanterna, dei Pastori, del Merlo, delle Ombre") },
  { w: 2, join: '', first: words('Ravn, Kråke, Ulve, Måke, Rype, Jerv, Orre, Tåke, Hauke, Gaupe, Falke, Vinter'), last: words('tinden, nebba, hornet, skardet, fonna, toppen, eggen, nuten') },
  { w: 1, join: ' ', first: words('Cerro, Pico, Nevado'), last: words('del Zorro, del Herrero, de los Vientos, de la Lechuza, del Silbador, de las Campanas, del Farolero, de la Escarcha') },
];
export function mountainName(seed) {
  const r = rng(Math.imul(seed | 0, 2654435761) ^ 0x51ed), total = PLACES.reduce((s, p) => s + p.w, 0);
  let k = r() * total;
  const p = PLACES.find((q) => (k -= q.w) < 0);
  return r.pick(p.first) + p.join + r.pick(p.last);
}

// ---- The interface ------------------------------------------------------------------------------

export class UI {
  constructor(root, bus, input) {
    Object.assign(this, { root, bus, input });
    root.classList.add('cs');
    this.settings = { quality: 'auto', music: 0.7, effects: 0.8, muted: false, keys: true, gear: 'board' };
    this.info = { mountain: '', conditions: [], condition: null };
    this.fn = () => {};
    this.open = null;            // the menu that has the keys, or null while riding
    this.aside = null;           // 'settings', 'moves', 'radio' or 'songs', while one of them covers the menu it was opened from
    this.leaving = [];           // boards on their way down
    this.helpKeys = [];          // where a button shows the key for the list of moves
    this.airWord = new Text();   // on glass there are no keys
    this._deaf(0);
    // What the menu leaves uncovered, a place to frame a subject: its middle, -1 to 1 right and up, and its height as a part of the page.
    this.opening = [0, 0, 1];
    this.letters = new Signwriter(root);
    // Cut the lettering again once the real typeface is here. If it never comes, the fallback is already up. (Asked for by name:
    // Safari never fires `loadingdone`.)
    const recut = () => { if (document.fonts) for (const f of ['800 50px Anybody', '600 16px Overpass', '700 16px Overpass']) document.fonts.load(f).then((got) => { if (!got.length) return; if (/Any/.test(f)) this.letters.recut(); this.map.drawn = 0; this._settle(); }, () => {}); };
    if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', '', { rel: 'stylesheet', href: FONTS, onload: recut })); else recut();
    // Room for lettering on a signpost board, in sign units.
    this.column = () => ({ wide: 440, short: 420, tall: this.room, pane: (this.room - 12) / 2 })[this.form] - 40;
    this.broad = (half) => ({ wide: 500, short: 460, tall: this.room, pane: half ? (this.room - 12) / 2 : this.room })[this.form]; // on the title, and on the briefing (half)
    // On a phone on its side the two columns of the results share what the notches leave of the width.
    this.wing = (full) => { if (this.form !== 'short') return full; const s = getComputedStyle(this.resultsEl); return Math.min(full, ((this.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / this.unit - 12) / 2); };

    this.dial = new Dial(this); this.stereo = new Stereo(this); this.lobby = new Lobby(this); this.today = new Today(this, mountainName); this.talk = new Talk(this);
    input.onDial = (down, by, meant) => this.stereo.hold(down, by, meant);
    this._sheets();
    this.rideHud = new Ride(this);
    this.thumbs = new Thumbs(this);
    this.closet = new Closet(this);
    this.word = h('div', 'board');
    root.append(this.painting, this.rideHud.el, this.thumbs.el, this.sign, this.resultsEl, this.closet.el, this.stereo.sign, this.stereo.quick, h('div', 'note', this.word), this.dial.board);
    this.talk.mark(...root.querySelectorAll('.sheet:is(.halted, .tuning, .book, .voicing, .dialing, .shelved) > .go'), this.closet.done);

    this.fitTo(root.clientWidth || innerWidth, root.clientHeight || innerHeight);
    new ResizeObserver(([e]) => this.fitTo(e.contentRect.width, e.contentRect.height)).observe(root);

    input.onDevice = () => this._device();
    root.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && e.target.closest?.('button') !== this._over) { this._over = e.target.closest('button'); if (this._over) this.sound('hover'); } });
    addEventListener('pointerdown', () => flag(root, 'keys', false), { capture: true, passive: true });
    root.addEventListener('click', (e) => { if (e.isTrusted && performance.now() < this.deaf.clicks) { e.stopPropagation(); e.preventDefault(); } }, { capture: true });
    addEventListener('keydown', (e) => { if (e.key === 'Tab' && this.open) flag(root, 'keys', true); });
    // A pinch or a double tap would zoom the page out from under the thumbs.
    for (const type of ['gesturestart', 'dblclick']) root.addEventListener(type, (e) => e.preventDefault());
    this._device();
    this.hide();
  }

  // Which screen is up, and what covers it, say where the radio's sign hangs.
  get screen() { return this._screen; }
  set screen(s) { this._screen = s; this.stereo?.sync(); }
  get aside() { return this._aside; }
  set aside(a) { if (a === this._aside) return; this._aside = a; this.stereo?.sync(); }

  onAction(fn) { this.fn = fn; this.stereo.refresh(); }
  sound(kind) { this.bus.emit('ui', { kind }); }

  // ---- Screens ---------------------------------------------------------------------

  // whole: not only a mountain, all of it. Then a briefing has nothing that could be pressed.
  loading(p, label, whole = false) {
    if (this.screen === 'brief' && this.waiting && !whole) return this._raising(p, label);
    if (this.lobby.raising(p)) return;
    if (this.screen !== 'loading') {
      this._clear();
      this.screen = 'loading';
      this.painting.hidden = false;
      for (const a of this.painting.getAnimations()) a.cancel();
      this._raise('title', { only: [this.mark, this.step] });
      this._menu();
    }
    p = clamp(p, 0, 1);
    // The run is drawn from y = 190 to 845 of a 1600 x 900 picture that covers the page from the bottom up.
    const scale = Math.max(this.width / 1600, this.height / 900);
    this.painting.style.setProperty('--p', clamp(1 - (710 - 655 * p) * scale / this.height, 0, 1).toFixed(4));
    this.stepName.data = label || 'Loading';
    this.stepDone.data = `${Math.round(p * 100)}%`;
  }

  // The levels, as the list of runs at the foot of a lift. `level` is the one to ride next.
  // level: the one to have chosen. next: the one that is up next, which may be another. endless: the run without a finish, which stands below them.
  // avalanche: the same with something behind you. today: the run of the day, { level, day, up }, see today.js. With `up` it is the yellow one, and no level is.
  title({ levels, level, next = level, ridden = null, settings, endless, avalanche, today = null }) {
    const from = this.screen;
    if (settings) this.setSettings(settings);
    this._hangers();
    this.today.title(today); this._absent('title', this.rule, !!today && levels.some((l) => l.medal)); if (today?.up) level = today.level.id; // whoever has a medal knows what the goals are, and the day needs the room
    this._runs(levels, today?.up ? null : levels.some((l) => l.id === level) ? level : next, next, ridden); this._sand(this.sand, endless, 'No finish line'); this._sand(this.flown, avalanche, 'Outrun it');
    if (from === 'title') return;
    const opening = from === 'loading', chosen = from === 'brief' && this._run(this.level.id);
    this._clear(opening);
    this.screen = 'title';
    if (opening) {
      const fade = this.painting.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' });
      fade.onfinish = () => { this.painting.hidden = true; };
    }
    this._raise('title', { keep: opening ? [this.mark] : [] });
    this._menu(this.sign, chosen || this._run(level));
    this._sight();
  }

  // Something new from the board of the day. On any screen that has no board of the day it is of no interest.
  news(day) { this.today.news(day); }

  // What a level asks for, with a map of its run. It is up at once: `plan` is null until the mountain stands, then the game calls again.
  // day: who has been down it today, for the run of the day, which has no goals and nothing to choose but who comes along.
  brief({ level, goals = level.goals, plan, conditions, condition, mountain, seed, taste, day = null }) {
    const { leg } = level, first = this.screen !== 'brief', other = first || level.id !== this.level.id || seed !== this.seed || leg !== this.level.leg, free = !level.light || !!leg;
    if (conditions && first) this._conditions(conditions); // later on they are only marked: a tile that is made again has lost the ring
    this._hangers();
    this._pick(condition); if (leg) for (const t of this.tastes.children) t.setAttribute('aria-checked', t.value === taste);
    this.waiting = !plan;
    if (first) this._clear();
    if (other) {
      Object.assign(this, { level, seed, eager: false, mountain });
      this.absent.brief = day ? [this.wild, this.tastes, this.trip, this.warn, this.goals] : level.chase ? [this.goals, this.tastes, ...(level.far ? [] : [this.trip])] : leg ? [this.goals, this.warn] : free ? [this.tastes, this.trip, this.warn] : [this.wild, this.tastes, this.trip, this.warn];
      if (!day) this.absent.brief.push(this.today.card, this.today.beside); flag(this.sheets.brief, 'day', !!day); flag(this.sheets.brief, 'endless', !!leg); if (leg) this._trip(level); this.warned();
      if (day) this.levelCode.replaceChildren(leaf(level.day)); else this.levelCode.innerHTML = codeSvg(level.grade); this.levelNumber.data = level.n;
      this.letters.paint(this.levelName, day ? mountain : level.name, () => this.broad(true) - 112, () => (this.form === 'short' ? 38 : 52), { max: 112 });
      this.levelAbout.data = (day ? [level.name, GRADE[level.grade]] : [GRADE[level.grade], level.about]).filter(Boolean).join('. ');
      this.letters.paint(this.nameText, mountain || 'Unnamed peak', () => this.broad(true) - 190, () => (this.form === 'short' ? 26 : 30), { max: 120 });
      this._goals(goals);
      this.map.show(plan || planCourse(seed, leg || (day ? dayLevel(level.day) : levelOf(level.id))), condition, goals, level.chase);
      if (day) this.today.day = day; this._raising(0);
    }
    if (day) this.today.brief(day);
    if (plan) { if (this.eager) this.sound('start'); this._raising(1); }
    if (!first) { if (other) for (const part of this.sheets.brief.children) part.hidden = this.absent.brief.includes(part); return this._settle(); }
    this.screen = 'brief';
    this._raise('brief');
    this._menu(this.sign, this.dropIn);
    this._deaf(500);
  }

  // The button of the briefing. Pressed while the mountain is still going up, it says so, and the game drops in when that is done.
  _raising(p, label = 'Raising the mountain') {
    const { waiting, eager, dropIn } = this;
    flag(dropIn, 'wait', waiting); flag(dropIn, 'eager', waiting && eager);
    dropIn.style.setProperty('--p', p);
    this.letters.paint(this.dropText, waiting && eager ? 'Dropping in' : 'Drop in', () => this.broad(true) - (this.input.device === 'touch' ? 74 : 150), () => (this.form === 'short' ? 40 : 48), { max: 118 });
    this.dropNote.data = !waiting ? (this.level.id === 'day' ? note(this.today.day) : this.level.chase ? 'It breaks loose once you do' : this.level.leg ? 'Ride as long as you like' : 'Goals you reach stay ticked') : eager ? 'As soon as the mountain is up' : `${label}, ${Math.round(p * 100)}%`;
  }

  // taught: false while friends wait, then nobody is stopped for a lesson. trip: how far somebody has come on an endless run, { far, n }.
  ride(plan, { level, goals = [], taught = true, trip = null } = {}) {
    this._clear();
    this.screen = 'ride';
    this.level = level;
    this._menu(null);
    this.rideHud.start(plan, goals, taught, trip, !!level?.chase); this.lobby.uncount();
    this._device();
  }

  // An endless run has come to its next mountain: another map, and what it is called.
  further(plan, { name, n }) { this.mountain = name; this.rideHud.drawMap(plan); this.rideHud.x = -99; this.note(`Mountain ${n}: ${name}`, 3200); }

  update(R, dt) { if (this.screen === 'ride') { this.rideHud.update(R, dt); this.stereo.frame(); } }

  pause(show) {
    if (show === (this.screen === 'pause')) return;
    this._shut();
    if (show) {
      this.screen = 'pause';
      this.rideHud.el.hidden = true;
      const { goals, trip } = this.rideHud, reached = goals.filter((g) => g.done).length;
      this.pauseHead.replaceChildren(h('span', '', this.level?.name || 'This run'), h('b', '', trip ? `${away(trip.far)}, mountain ${trip.n}` : goals.length ? `${reached} of ${goals.length} goals` : ''));
      this.enough.textContent = trip ? 'End the run' : 'Leave the run';
      this._aims(this.pauseAims, goals, (g) => (g.done ? 'Reached' : stands(g)[1])); this.pauseAims.hidden = !goals.length;
      this._device();
      this._raise('pause');
      this._menu(this.sign, this.resume);
      if (this.input.out.pressed.has('moves')) { this._moves(); this.brisk = true; } // asked for in mid-run: closing it rides on
    } else {
      this._lower();
      this.screen = 'ride';
      this.rideHud.el.hidden = false;
      this._menu(null);
      this._device();
    }
  }

  // `r` is the data of the `finish` event. `photo` is an image URL, a canvas or an image element. What was asked for comes first,
  // then the one thing to do next, and beside them how the run went.
  results(r, { best, isNew, photo, goals = [], medal, next, level = this.level, won: prizes = [], friends = null, far = 0, farther = false, air = r, day = null } = {}) {
    this._clear();
    this.screen = 'results';
    this.level = level;
    const L = this.letters, done = goals.filter((g) => g.done).length, left = goals.length - done, grown = goals.some((g) => g.fresh), won = medal || medalFor(done);

    // The level, and the medal for the goals reached so far.
    if (day) this.sumCode.replaceChildren(leaf(day.n)); else this.sumCode.innerHTML = codeSvg(level?.grade || 'blue'); this.sumNumber.data = level?.n ?? '';
    const trip = !!level?.leg, [went, over] = fate(r); this.sumMedal.hidden = trip || !!day; // by the level and not by how far it was: an avalanche can have somebody who never left
    L.paint(this.sumName, day ? level.mountain : r.chased ? went : level?.name || 'This run', () => this.wing(this.broad(true)) - (this.form === 'short' ? 200 : 190), () => (this.form === 'short' ? 32 : 40), { max: 112 });
    this.sumLine.data = r.chased ? over : trip ? (r.mountains > 1 ? `Over ${r.mountains} mountains` : 'On the first mountain') : won ? `${high(won)} medal${left ? `, ${left}\u00a0${left === 1 ? 'goal' : 'goals'} to go for gold` : '. Every goal reached.'}` : 'One goal is enough for bronze';
    this.sumMedal.replaceChildren(picture(medalDisc(won)));
    this.plate.classList.toggle('yellow', !trip && !day && !left && grown); this.sumAims.hidden = !!day; this.today.results(day, r);
    this._aims(this.sumAims, goals, (g) => (g.fresh ? 'New' : g.done ? 'Reached before' : missed(g, r)));
    this.sumAims.setAttribute('aria-label', trip ? 'Distance' : 'Goals'); if (trip) this.sumAims.replaceChildren(h('div', 'board aim', { 'data-state': 'done', 'data-far': '', ...(farther && { 'data-fresh': '' }) }, h('span', 'let', away(r.far || 0)), h('b', '', !farther ? `Your farthest: ${away(far)}` : far ? 'Farther than ever' : 'Your first')));
    if (day) this._day(true); else this._onward(r, goals, next, level); this._hangers(); this._prizes(prizes); this.lobby.table(friends);

    // How it went.
    L.paint(this.totalText, num(day ? day.run.total : r.score), () => this.wing(this.column() + 40) - 40, () => (this.form === 'short' ? 50 : 64), { max: 106 });
    this.record.data = day ? fits(day) : !isNew ? `Your best here is ${num(best)}` : best ? `Your best yet, up from ${num(best)}` : 'Your first score here';
    this.made.hidden = !day; this.made.textContent = day ? made(day.run) : ''; this._panel(r.marks);
    this.photo.hidden = !photo;
    const less = photo && (r.bigAir || 0) - (air.bigAir || 0) > 0.05, alone = !photo || less; // the picture is of the last mountain, and there may have been more on one before it
    if (photo) {
      const shot = typeof photo === 'string' ? h('img', '', { src: photo, alt: 'The rider in the air' }) : photo;
      this.photo.replaceChildren(shot, h('figcaption', '', ...(r.caught && !air.bigAir ? [h('span', '', 'The last anybody saw of you')] : [h('span', '', less ? 'Biggest air on this mountain' : 'Biggest air'), h('b', '', this._air(air))])));
    }
    // With an avalanche behind them its two numbers come first: on a phone there is only one row in sight.
    const { chased } = r, facts = [...(chased ? [['Close calls', num(r.calls || 0)], ['Closest', r.calls ? num(Math.max(1, r.close)) : 'None', r.calls ? 'm' : '']] : []), ['Time', clock(r.time)], ['Top speed', `${Math.floor(r.topSpeed * 3.6)}`, 'km/h'],
      ...(alone ? [['Biggest air', (r.bigAir || 0).toFixed(1), 's']] : []), ...(chased ? [] : [['Near misses', num(count(r.nears))]]), ['Crashes', num(count(r.crashes))]];
    flag(this.tally, 'chased', !!chased);
    flag(this.facts, 'many', alone);
    this.facts.replaceChildren(...facts.map(([k, v, unit]) => h('div', 'board', h('dt', '', k), h('dd', '', v, unit ? h('small', '', ` ${unit}`) : null))));

    // The same trick landed five times is one line, not five.
    const sums = new Map();
    for (const t of r.tricks || []) { const s = sums.get(t.name) || { name: t.name, n: 0, points: 0 }; s.n++; s.points += t.points; sums.set(t.name, s); }
    const list = [...sums.values()].sort((a, b) => b.points - a.points), top = r.bestTrick?.name ? r.bestTrick : null;
    this.bestTrick.hidden = !top || !!r.marks; // the judges have the room for it, and the list starts with it
    if (top) {
      L.paint(this.bestTrickText, top.name, () => this.wing(this.column() + 40) - 40, 30, { max: 115 });
      this.bestTrickPoints.data = num(top.points);
    }
    const landed = count(r.tricks), sum = landed === 1 ? '1 trick landed' : landed ? `${landed} tricks landed` : 'No tricks landed this time';
    this.tricks.replaceChildren(...list.map((t) => h('li', '', h('span', '', t.n > 1 ? `${t.name}, ${t.n} times` : t.name), h('b', '', num(t.points)))),
      h('li', 'sum', h('span', '', sum), picture(`<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${ARROW.down}"/></svg>`)));
    this.tricks.scrollTop = this.tally.scrollTop = 0;

    this.resultsEl.hidden = false;
    this._device();
    this._settle();
    this._more();
    const boards = [...this.resultsEl.querySelectorAll('.board, .go, .photo, .tricks')].filter((b) => !b.closest('[hidden]') && !b.parentElement.closest('.board'));
    boards.forEach((b, i) => slam(b, 60 + i * 45, i ? 0.35 : 0.8, i % 2 ? -1 : 1));
    // Then what is new is stamped on, one after the other, and the medal for it last.
    const stamps = [...this.sumAims.querySelectorAll('[data-fresh]')];
    stamps.forEach((b, i) => { for (const part of [b.firstChild, b.querySelector('b')]) slam(part, 700 + i * 320, 2.2, i % 2 ? -1 : 1); this.rideHud.glint(b, 740 + i * 320); });
    if (grown && !trip) slam(this.sumMedal.firstChild, 760 + stamps.length * 320, 2.4, 1);
    this._menu(this.resultsEl, this.onward);
    this._deaf(700, 700);
  }

  // What the judges gave, part by part: they show their work.
  _panel(m) {
    this.panel.hidden = !m; flag(this.tally, 'judged', !!m); if (!m) return;
    this.markText.data = m.total; this.marksOff.data = m.off ? `Falls: ${m.off} off` : '';
    this.marksBy.replaceChildren(...m.parts.map((p) => { const bar = h('i'); bar.style.transform = `scaleX(${(p.got / p.of).toFixed(2)})`; return h('div', '', h('dt', '', p.name), h('dd', '', h('span', 'gauge', bar), h('b', '', String(p.got)), h('small', '', `/${p.of}`))); }));
  }

  // The yellow button: the next level, unless one goal was so close, or nothing was reached yet. Then another go, for a goal it names.
  _onward(r, goals, next, level) {
    const open = goals.filter((g) => !g.done).sort((a, b) => nearly(b, r) - nearly(a, r)), done = goals.length - open.length, goal = open[0];
    const again = !next || (open.length > 0 && (!done || (open.length === 1 && nearly(goal, r) >= 0.6))), retry = goal ? 'Try again' : 'Ride again';
    const [text, note, name] = level?.leg ? [retry, `From the top of ${this.mountain}`, 'restart'] : again ? [retry, goal ? `For ${medalFor(done + 1)}: ${low(goal.text)}` : 'Every goal here is reached', 'restart'] : [`Next: ${next.name}`, levelOf(next.id).about, 'next'];
    this._point(text, note, () => { this.sound(again ? 'start' : 'click'); this.fn(name, 'results'); });
    const button = (label, action, sound = 'click') => h('button', 'board small', { type: 'button', onclick: () => { this.sound(sound); this.fn(action, 'results'); } }, label);
    this.others.replaceChildren(...[!again && button(retry, 'restart', 'start'), again && next && button(`Next: ${next.name}`, 'next'), level && (!level.light || level.leg) && button('New mountain', 'reroll'), button('All levels', 'quit', 'back'), this.dressing(), ...this._tail()].filter(Boolean));
  }
  // The radio and the settings, at the end of the row under the results.
  _tail() { return this.tail ||= [this.stereo.chip(true), h('button', 'board small', { type: 'button', onclick: (e) => this._settings(e) }, 'Settings')]; }

  _point(text, why, onclick) {
    this.letters.paint(this.onwardText, text, () => this.wing(this.broad(true)) - (this.input.device === 'touch' ? 74 : 150), () => (this.form === 'short' ? 40 : 46), { max: 118 });
    this.onwardNote.data = why; this.onward.onclick = onclick;
  }
  // The same for the run of the day, and what the plate says of it. That can change while they stand there: the board answers, or the day turns.
  _day(first) {
    const { day, change } = this.today, [text, why, name, value] = onward(day); this.sumLine.data = where(day);
    this._point(text, why, () => { this.sound(name === 'restart' ? 'start' : 'click'); this.fn(name, value); });
    if (first) this.others.replaceChildren(h('button', 'board small', { type: 'button', onclick: () => { this.sound('back'); this.fn('quit', 'results'); } }, 'All levels'), this.dressing(), change, ...this._tail());
  }

  // The wardrobe, see wardrobe.js.
  fitting(what) { this._clear(); this.screen = 'fitting'; this.closet.open(what); this._device(); this._menu(this.closet.el, this.closet.tabs.querySelector('[aria-selected="true"]')); }
  get trying() { return this.screen === 'fitting' ? this.closet.row : null; }
  // What has been won since the last results, and a button that puts it on.
  _prizes(list) {
    const { prizeEl } = this; prizeEl.hidden = !list.length; if (!list.length) return;
    const n = list.length, last = list[n - 1], name = n < 3 ? list.map((p) => p.name).join(', ') : `${n} new things`, does = list.every((p) => p.row === 'joy' || p.row === 'trail'); // not worn, done
    const worn = () => h('b', 'on', 'On'), wear = same(putOn(this.settings.look, list), this.settings.look) ? worn() : h('button', 'board yellow small', { type: 'button', onclick: () => {
      const look = putOn(this.settings.look, list); this.sound('start'); wear.replaceWith(worn());
      this.fn('look', look); this._menu(this.resultsEl, this.onward);
    } }, (does ? 'Use ' : 'Put ') + (n === 1 ? 'it' : 'them') + (does ? '' : ' on'));
    prizeEl.replaceChildren(...list.slice(-2).map((p) => picture(pictureOf(p.row, p.id, this.settings.gear))), h('span', '', h('b', '', name), h('small', '', n === 1 ? last.how : n < 3 ? 'New in your wardrobe' : 'Waiting in your wardrobe')), wear);
  }
  // Another picture of the same jump, in other clothes.
  reshoot(photo) { this.photo.firstChild?.replaceWith(photo); }
  // A dot on every way into the wardrobe while there is something new in it.
  _hangers() { const on = !!this.closet.earn?.fresh.length; for (const b of this.root.querySelectorAll('.dress')) flag(b, 'new', on); }

  hide() { this._clear(); this.screen = null; this._menu(null); this._device(); }

  // `message` is for the player. `log`, folded away under it, is for whoever has to fix it.
  error(message, log) {
    this._clear();
    this.screen = 'error';
    this.painting.hidden = false;
    this.trouble.replaceChildren(h('p', null, message), ...(log ? [h('details', null, h('summary', null, 'What went wrong'), h('pre', null, log))] : []));
    this._raise('error');
    this._menu(this.sign, this.reload);
  }

  // Keep the switches honest when something else changes a setting, such as the M key.
  setSettings(s) {
    const { gear: was } = this.settings, { quality, music, effects, muted, look, keys } = Object.assign(this.settings, s), gear = this.settings.gear = known(this.settings.gear), check = (buttons, value) => { for (const b of buttons) b.setAttribute('aria-checked', b.value === value); };
    check(this.qualities, quality); check(this.sounds, muted ? 'off' : 'on'); check(this.airKeys, keys === false ? 'off' : 'on'); this.talk.show();
    for (const [el, v] of [[this.music, music], [this.effects, effects], [this.stereo.slide, music]]) { el.value = Math.round(v * 100); el.style.setProperty('--at', v); }
    this.stereo.refresh();
    check(this.gears.children, gear); this.under.textContent = GEARS.find((g) => g.id === gear).name; if (gear !== was) this._shod(gear);
    // The rider on the plates wears what the player wears.
    this._hangers(); const o = dress(look); if (o === this.dressed) return;
    this.dressed = o; outfitVars(this.root, o); this.outfits.replaceChildren(...this._outfits(o));
  }

  // Board or skis: the pictures and the words that show or say which.
  _shod(gear) {
    for (const t of this.goals.querySelectorAll('[data-move]')) t.firstChild.replaceWith(picture(tile(t.dataset.move, gear)));
    this.book.shod(gear); this.warned(); this.rideHud.hands.shod(gear); this.thumbs.shod(gear);
    this.rideHud.coach.reword(); this.rideHud.lesson.reword();
  }

  // Who knows what has been won, see earn.js.
  wardrobe(earn) { this.closet.earn = earn; this.setSettings({}); }

  // A line of news that belongs to no screen: note('Sound off').
  note(text, duration = 1400) {
    this.told?.cancel(); this.word.textContent = text;
    this.told = this.word.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration });
    this.told.onfinish = () => { this.word.textContent = ''; }; // or it could still be read aloud on every later screen
  }

  // ---- Building the signpost --------------------------------------------------------

  _sheets() {
    const L = this.letters, mark = (tag, cls, text, size, opt, width = this.column) => { const t = h('span', 'let'), el = h(tag, `board ${cls}`, t); this._later.push(() => L.paint(t, text, width, size, opt)); return el; };
    this._later = [];
    const button = (cls, text, onclick) => h('button', `board small ${cls}`, { type: 'button', onclick }, text);
    const cut = (size, low) => () => (this.form === 'short' ? low : size);  // lettering is lower where the page is
    const go = (text, onclick, width = this.column) => { const t = h('span', 'let'); this._later.push(() => L.paint(t, text, () => width() - (this.talk.v?.on ? 60 : 24), cut(54, 48), { max: 128 })); return h('button', 'finger go', { type: 'button', onclick }, t); };
    const act = (name, value, sound = 'click') => () => { this.sound(sound); this.fn(name, value); };
    const gap = () => h('div', 'gap');
    const dressing = () => button('dress', 'Wardrobe', act('wardrobe')); this.dressing = dressing;
    const learn = (text) => h('button', 'board small learn', { type: 'button', onclick: (e) => this._moves(null, e.currentTarget) }, h('span', '', text), this.helpKeys[this.helpKeys.push(key('H')) - 1]);

    this.today.boards({ button });
    const together = this.lobby.sheets({ mark, button, go, learn, cut, names: CONDITIONS }), [first, second] = this.lobby.doors;
    // Title, which is also the loading screen: the wordmark goes up first and stays up.
    this.mark = mark('h1', 'mark', 'Coldsmoke', () => ('twin' in this.root.dataset ? 76 : cut(96, 74)()), undefined, () => (this.form === 'pane' ? this.column() : this.broad() - 40));
    this.stepName = new Text(); this.stepDone = new Text();
    this.step = h('div', 'board snow small step', { role: 'status' }, h('span', '', this.stepName), h('b', '', this.stepDone));
    this.runs = h('div', 'runs', { role: 'group', 'aria-label': 'Levels' });
    this.runs.addEventListener('scroll', () => this._long(), { passive: true });
    const title = h('section', 'sheet front', { 'aria-label': 'Coldsmoke' }, this.mark, this.step, this.today.sign,
      this.rule = h('p', 'board snow small rule', 'Every level has three goals. Reach all three for gold.', picture(medalDisc('gold'))), this.runs,
      this.trips = h('div', 'trips', ...[this.sand, this.flown] = [ENDLESS, AVALANCHE].map(({ id }) => h('button', 'run board', { type: 'button', value: id, onclick: () => { this.sound('click'); this.fn('level', id); } }))), gap(),
      h('div', 'row more', first, learn('Moves'), dressing(), this.stereo.chip(), button('', 'Settings', (e) => this._settings(e))));

    // The briefing. Free Ride also lets you choose the mountain and the light.
    this.levelCode = h('span'); this.levelNumber = new Text(); this.levelName = h('span', 'let'); this.levelAbout = new Text();
    this.nameText = h('span', 'let');
    this.tiles = h('div', 'tiles', { role: 'radiogroup', 'aria-label': 'Light' });
    this.wild = h('div', 'wild', h('div', 'row', h('p', 'board snow name', this.nameText), button('', 'New mountain', act('reroll', 'title'))), this.tiles);
    this.goals = h('div', 'goals', { role: 'group', 'aria-label': 'Goals' });
    // An endless run is asked for by the kind of country, and has the farthest that anybody came where others have goals.
    this.tastes = h('div', 'tiles four', { role: 'radiogroup', 'aria-label': 'Kind of country' }, ...TASTES.map(({ id, name }) => h('button', 'tile', { type: 'button', role: 'radio', value: id, onclick: () => {
      for (const t of this.tastes.children) t.setAttribute('aria-checked', t.value === id); this.sound('click'); this.fn('taste', id);
    } }, picture(countryOf(id)), h('span', '', name))));
    this.trip = h('div', 'trip');
    // Before the avalanche there is nothing to choose, but four things to know, on plates like the ones at a chairlift, and how to see it.
    this.warnings = h('div', 'tiles four'); this.lookBack = h('p', 'board'); this.warn = h('div', 'warn', this.warnings, this.lookBack);
    this.map = new RunMap();
    this.dropText = h('span', 'let'); this.dropNote = new Text(); this.dropKey = h('span', 'cap');
    this.dropIn = h('button', 'finger go drop', { type: 'button', onclick: () => this._drop() }, h('i'), h('span', 'word', this.dropText, h('span', 'under', this.dropNote)), this.dropKey);
    const brief = h('section', 'sheet brief', { 'aria-label': 'About this level' },
      h('h2', 'board plate', h('span', 'code', this.levelCode, h('b', '', this.levelNumber)), h('span', 'what', this.levelName, h('span', 'about', this.levelAbout))),
      this.wild, this.tastes, this.warn, this.trip, this.goals, this.today.card, this.today.beside, this.map.el, this.dropIn, h('div', 'row more four', button('', 'All levels', act('quit', undefined, 'back')), second, learn('Moves'), dressing(), this.stereo.chip(), button('', 'Settings', (e) => this._settings(e))));

    this.resume = go('Resume', act('resume'));
    this.allControls = h('dl', 'board keys');
    this.pauseHead = h('p', 'board snow small tallied'); this.pauseAims = h('div', 'aims', { role: 'group', 'aria-label': 'Goals' });
    const pause = h('section', 'sheet halted', { 'aria-label': 'Paused' }, mark('h2', 'mark', 'Paused', cut(74, 52), { max: 120 }), gap(), this.resume, gap(), h('div', 'stand', this.pauseHead, this.pauseAims), gap(),
      h('div', 'row more four', button('', 'Restart', act('restart', 'pause')), this.stereo.chip(), button('', 'Settings', (e) => this._settings(e)), this.talk.open({ button }),this.enough = button('', 'Leave the run', act('quit', 'pause', 'back'))),
      h('div', 'aid', learn('How to do every move'), this.allControls));

    const settings = h('section', 'sheet tuning', { 'aria-label': 'Settings' }, mark('h2', 'mark', 'Settings', cut(74, 60), { max: 120 }), gap(), ...this._options(), gap(), go('Done', () => this._return()));

    this.book = new Book(this);
    const beside = () => (this.form === 'pane' ? 250 : this.column()); // the plates are a narrower column there
    const moves = h('section', 'sheet book', { 'aria-label': 'Moves' }, mark('h2', 'mark', 'Moves', () => (this.form === 'short' || this.form === 'tall' ? 52 : 74), { max: 120 }, beside), gap(), this.book.plates, gap(), go('Done', () => this._return(), beside), this.book.page);

    const voice = this.talk.sheet({ mark, go, cut });

    this.trouble = h('div', 'board');
    this.reload = go('Reload', () => location.reload());
    const error = h('section', 'sheet trouble', { 'aria-label': 'Problem', role: 'alert' }, mark('h1', 'mark red', 'Game stopped', cut(74, 60), { max: 120 }), this.trouble, gap(), this.reload);

    this.sheets = { title, brief, pause, settings, moves, voice, error, ...together, ...this.stereo.sheets({ mark, go, cut, slider: (name, label) => this._slider(name, label) }) };
    this.absent = { title: [this.step, this.today.sign], brief: [] }; // boards that are not wanted at the moment
    this.sign = h('div', 'sign', h('div', 'post'), ...Object.values(this.sheets));
    this.painting = h('div', 'painting', picture(trailMap()), h('div', 'reveal', h('div', '', picture(trail))));
    this.painting.style.setProperty('--p', 0);

    // Results.
    this.sumCode = h('span'); this.sumNumber = new Text(); this.sumName = h('span', 'let'); this.sumLine = new Text(); this.sumMedal = h('span', 'medal');
    this.plate = h('h2', 'board plate', h('span', 'code', this.sumCode, h('b', '', this.sumNumber)), h('span', 'what', this.sumName, h('span', 'about', this.sumLine)), this.sumMedal);
    this.sumAims = h('div', 'aims', { role: 'group', 'aria-label': 'Goals' });
    this.onwardText = h('span', 'let'); this.onwardNote = new Text(); this.onwardKey = h('span', 'cap');
    this.onward = h('button', 'finger go drop', { type: 'button' }, h('span', 'word', this.onwardText, h('span', 'under', this.onwardNote)), this.onwardKey);
    this.others = h('div', 'row more');
    this.totalText = h('span', 'let'); this.record = new Text();
    this.total = h('div', 'board total', h('p', '', h('span', '', 'Score'), h('span', '', this.record)), this.totalText, this.made = h('p', 'made', { hidden: true }));
    this.markText = new Text(); this.marksOff = new Text(); this.marksBy = h('dl');
    this.panel = h('div', 'board panel', { hidden: true }, h('div', 'finger given', h('b', '', this.markText), h('span', '', 'out of 100')), h('div', '', h('p', '', h('span', '', 'What the judges say'), h('span', '', this.marksOff)), this.marksBy));
    this.photo = h('figure', 'photo');
    this.facts = h('dl', 'facts');
    this.bestTrickText = h('span', 'let'); this.bestTrickPoints = new Text();
    this.bestTrick = h('div', 'board best', h('p', '', h('span', '', 'Best trick'), h('b', '', this.bestTrickPoints)), this.bestTrickText);
    // The line that adds them up stays in sight, with an arrow while there are more to scroll to.
    this.tricks = h('ul', 'tricks', { tabIndex: 0, 'aria-label': 'Tricks landed', onscroll: () => this._more() });
    this.resultsEl = h('section', 'results', { 'aria-label': 'Results', hidden: true },
      h('div', 'head', this.plate, this.sumAims, this.today.place, this.prizeEl = h('div', 'board prize', { hidden: true })),
      this.tally = h('div', 'tally', { onscroll: () => this._more() }, this.panel, this.total, this.bestTrick, this.photo, this.facts, this.tricks),
      h('div', 'foot', this.onward, this.others));
  }

  _slider(name, label) {
    return h('input', 'slide', {
      type: 'range', min: 0, max: 100, step: 5, 'aria-label': label, onchange: () => this.sound('click'),
      oninput: (e) => { const v = { [name]: e.target.value / 100 }; this.setSettings(v); this.fn('volume', { music: this.settings.music, effects: this.settings.effects, ...v }); },
    });
  }

  _options() {
    // Show the change here first, then tell the game.
    const set = (change, name, value) => { this.setSettings(change); this.fn(name, value); };
    const choice = (value, label, pick) => h('button', '', { type: 'button', role: 'radio', value, onclick: () => { this.sound('click'); pick(value); } }, label);
    const slider = (name, label) => this._slider(name, label);
    this.qualities = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([v, t]) => choice(v, t, () => set({ quality: v }, 'quality', v)));
    this.sounds = [['on', 'On'], ['off', 'Off']].map(([v, t]) => choice(v, t, () => set({ muted: v === 'off' }, 'mute', v === 'off')));
    this.music = slider('music', 'Music volume');
    this.effects = slider('effects', 'Effects volume');
    this.airKeys = [['on', 'On'], ['off', 'Off']].map(([v, t]) => choice(v, t, () => set({ keys: v === 'on' }, 'keys', v === 'on')));
    // New shaders and meshes mean starting the picture again, and a run does not survive that.
    this.warning = h('p', '', 'Changing this ends the run');
    const row = (cls, label, ...control) => h('div', `board option ${cls}`, h('div', '', ...[label].flat()), ...control);
    const group = (label, kids) => h('div', 'choices', { role: 'radiogroup', 'aria-label': label }, ...kids);
    // The four finished ones, and what they put together in the wardrobe if it is none of those.
    this.outfits = group('Outfit', []); this.wearing = h('span');
    this._outfits = (now) => {
      const at = readyOf(this.settings.look = readLook(this.settings.look)), mine = at < 0 ? this.settings.look : this.settings.own && readLook(this.settings.own);
      this.wearing.textContent = at < 0 ? 'Your own' : READY[at].name;
      return [...READY.map((r) => [dress(r.look), r.name, r.look]), mine && [dress(mine), 'Your own', mine]].filter(Boolean).map(([o, name, look], i) => {
        const b = choice(i, picture(bust(o)), () => { const l = { ...look, trail: this.settings.look.trail, joy: this.settings.look.joy }; set({ look: l }, 'look', l); this.outfits.children[i]?.focus({ preventScroll: true }); });
        b.setAttribute('aria-label', name); b.setAttribute('aria-checked', at < 0 ? i === 4 : i === at); return b;
      });
    };
    // Board or skis. All of it: whoever builds a better place for clothes can put this row there.
    this.gears = group('Board or skis', GEARS.map(({ id, name }) => { const b = choice(id, picture(riding(id)), () => set({ gear: id }, 'gear', id)); b.setAttribute('aria-label', name); return b; })); this.under = h('span');
    return [row('flat gear', ['Ride', this.under], this.gears), row('wear', ['Outfit', this.wearing], this.outfits), row('picture', 'Graphics', group('Graphics quality', this.qualities), this.warning),
      row('loud', 'Music', this.music, h('div', '', 'Effects'), this.effects),row('flat hear', 'Sound', group('Sound', this.sounds)), row('flat help', [this.airWord], group('Keys in the air', this.airKeys))];
  }

  _conditions(list) {
    this.info.conditions = list.map((c) => (typeof c === 'string' ? { id: c, name: CONDITIONS[c] || c } : { id: c.id, name: c.name || c.label || CONDITIONS[c.id] || c.id }));
    const choose = (id) => { this._pick(id); this.map.paint(id); this.sound('click'); this.fn('condition', id); };
    this.tiles.replaceChildren(...this.info.conditions.map((c) => h('button', 'tile', { type: 'button', role: 'radio', value: c.id, onclick: () => choose(c.id) }, picture(viewOf(c.id)), h('span', '', c.name))));
  }
  _pick(id) { this.info.condition = id; for (const t of this.tiles.children) t.setAttribute('aria-checked', t.value === id); }

  // The one that is up next, or the one just looked at, in sight with a bit of the list above it.
  _sight() {
    const { runs } = this, up = runs.contains(document.activeElement) ? document.activeElement : runs.querySelector('.finger') || runs.querySelector('[data-next]');
    if (up) { const from = up.offsetTop, to = from + up.offsetHeight, edge = Math.min(up.offsetHeight, Math.max(0, (runs.clientHeight - up.offsetHeight) / 2)); if (from - edge < runs.scrollTop || to + edge > runs.scrollTop + runs.clientHeight) runs.scrollTop = from - edge; }
    this._long();
  }
  _long() { flag(this.runs, 'more', this._scrolls(this.runs, 1)); flag(this.runs, 'less', this._scrolls(this.runs, -1)); }
  _run(id) { return [this.today.sign, ...this.trips.children, ...this.runs.children].find((b) => b.value === id); }
  // The runs without a finish have no number and no goals. They stand by themselves, where the list cannot scroll them away.
  _sand(board, l, short) {
    board.hidden = !l; if (!l) return; const { letters } = this, name = h('span', 'let'); letters.forget(board);
    letters.paint(name, l.name, () => (this.broad() - 4) / 2 - (this.form === 'tall' ? 44 : 52) - 26, () => (this.form === 'short' ? 21 : 25), { max: 92 });
    board.replaceChildren(h('span', 'code', picture(codeSvg(l.grade))), h('span', 'what', name, h('span', 'asks', l.far ? `Farthest: ${away(l.far)}` : short)));
  }
  // What there is to beat, or if there is nothing yet, how it ends.
  _trip({ far, best, chase }) {
    const fact = (what, n) => h('div', 'board', h('span', '', what), h('b', '', n));
    if (far || !chase) this.trip.replaceChildren(...(far ? [fact('Farthest', away(far)), fact('Best score', num(best))] : [h('p', 'board', 'No goals and no clock. When you have had enough, pause and end the run.')]));
  }
  // What there is to know before the avalanche, for whatever they ride on and hold in their hands.
  warned() {
    if (!this.level?.chase) return;
    this.warnings.replaceChildren(...[['loose', 'It comes from above'], ['earn', 'Tricks fill your boost'], ['boost', 'Boost gets you away'], ['fall', 'A fall costs 20 to 50 m']].map(([id, text]) => h('div', 'tile', picture(tile(id, this.settings.gear)), h('span', '', text))));
    this.lookBack.replaceChildren(...this.words(this.input.device === 'touch' ? 'Hold the distance sign to look back.' : 'Hold {back} to look back at it.').map((w) => (typeof w === 'string' ? h('span', '', w.trim()) : w)));
  }
  _runs(levels, level, next, ridden = this.ridden) {
    this.ridden = ridden; this.runs.style.setProperty?.('--rows', Math.ceil(levels.length / 2));
    const { letters } = this, begun = levels.some((l) => l.medal || l.best);
    letters.forget(this.runs);
    this.runs.replaceChildren(...levels.map((l) => {
      const up = l.id === level, name = h('span', 'let');
      const twin = () => 'twin' in this.root.dataset;
      letters.paint(name, l.name, () => (up ? (twin() ? 190 : { wide: 270, short: 230, tall: this.room - 150, pane: 440 }[this.form]) : twin() ? 200 : 226), () => (this.form === 'short' ? (up ? 32 : 21) : up ? 38 : 25), { max: up ? 104 : 92 });
      return h('button', up ? 'run finger' : 'run board', { type: 'button', value: l.id, onclick: () => { this.sound('click'); this.fn('level', l.id); } },
        h('span', 'code', picture(codeSvg(l.grade)), h('b', '', String(l.n))),
        h('span', 'what', name, up ? h('span', 'about', l.about) : null, h('span', 'asks', ...asks(l.goals).map((t, i) => h('span', '', tick(l.goals[i].done && 'done'), t)))),
        l.medal ? picture(medalDisc(l.medal)) : null, h('span', 'sky', picture(viewOf(l.light))), l.id === next && level ? h('b', 'tab', begun ? 'Next' : 'Start here') : l.id === ridden ? h('b', 'tab', 'Just ridden') : null);
    }));
    for (const b of this.runs.children) flag(b, 'next', b.value === next);
  }

  // The goals of a level, each with how to go about it. Three of the same kind need telling only once.
  _goals(goals) {
    const same = alike(goals), show = (g) => h('span', 'tile', { 'data-move': g.move }, picture(tile(g.move, this.settings.gear)), h('span', '', 'Show me')), open = (g) => ({ type: 'button', onclick: (e) => this._moves(g.move, e.currentTarget) });
    flag(this.goals, 'same', same);
    this.goals.replaceChildren(...goals.map((g) => {
      const lamp = tick(g.done && 'done'), word = (text, more) => h('span', 'word', h('span', 'let', text), h('span', 'tell', more));
      return same ? h('div', 'board goal', lamp, word(num(g.of), g.unit)) : h('button', 'board goal', open(g), lamp, word(g.text, g.tip), show(g));
    }), ...(same ? [h('button', 'board goal', open(goals[0]), h('span', 'word', h('span', 'tell', goals[0].tip)), show(goals[0]))] : []));
  }
  // The same for somebody in the middle of it, or done with it: how each one stands, and a way to see how the open ones are done.
  _aims(box, goals, status) {
    box.replaceChildren(...goals.map((g) => {
      const state = g.done ? 'done' : g.lost ? 'lost' : 'open', data = { 'data-state': state, ...(g.fresh && { 'data-fresh': '' }) }, kids = [tick(state), h('span', 'let', g.text), h('b', '', status(g))];
      return g.done ? h('div', 'board aim', data, ...kids) : h('button', 'board aim', { type: 'button', onclick: (e) => this._moves(g.move, e.currentTarget), ...data }, ...kids, h('span', 'show', 'Show me'));
    }));
  }
  _drop() {
    if (this.waiting) { if (this.eager) return; this.eager = true; this.sound('click'); this._raising(this.dropIn.style.getPropertyValue('--p')); } else this.sound('start');
    this.fn('start');
  }

  // Settings, moves and the radio cover the menu they were opened from, and give it back when they are done.
  _cover(name, opener, first) {
    this.sound('click');
    this._opener = opener;
    this.aside = name;
    this.resultsEl.hidden = true;
    if (this.screen === 'fitting') this.closet.el.hidden = true;
    this._raise(name);
    this._menu(this.sign, first);
  }
  _shut() { if (this.aside === 'moves') this.book.stop(); this.aside = null; this.brisk = false; }
  _return() {
    const brisk = this.brisk;
    this.sound('back');
    if (brisk) return this.fn('resume');
    if (this.aside === 'songs') { this.aside = 'radio'; this._raise('radio'); this._settle(); return this._menu(this.sign, this.stereo.listed.getClientRects().length ? this.stereo.listed : this.stereo.plates[0]); }
    this._shut();
    if (this.screen === 'results') { this._lower(); this.resultsEl.hidden = false; return this._menu(this.resultsEl, this._opener); }
    if (this.screen === 'fitting') { this._lower(); this.closet.el.hidden = false; this._settle(); return this._menu(this.closet.el, this._opener); }
    this._raise(this.screen);
    this._menu(this.sign, this._opener);
  }
  _settings(e) {
    this.warning.hidden = this.screen !== 'pause';
    this._cover('settings', e.currentTarget, this.sheets.settings.querySelector('[aria-checked="true"]'));
  }
  // The list of songs hangs one step further in than the radio, and gives back to it.
  _songs() {
    this.aside = 'songs';
    this._raise('songs');
    this._menu(this.sign, this.stereo.list.querySelector('[aria-current]') || this.stereo.list.querySelector('button') || this.stereo.shelved.querySelector('.add'));
  }
  _moves(id, opener = document.activeElement) {
    if (this.aside === 'moves') return this._return();
    if (this.aside || !(this.sheets[this.screen] || this.screen === 'results')) return;
    this._cover('moves', opener, this.book.open(id));
    this.book.centre(true);
  }

  // The control for something the rider does, on whatever the player is holding.
  cap(what) {
    const { device, wasd } = this.input;
    if (what in PUSH && device !== 'keyboard') return stickCap(what);
    if (device === 'gamepad') { const k = key(ON_PAD[what]); k.className = 'round'; return k; }
    if (device === 'touch') { const k = key(UNDER_THUMB[what]); if (what in ON_ARROWS) k.prepend('Grab '); k.className = `thumb ${what}`; return k; }
    const letter = (wasd ? LEFT_HAND : ON_ARROWS)[what];
    return key({ jump: 'Space', boost: 'Shift', back: this.input.printed('F') }[what] || (letter ? this.input.printed(letter) : what));
  }
  // A line with controls in it, such as 'Hold {jump}', ready to go on a board.
  words(text) { return text.split(/\{(\w+)\}/).flatMap((part, i) => (i % 2 ? [LIGHTS[part] ? lamp(part) : this.cap(part)] : part ? [part] : [])); }

  _air(r) { return r.over ? `${r.over.toFixed(1)} m over the lip` : `${(r.bigAir || 0).toFixed(1)} s${r.bigHeight ? `, ${Math.round(r.bigHeight)} m up` : ''}`; }

  // What the hands do, for whatever they are holding.
  _explain() {
    const d = this.input.device, wasd = this.input.wasd, keys = (letters) => [...letters].map((l) => this.input.printed(l));
    const rows = {
      keyboard: [[wasd ? keys('WASD') : ARROWS, 'Steer. In the air, spin and flip'], [['Space'], 'Hold, then let go to jump'], [keys(wasd ? 'JKLI' : 'ZXCV'), 'Grab in the air'], [['Shift'], 'Boost. In the air, stretch out']],
      gamepad: [[['Left stick'], 'Steer. In the air, spin and flip'], [['A'], 'Hold, then let go to jump'], [['X', 'Y', 'B', 'RB'], 'Grab in the air'], [['RT'], 'Boost. In the air, stretch out']],
      touch: [[['Left thumb'], 'Steer. In the air, spin and flip'], [['Right thumb'], 'Hold Jump, then let go. Slide Grab to pick one']],
    }[d];
    const more = {
      keyboard: [[['up', 'down'], 'Tuck for speed. Brake, stop, sit down'], [keys('F'), 'Hold to look back'], [keys('Q'), 'Change camera'], [keys('G'), 'Wave'], [keys('R'), 'Put me back on the run'], [keys('T'), 'Next radio station. Hold for all'],[keys('M'), 'Sound on or off'], [['Esc'], 'Pause']],
      gamepad: [[['Left stick'], 'Up to tuck. Down to brake, stop, sit down'], [['Right stick'], 'Hold to look back'], [['LB'], 'Change camera'], [['L3'], 'Wave'], [['Back'], 'Put me back on the run'], [['R3'], 'Next radio station. Hold for all'],[['Start'], 'Pause']],
      touch: [[['Left thumb'], 'Up to tuck. Down to brake, stop, sit down'], ...(this.level?.chase ? [[['Distance'], 'Hold that sign to look back']] : []), [['Top right'], 'Pause, next radio station, wave']],
    }[d];
    const fill = (el, list, foot) => el.replaceChildren(...list.flatMap(([k, text]) => [h('dt', '', ...k.map(key)), h('dd', '', text)]), foot ? h('p', '', foot) : '');
    if (this.talk.v?.on) more.splice(-1, 0, [{ keyboard: keys('B'), gamepad: ['LT'], touch: ['Microphone'] }[d], this.talk.v.how === 'free' ? 'Microphone off and on' : 'Hold to talk']);
    fill(this.allControls, [...rows, ...more]);
    for (const k of this.helpKeys) k.textContent = this.input.printed('H');
    for (const el of [this.dropKey, this.onwardKey]) el.replaceChildren(...{ keyboard: [key('Enter')], gamepad: [h('kbd', 'round', 'A')], touch: [] }[d]);
  }

  // ---- Raising and lowering ---------------------------------------------------------

  _raise(name, { only, keep = [] } = {}) {
    const without = this.absent[name] || [...this.lobby.off];
    for (const a of this.leaving) a.cancel();
    this.sign.hidden = this.sign.inert = false;
    flag(this.sign, 'full', name === 'moves' || name === 'brief' || name === 'pause' || name === 'hall' || name === 'radio' || name === 'songs'); this.sign.dataset.on = name;
    for (const key in this.sheets) this.sheets[key].hidden = key !== name;
    const parts = [...this.sheets[name].children];
    for (const part of parts) {
      part.hidden = only ? !only.includes(part) : without.includes(part);
      for (const a of part.getAnimations()) a.cancel();
    }
    this._settle(); // before they are thrown: a board in the air reaches over the edge of its sheet
    parts.filter((p) => !p.hidden && p.className !== 'gap' && !keep.includes(p)).forEach((p, i) => slam(p, i * 38, i ? 0.3 : 0.5, i % 2 ? -1 : 1));
  }

  // A board that has nothing to say at the moment, or has again. It has to be one that hangs on the sheet itself.
  _absent(name, el, gone) { el.hidden = gone; this.absent[name] = (this.absent[name] || []).filter((o) => o !== el); if (gone) this.absent[name].push(el); }

  // After anything that moves boards about. Every form has room for its boards, but for a page smaller than any of them the
  // sheet scrolls. This is also the moment to see what is left uncovered.
  _settle() {
    if (this.screen === 'brief' && !this.sheets.brief.hidden) { this.map.place(); if (this.level.id === 'day') this.today.settle(); } // these two take the room that is left: before anything is measured
    for (const sheet of Object.values(this.sheets)) {
      flag(sheet, 'over', false);
      // Where the boards hang counts too, and not only where they are: some may still be on their way, and in the air they reach further.
      if (!sheet.hidden && !this.sign.hidden) { const tall = sheet.clientHeight + 1; flag(sheet, 'over', sheet.scrollHeight > tall && [...sheet.children].some((b) => !b.hidden && b.offsetTop + b.offsetHeight > tall)); }
    }
    if (this.screen === 'results' && !this.aside) this.opening = this._between();
    if (this.screen === 'fitting') this.opening = this.closet.opening;
    if (this.sheets[this.screen]?.hidden !== false) return;
    const upright = this.form === 'pane' || this.form === 'tall', { sign, width, height } = this;
    // Offsets, not client rectangles: the boards may still be in the air. In between them is the room; beside them on a page that lies.
    const under = (el) => sign.offsetTop + el.offsetTop + el.offsetHeight, over = (el) => sign.offsetTop + el.offsetTop, past = (el) => (sign.offsetLeft + el.offsetLeft + el.offsetWidth) / width;
    const band = (right, from, to) => [right, 1 - (from + to) / height, Math.max(to - from, 0) / height];
    if (this.screen === 'title') {
      this._sight();
      const { rule, runs } = this, first = [this.today.sign, rule, runs].find((b) => !b.hidden); // on a phone on its side the rule stands in the corner, above the buttons
      this.opening = upright ? band(0, under(this.mark), over(first)) : band(past(runs), 0, this.form === 'short' ? over(rule.hidden ? runs.parentNode.lastChild : rule) : height);
    } else if (this.screen === 'brief') {
      const top = Math.min(...[this.map.el, this.goals, this.wild, this.warn, this.today.card].filter((b) => !b.hidden).map(over));
      this.opening = upright ? band(0, under(this.levelCode.closest('.plate')), top) : band(past([this.goals, this.tastes, this.wild, this.today.card].find((b) => !b.hidden)), 0, over(this.map.el));
    } else if (this.lobby.mine) { this.lobby._long(); this.opening = this.lobby.opening({ upright, band, under, over, past }); }
  }

  // The results: between their two columns, above them in a narrow window, below the left one on a phone on its side. Upright phones have
  // no room at all, unless there is little to tell.
  _between() {
    const { width, height, form, tally, resultsEl } = this, [head, , foot] = resultsEl.children, last = tally.lastElementChild, end = (el) => el.offsetTop + el.offsetHeight;
    const band = (right, from, to) => [right, 1 - (from + to) / height, (to - from) / height];
    if (form === 'wide') { // a gap that is higher than it is wide: far enough back for the length of the board to fit in
      const from = foot.offsetLeft + this.onward.offsetLeft + this.onward.offsetWidth, to = tally.offsetLeft;
      return [(from + to) / width - 1, 0, clamp((to - from) / height * 1.6, 0.3, 1)];
    }
    if (form === 'pane') return band(0, 0, Math.min(head.offsetTop, tally.offsetTop));
    if (form === 'short') return band(tally.offsetLeft / width - 1, foot.offsetTop + end(this.others), height);
    const from = tally.offsetTop + Math.min(end(last), tally.clientHeight);
    return foot.offsetTop - from > height * 0.12 ? band(0, from, foot.offsetTop) : [0, 0, 1];
  }

  // Leaving the signpost: every board drops off it, bottom one first.
  _lower() {
    if (this.sign.hidden) return;
    this.sign.inert = true; // nobody can press a board that is falling off
    const sheet = Object.values(this.sheets).find((s) => !s.hidden), parts = [...sheet.children].filter((p) => !p.hidden && p.className !== 'gap').reverse();
    const drop = calm.matches ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none' }, { transform: 'translateY(105%)' }];
    const post = this.sign.firstChild.animate(drop, { duration: calm.matches ? 120 : 380, delay: 60, easing: 'cubic-bezier(.6, 0, 1, .7)', fill: 'forwards' });
    this.leaving = [post, ...parts.map((p, i) => fall(p, i * 26, i % 2 ? -1 : 1))];
    // Raising another sheet meanwhile cancels these, and then the sign stays.
    this.leaving.at(-1).onfinish = () => { this.sign.hidden = true; for (const a of this.leaving) a.cancel(); this.leaving = []; };
  }

  _clear(keepPainting) {
    this.rideHud.el.hidden = true;
    this.resultsEl.hidden = true; this.closet.close();
    if (!keepPainting) this.painting.hidden = true;
    this._shut();
    if (this.screen === 'title' || this.screen === 'brief' || this.screen === 'pause' || this.lobby.mine) { this.open = null; this._lower(); } else if (!keepPainting) this.sign.hidden = true;
  }

  // ---- Finding your way around with keys or a stick ----------------------------------

  // For a moment after a screen has come up, a press can still be meant for the one before: the other half of a double click, or the thumb
  // that is still drumming on Jump when the results come up.
  _deaf(clicks, keys = 0) { const now = performance.now(); this.deaf = { clicks: now + clicks, keys: now + keys }; }

  // `el` gets the keys. With null they belong to the ride, and with nothing at all nobody is listening.
  _menu(el, first) {
    this.open = el || null;
    this.first = first;
    this._deaf(el ? 300 : 0);
    this.input.menu = el === null ? null : (cmd) => { if (this.open) this._nav(cmd); };
    if (first) first.focus({ preventScroll: true });
    else if (this.root.contains(document.activeElement)) document.activeElement.blur();
  }

  _nav(cmd) {
    if (performance.now() < this.deaf.keys) return;
    const at = this.open.contains(document.activeElement) ? document.activeElement : null, seen = 'keys' in this.root.dataset;
    flag(this.root, 'keys', true);
    if (cmd === 'back') return this._back();
    if (cmd === 'moves') return this._moves();
    if (cmd === 'radio') return this.aside === 'radio' || this.aside === 'songs' ? this._return() : this.stereo.open(at || this.first);
    if ((cmd === 'left' || cmd === 'right') && this.aside === 'radio' && this.stereo.turn(at, cmd === 'right' ? 1 : -1)) return this.sound('hover');
    if (cmd === 'turnleft' || cmd === 'turnright') return this.screen === 'fitting' ? this.fn('turn', cmd === 'turnleft' ? -0.5 : 0.5) : undefined;
    if (cmd === 'start') return this.aside ? this._return() : [...this.open.querySelectorAll('.finger')].find((b) => b.getClientRects().length)?.click(); // the yellow one, wherever the ring is
    // A click with the mouse leaves the keys with what was clicked, and nothing shows it. As long as there is no ring to be seen, the sign on
    // the yellow arrow is all there is to go by, and it says Enter.
    const signed = !seen && [...this.open.querySelectorAll('.finger')].find((b) => b.getClientRects().length && b.querySelector('kbd'));
    if (cmd === 'confirm') return at === this.today.name ? this.today.put() : at?.type === 'text' && !at.readOnly ? this._nav('start') : (signed || at || this.first)?.click();
    if (!at) return this.first?.focus();
    const across = cmd === 'left' || cmd === 'right', way = cmd === 'right' || cmd === 'down' ? 1 : -1;
    if (across && at.type === 'range') { at.value = +at.value + 5 * way; at.dispatchEvent(new Event('input')); at.dispatchEvent(new Event('change')); return; }
    if (!across && (at === this.tricks || at === this.lobby.people) && this._scrolls(at, way)) return at.scrollBy({ top: way * 90 });
    // The first press only shows where you are.
    if (!seen && !across) return;
    const from = at.getBoundingClientRect(), mid = (r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2], [x, y] = mid(from);
    let best = null, least = Infinity;
    const { rows } = this.today, list = this.runs.getBoundingClientRect(), table = rows.getBoundingClientRect(), inside = this.runs.contains(at), row = rows.contains(at);
    if (inside && !across) best = way > 0 ? at.nextSibling : at.previousSibling; // the list scrolls: its next one can be behind what stands below
    if (row && !across) best = (way > 0 ? at.parentNode.nextSibling : at.parentNode.previousSibling)?.firstChild; // so does the one with the best of the day
    // From a long list a step to the side goes to what stands beside it, at whatever height.
    for (const strict of across && inside ? [true, false] : [true]) if (!best) for (const el of this.open.querySelectorAll('button, input, summary, [tabindex="0"]')) {
      if (el === at || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect(), [cx, cy] = mid(r);
      if (!inside && el.parentNode === this.runs && (cy < list.top || cy > list.bottom)) continue;
      if (rows.contains(el) && (row || cy < table.top || cy > table.bottom)) continue;
      const along = (across ? cx - x : cy - y) * way, off = across ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right);
      if (along < 6 || (across && off && strict) || (!strict && el.parentNode === this.runs)) continue;
      const cost = along + off * 4 + Math.abs(across ? cy - y : cx - x) * 0.05;
      if (cost < least) { least = cost; best = el; }
    }
    const tabs = best?.getAttribute('role') === 'tab' && best.parentNode; // tabs open as the ring comes by; and coming up to them, it goes to the open one
    if (tabs) { if (at.parentNode === tabs) best.click(); else best = tabs.querySelector('[aria-selected="true"]') || best; }
    if (best) { best.focus({ preventScroll: false }); this.sound('hover'); }
  }
  _more() { flag(this.tricks, 'more', this._scrolls(this.tricks, 1) || this._scrolls(this.tally, 1)); }
  _scrolls(el, way) { return way > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 2; }

  // One step and no more: what it does brings up another screen at once, and that one is not to be left as well.
  _back() {
    const { screen } = this; if (this.aside) return this._return(); if (document.activeElement === this.today.name) return this.onward.focus({ preventScroll: true }); // out of the field, not out of the results
    if (screen === 'fitting') return this.closet.leave();
    const [name, from] = { pause: ['resume'], brief: ['quit'], results: ['quit', 'results'], door: ['unask'], hall: ['quit'] }[screen] || []; if (name) { this.sound('back'); this.fn(name, from); }
  }

  // ---- Fitting the page ---------------------------------------------------------------

  // Four forms: wide, pane (upright but roomy, like a window beside a chat or a tablet), tall (a phone held upright)
  // and short (a phone on its side). The size of a sign unit follows from what each layout has to fit in.
  fitTo(w, h) {
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.width = w; this.height = h;
    const form = this.form = w > h && h < 560 && w > 560 ? 'short' : w < 640 ? 'tall' : h > w * 1.05 ? 'pane' : 'wide';
    const u = {
      wide: () => clamp(Math.min(w / 1280, h / 720), 0.78, 1.7),
      pane: () => clamp(w / 810, 0.8, 1.5),
      tall: () => clamp(Math.min(w / 430, Math.max(h / 820, 0.84)), 0.74, 1.2),
      short: () => clamp(Math.min(h / 480, (w - 28) / 815), 0.66, 1),
    }[form]();
    // A menu may be a little larger than the ride's signs, and the two columns of the results a little smaller.
    const menu = form === 'wide' ? Math.min(h / 720, clamp(w / 1060, 0.86, 1.7)) : u, sums = form === 'wide' ? Math.min(menu, (w - 56 * u) / 988) : u;
    this.room = (w - (form === 'tall' ? 24 : 44)) / u; this.unit = u;
    this.root.dataset.form = form;
    flag(this.root, 'narrow', w < 820);
    for (const [el, size] of [[this.root, u], [this.sign, menu], [this.resultsEl, sums], [this.closet.el, menu]]) el.style.setProperty('--u', `${size.toFixed(4)}px`);
    // On ultrawide screens the ride's signs come in from the far edges, to stay in sight.
    const inset = Math.max(0, Math.round((w - h * 2) / 2));
    this.root.style.setProperty('--in', `${inset}px`);
    flag(this.root, 'twin', form === 'wide' && w / menu >= 1180); // room on the title for the levels in two columns
    this.stereo.fit(w, h, form, u); this.stereo.sync();
    this.rideHud.hands.place(form, u,(w - 2 * (inset + { wide: 28 * u, pane: 22, tall: 12, short: 14 }[form])) / u);
    if (this._later) { for (const f of this._later) f(); this._later = null; } else this.letters.repaint();
    if (this.screen === 'fitting') this.closet.letter();
    this._settle();
    this._more();
    this.thumbs.place();
  }

  _device() {
    const touch = this.input.device === 'touch', riding = this.screen === 'ride';
    flag(this.root, 'touch', touch);
    this.root.dataset.device = this.input.device;
    this.airWord.data = touch ? 'Hints in the air' : 'Keys in the air';
    if (this.thumbs) this.thumbs.show(touch && riding);
    this._explain(); this.warned(); if (this.thumbs) this.talk.show();
    this.rideHud?.coach.reword(); this.rideHud?.lesson.reword();
    this.rideHud?.hands.label();
    if (this.aside === 'moves') this.book.reword();
    if (this.screen === 'fitting') this.closet.say();
  }
}

// ---- The ride --------------------------------------------------------------------------------------

const MAP = [200, 92]; // the board with the mountain's profile, wide and high
class Ride {
  constructor(ui) {
    this.ui = ui;
    const text = (el, first = '') => { const t = new Text(first); el.append(t); return t; };

    this.score = h('div', 'board score', h('div', 'let')); this.scoreText = text(this.score.firstChild);
    this.mult = h('div', 'let mult'); this.multText = text(this.mult, 'x1'); // never blank, so the empty pot keeps its height
    this.points = h('div', 'let'); this.pointsText = text(this.points, '0');
    this.timer = h('i');
    this.pot = h('div', 'pot', this.mult, this.points, this.timer);
    this.nowBox = h('div', 'now'); this.past = h('div', 'past');

    this.zoneCode = h('div', 'code'); this.zoneName = h('div', 'let'); this.zoneTip = h('p');
    this.zoneSign = h('div', 'zone', this.zoneCode, h('div', '', this.zoneName, this.zoneTip));
    this.dot = h('i'); this.map = h('div', 'place'); this.farText = new Text(); this.legText = new Text(); this.way = h('p', '', h('b', '', this.farText), h('span', '', this.legText));
    this.list = h('ul', 'tasks'); this.flags = h('div', 'flags'); this.cheers = h('div', 'cheers');
    this.speed = h('div', 'let'); this.speedText = text(this.speed);
    this.speedBoard = h('div', 'board speed', this.speed, h('span', '', 'km/h'));
    this.level = h('i');
    this.ready = h('div', 'finger ready', 'Boost ready');
    this.nears = ['west', 'east'].map((way) => ({ next: 0, slots: [0, 1].map((i) => {
      const el = h('div', `finger near ${way}`, h('span', 'let'), h('b')), a = text(el.firstChild), b = text(el.lastChild);
      el.style.marginTop = units(44 * i);
      return { el, a, b };
    }) }));
    // How far behind them the avalanche is.
    this.gap = h('b', 'let'); this.gapText = text(this.gap);
    this.behind = h('div', 'board behind', h('span', 'code', picture(codeSvg('avalanche'))), h('span', 'far', this.gap, h('span', '', 'm behind')), picture('<svg class="peek" viewBox="0 0 20 20" aria-hidden="true"><path d="M8.4 2 2 7.6l6.4 5.6V9.8h3.4a2.9 2.9 0 0 1 0 5.8H7v3.2h4.8a6.1 6.1 0 0 0 0-12.2H8.4z"/></svg>'));
    this.coachBox = h('div', 'coach');
    this.hands = new Hands(ui); this.lesson = new Lesson(ui);
    this.el = h('div', '', { hidden: true }, this.lesson.shade, h('div', 'hud',
      h('div', 'earn', this.score, this.pot, this.nowBox, this.past), h('div', 'gantry', this.zoneSign), this.flags, this.cheers, this.map, this.list,
      h('div', 'motion', this.speedBoard, h('div', 'stake', this.level), this.ready), this.behind,
      ...this.nears.flatMap((n) => n.slots.map((s) => s.el)), this.hands.el, this.coachBox, this.lesson.el, ui.talk.edge()));
    this.coach = new Coach(ui, this.coachBox);

    const on = (name, fn) => ui.bus.on(name, (e) => { if (ui.screen === 'ride' && !this.taken) fn.call(this, e || {}); }); // once it has them there is no more news
    on('trick', this.trick); on('land', this.land); on('near', this.near); on('bear', this.bear); on('zone', this.zone);
    on('combo', this.comboUp); on('bank', this.bank); on('comboLost', this.lost); on('crash', this.crash);
    on('boostReady', this.boostReady); on('respawn', this.respawn); on('finish', this.finish); on('pop', this.pop);
    on('progress', this.progress); on('goal', this.goal); on('prize', this.prize); on('gate', (e) => this.gate(e, true)); on('gateMiss', (e) => this.gate(e, false)); on('lesson', (e) => this.lesson.hear(e));
    on('slab', this.slab); on('outran', this.outran); on('buried', this.buried);
    this.reset();
  }

  reset() {
    this.shown = 0; this.scoreText.data = '0';
    this.tick = 0; this.kmh = -1; this.boost = -1; this.boosting = false;
    this.combo = {}; this.emptyPot();
    this.up = null; this.landing = null; this.lastLost = null; this.finale = null; this.airText = '';
    this.x = this.ate = -99; this.alarm = null; this.freed = this.look = 0; this.buried(false);
    this.run = null; this.quiet = 0; this.cheering = []; this.waiting = [];
    for (const box of [this.nowBox, this.past, this.cheers, this.flags]) box.replaceChildren();
    for (const a of this.el.getAnimations({ subtree: true })) a.cancel();
    this.coach.reset(); this.hands.reset(); this.lesson.reset();
  }

  start(plan, goals, taught = true, trip = null, chase = false) {
    this.reset(); this.trip = trip; this.chase = chase;
    this.drawMap(plan);
    this.taught = taught && !!plan.lessons?.length; flag(this.cheers, 'pipe', !!plan.superpipe);
    this.setGoals(goals);
    this.el.hidden = false;
    slam(this.score, 80, 0.4, 1);
    slam(this.map, 140, 0.4, -1);
    slam(this.speedBoard, 200, 0.4, -1);
  }

  // Each frame: read the rider, and touch the page only where something a person could see has changed.
  update(R, dt) {
    if (this.taken) return;
    if (this.shown !== R.score) this.roll(R.score, dt);

    this.tick -= dt;
    if (this.tick <= 0) {        // eleven times a second is as fast as anyone reads a number
      this.tick = 0.09;
      const v = Math.round(R.speed * 3.6);
      if (v !== this.kmh) { this.kmh = v; this.speedText.data = String(v); }
      if (this.trip) { const far = away(this.trip.far), leg = `Mountain ${this.trip.n}`; if (far !== this.farText.data) this.farText.data = far; if (leg !== this.legText.data) this.legText.data = leg; }
    }
    const boost = Math.round(clamp(R.boost || 0, 0, 1) * 100);
    if (boost !== this.boost) { this.boost = boost; this.level.style.transform = SCALE_Y[boost]; this.ui.thumbs.fill(boost); }
    if (!!R.boosting !== this.boosting) { this.boosting = !!R.boosting; flag(this.speedBoard, 'boosting', this.boosting); }

    this.travel(R.d); if (this.chase) this.flee(R.slide, dt);
    this.chain(R.combo);
    this.flight(R);
    this.age(dt);
    if (!this.taught) this.coach.update(R, dt);
    this.lesson.update(R, dt);
    this.hands.update(R, !!this.coach.now, this.lesson.on && !this.lesson.away);
  }

  roll(score, dt) {
    const gap = score - this.shown, step = Math.max(Math.abs(gap) * (1 - Math.exp(-9 * dt)), 500 * dt);
    this.shown = calm.matches || Math.abs(gap) <= step ? score : this.shown + Math.sign(gap) * step;
    this.scoreText.data = num(this.shown);
  }

  // ---- With an avalanche behind them --------------------------------------------------

  // The camera looks down the hill, so it is this sign that says how far off it is: whole metres, four times a second, and by its colour what to make of
  // that. White comes down the map behind the dot.
  flee(S, dt) {
    if (!S || !S.on || S.took) { if (this.alarm) { this.alarm = null; flag(this.behind, 'on', false); } return; }
    const x = clamp(S.d / this.span, 0, 1) * 100;
    if (Math.abs(x - this.ate) > 0.2) {
      this.ate = x; const [cover, brink] = this.eaten; cover.style.transform = `translateX(${(x - 100).toFixed(2)}%)`; cover.firstChild.style.transform = `translateX(${(100 - x).toFixed(2)}%)`;
      brink.style.transform = `translate(${x.toFixed(2)}%, ${(this.heightAt(x / 100 * this.span) / MAP[1] * 100).toFixed(2)}%)`;
    }
    this.freed = Math.max(0, this.freed - dt); if ((this.look -= dt) > 0) return; this.look = 0.25;
    const m = String(Math.max(1, Math.round(S.gap))), was = this.alarm, near = this.alarm = nearBy(S.gap, was || 'far'), shows = this.freed ? 'free' : near;
    if (m !== this.gapText.data) this.gapText.data = m;
    if (this.behind.dataset.near !== shows) this.behind.dataset.near = shows;
    if (!was) { flag(this.behind, 'on', true); slam(this.behind, 0, 0.6, -1); } else if (near !== was && near !== 'far') bump(this.gap, 1.4);
  }
  slab() { this.post('slab', [...this.cut('Avalanche!', 'red'), h('div', 'board line', h('span', '', 'It broke loose above you. Ride!'))], 2.7, 1); }
  // That it was close and is no more: the callout is a trick's (tricks.js), and the sign breathes out.
  outran() { this.freed = 1.8; this.look = 0; }
  // It has them. Nothing they could read now would help, so all the signs go, and a tap anywhere goes on to the results.
  buried(on = true) {
    this.taken = !!on; flag(this.ui.root, 'taken', this.taken); flag(this.behind, 'on', false); this.alarm = null; if (!on) return;
    this.up = this.landing = this.lastLost = this.finale = null; this.waiting.length = this.cheering.length = 0; for (const box of [this.nowBox, this.past, this.cheers, this.flags]) box.replaceChildren();
    this.emptyPot(); this.coach.reset(); this.hands.show('none');
  }

  // ---- What the level asks for -------------------------------------------------------

  // A list at the edge of the page: large for a moment as you drop in, then out of the way.
  setGoals(goals) {
    this.goals = goals.map((g) => { const lamp = h('span', 'lamp'), name = new Text(), at = new Text(), bar = h('i'); return { ...g, lamp, name, count: at, bar, el: h('li', 'board', { 'data-unit': g.unit }, lamp, h('b', '', at), h('span', '', name), bar) }; });
    this.list.replaceChildren(...this.goals.map((g) => g.el));
    this.goals.forEach((g) => this.tell(g));
    this.goals.forEach((g, i) => slam(g.el, 260 + i * 70, 0.4, -1));
    if (this.taught || calm.matches || this.ui.form === 'tall' || (this.ui.width < 820 && this.ui.input.device === 'touch')) return; // on a small phone Boost is in the way
    const transform = this.ui.form === 'short' ? 'scale(1.25)' : 'scale(1.55)';
    this.list.animate([{ transform }, { transform, offset: 0.92, easing: 'cubic-bezier(.6, 0, .3, 1)' }, { transform: 'none' }], { duration: 4600 });
  }
  tell(g) {
    const state = g.done ? 'done' : g.lost ? 'lost' : 'open', [name, at] = stands(g);
    if (state !== g.state) { g.state = g.el.dataset.state = state; g.lamp.replaceChildren(tick(state)); }
    // Three scores: only the next one says how far it is.
    const waits = state === 'open' && this.goals.some((o) => o !== g && !o.done && o.unit === g.unit && g.unit === 'points' && o.of < g.of);
    if (g.name.data !== name) g.name.data = name;
    const count = waits ? num(g.of) : at; if (g.count.data !== count) g.count.data = count;
    g.bar.style.transform = SCALE_X[state === 'open' && g.of > 1 ? Math.round(clamp(g.at / g.of, 0, 1) * 100) : 0];
  }
  progress({ i, at, lost }) {
    const g = this.goals[i];
    if (!g || g.done) return;
    Object.assign(g, { at, lost });
    this.tell(g);
    if (g.unit === 'count' || lost) bump(g.el, 1.12);
  }
  goal({ i, text, done, of }) {
    const g = this.goals[i];
    if (g) { g.done = g.fresh = true; this.goals.forEach((o) => this.tell(o)); bump(g.el, 1.3); }
    const el = h('div', done === of ? 'board cheer yellow' : 'board cheer', picture(medalDisc(medalFor(done))), h('div', '', h('div', 'let', text), h('p', '', done === of ? 'All goals reached. That is gold!' : `Goal reached, ${done} of ${of}`)));
    this.cheer(el);
  }
  // Two at a time, but one after the other in the pipe: there is no more room between what the trick was worth and who flies there.
  cheer(el) {
    if (this.cheering.length && 'pipe' in this.cheers.dataset) return this.waiting.push(el);
    this.cheers.append(el); this.cheering.push({ el, age: 0 });
    if (this.cheering.length > 2) this.cheering.shift().el.remove();
    this.clear(); slam(el, 0, 1.1, 1); this.glint(el, 0);
  }
  // Both are news at the same moment: the board in the middle makes way for the trick on the left and the list on the right, to the side if there is
  // room between them, else downwards.
  clear() {
    const { cheers, ui } = this; if (!this.cheering.length || ('pipe' in cheers.dataset && ui.form !== 'tall')) return; // wider pages have a place of their own for it there
    cheers.style.transform = '';
    const box = cheers.getBoundingClientRect(), wide = Math.max(...[...cheers.children].map((c) => c.offsetWidth)), left = box.left + (box.width - wide) / 2, gap = 8 * ui.unit, tall = ui.form === 'tall', list = this.list.getBoundingClientRect();
    let from = 0, foot = 0; for (const b of [...(this.up?.el.children || []), ...this.past.children, ...(this.lesson.on && tall ? [this.lesson.board] : [])]) if (b.offsetWidth) { const r = b.offsetParent.getBoundingClientRect(); from = Math.max(from, r.left + b.offsetLeft + b.offsetWidth); foot = Math.max(foot, r.top + b.offsetTop + b.offsetHeight); }
    from = foot > box.top ? from + gap : 0; const to = !tall && list.bottom > box.top ? list.left - gap : Infinity, fits = !tall && to - from >= wide;
    const x = Math.min(to - wide, fits ? Math.max(left, from) : left) - left, y = fits || !from || from <= left ? 0 : foot + gap - box.top;
    if (x || y) cheers.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  prize({ row, id, name }) {
    if (this.finale) return; // won at the line: the results say so in a moment, and here it would lie across the time
    const el = h('div', 'board cheer yellow', picture(pictureOf(row, id, this.ui.settings.gear)), h('div', '', h('div', 'let', name), h('p', '', 'New in your wardrobe')));
    this.cheer(el);
  }

  // A flag for every gate of the string you are in: green once you are through, red where you were not.
  gate({ run, i, of }, hit) {
    if (of < 3) return;
    if (run !== this.run) { this.run = run; this.flags.replaceChildren(...Array.from({ length: of }, () => h('i'))); slam(this.flags, 0, 0.3, 1); }
    const f = this.flags.children[i];
    if (!f) return;
    f.dataset.hit = hit ? 'yes' : 'no'; bump(f, 1.5);
    this.quiet = i === of - 1 ? 1.3 : 3;
  }

  // ---- The combo pot ---------------------------------------------------------------

  chain(c) {
    const live = this.combo, points = c ? c.points : 0;
    if (!points) {
      if (live.points && !this.banked) flag(this.pot, 'empty', true);
      live.points = 0;
      return;
    }
    if (!live.points) { this.emptyPot(); flag(this.pot, 'empty', false); slam(this.pot, 0, 0.4, 1); }
    if (points !== live.points) { live.points = points; this.pointsText.data = num(points); }
    if (c.mult !== live.mult) { if (live.mult) bump(this.mult, 1.35); live.mult = c.mult; this.multText.data = `x${+(+c.mult).toFixed(1)}`; }
    const bar = Math.round(clamp(c.timer, 0, 1) * 100);
    if (bar !== live.bar) { flag(this.pot, 'low', bar < 28); live.bar = bar; this.timer.style.transform = SCALE_X[bar]; }
  }

  // Ready for the next combo, whatever the last one was still doing.
  emptyPot() {
    for (const a of this.pot.getAnimations()) a.cancel();
    for (const look of ['low', 'banked']) flag(this.pot, look, false);
    flag(this.pot, 'empty', true);
    this.mult.hidden = false;
    this.banked = 0;
    Object.assign(this.combo, { points: 0, mult: 0, bar: -1 });
  }

  comboUp() { bump(this.points, 1.08); }

  // Paid in: the pot turns yellow with what it was worth, then goes up into the score.
  bank({ points = 0, mult = 1, total = points * mult }) {
    if (!total) return;
    for (const a of this.pot.getAnimations()) a.cancel();
    flag(this.pot, 'empty', false); this.mult.hidden = true;
    this.pointsText.data = `+${num(total)}`;
    flag(this.pot, 'low', false); flag(this.pot, 'banked', true);
    this.combo.points = 0; this.banked = 0.95;
    bump(this.pot, 1.12); bump(this.score, 1.08);
    this.sweep(false);
  }

  // The small boards of a finished combo go up with it, or fall off if it was lost.
  sweep(lost) {
    if (this.up?.kind === 'trick') this.up.name = null;
    [...this.past.children].forEach((b, i) => { (lost ? fall(b, i * 30, i % 2 ? -1 : 1) : rise(b, i * 35)).onfinish = () => b.remove(); });
  }

  lost({ points = 0, mult = 1, total = points * mult }) {
    if (this.combo.points && !this.banked) fall(this.pot).onfinish = () => this.emptyPot();
    this.combo.points = 0;
    this.sweep(true);
    if (!total) return;
    this.lastLost = { total, age: 0 };
    // A crash and the combo it cost are one piece of news, whichever is announced first.
    if (this.up?.kind === 'red' && this.up.age < 0.6) { this.up.line.hidden = false; this.up.line.firstChild.textContent = `${num(total)} points lost`; }
    else this.bad('Combo lost', total);
  }

  // `why` and `by` (radians, + past a good landing, - short of it) say what was wrong with a landing.
  crash({ what, why, by = 0 }) {
    if (what === 'slide') return; // the avalanche: that has a board of its own in a moment
    const [title, advice] = CRASH[what === 'ground' && why ? (why === 'upside' ? (by > 0 ? 'over' : 'short') : why) : (what === 'bear' && this.paws) || what] || ['Crashed'];
    this.paws = null;
    this.bad(title, this.lastLost && this.lastLost.age < 0.6 ? this.lastLost.total : 0, advice);
  }

  // Over the line. Let the last trick have its moment first.
  finish({ time = 0 }) { this.waiting.length = 0; this.finale = { wait: this.up ? 1 : 0.3, time }; }

  bad(title, lost, advice) {
    const line = h('div', 'board line', h('span', '', lost ? `${num(lost)} points lost` : '')), help = advice && h('div', 'board line snow advice', h('p', '', ...this.ui.words(advice)));
    line.hidden = !lost;
    this.post('red', [...this.cut(title, 'red'), help, line].filter(Boolean), advice ? 3.2 : 1.9, 0.8);
    this.up.line = line;
  }

  // ---- Callouts --------------------------------------------------------------------

  cut(name, colour) {
    const { form, room, letters } = this.ui, L = form === 'tall' ? [room - 36, 46] : form === 'short' ? [324, 33] : [420, 54];
    return letters.lines(name, L[0], L[1]).map((l) => h('div', `board big ${colour}`, letters.put(h('div', 'let'), l)));
  }

  trick({ name, points, detail }) {
    const boards = this.cut(name, 'yellow'), said = detail && detail.toLowerCase() !== name.toLowerCase();
    boards.push(points ? h('div', 'board line', h('span', '', said ? detail[0].toUpperCase() + detail.slice(1) : ''), h('b', '', `+${num(points)}`)) : h('div', 'board line', h('span', '', 'More air, more points'))); // one small hop too many
    if (this.landing) { boards.push(this.landingBoard(this.landing)); this.landing = null; }
    this.post('trick', boards, 1.55, clamp(0.7 + points / 9000, 0.7, 1.5), name);
  }

  land({ quality, air = 0, height = 0, wall }) {
    if (air < 0.55 || !LANDING[quality]) return;
    const landing = { quality, air, height, wall, wait: 0.12 };
    // The trick and the landing arrive together, in either order.
    if (this.up?.kind === 'trick' && this.up.age < 0.12) { const b = this.landingBoard(landing); this.up.el.append(b); this.clear(); slam(b, 170, 0.5, 1); } else this.landing = landing;
  }

  landingBoard({ quality, air, height, wall }) {
    const far = wall ? `${height.toFixed(1)} m over the lip` : air < 1.3 ? '' : height < 6 ? `${air.toFixed(1)} s in the air` : `${air.toFixed(1)} s, ${Math.round(height)} m up`;
    return h('div', `board line ${quality === 'perfect' ? 'yellow' : 'snow'}`, h('b', quality === 'sketchy' ? 'sketchy' : '', LANDING[quality]), h('span', '', far));
  }

  // Letting go right at the lip throws you higher. Worth knowing, unless there is bigger news.
  pop({ perfect }) { if (perfect && !this.up) this.post('pop', [h('div', 'board line yellow', h('b', '', 'Perfect jump'))], 0.7, 0.6); }

  // Long airs count up while you are still up there, in the place where the trick is about to land.
  flight(R) {
    const flying = R.mode === 'air' && R.air && (R.air.big || R.air.t > 1.3) && R.air.t > 0.7, up = this.up?.kind === 'air';
    if (!flying) { if (up && R.mode !== 'air') this.drop(); return; }
    const over = !!R.pipe?.flying, text = over ? `${R.air.apex.toFixed(1)} m` : `${R.air.t.toFixed(1)} s`; // off a wall it is the height that counts
    if (text === this.airText) return;
    this.airText = text;
    if (!up) {
      this.airNode = new Text(text);
      this.post('air', [h('div', 'board big', h('div', 'let', this.airNode), h('span', '', over ? 'over the lip' : 'in the air'))], 9, 0.5);
    } else this.airNode.data = text;
  }

  post(kind, boards, life, power, name = null) {
    const old = this.up;
    if (old?.name) this.remember(old.name);
    const el = h('div', `callout ${kind}`, ...boards);
    this.nowBox.replaceChildren(el);
    this.up = { el, kind, life, age: 0, name };
    this.clear(); boards.forEach((b, i) => { slam(b, i * 60, power * (i ? 0.75 : 1), i % 2 ? -1 : 1); if (/yellow|red/.test(b.className)) this.glint(b, i * 60); });
  }
  // On the boards that carry the news.
  glint(b, delay) { if (!calm.matches) b.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.35 }, { opacity: 0 }], { duration: 280, delay, pseudoElement: '::after' }); }

  // The moment has passed. A trick in a running combo leaves a small board behind.
  drop() {
    const { el, name } = this.up;
    const drop = el.offsetHeight;
    this.up = null;
    el.style.position = 'absolute';
    let last;
    [...el.children].forEach((b, i) => { last = fall(b, i * 28, i % 2 ? -1 : 1); });
    last.onfinish = () => el.remove();
    if (!calm.matches) for (const b of this.past.children) b.animate([{ transform: `translateY(${drop}px)` }, { transform: 'none' }], { duration: 190, delay: 60, easing: 'ease-out', fill: 'backwards' });
    if (name) this.remember(name);
  }

  remember(name) {
    if (!this.combo.points) return;
    const t = h('div', 'let'), b = h('div', 'board', t), most = this.ui.form === 'short' ? 2 : 4;
    this.ui.letters.put(t, this.ui.letters.fit(name, 236, 20, { max: 92 }));
    this.past.prepend(b);
    while (this.past.children.length > most) this.past.lastChild.remove();
    slam(b, 60, 0.4, 1);
  }

  age(dt) {
    if (this.up) { this.up.age += dt; if (this.up.age > this.up.life) this.drop(); }
    if (this.lastLost && (this.lastLost.age += dt) > 1) this.lastLost = null;
    if (this.quiet && (this.quiet -= dt) <= 0) { this.quiet = 0; this.run = null; fall(this.flags).onfinish = () => { if (this.run === null) this.flags.replaceChildren(); for (const a of this.flags.getAnimations()) a.cancel(); }; }
    for (const c of this.cheering) if ((c.age += dt) > 3.4) { this.cheering.shift(); fall(c.el).onfinish = () => { c.el.remove(); if (this.waiting.length) this.cheer(this.waiting.shift()); }; break; }
    if (this.finale && (this.finale.wait -= dt) < 0) {
      this.post('finish', [...this.cut('You made it', 'yellow'), h('div', 'board line', h('span', '', 'Your time'), h('b', '', clock(this.finale.time)))], 9, 0.8);
      this.finale = null;
    }
    if (this.landing && (this.landing.wait -= dt) < 0) {
      const l = this.landing;
      this.landing = null;
      if (l.air >= 1 || l.quality === 'sketchy') this.post('landing', [this.landingBoard(l)], 1.2, 0.5);
    }
    if (this.banked && (this.banked -= dt) <= 0) {
      this.banked = 0;
      rise(this.pot).onfinish = () => this.emptyPot();
    }
  }

  respawn() { this.landing = null; if (this.up && this.up.kind !== 'red') this.drop(); }

  // Comes in from the edge the tree went past, and leaves the same way.
  near({ what, dist = 0, side = 1, points = 0 }) {
    const set = this.nears[side < 0 ? 0 : 1], s = set.slots[set.next], out = side < 0 ? -1 : 1;
    set.next = 1 - set.next;
    s.a.data = `${NEAR[what] || 'Close'}, ${Math.max(0.1, dist).toFixed(1)} m`;
    s.b.data = points ? `+${num(points)}` : '';
    for (const a of s.el.getAnimations()) a.cancel();
    s.el.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }] : [
      { opacity: 0, transform: `translateX(${-90 * out}px) scale(.7)`, easing: 'cubic-bezier(.1, .7, .3, 1)' },
      { opacity: 1, transform: `translateX(${-14 * out}px) scale(1.04)`, offset: 0.13, easing: 'linear' },
      { opacity: 1, transform: 'none', offset: 0.78, easing: 'cubic-bezier(.7, 0, 1, .5)' },
      { opacity: 0, transform: `translateX(${230 * out}px)` },
    ], { duration: 1050 });
  }

  // What the bears are up to, where it matters to you. Getting away from one and jumping over one are tricks, and come as tricks do.
  bear({ what, cub, by }) {
    if (by) this.paws = by; // the crash is on its way
    if (what === 'chase' && !cub) this.post('pop', [h('div', 'board line yellow', h('b', '', 'A bear is after you!'))], 1.5, 0.8);
  }

  // Trail signs hang over the way in to each part of the run.
  zone({ name }) {
    if (!name) return;
    const tall = this.ui.form === 'tall';
    this.zoneCode.innerHTML = codeSvg(codeOf(name));
    this.zoneName.textContent = name; this.zoneTip.textContent = ZONES[name]?.tip || '';
    for (const a of this.zoneSign.getAnimations()) a.cancel();
    this.signed = performance.now() + 3800; if (tall) this.ui.dial.make(this.signed); // upright they hang in the same place
    const away = tall ? 'translateX(110%)' : 'translateY(-105%)', past = tall ? 'translateX(-3%)' : 'translateY(7%)';
    flag(this.ui.root, 'signed', true);
    this.zoneSign.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }] : [
      { opacity: 1, transform: away, easing: 'cubic-bezier(.2, .6, .4, 1)' },
      { opacity: 1, transform: past, offset: 0.09, easing: 'ease-in-out' },
      { opacity: 1, transform: 'none', offset: 0.14 },
      { opacity: 1, transform: 'none', offset: 0.93, easing: 'cubic-bezier(.6, 0, 1, .6)' },
      { opacity: 1, transform: away },
    ], { duration: 3800 }).onfinish = () => flag(this.ui.root, 'signed', false);
  }

  boostReady() {
    const [from, to] = calm.matches ? ['none', 'none'] : ['translateX(-24px)', 'translateX(20px)'];
    this.ready.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none', offset: 0.1 }, { opacity: 1, transform: 'none', offset: 0.9 }, { opacity: 0, transform: to }], { duration: 1700 });
    this.ui.thumbs.ready();
  }

  // ---- The mountain from the side ----------------------------------------------------

  // A board cut to the real profile of this run, at its true proportions, with each part in its trail colour.
  drawMap(plan) {
    const end = plan.marks?.finish || 3700, height = (d) => plan.at(plan.P, d), top = height(0), drop = top - height(end);
    const [W, all] = MAP, H = W * drop / end, foot = all - H, n = 100;
    this.span = end;
    this.ys = Float32Array.from({ length: n + 1 }, (_, i) => (top - height(end * i / n)) / drop * H);
    const at = (d) => { const f = clamp(d / end, 0, 1) * n, i = Math.min(n - 1, f | 0); return lerp(this.ys[i], this.ys[i + 1], f - i); };
    this.heightAt = at;
    const line = (a, b, dy = 0) => {
      const k = Math.max(2, Math.ceil((b - a) / end * n)), spot = (d) => `${(d / end * W).toFixed(1)} ${(at(d) + dy).toFixed(1)}`;
      return 'M' + Array.from({ length: k + 1 }, (_, i) => spot(lerp(a, b, i / k))).join('L');
    };
    const parts = plan.zones.map((z) => [clamp(z.d0, 0, end), clamp(z.d1, 0, end), CODE_COLOUR[codeOf(z.name)]]).filter(([a, b]) => b > a);
    this.map.replaceChildren(picture(`<svg viewBox="0 0 ${W} ${H + foot}" aria-hidden="true"><path fill="#123c30" d="${line(0, end)}V${H + foot}H0z"/>
<path d="${line(0, end, 4.5)}" fill="none" stroke="#f4f8fb" stroke-width="9"/>${parts.map(([a, b, c]) => `<path d="${line(a, b, 4.5)}" fill="none" stroke="${c}" stroke-width="4"/>`).join('')}</svg>`), ...(this.chase ? this.eaten = this.white(at) : []), ...(this.trip ? [this.way] : []), this.dot); this.ate = -99;
  }

  // Where the avalanche has been: billows all along the run, uncovered from the top by two opposite moves, which cost nothing, and a few more at its front.
  white(at) {
    const [W, all] = MAP, r = rng(5), dots = (n, dy, big, colour) => `<g fill="${colour}">${Array.from({ length: n }, (_, i) => { const x = W * i / (n - 1); return `<circle cx="${x.toFixed(1)}" cy="${(at(x / W * this.span) + dy + r.range(-1.5, 1.5)).toFixed(1)}" r="${r.range(big, big + 3).toFixed(1)}"/>`; }).join('')}</g>`;
    const art = (what) => picture(`<svg viewBox="0 0 ${W} ${all}" aria-hidden="true">${what}</svg>`);
    return [h('div', 'eaten', h('div', '', art(dots(26, 13, 6.5, '#a5c8ea') + dots(34, 5.5, 6, '#f4f8fb')))), h('div', 'brink', art('<g fill="#a5c8ea"><circle cx="2" cy="9" r="8"/></g><g fill="#f4f8fb"><circle cx="-5" cy="0" r="8"/><circle cx="1" cy="-4" r="6"/><circle cx="3" cy="4" r="7"/></g>'))];
  }

  // The dot's element is as big as the map, so percentages keep it on the line at any size.
  travel(d) {
    if (!this.heightAt) return;
    const x = clamp(d / this.span, 0, 1) * 100;
    if (Math.abs(x - this.x) < 0.12) return;
    this.x = x;
    this.dot.style.transform = `translate(${x.toFixed(2)}%, ${(this.heightAt(d) / MAP[1] * 100).toFixed(2)}%)`;
  }
}

// ---- First-run coaching ----------------------------------------------------------------------------

// One hint at a time, shown when it can be used, gone for good once the rider has done it.
const LEARNED = 'coldsmoke.learned';
const PATIENCE = 8, AWAY = 45; // seconds that a hint stays up unheeded, and that it stays away then
class Coach {
  constructor(ui, box) {
    this.ui = ui; this.box = box;
    try { this.done = { ...JSON.parse(localStorage.getItem(LEARNED)) }; } catch { this.done = {}; }
    this.now = null; this.held = 0; this.aged = {}; this.off = {}; // seconds each hint has been up, and has still to stay away
    for (const [event, lesson] of [['pop', 'jump'], ['grab', 'grab'], ['boostStart', 'boost']]) ui.bus.on(event, () => { if (ui.screen === 'ride') this.learn(lesson); });
  }

  reset() { this.now = null; this.held = 0; this.box.replaceChildren(); this.ui.thumbs?.hint(null); }

  learn(lesson) {
    if (this.done[lesson]) return;
    this.done[lesson] = 1;
    try { if (!this.ui.watched) localStorage.setItem(LEARNED, JSON.stringify(this.done)); } catch { /* private window: they will see it again next time */ }
    if (this.now === lesson) this.say(null);
  }

  update(R, dt) {
    const done = this.done, air = R.mode === 'air' ? R.air : null, touch = this.ui.input.device === 'touch', shown = !touch && this.ui.settings.keys !== false;
    if (air && !done.spin && (Math.abs(air.spin) > 2.6 || Math.abs(air.flip) > 2.6)) this.learn('spin');
    if (touch && !done.steer && Math.abs(R.edge || 0) > 0.4) this.learn('steer');
    let want = null;
    if (air) { if (!shown && air.t + (air.eta || 0) > 0.7) want = !done.spin ? 'spin' : !done.grab ? 'grab' : null; }
    else if (R.mode === 'ground' && R.speed > 4) want = touch && !done.steer ? 'steer' : !done.jump ? 'jump' : !done.boost && R.boost > 0.35 && !R.boosting ? 'boost' : null;
    // Somebody may have read it and have other plans. It steps aside then, and tries again much later.
    for (const l in this.off) this.off[l] -= dt;
    if (this.now && (this.aged[this.now] = (this.aged[this.now] || 0) + dt) > PATIENCE) { this.aged[this.now] = 0; this.off[this.now] = AWAY; this.held = 0; }
    if (this.off[want] > 0) want = null;
    // Airs are short: leave a hint up long enough to read, even if the board is back on the snow.
    this.held -= dt;
    if (want !== this.now && (this.held <= 0 || !this.now || R.rest || ((air || R.mode === 'grind') && shown))) this.say(want); // where the keys for what is going on now have to stand
  }

  say(lesson) {
    const old = this.box.firstChild;
    if (old) fall(old).onfinish = () => old.remove();
    this.now = lesson;
    this.held = 2.2;
    this.ui.thumbs?.hint(lesson);
    if (!lesson) return;
    const b = h('div', 'board', ...this.words(lesson));
    this.box.replaceChildren(b);
    slam(b, 0, 0.35, 1);
  }
  reword() { if (this.now) this.box.firstChild?.replaceChildren(...this.words(this.now)); }

  words(lesson) {
    const { device } = this.ui.input, text = {
      steer: 'Slide your left thumb to steer', jump: device === 'touch' ? 'Hold {jump}, then let go' : 'Hold {jump}, then let go to jump', boost: 'Hold {boost} to go faster',
      spin: { keyboard: '{left} {right} to spin, {up} {down} to flip', gamepad: 'Push the left stick to spin and flip', touch: 'Slide your left thumb to spin and flip' }[device],
      grab: { keyboard: 'Hold {indy} {melon} {mute} {tail} to grab the board', gamepad: 'Hold {indy} {tail} {mute} {melon} to grab the board', touch: 'Hold Grab, slide to pick one' }[device],
    }[lesson];
    // The board may break between any two of these, so what belongs to a key, like a comma, goes with it.
    const out = [];
    for (const w of this.ui.words(said(text, this.ui.settings.gear))) {
      const [, stop, rest] = typeof w === 'string' ? w.match(/^([,.]?)(.*)$/s) : [];
      if (stop) out.push(h('span', '', out.pop(), stop));
      if (rest?.trim()) out.push(h('span', '', rest.trim())); else if (typeof w !== 'string') out.push(w);
    }
    return out;
  }
}

// ---- Lessons -------------------------------------------------------------------------------------------

// First Tracks says one thing at a time: what is coming, what to press, when to let go. For each move and each state of its lesson
// there is a line in large letters and one below it. {way} is the side to lean to, 'free' is after the key has been let go.
const PUSHES = { keyboard: 'Hold', gamepad: 'Push', touch: 'Slide' };
const TEACH = {
  steer: { name: 'Steer', next: ['Gates ahead', 'Ride between the poles'], now: ['[push] {way}', 'Turn towards the gate'], hold: ['Let go', 'You are lined up'], done: 'You can steer' },
  jump: { name: 'Jump', next: ['A bump ahead', 'Get ready for {jump}'], now: ['Hold {jump}', 'Crouch before the edge'], hold: ['Keep holding', 'Let go at the edge'], free: ['Up you go', ''], release: ['Let go!', ''], done: 'You can jump' },
  spin: { name: 'Spin', next: ['A ramp ahead', 'Ride straight over it'], now: ['[push] {left} or {right}', 'You turn for as long as you hold'], hold: ['Keep holding', 'A star means: let go'], free: ['Now land it', 'The board comes round by itself'], release: ['Let go!', 'The star is a perfect landing'], done: 'You can spin' },
  flip: { name: 'Backflip', next: ['A big ramp ahead', 'Ride straight over it'], now: ['[push] {down}', 'Lean back and round you go'], hold: ['Keep holding', 'A star means: let go'], free: ['Now land it', 'The board comes round by itself'], release: ['Let go!', 'The star is a perfect landing'], done: 'You can flip' },
  grab: { name: 'Grab', next: ['Another ramp', 'Grab the board while you fly'], now: ['Hold {indy}', { keyboard: '{melon} {mute} {tail} are other grabs', gamepad: '{tail} {mute} {melon} are other grabs', touch: 'Slide it to pick another grab' }], hold: ['Keep holding', 'Let go before you land'], free: ['Now land it', ''], release: ['Let go!', 'Here comes the snow'], done: 'You can grab' },
  grind: { name: 'Rail', next: ['Rails ahead', 'Ride onto the end of one'], now: ['[push] {way}', 'Line up with the rail'], hold: ['Straight on', 'You are lined up'], on: ['You are on it', 'Ride it to the end'], done: 'You can ride rails' },
};
class Lesson {
  constructor(ui) {
    this.ui = ui;
    this.count = new Text(); this.name = new Text();
    this.line = h('div', 'let'); this.more = h('p'); this.lamps = h('div', 'lamps', { 'aria-hidden': 'true' }, ...Object.keys(LIGHTS).map((k) => lamp(k)));
    this.board = h('div', 'board', h('div', 'which', h('span', '', this.count), h('b', '', this.name)), h('div', 'say', this.line, this.more), this.lamps);
    // Like the boards on a sharp bend: this way.
    this.bend = h('div', 'bend', h('i'), h('i'), h('i'));
    this.el = h('div', 'lesson', this.board); this.shade = h('div', 'shade', this.bend);
    this.reset();
  }
  reset() { this.on = this.away = false; flag(this.el, 'away', false); flag(this.ui.root, 'lesson', false); this.id = this.state = this.said = null; this.board.hidden = true; for (const a of this.board.getAnimations()) a.cancel(); this.point(null); }

  hear({ id, n, of, state, way }) {
    const fresh = !this.on;
    this.on = !!state; flag(this.ui.root, 'lesson', this.on);
    if (!state) { this.said = null; this.point(null); fall(this.board).onfinish = (e) => { if (!this.on) this.board.hidden = true; e.target.cancel(); }; return; }
    Object.assign(this, { id, state, way: way === 'back' ? 'down' : way });
    this.count.data = `${n} of ${of}`; this.name.data = TEACH[id].name;
    this.board.hidden = false;
    if (fresh) { for (const a of this.board.getAnimations()) a.cancel(); slam(this.board, 0, 0.5, 1); }
    this.say();
  }

  // 'hold' also comes when the key is up again, and a rail is lined up with before it is ridden: look at the hands and the board.
  update(R) {
    if (!!R.rest !== this.away) { this.away = !!R.rest; flag(this.el, 'away', this.away); if (this.away) this.point(null); else if (this.on) { this.said = null; this.say(); } } // somebody sitting down is not in a hurry, and wants to know how to get up
    if (!this.on) return;
    const k = this.ui.input.out, held = { jump: k.jump, spin: Math.abs(k.steer) > 0.3, flip: Math.abs(k.pitch) > 0.3, grab: !!k.grab }[this.id];
    const part = this.state !== 'hold' ? this.state : this.id === 'grind' ? (R.mode === 'grind' ? 'on' : 'hold') : held === false ? 'free' : 'hold';
    if (part !== this.part) { this.part = part; this.say(); }
    // At the start of a turn the light still shows a star, for a landing without any. Here a star means let go, so it waits until that is due.
    const lit = (this.id === 'spin' || this.id === 'flip') && R.mode === 'air' && ['hold', 'release'].includes(this.state), light = !lit ? null : this.part === 'hold' && R.air.now === 'perfect' ? 'soon' : R.air.now;
    if (light !== this.light) { this.light = light; this.lamps.dataset.now = light || 'none'; }
  }

  say(again) {
    const { ui, id, state, way } = this, { device } = ui.input, part = this.part && state === 'hold' ? this.part : state, now = [id, part, way, device].join();
    if (now === this.said && !again) return;
    const first = this.said?.split(',')[1] !== part; this.said = now;
    const t = TEACH[id], [line, more] = part === 'done' ? ["That's it!", t.done] : part === 'again' ? ['Not quite', 'Another one is coming'] : t[part] || t.hold || t.now;
    const words = (text) => ui.words(said(typeof text === 'string' ? text : text[device], ui.settings.gear).replace('[push]', PUSHES[device]).replace('{way}', `{${way || 'left'}}`)).filter((w) => w !== ' ').map((w) => (typeof w === 'string' ? h('span', '', w.trim()) : w));
    this.line.replaceChildren(...words(line)); this.more.replaceChildren(...words(more)); this.more.hidden = !more;
    this.board.dataset.state = part;
    this.ui.rideHud.clear(); // the board may have grown over a prize
    if (first) bump(this.board, part === 'release' || part === 'now' ? 1.14 : 1.05);
    this.point(part === 'now' ? { steer: way, grind: way, spin: 'spin', flip: 'down', jump: 'jump', grab: 'grab' }[id] : null, part === 'now' && (id === 'steer' || id === 'grind') ? way : null);
  }
  reword() { if (this.on) this.say(true); }

  // While time stands still everything but the one thing to press steps back.
  point(at, side) {
    if (at !== this.at) { this.at = at; flag(this.ui.root, 'still', !!at); this.ui.thumbs?.hint(at); }
    this.shade.dataset.side = side || '';
  }
}

// ---- What the keys do right now -----------------------------------------------------------------------

// Laid out the way the hands lie on the keys. Up in the air each key says what it does, a held one lights up, and between the hands
// is the landing light: how it would go if the player let go of everything this instant. On the snow, a word on jump and boost.
const HANDS = {
  turns: [['left', 'Spin left'], ['up', 'Front flip'], ['down', 'Backflip'], ['right', 'Spin right']],
  grabs: [['indy', 'Indy'], ['melon', 'Melon'], ['mute', 'Mute'], ['tail', 'Tail'], ['boost', 'Stretch']],
  rail: [['left right', 'Slide sideways'], ['up', 'On the nose'], ['down', 'On the tail'], ['jump', 'Jump off']],
  snow: [['jump', 'Jump'], ['boost', 'Boost']],
  fallen: [['jump', 'Get up']],
  rest: [['down', 'Sit down'], ['jump', 'Hop'], ['left right', 'Go']],
};
const BITS = ['left', 'right', 'up', 'down', 'jump', 'boost', 'indy', 'melon', 'mute', 'tail'], bit = (id) => 1 << BITS.indexOf(id);
class Hands {
  constructor(ui) {
    this.ui = ui;
    this.acts = [];
    const set = (name) => HANDS[name].map(([ids, text]) => {
      const caps = h('span'), word = new Text(text), el = h('div', 'board act', caps, h('b', '', word)), act = { el, caps, word, text, ids: ids.split(' '), mask: ids.split(' ').reduce((m, id) => m | bit(id), 0), on: false };
      this.acts.push(act);
      return act;
    });
    this.turns = set('turns'); this.grabs = set('grabs');
    const rail = this.ends = set('rail'), snow = set('snow'), fallen = set('fallen'), rest = set('rest'), row = (name, acts) => h('div', name, ...acts.map((a) => a.el));
    this.jump = snow[0]; [this.sit, this.hop] = rest;
    this.left = h('div', 'side'); this.right = h('div', 'side');
    this.go = h('span', '', 'Let go: '); this.lead = new Text('Landing'); this.word = new Text('');
    this.light = h('div', 'light', h('div', 'lamps', { 'aria-hidden': 'true' }, ...Object.keys(LIGHTS).map((k) => lamp(k, true))), h('div', '', h('p', '', this.go, this.lead), h('div', 'let', this.word)));
    this.el = h('div', 'hands', h('div', 'aloft', this.left, this.light, this.right), row('rail', rail), row('snow', snow), row('fallen', fallen), row('rest', rest));
    this.reset();
  }

  // Board or skis: grabs and the ends of a rail trick go by other names.
  shod(gear) { const { grabs, ends } = NAMES[gear]; for (const a of this.grabs) a.word.data = a.text = grabs[a.ids[0]]; for (const a of this.ends) if (ends[a.ids[0]]) a.word.data = a.text = ends[a.ids[0]]; }

  reset() { this.show('none'); this.bits = -1; this.now = null; this.told = null; }

  // `room` is the length of the bottom edge in sign units. The speed has the right end of it: beside it if that can be, else above.
  place(form, u, room) {
    const LONG = 828, SPEED = 232, STAKE = 26, beside = form === 'short' || (form === 'wide' && room - SPEED >= LONG), taken = beside ? SPEED : STAKE;
    flag(this.el, 'above', !beside);
    this.el.style.setProperty('--clear', beside && room - 2 * SPEED >= LONG ? '0px' : `${(taken * u).toFixed(1)}px`);
    const size = u * (form === 'tall' ? 1 : Math.min(1, (room - taken) / LONG));
    flag(this.el, 'small', size < 0.72);
    this.el.style.setProperty('--u', `${size.toFixed(4)}px`);
  }

  // The caps, for whatever the player is holding. Grabs go under the left hand when the right one is on the arrow keys.
  label() {
    const { input } = this.ui, { device, wasd } = input, order = device === 'gamepad' ? [0, 3, 2, 1, 4] : [0, 1, 2, 3, 4];
    this.device = device; this.wasd = wasd;
    for (const a of this.acts) a.caps.replaceChildren(...a.ids.map((id) => this.ui.cap(id)));
    const turns = this.turns.map((a) => a.el), grabs = order.map((i) => this.grabs[i].el), arrows = device === 'keyboard' && !wasd;
    this.left.replaceChildren(...(arrows ? grabs : turns)); this.right.replaceChildren(...(arrows ? turns : grabs));
  }

  // With the keys switched off, the landing light and how to get going again stay: nobody knows those by heart.
  show(what, bare = false) {
    if (this.what === what && this.bare === bare) return;
    this.what = what; this.bare = bare; this.el.dataset.show = what; flag(this.el, 'bare', bare); this.ui.thumbs?.aloft(what === 'aloft' && !bare);
    if (what !== 'rest') { this.rest = null; this.ui.thumbs?.resting(null); }
  }

  update(R, hushed, taught) {
    const { input, settings } = this.ui, k = input.out, air = R.mode === 'air' ? R.air : null;
    if (input.wasd !== this.wasd || input.device !== this.device) this.label();
    const bare = settings.keys === false;
    let what = 'none';
    if (!taught) {
      // In the air only with time to do something. Then it stays until the board is down.
      if (air) what = !(bare && hushed && input.device !== 'touch') && (this.what === 'aloft' || (air.free !== false && air.eta > 0.55)) ? 'aloft' : 'none'; // without the keys, a hint of the coach hangs where the light does
      else if (R.mode === 'crash') what = R.crash?.t > 0.9 && !hushed ? 'fallen' : 'none';
      else if (R.rest) what = 'rest';
      else if (!bare) what = R.mode === 'grind' ? 'rail' : R.mode === 'ground' && !hushed ? 'snow' : 'none';
    }
    this.show(what, bare);
    if (what === 'rest' && (R.rest !== this.rest || k.jump !== this.held)) {
      this.rest = R.rest; this.held = k.jump; const up = R.rest === 'stand';
      this.sit.word.data = up ? 'Sit down' : 'Roll over'; this.hop.word.data = k.jump ? 'Let go' : up ? 'Hop' : 'Hop up';
      this.ui.thumbs?.resting(this.sit.word.data, this.hop.word.data);
    }

    const bits = (k.steer < -0.3 ? 1 : 0) | (k.steer > 0.3 ? 2 : 0) | (k.pitch > 0.3 ? 4 : 0) | (k.pitch < -0.3 ? 8 : 0) | (k.jump ? 16 : 0) | (k.boost ? 32 : 0) | (k.grab ? bit(k.grab) : 0);
    if (bits !== this.bits) {
      this.bits = bits;
      for (const a of this.acts) { const on = (bits & a.mask) !== 0; if (on !== a.on) flag(a.el, 'on', a.on = on); }
      this.jump.word.data = bits & 16 ? 'Let go at the edge' : 'Jump';
      this.ui.thumbs?.lit(bits);
    }
    if (what !== 'aloft') return;
    const now = air.now || null, { half = 0, flips = 0 } = air.lands || {}, held = (bits & ~48) !== 0, told = (now !== 'crash') * (half * 16 + flips + 8) * 2 + held;
    if (told !== this.told) {
      this.told = told;
      // What it would be: '360', 'backflip', 'flip + 360'. Nothing much yet, or nothing good, and it says whose landing this is.
      const n = Math.abs(flips), flip = n > 1 ? `${n} flips` : half ? 'flip' : flips < 0 ? 'backflip' : 'front flip';
      const what = now === 'crash' ? '' : [n && flip, half && half * 180].filter(Boolean).join(' + ');
      this.go.hidden = !held || !what || (n && half);
      this.lead.data = what || (held ? 'If you let go' : 'Landing');
    }
    if (now !== this.now) { this.now = now; this.light.dataset.now = now || 'none'; this.word.data = now ? LIGHTS[now].word : ''; }
  }
}

// ---- The book of moves --------------------------------------------------------------------------------

// A plate for every move, and beside them how the chosen one is done: acted out, with the controls lighting up as they are needed.
class Book {
  constructor(ui) {
    this.ui = ui;
    const plate = (m) => h('button', 'tile', { type: 'button', role: 'tab', value: m.id, onclick: () => { ui.sound('click'); this.show(m.id); }, onfocus: () => this.show(m.id) }, picture(tile(m.id)), h('span', '', m.tag || m.name));
    this.plates = h('div', 'plates', { role: 'tablist', 'aria-label': 'Moves' }, ...MOVES.map(plate));
    this.film = picture(`<svg viewBox="${SCENE}" aria-hidden="true"></svg>`);
    this.hint = h('div', 'hint'); this.lamps = h('div', 'lamps', { 'aria-hidden': 'true' }, ...Object.keys(LIGHTS).map((k) => lamp(k)));
    this.code = h('span', 'code'); this.name = h('span', 'let'); this.hard = h('span', 'hard');
    this.steps = h('ul', 'steps'); this.note = h('p', 'tip'); this.worth = h('dl', 'worth');
    const film = h('div', 'film', this.film, this.lamps, this.hint);
    this.page = h('article', 'board how', { role: 'tabpanel' }, film, h('div', 'told', h('h3', '', this.code, this.name, this.hard), this.steps, this.note, this.worth));
    // A thumb can also leaf through it.
    let x = 0;
    film.addEventListener('pointerdown', (e) => { x = e.clientX; });
    film.addEventListener('pointerup', (e) => { const far = e.clientX - x; if (Math.abs(far) > 36) this.leaf(far < 0 ? 1 : -1); });
  }

  // Returns the plate to start from.
  open(id = null) {
    this.show(id || this.move?.id || MOVES[0].id, true);
    this.running = performance.now();
    const step = (now) => { if (!this.running) return; requestAnimationFrame(step); this.play(this.t + Math.min(0.05, (now - this.running) / 1000)); this.running = now; };
    requestAnimationFrame(step);
    return this.plate;
  }
  stop() { this.running = 0; }
  // On a phone the plates are a strip: bring the chosen one to the middle.
  centre(quick) {
    const { plates, plate } = this;
    if (plates.scrollWidth > plates.clientWidth) plates.scrollTo({ left: plate.offsetLeft - (plates.clientWidth - plate.offsetWidth) / 2, behavior: quick || calm.matches ? 'auto' : 'smooth' });
  }
  leaf(way) { const next = way > 0 ? this.plate.nextSibling : this.plate.previousSibling; if (next) { this.ui.sound('click'); this.show(next.value); } }

  show(id, again) {
    if (this.move?.id === id && !again) return;
    const { gear } = this.ui.settings, m = this.move = moveOf(id, gear);
    this.act = scene(id, gear);
    for (const b of this.plates.children) { const on = b.value === id; b.setAttribute('aria-selected', on); if (on) this.plate = b; }
    this.centre();
    this.code.innerHTML = codeSvg(m.grade); this.hard.textContent = GRADE[m.grade];
    this.ui.letters.paint(this.name, m.name, () => ({ tall: 236, pane: 290, short: Math.min(420, this.ui.room - 590) })[this.ui.form] || 420, () => ({ tall: 30, short: 27 })[this.ui.form] || 36, { max: 104 });
    this.note.textContent = m.note;
    this.worth.hidden = !m.worth;
    this.worth.replaceChildren(...(m.worth || []).map(([what, points]) => h('div', '', h('dt', '', what), h('dd', '', ...(typeof points === 'number' ? [num(points)] : points[0] === '+' ? [h('span', '', '+'), points.slice(1)] : [points])))));
    this.reword();
    this.play(0);
  }
  reword() { if (this.move) this.steps.replaceChildren(...this.move.steps.map(([text]) => h('li', '', ...this.ui.words(text)))); this.held = null; }

  shod(gear) { for (const b of this.plates.children) b.firstChild.replaceWith(picture(tile(b.value, gear))); }

  // One moment of the picture, and with it the steps and controls that belong to that moment. The cut back to the start is a blink.
  play(t) {
    const { act, move } = this, still = calm.matches, end = act.long + 0.3;
    if (t > end) t = 0;
    this.t = t;
    const at = still ? act.best : Math.min(t, act.long);
    if (still && this.drawn === move) return;
    this.drawn = move;
    this.film.innerHTML = act.draw(at);
    this.film.style.opacity = still ? 1 : clamp(Math.min(t / 0.14, (end - t) / 0.14), 0, 1).toFixed(2);
    const held = act.keys.filter(([, a, b]) => at >= a && at < b).map(([k]) => k), name = held.join();
    if (name !== this.held) { this.held = name; this.hint.replaceChildren(...held.map((k) => this.ui.cap(k))); }
    if (name) { const [x, y] = act.at(at); this.hint.style.left = `${clamp(x + 27, 8, 288) / 3.2}%`; this.hint.style.top = `${y / 1.36}%`; }
    this.lamps.dataset.now = act.light?.(at) || 'none';
    move.steps.forEach(([, a, b], i) => flag(this.steps.children[i], 'on', !still && at >= a && at < b));
  }
}

// ---- On-screen controls ----------------------------------------------------------------------------

const REACH = 50; // px from the middle of the stick to full lock
class Thumbs {
  constructor(ui) {
    this.ui = ui;
    this.state = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, back: false };
    this.holds = new Map(); // pointer id -> 'stick' | 'jump' | 'grab' | 'boost' | 'back'
    this.knob = h('i');
    // In the air, what each way does stands round the stick.
    const turn = (way) => picture(`<svg viewBox="0 0 20 20" role="img" aria-label="Spin ${way}"><path ${way === 'right' ? 'transform="matrix(-1 0 0 1 20 0)"' : ''} d="M15.8 13.6A6.8 6.8 0 1 0 6 4.6L4.4 2.8 3 9.3l6.5-.9-1.8-2A4.4 4.4 0 1 1 13.8 12z"/></svg>`);
    this.ways = [['left', turn('left')], ['right', turn('right')], ['up', 'Front flip'], ['down', 'Backflip']].map(([way, text]) => h('b', `way ${way}`, text));
    this.stick = h('div', 'stick', this.knob, ...this.ways);
    this.level = h('i');
    this.pads = {
      jump: h('div', 'pad jump', h('span', '', 'Jump')),
      boost: h('div', 'pad boost', this.level, h('span', '', 'Boost')),
      grab: h('div', 'pad grab', h('span', '', 'Grab')),
      talk: ui.talk.pad(), // only while there are voices, see talk.js
    };
    this.picks = [['tail', 'Tail'], ['indy', 'Indy'], ['mute', 'Mute'], ['melon', 'Melon']].map(([id, name]) => h('span', '', { 'data-grab': id }, name));
    this.grabs = h('div', 'grabs', ...this.picks);
    this.el = h('div', 'touch', { hidden: true }, this.stick, this.pads.grab, this.pads.boost, this.pads.jump, this.pads.talk, this.grabs,
      h('button', 'halt', { type: 'button', 'aria-label': 'Pause' }), h('button', 'tuner', { type: 'button', 'aria-label': 'Next radio station' }, radioMark()),
      h('button', 'hail', { type: 'button', 'aria-label': 'Wave' }, picture('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 21.5C6.4 19.4 4 17 3 15c-.6-1.3 1-2.3 2-1.300l2.2 2V7.300c0-1.7 2.500-1.7 2.5 0V5.400c0-1.7 2.500-1.7 2.5 0v1.500c0-1.7 2.500-1.7 2.5 0v1.900c0-1.6 2.400-1.6 2.4 0V15c0 3-1 4.700-2 6.500zM19.5 2.500l2-1 .8 1.600-2 1zM1.5 5.500l2-1.2 1 1.500-2 1.200z"/></svg>')));
    const on = (type, fn) => this.el.addEventListener(type, fn, { passive: false });
    on('pointerdown', (e) => this.down(e));
    on('pointermove', (e) => this.move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(type, (e) => this.lift(e));
    // Without this, iOS still offers the magnifier and Android the long-press menu.
    for (const type of ['touchstart', 'touchmove', 'contextmenu']) on(type, (e) => { if (e.cancelable) e.preventDefault(); });
  }

  shod(gear) { for (const p of this.picks) p.textContent = NAMES[gear].grabs[p.dataset.grab]; }

  show(on) {
    if (this.el.hidden !== on) return;
    this.el.hidden = !on;
    this.place(); if (!on && [...this.holds.values()].includes('talk')) this.mouth(false);
    this.holds.clear();
    Object.assign(this.state, { steer: 0, pitch: 0, jump: false, grab: null, boost: false, back: false }); flag(this.ui.rideHud.behind, 'held', false);
    for (const k in this.pads) flag(this.pads[k], 'on', false);
    flag(this.grabs, 'on', false);
    this.rest();
    if (!on) this.ui.input.setTouch(null);
  }

  // Where the buttons are, read once so that a touch can be matched to the nearest.
  place() {
    if (this.el.hidden) return;
    this.spots = Object.entries(this.pads).filter(([, el]) => !el.hidden).map(([kind, el]) => { const r = el.getBoundingClientRect(); return { kind, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, r: r.width / 2 }; });
    if (![...this.holds.values()].includes('stick')) this.rest();
  }

  // Thumbs work by feel, so a touch that lands just beside a button counts as that button.
  aim(x, y) {
    let best = null, least = 26;
    for (const s of this.spots) { const off = Math.hypot(x - s.x, y - s.y) - s.r; if (off < least) { least = off; best = s.kind; } }
    return best;
  }

  // The sign with the distance is one of the hud's, but whoever holds it looks back.
  signed(x, y) { const { behind } = this.ui.rideHud; if (!('on' in behind.dataset)) return false; const r = behind.getBoundingClientRect(); return x > r.left - 6 && x < r.right + 6 && y > r.top - 6 && y < r.bottom + 6; }

  rest() {
    const { form, width, height } = this.ui, [x, y] = form === 'short' ? [96, 98] : [Math.min(92, width - 287), 104]; // clear of Grab on the narrowest phones
    flag(this.stick, 'rest', true);
    this.stick.style.transform = `translate(${x}px, ${height - y}px)`;
    this.knob.style.transform = 'none';
  }

  down(e) {
    e.preventDefault(); if (this.ui.rideHud.taken) return this.ui.input.setTouch(this.state, 'confirm'); // seen enough of it
    if (e.target.closest('.halt')) return this.ui.input.setTouch(this.state, 'pause');
    if (e.target.closest('.hail')) return this.ui.input.setTouch(this.state, 'wave');
    if (e.target.closest('.tuner')) return this.ui.input.setTouch(this.state, 'radio');
    const kind = (this.signed(e.clientX, e.clientY) && 'back') || this.aim(e.clientX, e.clientY) || (e.clientX < this.ui.width * 0.5 ? 'stick' : null);
    if (!kind || [...this.holds.values()].includes(kind)) return;
    this.holds.set(e.pointerId, kind);
    try { this.el.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
    if (kind === 'talk') return this.mouth(true);
    const s = this.state;
    if (kind === 'back') { s.back = true; flag(this.ui.rideHud.behind, 'held', true); }
    else if (kind === 'stick') { this.ox = e.clientX; this.oy = e.clientY; flag(this.stick, 'rest', false); this.lean(e.clientX, e.clientY); }
    else {
      flag(this.pads[kind], 'on', true);
      if (kind === 'jump') s.jump = true;
      if (kind === 'boost') s.boost = true;
      if (kind === 'grab') { this.gx = e.clientX; this.gy = e.clientY; flag(this.grabs, 'on', true); this.pick('indy'); }
    }
    this.send();
  }

  move(e) {
    const kind = this.holds.get(e.pointerId);
    if (kind === 'stick') this.lean(e.clientX, e.clientY);
    else if (kind === 'grab') {
      const x = e.clientX - this.gx, y = e.clientY - this.gy;
      if (Math.hypot(x, y) < 16) return;
      this.pick(Math.abs(x) > Math.abs(y) ? (x < 0 ? 'indy' : 'mute') : (y < 0 ? 'tail' : 'melon'));
    } else return;
    this.send();
  }

  lift(e) {
    const kind = this.holds.get(e.pointerId), s = this.state;
    if (!kind) return;
    this.holds.delete(e.pointerId); if (kind === 'talk') return this.mouth(false);
    if (kind === 'stick') { s.steer = s.pitch = 0; this.rest(); } else flag(kind === 'back' ? this.ui.rideHud.behind : this.pads[kind], kind === 'back' ? 'held' : 'on', false);
    if (kind === 'back') s.back = false;
    if (kind === 'jump') s.jump = false;
    if (kind === 'boost') s.boost = false;
    if (kind === 'grab') { this.pick(null); flag(this.grabs, 'on', false); }
    this.send();
  }

  mouth(open) { flag(this.pads.talk, 'on', open); this.ui.talk.send('press', [open], ''); }

  // The stick appears under the thumb and is dragged along by it, so turning back always answers at once.
  lean(x, y) {
    let dx = x - this.ox, dy = y - this.oy;
    const far = Math.hypot(dx, dy), k = far > REACH ? REACH / far : 1;
    if (far > REACH * 1.25) { this.ox += dx * (1 - REACH * 1.25 / far); this.oy += dy * (1 - REACH * 1.25 / far); }
    dx *= k; dy *= k;
    const nx = dx / REACH, ny = -dy / REACH;
    this.state.steer = stickSteer(nx); this.state.pitch = stickPitch(nx, ny);
    this.stick.style.transform = `translate(${this.ox | 0}px, ${this.oy | 0}px)`;
    this.knob.style.transform = `translate(${dx | 0}px, ${dy | 0}px)`;
  }

  pick(id) { this.state.grab = id; for (const p of this.picks) flag(p, 'pick', p.dataset.grab === id); }
  send() { this.ui.input.setTouch(this.state); }

  fill(percent) { this.level.style.transform = SCALE_Y[percent]; flag(this.pads.boost, 'full', percent > 55); }
  ready() { if (!this.el.hidden) bump(this.pads.boost, 1.2); }
  aloft(up) { flag(this.el, 'aloft', up); this.pads.boost.lastChild.textContent = up ? 'Stretch' : 'Boost'; }
  // At rest the stick and the button say it themselves: what pulling it back does, and what Jump does.
  resting(sit, hop) {
    const on = !!sit; if (!on && !this.seated) return;
    this.seated = on; flag(this.el, 'seated', on);
    this.ways[2].textContent = on ? 'Go' : 'Front flip'; this.ways[3].textContent = on ? sit : 'Backflip'; this.pads.jump.firstChild.textContent = on ? hop : 'Jump';
  }
  lit(bits) { this.ways.forEach((w, i) => flag(w, 'on', bits >> i & 1)); }
  hint(at) { for (const k in this.pads) flag(this.pads[k], 'hint', k === at); if (['steer', 'spin', 'left', 'right', 'up', 'down'].includes(at)) this.stick.dataset.hint = at; else delete this.stick.dataset.hint; }
}
