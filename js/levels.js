// The runs you can choose from. Pure data: course.js builds each one from its `course`, goals.js keeps the goals,
// the menus and the signs on the hill show the rest.
//
// A course is a list of parts from the top down, each a name or { part, zone, teach, ... }: see PARTS in course.js for the parts there
// are and what each can be told. `zone` hangs up an arch where another kind of country begins, `teach` makes the part a lesson in that
// move. A level without a course is the whole mountain.
//
// `help` is how much the rider steers round things unasked, 1 unless it says otherwise: where the trees are the game, that is your job.
// `company` is how many other riders are out on it, `bears` how many of those live along it. Neither is there on a level that says nothing.
//
// `judged` levels end with marks out of 100, see judges.js.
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
    id: 'elbow-room', n: 3, name: 'Elbow Room', grade: 'blue', about: 'No gates, just trees. Pick your own way',
    seed: 52, light: 'dawn', company: 2, bears: 5, help: 0.35,
    course: [
      { part: 'timberline', top: 1040, zone: 'Big timber', stand: 12, slope: 9.5 }, { part: 'stand', secs: 9, to: 10, slope: 10.5 },
      { part: 'rows', zone: 'Left and right', n: 7, beat: 1.4, gap: 10, slope: 10.5 }, 'clearing',
      { part: 'stand', secs: 7, from: 9.5, to: 8.5, slope: 10 }, { part: 'roots', zone: 'The roots' },
      { part: 'windfall', zone: 'Windfall', n: 3 }, { part: 'clearing', h: 1.3 },
      { part: 'stand', zone: 'Close timber', secs: 7, from: 8.5, to: 7.5, slope: 10.5 }, { part: 'rows', n: 6, beat: 1.2, gap: 8.5, slope: 10.5 }, { part: 'pinch', gap: 6.5 },
      { part: 'stand', secs: 4, from: 7.5, to: 8, slope: 10 }, { part: 'home', chalets: 4, beyond: 28, reach: 95, lift: 14 },
    ],
    goals: [{ kind: 'near', n: 30 }, { kind: 'row', n: 10 }, { kind: 'clean' }],
  },
  {
    id: 'night-shift', n: 4, name: 'Night Shift', grade: 'blue', about: 'Jumps and rails under the lights',
    seed: 88, light: 'aurora', company: 3,
    course: [
      { part: 'hill', top: 980 }, { ...LINE, n: 1, air: 1.4, run: 0.35 }, { ...LINE, air: 1.4, grow: 0.15 },
      { part: 'yard', zone: 'Jib yard', run: 0.8 },
      'halfpipe',
      { ...LINE, zone: 'Kicker line', n: 1, air: 1.5 }, ROW, { ...LINE, n: 1, air: 1.65 }, ROW, { ...LINE, air: 1.8, grow: 0.2 },
      { part: 'big', zone: 'The big one' }, { part: 'home', chalets: 9, beyond: 26, reach: 130, last: 0 },
    ],
    goals: [{ kind: 'grind', n: 3 }, { kind: 'flip', way: 'back' }, { kind: 'score', n: 50000 }],
  },
  {
    // See FINALS in finals.js.
    id: 'finals-day', n: 5, name: 'Finals Day', grade: 'black', about: 'Rails, then jumps that keep growing',
    seed: 61, light: 'bluebird', company: 2, judged: true,
    course: ['garden', 'boosters', { part: 'home', chalets: 9, beyond: 26, reach: 130, last: 0 }],
    goals: [{ kind: 'jumps', n: 5 }, { kind: 'aloft', s: 5 }, { kind: 'mark', n: 90 }],
  },
  {
    id: 'the-needle', n: 6, name: 'The Needle', grade: 'black', about: 'Straight down, five cliffs to drop',
    seed: 64, light: 'dawn', company: 2,
    course: [
      { part: 'cornice', top: 1580, edge: 7, steep: 45, land: 44, W: 22, wallH: 44, wallW: 32, rocky: 1 }, 'needle', 'eye', { part: 'boulders', secs: 6, slope: 18 },
      { part: 'home', chalets: 3, beyond: 28, reach: 95 },
    ],
    goals: [{ kind: 'drops', n: 3 }, { kind: 'speed', kmh: 160 }, { kind: 'time', s: 55 }],
  },
  {
    id: 'no-elbow-room', n: 7, name: 'No Elbow Room', grade: 'black', about: 'Steep, and the trees close in',
    seed: 77, light: 'bluebird', company: 2, bears: 5, help: 0.25,
    course: [
      { part: 'timberline', top: 1240, zone: 'Dark timber', W: 26, stand: 9, slope: 13, drop: 24 }, { part: 'stand', secs: 7, to: 6, slope: 15.5 },
      { part: 'pinch', gap: 4.6, slope: 15 }, { part: 'clearing', zone: 'Breathing space', h: 1.5, steep: 25, slope: 13 },
      { part: 'rows', zone: 'Zigzag', n: 9, beat: 1, gap: 6.4, slope: 15.5 }, { part: 'island', zone: 'The split', slope: 15 },
      { part: 'stand', zone: 'The squeeze', secs: 7, from: 6, to: 5, slope: 16.5 }, { part: 'alley', gap: 4.4, slope: 16 }, { part: 'clearing', zone: 'Breathing space', h: 1.7, steep: 26, slope: 13 },
      { part: 'roots', zone: 'Root canal', n: 6, beat: 1.4, slope: 14 }, { part: 'windfall', zone: 'Windfall', n: 3, beat: 1.8, slope: 13 },
      { part: 'stand', zone: 'Matchsticks', secs: 5, from: 5.5, to: 4.6, slope: 16.5 }, { part: 'rows', n: 8, beat: 0.9, gap: 5.6, slope: 16.5 }, { part: 'pinch', gap: 4.2, slope: 16 }, { part: 'stand', secs: 3, from: 5, to: 5, slope: 14 },
      { part: 'home', chalets: 3, beyond: 28, reach: 95, last: 1.4 },
    ],
    goals: [{ kind: 'near', n: 70 }, { kind: 'row', n: 30 }, { kind: 'brakeless' }],
  },
  {
    // Everything on it is one part, see PIPES in superpipe.js.
    id: 'fifty-feet', n: 8, name: 'Fifty Feet', grade: 'double', about: 'Swing from lip to lip, five storeys up',
    seed: 50, light: 'aurora', company: 2, judged: true,
    course: ['superpipe', { part: 'home', chalets: 9, beyond: 26, reach: 130, last: 0 }],
    goals: [{ kind: 'hits', n: 8 }, { kind: 'over', m: 8 }, { kind: 'mark', n: 90 }],
  },
  {
    id: 'top-to-bottom', n: 9, name: 'Top to Bottom', grade: 'double', about: 'The whole mountain, crevasse and all',
    seed: 7, light: 'bluebird', company: 3, bears: 3,
    goals: [{ kind: 'gap' }, { kind: 'spin', deg: 1080 }, { kind: 'score', n: 50000 }],
  },
  {
    // Any mountain, any light. The same course as Top to Bottom, on a seed of its own.
    id: 'free', n: 10, name: 'Free Ride', grade: 'double', about: 'A new mountain every time',
    seed: 0, light: null, company: 3, bears: 3,
    goals: [{ kind: 'score', n: 6000 }, { kind: 'score', n: 22000 }, { kind: 'score', n: 50000 }],
  },
];
export const FULL = LEVELS.find((l) => l.id === 'top-to-bottom');
// Not one of them: it has no end, so nothing to reach either. Its mountains come out of chain.js one after another, see endless.js.
export const ENDLESS = { id: 'endless', n: '', name: 'Endless', grade: 'endless', about: 'Mountain after mountain, no finish line', seed: 0, light: null, goals: [] };
// The same mountains, with an avalanche behind you (avalanche.js).
export const AVALANCHE = { id: 'avalanche', n: '', name: 'Avalanche', grade: 'avalanche', about: 'Outrun it. How far can you get?', seed: 0, light: null, goals: [], chase: true };
export const TRIPS = [ENDLESS, AVALANCHE]; // no finish line: how far somebody gets is what counts
export const levelOf = (id) => TRIPS.find((l) => l.id === id) || LEVELS.find((l) => l.id === id) || LEVELS[0];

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
  'Big timber': { code: 'blue', tip: 'No gates: ride where you like' },
  'Dark timber': { code: 'black', tip: 'Look for the gaps, not the trees' },
  'Left and right': { code: 'blue', tip: 'Every gap leads to a tree. Swing' },
  Zigzag: { code: 'black', tip: 'Left, right, left. Turn early' },
  'The roots': { code: 'blue', tip: 'Let the banks carry you round' },
  'Root canal': { code: 'black', tip: 'Let the banks carry you round' },
  Windfall: { code: 'blue', tip: 'Jump or slide the fallen trees' },
  'Close timber': { code: 'black', tip: 'Look two trees ahead' },
  'Breathing space': { code: 'blue', tip: 'Take a breath, take the jump' },
  'The split': { code: 'black', tip: 'Wide and slow, or tight and fast' },
  'The squeeze': { code: 'double', tip: 'It only gets tighter' },
  Matchsticks: { code: 'double', tip: 'Do not blink' },
  'Terrain park': { code: 'park', tip: 'Hit the jumps, ride the rails' },
  'Jib yard': { code: 'park', tip: 'Whatever your line, it has a rail' },
  'The pipe': { code: 'park', tip: 'Jump at the top of each wall' },
  'The deck': { code: 'park', tip: 'Drop in from the left' },
  Superpipe: { code: 'double', tip: 'Let the wall throw you' },
  'The bowl': { code: 'double', tip: 'Wide open. Carve right round it' },
  'Rail garden': { code: 'park', tip: 'Link the rails, one after another' },
  'Jump line': { code: 'black', tip: 'Each one is bigger than the last' },
  'The monster': { code: 'double', tip: 'Five seconds up. Use them all' },
  'Kicker line': { code: 'park', tip: 'Land one, set up the next' },
  'The big one': { code: 'double', tip: 'Three seconds in the air' },
  'The gap': { code: 'double', tip: 'Take the big ramp in the middle' },
  'Home run': { code: 'green', tip: 'Finish your combo before the line' },
  'The cloud': { code: 'green', tip: 'Ride on. There is more below' },
};
