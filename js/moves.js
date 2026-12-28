// Every move: what it is called, how it is done, what it is worth, and a picture of it that moves.
//
// The pictures are enamel plates, like the ones that tell you how to get off a chairlift. The rider on them is a stick figure in
// three dimensions, drawn flat, so one set of poses does for every trick from every side. Colours starting with `--fig` come from
// the outfit the player is wearing.
import { clamp, lerp, sat, smooth, rng, TAU, DEG } from './math.js';
import { SKI_MOVES } from './gear.js';

// ---- The book -----------------------------------------------------------------------------------

// Words in {braces} are controls or the landing light; the interface puts in what the player is holding. A step also says when it is
// happening in the moving picture. `worth` is [what, points], for a clean landing, as tricks.js pays it. `grade` is how hard it is, in
// trail signs. The goals of a level refer to these ids.
export const MOVES = [
  { id: 'steer', name: 'Steer', grade: 'green', steps: [['Hold {left} or {right} to turn', 0, 9], ['Let go and the board runs straight again']],
    note: 'A long hard turn costs speed. A short one hardly any.' },
  { id: 'tuck', name: 'Tuck', grade: 'green', steps: [['On the snow, hold {up} to get down low', 0.9, 3.2], ['Less wind, more speed', 1.3, 3.2]],
    note: 'Best where it is straight and open.' },
  { id: 'brake', name: 'Brake', grade: 'green', steps: [['On the snow, hold {down} to slow down', 0.8, 2.2], ['Keep holding it to stop, and then to sit', 2.2, 4], ['Hold {jump}, then let go to hop up', 5.2, 6.8], ['Or just steer, and off you go']],
    note: 'You turn tighter when you go slower. Once you sit, press it again to roll over.' },
  { id: 'boost', name: 'Boost', grade: 'green', steps: [['Skim past trees and finish combos to fill the yellow meter', 0, 0.9], ['Hold {boost} to spend it', 0.9, 3.2]],
    note: 'Best on the way into a big jump. A full meter lasts three and a half seconds.' },
  { id: 'jump', name: 'Jump', grade: 'green', steps: [['Hold {jump} on the way to the edge', 0.35, 1.1], ['Let go right at the edge', 1.1, 1.7]],
    note: 'Hold it for half a second or more to go high. Let go right at the edge to go highest.', worth: [['1.5 s in the air', 70], ['2 s', 120], ['3 s', 220]] },
  { id: 'spin', name: 'Spin', grade: 'blue', steps: [['Jump', 0.35, 1.2], ['Hold {left} or {right}', 1.26, 2.2], ['Let go when the light shows a star {perfect}', 2.2, 3.3]],
    note: 'Every half turn is a safe place to land. More time in the air fits more of them.', worth: [['180', 120], ['360', 330], ['540', 590], ['720', 900], ['1080', 1610]] },
  { id: 'flip', name: 'Backflip', grade: 'black', steps: [['Jump off something big', 0.35, 1.2], ['Hold {down}', 1.26, 2.2], ['Let go when the light shows a star {perfect}', 2.2, 3.3]],
    note: 'It takes more than a second in the air. A small hop is not enough.', worth: [['One', 420], ['Two in one jump', 1400]] },
  { id: 'front', name: 'Front flip', grade: 'black', steps: [['Jump off something big', 0.35, 1.2], ['Hold {up}', 1.26, 2.2], ['Let go when the light shows a star {perfect}', 2.2, 3.3]],
    note: 'A backflip, the other way over.', worth: [['One', 420], ['Two in one jump', 1400]] },
  { id: 'cork', name: 'Flip and spin', grade: 'double', steps: [['Jump off something big', 0.35, 1.2], ['Hold {down} and a side together', 1.26, 2.2], ['Let go when the light shows a star {perfect}', 2.2, 3.3]],
    note: 'Backwards it is a rodeo, with a full spin a cork, with two flips a double cork. Forwards it is a misty.', worth: [['Flip and half a spin', 760], ['Flip and a full spin', 1150], ['Two flips, full spin', 2520]] },
  { id: 'grab', name: 'Grab', grade: 'blue', steps: [['{indy} Indy: back hand, toe side', 0.1, 1.25], ['{melon} Melon: front hand, heel side', 1.45, 2.6], ['{mute} Mute: front hand, toe side', 2.8, 3.95], ['{tail} Tail: back hand, on the tail', 4.15, 5.3]],
    note: 'Hold one in the air. Keep it for a full second and it turns into something harder. Let go before you land.', worth: [['Half a second', 130], ['1 s', 310], ['2 s', 530]] },
  { id: 'wide', name: 'Stretch out', grade: 'blue', steps: [['Jump off something big', 0.35, 1.2], ['Up there, hold {boost}: arms wide, legs long', 1.45, 2.55], ['Let go before you land', 2.55, 3.4]],
    note: 'Looks best when you do nothing else. After a full second it is a soaring eagle.', worth: [['Half a second', 130], ['1 s', 310], ['2 s', 530]] },
  { id: 'pipe', name: 'Superpipe', grade: 'double', steps: [['Turn at a wall and ride straight up it', 0, 1.1], ['Hold {up} through the bend to push off it', 0.35, 1.05], ['Let go of {jump} at the blue line', 1.05, 1.6], ['You come down the wall you left. Ride over to the other', 2.5, 4.4]],
    note: 'The wall turns you round by itself. Brake on it and it lets you back down gently.', worth: [['5 m over the lip', 350], ['8 m', 580], ['12 m', 900]] },
  { id: 'land', name: 'Landing', grade: 'blue', steps: [['{clean} Green: let go now and you land it', 1.3, 2.2], ['{perfect} Star: let go now and it is perfect', 2.2, 3.6], ['{crash} Yellow, then red: you held on too long', 6.75, 8.4]],
    note: 'The light says how you would land if you let go of everything right now. Let go and you straighten out by yourself.', worth: [['Perfect', 'x1.3'], ['Clean', 'x1'], ['Sketchy', 'x0.6'], ['Crash', 0]] },
  { id: 'switch', name: 'Ride backwards', tag: 'Backwards', grade: 'blue', steps: [['Jump and hold {left} or {right} for half a turn', 0.35, 1.75], ['Let go: you land backwards and ride on', 1.75, 3.6], ['Do any jump from there', 3.6, 4.2]],
    note: 'Riding backwards is called switch.', worth: [['Any jump from there', 'x1.2']] },
  { id: 'grind', name: 'Grind', grade: 'blue', steps: [['Ride or jump onto a rail, a box or a log', 0.6, 1.8], ['Hold {left} or {right} to slide sideways', 1.9, 2.85], ['{up} or {down} balances on one end']],
    note: 'Sideways or on one end, every second is worth nearly twice as much.', worth: [['1 s', 320], ['1 s sideways', 510], ['2 s sideways', 930]] },
  { id: 'gates', name: 'Gates', grade: 'green', steps: [['Ride between the two poles', 0, 9], ['On the snow or in the air, both count']],
    note: 'Touching a pole is fine. Miss none in a row for extra points.' },
  { id: 'near', name: 'Near miss', grade: 'blue', steps: [['Ride close past a tree or a rock', 0.3, 1.7], ['Do not touch it', 1.7, 3]],
    note: 'Closer and faster is worth more. Each one also fills the boost meter a little.', worth: [['Close', 45], ['Very close', 90], ['Fast as well', 135]] },
  { id: 'judges', name: 'Judges', grade: 'black', steps: [['Height: your best airs, not your average one'], ['Difficulty: more turns and flips, something held'], ['Variety: both ways round, all the grabs, a stretch'], ['Landings: clean ones, and a long row of them']],
    note: 'They look at every trick, from the gate to the finish. A fall costs four marks.', worth: [['Height', 25], ['Difficulty', 25], ['Variety', 20], ['Landings', 15], ['Flow', 15]] },
  { id: 'combo', name: 'Combo', grade: 'blue', steps: [['Every move you land goes into the pot', 0.4, 1.6], ['Start the next one before the line runs out', 1.6, 4.4], ['Ride on for two seconds and you are paid', 4.4, 6]],
    note: 'The pot is paid as many times over as the number beside it. The same move again counts half. Crash and the pot is gone.', worth: [['First move', 'x1'], ['A new one', '+1'], ['720 and up', '+2'], ['Near miss', '+0.5'], ['At most', 'x10']] },
];
const ON_SKIS = MOVES.map((m) => ({ ...m, ...SKI_MOVES[m.id] }));
export const moveOf = (id, gear) => (gear === 'ski' ? ON_SKIS : MOVES).find((m) => m.id === id);

// ---- The rider ----------------------------------------------------------------------------------

// Metres: x to the nose of the board, y up, z to the toe side, the way the chest faces. A pose says where the hips, the shoulders,
// the back hand and the front hand are. Knees and elbows work themselves out.
const BOARDER = {
  ride: [[-0.02, 0.72, -0.12], [0.06, 1.12, 0.06], [-0.56, 0.86, 0.14], [0.6, 0.86, 0.2]],
  crouch: [[-0.06, 0.4, -0.26], [0.08, 0.74, 0.12], [-0.52, 0.42, 0.3], [0.54, 0.5, 0.3]],
  tuck: [[-0.1, 0.44, -0.24], [0.26, 0.68, 0.1], [-0.04, 0.5, 0.36], [0.56, 0.52, 0.26]],
  brake: [[-0.02, 0.62, -0.3], [0, 1, -0.12], [-0.6, 0.96, 0.1], [0.6, 0.94, 0.12]],
  sit: [[0, 0.2, -0.52], [0, 0.58, -0.62], [-0.34, 0.14, -0.86], [0.34, 0.14, -0.86]],
  air: [[0, 0.52, -0.2], [0.02, 0.92, 0.04], [-0.62, 1.16, 0], [0.62, 1.1, 0.06]],
  ball: [[0, 0.42, -0.24], [0.02, 0.76, 0.1], [-0.36, 0.34, 0.34], [0.36, 0.34, 0.34]],
  indy: [[0.02, 0.36, -0.26], [-0.06, 0.62, 0.12], [-0.05, 0.05, 0.18], [0.62, 0.98, -0.06]],
  melon: [[-0.04, 0.36, -0.22], [0.12, 0.62, 0], [-0.6, 1, 0.02], [0.06, 0.06, -0.17]],
  mute: [[-0.04, 0.36, -0.26], [0.06, 0.62, 0.12], [-0.62, 0.98, -0.06], [0.05, 0.05, 0.18]],
  tail: [[0.04, 0.38, -0.2], [-0.24, 0.62, 0.02], [-0.72, 0.12, 0.03], [0.46, 1.04, 0]],
  wide: [[0, 0.8, 0.02], [0, 1.22, 0], [-0.72, 1.32, -0.02], [0.72, 1.32, -0.02]],
};
// The same on skis, facing the nose: hips, shoulders, left hand, right hand, which way each pole points from the hand, and the skis: how
// far they cross, how far each is from the middle.
const SKIER = {
  ride: [[-0.10, 0.66, 0], [0.14, 1.05, 0], [0.42, 0.80, -0.34], [0.42, 0.80, 0.34], [-0.62, -0.72, -0.1], [-0.62, -0.72, 0.1], [0, 0.12]],
  crouch: [[-0.24, 0.42, 0], [0.14, 0.76, 0], [0.44, 0.60, -0.34], [0.44, 0.60, 0.34], [-0.88, -0.38, -0.1], [-0.88, -0.38, 0.1], [0, 0.12]],
  tuck: [[-0.26, 0.50, 0], [0.24, 0.68, 0], [0.50, 0.56, -0.10], [0.50, 0.56, 0.10], [-1, 0, -0.18], [-1, 0, 0.18], [0, 0.13]],
  brake: [[-0.16, 0.58, 0], [0.10, 0.98, 0], [0.30, 0.90, -0.46], [0.30, 0.90, 0.46], [-0.40, -0.75, -0.4], [-0.40, -0.75, 0.4], [0, 0.12]],
  sit: [[-0.12, 0.18, -0.44], [-0.12, 0.58, -0.56], [-0.42, 0.12, -0.84], [0.26, 0.12, -0.84], [-0.9, 0, -0.3], [0.9, 0, -0.3], [0, 0.12]],
  air: [[-0.08, 0.54, 0], [0.12, 0.94, 0], [0.22, 1.02, -0.60], [0.22, 1.02, 0.60], [-0.6, -0.6, -0.4], [-0.6, -0.6, 0.4], [0, 0.13]],
  ball: [[-0.20, 0.42, 0], [0.14, 0.72, 0], [0.30, 0.42, -0.32], [0.30, 0.42, 0.32], [-0.95, 0.1, -0.2], [-0.95, 0.1, 0.2], [0, 0.12]],
  indy: [[-0.20, 0.38, 0], [0.02, 0.62, 0.12], [0.16, 1.00, -0.62], [0.00, 0.06, 0.20], [-0.5, -0.5, -0.6], [-0.9, 0.35, 0.3], [0, 0.13]],
  melon: [[-0.10, 0.38, 0], [0.00, 0.66, 0.10], [0.30, 1.04, -0.56], [-0.24, 0.06, 0.20], [-0.4, -0.5, -0.6], [-0.9, 0.35, 0.3], [0, 0.13]],
  mute: [[-0.22, 0.38, 0], [0.12, 0.62, 0.04], [0.30, 0.07, 0.20], [-0.10, 1.00, 0.62], [0.9, 0.35, 0.3], [-0.6, -0.4, 0.6], [0.30, 0.12]],
  tail: [[0.04, 0.42, 0], [-0.16, 0.74, 0.08], [0.34, 1.06, -0.50], [-0.60, 0.12, 0.14], [-0.2, -0.7, -0.6], [-0.9, 0.35, 0.2], [0, 0.13]],
  wide: [[-0.02, 0.74, 0], [0.03, 1.16, 0], [0.02, 1.32, -0.70], [0.02, 1.32, 0.70], [-0.30, -0.50, -0.8], [-0.30, -0.50, 0.8], [0, 0.42]],
};
let POSE = BOARDER; // of whoever is being drawn, see `as`
const mix = (a, b, k) => a.map((p, i) => p.map((v, j) => lerp(v, b[i][j], k)));

const SIDE = { turn: 0, tip: 15 * DEG }, BEHIND = { turn: 66 * DEG, tip: 22 * DEG };
const round = (k) => (POSE === SKIER ? { turn: 60 * DEG * k, tip: (15 + 7 * k) * DEG } : SIDE); // skiers stretch out sideways, which only shows from behind
const MIDDLE = 0.6; // what a rider turns about in the air, metres above the board

// The joint between two bones of length l from a to b, pushed out towards `way`.
function joint(a, b, l, way) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, k = (way[0] * d[0] + way[1] * d[1] + way[2] * d[2]) / q;
  const out = way.map((w, i) => w - d[i] * k), far = Math.sqrt(Math.max(0, l * l - q / 4)) / Math.hypot(...out);
  return a.map((v, i) => v + d[i] / 2 + out[i] * far);
}

// The board from above, nose to the right: two round ends turned up a little.
const PLANK = Array.from({ length: 18 }, (_, i) => {
  const a = -Math.PI / 2 + Math.PI * (i % 9) / 8, way = i < 9 ? 1 : -1, x = 0.58 + 0.22 * Math.cos(a);
  return [x * way, 0.11 * Math.max(0, (x - 0.58) / 0.22) ** 2, 0.15 * Math.sin(a) * way];
});

const f1 = (v) => +v.toFixed(1);
const path = (points) => 'M' + points.map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L');

// x, y: where the board is in the picture. size: units to a metre. spin: about the rider's own length, + left. flip: + backwards.
// tilt: the slope they stand on. lean: over the edge, + to the toes. gaze: -1 looks back over the tail.
function rider(pose, { x, y, size = 24, spin = 0, flip = 0, tilt = 0, lean = 0, gaze = 1, look = SIDE }) {
  const [hip, chest, ...hands] = pose, [cl, sl, cs, ss, cf, sf] = [lean, spin, tilt + flip].flatMap((a) => [Math.cos(a), Math.sin(a)]);
  const [ct, st, cp, sp] = [look.turn, look.tip].flatMap((a) => [Math.cos(a), Math.sin(a)]), ox = -MIDDLE * Math.sin(tilt), oy = MIDDLE * Math.cos(tilt);
  const at = ([px, py, pz]) => {
    const h = py * cl - pz * sl - MIDDLE, w = py * sl + pz * cl, u = px * cs + w * ss, z = w * cs - px * ss;
    const X = u * cf - h * sf + ox, Y = u * sf + h * cf + oy, Z = z * ct - X * st;
    return [x + size * (X * ct + z * st), y - size * (Y * cp - Z * sp), Y * sp + Z * cp];
  };
  const parts = [], line = 0.034 * size, ski = POSE === SKIER;
  const add = (points, width, colour, closer = 0) => {
    const p = points.map(at), d = path(p), w = width * size;
    parts.push([p.reduce((s, q) => s + q[2], 0) / p.length + closer, `<path d="${d}" stroke="var(--fig-ink)" stroke-width="${f1(w + line * 2)}"/><path d="${d}" stroke="var(--fig-${colour})" stroke-width="${f1(w)}"/>`]);
  };
  const plank = (shape, middle) => {
    const p = shape.map(at), area = p.reduce((s, a, i) => { const q = p[(i + 1) % p.length]; return s + a[0] * q[1] - q[0] * a[1]; }, 0), face = area > 0 ? 'top' : 'base', deck = path(p) + 'Z';
    parts.push([at(middle)[2] - 0.02, `<path d="${deck}" fill="var(--fig-ink)" stroke="var(--fig-ink)" stroke-width="${f1(line * 2 + 0.045 * size)}"/><path d="${deck}" fill="var(--fig-${face})" stroke="var(--fig-${face})" stroke-width="${f1(0.045 * size)}"/>`]);
  };
  if (!ski) plank(PLANK, [0, 0, 0]);
  else {
    const [cross, wide] = pose[6];
    for (const s of [-1, 1]) {
      const c = Math.cos(cross), k = -s * Math.sin(cross), foot = [0, 0.10, wide * s], thigh = [hip[0], hip[1], hip[2] + 0.085 * s], hand = hands[s < 0 ? 0 : 1], shoulder = [chest[0], chest[1], chest[2] + 0.16 * s];
      plank(PLANK.map(([X, Y, Z]) => [(X * c - Z * 0.33 * k) * 1.04, Y * 1.2 + (s > 0 ? Math.abs(cross) * 0.12 : 0), wide * s + X * k + Z * 0.33 * c]), [0, 0, wide * s]);
      add([thigh, joint(thigh, foot, 0.43, [1, 0.3, 0.12 * s]), foot], 0.16, 'pants');
      add([[-0.07, 0.08, wide * s], [0.10, 0.07, wide * s]], 0.13, 'boots', 0.03);
      add([shoulder, joint(shoulder, hand, 0.3, [-0.7, -0.6, 0.5 * s]), hand], 0.11, 'jacket');
      const d = pose[s < 0 ? 4 : 5], l = 0.86 / Math.hypot(...d), tip = hand.map((v, i) => v + d[i] * l), basket = hand.map((v, i) => v + d[i] * l * 0.9);
      add([hand, tip], 0.022, 'base', 0.01); add([basket, basket], 0.06, 'base', 0.01);
      add([hand, hand], 0.14, 'mitts', 0.02);
    }
  }
  if (!ski) for (const s of [-1, 1]) {
    const foot = [0.25 * s, 0.09, 0], thigh = [hip[0] + 0.09 * s, hip[1], hip[2]], knee = joint(thigh, foot, 0.43, [0.55 * s, 0, 1]);
    add([thigh, knee, foot], 0.17, 'pants');
    add([[0.25 * s, 0.07, -0.05], [0.25 * s, 0.07, 0.09]], 0.13, 'boots', 0.03);
    const hand = hands[s < 0 ? 0 : 1], shoulder = [chest[0] + 0.15 * s, chest[1], chest[2]];
    add([shoulder, joint(shoulder, hand, 0.3, [0.5 * s, -0.5, -0.5]), hand], 0.115, 'jacket');
    add([hand, hand], 0.14, 'mitts', 0.02);
  }
  add([hip, chest], 0.3, 'jacket');
  const spine = [chest[0] - hip[0], chest[1] - hip[1], chest[2] - hip[2]], long = Math.hypot(...spine), head = chest.map((v, i) => v + spine[i] / long * 0.28);
  add([head, head], 0.29, 'helmet', 0.05);
  if (ski) { // goggles go round the front of the helmet
    const way = gaze < 0 ? 2.3 : 0, ring = [-0.95, -0.4, 0.4, 0.95].map((a) => [head[0] + 0.11 * Math.cos(a + way), head[1] - 0.01, head[2] + 0.11 * Math.sin(a + way)]).filter((p) => at(p)[2] > at(head)[2] - 0.03);
    if (ring.length > 1) add(ring, 0.075, 'lens', 0.1);
  }
  const eyes = [0.8 * gaze, -0.04, 0.6], lens = [-0.6, 0, 0.8 * gaze].map((v) => v * 0.075), face3 = head.map((v, i) => v + eyes[i] * 0.105);
  if (!ski && at(face3)[2] > at(head)[2] - 0.02) add([face3.map((v, i) => v - lens[i]), face3.map((v, i) => v + lens[i])], 0.075, 'lens', 0.1);
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${parts.sort((a, b) => a[0] - b[0]).map((p) => p[1]).join('')}</g>`;
}

export { rider as figure, as as onto }; // the same little person on other boards, see swatches.js

// ---- Scenery ------------------------------------------------------------------------------------

const SKY = '#8fb7dc', FAR = '#c9dcea', SNOW = '#f4f8fb', SHADE = '#b7d0e8', INK = '#0b211b', YELLOW = '#ffc21a', RED = '#cf2e24', SPRUCE = '#123c30', STEEL = '#5b7080';
const fill = (colour, d) => `<path fill="${colour}" d="${d}"/>`;
const stroke = (colour, width, d, extra = '') => `<path fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}" ${extra}/>`;

// A yellow arrow through these points. The part of one that goes behind the rider has no head.
function arrow(points, width = 3.4, head = true) {
  const body = path(points), [x, y] = points.at(-1), [px, py] = points.at(-2), l = Math.hypot(x - px, y - py), ux = (x - px) / l, uy = (y - py) / l, s = width * 1.9;
  const tip = head ? `M${f1(x + ux * s * 1.5)} ${f1(y + uy * s * 1.5)}L${f1(x - uy * s)} ${f1(y + ux * s)}L${f1(x + uy * s)} ${f1(y - ux * s)}Z` : '';
  return `<g stroke-linejoin="round"><path d="${tip}" fill="${INK}" stroke="${INK}" stroke-width="2.4"/>${stroke(INK, width + 2.4, body)}${stroke(YELLOW, width, body)}<path d="${tip}" fill="${YELLOW}"/></g>`;
}
const bow = (a, b, c) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return a.map((v, k) => lerp(lerp(v, b[k], t), lerp(b[k], c[k], t), t)); });
// Along part of an ellipse, from one angle to another (0 right, + anticlockwise).
const swirl = (cx, cy, rx, ry, from, to, width, head) => arrow(Array.from({ length: 15 }, (_, i) => { const a = lerp(from, to, i / 14); return [cx + rx * Math.cos(a), cy - ry * Math.sin(a)]; }), width, head);
const tree = (x, y, h) => fill(INK, `M${f1(x - h * 0.05)} ${f1(y - h * 0.12)}h${f1(h * 0.1)}v${f1(h * 0.14)}h-${f1(h * 0.1)}z`)
  + [0.42, 0.7, 1].map((k, i) => fill(i === 1 ? '#1c5644' : SPRUCE, `M${f1(x)} ${f1(y - h * (1.02 - i * 0.2 + 0.02))}l${f1(h * 0.27 * k)} ${f1(h * (0.4 + 0.05 * i))}h-${f1(h * 0.54 * k)}z`)).reverse().join('');
const pole = (x, y, h, way, colour) => stroke(INK, h * 0.055, `M${f1(x)} ${f1(y)}v-${f1(h)}`) + fill(colour, `M${f1(x)} ${f1(y - h)}l${f1(way * h * 0.42)} ${f1(h * 0.12)}l${f1(-way * h * 0.42)} ${f1(h * 0.14)}z`);
const streaks = (list, colour = SNOW, width = 2) => stroke(colour, width, list.map(([x, y, l]) => `M${x} ${y}h${l}`).join(''));

// ---- Tiles --------------------------------------------------------------------------------------

// One moment of each move, 96 by 64.
const slope = (y0, y1) => fill(SKY, 'M0 0h96v64H0z') + fill(FAR, 'M0 40 18 24l12 9 16-20 18 18 10-7 22 20v24H0z') + fill(SNOW, `M-2 ${y0}L98 ${y1}V66H-2z`);
const open = fill(SKY, 'M0 0h96v64H0z') + fill(FAR, 'M0 58 16 46l14 8 18-14 20 13 12-7 16 12v8H0z');
const away = fill(SKY, 'M0 0h96v64H0z') + fill(FAR, 'M0 20 14 8l12 8L42 4l16 13 12-8 26 13v12H0z') + fill(SNOW, 'M0 22c20-4 60-4 96 0v42H0z');
const TROUGH = fill(SNOW, 'M-2 30H14C15 50 24 58 38 58H54C68 58 77 50 78 30H98V66H-2z') + stroke('#1f66ad', 2, 'M-2 30H14M78 30H98'); // a pipe, end on
const TILES = {
  steer: () => away + stroke(SHADE, 6, 'M20 67C46 62 66 58 62 49') + rider(mix(POSE.ride, POSE.crouch, 0.45), { x: 58, y: 50, size: 31, lean: -0.62, look: BEHIND }),
  tuck: () => slope(44, 58) + streaks([[6, 22, 20], [2, 31, 26], [10, 40, 14]]) + rider(POSE.tuck, { x: 56, y: 52, size: 34, tilt: -8 * DEG }),
  brake: () => slope(46, 54) + rider(POSE.brake, { x: 42, y: 51, size: 32, spin: 70 * DEG, tilt: -4 * DEG, lean: -0.42 }) + fill('#fff', 'M44 57c4-9 10-8 13-15 2 4 7 3 9-3 3 5 9 5 14 2-2 5 2 8 6 9-4 2-3 6 0 9z'),
  boost: () => slope(44, 58) + stroke(YELLOW, 4, 'M4 24h26M0 34h34M8 44h22') + rider(mix(POSE.tuck, POSE.crouch, 0.3), { x: 58, y: 52, size: 34, tilt: -8 * DEG }),
  jump: () => open + fill(SNOW, 'M-2 50C10 60 20 56 30 45V66H-2z') + arrow(bow([30, 41], [37, 32], [48, 28]), 3, false) + rider(POSE.air, { x: 60, y: 46, size: 31, tilt: 10 * DEG }) + arrow(bow([81, 38], [87, 43], [90, 51]), 3),
  spin: () => open + swirl(48, 37, 32, 9, 3.3, -0.1, 3.4, false) + rider(POSE.ball, { x: 48, y: 51, size: 37, spin: 24 * DEG }) + swirl(48, 37, 32, 9, 3.2, 5.75),
  flip: () => open + rider(mix(POSE.ball, POSE.air, 0.25), { x: 47, y: 50, size: 29, flip: 158 * DEG }) + swirl(47, 32, 28, 26, -0.7, 0.95),
  front: () => open + rider(mix(POSE.ball, POSE.air, 0.25), { x: 49, y: 50, size: 29, flip: -158 * DEG }) + swirl(49, 32, 28, 26, 3.84, 2.19),
  cork: () => open + rider(POSE.ball, { x: 48, y: 52, size: 33, flip: 62 * DEG, spin: -40 * DEG }) + swirl(48, 32, 29, 24, 3.5, 5.2) + swirl(48, 32, 29, 24, 0.35, 2.0),
  grab: () => open + rider(POSE.indy, { x: 45, y: 52, size: 45, flip: 6 * DEG }),
  wide: () => open + rider(POSE.wide, { x: 48, y: POSE === SKIER ? 48 : 54, size: POSE === SKIER ? 27 : 32, tilt: 8 * DEG, look: round(1) }),
  pipe: () => open + TROUGH + rider(POSE.indy, { x: 71, y: 22, size: 24, tilt: 80 * DEG }),
  judges: () => fill(SPRUCE, 'M0 0h96v64H0z') + fill(YELLOW, 'M9 9h36v28H9z') + `<text x="27" y="31" text-anchor="middle" fill="${INK}" font-size="23" font-weight="800" font-family="var(--display)" style="font-stretch:80%">94</text>`
    + [25, 21, 17, 24, 19].map((w, i) => fill('#1c5644', `M52 ${10 + i * 9.4}h36v5.6h-36z`) + fill(FAR, `M52 ${10 + i * 9.4}h${w * 1.4}v5.6h-${w * 1.4}z`)).join('') + fill(FAR, 'M9 42h36v5H9zM9 51h26v5H9z'),
  land: () => slope(48, 62) + arrow(bow([7, 10], [28, 14], [33, 38]), 3) + rider(mix(POSE.ride, POSE.air, 0.5), { x: 61, y: 52, size: 31, tilt: -8 * DEG }),
  switch: () => slope(44, 58) + rider(POSE.ride, { x: 44, y: 51, size: 31, tilt: -8 * DEG, spin: Math.PI, gaze: -1 }) + arrow([[72, 34], [80, 35.2]], 3.4),
  grind: () => slope(52, 60) + stroke(INK, 2.4, 'M22 46v12M74 50v12') + stroke(STEEL, 4.4, 'M8 45 90 51') + stroke('#fff', 1.2, 'M8 43.6 90 49.6') + rider(mix(POSE.ride, POSE.crouch, 0.3), { x: 50, y: 45, size: 31, spin: 74 * DEG, tilt: -4 * DEG }),
  // What there is to know about an avalanche: it comes from above, tricks fill the stake, and nobody ought to fall.
  loose: () => fill(SKY, 'M0 0h96v64H0z') + fill(FAR, 'M30 30 48 12l14 14 14-12 24 22v30H30z') + fill(SNOW, 'M-2 3 98 59V66H-2z') + fill(SHADE, 'M-2 3 20 15.3 17 23-2 14z') + stroke(INK, 2, 'M20 15.3 16.5 23.5')
    + [[29, 24, 8], [40, 27, 10], [51, 36, 9], [26, 32, 9]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${SHADE}"/>`).join('') + [[31, 29, 8], [42, 33, 9.5], [52, 42, 7.5], [36, 39, 9], [46, 45, 8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('')
    + rider(mix(POSE.tuck, POSE.crouch, 0.4), { x: 77, y: 45, size: 23, tilt: -29 * DEG }),
  earn: () => open + rider(mix(POSE.ball, POSE.air, 0.25), { x: 37, y: 49, size: 26, flip: 158 * DEG }) + swirl(37, 33, 26, 24, -0.7, 0.95) + fill(INK, 'M77 7h12v50H77z') + fill(YELLOW, 'M79 24h8v31h-8z') + stroke(INK, 1.6, 'M78 45h10M78 34.5h10'),
  fall: () => slope(44, 58) + [[17, 44, 6], [28, 49, 8], [66, 52, 8], [77, 55, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`).join('') + rider(mix(POSE.ball, POSE.wide, 0.5), { x: 47, y: 44, size: 30, flip: -118 * DEG }) + stroke('#fff', 3, 'M20 32l-6-6M31 26l-3-9M72 38l8-5'),
  gates: () => away + pole(17, 54, 40, 1, RED) + rider(mix(POSE.ride, POSE.crouch, 0.3), { x: 50, y: 52, size: 27, lean: 0.2, look: BEHIND }) + pole(82, 54, 40, -1, RED),
  near: () => away + rider(mix(POSE.ride, POSE.crouch, 0.3), { x: 34, y: 53, size: 28, lean: -0.3, look: BEHIND }) + tree(74, 60, 58),
  combo: () => fill(SPRUCE, 'M0 0h96v64H0z') + fill(YELLOW, 'M10 10h48v11H10z') + fill(FAR, 'M10 24h36v7H10zM10 34h42v7H10z') + fill('#1c5644', 'M10 50h76v5H10z') + fill(YELLOW, 'M10 50h48v5H10z')
    + `<text x="62" y="37" fill="${YELLOW}" font-size="22" font-weight="800" font-family="var(--display)" style="font-stretch:80%">x3</text>`,
};
// Draw something with this under the rider's feet.
const as = (gear, draw) => { const was = POSE; POSE = gear === 'ski' ? SKIER : BOARDER; try { return draw(); } finally { POSE = was; } };
export const tile = (id, gear) => `<svg viewBox="0 0 96 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${as(gear, TILES[id])}</svg>`;
// Somebody riding by, to choose between the two.
export const riding = (gear) => `<svg viewBox="0 13 96 46" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${as(gear, () => slope(46, 58) + rider(mix(POSE.ride, POSE.crouch, 0.35), { x: 46, y: 54, size: 33, tilt: -7 * DEG }))}</svg>`;

// ---- Scenes -------------------------------------------------------------------------------------

// The same moves in motion, 320 by 136. A scene says how long it takes, which controls are held from when to when, where the rider is
// (to show those controls beside them), and draws any moment asked for.
export const SCENE = '0 0 320 136';
const turned = (k) => k - Math.sin(k * TAU) * 0.05; // a rotation winds up, and is checked before it ends
const between = (a, b, t, edge = 0.18) => smooth(a, a + edge, t) - smooth(b, b + edge, t);
const RIDGE_FAR = fill(SKY, 'M0 0h320v136H0z') + fill(FAR, 'M0 92 34 62l18 12 34-38 30 34 22-16 40 34 34-44 26 24 30-34 52 50v60H0z');

// Every trick in the air is shown on the same jump: in from the left, off the lip, down the far side.
const LIP = 1.2, DOWN = 3.1, OUT = 4.2, FALL = 0.26, LANDS = [102 + 72 * (DOWN - LIP), 100 + FALL * (102 + 72 * (DOWN - LIP) - 172)];
const RUN_IN = [[-20, 38], [36, 82], [76, 98], [102, 74]];
const HILL = fill(SNOW, 'M-20 38C36 82 76 98 102 74V104C126 102 150 100 172 100L330 141V140H-20z') + fill(SHADE, 'M102 74V104C126 102 150 100 172 100 146 106 118 110 90 112z');
function glide(t) { // where the board is, and how steep it is there
  if (t < LIP) {
    const k = Math.max(0, t / LIP), j = 1 - k, [a, b, c, d] = RUN_IN, at = (i) => j ** 3 * a[i] + 3 * j * j * k * b[i] + 3 * j * k * k * c[i] + k ** 3 * d[i];
    const way = (i) => j * j * (b[i] - a[i]) + 2 * j * k * (c[i] - b[i]) + k * k * (d[i] - c[i]);
    return { x: at(0), y: at(1), tilt: -Math.atan2(way(1), way(0)) };
  }
  const s = t - LIP, air = DOWN - LIP, x = 102 + 72 * Math.min(s, air) + 84 * Math.max(0, t - DOWN), g = 2 * (LANDS[1] - 74 + 74 * air) / (air * air);
  return { x, y: t < DOWN ? 74 - 74 * s + g * s * s / 2 : 100 + FALL * (x - 172), tilt: lerp(43 * DEG, -Math.atan(FALL), smooth(0, 1, s / air)) };
}
function jump({ spin = 0, flip = 0, hold = [], star = 2.2 }) {
  const keys = [['jump', 0.35, LIP], ...hold.map((k) => [k, LIP + 0.06, star + 0.25])], still = RIDGE_FAR + HILL, tricky = spin || flip;
  const now = (t) => (!tricky || t < LIP + 0.1 || t > DOWN + 0.5 ? null : t < star ? 'clean' : 'perfect');
  return {
    long: OUT, keys, light: now, best: LIP + 0.75,
    at: (t) => { const p = glide(t); return [p.x, p.y - 18]; },
    draw(t) {
      const p = glide(t), k = turned(sat((t - LIP) / (DOWN - LIP - 0.1))), up = between(LIP, DOWN - 0.5, t, 0.3), low = between(0.35, LIP - 0.04, t, 0.16) + between(DOWN - 0.02, DOWN + 0.16, t, 0.14);
      let pose = mix(POSE.ride, POSE.crouch, sat(low));
      if (t > LIP && t < DOWN + 0.1) pose = mix(pose, POSE.air, sat(1.4 - low));
      if (tricky) pose = mix(pose, POSE.ball, up);
      const back = Math.abs(spin) % TAU > 1 && t > (LIP + DOWN) / 2;
      return still + rider(pose, { ...p, size: 29, spin: spin * k, flip: flip * k, gaze: back ? -1 : 1 });
    },
  };
}

// Along a slope, seen from the side. The rider keeps their place in the picture and the mountain goes by; `pace` is how fast.
function along({ long = 4, keys = [], pace = () => 1, draw }) {
  const gone = [0]; for (let i = 0; i < long * 30; i++) gone.push(gone[i] + pace(i / 30) * 4);
  const line = (x) => 100 + 0.2 * (x - 160), r = rng(5), trees = Array.from({ length: 9 }, (_, i) => [i * 62 + r.range(-14, 14), r.range(34, 58)]);
  return {
    long, keys, best: long * 0.55, at: () => [150, 80],
    draw(t) {
      const d = gone[clamp(Math.floor(t * 30), 0, gone.length - 1)] + pace(t) * 4 * (t * 30 % 1), wrap = (x, span) => ((x % span) + span) % span - 60;
      const back = trees.map(([x, h]) => { const X = wrap(x - d * 0.6, 558); return tree(X, line(X) - 7, h); }).join('');
      const marks = stroke(SHADE, 3, Array.from({ length: 11 }, (_, i) => { const X = wrap(i * 41 - d, 451), y = line(X) + 9 + (i * 37 % 23); return `M${f1(X)} ${f1(y)}l${i % 3 ? 14 : 22} ${i % 3 ? 2.8 : 4.4}`; }).join(''));
      return RIDGE_FAR + back + fill(SNOW, `M-5 ${line(-5)}L325 ${line(325)}V140H-5z`) + marks + draw(t, { x: 150, y: line(150), tilt: -Math.atan(0.2), size: 31 });
    },
  };
}

// Down the hill from behind, the way the player sees it. `path` is metres right of the middle, `things` stand at a distance.
function down({ long = 5.2, keys, path: lane, things = [], best = 1.6, note }) {
  const V = 9, AT = 5, F = 27 * AT, H = 2.35, eye = (t) => lane(t) * 0.55, spot = (x, z, t) => { const k = F / z; return [160 + (x - eye(t)) * k, 40 + H * k, k]; };
  return {
    long, keys, best, at: (t) => [spot(lane(t), AT, t)[0], 84],
    draw(t) {
      const seen = things.map((o) => ({ ...o, z: o.d - V * t + AT })).filter((o) => o.z > 1.1 && o.z < 46).sort((a, b) => b.z - a.z);
      const show = (o) => { const [x, y, k] = spot(o.x, o.z, t); return `<g opacity="${f1(sat((46 - o.z) / 10))}">${o.draw(x, y, k)}</g>`; };
      const edge = (side) => Array.from({ length: 13 }, (_, i) => { const back = i * 0.29; return spot(lane(t - back / V) + side * 0.17, AT - back, t); });
      const x = spot(lane(t), AT, t)[0], bend = lane(t + 0.05) + lane(t - 0.05) - 2 * lane(t), lean = clamp(bend * 40, -0.6, 0.36), go = (lane(t + 0.05) - lane(t - 0.05)) * 10 / V;
      const marks = stroke(SHADE, 2, Array.from({ length: 16 }, (_, i) => { const z = 1.6 + ((i * 2.31 - V * t) % 30 + 30) % 30, [X, Y, k] = spot(((i * 7.7) % 11) - 5.5, z, t); return `M${f1(X)} ${f1(Y)}v${f1(k * 0.12)}`; }).join(''));
      return fill(SKY, 'M0 0h320v136H0z') + fill(FAR, 'M0 46 30 20l22 14 40-30 34 30 26-14 44 26 38-32 30 22 26-14 30 24v20H0z') + fill(SNOW, 'M0 46c70-9 250-9 320 0v94H0z') + marks
        + seen.filter((o) => o.z >= AT).map(show).join('') + fill(SHADE, path([...edge(-1), ...edge(1).reverse()]) + 'Z')
        + rider(mix(POSE.ride, POSE.crouch, 0.25 + Math.abs(lean) * 0.6), { x, y: 40 + H * 27, size: 27, lean, spin: -go * 0.8, look: BEHIND }) + seen.filter((o) => o.z < AT).map(show).join('') + (note?.(t, x) || '');
    },
  };
}
const gate = (tone) => (o) => ({ ...o, draw: (x, y, k) => pole(x - o.w * k / 2, y, 1.9 * k, 1, tone) + pole(x + o.w * k / 2, y, 1.9 * k, -1, tone) });
const woods = (seed, n, gap) => { const r = rng(seed); return Array.from({ length: n }, (_, i) => ({ d: 4 + i * gap, x: (i % 2 ? 1 : -1) * r.range(3.6, 7.5), draw: (x, y, k) => tree(x, y, k * (2.6 + (i * 0.37) % 1.4)) })); };
const said = (x, y, text, size = 15) => `<text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" font-size="${size}" font-weight="800" font-family="var(--display)" style="font-stretch:88%" fill="${INK}" stroke="${YELLOW}" stroke-width="7" paint-order="stroke" stroke-linejoin="round">${text}</text>`;

// The turns of a slalom: left and right in turn, a gate or a bend every 1.3 s.
const weave = (t) => 1.75 * Math.sin(t * TAU / 2.6), WEAVE_KEYS = [0, 1, 2, 3].map((i) => [i % 2 ? 'right' : 'left', i * 1.3 + 0.22, i * 1.3 + 1.08]);

const RAIL = { on: 1.75, off: 3.05 };
const SCENES = {
  steer: () => down({ path: weave, keys: WEAVE_KEYS, things: woods(3, 12, 5.2), best: 0.62 }),
  gates: () => down({ path: weave, keys: WEAVE_KEYS, best: 0.36, things: [...woods(9, 10, 6), ...[0, 1, 2, 3].map((i) => gate(i % 2 ? '#1f66ad' : RED)({ d: (i * 1.3 + 0.65) * 9, x: i % 2 ? -1.75 : 1.75, w: 2.6 }))] }),
  near: () => down({ long: 4, path: (t) => 0.5 * smooth(0, 1.2, t) - 1.2 * smooth(1.3, 2.4, t), keys: [['left', 1.2, 1.75]], best: 1.45, things: [...woods(14, 9, 6.4), { d: 16, x: 1.22, draw: (x, y, k) => tree(x, y, 3.4 * k) }],
    note: (t, x) => (t > 1.72 && t < 3 ? said(x + 44, 62, '0.4 m') : '') }),
  tuck: () => along({ keys: [['up', 0.9, 3.2]], pace: (t) => 0.8 + 1.5 * between(1, 3.2, t, 0.8), draw: (t, p) => {
    const k = between(0.9, 3.2, t, 0.3);
    return (k > 0.4 ? streaks([[20 + (t * 300 % 60), 60, 34], [4 + (t * 340 % 70), 78, 46], [34 + (t * 280 % 50), 94, 26]]) : '') + rider(mix(POSE.ride, POSE.tuck, k), p);
  } }),
  brake: () => along({ long: 7.6, keys: [['down', 0.8, 3.7], ['jump', 5.2, 5.75]], pace: (t) => 1.7 * (1 - smooth(0.8, 2.5, t) + smooth(5.8, 7.2, t)), draw: (t, p) => {
    const k = between(0.8, 6.1, t, 0.3), s = between(0.9, 1.9, t, 0.4), down = smooth(3, 3.45, t) - smooth(5.75, 5.95, t), hop = sat((t - 5.78) / 0.62), high = 4 * hop * (1 - hop);
    const stood = mix(POSE.brake, POSE.ride, smooth(2.2, 2.8, t) * 0.6);
    return rider(mix(mix(mix(POSE.ride, stood, k), POSE.sit, down), POSE.air, high * 0.8), { ...p, y: p.y - 17 * high, spin: 72 * DEG * k, lean: (-0.42 + 0.3 * smooth(2.2, 2.8, t)) * k * (1 - down) })
      + (s > 0.05 ? `<g transform="translate(${p.x + 6} ${p.y + 7}) scale(${f1(1.5 * s)})">${fill('#fff', 'M0 0c4-9 10-8 13-15 2 4 7 3 9-3 3 5 9 5 14 2-2 5 2 8 6 9-4 2-3 6 0 9z')}</g>` : '');
  } }),
  boost: () => along({ keys: [['boost', 0.9, 3.2]], pace: (t) => 1 + 2.4 * between(1, 3.2, t, 0.6), draw: (t, p) => {
    const k = between(0.9, 3.2, t, 0.25), left = 1 - 0.85 * sat((t - 0.9) / 2.3);
    return (k > 0.3 ? stroke(YELLOW, 5, `M${f1(30 + t * 400 % 50)} 62h40M${f1(8 + t * 460 % 60)} 80h54M${f1(40 + t * 380 % 40)} 98h28`) : '') + rider(mix(POSE.ride, mix(POSE.tuck, POSE.crouch, 0.4), k), p)
      + fill(SPRUCE, 'M286 20h14v96h-14z') + fill(YELLOW, `M286 ${f1(116 - 96 * left)}h14V116h-14z`) + stroke(INK, 2.4, 'M286 39h14M286 58h14M286 78h14M286 97h14');
  } }),
  jump: () => jump({}),
  spin: () => jump({ spin: -TAU, hold: ['right'] }),
  flip: () => jump({ flip: TAU, hold: ['down'] }),
  front: () => jump({ flip: -TAU, hold: ['up'] }),
  cork: () => jump({ flip: TAU, spin: -TAU, hold: ['down', 'right'] }),
  // Once let go at the star, and once held on to for too long.
  land: () => {
    const good = jump({ spin: -TAU, hold: ['right'] }), S = OUT + 0.1;
    return {
      long: S + 4.1, best: 2.3, keys: [...good.keys, ['jump', S + 0.35, S + LIP], ['right', S + LIP + 0.06, S + DOWN]], at: (t) => good.at(t % S),
      light: (t) => { const u = t - S; return u < 0 ? good.light(t) : u < LIP + 0.1 || u > 3.9 ? null : u < 1.9 ? 'clean' : u < 2.25 ? 'perfect' : u < 2.5 ? 'sketchy' : 'crash'; },
      draw(t) {
        const u = t - S, s = u - DOWN;
        if (u < LIP + 0.02) return good.draw(u < 0 ? t : u);
        const p = glide(Math.min(u, DOWN)), spin = -1.32 * TAU * sat((u - LIP) / (DOWN - LIP)), still = RIDGE_FAR + HILL;
        if (s < 0) return still + rider(mix(POSE.air, POSE.ball, between(LIP, DOWN + 1, u, 0.3)), { ...p, size: 29, spin });
        const x = p.x + 46 * (1 - Math.exp(-2.4 * s)), y = 100 + FALL * (x - 172), over = Math.min(s * 5.5, 1.5), puff = sat(1 - s / 0.9);
        return still + rider(POSE.air, { x, y: y + 11 * Math.min(1, s * 4), tilt: p.tilt, size: 29, spin: spin + 0.5 * s, flip: -over })
          + (puff > 0 ? `<g opacity="${f1(puff)}">${stroke('#fff', 9 + 16 * s, `M${f1(p.x - 4)} ${f1(p.y - 2)}h1M${f1(p.x + 14 + 40 * s)} ${f1(p.y - 8 - 18 * s)}h1M${f1(p.x + 28 + 60 * s)} ${f1(p.y + 6 - 8 * s)}h1`)}</g>` : '');
      },
    };
  },
  wide: () => {
    const act = jump({}), still = RIDGE_FAR + HILL;
    return { ...act, best: 1.95, keys: [...act.keys, ['boost', 1.45, 2.55]], draw(t) {
      if (t < LIP || t > DOWN + 0.2) return act.draw(t);
      const k = between(1.4, 2.5, t, 0.22); return still + rider(mix(POSE.air, POSE.wide, k), { ...glide(t), size: 29, look: round(k) });
    } };
  },
  // Straight down the middle of it: up the right wall, over, down, across and up the left one.
  pipe: () => {
    const FLOOR = 124, R = 64, HIGH = 58, X = [122, 198], lip = FLOOR - HIGH, snow = `M-2 ${lip}H${X[0] - R}C${X[0] - R + 4} 104 ${X[0] - 30} ${FLOOR} ${X[0]} ${FLOOR}H${X[1]}C${X[1] + 30} ${FLOOR} ${X[1] + R - 4} 104 ${X[1] + R} ${lip}H322V140H-2z`;
    const still = RIDGE_FAR + fill(SNOW, snow) + stroke('#1f66ad', 3.4, `M-2 ${lip}H${X[0] - R}M${X[1] + R} ${lip}H322`) + stroke(SHADE, 2, [0, 1, 2, 3].map((i) => `M${X[1] + R + 14 + i * 13} ${lip - 1}v${-13 - i % 2 * 3}`).join(''));
    const wall = (k) => { const a = k * 1.45; return { x: X[1] + 63 * Math.sin(a), y: FLOOR - HIGH * (1 - Math.cos(a)) / 0.88, tilt: a }; }; // 0 the flat, 1 the lip
    const at = (t) => {
      if (t < 0.55) return { x: lerp(150, X[1], t / 0.55), y: FLOOR, tilt: 0 };
      if (t < 1.3) return wall((t - 0.55) / 0.75);
      if (t < 2.7) { const s = (t - 1.3) / 1.4, p = wall(1); return { x: p.x - 3 - 6 * Math.sin(Math.PI * s), y: p.y - 34 * 4 * s * (1 - s), tilt: p.tilt, up: Math.sin(Math.PI * s), turn: s }; }
      if (t < 3.45) return { ...wall(1 - (t - 2.7) / 0.75), back: true };
      return { x: lerp(X[1], 100, (t - 3.45) / 0.95), y: FLOOR, tilt: 0, back: true };
    };
    return {
      long: 4.4, best: 2, keys: [['right', 0, 0.35], ['up', 0.35, 1], ['jump', 0.85, 1.3]], at: (t) => { const p = at(t); return [Math.min(p.x, 268), p.y - 14]; },
      draw(t) {
        const p = at(t), up = p.up || 0, turned = p.turn ? smooth(0.1, 0.9, p.turn) : p.back ? 1 : 0;
        const pose = up ? mix(POSE.air, POSE.indy, smooth(0.35, 0.75, up)) : mix(POSE.ride, POSE.crouch, 0.35 + 0.4 * smooth(0.55, 0.8, t) * (1 - smooth(1.1, 1.3, t)));
        return still + rider(pose, { ...p, size: 25, spin: Math.PI * turned, gaze: 1 }) + (up > 0.5 ? said(clamp(p.x - 66, 40, 230), p.y + 4, `${f1(9 * up)} m`) : '');
      },
    };
  },
  // The board they write on, filling up.
  judges: () => ({
    long: 5, best: 4.6, keys: [], at: () => [0, 0],
    draw(t) {
      const got = [23, 21, 18, 14, 15], k = got.map((g, i) => Math.round(g * smooth(0.3 + i * 0.6, 1.3 + i * 0.6, t))), names = ['Height', 'Difficulty', 'Variety', 'Landings', 'Flow'], full = [25, 25, 20, 15, 15];
      const say = (x, y, text, colour, size, anchor = 'start') => `<text x="${x}" y="${y}" fill="${colour}" font-size="${size}" font-weight="800" text-anchor="${anchor}" font-family="var(--display)" style="font-stretch:82%">${text}</text>`;
      return RIDGE_FAR + fill(SPRUCE, 'M22 12h276v112H22z') + fill(YELLOW, 'M34 26h84v68H34z') + say(76, 77, k.reduce((a, b) => a + b, 0), INK, 48, 'middle') + say(76, 112, 'out of 100', FAR, 13, 'middle')
        + names.map((n, i) => say(132, 36 + i * 19.4, n, FAR, 12.5) + fill('#1c5644', `M206 ${27 + i * 19.4}h60v9h-60z`) + fill(YELLOW, `M206 ${27 + i * 19.4}h${f1(60 * k[i] / full[i])}v9H206z`) + say(290, 36 + i * 19.4, k[i], SNOW, 13, 'end')).join('');
    },
  }),
  switch: () => jump({ spin: -Math.PI, hold: ['right'], star: 1.75 }),
  grab: () => {
    const each = 1.35, order = ['indy', 'melon', 'mute', 'tail'];
    return {
      long: each * 4, best: 0.7, keys: order.map((g, i) => [g, i * each + 0.2, (i + 1) * each - 0.14]), at: () => [206, 78],
      draw(t) {
        const i = clamp(Math.floor(t / each), 0, 3), s = t - i * each, k = between(0.12, each - 0.2, s, 0.22);
        const cloud = (x, y, w) => { const X = ((x - t * 60) % 420 + 420) % 420 - 60; return stroke(SNOW, 13, `M${f1(X)} ${y}h${w}`) + stroke(SNOW, 9, `M${f1(X + 10)} ${y - 8}h${w * 0.5}`); };
        return RIDGE_FAR + cloud(40, 40, 44) + cloud(210, 26, 58) + cloud(330, 72, 36) + rider(mix(POSE.air, POSE[order[i]], k), { x: 160, y: 104 + 3 * Math.sin(t * 2.4), size: 60, flip: 0.1 * Math.sin(t * 1.7) + 0.05 });
      },
    };
  },
  grind: () => ({
    long: 4.3, best: 2.4, keys: [['jump', 0.6, 1.22], ['right', 1.95, 2.8]], at: (t) => [grindAt(t).x, grindAt(t).y - 16],
    draw(t) {
      const p = grindAt(t), k = between(1.9, 2.75, t, 0.24), low = between(0.6, 1.2, t, 0.16) + between(3.28, 3.4, t, 0.16);
      return RIDGE_FAR + fill(SNOW, 'M-2 84L322 130V140H-2z') + stroke(INK, 3.4, 'M118 88v22M226 104v22') + stroke(STEEL, 6, 'M96 84 244 105') + stroke('#fff', 1.6, 'M96 82.2 244 103.2')
        + rider(mix(mix(POSE.ride, POSE.crouch, sat(low + 0.35 * k)), POSE.brake, k * 0.6), { ...p, size: 27, spin: 74 * DEG * k });
    },
  }),
  // The pot: three moves go in, each before the line under it runs out, and then it is paid.
  combo: () => {
    const puts = [[0.5, 'Melon grab', '310', 'x1', '310'], [1.7, 'Near miss', '80', 'x1', '390'], [2.7, 'Backflip', '420', 'x2', '810']], paid = 5;
    return {
      long: 6, best: 3.2, keys: [], at: () => [0, 0],
      draw(t) {
        const n = puts.filter((q) => t >= q[0]).length, last = puts[n - 1], since = last ? t - last[0] : 0, bar = last ? 1 - sat(since / 2.3) : 0, over = t >= paid;
        const say = (x, y, text, colour, size, anchor = 'start') => `<text x="${x}" y="${y}" fill="${colour}" font-size="${size}" font-weight="800" text-anchor="${anchor}" font-family="var(--display)" style="font-stretch:82%">${text}</text>`;
        const rows = puts.slice(0, n).map((q, i) => { const k = sat((t - q[0]) / 0.16), y = 22 + i * 37; return `<g transform="translate(${f1(-20 * (1 - k))} 0)" opacity="${f1(over ? sat(1 - (t - paid) / 0.2) : k)}">${fill(i === n - 1 && since < 0.7 ? YELLOW : SPRUCE, `M14 ${y}h154v29H14z`)}${say(24, y + 21, q[1], i === n - 1 && since < 0.7 ? INK : SNOW, 17)}${say(158, y + 21, q[2], i === n - 1 && since < 0.7 ? INK : SNOW, 17, 'end')}</g>`; }).join('');
        const pot = !n ? '' : over ? fill(YELLOW, `M188 ${f1(46 - 14 * sat((t - paid) / 0.8))}h118v46H188z`) + say(247, 80 - 14 * sat((t - paid) / 0.8), '+1,620', INK, 27, 'middle')
          : fill(YELLOW, 'M188 46h42v40h-42z') + fill(SPRUCE, 'M230 46h76v40h-76z') + say(209, 76, last[3], INK, 25, 'middle') + say(268, 76, last[4], SNOW, 25, 'middle') + fill(INK, 'M188 86h118v8H188z') + fill(bar < 0.28 ? '#ff5a47' : YELLOW, `M188 86h${f1(118 * bar)}v8H188z`);
        return RIDGE_FAR + fill(SNOW, 'M0 104c80-16 200-16 320 0v36H0z') + rows + pot;
      },
    };
  },
};
function grindAt(t) {
  const rail = (x) => 82.5 + (x - 96) * 0.142, snow = (x) => 84 + (x + 2) * 0.142, tilt = -Math.atan(0.142), { on, off } = RAIL;
  const x = t < 1.22 ? lerp(-24, 78, t / 1.22) : t < on ? lerp(78, 116, (t - 1.22) / (on - 1.22)) : t < off ? lerp(116, 238, (t - on) / (off - on)) : 238 + 92 * (t - off);
  const hop = (a, b, high) => { const k = sat((t - a) / (b - a)); return 4 * high * k * (1 - k); };
  const y = t < 1.22 ? snow(x) : t < on ? lerp(snow(78), rail(116), (t - 1.22) / (on - 1.22)) - hop(1.22, on, 20) : t < off ? rail(x) : t < 3.3 ? lerp(rail(238), snow(x), smooth(off, 3.3, t)) : snow(x);
  return { x, y, tilt: tilt + (t > 1.22 && t < on ? 0.3 * (1 - (t - 1.22) / (on - 1.22)) : 0) };
}

export const scene = (id, gear) => { const s = as(gear, SCENES[id]); return { ...s, draw: (t) => as(gear, () => s.draw(t)) }; };
