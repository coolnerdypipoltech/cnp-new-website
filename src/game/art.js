/**
 * The world's art: sky, ground, ceiling, blocks, hazards and coins. The files
 * are the web-sized copies in public/game (made from the originals in
 * art-src/game by scripts/optimize-game-assets.cjs).
 *
 * Loading is lazy and forgiving: the renderer keeps drawing its plain shapes
 * until `art.ready` flips (the core images have arrived), and each extra
 * (hazards, coin) is simply skipped until it has loaded. Nothing here touches
 * the simulation, so hitboxes are the same with or without art.
 */

/** Drawn height of the ground strip, in logical px (the file is ~2x that, for sharp screens). */
export const FLOOR_H = 190;
/** Where the walking line sits in the ground strip, as a fraction of its height (the player stands in the grass). */
export const FLOOR_LINE = 0.215;
/**
 * The ground's end pieces are given a strip of the middle piece that fades out
 * (this many file px), so they melt into the middle wherever it happens to be.
 */
export const GROUND_BLEND = 140;
/**
 * Blocks that stand side by side are drawn as one piece of land out of the
 * ground strip: its top rows (down to this share of its height) are the grass,
 * and the soil below that fills the body.
 */
export const TURF = 0.66;
const SOIL_END = 0.94;
/** Share of a soil row that fades into the one above it. */
export const SOIL_BLEND = 0.3;
/** Drawn height of the ceiling strip. */
export const CEIL_H = 200;
/** Where the ceiling line sits in the ceiling strip, as a fraction of its height. */
export const CEIL_LINE = 0.935;

/**
 * Small raised platforms, used whole for low blocks (the one whose shape is
 * closest to the block's). `line` is where the walking line sits, as a fraction
 * of the picture's height.
 */
export const PLATFORMS = [
  { file: "platform-1", line: 0.19 },
  { file: "platform-2", line: 0.22 },
  { file: "platform-3", line: 0.19 },
];

/**
 * Long low blocks are one island, its middle cut to the length needed.
 * `end` is the share of the picture's width that holds a rounded end, `blend`
 * the fade that joins the far end to the middle, `soil` how far the soil sits
 * inside the grass (that much of the grass overhangs the block on each side).
 */
export const ISLAND = { line: 0.22, end: 0.07, blend: 0.035, soil: 0.012 };

/**
 * Chunks of land tall blocks are built from. Every number is a fraction of the
 * sprite (so the files can be swapped for others of any size):
 *   cap    where the grass ends and the plain soil starts (rows above it are the "cap")
 *   base   rows at the bottom kept as they are (the rocky feet)
 *   bodyX  the soil's left and right edge (the grass overhangs it a bit)
 *   lawn   where the top of the grass is, to sit the walking line inside it
 * "column" skins are narrow pillars scaled to the block's width; "wide" ones
 * are tiled sideways between two end pieces (`edge` wide) for long blocks.
 */
export const SKINS = [
  { file: "pillar-1", mode: "column", cap: 0.23, base: 0.07, bodyX: [0.15, 0.834], lawn: 0.02 },
  { file: "pillar-2", mode: "column", cap: 0.225, base: 0.05, bodyX: [0.098, 0.899], lawn: 0.02 },
  { file: "terrain-1", mode: "wide", cap: 0.405, base: 0.09, bodyX: [0.048, 0.945], lawn: 0.04, edge: 0.14 },
  { file: "terrain-2", mode: "wide", cap: 0.37, base: 0.06, bodyX: [0.058, 0.942], lawn: 0.04, edge: 0.14 },
];

/** How many hazard pictures there are (public/game/obstacles/1.webp ... N.webp). */
export const OBSTACLE_COUNT = 5;

// webpack swaps `process.env.PUBLIC_URL` for the site's base path (a `typeof process` guard would defeat that)
const publicUrl = () => process.env.PUBLIC_URL || "";

export const isLoaded = (img) => !!img && img.complete && img.naturalWidth > 0;

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Fade a vertical strip of a canvas from solid to nothing, in the direction `dir` (1: rightwards, -1: leftwards). */
function fade(cx, x, w, h, dir) {
  const g = cx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(dir > 0 ? 0 : 1, "rgba(0,0,0,0)");
  g.addColorStop(dir > 0 ? 1 : 0, "rgba(0,0,0,1)");
  cx.globalCompositeOperation = "destination-out";
  cx.fillStyle = g;
  cx.fillRect(x, 0, w, h);
  cx.globalCompositeOperation = "source-over";
}

/** An end piece plus a fading strip of the middle that continues it. `side` -1 is the left end. */
function groundEnd(end, mid, side) {
  const w = end.naturalWidth;
  const h = end.naturalHeight;
  const b = GROUND_BLEND;
  const canvas = makeCanvas(w + b, h);
  const cx = canvas.getContext("2d");
  if (side < 0) {
    cx.drawImage(end, 0, 0);
    cx.drawImage(mid, 0, 0, b, h, w, 0, b, h);
    fade(cx, w, b, h, 1);
  } else {
    cx.drawImage(mid, mid.naturalWidth - b, 0, b, h, 0, 0, b, h);
    cx.drawImage(end, b, 0);
    fade(cx, 0, b, h, -1);
  }
  return { canvas, width: w };
}

/** The grass rows of some pictures, side by side, the soil under them fading out. */
function turfStrip(...images) {
  const h = images[0].naturalHeight || images[0].height;
  const cut = Math.round(h * TURF);
  const w = images.reduce((sum, img) => sum + (img.naturalWidth || img.width), 0);
  const canvas = makeCanvas(w, cut);
  const cx = canvas.getContext("2d");
  let x = 0;
  for (const img of images) {
    const iw = img.naturalWidth || img.width;
    cx.drawImage(img, 0, 0, iw, cut, x, 0, iw, cut);
    x += iw;
  }
  const g = cx.createLinearGradient(0, cut - h * 0.1, 0, cut);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,1)");
  cx.globalCompositeOperation = "destination-out";
  cx.fillStyle = g;
  cx.fillRect(0, cut - h * 0.1, w, h * 0.1);
  cx.globalCompositeOperation = "source-over";
  return canvas;
}

/** The soil rows of the ground, their top fading in, to be laid over one another downwards. */
function soilTile(...images) {
  const h = images[0].naturalHeight;
  const from = Math.round(h * TURF);
  const rows = Math.round(h * SOIL_END) - from;
  const w = images.reduce((sum, img) => sum + img.naturalWidth, 0);
  const canvas = makeCanvas(w, rows);
  const cx = canvas.getContext("2d");
  let x = 0;
  for (const img of images) {
    cx.drawImage(img, 0, from, img.naturalWidth, rows, x, 0, img.naturalWidth, rows);
    x += img.naturalWidth;
  }
  const g = cx.createLinearGradient(0, 0, 0, rows * SOIL_BLEND);
  g.addColorStop(0, "rgba(0,0,0,1)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  cx.globalCompositeOperation = "destination-out";
  cx.fillStyle = g;
  cx.fillRect(0, 0, w, rows * SOIL_BLEND);
  cx.globalCompositeOperation = "source-over";
  return canvas;
}

/** Average colour of a horizontal band of an image (fractions of its height), ignoring transparent pixels. */
function bandColour(img, from, to, fallback) {
  try {
    const w = img.naturalWidth;
    const y0 = Math.floor(from * img.naturalHeight);
    const hh = Math.max(1, Math.floor((to - from) * img.naturalHeight));
    const c = makeCanvas(w, hh);
    const cx = c.getContext("2d");
    cx.drawImage(img, 0, y0, w, hh, 0, 0, w, hh);
    const d = cx.getImageData(0, 0, w, hh).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 220) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
        n++;
      }
    }
    if (n) return [r / n, g / n, b / n];
  } catch {
    /* canvas not readable: the fallback is fine */
  }
  return fallback;
}

/** The same sprite on a canvas with a soft coloured rim, so hazards read against the meadow. */
export function withGlow(img, colour = "rgba(255,45,149,0.95)", blur = 9) {
  const pad = blur + 2;
  const c = makeCanvas(img.naturalWidth + pad * 2, img.naturalHeight + pad * 2);
  const cx = c.getContext("2d");
  cx.shadowColor = colour;
  cx.shadowBlur = blur;
  cx.drawImage(img, pad, pad);
  cx.drawImage(img, pad, pad); // twice: the first pass only makes the glow, the second keeps the picture crisp
  return { canvas: c, pad };
}

/** Start loading everything. Returns null where there are no images (Node, tests). */
export function loadArt() {
  if (typeof Image === "undefined" || typeof document === "undefined") return null;
  const base = `${publicUrl()}/game/`;
  const art = {
    ready: false,
    bg: null,
    /** ground: the two middle pieces, and the two ends (built once they have loaded) */
    ground: null,
    groundSmall: null,
    groundL: null,
    groundR: null,
    capL: null,
    capR: null,
    /** joined blocks: grass (middle and both ends) and soil, built from the ground */
    turf: null,
    turfL: null,
    turfR: null,
    soil: null,
    soilColour: [222, 62, 82],
    island: null,
    /** the island's far end with its fade, built once it has loaded */
    islandEnd: null,
    platforms: PLATFORMS.map(() => null),
    ceiling: null,
    coin: null,
    skins: SKINS.map(() => null),
    /** soil colour at the top of the ceiling strip, used to fill above it when the ceiling is low */
    ceilingSoil: [120, 48, 80],
    obstacles: Array.from({ length: OBSTACLE_COUNT }, () => ({ img: null, sprite: null })),
  };

  const check = () => {
    const core = [
      art.bg, art.ground, art.groundSmall, art.groundL, art.groundR,
      art.island, art.ceiling, ...art.platforms, ...art.skins,
    ];
    if (art.ready || !core.every(isLoaded)) return;
    art.capL = groundEnd(art.groundL, art.ground, -1);
    art.capR = groundEnd(art.groundR, art.ground, 1);
    art.turf = turfStrip(art.ground, art.groundSmall);
    art.turfL = turfStrip(art.capL.canvas);
    art.turfR = turfStrip(art.capR.canvas);
    art.soil = soilTile(art.ground, art.groundSmall);
    art.soilColour = bandColour(art.ground, TURF, SOIL_END, art.soilColour);

    const W = art.island.naturalWidth;
    const H = art.island.naturalHeight;
    const end = Math.round(ISLAND.end * W);
    const blend = Math.round(ISLAND.blend * W);
    const canvas = makeCanvas(end + blend, H);
    const cx = canvas.getContext("2d");
    cx.drawImage(art.island, W - end - blend, 0, end + blend, H, 0, 0, end + blend, H);
    fade(cx, 0, blend, H, -1);
    art.islandEnd = { canvas, end, blend };

    art.ceilingSoil = bandColour(art.ceiling, 0.04, 0.12, art.ceilingSoil);
    art.ready = true;
  };
  const get = (name, after) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (after) after(img);
      check();
    };
    img.src = `${base}${name}.webp`;
    return img;
  };

  art.bg = get("bg");
  art.ground = get("ground");
  art.groundSmall = get("ground-small");
  art.groundL = get("ground-l");
  art.groundR = get("ground-r");
  art.island = get("island");
  art.ceiling = get("ceiling");
  PLATFORMS.forEach((p, i) => {
    art.platforms[i] = get(p.file);
  });
  SKINS.forEach((s, i) => {
    art.skins[i] = get(s.file);
  });
  art.coin = get("coin");
  art.obstacles.forEach((slot, i) => {
    slot.img = get(`obstacles/${i + 1}`, (img) => {
      slot.sprite = withGlow(img);
    });
  });
  return art;
}
