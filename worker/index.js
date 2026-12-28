// The server behind "Ride together" and the board of the day, and only that: wrangler.jsonc sends it nothing but /room/... and /day/..., the page and js/ are served without it.
//   GET /room/new    opens a room and goes in      GET /room/BCDF    goes into that one      both as WebSockets
//   /day/...         the run of the day, see boards.js
// Whoever cannot be let in still gets a socket, which closes at once with the reason: a page cannot see any other kind of answer.
import { newCode, cleanCode, CLOSED } from '../js/wire.js';
import { addressOf } from './limits.js';
import { boards } from './boards.js';
export { Room } from './room.js';
export { Day } from './day.js';
export { Board } from './board.js';

// Where the game may be played from. Without the s as well: wrangler dev writes the real address into the Origin, but as it is served here.
const HOMES = /^https?:\/\/coldsmoke\.n8builds\.(dev|workers\.dev)$/, LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;
const say = (status, text) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
const no = (why) => { const { 0: theirs, 1: ours } = new WebSocketPair(); ours.accept(); ours.close(why, ''); return new Response(null, { status: 101, webSocket: theirs }); };

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url), m = /^\/room\/(new|[A-Za-z0-9]{4})$/.exec(pathname), from = request.headers.get('origin') || '';
    if (pathname.startsWith('/day/')) return boards(request, env, ctx, HOMES.test(from) || LOCAL.test(from));
    if (!m || request.method !== 'GET') return say(404, 'Not here.');
    if (!HOMES.test(from) && !LOCAL.test(from)) return say(403, 'Only from the game itself.'); // browsers always say where a socket is opened from
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return say(426, 'This is for the game.');
    const open = m[1] === 'new', code = open ? '' : cleanCode(m[1]); if (!open && !code) return no(CLOSED.none);
    const may = await env.DAY.get(env.DAY.idFromName('day')).ask(open ? 'open' : 'try', addressOf(request.headers.get('cf-connecting-ip')));
    if (may !== 'yes') return no(may === 'day' ? CLOSED.day : CLOSED.fast);
    for (let i = 0; i < (open ? 5 : 1); i++) {
      const name = code || newCode(crypto.getRandomValues(new Uint32Array(4))), headers = new Headers(request.headers); headers.delete('x-new'); if (open) headers.set('x-new', '1');
      const answer = await env.ROOM.get(env.ROOM.idFromName(name)).fetch(new Request(new URL('/room/' + name, request.url), { headers }));
      if (answer.status === 101) return answer;
      if (answer.status === 429) return no(CLOSED.full);
    }
    return no(open ? CLOSED.over : CLOSED.none);
  },
};
