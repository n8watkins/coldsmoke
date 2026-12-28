// The arithmetic of the station wheel: which stations stand on the ring, where, and which one is being pointed at. The boards themselves
// are in stereo.js.

// The ring is for music. No music and the player's own songs stand apart, by the middle.
export const APART = ['none', 'own'];
export const ringOf = (stations) => stations.filter((s) => !APART.includes(s.id));

// Where the i-th of n stands on a round of radius one, clockwise from the top, as on a screen: y points down.
export const spot = (i, n) => { const a = i / n * 2 * Math.PI; return [Math.sin(a), -Math.cos(a)]; };

// Which of n somebody points at from the middle, or null while they have not left it. `flat` is how much wider than high the ring is:
// the pointing is at the plates, not at the angles they would have on a circle.
export function aimed(x, y, n, dead = 0, flat = 1) {
  if (!n || Math.hypot(x, y) <= dead) return null;
  const a = Math.atan2(x / flat, -y) / (2 * Math.PI);
  return ((Math.round(a * n) % n) + n) % n;
}

// The one `by` places on from `id`, round and round. From one that is not on the ring, the first or the last.
export function around(ids, id, by) {
  const n = ids.length, at = ids.indexOf(id);
  return ids[(((at < 0 ? (by > 0 ? by - 1 : by) : at + by) % n) + n) % n];
}
