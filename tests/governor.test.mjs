// The governor against pretend displays and graphics cards: it must reach a smooth frame rate, not blur the picture for nothing, and settle.
import assert from 'node:assert/strict';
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
console.log('ok');
