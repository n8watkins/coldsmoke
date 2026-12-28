// The way to the board of the day, from index.js. What each question is answered with is in ARCHITECTURE.md; the board itself is board.js.
//   GET /day/20815             the board                      GET /day/20815/<id>/<rev>   the ghost of one run on it
//   POST /day/20815            a run is handed in             POST /day/20815/hush, /off  the owner takes names or runs off (tools/board.mjs)
// A day that is not today or one of the two before is turned away in here, so nobody can have boards made for days that they think up.
import { LETTER } from '../js/standings.js';
import { DAYMS, LATE, dayOf, startOf } from '../js/days.js';
import { houseOf } from './limits.js';

const BACK = 2, FRESH = { 'cache-control': 'public, max-age=60' }, EVER = { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=86400, immutable' };
const json = (o, status = 200, more) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...more } });
// What this data centre remembers. It is only there to save work: on workers.dev there is none, and whatever goes wrong with it is nobody's business.
const recall = async (key) => { try { return await caches.default.match(key); } catch { return undefined; } };
const remember = async (key, r) => { try { await (r ? caches.default.put(key, r) : caches.default.delete(key)); } catch { /* so be it */ } };
const same = async (a, b) => { const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))))); let d = 0; x.forEach((v, i) => { d |= v ^ y[i]; }); return d === 0; }; // takes as long whatever is wrong with it

// home: the page that asks is the game itself.
export async function boards(request, env, ctx, home) {
  try { return await answer(request, env, ctx, home); } catch (e) { console.error('day', String(e)); return json({ why: 'off' }, 503); }
}
async function answer(request, env, ctx, home) {
  if (env.BOARD_OFF || !env.BOARD) return json({ why: 'off' }, 503); // "vars": { "BOARD_OFF": "1" } in wrangler.jsonc
  const { origin, pathname } = new URL(request.url), now = Date.now(), today = dayOf(now), m = /^\/day\/(\d{5})(?:\/([0-9a-f]{16})\/(\d{1,8})|\/(hush|off))?$/.exec(pathname), n = +m?.[1], { method } = request;
  if (!m || n > today || n < today - BACK) return json({ why: 'day', today }, 404);
  const [, , id, rev, what] = m, key = new Request(origin + '/day/' + n + (id ? `/${id}/${rev}` : '')), board = () => env.BOARD.get(env.BOARD.idFromName(String(n)));

  if (method === 'GET' && !what) {
    const had = await recall(key); if (had) return had; let r;
    if (id) { const B = await board().ghost(id, +rev); if (!B) return json({ why: 'gone' }, 404); r = new Response(B, { headers: EVER }); } else r = json(await board().view(n), 200, FRESH);
    ctx.waitUntil(remember(key, r.clone())); return r;
  }
  if (method !== 'POST' || id) return json({ why: 'what' }, 405);
  if (what) { // not there at all as long as the owner has not set a key: npx wrangler secret put OWNER_KEY
    if (!env.OWNER_KEY) return json({ why: 'what' }, 404); if (!await same(request.headers.get('authorization') || '', 'Bearer ' + env.OWNER_KEY)) return json({ why: 'from' }, 403);
    let ids = [], all = false; try { const m = await request.json(); ids = [m.id].flat().filter((s) => /^[0-9a-f]{16}$/.test(s)); all = m.all === true; } catch { /* nobody, then */ }
    const done = ids.length ? await board().own(n, what, ids, all) : 0; if (!done) return done === null ? json({ why: 'full' }, 503) : json({ why: 'gone' }, 404); ctx.waitUntil(remember(key)); return json({ done });
  }
  if (!home) return json({ why: 'from' }, 403);
  if (now >= startOf(n + 1) + LATE) return json({ why: 'over', today }, 410); // whoever left the gate before the turn has half an hour to get down
  const size = +request.headers.get('content-length'); if (!(size > 0 && size <= LETTER)) return json({ why: 'size' }, 413);
  const B = new Uint8Array(await request.arrayBuffer()); if (B.length > LETTER) return json({ why: 'size' }, 413);
  const { status, text } = await board().hand(n, houseOf(request.headers.get('cf-connecting-ip')), B);
  if (status === 200) ctx.waitUntil(remember(key, json(text.slice(text.indexOf('"board":') + 8, -1), 200, FRESH))); // so whoever looks next, here, sees the new one
  return json(text, status);
}
