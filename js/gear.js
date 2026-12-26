// Board or skis: what changes in words when the player changes what is under their feet. Points, ids and timing are the same for both,
// and every name on skis stands for exactly one on the board, so that a trick done twice counts as done twice either way.

export const GEARS = [{ id: 'board', name: 'Board', long: 'Snowboard' }, { id: 'ski', name: 'Skis', long: 'Skis' }];
export const known = (gear) => (gear === 'ski' ? 'ski' : 'board'); // whatever an old save or a stranger says

// ---- Tricks, for tricks.js -------------------------------------------------------------------------

// The ids are those of the board: 'indy' is the back hand between the feet there, and the right hand under the right boot here.
export const SKI_TRICKS = {
  grabs: {
    indy: { name: 'safety', solo: 'Safety grab', tweak: 'tweaked safety', how: 'hand on the outside edge, under the boot' },
    melon: { name: 'stale', solo: 'Stale grab', tweak: 'method', tweakId: 'method', how: 'hand behind the leg, by the heel' },
    mute: { name: 'mute', solo: 'Mute grab', tweak: 'japan', tweakId: 'japan', how: 'hand across to the other ski, tips crossed' },
    tail: { name: 'tail', solo: 'Tail grab', tweak: 'tail', how: 'hand on the tail of one ski' },
    nose: { name: 'nose', solo: 'Nose grab', tweak: 'nose', how: 'hand on the tip of one ski' },
    eagle: { name: 'eagle', solo: 'Spread eagle', tweak: 'soaring eagle', how: 'arms and legs flung wide' },
  },
  solo: { 'tweaked safety': 'Tweaked safety', method: 'Method', japan: 'Japan air', 'soaring eagle': 'Soaring eagle' },
  how: { method: 'both skis pulled up behind the back', japan: 'hand behind the knee, skis pulled up behind', 'tweaked safety': 'the other leg kicked out straight', 'soaring eagle': 'arms and legs flung wide, for ages' },
  // Skiers face down the hill, so they say which way they turn, not which side they show.
  side: (dir) => (dir < 0 ? 'left' : 'right'),
  wall: (wall) => (wall < 0 ? 'left wall' : 'right wall'),
  front: 'front flip', back: 'backflip',
  styles: { '50-50': 'the easy way', boardslide: 'skis square across it', nosepress: 'balanced on the tips', tailpress: 'balanced on the tails' },
  rails: { '50-50': '* slide', boardslide: 'sideways * slide', nosepress: 'nose press *', tailpress: 'tail press *' }, // * is what they slide on
};

// ---- The book of moves, for moves.js -----------------------------------------------------------------

export const SKI_MOVES = {
  steer: { steps: [['Hold {left} or {right} to turn', 0, 9], ['Let go and the skis run straight again']] },
  grab: { steps: [['{indy} Safety: under the boot', 0.1, 1.25], ['{melon} Stale: behind the leg', 1.45, 2.6], ['{mute} Mute: across, tips crossed', 2.8, 3.95], ['{tail} Tail: back on the tail', 4.15, 5.3]] },
  wide: { steps: [['Jump off something big', 0.35, 1.2], ['Up there, hold {boost}: arms and legs out wide', 1.45, 2.55], ['Let go before you land', 2.55, 3.4]] },
  grind: { note: 'All the way sideways or on one end, every second is worth nearly twice as much.' },
};

// ---- What the interface says, for hud.js ---------------------------------------------------------------

export const NAMES = {
  board: { it: 'the board', round: 'The board comes round by itself', grabs: { indy: 'Indy', melon: 'Melon', mute: 'Mute', tail: 'Tail' }, ends: { up: 'On the nose', down: 'On the tail' } },
  ski: { it: 'a ski', round: 'The skis come round by themselves', grabs: { indy: 'Safety', melon: 'Stale', mute: 'Mute', tail: 'Tail' }, ends: { up: 'On the tips', down: 'On the tails' } },
};
// A line written for the board, as it is said to somebody on skis.
export const said = (text, gear) => (gear === 'ski' && typeof text === 'string' ? text.replace(NAMES.board.round, NAMES.ski.round).replace('the board', NAMES.ski.it) : text);
