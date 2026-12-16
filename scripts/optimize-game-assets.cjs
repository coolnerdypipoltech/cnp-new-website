/**
 * Builds the web-sized copies of the world art used by the game.
 *
 *   public/game/*, public/game/assets/**   the original art (big PNGs, kept as they are)
 *   public/game/web/**                      what the game actually loads (WebP, trimmed, ~2x the drawn size)
 *
 * Run it again after replacing any of the originals:
 *
 *   npm i --no-save sharp
 *   node scripts/optimize-game-assets.cjs
 *
 * `sharp` is only needed for this script, it is not a dependency of the site.
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "..", "public", "game");
const OUT = path.join(SRC, "web");
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** The art has stray, almost invisible pixels around it: trim them off. */
const trimmed = (file) => sharp(file).trim({ threshold: 12, background: CLEAR });

async function save(pipeline, name, quality = 82) {
  const file = path.join(OUT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const info = await pipeline.webp({ quality, alphaQuality: 90, effort: 5 }).toFile(file);
  console.log(name.padEnd(28), `${info.width}x${info.height}`.padEnd(10), `${Math.round(info.size / 1024)} KB`);
}

/** The drawn height of the ground slab is 200 logical px (see GROUND_H in art.js); keep 2x for sharp screens. */
const GROUND_PX = 400;

const PROPS = {
  arcade: "Arcade holográfico transparente retro.png",
  floral: "Arreglo floral iridiscente de vidrio verde neón copia.png",
  folder: "Carpeta morada translúcida con cuadrícula brillante.png",
  computer: "Computadora retro de pradera iridiscente.png",
  gamepad: "Control translúcido neón sin cable.png",
  camera: "Cámara instantánea azul translúcida brillante (1).png",
  heart: "Juguete virtual de corazón naranja brillante.png",
  hand: "Mano robótica sosteniendo piruleta iridiscente.png",
  bear: "Oso de goma transparente con motosierra.png",
  radio: "Radiocasetera transparente neón con CD.png",
  bouquet: "Ramo de Flores de Vidrio Iridiscente copia.png",
  phone: "Teléfono retro transparente con neón.png",
};

const ISLANDS = {
  colinas: "grass_02_colinas.png",
  compacta: "grass_03_compacta.png",
  laguna: "grass_05_laguna.png",
  puente: "grass_06_puente.png",
  mini: "grass_07_mini.png",
  escalones: "grass_08_escalones.png",
  estanque: "grass_09_estanque.png",
  ondulada: "grass_10_ondulada.png",
  rampa: "grass_11_rampa.png",
  enredaderas: "grass_12_enredaderas.png",
  montanas: "grass_13_montanas.png",
  stair: "grass_stair.png",
};

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  const world = path.join(SRC, "assets", "world");

  // sky + hills (16:9)
  await save(sharp(path.join(SRC, "Back_Grass.png")).resize({ width: 2048 }), "bg.webp", 80);

  // ground slab: left end, tileable middle, right end (all the same drawn height)
  await save(trimmed(path.join(world, "Tile_grass.png")).resize({ height: GROUND_PX }), "ground.webp");
  await save(trimmed(path.join(world, "Tile_grass 3.png")).resize({ height: GROUND_PX }), "ground-l.webp");
  await save(trimmed(path.join(world, "Tile_grass 2.png")).resize({ height: GROUND_PX }), "ground-r.webp");

  // grass cap for blocks: a band of the slab's front rim (meadow, fringe, a bit of pink)
  const slab = await trimmed(path.join(world, "Tile_grass.png")).toBuffer({ resolveWithObject: true });
  const bandTop = Math.round(slab.info.height * 0.55);
  await save(
    sharp(slab.data).extract({ left: 1700, top: bandTop, width: 1400, height: slab.info.height - bandTop - 40 }).resize({ height: 110 }),
    "cap.webp",
  );

  // the CD is the coin
  await save(trimmed(path.join(SRC, "assets", "Disco holográfico iridiscente transparente.png")).resize({ height: 128 }), "coin.webp");

  for (const [slug, file] of Object.entries(PROPS)) {
    await save(trimmed(path.join(SRC, "assets", file)).resize({ width: 192, height: 192, fit: "inside" }), `props/${slug}.webp`);
  }
  for (const [slug, file] of Object.entries(ISLANDS)) {
    await save(trimmed(path.join(world, file)).resize({ width: 640, fit: "inside" }), `islands/${slug}.webp`, 78);
  }
})();
