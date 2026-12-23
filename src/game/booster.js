/**
 * The jump pads: the launcher in public/game/booster.riv. It only changes the
 * picture: the pad still triggers on its own 1 x 0.25 hitbox.
 */

import { RiveLoop } from "./riveLoop.js";

// The artboard, and where the launcher sits in it
const ART = 250;
const MIDDLE = 125.5; // middle of the disc, across
const FOOT = 236; // its lowest point
const DISC = 233; // its width

/** Width of the disc on screen, a little over the pad's block (64 px). */
const WIDE = 84;
/** The floor art is seen from a little above: the disc's front sits this far below the walking line (px). */
const SINK = 12;

export class Booster extends RiveLoop {
  constructor() {
    // clip 0: the arrows bob and a ring keeps rising off it (the other clip is a still)
    super({ name: "booster", artboard: "Artboard 1", clip: 0, width: ART, height: ART });
  }

  /**
   * Draw it standing on the walking line `floor`, centred on `x`, at game time
   * `time`. Returns false while the file isn't there.
   */
  draw(ctx, x, floor, time) {
    const picture = this.frame(time);
    if (!picture) return false;
    const k = WIDE / DISC; // game px per artboard unit
    ctx.drawImage(picture, x - MIDDLE * k, floor + SINK - FOOT * k, ART * k, ART * k);
    return true;
  }
}
