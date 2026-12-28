// The loading picture: the trail map from the wall of a lift station, come alive. Two riders come down it towards you, and what stands behind
// them is how far loading is: at the start the bare tip they have just left, then a wood, at the end the village with the whole mountain above it.
//
// It is a small world of its own, apart from the game, because it has to run while the game is still being made: on a thread of its own (the end
// of this file), and on nothing but this one file. projector.js puts it on the page. Everything is flat enamel, in the colours of the signs, but it stands
// in a real space of metres: x to the right as you look up the hill, y up, d downhill. The camera goes backwards down the hill in front of them.

const { sin, cos, abs, min, max, hypot, floor, PI, sqrt, atan2 } = Math, TAU = 2 * PI;
const sat = (x) => min(1, max(0, x)), lerp = (a, b, t) => a + (b - a) * t, ramp = (a, b, x) => { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const turn = (v, k, a) => { const c = cos(a), s = sin(a), x = cross(k, v), q = dot(k, v) * (1 - c); return [v[0] * c + x[0] * s + k[0] * q, v[1] * c + x[1] * s + k[1] * q, v[2] * c + x[2] * s + k[2] * q]; };
function dice(seed) { let a = seed | 0; const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; r.range = (a, b) => a + (b - a) * r(); return r; }
// A value that goes after another one like something with weight: k how stiff, b how soon it comes to rest (1: without going past).
const spring = (s, to, k, b, dt) => { s[1] += (k * k * (to - s[0]) - 2 * b * k * s[1]) * dt; s[0] += s[1] * dt; return s[0]; };

const INK = '#0b211b', SNOW = '#f4f8fb', LOW = '#dbe7f1', SHADE = '#93b4d9', YELLOW = '#ffc21a', ORANGE = '#f0741f', FIR = ['#2f6a5e', '#28604f', '#1c5644', '#164a3b', '#123c30'], FIR_LIT = ['#437d70', '#397563', '#2b6b57', '#226049', '#1a4f3e'];
const STEEP = 0.45, SPEED = 13.5, RAMP = 5.5, CREST = 62;
// Whoever has not chosen anything yet, and whoever rides along: the first and the last of the finished outfits in looks.js.
export const FIRST = { main: '#f24b33', second: '#f6e7ca', accent: '#07606c', pant: '#1c2a4a', pant2: '#111a30', shell: '#f1e7d3', shell2: '#ee4f3a', neck: '#0d626d', pack: '#085864', pack2: '#efa83a', mitt: '#e8cf9d', boot: '#d8ccb6', boot2: '#272d39', lensA: '#ff7412', lensB: '#8a1fe0', ink: '#0a2f3a', board: ['#ffb545', '#f0573e', '#a5264e', '#0b5560', '#f8ead0'], cut: 0, head: 'helmet', back: 'pack' };
export const MATE = { main: '#5a279f', second: '#14b8b2', accent: '#ff3a86', pant: '#21203b', pant2: '#5a279f', shell: '#f7f2ea', shell2: '#ff3a86', neck: '#ffc736', pack: '#ffc736', pack2: '#ff3a86', mitt: '#ff3a86', boot: '#f7f2ea', boot2: '#14b8b2', lensA: '#ff6fae', lensB: '#ffb92e', ink: '#21203b', board: ['#ffc736', '#ff7a3c', '#ff3a86', '#5a279f', '#14b8b2'], cut: 3, head: 'helmet', back: 'pack' };

// What is done over a kicker: about which axis (sideways, up, along), how far round, and what is held on to.
const TRICKS = [
  { axis: [1, 0, 0], by: TAU, grab: 'melon' }, { axis: [0, 1, 0], by: 3 * PI, grab: 'indy' }, { axis: [0, 1, 0.1], by: 0.7, back: 1, grab: 'method' },
  { axis: [0.62, 0.78, 0], by: 2 * TAU, grab: 'mute' }, { axis: [1, 0, 0], by: -TAU, grab: 'indy' }, { axis: [0, 1, 0], by: -TAU, grab: 'tail' }, { axis: [-0.5, 0.86, 0], by: -3 * PI, grab: 'melon' },
];

export class Poster {
  constructor({ look = null, gear = 'board', mate = null, seed = 5, p = 0 } = {}) {
    const r = this.r = dice(seed); Object.assign(this, { t: 0, p, q: p, qv: 0, knots: [], jumps: [], things: [], banks: [], bits: [], laid: 0, side: 1, turns: 3, next: 0, tint: null });
    this.knots.push({ d: -90, x: 0 }); for (let d = -76, s = 1; d < 12; d += 15.5, s = -s) this.knots.push({ d, x: s * 3.4 }); // the line they have left behind them already
    this.side = this.knots.at(-1).x > 0 ? 1 : -1;
    this.riders = [new Rider(0, 0), new Rider(9.5, 1)]; this.d = 0; this.wear(look, gear, mate);
    this.cam = { x: [0, 0], az: [0.1, 0], dist: [6.2, 0], h: [1.5, 0], lift: [0, 0], roll: [0, 0], shake: 0 };
    this.flakes = Array.from({ length: 46 }, () => [r.range(-9, 9), r.range(-2, 7), r.range(0, 18), r.range(0.012, 0.03)]);
    this.ahead(); for (let i = 0; i < 90; i++) this.step(1 / 60); // so that the first picture is one from the middle of it
  }
  wear(look, gear, mate) {
    const a = this.riders; a[0].o = { ...FIRST, ...look }; a[0].ski = gear === 'ski'; a[1].o = { ...(mate || (a[0].o.main === MATE.main ? FIRST : MATE)), back: 'pack' }; a[1].ski = false;
    const t = look?.trail; this.tint = Array.isArray(t) ? `rgb(${t.map((c) => floor(255 * min(1, c) ** 0.45))})` : t || null; // the snow behind them can have a colour
  }

  // ---- The hill -----------------------------------------------------------------------------------

  // Lay the line, and what stands beside it, as far as anybody can see. What is put down is what grows at that height, which is how far loading is.
  ahead() {
    const { r, knots, jumps } = this, far = this.d + 44;
    while (knots.at(-1).d < far) {
      const { d, x } = knots.at(-1);
      if (this.turns-- > 0) { this.side = -this.side; knots.push({ d: d + r.range(14.5, 18), x: this.side * r.range(2.9, 4.4) }); continue; }
      const lip = d + 19, fly = r.range(18, 21), n = jumps.length, x1 = x * 0.25; knots.push({ d: d + 12, x: x1 }, { d: lip + fly + 5, x: x1 });
      jumps.push({ d: lip, fly, h: 1.5, x: x1, tricks: [TRICKS[n % TRICKS.length], TRICKS[(n * 3 + 2) % TRICKS.length]] }); this.turns = 2 + floor(r() * 2.99); this.side = r() < 0.5 ? -1 : 1;
    }
    for (const j of jumps) if (!j.laid) { j.laid = true; this.things.push({ kind: 'kicker', d: j.d, x: j.x, j }); j.end = this.ground(j.x, j.d + j.fly); }
    for (; this.laid < this.d + 22; this.laid += 1.5) this.plant(this.laid);
    if (!this.back) { this.back = true; for (let d = -80; d < 0; d += 1.5) this.plant(d); }
  }
  plant(d) {
    const { r, things } = this, q = this.q, wood = ramp(0.1, 0.36, q) * (1 - 0.55 * ramp(0.82, 0.95, q)), town = ramp(0.84, 0.92, q), put = (kind, x, more) => things.push({ kind, d: d + r.range(0, 1.5), x, v: r(), ...more });
    this.banks[floor((d + 100) / 6)] ??= lerp(-0.2, 0.24, ramp(0.06, 0.34, q));
    const n = this.jumps.findIndex((j) => d > j.d - 8 && d < j.d + 24), seen = n < 0 ? null : this.jumps[n].x + (n % 2 ? 7 : -7); // from where a jump is watched
    const free = (x, room) => abs(x - this.x(d + 0.7)) > room && abs(x - this.x(d + 0.7) * 0.5) > room + 0.6 && (seen == null || abs(x - seen) > 3.4);
    const some = (n) => floor(n + r());
    for (let i = some(0.25 + 2.9 * wood); i-- > 0;) { const x = (r() < 0.5 ? -1 : 1) * (6 + 38 * r() ** 1.2), s = r.range(4.6, 8.6) * (0.55 + 0.45 * wood); if (free(x, 1.4 + s * 0.17)) put('fir', x, { s }); }
    if (abs(this.x(d) - this.x(d + 1.5)) < 0.13 && abs(this.x(d)) > 2 && wood > 0.2 && r() < 0.8) put('fir', this.x(d) + Math.sign(this.x(d)) * 2.9, { s: r.range(5.5, 7.5) }); // the one they go round
    for (let i = some(1.1); i-- > 0;) put('drift', r.range(-16, 16), { s: r.range(1.6, 4.6) });
    for (let i = some(0.3 * (1 - wood)); i-- > 0;) { const x = r.range(-24, 24); if (free(x, 2.6)) put('rock', x, { s: r.range(0.7, 2) }); }
    if (floor(d / 9) !== floor((d + 1.5) / 9) && town < 0.5) for (const s of [-1, 1]) if (wood < 0.6 || s > 0) put('pole', s * 7.4, { s });
    if (floor(d / 26) !== floor((d + 1.5) / 26) && q > 0.12) things.push({ kind: 'mast', d: floor((d + 1.5) / 26) * 26, x: -11.5 });
    if (town > 0.1 && floor(d / 10) !== floor((d + 1.5) / 10)) for (const s of [-1, 1]) put('house', s * r.range(9.5, 13), { s: r.range(4.4, 6), v: r() });
  }
  // Where the line runs, how high the snow lies, and where whoever is on the line is: on it, or in the air above it.
  knot(d) { const { knots } = this; let i = knots.length - 2; while (i > 0 && knots[i].d > d) i--; return i; }
  x(d) { const i = this.knot(d), a = this.knots[i], b = this.knots[i + 1] || a, u = sat((d - a.d) / (b.d - a.d || 1)); return lerp(a.x, b.x, 0.5 - 0.5 * cos(PI * u)); }
  ground(x, d) {
    const i = (d + 100) / 6, k = floor(i), a = this.banks[k] ?? this.banks.at(-1) ?? -0.2, b = this.banks[k + 1] ?? a, side = max(0, abs(x) - 7);
    return -STEEP * d + 0.55 * sin(d / 17) + 0.22 * sin(d / 7.3 + x * 0.12) + lerp(a, b, i - k) * side * side / (side + 7);
  }
  flight(d) { for (let i = this.jumps.length; i-- > 0;) { const j = this.jumps[i]; if (d > j.d - RAMP && d < j.d + j.fly) return j; } return null; }
  at(d) {
    const x = this.x(d), j = this.flight(d); let y = this.ground(x, d); if (!j) return { x, y, u: -1, j };
    if (d <= j.d) return { x, y: y + j.h * ((d - j.d + RAMP) / RAMP) ** 1.8, u: -1, j };
    const lip = this.ground(j.x, j.d) + j.h, s = 0.08, e = d - j.d, k = (lip + s * j.fly - j.end) / j.fly ** 2; return { x, y: lip + s * e - k * e * e, u: e / j.fly, j };
  }

  // ---- The ride -----------------------------------------------------------------------------------

  step(dt) {
    const { riders: [me], cam, r } = this, u = me.u; this.t += dt;
    this.qv = lerp(this.qv, sat(this.p) - this.q, 1 - Math.exp(-dt * 11)); this.q += this.qv * min(1, dt * 2.6); // goes after the bar, softly
    const slow = u > 0 ? 1 - 0.5 * ramp(0.05, 0.3, u) * (1 - ramp(0.62, 0.95, u)) : 1; dt *= slow; this.d += SPEED * dt; this.ahead();
    for (const a of this.riders) a.step(this, dt, this.d - a.lag);
    const X = this.x(this.d), j = this.flight(this.d + 14) || this.flight(this.d), air = u > 0 ? sin(PI * sat(u)) : 0, way = j ? (this.jumps.indexOf(j) % 2 ? 1 : -1) : sin(this.t * 0.31);
    spring(cam.x, this.x(this.d + 6) * (this.tall ? 1 : 0.78), this.tall ? 4.2 : 3.4, 1, dt); spring(cam.az, j ? way * (u > 0 ? 0.36 : 0.68) : way * 0.16, 2.2, 1, dt); spring(cam.dist, j ? (u > 0 ? 4.7 : 11) : 5.5 + 0.7 * sin(this.t * 0.47), j ? 3.6 : 2.2, 1, dt);
    spring(cam.h, j ? (u > 0 ? 1.1 : 1.9) : 1.12 + 0.2 * sin(this.t * 0.6), 2, 1, dt); spring(cam.lift, air, 5, 0.9, dt); spring(cam.roll, -me.lean[0] * 0.05, 3, 1, dt); cam.shake *= Math.exp(-dt * 7);
    for (const f of this.flakes) { f[0] += dt * (0.5 + 0.5 * sin(this.t + f[3] * 900)); f[1] -= dt * 0.8; f[2] += SPEED * dt * 0.75; if (f[2] > 18) { f[2] -= 18; f[0] = r.range(-9, 9); f[1] = r.range(-1, 7); } if (f[1] < -2.5) f[1] += 9; }
    this.bits = this.bits.filter((b) => { b.v[1] -= 7.5 * dt; const k = Math.exp(-dt * 1.6); b.v = [b.v[0] * k, b.v[1], b.v[2] * k]; b.p = add(b.p, b.v, dt); return (b.a += dt) < b.life; });
    const gone = this.d - 118; this.things = this.things.filter((o) => o.d > gone); while (this.knots[2]?.d < gone) this.knots.shift();
  }
  spray(p, v, size, life) { if (this.bits.length < 300) this.bits.push({ p, v, size, life, a: 0, hue: this.r() }); }

  // ---- The picture --------------------------------------------------------------------------------

  // From the hill to the page. Up and down is a shift of the picture and not a tilt of the camera, so every tree stands straight, as on a poster.
  frame(W, H) {
    const { cam, riders: [me] } = this, tall = W < H, f = (tall ? 0.94 : 0.86) * sqrt(W * H), ax = W * (tall ? 0.5 : 0.6), ay = H * (tall ? 0.79 : 0.82), D = cam.dist[0], a = cam.az[0], c = cos(a), s = sin(a);
    const X = cam.x[0] + D * s, d = this.d + D * c, Y = max(this.ground(X, d) + cam.h[0], this.ground(X, d + 1.5) + 0.7), foot = this.ground(this.x(this.d), this.d), up = lerp(foot, me.O[1], 0.62);
    const cy = ay + f * (up - Y) / D + cam.shake * 9 * sin(this.t * 55);
    // depth, page x, page y
    this.to = (p) => { const x = p[0] - X, z = d - p[2], w = z * c - x * s, k = f / max(w, 0.05); return [ax + (x * c + z * s) * k, cy - (p[1] - Y) * k, w]; };
    this.eye = [X, Y, d]; Object.assign(this, { W, H, f, ax, tall, cy, a, c, s, D });
    this.off = (side, w) => [X + side * c - w * s, 0, d - w * c - side * s]; // the point of the hill so far to the side and so far away
  }
  draw(g, W, H) {
    this.frame(W, H); const { f, ax, cy, to, eye } = this; g.save(); g.lineJoin = g.lineCap = 'round';
    this.sky(g); g.translate(ax, H * 0.6); g.rotate(this.cam.roll[0]); g.translate(-ax, -H * 0.6); this.massif(g);
    const list = []; for (const o of this.things) { const p = [o.x, this.ground(o.x, o.d), o.d], q = to(p); if (q[2] > (o.kind === 'mast' ? 1.4 : 0.9) && q[2] < 100 && abs(q[0] - W / 2) < W * 0.5 + 8 * f / q[2]) list.push({ o, p, q, z: q[2] }); }
    list.sort((a, b) => b.z - a.z);
    for (const e of list) if (e.z > CREST && e.o.kind === 'fir') { e.q[1] += this.sink(e.z) * f / e.z; this.fir(g, e); }
    this.snowfield(g);
    for (const e of list) if (e.o.kind === 'drift' && e.z < CREST) this.drift(g, e);
    this.line(g); this.shadows(g, list);
    for (const a of this.riders) list.push({ rider: a, z: to(a.H)[2] });
    for (const b of this.bits) list.push({ b, z: to(b.p)[2] });
    const m = this.things.filter((o) => o.kind === 'mast').map((o) => o.d).sort((a, b) => a - b); for (let i = 1; i < m.length; i++) list.push({ rope: [m[i - 1], m[i], m[i] / 26], z: min(CREST - 1, this.eye[2] - (m[i] + m[i - 1]) / 2) });
    list.sort((a, b) => b.z - a.z); let run = [];
    const flush = () => { if (run.length) this.puffs(g, run); run = []; };
    for (const e of list) {
      if (e.b) { if (e.z > 0.6) run.push(e); continue; } if (e.o && (e.z > CREST || e.o.kind === 'drift')) continue;
      flush(); if (e.rope) this.rope(g, e); else if (e.rider) { if (e.z > 1) e.rider.draw(g, this); } else this[e.o.kind](g, e);
    }
    flush();
    g.fillStyle = '#fff'; g.beginPath(); for (const [x, y, z, r] of this.flakes) { const q = to([eye[0] + x, eye[1] + y, eye[2] - z]), k = r * f / q[2]; if (q[2] < 0.7) continue; g.moveTo(q[0] + k, q[1]); g.arc(q[0], q[1], k, 0, TAU); } g.fill();
    g.restore();
  }
  shape(g, pts, colour, line = 0, ink = INK) { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); if (line) { g.strokeStyle = ink; g.lineWidth = line * 2; g.stroke(); } if (colour) { g.fillStyle = colour; g.fill(); } }

  // Bands of enamel, the sun, and the far range, all so far away that only turning moves them.
  sky(g) {
    const { W, H, f, ax, cy, a, q } = this, y = (e) => cy - e * f; g.fillStyle = '#8fb7dc'; g.fillRect(-9, -9, W + 18, H + 18);
    g.fillStyle = '#b9d3e6'; g.fillRect(-9, y(0.80), W + 18, H * 2); g.fillStyle = '#ffdf9e'; g.fillRect(-9, y(0.57), W + 18, H * 2);
    g.fillStyle = '#dbe7f1'; for (const [x, e, w] of CLOUDS) { const X = ax + (x + a) * f + this.t * 2.2, Y = y(e), k = w * f; g.beginPath(); g.moveTo(X - k, Y); g.quadraticCurveTo(X - k * 0.5, Y - k * 0.12, X - k * 0.1, Y - k * 0.1); g.quadraticCurveTo(X + k * 0.2, Y - k * 0.26, X + k * 0.5, Y - k * 0.1); g.quadraticCurveTo(X + k * 0.8, Y - k * 0.1, X + k, Y); g.fill(); }
    g.fillStyle = YELLOW; g.beginPath(); g.arc(ax + (0.47 + a) * f, y(lerp(0.6, 0.69, q)), f * 0.082, 0, TAU); g.fill();
  }
  massif(g) {
    const { W, H, f, ax, cy, a, q, tall } = this, big = tall ? 1.3 : 1, top = min(0.4 + big * lerp(0.2, 0.46, ramp(0, 1, q) * 0.5 + q * 0.5), (cy - H * 0.07) / f), x = ax + a * f, y = cy - top * f;
    const k = f / 828; g.save(); g.translate(x, cy - 0.40 * f); g.scale(k, k); g.fillStyle = '#c9dcea'; for (const s of [-1480, 0, 1480]) { g.save(); g.translate(s, 0); g.fill(RANGE); g.restore(); } g.restore();
    const s = k * big * 2.5 ** (1 - q) * 0.62 ** q, thick = 1 / (s / k) ** 0.8; this.meet = x + s * runX((cy - this.edge * f - y) / s); g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = SNOW; g.fill(PEAK); g.fillStyle = SHADE; g.fill(PEAK_SHADE); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = 14 * thick; if (this.shown != null) g.setLineDash([this.shown * 1.25 * (cy - this.edge * f - y) / s, 1e5]); g.stroke(RUN); g.strokeStyle = YELLOW; g.lineWidth = 7.6 * thick; g.stroke(RUN);
    g.setLineDash([]); g.fillStyle = FIR_LIT[0]; g.fill(WOODS[0]); g.fillStyle = FIR[1]; g.fill(WOODS[1]); g.restore();
  }
  // How high the edge of the hill stands, straight ahead.
  get edge() { let e = 0; for (let z = 40; z < CREST + 16; z += 4) { const o = this.off(0, z); e = max(e, (this.ground(o[0], o[2]) - this.sink(z) - this.eye[1]) / z); } return e; }
  // The hill bends away in the distance, so that it has an edge for the mountain to stand behind.
  sink(z) { z = max(0, z - CREST + 6); return z * z * 0.0045; }
  snowfield(g) {
    const { W, H, f, ax, cy, eye } = this, n = 44; g.beginPath(); g.moveTo(-20, H + 60);
    for (let i = 0; i <= n; i++) {
      const sx = -20 + (W + 40) * i / n, m = (sx - ax) / f; let best = H; for (let z = 14; z < 84; z += 7) { const o = this.off(m * z, z); best = min(best, cy - (this.ground(o[0], o[2]) - this.sink(z) - eye[1]) * f / z); } g.lineTo(sx, best);
    }
    g.lineTo(W + 20, H + 60); g.fillStyle = SNOW; g.fill();
  }
  onto(x, d, up = 0) { return this.to([x, this.ground(x, d) + up, d]); }
  drift(g, { o, z }) {
    const { x, d, s, v } = o, pts = []; if (z < 2) return;
    if (v > 0.55) return z > 9 && this.shape(g, [this.onto(x, d - s * 0.5), this.onto(x + 0.05, d), this.onto(x, d + s * 0.4), this.onto(x - 0.05, d)], LOW);
    for (let i = 0; i <= 6; i++) { const u = i / 6; pts.push(this.onto(x + (u - 0.5) * s, d - 0.35 * s * sin(PI * u) * (0.4 + 0.6 * v))); } for (let i = 5; i > 0; i--) { const u = i / 6; pts.push(this.onto(x + (u - 0.5) * s, d + 0.22 * s * sin(PI * u) * v * 1.8)); }
    this.shape(g, pts, LOW);
  }
  // The line they leave: on the snow it lies flat, over a jump it goes on through the air, and where the hill ends it meets the one on the mountain.
  line(g) {
    const pts = [], { eye, f, ax, riders: [me] } = this, away = eye[2] - CREST + 3, end = (this.meet - ax) * CREST / f + this.off(0, CREST)[0]; let last = null;
    for (let d = this.d; d > away; d -= max(0.3, (eye[2] - d) * 0.04)) {
      const a = this.at(d), z = eye[2] - d, x = lerp(a.x, end, ramp(18, CREST - 6, z)), b = last || [x - this.x(d + 0.3) + a.x, 0, d + 0.3], h = unit([b[0] - x, 0, b[2] - d]), near = 1 - ramp(0, 3.4, this.d - d), p = [x, a.y - this.sink(z) + 0.02, d]; if (a.u > 0) for (const i of [0, 1]) p[i] = lerp(p[i], me.O[i], near); last = p; pts.push([p, h, a.u > 0, (1 + z / 34) * (me.u > 0 ? 1 - near * 0.8 : 1)]);
    }
    for (const [w, colour] of [[0.2, INK], [0.108, YELLOW]]) {
      const L = [], R = []; let was = null; for (const [p, h, air, k] of pts) {
        const m = this.to(p); if (m[2] < 0.7) continue; let s = w * k, a = this.to([p[0] + h[2] * s, p[1], p[2] - h[0] * s]), b = this.to([p[0] - h[2] * s, p[1], p[2] + h[0] * s]);
        if (air) { const n = was ? unit([was[1] - m[1], m[0] - was[0], 0]) : [1, 0, 0]; s *= f / m[2] * 0.6; a = [m[0] - n[0] * s, m[1] - n[1] * s]; b = [m[0] + n[0] * s, m[1] + n[1] * s]; } was = m; L.push(a); R.push(b);
      }
      this.shape(g, L.concat(R.reverse()), colour);
    }
  }
  // All of them in one go, so that two that lie on each other are no darker than one.
  shadows(g, list) {
    const at = (x, d, h, side = 0) => this.onto(x - 0.95 * h + side, d + 0.42 * h); g.beginPath(); const poly = (pts) => { if (pts.every((p) => p[2] > 0.6)) { pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); } };
    for (const { o, z } of list) {
      if (z > CREST) continue; const { x, d, s } = o;
      if (o.kind === 'fir') poly([at(x, d, 0, -s * 0.05), at(x, d, s * 0.12, -s * 0.24), at(x, d, s * 0.98), at(x, d, s * 0.12, s * 0.24), at(x, d, 0, s * 0.05)]);
      else if (o.kind === 'pole') poly([at(x, d, 0, -0.06), at(x, d, 1.5, -0.06), at(x, d, 1.5, 0.06), at(x, d, 0, 0.06)]); else if (o.kind === 'house') poly([at(x, d, 0, -s / 2), at(x, d, s * 0.5, -s / 2), at(x, d, s * 0.95), at(x, d, s * 0.5, s / 2), at(x, d, 0, s / 2)]);
      else if (o.kind === 'mast') poly([at(x, d, 0, -0.2), at(x, d, 8, -0.2), at(x, d, 8, 0.2), at(x, d, 0, 0.2)]); else if (o.kind === 'rock') poly([at(x, d, 0, -s * 0.5), at(x, d, s * 0.7), at(x, d, 0, s * 0.5)]);
      else if (o.kind === 'kicker') poly([at(x, d, 0, -2), at(x, d, o.j.h, -2), at(x, d, o.j.h, 2), at(x, d, 0, 2)]);
    }
    g.fillStyle = 'rgba(100, 146, 205, .5)'; g.fill();
    for (const a of this.riders) a.shadow(g, this);
  }
  fir(g, { o, q: [x, y, z] }) {
    const { s, v } = o, k = s * this.f / z, n = z > 46 ? 0 : z > 30 ? 1 : z > 17 ? 2 : z > 8 ? 3 : 4, shapes = FIRS[floor(v * FIRS.length)]; g.save(); g.translate(x, y); g.scale(v > 0.5 ? k : -k, k); const lit = v > 0.5 ? 1 : 0;
    if (z < 30) { g.fillStyle = INK; g.fillRect(-0.022, -0.1, 0.044, 0.12); }
    g.fillStyle = FIR[n]; g.fill(shapes[0]); if (z < 60) { g.fillStyle = FIR_LIT[n]; g.fill(shapes[1 + lit]); } if (z < 40) { g.fillStyle = v > 0.35 ? SNOW : LOW; g.fill(shapes[3]); } g.restore();
  }
  rock(g, { o, q: [x, y, z] }) {
    const k = o.s * this.f / z, v = o.v, m = (pts) => pts.map(([a, b]) => [x + (v > 0.5 ? a : -a) * k, y - b * k]);
    this.shape(g, m([[-0.6, -0.06], [-0.5, 0.35], [-0.18, 0.72], [0.12, 0.62], [0.42, 0.3], [0.6, -0.06]]), '#5d6f80'); this.shape(g, m([[0.12, 0.62], [0.42, 0.3], [0.6, -0.06], [0.1, -0.06], [0.2, 0.3]]), '#7a8da0'); this.shape(g, m([[-0.5, 0.35], [-0.18, 0.76], [0.12, 0.68], [0.4, 0.34], [0.14, 0.44], [-0.04, 0.38], [-0.24, 0.5]]), SNOW);
  }
  pole(g, { o, q: [x, y, z] }) { const k = this.f / z, w = 0.045 * k, h = 1.5 * k; this.shape(g, [[x - w, y], [x - w, y - h], [x + w, y - h], [x + w, y]], ORANGE); g.fillStyle = SNOW; g.fillRect(x - w, y - h * 0.62, 2 * w, h * 0.16); if (o.s > 0 || z < 30) this.shape(g, [[x + w, y - h], [x + w + 0.42 * k, y - h * 0.86], [x + w, y - h * 0.72]], o.v > 0.5 ? YELLOW : ORANGE); }
  mast(g, { q: [x, y, z] }) {
    const k = this.f / z, b = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(x + x0 * k, y - y1 * k, (x1 - x0) * k, (y1 - y0) * k); }; b(-0.2, -0.3, 0.2, 8.2, '#7a909e'); b(-0.2, -0.3, -0.05, 8.2, '#e3ebf0'); b(-1.5, 7.9, 1.5, 8.2, '#48606c'); b(-0.42, 1.4, 0.42, 2.2, YELLOW);
  }
  // The lift goes up on one side: a rope from mast to mast, and chairs on it.
  rope(g, { rope: [a, b, i] }) {
    g.strokeStyle = '#48606c'; for (const s of [-1.45, 1.45]) {
      const at = (u) => this.to([-11.5 + s, lerp(this.ground(-11.5, a), this.ground(-11.5, b), u) + 8.1 - 3.2 * u * (1 - u), lerp(a, b, u)]), pts = []; for (let u = 0; u < 1.01; u += 0.1) { const p = at(u); if (p[2] > 1.4) pts.push(p); }
      if (pts.length > 1) { g.lineWidth = max(0.7, 0.05 * this.f / pts[pts.length >> 1][2]); g.beginPath(); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke(); }
      const [x, y, z] = at(((this.t * 0.08 * Math.sign(s) + i * 0.37) % 1 + 1) % 1), k = this.f / z, box = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(x + x0 * k, y + y0 * k, (x1 - x0) * k, (y1 - y0) * k); }; if (z < 2.5) continue;
      box(-0.03, 0, 0.03, 1.2, '#48606c'); box(-0.75, 1.2, 0.75, 1.85, FIR[4]); box(-0.8, 1.85, 0.8, 2.05, INK);
    }
  }
  house(g, { o, q: [x, y, z] }) {
    const k = o.s * this.f / z, m = (pts) => pts.map(([a, b]) => [x + a * k, y - b * k]), wall = ['#8a4a2c', '#a8421f', '#6d4a34'][floor(o.v * 3)], w = (a, b) => { this.shape(g, m([[a, b], [a + 0.13, b], [a + 0.13, b + 0.14], [a, b + 0.14]]), YELLOW, max(0.8, 0.012 * k)); };
    this.shape(g, m([[-0.42, -0.1], [-0.42, 0.42], [0, 0.72], [0.42, 0.42], [0.42, -0.1]]), wall); this.shape(g, m([[-0.42, -0.1], [-0.42, 0.13], [0.42, 0.13], [0.42, -0.1]]), '#5d6f80'); w(-0.28, 0.24); w(-0.065, 0.24); w(0.15, 0.24); w(-0.065, 0.48);
    this.shape(g, m([[-0.6, 0.27], [0, 0.74], [0.6, 0.27], [0.62, 0.4], [0, 0.9], [-0.62, 0.4]]), SNOW, max(0.8, 0.01 * k), SHADE); this.shape(g, m([[-0.6, 0.27], [0, 0.74], [0, 0.69], [-0.55, 0.25]]), INK);
  }
  kicker(g, { o: { j, x, d } }) {
    const w = 1.45, y = this.ground(x, d), h = j.h, c = (a, b, e) => this.to([x + a, y + b, e]), lip = 0.3;
    if (this.to([x, y, d - RAMP])[2] < 0.6) return; const s = this.to([x, y, d]), side = s[0] > this.ax ? -1 : 1, run = [0, 0.25, 0.5, 0.75, 1], at = (v, u, o = 0) => { const e = d - RAMP * (1 - v); return this.to([x + side * (w + o), this.ground(x, e) + u, e]); };
    this.shape(g, [...run.map((v) => at(v, h * v ** 1.8)), at(1, -0.35, 0.3), at(0, -0.05, 0.1)], '#c4d7ea');
    this.shape(g, [c(-w - 0.55, -0.35, d), c(-w, h, d), c(w, h, d), c(w + 0.55, -0.35, d)], '#a9c4e2'); this.shape(g, [c(-w - 0.55, -0.35, d), c(-w, h, d), c(-w * 0.5, h, d), c(-w * 0.8, -0.35, d)], SHADE);
    this.shape(g, [c(-w, h - lip, d), c(-w, h, d), c(w, h, d), c(w, h - lip, d)], ORANGE, max(0.8, 0.03 * this.f / s[2]));
    for (const m of [-0.85, 0, 0.85]) this.shape(g, [c(m - 0.34, 0.45, d), c(m, 0.85, d), c(m + 0.34, 0.45, d), c(m + 0.34, 0.68, d), c(m, 1.08, d), c(m - 0.34, 0.68, d)], YELLOW);
  }
  // Flying snow in two tones: the undersides of all that hang together first, then the light on them.
  puffs(g, run) {
    const all = run.map(({ b }) => { const a = b.a / b.life, q = this.to(b.p), e = this.to(add(b.p, b.v, -0.055 - 0.05 * b.hue)), soft = b.hue > 0.25, k = b.size * this.f / q[2] * (soft ? min(1.05, 0.4 + a * 2.4) * (1 - a ** 2.2) : 0.7 * (1 - a * a)); return [q[0], q[1], k, atan2(e[1] - q[1], e[0] - q[0]), soft ? 0 : min(1, a * 7) * min(3 * k, hypot(e[0] - q[0], e[1] - q[1]))]; });
    const drops = (dx, dy, s, list = all) => { g.beginPath(); for (const [x, y, k, w, l] of list) { const X = x + dx * k, Y = y + dy * k, r = k * s; const o = l > 0 ? 1.3 : 0; g.moveTo(X + cos(w + o) * r, Y + sin(w + o) * r); g.arc(X, Y, r, w + o, w - o + (o ? 0 : TAU)); if (o) g.lineTo(X + cos(w) * (r + l), Y + sin(w) * (r + l)); g.closePath(); } g.fill(); };
    g.fillStyle = this.tint && this.tint !== 'rainbow' ? this.tint : '#a9c6e4'; drops(-0.16, 0.24, 1.12); g.fillStyle = '#fff'; if (this.tint !== 'rainbow') return drops(0, 0, 0.92);
    all.forEach((q, i) => { g.fillStyle = `hsl(${run[i].b.hue * 360} 85% 72%)`; drops(0, 0, 0.92, [q]); });
  }
}

// ---- Shapes that never change ------------------------------------------------------------------------

const P = (d) => (typeof Path2D === 'undefined' ? null : new Path2D(d));
// The mountain of the old picture, with its summit at 0 0, and the run down it.
const PEAK = P('M-900 610-605 420-475 480-285 240-215 280-22 24 0-8 14 12 95 130 155 90 385 380 475 330 705 590 900 640V1400H-900Z'), PEAK_SHADE = P('M10 26 26 62 17 92 34 128 22 160 48 214 38 170 50 132 34 100 40 66ZM62 96 82 150 70 190 96 240 104 190 90 150ZM0-8-22 24-215 280-285 240-475 480-605 420-865 585-575 550-455 490-365 520-235 330-165 380-75 240-95 180-40 84ZM155 90 95 130 155 220 135 300 225 390 265 470 385 460ZM475 330 385 380 445 450 435 510 555 500ZM-40 330-10 420-60 520 0 600 40 500 20 420Z');
const runX = (y) => (18 + 0.05 * y) * sin(y / 34) * ramp(0, 50, y), RUN = P('M0 6' + Array.from({ length: 180 }, (_, i) => `L${runX(6 + i * 4).toFixed(1)} ${6 + i * 4}`).join(''));
const CLOUDS = [[-0.62, 0.7, 0.16], [-1.1, 0.92, 0.12], [0.34, 0.84, 0.1], [0.95, 0.75, 0.17], [-0.25, 1.05, 0.09]];
const RANGE = P('M-740 60-610-60-520 0-370-150-250-20-140-90 20 60 160-30 300-90 400 0 510-80 650 60 740 60V700H-740Z');
const WOODS = [3, 8].map((seed) => { const r = dice(seed); let s = ''; for (let i = 0; i < 150; i++) { const y = 400 + 330 * r() ** 0.7, x = r.range(-880, 880), a = 7 + (y - 380) * 0.05; if (abs(x - 20) > 60 + (y - 400) * 0.25) s += `M${x | 0} ${(y - a * 4) | 0}l${a} ${a * 4.4}h${-2 * a}z`; } return P(s); });
// A few firs, one unit tall, foot at 0 0: the whole of it, the side in the light (left, right), and what snow lies on it.
const FIRS = [11, 12, 13, 14].map((seed) => {
  const r = dice(seed), n = 4 + (seed % 2), all = ['', '', '', '']; let y0 = -1;
  for (let i = 0; i < n; i++) {
    const u = (i + 1) / n, w = 0.05 + 0.18 * u + r.range(-0.012, 0.012), y1 = -1 + 0.93 * u ** 0.92, top = i ? y0 - 0.1 : -1, sag = 0.035, l = -w * r.range(0.92, 1.06), a = r.range(-0.2, 0.2) * w;
    all[0] += `M0 ${top}L${w} ${y1}Q${w * 0.5} ${y1 + sag} 0 ${y1 + sag * 0.7}T${l} ${y1}Z`; all[1] += `M0 ${top}L${l} ${y1}Q${l * 0.6} ${y1 + sag} ${a * 0.5} ${y1 + sag * 0.5}Z`; all[2] += `M0 ${top}L${w} ${y1}Q${w * 0.6} ${y1 + sag} ${a * 0.5} ${y1 + sag * 0.5}Z`;
    const h = y1 - top, m = i ? 0.42 : 0; all[3] += `M${w * m} ${top + h * m}L${w * 0.98} ${y1 - 0.004}Q${w * 0.72} ${y1 - h * 0.12} ${w * 0.6} ${y1 - h * 0.05}T${w * 0.18} ${top + h * (m + 0.3)}Z`; y0 = y1;
  }
  return all.map(P);
});

// ---- Somebody on a board, or on skis -------------------------------------------------------------------

// Round forms with a common skin: the outline around circles [x, y, radius].
function skin(circles, grow = 0, dx = 0, dy = 0, k = 1) {
  const pts = []; for (const [x, y, r] of circles) { const n = min(34, 10 + floor(r * k * 0.7)); for (let i = 0; i < n; i++) { const a = TAU * i / n, q = r * k + grow; pts.push([x + dx * r + cos(a) * q, y + dy * r + sin(a) * q]); } }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return half(pts).concat(half(pts.reverse()));
}
// The joint between two ends that are la and lb long, bent towards `way`.
function joint(a, b, la, lb, way) {
  const v = sub(b, a), l = min(hypot(...v), (la + lb) * 0.999) || 0.01, u = unit(v), x = (la * la - lb * lb + l * l) / (2 * l), h = sqrt(max(0, la * la - x * x)), w = unit(add(way, u, -dot(way, u))); return add(add(a, u, x), w, h);
}
const reach = (a, b, l) => { const v = sub(b, a), n = hypot(...v); return n > l ? add(a, v, l / n) : b; };

class Rider {
  constructor(lag, n) {
    Object.assign(this, { lag, n, d: 0, u: -1, yaw: 0, ski: false, o: FIRST, c: [0.4, 0], lean: [0, 0], open: [0.8, 0], hands: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], tail: null, O: [0, 0, 0], H: [0, 0, 0], hit: 0, owed: 0 });
  }
  step(w, dt, d) {
    const was = this.u, a = w.at(d), { x, y, u, j } = a, e = 0.7, v = (w.x(d + e) - x) / e, bend = -(w.x(d + e) + w.x(d - e) - 2 * x) / (e * e), air = u >= 0, trick = j?.tricks[this.n % 2]; Object.assign(this, { d, u });
    if (was < 0 && air) this.sent = trick;
    if (was >= 0 && !air) { // down again
      this.hit = 1; if (this.sent && !this.sent.back && abs(this.sent.by / PI % 2) > 0.5 && !this.ski) this.yaw = PI - this.yaw; if (!this.n) w.cam.shake = 1; this.c[1] += 7;
      for (let i = 0; i < 34; i++) { const s = i % 2 ? 1 : -1, r = w.r; w.spray([x + s * r.range(0, 0.5), y + 0.1, d + r.range(-0.6, 0.6)], [s * r.range(0.6, 4.6), r.range(0.8, 3.9), SPEED * r.range(0.25, 0.8)], r.range(0.07, 0.24), r.range(0.45, 0.95)); }
    }
    this.hit *= Math.exp(-dt * 4.5);
    // Leaning is what holds a turn. Sink into it, come up between two, load before the lip, stand tall off it, fold in the air, reach for the landing.
    const push = Math.sign(bend) * min(1.02, abs(bend) * SPEED * SPEED / 19), near = j && !air ? j.d - d : 99, G = this.G = air && !trick.back ? ramp(0.14, 0.3, u) * (1 - ramp(0.66, 0.84, u)) : air ? ramp(0.1, 0.34, u) * (1 - ramp(0.6, 0.85, u)) : 0;
    spring(this.lean, air ? 0 : push, 9, 0.75, dt); const deep = abs(this.lean[0]);
    spring(this.c, air ? lerp(0.12, 0.98, G) : near < 1.1 ? -0.1 : near < 11 ? 0.98 : 0.24 + 0.62 * deep + this.hit * 0.6, air || near < 1.1 ? 17 : 12, 0.52, dt);
    const spin = trick && !trick.back ? Math.sign(trick.by) * (trick.axis[1] > 0.3 ? 1 : 0) : 0; spring(this.open, near < 9 ? 0.75 - 0.75 * spin : air ? 0.75 + 0.6 * spin * (1 - ramp(0.5, 0.9, u)) : 0.75 + 0.18 * this.lean[0], 10, 0.6, dt);

    // The frame: N along the way, T to the right of it, U off the snow.
    const s0 = 0.08, slope = air ? lerp(s0, -STEEP * 1.05, ramp(0.1, 0.95, u)) : (w.at(d + 0.4).y - w.at(d - 0.4).y) / 0.8, skid = air ? 0 : this.lean[0] * 0.2;
    let N = unit([v, slope, 1]), T = unit(cross(N, [0, 1, 0])), U = cross(T, N); const N0 = N, T0 = T, U0 = U;
    N = turn(N, U0, -skid + this.yaw); T = turn(T, U0, -skid + this.yaw); const l = this.lean[0] * 0.98; U = turn(U, N0, l); N = turn(N, N0, l); T = turn(T, N0, l);
    const hp = lerp(0.88, 0.47, this.c[0]), lift = air ? ramp(0, 0.16, u) * (1 - ramp(0.8, 1, u)) : 0; let O = [x, y, d];
    if (air) {
      const t = this.sent || trick, k = t.back ? sin(PI * u) ** 0.8 : lerp(sat((u - 0.03) / 0.9), ramp(0.02, 0.94, u), 0.62), ax = unit(add(add([T0[0] * t.axis[0], T0[1] * t.axis[0], T0[2] * t.axis[0]], U0, t.axis[1]), N0, t.axis[2])), by = t.by * k;
      const mid = add([x, y, d], U0, lerp(hp + 0.12, 0.92, lift)); N = turn(N, ax, by); T = turn(T, ax, by); U = turn(U, ax, by); O = add(mid, U, -(hp + 0.12));
    }
    // Local ways: S from the back foot to the front one, F where chest and knees point, so that one body does for both.
    const S = this.ski ? [-T[0], -T[1], -T[2]] : N, F = this.ski ? N : T; Object.assign(this, { O, N, T, U, S, F, N0, U0, hp }); this.pose(w, dt, air, trick, G);

    if (!air) { // snow off the edge, thrown out of the turn
      this.owed += dt * (deep > 0.25 ? 210 * deep ** 1.5 : 12) * (this.n ? 0.55 : 1) * (near < 6 ? 0.3 : 1); const s = Math.sign(this.lean[0]), r = w.r;
      for (; this.owed > 1; this.owed--) { const q = r.range(-0.7, 0.55), hard = r() ** 0.6, p = add(add(O, N, q), T, s * 0.1); w.spray([p[0], p[1] + 0.05, p[2]], [s * r.range(1, 6.2) * deep * hard + r.range(-0.5, 0.5), r.range(0.5, 1.2) + 3.6 * deep * hard, SPEED * r.range(0.35, 0.8)], r.range(0.05, 0.1) + 0.13 * deep * r(), r.range(0.35, 0.95)); }
    }
  }
  // Where the joints are, in metres of the hill.
  pose(w, dt, air, trick, G) {
    const { O, S, U, F, N0, ski, hp } = this, c = this.c[0], at = (s, u, f) => add(add(add(O, S, s), U, u), F, f), lean = this.lean[0], t = w.t + this.n * 1.7, m = this.J = {};
    const open = ski ? (this.open[0] - 0.75) * 0.8 : this.open[0], bow = ski ? lerp(0.3, 1.0, c) : lerp(0.12, 0.82, c), foot = ski ? 0.15 : 0.26, arch = trick?.grab === 'method' && !ski ? G : 0;
    m.feet = [at(foot, 0.1, ski ? 0.05 * lean : 0), at(-foot, 0.1, ski ? -0.05 * lean : 0)]; m.heel = m.feet.map((p) => add(p, U, 0.09));
    m.hip = at(ski ? 0 : 0.03, hp, (ski ? -0.08 : -0.03) - 0.2 * c + 0.3 * arch); let up = unit(add(add(U, F, Math.tan(min(1.2, bow * (1 - arch) - 0.35 * arch))), S, ski ? 0 : 0.1));
    if (!air) up = unit(turn(up, N0, -lean * 0.42)); // the hips give way, the shoulders stay over the board
    m.up = up; m.chest = add(m.hip, up, 0.43); const across = unit(add(S, up, -dot(S, up))), front = cross(across, up); m.face = turn(front, up, open); m.wide = turn(across, up, open);
    m.neck = add(m.chest, up, 0.17); const ahead = unit(add(add(N0, [0, 1, 0], air ? 0 : 0.12), m.face, air ? 0.9 * G : 0.15)), tall = air ? up : add([0, 1, 0], up, 0.45), crown = unit(add(tall, ahead, -dot(tall, ahead))); m.look = ahead; m.crown = crown; m.side = cross(ahead, crown); m.head = add(add(m.neck, unit(add(up, crown, 0.8)), 0.18), ahead, 0.04);
    m.hips = [add(m.hip, S, 0.1), add(m.hip, S, -0.1)]; m.shoulders = [add(add(m.chest, up, 0.07), m.wide, 0.2), add(add(m.chest, up, 0.07), m.wide, -0.2)];
    m.knees = [0, 1].map((i) => joint(m.hips[i], m.heel[i], 0.43, 0.43, add(F, S, (i ? -1 : 1) * (ski ? 0.12 : 0.55))));
    // The hands: held wide for balance, one low on the inside of a turn, up on the way off the lip, down with the landing. A grab takes one to the board.
    const pop = air ? 1 - ramp(0, 0.3, this.u) : 0, late = air ? ramp(0.7, 0.95, this.u) : 0, high = 0.32 * pop + 0.12 * late - 0.25 * this.hit + 0.06 * sin(t * 3), H = hp + 0.26;
    const home = ski ? [[0.42, H + high + 0.2 * lean, 0.34], [-0.42, H + high - 0.2 * lean, 0.34]] : [[0.4, H - 0.1 + high - 0.3 * lean, 0.38], [-0.46, H + 0.12 + high + 0.16 * lean, -0.3]];
    const grab = { indy: [1, [-0.05, 0.1, 0.16]], mute: [0, [0.06, 0.1, 0.16]], melon: [0, [0, 0.1, -0.16]], method: [0, [0.04, 0.1, -0.17]], tail: [1, [-0.7, 0.16, 0]] }[trick?.grab], skis = { indy: [1, [-0.26, 0.12, 0.05]], mute: [0, [-0.1, 0.12, 0.3]], melon: [0, [0.28, 0.12, -0.05]], method: [1, [-0.24, 0.12, -0.4]], tail: [0, [0.24, 0.12, -0.55]] }[trick?.grab], take = ski ? skis : grab;
    if (air && take) { const o = 1 - take[0], s = o ? -1 : 1; home[take[0]] = mix(home[take[0]], take[1], G); home[o] = mix(home[o], ski ? [s * 0.55, H + 0.4, -0.1] : [s * 0.62, H + 0.5, -0.12], G); }
    m.hands = [0, 1].map((i) => { const g = air && take?.[0] === i ? G : 0, k = home[i].map((v, a) => { const s = this.hands[i * 3 + a]; spring(s, v, 15, 0.6, dt); return lerp(s[0], v, g * 0.9); }); return reach(m.shoulders[i], at(...k), 0.58); });
    m.elbows = [0, 1].map((i) => joint(m.shoulders[i], m.hands[i], 0.3, 0.29, add(add(m.wide, U, i ? 0.6 : -0.6), m.face, i ? 0.4 : -0.4).map((v) => (i ? -v : v))));
    this.H = m.chest; this.scarf(w, dt);
  }
  // The ends of the scarf, or a cape: beads on a string that the wind takes along.
  scarf(w, dt) {
    const { J: m, o } = this, n = o.back === 'cape' ? 7 : 9, l = o.back === 'cape' ? 0.15 : 0.125, root = add(add(m.neck, m.face, -0.1), m.up, -0.02);
    if (this.tail?.length !== n) this.tail = Array.from({ length: n }, (_, i) => { const p = add(root, [0, 0, -l * i]); return { p, q: p }; });
    const T = this.tail, wind = SPEED * 0.9; T[0].p = root; const k = dt * 60;
    for (let i = 1; i < n; i++) { const b = T[i], v = sub(b.p, b.q), gust = sin(w.t * 12 - i * 1.3 + this.n * 2) * (14 + 7 * i) + sin(w.t * 5.3) * 8; b.q = b.p; b.p = add(add(b.p, v, 0.9 ** k), [gust * 0.7 - this.lean[0] * 34, 22 + gust * 0.9, -wind], dt * dt); }
    for (let r = 0; r < 4; r++) for (let i = 1; i < n; i++) { const a = T[i - 1], b = T[i], v = sub(b.p, a.p), e = (hypot(...v) || 0.001) - l; if (i === 1) b.p = add(b.p, v, -e / (e + l)); else { const h = e / (e + l) / 2; a.p = add(a.p, v, h); b.p = add(b.p, v, -h); } }
  }
  // Every limb laid on the snow, away from the sun.
  shadow(g, w) {
    const m = this.J, down = (p) => { const h = max(0, p[1] - w.ground(p[0], p[2])) / 1.05, x = p[0] - 0.95 * h, d = p[2] + 0.42 * h; return w.onto(x, d); }, k = w.f; g.strokeStyle = g.fillStyle = 'rgb(152, 184, 222)'; const line = (r, ...pts) => { const q = pts.map(down); if (q.some((p) => p[2] < 0.6)) return; g.lineWidth = 2 * r * k / q[0][2] * 0.75; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
    if (this.u < 0) for (const s of this.decks()) w.shape(g, s.map(down), 'rgb(152, 184, 222)'); else line(0.1, add(this.O, this.N, -0.75), add(this.O, this.N, 0.75));
    for (const i of [0, 1]) { line(0.09, m.hips[i], m.knees[i], m.heel[i]); line(0.065, m.shoulders[i], m.elbows[i], m.hands[i]); } line(0.19, m.hip, m.chest); line(0.1, m.chest, m.head); line(0.16, m.head, add(m.head, m.up, 0.01));
  }
  // The edge of the board, or of each ski, as points on the hill.
  decks() {
    const { O, N, T, U, ski, J } = this, out = []; for (const o of ski ? J.feet.map((p) => add(p, U, -0.09)) : [O]) {
      const half = ski ? 0.86 : 0.8, edge = []; for (const s of [1, -1]) for (let i = 0; i <= 11; i++) { const a = -cos(PI * i / 11) * -s, n = a * half, e = abs(a), wide = (ski ? 0.052 + 0.012 * e * e : 0.125 + 0.028 * e * e) * (e > 0.74 ? sqrt(max(0, 1 - ((e - 0.74) / 0.26) ** 2)) : 1), rise = 0.02 + (ski ? 0.13 * ramp(0.72, 1, a) : 0.12 * ramp(0.72, 1, e)); edge.push(add(add(add(o, N, n), T, s * wide), U, rise)); }
      out.push(edge);
    } return out;
  }
  draw(g, w) {
    const { J: m, o, O, N, T, U, ski } = this, { to, f, eye } = w, z0 = to(m.chest)[2], k = f / z0, e = max(0.9, 0.02 * k), parts = [], suit = o.cut === 5 || o.cut === 7, leg = suit ? o.main : o.pant, leg2 = suit ? o.second : o.pant2, R = (p, r) => { const q = to(p); return [q[0], q[1], r * f / max(0.5, q[2])]; }, z = (p) => to(p)[2];
    const part = (depth, circles, colour, dark, then) => parts.push({ depth, circles, colour, dark, then }), toward = (n, p) => dot(n, unit(sub(eye, p)));
    const B = o.board;
    // legs
    for (const i of [0, 1]) {
      const h = m.heel[i], toe = add(add(m.feet[i], this.F, 0.13), U, 0.01), back = add(add(m.feet[i], this.F, -0.09), U, 0.01);
      part(z(m.feet[i]) - 0.02, [R(toe, 0.062), R(back, 0.066), R(add(h, U, 0.09), 0.078)], o.boot, o.boot2);
      part(z(mix(m.knees[i], h, 0.4)), [R(m.knees[i], 0.098), R(add(h, U, 0.1), 0.098)], leg, leg2); part(z(mix(m.hips[i], m.knees[i], 0.6)) + 0.03, [R(m.hips[i], 0.135), R(m.knees[i], 0.1)], leg, leg2);
    }
    // trunk
    const chest = [R(add(m.chest, m.wide, 0.13), 0.14), R(add(m.chest, m.wide, -0.13), 0.14)], waist = [R(add(m.hip, m.wide, 0.07), 0.145), R(add(m.hip, m.wide, -0.07), 0.145)], sees = toward(m.face, m.chest);
    part(z(m.chest), [...chest, ...waist], o.main, null, (g) => {
      const on = (s, u, d = 0.13) => to(add(add(add(mix(m.hip, m.chest, u), m.wide, s), m.face, d * Math.sign(sees)), m.up, 0)), poly = (c, ...p) => w.shape(g, p.map((q) => on(...q)), c); g.save(); g.clip();
      if (o.cut === 1 || o.cut === 7) poly(o.second, [-0.4, 0.45], [0.4, 0.45], [0.4, 0.85], [-0.4, 0.85]); else if (o.cut === 2) poly(o.second, [-0.4, 0.1], [0.4, 0.9], [0.4, 1.35], [-0.4, 0.5]); else if (o.cut === 3) poly(o.second, [-0.4, 0.75], [-0.16, 1], [-0.02, 0.8], [0.12, 1.05], [0.4, 0.72], [0.4, 1.7], [-0.4, 1.7]); else if (o.cut !== 6) poly(o.second, [-0.4, 0.92], [0, 0.78], [0.4, 0.92], [0.4, 1.7], [-0.4, 1.7]);
      if (sees > 0.05) { poly(o.accent, [-0.012, -0.4], [0.012, -0.4], [0.012, 1.4], [-0.012, 1.4]); if (o.back === 'pack') for (const s of [-1, 1]) poly(o.pack, [s * 0.1, 0.3], [s * 0.15, 0.3], [s * 0.14, 1.6], [s * 0.09, 1.6]); } g.restore();
    });
    if (o.back === 'pack') { const b = add(m.chest, m.face, -0.17); part(z(b) + (sees > 0 ? 0.1 : -0.1), [[0.09, 0.1], [-0.09, 0.1], [0.09, -0.24], [-0.09, -0.24]].map(([s, u]) => R(add(add(b, m.wide, s), m.up, u), 0.085)), o.pack, null, (g) => { if (sees < 0.1) { const p = [[0.12, 0.02], [-0.12, 0.02], [-0.12, -0.06], [0.12, -0.06]].map(([s, u]) => to(add(add(add(b, m.wide, s), m.up, u), m.face, -0.08))); w.shape(g, p, o.pack2); } }); }
    for (const i of [0, 1]) {
      part(z(mix(m.shoulders[i], m.elbows[i], 0.5)) - 0.02, [R(m.shoulders[i], 0.088), R(m.elbows[i], 0.074)], o.cut === 0 || o.cut === 3 ? o.second : o.main, null, null); part(z(mix(m.elbows[i], m.hands[i], 0.5)) - 0.04, [R(m.elbows[i], 0.074), R(mix(m.elbows[i], m.hands[i], 0.78), 0.066)], o.main);
      const v = unit(sub(m.hands[i], m.elbows[i])); part(z(m.hands[i]) - 0.05, [R(add(m.hands[i], v, -0.045), 0.062), R(add(m.hands[i], v, 0.04), 0.07)], o.mitt);
    }
    // head: a helmet, the collar up to the nose, goggles
    const h = m.head, on = (yaw, pitch, r) => to(add(add(add(h, m.look, r * cos(yaw) * cos(pitch)), m.side, r * sin(yaw) * cos(pitch)), m.crown, r * sin(pitch))), front = toward(m.look, h), band = (from, to, low, high, r, bow = 0) => { const p = []; for (let i = 0; i <= 8; i++) p.push(on(lerp(from, to, i / 8), high - bow * abs(i / 4 - 1), r)); for (let i = 8; i >= 0; i--) p.push(on(lerp(from, to, i / 8), low, r)); return p; };
    part(z(m.neck) - 0.01, [R(add(m.neck, m.up, -0.02), 0.115), R(add(h, m.crown, -0.09), 0.115)], o.neck);
    const extra = o.head === 'bobble' ? [R(add(h, m.crown, 0.21), 0.068)] : null, ears = o.head === 'ears' ? [1, -1].map((s) => R(add(add(h, m.crown, 0.13), m.side, s * 0.12), 0.06)) : [];
    if (extra) part(z(h) - 0.1, extra, o.shell2); for (const q of ears) part(z(h) - 0.1, [q], o.cut === 7 ? o.main : o.shell);
    part(z(h) - 0.12, [R(h, 0.166)], o.cut === 7 ? o.main : o.shell, null, (g) => {
      g.save(); g.clip(); if (o.head === 'helmet' || !o.head) w.shape(g, [on(-0.35, 0.75, 0.17), on(0.35, 0.75, 0.17), on(2.6, 0.9, 0.17), on(-2.6, 0.9, 0.17)], o.shell2); else if (o.head !== 'ears') w.shape(g, band(-1.6, 1.6, 0.3, 0.62, 0.17), o.shell2);
      if (front > -0.35) { w.shape(g, band(-1.25, 1.25, -1.5, -0.2, 0.172), o.neck); } for (const s of [-1, 1]) w.shape(g, band(s * 0.9, s * 1.9, -0.08, 0.17, 0.168), o.ink || INK); g.restore();
      if (front > -0.25) { w.shape(g, band(-1.08, 1.08, -0.32, 0.4, 0.178, 0.12), INK); w.shape(g, band(-0.92, 0.92, -0.2, 0.3, 0.184, 0.1), o.lensA); w.shape(g, band(-0.92, 0.92, -0.2, 0.03, 0.184, 0), o.lensB); w.shape(g, [on(0.28, 0.26, 0.188), on(0.5, 0.26, 0.188), on(0.32, -0.16, 0.188), on(0.12, -0.16, 0.188)], 'rgba(255,255,255,.7)'); }
    });
    // what is under them: the side that shows, and how it is painted
    const sole = toward(U, O) < 0, decks = this.decks(), deck = (g, ink) => { for (const d of decks) {
      const p = d.map(to), at = (n, t) => to(add(add(add(O, N, n), T, t), U, 0.02)); if (ink) { w.shape(g, p, INK, e); continue; } w.shape(g, p, sole ? B[2] : B[0]); if (ski) { w.shape(g, [p[0], p[1], p[2], p[21], p[22], p[23]], B[1]); w.shape(g, [p[9], p[10], p[11], p[12], p[13], p[14]], B[1]); continue; }
      const band = (a, b, s, c) => w.shape(g, [at(a, -0.2), at(b, -0.2), at(b + s, 0.2), at(a + s, 0.2)], c); g.save(); g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.clip(); const s = sole ? 0.16 : 0.05; band(0.2, 0.9, s, B[1]); band(0.42, 0.95, s, sole ? B[0] : B[2]); band(-0.9, -0.42, s, sole ? B[4] : B[3]); if (sole) band(-0.18, 0.02, s, B[4]); g.restore();
      if (!sole) for (const q of this.J.feet) w.shape(g, [[-0.1, -0.12], [0.1, -0.12], [0.1, 0.12], [-0.1, 0.12]].map(([n, t]) => to(add(add(add(q, U, -0.07), N, n), T, t))), INK);
    } };
    const low = sole ? z(m.hip) - 1 : 1e3; parts.push({ depth: low, deck });
    // the string of beads, as a band that turns over in the wind
    const t = this.tail, cape = o.back === 'cape', cloth = cape || o.back === 'scarf' ? o.second : o.pack2, edge = t.map((b, i) => { const a = to(t[max(0, i - 1)].p), c = to(t[min(t.length - 1, i + 1)].p), q = to(b.p), dx = c[0] - a[0], dy = c[1] - a[1], l = hypot(dx, dy) || 1, r = (cape ? 0.1 + 0.3 * i / t.length : 0.052 + 0.03 * i / t.length) * f / max(0.5, q[2]), far = hypot(...sub(t[max(0, i - 1)].p, b.p)) * f / q[2], face = max(sat(l / (far * 1.4 + 0.1)), 0.35); return cape ? [[q[0] - r, q[1]], [q[0] + r, q[1]]] : [[q[0] - dy / l * r, q[1] + dx / l * r * face], [q[0] + dy / l * r, q[1] - dx / l * r * face]]; });
    parts.push({ depth: z(t[2].p) + (sees > 0 ? 0.25 : -0.2), cloth: [...edge.map((q) => q[0]), ...edge.map((q) => q[1]).reverse()], colour: cloth });
    if (ski) for (const i of [0, 1]) { const a = m.hands[i], way = unit(add(add(add(N, U, -0.75 - 0.3 * this.c[0]), N, -1.75), this.S, (i ? -1 : 1) * 0.25)); parts.push({ depth: z(a) + 0.02, pole: [to(add(a, way, -0.08)), to(add(a, way, 1.0))] }); }
    // All of it once in ink, a little larger, then the colours from the back to the front.
    for (const p of parts) if (p.deck) deck(g, true); else if (p.cloth) w.shape(g, p.cloth, INK, e * 0.9); else if (p.pole) { g.strokeStyle = INK; g.lineWidth = max(1.6, 0.045 * k); g.beginPath(); g.moveTo(p.pole[0][0], p.pole[0][1]); g.lineTo(p.pole[1][0], p.pole[1][1]); g.stroke(); } else w.shape(g, skin(p.circles, e), INK);
    parts.sort((a, b) => b.depth - a.depth);
    for (const p of parts) {
      if (p.deck) { deck(g); continue; } if (p.cloth) { w.shape(g, p.cloth, p.colour); continue; } if (p.pole) { g.strokeStyle = SNOW; g.lineWidth = max(0.7, 0.018 * k); g.beginPath(); g.moveTo(p.pole[0][0], p.pole[0][1]); g.lineTo(p.pole[1][0], p.pole[1][1]); g.stroke(); continue; }
      const c = p.circles; w.shape(g, skin(c, e * 0.3), p.dark || dim(p.colour), 0); w.shape(g, skin(c, 0, 0.13, -0.13, 0.84), p.colour); p.then?.(g);
    }
  }
}
const dims = new Map(), dim = (hex) => { let c = dims.get(hex); if (!c) dims.set(hex, c = '#' + [1, 3, 5].map((i, n) => floor(parseInt(hex.slice(i, i + 2), 16) * [0.66, 0.7, 0.8][n]).toString(16).padStart(2, '0')).join('')); return c; };

// ---- On the screen -----------------------------------------------------------------------------------------

// Shows it on a canvas until it is told to stop. The same on the page and on a thread of its own, see projector.js.
export class Show {
  constructor(canvas, { calm = false, ...o } = {}) {
    Object.assign(this, { canvas, calm, g: canvas.getContext('2d', { alpha: false }), sharp: 1, slow: 0, was: 0, every: (globalThis.navigator?.hardwareConcurrency || 4) < 3 ? 0.03 : 0.012 }); if (!this.g) throw new Error('no picture');
    // Whoever asked for less motion gets one moment of the ride, and only the run on the mountain grows.
    this.poster = new Poster(calm ? { ...o, p: 0.72, seed: 5 } : o); if (calm) { this.poster.shown = o.p || 0; for (let i = 0; i < STILL * 60; i++) this.poster.step(1 / 60); }
    this.tell(o); this.beat = this.beat.bind(this); this.beat(0);
  }
  tell({ w, h, ratio, p, look, gear }) {
    const { poster, calm } = this; if (w) Object.assign(this, { w, h, ratio }); if (look || gear) poster.wear(look, gear); if (p != null) { if (calm) poster.shown = p; else poster.p = p; }
    if (calm && this.beat !== Show.prototype.beat) this.paint();
  }
  paint() {
    const { canvas, g, w, h } = this, k = min(this.ratio, sqrt(2.6e6 / (w * h))) * this.sharp, W = max(1, Math.round(w * k)), H = max(1, Math.round(h * k)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    g.setTransform(W / w, 0, 0, H / h, 0, 0); this.poster.draw(g, w, h);
  }
  beat(now) {
    if (this.over) return; const dt = this.was ? (now - this.was) / 1000 : 0.05; if (!this.calm) requestAnimationFrame(this.beat); if (dt < this.every) return;
    this.was = now; if (!this.calm) for (let left = min(dt, 0.1); left > 1e-4; left -= 1 / 30) this.poster.step(min(left, 1 / 30)); // after a long wait it goes on from where it was, it does not jump
    this.paint(); this.slow = lerp(this.slow, dt > (this.every < 0.02 ? 0.023 : 0.045) ? 1 : 0, 0.06); if (this.slow < 0.6) return; this.slow = 0; // too much for this device, which has a mountain to raise:
    if (this.every < 0.02) this.every = 0.03; else if (this.sharp > 0.6) this.sharp *= 0.85; // half as many pictures, but evenly, and then with fewer pixels
  }
  stop() { this.over = true; }
}
const STILL = 5.25;

// This file is also what the thread runs. The first message brings the canvas.
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  let show; onmessage = ({ data }) => { if (show) show.tell(data); else try { show = new Show(data.canvas, data); postMessage('up'); } catch (e) { postMessage(String(e)); } };
}
