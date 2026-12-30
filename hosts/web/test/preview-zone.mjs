// A preview zone on this machine for browser tests: the pinned preview site at every <name>.localhost of one port.
import { servePreview } from "../preview/serve.mjs";

export async function previewZone() {
  const host = await servePreview({ port: 0 });
  return { zone: host.zone, close: () => host.server.close() };
}
