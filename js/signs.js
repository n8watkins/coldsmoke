// Gates, arches and boards: they tell a rider at 110 km/h where to go and what is coming.
//
//   Gates and flags are instanced, because they move: poles bend, cloth flaps, and a gate shows whether you rode it.
//   All the rest is built once per mountain, fitted to the snow and merged into one mesh, sorted down the hill.
//
// The sun always stands down the hill, so a rider only ever sees the shady side of a sign. That is why everything
// here is cloth or thin sheet that lets the light through: against the sun it glows instead of going black.
import { gl, Program, Tex, Mesh, DynBuffer, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, SHADOW_FS, shared } from './shading.js';
import { ZONES } from './levels.js';
import { MAP_W, MAP_H, X0, D0 } from './course.js';
import { clamp, lerp, smooth, damp, norm, cross, sphereInFrustum, TAU } from './math.js';

const { PI, min, max, abs, sqrt, floor, ceil, round, sin, cos, acos, atan2, hypot } = Math;

const HEX = {
  snow: 0xf4f8fb, spruce: 0x123c30, moss: 0x1c5644, ink: 0x0b211b, yellow: 0xffc21a, red: 0xcf2e24, blue: 0x1f66ad,
  green: 0x23934a, orange: 0xf0741f, log: 0xa3713f, pine: 0xb98a55, cane: 0xcf9f4a, iron: 0x2a2f33, zinc: 0x9aa3a8, rope: 0xe9e3d4, lamp: 0xffe0b0,
};

// ==== artwork ================================================================================================
// Lettering and pictures are painted on a canvas once per mountain. A sign has a ground colour of its own and three inks
// on top: snow white, signal yellow and a dark one. Each ink has a colour channel to itself, so the shader can cut
// the shapes out again and their edges stay sharp however close you stand.
const INK = { snow: '#f00', yellow: '#0f0', dark: '#00f' }, NOT = { snow: '#0ff', yellow: '#f0f', dark: '#ff0' };
const FACE = 'Anybody, "Arial Black", Arial, sans-serif';
const CUTS = ['ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'normal', 'semi-expanded', 'expanded', 'extra-expanded'];

class Art {
  constructor(g) { this.g = g; }
  ink(name) { this.g.globalCompositeOperation = 'lighter'; this.g.fillStyle = this.g.strokeStyle = INK[name]; }
  rub(name) { this.g.globalCompositeOperation = 'multiply'; this.g.fillStyle = this.g.strokeStyle = NOT[name]; }
  // Draw with x, y as the corner and units k pixels big.
  at(x, y, k, fn) { const { g } = this; g.save(); g.translate(x, y); g.scale(k, k); fn(); g.restore(); }
  poly(...p) { const { g } = this; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }
  disc(x, y, r) { const { g } = this; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }

  // Two discs and the rubber band round them.
  limb([ax, ay], ra, [bx, by], rb, grow = 0) {
    const { g } = this, d = hypot(bx - ax, by - ay) || 1e-3, t = atan2(by - ay, bx - ax), s = acos(clamp((ra - rb) / d, -1, 1));
    g.beginPath(); g.arc(ax, ay, ra + grow, t + s, t - s + TAU); g.arc(bx, by, rb + grow, t - s, t + s); g.closePath(); g.fill();
  }

  // One line in the widest cut of the typeface that fits. cap: height of a capital.
  text(s, x, y, w, cap) {
    const { g } = this; let size = cap / 0.68, i = CUTS.length - 1, m;
    const measure = () => { g.font = `800 ${CUTS[i] === 'normal' ? '' : CUTS[i]} ${size}px ${FACE}`; return g.measureText(s).width; };
    while ((m = measure()) > w && i) i--;
    if (m > w) { size *= w / m; m = measure(); }
    // The cuts come in steps. Stretch the letters the rest of the way.
    g.save(); g.translate(x, y); g.scale(min(w / m, i < CUTS.length - 1 ? 1.16 : 1), 1); g.textAlign = 'center'; g.fillText(s, 0, 0); g.restore();
  }

  // A band along fn(0..1) with an arrowhead on its end.
  way(fn, w, head, grow = 0) {
    const { g } = this, n = 48, r = w / 2 + grow, h = head + grow * 1.6, end = fn(1), sides = [[], []];
    const aim = (t) => { const p = fn(max(t - 0.01, 0)), q = fn(min(t + 0.01, 1)); return atan2(q[1] - p[1], q[0] - p[0]); };
    for (let i = 0; i <= n; i++) {
      const p = fn(i / n), a = aim(i / n);
      sides[0].push([p[0] - sin(a) * r, p[1] + cos(a) * r]); sides[1].push([p[0] + sin(a) * r, p[1] - cos(a) * r]);
    }
    this.poly(...sides[0].concat(sides[1].reverse()).flat());
    g.save(); g.translate(...end); g.rotate(aim(0.995)); this.poly(h, 0, -head * 0.1 - grow, -h * 0.8, -head * 0.1 - grow, h * 0.8); g.restore();
  }
}
const ring = (cx, cy, rx, ry, from, to) => (t) => { const a = lerp(from, to, t) * PI / 180; return [cx + cos(a) * rx, cy + sin(a) * ry]; };
const curve = (a, b, c, d) => (t) => {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [0, 1].map((i) => a[i] * k[0] + b[i] * k[1] + c[i] * k[2] + d[i] * k[3]);
};

// The snowboarder of the lesson boards, given by the joints. Whatever lies in front rubs out a line round itself first, so
// arms and legs stay apart from afar.
const GAP = 1.5;
function rider(a, { hip, neck, head, legs, arms, board }) {
  const part = (p, q, r, front) => {
    const [from, mid, to] = p;
    if (front) { a.rub('snow'); a.limb(from, q[0], mid, q[1], GAP); a.limb(mid, q[1], to, q[2], GAP); }
    a.ink('snow'); a.limb(from, q[0], mid, q[1]); a.limb(mid, q[1], to, q[2]);
  };
  const LEG = [6.2, 5.2, 4.4], ARM = [4.2, 3.6, 3.3];
  part([hip, ...legs[0]], LEG); part([neck, ...arms[0]], ARM); part([hip, ...legs[1]], LEG, 0, true);
  a.ink('snow'); a.limb(hip, 6.4, neck, 8.2);
  part([neck, ...arms[1]], ARM, 0, true);
  a.rub('snow'); a.disc(...head, 6.9 + GAP); a.ink('snow'); a.disc(...head, 6.9);
  deck(a, ...board);
}
// Its board: the middle, degrees it is turned, half its length.
function deck(a, x, y, turn, l) {
  const { g } = a;
  g.save(); g.translate(x, y); g.rotate(turn * PI / 180); g.lineCap = g.lineJoin = 'round';
  for (const [ink, w] of [['rub', 5.4 + GAP * 2], ['ink', 5.4]]) {
    a[ink](ink === 'rub' ? 'snow' : 'yellow'); g.lineWidth = w; g.beginPath(); g.moveTo(-l, -l * 0.16);
    g.quadraticCurveTo(-l * 0.82, 0, -l * 0.62, 0); g.lineTo(l * 0.62, 0); g.quadraticCurveTo(l * 0.82, 0, l, -l * 0.16); g.stroke();
  }
  g.restore();
}

// One picture per lesson, in a box 104 wide and 92 high.
const LESSONS = {
  steer(a) {
    rider(a, { hip: [53, 48], neck: [61, 25], head: [67, 8.5], legs: [[[38, 58], [37, 76]], [[69, 58], [63, 71]]], arms: [[[43, 27], [30, 36]], [[76, 33], [88, 25]]], board: [50, 79.5, -10, 33] });
    a.ink('yellow'); a.poly(-4, 58, 14, 40, 14, 76); a.poly(108, 58, 90, 40, 90, 76);
  },
  jump(a) {
    const { g } = a; a.ink('snow'); g.beginPath(); g.moveTo(-6, 92); g.lineTo(-6, 88); g.quadraticCurveTo(22, 86, 38, 62); g.lineTo(45, 62); g.lineTo(45, 92); g.fill();
    rider(a, { hip: [66, 36], neck: [71, 15], head: [76, 0.5], legs: [[[52, 42], [56, 57]], [[82, 41], [79, 54]]], arms: [[[55, 14], [43, 5]], [[86, 21], [97, 12]]], board: [69, 60.5, -10, 30] });
    a.ink('yellow'); a.way(curve([-4, 74], [14, 72], [24, 58], [28, 36]), 7, 15);
  },
  spin(a) {
    rider(a, { hip: [51, 48], neck: [53, 25], head: [54, 8], legs: [[[37, 57], [40, 74]], [[66, 57], [63, 73]]], arms: [[[37, 32], [44, 42]], [[69, 32], [62, 43]]], board: [51, 78, -3, 32] });
    const way = ring(52, 41, 45, 13, -38, 218); a.rub('snow'); a.way(way, 7, 15, 1.8); a.ink('yellow'); a.way(way, 7, 15);
  },
  flip(a) {
    rider(a, { hip: [55, 38], neck: [50, 58], head: [45, 72], legs: [[[40, 35], [45, 22]], [[69, 33], [64, 21]]], arms: [[[36, 57], [28, 47]], [[63, 63], [74, 56]]], board: [54.5, 17.5, 1, 24] });
    a.ink('yellow'); a.way(ring(50, 45, 48, 47, 118, 398), 7, 16);
  },
  grab(a) {
    rider(a, { hip: [40, 49], neck: [55, 30], head: [66, 15], legs: [[[30, 60], [39, 74]], [[66, 55], [68, 70]]], arms: [[[38, 22], [22, 10]], [[64, 48], [54, 70]]], board: [53, 78, -8, 34] });
  },
  grind(a) {
    a.ink('snow'); a.poly(-6, 80, 110, 80, 110, 87, -6, 87); a.poly(12, 87, 19, 87, 19, 98, 12, 98); a.poly(85, 87, 92, 87, 92, 98, 85, 98);
    rider(a, { hip: [51, 46], neck: [58, 24], head: [63, 8], legs: [[[37, 55], [39, 70]], [[67, 55], [64, 69]]], arms: [[[43, 24], [29, 17]], [[73, 31], [87, 23]]], board: [51, 74.5, 0, 33] });
  },
};

// Warnings for a yellow diamond, in a box 100 wide. The arrow is always the way you are about to go.
const WARNINGS = {
  jump(a) {
    const { g } = a; a.ink('dark'); g.beginPath(); g.moveTo(14, 78); g.quadraticCurveTo(48, 78, 62, 47); g.lineTo(73, 47); g.lineTo(73, 78); g.fill();
    a.way(curve([15, 62], [38, 60], [44, 40], [55, 25]), 9, 19);
  },
  cliff(a) {
    a.ink('dark'); a.poly(8, 47, 52, 47, 48, 60, 53, 69, 47, 88, 37, 84, 8, 57);
    a.way(curve([16, 34], [56, 28], [74, 36], [74, 62]), 9, 19);
  },
  rail(a) {
    a.ink('dark'); a.poly(10, 58, 90, 58, 90, 67, 10, 67); a.poly(26, 67, 34, 67, 34, 81, 26, 81); a.poly(66, 67, 74, 67, 74, 81, 66, 81);
    a.way(curve([20, 41], [38, 41], [50, 41], [64, 41]), 9, 19);
  },
  gap(a) {
    a.ink('dark'); a.poly(5, 53, 37, 53, 34, 65, 38, 76, 34, 85, 5, 60); a.poly(95, 58, 63, 58, 66, 69, 62, 80, 66, 88, 95, 64);
    a.way(curve([21, 41], [32, 14], [62, 10], [75, 35]), 9, 19);
  },
};

// Trail symbols as in the HUD: the shape, how wide its box is (all are 40 high), and which dark ink it takes.
const CODES = {
  green: ['M4 20a16 16 0 1 0 32 0a16 16 0 1 0-32 0z', 40, 1, HEX.green], blue: ['M5 5h30v30H5z', 40, 2, HEX.blue],
  black: ['M20 1l17 19-17 19L3 20z', 40, 0, HEX.ink], double: ['M18 1l16 19-16 19L2 20zM50 1l16 19-16 19-16-19z', 68, 0, HEX.ink],
  park: ['M2 20a25 15 0 1 0 50 0a25 15 0 1 0-50 0z', 54, 3, HEX.orange],
};
const title = (s) => s[0].toUpperCase() + s.slice(1);

// The pictures themselves. Each has a size in pixels and draws itself from its own top left corner.
const PICTURE = {
  // One panel of a gate. The point always looks into the gate: the other side wears the same cloth the other way round.
  gate: () => ({ w: 196, h: 168, draw(a, w, h) {
    a.ink('snow'); a.poly(w * 0.15, h * 0.5, w * 0.47, h * 0.14, w * 0.74, h * 0.14, w * 0.42, h * 0.5, w * 0.74, h * 0.86, w * 0.47, h * 0.86);
    // Where the cloth lies double: the hem all round, the sleeves of the poles, a patch in every corner.
    a.ink('dark'); a.g.fillRect(0, 0, w, 9); a.g.fillRect(0, h - 9, w, 9); a.g.fillRect(0, 9, 13, h - 18); a.g.fillRect(w - 13, 9, 13, h - 18);
    for (const [x, y, i, j] of [[13, 9, 1, 1], [w - 13, 9, -1, 1], [13, h - 9, 1, -1], [w - 13, h - 9, -1, -1]]) a.poly(x, y, x + 26 * i, y, x, y + 26 * j);
  } }),
  lesson: (id) => ({ w: 312, h: 360, draw(a, w, h) {
    const k = w / 132; a.at(14 * k, 16 * k, k, () => LESSONS[id](a));
    a.ink('yellow'); a.g.fillRect(-3, h - 78, w + 6, 81); a.ink('dark'); a.text(title(id), w / 2, h - 19, w - 40, 41);
  } }),
  warning: (id) => ({ w: 256, h: 256, draw(a, w) {
    const m = w / 2, edge = (r) => a.poly(m, m - r, m + r, m, m, m + r, m - r, m);
    a.ink('dark'); edge(m * 0.95); a.rub('dark'); edge(m * 0.83); a.at(m * 0.265, m * 0.25, m * 0.0147, () => WARNINGS[id](a));
  } }),
  word: (id) => ({ w: 208, h: 64, draw(a, w, h) { a.ink('dark'); a.text(title(id), w / 2, h * 0.74, w - 26, h * 0.5); } }),
  // side: -1 points left, 1 right.
  pointer: (word, side) => ({ w: 400, h: 112, draw(a, w, h) {
    const { g } = a, e = 9, x = (q) => (side > 0 ? q : w - q), tip = h * 0.62;
    a.ink('dark'); g.lineWidth = 6; g.lineJoin = 'miter'; g.beginPath();
    for (const [q, y] of [[e, e], [w - tip, e], [w - e * 1.25, h / 2], [w - tip, h - e], [e, h - e]]) g.lineTo(x(q), y);
    g.closePath(); g.stroke(); a.text(word, x((w - tip * 0.72) / 2), h * 0.72, w - tip - 34, h * 0.47);
  } }),
  // The trail symbol on a white flag.
  flag: (code) => ({ w: 216, h: 128, draw(a, w, h) {
    const [path, box] = CODES[code], k = h * 0.70 / 40;
    a.ink('snow'); a.g.fillRect(-4, -4, w + 8, h + 8); a.ink('dark'); a.at(w * 0.45 - box * k / 2, h * 0.15, k, () => a.g.fill(new Path2D(path)));
  } }),
  // As on the sign the HUD lowers at the same moment: the symbol on white, the name beside it.
  name: (zone, w) => ({ w, h: 128, draw(a, _, h) {
    const [path, box] = trail(zone), k = h * 0.74 / 40, side = box * k + h * 0.26;
    a.ink('snow'); a.g.fillRect(-4, -4, side + 4, h + 8); a.ink('dark'); a.at(h * 0.13, h * 0.13, k, () => a.g.fill(new Path2D(path)));
    a.ink('snow'); a.text(zone, side + (w - side) / 2, h * 0.77, w - side - h * 0.42, h * 0.60);
  } }),
};

// Shelves for the pictures, tallest first. Returns how high they stack.
const WIDE = 2048, APART = 10;
function shelve(pictures) {
  let x = APART, y = APART, row = 0;
  for (const p of [...pictures].sort((a, b) => b.h - a.h)) {
    if (x + p.w + APART > WIDE) { x = APART; y += row + APART; row = 0; }
    p.x = x; p.y = y; x += p.w + APART; row = max(row, p.h);
  }
  return y + row + APART;
}

// ==== geometry ===============================================================================================
// What a surface is made of. The shaders below know these numbers.
const M = { CLOTH: 0, SHEET: 1, PENNANT: 2, CANE: 3, LOG: 4, PAINT: 5, SNOW: 6, LAMP: 7 };

// A growing list of vertices, 32 bytes each: place; normal, and how thin the part is; colour, and how much sky it
// sees; material, its parameter, light from the sign's own lamps, ink and looseness; place in the atlas or on the surface.
class Geo {
  constructor(ground = null) {
    this.ground = ground; this.n = 0; this.core = []; this.fine = []; this.list = this.core; this.things = [];
    this.room(4096); this.o = [0, 0, 0]; this.yaw = 0; this.pen(M.LOG, HEX.log);
  }
  room(n) {
    const f = new Float32Array(n * 8); if (this.f) f.set(this.f);
    this.f = f; this.b = new Uint8Array(f.buffer); this.s = new Int8Array(f.buffer); this.max = n;
  }
  // par, 0..1: depends on the material. thin: radius in metres, for things that may shrink below a pixel. flex: how loose cloth hangs.
  pen(mat, hex, { par = 0, ink = 0, thin = 0, flex = 0 } = {}) {
    this.mat = mat; this.hex = hex; this.par = par; this.inkNo = ink; this.thin = thin; this.flex = flex; return this;
  }
  // Work in a frame of its own: x to the reader's right, y up, z toward the reader.
  turn(o, yaw, fn) {
    const { o: o0, yaw: y0 } = this; this.o = this.world(o); this.yaw = y0 + yaw; fn(); this.o = o0; this.yaw = y0;
  }
  world([x, y, z]) { const c = cos(this.yaw), s = sin(this.yaw), { o } = this; return [o[0] + x * c + z * s, o[1] + y, o[2] - x * s + z * c]; }
  // The snow under a place in this frame, as a height in this frame.
  snow(x, z) { if (!this.ground) return 0; const p = this.world([x, 0, z]); return this.ground(p[0], p[2]) - this.o[1]; }

  v(p, n, u = 0, w = 0, ao = 1) {
    if (this.n === this.max) this.room(this.max * 2);
    const i = this.n++, f = i * 8, b = i * 32, q = this.world(p), c = cos(this.yaw), s = sin(this.yaw), l = 127 / (hypot(...n) || 1);
    this.f[f] = q[0]; this.f[f + 1] = q[1]; this.f[f + 2] = q[2];
    this.s[b + 12] = (n[0] * c + n[2] * s) * l; this.s[b + 13] = n[1] * l; this.s[b + 14] = (-n[0] * s + n[2] * c) * l; this.s[b + 15] = min(this.thin * 10, 1) * 127;
    this.b[b + 16] = this.hex >> 16; this.b[b + 17] = this.hex >> 8; this.b[b + 18] = this.hex; this.b[b + 19] = clamp(ao, 0, 1) * 255;
    this.b[b + 20] = this.mat; this.b[b + 21] = this.par * 255; this.b[b + 22] = 0; this.b[b + 23] = this.inkNo + 8 * round(this.flex * 31);
    this.f[f + 6] = u; this.f[f + 7] = w; return i;
  }
  tint(i, hex) { const b = i * 32 + 16; this.b[b] = hex >> 16; this.b[b + 1] = hex >> 8; this.b[b + 2] = hex; }
  tri(a, b, c) { this.list.push(a, b, c); }
  quad(a, b, c, d) { this.list.push(a, b, c, a, c, d); }

  // A sheet of nu by nv points, given by fn(u, v) = [x, y, z, atlas u, atlas v, sky, par]. Its front is where u goes right and v goes up.
  grid(nu, nv, fn, { wrap = false, flat = null } = {}) {
    const P = [], at = (i, j) => P[clamp(j, 0, nv - 1) * nu + (wrap ? (i + nu - 1) % (nu - 1) : clamp(i, 0, nu - 1))], first = this.n;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) P.push(fn(i / (nu - 1), j / (nv - 1)));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = P[j * nu + i], a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
      const n = flat || cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]);
      this.par = p[6] ?? this.par; this.v(p, n, p[3], p[4], p[5] ?? 1);
    }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const k = first + j * nu + i; this.quad(k, k + 1, k + nu + 1, k + nu); }
  }

  // A round pole through the given points. r: its radius, or one for each end.
  pole(path, r, sides = 8, { ends = true, sky = () => 1 } = {}) {
    const n = path.length, [r0, r1] = [r].flat().concat(r), at = (j) => path[clamp(j, 0, n - 1)];
    let long = 0; const along = path.map((p, j) => (long += j ? hypot(p[0] - path[j - 1][0], p[1] - path[j - 1][1], p[2] - path[j - 1][2]) : 0));
    const frame = (j) => { const a = at(j - 1), b = at(j + 1), t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = norm(cross(t, abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])); return [t, s, cross(s, t)]; };
    this.grid(sides + 1, n, (u, v) => {
      const j = round(v * (n - 1)), p = path[j], [, s, q] = frame(j), rr = lerp(r0, r1, v), c = cos(u * TAU) * rr, d = sin(u * TAU) * rr;
      return [p[0] + s[0] * c + q[0] * d, p[1] + s[1] * c + q[1] * d, p[2] + s[2] * c + q[2] * d, along[j], u * TAU * r0, sky(p, j)];
    }, { wrap: true });
    if (ends) for (const [j, k, rr] of [[0, -1, r0], [n - 1, 1, r1]]) {
      const [t, s, q] = frame(j), out = t.map((x) => x * k), mid = this.v(path[j], out, 0, 100, sky(path[j], j)); let last = -1, first = -1;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * TAU, e = this.v(path[j].map((x, c) => x + (s[c] * cos(a) + q[c] * sin(a)) * rr), out, rr, 100, sky(path[j], j));
        if (last >= 0) k > 0 ? this.tri(mid, last, e) : this.tri(mid, e, last); else first = e; last = e;
      }
      k > 0 ? this.tri(mid, last, first) : this.tri(mid, first, last);
    }
  }

  // A block with its edges taken off, so that they catch the light. c: middle, s: size.
  block(c, s, bevel = 0.01, ao = 1) {
    const h = s.map((q) => q / 2), id = {}, key = (a, k) => a + k.join();
    const signs = [[-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]];
    for (const k of signs) for (let a = 0; a < 3; a++) { // three corners in one, each belonging to a face
      const p = k.map((q, i) => c[i] + q * (h[i] - (i === a ? 0 : bevel))), n = [0, 0, 0]; n[a] = k[a];
      const [u, w] = [[2, 1], [0, 2], [0, 1]][a]; id[key(a, k)] = this.v(p, n, p[u], p[w], ao);
    }
    const face = (q) => { // whichever way round shows its front
      const [p, r, t] = q.map((i) => [...this.f.subarray(i * 8, i * 8 + 3)]), m = this.world(c), n = cross(r.map((x, i) => x - p[i]), t.map((x, i) => x - p[i]));
      const out = n[0] * (p[0] - m[0]) + n[1] * (p[1] - m[1]) + n[2] * (p[2] - m[2]) > 0, o = out ? q : [...q].reverse(); o.length === 4 ? this.quad(...o) : this.tri(...o);
    };
    for (let a = 0; a < 3; a++) for (const s0 of [-1, 1]) {
      const at = (p, q) => { const k = []; k[a] = s0; k[(a + 1) % 3] = p; k[(a + 2) % 3] = q; return id[key(a, k)]; };
      face([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]);
      const b = (a + 1) % 3; for (const s1 of [-1, 1]) { const e = (f, q) => { const k = []; k[a] = s0; k[b] = s1; k[(a + 2) % 3] = q; return id[key(f, k)]; }; face([e(a, -1), e(a, 1), e(b, 1), e(b, -1)]); }
    }
    for (const k of signs) face([0, 1, 2].map((a) => id[key(a, k)]));
  }

  // A thin board of any convex outline (points as seen by the reader, counterclockwise), with a picture on its front that shines through to its back.
  board(outline, z, thick, uv) {
    const n = outline.length, side = (zz, k) => outline.map(([x, y]) => this.v([x, y, zz], [0, 0, k], ...uv(x, y), 1));
    const f = side(z, 1), b = side(z - thick, -1);
    for (let i = 2; i < n; i++) { this.tri(f[0], f[i - 1], f[i]); this.tri(b[0], b[i], b[i - 1]); }
    for (let i = 0; i < n; i++) {
      const p = outline[i], q = outline[(i + 1) % n], m = [q[1] - p[1], p[0] - q[0], 0], w = (o, zz) => this.v([o[0], o[1], zz], m, -1, -1, 1);
      this.quad(w(p, z), w(p, z - thick), w(q, z - thick), w(q, z));
    }
  }

  // Snow lying along the top of something from a to b: rounded over, uneven, thinner where the wind gets at it.
  drift(a, b, wide, high, n = 8, seed = 0) {
    this.pen(M.SNOW, HEX.snow); const d = norm([b[0] - a[0], 0, b[2] - a[2]]), side = [-d[2], 0, d[0]], S = [[-1, 0], [-0.94, 0.42], [-0.62, 0.86], [0, 1], [0.62, 0.84], [0.95, 0.38], [1, 0]];
    this.grid(S.length, n + 1, (u, v) => {
      const [o, h] = S[round(u * (S.length - 1))], e = sqrt(max(1 - abs(2 * v - 1) ** 7, 0)), w = sin(v * n * 0.9 + seed) * 0.6 + sin(v * n * 0.37 + seed * 2.3) * 0.4;
      const q = o * wide * 0.5 * (0.35 + 0.65 * e) * (1 + 0.10 * w), t = e * high * (0.84 + 0.30 * w);
      return [lerp(a[0], b[0], v) - side[0] * q, lerp(a[1], b[1], v) + t * h - (abs(o) === 1 ? 0.03 : 0), lerp(a[2], b[2], v) - side[2] * q, 0, 0, 0.55 + 0.45 * h];
    });
  }

  // Snow banked against the foot of something rx by rz big, running out into the slope.
  bank(x, z, rx, rz, high, wide, n = 14, par = 0) {
    this.pen(M.SNOW, HEX.snow, { par }); const R = [[1, -0.06, 1], [0.6, 0.14, 1], [0.28, 0.52, 0.92], [0.06, 0.92, 0.8], [-0.12, 1.05, 0.7]];
    this.grid(n + 1, R.length, (u, v) => {
      const [o, h, ao] = R[round(v * (R.length - 1))], a = u * TAU, hh = high * (1 + 0.28 * cos(a - 0.7) + 0.12 * sin(a * 3 + x)), q = o * (wide + hh * 1.2);
      const px = x + cos(a) * (rx + q), pz = z - sin(a) * (rz + q); return [px, this.snow(px, pz) + (h > 0 ? h * hh : -0.05), pz, max(o, 0) + 2, 0, ao];
    }, { wrap: true });
    // The two outer rings take the slope of the ground they run out on, or you would see where they end.
    const first = this.n - (n + 1) * R.length, e = 0.4, c = cos(this.yaw), k = sin(this.yaw), g = norm([(this.snow(x - e, z) - this.snow(x + e, z)) / (2 * e), 1, (this.snow(x, z - e) - this.snow(x, z + e)) / (2 * e)]);
    for (let i = 0; i < (n + 1) * 2; i++) {
      const b = (first + i) * 32 + 12, w = i <= n ? 1 : 0.6, q = [g[0] * c + g[2] * k, g[1], g[2] * c - g[0] * k];
      for (let j = 0; j < 3; j++) this.s[b + j] = lerp(this.s[b + j], q[j] * 127, w);
    }
  }

  // Everything fn draws is one thing: it is culled as a whole. What close() draws is only there when you stand near.
  thing(fn, tag) {
    const n0 = this.n, t = { core: this.core.length, fine: this.fine.length, tag }; fn();
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = n0; i < this.n; i++) for (let k = 0; k < 3; k++) { const q = this.f[i * 8 + k]; lo[k] = min(lo[k], q); hi[k] = max(hi[k], q); }
    t.nCore = this.core.length - t.core; t.nFine = this.fine.length - t.fine; t.first = n0; t.end = this.n;
    t.x = (lo[0] + hi[0]) / 2; t.y = (lo[1] + hi[1]) / 2; t.z = (lo[2] + hi[2]) / 2; t.r = hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; this.things.push(t); return t;
  }
  close(fn) { const { list } = this; this.list = this.fine; fn(); this.list = list; }

  // Let the lamps of a sign shine on the vertices from first to end. Lamps: [place, aim].
  shine(lamps, first, end) {
    const L = lamps.map(([p, q]) => { const a = this.world(p), b = this.world(q); return [a, norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])]; });
    for (let i = first; i < end; i++) {
      const f = i * 8, b = i * 32; let e = 0;
      for (const [p, aim] of L) {
        const x = p[0] - this.f[f], y = p[1] - this.f[f + 1], z = p[2] - this.f[f + 2], d = hypot(x, y, z) + 1e-3;
        const nl = (x * this.s[b + 12] + y * this.s[b + 13] + z * this.s[b + 14]) / (127 * d), cone = smooth(0.15, 0.6, -(x * aim[0] + y * aim[1] + z * aim[2]) / d);
        e += cone * max(nl, this.b[b + 20] === M.CLOTH ? -nl * 0.5 : 0) / (0.35 + d * d);
      }
      this.b[b + 22] = min(e * 90, 255);
    }
  }

  mesh(attrs = []) {
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, this.f.subarray(0, this.n * 8), gl.STATIC_DRAW);
    const a = (loc, size, type, offset, norm) => ({ loc, size, type, offset, norm, stride: 32, buffer }), { UNSIGNED_BYTE: U, BYTE: B, FLOAT: F } = gl;
    const m = new Mesh({ attrs: [a(0, 3, F, 0), a(1, 4, B, 12, true), a(2, 4, U, 16, true), a(3, 4, U, 20), a(4, 2, F, 24), ...attrs], index: new Uint32Array(this.core.concat(this.fine)) });
    m.buffers.push(buffer); m.nCore = this.core.length; m.things = this.things; return m;
  }
}
const freeMesh = (m) => { if (!m) return; m.buffers.forEach((b) => gl.deleteBuffer(b)); gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao); };

// ==== gates and flags, as they are before the shader plants them ==============================================
// par says what a vertex hangs on: 0 the inner pole, 1 the outer one, in between it is cloth stretched from one to the other.
const GATE = { tall: 1.92, wide: 0.72, low: 1.20, high: 1.84 };

function gatePanel(picture, near) {
  const G = new Geo(), { tall, low, high } = GATE;
  for (const par of [0, 1]) {
    G.pen(M.CANE, HEX.cane, { par, thin: 0.023 });
    G.pole((near ? [-0.45, 0, 0.35, 0.7, 1.0, 1.25, 1.6, tall] : [-0.2, tall]).map((y) => [0, y, 0]), [0.026, 0.021], near ? 7 : 3, { ends: near });
    if (!near) continue;
    G.pen(M.CLOTH, 0xffffff, { par }); G.pole([low, (low + high) / 2, high].map((y) => [0, y, 0]), 0.031, 7, { ends: false }); // the sleeve the pole goes through
    for (let i = G.n - 24; i < G.n; i++) G.f[i * 8 + 6] = G.f[i * 8 + 7] = 0; // plain
    G.bank(0, 0, 0.035, 0.035, 0.06, 0.20, 9, par);
  }
  G.pen(M.CLOTH, 0xffffff);
  G.grid(near ? 11 : 4, near ? 6 : 2, (u, v) => {
    const pull = 0.022 * 4 * u * (1 - u) * (1 - 2 * v); // stretched cloth is hollow along its free edges
    return [0, lerp(low, high, v) + pull, 0, picture.x + u * picture.w, picture.y + (1 - v) * picture.h, 1, u];
  }, { flat: [0, 0, 1] });
  return G;
}

const FLAG = { tall: 2.15, long: 0.62 };
function flag(near) {
  const G = new Geo(), { tall } = FLAG;
  G.pen(M.CANE, HEX.cane, { thin: 0.016 }); G.pole((near ? [-0.45, 0, 0.6, 1.2, 1.7, tall] : [-0.2, tall]).map((y) => [0, y, 0]), [0.019, 0.013], near ? 6 : 3, { ends: near });
  G.pen(M.PENNANT, 0xffffff);
  G.grid(near ? 10 : 4, near ? 4 : 2, (u, v) => [0, tall - 0.24 + (v - 0.5) * lerp(0.40, 0.03, u), 0, u, v, 1, u], { flat: [0, 0, 1] });
  if (near) G.bank(0, 0, 0.03, 0.03, 0.08, 0.2, 8);
  return G;
}

// ==== arches ==================================================================================================
// A run is some thirty metres wide, too far for any beam. So two timber towers hold a cable, and from its middle hangs the name,
// between two spars. Pennants in the colour of the run lead the eye from the towers to it.
const TALL = 2.7;       // height of the banner
const UNDER = 5.6;      // from the snow to its lower spar
const bannerWidth = (w) => clamp(w * 0.5, 10, 18);
const trail = (zone) => CODES[ZONES[zone]?.code || 'blue'];

function arch(G, s, picture, symbol, low) {
  const half = s.w / 2, wide = bannerWidth(s.w) / 2, sides = low ? 6 : 11, code = trail(s.zone), sag = s.w * 0.035;
  let snow = -1e9; for (let x = -wide - 2; x <= wide + 2; x += 2) snow = max(snow, G.snow(x, 0)); // on a tilted slope the high side counts
  const foot = snow + UNDER, head = foot + TALL, low0 = head + 0.62, tops = [-1, 1].map((k) => max(low0 + sag, G.snow(k * half, 0) + 5.5));
  const cable = (x) => lerp(tops[0], tops[1], (x / half + 1) / 2) - sag * (1 - (x / half) ** 2);

  [-1, 1].forEach((k, i) => {
    const x = k * half, g = G.snow(x, 0), top = tops[i] + 0.55, sky = (p) => lerp(0.55, 1, smooth(0, 1.6, p[1] - G.snow(p[0], p[2])));
    // A tall post, propped from outside and from behind against the pull of the cable.
    G.pen(M.LOG, HEX.log); G.pole([[x, g - 0.7, 0], [x, g + 2.4, 0], [x, top, 0]], [0.21, 0.15], sides, { sky });
    for (const [dx, dz, h] of [[k * 2.5, 0.1, 0.68], [k * 0.5, -2.3, 0.60]]) {
      G.pen(M.LOG, 0x97683a); G.pole([[x + dx * 1.08, G.snow(x + dx, dz) - 0.4, dz * 1.08], [x + dx * 0.06, lerp(g, top, h), dz * 0.06]], [0.125, 0.10], low ? 5 : 8, { sky });
      G.bank(x + dx, dz, 0.13, 0.13, 0.24, 0.5, low ? 7 : 11);
    }
    pad(G, x, g, code[3], low); G.drift([x - 0.14, top - 0.02, 0], [x + 0.14, top - 0.02, 0], 0.31, 0.20, 3, x); G.bank(x, 0, 0.36, 0.36, 0.32, 0.75, low ? 9 : 16);
    streamer(G, [x, top - 0.22, 0], symbol, code[2], low); lantern(G, [x - k * 0.02, g + 3.1, 0.72]);
    G.close(() => {
      G.pen(M.PAINT, HEX.iron, { par: 0.45 }); G.pole([[x, tops[i] - 0.07, 0], [x, tops[i] + 0.07, 0]], 0.185, 12); // where the cable is made fast
      for (const h of [0.68, 0.60]) G.pole([[x, lerp(g, top, h) - 0.16, 0], [x, lerp(g, top, h) - 0.08, 0]], 0.205, 12, { ends: false });
    });
  });

  // The cable, its pennants and its bulbs.
  const n = low ? 14 : 28, step = 0.62, from = wide + 0.55;
  G.pen(M.PAINT, HEX.iron, { par: 0.5, thin: 0.014 }); G.pole(Array.from({ length: n + 1 }, (_, i) => { const x = lerp(-half, half, i / n); return [x, cable(x), 0]; }), 0.014, 3, { ends: false });
  for (const k of [-1, 1]) for (let i = 0; from + (i + 1) * step < half - 0.3; i++) {
    const a = k * (from + i * step), b = a + k * step * 0.80, m = (a + b) / 2, tint = [HEX.snow, code[3], HEX.yellow][i % 3];
    for (const z of [1, -1]) {
      const P = [[a, 0], [b, 0], [m, 1]].map(([x, tip]) => { G.pen(M.PENNANT, tint, { par: z > 0 ? 0 : 1, flex: tip }); return G.v([x, cable(x) - 0.02 - tip * 0.52, 0], [0, 0, z]); });
      k * z > 0 ? G.tri(P[0], P[2], P[1]) : G.tri(P[0], P[1], P[2]);
    }
    if (i % 2) bulb(G, [b + k * step * 0.1, cable(b) - 0.09, 0.02]);
  }

  // The name, front and back: from below you see it through the cloth.
  const nx = low ? 9 : 21, ny = low ? 3 : 7, spar = low ? 5 : 9;
  for (const back of [0, 1]) G.grid(nx, ny, (u, v) => {
    const x = lerp(-wide, wide, back ? 1 - u : u); G.pen(M.CLOTH, HEX.spruce, { ink: code[2], flex: 0.6 * sqrt(max(sin(PI * u) * sin(PI * v), 0)) });
    return [x, lerp(foot, head, v), 0, picture.x + (x + wide) / (2 * wide) * picture.w, picture.y + (1 - v) * picture.h, 1, back];
  }, { flat: [0, 0, back ? -1 : 1] });
  G.pen(M.LOG, HEX.log); for (const [y, r] of [[head + 0.10, 0.10], [foot - 0.09, 0.085]]) G.pole([[-wide - 0.35, y, 0], [wide + 0.35, y, 0]], r, spar);
  G.drift([-wide - 0.34, head + 0.185, 0], [wide + 0.34, head + 0.185, 0], 0.21, 0.13, low ? 8 : 26, s.x);
  G.pen(M.PAINT, HEX.iron, { par: 0.5, thin: 0.012 }); for (const x of [-wide - 0.1, -wide * 0.36, wide * 0.36, wide + 0.1]) G.pole([[x, head + 0.1, 0], [x, cable(x), 0]], 0.012, 3, { ends: false });

  const lamps = [], count = round(wide * 2 / 3.2);
  for (let i = 0; i < count; i++) { const x = lerp(-wide, wide, (i + 0.5) / count); lamps.push([[x, head + 0.42, 1.0], [x, foot + 0.7, 0]]); }
  G.close(() => {
    // Rope through eyelets, zigzag round the spars.
    G.pen(M.PAINT, HEX.rope, { par: 0.9, thin: 0.011 }); const m = round(wide * 2 / 0.40);
    for (const [y, r] of [[head, 0.10], [foot, -0.09]]) for (let i = 0; i < m; i++) {
      const at = (q) => lerp(-wide, wide, (i + q) / m), d = r > 0 ? -0.04 : 0.04, z = 0.092;
      G.pole([[at(0.1), y + d, 0.012], [at(0.42), y + r, z], [at(0.58), y + r * 1.9, 0.02], [at(0.9), y + r, z], [at(1.1), y + d, 0.012]], 0.011, 3, { ends: false });
    }
    for (const [[x, y, z]] of lamps) { // swan necks over the name
      G.pen(M.PAINT, HEX.iron, { par: 0.4, thin: 0.018 }); G.pole([[x, head + 0.16, 0.06], [x, y + 0.26, 0.20], [x, y + 0.46, 0.55], [x, y + 0.40, 0.88], [x, y + 0.18, z]], 0.018, 5, { ends: false });
      G.pen(M.PAINT, HEX.moss, { par: 0.35 }); G.pole([[x, y + 0.20, z + 0.01], [x, y + 0.13, z], [x, y, z - 0.03]], [0.06, 0.21], 12, { ends: false });
      G.pen(M.LAMP, HEX.lamp); G.pole([[x, y + 0.05, z - 0.02], [x, y + 0.015, z - 0.03]], 0.12, 9);
    }
  });
  return lamps;
}

// Foam round the foot of a tower, as on every lift: in the colour of the run, with a pale band.
function pad(G, x, g, hex, low) {
  const n = low ? 7 : 14, H = [[-0.25, 1], [1.12, 1], [1.12, 1], [1.40, 1], [1.40, 1], [1.96, 1], [2.04, 0.93], [2.05, 0.55]];
  G.pen(M.PAINT, hex, { par: 0.5 });
  G.grid(n + 1, H.length, (u, v) => {
    const j = round(v * (H.length - 1)), [y, r] = H[j], a = u * TAU, lap = j > 0 && j < 7 ? 1 + 0.03 * abs(sin(a * 2)) : 1;
    return [x + cos(a) * 0.35 * r * lap, g + y, -sin(a) * 0.35 * r * lap, 0, 0, lerp(0.5, 1, smooth(0, 1, y)), 0.5];
  }, { wrap: true });
  const first = G.n - (n + 1) * H.length; for (let i = 0; i < (n + 1) * 2; i++) G.tint(first + (n + 1) * 2 + i, HEX.snow);
}

// A swallowtail at the top of a tower with the symbol of the run. It streams the way the wind blows in every gust (see gust() below).
function streamer(G, [x, y, z], p, ink, low) {
  const long = 1.95, tall = 1.15, notch = 0.34, c = cos(G.yaw), s = sin(G.yaw), w = [0.82 * c - 0.57 * s, 0.82 * s + 0.57 * c], n = [-w[1], 0, w[0]];
  for (const back of [0, 1]) G.grid(low ? 4 : 11, 5, (u, v) => {
    const q = back ? 1 - u : u, l = q * (long - notch * (1 - abs(2 * v - 1))); G.pen(M.PENNANT, HEX.snow, { ink, flex: q });
    return [x + w[0] * (0.15 + l), y - tall * (1 - v), z + w[1] * (0.15 + l), p.x + l / long * p.w, p.y + (1 - v) * p.h, 1, back];
  }, { flat: back ? n.map((k) => -k) : n });
}

function bulb(G, [x, y, z]) {
  G.pen(M.LAMP, HEX.lamp, { thin: 0.045 }); const r = 0.045, P = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]].map((n) => G.v([x + n[0] * r, y + n[1] * r * 1.3, z + n[2] * r], n));
  for (let i = 0; i < 4; i++) { const a = P[1 + i], b = P[1 + (i + 1) % 4]; G.tri(P[0], b, a); G.tri(P[5], a, b); }
}

function lantern(G, [x, y, z]) {
  G.pen(M.PAINT, HEX.iron, { par: 0.45 }); G.block([x, y + 0.36, z * 0.55], [0.05, 0.05, z], 0.008); G.block([x, y - 0.17, z], [0.24, 0.035, 0.24], 0.01);
  G.pole([[x, y + 0.17, z], [x, y + 0.33, z]], [0.19, 0.03], 6); G.close(() => { for (const a of [-1, 1]) for (const b of [-1, 1]) G.block([x + a * 0.095, y, z + b * 0.095], [0.02, 0.32, 0.02], 0.003); });
  G.pen(M.LAMP, HEX.lamp); G.block([x, y, z], [0.15, 0.30, 0.15], 0.02);
  G.drift([x - 0.12, y + 0.24, z], [x + 0.12, y + 0.24, z], 0.27, 0.12, 4, x);
}

// ==== boards ==================================================================================================
const onto = (p, x0, y0, x1, y1) => (x, y) => [p.x + (x - x0) / (x1 - x0) * p.w, p.y + (y1 - y) / (y1 - y0) * p.h];

// Snow on the tip of a diamond: a cap over the corner that runs out down both edges.
function cap(G, x, y, z, half, high) {
  G.pen(M.SNOW, HEX.snow); const S = [[-1, 0], [-0.9, 0.45], [-0.45, 0.92], [0.1, 1], [0.6, 0.8], [1, 0]];
  G.grid(11, S.length, (u, v) => {
    const t = 2 * u - 1, [o, h] = S[round(v * (S.length - 1))], e = sqrt(max(1 - t * t, 0)), q = o * 0.085 * (0.3 + 0.7 * e);
    return [x + t * half, y - abs(t) * half - (abs(o) === 1 ? 0.03 : 0) + h * e * high * (1 + 0.15 * sin(t * 5 + x)), z - q, 0, 0, 0.6 + 0.4 * h];
  });
}

function jumpBoard(G, s, picture, word, low) {
  const r = 1.28, y = 3.06, g = G.snow(0, 0), [w, h, b] = [0.70, 0.21, 1.34];
  G.pen(M.LOG, HEX.pine); G.pole([[0, g - 0.6, -0.10], [0, g + y + 0.45, -0.10]], 0.082, low ? 6 : 10, { sky: (p) => (p[1] < g + 0.2 ? 0.6 : 1) });
  G.pen(M.SHEET, HEX.yellow, { par: 0.42 });
  G.board([[0, g + y - r], [r, g + y], [0, g + y + r], [-r, g + y]], 0.02, 0.03, onto(picture, -r, g + y - r, r, g + y + r));
  G.board([[-w, g + b - h], [w, g + b - h], [w, g + b + h], [-w, g + b + h]], 0.02, 0.03, onto(word, -w, g + b - h, w, g + b + h));
  G.drift([-w, g + b + h - 0.005, 0], [w, g + b + h - 0.005, 0], 0.13, 0.075, 7, s.x); cap(G, 0, g + y + r, 0.005, 0.36, 0.13);
  G.bank(0, -0.10, 0.085, 0.085, 0.25, 0.55, low ? 8 : 12);
  G.close(() => {
    G.pen(M.PAINT, HEX.zinc, { par: 0.4 }); for (const q of [y + 0.76, y - 0.76, b]) G.pole([[0, g + q, 0.018], [0, g + q, 0.034]], 0.03, 6);
    G.pen(M.LOG, HEX.pine); for (const q of [y + 0.5, y - 0.5]) G.block([0, g + q, -0.032], [1.42, 0.10, 0.045], 0.006);
  });
}

function fork(G, s, pictures, low) {
  const g = G.snow(0, 0), long = 3.3, h = 0.46, tip = 0.57;
  G.pen(M.LOG, HEX.log); G.pole([[0, g - 0.6, -0.12], [0, g + 4.15, -0.12]], [0.135, 0.115], low ? 7 : 12, { sky: (p) => (p[1] < g + 0.2 ? 0.6 : 1) });
  G.drift([-0.12, g + 4.13, -0.12], [0.12, g + 4.13, -0.12], 0.25, 0.15, 3, s.x);
  [-1, 1].forEach((k, i) => G.turn([0, g + (k < 0 ? 3.42 : 2.36), 0.02], k * 0.20, () => { // each swept back the way it points
    const a = -0.42, b = long + a, P = [[a, -h], [b - tip, -h], [b, 0], [b - tip, h], [a, h]].map(([x, y]) => [k * x, y]), p = pictures[i];
    G.pen(M.SHEET, HEX.yellow, { par: 0.42 }); G.board(k > 0 ? P : P.reverse(), 0.03, 0.04, onto(p, k > 0 ? a : -b, -h, k > 0 ? b : -a, h));
    G.drift([k * (a + 0.02), h - 0.005, 0.01], [k * (b - tip + 0.05), h - 0.005, 0.01], 0.14, 0.10, 10, s.x + k);
    G.close(() => { G.pen(M.LOG, HEX.pine); G.block([k * 1.0, 0, -0.035], [2.3, 0.10, 0.05], 0.006); G.pen(M.PAINT, HEX.zinc, { par: 0.4 }); for (const y of [-0.24, 0.24]) G.pole([[0, y, 0.028], [0, y, 0.046]], 0.03, 6); });
  }));
  G.bank(0, -0.12, 0.14, 0.14, 0.30, 0.7, low ? 8 : 14);
}

function lessonBoard(G, s, picture, low) {
  const w = 1.3, hang = max(G.snow(-1, 0), G.snow(1, 0)) + 1.3, h = 3.0, legs = 0.98;
  for (const k of [-legs, legs]) {
    const g = G.snow(k, -0.1); G.pen(M.LOG, HEX.log); G.pole([[k, g - 0.6, -0.12], [k, hang + h + 0.24, -0.12]], [0.10, 0.09], low ? 6 : 10, { sky: (p) => (p[1] < g + 0.2 ? 0.6 : 1) });
    G.drift([k - 0.09, hang + h + 0.23, -0.12], [k + 0.09, hang + h + 0.23, -0.12], 0.2, 0.12, 3, k); G.bank(k, -0.12, 0.11, 0.11, 0.28, 0.6, low ? 8 : 13);
  }
  G.pen(M.SHEET, HEX.spruce, { par: 0.42 }); G.board([[-w, hang], [w, hang], [w, hang + h], [-w, hang + h]], 0.02, 0.04, onto(picture, -w, hang, w, hang + h));
  G.drift([-w, hang + h - 0.005, 0], [w, hang + h - 0.005, 0], 0.15, 0.11, 10, s.x);
  G.close(() => {
    G.pen(M.LOG, HEX.pine); for (const y of [0.45, 1.5, 2.55]) G.block([0, hang + y, -0.045], [2 * w - 0.1, 0.11, 0.05], 0.006);
    G.pen(M.PAINT, HEX.zinc, { par: 0.4 }); for (const y of [0.45, 1.5, 2.55]) for (const k of [-legs, legs]) G.pole([[k, hang + y, 0.018], [k, hang + y, 0.034]], 0.026, 6);
  });
}

// ==== shaders =================================================================================================
const f1 = (x) => (Number.isInteger(x) ? x + '.0' : String(x));

// Where a vertex really is. Three kilometres from the origin floats are only good to a millimetre or so, and every vertex would round
// its own way, so the picture is projected from the eye, where they all round alike.
const PLACE_GLSL = `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aMat; layout(location=4) in vec2 aUV;
vec4 clip(vec3 p){ return uViewProj*vec4(p-uCam.xyz,0.0)+uViewProj*vec4(uCam.xyz,1.0); }
// The gusts that lean on the trees (forest.js) also fill the cloth.
float gust(vec2 p){ float t=uCam.w, a=0.5+0.5*sin(dot(p,vec2(0.031,0.023))-t*0.62); return a*a*(0.65+0.35*sin(dot(p,vec2(-0.011,0.017))+t*0.21)); }
// The air a rider drags along behind him.
float wake(vec3 p){ vec3 d=p-uRider.xyz; float back=d.z; return smoothstep(-1.5,1.0,back)*exp(-max(back,0.0)/9.0-d.x*d.x/6.0)*min(uRider.w/20.0,1.2); }
#ifdef INST
layout(location=5) in vec4 iA;  // foot of the inner pole; how big it is drawn
layout(location=6) in vec4 iB;  // way from the inner to the outer pole; how much higher that one stands; colour: 0, 1 red and blue gates, from 2 the flags
layout(location=7) in vec4 iC;  // lean of the inner pole, lean of the outer one
layout(location=8) in vec4 iD;  // flash, taken, dull, next
layout(location=9) in vec4 iE;  // slope of the snow in x and z; snap of the cloth; a number of its own
// Turn v the way a pole leans that stood upright: toward q, by as many radians as q is long.
vec3 tilt(vec3 v, vec2 q){ float a=length(q); if (a<1e-4) return v; vec3 k=vec3(q.y,0.0,-q.x)/a; return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.0-cos(a)); }
// How far a panel stands off the line between its poles. s: across, y: up the pole.
float belly(float s, float y, float g){
  float t=uCam.w, e=4.0*s*(1.0-s), q=iE.w*6.3;
  return e*((0.020+0.060*g)*(1.0+0.4*sin(t*1.7+q))+(0.005+0.014*g)*(sin(s*8.0+y*3.0-t*9.0+q)+0.7*sin(s*5.0-y*9.0-t*12.7+q*2.0))
    +iE.z*(0.17*sin(t*31.0+q)+0.09*sin(s*6.3-t*47.0+y*4.0)));
}
void place(out vec3 p, out vec3 n, out float h){
  int id=int(aMat.x+0.5); float s=aMat.y/255.0, g=min(gust(iA.xz)+wake(iA.xyz)*1.3,1.8); vec3 o=vec3(iB.x,0.0,iB.y), f=vec3(-iB.y,0.0,iB.x), up=vec3(0.0,1.0,0.0);
  if (id==${M.PENNANT}) { // streams downwind, and hangs when there is none
    float t=uCam.w, q=iE.w*6.3, sag=mix(1.1,0.10,smoothstep(0.02,0.55,g)), a=0.45*sin(t*0.9+q)*(1.0-0.5*min(g,1.0)); vec2 w=vec2(0.82*cos(a)-0.57*sin(a),0.82*sin(a)+0.57*cos(a));
    vec3 d=normalize(vec3(w.x,-sag,w.y)), side=vec3(-w.y,0.0,w.x); float amp=(0.06+0.10*min(g,1.2)), ph=s*7.0-t*(7.0+6.0*min(g,1.0))+q, wave=sin(ph)*amp*s;
    p=tilt(up*aPos.y,iC.xy)+d*s*${f1(FLAG.long)}+side*wave; n=normalize(side-d*(cos(ph)*7.0*s+sin(ph))*amp/${f1(FLAG.long)}); h=p.y;
  } else {
    // A pole bends a little on its way over: the tip is ahead of the foot.
    float bend=0.86+0.14*aPos.y; vec3 q=o*aPos.x+f*aPos.z+up*aPos.y, m=o*aNrm.x+up*aNrm.y+f*aNrm.z, a=q, b=q; n=m;
    if (id==${M.SNOW}) { a.y+=dot(q.xz,iE.xy); b=a; n=normalize(n-vec3(iE.x,0.0,iE.y)*n.y); }
    else { a=tilt(q,iC.xy*bend); b=tilt(q,iC.zw*bend); n=normalize(mix(tilt(m,iC.xy*bend),tilt(m,iC.zw*bend),s)); }
    p=mix(a,b+o*${f1(GATE.wide)}+up*iB.z,s); h=aPos.y;
    if (id==${M.CLOTH} && aNrm.z>0.9) {
      float e=0.05, w=belly(s,aPos.y,g); vec3 along=normalize(b-a+o*${f1(GATE.wide)});
      p+=n*w; n=normalize(n-along*(belly(s+e,aPos.y,g)-w)/(e*${f1(GATE.wide)})-up*(belly(s,aPos.y+e,g)-w)/e);
    }
  }
  p=iA.xyz+p*iA.w; h*=iA.w;
}
#else
void place(out vec3 p, out vec3 n, out float h){
  p=aPos; n=aNrm.xyz; h=2.0; float flex=floor(aMat.w/8.0)/31.0;
  if (flex>0.0) { // front and back of a cloth move together
    float g=gust(p.xz), t=uCam.w, k=dot(p.xz,vec2(1.0)), way=1.0-2.0*aMat.y/255.0; vec3 f=n*way, along=cross(vec3(0.0,1.0,0.0),f);
    if (aMat.x>1.5) { // a flag: waves run along it and grow toward its end
      float ph=flex*4.6+k-t*(5.0+5.0*g), ph2=flex*8.0+p.y*2.2-t*(8.0+6.0*g), amp=(0.07+0.15*g)*flex;
      p+=f*amp*(sin(ph)+0.35*sin(ph2)); p.y-=flex*flex*0.42*(1.0-min(g*1.3,1.0)); n=normalize(f-along*amp*(3.6*cos(ph)+1.6*cos(ph2)))*way;
    } else { // a banner breathes
      float amp=flex*(0.02+0.10*g), a=k*0.9+p.y*0.7-t*2.3, b=k*2.1-p.y*1.1-t*3.7; p+=f*amp*(0.55+0.6*sin(a)+0.25*sin(b));
      n=normalize(f-vec3(1.0,0.0,1.0)*amp*(0.54*cos(a)+0.52*cos(b))*0.7)*way;
    }
  }
}
#endif`;

const SIGN_VS = FRAME_GLSL + PLACE_GLSL + `
uniform float uPix; // half a pixel, in metres per metre of distance
out vec3 vP, vN, vH; out vec2 vT; out vec4 vC, vS; flat out vec4 vM;
vec3 linear(vec3 c){ return c*(c*(c*0.305306+0.682171)+0.012523); }
void main(){
  vec3 p,n; float h, cov=1.0; place(p,n,h); vC=aCol; vC.rgb=linear(aCol.rgb); vS=vec4(0.0); vM=aMat;
#ifdef INST
  if (iB.w<1.5) {
    vec3 c=iB.w<0.5?vec3(0.78,0.020,0.016):vec3(0.001,0.165,0.62); // the warm haze of dawn turns any other blue violet
    c=mix(c*0.55+0.10,c,clamp(iD.w,0.0,1.0)); // the ones further on wait their turn
    c=mix(c,vec3(1.0,0.62,0.02),iD.y); c=mix(c,vec3(0.16,0.17,0.18),iD.z);
    if (aMat.x<0.5) { vS=iD; vC.rgb=c; }
    else if (aMat.x<3.5) vC.rgb=mix(vC.rgb,c,0.88*smoothstep(0.30,0.40,aPos.y)); // stained bamboo, bare at the foot
  } else if (aMat.x<2.5 && aMat.x>1.5) vC.rgb=iB.w<2.5?vec3(0.90,0.17,0.013):iB.w<3.5?vec3(0.012,0.30,0.075):vec3(1.0,0.50,0.012);
#endif
  float r=aNrm.w*0.1; if (r>0.0) { float want=distance(p,uCam.xyz)*uPix; if (want>r) { p+=n*(want-r); cov=max(r/want,0.25); } } // never thinner than a pixel, but fainter
  vP=p; vN=n; vT=aUV; vH=vec3(h,cov,aMat.z/90.0); gl_Position=clip(p);
}`;

const SHADOW_VS = FRAME_GLSL + PLACE_GLSL + `
uniform mat4 uVP; uniform float uTexel;
void main(){
  vec3 p,n; float h, r=aNrm.w*0.1; place(p,n,h);
  if (r>0.0) p+=n*max(uTexel*0.8-r,0.0); // a line thinner than the grain of the shadow map would break up into dashes
  gl_Position=uVP*vec4(p,1.0);
  // Banked snow is so thin that all it would shade is the ground showing through its rim. Far away poles would throw shadows like beams.
  if ((aMat.x>5.5 && aMat.x<6.5) || (r>0.0 && r<uTexel*0.3)) gl_Position=vec4(2.0,2.0,2.0,1.0);
}`;

const SIGN_FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vP, vN, vH; in vec2 vT; in vec4 vC, vS; flat in vec4 vM; out vec4 oC;
uniform sampler2D uAtlas, uCourseM; uniform vec2 uSheet; uniform float uLamps;
vec3 gDx, gDy; vec2 gTx, gTy;
float sat(float x){ return clamp(x,0.0,1.0); }
vec4 noise(vec2 k, vec2 o){ return textureGrad(uNoiseTex,vT*k+o,gTx*k,gTy*k); }

// The mountain shadows itself through a baked map, not the cascades. Look up where the shadow of this point would land: if that spot is
// sunlit, so are we. h: metres above the snow. Returns sun past the mountain, sun through the trees, and how much sky the ground sees.
vec3 hillShade(vec2 xz, float h){
  vec3 L=uSunDir.xyz; float c=max(length(L.xz),0.05); xz-=L.xz/c*(h/(L.y/c+0.24));
  return textureLod(uCourseM,vec2(xz.x-(${X0}.0)+0.5,-xz.y-(${D0}.0)+0.5)/vec2(${MAP_W}.0,${MAP_H}.0),0.0).xwy;
}
float sunAt(vec3 n, vec3 hill){ return hill.x*min(sunShadow(vP,n),mix(1.0,hill.y,shadowFade(vP))); }

// The same relief the open snow has, so that banked snow runs into it without a seam.
vec3 windblown(vec3 n, float dist){
  const vec2 W=vec2(0.857,0.515); const mat2 T=mat2(W.x,-W.y,W.y,W.x); vec2 q=T*vP.xz, a=T*gDx.xz, b=T*gDy.xz;
  vec2 d=(textureGrad(uSnowTex,q/11.3+0.4,a/11.3,b/11.3).xy*2.0-1.0)*0.18*exp(-dist/190.0)+(textureGrad(uSnowTex,q/2.3+0.7,a/2.3,b/2.3).xy*2.0-1.0)*0.13*exp(-dist/30.0);
  d=d.x*W+d.y*vec2(-W.y,W.x); return normalize(vec3(n.x+d.x,n.y,n.z+d.y));
}

// The rider's headlamp as tape and printed cloth send it back: to where it came from, so that it hardly fades with distance.
vec3 retro(vec3 N, vec3 V, float gain, float stray){
  if (uLamp.w<=0.0) return vec3(0.0);
  vec3 l=uLamp.xyz-vP; float d2=dot(l,l); l*=inversesqrt(d2);
  float spot=smoothstep(uLampDir.w-0.12,mix(uLampDir.w,1.0,0.6),dot(-l,uLampDir.xyz))+stray, e=uLamp.w*spot*gain*exp(-90.0*(1.0-dot(l,V)))*smoothstep(0.05,0.35,dot(N,l))/(1.0+d2*0.011);
  return vec3(1.0,0.95,0.86)*e/(1.0+e*0.55);
}
const vec3 LAMPLIGHT=vec3(1.0,0.70,0.40);

vec3 opaque(vec3 alb, float rough, float ao, vec3 N, vec3 V, float sh){
  vec3 L=uSunDir.xyz, H=normalize(L+V), R=reflect(-V,N); float nl=max(dot(N,L),0.0), nv=max(dot(N,V),0.03), nh=max(dot(N,H),0.0), a=max(rough*rough,0.02), a2=a*a, q=nh*nh*(a2-1.0)+1.0;
  float f=0.04+0.96*pow(1.0-max(dot(V,H),0.0),5.0), fv=0.04+(max(1.0-rough,0.04)-0.04)*pow(1.0-nv,5.0);
  vec3 c=alb*(uSunCol.rgb*nl*sh+ambient(N)*ao)+uSunCol.rgb*sh*min(nl*a2/(q*q)*0.5/max(mix(2.0*nl*nv,nl+nv,a),1e-3),24.0)*f;
  c+=mix(skyReflect(R),ambient(R),smoothstep(0.12,0.70,rough))*fv*ao; return c+alb*(lampLight(vP,N)+LAMPLIGHT*vH.z*uLamps);
}
// Cloth and thin sheet: lit on the side you look at, and glowing with what falls on the other one. Light that has gone through has more colour.
vec3 thin(vec3 alb, float through, float ao, vec3 N, vec3 V, float sh){
  float nl=dot(N,uSunDir.xyz); vec3 deep=alb*mix(vec3(1.0),alb/max(max(alb.r,max(alb.g,alb.b)),1e-3),0.35);
  vec3 c=alb*(1.0-0.4*through)*(uSunCol.rgb*max(nl,0.0)*sh+ambient(N)*ao)+deep*through*(uSunCol.rgb*max(-nl,0.0)*sh+ambient(-N)*ao);
  float sheen=pow(1.0-max(dot(N,V),0.0),4.0)*0.10; return c+ambient(reflect(-V,N))*sheen*ao+alb*(lampLight(vP,N)+LAMPLIGHT*vH.z*uLamps);
}

void main(){
  gDx=dFdx(vP); gDy=dFdy(vP); gTx=dFdx(vT); gTy=dFdy(vT);
  int id=int(vM.x+0.5); float par=vM.y/255.0, ao=vC.a, cov=vH.y; vec3 alb=vC.rgb, N=normalize(vN), toCam=uCam.xyz-vP; float dist=length(toCam); vec3 V=toCam/dist, c;
  vec3 hill=hillShade(vP.xz,vH.x), print=texture(uAtlas,vT*uSheet).rgb; vec4 n0=texture(uNoiseTex,vP.xz/2.3+vP.y*0.31), n1=texture(uNoiseTex,vec2(vP.x+vP.z,vP.y)/0.61);
  ao*=mix(1.0,hill.z*(0.776+0.224*hill.y),exp(-vH.x*0.12));

  if (id==${M.SNOW}) {
    float rim=vT.x>1.5?vT.x-2.0:0.0; N=windblown(N,dist); cov=1.0-smoothstep(0.35,1.0,rim+(n0.r-0.5)*0.4+(ign(gl_FragCoord.xy)-0.5)*0.30);
#ifdef SHADOW_FAST
    if (cov<ign(gl_FragCoord.yx)) discard; cov=1.0;
#endif
    oC=finish(snowShade(vP,N,V,sunAt(N,hill),ao)+vec3(0.9)*LAMPLIGHT*vH.z*uLamps,cov); return;
  }
  if (id==${M.LAMP}) { oC=finish(alb*(ambient(N)*0.7+uLamps*9.0),cov); return; }

  if (id<=${M.PENNANT}) {
    if (dot(N,V)<0.0) N=-N;
    // Magnified, the picture is cut out again at half strength, about a pixel wide.
    vec2 px=max(abs(gTx),abs(gTy)); vec3 m=clamp((print-0.5)*clamp(1.0/max(max(px.x,px.y),0.125),1.0,8.0)+0.5,0.0,1.0);
    float ink=mod(vM.w,8.0), through=id==${M.SHEET}?par:id==${M.PENNANT}?0.40:0.32, sh=sunAt(dot(N,uSunDir.xyz)<0.0?-N:N,hill), tape=0.0;
    vec4 w=noise(vec2(0.0021,0.0034),vec2(0.3)), w2=noise(vec2(0.0083,0.0035),vec2(0.7));
    if (id!=${M.SHEET}) { vec3 side=cross(N,vec3(0.0,1.0,0.0)); N=normalize(N+(side*((w.r-0.5)*1.3+(w2.g-0.5)*0.5)+vec3(0.0,1.0,0.0)*(w.g-0.5)*0.9)*exp(-dist/45.0)); } // creases
#ifdef INST
    m.r*=mix(1.0,0.25,smoothstep(28.0,75.0,dist)); // from afar the point is only a pale smear in the colour
    float twice=id==${M.CLOTH}?m.b:0.0; through*=1.0+0.30*vS.w-0.45*twice; alb*=(1.0+0.28*vS.w)*(1.0-0.18*twice); // the dye of race cloth glows
#endif
    alb=mix(alb,vec3(0.90,0.93,0.96),m.r*(1.0-0.55*vS.z));
#ifdef INST
    tape=m.g; alb=mix(alb,vec3(0.50,0.52,0.55),tape);
#else
    alb=mix(alb,vec3(1.0,0.54,0.012),m.g); alb=mix(alb,ink<0.5?vec3(0.0035,0.0150,0.0110):ink<1.5?vec3(0.017,0.290,0.068):ink<2.5?vec3(0.014,0.133,0.418):vec3(0.871,0.174,0.014),m.b);
#endif
    alb*=0.93+0.14*n1.g; c=thin(alb,through*(1.0-0.5*tape),ao,N,V,sh);
    c+=alb*vS.w*uMood.x*0.10+mix(alb,vec3(1.0,0.72,0.25),0.4)*vS.x*2.6;
    c+=retro(N,V,(id==${M.SHEET}?16.0:10.0+16.0*vS.w)*(1.0-0.8*vS.z)+60.0*tape,0.35*vS.w)*alb;
    oC=finish(c,1.0); return;
  }

  float rough=0.75, near=exp(-dist/38.0);
  if (id==${M.CANE}) { // bamboo: a dark ring at every joint, bands of tape near the top
    float k=vT.x/0.29+0.3, f=fract(k), node=smoothstep(0.045,0.0,min(f,1.0-f)); vec4 g=noise(vec2(0.7,14.0),vec2(0.2));
    alb*=(0.80+0.4*g.r)*(1.0-0.55*node)*(1.0+0.25*smoothstep(0.05,0.12,f)*smoothstep(0.25,0.12,f)); rough=0.42;
  } else if (id==${M.LOG}) {
    if (vT.y>90.0) { float r=vT.x/0.011+(n1.r-0.5)*2.0; alb*=1.15*(0.72+0.28*smoothstep(0.1,0.6,abs(fract(r)-0.5)*2.0)); } // end grain
    else {
      vec4 g=noise(vec2(0.31,3.9),vec2(0.1)), g2=noise(vec2(1.3,27.0),vec2(0.6)); float crack=smoothstep(0.62,0.80,noise(vec2(0.17,6.3),vec2(0.4)).b)*near;
      alb*=(0.62+0.72*g.r)*(1.0-0.35*smoothstep(0.55,0.85,g2.b)*near)*(1.0-0.6*crack);
      alb=mix(alb,dot(alb,vec3(0.33))*vec3(1.12,1.08,1.04)+0.02,smoothstep(0.42,0.72,n0.r)*0.5); N=normalize(N+cross(N,normalize(gDx))*(g2.r-0.5)*0.25*near); rough=0.70;
    }
  } else rough=clamp(par+(n1.r-0.5)*0.15,0.08,1.0);
  float lie=cov<0.999?0.0:smoothstep(0.62,0.80,N.y*0.92+(n0.r-0.5)*0.50+(n1.r-0.5)*0.22); // snow lies on top of whatever is thick enough
#ifdef SHADOW_FAST
  if (cov<0.95 && cov<ign(gl_FragCoord.xy)) discard;
#endif
  float sh=sunAt(N,hill); c=opaque(alb,rough,ao,N,V,sh); if (lie>0.004) c=mix(c,snowShade(vP,windblown(N,dist),V,sh,ao),lie);
  oC=finish(c,cov);
}`;

// ==== the class ===============================================================================================
const INST = 20;                   // floats of an instance
const NEAR = { high: 42, medium: 34, low: 18 }, FINE = { high: 75, medium: 60, low: 0 };
const FAR = 520;                   // gates and flags further off are left out
const STIFF = 85, DAMP = 5;      // the spring in the foot of a pole
const FLAT = 1.46;                 // radians it can go over

// Prototypes with a buffer of instances each.
class Flock {
  constructor(G, most) {
    this.buf = new DynBuffer(most * INST * 4); this.data = new Float32Array(most * INST); this.n = 0; this.most = most;
    this.mesh = G.mesh([5, 6, 7, 8, 9].map((loc, i) => ({ loc, size: 4, buffer: this.buf.b, stride: INST * 4, offset: i * 16, div: 1 })));
  }
  upload() { this.buf.upload(this.data, this.n * INST); }
  free() { freeMesh(this.mesh); gl.deleteBuffer(this.buf.b); }
}

export class Signs {
  constructor({ quality = 'high' } = {}) {
    this.quality = quality; this.low = quality === 'low'; this.gl = gl; this.stats = { calls: 0, tris: 0 }; this.power = 1;
    const D = { SHADOW_FAST: this.low }, I = { ...D, INST: true };
    this.p = {
      solid: new Program('signs', SIGN_VS, SIGN_FS, D), inst: new Program('signs-moving', SIGN_VS, SIGN_FS, I),
      solidS: new Program('signs-shadow', SHADOW_VS, SHADOW_FS, D), instS: new Program('signs-moving-shadow', SHADOW_VS, SHADOW_FS, I),
    };
    this.set = {}; this.small = {}; this.sheet = [1 / WIDE, 1 / WIDE]; this.count = 0;
  }

  bake() {
    const P = PICTURE; this.pics = { gate: P.gate() };
    for (const id of Object.keys(LESSONS)) this.pics['lesson ' + id] = P.lesson(id);
    for (const id of Object.keys(WARNINGS)) { this.pics['warn ' + id] = P.warning(id); this.pics['word ' + id] = P.word(id); }
    for (const code of Object.keys(CODES)) this.pics['flag ' + code] = P.flag(code);
    this.fixed = Object.values(this.pics); this.deep = shelve(this.fixed);
    this.flocks = [new Flock(gatePanel(this.pics.gate, true), 40), new Flock(gatePanel(this.pics.gate, false), 400), new Flock(flag(!this.low), 80)];
    // The typeface comes over the net and may be late: letter everything again when it is here.
    this.onFont = (e) => { if (this.gl === gl && this.atlas && (!e.fontfaces || [...e.fontfaces].some((f) => f.family.includes('Anybody')))) this.letter(); };
    document.fonts?.addEventListener('loadingdone', this.onFont);
  }

  // Paint all signs of this mountain and send them to the GPU.
  letter() {
    const k = this.low ? 0.5 : 1, { canvas } = this, g = canvas.getContext('2d'), a = new Art(g);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
    for (const p of this.all) a.at(p.x * k, p.y * k, k, () => p.draw(a, p.w, p.h));
    this.atlas?.free(); this.atlas = new Tex({ w: canvas.width, h: canvas.height, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: canvas, mips: true, aniso: true });
  }

  setWorld(world) {
    this.free(); this.world = world;
    const T = world.terrainAt, gates = world.gates || [], signs = [...(world.signs || [])].sort((a, b) => b.z - a.z), pics = { ...this.pics }, extra = [];
    const add = (key, make) => { if (!pics[key]) extra.push(pics[key] = make()); return pics[key]; };
    for (const s of signs) {
      if (s.kind === 'arch') add(`arch ${s.zone} ${round(s.w * 4)}`, () => PICTURE.name(s.zone, round(128 * bannerWidth(s.w) / TALL)));
      if (s.kind === 'fork') { add('left ' + s.left, () => PICTURE.pointer(s.left, -1)); add('right ' + s.right, () => PICTURE.pointer(s.right, 1)); }
    }
    const down = this.deep; shelve(extra); for (const p of extra) p.y += down;
    const deep = extra.reduce((m, p) => max(m, p.y + p.h + APART), down), H = min(ceil(deep / 256) * 256, 4096), k = this.low ? 0.5 : 1;
    this.all = [...this.fixed, ...extra]; this.sheet[1] = 1 / H; this.canvas = Object.assign(document.createElement('canvas'), { width: WIDE * k, height: H * k }); this.letter();

    const G = new Geo(T);
    for (const s of signs) {
      if (s.kind === 'flag') continue;
      G.o = [s.x, s.y, s.z]; G.yaw = s.yaw || 0; const { low } = this;
      G.thing(() => {
        const first = G.n;
        if (s.kind === 'arch') G.shine(arch(G, s, pics[`arch ${s.zone} ${round(s.w * 4)}`], pics['flag ' + (ZONES[s.zone]?.code || 'blue')], low), first, G.n);
        if (s.kind === 'jump') jumpBoard(G, s, pics['warn ' + s.what], pics['word ' + s.what], low);
        if (s.kind === 'fork') fork(G, s, [pics['left ' + s.left], pics['right ' + s.right]], low);
        if (s.kind === 'lesson') lessonBoard(G, s, pics['lesson ' + s.id], low);
      });
    }
    this.solid = G.n ? G.mesh() : null; this.plant(gates, signs.filter((s) => s.kind === 'flag'), T);
    this.reset();
  }

  // Work out once where every panel and flag stands.
  plant(gates, flags, T) {
    const n = gates.length, f = flags.length, e = 0.4; this.gates = gates; this.nGates = n; this.nFlags = f; this.count = n * 2 + f;
    this.foot = new Float32Array(this.count * 8);       // place, way to the outer pole, how much higher that stands, slope
    this.poles = new Float32Array((n * 4 + f) * 2);     // x and z of each pole: inner and outer of every panel, then the flags
    this.lean = new Float32Array(this.poles.length); this.swing = new Float32Array(this.poles.length);
    this.state = new Float32Array(n * 5);               // flash, taken, dull, next, snap
    this.mark = new Uint8Array(n);                      // 0 untouched, 1 ridden, 2 missed
    this.index = new Map(gates.map((g, i) => [g.run * 1000 + g.i, i])); this.bright = new Float32Array(n);
    const slope = (x, z, o) => { this.foot[o + 6] = (T(x + e, z) - T(x - e, z)) / (2 * e); this.foot[o + 7] = (T(x, z + e) - T(x, z - e)) / (2 * e); };
    gates.forEach((g, i) => [-1, 1].forEach((k, j) => {
      const o = (i * 2 + j) * 8, x = g.x + g.nx * k * g.w / 2, z = g.z + g.nz * k * g.w / 2, x1 = x + g.nx * k * GATE.wide, z1 = z + g.nz * k * GATE.wide, y = T(x, z);
      this.foot.set([x, y, z, g.nx * k, g.nz * k, T(x1, z1) - y], o); slope(x, z, o); this.poles.set([x, z, x1, z1], (i * 2 + j) * 4);
    }));
    flags.forEach((s, i) => { const o = (n * 2 + i) * 8; this.foot.set([s.x, T(s.x, s.z), s.z, 1, 0, 2 + (s.tone || 0)], o); slope(s.x, s.z, o); this.poles.set([s.x, s.z], (n * 4 + i) * 2); });
  }

  connect(bus) {
    const find = (e) => this.index?.get(e.run * 1000 + e.i) ?? -1;
    const off = [
      bus.on('gate', (e) => { const i = find(e); if (i >= 0) this.take(i); }), bus.on('gateMiss', (e) => { const i = find(e); if (i >= 0) this.mark[i] = 2; }),
      bus.on('start', () => this.reset()),
    ];
    return () => off.forEach((f) => f());
  }
  take(i) {
    this.mark[i] = 1; const s = this.state, v = this.swing; s[i * 5] = s[i * 5 + 1] = 1; s[i * 5 + 4] = 1;
    const l = hypot(this.vx, this.vz) || 1; for (let p = i * 4; p < i * 4 + 4; p++) { v[p * 2] += this.vx / l * 1.6; v[p * 2 + 1] += this.vz / l * 1.6; }
  }
  reset() {
    this.vx = 0; this.vz = -1; this.px = null; this.pz = 0; this.d = -1e9;
    if (this.count) for (const a of [this.lean, this.swing, this.state, this.mark, this.bright]) a.fill(0);
  }

  update(R, dt) {
    if (!this.count) return;
    const { lean, swing, poles, state, mark, bright, gates, nGates } = this, x = R.pos[0], z = R.pos[2], x0 = this.px ?? x, z0 = this.px === null ? z : this.pz;
    this.px = x; this.pz = z; this.vx = R.vel[0]; this.vz = R.vel[2]; this.d = R.d;
    const speed = hypot(this.vx, this.vz) || 1, ux = this.vx / speed, uz = this.vz / speed, sx = x - x0, sz = z - z0, s2 = sx * sx + sz * sz, touch = (R.height ?? 0) < 1.6 && s2 < 100;
    dt = min(dt, 0.05);
    for (let p = 0; p < poles.length / 2; p++) {
      const o = p * 2, dx = poles[o] - x0, dz = poles[o + 1] - z0;
      if (touch && abs(dx) < 6 && abs(dz) < 6) { // did the rider brush it on the way here?
        const t = s2 > 1e-6 ? clamp((dx * sx + dz * sz) / s2, 0, 1) : 0, a = dx - sx * t, b = dz - sz * t;
        if (a * a + b * b < 0.2 && speed > 2) { const k = min(6 + speed * 0.8, 26), side = sqrt(a * a + b * b) + 1e-3; swing[o] = (ux + a / side * 0.4) * k; swing[o + 1] = (uz + b / side * 0.4) * k; }
      }
      const pair = p < nGates * 4 ? (p ^ 1) * 2 : -1;
      if (!lean[o] && !lean[o + 1] && !swing[o] && !swing[o + 1] && (pair < 0 || (!lean[pair] && !lean[pair + 1]))) continue;
      for (let c = o; c < o + 2; c++) { const pull = pair < 0 ? 0 : (lean[pair + c - o] - lean[c]) * 45; swing[c] += (pull - lean[c] * STIFF - swing[c] * DAMP) * dt; }
      lean[o] += swing[o] * dt; lean[o + 1] += swing[o + 1] * dt; const l = hypot(lean[o], lean[o + 1]);
      if (l > FLAT) { const k = FLAT / l; lean[o] *= k; lean[o + 1] *= k; swing[o] *= -0.2; swing[o + 1] *= -0.2; } // slaps on the snow
      if (l < 1e-3 && hypot(swing[o], swing[o + 1]) < 1e-2) lean[o] = lean[o + 1] = swing[o] = swing[o + 1] = 0;
    }
    // Every string has a gate to take next. Where the run splits there are two of them, until one is behind.
    let first = 1e9; bright.fill(0); for (let i = 0; i < nGates; i++) if (!mark[i] && gates[i].d > R.d && gates[i].d < first) first = gates[i].d;
    let run = -1; for (let i = 0; i < nGates; i++) { const g = gates[i]; if (g.run === run || mark[i] || g.d <= R.d) continue; run = g.run; if (g.d < first + 30) bright[i] = 1; }
    for (let i = 0; i < nGates; i++) {
      const o = i * 5, m = mark[i]; state[o] *= Math.exp(-dt * 4.5); state[o + 1] = damp(state[o + 1], m === 1 ? 1 : 0, 14, dt); state[o + 2] = damp(state[o + 2], m === 2 ? 1 : 0, 5, dt);
      state[o + 3] = damp(state[o + 3], bright[i], 7, dt); state[o + 4] *= Math.exp(-dt * 2.6);
    }
  }

  prepare(view) {
    this.view = view; this.stats.calls = this.stats.tris = 0; if (!this.count) return;
    const c = view.cam.pos, { foot, lean, state, nGates, count, flocks, quality } = this, near = NEAR[quality]; for (const f of flocks) f.n = 0;
    for (let i = 0; i < count; i++) {
      const o = i * 8, x = foot[o], y = foot[o + 1], z = foot[o + 2], d = hypot(x - c[0], y - c[1], z - c[2]), isFlag = i >= nGates * 2; if (d > FAR) continue;
      const seen = sphereInFrustum(view.planes, x, y + 1.2, z, 3); if (!seen && d > 170) continue;
      const f = flocks[isFlag ? 2 : d < near ? 0 : 1]; if (f.n >= f.most) continue; const a = f.data, q = f.n++ * INST, g = i >> 1, s = g * 5, p = isFlag ? (nGates * 4 + i - nGates * 2) * 2 : i * 4, next = isFlag ? 0 : state[s + 3];
      a[q] = x; a[q + 1] = y; a[q + 2] = z; a[q + 3] = 1 + next * clamp((d - 10) / 50, 0, 1); // the next gate is drawn larger far away, or it would drown among the others
      a[q + 4] = foot[o + 3]; a[q + 5] = foot[o + 4]; a[q + 6] = isFlag ? 0 : foot[o + 5]; a[q + 7] = isFlag ? foot[o + 5] : this.gates[g].i % 2;
      a[q + 8] = lean[p]; a[q + 9] = lean[p + 1]; a[q + 10] = isFlag ? 0 : lean[p + 2]; a[q + 11] = isFlag ? 0 : lean[p + 3];
      for (let k = 0; k < 4; k++) a[q + 12 + k] = isFlag ? 0 : state[s + k];
      a[q + 16] = foot[o + 6]; a[q + 17] = foot[o + 7]; a[q + 18] = isFlag ? 0 : state[s + 4]; a[q + 19] = (i * 0.618) % 1;
    }
    for (const f of flocks) if (f.n) f.upload();
  }

  draw(pass) {
    if (!this.world) return;
    if (pass === 'main') return this.main();
    const { small, view, p, flocks } = this, i = pass.shadow, sh = view.shadows; small.uVP = pass.viewProj; small.uTexel = 2 * sh.radius[i] / sh.size;
    if (this.solid) { p.solidS.use().set(small); this.span(pass.planes, 0, FAR); }
    if (!this.count) return;
    p.instS.use().set(small); const [near, far, flags] = flocks;
    if (this.within(near, pass.planes)) this.flock(near); // the first of the three shadow maps only covers a few metres round the rider
    if (i === 1 && this.within(flags, pass.planes)) this.flock(flags);
    if (i === 2) this.flock(far);
  }
  main() {
    const { set, view, p, low } = this;
    set.uAtlas = this.atlas; set.uSheet = this.sheet; set.uCourseM = view.terrain.courseM; set.uPix = 1.25 * Math.tan(view.cam.fov / 2) / view.post.h;
    set.uLamps = max(view.cond.night, view.cond.dusk * 0.5) * this.power;
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (this.solid) { p.solid.use().set(shared()).set(set); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); this.span(view.planes, 0, 900); if (!low) this.span(view.planes, 1, FINE[this.quality]); gl.disable(gl.CULL_FACE); }
    if (this.count) { p.inst.use().set(shared()).set(set); for (const f of this.flocks) this.flock(f); }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  within(f, planes) {
    for (let q = 0; q < f.n * INST; q += INST) if (sphereInFrustum(planes, f.data[q], f.data[q + 1] + 1, f.data[q + 2], 2.5)) return true;
    return false;
  }
  flock(f) { if (!f.n) return; f.mesh.draw(f.n); this.stats.calls++; this.stats.tris += f.n * f.mesh.count / 3; }
  // One call from the first thing in view to the last. They stand in a row down the hill, so few in between are out of view.
  span(planes, fine, reach) {
    const m = this.solid, c = this.view.cam.pos; let a = 1e9, b = 0;
    for (const t of m.things) {
      if (hypot(t.x - c[0], t.y - c[1], t.z - c[2]) - t.r > reach || !sphereInFrustum(planes, t.x, t.y, t.z, t.r)) continue;
      const first = fine ? m.nCore + t.fine : t.core, n = fine ? t.nFine : t.nCore; if (n) { a = min(a, first); b = max(b, first + n); }
    }
    if (b > a) { m.draw(0, b - a, a); this.stats.calls++; this.stats.tris += (b - a) / 3; }
  }

  free() { freeMesh(this.solid); this.solid = null; this.count = 0; this.world = null; this.atlas?.free(); this.atlas = null; }
}
