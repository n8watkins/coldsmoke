// Boilerplate: it thawed, it froze, and now the run is made of iron. The kick goes straight down it, the snares do not. F minor with a crooked second step, 146.
import band, { beats, riff, glide, gate, steps, faders } from './band-drop.js';

const BPM = 146, STEP = 15 / BPM, BAR = 16 * STEP;

export default (words) => {
  const { note, hz, chord, tune, kit, list, NEVER, NODRUMS, shot, pitched, strum, walk } = words, { wail, ...drop } = band(words), { wee, woo, tok, drawbar, ...PLAYED } = drop.RECIPES; // no siren up here, and nobody carries an organ
  // `open` is how far the amplifier opens its mouth.
  const CHORDS = {
    Fc: { ...chord('F1', 'G#3 C4 F4 G#4'), open: 0.6 }, Fm: { ...chord('F1', 'C4 F4 G#4 C5'), open: 1 }, Fw: { ...chord('F1', 'F4 G#4 C5 F5'), open: 1.5 },
    Ab: { ...chord('G#1', 'C4 D#4 G#4 C5'), open: 1.1 }, Gb: { ...chord('F#1', 'C#4 F#4 A#4 C#5'), open: 1.3 }, Bb: { ...chord('A#1', 'C#4 F4 A#4 C#5'), open: 1.1 }, // Bb minor
    C:  { ...chord('C2', 'C4 E4 G4 A#4'), open: 1.4 }, Db: { ...chord('C#2', 'C#4 F4 G#4 C#5'), open: 1.2 }, Eb: { ...chord('D#2', 'A#3 D#4 G4 A#4'), open: 1.2 },
  };

  // Teeth on a chairlift in January.
  const CHATTER = tune(`
    F5:1 F5:1 r:2 F5:1 G#5:1 r:2 C6:2 A#5:2 G#5:2 r:2    | F5:1 F5:1 r:2 F5:1 G#5:1 r:2 D#5:2 F5:4 r:2 | G#5:1 G#5:1 r:2 G#5:1 C6:1 r:2 D#6:2 C#6:2 C6:2 r:2 | A#5:1 A#5:1 r:2 A#5:1 C#6:1 r:2 A#5:2 F#5:4 r:2 |
    F5:1 F5:1 r:2 F5:1 G#5:1 r:2 C6:2 A#5:2 G#5:2 r:2    | F5:1 F5:1 r:2 F5:1 G#5:1 r:2 C6:2 D#6:4 r:2 | F6:1 F6:1 r:2 F6:1 C#6:1 r:2 G#5:2 C#6:2 F6:2 r:2   | E6:1 E6:1 r:2 C6:1 G5:1 r:2 A#5:2 G5:4 r:2   `);
  // The village band has come up with the first cabin.
  const POLKA = tune(`
    A#5:3 C6:1 C#6:4 A#5:2 r:6 | C6:3 A#5:1 G#5:4 F5:2 r:6   | G5:3 G#5:1 A#5:4 G5:2 r:6    | G#5:2 G5:2 F5:6 r:6        |
    A#5:3 C6:1 C#6:4 F6:2 r:6  | F6:3 D#6:1 C#6:4 G#5:2 r:6  | A#5:3 C#6:1 F#6:4 C#6:2 r:6  | E6:4 C6:2 A#5:2 G5:2 r:6   `);
  // The board goes one way and the rider another: five steps down, none of them on the beat, and then a hold that is no hold.
  const NOGRIP = tune(`
    C6:3 A#5:3 G#5:3 G5:3 F5:4 | F#5:6 r:2 F5:2 F#5:2 A#5:2 r:2  | C6:3 A#5:3 C6:3 C#6:3 C6:4 | E5:6 r:2 G5:2 A#5:2 G5:2 r:2 |
    C6:3 A#5:3 G#5:3 G5:3 F5:4 | F#5:6 r:2 A#5:2 C#6:2 A#5:2 r:2 | C#6:3 C6:3 A#5:3 G#5:3 F5:4 | E5:4 G5:2 A#5:2 C6:6 r:2     `);
  // Ski poles, leaned against a hut. One of them leans on the next one, and the next one gives way.
  const POLES = tune(`
    C6:2 C#6:1 C6:1 G#5:4 F5:2 G5:2 G#5:2 r:2 | F5:2 G#5:2 C#6:6 r:6 | D#6:2 F6:1 D#6:1 C6:4 G#5:2 A#5:2 C6:2 r:2  | A#5:2 G5:2 D#5:6 r:6 |
    C6:2 C#6:1 C6:1 G#5:4 F5:2 G5:2 G#5:2 r:2 | F5:2 G#5:2 F6:6 r:6  | F6:2 D#6:1 C#6:1 A#5:4 C#6:2 C6:2 A#5:2 r:2 | G5:2 A#5:2 C6:6 r:6   `);
  // Left edge, right edge, left edge, and a skid.
  const EDGES = tune(`
    F5:3 C6:3 r:2 D#5:3 A#5:3 r:2 | C#5:3 G#5:3 r:2 G5:2 F5:2 C5:2 r:2   | F5:3 C6:3 r:2 G#5:3 D#6:3 r:2 | C#6:4 r:2 A#5:2 F#5:6 r:2      |
    F5:3 C6:3 r:2 D#5:3 A#5:3 r:2 | C#5:3 G#5:3 r:2 G5:2 G#5:2 C6:2 r:2  | A#5:3 F6:3 r:2 G#5:3 C#6:3 r:2 | C5:2 E5:2 G5:2 A#5:2 C6:6 r:2 `);
  const MELTWATER = tune(`
    F5:4 r:4 C5:4 G#4:4  | r:4 G#4:2 C5:2 F5:8 | A#4:4 r:4 C#5:4 F5:4 | r:4 E5:2 D#5:2 C5:8  |
    F5:4 r:4 C5:4 G#4:4  | r:4 C#5:2 F5:2 G#5:8 | F#5:4 r:4 C#5:4 A#4:4 | r:4 G4:2 A#4:2 C5:8 `);
  // The menu, and the bench in front of the hut.
  const THAW = tune(`
    F5:2 r:2 F5:2 G#5:2 C6:8 | C#6:4 C6:4 G#5:8 | D#6:2 r:2 D#6:2 C6:2 G#5:8   | G5:4 A#5:4 G5:8 |
    F5:2 r:2 F5:2 G#5:2 C6:8 | C#6:4 F6:4 C#6:8 | A#5:2 r:2 A#5:2 C#6:2 F#6:8  | E6:4 C6:4 G5:8  `);
  const DONE = tune('F5:1 F5:1 r:2 F5:1 G#5:1 r:2 C6:2 D#6:2 F6:4');
  const UPSTAIRS = tune('C#5:1 C#5:1 r:2 C#5:1 F5:1 r:2 G#5:2 C#6:4 r:2 | D#5:1 D#5:1 r:2 D#5:1 G5:1 r:2 A#5:2 D#6:4 r:2 | F5:1 F5:1 r:2 F5:1 G#5:1 r:2 C6:2 F6:4 r:2 | G5:1 G5:1 r:2 G5:1 C6:1 r:2 E6:2 G6:6');

  const GROOVES = {
    iron: kit({
      kick: '9...9...9...9... | 9...9...9...9.7.', stomp: '9...9...9...9... | 9...9...9...9...', crack: '....9......9...6 | ....9..6..9..9..', ghost: '.......4.4....3. | ..3..4......4...', hat: '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.55', edgeL: '..7.......7..... | ..7.......7.....', edgeR: '......7.......7. | ......7.......7.',
      ride: '..7...7...7...7. | ..7...7...7...7.', tamb: '5353535353535353 | 5353535353535353', clank: '.......5........ | .............5..', one146: '9.......9....... | 9.......9.......', two146: '....9......9.... | ....9.....9..9..',
    }),
    polka: kit({
      kick: '9...9...9...9... | 9...9...9...9.7.', stomp: '9...9...9...9... | 9...9...9...9...', crack: '..9...9...9..9.. | ..9...9...9..9.6', ghost: '.....4.....4...3 | .....4.....4....', hat: '7.5.7.5.7.5.7.5. | 7.5.7.5.7.5.7.55', edgeL: '..7.......7..... | ..7.......7.....', edgeR: '......7.......7. | ......7.......7.',
      ride: '8...8...8...8... | 8...8...8...8...', tamb: '5.7.5.7.5.7.5.7. | 5.7.5.7.5.7.5.77', one146: '9...9...9...9... | 9...9...9...9...', two146: '..9...9...9..9.. | ..9...9...9..9..',
    }),
    // Nothing holds: the snare is never where the foot is.
    skid: kit({
      kick: '9...9...9...9... | 9...9...9.7.9.7.', stomp: '9...9...9...9... | 9...9...9...9...', crack: '......9......9.. | ...9..9....9..9.', ghost: '..4.....4.4..... | .4......4.......', hat: '7575757575757575 | 7575757575757577', edgeL: '....7........... | ......7.........', edgeR: '............7... | ............7..8', ride: '7...7...7...7... | 7...7...7...7...', tamb: '..7...7...7...7. | ..7...7...7...7.',
      clank: '...........6.... | .........6......', rub: '................ | ................', one146: '9.......9....... | 9.......9.......', two146: '......9......9.. | ...9..9....9..9.',
    }),
    weave: kit({
      kick: '7...7...7...7... | 7...7...7...7.5.', rim: '...7..7....7..7. | ...7..7....7..77', ghost: '.....3...3...... | .....3.......3..', hat: '6.4.6.4.6.4.6.4. | 6.4.6.4.6.4.6.44', ride: '6...6...6...6... | 6...6...6...6...', tamb: '..5...5...5...5. | ..5...5...5...5.', clank: '.6.....6.....6.. | .6.....6..6.....',
      one146: '6...6...6...6... | 6...6...6...6...',
    }),
    half: kit({ kick: '9.....7.......7. | 9.....7...7.....', stomp: '9............... | 9...............', crack: '........9....... | ........9....7..', ghost: '...........4..4. | ...........4....', hat: '6...4...6...4... | 6...4...6...4.4.', rub: '................ | ............8...', one146: '6............... | 6...............', two146: '........7....... | ........7.......' }),
    rest: kit({ kick: '7...7...7...7... | 7...7...7...7...', rim: '....6......6.... | ....6.....6..6..', ghost: '.......3.......3 | .......3........', hat: '..5...5...5...5. | ..5...5...5...5.', clank: '.............5.. | .....5..........', one146: '6...6...6...6... | 6...6...6...6...' }),
    // The menu: a hut full of people, heard from the car park.
    wall: kit({ kick: '9...9...9...9... | 9...9...9...9...', stomp: '9...9...9...9... | 9...9...9...9...', crack: '....5......5.... | ....5.....5..5..' }),
  };
  const none = '................';
  const FILLS = [
    kit({ kick: '9...9...9.......', stomp: '9...9...9.......', crack: '....9..9........', snare: '..........9.9999', ghost: none, hat: '7.5.7.5.........', edgeL: '..8.............', edgeR: '......8.........', two146: '....9..9........' }),
    kit({ kick: '9...9...........', stomp: '9...9...........', crack: '....9...........', ghost: none, hat: '7.5.7...........', edgeL: '..8.............', edgeR: none, tamb: '7575............', ride: '..7.............', clank: none, one146: '9...............', two146: '....9...........', rim: none, spin: '........9.......' }),
    kit({ kick: '9.9.9.9.9.......', stomp: '9...9...9.......', crack: '...9..9..9......', snare: '............9.99', ghost: none, hat: '7.5.7.5.7.......', edgeL: none, edgeR: none, two146: '...9..9..9......' }),
    kit({ kick: '9...9...9...9...', stomp: '9...9...9...9...', crack: '....9...........', ghost: none, hat: '7.5.7.5.........', edgeL: none, edgeR: none, rub: '........9...9...', wick: '......9.......9.', two146: '....9...........' }),
  ];
  const NUDGE = kit({ kick: '9...9...9...9.8.', crack: '....9..7..9..9.9', wick: '..............8.' });

  // ---- The bass ----
  // Two saws and a square into an amplifier, the amplifier into a filter that chews, and that into another amplifier. The chewing is written out as well (`chew`, o for open),
  // because a mouth that opens where the notes do not begin is what makes it rude. The floor under it is a clean sine: distortion eats the lowest octave.
  const growl = (line, how, chew) => ({ strum: true, len: BAR + 0.01, ch: 1, make(p, c) {
    const notes = riff(c, line, how, { STEP }), mouth = [[0, 260]], bites = chew ? [...chew].flatMap((x, i) => (x === 'o' ? [{ t: i * STEP, len: STEP * 2, hard: i % 4 === 0 }] : [])) : notes;
    bites.forEach((e, k) => {
      const wide = Math.min(4200, (e.hard ? 2700 : 1500) * c.open), room = Math.min(e.len, (bites[k + 1]?.t ?? BAR) - e.t);
      mouth.push([e.t + 0.0005, 300], [e.t + (e.hard ? 0.022 : 0.012), wide], [e.t + Math.max(0.04, room * 0.92), 300]);
    });
    const pitch = glide(notes, hz, 12), out = p.drive(3.8, p.hp(95, 0.6, p.peak(1500, 0.7, 8, p.lp(5600, 0.6)))), loud = p.drive(3, steps(p.lp(mouth, 9, out)));
    p.osc('sawtooth', pitch, gate(notes, 0.5, 0.82), loud, -11); p.osc('sawtooth', pitch, gate(notes, 0.5, 0.82), loud, 10); p.osc('square', glide(notes, hz, 24), gate(notes, 0.16, 0.82), loud);
    p.osc('sine', glide(notes, hz), gate(notes, 0.42, 0.88)); p.osc('triangle', glide(notes, hz), gate(notes, 0.14, 0.88));
  } });

  const low = [note('E1'), note('D#2')];
  const PARTS = {
    bites:  { on: 'bite', chord: true, vel: 0.95, release: 0.008, bars: strum('9--------------- | ................') },
    barks:  { on: 'bark', chord: true, vel: 0.95, release: 0.008, bars: strum('................ | 9---------------') },
    chews:  { on: 'chew', chord: true, vel: 0.95, release: 0.008, bars: strum('9---------------') },
    pumps:  { on: 'grunt', low, vel: 0.95, release: 0.015, bars: walk('..R...R...R..R8. | ..R...R...R..75.') },
    snaps:  { on: 'grunt', low, vel: 0.95, release: 0.015, bars: walk('R.R..8R...R.5.7. | R.R..8R...R.7.n.') },
    grumbles: { on: 'grunt', low, vel: 0.8, release: 0.03, bars: walk('R...R.....5...7. | R...R.....7...n.') },
    mumble: { on: 'bite', chord: true, vel: 0.5, release: 0.02, bars: strum('9---------------') },
    leans:  { on: 'chew', chord: true, vel: 0.7, release: 0.03, bars: strum('9---------------') },
    hums:   { on: 'organ', chord: true, vel: 0.6, release: 0.1, bars: strum('7-------6-------') },
    saws:   { on: 'chop', chord: true, vel: 0.9, sway: 0.5, need: 0.2, release: 0.008, bars: strum('9---....9.9..... | 9---......9..9..') },
    flicks: { on: 'chop', chord: true, vel: 0.85, need: 0.3, release: 0.006, bars: strum('..8...8...8...8. | ..8...8...8..88.') },
    knocks: { on: 'chop', chord: true, vel: 0.85, sway: 0.5, need: 0.2, release: 0.006, bars: strum('9..9............ | 9..9..9.........') },
    oompah: { on: 'brass', chord: true, vel: 1.15, need: 0.15, release: 0.02, bars: strum('..8...8...8...8. | ..8...8...8..88.') },
    shouts: { on: 'brass', chord: true, vel: 0.85, need: 0.5, release: 0.03, bars: strum('9.............9- | 9.........9.....') },
  };
  const need = { ...NODRUMS, one146: NEVER, two146: NEVER, tamb: NEVER, stomp: NEVER, crack: NEVER, clank: NEVER, edgeL: NEVER, edgeR: NEVER, wick: NEVER, rub: NEVER, spin: NEVER };
  const buzz = (score, o) => ({ score, on: 'buzz', vel: 0.85, ...o }), tink = (score, o) => ({ score, on: 'tink', vel: 0.85, ...o }), horn = (score, o) => ({ score, on: 'horn', vel: 0.85, ...o }), twang = (score, o) => ({ score, on: 'twang', vel: 0.85, ...o });
  const honk = (score, o) => [buzz(score, { down: 12, sway: 0.6, ...o }), tink(score, { sway: -0.6, ...o, vel: 0.75 })]; // the kazoo goes low and rude, and the ski poles say the same thing up here, from the other side
  const SECTIONS = {
    title: { chords: list('Fc Db Ab C Fc Bb Gb C'), groove: 'wall', parts: list('mumble'), need: { ...need, kick: 0, stomp: 0, crack: 0 }, takes: [[tink(THAW, { vel: 0.7 })], [buzz(THAW, { vel: 0.4 })]], lanes: { drum: [260, 260, 320, 600, 320, 260, 260, 320, 700], riff: [500, 600, 800, 1300, 800, 500, 600, 800, 1500] }, then: 'title' },
    intro: { chords: list('Fc Fc Fm Fm'), groove: 'iron', parts: list('bites barks'), need: { ...need, one146: 0, two146: 0, stomp: 0, wick: 0 }, takes: [[]], lanes: { drum: [500, 900, 1800, 5000, 14000], riff: [260, 400, 700, 1400, 4000] }, then: 'build' },
    dropin: { chords: list('Db C'), groove: 'iron', parts: list('chews'), need: { ...need, one146: 0, two146: 0, stomp: 0 }, takes: [[]], lanes: { drum: [700, 2500, 12000], riff: [300, 900, 4000] }, then: 'build' },
    build: { chords: list('Db Eb C'), groove: 'iron', parts: list('chews flicks'), need: { hat: 0, kick: 0, stomp: 0, tamb: 0, one146: 0, two146: NEVER, flicks: 0, crack: NEVER }, takes: [[buzz(UPSTAIRS, { from: 16, at: -16, vel: 0.65 })]], lanes: { drum: [1500, 4000, 9000, 18000], riff: [500, 1200, 3000, 12000] }, gap: true, riser: 2, then: null },
    fall: { chords: list('Fc Fm Ab Gb Fm Fw Db C'), groove: 'iron', parts: list('bites barks'), drop: true, takes: [honk(CHATTER), honk(CHATTER, { vel: 0.95 }), [twang(CHATTER, { down: 12, to: 64 }), ...honk(CHATTER, { from: 64 }), buzz(CHATTER, { from: 64, vel: 0.5 })]] },
    sunrise: { chords: list('Bb Fm C Fm Bb Db Gb C'), groove: 'polka', parts: list('pumps oompah'), drop: true, takes: [[horn(POLKA, { down: 12, sway: 0.4 }), buzz(POLKA, { vel: 0.55, sway: -0.4 })], [buzz(POLKA, { to: 64, vel: 0.6 }), horn(POLKA, { from: 64, down: 12, sway: 0.4 }), twang(POLKA, { from: 64, down: 12, vel: 0.6, sway: -0.4 })]] },
    couloir: { chords: list('Fc Gb Fm C Fc Gb Bb C'), groove: 'skid', parts: list('chews knocks'), drop: true, dark: true, takes: [[twang(NOGRIP)], [horn(NOGRIP, { vel: 0.7 }), twang(NOGRIP, { vel: 0.5 })]] },
    glades: { chords: list('Fm Db Ab Eb Fm Db Bb C'), groove: 'weave', parts: list('snaps knocks'), drop: true, takes: [[tink(POLES, { vel: 1.25, sway: 0.5 })], [tink(POLES, { vel: 1.15, sway: 0.5 }), buzz(POLES, { down: 12, vel: 0.45 })]] },
    gully: { chords: list('Fm Fm Fm Gb Fm Fm Bb C'), groove: 'skid', parts: list('snaps saws shouts'), drop: true, takes: [[buzz(EDGES, { vel: 0.6 })], [twang(EDGES, { down: 12 }), tink(EDGES, { vel: 0.7 })]] },
    creek: { chords: list('Fc Fc Bb C Fc Db Gb C'), groove: 'rest', parts: list('grumbles knocks'), drop: true, takes: [[twang(MELTWATER)], [tink(MELTWATER, { up: 12, vel: 0.7 })]] },
    open: { chords: list('Fc Db Bb C'), groove: 'half', parts: list('leans hums'), takes: [[], [tink(THAW, { to: 64 })]] },
    climb: { chords: list('Db Eb Fm C'), groove: 'iron', parts: list('chews flicks'), riser: 2, takes: [[buzz(UPSTAIRS, { vel: 0.65 }), horn(UPSTAIRS, { down: 12, vel: 0.5 })]] },
    glory: { chords: list('Fm Fw Ab Gb Fm Fw Db C'), groove: 'iron', parts: list('bites barks saws shouts'), drop: true, need: { more: 0, saws: 0, shouts: 0, tamb: 0.3 }, takes: [[...honk(CHATTER), buzz(CHATTER, { vel: 0.6 }), horn(CHATTER, { down: 12, vel: 0.6 })]] },
    snowed: { chords: list('Fc Db'), parts: list('hums'), need, takes: [[]], lanes: { riff: [500, 700, 900] }, then: 'snowed' },
    dig: { chords: list('Db C'), groove: 'iron', parts: list('chews'), need: { kick: 0, stomp: 0, hat: 0, one146: 0, two146: NEVER, crack: NEVER, tamb: 0 }, takes: [[]], lanes: { drum: [500, 2000, 14000], riff: [250, 900, 8000] }, gap: true, then: null },
    summit: { chords: list('Fw'), parts: list('hums mumble'), need, takes: [honk(DONE)], then: 'results' },
    results: { chords: list('Fc Db Ab C Fc Bb Gb C'), groove: 'rest', parts: list('grumbles hums'), need: { ...need, hat: 0, kick: 0, rim: 0, one146: 0, clank: 0 }, takes: [[tink(THAW)], [buzz(THAW, { vel: 0.45 })]], then: 'results' },
  };

  return {
    ...drop, BPM, SHIFT: -6, HOME: 'Fm', CHORDS, SECTIONS, GROOVES, FILLS, NUDGE, PARTS, LANES: [...drop.LANES, 'crack', 'stomp', 'clank', 'edgeL', 'edgeR', 'one146', 'two146'], RIPE: [2, 8], TURN: 4, PUMP: 0.8, ECHO: 3, GAIN: -1.9,
    PLAYLIST: {
      'Bunny slope': ['fall', 'glades', 'sunrise'], 'Summit bowl': ['fall', 'sunrise', 'open'], 'The gully': ['gully', 'fall', 'gully', 'open'], 'Boulder field': ['couloir', 'gully', 'fall'],
      Couloir: ['couloir', 'open', 'couloir', 'gully'], 'The throat': ['couloir', 'gully'], Glades: ['glades', 'fall', 'glades', 'open'], 'The creek': ['creek', 'open', 'glades'], Deadfall: ['gully', 'glades'],
      'Big timber': ['glades', 'open', 'creek', 'sunrise'], 'Dark timber': ['creek', 'glades', 'couloir'], 'Left and right': ['gully', 'glades', 'gully', 'open'], Zigzag: ['couloir', 'gully', 'couloir', 'fall'],
      'The roots': ['creek', 'gully', 'creek'], 'Root canal': ['gully', 'creek', 'gully'], Windfall: ['glades', 'gully', 'glades'], 'Close timber': ['couloir', 'glades', 'fall'], 'Breathing space': ['open', 'sunrise', 'open'],
      'The split': ['couloir', 'fall', 'couloir'], 'The squeeze': ['couloir', 'gully', 'couloir'], Matchsticks: ['couloir', 'fall', 'couloir'],
      'Terrain park': ['fall', 'gully', 'sunrise', 'open'], 'Jib yard': ['gully', 'fall', 'glades'], 'The pipe': ['gully', 'open', 'sunrise'], 'Kicker line': ['fall', 'couloir', 'sunrise'],
      'The deck': ['sunrise', 'fall'], Superpipe: ['gully', 'couloir', 'gully', 'fall'], 'The bowl': ['open', 'glades', 'sunrise'], 'Rail garden': ['gully', 'sunrise', 'open'], 'Jump line': ['fall', 'couloir', 'gully', 'sunrise'], 'The monster': ['climb', 'glory'],
      'The big one': ['climb', 'glory'], 'The gap': ['climb', 'glory'], 'Home run': ['glory'], 'The cloud': ['open', 'sunrise'], other: ['fall', 'sunrise', 'couloir', 'open', 'glades', 'gully'],
    },
    HOW: { ...drop.HOW, buzz: { hold: 0.9, release: 0.02 } },
    NEED: { ...drop.NEED, one146: 0.12, two146: 0.12, stomp: 0.08, crack: 0.1, clank: 0.3, edgeL: 0.24, edgeR: 0.24, rim: 0.06 },
    DESK: {
      ...faders(drop.DESK, { hat: 1, chop: -2 }), edgeL: [-8.5, 'drums', -20, 0], edgeR: [-8.5, 'drums', -20, 0], one146: [-14, 'drums', 0, 0], two146: [-15, 'drums', 0, 0], stomp: [-9, 'drums', 0, 0], crack: [-9.5, 'drums', -20, 0], clank: [-8, 'drums', -14, -16],
      bite: [-4, 'riffBass', 0, 0], bark: [-4, 'riffBass', 0, 0], chew: [-4, 'riffBass', 0, 0], grunt: [-1.5, 'riffBass', 0, 0], buzz: [-9.5, 'tape', -14, -12], tink: [-7, 'tape', -9, -9],
    },
    RECIPES: {
      ...PLAYED,
      bite: growl('R.R8.R3-..RRb-R-', 'x..z..x.....x/..'), bark: growl('R.R8.R7-.5-.3-b-', 'x..z..x..x..x/x.'), chew: growl('R-----------b-R-', 'x...........x/..', 'o..o..o.o..oo.o.'),
      // One bite of it, for lines that go for a walk.
      grunt: pitched([28, 33, 38, 43], 0.5, (p, f) => {
        const a = (v) => [[0, 0], [0.003, v], [0.2, v * 0.7], [0.49, 0]], out = p.drive(3.8, p.hp(95, 0.6, p.peak(1500, 0.7, 8, p.lp(5600, 0.6)))), loud = p.drive(3, steps(p.lp([[0, 300], [0.016, 2300], [0.2, 420], [0.5, 280]], 9, out)));
        p.osc('sawtooth', f * 2, a(0.5), loud, -11); p.osc('sawtooth', f * 2, a(0.5), loud, 10); p.osc('square', f * 4, a(0.14), loud); p.osc('sine', f, a(0.42)); p.osc('triangle', f, a(0.14));
      }),
      // A kazoo with a very large amplifier.
      buzz: pitched([57, 63, 69, 75, 81, 87], 1.1, (p, f) => {
        const way = [[0, f * 0.86], [0.035, f * 1.015], [0.07, f]], a = (v) => [[0, 0], [0.006, v], [0.12, v * 0.85], [1.04, v * 0.75], [1.09, 0]];
        const out = p.hp(330, 0.5, p.peak(1050, 1.6, 7, p.peak(2500, 2, 4, p.lp(4400, 0.7, p.drive(1.5))))), skin = p.drive(3.2, out), all = [p.osc('sawtooth', way, a(0.4), skin), p.osc('square', way.map(([t, x]) => [t, x * 1.004]), a(0.22), skin)];
        const shake = p.amp(1, all[0].detune); shake.connect(all[1].detune); p.osc('sine', 6.3, [[0, 0.0001], [0.16, 0.0001], [0.34, 26], [1.1, 34]], shake);
        p.osc('sine', way, a(0.3), p.drive(1.2));
      }),
      // An aluminium pole on another aluminium pole.
      tink: pitched([57, 63, 69, 75, 81, 87], 0.8, (p, f) => {
        for (const [k, v, t] of [[1, 0.6, 0.78], [2.76, 0.26, 0.26], [5.4, 0.2, 0.14], [8.9, 0.1, 0.06]]) if (f * k < 11000) p.osc('sine', f * k, [[0, 0], [0.001, v], [t, 0]]);
        p.osc('triangle', f, [[0, 0], [0.001, 0.2], [0.3, 0]], p.lp(3000, 0.5)); p.noise([[0, 0], [0.0006, 0.4], [0.006, 0]], p.bp(5200, 1));
      }),
      // An edge on ice, between any two beats: one ski on the left, the other one on the right. It chatters, because nobody can hold it there.
      ...Object.fromEntries([['edgeL', -0.6], ['edgeR', 0.6]].map(([name, side]) => [name, { variants: 2, ...shot(0.2, (p) => {
        const teeth = p.amp(0.62, p.hp(1700, 0.7, p.lp(9500, 0.5, p.pan(side)))); p.osc('triangle', [[0, p.r.range(96, 110)], [0.19, p.r.range(62, 72)]], [[0, 0.38], [0.199, 0.38]], teeth.gain);
        for (const [f, q, v] of [[2350, 4, 0.5], [3900, 5, 0.7], [6200, 4, 0.7]]) p.noise([[0, 0], [0.011, v], [0.075, v * 0.62], [0.19, 0]], p.bp([[0, f * 0.84], [0.08, f * 1.1], [0.19, f * 0.93]], q, teeth));
      }, 2) }])),
      // A snare drum with its belt two holes too tight.
      crack: { variants: 2, ...shot(0.2, (p) => {
        const f = p.r.range(296, 312), out = p.drive(3, p.hp(200, 0.6, p.peak(3100, 1, 3, p.lp(9500, 0.4))));
        p.osc('triangle', [[0, f * 1.7], [0.012, f]], [[0, 0], [0.0008, 0.9], [0.05, 0.3], [0.14, 0]], out); p.osc('sine', f * 1.52, [[0, 0], [0.001, 0.4], [0.05, 0]], out);
        for (const side of [-0.5, 0.5]) p.noise([[0, 0], [0.0008, 0.75], [0.05, 0.42], [0.125, 0.3], [0.142, 0]], p.hp(850, 0.6, p.pan(side, out)));
      }, 2) },
      stomp: shot(0.24, (p) => { const out = p.drive(5, p.hp(120, 0.6, p.lp(3600, 0.6))); p.osc('sine', [[0, 330], [0.02, 130], [0.09, 74]], [[0, 0], [0.0012, 1], [0.08, 0.55], [0.23, 0]], out); p.noise([[0, 0], [0.0006, 0.8], [0.014, 0]], p.bp(2400, 0.7, out)); }),
      clank: { variants: 2, ...shot(0.4, (p) => { const f = p.r.range(1150, 1320); for (const [k, v, t] of [[1, 0.5, 0.36], [1.52, 0.35, 0.22], [2.77, 0.4, 0.16], [4.3, 0.25, 0.08]]) p.osc('sine', f * k, [[0, 0], [0.0008, v], [t, 0]]); p.noise([[0, 0], [0.0006, 0.6], [0.008, 0]], p.bp(3800, 0.9)); }) },
      one146: beats(BPM, { kick: '8...8...8...8..5', ghost: '..4..3....4..3..', hat: '8.6.8.6686.68.66' }, 0, { tone: 1.05 }), two146: beats(BPM, { snare: '8...8...8...8...', ghost: '...4..3...44...3', hat: '7.6.7.667.6.7.66' }, 0, { tone: 1.05 }),
    },
  };
};
