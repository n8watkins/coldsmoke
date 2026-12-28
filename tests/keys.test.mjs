// What is printed on the player's own keys. The game goes by where a key is, so on a German or a French keyboard the screens have to
// name another letter for it.
import test from 'node:test';
import assert from 'node:assert/strict';

const heard = {}, listen = (name, fn) => { (heard[name] ||= []).push(fn); };
let clock = 0; const page = { language: 'en-US' };
Object.assign(globalThis, { matchMedia: () => ({ matches: false }), addEventListener: listen, requestAnimationFrame() {}, document: { hidden: false, addEventListener() {}, hasFocus: () => true, activeElement: null } });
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
