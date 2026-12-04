import { START_X } from "../config";
import { canCollect, runBot } from "../dev/bot";
import { World } from "../generator";

/**
 * Every "risk" coin group is a promise: there IS a way to take all of it and
 * still be alive afterwards. This plays the normal route with the look-ahead
 * bot and, ~1.3 s before each detour, searches every possible input sequence
 * (one decision per 50 ms) for one that takes the whole group.
 */
describe("coin detours can be completed", () => {
  const seeds = [1, 2, 3];
  const maxX = 2600;

  test.each(seeds)(
    "seed %i: every risky group is collectable and survivable",
    (seed) => {
      const world = new World(seed);
      world.ensure(maxX + 120);
      const groups = new Map();
      for (const o of world.objects) {
        if (o.t === "coin" && o.risk && o.x < maxX) {
          groups.set(o.group, [...(groups.get(o.group) || []), o]);
        }
      }
      const pending = [...groups.values()]
        .map((coins) => ({ coins, x: Math.min(...coins.map((c) => c.x)), done: false }))
        .sort((a, b) => a.x - b.x);
      expect(pending.length).toBeGreaterThan(8);

      const failed = [];
      let tested = 0;
      runBot(world, {
        maxX,
        phase: seed % 6,
        hook: (s, w) => {
          for (const p of pending) {
            if (p.done || Math.abs(p.x - (s.x + 1.3 * s.speed)) > 2) continue;
            p.done = true;
            tested++;
            if (!canCollect(s, w, p.coins, { interval: 6 })) {
              failed.push(`${p.coins[0].kind} at x=${p.x.toFixed(1)} (player x=${s.x.toFixed(1)}, ${s.mode})`);
            }
          }
        },
      });
      expect(tested).toBeGreaterThan(pending.length * 0.8);
      if (failed.length) throw new Error(`unreachable detours:\n${failed.join("\n")}`);
    },
    240000,
  );

  test("a start at the very beginning is not special", () => {
    expect(START_X).toBe(0);
  });
});
