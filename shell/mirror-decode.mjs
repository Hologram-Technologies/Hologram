// mirror-decode.mjs: a worker thread that turns the engine's PNG frames into pixels, so decoding runs beside the
// tile loop instead of inside it. Message in: { id, png } (base64); out: { id, width, height, pixels } (transferred).
import { parentPort } from "node:worker_threads";
import { pngPixels } from "./mirror-tiles.mjs";
parentPort.on("message", ({ id, png }) => {
  try {
    const { width, height, pixels } = pngPixels(Buffer.from(png, "base64"));
    parentPort.postMessage({ id, width, height, pixels }, [pixels.buffer]);
  } catch (error) { parentPort.postMessage({ id, error: String(error?.message ?? error) }); }
});
