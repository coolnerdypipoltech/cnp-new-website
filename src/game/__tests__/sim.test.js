import {
  AIR_TIME,
  BODY,
  COIN_POINTS,
  DT,
  GHOST_TIME,
  JUMP_APEX,
  PAD_APEX,
  PHYS,
  scoreAt,
  totalScore,
} from "../config";
import { World } from "../generator";
import { cloneState, createState, revive, step } from "../sim";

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
  test("a jump reaches JUMP_APEX and lasts AIR_TIME (config matches the sim)", () => {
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
    expect(apex).toBeCloseTo(JUMP_APEX, 1);
    expect(apex).toBeGreaterThan(2.1); // must still clear a 2-unit tower
    expect(airTicks * DT).toBeCloseTo(AIR_TIME, 1);
    // a jump is a quick hop, not a float (CUBE_FEEL is meant to be tuned: this is only a sanity cap)
    expect(AIR_TIME).toBeLessThan(0.55);
  });

  test("the cube falls faster than it rises (no hanging at the top)", () => {
    const w = flatWorld();
    const s = stateAt(0);
    let topTick = 0;
    let topY = 0;
    let land = 0;
    for (let t = 0; t < 200; t++) {
      step(s, w, t === 5);
      if (s.y > topY) {
        topY = s.y;
        topTick = t;
      }
      if (t > 20 && s.grounded) {
        land = t;
        break;
      }
    }
    const rise = topTick - 5;
    const fall = land - topTick;
    expect(fall).toBeLessThan(rise * 0.9);
    expect(PHYS.cube.gDown).toBeGreaterThan(PHYS.cube.gUp * 1.4);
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
    // 10 units at 9 u/s is ~133 ticks to the block: try take-offs around it
    for (let press = 60; press < 140; press++) {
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
    expect(apex).toBeGreaterThan(PHYS.pad ** 2 / (2 * PHYS.cube.gUp) - 0.5);
  });

  test("a pad always throws the cube PAD_APEX high, whatever the jump feel is", () => {
    expect(PHYS.pad ** 2 / (2 * PHYS.cube.gUp)).toBeCloseTo(PAD_APEX, 5);
    expect(PAD_APEX).toBeGreaterThan(JUMP_APEX);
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

describe("view portals", () => {
  test("mirror and flip portals only flag the view: mode and motion are untouched", () => {
    const w = flatWorld((g) => {
      g.portal(20, { mirror: true });
      g.portal(40, { flip: true });
      g.portal(60, { mirror: false, flip: false });
    });
    const s = stateAt(12);
    for (let t = 0; t < 4000 && s.x < 22; t++) step(s, w, false);
    expect(s.mirror).toBe(true);
    expect(s.flip).toBe(false);
    expect(s.mode).toBe("cube");
    for (let t = 0; t < 4000 && s.x < 42; t++) step(s, w, false);
    expect(s.flip).toBe(true);
    for (let t = 0; t < 4000 && s.x < 62; t++) step(s, w, false);
    expect(s.mirror).toBe(false);
    expect(s.flip).toBe(false);
    expect(s.portals).toBe(3);
    expect(s.dead).toBe(false);
  });

  test("a view portal does not reset your vertical speed (a mode portal does)", () => {
    const w = flatWorld((g) => g.portal(20, { flip: true }));
    const s = stateAt(19.5);
    step(s, w, true); // jump
    let vyBefore = 0;
    for (let t = 0; t < 200 && !s.flip; t++) {
      vyBefore = s.vy;
      step(s, w, false);
    }
    expect(s.flip).toBe(true);
    expect(Math.abs(s.vy - vyBefore)).toBeLessThan(5); // continuous, not zeroed
  });
});

describe("coins", () => {
  test("touching a coin collects it once and is worth COIN_POINTS", () => {
    const w = flatWorld((g) => g.coin(20, 0.6));
    const s = stateAt(15);
    for (let t = 0; t < 2000 && s.x < 26; t++) step(s, w, false);
    expect(s.coins).toBe(1);
    expect(s.dead).toBe(false);
    expect(totalScore(26, s.coins) - scoreAt(26)).toBe(COIN_POINTS);
    expect(COIN_POINTS).toBe(10);
  });

  test("a coin is not solid: you run straight through it", () => {
    const w = flatWorld((g) => g.coin(20, 0.45));
    const s = stateAt(15);
    for (let t = 0; t < 2000 && s.x < 26; t++) step(s, w, false);
    expect(s.dead).toBe(false);
    expect(s.grounded || s.y < 1).toBe(true);
  });

  test("a coin out of reach is not collected", () => {
    const w = flatWorld((g) => g.coin(20, 5));
    const s = stateAt(15);
    for (let t = 0; t < 2000 && s.x < 26; t++) step(s, w, false);
    expect(s.coins).toBe(0);
  });

  test("a row of coins is counted coin by coin, and reports what it took this step", () => {
    const w = flatWorld((g) => {
      for (let i = 0; i < 5; i++) g.coin(20 + i, 0.6);
    });
    const s = stateAt(15);
    const seen = [];
    for (let t = 0; t < 3000 && s.x < 30; t++) {
      step(s, w, false);
      seen.push(...s.pickups);
    }
    expect(s.coins).toBe(5);
    expect(new Set(seen).size).toBe(5);
    expect(seen).toHaveLength(5);
  });

  test("cloned states don't share their coin memory (the bot relies on this)", () => {
    const w = flatWorld((g) => g.coin(20, 0.6));
    const a = stateAt(19.4);
    const b = cloneState(a);
    for (let t = 0; t < 400; t++) step(a, w, false);
    expect(a.coins).toBe(1);
    expect(b.coins).toBe(0);
    for (let t = 0; t < 400; t++) step(b, w, false);
    expect(b.coins).toBe(1);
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

describe("revive (ghost)", () => {
  /** Play until death and return the dead state. */
  const crash = (w, from = 10, endX = 60) => play(stateAt(from), w, endX, () => false);

  test("does nothing to a player who is alive", () => {
    const s = stateAt(10);
    expect(revive(s)).toBe(s);
    expect(s.ghost).toBe(0);
  });

  test("brings a spiked player back where it died, as a ghost", () => {
    const w = flatWorld((g) => g.spike(20));
    const s = crash(w);
    expect(s.dead).toBe(true);
    const x = s.x;
    revive(s);
    expect(s.dead).toBe(false);
    expect(s.reason).toBe(null);
    expect(s.x).toBe(x);
    expect(s.ghost).toBeCloseTo(GHOST_TIME, 5);
  });

  test("a ghost runs through spikes and the side of a wall", () => {
    const w = flatWorld((g) => {
      g.spike(20);
      g.block(26, 0, 3, 2); // a wall the cube would crash into
      g.spike(31);
    });
    const s = crash(w);
    expect(s.reason).toBe("spike");
    revive(s);
    // 1.7 s at 9 u/s is ~15 units: the ghost clears spike, wall and spike without a single jump
    for (let t = 0; t < 1.7 * 120 && !s.dead; t++) step(s, w, false);
    expect(s.dead).toBe(false);
    expect(s.x).toBeGreaterThan(33);
  });

  test("the ghost does not wear off while the player is still inside a wall", () => {
    // a long wall (objects are at most MAX_OBJ_W wide, so it is two blocks)
    const w = flatWorld((g) => {
      g.block(20, 0, 14, 2);
      g.block(34, 0, 14, 2);
    });
    const s = crash(w, 10, 40);
    expect(s.reason).toBe("crash");
    revive(s);
    for (let t = 0; t < (GHOST_TIME + 0.4) * 120; t++) step(s, w, false);
    // past GHOST_TIME and still in the wall: still a ghost, still alive
    expect(s.x).toBeLessThan(48);
    expect(s.dead).toBe(false);
    expect(s.ghost).toBeGreaterThan(0);
  });

  test("a ghost wears off once it is clear and is then as mortal as anyone", () => {
    const w = flatWorld((g) => {
      g.spike(20);
      g.spike(60);
    });
    const s = crash(w);
    revive(s);
    for (let t = 0; t < (GHOST_TIME + 0.5) * 120; t++) step(s, w, false);
    expect(s.ghost).toBe(0);
    expect(s.dead).toBe(false);
    for (let t = 0; t < 8 * 120 && !s.dead; t++) step(s, w, false);
    expect(s.dead).toBe(true); // the second spike, no longer a ghost
    expect(s.reason).toBe("spike");
  });

  test("falling into a pit: the revived player stands on a virtual floor across it", () => {
    const w = flatWorld((g) => g.pit(20, 6));
    const s = crash(w, 10, 40);
    expect(s.reason).toBe("pit");
    revive(s);
    expect(s.y).toBeCloseTo(BODY.cube.hh, 5);
    for (let t = 0; t < 2 * 120 && !s.dead; t++) step(s, w, false);
    expect(s.dead).toBe(false);
    expect(s.x).toBeGreaterThan(26); // across the pit
    // ...and the ghost holds on over the hole, then lets go once there is real ground again
    for (let t = 0; t < 3 * 120; t++) step(s, w, false);
    expect(s.dead).toBe(false);
    expect(s.ghost).toBe(0);
  });

  test("a ghost can still land on blocks and pick coins up", () => {
    const w = flatWorld((g) => {
      g.spike(20);
      g.coin(24, 0.6);
    });
    const s = crash(w);
    revive(s);
    for (let t = 0; t < 120; t++) step(s, w, false);
    expect(s.coins).toBe(1);
  });

  test("a revived flying ship is not hurt by pillars either", () => {
    const w = flatWorld((g) => {
      g.portal(12, "ship");
      g.block(30, 0, 2, 7); // a wall of a pillar from the floor to the ceiling
    });
    const s = stateAt(5);
    for (let t = 0; t < 40 * 120 && !s.dead; t++) step(s, w, false);
    expect(s.dead).toBe(true);
    revive(s);
    for (let t = 0; t < 2 * 120 && !s.dead; t++) step(s, w, false);
    expect(s.dead).toBe(false);
    expect(s.x).toBeGreaterThan(32);
  });

  test("deterministic: a revive is just more of the same simulation", () => {
    const run = () => {
      const w = new World(77);
      const s = createState();
      let revived = 0;
      for (let t = 0; t < 12000; t++) {
        w.ensure(s.x + 80);
        if (s.dead) {
          if (revived++ >= 3) break;
          revive(s);
        }
        step(s, w, t % 47 < 20);
      }
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
  });
});
