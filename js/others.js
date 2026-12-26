// Everybody on the hill who is not the player, whoever steers them: the bots of company.js, or people elsewhere. Whoever steers somebody keeps
// their `R` up to date, a rider state like physics.state, and calls nothing else; the rest is done here: posing and drawing them, their entry in
// world.movers, their tracks, the snow they throw up, a little of their sound, and a name over the head of those who have one.
//
//   const who = others.add({ id, outfit, name, R, throws, hit });   others.remove(id);
//   who.R       their state. Give one of your own, or fill in the one you get
//   who.shown   false while they are off the hill: not drawn, not in anybody's way, and their next appearance leaves no track from the last
//   who.mover   what world.movers knows of them. A Physics that rides for them should have it as its `self`
//   who.dress(outfit)   other clothes, a number from the wardrobe or an object like those in there
//   who.faint   0 to 1, how far they have faded away. solid: false makes somebody nobody can run into, as on a shared run (together.js)
import { gl, Program, Tex, Mesh, FRAME_GLSL } from './gl.js';
import { DEPTH_GLSL } from './post.js';
import { Rider } from './rider.js';
import { blankState } from './physics.js';
import { sphereInFrustum, sat, clamp, smooth } from './math.js';

const FAR = 420;                                                             // nobody is drawn beyond this
const NEAR = { low: 0, medium: 7, high: 10 }, MID = { low: 45, medium: 60, high: 80 }; // metres to which the whole body and the lighter one are worth it
const TAG_VS = FRAME_GLSL + `
uniform vec4 uAt; uniform vec3 uSize; out vec2 vUV; out float vZ;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vUV=vec2(q.x,1.0-q.y); vec4 p=uView*vec4(uAt.xyz,1.0); vZ=-p.z; vec4 c=uViewProj*vec4(uAt.xyz,1.0);
  c.xy+=((q-vec2(0.5,0.0))*uSize.xy+vec2(0.0,uSize.z))*c.w; gl_Position=vec4(c.xy,0.0,c.w); }`;
const TAG_FS = FRAME_GLSL + DEPTH_GLSL + `
in vec2 vUV; in float vZ; out vec4 o; uniform sampler2D uTag,uDepth; uniform vec4 uAt;
void main(){ float a=uAt.w*smoothstep(-0.6,0.2,linZ(texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r)-vZ); vec4 t=texture(uTag,vUV); a*=t.a; if(a<0.004) discard; o=vec4(t.rgb*a*1.5,a); }`;

// Names that would lie on top of each other go up until each can be read. tags: { x, y, w, h, lift }, the middle of the lower edge and the size on
// the screen, -1..1 both ways; sets `want`, how far up each has to go. The first in the list stays where it is, whoever is nearer: an order that
// changed with the distance would have two who ride side by side swap places all the time. One that is up comes down only when there is some room.
export function stack(tags) {
  for (let i = 0; i < tags.length; i++) {
    const t = tags[i], gap = t.lift > 0.004 ? 0.03 : 0.006; t.want = 0;
    for (let k = 0, moved = true; moved && k <= i; k++) {
      moved = false;
      for (let j = 0; j < i; j++) {
        const o = tags[j], y = t.y + t.want, floor = o.y + o.want; if (Math.abs(t.x - o.x) >= (t.w + o.w) / 2 + gap) continue;
        if (y < floor + o.h - 1e-6 && y + t.h > floor + 1e-6) { t.want = floor + o.h - t.y; moved = true; }
      }
    }
  }
  return tags;
}

export class Others {
  // Make it next to the other modules that draw, before the shaders are compiled. body: the player's Rider, whose body and shaders are used again.
  // hidden: () => true when there is to be nobody, as in a replay.
  constructor({ body, trails = null, particles = null, quality = 'high', hidden = () => false } = {}) {
    Object.assign(this, { body, trails, particles, quality, hidden }); this.list = []; this.paths = []; this.world = null; this.view = null; this.beat = 0;
    this.tag = new Program('name-tag', TAG_VS, TAG_FS); this.quad = new Mesh({ attrs: [], count: 4, mode: gl.TRIANGLE_STRIP });
    this.at = new Float32Array(4); this.size = [0, 0, 0]; this.tags = []; this.lapse = 0; this.u = { uAt: this.at, uSize: this.size, uTag: null, uDepth: null, uProj: null };
    this.sound = { gain: 0, pan: 0, speed: 0, soft: 0 }; // the nearest of them on the snow, for audio.js
  }
  // Anybody may come on skis, and nobody should have to wait for that in the middle of a ride: those bodies are made now.
  build() { this.body.lighten(); this.body.skier(this.quality !== 'low'); this.sample = new Tex({ w: 1, h: 1, ifmt: gl.SRGB8_ALPHA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE }); }
  join(view) { this.view = view; view.casters.push(this); view.solids.push(this); view.clouds.push(this); }
  setWorld(world) { this.world = world; for (const p of this.list) { this.enlist(p); this.trails?.forget(p.path); } }
  enlist(p) { if (!p.solid) return; const { movers } = this.world; if (!movers.includes(p.mover)) movers.push(p.mover); }

  add({ id, outfit = 0, name = '', colour = '', solid = true, R = blankState(), throws = 6.5, hit } = {}) {
    this.remove(id);
    const rider = new Rider({ like: this.body, shrink: 2 }); rider.setOutfit(outfit);
    const p = { id, R, rider, name: '', colour, solid, faint: 0, shown: true, dress: (o) => rider.setOutfit(o), call: (n) => this.call(p, n),
      mover: { kind: 'rider', x: 0, y: -1e4, z: 0, r: 0.45, tall: 1.8, vx: 0, vz: 0, throws, hit },
      path: this.trails?.path(), snow: this.particles?.thrower(), far: 0, seen: false, posed: false, owed: 0, level: 2, at: [0, 0, 0], label: null, wide: 1, tag: { p: null, x: 0, y: 0, w: 0, h: 0, lift: 0, want: 0, spot: [0, 0, 0, 0], beat: -9 } };
    p.tag.p = p;
    this.list.push(p); if (p.path) this.paths.push(p.path); if (this.world) this.enlist(p); if (name) this.call(p, name);
    return p;
  }
  remove(id) {
    const i = this.list.findIndex((p) => p.id === id); if (i < 0) return;
    const [p] = this.list.splice(i, 1), M = this.world?.movers, j = M ? M.indexOf(p.mover) : -1; if (j >= 0) M.splice(j, 1);
    if (p.path) this.paths.splice(this.paths.indexOf(p.path), 1);
    p.rider.art?.free(); p.label?.free();
  }
  // A name is plain text from somebody else: it is only ever painted.
  call(p, name) {
    p.name = String(name).replace(/\s+/g, ' ').trim(); p.name = [...p.name].slice(0, 12).join('').trim(); p.label?.free(); p.label = null; if (!p.name) return;
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '700 40px system-ui, "Segoe UI", Roboto, Arial, sans-serif', dot = p.colour ? 34 : 0; g.font = font;
    c.width = Math.min(512, Math.ceil(g.measureText(p.name).width) + 48 + dot); c.height = 64;
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(6,16,26,0.78)'; g.beginPath(); g.roundRect(2, 4, c.width - 4, 56, 28); g.fill();
    if (dot) { g.fillStyle = p.colour; g.beginPath(); g.arc(34, 32, 12, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.fillText(p.name, (c.width + dot) / 2, 34, c.width - 48 - dot);
    p.label = new Tex({ data: c, ifmt: gl.SRGB8_ALPHA8, fmt: gl.RGBA, type: gl.UNSIGNED_BYTE, mips: true }); p.wide = c.width / c.height;
  }

  // Somebody has set off, or the picture has cut elsewhere.
  reset() { for (const p of this.list) { p.posed = false; if (p.path) this.trails.forget(p.path); if (p.snow) p.snow.started = false; } }
  warm() { // draw each of the bodies once, close by, everybody in turn: some are on skis
    if (!this.list.length || !this.view) return; const p = this.list[this.beat++ % this.list.length], f = this.view.fwd, c = this.view.cam?.pos; if (!c) return;
    const keep = p.R.pos.slice(), was = p.shown; p.shown = true; for (let i = 0; i < 3; i++) p.R.pos[i] = c[i] + f[i] * 6; p.rider.update(p.R, 1 / 60, this.world); p.R.pos.splice(0, 3, ...keep); p.shown = was; p.posed = false; this.trial = p;
  }

  // Once a frame, after whoever steers them has moved them. R: the player's state, only read.
  step(dt, R, game) {
    const { sound: S, view, trails, particles } = this, away = this.hidden(); this.trial = null; S.gain = 0; let near = 45; this.beat++; this.lapse = dt;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i], { R: Q, mover: m } = p, P = Q.pos, there = p.shown && !away;
      m.y = there ? P[1] : -1e4; // off the hill, and out of everybody's reach
      if (!there) { if (p.posed) { p.posed = false; if (p.path) trails.forget(p.path); if (p.snow) p.snow.started = false; } m.x = 1e6; m.z = 1e6; m.vx = m.vz = 0; continue; }
      m.x = P[0]; m.z = P[2]; m.vx = Q.vel[0]; m.vz = Q.vel[2]; m.tall = Q.mode === 'crash' ? 1.1 : Q.rest === 'sit' ? 1 : 1.8;
      if (!(dt > 0)) continue;
      const cam = game?.cam?.pos, dx = P[0] - (cam ? cam[0] : R.pos[0]), dy = P[1] - (cam ? cam[1] : R.pos[1]), dz = P[2] - (cam ? cam[2] : R.pos[2]), far = p.far = Math.hypot(dx, dy, dz);
      // A pose costs a tenth of a millisecond. Far off, or out of the picture, now and then is often enough; in between the figure is only moved along.
      p.owed += dt; const every = !p.posed || far < 45 ? 1 : p.seen ? (far < 120 ? 2 : 4) : 6;
      if (!p.posed || (this.beat + i) % every === 0) { p.rider.update(Q, Math.min(p.owed, 0.1), this.world); p.owed = 0; for (let k = 0; k < 3; k++) p.at[k] = P[k]; p.posed = true; }
      if (p.path) { if (far < 160) trails.note(p.path, Q, dt); else trails.forget(p.path); }
      if (p.snow) { if (far < 70 && (p.seen || far < 12)) particles.also(p.snow, Q, dt, view, 0.5 * sat(1.3 - far / 70), this.thin(dx, dz)); else p.snow.started = false; }
      if (far < near) { near = far; const k = sat(1 - far / 45); S.gain = Q.mode === 'ground' ? k * k * sat(Q.speed / 14) * (0.3 + 0.55 * Q.carve + 0.75 * Q.slip) : 0; S.pan = this.side(dx, dz) * sat(far / 6); S.speed = Q.speed; S.soft = Q.surface === 'powder' ? 0.5 + 0.5 * Q.powder : 0; }
    }
    if (trails && dt > 0 && !away) trails.others(this.paths);
    if (game?.audio) game.audio.other = away ? null : S;
  }
  // Seen from behind, somebody disappears in the cloud they leave: the more they are straight ahead, the thinner it is.
  thin(dx, dz) { const f = this.view.fwd; return 1 - 0.7 * smooth(0.75, 0.95, (dx * f[0] + dz * f[2]) / (Math.hypot(dx, dz) * Math.hypot(f[0], f[2]) || 1)); }
  side(dx, dz) { const f = this.view?.fwd; if (!f) return 0; return clamp((dz * f[0] - dx * f[2]) * -1 / (Math.hypot(dx, dz) * Math.hypot(f[0], f[2]) || 1), -1, 1) * -0.8; }

  prepare(view) {
    const c = view.cam.pos, away = this.hidden(), tan = Math.tan(view.cam.fov / 2) / 0.55;
    for (const p of this.list) {
      p.on = (p.shown || p === this.trial) && !away && (p.posed || p === this.trial); if (!p.on) { p.seen = false; continue; }
      if (p === this.trial) { p.seen = true; p.far = 6; p.level = p.gone = 0; continue; }
      const P = p.R.pos, o = p.rider.pose.origin; if (p.posed) for (let i = 0; i < 3; i++) { o[i] += P[i] - p.at[i]; p.at[i] = P[i]; }
      const far = p.far = Math.hypot(P[0] - c[0], P[1] - c[1], P[2] - c[2]) * tan; p.seen = far < FAR && sphereInFrustum(view.planes, P[0], P[1] + 0.9, P[2], 1.5);
      p.rider.prepare(view);
      p.gone = p.solid ? 0 : Math.max(p.faint, smooth(2.6, 1.2, far)); // who cannot be run into can end up right in front of the camera: then you see through them
      if (p.gone > 0.99) p.on = p.seen = false;
      p.level = far < NEAR[this.quality] ? 0 : far < MID[this.quality] ? 1 : 2;
    }
  }
  draw(pass, post) {
    if (pass === 'fx') return this.names(post);
    for (const p of this.list) {
      if (!p.on) continue; const P = p.R.pos;
      if (pass === 'main') { if (p.seen) for (let i = p === this.trial ? 0 : 2; i < 3; i++) p.rider.draw(pass, i === 2 ? p.level : i, p.gone); continue; }
      if (p.far > 150 || p.gone > 0.5 || p !== this.trial && !sphereInFrustum(pass.planes, P[0], P[1] + 0.9, P[2], 1.3)) continue;
      p.rider.draw(pass, pass.shadow === 0 ? 1 : 2);
    }
  }
  names(post) {
    const { u, at, size, tags } = this, V = this.view.vp; tags.length = 0;
    for (const p of this.list) {
      if (!p.on || !p.seen || !(p.label || p === this.trial)) continue;
      const t = p.tag, A = t.spot, h = p.rider.points.head, P = p.R.pos, tall = clamp(1.5 / p.far, 0.032, 0.075) * Math.min(1, 1.25 * post.w / post.h);
      A[0] = h ? h[0] : P[0]; A[1] = (h ? h[1] : P[1] + 1.7) + 0.38; A[2] = h ? h[2] : P[2]; A[3] = sat((p.far - 1.5) / 2) * sat((260 - p.far) / 60) * (1 - p.gone);
      const w = V[3] * A[0] + V[7] * A[1] + V[11] * A[2] + V[15]; if (A[3] < 0.004 && p !== this.trial || w < 0.01) continue;
      t.x = (V[0] * A[0] + V[4] * A[1] + V[8] * A[2] + V[12]) / w; t.y = (V[1] * A[0] + V[5] * A[1] + V[9] * A[2] + V[13]) / w; t.h = tall * 2; t.w = tall * 2 * p.wide * post.h / post.w; tags.push(t);
    }
    if (!tags.length) return;
    stack(tags); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); u.uDepth = post.scene.depth; u.uProj = post.proj;
    for (const t of tags) {
      t.lift = this.beat - t.beat > 1 ? t.want : t.lift + (t.want - t.lift) * (1 - Math.exp(-14 * this.lapse)); t.beat = this.beat; // it slides there, unless it has only just come up
      for (let i = 0; i < 4; i++) at[i] = t.spot[i]; size[0] = t.w; size[1] = t.h; size[2] = t.lift; u.uTag = t.p.label || this.sample; this.tag.use().set(u); this.quad.draw();
    }
    gl.disable(gl.BLEND);
  }
}
