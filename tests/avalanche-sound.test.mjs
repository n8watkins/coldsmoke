// What the avalanche sounds like: how loud, how bright and how deep from where it is, and that the real sound engine starts it, lets it go and leaves nothing behind.
// The sound card is made of paper: it does nothing, but remembers what it was told and what is still plugged in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../js/bus.js';
import { noSlide } from '../js/avalanche.js';

const param = () => ({ value: 0, setValueAtTime(v) { assert.ok(Number.isFinite(v)); }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { assert.ok(Number.isFinite(v), 'a number that is none'); this.to = v; }, cancelScheduledValues() {}, cancelAndHoldAtTime() {}, setValueCurveAtTime() {} });
const PARAMS = ['gain', 'frequency', 'detune', 'playbackRate', 'Q', 'pan', 'delayTime', 'offset', 'threshold', 'knee', 'ratio', 'attack', 'release'];
class AudioBuffer {
  constructor({ length, numberOfChannels = 1, sampleRate = 48000 }) { Object.assign(this, { length, numberOfChannels, sampleRate, duration: length / sampleRate }); }
  getChannelData(i) { return ((this.data ||= [])[i] ||= new Float32Array(this.length)); }
}
class Paper {
  constructor(ch = 2, length = 1, rate = 8000) { Object.assign(this, { sampleRate: rate, length: Math.ceil(length), ch, currentTime: 0, state: 'running', made: 0 }); this.destination = this.node(); }
  node() { const n = { connect: (to) => { n.to = to; return to; }, disconnect() { n.to = null; }, start() { n.runs = true; }, stop() { n.runs = false; }, setPeriodicWave() {} }; for (const p of PARAMS) n[p] = param(); this.made++; return n; }
  createBuffer(numberOfChannels, length, sampleRate) { return new AudioBuffer({ numberOfChannels, length, sampleRate }); }
  createPeriodicWave() { return {}; }
  async startRendering() { return new AudioBuffer({ length: Math.min(this.length, 64), numberOfChannels: this.ch, sampleRate: this.sampleRate }); }
}
for (const k of ['Gain', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner', 'WaveShaper', 'Delay', 'DynamicsCompressor', 'ConstantSource', 'Convolver', 'ChannelSplitter', 'ChannelMerger', 'Analyser', 'IIRFilter'])
  Paper.prototype[`create${k}`] = function () { return this.node(); };
Object.assign(globalThis, { AudioBuffer, OfflineAudioContext: Paper, addEventListener() {} });
const { GameAudio, roarOf } = await import('../js/audio.js');

const behind = (gap, more) => ({ ...noSlide(), on: 1, t: 30, big: 1, gap, ...more });

test('the closer it is, the louder and brighter it gets, and the hiss of powder comes last', () => {
  let last = roarOf(behind(110));
  for (let gap = 109; gap >= 0; gap--) { const o = roarOf(behind(gap)); for (const k of ['low', 'churn', 'cut', 'fear', 'spray']) assert.ok(o[k] >= last[k], `${k} at ${gap} m`); assert.ok(o.give <= last.give); last = o; }
  const [far, mid, near] = [100, 40, 8].map((g) => ({ ...roarOf(behind(g)) }));
  assert.ok(far.low > 0.2 && far.churn < 0.25 && !far.spray, 'far off it is a rumble'); assert.ok(mid.churn > 0.4 && !mid.spray, 'they feel it from 45 m on'); assert.ok(near.spray > 0.7 && near.cut > 4000);
  assert.equal(far.give, 1); assert.ok(near.give > 0.5 && near.give < 0.7, 'the music steps back, but it goes on');
});

test('while it wakes it is as loud as it is big', () => {
  const full = { ...roarOf(behind(50)) }; for (const big of [0, 0.3, 0.7]) { const o = roarOf(behind(50, { big })); assert.ok(Math.abs(o.low - full.low * big) < 1e-9 && Math.abs(o.churn - full.churn * big) < 1e-9); }
  assert.equal(roarOf(null).low, 0);
});

test('it takes everything with it, and then goes on down the valley until nothing is left at 400 m', () => {
  const at = (took, gap) => ({ ...roarOf(behind(gap, { took })) });
  assert.ok(at(0.1, 0).deep < 0.05); assert.ok(at(1.1, -5).deep > 0.95 && at(1.4, -8).deep > 0.95); assert.ok(at(3.2, -80).deep === 0); assert.ok(at(1.6, -36).world < 0.7 && at(9, -230).world === 1, 'the world comes back quiet');
  let last = 9; for (let q = 34; q <= 396; q += 6) { const o = at(1.45 + (q - 34) / 27, -q); assert.ok(o.low <= last); last = o.low; } assert.equal(at(15, -400).low, 0); assert.equal(at(3, -80).fear, 0);
});

async function onAir() {
  const bus = new Bus(), audio = new GameAudio(bus), ctx = new Paper(2, 1, 8000), fired = []; await audio.attach(ctx); await audio.expect();
  const { mountain: m } = audio, fire = m.fire.bind(m); m.fire = (name, gain, o) => { fired.push(name); assert.ok(m.bank.got[name], name); return fire(name, gain, o); };
  const R = { mode: 'ground', speed: 24, zone: 'Glades', time: 0, combo: { mult: 1 }, air: null, slide: noSlide() };
  const ride = (seconds, each) => { for (let t = 0; t < seconds; t += 1 / 30) { ctx.currentTime += 1 / 30; R.time += 1 / 30; R.slide.t += 1 / 30; each?.(R.slide); audio.update(R, 1 / 30); } assert.equal(audio.errors, 0); };
  audio.setScene('run'); bus.emit('start', {});
  const loud = () => { const { k } = m.rumble; return k ? Math.max(k.rumble.v, k.churn.v, k.spray.v) : 0; }, ringing = () => m.shots.filter((s) => [audio.mix.tumble, audio.mix.inside].includes(s.to) && s.end > ctx.currentTime && s.g.gain.to !== 0).length;
  return { bus, audio, ctx, R, ride, fired, m, loud, ringing };
}
const take = ({ bus, R }) => { Object.assign(R.slide, { took: 1e-3, gap: 0 }); R.mode = 'crash'; bus.emit('crash', { what: 'slide', impact: 9 }); bus.emit('buried', { far: 900 }); };
const later = (x) => (S) => { S.took += 1 / 30; S.gap = S.took < 1.45 ? -8 * S.took : -34 - 27 * (S.took - 1.45); x?.(S); };

test('its sounds are only made for a run that has one', async () => {
  const audio = new GameAudio(new Bus()); await audio.attach(new Paper(2, 1, 8000)); assert.ok(audio.bank.got.thud && !audio.bank.got.rumble && !audio.bank.got.whumpf);
  await audio.expect(); for (const n of ['rumble', 'churn', 'spray', 'whumpf', 'split', 'snap', 'block', 'swallow', 'heart', 'gasp', 'letgo']) assert.ok(audio.bank.got[n], n);
  const early = new GameAudio(new Bus()); early.expect(); await early.attach(new Paper(2, 1, 8000)); await early.made; assert.ok(early.bank.got.spray, 'also when the sound comes on later');
});

test('no nodes before it breaks, a handful while it is there, none per frame', async () => {
  const a = await onAir(); a.ride(2); assert.equal(a.m.rumble.nodes, null);
  a.bus.emit('slab', { gap: 57 }); assert.deepEqual(a.fired.slice(-2), ['whumpf', 'split']); Object.assign(a.R.slide, { on: 1, gap: 57, big: 0.5 }); a.ride(0.5); assert.ok(a.loud() > 0.1); const had = a.m.rumble.nodes; assert.ok(had.length < 12);
  a.R.slide.big = 1; a.ride(4, (S) => { S.gap -= 0.3; }); assert.equal(a.m.rumble.nodes, had, 'the same ones all the time');
  const { ctx, audio: { band } } = a; a.m.rumble.next = 1e9; band.run = () => {}; const made = ctx.made; a.ride(2); assert.equal(ctx.made, made);
});

test('trees and blocks come down more often when it is near, and no trees where there are none', async () => {
  const count = async (gap, zone) => { const a = await onAir(); Object.assign(a.R.slide, { on: 1, big: 1, gap }); a.R.zone = zone; a.ride(60); return ['snap', 'block'].map((n) => a.fired.filter((x) => x === n).length); };
  const near = await count(9, 'Glades'), far = await count(85, 'Glades'), bare = await count(9, 'Couloir'); assert.ok(near[0] + near[1] > 2.5 * (far[0] + far[1]) && far[0] + far[1] > 3, `${near} against ${far}`); assert.ok(near[0] > near[1]); assert.ok(!bare[0] && bare[1] > 20);
});

test('danger gets the band on its feet, and the music makes room', async () => {
  const heat = async (gap) => { const a = await onAir(); if (gap) Object.assign(a.R.slide, { on: 1, big: 1, gap }); a.ride(8); return [a.audio.heat, a.audio.mix.yields.v]; };
  const [calm, one] = await heat(0), [hunted, less] = await heat(12); assert.ok(hunted > 0.85 && calm < 0.65, `${calm} and ${hunted}`); assert.equal(one, 1); assert.ok(less < 0.75 && less > 0.5);
});

test('it has them: the world goes under and comes back, a heart beats, and the song stays on its quiet page', async () => {
  const a = await onAir(), { mix, band } = a.audio, top = mix.sky; Object.assign(a.R.slide, { on: 1, big: 1, gap: 5 }); a.ride(3); take(a); assert.ok(a.fired.includes('swallow') && !a.fired.includes('thud'), 'no tumble on top of it');
  let deep = top; a.ride(1.4, later(() => { deep = Math.min(deep, mix.over[0].v); })); assert.ok(deep < 200, `${deep} Hz`); assert.ok(a.fired.includes('heart'));
  a.R.mode = 'ground'; a.R.speed = 0; a.bus.emit('respawn', {}); a.bus.emit('dugout', {}); const pages = new Set(); a.ride(3.7, later(() => pages.add(band.name))); assert.ok(!pages.has('dig') && pages.has('snowed'), [...pages].join());
  assert.ok(mix.over[0].v > 0.99 * top); assert.ok(a.loud() > 0.05, 'it is still there, further down'); assert.equal(a.fired.filter((x) => x === 'gasp').length, 1);
  a.audio.setScene('results'); a.ride(2, later()); assert.ok(a.loud() > 0.01, 'also behind the board'); a.ride(9, later((S) => { if (S.gap < -420) S.on = 0; })); assert.equal(a.loud(), 0); assert.equal(a.m.rumble.nodes, null, 'and then nothing is left of it');
});

test('whoever is muted when they set off again has the whole song once the sound is back', async () => {
  const a = await onAir(), { audio, ctx } = a; Object.assign(a.R.slide, { on: 1, big: 1, gap: 5 }); a.ride(3); take(a); a.ride(3, later()); assert.equal(audio.taken, true); audio.setScene('results');
  audio.offline = false; ctx.state = 'suspended'; Object.assign(a.R.slide, noSlide()); a.R.mode = 'ground'; audio.setScene('run'); a.bus.emit('start', {}); ctx.state = 'running'; a.ride(12); assert.equal(audio.taken, false); assert.ok(audio.heat > 0.4, `${audio.heat}`);
});

test('nothing goes on after a pause, a new start, the way back to the title, or behind the replay of a ride that was ended', async () => {
  const leave = { pause: (a) => a.audio.setScene('pause'), again: (a) => { Object.assign(a.R.slide, noSlide()); a.bus.emit('start', {}); }, title: (a) => a.audio.setScene('title'), 'ended by hand': (a) => { a.audio.setScene('pause'); a.audio.setScene('results'); } };
  for (const [how, go] of Object.entries(leave)) for (const taken of [false, true]) {
    if (taken && how === 'ended by hand') continue; // then the board is there anyway
    const a = await onAir(); Object.assign(a.R.slide, { on: 1, big: 1, gap: 8 }); a.ride(4); assert.ok(a.loud() > 0.5 && a.m.rumble.nodes.some((n) => n.runs)); if (taken) { take(a); a.ride(1, later()); }
    const nodes = a.m.rumble.nodes; go(a); a.ride(0.1); assert.equal(a.loud(), 0, how); assert.equal(a.ringing(), 0, `${how}: something still falls`); assert.ok(a.audio.mix.over[0].v > 0.99 * a.audio.mix.sky, `${how}: still under the snow`);
    a.ride(2); assert.equal(a.m.rumble.nodes, null, how); assert.ok(nodes.every((n) => !n.runs || !n.stop) && nodes.every((n) => n.to === null), `${how}: still plugged in`);
    if (how === 'pause') { a.audio.setScene('run'); a.ride(0.5); assert.ok(a.loud() > 0.1, 'and it is back when they go on'); }
  }
});
