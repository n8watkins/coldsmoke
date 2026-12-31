# Coldsmoke

A snowboarding game in plain JavaScript, WebGL 2 and Web Audio. There is no engine, no library, no build step and no asset file:
the mountains, trees, rider, snow, music and every sound are made in code while the page loads.

**Play it at [coldsmoke.n8builds.dev](https://coldsmoke.n8builds.dev).**

*Cold smoke* is what riders call snow so dry that it hangs in the air behind you.

![The rider at the gate, above a sea of clouds](docs/title.jpg)

## The levels

Ten runs, and all of them are open from the start. Each has three goals: reach one for bronze, two for silver, all three for gold.

| | | |
| --- | --- | --- |
| **First Tracks** | Learn every move, one at a time | Boards on the way say what to press and when to let go, and the world waits until you have done it |
| **Old Growth** | Gates through tight trees | A forest at dawn, a creek to ride in, fallen trunks to slide along |
| **Elbow Room** | No gates, just trees. Pick your own way | Big timber at dawn: it starts wide open and closes in, with roots to bank off and fallen trunks to jump or slide |
| **Night Shift** | Jumps and rails under the lights | A park at night: rails, a halfpipe, a line of kickers and three seconds in the air off the big one |
| **Finals Day** | Rails, then five jumps, each bigger than the last | A slopestyle course with a crowd, flags and judges. The last jump is good for five seconds in the air |
| **The Needle** | Straight down, five cliffs to drop | A couloir that gets steeper and narrower until it is eight metres wide |
| **No Elbow Room** | Steep, and the trees close in | Black timber: a zigzag, a split round a rock, a squeeze, a gully between the roots. Ride it without the brake if you can |
| **Fifty Feet** | A pipe with walls fifty feet high | A superpipe at night under the lamps, 600 metres of it. Go from wall to wall and let them throw you |
| **Top to Bottom** | The whole mountain, crevasse and all | 3.4 km from a summit above the clouds to a village in the valley |
| **Free Ride** | A new mountain every time | Every seed is a different mountain with its own name, at first light, on a bluebird day or under the northern lights |

**Endless** stands below them and has no goals and no finish line. At the foot of a mountain you ride into a cloud, and out of it you come onto the next
one, which went up while you were riding. Ask for everything, or only for trees, for jumps or for steep country. Blue sky turns to northern lights and
those to a sunrise as you go. When you have had enough, pause and end the run: the farthest you ever came is remembered.

**Avalanche** stands beside it: the same row of mountains, only that the first one comes down behind you. The slope breaks loose above your head, and from
then on a wall of snow runs after you, about as fast as you ride and a little closer all the time. A sign says how many metres you have left, and F looks
back at it. Tricks fill your boost, the boost gets you away, and a fall costs you 20 to 50 metres. Sooner or later it has you. How far you got by then is
remembered too.

**The run of the day** hangs at the top of the list: one new mountain every day at 07:00 UTC, the same for everybody. Ride it as often as you like, your
best run counts. The same tricks in half the time count double. A see-through rider beside you is the run just above yours on the board, just as it was
ridden, so there is always somebody to catch. Put a name to your run, or none. Without a line to the board the mountain is there all the same, and you
ride against yourself.

Spin, flip, grab and slide rails to build a combo. Ride through gates and pass close to trees to stretch it. Land it to bank the points;
crash and they are gone. The biggest jump of every run is played back at the end.

Do it on a snowboard or on skis. **Ride**, in the settings, changes them whenever you like, even in the middle of a run. The mountain, the keys and the
points stay the same. The body, the poles, the tracks, the sound and the names of the tricks are a skier's.

**Wardrobe**, on the title, dresses your rider: colours for jacket, trousers, helmet, gloves and lens, the picture on the board or the skis, something for
the head and the back, the colour of the snow you throw, and how you celebrate at the finish and after a big landing. Most of it is yours from the
start. Twenty-one things have to be won, and each says how: finish a run without a crash, hop over a bear, sit in the snow under the northern lights.

The snow tells you where you are. In the gully a hard turn throws a wave of powder over your head. The couloir cracks off in plates and slides down
beside you. In the trees the branches drop their load as you pass. The low runs skitter with splinters of ice, the pipe glitters under its lamps, the wind
drags snow across the summit, and on the big jumps of Finals Day you land in an explosion.

High up on Top to Bottom and The Needle lies a field of boulders, some as big as a hut, and there are three ways through it. The lane between the orange
flags is wide and safe. The slab between the green ones throws you over the rocks. The crack between the red ones is narrow and bends, and every rock you
shave past in it pays. At the finish, beside the big jumps and round the pipe hang nets: they give, take your speed out and turn you along, and
nobody ever crashed in one.

You share the hill with two or three others, each with a pace and a nerve of their own. Some fly past you and some you catch up, some fall and get up
again, and some sit beside the run and wave as you go by. Give them room: run into one at speed and you both go down.

On Finals Day and Fifty Feet the judges are watching. They give up to 100 marks, for height, difficulty, variety, landings and flow, and show how they
came by them at the end. In the pipe, steer at a wall and it sends you back down the same one. Hold forward through the bend to pump, let go of jump at
the blue edge and boost on the way up, and you go higher over the lip each time: the best of it is more than twelve metres.

Bears live in the big woods, on Old Growth, both Elbow Rooms, Top to Bottom and Free Ride. Most of them only look up. Some rear and roar, and one or two
run after you: keep your speed and they give up, which is worth a good few points. Slow down and they bowl you over. Pass close, jump clean over one if
you dare, and keep away from the cubs. If you sit down for long enough, one may come over for a sniff.

![Powder hanging in the trees](docs/glades.jpg)

## Ride together

Up to 64 people can ride down the same mountain, each on their own screen. Press **Ride together** on the title, say what you want to be called,
and press **Make a room**. You get a code of four characters and a link: whoever opens the link, or types in the code, is in. One of you picks the level
and how it goes:

- **Start together**: press **Go**, everybody drops in after three seconds, and at the bottom a table shows who did what.
- **Open mountain**: nobody waits for anybody. Drop in when you like, stand about at the gate for as long as you like, and go straight back up from the bottom.
  The table keeps everybody's best run.

You see what the others wear, their tricks, their falls and how they celebrate, and nobody bumps into anybody. If your line drops you ride on, and are back
in your place when it returns. There are no accounts. All rooms together have a limit for each day, enough for about seven hours of four people or half an hour of
fifty; when it is used up they open again at midnight UTC, and riding alone goes on.

**Voice chat.** There are two switches for it in the room, and under **Voice** when you pause:

- **Nearby**: you talk with whoever is within 75 metres of you on the hill. You hear them from the side they are on, and fainter the further away they are.
  In the room, that is everybody who is not riding.
- **Everybody**: you talk with the whole room, however far apart you are.

Both are off until you turn them on, and only then does your browser ask for the microphone. Hold **B** to talk (the left trigger on a gamepad, the microphone
button on a phone), or pick **Open mic** and just talk: it stays open until you turn it off, also while you look at another tab, and every screen shows it. When
your microphone comes on, the game goes quiet for a few seconds, so that your browser learns to keep its sound out of your voice. Whoever is talking has a
yellow loudspeaker next to their name and a green sign over their head, and in a big room they move to the top of the list. You hear six people at once at the
most; if you are the seventh, your button says so. You can silence anybody for yourself. Nothing that is said is recorded.

## Controls

| | Keyboard | Gamepad |
| --- | --- | --- |
| Steer; in the air, spin and flip | Arrow keys or WASD | Left stick |
| Brake; keep holding to stop, then to sit or kneel | Down or S | Left stick back |
| Jump: hold to crouch, let go to pop | Space | A |
| Grab: indy, melon, mute, tail (on skis: safety, stale, mute, tail) | Z X C V or J K L I | X RB B Y |
| Boost; in the air, press it again to stretch out | Shift | RT |
| Look back over your shoulder, while you hold it | F | Right stick |
| Camera, reset, pause | Q, R, Esc | LB, Back, Start |
| How to do every move | H | |
| Wave | G | L3 |
| Voice chat: hold to talk, or turn an open microphone off and on | B | LT |
| Next song | N | Hold R3 |
| Next radio station | T | R3 |
| Sound on or off | M | |

On a phone, steer with the left thumb and jump, grab and boost with the right. Pull the left thumb down to brake. With an avalanche behind
you, hold the sign with the distance to look back.

You can stop anywhere and stay as long as you like: stand, sit facing the valley or kneel facing the hill, and brake again to roll over. Hold jump
and let go to hop up and ride on, to the left or right if you steer that way, or just steer and slide off.

The radio has nine stations with three songs each: fast drums and bright bells, fiddles and boots, lazy beats, loud guitars, breakbeats, neon lights,
sunny bass, disco, and basses that shake snow off the roof. **All Lifts Open** plays them all, shuffled, and every run begins with another song. Open **Radio**
on the title or on the pause to see the whole dial and tap any song, or change it on the way: N is the next song, T the next station, and on a phone the radio
button at the top right brings up both. It can also play your own songs, straight from your device: nothing is uploaded, and you pick them again next time. Or
turn it to **Just the mountain** and hear only the wind and the board.

There is nothing to learn by heart. In the air the screen shows what each key does at that moment, and a light between them tells you
how the landing would go if you let go now. After a crash it says what went wrong. **Moves**, on the title and in the pause menu, acts out
all nineteen: how each is done, and what it is worth.

## Run it yourself

It needs a browser with WebGL 2, and any web server, because browsers do not load modules from `file://`:

```bash
node tools/serve.mjs
```

Then open http://localhost:8080. Useful extras in the address: `?level=night-shift`, `?seed=42` (the mountain of a free ride), `?cond=2` (0 to 2), `?q=low`, `?bot` to watch it ride by itself.

The rooms for riding together need a server, which is in `worker/`. To try them on your own computer:

```bash
npx wrangler dev
```

Then open http://localhost:8787 in two windows.

The website is this repository, page, rooms and all: Cloudflare puts every push to `main` online by itself. This does the same by hand:

```bash
npx wrangler deploy
```

## How it works

[ARCHITECTURE.md](ARCHITECTURE.md) explains how the parts fit together. Some places to start reading:

- `js/region.js` and `js/course.js` raise 16 km of mountains on the GPU, then carve the run into them at one metre per sample.
- `js/terrain.js` and `js/shading.js` are the snow: wind crust, sun glints, light bouncing blue into the shadows, and tracks that stay where you rode.
- `js/atmosphere.js` scatters light through the air once for the sky and once for the snow, so the two always agree. The sea of clouds and the
  northern lights live next door.
- `js/sdf.js`, `js/rider.js` and `js/pose.js` grow a rider out of distance fields, and move them without a single recorded animation.
- `js/physics.js` rides an edge the way a board does: lean over and the sidecut turns you, go flat and you slide.
- `js/snows.js` is a table of what flies off the board in each place, and `js/particles.js` throws it.
- `js/wire.js` packs a rider into 76 bytes ten times a second and plays them back on everybody else's mountain; `worker/` is the room in between.
- `js/audio.js` is the band and the mountain: drums, bass, pads, wind, edges and landings, all synthesised. The songs are in
  `js/song-*.js`, and `js/stations.js` is the dial.

The parts that need no graphics have tests:

```bash
node --test
```

## License

[MIT](LICENSE).
