// What kind of snow lies where. One table says it for every zone of every run; particles.js, chunks.js and sluff.js read the numbers.
// No graphics in here. A level can say otherwise for itself, in levels.js:
//   snow: { Glades: 'smoke', 'Home run': { hard: 'ice', air: 'open' }, thaw: 0 }     kinds by zone, and how far the sun has got (0 to 1)
// A zone nobody has thought of gets what suits the ground it runs over, see `guess`.
import { sat, smooth } from './math.js';
import { ZONES, levelOf } from './levels.js';

// What flies off the board. 1 is plain powder snow, as `throwSnow` in particles.js was tuned for it; what a row leaves out stays as in PLAIN.
//   how many      puff smoke, spray the torn sheet off the edge, grain, lump; chip slivers of ice, slab and ball solid pieces, all three a second
//   which way     fwd along with the board, out to the side, up; tight 0 scattered to 1 as if off a blade
//   what it is    size and thick of the smoke, hang how long it stays, sink how it falls, grit size of a grain, glint its glitter, wet 0 to 1
//   what it does  cloud: a hard turn goes over your head. sluff: what you cut off runs down the hill. slide: sheets creep down the walls.
//                 bough: how readily the trees let go. drift: the wind pulls it along the ground. land: how big a landing is, rise: how high it stands,
//                 chop: how loose a groomed landing is. Where people come down from high up it is raked loose before every run
const PLAIN = { puff: 1, spray: 1, grain: 1, lump: 1, chip: 0, slab: 0, ball: 0, fwd: 1, out: 1, up: 1, tight: 0, size: 1, thick: 1, hang: 1, sink: 1, grit: 1, glint: 1, wet: 0, cloud: 0, sluff: 0, slide: 0, bough: 0.6, drift: 0, land: 1, rise: 1, chop: 0 };
export const SNOWS = {
  smoke: { puff: 1.35, spray: 0.75, up: 1.7, out: 0.9, size: 1.35, hang: 1.75, sink: 0.5, grit: 0.85, cloud: 1, land: 1.35, rise: 1.35, fwd: 1.35 },
  piste: { puff: 0.30, spray: 3.8, grain: 2.0, lump: 0.35, fwd: 1.85, out: 2.3, up: 0.95, tight: 0.85, size: 0.8, thick: 1.4, hang: 0.5, sink: 1.7, grit: 0.72, glint: 1.3, land: 0.8, rise: 0.6 },
  ice: { puff: 0.04, spray: 0.6, grain: 0.55, lump: 0.1, chip: 650, fwd: 1.6, out: 0.9, up: 0.55, tight: 0.6, size: 0.5, hang: 0.3, sink: 2, grit: 0.8, glint: 2.6, bough: 0.3, land: 0.55, rise: 0.5 },
  slab: { puff: 0.75, spray: 0.9, lump: 2.2, slab: 11, ball: 3, up: 1.0, size: 0.95, hang: 0.9, tight: 0.2, glint: 1.2, cloud: 0.35, drift: 1, land: 1.05, rise: 0.85, fwd: 1.25 },
  crust: { puff: 0.35, spray: 1.7, grain: 0.9, lump: 1.5, chip: 170, slab: 7, fwd: 1.6, up: 0.85, tight: 0.4, size: 0.8, hang: 0.6, grit: 1.1, glint: 1.9, drift: 0.7, land: 0.9, rise: 0.7 },
  sluff: { puff: 1.1, lump: 2, ball: 9, up: 1.35, size: 1.2, hang: 1.15, cloud: 0.5, sluff: 1, drift: 0.3, land: 1.2, rise: 1.1, fwd: 1.3 },
  trees: { puff: 1.25, spray: 0.8, up: 1.5, size: 1.25, hang: 1.35, sink: 0.7, cloud: 0.7, bough: 1, land: 1.2, rise: 1.2, fwd: 1.35 },
  park: { puff: 0.35, spray: 2.6, grain: 1.5, lump: 0.6, fwd: 1.75, out: 1.35, up: 1.05, tight: 0.6, size: 0.85, thick: 1.0, hang: 0.55, sink: 1.5, grit: 0.85, glint: 1.7, slide: 0.35, land: 0.95, rise: 0.75 },
  final: { puff: 0.40, spray: 2.8, grain: 1.7, lump: 1.1, ball: 5, fwd: 1.75, out: 1.4, up: 1.1, tight: 0.6, size: 0.9, hang: 0.7, sink: 1.3, grit: 0.85, glint: 1.7, land: 1.3, rise: 1.15, chop: 0.75 },
  pipe: { puff: 0.22, spray: 2.3, grain: 2.1, lump: 0.8, chip: 60, out: 1.15, up: 1.2, tight: 0.92, size: 0.65, thick: 1.0, hang: 0.5, sink: 1.6, grit: 0.8, glint: 2.1, slide: 1, land: 0.85, rise: 0.6, fwd: 1.7 },
  slush: { puff: 0, spray: 1.4, grain: 0.30, lump: 9, ball: 60, fwd: 1.6, out: 0.85, up: 1.15, tight: 0.1, size: 0.55, hang: 0.4, sink: 4, grit: 1.9, glint: 0.5, wet: 1, bough: 0.5, land: 0.9, rise: 0.55 },
};
export const FIELDS = Object.keys(PLAIN);
for (const k in SNOWS) SNOWS[k] = { ...PLAIN, ...SNOWS[k] };

// What falls and hangs in the air. fall: how much comes down, blown: how much of it the wind carries whatever the sky does, big: size of a flake,
// speed: how fast it falls (m/s), wind: how fast it is driven along (m/s), sway: how it wanders, dust: the glitter of tiny plates of ice, breeze: how the smoke is carried off.
const CALM = { fall: 0.3, blown: 0, big: 1, speed: 1.2, wind: 1.2, sway: 1, dust: 1, breeze: 1 };
export const AIRS = {
  open: {},
  woods: { fall: 0.85, big: 2.3, speed: 0.75, wind: 0.35, sway: 2, dust: 0.8, breeze: 0.45 },
  driven: { fall: 1, blown: 0.75, big: 1.05, speed: 1.0, wind: 15, sway: 0.4, dust: 0.5, breeze: 2.6 },
  gusty: { fall: 0.7, blown: 0.25, big: 0.9, speed: 1.1, wind: 7, sway: 0.7, dust: 0.7, breeze: 1.8 },
  valley: { fall: 0.45, big: 1.5, speed: 1.5, wind: 0.7, sway: 1.2, dust: 0.3, breeze: 0.7 },
};
export const AIR_FIELDS = Object.keys(CALM);
for (const k in AIRS) AIRS[k] = { ...CALM, ...AIRS[k] };

// Zone: what lies there untouched, what the groomer has been over, what is in the air.
export const WHERE = {
  'Bunny slope': ['smoke', 'piste', 'open'],
  'The cloud': ['smoke', 'piste', 'open'],
  'Summit bowl': ['slab', 'crust', 'driven'],
  'The gully': ['smoke', 'crust', 'gusty'],
  'Boulder field': ['crust', 'crust', 'gusty'],
  Couloir: ['sluff', 'ice', 'gusty'],
  'The throat': ['sluff', 'ice', 'gusty'],
  Glades: ['trees', 'piste', 'woods'],
  'The creek': ['smoke', 'piste', 'woods'],
  Deadfall: ['trees', 'piste', 'woods'],
  'Big timber': ['trees', 'piste', 'woods'],
  'Dark timber': ['trees', 'piste', 'woods'],
  'Left and right': ['trees', 'piste', 'woods'],
  Zigzag: ['trees', 'piste', 'woods'],
  'The roots': ['smoke', 'piste', 'woods'],
  'Root canal': ['smoke', 'piste', 'woods'],
  Windfall: ['trees', 'piste', 'woods'],
  'Close timber': ['trees', 'piste', 'woods'],
  'Breathing space': ['smoke', 'piste', 'woods'],
  'The split': ['trees', 'piste', 'woods'],
  'The squeeze': ['trees', 'piste', 'woods'],
  Matchsticks: ['trees', 'piste', 'woods'],
  'Terrain park': ['smoke', 'park', 'open'],
  'Jib yard': ['smoke', 'park', 'open'],
  'The pipe': ['smoke', 'pipe', 'open'],
  Superpipe: ['smoke', 'pipe', 'open'],
  'The deck': ['smoke', 'pipe', 'open'],
  'The bowl': ['smoke', 'pipe', 'open'],
  'Rail garden': ['smoke', 'park', 'open'],
  'Jump line': ['smoke', 'final', 'open'],
  'The monster': ['smoke', 'final', 'open'],
  'Kicker line': ['smoke', 'park', 'open'],
  'The big one': ['smoke', 'final', 'open'],
  'The gap': ['crust', 'ice', 'gusty'], // the glacier
  'Home run': ['smoke', 'piste', 'valley'],
};
const NONE = {};
const known = (table, name) => (Object.hasOwn(table, name) ? name : null);

// For a zone that is not in the table: by the ground halfway along it.
export function guess(name, plan, z) {
  const mid = (z.d0 + z.d1) / 2, of = (k) => (plan[k] && plan.at ? plan.at(plan[k], mid) : 0), code = ZONES[name]?.code, high = of('P') > 1350, walls = of('trough') > 3 || /pipe/i.test(name), woods = of('treeIn') > 0.25 || of('stand') > 0;
  return [woods ? 'trees' : of('slope') > 0.5 ? 'sluff' : high ? 'slab' : 'smoke', walls && code === 'park' ? 'pipe' : code === 'park' ? 'park' : high ? 'crust' : 'piste', woods ? 'woods' : high ? 'driven' : 'open'];
}
// Which kinds a zone has, with what the level itself says about it on top.
export function kindsOf(name, plan, z, own = NONE) {
  const row = known(WHERE, name) ? WHERE[name] : guess(name, plan, z), o = own[name], [soft, hard, air] = row;
  if (typeof o === 'string') return [known(SNOWS, o) || soft, known(SNOWS, o) || hard, air];
  return o ? [known(SNOWS, o.soft) || soft, known(SNOWS, o.hard) || hard, known(AIRS, o.air) || air] : row;
}

// The snow of one place, or of anywhere between two of them. The numbers lie side by side in `v` and are read by name: `K.puff`.
const ALL = [...FIELDS, ...AIR_FIELDS], F = FIELDS.length, row = (kind, air) => Float64Array.from(ALL, (f, i) => (i < F ? kind[f] : air[f]));
export class Snow { constructor() { this.v = row(PLAIN, CALM); this.fresh = true; } }
ALL.forEach((f, i) => Object.defineProperty(Snow.prototype, f, { get() { return this.v[i]; }, set(x) { this.v[i] = x; } }));
const WET = row(SNOWS.slush, CALM), HARD = row(SNOWS.ice, CALM), CHIP = ALL.indexOf('chip');

// One mountain's worth. `ease` is called every frame for everybody who throws snow, so it must not make anything.
export class Ground {
  constructor(plan, level = plan && plan.level ? levelOf(plan.level) : NONE) {
    const own = (level && level.snow) || NONE, zones = (plan && plan.zones) || [];
    this.thaw = own.thaw;
    this.rows = (zones.length ? zones : [{ d0: -1e9, d1: 1e9, name: '' }]).map((z) => {
      const kinds = z.name ? kindsOf(z.name, plan, z, own) : ['smoke', 'piste', 'open'], [soft, hard, air] = kinds;
      return { d0: z.d0, d1: z.d1, name: z.name, kinds, soft: row(SNOWS[soft], AIRS[air]), hard: row(SNOWS[hard], AIRS[air]) };
    });
  }
  row(d) { const r = this.rows; for (let i = 0; i < r.length; i++) if (d < r[i].d1) return r[i]; return r[r.length - 1]; }
  // How far the afternoon sun has softened it: only by day, only low down, all the way at the finish.
  warm(y, cond) { return this.thaw ?? (cond ? sat(1 - cond.night - 3 * cond.dusk) * (1 - smooth(230, 430, y)) : 0); }
  // Bring S closer to what lies at d. deep: 0 groomed to 1 untouched. ice: the board says it is on ice. k: how much closer, 1 for at once.
  ease(S, d, y, deep, ice, cond, k) {
    const { soft, hard } = this.row(d), v = S.v, warm = this.warm(y, cond); if (S.fresh) { S.fresh = false; k = 1; }
    // The sun gets at everything but a glacier. Where it does not, what was wet the day before has frozen: a piste low down is hard and glitters.
    const wet = ice ? 0 : warm * (1 - 0.8 * sat((hard[CHIP] + (soft[CHIP] - hard[CHIP]) * deep) / 300)), cold = ice ? 1 : (1 - warm) * (1 - deep) * (1 - smooth(260, 480, y)) * 0.42;
    for (let i = 0; i < v.length; i++) {
      let t = hard[i] + (soft[i] - hard[i]) * deep, e = k;
      if (i < F) { t += (WET[i] - t) * wet; t += (HARD[i] - t) * cold; } else if (k < 1) e = k * 0.4; // the air takes its time
      v[i] += (t - v[i]) * e;
    }
    return S;
  }
}
// How much snow comes down out of this sky onto a place, and how much ice glitters in it. The light decides: clear at noon, some at first light, more at night.
export const falling = (S, cond) => Math.max(S.blown, S.fall * (cond ? Math.max(0.75 * cond.night, Math.min(1, cond.dusk * 1.7)) : 0.3));
export const glitter = (S, cond) => S.dust * (cond ? Math.max(0.35, Math.min(1, cond.dusk * 3)) * (1 - 0.5 * cond.night) : 0.5);
