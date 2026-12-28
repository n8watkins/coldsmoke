// Rides the real game without waiting for the screen: step at 60 Hz, paint only the moments asked for.
//   dev/play.html?dev&seed=7&film=run:120,400,900       course distances, ridden by the autopilot
//   dev/play.html?dev&film=time:1,2,3                   seconds since the start
//   dev/play.html?dev&film=event:takeoff+0.5,trick+0    moments after events, in order; a leading number skips: 3takeoff+0.5
//   dev/play.html?dev&film=carve:40,900,2900           hard turns at each of these distances, three pictures of each; &v=24 how fast
//   dev/play.html?dev&film=meet:ahead,pass,air,rest     when others are close by, see MEET; &most=9 pictures, &cast=2 another company
//   dev/play.html?dev&film=title:1,5   or   results:1   the other two screens;   photo:   the results photo alone
//   (what a bear is up to counts as an event: roar, chase, growl, away, caught, sniff)
//   &stats counts draws and triangles per module
//   &keys=back:0-3,jump:5-5.4   somebody with a script, see keys.js, instead of the autopilot   &sit=sit starts them at rest
//   &look=L17hi0000003225   in these clothes, see packLook in looks.js
//   &names puts names over their heads, as people elsewhere have
//   &gear=ski on skis
//   &pace=17 a calm rider, who meets the others for longer
//   ?level=avalanche&seed=1&film=event:slab0.5,=2,buried0.3,dugout1   an avalanche breaking loose, and getting them; &gap=25 holds it that many metres behind them,
//   &back looks over the shoulder, &stand has the rider stop once it has broken loose, &seen leaves out the look at that
//   &from=1200 start there   &cols=3&fw=640&fh=360   &prof adds up where the time goes
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { script } from './keys.js';
import { clamp } from '../js/math.js';
const Q = new URLSearchParams(location.search), num = (k, d) => (Q.has(k) ? +Q.get(k) : d);
const H = 1 / 60, WARM = num('warm', 3.5); // seconds of tracks and spray to draw before each picture

// meet: the moments when the others are worth a picture. What each word stands for, given how far ahead of the player and how far to the side they are.
const MEET = {
  ahead: (m, gap, side) => m.act === 'ride' && m.R.mode === 'ground' && gap > 7 && gap < 14 && side < 7,
  beside: (m, gap, side) => m.act === 'ride' && m.R.mode === 'ground' && gap > 0 && gap < 5 && side < 0.6 * (gap + 6),
  pass: (m, gap, side) => m.role === 'pass' && gap > 3 && gap < 14 && side < 0.6 * (gap + 5),
  air: (m, gap, side) => m.R.mode === 'air' && m.R.height > 1.5 && gap > 6 && gap < 45 && side < 0.5 * gap,
  rest: (m, gap, side) => m.act === 'wait' && m.role !== 'up' && gap > 6 && gap < 11 && side < 0.7 * gap,
  fall: (m, gap, side) => m.R.mode === 'crash' && gap > 6 && gap < 40 && side < 0.5 * gap,
  cheer: (m, gap, side) => m.R.cheer > 0.8 && gap > 4 && gap < 30 && side < 0.7 * gap,
  far: (m, gap, side) => gap > 70 && gap < 110 && side < 0.4 * gap,
};
function meetings(game, asks) {
  const last = {}; let n = 0;
  return (time, at) => { for (const m of game.company.mates) for (const a of asks) if (m.person.shown && n < num('most', 6) && !(time - (last[a] ?? -99) < 9) && MEET[a](m, m.R.d - game.R.d, Math.abs(m.R.pos[0] - game.R.pos[0]))) { last[a] = time; at.push(time); n++; } };
}

export async function film(game) {
  game.held = true; if (Q.has('look')) game.wear(Q.get('look'));
  const { canvas, world } = game, w = num('fw', 640), h = num('fh', 360), cols = num('cols', 3);
  canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
  game.fixedScale = num('scale', 1); game.fit();
  const [kind, list] = Q.get('film').split(':'), asks = list.split(','), cells = [], log = [], cost = {};
  const none = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() };
  const watch = (o, k, name) => { const f = o[k].bind(o); o[k] = (...a) => { const t = performance.now(), r = f(...a), c = (cost[name] ??= { ms: 0, n: 0, max: 0 }), d = performance.now() - t; c.ms += d; c.n++; if (d > c.max) c.max = d; return r; }; };
  let cam, time = 0, draw = true, events = [];
  const trails = game.trails.update.bind(game.trails), parts = game.particles.update.bind(game.particles);
  game.trails.update = (...a) => { if (draw) trails(...a); }; game.particles.update = (...a) => { if (draw) parts(...a); };
  let keys = null;
  if (game.others) for (const [o, k] of [[game.trails, 'others'], [game.particles, 'also']]) { const f = o[k].bind(o); o[k] = (...a) => { if (draw) f(...a); }; }
  const go = () => { cam = game.advance(H, keys ? keys(time, H) : none); time += H; };
  if (Q.has('gap')) { const { avalanche: a } = game, step = a.step.bind(a); a.step = (dt) => { step(dt); const { state: R } = game.ride, S = R.slide; if (S.on && !S.took) { S.gap = num('gap'); S.d = R.d - S.gap; S.arms = clamp((62 - S.gap) / 42, 0, 1); S.big = 1; } }; }
  if (Q.has('back')) Object.defineProperty(game.chase, 'turned', { get: () => game.state === 'run' && !game.avalanche.took, set() {} });
  if (Q.has('stand')) game.bus.on('slab', () => { game.bot = false; keys = () => ({ ...none, pitch: -1 }); });
  const bear = () => { let b = null; for (const o of game.bears?.list || []) if (o.live && (!b || o.dist < b.dist)) b = o; return b ? `  bear ${b.dist.toFixed(0)} m ${b.act}` : ''; };
  const take = (label) => {
    if (!game.sized) game.fit();
    game.paint(cam); for (let i = 0; i < 14; i++) game.particles.prepare(game.view, H); // the light in the clouds follows them over a few pictures, and here there is only this one
    go(); game.paint(cam); // two in a row, so motion blur sees one frame of movement
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    x.drawImage(canvas, 0, 0, w, h);
    const R = game.R; x.font = '12px sans-serif'; x.fillStyle = '#000'; x.fillRect(0, h - 17, w, 17); x.fillStyle = '#fff';
    x.fillText(`${label}  d ${R.d.toFixed(0)}  ${R.mode}  ${(R.speed * 3.6).toFixed(0)} km/h  h ${R.height.toFixed(1)}  spin ${(R.air.spin * 57.3).toFixed(0)}  flip ${(R.air.flip * 57.3).toFixed(0)}  ${R.air.grab ? R.air.grab.name : ''}  t ${time.toFixed(1)}${bear()}${kind === 'meet' ? game.company.mates.filter((m) => m.person.shown && Math.abs(m.R.d - R.d) < 120).map((m) => `  ${m.c.id} ${(m.R.d - R.d).toFixed(0)}/${(m.R.pos[0] - R.pos[0]).toFixed(0)}`).join('') : ''}`, 5, h - 5);
    cells.push(c); if (Q.has("stats")) log.unshift(`-- ${label} at d ${R.d.toFixed(0)}\n${counted()}`);
  };
  game.bus.on('*', (name, d) => { if (name === 'bear') { if (d.what === 'paw') return; name = d.what; } if (!['ui', 'combo'].includes(name)) events.push({ name, at: time, d, dist: game.R.d }); });
  // The same rider with the same dice every time.
  const begin = () => {
    game.ride = new Physics(world, game.bus); game.pilot = new Autopilot(world, { seed: num('bot', 1), ...(Q.has('pace') ? { pace: num('pace', 17), swing: [3, 60], tricks: false } : {}) }); game.bot = true; if (game.company) { game.company.setWorld(world, game.level); game.company.turn = num('cast', 0); if (Q.has('names')) for (const m of game.company.mates) m.person.call(m.c.id); } game.drop(); // the same company, too
    if (Q.has('from')) game.ride.respawn(num('from', 0));
    if (Q.has('keys')) { keys = script(Q.get('keys')); game.bot = false; }
    if (Q.has('sit')) game.ride.sit(Q.get('sit'));
    if (game.avalanche) game.avalanche.seen = Q.has('seen'); // the look back when it breaks: both rides are to have it, or neither
    time = 0; events = []; if (Q.has('stand')) keys = null; if (game.bears?.list.length) console.log('bears at ' + game.bears.list.map((b) => `${-b.spot.z | 0} ${b.temper}`).join(', '));
    if (Q.has('prof')) for (const [o, k, n] of [[game.pilot, 'control', 'autopilot'], [game.ride, 'step', 'physics']]) watch(o, k, n);
  };
  if (Q.has('prof')) for (const [o, k, n] of [[game.rider, 'update', 'rider'], [game.company, 'step', 'company'], [game.company, 'setWorld', 'company, once a level'], [game.others, 'step', 'others'], [game.bears, 'step', 'bears'], [game.trails, 'update', 'trails'], [game.particles, 'update', 'particles'], [game.chase, 'update', 'camera'], [game, 'paint', 'paint']]) watch(o, k, n);
  // &gpu waits for the GPU after each module and says what it cost.
  if (Q.has('gpu')) {
    const { gl } = await import('../js/gl.js'), px = new Uint8Array(4), sync = () => { const f = gl.getParameter(gl.FRAMEBUFFER_BINDING), r = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, f); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, r); };
    const timed = (o, k, name) => { if (!o || !o[k]) return; const f = o[k].bind(o); o[k] = (...a) => { sync(); const t = performance.now(), r = f(...a); sync(); const n = name + (a[0] && a[0].shadow !== undefined ? ' shadow' + a[0].shadow : ''), c = (cost[n] ??= { ms: 0, n: 0, max: 0 }), d = performance.now() - t; c.ms += d; c.n++; if (d > c.max) c.max = d; return r; }; };
    const v = game.view; for (const [o, k, n] of [[game.rider, 'draw', 'draw rider'], [game.bears, 'draw', 'draw bears'], [game.forest, 'draw', 'draw forest'], [game.props, 'draw', 'draw props'], [game.particles, 'draw', 'draw particles'], [game.particles, 'prepare', 'prepare particles'], [game.wall, 'draw', 'draw avalanche'], [game.wall, 'prepare', 'prepare avalanche'], [game.forest, 'prepare', 'prepare forest'], [v.terrain, 'draw', 'draw terrain'], [v.atmos, 'draw', 'draw sky'], [v.post, 'air', 'post air'], [v.post, 'present', 'post present'], [game.trails, 'update', 'gpu trails'], [game, 'paint', 'whole frame']]) timed(o, k, n);
  }
  // &stats counts what each module asks of the GPU in one frame: a cost that does not depend on this machine.
  const tally = {};
  if (Q.has('stats')) {
    const { gl } = await import('../js/gl.js'); let who = 'other', on = false;
    const tris = (mode, n) => (mode === gl.TRIANGLES ? n / 3 : mode === gl.TRIANGLE_STRIP ? n - 2 : 0);
    const count = (k, f) => { const was = gl[k].bind(gl); gl[k] = (...a) => { if (on) { const c = (tally[who] ??= { draws: 0, tris: 0, up: 0 }); f(c, a); } return was(...a); }; };
    count('drawArrays', (c, a) => { c.draws++; c.tris += tris(a[0], a[2]); }); count('drawElements', (c, a) => { c.draws++; c.tris += tris(a[0], a[1]); });
    count('drawArraysInstanced', (c, a) => { c.draws++; c.tris += tris(a[0], a[2]) * a[3]; }); count('drawElementsInstanced', (c, a) => { c.draws++; c.tris += tris(a[0], a[1]) * a[4]; });
    count('bufferSubData', (c, a) => { c.up += (a[4] || a[2].length) * a[2].BYTES_PER_ELEMENT; });
    const v = game.view, tag = (o, k, name) => { const f = o[k].bind(o); o[k] = (...a) => { const w = who; who = name + (a[0] && a[0].shadow !== undefined ? ' shadow ' + a[0].shadow : ''); const r = f(...a); who = w; return r; }; };
    for (const [o, n] of [[game.rider, 'rider'], [game.others, 'others'], [game.bears, 'bears'], [game.forest, 'forest'], [game.props, 'props'], [game.particles, 'particles'], [game.wall, 'avalanche'], [v.terrain, 'terrain'], [v.atmos, 'sky']]) { tag(o, 'draw', n); if (o.prepare) tag(o, 'prepare', n); }
    const paint = game.paint.bind(game); game.paint = (c) => { for (const k in tally) delete tally[k]; on = true; paint(c); on = false; };
  }
  const counted = () => Object.entries(tally).map(([n, c]) => `${n}: ${c.draws} draws, ${(c.tris / 1000).toFixed(1)}k triangles, ${(c.up / 1024).toFixed(0)} KB sent`).join('\n') + `\nall: ${Object.values(tally).reduce((a, c) => a + c.draws, 0)} draws, ${(Object.values(tally).reduce((a, c) => a + c.tris, 0) / 1000).toFixed(0)}k triangles`;
  const over = () => time > 260 || game.state !== 'run';

  // Tracks and spray are only worth drawing shortly before a picture.
  const ride = (t) => { while (time < t) { draw = time > t - WARM; if (draw && time - H <= t - WARM) game.trails.reset(); go(); } };
  if (kind === 'title') for (const t of asks.map(Number)) { ride(t); take('title ' + game.cinema.kind); }
  else if (kind === 'carve') { // the turns a player makes who wants to see snow fly: left and right, as hard as it goes
    begin(); game.bot = false; let from = 0; const S = { ...none }; keys = (t) => { S.steer = clamp(Math.sin((t - from) * num('swing', 3.1)) * 4, -1, 1) * num('hard', 0.8); return S; }; draw = true;
    for (const d of asks.map(Number)) {
      game.trails.reset(); game.particles.reset(); game.ride.respawn(d); from = time; const R = game.R, v = num('v', 24);
      const push = () => { const V = game.ride.v, s = Math.hypot(...V) || 1; if (R.mode === 'ground' && s < v) for (let i = 0; i < 3; i++) V[i] *= v / s; }; // held at that speed, whatever the turns cost
      for (const t of [1.35, 1.9, 2.45]) { while (time < from + t && !over()) { push(); go(); } take('carve ' + t); }
    }
  } else {
    // First ride: nothing drawn, just find out when things happen.
    draw = false; begin();
    const at = kind === 'time' ? asks.map(Number) : [], ds = kind === 'run' ? asks.map(Number) : [];
    const spot = kind === 'meet' ? meetings(game, asks) : null;
    while (!over() && !(ds.length && at.length === ds.length)) { go(); spot?.(time, at); while (at.length < ds.length && game.R.d >= ds[at.length]) at.push(time); }
    const seen = events; let k = 0, last = null;
    if (kind === 'event') for (const a of asks) {
      if (a[0] === '=') { if (last !== null) at.push(last + +a.slice(1)); continue; } // the same one once more, that many seconds later
      const [, n, name, wait] = a.match(/^(\d*)([a-zA-Z]+)(?:\+?(-?[\d.]+))?$/); let left = +(n || 1); last = null;
      for (; k < seen.length; k++) if (seen[k].name === name && --left === 0) { at.push((last = seen[k++].at) + +(wait || 0)); break; }
    }
    if (kind === 'results') at.push(...asks.map((t) => time + +t));
    // photo:0.5 develops the picture of the run's biggest air, as the results screen would, and shows it large
    if (kind === 'photo') { const c = game.photograph(); c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain'; document.body.replaceChildren(c); window.__log = `air ${game.replay.best.air.toFixed(2)} s`; window.__ready = true; return; }
    log.push(...seen.filter((e) => e.name !== 'near').map((e) => `${e.at.toFixed(2)} s  d ${e.dist.toFixed(0)}  ${e.name} ${JSON.stringify(e.d, (q, v) => (typeof v === 'number' ? +v.toFixed(2) : v)).slice(0, 150)}`));
    log.push(`near misses: ${seen.filter((e) => e.name === 'near').length}`);
    // Second ride: the same again, stopping for pictures.
    begin(); at.sort((a, b) => a - b);
    for (const t of at) { ride(t); take(kind); }
  }
  const out = document.createElement('canvas'), rows = Math.ceil(cells.length / cols);
  out.width = cols * w; out.height = rows * h; cells.forEach((c, i) => out.getContext('2d').drawImage(c, (i % cols) * w, ((i / cols) | 0) * h));
  if (!Q.has('keep')) { document.body.replaceChildren(out); out.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;object-fit:contain;background:#000'; }
  if (Q.has('prof') || Q.has('gpu')) log.unshift(Object.entries(cost).map(([n, c]) => `${n}: ${c.n} calls, ${(c.ms / c.n).toFixed(3)} ms each, ${c.max.toFixed(1)} worst`).join('\n'));
  window.__log = log.slice(0, num('log', 60)).join('\n');
  window.__ready = true;
}
