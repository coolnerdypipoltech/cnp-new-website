import { CEIL_Y, MAX_OBJ_W, difficultyAt, speedAt } from "../config";
import { runBot } from "../dev/bot";
import { World } from "../generator";

const snapshot = (w) =>
  JSON.stringify(w.objects.map((o) => [o.t, o.x, o.y, o.w, o.h, o.dir, o.mode]));

describe("level generator", () => {
  test("same seed -> same level, different seed -> different level", () => {
    const a = new World(42);
    const b = new World(42);
    const c = new World(43);
    a.ensure(1500);
    b.ensure(1500);
    c.ensure(1500);
    expect(snapshot(a)).toBe(snapshot(b));
    expect(snapshot(a)).not.toBe(snapshot(c));
  });

  test("objects are sorted by x and never wider than MAX_OBJ_W", () => {
    const w = new World(7);
    w.ensure(3000);
    for (let i = 1; i < w.objects.length; i++) {
      expect(w.objects[i].x).toBeGreaterThanOrEqual(w.objects[i - 1].x);
    }
    expect(Math.max(...w.objects.map((o) => o.w))).toBeLessThanOrEqual(
      MAX_OBJ_W,
    );
  });

  test("ensure() always leaves floor (or a pit) ahead and never regenerates", () => {
    const w = new World(9);
    w.ensure(500);
    const count = w.objects.length;
    w.ensure(400);
    expect(w.objects.length).toBe(count);
    expect(w.cursor).toBeGreaterThanOrEqual(500);
  });

  test("floor chunks never overlap each other", () => {
    const w = new World(11);
    w.ensure(3000);
    const floors = w.objects.filter((o) => o.t === "floor");
    for (let i = 1; i < floors.length; i++) {
      expect(floors[i].x).toBeGreaterThanOrEqual(
        floors[i - 1].x + floors[i - 1].w - 1e-9,
      );
    }
  });

  test("the first screens are gentle: no pits, pads or flying", () => {
    const w = new World(5);
    w.ensure(300);
    const early = w.objects.filter((o) => o.x < 120);
    expect(early.some((o) => o.t === "pad" || o.t === "portal")).toBe(false);
    const floors = early.filter((o) => o.t === "floor");
    for (let i = 1; i < floors.length; i++) {
      expect(floors[i].x).toBeCloseTo(floors[i - 1].x + floors[i - 1].w, 6);
    }
  });

  test("flying sections start with a portal and always return to cube", () => {
    const w = new World(3);
    w.ensure(4000);
    const portals = w.objects.filter((o) => o.t === "portal");
    expect(portals.length).toBeGreaterThan(2);
    expect(portals[0].mode).toBe("ship"); // first flight is the easy one
    // sections are generated whole, so the last portal is always the way out
    expect(portals[portals.length - 1].mode).toBe("cube");
    // and no two portals ask for the same mode in a row
    for (let i = 1; i < portals.length; i++) {
      expect(portals[i].mode).not.toBe(portals[i - 1].mode);
    }
  });

  test("flying hazards stay inside the ceiling", () => {
    const w = new World(21);
    w.ensure(4000);
    for (const o of w.objects) {
      if (o.t === "spike") expect(o.y + o.h).toBeLessThanOrEqual(CEIL_Y + 1e-9);
    }
  });

  test("harder patterns unlock as the run goes on", () => {
    const w = new World(8);
    w.ensure(5000);
    expect(w.stats.single).toBeGreaterThan(0);
    for (const name of ["pit", "stones", "rhythm", "padWall", "gapStone"]) {
      expect(w.stats[name] || 0).toBeGreaterThan(0);
    }
    // nothing late-game appears in the first minute
    const early = new World(8);
    early.ensure(150);
    for (const name of ["gapStone", "doublePit", "rhythm", "padWall"]) {
      expect(early.stats[name] || 0).toBe(0);
    }
  });

  test("difficulty and speed only ever go up", () => {
    let d = -1;
    let v = -1;
    for (let x = 0; x < 8000; x += 50) {
      expect(difficultyAt(x)).toBeGreaterThanOrEqual(d);
      expect(speedAt(x)).toBeGreaterThanOrEqual(v);
      d = difficultyAt(x);
      v = speedAt(x);
    }
    expect(speedAt(0)).toBeCloseTo(9, 5);
    expect(speedAt(1e6)).toBeLessThan(17);
  });

  test("pruning old objects keeps everything near the player", () => {
    const w = new World(2);
    w.ensure(2000);
    const keep = w.objects.filter((o) => o.x + o.w >= 1000).length;
    w.prune(1000);
    const left = w.objects.filter((o) => o.x + o.w >= 1000).length;
    expect(left).toBe(keep);
    expect(w.objects.length).toBeLessThan(keep + 80);
  });
});

/**
 * The important one: a bot that only decides every 50 ms (and so needs timing
 * windows at least that wide) must be able to finish long runs of every level.
 * Set FUZZ_SEEDS=200 to hammer more seeds.
 */
describe("generated levels are beatable", () => {
  const seeds = Array.from(
    { length: Number(process.env.FUZZ_SEEDS) || 12 },
    (_, i) => i + 1,
  );
  const reach = Number(process.env.FUZZ_DIST) || 3500;

  test.each(seeds)(
    "seed %i can be played to %i units",
    (seed) => {
      const w = new World(seed);
      const r = runBot(w, { maxX: reach, phase: seed % 6 });
      if (!r.alive) {
        throw new Error(
          `bot died at x=${r.x.toFixed(1)} (${r.reason}) in ${r.mode} mode`,
        );
      }
      expect(r.alive).toBe(true);
    },
    120000,
  );
});
