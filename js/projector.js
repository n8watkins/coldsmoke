// Puts the loading picture (poster.js) on the page. index.html asks for this file before any other, so somebody is riding before the game has
// even arrived. The picture is drawn on a thread of its own, because raising a mountain and compiling its shaders leave this one no time for it.
// Where there is no such thread it is drawn here, whenever there is a moment, and a slow pull of the whole picture, which the browser does by
// itself, keeps it from ever standing dead still.
const KEY = 'coldsmoke.poster', calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const POSTER = new URL('./poster.js', import.meta.url).href;

export class Projector {
  constructor() { this.el = null; this.on = false; this.p = 0; this.go = 0; }

  // Where it hangs: the place index.html has kept for it, or a new one, under everything else in `root`.
  hang(root = null) {
    if (this.el) return this.el; const el = this.el = document.querySelector('#film') || document.createElement('div');
    if (root && !el.id) { el.id = 'film'; el.hidden = true; root.prepend(el); } el.setAttribute('aria-hidden', 'true'); return el;
  }
  // Runs until rest(). Called again meanwhile, it goes on with what is there. still: one moment of it, for whoever asked for less motion, and behind a board with bad news.
  start(p = this.p, still = !!calm?.matches) {
    clearTimeout(this.idle); this.p = p; this.hang().hidden = false; if (this.on && this.still === still) return; this.end(); this.on = true; this.still = still;
    this.eyes = globalThis.ResizeObserver && new ResizeObserver(() => this.tell(this.size())); this.eyes?.observe(this.el); this.seed = 1 + Math.floor(Math.random() * 9999); this.try(0, this.go); this.first(this.go);
  }
  // A thread takes a moment to wake up. Until then its first picture, drawn here, lies underneath: the ride begins out of it.
  async first(go) {
    try { const { Show } = await import('./poster.js'); if (go !== this.go || this.show || this.up) return; this.under = sheet(); new Show(this.under, { ...this.size(), ...worn(), p: this.p, calm: this.still, seed: this.seed }).stop(); this.el.prepend(this.under); } catch { /* then there is only the sky */ }
  }
  size() { const { el } = this; return { w: el.clientWidth || innerWidth, h: el.clientHeight || innerHeight, ratio: globalThis.devicePixelRatio || 1 }; }
  // The ways to show it, best first: a thread from the file; one from a line of text that asks for the file, because a page in a sandbox may not start one from a file; and this page.
  async try(n, go) {
    if (go !== this.go) return; this.thread?.terminate(); this.thread = null; clearTimeout(this.wait);
    const canvas = sheet(), set = { ...this.size(), ...worn(), p: this.p, calm: this.still, seed: this.seed }; this.el.replaceChildren(...(this.under ? [this.under] : []), canvas);
    if (n > 1) {
      this.el.dataset.here = ''; try { const { Show } = await import('./poster.js'); if (go === this.go) this.show = new Show(canvas, { ...set, p: this.p }); } catch (e) { console.warn('No loading picture:', e); } return; // then the sky behind it has to do
    }
    let thread, url = POSTER; const next = () => { if (n) URL.revokeObjectURL(url); if (this.thread === thread) this.try(n + 1, go); };
    try {
      const over = canvas.transferControlToOffscreen(); if (n) url = URL.createObjectURL(new Blob([`import ${JSON.stringify(POSTER)};`], { type: 'text/javascript' }));
      thread = this.thread = new Worker(url, { type: 'module' }); thread.onerror = (e) => { e.preventDefault?.(); next(); }; thread.onmessage = ({ data }) => { clearTimeout(this.wait); if (n) URL.revokeObjectURL(url); this.up = data === 'up'; if (!this.up) return next(); const { under } = this; setTimeout(() => under?.remove(), 1000); };
      thread.postMessage({ ...set, canvas: over }, [over]); const late = () => { this.wait = setTimeout(next, 200); }; this.wait = setTimeout(late, 4000); // the second look is for a page that was too busy to hear the answer
    } catch { this.thread = thread = null; this.try(canvas.transferControlToOffscreen ? n + 1 : 2, go); }
  }
  tell(news) { this.thread?.postMessage(news); this.show?.tell(news); }
  // How far loading is, 0 to 1.
  at(p) { if (p === this.p) return; this.p = p; this.tell({ p }); }
  // What the player wears, as looks.js dresses them. It is remembered, because next time the picture is there long before looks.js is.
  wear(look, gear) { const was = JSON.stringify(worn()), now = JSON.stringify({ look, gear }); if (was === now) return; kept = { look, gear }; try { localStorage.setItem(KEY, now); } catch { /* only until the page is closed */ } if (this.on) this.tell(kept); }
  // Out of sight at once, and gone a moment later, unless somebody wants it back in the same breath.
  rest() { if (!this.el) return; this.el.hidden = true; clearTimeout(this.idle); this.idle = setTimeout(() => this.end(), 100); }
  end() { this.go++; this.on = false; clearTimeout(this.wait); this.eyes?.disconnect(); this.thread?.terminate(); this.show?.stop(); this.thread = this.show = this.eyes = this.under = null; this.up = false; if (this.el) { this.el.replaceChildren(); delete this.el.dataset.here; } }
}

const sheet = () => { const c = document.createElement('canvas'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; return c; };
let kept = null;
function worn() {
  if (kept) return kept; try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be forbidden */ } if (!kept || typeof kept !== 'object' || !/^#[0-9a-f]{6}$/i.test(kept.look?.main)) kept = {};
  return kept;
}

export const film = new Projector();
if (globalThis.document?.querySelector?.('#film')) film.start(0);
