// What is printed on the player's own keys. The game goes by where a key is, so on a German or a French keyboard the screens have to
// name another letter for it.
import test from 'node:test';
import assert from 'node:assert/strict';

const heard = {}, listen = (name, fn) => { (heard[name] ||= []).push(fn); };
let clock = 0, frame = null; const page = { language: 'en-US' };
Object.assign(globalThis, { matchMedia: () => ({ matches: false }), addEventListener: listen, requestAnimationFrame(fn) { frame = fn; }, document: { hidden: false, addEventListener() {}, hasFocus: () => true, activeElement: null } });
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [], get language() { return page.language; }, get keyboard() { return page.keyboard; } }, configurable: true });
const { Input } = await import('../js/input.js');

const WHERE = { // letter on the key -> where that key is
  english: {}, german: { Z: 'KeyY', Y: 'KeyZ' }, french: { Q: 'KeyA', A: 'KeyQ', W: 'KeyZ', Z: 'KeyW', M: 'Semicolon' },
};
function player(language, keyboard) {
  for (const k in heard) delete heard[k];
  page.language = language; page.keyboard = undefined; const input = new Input({ addEventListener() {} }), code = (letter) => WHERE[keyboard][letter] || `Key${letter}`;
  const event = (type, letter) => { for (const fn of heard[type]) fn({ type, code: code(letter), key: letter.toLowerCase(), preventDefault() {}, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false }); };
  // Hold the key with this letter on it for a moment, and say what the rider does.
  const hold = (letter) => { const wait = () => { for (let i = 0; i < 8; i++) { clock += 40; input.poll(); } }; event('keydown', letter); wait(); const { grab, steer, pitch } = input.out; event('keyup', letter); wait(); return grab || (steer < -0.5 ? 'left' : steer > 0.5 ? 'right' : pitch > 0.5 ? 'up' : pitch < -0.5 ? 'down' : null); };
  return { input, hold };
}
const DOES = { Z: 'indy', X: 'melon', C: 'mute', V: 'tail', J: 'indy', K: 'melon', L: 'mute', I: 'tail', W: 'up', A: 'left', S: 'down', D: 'right' };

test('whatever letter the screens name, the key that has it does what they say', () => {
  for (const [language, keyboard] of [['en-US', 'english'], ['de-DE', 'german'], ['cs', 'german'], ['fr-FR', 'french'], ['fr-CA', 'english'], ['fr-CH', 'german']]) {
    const { input, hold } = player(language, keyboard);
    for (const letter in DOES) assert.equal(hold(input.printed(letter)), DOES[letter], `${language}: the screens say ${input.printed(letter)} for ${DOES[letter]}`);
  }
});
test('a wrong guess is put right by the first key that shows it', () => {
  for (const [language, keyboard, first, says] of [['en-US', 'german', 'Z', 'Y'], ['en-GB', 'french', 'Z', 'W'], ['fr-FR', 'english', 'A', 'Z'], ['de-DE', 'english', 'Z', 'Z']]) {
    const { input, hold } = player(language, keyboard); let told = 0; input.onDevice = () => { told++; };
    hold(first); assert.equal(input.printed('Z'), says, `${language}, but the keyboard is ${keyboard}`); assert.ok(told > 0, 'the screens are written again');
    for (const letter in DOES) assert.equal(hold(input.printed(letter)), DOES[letter]);
  }
});
test('a browser that knows the keyboard is believed, and other alphabets keep the letters everybody knows', async () => {
  const { input } = player('en-US', 'english'); assert.equal(input.printed('Z'), 'Z');
  page.keyboard = { getLayoutMap: async () => new Map([['KeyQ', 'a'], ['KeyA', 'q'], ['KeyW', 'z'], ['KeyZ', 'w'], ['KeyM', ',']]) };
  const known = new Input({ addEventListener() {} }); await new Promise((r) => setTimeout(r)); assert.deepEqual(['Q', 'W', 'Z', 'M', 'X'].map((l) => known.printed(l)), ['A', 'Z', 'W', ',', 'X']);
  const { input: russian } = player('ru-RU', 'english'); for (const fn of heard.keydown) fn({ code: 'KeyZ', key: 'я', preventDefault() {} }); assert.equal(russian.printed('Z'), 'Z');
});

test('keyboards for other alphabets have signs in places of their own, which say nothing about the letters', () => {
  for (const [language, keys] of [['he', { KeyW: "'", KeyQ: '/', KeyZ: '\u05d6' }], ['el', { KeyQ: ';', KeyW: '\u03c2' }], ['bg', { KeyQ: ',', KeyW: '\u0443' }]]) {
    const { input } = player(language, 'english'); for (const code in keys) for (const fn of heard.keydown) fn({ code, key: keys[code], preventDefault() {} });
    for (const letter of 'QWEASDZXC') assert.equal(input.printed(letter), letter, `${language}: ${letter}`);
  }
  const { input: dvorak } = player('en-US', 'english'); for (const [code, key] of [['KeyS', 'o'], ['KeyQ', "'"], ['KeyW', ',']]) for (const fn of heard.keydown) fn({ code, key, preventDefault() {} });
  assert.deepEqual(['S', 'Q', 'W'].map((l) => dvorak.printed(l)), ['O', "'", ',']); // once a letter has shown that it is another keyboard, they do
});

test('the other stick looks back, and a trigger at rest on a pad that the browser does not know does not', () => {
  const { input } = player('en-US', 'english'), buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), back = (mapping, axes) => { navigator.getGamepads = () => [{ connected: true, mapping, index: 0, buttons, axes, timestamp: clock }]; for (const fn of heard.gamepadconnected) fn({}); clock += 40; return !!input.poll().back; };
  try { assert(back('standard', [0, 0, 0, 1]) && back('standard', [0, 0, -1, 0])); assert(!back('standard', [0, 0, 0, 0])); for (const axes of [[0, 0, -1, 0, 0, -1], [0, 0, 0, -1, -1, 0]]) assert(!back('', axes), `${axes}`); } finally { navigator.getGamepads = () => []; }
});
test('the key for talking: down and up once, in a menu as well, not while somebody writes, and never left down', () => {
  const { input } = player('en-US', 'english'), said = [], fire = (type, more) => { for (const fn of heard[type]) fn({ type, preventDefault() {}, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, ...more }); }, b = { code: 'KeyB', key: 'b' }, was = () => said.splice(0);
  input.onTalk = (down) => said.push(down); fire('keydown', b); fire('keydown', { ...b, repeat: true }); assert.deepEqual(was(), [true]); fire('keyup', b); assert.deepEqual(was(), [false]);
  input.menu = () => {}; fire('keydown', b); input.menu = null; assert.deepEqual(was(), [true], 'it stays down when a menu closes'); fire('blur', {}); assert.deepEqual(was(), [false], 'who looks at another page has let go of it'); fire('keyup', b); assert.deepEqual(was(), []);
  document.activeElement = { type: 'text' }; fire('keydown', b); document.activeElement = null; assert.deepEqual(was(), []);
  // The menu of the browser takes the keyup for itself, and no blur comes. A long press of a finger brings up none that takes a key, and must not let go of the others.
  const left = { code: 'ArrowLeft', key: 'ArrowLeft' }, steers = () => { clock += 40; return input.poll().steer < 0; }; for (const [touch, own, lets] of [[false, false, true], [false, true, false], [true, false, false]]) {
    input.device = 'keyboard'; fire('keydown', b); fire('keydown', left); was(); assert(steers()); if (touch) input.device = 'touch'; fire('contextmenu', { defaultPrevented: own }); assert.deepEqual(was(), lets ? [false] : [], lets ? 'the menu is up, and nobody will hear of the key again' : 'there is no such menu'); assert.equal(steers(), !lets); for (const k of [b, left]) fire('keyup', k); was();
  }
  input.device = 'keyboard';
  const pad = (down) => { const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 6 && down, value: i === 6 && down ? 1 : 0 })); navigator.getGamepads = () => [{ connected: true, mapping: 'standard', index: 0, buttons, axes: [0, 0, 0, 0], timestamp: clock }]; for (const fn of heard.gamepadconnected) fn({}); clock += 40; if (input.menu) { const f = frame; frame = null; f(); } else input.poll(); };
  try { pad(true); assert.deepEqual(was(), [true], 'the left trigger does the same'); fire('keydown', b); pad(false); assert.deepEqual(was(), [], 'the key still holds it'); fire('keyup', b); assert.deepEqual(was(), [false]);
    for (const menu of [null, () => {}]) { input.menu = menu; document.hasFocus = () => false; pad(true); assert.deepEqual(was(), [], 'the trigger is pulled in another game, in another window'); document.hasFocus = () => true; pad(true); assert.deepEqual(was(), [], 'and is still down when they come back to this one: it has to come up first'); pad(false); pad(true); pad(false); assert.deepEqual(was(), [true, false]);
      pad(true); fire('blur', {}); assert.deepEqual(was(), [true, false]); pad(true); assert.deepEqual(was(), [], 'it was down when they left, and still is'); pad(false); pad(true); pad(false); assert.deepEqual(was(), [true, false]); }
  } finally { navigator.getGamepads = () => []; document.hasFocus = () => true; input.menu = null; }
  input.hush(); assert.deepEqual(was(), [false], 'whatever it is that holds the microphone open: a button on the page may be it');
  let at = 0; input.onTalk = (down, when) => { at = when; }; fire('keydown', { ...b, timeStamp: 1234 }); assert.equal(at, 1234, 'and when it was pressed, which may be a while ago on a busy page');
});

test('whoever lets go of the button to talk with has let go of it, wherever the button is by then', async () => {
  const said = [], heard = {}, { addEventListener } = document; document.addEventListener = (type, fn, first) => { assert(first, 'before anybody else'); heard[type] = fn; };
  try {
    const { Talk } = await import('../js/talk.js'), ui = { sound() {}, fn: (_, [what, value]) => said.push(what === 'press' ? value[0] : what), note() {}, input: { device: 'touch' } }, talk = new Talk(ui), was = () => said.splice(0);
    const on = {}, el = talk.holds({ addEventListener: (type, fn) => { on[type] = fn; }, setPointerCapture() {} }), down = (pointerId, more) => on.pointerdown({ pointerId, button: 0, timeStamp: 1000, ...more }), page = (type, pointerId) => heard[type]({ type, pointerId, timeStamp: 2000 });
    down(3); assert.deepEqual(was(), [], 'no voices, nothing to hold'); talk.v = { on: true, how: 'push', mic: 'on' }; down(3, { button: 2 }); assert.deepEqual(was(), []);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) { down(3); assert.deepEqual(was(), [true]); page('pointerup', 4); assert.deepEqual(was(), [], 'another finger'); page(type, 3); assert.deepEqual(was(), [false], type); page(type, 3); assert.deepEqual(was(), [], 'once'); }
    down(3); on.blur({ timeStamp: 1500 }); assert.deepEqual(was(), [true, false]); assert(el);
  } finally { document.addEventListener = addEventListener; }
});
