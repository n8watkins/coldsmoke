# Coldsmoke

A snowboarding game in plain JavaScript, WebGL 2 and Web Audio. There is no engine, no library, no build step and no asset file:
the mountains, trees, rider, snow, music and every sound are made in code while the page loads.

*Cold smoke* is what riders call snow so dry that it hangs in the air behind you.

![The rider at the gate, above a sea of clouds](docs/title.jpg)

## The run

3.4 km from a summit above the clouds to a village in the valley. It starts with a drop: two seconds after the gate you are in the air
off the summit cornice. Then a gully to carve from wall to wall, a boulder field, a couloir between rock walls, a forest to thread,
a terrain park with kickers and rails, a jump over a crevasse, and the ride home. It takes a little over two minutes.

Spin, flip, grab and slide rails to build a combo. Ride through gates and pass close to trees to stretch it. Land it to bank the points;
crash and they are gone.
Every seed is a different mountain with its own name, and each can be ridden at first light, on a bluebird day or under the northern lights.
There are medals to win and four outfits to win them in, and the biggest jump of every run is played back at the end.

![Powder hanging in the trees](docs/glades.jpg)

## Controls

| | Keyboard | Gamepad |
| --- | --- | --- |
| Steer; in the air, spin and flip | Arrow keys or WASD | Left stick |
| Jump: hold to crouch, let go to pop | Space | A |
| Grab: indy, melon, mute, tail | Z X C V or J K L I | X RB B Y |
| Boost | Shift | RT |
| Camera, reset, pause | Q, R, Esc | LB, Back, Start |
| How to do every move | H | |
| Sound on or off | M | |

On a phone, steer with the left thumb and jump, grab and boost with the right.

There is nothing to learn by heart. In the air the screen shows what each key does at that moment, and a light between them tells you
how the landing would go if you let go now. After a crash it says what went wrong. **Moves**, on the title and in the pause menu, acts out
all sixteen: how each is done, and what it is worth.

## Run it yourself

It needs a browser with WebGL 2, and any web server, because browsers do not load modules from `file://`:

```bash
node tools/serve.mjs
```

Then open http://localhost:8080. Useful extras in the address: `?seed=42`, `?cond=2` (0 to 2), `?q=low`, `?bot` to watch it ride by itself.

## How it works

[ARCHITECTURE.md](ARCHITECTURE.md) explains how the parts fit together. Some places to start reading:

- `js/region.js` and `js/course.js` raise 16 km of mountains on the GPU, then carve the run into them at one metre per sample.
- `js/terrain.js` and `js/shading.js` are the snow: wind crust, sun glints, light bouncing blue into the shadows, and tracks that stay where you rode.
- `js/atmosphere.js` scatters light through the air once for the sky and once for the snow, so the two always agree. The sea of clouds and the
  northern lights live next door.
- `js/sdf.js`, `js/rider.js` and `js/pose.js` grow a rider out of distance fields, and move them without a single recorded animation.
- `js/physics.js` rides an edge the way a board does: lean over and the sidecut turns you, go flat and you slide.
- `js/audio.js` is the band and the mountain: drums, bass, pads, wind, edges and landings, all synthesised.

The parts that need no graphics have tests:

```bash
node --test
```
