// Gates, arches and boards: they tell a rider at 110 km/h where to go and what is coming.
//
//   Gates and flags are instanced, because they move: poles bend, cloth flaps, and a gate shows whether you rode it.
//   All the rest is built once per mountain, fitted to the snow and merged into one mesh, sorted down the hill.
//
// The sun always stands down the hill, so a rider only ever sees the shady side of a sign. That is why everything
// here is cloth or thin sheet that lets the light through: against the sun it glows instead of going black.
import { gl, caps, Program, Tex, Mesh, DynBuffer, FRAME_GLSL } from './gl.js';
import { SHADE_GLSL, SHADOW_FS, shared } from './shading.js';
import { DEPTH_GLSL } from './post.js';
import { ZONES } from './levels.js';
import { moveOf } from './moves.js';
import { atOnce, twin, take } from './slices.js';
import { MAP_W, MAP_H, X0, D0 } from './course.js';
import { clamp, lerp, smooth, damp, sub, dot, norm, cross, sphereInFrustum, TAU } from './math.js';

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
// A sheet to paint on.
function blank(width, height, gear) {
  const g = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d'), a = new Art(g); a.gear = gear;
  g.fillStyle = '#000'; g.fillRect(0, 0, width, height); return a;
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
    rider(a, {
      hip: [53, 48], neck: [61, 25], head: [67, 8.5], board: [50, 79.5, -10, 33],
      legs: [[[38, 58], [37, 76]], [[69, 58], [63, 71]]], arms: [[[43, 27], [30, 36]], [[76, 33], [88, 25]]],
    });
    a.ink('yellow'); a.poly(-4, 58, 14, 40, 14, 76); a.poly(108, 58, 90, 40, 90, 76);
  },
  jump(a) {
    const { g } = a;
    a.ink('snow'); g.beginPath(); g.moveTo(-6, 92); g.lineTo(-6, 88); g.quadraticCurveTo(22, 86, 38, 62);
    g.lineTo(45, 62); g.lineTo(45, 92); g.fill();
    rider(a, {
      hip: [66, 36], neck: [71, 15], head: [76, 0.5], board: [69, 60.5, -10, 30],
      legs: [[[52, 42], [56, 57]], [[82, 41], [79, 54]]], arms: [[[55, 14], [43, 5]], [[86, 21], [97, 12]]],
    });
    a.ink('yellow'); a.way(curve([-4, 74], [14, 72], [24, 58], [28, 36]), 7, 15);
  },
  spin(a) {
    rider(a, {
      hip: [51, 48], neck: [53, 25], head: [54, 8], board: [51, 78, -3, 32],
      legs: [[[37, 57], [40, 74]], [[66, 57], [63, 73]]], arms: [[[37, 32], [44, 42]], [[69, 32], [62, 43]]],
    });
    const way = ring(52, 41, 45, 13, -38, 218);
    a.rub('snow'); a.way(way, 7, 15, 1.8);
    a.ink('yellow'); a.way(way, 7, 15);
  },
  flip(a) { // on his way to the right he turns over to the left: backwards
    rider(a, {
      hip: [55, 38], neck: [50, 58], head: [45, 72], board: [54.5, 17.5, 1, 24],
      legs: [[[40, 35], [45, 22]], [[69, 33], [64, 21]]], arms: [[[36, 57], [28, 47]], [[63, 63], [74, 56]]],
    });
    a.ink('yellow'); a.way(ring(50, 45, 48, 47, 62, -218), 7, 16);
  },
  grab(a) {
    rider(a, {
      hip: [40, 49], neck: [55, 30], head: [66, 15], board: [53, 78, -8, 34],
      legs: [[[30, 60], [39, 74]], [[66, 55], [68, 70]]], arms: [[[38, 22], [22, 10]], [[64, 48], [54, 70]]],
    });
  },
  grind(a) {
    a.ink('snow'); a.poly(-6, 80, 110, 80, 110, 87, -6, 87);
    a.poly(12, 87, 19, 87, 19, 98, 12, 98); a.poly(85, 87, 92, 87, 92, 98, 85, 98);
    rider(a, {
      hip: [51, 46], neck: [58, 24], head: [63, 8], board: [51, 74.5, 0, 33],
      legs: [[[37, 55], [39, 70]], [[67, 55], [64, 69]]], arms: [[[43, 24], [29, 17]], [[73, 31], [87, 23]]],
    });
  },
};

// The same for somebody on skis, who is seen from the side: what is further away is drawn first.
function skier(a, { hip, neck, head, legs, arms, skis, poles }) {
  const { g } = a, part = ([p, q, r], [u, v, w], front) => {
    if (front) { a.rub('snow'); a.limb(p, u, q, v, GAP); a.limb(q, v, r, w, GAP); }
    a.ink('snow'); a.limb(p, u, q, v); a.limb(q, v, r, w);
  };
  const pole = (i) => {
    const [x, y, u, v] = poles[i], k = 5 / (hypot(u - x, v - y) || 1), nx = (v - y) * k, ny = (x - u) * k, bx = lerp(x, u, 0.88), by = lerp(y, v, 0.88); g.lineCap = 'round';
    for (const [ink, w] of [['rub', 2.6 + GAP * 2], ['ink', 2.6]]) { a[ink](ink === 'rub' ? 'snow' : 'yellow'); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.moveTo(bx - nx, by - ny); g.lineTo(bx + nx, by + ny); g.stroke(); }
  };
  const LEG = [6.0, 5.2, 4.6], ARM = [4.2, 3.6, 3.4];
  deck(a, ...skis[0]); pole(0); part([neck, ...arms[0]], ARM); part([hip, ...legs[0]], LEG); part([hip, ...legs[1]], LEG, true); deck(a, ...skis[1]);
  a.ink('snow'); a.limb(hip, 6.4, neck, 7.8); part([neck, ...arms[1]], ARM, true); pole(1);
  a.rub('snow'); a.disc(...head, 6.9 + GAP); a.ink('snow'); a.disc(...head, 6.9);
}
const ON_SKIS = {
  steer(a) {
    skier(a, {
      hip: [42, 47], neck: [55, 27], head: [64, 13], skis: [[56, 74, -9, 31], [51, 83, -9, 31]],
      legs: [[[60, 52], [55, 67]], [[55, 57], [47, 75]]], arms: [[[69, 33], [79, 42]], [[53, 42], [66, 48]]], poles: [[79, 42, 71, 66], [66, 48, 34, 68]],
    });
    a.ink('yellow'); a.poly(-4, 58, 14, 40, 14, 76); a.poly(108, 58, 90, 40, 90, 76);
  },
  jump(a) {
    const { g } = a;
    a.ink('snow'); g.beginPath(); g.moveTo(-6, 92); g.lineTo(-6, 88); g.quadraticCurveTo(22, 86, 38, 62);
    g.lineTo(45, 62); g.lineTo(45, 92); g.fill();
    skier(a, {
      hip: [58, 33], neck: [70, 15], head: [79, 2], skis: [[76, 52, -14, 26], [70, 61, -14, 26]],
      legs: [[[77, 34], [72, 46]], [[72, 39], [65, 54]]], arms: [[[83, 22], [94, 16]], [[60, 25], [51, 17]]], poles: [[94, 16, 104, 34], [51, 17, 32, 30]],
    });
    a.ink('yellow'); a.way(curve([-4, 74], [14, 72], [24, 58], [28, 36]), 7, 15);
  },
  spin(a) {
    skier(a, {
      hip: [48, 47], neck: [54, 25], head: [58, 9], skis: [[57, 73, -4, 31], [51, 81, -4, 31]],
      legs: [[[63, 54], [57, 67]], [[59, 58], [49, 74]]], arms: [[[67, 34], [58, 43]], [[44, 36], [55, 44]]], poles: [[58, 43, 84, 56], [55, 44, 26, 57]],
    });
    const way = ring(52, 41, 45, 13, -38, 218);
    a.rub('snow'); a.way(way, 7, 15, 1.8);
    a.ink('yellow'); a.way(way, 7, 15);
  },
  flip(a) {
    skier(a, {
      hip: [58, 41], neck: [47, 59], head: [38, 71], skis: [[47, 23, 8, 25], [52, 14, 8, 25]],
      legs: [[[41, 38], [48, 28]], [[44, 33], [54, 20]]], arms: [[[36, 53], [33, 41]], [[57, 63], [66, 55]]], poles: [[33, 41, 24, 24], [66, 55, 82, 40]],
    });
    a.ink('yellow'); a.way(ring(50, 45, 48, 47, 62, -218), 7, 16);
  },
  grab(a) {
    skier(a, {
      hip: [36, 46], neck: [53, 31], head: [65, 20], skis: [[63, 68, -15, 32], [54, 78, -5, 32]],
      legs: [[[59, 46], [57, 61]], [[56, 54], [48, 70]]], arms: [[[42, 18], [28, 7]], [[60, 48], [56, 71]]], poles: [[28, 7, 2, 12], [56, 71, 84, 92]],
    });
  },
  grind(a) {
    a.ink('snow'); a.poly(-6, 82, 110, 82, 110, 89, -6, 89);
    a.poly(12, 89, 19, 89, 19, 100, 12, 100); a.poly(85, 89, 92, 89, 92, 100, 85, 100);
    skier(a, {
      hip: [44, 47], neck: [54, 27], head: [62, 13], skis: [[58, 70, 0, 31], [50, 77, 0, 31]],
      legs: [[[63, 52], [58, 64]], [[58, 56], [48, 70]]], arms: [[[69, 25], [83, 19]], [[41, 26], [28, 20]]], poles: [[83, 19, 99, 36], [28, 20, 8, 34]],
    });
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
  // The move on the left, its name on the right, on the yellow that means "now" everywhere in this game.
  lesson: (id) => ({ w: 640, h: 218, draw(a, w, h) {
    const k = h / 118;
    a.at((h - 104 * k) / 2, (h - 92 * k) / 2, k, () => (a.gear === 'ski' ? ON_SKIS : LESSONS)[id](a));
    a.ink('yellow'); a.g.fillRect(h, -4, w - h + 4, h + 8);
    a.ink('dark'); a.text(moveOf(id).name, (w + h) / 2, h * 0.73, w - h - 44, h * 0.46);
  } }),
  warning: (id) => ({ w: 256, h: 256, draw(a, w) {
    const m = w / 2, edge = (r) => a.poly(m, m - r, m + r, m, m, m + r, m - r, m);
    a.ink('dark'); edge(m * 0.95); a.rub('dark'); edge(m * 0.83); a.at(m * 0.265, m * 0.25, m * 0.0147, () => WARNINGS[id](a));
  } }),
  word: (id) => ({ w: 208, h: 64, draw(a, w, h) { a.ink('dark'); a.text(title(id), w / 2, h * 0.74, w - 26, h * 0.5); } }),
  // side: -1 points left, 1 right.
  pointer: (word, side) => ({ w: 464, h: 160, draw(a, w, h) {
    const { g } = a, e = 12, x = (q) => (side > 0 ? q : w - q), tip = h * FORK.tip / FORK.tall;
    a.ink('dark'); g.lineWidth = 8; g.lineJoin = 'miter'; g.beginPath();
    for (const [q, y] of [[e, e], [w - tip - e * 0.3, e], [w - e * 1.4, h / 2], [w - tip - e * 0.3, h - e], [e, h - e]]) g.lineTo(x(q), y);
    g.closePath(); g.stroke();
    a.text(word, x((w - tip * 0.62) / 2), h * 0.70, w - tip * 0.95 - 44, h * 0.45);
  } }),
  // The trail symbol on a white flag.
  flag: (code) => ({ w: 216, h: 128, draw(a, w, h) {
    const [path, box] = CODES[code], k = h * 0.70 / 40;
    a.ink('snow'); a.g.fillRect(-4, -4, w + 8, h + 8); a.ink('dark'); a.at(w * 0.45 - box * k / 2, h * 0.15, k, () => a.g.fill(new Path2D(path)));
  } }),
  // As on the sign the HUD lowers at the same moment: the symbol on white, the name beside it.
  name: (zone, w) => ({ w, h: 128, draw(a, _, h) {
    const [path, box] = CODES[codeOf(zone)], k = h * 0.74 / 40, side = box * k + h * 0.26;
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

// Outlines of snow, as [how far out, how high, how much sky it sees]: lying on a beam, and banked against a foot.
const DRIFT = [[-1, 0], [-0.94, 0.42], [-0.62, 0.86], [0, 1], [0.62, 0.84], [0.95, 0.38], [1, 0]];
const BANK = [[1, -0.06, 1], [0.6, 0.14, 1], [0.28, 0.52, 0.92], [0.06, 0.92, 0.8], [-0.12, 1.05, 0.7]];

// A growing list of vertices, 32 bytes each: place; normal, and how thin the part is; colour, and how much sky it
// sees; material, its parameter, light from the sign's own lamps, ink and looseness; place in the atlas or on the surface.
class Geo {
  constructor(ground = null) {
    this.ground = ground; this.o = [0, 0, 0]; this.yaw = 0;
    this.core = []; this.fine = []; this.list = this.core; this.things = []; this.pools = [];
    this.n = 0; this.room(4096); this.pen(M.LOG, HEX.log);
  }
  room(n) {
    const f = new Float32Array(n * 8);
    if (this.f) f.set(this.f);
    this.f = f; this.b = new Uint8Array(f.buffer); this.s = new Int8Array(f.buffer); this.max = n;
  }
  // par, 0..1: depends on the material. thin: radius in metres, for things that may shrink below a pixel. flex: how loose cloth hangs.
  pen(mat, hex, { par = 0, ink = 0, thin = 0, flex = 0 } = {}) {
    this.mat = mat; this.hex = hex; this.par = par; this.inkNo = ink; this.thin = thin; this.flex = flex; return this;
  }
  // Work in a frame of its own: x to the reader's right, y up, z toward the reader.
  turn(o, yaw, fn) {
    const { o: o0, yaw: y0 } = this;
    this.o = this.world(o); this.yaw = y0 + yaw;
    fn();
    this.o = o0; this.yaw = y0;
  }
  world([x, y, z]) {
    const c = cos(this.yaw), s = sin(this.yaw), { o } = this;
    return [o[0] + x * c + z * s, o[1] + y, o[2] - x * s + z * c];
  }
  // The snow under a place in this frame, as a height in this frame.
  snow(x, z) {
    if (!this.ground) return 0;
    const p = this.world([x, 0, z]);
    return this.ground(p[0], p[2]) - this.o[1];
  }

  v(p, n, u = 0, w = 0, ao = 1) {
    if (this.n === this.max) this.room(this.max * 2);
    const i = this.n++, f = i * 8, b = i * 32, c = cos(this.yaw), s = sin(this.yaw), l = 127 / (hypot(...n) || 1);
    this.f.set(this.world(p), f);
    this.s.set([(n[0] * c + n[2] * s) * l, n[1] * l, (-n[0] * s + n[2] * c) * l, min(this.thin * 10, 1) * 127], b + 12);
    this.b.set([this.hex >> 16, this.hex >> 8, this.hex, clamp(ao, 0, 1) * 255], b + 16);
    this.b.set([this.mat, this.par * 255, 0, this.inkNo + 8 * round(this.flex * 31)], b + 20);
    this.f.set([u, w], f + 6);
    return i;
  }
  tri(a, b, c) { this.list.push(a, b, c); }
  quad(a, b, c, d) { this.list.push(a, b, c, a, c, d); }

  // A sheet of nu by nv points, given by fn(u, v) = [x, y, z, atlas u, atlas v, sky, par]. Its front is where u goes right and v goes up.
  grid(nu, nv, fn, { wrap = false, flat = null } = {}) {
    const P = [], first = this.n;
    const at = (i, j) => P[clamp(j, 0, nv - 1) * nu + (wrap ? (i + nu - 1) % (nu - 1) : clamp(i, 0, nu - 1))];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) P.push(fn(i / (nu - 1), j / (nv - 1)));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = P[j * nu + i], n = flat || cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1)));
      this.par = p[6] ?? this.par;
      this.v(p, n, p[3], p[4], p[5] ?? 1);
    }
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const k = first + j * nu + i;
      this.quad(k, k + 1, k + nu + 1, k + nu);
    }
  }

  // A round pole through the given points. r: its radius, or one for each end. sky: how much of it a point sees.
  pole(path, r, sides = 8, { ends = true, sky = () => 1 } = {}) {
    const last = path.length - 1, [r0, r1] = [r].flat().concat(r), long = [0];
    for (let j = 1; j <= last; j++) long[j] = long[j - 1] + hypot(...sub(path[j], path[j - 1]));
    // At point j: the way along the pole, and a point on its rim.
    const along = (j) => norm(sub(path[min(j + 1, last)], path[max(j - 1, 0)]));
    const rim = (j, a, rr) => {
      const t = along(j), s = norm(cross(t, abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])), q = cross(t, s), c = cos(a) * rr, d = sin(a) * rr;
      return path[j].map((x, i) => x + s[i] * c + q[i] * d);
    };
    this.grid(sides + 1, last + 1, (u, v) => {
      const j = round(v * last);
      return [...rim(j, u * TAU, lerp(r0, r1, v)), long[j], u * TAU * r0, sky(path[j])];
    }, { wrap: true });
    if (!ends) return;
    for (const [j, way, rr] of [[0, -1, r0], [last, 1, r1]]) {
      const n = along(j).map((x) => x * way), light = sky(path[j]), mid = this.v(path[j], n, 0, 100, light);
      const R = Array.from({ length: sides }, (_, i) => this.v(rim(j, i / sides * TAU, rr), n, rr, 100, light));
      R.forEach((e, i) => { const next = R[(i + 1) % sides]; if (way > 0) this.tri(mid, e, next); else this.tri(mid, next, e); });
    }
  }

  // A block with its edges taken off, so that they catch the light. c: middle, s: size.
  block(c, s, bevel = 0.01) {
    const h = s.map((q) => q / 2), mid = this.world(c), id = {};
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
    for (const k of corners) for (let a = 0; a < 3; a++) { // every corner three times, once for each face that ends there
      const p = k.map((q, i) => c[i] + q * (h[i] - (i === a ? 0 : bevel))), n = [0, 0, 0], [u, w] = [[2, 1], [0, 2], [0, 1]][a];
      n[a] = k[a];
      id[[a, k]] = this.v(p, n, p[u], p[w]);
    }
    const face = (...q) => { // whichever way round shows its front
      const [p, r, t] = q.map((i) => [...this.f.subarray(i * 8, i * 8 + 3)]);
      if (dot(cross(sub(r, p), sub(t, p)), sub(p, mid)) <= 0) q.reverse();
      if (q.length === 4) this.quad(...q); else this.tri(...q);
    };
    for (let a = 0; a < 3; a++) for (const x of [-1, 1]) {
      const b = (a + 1) % 3, at = (f, y, z) => { const k = []; k[a] = x; k[b] = y; k[(a + 2) % 3] = z; return id[[f, k]]; };
      face(at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1));
      for (const y of [-1, 1]) face(at(a, y, -1), at(a, y, 1), at(b, y, 1), at(b, y, -1)); // the edge toward the next face
    }
    for (const k of corners) face(id[[0, k]], id[[1, k]], id[[2, k]]);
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
    const d = norm([b[0] - a[0], 0, b[2] - a[2]]);
    this.pen(M.SNOW, HEX.snow);
    this.grid(DRIFT.length, n + 1, (u, v) => {
      const [o, h] = DRIFT[round(u * (DRIFT.length - 1))], e = sqrt(max(1 - abs(2 * v - 1) ** 7, 0));
      const w = sin(v * n * 0.9 + seed) * 0.6 + sin(v * n * 0.37 + seed * 2.3) * 0.4;
      const q = o * wide * 0.5 * (0.35 + 0.65 * e) * (1 + 0.10 * w), t = e * high * (0.84 + 0.30 * w);
      const y = lerp(a[1], b[1], v) + t * h - (abs(o) === 1 ? 0.03 : 0);
      return [lerp(a[0], b[0], v) - d[2] * q, y, lerp(a[2], b[2], v) + d[0] * q, 0, 0, 0.55 + 0.45 * h];
    });
  }

  // Snow banked against the foot of something rx by rz big, running out into the slope.
  bank(x, z, rx, rz, high, wide, n = 14, par = 0) {
    const first = this.n;
    this.pen(M.SNOW, HEX.snow, { par });
    this.grid(n + 1, BANK.length, (u, v) => {
      const [o, h, ao] = BANK[round(v * (BANK.length - 1))], a = u * TAU, up = high * (1 + 0.28 * cos(a - 0.7) + 0.12 * sin(a * 3 + x));
      const q = o * (wide + up * 1.2), px = x + cos(a) * (rx + q), pz = z - sin(a) * (rz + q);
      return [px, this.snow(px, pz) + (h > 0 ? h * up : -0.05), pz, max(o, 0) + 2, 0, ao];
    }, { wrap: true });
    // The two outer rings take the slope of the ground they run out on, or you would see where they end.
    const e = 0.4, fall = (dx, dz) => (this.snow(x - dx, z - dz) - this.snow(x + dx, z + dz)) / (2 * e);
    const g = norm([fall(e, 0), 1, fall(0, e)]), c = cos(this.yaw), k = sin(this.yaw), q = [g[0] * c + g[2] * k, g[1], g[2] * c - g[0] * k];
    for (let i = 0; i < (n + 1) * 2; i++) for (let j = 0; j < 3; j++) {
      const b = (first + i) * 32 + 12 + j;
      this.s[b] = lerp(this.s[b], q[j] * 127, i <= n ? 1 : 0.6);
    }
  }

  // Everything this work draws is one thing: it is culled as a whole. What close() draws is only there when you stand near.
  *thing(work) {
    const { core, fine } = this, t = { core: core.length, fine: fine.length }, from = this.n;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    yield* work;
    t.nCore = core.length - t.core; t.nFine = fine.length - t.fine;
    for (let i = from; i < this.n; i++) for (let k = 0; k < 3; k++) {
      const q = this.f[i * 8 + k];
      lo[k] = min(lo[k], q); hi[k] = max(hi[k], q);
    }
    [t.x, t.y, t.z] = lo.map((q, k) => (q + hi[k]) / 2);
    t.r = hypot(...sub(hi, lo)) / 2;
    this.things.push(t);
  }
  close(fn) {
    this.list = this.fine; fn(); this.list = this.core;
  }

  // Let the lamps of a sign shine on the vertices from first to end. Lamps: [place, where they look], both in the world.
  shine(lamps, first, end) {
    const L = lamps.map(([p, q]) => [p, norm(q.map((x, i) => x - p[i]))]);
    for (let i = first; i < end; i++) {
      const f = i * 8, b = i * 32;
      let e = 0;
      for (const [p, aim] of L) {
        const x = p[0] - this.f[f], y = p[1] - this.f[f + 1], z = p[2] - this.f[f + 2], d = hypot(x, y, z) + 1e-3;
        const nl = (x * this.s[b + 12] + y * this.s[b + 13] + z * this.s[b + 14]) / (127 * d);
        const cone = smooth(0.15, 0.6, -(x * aim[0] + y * aim[1] + z * aim[2]) / d);
        e += cone * max(nl, this.b[b + 20] === M.CLOTH ? -nl * 0.5 : 0) / (0.35 + d * d);
      }
      this.b[b + 22] = min(e * 90, 255);
    }
  }

  // The light that falls past a sign onto the snow (see POOL_FS). b: half its row of lamps, foot and head: the edges of the cloth,
  // half: how far out the lanterns hang, 0 for none, hex: the colour of the cloth.
  pool(b, foot, head, half, hex) {
    const tint = [16, 8, 0].map((q) => ((hex >> q & 255) / 255) ** 2.2);
    this.pools.push(...this.o, this.yaw, b, foot, head, half, ...tint, max(b, half) + 9, this.snow(-half, 0), this.snow(half, 0), 0, 0);
  }

  // attrs: more of them, for instances.
  mesh(attrs = []) {
    const { UNSIGNED_BYTE: U, BYTE: B, FLOAT: F } = gl, buffer = upload(this.f.subarray(0, this.n * 8));
    const a = (loc, size, type, offset, norm) => ({ loc, size, type, offset, norm, stride: 32, buffer });
    const own = [a(0, 3, F, 0), a(1, 4, B, 12, true), a(2, 4, U, 16, true), a(3, 4, U, 20), a(4, 2, F, 24)];
    const m = new Mesh({ attrs: [...own, ...attrs], index: new Uint32Array(this.core.concat(this.fine)) });
    m.buffers.push(buffer); m.nCore = this.core.length; m.things = this.things;
    return m;
  }
}
function upload(data) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buffer;
}
// Four corners for every pool of light, 16 numbers each: see Geo.pool().
function poolMesh(list) {
  if (!list.length) return null;
  const buffer = upload(new Float32Array(list)), attrs = [0, 1, 2, 3].map((loc) => ({ loc, size: 4, buffer, stride: 64, offset: loc * 16, div: 1 }));
  const m = new Mesh({ mode: gl.TRIANGLE_STRIP, count: 4, attrs });
  m.buffers.push(buffer); m.pools = list.length / 16;
  return m;
}
function freeMesh(m) {
  if (!m) return;
  m.buffers.forEach((b) => gl.deleteBuffer(b));
  gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao);
}

// ==== gates and flags, as they are before the shader plants them ==============================================
// par says what a vertex hangs on: 0 the inner pole, 1 the outer one, in between it is cloth stretched from one to the other.
const GATE = { tall: 1.92, wide: 0.72, low: 1.20, high: 1.84 };

function gatePanel(G, picture, near, low) {
  const { tall, low: from, high: to } = GATE, sides = low ? 4 : 7;
  const joints = !near ? [-0.2, tall] : low ? [-0.3, 0.35, 0.8, 1.25, tall] : [-0.45, 0, 0.35, 0.7, 1.0, 1.25, 1.6, tall];
  for (const par of [0, 1]) {
    G.pen(M.CANE, HEX.cane, { par, thin: 0.023 });
    G.pole(joints.map((y) => [0, y, 0]), [0.026, 0.021], near ? sides : 3, { ends: near && !low });
    if (!near) continue;
    const first = G.n;
    G.pen(M.CLOTH, 0xffffff, { par });
    G.pole([from, (from + to) / 2, to].map((y) => [0, y, 0]), 0.031, sides, { ends: false }); // the sleeve the pole goes through
    for (let i = first; i < G.n; i++) G.f[i * 8 + 6] = G.f[i * 8 + 7] = 0; // plain
    G.bank(0, 0, 0.035, 0.035, 0.06, 0.20, low ? 5 : 9, par);
  }
  G.pen(M.CLOTH, 0xffffff);
  const [nu, nv] = !near ? [4, 2] : low ? [7, 3] : [11, 6];
  G.grid(nu, nv, (u, v) => {
    const pull = 0.022 * 4 * u * (1 - u) * (1 - 2 * v); // stretched cloth is hollow along its free edges
    return [0, lerp(from, to, v) + pull, 0, picture.x + u * picture.w, picture.y + (1 - v) * picture.h, 1, u];
  }, { flat: [0, 0, 1] });
  return G;
}

const FLAG = { tall: 2.15, long: 0.62 };
// Its parts carry ink number 1, so that the shader can tell them from the parts of a gate (see SHADOW_VS).
function flag(G, near) {
  const { tall } = FLAG, joints = near ? [-0.45, 0, 0.6, 1.2, 1.7, tall] : [-0.2, tall];
  G.pen(M.CANE, HEX.cane, { thin: 0.016, ink: 1 });
  G.pole(joints.map((y) => [0, y, 0]), [0.019, 0.013], near ? 6 : 3, { ends: near });
  G.pen(M.PENNANT, 0xffffff, { ink: 1 });
  G.grid(near ? 10 : 4, near ? 4 : 2, (u, v) => [0, tall - 0.24 + (v - 0.5) * lerp(0.40, 0.03, u), 0, u, v, 1, u], { flat: [0, 0, 1] });
  if (near) G.bank(0, 0, 0.03, 0.03, 0.08, 0.2, 8);
  return G;
}

// ==== over the run =============================================================================================
// What you must know in time hangs over the run, where you are looking anyway. No beam is long enough for that, so two timber
// towers hold a cable, and a banner hangs from the middle of it between two spars. Pennants lead the eye from the towers to it.
// under: metres from the snow to the lower spar. w: between the towers.
const ARCH = { tall: 2.7, under: 5.6 };
const LESSON = { w: 22, wide: 10, tall: 3.4, under: 4.8 };
const FORK = { long: 6.4, tall: 2.1, under: 4.7, tip: 1.25 };
const bannerWidth = (w) => clamp(w * 0.5, 14, 18); // less than 14 leaves too little room for a name beside two diamonds
const archKey = (s) => `arch ${s.zone} ${round(s.w * 4)}`; // the same name on a wider arch is another picture
const codeOf = (zone) => ZONES[zone]?.code || 'blue';

// picture: of the banner, flag: for the flags on the towers, ink and flagInk: the numbers of their dark inks, hex: the colour of pads and pennants.
function* gateway(G, { w, wide, tall, under, picture, ink, flag, flagInk, hex }, low) {
  const half = w / 2, b = wide / 2, sag = w * 0.035;
  let snow = -1e9;
  for (let x = -b - 2; x <= b + 2; x += 2) snow = max(snow, G.snow(x, 0)); // where the slope tilts the high side counts
  const foot = snow + under, head = foot + tall;
  const tops = [-1, 1].map((k) => max(head + 0.62 + sag, G.snow(k * half, 0) + under));
  const cable = (x) => lerp(tops[0], tops[1], (x / half + 1) / 2) - sag * (1 - (x / half) ** 2);
  for (const [i, k] of [-1, 1].entries()) { tower(G, k * half, tops[i], k, w > 20 ? 1 : 0.8, { flag, flagInk, hex }, low); yield; }
  line(G, cable, half, b, hex, low); yield;
  banner(G, b, foot, head, picture, ink, low); yield;

  G.pen(M.PAINT, HEX.iron, { par: 0.5, thin: 0.012 });
  for (const x of [-b - 0.1, -b * 0.36, b * 0.36, b + 0.1]) G.pole([[x, head + 0.1, 0], [x, cable(x), 0]], 0.012, 3, { ends: false });
  G.pool(b, foot, head, half, hex === HEX.yellow ? HEX.yellow : HEX.moss);
  return lampRow(G, b, foot, head);
}

// How much sky a point sees that stands h over the snow.
const above = (G, [x, y, z]) => lerp(0.55, 1, smooth(0, 1.6, y - G.snow(x, z)));

// A tall post, propped from outside and from behind against the pull of the cable. k: which side of the run, size: 1 for an arch.
function tower(G, x, up, k, size, { flag, flagInk, hex }, low) {
  const g = G.snow(x, 0), top = up + 0.55, sky = (p) => above(G, p), props = [[k * 2.5 * size, 0.1, 0.68], [k * 0.5, -2.3 * size, 0.60]];
  G.pen(M.LOG, HEX.log);
  G.pole([[x, g - 0.7, 0], [x, g + 2.4, 0], [x, top, 0]], [0.21, 0.15], low ? 6 : 11, { sky });
  for (const [dx, dz, h] of props) {
    G.pen(M.LOG, HEX.log);
    const from = [x + dx * 1.08, G.snow(x + dx, dz) - 0.4, dz * 1.08], to = [x + dx * 0.06, lerp(g, top, h), dz * 0.06];
    G.pole([from, to], [0.125, 0.10], low ? 5 : 8, { sky });
    G.bank(x + dx, dz, 0.13, 0.13, 0.24, 0.5, low ? 7 : 11);
  }
  pad(G, x, g, hex, low);
  G.drift([x - 0.14, top - 0.02, 0], [x + 0.14, top - 0.02, 0], 0.31, 0.20, 3, x);
  G.bank(x, 0, 0.36, 0.36, 0.32, 0.75, low ? 9 : 16);
  streamer(G, [x, top - 0.22, 0], flag, flagInk, low);
  lantern(G, [x - k * 0.02, g + 3.1, 0.72]);
  G.close(() => { // iron bands where cable and props are made fast
    G.pen(M.PAINT, HEX.iron, { par: 0.45 });
    G.pole([[x, up - 0.07, 0], [x, up + 0.07, 0]], 0.185, 12);
    for (const [, , h] of props) G.pole([[x, lerp(g, top, h) - 0.16, 0], [x, lerp(g, top, h) - 0.08, 0]], 0.205, 12, { ends: false });
  });
}

// Foam round the foot of a tower, as on every lift, with a band in another colour.
function pad(G, x, g, hex, low) {
  const n = low ? 7 : 14, sky = ([, y]) => lerp(0.5, 1, smooth(0, 1, y - g));
  const ring = (y0, y1, r, colour) => {
    G.pen(M.PAINT, colour, { par: 0.5 });
    G.pole([[x, g + y0, 0], [x, g + y1, 0]], r, n, { sky, ends: false });
  };
  ring(-0.25, 1.12, 0.35, hex);
  ring(1.12, 1.40, 0.35, hex === HEX.yellow ? HEX.ink : HEX.snow);
  ring(1.40, 1.97, 0.35, hex);
  ring(1.97, 2.05, [0.35, 0.18], hex);
}

// The cable, with its pennants and bulbs on both sides of the banner.
function line(G, cable, half, b, hex, low) {
  const n = low ? 14 : 28, step = 0.62, from = b + 0.55, tints = [HEX.snow, hex, hex === HEX.yellow ? HEX.spruce : HEX.yellow];
  G.pen(M.PAINT, HEX.iron, { par: 0.5, thin: 0.014 });
  G.pole(Array.from({ length: n + 1 }, (_, i) => { const x = lerp(-half, half, i / n); return [x, cable(x), 0]; }), 0.014, 3, { ends: false });
  for (const k of [-1, 1]) {
    for (let i = 0; from + (i + 1) * step < half - 0.3; i++) {
      const p = k * (from + i * step), q = p + k * step * 0.8;
      for (const z of [1, -1]) {
        const [c, d, e] = [[p, 0], [q, 0], [(p + q) / 2, 1]].map(([x, tip]) => {
          G.pen(M.PENNANT, tints[i % 3], { par: z > 0 ? 0 : 1, flex: tip });
          return G.v([x, cable(x) - 0.02 - tip * 0.52, 0], [0, 0, z]);
        });
        if (k * z > 0) G.tri(c, e, d); else G.tri(c, d, e);
      }
      if (i % 2) bulb(G, [q + k * step * 0.1, cable(q) - 0.09, 0.02]);
    }
  }
}

function bulb(G, [x, y, z]) {
  G.pen(M.LAMP, HEX.lamp, { thin: 0.045 });
  const r = 0.045, N = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
  const [up, ...P] = N.map((n) => G.v([x + n[0] * r, y + n[1] * r * 1.3, z + n[2] * r], n)), down = P.pop();
  P.forEach((a, i) => { const c = P[(i + 1) % 4]; G.tri(up, c, a); G.tri(down, a, c); });
}

// Printed cloth between two spars, front and back: from below the run you see it through the cloth.
function banner(G, b, foot, head, pic, ink, low) {
  for (const back of [0, 1]) {
    G.grid(low ? 9 : 21, low ? 3 : 7, (u, v) => {
      const x = lerp(-b, b, back ? 1 - u : u), loose = 0.6 * sqrt(max(sin(PI * u) * sin(PI * v), 0));
      G.pen(M.CLOTH, HEX.spruce, { ink, flex: loose });
      return [x, lerp(foot, head, v), 0, pic.x + (x + b) / (2 * b) * pic.w, pic.y + (1 - v) * pic.h, 1, back];
    }, { flat: [0, 0, back ? -1 : 1] });
  }
  G.pen(M.LOG, HEX.log);
  for (const [y, r] of [[head + 0.10, 0.10], [foot - 0.09, 0.085]]) G.pole([[-b - 0.35, y, 0], [b + 0.35, y, 0]], r, low ? 5 : 9);
  G.drift([-b - 0.34, head + 0.185, 0], [b + 0.34, head + 0.185, 0], 0.21, 0.13, low ? 8 : 26, b);
  G.close(() => { // rope through eyelets, zigzag round the spars
    G.pen(M.PAINT, HEX.rope, { par: 0.9, thin: 0.011 });
    const m = round(b * 2 / 0.40), z = 0.092;
    for (const [y, r] of [[head, 0.10], [foot, -0.09]]) {
      for (let i = 0; i < m; i++) {
        const at = (q) => lerp(-b, b, (i + q) / m), d = y - Math.sign(r) * 0.04;
        G.pole([[at(0.1), d, 0.012], [at(0.42), y + r, z], [at(0.58), y + r * 1.9, 0.02], [at(0.9), y + r, z], [at(1.1), d, 0.012]], 0.011, 3, { ends: false });
      }
    }
  });
}

// Lamps on swan necks over a sign from -b to b. Returns where they are and where they look, for shine().
function lampRow(G, b, foot, head) {
  const n = round(b * 2 / 3.2), y = head + 0.42, z = 1, row = Array.from({ length: n }, (_, i) => lerp(-b, b, (i + 0.5) / n));
  G.close(() => {
    for (const x of row) {
      G.pen(M.PAINT, HEX.iron, { par: 0.4, thin: 0.018 });
      G.pole([[x, head + 0.16, 0.06], [x, y + 0.26, 0.20], [x, y + 0.46, 0.55], [x, y + 0.40, 0.88], [x, y + 0.18, z]], 0.018, 5, { ends: false });
      G.pen(M.PAINT, HEX.moss, { par: 0.35 });
      G.pole([[x, y + 0.20, z + 0.01], [x, y + 0.13, z], [x, y, z - 0.03]], [0.06, 0.21], 12, { ends: false });
      G.pen(M.LAMP, HEX.lamp);
      G.pole([[x, y + 0.05, z - 0.02], [x, y + 0.015, z - 0.03]], 0.12, 9);
    }
  });
  return row.map((x) => [G.world([x, y, z]), G.world([x, foot + 0.7, 0])]);
}

// From afar only its light and its roof are there.
function lantern(G, [x, y, z]) {
  G.pen(M.PAINT, HEX.iron, { par: 0.45 });
  G.pole([[x, y + 0.17, z], [x, y + 0.33, z]], [0.19, 0.03], 6, { ends: false });
  G.pen(M.LAMP, HEX.lamp);
  G.pole([[x, y - 0.15, z], [x, y + 0.17, z]], 0.09, 6, { ends: false });
  G.close(() => {
    G.pen(M.PAINT, HEX.iron, { par: 0.45 });
    G.block([x, y + 0.36, z * 0.55], [0.05, 0.05, z], 0.008);
    G.block([x, y - 0.17, z], [0.24, 0.035, 0.24], 0.01);
    for (const a of [-1, 1]) for (const b of [-1, 1]) G.block([x + a * 0.095, y, z + b * 0.095], [0.02, 0.32, 0.02], 0.003);
    G.drift([x - 0.12, y + 0.24, z], [x + 0.12, y + 0.24, z], 0.27, 0.12, 4, x);
  });
}

// A swallowtail at the top of a tower. It streams the way the wind blows in every gust (see gust() below).
function streamer(G, [x, y, z], p, ink, low) {
  const long = 1.95, tall = 1.15, notch = 0.34, c = cos(G.yaw), s = sin(G.yaw);
  const w = [0.82 * c - 0.57 * s, 0.82 * s + 0.57 * c], n = [-w[1], 0, w[0]];
  for (const back of [0, 1]) {
    G.grid(low ? 4 : 11, 5, (u, v) => {
      const q = back ? 1 - u : u, l = q * (long - notch * (1 - abs(2 * v - 1)));
      G.pen(M.PENNANT, HEX.snow, { ink, flex: q });
      return [x + w[0] * (0.15 + l), y - tall * (1 - v), z + w[1] * (0.15 + l), p.x + l / long * p.w, p.y + (1 - v) * p.h, 1, back];
    }, { flat: back ? n.map((k) => -k) : n });
  }
}

// Where the run splits: a mast between the two ways, with a long arrow over each of them.
function fork(G, pictures, low) {
  const { long, tall, under, tip } = FORK, g = G.snow(0, 0), h = tall / 2, edge = h - 0.1, a = 0.30, sky = (p) => above(G, p);
  let snow = g;
  for (const x of [-long, -long / 2, long / 2, long]) snow = max(snow, G.snow(x, 0));
  const foot = snow + under, mid = foot + h, top = foot + tall + 1.9, lamps = [];
  G.pen(M.LOG, HEX.log);
  G.pole([[0, g - 0.7, -0.2], [0, g + 2.4, -0.2], [0, top, -0.2]], [0.25, 0.17], low ? 7 : 12, { sky });
  G.turn([0, 0, -0.2], 0, () => pad(G, 0, g, HEX.yellow, low));
  G.drift([-0.15, top - 0.02, -0.2], [0.15, top - 0.02, -0.2], 0.33, 0.20, 3, 1);
  G.bank(0, -0.2, 0.36, 0.36, 0.34, 0.8, low ? 9 : 16);
  [-1, 1].forEach((k, i) => G.turn([0, mid, 0.06], k * 0.13, () => { // each swept back the way it points
    const P = [[a, -h], [long - tip, -h], [long, 0], [long - tip, h], [a, h]].map(([x, y]) => [k * x, y]), p = pictures[i];
    G.pen(M.SHEET, HEX.yellow, { par: 0.42 });
    G.board(k > 0 ? P : P.reverse(), 0.03, 0.045, onto(p, k > 0 ? a : -long, -h, k > 0 ? long : -a, h));
    G.pen(M.LOG, HEX.log);
    for (const y of [-edge, edge]) G.pole([[-k * 0.25, y, -0.11], [k * (long - tip), y, -0.11]], [0.085, 0.07], low ? 5 : 8);
    G.drift([k * (a + 0.02), h - 0.005, 0], [k * (long - tip + 0.05), h - 0.005, 0], 0.16, 0.11, low ? 6 : 16, k);
    G.pen(M.PAINT, HEX.iron, { par: 0.5, thin: 0.012 }); // stays from the top of the mast
    for (const x of [long * 0.42, long * 0.78]) G.pole([[k * x, edge, -0.11], [0, top - mid - 0.35, -0.24]], 0.012, 3, { ends: false });
    G.close(() => {
      G.pen(M.PAINT, HEX.zinc, { par: 0.4 });
      for (const x of [0.7, 2.7, 4.7]) for (const y of [-edge, edge]) G.pole([[k * x, y, 0.028], [k * x, y, 0.046]], 0.035, 6);
    });
    G.turn([k * (long - tip + a) / 2, 0, 0], 0, () => lamps.push(...lampRow(G, (long - tip - a) / 2, -h, h)));
  }));
  G.pool(long - tip, foot, foot + tall, 0, HEX.yellow);
  return lamps;
}

// ==== beside the run ============================================================================================
// Where a picture lies on a board from x0, y0 to x1, y1.
const onto = (p, x0, y0, x1, y1) => (x, y) => [p.x + (x - x0) / (x1 - x0) * p.w, p.y + (y1 - y) / (y1 - y0) * p.h];

// Snow on the tip of a diamond: a cap over the corner that runs out down both edges.
function cap(G, x, y, z, half, high) {
  const S = [[-1, 0], [-0.9, 0.45], [-0.45, 0.92], [0.1, 1], [0.6, 0.8], [1, 0]];
  G.pen(M.SNOW, HEX.snow);
  G.grid(11, S.length, (u, v) => {
    const t = 2 * u - 1, [o, h] = S[round(v * (S.length - 1))], e = sqrt(max(1 - t * t, 0)), q = o * 0.085 * (0.3 + 0.7 * e);
    const up = h * e * high * (1 + 0.15 * sin(t * 5 + x)) - (abs(o) === 1 ? 0.03 : 0);
    return [x + t * half, y - abs(t) * half + up, z - q, 0, 0, 0.6 + 0.4 * h];
  });
}

// A yellow diamond before a jump, a drop, a rail or the gap.
function jumpBoard(G, s, picture, word, low) {
  const r = 1.28, y = 3.06, g = G.snow(0, 0), [w, h, b] = [0.70, 0.21, 1.34];
  G.pen(M.LOG, HEX.pine);
  G.pole([[0, g - 0.6, -0.10], [0, g + y + 0.45, -0.10]], 0.082, low ? 6 : 10, { sky: (p) => above(G, p) });
  G.pen(M.SHEET, HEX.yellow, { par: 0.42 });
  G.board([[0, g + y - r], [r, g + y], [0, g + y + r], [-r, g + y]], 0.02, 0.03, onto(picture, -r, g + y - r, r, g + y + r));
  G.board([[-w, g + b - h], [w, g + b - h], [w, g + b + h], [-w, g + b + h]], 0.02, 0.03, onto(word, -w, g + b - h, w, g + b + h));
  G.drift([-w, g + b + h - 0.005, 0], [w, g + b + h - 0.005, 0], 0.13, 0.075, 7, s.x);
  cap(G, 0, g + y + r, 0.005, 0.36, 0.13);
  G.bank(0, -0.10, 0.085, 0.085, 0.25, 0.55, low ? 8 : 12);
  G.close(() => {
    G.pen(M.PAINT, HEX.zinc, { par: 0.4 });
    for (const q of [y + 0.76, y - 0.76, b]) G.pole([[0, g + q, 0.018], [0, g + q, 0.034]], 0.03, 6);
    G.pen(M.LOG, HEX.pine);
    for (const q of [y + 0.5, y - 0.5]) G.block([0, g + q, -0.032], [1.42, 0.10, 0.045], 0.006);
  });
}

// ==== shaders =================================================================================================
const LAMPLIGHT = 'vec3(1.0,0.70,0.40)';

// Where a vertex really is. Three kilometres from the origin floats are only good to a millimetre or so, and every vertex would
// round its own way, so the picture is projected from the eye, where they all round alike.
const PLACE_GLSL = `
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aNrm; // w: how thin the part is, 0 if that does not matter
layout(location=2) in vec4 aCol; // w: how much sky it sees
layout(location=3) in vec4 aMat; // material; its parameter; light from the lamps of the sign; ink and looseness
layout(location=4) in vec2 aUV;
vec4 clip(vec3 p){ return uViewProj*vec4(p-uCam.xyz,0.0)+uViewProj*vec4(uCam.xyz,1.0); }
// The gusts that lean on the trees (forest.js) also fill the cloth.
float gust(vec2 p){
  float t=uCam.w, a=0.5+0.5*sin(dot(p,vec2(0.031,0.023))-t*0.62);
  return a*a*(0.65+0.35*sin(dot(p,vec2(-0.011,0.017))+t*0.21));
}
// The air a rider drags along behind him.
float wake(vec3 p){
  vec3 d=p-uRider.xyz; float back=max(d.z,0.0);
  return smoothstep(-1.5,1.0,d.z)*exp(-back/9.0-d.x*d.x/6.0)*min(uRider.w/20.0,1.2);
}
#ifdef INST
layout(location=5) in vec4 iA; // foot of the inner pole; how big it is drawn
layout(location=6) in vec4 iB; // way from the inner to the outer pole; how much higher that one stands; 0 red, 1 blue, from 2 on a flag
layout(location=7) in vec4 iC; // lean of the inner pole, lean of the outer one
layout(location=8) in vec4 iD; // flash, taken, dull, next
layout(location=9) in vec4 iE; // slope of the snow in x and z; snap of the cloth; a number of its own
// Turn v the way a pole leans that stood upright: toward q, by as many radians as q is long.
vec3 tilt(vec3 v, vec2 q){
  float a=length(q);
  if (a<1e-4) return v;
  vec3 k=vec3(q.y,0.0,-q.x)/a;
  return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.0-cos(a));
}
// How far a panel stands off the line between its poles. s: across, y: up the pole.
float belly(float s, float y, float g){
  float t=uCam.w, e=4.0*s*(1.0-s), q=iE.w*6.3;
  return e*((0.020+0.060*g)*(1.0+0.4*sin(t*1.7+q))+(0.005+0.014*g)*(sin(s*8.0+y*3.0-t*9.0+q)+0.7*sin(s*5.0-y*9.0-t*12.7+q*2.0))
    +iE.z*(0.17*sin(t*31.0+q)+0.09*sin(s*6.3-t*47.0+y*4.0)));
}
void place(out vec3 p, out vec3 n, out float h){
  int id=int(aMat.x+0.5);
  float s=aMat.y/255.0, t=uCam.w, g=min(gust(iA.xz)+wake(iA.xyz)*1.3,1.8);
  vec3 o=vec3(iB.x,0.0,iB.y), f=vec3(-iB.y,0.0,iB.x), up=vec3(0.0,1.0,0.0);
  if (id==${M.PENNANT}) { // streams downwind, and hangs when there is none
    float own=iE.w*6.3, sag=mix(1.1,0.10,smoothstep(0.02,0.55,g)), a=0.45*sin(t*0.9+own)*(1.0-0.5*min(g,1.0));
    vec2 w=vec2(0.82*cos(a)-0.57*sin(a),0.82*sin(a)+0.57*cos(a));
    vec3 d=normalize(vec3(w.x,-sag,w.y)), side=vec3(-w.y,0.0,w.x);
    float amp=0.06+0.10*min(g,1.2), ph=s*7.0-t*(7.0+6.0*min(g,1.0))+own, wave=sin(ph)*amp*s;
    p=tilt(up*aPos.y,iC.xy)+d*s*${FLAG.long}+side*wave; h=p.y;
    n=normalize(side-d*(cos(ph)*7.0*s+sin(ph))*amp/${FLAG.long});
  } else {
    // A pole bends a little on its way over: the tip is ahead of the foot.
    vec3 q=o*aPos.x+f*aPos.z+up*aPos.y, m=o*aNrm.x+up*aNrm.y+f*aNrm.z, a=q, b=q;
    float bend=0.86+0.14*aPos.y;
    if (id==${M.SNOW}) { a.y+=dot(q.xz,iE.xy); b=a; n=normalize(m-vec3(iE.x,0.0,iE.y)*m.y); }
    else { a=tilt(q,iC.xy*bend); b=tilt(q,iC.zw*bend); n=normalize(mix(tilt(m,iC.xy*bend),tilt(m,iC.zw*bend),s)); }
    p=mix(a,b+o*${GATE.wide}+up*iB.z,s); h=aPos.y;
    if (id==${M.CLOTH} && aNrm.z>0.9) {
      float e=0.05, w=belly(s,aPos.y,g);
      vec3 along=normalize(b-a+o*${GATE.wide});
      p+=n*w; n=normalize(n-along*(belly(s+e,aPos.y,g)-w)/(e*${GATE.wide})-up*(belly(s,aPos.y+e,g)-w)/e);
    }
  }
  p=iA.xyz+p*iA.w; h*=iA.w;
}
#else
void place(out vec3 p, out vec3 n, out float h){
  p=aPos; n=aNrm.xyz; h=2.0;
  float flex=floor(aMat.w/8.0)/31.0;
  if (flex<=0.0) return;
  float g=gust(p.xz), t=uCam.w, k=dot(p.xz,vec2(1.0)), way=1.0-2.0*aMat.y/255.0;
  vec3 f=n*way; // front and back of a cloth move together
  if (aMat.x>1.5) { // a flag: waves run along it and grow toward its end
    vec3 along=cross(vec3(0.0,1.0,0.0),f);
    float ph=flex*4.6+k-t*(5.0+5.0*g), ph2=flex*8.0+p.y*2.2-t*(8.0+6.0*g), amp=(0.07+0.15*g)*flex;
    p+=f*amp*(sin(ph)+0.35*sin(ph2)); p.y-=flex*flex*0.42*(1.0-min(g*1.3,1.0));
    n=normalize(f-along*amp*(3.6*cos(ph)+1.6*cos(ph2)))*way;
  } else { // a banner breathes
    float amp=flex*(0.02+0.10*g), a=k*0.9+p.y*0.7-t*2.3, b=k*2.1-p.y*1.1-t*3.7;
    p+=f*amp*(0.55+0.6*sin(a)+0.25*sin(b));
    n=normalize(f-vec3(1.0,0.0,1.0)*amp*(0.54*cos(a)+0.52*cos(b))*0.7)*way;
  }
}
#endif`;

const SIGN_VS = FRAME_GLSL + PLACE_GLSL + `
uniform float uPix; // half a pixel, in metres per metre of distance
out vec3 vP, vN, vH; out vec2 vT; out vec4 vC, vS; flat out vec4 vM;
vec3 linear(vec3 c){ return c*(c*(c*0.305306+0.682171)+0.012523); }
void main(){
  vec3 p, n; float h, r=aNrm.w*0.1, cov=1.0; int id=int(aMat.x+0.5);
  place(p,n,h);
  vC=vec4(linear(aCol.rgb),aCol.a); vS=vec4(0.0); vM=aMat;
#ifdef INST
  if (iB.w<1.5) {
    vec3 c=iB.w<0.5?vec3(0.78,0.020,0.016):vec3(0.001,0.165,0.62); // the warm haze of dawn turns any other blue violet
    c=mix(c*0.55+0.10,c,clamp(iD.w,0.0,1.0)); // the ones further on wait their turn
    c=mix(c,vec3(1.0,0.62,0.02),iD.y); c=mix(c,vec3(0.16,0.17,0.18),iD.z);
    if (id==${M.CLOTH}) { vS=iD; vC.rgb=c; }
    else if (id==${M.CANE}) vC.rgb=mix(vC.rgb,c,0.88*smoothstep(0.30,0.40,aPos.y)); // stained bamboo, bare at the foot
  } else if (id==${M.PENNANT}) vC.rgb=iB.w<2.5?vec3(0.90,0.17,0.013):iB.w<3.5?vec3(0.012,0.30,0.075):vec3(1.0,0.50,0.012);
#endif
  if (r>0.0) { // never thinner than a pixel, but fainter
    float want=distance(p,uCam.xyz)*uPix;
    if (want>r) { p+=n*(want-r); cov=max(r/want,0.25); }
  }
  vP=p; vN=n; vT=aUV; vH=vec3(h,cov,aMat.z/90.0); gl_Position=clip(p);
}`;

const SHADOW_VS = FRAME_GLSL + PLACE_GLSL + `
uniform mat4 uVP; uniform float uTexel;
void main(){
  vec3 p, n; float h, r=aNrm.w*0.1; int id=int(aMat.x+0.5);
  place(p,n,h);
  if (r>0.0) p+=n*max(uTexel*0.8-r,0.0); // a line thinner than the grain of the shadow map would break up into dashes
  // Banked snow is so thin that all it would shade is the ground showing through its rim. Far away poles would throw shadows like beams.
  bool none=id==${M.SNOW} || (r>0.0 && r<uTexel*0.23);
#if defined(INST)
  none=none || (aMat.w>0.5)!=(iB.w>1.5); // a gate and a flag share this mesh: leave out the part that is not meant
#elif defined(SHADOW_FAST)
  none=none || id==${M.PENNANT}; // on the coarse maps of low, bunting would leave a row of steps
#endif
  gl_Position=none?vec4(2.0,2.0,2.0,1.0):uVP*vec4(p,1.0);
}`;

const SIGN_FS = FRAME_GLSL + SHADE_GLSL + `
in vec3 vP, vN, vH; in vec2 vT; in vec4 vC, vS; flat in vec4 vM; out vec4 oC;
uniform sampler2D uAtlas, uCourseM; uniform vec2 uSheet; uniform float uLamps;
vec3 gDx, gDy; vec2 gTx, gTy;
vec4 noise(vec2 k, vec2 o){ return textureGrad(uNoiseTex,vT*k+o,gTx*k,gTy*k); }

// The mountain shadows itself through a baked map, not the cascades. Look up where the shadow of this point would land: if that spot is
// sunlit, so are we. h: metres above the snow. Returns sun past the mountain, sun through the trees, and how much sky the ground sees.
vec3 hillShade(vec2 xz, float h){
  vec3 L=uSunDir.xyz; float c=max(length(L.xz),0.05); xz-=L.xz/c*(h/(L.y/c+0.24));
  return textureLod(uCourseM,vec2(xz.x-(${X0}.0)+0.5,-xz.y-(${D0}.0)+0.5)/vec2(${MAP_W}.0,${MAP_H}.0),0.0).xwy;
}
float sunAt(vec3 p, vec3 n, vec3 hill){ return hill.x*min(sunShadow(p,n),mix(1.0,hill.y,shadowFade(p))); }

// The same relief the open snow has, so that banked snow runs into it without a seam.
vec3 windblown(vec3 n, float dist){
  const vec2 W=vec2(0.857,0.515); const mat2 T=mat2(W.x,-W.y,W.y,W.x);
  vec2 q=T*vP.xz, a=T*gDx.xz, b=T*gDy.xz;
  vec2 d=(textureGrad(uSnowTex,q/11.3+0.4,a/11.3,b/11.3).xy*2.0-1.0)*0.18*exp(-dist/190.0);
  d+=(textureGrad(uSnowTex,q/2.3+0.7,a/2.3,b/2.3).xy*2.0-1.0)*0.13*exp(-dist/30.0);
  d=d.x*W+d.y*vec2(-W.y,W.x);
  return normalize(vec3(n.x+d.x,n.y,n.z+d.y));
}

// The rider's headlamp as tape and printed cloth send it back: to where it came from, so that it hardly fades with distance.
vec3 retro(vec3 N, vec3 V, float gain, float stray){
  if (uLamp.w<=0.0) return vec3(0.0);
  vec3 l=uLamp.xyz-vP; float d2=dot(l,l); l*=inversesqrt(d2);
  float spot=smoothstep(uLampDir.w-0.12,mix(uLampDir.w,1.0,0.6),dot(-l,uLampDir.xyz))+stray;
  float e=uLamp.w*spot*gain*exp(-90.0*(1.0-dot(l,V)))*smoothstep(0.05,0.35,dot(N,l))/(1.0+d2*0.011);
  return vec3(1.0,0.95,0.86)*e/(1.0+e*0.55);
}
// What the lamps of this very sign add. Worked out once for every vertex, see Geo.shine().
vec3 ownLamps(){ return ${LAMPLIGHT}*vH.z*uLamps; }

vec3 opaque(vec3 alb, float rough, float ao, vec3 N, vec3 V, float sh){
  vec3 L=uSunDir.xyz, H=normalize(L+V), R=reflect(-V,N);
  float nl=max(dot(N,L),0.0), nv=max(dot(N,V),0.03), nh=max(dot(N,H),0.0), a=max(rough*rough,0.02), a2=a*a, q=nh*nh*(a2-1.0)+1.0;
  float f=0.04+0.96*pow(1.0-max(dot(V,H),0.0),5.0), fv=0.04+(max(1.0-rough,0.04)-0.04)*pow(1.0-nv,5.0);
  float gloss=min(nl*a2/(q*q)*0.5/max(mix(2.0*nl*nv,nl+nv,a),1e-3),24.0);
  vec3 c=alb*(uSunCol.rgb*nl*sh+ambient(N)*ao)+uSunCol.rgb*sh*gloss*f;
  c+=mix(skyReflect(R),ambient(R),smoothstep(0.12,0.70,rough))*fv*ao;
  return c+alb*(lampLight(vP,N)+ownLamps());
}
// Cloth and thin sheet: lit on the side you look at, and glowing with what falls on the other one. Light that has gone through has more colour.
vec3 thin(vec3 alb, float through, float ao, vec3 N, vec3 V, float sh){
  float nl=dot(N,uSunDir.xyz), sheen=pow(1.0-max(dot(N,V),0.0),4.0)*0.10;
  vec3 deep=alb*mix(vec3(1.0),alb/max(max(alb.r,max(alb.g,alb.b)),1e-3),0.35);
  vec3 front=uSunCol.rgb*max(nl,0.0)*sh+ambient(N)*ao, back=uSunCol.rgb*max(-nl,0.0)*sh+ambient(-N)*ao;
  return alb*(1.0-0.4*through)*front+deep*through*back+ambient(reflect(-V,N))*sheen*ao+alb*(lampLight(vP,N)+ownLamps());
}

void main(){
  gDx=dFdx(vP); gDy=dFdy(vP); gTx=dFdx(vT); gTy=dFdy(vT);
  int id=int(vM.x+0.5);
  vec3 alb=vC.rgb, N=normalize(vN), toCam=uCam.xyz-vP, hill=hillShade(vP.xz,vH.x), print=texture(uAtlas,vT*uSheet).rgb, c;
  float dist=length(toCam), par=vM.y/255.0, cov=vH.y, ao=vC.a*mix(1.0,hill.z*(0.776+0.224*hill.y),exp(-vH.x*0.12));
  vec3 V=toCam/dist;
  vec4 n0=texture(uNoiseTex,vP.xz/2.3+vP.y*0.31), n1=texture(uNoiseTex,vec2(vP.x+vP.z,vP.y)/0.61);

  if (id==${M.SNOW}) {
    // The rim breaks up only where it is thin: through the gaps you see the ground.
    float rim=vT.x>1.5?vT.x-2.0:0.0;
    cov=1.0-smoothstep(0.76,1.0,rim+(n1.r-0.5)*0.16+(ign(gl_FragCoord.xy)-0.5)*0.14);
#ifdef DITHER
    if (cov<ign(gl_FragCoord.yx)) discard;
    cov=1.0;
#endif
    N=windblown(N,dist);
    oC=finish(snowShade(vP,N,V,sunAt(vP,N,hill),ao)+0.9*ownLamps(),cov); return;
  }
  if (id==${M.LAMP}) { oC=finish(alb*(ambient(N)*0.7+uLamps*9.0),cov); return; }

  if (id<=${M.PENNANT}) {
    if (dot(N,V)<0.0) N=-N;
    bool board=id==${M.SHEET};
    float through=board?par:id==${M.PENNANT}?0.40:0.32, tape=0.0;
    // Magnified, the picture is cut out again at half strength, about a pixel wide.
    vec2 px=max(abs(gTx),abs(gTy));
    vec3 m=clamp((print-0.5)*clamp(1.0/max(max(px.x,px.y),0.125),1.0,8.0)+0.5,0.0,1.0);
    // Look for the sun past the thickness of a board, or it lies in its own shadow.
    vec3 sunny=dot(N,uSunDir.xyz)<0.0?-N:N;
    float sh=sunAt(vP+sunny*(board?0.07:0.0),sunny,hill);
    vec4 w=noise(vec2(0.0021,0.0034),vec2(0.3)), w2=noise(vec2(0.0083,0.0035),vec2(0.7));
    if (!board) { // creases
      vec3 up=vec3(0.0,1.0,0.0);
      N=normalize(N+(cross(N,up)*((w.r-0.5)*1.3+(w2.g-0.5)*0.5)+up*(w.g-0.5)*0.9)*exp(-dist/45.0));
    }
#ifdef INST
    m.r*=mix(1.0,0.25,smoothstep(28.0,75.0,dist)); // from afar the point is only a pale smear in the colour
    float twice=id==${M.CLOTH}?m.b:0.0;
    through*=1.0+0.30*vS.w-0.45*twice; alb*=(1.0+0.28*vS.w)*(1.0-0.18*twice); // the dye of race cloth glows
#endif
    alb=mix(alb,vec3(0.90,0.93,0.96),m.r*(1.0-0.55*vS.z));
#ifdef INST
    tape=m.g; alb=mix(alb,vec3(0.50,0.52,0.55),tape);
#else
    float ink=mod(vM.w,8.0);
    vec3 dark=ink<0.5?vec3(0.0035,0.0150,0.0110):ink<1.5?vec3(0.017,0.290,0.068):ink<2.5?vec3(0.014,0.133,0.418):vec3(0.871,0.174,0.014);
    alb=mix(mix(alb,vec3(1.0,0.54,0.012),m.g),dark,m.b);
#endif
    alb*=0.93+0.14*n1.g;
    c=thin(alb,through*(1.0-0.5*tape),ao,N,V,sh);
    c+=alb*vS.w*uMood.x*0.10+mix(alb,vec3(1.0,0.72,0.25),0.4)*vS.x*2.6; // the next gate, and the flash of the one just taken
    c+=retro(N,V,(board?16.0:10.0+16.0*vS.w)*(1.0-0.8*vS.z)+60.0*tape,0.35*vS.w)*alb;
    oC=finish(c,1.0); return;
  }

  float rough=0.75, near=exp(-dist/38.0);
  if (id==${M.CANE}) { // bamboo: a dark ring at every joint, and a pale one below it
    float k=fract(vT.x/0.29+0.3), node=smoothstep(0.045,0.0,min(k,1.0-k));
    vec4 g=noise(vec2(0.7,14.0),vec2(0.2));
    alb*=(0.80+0.4*g.r)*(1.0-0.55*node)*(1.0+0.25*smoothstep(0.05,0.12,k)*smoothstep(0.25,0.12,k)); rough=0.42;
  } else if (id==${M.LOG} && vT.y>90.0) { // end grain
    float r=vT.x/0.011+(n1.r-0.5)*2.0;
    alb*=1.15*(0.72+0.28*smoothstep(0.1,0.6,abs(fract(r)-0.5)*2.0));
  } else if (id==${M.LOG}) { // grain, cracks, and bleached by the weather here and there
    vec4 g=noise(vec2(0.31,3.9),vec2(0.1)), g2=noise(vec2(1.3,27.0),vec2(0.6));
    float crack=smoothstep(0.62,0.80,noise(vec2(0.17,6.3),vec2(0.4)).b)*near;
    alb*=(0.62+0.72*g.r)*(1.0-0.35*smoothstep(0.55,0.85,g2.b)*near)*(1.0-0.6*crack);
    alb=mix(alb,dot(alb,vec3(0.33))*vec3(1.12,1.08,1.04)+0.02,smoothstep(0.42,0.72,n0.r)*0.5);
    N=normalize(N+cross(N,normalize(gDx))*(g2.r-0.5)*0.25*near); rough=0.70;
  } else rough=clamp(par+(n1.r-0.5)*0.15,0.08,1.0);
  float lie=cov<0.999?0.0:smoothstep(0.62,0.80,N.y*0.92+(n0.r-0.5)*0.50+(n1.r-0.5)*0.22); // snow lies on top of whatever is thick enough
#ifdef DITHER
  if (cov<0.95 && cov<ign(gl_FragCoord.xy)) discard;
#endif
  float sh=sunAt(vP,N,hill);
  c=opaque(alb,rough,ao,N,V,sh);
  if (lie>0.004) c=mix(c,snowShade(vP,windblown(N,dist),V,sh,ao),lie);
  oC=finish(c,cov);
}`;

// The lamps of a sign light the snow below it, and whoever rides through. Added over the finished picture like the lamps of the park
// (props.js), but the row over a sign counts as one line of light, so that a sign costs one look at each pixel and not one per lamp.
const POOL_VS = FRAME_GLSL + `
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aBox; layout(location=2) in vec4 aTint; layout(location=3) in vec4 aFoot; // see Geo.pool()
uniform float uPower; flat out vec4 vPos, vBox, vTint, vFoot; flat out float vOn;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.0-1.0;
  vec3 d=aPos.xyz-uCam.xyz; float l=length(d), R=aTint.w;
  vPos=vec4(d,aPos.w); vBox=aBox; vTint=aTint; vFoot=aFoot; vOn=uPower*smoothstep(560.0,340.0,l)*exp(-uFog.w*max(l-uFog.y,0.0));
  if (vOn<=0.002) { gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  if (l<R*1.2) { gl_Position=vec4(q,0.0,1.0); return; } // inside it, or nearly: it may be anywhere in the picture
  vec3 f=d/l, r=normalize(cross(f,vec3(0.0,1.0,0.0))+vec3(1e-5,0.0,0.0)), u=cross(r,f);
  gl_Position=uViewProj*vec4(aPos.xyz+(r*q.x+u*q.y)*R/sqrt(1.0-R*R/(l*l)),1.0);
}`;
const POOL_FS = FRAME_GLSL + DEPTH_GLSL + `
flat in vec4 vPos, vBox, vTint, vFoot; flat in float vOn; out vec4 o; uniform sampler2D uDepth, uScene;
vec3 at(vec2 uv){ return viewRay(uv)*linZ(textureLod(uDepth,uv,0.0).r); } // from the eye
vec3 scene(vec2 uv){ vec3 s=textureLod(uScene,uv,0.0).rgb; return s/max(1.0-max(s.r,max(s.g,s.b)),0.0025); }
vec3 along(vec3 l, vec3 m, vec3 r){ vec3 a=r-m, b=m-l; return dot(a,a)<dot(b,b)?a:b; } // the shorter step stays on one surface
void main(){
  vec2 uv=gl_FragCoord.xy*uRes.zw, e=uRes.zw;
  vec3 p=at(uv), w=p-vPos.xyz, N; float R=vTint.w, len=length(p), far=length(w)/R;
#ifdef SHADOW_FAST
  N=cross(dFdx(p),dFdy(p));
#endif
  if (far>=1.0) discard;
#ifndef SHADOW_FAST
  N=cross(along(at(uv-vec2(e.x,0.0)),p,at(uv+vec2(e.x,0.0))),along(at(uv-vec2(0.0,e.y)),p,at(uv+vec2(0.0,e.y))));
#endif
  N=normalize(N); N*=-sign(dot(N,p));
  N=normalize(mix(N,vec3(0.0,1.0,0.0),0.7*smoothstep(0.15,0.7,N.y))); // the ground mostly faces up
  // Into the frame of the sign: x to the reader's right, z toward him.
  float c=cos(vPos.w), s=sin(vPos.w), b=vBox.x, foot=vBox.y, head=vBox.z, y=head+0.42;
  mat3 F=mat3(c,0.0,s, 0.0,1.0,0.0, -s,0.0,c); vec3 q=F*w, n=F*N;
  // The row of lamps, summed up from one end to the other. They look down and a little toward the cloth.
  vec2 a=vec2(y-q.y,1.0-q.z), aim=normalize(vec2(foot+0.7-y,-1.0));
  float r2=dot(a,a)+0.4, x0=-b-q.x, x1=b-q.x;
  float row=max(dot(n.yz,a),0.0)/r2*(x1/sqrt(r2+x1*x1)-x0/sqrt(r2+x0*x0))*smoothstep(0.15,0.60,dot(-a,aim)/sqrt(r2));
  // Behind the sign there is only what its cloth lets through. pass: how high the light came by.
  float pass=mix(y,q.y,1.0/max(1.0-q.z,1.0));
  float shade=smoothstep(foot-0.7,foot+0.9,pass)*smoothstep(0.0,-0.3,q.z)*(1.0-smoothstep(b*0.85,b*1.35,abs(q.x)));
  row*=1.0-smoothstep(foot-0.5,foot-0.1,q.y)*smoothstep(0.7,0.4,abs(q.z)); // the sign itself is lit already
  vec3 E=mix(vec3(1.0),vTint.rgb*0.30+0.05,shade)*row*10.0;
  if (vBox.w>0.0) { // the lantern on the nearer tower
    float k=q.x<0.0?-1.0:1.0; vec3 l=vec3(k*vBox.w,(k<0.0?vFoot.x:vFoot.y)+3.1,0.72)-q; float d2=dot(l,l);
    E+=max(dot(n,l)/sqrt(d2)*0.85+0.15,0.0)*9.0/(2.4+d2)*smoothstep(81.0,16.0,d2);
  }
  // How bright a thing already is under the open sky says how much light it gives back.
  vec3 t=scene(uv), alb=clamp(t/((uSH[0]+uSH[1]-uSH[6]-uSH[8]).rgb*uSunCol.w),0.02,0.90);
#ifdef FINE
  // Moonlit snow is past the white of that scale and would come out flat: put its own fine shading back.
  vec2 g=e*1.5; float round4=dot(scene(uv+g)+scene(uv-g)+scene(uv+vec2(g.x,-g.y))+scene(uv+vec2(-g.x,g.y)),vec3(0.25));
  alb*=clamp(mix(1.0,dot(t,vec3(1.0))/max(round4,1e-4),1.5*smoothstep(90.0,30.0,len)),0.6,1.25);
#endif
  o=vec4(${LAMPLIGHT}*E*alb*vOn*(1.0-far*far*far*far)*uSunCol.w*exp(-len*0.0011),0.0);
}`;

// ==== the class ===============================================================================================
// How far off things are drawn: gates in full, the small parts of signs, and signs at all.
const NEAR = { high: 42, medium: 34, low: 18 }, FINE = { high: 75, medium: 60, low: 0 }, REACH = { high: 800, medium: 600, low: 450 };
const FAR = 520;             // gates and flags beyond that are left out
const STIFF = 85, DAMP = 5;  // the spring in the foot of a pole
const FLAT = 1.46;           // how far it can go over, in radians
const INST = 20;             // floats of an instance, see PLACE_GLSL

// The typeface comes over the net and may be late: letter everything again when it is here. Asked for by name, because Safari does not tell
// by itself, and only once: whoever waits stays in memory, and there are new signs after every change of quality.
let latest = null, asked = null, cuts = 0;
async function typeface() {
  const link = document.querySelector('link[href*="Anybody"]');
  if (link && !link.sheet) await new Promise((r) => link.addEventListener('load', r, { once: true }));
  if ((await document.fonts.load('800 50px Anybody')).length) { cuts++; latest.letter(); }
}

// One shape, drawn in many places at once.
class Flock {
  constructor(G, most) {
    this.buf = new DynBuffer(most * INST * 4); this.data = new Float32Array(most * INST); this.n = 0; this.most = most;
    this.mesh = G.mesh([5, 6, 7, 8, 9].map((loc, i) => ({ loc, size: 4, buffer: this.buf.b, stride: INST * 4, offset: i * 16, div: 1 })));
  }
  upload() { if (this.n) this.buf.upload(this.data, this.n * INST); }
}

export class Signs {
  constructor({ quality = 'high' } = {}) {
    const low = quality === 'low', D = { SHADOW_FAST: low, DITHER: low || caps.maxSamples < 2 }, I = { ...D, INST: true };
    this.quality = quality; this.low = low; this.gear = 'board'; latest = this;
    this.p = {
      solid: new Program('signs', SIGN_VS, SIGN_FS, D), inst: new Program('signs-moving', SIGN_VS, SIGN_FS, I),
      solidS: new Program('signs-shadow', SHADOW_VS, SHADOW_FS, D), instS: new Program('signs-moving-shadow', SHADOW_VS, SHADOW_FS, I),
      pool: new Program('signs-light', POOL_VS, POOL_FS, { ...D, FINE: quality === 'high' }),
    };
    this.set = {}; this.setS = {}; this.setL = {}; // uniforms: for the picture, its shadows, and the light on the snow
    this.stats = { calls: 0, tris: 0 };            // of this frame, for dev/signs.html
    this.sheet = [1 / WIDE, 1 / WIDE]; this.count = 0;
  }

  bake() {
    const P = PICTURE, { low } = this, pics = this.pics = { gate: P.gate() };
    for (const id in LESSONS) pics['lesson ' + id] = P.lesson(id);
    for (const id in WARNINGS) { pics['warn ' + id] = P.warning(id); pics['word ' + id] = P.word(id); }
    for (const code in CODES) pics['flag ' + code] = P.flag(code);
    this.deep = shelve(Object.values(pics));
    const near = gatePanel(new Geo(), pics.gate, true, low), far = gatePanel(new Geo(), pics.gate, false);
    this.flocks = [new Flock(near, 40), new Flock(far, 400), new Flock(flag(new Geo(), !low), 80)];
    // All of them throw the shadow of a simple one, so that nothing jumps where the detailed gates take over.
    this.shade = new Flock(flag(gatePanel(new Geo(), pics.gate, false), false), 480);
    asked ||= typeface().catch(() => {});
  }

  setWorld(world) { atOnce(this.raising(world)); }
  *raising(world) { // in slices: see slices.js
    this.free(); this.world = world;
    const T = world.terrainAt, signs = [...(world.signs || [])].sort((a, b) => b.z - a.z), pics = yield* this.paint(signs), G = new Geo(T);
    for (const s of signs) {
      if (s.kind === 'flag') continue;
      G.o = [s.x, s.y, s.z]; G.yaw = s.yaw || 0;
      yield* G.thing(this.putUp(G, s, pics));
      yield;
    }
    this.solid = G.n ? G.mesh() : null; this.pools = poolMesh(G.pools); yield;
    this.plant(world.gates || [], signs.filter((s) => s.kind === 'flag'), T);
    this.reset();
  }

  // The names on arches and forks differ from mountain to mountain. Returns all pictures by their names.
  *paint(signs) {
    const pics = { ...this.pics }, extra = [], down = this.deep;
    const add = (key, picture) => { if (!pics[key]) extra.push(pics[key] = picture); };
    for (const s of signs) {
      if (s.kind === 'arch') add(archKey(s), PICTURE.name(s.zone, round(128 * bannerWidth(s.w) / ARCH.tall)));
      if (s.kind === 'fork') { add('left ' + s.left, PICTURE.pointer(s.left, -1)); add('right ' + s.right, PICTURE.pointer(s.right, 1)); }
    }
    this.high = min(ceil((down + shelve(extra)) / 256) * 256, 4096);
    for (const p of extra) p.y += down;
    this.sheet[1] = 1 / this.high; this.all = Object.values(pics);
    yield* this.lettering();
    return pics;
  }
  // The figure on the lesson boards rides what the player rides. Only mountains that have such boards need new pictures for that.
  wear(gear) {
    if (gear === this.gear) return; this.gear = gear;
    if (this.world?.signs?.some((s) => s.kind === 'lesson')) this.letter();
  }
  letter() { return atOnce(this.lettering()); }
  *lettering() {
    if (!this.world) return null; this.cut = cuts;
    const k = this.low ? 0.5 : 1, w = WIDE * k, h = this.high * k, o = { w, h, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, mips: true, aniso: true };
    if (this.like?.t) { // beside a mountain that stands: the graphics card copies what is on both, and only the names are painted
      const e = APART / 2, atlas = this.atlas = new Tex({ ...o, mips: false }); atlas.copy(this.like, ceil(this.deep * k)); yield;
      for (const p of this.all) if (p.y > this.deep) {
        const x = floor((p.x - e) * k), y = floor((p.y - e) * k), sheet = blank(ceil((p.x + p.w + e) * k) - x, ceil((p.y + p.h + e) * k) - y, this.gear);
        sheet.at(p.x * k - x, p.y * k - y, k, () => p.draw(sheet, p.w, p.h)); yield; atlas.put(x, y, sheet.g.canvas); yield;
      }
      atlas.shrink(); yield; return null;
    }
    const sheet = blank(w, h, this.gear);
    for (const p of this.all) { sheet.at(p.x * k, p.y * k, k, () => p.draw(sheet, p.w, p.h)); yield; }
    this.atlas?.free();
    this.atlas = new Tex({ ...o, data: sheet.g.canvas });
    return sheet.g.canvas; // to look at in dev/signs.html
  }

  *putUp(G, s, pics) {
    const first = G.n, lamps = yield* this.build(G, s, pics);
    yield; if (lamps) G.shine(lamps, first, G.n);
  }
  // Returns the lamps of the sign, if it has any.
  *build(G, s, pics) {
    const { low } = this;
    if (s.kind === 'arch') {
      const code = codeOf(s.zone), [, , ink, hex] = CODES[code], wide = bannerWidth(s.w);
      return yield* gateway(G, { ...ARCH, w: s.w, wide, picture: pics[archKey(s)], ink, flag: pics['flag ' + code], flagInk: ink, hex }, low);
    }
    if (s.kind === 'lesson') {
      const picture = pics['lesson ' + s.id], flag = pics['flag green'];
      return yield* gateway(G, { ...LESSON, w: s.w || LESSON.w, picture, ink: 0, flag, flagInk: 1, hex: HEX.yellow }, low);
    }
    if (s.kind === 'fork') return fork(G, [pics['left ' + s.left], pics['right ' + s.right]], low);
    if (s.kind === 'jump') jumpBoard(G, s, pics['warn ' + s.what], pics['word ' + s.what], low);
  }

  // Work out once where every panel and flag stands. Poles: inner and outer one of every panel, then the flags.
  plant(gates, flags, T) {
    const n = gates.length, poles = n * 4 + flags.length, e = 0.4;
    this.gates = gates; this.nGates = n; this.count = n * 2 + flags.length;
    this.foot = new Float32Array(this.count * 8); // place; way to the outer pole; how much higher that stands, or what flag it is; slope
    this.poles = new Float32Array(poles * 2);     // x and z
    this.lean = new Float32Array(poles * 2);      // toward x and z, in radians
    this.swing = new Float32Array(poles * 2);     // how fast that changes
    this.state = new Float32Array(n * 5);         // flash, taken, dull, next, snap
    this.mark = new Uint8Array(n);                // 0 untouched, 1 ridden, 2 missed
    this.index = new Map(gates.map((g, i) => [g.run * 1000 + g.i, i]));
    const slope = (x, z) => [(T(x + e, z) - T(x - e, z)) / (2 * e), (T(x, z + e) - T(x, z - e)) / (2 * e)];
    gates.forEach((g, i) => [-1, 1].forEach((k, j) => {
      const nx = g.nx * k, nz = g.nz * k, x = g.x + nx * g.w / 2, z = g.z + nz * g.w / 2, x1 = x + nx * GATE.wide, z1 = z + nz * GATE.wide, y = T(x, z);
      this.foot.set([x, y, z, nx, nz, T(x1, z1) - y, ...slope(x, z)], (i * 2 + j) * 8);
      this.poles.set([x, z, x1, z1], (i * 2 + j) * 4);
    }));
    flags.forEach(({ x, z, tone = 0 }, i) => {
      this.foot.set([x, T(x, z), z, 1, 0, 2 + tone, ...slope(x, z)], (n * 2 + i) * 8);
      this.poles.set([x, z], (n * 4 + i) * 2);
    });
  }

  connect(bus) {
    const gate = (name, fn) => bus.on(name, (e) => { const i = this.index?.get(e.run * 1000 + e.i); if (i !== undefined) fn(i); });
    const off = [gate('gate', (i) => this.through(i)), gate('gateMiss', (i) => { this.mark[i] = 2; }), bus.on('start', () => this.reset())];
    return () => off.forEach((f) => f());
  }
  through(i) {
    const { state, swing } = this, l = hypot(this.vx, this.vz) || 1;
    this.mark[i] = state[i * 5] = state[i * 5 + 1] = state[i * 5 + 4] = 1;
    for (let p = i * 4; p < i * 4 + 4; p++) { swing[p * 2] += this.vx / l * 1.6; swing[p * 2 + 1] += this.vz / l * 1.6; }
  }
  reset() {
    this.vx = 0; this.vz = -1; this.px = this.pz = null;
    if (this.count) for (const a of [this.lean, this.swing, this.state, this.mark]) a.fill(0);
  }

  update(R, dt) {
    if (!this.count) return;
    this.sway(R, min(dt, 0.05)); this.fade(R, min(dt, 0.05));
  }
  // Every pole is a spring, and the two of a panel pull on each other. The rider knocks over what he brushes on his way here.
  sway(R, dt) {
    const { lean, swing, poles } = this, x = R.pos[0], z = R.pos[2], x0 = this.px ?? x, z0 = this.pz ?? z, sx = x - x0, sz = z - z0, s2 = sx * sx + sz * sz;
    this.px = x; this.pz = z; this.vx = R.vel[0]; this.vz = R.vel[2];
    const speed = hypot(this.vx, this.vz), low = (R.height ?? 0) < 1.6 && s2 < 100 && speed > 2, k = min(6 + speed * 0.8, 26);
    for (let p = 0; p < poles.length / 2; p++) {
      const o = p * 2, dx = poles[o] - x0, dz = poles[o + 1] - z0, q = p < this.nGates * 4 ? o ^ 2 : o; // q: the other pole of the panel
      if (low && abs(dx) < 6 && abs(dz) < 6) {
        const t = s2 > 1e-6 ? clamp((dx * sx + dz * sz) / s2, 0, 1) : 0, a = dx - sx * t, b = dz - sz * t, side = hypot(a, b) + 1e-3;
        if (side < 0.45) { swing[o] = (this.vx / speed + a / side * 0.4) * k; swing[o + 1] = (this.vz / speed + b / side * 0.4) * k; }
      }
      if (!(lean[o] || lean[o + 1] || swing[o] || swing[o + 1] || lean[q] || lean[q + 1])) continue;
      for (let c = 0; c < 2; c++) swing[o + c] += ((lean[q + c] - lean[o + c]) * 45 - lean[o + c] * STIFF - swing[o + c] * DAMP) * dt;
      lean[o] += swing[o] * dt; lean[o + 1] += swing[o + 1] * dt;
      const l = hypot(lean[o], lean[o + 1]), over = FLAT / l;
      if (l > FLAT) { lean[o] *= over; lean[o + 1] *= over; swing[o] *= -0.2; swing[o + 1] *= -0.2; } // slaps on the snow
      if (l < 1e-3 && hypot(swing[o], swing[o + 1]) < 1e-2) lean[o] = lean[o + 1] = swing[o] = swing[o + 1] = 0;
    }
  }
  // What the cloth shows. Every string has a gate to take next: where the run splits there are two of them, until one is behind.
  fade(R, dt) {
    const { state, mark, gates, nGates } = this;
    let first = 1e9, run = -1;
    for (let i = 0; i < nGates; i++) if (!mark[i] && gates[i].d > R.d) first = min(first, gates[i].d);
    for (let i = 0; i < nGates; i++) {
      const g = gates[i], o = i * 5, m = mark[i], next = !m && g.d > R.d && g.run !== run;
      if (next) run = g.run;
      state[o] *= Math.exp(-dt * 4.5); state[o + 4] *= Math.exp(-dt * 2.6);
      state[o + 1] = damp(state[o + 1], m === 1 ? 1 : 0, 14, dt);
      state[o + 2] = damp(state[o + 2], m === 2 ? 1 : 0, 5, dt);
      state[o + 3] = damp(state[o + 3], next && g.d < first + 30 ? 1 : 0, 7, dt);
    }
  }

  prepare(view) {
    if (this.view !== view && !view.clouds.includes(this)) view.clouds.unshift(this); // for the light on the snow
    this.view = view; this.stats.calls = this.stats.tris = 0;
    if (!this.count) return;
    const { foot, lean, state, nGates, flocks, shade } = this, eye = view.cam.pos, near = NEAR[this.quality];
    for (const f of flocks) f.n = 0;
    shade.n = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 8, x = foot[o], y = foot[o + 1], z = foot[o + 2], d = hypot(x - eye[0], y - eye[1], z - eye[2]), isFlag = i >= nGates * 2;
      if (d > FAR || (d > 170 && !sphereInFrustum(view.planes, x, y + 1.2, z, 3))) continue; // the shadow of a nearer one may still be in view
      const f = flocks[isFlag ? 2 : d < near ? 0 : 1], a = f.data, q = f.n * INST;
      if (f.n === f.most) continue;
      f.n++; a.fill(0, q, q + INST);
      a[q] = x; a[q + 1] = y; a[q + 2] = z; a[q + 3] = 1; a[q + 4] = foot[o + 3]; a[q + 5] = foot[o + 4];
      a[q + 16] = foot[o + 6]; a[q + 17] = foot[o + 7]; a[q + 19] = i * 0.618 % 1;
      if (isFlag) {
        const p = (nGates * 2 + i) * 2;
        a[q + 7] = foot[o + 5]; a[q + 8] = lean[p]; a[q + 9] = lean[p + 1];
      } else {
        const g = i >> 1, s = g * 5, p = i * 4;
        a[q + 3] += state[s + 3] * clamp((d - 10) / 50, 0, 1); // the next gate is drawn larger far away, or it would drown among the others
        a[q + 6] = foot[o + 5]; a[q + 7] = this.gates[g].i % 2; a[q + 18] = state[s + 4];
        for (let k = 0; k < 4; k++) { a[q + 8 + k] = lean[p + k]; a[q + 12 + k] = state[s + k]; }
      }
      if (d > view.shadows.far + 10) continue;
      for (let k = 0, r = shade.n++ * INST; k < INST; k++) shade.data[r + k] = a[q + k];
    }
    for (const f of flocks) f.upload();
    shade.upload();
  }

  draw(pass, post) {
    if (!this.world) return;
    if (pass === 'main') this.main(); else if (pass === 'fx') this.light(post); else this.shadows(pass);
  }
  main() {
    const { set, view, p, quality } = this;
    set.uAtlas = this.atlas; set.uSheet = this.sheet; set.uCourseM = view.terrain.courseM;
    set.uPix = 1.25 * Math.tan(view.cam.fov / 2) / view.post.h; set.uLamps = max(view.cond.night, view.cond.dusk * 0.5);
    if (view.post.ms) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); // soft edges; with one sample to a pixel the shader dithers them
    if (this.solid) {
      p.solid.use().set(shared()).set(set);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      this.span(view.planes, false, REACH[quality]);
      if (FINE[quality]) this.span(view.planes, true, FINE[quality]);
      gl.disable(gl.CULL_FACE);
    }
    if (this.count || this.trying) {
      p.inst.use().set(shared()).set(set);
      for (const f of this.flocks) this.flock(f);
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  shadows({ shadow: i, viewProj, planes }) {
    const { setS, p, shade } = this, { radius, size } = this.view.shadows;
    setS.uVP = viewProj; setS.uTexel = 2 * radius[i] / size;
    if (this.solid) { p.solidS.use().set(setS); this.span(planes, false, FAR); }
    if (this.trying || this.count && this.within(shade, planes)) { p.instS.use().set(setS); this.flock(shade); }
  }
  // Over the finished picture, and only at night: by day nobody would see it.
  light(post) {
    const { setL, pools } = this, { night } = this.view.cond;
    if (night < 0.02 || !pools) return;
    setL.uPower = night; setL.uDepth = post.scene.depth; setL.uScene = post.scene.tex; setL.uProj = post.proj;
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.p.pool.use().set(setL); pools.draw(pools.pools); this.stats.calls++;
    gl.disable(gl.BLEND);
  }

  within(f, planes) {
    for (let q = 0; q < f.n * INST; q += INST) if (sphereInFrustum(planes, f.data[q], f.data[q + 1] + 1, f.data[q + 2], 2.5)) return true;
    return false;
  }
  flock(f) {
    if (!f.n && !this.trying) return;
    f.mesh.draw(f.n || 1); this.stats.calls++; this.stats.tris += f.n * f.mesh.count / 3;
  }
  // One call from the first sign in view to the last, or for their small parts. They stand in a row down the hill, so few in between are
  // out of view.
  span(planes, fine, reach) {
    const m = this.solid, eye = this.view.cam.pos;
    let a = 1e9, b = 0;
    for (const t of m.things) {
      const first = fine ? m.nCore + t.fine : t.core, n = fine ? t.nFine : t.nCore;
      if (!n || hypot(t.x - eye[0], t.y - eye[1], t.z - eye[2]) - t.r > reach || !sphereInFrustum(planes, t.x, t.y, t.z, t.r)) continue;
      a = min(a, first); b = max(b, first + n);
    }
    if (b > a) { m.draw(0, b - a, a); this.stats.calls++; this.stats.tris += (b - a) / 3; }
  }

  free() {
    freeMesh(this.solid); freeMesh(this.pools); this.atlas?.free();
    this.solid = this.pools = this.atlas = this.world = null; this.count = 0;
  }
  twin() { return twin(this, { solid: null, pools: null, atlas: null, world: null, sheet: [...this.sheet], like: this.atlas }); }
  take(second) { take(this, second); this.like = null; if (this.cut !== cuts) this.letter(); }
}
