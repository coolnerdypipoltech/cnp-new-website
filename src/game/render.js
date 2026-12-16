/**
 * Canvas renderer. Everything is a simple shape on purpose (placeholder art):
 * swap the draw* methods for sprites later without touching the game logic.
 *
 * Draws in logical coordinates (VIEW_W x VIEW_H); the engine scales the
 * context to the real canvas size.
 */

import {
  CEIL_Y,
  COIN_R,
  FLOOR_Y,
  STAGE_LEN,
  UNIT,
  VIEW_H,
  VIEW_W,
} from "./config.js";
import { CAP_H, GROUND_H, isLoaded } from "./art.js";

const FONT = '"Horizon", "Arial Black", Impact, sans-serif';
const NUM = '"Montserrat", system-ui, sans-serif'; // HUD numbers (Figma: Montserrat SemiBold)
const HUD_GREY = "#aca8b4";
const HUD_WHITE = "#fffefe";
const HUD_LIME = "#e5ff21";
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
const easeOut = (t) => 1 - (1 - t) ** 3;
// a scale of exactly 0 would make the canvas transform singular
const viewScale = (m) => (m === undefined ? 1 : Math.abs(m) < 0.001 ? 0.001 : m);

const col = (c, a = 1) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const clonePal = (p) =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.slice()]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const pad6 = (n) => String(Math.max(0, Math.floor(n))).padStart(6, "0");

/** A rounded-rectangle path (roundRect is not everywhere yet). */
function roundedRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  /** `art` is the (lazily loaded) world art from art.js; without it the plain shapes are drawn. */
  constructor(ctx, art = null) {
    this.art = art;
    this.ctx = ctx;
    this.pal = clonePal(PALETTES[0]);
    this.target = PALETTES[0];
    this.scratch = [];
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

    this.drawBackground(f);
    if (f.attract) {
      this.drawAttractGround(f);
      this.drawCubeShape(f.attractX, f.attractY, f.attractRot);
    } else {
      this.drawWorld(f);
      this.drawParticles(f);
      if (!f.sim.dead) this.drawPlayer(f);
    }
    ctx.restore();

    if (!f.attract) this.drawFloaters(f, mx, fy);
    if (f.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${clamp(f.flash, 0, 1) * 0.55})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    this.drawVignette(this.artOn() ? 0.22 : 0.45);
    if (f.dim > 0) {
      ctx.fillStyle = `rgba(0,0,0,${0.55 * f.dim})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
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

  /** Painted sky + hills, drifting slowly; every other copy is mirrored so the join never shows. */
  drawSky(f, A) {
    const { ctx, pal } = this;
    const off = f.camX * UNIT * 0.05;
    const k = Math.floor(off / VIEW_W);
    const ox = off - k * VIEW_W;
    for (let i = 0; i < 2; i++) {
      const x = i * VIEW_W - ox;
      if ((k + i) & 1) {
        ctx.save();
        ctx.translate(x + VIEW_W, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(A.bg, 0, 0, VIEW_W, VIEW_H);
        ctx.restore();
      } else {
        ctx.drawImage(A.bg, x, 0, VIEW_W + 1, VIEW_H);
      }
    }

    // later stages colour the sky with their palette (the first stage is the art as painted)
    const base = PALETTES[0].glow;
    const away = Math.abs(pal.glow[0] - base[0]) + Math.abs(pal.glow[1] - base[1]) + Math.abs(pal.glow[2] - base[2]);
    const tint = clamp(away / 260, 0, 1) * 0.55;
    if (tint > 0.01) {
      ctx.globalCompositeOperation = "color";
      ctx.fillStyle = col(pal.glow, tint);
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.globalCompositeOperation = "source-over";
    }

    this.drawIslands(f, A);
  }

  /** Floating islands far behind the road (decoration only: they are never solid). */
  drawIslands(f, A) {
    const { ctx } = this;
    const spacing = 760;
    const off = f.camX * UNIT * 0.2;
    const first = Math.floor(off / spacing) - 1;
    ctx.globalAlpha = 0.5; // hazy and far away: they must never look like something to land on
    for (let i = first; i <= first + Math.ceil(VIEW_W / spacing) + 2; i++) {
      if (hash(i * 3.7 + 1) < 0.3) continue;
      const img = A.islands[Math.floor(hash(i * 5.1 + 2) * A.islands.length) % A.islands.length];
      if (!isLoaded(img)) continue;
      const w = 130 + hash(i * 2.3 + 3) * 110;
      const h = (w * img.naturalHeight) / img.naturalWidth;
      const x = i * spacing + hash(i * 9.7 + 4) * (spacing - w) - off;
      if (x > VIEW_W || x + w < 0) continue;
      const y = 70 + hash(i * 1.9 + 5) * 170 + Math.sin(f.time * 0.7 + i * 2) * 6;
      ctx.drawImage(img, x, y, w, h);
    }
    ctx.globalAlpha = 1;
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
    const x0 = f.camX - 2;
    const x1 = f.camX + VIEW_W / UNIT + 2;
    const list = f.world.near(x0, x1, this.scratch);

    // From stage 7 the road only exists up to `hx` (see lookAheadAt in
    // config.js): past it nothing is built yet, closer to it things grow in.
    const hx = f.buildX;
    const limited = hx < x1;
    if (limited) this.drawUnbuilt(f, hx, x1);
    const built = (o) => (limited ? clamp((hx - o.x) / BUILD_BAND, 0, 1) : 1);

    // floors, merging neighbouring chunks into one span
    const floor = (a, b) => {
      if (!limited) return this.floorSpan(a, b, f.camX, a > x0, b < x1);
      if (a >= hx) return undefined;
      return this.floorSpan(a, Math.min(b, hx), f.camX, a > x0, b < x1 && b < hx);
    };
    let a = null;
    let b = 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.t !== "floor") continue;
      if (a !== null && o.x <= b + 0.01) {
        b = Math.max(b, o.x + o.w);
      } else {
        if (a !== null) floor(a, b);
        a = o.x;
        b = o.x + o.w;
      }
    }
    if (a !== null) floor(a, b);

    if (f.sim.ceil < 12.5) this.drawCeiling(f, limited ? hx : Infinity);

    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.t !== "block") continue;
      const p = built(o);
      if (p > 0) this.drawBlock(o, f.camX, p);
    }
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
      this.groundArt(A, px0, px1, camX, edgeL, edgeR);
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
   * The ground slab: a left end where the floor starts after a pit, a middle
   * that tiles (scrolling with the world) and a right end before the next pit.
   * Its walkable line is FLOOR_Y, about a third of the way down the slab.
   */
  groundArt(A, px0, px1, camX, edgeL, edgeR) {
    const { ctx } = this;
    const top = VIEW_H - GROUND_H;
    const wOf = (img) => (img.naturalWidth * GROUND_H) / img.naturalHeight;
    let lw = edgeL ? wOf(A.groundL) : 0;
    let rw = edgeR ? wOf(A.groundR) : 0;
    // a short stretch of road: squeeze the two ends so they still fit
    const squeeze = Math.min(1, (px1 - px0) / (lw + rw || 1));
    lw *= squeeze;
    rw *= squeeze;
    const a = px0 + lw * 0.5;
    const b = px1 - rw * 0.5;

    const tw = wOf(A.ground);
    const shift = camX * UNIT;
    ctx.save();
    ctx.beginPath();
    ctx.rect(a, top - 24, b - a, VIEW_H - top + 28);
    ctx.clip();
    // every other tile is mirrored, so the ends of the tiles always meet like with like
    for (let n = Math.floor((a + shift) / tw); n * tw - shift < b; n++) {
      const x = n * tw - shift;
      if (n & 1) {
        ctx.save();
        ctx.translate(x + tw + 1, top);
        ctx.scale(-1, 1);
        ctx.drawImage(A.ground, 0, 0, tw + 1, GROUND_H);
        ctx.restore();
      } else {
        ctx.drawImage(A.ground, x, top, tw + 1, GROUND_H);
      }
    }
    ctx.restore();
    if (lw) ctx.drawImage(A.groundLF, px0, top, lw, GROUND_H);
    if (rw) ctx.drawImage(A.groundRF, px1 - rw, top, rw, GROUND_H);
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
      // the same slab upside down, meadow facing the player; plain pink above it
      const [pr, pg, pb] = A.capPink;
      ctx.fillStyle = col([pr * 0.8, pg * 0.8, pb * 0.8]);
      ctx.fillRect(0, 0, VIEW_W, cy);
      const tw = (A.ground.naturalWidth * GROUND_H) / A.ground.naturalHeight;
      const shift = f.camX * UNIT;
      ctx.translate(0, cy);
      ctx.scale(1, -1);
      for (let n = Math.floor(shift / tw); n * tw - shift < VIEW_W; n++) {
        const x = n * tw - shift;
        if (n & 1) {
          ctx.save();
          ctx.translate(x + tw + 1, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(A.ground, 0, 0, tw + 1, GROUND_H);
          ctx.restore();
        } else {
          ctx.drawImage(A.ground, x, 0, tw + 1, GROUND_H);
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
   * A block as a chunk of the meadow world: a pink body under a cap of grass
   * (on the underside for blocks that hang from the ceiling). The top edge is
   * kept flat on purpose, it is the surface the player lands on.
   */
  blockArt(A, o, x, top, w, h) {
    const { ctx } = this;
    const hang = o.y + o.h >= CEIL_Y - 0.01;
    const R = Math.min(16, w / 2, h / 2);
    const [pr, pg, pb] = A.capPink;
    const dark = col([pr * 0.62, pg * 0.62, pb * 0.72]);

    ctx.save();
    ctx.beginPath();
    roundedRect(ctx, x, top, w, h, R);
    ctx.clip();
    const g = ctx.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, hang ? dark : col(A.capPink));
    g.addColorStop(1, hang ? col(A.capPink) : dark);
    ctx.fillStyle = g;
    ctx.fillRect(x, top, w, h);

    // shaded sides and a lighter middle: a rounded chunk of rock, not a flat panel
    const e = Math.min(0.5, 16 / w);
    const sh = ctx.createLinearGradient(x, 0, x + w, 0);
    sh.addColorStop(0, "rgba(40,0,40,0.4)");
    sh.addColorStop(e, "rgba(40,0,40,0)");
    sh.addColorStop(0.5, "rgba(255,170,210,0.12)");
    sh.addColorStop(1 - e, "rgba(40,0,40,0)");
    sh.addColorStop(1, "rgba(40,0,40,0.4)");
    ctx.fillStyle = sh;
    ctx.fillRect(x, top, w, h);

    // grass cap, tiled across (every other tile mirrored, so there is no visible join)
    const capH = Math.min(h, CAP_H);
    const cy = hang ? top + h - capH : top;
    const tw = (A.cap.naturalWidth * CAP_H) / A.cap.naturalHeight;
    const first = Math.floor(hash(o.x * 3.1 + o.y) * 6);
    const iw = A.cap.naturalWidth;
    const ih = (A.cap.naturalHeight * capH) / CAP_H;
    for (let i = 0; i * tw < w; i++) {
      const flipX = (first + i) & 1;
      const tx = x + i * tw;
      ctx.save();
      ctx.translate(flipX ? tx + tw + 1 : tx, hang ? cy + capH : cy);
      ctx.scale(flipX ? -1 : 1, hang ? -1 : 1);
      ctx.drawImage(A.cap, 0, 0, iw, ih, 0, 0, tw + 1, capH);
      ctx.restore();
    }
    ctx.restore();

    // a soft rim, and a light edge on the landing surface
    ctx.beginPath();
    roundedRect(ctx, x + 1, top + 1, w - 2, h - 2, R);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(70,10,60,0.5)";
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillRect(x + R, hang ? top + h - 3 : top + 1, Math.max(0, w - 2 * R), 2);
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
   * A hazard drawn as one of the toys (same cell and hitbox as the old spike):
   * about a unit tall, standing on a small pink glow that marks where it hurts.
   * Returns false while the art is not there, so the plain spike is drawn.
   */
  toy(o, x, base, up) {
    const A = this.artOn();
    if (!A) return false;
    const slot = A.props[Math.floor(hash(Math.round(o.x * 4) * 1.37 + o.y * 7.1) * A.props.length) % A.props.length];
    const spr = slot.sprite;
    if (!spr) return false;
    const { ctx } = this;
    const { canvas, pad } = spr;
    const iw = canvas.width - pad * 2;
    const ih = canvas.height - pad * 2;
    let h = UNIT;
    let w = (h * iw) / ih;
    if (w > UNIT + 12) {
      w = UNIT + 12;
      h = (w * ih) / iw;
    }
    const k = w / iw;
    const cx = x + UNIT / 2;

    ctx.save();
    ctx.translate(cx, base);
    if (!up) ctx.scale(1, -1);
    // glow on the ground it stands on
    const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, UNIT * 0.55);
    rg.addColorStop(0, "rgba(255,70,150,0.85)");
    rg.addColorStop(1, "rgba(255,70,150,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(0, 0, UNIT * 0.55, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(canvas, -w / 2 - pad * k, -h - pad * k, canvas.width * k, canvas.height * k);
    ctx.restore();
    return true;
  }

  drawPad(o, f, p = 1) {
    const { ctx } = this;
    const x = (o.x - f.camX) * UNIT;
    if (x > VIEW_W || x + UNIT < 0) return;
    const y = FLOOR_Y - o.y * UNIT;
    if (p < 1) {
      ctx.save();
      ctx.globalAlpha = p;
      ctx.translate(0, y);
      ctx.scale(1, Math.max(0.02, easeOut(p)));
      ctx.translate(0, -y);
    }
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
      // the CD: a little bigger than the hitbox so it reads from afar
      const r = COIN_R * UNIT * 1.45;
      const rw = (r * A.coin.naturalWidth) / A.coin.naturalHeight;
      ctx.shadowColor = "rgba(170,230,255,0.95)";
      ctx.shadowBlur = 14;
      ctx.drawImage(A.coin, -rw * spin, -r, 2 * rw * spin, 2 * r);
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
    ctx.save();
    if (p < 1) {
      ctx.globalAlpha = p;
      ctx.translate(x, 0);
      ctx.scale(easeOut(p), 1);
      ctx.translate(-x, 0);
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
    const gy = FLOOR_Y - 3.4 * UNIT;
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
    if (sim.mode === "cube") {
      ctx.rotate(f.rot);
      this.cubeBody(0.46 * UNIT * 2);
    } else if (sim.mode === "ship") {
      ctx.rotate(clamp(Math.atan2(sim.vy, sim.speed * 1.2), -0.7, 0.7));
      this.shipBody();
    } else {
      ctx.rotate(clamp(-sim.vy * 0.012, -0.25, 0.25));
      this.ufoBody(f.time);
    }
    ctx.restore();
    if (ghost) {
      // a thin gold ring marks the shield
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = col(COIN);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 0.78 * UNIT, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawCubeShape(px, py, rot) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rot);
    this.cubeBody(0.46 * UNIT * 2);
    ctx.restore();
  }

  cubeBody(s) {
    const { ctx } = this;
    const h = s / 2;
    ctx.lineJoin = "round";
    ctx.fillStyle = col(ACID);
    ctx.strokeStyle = col(INK);
    ctx.lineWidth = 5;
    ctx.fillRect(-h, -h, s, s);
    ctx.strokeRect(-h, -h, s, s);
    // inner frame
    ctx.fillStyle = "rgba(0,0,0,0.12)";
    ctx.fillRect(-h + 9, -h + 9, s - 18, s - 18);
    // eyes
    ctx.fillStyle = col(INK);
    ctx.fillRect(-h * 0.5, -h * 0.3, 11, 15);
    ctx.fillRect(h * 0.12, -h * 0.3, 11, 15);
    ctx.fillRect(-h * 0.45, h * 0.28, s * 0.62, 6);
  }

  shipBody() {
    const { ctx } = this;
    const u = UNIT;
    ctx.lineJoin = "round";
    ctx.lineWidth = 5;
    ctx.strokeStyle = col(INK);
    // cockpit cube
    ctx.fillStyle = col(ACID);
    ctx.fillRect(-0.34 * u, -0.5 * u, 0.5 * u, 0.5 * u);
    ctx.strokeRect(-0.34 * u, -0.5 * u, 0.5 * u, 0.5 * u);
    ctx.fillStyle = col(INK);
    ctx.fillRect(-0.2 * u, -0.38 * u, 8, 10);
    ctx.fillRect(0.02 * u, -0.38 * u, 8, 10);
    // hull
    ctx.beginPath();
    ctx.moveTo(-0.52 * u, -0.1 * u);
    ctx.lineTo(0.46 * u, -0.1 * u);
    ctx.lineTo(0.6 * u, 0.06 * u);
    ctx.lineTo(0.36 * u, 0.28 * u);
    ctx.lineTo(-0.5 * u, 0.28 * u);
    ctx.closePath();
    ctx.fillStyle = col([209, 66, 164]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.fillRect(-0.4 * u, -0.04 * u, 0.7 * u, 6);
  }

  ufoBody(time) {
    const { ctx } = this;
    const u = UNIT;
    ctx.lineJoin = "round";
    ctx.lineWidth = 5;
    ctx.strokeStyle = col(INK);
    // dome
    ctx.beginPath();
    ctx.arc(0, -0.02 * u, 0.3 * u, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = col(ACID);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = col(INK);
    ctx.fillRect(-0.14 * u, -0.16 * u, 8, 10);
    ctx.fillRect(0.04 * u, -0.16 * u, 8, 10);
    // saucer
    ctx.beginPath();
    ctx.ellipse(0, 0.08 * u, 0.56 * u, 0.2 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = col([40, 146, 251]);
    ctx.fill();
    ctx.stroke();
    // blinking lights
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = (Math.floor(time * 6) + i) % 3 === 0 ? "#fff" : col(ACID);
      ctx.fillRect(i * 0.28 * u - 4, 0.06 * u, 8, 8);
    }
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
      ctx.strokeStyle = `rgba(10,6,24,${a})`;
      ctx.strokeText(p.text, px, py);
      ctx.fillStyle = `rgba(255,196,0,${a})`;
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
      // the painted sky is bright: a soft dark band behind the HUD keeps the Figma colours readable
      const g = ctx.createLinearGradient(0, 0, 0, 175);
      g.addColorStop(0, "rgba(14,4,44,0.6)");
      g.addColorStop(0.55, "rgba(14,4,44,0.26)");
      g.addColorStop(1, "rgba(14,4,44,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, 175);
      ctx.shadowColor = "rgba(10,0,40,0.55)";
      ctx.shadowBlur = 5;
    }
    ctx.textBaseline = "top";

    // Score
    ctx.textAlign = "left";
    ctx.fillStyle = HUD_GREY;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText("Score", left + 2, 38);
    ctx.fillStyle = HUD_WHITE;
    ctx.font = `600 32px ${NUM}`;
    ctx.fillText(pad6(f.score), left, 52);

    // coins collected this run (+10 points each) and the lifetime total
    const cy = 104;
    if (A && isLoaded(A.coin)) {
      const ch = 20;
      ctx.drawImage(A.coin, left, cy - ch / 2, (ch * A.coin.naturalWidth) / A.coin.naturalHeight, ch);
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
    ctx.fillStyle = HUD_GREY;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(`Total ${(f.totalCoins || 0).toLocaleString("en-US")}`, left + 26 + cw + 14, cy + 1);
    ctx.textBaseline = "top";

    // Best
    ctx.textAlign = "right";
    ctx.fillStyle = HUD_GREY;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText("Best", right - 4, 38);
    ctx.fillStyle = HUD_LIME;
    ctx.font = `600 32px ${NUM}`;
    ctx.fillText(pad6(Math.max(f.best, f.score)), right, 52);

    // stage label + progress to the next stage
    const frac = clamp((f.dist % STAGE_LEN) / STAGE_LEN, 0, 1);
    const bw = 183;
    ctx.textAlign = "center";
    ctx.fillStyle = HUD_GREY;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText(`Stage ${f.stage + 1}`, VIEW_W / 2, 38);
    ctx.fillStyle = "rgba(217,217,217,0.3)";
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
      ctx.font = `400 30px ${FONT}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(0,0,0,${a * 0.6})`;
      ctx.strokeText(f.hint.text, VIEW_W / 2, VIEW_H / 2);
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillText(f.hint.text, VIEW_W / 2, VIEW_H / 2);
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
