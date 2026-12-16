/**
 * The world's art: sky, ground, hazards, coins and decoration. The files are
 * the web-sized copies in public/game/web (made from the originals in
 * public/game by scripts/optimize-game-assets.cjs).
 *
 * Loading is lazy and forgiving: the renderer keeps drawing its plain shapes
 * until `art.ready` flips (the core images have arrived), and each extra
 * (props, islands, coin) is simply skipped until it has loaded. Nothing here
 * touches the simulation, so hitboxes are the same with or without art.
 */

/** Drawn height of the ground slab, in logical px (the file is 2x that, for sharp screens). */
export const GROUND_H = 200;
/** Height of the grass cap on top of blocks, in logical px. */
export const CAP_H = 55;

/** Toys used as hazards, one per spike (picked from the spike's position, so it never changes). */
export const PROP_SLUGS = [
  "arcade",
  "floral",
  "folder",
  "computer",
  "gamepad",
  "camera",
  "heart",
  "hand",
  "bear",
  "radio",
  "bouquet",
  "phone",
];

/** Floating islands that drift by in the background. */
export const ISLAND_SLUGS = [
  "colinas",
  "compacta",
  "laguna",
  "puente",
  "mini",
  "escalones",
  "estanque",
  "ondulada",
  "rampa",
  "enredaderas",
  "montanas",
  "stair",
];

// webpack swaps `process.env.PUBLIC_URL` for the site's base path (a `typeof process` guard would defeat that)
const publicUrl = () => process.env.PUBLIC_URL || "";

export const isLoaded = (img) => !!img && img.complete && img.naturalWidth > 0;

/** Average colour of the lowest opaque pixels of an image: where a block's pink body has to start. */
function bottomColour(img) {
  try {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = 6;
    const cx = c.getContext("2d");
    cx.drawImage(img, 0, h - 6, w, 6, 0, 0, w, 6);
    const d = cx.getImageData(0, 0, w, 6).data;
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
    /* canvas not readable: the fallback below is fine */
  }
  return [205, 62, 120];
}

/** The same sprite drawn onto a canvas with a soft coloured rim, so hazards read against the meadow. */
export function withGlow(img, colour = "rgba(255,70,150,0.9)", blur = 10) {
  const pad = blur + 2;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth + pad * 2;
  c.height = img.naturalHeight + pad * 2;
  const cx = c.getContext("2d");
  cx.shadowColor = colour;
  cx.shadowBlur = blur;
  cx.drawImage(img, pad, pad);
  return { canvas: c, pad };
}

/** The image with its inner side (right, or left) faded out, so an end piece melts into the tiles next to it. */
function feathered(img, innerRight) {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cx = c.getContext("2d");
  cx.drawImage(img, 0, 0);
  cx.globalCompositeOperation = "destination-in";
  const g = cx.createLinearGradient(0, 0, c.width, 0);
  if (innerRight) {
    g.addColorStop(0, "#000");
    g.addColorStop(0.68, "#000");
    g.addColorStop(1, "rgba(0,0,0,0)");
  } else {
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.32, "#000");
    g.addColorStop(1, "#000");
  }
  cx.fillStyle = g;
  cx.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Start loading everything. Returns null where there are no images (Node, tests). */
export function loadArt() {
  if (typeof Image === "undefined" || typeof document === "undefined") return null;
  const base = `${publicUrl()}/game/web/`;
  const art = {
    ready: false,
    bg: null,
    ground: null,
    groundL: null,
    groundR: null,
    groundLF: null,
    groundRF: null,
    cap: null,
    coin: null,
    capPink: [205, 62, 120],
    props: PROP_SLUGS.map(() => ({ img: null, sprite: null })),
    islands: ISLAND_SLUGS.map(() => null),
  };

  const core = ["bg", "ground", "groundL", "groundR", "cap"];
  const check = () => {
    if (art.ready || !core.every((k) => isLoaded(art[k]))) return;
    art.capPink = bottomColour(art.cap);
    art.groundLF = feathered(art.groundL, true);
    art.groundRF = feathered(art.groundR, false);
    art.ready = true;
  };
  const get = (name, after) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (after) after(img);
      check();
    };
    img.src = base + name;
    return img;
  };

  art.bg = get("bg.webp");
  art.ground = get("ground.webp");
  art.groundL = get("ground-l.webp");
  art.groundR = get("ground-r.webp");
  art.cap = get("cap.webp");
  art.coin = get("coin.webp");
  PROP_SLUGS.forEach((slug, i) => {
    art.props[i].img = get(`props/${slug}.webp`, (img) => {
      art.props[i].sprite = withGlow(img);
    });
  });
  ISLAND_SLUGS.forEach((slug, i) => {
    art.islands[i] = get(`islands/${slug}.webp`);
  });
  return art;
}
