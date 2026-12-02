/**
 * GameEngine: owns the canvas, the main loop and the game state machine.
 *
 *   menu ──start()──▶ playing ──death──▶ dead ──(DEATH_DELAY)──▶ onGameOver()
 *                      │  ▲                │
 *                 pause()  resume()         └─start()/toMenu()
 *                      ▼  │
 *                    paused ──▶ countdown ──▶ playing
 *
 * It knows nothing about React or the DOM beyond the canvas: input arrives
 * through press()/release(), and state changes leave through callbacks.
 */

import {
  BODY,
  CAM_LEAD,
  DT,
  FLOOR_Y,
  START_X,
  UNIT,
  VIEW_W,
  scoreAt,
  stageAt,
} from "./config.js";
import { World } from "./generator.js";
import { Renderer } from "./render.js";
import { randomSeed } from "./rng.js";
import { createState, step } from "./sim.js";

const DEATH_DELAY = 0.95; // seconds of death animation before "game over"
const COUNTDOWN_SPEED = 1.25; // 3 → 0 in 2.4 s
const MAX_STEPS_PER_FRAME = 12;
const MAX_PARTICLES = 280;
const HALF_PI = Math.PI / 2;

const ACID = [226, 255, 13];
const WHITE = [255, 255, 255];
const INK = [10, 6, 24];

const MODE_HINT = { ship: "HOLD TO FLY", ufo: "TAP TO HOVER" };

export class GameEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ onState?: (s: string) => void,
   *           onGameOver?: (r: object) => void,
   *           touch?: boolean,
   *           reducedMotion?: boolean }} opts
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.renderer = new Renderer(this.ctx);
    this.onState = opts.onState || (() => {});
    this.onGameOver = opts.onGameOver || (() => {});
    this.touch = !!opts.touch;
    this.reducedMotion = !!opts.reducedMotion;

    this.scale = 1;
    this.state = "menu";
    this.best = 0;
    this.time = 0;
    this.runs = 0;
    this.seenHints = new Set();

    this.sources = new Set();
    this.queuedPress = false;

    this.world = null;
    this.sim = null;
    this.particles = [];
    this._resetRunState();

    this.destroyed = false;
    this.last = performance.now();
    this._frame = this._frame.bind(this);
    this._onVisibility = () => {
      if (document.hidden) this.pause();
    };
    this._onBlur = () => this.pause();
    document.addEventListener("visibilitychange", this._onVisibility);
    window.addEventListener("blur", this._onBlur);
    if (document.fonts && document.fonts.load) {
      // make sure the display font is ready for canvas text
      document.fonts.load('700 20px "Horizon"').catch(() => {});
    }
    this.raf = requestAnimationFrame(this._frame);
  }

  // ---- public API ----------------------------------------------------------

  resize(cssW, cssH, dpr = 1) {
    const d = Math.min(2, Math.max(1, dpr));
    this.canvas.width = Math.max(1, Math.round(cssW * d));
    this.canvas.height = Math.max(1, Math.round(cssH * d));
    this.scale = this.canvas.width / VIEW_W;
  }

  setBest(score) {
    this.best = Math.max(0, score | 0);
  }

  /** Begin a fresh run. */
  start(seed = randomSeed()) {
    this.seed = seed;
    this.world = new World(seed);
    this.world.ensure(START_X + 100);
    this.sim = createState();
    this.particles.length = 0;
    this._resetRunState();
    this.clearInput();
    this.runs++;
    if (this.runs <= 3) {
      this.hint = {
        text: this.touch ? "TAP TO JUMP" : "SPACE / CLICK TO JUMP",
        t: 3.2,
      };
    }
    this._setState("playing");
  }

  pause() {
    if (this.state !== "playing" && this.state !== "countdown") return;
    this.clearInput();
    this.countdown = 0;
    this._setState("paused");
  }

  resume() {
    if (this.state !== "paused") return;
    this.clearInput();
    this.countdown = 3;
    this._setState("countdown");
  }

  toMenu() {
    this.clearInput();
    this.world = null;
    this.sim = null;
    this.particles.length = 0;
    this._resetRunState();
    this._setState("menu");
  }

  press(source = "default") {
    if (this.state !== "playing") return;
    this.sources.add(source);
    this.queuedPress = true;
  }

  release(source = "default") {
    this.sources.delete(source);
  }

  clearInput() {
    this.sources.clear();
    this.queuedPress = false;
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this._onVisibility);
    window.removeEventListener("blur", this._onBlur);
  }

  // ---- internals -----------------------------------------------------------

  _resetRunState() {
    this.acc = 0;
    this.rot = 0;
    this.shake = 0;
    this.flash = 0;
    this.banner = null;
    this.hint = null;
    this.countdown = 0;
    this.deadT = 0;
    this.reported = false;
    this.lastStage = 0;
    this.trailT = 0;
    this.pruneT = 0;
    this.counters = { jumps: 0, pads: 0, portals: 0 };
    this.result = null;
    this.renderer.setStage(0);
  }

  _setState(s) {
    if (this.state === s) return;
    this.state = s;
    this.onState(s);
  }

  _frame(now) {
    if (this.destroyed) return;
    this.raf = requestAnimationFrame(this._frame);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this._update(dt);
    this._draw();
  }

  _update(dt) {
    this.time += dt;
    this.renderer.update(dt);
    if (this.state === "playing") {
      // on-screen messages only run down while the game is actually running
      if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;
      if (this.hint && (this.hint.t -= dt) <= 0) this.hint = null;
    }
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.flash = Math.max(0, this.flash - dt * 2.6);

    switch (this.state) {
      case "playing":
        this._advance(dt);
        break;
      case "countdown":
        this.countdown -= dt * COUNTDOWN_SPEED;
        if (this.countdown <= 0) {
          this.countdown = 0;
          this.acc = 0;
          this._setState("playing");
        }
        break;
      case "dead":
        this.deadT += dt;
        if (!this.reported && this.deadT >= DEATH_DELAY) {
          this.reported = true;
          this.onGameOver(this.result);
        }
        break;
      default:
        break;
    }
    this._updateParticles(dt);
  }

  _advance(dt) {
    const { sim, world } = this;
    world.ensure(sim.x + 70);
    this.acc += dt;
    let n = 0;
    while (this.acc >= DT && n < MAX_STEPS_PER_FRAME) {
      this._tick();
      this.acc -= DT;
      n++;
      if (sim.dead) {
        this._die();
        return;
      }
    }
    if (n === MAX_STEPS_PER_FRAME) this.acc = 0; // too slow: drop time, don't spiral
    this.pruneT += dt;
    if (this.pruneT > 2) {
      this.pruneT = 0;
      world.prune(sim.x - 30);
    }
  }

  _tick() {
    const { sim, world } = this;
    const held = this.sources.size > 0 || this.queuedPress;
    this.queuedPress = false;
    step(sim, world, held);

    // visual rotation of the cube
    if (sim.mode === "cube") {
      if (!sim.grounded) this.rot += (Math.PI / 0.41) * DT;
      else {
        const target = Math.round(this.rot / HALF_PI) * HALF_PI;
        this.rot += (target - this.rot) * Math.min(1, 28 * DT);
      }
      if (this.rot > 50) this.rot -= Math.floor(this.rot / (Math.PI * 2)) * Math.PI * 2;
    } else {
      this.rot = 0;
    }

    // events from the simulation
    const c = this.counters;
    if (sim.jumps !== c.jumps) {
      c.jumps = sim.jumps;
      if (sim.mode === "cube") this._dust(sim.x - 0.3, sim.y - BODY.cube.hh, 6);
      else this._puff(sim.x - 0.2, sim.y - 0.2, 4, WHITE);
      if (this.hint && this.runs <= 3 && this.hint.text.includes("JUMP")) this.hint.t = Math.min(this.hint.t, 0.5);
    }
    if (sim.pads !== c.pads) {
      c.pads = sim.pads;
      this.flash = Math.max(this.flash, 0.25);
      this._puff(sim.x, sim.y - 0.3, 14, ACID);
    }
    if (sim.portals !== c.portals) {
      c.portals = sim.portals;
      this.flash = Math.max(this.flash, 0.55);
      this._puff(sim.x, sim.y, 22, WHITE);
      const text = MODE_HINT[sim.mode];
      if (text && !this.seenHints.has(sim.mode)) {
        this.seenHints.add(sim.mode);
        this.hint = { text, t: 3 };
      }
    }

    // continuous particles (running dust / engine flames)
    this.trailT += DT;
    if (this.trailT >= 0.035) {
      this.trailT = 0;
      if (sim.mode === "cube" && sim.grounded) {
        this._dust(sim.x - 0.45, sim.y - BODY.cube.hh, 1);
      } else if (sim.mode === "ship") {
        this._flame(sim.x - 0.55, sim.y - 0.05);
      } else if (sim.mode === "ufo") {
        this._puff(sim.x - 0.4, sim.y - 0.1, 1, WHITE, 0.4);
      }
    }

    // stage change
    const stage = stageAt(sim.x - START_X);
    if (stage !== this.lastStage) {
      this.lastStage = stage;
      this.renderer.setStage(stage);
      this.banner = { text: `STAGE ${stage + 1}`, t: 1.8 };
    }
  }

  _die() {
    const { sim } = this;
    this.result = {
      score: scoreAt(sim.x),
      distance: Math.max(0, sim.x - START_X),
      stage: stageAt(sim.x - START_X),
      seed: this.seed,
      reason: sim.reason,
    };
    this.clearInput();
    if (!this.reducedMotion) {
      this.shake = 1;
      this.flash = 0.7;
    }
    this.deadT = 0;
    this.reported = false;
    // burst of cube-coloured shards
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 9;
      this._spawn({
        x: sim.x,
        y: sim.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp + 2,
        g: 22,
        life: 0.7 + Math.random() * 0.7,
        size: 8 + Math.random() * 16,
        c: i % 3 === 0 ? INK : i % 3 === 1 ? ACID : WHITE,
        rot: Math.random() * 3,
        vr: (Math.random() - 0.5) * 12,
        shrink: true,
      });
    }
    this._setState("dead");
  }

  // ---- particles -----------------------------------------------------------

  _spawn(p) {
    p.max = p.life;
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push(p);
  }

  _dust(x, y, n) {
    for (let i = 0; i < n; i++) {
      this._spawn({
        x: x + (Math.random() - 0.5) * 0.3,
        y: y + 0.05,
        vx: -1.5 - Math.random() * 3,
        vy: 0.6 + Math.random() * 2,
        g: 4,
        life: 0.35 + Math.random() * 0.2,
        size: 7 + Math.random() * 7,
        c: WHITE,
        shrink: true,
      });
    }
  }

  _flame(x, y) {
    this._spawn({
      x,
      y: y + (Math.random() - 0.5) * 0.2,
      vx: -4 - Math.random() * 3,
      vy: (Math.random() - 0.5) * 1.5,
      g: 0,
      life: 0.3,
      size: 10 + Math.random() * 8,
      c: Math.random() < 0.5 ? ACID : [249, 92, 75],
      shrink: true,
    });
  }

  _puff(x, y, n, c, life = 0.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 5;
      this._spawn({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        g: 0,
        life: life * (0.6 + Math.random() * 0.6),
        size: 7 + Math.random() * 8,
        c,
        shrink: true,
      });
    }
  }

  _updateParticles(dt) {
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      p.vy -= (p.g || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.vr) p.rot += p.vr * dt;
    }
  }

  // ---- drawing -------------------------------------------------------------

  _draw() {
    const { ctx } = this;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    const sim = this.sim;
    const shakeAmp = this.reducedMotion ? 0 : this.shake * this.shake * 14;
    const f = this._frameData || (this._frameData = {});
    f.time = this.time;
    f.particles = this.particles;
    f.flash = this.reducedMotion ? 0 : this.flash;
    f.shakeX = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;
    f.shakeY = shakeAmp ? (Math.random() - 0.5) * shakeAmp : 0;
    const showText = this.state === "playing";
    f.banner = showText ? this.banner : null;
    f.hint = showText ? this.hint : null;
    f.countdown = this.state === "countdown" ? this.countdown : 0;
    f.best = this.best;

    if (!sim) {
      // menu: attract mode (ground scrolls, the cube hops on the spot)
      f.attract = true;
      f.camX = this.time * 8;
      f.speed = 9;
      f.alpha = 0;
      f.sim = null;
      const phase = (this.time % 1.7) / 1.7;
      const p = Math.min(1, phase / 0.45);
      const hop = phase < 0.45 ? 4 * p * (1 - p) : 0;
      f.attractX = CAM_LEAD * UNIT;
      f.attractY = FLOOR_Y - BODY.cube.hh * UNIT - hop * 2.2 * UNIT;
      f.attractRot = phase < 0.45 ? p * Math.PI : Math.PI;
      f.score = 0;
      f.dist = 0;
      f.stage = 0;
    } else {
      f.attract = false;
      f.sim = sim;
      f.world = this.world;
      f.alpha = this.state === "playing" ? Math.min(1, this.acc / DT) : 0;
      const x = sim.px + (sim.x - sim.px) * f.alpha;
      f.camX = x - CAM_LEAD;
      f.speed = sim.speed;
      f.rot = this.rot;
      f.score = scoreAt(sim.x);
      f.dist = Math.max(0, sim.x - START_X);
      f.stage = stageAt(f.dist);
    }
    this.renderer.draw(f);
  }
}
