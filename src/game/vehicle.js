/**
 * What Spark flies with (public/game/spark-vehicles.riv): the jetpack in the
 * hold-to-fly sections and the ship in the tap-to-hop ones.
 *
 * Each is driven by the file's own "State Machine 1": it loops, and its trigger
 * plays the click reaction once and blends back into the loop (a click that
 * arrives while one is still playing is ignored). Like Spark on the skateboard
 * it plays into a small canvas of its own, from the game's clock. The picture
 * only: the hitbox is still BODY in config.js.
 */

import { loadRive } from "./riveFile.js";

// By the game's mode: "ship" is hold-to-fly, "ufo" is tap-to-hop (the names say
// how they move, not what they look like).
// `middle`, `centre`: the point of the artboard that sits on the middle of the hitbox.
// `size`: against the scale of Spark on the skateboard (the flying saucer is drawn
// bigger, or the pilot inside it can hardly be made out).
const VEHICLES = {
  ship: { artboard: "Spark_jetpack_estado 3", middle: 252, centre: 237, size: 1 },
  ufo: { artboard: "Spark_Nave_estado 2", middle: 247, centre: 250, size: 1.2 },
};

const ART = 500; // both artboards are 500 x 500
/** Room left around the artboard in the small canvas: the ship's click shoots its flame well out of it. */
const MARGIN = 110;
/** Canvas pixels per artboard unit (each is drawn about 100 px wide). */
const RES = 0.64;

export class Vehicle {
  /** `mode`: "ship" or "ufo". */
  constructor(mode) {
    this.look = VEHICLES[mode];
    this.ready = false;
    this.destroyed = false;
    this.dirty = true;
    loadRive("spark-vehicles")
      .then((loaded) => this._setUp(loaded))
      .catch((err) => console.warn("Spark's vehicle did not load, showing the skateboard:", err));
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

  /** A fresh artboard, in its loop. */
  _restart() {
    const { rive, file } = this;
    this._free();
    this.artboard = file.artboardByName(this.look.artboard);
    this.machine = new rive.StateMachineInstance(this.artboard.stateMachineByIndex(0), this.artboard);
    // its only input (found by position: the two are named differently)
    this.trigger = this.machine.input(0).asTrigger();
    this.machine.advanceAndApply(0);
    this.dirty = true;
  }

  _free() {
    if (this.machine) this.machine.delete();
    if (this.artboard) this.artboard.delete();
    this.machine = this.artboard = this.trigger = null;
  }

  /** Back to the start of the loop (a new run). */
  reset() {
    if (this.ready) this._restart();
  }

  click() {
    if (this.ready) this.trigger.fire();
  }

  advance(dt) {
    if (!this.ready || dt <= 0) return;
    this.machine.advanceAndApply(dt);
    this.dirty = true;
  }

  /**
   * Draw it centred on (0, 0). `scale`: px per artboard unit of the skater.
   * Returns false while the file isn't there.
   */
  draw(ctx, scale) {
    if (!this.ready) return false;
    if (this.dirty) this._render();
    const { middle, centre, size } = this.look;
    const unit = scale * size;
    const side = (ART + 2 * MARGIN) * unit; // the canvas, margin and all
    ctx.drawImage(this.canvas, -(MARGIN + middle) * unit, -(MARGIN + centre) * unit, side, side);
    return true;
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
  }
}
