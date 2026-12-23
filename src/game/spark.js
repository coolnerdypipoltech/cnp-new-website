/**
 * The player: Spark on a skateboard (public/game/spark.riv, a Rive file).
 *
 * The animation plays into its own small canvas and the renderer stamps that
 * into the game canvas, so the mirror / flip views, the tilt and the ghost
 * flicker apply to it like to everything else. It only changes the picture: the
 * hitbox is still BODY in config.js. The file and the Rive runtime take a moment
 * to arrive (about 1 MB), so until then (or if they can't) a still picture of
 * the riding pose stands in: public/game/spark.webp, framed like the small canvas.
 *
 * It is driven from the game's own clock so that pausing the game pauses the
 * animation.
 *
 * In the flying sections Spark changes to a vehicle instead (vehicle.js).
 */

import { loadRive } from "./riveFile.js";
import { Vehicle } from "./vehicle.js";

const ARTBOARD = "Spark";
// The file's two clips are played straight, not through its "State Machine 1":
// that one blends most of the jump away into the riding loop and drops any jump
// that comes less than ~0.7 s after the last. The clips have no names, hence the
// positions (the third one, "Timeline 1", is a still front view and isn't used).
const OLLIE_CLIP = 0; // the jump, played once
const RIDE_CLIP = 1; // rolling along, looped

// Where the figure sits in its 500 x 500 artboard (measured standing on the board)
const ART = 500;
const MIDDLE = 248; // middle of the figure, across
const TIP = 40; // tip of the star
const WHEELS = 466; // bottom of the wheels

/** Room left around the artboard in the small canvas: the jump pose reaches past its top. */
const MARGIN = 40;
/** Canvas pixels per artboard unit (the figure is drawn about 85 px tall). */
const RES = 0.64;

/** Where the ollie waits while the player is still falling (share of the clip): arms out, board level. */
const HOLD = 0.86;
/** Seconds to blend from riding into the ollie, and back. */
const BLEND_IN = 0.05;
const BLEND_OUT = 0.1;

export class Spark {
  constructor() {
    this.still = new Image();
    this.still.src = `${process.env.PUBLIC_URL || ""}/game/spark.webp`;
    this.ready = false;
    this.destroyed = false;
    this.jumping = false;
    this.t = 0; // seconds into the ollie
    this.mix = 0; // how much of the ollie shows over the riding loop, 0..1
    this.rate = 1; // ollie playback speed
    this.dirty = true;
    this.vehicles = { ship: new Vehicle("ship"), ufo: new Vehicle("ufo") };
    loadRive("spark")
      .then((loaded) => this._setUp(loaded))
      .catch((err) => console.warn("Spark did not load, showing its still picture:", err));
  }

  _setUp({ rive, file }) {
    if (this.destroyed) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.round((ART + 2 * MARGIN) * RES);
    this.rive = rive;
    this.file = file;
    this.canvas = canvas;
    this.renderer = rive.makeRenderer(canvas);
    this._restart();
    this.ready = true;
  }

  /** A fresh artboard, rolling along. */
  _restart() {
    const { rive, file } = this;
    this._free();
    this.artboard = file.artboardByName(ARTBOARD);
    const instance = (clip) => new rive.LinearAnimationInstance(clip, this.artboard);
    const ollie = this.artboard.animationByIndex(OLLIE_CLIP);
    this.length = ollie.duration / ollie.fps; // seconds (the instance doesn't have these)
    this.ollie = instance(ollie);
    this.ride = instance(this.artboard.animationByIndex(RIDE_CLIP));
    this.jumping = false;
    this.t = 0;
    this.mix = 0;
    this._pose(0);
  }

  _pose(dt) {
    // The ollie moves things the loop doesn't (the glasses, the mouth), which would
    // stay wherever a jump left them: put those back at rest first, every time.
    this.ollie.time = 0;
    this.ollie.apply(1);
    this.ride.apply(1);
    if (this.mix > 0) {
      this.ollie.time = this.t;
      this.ollie.apply(this.mix); // over the loop
    }
    this.artboard.advance(dt);
    this.dirty = true;
  }

  _free() {
    if (this.ride) this.ride.delete();
    if (this.ollie) this.ollie.delete();
    if (this.artboard) this.artboard.delete();
    this.ride = this.ollie = this.artboard = null;
  }

  /** Back to rolling (a new run). */
  reset() {
    if (this.ready) this._restart();
    Object.values(this.vehicles).forEach((v) => v.reset());
  }

  /** A click while flying: the vehicle of `mode` reacts to it. */
  click(mode) {
    const vehicle = this.vehicles[mode];
    if (vehicle) vehicle.click();
  }

  /** Ollie: the file's jump, sped up or slowed down to take `airTime` seconds, like the player's. */
  jump(airTime) {
    if (!this.ready) return;
    this.t = 0;
    this.jumping = true;
    this.rate = this.length / airTime;
  }

  /**
   * `airborne`: the player hasn't landed yet, so the ollie must not finish.
   * `mode`: the player's, so that its vehicle (if it has one) plays too.
   */
  advance(dt, airborne, mode) {
    const vehicle = this.vehicles[mode];
    if (vehicle) vehicle.advance(dt);
    if (!this.ready || dt <= 0) return;
    this.ride.advance(dt);
    let target = 0;
    if (this.jumping) {
      const hold = this.length * HOLD;
      // once past the holding pose it has landed, and runs out to the end
      const waiting = airborne && this.t <= hold;
      this.t = Math.min(this.t + dt * this.rate, waiting ? hold : this.length);
      if (waiting || this.t < hold) target = 1; // afterwards it blends back into the loop
    }
    this.mix =
      target > this.mix
        ? Math.min(target, this.mix + dt / BLEND_IN)
        : Math.max(target, this.mix - dt / BLEND_OUT);
    if (this.jumping && this.mix === 0 && this.t >= this.length) this.jumping = false;
    this._pose(dt);
  }

  /**
   * Draw the vehicle of `mode` centred on (0, 0), to go with the skater drawn
   * `tall` px high. False if there is none (or it isn't there yet): draw the
   * skater then.
   */
  drawVehicle(ctx, mode, tall) {
    const vehicle = this.vehicles[mode];
    return vehicle ? vehicle.draw(ctx, tall / (WHEELS - TIP)) : false;
  }

  /**
   * Draw it `tall` px high (tip of the star to the bottom of the wheels), with
   * the wheels on `y` and its middle on `x`.
   */
  draw(ctx, x, y, tall) {
    let picture = this.still.complete && this.still.naturalWidth ? this.still : null;
    if (this.ready) {
      if (this.dirty) this._render();
      picture = this.canvas;
    }
    if (!picture) return;
    const k = tall / (WHEELS - TIP); // game px per artboard unit
    const size = (ART + 2 * MARGIN) * k;
    ctx.drawImage(picture, x - (MARGIN + MIDDLE) * k, y - (MARGIN + WHEELS) * k, size, size);
  }

  _render() {
    const { rive, renderer, artboard } = this;
    const from = MARGIN * RES;
    const to = (MARGIN + ART) * RES;
    renderer.clear();
    renderer.save();
    renderer.align(
      rive.Fit.contain,
      rive.Alignment.center,
      { minX: from, minY: from, maxX: to, maxY: to },
      artboard.bounds,
    );
    artboard.draw(renderer);
    renderer.restore();
    rive.resolveAnimationFrame(); // draw now: the game canvas needs it this frame
    this.dirty = false;
  }

  destroy() {
    this.destroyed = true;
    this.ready = false;
    this._free();
    if (this.renderer && this.renderer.delete) this.renderer.delete();
    this.renderer = null;
    Object.values(this.vehicles).forEach((v) => v.destroy());
  }
}
