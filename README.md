# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## CNP Dash (the `/game` route)

An endless, Geometry Dash–style runner written in plain JS + canvas. Cube sections (jump), ship sections (hold to fly) and UFO sections (tap to hover) are chained by portals, and the difficulty ramps up the further you get. A shared arcade high-score table keeps the top 10 (it needs the server in `backend/`).

- **Coins:** every coin is worth 10 points on top of the distance score. The HUD shows this run's coins and a lifetime total that persists between runs (`stats.js`). Coins are a reward for *risk*: about 6 per 100 units, and roughly 85% of them sit on small detours that are harder than the normal path. Every detour is verified by the tests to be completable. The detours are:
  - **spike gap** (cube, from ~1,700 units, stage 4): land in the gap between two spikes instead of jumping over both;
  - **lip pit** (cube, from ~180 units, stage 1): coins on the last and first bit of floor around a pit, so you must jump late and still land short;
  - **well** (cube, from ~330 units, stage 1): step off a low block, drop between two blocks and jump out again before the far wall;
  - **pillar trail** (ship / UFO): coins hugging the top of a floor pillar or the bottom of a ceiling one.

  A few easy coins on arcs guide the eye.
- **Revives:** coins buy a second chance. After a crash, if you can afford it, a "CONTINUE?" panel offers to bring you back where you died: the first revive of a run costs 100 coins, each next one 50 more, up to 250 (`REVIVE_BASE`, `REVIVE_STEP`, `REVIVE_MAX`, `reviveCost()` in `config.js`). You come back as a flickering ghost for 2 s (`GHOST_TIME`) that walls, spikes and pits can't hurt; the ghost only wears off once it is clear of everything. The score and the run go on, and coins found after the revive still count. The buttons are locked for ~1 s so a player still hammering jump can't buy one by accident (Enter revives, Esc ends the run, Space does nothing there).
- **Advanced stages:** from stage 3 a *mirror* portal reverses the run direction, from stage 4 a *flip* portal turns the world upside down, and from stage 5 both can stack (also inside ship / ufo sections). They only change how the world is drawn — the physics stays the same.
- **Stage 7+:** the road is only "built" a limited distance ahead of the player (13 units, shrinking by one per stage down to 8.5), so you see less of what is coming.

```
src/sections/DinoGame.jsx   React wrapper: layout, input, overlays   (+ DinoGame.css)
src/game/engine.js          canvas, main loop (fixed 120 Hz physics), state machine
src/game/sim.js             deterministic physics + collisions, no DOM
src/game/generator.js       infinite seeded level generator (patterns, portals, fly sections)
src/game/render.js          all drawing (the world's art comes from art.js; the plain neon shapes are the fallback)
src/game/art.js             loads the world's images from public/game (sky, ground, ceiling, land blocks, obstacles, coin)
src/game/spark.js           the player's Rive animation (public/game/spark.riv)
src/game/vehicle.js         Spark's ship and jetpack in the flying sections (public/game/spark-vehicles.riv)
src/game/portal.js          the Rive swirl of the portals (public/game/portal.riv)
src/game/booster.js         the Rive jump pad (public/game/booster.riv)
src/game/riveLoop.js        a looping Rive clip in its own canvas (portal and pad are these)
src/game/riveFile.js        loads those Rive files
src/game/sound.js           music and effects (public/game/audio)
src/game/config.js          physics constants and the difficulty / speed curves
src/game/leaderboard.js     high-score table: client of backend/ (a localStorage version is there too)
src/game/stats.js           lifetime stats (global coin counter, spending), same idea
src/game/storage.js         localStorage-or-memory helper shared by both
src/game/ui/                panels from the Figma file: title, pause, continue?, game over, new high score, scores
src/game/dev/bot.js         look-ahead bot used by the tests (never bundled)
```

- **UI:** the screens follow the Figma file `RRBWPjNEtUhkpogykBJL6o`, page "Nuevo ui" (Start Screen, Leaderboard, Hero 6 = the in-game HUD, Menu = pause, Enter Score). All panels are the same purple card with outlined pill buttons. The start screen and the pause menu each have one sound button that switches; both turn music and effects off and on (kept in `localStorage`, `cnp-dash-sound`). The HUD (score, stage bar, best, coins) is drawn on the canvas in `render.js` (`drawHud`); the panels are React in `src/game/ui/ArcadePanels.jsx`, styled in `DinoGame.css` with `calc(N * var(--u))` where N is the Figma px and `--u` is set from the stage width (`--u` = width / 1280), so everything scales together. Figma's "TikTok Sans" is the site's Horizon font (`--font-display`) and its Montserrat is `--font-body`. The icons and the logo live in `public/assets/game/`. The "continue?" and "game over" panels are not in the Figma file; they use the same card. Every panel shades the game and its HUD with its own overlay.
- **World art:** the sky, ground, ceiling, blocks, hazards and coins are drawn with the pictures in `art-src/game` (only the art, hitboxes are exactly the ones of the plain shapes). The originals are big (about 26 MB) and are not deployed: the game loads small WebP copies from `public/game` (about 0.9 MB), made by `node scripts/optimize-game-assets.cjs` (needs `npm i --no-save sharp`; run it again after replacing an original and keep the file names). New art goes in `art-src/game`, not in `public/game`. How each picture is used:
  - `Fondo` = the sky, a wide panorama drifting slowly (copies alternate mirrored so the join never shows), tinted a little by each stage's palette;
  - `Tile Grass_centro` and `Tile Grass_centro small` = the ground, taking turns along the road; `Tile Grass_Izquierda` / `Derecha` = its two ends wherever a pit starts or ends (each gets a fading strip of the middle so the join doesn't show);
  - `terrain-small-1` / `2` / `3` = low blocks (up to 1.5 units), whichever is closest in shape; `floor` = the very long low ones, its middle cut to length;
  - `pilar_tierra`, `pilar_tierra_2`, `terreno_1`, `terreno_2` = tall blocks: each sprite is cut in rows (grass cap, soil, rocky feet), the soil repeated and mirrored to reach any height and long blocks repeating their middle sideways (`SKINS` in `art.js`; blocks hanging from the ceiling are the same drawing turned over);
  - **blocks that touch side by side** (cave steps, staircases) are not drawn one sprite each but as one piece of land made from the ground strip: one body of soil with the stepped outline, grass along every step and rounded ends only where it ends or drops (`joinBlocks()` / `drawLand()` in `render.js`);
  - `techo` = the ceiling in ship / UFO sections, grass facing the player;
  - `Obstaculos/Objeto (1-4, 6)` = the hazards, one picture per spike group, upside down when it hangs from the ceiling; `Objeto (5)`, the gold star, = the coin. **Spikes that come together (a jump over 2 or 3) are one obstacle:** the same picture side by side under one glow (`groupSpikes()` in `render.js` groups spikes a cell apart on the same row; two spikes with a gap between them, like the split pair, stay separate). To use another picture as a hazard, change `OBSTACLE_FILES` in the script and `OBSTACLE_COUNT` in `art.js`;
  - `piso` is the earlier ground strip and is no longer used.

  Until the core images arrive (or if they fail) the renderer keeps drawing the old neon shapes, so nothing breaks.
- **Player:** Spark on a skateboard, `public/game/spark.riv` (artboard `Spark`), played by `spark.js` into a small canvas that the renderer stamps into the game. It loops the file's riding clip and plays its ollie on every jump, pad and UFO tap, timed to the jump's air time (it holds mid-air on longer falls). It drives the two clips itself instead of using `State Machine 1`, which blends most of the jump away and drops jumps that come close together; the clips have no names, so `spark.js` picks them by position (0 = ollie, 1 = riding). It leans with the flight (in the ship and UFO sections Spark changes to a vehicle, next point). The animation runs on the game's clock (pause freezes it). The hitbox did not change (`BODY` in `config.js`), so the figure is a bit bigger than what actually collides. While the file and the Rive runtime load (about 1 MB), or if they fail, `public/game/spark.webp` stands in: a still of the riding pose, framed like the canvas in `spark.js`. On the menu Spark hops to the left of the title card, and the preview shows a plain sky until the world art is in. To change the character, replace the `.riv` **and** the still; if names or proportions differ, adjust the constants at the top of `spark.js`.
- **Flying:** the hold-to-fly sections (mode `ship` in the code) use the jetpack, artboard `Spark_jetpack_estado 3`, and the tap-to-hop ones (mode `ufo`) the flying saucer, `Spark_Nave_estado 2`, both in `public/game/spark-vehicles.riv` and drawn by `vehicle.js`. These are driven by their `State Machine 1`: every press fires its trigger (the click clip, then back to the loop; a press during the clip, under a fifth of a second, doesn't restart it). Their small canvas has room around the artboard (`MARGIN`), as the saucer's click throws its flame well out of it. The saucer is drawn 1.2 times the skater's scale so the pilot can be made out (`VEHICLES` in `vehicle.js`); hitboxes are unchanged. In these sections the pillars, the cave walls and the player go **behind the floor and the ceiling**: the generator marks those blocks `fly`, and `drawWorld()` in `render.js` lays the floor's grass back over them from the walking line down (`GRASS_FADE`) and draws the ceiling after them. The almost flat floor pillars (under half a block, `FLAT_BLOCK`) are the exception: they go on top of that grass, or they could hardly be told from it, and the player still goes over them. Spikes, coins and portals stay in front. They bring their own flames, so there are no particle trails when flying. While the file loads, or if it fails, the skateboard is drawn instead. The original, `art-src/game/spark-vehicles.riv` (2.6 MB, also has a `Skateboard` artboard that isn't used), is repacked to about 400 KB by the same script as the portal.
- **Jump pads:** the launcher in `public/game/booster.riv` (artboard `Artboard 1`, its looping clip), drawn by `booster.js` a little wider than the pad's block; its original is `art-src/game/booster.riv` (190 KB, repacked to about 45 KB). The arrows over it are part of the art. The hitbox is unchanged.
- **Sound:** `sound.js`. `music.mp3` loops while a run is on: it starts over with each run, waits while paused, stops on a crash and goes on after a revive; the menu is quiet. `jump.mp3` plays on jumps, pads and saucer hops, `coin.mp3` on a coin (the next one cuts it off, so rows of coins don't pile up), `death.mp3` on a crash (each one's leading silence is skipped; volumes are at the top of `sound.js`). `music.mp3` and `coin.mp3` are 128 kbps MP3s of `art-src/game/music.wav` (25 MB) and `coin.wav`; they are made by hand, not by the assets script.
- **Portals:** every gate (cube, ship, UFO, mirror and flip) is the swirl in `public/game/portal.riv` (artboard `Portal animado`, its looping clip), drawn by `portal.js`; they all look the same. It sits halfway between the floor and the ceiling, or the top of the screen where there is none. A drawn beam, rings and icon stand in while the file loads. The original, `art-src/game/portal.riv` (8.6 MB), is repacked to about 1 MB by `scripts/optimize-game-assets.cjs`, which recompresses the two pictures inside and keeps the rest byte for byte.
- **Tuning difficulty:** `difficultyAt()` and `speedAt()` in `config.js` set how fast things ramp; the pattern unlocks (`minD`) and spacing live in `generator.js`. The stage where mirror / flip / road-building start is `MIRROR_FROM_STAGE`, `FLIP_FROM_STAGE`, `BOTH_FROM_STAGE` and `BUILD_FROM_STAGE` (0-based), and `lookAheadAt()` sets how far ahead the road is built. The jump feel is `CUBE_FEEL` (pads throw the cube `PAD_APEX` high whatever it is), and `COIN_POINTS` is what a coin is worth. The sizes of the cube detours (`SPLIT_GAP_BASE`, `LIP_*`, `WELL_SLACK` at the top of `generator.js`) are fitted to the jump: after changing `CUBE_FEEL` run the tests, `detourWindows` and `coinRoutes` tell you which detour stopped being fair.
- **Server leaderboard / coins:** `stats.js` has the same shape (`getTotalCoins()`, `addCoins(n)`, `spendCoins(n)` -> `{ ok, total }`; the server must be the one that decides whether a purchase goes through). The leaderboard is already on a server: `leaderboard.js` calls `/api/leaderboard`, which nginx (and `src/setupProxy.js` under `npm start`) forwards to `backend/`, see `backend/README.md`. Run `npm start` in `backend/` too, or the game says it could not reach the leaderboard. Coins are still in `localStorage`. The simulation is deterministic (seeded level + fixed 120 Hz step), so recording a run's `seed` and button presses would let a server replay and validate scores — that recording is not implemented yet.
- **Tests:** `npx react-scripts test --watchAll=false src/game`. The generator tests have a bot play the generated levels to prove they are beatable; run `FUZZ_SEEDS=200 FUZZ_DIST=5000` for a heavier pass.

## Available Scripts

In the project directory, you can run:

### `npm start`

Runs the app in the development mode.\
Open [http://localhost:3000](http://localhost:3000) to view it in your browser.

The page will reload when you make changes.\
You may also see any lint errors in the console.

### `npm test`

Launches the test runner in the interactive watch mode.\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### `npm run build`

Builds the app for production to the `build` folder.\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### `npm run eject`

**Note: this is a one-way operation. Once you `eject`, you can't go back!**

If you aren't satisfied with the build tool and configuration choices, you can `eject` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. All of the commands except `eject` will still work, but they will point to the copied scripts so you can tweak them. At this point you're on your own.

You don't have to ever use `eject`. The curated feature set is suitable for small and middle deployments, and you shouldn't feel obligated to use this feature. However we understand that this tool wouldn't be useful if you couldn't customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).

### Code Splitting

This section has moved here: [https://facebook.github.io/create-react-app/docs/code-splitting](https://facebook.github.io/create-react-app/docs/code-splitting)

### Analyzing the Bundle Size

This section has moved here: [https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size](https://facebook.github.io/create-react-app/docs/analyzing-the-bundle-size)

### Making a Progressive Web App

This section has moved here: [https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app](https://facebook.github.io/create-react-app/docs/making-a-progressive-web-app)

### Advanced Configuration

This section has moved here: [https://facebook.github.io/create-react-app/docs/advanced-configuration](https://facebook.github.io/create-react-app/docs/advanced-configuration)

### Deployment

This section has moved here: [https://facebook.github.io/create-react-app/docs/deployment](https://facebook.github.io/create-react-app/docs/deployment)

### `npm run build` fails to minify

This section has moved here: [https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify](https://facebook.github.io/create-react-app/docs/troubleshooting#npm-run-build-fails-to-minify)
