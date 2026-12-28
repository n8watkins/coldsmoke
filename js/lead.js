// The first thing on the page, and what there is to do while the rest of it loads: somebody in your clothes rides down a mountain at dawn, and the more
// has been loaded, the higher the sun. Whoever presses Space or puts a finger down jumps, and holds on for a trick. Whoever does not watches one who can.
//
// Not a module, and nothing is imported: index.html asks for this before anything else, and it paints long before the ninety modules are here.
// Raising a mountain blocks the page for long stretches, so all of `scene` runs in a worker, on a canvas it was given. The worker is made from the text of
// that function, so it must not use anything outside itself: one file, one request, and it starts in a page without an address of its own. Without
// workers the same scene runs on the page, and stands still where the page does.
//
// Presses come from the page, all the same: no browser tells a worker about keys. While the page is busy they arrive late, once it is through with what it is doing. So
//  - every press carries the time at which it was made, and a hold is as long as it was, not as long as it took to hear of it;
//  - a press is good at any moment: on the snow it is a jump, up in the air a trick, and a kicker comes by every few seconds and lends a hand;
//  - somebody only falls if the page has said a moment ago that they are still holding on. If it has not been heard of, they have let go;
//  - and nothing is ever lost: a fall gets up by itself.
(() => {
  function scene(canvas, say) {
    // Painted by the processor, not by the graphics card, which willReadFrequently is the way to ask for: the card is what the game keeps busy while it
    // loads, and whoever asks it for anything then waits for seconds.
    let g = canvas.getContext('2d', { alpha: false, willReadFrequently: true }); if (!g) throw new Error('no canvas');
    const { PI, sin, cos, abs, min, max, hypot, atan2, floor, ceil, sqrt, exp, sign } = Math, TAU = PI * 2;
    const clamp = (v, a, b) => max(a, min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
    const dice = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, any = dice(77);
    const at = (n, s = 0) => { const v = sin(n * 127.1 + s * 311.7) * 43758.5453; return v - floor(v); }; // the same place always gets the same number
    const wave = (x, s) => { const i = floor(x), f = ease(x - i); return mix(at(i, s), at(i + 1, s), f) - 0.5; };
    // A picture kept for later. `old`: one of the same size to paint over, because in Chromium a new one has to wait for the graphics card as well.
    const sheet = (w, h, draw, old) => { w = max(1, w | 0); h = max(1, h | 0); if (old && (old.width !== w || old.height !== h)) old = null; const c = old || (globalThis.OffscreenCanvas ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h })), o = c.getContext('2d', { willReadFrequently: true }); if (old && draw.length < 2) o.clearRect(0, 0, w, h); o.save(); draw(o, w, h); o.restore(); return c; };
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`, blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

    // ---- Light: the blue hour, sunrise, and the morning the title begins with. `day` goes from the one to the other with what has been loaded ----
    const LIGHT = Object.entries({
      top: '#1d2f69 #3568b0 #2f7ccb', high: '#5a5fae #8fb0de #7fb7e6', low: '#e27f98 #ffc79a #bcdcf2', rim: '#ffb878 #ffe6ac #eef4f0', sun: '#ffcf8c #ffeebc #fffbe8',
      farLit: '#f3a79f #ffdcbc #ffffff', far: '#8a7fbd #9aaedb #abc8e8', midLit: '#ffb39c #ffe6cd #ffffff', mid: '#5c61a6 #7796cf #8ab2df', rock: '#454a8c #587ab4 #6a93c4',
      wood1: '#7a7fb8 #93b0d6 #a4c8e2', wood2: '#565fa0 #6590b8 #6fa3bb', wood3: '#37457f #41708f #3c7f84',
      snow: '#dcc3e2 #fff1e2 #ffffff', deep: '#7f86cc #a3b8ea #b6d2f0', edge: '#ffcaa6 #fff6d8 #ffffff', shade: '#5259a8 #7590d2 #82a8dc', tint: '#d6c6e4 #fbeadf #ffffff', haze: '#f0a0a8 #ffd9b4 #d6eaf6',
    }).map(([k, v]) => [k, v.split(' ').map(rgb)]);
    const L = {}; let day = 0, want = 0, lit = -1;
    const light = () => { if (abs(day - lit) < 0.004) return; lit = day; const t = day * 2, i = t < 1 ? 0 : 1; for (const [k, v] of LIGHT) L[k] = blend(v[i], v[i + 1], t - i); toned.clear(); dyed = null; };
    const toned = new Map(), tone = (hex, dark = 1) => { const key = hex + dark; let c = toned.get(key); if (!c) toned.set(key, c = css(rgb(hex).map((v, i) => v * L.tint[i] / 255 * dark))); return c; };

    // ---- The page ----------------------------------------------------------------------------------------------
    let W = 1, H = 1, S = 1, X0 = 0, Y0 = 0, ratio = 1, q = 1, size = [1280, 720, 1], ends = null, foot = 0, firs = {}, puff = [], dyed = null;
    const HIGH = 2.5, FAR = 16; // the camera stands so many metres above the line, and so many away from it
    const cam = { x: 0, y: 0 };
    const fit = (z) => FAR / (FAR + z), px = (x, z) => X0 + (x - cam.x) * S * fit(z), py = (y, z) => Y0 - HIGH * S + (HIGH + cam.y - y) * S * fit(z);
    const r = dice(5), peak = (x, h, l, r2) => ({ x, h, l, r: r2, ribs: Array.from({ length: 5 }, () => r()) });
    const peaks = [Array.from({ length: 13 }, (_, i) => peak((i + r() * 0.6) / 13, 0.13 + 0.1 * r(), 0.11 + r() * 0.05, 0.10 + r() * 0.05)), [peak(0.08, 0.20, 0.2, 0.17), peak(0.24, 0.17, 0.15, 0.2), peak(0.36, 0.37, 0.27, 0.30), peak(0.52, 0.22, 0.16, 0.2), peak(0.66, 0.29, 0.24, 0.22), peak(0.82, 0.19, 0.18, 0.18), peak(0.92, 0.25, 0.2, 0.22)]];
    function resize(w, h, dpr, fresh = true) {
      size = [w, h, dpr]; ratio = min(dpr, 2, sqrt(q * 1e6 / (w * h))); W = canvas.width = max(1, Math.round(w * ratio)); H = canvas.height = max(1, Math.round(h * ratio));
      S = min(H * 0.146, W * 0.18); const upright = W < H; X0 = W * (upright ? 0.40 : 0.57); Y0 = H * (upright ? 0.70 : 0.725);
      if (!fresh) return; let tall = min(560, H * 0.95); firs = { at: [], day: 9, tall: tall |= 0 }; let x = 0;
      firs.pic = sheet(tall * 0.57 * 5 * 1.62, tall * 2, (c) => { for (const s of [1, 0.44, 0.17]) for (let i = 0; i < 5; i++) { const w = ceil(tall * s * 0.56), h = ceil(tall * s); for (const d of [0, 1]) { c.save(); c.translate(x, tall * d); fir(c, w, h, dice(40 + i), d); c.restore(); } firs.at.push([x, w, h]); x += w + 2; } });
      toned.clear(); dyed = vault = null;
    }
    // The firs as they look now, on a sheet of their own: one that is painted on is copied as a whole when it is next used.
    function grow() { if (abs(firs.day - day) < 0.03) return; firs.day = day; const { tall, pic } = firs, w = pic.width; firs.now = sheet(w, tall, (c) => { c.drawImage(pic, 0, 0, w, tall, 0, 0, w, tall); c.globalAlpha = day; c.drawImage(pic, 0, tall, w, tall, 0, 0, w, tall); }, firs.now); }
    // One fir under fresh snow, in the first light or in the morning's.
    function fir(c, w, h, r, d) {
      const [dark, green, bright, snow, under] = d ? ['#0f3a30', '#1c5846', '#3f8463', '#ffffff', '#b3d0ea'] : ['#1a2b58', '#283f6e', '#6a6390', '#f1cfd6', '#8f93cc'], m = w / 2, n = h > 120 ? 9 : h > 50 ? 7 : 5;
      c.fillStyle = d ? '#4a3326' : '#2a2a4e'; c.fillRect(m - w * 0.03, h * 0.86, w * 0.06, h * 0.14);
      for (let i = 0; i < n; i++) {
        const f = i / n, y = h * (0.95 - f * 0.80), half = m * 0.97 * (1 - f) ** 0.8 * (0.86 + 0.14 * r()), top = y - h * (0.25 - 0.09 * f), tilt = (r() - 0.5) * h * 0.02, teeth = max(2, Math.round((1 - f) * 5));
        const skirt = (from, to) => { for (let j = 1; j <= teeth * 2; j++) { const t = j / (teeth * 2); c.lineTo(mix(from, to, t), y - (j % 2 ? h * 0.026 : 0) + tilt * (t - 0.5) - sin(t * PI) * -h * 0.012); } };
        c.fillStyle = dark; c.beginPath(); c.moveTo(m, top); c.lineTo(m + half, y); skirt(m + half, m - half); c.fill();
        c.fillStyle = green; c.beginPath(); c.moveTo(m, top); c.lineTo(m + half, y); skirt(m + half, m + half * 0.1); c.fill();
        c.fillStyle = bright; c.beginPath(); c.moveTo(m, top); c.lineTo(m + half, y); c.lineTo(m + half * 0.72, y - h * 0.03); c.fill();
        // What lies on the branches, thick on the shoulders, with holes in it.
        for (const s of [-1, 1]) { const load = 0.5 + 0.45 * r(), tx = m + s * half * load, ty = mix(top, y, load); c.fillStyle = s < 0 ? under : snow; c.beginPath(); c.moveTo(m - s * half * 0.05, top - h * 0.012); c.quadraticCurveTo(m + s * half * load * 0.62, mix(top, y, load * 0.42), tx + s * half * 0.05, ty + h * 0.012); c.quadraticCurveTo(m + s * half * load * 0.66, ty - h * 0.004, m + s * half * load * 0.42, mix(top, y, load * 0.80)); c.quadraticCurveTo(m + s * half * 0.16, mix(top, y, load * 0.5), m, mix(top, y, 0.42)); c.fill(); }
      }
    }

    // ---- The hill: snow all the way, and things on it that are made up as they come ---------------------------------------
    const FALL = 0.2, G = 8.2, items = []; let made = 0, turn = 0;
    const base = (x) => -FALL * x + 0.55 * sin(x * 0.085) + 0.2 * sin(x * 0.21 + 1);
    const ground = (x, z) => base(x) + max(0, z - 5) * 0.05 + wave(x * 0.16 + z * 3.7, 3) * clamp((abs(z - 0.5) - 2) * 0.35, 0, 1.5) + wave(x * 0.5 + z, 4) * clamp((abs(z) - 3) * 0.1, 0, 0.3);
    const ramp = (it, x) => { const t = (x - it.x) / it.len; return t < 0 || t > 1 ? 0 : it.high * t * t; };
    // What a rider stands on: the snow, a kicker or a trunk.
    const under = (x, z = 0, y = 1e9) => { let h = base(x); for (const it of items) { if (it.kind === 'kick' && abs(z) < 1.5) h += ramp(it, x); if (it.kind === 'log' && x > it.x && x < it.x + it.len && abs(z) < 0.6 && y > h + 0.55) h += 0.72; } return h; };
    const ACTS = ['kick', 'firs', 'log', 'kick', 'firs', 'kick', 'log', 'firs'];
    function make() {
      while (made < cam.x + 45) {
        const kind = turn ? ACTS[turn % ACTS.length] : 'kick', x = made; turn++;
        if (kind === 'kick') { const high = turn === 1 ? 1.7 : 1.35 + 0.6 * any(); items.push({ kind, x: x + 3, len: 5.6, high, z: 0 }); made += 37; }
        else if (kind === 'log') { items.push({ kind, x: x + 9, len: 9.5, z: 0 }); made += 25; }
        else { const n = 3 + floor(any() * 2), s = any() < 0.5 ? -1 : 1; for (let i = 0; i < n; i++) { const side = i % 2 ? -s : s; items.push({ kind: 'fir', x: x + 4 + i * 8.5, z: side > 0 ? 1.1 : -1.3, way: side > 0 ? -1.25 : 1.35, tall: 2.6 + 1.5 * any(), n: floor(any() * 5) }); } made += 6 + n * 8.5; }
      }
      while (items.length && items[0].x + (items[0].len || 0) < cam.x - 40) items.shift();
    }

    // ---- The rider ------------------------------------------------------------------------------------------------------
    let gear = 'board', worn = { main: '#f24b33', second: '#f6e7ca', accent: '#07606c', pant: '#1c2a4a', pant2: '#111a30', shell: '#f1e7d3', shell2: '#ee4f3a', neck: '#0d626d', pack: '#085864', pack2: '#efa83a', mitt: '#e8cf9d', palm: '#85532d', boot: '#d8ccb6', boot2: '#272d39', lensA: '#ff7412', lensB: '#8a1fe0', ink: '#0a2f3a', board: ['#ffb545', '#f0573e', '#a5264e', '#0b5560', '#f8ead0'], cut: 0, head: 'helmet', back: 'pack' };
    const R = { x: 0, y: 0, z: 0, vx: 11, vy: 0, vz: 0, az: 0, air: false, up: 0, land: 0, mine: false, trick: null, flip: 0, spin: 0, goal: null, pitch: -0.2, squat: 0.35, slam: 0, wing: 0, tuck: 0, grab: 0, rail: 0, fall: 0, lean: 0, yaw: 0, t: 0 };
    // flip and spin: how many times round for each turn of the clock. grab: which hand goes where.
    const TRICKS = [{ flip: 1, spin: 0, grab: 'tail' }, { flip: 0, spin: 1, grab: 'indy' }, { flip: 0, spin: 0, grab: 'method' }, { flip: -1, spin: 0, grab: 'melon' }, { flip: 1, spin: 1, grab: 'indy' }, { flip: 0, spin: -1, grab: 'nose' }];
    let hold = { on: false, mine: false, until: 0 }, heard = 0, tricks = 0, taught = 0, asked = false, soon = false, rush = 1, now = 0, crouching = 0;
    const flags = [], bits = [], track = [];
    // How long until the snow comes up again, from here.
    const airtime = () => { let t = 0, y = R.y, v = R.vy; while (t < 3.2) { t += 0.03; y += v * 0.03; v -= G * 0.03; if (y <= under(R.x + R.vx * t, R.z, y + 0.3) && v < R.vx * 0.2) break; } return t; };
    function leave(vy, mine) { R.air = true; R.rail = 0; R.vy = vy; R.up = 0; R.mine = mine; R.trick = null; R.goal = null; R.flip = R.spin = 0; R.y += 0.02; R.land = airtime(); track.push(null); burst(R.x, R.y, R.z, 10, 1.6, 0.5); }
    function begin(mine) { if (R.trick && (R.trick.flip || R.trick.spin) && R.goal === null) return; const was = R.trick; R.trick = !mine || !was ? TRICKS[tricks++ % TRICKS.length] : was; R.goal = null; R.mine ||= mine; }
    // A press. `late`: how long ago it really was. Heard at once there is time to bend the knees, otherwise it goes straight up.
    function press(mine, late = 0) {
      hold = { on: true, mine, since: now - late, until: 0 }; if (R.fall) return; if (mine) taught++;
      if (R.air) { if (R.land > 0.55) begin(mine); else soon = true; return; } // no time for a trick any more: then it is the next jump
      const it = items.find((k) => k.kind === 'kick' && R.x > k.x - 4 && R.x < k.x + k.len); if (it) { crouching = 9; return; } // it is gone at the lip anyway
      crouching = late > 0.08 ? 0.001 : 0.07;
    }
    function release(length) { if (hold.on) { hold.on = false; hold.until = hold.since + (length ?? now - hold.since); } if (R.air && R.trick) settle(); }
    // Let go: on to the next whole turn that there is time for.
    function settle() { if (R.goal !== null || !R.trick) return; const { flip, spin } = R.trick, a = flip ? R.flip / flip : spin ? R.spin / spin : 0; R.goal = a < 0.9 && R.land < 0.45 ? 0 : max(1, Math.ceil(a / TAU - 0.12)) * TAU; if (!flip && !spin) R.goal = 0; }
    function touch() {
      const { trick } = R, turned = trick ? [R.flip, R.spin].map((a) => abs(Math.round(a / TAU) * TAU - a)) : [0, 0], off = max(turned[0], turned[1] * 0.7), hit = clamp((FALL * -R.vx - R.vy) / 7, 0, 1);
      R.air = false; R.slam = 0.35 + 0.65 * hit; R.flip = R.spin = 0; R.goal = null; burst(R.x, R.y, R.z, 26 + 30 * hit, 2 + 2.6 * hit, 1);
      if (off > 0.75) { R.fall = 1.25; burst(R.x, R.y, R.z, 60, 4.5, 1); } else if (trick) { flags.push({ mine: R.mine, t: now }); if (flags.length > 40) flags.shift(); }
      R.trick = null; R.mine = false; if (soon && !R.fall) crouching = 0.07; else if (hold.mine && hold.on && off <= 0.75) hold.on = false; soon = false;
    }
    function burst(x, y, z, n, v, up) { for (let i = 0; i < n && bits.length < 520; i++) { const a = any() * TAU, f = v * (0.25 + any() * 0.75); bits.push({ x: x + (any() - 0.5) * 0.7, y: y + 0.05, z: z + (any() - 0.5) * 0.3, vx: R.vx * 0.55 + cos(a) * f, vy: (0.3 + any()) * f * up, vz: sin(a) * f * 0.5, t: 0, life: 0.45 + any() * 0.7, c: any(), r: 0.03 + any() ** 2 * 0.22 }); } }

    function step(dt) {
      now += dt; R.t += dt; make(); day += (want - day) * (1 - exp(-1.6 * dt));
      const v = R.fall ? 6 : R.rail ? 10.5 : 11.2; R.vx += (v - R.vx) * (1 - exp(-1.6 * dt));
      // Where the line goes: round the firs, straight at everything else.
      let aim = sin(R.x * 0.19) * 1.1, near = 1e9; for (const it of items) { const d = it.x + (it.kind === 'fir' ? 0 : it.kind === 'kick' ? it.len : it.len) - R.x; if (d > -0.5 && d < near && d < (it.kind === 'fir' ? 9.5 : 19)) { near = d; aim = it.kind === 'fir' ? it.way : 0; } }
      if (!R.air) { const a = clamp((aim - R.z) * 9 - R.vz * 5.2, -11, 11) * (R.rail ? 0.2 : 1); R.az += (a - R.az) * (1 - exp(-14 * dt)); R.vz += R.az * dt; } else { R.az *= exp(-6 * dt); R.vz *= exp(-1.5 * dt); }
      R.z += R.vz * dt; const x = R.x; R.x += R.vx * dt;
      // The one who rides when you do not: presses at the lip, before a trunk, and now and then for the fun of it.
      const lip = items.find((k) => k.kind === 'kick' && x < k.x + k.len && R.x >= k.x + k.len), trunk = items.find((k) => k.kind === 'log' && x < k.x - 7.2 && R.x >= k.x - 7.2);
      if (!hold.mine && hold.on && now > hold.until) release();
      if (hold.mine && hold.on && now - heard > 0.16 && R.air && R.land < 0.4) release(); // not a word from the page: it is busy, and nobody falls for that
      if (R.air) {
        R.up += dt; R.vy -= G * dt; R.y += R.vy * dt; R.land = airtime(); const { trick: k } = R;
        if (hold.on && !k && !soon && R.up > 0.13 && R.land > 0.55) begin(hold.mine);
        if (k) {
          const m = k.flip || k.spin, w = 8.6; let a = k.flip ? R.flip / k.flip : k.spin ? R.spin / k.spin : 0;
          if (R.goal === null) a += w * ease((R.up - 0.05) * 5) * dt * (m ? 1 : 0); else { const left = max(0.03, R.land - 0.16), d = R.goal - a; a = d > 0 ? min(R.goal, a + max(d / left, min(w, d * 7)) * dt) : max(R.goal, a + (d / left) * dt); }
          R.flip = a * k.flip; R.spin = a * k.spin;
        }
        const floor = under(R.x, R.z, R.y + 0.3); if (R.y <= floor && R.vy < R.vx * 0.2) { R.y = floor; const h = floor - base(R.x); touch(); R.rail = h > 0.6 && items.some((i) => i.kind === 'log' && R.x > i.x && R.x < i.x + i.len) ? 1 : 0; }
      } else {
        const y = R.y, on = R.rail; R.y = under(R.x, R.z, on ? 1e9 : -1e9); R.vy = (R.y - y) / dt;
        if (crouching > 0 && crouching < 9) { crouching -= dt; if (crouching <= 0) { crouching = 0; leave(-FALL * R.vx + 5.1, hold.mine); if (hold.mine) { begin(true); if (!hold.on) settle(); } } }
        else if (lip && !R.fall) { const mine = crouching === 9; crouching = 0; R.y = base(R.x) + lip.high; const s = (lip.high * 2) / lip.len - FALL; leave(s * R.vx + (mine ? 1.7 : 0.9), mine || (hold.on && hold.mine)); if (!mine || !hold.on) { hold = { on: true, mine: false, since: now, until: now + R.land * (0.42 + 0.2 * any()) }; R.mine = mine; } begin(mine); if (mine && !hold.on) settle(); }
        else if (trunk && !R.fall) { leave(-FALL * R.vx + 4.3, false); }
        else if (on && R.y - base(R.x) < 0.5) { R.y = y; leave(-FALL * R.vx + 4, hold.mine && hold.on); if (!hold.on) hold = { on: true, mine: false, since: now, until: now + 0.4 }; }
      }
      if (R.fall) { R.fall = max(0, R.fall - dt); if (any() < dt * 60) burst(R.x, R.y, R.z, 3, 2.6, 1); }
      // Where the limbs want to be.
      const go = (k, to, rate) => { R[k] += (to - R[k]) * (1 - exp(-rate * dt)); }, slope = R.air ? atan2(R.vy, R.vx) * 0.45 - 0.06 : R.rail ? -FALL : atan2(R.vy, R.vx);
      go('pitch', slope, R.air ? 4 : 16); R.slam *= exp(-5.5 * dt); go('lean', clamp(R.az / 12, -0.85, 0.85), 12); go('yaw', atan2(R.vz, R.vx) * 1.5 + (R.rail ? 1.25 : 0), R.rail ? 14 : 9);
      go('grab', R.air && R.trick && R.up > 0.16 && R.land > 0.3 ? 1 : 0, 13); go('tuck', R.air ? (R.trick ? (R.land < 0.28 ? 0.35 : 0.9) : 0.55) : 0, 11);
      go('squat', R.air ? 0.2 + 0.5 * R.tuck : crouching ? 0.95 : 0.34 + 0.26 * abs(R.lean) + 0.12 * sin(R.t * 2.1), R.air ? 14 : 18); go('wing', R.air ? 0.8 : R.rail ? 1 : 0.25 + 0.5 * abs(R.lean), 8);
      // Snow: off the edge in a turn, in a fan; a little all the time.
      if (!R.air && !R.rail) { const hard = abs(R.lean); let n = (30 + 440 * hard * hard) * dt; for (n = floor(n + any()); n > 0 && bits.length < 520; n--) { const s = -sign(R.lean), b = any(); bits.push({ x: R.x - 0.2 - b * 0.7, y: R.y + 0.03, z: R.z + s * 0.12, vx: R.vx * (0.35 + 0.3 * any()), vy: (0.6 + 3.2 * hard) * (0.35 + any() * 0.8), vz: s * (0.4 + 3 * hard) * any(), t: 0, life: 0.4 + 0.7 * any(), c: any(), r: 0.03 + 0.2 * any() ** 2 * (0.5 + hard) }); } }
      if (R.rail && any() < dt * 50) burst(R.x - 0.3, R.y, R.z, 1, 1.4, 1);
      if (!R.air) { const l = track.at(-1); if (!l || R.x - l[0] > 0.35) track.push([R.x, R.rail ? NaN : R.z]); } while (track.length > 130) track.shift();
      for (const b of bits) { b.t += dt; b.vy -= 5.5 * dt; const d = exp(-1.7 * dt); b.vx = (b.vx + 2.5) * d - 2.5; b.vz *= d; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < base(b.x)) { b.y = base(b.x); b.vy *= -0.2; } }
      for (let i = bits.length - 1; i >= 0; i--) if (bits[i].t > bits[i].life) { bits[i] = bits.at(-1); bits.pop(); }
      cam.x = R.x; const eye = base(R.x) + (R.y - base(R.x)) * 0.5; cam.y += (eye - cam.y) * (1 - exp(-7 * dt));
      if (asked && !(R.air && R.mine)) { asked = false; say('down'); }
    }

    // ---- Painting -----------------------------------------------------------------------------------------------------------------
    const path = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); }, poly = (pts, fill) => { path(pts); g.fillStyle = fill; g.fill(); };
    const line = (pts, c, w, shut) => { path(pts); if (shut) g.closePath(); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }, disc = (x, y, r, c, r2 = r, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r2, a, 0, TAU); g.fill(); };
    const down = (y0, y1, ...stops) => { const a = g.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => a.addColorStop(i / (stops.length - 1), c)); return a; };
    const glow = (x, y, r, c, a) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, css(c, a)); f.addColorStop(0.3, css(c, a * 0.42)); f.addColorStop(1, css(c, 0)); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); };
    const hz = () => Y0 - HIGH * S, unit = () => max(W * 0.62, H);

    // The sky is soft and hardly changes: painted small, now and then, and stretched.
    let vault = null, vaultAt = -1;
    function sky() {
      const h = hz() + H * 0.12, u = unit(); sun.x = W * (W < H ? 0.74 : 0.83); sun.y = mix(hz() - H * 0.02, H * (W < H ? 0.27 : 0.2), day);
      if (!vault || abs(vaultAt - day) > 0.006) { vaultAt = day; vault = sheet(W / 8, h / 8, (c) => { c.scale(1 / 8, 1 / 8); const G = g; g = c; g.fillStyle = down(0, h, css(L.top), css(L.high), css(L.low), css(L.rim)); g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'screen'; glow(sun.x, sun.y, u * 0.75, L.sun, 0.8); g = G; }, vault); }
      g.drawImage(vault, 0, 0, W, h); const stars = clamp(1 - day * 4, 0, 1); if (stars > 0) for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${stars * (0.35 + 0.4 * sin(now * 2 + i * 9))})`; const r = (0.6 + at(i, 9)) * ratio; g.fillRect(at(i, 7) * W, at(i, 8) ** 1.6 * h * 0.55, r, r); }
      disc(sun.x, sun.y, u * 0.036, css(L.sun));
      // Long thin clouds, lit from below.
      for (let i = 0; i < 7; i++) { const w = unit() * (0.35 + 0.5 * at(i, 21)), x = ((at(i, 22) * 1.6 + now * 0.004 * (1 + i % 3)) % 1.6 - 0.3) * W; g.globalAlpha = 0.5; g.drawImage(cloud(), x, h * (0.16 + 0.6 * at(i, 23)), w, w * (0.03 + 0.03 * at(i, 24))); } g.globalAlpha = 1;
    }
    const sun = { x: 0, y: 0 }; let tinted = null, tintedAt = -1;
    const cloud = () => { if (abs(tintedAt - day) > 0.04 || !tinted) { tintedAt = day; tinted = sheet(256, 16, (c) => { const t = blend(L.haze, L.snow, 0.4), a = c.createLinearGradient(0, 0, 256, 0); a.addColorStop(0, css(t, 0)); a.addColorStop(0.35, css(t, 0.8)); a.addColorStop(1, css(t, 0)); c.fillStyle = a; c.beginPath(); c.ellipse(128, 8, 128, 7, 0, 0, TAU); c.fill(); }, tinted); } return tinted; };

    // Peaks of flat facets, as on a trail map. Those turned to the sun are lit, ribs of rock come through, and the wind blows the snow off the tops.
    function range(k, speed, lift) {
      const u = unit(), y = hz() + lift * H, span = u * 2.3, lit = css(k ? L.midLit : L.farLit), dim = css(k ? L.mid : L.far), rock = css(k ? L.rock : L.far, 0.8), soft = css(k ? L.midLit : L.farLit, 0.3);
      for (const p of peaks[k]) {
        const x = (((p.x - cam.x * speed) % 1 + 1) % 1) * span - u * 0.3, h = p.h * u, P = (a, b) => [x + (a < 0 ? p.l : p.r) * u * a, y - h * b], [a, b, c, d, e] = p.ribs; if (x + p.r * u < 0 || x - p.l * u > W) continue;
        const west = [P(0, 1), P(-0.16, 0.80), P(-0.23, 0.79), P(-0.42, 0.52 + 0.06 * a), P(-0.55, 0.47), P(-0.76, 0.2), P(-1, 0)], east = [P(0, 1), P(0.13, 0.84), P(0.2, 0.71), P(0.34, 0.62 - 0.05 * b), P(0.5, 0.36), P(0.68, 0.27), P(1, 0)], ridge = [P(0, 1), P(0.03, 0.82), P(-0.05, 0.66), P(0.09 + 0.05 * c, 0.46), P(0.0, 0.30), P(0.16 * d, 0)];
        poly([...west, ...east.slice().reverse()], dim); poly([...east, ...ridge.slice().reverse()], lit);
        poly([P(-0.16, 0.8), P(-0.02, 0.7), P(-0.17, 0.52), P(-0.13, 0.36), P(-0.32, 0.12), P(-0.34, 0.34), P(-0.28, 0.5), P(-0.29, 0.68)], soft); poly([P(-0.55, 0.47), P(-0.46, 0.36), P(-0.56, 0.1), P(-0.72, 0.02), P(-0.66, 0.24)], soft);
        poly([P(0.13, 0.84), P(0.15, 0.7), P(0.11, 0.58), P(0.22, 0.46), P(0.24, 0.6), P(0.2, 0.71)], dim); poly([P(0.34, 0.6), P(0.33, 0.44), P(0.42 + 0.05 * e, 0.2), P(0.34, 0.02), P(0.56, 0.1), P(0.5, 0.36)], dim); poly([P(0.68, 0.27), P(0.66, 0.12), P(0.78, 0), P(0.84, 0.12)], dim);
        if (k) { poly([P(0.02, 0.93), P(0.05, 0.78), P(0.01, 0.7), P(-0.03, 0.84)], rock); poly([P(-0.42, 0.5), P(-0.36, 0.38), P(-0.4, 0.24), P(-0.47, 0.38)], rock); poly([P(0.06, 0.5), P(0.12, 0.36), P(0.08, 0.2), P(0.02, 0.34)], rock); }
        if (p.h > 0.24) { const w = u * (0.2 + 0.02 * sin(now * 0.7 + x)); g.globalAlpha = 0.8; g.save(); g.translate(x + u * 0.004, y - h); g.rotate(0.1); g.drawImage(cloud(), -w * 0.98, -w * 0.05, w, w * 0.09); g.restore(); g.globalAlpha = 1; }
      }
      const top = y - H * 0.2; g.fillStyle = down(top, y, css(L.haze, 0), css(L.haze, 0.8)); g.fillRect(0, top, W, H * 0.24);
    }
    // Wooded ridges on the other side of the valley, with the mist between them.
    function ridge(c, speed, lift, high, seed) {
      const y0 = hz() + lift * H, w = S * 0.16 * (1 + lift * 4), off = cam.x * S * speed, i0 = floor(off / w); g.fillStyle = down(y0 - high * H, y0 + high * H * 1.5, css(c), css(blend(c, L.low, 0.55))); const deep = min(H, hz() + S * 1.5 + W * FALL * 0.4); g.beginPath(); g.moveTo(0, deep);
      for (let i = i0 - 1; (i - i0 - 1) * w < W; i++) { const x = i * w - off, y = y0 - (wave(i * 0.045, seed) + 0.35 * wave(i * 0.17, seed + 1)) * high * H, t = w * (1.3 + 1.7 * at(i, seed)); g.lineTo(x, y); g.lineTo(x + w * 0.5, y - t); } g.lineTo(W, deep); g.fill();
    }
    // One fold of the slope, from its crest to the bottom of the page.
    function fold(z, c, low, rim, next) {
      const k = fit(z), n = W / (S * k), from = cam.x - X0 / (S * k) - 1, step = max(0.45, n / 46), a = [], i0 = floor(from / step); for (let i = i0; i * step < from + n + 2 + step; i++) a.push([px(i * step, z), py(ground(i * step, z), z)]);
      const m = py(ground(cam.x, z), z), f = g.createLinearGradient(X0, m, X0 - S * 0.5, m + S * 2.4 * k); f.addColorStop(0, css(c)); f.addColorStop(1, css(low)); g.fillStyle = f; g.beginPath(); if (next === undefined) g.moveTo(-9, H + 9); for (const p of a) g.lineTo(p[0], p[1]); if (next === undefined) g.lineTo(W + 9, H + 9); else for (let j = 12, K = S * fit(next); j >= 0; j--) { const X = (W + 18) * j / 12 - 9, x = cam.x + (X - X0) / K; g.lineTo(X, max(py(ground(cam.x + (X - X0) / S / k, z), z), py(ground(x, next), next)) + S * 0.3); } g.fill();
      if (rim) line(a, css(L.edge, rim), max(1, S * 0.035 * k));
    }
    // Ripples that the wind left in the snow.
    function ripples(z, gap, seed) { const k = fit(z), from = floor((cam.x - X0 / (S * k)) / gap) - 2, c = css(L.shade, 0.13); for (let i = from; (i - from - 4) * gap * S * k < W; i++) { const x = (i + at(i, seed)) * gap, d = z + (at(i, seed + 1) - 0.5) * 3, l = 0.5 + at(i, seed + 2) * 1.2; line([0, 0.3, 0.7, 1].map((t) => [px(x + t * l, d - 0.12 * sin(t * PI)), py(base(x + t * l), d - 0.12 * sin(t * PI))]), c, S * k * 0.035); } }
    function tree(x, z, tall, n) {
      const k = fit(z), h = tall * S * k, w = h * 0.56, X = px(x, z), Y = py(ground(x, z), z) + h * 0.03; if (X + w < 0 || X - w > W || Y - h > H) return; const [fx, fw, fh] = firs.at[(h > firs.tall * 0.5 ? 0 : h > firs.tall * 0.2 ? 5 : 10) + n % 5];
      // Its shadow lies towards us: the sun is behind it.
      if (z < 30) { const l = mix(1.15, 0.7, day); poly([[X + w * 0.05, Y - h * 0.035], [X - w * 0.42 - h * 0.12 * l, Y + h * 0.06 * l], [X - h * 0.62 * l, Y + h * 0.36 * l], [X + w * 0.12 - h * 0.1 * l, Y + h * 0.13 * l]], css(L.shade, 0.3)); }
      g.drawImage(firs.now, fx, 0, fw, fh, X - w / 2, Y - h, w, h);
    }
    function woods(z, gap, tall, seed, fill = 0.8) { const k = fit(z), from = floor((cam.x - X0 / (S * k)) / gap) - 2, to = (cam.x + (W - X0) / (S * k)) / gap + 2; for (let i = from; i < to; i++) if (at(i, seed) < fill + wave(i * gap * 0.045, 97) * 1.5) tree((i + at(i, seed + 1) * 0.8) * gap, z + at(i, seed + 2) * 1.5, tall * (0.65 + 0.6 * at(i, seed + 3)), floor(at(i, seed + 4) * 5)); }
    function mist(z, a) { const y = py(ground(cam.x, z), z), h = S * (0.8 + 0.1 * sin(now * 0.4 + z)); g.save(); g.transform(1, FALL, 0, 1, 0, y - X0 * FALL); g.fillStyle = down(-h, h * 0.5, css(L.haze, 0), css(L.haze, a), css(L.haze, 0)); g.fillRect(0, -h, W, h * 1.5); g.restore(); }

    function kicker(it) {
      const n = 12, top = [], far = [], foot = [], z = 1.35; for (let i = 0; i <= n; i++) { const x = it.x + it.len * i / n, y = base(x) + ramp(it, x); top.push([px(x, -z), py(y, -z)]); far.unshift([px(x, z), py(y, z)]); foot.unshift([px(x, -z), py(base(x), -z) + 2]); }
      const x = it.x + it.len, back = [[px(x, z), py(base(x), z)], [px(x, -z), py(base(x), -z)]]; if (back[1][0] < -S || top[0][0] > W + S) return;
      disc(px(it.x + it.len * 0.5, -1.7), py(base(it.x + it.len * 0.5), -1.9), S * 3.2, css(L.shade, 0.3), S * 0.28, FALL);
      poly([...top, ...far], css(blend(L.snow, L.edge, 0.5))); const f = [...top, ...foot]; poly(f, down(top[n][1], foot[0][1], css(blend(L.deep, L.snow, 0.35)), css(L.deep)));
      for (const x of [2.6, 3.6, 4.6]) { const X = it.x + x, at = px(X, -z); line([[at, py(base(X) + ramp(it, X), -z)], [at, py(base(X), -z)]], css(L.shade, 0.35), max(1, S * 0.02)); }
      line([top[n], far[0]], tone('#1f66ad'), S * 0.05);
      for (const s of [z, -z]) { const X = px(x, s), Y = py(base(x) + it.high, s), h = S * 0.95; line([[X, Y + S * 0.1], [X, Y - h]], tone('#123c30'), S * 0.045); const w = S * 0.55, b = sin(now * 13 + s) * S * 0.05; g.fillStyle = tone('#ffc21a'); g.beginPath(); g.moveTo(X, Y - h); g.quadraticCurveTo(X - w * 0.5, Y - h + b, X - w, Y - h + S * 0.17 - b); g.quadraticCurveTo(X - w * 0.5, Y - h + S * 0.26 + b, X, Y - h + S * 0.32); g.fill(); }
    }
    function log(it) {
      const a = [px(it.x, 0), py(base(it.x) + 0.45, 0)], b = [px(it.x + it.len, 0), py(base(it.x + it.len) + 0.45, 0)]; if (b[0] < -S || a[0] > W + S) return;
      const bark = (dy, w, c) => line([a, b].map((p) => [p[0], p[1] + dy * S]), c, w * S);
      bark(0.42, 0.34, css(L.shade, 0.35)); for (const f of [0.12, 0.88]) { const X = mix(a[0], b[0], f), Y = mix(a[1], b[1], f); poly([[X - S * 0.12, Y], [X + S * 0.12, Y], [X + S * 0.2, Y + S * 0.5], [X - S * 0.2, Y + S * 0.5]], tone('#4a3022')); }
      bark(0, 0.46, tone('#5b3a27')); bark(0.1, 0.2, tone('#3f281c')); bark(-0.1, 0.05, tone('#8a5d3c')); bark(-0.21, 0.11, css(L.snow));
      for (const [r, c] of [[0.1, '#c99662'], [0.055, '#8a5d3c'], [0.035, '#c99662']]) disc(a[0], a[1], S * r, tone(c), S * r * 2.3);
    }

    // ---- Somebody on it: bones in space, so that a flip is a flip and a turn is a turn, painted flat ------------------------------------------------
    const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sum = (o, ...r) => { for (let i = 0; i < r.length; i += 2) o = add(o, r[i], r[i + 1]); return o; }, unitOf = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const joint = (a, b, l1, l2, way) => { const d = add(b, a, -1), D = clamp(hypot(...d), 0.05, (l1 + l2) * 0.998), u = unitOf(d), t = (l1 * l1 - l2 * l2 + D * D) / (2 * D), k = way[0] * u[0] + way[1] * u[1] + way[2] * u[2], side = unitOf(add(way, u, -k)); return sum(a, u, t, side, sqrt(max(0, l1 * l1 - t * t))); };
    const reach = (a, b, l) => { const d = add(b, a, -1), D = hypot(...d); return D > l ? add(a, d, l / D) : b; };
    const spinY = (p, a) => [p[0] * cos(a) - p[2] * sin(a), p[1], p[0] * sin(a) + p[2] * cos(a)], spinZ = (p, a) => [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a), p[2]], spinX = (p, a) => [p[0], p[1] * cos(a) - p[2] * sin(a), p[1] * sin(a) + p[2] * cos(a)];
    function rider() {
      const ski = gear === 'ski', w = worn, U = [0, 1, 0], left = ski ? [0, 0, 1] : [1, 0, 0], chest = ski ? [1, 0, 0] : [0, 0, -1], X = [1, 0, 0];
      const tumble = R.fall ? ease((1.25 - R.fall) / 0.8) * -TAU : 0, c = clamp(R.squat + R.slam * 0.75 + (R.fall ? 0.5 : 0), 0, 1), k = R.trick?.grab || 'none', gr = R.grab, method = k === 'method' ? gr : 0, pivot = (R.air || R.fall ? 1 : 0) * 0.72;
      const place = (p) => { p = spinZ(spinY(spinX(add(p, [0, -pivot, 0]), R.lean * 0.95 + method * 0.55), R.yaw + R.spin), R.pitch + R.flip + tumble + (method ? 0.12 * method : 0)); const z = R.z + p[2]; return [px(R.x + p[0], z), py(R.y + pivot + p[1], z), z]; };
      // Hips over the feet, chest over the knees, shoulders turned the way they go.
      const back = ski ? 0.12 : 0.13, hip = sum([0, 0, 0], U, mix(0.90, 0.40, c), chest, -back * c + method * 0.22 + (ski ? -0.02 : 0), X, k === 'tail' ? 0.14 * gr : k === 'nose' ? -0.14 * gr : 0), a = mix(0.12, ski ? 0.95 : 0.8, c) * (1 - 1.1 * method) + (k === 'indy' ? 0.15 * gr : 0);
      const tw = ski ? 0 : 0.55 - gr * (k === 'indy' || k === 'tail' ? 0.35 : 0) + method * 0.2, t = unitOf(sum([0, 0, 0], U, cos(a), chest, sin(a), X, ski ? 0 : 0.08 - (k === 'tail' ? 0.3 * gr : k === 'nose' ? -0.3 * gr : 0))), front = sum([0, 0, 0], chest, cos(tw), left, sin(tw)), across = sum([0, 0, 0], left, cos(tw), chest, -sin(tw));
      const neck = add(hip, t, 0.50), sh = [add(add(neck, t, -0.06), across, 0.185), add(add(neck, t, -0.06), across, -0.185)], hips = [add(hip, left, 0.095), add(hip, left, -0.095)], eagle = ski && k === 'method' ? gr : 0;
      const foot = ski ? [[0, 0.1, 0.13 + eagle * 0.3], [0, 0.1, -0.13 - eagle * 0.3]] : [[0.25, 0.1, 0], [-0.25, 0.1, 0]], knee = foot.map((f, i) => joint(hips[i], f, 0.44, 0.44, sum(chest, left, ski ? 0 : i ? -0.45 : 0.45)));
      // Hands: out for balance, up in the air, or on the edge.
      const flap = sin(R.t * 5.3) * 0.05 + (R.fall ? sin(R.t * 26) * 0.35 : 0), free = (i) => { const s = i ? -1 : 1; return sum(neck, across, s * mix(ski ? 0.30 : 0.36, 0.52, R.wing), t, mix(-0.34, 0.06 + (i ? 0.1 : 0), R.wing) + s * flap, front, mix(ski ? 0.34 : 0.2, 0.12, R.wing)); }, hands = [free(0), free(1)];
      const spots = { indy: [1, ski ? [0.05, 0.06, -0.2] : [-0.04, 0.03, -0.15]], melon: [0, ski ? [-0.1, 0.06, 0.2] : [0.06, 0.03, 0.15]], method: [0, [0.12, 0.03, 0.15]], tail: [1, [-0.62, 0.1, ski ? -0.14 : -0.02]], nose: [0, [0.62, 0.1, ski ? 0.14 : -0.02]] };
      if (spots[k] && !eagle) { const [i, p] = spots[k]; hands[i] = add(hands[i], add(p, hands[i], -1), gr); hands[1 - i] = add(hands[1 - i], sum([0, 0, 0], t, 0.32, across, i ? 0.05 : -0.05), gr); }
      for (const i of [0, 1]) hands[i] = reach(sh[i], hands[i], 0.55); const elbow = hands.map((h, i) => joint(sh[i], h, 0.28, 0.28, sum([0, 0, 0], U, -0.8, front, -0.5, across, i ? -0.5 : 0.5)));
      const look = unitOf(ski ? sum([0, 0, 0], chest, 1, [0, 0, -1], 0.42, U, -0.08) : sum([0, 0, 0], X, 0.85, chest, 0.62, U, -0.1)), head = sum(neck, t, 0.13, U, 0.07, front, 0.02);

      // Painted from the far side to the near one. Each piece twice: whole in its shade, and smaller, moved towards the light, in its colour.
      const parts = [], put = (z, f) => parts.push([z, f]), sz = S * fit(R.z), lx = 0.22, ly = -0.26;
      const pill = (p, q, a, b, fill) => { const dx = q[0] - p[0], dy = q[1] - p[1], d = hypot(dx, dy), f = atan2(dy, dx), o = Math.acos(clamp((a - b) / (d || 1), -1, 1)); g.fillStyle = fill; g.beginPath(); if (d < abs(a - b) + 0.5) g.arc(a > b ? p[0] : q[0], a > b ? p[1] : q[1], max(a, b), 0, TAU); else { g.arc(p[0], p[1], a, f + o, f - o + TAU); g.arc(q[0], q[1], b, f - o, f + o); } g.fill(); };
      const limb = (A, B, a, b, hex, bias = 0) => { const p = place(A), q = place(B); a *= sz; b *= sz; put((p[2] + q[2]) / 2 + bias, (ink) => { if (ink) return pill(p, q, a + ink, b + ink, INK); pill(p, q, a, b, tone(hex, 0.62)); const s = (v, r) => [v[0] + lx * r, v[1] + ly * r]; pill(s(p, a), s(q, b), a * 0.76, b * 0.76, tone(hex)); }); };
      const INK = css(blend(L.tint, [10, 30, 34], 0.93));
      // What is under their feet, with its own colours on it. Seen from below it is the base.
      const plank = (z0, half, from, to, tip) => {
        const n = 10, P = (s, e) => { const x = mix(from, to, s), over = max(0, x - (to - tip)) + max(0, from + tip - x), taper = sqrt(max(0, 1 - (clamp(over / tip, 0, 1)) ** 3)); return place([x, 0.03 + over * over * (ski ? 0.9 : 1.5), z0 + e * half * taper]); }, A = [], B = []; for (let i = 0; i <= n; i++) { A.push(P(i / n, -1)); B.push(P(i / n, 1)); }
        const all = [...A, ...B.slice().reverse()], base = all.reduce((s, p, i) => { const b = all[(i + 1) % all.length]; return s + p[0] * b[1] - b[0] * p[1]; }, 0) > 0;
        put((A[5][2] + B[5][2]) / 2 + (base ? -0.09 : 0.09), (ink) => { g.lineJoin = 'round'; line(all, ink ? INK : tone(w.ink, 0.9), (ink || 0) * 2 + sz * 0.045, true); if (!ink) for (let i = 0; i < n; i++) poly([A[i], A[i + 1], B[i + 1], B[i]], tone(w.board[base ? (i < 3 || i > 6 ? 0 : 1) : min(4, abs(i - 4.5) | 0)])); });
      };
      if (ski) for (const f of foot) plank(f[2], 0.052, -0.78, 0.95, 0.2); else plank(0, 0.145, -0.79, 0.79, 0.24);
      for (const i of [0, 1]) {
        const toe = add(add(foot[i], chest, 0.13), U, -0.035), heel = add(add(foot[i], chest, -0.07), U, -0.03); limb(heel, toe, 0.07, 0.062, w.boot2, 0.01); limb(add(foot[i], U, 0.02), sum(foot[i], add(knee[i], foot[i], -1), 0.30), 0.078, 0.082, w.boot);
        limb(sum(foot[i], add(knee[i], foot[i], -1), 0.34), knee[i], 0.094, 0.092, w.pant); limb(knee[i], hips[i], 0.094, 0.118, w.pant, -0.01);
        const cuff = add(elbow[i], add(hands[i], elbow[i], -1), 0.86), arm = w.cut === 5 ? w.second : w.main; limb(sh[i], elbow[i], 0.082, 0.07, w.cut === 0 || w.cut === 3 ? w.second : arm); limb(elbow[i], cuff, 0.072, 0.062, arm); limb(cuff, hands[i], 0.05, 0.064, w.mitt, -0.02);
        if (ski) { const tip = sum(hands[i], X, -0.62 - 0.1 * R.wing, U, -0.42 + (R.air ? 0.3 : 0)); const p = place(hands[i]), q = place(tip); put(p[2] + 0.02, (ink) => { g.lineCap = 'round'; line([p, q], ink ? INK : tone('#d9dee2'), sz * 0.026 + (ink || 0) * 1.4); g.lineCap = 'butt'; }); }
      }
      // The jacket, with the pattern of its cut across it.
      const c4 = [add(sh[0], across, -0.03), add(sh[1], across, 0.03), add(add(hip, left, -0.10), t, 0.0), add(add(hip, left, 0.10), t, 0.0)].map(place), torso = place(add(hip, t, 0.27)), spine = [place(hip), place(neck)];
      put(torso[2], (ink) => {
        g.lineJoin = 'round';
        const body = (r, fill) => { poly(c4, fill); line(c4, fill, r * 2, true); const [p, q] = spine; g.lineCap = 'round'; line([p, [mix(p[0], q[0], 0.86), mix(p[1], q[1], 0.86)]], fill, r * 2.5); g.lineCap = 'butt'; };
        if (ink) return body(sz * 0.095 + ink, INK); body(sz * 0.095, tone(w.main, 0.62)); g.save(); g.translate(sz * 0.02, -sz * 0.024); body(sz * 0.072, tone(w.main)); g.restore();
        // The pattern goes along the spine: from, to and in which colour.
        const [p, q] = spine, ax = q[0] - p[0], ay = q[1] - p[1], l = hypot(ax, ay) || 1, wide = sz * 0.26, band = (f0, f1, hex, skew = 0) => { const n = [-ay / l * wide, ax / l * wide], P = (f, s) => [p[0] + ax * (f + skew * s) + n[0] * s, p[1] + ay * (f + skew * s) + n[1] * s]; poly([P(f0, -1), P(f0, 1), P(f1, 1), P(f1, -1)], tone(hex)); };
        if (l < sz * 0.12) return; g.save(); path(c4); g.clip(); // only on what faces us
        for (const [a, b, c, skew] of [[[0.62, 1.2, 'second']], [[0.42, 0.78, 'second'], [0.38, 0.43, 'accent']], [[0.35, 0.7, 'second', 0.3]], [[0.7, 1.2, 'second', 0.12], [0.6, 0.7, 'accent', 0.12]], [0.1, 0.4, 0.7].map((f) => [f, f + 0.13, 'second']), [[0.5, 0.8, 'second', -0.2], [0.32, 0.5, 'accent', -0.2]], [0.3, 0.6].map((f) => [f, f + 0.06, 'lensA'])][w.cut] || []) band(a, b, w[c], skew); g.restore();
      });
      if (w.back === 'pack') { limb(sum(hip, t, 0.12, front, -0.17), sum(hip, t, 0.40, front, -0.17), 0.12, 0.105, w.pack, 0.03); limb(sum(hip, t, 0.14, front, -0.25), sum(hip, t, 0.24, front, -0.25), 0.06, 0.06, w.pack2, 0.05); }
      if (w.back === 'scarf' || w.back === 'cape') { const cape = w.back === 'cape', p = place(add(neck, front, -0.08)), n = 6, line = []; for (let i = 0; i <= n; i++) line.push([p[0] - i * sz * (cape ? 0.13 : 0.17), p[1] + sin(now * 11 - i * 0.9) * sz * 0.035 * i * 0.6 + (R.vy + 2) * i * sz * 0.012]); put(p[2] + (cape ? 0.08 : 0.02), (ink) => { const h = (i) => sz * (cape ? 0.10 + 0.055 * i : 0.05 + 0.006 * i) + (ink || 0); poly([...line.map((v, i) => [v[0], v[1] - h(i) * 0.7]), ...line.map((v, i) => [v[0] - (ink || 0), v[1] + h(i) * (cape ? 1.6 : 0.7)]).reverse()], ink ? INK : tone(cape ? w.accent : w.second)); }); }
      // Head: the collar, the hat, and goggles that look down the hill.
      limb(add(neck, t, -0.03), add(neck, t, 0.06), 0.085, 0.08, w.neck);
      const hd = place(head), eye = place(add(head, look, 0.12)), crown = place(add(head, U, 0.15)), side = unitOf([look[2], 0, -look[0]]), e1 = place(sum(head, look, 0.105, side, 0.095)), e2 = place(sum(head, look, 0.105, side, -0.095)), seen = eye[2] < hd[2] + 0.075;
      put(hd[2] - 0.03, (ink) => {
        const r = sz * 0.142, tilt = atan2(crown[1] - hd[1], crown[0] - hd[0]) + PI / 2; if (ink) { disc(hd[0], hd[1], r + ink, INK); if (w.head === 'bobble') disc(hd[0] + sin(tilt) * r * 1.35, hd[1] - cos(tilt) * r * 1.35, r * 0.42 + ink, INK); return; }
        disc(hd[0], hd[1], r, tone(w.shell, 0.66)); disc(hd[0] + r * lx, hd[1] + r * ly, r * 0.78, tone(w.shell));
        g.save(); g.translate(hd[0], hd[1]); g.rotate(tilt); g.fillStyle = tone(w.shell2); if (w.head === 'helmet') { g.beginPath(); g.moveTo(-r * 0.16, -r * 0.98); g.quadraticCurveTo(-r * 0.75, -r * 0.55, -r * 0.92, r * 0.1); g.lineTo(-r * 0.62, r * 0.1); g.quadraticCurveTo(-r * 0.4, -r * 0.5, r * 0.1, -r * 0.98); g.fill(); } else if (w.head === 'ears') for (const s of [-1, 1]) disc(s * r * 0.62, -r * 0.9, r * 0.36, tone(w.main)); else { g.fillRect(-r * 0.98, -r * 0.18, r * 1.96, r * 0.36); if (w.head === 'bobble') disc(0, -r * 1.35, r * 0.42, tone(w.shell2)); } g.restore();
        if (!seen) return line([-0.95, 0.95].map((k) => [hd[0] + cos(tilt) * r * k, hd[1] + sin(tilt) * r * k]), tone(w.ink), r * 0.36);
        const mx = (e1[0] + e2[0]) / 2, my = (e1[1] + e2[1]) / 2; line([[hd[0] - (mx - hd[0]) * 1.1, hd[1] - (my - hd[1]) * 1.1], [mx, my]], tone(w.ink), r * 0.32);
        g.lineCap = 'round'; line([e1, e2], tone(w.ink), r * 0.86); const l = g.createLinearGradient(e1[0], e1[1] - r * 0.4, e2[0], e2[1] + r * 0.4); l.addColorStop(0, tone(w.lensA)); l.addColorStop(1, tone(w.lensB)); line([e1, e2], l, r * 0.58);
        line([0.2, 0.5].map((k) => [mix(e1[0], e2[0], k), mix(e1[1], e2[1], k) - r * 0.13]), 'rgba(255,255,255,.75)', r * 0.12); g.lineCap = 'butt';
      });
      parts.sort((a, b) => b[0] - a[0]); for (const p of parts) p[1](max(1, sz * 0.022)); for (const p of parts) p[1](0);
    }

    function shadow() { const h = R.y - base(R.x), a = clamp(0.5 - h * 0.07, 0.14, 0.5), y = base(R.x - 0.3) + (R.rail ? 0.72 : 0) + (R.air ? 0 : R.y - base(R.x)); disc(px(R.x - 0.35 - h * 0.12, R.z - 0.35), py(y, R.z - 0.35), S * max(0.3, 0.95 - h * 0.05), css(L.shade, a), S * 0.11, FALL); }
    function trail() { g.lineJoin = 'round'; for (const [w, c, dz] of [[0.16, css(L.shade, 0.55), 0], [0.05, css(L.edge, 0.9), 0.1]]) { g.strokeStyle = c; g.lineWidth = S * w; g.beginPath(); let on = false; for (const p of track) { if (!p || p[1] !== p[1]) { on = false; continue; } const X = px(p[0], p[1] + dz), Y = py(under(p[0], 0, -1e9), p[1] + dz); on ? g.lineTo(X, Y) : g.moveTo(X, Y); on = true; } if (!R.air && on && !R.rail) g.lineTo(px(R.x, R.z + dz), py(R.y, R.z + dz)); g.stroke(); } }
    function dust(far) {
      dyed ||= (worn.trail || ['#ffffff']).map((h, i) => (puff[i] = sheet(48, 48, (c) => { const f = c.createRadialGradient(24, 24, 0, 24, 24, 24), t = blend(L.edge, rgb(h), h === '#ffffff' ? 0.35 : 0.75); f.addColorStop(0, css(t, 0.95)); f.addColorStop(0.45, css(t, 0.55)); f.addColorStop(1, css(t, 0)); c.fillStyle = f; c.fillRect(0, 0, 48, 48); }, puff[i])));
      for (let i = 0; i < bits.length; i++) { const b = bits[i]; if (b.z > R.z !== far) continue; const t = b.t / b.life, k = fit(b.z), r = b.r * (b.r > 0.08 ? 1 + t * 2.6 : 0.45) * S * k; g.globalAlpha = b.r > 0.08 ? (1 - t) * 0.8 : 1 - t * t; g.drawImage(dyed[(b.c * dyed.length) | 0], px(b.x, b.z) - r, py(b.y, b.z) - r, r * 2, r * 2); } g.globalAlpha = 1;
    }
    // The wind: snow over the snow, and flakes between us and all this.
    function drift(from, to) { for (let i = from; i < to; i++) { const z = 7 - i * 1.5, k = fit(z), n = W / (S * k) + 8, x = cam.x - X0 / (S * k) - 4 + ((((at(i, 31) * n - now * (3 + i % 3) - cam.x) % n) + n) % n), w = S * k * (3 + 3 * at(i, 32)); g.save(); g.translate(px(x, z), py(ground(x, z), z)); g.rotate(atan2(FALL, 1)); g.globalAlpha = 0.45; g.drawImage(cloud(), -w / 2, -S * 0.2 * k, w, S * 0.3 * k); g.restore(); } g.globalAlpha = 1; }
    function flakes() { const c = css(L.edge, 0.85); for (let i = 0; i < 54; i++) { const d = 0.5 + at(i, 41) * 1.6, x = (((at(i, 42) * 1.2 - (cam.x * 0.035 + now * 0.05) * d) % 1.2) + 1.2) % 1.2 * W - W * 0.1, y = (at(i, 43) + (now * 0.07 - cam.x * 0.0045) * d + 0.01 * sin(now * 2 + i)) % 1, r = S * 0.017 * d; disc(x, (y < 0 ? y + 1 : y) * H, r * 2.4, c, r, FALL * 0.6); } }
    // A line of pennants: one for everything that was landed. Yellow ones are yours.
    function bunting() {
      const [x0, y0, x1, y1] = (ends || [size[0] * 0.4, 60, size[0], 40]).map((v) => v * ratio), len = hypot(x1 - x0, y1 - y0), w = clamp(S * 0.34, 9 * ratio, 30 * ratio), sag = len * 0.07, n = max(1, floor(len / (w * 1.25))), P = (t) => [mix(x0, x1, t), mix(y0, y1, t) + 4 * sag * t * (1 - t) + sin(now * 1.7 + t * 9) * w * 0.05];
      line(Array.from({ length: 25 }, (_, i) => P(i / 24)), tone('#123c30'), max(1, w * 0.07));
      const list = flags.slice(-n); list.forEach((f, i) => { const p = P((i + 0.7) / n), t = now - f.t, s = t < 0.45 ? 1 + 0.9 * sin(t * PI / 0.45) * (1 - t) - (t < 0.06 ? 0.6 : 0) : 1, b = sin(now * 5 + i) * w * 0.1; poly([[p[0] - w * 0.46 * s, p[1]], [p[0] + w * 0.46 * s, p[1]], [p[0] - b, p[1] + w * 1.15 * s]], tone(f.mine ? '#ffc21a' : i % 2 ? '#1c5644' : '#f4f8fb')); });
    }
    // Shows how without a word: a key that goes down when the rider jumps and comes up when they let go. On glass it is a finger. Gone once you have done it.
    let glass = false, hint = 1;
    function key() {
      hint += ((taught > 1 || frozen ? 0 : 1) - hint) * 0.06; if (hint < 0.02) return; const u = clamp(S / 104, 0.62 * ratio, 1.4 * ratio) * (W < H ? 1.15 : 1), x = X0, y = H - foot * ratio - (glass ? 38 : 40) * u, d = hold.on && (R.air || crouching) ? 1 : 0; g.save(); g.globalAlpha = hint; g.translate(x, y); g.lineJoin = g.lineCap = 'round';
      if (glass) { if (d) { g.strokeStyle = '#ffc21a'; g.lineWidth = 5 * u; g.beginPath(); g.arc(0, -8 * u, 22 * u, 0, TAU); g.stroke(); } g.translate(0, d ? 0 : 9 * u); g.fillStyle = '#f4f8fb'; g.strokeStyle = '#0b211b'; g.lineWidth = 4 * u; g.beginPath(); g.moveTo(-8 * u, 44 * u); g.lineTo(-8 * u, -8 * u); g.arc(0, -8 * u, 8 * u, PI, 0); g.lineTo(8 * u, 16 * u); g.quadraticCurveTo(27 * u, 16 * u, 27 * u, 44 * u); g.stroke(); g.fill(); }
      else { const w = 118 * u, h = 34 * u, r = 7 * u, box = (y, h, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(r - w / 2, y); for (const [x, y1, x2, y2] of [[w / 2, y, w / 2, y + h], [w / 2, y + h, -w / 2, y + h], [-w / 2, y + h, -w / 2, y], [-w / 2, y, w / 2, y]]) g.arcTo(x, y1, x2, y2, r); g.fill(); }, dy = d ? 6 * u : 0; box(-h / 2 - 3 * u, h + 14 * u, '#0b211b'); box(-h / 2 + 5 * u, h + 3 * u, '#c3d9d6'); box(-h / 2 + dy, h, d ? '#ffc21a' : '#f4f8fb'); g.lineCap = 'butt'; g.lineJoin = 'miter'; line([[-19, -5], [-19, 5], [19, 5], [19, -5]].map(([x, y]) => [x * u, dy + y * u]), '#0b211b', 4 * u); }
      g.restore();
    }

    let frozen = false, weary = false, back = null, backAt = 9, nth = 0;
    function paint() {
      light(); grow(); const G = g, deep = min(H, hz() + S * 1.8) | 0; // what is far away hardly moves: every third time will do, or every fourth
      if (back?.width !== W || back.height !== deep || !(nth % (weary ? 4 : 3)) || abs(backAt - day) > 0.02) { backAt = day; back = sheet(W, deep, (c) => { g = c; sky(); range(0, 0.00035, 0.03); range(1, 0.0008, 0.07); ridge(L.wood1, 0.02, 0.075, 0.10, 51); ridge(L.wood2, 0.045, 0.125, 0.12, 53); g = G; }, back); } nth++; g.drawImage(back, 0, 0); ridge(L.wood3, 0.09, 0.20, 0.13, 55);
      const s = (t) => blend(L.snow, L.deep, t); fold(44, s(0.5), L.deep, 0.4, 30); woods(43, 2.1, 4.8, 60, 0.62); woods(36, 2.5, 4.8, 65, 0.55); mist(34, 0.6); fold(30, s(0.36), s(0.85), 0.5, 18); woods(28, 3.4, 5, 70, 0.55); fold(18, s(0.26), s(0.75), 0.7, 11); woods(17, 5, 4.6, 80, 0.5); fold(11, s(0.16), s(0.6), 0.9, 6); woods(9.5, 9, 4, 85, 0.45); fold(6, s(0.06), s(0.5), 1, 2.6); fold(2.6, s(0), s(0.42), 0.5, -3.4); ripples(1.2, 1.5, 61); ripples(-2, 1.2, 63);
      const mine = items.filter((i) => i.kind === 'fir'); drift(0, 4); for (const it of items) if (it.kind === 'kick') kicker(it); trail(); for (const it of mine) if (it.z > R.z) tree(it.x, it.z, it.tall, it.n); for (const it of items) if (it.kind === 'log') log(it);
      shadow(); dust(true); rider(); dust(false); for (const it of mine) if (it.z <= R.z) tree(it.x, it.z, it.tall, it.n); fold(-3.4, s(0.10), s(0.7), 0.8, -6); woods(-4.6, 13, 2.3, 90, 0.6); drift(6, 8); fold(-6, s(0.3), s(0.95), 0.7); flakes();
      g.globalCompositeOperation = 'screen'; glow(sun.x, sun.y, unit() * 0.42, L.sun, 0.45); g.globalCompositeOperation = 'source-over'; bunting(); if (!frozen) key();
    }

    // ---- What it is told ----------------------------------------------------------------------------------------------------------
    // Sizes and places are those of the page, times are in seconds and by the clock of whoever tells.
    const api = {
      step, paint, R, press, release,
      hear(m, clock) {
        if (m.size) resize(...m.size); if (m.p !== undefined) { if (m.p < want - 0.3) day = m.p; want = m.p; } if (m.ends) [ends, foot] = m.ends; if (m.gear) gear = m.gear; if (m.worn) { worn = m.worn; dyed = null; toned.clear(); } if (m.glass !== undefined) glass = m.glass;
        if (m.down) { heard = now; press(true, max(0, clock - m.down)); } if (m.held) heard = now; if (m.up) { heard = now; release(m.up - m.since); } if (m.land) { asked = true; soon = false; crouching = 0; rush = max(1, R.land / 0.85); release(); }
        if (m.still && !frozen) { frozen = true; q = 8; resize(...size, false); while (!(R.air && R.grab > 0.9 && R.vy < 0.5)) step(1 / 60); } if (frozen) day = want; // no movement: one moment of it, at the top of a jump
      },
      // As many dots as this device paints in good time, asked every so often with what a frame takes, in milliseconds. q: millions of them.
      // Returns how many milliseconds a picture is up for at least: every one costs the game some time to load, so on a slow machine every other one has to do.
      pace(ms) { const was = q, most = min(4 * size[0] * size[1], size[2] ** 2 * size[0] * size[1], 3e6) / 1e6; q = clamp(q * clamp(8 / ms, 0.25, 1.8), 0.3, max(0.3, most)); if (q > was * 0.8 && q < was * 1.25) q = was; else resize(...size, false); weary = q < 0.31 && ms > 9; return weary ? 30 : 12; },
      flush() { g.getImageData(0, 0, 1, 1); }, get q() { return q; },
      get hurry() { return asked ? rush : 1; }, flags, // asked to come down: time runs a little faster, so that nobody waits for more than a second
    };
    resize(...size); make(); R.y = cam.y = base(0); // somebody who has been riding for a while already
    want = day; R.x = 0; for (let i = 0; i < 24; i++) step(1 / 60); return api;
  }

  // ---- In the worker, or else on the page -------------------------------------------------------------------------------------------------
  // m: what the scene is told first. Returns how to tell it more. A frame that comes late goes on from where the last one stood.
  function run(scene, canvas, m, say) {
    const s = scene(canvas, say), clock = () => (performance.timeOrigin + performance.now()) / 1000; let last = 0, sum = 0, n = 0, least = 12, timed = 0, still = m.still;
    const frame = (t) => {
      if (still) return; requestAnimationFrame(frame); if (t - last < least) return; const dt = Math.min(Math.max((t - last) / 1000, 0), 0.05); last = t; for (let left = dt * s.hurry; left > 0; left -= 1 / 90) s.step(Math.min(left, 1 / 90));
      if (n === 5) { least = s.pace(sum / 5); sum = n = 0; } // before painting: another size empties the canvas, and nobody should see that
      // Only the first pictures are timed. That takes a look at the canvas, which has to wait until the graphics card has a moment, and later on it has none for seconds.
      const from = performance.now(); s.paint(); if (t < timed) { s.flush(); n++; sum += performance.now() - from; }
    };
    s.hear(m, clock()); s.paint(); requestAnimationFrame((t) => { timed = t + 900; last = t; frame(t); });
    return (m) => { if (m.quit) { still = true; canvas.width = canvas.height = 1; return; } still ||= m.still; s.hear(m, clock()); if (still || m.size) s.paint(); };
  }

  // ---- On the page --------------------------------------------------------------------------------------------------------------------------------
  if (typeof document === 'undefined') return;
  const FONTS = 'https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,800&family=Overpass:wght@600..700&display=swap';
  const { max, min } = Math, read = (k) => { try { return JSON.parse(localStorage.getItem('coldsmoke.' + k)); } catch { return null; } }, make = (cls, ...kids) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), glass = matchMedia('(hover: none) and (pointer: coarse)'), when = (e) => (performance.timeOrigin + e.timeStamp) / 1000, el = make('painting');
  let tell = null, quit = null, p = 0, down = 0, last = -1e9, landed = null, worn = read('worn'), gear = new URLSearchParams(location.search).get('gear') || read('settings')?.gear, sign = null, ends = null;
  el.id = 'lead';

  function start(from = 0) {
    stop(); p = from; el.hidden = false; const first = () => ({ size: [el.clientWidth || innerWidth, el.clientHeight || innerHeight, devicePixelRatio || 1], p, gear, glass: glass.matches, still: calm.matches, ...(worn && { worn }), ...(ends && { ends }) }), fresh = () => { const c = document.createElement('canvas'); el.replaceChildren(c); return c; };
    const said = (word) => { if (word === 'down') landed?.(); };
    const here = () => { try { tell = run(scene, fresh(), first(), said); quit = () => tell({ quit: 1 }); el.append(make('flurry')); } catch { el.replaceChildren(); } }; // not even that: the sky is behind it
    try {
      const canvas0 = fresh(), canvas = canvas0.transferControlToOffscreen(), url = URL.createObjectURL(new Blob([`const scene = ${scene}, run = ${run}; let tell; onmessage = ({ data: m }) => { if (tell) tell(m); else tell = run(scene, m.canvas, m, (w) => postMessage(w)); };`], { type: 'text/javascript' })), worker = new Worker(url);
      worker.onmessage = ({ data }) => said(data); worker.onerror = (e) => { e.preventDefault(); if (quit !== end) return; end(); here(); }; const end = () => { worker.terminate(); URL.revokeObjectURL(url); };
      worker.postMessage({ ...first(), canvas }, [canvas]); tell = (m) => worker.postMessage(m); quit = end;
      // A worker takes a while to get going, and there is something to see from the start: the moment it begins with, painted here and now. It lies below the canvas of the worker, which lets it through until there is something on it.
      const c = document.createElement('canvas'), s = scene(c, () => {}); s.hear(first(), 0); s.paint(); canvas0.before(c);
    } catch { here(); }
  }
  // All of it goes: the worker, the canvas and whatever they hold.
  function stop() { quit?.(); tell = quit = null; down = 0; el.replaceChildren(); landed?.(); }

  // The name of the game and how far it is, until hud.js puts up its own in the same place: the same boards, and the letters cut to the same width.
  function name() {
    const w = innerWidth, h = innerHeight, form = w > h && h < 560 && w > 560 ? 'short' : w < 640 ? 'tall' : h > w * 1.05 ? 'pane' : 'wide', fit = (v, a, b) => Math.max(a, Math.min(b, v));
    const u = { wide: () => Math.min(h / 720, fit(w / 1060, 0.86, 1.7)), pane: () => fit(w / 810, 0.8, 1.5), tall: () => fit(Math.min(w / 430, Math.max(h / 820, 0.84)), 0.74, 1.2), short: () => fit(Math.min(h / 480, (w - 28) / 815), 0.66, 1) }[form](), room = (w - (form === 'tall' ? 24 : 44)) / u;
    sign.dataset.form = form; for (const [e, v] of [[sign, form === 'wide' ? fit(Math.min(w / 1280, h / 720), 0.78, 1.7) : u], [sign.firstChild, u]]) e.style.setProperty('--u', `${v.toFixed(4)}px`); const wide = { wide: 460, short: 420, tall: room - 40, pane: (room - 12) / 2 - 40 }[form], board = sign.querySelector('.let'), size = form === 'short' ? 74 : 96;
    const [a, b] = [50, 150].map((k) => [...'Coldsmoke'].reduce((sum, c) => { const e = make('let', c.repeat(10)); e.style.cssText = `position:absolute;visibility:hidden;font-size:50px;font-stretch:${k}%`; sign.append(e); const wide = e.getBoundingClientRect().width / 500; e.remove(); return sum + wide; }, 0));
    const supple = b > a * 1.2, k = supple ? fit(50 + 100 * (wide / size - a) / (b - a), 50, 150) : 100; // as in Signwriter.fit()
    board.style.fontStretch = `${k.toFixed(1)}%`; board.style.fontSize = `calc(${Math.min(size, wide / (supple ? a + (b - a) * (k - 50) / 100 : a))} * var(--u))`; span(sign);
  }
  // Where the line of pennants hangs: from the boards to the edge of the page, or below the name where that takes all the width. And how much of the foot of the page has a board on it.
  function span(root) {
    const at = (c) => root.querySelector(c)?.getBoundingClientRect(), n = at('.mark'), r = at('.step'), w = innerWidth; if (!r?.width) return; const top = max(n.top + n.height * 0.4, 24), low = r.top > innerHeight / 2;
    ends = [w - n.right > 220 ? [n.right, top, w, max(16, top - 40)] : [0, (low ? n : r).bottom + 14, w, (low ? n : r).bottom + 18], low ? innerHeight - r.top : 0]; tell?.({ ends });
  }
  function boards() {
    const mark = make('board mark', make('let', 'Coldsmoke')), step = make('board snow small step', make('', 'Waking the mountain'), make('', '0%')); step.setAttribute('role', 'status'); step.lastChild.style.fontWeight = 700;
    sign = make('cs', make('sign', make('post'), make('sheet front', mark, step))); sign.firstChild.dataset.on = 'title'; el.after(sign); name(); document.fonts?.load('800 50px Anybody').then(() => sign && name(), () => {});
  }

  // Space, or a finger anywhere. Only while the ride is all there is to press.
  const press = (e) => { if (!tell || api.deaf || down || e.repeat || calm.matches) return; down = when(e); last = performance.now(); tell({ down }); const beat = () => { if (down) { tell?.({ held: 1 }); requestAnimationFrame(beat); } }; beat(); };
  const lift = (e) => { if (down) { tell?.({ up: e ? when(e) : down + 0.3, since: down }); down = 0; } };
  addEventListener('keydown', (e) => { if (e.code === 'Space') press(e); }); addEventListener('keyup', (e) => { if (e.code === 'Space') lift(e); }); addEventListener('blur', () => lift());
  addEventListener('pointerdown', press, { passive: true }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, lift, { passive: true }); addEventListener('resize', () => { if (sign) name(); });

  const api = globalThis.lead = {
    el, scene, start, stop, span, deaf: false,
    get on() { return !!tell; },
    get played() { return performance.now() - last < 1500; }, // somebody is at it: the next press may still be meant for the ride
    show(v) { p = v; tell?.({ p }); },
    // What the rider wears, from dress() in looks.js, and what is under their feet. Remembered in the few colours that are used here, for the next visit: looks.js is far too large to wait for.
    wear(o, on) {
      const { name, key, deck, joy, ...w } = o, hex = (c) => '#' + c.map((v) => Math.round(255 * Math.min(1, v) ** 0.45).toString(16).padStart(2, '0')).join(''); w.trail = o.trail === 'rainbow' ? ['#ff6a5a', '#ffc94d', '#6ee08a', '#6fb8ff', '#c08bff'] : o.trail ? [hex(o.trail)] : null;
      if (on === gear && JSON.stringify(w) === JSON.stringify(worn)) return; worn = w; gear = on; tell?.({ worn, gear }); try { localStorage.setItem('coldsmoke.worn', JSON.stringify(w)); } catch { /* not remembered */ }
    },
    // Loaded. Whoever is up in the air by their own doing comes down first, which takes a second at the most.
    land() { return !tell || !api.played && !down ? null : new Promise((go) => { landed = () => { landed = null; go(); }; setTimeout(go, 1000); tell({ land: 1 }); }); },
    // Trouble: nobody goes on riding behind the sign that says so.
    halt() { if (!tell) start(p); api.deaf = true; tell?.({ still: true }); },
    // hud.js has put up its own boards.
    bare() { sign?.remove(); sign = null; },
  };
  document.currentScript.after(el); start(); new ResizeObserver(() => tell?.({ size: [el.clientWidth || innerWidth, el.clientHeight || innerHeight, devicePixelRatio || 1] })).observe(el);
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONTS, id: 'fonts', onload() { this.dataset.here = ''; if (sign) document.fonts.load('800 50px Anybody').then(() => sign && name(), () => {}); } }));
  // The boards need ui.css, which is on its way.
  const sheet = document.getElementById('sheet'); if (sheet?.sheet) boards(); else document.addEventListener('load', (e) => { if (e.target.id === 'sheet' && !document.querySelector('.painting ~ .cs .sign:not([hidden])')) boards(); }, { capture: true });
})();
