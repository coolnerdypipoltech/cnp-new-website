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
 * Besides hazards the level contains coins (+10 points each). Coins are a
 * reward for RISK: a few easy ones guide the player, but most sit on small
 * detours that are harder than the normal path: landing in the gap between two
 * spikes ("split"), jumping late and landing short around a pit ("lip"),
 * dropping into a well between two blocks ("well"), skimming the top of a
 * pillar while flying ("hug"). Each coin is tagged `risk`, `group` and `kind`
 * so the tests can check that every detour can really be completed. From
 * stage 3 on, "view" portals that mirror or flip the screen. Those are purely
 * visual: the physics never changes, so levels stay exactly as beatable.
 *
 * Difficulty is a function of x (see config.js): patterns unlock gradually,
 * the free space between them shrinks, and flying corridors narrow. Spacing is
 * computed in *seconds* and converted with the speed at that x, so the
 * challenge keeps scaling as the game speeds up.
 */

import {
  AIR_TIME,
  BOTH_FROM_STAGE,
  CEIL_Y,
  COIN_R,
  FLIP_FROM_STAGE,
  MAX_OBJ_W,
  MIRROR_FROM_STAGE,
  PAD_FACE_T,
  PHYS,
  difficultyAt,
  padArcHeight,
  speedAt,
  stageAt,
} from "./config.js";
import { makeRng } from "./rng.js";

const FLOOR_CHUNK = 12;

// Sizes of the cube detours, fitted so the coin window stays ~80-100 ms at every
// speed. They depend on how the cube jumps (CUBE_FEEL): after retuning it, run
// the tests — "detour windows" measures them with the real simulation.
const SPLIT_GAP_BASE = 1.38; // spike-pair gap = this + speed / 12
const LIP_A = 0.85; // lipPit width = LIP_A * jumpDistance + LIP_B + LIP_V * speed
const LIP_B = -2.3;
const LIP_V = 0.092;
const HUG_CHANCE = 0.55; // share of flying gates that get a coin trail on a pillar
const WELL_SLACK = 0.09; // seconds of free run after landing in the well (the jump out needs 0.05 s to clear the wall, the 90 ms buffer helps)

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
      if (g.coinRoll(0.6)) g.coinArc(x + 0.5, 3); // an easy one, just to guide the eye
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
      if (g.coinRoll(0.6)) g.coinArc(x + 1, 4);
      return 2;
    },
  },
  {
    name: "triple",
    // The danger zone is ~3 units wide; a jump only clears that with a fair
    // timing window once the runner is fast enough (~11.5 u/s).
    minD: 0.5,
    weight: 3,
    build(g, x) {
      for (let i = 0; i < 3; i++) g.spike(x + i);
      if (g.coinRoll(0.6)) g.coinArc(x + 1.5, 5);
      return 3;
    },
  },
  {
    name: "splitPair",
    // Two spikes with a gap between them. The normal way is a single long jump
    // over both. The detour: jump early, land in the gap and jump again at
    // once — coins wait there, and a spike is the price of missing.
    // The gap grows with the speed so the landing window stays ~80 ms wide
    // (the normal jump has ~190 ms). Unlocked once the runner is fast enough
    // (~12.5 u/s) for the normal long jump to be comfortable.
    precise: true, // always a clean run-up: the detour jump starts ~4 units before the first spike
    minD: 0.57,
    weight: 9,
    build(g, x, c) {
      const gap = SPLIT_GAP_BASE + c.v / 12;
      g.spike(x);
      g.spike(x + gap);
      g.newGroup("split");
      g.coin(x + gap / 2 + 0.5, 0.6, true);
      g.coin(x + gap / 2 + 0.5, 1.3, true); // picked up on the way up after landing
      return gap + 1;
    },
  },
  {
    name: "lipPit",
    // A pit with a coin on the last bit of floor before it AND on the first
    // bit after it. Both are on the ground, so the jump has to start late
    // (coin 1) and still land short (coin 2): the usual generous window of a
    // pit shrinks to ~90 ms, and missing it on the late side is a fall.
    // The width follows the speed so that window stays about the same.
    precise: true,
    minD: 0.12,
    weight: 12,
    build(g, x, c) {
      const w = Math.max(2, LIP_A * c.D + LIP_B + LIP_V * c.v);
      g.pit(x, w);
      g.newGroup("lip");
      g.coin(x - 0.3, 0.55, true);
      g.coin(x + w + 0.3, 0.55, true);
      g.coin(x + w + 1.2, 0.55, true); // on the run after the landing: free once you got the first
      return w + 1.6;
    },
  },
  {
    name: "well",
    // Two low blocks with a well between them. The normal way hops from one to
    // the other. The detour: step off the first block, drop into the well and
    // jump out again before the far wall — the coin sits at the bottom.
    // The well is just wide enough to leave ~90 ms for that second jump.
    precise: true,
    minD: 0.2,
    weight: 12,
    build(g, x, c) {
      // platforms get longer with the speed: it takes a quarter of a second to hop across
      const aw = clamp(Math.round(c.v * 0.25), 2, 5);
      const fall = Math.sqrt(2 / PHYS.cube.gDown); // seconds to drop one unit
      const gap = 0.9 + c.v * (fall + WELL_SLACK);
      g.block(x, 0, aw, 1);
      g.block(x + aw + gap, 0, aw, 1);
      g.newGroup("well");
      const land = x + aw + 0.45 + c.v * fall; // where a cube that walks off the edge lands
      g.coin(land, 0.55, true);
      g.coin(land + 0.9, 1.5, true); // picked up on the way out
      return 2 * aw + gap;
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
      if (g.coinRoll(0.35)) g.coinArc(x + w / 2, 3, 0.9, 1.9, 2.5);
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
      const coins = g.coinRoll(0.3);
      let px = x;
      for (let i = 0; i < n; i++) {
        g.block(px, 0, sw, 1);
        if (coins) {
          g.newGroup();
          g.coin(px + sw / 2, 1.7);
        }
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
      if (g.coinRoll(0.35)) {
        g.newGroup();
        g.coin(x + a + island / 2, 0.8); // on the island you have to land on anyway
      }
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
      const wx = x + 0.135 + PAD_FACE_T * c.v;
      g.pad(x);
      g.block(wx, 0, w, 3);
      if (g.coinRoll(0.4)) {
        // one coin at the top of the pad's arc, over the wall (the cube leaves at x - 0.3)
        const cx = wx + w / 2;
        const cy = 0.45 + padArcHeight((cx - (x - 0.3)) / c.v);
        if (cy - COIN_R > 3.05) {
          g.newGroup();
          g.coin(cx, cy);
        }
      }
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
      if (g.coinRoll(0.4)) {
        g.newGroup();
        g.coin(x + a + sw / 2, 1.7); // on the stone you land on anyway
      }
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
    this.flying = false; // inside a flying section right now
    this.stats = {}; // pattern -> times used (handy for tests / tuning)
    this._gid = 0; // id of the coin group being placed (see newGroup)
    this._gkind = "easy";
    // what the player's view looks like at `cursor` (see _viewStep)
    this.view = { mirror: false, flip: false };
    this.viewLeft = 0; // sections before the view goes back to normal
    this.viewCool = 0; // normal sections to wait before the next change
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
    // `fly` only matters to the picture: the renderer puts the pillars and cave
    // walls of flying sections behind the floor and the ceiling
    return this._add({ t: "block", x, y, w, h, fly: this.flying });
  }
  pad(x) {
    return this._add({ t: "pad", x, y: 0, w: 1, h: 0.25 });
  }
  /**
   * A full-height gate. `props` says what it changes: { mode } switches the
   * vehicle, { mirror: bool } reverses the run direction, { flip: bool } turns
   * the world upside down. (A bare string is shorthand for { mode }.)
   */
  portal(x, props) {
    const p = typeof props === "string" ? { mode: props } : props;
    return this._add({ t: "portal", x, y: 0, w: 0.5, h: 12, ...p });
  }
  /**
   * A coin centred at (x, y). Coins are never solid; touching one is +10 points.
   * `risk` marks coins that sit on a detour harder than the normal path.
   */
  coin(x, y, risk = false) {
    return this._add({
      t: "coin",
      x: x - COIN_R,
      y: y - COIN_R,
      w: COIN_R * 2,
      h: COIN_R * 2,
      risk,
      group: this._gid,
      kind: this._gkind,
    });
  }
  /**
   * Start a new group: the coins placed until the next call belong together.
   * `kind` names the detour (handy for tests and tuning).
   */
  newGroup(kind = "easy") {
    this._gkind = kind;
    return ++this._gid;
  }
  /** True with probability p (so only some obstacles come with a reward). */
  coinRoll(p) {
    return this.rng.chance(p);
  }
  /** n easy coins following a small arch centred on cx (the path of a jump). */
  coinArc(cx, n, spread = 0.9, base = 1.35, peak = 1.95) {
    this.newGroup();
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1 .. 1
      this.coin(cx + (u * (n - 1) * spread) / 2, base + (peak - base) * (1 - u * u));
    }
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
    this._viewStep();
    this._cubeRun();
    const d = difficultyAt(this.cursor);
    if (this._shouldFly(d)) this._flySection(this._pickFlyModes(d));
  }

  /**
   * Advanced stages mess with the player's view. From stage 3 a section may
   * start with a mirror portal (you run the other way), from stage 4 also a
   * flip portal (upside down) and from stage 5 both at once. The view stays for
   * one or two sections — cube runs *and* ship / ufo sections inside them —
   * and then a second set of portals puts it back.
   */
  _viewStep() {
    const rng = this.rng;
    const stage = stageAt(this.cursor);
    if (this.view.mirror || this.view.flip) {
      if (--this.viewLeft > 0) return;
      this._emitView({ mirror: false, flip: false });
      this.viewCool = 1;
      return;
    }
    if (stage < MIRROR_FROM_STAGE) return;
    if (this.viewCool > 0) {
      this.viewCool--;
      return;
    }
    if (!rng.chance(stage >= FLIP_FROM_STAGE ? 0.55 : 0.4)) return;
    const options = ["mirror"];
    if (stage >= FLIP_FROM_STAGE) options.push("flip");
    if (stage >= BOTH_FROM_STAGE) options.push("both");
    const pick = rng.pick(options);
    this._emitView({ mirror: pick !== "flip", flip: pick !== "mirror" });
    this.viewLeft = rng.int(1, 2);
  }

  /** Place the portals that take the view to `target`, then leave a clean runway. */
  _emitView(target) {
    let x = this.cursor + (this.lastDef ? Math.max(8, 0.7 * speedAt(this.cursor)) : 3);
    for (const key of ["mirror", "flip"]) {
      if (this.view[key] === target[key]) continue;
      this.portal(x, { [key]: target[key] });
      this.view[key] = target[key];
      x += 11; // a second portal (if any) comes a bit later
    }
    // ~1.2 s of clear ground to get used to the new view
    this.cursor = x + 6;
    this.lastDef = null;
    this._fillFloor(this.cursor);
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
    this.portal(x, { mode: modes[0] });
    x += 17;
    this.flying = true;
    this.lastCenter = 1.5; // the cube enters from the ground
    for (let mi = 0; mi < modes.length; mi++) {
      const mode = modes[mi];
      if (mi > 0) {
        this.portal(x, { mode });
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

        // sometimes the view flips right in the middle of a flying section
        const stage = stageAt(x);
        const calm = !this.view.mirror && !this.view.flip && this.viewCool <= 0;
        if (calm && k < npat - 1 && stage >= MIRROR_FROM_STAGE && d > 0.4 && rng.chance(0.25)) {
          const key = stage >= FLIP_FROM_STAGE && rng.chance(0.5) ? "flip" : "mirror";
          x += 4;
          this.portal(x, { [key]: true });
          this.view[key] = true;
          this.viewLeft = 1;
          x += 16;
        }
      }
    }
    this.portal(x, { mode: "cube" });
    x += 16;
    this.flying = false;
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

    // pass 1: where every gate is
    const gates = [];
    const startCenter = this.lastCenter;
    let x = x0;
    let center = startCenter;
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
      gates.push({ x, pw, center, bottom, top, spiky });
      x += pw + v * ts;
    }

    // pass 2: pillars, spikes and the detour coins. A detour coin pulls you
    // away from the middle of the gap, so it is only placed where the trip from
    // the previous gate and on to the next one still fits the vehicle's reach.
    const reach = 0.85 * vertReach(mode, ts - 3 / v);
    gates.forEach((gt, i) => {
      const { pw, bottom, top, spiky } = gt;
      const floorH = spiky ? bottom - 0.5 : bottom;
      const ceilBase = spiky ? top + 0.5 : top;
      if (floorH > 0.05) this.block(gt.x, 0, pw, floorH);
      this.block(gt.x, ceilBase, pw, CEIL_Y + 4 - ceilBase);
      if (spiky) {
        // 1U spike whose hitbox ends exactly at the gap edge
        this.spike(gt.x + (pw - 1) / 2, floorH, 1);
        this.spike(gt.x + (pw - 1) / 2, ceilBase - 1, -1);
      }
      if (!rng.chance(HUG_CHANCE)) return;
      const prevC = i > 0 ? gates[i - 1].center : startCenter;
      const nextC = i < n - 1 ? gates[i + 1].center : gt.center;
      const fits = (y) => Math.abs(y - prevC) <= reach && Math.abs(y - nextC) <= reach;
      // candidates: just above the floor pillar / spike tip, just under the ceiling pillar
      const options = [];
      if (!spiky) {
        // Close enough to the stone that someone flying down the middle of the
        // gap can never touch them (a gap is at least 2.7 high).
        if (floorH > 0.5) options.push({ y: bottom + 0.5 });
        if (top < CEIL_Y - 0.6) options.push({ y: top - 0.5 });
      }
      const ok = options.filter((o) => fits(o.y));
      if (!ok.length) return;
      const pick = rng.pick(ok);
      this.newGroup("hug");
      for (const dx of [-0.8, 0, 0.8]) this.coin(gt.x + pw / 2 + dx, pick.y, true);
    });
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
