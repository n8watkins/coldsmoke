// The dial: which stations there are, in the order the knob goes past them. The first one's song is in audio.js, the others' in files of
// their own, and one is only read and its instruments only made when somebody tunes in to it.
//
// A song is a function of the words it is written in (see WORDS in audio.js) and returns:
//   BPM, LAZY, ROLL   tempo; how late the odd sixteenths come, and how late the off-beat eighths, in sixteenths
//   SHIFT             semitones from D major to its key. Gates, calls and clicks follow
//   CHORDS, HOME      see `chord` there; HOME is the one to fall back on
//   SECTIONS          pages of the story. Every song has title, intro, dropin, build, fall, climb, glory, snowed, dig, summit and results,
//                     and as many more as it likes. They mean what they mean in audio.js, and `parts` names who else plays, see below
//   PLAYLIST          for each kind of country, the pages that suit it, and `other`
//   GROOVES, FILLS    drums. LANES are drums of its own, besides the usual ones
//   RECIPES           instruments of its own. One called like a common one ('kick') takes its place. `strum`: made once for every chord
//   DESK              channels: [dB, group, dB to the hall, dB to the echo, high-pass], the group drums, bass, pad, tape or stage,
//                     or riff and riffBass, which the lane `riff` of a section opens and shuts
//   HOW               how a tune's instrument is held: { hold: times the written length, release, attack }
//   NEED              how hot the ride must be before a layer or a part joins in
// and now and then GAIN, FADER, ECHO (in sixteenths), PUMP (how far a kick pushes the rest aside), WOW, DUST, LATE, CALM (no risers),
// BARE (no pads), RIPE and TURN (in bars: how soon a landing or a new zone may change the tune).
//
// Parts. { on: instrument, bars, vel, need, to: channel, late, loose, pan, sway }, and one of
//   chord: true       `bars` is a strum: the whole chord, as hard as it says
//   low: [from, to]   `bars` is a walk through the chord's own steps, kept between these two notes
//   from              `bars` picks notes of the chord, counted up from this one
import thaw from './song-thaw.js';
import bolts from './song-bolts.js';
import groomer from './song-groomer.js';
import boots from './song-boots.js';
import cabin from './song-cabin.js';
import summit from './song-summit.js';
import tailgate from './song-tailgate.js';
import gondola from './song-gondola.js';
import machine from './song-machine.js';
import avalanche from './song-avalanche.js';

// Nothing to hear, but the gates and the goals still need a chord to stand on.
const silence = ({ SONG, chord }) => ({
  BPM: 172, CHORDS: { home: chord('D2', 'A3 D4 F#4 A4 E5') }, PLAYLIST: SONG.PLAYLIST, GROOVES: {}, FILLS: SONG.FILLS, BASS: {}, COMPS: {}, NEED: {},
  SECTIONS: Object.fromEntries(Object.entries(SONG.SECTIONS).map(([k, s]) => [k, { chords: s.chords.map(() => 'home'), takes: [[]], then: s.then, drop: s.drop }])),
  RIPE: [3, 8], TURN: 4, SILENT: true, BARE: true, CALM: true,
});

export const STATIONS = [
  { id: 'front', freq: '88.1', name: 'Cold Front', about: 'Fast drums and bright bells' },
  { id: 'thaw', freq: '91.4', name: 'Slow Thaw', about: 'Lazy beats by the stove', write: thaw },
  { id: 'bolts', freq: '94.7', name: 'Loose Bolts', about: 'Loud guitars, no brakes', write: bolts },
  { id: 'cabin', freq: '97.3', name: 'Cabin Strings', about: 'Fast picking, stomps and claps', write: cabin },
  { id: 'groomer', freq: '99.2', name: 'Night Groomer', about: 'Neon lights on fresh snow', write: groomer },
  { id: 'summit', freq: '101.7', name: 'High Summit', about: 'Horns, drums and a big view', write: summit },
  { id: 'boots', freq: '103.5', name: 'Warm Boots', about: 'Sunny bass, big echo', write: boots },
  { id: 'tailgate', freq: '104.5', name: 'Tailgate', about: 'Twang and a rolling beat', write: tailgate },
  { id: 'gondola', freq: '105.5', name: 'Gondola Disco', about: 'Mirror ball on the way up', write: gondola },
  { id: 'machine', freq: '106.9', name: 'Machine Room', about: 'Hard kick, acid till dawn', write: machine },
  { id: 'avalanche', freq: '107.9', name: 'Low Rumble', about: 'Deep bass, slow and heavy', write: avalanche },
  { id: 'none', freq: 'Off', name: 'Just the mountain', about: 'No music, only wind and snow', write: silence },
  { id: 'own', freq: 'Yours', name: 'Your own', about: 'Songs from your device', write: silence },
];
export const stationOf = (id) => STATIONS.find((s) => s.id === id);
