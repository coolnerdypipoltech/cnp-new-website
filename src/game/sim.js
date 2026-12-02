/**
 * Deterministic game simulation (no DOM, no rendering).
 *
 * `step(state, world, held)` advances the player by exactly DT seconds. Given
 * the same world seed and the same sequence of `held` values the result is
 * always identical — that is what makes the level tests (and, later, server
 * side score validation) possible.
 *
 * The player auto-runs to the right. Input is a single button:
 *   cube  press = jump (hold to keep jumping every time you land)
 *   ship  hold  = thrust up, release = fall
 *   ufo   each press = one hop, usable in mid-air
 */

import {
  BODY,
  CEIL_OFF,
  CEIL_Y,
  CORE,
  DT,
  PHYS,
  SPIKE_H,
  SPIKE_HW,
  START_X,
  speedAt,
} from "./config.js";

const near = []; // scratch buffer reused every step
const CEIL_EASE = 1 - Math.exp(-6 * DT);

export function createState() {
  const hh = BODY.cube.hh;
  return {
    tick: 0,
    x: START_X,
    y: hh,
    px: START_X, // previous step, used for collision decisions and rendering
    py: hh,
    vy: 0,
    speed: speedAt(0),
    mode: "cube",
    grounded: true,
    coyote: PHYS.coyote,
    buf: 0,
    prevHeld: false,
    ceil: CEIL_OFF,
    lastPortalX: -Infinity,
    lastPadX: -Infinity,
    dead: false,
    reason: null,
    // monotonic counters the renderer uses to trigger effects
    jumps: 0,
    pads: 0,
    portals: 0,
  };
}

export const cloneState = (s) => ({ ...s });

function die(s, reason) {
  s.dead = true;
  s.reason = reason;
  return s;
}

export function step(s, world, held) {
  if (s.dead) return s;

  s.tick++;
  s.px = s.x;
  s.py = s.y;
  const press = held && !s.prevHeld;
  s.prevHeld = held;

  const v = speedAt(s.x - START_X);
  s.speed = v;
  s.x += v * DT;

  const wasGrounded = s.grounded;
  s.grounded = false;

  // ---- vertical control ----------------------------------------------------
  const mode = s.mode;
  if (mode === "cube") {
    const P = PHYS.cube;
    s.coyote = wasGrounded ? PHYS.coyote : s.coyote - DT;
    s.buf = press ? PHYS.buffer : s.buf - DT;
    if (s.coyote > 0 && (held || s.buf > 0)) {
      s.vy = P.jump;
      s.coyote = 0;
      s.buf = 0;
      s.jumps++;
    }
    s.vy = Math.max(-P.maxFall, s.vy - P.g * DT);
  } else if (mode === "ship") {
    const P = PHYS.ship;
    s.vy += (held ? P.up : -P.down) * DT;
    s.vy = Math.min(P.vUp, Math.max(-P.vDown, s.vy));
  } else {
    const P = PHYS.ufo;
    if (press) {
      s.vy = P.hop;
      s.jumps++;
    }
    s.vy = Math.max(-P.maxFall, s.vy - P.g * DT);
  }
  s.y += s.vy * DT;

  // ---- ceiling (only exists while flying) ----------------------------------
  const { hw, hh } = BODY[mode];
  s.ceil += ((mode === "cube" ? CEIL_OFF : CEIL_Y) - s.ceil) * CEIL_EASE;
  if (s.y + hh > s.ceil) {
    s.y = s.ceil - hh;
    if (s.vy > 0) s.vy = 0;
  }

  // ---- solids: land on top, bonk underneath, crash on the sides -----------
  world.near(s.x - hw - 0.6, s.x + hw + 0.6, near);
  for (let i = 0; i < near.length; i++) {
    const o = near[i];
    if (o.t !== "floor" && o.t !== "block") continue;
    const top = o.y + o.h;
    const bot = o.y;
    const L = s.x - hw;
    const R = s.x + hw;
    const B = s.y - hh;
    const T = s.y + hh;
    if (R <= o.x || L >= o.x + o.w || B >= top || T <= bot) continue;

    if (s.vy <= 0) {
      if (s.py - hh >= top - 1e-4 || B >= top - PHYS.step) {
        s.y = top + hh;
        s.vy = 0;
        s.grounded = true;
        continue;
      }
    } else {
      if (s.py + hh <= bot + 1e-4 || T <= bot + PHYS.step) {
        s.y = bot - hh;
        s.vy = 0;
        continue;
      }
      if (B >= top - PHYS.step) continue; // scraping over a corner
    }
    return die(s, "crash");
  }

  if (s.y < -1.2) return die(s, "pit");

  // ---- hazards, pads and portals -------------------------------------------
  const cw = hw * CORE;
  const ch = hh * CORE;
  const cl = s.x - cw;
  const cr = s.x + cw;
  const cb = s.y - ch;
  const ct = s.y + ch;
  for (let i = 0; i < near.length; i++) {
    const o = near[i];
    if (o.t === "spike") {
      const cx = o.x + o.w / 2;
      const y0 = o.dir > 0 ? o.y : o.y + o.h - SPIKE_H;
      if (
        cr > cx - SPIKE_HW &&
        cl < cx + SPIKE_HW &&
        ct > y0 &&
        cb < y0 + SPIKE_H
      ) {
        return die(s, "spike");
      }
    } else if (o.t === "pad") {
      if (
        o.x > s.lastPadX &&
        cr > o.x &&
        cl < o.x + o.w &&
        cb < o.y + o.h &&
        ct > o.y
      ) {
        s.vy = PHYS.pad;
        s.coyote = 0;
        s.grounded = false;
        s.lastPadX = o.x;
        s.pads++;
      }
    } else if (o.t === "portal") {
      if (o.x > s.lastPortalX && s.x >= o.x) {
        s.lastPortalX = o.x;
        s.mode = o.mode;
        s.vy = 0;
        s.portals++;
      }
    }
  }
  return s;
}
