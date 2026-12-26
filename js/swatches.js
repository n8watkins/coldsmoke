// Small enamel pictures of everything there is to wear, for the wardrobe and for the board that says what has been won. They take their
// colours from the outfit, as the plates in moves.js do: outfitVars(el, outfit) sets them, and whatever stands inside `el` follows.
import { figure, onto } from './moves.js';
import { ROWS } from './looks.js';

export function outfitVars(el, o) {
  const set = { ink: o.ink, jacket: o.main, second: o.second, accent: o.accent, pants: o.pant, boots: o.boot, mitts: o.mitt, helmet: o.shell, flash: o.shell2, lens: o.lensA, pack: o.pack, top: o.board[0], base: o.board[3], b0: o.board[0], b1: o.board[1], b2: o.board[2], b3: o.board[3], b4: o.board[4] };
  for (const k in set) el.style.setProperty(`--fig-${k}`, set[k]);
}

const { PI } = Math, c = (k) => `var(--fig-${k})`, INK = '#0b211b';
const f = (colour, d, more = '') => `<path fill="${colour}" d="${d}" ${more}/>`, l = (colour, w, d, more = '') => `<path fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}" ${more}/>`;
const svg = (body) => `<svg viewBox="0 0 48 44" aria-hidden="true">${body}</svg>`;
let cuts = 0;
// A shape with something painted on it that stops at its edge, and a dark line round it all.
const cloth = (shape, colour, paint = '') => `${f(INK, shape, `stroke="${INK}" stroke-width="3.4" stroke-linejoin="round"`)}${f(colour, shape)}<clipPath id="cut${++cuts}"><path d="${shape}"/></clipPath><g clip-path="url(#cut${cuts})">${paint}</g>`;

const JACKET = 'M18 4C20 6 28 6 30 4L38 7 46 29 38 32 34 23V40H14V23L10 32 2 29 10 7Z';
const SUIT = 'M19 2C21 4 27 4 29 2L36 4 44 20 38 23 33 15V42H25.5L24 28 22.5 42H15V15L10 23 4 20 12 4Z';
const zip = l(INK, 1.4, 'M24 6V40');
const CUT = {
  yoke: () => cloth(JACKET, c('jacket'), f(c('second'), 'M0 0H48V13L36 19 30 14 24 21 18 14 12 19 0 13Z') + zip),
  band: () => cloth(JACKET, c('jacket'), f(c('second'), 'M0 15H48V25H0Z') + zip),
  sash: () => cloth(JACKET, c('jacket'), f(c('second'), 'M0 30 40 0H52L4 44H0Z') + zip),
  skyline: () => cloth(JACKET, c('jacket'), f(c('second'), 'M0 44V27L9 18 16 25 25 13 33 24 39 18 48 26V44Z') + zip),
  check: () => cloth(JACKET, c('jacket'), `<g opacity=".55">${f(INK, 'M3 0H9V44H3ZM16 0H22V44H16ZM29 0H35V44H29ZM42 0H48V44H42Z')}</g><g opacity=".5">${f(INK, 'M0 6H48V12H0ZM0 19H48V25H0ZM0 32H48V38H0Z')}</g>${l(c('second'), 1.1, 'M12.5 0V44M25.5 0V44M38.5 0V44M0 15.5H48M0 28.5H48')}`),
  onesie: () => cloth(SUIT, c('jacket'), l(c('second'), 4, 'M2 9 13 17 24 9 35 17 46 9') + l(c('accent'), 3, 'M2 15 13 23 24 15 35 23 46 15') + f(INK, 'M12 24H36V27.6H12Z') + f(c('second'), 'M22 23.4H26V28.2H22Z')),
  glow: () => cloth(JACKET, c('jacket'), `<g opacity=".45">${f(INK, 'M0 0H48V44H0Z')}</g>${l(c('second'), 3.4, 'M9 10 14 22V38M39 10 34 22V38M14 27H34')}${l('#fff', 1.1, 'M9 10 14 22V38M39 10 34 22V38M14 27H34')}`),
  bear: () => cloth('M16 13C11 10 13 3 18 5 21 3 27 3 30 5 35 3 37 10 32 13L40 19 44 29 38 32 33 26V42H25.5L24 34 22.5 42H15V26L10 32 4 29 8 19Z', c('jacket'), f(c('second'), 'M18 22C18 17 30 17 30 22V31C28 36 20 36 18 31Z') + f(c('second'), 'M20 11C20 8 28 8 28 11 28 14 20 14 20 11Z') + f(INK, 'M22.4 9.6H25.6L24 11.6ZM19.4 7.4H21V9H19.4ZM27 7.4H28.6V9H27Z')),
};
// A board, nose up to the right. Or two skis, each with the half of the picture it gets, see skis.js.
let shoes = 'board';
const ONE = 'M4 13H36C40.6 13 44.4 15 46.6 17.5 44.4 20 40.6 22 36 22H4Q1.6 22 1.6 17.5 1.6 13 4 13Z', half = (paint, under, y, up) => `<g transform="translate(${up} ${-up * 0.9 - 4.5 + y})">${cloth(ONE, under, `<g transform="translate(0 ${-y})">${paint}</g>`)}</g>`;
const plank = (paint, under = c('b0')) => shoes === 'ski' ? `<g transform="rotate(-38 24 22) translate(24 22) scale(.87 .96) translate(-24 -22)">${half(paint, under, 0, -1.5)}${half(paint, under, 9, 1.5)}</g>` : `<g transform="rotate(-38 24 22)">${cloth('M9 14.5H39A7.5 7.5 0 0 1 39 29.5H9A7.5 7.5 0 0 1 9 14.5Z', under, paint)}</g>`;
const DECK = {
  sunrise: () => plank(f(c('b1'), 'M0 22H48V32H0Z') + `<circle cx="24" cy="22" r="6.5" fill="${c('b4')}"/>` + f(c('b2'), 'M0 24H48V27H0Z') + f(c('b3'), 'M0 28H48V32H0Z')),
  map: () => plank(l(c('ink'), 1, 'M2 20C10 14 16 26 24 20S38 16 46 21M2 24C11 19 17 30 25 24S38 20 46 25M4 17C12 11 16 20 24 16S36 12 44 17') + f(c('b2'), 'M33 14H48V30H33Z') + l(c('b4'), 1, 'M34 19C39 15 42 22 48 19M34 25C39 21 42 28 48 25')),
  cold: () => plank(f(c('ink'), 'M0 13H12V31H0ZM36 13H48V31H36Z') + l(c('ink'), 2.6, 'M19 18.5H16V25.5H19M22 18.5H25V25.5H22ZM28.5 18V25.5H31.5')),
  surf: () => plank(f(c('b1'), 'M0 17H48V20.5H0Z') + f(c('b2'), 'M0 20.5H48V24H0Z') + f(c('b3'), 'M0 24H48V32H0Z') + `<circle cx="13" cy="21" r="4.6" fill="${c('b4')}"/>`),
  bear: () => plank(f(c('b3'), 'M0 13H48V31H0Z') + `<g fill="${c('b1')}"><circle cx="19" cy="17.4" r="2.6"/><circle cx="29" cy="17.4" r="2.6"/><circle cx="24" cy="22" r="6.8"/></g><ellipse cx="24" cy="24.6" rx="3.4" ry="2.5" fill="${c('b4')}"/>` + f(c('ink'), 'M22.5 23H25.5L24 24.8ZM20.6 19.8H22V21.2H20.6ZM26 19.8H27.4V21.2H26Z')),
  lights: () => plank(l('#35c987', 3.4, 'M0 24C10 15 16 28 26 20S40 17 48 21') + l('#a6f0c0', 1.2, 'M0 22C10 13 16 26 26 18S40 15 48 19') + f('#0a1524', 'M0 31 8 25 14 29 24 24 33 29 40 25 48 31Z'), '#12283f'),
  comet: () => plank(f(c('b2'), 'M2 27 35 19V25Z') + f(c('b1'), 'M12 25 35 20V24Z') + `<circle cx="36" cy="22" r="4.4" fill="${c('b4')}"/><g fill="${c('b4')}"><circle cx="12" cy="18" r=".9"/><circle cx="20" cy="17" r=".7"/><circle cx="26" cy="27" r=".9"/></g>`, '#141b38'),
  timber: () => plank(l('#7d4e28', 1, 'M0 18.4C12 17 18 19.4 30 18S42 19 48 18M0 25.6C10 27 20 24.4 30 26S42 25 48 26') + `<g fill="none" stroke="#7d4e28" stroke-width="1"><ellipse cx="17" cy="22" rx="4.4" ry="1.9"/><ellipse cx="17" cy="22" rx="1.8" ry=".7"/></g>` + l('#5f3a1d', 1.2, 'M0 22H11M23 22H48'), '#c08a51'),
};
const face = f(INK, 'M15 22H33Q35 22 35 25V29Q35 33 31 33H28L24 30 20 33H17Q13 33 13 29V25Q13 22 15 22Z') + f(c('lens'), 'M16.5 24H31.5Q33 24 33 26V28.4Q33 31 30 31H28.6L24 27.8 19.4 31H18Q15 31 15 28.4V26Q15 24 16.5 24Z');
const HEAD = {
  helmet: () => cloth('M8 30C6 14 14 5 24 5S42 14 40 30L36 36H12Z', c('helmet'), f(c('flash'), 'M21 4H27V20H21Z')) + face,
  beanie: () => cloth('M10 26C8 12 15 5 24 5S40 12 38 26Z', c('helmet'), l(INK, .9, 'M17 6V26M24 4V26M31 6V26', 'opacity=".35"')) + cloth('M8 21H40V29H8Z', c('flash')) + `<g transform="translate(0 7)">${face}</g>`,
  bobble: () => cloth('M10 28C8 16 15 10 24 10S40 16 38 28Z', c('helmet'), f(c('flash'), 'M6 17H42V20.6H6Z')) + `<circle cx="24" cy="7" r="5.6" fill="${c('flash')}" stroke="${INK}" stroke-width="1.8"/>` + cloth('M8 23H40V30H8Z', c('flash')) + `<g transform="translate(0 8)">${face}</g>`,
  ears: () => cloth('M9 17C4 13 6 4 12 5 14 5 15.6 6 16.4 7.4 21 5.4 27 5.4 31.6 7.4 32.4 6 34 5 36 5 42 4 44 13 39 17 42 28 38 40 24 40S6 28 9 17Z', c('jacket'), `<g fill="${c('second')}"><circle cx="12" cy="10.6" r="2.7"/><circle cx="36" cy="10.6" r="2.7"/><ellipse cx="24" cy="35.4" rx="6" ry="4"/></g>`) + face,
};
const BACK = {
  pack: () => l(INK, 3, 'M18 9C18 3 30 3 30 9') + cloth('M13 14C13 8 17 7 24 7S35 8 35 14V37Q35 40 32 40H16Q13 40 13 37Z', c('pack'), f(c('accent'), 'M13 15H35V18.4H13Z') + f(INK, 'M17 25H31V26.4H17Z')),
  none: () => `<circle cx="24" cy="22" r="14" fill="none" stroke="#7a909e" stroke-width="4"/>${l('#7a909e', 4, 'M14.5 31.5 33.5 12.5')}`,
  scarf: () => cloth('M7 9H25C31 9 31 19 25 19L43 17 41 25C34 26 30 21 25 23 32 24 34 34 42 33L39 41C29 41 25 28 17 19H7C2 19 2 9 7 9Z', c('second'), f(c('jacket'), 'M31 12H34.4V30H31ZM36.6 12H40V46H36.6ZM10 6H13.4V22H10ZM28 28 33 24 36 28 29 33Z')),
  cape: () => cloth('M17 4H31L41 36C36 42 33 36 29 40 26 43 22 37 19 40 14 43 12 36 7 38Z', c('second'), l(INK, 1.2, 'M20 6 14 38M24 6V40M28 6 34 38', 'opacity=".4"') + f(c('accent'), 'M12 2H36V8.4H12Z')),
};
const TRAIL = (id) => { const s = ROWS.trail.find((e) => e.id === id).swatch, at = [[36, 31, 8.4], [24, 24, 9.4], [12, 31, 7.6], [34, 15, 5.4], [15, 13, 4.2], [24, 35, 6.4]];
  return `<g stroke="${INK}" stroke-width="3">${at.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>${at.map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${s[i % s.length]}"/>`).join('')}`; };
const stand = { x: 24, y: 40, size: 21.5, look: { turn: 0.5, tip: 0.22 } };
const JOY = {
  cheer: () => figure([[0, 0.74, -0.06], [0, 1.16, 0.02], [-0.5, 1.62, 0.02], [0.5, 1.62, 0.02]], { ...stand, size: 20 }),
  bow: () => figure([[0, 0.74, -0.24], [0.02, 0.9, 0.24], [-0.12, 0.74, 0.34], [0.56, 1.3, -0.1]], stand),
  dance: () => figure([[-0.04, 0.72, -0.08], [0.04, 1.14, 0], [-0.42, 0.78, 0.12], [0.5, 1.62, 0.1]], { ...stand, size: 20 }),
  flip: () => figure([[0, 0.42, -0.24], [0.02, 0.76, 0.1], [-0.36, 0.34, 0.34], [0.36, 0.34, 0.34]], { x: 24, y: 34, size: 21.5, flip: 2.7, look: { turn: 0.4, tip: 0.2 } }) + l(INK, 5, 'M9 30C3 18 9 6 20 5') + l('#ffc21a', 2.4, 'M9 30C3 18 9 6 20 5') + f('#ffc21a', 'M19 .6 27 4.6 20 10Z', `stroke="${INK}" stroke-width="1.6"`),
  angel: () => f('#b7d0e8', 'M24 44C10 44 2 34 3 20L18 14 24 6 30 14 45 20C46 34 38 44 24 44Z') + figure([[0, 0.62, 0], [0, 1.04, 0], [-0.62, 1.22, 0], [0.62, 1.22, 0]], { ...stand, y: 39, size: 21, look: { turn: 0, tip: 0.05 } }),
  guitar: () => figure([[0, 0.70, -0.1], [-0.08, 1.10, -0.06], [-0.06, 0.76, 0.3], [0.52, 1.02, 0.26]], stand),
};
// The same on skis: hip, chest, hands, poles from there, how far the skis cross and stand apart. They look along the skis, so they are turned to face you.
const front = { x: 24, y: 40, size: 19.5, look: { turn: -1.18, tip: 0.24 } };
const SKI_JOY = {
  cheer: () => figure([[-0.02, 0.76, 0], [0, 1.18, 0], [0.06, 1.62, -0.17], [0.06, 1.62, 0.17], [0, 0.8, 0.62], [0, 0.8, -0.62], [0, 0.11]], { ...front, y: 41, size: 15.6 }),
  bow: () => figure([[-0.22, 0.80, 0], [0.24, 0.94, 0], [0.02, 1.12, -0.52], [0.30, 0.70, 0.10], [-0.2, 0.42, -1], [0, -0.12, 1], [0, 0.12]], { ...front, x: 23 }),
  dance: () => figure([[-0.06, 0.70, 0.04], [0.02, 1.12, -0.03], [0.10, 1.56, -0.34], [0.12, 0.74, 0.36], [0.05, 1, -0.45], [-0.3, -0.45, 0.8], [-0.36, 0.17]], { ...front, y: 41, size: 16.6 }),
  flip: () => figure([[-0.24, 0.42, 0], [0.1, 0.76, 0.02], [0.34, 0.4, -0.24], [0.34, 0.4, 0.24], [-1, 0.1, -0.12], [-1, 0.1, 0.12], [0, 0.11]], { x: 25, y: 32, size: 20, flip: 2.7, look: { turn: 0.3, tip: 0.2 } }) + l(INK, 5, 'M8 32C2 20 7 7 18 5') + l('#ffc21a', 2.4, 'M8 32C2 20 7 7 18 5') + f('#ffc21a', 'M17 .6 25 4.6 18 10Z', `stroke="${INK}" stroke-width="1.6"`),
  angel: () => f('#b7d0e8', 'M24 44C10 44 2 34 3 20L18 14 24 6 30 14 45 20C46 34 38 44 24 44Z') + figure([[0, 0.62, 0], [0, 1.04, 0], [0, 1.24, -0.50], [0, 1.24, 0.50], [0, 0.42, -1], [0, 0.42, 1], [0, 0.12]], { ...front, y: 39, size: 16.4, look: { turn: -PI / 2, tip: 0.05 } }),
  guitar: () => figure([[-0.12, 0.72, 0], [-0.04, 1.12, 0.05], [0.26, 1.02, -0.50], [0.30, 0.78, 0.06], [0, -0.36, 1], [0, -0.36, 1], [0, 0.19]], front),
};
const DRAW = { cut: (id) => CUT[id](), deck: (id) => DECK[id](), head: (id) => HEAD[id](), back: (id) => BACK[id](), trail: TRAIL, joy: (id) => (shoes === 'ski' ? onto('ski', SKI_JOY[id]) : JOY[id]()) };
export const drawn = (row) => row in DRAW;
export const pictureOf = (row, id, gear) => { shoes = gear; return svg(DRAW[row](id)); }; // gear: 'ski' for somebody on skis

// A colour, or several, as the background of a button.
export function paintOf(row, e) {
  if (e.hex) return e.hex;
  const s = e.swatch, n = s.length; if (row === 'lens') return `linear-gradient(115deg, ${s[0]} 25%, ${s[1]} 85%)`;
  if (n === 1) return s[0];
  if (n === 2) return `linear-gradient(125deg, ${s[0]} 58%, ${s[1]} 58%)`;
  return `linear-gradient(125deg, ${s.map((x, i) => `${x} ${Math.round(i / n * 100)}% ${Math.round((i + 1) / n * 100)}%`).join(', ')})`;
}
export const LOCK = '<svg class="lock" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 9V6.4a4 4 0 0 1 8 0V9" fill="none" stroke="currentColor" stroke-width="2.6"/><path fill="currentColor" d="M3.6 8.6h12.8V18H3.6z"/></svg>';
