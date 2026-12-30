// run.html: an Electron app opened by its κ, gethologram.ai/run.html#blake3:<hex> (open-app.mjs). The app comes from
// this browser's own store when it holds it, else from the Prism registry, verified byte by byte, and is kept, so the
// next visit opens with no network. Its windows are Hologram windows (wm.mjs); the person's files are this tab's.
import { labelOfLink, openByLabel } from "./open-app.mjs";
import { startWindows } from "../wm.mjs";
import { openPinnedKernels } from "../api.mjs";
import { bestBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";

const status = document.getElementById("run-status");
const say = (text, state) => { status.textContent = text; status.dataset.state = state; };
const label = labelOfLink(location.hash);
if (!label) say("This link names no app: run.html#blake3:<64 hex digits>", "refused");
else {
  try {
    const store = openStore(await bestBacking(), await openPinnedKernels());
    const windows = startWindows({ layer: document.getElementById("layer"), dock: document.getElementById("dock") });
    // A registry other than the Prism registry may be named for a test; the bytes are held to the κ wherever they come from.
    const registry = new URLSearchParams(location.search).get("registry") ?? undefined;
    let zones = (new URLSearchParams(location.search).get("zones") ?? "").split(",").map((z) => z.trim()).filter(Boolean);
    if (!zones.length && location.protocol === "http:" && location.hostname === "localhost") {
      const here = await fetch(`http://holospace-zone.${location.host}/__holospace-sw.js`, { cache: "no-cache", signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);
      if (here) zones = [location.host];
    }
    const { run, pulled, ms } = await openByLabel({ label, store, registry, windows, userFiles: createVfs().fs, preview: zones.length ? { zones } : null });
    say(`${pulled ? "Pulled from the registry and opened" : "Opened from this browser's store"} in ${Math.round(ms)} ms${run.minimal ? " · minimal grant" : ""}`, "open");
    window.__run = { run, pulled, ms };
    const code = await run.exit;
    say(`The app ended (exit ${code})`, "ended");
  } catch (error) {
    say(`Not opened: ${error?.refusal ?? error?.code ?? ""} ${error?.message ?? error}`.trim(), "refused");
    window.__run = { error: { code: error?.code, message: String(error?.message ?? error) } };
  }
}
