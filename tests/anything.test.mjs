// A player who does anything at any moment: skips, stations, songs, pause, crash, finish, sound off, the page, waiting. The radio is the real one, on a sound card made of paper and
// with a clock of its own, so an evening takes a second. Instruments take their time, and some songs cannot be fetched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onAir } from './paper.mjs';

const { readSong } = await import('../js/audio.js'), { STATIONS, songsOf, homeOf } = await import('../js/stations.js');
const immediate = () => new Promise(setImmediate), everything = songsOf('all').map((s) => s.id), dial = STATIONS.map((s) => s.id).filter((id) => id !== 'own'); await Promise.all(everything.map(readSong));

let now = performance.now(), last = 0, cook = 0, rnd = Math.random; const timers = new Map(), { startRendering } = OfflineAudioContext.prototype, { setTimeout: later, clearTimeout: never } = globalThis;
performance.now = () => now; globalThis.clearTimeout = (id) => { if (!timers.delete(id)) never(id); };
globalThis.setTimeout = (fn, ms = 0, ...a) => { if (!cook) return later(fn, ms, ...a); timers.set(++last, { at: now + Math.max(0, +ms || 0), fn: () => fn(...a) }); return last; };
let poor = () => false; // is there no memory left at the moment
OfflineAudioContext.prototype.startRendering = async function () { if (poor()) throw new RangeError('no memory'); const all = await startRendering.call(this); if (cook) await new Promise((ok) => { setTimeout(ok, cook * (0.4 + rnd() * 2)); }); return all; };

// `away`: every so many files do not come. `gaps`: twice a minute, or so, the line is gone for a while, and `stalls`: then it does not even say so. `tight`: the same with the memory.
async function evening(seed, moves, { slow, away, gaps, stalls, tight }) {
  let s = seed * 7919 + 1, scene = 'title', calls = 0, looks = 0; rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; cook = 0; timers.clear(); const begun = now, here = new Set(['front', 'none']), gone = () => (now - begun) % 31e3 > 17e3; poor = () => !!tight && gone();
  const any = (a) => a[Math.floor(rnd() * a.length)], said = [], did = [];
  const { audio, bus, ctx, heard, R } = await onAir(null, { live: true, before: ({ tuner }) => { tuner.order.random = rnd; tuner.remember({ dial: any(['all', 'all', 'thaw', 'none']), heard: {}, been: [], shuffle: false }); tuner.onSong = (e) => said.push(e); } });
  const { tuner, bank, band } = audio, { order, read } = tuner, to = (name) => { scene = name; audio.setScene(name); }, off = (mode, sec, name) => { R.mode = mode; if (name) bus.emit(name, { speed: 20 }); setTimeout(() => { if (R.mode === mode) R.mode = 'ground'; }, sec * 1000); };
  if (away) tuner.read = async (id) => { if (id !== 'front' && ++calls % away === 0) throw new Error('no network'); return read(id); };
  if (gaps) tuner.read = async (id) => { if (!here.has(id) && gone()) { if (stalls) return new Promise(() => {}); throw new TypeError('no line'); } here.add(id); return read(id); };
  ctx.suspend = async () => { ctx.state = 'suspended'; }; ctx.resume = async () => { ctx.state = 'running'; }; cook = slow; audio.lite = rnd() < 0.5; to('title');
  const ride = async (sec) => {
    for (let i = 0; i < sec * 30; i++) {
      now += 100 / 3; if (ctx.state === 'running') ctx.currentTime += 1 / 30; if (scene === 'run') R.time += 1 / 30; // with the sound off the clock of the card stands still
      for (const [id, t] of timers) if (t.at <= now) { timers.delete(id); t.fn(); }
      audio.update(scene === 'pause' ? null : R, 1 / 30); await immediate();
    }
  };
  const run = () => { to('run'); Object.assign(R, { mode: 'ground', time: 0 }); bus.emit('start', {}); }, song = () => { const id = any(everything); audio.pick(id, any([homeOf(id).id, 'all'])); };
  const acts = { next: () => audio.skip(1), twice: () => { audio.skip(1); audio.skip(1); }, back: () => audio.skip(-1), station: () => audio.tune(any(dial)), all: () => audio.tune('all'), song, shuffle: () => audio.mixed(rnd() < 0.5), page: () => audio.listen(true), done: () => audio.listen(false),
    mute: () => audio.setMuted(rnd() < 0.3), run, title: () => to('title'), pause: () => scene === 'run' && to('pause'), on: () => scene === 'pause' && to('run'), crash: () => scene === 'run' && off('crash', 1.8, 'crash'), air: () => scene === 'run' && off('air', 1.2), zone: () => { R.zone = any(['other', 'glades', 'couloir', 'open', 'creek']); },
    finish: async () => { if (scene !== 'run') return; R.mode = 'finish'; bus.emit('finish', {}); await ride(6); to('results'); }, long: () => ride(any([30, 70, 200])) };
  for (let i = 0; i < moves; i++) {
    const name = any(Object.keys(acts)), does = acts[name](); if (name === 'long' || name === 'finish') await does; did.push(name); await ride(any([0, 0.05, 0.2, 0.5, 1, 3]));
    const is = (ok, what) => assert.ok(ok, `evening ${seed}, ${what} after ${did.slice(-6).join(', ')}`); is(!audio.dead && !audio.errors, 'the sound is in trouble');
    if (rnd() > 0.3) continue;
    await ride(9); for (let k = 0; k < 60 && tuner.busy; k++) await ride(0.5); looks++; is(!tuner.busy, 'somebody still waits'); is(band.pending || (band.song.id === order.song && tuner.on === band.song), `${band.song.id} plays in place of ${order.song}`); is(bank.has(band.song), 'instruments are missing');
    if (order.station !== 'all') is(order.song === order.station || homeOf(order.song)?.id === order.station, `${order.song} is on at ${order.station}`); if (audio.muted) continue;
    is(audio.onair && !tuner.hiss, 'there is only hiss'); is(tuner.telling < Infinity || (said.at(-1).song === order.song && said.at(-1).station === order.station), `the screen says ${said.at(-1)?.song}`);
    if (order.station !== 'none' && scene !== 'pause') { const n = heard.length; await ride(6); is(heard.length > n, 'nobody plays'); }
  }
  return { looks, songs: new Set(said.map((x) => x.song)).size };
}

test('whatever somebody does, and however often, the radio is what the screen says', async (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const [seed, more] of [[1, { slow: 20 }], [2, { slow: 150 }], [3, { slow: 60, away: 6 }], [4, { slow: 5 }], [35, { slow: 150 }], [6, { slow: 100, away: 4 }], [7, { slow: 40, gaps: true }], [8, { slow: 40, gaps: true, stalls: true }], [9, { slow: 30, tight: true }], [10, { slow: 80, gaps: true, tight: true }]]) { const { looks, songs } = await evening(seed, 120, more); assert.ok(looks > 10 && songs > 3); }
});
