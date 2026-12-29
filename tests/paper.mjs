// A sound card made of paper, for the tests of the music. Nodes take anything and do nothing, and clocks are moved by hand.
import { Bus } from '../js/bus.js';

const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {}, setValueCurveAtTime() {} });
const PARAMS = ['gain', 'frequency', 'detune', 'playbackRate', 'Q', 'pan', 'delayTime', 'offset', 'threshold', 'knee', 'ratio', 'attack', 'release'];
class AudioBuffer {
  constructor({ length, numberOfChannels = 1, sampleRate = 48000 }) { Object.assign(this, { length, numberOfChannels, sampleRate, duration: length / sampleRate }); }
  getChannelData(i) { return ((this.data ||= [])[i] ||= new Float32Array(this.length)); }
  copyToChannel() {}
}
class Paper {
  constructor(ch = 2, length = 1, rate = 8000) { this.sampleRate = rate; this.length = Math.ceil(length); this.ch = ch; this.currentTime = 0; this.state = 'running'; this.destination = this.node(); this.listener = {}; }
  node() { const n = { connect: (to) => to, disconnect() {}, start() {}, stop() {}, setPeriodicWave() {}, getFloatTimeDomainData() {} }; for (const p of PARAMS) n[p] = param(); return n; }
  createBuffer(numberOfChannels, length, sampleRate) { return new AudioBuffer({ numberOfChannels, length, sampleRate }); }
  createPeriodicWave() { return {}; }
  async startRendering() { return new AudioBuffer({ length: Math.min(this.length, 64), numberOfChannels: this.ch, sampleRate: this.sampleRate }); }
}
for (const k of ['Gain', 'Oscillator', 'BiquadFilter', 'BufferSource', 'StereoPanner', 'WaveShaper', 'Delay', 'DynamicsCompressor', 'ConstantSource', 'Convolver', 'ChannelSplitter', 'ChannelMerger', 'Analyser', 'Panner', 'MediaElementSource', 'IIRFilter'])
  Paper.prototype[`create${k}`] = function () { return this.node(); };
class Desk extends Paper {} // the one that renders at once. A clock that runs is made of plain paper here
Object.assign(globalThis, { AudioBuffer, OfflineAudioContext: Desk, addEventListener() {} });
globalThis.matchMedia ||= () => ({ matches: false });

const { GameAudio } = await import('../js/audio.js');

const blank = () => ({ mode: 'ground', speed: 24, zone: 'other', time: 0, combo: { mult: 1 }, air: null, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } });
// The whole of the sound with a pen in its hand. `ride` lets so many seconds go by. With `live` it is as in the game, where songs are fetched and
// made while others play and give way to each other: there `ride` has to be waited for. `before` sees the sound before anything is on.
export async function onAir(id, { live = false, before } = {}) {
  const bus = new Bus(), audio = new GameAudio(bus), ctx = new (live ? Paper : Desk)(2, 1, 8000), heard = []; before?.(audio);
  await audio.attach(ctx); if (id) await audio.tuned(id);
  audio.band.onNote = (what, midi, t, hold, vel, to) => heard.push({ what, midi, t, vel, song: audio.band.song.id, page: audio.band.name, chime: to === audio.mix.sting || to === audio.mix.line });
  const R = blank(), step = (each) => { ctx.currentTime += 1 / 30; R.time += 1 / 30; each?.(R); audio.update(R, 1 / 30); };
  const ride = (seconds, each) => { for (let t = 0; t < seconds; t += 1 / 30) step(each); };
  const made = async () => { do await new Promise(setImmediate); while (Object.keys(audio.bank.making).length); };
  const along = async (seconds, each) => { for (let t = 0, n = 0; t < seconds; t += 1 / 30) { step(each); if (!(n++ % 15)) await made(); } };
  return { bus, audio, ctx, heard, ride: live ? along : ride, R };
}
