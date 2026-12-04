import {
  BUILD_FROM_STAGE,
  COIN_POINTS,
  REVIVE_BASE,
  REVIVE_MAX,
  REVIVE_STEP,
  STAGE_LEN,
  lookAheadAt,
  reviveCost,
  scoreAt,
  stageAt,
  totalScore,
} from "../config";

describe("road building (stage 7+)", () => {
  test("the whole road is visible until stage 7", () => {
    for (let d = 0; d < BUILD_FROM_STAGE * STAGE_LEN; d += 50) {
      expect(lookAheadAt(d)).toBe(Infinity);
    }
  });

  test("it starts close to the screen edge and then shrinks with every stage", () => {
    const start = BUILD_FROM_STAGE * STAGE_LEN;
    expect(stageAt(start)).toBe(BUILD_FROM_STAGE);
    expect(lookAheadAt(start)).toBeCloseTo(13, 5);
    let prev = Infinity;
    for (let d = start; d < start + 12 * STAGE_LEN; d += 25) {
      const la = lookAheadAt(d);
      expect(la).toBeLessThanOrEqual(prev);
      expect(la).toBeGreaterThanOrEqual(8.5); // never unfairly short
      prev = la;
    }
    expect(lookAheadAt(start + STAGE_LEN)).toBeCloseTo(12, 5);
    expect(lookAheadAt(1e6)).toBe(8.5);
  });
});

describe("score", () => {
  test("distance counts 10 per unit and every coin adds COIN_POINTS", () => {
    expect(scoreAt(0)).toBe(0);
    expect(scoreAt(100)).toBe(1000);
    expect(totalScore(100, 0)).toBe(1000);
    expect(totalScore(100, 7)).toBe(1000 + 7 * COIN_POINTS);
    expect(COIN_POINTS).toBe(10);
  });
});

describe("revive price", () => {
  test("100 for the first, 50 more for each next one, never above 250", () => {
    expect([0, 1, 2, 3, 4, 5, 20].map(reviveCost)).toEqual([100, 150, 200, 250, 250, 250, 250]);
    expect(REVIVE_BASE).toBe(100);
    expect(REVIVE_STEP).toBe(50);
    expect(REVIVE_MAX).toBe(250);
  });

  test("odd input never gives a price below the first one", () => {
    expect(reviveCost(-3)).toBe(100);
    expect(reviveCost(NaN)).toBe(100);
    expect(reviveCost(undefined)).toBe(100);
    expect(reviveCost(1.9)).toBe(150);
  });
});
