// Slopestyle, the finals: rails at the top, and then a line of jumps each bigger than the one before it. A part of a course, for PARTS in
// course.js; c is the builder.
//
// There are no traps on it. A ramp is worked out from the speed its own run-in gives you: its lip is as steep as it takes to be in the air for the
// time asked, and its landing starts before the slowest comes down and ends after the fastest has. Everybody has the same choice: ride on, or tuck.
import { DEG, lerp } from './math.js';

// The flight of physics.js for somebody who does nothing: gravity, drag, what the knees take out of a fast lip, and the middle of the body above the board.
const AIR = { g: 10.5, drag: 0.0024, soak: 0.27, from: 22, step: 0.05 };
const tan = (a) => Math.tan(a * DEG);

// Seconds in the air and metres to the landing, off a lip `up` degrees steep and h metres high at v m/s, onto a table so many metres long and then a slope.
export function fly(v, up, h, near, table, steep) {
  const a = up * DEG, dt = AIR.step; let vx = v * Math.cos(a), vy = v * Math.sin(a) - AIR.soak * Math.max(0, v - AIR.from), x = 0, y = h, t = 0;
  const ground = (q) => -Math.min(q, table) * tan(near) - Math.max(0, q - table) * tan(steep);
  while (t < 9) {
    const k = 1 - AIR.drag * Math.hypot(vx, vy) * dt, ny = vy * k - AIR.g * dt; x += vx * dt; y += (vy + ny) / 2 * dt; vx *= k; vy = ny; t += dt;
    if (y <= ground(x)) break;
  }
  const s = steep * DEG; return { t, x, hit: -(vx * Math.sin(s) + vy * Math.cos(s)) }; // and how hard, m/s square to the snow
}

export const FINALS = {
  // Down a start hill into a garden of rails: always one straight ahead, and on both sides one that is harder.
  // `gate: false` where it does not begin at the top of the mountain.
  garden(c, { top = 1500, rows = 4, slope = 11, len = 17, run = 1.35, gate = true }) {
    const { r } = c, kinds = ['box', 'rail', 'rainbow', 'kink'], i0 = r.int(0, 3);
    const begin = c.d; c.lit = 0;
    if (gate) {
      c.top = top;
      c.zone('Rail garden', { from: -40 });
      c.shape({ W: 34, wallH: 9, wallW: 64, rough: 0.05, groom: 1, treeOut: 0.8 }, 20);
      c.slope(121, 6); c.slope(4, 4); c.mark('park', 0);
      c.slope(20, 27); c.lead(0, 6);
    }
    for (let k = 0; k < rows; k++) {
      c.slope(c.secs(k ? run : 0.7), slope);
      for (const i of [-1, 0, 1]) c.plan.rails.push({ d: c.d + (i ? 5 : 0), u: i * 7.5 + (k % 2 ? 2 : -2), len: len + k * 2, kind: i ? kinds[(i0 + k * 2 + i + 1) % 4] : k % 2 ? 'rail' : 'box' });
      c.slope(len + k * 2, slope);
    }
    c.slope(16, slope); c.calm(gate ? -60 : begin);
    c.plan.marks.parkEnd = c.d;
  },
  // airs: seconds in the air at each, for somebody who just rides on.
  boosters(c, { airs = [2, 2.6, 3.3, 4, 4.8], slope = 6, steep = [22, 26, 30, 34, 38], drop = [14, 17, 19, 21, 24], run = [1.9, 1.9, 2.1, 2.3, 2.7], zone = 'Jump line', last = 'The monster' }) {
    const from = c.d, n = airs.length;
    c.shape({ W: 36, wallH: 8, treeOut: 0.8 }, 60);
    c.lead(0);
    c.zone(zone, { arch: 34, from: from + 12 });
    airs.forEach((air, i) => {
      const big = i === n - 1, begin = c.d; if (big) c.zone(last, { arch: 36, from: c.d + 26 });
      c.slope(c.secs(run[i] * 0.55), drop[i]); c.slope(c.secs(run[i] * 0.45), slope); // in, and level out before the ramp
      if (big) c.mark('mega');
      const { d, v } = c, len = 11 + i * 2.5, table = 7 + i * 2, w = 13 + i * 1.5, rise = (up) => len * (Math.sin(up * DEG) + Math.sin(slope * DEG)) / 2;
      let up = -8; while (up < 32 && fly(v, up, rise(up), slope, table, steep[i]).t < air) up += 0.25;
      const far = fly(Math.max(v * 1.22 + 2, 32), up + 5, rise(up), slope, table, steep[i]); // tucked, boosted and with a perfect jump
      c.plan.kickers.push({ d, u: 0, w, len, lip: up, tone: i % 2, mega: big, air: air + 0.4 });
      c.plan.jumps = [...(c.plan.jumps || []), { d0: begin, d, v, air, up, table, far: far.x, w }];
      if (i) c.sign('jump', d - 50 - i * 4, (i % 2 ? 1 : -1) * (w / 2 + 7), { what: 'jump' });
      c.slope(table, slope); c.slope(far.x - table + 14, steep[i]); c.slope(12, lerp(steep[i], 14, 0.5));
      c.calm(begin);
    });
    c.plan.marks.parkEnd = c.d;
  },
};
