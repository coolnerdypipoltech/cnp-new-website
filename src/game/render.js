/**
 * Canvas renderer. Everything is a simple shape on purpose (placeholder art):
 * swap the draw* methods for sprites later without touching the game logic.
 *
 * Draws in logical coordinates (VIEW_W x VIEW_H); the engine scales the
 * context to the real canvas size.
 */

import {
  BODY,
  CEIL_Y,
  COIN_R,
  FLOOR_Y,
  STAGE_LEN,
  UNIT,
  VIEW_H,
  VIEW_W,
} from "./config.js";
import { CEIL_H, CEIL_LINE, FLOOR_H, FLOOR_LINE, ISLAND, PLATFORMS, SKINS, SOIL_BLEND, TURF, isLoaded } from "./art.js";

const FONT = '"Horizon", "Arial Black", Impact, sans-serif';
const NUM = '"Montserrat", system-ui, sans-serif'; // HUD numbers (Figma: Montserrat SemiBold)
const HUD_LABEL = "#fff";
const HUD_WHITE = "#fffefe";
const HUD_LIME = "#e3fc81";
const ACID = [226, 255, 13];
const INK = [10, 6, 24];

// Per-stage palettes, built from the CNP brand colours. [r, g, b]
const PALETTES = [
  {
    bgTop: [22, 8, 56], bgBot: [62, 26, 140], glow: [130, 12, 234],
    block: [12, 6, 34], edge: [140, 124, 255], spike: [249, 92, 75], spikeEdge: [255, 214, 205],
  },
  {
    bgTop: [2, 26, 18], bgBot: [0, 96, 54], glow: [0, 191, 99],
    block: [2, 14, 9], edge: [70, 235, 150], spike: [209, 66, 164], spikeEdge: [255, 200, 240],
  },
  {
    bgTop: [40, 6, 32], bgBot: [128, 20, 98], glow: [209, 66, 164],
    block: [22, 4, 17], edge: [255, 128, 220], spike: [40, 146, 251], spikeEdge: [200, 230, 255],
  },
  {
    bgTop: [4, 20, 46], bgBot: [14, 76, 150], glow: [40, 146, 251],
    block: [3, 11, 26], edge: [110, 190, 255], spike: [249, 92, 75], spikeEdge: [255, 214, 205],
  },
  {
    bgTop: [46, 10, 7], bgBot: [140, 40, 26], glow: [249, 92, 75],
    block: [24, 5, 4], edge: [255, 150, 130], spike: [240, 240, 240], spikeEdge: [255, 255, 255],
  },
  {
    bgTop: [28, 6, 50], bgBot: [96, 22, 180], glow: [130, 12, 234],
    block: [15, 4, 30], edge: [190, 120, 255], spike: [0, 191, 99], spikeEdge: [190, 255, 220],
  },
];

const PORTAL_COLORS = {
  cube: [0, 191, 99],
  ship: [209, 66, 164],
  ufo: [40, 146, 251],
  mirror: [249, 92, 75], // reverses the run direction
  flip: [89, 68, 255], // turns the world upside down
};

const COIN = [255, 196, 0];
const COIN_LIGHT = [255, 238, 140];
/** Units over which the road "builds up" right before the build front (stage 7+). */
const BUILD_BAND = 3;
/** Blocks up to this tall (units) are drawn as whole platforms... */
const LOW_BLOCK = 1.5;
/** ...unless almost flat: a platform squashed that much loses its grass, so those stay mounds. */
const FLAT_BLOCK = 0.5;
/** ...and past this width / height as the long island. */
const LONG_SHAPE = 3.8;
/** How far past the screen (units) joinBlocks looks: more than the widest block. */
const REACH = 12;
/** Size of the grass on joined blocks, next to the ground's. */
const LAND = 0.62;
/** The sky's blue, shown on the menu while the art loads. */
const SKY = "#04a9f5";
/** How tall Spark is drawn (px): a bit more than the hitbox, so it reads. */
const SPARK_H = 84;
/**
 * How the floor's grass is laid back over what goes behind it: [px above the
 * walking line, alpha] per pass. It stays this low because the hills behind
 * reach far higher and would swallow the low pillars.
 */
const GRASS_FADE = [
  [6, 0.35],
  [3, 0.5],
  [0, 1],
];
const easeOut = (t) => 1 - (1 - t) ** 3;
// a scale of exactly 0 would make the canvas transform singular
const viewScale = (m) => (m === undefined ? 1 : Math.abs(m) < 0.001 ? 0.001 : m);

const col = (c, a = 1) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const clonePal = (p) =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.slice()]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/**
 * Runs of blocks that touch side by side, all standing on the floor or all
 * hanging from the ceiling (the steps of a cave, a staircase). Each run is drawn
 * as one piece of land; `blocks` holds everything that belongs to one.
 */
function joinBlocks(list) {
  const lands = [];
  const blocks = new Set();
  for (const hang of [false, true]) {
    let run = [];
    let end = 0;
    const close = () => {
      if (run.length > 1) {
        lands.push({ hang, blocks: run });
        for (const o of run) blocks.add(o);
      }
      run = [];
    };
    for (const o of list) {
      if (o.t !== "block" || o.h < FLAT_BLOCK) continue;
      const stands = o.y <= 0.01;
      if (hang ? stands || o.y + o.h < CEIL_Y - 0.01 : !stands) continue;
      if (run.length && Math.abs(o.x - end) > 0.01) close();
      run.push(o);
      end = o.x + o.w;
    }
    close();
  }
  return { lands, blocks };
}

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const pad6 = (n) => String(Math.max(0, Math.floor(n))).padStart(6, "0");

export class Renderer {
  /** `art` is the (lazily loaded) world art from art.js; without it the plain shapes are drawn. */
  constructor(ctx, art, spark, gate, booster) {
    this.art = art;
    this.spark = spark;
    this.gate = gate; // the Rive portal (portal.js)
    this.booster = booster; // the Rive jump pad (booster.js)
    this.spikeScratch = [];
    this.ctx = ctx;
    this.pal = clonePal(PALETTES[0]);
    this.target = PALETTES[0];
    this.scratch = [];
    this.landScratch = [];
  }

  /** The art, once its core images have loaded; until then (or without it) the plain shapes are drawn. */
  artOn() {
    return this.art && this.art.ready ? this.art : null;
  }

  setStage(stage) {
    this.target = PALETTES[((stage % PALETTES.length) + PALETTES.length) % PALETTES.length];
  }

  /** Ease the current palette towards the stage's palette. */
  update(dt) {
    const k = 1 - Math.exp(-2.2 * dt);
    for (const key of Object.keys(this.pal)) {
      const a = this.pal[key];
      const b = this.target[key];
      for (let i = 0; i < 3; i++) a[i] += (b[i] - a[i]) * k;
    }
  }

  // -------------------------------------------------------------------------

  draw(f) {
    const { ctx } = this;
    ctx.save();
    if (f.shakeX || f.shakeY) ctx.translate(f.shakeX, f.shakeY);

    // Mirror / flip portals: the whole world is drawn through a flip that is
    // animated between 1 (normal) and -1 (reversed), squashing through 0.
    const mx = viewScale(f.mx);
    const fy = viewScale(f.fy);
    if (mx !== 1 || fy !== 1) {
      ctx.translate(VIEW_W / 2, VIEW_H / 2);
      ctx.scale(mx, fy);
      ctx.translate(-VIEW_W / 2, -VIEW_H / 2);
    }

    if (f.attract && this.art && !this.art.ready) {
      // the preview on the menu waits for the art: a plain sky, not the placeholder shapes
      ctx.fillStyle = SKY;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (f.attract) {
      this.drawBackground(f);
      this.drawAttractGround(f);
      ctx.save();
      ctx.translate(f.attractX, f.attractY);
      this.sparkBody("cube", f.attractLean);
      ctx.restore();
    } else {
      this.drawBackground(f);
      this.drawWorld(f); // includes the player while it flies
      this.drawParticles(f);
      if (!f.sim.dead && f.sim.mode === "cube") this.drawPlayer(f);
    }
    ctx.restore();

    if (!f.attract) this.drawFloaters(f, mx, fy);
    if (f.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${clamp(f.flash, 0, 1) * 0.55})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    this.drawVignette(this.artOn() ? 0.22 : 0.45);
    if (!f.attract && f.hud !== false) this.drawHud(f);
    this.drawOverlays(f);
  }

  // ---- background -----------------------------------------------------------

  drawBackground(f) {
    const { ctx } = this;
    const A = this.artOn();
    if (A) this.drawSky(f, A);
    else this.drawPlainSky(f);

    // speed streaks
    const sp = clamp(((f.speed || 9) - 9) / 7, 0, 1);
    if (sp > 0.02) {
      ctx.fillStyle = `rgba(255,255,255,${0.06 + sp * 0.1})`;
      const off = f.camX * UNIT * 1.6;
      for (let i = 0; i < 9; i++) {
        const y = 40 + hash(i * 3.1) * (FLOOR_Y - 80);
        const len = 60 + hash(i * 7.7) * 160 * (0.4 + sp);
        const x = ((hash(i * 1.9) * (VIEW_W + 400) - off * (0.8 + hash(i) * 0.6)) % (VIEW_W + 400));
        const px = x < -len ? x + VIEW_W + 400 : x;
        ctx.fillRect(px, y, len, 2);
      }
    }
  }

  /** The painted panorama, drifting slowly; every other copy is mirrored so the join never shows. */
  drawSky(f, A) {
    const { ctx, pal } = this;
    const tw = (A.bg.naturalWidth * VIEW_H) / A.bg.naturalHeight;
    const off = f.camX * UNIT * 0.06;
    const k = Math.floor(off / tw);
    for (let i = 0; i < 2; i++) {
      const x = (k + i) * tw - off;
      if ((k + i) & 1) {
        ctx.save();
        ctx.translate(x + tw + 1, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(A.bg, 0, 0, tw + 1, VIEW_H);
        ctx.restore();
      } else {
        ctx.drawImage(A.bg, x, 0, tw + 1, VIEW_H);
      }
    }

    // later stages colour the sky with their palette (the first stage is the art as painted)
    const base = PALETTES[0].glow;
    const away = Math.abs(pal.glow[0] - base[0]) + Math.abs(pal.glow[1] - base[1]) + Math.abs(pal.glow[2] - base[2]);
    const tint = clamp(away / 260, 0, 1) * 0.42;
    if (tint > 0.01) {
      ctx.globalCompositeOperation = "color";
      ctx.fillStyle = col(pal.glow, tint);
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.globalCompositeOperation = "source-over";
    }

    // the bottom of the picture is plain sky: darken it so a pit reads as a drop
    const g = ctx.createLinearGradient(0, FLOOR_Y - 30, 0, VIEW_H);
    g.addColorStop(0, "rgba(10,20,90,0)");
    g.addColorStop(1, "rgba(10,20,90,0.7)");
    ctx.fillStyle = g;
    ctx.fillRect(0, FLOOR_Y - 30, VIEW_W, VIEW_H - FLOOR_Y + 30);
  }

  drawPlainSky(f) {
    const { ctx, pal } = this;
    const g = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
    g.addColorStop(0, col(pal.bgTop));
    g.addColorStop(1, col(pal.bgBot));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // big soft sun
    const sx = VIEW_W * 0.72 - f.camX * UNIT * 0.02;
    const sg = ctx.createRadialGradient(sx, 190, 10, sx, 190, 260);
    sg.addColorStop(0, col(pal.glow, 0.55));
    sg.addColorStop(1, col(pal.glow, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // two parallax skylines
    this.layer(f.camX, 0.12, 110, 90, 320, col(pal.glow, 0.13), 11);
    this.layer(f.camX, 0.3, 70, 40, 200, col(pal.glow, 0.2), 53);
  }

  layer(camX, speed, w, minH, maxH, color, seed) {
    const { ctx } = this;
    const off = camX * UNIT * speed;
    const first = Math.floor(off / w);
    const count = Math.ceil(VIEW_W / w) + 2;
    ctx.fillStyle = color;
    for (let i = first; i < first + count; i++) {
      const h = minH + hash(i + seed) * (maxH - minH);
      ctx.fillRect(i * w - off, FLOOR_Y - h, w - 8, h);
    }
  }

  drawVignette(strength = 0.45) {
    const { ctx } = this;
    const g = ctx.createRadialGradient(
      VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45,
      VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.62,
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  // ---- world ----------------------------------------------------------------

  drawAttractGround(f) {
    this.floorSpan(f.camX - 2, f.camX + VIEW_W / UNIT + 2, f.camX, false, false);
  }

  drawWorld(f) {
    const { ctx } = this;
    const x0 = f.camX - 2;
    const x1 = f.camX + VIEW_W / UNIT + 2;
    const list = f.world.near(x0, x1, this.scratch);

    // From stage 7 the road only exists up to `hx` (see lookAheadAt in
    // config.js): past it nothing is built yet, closer to it things grow in.
    const hx = f.buildX;
    const limited = hx < x1;
    if (limited) this.drawUnbuilt(f, hx, x1);
    const built = (o) => (limited ? clamp((hx - o.x) / BUILD_BAND, 0, 1) : 1);

    // Blocks, in two goes: the ones of the flying sections before the floor and
    // the ceiling, the rest after them.
    // Joining looks well past the screen: a block has to know its neighbours
    // before they scroll in, or it would change its look when they do
    const joined = this.artOn()
      ? joinBlocks(f.world.near(x0 - REACH, x1 + REACH, this.landScratch))
      : null;
    // (flying ones that are almost flat are left out: they are drawn apart)
    const flat = list.filter((o) => o.t === "block" && o.fly && o.h < FLAT_BLOCK);
    const blocks = (fly) => {
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o.t !== "block" || !!o.fly !== fly || flat.includes(o) || (joined && joined.blocks.has(o))) continue;
        const p = built(o);
        if (p > 0) this.drawBlock(o, f.camX, p);
      }
      if (!joined) return;
      for (const land of joined.lands) {
        if (!!land.blocks[0].fly === fly) this.drawLand(this.artOn(), land, f.camX, built);
      }
    };

    // floors, merging neighbouring chunks into one span
    const floor = (a, b) => {
      if (!limited) return this.floorSpan(a, b, f.camX, a > x0, b < x1);
      if (a >= hx) return undefined;
      return this.floorSpan(a, Math.min(b, hx), f.camX, a > x0, b < x1 && b < hx);
    };
    const spans = [];
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.t !== "floor") continue;
      const span = spans[spans.length - 1];
      if (span && o.x <= span[1] + 0.01) span[1] = Math.max(span[1], o.x + o.w);
      else spans.push([o.x, o.x + o.w]);
    }
    const floors = () => spans.forEach(([a, b]) => floor(a, b));
    floors();

    // Flying, the pillars, the cave walls and the player go behind the floor and
    // the ceiling: they come out of them instead of lying on top
    const flying = !f.sim.dead && f.sim.mode !== "cube";
    if (flying || list.some((o) => o.fly)) {
      blocks(true);
      if (flying) this.drawPlayer(f);
      // the floor's grass once more, over them: it fades in around the walking line
      for (const [rise, alpha] of GRASS_FADE) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-100, FLOOR_Y - rise, VIEW_W + 200, VIEW_H);
        ctx.clip();
        ctx.globalAlpha = alpha;
        floors();
        ctx.restore();
      }
    }
    // The almost flat pillars would melt into that grass, so they go on top of it,
    // and the player over them again (above the grass, where nothing else changes)
    for (const o of flat) {
      const p = built(o);
      if (p > 0) this.drawBlock(o, f.camX, p);
    }
    if (flying && flat.length) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-100, -VIEW_H, VIEW_W + 200, VIEW_H + FLOOR_Y - GRASS_FADE[0][0]);
      ctx.clip();
      this.drawPlayer(f);
      ctx.restore();
    }

    if (f.sim.ceil < 12.5) this.drawCeiling(f, limited ? hx : Infinity);

    blocks(false);
    if (this.artOn()) this.groupSpikes(list);
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      const p = built(o);
      if (p <= 0) continue;
      if (o.t === "pad") this.drawPad(o, f, p);
      else if (o.t === "spike") this.drawSpike(o, f.camX, p);
      else if (o.t === "coin") this.drawCoin(o, f, p);
      else if (o.t === "portal") this.drawPortal(o, f, p);
    }

    if (limited) this.drawBuildFront(f, hx);
  }

  /** The part of the screen where the road is not built yet: dim blueprint grid. */
  drawUnbuilt(f, hx, x1) {
    const { ctx, pal } = this;
    const px = (hx - f.camX) * UNIT;
    const fade = ctx.createLinearGradient(px, 0, px + 240, 0);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = fade;
    ctx.fillRect(px, 0, 240, VIEW_H);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(px + 240, 0, VIEW_W + 200, VIEW_H);

    ctx.strokeStyle = col(pal.edge, 0.13);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = Math.ceil(hx); x < x1; x++) {
      const lx = (x - f.camX) * UNIT;
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, VIEW_H);
    }
    for (let y = 0; y <= 10; y++) {
      const ly = FLOOR_Y - y * UNIT;
      ctx.moveTo(px, ly);
      ctx.lineTo(VIEW_W + 100, ly);
    }
    ctx.stroke();

    // a dashed guide where the floor will be laid
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = col(pal.edge, 0.55);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, FLOOR_Y);
    ctx.lineTo(VIEW_W + 100, FLOOR_Y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** The glowing line (with sparks) that is building the road. */
  drawBuildFront(f, hx) {
    const { ctx, pal } = this;
    const px = (hx - f.camX) * UNIT;
    const glow = ctx.createLinearGradient(px - 60, 0, px, 0);
    glow.addColorStop(0, col(pal.edge, 0));
    glow.addColorStop(1, col(pal.edge, 0.35));
    ctx.fillStyle = glow;
    ctx.fillRect(px - 60, 0, 60, VIEW_H);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(px - 2, 0, 4, VIEW_H);
    const tick = Math.floor(f.time * 12);
    for (let i = 0; i < 10; i++) {
      const k = tick * 11 + i * 7;
      const y = FLOOR_Y - hash(k * 1.3) * 9.5 * UNIT;
      const dx = (hash(k * 2.1) - 0.5) * 46;
      ctx.fillStyle = i % 2 ? col(ACID, 0.95) : col(pal.edge, 0.95);
      ctx.fillRect(px + dx - 3, y - 3, 6, 6);
    }
  }

  floorSpan(xa, xb, camX, edgeL, edgeR) {
    const { ctx, pal } = this;
    const px0 = clamp((xa - camX) * UNIT, -20, VIEW_W + 20);
    const px1 = clamp((xb - camX) * UNIT, -20, VIEW_W + 20);
    if (px1 <= px0) return;
    const A = this.artOn();
    if (A) {
      // the art needs the real ends, not the ones clamped to the screen
      this.groundArt(A, (xa - camX) * UNIT, (xb - camX) * UNIT, camX, edgeL, edgeR);
      return;
    }
    ctx.fillStyle = col(pal.block);
    ctx.fillRect(px0, FLOOR_Y, px1 - px0, VIEW_H - FLOOR_Y + 4);

    // tile lines that scroll with the world
    ctx.strokeStyle = col(pal.edge, 0.16);
    ctx.lineWidth = 2;
    ctx.beginPath();
    const first = Math.ceil(xa);
    for (let x = first; x < xb; x++) {
      const px = (x - camX) * UNIT;
      if (px < px0 - 1 || px > px1 + 1) continue;
      ctx.moveTo(px, FLOOR_Y);
      ctx.lineTo(px, VIEW_H);
    }
    ctx.moveTo(px0, FLOOR_Y + UNIT);
    ctx.lineTo(px1, FLOOR_Y + UNIT);
    ctx.stroke();

    // glowing top edge
    ctx.fillStyle = col(pal.edge, 0.9);
    ctx.fillRect(px0, FLOOR_Y - 2, px1 - px0, 4);
    ctx.fillStyle = col(pal.edge, 0.18);
    ctx.fillRect(px0, FLOOR_Y + 2, px1 - px0, 18);

    // pit walls
    ctx.fillStyle = col(pal.edge, 0.9);
    if (edgeL) ctx.fillRect(px0 - 2, FLOOR_Y - 2, 4, VIEW_H);
    if (edgeR) ctx.fillRect(px1 - 2, FLOOR_Y - 2, 4, VIEW_H);
  }

  /**
   * The ground between `left` and `right` (screen px): the middle pieces tiled
   * along the road, scrolling with it, and a rounded end piece wherever a pit
   * starts or ends (`edgeL` / `edgeR`; otherwise the road just carries on).
   * Its walking line is FLOOR_Y: the player stands a little way into the grass.
   */
  groundArt(A, left, right, camX, edgeL, edgeR) {
    const { ctx } = this;
    if (right <= left) return;
    const top = FLOOR_Y - FLOOR_LINE * FLOOR_H;
    const k = FLOOR_H / A.ground.naturalHeight;
    let lw = edgeL ? A.capL.width * k : 0;
    let rw = edgeR ? A.capR.width * k : 0;
    // a sliver of ground narrower than its two ends: squeeze them
    const squeeze = lw + rw > right - left ? (right - left) / (lw + rw) : 1;
    lw *= squeeze;
    rw *= squeeze;

    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top - 4, right - left, VIEW_H - top + 30);
    ctx.clip();

    const from = left + lw;
    const to = right - rw;
    if (to > from) {
      // Above the walking line the middle starts where the ends' fade is over,
      // on a slant, so no hill or bush gets sliced off straight.
      const blend = Math.min((A.capL.canvas.width - A.capL.width) * k, (to - from) / 2);
      const line = FLOOR_Y + 14;
      const bl = edgeL ? blend : 0;
      const br = edgeR ? blend : 0;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(from + bl, top - 4);
      ctx.lineTo(to - br, top - 4);
      ctx.lineTo(to, line);
      ctx.lineTo(to, VIEW_H + 30);
      ctx.lineTo(from, VIEW_H + 30);
      ctx.lineTo(from, line);
      ctx.closePath();
      ctx.clip();

      // the long and the short middle take turns
      const pieces = [A.ground, A.groundSmall];
      const widths = pieces.map((p) => p.naturalWidth * k);
      const period = widths[0] + widths[1];
      const shift = camX * UNIT;
      const a = Math.max(from, -40);
      const b = Math.min(to, VIEW_W + 40);
      for (let n = Math.floor((a + shift) / period); n * period - shift < b; n++) {
        let x = n * period - shift;
        for (let i = 0; i < 2; i++) {
          if (x + widths[i] > a && x < b) ctx.drawImage(pieces[i], x, top, widths[i] + 1, FLOOR_H);
          x += widths[i];
        }
      }
      ctx.restore();
    }

    const ks = k * squeeze;
    if (edgeL) ctx.drawImage(A.capL.canvas, left, top, A.capL.canvas.width * ks, FLOOR_H);
    if (edgeR) {
      const w = A.capR.canvas.width * ks;
      ctx.drawImage(A.capR.canvas, right - w, top, w, FLOOR_H);
    }
    ctx.restore();
  }

  drawCeiling(f, limitX = Infinity) {
    const { ctx, pal } = this;
    const cy = FLOOR_Y - f.sim.ceil * UNIT;
    if (cy <= 0) return;
    ctx.save();
    if (limitX < Infinity) {
      ctx.beginPath();
      ctx.rect(-200, 0, (limitX - f.camX) * UNIT + 200, VIEW_H);
      ctx.clip();
    }
    const A = this.artOn();
    if (A) {
      // the ceiling strip hangs from the top of the screen, its grass facing the player;
      // when the ceiling is low the soil above it is filled in
      const tw = (A.ceiling.naturalWidth * CEIL_H) / A.ceiling.naturalHeight;
      const top = cy - CEIL_LINE * CEIL_H;
      const shift = f.camX * UNIT;
      ctx.fillStyle = col(A.ceilingSoil);
      ctx.fillRect(0, 0, VIEW_W, Math.max(0, top + 8));
      for (let n = Math.floor(shift / tw); n * tw - shift < VIEW_W; n++) {
        const x = n * tw - shift;
        if (n & 1) {
          ctx.save();
          ctx.translate(x + tw + 1, top);
          ctx.scale(-1, 1);
          ctx.drawImage(A.ceiling, 0, 0, tw + 1, CEIL_H);
          ctx.restore();
        } else {
          ctx.drawImage(A.ceiling, x, top, tw + 1, CEIL_H);
        }
      }
      ctx.restore();
      return;
    }
    ctx.fillStyle = col(pal.block);
    ctx.fillRect(0, 0, VIEW_W, cy);
    ctx.strokeStyle = col(pal.edge, 0.16);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = Math.floor(f.camX); x < f.camX + VIEW_W / UNIT + 1; x++) {
      const px = (x - f.camX) * UNIT;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, cy);
    }
    ctx.stroke();
    ctx.fillStyle = col(pal.edge, 0.9);
    ctx.fillRect(0, cy - 2, VIEW_W, 4);
    ctx.fillStyle = col(pal.edge, 0.18);
    ctx.fillRect(0, cy - 20, VIEW_W, 18);
    ctx.restore();
  }

  drawBlock(o, camX, p = 1) {
    const { ctx, pal } = this;
    const x = (o.x - camX) * UNIT;
    const w = o.w * UNIT;
    const top = FLOOR_Y - (o.y + o.h) * UNIT;
    const h = o.h * UNIT;
    if (x > VIEW_W || x + w < 0 || top > VIEW_H || top + h < 0) return;

    if (p < 1) {
      // still being built: reveal it from the side it is attached to
      const vis = h * easeOut(p);
      let clipY;
      if (o.y <= 0.01) clipY = top + h - vis; // stands on the floor: grows up
      else if (o.y + o.h >= CEIL_Y - 0.01) clipY = top; // hangs: grows down
      else clipY = top + (h - vis) / 2; // floating: grows from the middle
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.3 + p);
      ctx.beginPath();
      ctx.rect(x - 4, clipY, w + 8, vis);
      ctx.clip();
    }

    const A = this.artOn();
    if (A) {
      this.blockArt(A, o, x, top, w, h);
      if (p < 1) ctx.restore();
      return;
    }

    ctx.fillStyle = col(pal.block);
    ctx.fillRect(x, top, w, h);

    // one inset square per unit cell, like tiles
    ctx.strokeStyle = col(pal.edge, 0.3);
    ctx.lineWidth = 2;
    const cw = Math.ceil(o.w);
    const ch = Math.ceil(o.h);
    const j0 = Math.max(0, Math.floor((-top) / UNIT));
    const j1 = Math.min(ch, Math.ceil((VIEW_H - top) / UNIT));
    ctx.beginPath();
    for (let j = j0; j < j1; j++) {
      for (let i = 0; i < cw; i++) {
        const cx = x + i * UNIT;
        const cy = top + h - (j + 1) * UNIT;
        ctx.rect(cx + 7, cy + 7, Math.min(UNIT, w - i * UNIT) - 14, UNIT - 14);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = col(pal.edge, 0.95);
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, top + 1.5, w - 3, h - 3);
    // brighter lid so the landing surface reads clearly
    ctx.fillStyle = col(pal.edge, 0.95);
    ctx.fillRect(x, top, w, 5);
    if (p < 1) ctx.restore();
  }

  /**
   * Blocks side by side as one piece of land (see joinBlocks): a single body of
   * soil with the stepped outline, grass running along each step and a rounded
   * end only where the land really ends or drops. Hanging ones are the same
   * drawing turned over. `built` says how far each block has grown (stage 7+).
   */
  drawLand(A, { hang, blocks }, camX, built) {
    const { ctx } = this;
    // here y grows away from the walking side: hanging land is mirrored
    const bottom = hang ? 40 : FLOOR_Y + 12; // the far end (off screen / planted)
    const shift = camX * UNIT;
    const tail = blocks[blocks.length - 1];
    if ((tail.x + tail.w - camX) * UNIT < -40 || (blocks[0].x - camX) * UNIT > VIEW_W + 40) return;
    const steps = [];
    for (const o of blocks) {
      const p = built(o);
      if (p <= 0) continue;
      const x0 = (o.x - camX) * UNIT;
      const walk = hang ? o.y * UNIT - FLOOR_Y : FLOOR_Y - (o.y + o.h) * UNIT;
      steps.push({ x0, x1: x0 + o.w * UNIT, top: bottom - (bottom - walk) * easeOut(p) });
    }
    if (!steps.length) return;

    ctx.save();
    if (hang) ctx.scale(1, -1);

    // the outline: up, along and down, with slightly uneven walls (fixed to the
    // world). It starts a bit under the walking line, inside the grass, and its
    // outer corners are rounded so no square edge shows behind the grass.
    const wall = (x, from, to) => {
      const n = Math.max(1, Math.ceil(Math.abs(to - from) / 12));
      for (let i = 0; i <= n; i++) {
        const y = from + ((to - from) * i) / n;
        const wx = x + shift;
        const sway = Math.sin(y * 0.11 + wx * 0.013) * 2.4 + Math.sin(y * 0.047 + wx * 0.031) * 1.8;
        ctx.lineTo(x + sway, y);
      }
    };
    const R = 14;
    const INSET = 10;
    const first = steps[0];
    const last = steps[steps.length - 1];
    ctx.beginPath();
    ctx.moveTo(first.x0 + R, bottom);
    ctx.quadraticCurveTo(first.x0, bottom, first.x0, bottom - R);
    for (let i = 0; i <= steps.length; i++) {
      const x = i < steps.length ? steps[i].x0 : last.x1;
      const from = i ? steps[i - 1].top + INSET : bottom - R;
      const to = i < steps.length ? steps[i].top + INSET : bottom - R;
      if (to < from) {
        wall(x, from, Math.min(from, to + R));
        ctx.quadraticCurveTo(x, to, x + R, to);
      } else if (to > from) {
        ctx.lineTo(x - R, from);
        ctx.quadraticCurveTo(x, from, x, Math.min(to, from + R));
        wall(x, Math.min(to, from + R), to);
      } else {
        ctx.lineTo(x, to);
      }
    }
    ctx.quadraticCurveTo(last.x1, bottom, last.x1 - R, bottom);
    ctx.closePath();

    // the body
    ctx.save();
    ctx.clip();
    const height = FLOOR_H * LAND; // the ground strip, drawn smaller: steps are only a unit high
    const k = height / A.ground.naturalHeight;
    const left = Math.max(first.x0 - 8, -40);
    const right = Math.min(last.x1 + 8, VIEW_W + 40);
    const highest = Math.min(...steps.map((s) => s.top));
    ctx.fillStyle = col(A.soilColour);
    ctx.fillRect(left, highest, right - left, bottom - highest);
    // rows laid over one another, each a different stretch of the ground's soil;
    // counted from the far end, so nothing shifts when a higher step scrolls in
    const soilK = FLOOR_H / A.ground.naturalHeight;
    const soilW = A.soil.width * soilK;
    const soilH = A.soil.height * soilK;
    const rise = soilH * (1 - SOIL_BLEND);
    for (let row = Math.ceil((bottom - highest) / rise); row >= 1; row--) {
      const y = bottom - row * rise;
      const along = shift + row * soilW * 0.37;
      for (let n = Math.floor((left + along) / soilW); n * soilW - along < right; n++) {
        ctx.drawImage(A.soil, n * soilW - along, y, soilW + 1, soilH);
      }
    }
    // a darker rim so the walls read (the outline is still the current path)
    ctx.strokeStyle = "rgba(96,8,48,0.45)";
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.restore();

    // grass, the lowest steps first so a higher one's end overlaps its neighbour
    const stripH = height * TURF;
    const endW = A.capL.width * k; // the rounded end itself
    const fadeW = A.turfL.width * k; // ... and with the strip that melts into the middle
    const out = 8; // the grass overhangs the wall a little
    const order = steps.map((s, i) => i).sort((a, b) => steps[b].top - steps[a].top);
    for (const i of order) {
      const s = steps[i];
      const openL = i === 0 || steps[i - 1].top > s.top + 1;
      const openR = i === steps.length - 1 || steps[i + 1].top > s.top + 1;
      const stripY = s.top - FLOOR_LINE * height;
      // narrow steps squeeze their ends
      const room = s.x1 - s.x0 + (openL ? out : 0) + (openR ? out : 0);
      const need = (openL ? endW : 0) + (openR ? endW : 0);
      const squeeze = need > room ? room / need : 1;
      const from = openL ? s.x0 - out + endW * squeeze : s.x0;
      const to = openR ? s.x1 + out - endW * squeeze : s.x1;
      if (to > from) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(from, stripY, to - from, Math.min(stripH, bottom - stripY));
        ctx.clip();
        const period = A.turf.width * k;
        for (let n = Math.floor((Math.max(from, -40) + shift) / period); n * period - shift < Math.min(to, VIEW_W + 40); n++) {
          ctx.drawImage(A.turf, n * period - shift, stripY, period + 1, stripH);
        }
        ctx.restore();
      }
      const fade = Math.min(fadeW - endW, Math.max(0, to - from)); // only into this step's own grass
      if (openL) {
        const w = (endW + fade) * squeeze;
        ctx.drawImage(A.turfL, 0, 0, (endW + fade) / k, A.turfL.height, s.x0 - out, stripY, w, stripH);
      }
      if (openR) {
        const w = (endW + fade) * squeeze;
        const sw = (endW + fade) / k;
        ctx.drawImage(A.turfR, A.turfR.width - sw, 0, sw, A.turfR.height, s.x1 + out - w, stripY, w, stripH);
      }
    }
    ctx.restore();
  }

  /** Which land sprite a tall block is made of: by its size, and by its place so a block never changes its look. */
  skinFor(o) {
    const tall = o.h >= 1.9;
    if (o.w <= 1.5) return tall ? 0 : 3;
    if (o.w <= 2.5) return tall ? 1 : 2;
    return 2 + (Math.floor(hash(o.x * 1.7 + o.y * 3.3) * 2) & 1);
  }

  /**
   * A low block as a whole raised platform: of the small ones, the one whose
   * shape is closest to the block's; very long blocks are one island with its
   * middle cut to length. False when the block is too upright for either.
   */
  platformArt(A, x, top, w, h, ext, hang) {
    const { ctx } = this;
    const inset = 0.05; // share of a small platform's width where the grass overhangs the block
    const boxW = w / (1 - 2 * inset);
    const shape = boxW / ((h + ext) / 0.8);
    if (shape < 0.95) return false;

    ctx.save();
    if (hang) {
      ctx.translate(0, 2 * top + h);
      ctx.scale(1, -1);
    }
    if (shape > LONG_SHAPE) {
      this.islandArt(A, x, top, w, h, ext);
    } else {
      let best = 0;
      let off = Infinity;
      for (let i = 0; i < PLATFORMS.length; i++) {
        const img = A.platforms[i];
        const d = Math.abs(Math.log(shape / (img.naturalWidth / img.naturalHeight)));
        if (d < off) {
          off = d;
          best = i;
        }
      }
      const { line } = PLATFORMS[best];
      const drawH = (h + ext) / (1 - line);
      ctx.drawImage(A.platforms[best], x - boxW * inset, top - drawH * line, boxW, drawH);
    }
    ctx.restore();
    return true;
  }

  /** The long island: left end, middle (repeated, every other copy mirrored), right end. */
  islandArt(A, x, top, w, h, ext) {
    const { ctx } = this;
    const img = A.island;
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    const drawH = (h + ext) / (1 - ISLAND.line);
    const y = top - drawH * ISLAND.line;
    const k = drawH / H;
    const out = W * ISLAND.soil * k;
    const x0 = x - out;
    const x1 = x + w + out;
    const { canvas, end, blend } = A.islandEnd;
    const endW = Math.min(end * k, (x1 - x0) / 2);

    ctx.drawImage(img, 0, 0, end, H, x0, y, endW, drawH);
    const mid = W - 2 * end;
    const midW = mid * k;
    for (let j = 0, tx = x0 + endW; tx < x1 - endW - 0.2; j++, tx += midW) {
      const rem = Math.min(midW, x1 - endW - tx);
      const src = (rem / midW) * mid;
      if (j & 1) {
        ctx.save();
        ctx.translate(tx + rem, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, W - end - src, 0, src, H, 0, y, rem + 0.5, drawH);
        ctx.restore();
      } else {
        ctx.drawImage(img, end, 0, src, H, tx, y, rem + 0.5, drawH);
      }
    }
    const fadeW = blend * k;
    ctx.drawImage(canvas, 0, 0, end + blend, H, x1 - endW - fadeW, y, endW + fadeW, drawH);
  }

  /**
   * A block as a chunk of land: grass cap on top, soil body, rocky feet. The
   * sprite is cut in rows (cap / body / feet) and the body is repeated (every
   * other copy mirrored) to reach any height; long blocks are also cut in
   * columns and the middle repeated sideways. The walking line (the block's
   * hitbox top) sits a little way into the grass, like the ground's; blocks that
   * hang from the ceiling are the same drawing turned over.
   */
  blockArt(A, o, x, top, w, h) {
    const { ctx } = this;
    const hang = o.y + o.h >= CEIL_Y - 0.01;
    const ext = o.y <= 0.01 ? 12 : 0; // blocks on the floor are planted a little in front of the walking line
    if (o.h <= LOW_BLOCK && o.h >= FLAT_BLOCK && this.platformArt(A, x, top, w, h, ext, hang)) return;
    const i = this.skinFor(o);
    const sk = SKINS[i];
    const img = A.skins[i];
    const W = img.naturalWidth;
    const H = img.naturalHeight;
    const sx0 = sk.bodyX[0] * W;
    const sx1 = sk.bodyX[1] * W;
    const capS = sk.cap * H;
    const baseS = sk.base * H;
    const midS = H - capS - baseS;
    const edgeS = (sk.edge || 0) * W;
    const wide = sk.mode === "wide" && o.w > 2.5;

    // scale: narrow ones fit the width, long ones keep a cap of about the same depth
    const k = wide ? clamp(h * 0.5, 30, 58) / capS : w / (sx1 - sx0);
    const lineS = sk.lawn * H + 0.2 * (capS - sk.lawn * H);
    const c0 = lineS * k;
    const K = (capS + baseS) * k;
    let kv = 1;
    let midH = h + ext + c0 - K;
    if (midH < 4) {
      kv = (h + ext) / (K - c0);
      midH = 0;
    }
    const y0 = top - c0 * kv;
    const capH = capS * k * kv;
    const baseH = baseS * k * kv;
    const yMid = y0 + capH;

    ctx.save();
    if (hang) {
      ctx.translate(0, 2 * top + h);
      ctx.scale(1, -1);
    }

    // one horizontal band of the sprite drawn at (dstY, dstH), all across the block
    const band = (sy, sh, dy, dh) => {
      if (!wide) {
        ctx.drawImage(img, 0, sy, W, sh, x - sx0 * k, dy, W * k + 0.5, dh);
        return;
      }
      const e = edgeS * k;
      ctx.drawImage(img, 0, sy, sx0 + edgeS, sh, x - sx0 * k, dy, (sx0 + edgeS) * k + 0.5, dh);
      ctx.drawImage(img, sx1 - edgeS, sy, W - sx1 + edgeS, sh, x + w - e, dy, (W - sx1 + edgeS) * k, dh);
      const mx0 = x + e;
      const mx1 = x + w - e;
      const midW = sx1 - sx0 - 2 * edgeS;
      const tw = midW * k;
      for (let j = 0, tx = mx0; tx < mx1 - 0.2; j++, tx += tw) {
        const rem = Math.min(tw, mx1 - tx);
        const fs = (rem / tw) * midW;
        if (j & 1) {
          ctx.save();
          ctx.translate(tx + rem, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(img, sx1 - edgeS - fs, sy, fs, sh, 0, dy, rem + 0.5, dh);
          ctx.restore();
        } else {
          ctx.drawImage(img, sx0 + edgeS, sy, fs, sh, tx, dy, rem + 0.5, dh);
        }
      }
    };

    // soil first (cap and feet overlap its ends), repeated and mirrored to the height needed
    if (midH > 0) {
      const th = midS * k;
      for (let j = 0, ty = yMid; ty < yMid + midH - 0.2; j++, ty += th) {
        const rem = Math.min(th, yMid + midH - ty);
        const fs = (rem / th) * midS;
        if (j & 1) {
          ctx.save();
          ctx.translate(0, ty + rem);
          ctx.scale(1, -1);
          band(capS + midS - fs, fs, 0, rem + 0.5);
          ctx.restore();
        } else {
          band(capS, fs, ty, rem + 0.5);
        }
      }
    }
    band(0, capS, y0, capH + 0.5);
    band(capS + midS, baseS, yMid + midH, baseH);
    ctx.restore();
  }

  drawSpike(o, camX, p = 1) {
    const { ctx, pal } = this;
    const x = (o.x - camX) * UNIT;
    if (x > VIEW_W || x + UNIT < 0) return;
    const up = o.dir > 0;
    const base = up ? FLOOR_Y - o.y * UNIT : FLOOR_Y - (o.y + o.h) * UNIT;
    const tip = up ? base - UNIT : base + UNIT;
    if (p < 1) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.3 + p);
      ctx.translate(0, base);
      ctx.scale(1, Math.max(0.02, easeOut(p)));
      ctx.translate(0, -base);
    }
    if (this.toy(o, x, base, up)) {
      if (p < 1) ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + 3, base);
    ctx.lineTo(x + UNIT - 3, base);
    ctx.lineTo(x + UNIT / 2, tip);
    ctx.closePath();
    ctx.fillStyle = col(pal.spike);
    ctx.fill();
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = col(pal.spikeEdge);
    ctx.stroke();
    // inner shade
    ctx.beginPath();
    ctx.moveTo(x + 17, up ? base - 4 : base + 4);
    ctx.lineTo(x + UNIT - 17, up ? base - 4 : base + 4);
    ctx.lineTo(x + UNIT / 2, up ? tip + 20 : tip - 20);
    ctx.closePath();
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fill();
    if (p < 1) ctx.restore();
  }

  /**
   * Tag every spike in view with its group: neighbours one cell apart on the
   * same row (a jump over 2 or 3) are one obstacle, and share one picture.
   */
  groupSpikes(list) {
    const sp = this.spikeScratch;
    sp.length = 0;
    for (let i = 0; i < list.length; i++) if (list[i].t === "spike") sp.push(list[i]);
    sp.sort((a, b) => a.dir - b.dir || a.y - b.y || a.x - b.x);
    let lead = null;
    for (let i = 0; i < sp.length; i++) {
      const o = sp[i];
      const prev = sp[i - 1];
      if (prev && prev.dir === o.dir && Math.abs(prev.y - o.y) < 0.05 && o.x - prev.x < 1.25) {
        lead.gn++;
      } else {
        lead = o;
        o.gn = 1;
      }
      o.gl = lead;
    }
  }

  /**
   * A hazard drawn as one of the obstacle pictures (same cell and hitbox as the
   * old spike): about a unit tall, standing on a pink glow that marks where it
   * hurts. A group of 2 or 3 uses the same picture for all of them, side by side
   * under one glow. Returns false while the art is not there, so the plain spike
   * is drawn.
   */
  toy(o, x, base, up) {
    const A = this.artOn();
    const lead = o.gl;
    if (!A || !lead) return false;
    const n = A.obstacles.length;
    const slot = A.obstacles[Math.floor(hash(lead.x * 3.17 + lead.y * 5.3 + (lead.dir < 0 ? 11 : 0)) * n) % n];
    const spr = slot.sprite;
    if (!spr) return false;
    const { ctx } = this;
    const { canvas, pad } = spr;
    const iw = canvas.width - pad * 2;
    const ih = canvas.height - pad * 2;
    const s = Math.min((UNIT * 1.12) / iw, UNIT / ih);
    const w = iw * s;
    const h = ih * s;
    const cx = x + UNIT / 2;

    ctx.save();
    ctx.translate(cx, base);
    if (!up) ctx.scale(1, -1);
    if (lead === o) {
      // one glow under the whole group
      const gw = (lead.gn * UNIT) / 2 + 8;
      const gx = ((lead.gn - 1) * UNIT) / 2;
      const rg = ctx.createRadialGradient(gx, 0, 2, gx, 0, gw);
      rg.addColorStop(0, "rgba(255,45,149,0.8)");
      rg.addColorStop(1, "rgba(255,45,149,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(gx, 0, gw, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(canvas, -w / 2 - pad * s, 3 - h - pad * s, canvas.width * s, canvas.height * s);
    ctx.restore();
    return true;
  }

  drawPad(o, f, p = 1) {
    const { ctx } = this;
    const x = (o.x - f.camX) * UNIT;
    if (x > VIEW_W + 16 || x + UNIT < -16) return; // (the art is a bit wider than the pad)
    const y = FLOOR_Y - o.y * UNIT;
    if (p < 1) {
      ctx.save();
      ctx.globalAlpha = p;
      ctx.translate(0, y);
      ctx.scale(1, Math.max(0.02, easeOut(p)));
      ctx.translate(0, -y);
    }
    if (this.booster && this.booster.draw(ctx, x + UNIT / 2, y, f.time)) {
      if (p < 1) ctx.restore();
      return;
    }
    // until the file is there: a plain slab and chevrons
    const pulse = 0.5 + 0.5 * Math.sin(f.time * 9);
    ctx.fillStyle = col(ACID);
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(x + 4, y - 16, UNIT - 8, 16, [8, 8, 0, 0])
      : ctx.rect(x + 4, y - 16, UNIT - 8, 16);
    ctx.fill();
    // chevrons floating up
    ctx.strokeStyle = col(ACID, 0.35 + pulse * 0.5);
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let k = 0; k < 2; k++) {
      const cy = y - 30 - k * 14 - pulse * 6;
      ctx.moveTo(x + 18, cy + 8);
      ctx.lineTo(x + UNIT / 2, cy - 2);
      ctx.lineTo(x + UNIT - 18, cy + 8);
    }
    ctx.stroke();
    if (p < 1) ctx.restore();
  }

  /** A spinning gold coin. */
  drawCoin(o, f, p = 1) {
    if (o.taken) return;
    const cx = (o.x + o.w / 2 - f.camX) * UNIT;
    if (cx > VIEW_W + 40 || cx < -40) return;
    const cy = FLOOR_Y - (o.y + o.h / 2) * UNIT + Math.sin(f.time * 3 + o.x) * 3;
    const { ctx } = this;
    ctx.save();
    ctx.translate(cx, cy);
    if (p < 1) {
      ctx.globalAlpha = p;
      ctx.scale(easeOut(p), easeOut(p));
    }
    const spin = Math.max(0.2, Math.abs(Math.cos(f.time * 4 + o.x * 0.7)));
    const A = this.artOn();
    if (A && isLoaded(A.coin)) {
      // the gold star: it breathes and turns a little, and is bigger than its hitbox so it reads from afar
      const r = COIN_R * UNIT * 1.7 * (1 + 0.07 * Math.sin(f.time * 5 + o.x));
      const rw = (r * A.coin.naturalWidth) / A.coin.naturalHeight;
      const sx = 0.55 + 0.45 * spin;
      ctx.drawImage(A.coin, -rw * sx, -r, 2 * rw * sx, 2 * r);
    } else {
      this.coinShape(COIN_R * UNIT * 1.15, spin);
    }
    ctx.restore();
  }

  /** Coin centred on the origin; `spin` squashes it horizontally (1 = face on). */
  coinShape(r, spin = 1) {
    const { ctx } = this;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.ellipse(0, 0, r * spin, r, 0, 0, Math.PI * 2);
    ctx.fillStyle = col(COIN);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = col(INK);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * spin * 0.6, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = col(COIN_LIGHT);
    ctx.fill();
    ctx.fillStyle = col(INK, 0.55);
    ctx.fillRect(-r * spin * 0.12, -r * 0.3, Math.max(1.5, r * spin * 0.24), r * 0.6);
  }

  drawPortal(o, f, p = 1) {
    const { ctx } = this;
    const x = (o.x - f.camX) * UNIT;
    if (x > VIEW_W + 60 || x < -60) return;
    const isView = o.mode === undefined;
    const c = o.mode
      ? PORTAL_COLORS[o.mode]
      : o.mirror !== undefined
        ? PORTAL_COLORS.mirror
        : PORTAL_COLORS.flip;
    const top = 0;
    const bottom = FLOOR_Y;
    // Halfway up the room it stands in: under the ceiling when flying, else the
    // whole screen. Settled when the gate is first seen, so it doesn't slide as
    // the ceiling comes and goes.
    if (o.roof === undefined) o.roof = f.sim.mode === "cube" ? top : FLOOR_Y - CEIL_Y * UNIT;
    const mid = (o.roof + bottom) / 2;
    ctx.save();
    if (p < 1) {
      ctx.globalAlpha = p;
      ctx.translate(x, 0);
      ctx.scale(easeOut(p), 1);
      ctx.translate(-x, 0);
    }
    // every gate is the Rive swirl; until the file is there, the drawn beam,
    // rings and icon below
    if (this.gate && this.gate.draw(ctx, x, mid, bottom, f.time)) {
      ctx.restore();
      return;
    }
    const g = ctx.createLinearGradient(x - 46, 0, x + 46, 0);
    g.addColorStop(0, col(c, 0));
    g.addColorStop(0.5, col(c, 0.5));
    g.addColorStop(1, col(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - 46, top, 92, bottom - top);
    ctx.fillStyle = col([255, 255, 255], 0.9);
    ctx.fillRect(x - 2, top, 4, bottom - top);
    // dashes rushing upwards
    ctx.fillStyle = col(c, 0.95);
    for (let i = 0; i < 9; i++) {
      const y = bottom - (((f.time * 260 + i * 90) % (bottom + 60)) - 30);
      ctx.fillRect(x - 20 + (i % 3) * 18, y, 6, 26);
    }
    // rings (view portals get a second, wider one so they read differently)
    const gy = mid;
    ctx.strokeStyle = col(c, 0.95);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(x, gy, 34, 120, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (isView) {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, gy, 52, 150, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // icon (drawn as shapes so it never gets mirrored into unreadable text)
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    const tri = (x1, y1, x2, y2, x3, y3, filled) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      if (filled) ctx.fill();
      else ctx.stroke();
    };
    if (o.mode === "cube") ctx.fillRect(x - 9, gy - 9, 18, 18);
    else if (o.mode === "ship") tri(x - 10, gy - 11, x + 12, gy, x - 10, gy + 11, true);
    else if (o.mode === "ufo") {
      ctx.beginPath();
      ctx.arc(x, gy, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.mirror !== undefined) {
      // ◀ ▶ : solid when switching the reversal on, outlined when switching it off
      tri(x - 5, gy - 11, x - 5, gy + 11, x - 24, gy, o.mirror);
      tri(x + 5, gy - 11, x + 5, gy + 11, x + 24, gy, o.mirror);
    } else {
      // ▲ ▼
      tri(x - 11, gy - 5, x + 11, gy - 5, x, gy - 24, o.flip);
      tri(x - 11, gy + 5, x + 11, gy + 5, x, gy + 24, o.flip);
    }
    ctx.restore();
  }

  // ---- player ---------------------------------------------------------------

  drawPlayer(f) {
    const { sim, alpha } = f;
    const x = sim.px + (sim.x - sim.px) * alpha;
    const y = sim.py + (sim.y - sim.py) * alpha;
    const px = (x - f.camX) * UNIT;
    const py = FLOOR_Y - y * UNIT;
    const { ctx } = this;
    ctx.save();
    ctx.translate(px, py);
    // after a revive the player is a flickering ghost (faster flicker as it runs out)
    const ghost = sim.ghost > 0;
    if (ghost) {
      const on = Math.sin(f.time * (sim.ghost < 0.6 ? 46 : 24)) > -0.15;
      ctx.globalAlpha = on ? 0.6 : 0.28;
    }
    ctx.save();
    this.sparkBody(sim.mode, f.tilt);
    ctx.restore();
    if (ghost) {
      // a thin gold ring marks the shield
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = col(COIN);
      ctx.lineWidth = 4;
      ctx.beginPath();
      // round Spark, which is not centred on the hitbox when it stands on the ground
      const cy = sim.mode === "cube" ? BODY.cube.hh * UNIT - SPARK_H / 2 : 0;
      ctx.arc(0, cy, (sim.mode === "ufo" ? 1 : 0.8) * UNIT, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Spark, drawn around the hitbox's centre. On the ground (cube mode) the
   * skateboard's wheels sit on the bottom of the hitbox; in the flying sections
   * the ship or the jetpack is centred on it.
   */
  sparkBody(mode, lean) {
    const { ctx } = this;
    ctx.rotate(lean);
    if (this.spark.drawVehicle(ctx, mode, SPARK_H)) return;
    this.spark.draw(ctx, 0, mode === "cube" ? BODY.cube.hh * UNIT : SPARK_H / 2, SPARK_H);
  }

  drawParticles(f) {
    const { ctx } = this;
    for (const p of f.particles) {
      const a = clamp(p.life / p.max, 0, 1);
      const s = p.size * (p.shrink ? 0.3 + 0.7 * a : 1);
      ctx.fillStyle = `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${a})`;
      const px = (p.x - f.camX) * UNIT;
      const py = FLOOR_Y - p.y * UNIT;
      if (p.rot) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rot);
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.restore();
      } else {
        ctx.fillRect(px - s / 2, py - s / 2, s, s);
      }
    }
  }

  /** "+10" popping up where a coin was taken (placed through the view flip, upright on screen). */
  drawFloaters(f, mx, fy) {
    const list = f.floaters;
    if (!list || !list.length) return;
    const { ctx } = this;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 28px ${FONT}`;
    ctx.lineWidth = 6;
    for (const p of list) {
      const a = clamp(p.life / p.max, 0, 1);
      const sx = (p.x - f.camX) * UNIT;
      const sy = FLOOR_Y - p.y * UNIT;
      const px = VIEW_W / 2 + mx * (sx - VIEW_W / 2);
      const py = VIEW_H / 2 + fy * (sy - VIEW_H / 2) - (1 - a) * 56;
      ctx.strokeStyle = `rgba(1,1,1,${a})`; // #010101
      ctx.strokeText(p.text, px, py);
      ctx.fillStyle = `rgba(227,252,129,${a})`; // #E3FC81
      ctx.fillText(p.text, px, py);
    }
  }

  // ---- HUD + overlays -------------------------------------------------------

  /**
   * Score / stage / best, laid out like the Figma "UI Game" frame (1280 px wide;
   * the pause button that sits left of the score is a DOM button, see DinoGame.jsx).
   */
  drawHud(f) {
    const { ctx } = this;
    const A = this.artOn();
    const left = 118; // 53 (frame margin) + 49 (pause button) + 16 (gap)
    const right = VIEW_W - 53;
    ctx.save();
    if (A) {
      // a soft shadow keeps the white text readable on the bright sky
      ctx.shadowColor = "rgba(0,0,0,0.3)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
    }
    ctx.textBaseline = "top";

    // Score
    ctx.textAlign = "left";
    ctx.fillStyle = HUD_LABEL;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText("Score", left + 2, 38);
    ctx.fillStyle = HUD_WHITE;
    ctx.font = `600 32px ${NUM}`;
    ctx.fillText(pad6(f.score), left, 52);

    // coins collected this run (+10 points each) and the lifetime total
    const cy = 104;
    if (A && isLoaded(A.coin)) {
      const ch = 22;
      ctx.drawImage(A.coin, left - 1, cy - ch / 2, (ch * A.coin.naturalWidth) / A.coin.naturalHeight, ch);
    } else {
      ctx.save();
      ctx.translate(left + 9, cy);
      this.coinShape(9, 1);
      ctx.restore();
    }
    ctx.textBaseline = "middle";
    ctx.fillStyle = col(COIN);
    ctx.font = `600 20px ${NUM}`;
    const coins = `×${f.coins || 0}`;
    ctx.fillText(coins, left + 26, cy + 1);
    const cw = ctx.measureText(coins).width;
    ctx.fillStyle = HUD_LABEL;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(`Total ${(f.totalCoins || 0).toLocaleString("en-US")}`, left + 26 + cw + 14, cy + 1);
    ctx.textBaseline = "top";

    // Best
    ctx.textAlign = "right";
    ctx.fillStyle = HUD_LABEL;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText("Best", right - 4, 38);
    ctx.fillStyle = HUD_LIME;
    ctx.font = `600 32px ${NUM}`;
    ctx.fillText(pad6(Math.max(f.best, f.score)), right, 52);

    // stage label + progress to the next stage
    const frac = clamp((f.dist % STAGE_LEN) / STAGE_LEN, 0, 1);
    const bw = 183;
    ctx.textAlign = "center";
    ctx.fillStyle = HUD_LABEL;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(`Stage ${f.stage + 1}`, VIEW_W / 2, 38);
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fillRect(VIEW_W / 2 - bw / 2, 65, bw, 4);
    ctx.fillStyle = HUD_LIME;
    ctx.fillRect(VIEW_W / 2 - bw / 2, 65, bw * frac, 4);
    ctx.restore();
  }

  drawOverlays(f) {
    const { ctx } = this;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (f.banner && f.banner.t > 0) {
      const a = clamp(f.banner.t / 0.6, 0, 1) * clamp((1.8 - f.banner.t) / 0.25, 0, 1);
      const scale = 1 + (1.8 - f.banner.t) * 0.04;
      ctx.save();
      ctx.translate(VIEW_W / 2, 210);
      ctx.scale(scale, scale);
      ctx.font = `700 64px ${FONT}`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = `rgba(10,6,24,${a})`;
      ctx.strokeText(f.banner.text, 0, 0);
      ctx.fillStyle = `rgba(226,255,13,${a})`;
      ctx.fillText(f.banner.text, 0, 0);
      ctx.restore();
    }

    if (f.hint && f.hint.t > 0) {
      const a = clamp(f.hint.t / 0.5, 0, 1);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.font = `400 30px ${FONT}`;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillText(f.hint.text, VIEW_W / 2, VIEW_H / 2);
      ctx.restore();
    }

    if (f.countdown > 0) {
      const n = Math.ceil(f.countdown);
      const frac = f.countdown - Math.floor(f.countdown || 0.0001);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.save();
      ctx.translate(VIEW_W / 2, VIEW_H / 2);
      ctx.scale(1 + (1 - frac) * 0.25, 1 + (1 - frac) * 0.25);
      ctx.font = `700 150px ${FONT}`;
      ctx.lineWidth = 14;
      ctx.strokeStyle = col(INK);
      ctx.strokeText(String(n), 0, 0);
      ctx.fillStyle = col(ACID);
      ctx.fillText(String(n), 0, 0);
      ctx.restore();
    }
  }
}
