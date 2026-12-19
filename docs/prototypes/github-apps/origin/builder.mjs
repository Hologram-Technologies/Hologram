// The builder: an origin of its own, where another person's install and build run. It holds nothing of Hologram's:
// not the engine's memo, not a kept model, not an app's pieces, not the home page. It is given an app's files and
// the model's plan by message, carries the plan out in the Hologram shell's own container (build.mjs), and gives
// back the built files. It answers only the engine's origin (the same host on the port named in ?from=). The engine
// hashes every file it gets back; the builder is believed about nothing but "this is what the build wrote".
// The shell's package cache lives in this origin's storage: packages only, by address.
import { buildApp } from "./build.mjs";
import { hostGate } from "./plan.mjs";

const from = `${location.protocol}//${location.hostname}:${new URLSearchParams(location.search).get("from")}`;
let busy = false;   // one build at a time: the shell allows one container, and the machine is short of memory
addEventListener("message", async (event) => {
  if (event.origin !== from || event.source !== parent) return;
  const { id, build } = event.data ?? {}; if (!build) return;
  const reply = (body, transfer = []) => parent.postMessage({ id, ...body }, from, transfer);
  if (busy) { reply({ failed: "another build is running" }); return; }
  busy = true;
  try {
    const { WebContainer } = await import("/hosts/web/api.mjs"), gate = hostGate();
    const out = await buildApp(WebContainer, build.got, build.read, gate, { rules: build.rules, limit: Number(build.limit) > 0 ? Number(build.limit) : undefined, say: (command) => reply({ progress: String(command).slice(0, 80) }) });
    reply({ isolated: globalThis.crossOriginIsolated === true, built: { files: out.files.map((x) => ({ path: x.path, bytes: x.bytes })), manifestBytes: out.manifestBytes, folder: out.folder, base: out.base, steps: out.steps, outside: out.outside, refused: gate.seen.refused.length } });
  } catch (error) { reply({ isolated: globalThis.crossOriginIsolated === true, failed: String(error?.message ?? error).slice(0, 200), reason: error?.reason ?? null, steps: error?.steps ?? null }); }
  finally { busy = false; }
});
parent.postMessage({ builder: "open" }, from);
