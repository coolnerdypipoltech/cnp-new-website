# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## CNP Dash (the `/game` route)

An endless, Geometry Dash–style runner written in plain JS + canvas. Cube sections (jump), ship sections (hold to fly) and UFO sections (tap to hover) are chained by portals, and the difficulty ramps up the further you get. A local arcade high-score table keeps the top 10.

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
src/game/art.js             loads the world's images from public/game/web (sky, ground slab, hazards, coin, islands)
src/game/config.js          physics constants and the difficulty / speed curves
src/game/leaderboard.js     score storage (localStorage today, swappable)
src/game/stats.js           lifetime stats (global coin counter, spending), same idea
src/game/storage.js         localStorage-or-memory helper shared by both
src/game/ui/                panels from the Figma file: title, pause, continue?, game over, new high score, scores
src/game/dev/bot.js         look-ahead bot used by the tests (never bundled)
```

- **UI:** the screens follow the Figma file (`PN3kGQzqrLis6LeUgL0I5W`: iNICIO, Leaderboard, UI Game, Pause, New HighScore). The HUD (score, stage bar, best, coins) is drawn on the canvas in `render.js` (`drawHud`); the panels are React in `src/game/ui/ArcadePanels.jsx`, styled in `DinoGame.css` with `calc(N * var(--u))` where N is the Figma px and `--u` is set from the stage width (`--u` = width / 1280), so everything scales together. Figma's "TikTok Sans" is the site's Horizon font (`--font-display`) and its Montserrat is `--font-body`. The icons live in `public/assets/game/`, the logo is `public/assets/logo/CNP_Brand.png`. The "continue?" and "game over" panels are not in the Figma file; they reuse the New HighScore card. The scene is dimmed by the canvas (`engine.setDim`) rather than a DOM layer, so the HUD stays bright above the panels like in the design.
- **World art:** the sky, ground, blocks, hazards and coins are drawn with the pictures in `public/game` (the player cube is untouched). Only art changes, hitboxes are exactly the old ones. The originals are big (67 MB), so the game loads small WebP copies from `public/game/web` (about 1.3 MB), made by `node scripts/optimize-game-assets.cjs` (needs `npm i --no-save sharp`; run it again after replacing an original, and keep the filenames listed in that script). How each asset is used: `Back_Grass` = the sky and hills, drifting slowly (copies alternate mirrored so the join never shows) and tinted by each stage's palette; the grass slab (`Tile_grass`, `Tile_grass 2/3`) = the ground, a tiling middle with a left and right end where a pit begins or ends, and the same slab upside down as the ceiling; blocks = a pink body with a grass cap cut from the slab (kept as plain rectangles so the landing surface is flat and honest); the 12 toys = the hazards (one per spike, picked from its position, same hitbox as the old spike, upside down when it hangs from the ceiling); the CD (`Disco holográfico`) = the coin; the grass islands = hazy decoration far behind the road, never solid. Until the core images arrive (or if they fail) the renderer keeps drawing the old shapes, so nothing breaks. To use another picture as a hazard, change `PROP_SLUGS` in `art.js` and the `PROPS` list in the script.
- **Tuning difficulty:** `difficultyAt()` and `speedAt()` in `config.js` set how fast things ramp; the pattern unlocks (`minD`) and spacing live in `generator.js`. The stage where mirror / flip / road-building start is `MIRROR_FROM_STAGE`, `FLIP_FROM_STAGE`, `BOTH_FROM_STAGE` and `BUILD_FROM_STAGE` (0-based), and `lookAheadAt()` sets how far ahead the road is built. The jump feel is `CUBE_FEEL` (pads throw the cube `PAD_APEX` high whatever it is), and `COIN_POINTS` is what a coin is worth. The sizes of the cube detours (`SPLIT_GAP_BASE`, `LIP_*`, `WELL_SLACK` at the top of `generator.js`) are fitted to the jump: after changing `CUBE_FEEL` run the tests, `detourWindows` and `coinRoutes` tell you which detour stopped being fair.
- **Server leaderboard / coins:** `stats.js` has the same shape (`getTotalCoins()`, `addCoins(n)`, `spendCoins(n)` -> `{ ok, total }`; the server must be the one that decides whether a purchase goes through). `leaderboard.js` exposes `getTop()`, `qualifies(score)` and `submit(name, score)`. Write a fetch-based version with the same three methods and change the default export — the UI does not need to change. The simulation is deterministic (seeded level + fixed 120 Hz step), so recording a run's `seed` and button presses would let a server replay and validate scores — that recording is not implemented yet.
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
