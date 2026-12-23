/**
 * The gates (mode, mirror and flip): the swirl in public/game/portal.riv. It
 * only changes the picture: a gate still triggers when the player crosses its x.
 */

import { RiveLoop } from "./riveLoop.js";

// The artboard, and where the middle of the swirl sits in it
const WIDTH = 200;
const HEIGHT = 1080;
const MIDDLE_X = 100;
const MIDDLE_Y = 498;

/** Game px per artboard unit: the swirl comes out about 125 x 285 px, the beam (it pulses) up to about 610. */
const SCALE = 0.72;

export class Portal extends RiveLoop {
  constructor() {
    // The looping clip, the swirl seen at an angle. The other one is a still front
    // view, and the file's state machine animates nothing.
    super({ name: "portal", artboard: "Portal animado", clip: 0, width: WIDTH, height: HEIGHT });
  }

  /**
   * Draw it with the swirl's middle on (x, y), at game time `time`. Nothing is
   * drawn below `floor`. Returns false while the file isn't there.
   */
  draw(ctx, x, y, floor, time) {
    const picture = this.frame(time);
    if (!picture) return false;
    const left = x - MIDDLE_X * SCALE;
    const top = y - MIDDLE_Y * SCALE;
    const height = Math.min(HEIGHT, (floor - top) / SCALE);
    ctx.drawImage(picture, 0, 0, WIDTH, height, left, top, WIDTH * SCALE, height * SCALE);
    return true;
  }
}
