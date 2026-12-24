// The game itself: builds a mountain, runs the title, the ride and the results, and keeps the frame rate up.
import { gl, initGL, caps } from './gl.js';
import { planCourse, sculpt } from './course.js';
import { makeRegionProgram, generateRegion } from './region.js';
import { buildWorld } from './world.js';
import { View, compileAll } from './view.js';
import { CONDITIONS } from './atmosphere.js';
import { Forest } from './forest.js';
import { Props } from './props.js';
import { Particles } from './particles.js';
import { Trails } from './trails.js';
import { Rider, OUTFITS } from './rider.js';
import { Physics } from './physics.js';
import { Autopilot } from './autopilot.js';
import { MEDALS } from './tricks.js';
import { FULL, levelOf } from './levels.js';
import { Chase, Cinema } from './camera.js';
import { Replay } from './replay.js';
import { Bus } from './bus.js';
import { mountainName } from './hud.js';
import { clamp, sat, smooth, damp, dot, norm, lerp } from './math.js';

const breathe = () => new Promise((r) => setTimeout(r, 0));
const TIERS = {
  high: { region: 2048, pixels: 3.7e6 },
  medium: { region: 1536, pixels: 2.1e6 },
  low: { region: 1024, pixels: 0.95e6 },
};

// A first guess from what the browser tells us. The frame rate has the last word: see Governor.
export function guessTier() {
  const phone = matchMedia('(hover: none) and (pointer: coarse)').matches, r = caps.renderer;
  if (/swiftshader|llvmpipe|software|basic render/i.test(r)) return 'low';
  if (phone) return /apple gpu/i.test(r) || /adreno.*(7[3-9]\d|8\d\d)/i.test(r) ? 'medium' : 'low';
  if (/nvidia|geforce|rtx|gtx|radeon (rx|pro)|apple (m\d|gpu)|arc\W+a?\d/i.test(r)) return 'high';
  return 'medium';
}

// Trades resolution for time so the ride stays smooth. Works from GPU timer queries where there are any,
// otherwise from how often frames arrive.
export class Governor {
  constructor(floor = 0.5, timed = !!caps.timer) { Object.assign(this, { timed, floor, scale: 1, top: 1, ms: 12, hold: 1.5, stuck: 0, vain: 0, tried: null, calm: 0, patience: 10, full: 1, q: [], free: [] }); }
  begin() {
    if (!this.timed || this.open || this.q.length > 3) return;
    const q = this.free.pop() || gl.createQuery();
    gl.beginQuery(caps.timer.TIME_ELAPSED_EXT, q); this.open = q;
  }
  end() { if (this.open) { gl.endQuery(caps.timer.TIME_ELAPSED_EXT); this.q.push(this.open); this.open = null; } }
  read() {
    if (!this.q.length || !gl.getQueryParameter(this.q[0], gl.QUERY_RESULT_AVAILABLE)) return 0;
    const q = this.q.shift(), ok = !gl.getParameter(caps.timer.GPU_DISJOINT_EXT); this.free.push(q);
    return ok ? gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 : 0;
  }
  // Returns true when the render size should change.
  update(dt) {
    if (this.timed) { const gpu = this.read(); if (gpu > 0 && gpu < 200) this.ms += (gpu - this.ms) * 0.08; }
    else { // a steady 60 Hz reads as 14.3 ms: fine, no headroom known. One long frame is a hiccup; only a second in a row counts in full.
      const d = Math.min(dt * 860, (this.last || dt) * 1290, this.ms * 2.5); this.last = dt; this.ms += (d - this.ms) * 0.05;
      if (this.probe && this.watch(dt * 860, dt)) return true;
      this.calm = this.ms < 14.9 ? this.calm + Math.min(dt, 0.2) : 0;
    }
    // Seconds spent too slow with no resolution left to give.
    this.stuck = this.scale <= this.floor * 1.02 && this.ms > 19 ? this.stuck + Math.min(dt, 0.2) : 0;
    this.hold -= dt;
    if (this.hold > 0) return false;
    const was = this.scale;
    // Without a timer, a display held at 30 Hz (a phone saving power) looks just like a slow GPU. The difference: fewer pixels do
    // not help. After two cuts that bought nothing, put the resolution back and leave it alone unless things get worse still.
    if (this.tried) { this.vain = this.ms > this.tried.ms * 0.93 ? this.vain + 1 : 0; this.tried = null; if (this.vain >= 2) { this.vain = 0; this.rest = this.ms; this.scale = this.top = this.full; this.hold = 2.5; return true; } }
    if (this.rest && this.ms < this.rest * 1.2) { if (this.ms < this.rest * 0.8) this.rest = 0; return false; }
    this.rest = 0;
    if (this.ms > 15.2) this.scale = Math.max(this.floor, this.scale * clamp(Math.sqrt(13 / this.ms), 0.72, 0.95));
    else if (this.ms < (this.timed ? 10.5 : 13.2) && this.scale < this.top) this.scale = Math.min(this.top, this.scale * 1.08);
    else if (!this.timed && this.calm > this.patience && was < this.full) {
      // Smooth for a while at 60 Hz, which says nothing about headroom: try a step up and watch what happens.
      this.scale = this.top = Math.min(this.full, was * 1.12); this.calm = 0; this.probe = { back: was, ms: this.ms, left: 3, late: 0 };
    }
    if (Math.abs(this.scale - was) < 0.012) { this.scale = was; return false; }
    this.hold = this.scale < was ? 0.8 : 2.5;
    if (!this.timed && this.scale < was) {
      if (this.scale < was * 0.9) { this.tried = { ms: this.ms }; this.hold = 1.6; } // long enough for the average to settle
      this.top = Math.max(this.scale, was * 0.97); // do not climb straight back into trouble
    }
    return true;
  }
  // After a step up: three late frames and it is taken back, with a longer wait before the next try. None, and the next comes sooner.
  watch(ms, dt) {
    const p = this.probe; p.left -= dt;
    if (ms > p.ms * 1.5) p.late++;
    if (p.late >= 3) { this.scale = this.top = p.back; this.ms = p.ms; this.hold = 1.5; this.calm = 0; this.patience = Math.min(Math.max(this.patience, 10) * 2.5, 600); this.probe = null; return true; }
    if (p.left <= 0) { this.probe = null; this.patience = Math.min(this.patience, 3); }
    return false;
  }
}

export class Game {
  constructor({ canvas, ui, input, audio, bus, store, query }) {
    Object.assign(this, { canvas, ui, input, audio, bus, store, query });
    this.demoBus = new Bus();
    this.state = 'boot'; this.chase = new Chase(bus); this.cinema = new Cinema(); this.replay = new Replay(bus);
    this.time = 1; this.bot = query.has('bot');
    this.saved = store.get('settings', {});
    this.settings = { quality: 'auto', music: 0.7, effects: 0.8, muted: false, outfit: 0, ...this.saved };
    this.condition = (query.has('cond') && CONDITIONS[+query.get('cond')]) || CONDITIONS.find((c) => c.id === this.settings.condition) || CONDITIONS[0];
    // ?level=night-shift picks a level, ?seed=12 any mountain.
    this.level = query.has('level') ? levelOf(query.get('level')) : FULL;
    this.seed = +query.get('seed') || (query.has('level') && this.level.seed) || this.settings.seed || 7;
    this.bests = store.get('bests', {});
    audio.setVolume({ music: this.settings.music, sfx: this.settings.effects }); audio.setMuted(this.settings.muted);
    ui.wardrobe(OUTFITS); ui.onAction((name, value) => this.action(name, value));
    bus.on('finish', (r) => this.finished(r));
    bus.on('respawn', () => { this.dip = 1; });
    for (const b of [bus, this.demoBus]) b.on('brush', (e) => this.forest.shake(e.x, e.y, e.z, e.strength));
    this.taps = [];
    this.still = matchMedia('(prefers-reduced-motion: reduce)'); // then: no shake, no motion blur, no slow motion
    addEventListener('resize', () => { this.sized = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'run') this.pause(); });
  }

  save() { this.store.set('settings', { ...this.settings, seed: this.seed, condition: this.condition.id }); }

  // ---- Loading ------------------------------------------------------------------------------------
  // Everything that does not depend on which mountain it is.
  async boot() {
    const { ui } = this, say = async (p, label) => { ui.loading(p, label); await breathe(); };
    await say(0.02, 'Waking the mountain');
    this.loaded = false;
    if (!initGL(this.canvas)) throw Object.assign(new Error('This game needs WebGL 2, and this browser did not offer it. A current Chrome, Edge, Firefox or Safari will do, with hardware acceleration on.'), { plain: true });
    this.lost = new AbortController();
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; ui.error('The graphics driver stopped responding, so the run is closed for now. Reload to try again.'); }, { signal: this.lost.signal });
    this.gov = new Governor(/low/.test(this.query.get('q') || this.settings.auto) ? 0.4 : 0.5);
    const quality = this.tier = this.query.get('q') || (this.settings.quality === 'auto' ? this.settings.auto || guessTier() : this.settings.quality);
    const view = this.view = new View({ quality });
    this.forest = new Forest({ quality }); this.props = new Props({ quality }); this.rider = new Rider({ quality }); this.rider.wear = this.settings.outfit;
    this.trails = new Trails({ quality }); this.particles = new Particles({ quality });
    this.regionP = makeRegionProgram(+this.query.get('res') || TIERS[quality].region);
    await compileAll((p) => say(0.03 + 0.30 * p, 'Lighting the lifts'));
    await say(0.34, 'Packing the snow'); view.init(); if (this.condition !== view.cond) view.setCondition(this.condition);
    await say(0.37, 'Growing trees'); await this.forest.bake(view.tex);
    await say(0.42, 'Building the park'); await this.props.bake(view.tex);
    await say(0.45, 'Waxing the board'); this.trails.bake(view.tex); this.particles.bake(view.tex); await this.rider.build((p) => say(0.45 + 0.1 * p, 'Waxing the board'));
    view.casters.push(this.rider, this.forest, this.props); view.solids.push(this.rider, this.props, this.forest); view.clouds.push(this.particles);
    for (const off of this.taps) off(); this.taps.length = 0;
    for (const b of [this.bus, this.demoBus]) this.particles.connect({ on: (name, fn) => this.taps.push(b.on(name, fn)) });
    await this.climb(this.seed, 0.55);
    this.title(); this.loaded = true;
    this.last = performance.now();
    const loop = this.loop = (this.loop || 0) + 1, step = (t) => { if (loop === this.loop && !this.dead) { requestAnimationFrame(step); this.frame(t); } };
    requestAnimationFrame(step);
  }

  // Raise the mountain of the chosen level.
  async climb(seed, from = 0) {
    const { ui, view } = this, span = 1 - from, say = async (p, label) => { ui.loading(from + span * p, label); await breathe(); };
    this.busy = true; this.seed = seed;
    await say(0.02, 'Raising the mountains');
    const plan = planCourse(seed, this.level), region = generateRegion(plan, this.regionP.res, this.regionP);
    await say(0.25, 'Letting it snow');
    const field = await sculpt(plan, region, (p) => say(0.25 + 0.15 * p, 'Letting it snow'));
    const world = this.world = await buildWorld(plan, field, region, (p) => say(0.42 + 0.23 * p, 'Planting the forest'));
    await say(0.68, 'Finding the sun'); view.setWorld(plan, field, region, world.trees);
    await say(0.85, 'Hanging the lifts'); this.forest.setWorld(world); await breathe(); this.props.setWorld(world);
    await say(0.97, 'Opening the gate');
    this.ride = new Physics(world, this.bus); this.demo = new Physics(world, this.demoBus); this.pilot = new Autopilot(world, { seed });
    this.chase.setWorld(world); this.cinema.setWorld(world); this.trails.reset(); this.R = this.demo.state;
    this.mountain = mountainName(seed); this.save();
    this.busy = false;
  }

  // ---- Screens ------------------------------------------------------------------------------------
  // Behind the menu the autopilot rides, starting somewhere new each time. The first time it waits at the gate for the view.
  attract() {
    const { marks } = this.world.plan, spots = [0, marks.chuteEnd - 30, marks.gladeEnd - 260, marks.gladeEnd + 40];
    this.demo.reset(); this.pilot.reset();
    const d = spots[(this.turn = (this.turn ?? -1) + 1) % spots.length];
    this.wait = d ? 0 : 9;
    if (d) { this.demo.start(); this.demo.respawn(d); }
    this.fresh();
  }
  fresh() { this.trails.reset(); this.particles.reset(); this.cinema.reset(); this.chase.reset(); this.dip = 1; }
  title() {
    this.state = 'title'; this.R = this.demo.state; this.turn = -1; this.attract();
    this.ui.title({ mountain: this.mountain, seed: this.seed, conditions: CONDITIONS, condition: this.condition.id, best: this.bests[this.seed] || 0, settings: this.settings });
    this.audio.setScene('title'); this.time = 1;
  }
  drop() {
    this.audio.unlock();
    this.state = 'run'; this.R = this.ride.state; this.ride.reset(); this.pilot.reset(); this.replay.reset(); this.fresh();
    this.ui.ride(this.world.plan); this.audio.setScene('run'); this.ride.start(); this.time = 1; this.over = 0;
  }
  pause() { if (this.state !== 'run' || this.over) return; this.state = 'pause'; this.ui.pause(true); this.audio.setScene('pause'); this.bus.emit('pause', {}); }
  resume() { if (this.state !== 'pause') return; this.state = 'run'; this.ui.pause(false); this.audio.setScene('run'); this.bus.emit('resume', {}); }
  finished(r) { this.result = r; this.over = 0.01; }
  results() {
    const r = this.result, best = this.bests[this.seed] || 0, isNew = r.score > best;
    if (isNew) { this.bests[this.seed] = r.score; this.store.set('bests', this.bests); }
    this.state = 'results';
    const photo = this.replay.best ? this.photograph() : null;
    this.fresh();
    if (this.replay.best) { this.R = this.replay.rewind(); this.cinema.cover(this.replay); } else this.cinema.orbit();
    const next = Object.entries(MEDALS).map(([medal, score]) => ({ medal, score })).filter((m) => m.score > r.score).sort((a, b) => a.score - b.score)[0] || null;
    this.ui.results(r, { best, isNew, photo, next }); this.audio.setScene('results');
  }
  // Develop a picture of the biggest air for the results board: ride up to the moment, then draw it once from where a
  // photographer would stand.
  photograph() {
    const { replay, view, rider, world, w, h } = this, { up, down } = replay.best, R = replay.rewind(), W = 960, H = 540;
    for (const end = up + (down - up) * 0.5; replay.pos < end;) { replay.play(1 / 60); rider.update(R, 1 / 60, world); }
    const cam = this.cinema.still(R, view.light.sun), keep = [view.focus, view.fade, view.motionBlur, view.blur];
    this.canvas.width = W; this.canvas.height = H; view.resize(W, H, 1);
    this.dip = 1; this.expose(R, 1); // set the exposure for where the jump was, not for where the run ended
    if (view.cond.night) { // night photographers bring a flash, and hold it well off to one side
      const [dx, , dz] = cam.dir, at = [cam.pos[0] - dz * 3.2, cam.pos[1] + 1.8, cam.pos[2] + dx * 3.2];
      view.lamp = { pos: at, dir: norm([R.pos[0] - at[0], R.pos[1] + 0.8 - at[1], R.pos[2] - at[2]]), power: 1.7 };
    }
    view.focus = 4.4; view.blur = 0.6; view.fade = 0; view.motionBlur = 0; view.trail = null; view.rider = R.pos; view.riderSpeed = 0;
    this.particles.reset(); view.frame(cam, 0);
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(this.canvas, 0, 0);
    [view.focus, view.fade, view.motionBlur, view.blur] = keep;
    this.canvas.width = w; this.canvas.height = h; this.sized = false;
    return c;
  }

  async action(name, value) {
    this.audio.unlock();
    if (this.busy) return;
    if (name === 'start') this.drop();
    else if (name === 'restart') this.drop();
    else if (name === 'resume') this.resume();
    else if (name === 'quit') this.title();
    else if (name === 'reroll') {
      const seed = 1 + Math.floor(Math.random() * 99998);
      this.audio.setScene('title');
      try { await this.climb(seed); this.title(); } catch (e) { this.fail(e); }
    } else if (name === 'condition') {
      const c = CONDITIONS.find((k) => k.id === value);
      if (c && c !== this.condition) { this.condition = c; this.recolour = c; this.save(); }
    } else if (name === 'outfit') { this.settings.outfit = value; this.rider.setOutfit(value); this.save();
    } else if (name === 'quality') { this.settings.quality = value; this.save(); this.requality(value); }
    else if (name === 'mute') { this.settings.muted = value; this.audio.setMuted(value); this.save(); }
    else if (name === 'volume') { Object.assign(this.settings, value); this.audio.setVolume({ music: value.music, sfx: value.effects }); this.save(); }
  }

  // A different tier means different shaders and meshes, so the picture is rebuilt on a fresh canvas.
  async requality(value) {
    const tier = value === 'auto' ? this.settings.auto || guessTier() : value;
    if (tier === this.tier) return;
    this.busy = true; this.loop++;
    const old = this.canvas, fresh = old.cloneNode(false);
    this.lost?.abort(); gl.getExtension('WEBGL_lose_context')?.loseContext();
    old.replaceWith(fresh); this.canvas = fresh; this.sized = false; this.recolour = null;
    try { await this.boot(); } catch (e) { this.fail(e); }
  }
  fail(e) {
    console.error(e); this.dead = true;
    if (e.plain) return this.ui.error(e.message);
    // A device that cannot even load the game gets the lightest graphics on its next try.
    const lighter = !this.loaded && this.tier !== 'low';
    if (lighter) { Object.assign(this.settings, { quality: 'auto', auto: 'low' }); this.save(); }
    this.ui.error(lighter ? 'This device could not run the game with these graphics. Reload to try again with lighter ones.' : 'Something broke and the game had to stop. Reload to start again.', `${e.message || e}\n\n${e.stack || ''}`);
  }

  // ---- Frame --------------------------------------------------------------------------------------
  fit() {
    const { canvas } = this, dpr = Math.min(devicePixelRatio || 1, 3), w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const k = Math.min(dpr, Math.sqrt(8.3e6 / (w * h)));
    this.w = Math.max(2, Math.round(w * k)); this.h = Math.max(2, Math.round(h * k));
    if (canvas.width !== this.w || canvas.height !== this.h) { canvas.width = this.w; canvas.height = this.h; }
    const px = this.w * this.h, cap = Math.min(1, Math.sqrt(TIERS[this.tier].pixels / px));
    this.view.resize(this.w, this.h, cap * (this.fixedScale || this.gov.scale)); this.sized = true;
    this.cinema.aspect = this.w / this.h;
  }

  // Time stretches a little at the top of a big jump and after a hard crash.
  pace(R, dt) {
    let want = 1;
    if (this.still.matches && this.state === 'run') want = 1;
    else if (this.state === 'run') {
      const a = R.air;
      if (R.mode === 'air' && a.big && a.t > 0.22 && a.eta > 0.42) want = a.grab || Math.abs(a.flipRate) + Math.abs(a.spinRate) > 2 ? 0.74 : 0.84;
      if (R.mode === 'crash' && R.t < 0.55) want = 0.45;
    } else if (this.state === 'results' && this.replay.best) want = R.mode === 'air' ? 0.42 : 0.8;
    this.time = damp(this.time, want, want < this.time ? 7 : 4.5, dt);
    return this.time;
  }

  frame(now) {
    const real = Math.max((now - this.last) / 1000, 0); this.last = now;
    if (this.busy || this.held) return;
    try {
      const dt = Math.min(real, 0.05), cam = this.advance(dt);
      if (!this.sized || this.gov.update(real)) this.fit();
      this.gov.begin(); this.paint(cam); this.gov.end();
      this.ui.update(this.R, this.state === 'pause' ? 0 : dt);
      // Still too slow at the lowest resolution: step down a tier, but only behind the menu, never mid-run.
      if (this.gov.stuck > 3 && this.state === 'title' && this.settings.quality === 'auto' && this.tier !== 'low') {
        this.settings.auto = this.tier === 'high' ? 'medium' : 'low'; this.save(); this.requality('auto');
      }
    } catch (e) { this.fail(e); }
  }

  // Move everything on by dt seconds and return the camera. Draws nothing to the screen.
  advance(dt, keys = this.input.poll()) {
    const { view, ui, audio } = this, on = (k) => keys.pressed.has(k);
    if (on('mute')) { this.settings.muted = !this.settings.muted; audio.setMuted(this.settings.muted); ui.setSettings({ muted: this.settings.muted }); ui.note(this.settings.muted ? 'Sound off' : 'Sound on'); this.save(); }
    if (this.recolour) { view.setCondition(this.recolour); this.recolour = null; this.dip = 1; }
    if (this.state === 'run') {
      if (on('pause')) this.pause();
      if (on('camera')) this.chase.cycle();
      if (on('reset') && !this.over && this.R.mode !== 'ready') this.ride.respawn(this.R.d);
    }
    const live = this.state !== 'pause'; let R = this.R; const t = this.step = live ? dt * this.pace(R, dt) : 0;

    if (live) {
      if (this.state === 'title') {
        if (this.wait > 0) { if ((this.wait -= t) <= 0) this.demo.start(); else this.demo.idle?.(t); } else this.demo.step(this.pilot.control(R, t), t);
        if (R.mode === 'finish' && R.t > 4) this.attract();
      } else if (this.state === 'results') {
        if (this.replay.best && !this.replay.play(t, (name, e) => this.demoBus.emit(name, e))) { this.replay.rewind(); this.R = this.replay.R; this.fresh(); this.cinema.cover(this.replay); }
      } else {
        this.ride.step(this.bot ? this.pilot.control(R, t) : keys, t);
        if (!this.over) this.replay.update(R, t); else if ((this.over += dt) > 3.6) { this.results(); }
      }
      this.rider.update(this.R, t, this.world);
      this.trails.update(this.R, t, this.world);
    }

    R = this.R;
    let cam;
    this.chase.calm = this.still.matches; view.motionBlur = this.still.matches ? 0 : Math.min(1, 1 / 120 / Math.max(dt, 1e-3)); // the shutter is open for 1/120 s at any frame rate
    if (this.state === 'run' || this.state === 'pause') cam = this.chase.update(R, t);
    else {
      this.cinema.frame = this.ui.opening; // put the rider in the space the menu leaves free
      cam = this.cinema.update(R, t);
    }
    view.focus = this.state === 'results' || (this.state === 'title' && this.cinema.kind !== 'drone') ? this.cinema.dist : 0;
    view.blur = this.state === 'results' ? 0.7 : this.cinema.kind === 'gate' ? 0.3 : 0.5;
    this.expose(R, dt);
    this.dip = Math.max(0, (this.dip || 0) - dt * 2.6); view.fade = smooth(0, 1, this.dip);
    if (live) this.particles.update(R, t, this.world, view);
    audio.update(R, dt);
    return cam;
  }

  paint(cam) {
    const { view, R } = this;
    view.rider = R.pos; view.riderSpeed = R.speed; view.trail = this.trails.trail;
    view.frame(cam, this.step);
  }

  // The eye adjusts: open up in shade and on flat ground at low sun, close down on slopes that face the light.
  expose(R, dt) {
    const { view } = this, L = view.light, s = L.sun, lum = (c) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
    const lit = Math.max(dot(R.n, s), 0) * lum(L.sunCol) * view.terrain.sunAt(R.pos[0], R.pos[2]) + lum(L.skyE), ref = 0.46 * lum(L.sunCol) + lum(L.skyE);
    const want = clamp(Math.pow(ref / Math.max(lit, 1e-4), 0.42), 0.88, 1.5);
    view.adapt = this.dip > 0.95 ? want : damp(view.adapt, want, 1.1, dt);
    if (view.cond.night) {
      const v = R.speed > 1 ? R.vel : [0, -0.2, -1], h = Math.hypot(v[0], v[2]) || 1, k = this.lampDir ||= [0, -0.3, -1];
      for (let i = 0; i < 3; i++) k[i] = damp(k[i], i === 1 ? clamp(v[1] / h, -0.7, 0.2) - 0.16 : v[i] / h, 5, dt);
      view.lamp = { pos: [R.pos[0] + R.n[0] * 1.55, R.pos[1] + R.n[1] * 1.55, R.pos[2] + R.n[2] * 1.55], dir: norm(k), power: 5.2 };
    } else view.lamp = null;
  }
}
