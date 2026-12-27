// Long work in short pieces, so that one mountain can go up while somebody rides another.
//
// Whatever builds a part of a mountain is a generator: it stops for breath every half a millisecond or so, says how far it is (0..1), and does
// not care what happens before it goes on. The loading screen takes it in a few big bites, a test in one, and the endless run gives it a little
// of the time that every picture leaves over. What comes out is the same.

// All of it, now.
export function atOnce(work) {
  let s; do s = work.next(); while (!s.done);
  return s.value;
}

// With a break every so many milliseconds, for whoever wants to show how far it is.
export async function withBreaks(work, tick, ms = 50) {
  for (let t = performance.now(); ;) {
    const s = work.next(); if (s.done) return s.value;
    if (performance.now() - t >= ms) { await tick(s.value ?? 0); t = performance.now(); }
  }
}

// A few milliseconds of every picture. Work that has to wait for the graphics card yields WAIT: then there is nothing to do until the next one.
export const WAIT = Symbol('wait');
export class Slices {
  constructor(work, then = () => {}, wrong = (e) => { throw e; }) { this.work = work; this.then = then; this.wrong = wrong; this.done = false; this.spent = 0; this.longest = 0; }
  run(ms) {
    if (this.done) return;
    const t0 = performance.now(); let t = t0;
    try {
      do {
        const s = this.work.next(), now = performance.now();
        if (now - t > this.longest) this.longest = now - t; // in one piece
        t = now;
        if (s.done) { this.done = true; this.spent += t - t0; this.then(s.value); return; }
        if (s.value === WAIT) break;
      } while (t - t0 < ms);
    } catch (e) { this.done = true; this.wrong(e); return; }
    this.spent += t - t0;
  }
  drop() { this.done = true; this.work.return?.(); }
}

// A second self of a part of the picture: it shares the shaders, pictures and habits of the first, but nothing of its own stands yet. The next
// mountain is built with it while the first goes on drawing the old one, and in the end the first takes over what the second has.
export const twin = (part, own) => Object.assign(Object.create(part), own);
export function take(part, second) { part.free(); return Object.assign(part, second); }
