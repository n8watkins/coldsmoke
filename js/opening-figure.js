// The rider of the loading picture painted by the processor alone, small, on nothing: for the flip book of opening-worker.js. It takes the same arrays
// of the same body as the graphics card would, and lights each corner by itself; at a hundred pixels from head to foot nobody could tell more.
import { sat, smooth, clamp, lerp } from './math.js';
import { Noise } from './noise.js';
import { SUN, FLAKES, STRIDE } from './opening-ride.js';

const { abs, min, max, floor, ceil, sqrt, hypot } = Math, FINE = 2; // twice as fine as it is shown, so that the edges are smooth
const LIGHTS = [[0.92, 0.42, 0.34], [3.05, 2.45, 1.72], [0.27, 0.38, 0.80], [0.40, 0.56, 0.88], [0.27, 0.29, 0.50], [0.52, 0.55, 0.62], [186, 180, 220], [234, 238, 245], [104, 116, 186], [128, 158, 200]]; // in the blue hour and in the morning: the sun, the sky, what comes back from the snow, a cloud of it, a shadow on it
const linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
const FILM = Float32Array.from({ length: 1025 }, (_, i) => { const c = (i / 1024) ** 2 * 8 * 0.52; return 255 * sat((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14)) ** 0.4545; }), film = (c) => FILM[c > 8 ? 1024 : (sqrt(c / 8) * 1024 + 0.5) | 0]; // from light to paint as in opening-scene.js, looked up: it is asked forty thousand times for one picture

export class Figure {
  constructor({ meshes, outfit, art, ski, hide }, cell) {
    let n = 0, m = 0; for (const b of meshes) { n += b.n; m += b.i; } this.n = n; this.cell = cell; this.ski = !!ski; const size = this.size = cell * FINE;
    this.pos = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3); this.bone = new Uint8Array(n * 4); this.wt = new Float32Array(n * 4); this.part = new Uint8Array(n); this.paint = new Float32Array(n * 4); const idx = []; let at = 0; // paint: three colours and how much of the sky it sees
    const O = Object.fromEntries(Object.entries(outfit).map(([k, v]) => [k, /^#\w{6}$/.test(v) ? linear(v) : v])), px = art.getContext('2d').getImageData(0, 0, art.width, art.height);
    meshes.forEach((b, k) => {
      for (let i = 0; i < b.n; i++) { const o = at + i, p = b.info[i * 4]; this.part[o] = p; for (let c = 0; c < 3; c++) { this.pos[o * 3 + c] = b.pos[i * 3 + c]; this.nrm[o * 3 + c] = b.nrm[i * 4 + c] / 32767; } for (let c = 0; c < 4; c++) { this.bone[o * 4 + c] = b.bone[i * 4 + c]; this.wt[o * 4 + c] = b.wt[i * 4 + c] / 255; } this.paint.set(this.dye(O, px, p, b, i), o * 4); }
      for (let i = 0; i < b.i; i += 3) if (k || !(hide >> b.info[b.idx[i] * 4] & 1)) idx.push(at + b.idx[i], at + b.idx[i + 1], at + b.idx[i + 2]); at += b.n;
    });
    this.idx = Uint32Array.from(idx); this.seen = new Float32Array(n * 6); this.world = new Float32Array(n * 3); this.deep = new Float32Array(size * size); this.rgba = new Float32Array(size * size * 4); // seen: where in the cell, how far, three colours
    this.air = new Float32Array(cell * cell * 4); const N = new Noise(11), mid = cell / 2 - 0.5; this.thin = Float32Array.from({ length: cell * cell }, (_, i) => { const x = (i % cell - mid) / mid, y = (floor(i / cell) - mid) / mid; return smooth(0.95, 0.30, hypot(x, y) + 0.22 * N.n2(x * 2.6, y * 2.6) + 0.12 * N.n2(x * 7, y * 7)); }); this.puff = Float32Array.from({ length: 65 }, (_, i) => smooth(1, 0.1, sqrt(i / 64)) * 0.9); this.light(1); // one cell, light times cover; how thick a ball of snow is, by the square of the way out from its middle
  }
  // The hour, 0 to 1, as `day` in opening-scene.js.
  light(day) { const [sun, sky, low, snow, dark] = [0, 2, 4, 6, 8].map((i) => LIGHTS[i].map((v, c) => lerp(v, LIGHTS[i + 1][c], day))), more = (0.62 + 0.16 * (1 - day)) / 0.62; this.hour = { sun: sun.map((v) => v * more), sky: sky.map((v) => v * more), low: low.map((v) => v * more), snow, dark }; }
  // What color a corner has: rider.js in very few words.
  dye(O, px, part, b, i) {
    const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2], arm = b.info[i * 4 + 3] > 127, u = b.uv[i * 2], front = b.nrm[i * 4 + 2] > 0, { cut, main: A, second: B, accent: C } = O, sky = b.info[i * 4 + 1] / 255; let c = [0.04, 0.04, 0.045];
    if (part === 0) { // the yoke, the belt or the squares, by the number of the cut
      const d = cut === 0 ? (arm ? 0.118 - u : y - (front ? 1.268 + 0.34 * abs(x) : 1.262 + 0.16 * abs(x))) : cut === 1 ? 0.07 - (arm ? abs(u - 0.205) : abs(y - 1.168 - 0.1 * abs(x))) : cut === 3 ? (arm ? 0.30 - u : y - 1.15) : cut === 5 ? (arm ? u - 0.30 : 1.15 - y) : cut === 7 ? (arm || !front ? -1 : 1 - hypot(x / 0.15, (y - 1.02) / 0.265)) : cut === 2 ? (arm ? -x : 0.05 - abs(0.62 * (y - 1.355) + 0.13)) : -1;
      c = cut !== 7 && abs(d) < 0.018 ? C : d > 0 ? B : cut === 4 && (floor(y / 0.046) + floor(x / 0.046)) & 1 ? A.map((v) => v * 0.4) : A;
    } else if (part === 17 || part === 18) { // the board or the skis have a picture of their own
      const base = part === 18, v = this.ski ? ((((x > 0 ? 0.158 : -0.158) - x) * (base ? -6.9 : 6.9) + 0.5) * 0.5 + (x > 0 ? 0 : 0.5)) : z * (base ? -3.279 : 3.279) + 0.5, s = this.ski ? (z - 0.045) * 0.58 + 0.5 : x * 0.641 + 0.5;
      const o = (clamp(floor((v * 0.390625 + (base ? 0.3984 : 0)) * px.height), 0, px.height - 1) * px.width + clamp(floor(s * px.width), 0, px.width - 1)) * 4; c = [0, 1, 2].map((k) => (px.data[o + k] / 255) ** 2.2);
    } else c = { 1: cut === 7 ? A : O.pant2, 2: cut === 0 ? B : A, 3: cut === 1 ? A : B, 4: cut === 7 || cut === 5 ? A : O.pant, 5: y < 0.034 ? c : O.boot, 6: cut === 7 ? A : O.mitt, 7: abs(x) < 0.035 && y > 1.64 ? O.shell2 : O.shell, 9: O.neck, 10: O.pack, 11: O.pack, 13: O.shell2, 14: O.lensA, 15: c, 19: O.boot2, 21: O.shell, 22: O.shell2, 23: u * 6 & 1 ? A : B, 24: u * u + b.uv[i * 2 + 1] < 0.3 ? B : A, 25: C, 28: O.boot2 }[part] || c;
    const powder = part === 4 || part === 5 || part === 15 ? 0.75 * smooth(0.55, 0.05, y) * (abs((x * 37 + y * 53 + z * 29) % 2) > 0.9 ? 1 : 0.15) : 0; return [...c.map((v) => v + (0.88 - v) * powder), sky];
  }

  // One cell of whoever it is. The lens is from `aim`, the box from `find`. sheet: bytes of a picture `across` cells wide, nth: which of them. flakes: the snow in the air.
  draw(who, { vp: m, eye, wide }, [cx, cy, half], tall, sheet, across, nth, flakes) {
    const { pose } = who, { size, cell, n, seen, idx, rgba, deep, part, pos: P, nrm: q, bone, wt, paint: dyes, ski } = this, [ox, oy, oz] = pose.origin, M = pose.m, bend = ski ? pose.bends : pose.flex, B = pose.balls, { world, hour: { sun: SUNLIGHT, sky: SKY, low: LOW, snow: WHITE } } = this, sx = tall / half * size / 2, sy = size / half / 2;
    const put = (px, py, pz, o) => { const w = m[3] * px + m[7] * py + m[11] * pz + m[15]; seen[o] = size / 2 + ((m[0] * px + m[4] * py + m[8] * pz + m[12]) / w - cx) * sx; seen[o + 1] = size / 2 - ((m[1] * px + m[5] * py + m[9] * pz + m[13]) / w - cy) * sy; seen[o + 2] = w; };
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = i * 4, k = part[i], X = P[a], Z = P[a + 2]; let Y = P[a + 1];
      if (k > 16 && k < 20) { if (ski) { const l = Z - 0.045, e = max(abs(l) - 0.24, 0) / 0.62; Y += bend[(X > 0 ? 0 : 2) + (l > 0 ? 0 : 1)] * e * e; } else { const e = max(abs(X) - 0.35, 0) / 0.43; Y += bend[X > 0 ? 0 : 1] * e * e; } }
      let wx = 0, wy = 0, wz = 0, nx = 0, ny = 0, nz = 0;
      for (let j = 0; j < 4; j++) { const w = wt[b + j]; if (!w) continue; const o = bone[b + j] * 12; wx += w * (M[o] * X + M[o + 1] * Y + M[o + 2] * Z + M[o + 3]); wy += w * (M[o + 4] * X + M[o + 5] * Y + M[o + 6] * Z + M[o + 7]); wz += w * (M[o + 8] * X + M[o + 9] * Y + M[o + 10] * Z + M[o + 11]); nx += w * (M[o] * q[a] + M[o + 1] * q[a + 1] + M[o + 2] * q[a + 2]); ny += w * (M[o + 4] * q[a] + M[o + 5] * q[a + 1] + M[o + 6] * q[a + 2]); nz += w * (M[o + 8] * q[a] + M[o + 9] * q[a + 1] + M[o + 10] * q[a + 2]); }
      const l = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l; world[a] = wx + ox; world[a + 1] = wy + oy; world[a + 2] = wz + oz; put(wx + ox, wy + oy, wz + oz, i * 6);
      let open = dyes[b + 3]; for (let j = 0; j < 36; j += 4) { const dx = B[j] - wx, dy = B[j + 1] - wy, dz = B[j + 2] - wz, r2 = B[j + 3] * B[j + 3], l2 = dx * dx + dy * dy + dz * dz, to = nx * dx + ny * dy + nz * dz; if (to > 0) open *= 1 - 0.8 * min(to / sqrt(l2), 1) * min(r2 / max(l2, r2 * 0.8), 1); }
      let vx = eye[0] - wx - ox, vy = eye[1] - wy - oy, vz = eye[2] - wz - oz; const lv = 1 / sqrt(vx * vx + vy * vy + vz * vz); vx *= lv; vy *= lv; vz *= lv;
      const sun = max(nx * SUN[0] + ny * SUN[1] + nz * SUN[2], 0) * (0.35 + 0.65 * open), nv = max(nx * vx + ny * vy + nz * vz, 0), edge = (1 - nv) ** 3, back = max(-vx * SUN[0] - vy * SUN[1] - vz * SUN[2], 0), up = 0.5 + 0.5 * ny, shiny = k === 14 || k === 7 || k === 17 || k === 18 ? 0.25 * edge + 0.05 : 0;
      for (let c = 0; c < 3; c++) { const paint = dyes[b + c], sky = (LOW[c] * (1 - up) + SKY[c] * 1.05 * up) * open; seen[i * 6 + 3 + c] = film(paint * (SUNLIGHT[c] * sun * 0.8 + sky) + (0.4 + 0.6 * paint) * edge * (0.25 * sky + SUNLIGHT[c] * (0.10 * sun + 0.55 * back * back * open)) + shiny * (sky * 2 + 0.3)); }
    }
    // First the shadow, thrown along the light onto the plane of the snow under them, then they.
    rgba.fill(0); deep.fill(1e9); const { n: g, pos, groundY } = who.R, low = [pos[0], groundY + 0.02, pos[2]], down = g[0] * SUN[0] + g[1] * SUN[1] + g[2] * SUN[2], dark = 0.62 * smooth(1.8, 0.3, who.R.height), keep = dark > 0.02 && seen.slice(); // and none where there may be a lip or a drop under them instead of that plane
    if (keep) { for (let i = 0; i < n; i++) { const a = i * 3, t = ((world[a] - low[0]) * g[0] + (world[a + 1] - low[1]) * g[1] + (world[a + 2] - low[2]) * g[2]) / down; put(world[a] - SUN[0] * t, world[a + 1] - SUN[1] * t, world[a + 2] - SUN[2] * t, i * 6); } this.fill(dark); seen.set(keep); } this.fill(0);
    // Snow in the air behind them, they, snow in front of them; and the cell runs out towards its edges. The snow does so long before, and raggedly: a cloud as round as the cell would look like a lamp.
    const { air, puff, thin } = this, dist = hypot(eye[0] - ox, eye[1] - oy, eye[2] - oz), fall = [], near = []; air.fill(0);
    for (let i = 0; i < FLAKES * STRIDE; i += STRIDE) if (flakes[i + 4] > 0.01) { put(flakes[i], flakes[i + 1], flakes[i + 2], 0); if (seen[2] > 0.4) (seen[2] < dist ? near : fall).push([seen[0] / FINE, seen[1] / FINE, max(flakes[i + 3] * cell / (seen[2] * half * Math.tan(wide / 2) * 2), 0.6), min(flakes[i + 4] * (flakes[i + 5] ? 1.1 : seen[2] < dist ? 0.2 : 0.42), 1)]); }
    const snow = (list) => { for (const [px, py, r, thick] of list) for (let y = max(ceil(py - r), 0), y1 = min(py + r, cell - 1), k = 64 / (r * r); y <= y1; y++) for (let x = max(ceil(px - r), 0), x1 = min(px + r, cell - 1); x <= x1; x++) {
      const q = ((x - px) ** 2 + (y - py) ** 2) * k; if (q >= 64) continue; const a = puff[q | 0] * thick * thin[y * cell + x], o = (y * cell + x) * 4, b = 1 - a; air[o] = air[o] * b + WHITE[0] * a; air[o + 1] = air[o + 1] * b + WHITE[1] * a; air[o + 2] = air[o + 2] * b + WHITE[2] * a; air[o + 3] = air[o + 3] * b + a;
    } };
    snow(fall); for (let j = 0, o = 0; j < cell; j++) for (let i = 0; i < cell; i++, o += 4) { const a = (j * size + i) * FINE * 4, b = a + size * 4, k = (rgba[a + 3] + rgba[a + 7] + rgba[b + 3] + rgba[b + 7]) / 4; if (!k) continue; for (let c = 0; c < 3; c++) air[o + c] = air[o + c] * (1 - k) + (rgba[a + c] * rgba[a + 3] + rgba[a + 4 + c] * rgba[a + 7] + rgba[b + c] * rgba[b + 3] + rgba[b + 4 + c] * rgba[b + 7]) / 4; air[o + 3] = air[o + 3] * (1 - k) + k; } snow(near);
    const row = across * cell * 4, from = floor(nth / across) * cell * row + nth % across * cell * 4, mid = cell / 2 - 0.5;
    for (let j = 0, o = 0; j < cell; j++) for (let i = 0; i < cell; i++, o += 4) { const a = air[o + 3]; if (a < 0.004) continue; const to = from + j * row + i * 4; sheet[to] = air[o] / a; sheet[to + 1] = air[o + 1] / a; sheet[to + 2] = air[o + 2] / a; sheet[to + 3] = 255 * a * smooth(1, 0.76, hypot(i - mid, j - mid) / mid); }
  }
  // Triangle by triangle, each from its own box: they are a few pixels each. shadow: how dark, if it is one.
  fill(shadow) {
    const { size, seen: s, idx, rgba, deep, hour: { dark } } = this;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 6, b = idx[t + 1] * 6, c = idx[t + 2] * 6, ax = s[a], ay = s[a + 1], bx = s[b], by = s[b + 1], ex = s[c], ey = s[c + 1], area = (bx - ax) * (ey - ay) - (by - ay) * (ex - ax); if (!area || (shadow && min(s[a + 2], s[b + 2], s[c + 2]) < 1)) continue; // high up it can fall behind the lens
      const x0 = max(ceil(min(ax, bx, ex) - 0.5), 0), x1 = min(floor(max(ax, bx, ex) - 0.5), size - 1), y0 = max(ceil(min(ay, by, ey) - 0.5), 0), y1 = min(floor(max(ay, by, ey) - 0.5), size - 1), k = 1 / area;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, v = ((px - ax) * (ey - ay) - (py - ay) * (ex - ax)) * k, w = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) * k, u = 1 - v - w; if (u < 0 || v < 0 || w < 0) continue; const o = y * size + x, i = o * 4;
        if (shadow) { rgba[i] = dark[0]; rgba[i + 1] = dark[1]; rgba[i + 2] = dark[2]; rgba[i + 3] = shadow; continue; }
        const d = u * s[a + 2] + v * s[b + 2] + w * s[c + 2]; if (d >= deep[o]) continue; deep[o] = d; rgba[i] = u * s[a + 3] + v * s[b + 3] + w * s[c + 3]; rgba[i + 1] = u * s[a + 4] + v * s[b + 4] + w * s[c + 4]; rgba[i + 2] = u * s[a + 5] + v * s[b + 5] + w * s[c + 5]; rgba[i + 3] = 1;
      }
    }
  }
}
