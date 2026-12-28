// The microphone's end, beside the sound card, where nothing that keeps the page busy can make a hole in what somebody says. It brings the sound down to
// what goes over the wire (speech.js), a block of 20 ms after the other, and says of each when it was over, how loud it was and whether that sounded
// like somebody talking. What becomes of it is for the page to decide, in voice.js. Loaded by itself, when somebody turns a voice on for the first time.
import { Rate, Gate, HERTZ, BLOCK } from './speech.js';

registerProcessor('coldsmoke-mic', class extends AudioWorkletProcessor {
  constructor() {
    super(); this.rate = new Rate(sampleRate, HERTZ); this.out = new Float32Array(256); this.block = new Float32Array(BLOCK); this.n = 0; this.gate = new Gate(); this.done = false;
    this.port.onmessage = () => { this.done = true; };
  }
  process([input]) {
    const x = input[0]; if (!x || this.done) return !this.done;
    const made = this.rate.run(x, this.out);
    for (let i = 0; i < made; i++) {
      this.block[this.n++] = this.out[i]; if (this.n < BLOCK) continue;
      this.n = 0; const open = this.gate.take(this.block); this.port.postMessage({ x: this.block.slice(), open, level: this.gate.level, at: currentTime });
    }
    return true;
  }
});
