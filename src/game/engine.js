/**
 * GameEngine: owns the canvas, the main loop and the game state machine.
 *
 *   menu ──start()──▶ playing ──death──▶ dead ──(DEATH_DELAY)──▶ onGameOver()
 *                      │  ▲                │  └─revive()──▶ countdown
 *                 pause()  resume()         └─start()/toMenu()
 *                      ▼  │
 *                    paused ──▶ countdown ──▶ playing
 *
 * It knows nothing about React or the DOM beyond the canvas: input arrives
 * through press()/release(), and state changes leave through callbacks.
 */

import {
  AIR_TIME,
  BODY,
  BUILD_FROM_STAGE,
  CAM_LEAD,
  COIN_POINTS,
  DT,
  FLOOR_Y,
  START_X,
  UNIT,
  VIEW_FLIP_TIME,
  VIEW_W,
  lookAheadAt,
  reviveCost,
  scoreAt,
  stageAt,
  totalScore,
} from "./config.js";
import { loadArt } from "./art.js";
import { World } from "./generator.js";
import { Renderer } from "./render.js";
import { randomSeed } from "./rng.js";
import { createState, revive as reviveSim, step } from "./sim.js";
import { Booster } from "./booster.js";
import { Portal } from "./portal.js";
import { Sound } from "./sound.js";
import { Spark } from "./spark.js";

const DEATH_DELAY = 0.95; // seconds of death animation before "game over"
const COUNTDOWN_SPEED = 1.25; // 3 → 0 in 2.4 s
const MAX_STEPS_PER_FRAME = 12;
const MAX_PARTICLES = 280;
const HOP_EVERY = 1.7; // seconds between the hops on the menu
const HOP_AIR = 0.45; // share of that time spent in the air
const ATTRACT_X = 170; // where it hops there: left of the title card, which starts at 323

const ACID = [226, 255, 13];
const WHITE = [255, 255, 255];
const GOLD = [255, 196, 0];
const SPARK_SHARDS = [[209, 66, 196], [246, 236, 228], [20, 168, 230]]; // board, star, wheels

const MODE_HINT = { ship: "HOLD TO FLY", ufo: "TAP TO HOVER" };
const VIEW_HINT = { mirror: "REVERSED! RUN THE OTHER WAY", flip: "UPSIDE DOWN!" };

export class GameEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ onState?: (s: string) => void,
   *           onGameOver?: (r: object) => void,
   *           touch?: boolean,
   *           reducedMotion?: boolean,
   *           sound?: boolean }} opts
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.spark = new Spark(); // the player's Rive animation
    this.hop = -1; // last menu hop it was told about
    this.gate = new Portal(); // the Rive portal that changes the mode
    this.booster = new Booster(); // the Rive jump pad
    this.renderer = new Renderer(this.ctx, loadArt(), this.spark, this.gate, this.booster);
    this.sound = new Sound({ on: opts.sound !== false }); // music and effects
    this.onState = opts.onState || (() => {});
    this.onGameOver = opts.onGameOver || (() => {});
    this.touch = !!opts.touch;
    this.reducedMotion = !!opts.reducedMotion;

    this.scale = 1;
    this.state = "menu";
    this.best = 0;
    this.totalCoins = 0; // lifetime coins from earlier runs (the HUD adds this run's)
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
    this.hudOn = true;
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
      document.fonts.load('400 20px "Horizon"').catch(() => {});
      document.fonts.load('600 32px "Montserrat"').catch(() => {});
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

  /** Music and effects, all on or all off (the pause menu's button). */
  setSound(on) {
    this.sound.setOn(on);
  }

  /** Show or hide the score / stage / best readout (the high score table has none). */
  setHud(on) {
    this.hudOn = !!on;
  }

  /** Lifetime coin total *before* the current run. */
  setTotalCoins(n) {
    this.totalCoins = Math.max(0, n | 0);
    this.bankedRun = 0;
  }

  /**
   * The lifetime total changed (this run's coins were banked, or some were
   * spent). `runCoins` of the current run are already inside `total`, so the HUD
   * stops adding those on top — coins picked up after a revive still count.
   */
  bankCoins(total, runCoins = this.sim ? this.sim.coins : 0) {
    this.totalCoins = Math.max(0, total | 0);
    this.bankedRun = Math.max(0, runCoins | 0);
  }

  /** What the next revive costs (it goes up with every revive bought this run). */
  reviveCost() {
    return reviveCost(this.revives);
  }

  /**
   * Second chance: bring the crashed player back where it died, untouchable for
   * a few seconds (see sim.revive). The caller has already taken the coins.
   * Resumes after a short "2, 1" countdown.
   */
  revive() {
    if (this.state !== "dead" || !this.sim) return false;
    reviveSim(this.sim);
    this.revives++;
    this.result = null;
    this.reported = false;
    this.deadT = 0;
    this.acc = 0;
    this.shake = 0;
    this.flash = this.reducedMotion ? 0 : 0.6;
    this.tilt = 0;
    this.spark.reset();
    this.clearInput();
    this.banner = { text: "REVIVED!", t: 1.8 };
    this._puff(this.sim.x, this.sim.y, 26, GOLD, 0.7);
    this.countdown = 2;
    this._setState("countdown");
    return true;
  }

  /** Begin a fresh run. */
  start(seed = randomSeed()) {
    this.sound.unlock(); // (called from a click or a key, which browsers want)
    this.sound.rewind(); // the song starts over with the run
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
    this.sound.unlock();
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
    this.sound.unlock(); // phones may put the audio to sleep: any tap wakes it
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
    this.spark.destroy();
    this.gate.destroy();
    this.booster.destroy();
    this.sound.destroy();
  }

  // ---- internals -----------------------------------------------------------

  _resetRunState() {
    this.acc = 0;
    this.tilt = 0;
    if (this.spark) this.spark.reset();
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
    this.prevMode = "cube";
    this.bankedRun = 0; // this run's coins already added to the lifetime total
    this.revives = 0; // revives bought in this run (they get more expensive)
    this.floaters = []; // "+10" labels
    // view: 1 = normal, -1 = reversed; animated through 0 by mAnim / fAnim
    this.view = { mirror: false, flip: false };
    this.mx = 1;
    this.fy = 1;
    this.mAnim = null;
    this.fAnim = null;
    this.result = null;
    this.renderer.setStage(0);
  }

  _setState(s) {
    if (this.state === s) return;
    this.state = s;
    // the song plays while a run is on: not on the menu, while paused or after a crash
    this.sound.setMusic(s === "playing" || s === "countdown");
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
    if (this.state === "playing" || this.state === "dead") this._advanceView(dt);
    if (this.state === "playing" || this.state === "menu") {
      const { sim } = this;
      // the ollie waits in the air while the cube is still falling
      const airborne = this.state === "playing" && sim.mode === "cube" && !sim.grounded;
      this.spark.advance(dt, airborne, sim ? sim.mode : "cube");
    }
    if (this.state === "menu") {
      const hop = Math.floor(this.time / HOP_EVERY);
      if (hop !== this.hop) {
        this.hop = hop;
        this.spark.jump(HOP_AIR * HOP_EVERY);
      }
    }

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
    const wasGrounded = sim.grounded;
    const fallSpeed = -sim.vy;
    const press = held && !sim.prevHeld;
    step(sim, world, held);
    // flying, every press gets the vehicle's own reaction
    if (press && sim.mode !== "cube") this.spark.click(sim.mode);

    // landing thud: a burst of dust, bigger for harder landings
    if (sim.mode === "cube" && !wasGrounded && sim.grounded && fallSpeed > 8) {
      this._dust(sim.x - 0.2, sim.y - BODY.cube.hh, Math.min(8, 3 + Math.floor(fallSpeed / 8)));
    }

    // Spark leans with the way it is going; level while it rolls on something
    let lean = 0;
    if (sim.mode === "ship") lean = -Math.atan2(sim.vy, sim.speed * 1.2) * 0.8;
    else if (!sim.grounded) lean = -sim.vy * 0.016;
    const most = sim.mode === "ship" ? 0.55 : 0.28;
    this.tilt += (Math.max(-most, Math.min(most, lean)) - this.tilt) * Math.min(1, 18 * DT);

    // events from the simulation
    const c = this.counters;
    if (sim.jumps !== c.jumps) {
      c.jumps = sim.jumps;
      this.sound.play("jump"); // a jump, or a hop of the ship
      this.spark.jump(AIR_TIME);
      if (sim.mode === "cube") this._dust(sim.x - 0.3, sim.y - BODY.cube.hh, 6);
      if (this.hint && this.runs <= 3 && this.hint.text.includes("JUMP")) this.hint.t = Math.min(this.hint.t, 0.5);
    }
    if (sim.pads !== c.pads) {
      c.pads = sim.pads;
      this.sound.play("jump");
      this.spark.jump(AIR_TIME);
      this.flash = Math.max(this.flash, 0.25);
      this._puff(sim.x, sim.y - 0.3, 14, ACID);
    }
    if (sim.portals !== c.portals) {
      c.portals = sim.portals;
      this.flash = Math.max(this.flash, 0.55);
      this._puff(sim.x, sim.y, 22, WHITE);
      if (sim.mode !== this.prevMode) {
        this.prevMode = sim.mode;
        this._hintOnce(`mode:${sim.mode}`, MODE_HINT[sim.mode]);
      }
      this._syncView(sim);
    }
    if (sim.pickups.length) this._collect(sim.pickups);

    // running dust (the ship and the jetpack have flames of their own)
    this.trailT += DT;
    if (this.trailT >= 0.035) {
      this.trailT = 0;
      if (sim.mode === "cube" && sim.grounded) {
        this._dust(sim.x - 0.45, sim.y - BODY.cube.hh, 1);
      }
    }

    // stage change
    const stage = stageAt(sim.x - START_X);
    if (stage !== this.lastStage) {
      this.lastStage = stage;
      this.renderer.setStage(stage);
      this.banner = { text: `STAGE ${stage + 1}`, t: 1.8 };
      if (stage === BUILD_FROM_STAGE) this._hintOnce("build", "THE ROAD BUILDS AS YOU RUN");
    }
  }

  /** Show a hint the first time something new happens (once per page visit). */
  _hintOnce(key, text) {
    if (!text || this.seenHints.has(key)) return;
    this.seenHints.add(key);
    this.hint = { text, t: 3 };
  }

  // ---- mirror / flip view -------------------------------------------------

  /** A view portal was crossed: start the flip animation for whatever changed. */
  _syncView(sim) {
    const v = this.view;
    if (sim.mirror !== v.mirror) {
      v.mirror = sim.mirror;
      this._animate("mAnim", "mx", sim.mirror ? -1 : 1);
      if (sim.mirror) this._hintOnce("view:mirror", VIEW_HINT.mirror);
    }
    if (sim.flip !== v.flip) {
      v.flip = sim.flip;
      this._animate("fAnim", "fy", sim.flip ? -1 : 1);
      if (sim.flip) this._hintOnce("view:flip", VIEW_HINT.flip);
    }
  }

  _animate(animKey, valueKey, to) {
    if (this.reducedMotion) {
      this[valueKey] = to;
      this[animKey] = null;
    } else {
      this[animKey] = { t: 0, from: this[valueKey], to };
    }
  }

  _advanceView(dt) {
    for (const [animKey, valueKey] of [["mAnim", "mx"], ["fAnim", "fy"]]) {
      const a = this[animKey];
      if (!a) continue;
      a.t = Math.min(1, a.t + dt / VIEW_FLIP_TIME);
      const e = 0.5 - 0.5 * Math.cos(a.t * Math.PI); // ease in-out
      this[valueKey] = a.from + (a.to - a.from) * e;
      if (a.t >= 1) this[animKey] = null;
    }
  }

  // ---- coins ----------------------------------------------------------------

  /** The sim picked up coins this step: hide them, pop a "+10", chime and sparkle. */
  _collect(ids) {
    const { sim, world } = this;
    this.sound.play("coin");
    const near = world.near(sim.x - 2, sim.x + 2, this._coinScratch || (this._coinScratch = []));
    for (let i = 0; i < near.length; i++) {
      const o = near[i];
      if (o.t !== "coin" || !ids.includes(o.id)) continue;
      o.taken = true; // the renderer skips it from now on
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      this._puff(cx, cy, 7, GOLD, 0.4);
      if (this.floaters.length >= 8) this.floaters.shift();
      this.floaters.push({ x: cx, y: cy, text: `+${COIN_POINTS}`, life: 0.8, max: 0.8 });
    }
  }

  _die() {
    const { sim } = this;
    this.result = {
      score: totalScore(sim.x, sim.coins), // distance + coins, what the leaderboard uses
      distanceScore: scoreAt(sim.x),
      coins: sim.coins,
      distance: Math.max(0, sim.x - START_X),
      stage: stageAt(sim.x - START_X),
      seed: this.seed,
      reason: sim.reason,
      revives: this.revives,
    };
    this.clearInput();
    this.sound.play("death");
    if (!this.reducedMotion) {
      this.shake = 1;
      this.flash = 0.7;
    }
    this.deadT = 0;
    this.reported = false;
    // burst of shards in the player's colours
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
        c: SPARK_SHARDS[i % 3],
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
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      if ((this.floaters[i].life -= dt) <= 0) this.floaters.splice(i, 1);
    }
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
    f.hud = this.hudOn;
    f.mx = this.mx;
    f.fy = this.fy;
    f.floaters = this.floaters;

    if (!sim) {
      // menu: attract mode (ground scrolls, Spark hops on the spot)
      f.attract = true;
      f.camX = this.time * 8;
      f.speed = 9;
      f.alpha = 0;
      f.sim = null;
      const phase = (this.time % HOP_EVERY) / HOP_EVERY;
      const p = Math.min(1, phase / HOP_AIR);
      const hop = phase < HOP_AIR ? 4 * p * (1 - p) : 0;
      f.attractX = ATTRACT_X;
      f.attractY = FLOOR_Y - BODY.cube.hh * UNIT - hop * 2.2 * UNIT;
      f.attractLean = phase < HOP_AIR ? -0.18 * (1 - 2 * p) : 0;
      f.score = 0;
      f.dist = 0;
      f.stage = 0;
      f.coins = 0;
      f.totalCoins = this.totalCoins;
      f.buildX = Infinity;
    } else {
      f.attract = false;
      f.sim = sim;
      f.world = this.world;
      f.alpha = this.state === "playing" ? Math.min(1, this.acc / DT) : 0;
      const x = sim.px + (sim.x - sim.px) * f.alpha;
      f.camX = x - CAM_LEAD;
      f.speed = sim.speed;
      f.tilt = this.tilt;
      f.score = totalScore(sim.x, sim.coins);
      f.dist = Math.max(0, sim.x - START_X);
      f.stage = stageAt(f.dist);
      f.coins = sim.coins;
      f.totalCoins = this.totalCoins + Math.max(0, sim.coins - this.bankedRun);
      // from stage 7 the road is only built a limited distance ahead of the player
      f.buildX = f.camX + CAM_LEAD + lookAheadAt(f.dist);
    }
    this.renderer.draw(f);
  }
}
