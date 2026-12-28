# Handoff, 28 December 2026

Coldsmoke is live at https://coldsmoke.n8builds.dev from `main` (9ed3e53). Read `ARCHITECTURE.md` first: it explains everything.
This branch only carries notes, pictures and helper scripts. **Do not merge it into `main`.**

## Rules of the house
- Raw WebGL2 and WebAudio. No engine, no libraries, no build step, no asset files: everything is made in code.
- **Every push to `main` goes online by itself** (Cloudflare runs `node --test`, then `wrangler deploy`, about 2 minutes). Work on a branch; push to `main` only what is finished and tested. No pull request is needed.
- **Never roll the site back to a version before 750083f.** That one added the storage for the run of the day (migration v2), and Cloudflare cannot take it back. Only go forward.
- Node 24. All tests: `node --test`. Browser flows: `node tools/flow.mjs ride|menus|endless|avalanche|lessons|levels|gear|card|"daily up"|"daily gone"` (menus takes about 8 minutes), `node tools/together.mjs …`.
- After adding or removing a file in `js/`: `node tools/preload.mjs`.
- The repository is public. No secrets, names or addresses in it.

## Live and finished
Ten levels, Endless, Avalanche, run of the day (typed names, daily board, ghost to chase), riding together up to 64 with voice, skis, wardrobe, radio.

## In progress: the loading screen
The owner asked: "i want a loading screen of us snowboarding or something better" instead of the still picture of a mountain. Three proposals were built; the owner saw the clip of the 3D one and said "i think this is solid". So that one is chosen. It is finished in two halves, both from `load-real` (b4fa05a), **not joined yet and not live**:

| branch | what it has | whole test suite |
|---|---|---|
| `load-scene` (9b9de7c) | the ride: a friend beside you, board and landings clean, starts in a carve, whiter powder, blue hour to morning with the percentage, a better flip book | 734 passed, 0 failed |
| `load-page` (94e13ee) | the loading: a coloured first picture in index.html (made by `tools/dawn.mjs`), no more long waits for the graphics card, a safety net when the live picture stands still, presses during loading no longer hit the title | 733 passed, 0 failed |

See `loading-strip.jpg` and `loading-clip.mp4` (made picture by picture from `load-scene`, not a recording of a real load).

Other branches: `load-poster` and `load-play` are the two proposals not chosen. In `load-play` you ride while it loads; that could be an extra later. `load-real` is contained in both halves.

### Next steps
1. **Join.** Branch from `load-page`, merge `load-scene`. Conflicts: ARCHITECTURE.md, js/game.js, js/opening-scene.js, js/opening-worker.js, js/opening.js, js/ui.css, tests/opening.test.mjs. Take the ride, cameras, friend and flip book from `load-scene`; take the start, waiting, safety net, fade and first picture from `load-page`. Both changed `soon()` (the wait for the first rider) in different ways: `load-page` wants nobody to wait. After joining, make the drawing again with `node tools/dawn.mjs`, because the film now begins at another moment, and run `node tools/preload.mjs`.
2. **Loading time.** Machine without a graphics card, noisy numbers: main 14.6 to 21.3 s, `load-page` 19.8 to 22.8 s, `load-scene` 2 to 4 s over `load-real`. Aim: well under a second over main. `load-page` has the page blocked for 4 to 6 s instead of 14 to 20, and the longest standstill on screen was 0.27 s, down from 6.9 s.
3. **Known open points.**
   - With compositing on software GL (the nearest thing to a real card there) `load-page` took 28.5 s against 11.5 s for main. The last commit (slower tick, no falling snow there) was made because of this; single runs then gave 12.4 to 14.4 s against 9.6 s. Not settled.
   - The mountains in the first drawing looked blotchy beside the real ones. Repaired, look again after joining.
   - Phone turned during loading, hidden tab: the last check was cut off. A lost graphics context and freeing at the title were right.
   - Riders go pale for a few frames inside a cloud of powder (about 5 s and 11.9 s in the clip); the flip book's plume sometimes ends in a round glow; on upright phones the friend is in only half the pictures of two takes.
   - WebKit: 12 of 12 loads fine with `load-page`. Firefox not tried since `load-real`.
4. **Review**, with fresh eyes: look, and hostile cases (no worker, no OffscreenCanvas, no storage, no WebGL, reduced motion, slow files, second loading).
5. **Test and release.** Whole suite, flows ride, card and menus, real loads at 1280x720, 390x844 and 844x390, then `main`. Afterwards look at the live site, and ask the owner to try it on a real computer and phone: **nothing here has ever run on a real graphics card.** If it still freezes, tell the owner before it goes live.

`judge-eye.json` and `judge-engine.json` are the two verdicts on the three proposals (on `load-real`, before the repairs).

## Waiting for the owner
- **`OWNER_KEY`** is needed to take a bad name off the daily board: Cloudflare dashboard, Worker `coldsmoke`, Settings, Variables and Secrets, add a secret `OWNER_KEY` with a long random password. Never in chat or in the repository. Then `OWNER_KEY=… node tools/board.mjs list`, `hush <id>` or `off <id>`. Until then only `BOARD_OFF` (the whole board) works.
- **Cloudflare numbers.** Which plan, and what 25 and 26 December really cost, before the daily limit is raised for 50 players. Estimate: 50 people riding together use up the present daily limit in about half an hour.
- **Radio:** the owner wants a "different radio". Ask whether that means other music or more stations.
- Voice was never tried with real microphones.

## Later
More game modes. An offline demo (not a priority). New pictures for the README. The mountain sim is a separate project in another thread, not part of this.

## Helper scripts in `tools/`
Written for one machine: replace `SCRATCH` by a folder of your own and look before running. `suite.sh <root>` all tests four at a time; `slot.sh` keeps to two browsers at once; `run.mjs`, `cast.mjs`, `delay.mjs`, `scen.mjs` measure a loading (time, what reaches the screen, late files, hidden tab and so on); `wk*.mjs`, `ff-run.mjs` drive WebKit and Firefox; `same.sh` compares the live site with main; `room.mjs 2`, `voice.mjs` are small checks of the live rooms. Never load-test the live site.
