// What there is to be seen of voices: the row of switches in the room, the board with everything about them, who is talking on the hill, and a button for
// the thumb. voice.js does what it all says, together.js brings the two together:
//
//   show(v)     v: { on, near, all, how, mic, talking, still, nobody, late, volume, people: [{ id, name, colour, voice, talks, shut }] }, or null outside a room;
//               voice: NEAR or ALL or both, which switches they have on
//   level(x)    how loud we are, 0 to 1, a few times a second while we are heard
//
// Everything pressed goes to the game as fn('voice', [what, value]).
import { h, picture, flag, key } from './plates.js';
import { NEAR, ALL, EARSHOT } from './wire.js';

const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.200a3.700 3.700 0 0 0 3.700-3.700v-6a3.700 3.700 0 0 0-7.400 0v6a3.700 3.700 0 0 0 3.700 3.700zM18.200 11a6.200 6.200 0 0 1-12.400 0H3.600a8.400 8.400 0 0 0 7.200 8.300V23h2.400v-3.700a8.400 8.400 0 0 0 7.200-8.300z"/><path class="no" d="M4.300 2.300 2.500 4l17.200 18 1.800-1.700z"/></svg>';
const SAYS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5.500 5V4L7 9zM15.500 8.200v7.600a4.200 4.200 0 0 0 0-7.600zM15.500 3.600v2.500a6.300 6.300 0 0 1 0 11.800v2.500a8.700 8.700 0 0 0 0-16.800z"/></svg>';
export const says = () => [picture(SAYS), h('span', 'aloud')]; // the mark beside a name, and the word for whoever cannot see it
const WHY = {
  refused: 'The browser keeps the microphone from this page, so nobody hears you. Allow it beside the address of the page, then press On once more. You hear the others all the same.',
  none: 'There is no microphone here, so nobody hears you. You hear the others all the same.', busy: 'The microphone would not start. Another program may have it. You hear the others all the same.',
};
const NAMES = 4;                  // of those who are talking, at the edge of the ride
const lone = (v) => (v?.nobody ? 'Nobody hears you' : v?.late && v.talking ? 'Too many at once' : ''); // we talk in vain

export class Talk {
  constructor(ui) {
    this.ui = ui; this.v = null; this.held = null; this.lifted = -Infinity; this.lines = []; this.keys = new Map(); this.mouths = [];
    // The page hears of it when the finger or the mouse lets go, wherever the button is by then: one that has been moved or taken away hears nothing any more.
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(type, (e) => { if (this.held?.by === e.pointerId) this.lift(e); }, true);
  }
  send(what, value, sound = 'click') { if (sound) this.ui.sound(sound); this.ui.fn('voice', [what, value]); }

  // The row in the room: what is on, and the button to talk with.
  row() {
    const { ui } = this, two = (what, text, about) => h('button', 'board small', { type: 'button', role: 'switch', 'aria-label': about, onclick: () => this.send(what, !this.v?.[what]) }, text);
    this.mouth = this.button(); this.below = this.button();
    this.near = two('near', 'Nearby', 'Voices of people near you'); this.all = two('all', 'Everybody', 'Voices of everybody in the room');
    return this.el = h('div', 'voices', { role: 'group', 'aria-label': 'Voice chat' }, this.mouth, this.near, this.all, h('button', 'board small more-voice', { type: 'button', 'aria-label': 'More about voices', onclick: (e) => this.raise(e.currentTarget) }, '\u2026'));
  }
  // The button to talk with: one in the room, and one at the bottom of the run (`below`).
  button() { const word = h('span'), cap = h('span', 'cap'), bar = h('i'), el = this.holds(h('button', 'board small mouth', { type: 'button' }, bar, picture(MIC), word, cap)); this.mouths.push({ el, word, cap, bar }); return el; }
  // It is held down to talk, with the mouse or a finger. Whoever presses it with Enter or with A holds nothing, and is told what to hold: a microphone that
  // stayed open until the next press would be one that they have forgotten. One that is open anyway is turned off and on like that.
  holds(el) {
    el.addEventListener('pointerdown', (e) => { if (!this.v?.on || e.button > 0) return; this.held = { el, by: e.pointerId }; try { el.setPointerCapture(e.pointerId); } catch { /* already lifted */ } this.send('press', [true, e.timeStamp], ''); });
    el.addEventListener('blur', (e) => { if (this.held?.el === el) this.lift(e); });
    el.addEventListener('contextmenu', (e) => e.preventDefault()); // of a finger that stays
    el.addEventListener('click', (e) => {
      if (!this.v?.on || WHY[this.v.mic]) return this.raise(el); if (e.detail || this.held || e.timeStamp - this.lifted < 700) return; // a mouse or a finger has done all of it already
      const { input } = this.ui; if (this.v.how === 'push') return this.ui.note(`Hold ${{ keyboard: input.printed('B'), gamepad: 'LT', touch: 'the button' }[input.device]} to talk`, 2400); this.send('press', [true, e.timeStamp], ''); this.send('press', [false], '');
    });
    return el;
  }
  lift(e) { this.held = null; this.lifted = e.timeStamp; this.send('press', [false], ''); }

  // The board with all of it, from the room and from the pause.
  raise(opener) { const { ui } = this; if (ui.aside) return; this._list(this.v); ui._cover('voice', opener, ui.sheets.voice.querySelector('[aria-checked="true"]')); }
  sheet({ mark, go, cut }) {
    const pick = (what, list) => list.map(([value, text]) => h('button', '', { type: 'button', role: 'radio', value: String(value), onclick: () => this.send(what, value) }, text));
    const group = (label, kids) => h('div', 'choices', { role: 'radiogroup', 'aria-label': label }, ...kids), line = (label, about, control) => h('div', 'board option flat', h('div', '', label), control, h('p', '', about));
    this.sw = { near: pick('near', [[true, 'On'], [false, 'Off']]), all: pick('all', [[true, 'On'], [false, 'Off']]), how: pick('how', [['push', ''], ['free', 'Open mic']]) };
    this.volume = h('input', 'slide', { type: 'range', min: 0, max: 100, step: 5, 'aria-label': 'Loudness of the voices', oninput: (e) => this.send('volume', e.target.value / 100, ''), onchange: () => this.ui.sound('click') });
    this.how = h('p'); this.list = h('div', 'heard', { role: 'group', 'aria-label': 'Whom you hear' }); this.whoText = new Text(); this.whoNote = h('span'); this.whom = h('div', 'board option whom', h('div', '', this.whoText, this.whoNote), this.list);
    this.why = h('p', 'board red small', { role: 'alert' }); const how = line('Talking', '', group('How to talk', this.sw.how)); how.lastChild.replaceWith(this.how);
    this.note = h('p', 'board snow small'); this.done = go('Done', () => this.ui._return());
    const half = (...kids) => h('div', 'half', ...kids), near = line('Nearby', `Whoever is within ${EARSHOT} metres. In the room, everybody who is not riding`, group('Voices of people near you', this.sw.near)), all = line('Everybody', 'The whole room, however far away', group('Voices of everybody in the room', this.sw.all));
    return h('section', 'sheet voicing', { 'aria-label': 'Voice chat' }, mark('h2', 'mark', 'Voice chat', cut(74, 52), { max: 120 }), h('div', 'gap'),
      h('div', 'both', half(near, all, how, h('div', 'board option flat', h('div', '', 'Loudness'), this.volume)), half(this.whom, this.why, this.note)), h('div', 'gap'), this.done);
  }
  // Into the pause, for as long as one is in a room.
  open(tools) { this.opener = tools.button('', 'Voice', (e) => this.raise(e.currentTarget)); this.opener.hidden = true; return this.opener; }

  // At the edge of the ride: ourselves, and above that whoever is talking.
  edge() {
    this.ownWord = h('span'); this.ownCap = h('span', 'cap'); this.ownBar = h('i'); this.own = h('div', 'board own', this.ownBar, picture(MIC), this.ownWord, this.ownCap);
    this.lines = Array.from({ length: NAMES }, () => { const name = h('span', 'who'), dot = h('i'), el = h('div', 'board', { hidden: true }, picture(SAYS), dot, name); return { el, name, dot, was: '' }; });
    return this.side = h('div', 'talkers', { hidden: true, 'aria-hidden': 'true' }, ...this.lines.map((l) => l.el).reverse(), this.own);
  }
  pad() { return this.thumb = h('div', 'pad talk', { hidden: true }, picture(MIC)); }
  // On the big button of a menu: that one's microphone is open there too, and whether anybody hears it.
  mark(...buttons) { for (const b of buttons) b.append(h('i', 'mic', picture(MIC))); }

  // ---- What it looks like now --------------------------------------------------------------------------------------------------------------------
  show(v = this.v) {
    const { ui } = this, was = this.v; this.v = v; if (!this.el) return; const none = v && WHY[v.mic], { device } = ui.input, cap = () => (device === 'keyboard' ? [key(ui.input.printed('B'))] : device === 'gamepad' ? [key('LT')] : []);
    this.opener.hidden = !v; ui.lobby.mouths(v);
    const put = (el, state) => { for (const k of ['live', 'talks', 'shut']) flag(el, k, state === k); };
    const state = !v?.on ? '' : none || v.mic === 'asking' || v.how === 'free' && v.still ? 'shut' : v.talking && !v.late ? 'talks' : 'live', lost = lone(v), long = !v?.on ? 'Voice chat' : v.mic === 'asking' ? 'Allow mic' : none ? 'No microphone' : lost ? lost : v.talking ? 'Talking' : v.how === 'free' ? (v.still ? 'Mic off' : 'Open mic') : 'Hold to talk';
    for (const m of this.mouths) { put(m.el, state); m.word.textContent = long; m.el.setAttribute('aria-label', long); m.cap.replaceChildren(...(v?.on && !none && v.mic !== 'asking' ? cap() : [])); }
    const seen = v?.on && (v.how === 'free' || v.talking) ? state : ''; if (seen) ui.root.dataset.mic = seen; else delete ui.root.dataset.mic; // for the mark on the big button of every menu
    for (const what of ['near', 'all']) { this[what].setAttribute('aria-checked', String(!!v?.[what])); for (const b of this.sw[what]) b.setAttribute('aria-checked', String(b.value === String(!!v?.[what]))); }
    for (const b of this.sw.how) b.setAttribute('aria-checked', String(b.value === v?.how)); this.sw.how[0].replaceChildren(...(device === 'touch' ? ['Hold to talk'] : ['Hold ', ...cap()]));
    this.how.replaceChildren(...(v?.how === 'free' ? [...(device === 'touch' ? ['The button turns your microphone off and on.'] : [...cap(), ' turns your microphone off and on.']), ' It stays open while you look at another tab'] : ['You are heard only while you hold it']));
    this.volume.value = Math.round((v?.volume ?? 0.8) * 100); this.volume.style.setProperty('--at', v?.volume ?? 0.8); this.why.textContent = none || ''; this.why.hidden = !none; this.note.hidden = !!none; this._list(v);
    this.note.textContent = v?.on && ui.settings.muted ? `Sound is off, so you hear nobody. ${device === 'touch' ? 'Settings turn' : 'M turns'} it on.` : 'Your microphone is off while both are off. Nothing you say is recorded.';
    // On the hill.
    this.side.hidden = !v?.on; if (v?.on) {
      put(this.own, state); this.own.hidden = device === 'touch' && !lost && !none; this.ownWord.textContent = none ? 'No microphone' : lost ? lost : v.talking ? 'You' : v.how === 'free' ? (v.still ? 'Mic off' : 'Open mic') : 'Talk'; this.ownCap.replaceChildren(...(none || v.talking ? [] : cap()));
      const now = v.people.filter((p) => p.talks && !p.shut); this.lines.forEach((l, i) => { const p = now[i], is = p ? p.name + p.colour + (i === NAMES - 1 ? now.length : '') : ''; if (is === l.was) return; l.was = is; l.el.hidden = !p; if (p) { l.name.textContent = i === NAMES - 1 && now.length > NAMES ? `${now.length - i} more` : p.name; l.dot.style.setProperty('--dot', p.colour); } });
    }
    put(this.thumb, state); if (this.thumb.hidden !== !v?.on) { this.thumb.hidden = !v?.on; ui.thumbs.place(); }
    if (lost && lost !== lone(was) && this.mouths.some((m) => m.el.clientHeight && m.word.offsetTop >= m.el.clientHeight)) ui.note(lost, 2400); // no room for the words on the button
    if (!!was?.on !== !!v?.on) ui.letters.repaint(); // the mark needs a place on the big buttons
    if (!!was?.on !== !!v?.on || !!was !== !!v || none !== (was && WHY[was.mic])) ui._settle();
  }
  // Whom one hears. Everybody keeps their button for as long as the board is up, also when they have gone: what somebody aims at does not become somebody else.
  _list(v) {
    const { keys } = this, people = v?.people || [], mine = (v?.near ? NEAR : 0) | (v?.all ? ALL : 0), up = this.ui.aside === 'voice', here = new Set(people.map((p) => p.id)); let odd = 0;
    for (const [id, b] of keys) if (!here.has(id)) { if (up) { for (const k of ['talks', 'shut', 'odd']) flag(b, k, false); flag(b, 'gone', true); b.setAttribute('aria-disabled', 'true'); } else { b.remove(); keys.delete(id); } }
    for (const p of people) {
      let b = keys.get(p.id); if (!b) { keys.set(p.id, b = h('button', 'board small', { type: 'button', role: 'switch', onclick: (e) => { if (!('gone' in b.dataset) && !(e.detail && performance.now() - this.fresh < 350)) this.send('mute', [p.id, !('shut' in b.dataset)]); } }, picture(SAYS), h('i'), h('span', 'who'))); this.list.append(b); this.fresh = performance.now(); } // a new row may have moved the others under the finger
      const apart = mine > 0 && !(p.voice & mine); odd += apart; flag(b, 'gone', false); b.removeAttribute('aria-disabled'); b.lastChild.textContent = p.name; b.children[1].style.setProperty('--dot', p.colour); b.setAttribute('aria-checked', String(!p.shut)); flag(b, 'shut', p.shut); flag(b, 'talks', p.talks && !p.shut); flag(b, 'odd', apart);
    }
    this.whom.hidden = !keys.size; this.whoText.data = mine ? 'Whom you hear' : 'Who has voices on'; this.whoNote.textContent = !mine ? 'You hear them once yours are on' : `Press a name to silence it${odd ? `. In grey: only ${mine === ALL ? 'Nearby' : 'Everybody'} is on there, so you do not hear each other` : ''}`;
  }
  level(x) { const s = `scaleX(${x.toFixed(2)})`; for (const el of [...this.mouths.map((m) => m.bar), this.ownBar]) if (el && el.style.transform !== s) el.style.transform = s; }
}
