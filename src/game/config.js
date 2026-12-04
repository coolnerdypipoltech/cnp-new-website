/**
 * Game constants and difficulty curve.
 *
 * World units ("U") are 1 block. x grows to the right, y grows UP and y = 0
 * is the surface of the floor. The renderer converts units to pixels.
 */

export const GAME_TITLE = "CNP DASH";

// ---- view ------------------------------------------------------------------
export const VIEW_W = 1280; // logical canvas size (scaled to fit the screen)
export const VIEW_H = 720;
export const UNIT = 64; // pixels per world unit at logical resolution
export const FLOOR_Y = 592; // screen y of the floor surface
export const CAM_LEAD = 5.5; // player's distance from the left edge, in units

// ---- simulation ------------------------------------------------------------
export const DT = 1 / 120; // fixed physics step (seconds)
export const START_X = 0;
export const CEIL_Y = 7; // ceiling height used in ship / ufo sections
export const CEIL_OFF = 14; // "no ceiling" while in cube mode
export const MAX_OBJ_W = 14; // widest object the generator may emit

// Half extents of the player's hitbox per mode (units).
export const BODY = {
  cube: { hw: 0.45, hh: 0.45 },
  ship: { hw: 0.5, hh: 0.3 },
  ufo: { hw: 0.45, hh: 0.32 },
};

// Hazards (spikes) are tested against a shrunken "core" of the player.
export const CORE = 0.7;
export const SPIKE_HW = 0.18;
export const SPIKE_H = 0.5;

/**
 * The cube's jump, described by how it should FEEL. Gravity is asymmetric: the
 * cube falls faster than it rises, which kills the "hanging at the top" floaty
 * feeling of a symmetric parabola.
 *
 *   height  how high the jump goes (units)
 *   rise    seconds from take-off to the top
 *   fall    seconds from the top back down to the same height
 *   → shorter `rise`/`fall` = snappier; raise `height` for a bigger jump.
 */
export const CUBE_FEEL = { height: 2.5, rise: 0.3, fall: 0.16, maxFall: 36 };

const CUBE_G_UP = (2 * CUBE_FEEL.height) / CUBE_FEEL.rise ** 2; // gravity while rising

/**
 * How high a jump pad throws the cube (units). The launch speed is derived from
 * it, so retuning CUBE_FEEL never turns pads into rockets (or into hops).
 */
export const PAD_APEX = 4;

export const PHYS = {
  cube: {
    jump: (2 * CUBE_FEEL.height) / CUBE_FEEL.rise, // take-off speed
    gUp: CUBE_G_UP,
    gDown: (2 * CUBE_FEEL.height) / CUBE_FEEL.fall ** 2, // gravity while falling
    maxFall: CUBE_FEEL.maxFall,
  },
  ship: { up: 52, down: 40, vUp: 8.8, vDown: 9.5 },
  ufo: { g: 56, hop: 11.5, maxFall: 13 },
  pad: Math.sqrt(2 * CUBE_G_UP * PAD_APEX), // vertical launch speed of a jump pad
  step: 0.2, // corner forgiveness when climbing onto blocks
  coyote: 0.05, // seconds you can still jump after leaving an edge
  buffer: 0.09, // seconds a too-early tap is remembered
};

/** Height (above the take-off point) after each physics tick of a launch at v0. */
function arcSamples(v0) {
  const c = PHYS.cube;
  const out = [];
  let y = 0;
  let vy = v0;
  for (let i = 0; i < 600; i++) {
    // exactly the integrator used by sim.js
    vy = Math.max(-c.maxFall, vy - (vy > 0 ? c.gUp : c.gDown) * DT);
    y += vy * DT;
    out.push(y);
    if (y <= 0) break;
  }
  return out;
}

const NORMAL_ARC = arcSamples(PHYS.cube.jump);
const PAD_ARC = arcSamples(PHYS.pad);

/** Height above the take-off point `t` seconds into a launch (used to place coins on arcs). */
const heightAt = (arc, t) =>
  arc[Math.min(arc.length - 1, Math.max(0, Math.round(t / DT) - 1))];
export const jumpArcHeight = (t) => heightAt(NORMAL_ARC, t);
export const padArcHeight = (t) => heightAt(PAD_ARC, t);

/** Seconds a normal cube jump stays in the air (back at take-off height). */
export const AIR_TIME = NORMAL_ARC.length * DT;
/** How high a normal jump really gets once discretised (a bit under CUBE_FEEL.height). */
export const JUMP_APEX = Math.max(...NORMAL_ARC);

/**
 * A pad launch must clear the 3-unit wall: this is the time after take-off at
 * which the middle of the "high enough" window passes the wall's face.
 */
export const PAD_FACE_T = (() => {
  const arc = PAD_ARC;
  const clear = 2.8; // bottom of the cube must be this high when it meets the wall
  const first = arc.findIndex((h) => h >= clear);
  const last = arc.length - 1 - [...arc].reverse().findIndex((h) => h >= clear);
  return ((first + last) / 2 + 1) * DT;
})();

// ---- difficulty ------------------------------------------------------------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** 0 → 1 (never quite reaches 1). Drives pattern choice, gaps and gate sizes. */
export function difficultyAt(dist) {
  return dist <= 0 ? 0 : dist / (dist + 1300);
}

/** Forward speed in units / second. Eases from 9 up to 16. */
export function speedAt(dist) {
  const x = clamp(dist / 3200, 0, 1);
  return 9 + 7 * x * x * (3 - 2 * x);
}

/** Visual "stage" (palette changes every STAGE_LEN units). */
export const STAGE_LEN = 450;
export const stageAt = (dist) => Math.floor(Math.max(0, dist) / STAGE_LEN);

/** Distance part of the score. Counts in steps of 10. */
export const scoreAt = (x) => Math.floor(Math.max(0, x - START_X)) * 10;

// ---- coins -----------------------------------------------------------------
export const COIN_POINTS = 10; // every coin adds this to the final score
export const COIN_R = 0.3; // half size of a coin's pickup box (units)

/** What the player sees: distance score + coins. */
export const totalScore = (x, coins) => scoreAt(x) + coins * COIN_POINTS;

// ---- revives ---------------------------------------------------------------
// Coins buy a second chance after a crash. The first revive of a run costs
// REVIVE_BASE, every further one REVIVE_STEP more, up to REVIVE_MAX.
export const REVIVE_BASE = 100;
export const REVIVE_STEP = 50;
export const REVIVE_MAX = 250;
/** Price of the next revive when `used` have already been bought in this run. */
export const reviveCost = (used) =>
  Math.min(REVIVE_MAX, REVIVE_BASE + REVIVE_STEP * Math.max(0, Math.floor(used) || 0));
/** Seconds the player is untouchable after a revive (it ends later if still inside something). */
export const GHOST_TIME = 2;

// ---- advanced stages -------------------------------------------------------
// Stage indexes are 0-based (index 2 is shown on screen as "STAGE 3").
export const MIRROR_FROM_STAGE = 2; // portal that reverses the run direction
export const FLIP_FROM_STAGE = 3; // portal that turns the world upside down
export const BOTH_FROM_STAGE = 4; // ...and both at once
export const BUILD_FROM_STAGE = 6; // the road starts "building" ahead of you
export const VIEW_FLIP_TIME = 0.55; // seconds the view takes to flip

/**
 * From stage 7 on the path only exists a limited distance ahead of the
 * player (it is "built" as you run), so you see less of what is coming.
 * Returns that distance in units; Infinity before stage 7.
 */
export function lookAheadAt(dist) {
  if (stageAt(dist) < BUILD_FROM_STAGE) return Infinity;
  const start = BUILD_FROM_STAGE * STAGE_LEN;
  // 13 units at the start of stage 7, one unit less per stage, never below 8.5
  return Math.max(8.5, 13 - (dist - start) / STAGE_LEN);
}
