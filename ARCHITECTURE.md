# Coldsmoke: how it fits together

A snowboarding game in raw WebGL2 and WebAudio. No engine, no libraries, no binary assets, no build step:
`index.html` plus ES modules in `js/`. Every mesh, texture, mountain and sound is generated in code at load.

It ships as a sandboxed web page, so: no network requests (a Google Fonts stylesheet is the one exception),
no downloads, no alert/confirm, audio only starts inside a click. `localStorage` may throw, so wrap it.
It has to hold 60 fps on an integrated GPU and run on phones: WebGL2 minimums (16 texture units, 4096 px textures),
no per-frame garbage in hot loops, no `texture()` with implicit derivatives inside shader loops (use `textureLod`).

## Conventions

- Metres, seconds, radians. x right, y up, **downhill is -z**. Course distance `d = -z`; `u` is metres right of the centreline.
- `math.js`: vec3 are `[x,y,z]`, quaternions `[x,y,z,w]`, matrices column-major `Float32Array(16)`.
- Rider/board frame: **+x nose, +y out of the topsheet, +z toe edge**. Regular stance: left foot forward, chest faces +z.
  Heading straight down the hill the nose points to -z, so the toe edge is on world +x (the rider's right).
- Comments say why, not what. Small modules, plain modern JS, no TypeScript.

## Modules

| File | What it does |
| --- | --- |
| `math.js` `noise.js` `gl.js` `bus.js` | Shared kit |
| `levels.js` | The runs you can choose from, and the kinds of country they go through. Pure data |
| `keep.js` | What the storage holds: cleaning what comes out of it, adding up what two tabs know |
| `goals.js` `lessons.js` | What a level asks of you, and how First Tracks teaches the moves |
| `course.js` | Slope profile, centreline, features, 1 m heightfield, for a seed and a level |
| `thicket.js` | Levels made of trees: the parts of a wood, where every tree stands, and the way through |
| `superpipe.js` `wallride.js` `pipebot.js` | The superpipe: its shape, exact at every point; riding it, a part of `Physics`; how the bot rides it |
| `finals.js` | The line of jumps of a slopestyle final, each built from the speed its run-in gives |
| `judges.js` | Marks out of 100, worked out from the events of the ride |
| `chain.js` `endless.js` `slices.js` | The run that never ends: which mountains, and the cloud between them; how the game rides it; long work in short pieces |
| `days.js` `days-table.js` `daily.js` | The run of the day: which day it is and what a run is worth on it; the fair ones, written by `tools/days.mjs`; the mountain a day has |
| `ghost.js` | The tape of a run on it, and somebody else's played back beside you |
| `avalanche.js` `wall.js` `crown.js` | The avalanche: where it is and how fast it goes; the cloud, the blocks at its foot and what lies about afterwards; the crack and the slabs where it breaks loose |
| `region.js` | 16 km of mountains around the run (GPU, read back) |
| `world.js` | Kicker surfaces, rail lines, tree and rock placement, collision queries |
| `physics.js` `tricks.js` `autopilot.js` | The ride, scoring, and a bot that rides it |
| `rest.js` | Stopping, standing still, sitting, kneeling, and getting going again. A part of `Physics` |
| `rider.js` `pose.js` `sdf.js` | Rider and board mesh, skeleton, procedural animation |
| `skis.js` `skipose.js` `gear.js` | The same person on skis: skis, bindings, boots and poles; skeleton and shapes; what changes in words |
| `looks.js` `earn.js` | What there is to wear and what it takes to win it, pure data; who has won what |
| `clothes.js` `party.js` `skiparty.js` | Hats, suit, scarf, cape and the jacket and board patterns; celebrations: the shapes and when they are done; the same ones with two skis and two poles |
| `wardrobe.js` `swatches.js` `mirror.js` | The wardrobe: its boards, the small pictures on them, and the rider standing in the snow beside them |
| `bears.js` `bear.js` `bearpose.js` | Bears: where they live and what they make of you; body and coat; skeleton, gaits and poses |
| `others.js` `company.js` | Everybody else on the hill: drawing them, whoever steers them; and the ones the computer steers |
| `together.js` `net.js` `wire.js` `lobby.js` | Riding with friends: what the game makes of a room; the line to it; what goes over the line and how it is played back; the boards |
| `voice.js` `speech.js` `mic.js` `talk.js` | Voice chat: who is heard, and what the microphone does; sound into bytes and back, when to send and when to play; the microphone on its own thread; switches and signs |
| `standings.js` `daybook.js` `today.js` | The board of the run of the day: what goes to its board and what is believed; the page's side of it: own best, board, and whose ghost comes along; the boards one reads |
| `../worker/` | The server that the rooms and the board of the day live on. The game rides without it |
| `forest.js` `props.js` `signs.js` `particles.js` `trails.js` | Trees, man-made things, gates and signs, spray, tracks in the snow |
| `pipework.js` `dress.js` | What the superpipe looks like; flags, nets, tents, crowd, height poles and the judges' stand of a competition |
| `snows.js` `chunks.js` `sluff.js` | Which snow lies where and what flies in it; its solid pieces; the slide that runs beside you in a couloir |
| `shading.js` `atmosphere.js` `terrain.js` `shadows.js` `post.js` | Lighting, sky, snow, shadows, final image |
| `camera.js` | `Chase` follows the rider; `Cinema` picks shots for the title, the replay and the photo |
| `pipecam.js` | The camera inside a superpipe, handed to and from by `Chase` |
| `backcam.js` | The look over the shoulder, and the shot of whoever sits in what an avalanche has left |
| `replay.js` | Keeps the biggest air of the run and plays it back |
| `game.js` `main.js` | Loading, screens, the frame loop, the resolution governor |
| `opening.js` `opening-worker.js` `opening-ride.js` `opening-scene.js` `opening-figure.js` | The loading picture: on the page; on its own thread; the hill, the rider's way and the cameras; its small renderer; the rider painted without a graphics card |
| `hud.js` `plates.js` `runmap.js` `ui.css` | Everything on top of the canvas; whatever is painted on its boards; the map in the briefing, drawn from the course itself |
| `moves.js` `input.js` | The moves and how to do them; keyboard, gamepad, touch |
| `audio.js` | Music and sound, all synthesised: the band, the desk, the very first song |
| `stations.js` `song-*.js` | The radio: which stations there are and the songs of each; the songs, a file each, fetched when they are needed |
| `order.js` `tuner.js` | What comes next; when and how one song gives way to another, and whose instruments are kept |
| `receiver.js` `dial.js` | The radio page; the rest of the radio on the screen: in the corner, on a board when a song begins, under a thumb |
| `radio.js` `strings.js` | The hiss between stations and the player's own files; plucked strings for the songs |

## The loop (`game.js`)

`boot` compiles everything once and `climb` raises the mountain of the chosen level. The state goes `title -> brief -> run <-> pause`, `run -> results`,
and from there to the next level or back. `fitting` is the wardrobe, from the title, the briefing or the results, and leads back to where you came from.
Every frame is `advance(dt)`, which moves the whole game on and returns a camera, then `paint(cam)`, which draws it. They are separate so that
tools can ride a run without drawing it.

- Behind the title an autopilot rides the same mountain on its own bus (`demoBus`), so its events reach the spray but not the score, the HUD or the music.
- Everything that draws or animates the rider reads only `R`. That makes a replay simple: `Replay` records `R`, keeps the biggest air, and the
  results screen feeds it back in while `Cinema` films it from a new place each time. The photo is one frame of the same thing.
- `Governor` keeps the frame rate by changing the render resolution, from GPU timer queries where the browser has them and from frame times where it
  has not. When even the lowest resolution is too slow it drops a quality tier, but only behind the title or before the next ride, never during a run.
- Without a timer (Firefox, Safari) it only knows when it is called, and never how much room there is. So it tries: a step up is judged over three seconds
  (`watch()`), a cut by what it brought, and a row of small ones by what they brought together (`first`). If that was nothing it is not the pixels, and
  the size goes back up. Drawing at every second refresh on purpose, for an even beat on 120 Hz, was tried in a simulation of 1400 cards and screens and is
  not worth it: near the edge of a refresh it halves the rate and stutters all the same.
- A run is written down in `finished()`, the moment the line is crossed. `results()` comes seconds later and only shows what that brought (`banked`).
- `Chase` moves with the rider in the air and eases over to where it should be, and before a landing it is already on its way to where it has to be then.
  Afterwards there is no time, and the rider would swing through half the picture. While an edge between the two holds the lens up (`held`) it does not fall
  with them, or they would be gone behind the snow. `tests/camera.test.mjs` measures the swing, and how much of the rider can be seen.
- Quality tiers (`low`, `medium`, `high`) change shaders, meshes and texture sizes, so changing one rebuilds the picture on a fresh canvas.
- When the browser takes the graphics away `recover()` builds the picture again, one step lighter if it was during a ride. After three losses within five
  minutes it goes to low for good; only when no picture can be had at all does `fail()` say so, and then everything is silent.
- What is kept (`keep(what)`) is always merged with what the storage holds by then, because another tab may have written meanwhile. The bot stores nothing.
- `pace()` slows time a little at the top of a big jump and after a crash. The ride and the spray get the slowed time, menus and music the real one.

### The radio

- `STATIONS` (`stations.js`) is the dial, in order. A station is `{ id, freq, name, about, songs: [{ id, title, write }] }`. `all` comes first, has no songs of its own and
  plays everybody's; `none` is silence; `own` is the player's files. The first song, `front`, is written in `audio.js` and made while the mountain is, so there is
  music at once. Every other song is a file that `write` imports the first time somebody needs it: `readSong(id)` fetches it, `songOf(id)` is for songs that have been read.
- **A new song**: `js/song-<word>.js`, and a line in the `songs` of its station: `{ id: 'thaw-2', title: 'Up to 20 letters', write: () => import('./song-<word>.js') }`.
  **A new station**: a line in `STATIONS` at its place on the dial, with at least one song. Order, page, thumb and tests find both by themselves. What a song consists of
  says the comment at the top of `stations.js`. `tests/music.test.mjs` plays every song of every station through and says what is missing; listen in `dev/audio.html`.
- `Order` (`order.js`) knows what was on, what is on and what comes next, by name only. On `all` or with `shuffle` nothing comes back before everything has been on, and
  on `all` never two songs of one station in a row while there is another. Everywhere else songs go in the order of the list, and on from the one heard there last.
- `Tuner` (`tuner.js`) does it: `tune(station)`, `skip(by)`, `pick(song, station)`. Another station (`through`) means hiss at once and under it the instruments. Another song of
  the same one (`over`) means the old one plays on until the new instruments are there, then a hand stops the record and the new one drops. After three minutes a song gives way by
  itself: `tick` names an heir, and `Band.hand` lets it in at the end of a page, on the bar line, with nothing going on that wants to hear the old one out (`Band.settled`:
  no jump, no fall, no time standing still, not on the way home), or with a landing that brings a new tune anyway (`Band.land`), because whoever jumps all the time never plays a page to
  its end. A run begins with another song than the last one, if that one is ready; if not, it follows as soon as it is.
- What comes next is made beforehand (`ahead`), one recording after the other and only while frames keep coming. A recording is called `${BAND}.${name}`, so songs of one band share
  whatever has the same name, and strummed chords go by their notes. `Bank.keep` holds on to the song that is on and the next one, 9 to 27 MB each, to the one somebody is just
  waiting for (`wanted`), and to as many others as fit into `ROOM`. The first song's instruments and the chimes, 43 MB, always stay. With one more band in the making a phone holds up to 130 MB and
  everything else up to 210; on a trip over 45 songs it was 122 and 184.
- A song that cannot be had is left out and the next one tried (`lost`), and that is for a while only: twenty seconds if its file did not come within seven (`LATE`, `AWAY`),
  five minutes if it came and would not play (`BROKEN`). After three in a row only songs that are here already get a turn. If none is left, the old one plays on, on its own station,
  and a board says so (`onLost`). `Order.next` names the song that is on when there is no other, but never settles for it, so the others come back once their time is up. So a lost line costs a song and never the sound, and nothing in here may set `audio.dead`: that would silence the mountain and the friends as well.
- `game.radio('station' | 'song')` is the way in for key, pad and thumb, and works like Mute without waiting for a frame. The page and the settings go through `game.action`.
  Whatever came of it, `tuner.onSong` tells `game.playing`, and that one tells the screen and saves: `dial` (the station), `heard` (the last song of each), `been` (this round of `all`)
  and `shuffle`. `own` is never saved, because the files (`audio.shelf`) are gone with the page. The old `station` is not looked at any more: it said `front` for everybody who had never
  chosen, and whoever has not chosen gets `all`.
- While the page is open the band plays out loud whatever is going on behind it (`audio.listen`), and goes back to its place when it is closed.
- On the screen (`dial.js`): the corner on title, briefing and pause, where a page is wide enough; in an upright one, and where a low one needs the corner itself, a button in the row
  at the bottom. On the way down a board says what begins, and phones have a button under pause, or beside it on a page of 368 px and less, that brings up both boards. Where even that
  has no room (less than 600 px across as well) it is the pause.
- Riding with friends, everybody has a radio of their own, and nothing of it goes over the line.

## Rider state `R`

`physics.state`. Written by physics and tricks only; everyone else reads it every frame.

```js
R = {
  mode,                 // 'ready' | 'ground' | 'air' | 'grind' | 'crash' | 'finish'
  t, time,              // seconds in this mode, run clock
  pos, vel, speed,      // pos = under the middle of the board, on the snow when grounded
  q, n,                 // board orientation; surface normal (of the predicted landing when airborne)
  d, u, altitude,       // course position; altitude in metres above sea level for display (y + 1480)
  groundY, height,      // snow height below, metres above it
  edge,                 // -1..1 smoothed lean: + toe edge / right turn, - heel edge / left turn
  toe,                  // the same for the board itself: + = on the toe edge, whichever way it travels
  wobble,               // 1 -> 0 shaken by a sketchy landing, or a brush with a tree or a sign
  carve, slip,          // 0..1 how hard the edge bites; how sideways the board is moving (skid)
  crouch, absorb,       // 0..1 loading a jump; -1..1 legs, + compressed by terrain or a landing
  tuck, brake,          // 0..1
  wave, cheer, look,    // 0..1 one arm up, 0..1 both of them; null or [x, y, z], a point to look at. Not the physics' business: set by whoever steers somebody
  gear,                 // 'board' | 'ski': what is under their feet. Nothing in the ride cares; whoever draws, names or plays it does. See Skis
  joy, yay,             // which celebration, seconds since it began (< 0: none). Written by party.js; without them the figure cheers at the finish
  show,                 // 0..1 on skis: rolled on edge with the tops towards the side, both poles out of the way. Only the fitting room sets it
  rest,                 // null | 'stand' | 'sit' | 'kneel': stopped on purpose, and how they wait. On the ground only, and they stay until they choose to go on
  restWas, restT,       // what `rest` was before the last change, and seconds since that change
  isSwitch,             // tail-first: travel is along the board's -x
  surface, powder,      // 'powder' | 'groomed' | 'ice' | 'metal' | 'wood'; 0..1 snow depth
  air:   { t, eta, apex, spin, flip, spinRate, flipRate, grab, big, now, off }, // spin/flip accumulated radians; eta = s to landing; now, off: see Levels
                        // grab: null | { id, name, t, tweak 0..1 }  id: indy melon mute tail method japan nose stale
  grind: { kind, t, style, balance },   // style: '50-50' | 'boardslide' | 'nosepress' | 'tailpress'
  crash: { t, what, impact, spin },     // what: 'tree' | 'rock' | 'post' (a tower, a wall, the groomer) | 'ground' | 'gap' | 'slide' (the avalanche has them)
  slide: { on, t, d, v, gap, big, took, ... }, // the avalanche behind them, written by avalanche.js, see there. `on` is 0 wherever there is none
  glance,               // -1, 0 or 1: they look round over that shoulder. Set by game.js
  boost, boosting,      // 0..1 meter, bool
  score, combo: { points, mult, timer, names },   // timer 1 -> 0, banks at 0
  zone,                 // name from plan.zones
}
```

## Input

`input.poll()` once per frame returns:

```js
{ steer, pitch,         // -1..1. steer + = right. pitch + = forward (tuck, front flip), - = back (brake, back flip)
  jump,                 // held: crouch. released: pop
  grab,                 // null | 'indy' | 'melon' | 'mute' | 'tail', held
  boost,                // held
  back,                 // held: look over the shoulder
  pressed }             // Set of one-shot actions: 'confirm' 'pause' 'reset' 'camera' 'wave'
```

Mute does not wait for a frame: `input.onMute` is called by the key itself, so it works while a mountain is loading too. So does the radio, `input.onRadio('station' | 'song')`:
`T` and `N`, or the right stick pressed, where a tap is the next station and holding it the next song.

## Events (`bus.emit(name, data)`)

| Event | Data |
| --- | --- |
| `start`, `pause`, `resume` | |
| `respawn` | `d`, `asked` (bool): the player pressed Reset while riding, which counts as a fall. False after a crash, which was one already, and when they were set free |
| `pop` | `power` 0..1, `perfect` |
| `takeoff` | `speed`, `kicker` (bool), `big` (bool, more than about 1.6 s of air predicted) |
| `land` | `quality` 'perfect' 'clean' 'sketchy', `impact` m/s into the snow, `air` s, `height` m |
| `grab` | `id`, `name` |
| `trick` | `name`, `points`, `detail` (e.g. "backflip"), `air` |
| `near` | `what` 'tree' 'rock' 'bear', `dist` m, `side` -1/1, `points` |
| `brush` | `x, y, z`, `strength`, `what` 'tree' 'leg' 'post': clipped the branches of a tree (also when `what` is missing), the padded leg of a sign, something hard |
| `grindStart`, `grindEnd` | `kind`, `style`, `t` |
| `combo`, `bank`, `comboLost` | `points`, `mult`, `total` |
| `crash` | `what` 'tree' 'rock' 'post' 'ground' 'gap' 'bear' 'wall' 'slide', `impact` |
| `slab`, `outran` | `gap` m: the avalanche has broken loose; it was that close and they are away from it again |
| `buried`, `dugout` | `far` m: it has them, and how far they got; nothing: they sit in what it has left |
| `boostStart`, `boostEnd`, `boostReady` | |
| `rest` | `how` 'stand' 'sit' 'kneel', or null when they set off; `was`, the same for before. Sent at every change |
| `plop` | `how` 'sit' 'kneel', `over` (bool, rolled over rather than let down): the body meets the snow |
| `plant` | `side` -1/1, `hard` 0..1: a ski pole touches the snow. Only the player's, only while riding |
| `zone` | `name` |
| `prize` | `key, row, id, name, how`: something for the wardrobe has been won, see Looks |
| `finish` | results: `score, time, topSpeed, bigAir, bigHeight, bestTrick {name, points}, tricks [{name, points}], nears, crashes, medal` |
| `ui` | `kind` 'hover' 'click' 'back' 'start' |

## Levels

A level is an entry of `LEVELS` (`levels.js`): name, trail grade, light, seed, three goals, and its `course`, a list of parts from the top down.
`planCourse(seed, level)` lays out the run; a level without a course, or no level at all, is the full mountain. Reaching one, two or three goals is a bronze, silver or gold medal, and a goal once reached stays reached.
Nothing is locked. Free Ride is the full mountain on any seed and in any light.

Screens: `title` (choose a level) -> `brief` (what it asks, with the map of the run; the mountain is raised behind it) -> `ride` <-> `pause` -> `results`
(goals, medal, the next level).

### On the hill

- **Gates**: pairs of poles you ride between. `plan.gates` is `[{ d, u, w, run }]`, in course space, poles `w` metres apart, `run` numbering the strings from 0.
  `world.gates[i]` is `{ x, y, z, d, w, nx, nz, run, i, of }`: the middle between the poles on the snow, the unit vector from the left pole to the right one,
  its place in its string and how long that string is. A gate counts when the rider crosses the line between its poles, on the snow or in the air above it.
  A string ridden without a miss is worth extra. Poles never throw you: clip one and it bends.
- **Signs**: `plan.signs` / `world.signs[i]` = `{ kind, x, y, z, yaw, ... }` (plan: `d, u` in place of `x, y, z`). Kinds:
  `arch` `{ zone, w }` a gateway where a new part of the run begins, its legs `w` apart and solid (they are in `world.posts`);
  `jump` `{ what }` a warning board beside the run-in, 40 to 70 m before a `'jump'`, `'cliff'`, `'rail'` or `'gap'`;
  `fork` `{ left, right }` two arrow boards, a word on each, where the run splits;
  `lesson` `{ id }` a big board at the start of a lesson; `flag` `{ tone: 0..2 }` one bamboo with a pennant, to edge a lane.
  `yaw` 0 faces straight up the hill, towards a rider coming down, and grows towards +x: the face looks along (sin yaw, 0, cos yaw). An arch across a run
  that heads along (dx, dz) has `yaw = atan2(-dx, -dz)`. (A kicker's yaw has the opposite sign.) `x, y, z` of an arch is the middle between its legs, on
  the snow. `left` and `right` of a fork are the rider's.
- **Lessons** (First Tracks): `plan.lessons` = `[{ id, d0, d1 }]` in riding order, `id` one of `steer jump spin flip grab grind`. The stretch holds at least two
  chances to do the move.
- `plan.level` is the level's id. `plan.gap` is `null` on a run without the crevasse, and `plan.village` may be empty. `plan.marks` always has every key: where a
  level has no such part, its two marks sit at the same place.
- `plan.lamps`, if a level has it, is where its floodlights stand: `[{ d, u, to?, h?, power?, hue? }]`, each looking at `to` (`{ d, u }`) or across the run.

### What it adds to `R` and the events

- `R.air.now`: what the landing will be **if the player lets go this instant**: `'perfect' | 'clean' | 'sketchy' | 'crash'`. The assist squares the rider up as
  far as the time left allows, and this is where that would end. `null` on the ground. It holds still: a change has to last a tenth of a second, except that
  green never stays on over a fall.
- `R.air.lands`: `{ half, flips }`, the trick that landing would be: half turns, and whole flips with a sign (+ front). True for this instant, so while a key is
  held it only grows; at the moment the assist changes from turning back to turning on it may waver for a frame or two.
- `R.air.off` (and `off` in `takeoff` and `land`): what the air started from: `'kicker' | 'mega' | 'cliff' | 'lip' | 'rim' | 'rail' | 'snow'` ('rim': the top of a gully's wall).

| Event | Data |
| --- | --- |
| `gate` | `run, i, of, streak` (gates in a row without a miss), `points, x, y, z, side` (-1..1, where between the poles you crossed) |
| `gateMiss` | `run, i, of` |
| `trick` | also `flips` (signed whole flips, + front), `half` (half turns landed), `grab` (id or null), `isSwitch`, `kind` `'air' 'grind' 'gates' 'slide'` (that one is "Outran the avalanche"), `style` of a grind: `'50-50' 'boardslide' 'nosepress' 'tailpress'`, `way` of a turn, see Competitions. Names differ on skis, so tell tricks apart by these and not by `name` |
| `crash` | also `why`: `'sideways' 'upside' 'hard'` for a bad landing, else null; `by`: radians short (-) or past (+) |
| `progress` | `i, at, of, lost`: goal number `i` moved on, such as 2 of 3. `lost`: out of reach for the rest of this run |
| `goal` | `i, text, done, of`: goal number `i` is reached, the level now stands at `done` of `of` |
| `lesson` | `id, n, of, state, way` (null, or which key: `'left' 'right' 'back'`): `'next'` it is coming up, `'now'` do it (time is slowed), `'hold'` keep holding, `'release'` let go to land, `'done'`, `'again'` missed, another chance is coming; `id` null: nothing to say |

### Bears

`level.bears` is how many live on a run. `Bears` (`bears.js`) is an item of `game.life` and hangs in `view.casters` and `view.solids`; `new Bears({ body: false })` is the
same thing without a picture, for tests. `placeBears(world, n)` gives them their places from the seed: 5 to 13 m off the line, in plain sight from up the hill, off every
jump, rail and landing (`lanesOf`), the first one early, one above open hill. The temper goes with the place: `'roar' 'chase' 'mother' 'watch'`, and a mother brings a cub or two.

A bear **is** its entry in `world.movers`: `{ kind: 'bear', x, y, z, r, tall, vx, vz, throws, near, hit }`, moved by `step`. The autopilot goes round anything on that list
(`addMovers`, straight on at the speed it has now); a bot that is on the list itself sets `pilot.self` to its own entry. What a bear is doing is `bear.act`, one name of the
big `switch` in `mind`. A rider with `R.rest` set makes it curious: it comes, sniffs, growls and, in the end, shoves.

`BearPose` turns a pose name, a speed and a direction to look in into bone matrices. Poses are rows of numbers eased into one another, walking and galloping come from the
speed, and paws stay where they were put. `dev/bear.html?show=all` shows every pose.

| Event | Data |
| --- | --- |
| `bear` | `what`, `x, y, z`, `size`, `cub`, `dist` and `pan` (-1..1) from the rider. `what`: `'snort'` has seen you, `'roar'`, `'chase'` is after you, `'growl'`, `'away'` gave up (`points`), `'caught'` (`by` `'chase'` or `'shove'` when the bear came to you: the crash follows at once), `'sniff'`, `'over'` jumped over (`points`), `'paw'` one footfall (`strength`; the object is reused, do not keep it) |
| `trick` | `kind` `'bear'`: "Outran a bear", "Bear hop", "Cub hop" |

## Competitions (`superpipe.js`, `finals.js`, `judges.js`)

Two levels: Fifty Feet, a superpipe with walls of 15.24 m, and Finals Day, rails and five jumps that grow to five seconds of air. `judged: true` in `levels.js` brings the judges.

- **The pipe is not in the snow map**, whose 1 m squares cannot hold a wall of 83 degrees. `plan.superpipe` (`makePipe`) is an exact surface: `probe(x, y, z, out)` gives
  distance, normal, arc length and the way to the lip, `heightAt(x, z)` the height, or `undefined` outside. `world.terrainAt` asks it first, and so do `heightAt` and `normalAt`. The map dives below it.
  Middle and fall are constant along the pipe; the bowl, half way down, is a stretch where the walls stand further apart.
- `physics.pipe` (`WallRide`) is `null` on every other level, and every hook of it in `physics.js` is behind that. In the pipe the direction of travel is an angle on the snow (`R.pipe.lean`:
  0 down the pipe, + towards the right wall). Speed comes from pumping (forward through the bend), from the lip (letting go of the jump) and from boost; steering alone is good for about four metres over the lip.
  A jump let go of anywhere on the way up a wall waits for the lip; close to it, it is a perfect one.
  Over the lip, `aim()` bends the flight so that it always ends on the wall it left. Nothing ever carries you across or onto the deck.
- **The brake** in the pipe: on a wall it lets you slide down at 2.7 m/s, on the flat it is the ordinary brake of the ordinary ride, and stops you.
- `R.pipe`: `{ on, flying, side, steep, high, room, up, over, hits, best, lean, now }`: on the pipe's snow; in the air above it; which wall; its angle here; how far up it, 0 to 1; metres of
  snow to the lip and the speed one would have there; metres above the lip (centre of mass); hits in a row; the best of them.
- `plan.jumps`: `[{ d0, d, v, air, up, table, far, w }]` of a slopestyle line: start and lip of the ramp, speed at the lip, seconds of air, steepness of the lip in degrees, from the lip to the end of the table and of the landing in metres, width. A ramp is worked out from the speed of its run-in.
  On a course that has them, landings take `RIDE.built` m/s more than elsewhere before they are sketchy.
- `plan.perches`: `[{ d, x }]`, where the company sits and waits on the deck. The racer rides it like the bot; the learner makes small hits and spends long spells up there, watching.
- Judges: five parts that add up to 100 (`PANEL`), what it takes for full marks in `FULL`, four marks off for a fall. They hear events and nothing else, so anybody's ride can be judged.
- Goal kinds for all of this in `goals.js`: `over` (m), `hits`, `jumps`, `aloft` (s), `mark`.

| Event | Data |
| --- | --- |
| `hit` | `over` m above the lip, `side`, `n` in a row, `air`, `quality`. Comes just before `land` |
| `land`, `trick` | also `wall`: the side of the pipe it happened on, or 0; `trick` also `height`, `spun` (whole turns, exact), `wide` (stretched out), `way` (`'frontside' 'backside' 'uphill'`, on skis too), and on a rail `style`: ask these, not the name, which is another on skis |
| `stretch` | the rider spreads arms and legs: boost, pressed in the air |
| `marks` | `parts [{ id, name, of, got }], off, total`, whenever they change; the same on `finish` as `marks` |

## Levels made of trees (`thicket.js`)

Elbow Room and No Elbow Room have no gates and no groomed road: the trees are the course. Their parts (`WOODS`, among the other `PARTS` of `course.js`) are `timberline`
(the start), `stand`, `rows`, `pinch`, `alley`, `windfall` (logs to grind), `roots` (a gully round the trunks), `clearing` (a lip and room to land) and `island` (rocks, an easy and a tight side).

- `stand` is a key of the ground like `slope` or `W`: metres between trees. Above 2.5 the wood is planted by hand there; 0 everywhere else.
- `plan.wood` is `{ trees: [{ d, u, h, v }], bare, via, d0, d1, W }`, or missing on a level without one. Parts set the trees that matter, keep some snow `bare`, and say where the easy
  line comes by (`via`); `plantWood`, last thing in `planCourse`, fills in the rest and leads `plan.flow` through. `world.js` plants exactly these and grows its own only outside.
  A tree with another close below it is tall with a bare foot, so that nobody is hit by what they could not see.
- `wayThrough(plan, { seed, via })` searches from the top for the cheapest way a board can turn, about 25 ms. A `seed` gives it a taste of its own: every `Autopilot` in a wood has one, so
  riders with different seeds take different lines.
- `help` of a level (default 1, as `plan.help`) is how much `instinct()` in `physics.js` steers clear for you. Put it low where dodging is the game. At 0.5 and under it also
  loses the longer look ahead that a rider with hands off gets elsewhere: with that, the board threads a whole wood by itself.
- `respawn` in a wood looks for a gap (`clearing`) instead of open snow, and never moves you on by more than 36 m.
- Goals: `{ kind: 'row', n }` near misses while one combo lives; `{ kind: 'brakeless' }` down without leaning back and without a crash.

The list on the title scrolls inside itself (`_sight`, `_long` in `hud.js`), with the next level in view: levels can be added without touching the layout. `dev/hud.html?screen=title&many=12` shows it with more.

The runs without a finish stand below that list, side by side.

## The run that never ends (`chain.js`, `endless.js`, `slices.js`)

A course is one fixed map of 4 km, so an endless run is a row of whole mountains. At its foot each goes into a cloud, and in there the snow of all of them is the same: `CLOUD.slope` degrees,
straight, even and groomed. In the middle of it `Endless.over()` moves the rider from one mountain to the next, by the `x, y, z` that `seam()` works out, and nobody can tell.

- `legOf(run, n, { taste, light })` is leg `n` of a run, a level like any other without a finish, and the same for everybody who asks. `LEGS` are the kinds of mountain; `TASTES` is what a player can ask
  for, each a list of kinds. A new kind needs a `gate` (it may be the first), a `link` (what is over the brow when it is not) and a `course`; `tests/endless.test.mjs` rides them and says what is missing.
- `plan.cloud` is `{ above, below }`, or missing on every other level. `cloudAt(plan, d)` is how deep in it one is, and `view.white` is the same for whoever the camera looks at: the sun goes, the air thickens
  4 m from the lens (`uFog.yz`, `uMood.z`), the band and the wind are muffled. Nothing solid stands in a cloud but the last tower of the lift, on the way in: the lift ends above the line, where the mountain does.
- **Whatever remembers a place from one frame to the next has to come along**, or the crossing shows. That is what the `shift(…, by)` of `Chase`, `Pose`, `SkiPose`, `Trails`, `Particles`, `Chunks`, `Sluff` and `View` is for,
  and `Physics.carry()`. `tests/crossing.test.mjs` rides two of everything, one across and one straight on, and compares.
- If the next mountain is not there yet the cloud goes on: `step()` moves the rider back up by `CLOUD.lap`, as often as it takes.
- The next mountain goes up while somebody rides. Everything that builds a part of one is a generator which stops every half a millisecond or so; `Slices.run(ms)` takes 1 to 4 ms of every frame, 8 in a pause, 12 in the white.
  Loading uses the same generators, with `atOnce` or `withBreaks`. Work for the graphics card that has to be waited for yields `WAIT`: with `atOnce` that would wait for ever, so ask for it in one go there
  (`strips` 0 of `surveying`). Do not keep anything between two `yield`s in a buffer that another mountain could use: `tests/slices.test.mjs` raises three at once and compares every number.
- `twin()` of the terrain, forest, props and signs is a second one that shares shaders and pictures but owns what stands. `take()` hands that over and gives back what the first had. A part that keeps something else about
  the mountain needs it in both.
- Two lights at a crossing are blended in `between()`, half on the way in and half on the way out, in steps that look alike.
- There is no finish: `leave()` (pause, **End the run**) makes the board, and `note()` writes the distance down on every pause and every new mountain.

## An avalanche behind you (`avalanche.js`, `wall.js`, `crown.js`, `backcam.js`)

An endless run like the other (`Endless` rides both) on a level with `chase` (`AVALANCHE` in `levels.js`) and an order of mountains of its own (`CHASE` in `chain.js`). `chase` is what everybody asks who has to do with it. There is nobody else on the hill, no bears, and nothing to choose but the light.
How far they get is what counts, and is remembered like the distance of the endless run. A room has neither of the two (`Together.hillOf()`).

**What it is.** All there is to know about it stands in `R.slide` (`noSlide()` says what each number is): plain numbers in the state of the rider, so the replay and the picture on the results have it too. `d` is where its front is on the mountain they are on, so it has to come
along at a crossing (`shift()`). `game.advance()` calls `step(dt, t)` after the ride and after `Endless`, with the seconds on the clock and the seconds of the ride, which differ while everything is slowed down to watch it break.

**How fast it is.** It writes down how fast they came down over each metre and goes over it about as fast itself (`follow()`, `theirs()`), within shares of what somebody does there who lets it run (`paceOf()`). So it is as close behind a beginner as behind somebody good.
`after(t)` is the distance it would like to have: it goes up and down in waves and shrinks all the while. A boost is something it does not have, so what one gains is theirs. In the cloud between two mountains it comes no closer. Every number of this is in `SLIDE`, each with what it does; `tests/avalanche.test.mjs` has riders
of every kind go down with it.

**What happens**, in this order:

1. `slab`: it breaks loose above them. The first time on a visit the lens turns round to it, and time all but stands still for the ride (`looking`). A jump or Enter ends that, and with reduced motion it does not happen.
2. `outran`, as often as they get away once it was close: points, and one more close call for the board (`story`).
3. `buried`: it has them. `take()` adds up what the run was worth and picks the picture for the results (`Replay.keep()`). From here on `took` counts the seconds, and everything goes by it: they are swept along, it gets dark (`dark`).
4. `dugout`: they sit in what it has left and look after it. A little later the results come up, or as soon as they press anything.

**The cloud (`wall.js`)** goes by `view.slide` (that is `R.slide`), by the rider and by the lens, and remembers nothing. The jump to the next mountain changes nothing either, because all its noise is taken in metres behind the front and scrolled by `roll`.

- `measure()` turns the slide into numbers for the shaders and is the place to change how it looks when; it needs no graphics (`tests/wall.test.mjs`).
- It is marched ray by ray in a picture of 1/2, 1/3 or 1/4 of the size (high, medium, low), between ground that comes from a map of 192 by 80 points drawn once a frame, and put into the scene by depth. Outside of it a ray knows how far off the
  cloud is at least (`env()`) and jumps. Whatever is changed there: noise must not reach further out than `REACH`, or it is cut off flat.
- `HOLE` metres round the line from the lens to 4 m behind the rider stay clear until `took` is above 0, and are full 0.28 s later. From then on the cloud lies over the spray instead of under it (`wall.over`, last in `view.clouds`). What the spray lays on
  the ground, its shade and the snow that blows over it, is `particles.floor` and hangs in the list before the cloud.
- The blocks at its foot, what lies about afterwards and the hull that throws its shadow are in `view.solids` and `view.casters`. `calm` takes the snow over the rider's head away and thins what races over the ground.
- Without an avalanche nothing is drawn, and its shaders are waited for only on a level with `chase`.

**The break (`crown.js`)**: the crack, the step it leaves in the snow and the slabs that slide off below it, worked out on the graphics card by a clock of its own, because the one of the ride is slowed down just then. The dust along it and round the rider is `avalanche()` in `particles.js`.

**The look back (`backcam.js`)** is for whoever holds F, the right stick or a thumb on the distance, and for the moment it breaks. F and the stick work on every level. It bends what `Chase` shows, which goes on underneath as if nothing were. `reach()` says how far a lens can go from somebody before a slope, tree, stone,
post or flag is in the way. `sitting()` is the shot of whoever sits in what is left. The rider looks round now and then too (`wary()` in `game.js`, `R.glance`).

**The signs** (`flee()` in `hud.js`): how far off it is, four times a second, with its colour from `nearBy()`, and white that comes down the map. On a phone that sign is also the button for looking back, and it stands at the height where the next trees come up: there it stays narrow, and says how close it is by its
colour and never by its size. Once it has them all signs go (`buried()`).

**The sound**: `roarOf(slide)` in `audio.js` turns the slide into how loud its three loops are, how bright, how far the music steps back, how deep somebody lies under it, and `fear`, which drives the heat of the band.

- It is a function of where the avalanche is and nothing else, so a pause, a new start or the title need no clearing up: there `Rumble.update(null)` fades everything out and unplugs its nodes a second later.
- The events fire the one-shots. The beats of the heart follow `took`, so they stop with the ride. After `buried` the song stays on its quiet page until the board comes up.
- Everything but the buttons and what is heard inside of the helmet runs through `Mixer.over`, a low-pass that is wide open except under the snow: `Mixer.bury(deep, loud)`.
- Its sounds take 12 MB, so `audio.expect()` makes them when somebody sets off on a run with `chase`. Phones play nothing below 200 Hz: give anything low some overtones.

**To look at it and hear it:** `dev/wall.html?views=front:20,ride:12,side:20,took:0.2,gone:60,wakes:2` is the cloud from every side, and `&gpu` says what it costs. `dev/play.html?level=avalanche&film=event:slab0.5,=2,buried0.3,dugout1` is the real ride; `&gap=25` holds it that far behind them, `&back` looks round (see `dev/film.js`).
`dev/hud.html?screen=brief|ride|pause|results&level=avalanche&gap=14&state=slab|outran|buried` has the signs without a mountain, and `dev/audio.html` a slider for the metres.

## The run of the day (`days.js`, `daily.js`, `ghost.js`, `daybook.js`)

One mountain a day, the same one for everybody, and it is ridden against whoever has been down it. A day begins at 07:00 UTC and is a number: the days since 1970 (`dayOf()`). Everything else follows from that number, so the mountain comes without a server: `dayLevel(n)` makes a level of
it (`id: 'day'`, `day: n`) that is not in `levels.js`. `level.day` is what everybody asks who has to do with it. `game.today()` keeps one object a day, because the game tells by the object whether the right mountain stands.

**Which mountain.** `KINDS` in `daily.js` are fourteen kinds, each a pair or a trio of countries from `LEGS` in `chain.js`. They come in rounds of fourteen, each kind once a round, shuffled, and never a country or a light two days running. The seed is the day plus 100000 for every try, so it says itself which day it belongs to.
Try 0 is taken unless `days-table.js` says otherwise: four digits a day, the try and the par. The par is the time that the plan says somebody takes who lets it run (`timeOf()`), and a run is worth its points times par over time (`totalOf()`): the same tricks in half the time count double.

**The table.** `node tools/days.mjs` builds every day and sends ten bots down, from careful to wild. A mountain on which four of them fall within the same 15 m, or which one of them does not get down at all, is unfair, and the next try is taken; so is one whose name was there within 60 days. `--days=2192` makes it longer, for as long as `--minutes` allows, and
the next call goes on from there. It keeps what is there: a day that has been is never changed. `tests/daily.test.mjs` says so from 180 days before the end, and fails 14 days before it. After the last day there is try 0 and a par of 120 s, so nothing breaks.

**The generator must not change under a day that is being ridden.** Whoever changes the shape of mountains (`course.js`, `thicket.js`, `region.js`, `world.js`, `physics.js`) changes the one of today for whoever loads the game after the release, and the ghosts on the board ride through trees. `tests/daily.golden.json` has the print of fourteen days, one of each kind,
and the test that fails then says what to do: make the table again (`--from=<today>`) and the prints (`GOLDEN=write`), and release just after 07:00 UTC, when a new day has begun. Raising `GEN` in `days.js` does not make up for a release in the middle of a day: it turns away what pages of the old
version hand in and hides the old ghosts, but the old results stay on the board until the turn, and every browser goes on measuring itself against its best from the old mountain.

**The ghost (`ghost.js`)** is a run played back beside you: the best on the board, somebody chosen there, or your own. It writes the states of `wire.js`, four a second (`take()` in every frame of a ride, `end()` on the line), and `Track` plays them back, as it does with friends in a room. `others.js` draws it.

- It goes by the clock of the ride, so both leave the gate at 0, and it stands still when the game does. When yours has stopped at the line it runs on by itself, and after its own end it slides on for a second while it fades.
- At the gate, where every run begins on the same spot, it stands 1.9 m to your right, which is undone between 12 and 60 m down. Wherever you two come within 2.4 m of each other it fades nearly all the way. It cannot be bumped into, throws no snow and has no part in the picture of the results.
- There is none in a room, on another level, or where the day has no board.

**What the game does with it.** The title gets `today: { level, day, up }`, the briefing and the results get `day`, all three from `Daybook` (`state()`, `result()`), which also says which day it is and who comes along. `up` says whether the day is the one to go for on the title: after a link with `?day`, and once a day for whoever has a medal and has neither
looked at it nor ridden it. When something about the board changes, the game tells the screen with `ui.news(day)`, so that nobody has to build a screen anew while somebody is typing a name on it.

- The day turns while somebody has the title or its briefing in front of them, or comes back to the tab: they get the new one and a note (`dawn()`). Whoever is riding, has stopped or reads their results is left alone, and their run counts for the day on which it left the gate. `depart()` sends nobody off on yesterday's mountain.
- A run of the day goes to `Daybook.finish()` (`tally()`) and never into 'levels' or 'bests'. What the autopilot rides is worth nothing.
- A room gets a level instead (`Together.hillOf()`).

**The boards of the day** are in `today.js`. It is handed the `day` object of the day book and asks nobody anything. The sentences are plain functions at the top, so `tests/today.test.mjs` can read every one of them in every state. The leaf of the calendar has the same date everywhere (UTC); when the next one comes is told in local time.
`hud.js` hangs the boards: on the title a sign in a fixed place, yellow only with `today.up`, and then no level is yellow; on the briefing the best of the day instead of goals; on the results the neighbours instead of goals. `ui.news(day)` changes only these boards: nothing is thrown, no focus moves, a row keeps its button for as long as its rider is
on the board, and if the yellow button moves, clicks are ignored for 0.4 s. Names come from other people and are only ever written as text, through `cleanName`. `dev/hud.html?screen=brief&level=day` shows every state; `tools/flow.mjs daily` rides it on the real page against a small board of its own.

**To try it:** `?day` in the address puts it on the title. `tests/madeup.mjs` has a `Daybook` with people on the board and a ghost from a run of the autopilot, and `game({ at })` in `tests/daily.test.mjs` a clock that can be set.

## Forward pass contract (anything drawn into the scene)

Vertex shaders include `FRAME_GLSL` (gl.js) for `uViewProj`, `uCam`, `uSunDir`, `uShadowMat[3]`... and pass world position and normal.
Fragment shaders include `FRAME_GLSL + SHADE_GLSL` (shading.js), which declares its own samplers and provides:

```glsl
float sunShadow(vec3 wp, vec3 n);      // cascaded sun shadow, 0..1
vec3  ambient(vec3 n);                 // sky + snow-bounce irradiance, already divided by pi
vec3  skyReflect(vec3 r);              // sky radiance along r, for lenses and metal
vec3  lampLight(vec3 wp, vec3 n);      // the rider's headlamp at night, 0 by day
vec3  snowShade(vec3 wp, vec3 n, vec3 v, float shadow, float ao); // the same snow the mountain uses
vec4  finish(vec3 hdr, float mask);    // encode for the MSAA target. mask 0 = rider (no motion blur), 1 = world, below a half = it flies: less blur, none of what is behind it, no shade of a cloud
```

Lighting is linear HDR: `uSunCol.rgb` is sun radiance (about 3 to 6), albedo is 0..1, diffuse is `albedo * uSunCol.rgb * ndl * shadow / PI * PI`
(that is, no pi division: `albedo * sun * ndl`). Fog is applied later from depth, so do not add it.
Bind the shared samplers with `prog.set(shared())` (shading.js) before your own uniforms.

Every scene module exposes `draw(pass)` with `pass` `'main'` or `{ shadow: cascadeIndex, viewProj }`; the shadow pass writes depth only.

## Loading (`game.js` `load()`, `view.js` `Compiler`)

Nearly all of the wait is the browser compiling shaders, and the rider's is by far the slowest. So the mountain goes up while they compile.
- `FIRST` in `view.js` names the few shaders that the bakes and the region need. Everything else is waited for only before the first frame is drawn (`warm()`).
  A new shader that is used in a `bake()`, `init()` or `setWorld()` belongs in `FIRST`. Without that it still works, but the loading bar stands still.
- Browsers differ in whether they compile on the side and whether they can be asked how far they are. `Compiler` says how it deals with each.
- The skier's shaders are not waited for when the player is on a board: `Rider.mount()` keeps somebody on a board until they are ready.
- The shaders of the avalanche (`idle`) are not even counted on any other level. `climb()` starts them when a run with one is raised, and `warm()` waits for them: whatever only shows once the slope breaks needs a `trying` like that of `Crown`, or it is first drawn in the middle of the ride.
- Behind the boards somebody rides, in the clothes and on the board the player has chosen (`opening*.js`). It comes in steps, each laid over the one before once it is complete:
  1. `index.html` itself holds a drawing of the very moment the film begins with (`START` in `opening-ride.js`: in a turn, before sunrise), moved by CSS. It is there with the first
     paint. `node tools/dawn.mjs` makes it from the real body, hill and lens; a test fails when they look different by now. The small script under it (`window.dawn`) puts it where the film will
     have them (`place`, the same sums as `placeIn` and `aim`), gives it the player's colours, and hires the thread for step 3 before the page asks for anything else. The colours are those
     `film.wear()` wrote down on the last visit. If the player has changed since, the drawing is a dark figure against the sky: it never shows clothes they no longer wear.
  2. `opening.js` comes before all other modules and imports nothing. It hangs up the wordmark and the board with the number, exactly where `hud.js` will hang its own.
  3. `opening-worker.js` paints the real thing on another thread, with the body from `rider.js` but a small renderer of its own.
  Two ride there, the second in whichever finished outfit looks least like the player's, and the light goes from the blue hour to the morning with the number (`film.light()`).
  Boards and skis are measured against the slope as it is painted (`One.settle()`); `tests/opening-ride.test.mjs` goes down the whole of it.
  With a graphics card that is a film (`Show`). It starts at the moment of the drawing and takes its place in a fifth of a second. The thread asks the card with fences which pictures are done.
  On an upright page its camera turns to the friend as well and opens the lens for both (`room()`), and stays out of line with them where they go by (`FRONT`).
  If none is for 0.6 s (`LATE`), the drawing is put back and the flip book made instead, and `coldsmoke.film` in the storage says that the next five visits get that from the start.
  Where the graphics card is only a program (`slow()`), nothing a thread paints reaches the screen while the game keeps the driver busy. There, and where a thread is not allowed, it is a
  flip book (`reel()`): first the rider alone over the one in the drawing, then a wide still of the slope for each take, moved behind the page like a camera that turns (`plan()`), and sheets of small pictures of the two that CSS transforms move about.
  Each take has an hour of its own (`HOURS`), so it gets lighter from one to the next. On an upright page `plan()` turns to the friend and opens the lens, no further than `OPEN`, until both fit.
  Pictures go to the page by way of a canvas (`bitmap()`): Firefox gets half-transparent points wrong when they come straight from an `ImageData`.
  Transforms go on whatever the page does. Nobody waits for any of it: the drawing is there until then.
  With `prefers-reduced-motion` it is one still, and nothing fades. `film.end()` takes it all down again, thread and graphics memory included. By itself: `dev/opening.html`.
- `Game.warm()` draws two pictures at each place, not more: a third brings no program or state that the first two have not had. It waits for the card after each one, so the picture in front goes on.
- Whatever makes the page wait for the graphics card also stops the picture, so nothing here does. No `readPixels` into memory: `Game.drawn()` waits with a fence, `Game.survey()` hands over the mountains
  around in strips of about 20 ms, and `fetched()` in `opening-worker.js` reads through a buffer. Taking an `ImageBitmap` from a WebGL canvas counts as well: it finishes the work of everybody.
  The game's own canvas is out of sight (`opacity`) from the first step of `load()` until the mountain stands. Without a graphics card the browser reads back whatever canvas is to be seen, and stood still for up to 3.5 s over the first shaders.
- What is pressed while it loads must do nothing on the title. The browser may hear of it a second late, so `ui.deaf` goes by the time of the event, and starts only when the title has really been on the screen.
- `index.html` asks for all the modules at once. After adding or removing a file in `js/`, run `node tools/preload.mjs`; a test fails until you do.

## The frame (`view.js`)

`View` owns the frame: shadow cascades, opaque pass (4x MSAA, HDR), sky, resolve, air and cloud, transparent pass, bloom, final curve.
Scene modules plug in through three lists, each item exposing `draw(pass)`:

- `view.casters`: called once per cascade with `{ shadow: 0..2, viewProj, planes }`. Cascade 0 is a 6.5 m sphere on the rider, 1 is 34 m, 2 is 150 m.
  Use `viewProj` from the argument, not `uViewProj`. The terrain is not a caster (its self-shadow is baked).
- `view.solids`: called with `'main'`. Depth test on, blending off. Leave GL state the way you found it (cull face, blend, alpha-to-coverage).
- Any of them may also expose `prepare(view, dt)`, called once per frame before the first cascade: do culling and buffer uploads there.
- `view.clouds`: called with `'fx', post` after fog, into an HDR target with **no depth buffer**: sample `post.scene.depth` yourself and fade softly
  against it. Colour is already exposed here (multiply light by `uSunCol.w`), output premultiplied, blend `ONE, ONE_MINUS_SRC_ALPHA`, and write alpha
  so that destination alpha (the motion-blur mask) is preserved: use `blendFuncSeparate(ONE, ONE_MINUS_SRC_ALPHA, ZERO, ONE)`.

`view.planes` and `view.cam` hold the current frustum and camera; `view.light` has `sun`, `sunCol`, `sh`; `view.cond` the current condition.
`view.trail = { tex, win: [cx, cz, size, 1/size] }` feeds the snow shader: r = groove depth 0..1 (up to 17 cm), g = piled rim 0..1 (up to 8.5 cm),
1024 px, `REPEAT` wrap, addressed by `worldXZ / size`, valid within about 0.45 of `size` from the centre.
Tileable textures: `view.tex.noise` (r, g soft fbm, b ridged, a white), `view.tex.snow` (rg normal, b height, a white), `view.tex.rock` (rg normal, b height, a tone).
Alpha-tested foliage should use `gl.SAMPLE_ALPHA_TO_COVERAGE` with alpha sharpened by `fwidth`.

**Ropes are no tubes.** A rope is thinner than a pixel from nearly anywhere, and a thin tube comes out as a string of beads. `G.rope(points, radius)` in `props.js` lays it over the finished picture as a line instead, in the `'fx'` pass: how much of a pixel it covers is
worked out, not sampled, so it is the same steady line on every setting. A thin tube in its place only casts the shadow (`G.casts`). Rails and rungs are tubes close by, and the line takes over where those get down to a few pixels. The mesh of a net is made the same way (`G.web()`).

## Conditions (`atmosphere.js`)

One entry of `CONDITIONS` is a whole mood: where the sun or moon stands, how clear the air is (`mie`, `haze`), the sea of clouds (`deck` 0..1 how closed,
`deckY` how high), `mist` you ride through, `cirrus`, `snowfall`, `exposure`, and the last touch, `grade: [slope, power, saturation, vignette]`.
`glow: [from, how sharply, flare]` says how bright something has to be for the lens to spread its light. By day that lies above snow in the sun: half the picture is snow, and its own glow
would lie over it like a veil. `View` raises it as the eye opens (`adapt`). The last curve bends over before white instead of being cut off, so that a wall which is much too bright still has a shape.
The same scattering model paints the sky on the GPU and works out sun colour and ambient light on the CPU, so snow and sky agree.

## Snow, kind by kind (`snows.js`)

`SNOWS` says what flies off the board, a row of plain numbers for each kind (`smoke piste ice slab crust sluff trees park pipe slush`; 1 is what `throwSnow` was tuned for, and
the columns are explained above the table). `AIRS` says what falls and blows (`open woods driven gusty valley`). `WHERE` gives every zone three words: what lies there untouched, what lies
there groomed, what is in the air. A zone that is not in it goes by its ground (`guess`: trees, steepness, height, walls). A level may say otherwise for itself in `levels.js`:

`snow: { Glades: 'smoke', 'Home run': { hard: 'ice', air: 'open' }, thaw: 0 }`: kinds by zone, and how far the sun has softened it, 0 to 1. Without `thaw` that goes by light and height: `slush` below about 430 m on a clear day, frozen towards `ice` otherwise.

`particles.ground` is that table for the mountain at hand, `particles.K` the numbers under the board now. They ease from one place to the next in about half a second. Everybody who throws
snow has a `K` of their own (`thrower()`). `particles.calm` (reduced motion) takes the wave over your head, the gusts and most of the solid pieces away. `particles.heard = { ice, wet, slide, pan }` goes to `audio.snow`.

A puff has a mass of snow and spreads, so it is thickest while it is small. In a cloud that is right, but one that flies alone is then an opaque ball with an edge, and close to the lens a stain. Whoever throws few of
them, or throws them far apart, sets `P.top[i]`, how thick this one may get (`FULL` hides what is behind it, about 1 is a veil), and `thicken` thins whatever looks large in the picture.
There are not enough puffs in view (116, 72 or 42 by tier) for a thick cloud to be made of thin ones, so both limits hold only for a puff on its own: `light` adds up how much snow lies on the way of the
light through each, and where they crowd (`P.crowd[i]`, 0 to 1) they may be as thick as they are. The shade on the ground (`seen`) goes by what is drawn, not by what is there.
All this follows the clouds over several frames. Whoever paints single moments (`dev/film.js`) has to let it settle first, or sees clouds that are too thin and too bright.
Putting them in order (`sort`), deciding how thick each may be (`thicken`) and writing them down for the graphics card (`lay`) are three loops. In one long one Chrome no longer builds in the small
functions it calls, and then every number that goes in or out of them is left on the heap: 45 to 75 KB a frame, against 2 to 5 now. `tests/snow.test.mjs` counts it.

`particles.chunks` holds plates, lumps and splinters: solid, lit like the slope, in `view.solids` and `view.casters`. While one is in the air (`up`) light comes through it from all sides, it crumbles at the rim, a plate goes to pieces, and it leaves the shadow of the cloud to the ground (mask 0.45). They look at the ground and at nothing else, and hop off the slope, not off the level. The shadow of the mountain itself they get from the baked map, like everything in `particles.js`. `particles.sluff` holds the parcels
of a slide; `load` 0..1 is how much is on the move near the rider. Neither can touch anybody.
While `chunks.mine` is set, what is thrown carries the colour of the player's trail (`uTint`, one more bit in the lump's last number); boughs, sluff and other people's snow stay white.

Whatever hangs in front of the ground the rider reaches in a second is thinned (`sort`), but for a blink after a big moment (`dazzle`). `world.lights` is every lamp on the mountain, twelve numbers each
(place, reach, colour, haze, aim, cone), so that the snow in the air is lit by the nearest three.

To look at it: `dev/fx.html?sheet=kinds&cond=0` (every kind side by side; also `landings`, `sky`) and, from the player's camera, `dev/play.html?film=carve:300,930,2900` (hard turns there, three pictures of each).

## World data (`world.js`)

`world.trees.data` and `world.rocks.data` are `Float32Array` with a stride of 8:
trees `x, y, z, height, yaw, variant, tint, lean` (0 tall spruce, 1 snow-laden spruce, 2 slim fir, 3 sapling, 4 bare snag);
rocks `x, y, z, radius, yaw, variant, squash, snow`: variants 0 to 3 are boulders, 4 and 5, from a radius of 2.6 m on, broad blocks with a flat top, and those are as wide at the shoulder as at the foot (`touchRock()`).
`world.posts` is what else is solid (lift towers, buildings, the groomer, the legs of
arches and masts): `x, y, z, radius`, stride 4. One thinner than 0.4 m is padded and shoves you aside: only hitting it square and fast ends in a crash,
and never on a level that teaches. `world.groomer` is `{ x, y, z, yaw }`, or null where there is no room for it.

`world.kickers[i]`: lip centre `x, z`, foot centre `x0, z0`, unit heading `fx, fz`, `w`, `len`, `y[]` (deck height every 0.5 m), `lipY`, `tone` 0..2, `mega`.
`world.rails[i]`: `kind` (rail, box, kink, rainbow, log), `pts` (xyz every 0.5 m along the riding surface), `len`, `width`.
From the plan: `plan.gap.edge(x)` gives `[uphill lip d, downhill lip d, depth]` of the crevasse at world x (the heightfield already drops away
1 to 2.3 m outside those lips; the ice walls are a mesh); `plan.lift` is a straight chairlift line (`at(d)` = world x, `towers` = list of d);
`plan.village` is a list of building plots `{ x, d, w, l, h?, floors, yaw, kind, r }`. Trees keep clear of both.

**The boulder field** (`boulders()` in `course.js`) has three ways through, each with pennants in a colour of its own: the wide lane winds past the biggest rocks and asks for nothing, a slab on one side throws you clear of it all, and on the
other side the crack is so narrow that every rock in it counts as a near miss. `fits()` keeps all three open: 7.4 m either side of the wide lane, 6.6 of the slab, 2.4 of the crack, whose own walls reach in from alternate sides to 1.2. No rock may be a surprise either: `tests/boulders.test.mjs` rides each lane,
and looks from eye height whether every rock that reaches near a lane is seen in time. The rocks have dice of their own (`dice`), so that changing them moves nothing further down, as long as there are as many as before.
- Between two rocks there is room for somebody, or none at all. A gap of less than 0.6 m only looks like a way, so within 30 m of the middle whichever is smaller moves over. Whoever hangs between two all the same is set free after about two seconds:
  `stranded()` in `physics.js` goes by how far they really come, for the hill goes on pushing and the clock shows 20 km/h there.
- The camera puts off turning to where a rock over 2 m would hide the rider or swallow the lens (`behind()` in `camera.js`), unless they ride off far to the side. It eases into that and out of it.
- Snow lies on every ledge as deep as there is room round its middle (`rockMesh()` in `props.js`), and up against the next block, over the crack in between where that one is higher. The test looks at it from above, under a thin cover.

**Nets.** `world.nets` is `[{ kind, pts, high, hex, box }]`: poles `[x, z]` from one end to the other, round the finish, beside the landings of a line of jumps and along the deck of a superpipe. This list is the only place that says where a net stands:
`props.js` draws it and `physics.js` holds everybody back at it (`netted()`). A net gives up to 0.9 m, takes off what goes into it and leaves what goes along it, turns the board that way and puts you back out on your own side.
Down the hill, that is: the wings of the finish stand at a slant, so whoever comes straight across the run is on their way up along them, and only somebody faster than 6 m/s goes on like that. Whoever just leans on a net (under 1 m/s) slides along it free.
Nobody goes through one, gets stuck in one or falls because of one. The wings reach to the edges of the run; whoever has left it above them passes outside, and has finished all the same. The deck of a superpipe has two fields open for every four
of net, for whoever got behind it has to find back in. `world.penAt(d)` is half the width between the nets of the finish. `world.dents` is who is in a net right now, where and how deep: the
physics fills in three at most, and `Props.swing()` lets the net swing back. Where an endless run goes on into the cloud there is no finish and no such net (`plan.cloud.below`).

## Who else is out there

Things that live on the hill hang themselves up in `game.life` when the picture is built (`load`). Each may have `setWorld(world, level)`, called when a
mountain has been raised; `reset(R)`, when somebody sets off down it or the picture cuts elsewhere; `step(dt, R, game)`, every frame, in the slowed time
of the ride; and `warm(R)`, which puts one of them in front of the camera before anybody looks. They add what they draw to the lists of `view` themselves.

`world.movers` is who can be run into and is not nailed down: a plain array of `{ kind, x, y, z, r, tall, vx, vz, throws, near?, hit? }`, kept up to date
by whoever moves them. `kind` is what the crash is called (`'bear'`, `'rider'`), `r` and `tall` are metres round and high from the snow at `y`, `vx, vz`
how fast they are going, `throws` how fast the two have to close in on each other, m/s, before it is a crash: slower and both step aside. `near` is how
close is a close call (1.6 m). `hit(physics, into, thrown)` tells them that somebody ran into them. A `Physics` that stands in the list itself says which
one it is with `physics.self`.

Whoever has a `Physics` of their own can be told to wait beside the run: `physics.sit(how)` puts them at rest where they are, `how` as in `R.rest`, and
`physics.go(way)` sends them off again, `way` -1..1 to the left or right.

`Rider({ like })` is another person made like one that has been built: same body, same shaders, a pose and an outfit of their own.

`others.js` is everybody who is not the player, whoever steers them. `add({ id, outfit, name, R, throws, hit })` returns somebody:

- `who.R` is a rider state like the player's (`blankState()`), which whoever steers them keeps up to date every frame, or gives. Poses need `mode, t, pos, vel,
  speed, q, n, height, edge, carve, slip, crouch, absorb, tuck, brake, isSwitch, surface, powder, air, grind, crash`; `wave`, `cheer` and `look` if they have manners.
- `who.shown = false` takes them off the hill: not drawn, in nobody's way, and no track from where they were to where they turn up next.
- `who.dress(outfit)` and `who.call(name)` change clothes and the name over the head (12 letters, plain text; without one there is none).
  Names that would lie on top of each other are stacked (`stack`), always in the order of the list.
- `remove(id)` sends them home. They stay when the level changes, so whoever steers them has to put them on the new hill.

It poses them (rarely, when far off or out of the picture), keeps their entry in `world.movers`, and passes their tracks to `trails.note` and `trails.others`,
their spray to `particles.also`, and how loudly the nearest one carves to `audio.other`. Beyond 10 m on `high`, 7 on `medium` and always on `low` they
wear a lighter body, and beyond 80, 60 and 45 m a lighter one still (`rider.lighten()`: 7.5 to 8 and 3.4 thousand triangles). In shadows they always do. On the results
screen, where the replay plays, nobody else is there.

`company.js` steers `level.company` of them, at most 2, 3 or 4 by quality. Each has a `Physics` on a bus nobody listens to, an `Autopilot` and a character
(`CAST`: pace, swing, nerve, skill, how often they fall, how fond they are of sitting about). Whoever is well behind or far ahead leaves and comes back
somewhere else, never where `sees(x, z)` says the player could notice. They ride for the player's sake: they give way in good time, never run anybody down from
above, and in First Tracks they only sit beside the run. To see them, `dev/play.html?film=meet:ahead,pass,air,rest&pace=17`.

`Autopilot` takes `{ pace, swing: [metres, metres per swing], nerve }` besides `tricks` and `skill`, and has `lane` (metres right of its own line), `calm` (0 stops
the swinging) and `every` (seconds between two looks around) to be changed on the way.

`levels.js` says how many there are: `company` other riders and `bears` bears.

## Riding together (`together.js`, `net.js`, `wire.js`, `lobby.js`, `worker/`)

Up to 64 people in a room with a code of four characters. Alone none of it runs: no line is opened and nothing is asked for before somebody presses
"Ride together", and where there are no rooms (`roomsAt()` in `net.js`: any address but the owner's two and `wrangler dev`) that button never comes up.

- `wire.js` is shared by the page, the server and the tests: the messages, what is allowed in them, a state as 76 bytes, numbers in a fixed order
  (`FIELDS`), and `Track`, which plays somebody back from their states: at least 150 ms late, more on a line that shakes and as much more as their states are
  further apart than 100 ms, gliding from one to the next, going on by themselves for 280 ms when nothing comes. `WIRE` goes up when two versions could not play together any more.
- `net.js` keeps the line: says hello, asks "are you there" every 10 s, tries again after 0.4 to 8 s with the same key, so that it is the same place in the room.
- `together.js` is the only one who knows both the game and the room. The lobby is the briefing (`state 'brief'`) with other boards. A press goes to its `act()` first.
  `at(level)` gives the mountain and the light of the room to `Game.choose`; `gate()` says in `Game.drop` whether three seconds are to be counted, `left()` how many
  still are. It hangs in `game.life` between `company` and `others`, and moves everybody to where they are by now. `n` is the shared run we are on, 0 alone.
  A result is owed (`owed`) until our name is on the table of the room, because a line can be dead without knowing it. Starting over goes to the run that the others are on, and waits with them while it is counted down.
  When the graphics are lost in a room, `off()` tells the others at once that we ride no more. While the picture is built afresh (`shut`) what the room says is only written down, and
  `home()` goes by it. After `Game.fail()` the line is closed (`stop()`) without a goodbye, so that a page loaded again gets the same place back. The name is kept under `name` in the store.
- `lobby.js` draws the door, the room, the count, the dots on the map and the table. Names are only ever set as text. Up to four people have a line each, more stand in two columns
  that scroll, with the host and oneself on top; the table shows the best twelve, and oneself below them if one is further down.
- `worker/room-logic.js` is a room as plain logic, tested without a server; `room.js` gives it sockets that hibernate, storage and an alarm (`tests/room.test.mjs` has stand-ins for those); `limits.js` counts;
  `day.js` is the account of all rooms for the day; `index.js` lets in whoever comes from the game.

Browser to room, all JSON but the states: `hello {v, name, look, gear, hill, key}` (`look` as `packLook` writes it; the browser makes up its own key, so a hello said twice is one person), `me`, `ready {on}`, `hill {level, seed, light}` and `go` (the host; a second one within the count is the other half of a double click and does nothing), `print {n, p}`,
`on {n}`, `down {n, score, time, marks}`, `off`, `bye`. Room to browser: `in {id, key, code}`, `room {code, host, hill, run, table, people}`, whole, after every change,
`go {n, in}`, `some {…}`, only what has changed in a big room (`join()` in `net.js` puts it in its place), and states: one, or as many as there are one behind the other, 76 bytes each, with who it is in the second byte (`unpack()`).

**Many of them.** With four people every state went on to everybody at once. With 64 that would be 40,000 messages a second, so:

- The room collects and sends everybody one bundle in 95 ms (`TICK`, `flush()`; no clock runs for it, the next state that comes in sets it off), with those states in it that are new and due: of whoever is within 120 m every one, up to 250 m every other, up to 600 m
  every fourth, beyond that one a second (`REACH`). Up to six people (`FEW`) still get each state as it comes. Only who rides gets any, and only of their own run.
- A browser sends less while nobody is near: 10 a second, 5 when the nearest is over 130 m away, 2.5 over 260 m (`REACH` in `together.js`).
- Who comes, goes or is ready goes out as `some`, at most every 200 ms (`HUSH`, `release()`); everything is said again to whoever comes in or back.
- Whoever stops the game on the hill sends nothing any more, but they are still there to talk to. So they say once more where they stand as they stop, and whoever comes onto the hill or goes on is told where everybody on their run is
  (`around()`). A room that nobody sends anything to is put to sleep and forgets all of it: the last state of each is kept with their line (`serializeAttachment()`, four times a second at most) and read back when it wakes up (`recall()`).
- Drawn is everybody, but in `others.js` rank counts (`byRank`: those in the picture first, then the nearest): the first 5 to 8 (`CLOSE`) are posed in every frame, the next every other, then every fourth and eighth; the full body for
  the first four at most, lighter ones for the rest; names over the seven nearest. Whoever is between the camera and the player is seen through (`before()`). With no more of them than `CLOSE` nothing is any different from riding alone with `company.js`.
- Everybody has a place at the gate (`placeOf(slot)`): eleven to a pair of rows, 1.9 m apart, up to 22 m back. For whoever starts further back the clock runs from where the front row stands, and has a quarter of a second on it then (`T.rolling`), because they come past there on the roll. So it is fair to a few tenths.
  At the bottom one pulls up at the nearest spot where nobody stands (`berth()`), and whoever comes to a halt inside somebody else all the same is shown a step or two away from it (`apart()`).

**An open mountain.** The host says how it goes (`open {on}`): everybody together after three seconds, or nobody waits for anybody. Then the run is there for as long as the hill is, one drops in from the lobby, stands at the gate
until one pushes off (`left()` is `Infinity` until then), and goes straight back up from the results. The table keeps the best ride of each, up to 100 (`ROWS`), also of those who have left, and beside it their time on another one if that was less (`fast`).
A result is owed (`Together.owed`) until it is on the room's table, whatever one does meanwhile: whoever comes down while the line is dead and goes up again at once does not lose it.
A host who drops in on what they have just picked waits for the room to say which run that is (`Together.after`). While the host looks at other mountains the run on the last one goes on (`S.before`): whoever comes down it meanwhile is still written on its table, and back there everything is as it was, unless somebody has ridden another one by then.
When the host goes back to starting together, whoever still stands at the gate goes along. Together or not: a level that the host has already looked at is the same mountain in the same light when they come back to it (`Together.been`).

**Voices.** Two switches, `near` and `all`: whoever is within 75 metres (`EARSHOT`), and the whole room. Each works both ways: whoever has one on hears the others who have it on, and is heard by them. So nobody
is listened to by somebody they do not know of. They are off at the start of every visit, and while both are off the microphone is off as well; only how one talks and how loud the others are is remembered (`settings.talk`, `settings.voices`).
Whoever listens hears everybody about equally loud, whatever their microphone (`Even` in `speech.js`), and well above the music, which steps back while there is a voice loud enough to be understood.

- The way of a word: `mic.js` hands over the microphone from its own thread → `Voice.take()` → `Gate` (with an open microphone: is anybody saying anything?) → `Talker`, pieces of a tenth of a second that begin a moment before the word → `Packer`, 16,000 samples a
  second at four bits each (IMA ADPCM) → 807 bytes over the line that is there anyway → `Party.talk()` in the room, straight on to everybody who may hear it → `Voice.hear()` → `Line`, which says when each piece is to be played so that there are
  no gaps → a panner and a filter for each voice, by where they are (`Together.where()`).
- The room looks at who it is from and who has which switch on, and neither at the sound nor back at it: nothing that is said is kept anywhere. In the room everybody who is not on the hill counts as near, on the hill it goes by metres on the same run.
  Nobody hears more than six at once (`VOICES` in `wire.js`), whoever began first: with sixty microphones open there is no more to understand, and only so does it stay cheap. The room does not tell a seventh that they are too late; their page
  sees it by itself, from how many it hears as they begin (`Voice.late`).
- A line that is behind drops words, never a rider: `Net.talk()` sends nothing while more than 5000 bytes are waiting.
- `Together.reach()` says for whom there is any point in talking. When nobody can hear us nothing is sent, and the sign at the edge of the ride and the button in the room say so: with a key held down at once, with an open microphone after a second (`Voice.vain`).
- The microphone button is held down with the mouse or a finger. The page listens for the moment they let go, not the button: one that has been moved or taken away meanwhile hears nothing of it, and the microphone would stay open. Enter and A cannot hold it: they open nothing, and a note says which key to hold. The key for it (B, LT, the microphone button) is no key of the ride: `Input` keeps it apart (`onTalk`, `hush()`), so it stays down when a menu opens and goes up when the page loses the player. A gamepad tells every page that can be seen what is pressed on it: the trigger counts only while ours has the focus. M silences voices with everything else.
- Off is off, also in the middle of a word and while the picture is built anew after the graphics card was lost: the boards of a room work then too. An open microphone that has been turned off (`still`) stays off when a headset is unplugged and another microphone takes over. What was said before the key went down goes nowhere, also when the page was building a mountain and gets to
  listen only afterwards: every block says when it was recorded, by the clock of the sound card, and `Voice.begin()` works out from the moment of the press which of them were before it. Only the lead-in of 60 ms goes along. `tests/microphone.test.mjs` sees to all that.
- For nine seconds after a microphone opens (`SETTLE`) the game is all but silent. The browser's echo canceller has to get to know the room first, and until then it takes the music for an echo of itself and cuts our words out together with it.
- `talk.js` has everything that is to be seen of it: the row in the room, the board "Voice chat", the button in the pause, the names at the edge of the ride and the button for the thumb; where there is none of that, a small microphone on the big yellow button (`data-mic` on the root) says that ours is open. "Whom you hear" has everybody with a voice on, in grey those who have only the other switch on; while the board is up everybody
  keeps their button, so nobody else is silenced than the one aimed at. The marks beside the names are `Lobby.mouths()`. In a crowd the names of those who talk go to the top of the list (`order` in `ui.css`) for as long as they do and four seconds more, and on
  the table at the bottom, which has room for twelve, its last line names the others. The green sign over somebody's head is `sign()` in `others.js`. The music goes down a little while somebody talks (`GameAudio.duck()`).

What to know about it:

- **Nothing waits for the line.** When it is down the run goes on, and the others see a rider fade away (1.5 s without a word) and come back. Their place is theirs for ten minutes;
  only in a full room somebody new gets it, and not in the first minute (`HOLD`).
- On a shared run time never slows down (`pace` is 1), First Tracks does not stop for lessons, `company.js` casts nobody, and nobody bumps into anybody
  (`others.add({ solid: false, colour, name })`). Everybody has a place of their own at the gate (`Physics.aside`, `Physics.back`) and at the bottom.
- The mountain is made by every browser for itself, so it has to be the same one. `printOf()` is a short sum over its trees and posts, sent once for each mountain;
  whoever differs from the host is marked, and everybody is told.
- **Bears** are played by every browser for itself too, from the same riders. A bear minds whoever is nearest, and once it is after somebody it stays with them
  (`Bears.whose`). So all see it run after the same person, but only that one can be caught, shoved or paid for it. The others hear a growl over there.
- **The room believes what it is told.** It does not know the mountain, so whoever changes their game can claim any score. That is all right among friends with a
  link. The one list of the best of all people is the board of the day (below), which looks harder and still cannot know. Own medals and best scores are kept by each browser, as alone.
- Nobody is asked for a name of their own: one is lent, and what is typed is up to 12 characters of plain text. Nobody can write to anybody. Addresses are never kept: the account of the day counts them for ten minutes under
  a number made with a salt of that day.

What it costs. A visit is only files and free: `run_worker_first` in `wrangler.jsonc` sends the server nothing but `/room/*` and `/day/*`, and the title asks for neither before somebody has ridden today's run. One person riding sends 10 states a
second (2 standing still, none paused), and Cloudflare counts 20 of those as one request; what goes out is free. Four people who ride for an hour without a break are
144,000 messages, 7,200 requests. The room was measured here at about 0.5 ms of work a message: 72 s, 9 GB-s an hour, if Cloudflare only counts that. If it counts the room as awake
all the time, because there is never a quiet moment, it is 450. The free plan has 100,000 requests and 13,000 GB-s a day, so 13 hours of four people by requests; paid, an hour is
less than a cent. Fifty people who ride close together all the time send 1,800,000 messages an hour, 90,000 requests: about two cents, and the free plan's day is over after 67 minutes. The room of 64 took 11 to 15 % of one core here (`node tools/crowd.mjs`).
Who talks sends ten more a second for as long as they talk, so an hour of somebody who never stops costs as much as an hour of somebody who never stops riding. With eight of the 64 talking all the time the room took 19 %.
`limits.js` stops at 1,000,000 messages a day (50,000 requests: about 7 hours of four people, or 33 minutes of fifty; a variable `MESSAGES` in `wrangler.jsonc` sets another number), 400 new rooms a day, 8 for one address in ten minutes. The free plan also ends at 100,000 rows written
a day, for everything the owner has there: a room writes a row for every change of who is there, ready or down, up to 60 at once and then ten a minute (`ink`), one to three more a minute while somebody is in,
and all rooms together stop at 60,000. The boards of two days, which are open within one of Cloudflare's, stop at 16,000 each. The counts are stored, not held in memory: an object that hears nothing for ten seconds forgets.
What there is no limit to for one address alone is messages, because a whole school class may sit behind one: whoever opens as many lines as they are let and sends on every one as fast as they are let
has used up the day for everybody in a few minutes (284,000 messages a minute on 150 lines, measured here). Then nobody rides together until midnight UTC, and riding alone goes on. It costs hardly anything more: `close()` does not end a line whose other end does not
answer, but after 1,000 more messages (`DEAF`) the room ends itself with `ctx.abort()`, which does. Everybody else in it is back in their place a second later.
A room closes ten minutes after the last one has left and after four hours at the latest.

To try it: `npx wrangler dev`, then http://localhost:8787 in two windows, or `node tools/together.mjs run`. With a crowd: `node tools/crowd.mjs 40 600 8787 open` fills an open mountain with simulated riders for ten minutes and prints a link to it.
To put it on the web: push to `main`. Cloudflare runs `node --test` and, if all of it passes, `npx wrangler deploy`. The same command does it by hand.
Its Node may be newer than yours. What passes here and fails there can be tried with `npx -y node@24 --test`.

### The board of the day (`standings.js`, `daybook.js`, `worker/board.js`)

One list a day of the best runs on the same mountain, and the ghost of each. `days.js` says which day it is (it turns at 07:00 UTC) and what a run is worth.

- `standings.js` is for both ends, like `wire.js`: a run on its way (`letter()`, `opened()`, `cleanRun()`), the ghost (`pack()`, `unpack()`), whether it can belong to that run (`doubts()`), names (`boardName()`), and where somebody is (`placeIn()`).
  A ghost is states of `wire.js`, four a second by the clock of the run and one at the line, as columns of differences and then deflated: 12 KB for two minutes, 50 KB for eight. `Track` plays it back as it is.
- `daybook.js` is the page's side, without page and game. `finish()` says at once what the run was worth; everything with the server goes on behind it, and `changed()` is called when `state()` or `result()` has something new. It keeps `days` and `day-tape` in the store.
  A run that could not be handed in is owed until half an hour after the turn. The board carries `rev`, which only goes up, and the page keeps the higher one: what a browser has kept for a minute must not take a new place away again. It goes by the server's clock once its own is more than five minutes out.
- `worker/boards.js` is the way in, `worker/board.js` the object, one for each day, `worker/board-logic.js` who gets which place. `tools/board.mjs` is for the owner: `list`, `hush` (a name goes, the run stays, and that browser has no name any more that day), `off` (the run goes, and that browser does not come back that day; a new one or a private window can), and `try`, which measures a server on this machine.
  `hush` and `off` take several numbers at once, and with `all` everything on the board from the same households. After `off ... all` nobody from there gets on the board that day, which may also hit strangers behind the same address, and one household in 4096 by chance.

| | |
| --- | --- |
| `GET /day/<n>` | `{v, n, rev, of, bins, rows}`: the best 100 with `{id, rev, gen, name, look, gear, score, time, total}`, how many have come down, and how many in which step of points. Kept for a minute by browser and data centre |
| `GET /day/<n>/<id>/<rev>` | The ghost of that run. `rev` is another one with every better run, so it can be kept for a day |
| `POST /day/<n>` | `{v, gen, key, name, look, gear, score, time, was}` and the ghost. Back come `{id, place, name, board}`, with `quiet: true` for somebody whose name the owner has taken off (no other one is taken either), or `{why}`: 400 `run`, 403 `from`, 404 `day`, 409 `send` (this one gets a place, so send the ghost too), 410 `over`, 413 `size`, 422 `ghost`, 426 `old`, 429 `slow` (too many at once) or `full` (this household has used its share of the day), 503 `full` or `off` |
| `POST /day/<n>/hush`, `/off` | `{id, all}` with the owner's key, `id` one number or a list; back comes `{done}`, how many it was. Not there as long as none is set: `npx wrangler secret put OWNER_KEY`, once |

- **A place belongs to a key** that the browser makes up and nobody else ever sees. The number on the board is made of it and the day, so nobody can take over a place, and nobody can tell that two days' runs are the same person's. A worse run changes nothing. Another browser is another person.
- **It stops what cannot be, not who cheats.** A number typed in, another run's ghost, a squeezed clock, a start half way down: refused. A ghost with every bank four times as large gets through, and so does a bot. Riding it again on the server would take half a second of work and still not tell a bot from a person. So somebody has to look at the list now and then.
  Whoever changes how one is put back on one's feet, or how fast one can get, changes what is honest: `tests/standings.test.mjs` rides down three mountains, well and badly, and must not doubt anybody.
- **Names** are the only thing here that strangers write and strangers read: twelve letters, no emoji, at most four digits, no web addresses, and a short list of words that are kept out also with look-alike letters, digits, dots or spaces in them. No list catches everything: whatever else there is has to be taken off by hand, and that needs `OWNER_KEY`, so set it before the page goes live.
- **Addresses** are not kept. One of 4096 numbers, made with a salt of that day, stands for each household: an address of the old kind, or a /56 of the new one (`houseOf()`; the rooms count a /64). None can have more than twelve places (`PER`), and none can use more than the fortieth part (`SHARE`) of the rows that are left,
  390 on a fresh day. That is counted in the board itself (`ink`), so sleep does not wipe it out, and whoever is only counted among those who have come down pays one as well. 120 runs in ten minutes are counted in memory only and forgotten after ten quiet seconds: that is a brake and no limit.
- A board writes two rows for a run that gets a place, and one in ten seconds at most for the tally of all the others; looking writes nothing. A day of 300 people who all improve three times is about 900 rows, one of 30,000 people about 9,000. At 16,000 (`WRITES`) it takes no more runs and can still be read. It throws itself away two days after its day.
  It is one value in the storage, which must stay under 2 MB, and does by far: 26 KB on a full day, 310 KB if the owner had hushed and taken off every single one who ever got a place (`tests/board.test.mjs` does it).
- **The worst that somebody can do.** From one household: 390 rows a day, 12 places and as many as 390 made-up people in the count. From many: it takes more than two hundred households together to use up the 16,000 rows of a day (somebody who has rented servers can have as many, and one person with a /48 of IPv6, which a tunnel broker gives away, has 256), and then the board takes no more runs until the turn; it can still be read, the rooms do not notice (60,000 and twice 16,000 stay below the plan's 100,000), and nobody's own best is lost.
  Requests are another matter: each run handed in is one to the worker and one to the object, turned away or not, and whoever sends 100,000 of anything in a day, from one address or many, has used up the free plan for board and rooms. Nothing in here can stop that, only a rule for how often one address may ask, in Cloudflare's own settings.
- Measured here under workerd, everything the process does for one request: a run handed in 2.1 ms, one without a place 0.55, the board 0.4 (13 KB, 2.7 packed), a ghost 0.5. Right after the server has started the first runs take 12 to 24.
- It shares with the rooms only Cloudflare's own allowance, 100,000 requests a day on the free plan. When that is gone, or the server is, or `BOARD_OFF` is set (see `wrangler.jsonc`), the mountain, the own best and the own ghost are all still there.

**A new class of object** needs its own entry at the end of `migrations` in `wrangler.jsonc`, with a new tag. Cloudflare applies what comes after the last tag it knows, together with the new code or not at all. `wrangler deploy --dry-run` does not notice when it is missing; `tests/deploy.test.mjs` does.
Once such a version is live there is no way back to one from before it, only forward: a commit that takes the code out and leaves class, binding and migration where they are. A branch that adds one cannot be uploaded as a preview (`wrangler versions upload`), only deployed.

## Skis (`skis.js`, `skipose.js`, `gear.js`)

`R.gear` says what somebody rides, and is all there is to it: board and skis are the same ride, the same points and the same event for event. Set it on
any rider state, at any time, and `Rider.update` puts the right things on their feet. The player's own is `settings.gear`; change it with the action
`gear` (`game.action('gear', 'ski')`), which saves it, tells the ride, and takes effect in the middle of a paused run. `known(x)` in `gear.js` makes a gear of whatever an old save or
a stranger sends.

- `SkiPose` is a `Pose` with the same interface and the same springs, and shapes of its own. It works in the skier's axes (+x left, +y up, +z ahead)
  and turns the ride's frame once on the way in. Two bones more, one per pole; the skis ride on the boots. Each ski feels the snow under it for
  itself. It counts poles that touch the snow in `taps`, which `game.js` turns into `plant`. Channels are listed at the top of the file, and `dev/rider.html?gear=ski&show=...` shows any shape.
- `Rider.skier()` makes the mesh the first time anybody wants it, from the clothes of the body that is there already, and whoever is `like` that body shares it. The two
  shader programs are asked for with all the others (`wax()`), because it is the compiler that takes long. On `low` only the light bodies are made until the player wants skis.
- The skis bend in the vertex shader (`uSki`: nose and tail of the left one, then of the right one). Their artwork is the outfit's board, half on each.
- Celebrations: `skiparty.js` has a skier's version of every id in `JOYS`, `play` and `ride` with channels of its own (`SHAPES`), and `joyOf(id)` hands it out. Names, prizes and
  lengths (`long`) stay those of `party.js`, so whoever counts seconds needs no idea of skis. A new celebration needs a line in both; the tests look for it.
- A boarder's chest looks along +z of `R.q`, a skier's along +x. Whoever films or lights somebody from the front asks `R.gear` (`Chase.wait`, `Mirror`).
- The maker's name and badge take the ink that can be read on the picture beneath: `UNDER` in `skis.js` lists what lies there, `legible(inks, under)` chooses, and where nothing
  will do on both light and dark the ink gets a line round it. A new picture needs its line in `UNDER`.
- Words: ids stay those of the board (`indy` is the right hand under the right boot on skis), names come from `gear.js`: `SKI_TRICKS` for `tricks.js`,
  `SKI_MOVES` for the book, `said(text, gear)` for lines written for the board. A new trick or a new line that says "board" needs its counterpart there;
  `tests/ski.test.mjs` finds it out. `moveOf`, `tile` and `scene` in `moves.js` take the gear, and `riding(gear)` is the small picture on the button.
- Tracks, spray and sound read `R.gear` themselves: two narrow tracks in `trails.js`, both edges in `particles.js`, a thinner edge and the click of a pole in `audio.js`. `signs.wear(gear)` repaints the lesson boards.

## Riders near the lens and in the shade (`rider.js`)

`Rider.prepare(view)` fills `uStand`: how much sun the mountain lets through where they stand (`terrain.hillAt(x, z)`, the baked shadow without the trees), and for everybody but the
player the distance to the lens under which they dissolve into dots (`CLOSE`). `view` calls it for its own lists, `others.js` for each of its people. Both are uniforms, not variants of the shader.
`uGone` is how far a friend has faded who is no longer heard of. It goes through the same grain as `uStand`, and the lesser of the two counts.

## Looks

A look is a small object with one id for each row of `ROWS` (`looks.js`): cut, main, second, pants, hat, hands, lens, deck, way, head, back, trail, joy.
It is what `settings.look` keeps, what the wardrobe changes and what can be sent to somebody.

- `dress(look)` turns it into the outfit that `Rider.setOutfit`, `Others.dress`, `bust` and `wears()` take: colours for every part, with the companions
  (zips, packs, soles, second lens) chosen so that they can be told apart from what they sit on, plus `cut`, `deck`, `head`, `back`, `trail`, `joy`. The same look
  gives the same object, so `===` says whether somebody has changed. A number is one of the four finished outfits (`READY`) and comes out as it always was.
- `packLook(look)` is a short string, `L1` and then one letter or digit per row; `readLook(text or object or number)` takes anything, rubbish included, and always returns a whole
  look. The sign is the place in the row, so new entries go at the end of a row and none are taken out. `randomLook(seed, has)` is a good looking stranger; without `has` nothing that has to be won.
- To add something: a line in its row of `ROWS`, with `prize: true` if it has to be won, and then a line in `PRIZES` with what to do (`how`), how much (`of`) and
  `hear(event, data, now)`, which says how far one event brings you. `tests/looks.test.mjs` wants to see it won. `pictureOf` (`swatches.js`) needs a drawing of it.
- Jacket cuts and board pictures are painted by the shader from the bind pose (`clothes.js`), so they cost no triangles. Hats, ears, the suit, scarf and cape
  are meshes on the rider's own bones, built the first time somebody wears them. Scarf and cape hang from springs in `pose.js` and are pushed by the wind.
- `Earn` listens to the bus. Nothing is counted in the frame loop but the seconds somebody sits. It keeps `prizes` in the store, apart from the settings.
  Like all that is remembered it is added to what the store holds by then (`addPrizes` in `keep.js`), so two tabs never cost anybody a prize. `watched`: the autopilot rides and wins nothing.
- `Game.save` writes only those settings that were changed in this tab since it last read or wrote them (`addSettings`). A new setting needs a default in `Game.tidy`, and a check there if rubbish in it could hurt.
- `Party` decides when `R.joy` is done: at the finish, and for 1.9 s after a clean landing worth 1000 points or more. The bow, the dance and the rest are in `JOYS`:
  `play(t, put, fx)` for the finish, `ride(t, put, fx)` for the move, where the legs are busy.
- `Mirror` gives the wardrobe a rider state and a camera of its own on a level place of the mountain that is up. The rider, the light and the picture are the real ones.
- The wardrobe has a place for what they ride on: pass `gear: 'board' | 'ski'` to `ui.fitting` and it shows the choice and sends `gear` with the id. Without it
  there is no such board. `mirror.shoe()` after a change of gear turns the rider the way the row they are looking at wants on the new one; views that differ on skis are in `ON_SKIS`.
- At the finish `Chase` walks round to whoever celebrates: to where the chest looks, or beside and above one marked `down`, who lies in the snow.
- To see it: `dev/hud.html?screen=wardrobe&tab=jacket`, `dev/rider.html?look=main:pine,head:bobble`, `dev/rider.html?seq=party&joy=dance`
  and, in the real game, `dev/play.html?look=<packed>&film=...`.

## At rest (`rest.js`)

`physics.rest` is the part of the ride that is not riding. Holding the brake all the way turns the board across and stops it dead; a light touch only
slows down, so the bot, which never brakes that hard for that long, never stops. At rest the substeps skip gravity, the push that keeps a slow rider
moving and everything that rescues somebody who is stuck: nothing but the rider moves the rider. Every number that sets the feel is in `REST`.

- Brake again, or keep holding: down, then over to the other side. Heels in is `'sit'`, facing down the hill; toes in is `'kneel'`, facing up it.
- Jump hops up, left or right held chooses where the nose lands. Left, right or forward pushes off.
- Being run into is the only other way out. `physics.rest.dig` then has them brake and settle again as they were.
- Whoever goes down needs room behind them. Under a lip, at the foot of a rock or at the edge of a deck `room()` looks for the nearest spot that has some and
  `scoot()` moves them there while they go down.
- The body reads `rest`, `restWas` and `restT` and nothing else, so other riders and a replay rest just as well. `pose.js` puts hips and knees on
  the real snow under them (`seat`), so it holds on any slope.

## Repairs that others build on

Each has a test in `tests/repairs.test.mjs` that begins with the name of the fault.

- **The same trees on every setting.** The region is baked in 1024, 1536 or 2048 points. What stands where is decided on the coarse one only (`COARSE` in
  `region.js`, `coarse` in `buildWorld`, `field.bare` for the ground without it), so place nothing by asking the fine one.
- **Rock is solid.** Snow steeper than `RIDE.wall` (as a slope, not an angle) is a wall: `meetWall()` lets you scrape along it at a flat angle and crash into it at a steep one.
- **Hops.** `HOP` in `tricks.js`: a jump off plain snow adds nothing to the multiplier and winds the combo's clock up only as far as it has air; right after another one its points go by its air as well.
- **Nothing for nothing.** `R.idle` is how long nobody has steered, jumped or grabbed, `R.hands` (0..1) how much of the last few seconds they have been steering. Goals and prizes for close calls
  ask `drifts(R)` in `goals.js`; a goal of points counts the part of each combo that somebody had a hand in; a tree that goes by on its own adds nothing to a combo; a bear is only outrun by whoever did something about it.
- **Goals on the map.** A goal that is about a kind of thing on the course says which in `KINDS` (`on: 'cliff' | 'gap' | 'jump'`); without it the move decides. `RunMap.show(plan, light, goals)` marks those.
- **News in the ride.** `RideHud.clear()` moves the boards in the middle (goals, prizes) clear of the trick on the left, the goals on the right and, on an upright phone, the lesson. Call it after anything that grows there.
- **Dots in the wardrobe.** `earn.look(of)` clears only the keys that `of` says; on leaving, those are the ones in tabs that were opened (`closet.saw(key)`).

## Tests and tools

`node --test` checks the parts that need no graphics: the mountain, the ride, tricks and scoring, the replay, the camera, the governor. The band plays there on a sound card made of paper (`tests/paper.mjs`):
every song (`music`), what follows what and what is kept (`radio`), keys, pad and page (`dial`), and somebody who does anything at any moment (`anything`).

The rest drive headless Chromium (Playwright). Its graphics are done in software, so they are slow, and nothing they time says much about a real GPU.

- `node tools/flow.mjs ride|menus|endless|avalanche|gear|radio|lessons|levels|card` uses the real page like a person: chooses a level, drops in, steers, jumps, pauses, finishes, changes everything there is to change; goes from mountain to mountain on the run that never ends, and with an avalanche behind it until that has them; goes through songs and stations with mouse, keys and thumb; rides First Tracks as a beginner who only does what the boards say; rides every level to its end.
- `node tools/together.mjs run|end|lost|doors|open|voice|crowd [port]` needs `npx wrangler dev` running: two browsers in one room over a line that is slow and stalls, and how far what each sees of the other is from what happened; `voice` has them talk to each other through a made-up microphone and listens to what comes out; `crowd` is one browser among forty simulated riders.
- `node tools/crowd.mjs [people] [seconds] [port] [together|spread|open]`: so many riders without browsers. How long a state is on the way by distance, and what the server has to work for it. `VOICES=8` has eight of them talk all the time.
- `node tools/board.mjs list|hush|off|try`: the board of the day from outside. `BOARD=http://localhost:8787 node tools/board.mjs try` hands in some hundred rides to `npx wrangler dev` and says what the server had to work for them.
- `node tools/shot.mjs 'dev/x.html?a=1' out.png 1280 720` serves the folder, opens the page, waits for `window.__ready`, prints console errors and
  `window.__log`, and saves a screenshot.
- `dev/play.html?film=...` rides the real game with the autopilot at a fixed 60 Hz and paints only the moments asked for: course distances
  (`film=run:400,1200`), times (`film=time:12`), or events (`film=event:takeoff+0.8`). `&stats` counts draws and triangles per module. See `dev/film.js`.
- `dev/play.html?film=...&keys=back:0-2,jump:3.5-3.9,left:3.7-5` rides by a list of keys instead of the bot (`dev/keys.js`), and `&sit=sit` starts at rest;
  `dev/rider.html?seq=keys&keys=...` is a strip of close pictures of the same thing. `&gear=ski` puts skis on in all of them.
- `dev/stage.js` gives a dev page the real mountain, light and sky in a few seconds (the region bake is cached), and `sheet()` renders many cameras
  into one contact sheet. `dev/scene.html?views=d,u,h,yaw,pitch,fov|...` is the simplest use of it.
- `node tools/record.mjs out.mp4 from=1900 length=8` films the autopilot frame by frame, so the clip is smooth however slowly the machine draws.
- `node tools/serve.mjs` serves the game at http://localhost:8080.
- `node tools/preload.mjs` writes the list of modules into `index.html`, for the browser to fetch them all at once, and the list of those that the thread of the loading picture needs.
- `node tools/dawn.mjs` draws the first picture of all into `index.html`. Run it after changing the body, its clothes, or the hill, the jumps and the cameras of `opening-ride.js`.
