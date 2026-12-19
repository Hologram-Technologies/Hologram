// Resumes a Debian snapshot at root's shell with the page's network wired in as a page wires it: machine-net.mjs, with
// HTTPS ended by the page (machine-tls.mjs) under a fresh authority (machine-ca.mjs). Then, from the guest: trust the
// authority (holospace-trust, as at resume), apt and curl over https, and the proxy on 10.0.2.2:3128. Prints each
// answer, the guest's own timings (curl -w, on the guest's clock) and what the page fetched.
//
//   node machine/debian/https-check.mjs <debian-snapshot.gz>
//
// EMULATOR: a folder with x64-emulator.mjs and .wasm (machine/dist), or HOLOGRAM_PKG: a wasm-pack folder.
// STEPS: which of up,trust,https,curl,timing,proxy,apt (all by default). JIT_HEAT: the compiler tier, as in probe.mjs.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inlineSnippets } from "../build-x64.mjs";
import { machineNet } from "../../machine-net.mjs";
import { guestTls } from "../../machine-tls.mjs";
import { makeAuthority, pemOf } from "../../machine-ca.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
let emulator;
if (process.env.HOLOGRAM_PKG) {
  const pkg = process.env.HOLOGRAM_PKG;
  await writeFile(at("../cache/https-emulator.mjs"), await inlineSnippets(await readFile(join(pkg, "holospaces_web.js"), "utf8"), pkg));
  emulator = await import(pathToFileURL(at("../cache/https-emulator.mjs")).href);
  await emulator.default({ module_or_path: await readFile(join(pkg, "holospaces_web_bg.wasm")) });
} else {
  const dir = process.env.EMULATOR ?? at("../dist");
  emulator = await import(pathToFileURL(join(dir, "x64-emulator.mjs")).href);
  await emulator.default({ module_or_path: await readFile(join(dir, "x64-emulator.wasm")) });
}
const m = emulator.X64Workspace.resume(new Uint8Array(gunzipSync(await readFile(process.argv[2]))));
if (process.env.JIT_HEAT) m.enableCompiledBlocks(Number(process.env.JIT_HEAT));

const authority = await makeAuthority();
const fetched = [];
const net = machineNet({
  send: (f) => m.egress_inbound(f),
  object: async () => { throw new Error("no mirror"); },
  tls: await guestTls(await readFile(at("../../machine-tls.wasm")), authority),
  authority: pemOf(authority.cert),
  fetchOut: async (url, { method = "GET", headers, body } = {}) => {
    const t0 = performance.now();
    const r = await fetch(url, { method, headers, body, redirect: "manual", signal: AbortSignal.timeout(120_000) });
    const got = { status: r.status, statusText: r.statusText, headers: r.headers, body: new Uint8Array(await r.arrayBuffer()) };
    fetched.push(`${method} ${url} -> ${r.status}, ${got.body.length} bytes, ${Math.round(performance.now() - t0)} ms`);
    return got;
  },
});

const dec = new TextDecoder();
const enc = new TextEncoder();
const CHUNK = 2_000_000;
let out = "";
// As a page runs its machine: a slice ends when the guest goes idle, the page answers what it asked, and the guest goes
// on. (A guest left to run while it waits skips ahead to its next timer, and its clock says the network was slow.)
const slice = typeof m.runUntilIdle === "function" ? () => m.runUntilIdle(CHUNK) : () => m.run(CHUNK);
const ask = async (line, tag, budget = 400e9) => {
  const from = out.length, start = m.insns(), t0 = performance.now();
  fetched.length = 0;
  // Ctrl-U first: a cursor-position reply the shell half-read can leave an `R` on the line.
  m.feed_input(enc.encode(`\x15${line}; echo ${tag}-done\n`));
  while (m.insns() - start < budget) {
    slice();
    for (let f = m.egress_outbound(); f !== undefined; f = m.egress_outbound()) net.frame(f);
    await new Promise((done) => setImmediate(done));
    while (net.pending > 0) await new Promise((done) => setTimeout(done, 1));
    let d = dec.decode(m.terminal_delta());
    if (d.includes("\u001b[6n")) { m.feed_input(enc.encode("\u001b[1;1R")); d = d.replaceAll("\u001b[6n", ""); }
    out += d;
    if (new RegExp(`[\\r\n]${tag}-done\\r?\n`).test(out.slice(from).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, ""))) break;
  }
  const said = out.slice(from).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").replace(/\r/g, "");
  console.log(`== ${tag}: ${((m.insns() - start) / 1e9).toFixed(2)} billion instructions, ${Math.round(performance.now() - t0)} ms here\n${said.trim()}`);
  for (const f of fetched) console.log(`   [page] ${f}`);
};

const curlTimes = "-w 'connect %{time_connect} tls %{time_appconnect} first-byte %{time_starttransfer} total %{time_total} code %{http_code}\\n'";
const steps = (process.env.STEPS ?? "up,trust,https,curl,timing,proxy,apt").split(",");
await ask(`date -s @${Math.floor(Date.now() / 1000)} >/dev/null; stty cols 200`, "clock");
for (const step of steps) {
  // The snapshot's eth0 may come up unmanaged: the address networkd would lease, set by hand.
  if (step === "up") await ask("ip -br addr show eth0 | grep -q 10.0.2.15 || { ip link set eth0 up; ip addr add 10.0.2.15/24 dev eth0; ip route add default via 10.0.2.2; echo nameserver 10.0.2.3 > /etc/resolv.conf; }; ip -br addr show eth0", "up");
  if (step === "trust") {
    // A snapshot made before holospace-trust was in the root is given it.
    const script = (await readFile(at("model/network/networking/holospace-trust"))).toString("base64");
    await ask(`command -v holospace-trust >/dev/null || { echo ${script} | base64 -d > /usr/local/sbin/holospace-trust; chmod +x /usr/local/sbin/holospace-trust; }; time holospace-trust`, "trust");
  }
  if (step === "https") await ask("sed -i 's#http://#https://#' /etc/apt/sources.list; grep -h ^deb /etc/apt/sources.list", "https");
  if (step === "curl") {
    await ask("command -v curl >/dev/null || { apt-get update -q >/tmp/update.log 2>&1; echo update-$?; apt-get install -y -q --no-install-recommends curl >/tmp/install.log 2>&1; echo install-$?; }; curl --version | head -1", "curl");
    await ask("curl -sS https://example.com/ | head -c 200; echo", "example");
    await ask("curl -sS -o /dev/null -w '%{http_code}\\n' https://deb.debian.org/debian/", "debian");
  }
  if (step === "timing") {
    await ask(`for i in 1 2 3; do curl -sS -o /dev/null ${curlTimes} https://deb.debian.org/debian/; done; curl -sS -o /dev/null --tls-max 1.2 ${curlTimes} https://deb.debian.org/debian/; curl -sS -o /dev/null --cacert /usr/local/share/ca-certificates/holospace-machine.crt ${curlTimes} https://deb.debian.org/debian/; curl -sS -o /dev/null ${curlTimes} http://deb.debian.org/debian/; curl -sv -o /dev/null https://example.com/ 2>&1 | grep -E 'SSL connection|subject:|issuer:|expire'`, "timing");
  }
  if (step === "proxy") {
    await ask(`https_proxy=http://10.0.2.2:3128 curl -sS -o /dev/null ${curlTimes} https://example.com/; http_proxy=http://10.0.2.2:3128 curl -sS -o /dev/null ${curlTimes} http://deb.debian.org/debian/; apt-get -o Acquire::http::Proxy=http://10.0.2.2:3128 -o Acquire::https::Proxy=http://10.0.2.2:3128 update 2>&1 | tail -4; echo apt-proxy-$?`, "proxy");
  }
  if (step === "apt") await ask("time apt-get update 2>&1 | tail -4; echo apt-update-$?", "apt");
}
console.log(`network ${JSON.stringify(net.stats)}`);
