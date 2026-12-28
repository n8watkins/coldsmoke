// When the microphone is open and when it is not, what of it goes to the others, and what the rest of the game does meanwhile. The browser, the
// microphone and the sound card are stand-ins here; their clocks are not the same one, as in life.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

const AHEAD = 7.3;                // seconds by which the page is ahead of its sound card
let clock = 20000, mikes = [];    // the page's clock in ms, and every microphone that has been opened
const card = () => clock / 1000 - AHEAD;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: async () => { const t = { onended: null, stop() { this.over = true; }, getSettings: () => ({ sampleRate: 48000 }) }; mikes.push({ track: t }); return { getTracks: () => [t], getAudioTracks: () => [t] }; } } }, configurable: true });
const plain = (more) => ({ connect() {}, disconnect() {}, gain: { value: 0 }, ...more });
globalThis.AudioWorkletNode = class { constructor() { Object.assign(this, plain(), { port: { onmessage: null, postMessage() {} } }); mikes.at(-1).node = this; } };
const { Voice } = await import('../js/voice.js'), { open, HERTZ, BLOCK } = await import('../js/speech.js');

mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };
// Somebody with voices, and what becomes of what they say: `sent` in seconds of sound, loud and quiet apart.
function somebody() {
  const buf = new Float32Array(4000), sent = { loud: 0, quiet: 0 }, v = new Voice({
    audio: { ctx: { get currentTime() { return card(); }, state: 'running', sampleRate: 48000, destination: {}, createMediaStreamSource: () => plain(), createGain: () => plain(), audioWorklet: { addModule: async () => {} } }, hold(on) { this.held = on; this.low = 1; }, duck(to) { this.low = to; }, low: 1 },
    send(bits, sound) { const n = open(sound, buf); for (let i = 0; i < n; i += 40) sent[Math.max(...buf.subarray(i, Math.min(i + 40, n)).map(Math.abs)) > 0.2 ? 'loud' : 'quiet'] += Math.min(40, n - i) / HERTZ; return true; },
    reach: () => v.there, where: () => null, tell() {}, change() { v.seen = v.talking; }, meter() {},
  }); v.there = 3; mikes = [];
  // The microphone hears so many seconds. loud: something is said. late: the page has no time, and gets it all afterwards.
  let waiting = []; const post = (b) => mikes.at(-1).node.port.onmessage?.({ data: b });
  const hears = (secs, { loud = true, late = false } = {}) => { for (let i = 0; i < Math.round(secs * 50); i++) { clock += 20; const b = { x: Float32Array.from({ length: BLOCK }, (_, k) => (loud ? 0.5 : 0.03) * Math.sin(k * 0.4)), open: loud, level: loud ? 0.3 : 0.01, at: card() - 0.004 }; if (late) waiting.push(b); else { clock += 3; post(b); clock -= 3; } if (!late && !(clock % 100)) mock.timers.tick(100); } };
  const catchUp = () => { for (const b of waiting.splice(0)) post(b); };
  return { v, sent, hears, catchUp, was: () => { const s = { ...sent }; sent.loud = sent.quiet = 0; return s; } };
}
const near = (x, y, by, what) => assert.ok(Math.abs(x - y) <= by, `${what}: ${x.toFixed(2)} s, not ${y.toFixed(2)}`);

test('a microphone that has been turned off stays off when another one takes its place', async () => {
  const { v, hears, was } = somebody(); v.way('free'); v.turn('all', true); await settle(); assert.equal(v.mic, 'on'); hears(1); near(was().loud, 1, 0.15, 'an open microphone');
  v.press(true); v.press(false); hears(0.4); was(); hears(2); assert.equal(was().loud, 0, 'it is off'); assert.ok(v.still);
  const [first] = mikes; first.track.onended(); await settle(); mock.timers.tick(400); await settle(); assert.ok(mikes.length === 2 && first.track.over, 'the headset is unplugged, and the one in the computer takes over'); assert.equal(v.mic, 'on');
  hears(3); assert.equal(was().loud, 0, 'nobody has turned that one on'); assert.ok(v.still);
  v.press(true); v.press(false); hears(1); near(was().loud, 1, 0.15, 'now they have');
  v.press(true); v.press(false); v.off(); assert.ok(!v.still && mikes[1].track.over, 'the next visit begins anew'); assert.ok(!v.audio.held);
});

test('nobody hears what was said before the key went down, also when the page was too busy to listen', async () => {
  for (const how of ['push', 'free']) {
    const { v, hears, catchUp, was } = somebody(); v.way(how); v.turn('all', true); await settle(); hears(2, { loud: false }); if (how === 'free') { v.press(true); v.press(false); } was();
    // The page builds a mountain for a second. In the middle of it they stop swearing and press the key, and then it is quiet.
    hears(0.6, { late: true }); const pressed = clock; hears(0.4, { loud: false, late: true }); v.press(true, pressed); if (how === 'free') { v.press(false); v.gate = 1; } catchUp(); hears(0.5, { loud: false });
    const said = was(); assert.ok(said.loud <= 0.081, `${how}: ${said.loud.toFixed(2)} s from before the key`); if (how === 'push') near(said.quiet, 0.9, 0.16, 'and all of what came after it'); v.off();
  }
});

test('what is held is let go of when the way of talking changes, and what is said meanwhile is not sent on', async () => {
  const { v, hears, was } = somebody(); v.turn('near', true); await settle(); v.press(true); hears(0.5); assert.ok(was().loud > 0.3); v.way('push'); assert.ok(!v.key); hears(1); assert.ok(was().loud < 0.2); v.press(false);
  v.press(true); hears(0.5); v.turn('near', false); was(); assert.ok(mikes[0].track.over && !v.key && v.mic === 'off'); v.off();
});

test('the sign says that we are heard for as long as we are, and no longer', async () => {
  const { v, hears } = somebody(); v.way('free'); v.turn('near', true); await settle(); hears(0.3); assert.equal(v.seen, true); v.there = 0; hears(0.1); assert.equal(v.seen, false, 'the last one has ridden out of earshot'); v.there = 3; hears(0.1); assert.equal(v.seen, true, 'and is back');
  mikes[0].track.onended(); await settle(); mock.timers.tick(400); await settle(); hears(0.3); assert.equal(v.seen, true, 'with another microphone as well'); v.off();
});

test('whoever begins when six are talking already is told so, until one of them stops, and whoever was there before them is not', async () => {
  const { v, hears } = somebody(), talks = (n) => { for (let id = 1; id <= 8; id++) { v.ears.delete(id); if (id <= n) v.ears.set(id, { busy: true, from: card() - 1, until: card() + 99, bits: 2, loud: 1, amp: plain({ gain: { setTargetAtTime() {} } }), far: { frequency: { setTargetAtTime() {} } }, pan: { pan: { setTargetAtTime() {} }, disconnect() {} } }); } };
  v.turn('all', true); await settle(); talks(5); v.press(true); hears(0.4); assert.ok(v.talking && !v.late, 'the sixth is heard by everybody'); talks(6); hears(0.4); assert.ok(!v.late, 'and still is when somebody comes after them');
  v.press(false); hears(0.4); v.press(true); hears(0.3); assert.ok(v.talking && !v.late, 'a breath later the place is still theirs'); v.press(false); hears(2); v.press(true); hears(0.3); assert.ok(v.talking && v.late, 'the seventh');
  hears(1); assert.ok(v.late); talks(5); hears(0.3); assert.ok(v.talking && !v.late, 'one of them has stopped'); v.press(false); hears(2); talks(8); v.shut.add(1).add(2).add(3); v.press(true); hears(0.3); assert.ok(!v.late, 'whom we have silenced takes no place'); v.off(); assert.ok(!v.late);
});

test('the game is quiet while the browser gets to know the microphone, and as loud as before afterwards', async () => {
  const { v, hears } = somebody(); v.turn('all', true); await settle(); hears(0.2, { loud: false }); assert.equal(v.audio.low, 0.1, 'or it would cut out the first words together with the music');
  hears(8, { loud: false }); assert.equal(v.audio.low, 0.1); hears(1.5, { loud: false }); assert.equal(v.audio.low, 1);
  // Somebody talks, and leaves in the middle of a word.
  v.ears.set(5, { busy: false, from: card() - 1, until: card() + 9, bits: 2, loud: 0, amp: plain({ gain: { setTargetAtTime() {} } }), far: { frequency: { setTargetAtTime() {} } }, pan: { pan: { setTargetAtTime() {} }, disconnect() {} } });
  hears(0.2, { loud: false }); assert.equal(v.audio.low, 0.35); v.forget(5); hears(0.2, { loud: false }); assert.equal(v.audio.low, 1, 'the music comes back'); v.off();
});

test('whoever turns their microphone off has said their last word, and the sign says so', async () => {
  const { v, hears, was } = somebody(); let bar = 0; v.meter = (x) => { bar = x; }; v.way('free'); v.turn('all', true); await settle(); hears(1); assert.ok(was().loud > 0.8 && bar > 0.5);
  v.press(true); v.press(false); was(); hears(1); const after = was(); assert.equal(after.loud + after.quiet, 0, 'not even the end of the word'); assert.ok(!v.seen);
  v.press(true); v.press(false); hears(1); assert.ok(v.seen && bar > 0.5); v.way('free'); hears(0.3); assert.ok(v.seen, 'another choice in the middle of a sentence, and we are still heard');
  v.turn('all', false); assert.equal(bar, 0, 'nothing listens any more, and nothing looks like it'); assert.ok(!v.seen); v.off();
});

test('a sound card that stood still for a minute sends nothing of what it hears when it goes on', async () => {
  for (const how of ['push', 'free']) {
    const { v, hears, was } = somebody(); v.way(how); v.turn('all', true); await settle(); if (how === 'push') v.press(true); hears(0.5); assert.ok(was().loud > 0.3);
    if (how === 'push') v.press(false); else { v.press(true); v.press(false); } was(); clock += 60000; hears(0.5); assert.equal(was().loud, 0, how); v.off();
  }
  // The end of a word goes along when nothing has stood still.
  const { v, hears, was } = somebody(); v.turn('all', true); await settle(); v.press(true); hears(0.5); v.press(false); was(); hears(0.5); assert.ok(was().loud > 0.1); v.off();
});

test('nothing that was heard before a microphone was closed goes out through the next one', async () => {
  const { v, hears, was } = somebody(); v.turn('near', true); await settle(); hears(0.5); assert.equal(was().loud, 0, 'nobody holds the key'); v.turn('near', false); clock += 60000;
  v.turn('near', true); await settle(); v.press(true); hears(0.3, { loud: false }); const said = was(); assert.equal(said.loud, 0, 'this was meant for nobody'); assert.ok(said.quiet > 0.2); v.off();
});

test('the next room begins with the microphone as it always begins, and whoever asks for it once more has not turned it off', async () => {
  const { v, hears, was } = somebody(); v.way('free'); v.turn('all', true); await settle(); v.press(true); v.press(false); v.turn('all', false); assert.ok(v.still, 'off and on again, it stays off'); v.off(); assert.ok(!v.still, 'but not in another room');
  const { mediaDevices } = navigator, ask = mediaDevices.getUserMedia; mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); };
  try { v.turn('all', true); await settle(); assert.equal(v.mic, 'refused'); } finally { mediaDevices.getUserMedia = ask; } v.press(true); v.press(false); await settle(); assert.equal(v.mic, 'on'); assert.ok(!v.still); hears(1); assert.ok(was().loud > 0.8, 'now they have allowed it, and are heard'); v.off();
});
