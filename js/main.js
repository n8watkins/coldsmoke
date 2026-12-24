// Boot: find the page's parts, wire them together, start the game.
import { Bus } from './bus.js';
import { UI } from './hud.js';
import { Input } from './input.js';
import { GameAudio } from './audio.js';
import { Game } from './game.js';

// Storage can be missing or forbidden inside an embedded page. Then nothing is remembered, and nothing breaks.
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('coldsmoke.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('coldsmoke.' + k, JSON.stringify(v)); } catch { /* not remembered */ } },
};

const bus = new Bus(), input = new Input(document.body), ui = new UI(document.getElementById('ui'), bus, input), audio = new GameAudio(bus);
export const game = new Game({ canvas: document.getElementById('view'), ui, input, audio, bus, store, query: new URLSearchParams(location.search) });
export const booted = game.boot().catch((e) => { game.fail(e); throw e; });
