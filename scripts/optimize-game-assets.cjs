/**
 * Builds the web-sized copies of the world art used by the game.
 *
 *   art-src/game/*      the original art (big PNGs, not deployed)
 *   public/game/*       what the game actually loads (WebP, about 2x the size it is drawn at),
 *                       plus spark.riv, the player's Rive file, used as it is, and spark.webp,
 *                       a still of it shown while it loads (neither is made by this script),
 *                       and portal.riv, booster.riv and spark-vehicles.riv (the gate, the jump pad
 *                       and Spark's flying vehicles), Rive files with their pictures recompressed.
 *                       The sounds in public/game/audio are not made here either: music.mp3 and
 *                       coin.mp3 are 128 kbps MP3s of the .wav files in art-src/game
 *
 * Run it again after replacing any original (keep the file names):
 *
 *   npm i --no-save sharp
 *   node scripts/optimize-game-assets.cjs
 *
 * It only writes its own .webp files and never deletes anything.
 * `sharp` is only needed for this script, it is not a dependency of the site.
 * How the pictures are cut up when drawn is in src/game/art.js.
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "..", "art-src", "game");
const OUT = path.join(__dirname, "..", "public", "game");
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** The art has stray, almost invisible pixels around it: trim them off. */
const trimmed = (file) => sharp(path.join(SRC, file)).trim({ threshold: 12, background: CLEAR });

async function save(pipeline, name, quality = 82) {
  const file = path.join(OUT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const info = await pipeline.webp({ quality, alphaQuality: 92, effort: 5 }).toFile(file);
  console.log(name.padEnd(22), `${info.width}x${info.height}`.padEnd(11), `${Math.round(info.size / 1024)} KB`);
}

const varuint = (n) => {
  const out = [];
  do {
    out.push((n & 0x7f) | (n > 0x7f ? 0x80 : 0));
    n = Math.floor(n / 128);
  } while (n);
  return Buffer.from(out);
};

/**
 * A Rive file carries its pictures inside, here as big PNGs. Re-encode them as
 * WebP at the same pixel size (the artboard lays them out by it) and keep every
 * other byte: each one is an object 106 ("asset contents") whose property 212 is
 * the length, then the bytes. `encode` overrides the WebP settings.
 */
async function packRive(from, name, encode = {}) {
  const riv = fs.readFileSync(path.join(SRC, from));
  const MARK = Buffer.from([0x6a, 0xd4, 0x01]); // object 106, property 212
  const parts = [];
  let done = 0;
  let pictures = 0;
  for (let at = riv.indexOf(MARK); at >= 0; at = riv.indexOf(MARK, at + 1)) {
    if (at < done) continue;
    let start = at + MARK.length;
    let length = 0;
    for (let shift = 0, byte = 0x80; byte & 0x80; shift += 7) {
      byte = riv[start++];
      length += (byte & 0x7f) * 2 ** shift;
    }
    const picture = riv.subarray(start, start + length);
    if (picture.length !== length || picture.toString("latin1", 1, 4) !== "PNG") continue;
    const webp = await sharp(picture).webp({ quality: 85, alphaQuality: 92, effort: 5, ...encode }).toBuffer();
    parts.push(riv.subarray(done, at + MARK.length), varuint(webp.length), webp);
    done = start + length;
    pictures++;
  }
  if (!pictures) throw new Error(`${from}: no pictures found inside`);
  parts.push(riv.subarray(done));
  const packed = Buffer.concat(parts);
  fs.writeFileSync(path.join(OUT, name), packed);
  console.log(name.padEnd(22), `${pictures} images`.padEnd(11), `${Math.round(packed.length / 1024)} KB`);
}

/** The ground's two end pieces and two middles: never trimmed, their heights have to line up. */
const GROUND_FILES = [
  ["Tile Grass_Izquierda.png", "ground-l.webp"],
  ["Tile Grass_centro.png", "ground.webp"],
  ["Tile Grass_centro small.png", "ground-small.webp"],
  ["Tile Grass_Derecha.png", "ground-r.webp"],
];
const PLATFORM_FILES = ["terrain-small-1.png", "terrain-small-2.png", "terrain-small-3.png"];

/** Obstacles in the order the game numbers them (art.js OBSTACLES). The gold star (5) is the coin. */
const OBSTACLE_FILES = ["Objeto (1).png", "Objeto (2).png", "Objeto (3).png", "Objeto (4).png", "Objeto (6).png"];
const COIN_FILE = "Objeto (5).png";

(async () => {
  // sky: a wide panorama, drawn the height of the screen
  await save(sharp(path.join(SRC, "Fondo.png")).resize({ height: 900 }), "bg.webp", 80);

  // ground (drawn ~190 px tall)
  for (const [file, name] of GROUND_FILES) {
    await save(sharp(path.join(SRC, file)).resize({ height: 400 }), name);
  }
  // long raised platforms: one island with rounded ends
  await save(trimmed("floor.png").resize({ height: 300 }), "island.webp");
  // small raised platforms
  for (let i = 0; i < PLATFORM_FILES.length; i++) {
    await save(trimmed(PLATFORM_FILES[i]).resize({ width: 560, withoutEnlargement: true }), `platform-${i + 1}.webp`);
  }

  // ceiling strip (its rounded ends are cut off so it can tile)
  const ceiling = sharp(path.join(SRC, "techo.png")).extract({ left: 300, top: 0, width: 4433 - 600, height: 729 });
  await save(sharp(await ceiling.png().toBuffer()).resize({ height: 400 }), "ceiling.webp");

  // chunks of land for tall blocks
  const half = async (file, name) => {
    const t = await trimmed(file).toBuffer({ resolveWithObject: true });
    await save(sharp(t.data).resize({ width: Math.round(t.info.width / 2) }), name);
  };
  await half("pilar_tierra.png", "pillar-1.webp");
  await half("pilar_tierra_2.png", "pillar-2.webp");
  await half("terreno_1.png", "terrain-1.webp");
  await half("terreno_2.png", "terrain-2.webp");

  // hazards and the coin
  for (let i = 0; i < OBSTACLE_FILES.length; i++) {
    await save(
      trimmed(path.join("Obstaculos", OBSTACLE_FILES[i])).resize({ width: 160, height: 160, fit: "inside" }),
      `obstacles/${i + 1}.webp`,
    );
  }
  await save(trimmed(path.join("Obstaculos", COIN_FILE)).resize({ width: 128, height: 128, fit: "inside" }), "coin.webp");

  // the mode gates, the jump pads, and the ship and jetpack Spark flies with
  await packRive("portal.riv", "portal.riv");
  await packRive("booster.riv", "booster.riv", { quality: 92, alphaQuality: 100, smartSubsample: true });
  // (saturated colours with hard edges: these need the finer settings)
  await packRive("spark-vehicles.riv", "spark-vehicles.riv", { quality: 92, alphaQuality: 100, smartSubsample: true });

  const strays = fs.readdirSync(OUT).filter((f) => /\.(png|jpe?g)$/i.test(f));
  if (strays.length) {
    console.warn(`\nNot used by the game (originals go in art-src/game): ${strays.join(", ")}`);
  }
})();
