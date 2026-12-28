// Ties the render modules into one frame. The game and the dev pages both draw through this.
import { gl, caps, FrameUBO, Tex, Program, pendingPrograms } from './gl.js';
import { Atmosphere, CONDITIONS } from './atmosphere.js';
import { Textures } from './textures.js';
import { Terrain } from './terrain.js';
import { Shadows } from './shadows.js';
import { Post } from './post.js';
import { setShared } from './shading.js';
import { perspective, lookAt, mat4Mul, invert, frustumPlanes, norm, sub, smooth, clamp, DEG } from './math.js';
import { CLEAR, thickness } from './chain.js';

export const NEAR = 0.22, FAR = 26000;

export class View {
  constructor({ quality = 'high' } = {}) {
    this.quality = quality;
    this.ubo = new FrameUBO();
    this.atmos = new Atmosphere();
    this.tex = new Textures(quality !== 'low');
    this.terrain = new Terrain({ quality });
    this.shadows = new Shadows(quality === 'low' ? 1024 : 2048);
    this.post = new Post({ quality });
    this.blankTrail = new Tex({ w: 1, h: 1, ifmt: gl.RGBA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, data: new Uint8Array(4) });
    this.proj = new Float32Array(16); this.view = new Float32Array(16); this.vp = new Float32Array(16); this.ivp = new Float32Array(16); this.pvp = null;
    this.casters = [];      // things with draw({ shadow, viewProj, planes })
    this.solids = [];       // things with draw('main')
    this.clouds = [];       // transparent things with draw('fx')
    this.time = 0;
    this.trail = null;      // { tex, win: [cx, cz, size, 1/size] }
    this.rider = [0, 0, 0]; this.riderSpeed = 0; this.glow = [1, 1, 1];
    this.lamp = null;       // { pos, dir, power }
    this.adapt = 1; this.motionBlur = 0.5; this.focus = 0; this.blur = 1; this.flash = 0; this.fade = 0; this.mist = 1; this.snowfall = null;
    this.white = 0; // how deep in a cloud, 0..1: see chain.js
  }
  // Bake everything that does not depend on the course.
  init() { this.tex.bake(); this.setCondition(CONDITIONS[0]); }
  setCondition(c) {
    this.cond = c; this.light = this.atmos.set(c);
    if (this.terrain.region) this.terrain.setSun(this.light.sun, this.trees);
  }
  setWorld(plan, field, region, trees = null) {
    this.trees = trees;
    this.terrain.setWorld(plan, field, region);
    this.terrain.setSun(this.light.sun, trees);
  }
  // Lens and world are x, y, z metres from where they were, see chain.js: as if the last picture had been taken here, or this one would be a blur.
  shift({ x, y, z }) { const m = this.vp; for (let i = 0; i < 4; i++) m[12 + i] -= m[i] * x + m[4 + i] * y + m[8 + i] * z; }
  resize(outW, outH, scale) { this.outW = outW; this.outH = outH; this.post.resize(outW * scale, outH * scale); }

  // cam: { pos, target | dir, up, fov (vertical, radians) }
  frame(cam, dt = 0) {
    this.time += dt;
    const { post, ubo, light, cond, shadows } = this, w = post.w, h = post.h, aspect = w / h;
    const target = cam.target || [cam.pos[0] + cam.dir[0], cam.pos[1] + cam.dir[1], cam.pos[2] + cam.dir[2]];
    perspective(cam.fov, aspect, NEAR, FAR, this.proj);
    lookAt(cam.pos, target, cam.up || [0, 1, 0], this.view);
    if (this.pvp) this.pvp.set(this.vp); 
    mat4Mul(this.proj, this.view, this.vp);
    if (!this.pvp || cam.cut) this.pvp = new Float32Array(this.vp);
    invert(this.vp, this.ivp);
    const planes = frustumPlanes(this.vp), fwd = norm(sub(target, cam.pos));
    this.planes = planes; this.cam = cam; this.fwd = fwd;
    // Culling and per-frame uploads happen once, before the first cascade.
    for (const m of new Set([...this.casters, ...this.solids, ...this.clouds])) if (m.prepare) m.prepare(this, dt);

    shadows.update(light.sun, cam.pos, fwd, this.rider);
    const f = ubo.f;
    f.set(this.vp, 0); f.set(this.view, 16); f.set(this.ivp, 32); f.set(this.pvp, 48);
    for (let i = 0; i < 3; i++) f.set(shadows.uv[i], 64 + i * 16);
    f[112] = cam.pos[0]; f[113] = cam.pos[1]; f[114] = cam.pos[2]; f[115] = this.time % 3600;
    const toward = light.toward || light.sun; // from one sky to the next it wanders, see between() in endless.js
    f.set(toward, 116); f[119] = 1; f.set(light.sunCol, 120); f[123] = cond.exposure * this.adapt;
    f.set(light.sh, 124);
    const { white } = this; // in there the light comes from everywhere: no sun, no shadows, and little to see but what is close by
    if (white) { const up = 0.18 * toward[1]; for (let i = 0; i < 3; i++) { f[124 + i] = f[124 + i] * (1 + 0.1 * white) + light.sunCol[i] * up * white; f[120 + i] *= 1 - 0.94 * white; } for (let i = 4; i < 36; i++) f[124 + i] *= 1 - white; }
    f[160] = w; f[161] = h; f[162] = 1 / w; f[163] = 1 / h;
    f[164] = 0; f[165] = 0; f[166] = shadows.far; f[167] = 1 / shadows.size;
    f[168] = 1.0e-4 * cond.haze; f[169] = CLEAR * white; f[171] = thickness(white); f[170] = (this.snowfall ?? cond.snowfall) * 0.0011 + f[171];
    const thin = smooth(cond.deckY + 60, cond.deckY + 330, cam.pos[1]);
    f[172] = cond.deckY; f[173] = 62; f[174] = cond.deck; f[175] = 0.0013 * this.mist * cond.mist * (1 - thin * 0.4);
    const t = this.trail;
    f[176] = t ? t.win[0] : 1e6; f[177] = t ? t.win[1] : 1e6; f[178] = t ? t.win[2] : 64; f[179] = 1 / (t ? t.win[2] : 64);
    f.set(this.rider, 180); f[183] = this.riderSpeed;
    if (this.lamp) { f.set(this.lamp.pos, 184); f[187] = this.lamp.power; f.set(this.lamp.dir, 188); f[191] = Math.cos(27 * DEG); } else f[187] = 0;
    f[192] = cond.night; f[193] = cond.dusk; f[194] = white; f[195] = this.snowfall ?? cond.snowfall;
    ubo.upload();
    setShared({ uShadowTex: shadows.tex, uSkyTex: this.atmos.tex, uSnowTex: this.tex.snow, uNoiseTex: this.tex.noise });
    this.tex.trail = t ? t.tex : this.blankTrail;

    for (let i = 0; i < 3; i++) {
      shadows.begin(i);
      for (const c of this.casters) c.draw({ shadow: i, viewProj: shadows.vp[i], planes: shadows.planes[i] });
    }
    shadows.end();
    if (cond.night) this.atmos.glow(this.tex.noise, w, h);

    post.begin();
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
    for (const s of this.solids) s.draw('main');
    if (this.terrain.region) { this.terrain.select(cam.pos, planes); this.terrain.draw(this.tex); }
    this.atmos.draw(this.tex.noise);

    // Where the sun sits on screen, and how much it should flare.
    const s = toward, sx = this.vp[0] * s[0] + this.vp[4] * s[1] + this.vp[8] * s[2], sy = this.vp[1] * s[0] + this.vp[5] * s[1] + this.vp[9] * s[2], sw = this.vp[3] * s[0] + this.vp[7] * s[1] + this.vp[11] * s[2];
    const ux = sw > 0.01 ? (sx / sw) * 0.5 + 0.5 : 0, uy = sw > 0.01 ? (sy / sw) * 0.5 + 0.5 : 0;
    const off = Math.max(Math.abs(ux - 0.5), Math.abs(uy - 0.5));
    const vis = sw > 0.01 ? 1 - smooth(0.75, 1.5, off) : 0;
    this.sunUV = [clamp(ux, -2, 3), clamp(uy, -2, 3), vis * (cond.night ? 0.5 : 1) * (1 - white) ** 2];
    const tanY = Math.tan(cam.fov / 2);
    post.air({ sky: this.atmos.tex, noise: this.tex.noise, tint: cond.air, sunUV: this.sunUV, near: NEAR, far: FAR, tanX: tanY * aspect, tanY });
    for (const c of this.clouds) c.draw('fx', post);
    // In the shade the eye opens, and the sunlit wall across from it gets that much brighter: it must not begin to glow for that.
    const { glow } = this, open = 1 + (Math.max(1, this.adapt) - 1) * (1 - cond.night); for (let i = 0; i < 3; i++) glow[i] = cond.glow[i] * (i === 1 ? 1 : open);
    post.present({
      grade: cond.grade, glow, fx: [this.motionBlur, this.focus, this.flash, this.fade], blur: this.blur,
      tint: cond.tint, sunUV: this.sunUV, outW: this.outW, outH: this.outH,
    });
    gl.depthMask(true);
  }
}

// What has to be there before a mountain can go up: they paint the textures, the sky, the trees and the lie of the land. All the others are
// only drawn with once it stands. One that is missing here is no harm: whoever uses it waits for it, only the loading picture stands still.
export const FIRST = new Set(['noisetex', 'snowtex', 'rocktex', 'relief', 'skybake', 'needles', 'tree-photo', 'fx-vol', 'fx-dens', 'fx-lite', 'fx-atlas', 'wall-vol', 'region', 'gullies']);

// Every shader made so far, on its way through the compiler. `await first(tick)`, then build, then `await rest(tick)`. tick(p) hears how far it is.
// Three kinds of browser:
// - One that compiles on the side while the page goes on. It gets everything at once, and first() is over when the FIRST ones are done.
// - One that can be asked how far it is, but does one after the other and nothing else meanwhile. It would hold up the mountain, so first() waits
//   for them all. Each is asked about as soon as it is handed over, or no answer would come before the last one is done.
// - One that cannot be asked (Firefox). It gets a few ahead of the one that is waited for, which keeps every core busy. They become more
//   bit by bit: one that does them in turn answers only when all it was given is done, and the bar would stand still at the very start.
// How to tell the first two apart: is a small one done before a large one that was handed over earlier?
// spare: those that nobody has to wait for if it works on the side.
// idle: those that nobody needs on the mountain that goes up, and that whoever does need them starts and waits for. One that works on the side has them last of all.
// A driver may never say "done". So a lost picture ends the wait (finish() throws, and the game starts afresh), and after `patience` ms
// without news nobody is asked any more: finish() then waits for the driver itself, for as long as it takes.
export class Compiler {
  constructor({ spare = [], idle = [], patience = 8000, ahead = 8 } = {}) {
    const off = this.idle = new Set(idle), list = pendingPrograms.splice(0).filter((p) => !off.has(p)), size = (p) => p.vsrc.length + p.fsrc.length;
    Object.assign(this, { spare: new Set(spare), patience, ahead, all: list.length, done: 0, asks: true, aside: false }); this.late = list.filter((p) => !FIRST.has(p.name)); this.soon = list.filter((p) => FIRST.has(p.name));
    const by = this.late.filter((p) => !this.spare.has(p)).sort((a, b) => size(b) - size(a)); this.large = by[0]; this.small = by.at(-1);
  }
  async first(tick) {
    const { soon, large, small } = this; if (!caps.parallel) return this.inTurn(soon.concat(this.late.splice(0)), tick);
    if (large !== small) this.late = [large, small, ...this.late.filter((p) => p !== large && p !== small)];
    await this.wait(soon, tick, large !== small ? [large, small] : []);
    if (large !== small) { await this.until(() => large.compiled() || small.compiled()); this.aside = this.asks && !gl.isContextLost() && !large.compiled(); }
    if (this.aside) for (const p of [...this.late, ...this.idle]) p.start(); else await this.wait(this.late.splice(0), tick);
  }
  async rest(tick) { const { late } = this; this.late = []; await this.wait(late.filter((p) => !this.spare.has(p)), tick); }

  // These, whichever is done first. The first round hands them over, and `then` after them.
  async wait(list, tick, then = []) {
    const left = new Set(list);
    for (let round = 0; left.size; round++) {
      const before = left.size;
      for (const p of left) if (!this.asks || gl.isContextLost() || p.compiled()) { p.finish(); left.delete(p); await tick?.(++this.done / this.all); }
      if (!round) for (const p of then) p.compiled();
      if (left.size === before) await this.until(() => [...left].some((p) => p.compiled()));
    }
  }
  async until(news) {
    for (const t = performance.now(); this.asks && !gl.isContextLost() && !news(); await new Promise((r) => setTimeout(r, 16))) if (performance.now() - t > this.patience) this.asks = false;
  }
  async inTurn(list, tick) {
    for (let i = 0; i < list.length; i++) { for (const p of list.slice(i, i + Math.min(this.ahead, 1 + (i >> 1)))) p.start(); list[i].finish(); await tick?.(++this.done / this.all); }
  }
}
