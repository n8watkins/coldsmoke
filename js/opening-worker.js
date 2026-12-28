// The show behind the loading boards: takes a canvas, gets the scene up, dresses the rider and keeps the film running. On a thread of its own
// where the browser has that, because the page is busy building a mountain; the same class runs on the page itself where it has not.
import { add } from './math.js';
import { Ride, TAKES, plan, hidden, aim, find } from './opening-ride.js';
import { Scene } from './opening-scene.js';
import { Figure } from './opening-figure.js';

const MOMENT = 55; // metres down the hill: in the air, a hand on the board. The picture for those who want nothing to move
// The clothes and the body of the game itself. Asked for only now: the slope is up and moving while they come.
async function tailor(look, ski, breathe) {
  const [{ Rider, paintArt }, { dress, apart, READY }, { Pose, BONES }, { SkiPose, SKI_BONES }, { HIDE, DRAPE }, { SKI_VS }] = await Promise.all(['rider', 'looks', 'pose', 'skipose', 'clothes', 'skis'].map((f) => import(`./${f}.js`)));
  const outfit = dress(look), { head, back, cut } = outfit, maker = Object.assign(Object.create(Rider.prototype), { low: true, ski: {}, upload: (b) => b, setOutfit() {} }); // it makes the arrays, somebody else has the context
  await maker.build(breathe); const meshes = [ski ? maker.skier().mesh : maker.mesh]; for (const name of [head !== 'helmet' && head, !['pack', 'none'].includes(back) && back, cut === 7 && 'tail']) if (name) meshes.push(maker.extra(name));
  const deck = (o, w) => { const c = globalThis.document ? Object.assign(document.createElement('canvas'), { width: w, height: w / 2 }) : new OffscreenCanvas(w, w / 2); paintArt(c, o, ski); return c; }, art = deck(outfit, 1024);
  const unlike = (o) => apart(o.main, outfit.main) + 0.6 * apart(o.second, outfit.second) + 0.6 * apart(o.pant, outfit.pant), other = READY.map((r) => dress(r.look)).reduce((a, b) => (unlike(b) > unlike(a) ? b : a)); // the friend: whichever of the finished outfits looks least like ours
  const pose = ski ? new SkiPose() : new Pose(); pose.wear(DRAPE[back]); return { pose, meshes, outfit, art, bones: (ski ? SKI_BONES : BONES).length, ski: ski && SKI_VS.replaceAll('uSki', 'uBend'), hide: HIDE[head] | HIDE[back], tint: outfit.trail, mate: { outfit: other, art: deck(other, 512) } };
}

// Lets a picture through, but only after so many milliseconds of work: to stop more often would have them wait for somebody to appear.
const breather = (ms) => { let last = performance.now(); return async () => { if (performance.now() - last < ms) return; await new Promise((go) => setTimeout(go)); last = performance.now(); }; };

export class Show {
  // still: nobody wants anything to move. size: { w, h, ratio, at } of the page, see Film.size.
  constructor(canvas, { look, gear, still = false, size }) {
    this.scene = new Scene(canvas); this.ride = new Ride({ gear }); this.still = still; this.there = 0; this.scale = 1; this.took = []; this.size(size); this.ride.thick = 3.2; if (still) this.ride.at(MOMENT); // until somebody can be seen in it, a cloud of snow
    this.ready = tailor(look, gear === 'ski', breather(24)).then((kit) => { if (this.over) return; this.scene.dress(kit); this.ride.pose = kit.pose; this.ride.thick = 1; if (still) { this.there = 1; this.ride.at(MOMENT - 34); while (this.ride.s < MOMENT) this.ride.step(1 / 60); this.paint(); this.onframe?.(); } });
  }
  // How far the mountain is, 0 to 1: the light goes from the blue hour to the morning with it, and takes its time.
  light(p) { if (this.still) return; if (this.dawn === undefined) this.scene.day = p; this.dawn = p; }
  size({ w, h, ratio, at }) { this.page = { w, h, ratio, at }; if (this.still && this.there) this.paint(); }
  // By the clock of the page, in steps of a sixtieth at most. Whoever was held up goes on from where they were.
  move(dt) {
    const { ride, took } = this;
    if (dt > 0.004 && dt < 0.25) { took.push(dt); if (took.length === 16) { if (took.sort((a, b) => a - b)[8] > 0.024) this.scale = Math.max(0.42, this.scale * 0.82); took.length = 0; } } // too much for this machine: fewer pixels
    if (this.dawn !== undefined) this.scene.day += (this.dawn - this.scene.day) * (1 - Math.exp(-1.2 * dt)); if (ride.pose) this.there = Math.min(1, this.there + dt * 5); for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 60) ride.step(Math.min(left, 1 / 60));
  }
  paint() { const { w, h, ratio, at } = this.page, k = Math.min(Math.min(ratio, 2) * this.scale, Math.sqrt(2.4e6 / (w * h))); this.scene.paint(this.ride, Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), { at, there: this.there }); }
  run(frame = globalThis.requestAnimationFrame || ((f) => setTimeout(() => f(performance.now()), 16))) {
    let last = 0; const seen = () => { this.shown = (this.shown || 0) + 1; if (this.there) this.onframe?.(); }, step = (now) => { if (this.over) return; if (this.scene.gl.isContextLost()) return this.onlost?.(); this.move(last ? (now - last) / 1000 : 0); last = now; this.paint(); seen(); frame(step); };
    if (this.still) { this.paint(); seen(); } else frame(step);
  }
  end() { this.over = true; this.scene.free(); }
}

// The same ride as a flip book, for where nothing can be painted while the mountain is built: no graphics card, or no second thread that may use one.
// A camera on a tripod takes them coming down past it and turns after them, a few times from another place. Each take is one picture of the slope, wider than the page, and a sheet of small
// ones for each of them; the page moves those about by animations that the browser goes on with whatever else it has to do (see Film.reel).
// The slopes come from the graphics driver, which is as good as nothing here, but it is only a picture each; they are painted right here (opening-figure.js).
const CELL = 232, ACROSS = 8, RATE = 15; // pixels, cells in a row of the sheet, cells a second
export async function reel(canvas, { look, gear, still, size: { w, h, ratio, at } }, tell, over = () => false) {
  const cloth = tailor(look, gear === 'ski', breather(24)), scene = new Scene(canvas, !still), ride = new Ride({ gear }), sharp = (across, up, most) => { const k = Math.min(ratio, 2, Math.sqrt(most / (across * up * w * h))); return [Math.round(across * w * k), Math.round(up * h * k)]; };
  if (still) { const kit = await cloth; scene.dress(kit); ride.pose = kit.pose; ride.at(MOMENT - 34); while (ride.s < MOMENT) ride.step(1 / 60); scene.paint(ride, ...sharp(1, 1, 0.5e6), { at }); scene.gl.flush(); await tell({ slope: await createImageBitmap(canvas), take: 0 }); return scene.free(); }
  // The first slope, and then the others while the figures are being painted: to read a picture back is to wait for the driver, and this thread has something better to do meanwhile. But not later than that:
  // once the game has begun with its own work the driver has no time for anybody else, for seconds on end.
  const plans = TAKES.map((t) => plan(t, w / h, at, RATE)), lenses = plans.map((p) => aim(p.lens, p.tall, p.at)), empty = new Ride({ gear });
  const slope = async (take) => { const { lens, at, size, pan } = plans[take]; empty.at(TAKES[take].to + 14); scene.paint(empty, ...sharp(...size, 0.65e6), { at, there: 0, view: lens }); scene.gl.flush(); await tell({ slope: await createImageBitmap(canvas), take, size, pan }); }; // with the tracks of those who came before
  await slope(0); if (over()) return scene.free(); const others = (async () => { for (let take = 1; take < TAKES.length && !over(); take++) await slope(take); })().finally(() => scene.free()); others.catch(() => {}); // whoever waits for them below hears of it
  const kit = await cloth; ride.pose = kit.pose; const figures = [new Figure(kit, CELL), new Figure({ ...kit, meshes: kit.meshes.slice(0, 1), hide: 0, ...kit.mate }, CELL)];
  for (const [take, { from }] of TAKES.entries()) for (const mate of [false, true]) {
    const { spots, tall } = plans[take], lens = lenses[take], who = mate ? ride.mate : ride, boxes = [], sheet = new Uint8ClampedArray(ACROSS * CELL * Math.ceil(spots.length / ACROSS) * CELL * 4), rest = breather(24); ride.at(from - 10);
    for (const s of spots) {
      for (const _ of ride.to(s)) await rest(); const box = find(who.pose.origin, lens, tall, true), n = boxes.push(box) - 1;
      if (!mate || !hidden(lens.eye, add(who.pose.origin, [0, 0.9, 0]), scene.trees)) figures[+mate].draw(who, lens, box, tall, sheet, ACROSS, n, ride.flakes); await rest(); if (over()) return;
    }
    if (take) await others; tell({ sheet: await createImageBitmap(new ImageData(sheet, ACROSS * CELL)), take, boxes, mate, grid: [CELL, ACROSS, RATE] });
  }
}
// No graphics card at all, only a program that acts as one, on the same processor that builds the mountain.
const slow = (gl) => { const card = gl?.getExtension('WEBGL_debug_renderer_info'); return !!card && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(card.UNMASKED_RENDERER_WEBGL)); };

// On its own thread: first comes the canvas, later at most another size of the page. If anything goes wrong the page hears of it and does it itself.
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  const failed = (e) => { postMessage({ failed: String(e?.stack || e) }); }, tell = (news) => postMessage(news, [news.slope || news.sheet]);
  onmessage = ({ data: { canvas, size, light, ...how } }) => {
    try {
      if (!canvas) return light === undefined ? globalThis.show?.size(size) : globalThis.show?.light(light);
      const probe = new OffscreenCanvas(2, 2), gl = probe.getContext('webgl2'); if (slow(gl)) { postMessage({ slow: true }); return reel(new OffscreenCanvas(2, 2), { ...how, size }, tell).catch(failed); } gl?.getExtension('WEBGL_lose_context')?.loseContext();
      const show = globalThis.show = new Show(canvas, { ...how, size }); show.ready.catch(failed); show.onlost = () => failed('the graphics driver took it away'); show.onframe = () => { postMessage({ up: true }); show.onframe = null; }; show.run();
    } catch (e) { failed(e); }
  };
}
