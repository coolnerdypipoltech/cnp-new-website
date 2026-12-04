import {
  CEIL_Y,
  FLIP_FROM_STAGE,
  MAX_OBJ_W,
  MIRROR_FROM_STAGE,
  STAGE_LEN,
  difficultyAt,
  speedAt,
} from "../config";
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
    // (mirror / flip portals change the view, not the vehicle: tested below)
    const portals = w.objects.filter((o) => o.t === "portal" && o.mode);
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

describe("view portals (mirror / flip)", () => {
  const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
  const levels = SEEDS.map((seed) => {
    const w = new World(seed);
    w.ensure(9000);
    return w;
  });
  const viewPortals = (w) =>
    w.objects.filter((o) => o.t === "portal" && o.mode === undefined);

  test("none in the first stages, mirror from stage 3, flip from stage 4", () => {
    let mirrors = 0;
    let flips = 0;
    for (const w of levels) {
      for (const p of viewPortals(w)) {
        if (p.mirror !== undefined) {
          mirrors++;
          expect(p.x).toBeGreaterThanOrEqual(MIRROR_FROM_STAGE * STAGE_LEN);
        }
        if (p.flip !== undefined) {
          flips++;
          expect(p.x).toBeGreaterThanOrEqual(FLIP_FROM_STAGE * STAGE_LEN);
        }
      }
    }
    expect(mirrors).toBeGreaterThan(5);
    expect(flips).toBeGreaterThan(5);
  });

  test("every change is real (on, then off) and each view ends up reset", () => {
    for (const w of levels) {
      const state = { mirror: false, flip: false };
      for (const p of viewPortals(w)) {
        for (const key of ["mirror", "flip"]) {
          if (p[key] === undefined) continue;
          expect(p[key]).not.toBe(state[key]);
          state[key] = p[key];
        }
      }
    }
  });

  test("they can stack with each other and with ship / ufo sections", () => {
    let both = false;
    let flyingFlipped = false;
    for (const w of levels) {
      const ps = w.objects.filter((o) => o.t === "portal");
      const state = { mirror: false, flip: false, mode: "cube" };
      for (const p of ps) {
        if (p.mirror !== undefined) state.mirror = p.mirror;
        if (p.flip !== undefined) state.flip = p.flip;
        if (p.mode) state.mode = p.mode;
        if (state.mirror && state.flip) both = true;
        if ((state.mirror || state.flip) && state.mode !== "cube") flyingFlipped = true;
      }
    }
    expect(both).toBe(true);
    expect(flyingFlipped).toBe(true);
  });

  test("always a clear runway on both sides of the portal", () => {
    const isHazard = (o) =>
      o.t === "spike" || o.t === "pad" || (o.t === "block" && o.y > -1);
    const out = [];
    for (const w of levels) {
      for (const p of viewPortals(w)) {
        for (const h of w.near(p.x - 8, p.x + 16, out).filter(isHazard)) {
          // nothing to react to in the 1+ seconds after the view changes...
          expect(h.x > p.x + 14 || h.x + h.w < p.x).toBe(true);
          // ...and none right before it either (landing room)
          expect(h.x + h.w < p.x - 5 || h.x > p.x).toBe(true);
        }
      }
    }
  });
});

describe("coins", () => {
  const levels = [1, 2, 3, 4, 5, 6].map((seed) => {
    const w = new World(seed);
    w.ensure(6000);
    return w;
  });
  const coinsOf = (w) => w.objects.filter((o) => o.t === "coin");
  const all = levels.flatMap(coinsOf);

  test("about 6-7 per 100 units (a quarter fewer than the first version)", () => {
    const per100 = all.length / (levels.length * 60);
    expect(per100).toBeGreaterThan(5.2);
    expect(per100).toBeLessThan(7.6);
    // within one level no two coins sit on top of each other
    for (const w of levels) {
      const cs = coinsOf(w);
      for (let i = 0; i < cs.length; i++) {
        for (let j = i + 1; j < cs.length && cs[j].x - cs[i].x < 0.6; j++) {
          const near = Math.hypot(cs[i].x - cs[j].x, cs[i].y - cs[j].y) < 0.55;
          if (near) throw new Error(`two coins overlap near x=${cs[i].x.toFixed(1)}`);
        }
      }
    }
  });

  test("most coins are a reward for risk, a few easy ones guide the eye", () => {
    const risk = all.filter((c) => c.risk).length;
    expect(risk / all.length).toBeGreaterThan(0.7);
    expect(risk / all.length).toBeLessThan(0.95);
    expect(all.some((c) => !c.risk && c.kind === "easy")).toBe(true);
    for (const c of all) {
      expect(typeof c.group).toBe("number");
      expect(["easy", "hug", "split", "lip", "well"]).toContain(c.kind);
    }
  });

  test("a group never mixes easy and risky coins", () => {
    for (const w of levels) {
      const byGroup = new Map();
      for (const c of coinsOf(w)) byGroup.set(c.group, [...(byGroup.get(c.group) || []), c]);
      for (const cs of byGroup.values()) {
        expect(new Set(cs.map((c) => c.risk)).size).toBe(1);
        expect(new Set(cs.map((c) => c.kind)).size).toBe(1);
      }
    }
  });

  test("a coin is never inside a wall, a spike or a pad", () => {
    for (const w of levels) {
      const solids = w.objects.filter((o) => o.t === "block" || o.t === "spike" || o.t === "pad");
      for (const c of coinsOf(w)) {
        expect(c.y).toBeGreaterThan(0.2); // above the ground
        expect(c.y + c.h).toBeLessThan(CEIL_Y + 0.5);
        for (const o of solids) {
          const overlap =
            c.x < o.x + o.w && c.x + c.w > o.x && c.y < o.y + o.h && c.y + c.h > o.y;
          if (overlap) {
            throw new Error(`coin at ${c.x.toFixed(1)},${c.y.toFixed(1)} overlaps a ${o.t} at ${o.x.toFixed(1)}`);
          }
        }
      }
    }
  });

  test("coins hugging a pillar cannot be touched by flying down the middle of the gap", () => {
    let checked = 0;
    for (const w of levels) {
      const blocks = w.objects.filter((o) => o.t === "block");
      for (const c of coinsOf(w).filter((k) => k.kind === "hug")) {
        const cx = c.x + c.w / 2;
        const cy = c.y + c.h / 2;
        // the gate this coin belongs to: nearest hanging pillar, and the floor pillar at the same x
        const ceil = blocks
          .filter((b) => b.y + b.h > CEIL_Y + 3.5 && b.y > 0.5)
          .sort((a, b) => Math.abs(a.x + a.w / 2 - cx) - Math.abs(b.x + b.w / 2 - cx))[0];
        const floor = blocks.find((b) => b.y <= 0.01 && Math.abs(b.x - ceil.x) < 0.01);
        const centre = ((floor ? floor.y + floor.h : 0) + ceil.y) / 2;
        // ship half-height 0.3 + coin half-size 0.3 = 0.6 reach; keep a margin
        expect(Math.abs(cy - centre)).toBeGreaterThan(0.75);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  test("the spike-pair detour only shows up once the runner is fast", () => {
    let pairs = 0;
    for (const w of levels) {
      for (const c of coinsOf(w).filter((k) => k.kind === "split")) {
        pairs++;
        expect(c.x).toBeGreaterThan(1700); // unlocks at d = 0.57, i.e. about 1720 units in
        // sits between two spikes, at ground level (or just above it)
        const spikes = w.objects.filter((o) => o.t === "spike" && Math.abs(o.x + 0.5 - (c.x + c.w / 2)) < 2.5);
        expect(spikes.length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(pairs).toBeGreaterThan(10);
  });

  test("the spike gap grows with the speed", () => {
    const gaps = [];
    for (const w of levels) {
      const groups = new Map();
      for (const c of coinsOf(w).filter((k) => k.kind === "split")) {
        groups.set(c.group, [...(groups.get(c.group) || []), c]);
      }
      for (const cs of groups.values()) {
        const cx = cs[0].x + cs[0].w / 2;
        const sp = w.objects.filter((o) => o.t === "spike" && Math.abs(o.x + 0.5 - cx) < 2.5);
        gaps.push({ x: cx, gap: Math.abs(sp[1].x - sp[0].x) });
      }
    }
    gaps.sort((a, b) => a.x - b.x);
    expect(gaps.length).toBeGreaterThan(5);
    expect(gaps[gaps.length - 1].gap).toBeGreaterThan(gaps[0].gap);
  });

  test("lip coins sit on the last / first bit of floor around a pit", () => {
    let lips = 0;
    for (const w of levels) {
      const floors = w.objects.filter((o) => o.t === "floor");
      const groups = new Map();
      for (const c of coinsOf(w).filter((k) => k.kind === "lip")) {
        groups.set(c.group, [...(groups.get(c.group) || []), c]);
      }
      for (const cs of groups.values()) {
        lips++;
        expect(cs.length).toBe(3);
        expect(cs.every((c) => c.risk)).toBe(true);
        const [near, far] = cs;
        const mid = (near.x + far.x) / 2 + near.w / 2;
        const onFloor = (x) => floors.some((f) => x >= f.x && x <= f.x + f.w);
        expect(onFloor(near.x + near.w / 2)).toBe(true);
        expect(onFloor(far.x + far.w / 2)).toBe(true);
        expect(onFloor(mid)).toBe(false); // the pit is between the two
      }
    }
    expect(lips).toBeGreaterThan(30);
  });

  test("wells: a coin at the bottom between two low blocks, one more on the way out", () => {
    let wells = 0;
    for (const w of levels) {
      const blocks = w.objects.filter((o) => o.t === "block");
      const groups = new Map();
      for (const c of coinsOf(w).filter((k) => k.kind === "well")) {
        groups.set(c.group, [...(groups.get(c.group) || []), c]);
      }
      for (const cs of groups.values()) {
        wells++;
        expect(cs.length).toBe(2);
        const [low, high] = cs;
        expect(low.y).toBeLessThan(high.y);
        const cx = low.x + low.w / 2;
        const left = blocks.find((b) => b.h === 1 && Math.abs(b.x + b.w - cx) < 3);
        const right = blocks.find((b) => b.h === 1 && b.x > cx && b.x - cx < 4);
        expect(left && right).toBeTruthy();
        expect(right.x).toBeGreaterThan(left.x + left.w + 1.9); // room for a 1-wide cube plus the drop
      }
    }
    expect(wells).toBeGreaterThan(20);
  });

  test("the cube has risky coins from the first stages, not only late", () => {
    const early = all.filter((c) => c.risk && c.x < 900 && (c.kind === "lip" || c.kind === "well"));
    expect(early.length).toBeGreaterThan(10);
    // nothing of that kind before the intro is over
    expect(all.filter((c) => c.kind === "lip" || c.kind === "well").every((c) => c.x > 150)).toBe(true);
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
