// Boot: find the page's parts, wire them together, start the game.
import { Bus } from './bus.js';
import { UI } from './hud.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { Game } from './game.js';

// Storage can be missing or forbidden inside an embedded page. Then things are remembered only until the page is closed: `kept` also
// travels to the next version of the page when a new one is published while this one is open (claude.ai offers `claude.hot` for that).
const hot = globalThis.claude?.hot, kept = {};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('coldsmoke.' + k)) ?? kept[k] ?? d; } catch { return kept[k] ?? d; } },
  set(k, v) { kept[k] = v; try { localStorage.setItem('coldsmoke.' + k, JSON.stringify(v)); } catch { /* not remembered */ } },
};
Object.assign(kept, await new Promise((go) => { if (hot?.ready) { hot.ready(go); setTimeout(go, 1500); } else go(hot?.data); }));
hot?.snapshot?.(() => kept);

const bus = new Bus(), input = new Input(document.body), ui = new UI(document.getElementById('ui'), bus, input), audio = new GameAudio(bus);
export const game = new Game({ canvas: document.getElementById('view'), ui, input, audio, bus, store, query: new URLSearchParams(location.search) });
export const booted = game.boot().catch((e) => { game.fail(e); throw e; });
