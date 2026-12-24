// The run: a slope profile, a centreline, and everything placed along it.
// Course space is (d, u): d metres downhill from the gate, u metres right of the centreline.
// World space is x right, y up, z = -d.
import { rng, smooth, lerp, clamp, DEG, sat } from './math.js';
import { Noise } from './noise.js';

export const MAP_W = 512, MAP_H = 4096; // 1 m texels
export const D0 = -128, X0 = -256;
export const START_Y = 1500;

function keys(frames) {
  const out = new Float32Array(MAP_H);
  let k = 0;
  for (let i = 0; i < MAP_H; i++) {
    const d = i + D0;
    while (k < frames.length - 2 && d > frames[k + 1][0]) k++;
    const [d0, a] = frames[k], [d1, b] = frames[k + 1];
    out[i] = lerp(a, b, smooth(d0, d1, d));
  }
  return out;
}

export function planCourse(seed) {
  const r = rng(seed * 7919 + 13);
  const ang = new Float32Array(MAP_H);
  let d = D0;
  const put = (n, a) => {
    n = Math.round(n);
    for (let i = 0; i < n; i++) { const k = d - D0 + i; if (k >= 0 && k < MAP_H) ang[k] = a; }
    d += n;
    return d;
  };
  const j = (x, s) => x + r.range(-s, s);
  const calm = []; // stretches kept straight and smooth so jumps line up
  const zones = [];
  const lips = [], cliffs = [], kickers = [], rails = [], pillows = [], gates = [];

  // --- Summit -------------------------------------------------------------
  put(108, 14);
  put(30, 2);                       // the ledge, d = -20..10
  put(j(180, 12), 31);              // drop in
  put(j(60, 8), 23);
  put(52, 15); let lip = d;
  lips.push({ d: lip, u: 0, len: 14, h: 0.95, w: 13 });
  put(12, 13); put(78, 24); put(44, 21);
  calm.push([lip - 60, lip + 120]);
  put(j(56, 8), 18); put(j(64, 8), 27);
  put(46, 16); lip = d;
  const side = r.sign();
  lips.push({ d: lip, u: -9 * side, len: 13, h: 0.85, w: 9 }, { d: lip + 6, u: 15 * side, len: 17, h: 1.2, w: 9 });
  put(10, 14); put(74, 24.5); put(34, 24);
  calm.push([lip - 56, lip + 118]);
  zones.push({ name: 'Summit bowl', d0: -40, d1: d });

  // --- Chute --------------------------------------------------------------
  const chute = d;
  put(58, 27); cliffs.push({ d, h: j(6.2, 0.7), w: 26, u: r.range(-4, 4) });
  put(88, 30); put(34, 23); cliffs.push({ d: d + 8, h: j(5.2, 0.7), w: 24, u: r.range(-6, 6) });
  put(88, 30); put(48, 21);
  const chuteEnd = d;
  zones.push({ name: 'Couloir', d0: chute, d1: chuteEnd });

  // --- Glades -------------------------------------------------------------
  put(j(84, 10), 16);
  const glade = d;
  const steps = [23, 16, 22, 15, 24, 17, 21, 16];
  for (let i = 0; i < steps.length; i++) {
    const a = d;
    put(j(97, 10), steps[i]);
    if (i === 2 || i === 5) lips.push({ d: a + 8, u: 0, len: 11, h: 0.9, w: 7, flow: true });
  }
  const gladeEnd = d;
  zones.push({ name: 'Glades', d0: chuteEnd, d1: gladeEnd });

  // --- Park ---------------------------------------------------------------
  put(46, 14);
  const park = d;
  const jump = (size, table, land, landAng, spread) => {
    put(46, 13.5);
    const k = d;
    if (spread) {
      const s = r.sign();
      kickers.push({ d: k, u: -s * 9.5, w: 7, len: 9 + size, lip: -4 + size, tone: 0 });
      kickers.push({ d: k, u: s * 9.5, w: 8, len: 11 + size * 1.5, lip: size, tone: 1 });
    } else kickers.push({ d: k, u: 0, w: 10, len: 12 + size * 1.6, lip: 6 + size * 2, tone: 1 });
    put(table, 9); put(land, landAng); put(24, 20);
    calm.push([k - 70, k + table + land + 26]);
    return k;
  };
  const jib = (n) => {
    const a = d;
    put(n, 15);
    calm.push([a - 10, a + n + 10]);
    const kinds = ['rail', 'box', 'kink', 'rainbow'];
    const i0 = r.int(0, 3);
    rails.push({ d: a + 14, u: -9, len: 22, kind: kinds[i0 % 4] });
    rails.push({ d: a + 22, u: 0.5, len: 26, kind: kinds[(i0 + 1) % 4] });
    rails.push({ d: a + 14, u: 10, len: 22, kind: kinds[(i0 + 2) % 4] });
    rails.push({ d: a + 58, u: r.sign() * 5, len: 28, kind: kinds[(i0 + 3) % 4] });
  };
  jump(0, 8, 88, 24, true);
  jib(j(104, 6));
  jump(1, 10, 96, 24.5, true);
  jib(j(108, 6));
  jump(2, 12, 104, 25, true);
  const parkEnd = d;
  zones.push({ name: 'Terrain park', d0: gladeEnd, d1: parkEnd });

  // --- Mega ---------------------------------------------------------------
  put(36, 20); put(j(180, 10), 28.5);
  put(58, 12);
  const mega = d;
  kickers.push({ d: mega, u: 0, w: 17, len: 21, lip: 9, tone: 2, mega: true });
  put(26, 7); put(136, 33.5); put(46, 24); put(56, 15);
  calm.push([mega - 110, mega + 250]);
  zones.push({ name: 'The gap', d0: parkEnd, d1: mega + 200 });
  put(80, 12); put(90, 8);
  const finish = d;
  zones.push({ name: 'Home run', d0: mega + 200, d1: finish + 400 });
  put(60, 5); put(MAP_H, 1.2);

  // --- Integrate the profile ------------------------------------------------
  const P = new Float32Array(MAP_H);
  const sl = new Float32Array(MAP_H);
  for (let i = 0; i < MAP_H; i++) {
    let s = 0, w = 0;
    for (let k = -7; k <= 7; k++) { const q = Math.exp(-k * k / 18); s += Math.tan(ang[clamp(i + k, 0, MAP_H - 1)] * DEG) * q; w += q; }
    sl[i] = s / w;
  }
  P[-D0] = START_Y;
  for (let i = -D0 + 1; i < MAP_H; i++) P[i] = P[i - 1] - (sl[i] + sl[i - 1]) * 0.5;
  for (let i = -D0 - 1; i >= 0; i--) P[i] = P[i + 1] + (sl[i] + sl[i + 1]) * 0.5;

  // --- Zone shape ------------------------------------------------------------
  const W = keys([[-128, 34], [0, 42], [130, 88], [chute - 90, 82], [chute, 35], [chuteEnd - 30, 37], [glade, 66], [gladeEnd - 40, 62], [park, 45], [parkEnd, 45], [mega, 44], [mega + 200, 48], [finish, 58], [4000, 90]]);
  const wallH = keys([[-128, -10], [-10, 0], [130, 15], [chute - 160, 24], [chute, 48], [chuteEnd - 30, 44], [glade, 20], [gladeEnd, 17], [park, 11], [parkEnd, 13], [mega + 200, 11], [finish, 5], [4000, 0]]);
  const wallW = keys([[-128, 90], [130, 100], [chute - 160, 90], [chute, 33], [chuteEnd - 30, 36], [glade, 78], [park, 52], [finish, 70], [4000, 90]]);
  const rough = keys([[-128, 0.7], [-24, 0.5], [-8, 0.05], [12, 0.1], [70, 0.9], [chuteEnd, 1], [gladeEnd - 30, 0.9], [park, 0.06], [parkEnd, 0.08], [parkEnd + 60, 0.5], [mega - 90, 0.08], [finish, 0.08], [4000, 0.4]]);
  const groom = keys([[-128, 0], [gladeEnd - 10, 0], [park, 1], [finish + 60, 1], [finish + 200, 0]]);
  const treeIn = keys([[-128, 0], [chuteEnd - 20, 0], [glade - 20, 0.35], [glade + 120, 1], [gladeEnd - 70, 1], [gladeEnd, 0], [4000, 0]]);
  const treeOut = keys([[-128, 0], [chute + 160, 0], [chuteEnd, 0.18], [glade + 40, 0.7], [glade + 200, 1], [mega + 260, 1], [finish + 40, 0.55], [finish + 260, 0.15], [4000, 0.1]]);

  // Straighten and smooth the run around every jump.
  const still = new Float32Array(MAP_H);
  for (const [a, b] of calm) for (let i = 0; i < MAP_H; i++) { const x = i + D0; still[i] = Math.max(still[i], smooth(a - 50, a, x) * (1 - smooth(b, b + 50, x))); }
  for (const l of lips) if (l.flow) for (let i = 0; i < MAP_H; i++) { const x = i + D0; still[i] = Math.max(still[i], 0.75 * smooth(l.d - 36, l.d - 16, x) * (1 - smooth(l.d + 34, l.d + 60, x))); }

  // --- Centreline and flow line -----------------------------------------------
  const cx = new Float32Array(MAP_H), flow = new Float32Array(MAP_H);
  const f1 = r.range(0, 6.28), f2 = r.range(0, 6.28), f3 = r.range(0, 6.28), f4 = r.range(0, 6.28);
  let x = 0;
  for (let i = -D0; i < MAP_H; i++) {
    const q = i + D0;
    const k = (1 - still[i]) * smooth(40, 180, q) * (1 - smooth(finish - 160, finish - 40, q));
    const h = (Math.sin(q / 118 + f1) * 0.26 + Math.sin(q / 61 + f2) * 0.15) * k - x * 0.0011 * k;
    x += h;
    cx[i] = x;
  }
  for (let i = 0; i < -D0; i++) cx[i] = 0;
  const famp = keys([[-128, 0], [60, 0], [200, 16], [chute - 60, 16], [chute, 5], [chuteEnd, 6], [glade + 60, 21], [gladeEnd - 60, 21], [park, 0], [4000, 0]]);
  for (let i = 0; i < MAP_H; i++) {
    const q = i + D0;
    flow[i] = famp[i] * (1 - still[i]) * (Math.sin(q / 37 + f3) * 0.72 + Math.sin(q / 23.5 + f4) * 0.28);
  }
  // Smooth the flow line so its bends stay rideable.
  for (let pass = 0; pass < 3; pass++) {
    const src = flow.slice();
    for (let i = 0; i < MAP_H; i++) { let s = 0; for (let k = -9; k <= 9; k++) s += src[clamp(i + k, 0, MAP_H - 1)]; flow[i] = s / 19; }
  }

  const at = (arr, q) => { const i = clamp(q - D0, 0, MAP_H - 1.001), a = i | 0; return arr[a] + (arr[a + 1] - arr[a]) * (i - a); };

  for (const l of lips) if (l.flow) l.u = at(flow, l.d);

  // Logs and pillows live in the glades, beside or across the flow line.
  for (let q = glade + 70, n = 0; q < gladeEnd - 60; q += r.range(62, 92), n++) {
    if (lips.some((l) => Math.abs(l.d - q) < 40)) { q += 24; continue; }
    const s = n % 2 ? 1 : -1;
    rails.push({ d: q, u: at(flow, q) + s * r.range(1.5, 4.5), len: r.range(10, 15), kind: 'log', yaw: (at(flow, q + 12) + at(cx, q + 12) - at(flow, q) - at(cx, q)) / 12 });
  }
  for (let q = glade + 30; q < gladeEnd - 30; q += r.range(17, 30)) {
    const pr = r.range(2.8, 5.2), pu = at(flow, q) + r.sign() * r.range(0, 15), ph = pr * r.range(0.13, 0.19); // any steeper and they kick like a ramp
    if (rails.some((l) => l.kind === 'log' && q > l.d - pr * 1.6 && q < l.d + l.len + pr * 1.6 && Math.abs(pu - l.u) < pr + 4)) continue;
    pillows.push({ d: q, u: pu, r: pr, h: ph });
  }
  for (let q = 60; q < chute - 40; q += r.range(26, 48)) {
    if (at(still, q) > 0.3) continue;
    const pr = r.range(3.5, 7);
    pillows.push({ d: q, u: r.range(-46, 46), r: pr, h: pr * r.range(0.14, 0.2) });
  }

  // The crevasse: edge(x) gives where its uphill and downhill lips run and how deep it is there.
  const gn = new Noise(seed * 31 + 6), gap = { d0: mega + 4, d1: mega + 25, u0: -36, u1: 36, x: at(cx, mega + 14), depth: 26 };
  gap.edge = (wx) => {
    const u = wx - gap.x, t = 1 - smooth(19, 36, Math.abs(u)), half = ((gap.d1 - gap.d0) / 2) * t, mid = (gap.d0 + gap.d1) / 2;
    const a = gn.n2(u / 11, 3.3) * 1.7 + gn.n2(u / 4.1, 8.1) * 0.4, b = gn.n2(u / 12, 13.7) * 1.9 + gn.n2(u / 4.5, 18.1) * 0.4;
    return [mid - half + a * t, mid + half + b * t, gap.depth * Math.min(1, t * 1.7)];
  };

  // A chairlift runs dead straight from the base to the top of the park, on whichever side needs the smaller detour.
  const la = park - 46, lb = finish + 34;
  const lift = [-1, 1].map((side) => {
    const a = at(cx, la) + side * (at(W, la) + 9), b = at(cx, lb) + side * 50;
    let push = 0;
    for (let q = la; q <= lb; q += 4) push = Math.max(push, at(W, q) + 8 - side * (lerp(a, b, (q - la) / (lb - la)) - at(cx, q)));
    return { side, push, d0: la, d1: lb, x0: a + side * push, x1: b + side * push, clear: 8 };
  }).sort((a, b) => a.push - b.push)[0];
  lift.at = (q) => lerp(lift.x0, lift.x1, (q - la) / (lb - la));
  lift.towers = Array.from({ length: 13 }, (_, i) => lerp(la + 26, lb - 26, i / 12));

  // The village at the foot: a lodge facing the finish and chalets scattered down the valley.
  // Each is { x, d, w (across the ridge), l (along it), floors, yaw, kind, r (keep-clear radius) }.
  const village = [], rv = rng(seed * 379 + 5), fx = at(cx, finish);
  village.push({ x: fx - lift.side * 66, d: finish + 52, w: 15, l: 30, floors: 3, yaw: lift.side * 0.5, kind: 'lodge', r: 22 });
  for (let i = 0; i < 400 && village.length < 21; i++) {
    const vd = finish + rv.range(28, 420), vx = fx + rv.sign() * rv.range(54, 175);
    const w = rv.range(8, 11.5), l = w * rv.range(1.1, 1.5), rad = 12 + l * 0.35;
    if (Math.abs(vx - lift.at(Math.min(vd, lb))) < 26 && vd < lb + 34) continue;
    if (village.some((v) => Math.hypot(v.x - vx, v.d - vd) < v.r + rad)) continue;
    village.push({ x: vx, d: vd, w, l, floors: rv.int(1, 2), yaw: rv.range(-0.7, 0.7) + (rv() < 0.4 ? Math.PI / 2 : 0), kind: 'chalet', r: rad });
  }

  return {
    seed, P, cx, W, wallH, wallW, rough, groom, treeIn, treeOut, still, flow, slope: sl,
    lips, cliffs, kickers, rails, pillows, gates, zones, calm, gap, lift, village,
    marks: { chute, chuteEnd, glade, gladeEnd, park, parkEnd, mega, finish },
    at,
  };
}

// --- Heightfield ---------------------------------------------------------------------
const cr = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

export class Heightfield {
  constructor(H, w, h, x0, z0, cell) { Object.assign(this, { H, w, h, x0, z0, cell }); } // z decreases with row
  inside(x, z, m = 2) {
    const i = (x - this.x0) / this.cell, k = (this.z0 - z) / this.cell;
    return i >= m && k >= m && i < this.w - 1 - m && k < this.h - 1 - m;
  }
  at(x, z) {
    const { H, w, h, cell } = this;
    const i = clamp((x - this.x0) / cell, 1, w - 3), k = clamp((this.z0 - z) / cell, 1, h - 3);
    const a = i | 0, b = k | 0, fx = i - a, fy = k - b;
    let o = (b - 1) * w + a - 1;
    const r0 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx); o += w;
    const r1 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx); o += w;
    const r2 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx); o += w;
    const r3 = cr(H[o], H[o + 1], H[o + 2], H[o + 3], fx);
    return cr(r0, r1, r2, r3, fy);
  }
}

// Fill the 1 m course map from the plan, blending into the regional mountain at its edges.
export async function sculpt(plan, region, tick) {
  const { P, cx, W, wallH, wallW, rough, still, groom } = plan;
  const N = new Noise(plan.seed * 31 + 5);
  const H = new Float32Array(MAP_W * MAP_H);
  const { chute, chuteEnd, mega } = plan.marks;
  for (let row = 0; row < MAP_H; row++) {
    const d = row + D0, z = -d, p = P[row], c = cx[row], w = W[row], wh = wallH[row], ww = wallW[row];
    const calm = 1 - still[row] * 0.86, ro = rough[row], gr = groom[row];
    const rocky = smooth(chute - 110, chute - 10, d) * (1 - smooth(chuteEnd - 40, chuteEnd + 40, d));
    for (let col = 0; col < MAP_W; col++) {
      const x = col + X0, u = x - c, au = Math.abs(u);
      const ax = Math.abs(x);
      const k = smooth(196, 250, ax);
      let y = 0;
      if (k < 1) {
        const side = smooth(0, 1, (au - w) / ww);
        y = p + wh * side + Math.min(au, w + 30) * au * 0.0011 * (1 - gr * 0.55);
        const inRun = 1 - smooth(w - 14, w + 24, au);
        const a = ro * lerp(1, calm, inRun);
        y += N.n2(x / 47, z / 47) * 3.4 * a + N.n2(x / 19 + 40, z / 23) * 1.05 * a;
        y += N.n2(x / 7.3, z / 8.1 + 11) * 0.2 * a;
        if (side > 0) {
          y += N.n2(x / 31 + 9, z / 31) * 5 * side * (0.3 + ro) + N.n2(x / 11, z / 11 + 70) * 1.5 * side * (0.3 + ro);
          if (rocky > 0) {
            const q = Math.min(side * (1.25 - side) * 3.4, 1) * rocky;
            y += (N.ridged(x / 38, z / 30, 4) - 0.45) * 17 * q + (N.ridged(x / 9, z / 9 + 5, 3) - 0.4) * 3.0 * q;
            // Tilted beds of rock weather into steps: a short cliff, then a ledge that holds snow.
            // Uneven ones: beds vary in thickness and pinch out, or from a distance the wall looks combed.
            const t = y + x * 0.22 + z * 0.10, bed = t / 8.5 + N.n2(t / 33, x / 85 + 7) * 1.7 + N.n2(x / 41, z / 41 + 3) * 1.1, f = bed - Math.floor(bed);
            const kept = smooth(-0.22, 0.30, N.n2(x / 27 + 5, z / 21) + 0.6 * N.n2(x / 70, z / 70 + 2));
            y += (smooth(0.12, 0.62, f) - f) * 8.5 * 0.80 * kept * Math.min(1, q * 1.2);
          }
        }
      }
      if (k > 0) { const g = region.at(x, z); y = k < 1 ? lerp(y, g, k) : g; }
      H[row * MAP_W + col] = y;
    }
    if ((row & 511) === 511) await tick(row / MAP_H);
  }

  const edit = (d0, d1, u0, u1, fn) => {
    for (let q = Math.floor(d0); q <= Math.ceil(d1); q++) {
      const row = q - D0; if (row < 0 || row >= MAP_H) continue;
      const c = cx[row];
      for (let col = Math.max(0, Math.floor(c + u0 - X0)); col <= Math.min(MAP_W - 1, Math.ceil(c + u1 - X0)); col++) {
        const o = row * MAP_W + col;
        H[o] = fn(H[o], q, col + X0 - c);
      }
    }
  };
  // Cliffs: hold the slope flat, then let it fall away.
  for (const k of plan.cliffs) {
    edit(k.d - 24, k.d + 24, k.u - k.w - 14, k.u + k.w + 14, (y, d, u) => {
      const lat = 1 - smooth(k.w - 5, k.w + 7, Math.abs(u - k.u) + N.n2(d / 9, u / 9) * 5);
      const wob = N.n2(u / 8, k.d) * 5 + N.n2(u / 2.7, k.d + 9) * 1.4;
      const wide = smooth(k.d - 22, k.d + 22, d), sharp = smooth(k.d - 0.9, k.d + 0.9, d + wob);
      return y + k.h * (wide - sharp) * lat;
    });
  }
  // Wind lips: a long smooth ramp with an abrupt lee side.
  for (const l of plan.lips) {
    edit(l.d - l.len - 2, l.d + 3, l.u - l.w - 5, l.u + l.w + 5, (y, d, u) => {
      const v = Math.abs(u - l.u);
      const lat = 1 - smooth(l.w * 0.55, l.w, v);
      const edge = l.d - v * v * 0.018;
      const s = (d - (edge - l.len)) / l.len;
      if (s <= 0) return y;
      const ramp = s < 1 ? s * s : Math.max(0, 1 - (d - edge) / 1.3);
      return y + l.h * ramp * lat;
    });
  }
  for (const b of plan.pillows) {
    edit(b.d - b.r * 1.6, b.d + b.r * 1.6, b.u - b.r * 1.4, b.u + b.r * 1.4, (y, d, u) => {
      const s = (d - b.d) / b.r, t = (u - b.u) / b.r;
      const q = Math.hypot(s > 0 ? s * 1.25 : s * 0.75, t);
      return y + b.h * (1 - smooth(0.15, 1.05, q));
    });
  }
  // The crevasse under the big kicker. Its ice walls are a mesh (props.js) that follows gap.edge, so the snow
  // here drops away just outside those lips and the mesh covers the seam.
  const { gap } = plan;
  for (let row = Math.floor(gap.d0 - 8 - D0); row <= gap.d1 + 8 - D0; row++) {
    for (let col = Math.max(0, Math.floor(gap.x + gap.u0 - 4 - X0)); col <= Math.min(MAP_W - 1, gap.x + gap.u1 + 4 - X0); col++) {
      const [a, b, depth] = gap.edge(col + X0), d = row + D0;
      if (depth > 0) H[row * MAP_W + col] -= depth * (1 - smooth(1.0, 2.3, Math.max(a - d, d - b)));
    }
  }

  return new Heightfield(H, MAP_W, MAP_H, X0, -D0, 1);
}
