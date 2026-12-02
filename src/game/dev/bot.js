/**
 * Look-ahead bot used by the tests to prove generated levels are beatable.
 *
 * It decides the button state only every `interval` physics ticks (6 ticks =
 * 50 ms by default) and does a depth-first search over the real simulation.
 * Because its inputs are that coarse, "the bot survives" also means the
 * timing windows in the level are at least ~50 ms wide — not just
 * theoretically open for one frame.
 *
 * Not imported by the game itself, so it never ships in the bundle.
 */

import { DT, START_X } from "../config.js";
import { cloneState, createState, step } from "../sim.js";

function roll(s, world, action, interval) {
  for (let k = 0; k < interval && !s.dead; k++) {
    // ufo hops on the press edge: tap on the first tick, release for the rest
    const held = s.mode === "ufo" ? action && k === 0 : action;
    step(s, world, held);
  }
}

// `eager` flips the cube's preference: jump as soon as possible instead of as
// late as possible. Chained hops (stones, rhythm) are found much faster that way.
function actionsFor(s, prev, eager) {
  if (s.mode === "cube") {
    // while rising the button does nothing; once falling it can pre-arm a re-jump
    if (!s.grounded && s.vy > 0) return [false];
    return eager ? [true, false] : [false, true];
  }
  if (s.mode === "ship") return prev ? [true, false] : [false, true];
  return [false, true];
}

function search(s, world, depth, maxDepth, interval, prev, budget, eager) {
  if (depth === maxDepth) return depth;
  let best = depth;
  for (const a of actionsFor(s, prev, eager)) {
    if (budget.n <= 0) break;
    budget.n--;
    const c = cloneState(s);
    roll(c, world, a, interval);
    if (c.dead) continue;
    const r = search(c, world, depth + 1, maxDepth, interval, a, budget, eager);
    if (r > best) best = r;
    if (best === maxDepth) return best;
  }
  return best;
}

export function plan(s, world, maxDepth, interval, prev, nodes) {
  let bestAction = false;
  let bestDepth = -1;
  for (const eager of [false, true]) {
    const budget = { n: nodes };
    for (const a of actionsFor(s, prev, eager)) {
      const c = cloneState(s);
      roll(c, world, a, interval);
      if (c.dead) continue;
      const r = search(c, world, 1, maxDepth, interval, a, budget, eager);
      if (r > bestDepth) {
        bestDepth = r;
        bestAction = a;
      }
      if (r === maxDepth) return bestAction;
    }
  }
  return bestAction;
}

/**
 * Play `world` with the bot until it dies or reaches `maxX`.
 * `phase` offsets the decision grid (in ticks) so different runs sample
 * different timings.
 */
export function runBot(
  world,
  { maxX = 2000, interval = 6, horizon = 1.8, nodes = 20000, phase = 0 } = {},
) {
  const s = createState();
  const maxDepth = Math.ceil(horizon / (interval * DT));
  world.ensure(START_X + 80);
  for (let i = 0; i < phase; i++) step(s, world, false);

  let prev = false;
  while (!s.dead && s.x < maxX) {
    world.ensure(s.x + 80);
    const a = plan(s, world, maxDepth, interval, prev, nodes);
    roll(s, world, a, interval);
    prev = a;
    if (world.objects.length > 3000) world.prune(s.x - 40);
  }
  return {
    alive: !s.dead,
    x: s.x,
    reason: s.reason,
    mode: s.mode,
    y: s.y,
  };
}
