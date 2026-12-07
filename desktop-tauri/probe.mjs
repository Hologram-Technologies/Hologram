// The bundled release's exit test (desktop-tauri.yml): the built app is started with HOLOGRAM_PROBE naming a file; the
// core asks the page, once it has loaded, whether the shell's own script ran, and writes the answer there (src/main.rs).
// This passes only when the page the window shows is the release's (Hologram's own scheme, not the site) and the agents
// page drew what its script draws. On Linux the app runs under xvfb-run (no display on the runner).
//
//   node desktop-tauri/probe.mjs <the built binary> [seconds]
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [bin, seconds = "120"] = process.argv.slice(2);
if (!bin || !existsSync(bin)) { console.error(`no app at ${bin}`); process.exit(2); }
const file = join(tmpdir(), `hologram-probe-${process.pid}.json`);
rmSync(file, { force: true });

const env = { ...process.env, HOLOGRAM_PROBE: file };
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
if (!ours) { console.error(`the page is not the release's: ${answer.origin}`); process.exit(1); }
if (answer.booted !== true) { console.error("the release's page loaded, but the shell's script did not draw the agents page"); process.exit(1); }
console.log(`the release opened and its script ran, in ${ms} ms from start`);
process.exit(0);
