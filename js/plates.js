// Whatever is painted on the boards of the interface, and the few helpers that put a board together: trail symbols, the three skies,
// medals, key caps, the landing light, the trail map of the loading screen. All of it is flat enamel, drawn as SVG.
import { rng } from './math.js';
import { ZONES } from './levels.js';

// ---- Putting a board together --------------------------------------------------------------------

// h('button', 'board yellow', { onclick }, 'Drop in'): strings and nodes are children, plain objects are properties.
export function h(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids) {
    if (k == null) continue;
    if (k instanceof Node || typeof k === 'string') e.append(k);
    else for (const key in k) { if (key in e) e[key] = k[key]; else e.setAttribute(key, k[key]); }
  }
  return e;
}
export const picture = (markup) => { const t = document.createElement('template'); t.innerHTML = markup; return t.content.firstChild; };
export const flag = (el, name, on) => { if (on) el.dataset[name] = ''; else delete el.dataset[name]; };
export const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const count = (x) => (Array.isArray(x) ? x.length : x || 0);
// How far somebody has come.
export const away = (m) => (m < 1000 ? `${Math.round(m / 10) * 10}\u00a0m` : `${(m / 1000).toFixed(1)}\u00a0km`);
export const units = (n) => `calc(${+n.toFixed(2)} * var(--u))`;

// ---- Trail symbols and skies ----------------------------------------------------------------------

// How hard each part of the run is, in the signs used on North American trail maps. They differ in shape as well as colour.
export const CODE_COLOUR = { green: '#23934a', blue: '#1f66ad', black: '#0b211b', double: '#0b211b', park: '#f0741f' };
const CODE_SHAPE = {
  green: '<circle cx="20" cy="20" r="16"/>', blue: '<path d="M5 5h30v30H5z"/>', black: '<path d="M20 1l17 19-17 19L3 20z"/>',
  double: '<path d="M18 1l16 19-16 19L2 20zM50 1l16 19-16 19-16-19z"/>', park: '<ellipse cx="27" cy="20" rx="25" ry="15"/>',
  endless: '<path fill="none" stroke="#0b211b" stroke-width="8" d="M34 20C27 10 22 7 17 7a13 13 0 1 0 0 26c5 0 10-3 17-13s12-13 17-13a13 13 0 1 1 0 26c-5 0-10-3-17-13z"/>', // all of them, one after the other
  avalanche: `<path fill="#0b211b" d="M2 0h4.5v40H2z"/><path fill="#ffc21a" stroke="#0b211b" stroke-width="2" d="M6 2h38v27H6z"/><path fill="#0b211b" d="${[0, 1, 2].flatMap((y) => [0, 1].map((x) => `M${6 + 9.5 * (2 * x + y % 2)} ${2 + 9 * y}h9.5v9h-9.5z`)).join('')}"/>`, // the flag that is put up at a lift when it is best to stay in the valley
};
const CODE_WIDTH = { double: 68, park: 54, endless: 68, avalanche: 46 };
export const GRADE = { green: 'Easy', blue: 'Medium', black: 'Hard', double: 'Very hard' };
export const codeSvg = (c) => `<svg viewBox="0 0 ${CODE_WIDTH[c] || 40} 40" fill="${CODE_COLOUR[c]}" aria-hidden="true">${CODE_SHAPE[c]}</svg>`;
export const codeOf = (zone) => ZONES[zone]?.code || 'blue';

// The conditions, as enamel pictograms: one ridge under three skies.
const RIDGE = ['M-4 64 22 34 33 42 53 14 71 40 80 34 112 64Z', 'M-4 64 22 34 20 46 27 52 21 64ZM53 14 49 34 57 41 52 52 60 64H36L45 46ZM80 34 78 47 86 64H72Z'];
const view = (sky, lit, shade) => `<svg viewBox="0 0 144 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${sky}<path fill="${lit}" d="${RIDGE[0]}"/><path fill="${shade}" d="${RIDGE[1]}"/></svg>`;
const VIEWS = {
  dawn: view('<path fill="#8fb7dc" d="M0 0h144v64H0z"/><path fill="#ffdf9e" d="M0 28h144v36H0z"/><circle cx="97" cy="35" r="12" fill="#ffc21a"/>', '#f4f8fb', '#86a8d2'),
  bluebird: view('<path fill="#2f7fd0" d="M0 0h144v64H0z"/><circle cx="98" cy="23" r="8" fill="#f4f8fb"/>', '#f4f8fb', '#a5c8ea'),
  aurora: view('<path fill="#0d2036" d="M0 0h144v64H0z"/><path fill="#35c987" d="M0 24C26 4 50 28 84 14s44-10 60-4v14c-18-6-38 8-62 8S28 24 0 40z"/>', '#a3bdd2', '#38546f'),
};
// The sky of a condition, by its id. A level that takes any light shows a strip of each.
const strip = (id, i) => `<svg x="${i * 48}" width="48" height="64" viewBox="${[72, 60, 20][i]} 0 48 64">${VIEWS[id].replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
export const viewOf = (id) => VIEWS[id] || `<svg viewBox="0 0 144 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${Object.keys(VIEWS).map(strip).join('')}</svg>`;

// What an endless run can be made of (TASTES in chain.js), cut from the same enamel.
const fir = (x, y, s) => `<path fill="${s > 9 ? '#1c5644' : '#2b6b57'}" d="M${x} ${y - 3.1 * s}l${0.72 * s} ${1.5 * s}h${-0.34 * s}l${0.7 * s} ${1.6 * s}h${-2.16 * s}l${0.7 * s}-${1.6 * s}h${-0.34 * s}z"/>`;
const land = (what) => `<svg viewBox="0 0 144 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="#2f7fd0" d="M0 0h144v64H0z"/>${what}</svg>`;
const kicker = '<path fill="#a5c8ea" d="M0 50h144v14H0z"/><path fill="#f4f8fb" d="M0 40 40 52c14 3 22-1 29-12l3-5v29H0zM144 64H88l6-16 50 9z"/>';
const COUNTRY = {
  mix: land(`<path fill="#f4f8fb" d="M-4 64 22 30 33 40 53 8 71 38 90 64Z"/><path fill="#a5c8ea" d="M53 8 49 32 57 40 52 52 60 64H36L45 46ZM22 30 20 44 27 52 21 64h-9z"/><path fill="#f4f8fb" d="M60 64c20-10 50-12 84-8v8z"/>${fir(82, 60, 10)}${fir(94, 62, 7.5)}<path fill="#f0741f" stroke="#0b211b" stroke-width="1.6" d="M101 58c10 0 16-4 20-13l2 0v13z"/>`),
  trees: land(`<path fill="#a5c8ea" d="M0 30c40-8 100-8 144 0v34H0z"/>${[4, 24, 44, 63, 84, 104, 122, 141].map((x, i) => fir(x, 44 - (i % 3), 8.4)).join('')}<path fill="#f4f8fb" d="M0 46c40-5 100-5 144 0v18H0z"/>${fir(16, 60, 13)}${fir(112, 62, 14)}${fir(136, 57, 11)}<path fill="none" stroke="#a5c8ea" stroke-width="3" d="M66 47c-9 5 20 7 8 17"/>`),
  jumps: land(`${kicker}<path fill="none" stroke="#f4f8fb" stroke-width="2.4" stroke-dasharray="5 4" d="M72 33C84 8 104 8 116 47"/><g transform="translate(94 15) rotate(-14)"><path stroke="#0b211b" stroke-width="3.6" stroke-linecap="round" d="M-9 6H9"/><path fill="#ffc21a" stroke="#0b211b" stroke-width="1.6" d="M-4.5 4c-1-8 9-8 8 0z"/><circle cy="-5.4" r="3.2" fill="#f4f8fb" stroke="#0b211b" stroke-width="1.6"/></g>`),
  steep: land(`<path fill="#f4f8fb" d="M14 64 58 3 74 20 92 6 134 64z"/><path fill="#5d6f80" d="M58 3 52 26 60 34 48 64H14zM92 6 88 22 97 36 92 64h42z"/><path fill="#a5c8ea" d="M74 20 71 34 77 46 72 64h20l5-28-9-14 4-16z"/><path fill="none" stroke="#cf2e24" stroke-width="3" d="M69 17c-7 12 6 17-1 28-3 6-2 12-1 19"/>`),
};
export const countryOf = (id) => COUNTRY[id];

// An outfit, as the rider wears it from the waist up.
export const bust = (o) => `<svg viewBox="0 -1 64 35" aria-hidden="true"><g fill="${o.ink}" stroke="${o.ink}" stroke-width="2.6" stroke-linejoin="round"><path d="M9 35c0-11 6-15.5 16-15.5h14c10 1 16 5.5 16 15.5z"/><path d="M21 14.5C21 6 25.5 2 32 2s11 4 11 12.5l-3 1.5H24z"/></g>
<path fill="${o.main}" d="M9 34c0-10 6-14.5 16-15.5h14c10 1 16 5.5 16 15.5z"/>
<path fill="${o.second}" d="M12.5 25.5c2.5-4.5 7-6.5 12.5-7h14c5.5.5 10 2.5 12.5 7z"/><path fill="${o.pack}" d="M21 18.6h4.2V34H21zm17.8 0H43V34h-4.2z"/><path fill="${o.neck}" d="M25.5 13h13v7h-13z"/>
<path fill="${o.shell}" d="M21 14.5C21 6 25.5 2 32 2s11 4 11 12.5l-3 1.5H24z"/><path fill="${o.shell2}" d="M29.5 2.2 32 2l2.5.2V8h-5z"/><rect fill="${o.ink}" x="22.5" y="8" width="19" height="7.6" rx="3.4"/><rect fill="${o.lensA}" x="24" y="9.3" width="16" height="5" rx="2.3"/></svg>`;

export const METAL = { gold: ['#ffc21a', '#c98d00'], silver: ['#d5dfe5', '#8fa1ac'], bronze: ['#d79a63', '#94592a'] };
export function medalDisc(m) {
  const [face, line] = METAL[m] || ['none', '#c3d9d6'];
  return `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="26" fill="${face}" stroke="${line}" stroke-width="3"/>
<path fill="${line}" d="M10 38 24 18l6 8 4-5 12 17z"/></svg>`;
}

export const ARROW = { left: 'M9 0v10L0 5z', right: 'M1 0v10l9-5z', up: 'M0 9h10L5 0z', down: 'M0 1h10L5 10z' };
export const key = (k) => h('kbd', '', ARROW[k] ? picture(`<svg viewBox="0 0 10 10" aria-label="${k} arrow"><path d="${ARROW[k]}"/></svg>`) : k);
export const ARROWS = ['left', 'right', 'up', 'down'];
// Where each control is. A stick, on a pad or under a thumb, is drawn as one that is pushed that way.
export const LEFT_HAND = { left: 'A', right: 'D', up: 'W', down: 'S', indy: 'J', melon: 'K', mute: 'L', tail: 'I' };
export const ON_ARROWS = { indy: 'Z', melon: 'X', mute: 'C', tail: 'V' };
export const ON_PAD = { jump: 'A', boost: 'RT', back: 'Right stick', indy: 'X', melon: 'RB', mute: 'B', tail: 'Y' };
export const UNDER_THUMB = { jump: 'Jump', boost: 'Boost', back: 'Distance', indy: 'left', melon: 'down', mute: 'right', tail: 'up' };
export const PUSH = { left: [-4.5, 0, 0], right: [4.5, 0, 180], up: [0, -4.5, 90], down: [0, 4.5, 270] };
export const stickCap = (way) => { const [x, y, turn] = PUSH[way]; return h('kbd', 'stick-cap', picture(`<svg viewBox="-11 -11 22 22" role="img" aria-label="stick ${way}"><circle r="11"/><circle cx="${x}" cy="${y}" r="6"/><path transform="translate(${x} ${y}) rotate(${turn})" d="M2-3.4v6.8L-3.6 0z"/></svg>`)); };

// The landing light, and the signs drivers already know: a round one to go, a triangle to beware, eight corners to stop.
export const LIGHTS = {
  perfect: { word: 'Perfect', face: '#1c8a48', mark: '#fff', shape: '<circle cx="20" cy="20" r="18"/>', sign: '<path d="M20 7l3.9 8.3 9.1 1.1-6.7 6.2 1.8 9L20 27.2 11.9 31.6l1.8-9L7 16.4l9.1-1.1z"/>' },
  clean: { word: 'Clean', face: '#1c8a48', mark: '#fff', shape: '<circle cx="20" cy="20" r="18"/>', sign: '<path d="M8.7 21.4l4-4 4.9 4.9L27.6 12l4 4-14 14.2z"/>' },
  sketchy: { word: 'Sketchy', face: '#ffc21a', mark: '#0b211b', shape: '<path d="M20 5 36 33.5H4z" stroke-width="5" stroke-linejoin="round"/>', sign: '<path d="M17.3 12.5h5.4l-1 11.5h-3.4zM17.3 26.3h5.4v5h-5.4z"/>' },
  crash: { word: 'Crash', face: '#cf2e24', mark: '#fff', shape: '<path d="M12.5 2h15L38 12.5v15L27.5 38h-15L2 27.5v-15z"/>', sign: '<path d="M10.4 14.2l3.8-3.8L20 16.2l5.8-5.8 3.8 3.8L23.8 20l5.8 5.8-3.8 3.8L20 23.8l-5.8 5.8-3.8-3.8 5.8-5.8z"/>' },
};
// On its own a lamp is coloured; on a board of its colour the two change places.
export const lamp = (state, swap) => { const l = LIGHTS[state], [face, mark] = swap ? [l.mark, l.face] : [l.face, l.mark]; return picture(`<svg class="lamp" viewBox="0 0 40 40" data-lamp="${state}" role="img" aria-label="${l.word}"><g fill="${face}" stroke="${face}" stroke-width="0">${l.shape}</g><g fill="${mark}">${l.sign}</g></svg>`); };

// The lamp beside a goal: an open ring, a green light once it has been reached, a red one when it is out of reach for this run.
export function tick(state) {
  const l = state === 'done' ? LIGHTS.clean : state === 'lost' ? LIGHTS.crash : null, says = state === 'done' ? 'reached' : state === 'lost' ? 'out of reach' : 'not reached yet';
  return picture(`<svg class="tick" viewBox="0 0 40 40" role="img" aria-label="${says}">${l ? `<g fill="${l.face}" stroke="#f4f8fb" stroke-width="2.4">${l.shape}</g><g fill="#fff">${l.sign}</g>` : '<circle cx="20" cy="20" r="15.5" fill="none" stroke="currentColor" stroke-width="4.6"/>'}</svg>`);
}

// The loading picture: a trail map painted for the wall of a lift station, and the run down it.
const RUN = 'M905 196C900 236 948 250 940 292S868 338 884 384s74 40 66 88-96 40-92 92 92 34 90 86-104 42-98 96 84 32 100 78';
export const POSTER = 'viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true"';
export const trail = `<svg ${POSTER} fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="${RUN}" stroke="#0b211b" stroke-width="17"/><path d="${RUN}" stroke="#ffc21a" stroke-width="9"/></svg>`;
export function trailMap() {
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
