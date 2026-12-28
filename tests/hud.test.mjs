// What the signs say on the run with the avalanche, and when: on a page of straw that knows just enough to put them up. How they look is for tools/flow.mjs and dev/hud.html.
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
  focus() {} blur() {} click() { this.onclick?.({ target: this, preventDefault() {}, stopPropagation() {} }); } scrollIntoView() {} scrollTo() {} scrollBy() {} setPointerCapture() {} releasePointerCapture() {} hasPointerCapture() { return false; }
  getBoundingClientRect() { return this.box || { left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20 }; } getClientRects() { return this.hidden ? [] : [this.getBoundingClientRect()]; }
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
function put({ device = 'keyboard', far = 0, w = 1280, h = 720 } = {}) {
  const root = new Element('div'), bus = new Bus(), input = new Input(root), asked = []; root.clientWidth = w; root.clientHeight = h; input.device = device;
  const ui = new UI(root, bus, input); ui.onAction((...a) => asked.push(a));
  const avalanche = card(AVALANCHE, { far, best: far && 61250, leg }), endless = card(ENDLESS, { leg }), levels = LEVELS.map((l) => card(l)), R = blankState(); R.slide = noSlide(); R.mode = 'ground';
  ui.title({ levels, level: LEVELS[1].id, settings: { quality: 'auto', music: 0.6, effects: 0.8, muted: false }, endless, avalanche });
  const ride = () => { ui.brief({ level: avalanche, seed: leg.seed, mountain: 'The Weathercock', condition: 'dawn', conditions: [], plan, leg }); ui.ride(plan, { level: avalanche, goals: [], trip: { far: 5230, n: 3 } }); };
  return { ui, bus, input, asked, avalanche, R, ride, hud: ui.rideHud, tick: (n = 1) => { for (let i = 0; i < n; i++) ui.update(R, DT); }, wall: (gap) => { Object.assign(R.slide, { on: 1, gap, d: R.d - gap }); } };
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
  const old = hud.eaten[0]; ui.further(plan, { name: 'The Anvil', n: 4 }); assert(hud.eaten[0] !== old); R.d = 40; wall(60); tick(2); assert(at() < 0.01, 'the front is still on the mountain before'); assert.match(about(ui.news), /Mountain 4: The Anvil/);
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
