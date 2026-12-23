/**
 * A scenery animation: one clip of a Rive file (public/game/<name>.riv) played
 * round and round into its own small canvas, which the renderer stamps into the
 * game, so the mirror / flip views and the build-up apply to it too. Every copy
 * on screen shows the same frame.
 */

import { loadRive } from "./riveFile.js";

export class RiveLoop {
  /** `clip` is the position of the looping one (the clips have no names). */
  constructor({ name, artboard, clip, width, height }) {
    this.width = width; // one canvas pixel per artboard unit
    this.height = height;
    this.ready = false;
    this.destroyed = false;
    this.at = null; // game time of the frame in the canvas
    loadRive(name)
      .then((loaded) => this._setUp(loaded, artboard, clip))
      .catch((err) => console.warn(`${name}.riv did not load, drawing the plain shape:`, err));
  }

  _setUp({ rive, file }, artboard, clip) {
    if (this.destroyed) return;
    const canvas = document.createElement("canvas");
    canvas.width = this.width;
    canvas.height = this.height;
    this.rive = rive;
    this.canvas = canvas;
    this.renderer = rive.makeRenderer(canvas);
    this.artboard = file.artboardByName(artboard);
    const animation = this.artboard.animationByIndex(clip);
    this.length = animation.duration / animation.fps; // seconds
    this.loop = new rive.LinearAnimationInstance(animation, this.artboard);
    this.ready = true;
  }

  /** The canvas holding the frame for game time `time`, or null while the file isn't there. */
  frame(time) {
    if (!this.ready) return null;
    if (time !== this.at) this._render(time);
    return this.canvas;
  }

  _render(time) {
    const { rive, renderer, artboard, loop } = this;
    loop.time = time % this.length;
    loop.apply(1);
    artboard.advance(this.at === null ? 0 : Math.max(0, time - this.at));
    renderer.clear();
    renderer.save();
    renderer.align(
      rive.Fit.contain,
      rive.Alignment.center,
      { minX: 0, minY: 0, maxX: this.width, maxY: this.height },
      artboard.bounds,
    );
    artboard.draw(renderer);
    renderer.restore();
    rive.resolveAnimationFrame(); // draw now: the game canvas needs it this frame
    this.at = time;
  }

  destroy() {
    this.destroyed = true;
    this.ready = false;
    if (this.loop) this.loop.delete();
    if (this.artboard) this.artboard.delete();
    if (this.renderer && this.renderer.delete) this.renderer.delete();
    this.loop = this.artboard = this.renderer = null;
  }
}
