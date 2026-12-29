// The show behind the loading boards: takes a canvas, gets the scene up, dresses the rider and keeps the film running. On a thread of its own
// where the browser has that, because the page is busy building a mountain; the same class runs on the page itself where it has not.
import { add } from './math.js';
import { Ride, START, TAKES, plan, hidden, aim, find, lens } from './opening-ride.js';
import { Scene, LIKE } from './opening-scene.js';
import { Figure } from './opening-figure.js';

// The clothes and the body of the game itself. (Asked for here and not at the top, so that dev pages and tests can do without. The page fetches them all at once.)
async function tailor(look, ski, breathe) {
  const [{ Rider, paintArt }, { dress, apart, READY }, { Pose, BONES }, { SkiPose, SKI_BONES }, { HIDE, DRAPE }, { SKI_VS }] = await Promise.all(['rider', 'looks', 'pose', 'skipose', 'clothes', 'skis'].map((f) => import(`./${f}.js`)));
  const outfit = dress(look), { head, back, cut } = outfit, maker = Object.assign(Object.create(Rider.prototype), { low: true, ski: {}, upload: (b) => b, setOutfit() {} }); // it makes the arrays, somebody else has the context
  await maker.build(breathe); const meshes = [ski ? maker.skier().mesh : maker.mesh]; for (const name of [head !== 'helmet' && head, !['pack', 'none'].includes(back) && back, cut === 7 && 'tail']) if (name) meshes.push(maker.extra(name));
  const deck = (o, w) => { const c = globalThis.document ? Object.assign(document.createElement('canvas'), { width: w, height: w / 2 }) : new OffscreenCanvas(w, w / 2); c.getContext('2d', { willReadFrequently: true }); paintArt(c, o, ski); return c; }, art = deck(outfit, 1024);
  const unlike = (o) => apart(o.main, outfit.main) + 0.6 * apart(o.second, outfit.second) + 0.6 * apart(o.pant, outfit.pant), other = READY.map((r) => dress(r.look)).reduce((a, b) => (unlike(b) > unlike(a) ? b : a)); // the friend: whichever of the finished outfits looks least like ours
  const pose = ski ? new SkiPose() : new Pose(); pose.wear(DRAPE[back]); return { pose, meshes, outfit, art, bones: (ski ? SKI_BONES : BONES).length, ski: ski && SKI_VS.replaceAll('uSki', 'uBend'), hide: HIDE[head] | HIDE[back], tint: outfit.trail, mate: { outfit: other, art: deck(other, 512) } };
}

// Lets a picture through, but only after so many milliseconds of work: to stop more often would have them wait for somebody to appear.
const breather = (ms) => { let last = performance.now(); return async () => { if (performance.now() - last < ms) return; await new Promise((go) => setTimeout(go)); last = performance.now(); }; };

export class Show {
  // still: nobody wants anything to move. size: { w, h, ratio, at } of the page, see Film.size.
  constructor(canvas, { look, gear, still = false, size }) {
    this.scene = new Scene(canvas); this.scene.day = 0; this.ride = new Ride({ gear }); this.still = still; this.there = 0; this.scale = 1; this.took = []; this.size(size);
    this.ready = tailor(look, gear === 'ski', breather(40)).then((kit) => { if (this.over) return; this.scene.dress(kit); this.ride.pose = kit.pose; this.there = 1; }); // whoever gets a body stands at START, the moment the drawing in index.html shows
  }
  // How far the mountain is, 0 to 1: the light goes from the blue hour, in which the drawing is, to the morning with it, and takes its time.
  light(p) { if (!this.still && p !== undefined) this.dawn = p; }
  size({ w, h, ratio, at }) { this.page = { w, h, ratio, at }; if (this.still && this.there) this.paint(); }
  // By the clock of the page, in steps of a sixtieth at most. Whoever was held up goes on from where they were.
  move(dt) {
    const { ride, took } = this;
    if (dt > 0.004 && dt < 0.25) { took.push(dt); if (took.length === 16) { if (took.sort((a, b) => a - b)[8] > 0.024) this.scale = Math.max(0.42, this.scale * 0.82); took.length = 0; } } // too much for this machine: fewer pixels
    if (this.dawn !== undefined) this.scene.day += (this.dawn - this.scene.day) * (1 - Math.exp(-1.2 * dt)); for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 60) ride.step(Math.min(left, 1 / 60));
  }
  paint() { const { w, h, ratio, at } = this.page, k = Math.min(Math.min(ratio, 2) * this.scale, Math.sqrt(2.4e6 / (w * h))); this.scene.paint(this.ride, Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), { at, there: this.there }); }
  // A picture counts when the graphics card has done it, not when it has been asked for, and no more than two are ever on their way. So whoever is late knows
  // it, although nothing here ever stands still: the first has PATIENCE ms, every other one LATE. onup: the first is there. onlate: too late, see Film.away.
  run(frame = globalThis.requestAnimationFrame || ((f) => setTimeout(() => f(performance.now()), 16))) {
    const { gl } = this.scene, sent = []; let last = 0, hold = 0, done = performance.now(), up = false;
    const step = (now) => {
      if (this.over) return; if (gl.isContextLost()) return this.onlost?.();
      while (sent.length && gl.getSyncParameter(sent[0], gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(sent.shift()); done = performance.now(); if (!up) { up = true; this.onup?.(); hold = now + 160; if (this.still) return clearInterval(this.watch); } } // it holds its breath until it is seen: the drawing shows this very moment
      if (sent.length < (up && !this.still ? 2 : 1)) { if (up && now > hold) this.move(last ? (now - last) / 1000 : 0); last = now; this.paint(); sent.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl.flush(); }
      frame(step);
    };
    this.watch = setInterval(() => { if (this.away) done = performance.now(); else if (performance.now() - done > (up ? LATE : PATIENCE)) { clearInterval(this.watch); this.onlate?.(); } }, 100);
    this.ready.then(() => { done = performance.now(); frame(step); }, () => {});
  }
  end() { this.over = true; clearInterval(this.watch); this.scene.free(); }
}
const LATE = 600, PATIENCE = 4000;

// The same ride as a flip book, for where nothing can be painted while the mountain is built: no graphics card, or no second thread that may use one.
// A camera on a tripod takes them coming down past it and turns after them, a few times from another place. Each take is one picture of the slope, wider than the page, and a sheet of small
// ones for each of them; the page moves those about by animations that the browser goes on with whatever else it has to do (see Film.reel).
// The slopes come from the graphics driver, which is as good as nothing here, but it is only a picture each; they are painted right here (opening-figure.js).
const CELL = 232, ACROSS = 8, RATE = 15, HOURS = [0.35, 0.7, 1]; // pixels, cells in a row of the sheet, cells a second, and the light of each take: the drawing before them is in the blue hour
export async function reel(canvas, { look, gear, still, size: { w, h, ratio, at } }, tell, over = () => false) {
  const scene = new Scene(canvas, !still), ride = new Ride({ gear }), tall = w / h, sharp = (across, up, most) => { const k = Math.min(ratio, 2, Math.sqrt(most / (across * up * w * h))); return [Math.round(across * w * k), Math.round(up * h * k)]; };
  // The slopes are asked for before anything else, and fetched last: the game is about to give the graphics card work for seconds, and theirs would have to wait behind it. They have the tracks of those who came before.
  const plans = still ? [] : TAKES.map((t) => plan(t, tall, at, RATE)), slopes = plans.map(({ lens: view, at, size }, take) => { const [W, H] = sharp(...size, 0.65e6); ride.at(TAKES[take].to + 14); scene.day = HOURS[take]; scene.paint(ride, W, H, { at, there: 0, view }); return fetched(scene.gl, W, H); });
  const kit = await tailor(look, gear === 'ski', breather(24)); if (over()) return scene.free(); ride.pose = kit.pose;
  if (still) { const [W, H] = sharp(1, 1, 0.5e6); scene.day = 0; scene.dress(kit); scene.paint(ride, W, H, { at }); const slope = await fetched(scene.gl, W, H)(over); if (slope) tell({ slope, take: 0 }); return scene.free(); }
  // Then they alone, in their own clothes, painted once and large: it takes the place of the one in the drawing, which is the same moment from the same place.
  const to = aim(lens(START), tall, at), box = find(ride.pose.origin, to, tall), cell = Math.min(512, Math.round(box[2] * sharp(1, 1, 0.5e6)[1] * 0.5) * 2), one = new Uint8ClampedArray(cell * cell * 4); const large = new Figure(kit, cell); large.light(0); large.draw(ride, to, box, tall, one, 1, 0, ride.flakes); tell({ face: await bitmap(one, cell), box });
  const figures = [new Figure(kit, CELL), new Figure({ ...kit, meshes: kit.meshes.slice(0, 1), hide: 0, ...kit.mate }, CELL)];
  for (const [take, { from }] of TAKES.entries()) {
    for (let i = 0; take && i < 20; i++) { await new Promise((go) => setTimeout(go, 100)); if (over()) return scene.free(); } // the one before goes on for longer than that, and so early every core has shaders to compile
    const { spots, size, pan, ...view } = plans[take], eye = aim(view.lens, view.tall, view.at), rest = breather(24), both = [ride, ride.mate].map((who, i) => ({ who, figure: figures[i], boxes: [], sheet: new Uint8ClampedArray(ACROSS * CELL * Math.ceil(spots.length / ACROSS) * CELL * 4) })); ride.at(from - 10); for (const f of figures) f.light(HOURS[take]);
    for (const s of spots) {
      for (const _ of ride.to(s)) await rest();
      for (const { who, figure, boxes, sheet } of both) {
        const box = find(who.pose.origin, eye, view.tall, true), n = boxes.push(box) - 1;
        if (who === ride || !hidden(eye.eye, add(who.pose.origin, [0, 0.9, 0]), scene.trees)) figure.draw(who, eye, box, view.tall, sheet, ACROSS, n, ride.flakes); await rest(); if (over()) return scene.free();
      }
    }
    const slope = await slopes[take](over); if (!slope) return scene.free(); tell({ slope, take, size, pan });
    for (const { who, boxes, sheet } of both) tell({ sheet: await bitmap(sheet, ACROSS * CELL), take, boxes, mate: who !== ride, grid: [CELL, ACROSS, RATE] });
  }
  scene.free();
}
// Points as a picture to hand over. By way of a canvas, because Firefox takes over half-transparent ones as if they were not, and then shadows shine and powder glows.
function bitmap(px, w) {
  const it = new ImageData(px, w); if (!globalThis.OffscreenCanvas) return createImageBitmap(it);
  const c = new OffscreenCanvas(w, it.height); c.getContext('2d').putImageData(it, 0, 0); return c.transferToImageBitmap();
}
// The picture that has just been painted, for later. To take it from the canvas makes the graphics card finish everything it has been given, by the game too, and the whole
// page waits with it. So it goes to a buffer, and whoever wants it looks now and then whether it is there.
function fetched(gl, w, h) {
  const T = gl.PIXEL_PACK_BUFFER, buf = gl.createBuffer(); gl.bindBuffer(T, buf); gl.bufferData(T, w * h * 4, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(T, null);
  const there = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  return async (over) => {
    while (gl.getSyncParameter(there, gl.SYNC_STATUS) !== gl.SIGNALED) { if (over() || gl.isContextLost()) return null; await new Promise((go) => setTimeout(go, 16)); }
    const up = new Uint8Array(w * h * 4), px = new Uint8ClampedArray(w * h * 4); gl.bindBuffer(T, buf); gl.getBufferSubData(T, 0, up); gl.bindBuffer(T, null); gl.deleteBuffer(buf); gl.deleteSync(there);
    for (let y = 0; y < h; y++) px.set(up.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4); return createImageBitmap(new ImageData(px, w)); // a graphics card counts from the bottom
  };
}
// No graphics card at all, only a program that acts as one, on the same processor that builds the mountain.
const slow = (gl) => { const card = gl?.getExtension('WEBGL_debug_renderer_info'); return !!card && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(card.UNMASKED_RENDERER_WEBGL)); };

// On its own thread: first comes the canvas, later at most another size of the page, or that nobody looks. If anything goes wrong the page hears of it and
// does it itself. ride: 'live' or 'book' for whoever wants to see just that; the page asks for the book too where the live one has stood still before.
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  const failed = (e) => { postMessage({ failed: String(e?.stack || e) }); }, tell = (news) => postMessage(news, [news.face || news.slope || news.sheet]);
  const hear = ({ data: { canvas, size, away, light, ...how } }) => {
    const { show } = globalThis;
    try {
      if (light !== undefined) { globalThis.light = light; show?.light(light); }
      if (away !== undefined) { globalThis.away = away; if (show) show.away = away; }
      if (!canvas) { if (size) { globalThis.page = size; show?.size(size); } return; }
      const book = (canvas = new OffscreenCanvas(2, 2)) => reel(canvas, { ...how, size: globalThis.page }, tell).catch(failed); globalThis.page = size;
      if (how.ride === 'book') return book();
      const probe = new OffscreenCanvas(2, 2), gl = probe.getContext('webgl2', LIKE), poor = slow(gl); if (poor && how.ride !== 'live') { postMessage({ slow: true }); return book(probe); } gl?.getExtension('WEBGL_lose_context')?.loseContext();
      const live = globalThis.show = new Show(canvas, { ...how, size }); live.away = globalThis.away; live.light(globalThis.light); live.ready.catch(failed); live.onlost = () => failed('the graphics driver took it away'); live.onup = () => postMessage({ up: true });
      live.onlate = () => { postMessage({ late: true }); globalThis.show = null; live.end(); book(); }; live.run();
    } catch (e) { failed(e); }
  };
  onmessage = hear; for (const data of globalThis.early || []) hear({ data }); // what came before this file did, see `hire` in index.html
}
