/**
 * The game's Rive files (public/game/*.riv), for drawing into its canvas.
 *
 * It runs on the Rive runtime the site already ships (see BallRive). Each file
 * is fetched and parsed once per page.
 */

import { RuntimeLoader } from "@rive-app/react-canvas";
import riveWasm from "@rive-app/canvas/rive.wasm";
import riveFallbackWasm from "@rive-app/canvas/rive_fallback.wasm";

const files = new Map();

/** Resolves to { rive, file } for public/game/<name>.riv. */
export function loadRive(name) {
  let loading = files.get(name);
  if (!loading) {
    RuntimeLoader.setWasmUrl(riveWasm);
    RuntimeLoader.setWasmFallbackUrl(riveFallbackWasm);
    const url = `${process.env.PUBLIC_URL || ""}/game/${name}.riv`;
    loading = Promise.all([
      RuntimeLoader.awaitInstance(),
      fetch(url).then((res) => {
        if (!res.ok) throw new Error(`${url}: ${res.status}`);
        return res.arrayBuffer();
      }),
    ]).then(async ([rive, buffer]) => ({ rive, file: await rive.load(new Uint8Array(buffer)) }));
    loading.catch(() => files.delete(name)); // try again next time
    files.set(name, loading);
  }
  return loading;
}
