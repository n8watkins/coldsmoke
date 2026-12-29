// The first thing on the page: somebody rides down a mountain while the real one is still being fetched and built. index.html brings a drawing of it
// along (`dawn`), and has sent for the thread that paints the ride itself (opening-worker.js). This here imports nothing, so that it is there before the
// ninety files of the game, puts up the wordmark and the board with the number, and puts what the thread makes over the drawing. The signs of the game
// take over later, board for board in the same place: see `loading` and `title` in hud.js.

export const FONTS = 'https://fonts.googleapis.com/css2?family=Anybody:wdth,wght@50..150,800&family=Overpass:wght@600..700&display=swap';
const AWAY = 'translateY(-200%)'; // where the takes are that nobody sees just now. To fade them would cost a software renderer three times as much
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const el = (cls, ...kids) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };

// Four forms: wide, pane (upright but roomy, like a window beside a chat or a tablet), tall (a phone held upright) and short (a phone on its
// side). u: the size of a sign unit, which follows from what each layout has to fit in. menu: a menu may be a little larger than the ride's signs.
export function formOf(w, h) {
  const form = w > h && h < 560 && w > 560 ? 'short' : w < 640 ? 'tall' : h > w * 1.05 ? 'pane' : 'wide';
  const u = {
    wide: () => clamp(Math.min(w / 1280, h / 720), 0.78, 1.7),
    pane: () => clamp(w / 810, 0.8, 1.5),
    tall: () => clamp(Math.min(w / 430, Math.max(h / 820, 0.84)), 0.74, 1.2),
    short: () => clamp(Math.min(h / 480, (w - 28) / 815), 0.66, 1),
  }[form]();
  return { form, u, menu: form === 'wide' ? Math.min(h / 720, clamp(w / 1060, 0.86, 1.7)) : u, room: (w - (form === 'tall' ? 24 : 44)) / u };
}
// Where in the picture the rider belongs, -1 to 1 right and up: beside the boards, or under them.
export const placeIn = (w, h) => (w > h * 1.15 ? [Math.min(0.30, 0.10 + 0.13 * w / h), h < 560 ? -0.06 : -0.10] : [0, -0.20]);

// The typeface is asked for once, by whoever comes first.
export function typeface() {
  let link = document.querySelector(`link[href="${FONTS}"]`); if (!link) { link = document.createElement('link'); link.rel = 'stylesheet'; link.href = FONTS; document.head.append(link); }
  return link;
}

// What they ride on and wear, before the game itself has read it. looks.js makes sense of whatever is in there.
function kit() {
  let s = null; try { s = JSON.parse(localStorage.getItem('coldsmoke.settings')); } catch { /* no storage in here, or not ours */ }
  const q = new URLSearchParams(location.search), asked = q.get('gear'), ride = q.get('ride'); return { look: s?.look ?? s?.outfit ?? 0, gear: (asked || s?.gear) === 'ski' ? 'ski' : 'board', ...(ride && { ride }) };
}
// For how many more visits this machine gets the flip book without being asked, because it has no graphics card or the live picture stood still on it.
const TIRED = 'coldsmoke.film', REST = 5;
const tired = { get() { try { return +localStorage.getItem(TIRED) || 0; } catch { return 0; } }, set(n) { try { if (n > 0) localStorage.setItem(TIRED, n); else localStorage.removeItem(TIRED); } catch { /* then it finds out again */ } } };
// The sixteen colours of the drawing, in the order of its letters: see ROLES in tools/dawn.mjs. What the base of a board looks like goes by the picture on it, as in `paintArt`.
const BASES = ['14i', '1i0', '0i1', '203', '1i0', 'i02', '301', '0i2'];
export function tintOf(o) {
  const [bg, fg, flash] = [...BASES[o.deck ?? o.cut]].map((k) => (k === 'i' ? o.ink : o.board[k])), bear = o.cut === 7;
  const lens = [1, 3, 5].map((i) => Math.round(parseInt(o.lensB.slice(i, i + 2), 16) * 0.55 + parseInt(o.lensA.slice(i, i + 2), 16) * 0.25 + 45).toString(16).padStart(2, '0')).join(''); // both ends of it, and the sky in the glass
  return [o.main, bear ? o.main : o.second, bear ? o.main : o.accent, bear ? o.main : o.pant, bear ? o.main : o.pant2, o.shell, o.shell2, o.pack, bear ? o.main : o.mitt, o.palm, o.boot, o.boot2, `#${lens}`, bg, flash, fg];
}
const picture = (bitmap) => { const c = document.createElement('canvas'); c.width = bitmap.width; c.height = bitmap.height; c.getContext('bitmaprenderer').transferFromImageBitmap(bitmap); return c; };

class Film {
  constructor() { this.root = globalThis.document?.getElementById?.('film'); this.dawn = this.root?.querySelector?.('.dawn'); this.on = false; }

  // The picture. Every time from the top: when it is over nothing of it is kept but the drawing.
  start(wears) {
    if (this.fade) this.stop(); if (this.on || !this.root) return; const { root } = this;
    this.on = true; this.wears = wears; const how = { ...kit(), ...(wears?.look && { look: wears.look }), ...(wears?.gear && { gear: wears.gear }) }; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    root.hidden = false; root.replaceChildren(this.dawn); this.dawn.querySelector('.us canvas')?.remove(); this.fit = () => this.size(); addEventListener('resize', this.fit); this.size();
    const left = tired.get(); if (left && !how.ride) { how.ride = 'book'; tired.set(left - 1); this.pace(); } Object.assign(how, { still: this.still, size: this.page });
    const canvas = document.createElement('canvas'), { dawn } = globalThis; canvas.style.opacity = 0; root.append(canvas);
    if (canvas.transferControlToOffscreen && globalThis.Worker) try {
      const w = this.worker = this.hire(dawn); if (w.lost) throw w; w.onerror = () => this.plain(how); w.onmessage = ({ data }) => this.hear(data, how);
      const off = canvas.transferControlToOffscreen(); w.postMessage({ canvas: off, away: document.hidden, ...how }, [off]); this.look = () => this.worker?.postMessage({ away: document.hidden }); document.addEventListener('visibilitychange', this.look); return;
    } catch { /* then without */ }
    this.plain(how);
  }
  // The first is on its way since before this file was asked for. A page in a frame without an address of its own may not name a file, but may bring one along, and the other way round.
  hire(dawn) {
    const early = dawn?.worker; if (early) { dawn.worker = null; return early; }
    try { return dawn.hire(); } catch { return new Worker(new URL('./opening-worker.js', import.meta.url).href, { type: 'module' }); }
  }
  hear(data, how) {
    if (data.failed) { console.warn('loading picture:', data.failed); this.plain(how); } else if (data.slow) { this.pace(); tired.set(REST); } else if (data.up) this.up(); else if (data.late) this.away(); else if (data.face) this.face(data); else this.reel(data);
  }
  get live() { return this.root.querySelector(':scope > canvas'); }
  // From the drawing to what lies over it, on the compositor, so that it does not stop half way when the page has no time. Only where somebody wants things to move.
  soften(e) { e.style.opacity = 1; if (!this.still) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); }
  up() { const { live } = this; if (live) this.soften(live); this.cover(); }
  // Whatever nobody sees any more costs nothing any more.
  cover() { const on = this.covered = {}; setTimeout(() => { if (this.on && this.covered === on) this.dawn.remove(); }, 400); }
  // The live picture has stood still: away with it at once. The drawing is still there and moves, and the thread makes the flip book now, which moves whatever the graphics card is up to.
  away() { this.covered = null; this.root.prepend(this.dawn); this.live?.remove(); this.pace(); tired.set(REST); }

  // No other thread, or none that can draw: then the page makes the flip book, between two steps of its work. Should that fail as well, the drawing stays.
  async plain(how) {
    if (!this.on || this.book) return; const { dawn } = globalThis; dawn?.worker?.terminate(); if (dawn) dawn.worker = null; this.worker?.terminate(); this.worker = null; this.covered = null; this.root.prepend(this.dawn); this.live?.remove(); this.pace(); this.book = {}; const mine = this.book;
    try { const { reel } = await import('./opening-worker.js'); await reel(document.createElement('canvas'), { ...how, size: this.page }, (news) => { if (this.book === mine) this.hear(news, how); }, () => this.book !== mine); } catch (e) { console.warn('loading picture:', e); } // it is only a picture
  }
  // They themselves, painted once: over the one in the drawing, and swinging with it.
  face({ face, box: [x, y, half] }) {
    const { w, h, at } = this.page, us = this.dawn.querySelector('.us'), c = picture(face), z = parseFloat(this.root.style.getPropertyValue('--z')) || h, put = (v) => `${(v / z).toFixed(4)} * var(--z)`; us.querySelector('canvas')?.remove();
    c.style.cssText = `left:calc(var(--x) + ${put((x - at[0]) * w / 2 - half * h / 2)});top:calc(var(--y) + ${put((at[1] - y) * h / 2 - half * h / 2)});width:calc(${put(half * h)});height:calc(${put(half * h)})`; us.append(c); this.soften(c);
  }
  // The flip book, page by page as it is made: see `reel` in opening-worker.js. slope: a take without anybody, `size` pages large, and how the page moves over it. sheet, boxes: one of them, and where in that picture.
  // Everything moves by transforms that were worked out beforehand, so it goes on while the page itself is busy for seconds.
  reel({ slope, size: [across, up] = [1, 1], pan, sheet, take, boxes, mate, grid }) {
    const { root } = this;
    if (!this.takes) { this.takes = []; const { w, h } = this.page; this.stage = el('stage'); this.stage.style.cssText = `width:${w}px;height:${h}px;opacity:0`; this.stage.at = [w, h]; this.live?.remove(); root.append(this.stage); this.size(); }
    if (slope) {
      const [w, h] = this.stage.at, wide = el('pan', picture(slope)), box = el('take', wide), [x, y, k] = pan?.[0] || [0, 0, 1]; wide.style.cssText = `width:${across * w}px;height:${up * h}px;transform:translate(${x * w}px,${y * h}px) scale(${k})`;
      box.style.transform = take ? AWAY : ''; this.stage.append(box); this.takes[take] = { box, wide, pan, by: [across * w, up * h], us: [] }; if (this.still) { this.soften(this.stage); this.cover(); } return;
    }
    const it = this.takes[take], one = { boxes, sheet: picture(sheet) }; one.who = el('who', one.sheet); one.who.style.width = one.who.style.height = `${grid[0]}px`; mate ? it.us[0].who.before(one.who) : it.wide.append(one.who); it.us.push(one); if (!mate) return; // the friend comes right after, and a take is shown with both
    it.boxes = boxes; this.grid = grid; this.roll(); if (!take) { this.soften(this.stage); this.cover(); }
  }
  roll() {
    const [CELL, ACROSS, RATE] = this.grid, list = this.takes.filter((t) => t.boxes), all = list.reduce((n, t) => n + t.boxes.length, 0), o = { duration: all / RATE * 1000, iterations: Infinity }, was = this.rolling?.[0]?.currentTime % this.rolling?.[0]?.effect.getTiming().duration || 0; let from = 0;
    for (const a of this.rolling || []) a.cancel(); this.rolling = [];
    for (const { box, wide, pan, by: [w, h], boxes: { length: n }, us } of list) {
      const at = (i) => (from + i) / all, hold = { easing: 'step-end' }, beat = 'slow' in this.root.dataset && hold, [pw, ph] = this.stage.at, pad = (k) => [...(k[0].offset ? [{ ...k[0], offset: 0 }] : []), ...k, { ...k.at(-1), offset: 1 }];
      this.rolling.push(wide.animate(pad(pan.map(([x, y, k], i) => ({ offset: at(i), transform: `translate(${(x * pw).toFixed(1)}px,${(y * ph).toFixed(1)}px) scale(${k.toFixed(4)})`, ...beat }))), o));
      for (const { who, sheet, boxes } of us) {
        const put = ([x, y, half]) => `translate(${((x + 1) / 2 * w - half * h / 2).toFixed(1)}px,${((1 - y) / 2 * h - half * h / 2).toFixed(1)}px) scale(${(half * h / CELL).toFixed(4)})`;
        this.rolling.push(who.animate(pad(boxes.map((b, i) => ({ offset: at(i), transform: put(b), ...beat }))), o), sheet.animate(pad(boxes.map((b, i) => ({ offset: at(i), transform: `translate(${-(i % ACROSS) * CELL}px,${-Math.floor(i / ACROSS) * CELL}px)`, ...hold }))), o));
      }
      if (list.length > 1) this.rolling.push(box.animate([{ offset: 0, transform: from ? AWAY : 'none', ...hold }, ...(from ? [{ offset: at(0), transform: 'none', ...hold }] : []), ...(at(n) < 1 ? [{ offset: at(n), transform: AWAY, ...hold }] : []), { offset: 1, transform: at(n) < 1 ? AWAY : 'none' }], o));
      from += n;
    }
    for (const a of this.rolling) a.currentTime = was;
  }

  // Where the processor puts the picture together, whatever moves takes time from the mountain: there everything moves in the
  // same fifteen steps a second and it does not snow, see ui.css.
  pace() { this.root.dataset.slow = ''; }
  // What the player wears, from the game itself: for the drawing, on this visit and the next.
  wear(look, outfit, gear) {
    if (!this.root) return; const tint = tintOf(outfit); globalThis.dawn?.tint(tint); this.root.dataset.gear = gear;
    try { localStorage.setItem('coldsmoke.dawn', JSON.stringify({ look, tint })); } catch { /* not remembered */ }
  }

  size() {
    const w = innerWidth || 1280, h = innerHeight || 720; this.page = { w, h, ratio: devicePixelRatio || 1, at: placeIn(w, h) }; globalThis.dawn?.place();
    this.worker?.postMessage({ size: this.page }); if (this.stage) { const [a, b] = this.stage.at; this.stage.style.transform = `translate(-50%,-50%) scale(${Math.max(w / a, h / b)})`; const turn = w * b / h / a; clearTimeout(this.anew); if (turn > 1.6 || turn < 0.6) this.anew = setTimeout(() => { if (this.fade) return; this.stop(); this.start(this.wears); }, 300); } this.letter?.(); // a phone that has been turned: what was made for the other way round would cut them in half
  }

  // How far the mountain is: it gets lighter with it.
  light(p) { this.worker?.postMessage({ light: p }); }

  // The two boards, as long as the game has none. They hang where and as hud.js will hang its own.
  boards() {
    const word = el('let'), sign = el('sign', el('post'), el('sheet front', el('board mark', word), this.step = el('board snow small step'))), box = this.sign = el('cs', sign); word.textContent = 'Coldsmoke'; box.style.zIndex = 2; this.step.setAttribute('role', 'status'); this.root.after(box); this.say(0, 'Loading');
    this.letter = () => {
      const { form, u, menu, room } = formOf(innerWidth, innerHeight), width = form === 'pane' ? (room - 12) / 2 - 40 : { wide: 500, short: 460, tall: room }[form] - 40; box.dataset.form = form; box.style.setProperty('--u', `${u.toFixed(4)}px`); sign.style.setProperty('--u', `${menu.toFixed(4)}px`); sign.lastChild.style.width = form === 'pane' ? '' : `calc(${(width + 40).toFixed(1)} * var(--u))`;
      const long = (stretch) => { word.style.cssText = `position:absolute;visibility:hidden;font-size:50px;font-stretch:${stretch}%`; return word.getBoundingClientRect().width / 50; }, a = long(50), b = long(150), supple = b > a * 1.2; // Signwriter.fit, for one word
      let size = form === 'short' ? 74 : 96; if (b * size < width) size = Math.min(size, width / b); const stretch = supple ? clamp(50 + 100 * (width / size - a) / (b - a), 50, 150) : 100; size = Math.min(size, width / (supple ? a + (b - a) * (stretch - 50) / 100 : a));
      word.style.cssText = `font-size:calc(${size.toFixed(2)} * var(--u));font-stretch:${stretch.toFixed(1)}%`;
    };
    this.letter(); document.fonts?.load('800 50px Anybody').then((got) => { if (got.length) this.letter?.(); }, () => {}); const link = typeface(); if (!link.sheet) link.addEventListener('load', () => document.fonts.load('800 50px Anybody').then(() => this.letter?.(), () => {}));
  }
  say(p, label) { this.light(p); const b = document.createElement('b'), s = document.createElement('span'); s.textContent = label; b.textContent = `${Math.round(p * 100)}%`; this.step.replaceChildren(s, b); this.step.style.setProperty('--p', p); }
  // The game has its own boards up. True if there were some already, so that nobody has to see them arrive.
  handOver() { const had = !!this.sign; this.over = true; this.sign?.remove(); this.sign = this.letter = null; return had; }

  // Over: it fades from what is behind it, or is gone at once, and the thread, the picture and the graphics memory with it.
  end(ms = 0) {
    this.handOver(); if (!this.on || this.fade) return; const { root } = this, done = () => { if (this.fade === fade) this.stop(); };
    if (!ms) return this.stop(); const fade = this.fade = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' }); fade.onfinish = done; if (document.hidden) return this.stop(); requestAnimationFrame(() => setTimeout(done, ms + 150)); // whichever comes first, and not before what is behind it has been drawn
  }
  stop() {
    const { root } = this; this.on = false; clearTimeout(this.anew); removeEventListener('resize', this.fit); document.removeEventListener('visibilitychange', this.look); this.worker?.terminate(); for (const a of this.rolling || []) a.cancel();
    this.worker = this.book = this.takes = this.stage = this.rolling = this.look = this.covered = null; root.hidden = true; for (const c of root.querySelectorAll('canvas')) try { c.width = c.height = 0; } catch { /* that one is the thread's */ } root.replaceChildren(); delete root.dataset.slow; this.fade?.cancel(); this.fade = null;
  }
}

export const film = new Film();
const paint = globalThis.document?.querySelector?.('link[href$="ui.css"]'), hang = () => { if (film.on && !film.over) film.boards(); }; // unpainted boards are worse than none
if (film.root) { film.start(); if (!paint || paint.sheet) hang(); else paint.addEventListener('load', hang); }
