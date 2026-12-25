// The runs you can choose from. Pure data: course.js builds each one from its `course`, goals.js keeps the goals,
// the menus and the signs on the hill show the rest.
//
// A goal is { kind, ... }: see goals.js for what each kind asks. Three to a level, and a medal for each: reach all three for gold.
export const LEVELS = [
  {
    id: 'first-tracks', n: 1, name: 'First Tracks', grade: 'green', about: 'Learn every move, one at a time',
    seed: 41, light: 'bluebird', lessons: true,
    goals: [{ kind: 'moves', n: 6 }, { kind: 'gates', n: 10 }, { kind: 'score', n: 4000 }],
  },
  {
    id: 'old-growth', n: 2, name: 'Old Growth', grade: 'blue', about: 'Gates through tight trees',
    seed: 23, light: 'dawn',
    goals: [{ kind: 'gates', n: 20 }, { kind: 'near', n: 12 }, { kind: 'clean' }],
  },
  {
    id: 'night-shift', n: 3, name: 'Night Shift', grade: 'blue', about: 'Jumps and rails under the lights',
    seed: 88, light: 'aurora',
    goals: [{ kind: 'grind', n: 3 }, { kind: 'flip', way: 'back' }, { kind: 'score', n: 25000 }],
  },
  {
    id: 'the-needle', n: 4, name: 'The Needle', grade: 'black', about: 'Straight down, four cliffs to drop',
    seed: 64, light: 'dawn',
    goals: [{ kind: 'drops', n: 4 }, { kind: 'speed', kmh: 130 }, { kind: 'time', s: 60 }],
  },
  {
    id: 'top-to-bottom', n: 5, name: 'Top to Bottom', grade: 'double', about: 'The whole mountain, crevasse and all',
    seed: 7, light: 'bluebird',
    goals: [{ kind: 'gap' }, { kind: 'spin', deg: 720 }, { kind: 'score', n: 75000 }],
  },
  {
    // Any mountain, any light. The same course as Top to Bottom, on a seed of its own.
    id: 'free', n: 6, name: 'Free Ride', grade: 'double', about: 'A new mountain every time',
    seed: 0, light: null,
    goals: [{ kind: 'score', n: 6000 }, { kind: 'score', n: 32000 }, { kind: 'score', n: 75000 }],
  },
];
export const FULL = LEVELS.find((l) => l.id === 'top-to-bottom');
export const levelOf = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];

// The kinds of country a run goes through. Names are keys: the music, the signs and the HUD all go by them.
// `code` is the trail marking, `tip` what to do there.
export const ZONES = {
  'Summit bowl': { code: 'blue', tip: 'Drop in and pick up speed' },
  'The gully': { code: 'blue', tip: 'Ride up the walls, hit every gate' },
  'Boulder field': { code: 'black', tip: 'Pick a lane and miss the rocks' },
  Couloir: { code: 'double', tip: 'Steep, with cliffs to drop' },
  Glades: { code: 'blue', tip: 'Follow the gates through the trees' },
  'Terrain park': { code: 'park', tip: 'Hit the jumps, ride the rails' },
  'The gap': { code: 'double', tip: 'Boost in, let go at the lip' },
  'Home run': { code: 'green', tip: 'Finish your combo before the line' },
};
