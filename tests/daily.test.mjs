// The run of the day: which day it is, whether everybody gets the same mountain and a fair one, and what the game makes of it. The board has tests of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DAYMS, TURN, dayOf, startOf, tryOf, parOf, seedOf, totalOf } from '../js/days.js';
import { FROM, TABLE } from '../js/days-table.js';
import { KINDS, dayLevel, timeOf } from '../js/daily.js';
import { planCourse } from '../js/course.js';
import { cleanHill, printOf, samePrint, headOf } from '../js/wire.js';
import { CONDITIONS } from '../js/atmosphere.js';
import { LEVELS, levelOf } from '../js/levels.js';
import { Physics, blankState } from '../js/physics.js';
import { Autopilot } from '../js/autopilot.js';
import { Bus } from '../js/bus.js';
import { readLook } from '../js/looks.js';
import { build, check, ride, RIDERS, worst, text, FILE, NAMES } from '../tools/days.mjs';
import { MadeUp, taped } from './madeup.mjs';
globalThis.matchMedia ||= () => ({ matches: false, addEventListener() {} });

const DAYS = TABLE.length / 4, all = Array.from({ length: DAYS }, (_, i) => FROM + i), REMAKE = 'node tools/days.mjs --from=<today>';

test('a day begins at seven in the morning UTC, to the millisecond', () => {
  const at = Date.UTC(2026, 11, 28, 7); assert.equal(dayOf(at), 20815); assert.equal(dayOf(at - 1), 20814); assert.equal(startOf(20815), at); assert.equal(dayOf(startOf(20816) - 1), 20815);
  assert.equal(new Date(20815 * DAYMS).toISOString().slice(0, 10), '2026-12-28', 'the number is that of the date'); assert.equal(TURN, 7 * 3600e3);
});
test('the mountain says which day it belongs to, and can go wherever a mountain can', () => {
  for (const n of all) { const l = dayLevel(n), { seed, light } = l; assert.equal(seed, seedOf(n)); assert.equal(seed % 100000, n); assert.deepEqual(cleanHill({ level: l.id, seed, light }), { level: 'day', seed, light }); assert.equal(l.day, n); }
  assert.notEqual(JSON.stringify(dayLevel(FROM, 0)), JSON.stringify(dayLevel(FROM, 1)), 'another try is another mountain');
});
test('no kind of mountain, no country and no light comes two days running, and every kind once before any comes again', () => {
  const L = all.map((n) => dayLevel(n)), legs = (l) => KINDS.find((k) => k.id === l.kind).legs;
  for (let i = 1; i < L.length; i++) { assert.notEqual(L[i].kind, L[i - 1].kind); assert.notEqual(L[i].light, L[i - 1].light); assert(!legs(L[i]).some((x) => legs(L[i - 1]).includes(x)), `${L[i].kind} after ${L[i - 1].kind}`); }
  for (let i = 0; i + KINDS.length <= L.length; i += KINDS.length) assert.equal(new Set(L.slice(i, i + KINDS.length).map((l) => l.kind)).size, KINDS.length);
  for (const k of KINDS) { assert(k.about.length <= 32, k.about); assert(['blue', 'black', 'double'].includes(k.grade)); } for (const l of L.slice(0, 14)) assert(CONDITIONS.some((c) => c.id === l.light));
});
test('the same tricks in half the time count double', () => {
  const par = parOf(FROM); assert.equal(totalOf(24500, par, FROM), 24500); assert.equal(totalOf(24500, par / 2, FROM), 49000); assert.equal(totalOf(24500, par * 2, FROM), 12250); assert.equal(totalOf(0, 60, FROM), 0);
});

// ---- The table ----
test('the table: a fair try and a time for every day, as the tool wrote it, and no name twice in two months', async () => {
  const { mountainName } = await import('../js/hud.js'); assert.equal(FROM, 20815, 'days that have been are not renumbered'); assert.equal(DAYS % 1, 0); assert.match(TABLE, /^\d+$/); assert.equal(fs.readFileSync(FILE, 'utf8'), text(FROM, TABLE));
  for (const n of all) assert(parOf(n) >= 70 && parOf(n) <= 145, `day ${n}: ${parOf(n)} s`); assert(all.filter((n) => tryOf(n)).length > 10, 'some of them were not fair at the first try');
  const names = all.map((n) => mountainName(seedOf(n))); names.forEach((name, i) => assert(!names.slice(Math.max(0, i - NAMES), i).includes(name), `${name} on day ${FROM + i}`));
  for (const n of all.slice(-14)) { const l = dayLevel(n), p = planCourse(l.seed, l); assert.equal(timeOf(p), parOf(n), `day ${n} is not the mountain that the table was made for. If the generator has changed: ${REMAKE}`); assert(p.at(p.P, p.marks.finish) > 100, 'and its foot is above the sea'); }
  assert.deepEqual([tryOf(FROM - 1), parOf(FROM - 1), tryOf(FROM + DAYS), parOf(FROM + DAYS)], [0, 120, 0, 120], 'before and after it there is a mountain all the same');
});
test('the table reaches further than the next two weeks', (t) => {
  const left = FROM + DAYS - dayOf(Date.now()), how = `The table of the run of the day ends in ${left} days. Run node tools/days.mjs --days=${DAYS + 1096} until it says that it has them all, and release js/days-table.js`;
  assert(left >= 14, how); if (left < 180) t.diagnostic(how);
});
test('a mountain on which many fall in one place is found out', async () => {
  assert.equal(worst([{ falls: [100, 101] }, { falls: [114] }, { falls: [130] }]), 2, 'riders are counted, not falls, and only close together'); assert.equal(worst([{ falls: [] }]), 0);
  const n = all.find((d) => d > FROM && tryOf(d) === 1 && dayLevel(d).kind === 'timber-meadow'); assert.equal((await check(n, 0)).fair, false, `day ${n}`); assert.deepEqual(await check(n, 1), { n, k: 1, fair: true, par: parOf(n) });
});

// The mountains of fourteen days, one of each kind, as they were when they were written down: { n, k, print }. With GOLDEN=write they are written down anew.
const GOLDEN = new URL('./daily.golden.json', import.meta.url), MOVED = `The generator makes another mountain now than it did, so the one that people are riding today would change under them, and the ghosts on the board would ride through trees. Release this
so that it goes live just after 07:00 UTC, when a new day has begun: ${REMAKE}, and GOLDEN=write node --test tests/daily.test.mjs. Raising GEN in js/days.js in the middle of a day only turns pages of the old version away and hides
the old ghosts. It does not empty the board: what was ridden on the old mountain stays on it, above everybody, until the day turns.`;
const worlds = new Map(), stand = (n, k = tryOf(n)) => { const id = `${n}/${k}`; if (!worlds.has(id)) worlds.set(id, build(dayLevel(n, k))); return worlds.get(id); };
test('the mountains are the ones they were', async () => {
  const now = []; for (let n = 20815; n < 20815 + 14; n++) { const l = dayLevel(n), k = tryOf(n); now.push({ n, k, print: printOf(await build(l), l.id, l.light) }); }
  if (process.env.GOLDEN === 'write') fs.writeFileSync(GOLDEN, `[\n${now.map((d) => JSON.stringify(d)).join(',\n')}\n]\n`);
  const then = JSON.parse(fs.readFileSync(GOLDEN, 'utf8')); assert.equal(then.length, 14); assert.equal(new Set(then.map((d) => dayLevel(d.n).kind)).size, KINDS.length);
  now.forEach((d, i) => assert(d.k === then[i].k && samePrint(d.print, then[i].print), `Day ${d.n}. ${MOVED}`));
});
test('two riders get down the first three of them', async () => {
  for (const n of [20815, 20816, 20817]) { const w = await stand(n); for (const who of ['careful', 'human']) { const { result } = ride(w, RIDERS[who](w, 1)); assert(result, `${who} on day ${n}`); assert(result.time > parOf(n) * 0.6 && result.time < parOf(n) * 2, `${who} on day ${n}: ${result.time} s, measured by ${parOf(n)}`); } }
});

// ---- The game, without a picture, a sound or a page, and with a clock that can be set ----
const still = () => ({ steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() });
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : nothing), apply: () => nothing, construct: () => nothing, set: () => true });
const drawer = (first = {}) => { const data = { ...first }; return { data, get: (k, d) => data[k] ?? d, set: (k, v) => { data[k] = JSON.parse(JSON.stringify(v)); } }; };
const MORNING = startOf(20815) + 3600e3, MEDAL = { levels: { 'first-tracks': { done: [true, false, false], best: 900 } } };
async function game(query = '', { store = drawer(), at = MORNING, board = {}, book } = {}) {
  Object.assign(globalThis, { addEventListener() {}, removeEventListener() {}, innerWidth: 960, innerHeight: 540, devicePixelRatio: 1, requestAnimationFrame() {} });
  const page = { hidden: false, on: [], addEventListener(k, fn) { if (k === 'visibilitychange') this.on.push(fn); }, removeEventListener() {}, createElement: () => nothing, querySelector: () => null, head: nothing, documentElement: nothing, body: nothing, fonts: null }; globalThis.document = page;
  const { Game } = await import('../js/game.js'), clock = { now: at }, log = [], said = {}, bus = new Bus();
  const ui = new Proxy({ opening: [0, 0, 1], lobby: null, dial: { known: () => 'front', turn() {} }, talk: { show() {} } }, { get: (t, k) => (k in t ? t[k] : (...a) => { said[k] = a; log.push([k, ...a]); }) });
  const g = new Game({ canvas: { style: {} }, ui, input: { poll: still }, audio: nothing, bus, store, query: new URLSearchParams(query), book: book || (({ changed }) => new MadeUp({ now: () => clock.now, changed, ...board })) });
  const people = { list: [], add(o) { people.remove(o.id); const p = { R: blankState(), shown: true, faint: 0, posed: true, ...o }; people.list.push(p); return p; }, remove(id) { people.list = people.list.filter((p) => p.id !== id); } };
  Object.assign(g, { view: { light: nothing, terrain: nothing, cond: {}, setCondition(c) { this.cond = c; } }, forest: nothing, props: nothing, signs: nothing, rider: nothing, trails: nothing, particles: nothing, wall: nothing, others: people, expose() {}, photograph: () => 'photo', tier: 'low', loaded: true, gov: { stuck: 0 }, life: [g.ghost] });
  // A mountain goes up at once. How it is drawn is nobody's business here, so days other than the first get that of the first.
  const put = async () => { const { level } = g, w = await stand(level.day ? 20815 : 20820, 0); g.world = { ...w, plan: Object.assign(Object.create(w.plan), { seed: g.seed }) }; g.ride = new Physics(g.world, bus); g.demo = new Physics(g.world, g.demoBus); g.pilot = new Autopilot(g.world, { seed: 1 }); g.chase.setWorld(g.world); g.cinema.setWorld(g.world); g.R = g.demo.state; g.on = level; g.busy = false; };
  let raised = 0; g.raise = async () => { raised++; await put(); }; await put();
  return { g, bus, ui, said, log, clock, page, store, people, get raised() { return raised; }, notes: () => log.filter(([k]) => k === 'note').map(([, t]) => t), done: (score, time = 100) => { g.finished({ score, time, tricks: [] }); g.results(); return said.results[1]; }, look: (hidden) => { page.hidden = hidden; for (const fn of page.on) fn(); } };
}
const settle = () => new Promise((r) => setTimeout(r, 5));

test('whose turn it is on the title: the day only once a day, for those who have got somewhere, or by a link', async () => {
  const up = async (query, store, before = () => {}) => { const s = await game(query, { store: drawer(store) }); before(s.g); s.g.title(); return [s.said.title[0].today.up, s.g.level.id]; };
  assert.deepEqual(await up('', {}), [false, 'first-tracks'], 'nobody begins on it'); assert.deepEqual(await up('', MEDAL), [true, 'day'], 'and its mountain is the one behind the title'); assert.deepEqual(await up('day', {}), [true, 'day']); assert.deepEqual(await up('day=2026-12-01', {}), [true, 'day']);
  assert.deepEqual(await up('level=old-growth', MEDAL), [false, 'old-growth']); assert.deepEqual(await up('seed=5', MEDAL), [false, 'free']); assert.deepEqual(await up('day&level=old-growth', {}), [false, 'old-growth'], 'one of them at most');
  { const { g } = await game('level=day&seed=5'); assert.deepEqual([g.level.day, g.seed], [20815, seedOf(20815)], 'everybody rides the same one, whatever the address says'); }
  assert.equal((await up('', MEDAL, (g) => { g.book.seen = 20815; }))[0], false, 'looked at'); assert.equal((await up('', MEDAL, (g) => { g.book.days[20815] = { score: 1, time: 100, total: 1 }; }))[0], false, 'ridden');
  const { g, said } = await game('', { store: drawer(MEDAL) }); g.title(); const { today } = said.title[0]; assert.equal(today.level.day, 20815); assert.equal(today.level.id, 'day'); assert.equal(today.level.mountain, g.mountainOf(seedOf(20815))); assert.equal(today.day.board.state, 'ok'); assert.equal(said.title[0].levels[0].day, undefined); assert.deepEqual(g.book.log, ['peek'], 'the title only has a look');
  g.brief(levelOf('old-growth')); g.drop(); assert(g.book.log.includes('see'), 'whoever rides something else has seen it as well'); g.title(); assert.equal(said.title[0].today.up, false);
});
test('its briefing: who has been down it, and what is pressed on it goes to the board', async () => {
  const { g, said, log } = await game('', { store: drawer(MEDAL) }); g.title(); await g.action('level', 'day'); assert.equal(g.state, 'brief'); const [b] = said.brief; assert.equal(b.level.id, 'day'); assert.equal(b.seed, seedOf(20815)); assert.equal(b.condition, dayLevel(20815).light); assert.equal(b.day.board.rows.length, 6); assert(b.day.seen); assert.deepEqual(b.goals, []); assert.deepEqual(g.book.log, ['peek', 'see', 'open']);
  await g.action('beside', 'pip'); assert.equal(g.book.wish, 'pip'); assert.equal(log.at(-1)[0], 'news', 'only the board is written anew'); assert.equal(log.at(-1)[1].n, 20815); await g.action('sign', 'Ada'); assert.equal(g.book.name, 'Ada'); await g.action('sign', ''); assert.equal(g.book.name, ''); await g.action('rename'); assert.equal(g.book.name, null);
  await g.action('level', 'old-growth'); assert.equal('day' in said.brief[0], false, 'no other one knows of it'); const n = log.length; g.book.changed(); assert.equal(log.length, n, 'and news does not concern them'); g.drop(); g.book.changed(); assert.equal(log.filter(([k]) => k === 'news').length, 4, 'nor anybody who rides');
});
test('a run counts for the day on which it left the gate, in numbers as the board has them, and is not written down among the levels', async () => {
  const s = await game('day', { store: drawer({ bests: { 7: 90000 } }) }), { g, store, clock, said } = s; g.title(); g.brief(g.today()); g.drop(); clock.now = startOf(20816) + 5e3; g.advance(1 / 60);
  const all = s.done(20000.4, 100.126), { handed } = g.book; assert.deepEqual([handed.n, handed.score, handed.time, handed.gear], [20815, 20000, 100.13, 'board']); assert.equal(typeof handed.look, 'string'); assert.equal(handed.states.length, 2, 'the tape'); assert.equal(readLook(handed.look).joy, g.settings.look.joy);
  assert.deepEqual([all.best, all.isNew, all.day.run.total, all.day.turned, all.day.n], [0, true, totalOf(20000, 100.13, 20815), true, 20815]); assert.equal(store.data.levels, undefined); assert.deepEqual(store.data.bests, { 7: 90000 }); assert.equal(g.record.day, undefined);
  const { day } = said.results[1]; g.book.name = 'Ada'; g.book.changed(); assert.notEqual(g.told[1].day, day, 'what comes in later is shown'); assert.equal(said.news[0].ask, null); assert.equal(said.news[0].run.total, day.run.total);
});
test('the best of the day is what there is to beat, and a worse run is no record', async () => {
  const s = await game('day'), { g, said } = s; g.brief(g.today()); g.drop(); s.done(20000); const best = totalOf(20000, 100, 20815); await g.action('restart'); assert.equal(g.state, 'run'); const all = s.done(500); assert.deepEqual([all.best, all.isNew, all.day.run.was], [best, false, best]); g.title(); assert.equal(said.title[0].today.level.best, best); g.brief(g.today()); assert.equal(said.brief[0].best, best);
});
test('what the autopilot rides on it is worth nothing', async () => {
  const s = await game('day&bot'), { g } = s; g.brief(g.today()); g.drop(); for (let n = 0; g.state === 'run' && n < 60 * 300; n++) g.advance(1 / 60); assert.equal(g.state, 'results'); assert(!g.book.log.includes('finish')); assert(!g.book.log.slice(2).includes('see')); assert.equal(s.said.results[1].day, undefined); assert.equal(s.store.data.levels, undefined);
});
test('the day turns: the title and the briefing change, and nobody is pulled off a mountain', async () => {
  const next = startOf(20816) + 1, word = 'A new day, a new mountain';
  { const s = await game('day'); s.g.title(); s.look(true); s.clock.now = next; s.look(false); await settle(); assert.equal(s.said.title[0].today.level.day, 20816); assert.equal(s.g.level.day, 20816); assert.equal(s.raised, 1, 'and it goes up behind the title'); assert.deepEqual(s.notes(), [word]); s.look(false); assert.equal(s.notes().length, 1, 'said once'); }
  { const s = await game(''); s.g.title(); s.clock.now = next; s.look(false); assert.equal(s.said.title[0].today.level.day, 20816); assert.equal(s.raised, 0, 'another one stands there: it stays'); assert.equal(s.g.level.id, 'first-tracks'); }
  { const s = await game('day'); s.g.brief(s.g.today()); s.look(true); s.clock.now = next; s.look(false); await settle(); assert.equal(s.said.brief[0].level.day, 20816); assert.equal(s.said.brief[0].seed, seedOf(20816)); assert.equal(s.raised, 1); assert.deepEqual(s.notes(), [word]); }
  { const s = await game('day'); s.g.brief(s.g.today()); s.clock.now = next; await s.g.action('start'); assert.equal(s.g.state, 'brief', 'nobody sets off on yesterday\'s'); assert.equal(s.said.brief[0].level.day, 20816); assert.deepEqual(s.notes(), [word]); await settle(); await s.g.action('start'); assert.equal(s.g.state, 'run'); assert.equal(s.g.level.day, 20816); }
  { const s = await game('day'); s.g.brief(s.g.today()); s.g.drop(); s.clock.now = next; s.look(true); assert.equal(s.g.state, 'pause'); s.look(false); s.g.book.changed(); assert.equal(s.g.state, 'pause'); s.g.resume(); s.g.advance(1 / 60); assert.equal(s.g.level.day, 20815); assert.deepEqual(s.notes(), []); s.done(900); s.look(false); s.g.book.changed(); assert.equal(s.g.state, 'results'); assert.equal(s.g.level.day, 20815); assert.equal(s.raised, 0);
    await s.g.action('restart'); assert.equal(s.g.state, 'brief', 'again is today\'s mountain'); assert.equal(s.g.level.day, 20816); assert.deepEqual(s.notes(), [word]); assert.equal(s.raised, 1); }
  { const s = await game('level=old-growth'); s.g.brief(levelOf('old-growth')); const n = s.log.length; s.clock.now = next; s.look(false); assert.equal(s.log.length, n, 'the briefing of a level has nothing to do with it'); }
  { const s = await game('day'); s.g.title(); s.clock.now = next; s.g.book.changed(); await settle(); assert.equal(s.g.level.day, 20816, 'and the same when it is the server that knows better which day it is'); }
});
test('from its briefing into a room: that one gets a level, and the day stays with us', async () => {
  const { Together } = await import('../js/together.js'), { g } = await game('day'), t = Object.assign(Object.create(Together.prototype), { game: g }), want = levelOf('first-tracks'); g.brief(g.today());
  for (const hill of [t.hillOf(g.level), t.stands]) assert.deepEqual(hill, { level: want.id, seed: want.seed, light: want.light }); g.brief(levelOf('old-growth')); assert.equal(t.stands.level, 'old-growth');
});
test('the levels know nothing of it', () => { assert(!LEVELS.some((l) => l.id === 'day')); assert.equal(levelOf('day'), LEVELS[0]); });

test('beside a ghost: the one of the board on the first run, oneself when asked for, nobody when one rides alone', async () => {
  const { states } = taped(await stand(20815, 0), { seed: 3 }), s = await game('day', { board: { states } }), { g, people } = s, on = () => people.list.map((p) => p.name); g.brief(g.today()); g.drop(); g.advance(1 / 60); assert.deepEqual(on(), ['Maja']); assert(people.list[0].shown); s.done(20000);
  await g.action('restart'); assert.deepEqual(on(), ['Maja']); g.finished({ score: 50, time: 100, tricks: [] }); g.results(); g.book.tape.states = states; await g.action('beside', 'me'); await g.action('restart'); assert.deepEqual(on(), ['You']); g.title(); await g.action('level', 'day'); await g.action('beside', null); await g.action('start'); assert.deepEqual(on(), []);
  await g.action('beside', 'maja'); await g.action('restart'); assert.deepEqual(on(), ['Maja']); g.title(); g.brief(levelOf('old-growth')); await settle(); g.drop(); assert.deepEqual(on(), [], 'nobody on another level'); g.advance(1 / 60); assert.equal(g.ghost.tape.length, 0, 'and nothing is taped there');
  assert(headOf(states[0]).at < 100);
});
