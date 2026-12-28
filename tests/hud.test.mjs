// What the signs say on the run with the avalanche and on the run of the day, and when: on a page of straw that knows just enough to put them up. How they look is for tools/flow.mjs and dev/hud.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// ---- The page of straw --------------------------------------------------------------------------

class Node { get textContent() { return this.data ?? ''; } remove() { const p = this.parentNode; if (p) p.childNodes.splice(p.childNodes.indexOf(this), 1); this.parentNode = null; } replaceWith(o) { const p = this.parentNode; p.childNodes[p.childNodes.indexOf(this)] = o; o.parentNode = p; this.parentNode = null; } }
let written = 0; // how often anything on the page was written to
class Text extends Node { #data; constructor(data = '') { super(); this.#data = String(data); } get data() { return this.#data; } set data(v) { written++; this.#data = String(v); } }
const watched = (o) => new Proxy(o, { set(t, k, v) { written++; t[k] = v; return true; }, deleteProperty(t, k) { if (k in t) written++; delete t[k]; return true; } });
const dashed = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
class Element extends Node {
  constructor(tag) {
    super(); Object.assign(this, { tagName: tag.toUpperCase(), childNodes: [], className: '', dataset: watched({}), attributes: {}, hidden: false, onclick: null, type: '', value: '', disabled: false, heard: {}, scrollTop: 0, scrollHeight: 0, clientHeight: 0, clientWidth: 0, offsetWidth: 0, offsetHeight: 0, offsetLeft: 0, offsetTop: 0 });
    this.style = watched({ setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } });
    const list = () => this.className.split(' ').filter(Boolean); this.classList = { add: (...c) => { this.className = [...new Set([...list(), ...c])].join(' '); }, remove: (...c) => { this.className = list().filter((x) => !c.includes(x)).join(' '); }, contains: (c) => list().includes(c), toggle: (c, on = !list().includes(c)) => this.classList[on ? 'add' : 'remove'](c) };
    this.content = tag === 'template' ? this : null; this.sheet = { cssRules: [] };
  }
  set innerHTML(s) { this.childNodes = []; this.append(Object.assign(new Element(/<(\w+)/.exec(s)?.[1] || 'g'), { markup: s })); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(' '); } set textContent(v) { this.replaceChildren(String(v)); }
  append(...kids) { for (let k of kids) { if (typeof k === 'string') k = new Text(k); k.remove(); k.parentNode = this; this.childNodes.push(k); } }
  prepend(...kids) { this.insertBefore(kids[0], this.childNodes[0]); } insertBefore(k, at) { this.append(k); if (at) { this.childNodes.pop(); this.childNodes.splice(this.childNodes.indexOf(at), 0, k); } return k; }
  before(...kids) { for (const k of kids) this.parentNode.insertBefore(k, this); } after(...kids) { for (const k of kids) this.parentNode.append(k); } appendChild(k) { this.append(k); return k; }
  replaceChildren(...kids) { written++; for (const k of [...this.childNodes]) k.remove(); this.append(...kids); }
  get children() { return this.childNodes.filter((n) => n instanceof Element); } get firstChild() { return this.childNodes[0] || null; } get lastChild() { return this.childNodes.at(-1) || null; } get firstElementChild() { return this.children[0] || null; } get lastElementChild() { return this.children.at(-1) || null; }
  get nextSibling() { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] || null; } get previousSibling() { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) - 1] || null; } get parentElement() { return this.parentNode; } get isConnected() { return true; }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  setAttribute(k, v) { this.attributes[k] = String(v); } getAttribute(k) { return this.attributes[k] ?? null; } removeAttribute(k) { delete this.attributes[k]; } toggleAttribute(k, on) { if (on) this.attributes[k] = ''; else delete this.attributes[k]; }
  addEventListener(name, fn) { (this.heard[name] ||= []).push(fn); } removeEventListener() {} fire(name, e) { for (const fn of this.heard[name] || []) fn({ type: name, target: this, preventDefault() {}, stopPropagation() {}, ...e }); }
  animate() { return { cancel() {}, finish() {}, pause() {}, play() {}, finished: new Promise(() => {}), addEventListener() {} }; } getAnimations() { return []; }
  focus() { document.activeElement = this; } blur() { document.activeElement = null; } click() { this.onclick?.({ target: this, preventDefault() {}, stopPropagation() {} }); } scrollIntoView() {} scrollTo() {} scrollBy() {} setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false; }
  getBoundingClientRect() { return this.box || { left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20 }; } getClientRects() { for (let e = this; e; e = e.parentNode) if (e.hidden) return []; return [this.getBoundingClientRect()]; }
  getContext() { return new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {}, width: 10, data: [] })), set: (t, k, v) => { t[k] = v; return true; } }); }
  is(one) {
    if (/:|>|\s/.test(one.trim())) return false; const [, tag, rest] = /^\s*([a-z]*)(.*?)\s*$/.exec(one); if (tag && tag.toUpperCase() !== this.tagName) return false;
    return (rest.match(/\.[\w-]+|\[[^\]]+\]/g) || []).every((p) => { if (p[0] === '.') return this.classList.contains(p.slice(1)); const [, k, , v] = /^\[([\w-]+)(="?([^"]*)"?)?\]$/.exec(p); const data = Object.keys(this.dataset).find((x) => 'data-' + dashed(x) === k), is = data ? this.dataset[data] : this.attributes[k] ?? (k === 'hidden' ? this.hidden || undefined : this[k] || undefined); return is !== undefined && (v === undefined || String(is) === v); });
  }
  matches(s) { return s.split(',').some((one) => this.is(one)); } closest(s) { for (let e = this; e; e = e.parentNode) if (e.matches(s)) return e; return null; }
  querySelectorAll(s) { const out = []; (function walk(e) { for (const c of e.children) { if (c.matches(s)) out.push(c); walk(c); } })(this); return out; } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
}
const document = { createElement: (t) => new Element(t), createElementNS: (_, t) => new Element(t), createDocumentFragment: () => new Element('div'), querySelector: () => null, querySelectorAll: () => [], head: new Element('head'), body: new Element('body'), documentElement: new Element('html'), addEventListener() {}, hasFocus: () => true, hidden: false, activeElement: null };
Object.assign(globalThis, { Node, Text, Element, HTMLElement: Element, document, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, ResizeObserver: class { observe() {} disconnect() {} }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', getPropertyValue: () => '' }), innerWidth: 1280, innerHeight: 720 });
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [], language: 'en-US' }, configurable: true });

// ---- The signs on it ----------------------------------------------------------------------------

const { UI, nearBy } = await import('../js/hud.js');
const { AVALANCHE, ENDLESS, LEVELS } = await import('../js/levels.js');
const { noSlide } = await import('../js/avalanche.js');
const { legOf } = await import('../js/chain.js');
const { planCourse } = await import('../js/course.js');
const { blankState } = await import('../js/physics.js');
const { Input } = await import('../js/input.js');
const { Bus } = await import('../js/bus.js');

const DT = 1 / 60, leg = { ...legOf(3, 0, { taste: 'chase', light: 'dawn' }), id: AVALANCHE.id }, plan = planCourse(leg.seed, leg);
const card = (l, more) => ({ ...l, goals: l.goals.map((g) => ({ ...g, text: 'Something', short: 'It' })), done: [], medal: null, best: 0, far: 0, ...more }), about = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const shown = (el) => { for (let e = el; e; e = e.parentNode) if (e.hidden) return false; return !!el.parentNode; };
function put({ device = 'keyboard', far = 0, w = 1280, h = 720, today, medal = null } = {}) {
  const root = new Element('div'), bus = new Bus(), input = new Input(root), asked = []; root.clientWidth = w; root.clientHeight = h; input.device = device;
  const ui = new UI(root, bus, input); ui.onAction((...a) => asked.push(a));
  const avalanche = card(AVALANCHE, { far, best: far && 61250, leg }), endless = card(ENDLESS, { leg }), levels = LEVELS.map((l, i) => card(l, { medal: i ? null : medal })), R = blankState(); R.slide = noSlide(); R.mode = 'ground';
  const title = (today) => ui.title({ levels, level: LEVELS[1].id, settings: { quality: 'auto', music: 0.6, effects: 0.8, muted: false }, endless, avalanche, today }); title(today);
  const ride = () => { ui.brief({ level: avalanche, seed: leg.seed, mountain: 'The Weathercock', condition: 'dawn', conditions: [], plan, leg }); ui.ride(plan, { level: avalanche, goals: [], trip: { far: 5230, n: 3 } }); };
  return { ui, bus, input, asked, avalanche, R, ride, title, hud: ui.rideHud, tick: (n = 1) => { for (let i = 0; i < n; i++) ui.update(R, DT); }, wall: (gap) => { Object.assign(R.slide, { on: 1, gap, d: R.d - gap }); } };
}

test('on the title the avalanche stands beside the endless run, and says how far they got', () => {
  const { ui, asked } = put(), [a, b] = ui.trips.children; assert.equal(a.value, 'endless'); assert.equal(b.value, 'avalanche'); assert(shown(b)); assert.match(about(b), /^Avalanche Outrun it$/); assert(b.querySelector('svg').markup.includes('#ffc21a'), 'without its flag');
  b.click(); assert.deepEqual(asked.at(-1), ['level', 'avalanche']); assert.match(about(put({ far: 12340 }).ui.flown), /Farthest: 12\.3.km/);
});

test('the briefing: nothing to choose but the light, four things to know, and how to look back on whatever they hold', () => {
  for (const [device, how] of [['keyboard', /Hold F to look back/], ['gamepad', /Hold Right stick to look back/], ['touch', /Hold the distance sign to look back/]]) {
    const { ui, ride } = put({ device }); ride(); ui.brief({ level: card(AVALANCHE, { leg }), seed: leg.seed, mountain: 'The Weathercock', condition: 'dawn', conditions: [], plan, leg }); const said = about(ui.warn);
    assert(shown(ui.warn)); for (const s of ['from above', 'Tricks fill your boost', 'Boost gets you away', '20 to 50 m']) assert(said.includes(s), `${s}: ${said}`); assert.match(said, how); assert(ui.absent.brief.includes(ui.tastes) && ui.absent.brief.includes(ui.goals));
  }
  const { ui, avalanche } = put({ far: 12340 }); ui.brief({ level: avalanche, seed: leg.seed, mountain: 'X', condition: 'dawn', conditions: [], plan, leg }); assert.match(about(ui.trip), /12\.3.km.*61,250/); assert(!ui.absent.brief.includes(ui.trip));
  ui.brief({ level: card(ENDLESS, { leg }), seed: 1, mountain: 'X', condition: 'dawn', conditions: [], plan, leg }); assert(ui.absent.brief.includes(ui.warn), 'the endless run has nothing to warn of');
  // Somebody stands beside the boards, so what is measured has to be one that hangs there.
  const p = put(); p.ui.wild.offsetWidth = 500; p.ride(); p.ui.brief({ level: p.avalanche, seed: leg.seed, mountain: 'X', condition: 'dawn', conditions: [], plan, leg }); assert(Math.abs(p.ui.opening[0] - 500 / 1280) < 0.01, `${p.ui.opening}`);
});

test('the distance changes its colour at 45 and 20 metres, and does not flicker there', () => {
  assert.deepEqual([80, 45, 44, 20, 19].map((g) => nearBy(g)), ['far', 'far', 'near', 'near', 'dire']);
  assert.equal(nearBy(47, 'near'), 'near'); assert.equal(nearBy(50, 'near'), 'far'); assert.equal(nearBy(22, 'dire'), 'dire'); assert.equal(nearBy(24, 'dire'), 'near'); assert.equal(nearBy(60, 'dire'), 'far');
});

test('the sign: there once it broke loose, whole metres, a few times a second and not at every frame', () => {
  const { hud, R, tick, wall, ride } = put(); ride(); R.d = 300; tick(60); assert(!('on' in hud.behind.dataset), 'before there is anything behind them');
  wall(84.6); tick(20); assert('on' in hud.behind.dataset); assert.equal(hud.gapText.data, '85'); assert.equal(hud.behind.dataset.near, 'far'); assert.match(about(hud.behind), /85 m behind/);
  wall(31); tick(20); assert.equal(hud.behind.dataset.near, 'near'); wall(9.7); tick(20); assert.deepEqual([hud.gapText.data, hud.behind.dataset.near], ['10', 'dire']); wall(0.2); tick(20); assert.equal(hud.gapText.data, '1', 'nothing is 0 m behind');
  let texts = 0, was = hud.gapText.data; for (let i = 0; i < 60; i++) { wall(80 - i / 2); tick(); if (hud.gapText.data !== was) { texts++; was = hud.gapText.data; } } assert(texts >= 3 && texts <= 5, `${texts} times in a second`);
  wall(50); tick(90); const before = written; tick(120); assert.equal(written - before, 0, 'it writes to the page although nothing changes');
});

test('white comes down the map as far as the front has, and starts afresh on the next mountain', () => {
  const { hud, R, tick, wall, ride, ui } = put(); ride(); const at = () => +/-?[\d.]+/.exec(hud.eaten[0].style.transform)[0] + 100;
  R.d = 1000; wall(60); tick(2); assert(Math.abs(at() - 940 / hud.span * 100) < 0.3, `${at()}`); R.d = 2000; wall(60); tick(2); assert(Math.abs(at() - 1940 / hud.span * 100) < 0.3);
  const old = hud.eaten[0]; ui.further(plan, { name: 'The Anvil', n: 4 }); assert(hud.eaten[0] !== old); R.d = 40; wall(60); tick(2); assert(at() < 0.01, 'the front is still on the mountain before'); assert.match(about(ui.word), /Mountain 4: The Anvil/);
  const e = put(); e.ui.ride(plan, { level: card(ENDLESS, { leg }), goals: [], trip: { far: 10, n: 1 } }); assert(!e.hud.eaten, 'nothing eats the map of the endless run');
});

test('it says so when it breaks loose; the sign breathes out after a close call', () => {
  const { hud, bus, tick, wall, ride, R } = put(); ride(); R.d = 200; bus.emit('slab', { gap: 57 }); wall(57); tick(3); assert.match(about(hud.nowBox), /Avalanche! It broke loose above you/);
  bus.emit('outran', { gap: 6 }); tick(3); assert.equal(hud.behind.dataset.near, 'free'); tick(150); assert.equal(hud.behind.dataset.near, 'far');
});

test('once it has them all the signs go, and there is no board about a crash', () => {
  const { ui, hud, bus, tick, wall, ride, R } = put(); ride(); R.d = 900; wall(3); tick(20); const before = about(hud.nowBox);
  R.slide.took = 1e-3; R.mode = 'crash'; bus.emit('crash', { what: 'slide' }); assert.equal(about(hud.nowBox), before, 'a crash board'); bus.emit('buried', { far: 900 }); tick(30);
  assert('taken' in ui.root.dataset && !('on' in hud.behind.dataset)); bus.emit('near', { what: 'tree', dist: 0.4, side: 1, points: 5 }); assert.equal(about(hud.nowBox), '');
  R.slide = noSlide(); R.mode = 'ground'; ui.ride(plan, { level: card(AVALANCHE, { leg }), goals: [], trip: { far: 0, n: 1 } }); assert(!('taken' in ui.root.dataset), 'and once more');
});

test('a thumb on the distance looks back for as long as it stays there; afterwards a tap goes on to the results', () => {
  const { ui, hud, bus, input, wall, tick, ride, R } = put({ device: 'touch', w: 390, h: 844 }), { thumbs } = ui, told = []; ride(); R.d = 300; hud.behind.box = { left: 240, right: 378, top: 500, bottom: 560 };
  input.setTouch = (s, tap) => told.push([s.back, s.jump, tap]); const finger = (id, x, y) => ({ pointerId: id, clientX: x, clientY: y, pointerType: 'touch' }), at = (name, ...f) => thumbs.el.fire(name, finger(...f));
  at('pointerdown', 1, 300, 530); assert(!thumbs.state.back, 'a sign that is not there'); at('pointerup', 1, 300, 530);
  wall(50); tick(20); at('pointerdown', 2, 300, 530); assert(thumbs.state.back && told.at(-1)[0] && !thumbs.state.jump); at('pointerup', 2, 300, 530); assert(!thumbs.state.back && !told.at(-1)[0]);
  bus.emit('buried', {}); at('pointerdown', 3, 300, 700); assert.equal(told.at(-1)[2], 'confirm'); assert(!thumbs.state.jump);
});

test('the results: that it got them, how far that was, and how close it had been; or that they had enough', () => {
  const { ui, ride, avalanche } = put({ far: 12340 }); ride(); ui.mountain = 'The Anvil'; const r = { score: 28450, time: 151, topSpeed: 31, bigAir: 2.8, bigHeight: 9, nears: 17, crashes: 1, bestTrick: null, tricks: [], far: 5230, mountains: 3, chased: true, caught: true, calls: 4, close: 6.2 };
  const all = { best: 41200, isNew: false, photo: new Element('canvas'), next: null, level: avalanche, goals: [], medal: null, won: [], far: 12340, farther: false, air: { bigAir: 0 } }, page = () => about(ui.resultsEl);
  ui.results(r, all); for (const s of [/It got you/, /On mountain 3/, /5\.2.km/, /farthest: 12\.3.km/, /Close calls 4/, /Closest 6 m/, /Ride again/, /28,450/]) assert.match(page(), s); assert.doesNotMatch(page(), /Biggest air on this mountain/, 'the picture is of something else');
  ui.results({ ...r, mountains: 1 }, { ...all, farther: true }); assert.match(page(), /On the first mountain/); assert.match(page(), /Farther than ever/);
  ui.results({ ...r, caught: false, calls: 0, close: 0 }, { ...all, air: { bigAir: 2.8 } }); assert.match(page(), /Called it a day/); assert.match(page(), /It never got you in 3 mountains/); assert.match(page(), /Closest None/); assert.doesNotMatch(page(), /It got you/);
});

test('somebody it had before they ever left reads how far that was, and gets no empty medal', () => {
  const { ui, ride, avalanche } = put(); ride(); const all = { best: 0, isNew: false, photo: new Element('canvas'), next: null, level: avalanche, goals: [], medal: null, won: [], far: 0, farther: false, air: { bigAir: 0 } }, r = { score: 0, time: 16, topSpeed: 4, bigAir: 0, nears: 0, crashes: 0, bestTrick: null, tricks: [], mountains: 1, chased: true, caught: true, calls: 0, close: 0 };
  for (const far of [0, undefined]) { ui.results({ ...r, far }, all); assert(ui.sumMedal.hidden, 'a medal'); assert.match(about(ui.sumAims), /^0.m Your farthest/); assert.equal(ui.sumAims.getAttribute('aria-label'), 'Distance'); }
  const l = put(); l.ride(); l.ui.results({ ...r, chased: false, caught: false }, { ...all, level: card(LEVELS[1]), goals: card(LEVELS[1]).goals }); assert(!l.ui.sumMedal.hidden, 'a level has its medal'); assert.equal(l.ui.sumAims.getAttribute('aria-label'), 'Goals');
});

test('the two numbers of this run come first among the facts, for on a phone only the first row is in sight; everywhere else they are as they were', () => {
  const { ui, ride, avalanche } = put(); ride(); const r = { score: 1, time: 151, topSpeed: 31, bigAir: 2.8, nears: 17, crashes: 1, tricks: [], far: 5230, mountains: 3, chased: true, caught: true, calls: 4, close: 6.2 }, more = { best: 0, isNew: false, photo: new Element('canvas'), next: null, goals: [], won: [], far: 0 }, names = () => ui.facts.children.map((e) => about(e.children[0]));
  ui.results(r, { ...more, level: avalanche, air: { bigAir: 0 } }); assert.deepEqual(names(), ['Close calls', 'Closest', 'Time', 'Top speed', 'Biggest air', 'Crashes']); assert('chased' in ui.tally.dataset, 'the picture does not know that it has to be lower');
  ui.results(r, { ...more, level: avalanche }); assert.deepEqual(names(), ['Close calls', 'Closest', 'Time', 'Top speed', 'Crashes']);
  ui.results({ ...r, chased: undefined }, { ...more, level: card(ENDLESS, { leg }), photo: null }); assert.deepEqual(names(), ['Time', 'Top speed', 'Biggest air', 'Near misses', 'Crashes']); assert(!('chased' in ui.tally.dataset));
});

test('what jumps when it comes close is the number, since the flag beside it is not there on a phone', () => {
  const { hud, R, tick, wall, ride } = put({ device: 'touch', w: 390, h: 844 }); ride(); R.d = 300; wall(80); tick(20); const jumped = []; for (const e of [hud.gap, hud.behind.firstChild]) { const was = e.animate; e.animate = (...a) => { jumped.push(e); return was.call(e, ...a); }; }
  wall(31); tick(20); assert.deepEqual(jumped.map((e) => e === hud.gap), [true]); wall(12); tick(20); assert.equal(jumped.length, 2);
});

test('the list of keys says how to look back', () => {
  for (const [device, how] of [['keyboard', /F Hold to look back/], ['gamepad', /Right stick Hold to look back/], ['touch', /Distance Hold that sign to look back/]]) { const { ui, ride } = put({ device }); ride(); ui.pause(true); assert.match(about(ui.sheets.pause), how); assert.match(about(ui.sheets.pause), /5\.2.km, mountain 3/); }
});

// ---- The run of the day -------------------------------------------------------------------------

const { dayLevel } = await import('../js/daily.js'), { GRADE } = await import('../js/plates.js');
const { describeGoal } = await import('../js/goals.js');
const real = (l) => ({ ...card(l), goals: l.goals.map((g) => ({ ...describeGoal(g), done: false })) }), N = 20815, dayCard = { ...dayLevel(N), mountain: 'Bramble Step', done: [], medal: null, best: 0 }, dayPlan = planCourse(dayCard.seed, dayCard), result = { score: 24500, time: 151, topSpeed: 31, bigAir: 2.8, bigHeight: 9, nears: 17, crashes: 1, bestTrick: null, tricks: [] };
const mine = { score: 24500, time: 151, total: 27400, place: 5 }, row = (place, name = '', more = {}) => ({ id: `r${place}`, place, name, total: 50000 - place * 1000, time: 120 + place, you: false, ...more });
const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => row(i, ['Maja', 'Tom', '', 'Pip'][i - 1] || '', i === 5 ? { you: true, total: 27400, time: 151 } : {}));
const state = (o = {}) => ({ n: N, seen: true, mine: null, beside: null, yesterday: { n: N - 1, name: 'Ida', total: 48900 }, ...o, board: { state: 'ok', why: '', of: 39, rows: ten, ...o.board } }), done = (o) => state({ mine, beside: ten[3], ...o });
const ended = (o = {}) => ({ ...done({ run: { score: 24500, time: 151, total: 27400, percent: 12, fresh: true, was: 0 }, above: ten[3], below: ten[5], ask: null, refused: false, turned: false }), ...o });
const STATES = { new: state({ seen: false }), done: done(), lead: done({ mine: { ...mine, place: 1 } }), only: done({ mine: { ...mine, place: 1 }, board: { of: 1, rows: [{ ...ten[4], place: 1 }] } }), far: done({ mine: { ...mine, place: 312 }, board: { of: 640 } }), empty: state({ board: { of: 0, rows: [] } }), wait: done({ board: { state: 'wait', rows: [] } }), ...Object.fromEntries(['', 'none', 'down', 'full', 'old', 'over', 'browser'].map((why) => ['off ' + why, done({ board: { state: 'off', why, rows: [] } })])) };
const yellow = (ui, el = ui.sheets.title) => el.querySelectorAll('.finger').filter(shown), press = (ui, cmd) => { ui.deaf.keys = 0; ui._nav(cmd); };
const goDown = (p, day = done(), more = {}) => { p.ui.brief({ level: dayCard, seed: dayCard.seed, mountain: 'Bramble Step', condition: 'dawn', conditions: [], plan: dayPlan, day, ...more }); return p.ui; };
const atEnd = (day, r = result) => { const p = put(); goDown(p); p.ui.ride(dayPlan, { level: dayCard, goals: [] }); const show = (d) => p.ui.results(r, { best: 0, isNew: false, photo: null, next: null, level: dayCard, goals: [], medal: null, won: [], day: d }); show(day); return { ...p, show, page: () => about(p.ui.resultsEl) }; };

test('the day on the title: one yellow board and never two, Enter goes to it, and no name of a stranger', () => {
  for (const [name, day] of Object.entries(STATES)) for (const up of [true, false]) for (const medal of [null, 'gold']) {
    const { ui, asked } = put({ today: { level: dayCard, day, up }, medal }), [one, more] = yellow(ui), what = `${name}, ${up ? 'up' : 'flat'}`; assert(one && !more, `${what}: ${yellow(ui).length} yellow ones`); assert.equal(one === ui.today.sign, up, what);
    assert(shown(ui.today.sign)); assert.match(about(ui.today.sign), /Dec 28 Bramble Step.*Run of the day/, what); assert.doesNotMatch(about(ui.sheets.title), /Maja|Tom|Pip|Ida|undefined|null/, what); assert.equal(shown(ui.rule), !medal, 'what the goals are is for whoever has no medal yet');
    ui.first.focus(); press(ui, 'confirm'); assert.deepEqual(asked.at(-1), ['level', up ? 'day' : LEVELS[1].id], what); ui.today.sign.click(); assert.deepEqual(asked.at(-1), ['level', 'day']);
  }
  assert.match(about(put({ today: { level: dayCard, day: done(), up: false } }).ui.today.sign), /Run of the day\. You are 5th of 39 today/); assert.match(about(put({ today: { level: dayCard, day: state(), up: true } }).ui.today.sign), new RegExp('the same for everybody ' + dayCard.about));
});

test('without a run of the day the title is as it was', () => {
  for (const medal of [null, 'gold']) { const { ui, title } = put({ medal }), was = about(ui.sheets.title); assert(!shown(ui.today.sign) && shown(ui.rule)); assert.equal(yellow(ui)[0].value, LEVELS[1].id); title({ level: dayCard, day: done(), up: true }); title(); assert(!shown(ui.today.sign) && shown(ui.rule)); assert.equal(yellow(ui).length, 1); assert.equal(about(ui.runs), about(put({ medal }).ui.runs)); assert(was.includes('Every level has three goals')); }
});

test('the briefing of the day has nothing to choose but who comes along; every other briefing has what it had', async () => {
  const p = put(), { ui } = p; goDown(p); for (const el of [ui.wild, ui.tastes, ui.trip, ui.warn, ui.goals]) assert(!shown(el), el.className); assert(shown(ui.today.card) && shown(ui.today.beside)); assert('day' in ui.sheets.brief.dataset); assert.match(about(ui.sheets.brief), new RegExp(`Dec 28.*Bramble Step.*Run of the day\\. ${GRADE[dayCard.grade]}`));
  const css = (await import('node:fs')).readFileSync(new URL('../js/ui.css', import.meta.url), 'utf8'); assert.match(css, /\.brief:is\(\[data-endless\], \[data-day\]\) \.mates \{ display: none; \}/, 'Ride together, and then alone on another mountain');
  const levels = real(LEVELS[1]); ui.brief({ level: levels, seed: 3, mountain: 'X', condition: 'dawn', conditions: [], plan }); assert(!shown(ui.today.card) && !shown(ui.today.beside) && shown(ui.goals)); assert(!('day' in ui.sheets.brief.dataset)); assert(!ui.levelCode.querySelector('.leaf')); assert.equal(ui.dropNote.data, 'Goals you reach stay ticked');
  p.ride(); assert(!shown(ui.today.card) && shown(ui.warn) && shown(ui.wild)); goDown(p); assert(shown(ui.today.card) && !shown(ui.goals));
});

test('the best of the day: one row is chosen or none, and pressing one says who it is', () => {
  const p = put(), { ui, asked } = p, rows = () => ui.today.rows.querySelectorAll('button'), on = () => rows().filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.value); goDown(p); assert.equal(rows().length, 10); assert(rows().every((b) => b.getAttribute('role') === 'radio')); assert.deepEqual(on(), ['r4']); assert.match(about(ui.today.beside), /Beside you: Pip's best run Ride alone/); assert.equal(ui.dropNote.data, '18,601 more and you pass Pip');
  rows()[1].click(); assert.deepEqual(asked.at(-1), ['beside', 'r2']); rows()[4].click(); assert.deepEqual(asked.at(-1), ['beside', 'me'], 'their own row is their own run'); assert.match(about(rows()[4]), /^5 You 27,400 2:31$/); assert.match(about(rows()[5]), /^6 Somebody/);
  ui.today.alone.click(); assert.deepEqual(asked.at(-1), ['beside', null]); goDown(p, done({ beside: { id: 'me' } })); assert.deepEqual(on(), ['me']); assert.match(about(ui.today.beside), /your own best run/);
  goDown(p, done({ beside: null })); assert.deepEqual(on(), []); assert.match(about(ui.today.beside), /nobody Take somebody/); ui.today.alone.click(); assert.deepEqual(asked.at(-1), ['beside', 'me'], 'the one from before');
  // Without anybody to go by, the one above; and without a run of their own, whoever took about as long as one should.
  const q = put(); goDown(q, done({ beside: null })); q.ui.today.alone.click(); assert.deepEqual(q.asked.at(-1), ['beside', 'r4']); const s = put(); goDown(s, state()); s.ui.today.alone.click(); assert.deepEqual(s.asked.at(-1), ['beside', 'r1']);
  // Somebody from further down than the list goes: it says where they are, and they come back after a run alone.
  const f = put(), foxy = { id: 'r13', place: 13, name: 'Foxy', total: 9000 }; goDown(f, state({ beside: foxy })); assert.match(about(f.ui.today.beside), /Beside you: Foxy's best run, 13th Ride alone/); goDown(f, state()); f.ui.today.alone.click(); assert.deepEqual(f.asked.at(-1), ['beside', 'r13']); goDown(f, state({ beside: { ...ten[1] } })); assert.match(about(f.ui.today.beside), /Beside you: Tom's best run Ride alone/);
  goDown(f, state({ board: { of: 0, rows: [] } })); assert(!shown(f.ui.today.beside), 'nobody is there to be taken along'); goDown(f, done({ beside: { id: 'me' } })); goDown(f, state({ n: N + 1 })); f.ui.today.alone.click(); assert.notEqual(f.asked.at(-1)[1], 'me', 'on the next day there is no run of their own yet');
  const gap = [1, 2, 40, 41].map((i) => row(i)); goDown(p, done({ board: { rows: gap } })); assert.deepEqual(ui.today.rows.children.map((li) => 'gap' in li.dataset), [false, false, true, false]);
});

test('no board, or nobody on it: it says why, and nobody is offered to ride with', () => {
  for (const [name, day] of Object.entries(STATES)) { const p = put(), said = about(goDown(p, { ...day, beside: null, mine: null }).today.card); assert.doesNotMatch(said, /undefined|null|NaN/, name); assert(shown(p.ui.today.rows) !== shown(p.ui.today.empty), name); assert.equal(shown(p.ui.today.beside), day.board.rows.some((r) => !r.you), name); assert(said.includes('The same tricks in half the time count double.'), name); }
  assert.match(about(goDown(put(), state({ board: { of: 0, rows: [] } })).today.card), /Nobody has been down it yet today\. +Yesterday it was .+, and the best was Ida with 48,900\./); assert.match(about(goDown(put(), done({ board: { state: 'off', why: 'full', rows: [] }, beside: { id: 'me' } })).today.beside), /your own best run/);
});

test('a name is what somebody typed and never more than text', () => {
  const evil = ['<img src=x onerror=alert(1)>', '\u202eajaM\u202c', 'WWWWWWWWWWWW', '&lt;b&gt;'], rows = evil.map((n, i) => row(i + 1, n)), seen = [], set = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'); Object.defineProperty(Element.prototype, 'innerHTML', { ...set, set(s) { seen.push(s); set.set.call(this, s); } });
  try { const p = put(), day = done({ board: { rows: [...rows, { ...ten[4] }] }, beside: rows[0] }), ui = goDown(p, day), said = about(ui.sheets.brief); assert(said.includes('WWWWWWWWWWWW') && said.includes('<img src=x') && said.includes('ajaM')); assert(!/[\u202a-\u202e]/.test(said), 'it turns the line around');
    const e = atEnd(ended({ above: rows[1], below: rows[0], board: { ...day.board, rows: [...rows, { ...ten[4], name: '<b>me' }] } })); assert(e.page().includes('<b>me') && !/[\u202a-\u202e]/.test(e.page())); assert(seen.length && !seen.some((s) => /<img|<b>|WWW|ajaM/.test(s)), 'written as markup'); } finally { Object.defineProperty(Element.prototype, 'innerHTML', set); }
});

test('news from the board changes what it says, and nothing else: no ring moves, nothing is thrown, and no other screen notices', () => {
  const p = put({ today: { level: dayCard, day: done({ board: { state: 'wait' } }), up: false } }), { ui } = p, thrown = []; const was = Element.prototype.animate; Element.prototype.animate = function (...a) { thrown.push(this); return was.apply(this, a); };
  try {
    const at = ui.runs.children[3]; at.focus(); const one = yellow(ui)[0]; ui.news(done()); assert.match(about(ui.today.sign), /You are 5th of 39 today/); assert(document.activeElement === at, 'the ring moved'); assert(yellow(ui).length === 1 && yellow(ui)[0] === one); assert.equal(thrown.length, 0);
    ui.news({ ...done(), n: N + 1, mine: { ...mine, place: 9 } }); assert.match(about(ui.today.sign), /5th/, 'news of another day');
    goDown(p, done({ board: { state: 'wait', rows: [] } })); thrown.length = 0; ui.today.alone.focus(); ui.news(done()); assert.match(about(ui.today.card), /Maja/); assert(document.activeElement === ui.today.alone, 'the ring moved'); assert.equal(thrown.length, 0); assert.match(ui.dropNote.data, /Pip/);
    const third = ui.today.rows.querySelectorAll('button')[2]; third.focus(); ui.news(done({ board: { rows: [row(1, 'New', { id: 'new' }), ...ten.slice(0, 9).map((r) => ({ ...r, place: r.place + 1 }))] } })); assert(document.activeElement === third, 'the ring stays with whom it was on'); assert.equal(third.value, 'r3'); assert.match(about(third), /^4 /);
    ui.news(done({ board: { rows: [ten[0]] } })); assert(document.activeElement === ui.dropIn, 'and goes back to the yellow one when they are gone');
    p.ride(); const before = written, page = about(p.ui.root); ui.news(done({ mine: { ...mine, place: 1 } })); assert.equal(written, before, 'in the middle of a run'); ui.brief({ level: real(LEVELS[1]), seed: 3, mountain: 'X', condition: 'dawn', conditions: [], plan }); const w2 = written; ui.news(done()); assert.equal(written, w2, 'on the briefing of a level'); assert(page);
    const e = atEnd(ended({ mine: { ...mine, place: null }, above: null, below: null, board: { state: 'wait', why: '', of: 0, rows: [] } })); assert.match(e.page(), /Looking where that puts you/); thrown.length = 0; e.ui.others.children[0].focus(); e.ui.deaf.clicks = 0; e.ui.news(ended()); assert.match(e.page(), /5th of 39 today/); assert.match(e.page(), /18,601 more and you pass Pip/); assert.doesNotMatch(e.page(), /Looking where/); assert(document.activeElement === e.ui.others.children[0], 'the ring moved'); assert.equal(thrown.length, 0);
    e.ui.news(state({ mine })); assert.match(e.page(), /5th of 39 today/, 'the state for the other screens is not one for here');
  } finally { Element.prototype.animate = was; }
});

test('at the bottom of the day: what it was worth, where that puts them, and what is missing', () => {
  const e = atEnd(ended()); for (const s of [/5th of 39 today/, /4th Pip 46,000 2:04/, /5th You 27,400 2:31/, /6th Somebody 44,000/, /24,500 points, 12% more for the speed/, /Your first today/, /18,601 more and you pass Pip/, /Bramble Step/]) assert.match(e.page(), s); assert.equal(about(e.ui.totalText), '27,400', 'the big number is the one that counts');
  assert(!shown(e.ui.sumAims) && !shown(e.ui.sumMedal)); assert.doesNotMatch(e.page(), /New mountain|goals|Copy|undefined|null/); assert(!shown(e.ui.today.late)); e.ui.onward.click(); assert.deepEqual(e.asked.at(-1), ['restart', 'results']); assert('fresh' in e.ui.today.near.children[1].dataset);
  e.show(ended({ run: { score: 20000, time: 170, total: 18400, percent: -8, fresh: false, was: 27400 } })); assert.match(e.page(), /20,000 points, 8% less for the time/); assert.match(e.page(), /Your best today is 27,400/); assert.match(e.page(), /5th You 27,400/); assert(!('fresh' in e.ui.today.near.children[1].dataset));
  e.show(ended({ mine: { ...mine, place: 1 }, above: null })); assert.match(e.page(), /Nobody was better today/); assert.equal(e.ui.today.near.children.length, 2); e.show(ended({ below: null })); assert.equal(e.ui.today.near.children.length, 2); e.show(ended({ mine: { ...mine, place: 1 }, above: null, below: null, board: { state: 'ok', why: '', of: 1, rows: [{ ...ten[4], place: 1 }] } })); assert.match(e.page(), /First one down today/);
  e.show(ended({ mine: { ...mine, place: 312 }, above: null, below: null, board: { state: 'ok', why: '', of: 640, rows: ten.slice(0, 4) } })); assert.match(e.page(), /About 312th of 640 today/); assert(!shown(e.ui.today.change), 'a name for somebody who is not on the board');
  for (const why of ['', 'none', 'down', 'full', 'old', 'over']) { e.show(ended({ mine: { ...mine, place: null }, above: null, below: null, board: { state: 'off', why, of: 0, rows: [] } })); assert(shown(e.ui.today.late) && about(e.ui.today.late).length > 20, why); assert(!shown(e.ui.today.near) && !shown(e.ui.today.change)); assert.match(e.page(), /Run of the day, 28 December/); }
});

test('the day turned on the way down: it still counted, and the yellow button goes to the new mountain', () => {
  const e = atEnd(ended({ turned: true })); assert.match(e.page(), /The day turned while you were riding\. It still counted\./); assert.match(e.page(), /5th of 39 on 28 December/); assert.match(e.page(), /Today's mountain/); assert(!shown(e.ui.today.change)); e.ui.onward.click(); assert.deepEqual(e.asked.at(-1), ['level', 'day']);
  e.show(ended({ turned: true, mine: { ...mine, place: null }, above: null, below: null, board: { state: 'off', why: 'over', of: 0, rows: [] } })); assert.match(e.page(), /The board had closed\./);
  const l = atEnd(ended()); l.ui.news(ended({ turned: true })); assert.match(l.page(), /The day has turned\. It still counted\./, 'it did not turn while they were riding'); assert.match(l.page(), /Today's mountain/);
});

test('under what name: the field takes Enter for itself, no name is an answer too, and typing is not interrupted', () => {
  const e = atEnd(ended({ ask: 'Frosty Otter' })), { ui, asked } = e, { today } = ui, [put, none] = today.asking.querySelectorAll('button'); assert(shown(today.asking) && !shown(today.change)); assert.match(e.page(), /You are on the board\. Under what name\? Everybody can read it\./); assert.equal(today.name.value, 'Frosty Otter'); assert(document.activeElement !== today.name, 'Enter should ride again until they go to the field');
  const l = atEnd(ended()); l.ui.onward.focus(); l.ui.news(ended({ ask: 'Frosty Otter' })); assert(shown(l.ui.today.asking)); assert(document.activeElement === l.ui.onward, 'a question nobody asked for takes the keys away');
  today.name.value = '  Ida\u202e '; ui.news(ended({ ask: 'Frosty Otter', mine: { ...mine, place: 6 } })); assert.equal(today.name.value, '  Ida\u202e ', 'typed over'); const n = asked.length; today.name.focus(); press(ui, 'confirm'); assert.deepEqual(asked.slice(n), [['sign', 'Ida']], 'Enter in the field');
  const m = asked.length; today.name.fire('keydown', { key: 'Enter', code: 'Enter' }); assert.equal(asked.length, m, 'a real key comes by way of the menu, and only once'); today.name.fire('keydown', { key: 'Enter', code: '' }); assert.deepEqual(asked.slice(m), [['sign', 'Ida']], 'the keyboard on the glass'); put.click(); assert.deepEqual(asked.at(-1), ['sign', 'Ida']); none.click(); assert.deepEqual(asked.at(-1), ['sign', '']);
  today.name.focus(); press(ui, 'back'); assert(document.activeElement === ui.onward, 'the ring moved'); assert.notEqual(asked.at(-1)[0], 'quit', 'out of the field and not out of the results');
  ui.news(ended({ ask: 'Frosty Otter', refused: true })); assert.match(e.page(), /The board would rather not have that one\. Another\?/); today.name.focus(); ui.news(ended({ board: { ...ended().board, rows: ten.map((r) => (r.you ? { ...r, name: 'Ida' } : r)) } })); assert(!shown(today.asking)); assert(document.activeElement === ui.onward, 'the field went, and the ring with it'); assert.match(about(today.near), /5th Ida/);
  assert.equal(about(today.change), 'Change name'); today.change.click(); assert.deepEqual(asked.at(-1), ['rename']); ui.news(ended({ ask: 'Ida' })); assert(document.activeElement === today.name, 'the ring moved'); assert.equal(today.name.value, 'Ida'); ui.news(ended()); assert.equal(about(today.change), 'Add a name');
});

test('whoever has the page read to them hears where that puts them, and that a name was refused', () => {
  const e = atEnd(ended({ mine: { ...mine, place: null }, above: null, below: null, board: { state: 'wait', why: '', of: 0, rows: [] } })), { today } = e.ui; assert.equal(today.aloud.getAttribute('role'), 'status'); assert.equal(about(today.aloud), ''); e.ui.news(ended({ ask: 'Frosty Otter' })); assert(shown(today.aloud)); assert.equal(about(today.aloud), '5th of 39 today');
  assert.equal(today.why.getAttribute('role'), 'status'); assert.equal(today.name.getAttribute('aria-describedby'), today.why.id || today.why.getAttribute('id')); let n = written; const [was] = today.why.childNodes; e.ui.news(ended({ ask: 'Frosty Otter' })); assert(today.why.childNodes[0] === was, 'said again although nothing has changed'); assert(written > n);
  e.ui.news(ended({ ask: 'Frosty Otter', refused: true })); assert.match(about(today.why), /rather not have that one/); const [said] = today.aloud.childNodes; e.ui.news(ended({ mine: { ...mine, place: null }, board: { state: 'wait', rows: [] } })); e.ui.news(ended()); assert(today.aloud.childNodes[0] === said, 'the same place is not read twice');
  e.ui.results({ ...result }, { best: 0, isNew: false, photo: null, next: null, level: dayCard, goals: [], medal: null, won: [], day: ended({ mine: { ...mine, place: null }, board: { state: 'wait', rows: [] } }) }); assert.equal(about(today.aloud), '', 'the place of the run before');
});

test('at the bottom: a run that was too long, a name that is still to go up, and one that was taken off', () => {
  const nowhere = { mine: null, above: null, below: null }, long = { score: 98000, time: 505, total: 23287, percent: -76, fresh: false, was: 0, long: true }, e = atEnd(ended({ ...nowhere, run: long })); assert.match(e.page(), /23,287/); assert.match(e.page(), /Too long to count/); assert.match(e.page(), /Only runs of up to eight minutes count\./); assert.doesNotMatch(e.page(), /Looking|undefined|null/); assert(!shown(e.ui.today.near));
  e.show(ended({ run: { ...long, was: 27400 } })); assert.match(e.page(), /Your best today is 27,400/); assert.match(e.page(), /5th You 27,400/); assert.match(e.page(), /Only runs of up to eight minutes count\./);
  e.show(ended({ board: { ...ended().board, why: 'name' } })); assert.match(e.page(), /Your name goes up the next time/); assert(shown(e.ui.today.change), 'or they try it again'); e.show(ended({ board: { ...ended().board, why: 'hushed' } })); assert.match(e.page(), /The board shows no name for you today\./); assert(!shown(e.ui.today.change) && !shown(e.ui.today.asking), 'no other name would be taken'); assert.match(e.page(), /5th You 27,400/);
});

test('what only the sheet of styles decides: which boards give way on a small page', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../js/ui.css', import.meta.url), 'utf8'), has = (s, why) => assert(css.includes(s), why); has('.placed:has(> .small:not([hidden])):has(~ .prize:not([hidden])) .near-me li:not([data-you]) { display: none; }', 'a sentence and a prize together leave no room for the others');
  has('.run.finger:not(.day) .about', 'on its side the yellow sign says that it is the run of the day'); has('.brief:not([data-day]):has(.goals:not([data-same]))', 'on a small phone the plate says so as well'); has('.today:has(.list[data-more]) > p:first-child > :last-child::after', 'a mark that the list goes on'); has('.placed:has(.naming:not([hidden])) ~ .prize { display: none; }', 'the question and the prize would push the last buttons off the page'); has('.placed:has(> .small:not([hidden])):has(.naming:not([hidden])) .near-me li:not([data-you]) { display: none; }', 'and so would the question with a word about the day that turned'); has('[data-touch] .list { --row: 34px; }', 'three rows on a small phone, not two'); has('.placed, .near-me { display: grid; grid-template-columns: minmax(0, 1fr);', 'a wide name makes the board wider than the page');
});

test('the results of every other level know nothing of the day', () => {
  const e = atEnd(ended({ ask: 'Frosty Otter' })), { ui } = e, level = real(LEVELS[1]); ui.ride(plan, { level, goals: [] }); ui.results({ ...result }, { best: 41200, isNew: false, photo: null, next: null, level, goals: level.goals, medal: null, won: [] });
  assert(!shown(ui.today.place) && shown(ui.sumAims) && shown(ui.sumMedal)); assert.equal(about(ui.totalText), '24,500'); assert(!shown(ui.made)); assert(!ui.sumCode.querySelector('.leaf')); assert.doesNotMatch(about(ui.resultsEl.children[0]).replace(about(ui.today.place), '') + about(ui.tally) + about(ui.others), /today|Change name|for the speed/); const was = e.page(); ui.news(ended({ mine: { ...mine, place: 1 } })); assert.equal(e.page(), was);
});

test('what was pressed while it still loaded does nothing on the title', async () => {
  const p = put(), { ui, asked } = p, was = globalThis.requestAnimationFrame, frames = []; globalThis.requestAnimationFrame = (f) => frames.push(f);
  try {
    ui.loading(0.5, 'Growing trees'); p.title(); const early = performance.now(), n = asked.length; ui.first.focus(); ui._nav('confirm'); assert.equal(asked.length, n, 'before anybody has seen it');
    for (let i = 0; i < 2; i++) frames.splice(0).forEach((f) => f()); ui._nav('confirm', early); assert.equal(asked.length, n, 'heard late'); ui._nav('confirm', performance.now() + 100); assert.equal(asked.length, n, 'half a second is for the eye');
    ui._nav('confirm', performance.now() + 600); assert(asked.length > n, 'and then it works');
  } finally { globalThis.requestAnimationFrame = was; }
});
