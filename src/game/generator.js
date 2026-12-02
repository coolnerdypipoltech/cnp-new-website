/**
 * Infinite procedural level.
 *
 * The world is a flat, x-sorted list of objects:
 *   floor   solid ground chunk (holes between chunks are pits)
 *   block   solid rectangle (land on top, crash on the sides)
 *   spike   deadly triangle (pointing up, or down when dir = -1)
 *   pad     jump pad
 *   portal  switches the player's mode (cube / ship / ufo)
 *
 * It is generated lazily in "sections": a cube run (several hazard patterns),
 * optionally followed by a flying section (portal in, gates / caves, portal out).
 * Everything is driven by a seeded RNG, so the same seed gives the same level.
 *
 * Difficulty is a function of x (see config.js): patterns unlock gradually,
 * the free space between them shrinks, and flying corridors narrow. Spacing is
 * computed in *seconds* and converted with the speed at that x, so the
 * challenge keeps scaling as the game speeds up.
 */

import {
  AIR_TIME,
  CEIL_Y,
  MAX_OBJ_W,
  PHYS,
  difficultyAt,
  speedAt,
} from "./config.js";
import { makeRng } from "./rng.js";

const FLOOR_CHUNK = 12;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const half = (v) => Math.round(v * 2) / 2;

/** How far (units) the flying vehicle can realistically change height in t seconds. */
export function vertReach(mode, t) {
  if (t <= 0) return 0;
  if (mode === "ufo") return 4 * t;
  const a = Math.min(PHYS.ship.up, PHYS.ship.down);
  const vmax = PHYS.ship.vUp;
  const tA = vmax / a;
  if (t <= 2 * tA) return (a * t * t) / 4;
  return vmax * (t - tA);
}

// ---------------------------------------------------------------------------
// Cube patterns. build(world, x, ctx) places objects starting at x and returns
// the length used. ctx = { v: speed, d: difficulty, D: jump distance, rng }.
// ---------------------------------------------------------------------------
const CUBE_PATTERNS = [
  {
    name: "single",
    minD: 0,
    weight: 6,
    fade: (d) => 1 - 0.6 * d,
    build(g, x) {
      g.spike(x);
      return 1;
    },
  },
  {
    name: "double",
    minD: 0.02,
    weight: 4,
    build(g, x) {
      g.spike(x);
      g.spike(x + 1);
      return 2;
    },
  },
  {
    name: "triple",
    minD: 0.3,
    weight: 3,
    build(g, x) {
      for (let i = 0; i < 3; i++) g.spike(x + i);
      return 3;
    },
  },
  {
    name: "block",
    minD: 0.02,
    weight: 4,
    fade: (d) => 1 - 0.5 * d,
    build(g, x, c) {
      const w = c.rng.pick(c.d < 0.2 ? [2, 3] : [2, 3, 4]);
      g.block(x, 0, w, 1);
      return w;
    },
  },
  {
    name: "tower",
    minD: 0.1,
    weight: 3,
    build(g, x, c) {
      const w = c.rng.pick([1, 2]);
      g.block(x, 0, w, 2);
      return w;
    },
  },
  {
    name: "stairs",
    minD: 0.16,
    weight: 3,
    build(g, x) {
      g.block(x, 0, 2, 1);
      g.block(x + 2, 0, 2, 2);
      g.block(x + 4, 0, 2, 1);
      return 6;
    },
  },
  {
    name: "blockSpike",
    minD: 0.12,
    weight: 3,
    build(g, x, c) {
      const w = c.rng.pick([2, 3]);
      const gap = c.rng.pick([3, 4]);
      g.block(x, 0, w, 1);
      g.spike(x + w + gap);
      return w + gap + 1;
    },
  },
  {
    name: "pit",
    precise: true,
    minD: 0.1,
    weight: 4,
    build(g, x, c) {
      const frac = lerp(0.6, 1.1, c.d);
      const w = half(c.rng.range(2, Math.max(2.4, c.D * frac - 0.3)));
      g.pit(x, w);
      return w + 1;
    },
  },
  {
    name: "stones",
    precise: true,
    minD: 0.22,
    weight: 3,
    build(g, x, c) {
      const n = c.rng.int(2, c.d > 0.5 ? 4 : 3);
      const sw = c.rng.pick([1, 2]);
      // Stone-to-stone distance (period) must be about one jump long. If it is
      // shorter, chained hops drift ahead of the stones and the section turns
      // impossible; if it is much longer, the landing window collapses.
      const gap = Math.max(2, c.D - sw + lerp(0.3, -0.1, c.d));
      const spikes = Math.ceil(gap);
      let px = x;
      for (let i = 0; i < n; i++) {
        g.block(px, 0, sw, 1);
        px += sw;
        if (i < n - 1) {
          for (let k = 0; k < spikes; k++) {
            g.spike(px + (spikes === 1 ? 0 : (k * (gap - 1)) / (spikes - 1)));
          }
          px += gap;
        }
      }
      return px - x;
    },
  },
  {
    name: "rhythm",
    minD: 0.3,
    weight: 3,
    build(g, x, c) {
      const n = c.rng.int(3, c.d > 0.5 ? 6 : 4);
      const groundTime = lerp(0.34, 0.05, c.d);
      const P = c.v * (AIR_TIME + groundTime);
      for (let i = 0; i < n; i++) {
        g.spike(x + i * P);
        if (c.d > 0.45 && i % 2 === 1 && c.rng.chance(0.5)) {
          g.spike(x + i * P + 1);
        }
      }
      return (n - 1) * P + 2;
    },
  },
  {
    name: "doublePit",
    precise: true,
    minD: 0.5,
    weight: 2,
    build(g, x, c) {
      // Two pits split by a short island: land, then jump again immediately.
      const island = 2.5;
      const lo = Math.max(2, c.D - island);
      const hi = Math.max(lo + 0.5, c.D * 0.8);
      const a = half(c.rng.range(lo, hi));
      const b = half(c.rng.range(lo, hi));
      g.pit(x, a);
      g.pit(x + a + island, b);
      return a + island + b + 1;
    },
  },
  {
    name: "padWall",
    precise: true,
    minD: 0.28,
    weight: 2.5,
    build(g, x, c) {
      const w = c.rng.pick([1, 2]);
      const wx = x + 0.135 + 0.28 * c.v;
      g.pad(x);
      g.block(wx, 0, w, 3);
      return wx - x + w + 2;
    },
  },
  {
    name: "gapStone",
    precise: true,
    minD: 0.42,
    weight: 2.5,
    build(g, x, c) {
      const frac = lerp(0.55, 0.95, c.d);
      const hi = Math.max(2.2, c.D * frac);
      const a = half(c.rng.range(1.8, hi));
      const b = half(c.rng.range(1.8, hi));
      const sw = c.rng.pick([1, 2]);
      g.pit(x, a + sw + b);
      g.block(x + a, -4, sw, 5);
      return a + sw + b + 1;
    },
  },
];

export class World {
  constructor(seed = 1) {
    this.seed = seed >>> 0;
    this.rng = makeRng(this.seed);
    this.objects = [];
    this.nextId = 1;
    this.cursor = 20; // everything before this x is generated
    this.floorFrom = -40; // start of the floor chunk not yet emitted
    this.runIndex = 0;
    this.flyIndex = 0;
    this.recent = [];
    this.lastDef = null; // last cube pattern placed (null after a portal)
    this.lastCenter = 1.5; // height of the last flying corridor's centre
    this.stats = {}; // pattern -> times used (handy for tests / tuning)
  }

  // ---- queries ------------------------------------------------------------

  /** Index of the first object whose left edge is >= x. */
  lowerBound(x) {
    const a = this.objects;
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (a[mid].x < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /** Fill `out` with the objects overlapping [x0, x1]. */
  near(x0, x1, out) {
    out.length = 0;
    const a = this.objects;
    for (let i = this.lowerBound(x0 - MAX_OBJ_W); i < a.length; i++) {
      const o = a[i];
      if (o.x > x1) break;
      if (o.x + o.w >= x0) out.push(o);
    }
    return out;
  }

  /** Generate until the level exists up to x. */
  ensure(x) {
    while (this.cursor < x) this._nextSection();
  }

  /** Forget objects far behind the player (keeps long runs light). */
  prune(minX) {
    const a = this.objects;
    let n = 0;
    while (n < a.length && a[n].x + a[n].w < minX) n++;
    if (n > 64) a.splice(0, n);
  }

  // ---- object helpers -----------------------------------------------------

  _add(o) {
    o.id = this.nextId++;
    const a = this.objects;
    let i = a.length;
    while (i > 0 && a[i - 1].x > o.x) i--;
    a.splice(i, 0, o);
    return o;
  }
  spike(x, y = 0, dir = 1) {
    return this._add({ t: "spike", x, y, w: 1, h: 1, dir });
  }
  block(x, y, w, h) {
    return this._add({ t: "block", x, y, w, h });
  }
  pad(x) {
    return this._add({ t: "pad", x, y: 0, w: 1, h: 0.25 });
  }
  portal(x, mode) {
    return this._add({ t: "portal", x, y: 0, w: 0.5, h: 12, mode });
  }
  /** Remove the floor in [x, x + w]. */
  pit(x, w) {
    this._fillFloor(x);
    this.floorFrom = x + w;
  }
  _fillFloor(upTo) {
    while (this.floorFrom < upTo) {
      const w = Math.min(FLOOR_CHUNK, upTo - this.floorFrom);
      this._add({ t: "floor", x: this.floorFrom, y: -20, w, h: 20 });
      this.floorFrom += w;
    }
  }

  // ---- sections -----------------------------------------------------------

  _nextSection() {
    this._cubeRun();
    const d = difficultyAt(this.cursor);
    if (this._shouldFly(d)) this._flySection(this._pickFlyModes(d));
  }

  _shouldFly(d) {
    if (this.cursor < 240) return false;
    return this.flyIndex === 0 || this.rng.chance(0.45 + 0.3 * d);
  }

  _pickFlyModes(d) {
    const rng = this.rng;
    const ufoOk = d > 0.18 && this.flyIndex > 0;
    const first = ufoOk && rng.chance(0.4) ? "ufo" : "ship";
    if (d > 0.35 && rng.chance(0.35)) {
      return [first, first === "ship" ? "ufo" : "ship"];
    }
    return [first];
  }

  // ---- cube ----------------------------------------------------------------

  _pickCube(d, intro) {
    const rng = this.rng;
    let pool;
    if (intro) {
      pool = CUBE_PATTERNS.filter((p) =>
        ["single", "block", "double"].includes(p.name),
      ).map((p) => ({ p, weight: 1 }));
    } else {
      const [a, b] = this.recent.slice(-2);
      pool = CUBE_PATTERNS.filter(
        (p) => d >= p.minD && !(a === p.name && b === p.name),
      ).map((p) => {
        // Newly unlocked patterns show up a bit more so players meet them.
        const novelty = 1 + 1.5 * Math.exp(-(d - p.minD) * 10);
        return { p, weight: p.weight * (p.fade ? p.fade(d) : 1) * novelty };
      });
    }
    return rng.weighted(pool).p;
  }

  /**
   * Free ground (units) between two patterns. Late in the game some simple
   * patterns are chained almost back to back; precision patterns (pits, stones,
   * pads) always get a clean run-up so their timing window stays fair.
   */
  _gap(ctx, easy, prev, next) {
    const { rng, d, v } = ctx;
    let t = lerp(1.15, 0.45, d) * rng.range(0.85, 1.45);
    const tightOk = d > 0.45 && !(prev && prev.precise) && !next.precise;
    if (tightOk && rng.chance(0.35 * d)) t = rng.range(0.28, 0.4);
    if (easy) t = 1.3;
    return Math.max(t * v, 3.5);
  }

  _cubeRun() {
    const rng = this.rng;
    const intro = this.runIndex === 0;
    const ctxAt = (at) => {
      const v = speedAt(at);
      return { v, d: difficultyAt(at), D: v * AIR_TIME, rng };
    };
    let x = this.cursor;
    // `lastDef` is null right after a portal (that runway is already long
    // enough), otherwise the run boundary gets a normal gap like any other.
    let prev = this.lastDef;
    const n = intro ? 3 : rng.int(3, 5) + (difficultyAt(x) > 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const def = this._pickCube(difficultyAt(x), intro);
      if (prev) x += this._gap(ctxAt(x), intro && k < 2, prev, def);
      const len = def.build(this, x, ctxAt(x));
      prev = def;
      this.recent.push(def.name);
      this.stats[def.name] = (this.stats[def.name] || 0) + 1;
      x += len;
    }
    this.runIndex++;
    this.lastDef = prev;
    this.cursor = x;
    this._fillFloor(this.cursor);
  }

  // ---- flying --------------------------------------------------------------

  _flySection(modes) {
    const rng = this.rng;
    // landing room after the last cube pattern, then the portal
    let x = this.cursor + Math.max(9, 0.75 * speedAt(this.cursor));
    this.portal(x, modes[0]);
    x += 17;
    this.lastCenter = 1.5; // the cube enters from the ground
    for (let mi = 0; mi < modes.length; mi++) {
      const mode = modes[mi];
      if (mi > 0) {
        this.portal(x, mode);
        x += 15;
      }
      const npat = rng.int(2, 3) + (difficultyAt(x) > 0.4 ? 1 : 0);
      for (let k = 0; k < npat; k++) {
        const d = difficultyAt(x);
        const v = speedAt(x);
        const ctx = { v, d, mode, rng };
        const kind = d >= 0.1 && rng.chance(0.4) ? "cave" : "gates";
        const len = kind === "cave" ? this._cave(x, ctx) : this._gates(x, ctx);
        const key = `${mode}:${kind}`;
        this.stats[key] = (this.stats[key] || 0) + 1;
        x += len + v * rng.range(0.75, 1.0);
      }
    }
    this.portal(x, "cube");
    x += 16;
    this.flyIndex++;
    this.lastDef = null;
    this.cursor = x;
    this._fillFloor(x);
  }

  /** Pillars rising from the floor and hanging from the ceiling. */
  _gates(x0, c) {
    const { v, d, mode, rng } = c;
    const ship = mode === "ship";
    const n = rng.int(4, 6) + (d > 0.35 ? 2 : 0) + (d > 0.6 ? 1 : 0);
    const ts = ship ? lerp(1.0, 0.52, d) : lerp(1.15, 0.7, d);
    const gapBase = ship ? lerp(5.2, 2.7, d) : lerp(5.8, 3.3, d);
    let x = x0;
    let center = this.lastCenter;
    for (let i = 0; i < n; i++) {
      const gapH = gapBase + rng.range(0, 0.6) + (i === 0 ? 0.8 : 0);
      const pw = rng.pick([1, 2]);
      const lo = gapH / 2 + 0.1;
      const hi = CEIL_Y - gapH / 2 - 0.1;
      const avail = ts - (pw + 1) / v;
      const dmax = Math.max(0.5, lerp(0.5, 0.85, d) * vertReach(mode, avail));
      let next;
      if (rng.chance(0.35)) {
        // swing towards the other half of the corridor
        const target = center > CEIL_Y / 2 ? lo : hi;
        next = center + clamp(target - center, -dmax, dmax);
      } else {
        next = center + rng.range(-dmax, dmax);
      }
      center = clamp(next, lo, hi);

      const bottom = center - gapH / 2;
      const top = center + gapH / 2;
      // spike tips only where they fit between the floor and the ceiling
      const spiky =
        d > 0.4 &&
        i > 0 &&
        bottom - 0.5 >= 0.05 &&
        top + 0.5 <= CEIL_Y &&
        rng.chance(0.45);
      const floorH = spiky ? bottom - 0.5 : bottom;
      const ceilBase = spiky ? top + 0.5 : top;
      if (floorH > 0.05) this.block(x, 0, pw, floorH);
      this.block(x, ceilBase, pw, CEIL_Y + 4 - ceilBase);
      if (spiky) {
        // 1U spike whose hitbox ends exactly at the gap edge
        this.spike(x + (pw - 1) / 2, floorH, 1);
        this.spike(x + (pw - 1) / 2, ceilBase - 1, -1);
      }
      x += pw + v * ts;
    }
    this.lastCenter = center;
    return x - x0;
  }

  /** A winding tunnel built from stepped blocks. */
  _cave(x0, c) {
    const { v, d, mode, rng } = c;
    const ship = mode === "ship";
    const ts = lerp(0.85, 0.5, d);
    const segLen = clamp(Math.round(v * ts), 5, 9);
    const hMin = Math.round(lerp(ship ? 5 : 6, ship ? 2.6 : 3.6, d));
    const nSeg = rng.int(4, 6) + (d > 0.5 ? 2 : 0);
    const stepMax = clamp(Math.floor(lerp(0.5, 0.85, d) * vertReach(mode, ts)), 1, 3);

    let x = x0;
    let center = clamp(this.lastCenter, hMin / 2, CEIL_Y - hMin / 2);
    let H = hMin + 1;
    let prevLo = null;
    let prevHi = null;
    for (let i = 0; i < nSeg; i++) {
      H = clamp(H + rng.pick([-1, 0, 0, 1]), hMin, Math.min(CEIL_Y, hMin + 2));
      let lo;
      let hi;
      for (let tries = 0; tries < 6; tries++) {
        const nc = center + rng.int(-stepMax, stepMax);
        lo = clamp(Math.round(nc - H / 2), 0, CEIL_Y - H);
        hi = lo + H;
        if (prevLo === null) break;
        // the ship must be able to be inside both corridors at the boundary
        const overlap = Math.min(hi, prevHi) - Math.max(lo, prevLo) - 0.6;
        if (overlap >= 1.2) break;
        lo = clamp(prevLo, 0, CEIL_Y - H);
        hi = lo + H;
      }
      if (lo > 0) this.block(x, 0, segLen, lo);
      if (hi < CEIL_Y) this.block(x, hi, segLen, CEIL_Y + 4 - hi);
      center = lo + H / 2;
      prevLo = lo;
      prevHi = hi;
      x += segLen;
    }
    this.lastCenter = center;
    return x - x0;
  }
}
