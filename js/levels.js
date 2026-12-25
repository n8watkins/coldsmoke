// The runs you can choose from. Pure data: course.js builds each one from its `course`, goals.js keeps the goals,
// the menus and the signs on the hill show the rest.
//
// A course is a list of parts from the top down, each a name or { part, zone, teach, ... }: see PARTS in course.js for the parts there
// are and what each can be told. `zone` hangs up an arch where another kind of country begins, `teach` makes the part a lesson in that
// move. A level without a course is the whole mountain.
//
// `company` is how many other riders are out on it, `bears` how many of those live along it. Neither is there on a level that says nothing.
//
// A goal is { kind, ... }: see goals.js for what each kind asks. Three to a level, and a medal for each: reach all three for gold.
// In the night park every landing is the run-in to the next thing, so that one combo can last from the gate to the finish.
const LINE = { part: 'ramps', run: 1.1, land: 1.25, slope: 8.5, steep: 21, W: 30, trees: 1, poles: false }, ROW = { part: 'yard', rows: 1, run: 0.5 };

export const LEVELS = [
  {
    id: 'first-tracks', n: 1, name: 'First Tracks', grade: 'green', about: 'Learn every move, one at a time',
    seed: 41, light: 'bluebird', lessons: true, company: 2,
    course: [
      { part: 'meadow', top: 540 }, { part: 'slalom', soft: true, teach: 'steer' }, { part: 'bumps', teach: 'jump' }, { part: 'ramps', air: 1.2, teach: 'spin' },
      { part: 'slalom', zone: 'Glades', gates: 5, swing: 4.2, w: 6.5, W: 24, bend: 1, trees: 1 },
      { part: 'ramps', zone: 'Terrain park', air: 1.7, teach: 'flip' }, { part: 'ramps', air: 1.4, teach: 'grab' }, { part: 'yard', teach: 'grind' }, { part: 'ramps', n: 1, air: 2.1 },
      { part: 'home', lift: 20, beyond: 5 },
    ],
    goals: [{ kind: 'moves', n: 6 }, { kind: 'gates', n: 14 }, { kind: 'score', n: 15000 }],
  },
  {
    id: 'old-growth', n: 2, name: 'Old Growth', grade: 'blue', about: 'Gates through tight trees',
    seed: 23, light: 'dawn', company: 2, bears: 4,
    course: [
      { part: 'road', top: 1095 }, { part: 'wood', gates: 8, swing: 3, beat: 1.8, room: 5 }, 'hop', 'creek', { part: 'wood', gates: 6, swing: 3.5, w: 4.7, loose: 0.6 }, 'deadfall', { part: 'hop', h: 1.2 },
      { part: 'wood', gates: 9, swing: 3.7, w: 4.5, loose: 0.3, room: 4.2, beat: 1.6 }, { part: 'home', chalets: 4, beyond: 28, reach: 95, lift: 14 },
    ],
    goals: [{ kind: 'gates', n: 24 }, { kind: 'near', n: 20 }, { kind: 'clean' }],
  },
  {
    id: 'night-shift', n: 3, name: 'Night Shift', grade: 'blue', about: 'Jumps and rails under the lights',
    seed: 88, light: 'aurora', company: 3,
    course: [
      { part: 'hill', top: 980 }, { ...LINE, n: 1, air: 1.4, run: 0.35 }, { ...LINE, air: 1.4, grow: 0.15 },
      { part: 'yard', zone: 'Jib yard', run: 0.8 },
      'halfpipe',
      { ...LINE, zone: 'Kicker line', n: 1, air: 1.5 }, ROW, { ...LINE, n: 1, air: 1.65 }, ROW, { ...LINE, air: 1.8, grow: 0.2 },
      { part: 'big', zone: 'The big one' }, { part: 'home', chalets: 9, beyond: 26, reach: 130, last: 0 },
    ],
    goals: [{ kind: 'grind', n: 4 }, { kind: 'flip', way: 'back' }, { kind: 'score', n: 60000 }],
  },
  {
    id: 'the-needle', n: 4, name: 'The Needle', grade: 'black', about: 'Straight down, four cliffs to drop',
    seed: 64, light: 'dawn', company: 2,
    course: [
      { part: 'cornice', top: 1580, edge: 7, steep: 45, land: 44, W: 22, wallH: 44, wallW: 32, rocky: 1 }, 'needle', 'eye', { part: 'boulders', secs: 6, slope: 18 },
      { part: 'home', chalets: 3, beyond: 28, reach: 95 },
    ],
    goals: [{ kind: 'drops', n: 4 }, { kind: 'speed', kmh: 160 }, { kind: 'time', s: 55 }],
  },
  {
    id: 'top-to-bottom', n: 5, name: 'Top to Bottom', grade: 'double', about: 'The whole mountain, crevasse and all',
    seed: 7, light: 'bluebird', company: 3, bears: 3,
    goals: [{ kind: 'gap' }, { kind: 'spin', deg: 1080 }, { kind: 'score', n: 75000 }],
  },
  {
    // Any mountain, any light. The same course as Top to Bottom, on a seed of its own.
    id: 'free', n: 6, name: 'Free Ride', grade: 'double', about: 'A new mountain every time',
    seed: 0, light: null, company: 3, bears: 3,
    goals: [{ kind: 'score', n: 6000 }, { kind: 'score', n: 32000 }, { kind: 'score', n: 75000 }],
  },
];
export const FULL = LEVELS.find((l) => l.id === 'top-to-bottom');
export const levelOf = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];

// The kinds of country a run goes through. Names are keys: the music, the signs and the HUD all go by them.
// `code` is the trail marking, `tip` what to do there.
export const ZONES = {
  'Bunny slope': { code: 'green', tip: 'Ride between the poles' },
  'Summit bowl': { code: 'blue', tip: 'Drop in and pick up speed' },
  'The gully': { code: 'blue', tip: 'Ride up the walls, hit every gate' },
  'Boulder field': { code: 'black', tip: 'Pick a lane and miss the rocks' },
  Couloir: { code: 'double', tip: 'Steep, with cliffs to drop' },
  'The throat': { code: 'double', tip: 'Hold your line between the teeth' },
  Glades: { code: 'blue', tip: 'Follow the gates through the trees' },
  'The creek': { code: 'blue', tip: 'Ride up its banks' },
  Deadfall: { code: 'black', tip: 'Slide the fallen trees' },
  'Terrain park': { code: 'park', tip: 'Hit the jumps, ride the rails' },
  'Jib yard': { code: 'park', tip: 'Whatever your line, it has a rail' },
  'The pipe': { code: 'park', tip: 'Jump at the top of each wall' },
  'Kicker line': { code: 'park', tip: 'Land one, set up the next' },
  'The big one': { code: 'double', tip: 'Three seconds in the air' },
  'The gap': { code: 'double', tip: 'Take the big ramp in the middle' },
  'Home run': { code: 'green', tip: 'Finish your combo before the line' },
};
