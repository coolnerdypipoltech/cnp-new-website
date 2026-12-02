import { AIR_TIME, BODY, DT, PHYS } from "../config";
import { World } from "../generator";
import { createState, step } from "../sim";

/** A world with only a flat floor, plus whatever `build` adds. */
function flatWorld(build = () => {}) {
  const w = new World(1);
  w.cursor = Infinity; // never generate anything
  w.floorFrom = -40;
  build(w);
  w._fillFloor(400);
  return w;
}

function stateAt(x) {
  const s = createState();
  s.x = x;
  s.px = x;
  return s;
}

/** Run until dead or x >= endX; `held(tick)` decides the button. */
function play(s, world, endX, held) {
  for (let t = 0; t < 20000 && !s.dead && s.x < endX; t++) {
    step(s, world, held(t));
  }
  return s;
}

describe("cube physics", () => {
  test("a jump reaches ~2.2 units and lasts about AIR_TIME", () => {
    const w = flatWorld();
    const s = stateAt(0);
    let apex = 0;
    let airTicks = 0;
    for (let t = 0; t < 200; t++) {
      step(s, w, t === 5);
      if (t > 5 && !s.grounded) airTicks++;
      apex = Math.max(apex, s.y - BODY.cube.hh);
      if (t > 20 && s.grounded) break;
    }
    expect(apex).toBeGreaterThan(2.0);
    expect(apex).toBeLessThan(2.45);
    expect(airTicks * DT).toBeCloseTo(AIR_TIME, 1);
  });

  test("holding the button jumps again every time you land", () => {
    const w = flatWorld();
    const s = stateAt(0);
    play(s, w, 40, () => true);
    expect(s.jumps).toBeGreaterThanOrEqual(5);
    expect(s.dead).toBe(false);
  });

  test("a tap shortly before landing is remembered (jump buffer)", () => {
    const w = flatWorld();
    const s = stateAt(0);
    step(s, w, true); // jump
    let landedAt = -1;
    let jumpsAfter = 0;
    for (let t = 0; t < 200; t++) {
      // release, then tap ~40 ms before touching the floor
      const falling = s.vy < 0 && s.y - BODY.cube.hh < 0.5;
      step(s, w, falling && landedAt < 0);
      if (s.grounded && landedAt < 0) landedAt = t;
      if (landedAt >= 0) jumpsAfter = s.jumps;
    }
    expect(jumpsAfter).toBeGreaterThanOrEqual(2);
  });
});

describe("collisions", () => {
  test("a spike kills a player who never jumps", () => {
    const w = new World(1);
    w.ensure(120);
    const s = play(createState(), w, 100, () => false);
    expect(s.dead).toBe(true);
    expect(s.reason).toBe("spike");
    expect(s.x).toBeGreaterThan(19);
    expect(s.x).toBeLessThan(21.5);
  });

  test("running into the side of a block is fatal", () => {
    const w = flatWorld((g) => g.block(20, 0, 3, 1));
    const s = play(stateAt(10), w, 40, () => false);
    expect(s.dead).toBe(true);
    expect(s.reason).toBe("crash");
  });

  test("jumping onto a block lands on top and keeps running", () => {
    const w = flatWorld((g) => g.block(20, 0, 6, 1));
    const survivors = [];
    for (let press = 0; press < 90; press++) {
      const s = stateAt(10);
      play(s, w, 24, (t) => t === press);
      if (!s.dead) survivors.push(press);
    }
    expect(survivors.length).toBeGreaterThan(5);
    const s = stateAt(10);
    play(s, w, 24, (t) => t === survivors[Math.floor(survivors.length / 2)]);
    expect(s.grounded).toBe(true);
    expect(s.y).toBeCloseTo(1 + BODY.cube.hh, 2);
  });

  test("falling into a pit is fatal; jumping across it is not", () => {
    const w = flatWorld((g) => g.pit(20, 3));
    const passive = play(stateAt(10), w, 40, () => false);
    expect(passive.dead).toBe(true);

    // 10 units at 9 u/s is ~133 ticks to the edge: try jumps around it
    let crossed = 0;
    for (let press = 90; press < 150; press++) {
      const s = stateAt(10);
      play(s, w, 30, (t) => t === press);
      if (!s.dead) crossed++;
    }
    expect(crossed).toBeGreaterThan(5);
  });

  test("a jump pad launches higher than a normal jump", () => {
    const w = flatWorld((g) => g.pad(20));
    const s = stateAt(15);
    let apex = 0;
    play(s, w, 30, () => {
      apex = Math.max(apex, s.y - BODY.cube.hh);
      return false;
    });
    expect(s.pads).toBe(1);
    expect(apex).toBeGreaterThan(PHYS.pad ** 2 / (2 * PHYS.cube.g) - 0.5);
  });
});

describe("flying modes", () => {
  const worldWithPortal = (mode) =>
    flatWorld((g) => {
      g.portal(20, mode);
    });

  test("a portal switches mode and lowers the ceiling", () => {
    const w = worldWithPortal("ship");
    const s = play(stateAt(10), w, 40, () => false);
    expect(s.mode).toBe("ship");
    expect(s.portals).toBe(1);
    expect(s.ceil).toBeLessThan(8);
  });

  test("ship climbs while held and sinks when released", () => {
    const w = worldWithPortal("ship");
    const s = play(stateAt(10), w, 25, () => false);
    const y0 = s.y;
    for (let t = 0; t < 60; t++) step(s, w, true);
    const high = s.y;
    expect(high).toBeGreaterThan(y0 + 1);
    for (let t = 0; t < 60; t++) step(s, w, false);
    expect(s.y).toBeLessThan(high);
    expect(s.dead).toBe(false);
  });

  test("the ship can't leave through the ceiling", () => {
    const w = worldWithPortal("ship");
    const s = play(stateAt(10), w, 25, () => false);
    for (let t = 0; t < 400; t++) step(s, w, true);
    expect(s.y + BODY.ship.hh).toBeLessThanOrEqual(s.ceil + 1e-6);
    expect(s.dead).toBe(false);
  });

  test("ufo hops once per press and can hop in mid-air", () => {
    const w = worldWithPortal("ufo");
    const s = play(stateAt(10), w, 25, () => false);
    const before = s.jumps;
    // two quick taps with a release between
    for (let t = 0; t < 30; t++) step(s, w, t === 0 || t === 12);
    expect(s.jumps - before).toBe(2);
    expect(s.y).toBeGreaterThan(BODY.ufo.hh + 0.5);
  });
});

describe("determinism", () => {
  test("same seed + same inputs gives the identical run", () => {
    const run = () => {
      const w = new World(1234);
      const s = createState();
      for (let t = 0; t < 3000 && !s.dead; t++) {
        w.ensure(s.x + 80);
        step(s, w, t % 53 < 22);
      }
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
  });
});
