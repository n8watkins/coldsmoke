// What just happened in the air, what it is called and what it is worth.
// Physics reports take-offs, landings, grinds and close calls; this turns them into names, points and combos.
import { clamp, lerp, sat, TAU } from './math.js';
import { SKI_TRICKS } from './gear.js';
import { DRIFTING } from './goals.js';

// --- Tuning --------------------------------------------------------------------------------------
const SPIN_POINTS = 120, SPIN_POWER = 1.45; // points = 120 * (half turns)^1.45, so bigger is worth disproportionately more
const FLIP_BONUS = 0.28;                    // per flip, on top of the rotation it adds
const SWITCH_BONUS = 1.2;
const LANDING = { perfect: 1.3, clean: 1, sketchy: 0.6 };
const REPEAT = 0.5;                         // the same trick again inside one combo: half, then a quarter...
// Points for a gate, how many more for each one in a row, and up to what; steps of the multiplier; boost; how far it winds the
// combo's clock back up: enough to reach the next gate (they come 1.5 to 2.2 s apart), not enough to coast on.
const GATE = { first: 20, more: 3, most: 50, step: 0.1, boost: 0.03, keep: 0.85 };
const LINE = { gate: 25, most: 300 };       // a whole string without a miss, by its length
const BEAR = { near: [240, 80], within: 3, fled: 600, leapt: 1000, cub: 400 }; // points, for passing one this close, for getting away and for clearing it
const OUTRAN = 800;                          // for getting away from an avalanche once more
const OVER = 34, OVER_POWER = 1.2;          // points for metres over the lip of a pipe, where height is what it is all about
// A hop off plain snow can be had anywhere, a jump cannot. So it adds nothing to the multiplier, and the clock runs on through it: it is wound up
// again only as far as the hop has air, not at all with `from` seconds and up to `keep` with `to`. Else one hop between two jumps, or two walls of a
// pipe, would hold a combo for a whole run. (A bump that throws you unasked is no hop.) The first one after a real thing is worth its points, the next only as much of them as it has air, half of it again for each one more.
const HOP = { from: 1, to: 1.6, keep: 0.5 };
const COMBO_TIME = 2.4;                     // seconds of plain riding before the combo banks
const MAX_MULT = 10;
const GRAB_MIN = 0.22;                      // a grab shorter than this was a fumble
const TWEAK_AFTER = 0.6, TWEAK_TIME = 0.4;  // hold on to bone it out
export const MEDALS = { bronze: 6000, silver: 22000, gold: 50000 }; // a first run, a good one, and one to be proud of

// --- Names ---------------------------------------------------------------------------------------
const GRABS = {
  indy: { name: 'indy', solo: 'Indy grab', tweak: 'nose-boned indy', how: 'toe edge, back hand' },
  melon: { name: 'melon', solo: 'Melon grab', tweak: 'method', tweakId: 'method', how: 'heel edge, front hand' },
  mute: { name: 'mute', solo: 'Mute grab', tweak: 'japan', tweakId: 'japan', how: 'toe edge, front hand' },
  tail: { name: 'tail', solo: 'Tail grab', tweak: 'tail', how: 'back hand on the tail' },
  nose: { name: 'nose', solo: 'Nose grab', tweak: 'nose', how: 'front hand on the nose' },
};
// The one move that holds on to nothing: arms wide and legs long. It is kept like a grab, but it is no grab to goals and lessons.
const WIDE = 'eagle';
GRABS[WIDE] = { name: 'eagle', solo: 'Spread eagle', tweak: 'soaring eagle', how: 'stretched out, arms wide' };
const SOLO = { 'nose-boned indy': 'Nose-boned indy', method: 'Method', japan: 'Japan air', 'soaring eagle': 'Soaring eagle' };
const HOW = {
  method: 'heel edge pulled up behind the back', japan: 'toe edge, knees tucked, back arched',
  'nose-boned indy': 'toe edge, front leg straight', 'soaring eagle': 'stretched out, arms wide, for ages',
};
const RAILS = { rail: 'rail', box: 'box', kink: 'kinked rail', rainbow: 'rainbow box', log: 'log' };
const STYLES = {
  '50-50': 'board straight along it', boardslide: 'board sideways across it',
  nosepress: 'balanced on the nose', tailpress: 'balanced on the tail',
};
const BOARD_TRICKS = {
  grabs: GRABS, solo: SOLO, how: HOW, styles: STYLES, rails: {}, front: 'tamedog', back: 'wildcat',
  // Frontside opens the chest downhill first. For a regular rider that is spinning left; riding switch mirrors it.
  side: (dir, isSwitch) => ((dir < 0) !== isSwitch ? 'frontside' : 'backside'),
  wall: (wall, isSwitch) => ((wall > 0) !== isSwitch ? 'frontside' : 'backside'), // straight up off one wall of a pipe and back down it
};
const words = (gear) => (gear === 'ski' ? SKI_TRICKS : BOARD_TRICKS);
const MANY = ['', '', 'Double ', 'Triple ', 'Quad '];
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const turns = (half) => { // half turns to plain words
  if (half === 1) return 'half spin';
  const w = half >> 1;
  if (half === 2) return 'full spin';
  return half & 1 ? `${COUNT[w] ?? w} and a half spins` : `${COUNT[w] ?? w} full spins`;
};

// flips: signed whole flips (+ front). half: half turns landed. dir: +1 clockwise from above. wall: -1 or 1 off the left or right wall of a
// pipe. The half turn that a wall gives everybody is not in there. Turning against it, up the pipe, has a name of its own.
export function describe({ flips = 0, half = 0, dir = 1, isSwitch = false, grab = null, air = 0, wall = 0, gear }) {
  const n = Math.abs(flips), total = half * 180 + n * 360;
  const W = words(gear), side = W.side(dir, isSwitch);
  let name = '', detail = '';
  if (wall && n === 0 && half === 1 && dir === wall) {
    name = 'air to fakie'; detail = 'up one way, down the same way, tail first';
  } else if (wall && n === 0 && half > 1 && dir === wall) {
    name = `alley-oop ${total}`; detail = `${turns(half)}, turning up the hill`;
  } else if (n === 0 && half > 0) {
    name = `${side} ${total}`;
    detail = `${turns(half)} to the ${dir > 0 ? 'right' : 'left'}`;
  } else if (n > 0) {
    const flip = flips > 0 ? 'front flip' : 'backflip';
    detail = n === 1 ? flip : `${COUNT[n]} ${flip}s`;
    if (half > 0) detail += ` with ${/^(half|full)/.test(turns(half)) ? 'a ' : ''}${turns(half)}`;
    if (half === 0) name = `${MANY[n] ?? n + 'x '}${flips > 0 ? W.front : W.back}`.toLowerCase();
    else if (n === 1) name = `${side} ${flips > 0 ? 'misty' : half < 2 ? 'rodeo' : 'cork'} ${total}`;
    else name = `${MANY[n] ?? n + 'x '}cork ${total}`.toLowerCase();
  }
  if (grab) {
    const how = W.how[grab.name] ?? W.grabs[grab.id]?.how ?? '';
    if (name) { name += ` ${grab.name}`; detail += `, ${how}`; }
    else { name = W.solo[grab.name] ?? W.grabs[grab.id]?.solo ?? cap(grab.name); detail = how; }
  }
  if (!name && wall) { name = `${W.wall(wall, isSwitch)} air`; detail = `${air.toFixed(1)} seconds up over the lip`; }
  if (!name) { name = 'Straight air'; detail = `${air.toFixed(1)} seconds of nothing but sky`; }
  if (isSwitch) name = `Switch ${name[0].toLowerCase()}${name.slice(1)}`;
  return { name: cap(name), detail, total };
}

export class Tricks {
  constructor(R, bus) { this.R = R; this.bus = bus; this.reset(); }

  reset() {
    const { R } = this;
    R.score = 0;
    R.combo.points = 0; R.combo.mult = 1; R.combo.timer = 0; R.combo.names.length = 0;
    this.multF = 0;           // near misses only add half a step, so the multiplier is kept as a fraction. 0: nothing yet that counts for it
    this.grabs = [];          // finished grabs this air: { id, name, t, tweak }
    this.live = false;        // a combo is running
    this.hops = 0;            // hops off plain snow since the last real thing
    this.streak = 0;          // gates in a row
    this.stats = { topSpeed: 0, bigAir: 0, bigHeight: 0, bestTrick: null, over: 0, tricks: [], nears: 0, gates: 0, crashes: 0 };
  }

  // Called every step with seconds elapsed. Only plain riding lets a combo run out.
  tick(dt, riding) {
    const { R } = this, { combo } = R;
    if (R.speed > this.stats.topSpeed) this.stats.topSpeed = R.speed;
    if (!this.live) return;
    const hop = R.mode === 'air' && R.air.off === 'snow' && (R.air.asked || this.hops > 0) && R.air.t < HOP.to; // the clock runs on until it is a real one
    if (!riding && !hop) { combo.timer = Math.min(1, combo.timer + dt * 2); return; }
    combo.timer -= dt / COMBO_TIME;
    if (combo.timer <= 0) { if (hop) combo.timer = 0.01; else this.bank(); }
  }

  // --- Air ---------------------------------------------------------------------------------------
  takeoff() { this.grabs.length = 0; this.R.air.grab = null; }

  // want: 'indy' | 'melon' | 'mute' | 'tail' | null, as held. forward: nose-ward lean, turns a tail grab into a nose grab.
  grab(want, forward, dt) {
    const air = this.R.air, { grabs } = words(this.R.gear);
    let g = air.grab;
    if (g && g.want !== want) { this.letGo(); g = null; }
    if (!want || !GRABS[want]) return;
    const news = want === WIDE ? 'stretch' : 'grab';
    if (!g) {
      const id = want === 'tail' && forward ? 'nose' : want;
      air.grab = { id, name: grabs[id].name, t: 0, tweak: 0, want };
      this.bus.emit(news, { id, name: grabs[id].name });
      return;
    }
    g.t += dt;
    if (want === 'tail') { // slide the hand to whichever end the player is leaning at
      const id = forward ? 'nose' : g.t < 0.25 ? 'tail' : g.id;
      if (id !== g.id) { g.id = id; g.name = grabs[id].name; this.bus.emit('grab', { id, name: g.name }); }
    }
    const was = g.tweak;
    g.tweak = sat((g.t - TWEAK_AFTER) / TWEAK_TIME);
    const G = grabs[want];
    if (was < 0.5 && g.tweak >= 0.5 && want !== 'tail') {
      g.name = G.tweak; g.id = G.tweakId ?? g.id;
      this.bus.emit(news, { id: g.id, name: g.name });
    }
  }
  letGo() {
    const g = this.R.air.grab;
    if (!g) return;
    if (g.t >= GRAB_MIN) this.grabs.push({ id: g.id, name: g.name, t: g.t, tweak: g.tweak });
    this.R.air.grab = null;
  }
  // Has a grab been held long enough to count, now or earlier in this air?
  get grabbed() { return this.grabs.length > 0 || (this.R.air.grab?.t ?? 0) >= GRAB_MIN; }

  // quality: 'perfect' | 'clean' | 'sketchy'. wasSwitch: stance at take-off. wall: see describe(); height is over the lip then.
  land({ quality, air, height, wasSwitch, minor, wall = 0 }) {
    const { R, stats } = this;
    this.letGo();
    if (air > stats.bigAir) stats.bigAir = air;
    if (height > stats.bigHeight) stats.bigHeight = height;
    if (wall && height > stats.over) stats.over = height;
    const flips = Math.round(R.air.flip / TAU), half = Math.round(Math.abs(R.air.spin) / Math.PI);
    let grab = null, held = 0, pts = 0;
    for (const g of this.grabs) {
      pts += (55 + 150 * Math.min(g.t, 2.6)) * (1 + 0.5 * g.tweak);
      if (g.t > held) { held = g.t; grab = g; }
    }
    const spun = half * 0.5 + Math.abs(flips);
    if (!spun && !grab && (air < (wall ? 1 : 1.3) || minor)) return null;

    const dir = R.air.spin >= 0 ? 1 : -1, { name, detail, total } = describe({ flips, half, dir, isSwitch: wasSwitch, grab, air, wall, gear: R.gear });
    pts += SPIN_POINTS * Math.pow(total / 180, SPIN_POWER) * (1 + FLIP_BONUS * Math.abs(flips));
    pts += 70 * Math.pow(Math.max(0, air - 0.5), 1.25);
    if (wall) pts += OVER * Math.pow(Math.max(0, height), OVER_POWER);
    pts *= LANDING[quality] * (wasSwitch ? SWITCH_BONUS : 1);
    const hop = R.air.off === 'snow' && air < HOP.to, high = sat((air - HOP.from) / (HOP.to - HOP.from)) * REPEAT ** Math.max(0, this.hops - 1), again = hop && this.hops > 0, jump = again ? high : 1;
    const fresh = this.fresh(name);
    pts = Math.round(pts * fresh * jump / 10) * 10;
    this.score(name, pts, hop ? 0 : fresh < 1 ? 0.5 : spun >= 2 ? 2 : spun || grab ? 1 : 0.5, again || (hop && R.air.asked) ? high * HOP.keep : 1);
    if (hop) this.hops++; else if (air >= HOP.to || R.air.off !== 'lip') this.hops = 0;
    this.bus.emit('trick', { name, points: pts, detail, air, flips, half, grab: this.grabs.find((g) => g.id !== WIDE)?.id ?? null, wide: this.grabs.some((g) => g.id === WIDE), isSwitch: wasSwitch, kind: 'air', quality, wall, height, spun, way: wall === dir ? 'uphill' : BOARD_TRICKS.side(dir, wasSwitch) });
    return { name, points: pts, detail };
  }

  // --- Grinds and close calls -----------------------------------------------------------------------
  grind(kind, styles, t) {
    const { R } = this;
    if (t < 0.18) return;
    this.hops = 0;
    let pts = 90 + 230 * t, best = '50-50', most = 0;
    for (const k in styles) if (k !== '50-50') { pts += styles[k] * 190; if (styles[k] > most) { most = styles[k]; best = k; } }
    if (most < 0.12) best = '50-50';
    const thing = RAILS[kind], W = words(R.gear), name = cap((W.rails[best] ?? `${best} *`).replace('*', thing));
    const fresh = this.fresh(name);
    pts = Math.round(pts * fresh / 10) * 10;
    this.score(name, pts, fresh < 1 ? 0.5 : 1);
    this.bus.emit('trick', { name, points: pts, detail: `slid a ${thing}, ${W.styles[best]}`, air: 0, flips: 0, half: 0, grab: null, isSwitch: R.isSwitch, kind: 'grind', style: best });
  }
  near(what, dist, side, speed) {
    const bear = what === 'bear', worth = bear ? lerp(...BEAR.near, sat((dist - 0.4) / (BEAR.within - 0.4))) : lerp(90, 30, sat((dist - 0.4) / 1.8));
    const pts = Math.round((worth * clamp(speed / 22, 0.6, 1.5)) / 5) * 5;
    this.stats.nears++;
    this.fill(lerp(0.075, 0.035, sat((dist - 0.4) / 1.8)) * (bear ? 2 : 1));
    if (this.R.idle > DRIFTING) this.score(null, pts, 0, 0); // it went by on its own: points, but nothing for the combo
    else this.score(null, pts, bear ? 1 : 0.5);
    this.bus.emit('near', { what, dist, side, points: pts });
  }

  // Bears, see bears.js: one that came after you and gave up, and one you jumped clean over.
  fled() { return this.brave('Outran a bear', 'It gave up first', BEAR.fled); }
  leapt(cub) { return this.brave(cub ? 'Cub hop' : 'Bear hop', cub ? 'Over the little one' : 'Clean over the top of it', cub ? BEAR.cub : BEAR.leapt); }
  // The avalanche that was all but upon them, and that many metres away at the closest, see avalanche.js.
  outran(gap) { return this.brave('Outran the avalanche', `It was ${Math.max(1, Math.round(gap))} m behind you`, OUTRAN, 'slide'); }
  brave(name, detail, points, kind = 'bear') {
    const fresh = this.fresh(name), pts = Math.round(points * fresh / 10) * 10;
    this.fill(0.25); this.score(name, pts, fresh < 1 ? 0.5 : 1);
    this.bus.emit('trick', { name, points: pts, detail, air: 0, flips: 0, half: 0, grab: null, isSwitch: this.R.isSwitch, kind });
    return pts;
  }

  // Gates are for flow: they keep a combo going from one trick to the next, and each in a row is worth a little more. side: -1..1
  gate({ run, i, of, x, y, z }, side) {
    const points = Math.min(GATE.first + GATE.more * this.streak++, GATE.most), { streak } = this;
    this.stats.gates++;
    this.fill(GATE.boost);
    this.score(null, points, GATE.step, GATE.keep);
    this.bus.emit('gate', { run, i, of, streak, points, x, y, z, side });
    if (i < of - 1 || streak < of || of < 3) return;
    const name = 'Clean line', pts = Math.min(LINE.gate * of, LINE.most);
    this.score(name, pts, 1, GATE.keep);
    this.bus.emit('trick', { name, points: pts, detail: `all ${COUNT[of] ?? of} gates without a miss`, air: 0, flips: 0, half: 0, grab: null, isSwitch: this.R.isSwitch, kind: 'gates' });
  }
  missGate({ run, i, of }) { this.streak = 0; this.bus.emit('gateMiss', { run, i, of }); }

  // --- Combo ------------------------------------------------------------------------------------------
  // What a move is still worth, 1 for one not yet used in this combo. Variety pays, hopping on the spot does not.
  fresh(name) { let k = 1; for (const n of this.R.combo.names) if (n === name) k *= REPEAT; return k; }
  score(name, points, step, clock = 1) {
    const { R, stats } = this, { combo } = R;
    // What adds nothing to the multiplier can begin a combo, but the first thing that does is then the one that counts as the beginning.
    this.multF = !step ? this.multF : this.multF ? Math.min(MAX_MULT, this.multF + step) : 1;
    combo.points += points; combo.mult = Math.max(1, Math.floor(this.multF)); combo.timer = Math.max(combo.timer, this.live ? clock : 1);
    this.live = true;
    if (name) {
      combo.names.push(name);
      const e = { name, points };
      stats.tricks.push(e);
      if (!stats.bestTrick || points > stats.bestTrick.points) stats.bestTrick = e;
    }
    this.bus.emit('combo', { points: combo.points, mult: combo.mult, total: combo.points * combo.mult });
  }
  bank() {
    const { R } = this, { combo } = R;
    if (!this.live) return;
    const total = Math.round(combo.points * combo.mult);
    R.score += total;
    this.fill(Math.min(0.75, 0.05 + total / 5200));
    this.bus.emit('bank', { points: combo.points, mult: combo.mult, total });
    this.clear();
  }
  crash() { this.stats.crashes++; this.lose(); }
  lose() {
    const { combo } = this.R;
    this.R.air.grab = null; this.grabs.length = 0; this.streak = 0;
    if (this.live) this.bus.emit('comboLost', { points: combo.points, mult: combo.mult, total: Math.round(combo.points * combo.mult) });
    this.clear();
  }
  clear() {
    const { combo } = this.R;
    this.live = false; this.multF = 0;
    combo.points = 0; combo.mult = 1; combo.timer = 0; combo.names.length = 0;
  }

  // The boost meter is paid for with style.
  fill(x) {
    const { R } = this, was = R.boost;
    R.boost = Math.min(1, R.boost + x);
    if (was < 1 && R.boost >= 1) this.bus.emit('boostReady', {});
  }

  results() {
    const { R, stats } = this;
    this.bank();
    const s = R.score;
    return {
      score: s, time: R.time, topSpeed: stats.topSpeed, bigAir: stats.bigAir, bigHeight: stats.bigHeight, over: stats.over,
      bestTrick: stats.bestTrick, tricks: stats.tricks.slice().sort((a, b) => b.points - a.points),
      nears: stats.nears, gates: stats.gates, crashes: stats.crashes,
      medal: s >= MEDALS.gold ? 'gold' : s >= MEDALS.silver ? 'silver' : s >= MEDALS.bronze ? 'bronze' : null,
    };
  }
}
