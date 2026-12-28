// The radio: every song against its own rules, and then the real band playing each of them to a machine that hears nothing and writes everything down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, ZONES } from '../js/levels.js';
import { Bus } from '../js/bus.js';

// ---- A sound card made of paper. Nodes take anything and do nothing, clocks are moved by hand. -----------------------------------------------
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
Object.assign(globalThis, { AudioBuffer, OfflineAudioContext: Paper, addEventListener() {} });

const { songOf, GameAudio } = await import('../js/audio.js');
const { STATIONS } = await import('../js/stations.js');
const { Shelf } = await import('../js/radio.js');

const PAGES = ['title', 'intro', 'dropin', 'build', 'fall', 'climb', 'glory', 'snowed', 'dig', 'summit', 'results'];
const songs = STATIONS.map(({ id }) => songOf(id)), loud = songs.filter((s) => !s.SILENT), own = loud.filter((s) => s.PARTS);
const N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], name = (m) => N[m % 12] + (Math.floor(m / 12) - 1);
const where = (song, page) => `${song.id || 'front'}, ${page}`;

const SHORT = new Set(['intro', 'dropin']); // these leave in the middle of a tune

// Every note of every tune, with the chord it falls on.
function* sung(song) {
  for (const [page, sec] of Object.entries(song.SECTIONS)) for (const line of (sec.takes || []).flat()) for (const [i, n] of line.score.entries()) {
    if (!n) continue; // nothing struck here
    const at = i + (line.at || 0); if (i < (line.from || 0) || i >= (line.to || Infinity) || at < 0 || (SHORT.has(page) && at >= sec.chords.length * 16)) continue;
    yield { page, sec, line, at, len: n.len, note: n.note + (line.up || 0) - (line.down || 0), chord: song.CHORDS[sec.chords[at >> 4]] };
  }
}

test('the dial: the first is the old song, silence and your own come last, and the frequencies go up', () => {
  assert.equal(STATIONS[0].id, 'front'); assert.deepEqual(STATIONS.slice(-2).map((s) => s.id), ['none', 'own']); assert.ok(own.length >= 8);
  const freqs = STATIONS.slice(0, -2).map((s) => +s.freq); assert.ok(freqs.every((f, i) => i === 0 || f > freqs[i - 1]), `${freqs}`);
  assert.equal(new Set(STATIONS.map((s) => s.id)).size, STATIONS.length); assert.equal(new Set(STATIONS.map((s) => s.name)).size, STATIONS.length);
  for (const s of STATIONS) assert.ok(s.name.length <= 18 && s.about.length <= 30 && s.freq, s.id);
  assert.equal(new Set(loud.map((s) => s.BPM)).size, loud.length, 'no two at the same pace');
});

test('every song has something for every kind of country, and every page it names', () => {
  for (const song of songs) {
    for (const page of PAGES) assert.ok(song.SECTIONS[page], where(song, page));
    for (const zone of [...Object.keys(ZONES), 'other']) {
      const pages = song.PLAYLIST[zone]; assert.ok(pages?.length, where(song, zone));
      for (const p of pages) assert.ok(song.SECTIONS[p]?.takes.length, `${where(song, zone)} wants ${p}`);
    }
    for (const [page, sec] of Object.entries(song.SECTIONS)) if (sec.then) assert.ok(song.SECTIONS[sec.then], where(song, page));
  }
});

test('every chord, groove, part and instrument that is asked for exists', () => {
  for (const song of songs) for (const [page, sec] of Object.entries(song.SECTIONS)) {
    for (const c of sec.chords) assert.ok(song.CHORDS[c], `${where(song, page)}: chord ${c}`);
    if (sec.groove) assert.ok(song.GROOVES[sec.groove], `${where(song, page)}: groove ${sec.groove}`);
    for (const p of sec.parts || []) assert.ok(song.PARTS[p] && song.RECIPES[song.PARTS[p].on], `${where(song, page)}: part ${p}`);
    if (song.RECIPES) for (const l of sec.takes.flat()) assert.ok(song.RECIPES[l.on], `${where(song, page)}: ${l.on}`);
  }
  for (const song of own) for (const k of Object.keys(song.RECIPES)) assert.ok(song.DESK[k], `${song.id}: ${k} has a place on the desk`);
});

test('a part joins when it says it does: no drum and no common layer of the same name decides for it', () => {
  for (const song of own) {
    const lanes = new Set([...Object.values(song.GROOVES), ...Object.values(song.FILLS), song.NUDGE].flatMap((g) => Object.keys(g)));
    for (const [k, part] of Object.entries(song.PARTS)) {
      assert.ok(!lanes.has(k), `${song.id}: ${k} is a drum and a part`);
      assert.ok(song.NEED[k] <= (part.need ?? 0) + 0.1, `${song.id}: ${k} asks for ${part.need ?? 0} and waits for ${song.NEED[k]}`);
    }
  }
});

test('bars are complete', () => {
  for (const song of loud) {
    for (const [k, g] of [...Object.entries(song.GROOVES), ...Object.entries(song.FILLS)]) for (const [lane, hits] of Object.entries(g)) if (lane !== 'chop') { // which slices of the break, not when
      const bars = Array.isArray(hits[0]) || typeof hits[0] === 'string' ? hits.flat() : [...hits]; assert.equal(bars.length % 16, 0, `${song.id} ${k} ${lane}`);
    }
    for (const [page, sec] of Object.entries(song.SECTIONS)) {
      assert.ok(sec.chords.length >= 1, where(song, page));
      for (const [k, points] of Object.entries(sec.lanes || {})) assert.equal(points.length, sec.chords.length + 1, `${where(song, page)} lane ${k}`);
    }
  }
  for (const song of own) for (const [k, part] of Object.entries(song.PARTS)) for (const b of part.bars) assert.equal(b.length, 16, `${song.id}: a bar of ${k}`);
  for (const song of own) for (const { page, sec, at } of sung(song)) assert.ok(at < sec.chords.length * 16, `${where(song, page)}: a tune longer than its page`);
});

test('nothing leaves the range of its instrument, and tunes stay where they can be hummed', () => {
  for (const song of own) {
    for (const { page, line, note } of sung(song)) {
      const { roots } = song.RECIPES[line.on]; assert.ok(note >= roots[0] - 5 && note <= roots.at(-1) + 5, `${where(song, page)}: ${line.on} has no ${name(note)}`);
      assert.ok(note >= 48 && note <= 96, `${where(song, page)}: ${name(note)}`);
    }
    for (const [k, p] of Object.entries(song.PARTS)) if (p.low) {
      const { roots } = song.RECIPES[p.on]; assert.ok(p.low[0] >= roots[0] - 5 && p.low[1] <= roots.at(-1) + 5 && p.low[1] - p.low[0] >= 9, `${song.id} ${k}`);
    }
  }
});

test('every note belongs to the key or to its chord, and no long one rubs', () => {
  for (const song of own) for (const { page, line, note, len, chord } of sung(song)) {
    const tones = new Set([chord.bass, chord.five, ...chord.pad].map((m) => m % 12)), pc = note % 12, said = `${where(song, page)}: ${line.on} ${name(note)}`;
    assert.ok(song.KEY.includes(pc) || tones.has(pc), said);
    if (len >= 4) assert.ok(tones.has(pc) || !tones.has((pc + 11) % 12), `${said} rubs`);
  }
});

// ---- The real thing --------------------------------------------------------------------------------------------------------------------------
const blank = () => ({ mode: 'ground', speed: 24, zone: 'other', time: 0, combo: { mult: 1 }, air: null, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } });
async function onAir(id) {
  const bus = new Bus(), audio = new GameAudio(bus), ctx = new Paper(2, 1, 8000), heard = [];
  await audio.attach(ctx); await audio.tuned(id); audio.band.onNote = (what, midi, t, hold, vel, to) => heard.push({ what, midi, t, vel, page: audio.band.name, chime: to === audio.mix.sting || to === audio.mix.line });
  const R = blank(), ride = (seconds, each) => { for (let t = 0; t < seconds; t += 1 / 30) { ctx.currentTime += 1 / 30; R.time += 1 / 30; each?.(R); audio.update(R, 1 / 30); } };
  return { bus, audio, ctx, heard, ride, R };
}
const MUSIC = new Set(['kick', 'snare', 'hat', 'pad', 'sub', 'reese', 'bell', 'voice']);

test('every station plays a whole ride: all zones, an air, a crash, the finish and the board after it', async () => {
  for (const { id } of STATIONS) {
    const { bus, audio, heard, ride, R } = await onAir(id), song = audio.band.song, pages = new Set();
    audio.setScene('run'); bus.emit('start', {});
    const look = () => pages.add(audio.band.name);
    ride(12, look);
    for (const zone of Object.keys(ZONES)) { R.zone = zone; bus.emit('zone', { name: zone }); ride(14, look); }
    bus.emit('takeoff', { big: true }); R.mode = 'air'; R.air = { big: true, eta: 1.6 }; ride(1.6, (r) => { r.air.eta = Math.max(0, r.air.eta - 1 / 30); });
    R.mode = 'ground'; R.air = null; bus.emit('land', { quality: 'perfect', impact: 0.6 }); ride(4, look);
    bus.emit('crash', {}); R.mode = 'crash'; ride(3, look); R.mode = 'ground'; bus.emit('respawn', {}); ride(8, look);
    R.mode = 'finish'; bus.emit('finish', {}); ride(3, look); audio.setScene('results'); ride(20, look);
    assert.equal(audio.errors, 0, `${id} ran into trouble`);
    if (song.SILENT) { assert.deepEqual(heard.filter((n) => MUSIC.has(n.what) && !n.chime), [], `${id} is quiet`); continue; }
    assert.ok(heard.length > 1200, `${id}: ${heard.length} notes`); assert.ok(pages.has('results') && pages.size >= 7, `${id}: ${[...pages]}`);
    for (const n of heard) assert.ok(Number.isFinite(n.t) && n.vel >= 0 && n.vel < 3 && (n.midi === undefined || (n.midi >= 20 && n.midi <= 108)), `${id}: ${JSON.stringify(n)}`);
  }
});

const MOUNTAIN = ['Bunny slope', 'Summit bowl', 'The gully', 'Boulder field', 'Couloir', 'The throat', 'Glades', 'The creek', 'Deadfall', 'Terrain park'];
const fresh = (heard, song) => { // three seconds at a time, as they were played, drums and all: how many there are, and how many different ones
  const { BAR } = song, bar = BAR * Math.round(2.8 / BAR), bars = new Map(); for (const n of heard) { const k = Math.floor(n.t / bar); bars.set(k, `${bars.get(k) || ''} ${n.what}${n.midi ?? ''}`); }
  return [new Set(bars.values()).size, bars.size];
};
test('five minutes do not repeat themselves', async () => {
  for (const { id = 'front' } of loud) {
    const { audio, heard, ride, bus, R } = await onAir(id); audio.setScene('run'); bus.emit('start', {});
    ride(300, () => { R.zone = MOUNTAIN[Math.floor(R.time / 30) % MOUNTAIN.length]; });
    const [news, all] = fresh(heard, audio.band.song); assert.ok(news > all * 0.6, `${id}: ${news} of ${all} bars`);
    assert.ok(new Set(heard.map((n) => n.page)).size >= 6, id);
  }
});

test('the levels made of trees have something new to hear all the way down, on every station', async () => {
  for (const level of LEVELS.filter((l) => l.course?.some((p) => p.stand))) for (const { id = 'front' } of loud) {
    const { audio, heard, ride, bus, R } = await onAir(id), zones = level.course.map((p) => p.zone).filter(Boolean); audio.setScene('run'); bus.emit('start', {});
    ride(100, () => { R.zone = zones[Math.min(zones.length - 1, Math.floor(R.time / 100 * zones.length))]; });
    const [news, all] = fresh(heard, audio.band.song); assert.ok(news > all * 0.7, `${id} on ${level.id}: ${news} of ${all} bars`);
  }
});

test('turning the dial changes the song and leaves the place in it alone', async () => {
  const { audio, ride, bus, R } = await onAir('front'); audio.setScene('run'); R.zone = 'Couloir'; bus.emit('start', {}); ride(20);
  for (const { id } of STATIONS) {
    await audio.tuned(id); ride(3);
    assert.equal(audio.band.song, songOf(id)); assert.equal(audio.band.zone, 'Couloir'); assert.ok(!['title', 'results'].includes(audio.band.name), id);
  }
  await audio.tuned('front'); assert.equal(audio.errors, 0);
});

test('chimes stay in hearing, however high the score climbs', async () => {
  for (const { id } of STATIONS.slice(1)) {
    const { bus, audio, heard, ride } = await onAir(id); audio.setScene('run'); bus.emit('start', {});
    for (let i = 0; i < 120; i++) { bus.emit(['goal', 'bank', 'trick', 'combo'][i % 4], { done: 1 + i % 3, of: 3, points: 5000, mult: 1 + i % 8, kind: 'spin' }); ride(1.3); }
    const top = Math.max(...heard.filter((n) => n.chime && n.midi !== undefined).map((n) => n.midi)); assert.ok(top > 95 && top <= 115, `${id}: up to ${top}`);
  }
});

test('a pause in the middle of a jump holds the bells as well, and they go on with it', async () => {
  for (const { id = 'front' } of loud) {
    const { bus, audio, ride, R } = await onAir(id), { band, mix } = audio; let bells = 0; band.onNote = (what, midi, t, hold, vel, to) => { if (to === mix.halo) bells++; }; // the one place that no filter muffles
    audio.setScene('run'); bus.emit('start', {}); ride(12); bus.emit('takeoff', { big: true }); R.mode = 'air'; R.air = { big: true, eta: 4 };
    const fly = (r) => { r.air.eta -= 1 / 30; }; ride(1.5, fly); assert.ok(bells > 0, `${id}: nothing rings up there`);
    audio.setScene('pause'); ride(0.5); bells = 0; ride(15); assert.equal(bells, 0, `${id}: ${bells} notes in a paused game`);
    audio.setScene('run'); ride(1.5, fly); assert.ok(bells > 0, `${id}: and nothing after it`); assert.equal(audio.errors, 0);
  }
});

test('in a pause the station on the dial can be heard for a while, also when it came in the middle of a jump', async (t) => {
  for (const { id = 'front' } of loud) for (const flying of [true, false]) {
    const { bus, audio, heard, ride, R } = await onAir(id === 'front' ? 'thaw' : 'front'), said = `${id}, ${flying ? 'in the air' : 'on the ground'}: `; let shut = null;
    audio.setScene('run'); bus.emit('start', {}); ride(14); if (flying) { bus.emit('takeoff', { big: true }); R.mode = 'air'; R.air = { big: true, eta: 4 }; ride(1.2, (r) => { r.air.eta -= 1 / 30; }); }
    audio.setScene('pause'); ride(1); t.mock.method(globalThis, 'setTimeout', (fn, ms) => { if (ms > 5000) shut = fn; else queueMicrotask(fn); }); await audio.tune(id); t.mock.restoreAll(); // only the last wait is a long one
    heard.length = 0; ride(9); const n = heard.length; assert.ok(n > 30, `${said}${n} notes to choose by`);
    shut(); ride(0.5); heard.length = 0; ride(8); if (flying) assert.ok(heard.length < n / 3, `${said}${heard.length} notes after it`); assert.equal(audio.errors, 0);
  }
});

test('the chime of the button that starts a ride is heard to its end', async () => {
  for (const { id = 'front' } of loud) {
    const { bus, audio, ride } = await onAir(id), { band } = audio; ride(3);
    for (let k = 0; k < 24; k++) { // at any moment of the music
      ride(1.3 + (k * 7 % 11) / 30); const before = new Set(band.voices); bus.emit('ui', { kind: 'start' }); const chime = band.voices.filter((v) => !before.has(v));
      assert.ok(chime.length >= 3, `${id}: ${chime.length} notes`); bus.emit('start', {}); audio.setScene('run'); assert.equal(chime.filter((v) => !v.end).length, 0, `${id}: notes torn off`);
      ride(0.7); audio.setScene('title');
    }
  }
});

test('in a cloud the band plays from behind it, and out of it nothing is missing', async () => {
  for (const { id = 'front' } of loud) {
    const { bus, audio, ride, R } = await onAir(id), { mix } = audio, { shut } = mix; let lid = 20000; mix.shut = function (f, ...a) { lid = f; return shut.call(this, f, ...a); };
    audio.setScene('run'); bus.emit('start', {}); ride(8); assert.equal(lid, 20000, id);
    let last = lid; for (let w = 0; w <= 1; w += 0.02) { audio.white = Math.min(w, 1); ride(1 / 30); assert.ok(lid <= last, `${id}: ${lid} after ${last}`); last = lid; } audio.white = 1; ride(0.1); assert.equal(Math.round(lid), 900, `${id}: deep in it`);
    bus.emit('takeoff', { big: true }); R.mode = 'air'; R.air = { big: true, eta: 1 }; ride(0.6, (r) => { r.air.eta -= 1 / 30; }); assert.equal(lid, 420, `${id}: a jump has a lid of its own`);
    R.mode = 'ground'; R.air = null; bus.emit('land', { quality: 'perfect', impact: 0.6 }); ride(1); assert.equal(Math.round(lid), 900, `${id}: and then the cloud is still there`);
    audio.setScene('pause'); ride(0.3); assert.equal(lid, 360); audio.setScene('run'); ride(0.3); assert.equal(Math.round(lid), 900, `${id}: also after a pause`);
    audio.white = 0; ride(0.1); assert.equal(lid, 20000, `${id}: out of it`); audio.white = 1; ride(0.1); audio.setScene('results'); ride(0.2); assert.equal(lid, 20000, `${id}: no cloud over the board at the end`);
    let echo = 1; mix.wash.gain.setTargetAtTime = (v) => { echo = v; }; audio.setScene('run'); bus.emit('start', {}); ride(1); assert.equal(echo.toFixed(1), '1.6'); audio.setScene('pause'); ride(0.3); audio.setScene('results'); ride(0.3);
    assert.equal(echo, 1, `${id}: nor its echo, also when the run was ended from a pause`); assert.equal(audio.errors, 0);
  }
});

test('whoever ends a run in the middle of a jump hears the music of the board, not the one up in the air', async () => {
  for (const { id = 'front' } of loud) {
    const { bus, audio, ride, R } = await onAir(id), { band, mix } = audio, { shut } = mix; let lid = 0; mix.shut = function (f, ...a) { lid = f; return shut.call(this, f, ...a); };
    audio.setScene('run'); bus.emit('start', {}); ride(12); bus.emit('takeoff', { big: true }); R.mode = 'air'; R.air = { big: true, eta: 4 }; ride(0.5, (r) => { r.air.eta -= 1 / 30; }); assert.ok(band.floating, `${id}: not up there`); assert.equal(lid, 420);
    audio.setScene('pause'); ride(1); audio.setScene('results'); ride(6); assert.ok(!band.floating, `${id}: it still hangs in the air`); assert.equal(lid, 20000, `${id}: and is muffled`); assert.equal(band.name, 'results'); assert.equal(audio.errors, 0);
  }
});

test('instruments that could not be made are tried again', async () => {
  const { audio } = await onAir('front'), { bank } = audio, { load } = bank;
  bank.load = async () => { throw new Error('no memory'); }; await assert.rejects(bank.own(songOf('thaw')));
  bank.load = load; await bank.own(songOf('thaw')); assert.ok(bank.got['thaw.kick']);
});

test('going round the dial keeps the instruments of the last few stations only, and coming back makes them again', async () => {
  const { audio, ride, bus } = await onAir('front'), { bank } = audio, held = () => new Set(Object.keys(bank.got).filter((k) => k.includes('.')).map((k) => k.split('.')[0]));
  audio.setScene('run'); bus.emit('start', {});
  for (const { id } of [...STATIONS, ...STATIONS, STATIONS[1]]) {
    await audio.tuned(id); ride(2); assert.ok(held().size <= 3, `${id}: ${[...held()]}`);
    for (const key of Object.values(songOf(id).OWN || {})) assert.ok(bank.got[key], `${id}: ${key}`);
  }
  assert.ok(held().has(STATIONS[1].id)); assert.equal(audio.errors, 0);
});

// ---- The player's own ------------------------------------------------------------------------------------------------------------------------
test('the shelf takes songs, leaves the rest, and shuffles without losing any', () => {
  const shelf = new Shelf(), file = (n, type = 'audio/mpeg') => ({ name: n, type });
  assert.equal(shelf.fill([file('a_song.mp3'), file('notes.txt', 'text/plain'), file('b.flac', ''), file('c.ogg')]), 3);
  assert.equal(shelf.title, 'a song'); shelf.shuffle = true; shelf.sort();
  assert.deepEqual([...shelf.order].sort(), [0, 1, 2]); shelf.shuffle = false; shelf.sort(); assert.deepEqual(shelf.order, [0, 1, 2]);
  assert.equal(shelf.fill([]), 0); assert.equal(shelf.title, '');
});

test('the choice is saved, and restored on the next visit; the files are not, so the station before them is', async () => {
  globalThis.matchMedia ||= () => ({ matches: false });
  const { Game } = await import('../js/game.js'), { Dial } = await import('../js/dial.js'), kept = {}, log = [], { tidy, save } = Game.prototype;
  const dial = { stations: STATIONS, id: 'front', has: 0, turn(id) { this.id = id; }, show() {}, known: Dial.prototype.known, next: Dial.prototype.next };
  const game = { settings: { station: 'front' }, had: { station: '"front"' }, store: { get: (k, d) => kept[k] ?? d, set: (k, v) => { kept[k] = JSON.parse(JSON.stringify(v)); } }, tidy, save, tune: Game.prototype.tune, ui: { dial, sound() {} }, audio: { tune: (id) => log.push(id) } };
  game.tune(dial.next()); assert.equal(kept.settings.station, 'thaw'); assert.equal(dial.id, 'thaw'); assert.deepEqual(log, ['thaw']);
  game.tune('own'); assert.equal(kept.settings.station, 'thaw'); assert.equal(dial.id, 'own');
  assert.equal(dial.known(kept.settings.station), 'thaw'); assert.equal(dial.known('own'), 'front'); assert.equal(dial.known('a station that closed'), 'front'); assert.equal(dial.known(undefined), 'front');
});

test('on the ride the knob goes all the way round, and past the shelf while it is empty', async () => {
  const { Dial } = await import('../js/dial.js'), round = (has) => { const d = { stations: STATIONS, id: 'front', has, next: Dial.prototype.next }, seen = []; do { d.id = d.next(); seen.push(d.id); } while (d.id !== 'front' && seen.length <= STATIONS.length); return seen; };
  assert.equal(round(0).length, STATIONS.length - 1); assert.ok(!round(0).includes('own')); assert.equal(round(3).length, STATIONS.length);
  const d = { stations: STATIONS, id: 'front', has: 0, next: Dial.prototype.next }; assert.equal(d.next(-1, true), 'own'); d.id = 'own'; assert.equal(d.next(), 'front');
});
