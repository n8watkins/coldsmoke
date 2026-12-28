// What there is to wear, and how it goes together. Pure data and a little colour sense, no screens and no graphics.
//
// A look is one small object of names: { cut, main, second, pants, hat, hands, lens, deck, way, head, back, trail, joy }. Each name is an
// entry of the row of the same name in ROWS. dress(look) turns it into an outfit of the make rider.js wears: sixteen colours by role, a cut,
// a board and what is on the head and the back. The player only ever picks the big colours. Zips, collar, pack and straps follow from them.
//
// packLook writes a look as a short string and readLook reads one, or anything else, and always gives back something that can be worn.
// The string holds places in the rows, one sign each: new entries go to the END of a row, and none is ever taken out.
import { OUTFITS } from './rider.js';
import { drifts } from './goals.js';
import { rng } from './math.js';

const [ALP, TREE, SIG, EIGHTY] = OUTFITS;

// ---- cloth ----------------------------------------------------------------------------------------------------------------
// with: what goes with it, best first. Used for the parts nobody chooses, and by whoever dresses by chance.
const DYES = [
  { id: 'poppy', name: 'Poppy', hex: '#f24b33', with: ['cream', 'teal', 'navy', 'sun'] },
  { id: 'pine', name: 'Pine', hex: '#1c5138', with: ['sun', 'cream', 'tangerine', 'sand'] },
  { id: 'coal', name: 'Coal', hex: '#272b31', with: ['lime', 'stone', 'tangerine', 'sky'] },
  { id: 'violet', name: 'Violet', hex: '#5a279f', with: ['lagoon', 'pink', 'sun', 'cream'] },
  { id: 'cream', name: 'Cream', hex: '#f6e7ca', with: ['poppy', 'navy', 'teal', 'brown'] },
  { id: 'sun', name: 'Sun', hex: '#f3ad25', with: ['navy', 'pine', 'cream', 'teal'] },
  { id: 'lime', name: 'Lime', hex: '#dcf029', with: ['coal', 'violet', 'cobalt', 'navy'] },
  { id: 'lagoon', name: 'Lagoon', hex: '#14b8b2', with: ['violet', 'cream', 'tangerine', 'navy'] },
  { id: 'cherry', name: 'Cherry', hex: '#b81f33', with: ['cream', 'coal', 'sand', 'sky'] },
  { id: 'tangerine', name: 'Tangerine', hex: '#ff7a26', with: ['navy', 'cream', 'lagoon', 'coal'] },
  { id: 'meadow', name: 'Meadow', hex: '#4a9e45', with: ['cream', 'navy', 'sun', 'brown'] },
  { id: 'teal', name: 'Teal', hex: '#0b6a76', with: ['tangerine', 'cream', 'sun', 'pink'] },
  { id: 'sky', name: 'Sky', hex: '#63b6ea', with: ['navy', 'cream', 'poppy', 'sun'] },
  { id: 'cobalt', name: 'Cobalt', hex: '#1f5ccc', with: ['cream', 'sun', 'tangerine', 'sky'] },
  { id: 'navy', name: 'Navy', hex: '#1c2a4a', with: ['tangerine', 'sky', 'cream', 'poppy'] },
  { id: 'lilac', name: 'Lilac', hex: '#a78bdc', with: ['navy', 'cream', 'lime', 'violet'] },
  { id: 'pink', name: 'Pink', hex: '#ff4d92', with: ['cream', 'violet', 'navy', 'lagoon'] },
  { id: 'brown', name: 'Brown', hex: '#7a4a2a', with: ['sand', 'cream', 'sky', 'tangerine'] },
  { id: 'sand', name: 'Sand', hex: '#cba873', with: ['brown', 'pine', 'cherry', 'navy'] },
  { id: 'stone', name: 'Stone', hex: '#8d929a', with: ['coal', 'poppy', 'cream', 'cobalt'] },
];
const dye = (id) => DYES.find((d) => d.id === id), hexOf = (id) => dye(id).hex;

// ---- everything else --------------------------------------------------------------------------------------------------------
// put: what an entry contributes to the outfit. prize: it has to be won, see PRIZES below. swatch: the colours a small picture of it shows.
const pants = (id, name, pant, pant2) => ({ id, name, put: { pant, pant2 }, swatch: [pant, pant2] });
const hat = (id, name, shell) => ({ id, name, put: { shell }, swatch: [shell] });
const hands = (id, name, mitt, palm, boot, boot2) => ({ id, name, put: { mitt, palm, boot, boot2 }, swatch: [mitt, boot, palm, boot2] });
const lens = (id, name, lensA, lensB) => ({ id, name, put: { lensA, lensB }, swatch: [lensA, lensB] });
const way = (id, name, ink, ...board) => ({ id, name, put: { ink, board }, swatch: board });
const prize = (o) => ({ ...o, prize: true });

export const ROWS = {
  cut: [ // the jacket: how it is put together. The numbers are those the shader in rider.js knows.
    { id: 'yoke', name: 'Yoke', put: { cut: 0 } }, { id: 'band', name: 'Chest band', put: { cut: 1 } }, { id: 'sash', name: 'Sash', put: { cut: 2 } }, { id: 'skyline', name: 'Skyline', put: { cut: 3 } },
    prize({ id: 'check', name: 'Lumberjack', put: { cut: 4 } }), prize({ id: 'onesie', name: 'Eighties suit', put: { cut: 5 } }), prize({ id: 'glow', name: 'Night light', put: { cut: 6 } }), prize({ id: 'bear', name: 'Bear suit', put: { cut: 7 } }),
  ],
  main: DYES, second: DYES,
  pants: [
    pants('navy', 'Navy', ALP.pant, ALP.pant2), pants('khaki', 'Khaki', TREE.pant, TREE.pant2), pants('stone', 'Stone', SIG.pant, SIG.pant2), pants('ink', 'Ink and violet', EIGHTY.pant, EIGHTY.pant2),
    pants('coal', 'Coal', '#2a2d33', '#191b1f'), pants('cream', 'Cream', '#e9dcc0', '#b9a582'), pants('rust', 'Rust', '#a8421f', '#6f2912'), pants('forest', 'Forest', '#27503a', '#173225'),
    pants('denim', 'Denim', '#3d5f8f', '#27406a'), pants('mustard', 'Mustard', '#c98f1e', '#8a5f14'), pants('plum', 'Plum', '#5b2a55', '#3b1a39'), pants('ice', 'Ice', '#a9cfe0', '#6e9db5'), pants('red', 'Red', '#c02c30', '#7f1a22'), pants('lagoon', 'Lagoon', '#138f90', '#0b5c62'),
  ],
  hat: [
    hat('cream', 'Cream', ALP.shell), hat('sun', 'Sun', TREE.shell), hat('black', 'Black', SIG.shell), hat('white', 'White', EIGHTY.shell),
    hat('poppy', 'Poppy', '#ee4f3a'), hat('navy', 'Navy', '#1c2a4a'), hat('pine', 'Pine', '#1f5a3e'), hat('sky', 'Sky', '#5fb0e2'), hat('pink', 'Pink', '#ff4d92'), hat('violet', 'Violet', '#5f2ca6'),
    hat('lime', 'Lime', '#d3e62c'), hat('teal', 'Teal', '#0d7480'), hat('tangerine', 'Tangerine', '#ff7a26'), hat('stone', 'Stone', '#9aa0a8'),
  ],
  hands: [
    hands('buckskin', 'Buckskin', ALP.mitt, ALP.palm, ALP.boot, ALP.boot2), hands('leather', 'Leather', TREE.mitt, TREE.palm, TREE.boot, TREE.boot2), hands('chalk', 'Black and chalk', SIG.mitt, SIG.palm, SIG.boot, SIG.boot2), hands('neon', 'Neon', EIGHTY.mitt, EIGHTY.palm, EIGHTY.boot, EIGHTY.boot2),
    hands('black', 'All black', '#24272c', '#3c4047', '#2b2e34', '#17191d'), hands('red', 'Red', '#c62f33', '#4a1a1c', '#ece6da', '#a5262c'), hands('blue', 'Blue', '#2460c4', '#172b52', '#d9e2ec', '#1c4a9c'), hands('green', 'Green', '#2d6a47', '#c8985a', '#28402f', '#c8985a'),
    hands('orange', 'Orange', '#ff7d2b', '#3a2c26', '#33373e', '#ff7d2b'), hands('snow', 'Snow', '#f2f1ec', '#a9adb3', '#f2f1ec', '#a9adb3'), hands('teal', 'Teal', '#0f7a86', '#0a3c44', '#e6dcc6', '#0f7a86'), hands('sand', 'Sand', '#c9a36b', '#6d4526', '#b48a55', '#5a3a22'),
  ],
  lens: [
    lens('ember', 'Ember', ALP.lensA, ALP.lensB), lens('moss', 'Moss', TREE.lensA, TREE.lensB), lens('deep', 'Deep blue', SIG.lensA, SIG.lensB), lens('candy', 'Candy', EIGHTY.lensA, EIGHTY.lensB),
    lens('gold', 'Gold', '#ffc23a', '#ff6a1f'), lens('ice', 'Ice', '#a8e6ff', '#3f8fe0'), lens('ruby', 'Ruby', '#ff2f3f', '#a3104a'), lens('lagoon', 'Lagoon', '#22e0c0', '#2a6fff'), lens('smoke', 'Smoke', '#7d8590', '#3a3f48'),
  ],
  deck: [ // the picture on the board; the numbers are those paintArt in rider.js knows
    { id: 'sunrise', name: 'Sunrise', put: { deck: 0 } }, { id: 'map', name: 'Contour map', put: { deck: 1 } }, { id: 'cold', name: 'Cold', put: { deck: 2 } }, { id: 'surf', name: 'Surf shop', put: { deck: 3 } },
    prize({ id: 'bear', name: 'Big bear', put: { deck: 4 } }), prize({ id: 'lights', name: 'Northern lights', put: { deck: 5 } }), prize({ id: 'comet', name: 'Comet', put: { deck: 6 } }), prize({ id: 'timber', name: 'Timber', put: { deck: 7 } }),
  ],
  way: [
    way('dawn', 'Dawn', ALP.ink, ...ALP.board), way('wood', 'Wood', TREE.ink, ...TREE.board), way('acid', 'Acid', SIG.ink, ...SIG.board), way('arcade', 'Arcade', EIGHTY.ink, ...EIGHTY.board),
    way('ocean', 'Ocean', '#0b2540', '#bfe9f2', '#3fb0d6', '#1a6fb8', '#123a78', '#fff3d9'), way('berry', 'Berry', '#2b1030', '#ffd0dc', '#ff5f8f', '#b5266e', '#4a1d5e', '#fff1e6'),
    way('mint', 'Mint', '#0f2f2c', '#e9f7dd', '#7fd6a8', '#2a9d85', '#14575a', '#fff7dc'), way('cherry', 'Cherry', '#1c1416', '#f7eee2', '#e23b3b', '#a01c2c', '#23262d', '#ffffff'),
    way('sand', 'Desert', '#33201a', '#f6dfae', '#e0a154', '#b5613a', '#5e3329', '#fff4dd'), way('mono', 'Black and white', '#0f1114', '#f4f4f0', '#c9ccd0', '#7c828a', '#22252a', '#ffffff'),
  ],
  head: [
    { id: 'helmet', name: 'Helmet', put: { head: 'helmet' } },
    prize({ id: 'beanie', name: 'Beanie', put: { head: 'beanie' } }), prize({ id: 'bobble', name: 'Bobble hat', put: { head: 'bobble' } }), prize({ id: 'ears', name: 'Bear hood', put: { head: 'ears' }, by: 'bear' }),
  ],
  back: [
    { id: 'pack', name: 'Rucksack', put: { back: 'pack' } }, { id: 'none', name: 'Nothing', put: { back: 'none' } },
    prize({ id: 'scarf', name: 'Long scarf', put: { back: 'scarf' } }), prize({ id: 'cape', name: 'Cape', put: { back: 'cape' } }),
  ],
  trail: [ // what colour the snow flies in behind you. hue: linear light, or 'rainbow'
    { id: 'white', name: 'Snow', put: { trail: null }, swatch: ['#ffffff'] },
    prize({ id: 'rose', name: 'Rose', put: { trail: [1.25, 0.42, 0.66] }, swatch: ['#ff8fb4'] }), prize({ id: 'gold', name: 'Gold dust', put: { trail: [1.40, 0.72, 0.20] }, swatch: ['#ffc94d'] }),
    prize({ id: 'ice', name: 'Glacier', put: { trail: [0.30, 0.85, 1.35] }, swatch: ['#6fd3ff'] }), prize({ id: 'rainbow', name: 'Rainbow', put: { trail: 'rainbow' }, swatch: ['#ff6a5a', '#ffc94d', '#6ee08a', '#6fb8ff', '#c08bff'] }),
  ],
  joy: [ // what you do at the bottom, and after a jump worth showing off
    { id: 'cheer', name: 'Arms up', put: { joy: 'cheer' } },
    prize({ id: 'bow', name: 'Take a bow', put: { joy: 'bow' } }), prize({ id: 'dance', name: 'Dance', put: { joy: 'dance' } }), prize({ id: 'flip', name: 'Backflip', put: { joy: 'flip' } }),
    prize({ id: 'angel', name: 'Snow angel', put: { joy: 'angel' } }), prize({ id: 'guitar', name: 'Air guitar', put: { joy: 'guitar' } }),
  ],
};
export const PARTS = Object.keys(ROWS);
export const entry = (row, id) => ROWS[row]?.find((e) => e.id === id);

// The four finished outfits, as looks. Dressed again they come out exactly as they were designed.
const look = (...ids) => Object.fromEntries(PARTS.map((p, i) => [p, ids[i]]));
export const READY = [
  { name: 'Alpenglow', look: look('yoke', 'poppy', 'cream', 'navy', 'cream', 'buckskin', 'ember', 'sunrise', 'dawn', 'helmet', 'pack', 'white', 'cheer') },
  { name: 'Treeline', look: look('band', 'pine', 'sun', 'khaki', 'sun', 'leather', 'moss', 'map', 'wood', 'helmet', 'pack', 'white', 'cheer') },
  { name: 'Signal', look: look('sash', 'coal', 'lime', 'stone', 'black', 'chalk', 'deep', 'cold', 'acid', 'helmet', 'pack', 'white', 'cheer') },
  { name: 'Eighty-Seven', look: look('skyline', 'violet', 'lagoon', 'ink', 'white', 'neon', 'candy', 'surf', 'arcade', 'helmet', 'pack', 'white', 'cheer') },
];
// What the bear suit comes with when it is put on, so that nobody has to go looking for the ears. The rest is up to them.
export const BEAR = { main: 'brown', second: 'sand', pants: 'khaki', hands: 'sand', head: 'ears', back: 'none' };

// ---- colour sense -----------------------------------------------------------------------------------------------------------
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), unlin = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function oklab(hex) {
  const [r, g, b] = channels(hex).map(lin), l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
// How different two colours look: 0 the same, about 0.2 told apart at a glance on a moving rider, 1 black and white.
export const apart = (a, b) => { const p = oklab(a), q = oklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const deep = (hex, k = 0.42) => '#' + channels(hex).map((c) => Math.round(255 * Math.min(1, Math.max(0, unlin(lin(c) * k)))).toString(16).padStart(2, '0')).join('');
const TELL = 0.2;
const first = (list, ...from) => list.find((c) => from.every((f) => apart(c, f) > TELL)) || list.reduce((a, b) => (Math.min(...from.map((f) => apart(b, f))) > Math.min(...from.map((f) => apart(a, f))) ? b : a));

// The parts of the jacket and the pack nobody is asked about.
function trim(main, second) {
  const done = OUTFITS.find((o) => o.main === hexOf(main) && o.second === hexOf(second));
  if (done) return { accent: done.accent, neck: done.neck, pack: done.pack, pack2: done.pack2, shell2: done.shell2 };
  const m = hexOf(main), s = hexOf(second), mates = [...dye(main).with, ...dye(second).with, 'cream', 'coal', 'sun'].map(hexOf);
  const accent = first(mates, m, s), dark = oklab(accent)[0] < 0.5;
  const pack = dark ? deep(accent, 0.8) : deep(oklab(m)[0] > 0.72 ? s : m, 0.45);
  return { accent, neck: dark ? accent : first([accent, s, deep(m)], m), pack, pack2: first([s, accent, m, ...mates], pack) };
}

// From a look to what the rider wears. The same look gives the same object until another one has been asked for a few times, so whoever only
// wants to know whether something has changed can compare the two.
const worn = new Map();
export function dress(any) {
  const l = readLook(any), key = packLook(l); if (worn.has(key)) return worn.get(key);
  const o = { name: READY.find((r) => PARTS.every((p) => r.look[p] === l[p]))?.name || 'Your own', key, main: hexOf(l.main), second: hexOf(l.second), ...trim(l.main, l.second) };
  for (const p of PARTS) if (p !== 'main' && p !== 'second') Object.assign(o, entry(p, l[p]).put);
  const like = [o.shell2, o.main, o.second, o.accent].filter(Boolean); if (!o.shell2 || apart(o.shell2, o.shell) < TELL) o.shell2 = first(like, o.shell); // a flash on the helmet has to be seen
  if (worn.size > 60) worn.delete(worn.keys().next().value);
  worn.set(key, o); return o;
}

// ---- as a string -------------------------------------------------------------------------------------------------------------
const SIGNS = '0123456789abcdefghijklmnopqrstuvwxyz', MARK = 'L1';
export const packLook = (l) => MARK + PARTS.map((p) => SIGNS[Math.max(0, ROWS[p].findIndex((e) => e.id === l?.[p]))]).join('');
// Takes a string from packLook, a look, half a look, the number of one of the old outfits, or rubbish. What makes no sense in it becomes the first outfit's.
export function readLook(x) {
  const n = typeof x === 'number' && Number.isInteger(x) ? ((x % READY.length) + READY.length) % READY.length : 0, base = READY[n].look, out = {};
  const text = typeof x === 'string' && x.length <= 64 && x.startsWith(MARK) ? x.slice(MARK.length).toLowerCase() : null, o = x && typeof x === 'object' ? x : null;
  for (const [i, p] of PARTS.entries()) {
    let e; try { e = text ? ROWS[p][SIGNS.indexOf(text[i] || '!')] : o ? entry(p, o[p]) : null; } catch { e = null; } // an object may do anything when it is asked
    out[p] = e ? e.id : base[p];
  }
  return out;
}
// One thing changed for another, with whatever belongs to it. The bear suit comes with its ears, its paws and its colours. `under` is what was
// worn before that, and comes back when the suit is taken off.
export function change(any, row, id, under = null) {
  const l = readLook(any), to = { ...l, [row]: id }; if (row !== 'cut' || l.cut === id) return to;
  if (id === 'bear') return Object.assign(to, BEAR);
  if (l.cut === 'bear') { if (under && under.cut !== 'bear') for (const p in BEAR) to[p] = under[p]; else if (to.head === 'ears') to.head = 'helmet'; }
  return to;
}
// Puts on everything of a list of prizes: the last of a kind if there are two, and the jacket first, because a whole suit brings its own extras.
export const putOn = (look, list) => list.filter((p, i) => !list.slice(i + 1).some((q) => q.row === p.row)).sort((a, b) => (b.row === 'cut') - (a.row === 'cut')).reduce((l, p) => change(l, p.row, p.id), readLook(look));
// Which of the finished outfits this is, or -1. What flies and how they celebrate does not count.
export const readyOf = (l) => READY.findIndex((r) => PARTS.every((p) => p === 'trail' || p === 'joy' || r.look[p] === l[p]));
export const same = (a, b) => packLook(a) === packLook(b);

// ---- by chance ----------------------------------------------------------------------------------------------------------------
// A good looking one for a seed: always the same for the same seed. has(id of a prize) says what may be used: by default whatever only colours
// and jackets can do, so that a stranger is never in something the player has yet to win.
export function randomLook(seed, has = () => false) {
  const r = rng((Number(seed) || 0) * 7919 + 101), open = (row) => ROWS[row].filter((e) => !e.prize || has(prizeOf(row, e.id))), some = (row) => r.pick(open(row)).id;
  const main = r.pick(DYES), second = dye(main.with[Math.floor(r() * r() * main.with.length)]), m = main.hex, s = second.hex; // mostly its best mate
  const near = (row, field, want, spread) => { // the ones that sit well with a colour that is worn already, one of the best few
    const list = open(row).map((e) => ({ e, d: Math.min(...want.map((w) => Math.abs(apart(e.put[field], w)))) })).sort((a, b) => a.d - b.d); return list[Math.floor(r() * Math.min(spread, list.length))].e.id;
  };
  const calm = { navy: 3, khaki: 2, stone: 3, coal: 3, cream: 2, denim: 1.5 }; // one loud thing at a time: quiet trousers under most jackets
  let best = null, top = -1; for (const e of ROWS.pants) { const d = apart(e.put.pant, m), v = (d < 0.13 ? 0.1 : 1) * (calm[e.id] || 0.6) * (0.35 + r()) * (dye(main.id).with.includes(e.id) ? 1.5 : 1); if (v > top) { top = v; best = e.id; } }
  const l = {
    cut: some('cut'), main: main.id, second: second.id, pants: best, hat: near('hat', 'shell', [s, trim(main.id, second.id).accent], 3), hands: some('hands'), lens: some('lens'),
    deck: some('deck'), way: r.pick(ROWS.way.map((e) => ({ e, d: Math.min(...e.put.board.map((c) => apart(c, m)), ...e.put.board.map((c) => apart(c, s))) })).sort((a, b) => a.d - b.d).slice(0, 4)).e.id,
    head: some('head'), back: r() < 0.6 ? 'pack' : some('back'), trail: some('trail'), joy: some('joy'),
  };
  if (l.cut === 'bear') Object.assign(l, BEAR); else if (l.head === 'ears') l.head = 'helmet';
  if (l.hands === 'neon' && ![m, s].some((c) => ['#5a279f', '#14b8b2', '#ff4d92'].includes(c))) l.hands = 'black';
  return l;
}

// ---- things to win ------------------------------------------------------------------------------------------------------------------
// row, id: what it is. how: the way to get it, as it stands on the screen. of: how much it takes, 1 unless said otherwise.
// hear(name, e, now): what an event of the ride adds, or with `most` how far it got you, the furthest counts. now: { R, record, light, clean },
// see earn.js. Those that go by medals look at the record alone, so whoever has the medals already gets the prize at the next event.
// Nobody needs any of it: no goal, no medal and no point hangs on what you wear.
const count = (want, by = 1) => (name, e, now) => (want(name, e, now) ? by : 0);
const medals = (now, least) => Object.values(now.record).filter((l) => (l?.done || []).filter(Boolean).length >= least).length;
const seated = (light) => ({ of: 10, unit: 's', most: true, hear: (name, e, now) => (name === 'sitting' && now.light === light ? e.t : 0) }); // in one go
export const PRIZES = [
  { row: 'joy', id: 'bow', how: 'Finish three runs', of: 3, hear: count((n) => n === 'finish') },
  { row: 'head', id: 'beanie', how: 'Finish a run without a crash', hear: count((n, e, now) => n === 'finish' && now.clean) },
  { row: 'joy', id: 'angel', how: 'Fall over ten times', of: 10, hear: count((n) => n === 'crash') },
  { row: 'cut', id: 'check', how: 'Skim past 60 trees or rocks', of: 60, hear: count((n, e, now) => n === 'near' && (e.what === 'tree' || e.what === 'rock') && !drifts(now.R)) }, // steered past, as the goal has it
  { row: 'joy', id: 'flip', how: 'Land ten flips', of: 10, hear: (n, e) => (n === 'trick' && e.flips ? Math.abs(e.flips) : 0) },
  { row: 'deck', id: 'timber', how: 'Slide twelve rails or logs', of: 12, hear: count((n, e) => n === 'trick' && e.kind === 'grind') },
  { row: 'head', id: 'bobble', how: 'Sit in the snow for ten seconds at sunrise', ...seated('dawn') },
  { row: 'back', id: 'scarf', how: 'Sit in the snow for ten seconds under the northern lights', ...seated('aurora') },
  { row: 'back', id: 'cape', how: 'Fly twelve metres high', of: 12, unit: 'm', most: true, hear: (n, e) => (n === 'land' ? Math.floor(e.height * 10) / 10 : 0) },
  { row: 'trail', id: 'rose', how: 'Fifteen gates in a row', of: 15, most: true, hear: (n, e) => (n === 'gate' ? e.streak : 0) },
  { row: 'joy', id: 'dance', how: 'Score 25,000 in one run', of: 25000, unit: 'points', most: true, hear: (n, e, now) => (n === 'bank' ? now.R.score : 0) },
  { row: 'deck', id: 'comet', how: 'Reach 130 km/h', of: 130, unit: 'km/h', most: true, hear: (n, e) => (n === 'finish' || n === 'enough' ? Math.floor(e.topSpeed * 3.6) : 0) }, // 'enough': the end of a run that has no finish
  { row: 'joy', id: 'guitar', how: 'Land a 720 or bigger', hear: count((n, e) => n === 'trick' && e.half > 0 && e.half * 180 + Math.abs(e.flips) * 360 >= 720) },
  { row: 'deck', id: 'bear', how: 'Hop over a bear, or outrun one', hear: count((n, e) => n === 'trick' && e.kind === 'bear') },
  { row: 'cut', id: 'bear', how: 'Five close calls with bears', of: 5, hear: count((n, e) => (n === 'trick' && e.kind === 'bear') || (n === 'near' && e.what === 'bear')) },
  { row: 'cut', id: 'onesie', how: 'Win a medal on three levels', of: 3, most: true, hear: (n, e, now) => medals(now, 1) },
  { row: 'trail', id: 'gold', how: 'Win a gold medal', most: true, hear: (n, e, now) => medals(now, 3) },
  { row: 'cut', id: 'glow', how: 'Win silver on Night Shift', of: 2, most: true, hear: (n, e, now) => (now.record['night-shift']?.done || []).filter(Boolean).length },
  { row: 'deck', id: 'lights', how: 'Win gold on Night Shift', of: 3, most: true, hear: (n, e, now) => (now.record['night-shift']?.done || []).filter(Boolean).length },
  { row: 'trail', id: 'ice', how: 'Do a trick over the crevasse on Top to Bottom', most: true, hear: (n, e, now) => (now.record['top-to-bottom']?.done?.[0] ? 1 : 0) },
  { row: 'trail', id: 'rainbow', how: 'Win gold on five levels', of: 5, most: true, hear: (n, e, now) => medals(now, 3) },
].map((p) => ({ of: 1, unit: 'count', ...p, key: p.row + '.' + p.id, name: entry(p.row, p.id).name }));
// Which prize opens an entry, or null if it is everybody's. The bear's hood comes with the suit.
export const prizeOf = (row, id) => { const e = entry(row, id); return e?.prize ? (e.by ? 'cut.' + e.by : row + '.' + id) : null; };
