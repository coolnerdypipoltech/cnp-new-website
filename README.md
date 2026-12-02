# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## CNP Dash (the `/game` route)

An endless, Geometry Dash–style runner written in plain JS + canvas. Cube sections (jump), ship sections (hold to fly) and UFO sections (tap to hover) are chained by portals, and the difficulty ramps up the further you get. A local arcade high-score table keeps the top 10.

```
src/sections/DinoGame.jsx   React wrapper: layout, input, overlays   (+ DinoGame.css)
src/game/engine.js          canvas, main loop (fixed 120 Hz physics), state machine
src/game/sim.js             deterministic physics + collisions, no DOM
src/game/generator.js       infinite seeded level generator (patterns, portals, fly sections)
src/game/render.js          all drawing — simple shapes, swap for sprites later
src/game/config.js          physics constants and the difficulty / speed curves
src/game/leaderboard.js     score storage (localStorage today, swappable)
src/game/ui/                arcade panels: title, pause, game over, name entry, scores
src/game/dev/bot.js         look-ahead bot used by the tests (never bundled)
```

- **Tuning difficulty:** `difficultyAt()` and `speedAt()` in `config.js` set how fast things ramp; the pattern unlocks (`minD`) and spacing live in `generator.js`.
- **Server leaderboard:** `leaderboard.js` exposes `getTop()`, `qualifies(score)` and `submit(name, score)`. Write a fetch-based version with the same three methods and change the default export — the UI does not need to change. The simulation is deterministic (seeded level + fixed 120 Hz step), so recording a run's `seed` and button presses would let a server replay and validate scores — that recording is not implemented yet.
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
