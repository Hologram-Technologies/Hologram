// The bundled release's exit test (desktop-tauri.yml): the built app is started with HOLOGRAM_PROBE naming a file; the
// core asks the page, once it has loaded, whether the shell's own script ran, and writes the answer there (src/main.rs).
// This passes only when the page the window shows is the release's (Hologram's own scheme, not the site) and the front
// page's script gives the way to Linux. On Linux the app runs under xvfb-run (no display on the runner).
//
// Given a web page too, the release's page then opens it in a Browser tab through `window.hologramBrowser`, shows it,
// reads it as Q does (a snapshot with at least one ref), and is refused a file: page (src/browser.rs, the Browser judge).
//
//   node hosts/desktop/probe.mjs <the built binary> [seconds] [a web page for the Browser]
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [bin, seconds = "120", browse] = process.argv.slice(2);
if (!bin || !existsSync(bin)) { console.error(`no app at ${bin}`); process.exit(2); }
const file = join(tmpdir(), `hologram-probe-${process.pid}.json`);
rmSync(file, { force: true });

const env = { ...process.env, HOLOGRAM_PROBE: file, ...(browse ? { HOLOGRAM_PROBE_BROWSER: browse } : {}) };
const [cmd, args] = process.platform === "linux" ? ["xvfb-run", ["-a", bin]] : [bin, []];
const started = Date.now();
const app = spawn(cmd, args, { env, stdio: ["ignore", "inherit", "inherit"], detached: process.platform !== "win32" });

const stop = () => {
  try { if (process.platform === "win32") spawn("taskkill", ["/pid", String(app.pid), "/t", "/f"]); else process.kill(-app.pid, "SIGKILL"); } catch { /* gone */ }
};

let answer = null;
while (Date.now() - started < Number(seconds) * 1000) {
  if (existsSync(file)) { try { answer = JSON.parse(readFileSync(file, "utf8")); break; } catch { /* still being written */ } }
  await new Promise((done) => setTimeout(done, 250));
}
stop();
const ms = Date.now() - started;
if (!answer) { console.error(`no answer from the page in ${seconds} s`); process.exit(1); }
console.log(JSON.stringify({ ...answer, ms }));
const ours = /^(hologram:\/\/localhost|http:\/\/hologram\.localhost)$/.test(answer.origin);
// The shield is the page's own check of its boot: Lean's kernel proves the boot app again, from files the app carries.
for (const [good, why] of [
  [ours, `the page is not the release's: ${answer.origin}`],
  [answer.booted === true, "the release's page loaded, but the front page's script did not run or has no way to Linux"],
  [answer.shield?.state === "ok", `the shield is not green: ${answer.shield?.state}, "${answer.shield?.text}"`],
]) if (!good) { console.error(why); process.exit(1); }
console.log(`the release opened, its script ran and its shield is green, in ${ms} ms from start`);
if (browse) {
  const b = answer.browser ?? { error: "no answer about the Browser" };
  if (b.error) { console.error(`the Browser: ${b.error}`); process.exit(1); }
  if (!(b.refs > 0)) { console.error(`the Browser opened ${b.url ?? browse} but Q read no element to act on`); process.exit(1); }
  if (b.refused !== "browser.refuse") { console.error(`the Browser was not refused a file: page (${b.refused})`); process.exit(1); }
  if (b.clicked !== true) { console.error(`Q's click on e1 was not done: ${b.clicked}`); process.exit(1); }
  console.log(`the Browser opened ${b.url}, "${b.title}": ${b.lines} lines, ${b.refs} refs; a file: page refused; Q clicked e1`);
}
// The machine's commands (src/machine.rs): reached from the page, the backend named for this computer, and a machine
// with no base refused by name.
const m = answer.machine;
if (!m || m.error) { console.error(`the machine: ${m?.error ?? "no answer"}`); process.exit(1); }
const backend = process.platform === "linux" && process.arch === "x64" ? "kvm" : process.platform === "win32" && process.arch === "x64" ? "whp" : "none";
if (m.backend !== backend) { console.error(`the machine's backend is ${m.backend}, not ${backend}`); process.exit(1); }
// hologram-hv's engine word, asked without the person's permission: never native, and never the emulator (the app
// offers none): "none", with the refusal's reason.
if (m.engine !== "none" || !m.why) { console.error(`the engine word answered ${m.engine} (${m.why}), not a named "none", without the person's permission`); process.exit(1); }
if (m.console !== "function") { console.error("the machine's bridge has no onConsole"); process.exit(1); }
if (m.refused !== "machine.call") { console.error(`a machine with no base was not refused as machine.call (${m.refused})`); process.exit(1); }
// Whether this engine has WebRTC (WebKitGTK may be built or set without it): recorded, not required yet.
console.log(`WebRTC in this webview: ${answer.webrtc === "function" ? "yes" : "no"}`);
console.log(`the machine: backend ${m.backend}, hypervisor ${m.available ? "present" : "absent"}; a machine with no base refused`);
process.exit(0);
