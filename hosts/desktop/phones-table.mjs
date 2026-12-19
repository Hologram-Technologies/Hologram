// Every phone and tablet the mobile workflow ran Hologram on, in one table (mobile.yml, the `phones` job). Each folder
// under <dir> is one device's artifact (hologram-probe-<device>), holding phone-probe.mjs's record. Cells are the
// records' own values; a question a device did not answer is "not measured", a device with no record says so.
//
//   node hosts/desktop/phones-table.mjs <dir>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir || !existsSync(dir)) { console.log(`### phones, every device\n\nNo device records were found (${dir}).`); process.exit(0); }

const v = (a, f) => (!a ? "not reached" : a.measured ? f(a.value) : "not measured");
const cell = (s) => String(s).replaceAll("|", "\\|").replace(/\s+/g, " ");
const rows = [];
for (const name of readdirSync(dir).sort()) {
  const device = name.replace(/^hologram-probe-/, "");
  const file = ["android-probe.json", "ios-probe.json"].map((f) => join(dir, name, f)).find(existsSync);
  if (!file) { rows.push([device, "no record", "", "", "", "", "", "", "", ""]); continue; }
  const a = JSON.parse(readFileSync(file, "utf8"));
  const d = a.device?.measured ? a.device.value : {};
  const system = a.platform === "ios" ? `${d.model ?? "?"}, ${d.runtime ?? "?"}` : `Android ${d.android ?? "?"} (API ${d.sdk ?? "?"}), ${a.webview?.measured ? a.webview.value.browser : "webview ?"}`;
  const opens = a.failed ? `no: ${a.failed}` : v(a.page, (p) => (p.booted ? `yes, ${p.viewport.width}x${p.viewport.height}` : "loads, shell did not draw"));
  const iso = v(a.isolation, (i) => `${i.crossOriginIsolated} / ${i.SharedArrayBuffer}`);
  const gpu = v(a.gpu, (g) => (!g.gpu ? "no navigator.gpu" : g.adapter ? `adapter: ${g.adapter.description || g.adapter.vendor || "yes"}` : "no adapter"));
  const mem = v(a.memory, (m) => (m.noMaximum?.MiB ? `${m.noMaximum.MiB} MiB` : m.noMaximum?.error ?? "?"));
  const rtc = v(a.rtc, (r) => (r.RTCPeerConnection !== "function" ? "none" : r.channel ? `yes, ${r.ms} ms` : "no message"));
  const key = v(a.passkey, (p) => (p.PublicKeyCredential === "function" ? `present, platform: ${p.userVerifyingPlatformAuthenticator}` : "absent"));
  const word = v(a.machinePlace?.word, (w) => `${w.agrees ? "agrees" : "DISAGREES"} (${w.request}: ${w.proved})`);
  rows.push([device, system, opens, iso, gpu, mem, rtc, key, word, a.inputsKappa ?? "none"]);
}
console.log([
  "### phones, every device",
  "",
  "GPU and memory are an emulator's or a simulator's, not a phone's. \"Door word\" is the proved LexLean word `door` (model/foundation/agent/app/src/HolospaceDoor.lex.tex, its table hosts/web/test/door-table.json) checked against what the page did, in as a guest.",
  "",
  "| Device | System and webview | Opens, draws | Isolated / SharedArrayBuffer | WebGPU | Wasm memory | WebRTC channel | Passkey | Door word | Record κ (inputs) |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`),
  "",
].join("\n"));
