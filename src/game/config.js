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

export const PHYS = {
  cube: { g: 104, jump: 21.9, maxFall: 28 },
  ship: { up: 52, down: 40, vUp: 8.8, vDown: 9.5 },
  ufo: { g: 56, hop: 11.5, maxFall: 13 },
  pad: 29, // vertical launch speed of a jump pad
  step: 0.2, // corner forgiveness when climbing onto blocks
  coyote: 0.05, // seconds you can still jump after leaving an edge
  buffer: 0.09, // seconds a too-early tap is remembered
};

/**
 * Seconds a normal cube jump stays in the air (returning to the same height).
 * The 1.5 * DT accounts for the discrete integration (measured, see tests).
 */
export const AIR_TIME = (2 * PHYS.cube.jump) / PHYS.cube.g - 1.5 * DT;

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

/** Score shown to the player. Counts in steps of 10. */
export const scoreAt = (x) => Math.floor(Math.max(0, x - START_X)) * 10;
