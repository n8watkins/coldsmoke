// Whoever rides while it loads (lead.js): they ride for as long as it takes, a press that is heard of late does no harm, and nobody waits for them at the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), text = read('js/lead.js'), DT = 1 / 60;
// Made from its text, as the worker is: whatever it needs from outside itself would be missing here too.
const cut = (from, to) => text.slice(text.indexOf(from), text.indexOf(to)), scene = new Function(`return ${cut('function scene(', '  // ---- In the worker')}`)();
// A canvas that takes everything, and minds every number: a browser throws at some that are none, and paints nothing for the others.
let odd = null, painted = 0;
const sound = (k, a) => { painted++; for (const v of a.flat()) if (typeof v === 'number' && !Number.isFinite(v)) odd ||= `${k}(${a})`; if (k === 'ellipse' || k === 'arc') if (a[2] < 0 || (k === 'ellipse' && a[3] < 0)) odd ||= `${k}(${a})`; };
const pen = () => new Proxy({ addColorStop: (...a) => { sound('addColorStop', a); if (/NaN|undefined/.test(a[1])) odd ||= a[1]; }, getImageData: () => ({ data: [0, 0, 0, 255] }) }, { get: (t, k) => t[k] ?? ((...a) => { sound(String(k), a.filter((v) => typeof v === 'number')); return /Gradient/.test(k) ? t : undefined; }), set: (t, k, v) => { if (v !== v || /NaN|undefined/.test(String(v))) odd ||= `${String(k)} = ${v}`; return true; } });
const canvas = (w = 1, h = 1) => { const c = { width: w, height: h, pen: pen(), getContext() { return this.pen; } }; return c; };
globalThis.OffscreenCanvas = class { constructor(w, h) { Object.assign(this, canvas(w, h)); } };
const ride = (more = {}) => { const said = [], s = scene(canvas(), (w) => said.push(w)); s.hear({ size: [1280, 720, 1], p: 0, ...more }, 0); return Object.assign(s, { said, t: 0, go(sec, each) { for (let i = Math.round(sec / DT); i > 0; i--) { each?.(s.t); s.step(DT); s.t += DT; } } }); };
const fell = (s, sec, each) => { let down = false; s.go(sec, (t) => { each?.(t); down ||= s.R.fall > 0; }); return down; };

test('somebody rides for ten minutes with nobody at the keys: never on their nose, and never the same moment for long', () => {
  odd = null; painted = 0; const s = ride(); let air = 0, still = 0, most = 0, n = 0;
  for (let i = 0; i < 600; i++) { s.hear({ p: i / 600 }, 0); assert.ok(!fell(s, 1, () => { if (s.R.air) { air++; still = 0; } else most = Math.max(most, still += DT); }), `fell after ${i} s`); if (i % 7 === 0) { s.paint(); n++; } assert.equal(odd, null); }
  assert.ok(painted / n > 400); assert.ok(air * DT > 100, 'jumps'); assert.ok(most < 12, `${most.toFixed(1)} s without one`); assert.ok(s.flags.length > 30); assert.ok(s.flags.every((f) => !f.mine));
});
test('every size, everybody and everything they wear can be painted', () => {
  const ink = '#102030', w = { main: ink, second: ink, accent: ink, pant: ink, pant2: ink, shell: ink, shell2: ink, neck: ink, pack: ink, pack2: ink, mitt: ink, palm: ink, boot: ink, boot2: ink, lensA: ink, lensB: ink, ink, board: [ink, ink, ink, ink, ink] };
  let i = 0; for (const size of [[1280, 720, 1], [390, 844, 2], [844, 390, 3], [360, 640, 1], [2560, 1080, 1], [1, 1, 1]]) for (const gear of ['board', 'ski']) for (const [head, back] of [['helmet', 'pack'], ['bobble', 'scarf'], ['ears', 'cape'], ['beanie', 'none']]) {
    const s = ride({ size, gear, worn: { ...w, head, back, cut: i++ % 8, trail: i % 2 ? null : [ink, ink] }, glass: i % 3 === 0, ends: [[0, 5, size[0], 9], i % 2 * 40] }); for (let k = 0; k < 9; k++) { s.go(0.7); s.paint(); } s.pace(30); s.paint(); s.pace(2); s.paint(); assert.equal(odd, null, `${size} ${gear} ${head} ${back}`);
  }
});
test('a press is a jump, held it is a trick, and whoever holds on for too long gets up again', () => {
  const s = ride(); s.go(5, () => {}); while (s.R.air || s.R.rail) s.go(DT); s.hear({ down: s.t }, s.t); s.go(0.15); assert.ok(s.R.air && s.R.mine);
  s.go(0.3, (t) => s.hear({ held: 1 }, t)); assert.ok(s.R.trick); const n = s.flags.length; s.hear({ up: s.t, since: s.t - 0.45 }, s.t); assert.ok(!fell(s, 1.5)); assert.ok(s.flags.slice(n).some((f) => f.mine), 'a yellow one');
  let falls = 0; for (let k = 0; k < 40; k++) { const s = ride(); s.go(3 + k * 0.37); s.hear({ down: s.t }, s.t); if (!fell(s, 2.5, (t) => s.hear({ held: 1 }, t))) continue; falls++; s.go(1.4); s.hear({ up: s.t, since: 0 }, s.t); assert.equal(s.R.fall, 0); assert.ok(!fell(s, 4), 'and rides on'); } assert.ok(falls > 3, `${falls}`);
});
test('when the page is busy and nothing is heard of it, nobody falls, and a press from seconds ago still counts', () => {
  for (let k = 0; k < 60; k++) for (const late of [0, 0.3, 4]) {
    const s = ride(); s.go(3 + k * 0.31); const n = s.t; s.hear({ down: n - late }, n); s.go(0.1, (t) => s.hear({ held: 1 }, t)); assert.ok(!fell(s, 6), `silence ${k} ${late}`); // and then the page is gone
    s.hear({ up: n + 0.2, since: n - late }, s.t); assert.ok(!fell(s, 3));
    const q = ride(); q.go(3 + k * 0.31); let up = q.R.air; q.hear({ down: q.t - late }, q.t); q.hear({ up: q.t - late + 0.1, since: q.t - late }, q.t); assert.ok(!fell(q, 1.2, () => { up ||= q.R.air; }), `both at once ${k} ${late}`); assert.ok(up, 'they jumped');
  }
});
test('loaded: whoever is in the air by their own doing comes down within about a second, and nobody else is waited for', () => {
  let worst = 0; for (let k = 0; k < 80; k++) {
    const s = ride(); s.go(3 + k * 0.23); s.hear({ down: s.t }, s.t); s.go(0.3, (t) => s.hear({ held: 1 }, t)); s.hear({ up: s.t, since: s.t - 0.3 }, s.t); const mine = s.R.air && s.R.mine; s.said.length = 0; s.hear({ land: 1 }, s.t);
    let clock = 0; while (!s.said.length && clock < 5) { for (let left = DT * s.hurry; left > 0; left -= 1 / 90) s.step(Math.min(left, 1 / 90)); clock += DT; } if (!mine) assert.ok(clock < 0.05); worst = Math.max(worst, clock);
  }
  assert.ok(worst < 1.3, `${worst.toFixed(2)} s`);
});
test('without movement it is one picture, in the air, and it follows the light', () => { const s = ride({ still: true }); assert.ok(s.R.air && s.R.trick); const x = s.R.x; s.hear({ p: 1 }, 0); s.paint(); assert.equal(s.R.x, x); assert.equal(odd, null); });
test('the page asks for it first, it needs nobody, and it cuts the name as hud.js does', () => {
  const html = read('index.html'), at = (s) => { const i = html.indexOf(s); assert.ok(i >= 0, s); return i; }, hud = read('js/hud.js');
  assert.ok(at('href="js/lead.js"') < at('modulepreload')); assert.ok(at('<script src="js/lead.js">') < at('<link rel="stylesheet" href="js/ui.css"')); assert.ok(at('<link rel="stylesheet"') < at('js/main.js"></script>'));
  assert.ok(!/^\s*(import|export)\b/m.test(text)); for (const s of [/const FONTS = '[^']+'/, /w > h && h < 560 && w > 560 \? 'short' : w < 640 \? 'tall' : h > w \* 1\.05 \? 'pane' : 'wide'/]) assert.equal(text.match(s)?.[0], hud.match(s)?.[0]);
  for (const n of ['w / 1280, h / 720', 'w / 1060, 0.86, 1.7', 'w / 810, 0.8, 1.5', '0.84)), 0.74, 1.2', '(w - 28) / 815), 0.66, 1']) for (const f of [text, hud]) assert.ok(f.includes(n), n);
  assert.ok(!/new Program|\bimport\(/.test(text)); assert.ok(text.length < 64e3, 'it is there to be quick');
});
