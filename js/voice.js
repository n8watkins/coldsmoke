// Talking on a shared run: from the microphone into the room, and from the room to the loudspeaker. together.js says who is where, talk.js draws the
// signs, speech.js does the sums and mic.js listens. The room only passes on what is said, a tenth of a second at a time: nothing of it is kept anywhere.
//
//   near, all    the two switches: those around us, and everybody in the room. Both work both ways: whoever turns one on hears the others who have it on,
//                and is heard by them. They are off at the start of every visit, and while they are the microphone is off as well
//   how          'push': only while the key is held. 'free': whenever we say something; the key then turns the microphone off for a while, and on again
//   mic          'off', 'asking', 'on', or why there is none: 'refused' 'none' 'busy'. One can listen all the same
//   talking      are we being heard at this moment? level: how loud, 0 to 1. late: so many talk already that those who hear them do not hear us
//
// The page may be busy for a tenth of a second here and there. So what comes in is given to the sound card well ahead (Line), and never in a hurry.
import { NEAR, ALL, FIRST, EARSHOT, VOICES, PAUSE } from './wire.js';
import { Rate, Line, Even, Talker, open, HERTZ, PIECE } from './speech.js';
import { clamp, sat } from './math.js';

const WHY = { NotAllowedError: 'refused', SecurityError: 'refused', NotFoundError: 'none', OverconstrainedError: 'none', NotReadableError: 'busy', AbortError: 'busy' };
const CLOSE = 7;                  // metres within which everybody is as loud as they are
const QUIET = 0.35;               // seconds after their last word for which somebody still counts as talking: nobody's mark should flicker
const LOOK = 100;                 // ms between two looks at who is talking, and from where
const SETTLE = 9000;              // ms in which the browser gets to know a microphone. Until then it takes the sound of the game for an echo of itself and cuts our words out with it: so the game is quiet meanwhile

export class Voice {
  // audio: see GameAudio.hold(). send(bits, sound): off with it, true if it went. reach(): for whom there is anybody who would hear us, NEAR | ALL.
  // where(id): somebody else on the hill with us, as { far, pan }, or null. tell(near, all): the room is to know what is on. change(): something to be
  // seen is different now.
  // meter(x): how loud we are, 0 to 1, while the microphone is on.
  constructor({ audio, send, reach, where, tell, change, meter, beat = () => {} }) {
    Object.assign(this, { audio, send, reach, where, tell, change, meter, beat }); this.near = this.all = false; this.how = 'push'; this.volume = 0.8; this.shut = new Set(); // whom we do not want to hear
    this.mic = 'off'; this.key = this.still = this.nobody = this.told = this.late = false; this.from = this.woke = this.level = this.spoke = this.meant = 0; this.lag = Infinity; this.ears = new Map(); this.tries = 0; this.buf = new Float32Array(2 * PIECE);
    this.talker = new Talker((sound, first) => { const to = this.bits; if (to) this.send(to | (first ? FIRST : 0), sound); });
  }
  get on() { return this.near || this.all; }
  get bits() { return ((this.near ? NEAR : 0) | (this.all ? ALL : 0)) & this.reach(); }
  get talking() { return this.talker.on && !!this.bits; }

  // ---- What the player does -----------------------------------------------------------------------------------------------------------------------
  // what: 'near' or 'all'.
  turn(what, on) {
    this[what] = !!on; if (on) this.begin(); this.tell(this.near, this.all); if (this.on) { this.audio.hold(true); this.clock ||= setInterval(() => this.step(), LOOK); this.pulse(); this.listen(); } else this.rest();
    this.change();
  }
  // The clock of a page that nobody looks at ticks once a minute, and that is too seldom to keep a line. The sound card goes on, and says when five seconds of silence are over.
  pulse() {
    const { ctx } = this.audio; if (!this.on || this.pause || !ctx?.createConstantSource) return; const s = this.pause = ctx.createConstantSource(); s.offset.value = 0; s.connect(ctx.destination);
    s.onended = () => { s.disconnect(); this.pause = null; this.beat(); this.pulse(); }; s.start(); s.stop(ctx.currentTime + 5);
  }
  rest() { clearInterval(this.clock); this.clock = 0; this.close(); this.audio.hold(false); }
  // Everything off: the room is left, or gone.
  off() { this.still = false; if (!this.on && this.mic === 'off') return; this.near = this.all = false; this.rest(); this.shut.clear(); this.change(); }
  // The line stands again, and the room has forgotten what was on.
  again() { if (this.on) this.tell(this.near, this.all); }
  // Only what is said from now on is for the others, and not what a busy page has not come to look at yet. when: the moment of the press, by the clock of
  // the page. How far the one of the sound card is behind it is known from the blocks that have come (`lag`).
  begin(when = performance.now()) { this.from = Math.min(this.lag < Infinity ? when / 1000 - this.lag : Infinity, this.node?.now() ?? 0); }
  // The key for it goes down or comes up.
  press(down, when) {
    if (!this.on || down === this.key) return; this.key = down; if (down) this.begin(when);
    if (down && (this.mic === 'refused' || this.mic === 'none' || this.mic === 'busy')) this.listen(); // they may have thought better of it
    else if (down && this.how === 'free') { this.still = !this.still; if (this.still) this.hush(); }
    this.nobody = this.vain; this.change();
  }
  // We talk, or an open microphone would, and there is nobody it would reach.
  get vain() { return this.on && (this.how === 'push' ? this.key : this.mic === 'on' && !this.still) && !this.bits; }
  way(how) { this.how = how === 'free' ? 'free' : 'push'; this.key = this.still = false; this.begin(); this.hush(); this.change(); }
  // Not a word more, and nothing of it left over for later.
  hush() { this.talker.stop(); this.talker.forget(); this.told = this.late = false; this.meter(this.level = 0); }
  // Somebody has left the room.
  forget(id) { const e = this.ears.get(id); if (e) { this.drop(e); this.ears.delete(id); } this.shut.delete(id); }
  mute(id, on) { if (on) this.shut.add(id); else this.shut.delete(id); this.tell(this.near, this.all); this.place(id); this.change(); } // the room is told as well: it does not send them here then, and there is a place for somebody else's voice
  loud(volume) { this.volume = clamp(volume, 0, 1); for (const id of this.ears.keys()) this.place(id); }

  // ---- The microphone -------------------------------------------------------------------------------------------------------------------------------
  async listen() {
    if (this.mic === 'on' || this.mic === 'asking') return; const turn = ++this.tries, here = () => turn === this.tries; this.mic = 'asking'; this.change();
    let stream = null; const end = () => { for (const t of stream?.getTracks() || []) { t.onended = null; t.stop(); } };
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no microphone on this page'), { name: 'NotFoundError' });
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (!here()) return end();
      const node = await this.wire(stream); if (!here()) { node.shut(); return end(); }
      this.node = node; this.end = end; this.mic = 'on';
      for (const t of stream.getTracks()) t.onended = () => { this.close(); if (this.on) setTimeout(() => { if (this.on) this.listen(); }, 400); }; // unplugged: perhaps there is another one
    } catch (e) { end(); if (!here()) return; this.mic = WHY[e.name] || 'busy'; if (!WHY[e.name]) console.warn('No microphone:', e); }
    this.change();
  }
  // From the stream to `take`. Some browsers cannot bring a microphone into a context that runs at another rate: then it gets one of its own.
  async wire(stream) {
    let { ctx } = this.audio, own = null, src; try { src = ctx.createMediaStreamSource(stream); } catch { ctx = own = new AudioContext({ sampleRate: stream.getAudioTracks()[0].getSettings().sampleRate }); src = ctx.createMediaStreamSource(stream); }
    await (ctx.mic ||= ctx.audioWorklet.addModule(new URL('./mic.js', import.meta.url)).catch((e) => { ctx.mic = null; throw e; }));
    const node = new AudioWorkletNode(ctx, 'coldsmoke-mic', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' }), none = ctx.createGain(); none.gain.value = 0;
    src.connect(node); node.connect(none); none.connect(ctx.destination); // a node that leads nowhere is not run by every browser
    node.port.onmessage = ({ data }) => this.take(data);
    return { now: () => ctx.currentTime, shut() { node.port.onmessage = null; node.port.postMessage('stop'); src.disconnect(); node.disconnect(); none.disconnect(); own?.close(); } };
  }
  close() { this.tries++; this.hush(); this.node?.shut(); this.end?.(); this.node = this.end = null; this.mic = 'off'; this.key = this.nobody = false; this.from = this.woke = this.spoke = this.meant = 0; this.lag = Infinity; for (const e of this.ears.values()) this.drop(e); this.ears.clear(); } // `still` stays: there may be another microphone in a moment, and whoever has turned theirs off wants that one off as well
  // 20 ms from the microphone. at: when they were over, by the clock of the sound card.
  take({ x, open, level, at = 0 }) {
    const now = performance.now(); this.woke ||= now; this.lag = Math.min(this.lag + 4e-6, now / 1000 - at); // the two clocks may drift apart by a few seconds a day
    const want = at >= this.from && (this.how === 'push' ? this.key : open && !this.still), to = want && this.bits; this.level = want ? Math.max(sat(level * 6), this.level * 0.8) : 0;
    if (want) this.meant = now; else if (now - this.meant > 300) this.talker.forget(); // the end of a word goes along, and nothing that comes after the sound card has stood still
    this.talker.take(x, !!to);
    // A place among the voices that are passed on is ours for a moment longer than we talk. Without one it goes by how many others are talking as we begin.
    if (this.told !== this.talking) { this.told = this.talking; this.late = this.told && now - this.spoke > PAUSE && this.others >= VOICES; this.change(); } if (this.told && !this.late) this.spoke = now; this.meter(this.level);
  }

  // ---- The others -----------------------------------------------------------------------------------------------------------------------------------
  // A tenth of a second of somebody, as net.js has it.
  hear({ who, bits, sound }) {
    const { ctx, mix } = this.audio; if (!this.on || !mix || ctx.state !== 'running') return;
    let e = this.ears.get(who); if (!e) { this.ears.set(who, e = this.ear(ctx, mix)); }
    e.bits = bits; if (!e.busy) this.place(who, true);
    const now = ctx.currentTime, first = !!(bits & FIRST), pace = e.line.pace(now); if (!pace) return; if (first) e.rate.clear();
    const n = open(sound, this.buf), made = e.rate.run(e.even.run(this.buf.subarray(0, n)), e.out, pace); if (!made) return;
    const at = e.line.at(now, made / ctx.sampleRate, first), b = ctx.createBuffer(1, made, ctx.sampleRate), s = ctx.createBufferSource();
    b.copyToChannel(e.out.subarray(0, made), 0); s.buffer = b; s.connect(e.in); s.start(at); s.onended = () => s.disconnect(); if (now >= e.until + QUIET) e.from = at; e.until = at + made / ctx.sampleRate;
  }
  ear(ctx, mix) {
    const amp = ctx.createGain(), far = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(); far.type = 'lowpass'; far.Q.value = 0.4; far.frequency.value = 9000; amp.gain.value = 0;
    far.connect(amp); amp.connect(pan); pan.connect(mix.talk); const rate = new Rate(HERTZ, ctx.sampleRate); return { in: far, amp, far, pan, rate, out: new Float32Array(rate.room(2 * PIECE) + 8), line: new Line(), even: new Even(), until: -9, from: 0, busy: false, bits: 0, loud: 0 };
  }
  drop(e) { e.pan.disconnect(); }
  // Those around us are the fainter and the duller the further off they are. Who talks to everybody is as loud as over a radio, and still on the side where they are.
  place(id, now = false) {
    const e = this.ears.get(id); if (!e) return; const { ctx } = this.audio, t = ctx.currentTime, spot = this.where(id), far = spot ? spot.far : 0, k = sat((far - CLOSE) / (EARSHOT - CLOSE)), wide = this.all && e.bits & ALL;
    const gain = this.shut.has(id) ? 0 : this.volume ** 1.5 * 1.6 * (wide ? Math.max(0.75, (1 - k) ** 1.6) : (1 - k) ** 1.6), dull = wide ? 9000 : 9000 * (1 - k) ** 1.5 + 1200, side = spot && far < EARSHOT * 1.5 ? spot.pan * sat(far / 4) : 0;
    const set = (p, v) => { if (now) { p.cancelScheduledValues(t); p.setValueAtTime(v, t); } else p.setTargetAtTime(v, t, 0.07); }; e.loud = gain; set(e.amp.gain, gain); set(e.far.frequency, dull); set(e.pan.pan, side);
  }
  // Is somebody talking right now, so that we can hear it? And how many are?
  heard(id) { return !!this.ears.get(id)?.busy; }
  get others() { let n = 0; for (const [id, e] of this.ears) n += e.busy && !this.shut.has(id); return n; }
  // Ten times a second: who has begun, and who has stopped? The music steps back for them, and whoever moves is heard from where they are by now.
  step() {
    // With an open microphone it has to last a second: somebody rides along just where one can still be heard.
    const { vain } = this; this.alone = vain ? (this.alone || 0) + 1 : 0; if (this.nobody !== vain && (!vain || this.how === 'push' || this.alone > 1000 / LOOK)) { this.nobody = vain; this.change(); }
    const now = this.audio.ctx.currentTime; let fresh = false, any = false;
    for (const [id, e] of this.ears) { const busy = now >= e.from - 0.05 && now < e.until + QUIET; if (busy !== e.busy) { e.busy = busy; fresh = true; } if (!busy) continue; this.place(id); if (e.loud > 0.12) any = true; }
    if (this.late && this.others < VOICES) { this.late = false; fresh = true; } // there is room for us now
    this.audio.duck(this.woke && performance.now() - this.woke < SETTLE ? 0.1 : any ? 0.35 : 1); if (fresh) this.change();
  }
}
