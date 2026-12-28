// The governor against pretend displays and graphics cards: it must reach a smooth frame rate, not blur the picture for nothing, and settle.
import assert from 'node:assert/strict';
import { rng } from '../js/math.js';
globalThis.matchMedia = () => ({ matches: false });
const { Governor } = await import('../js/game.js');

// hz: how often the screen refreshes. cost: GPU ms at full resolution. fixed: ms per frame that resolution cannot change.
function ride({ hz = 60, cost, fixed = 1, seconds = 40, floor = 0.5 }) {
  const g = new Governor(floor, false), slot = 1000 / hz; let changes = 0, late = 0, n = 0;
  for (let t = 0; t < seconds;) {
    const need = cost * g.scale * g.scale + fixed, dt = Math.max(1, Math.ceil(need / slot - 1e-6)) * slot / 1000;
    if (g.update(dt) && t > seconds * 0.6) changes++;
    t += dt; if (t > seconds * 0.6) { n++; if (dt * 1000 > slot * 1.5) late++; }
  }
  return { scale: g.scale, fps: hz * (1 - late / n) + (hz / 2) * (late / n), changes, late: late / n, stuck: g.stuck };
}
const say = (what, r) => console.log(`${what.padEnd(46)} scale ${r.scale.toFixed(2)}  late frames ${(r.late * 100).toFixed(0)}%  size changes once settled ${r.changes}`);
let r;
r = ride({ cost: 5 }); say('fast card, 60 Hz', r); assert(r.scale === 1 && r.changes === 0);
r = ride({ cost: 5, hz: 144 }); say('fast card, 144 Hz', r); assert(r.scale > 0.95);
r = ride({ cost: 24 }); say('slow card, 60 Hz', r); assert(r.late < 0.05 && r.scale >= 0.55 && r.changes <= 1);
r = ride({ cost: 45 }); say('very slow card, 60 Hz', r); assert(r.late < 0.1 && r.changes <= 1);
r = ride({ cost: 5, hz: 30 }); say('fast card, screen held at 30 Hz', r); assert(r.scale > 0.95 && r.changes === 0, 'must not blur for nothing');
r = ride({ cost: 3, fixed: 26 }); say('processor too slow, card fast', r); assert(r.scale > 0.95, 'must not blur for nothing');
r = ride({ cost: 200 }); say('hopeless card', r); assert(r.scale <= 0.52 && r.stuck > 3, 'asks for a lower tier');
// A run of frames as [milliseconds needed at full size, milliseconds that resolution cannot change], over a minute or two.
function story(cost, seconds, hz = 60) {
  const g = new Governor(0.5, false), slot = 1000 / hz; let low = 1, late = 0, n = 0, changes = 0;
  for (let t = 0, i = 0; t < seconds; i++) { const [c, f] = cost(t, i), ms = Math.max(1, Math.ceil((c * g.scale * g.scale + f) / slot - 1e-6)) * slot; if (g.update(ms / 1000)) changes++; low = Math.min(low, g.scale); t += ms / 1000; n++; if (ms > slot * 1.5) late++; }
  return { scale: g.scale, low, late: late / n, changes };
}
const tell = (what, r) => console.log(`${what.padEnd(46)} scale ${r.scale.toFixed(2)}  lowest ${r.low.toFixed(2)}  late frames ${(r.late * 100).toFixed(1)}%  size changes ${r.changes}`);
r = story((t, i) => [5, i % 700 === 699 ? 2500 : i % 311 === 310 ? 100 : 1], 100); tell('stalls and tab switches', r); assert(r.scale > 0.95 && r.low > 0.85);
r = story((t) => [5, t < 5 ? 40 : 1], 90); tell('a rough start, then a fast card', r); assert(r.scale > 0.95, 'the resolution comes back');
r = story((t) => [t > 30 && t < 50 ? 26 : 9, 1], 110); tell('a heavy forest halfway down', r); assert(r.scale > 0.95 && r.late < 0.06);
r = story(() => [22, 1], 240); tell('a slow card for four minutes', r); assert(r.late < 0.03, 'probing upward must stay rare');

// Closer to the real thing: a screen, a processor and a card at work side by side, two pictures at most under way, in a browser without a timer
// (Firefox, Safari). All we get to know there is when we are called, in whole milliseconds, and `wobble` ms off. card, cpu: ms for each picture.
function side({ hz, card, cpu = () => 1, wobble = 0, seconds, from, seed, away = [] }) {
  const r = rng(seed), g = new Governor(0.5, false), slot = 1000 / hz, under = []; let free = 0, main = 0, last = 0, sum = 0, n = 0, most = 0, late = 0;
  for (let screen = slot; screen < seconds * 1000; screen += slot) {
    const t = screen / 1000; if (t > away[0] && t < away[1]) continue; let at = Math.max(screen, main); while (under[0] <= at) under.shift();
    if (under.length > 1) at = under[0]; if (at >= screen + slot) continue;
    const told = Math.round(screen + wobble * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r())); g.update(Math.max(0, told - last) / 1000); if (t > from) { most = Math.max(most, g.scale); if (told - last > slot * 1.5) late++; } last = told;
    const [size, rest] = card(t); main = at + cpu(r); free = Math.max(main, free) + size * g.scale * g.scale + rest; under.push(free);
    if (t > from) { sum += g.scale; n++; }
  }
  return { size: sum / n, end: g.scale, most, late: late / n };
}
const each = (what, seeds, make, good) => { const all = seeds.map((seed) => side({ seed, ...make(seed) })); console.log(`${what.padEnd(46)} scale ${all.map((r) => r.end.toFixed(2)).join(' ')}`); all.forEach((r, i) => assert(good(r), `${what}, ride ${seeds[i]}: ${JSON.stringify(r)}`)); };
for (const [hz, ms] of [[60, 18.3], [60, 19], [120, 18]]) each(`processor a little too slow, ${hz} Hz`, [1, 2, 3, 4], () => ({ hz, seconds: 60, from: 40, card: () => [2.2, 0.8], cpu: (r) => ms * r.range(0.9, 1.1) }), (r) => r.size > 0.95); // smaller pictures are no help to it
for (const hz of [90, 120, 144]) each(`a heavy forest, times that wobble, ${hz} Hz`, [1, 2, 3, 4], () => ({ hz, wobble: 1.8, seconds: 110, from: 90, card: (t) => (t > 10 && t < 20 ? [16, 5] : [250 / hz, 1]) }), (r) => r.size > 0.95); // the size comes back
for (const [hz, seeds] of [[75, [4, 5, 8, 17]], [100, [8, 9, 11, 17]], [144, [9, 10, 13, 17]]]) each(`a heavy forest, ${hz} Hz`, seeds, (seed) => { const ms = 18 + ((seed * 7) % 20) * 1.2; return { hz, seconds: 130, from: 120, card: (t) => (t > 10 && t < 20 ? [ms * 0.75, ms * 0.25] : [250 / hz, 1]) }; }, (r) => r.size > 0.95); // and does not stop a hair below its limit
// From an easy slope into a forest that takes a slow card many times as long: once the size is down it stays down. What a full picture takes there is
// known only after the first cut, and compared with anything less the small one would look as if it had been for nothing.
for (const [hz, ms] of [[60, 40], [60, 55], [75, 45]]) each(`a forest too heavy for the card, ${hz} Hz, ${ms} ms`, [1, 2, 3, 4], () => ({ hz, wobble: 0.5, seconds: 45, from: 24, card: (t) => (t < 15 ? [5, 1] : [ms * 0.9, ms * 0.1]) }), (r) => r.size < 0.7 && r.most < 0.8);
// Somewhere else for a while: the first picture afterwards takes as long as that, and must not count as what a picture takes.
for (const ms of [19, 21, 24]) each(`back from another tab, ${ms} ms`, [1, 2, 3, 4], () => ({ hz: 60, wobble: 0.5, seconds: 90, from: 45, away: [40, 45], card: () => [ms * 0.9, ms * 0.1] }), (r) => r.late < 0.06);
console.log('ok');
