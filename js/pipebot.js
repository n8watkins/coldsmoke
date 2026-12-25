// How the computer rider rides a superpipe. A part of Autopilot, with the same inputs as anybody: carve at the wall, pump through its foot,
// load up, let go at the lip, throw something that fits the air, stop turning in time.
import { TAU, clamp, lerp, sat, sign } from './math.js';
import { RIDE } from './physics.js';

// [half turns on top of the one the wall gives you, whole flips]
const RUN = [[0, 0], [1, 0], [2, 0], [2, 0], [3, 0], [4, 0], [4, 0], [5, 0], [6, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [2, 2], [3, 2], [4, 2], [4, 3]];
const LEAN = 1.17, LATE = 0.42; // radians off straight down it carves at, and seconds it wants to have over at the end of a trick

export class PipeBot {
  constructor(bot) { this.bot = bot; this.reset(); }
  reset() { this.last = ''; this.set = 0; }

  // True while this is one for us.
  control(R) {
    const { bot } = this, P = R.pipe;
    if (R.mode === 'ground' && P.on) { this.ride(R, P); return true; }
    if (R.mode !== 'air' || !P.flying) return false;
    this.set = 0;
    bot.fly(R, 0);
    return true;
  }
  ride(R, P) {
    const { bot } = this, { out: o, rand, skill } = bot, v = Math.max(R.speed, 4), way = Math.abs(P.lean) < 0.08 ? 1 : sign(P.lean), secs = P.room / v;
    o.steer = way * clamp((lerp(0.95, LEAN, skill) - Math.abs(P.lean)) * 4, -0.6, 1);
    if (P.high < 0.8 && P.steep > 0.06 && (skill > 0.8 || P.side * P.lean < 0)) o.pitch = lerp(0.3, 1, skill); // extend through the bend
    if (v > bot.pace && P.high < 0.3) o.pitch = -0.15;
    if (!bot.tricks || P.up < 1.8) { if (P.room > 30) { bot.trick = null; this.set = 0; } return; }
    if (!this.set && secs < 0.75) {
      this.set = 1;
      bot.trick = this.choose(2 * (P.up + 1.6) / RIDE.gravity + 0.15, P.side);
      bot.miss = (rand() - 0.35) * (1 - skill) * 0.3; bot.late = (rand() - 0.5) * (1 - skill) * 2.4;
    }
    if (!this.set || !bot.trick) return;
    o.jump = P.room > 0.9 + v * (0.03 + Math.max(0, bot.miss));
    if (secs < 0.16) { o.steer = bot.trick.half ? bot.trick.dir : 0; o.pitch = -Math.sign(bot.trick.flips); } else if (secs < 0.3) o.pitch = 0;
  }
  choose(air, side) {
    const { rand, skill } = this.bot, room = air - lerp(0.8, LATE, skill);
    const time = ([h, f]) => Math.max(h && h * Math.PI / (RIDE.spin * (f ? 0.86 : 1)) + 0.12, f && f * TAU / (RIDE.flip * (h ? 0.9 : 1)) + 0.12);
    const fits = RUN.filter((m) => time(m) < room && String(m) !== this.last).sort((a, b) => time(b) - time(a));
    const pick = fits.length ? fits[Math.floor(rand() ** lerp(1, 2, skill) * fits.length)] : [0, 0];
    this.last = String(pick);
    return { half: pick[0], flips: pick[1] * (rand() < 0.75 ? 1 : -1), dir: rand() < 0.8 ? -side : side, grab: rand() < 0.85 ? rand.pick(['indy', 'melon', 'mute', 'tail', 'eagle']) : null };
  }
  // Boost where it counts: into the foot of a wall.
  burn(R, P) { return P.on && R.boost > 0.02 && P.room < 45 && P.high < 0.6 && (this.lit = R.boost > (this.lit ? 0.02 : 0.3)); }
}
