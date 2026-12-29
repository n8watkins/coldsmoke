// The radio itself: which song comes when, how one gives way to another, what is kept in memory and from one visit to the next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { onAir } from './paper.mjs';

const { readSong, songOf } = await import('../js/audio.js');
const { STATIONS, songsOf, homeOf } = await import('../js/stations.js');
const { Order } = await import('../js/order.js');

const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const everything = songsOf('all').map((s) => s.id); await Promise.all(everything.map(readSong));
// A dial that does not exist: how many songs each of its stations has.
const invented = (counts, seed = 7) => {
  const dial = counts.map((n, i) => Array.from({ length: n }, (_, k) => `${i}-${k}`));
  return new Order({ list: (id) => (id === 'all' ? dial.flat() : dial[id]), home: (song) => song.split('-')[0], random: dice(seed) });
};
const home = (song) => song.split('-')[0];

// ---- What comes next ------------------------------------------------------------------------------------------------------------------------------
test('all stations, shuffled: every song once in a round, and never two of one station in a row', () => {
  for (let seed = 1; seed < 60; seed++) for (const counts of [[3, 3, 2], [1, 1, 1, 1, 1], [3, 3, 3, 3, 3, 3, 3, 3, 3], [5, 1, 4], [2, 6, 3, 4, 5, 3, 3, 4, 2, 3, 3, 2]]) {
    const order = invented(counts, seed), all = counts.reduce((a, b) => a + b), row = [order.open('all')]; assert.equal(row[0], '0-0', 'it begins with the song that is there first');
    for (let i = 1; i < all * 3; i++) { const said = order.next; assert.equal(order.next, said, 'it does not change its mind'); assert.equal(order.step(), said); row.push(said); }
    for (let r = 0; r < 3; r++) assert.equal(new Set(row.slice(r * all, (r + 1) * all)).size, all, `${counts}: round ${r}`);
    for (let i = 1; i < row.length; i++) assert.notEqual(home(row[i]), home(row[i - 1]), `${counts}, seed ${seed}: ${row.slice(i - 3, i + 2)}`);
  }
});

test('a station plays its songs in turn, goes on where it was, and shuffles if asked to', () => {
  const order = invented([3, 4]); order.open('1'); const first = order.song;
  assert.deepEqual([first, order.step(), order.step(), order.step(), order.step()], ['1-0', '1-1', '1-2', '1-3', '1-0']);
  order.step(); order.turn('0'); assert.equal(order.song, '0-0'); order.turn('1'); assert.equal(order.song, '1-2', 'after the one that was on last there');
  order.mix(true); const round = new Set([order.song]); for (let i = 0; i < 3; i++) round.add(order.step()); assert.equal(round.size, 4);
});

test('back and forth again: the same songs, the other way round', () => {
  const order = invented([3, 3, 3], 11), row = [order.open('all')]; for (let i = 0; i < 5; i++) row.push(order.step());
  const back = []; for (let i = 0; i < 5; i++) back.push(order.step(-1)); assert.deepEqual(back, row.slice(0, 5).reverse());
  const forth = []; for (let i = 0; i < 5; i++) forth.push(order.step()); assert.deepEqual(forth, row.slice(1));
  const alone = invented([3]); alone.open('0'); assert.equal(alone.step(-1), '0-2', 'before the first comes the last');
});

test('a song that cannot be had is left out until somebody asks for it by name', () => {
  const order = invented([2, 2, 2], 5); order.open('all'); order.lost('1-0'); const row = []; for (let i = 0; i < 12; i++) row.push(order.step());
  assert.ok(!row.includes('1-0')); order.pick('1-0'); assert.equal(order.song, '1-0');
  const poor = invented([1]); poor.open('0'); poor.lost('0-0'); assert.equal(poor.next, '0-0', 'better the only one than nothing');
});

test('or until the time is over for which it was said to be out of reach', () => {
  const order = invented([2, 2], 9); let now = 1000; order.clock = () => now; order.open('all'); order.lost('1-0', 500); order.avoid(['0-1', '1-0'], 200); assert.deepEqual(order.list(), ['0-0', '1-1']); assert.equal(order.next, '1-1');
  now = 1300; assert.deepEqual(order.list(), ['0-0', '0-1', '1-1'], 'a shorter time does not cut short a longer one'); now = 1501; assert.deepEqual(order.list(), ['0-0', '0-1', '1-0', '1-1']);
  const plans = order.next; order.avoid([plans], 100); assert.notEqual(order.next, plans, 'what was to come next is thought over again');
});

test('a station whose other songs are all out of reach comes back to them as soon as it can', () => {
  const order = invented([3]); let now = 1000; order.clock = () => now; order.open('0'); order.lost('0-1', 200); order.lost('0-2', 200); assert.equal(order.next, order.song, 'nothing else is there');
  now = 1300; assert.equal(order.next, '0-1', 'and that was not for ever'); order.lost('0-1', 1e6); order.lost('0-2', 1e6); assert.equal(order.next, order.song); order.again(); assert.equal(order.step(), '0-1', 'nor for somebody who asks');
});

// ---- One song after another -----------------------------------------------------------------------------------------------------------------------
// A game on the snow: the radio as a visit finds it, with `said` for everything it tells the interface.
async function visit({ dial = 'all', heard = {}, been = [], shuffle = false } = {}) {
  const said = [], it = await onAir(null, { live: true, before: ({ tuner }) => { tuner.order.random = dice(3); tuner.remember({ dial, heard, been, shuffle }); tuner.onSong = (e) => said.push(e.song); } });
  const { audio, bus, ride, R } = it, drop = async () => { audio.setScene('run'); R.mode = 'ground'; R.time = 0; bus.emit('start', {}); await ride(1); };
  const home = async () => { R.mode = 'finish'; bus.emit('finish', {}); await ride(6); audio.setScene('results'); await ride(3); };
  // The hiss between two stations takes its second of real time.
  const there = async () => { for (let i = 0; i < 90; i++) { await new Promise((ok) => { setTimeout(ok, 40); }); await ride(0.2); if (!audio.tuner.busy) break; } await ride(1); };
  return { ...it, said, drop, home, there, tuner: audio.tuner, order: audio.tuner.order };
}

test('nobody waits for the first sound: a visit begins with the song that is there anyway', async () => {
  const { audio, order, said } = await visit(); assert.equal(audio.band.song.id, everything[0]); assert.equal(order.station, 'all'); assert.equal(audio.onair, 1); assert.deepEqual(said, [everything[0]]);
  const again = await visit({ dial: 'thaw' }); assert.equal(again.audio.onair, 0, 'whoever left the dial somewhere else hears nothing of it');
  await again.tuner.through(true); assert.equal(again.audio.band.song.id, 'thaw'); assert.equal(again.audio.onair, 1);
});

test('every run begins with another song than the last one', async () => {
  const { audio, drop, home, ride, said } = await visit(), begun = [];
  await ride(4); for (let run = 0; run < 6; run++) { await drop(); begun.push(audio.band.song.id); assert.ok(['intro', 'dropin'].includes(audio.band.name), audio.band.name); await ride(30); await home(); }
  for (let i = 1; i < begun.length; i++) assert.notEqual(begun[i], begun[i - 1], begun.join(' ')); assert.equal(new Set(begun.slice(0, everything.length)).size, Math.min(6, everything.length), `all of them before one comes again: ${begun.join(' ')}`);
  assert.equal(begun[0], everything[0], 'the first run keeps what is on the title page, nobody has ridden to it yet'); assert.deepEqual([...new Set(said)], [...new Set(begun)], 'and each has been announced'); assert.equal(audio.errors, 0);
});

test('nor with the song that was on at the end of the last visit', async () => {
  const before = everything.slice(0, 1), { audio, drop, ride } = await visit({ been: before, heard: { front: before[0] } });
  await ride(4); await drop(); assert.notEqual(audio.band.song.id, before[0]); assert.equal(audio.errors, 0);
});

test('a song hands over by itself after three minutes, at the end of a page and without a hole', async () => {
  const { audio, drop, ride, heard, bus, R } = await visit(), { band } = audio; await ride(4); await drop();
  const first = band.song.id, start = heard.length, seen = []; let was = band.song.id, turned = [];
  const zones = ['Summit bowl', 'Boulder field', 'Couloir', 'Glades', 'Terrain park'];
  await ride(420, () => { R.zone = zones[Math.floor(R.time / 25) % zones.length]; if (band.song.id !== was) { turned.push(R.time); was = band.song.id; seen.push(was); } });
  assert.ok(turned.length === 2, `${turned.map(Math.round)}`); assert.ok(turned[0] > 178 && turned[0] < 212, `after ${turned[0]} s`); assert.ok(turned[1] - turned[0] > 178 && turned[1] - turned[0] < 212); assert.notEqual(seen[0], first);
  const notes = heard.slice(start).filter((n) => !n.chime).sort((a, b) => a.t - b.t); let hole = 0; for (let i = 1; i < notes.length; i++) hole = Math.max(hole, notes[i].t - notes[i - 1].t);
  assert.ok(hole < 2.4, `${hole} s without a note`); assert.equal(audio.errors, 0);
});

test('never in the air, in a crash, on the lead home or while time stands still', async () => {
  const { audio, drop, ride, bus, R } = await visit(), { band, tuner } = audio; await ride(4); await drop(); await ride(20); const id = band.song.id, due = () => { tuner.from = -1e3; };
  due(); bus.emit('takeoff', { big: true }); R.mode = 'air'; R.air = { big: true, eta: 9 }; await ride(25); assert.equal(band.song.id, id, 'in the air');
  tuner.from = audio.ctx.currentTime; await ride(0.2); R.mode = 'ground'; R.air = null; bus.emit('land', { quality: 'perfect', impact: 0.5 }); bus.emit('crash', {}); R.mode = 'crash'; due(); await ride(25); assert.equal(band.song.id, id, 'in a crash');
  R.mode = 'ground'; bus.emit('respawn', {}); band.hold(); await ride(25); assert.equal(band.song.id, id, 'while time stands still'); band.resume();
  R.zone = 'Terrain park'; bus.emit('zone', { name: R.zone }); await ride(2); R.mode = 'finish'; bus.emit('finish', {}); await ride(6); assert.equal(band.song.id, id, 'on the way home'); assert.equal(audio.errors, 0);
});

test('whoever jumps all the time gets the next song with a landing', async () => {
  const { audio, drop, ride, heard, bus, R } = await visit(), { band } = audio; await ride(4); await drop(); const turned = []; let was = band.song.id, off = 0;
  await ride(420, () => { // eight seconds on the snow and three in the air, so no page is ever played to its end
    const at = R.time % 8; if (at < 5 && R.mode === 'air') { R.mode = 'ground'; R.air = null; bus.emit('land', { quality: 'clean', impact: 0.4 }); off = R.time; } else if (at >= 5 && R.mode === 'ground') { R.mode = 'air'; bus.emit('takeoff', { big: true }); } if (R.mode === 'air') R.air = { big: true, eta: 8 - at };
    if (band.song.id !== was) { turned.push({ after: R.time, landed: R.time - off }); was = band.song.id; }
  });
  assert.ok(turned.length >= 2, `${turned.length} times`); assert.ok(turned[0].after > 178 && turned[0].after < 240 && turned[1].after - turned[0].after < 240, JSON.stringify(turned)); assert.ok(turned.some((e) => e.landed < 0.2), 'on the landing itself');
  assert.ok(heard.some((n) => n.song === was)); assert.equal(audio.errors, 0);
});

test('the next song, at any time: the old one plays on until the new one is there, and then it drops', async () => {
  const { audio, drop, ride, heard, order } = await visit(), { band } = audio; await ride(4); await drop(); await ride(20);
  for (let i = 0; i < 4; i++) {
    const was = band.song.id, next = order.next, at = heard.length; audio.skip(1); assert.equal(order.song, next); assert.equal(audio.onair, 1, 'no hiss'); await ride(3);
    assert.equal(band.song.id, next); assert.notEqual(next, was); assert.ok(heard.slice(at).some((n) => n.song === next)); assert.ok(audio.band.landed, 'with a tune worth skipping for');
  }
  const here = order.song; audio.skip(-1); await ride(3); audio.skip(1); await ride(3); assert.equal(band.song.id, here, 'back, and on again');
  audio.skip(1); audio.skip(1); audio.skip(1); const last = order.song; await ride(4); assert.equal(band.song.id, last, 'somebody in a hurry gets the last one asked for'); assert.equal(audio.errors, 0);
});

test('a song that is out of reach is passed over, and the music goes on', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { audio, drop, ride, tuner, order } = await visit({ been: [] }), { read } = tuner; await drop(); await ride(5);
  tuner.read = async (id) => { if (id === 'bolts' || id === 'thaw') throw new Error('no network'); return read(id); };
  tuner.plan = null; for (let i = 0; i < 8; i++) { audio.skip(1); await ride(3); assert.ok(!['bolts', 'thaw'].includes(audio.band.song.id)); assert.equal(audio.band.song.id, order.song); }
  audio.tune('thaw'); for (let i = 0; i < 12; i++) { await new Promise((ok) => { setTimeout(ok, 100); }); await ride(0.5); }
  assert.equal(audio.onair, 1, 'a station without a song that works gives way'); assert.equal(audio.errors, 0, 'and the sound is not to blame'); assert.ok(!audio.dead);
});

// The same visit, with a line that can be cut and a clock that can be put forward.
async function lined(how) {
  const it = await visit(how), { tuner, order } = it, { read } = tuner, line = { down: false, stalls: false, now: 0, lost: 0, asked: 0 }, here = new Set(); order.clock = () => performance.now() + line.now; tuner.onLost = () => { line.lost++; };
  tuner.read = async (id) => { line.asked++; if (here.has(id)) return read(id); if (line.stalls) return new Promise(() => {}); if (line.down) throw new TypeError('Failed to fetch dynamically imported module'); here.add(id); return read(id); }; // a file that has come once is here
  return { ...it, line, here };
}
test('a line that is gone for a moment costs a moment: soon every song can come again', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { audio, drop, ride, order, line, here } = await lined(), { band } = audio; await ride(4); await drop(); for (let i = 0; i < 3; i++) { audio.skip(1); await ride(3); }
  line.down = true; for (let i = 0; i < 4; i++) { audio.skip(1); await ride(3); assert.ok(here.has(band.song.id)); assert.equal(band.song.id, order.song, 'what the page says is what plays'); assert.equal(audio.onair, 1); }
  line.down = false; line.now += 21e3; assert.equal(order.list('all').length, everything.length, 'nothing is left out any more'); const seen = new Set(); for (let i = 0; i < everything.length * 2; i++) { audio.skip(1); await ride(2); seen.add(band.song.id); }
  assert.equal(seen.size, everything.length); assert.equal(audio.errors, 0);
});

test('nor does it leave a station with one song for good', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { audio, drop, ride, there, order, line } = await lined(), { band, tuner } = audio; await ride(4); await drop(); tuner.rests = Infinity; audio.tune('thaw'); await there(); const { id } = band.song; line.down = true;
  for (let i = 0; i < 2; i++) { tuner.rests = 0; await ride(4); } assert.equal(order.next, id, 'both of the others have been tried and are resting');
  line.down = false; line.now += 21e3; tuner.rests = 0; await ride(4); assert.notEqual(order.next, id); assert.equal(tuner.plan?.song?.id, order.next, 'the next one is being made again'); tuner.from = -1e3; await ride(40); assert.notEqual(band.song.id, id); assert.equal(audio.errors, 0);
});

test('with nothing to be had, the song that was on plays on, or comes back, and the player is told', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { audio, drop, ride, there, order, line, tuner } = await lined(), { band } = audio; line.down = true; await ride(4); await drop(); await ride(5); const { id } = band.song, began = band.began, { asked } = line;
  audio.skip(1); await ride(3); assert.equal(band.song.id, id); assert.equal(band.began, began, 'it has not even stopped'); assert.equal(order.song, id); assert.ok(line.lost > 0); assert.ok(line.asked - asked <= 6, `${line.asked - asked} files asked for`); assert.ok(!tuner.busy && !tuner.hiss);
  for (const station of ['whumpf', 'thaw']) { audio.tune(station); await there(); assert.equal(audio.onair, 1); assert.deepEqual([order.station, order.song, band.song.id], ['all', id, id], 'back to where it was'); assert.ok(!tuner.busy && !tuner.hiss); }
  line.down = false; line.now += 21e3; audio.tune('whumpf'); await there(); assert.equal(order.station, 'whumpf'); assert.equal(band.song.id, order.song); assert.equal(audio.errors, 0);
});

test('a file that never comes is not waited for for ever', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { audio, drop, ride, order, line, tuner } = await lined(), { band } = audio; await ride(4); await drop(); audio.skip(1); await ride(3); const real = globalThis.setTimeout, waits = []; line.stalls = true;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...a) => { if (ms > 1500) waits.push(ms); return real(fn, ms > 1500 ? 30 : ms, ...a); });
  audio.tune('chair'); for (let i = 0; i < 30; i++) { await new Promise((ok) => { real(ok, 60); }); await ride(0.2); }
  assert.equal(audio.onair, 1); assert.ok(!tuner.busy && !tuner.hiss); assert.equal(band.song.id, order.song); assert.ok(waits.reduce((a, b) => a + b, 0) < 45e3 && Math.max(...waits) <= 9000, waits.join(' ')); assert.equal(audio.errors, 0);
});

test('without memory for new instruments the music goes on with what is there, and the sound stays in hand', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { audio, drop, ride, there, order, tuner } = await visit(), { band, bank, mix } = audio, { cook } = bank; await ride(4); await drop(); audio.skip(1); await ride(3); const two = new Set(tuner.kept.map((s) => s.id));
  bank.cook = async () => { throw new RangeError('no memory'); }; for (let i = 0; i < 9; i++) { if (i % 3 === 2) audio.tune(['bolts', 'all', 'cabin'][(i - 2) / 3]); else audio.skip(1); await there(); assert.ok(two.has(band.song.id) || !Object.keys(bank.list(band.song)).length, band.song.id); assert.equal(band.song.id, order.song); assert.equal(audio.onair, 1); assert.ok(!tuner.hiss && !tuner.busy); }
  assert.equal(audio.errors, 0, 'the sound is not to blame'); assert.ok(!audio.dead); let loud = 1; mix.mute.set = (v) => { loud = v; }; audio.setMuted(true); assert.equal(loud, 0, 'and can be turned off');
  audio.setMuted(false); bank.cook = cook; order.clock = () => performance.now() + 301e3; assert.equal(order.list('all').length, everything.length, 'later they are tried again');
});

test('one of their own songs at a time, however long a phone takes to unpack it', async (t) => {
  const { audio, ride, there } = await visit(), { ctx } = audio, alive = [], unpacked = []; t.mock.method(URL, 'createObjectURL', () => 'blob:it'); t.mock.method(URL, 'revokeObjectURL', () => {}); const { Audio } = globalThis;
  globalThis.Audio = class { paused = true; ended = false; play() { return Promise.reject(Object.assign(new Error('only from inside a tap'), { name: 'NotAllowedError' })); } pause() {} load() {} removeAttribute() {} };
  try {
    const make = ctx.createBufferSource, unpack = ctx.decodeAudioData; ctx.decodeAudioData = (name) => new Promise((ok) => { unpacked.push(() => ok({ duration: 200, name })); });
    ctx.createBufferSource = function () { const s = make.call(this), { start, stop } = s; s.start = (...a) => { if (s.buffer?.name) alive.push(s.buffer.name); return start?.apply(s, a); }; s.stop = (...a) => { if (s.buffer?.name) alive.splice(alive.indexOf(s.buffer.name), 1); return stop?.apply(s, a); }; return s; };
    audio.shelf.fill(['a', 'b', 'c'].map((name) => ({ name: `${name}.mp3`, type: 'audio/mpeg', arrayBuffer: async () => name }))); audio.tune('own'); await there(); audio.skip(1); await ride(0.2); audio.skip(-1); await ride(0.2);
    for (const done of unpacked.splice(0)) done(); await ride(0.5); assert.deepEqual(alive, ['a'], 'asked for twice, and played once'); audio.skip(1); await ride(0.2); for (const done of unpacked.splice(0)) done(); await ride(0.5); assert.deepEqual(alive, ['b']);
    audio.tune('front'); await there(); assert.deepEqual(alive, []); assert.equal(audio.errors, 0);
  } finally { globalThis.Audio = Audio; }
});

test('a sound that nobody steers any more is silent', async (t) => {
  t.mock.method(console, 'warn', () => {}); const { audio, ride } = await visit(); await ride(1); let cut = 0; audio.mix.master.disconnect = () => { cut++; }; audio.band.run = () => { throw new Error('broken'); };
  await ride(3); assert.ok(audio.dead); assert.equal(cut, 1);
});

test('whoever has no music on and asks for the next song gets some', async () => {
  const { audio, drop, ride, there, order } = await visit({ dial: 'none' }); await ride(4); await audio.tuner.through(true); assert.equal(audio.band.song.id, 'none'); await drop(); audio.skip(1); await there(); assert.equal(order.station, 'all'); assert.ok(everything.includes(audio.band.song.id)); assert.equal(audio.onair, 1); assert.equal(audio.errors, 0);
});

test('whoever chooses by ear hears the main tune, and afterwards the music is back where it was', async () => {
  const { audio, drop, ride, home } = await visit(), { band } = audio; await ride(3); assert.equal(band.name, 'title');
  audio.listen(true); await ride(2); assert.equal(band.name, 'fall'); audio.skip(1); await ride(3); assert.equal(band.name, 'fall'); assert.ok(band.heat > 0.8);
  audio.listen(false); await ride(3); assert.equal(band.name, 'title'); await drop(); await ride(20); const { zone } = band; audio.setScene('pause'); await ride(1);
  audio.listen(true); await ride(2); assert.equal(band.name, 'fall'); audio.listen(false); await ride(1); assert.ok(!['title', 'results'].includes(band.name)); assert.equal(band.zone, zone);
  audio.setScene('run'); await ride(5); await home(); audio.listen(true); await ride(2); assert.equal(band.name, 'fall'); audio.listen(false); await ride(2); assert.equal(band.name, 'results'); assert.equal(audio.errors, 0);
});

// ---- What is kept in memory -----------------------------------------------------------------------------------------------------------------------
test('what is on and what comes next is kept, the rest only while there is room, and what the first song needs always', async () => {
  const { audio } = await onAir('front'), { bank } = audio, common = Object.keys(bank.got).length, of = (id) => Object.keys(bank.got).filter((n) => n.startsWith(`${id}.`)).length;
  const four = ['thaw', 'bolts', 'groomer', 'boots']; for (const id of four) assert.ok(await bank.own(songOf(id)));
  const one = bank.size(Object.keys(bank.list(songOf('thaw')))); assert.ok(one > 0); const [thaw, bolts, groomer, boots] = four.map(songOf);
  bank.keep([thaw, bolts, groomer, boots], 1e12); for (const id of four) assert.ok(of(id), id);
  bank.keep([thaw, bolts, groomer, boots], 0); assert.ok(of('thaw') && of('bolts'), 'these two whatever they take'); assert.ok(!of('groomer') && !of('boots')); assert.ok(bank.has(thaw) && !bank.has(boots));
  bank.keep([songOf('front')], 0); assert.equal(Object.keys(bank.got).length, common); assert.ok(bank.has(songOf('front')));
  assert.ok(await bank.own(boots)); assert.ok(of('boots'), 'and it is made again when somebody wants it');
});

test('songs of one band share their instruments, chords with the same notes included', async () => {
  const { audio } = await onAir('front'), { bank } = audio, thaw = songOf('thaw'), [name] = Object.keys(thaw.CHORDS);
  const other = { ...thaw, id: 'thaw-9', BAND: 'thaw', CHORDS: Object.fromEntries(Object.entries(thaw.CHORDS).map(([k, c]) => [`x${k}`, c])), SECTIONS: Object.fromEntries(Object.entries(thaw.SECTIONS).map(([k, s]) => [k, { ...s, chords: s.chords.map((c) => `x${c}`) }])) };
  await bank.own(thaw); const before = Object.keys(bank.got), made = before.length; let cooked = 0; const { cook } = bank; bank.cook = (...a) => { cooked++; return cook.apply(bank, a); };
  assert.ok(await bank.own(other)); assert.equal(cooked, 0); assert.equal(Object.keys(bank.got).length, made); for (const n of Object.values(other.OWN)) assert.ok(bank.got[n], n);
  const alone = { ...other, id: 'elsewhere', BAND: undefined }; await bank.own(alone); assert.ok(cooked > 0, 'a song without a band is one by itself'); assert.ok(thaw.CHORDS[name]);
});

test('what is being made for somebody stays until it is all there, however often things are tidied up meanwhile', async () => {
  const { audio } = await onAir('front'), { bank } = audio, { cook } = bank; bank.cook = async (...a) => { const all = await cook.apply(bank, a); setImmediate(() => bank.keep([songOf('front')], 0)); await new Promise(setImmediate); return all; };
  assert.ok(await bank.own(songOf('thaw'))); assert.ok(bank.has(songOf('thaw'))); bank.keep([songOf('front')], 0); assert.ok(!bank.has(songOf('thaw')), 'and then it goes like everything else');
});

test('on a long way round the dial memory does not grow', async () => {
  const { audio, drop, ride } = await visit(), { bank, tuner } = audio; audio.lite = true; await drop(); const most = new Set();
  for (let i = 0; i < 12; i++) { audio.skip(1); await ride(4); most.add(new Set(Object.keys(bank.owned).map((n) => n.split('.')[0])).size); assert.ok(bank.has(audio.band.song)); }
  assert.ok(tuner.kept.length <= everything.length); assert.equal(audio.errors, 0);
});

// ---- From one visit to the next ---------------------------------------------------------------------------------------------------------------------
const { Game } = await import('../js/game.js');
const tidy = (saved) => { const game = { had: saved, store: { get: () => saved, set() {} } }; return Game.prototype.tidy.call(game, saved) || game.settings; };

test('whoever has not chosen a station since there are many songs gets all of them', () => {
  assert.equal(tidy({}).dial, 'all'); assert.equal(tidy({ station: 'front' }).dial, 'all', 'that was not a choice'); assert.equal(tidy({ station: 'thaw', music: 0.4 }).dial, 'all'); assert.equal(tidy({ station: 'thaw', music: 0.4 }).music, 0.4);
  assert.equal(tidy({ station: 'front', dial: 'thaw' }).dial, 'thaw'); assert.equal(tidy({ dial: 'front' }).dial, 'front', 'this one was'); assert.equal(tidy({ dial: 'none' }).dial, 'none');
  for (const dial of ['own', 'a station that closed', 7, null, {}]) assert.equal(tidy({ dial }).dial, 'all', String(dial));
  for (const [heard, been] of [[7, 'x'], [[], {}], [{ thaw: 3 }, [1]], [null, null]]) { const s = tidy({ heard, been }); assert.deepEqual([s.heard, s.been], [{}, []]); }
});

test('the choice is saved with what was on; the files are not, so the station before them is', async () => {
  const kept = [], turned = [], { playing } = Game.prototype, { tuner } = (await visit()).audio;
  const game = { settings: { dial: 'all' }, ui: { dial: { turn: (...a) => turned.push(a), write() {}, show() {} } }, audio: { tuner, shelf: tuner.shelf }, playing, save() { kept.push(JSON.parse(JSON.stringify(this.settings))); } };
  tuner.order.turn('bolts'); game.playing({ station: 'bolts', song: 'bolts', asked: true }); assert.equal(kept.at(-1).dial, 'bolts'); assert.equal(kept.at(-1).heard.bolts, 'bolts'); assert.deepEqual(turned.at(-1), ['bolts', 'bolts']);
  tuner.order.turn('own'); game.playing({ station: 'own', song: 'own', asked: true }); assert.equal(kept.at(-1).dial, 'bolts'); assert.ok(!('own' in kept.at(-1).heard)); assert.deepEqual(tidy(kept.at(-1)).dial, 'bolts');
  tuner.order.turn('thaw'); game.playing({ station: 'thaw', song: 'thaw', asked: true }); tuner.order.turn('front'); game.playing({ station: 'front', song: 'front', asked: false }); assert.equal(kept.at(-1).dial, 'thaw', 'a station that is out of reach today is still the one that was chosen');
});

test('a visit goes on in the round of the last one', async () => {
  const a = await visit(); await a.ride(4); await a.drop(); for (let i = 0; i < 2; i++) { a.audio.skip(1); await a.ride(3); }
  const { heard, been } = a.tuner.memory; assert.equal(been.length, 3); const b = await visit({ heard, been }); await b.ride(4); await b.drop(); assert.ok(!been.includes(b.audio.band.song.id), `${b.audio.band.song.id} was on already: ${been}`);
});

// ---- Everybody finds it ---------------------------------------------------------------------------------------------------------------------------
test('every song that can be chosen can be read, and knows where it belongs', async () => {
  for (const s of STATIONS) for (const l of songsOf(s.id)) { assert.equal((await readSong(l.id)).id, l.id); assert.ok(homeOf(l.id).songs.includes(l)); }
  assert.equal(songOf('thaw').id, 'thaw'); assert.equal(songOf('none').SILENT, true);
});
