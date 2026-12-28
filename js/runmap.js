// The map of a run, for the briefing: the mountain from the side at its true proportions, its parts named, and on it everything there
// is to ride. What the goals of the level ask for is painted yellow.
import { clamp, lerp, rng } from './math.js';
import { h, picture, codeSvg, codeOf, CODE_COLOUR } from './plates.js';
import { moveOf } from './moves.js';
import { KIND } from './thicket.js';

const WIDE = 720, BACK = 118, TAIL = 14, FOOT = 24; // the picture, the back of the mountain, the flat beyond the finish, the ground below it
const POLE = 24, APART = 3;                         // from the run up to the lowest name, and between two names

// The same skies as on the plates of the conditions.
const PAINT = {
  dawn: { sky: '#8fb7dc', low: '#ffdf9e', far: '#c9dcea', snow: '#f4f8fb', shade: '#93b4d9', tree: ['#1c5644', '#2b6b57'], sun: '<circle cx="590" cy="Y" r="24" fill="#ffc21a"/>' },
  bluebird: { sky: '#2f7fd0', low: '#5c9fe0', far: '#a5c8ea', snow: '#f4f8fb', shade: '#a5c8ea', tree: ['#1c5644', '#2b6b57'], sun: '<circle cx="600" cy="Y" r="17" fill="#f4f8fb"/>' },
  aurora: { sky: '#0d2036', low: '#12304a', far: '#24435e', snow: '#b4cad9', shade: '#5f7f9b', tree: ['#0b211b', '#123c30'],
    sun: '<path fill="#35c987" transform="translate(0 Y)" d="M150-4C260-60 350 14 470-24s170-34 250-16v34c-90-14-150 24-262 22S270 8 150 34z"/>' },
};

// What there is to ride, standing on the snow at 0 0. With the words for it on the map's key, and the box that its picture fills.
const THINGS = {
  gate: { box: '-5 -15 17 17', words: ['gate', 'gates'], art: (on, i) => `<path d="M0 1v-14" stroke="#0b211b" stroke-width="1.7"/><path fill="${on ? '#ffc21a' : i % 2 ? '#1f66ad' : '#cf2e24'}" stroke="#0b211b" stroke-width=".9" d="M.4-13.4h7.4l-2 2.6 2 2.6H.4z"/>` },
  jump: { box: '-13 -13 24 16', words: ['jump', 'jumps'], art: (on) => `<path fill="${on ? '#ffc21a' : '#f4f8fb'}" stroke="#0b211b" stroke-width="1.7" stroke-linejoin="round" d="M-11 1C-3 0 2-4 5-10h4V1z"/>` },
  rail: { box: '-12.5 -12 25 16', words: ['rail', 'rails'], art: (on) => `<path d="M-6.5 1v-6M6.5 1v-6" stroke="#0b211b" stroke-width="1.7"/><path fill="${on ? '#ffc21a' : '#f0741f'}" stroke="#0b211b" stroke-width="1.2" d="M-10.5-8.4h21v3.6h-21z"/>` },
  cliff: { box: '-13 -6 18 21', words: ['cliff', 'cliffs'], art: (on) => `<path fill="#0b211b" d="M-11-2.6H3V13l-5-3-3 2-6-7z"/><path fill="none" stroke="${on ? '#ffc21a' : '#f4f8fb'}" stroke-width="2.4" d="M-10-3.4H3.2"/>` },
  tree: { box: '-9 -17 18 20', words: ['tree', 'trees'], art: (on) => `<path fill="${on ? '#ffc21a' : '#2b6b57'}" stroke="#0b211b" stroke-width="1.5" stroke-linejoin="round" d="M0-15.5 7 0H1.4v2.6h-2.8V0H-7z"/>` },
  gap: { box: '-11 -7 22 24', words: ['crevasse', 'crevasses'], art: (on) => `<path fill="${on ? '#ffc21a' : '#1f66ad'}" stroke="#0b211b" stroke-width="1.6" stroke-linejoin="round" d="M-6-5 6-2 3 10l1 8-5 9-2-10z"/>` },
};
// Which of them a goal is about: it says so itself (`on` in goals.js), or the move that it asks for does.
const ASKS = { gates: 'gate', grind: 'rail', flip: 'jump', spin: 'jump', near: 'tree' };
const icon = (kind) => `<svg viewBox="${THINGS[kind].box}" aria-hidden="true">${THINGS[kind].art(false, 0)}</svg>`;

// One entry for things side by side: you can only take one of them.
const spots = (list, near = 5) => list.map((k) => k.d).sort((a, b) => a - b).filter((d, i, all) => !i || d - all[i - 1] > near);

export class RunMap {
  constructor() {
    this.art = h('div', 'art'); this.names = h('div', 'names'); this.taught = h('div', 'taught'); this.key = h('ul', 'key');
    this.view = h('div', 'view', this.art, this.taught, this.names);
    this.el = h('figure', 'runmap', { 'aria-label': 'Map of the run' }, this.view, this.key);
  }

  // goals: of the level, as describeGoal() has them.
  show(plan, light, goals = [], chase = false) { // chase: with an avalanche behind them, which breaks loose at the top
    this.chase = chase;
    const end = plan.marks.finish, at = (d) => plan.at(plan.P, d), top = at(0), scale = (WIDE - BACK - TAIL) / end, n = 150;
    const ys = Array.from({ length: n + 1 }, (_, i) => (top - at(end * i / n)) * scale);
    this.x = (d) => BACK + clamp(d, 0, end) * scale;
    this.y = (x) => { const f = clamp((x - BACK) / (end * scale), 0, 1) * n, i = Math.min(n - 1, f | 0); return lerp(ys[i], ys[i + 1], f - i); };
    this.plan = plan; this.drop = ys[n]; this.wanted = new Set(goals.map((g) => g.on || ASKS[g.move]).filter(Boolean)); this.light = light;
    this.zones = plan.zones.filter((z) => z.d1 > 0 && z.d0 < end).map((z) => ({ name: z.name, d0: Math.max(z.d0, 0), d1: Math.min(z.d1, end) }));
    this.named = this.zones.filter((z, i, all) => all.findIndex((o) => o.name === z.name) === i); // every name hangs there once: a phone has no room for more

    const { gates, cliffs, gap } = plan;
    this.things = { gate: gates.map((g) => g.d), jump: spots([...plan.kickers, ...plan.lips]), rail: plan.rails.map((r) => r.d), cliff: spots(cliffs), gap: gap ? [(gap.d0 + gap.d1) / 2] : [],
      tree: plan.wood ? plan.wood.trees.filter((t) => t.v !== KIND.SAPLING && t.d > 0 && t.d < end && Math.abs(t.u) < plan.at(plan.W, t.d)).map((t) => t.d) : [] }; // only where they are the game
    // What is asked for comes first.
    const kinds = Object.keys(THINGS).filter((k) => this.things[k].length).sort((a, b) => this.wanted.has(b) - this.wanted.has(a));
    this.key.replaceChildren(...kinds.map((k) => { const many = this.things[k].length; return h('li', this.wanted.has(k) ? 'on' : '', picture(icon(k)), h('span', '', `${many} ${THINGS[k].words[+(many !== 1)]}`)); }));
    this.key.hidden = !kinds.length;
    this.names.replaceChildren(...this.named.map((z) => h('div', '', h('i'), h('b', '', picture(codeSvg(codeOf(z.name))), h('span', '', z.name)))));
    this.lessons = plan.lessons || [];
    this.taught.replaceChildren(...this.lessons.map((l) => h('div', '', h('i'), h('b', '', moveOf(l.id)?.tag || moveOf(l.id)?.name || l.id))));
    this.drawn = 0;
    this.place();
  }

  // The same run in another light.
  paint(light) { this.light = light; this.drawn = 0; this.place(); }

  // Names go up into the sky, each clear of the run and of the name after it. That takes their real widths, so it is done again
  // whenever the board changes size.
  place() {
    const wide = this.view.clientWidth;
    if (!this.plan || !wide) return;
    const k = WIDE / wide, plates = [...this.names.children].map((el) => el.lastChild), size = plates.map((b) => [b.offsetWidth * k, b.offsetHeight * k]), low = POLE * Math.max(1, k * 0.62);
    const set = [];
    for (let i = plates.length - 1; i >= 0; i--) {
      const [w, tall] = size[i], pole = this.x(this.named[i].d0);
      // The first one hangs on the other side of its pole, over the back of the mountain.
      let x = i ? Math.min(pole - 1, WIDE - w - 4) : Math.max(4, pole - w + 1), foot = (i ? this.y(x) : 0) - low;
      for (const s of set) if (x < s.x + s.w + 3 && x + w + 3 > s.x) foot = Math.min(foot, s.y - APART);
      set.unshift({ x, y: foot - tall, w, tall, pole });
    }
    // What is taught hangs under the run, where it is taught.
    const tags = [];
    [...this.taught.children].forEach((el, i) => {
      const b = el.lastChild, w = b.offsetWidth * k, tall = b.offsetHeight * k, pole = (this.x(this.lessons[i].d0) + this.x(this.lessons[i].d1)) / 2, x = Math.min(pole - w / 2, WIDE - w - 4);
      let y = this.y(x + w) + 8 + 14 * Math.max(1, k * 0.62);
      for (const t of tags) if (x < t.x + t.w + 3) y = Math.max(y, t.y + t.tall + APART);
      tags.push({ x, y, w, tall, pole });
    });
    this.sky = Math.max(...set.map((s) => -s.y)) + 8; this.tall = this.sky + Math.max(this.drop + FOOT * Math.max(1, k * 0.7), ...tags.map((t) => t.y + t.tall + 8));
    this.view.style.aspectRatio = `${WIDE} / ${this.tall.toFixed(1)}`;
    const X = (v) => `${(v / WIDE * 100).toFixed(2)}%`, Y = (v) => `${((v + this.sky) / this.tall * 100).toFixed(2)}%`;
    [...this.names.children].forEach((el, i) => {
      const s = set[i], [post, plate] = el.children;
      plate.style.left = X(s.x); plate.style.top = Y(s.y);
      post.style.left = X(s.pole); post.style.top = Y(s.y + s.tall - 2); post.style.height = `${((this.y(s.pole) - s.y - s.tall + 2) / this.tall * 100).toFixed(2)}%`;
    });
    [...this.taught.children].forEach((el, i) => {
      const t = tags[i], [post, plate] = el.children, y = this.y(t.pole) + 8;
      plate.style.left = X(t.x); plate.style.top = Y(t.y); post.style.left = X(t.pole); post.style.top = Y(y); post.style.height = `${((t.y - y + 2) / this.tall * 100).toFixed(2)}%`;
    });
    if (this.drawn !== k) { this.drawn = k; this.art.innerHTML = this.draw(Math.max(1, k * 0.62)); }
  }

  // The cloud that an endless run goes on in, across the foot of the picture.
  puffs(end, k, { shade, snow }) {
    const y = this.drop, heap = (dy, list, fill) => `<g fill="${fill}">${list.map(([dx, r]) => `<circle cx="${(end + dx * k).toFixed(1)}" cy="${(y + dy * k).toFixed(1)}" r="${(r * k).toFixed(1)}"/>`).join('')}</g>`;
    return heap(-17, [[-78, 9], [-60, 17], [-33, 25], [-2, 29], [26, 22]], shade) + heap(2, [[-98, 11], [-82, 15], [-58, 20], [-30, 25], [2, 27], [30, 26]], snow);
  }

  // Where the slope gives way: a crack below the top, the snow that is on its way, and the flag that warned of it.
  loose(k, { shade, snow }) {
    const { x, y } = this, x0 = x(0), puff = (list, fill) => `<g fill="${fill}">${list.map(([dx, dy, r]) => `<circle cx="${(x0 + dx * k).toFixed(1)}" cy="${(y(x0 + dx * k) + dy * k).toFixed(1)}" r="${(r * k).toFixed(1)}"/>`).join('')}</g>`;
    return `<path fill="none" stroke="#0b211b" stroke-width="${(2.4 * k).toFixed(1)}" stroke-linejoin="round" d="M${x0 + 3 * k} ${y(x0 + 3 * k) - k}l${-3 * k} ${7 * k} ${4 * k} ${6 * k}-${5 * k} ${8 * k}"/>` + puff([[12, 9, 7], [21, 8, 9], [31, 7, 10], [40, 6, 7]], shade) + puff([[11, 3, 6], [18, 0, 8], [27, -3, 9], [36, 0, 8], [42, 4, 5]], snow);
  }

  // k: how much larger than life the small things are painted, so that they can still be told apart on a phone.
  draw(k) {
    const { plan, sky, tall, x, y, zones, things, wanted } = this, end = plan.marks.finish, c = PAINT[this.light] || PAINT.bluebird, r = rng(plan.seed + 5), foot = tall - sky;
    const line = (a, b, dy = 0) => { const n = Math.max(2, Math.ceil((b - a) / 5)); return Array.from({ length: n + 1 }, (_, i) => { const q = lerp(a, b, i / n); return `${q.toFixed(1)} ${(y(q) + dy).toFixed(1)}`; }).join('L'); };
    const flank = `0 ${Math.min(150, foot)}L16 128 38 112 50 80 72 62 82 34 100 20 ${BACK} 0`, far = foot - this.drop * 0.62;
    let back = '', front = '', wood = '';

    // Trees where there are trees, thickest where you ride among them.
    const tree = (px, py, s) => `<path fill="${r.pick(c.tree)}" d="M${px.toFixed(1)} ${(py - s * 2.3).toFixed(1)}l${(s * 0.62).toFixed(1)} ${(s * 2.4).toFixed(1)}h${(-s * 1.24).toFixed(1)}z"/>`;
    for (let d = 0; d < end + 60; d += 7 / k) {
      const inn = plan.at(plan.treeIn, d), out = plan.at(plan.treeOut, d), px = BACK + (d + r.range(-3, 3)) * (WIDE - BACK - TAIL) / end;
      if (r() < inn * 0.5 + out * 0.28) back += tree(px, y(px) + 2, r.range(5, 8.5) * k);
      if (r() < inn * 0.55 + out * 0.4) { const py = y(px) + r.range(17, 24 + 62 * out); if (py < foot - 4) front += tree(px, py, r.range(4.5, 7.5) * k); }
    }
    // Where they are the run itself they stand along it as they do on the mountain, the ones to ride past in yellow.
    if (things.tree.length) { let last = -99, i = 0; for (const d of [...things.tree].sort((a, b) => a - b)) {
      const px = x(d), gone = clamp(4.6 / plan.at(plan.stand, d), 0.35, 1); if (px - last < 5.2 * k / gone) continue;
      last = px; const s = r.range(4.6, 7.4) * k, near = i++ % 2 === 0;
      const t = `<g transform="translate(${px.toFixed(1)} ${(y(px) + (near ? 9 : 0)).toFixed(1)}) scale(${(s / 6.4).toFixed(2)})">${THINGS.tree.art(wanted.has('tree') && i % 5 === 0, i)}</g>`; if (near) wood += t; else back += t;
    } }
    // Rock where the walls close in.
    for (let d = 0; d < end; d += 11 / k) {
      const px = x(d), rocky = plan.at(plan.rocky, d);
      if (r() < rocky * 0.75) { const s = r.range(3, 9) * k, py = y(px) + r.range(14, 52); front += `<path fill="${r.pick(['#7f8f9e', '#5d6f80', c.shade])}" d="M${px.toFixed(1)} ${py.toFixed(1)}l${(s * 0.9).toFixed(1)} ${(s * 0.5).toFixed(1)}-${(s * 0.3).toFixed(1)} ${s.toFixed(1)}-${(s * 1.1).toFixed(1)}-${(s * 0.3).toFixed(1)}z"/>`; }
    }
    const runs = zones.map((z) => `<path d="M${line(x(z.d0), x(z.d1), 4)}" stroke="${CODE_COLOUR[codeOf(z.name)]}"/>`).join('');
    // Those side by side, or closer than they are wide, would only be a smudge: leave some out.
    const mark = (kind, apart) => { let last = -99, i = 0; return things[kind].map((d) => { const px = x(d); if (px - last < apart * k) return ''; last = px; return `<g transform="translate(${px.toFixed(1)} ${(y(px)).toFixed(1)}) scale(${(k * (wanted.has(kind) ? 1.15 : 0.92)).toFixed(2)})">${THINGS[kind].art(wanted.has(kind), i++)}</g>`; }).join(''); };
    return `<svg viewBox="0 ${(-sky).toFixed(1)} ${WIDE} ${tall.toFixed(1)}" aria-hidden="true">
<path fill="${c.sky}" d="M0 ${-sky}h${WIDE}v${tall}H0z"/><path fill="${c.low}" d="M0 ${far - 70}h${WIDE}V${foot}H0z"/>${c.sun.replace('Y', String((far - 82).toFixed(0)))}
<path fill="${c.far}" d="M150 ${foot}V${far}l60-46 34 22 58-58 46 52 40-24 70 62 62-40 50 34 74-70 76 74V${foot}z"/>
${back}<path fill="${c.snow}" d="M${flank}L${line(BACK, WIDE)}V${foot}H0z"/>
<path fill="${c.shade}" d="M${flank}L112 30 118 52 96 84 104 104 70 142 60 176 30 190 0 ${Math.min(236, foot)}z"/>${front}
<g fill="none" stroke-width="13"><path stroke="${c.snow}" d="M${line(BACK, WIDE, 4)}"/></g><g fill="none" stroke-width="5.4">${runs}</g>
${mark('cliff', 10)}${mark('gap', 1)}${mark('rail', 12)}${mark('jump', 13)}${mark('gate', 4.6)}${wood}${this.chase ? this.loose(k, c) : ''}
${plan.cloud?.below ? this.puffs(x(end), k, c) : `<path stroke="#0b211b" stroke-width="2" d="M${x(end)} ${this.drop + 1}v-24"/><path fill="#cf2e24" stroke="#0b211b" stroke-width="1.2" d="M${x(end)} ${this.drop - 23}h-17v11h17z"/>`}</svg>`;
  }
}
