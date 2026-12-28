// A board of the day with made-up people on it, and tapes from the autopilot: for the tests, and for looking at it in a browser without a server. It has the
// shape of js/daybook.js and answers at once. Day after day the same six have been down, and the best of them has a ghost if it was given one.
import { Physics } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { Ghost } from '../js/ghost.js';
import { dayOf, parOf, totalOf } from '../js/days.js';

// One ride, and the tape of it as the game would write it. control(R, dt) holds the keys, look(R, ph) sees every frame.
export function taped(world, { control, seed = 1, dt = 1 / 60, limit = 460, look = () => {}, gear = 'board', ...o } = {}) {
  const bus = new Bus(), ph = new Physics(world, bus), R = ph.state, tape = new Ghost({}), pilot = new Autopilot(world, { seed, ...o }); let result = null, states = null;
  bus.on('finish', (r) => { result = r; states = tape.end(R); }); R.gear = gear; ph.reset(); ph.start(); tape.start();
  for (let i = 0; i < limit / dt && !result; i++) { ph.step(control ? control(R, dt) : pilot.control(R, dt), dt); tape.take(R); look(R, ph); }
  return { states: states || tape.tape, result, R };
}

export const PEOPLE = [['Maja', 71200, 96], ['Sunny Fox', 48900, 101], ['', 35250, 118], ['Pip', 33800, 124], ['Icy Owl', 21040, 140], ['Tom', 9900, 171]];
export class MadeUp {
  constructor({ now = Date.now, changed = () => {}, states = null, look = 0, gear = 'board', name = 'Maja' } = {}) { Object.assign(this, { now, changed, guest: states && { id: 'maja', name, look, gear, me: false, states }, days: {}, log: [], seen: null, wish: undefined, name: null, tape: null, last: null }); }
  get n() { return dayOf(this.now()); }
  peek() { this.log.push('peek'); }
  open() { this.log.push('open'); }
  see() { this.log.push('see'); this.seen = this.n; }
  finish(run) {
    this.log.push('finish'); this.handed = run; const { n, score, time, look, gear, states } = run, was = this.days[n]?.total || 0, total = totalOf(score, time, n), fresh = total > was;
    if (fresh) { this.days[n] = { score, time, total }; this.tape = { id: 'me', name: this.name || '', look, gear, me: true, states }; }
    this.last = { n, run: { score, time, total, percent: Math.round((parOf(n) / time - 1) * 100), fresh, was } }; return { total, was, fresh };
  }
  sign(name) { this.log.push('sign'); this.name = name; this.changed(); }
  rename() { this.log.push('rename'); this.name = null; this.changed(); }
  choose(id) { this.log.push('choose'); this.wish = id; this.changed(); }
  ghost() { return this.wish === null ? null : this.wish === 'me' || !this.guest ? this.tape : this.guest; }
  rows(n) {
    const own = this.days[n], all = PEOPLE.map(([name, total, time]) => ({ id: name.toLowerCase() || 'nobody', name, total, time, you: false })); if (own) all.push({ id: 'me', name: this.name || '', total: own.total, time: own.time, you: true });
    return all.sort((a, b) => b.total - a.total).map((r, i) => ({ ...r, place: i + 1 }));
  }
  of(n) { const rows = this.rows(n), you = rows.find((r) => r.you), own = this.days[n], g = this.ghost(); return { n, seen: this.seen === n, mine: own ? { ...own, place: you.place } : null, board: { state: 'ok', why: '', of: rows.length, rows }, beside: g && (g.me ? { id: 'me' } : { id: g.id, place: 1, name: g.name, total: PEOPLE[0][1] }), yesterday: null }; }
  state() { return this.of(this.n); }
  result() { const { n, run } = this.last, day = this.of(n), at = day.board.rows.findIndex((r) => r.you); return { ...day, run, above: day.board.rows[at - 1] || null, below: day.board.rows[at + 1] || null, ask: this.name === null ? 'Frosty Otter' : null, refused: false, turned: n !== this.n }; }
}
