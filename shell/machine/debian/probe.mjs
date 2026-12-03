// Boots the Debian that root.sh made on Hologram's x86-64 core (the emulator base.json pins for x64), logs in as
// root on the serial console, and prints what the machine answers: its kernel, its release, and systemd's
// verdict with every unit that failed. The whole console goes to <folder>/console.log.
//
//   node machine/debian/probe.mjs <folder>        (the folder root.sh wrote)
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as zlib from "node:zlib";
import { fetchPinned } from "../build-x64.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const folder = process.argv[2] ?? at("./out");
const CHUNK = 2_000_000;
const LIMIT = Number(process.env.LIMIT_MIN ?? 150) * 60_000;
const ram = Number(process.env.RAM_MIB ?? 1024) * 1024 * 1024;

/** The uncompressed ELF inside a bzImage, whichever of gzip, zstd or xz the kernel was packed with. */
export function vmlinuxOf(bz) {
  const b = Buffer.from(bz.buffer, bz.byteOffset, bz.byteLength);
  const setup = (Math.max(b[0x1f1], 4) + 1) * 512;
  const off = b.readUInt32LE(0x248), len = b.readUInt32LE(0x24c);
  const payload = b.subarray(setup + off, setup + off + len);
  const tool = (cmd) => {
    const r = spawnSync(cmd, ["-dc"], { input: payload, maxBuffer: 1 << 30 });
    if (!r.stdout?.length) throw new Error(`${cmd} could not unpack the kernel: ${r.stderr}`);
    return r.stdout;
  };
  let elf;
  if (payload[0] === 0x1f && payload[1] === 0x8b) elf = zlib.gunzipSync(payload);
  else if (payload.readUInt32LE(0) === 0xfd2fb528) { try { elf = zlib.zstdDecompressSync(payload.subarray(0, len - 4)); } catch { elf = tool("zstd"); } }
  else if (payload.subarray(0, 6).equals(Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]))) elf = tool("xz");
  else throw new Error(`the kernel's payload is packed with an unknown method (${payload.subarray(0, 6).toString("hex")})`);
  if (elf.readUInt32BE(0) !== 0x7f454c46) throw new Error("the kernel's payload is not an ELF");
  return new Uint8Array(elf);
}

const base = JSON.parse(await readFile(at("../base.json"), "utf8"));
await mkdir(at("../cache"), { recursive: true });
const files = {};
for (const name of ["emulator.mjs", "emulator.wasm"]) {
  const { path, url, sha256: want } = base.x64.files[name];
  const cached = at(`../cache/x64-${name}`);
  let bytes = await readFile(cached).catch(() => null);
  if (!bytes || sha256(bytes) !== want) {
    bytes = await fetchPinned(url ?? base.x64.source + path);
    if (sha256(bytes) !== want) throw new Error(`${name} is not the pinned build`);
    await writeFile(cached, bytes);
  }
  files[name] = bytes;
}
const emulator = await import(pathToFileURL(at("../cache/x64-emulator.mjs")).href);
await emulator.default({ module_or_path: files["emulator.wasm"] });

const kernel = vmlinuxOf(new Uint8Array(await readFile(join(folder, "vmlinuz"))));
const initrd = new Uint8Array(await readFile(join(folder, "initrd.img")));
const disk = new Uint8Array(await readFile(join(folder, "disk.img")));
const devices = "virtio_mmio.device=0x200@0xd0000000:11 virtio_mmio.device=0x200@0xd0000200:10 virtio_mmio.device=0x200@0xd0000400:12";
const cmdline = process.env.CMDLINE ?? `root=/dev/vda rw console=ttyS0 ${devices} random.trust_cpu=on systemd.show_status=1`;
console.log(`kernel ${kernel.length} bytes, initrd ${initrd.length}, disk ${disk.length}, RAM ${ram >> 20} MiB\ncmdline: ${cmdline}`);
// The display variant takes the RAM size; its bochs display is unused on a serial console.
const machine = emulator.X64Workspace.bootWithInitrdDisplay(kernel, initrd, disk, cmdline, ram);

const dec = new TextDecoder();
const enc = new TextEncoder();
const started = performance.now();
let out = "";
let chunks = 0;
const save = () => writeFile(join(folder, "console.log"), out);
const until = async (what, from, seen) => {
  for (;;) {
    if (machine.run(CHUNK)) { await save(); throw new Error(`the machine halted before ${what}:\n${out.slice(-2000)}`); }
    chunks++;
    let delta = dec.decode(machine.terminal_delta());
    if (delta.includes("\u001b[6n")) { machine.feed_input(enc.encode("\u001b[1;1R")); delta = delta.replaceAll("\u001b[6n", ""); }
    if (delta) process.stdout.write(delta);
    out += delta;
    if (seen(out.slice(from))) return;
    if (performance.now() - started > LIMIT) { await save(); throw new Error(`no ${what} after ${LIMIT / 60_000} minutes`); }
    if (chunks % 2500 === 0) { console.log(`\n[probe: ${(chunks * CHUNK / 1e9).toFixed(0)} billion instructions, ${Math.round((performance.now() - started) / 1000)} s]`); await save(); }
  }
};
const ask = async (line, tag) => {
  const mark = out.length;
  machine.feed_input(enc.encode(`${line}; echo ${tag}-done\n`));
  await until(tag, mark, (o) => new RegExp(`\\n${tag}-done\\r?\\n[^\\n]*# $`).test(o));
  return out.slice(mark);
};

await until("the login prompt", 0, (o) => /login: $/.test(o));
const login = { instructions: chunks * CHUNK, seconds: Math.round((performance.now() - started) / 1000) };
console.log(`\n[probe: login prompt after ${(login.instructions / 1e9).toFixed(1)} billion instructions, ${login.seconds} s]`);
let mark = out.length;
machine.feed_input(enc.encode("root\n"));
await until("root's shell", mark, (o) => /\n[^\n]*# $/.test(o));
await ask("stty cols 200; uname -r; uname -m; . /etc/os-release; echo $PRETTY_NAME $VERSION_CODENAME", "facts");
await ask("systemctl is-system-running --wait", "verdict");
await ask("systemctl --failed --no-pager --plain; for u in $(systemctl --failed --no-legend --plain | cut -d' ' -f1); do journalctl -b -u $u --no-pager | tail -15; done", "failed");
await ask("systemd-analyze --no-pager; free -m; df -h /; cat /proc/cpuinfo | grep -m1 flags", "analyze");
await save();
console.log(`\n[probe: done in ${Math.round((performance.now() - started) / 1000)} s, ${(chunks * CHUNK / 1e9).toFixed(1)} billion instructions]`);
