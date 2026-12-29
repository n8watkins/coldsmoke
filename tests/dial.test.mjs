// The radio in the hands of the player: the keys for it, the pad, the page, and the board under a thumb. How it sounds is in radio.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- As much of a browser as that takes ----------------------------------------------------------------------------------------------------------
let now = 1000; performance.now = () => now;
const heard = {}, listen = (name, fn) => { (heard[name] ||= []).push(fn); }, say = (name, e = {}) => { for (const fn of heard[name] || []) fn({ preventDefault() {}, ...e }); };
class El {
  constructor(tag) { Object.assign(this, { tag, kids: [], dataset: {}, attr: {}, on: {}, style: { setProperty() {} }, className: '', hidden: false, disabled: false, value: '', type: '', onclick: null, oninput: null, onchange: null, onscroll: null, text: '' }); }
  get children() { return this.kids; } get firstChild() { return this.kids[0]; }
  get textContent() { return this.text + this.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); } set textContent(t) { this.kids = []; this.text = String(t); }
  append(...kids) { for (const k of kids) { if (k instanceof El) { k.remove(); k.up = this; } this.kids.push(k); } }
  remove() { if (this.up) this.up.kids = this.up.kids.filter((k) => k !== this); this.up = null; }
  setAttribute(k, v) { this.attr[k] = String(v); } getAttribute(k) { return this.attr[k] ?? null; } removeAttribute(k) { delete this.attr[k]; }
  *all() { for (const k of this.kids) if (k instanceof El) { yield k; yield* k.all(); } }
  querySelector(s) { return s.startsWith('[') ? [...this.all()].find((e) => s.slice(1, -1) in e.attr) : (this.found ||= new El('g')); }
  closest(s) { for (let e = this; e; e = e.up) if (e.className.split(' ').includes(s.slice(1))) return e; return null; }
  addEventListener(name, fn) { (this.on[name] ||= []).push(fn); }
  getClientRects() { return []; } getBoundingClientRect() { return { left: 0, top: 0, width: 440, height: 190 }; }
  animate() { const a = { cancel() {}, finish() { a.onfinish?.(); }, onfinish: null }; (this.runs ||= []).push(a); return a; } getAnimations() { return this.runs || []; }
  scrollTo() {} click() { this.onclick?.({ currentTarget: this }); }
}
Object.assign(globalThis, {
  Node: El, addEventListener: listen, matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame: (fn) => { heard.frame = [fn]; },
  document: { hidden: false, activeElement: null, addEventListener() {}, hasFocus: () => true, createElement: (tag) => (tag === 'template' ? { content: { firstChild: new El('svg') } } : new El(tag)) },
});
const pads = []; navigator.getGamepads = () => pads;
const { Input } = await import('../js/input.js'), { Dial } = await import('../js/dial.js'), { Game } = await import('../js/game.js'), { STATIONS, songsOf, stationOf, songLine } = await import('../js/stations.js');
const press = (code, more) => say('keydown', { code, key: code, shiftKey: false, ...more });

// ---- Keys and a pad --------------------------------------------------------------------------------------------------------------------------------
const hands = () => { for (const k in heard) delete heard[k]; const input = new Input({ addEventListener() {} }), asked = []; input.onRadio = (what) => asked.push(what); return { input, asked }; };

test('N is the next song and T the next station, whatever the game is busy with', () => {
  const { input, asked } = hands(), menu = []; press('KeyN'); press('KeyT'); assert.deepEqual(asked, ['song', 'station'], 'on the ride, at once'); assert.equal(input.poll().pressed.size, 0);
  input.menu = (cmd) => menu.push(cmd); press('KeyT'); press('KeyN'); assert.deepEqual(asked.splice(0), ['song', 'station', 'station', 'song'], 'and in a menu'); assert.deepEqual(menu, []);
  press('KeyN', { repeat: true }); press('KeyT', { ctrlKey: true }); press('KeyN', { metaKey: true }); assert.deepEqual(asked, [], 'once for each press, and never in the place of the browser');
  document.activeElement = { type: 'text' }; press('KeyN'); press('KeyT'); assert.deepEqual(asked, [], 'there may be both in a name'); document.activeElement = null;
});

test('a pad: the right stick pressed is the next station, held it is the next song', () => {
  for (const where of ['ride', 'menu']) {
    const { input, asked } = hands(), menu = [], pad = { connected: true, timestamp: 1, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; pads[0] = pad; say('gamepadconnected');
    if (where === 'menu') input.menu = (cmd) => menu.push(cmd); let slow = 16; const look = () => { now += slow; if (where === 'menu') { const [fn] = heard.frame; fn(); } else input.poll(); };
    const hold = (ms) => { pad.buttons[11].pressed = true; for (const end = now + ms; now < end;) look(); const then = [...asked]; pad.buttons[11].pressed = false; look(); look(); return then; };
    assert.deepEqual(hold(120), [], `${where}: it waits to see which of the two it will be`); assert.deepEqual(asked.splice(0), ['station']);
    assert.deepEqual(hold(900), ['song'], `${where}: without letting go`); assert.deepEqual(asked.splice(0), ['song'], 'and letting go is not a second wish'); assert.deepEqual(menu, []);
    slow = 300; pad.buttons[11].pressed = true; look(); look(); pad.buttons[11].pressed = false; look(); assert.deepEqual(asked.splice(0), ['song'], 'held for half a second is held, even if the picture comes only three times a second');
    pad.buttons[11].pressed = true; look(); pad.buttons[11].pressed = false; look(); assert.deepEqual(asked.splice(0), ['station'], 'and a tap is a tap'); slow = 16;
    pad.buttons[11].pressed = true; look(); pads.length = 0; say('gamepaddisconnected'); pads[0] = { ...pad, buttons: pad.buttons.map(() => ({ pressed: false, value: 0 })) }; say('gamepadconnected'); look(); assert.deepEqual(asked, [], 'a pad that went to sleep wants nothing'); pads.length = 0;
  }
});

test('what the keys ask for gets to the sound', () => {
  const did = [], game = { audio: { unlock() { did.push('unlock'); }, skip: (by) => did.push(['skip', by]), tune: (id) => did.push(['tune', id]) }, ui: { sound() {}, dial: { next: () => 'bolts' } }, radio: Game.prototype.radio };
  game.radio('song'); game.radio('station'); assert.deepEqual(did, ['unlock', ['skip', 1], 'unlock', ['tune', 'bolts']]); game.stopped = true; game.radio('song'); assert.equal(did.length, 4);
});

// ---- The page and the boards ------------------------------------------------------------------------------------------------------------------------
function interface_(form = 'wide') {
  const asked = [], ui = { form, width: 1280, height: 720, unit: 1, menu: 1, room: 400, screen: 'title', aside: 'radio', settings: { music: 0.7, effects: 0.8 }, root: new El('div'), sign: new El('div'), rideHud: { signed: 0, cleared: 0, unsign() { asked.push(['unsign']); }, clear() { this.cleared++; } }, letters: { paint: (el, text) => { el.textContent = text; } },
    fn: (name, value) => asked.push([name, value]), sound() {}, column: () => 440, _scrolls: () => false, _return() {}, _radio() {}, setSettings(s) { Object.assign(this.settings, s); } };
  const dial = ui.dial = new Dial(ui), mark = (tag, cls, text) => new El(tag); dial.page.sheet({ mark, go: () => new El('button') }); dial.write(); return { ui, dial, page: dial.page, asked };
}
const on = (page) => [page.freq, page.from, page.title, page.more].map((e) => e.textContent);

test('everything there is to hear is on the page, and a tap asks for it', () => {
  const { dial, page, asked } = interface_(); assert.deepEqual([...page.tunes.keys()], songsOf('all').map((s) => s.id)); assert.deepEqual([...page.senders.keys()].sort(), dial.stations.map((s) => s.id).sort());
  for (const { id } of songsOf('all')) assert.equal(page.tunes.get(id).textContent, songLine(id).title);
  for (const [id, el] of page.senders) assert.deepEqual([el.up.className, el.up.getAttribute('data-station')], ['card', id], 'a station may be called anything, also like something else on the page');
  dial.turn('all', 'front'); page.tunes.get('front').click(); page.senders.get('all').click(); assert.deepEqual(asked, [], 'what is on is left alone');
  page.tunes.get('bolts').click(); assert.deepEqual(asked.pop(), ['song', { song: 'bolts', station: 'all' }], 'one song of the mix, and then on with the mix');
  dial.turn('thaw', 'thaw'); page.tunes.get('bolts').click(); assert.deepEqual(asked.pop(), ['song', { song: 'bolts', station: 'bolts' }], 'the dial goes where the song is'); page.senders.get('groomer').click(); assert.deepEqual(asked.pop(), ['station', 'groomer']);
  page.on.click(); page.back.click(); page.mix.click(); assert.deepEqual(asked, [['skip', 1], ['skip', -1], ['shuffle', true]]);
});

test('the set says what is on, where it comes from, and what can be done about it', () => {
  const { dial, page } = interface_(); dial.turn('all', 'thaw'); assert.deepEqual(on(page), [stationOf('thaw').freq, 'Slow Thaw', songLine('thaw').title, 'All Lifts Open']); assert.equal(page.tunes.get('thaw').getAttribute('aria-current'), 'true'); assert.equal(page.senders.get('all').getAttribute('aria-pressed'), 'true');
  assert.deepEqual([page.on.disabled, page.mix.disabled, page.mix.textContent], [false, true, 'Shuffled'], 'the mix is shuffled as it is'); dial.turn('bolts', 'bolts'); assert.deepEqual([on(page)[3], page.mix.disabled, page.mix.textContent], ['', false, 'Shuffle']);
  assert.equal(page.tunes.get('thaw').getAttribute('aria-current'), null); assert.ok(page.tunes.get('bolts').kids.includes(page.bars), 'the bars dance beside the one that plays');
  dial.turn('none'); assert.deepEqual(on(page).slice(0, 3), ['Off', 'Just the mountain', 'Just the mountain']); assert.deepEqual([page.on.disabled, page.back.disabled, page.mix.disabled], [false, true, true], 'where there is no music the next song is the first'); assert.ok(!page.bars.up);
  dial.turn('own', 'own'); assert.ok(page.on.disabled, 'nothing on the shelf yet'); dial.stock(3); dial.turn('own', 'own'); dial.write('My tune'); assert.equal(on(page)[2], 'My tune'); assert.ok(!page.on.disabled);
});

test('whoever cannot see the picture on the button hears that it is the radio', () => {
  const { dial } = interface_(), said = () => [dial.door, dial.corner.firstChild].map((e) => e.getAttribute('aria-label')); dial.turn('all', 'thaw'); assert.deepEqual(said(), Array(2).fill(`Radio: ${songLine('thaw').title}, All Lifts Open`));
  dial.turn('none'); for (const words of said()) assert.match(words, /^Radio: Just the mountain, (?!Just the mountain)./);
});

test('the key for the next station goes all the way round, and past the shelf while it is empty', () => {
  const { dial } = interface_(), round = () => { const seen = []; dial.turn('all'); do { seen.push(dial.id); dial.turn(dial.next()); } while (dial.id !== 'all' && seen.length < 99); return seen; };
  assert.deepEqual(round(), STATIONS.map((s) => s.id).filter((id) => id !== 'own')); if (dial.stations.some((s) => s.id === 'own')) { dial.stock(2); assert.deepEqual(round(), STATIONS.map((s) => s.id)); }
});

test('the board under a thumb: up with a tap, stays while it is used, and goes by itself, with a tap or with the ride', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { ui, dial, asked } = interface_('tall'), [song, station] = dial.knobs.kids, touch = (el) => { for (const fn of el.on.pointerdown) fn({ pointerType: 'touch', preventDefault() {} }); }; ui.screen = 'ride'; ui.aside = null;
  assert.ok(dial.knobs.hidden); touch(dial.button); assert.ok(!dial.knobs.hidden); t.mock.timers.tick(4000); assert.equal(ui.rideHud.cleared, 1, 'the names of the tricks make way for it, and a prize for them'); touch(song); t.mock.timers.tick(4000); touch(station); assert.ok(!dial.knobs.hidden, 'somebody is still choosing'); assert.deepEqual(asked, [['skip', 1], ['station', dial.next()]]);
  dial.show(true); assert.ok(!('told' in ui.root.dataset), 'it names the song itself, so the other board stays away'); t.mock.timers.tick(4600); assert.ok(dial.knobs.hidden); touch(dial.button); touch(dial.button); assert.ok(dial.knobs.hidden); touch(dial.button); dial.fold(); assert.ok(dial.knobs.hidden); t.mock.timers.tick(9000);
});

test('the board of a song that begins: not where the page says it already, and in turns with the sign of a new part of the run', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { ui, dial, asked } = interface_(), up = () => (dial.board.firstChild.runs || []).length;
  dial.show(); ui.aside = 'settings'; dial.show(); assert.equal(up(), 0); ui.aside = null; ui.screen = 'ride'; dial.show(false); assert.equal(up(), 1);
  ui.rideHud.signed = now + 1500; dial.show(false); assert.equal(up(), 1, 'a song that begins by itself lets the sign have its say'); ui.rideHud.signed = 0; t.mock.timers.tick(1800); assert.equal(up(), 2, 'and is named after it');
  ui.rideHud.signed = now + 1500; dial.show(true); assert.equal(up(), 3, 'whoever has pressed something wants to know at once'); assert.deepEqual(asked, [['unsign']]);
  const at = (screen, form) => { Object.assign(ui, { screen, form }); dial.show(true); return ['beside', 'low'].filter((k) => k in dial.board.dataset).join(); }; ui.rideHud.signed = 0;
  assert.equal(at('ride', 'wide'), ''); assert.equal(at('title', 'wide'), 'beside'); assert.equal(at('results', 'wide'), 'beside,low', 'after a run the points stand where it would be'); assert.equal(at('results', 'tall'), 'beside');
  for (const form of ['tall', 'pane']) assert.equal(at('results', form), 'beside', 'where the page stands on its foot the buttons are down there');
  const short = (form, asks) => { ui.today = { asking: { getClientRects: () => (asks ? [1] : []) } }; Object.assign(ui, { screen: 'results', form }); const n = up(); dial.show(false); return up() - n; };
  assert.deepEqual([short('short', false), short('short', true), short('wide', true)], [1, 0, 1], 'a low page that asks for a name has no corner left'); assert.equal(at('hall', 'short'), 'beside'); assert.ok('hall' in dial.board.dataset, 'in a room it hangs lower, below the level'); at('title', 'wide'); assert.ok(!('hall' in dial.board.dataset));
  ui.screen = 'ride'; const n = up(); dial.turn('none', 'none'); dial.show(true); assert.equal(up(), n + 1); dial.show(false); assert.equal(up(), n + 1, 'no music is no news');
});
