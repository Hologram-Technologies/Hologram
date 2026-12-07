// Boots the Debian that root.sh made on Hologram's x86-64 core (the emulator base.json pins for x64), logs in as
// root on the serial console, and prints what the machine answers: its kernel, its release, and systemd's
// verdict with every unit that failed. The whole console goes to <folder>/console.log.
//
//   node machine/debian/probe.mjs <folder>        (the folder root.sh wrote)
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as zlib from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fetchPinned, inlineSnippets, vmlinuxOf } from "../build-x64.mjs";
import { machineNet } from "../../machine-net.mjs";
import { guestTls } from "../../machine-tls.mjs";
import { makeAuthority, pemOf } from "../../machine-ca.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const folder = process.argv[2] ?? at("./out");
const CHUNK = 2_000_000;
const LIMIT = Number(process.env.LIMIT_MIN ?? 150) * 60_000;
const ram = Number(process.env.RAM_MIB ?? 1024) * 1024 * 1024;

const base = JSON.parse(await readFile(at("../base.json"), "utf8"));
await mkdir(at("../cache"), { recursive: true });
const files = {};
// Debian's own pinned emulator (base.json's debian.files), the build that describes its devices in ACPI.
for (const name of process.env.HOLOGRAM_PKG ? [] : ["emulator.mjs", "emulator.wasm"]) {
  const { path, url, sha256: want } = base.debian.files[name];
  const cached = at(`../cache/debian-${name}`);
  let bytes = await readFile(cached).catch(() => null);
  if (!bytes || sha256(bytes) !== want) {
    bytes = await fetchPinned(url ?? base.x64.source + path);
    if (sha256(bytes) !== want) throw new Error(`${name} is not the pinned build`);
    await writeFile(cached, bytes);
  }
  files[name] = bytes;
}
// HOLOGRAM_PKG: an emulator build of one's own (wasm-pack's folder), to try a change before it is pinned.
let emulator;
if (process.env.HOLOGRAM_PKG) {
  const js = await inlineSnippets(await readFile(join(process.env.HOLOGRAM_PKG, "holospaces_web.js"), "utf8"), process.env.HOLOGRAM_PKG);
  await writeFile(at("../cache/probe-emulator.mjs"), js);
  emulator = await import(pathToFileURL(at("../cache/probe-emulator.mjs")).href);
  await emulator.default({ module_or_path: await readFile(join(process.env.HOLOGRAM_PKG, "holospaces_web_bg.wasm")) });
} else {
  emulator = await import(pathToFileURL(at("../cache/debian-emulator.mjs")).href);
  await emulator.default({ module_or_path: files["emulator.wasm"] });
}

const kernel = vmlinuxOf(new Uint8Array(await readFile(join(folder, "vmlinuz"))));
const initrd = new Uint8Array(await readFile(join(folder, "initrd.img")));
const disk = new Uint8Array(await readFile(join(folder, "disk.img")));
const cmdline = process.env.CMDLINE ?? `root=/dev/vda rw console=ttyS0 random.trust_cpu=on pci=noacpi nmi_watchdog=0 systemd.default_device_timeout_sec=600 systemd.default_timeout_start_sec=600 systemd.show_status=1`;
console.log(`kernel ${kernel.length} bytes, initrd ${initrd.length}, disk ${disk.length}, RAM ${ram >> 20} MiB\ncmdline: ${cmdline}`);
// The display variant takes the RAM size; its bochs display is unused on a serial console.
let machine;
try { machine = emulator.X64Workspace.bootWithInitrdDisplay(kernel, initrd, disk, cmdline, ram); } catch (error) {
  // The emulator aborts when the guest's RAM and its disk together are more than it can hold: said here,
  // not left as a bare "unreachable". Measured with the pinned build: about 2.6 GB of RAM and disk together.
  throw new Error(`the emulator did not boot ${ram >> 20} MiB of RAM with a ${disk.length >> 20} MiB disk (${(ram + disk.length) >> 20} MiB together; it held 2560 and not 2688): ${error?.message ?? error}`);
}
// Debian's kernel finds virtio-mmio devices only in ACPI (it ignores virtio_mmio.device=).
if (typeof machine.describeDevicesInAcpi === "function") machine.describeDevicesInAcpi();
else console.log("this emulator cannot describe its devices in ACPI: Debian's kernel will find no disk");
// JIT_HEAT: the compiler tier on, code reached that many times run as WebAssembly (the page's own path).
if (process.env.JIT_HEAT) machine.enableCompiledBlocks(Number(process.env.JIT_HEAT));
// CENSUS=1: count, by why and by opcode, every instruction run outside a compiled block (the core's block census),
// and write the ranking and the compiler tier's counts to census.json beside the console when the probe ends.
if (process.env.CENSUS) machine.setBlockCensus(true);
const census = async () => {
  if (!process.env.CENSUS) return;
  const rows = JSON.parse(machine.blockCensus());
  const stats = JSON.parse(machine.blockStats());
  await writeFile(process.env.CENSUS_OUT ?? join(folder, "census.json"), JSON.stringify({ stats, rows: rows.slice(0, 200) }, null, 1));
  const total = rows.reduce((a, r) => a + r[2], 0);
  console.log(`\n[probe: census: ${(stats.blockInsns / 1e9).toFixed(2)} billion instructions compiled of ${(stats.insns / 1e9).toFixed(2)}; outside blocks ${(total / 1e9).toFixed(2)} billion, top ${rows.slice(0, 12).map(([w, op, n]) => `${w}:${op.toString(16)}=${(100 * n / total).toFixed(1)}%`).join(" ")}]`);
};

const dec = new TextDecoder();
const enc = new TextEncoder();
// The machine's network as a page carries it (machine-net.mjs): HTTP on port 80, each request fetched over HTTPS
// (Node minds no CORS, as the router extension does not), and HTTPS on port 443 ended by the page as each name, with
// a certificate from this run's own authority (machine-ca.mjs, machine-tls.mjs), which the guest trusts once it runs
// holospace-trust. No mirror: Debian's archive is signed, apt checks it.
const authority = await makeAuthority();
const net = typeof machine.egress_outbound === "function" ? machineNet({
  send: (frame) => machine.egress_inbound(frame),
  object: async () => { throw new Error("no mirror"); },
  fetchOut: async (url, { method = "GET", headers, body } = {}) => {
    const r = await fetch(url, { method, headers, body, redirect: "manual", signal: AbortSignal.timeout(120_000) });
    return { status: r.status, statusText: r.statusText, headers: r.headers, body: new Uint8Array(await r.arrayBuffer()) };
  },
  tls: await guestTls(await readFile(at("../../machine-tls.wasm")), authority),
  authority: pemOf(authority.cert),
}) : null;
const pumpNet = async () => {
  if (!net) return;
  for (let f = machine.egress_outbound(); f !== undefined; f = machine.egress_outbound()) net.frame(f);
  await new Promise((done) => setImmediate(done));
  while (net.pending > 0) await new Promise((done) => setTimeout(done, 2));
};
const started = performance.now();
let out = "";
let chunks = 0;
const save = () => writeFile(process.env.CONSOLE ?? join(folder, "console.log"), out);
const until = async (what, from, seen) => {
  for (;;) {
    if (machine.run(CHUNK)) { await save(); throw new Error(`the machine halted before ${what}:\n${out.slice(-2000)}`); }
    chunks++;
    await pumpNet();
    let delta = dec.decode(machine.terminal_delta());
    if (delta.includes("\u001b[6n")) { machine.feed_input(enc.encode("\u001b[1;1R")); delta = delta.replaceAll("\u001b[6n", ""); }
    if (delta) process.stdout.write(delta);
    out += delta;
    if (seen(out.slice(from))) return;
    if (performance.now() - started > LIMIT) { await save(); throw new Error(`no ${what} after ${LIMIT / 60_000} minutes`); }
    if (chunks % 2500 === 0) { const s = (performance.now() - started) / 1000; console.log(`\n[probe: ${(chunks * CHUNK / 1e9).toFixed(0)} billion instructions, ${Math.round(s)} s, ${(chunks * CHUNK / s / 1e6).toFixed(1)} M/s]`); await save(); }
  }
};
const ask = async (line, tag) => {
  const mark = out.length;
  machine.feed_input(enc.encode(`${line}; echo ${tag}-done\n`));
  // Control codes dropped first: a command that prints nothing has its marker right after bash's ESC [?2004l, and a
  // stray reply to the shell's cursor question may follow the prompt.
  await until(tag, mark, (o) => new RegExp(`[\\r\\n]${tag}-done\\r?\\n[^\\n]*# R?$`).test(o.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "")));
  return out.slice(mark);
};

await until("the login prompt", 0, (o) => /login: $/.test(o));
const login = { instructions: chunks * CHUNK, seconds: Math.round((performance.now() - started) / 1000) };
console.log(`\n[probe: login prompt after ${(login.instructions / 1e9).toFixed(1)} billion instructions, ${login.seconds} s]`);
let mark = out.length;
machine.feed_input(enc.encode("root\n"));
await until("root's shell", mark, (o) => /\n[^\n]*# $/.test(o));
// The clock, as the page sets it on resume: the guest starts in 1999, before Debian's signatures are valid.
await ask(`date -s @${Math.floor(Date.now() / 1000)} >/dev/null`, "clock");
await ask("stty cols 200; uname -r; uname -m; . /etc/os-release; echo $PRETTY_NAME $VERSION_CODENAME", "facts");
await ask("systemctl is-system-running --wait", "verdict");
await ask("systemctl --failed --no-pager --plain; for u in $(systemctl --failed --no-legend --plain | cut -d' ' -f1); do journalctl -b -u $u --no-pager | tail -15; done", "failed");
await ask("systemd-analyze --no-pager; free -m; df -h /; cat /proc/cpuinfo | grep -m1 flags", "analyze");
await save();

// ASK_FILE=<file>: each line of it (a tag, a tab, a command) asked in turn at root's shell, with the instructions
// and the seconds each took: how a root made for one purpose (the node variant's k3s) is measured on this core.
if (process.env.ASK_FILE) {
  for (const row of (await readFile(process.env.ASK_FILE, "utf8")).split(/\r?\n/).filter((l) => l && !l.startsWith("#"))) {
    const [tag, line] = [row.slice(0, row.indexOf("\t")), row.slice(row.indexOf("\t") + 1)];
    const [from, t] = [chunks, performance.now()];
    await ask(line, tag);
    console.log(`\n[probe: ${tag} took ${((chunks - from) * CHUNK / 1e9).toFixed(1)} billion instructions, ${Math.round((performance.now() - t) / 1000)} s]`);
    await save();
  }
}

// NET=1: Debian on the page's network: its address by DHCP, then apt from Debian's own archive over HTTP.
if (process.env.NET) {
  await ask("networkctl --no-pager status eth0 2>/dev/null | grep -E 'State|Address|Gateway' ; ip -br addr", "addr");
  // A container's veth is left alone: 10-holospace.network matches the card by name, so networkd does not manage a
  // veth made in the guest (managed, it is taken off its bridge and no Pod or container has a network), and the
  // card keeps its address.
  const links = (await ask("ip link add hv0 type veth peer name hv1 && ip link set hv0 up && ip link set hv1 up; sleep 5; SYSTEMD_COLORS=0 networkctl --no-pager --no-legend list; ip link del hv0", "veth")).replace(/\x1b\[[0-9;:?]*[a-zA-Z]/g, "");
  const setup = (name) => new RegExp(String.raw`^\s*\d+\s+${name}\s+\S+\s+\S+\s+(\S+)`, "m").exec(links)?.[1];
  for (const name of ["hv0", "hv1"]) if (setup(name) !== "unmanaged") { await save(); throw new Error("networkd's setup of a veth made in the guest (" + name + ") is " + (setup(name) ?? "not listed") + ", not unmanaged"); }
  if (setup("eth0") !== "configured") { await save(); throw new Error("the machine's card eth0 is " + (setup("eth0") ?? "not listed") + ", not configured"); }
  console.log("[probe: a veth made in the guest is unmanaged; eth0 is configured]");
  await ask("apt-get update -q 2>&1 | tail -3; echo apt-update-$?; apt-get install -y -q --no-install-recommends hello >/tmp/apt.log 2>&1; echo apt-install-$?; hello", "apt");
  console.log(`
[probe: network ${JSON.stringify(net?.stats)}]`);
  await save();
}

// HTTPS=1 (with NET=1): the guest trusts the page's authority (holospace-trust, as at resume), then HTTPS to the web,
// curl's own timings for each stage, and apt from Debian's archive over https.
if (process.env.NET && process.env.HTTPS) {
  await ask("holospace-trust; apt-get install -y -q --no-install-recommends curl >/tmp/curl.log 2>&1; echo curl-install-$?", "trust");
  await ask("curl -sS https://example.com/ | head -c 200; echo; curl -sS -o /dev/null -w '%{http_code}\\n' https://deb.debian.org/debian/", "https");
  await ask("curl -sS -o /dev/null -w 'connect %{time_connect} tls %{time_appconnect} first-byte %{time_starttransfer} total %{time_total}\\n' https://deb.debian.org/debian/", "timing");
  await ask("sed -i 's#http://#https://#' /etc/apt/sources.list; apt-get update -q 2>&1 | tail -3; echo apt-https-$?", "apt-https");
  console.log(`
[probe: network ${JSON.stringify(net?.stats)}]`);
  await save();
}

// DESKTOP=1: the desktop root's Xorg, panel and terminal started from root's shell as a person would, then Firefox
// ESR opened on it; how many instructions each took, and the screen as it stood, as PNGs beside the console.
if (process.env.DESKTOP) {
  const covered = () => {
    const mode = machine.displayMode();
    if (!mode) return 0;
    const [w, h, , line, first] = mode;
    const fb = new Uint32Array(machine.framebuffer().slice().buffer);
    let lit = 0;
    for (let y = first; y < first + h; y += 4) for (let x = 0; x < w; x += 4) if (fb[y * line + x] & 0xffffff) lit++;
    return lit / ((w / 4) * (h / 4));
  };
  const shot = async (name) => {
    const [w, h, , line, first] = machine.displayMode();
    const fb = new Uint32Array(machine.framebuffer().slice().buffer);
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = fb[(first + y) * line + x], o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = (p >> 16) & 255; raw[o + 1] = (p >> 8) & 255; raw[o + 2] = p & 255;
    }
    const chunk = (type, data) => {
      const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, "latin1");
      const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
      return Buffer.concat([head, data, crc]);
    };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    await writeFile(join(folder, `${name}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
    console.log(`\n[probe: ${name}.png, ${w}x${h}]`);
  };
  // Run until the screen is drawn (`share` of it not black) and stays drawn for `settle` more instructions.
  const draw = async (what, share, settle) => {
    const from = chunks;
    for (let i = 1; ; i++) {
      await until(what, out.length, () => true);
      if (i % 50 === 0 && covered() >= share) break;
      if (performance.now() - started > LIMIT) throw new Error(`no ${what} after ${LIMIT / 60_000} minutes`);
    }
    const drawn = (chunks - from) * CHUNK;
    for (let i = 0; i < settle / CHUNK; i++) await until(what, out.length, () => true);
    console.log(`\n[probe: ${what} drawn after ${(drawn / 1e9).toFixed(1)} billion instructions, ${Math.round((performance.now() - started) / 1000)} s since boot]`);
  };
  await ask("(startx >/tmp/x.log 2>&1 &); echo started", "x");
  // X is up when it answers (xset q), not when the screen is lit: a lean desktop's own pixels may be dark.
  const xStarted = chunks;
  await ask("for i in $(seq 1 600); do DISPLAY=:0 xset q >/dev/null 2>&1 && break; sleep 1; done; DISPLAY=:0 xset q >/dev/null 2>&1; echo x-up-$?; tail -3 /tmp/x.log", "xup");
  console.log(`
[probe: X answered ${((chunks - xStarted) * CHUNK / 1e9).toFixed(1)} billion instructions after startx]`);
  await draw("the desktop", 0.5, 4e9);
  await shot("desktop");
  await ask("firefox-esr --version; (DISPLAY=:0 firefox-esr about:blank >/tmp/firefox.log 2>&1 &); echo opened", "firefox");
  const before = chunks;
  for (let i = 0; i < Number(process.env.FIREFOX_BILLIONS ?? 40) * 1e9 / CHUNK; i++) await until("Firefox", out.length, () => true);
  console.log(`\n[probe: Firefox given ${((chunks - before) * CHUNK / 1e9).toFixed(0)} billion instructions]`);
  await shot("firefox");
  await ask("pgrep -a firefox | head -3; tail -5 /tmp/firefox.log; free -m; tail -3 /tmp/x.log", "after");
  await save();
}
await census();
console.log(`\n[probe: done in ${Math.round((performance.now() - started) / 1000)} s, ${(chunks * CHUNK / 1e9).toFixed(1)} billion instructions]`);
