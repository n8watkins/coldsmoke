// What makes a slope a competition: people along the lip, flags, nets, tents, a stand for the judges, and poles to read the height off.
// props.js lends its tools: G and S collect what is solid and what is snow, the rest are its materials and things it knows how to make.
import { rng, lerp } from './math.js';
import { wallS, DECK } from './superpipe.js';

const { atan2, PI, min, abs } = Math;

export function* dressFinals(kit, world, Q, crowd) {
  const { plan } = world, T = world.terrainAt; kit.G.ground = T;
  if (plan.superpipe) deck(kit, world, T, Q, crowd);
  yield;
  if (plan.jumps) yield* line(kit, world, T, Q, crowd);
  kit.G.ground = 0;
}

// Somebody at x, z looking at lx, lz. Lively ones wave their arms.
const stand = (crowd, r, T, x, z, lx, lz, lively = 0.7) => crowd.push([x, T(x, z) - 0.03, z, atan2(lx - x, lz - z) + r.range(-0.3, 0.3), r(), r.range(0.86, 1.06), r() < lively ? r.range(0.45, 1) : r.range(0, 0.12), 0]);
const flag = ({ G, S, PRINT, feather, bank }, T, x, z, h, k, yaw) => { S.obj(() => bank(S, T, x, z, () => 0.05, () => 0.17, 0.45, 8)); G.obj(() => feather(G, [PRINT.flagA, PRINT.flagB, PRINT.flagC][k % 3], h, h * 0.2, yaw, [x, T(x, z), z])); };

// --- The deck of a superpipe ---------------------------------------------------------------------------
function deck(kit, world, T, Q, crowd) {
  const { G, S, M, C, PRINT, netting, bank, tent } = kit, { plan } = world, pipe = plan.superpipe, r = rng(plan.seed * 17 + 3);
  const edge = (d, s, out) => pipe.x0 + s * (pipe.widthAt(d) + wallS(pipe.highAt(d)) + out), from = pipe.d0 + 40, to = pipe.end - 6;
  for (const s of [-1, 1]) {
    // A net keeps everyone off the lip. It has gaps, as they do.
    for (let d = from, k = 0; d < to; d += 46, k++) { const pts = []; for (let e = d; e <= min(d + 37, to); e += Q.low ? 9.25 : 4.625) pts.push([edge(e, s, DECK * 0.6), -e]); if (pts.length > 1) netting(G, T, pts, 1.1, k % 2 ? 0xf0501f : 0x1f66ad); }
    for (let d = from - 6, k = s > 0 ? 1 : 0; d < to; d += Q.low ? 46 : 23, k++) flag(kit, T, edge(d, s, DECK * 0.6 + 0.4), -d, 4.6, k, s * 0.2);
    for (let d = from + 14, k = 0; d < to; d += 92, k++) { const e = d + (s > 0 ? 40 : 0), x = edge(e, s, 12), hex = [C.yellow, C.red, C.blue][(k + (s > 0 ? 1 : 0)) % 3]; if (e < to) G.obj(() => tent(G, [x, T(x, -e), -e], -s * PI / 2, hex, [PRINT.boardA, PRINT.boardB, PRINT.boardC, PRINT.boardD][k % 4], Q)); }
  }
  // People in bunches, thicker towards the bottom, where it ends.
  const n = Q.low ? 72 : 190; let d = from, s = 1;
  for (let i = 0; i < n; i++) {
    if (i % 6 === 0) { d = lerp(from + 4, to, r() ** 0.8); s = -s; }
    const e = d + r.range(-3.6, 3.6), x = edge(e, s, DECK * 0.6 + 0.55 + r() ** 1.5 * 2.6);
    stand(crowd, r, T, x, -e, pipe.x0 + r.range(-3, 3), -e + r.range(4, 22), 0.75);
  }
  // Height poles: a ring for every metre above the lip, a yellow one for every five.
  for (const [k, at] of [0.24, 0.5, 0.78].entries()) {
    const e = lerp(from, to, at), side = k % 2 ? 1 : -1, x = edge(e, side, DECK * 0.6 - 0.35), y = T(x, -e); S.obj(() => bank(S, T, x, -e, () => 0.1, () => 0.25, 0.6, 9));
    G.obj(() => { for (let h = 0; h < 13; h++) { G.pen(M.PAINT, h % 5 === 4 ? C.yellow : h % 2 ? C.snow : C.red, 0.45).thin(0.07); const w = h % 5 === 4 ? 0.16 : 0.075; G.cyl([x, y + h, -e], [x, y + h + 1, -e], w, w, Q.low ? 6 : 9, 2); } });
  }
  judges(kit, world, T, edge(pipe.end - 34, 1, 13.5), -(pipe.end - 34), pipe.x0, Q, crowd, r);
}

// --- The line of jumps ----------------------------------------------------------------------------------
function* line(kit, world, T, Q, crowd) {
  const { plan, kickers } = world, { netting, G } = kit, r = rng(plan.seed * 17 + 3), cx = (d) => plan.at(plan.cx, d), last = plan.jumps.length - 1;
  for (const [i, j] of plan.jumps.entries()) {
    const off = j.w / 2 + 2, k = kickers.reduce((a, b) => (abs(-b.z - j.d) < abs(-a.z - j.d) ? b : a)), out = (e) => plan.at(plan.W, e);
    for (const s of [-1, 1]) {
      if (!k.mega) for (const back of i < 2 ? [1.5] : [1.5, 10]) flag(kit, T, cx(j.d - back) + s * off, -(j.d - back), 4.4 + i * 0.6, i + (s > 0), 0.12);
      // Where the landing starts, so that it can be seen from the run-in, and people beside it.
      const near = j.d + j.far * 0.42; flag(kit, T, cx(near) + s * (j.w / 2 + 5), -near, 3.6, i + 1, 0.12);
      const pts = []; for (let e = near + 3; e <= near + 24 + i * 5; e += Q.low ? 8 : 4) pts.push([cx(e) + s * (out(e) - 5), -e]);
      if (i > 1 || s > 0) {
        netting(G, T, pts, 1.1, 0xf0501f);
        const n = Math.round((Q.low ? 3 : 7) + i * (Q.low ? 1 : 3)); for (let m = 0; m < n; m++) { const e = near + 4 + r() * (18 + i * 5), x = cx(e) + s * (out(e) - 4.4 + r() * 2.2); stand(crowd, r, T, x, -e, cx(j.d), -(j.d + 6), i === last ? 0.9 : 0.6); }
      }
      yield;
    }
  }
  if (plan.cloud?.below) return; // no finish down there: the run goes on (chain.js)
  // More of them round the finish than anywhere else on the mountain.
  const f = plan.marks.finish, n = Q.low ? 20 : 60;
  for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1, o = r.range(-34, 26), x = cx(f + o) + s * (17.4 + r() ** 1.4 * 6 + (o < -10 ? 1.6 : 0) + (o > 10 ? 1.4 : 0)); stand(crowd, r, T, x, -(f + o), cx(f), -(f - 30), 0.85); }
  const d = f - 40; judges(kit, world, T, cx(d) + 26, -d, cx(d), Q, crowd, r);
}

// --- The judges' stand: a hut on legs with an open front, and five of them behind the table ----------------
function judges({ G, S, M, C, PRINT, bank }, world, T, x, z, look, Q, crowd, r) {
  const yaw = look < x ? -PI / 2 : PI / 2, y = T(x, z), up = 2.3, w = 6.4, l = 2.8, sn = Math.sin(yaw), cs = Math.cos(yaw);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.obj(() => bank(S, T, x + cs * a * w * 0.46 + sn * b * l * 0.45, z - sn * a * w * 0.46 + cs * b * l * 0.45, () => 0.1, () => 0.2, 0.5, 8));
  G.obj(() => G.at([x, y, z], yaw, () => { // the front looks towards +z
    G.pen(M.WOOD, C.dark, 0.1, 0.6); for (const a of [-1, 1]) for (const b of [-1, 1]) G.box(a * w * 0.46, up / 2 + 0.9, b * l * 0.45, 0.16, up + 3.9, 0.16, 0.012, 1);
    G.pen(M.WOOD, 0x9a6a3c, 0.2); G.box(0, up, 0, w, 0.14, l, 0.012, 0); G.box(0, up + 1.3, -l * 0.46, w, 2.4, 0.06, 0.01, 0); for (const a of [-1, 1]) G.box(a * w * 0.49, up + 0.75, 0, 0.06, 1.3, l * 0.9, 0.01, 2);
    G.pen(M.PAINT, C.spruce, 0.5); G.box(0, up + 2.72, 0.12, w + 0.7, 0.12, l + 0.9, 0.02); G.pen(M.SNOW, 0xffffff, 0.4); G.box(0, up + 2.86, 0.12, w + 0.6, 0.16, l + 0.8, 0.07);
    G.pen(M.WOOD, 0x9a6a3c, 0.2); G.box(0, up + 0.86, l * 0.3, w * 0.94, 0.06, 0.6, 0.01, 0);
    G.at([0, up + 0.45, l * 0.47], 0, () => G.panel(PRINT.boardC, w, w * 0.14, { thick: 0.05, two: false, back: C.dark }));
    G.pen(M.LAMP, 0xffd9a0, 0.6); for (const a of [-1.6, 1.6]) G.box(a, up + 2.6, 0.1, 0.7, 0.06, 0.16, 0.01); G.lamp([0, up + 2.4, 0.3], 9, 2);
  }));
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 1.15; crowd.push([x + cs * a - sn * 0.35, y + up + 0.05, z - sn * a - cs * 0.35, yaw + r.range(-0.25, 0.25), r(), r.range(0.92, 1.04), r.range(0, 0.1), up + 0.05]); }
}
