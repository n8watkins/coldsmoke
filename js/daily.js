// The mountain of the day: what day n is ridden on. Two countries out of the stock of the endless run (chain.js), a light and a seed, and all of it
// comes from the number of the day and a table (days.js), so nobody has to be asked and everybody has the same one. No page and no server in here.
//
// Whatever changes here, or in the generator, moves mountains that people may be riding right now. tests/daily.test.mjs notices, and says what to do.
import { rng } from './math.js';
import { LEGS } from './chain.js';
import { paceOf } from './avalanche.js';
import { tryOf } from './days.js';

const FIRST = 20815;  // the day the dice are counted from, 28 December 2026. Not the FROM of the table, which may lose its oldest days one day
const LIGHTS = ['bluebird', 'aurora', 'dawn', 'bluebird', 'dawn']; // five of them and fourteen kinds: a kind comes back in another light
const FOOT = { part: 'home', chalets: 9, beyond: 26, reach: 130 }; // most of them end high up
// From the top down, as trees grow: rock above, a park at the very bottom. top: metres at the gate where the usual height of it would put the foot under the sea.
export const KINDS = [
  { id: 'gully-park', legs: ['summit', 'park'], grade: 'black', about: 'Gullies and cliffs, then a park' },
  { id: 'needle-growth', legs: ['needle', 'growth'], grade: 'black', about: 'Between walls, then old trees' },
  { id: 'growth-park', legs: ['growth', 'park'], grade: 'blue', about: 'Trees first, then a park' },
  { id: 'timber-meadow', legs: ['timber', 'meadow'], grade: 'blue', about: 'Thick forest, then easy meadows' },
  { id: 'summit-timber', legs: ['summit', 'timber'], grade: 'black', about: 'Cliffs, then nothing but trees' },
  { id: 'needle-finals', legs: ['needle', 'finals'], grade: 'double', about: 'Between walls, then huge jumps', top: 1620 },
  { id: 'whole', legs: ['whole'], grade: 'double', about: 'Cliffs, trees and a crevasse' },
  { id: 'growth-finals', legs: ['growth', 'finals'], grade: 'black', about: 'Trees first, then huge jumps' },
  { id: 'timber-park', legs: ['timber', 'park'], grade: 'blue', about: 'Thick forest, then a park' },
  { id: 'summit-growth', legs: ['summit', 'growth'], grade: 'black', about: 'Cliffs, then gates among trees' },
  { id: 'meadow-park', legs: ['meadow', 'park'], grade: 'blue', about: 'Easy meadows, then a park', top: 800 },
  { id: 'needle-timber', legs: ['needle', 'timber'], grade: 'black', about: 'Between walls, then thick forest' },
  { id: 'summit-finals', legs: ['summit', 'finals'], grade: 'double', about: 'Cliffs, then huge jumps' },
  { id: 'full', legs: [], grade: 'double', about: 'Everything, from top to bottom' }, // the whole mountain, as on a free ride
];
const share = (a, b) => a.legs.some((x) => b.legs.includes(x)), rounds = [];
// All of them once before any comes again, and nothing of yesterday's today.
function round(i) {
  for (let k = rounds.length; k <= i; k++) {
    const last = rounds[k - 1]?.at(-1), r = rng(k * 7907 + 11); let out;
    do out = KINDS.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); while (out.some((x, j) => (j ? share(x, out[j - 1]) : last && (x === last || share(x, last)))));
    rounds.push(out);
  }
  return rounds[i];
}

// Day n as a level (levels.js) that planCourse() can lay out. k: which try, see tools/days.mjs.
export function dayLevel(n, k = tryOf(n)) {
  const i = Math.max(0, n - FIRST), kind = round(Math.floor(i / KINDS.length))[i % KINDS.length], { legs: [a, b], grade, about } = kind, r = rng(n * 131 + k * 7 + 3);
  const level = { id: 'day', n: '', name: 'Run of the day', day: n, kind: kind.id, about, grade, seed: n + 100000 * k, light: LIGHTS[n % LIGHTS.length], goals: [], company: 0, bears: a ? Math.min(2, LEGS[a].bears || 0) : 2 };
  if (!a) return level;
  const g = LEGS[a].gate, gate = kind.top ? { ...(typeof g === 'string' ? { part: g } : g), top: kind.top } : g;
  return { ...level, help: Math.min(LEGS[a].help ?? 1, b ? LEGS[b].help ?? 1 : 1), course: [gate, ...LEGS[a].course(r), ...(b ? [{ part: 'link', ...LEGS[b].link }, ...LEGS[b].course(r)] : []), FOOT] };
}

// The time a run is measured by, in whole seconds: that of somebody who just lets it run. Half the work of raising a mountain, so everybody else reads it in the table.
export function timeOf(plan) {
  const V = paceOf(plan); let t = 0;
  for (let d = 0; d < plan.marks.finish; d++) t += Math.hypot(1, plan.at(plan.P, d) - plan.at(plan.P, d + 1)) / V[d];
  return Math.round(t);
}
