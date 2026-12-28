// What is remembered from one visit to the next: how to read it, whatever state it is in, and how to add up what two open tabs know.
// Nothing in here touches the storage, see store in main.js and keep() in game.js.

const plain = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const list = (x) => (Array.isArray(x) ? x : []);
const num = (x) => (Number.isFinite(x) && x > 0 ? x : 0);

// Settings that make no sense count as never set. checks: for each name what it may be, on top of being the same kind of thing as the default.
export function settingsFrom(saved, defaults, checks = {}) {
  const out = { ...defaults, ...plain(saved) };
  for (const k in out) if ((k in defaults && typeof out[k] !== typeof defaults[k]) || (checks[k] && !checks[k](out[k]))) { if (k in defaults) out[k] = defaults[k]; else delete out[k]; }
  return out;
}

// Every goal that either has reached and the better score of the two, for each level.
export function addLevels(a, b) {
  a = plain(a); b = plain(b); const out = {};
  for (const id in { ...a, ...b }) {
    const p = plain(a[id]), q = plain(b[id]), one = list(p.done), two = list(q.done);
    out[id] = { ...p, ...q, done: Array.from({ length: Math.max(3, one.length, two.length) }, (_, i) => one[i] === true || two[i] === true), best: Math.max(num(p.best), num(q.best)) };
    const far = Math.max(num(p.far), num(q.far)); if (far) out[id].far = far; else delete out[id].far; // metres, on the run that never ends
  }
  return out;
}
export function addBests(a, b) {
  a = plain(a); b = plain(b); const out = {};
  for (const k in { ...a, ...b }) { const best = Math.max(num(a[k]), num(b[k])); if (best) out[k] = best; }
  return out;
}
// The runs of the day: { key, name, asked, seen, days: { [n]: { score, time, total, id, sent } } }, see daybook.js. The better run of each day, and what the server has had of it from either;
// about the rest b has the last word, if it says anything. Three days are kept.
export function addDays(a, b) {
  a = plain(a); b = plain(b); const p = plain(a.days), q = plain(b.days), days = {}, day = (x) => (Number.isInteger(x) && x > 0 ? x : 0), at = (x) => (Number.isFinite(x) && x >= 0 ? x : -1);
  const run = (x) => (at(plain(x).total) >= 0 && at(x.score) >= 0 && at(x.time) > 0 ? { score: x.score, time: x.time, total: x.total, id: /^[0-9a-f]{16}$/.test(x.id) ? x.id : '', sent: at(x.sent) } : null); // sent -1: nothing yet
  for (const n of [...new Set([...Object.keys(p), ...Object.keys(q)])].filter((k) => /^\d{5}$/.test(k)).sort().slice(-3)) {
    const x = run(p[n]), y = run(q[n]), best = !x || (y && y.total >= x.total) ? y : x; if (best) days[n] = { ...best, id: y?.id || x?.id || '', sent: Math.max(x?.sent ?? -1, y?.sent ?? -1) };
  }
  const key = [b.key, a.key].find((k) => typeof k === 'string' && /^[0-9a-f]{32}$/.test(k)) || '', name = [b.name, a.name].find((k) => typeof k === 'string') ?? null; // null: never answered, '': no name wanted
  return { key, name, asked: day(b.asked) || day(a.asked), seen: day(b.seen) || day(a.seen), days };
}
// What has been won in either of the two and how far each prize has got. a: what the storage holds, b: what this tab knows. New in the wardrobe
// is what is new here, and what the other one has won meanwhile. Prizes this version has never heard of stay where they are.
export function addPrizes(a, b) {
  a = plain(a); b = plain(b); const p = plain(a.n), q = plain(b.n), n = {}, text = (x) => list(x).filter((k) => typeof k === 'string'), mine = text(b.won);
  for (const k in { ...p, ...q }) n[k] = Math.max(num(p[k]), num(q[k]));
  return { n, won: [...new Set([...mine, ...text(a.won)])], fresh: [...new Set([...text(b.fresh), ...text(a.fresh).filter((k) => !mine.includes(k))])] };
}
// Settings are not added up: the last word counts, but only about what was changed here. saved: what the storage holds, had: how these were
// when they were last read or written (see marks).
export function addSettings(saved, now, had) {
  const out = { ...plain(saved) };
  for (const k in now) if (JSON.stringify(now[k]) !== had[k]) out[k] = now[k];
  return out;
}
export const marks = (settings) => Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, JSON.stringify(v)]));
export const addMoves = (a, b) => [...new Set([...list(a), ...list(b)].filter((m) => typeof m === 'string'))];
