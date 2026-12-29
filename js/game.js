// The game itself: builds a mountain, runs the title, the ride and the results, and keeps the frame rate up.
import { film } from './opening.js';
import { gl, initGL, caps } from './gl.js';
import { planCourse, sculpt, D0 } from './course.js';
import { makeRegionProgram, surveying, COARSE } from './region.js';
import { WAIT } from './slices.js';
import { buildWorld } from './world.js';
import { View, Compiler } from './view.js';
import { Others } from './others.js';
import { Company } from './company.js';
import { Together } from './together.js';
import { CONDITIONS } from './atmosphere.js';
import { Forest } from './forest.js';
import { Signs } from './signs.js';
import { Props } from './props.js';
import { Pipework } from './pipework.js';
import { Particles } from './particles.js';
import { Trails } from './trails.js';
import { Rider } from './rider.js';
import { dress, packLook, readLook, readyOf, same } from './looks.js';
import { Earn } from './earn.js';
import { Party } from './party.js';
import { Mirror } from './mirror.js';
import { known as onFoot } from './gear.js';
import { Bears } from './bears.js';
import { Physics } from './physics.js';
import { Autopilot } from './autopilot.js';
import { MEDALS } from './tricks.js';
import { settingsFrom, addLevels, addBests, addMoves, addSettings, marks } from './keep.js';
import { LEVELS, AVALANCHE, ENDLESS, TRIPS, levelOf } from './levels.js';
import { Endless } from './endless.js';
import { Avalanche } from './avalanche.js';
import { dayLevel } from './daily.js';
import { Daybook } from './daybook.js';
import { Ghost } from './ghost.js';
import { Wall } from './wall.js';
import { Crown } from './crown.js';
import { TASTES } from './chain.js';
import { stationOf } from './stations.js';
import { Goals, describeGoal, medalFor, movesIn } from './goals.js';
import { Judges } from './judges.js';
import { Lessons } from './lessons.js';
import { Chase, Cinema } from './camera.js';
import { Replay } from './replay.js';
import { Bus } from './bus.js';
import { mountainName } from './hud.js';
import { clamp, sat, smooth, damp, dot, norm, lerp } from './math.js';

// Let the page draw between two steps of loading. A message comes back at once, where Safari rounds every timer in a framed page up to 30 ms.
const bell = new MessageChannel(), waiting = [];
const breathe = () => new Promise((r) => { waiting.push(r); bell.port1.onmessage = () => waiting.shift()(); bell.port2.postMessage(0); });
// And a moment for the graphics card. Behind another tab a timer takes a whole second, and there is nobody to see anything stand still.
const moment = (ms) => (globalThis.document?.hidden ? breathe() : new Promise((go) => setTimeout(go, ms)));
const LOST = 'The graphics driver stopped responding, so the run is closed for now. Reload to try again.';
const OFTEN = 3, WITHIN = 5 * 60e3; // so many times in so many ms the picture may be lost before it is the light one from then on
const ELSEWHERE = new Error('The player picked another level while this one was being raised.');
const JOIN = 5; // seconds into a run of the day in which whoever rides beside you may still turn up
const STILL = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() }; // a player doing nothing
const RADIO = ['station', 'song', 'skip', 'songs', 'shuffle', 'listen']; // what the interface asks of it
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
  // Safari calls every Mac's chip "Apple GPU", but only Apple's own can read this texture format.
  if (/apple gpu/i.test(r) && !gl.getExtension('WEBGL_compressed_texture_etc')) return 'medium';
  if (/nvidia|geforce|rtx|gtx|radeon (rx|pro)|apple (m\d|gpu)|arc\W*(tm\W*)?(pro\W*)?[ab]\d(?!.*or similar)/i.test(r)) return 'high'; // Firefox calls every Arc "A750, or similar"
  return 'medium';
}

// Trades resolution for time so the ride stays smooth. Works from GPU timer queries where there are any,
// otherwise from how often frames arrive.
export class Governor {
  constructor(floor = 0.5, timed = !!caps.timer) { Object.assign(this, { timed, floor, scale: 1, top: 1, ms: 12, hold: 1.5, stuck: 0, vain: 0, tried: null, calm: 0, sum: 0, n: 0, first: 0, patience: 10, full: 1, q: [], free: [] }); }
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
    if (this.timed) {
      const gpu = this.read();
      if (gpu > 0) { this.ms += (Math.min(gpu, this.ms * 2.5, 200) - this.ms) * 0.08; this.quiet = 0; } else if ((this.quiet = (this.quiet || 0) + Math.min(dt, 0.2)) > 4) this.timed = false; // a timer that never answers is no timer
    } else if (dt < 0.058 && /apple gpu/i.test(caps.renderer) && globalThis.navigator?.userActivation?.hasBeenActive === false) return false; // Safari holds a framed page at 30 Hz until it is first touched
    else { // a steady 60 Hz reads as 14.3 ms: fine, no headroom known. One long frame is a hiccup; only a second in a row counts in full.
      const d = Math.min(dt * 860, (this.last || dt) * 1290, this.ms * 2.5); this.last = dt; this.ms += (d - this.ms) * 0.05;
      if (this.probe && this.watch(dt * 860, dt)) return true;
      if (this.ms < 14.9) { this.calm += Math.min(dt, 0.2); if (dt < 0.1) { this.sum += dt * 860; this.n++; } } else this.calm = this.sum = this.n = 0; // time spent in another tab is no measure
    }
    // Seconds spent too slow with no resolution left to give.
    this.stuck = this.scale <= this.floor * 1.02 && this.ms > (this.timed ? 16.2 : 19) ? this.stuck + Math.min(dt, 0.2) : 0;
    this.hold -= dt;
    if (this.hold > 0) return false;
    const was = this.scale;
    // Without a timer, a display held at 30 Hz (a phone saving power) looks just like a slow GPU. The difference: fewer pixels do
    // not help. After two cuts that bought nothing, or many small ones that together did not, put the resolution back and leave it alone
    // unless things get worse still.
    if (this.tried) { this.vain = this.ms > this.tried.ms * 0.93 ? this.vain + 1 : 0; this.tried = null; if (this.vain >= 2) { this.vain = 0; this.rest = this.ms; this.scale = this.top = this.full; this.hold = 2.5; return true; } }
    if (this.first) this.first = Math.max(this.first, this.ms); // the first cut comes on the way up, long before the average has got there
    const vain = this.first && was <= this.floor * 1.02 && this.ms > this.first * 0.93; if (was <= this.floor * 1.02) this.first = 0;
    if (vain) { this.vain = 0; this.rest = this.ms; this.scale = this.top = this.full; this.hold = 2.5; return true; }
    if (this.rest && this.ms < this.rest * 1.2) { if (this.ms < this.rest * 0.8) { this.rest = 0; this.hold = 1.5; } return false; } // let the average settle first
    this.rest = 0;
    if (this.ms > 15.2) this.scale = Math.max(this.floor, this.scale * clamp(Math.sqrt(13 / this.ms), 0.72, 0.95));
    else if (this.ms < (this.timed ? 10.5 : 13.2) && this.scale < this.top - 0.012) this.scale = Math.min(this.top, this.scale * 1.08);
    else if (!this.timed && this.calm > this.patience && was < this.full) {
      // Smooth for a while at 60 Hz, which says nothing about headroom: try a step up and watch what happens.
      this.scale = this.top = Math.min(this.full, was * 1.12); this.probe = { back: was, ms: this.ms, mean: this.sum / this.n, left: 3, late: 0 }; this.calm = this.sum = this.n = 0;
    }
    if (Math.abs(this.scale - was) < 0.012) { this.scale = was; return false; }
    this.hold = this.scale < was ? 0.8 : 2.5;
    if (!this.timed && this.scale < was) {
      if (was > this.full * 0.97) this.first = this.ms;
      if (this.scale < was * 0.9) { this.tried = { ms: this.ms }; this.hold = 1.6; } // long enough for the average to settle
      this.top = Math.max(this.scale, was * 0.97); // do not climb straight back into trouble
    }
    return true;
  }
  // After a step up: three late frames and it is taken back, with a longer wait before the next try. None, and the next comes sooner. Late by
  // half a picture or more, which is the next slower beat on a screen of 120 Hz. Added up, because one that only wobbles makes up for it with the next.
  watch(ms, dt) {
    const p = this.probe; p.left -= dt;
    p.late += clamp(ms / p.mean - 1, -0.5, 0.5);
    if (p.late > 1.3) { this.scale = this.top = p.back; this.ms = p.ms; this.hold = 1.5; this.calm = this.sum = this.n = 0; this.patience = Math.min(Math.max(this.patience, 10) * 2.5, 600); this.probe = null; return true; }
    if (p.left <= 0) { this.probe = null; this.patience = Math.min(this.patience, 3); }
    return false;
  }
}

export class Game {
  constructor({ canvas, ui, input, audio, bus, store, query, book = (o) => new Daybook(o) }) {
    Object.assign(this, { canvas, ui, input, audio, bus, store, query });
    this.demoBus = new Bus();
    this.state = 'boot'; this.chase = new Chase(bus); this.cinema = new Cinema(); this.mirror = new Mirror(); this.replay = new Replay(bus); this.party = new Party(bus);
    this.time = 1; this.bot = ui.watched = query.has('bot'); // watched: the autopilot learns the moves then, not the player
    this.settings = this.tidy(store.get('settings', {})); this.had = marks(this.settings);
    this.settings.gear = onFoot(this.query.get('gear') || this.settings.gear);
    this.party.joy = this.settings.look.joy;
    this.bests = addBests(store.get('bests'));      // by mountain, for free rides
    this.record = addLevels(store.get('levels'));   // by level: which goals were ever reached, and the best score
    this.known = addMoves(store.get('moves'));      // moves that need no teaching any more
    this.losses = [];                               // when the picture was lost, lately
    this.earn = new Earn({ bus, store, record: () => this.record, light: () => this.condition?.id, watched: this.bot });
    this.judges = new Judges(bus); this.goals = new Goals(bus); this.lessons = new Lessons(bus);
    this.endless = new Endless(this); this.avalanche = new Avalanche(this);
    this.ghost = new Ghost(this); this.book = book({ store, changed: () => this.heard() }); // the run of the day: who has ridden it, and who comes along
    // ?level=night-shift opens a level, ?seed=12 any mountain, ?cond=0 to 2 any light, ?day the title with the run of the day up front.
    this.link = query.has('day') && !query.has('level') && !query.has('seed');
    this.choose(query.has('level') ? this.named(query.get('level')) : query.has('seed') || !ui.brief ? levelOf('free') : this.up ? this.today() : this.nextUp());
    this.asked = query.has('level') || query.has('seed') ? this.level : null; // the one to have chosen on the first title
    audio.setVolume({ music: this.settings.music, sfx: this.settings.effects }); audio.setMuted(this.settings.muted);
    const { tuner } = audio; tuner.remember(this.settings); ui.dial.turn(tuner.order.station, tuner.order.song);
    tuner.onSong = (e) => this.playing(e); tuner.onWait = (on) => ui.dial.page.waits(on); tuner.onLost = (away) => ui.note(away ? 'No signal' : 'That one will not play', 2400);
    audio.shelf.onChange = (none) => { ui.dial.write(none ? 'These files would not play' : audio.shelf.title); ui.dial.show(); };
    ui.wardrobe(this.earn); ui.onAction((name, value) => this.action(name, value));
    bus.on('finish', (r) => this.finished(r));
    bus.on('goal', ({ i }) => { if (this.bot) return; this.entry().done[i] = true; this.keep('levels'); }); // at once: they may never reach the finish
    bus.on('*', (name, e) => { if (this.lessons.on && !this.bot) for (const m of movesIn(name, e)) if (!this.known.includes(m)) { this.known.push(m); this.keep('moves'); } });
    bus.on('respawn', () => { this.dip = 1; });
    for (const b of [bus, this.demoBus]) b.on('brush', (e) => { if ((e.what || 'tree') === 'tree') this.forest.shake(e.x, e.y, e.z, e.strength); });
    input.onMute = () => this.mute(); input.onRadio = (what) => this.radio(what);
    this.together = new Together(this); // with friends, see there. Alone it does nothing
    input.onTalk = (down, when) => this.together.hold(down, when);
    this.taps = [];
    // Whatever else lives on the hill. Each of them may have: setWorld(world, level) when a mountain has been raised, reset(R) when somebody new
    // sets off down it or the picture cuts elsewhere, step(dt, R, game) every frame, and warm(R) to stand in front of the camera once before
    // anybody looks, see warm(). What they draw they hang up in the view themselves.
    this.life = []; this.waving = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)'); // then: no shake, no motion blur, no slow motion
    addEventListener('resize', () => { this.sized = false; });
    document.addEventListener('visibilitychange', () => { this.seen = performance.now(); if (document.hidden) { if (this.state === 'run') this.pause(); } else this.dawn(); });
  }

  // Whatever the storage holds, made into settings. What this version does not know stays in there.
  tidy(saved) {
    const loud = (v) => v >= 0 && v <= 1, tier = (v) => Object.hasOwn(TIERS, v);
    const names = (v) => Object.values(v || {}).every((x) => typeof x === 'string');
    // The station is called `dial` since there are many songs. Before that it was `station`, and that said "the first" for whoever had never chosen one.
    const s = settingsFrom(saved, { quality: 'auto', music: 0.7, effects: 0.8, muted: false, dial: 'all', heard: {}, been: [], shuffle: false, gear: 'board', keys: true, seed: 7, condition: 'bluebird', taste: 'mix', talk: 'push', voices: 0.8 }, // talk: how, see voice.js. What is on is asked for anew on every visit
      { quality: (v) => v === 'auto' || tier(v), auto: tier, music: loud, effects: loud, voices: loud, talk: (v) => v === 'push' || v === 'free', own: (v) => readyOf(readLook(v)) < 0, seed: (v) => Number.isInteger(v) && v > 0, condition: (v) => CONDITIONS.some((c) => c.id === v), taste: (v) => TASTES.some((t) => t.id === v),
        dial: (v) => v !== 'own' && !!stationOf(v), heard: (v) => v && !Array.isArray(v) && names(v), been: (v) => Array.isArray(v) && names(v) });
    s.look = readLook(s.look ?? s.outfit); delete s.outfit; // it used to be the number of one of four
    return s;
  }
  // Another tab may have changed something else since.
  save() { const { store, settings } = this; store.set('settings', addSettings(this.tidy(store.get('settings', {})), settings, this.had)); this.had = marks(settings); }
  // Another tab may have earned something since: add that before writing. What the autopilot earns is nobody's.
  keep(what) {
    if (this.bot) return;
    const { store } = this;
    if (what === 'levels') store.set(what, this.record = addLevels(store.get(what), this.record));
    else if (what === 'bests') store.set(what, this.bests = addBests(store.get(what), this.bests));
    else store.set(what, this.known = addMoves(store.get(what), this.known));
  }
  // On the key press, not with the next frame: while a mountain goes up there are none.
  mute() {
    const { settings, ui } = this; if (this.stopped) return;
    settings.muted = !settings.muted; this.audio.setMuted(settings.muted); ui.setSettings({ muted: settings.muted }); ui.note(settings.muted ? 'Sound off' : 'Sound on'); this.save();
  }
  // Everything that shows what the player wears. Without `keep` it is only tried on: see fitting().
  wear(look, keep = true) {
    const o = dress(look); this.rider?.setOutfit(o); this.particles?.dye(o.trail);
    this.party.joy = o.joy; if (!keep) return;
    const s = this.settings; s.look = readLook(look); if (readyOf(s.look) < 0) s.own = packLook(s.look); // the last one they put together themselves
    this.save(); this.ui.setSettings({ look: s.look, own: s.own });
  }

  // ---- Levels -------------------------------------------------------------------------------------
  // Free Ride goes wherever and whenever the player likes. The others have a mountain and a light of their own.
  choose(level) {
    if (level.day) level = this.today(); // yesterday's is over
    const trip = TRIPS.find((t) => t.id === level.id); if (trip) level = this.endless.first(trip);
    const { query, settings } = this, shared = this.together?.at(level), light = (!shared && CONDITIONS[query.get('cond') ?? -1]) || CONDITIONS.find((c) => c.id === (shared?.light || level.light || settings.condition)) || CONDITIONS[0];
    this.level = level; this.seed = shared?.seed || this.seedOf(level);
    if (light !== this.condition) { this.condition = light; this.recolour = light; }
  }
  // Its own mountain, else the one in the address, else the player's. (?level=old-growth&seed=5 tries that level elsewhere.)
  seedOf(l) { if (l.run || l.day) return l.seed; const asked = +this.query.get('seed'); return asked && (!l.seed || l.id === this.query.get('level')) ? asked : l.seed || this.settings.seed; }
  entry(l = this.level) { return l.day ? { done: [], best: this.book.state().mine?.total || 0 } : this.record[l.id] ||= { done: [false, false, false], best: 0 }; }
  // The score to beat here. On a free ride that is the best on this mountain, not on any other.
  best() { return this.level.seed ? this.entry().best : this.bests[this.seed] || 0; }
  // Another mountain for free rides: never one that a level has to itself, and never the same one twice running.
  reseed() {
    const { settings } = this, was = settings.seed;
    do settings.seed = 1 + Math.floor(Math.random() * 99998); while (settings.seed === was || LEVELS.some((l) => l.seed === settings.seed));
    this.save();
  }
  mountainOf(seed) { return mountainName(seed); }
  medal(l) { return medalFor(this.entry(l).done.filter(Boolean).length); }
  // The first level still short of gold, from the one after `l` if given.
  nextUp(l = null) { return LEVELS.slice(l ? LEVELS.indexOf(l) + 1 : 0).find((k) => this.medal(k) !== 'gold') || (l ? null : LEVELS.at(-1)); }
  // ---- The run of the day -------------------------------------------------------------------------
  // One object for each day, because the game goes by which one stands. It is not in levels.js: nobody but the calendar chooses it.
  today() { const { n } = this.book; return this.daily?.day === n ? this.daily : (this.daily = dayLevel(n)); }
  named(id) { return id === 'day' ? this.today() : levelOf(id); }
  // Is it the one to go for on the title? For whoever a link has sent there, and once a day for whoever has got somewhere on the levels and has not looked at it yet.
  get up() {
    if (this.link) return true; if (this.query.has('level') || this.query.has('seed') || !LEVELS.some((l) => this.medal(l))) return false;
    const { seen, mine } = this.book.state(); return !seen && !mine;
  }
  // The day turns while somebody has the title or its briefing in front of them. Whoever is riding, has stopped or reads how it went is left alone.
  dawn() { const { state, level, together } = this; if (this.loaded && !together.on && !together.asking && (state === 'title' || (state === 'brief' && level.day)) && this.leaf !== this.book.n) this.show(); }
  // Something new about the board, or about which day it is.
  heard() {
    const { state, level, ui, book, told } = this; if (this.stopped || !this.loaded || this.together?.on) return; this.dawn();
    if (state === 'run' && level.day === book.n && !this.over && !this.ghost.run && this.R.time < JOIN) this.ghost.bring(book.ghost()); // whoever was to ride beside them has come after all, and there is still time: it goes by the clock of the ride
    if (typeof ui.news !== 'function') return;
    if (state === 'title' || (state === 'brief' && level.day)) ui.news(book.state()); else if (state === 'results' && told?.[1].day) ui.news(told[1].day = book.result());
  }
  // What a menu shows of a level.
  card(l) {
    const { id, n, name, grade, about, light } = l, { done } = this.entry(l);
    return { id, n, name, grade, about, light, day: l.day, mountain: mountainName(this.seedOf(l)), leg: l.run && l, chase: l.chase, goals: l.goals.map((g, i) => ({ ...describeGoal(g), done: done[i] })), medal: this.medal(l), best: this.entry(l).best, far: this.entry(l).far };
  }

  // ---- Loading ------------------------------------------------------------------------------------
  // A device that cannot load the game gets one more try with the lightest graphics. One that lost the picture over it gets a few, each
  // after a longer rest, and the same graphics again if its player only looked away for a moment.
  async boot() {
    for (let n = 1; ; n++) try { return await this.load(); } catch (e) {
      const lost = this.dead || gl?.isContextLost() || (e.plain && this.losses.length > 0);
      if (lost && n > 3) throw Object.assign(new Error(LOST), { plain: true });
      if (!lost && (e.plain || n > 1)) throw e;
      if (!(lost && this.away) && !this.lighten('low') && !lost) throw e;
      console.warn(e); await this.watched(); if (lost) await new Promise((go) => setTimeout(go, n * 800)); this.recanvas();
    }
  }
  // Step down to a lighter picture for good. False if there is none.
  lighten(tier = this.tier === 'high' ? 'medium' : 'low') {
    if (!this.tier || this.tier === 'low' || this.query.has('q')) return false;
    Object.assign(this.settings, { quality: 'auto', auto: tier }); this.save(); return true;
  }
  async watched() { while (document.hidden) await new Promise((r) => document.addEventListener('visibilitychange', r, { once: true })); }
  // One step of loading. A lost graphics context turns every call into a silent nothing, so ask before and after.
  async step(p, label) {
    if (this.dead) throw new Error(LOST);
    if (this.state !== 'title' && this.state !== 'fitting') this.ui.loading(p, label, !this.raising); // whoever is dressing goes on with that, and stands in the snow once there is some
    await breathe();
    if (this.dead) throw new Error(LOST);
  }

  // Everything that does not depend on which mountain it is, then the mountain.
  async load() {
    const { ui } = this, say = (p, label) => this.step(p, label);
    this.busy = true; this.loaded = this.dead = false; film.wear(this.settings.look, dress(this.settings.look), this.settings.gear); // whoever rides in the loading picture is the player
    // Out of sight before it is anything: without a graphics card the browser fetches a canvas that is to be seen from the driver, waits for all the driver has been given, and shows nothing new until then.
    this.canvas.style.opacity = 0; await say(0.02, 'Waking the mountain');
    if (!initGL(this.canvas)) throw Object.assign(new Error('This game needs WebGL 2, and this browser did not offer it. A current Chrome, Edge, Firefox or Safari will do, with hardware acceleration on.'), { plain: true });
    this.lost = new AbortController();
    this.canvas.addEventListener('webglcontextlost', () => this.dropped(), { signal: this.lost.signal });
    const quality = this.tier = this.query.get('q') || this.wanted;
    this.gov = new Governor(quality === 'low' ? 0.4 : 0.5);
    const view = this.view = new View({ quality });
    this.forest = new Forest({ quality }); this.props = new Props({ quality }); this.pipework = new Pipework({ quality }); this.signs = new Signs({ quality }); this.rider = new Rider({ quality }); this.rider.wear = dress(this.settings.look); this.rider.wax();
    this.trails = new Trails({ quality }); this.particles = new Particles({ quality }); this.particles.dye(dress(this.settings.look).trail); this.wall = new Wall({ quality }); this.crown = new Crown({ quality }); this.bears = new Bears({ quality });
    this.others = new Others({ body: this.rider, trails: this.trails, particles: this.particles, quality, hidden: () => this.state === 'results' || this.state === 'fitting' });
    this.company = new Company(this.others, { quality, wears: () => dress(this.settings.look), wanted: () => !this.together.on });
    this.regionP = makeRegionProgram(+this.query.get('res') || TIERS[quality].region);
    this.coarseP = this.regionP.res === COARSE ? this.regionP : makeRegionProgram(COARSE);
    // Nobody waits for the shaders of somebody on skis, unless it is the player. Company that comes on skis stands on a board until they are there. And those of
    // the avalanche nobody needs until a run that has one is raised.
    const { ski } = this.rider, shaders = new Compiler({ spare: this.settings.gear === 'ski' ? [] : [ski.main, ski.shadow], idle: this.level.chase ? [] : this.slideShaders });
    await shaders.first((p) => say(0.03 + 0.30 * p, 'Lighting the lifts'));
    await say(0.34, 'Packing the snow'); view.init(); this.recolour = null; if (this.condition !== view.cond) view.setCondition(this.condition);
    await say(0.37, 'Growing trees'); await this.forest.bake(view.tex);
    await say(0.42, 'Building the park'); await this.props.bake(view.tex); this.signs.bake();
    const wax = this.settings.gear === 'ski' ? 'Waxing the skis' : 'Waxing the board'; await say(0.45, wax); this.trails.bake(view.tex); this.particles.bake(view.tex); this.wall.bake(view.tex); await this.rider.build((p) => say(0.45 + 0.1 * p, wax)); this.others.build(); this.rider.mount(this.settings.gear, true);
    this.wall.lit = this.particles.uLit; this.life.length = 0; await this.bears.build();
    view.casters.push(this.rider, this.forest, this.props, this.pipework, this.signs, this.bears, this.particles.chunks, this.wall); view.solids.push(this.rider, this.bears, this.signs, this.props, this.pipework, this.forest, this.crown, this.particles.chunks, this.wall); view.clouds.push(this.particles.floor, this.wall, this.particles, this.wall.over);
    this.life.push(this.company, this.together, this.ghost, this.others, this.bears); this.others.join(view); // in this order: first they move, then they are drawn
    for (const off of this.taps) off(); this.taps.length = 0;
    this.taps.push(this.bus.on('slab', () => this.crown.break(this.world, this.R.slide.edge, this.level.run)));
    for (const b of [this.bus, this.demoBus]) { this.particles.connect({ on: (name, fn) => this.taps.push(b.on(name, fn)) }); this.taps.push(this.signs.connect(b)); }
    let from; await this.climb(0.55, shaders.aside ? 0.80 : 0.98, () => shaders.rest((p) => say(0.80 + 0.18 * (p - (from ??= p)) / (1 - from || 1), 'Opening the gate')));
    this.loaded = true; this.together.home();
    this.last = performance.now();
    const loop = this.loop = (this.loop || 0) + 1, step = (t) => { if (loop === this.loop && !this.dead) { requestAnimationFrame(step); this.frame(t); } };
    requestAnimationFrame(step);
  }

  // All the shaders that only an avalanche needs.
  get slideShaders() { return [...this.wall.programs, this.crown.p]; }
  // Is the chosen mountain the one that stands?
  get ready() { return this.on === this.level && this.world?.plan.seed === this.seed; }
  // Raise the mountain of the chosen level. from, to: which part of the loading picture that is. drawn: what has to be awaited before anything is drawn.
  async climb(from = 0, to = 1, drawn = null) {
    const { view, level, seed } = this, say = async (p, label) => { await this.step(from + (to - from) * p, label); if (this.level !== level || this.seed !== seed) throw ELSEWHERE; };
    this.busy = true; this.on = null; this.canvas.style.opacity = 0; if (level.chase) for (const p of this.slideShaders) p.start(); // all at once, while the mountain goes up: warm() waits for them
    await say(0.02, 'Raising the mountains');
    if (this.recolour) { view.setCondition(this.recolour); this.recolour = null; await breathe(); }
    const plan = planCourse(seed, level), one = this.coarseP === this.regionP, region = await this.survey(plan, this.regionP, (p) => say(0.02 + (one ? 0.23 : 0.16) * p, 'Raising the mountains')), coarse = one ? region : await this.survey(plan, this.coarseP, (p) => say(0.18 + 0.07 * p, 'Raising the mountains'));
    await say(0.25, 'Letting it snow');
    const field = await sculpt(plan, region, (p) => say(0.25 + 0.15 * p, 'Letting it snow'));
    const world = this.world = await buildWorld(plan, field, region, (p) => say(0.42 + 0.23 * p, 'Planting the forest'), coarse);
    await say(0.68, 'Finding the sun'); view.setWorld(plan, field, region, world.trees);
    await say(0.85, 'Hanging the lifts'); this.forest.setWorld(world); await breathe(); this.props.setWorld(world); this.pipework.setWorld(world); await breathe(); this.signs.gear = this.settings.gear; this.signs.setWorld(world);
    await say(0.97, 'Opening the gate');
    this.ride = new Physics(world, this.bus); this.demo = new Physics(world, this.demoBus); this.ride.state.gear = this.demo.state.gear = this.settings.gear; this.pilot = new Autopilot(world, { seed });
    this.chase.setWorld(world); this.cinema.setWorld(world); this.mirror.world = null; this.trails.reset(); this.R = this.demo.state;
    for (const l of this.life) l.setWorld?.(world, level);
    this.mountain = mountainName(seed);
    await drawn?.();
    if (!this.query.has('film')) await this.warm();
    this.on = level; this.busy = false; this.canvas.style.opacity = '';
  }
  // The mountains around, in strips: in one piece the graphics card has time for nothing else for so long that the loading picture, which it shows
  // too, would stand still. It has 20 to 40 ms of work in hand and as much again waiting, so it is never idle either. What it does for others in between
  // counts as well: as long as twice as many strips take hardly longer, it is not the strips that take the time.
  async survey(plan, prog, say) {
    const n = 64, work = surveying(plan, prog.res, prog, n); let done = 0, held = 0, many = 1, was = Infinity, before = null, t = performance.now();
    try {
      for (;;) {
        const s = work.next(); if (s.done) return s.value; if (s.value !== WAIT) continue;
        if (++done > 2 * n) await moment(4); // it is on its way back from the card
        else if (++held >= many) {
          const there = this.fence(); if (before) { await this.drawn(before); const now = performance.now(), ms = now - t, each = ms / held; many = ms < 20 || each < 0.7 * was ? Math.min(many * 2, 16) : ms > 40 && each > 0.9 * was ? Math.max(many >> 1, 1) : many; was = each; t = now; }
          before = there; held = 0; await say(done / (2 * n));
        }
        if (this.dead) throw new Error(LOST);
      }
    } finally { work.return(); if (before) gl.deleteSync(before); }
  }
  // Until the graphics card has done all it was given so far. Reading a pixel would do as well, but then the browser stands still with the card, and with it the loading picture.
  fence() { const there = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); return there; }
  async drawn(there = this.fence()) {
    const over = [gl.ALREADY_SIGNALED, gl.CONDITION_SATISFIED, gl.WAIT_FAILED]; do await moment(1); while (!this.dead && !over.includes(gl.clientWaitSync(there, 0, 0))); gl.deleteSync(there);
  }
  // The same behind a menu. Players change their minds: then drop it and raise the other one.
  async raise() {
    if (this.raising) return; // climb() notices by itself
    this.raising = true;
    try { while (!this.ready) await this.climb().catch((e) => { if (e !== ELSEWHERE) throw e; }); } catch (e) { return this.dead ? this.recover() : this.fail(e); } finally { this.raising = false; }
    this.turn = 0; this.attract();
    if (this.later) { this.later = false; if (this.wanted !== this.tier) return this.requality(); }
    if (this.state === 'fitting') this.stand(); else if (this.state === 'brief') { this.show(); if (this.eager) { await this.watched(); if (this.eager && this.state === 'brief' && !this.busy) await this.depart(); } }
  }
  // Draw a little of everything while nobody can see it, in a tiny picture. Many drivers build a pipeline only when it is first
  // used, and would otherwise stop for that in the middle of a ride.
  async warm() {
    const { world: { plan, trees, lineX }, view, demo, trails, demoBus } = this, { kickers, rails, gap } = plan, deep = plan.treeIn.indexOf(Math.max(...plan.treeIn)) + D0;
    let near = 1e9, tree = -1; // the one closest to the line: trees within arm's reach are drawn in a way of their own
    for (let o = 0; o < trees.data.length; o += 8) { const d = -trees.data[o + 2], off = Math.abs(trees.data[o] - lineX(d)); if (off < near && d > 20 && d < plan.marks.finish) { near = off; tree = d; } }
    // On the mountain of the day nobody is there yet, and then somebody comes to ride beside you, on whatever they had under their feet.
    const extras = this.level.day && !this.others.list.length ? ['board', 'ski'].map((gear) => { const p = this.others.add({ id: 'warm-' + gear, name: 'You', solid: false }); p.R.gear = gear; p.shown = false; return p; }) : [];
    view.resize(160, 90, 1); this.sized = false;
    for (const d of [0, kickers[0]?.d - 45, rails[0]?.d - 20, deep + 40, tree - 5, gap?.d0 - 60].filter((x) => x >= 0)) {
      demo.reset(); demo.start(); if (d) demo.respawn(d); this.fresh();
      for (let i = 0; i < 2; i++) { // once as it lies there and once with snow in the air. A third picture draws with nothing these two have not drawn with
        demo.step(STILL, 1 / 60); this.moved = 1 / 60;
        if (i) { trails.splat(this.R.pos[0], this.R.pos[2], 1, 0.5, 1, 0, 0.5, 0.5, 1); demoBus.emit('land', { quality: 'clean', impact: 9, air: 2, height: 3 }); }
        this.rider.update(this.R, 1 / 60, this.world); trails.update(this.R, 1 / 60, this.world); this.signs.update(this.R, 1 / 60); this.particles.update(this.R, 1 / 60, this.world, view);
        for (const l of this.life) l.warm?.(this.R);
        this.paint(this.chase.update(this.R, 1 / 60)); await this.drawn(); if (this.dead) throw new Error(LOST); // one at a time: the loading picture needs the card in between
      }
    }
    // Lumps of snow come off only at speed, and a slope breaks only once somebody is on it. And a run without an end gets to gates, a crevasse and a night while nobody is loading anything.
    const { cond } = view, more = plan.cloud ? [this.particles.chunks, this.signs, this.props] : [this.particles.chunks]; if (this.level.chase) { more.push(this.wall, this.crown); this.crown.break(this.world, this.R.d + 12, 1); } for (const p of more) p.trying = true;
    if (plan.cloud && !cond.night) view.cond = { ...cond, night: 0.03 };
    this.paint(this.chase.update(this.R, 1 / 60)); view.cond = cond; for (const p of more) p.trying = false; this.crown.reset(); await this.drawn(); if (this.dead) throw new Error(LOST);
    for (const p of extras) this.others.remove(p.id);
  }

  // ---- Screens ------------------------------------------------------------------------------------
  // Behind the menu the autopilot rides, starting somewhere new each time. The first time it waits at the gate for the view.
  attract() {
    const { zones, cloud } = this.world.plan, spots = [...(cloud?.above ? [] : [0]), ...zones.slice(1, -1).map((z) => z.d0 - (cloud?.above ? 0 : 30))]; // not in a cloud
    this.demo.reset(); this.pilot.reset();
    const d = spots[(this.turn = (this.turn ?? -1) + 1) % spots.length];
    this.wait = d ? 0 : 9;
    if (d) { this.demo.start(); this.demo.respawn(d); }
    this.fresh();
  }
  fresh() { this.cam = null; this.trails.reset(); this.particles.reset(); this.signs.reset(); this.cinema.reset(); this.chase.reset(); this.party.reset(); this.waving = 0; for (const l of this.life) l.reset?.(this.R); this.dip = 1; }
  // Behind the menus somebody rides the mountain of the chosen level, as soon as it stands.
  title() {
    const was = this.state; this.state = 'title'; this.eager = false; this.quiet(); this.avalanche.stop(); this.audio.setScene('title'); this.time = 1;
    if (this.ready && was !== 'brief') { this.R = this.demo.state; this.turn = -1; this.attract(); }
    this.show();
  }
  // What the level asks and what its run looks like. The mountain is raised while they read.
  brief(level = this.level) {
    const was = this.state; this.choose(level); this.state = 'brief'; this.eager = false; this.quiet(); this.avalanche.stop(); this.audio.setScene('title'); this.time = 1;
    this.show();
    if (!this.ready) this.raise();
    else if (was !== 'title' && was !== 'brief') { this.R = this.demo.state; this.turn = 0; this.attract(); }
  }
  show() {
    if (this.together.show()) return;
    const { ui, book } = this, today = this.today(), title = this.state === 'title', turned = this.level.day && this.level !== today;
    if (title || this.level.day) { if (this.leaf && this.leaf !== today.day) ui.note('A new day, a new mountain'); this.leaf = today.day; } // the leaf of the calendar they have in front of them
    if (turned) this.choose(today);
    if (title) book.peek(); else if (this.level.day) { book.see(); book.open(); }
    const { level, seed, settings } = this, day = book.state(), sky = { conditions: CONDITIONS, condition: this.condition.id, mountain: mountainName(seed), seed, best: this.best() };
    if (title) ui.title({ levels: LEVELS.map((l) => this.card(l)), level: (this.asked || this.nextUp()).id, next: this.nextUp().id, settings, endless: this.card(ENDLESS), avalanche: this.card(AVALANCHE), today: { level: this.card(today), day, up: this.up }, ...sky });
    else { const card = this.card(level); ui.brief({ level: card, goals: card.goals, plan: this.ready ? this.world.plan : null, taste: settings.taste, ...(level.day && { day }), ...sky }); }
    if (turned && !this.ready) this.raise();
  }
  quiet() { this.goals.stop(); this.lessons.stop(); this.endless.stop(); }
  // Somebody wants to set off. If these graphics have been too much, with lighter ones, which take a while: nobody sets off in a tab that nobody looks at.
  async depart() {
    this.eager = false; if (this.level.day && this.level !== this.today()) return this.brief(); // nobody sets off on yesterday's any more
    if (this.heavy && !this.together.on && this.lighten()) {
      await this.requality(); await this.watched(); if (this.dead || this.busy) return;
      this.ui.note(`Graphics turned down to ${this.tier}, to keep it smooth`, 4000);
    }
    this.drop();
  }
  drop() {
    const { ride, goals, lessons, level, world } = this; this.endless.stop(); // while it is still known what the last one was worth
    this.audio.unlock(); if (level.chase) this.audio.expect(); this.asked = null; this.link = false; if (!this.bot) this.book.see(); // whoever rides something else has seen that there is one
    const wait = this.together.gate(), alone = !this.together.n; Object.assign(ride, this.together.place);
    this.state = 'run'; this.R = ride.state; this.R.gear = this.settings.gear; ride.reset(); this.pilot.reset(); this.replay.reset(); this.fresh(); this.forest.reset();
    this.judges.start(level.judged ? world.plan : null); this.ghost.bring(level.day && alone ? this.book.ghost() : null); this.ghost.start();
    const { done } = this.entry(), all = level.goals.findIndex((g) => g.kind === 'moves'); // whoever still has to try all the moves is told when for each, known or not
    goals.set(level.goals, done, world.plan); lessons.set(world, all >= 0 && !done[all] ? [] : this.known);
    this.ui.ride(world.plan, { level: this.card(level), goals: goals.report(), taught: alone, trip: level.run ? this.endless : null }); this.audio.setScene('run'); this.time = 1; this.over = 0;
    this.endless.begin(); this.avalanche.begin(); this.earn.start(ride.state); this.gate = wait; if (!wait) this.off();
  }
  // Go. With friends that is when the three seconds are up, and nobody's lessons hold up the others.
  off() { this.gate = false; this.goals.start(this.ride.state); if (!this.together.n) this.lessons.start(); this.ride.start(); if (this.endless.gate) this.ride.respawn(this.endless.gate); }
  // ---- The wardrobe -------------------------------------------------------------------------------
  // The player in the snow in front of you, see mirror.js. It opens from the title, the briefing and the results and goes back there.
  fitting(row = null) {
    if (!['title', 'brief', 'results'].includes(this.state)) return;
    this.from = this.state; this.state = 'fitting'; this.eager = false; this.audio.setScene('title'); this.time = 1;
    this.ui.fitting({ look: this.settings.look, row, gear: this.settings.gear });
    if (this.ready) this.stand();
  }
  // Out in front, as soon as there is a mountain to stand on.
  stand() {
    const { mirror, world, view } = this; this.R = mirror.R; this.R.gear = this.settings.gear;
    if (mirror.world !== world) mirror.set(world, view.light.sun, view.cond.night ? null : (x, z) => view.terrain.sunAt(x, z)); else mirror.enter();
    this.fresh(); mirror.show(this.ui.trying || 'all');
  }
  leave() {
    if (this.state !== 'fitting') return;
    const back = this.from; this.earn.look((k) => this.ui.closet.saw(k)); this.wear(this.settings.look, false); // whatever was only being tried on comes off again
    if (back === 'title') this.title(); else if (back === 'brief') this.brief(); else { this.state = 'results'; this.fresh(); this.clip(); this.tell(); this.sized = false; this.audio.setScene('results'); }
  }
  // Has somebody just laid a finger on anything? What was held down all along does not count.
  touched(keys) { const busy = keys.jump || keys.boost || !!keys.back || keys.pressed.size > 0 || Math.abs(keys.steer) > 0.5 || Math.abs(keys.pitch) > 0.5, was = this.busy1; this.busy1 = busy; return busy && !was; }
  // The avalanche has put them down somewhere: look at that afresh. Whoever has ended the ride by then already has the board in front of them, and the shot that goes with it.
  settled() { this.fresh(); if (this.state === 'results') this.cinema.orbit(); this.particles.rubble(this.R, this.world); }
  // A hand up to whoever is around. They wave back.
  wave() { if (this.R.mode === 'crash') return; this.waving = 1.7; this.company.greeted(); this.bus.emit('wave', {}); }
  waved(R, dt) {
    const on = this.waving > 0; this.waving = Math.max(0, this.waving - dt);
    R.wave = on ? damp(R.wave, 1, 8, dt) : R.wave < 0.005 ? 0 : damp(R.wave, 0, 7, dt); R.look = on ? this.company.near(R, 45) || this.together.near(R, 45) : null; this.wary(R, dt);
  }
  // With an avalanche close behind them they look round at it now and then, when it is safe: not in a turn, not in the air, not right before a jump. And with the lens.
  wary(R, dt) {
    const { on, took, gap, d } = R.slide, riding = R.mode === 'ground' && !R.rest;
    if (took) { R.glance = 0; if (R.rest && on) { const p = R.look = this.after ||= [0, 0, 0]; p[0] = this.world.lineX(d); p[2] = -d; p[1] = this.world.heightAt(p[0], -d) + 6; } return; } // and they look after it
    const safe = on && gap < 48 && riding && R.speed > 5 && Math.abs(R.edge) < 0.35 && R.crouch < 0.05 && !R.brake && this.world.normalAt(R.pos[0], R.pos[2] - 7, this.ahead ||= [0, 1, 0])[2] < 0.05;
    this.nerve = safe ? (this.nerve ?? 2) - dt * (gap < 25 ? 1.6 : 1) : Math.max(this.nerve ?? 2, 0.6);
    if (this.nerve < 0) { this.nerve = 3.5 + 3 * Math.random(); this.peek = 0.85; this.over1 = Math.random() < 0.5 ? -1 : 1; }
    this.peek = R.edge > 0.6 || R.edge < -0.6 || !riding ? 0 : Math.max(0, (this.peek || 0) - dt);
    R.glance = this.peek > 0 || (this.chase.turned && riding) ? this.over1 || 1 : 0;
  }
  pause() { if (this.state !== 'run' || this.over) return; this.state = 'pause'; this.endless.note(); this.ui.pause(true); this.audio.setScene('pause'); this.bus.emit('pause', {}); }
  resume() { if (this.state !== 'pause') return; this.state = 'run'; this.ui.pause(false); this.audio.setScene('run'); this.bus.emit('resume', {}); }
  // Over the line. What it was worth is written down at once: the page may be closed before the board comes up, which waits for the cheering.
  // Once: whoever is put back on the line after running into something may cross it again.
  finished(r) { if (this.over) return; this.result = r; this.over = 0.01; this.banked = this.bank(); }
  // Write down what the run was worth. What the autopilot rides is worth nothing.
  bank() {
    const { result: r, level } = this; if (level.day) return this.tally(r); const best = this.best(), isNew = r.score > best;
    if (isNew && !this.bot) { this.entry().best = Math.max(this.entry().best, r.score); if (!level.seed) this.bests[this.seed] = r.score; }
    this.keep('levels'); this.keep('bests'); return { best, isNew };
  }
  // The same for the run of the day, which belongs to the day on which it left the gate. In numbers as they go to the board, or the two would not come to the same.
  tally(r) {
    const { level, settings, bot } = this; if (bot) return { best: this.best(), isNew: false };
    const { was, fresh } = this.book.finish({ n: level.day, score: Math.round(r.score), time: Math.round(r.time * 100) / 100, look: packLook(settings.look), gear: settings.gear, states: this.ghost.end(this.ride.state) }); return { best: was, isNew: fresh };
  }
  results() {
    const { result: r, level, goals, banked: { best, isNew, far, farther } } = this;
    this.state = 'results'; this.quiet();
    const photo = this.replay.best ? this.photograph() : null;
    this.fresh(); this.clip();
    const up = this.upNext = level.run ? null : this.nextUp(level), next = this.ui.brief ? up && { id: up.id, name: up.name } : Object.entries(MEDALS).map(([medal, score]) => ({ medal, score })).filter((m) => m.score > r.score).sort((a, b) => a.score - b.score)[0] || null;
    this.told = [r, { best, isNew, photo, next, level: this.card(level), goals: goals.report(), medal: goals.medal, won: this.earn.take(), ...(level.run && { far, farther, air: { bigAir: this.replay.best?.air } }) }]; this.was = this.settings.look; this.tell(); this.audio.setScene('results');
  }
  // What goes on behind the board. Whoever the avalanche has had sits in the snow and looks after it.
  clip() { if (this.avalanche.took) { this.R = this.ride.state; this.particles.rubble(this.R, this.world); this.cinema.orbit(); } else if (this.replay.best) { this.R = this.replay.rewind(); this.cinema.cover(this.replay); } else { if (!['finish', 'ready'].includes(this.ride.state.mode)) this.ride.halt(); this.R = this.ride.state; this.cinema.orbit(); } }
  tell() { this.retake(); if (this.level.day && !this.bot) this.told[1].day = this.book.result(); this.told[1].friends = this.together.board(); this.ui.results(...this.told); }
  // The picture on the results board is taken again if they have changed since.
  retake() {
    const [, all] = this.told; if (!all.photo || same(this.was, this.settings.look)) return false;
    all.photo = this.photograph(); this.was = this.settings.look; this.fresh(); this.clip(); return true;
  }
  // Develop a picture of the biggest air for the results board: ride up to the moment, then draw it once from where a
  // photographer would stand.
  photograph() {
    const { replay, view, rider, world, w, h } = this, { up, down } = replay.best, R = replay.rewind(), W = 960, H = 540;
    for (const end = up + (down - up) * 0.5; replay.pos < end;) { replay.play(1 / 60); rider.update(R, 1 / 60, world); }
    const cam = this.avalanche.took ? this.cinema.flight(R) : this.cinema.still(R, view.light.sun), keep = [view.focus, view.fade, view.motionBlur, view.blur];
    this.canvas.width = W; this.canvas.height = H; view.resize(W, H, 1);
    this.dip = 1; this.endless.air(R, 1); this.expose(R, 1); // set the exposure for where the jump was, not for where the run ended
    if (view.cond.night) { // night photographers bring a flash, and hold it well off to one side
      const [dx, , dz] = cam.dir, at = [cam.pos[0] - dz * 3.2, cam.pos[1] + 1.8, cam.pos[2] + dx * 3.2];
      view.lamp = { pos: at, dir: norm([R.pos[0] - at[0], R.pos[1] + 0.8 - at[1], R.pos[2] - at[2]]), power: 1.7 };
    }
    view.focus = 4.4; view.blur = 0.6; view.fade = 0; view.motionBlur = 0; view.trail = null; view.rider = R.pos; view.riderSpeed = 0; view.slide = R.slide;
    this.particles.reset(); view.frame(cam, 0);
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(this.canvas, 0, 0);
    [view.focus, view.fade, view.motionBlur, view.blur] = keep;
    this.canvas.width = w; this.canvas.height = h; this.sized = false;
    return c;
  }

  async action(name, value) {
    if (this.stopped) return; this.audio.unlock();
    if (this.busy && !this.raising && !['mute', 'volume', 'keys', ...RADIO, ...(this.together.on ? ['voice', 'ready', 'quit'] : [])].includes(name)) return; // the loading picture has no other buttons, but in a room the boards stay up, and whoever lets go of the one to talk with has let go of it
    if (this.together.act(name, value)) return;
    if (name === 'start' && this.busy) this.eager = true; // drop in as soon as the mountain stands
    else if (name === 'start' || name === 'restart') {
      await this.depart();
    }
    else if (name === 'resume') this.resume();
    else if (name === 'quit') { if (!this.endless.leave()) this.title(); } // a run without a finish ends here, and has a board too
    else if (name === 'level' || name === 'next') {
      const level = name === 'level' ? this.named(value) : this.upNext;
      if (!level) return;
      if (!level.seed && !this.query.has('seed')) this.reseed(); // a new mountain every time, as its board says. A link to one still leads there
      this.brief(level);
    }
    else if (name === 'reroll') {
      this.reseed(); this.query.delete('seed');
      if (this.ui.brief) return this.brief(levelOf(this.level.run ? this.level.id : 'free'));
      this.choose(this.level); this.audio.setScene('title'); this.state = 'boot';
      try { await this.climb(); this.title(); } catch (e) { if (this.dead) this.recover(); else this.fail(e); }
    } else if (name === 'condition') {
      const c = CONDITIONS.find((k) => k.id === value);
      if (c && c !== this.condition) { this.condition = c; this.recolour = c; this.settings.condition = c.id; this.query.delete('cond'); this.save(); if (this.level.run && this.state === 'brief') this.brief(); } // what they pick counts for more than what the link said
    } else if (name === 'taste') { // what an endless run goes through
      if (value !== this.settings.taste) { this.settings.taste = value; this.save(); if (this.state === 'brief') this.brief(); }
    } else if (name === 'wardrobe') this.fitting(value);
    else if (name === 'dressed') this.leave();
    else if (name === 'look') {
      if (this.state === 'results') this.earn.look((k) => this.told[1].won.some((p) => p.key === k));
      this.wear(value); if (this.state === 'results' && this.retake()) this.ui.reshoot(this.told[1].photo);
    }
    else if (name === 'try') this.wear(value || this.settings.look, false);
    else if (name === 'view') this.mirror.show(value);
    else if (name === 'act') this.mirror.act(value);
    else if (name === 'turn') this.mirror.turn(value);
    else if (name === 'gear') this.equip(value);
    else if (name === 'quality') {
      if (value === 'auto' && this.settings.quality !== 'auto') this.settings.auto = null; // chosen afresh: look at the device again
      this.settings.quality = value; this.save(); this.requality();
    }
    else if (name === 'keys') { this.settings.keys = value; this.save(); }
    else if (name === 'mute') { this.settings.muted = value; this.audio.setMuted(value); this.save(); }
    else if (name === 'volume') { Object.assign(this.settings, value); this.audio.setVolume({ music: value.music, sfx: value.effects }); this.save(); }
    else if (name === 'station') this.audio.tune(value);
    else if (name === 'song') this.audio.pick(value.song, value.station);
    else if (name === 'skip') this.audio.skip(value);
    else if (name === 'songs') { this.ui.dial.stock(this.audio.shelf.fill(value)); this.audio.tune('own'); if (!this.ui.dial.has) this.ui.dial.write('No songs in those files'); }
    else if (name === 'shuffle') { this.settings.shuffle = value; this.audio.mixed(value); this.save(); }
    else if (name === 'listen') this.audio.listen(value);
    else if (name === 'beside') this.book.choose(value); // on the board of the day: who comes along, and under what name one stands on it
    else if (name === 'sign') this.book.sign(value);
    else if (name === 'rename') this.book.rename();
  }

  // Board or skis, at any moment. In a paused run the picture stands still, so the rider is posed again where they are.
  equip(gear) {
    gear = this.settings.gear = onFoot(gear); this.save();
    for (const R of [this.ride?.state, this.demo?.state, this.mirror.R]) if (R) R.gear = gear;
    this.mirror.shoe();
    if (!this.loaded || this.busy) return; // while a mountain goes up nobody is drawn, and climb() reads the setting
    this.rider.mount(gear, true); this.tapped = this.rider.pose.taps || 0; this.signs.wear(gear); if (this.state === 'pause') this.rider.update(this.R, 0, this.world);
  }

  // ---- The radio ------------------------------------------------------------------------------------
  // The key for it, the pad or a thumb: 'station' or 'song'. At once and not with the next frame, for the same reason as the sound.
  radio(what) {
    const { ui, audio } = this; if (this.stopped) return;
    audio.unlock(); ui.sound('click'); if (what === 'song') audio.skip(1); else audio.tune(ui.dial.next());
  }
  // A song is on, or will be in a moment. What was on last is remembered, but for what the player brought along: that is gone with the page. And
  // the station is the one that somebody has asked for, also when there was no way to it today.
  playing({ station, song, asked }) {
    const { ui, audio, settings } = this;
    ui.dial.turn(station, song); if (station === 'own') ui.dial.write(audio.shelf.title); ui.dial.show(asked);
    Object.assign(settings, audio.tuner.memory, asked && station !== 'own' && { dial: station }); this.save();
  }

  // Too slow even at the lowest resolution, and allowed to do something about it.
  get heavy() { return this.gov.stuck > 3 && this.settings.quality === 'auto'; }
  // A different tier means different shaders and meshes, so the picture is rebuilt on a fresh canvas.
  async requality() {
    if (this.raising) { this.later = true; return; }
    if (this.wanted !== this.tier) await this.rebuild();
  }
  get wanted() { const { quality, auto } = this.settings; return quality === 'auto' ? auto || guessTier() : quality; }
  recanvas() {
    const old = this.canvas, fresh = old.cloneNode(false);
    this.lost?.abort(); gl?.getExtension('WEBGL_lose_context')?.loseContext();
    old.replaceWith(fresh); this.canvas = fresh; this.sized = false;
  }
  // It ends at the title, or in the briefing they were reading, and if they had asked to drop in, on the way down.
  async rebuild() {
    const { state, eager } = this, { on } = this.together;
    this.together.off(); this.busy = true; this.loop++; this.quiet(); this.state = 'boot'; this.audio.setScene('title'); // nobody is riding now, and nothing should sound as if
    this.recanvas();
    try { await this.boot(); } catch (e) { return this.fail(e); }
    if (state === 'brief' && this.state === 'title' && !on) { this.brief(); if (eager) { await this.watched(); if (this.state === 'brief' && !this.busy) this.drop(); } }
  }
  // Phones take the graphics away from pages in the background, and drivers restart. Once somebody is looking, build it all afresh
  // and go back to the menu. If it went before their eyes the picture may have been too much for it, so take a lighter one.
  async dropped() {
    if (this.stopped) return;
    this.away = document.hidden || performance.now() - (this.seen ?? -1e9) < 3000;
    if (this.busy) { this.dead = true; return; } // still loading: step() notices
    this.busy = true; await this.recover();
  }
  // It is never the end, only a lighter picture if it keeps happening. What does not come back at all ends in boot().
  async recover() {
    this.together.off(); await this.watched();
    const now = performance.now(), was = this.tier; this.losses = this.losses.filter((t) => now - t < WITHIN); this.losses.push(now);
    if (this.losses.length > OFTEN) { this.query.delete('q'); this.lighten('low'); } else if (!this.away) this.lighten();
    await this.rebuild();
    if (!this.dead && this.tier !== was) this.ui.note(`Graphics turned down to ${this.tier}`, 4000);
  }
  fail(e) {
    console.error(e); this.dead = this.stopped = true; this.together.stop(); this.audio.setMuted(true); // no music to a picture that stands still
    if (e.plain) return this.ui.error(e.message);
    this.ui.error(this.loaded ? 'Something broke and the game had to stop. Reload to start again.' : 'This device could not load the game. A current Chrome, Edge, Firefox or Safari with hardware acceleration on should do.', `${e.message || e}\n\n${e.stack || ''}`);
  }

  // ---- Frame --------------------------------------------------------------------------------------
  fit() {
    const { canvas } = this, dpr = Math.min(devicePixelRatio || 1, this.tier === 'low' ? 2 : 3), w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    const k = Math.min(dpr, Math.sqrt(8.3e6 / (w * h)));
    this.w = Math.max(2, Math.round(w * k)); this.h = Math.max(2, Math.round(h * k));
    if (canvas.width !== this.w || canvas.height !== this.h) { canvas.width = this.w; canvas.height = this.h; }
    const px = this.w * this.h, cap = Math.min(1, Math.sqrt(TIERS[this.tier].pixels / px));
    this.view.resize(this.w, this.h, cap * (this.fixedScale || this.gov.scale)); this.sized = true;
    this.cinema.aspect = this.chase.aspect = this.mirror.aspect = this.w / this.h;
  }

  // Time stretches a little at the top of a big jump and after a hard crash.
  pace(R, dt) {
    if (this.together.n && this.state === 'run') return this.time = 1; // friends share the seconds
    let want = 1;
    if (this.still.matches && this.state === 'run') want = 1;
    else if (this.state === 'run') {
      const a = R.air;
      if (R.mode === 'air' && a.big && a.t > 0.22 && a.eta > 0.42) want = a.grab || Math.abs(a.flipRate) + Math.abs(a.spinRate) > 2 ? 0.74 : 0.84;
      if (R.mode === 'crash' && R.t < 0.55 && !this.avalanche.took) want = 0.45;
      if (this.avalanche.looking) want = 0.35;
    } else if (this.state === 'results' && this.replay.best && !this.avalanche.took) want = R.mode === 'air' ? 0.42 : 0.8;
    const taught = this.state === 'run' && this.lessons.time < 1; // a lesson waits for the player: stop quickly, go on quickly
    if (taught) want = Math.min(want, this.lessons.time);
    this.time = damp(this.time, want, want < this.time ? (taught ? 14 : 7) : this.lessons.on ? 9 : 4.5, dt);
    return this.time;
  }

  frame(now) {
    const real = Math.max((now - this.last) / 1000, 0); this.last = now;
    if (this.busy || this.held) return;
    try {
      const dt = Math.min(real, 0.05), cam = this.advance(dt);
      if (!this.sized || !this.endless.hard && this.gov.update(real)) this.fit();
      this.gov.begin(); this.paint(cam); this.gov.end(); this.together.tell(); this.endless.work(real);
      this.ui.update(this.R, this.state === 'pause' ? 0 : dt);
      // Still too slow at the lowest resolution: step down a tier, but only behind the menu, never mid-run.
      if ((this.state === 'title' || this.state === 'brief') && this.heavy && this.lighten()) this.requality();
    } catch (e) { this.fail(e); }
  }

  // Move everything on by dt seconds and return the camera. Draws nothing to the screen.
  advance(dt, keys = this.input.poll()) {
    const { view, ui, audio } = this, on = (k) => keys.pressed.has(k);
    if (this.recolour) { // takes a moment, so black first and the work a frame later
      if (this.dip > 0.99) { view.setCondition(this.recolour); this.recolour = null; }
      this.dip = 1 + dt * 2.6;
    }
    if (this.state === 'run') {
      if (on('pause')) this.pause();
      if (on('camera')) this.chase.cycle();
      if (on('reset') && !this.over && this.R.mode !== 'ready' && !this.avalanche.took) this.ride.respawn(this.R.d, true);
      if (on('wave')) this.wave();
    }
    const again = keys.jump && !this.held0; this.held0 = keys.jump;
    if (this.over > 1.2 && this.state === 'run' && (again || on('confirm'))) this.over = 99; // seen it before
    const { avalanche } = this, taken = this.state === 'run' && avalanche.took, touched = this.touched(keys);
    if (this.state === 'run' && (again || on('confirm') || (taken && touched))) avalanche.skip(); // once it has them any key will do, but not one that was down before
    const live = this.state !== 'pause', auto = this.state === 'run' && this.bot; let R = this.R;
    if (auto) keys = this.pilot.control(R, dt * this.time);
    this.chase.broke = avalanche.looking; this.chase.turned = this.state === 'run' && !taken && (avalanche.looking || !!keys.back); if (taken) keys = STILL;
    if (this.gate && this.state === 'run') { const s = this.together.left(auto || again || keys.pitch > 0.5); ui.lobby.count(s); if (s <= 0) this.off(); }
    if (this.state === 'run' && !this.gate) { this.goals.update(R); this.lessons.update(R, keys, dt); }
    const t = this.moved = live ? dt * this.pace(R, dt) : 0;

    if (live) {
      if (this.state === 'title' || this.state === 'brief') {
        if (this.wait > 0) { if ((this.wait -= t) <= 0) this.demo.start(); else this.demo.idle?.(t); } else this.demo.step(this.pilot.control(R, t), t);
        if (R.mode === 'finish' ? R.t > 4 : this.world.plan.cloud?.below && R.d > this.world.plan.marks.finish - 90) this.attract();
      } else if (this.state === 'fitting') {
        if (this.R === this.mirror.R && this.mirror.row === 'trail' && (this.puff = (this.puff || 0) - dt) < 0) { this.puff = 2.2; this.demoBus.emit('land', { quality: 'clean', impact: 10, air: 2, height: 3 }); } // to see what flies
      } else if (this.state === 'results') {
        if (avalanche.took) avalanche.step(t);
        else if (this.replay.best && !this.replay.play(t, (name, e) => this.demoBus.emit(name, e))) { this.replay.rewind(); this.R = this.replay.R; this.fresh(); this.cinema.cover(this.replay); }
      } else {
        if (!this.gate) { this.ride.step(keys, t); if (this.level.day) this.ghost.take(this.ride.state); this.endless.step(); avalanche.step(avalanche.looking ? dt : t, t); }
        this.party.update(R, t); this.earn.update(R); this.waved(R, t);
        if (avalanche.took) { if (avalanche.done) this.results(); } else if (!this.over) this.replay.update(R, t); else if ((this.over += dt) > 3.6 && (this.party.over || this.over > 14)) { this.results(); }
      }
      this.rider.update(this.R, t, this.world);
      const { pose } = this.rider; if (pose.taps > this.tapped && this.state === 'run') this.bus.emit('plant', { side: pose.plant.side ? 1 : -1, hard: 1 - 0.8 * (this.R.powder || 0) }); // the tip of a ski pole
      this.tapped = pose.taps || 0;
      this.trails.update(this.R, t, this.world); this.signs.update(this.R, t);
      if (this.state !== 'fitting') for (const l of this.life) l.step?.(t, this.R, this); else this.others.step(t, this.R, this);
    }

    R = this.R;
    let cam;
    this.chase.calm = this.mirror.calm = this.still.matches; view.motionBlur = this.still.matches ? 0 : Math.min(1, 1 / 120 / Math.max(dt, 1e-3)); // the shutter is open for 1/120 s at any frame rate
    this.chase.real = live ? dt : 0; // whoever looks round does so on their own clock
    if (this.state === 'run' || this.state === 'pause') cam = this.chase.update(R, t);
    else if (this.state === 'fitting' && R === this.mirror.R) { this.mirror.frame = this.ui.opening; cam = this.mirror.update(t); }
    else {
      this.cinema.frame = this.ui.opening; // put the rider in the space the menu leaves free
      cam = this.cinema.update(R, t);
    }
    const menu = this.state === 'title' || this.state === 'brief';
    view.focus = this.state === 'fitting' ? this.mirror.dist : this.state === 'results' || (menu && this.cinema.kind !== 'drone') ? this.cinema.dist : 0;
    view.blur = this.state === 'results' ? 0.7 : this.cinema.kind === 'gate' ? 0.3 : 0.5;
    this.endless.air(R, dt); this.expose(R, dt);
    this.dip = Math.max(0, (this.dip || 0) - dt * 2.6); view.fade = Math.max(film.on ? 0 : smooth(0, 1, this.dip), this.state === 'run' ? avalanche.dark : 0);
    this.particles.calm = this.wall.calm = this.still.matches; audio.snow = live ? this.particles.heard : null; audio.white = view.white; audio.back = this.chase.rear.k;
    if (live) this.particles.update(R, t, this.world, view);
    audio.update(R, dt);
    return this.cam = cam;
  }

  paint(cam) {
    const { view, R } = this;
    view.rider = R.pos; view.riderSpeed = R.speed; view.slide = R.slide; view.trail = this.trails.trail;
    view.frame(cam, this.moved);
  }

  // The eye adjusts: open up in shade and on flat ground at low sun, close down on slopes that face the light.
  expose(R, dt) {
    const { view } = this, L = view.light, s = L.sun, lum = (c) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
    const sun = lum(L.sunCol) * (1 - view.white), lit = Math.max(dot(R.n, s), 0) * sun * view.terrain.sunAt(R.pos[0], R.pos[2]) + lum(L.skyE), ref = 0.46 * sun + lum(L.skyE);
    const want = clamp(Math.pow(ref / Math.max(lit, 1e-4), 0.42), 0.88, 1.5);
    view.adapt = this.dip > 0.95 ? want : damp(view.adapt, want, 1.1, dt); if (film.on) this.dip = 0; // the loading picture fades into it, and not into black
    const posing = this.state === 'fitting'; this.props.power = posing ? 0.3 : 1; // the floodlights of the park would drown the colours
    if (view.cond.night && posing) view.lamp = this.mirror.lamp;
    else if (view.cond.night) {
      const v = R.speed > 1 ? R.vel : [0, -0.2, -1], h = Math.hypot(v[0], v[2]) || 1, k = this.lampDir ||= [0, -0.3, -1];
      for (let i = 0; i < 3; i++) k[i] = damp(k[i], i === 1 ? clamp(v[1] / h, -0.7, 0.2) - 0.16 : v[i] / h, 5, dt);
      const { lamps, superpipe, marks } = this.world.plan, power = superpipe ? 0.8 : lamps ? 1.4 : lerp(5.2, 2.2, smooth(marks.park - 60, marks.park + 10, R.d)); // floodlit from there on: with both, the snow burns white
      view.lamp = { pos: [R.pos[0] + R.n[0] * 1.55, R.pos[1] + R.n[1] * 1.55, R.pos[2] + R.n[2] * 1.55], dir: norm(k), power: lerp(power, 3.5, view.white) * view.cond.night }; // in a cloud the same on every mountain, or it would jump from one to the next
    } else view.lamp = null;
  }
}
