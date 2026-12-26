// Ties the render modules into one frame. The game and the dev pages both draw through this.
import { gl, FrameUBO, Tex, Program, pendingPrograms } from './gl.js';
import { Atmosphere, CONDITIONS } from './atmosphere.js';
import { Textures } from './textures.js';
import { Terrain } from './terrain.js';
import { Shadows } from './shadows.js';
import { Post } from './post.js';
import { setShared } from './shading.js';
import { perspective, lookAt, mat4Mul, invert, frustumPlanes, norm, sub, smooth, clamp, DEG } from './math.js';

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
    this.rider = [0, 0, 0]; this.riderSpeed = 0;
    this.lamp = null;       // { pos, dir, power }
    this.adapt = 1; this.motionBlur = 0.5; this.focus = 0; this.blur = 1; this.flash = 0; this.fade = 0; this.mist = 1; this.snowfall = null;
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
    f.set(light.sun, 116); f[119] = 1; f.set(light.sunCol, 120); f[123] = cond.exposure * this.adapt;
    f.set(light.sh, 124);
    f[160] = w; f[161] = h; f[162] = 1 / w; f[163] = 1 / h;
    f[164] = 0; f[165] = 0; f[166] = shadows.far; f[167] = 1 / shadows.size;
    f[168] = 1.0e-4 * cond.haze; f[169] = 0; f[170] = (this.snowfall ?? cond.snowfall) * 0.0011; f[171] = 0;
    const thin = smooth(cond.deckY + 60, cond.deckY + 330, cam.pos[1]);
    f[172] = cond.deckY; f[173] = 62; f[174] = cond.deck; f[175] = 0.0013 * this.mist * cond.mist * (1 - thin * 0.4);
    const t = this.trail;
    f[176] = t ? t.win[0] : 1e6; f[177] = t ? t.win[1] : 1e6; f[178] = t ? t.win[2] : 64; f[179] = 1 / (t ? t.win[2] : 64);
    f.set(this.rider, 180); f[183] = this.riderSpeed;
    if (this.lamp) { f.set(this.lamp.pos, 184); f[187] = this.lamp.power; f.set(this.lamp.dir, 188); f[191] = Math.cos(27 * DEG); } else f[187] = 0;
    f[192] = cond.night; f[193] = cond.dusk; f[194] = 0; f[195] = this.snowfall ?? cond.snowfall;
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
    const s = light.sun, sx = this.vp[0] * s[0] + this.vp[4] * s[1] + this.vp[8] * s[2], sy = this.vp[1] * s[0] + this.vp[5] * s[1] + this.vp[9] * s[2], sw = this.vp[3] * s[0] + this.vp[7] * s[1] + this.vp[11] * s[2];
    const ux = sw > 0.01 ? (sx / sw) * 0.5 + 0.5 : 0, uy = sw > 0.01 ? (sy / sw) * 0.5 + 0.5 : 0;
    const off = Math.max(Math.abs(ux - 0.5), Math.abs(uy - 0.5));
    const vis = sw > 0.01 ? 1 - smooth(0.75, 1.5, off) : 0;
    this.sunUV = [clamp(ux, -2, 3), clamp(uy, -2, 3), vis * (cond.night ? 0.5 : 1)];
    const tanY = Math.tan(cam.fov / 2);
    post.air({ sky: this.atmos.tex, noise: this.tex.noise, tint: cond.air, sunUV: this.sunUV, near: NEAR, far: FAR, tanX: tanY * aspect, tanY });
    for (const c of this.clouds) c.draw('fx', post);
    post.present({
      grade: cond.grade, fx: [this.motionBlur, this.focus, this.flash, this.fade], blur: this.blur,
      tint: cond.tint, sunUV: this.sunUV, outW: this.outW, outH: this.outH,
    });
    gl.depthMask(true);
  }
}

// Everything through the compiler, reporting progress as each is done, whichever comes first. The first round hands them over, one by one
// (compiled() does): a driver that can will work on many at once, and one that cannot is waited for one at a time.
// A driver may never say "done". So a lost picture ends the wait (finish() throws, and the game starts afresh), and after `patience` ms
// without news nobody is asked any more: finish() then waits for the driver itself, for as long as it takes.
export async function compileAll(tick, patience = 8000) {
  const list = pendingPrograms.splice(0), left = new Set(list);
  for (let news = performance.now(), ask = true; left.size;) {
    const before = left.size;
    for (const p of left) {
      if (ask && !gl.isContextLost() && !p.compiled()) continue;
      p.finish(); left.delete(p); news = performance.now();
      if (tick) await tick(1 - left.size / list.length);
    }
    if (left.size < before) continue;
    if (performance.now() - news > patience) ask = false; else await new Promise((r) => setTimeout(r, 16));
  }
}
