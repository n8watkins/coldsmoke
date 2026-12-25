// Everything drawn over the canvas: loading, title, the ride, pause, results and the on-screen controls.
//
// It is all trail signage: flat boards with lettering cut to fit them. Yellow means now (the trick that just landed, the one
// button that matters), spruce is standing information, red is trouble, and a pointed end always points at something.
// Sizes are in sign units (`--u` in ui.css), so one set of numbers covers a phone and a cinema display.
import { rng, clamp, lerp } from './math.js';
import { stickSteer, stickPitch } from './input.js';
import { MEDALS } from './tricks.js';
import { MOVES, SCENE, moveOf, scene, tile } from './moves.js';

const FONTS = 'https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,800&family=Overpass:wght@600..700&display=swap';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---- Small helpers ------------------------------------------------------------------------------

// h('button', 'board yellow', { onclick }, 'Drop in'): strings and nodes are children, plain objects are properties.
function h(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) {
    if (k == null) continue;
    if (k instanceof Node || typeof k === 'string') e.append(k);
    else for (const key in k) { if (key in e) e[key] = k[key]; else e.setAttribute(key, k[key]); }
  }
  return e;
}
const picture = (markup) => { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstChild; };
const flag = (el, name, on) => { if (on) el.dataset[name] = ''; else delete el.dataset[name]; };
const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const count = (x) => (Array.isArray(x) ? x.length : x || 0);
const units = (n) => `calc(${+n.toFixed(2)} * var(--u))`;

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
  gap: ['Fell in the crevasse', 'Hold {boost} on the way in, and let go of {jump} right at the edge.'],
  sideways: ['Landed sideways', 'Let go of the spin a little sooner.'],
  over: ['Flipped too far', 'Let go of the flip a little sooner.'],
  short: ['Not all the way round', 'Let go sooner, or save the flip for a bigger jump.'],
  hard: ['Landed too hard', 'Brake a little before you take off.'],
  ground: ['Bad landing'],
};
const LANDING = { perfect: 'Perfect landing', clean: 'Clean landing', sketchy: 'Sketchy landing' };
const NEAR = { tree: 'Tree', rock: 'Rock' };
const CONDITIONS = { dawn: 'First light', bluebird: 'Bluebird', aurora: 'Northern lights' };

// How hard each part of the run is, in the signs used on North American trail maps. They differ in shape as well as colour.
const CODES = { 'Summit bowl': 'black', Couloir: 'double', Glades: 'blue', 'Terrain park': 'park', 'The gap': 'double', 'Home run': 'green' };
const CODE_COLOUR = { green: '#23934a', blue: '#1f66ad', black: '#0b211b', double: '#0b211b', park: '#f0741f' };
const CODE_SHAPE = {
  green: '<circle cx="20" cy="20" r="16"/>', blue: '<path d="M5 5h30v30H5z"/>', black: '<path d="M20 1l17 19-17 19L3 20z"/>',
  double: '<path d="M18 1l16 19-16 19L2 20zM50 1l16 19-16 19-16-19z"/>', park: '<ellipse cx="27" cy="20" rx="25" ry="15"/>',
};
const CODE_WIDTH = { double: 68, park: 54 };
const GRADE = { green: 'Easy', blue: 'Medium', black: 'Hard', double: 'Very hard' };
const codeSvg = (c) => `<svg viewBox="0 0 ${CODE_WIDTH[c] || 40} 40" fill="${CODE_COLOUR[c]}" aria-hidden="true">${CODE_SHAPE[c]}</svg>`;
const codeSign = (name) => codeSvg(CODES[name] || 'blue');

// The conditions, as enamel pictograms: one ridge under three skies.
const RIDGE = ['M-4 64 22 34 33 42 53 14 71 40 80 34 112 64Z', 'M-4 64 22 34 20 46 27 52 21 64ZM53 14 49 34 57 41 52 52 60 64H36L45 46ZM80 34 78 47 86 64H72Z'];
const view = (sky, lit, shade) => `<svg viewBox="0 0 144 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${sky}<path fill="${lit}" d="${RIDGE[0]}"/><path fill="${shade}" d="${RIDGE[1]}"/></svg>`;
const VIEWS = {
  dawn: view('<path fill="#8fb7dc" d="M0 0h144v64H0z"/><path fill="#ffdf9e" d="M0 28h144v36H0z"/><circle cx="97" cy="35" r="12" fill="#ffc21a"/>', '#f4f8fb', '#86a8d2'),
  bluebird: view('<path fill="#2f7fd0" d="M0 0h144v64H0z"/><circle cx="98" cy="23" r="8" fill="#f4f8fb"/>', '#f4f8fb', '#a5c8ea'),
  aurora: view('<path fill="#0d2036" d="M0 0h144v64H0z"/><path fill="#35c987" d="M0 24C26 4 50 28 84 14s44-10 60-4v14c-18-6-38 8-62 8S28 24 0 40z"/>', '#a3bdd2', '#38546f'),
};
// The game may name its conditions differently; match on what it calls them.
const viewOf = (c) => VIEWS[c.id] || (/north|aurora|night/i.test(c.id + c.name) ? VIEWS.aurora : /blue|noon|day/i.test(c.id + c.name) ? VIEWS.bluebird : VIEWS.dawn);

// An outfit, as the rider wears it from the waist up.
const bust = (o) => `<svg viewBox="0 -1 64 35" aria-hidden="true"><g fill="${o.ink}" stroke="${o.ink}" stroke-width="2.6" stroke-linejoin="round"><path d="M9 35c0-11 6-15.5 16-15.5h14c10 1 16 5.5 16 15.5z"/><path d="M21 14.5C21 6 25.5 2 32 2s11 4 11 12.5l-3 1.5H24z"/></g>
<path fill="${o.main}" d="M9 34c0-10 6-14.5 16-15.5h14c10 1 16 5.5 16 15.5z"/>
<path fill="${o.second}" d="M12.5 25.5c2.5-4.5 7-6.5 12.5-7h14c5.5.5 10 2.5 12.5 7z"/><path fill="${o.pack}" d="M21 18.6h4.2V34H21zm17.8 0H43V34h-4.2z"/><path fill="${o.neck}" d="M25.5 13h13v7h-13z"/>
<path fill="${o.shell}" d="M21 14.5C21 6 25.5 2 32 2s11 4 11 12.5l-3 1.5H24z"/><path fill="${o.shell2}" d="M29.5 2.2 32 2l2.5.2V8h-5z"/><rect fill="${o.ink}" x="22.5" y="8" width="19" height="7.6" rx="3.4"/><rect fill="${o.lensA}" x="24" y="9.3" width="16" height="5" rx="2.3"/></svg>`;

const METAL = { gold: ['#ffc21a', '#c98d00'], silver: ['#d5dfe5', '#8fa1ac'], bronze: ['#d79a63', '#94592a'] };
function medalDisc(m) {
  const [face, line] = METAL[m] || ['none', '#c3d9d6'];
  return `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="26" fill="${face}" stroke="${line}" stroke-width="3"/>
<path fill="${line}" d="M10 38 24 18l6 8 4-5 12 17z"/></svg>`;
}

const ARROW = { left: 'M9 0v10L0 5z', right: 'M1 0v10l9-5z', up: 'M0 9h10L5 0z', down: 'M0 1h10L5 10z' };
const key = (k) => h('kbd', '', ARROW[k] ? picture(`<svg viewBox="0 0 10 10" aria-label="${k} arrow"><path d="${ARROW[k]}"/></svg>`) : k);
const ARROWS = ['left', 'right', 'up', 'down'];
// Where each control is. A stick, on a pad or under a thumb, is drawn as one that is pushed that way.
const LEFT_HAND = { left: 'A', right: 'D', up: 'W', down: 'S', indy: 'J', melon: 'K', mute: 'L', tail: 'I' };
const ON_ARROWS = { indy: 'Z', melon: 'X', mute: 'C', tail: 'V' };
const ON_PAD = { jump: 'A', boost: 'RT', indy: 'X', melon: 'RB', mute: 'B', tail: 'Y' };
const UNDER_THUMB = { jump: 'Jump', boost: 'Boost', indy: 'left', melon: 'down', mute: 'right', tail: 'up' };
const PUSH = { left: [-4.5, 0, 0], right: [4.5, 0, 180], up: [0, -4.5, 90], down: [0, 4.5, 270] };
const stickCap = (way) => { const [x, y, turn] = PUSH[way]; return h('kbd', 'stick-cap', picture(`<svg viewBox="-11 -11 22 22" role="img" aria-label="stick ${way}"><circle r="11"/><circle cx="${x}" cy="${y}" r="6"/><path transform="translate(${x} ${y}) rotate(${turn})" d="M2-3.4v6.8L-3.6 0z"/></svg>`)); };

// The landing light, and the signs drivers already know: a round one to go, a triangle to beware, eight corners to stop.
const LIGHTS = {
  perfect: { word: 'Perfect', face: '#1c8a48', mark: '#fff', shape: '<circle cx="20" cy="20" r="18"/>', sign: '<path d="M20 7l3.9 8.3 9.1 1.1-6.7 6.2 1.8 9L20 27.2 11.9 31.6l1.8-9L7 16.4l9.1-1.1z"/>' },
  clean: { word: 'Clean', face: '#1c8a48', mark: '#fff', shape: '<circle cx="20" cy="20" r="18"/>', sign: '<path d="M8.7 21.4l4-4 4.9 4.9L27.6 12l4 4-14 14.2z"/>' },
  sketchy: { word: 'Sketchy', face: '#ffc21a', mark: '#0b211b', shape: '<path d="M20 5 36 33.5H4z" stroke-width="5" stroke-linejoin="round"/>', sign: '<path d="M17.3 12.5h5.4l-1 11.5h-3.4zM17.3 26.3h5.4v5h-5.4z"/>' },
  crash: { word: 'Crash', face: '#cf2e24', mark: '#fff', shape: '<path d="M12.5 2h15L38 12.5v15L27.5 38h-15L2 27.5v-15z"/>', sign: '<path d="M10.4 14.2l3.8-3.8L20 16.2l5.8-5.8 3.8 3.8L23.8 20l5.8 5.8-3.8 3.8L20 23.8l-5.8 5.8-3.8-3.8 5.8-5.8z"/>' },
};
// On its own a lamp is coloured; on a board of its colour the two change places.
const lamp = (state, swap) => { const l = LIGHTS[state], [face, mark] = swap ? [l.mark, l.face] : [l.face, l.mark]; return picture(`<svg class="lamp" viewBox="0 0 40 40" data-lamp="${state}" role="img" aria-label="${l.word}"><g fill="${face}" stroke="${face}" stroke-width="0">${l.shape}</g><g fill="${mark}">${l.sign}</g></svg>`); };

// The loading picture: a trail map painted for the wall of a lift station, and the run down it.
const RUN = 'M905 196C900 236 948 250 940 292S868 338 884 384s74 40 66 88-96 40-92 92 92 34 90 86-104 42-98 96 84 32 100 78';
const POSTER = 'viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"';
const trail = `<svg ${POSTER} fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="${RUN}" stroke="#0b211b" stroke-width="17"/><path d="${RUN}" stroke="#ffc21a" stroke-width="9"/></svg>`;
function trailMap() {
  const r = rng(11), trees = [];
  for (let i = 0; i < 210; i++) {
    const y = 560 + 330 * r() ** 0.8, x = r.range(-10, 1610), s = 9 + (y - 540) * 0.075, near = Math.abs(x - (900 + 40 * Math.sin(y / 45)));
    if (near < 46 + (y - 560) * 0.1 || (y < 690 && r() < 0.45)) continue;
    trees.push([y, `<path fill="${y > 800 ? '#123c30' : r() < 0.5 ? '#1c5644' : '#2b6b57'}" d="M${x | 0} ${(y - s * 4.2) | 0}l${s | 0} ${(s * 4.4) | 0}h-${(s * 2) | 0}z"/>`]);
  }
  trees.sort((a, b) => a[0] - b[0]);
  return `<svg ${POSTER}>
<path fill="#8fb7dc" d="M0 0h1600v900H0z"/><path fill="#b9d3e6" d="M0 250h1600v650H0z"/><path fill="#ffdf9e" d="M0 400h1600v500H0z"/><circle cx="1290" cy="380" r="74" fill="#ffc21a"/>
<path fill="#c9dcea" d="M0 520 130 420l90 60 150-150 120 130 110-70 160 150 340-60 150-120 100 90 110-80 140 160v420H0z"/>
<path fill="#f4f8fb" d="M0 800 300 610l130 60 190-240 70 40 215-280 95 130 60-40 230 290 90-50 230 260v130H0z"/>
<path fill="#93b4d9" d="M905 190 690 470l-70-40-190 240-130-60L40 775 330 740l120-60 90 30 130-190 70 50 90-140-20-60zM1060 280l-60 40 60 90-20 80 90 90 40 80 120-10zM1380 520l-90 50 60 70-10 60 120-10z"/>
<path fill="#dbe7f1" d="M0 800 300 700l260 60 240-90 220 80 200-60 190 60 190-40v190H0z"/>${trees.map((t) => t[1]).join('')}</svg>`;
}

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
    this.settings = { quality: 'auto', music: 0.7, effects: 0.8, muted: false, keys: true };
    this.info = { mountain: '', conditions: [], condition: null, best: 0 };
    this.fn = () => {};
    this.open = null;            // the menu that has the keys, or null while riding
    this.aside = null;           // 'settings' or 'moves', while one of them covers the menu it was opened from
    this.leaving = [];           // boards on their way down
    this.opening = [0, 0];       // the middle of what the menu leaves uncovered, -1 to 1 right and up: a place to frame a subject
    this.letters = new Signwriter(root);
    // Cut the lettering again once the real typeface is here. If it never comes, the fallback is already up. (Asked for by name:
    // Safari never fires `loadingdone`.)
    const recut = () => document.fonts?.load('800 50px Anybody').then((f) => { if (f.length) this.letters.recut(); }, () => {});
    if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', '', { rel: 'stylesheet', href: FONTS, onload: recut })); else recut();
    // Room for lettering on a signpost board, in sign units.
    this.column = () => ({ wide: 440, short: 420, tall: this.room, pane: (this.room - 12) / 2 })[this.form] - 40;

    this._sheets();
    this.rideHud = new Ride(this);
    this.thumbs = new Thumbs(this);
    this.news = h('div', 'board');
    root.append(this.painting, this.rideHud.el, this.thumbs.el, this.sign, this.resultsEl, h('div', 'note', this.news));

    this.fitTo(root.clientWidth || innerWidth, root.clientHeight || innerHeight);
    new ResizeObserver(([e]) => this.fitTo(e.contentRect.width, e.contentRect.height)).observe(root);

    input.onDevice = () => this._device();
    root.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && e.target.closest?.('button') !== this._over) { this._over = e.target.closest('button'); if (this._over) this.sound('hover'); } });
    addEventListener('pointerdown', () => flag(root, 'keys', false), { capture: true, passive: true });
    addEventListener('keydown', (e) => { if (e.key === 'Tab' && this.open) flag(root, 'keys', true); });
    // A pinch or a double tap would zoom the page out from under the thumbs.
    for (const type of ['gesturestart', 'dblclick']) root.addEventListener(type, (e) => e.preventDefault());
    this._device();
    this.hide();
  }

  onAction(fn) { this.fn = fn; }
  sound(kind) { this.bus.emit('ui', { kind }); }

  // ---- Screens ---------------------------------------------------------------------

  loading(p, label) {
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

  title({ mountain, seed, conditions, condition, best, settings } = {}) {
    const info = this.info, first = this.screen !== 'title';
    if (mountain !== undefined) info.mountain = mountain;
    if (seed !== undefined) info.seed = seed;
    if (condition !== undefined) info.condition = condition;
    if (best !== undefined) info.best = best;
    if (settings) this.setSettings(settings);
    if (conditions) this._conditions(conditions);
    this._pick(info.condition);
    this.letters.paint(this.nameText, info.mountain || 'Unnamed peak', this.column, () => (this.form === 'short' ? 36 : 44), { max: 138 });
    this.bestText.replaceChildren(...(info.best ? ['Best score here ', h('b', '', num(info.best))] : ['No score here yet']));
    if (!first) return;
    const opening = this.screen === 'loading';
    this._clear(opening);
    this.screen = 'title';
    if (opening) {
      const fade = this.painting.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' });
      fade.onfinish = () => { this.painting.hidden = true; };
    }
    this._raise('title', { without: [this.step], keep: opening ? [this.mark] : [] });
    this._menu(this.sign, this.go);
  }

  ride(plan) {
    this._clear();
    this.screen = 'ride';
    this._menu(null);
    this.rideHud.start(plan);
    this._device();
  }

  update(R, dt) { if (this.screen === 'ride') this.rideHud.update(R, dt); }

  pause(show) {
    if (show === (this.screen === 'pause')) return;
    this._shut();
    if (show) {
      this.screen = 'pause';
      this.rideHud.el.hidden = true;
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

  // `r` is the data of the `finish` event. `photo` is an image URL, a canvas or an image element.
  results(r, { best, isNew, photo } = {}) {
    this._clear();
    this.screen = 'results';
    const L = this.letters, won = METAL[r.medal] ? r.medal : null;
    const next = Object.keys(MEDALS).sort((a, b) => MEDALS[a] - MEDALS[b]).find((m) => MEDALS[m] > r.score);
    if (isNew) this.info.best = r.score; else if (best) this.info.best = best;

    flag(this.total, 'new', isNew);
    this.total.classList.toggle('yellow', !!isNew);
    L.paint(this.totalText, num(r.score), this.column, 92, { max: 112 });
    this.record.replaceChildren(...(isNew ? [`New best on ${this.info.mountain || 'this mountain'}`] : best ? [`Best on ${this.info.mountain || 'this mountain'} `, h('b', '', num(best))] : ['First run on this mountain']));
    this.medal.replaceChildren(picture(medalDisc(won)), h('div', '',
      h('strong', 'let', won ? `${won[0].toUpperCase()}${won.slice(1)} medal` : 'No medal'),
      h('p', '', next ? `${num(MEDALS[next] - r.score)} more for ${next}` : 'There is nothing above it')));

    this.photo.hidden = !photo;
    if (photo) {
      const shot = typeof photo === 'string' ? h('img', '', { src: photo, alt: 'The rider in the air' }) : photo;
      this.photo.replaceChildren(shot, h('figcaption', '', h('span', '', 'Biggest air'), h('b', '', this._air(r))));
    }
    const facts = [['Time', clock(r.time)], ['Top speed', `${Math.round(r.topSpeed * 3.6)}`, 'km/h'], ['Near misses', num(count(r.nears))], ['Crashes', num(count(r.crashes))]];
    if (!photo) facts.splice(2, 0, ['Biggest air', (r.bigAir || 0).toFixed(1), 's']);
    flag(this.facts, 'many', !photo);
    this.facts.replaceChildren(...facts.map(([k, v, unit]) => h('div', 'board', h('dt', '', k), h('dd', '', v, unit ? h('small', '', ` ${unit}`) : null))));

    // The same trick landed five times is one line, not five.
    const sums = new Map();
    for (const t of r.tricks || []) { const s = sums.get(t.name) || { name: t.name, n: 0, points: 0 }; s.n++; s.points += t.points; sums.set(t.name, s); }
    const list = [...sums.values()].sort((a, b) => b.points - a.points), top = r.bestTrick?.name ? r.bestTrick : null;
    this.bestTrick.hidden = !top;
    if (top) {
      L.paint(this.bestTrickText, top.name, this.column, 34, { max: 125 });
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
    this._menu(this.resultsEl, this.again);
  }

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
    const { quality, music, effects, muted, outfit, keys } = Object.assign(this.settings, s), check = (buttons, value) => { for (const b of buttons) b.setAttribute('aria-checked', b.value === value); };
    check(this.qualities, quality); check(this.sounds, muted ? 'off' : 'on'); check(this.airKeys, keys === false ? 'off' : 'on');
    for (const b of this.outfits.children) { const on = +b.value === (outfit || 0); b.setAttribute('aria-checked', on); if (on) this.wearing.textContent = b.getAttribute('aria-label'); }
    for (const [el, v] of [[this.music, music], [this.effects, effects]]) { el.value = Math.round(v * 100); el.style.setProperty('--at', v); }
    // The rider on the plates wears what the player wears.
    const o = this.clothes?.[outfit || 0];
    if (o) for (const [part, colour] of Object.entries({ ink: o.ink, jacket: o.main, pants: o.pant, boots: o.boot, mitts: o.mitt, helmet: o.shell, lens: o.lensA, top: o.board[0], base: o.board[3] })) this.root.style.setProperty(`--fig-${part}`, colour);
  }

  // What there is to wear: a list of names with their colours.
  wardrobe(list) { this.clothes = list; this.outfits.replaceChildren(...list.map(this._outfit)); this.setSettings({}); }

  // A line of news that belongs to no screen: note('Sound off').
  note(text) {
    this.news.textContent = text;
    this.news.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 1400 });
  }

  // ---- Building the signpost --------------------------------------------------------

  _sheets() {
    const L = this.letters, mark = (tag, cls, text, size, opt, width = this.column) => { const t = h('span', 'let'), el = h(tag, `board ${cls}`, t); this._later.push(() => L.paint(t, text, width, size, opt)); return el; };
    this._later = [];
    const button = (cls, text, onclick) => h('button', `board small ${cls}`, { type: 'button', onclick }, text);
    const cut = (size, low) => () => (this.form === 'short' ? low : size);  // lettering is lower where the page is
    const go = (text, onclick, width = this.column) => { const t = h('span', 'let'); this._later.push(() => L.paint(t, text, () => width() - 24, cut(54, 48), { max: 128 })); return h('button', 'finger go', { type: 'button', onclick }, t); };
    const act = (name, value, sound = 'click') => () => { this.sound(sound); this.fn(name, value); };
    const gap = () => h('div', 'gap');
    const learn = (text) => h('button', 'board small learn', { type: 'button', onclick: (e) => this._moves(null, e.currentTarget) }, h('span', '', text), key('H'));

    // Title, which is also the loading screen: the wordmark goes up first and stays up.
    this.mark = mark('h1', 'mark', 'Coldsmoke', cut(96, 74));
    this.stepName = new Text(); this.stepDone = new Text();
    this.step = h('div', 'board snow small step', { role: 'status' }, h('span', '', this.stepName), h('b', '', this.stepDone));
    this.nameText = h('span', 'let');
    this.bestText = h('p', 'board small');
    this.tiles = h('div', 'tiles', { role: 'radiogroup', 'aria-label': 'Conditions' });
    this.go = go('Drop in', act('start', undefined, 'start'));
    this.controls = h('dl', 'board keys');
    const title = h('section', 'sheet front', { 'aria-label': 'Coldsmoke' }, this.mark, this.step,
      h('h2', 'board snow name', this.nameText), h('div', 'row here', this.bestText, button('', 'New mountain', act('reroll', 'title'))),
      gap(), this.tiles, gap(), this.go, gap(), this.controls, h('div', 'row more', learn('Moves'), button('', 'Settings', (e) => this._settings(e))));

    this.resume = go('Resume', act('resume'));
    this.allControls = h('dl', 'board keys');
    const pause = h('section', 'sheet halted', { 'aria-label': 'Paused' }, mark('h2', 'mark', 'Paused', cut(74, 60), { max: 120 }), gap(), this.resume, gap(),
      h('div', 'row more', button('', 'Restart', act('restart', 'pause')), button('', 'Settings', (e) => this._settings(e)), button('', 'Leave the run', act('quit', 'pause', 'back'))), gap(), learn('How to do every move'), this.allControls);

    const settings = h('section', 'sheet tuning', { 'aria-label': 'Settings' }, mark('h2', 'mark', 'Settings', cut(74, 60), { max: 120 }), gap(), ...this._options(), gap(), go('Done', () => this._return()));

    this.book = new Book(this);
    const beside = () => (this.form === 'pane' ? 250 : this.column()); // the plates are a narrower column there
    const moves = h('section', 'sheet book', { 'aria-label': 'Moves' }, mark('h2', 'mark', 'Moves', () => (this.form === 'short' || this.form === 'tall' ? 52 : 74), { max: 120 }, beside), gap(), this.book.plates, gap(), go('Done', () => this._return(), beside), this.book.page);

    this.trouble = h('div', 'board');
    this.reload = go('Reload', () => location.reload());
    const error = h('section', 'sheet trouble', { 'aria-label': 'Problem', role: 'alert' }, mark('h1', 'mark red', 'Game stopped', cut(74, 60), { max: 120 }), this.trouble, gap(), this.reload);

    this.sheets = { title, pause, settings, moves, error };
    this.sign = h('div', 'sign', h('div', 'post'), ...Object.values(this.sheets));
    this.painting = h('div', 'painting', picture(trailMap()), h('div', 'reveal', h('div', '', picture(trail))));
    this.painting.style.setProperty('--p', 0);

    // Results.
    this.totalText = h('span', 'let');
    this.total = h('h2', 'board total', this.totalText);
    this.medal = h('div', 'board medal');
    this.record = h('p', 'board snow small');
    this.again = go('Ride again', act('restart', 'results', 'start'));
    this.photo = h('figure', 'photo');
    this.facts = h('dl', 'facts');
    this.bestTrickText = h('span', 'let'); this.bestTrickPoints = new Text();
    this.bestTrick = h('div', 'board best', h('p', '', h('span', '', 'Best trick'), h('b', '', this.bestTrickPoints)), this.bestTrickText);
    // The line that adds them up stays in sight, with an arrow while there are more to scroll to.
    this.tricks = h('ul', 'tricks', { tabIndex: 0, 'aria-label': 'Tricks landed', onscroll: () => this._more() });
    this.resultsEl = h('section', 'results', { 'aria-label': 'Results', hidden: true },
      h('div', 'head', this.total, this.record, this.medal),
      this.tally = h('div', 'tally', { onscroll: () => this._more() }, this.photo, this.facts, this.bestTrick, this.tricks),
      h('div', 'foot', this.again, h('div', 'row more', button('', 'New mountain', act('reroll', 'results')), button('', 'Back to title', act('quit', 'results', 'back')))));
  }

  _options() {
    // Show the change here first, then tell the game.
    const set = (change, name, value) => { this.setSettings(change); this.fn(name, value); };
    const choice = (value, label, pick) => h('button', '', { type: 'button', role: 'radio', value, onclick: () => { this.sound('click'); pick(value); } }, label);
    const slider = (name, label) => h('input', 'slide', {
      type: 'range', min: 0, max: 100, step: 5, 'aria-label': label, onchange: () => this.sound('click'),
      oninput: (e) => { const v = { [name]: e.target.value / 100 }; set(v, 'volume', { music: this.settings.music, effects: this.settings.effects, ...v }); },
    });
    this.qualities = [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([v, t]) => choice(v, t, () => set({ quality: v }, 'quality', v)));
    this.sounds = [['on', 'On'], ['off', 'Off']].map(([v, t]) => choice(v, t, () => set({ muted: v === 'off' }, 'mute', v === 'off')));
    this.music = slider('music', 'Music volume');
    this.effects = slider('effects', 'Effects volume');
    this.airKeys = [['on', 'On'], ['off', 'Off']].map(([v, t]) => choice(v, t, () => set({ keys: v === 'on' }, 'keys', v === 'on')));
    // New shaders and meshes mean starting the picture again, and a run does not survive that.
    this.warning = h('p', '', 'Changing this ends the run');
    const row = (cls, label, ...control) => h('div', `board option ${cls}`, h('div', '', ...[label].flat()), ...control);
    const group = (label, kids) => h('div', 'choices', { role: 'radiogroup', 'aria-label': label }, ...kids);
    this.outfits = group('Outfit', []); this.wearing = h('span');
    this._outfit = (o, i) => { const b = choice(i, picture(bust(o)), () => set({ outfit: i }, 'outfit', i)); b.setAttribute('aria-label', o.name); return b; };
    return [row('wear', ['Outfit', this.wearing], this.outfits), row('picture', 'Graphics', group('Graphics quality', this.qualities), this.warning),
      row('loud', 'Music', this.music, h('div', '', 'Effects'), this.effects), row('flat hear', 'Sound', group('Sound', this.sounds)), row('flat help', 'Keys in the air', group('Keys in the air', this.airKeys))];
  }

  _conditions(list) {
    this.info.conditions = list.map((c) => (typeof c === 'string' ? { id: c, name: CONDITIONS[c] || c } : { id: c.id, name: c.name || c.label || CONDITIONS[c.id] || c.id }));
    const choose = (id) => { this._pick(id); this.sound('click'); this.fn('condition', id); };
    this.tiles.replaceChildren(...this.info.conditions.map((c) => h('button', 'tile', { type: 'button', role: 'radio', value: c.id, onclick: () => choose(c.id) }, picture(viewOf(c)), h('span', '', c.name))));
  }
  _pick(id) { this.info.condition = id; for (const t of this.tiles.children) t.setAttribute('aria-checked', t.value === id); }

  // Settings and moves cover the menu they were opened from, and give it back when they are done.
  _cover(name, opener, first) {
    this.sound('click');
    this._opener = opener;
    this.aside = name;
    this._raise(name);
    this._menu(this.sign, first);
  }
  _shut() { if (this.aside === 'moves') this.book.stop(); this.aside = null; this.brisk = false; }
  _return() {
    const brisk = this.brisk;
    this.sound('back');
    if (brisk) return this.fn('resume');
    this._shut();
    this._raise(this.screen, { without: [this.step] });
    this._menu(this.sign, this._opener);
  }
  _settings(e) {
    this.warning.hidden = this.screen !== 'pause';
    this._cover('settings', e.currentTarget, this.sheets.settings.querySelector('[aria-checked="true"]'));
  }
  _moves(id, opener = document.activeElement) {
    if (this.aside === 'moves') return this._return();
    if (this.aside || !this.sheets[this.screen]) return;
    this._cover('moves', opener, this.book.open(id));
    this.book.centre(true);
  }

  // The control for something the rider does, on whatever the player is holding.
  cap(what) {
    const { device, wasd } = this.input;
    if (what in PUSH && device !== 'keyboard') return stickCap(what);
    if (device === 'gamepad') { const k = key(ON_PAD[what]); k.className = 'round'; return k; }
    if (device === 'touch') { const k = key(UNDER_THUMB[what]); if (what in ON_ARROWS) k.prepend('Grab '); k.className = `thumb ${what}`; return k; }
    return key({ jump: 'Space', boost: 'Shift' }[what] || (wasd ? LEFT_HAND : ON_ARROWS)[what] || what);
  }
  // A line with controls in it, such as 'Hold {jump}', ready to go on a board.
  words(text) { return text.split(/\{(\w+)\}/).flatMap((part, i) => (i % 2 ? [LIGHTS[part] ? lamp(part) : this.cap(part)] : part ? [part] : [])); }

  _air(r) { return `${(r.bigAir || 0).toFixed(1)} s${r.bigHeight ? `, ${Math.round(r.bigHeight)} m up` : ''}`; }

  // What the hands do, for whatever they are holding.
  _explain() {
    const d = this.input.device, wasd = this.input.wasd, grabs = wasd ? ['J', 'K', 'L', 'I'] : ['Z', 'X', 'C', 'V'];
    const rows = {
      keyboard: [[wasd ? ['W', 'A', 'S', 'D'] : ARROWS, 'Steer. In the air, spin and flip'], [['Space'], 'Hold, then let go to jump'], [grabs, 'Grab in the air'], [['Shift'], 'Boost']],
      gamepad: [[['Left stick'], 'Steer. In the air, spin and flip'], [['A'], 'Hold, then let go to jump'], [['X', 'Y', 'B', 'RB'], 'Grab in the air'], [['RT'], 'Boost']],
      touch: [[['Left thumb'], 'Steer. In the air, spin and flip'], [['Right thumb'], 'Hold Jump, then let go. Slide Grab to pick one']],
    }[d];
    const more = {
      keyboard: [[['up', 'down'], 'Tuck for speed, or brake'], [['Q'], 'Change camera'], [['R'], 'Put me back on the run'], [['M'], 'Sound on or off'], [['Esc'], 'Pause']],
      gamepad: [[['Left stick'], 'Up to tuck, down to brake'], [['LB'], 'Change camera'], [['Back'], 'Put me back on the run'], [['Start'], 'Pause']],
      touch: [[['Left thumb'], 'Up to tuck for speed, down to brake']],
    }[d];
    const fill = (el, list, foot) => el.replaceChildren(...list.flatMap(([k, text]) => [h('dt', '', ...k.map(key)), h('dd', '', text)]), foot ? h('p', '', foot) : '');
    fill(this.controls, rows, d === 'keyboard' ? (wasd ? 'Arrow keys with Z X C V work too' : 'W A S D with J K L I work too') : null);
    fill(this.allControls, [...rows, ...more]);
  }

  // ---- Raising and lowering ---------------------------------------------------------

  _raise(name, { only, without = [], keep = [] } = {}) {
    for (const a of this.leaving) a.cancel();
    this.sign.hidden = false;
    flag(this.sign, 'full', name === 'moves');
    for (const key in this.sheets) this.sheets[key].hidden = key !== name;
    const parts = [...this.sheets[name].children];
    for (const part of parts) {
      part.hidden = only ? !only.includes(part) : without.includes(part);
      for (const a of part.getAnimations()) a.cancel();
    }
    this._settle(); // before they are thrown: a board in the air reaches over the edge of its sheet
    parts.filter((p) => !p.hidden && p.className !== 'gap' && !keep.includes(p)).forEach((p, i) => slam(p, i * 38, i ? 0.3 : 0.5, i % 2 ? -1 : 1));
  }

  // After anything that moves boards about. Every form has room for its boards, but for a page smaller than any of them the
  // sheet scrolls. This is also the moment to see what is left uncovered.
  _settle() {
    for (const sheet of Object.values(this.sheets)) {
      flag(sheet, 'over', false);
      if (!sheet.hidden && !this.sign.hidden) flag(sheet, 'over', sheet.scrollHeight > sheet.clientHeight + 1);
    }
    const upright = this.form === 'pane' || this.form === 'tall';
    if (this.screen === 'results') this.opening = [0, upright ? 0.5 : 0];
    if (this.screen !== 'title' || this.sheets.title.hidden) return;
    // Offsets, not client rectangles: the boards may still be in the air.
    const { sign, mark, go } = this, below = mark.offsetTop + mark.offsetHeight, above = this.nameText.parentNode.offsetTop;
    // On a short page the controls stand in the far corner, so the room is above them.
    const lift = this.form === 'short' ? (this.controls.offsetHeight + 14) / this.height : 0;
    this.opening = upright ? [0, 1 - (2 * sign.offsetTop + below + above) / this.height] : [(sign.offsetLeft + go.offsetLeft + go.offsetWidth) / this.width, lift];
  }

  // Leaving the signpost: every board drops off it, bottom one first.
  _lower() {
    if (this.sign.hidden) return;
    const sheet = Object.values(this.sheets).find((s) => !s.hidden), parts = [...sheet.children].filter((p) => !p.hidden && p.className !== 'gap').reverse();
    const drop = calm.matches ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none' }, { transform: 'translateY(105%)' }];
    const post = this.sign.firstChild.animate(drop, { duration: calm.matches ? 120 : 380, delay: 60, easing: 'cubic-bezier(.6, 0, 1, .7)', fill: 'forwards' });
    this.leaving = [post, ...parts.map((p, i) => fall(p, i * 26, i % 2 ? -1 : 1))];
    // Raising another sheet meanwhile cancels these, and then the sign stays.
    this.leaving.at(-1).onfinish = () => { this.sign.hidden = true; for (const a of this.leaving) a.cancel(); this.leaving = []; };
  }

  _clear(keepPainting) {
    this.rideHud.el.hidden = true;
    this.resultsEl.hidden = true;
    if (!keepPainting) this.painting.hidden = true;
    this._shut();
    if (this.screen === 'title' || this.screen === 'pause') { this.open = null; this._lower(); } else if (!keepPainting) this.sign.hidden = true;
  }

  // ---- Finding your way around with keys or a stick ----------------------------------

  // `el` gets the keys. With null they belong to the ride, and with nothing at all nobody is listening.
  _menu(el, first) {
    this.open = el || null;
    this.first = first;
    this.input.menu = el === null ? null : (cmd) => { if (this.open) this._nav(cmd); };
    if (first) first.focus({ preventScroll: true });
    else if (this.root.contains(document.activeElement)) document.activeElement.blur();
  }

  _nav(cmd) {
    const at = this.open.contains(document.activeElement) ? document.activeElement : null, seen = 'keys' in this.root.dataset;
    flag(this.root, 'keys', true);
    if (cmd === 'back') return this._back();
    if (cmd === 'moves') return this._moves();
    if (cmd === 'confirm') return (at || this.first)?.click();
    if (!at) return this.first?.focus();
    const across = cmd === 'left' || cmd === 'right', way = cmd === 'right' || cmd === 'down' ? 1 : -1;
    if (across && at.type === 'range') { at.value = +at.value + 5 * way; at.dispatchEvent(new Event('input')); at.dispatchEvent(new Event('change')); return; }
    if (!across && at === this.tricks && this._scrolls(at, way)) return at.scrollBy({ top: way * 90 });
    // The first press only shows where you are.
    if (!seen && !across) return;
    const from = at.getBoundingClientRect(), mid = (r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2], [x, y] = mid(from);
    let best = null, least = Infinity;
    for (const el of this.open.querySelectorAll('button, input, summary, [tabindex="0"]')) {
      if (el === at || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect(), [cx, cy] = mid(r);
      const along = (across ? cx - x : cy - y) * way, off = across ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right);
      if (along < 6 || (across && off)) continue;
      const cost = along + off * 4 + Math.abs(across ? cy - y : cx - x) * 0.05;
      if (cost < least) { least = cost; best = el; }
    }
    if (best) { best.focus({ preventScroll: false }); this.sound('hover'); }
  }
  _more() { flag(this.tricks, 'more', this._scrolls(this.tricks, 1) || this._scrolls(this.tally, 1)); }
  _scrolls(el, way) { return way > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 2; }

  _back() {
    if (this.aside) return this._return();
    if (this.screen === 'pause') { this.sound('back'); this.fn('resume'); }
    if (this.screen === 'results') { this.sound('back'); this.fn('quit', 'results'); }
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
    const menu = form === 'wide' ? Math.min(h / 720, clamp(w / 1060, 0.86, 1.7)) : u, sums = form === 'wide' ? Math.min(menu, (w - 56 * u) / 960) : u;
    this.room = (w - (form === 'tall' ? 24 : 44)) / u;
    this.root.dataset.form = form;
    flag(this.root, 'narrow', w < 820);
    for (const [el, size] of [[this.root, u], [this.sign, menu], [this.resultsEl, sums]]) el.style.setProperty('--u', `${size.toFixed(4)}px`);
    // On ultrawide screens the ride's signs come in from the far edges, to stay in sight.
    const inset = Math.max(0, Math.round((w - h * 2) / 2));
    this.root.style.setProperty('--in', `${inset}px`);
    this.rideHud.hands.place(form, u, (w - 2 * (inset + { wide: 28 * u, pane: 22, tall: 12, short: 14 }[form])) / u);
    if (this._later) { for (const f of this._later) f(); this._later = null; } else this.letters.repaint();
    this._settle();
    this._more();
    this.thumbs.place();
  }

  _device() {
    const touch = this.input.device === 'touch', riding = this.screen === 'ride';
    flag(this.root, 'touch', touch);
    this.root.dataset.device = this.input.device;
    if (this.thumbs) this.thumbs.show(touch && riding);
    this._explain();
    this.rideHud?.coach.reword();
    this.rideHud?.hands.label();
    if (this.aside === 'moves') this.book.reword();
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

    this.zoneSign = h('div', 'zone', h('div', 'code'), h('div', 'let'));
    this.dot = h('i'); this.map = h('div', 'place');
    this.speed = h('div', 'let'); this.speedText = text(this.speed);
    this.speedBoard = h('div', 'board speed', this.speed, h('span', '', 'km/h'));
    this.level = h('i');
    this.ready = h('div', 'finger ready', 'Boost ready');
    this.nears = ['west', 'east'].map((way) => ({ next: 0, slots: [0, 1].map((i) => {
      const el = h('div', `finger near ${way}`, h('span', 'let'), h('b')), a = text(el.firstChild), b = text(el.lastChild);
      el.style.marginTop = units(44 * i);
      return { el, a, b };
    }) }));
    this.coachBox = h('div', 'coach');
    this.hands = new Hands(ui);
    this.el = h('div', '', { hidden: true }, h('div', 'hud',
      h('div', 'earn', this.score, this.pot, this.nowBox, this.past), h('div', 'gantry', this.zoneSign), this.map,
      h('div', 'motion', this.speedBoard, h('div', 'stake', this.level), this.ready),
      ...this.nears.flatMap((n) => n.slots.map((s) => s.el)), this.hands.el, this.coachBox));
    this.coach = new Coach(ui, this.coachBox);

    const on = (name, fn) => ui.bus.on(name, (e) => { if (ui.screen === 'ride') fn.call(this, e || {}); });
    on('trick', this.trick); on('land', this.land); on('near', this.near); on('zone', this.zone);
    on('combo', this.comboUp); on('bank', this.bank); on('comboLost', this.lost); on('crash', this.crash);
    on('boostReady', this.boostReady); on('respawn', this.respawn); on('finish', this.finish); on('pop', this.pop);
    this.reset();
  }

  reset() {
    this.shown = 0; this.scoreText.data = '0';
    this.tick = 0; this.kmh = -1; this.boost = -1; this.boosting = false;
    this.combo = {}; this.emptyPot();
    this.up = null; this.landing = null; this.lastLost = null; this.finale = null; this.airText = '';
    this.x = -99;
    this.nowBox.replaceChildren(); this.past.replaceChildren();
    for (const a of this.el.getAnimations({ subtree: true })) a.cancel();
    this.coach.reset(); this.hands.reset();
  }

  start(plan) {
    this.reset();
    this.drawMap(plan);
    this.el.hidden = false;
    slam(this.score, 80, 0.4, 1);
    slam(this.map, 140, 0.4, -1);
    slam(this.speedBoard, 200, 0.4, -1);
  }

  // Each frame: read the rider, and touch the page only where something a person could see has changed.
  update(R, dt) {
    if (this.shown !== R.score) this.roll(R.score, dt);

    this.tick -= dt;
    if (this.tick <= 0) {        // eleven times a second is as fast as anyone reads a number
      this.tick = 0.09;
      const v = Math.round(R.speed * 3.6);
      if (v !== this.kmh) { this.kmh = v; this.speedText.data = String(v); }
    }
    const boost = Math.round(clamp(R.boost || 0, 0, 1) * 100);
    if (boost !== this.boost) { this.boost = boost; this.level.style.transform = SCALE_Y[boost]; this.ui.thumbs.fill(boost); }
    if (!!R.boosting !== this.boosting) { this.boosting = !!R.boosting; flag(this.speedBoard, 'boosting', this.boosting); }

    this.travel(R.d);
    this.chain(R.combo);
    this.flight(R);
    this.age(dt);
    this.coach.update(R, dt);
    this.hands.update(R, !!this.coach.now);
  }

  roll(score, dt) {
    const gap = score - this.shown, step = Math.max(Math.abs(gap) * (1 - Math.exp(-9 * dt)), 500 * dt);
    this.shown = calm.matches || Math.abs(gap) <= step ? score : this.shown + Math.sign(gap) * step;
    this.scoreText.data = num(this.shown);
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
    const [title, advice] = CRASH[what === 'ground' && why ? (why === 'upside' ? (by > 0 ? 'over' : 'short') : why) : what] || ['Crashed'];
    this.bad(title, this.lastLost && this.lastLost.age < 0.6 ? this.lastLost.total : 0, advice);
  }

  // Over the line. Let the last trick have its moment first.
  finish({ time = 0 }) { this.finale = { wait: this.up ? 1 : 0.3, time }; }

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
    boards.push(h('div', 'board line', h('span', '', said ? detail[0].toUpperCase() + detail.slice(1) : ''), h('b', '', `+${num(points)}`)));
    if (this.landing) { boards.push(this.landingBoard(this.landing)); this.landing = null; }
    this.post('trick', boards, 1.55, clamp(0.7 + points / 9000, 0.7, 1.5), name);
  }

  land({ quality, air = 0, height = 0 }) {
    if (air < 0.55 || !LANDING[quality]) return;
    const landing = { quality, air, height, wait: 0.12 };
    // The trick and the landing arrive together, in either order.
    if (this.up?.kind === 'trick' && this.up.age < 0.12) { const b = this.landingBoard(landing); this.up.el.append(b); slam(b, 170, 0.5, 1); } else this.landing = landing;
  }

  landingBoard({ quality, air, height }) {
    const far = air < 1.3 ? '' : height < 6 ? `${air.toFixed(1)} s in the air` : `${air.toFixed(1)} s, ${Math.round(height)} m up`;
    return h('div', `board line ${quality === 'perfect' ? 'yellow' : 'snow'}`, h('b', quality === 'sketchy' ? 'sketchy' : '', LANDING[quality]), h('span', '', far));
  }

  // Letting go right at the lip throws you higher. Worth knowing, unless there is bigger news.
  pop({ perfect }) { if (perfect && !this.up) this.post('pop', [h('div', 'board line yellow', h('b', '', 'Perfect jump'))], 0.7, 0.6); }

  // Long airs count up while you are still up there, in the place where the trick is about to land.
  flight(R) {
    const flying = R.mode === 'air' && R.air && (R.air.big || R.air.t > 1.3) && R.air.t > 0.7, up = this.up?.kind === 'air';
    if (!flying) { if (up && R.mode !== 'air') this.drop(); return; }
    const text = `${R.air.t.toFixed(1)} s`;
    if (text === this.airText) return;
    this.airText = text;
    if (!up) {
      this.airNode = new Text(text);
      this.post('air', [h('div', 'board big', h('div', 'let', this.airNode), h('span', '', 'in the air'))], 9, 0.5);
    } else this.airNode.data = text;
  }

  post(kind, boards, life, power, name = null) {
    const old = this.up;
    if (old?.name) this.remember(old.name);
    const el = h('div', `callout ${kind}`, ...boards);
    this.nowBox.replaceChildren(el);
    this.up = { el, kind, life, age: 0, name };
    boards.forEach((b, i) => {
      slam(b, i * 60, power * (i ? 0.75 : 1), i % 2 ? -1 : 1);
      // A glint on the boards that carry the news.
      if (/yellow|red/.test(b.className) && !calm.matches) b.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.35 }, { opacity: 0 }], { duration: 280, delay: i * 60, pseudoElement: '::after' });
    });
  }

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
    if (this.finale && (this.finale.wait -= dt) < 0) {
      this.post('finish', [...this.cut('Top to bottom', 'yellow'), h('div', 'board line', h('span', '', 'Your time'), h('b', '', clock(this.finale.time)))], 9, 0.8);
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

  // Trail signs hang over the way in to each part of the run.
  zone({ name }) {
    if (!name) return;
    const [code, label] = this.zoneSign.children, tall = this.ui.form === 'tall';
    code.innerHTML = codeSign(name);
    label.textContent = name;
    for (const a of this.zoneSign.getAnimations()) a.cancel();
    const away = tall ? 'translateX(110%)' : 'translateY(-105%)', past = tall ? 'translateX(-3%)' : 'translateY(7%)';
    this.zoneSign.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }] : [
      { opacity: 1, transform: away, easing: 'cubic-bezier(.2, .6, .4, 1)' },
      { opacity: 1, transform: past, offset: 0.09, easing: 'ease-in-out' },
      { opacity: 1, transform: 'none', offset: 0.14 },
      { opacity: 1, transform: 'none', offset: 0.93, easing: 'cubic-bezier(.6, 0, 1, .6)' },
      { opacity: 1, transform: away },
    ], { duration: 2900 });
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
    const parts = plan.zones.map((z) => [clamp(z.d0, 0, end), clamp(z.d1, 0, end), CODE_COLOUR[CODES[z.name] || 'blue']]).filter(([a, b]) => b > a);
    this.map.replaceChildren(picture(`<svg viewBox="0 0 ${W} ${H + foot}" aria-hidden="true"><path fill="#123c30" d="${line(0, end)}V${H + foot}H0z"/>
<path d="${line(0, end, 4.5)}" fill="none" stroke="#f4f8fb" stroke-width="9"/>${parts.map(([a, b, c]) => `<path d="${line(a, b, 4.5)}" fill="none" stroke="${c}" stroke-width="4"/>`).join('')}</svg>`), this.dot);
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
class Coach {
  constructor(ui, box) {
    this.ui = ui; this.box = box;
    try { this.done = JSON.parse(localStorage.getItem(LEARNED)) || {}; } catch { this.done = {}; }
    this.now = null; this.held = 0;
    for (const [event, lesson] of [['pop', 'jump'], ['grab', 'grab'], ['boostStart', 'boost']]) ui.bus.on(event, () => { if (ui.screen === 'ride') this.learn(lesson); });
  }

  reset() { this.now = null; this.held = 0; this.box.replaceChildren(); }

  learn(lesson) {
    if (this.done[lesson]) return;
    this.done[lesson] = 1;
    try { localStorage.setItem(LEARNED, JSON.stringify(this.done)); } catch { /* private window: they will see it again next time */ }
    if (this.now === lesson) this.say(null);
  }

  update(R, dt) {
    const done = this.done, air = R.mode === 'air' ? R.air : null, touch = this.ui.input.device === 'touch', shown = !touch && this.ui.settings.keys !== false;
    if (air && !done.spin && (Math.abs(air.spin) > 2.6 || Math.abs(air.flip) > 2.6)) this.learn('spin');
    if (touch && !done.steer && Math.abs(R.edge || 0) > 0.4) this.learn('steer');
    let want = null;
    if (air) { if (!shown && air.t + (air.eta || 0) > 0.7) want = !done.spin ? 'spin' : !done.grab ? 'grab' : null; }
    else if (R.mode === 'ground' && R.speed > 4) want = touch && !done.steer ? 'steer' : !done.jump ? 'jump' : !done.boost && R.boost > 0.35 && !R.boosting ? 'boost' : null;
    // Airs are short: leave a hint up long enough to read, even if the board is back on the snow.
    this.held -= dt;
    if (want !== this.now && (this.held <= 0 || !this.now || (air && shown))) this.say(want);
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
    return this.ui.words(text).filter((w) => w !== ' ').map((w) => (typeof w === 'string' ? h('span', '', w.trim()) : w));
  }
}

// ---- What the keys do right now -----------------------------------------------------------------------

// Laid out the way the hands lie on the keys. Up in the air each key says what it does, a held one lights up, and between the hands
// is the landing light: how it would go if the player let go of everything this instant. On the snow, a word on jump and boost.
const HANDS = {
  turns: [['left', 'Spin left'], ['up', 'Front flip'], ['down', 'Backflip'], ['right', 'Spin right']],
  grabs: [['indy', 'Indy'], ['melon', 'Melon'], ['mute', 'Mute'], ['tail', 'Tail']],
  rail: [['left right', 'Slide sideways'], ['up', 'On the nose'], ['down', 'On the tail'], ['jump', 'Jump off']],
  snow: [['jump', 'Jump'], ['boost', 'Boost']],
  fallen: [['jump', 'Get up']],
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
    const rail = set('rail'), snow = set('snow'), fallen = set('fallen'), row = (name, acts) => h('div', name, ...acts.map((a) => a.el));
    this.jump = snow[0];
    this.left = h('div', 'side'); this.right = h('div', 'side');
    this.go = h('span', '', 'Let go: '); this.lead = new Text('Landing'); this.word = new Text('');
    this.light = h('div', 'light', h('div', 'lamps', ...Object.keys(LIGHTS).map((k) => lamp(k, true))), h('div', '', h('p', '', this.go, this.lead), h('div', 'let', this.word)));
    this.el = h('div', 'hands', h('div', 'aloft', this.left, this.light, this.right), row('rail', rail), row('snow', snow), row('fallen', fallen));
    this.reset();
  }

  reset() { this.show('none'); this.bits = -1; this.now = null; this.told = null; }

  // `room` is the length of the bottom edge in sign units. The speed has the right end of it: beside it if that can be, else above.
  place(form, u, room) {
    const LONG = 756, SPEED = 232, STAKE = 26, beside = form === 'short' || (form === 'wide' && room - SPEED >= LONG), taken = beside ? SPEED : STAKE;
    flag(this.el, 'above', !beside);
    this.el.style.setProperty('--clear', beside && room - 2 * SPEED >= LONG ? '0px' : `${(taken * u).toFixed(1)}px`);
    const size = u * (form === 'tall' ? 1 : Math.min(1, (room - taken) / LONG));
    flag(this.el, 'small', size < 0.72);
    this.el.style.setProperty('--u', `${size.toFixed(4)}px`);
  }

  // The caps, for whatever the player is holding. Grabs go under the left hand when the right one is on the arrow keys.
  label() {
    const { input } = this.ui, { device, wasd } = input, order = device === 'gamepad' ? [0, 3, 2, 1] : [0, 1, 2, 3];
    this.device = device; this.wasd = wasd;
    for (const a of this.acts) a.caps.replaceChildren(...a.ids.map((id) => this.ui.cap(id)));
    const turns = this.turns.map((a) => a.el), grabs = order.map((i) => this.grabs[i].el), arrows = device === 'keyboard' && !wasd;
    this.left.replaceChildren(...(arrows ? grabs : turns)); this.right.replaceChildren(...(arrows ? turns : grabs));
  }

  show(what) { if (this.what === what) return; this.what = what; this.el.dataset.show = what; this.ui.thumbs?.aloft(what === 'aloft'); }

  update(R, hushed) {
    const { input, settings } = this.ui, k = input.out, air = R.mode === 'air' ? R.air : null;
    if (input.wasd !== this.wasd || input.device !== this.device) this.label();
    let what = 'none';
    if (settings.keys !== false) {
      // In the air only with time to do something. Then it stays until the board is down.
      if (air) what = this.what === 'aloft' || (air.free !== false && air.eta > 0.55) ? 'aloft' : 'none';
      else if (R.mode === 'grind') what = 'rail';
      else if (R.mode === 'crash') what = R.crash?.t > 0.9 && !hushed ? 'fallen' : 'none';
      else if (R.mode === 'ground' && !hushed) what = 'snow';
    }
    this.show(what);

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
    this.hint = h('div', 'hint'); this.lamps = h('div', 'lamps', ...Object.keys(LIGHTS).map((k) => lamp(k)));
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
    const m = this.move = moveOf(id);
    this.act = scene(id);
    for (const b of this.plates.children) { const on = b.value === id; b.setAttribute('aria-selected', on); if (on) this.plate = b; }
    this.centre();
    this.code.innerHTML = codeSvg(m.grade); this.hard.textContent = GRADE[m.grade];
    this.ui.letters.paint(this.name, m.name, () => (this.ui.form === 'tall' ? 236 : this.ui.form === 'pane' ? 290 : 420), () => ({ tall: 30, short: 27 })[this.ui.form] || 36, { max: 104 });
    this.note.textContent = m.note;
    this.worth.hidden = !m.worth;
    this.worth.replaceChildren(...(m.worth || []).map(([what, points]) => h('div', '', h('dt', '', what), h('dd', '', ...(typeof points === 'number' ? [num(points)] : points[0] === '+' ? [h('span', '', '+'), points.slice(1)] : [points])))));
    this.reword();
    this.play(0);
  }
  reword() { if (this.move) this.steps.replaceChildren(...this.move.steps.map(([text]) => h('li', '', ...this.ui.words(text)))); this.held = null; }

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
    this.state = { steer: 0, pitch: 0, jump: false, grab: null, boost: false };
    this.holds = new Map(); // pointer id -> 'stick' | 'jump' | 'grab' | 'boost'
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
    };
    this.picks = [['tail', 'Tail'], ['indy', 'Indy'], ['mute', 'Mute'], ['melon', 'Melon']].map(([id, name]) => h('span', '', { 'data-grab': id }, name));
    this.grabs = h('div', 'grabs', ...this.picks);
    this.el = h('div', 'touch', { hidden: true }, this.stick, this.pads.grab, this.pads.boost, this.pads.jump, this.grabs,
      h('button', 'halt', { type: 'button', 'aria-label': 'Pause' }));
    const on = (type, fn) => this.el.addEventListener(type, fn, { passive: false });
    on('pointerdown', (e) => this.down(e));
    on('pointermove', (e) => this.move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(type, (e) => this.lift(e));
    // Without this, iOS still offers the magnifier and Android the long-press menu.
    for (const type of ['touchstart', 'touchmove', 'contextmenu']) on(type, (e) => { if (e.cancelable) e.preventDefault(); });
  }

  show(on) {
    if (this.el.hidden !== on) return;
    this.el.hidden = !on;
    this.place();
    this.holds.clear();
    Object.assign(this.state, { steer: 0, pitch: 0, jump: false, grab: null, boost: false });
    for (const k in this.pads) flag(this.pads[k], 'on', false);
    flag(this.grabs, 'on', false);
    this.rest();
    if (!on) this.ui.input.setTouch(null);
  }

  // Where the buttons are, read once so that a touch can be matched to the nearest.
  place() {
    if (this.el.hidden) return;
    this.spots = Object.entries(this.pads).map(([kind, el]) => { const r = el.getBoundingClientRect(); return { kind, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, r: r.width / 2 }; });
    if (![...this.holds.values()].includes('stick')) this.rest();
  }

  // Thumbs work by feel, so a touch that lands just beside a button counts as that button.
  aim(x, y) {
    let best = null, least = 26;
    for (const s of this.spots) { const off = Math.hypot(x - s.x, y - s.y) - s.r; if (off < least) { least = off; best = s.kind; } }
    return best;
  }

  rest() {
    const { form, width, height } = this.ui, [x, y] = form === 'short' ? [96, 98] : [Math.min(92, width - 287), 104]; // clear of Grab on the narrowest phones
    flag(this.stick, 'rest', true);
    this.stick.style.transform = `translate(${x}px, ${height - y}px)`;
    this.knob.style.transform = 'none';
  }

  down(e) {
    e.preventDefault();
    if (e.target.closest('.halt')) return this.ui.input.setTouch(this.state, 'pause');
    const kind = this.aim(e.clientX, e.clientY) || (e.clientX < this.ui.width * 0.5 ? 'stick' : null);
    if (!kind || [...this.holds.values()].includes(kind)) return;
    this.holds.set(e.pointerId, kind);
    try { this.el.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
    const s = this.state;
    if (kind === 'stick') { this.ox = e.clientX; this.oy = e.clientY; flag(this.stick, 'rest', false); this.lean(e.clientX, e.clientY); }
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
    this.holds.delete(e.pointerId);
    if (kind === 'stick') { s.steer = s.pitch = 0; this.rest(); } else flag(this.pads[kind], 'on', false);
    if (kind === 'jump') s.jump = false;
    if (kind === 'boost') s.boost = false;
    if (kind === 'grab') { this.pick(null); flag(this.grabs, 'on', false); }
    this.send();
  }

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
  aloft(up) { flag(this.el, 'aloft', up); }
  lit(bits) { this.ways.forEach((w, i) => flag(w, 'on', bits >> i & 1)); }
  hint(lesson) { for (const k in this.pads) flag(this.pads[k], 'hint', k === lesson); flag(this.stick, 'hint', lesson === 'steer' || lesson === 'spin'); }
}
