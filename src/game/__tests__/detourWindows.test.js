import { DT, speedAt } from "../config";
import { World } from "../generator";
import { createState, step } from "../sim";

/**
 * How hard is a detour, in time? For every first button press (one per physics
 * tick) we try a few ways of holding the button and count the take-off ticks
 * that still end alive (and, for the detour, with all of the group's coins).
 * One tick is 8.3 ms. A bot that decides every 50 ms needs >= 6 ticks; a detour
 * is only worth a coin if it is clearly narrower than the normal route.
 *
 * Each group is cut out of the level and put on its own flat floor, so the
 * neighbouring patterns can't interfere. Wells need two separate presses and
 * are covered by coinRoutes.test.js instead.
 */
const HOLDS = [1, 3, 8, 30, 70];

function isolate(world, coins, kind) {
  const sub = new World(1);
  sub.cursor = Infinity;
  const cx = coins[0].x + coins[0].w / 2;
  const objs = [];
  let id = 1;
  const add = (o) => objs.push({ ...o, id: id++ });
  // the world assumes no object is wider than MAX_OBJ_W: lay the floor in chunks
  const floor = (x0, x1) => {
    for (let x = x0; x < x1; x += 12) add({ t: "floor", x, y: -20, w: Math.min(12, x1 - x), h: 20 });
  };
  if (kind === "lip") {
    const P = cx + 0.3; // the first coin is 0.3 before the pit
    const far = coins[1].x + coins[1].w / 2;
    floor(cx - 30, P);
    floor(far - 0.3, far + 60);
  } else {
    floor(cx - 30, cx + 50);
    for (const o of world.objects) {
      if (o.t === "spike" && Math.abs(o.x + 0.5 - cx) < 2.5) add(o);
    }
  }
  for (const c of coins) add(c);
  objs.sort((a, b) => a.x - b.x);
  sub.objects = objs;
  return { sub, cx, ids: coins.map((c) => objs.find((o) => o.x === c.x && o.y === c.y).id) };
}

function windowTicks(sub, cx, ids) {
  const start = cx - 14;
  const normal = [];
  const detour = [];
  for (let k = 0; k < 280; k++) {
    let alive = false;
    let got = false;
    for (const m of HOLDS) {
      const s = createState();
      s.x = start;
      s.px = start;
      s.speed = speedAt(start);
      for (let t = 0; t < 1200 && !s.dead && s.x < cx + 10; t++) step(s, sub, t >= k && t < k + m);
      if (s.dead) continue;
      alive = true;
      if (ids.every((id) => s.recent.includes(id))) got = true;
    }
    if (alive) normal.push(k);
    if (got) detour.push(k);
  }
  const longest = (ks) => {
    let best = 0;
    let run = 0;
    let prev = -9;
    for (const k of ks) {
      run = k === prev + 1 ? run + 1 : 1;
      prev = k;
      best = Math.max(best, run);
    }
    return best;
  };
  return { normal: longest(normal), detour: longest(detour) };
}

describe("detour windows (measured with the real simulation)", () => {
  const levels = [1, 2, 3, 4, 5, 6].map((seed) => {
    const w = new World(seed);
    w.ensure(3200);
    return w;
  });

  const sample = (kind, max) => {
    const out = [];
    for (const w of levels) {
      const groups = new Map();
      for (const o of w.objects) {
        if (o.t === "coin" && o.kind === kind && o.x < 3000) {
          groups.set(o.group, [...(groups.get(o.group) || []), o]);
        }
      }
      for (const coins of groups.values()) out.push({ w, coins });
    }
    // spread the sample over the whole distance
    out.sort((a, b) => a.coins[0].x - b.coins[0].x);
    const step_ = Math.max(1, Math.floor(out.length / max));
    return out.filter((_, i) => i % step_ === 0).slice(0, max);
  };

  test.each([["lip", 8], ["split", 4]])(
    "%s: wide enough for a 50 ms player, narrow next to the normal route",
    (kind, n) => {
      const groups = sample(kind, n);
      expect(groups.length).toBeGreaterThanOrEqual(n - 1);
      for (const { w, coins } of groups) {
        const { sub, cx, ids } = isolate(w, coins, kind);
        const { normal, detour } = windowTicks(sub, cx, ids);
        const where = `${kind} at x=${cx.toFixed(0)} (v=${speedAt(cx).toFixed(1)})`;
        // at least 6 ticks = 50 ms, so every decision grid of the bot hits it...
        expect([where, detour >= 6]).toEqual([where, true]);
        // ...but no wider than ~120 ms, or it is not a risk any more
        expect([where, detour * DT <= 0.12]).toEqual([where, true]);
        // and clearly narrower than the usual way through
        expect([where, normal >= detour * 1.8]).toEqual([where, true]);
      }
    },
    240000,
  );
});
