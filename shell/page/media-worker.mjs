// media-worker.mjs: fetches one media file and states the BLAKE3 label of the bytes that arrived.
// In:  { id, url, label }   (a file kept in this browser under its label is read from there, with no request)
// was: { id, url }     Out: { id, ok, status, label, bytes (ArrayBuffer, transferred), fetchMs, labelMs }
// It decides nothing. The page compares the label with the one the tree names.
import { kappa } from "./vendor/prism-code-0.11.14/src/blake3.mjs";
self.onmessage = async ({ data }) => {
  const t0 = performance.now();
  try {
    const kept = data.label ? await caches.open("hologram.kappa").then((c) => c.match(`/kappa/${data.label}`)).catch(() => null) : null;
    const response = kept ?? await fetch(new URL(data.url, self.location.href));
    if (!response.ok) { self.postMessage({ id: data.id, ok: false, status: response.status }); return; }
    const buffer = await response.arrayBuffer();
    const t1 = performance.now();
    const label = kappa(new Uint8Array(buffer));
    self.postMessage({ id: data.id, ok: true, status: response.status, kept: !!kept, label, bytes: buffer, fetchMs: t1 - t0, labelMs: performance.now() - t1 }, [buffer]);
  } catch (error) {
    self.postMessage({ id: data.id, ok: false, status: 0, error: String(error) });
  }
};
