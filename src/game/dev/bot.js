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

// `eager` flips the preference: the cube jumps as soon as possible instead of as
// late as possible (chained hops like stones and rhythm are found much faster
// that way) and the ship changes direction instead of keeping its course (it
// finds long dives after a stretch of open sky faster).
function actionsFor(s, prev, eager) {
  if (s.mode === "cube") {
    // while rising the button does nothing; once falling it can pre-arm a re-jump
    if (!s.grounded && s.vy > 0) return [false];
    return eager ? [true, false] : [false, true];
  }
  if (s.mode === "ship") return prev !== eager ? [true, false] : [false, true];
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
  { maxX = 2000, interval = 6, horizon = 1.8, nodes = 20000, phase = 0, hook = null } = {},
) {
  const s = createState();
  const maxDepth = Math.ceil(horizon / (interval * DT));
  world.ensure(START_X + 80);
  for (let i = 0; i < phase; i++) step(s, world, false);

  let prev = false;
  while (!s.dead && s.x < maxX) {
    world.ensure(s.x + 80);
    if (hook) hook(s, world);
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

/**
 * Can the player, starting from state `s0`, pick up ALL of `coins` and still
 * be alive `after` seconds later? (A coin on a dead-end detour does not
 * count.) Breadth-first over the real simulation, `interval` ticks per
 * decision. All paths are at the same x after the same number of ticks, so
 * states are de-duplicated by (height, speed, grounded, coins taken). When a
 * layer is still too big (flying), the states closest to the next coin win.
 */
export function canCollect(
  s0,
  world,
  coins,
  { interval = 6, within = null, after = 0.9, cap = 6000 } = {},
) {
  const ids = coins.map((c) => c.id);
  // by default look far enough ahead to reach the last coin, plus a margin
  const lastX = Math.max(...coins.map((c) => c.x + c.w));
  if (within === null) within = (lastX - s0.x) / Math.max(1, s0.speed) + 0.35;
  const ys = coins.map((c) => c.y + c.h / 2);
  const step_ = interval * DT;
  const maxDepth = Math.ceil((within + after) / step_);
  const surv = Math.ceil(after / step_);
  const full = (1 << ids.length) - 1;
  const maskOf = (s) => {
    let m = 0;
    for (let i = 0; i < ids.length; i++) if (s.recent.includes(ids[i])) m |= 1 << i;
    return m;
  };
  const fly = s0.mode !== "cube";
  const yStep = fly ? 0.08 : 0.03;
  const vStep = fly ? 0.6 : 0.3;
  const keyOf = (s, m) =>
    `${Math.round(s.y / yStep)}|${Math.round(s.vy / vStep)}|${s.grounded ? 1 : 0}|${s.coyote > 0 ? 1 : 0}|${s.buf > 0 ? 1 : 0}|${s.prevHeld ? 1 : 0}|${s.mode}|${m}`;
  // distance (in height) to the next coin that is still to be taken
  const want = (e) => {
    const m = maskOf(e.s);
    for (let i = 0; i < ids.length; i++) if (!(m & (1 << i))) return Math.abs(e.s.y - ys[i]);
    return 0;
  };

  let layer = new Map([["start", { s: cloneState(s0), prev: false, goalAt: -1 }]]);
  for (let depth = 0; depth < maxDepth && layer.size; depth++) {
    const next = new Map();
    for (const { s, prev, goalAt } of layer.values()) {
      for (const a of actionsFor(s, prev, false)) {
        const c = cloneState(s);
        roll(c, world, a, interval);
        if (c.dead) continue;
        const m = maskOf(c);
        let g = goalAt;
        if (g < 0 && m === full) g = depth + 1;
        if (g >= 0 && depth + 1 - g >= surv) return true;
        const k = keyOf(c, m);
        if (!next.has(k)) next.set(k, { s: c, prev: a, goalAt: g });
      }
    }
    layer = next;
    if (layer.size > cap) {
      const kept = [...layer.entries()]
        .map((e) => [e, e[1].goalAt >= 0 ? 0 : want(e[1])])
        .sort((p, q) => p[1] - q[1])
        .slice(0, cap)
        .map((p) => p[0]);
      layer = new Map(kept);
    }
  }
  return false;
}
