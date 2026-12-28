// A rider with a script instead of hands: ?keys=back:0-2,jump:3.5-3.9,left:3.7-5  what is held, from when to when, in seconds.
// left right up down (or back) jump boost indy melon mute tail, and look: over the shoulder. Steering eases across the way input.js eases a key.
import { clamp } from '../js/math.js';

export function script(text) {
  const held = text.split(',').map((s) => { const [key, span] = s.split(':'), [from, to] = span.split('-').map(Number); return { key, from, to: to ?? from + 0.1 }; });
  const out = { steer: 0, pitch: 0, jump: false, grab: null, boost: false, pressed: new Set() };
  const ease = (a, w, dt) => { const k = (w === 0 || w * a < 0 ? 17 : 9) * dt; return a + clamp(w - a, -k, k); };
  return (t, dt) => {
    const on = (k) => held.some((h) => h.key === k && t >= h.from && t < h.to);
    out.steer = ease(out.steer, on('right') - on('left'), dt); out.pitch = ease(out.pitch, on('up') - (on('down') || on('back')), dt);
    out.jump = on('jump'); out.boost = on('boost'); out.back = on('look'); out.grab = ['indy', 'melon', 'mute', 'tail'].find(on) || null;
    return out;
  };
}
