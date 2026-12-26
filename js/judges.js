// The judges of a competition. They watch the ride through its events and give marks out of 100, in five parts that add up to the total:
//
//   Height      25  metres over the lip, the mean of your best six hits; where there is no pipe seconds in the air, the mean of five
//   Difficulty  25  the mean of your five hardest tricks: turns, flips on top, something held, starting backwards
//   Variety     20  two for every different thing they see, up to ten, see SEEN
//   Landings    15  how clean your landings are on average, a fall being worth nothing
//   Flow        15  the longest row of tricks without a fall
//
// and a fall costs FALL more. Nothing else counts and nothing is drawn by lot: the same run gets the same mark.
// Only levels with `judged` have them. They send `marks` { total, parts } after everything that changes it, and add `marks` to what `finish` brings.
import { sat } from './math.js';

export const PANEL = [
  { id: 'height', name: 'Height', of: 25 }, { id: 'hard', name: 'Difficulty', of: 25 }, { id: 'variety', name: 'Variety', of: 20 },
  { id: 'landings', name: 'Landings', of: 15 }, { id: 'flow', name: 'Flow', of: 15 },
];
export const FULL = { over: 13, air: 4.2, hard: 3.6, pipeHard: 4.2, seen: 10, pipeRow: 10, row: 11, least: 6 }; // what it takes for full marks; and landings below which they count against you
const CLEAN = { perfect: 1, clean: 0.8, sketchy: 0.35 }, FALL = 4, RAIL = { least: 0.7, fancy: 1.3 };

// The mean of the best n, counting those that are not there as nothing.
const best = (list, n) => list.slice().sort((a, b) => b - a).slice(0, n).reduce((s, x) => s + x, 0) / n;

// Along the rail the easy way. Told by the style, for on skis it goes by another name.
const straight = (style, name) => (style || name.slice(0, 5)) === '50-50';
// How hard a trick is: 1 for every whole turn, either way.
export function hardness({ kind, flips = 0, spun = 0, grab, wide, isSwitch, style, name = '' }) {
  if (kind === 'grind') return straight(style, name) ? RAIL.least : RAIL.fancy;
  return spun + 0.35 * Math.abs(flips) + (grab || wide ? 0.35 : 0) + (isSwitch && spun ? 0.25 : 0);
}
// What there was to see in it. A trick can show several things. Skiers say left and right where a board says frontside and backside: `way` is the same for both.
export function SEEN({ kind, flips = 0, half = 0, grab, wide, isSwitch, style, way, name = '' }) {
  if (kind === 'grind') return [straight(style, name) ? 'rail' : 'rail sideways'];
  const turned = half && !flips && way;
  return [turned, half >= 6 && !flips && '1080', flips && (half ? 'cork' : 'flip'), Math.abs(flips) > 1 && 'double', Math.abs(flips) > 2 && 'triple', grab, wide && 'wide', isSwitch && 'switch'].filter(Boolean);
}

export class Judges {
  constructor(bus) {
    this.bus = bus; this.on = false;
    bus.on('trick', (e) => this.on && (e.kind === 'air' || e.kind === 'grind') && this.see(e));
    bus.on('land', (e) => this.on && e.air > 0.8 && this.felt(e));
    const fall = () => { if (!this.on) return; this.falls++; this.landings.push(0); this.now = 0; this.say(); };
    bus.on('crash', fall);
    bus.on('respawn', (e) => { if (e.asked) fall(); this.now = 0; }); // to give up is to fall
    bus.on('finish', (e) => { if (this.on) { e.marks = this.marks(); this.on = false; } });
    this.start(null);
  }
  // plan: of the run they are to judge, or null.
  start(plan) {
    this.on = !!plan; this.pipe = !!plan?.superpipe;
    this.heights = []; this.hard = []; this.landings = []; this.seen = new Set(); this.falls = 0; this.now = this.row = 0; this.shown = 0; this.last = '';
  }
  see(e) {
    const { seen } = this, h = hardness(e);
    this.hard.push(e.name === this.last ? h * 0.5 : h); this.last = e.name; // the same again impresses nobody
    for (const s of SEEN(e)) seen.add(s);
    if (e.quality) this.landings.push(CLEAN[e.quality] ?? 0);
    this.row = Math.max(this.row, ++this.now);
    if (e.kind === 'grind') this.say();
  }
  // A landing is told after the trick it ends, and only then is there something to say.
  felt(e) { this.heights.push(this.pipe ? (e.wall ? e.height : 0) : e.air); this.say(); }
  say() { const m = this.marks(); if (m.total !== this.shown) { this.shown = m.total; this.bus.emit('marks', m); } }
  marks() {
    const { heights, hard, landings, seen, pipe, row, falls } = this, n = Math.max(landings.length, FULL.least);
    const share = {
      height: best(heights, pipe ? 6 : 5) / (pipe ? FULL.over : FULL.air), hard: best(hard, 5) / (pipe ? FULL.pipeHard : FULL.hard), variety: seen.size / FULL.seen,
      landings: landings.reduce((s, x) => s + x, 0) / n / 0.98, flow: row / (pipe ? FULL.pipeRow : FULL.row),
    };
    const parts = PANEL.map((p) => ({ ...p, got: Math.round(p.of * sat(share[p.id])) }));
    return { parts, off: falls * FALL, total: Math.max(0, parts.reduce((s, p) => s + p.got, 0) - falls * FALL) };
  }
}
