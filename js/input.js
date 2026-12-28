// Keyboard, gamepad and touch, folded into one small object the game reads once per frame.
//
// Grabs sit in the same place on every device, so the hand that learned one knows the others:
// left indy, down melon, right mute, up tail (J K L I, a four-way slide on touch, X / RB / B / Y on a pad).
import { clamp } from './math.js';

// Physical key positions (`code`), so WASD is the same shape on every keyboard layout. What is printed on the keys is another matter,
// see `printed`.
const HOLD = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', ShiftLeft: 'boost', ShiftRight: 'boost', KeyF: 'back',
  KeyJ: 'indy', KeyK: 'melon', KeyL: 'mute', KeyI: 'tail',
  KeyZ: 'indy', KeyX: 'melon', KeyC: 'mute', KeyV: 'tail',
  KeyY: 'indy',                  // where a German keyboard has its Z, for as long as we do not know that it is one
};
const TAP = { Enter: 'confirm', NumpadEnter: 'confirm', Escape: 'pause', KeyP: 'pause', KeyR: 'reset', KeyQ: 'camera', KeyG: 'wave', KeyH: 'moves' };
const MENU = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', Escape: 'back', KeyP: 'back', KeyH: 'moves', KeyQ: 'turnleft', KeyE: 'turnright',
};
const GRABS = ['indy', 'melon', 'mute', 'tail'];
const STEER = { left: 1, right: 1, up: 1, down: 1 };
// The letters that sit elsewhere on German and on French keyboards, and the languages that are mostly typed on those.
const LAYOUTS = [
  { speak: /^(de|cs|sk|sl|hr|hu|fr-CH)\b/i, keys: { KeyY: 'Z', KeyZ: 'Y' } },
  { speak: /^(fr(?!-C[AH])|nl-BE)\b/i, keys: { KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', KeyM: ',' } },
];

// Standard gamepad mapping.
const PAD = { jump: 0, mute: 1, indy: 2, tail: 3, melon: 5, talk: 6, boost: 7, up: 12, down: 13, left: 14, right: 15 };
const PAD_TAP = [[0, 'confirm'], [9, 'pause'], [8, 'reset'], [4, 'camera'], [10, 'wave']];
const PAD_MENU = [[0, 'confirm'], [9, 'start'], [1, 'back'], [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'], [4, 'turnleft'], [5, 'turnright'], [11, 'radio']];
const PAD_DIAL = 11, HELD = 300; // the radio's button, and how long it is down before that is a hold and not a press

// Keyboard steering: full lock in about a tenth of a second, let go in half that.
const ATTACK = 9, RELEASE = 17;

const curve = (v, dead, full, pow) => {
  const a = Math.abs(v);
  return a <= dead ? 0 : Math.sign(v) * Math.min(1, (a - dead) / (full - dead)) ** pow;
};
// Thumbs move in arcs, so a hard turn always leaks a little up or down: the dead zone on pitch widens with the turn.
export const stickSteer = (x) => curve(x, 0.12, 0.94, 1.35);
export const stickPitch = (x, y) => curve(y, 0.16 + 0.2 * Math.abs(x), 0.94, 1.35);

const larger = (a, b) => (Math.abs(b) > Math.abs(a) ? b : a);

export class Input {
  // `target` is the element that should own the keyboard. Keys are heard on the window, but inside a page
  // embedded in another one they only arrive once something in here has been clicked, so a press takes focus.
  constructor(target = window) {
    this.out = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, back: false, pressed: new Set() }; // back: a look over the shoulder
    this.stamp = {};             // code -> when it went down (0 = up), so the latest of two opposite keys wins
    this.count = 0;
    this.blip = { jump: false, boost: false };  // pressed since the last poll, in case it is already up again
    this.keySteer = 0; this.keyPitch = 0;
    this.taps = new Set();       // one-shots since the last poll
    this.touch = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, back: false };
    this.pads = 0;               // connected gamepads; no polling at all until there is one
    this.padHeld = 0;            // button bits last seen
    this.padIgnore = 0;          // buttons still down from a menu: they count again once released
    this.padNav = { cmd: null, at: 0, wait: false };
    this.last = performance.now();
    this._menu = null;
    this._device = matchMedia('(hover: none) and (pointer: coarse)').matches ? 'touch' : 'keyboard';
    this.wasd = false;           // steering with the left hand (then grabs are J K L I) or on the arrows (then Z X C V)
    this.onDevice = null;        // called with the new device when the player switches, and when we learn more about their keys
    // A first guess, until the browser or the first key pressed knows better. Most browsers tell only the page that was opened, not one inside it.
    this.letters = LAYOUTS.find((l) => l.speak.test(navigator.language))?.keys || {};
    navigator.keyboard?.getLayoutMap?.().then((map) => { this.letters = {}; for (const [code, key] of [...map, ...map]) this._learn(code, key); this.onDevice?.(this._device); }, () => {});
    this.onMute = null;          // called when the key for it goes down, whatever the game is busy with
    this.onDial = null;          // called with true when the radio's button has been held, and with false when it comes up after that
    this.dial = null;            // the radio's button while it is down: { by, held, timer }
    this.aim = null;             // for a menu that is pointed at: it gets the stick's x and y, in place of 'up' 'down' 'left' 'right'
    this.stick = [0, 0];         // the other stick, which points at a station while a pad's radio button is held on the ride
    this.onTalk = null;          //called with true when the key for talking goes down and with false when it comes up, in menus as well; and with the time of the key, by the clock of the page
    this.talk = { key: false, pad: false }; // what holds it down at the moment

    const on = (name, fn, opts) => addEventListener(name, fn, opts);
    on('keydown', (e) => this._down(e));
    on('keyup', (e) => this._up(e));
    // Keys released while the page is not looking never send keyup. And nobody can ride without looking, so ask for a pause.
    on('blur', () => this.away());
    on('pagehide', () => { this.release(); this.hush(); });
    // The menu of the right mouse button takes the keyup for itself as well, and the page is told nothing. A finger that rests somewhere has none that does.
    on('contextmenu', (e) => { if (!e.defaultPrevented && this.device !== 'touch') { this.release(); this.hush(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.release(); this.hush(); } });
    on('pointerdown', (e) => { this.device = e.pointerType === 'touch' ? 'touch' : 'keyboard'; }, { capture: true, passive: true });
    target.addEventListener('pointerdown', () => { if (!document.hasFocus()) window.focus(); });
    const count = () => { this.pads = this._list().filter(Boolean).length; if (this._menu) this._watchPad(); };
    on('gamepadconnected', count);
    on('gamepaddisconnected', () => { count(); this._talk('pad', false); if (this.device === 'gamepad') this.away(); });
    count();
  }

  // The last device used: 'keyboard' (or mouse), 'gamepad' or 'touch'.
  get device() { return this._device; }
  set device(d) { if (d !== this._device) { this._device = d; this.onDevice?.(d); } }

  // What the player's own keyboard has where an American one has this letter. The game goes by position, so what the screens say has to go by this.
  printed(letter) { return this.letters[`Key${letter}`] || letter; }
  _learn(code, key, shift) {
    const us = /^Key(.)$/.exec(code)?.[1], is = String(key).toUpperCase();
    // Keyboards for other alphabets have the American letters on them as well, and signs in places of their own: a ' on the Hebrew W, a ; on
    // the Greek Q. So a sign counts only where a usual layout has it, or on a keyboard known to be another one. With Shift it says nothing.
    const usual = LAYOUTS.find((l) => l.keys[code] === is), sign = !shift && /^[\p{P}\p{S}]$/u.test(is) && (usual || Object.keys(this.letters).length);
    if (!us || !(sign || /^\p{Script=Latin}$/u.test(is)) || is === this.printed(us)) return;
    // One key is enough to know the usual layouts by, and to know that a guess was wrong.
    this.letters = usual?.keys || (is === us ? {} : { ...this.letters, [code]: is });
    this.onDevice?.(this._device);
  }

  // While a menu is open it receives 'up' 'down' 'left' 'right' 'confirm' 'back' 'moves' 'start' 'turnleft' 'turnright', and poll() reports a rider doing nothing.
  // Whatever is held when it closes has to be let go first, so choosing "Drop in" with Space does not also jump.
  get menu() { return this._menu; }
  set menu(fn) {
    this.release();
    this._menu = fn; this.aim = null;
    this.padIgnore = this.padHeld;
    this.padNav.wait = true;     // a stick that was still steering has to come to rest before it chooses anything
    if (fn) this._watchPad();
  }

  away() { this.release(); this.hush(); if (!this._menu) this.taps.add('pause'); }

  // The key for talking is not one of the ride: it stays down when a menu opens or closes. Who looks at another page has let go of it.
  _talk(by, down, when) { const { talk } = this, was = talk.key || talk.pad; talk[by] = down; const is = talk.key || talk.pad; if (is !== was) this.onTalk?.(is, when); }
  // The radio: a press goes on to the next station when the button comes up, and held it brings up the whole dial. Menus come and go
  // under a button that is down, so only letting go of it, or of the page, ends it.
  _press(by) { if (this.dial) return; const dial = this.dial = { by, held: false }; dial.timer = setTimeout(() => { dial.held = true; this.onDial?.(true, by); }, HELD); }
  _let(by, meant = true) {
    const { dial } = this;
    if (!dial || (by && dial.by !== by)) return;
    clearTimeout(dial.timer); this.dial = null;
    if (dial.held) this.onDial?.(false, dial.by, meant);
    else if (meant) this.taps.add('radio');
  }

  hush() { this._let(null, false); this.stale ||= this.talk.pad || document.hidden; this.talk.key = this.talk.pad = false; this.onTalk?.(false); } // whatever it was that held it: a button on the page does not come by here
  // A gamepad is told to every page that can be seen, also while it plays another game in another window. That one does not open the microphone here.
  // Nor does it when somebody comes back to this page with the trigger still down (`stale`): it has to come up first.
  _pull(raw) { const down = !!(raw >> PAD.talk & 1); if (!down) this.stale = false; else if (!(document.hasFocus?.() ?? true)) this.stale = true; this._talk('pad', down && !this.stale); }

  release() {
    for (const code in this.stamp) this.stamp[code] = 0;
    this.keySteer = this.keyPitch = 0;
    this.blip.jump = this.blip.boost = false;
    this.taps.clear();
    this.setTouch(null);
  }

  // From the on-screen controls: the same shape as poll(), or null when every finger is up. `tap` fires a one-shot.
  setTouch(state, tap) {
    const t = this.touch;
    t.steer = state ? state.steer : 0; t.pitch = state ? state.pitch : 0;
    t.jump = !!state && state.jump; t.boost = !!state && state.boost; t.back = !!state && !!state.back; t.grab = state ? state.grab : null;
    if (tap) this.taps.add(tap);
    if (state) this.device = 'touch';
  }

  poll() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000), out = this.out;
    this.last = now;
    out.pressed.clear();
    if (this.taps.size) { for (const t of this.taps) out.pressed.add(t); this.taps.clear(); }
    if (this._menu) { out.steer = out.pitch = 0; out.jump = out.boost = out.back = false; out.grab = null; return out; }

    this.keySteer = this._ease(this.keySteer, this._pair('left', 'right'), dt);
    this.keyPitch = this._ease(this.keyPitch, this._pair('down', 'up'), dt);
    out.steer = this.keySteer; out.pitch = this.keyPitch;
    out.jump = this._held('jump') > 0 || this.blip.jump; out.boost = this._held('boost') > 0 || this.blip.boost; out.grab = this._keyGrab(); out.back = this._held('back') > 0 || this.touch.back;
    this.blip.jump = this.blip.boost = false;

    const t = this.touch;
    out.steer = larger(out.steer, t.steer); out.pitch = larger(out.pitch, t.pitch);
    out.jump = out.jump || t.jump; out.boost = out.boost || t.boost; out.grab = out.grab || t.grab;

    const pad = this._pad();
    if (pad) this._readPad(pad, out);
    return out;
  }

  // ---- Keyboard --------------------------------------------------------------------
  _down(e) {
    if (e.isComposing) return;
    // Leave browser shortcuts alone. Shift is a game key, so it does not count as one.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this._learn(e.code, e.key, e.shiftKey);
    if (document.activeElement?.type === 'text' && !/^(Enter|NumpadEnter|Escape|ArrowUp|ArrowDown)$/.test(e.code)) return; // somebody is writing their name, and there may be an M in it
    if (e.code === 'KeyM') { e.preventDefault(); if (!e.repeat) this.onMute?.(); return; }
    if (e.code === 'KeyB') { if (!e.repeat) { this.device = 'keyboard'; this._talk('key', true, e.timeStamp); } return; }
    if (e.code === 'KeyT') { e.preventDefault(); this.device = 'keyboard'; if (!e.repeat) this._press('key'); return; }
    if (this._menu) return this._menuKey(e);
    this._shift(e);
    const hold = HOLD[e.code], tap = TAP[e.code];
    if (!hold && !tap) return;
    e.preventDefault();          // no page scrolling
    this.device = 'keyboard';
    if (hold in STEER) this.wasd = !e.code.startsWith('Arrow');
    if (e.repeat) return;
    if (hold) { this.stamp[e.code] = ++this.count; if (hold in this.blip) this.blip[hold] = true; }
    if (tap) this.taps.add(tap);
    if (tap === 'moves') this.taps.add('pause'); // nobody can read and ride: the interface opens the list of moves on the pause
  }

  _up(e) {
    this._shift(e); if (e.code === 'KeyB') this._talk('key', false);
    if (e.code === 'KeyT') this._let('key');
    // macOS sends no keyup for anything released while Command is down.
    if (e.key === 'Meta') { this._talk('key', false); return this.release(); }
    // With both Shifts down, Windows reports only one of them coming up.
    if (e.key === 'Shift') this.stamp.ShiftLeft = this.stamp.ShiftRight = 0;
    if (e.code in this.stamp) this.stamp[e.code] = 0;
  }

  // Shift can come up while another window has the keyboard; every later event says whether it is really down.
  _shift(e) { if (!e.shiftKey && e.key !== 'Shift') this.stamp.ShiftLeft = this.stamp.ShiftRight = 0; }

  _menuKey(e) {
    const cmd = MENU[e.code];
    if (!cmd) return;
    e.preventDefault();
    this.device = 'keyboard';
    if (e.repeat && !(cmd in STEER)) return;
    this._menu(cmd);
  }

  // When the latest key bound to an action went down, or 0.
  _held(action) { let at = 0; for (const code in this.stamp) if (HOLD[code] === action && this.stamp[code] > at) at = this.stamp[code]; return at; }
  _pair(neg, pos) { const a = this._held(neg), b = this._held(pos); return a > b ? -1 : b > a ? 1 : 0; }
  _keyGrab() {
    let best = null, at = 0;
    for (let i = 0; i < 4; i++) { const h = this._held(GRABS[i]); if (h > at) { at = h; best = GRABS[i]; } }
    return best;
  }
  _ease(now, want, dt) {
    const step = (want === 0 || want * now < 0 ? RELEASE : ATTACK) * dt;
    return now + clamp(want - now, -step, step);
  }

  // ---- Gamepad ---------------------------------------------------------------------
  // Embedded pages may be refused gamepads outright, and that throws.
  _list() { try { return [...navigator.getGamepads()]; } catch { return []; } }
  // The pad touched most recently, if there is one.
  _pad() {
    if (!this.pads) return null;
    let best = null;
    for (const p of this._list()) if (p && p.connected && (!best || p.timestamp > best.timestamp)) best = p;
    return best;
  }

  _bits(pad) { let bits = 0; for (let i = 0; i < pad.buttons.length && i < 17; i++) if (pad.buttons[i].pressed || pad.buttons[i].value > 0.4) bits |= 1 << i; return bits; }

  _readPad(pad, out) {
    const raw = this._bits(pad), fresh = raw & ~this.padHeld;
    this.padHeld = raw;
    this.padIgnore &= raw;
    const bits = raw & ~this.padIgnore, on = (i) => (bits >> i) & 1;
    let x = pad.axes[0] || 0, y = -(pad.axes[1] || 0);
    if (Math.hypot(x, y) > 0.3 || raw) this.device = 'gamepad';
    x = on(PAD.left) ? -1 : on(PAD.right) ? 1 : x;
    y = on(PAD.down) ? -1 : on(PAD.up) ? 1 : y;
    out.steer = larger(out.steer, stickSteer(x));
    out.pitch = larger(out.pitch, stickPitch(x, y));
    if (fresh >> PAD_DIAL & 1) this._press('pad'); else if (!(raw >> PAD_DIAL & 1)) { this._let('pad'); if (this.taps.delete('radio')) out.pressed.add('radio'); } // let go: in this frame
    this.stick = [pad.axes[2] || 0, pad.axes[3] || 0];
    this._pull(raw); if (on(PAD.jump)) out.jump = true;
    if (on(PAD.boost)) out.boost = true;
    if (this.dial?.by !== 'pad' && pad.mapping === 'standard' && Math.hypot(pad.axes[2] || 0, pad.axes[3] || 0) > 0.6) out.back = true; // the other stick, any way. On a pad the browser does not know a trigger may lie there, and that rests at -1
    for (let i = 0; i < 4; i++) if (on(PAD[GRABS[i]])) out.grab = GRABS[i];
    if (fresh) for (const [i, tap] of PAD_TAP) if (fresh & (1 << i)) out.pressed.add(tap);
  }

  // Menus open while the game may not be polling, so they watch the pad themselves.
  _watchPad() {
    if (this._watching) return;
    const look = () => {
      this._watching = !!this._menu && this.pads > 0;
      if (!this._watching) return;
      const pad = this._pad();
      if (pad) this._padMenu(pad);
      requestAnimationFrame(look);
    };
    this._watching = true;
    requestAnimationFrame(look);
  }

  _padMenu(pad) {
    const raw = this._bits(pad), fresh = raw & ~this.padHeld, nav = this.padNav, now = performance.now();
    this.padHeld = raw; if (fresh >> PAD.talk & 1) this.device = 'gamepad'; this._pull(raw);
    if (!(raw >> PAD_DIAL & 1)) this._let('pad'); // it went down in the ride, and a menu has come up since
    let cmd = null;
    for (const [i, c] of PAD_MENU) if (fresh & (1 << i)) cmd = c;
    // The stick, and a held direction, repeat like a held key.
    const x = pad.axes[0] || 0, y = pad.axes[1] || 0, far = Math.max(Math.abs(x), Math.abs(y));
    if (far < 0.4) nav.wait = false;
    if (this.aim && !nav.wait && far >= 0.55) { this.device = 'gamepad'; this.aim(x, y); }
    const lean = this.aim || nav.wait || far < 0.55 ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    if (lean !== nav.cmd) { nav.cmd = lean; nav.at = now + 380; if (lean) cmd = lean; }
    else if (lean && now > nav.at) { nav.at = now + 130; cmd = lean; }
    if (!cmd) return;
    this.device = 'gamepad';
    this._menu(cmd);
  }
}
