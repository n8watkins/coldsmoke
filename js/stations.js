// The dial: which stations there are, in the order the knob goes past them, and the songs of each. The very first song is in audio.js, the
// others in files of their own, and one is only fetched and its instruments only made when it is about to be played, see tuner.js.
//
// A new song: js/song-<word>.js, and a line in the `songs` of its station: { id, title, write: () => import('./song-<word>.js') }. The title has up
// to 20 characters. `write` may also be the song itself. A new station: a line in STATIONS at its place on the dial, with a name of up to 18
// characters, a line about it of up to 30, and at least one song. Everything else (the order, the page, the tests) finds them by itself.
// Songs of one station usually share a band: a file band-<station>.js, or the station's first song, that brings the instruments.
//
// A song is a function of the words it is written in (see WORDS in audio.js) and returns:
//   BPM, LAZY, ROLL   tempo; how late the odd sixteenths come, and how late the off-beat eighths, in sixteenths
//   SHIFT             semitones from D major to its key. Gates, calls and clicks follow
//   CHORDS, HOME      see `chord` there; HOME is the one to fall back on
//   SECTIONS          pages of the story. Every song has title, intro, dropin, build, fall, climb, glory, snowed, dig, summit and results,
//                     and as many more as it likes. They mean what they mean in audio.js, and `parts` names who else plays, see below
//   PLAYLIST          for each kind of country, the pages that suit it, and `other`
//   GROOVES, FILLS    drums. LANES are drums of its own, besides the usual ones
//   BAND              whose instruments these are. Songs of the same band share a recording whenever the name is the same, so what differs
//                     needs a name of its own. Without it the song is a band by itself
//   RECIPES           instruments of its own. One called like a common one ('kick') takes its place. `strum`: made once for every chord
//   DESK              channels: [dB, group, dB to the hall, dB to the echo, high-pass], the group drums, bass, pad, tape or stage,
//                     or riff and riffBass, which the lane `riff` of a section opens and shuts
//   HOW               how a tune's instrument is held: { hold: times the written length, release, attack, glide: seconds from one note to the next }
//   NEED              how hot the ride must be before a layer or a part joins in
// and now and then GAIN, FADER, ECHO (in sixteenths), PUMP (how far a kick pushes the rest aside), WOW, DUST, LATE, CALM (no risers),
// BARE (no pads), RIPE and TURN (in bars: how soon a landing or a new zone may change the tune).
//
// Parts. { on: instrument, bars, vel, need, to: channel, late, loose, pan, sway }, and one of
//   chord: true       `bars` is a strum: the whole chord, as hard as it says
//   low: [from, to]   `bars` is a walk through the chord's own steps, kept between these two notes
//   from              `bars` picks notes of the chord, counted up from this one

// Nothing to hear, but the gates and the goals still need a chord to stand on.
const silence = ({ SONG, chord }) => ({
  BPM: 172, CHORDS: { home: chord('D2', 'A3 D4 F#4 A4 E5') }, PLAYLIST: SONG.PLAYLIST, GROOVES: {}, FILLS: SONG.FILLS, BASS: {}, COMPS: {}, NEED: {},
  SECTIONS: Object.fromEntries(Object.entries(SONG.SECTIONS).map(([k, s]) => [k, { chords: s.chords.map(() => 'home'), takes: [[]], then: s.then, drop: s.drop }])),
  RIPE: [3, 8], TURN: 4, SILENT: true, BARE: true, CALM: true,
});

export const STATIONS = [
  { id: 'all', freq: 'Mix', name: 'All Lifts Open', about: 'Every station, shuffled' }, // has the songs of all the others
  { id: 'front', freq: '88.1', name: 'Cold Front', about: 'Fast drums and bright bells', songs: [
    { id: 'front', title: 'Powder Alarm' }, // written in audio.js, because its instruments play the chimes as well
    { id: 'front-2', title: 'Nobody on the Lift', write: () => import('./song-whistle.js') },
    { id: 'front-3', title: 'The Bear Is Awake', write: () => import('./song-bear.js') },
  ] },
  { id: 'cabin', freq: '89.7', name: 'Cabin Fever', about: 'Fiddles, boots and soup', songs: [
    { id: 'cabin-1', title: 'Wet Sock Reel', write: () => import('./song-reel.js') },
    { id: 'cabin-2', title: 'Shovel It Yourself', write: () => import('./song-shovel.js') },
    { id: 'cabin-3', title: 'Candle and a Half', write: () => import('./song-candle.js') },
  ] },
  { id: 'thaw', freq: '91.4', name: 'Slow Thaw', about: 'Lazy beats by the stove', songs: [
    { id: 'thaw', title: 'Steamed-Up Goggles', write: () => import('./song-thaw.js') },
    { id: 'thaw-2', title: 'Ten Below Midnight', write: () => import('./song-tenbelow.js') },
    { id: 'thaw-3', title: 'Socks on the Stove', write: () => import('./song-socks.js') },
  ] },
  { id: 'bolts', freq: '94.7', name: 'Loose Bolts', about: 'Loud guitars, no brakes', songs: [
    { id: 'bolts', title: 'Edges Not Included', write: () => import('./song-bolts.js') },
    { id: 'bolts-2', title: 'Shorts in April', write: () => import('./song-shorts.js') },
    { id: 'bolts-3', title: 'Nod If You\'re Cold', write: () => import('./song-nod.js') },
  ] },
  { id: 'drop', freq: '96.1', name: 'Rope Drop', about: 'Rude drums before nine', songs: [
    { id: 'drop-1', title: 'Patrol Says Maybe', write: () => import('./song-patrol.js') },
    { id: 'drop-2', title: 'Lift Line Shuffle', write: () => import('./song-shuffle.js') },
    { id: 'drop-3', title: 'Boilerplate', write: () => import('./song-boilerplate.js') },
  ] },
  { id: 'groomer', freq: '99.2', name: 'Night Groomer', about: 'Neon lights on fresh snow', songs: [
    { id: 'groomer', title: 'Blade Down, Radio Up', write: () => import('./song-groomer.js') },
    { id: 'groomer-2', title: 'Chains Required', write: () => import('./song-chains.js') },
    { id: 'groomer-3', title: 'Moon on Corduroy', write: () => import('./song-corduroy.js') },
  ] },
  { id: 'boots', freq: '103.5', name: 'Warm Boots', about: 'Sunny bass, big echo', songs: [
    { id: 'boots', title: 'Lunch Until Three', write: () => import('./song-boots.js') },
    { id: 'boots-2', title: 'The Drying Room', write: () => import('./song-drying.js') },
    { id: 'boots-3', title: 'Two Left Boots', write: () => import('./song-twoleft.js') },
  ] },
  { id: 'chair', freq: '105.9', name: 'Last Chair', about: 'One more, then really home', songs: [
    { id: 'chair-1', title: 'Keep Your Tips Up', write: () => import('./song-tips.js') },
    { id: 'chair-2', title: 'Who Took My Glove', write: () => import('./song-glove.js') },
    { id: 'chair-3', title: 'Goggle Tan', write: () => import('./song-goggle.js') },
  ] },
  { id: 'whumpf', freq: '107.3', name: 'Whumpf', about: 'It moved. Everybody heard it', songs: [
    { id: 'whumpf-1', title: 'Settling Snow', write: () => import('./song-settle.js') },
    { id: 'whumpf-2', title: 'The Roof Unloads', write: () => import('./song-roof.js') },
    { id: 'whumpf-3', title: 'Second Thermos', write: () => import('./song-thermos.js') },
  ] },
  { id: 'none', freq: 'Off', name: 'Just the mountain', about: 'No music, only wind and snow', songs: [{ id: 'none', title: '', write: silence }] },
  { id: 'own', freq: 'Yours', name: 'Your own', about: 'Songs from your device', songs: [{ id: 'own', title: '', write: silence }] },
];
// A song has a title, unless there is nothing to hear on its station or we cannot know what.
const titled = (s) => s.songs?.filter((x) => x.title) || [];
export const stationOf = (id) => STATIONS.find((s) => s.id === id);
export const songsOf = (id) => (id === 'all' ? STATIONS.flatMap(titled) : titled(stationOf(id) || {}));
export const homeOf = (song) => STATIONS.find((s) => s.songs?.some((x) => x.id === song));
// The line of a song. The name of a station stands for its first one.
export const songLine = (id) => homeOf(id)?.songs.find((x) => x.id === id) || stationOf(id)?.songs?.[0] || STATIONS.find((s) => s.songs).songs[0];
