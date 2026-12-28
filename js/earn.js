// Who has won what. Listens to the ride, counts what the prizes in looks.js ask for, and remembers it: in the store under `prizes`, as
// { n: how far each has got, won: [keys], fresh: [won, and not looked at yet] }. Sends `prize` { key, row, id, name, how } once for each.
import { PRIZES, prizeOf } from './looks.js';
import { addPrizes } from './keep.js';

const list = (x) => (Array.isArray(x) ? [...new Set(x.filter((k) => PRIZES.some((p) => p.key === k)))] : []);

export class Earn {
  // record: () => what has been reached on each level, as the game keeps it. light: () => which light the mountain stands in. watched: the
  // autopilot rides, and what it earns is nobody's.
  constructor({ bus, store, record = () => ({}), light = () => '', watched = false }) {
    const old = store.get('prizes', null) || {};
    this.bus = bus; this.store = store; this.n = {}; this.won = list(old.won); this.fresh = list(old.fresh).filter((k) => this.won.includes(k));
    for (const p of PRIZES) { const v = +old.n?.[p.key]; this.n[p.key] = v > 0 && v < 1e9 ? v : 0; }
    this.now = { R: null, clean: true, get record() { return record(); }, get light() { return light(); } };
    this.run = []; this.sat = 0; this.left = false; // won and not yet shown on a results screen; whole seconds sat so far; something to write down
    if (!watched) bus.on('*', (name, e) => { if (name !== 'prize' && name !== 'ui') this.hear(name, e); });
    this.hear('load', {}); // medals won before there were prizes
  }
  has(key) { return !key || this.won.includes(key); }
  open(row, id) { return this.has(prizeOf(row, id)); }
  at(p) { return this.has(p.key) ? p.of : Math.min(this.n[p.key], p.of); }

  start(R) { this.now.R = R; this.now.clean = true; this.sat = 0; }
  hear(name, e) {
    if (name === 'crash' || (name === 'respawn' && e?.asked)) this.now.clean = false; // R is a way out of a fall, see goals.js
    for (const p of PRIZES) {
      if (this.has(p.key)) continue;
      const by = p.hear(name, e, this.now); if (!(by > 0)) continue;
      const was = this.n[p.key]; this.n[p.key] = p.most ? Math.max(was, by) : was + by;
      if (this.n[p.key] !== was) this.left = true;
      if (this.n[p.key] >= p.of) { this.won.push(p.key); this.fresh.push(p.key); this.run.push(p); this.save(); this.bus.emit('prize', { key: p.key, row: p.row, id: p.id, name: p.name, how: p.how }); }
    }
    if (this.left && (name === 'finish' || name === 'enough' || name === 'pause')) this.save();
  }
  // Every frame of a run: how long somebody has been sitting there.
  update(R) {
    const s = R.rest === 'sit' ? Math.floor(R.restT) : 0; if (s === this.sat) return;
    this.sat = s; if (s > 0) this.hear('sitting', { t: s });
  }
  take() { const r = this.run; this.run = []; return r; }
  // They have seen them: all, or only those that `of` says. What another tab won in the meantime is still new.
  look(of = () => true) { const seen = this.fresh.filter(of); if (!seen.length) return; this.fresh = this.fresh.filter((k) => !seen.includes(k)); this.save(); }
  // Another tab may have won something since, and nothing that was won may ever get lost.
  save() {
    const all = addPrizes(this.store.get('prizes', null), this); this.left = false; this.store.set('prizes', all);
    this.won = list(all.won); this.fresh = list(all.fresh); for (const p of PRIZES) this.n[p.key] = all.n[p.key] || 0;
  }
}
