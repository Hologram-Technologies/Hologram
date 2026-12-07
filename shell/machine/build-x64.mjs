// Builds the x86-64 Linux machine's published snapshot: real Alpine Linux, booted once here on
// Hologram's own x86-64 core, the way Alpine boots on a computer. A visitor never boots it; the page
// resumes this snapshot.
//
// The one input besides the emulator is Alpine's official virt ISO, used only with the SHA-256 Alpine
// publishes for it. Its own kernel and initramfs are taken out of it, and it is attached, as it is, as the
// machine's disk. Alpine's init finds it as its boot media, installs Alpine's base packages from it,
// mounts its modules (modloop) and starts OpenRC; this script then logs in as root, mounts the shared
// workspace with Alpine's own mount, and takes the snapshot at the shell prompt.
//
//   node machine/build-x64.mjs          build it into machine/dist/, refusing a snapshot that is not the pinned one
//   node machine/build-x64.mjs --pin    build, and record the snapshot's hash in machine/base.json
//   node machine/build-x64.mjs --desktop [--pin]
//                                       the desktop machine (base.json's x64desktop): the same Alpine with
//                                       a display, a keyboard and a tablet, Xfce installed from the mirror,
//                                       and the snapshot taken once Xfce has drawn its desktop
//   DEBIAN_ROOT=<folder> node machine/build-x64.mjs --debian [--pin]
//                                       Debian 13 (base.json's debian): its own kernel, initrd and root disk,
//                                       as machine/debian/root.sh makes them into <folder>, each used only
//                                       with its pinned SHA-256; systemd boots it to a login prompt, and the
//                                       snapshot is taken at root's shell as Alpine's is
//   DEBIAN_ROOT=<folder> node machine/build-x64.mjs --debian-desktop [--pin]
//                                       Debian 13's desktop root (root.sh with VARIANT=desktop; base.json's
//                                       debianDesktop): booted the same way, then X started from root's shell as a
//                                       person would (its xinitrc: Xfce's panel, terminal and window manager) and
//                                       Firefox ESR opened, and the snapshot taken once both have drawn
//   DEBIAN_ROOT=<folder> node machine/build-x64.mjs --debian-splash [--pin]
//                                       Debian 13 with plymouth (base.json's debianSplash, root.sh's SPLASH=1):
//                                       booted with `splash`, and the snapshot taken once plymouthd draws its
//                                       theme on the display, early in the boot, so a page that resumes it
//                                       sees the splash at once and boots the rest itself
//
// machine/build.mjs runs this as its last step. Run on its own, it adds its part to the manifest
// machine/dist/machine.json already holds and leaves the rest as it is.
//
// The emulator is used only with its pinned SHA-256 too. Until Hologram's site publishes an emulator with
// this x86-64 core (its x87 unit and the initramfs boot), HOLOGRAM_PKG names a folder holding a build of it
// (wasm-pack's output), and those files are used only if they have the pinned SHA-256 all the same.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as zlib from "node:zlib";
import { gunzipSync, gzipSync } from "node:zlib";
import { spawnSync } from "node:child_process";
import { blake3Hex } from "../vendor/prism-code/src/blake3.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const CHUNK = 2_000_000;
import { buildMirror } from "./mirror-x64.mjs";
import { machineNet } from "../machine-net.mjs";
import { RUNNER, RUNNER_SCRIPT, RUNNER_START, TASKS } from "../machine-tasks.mjs";

// An object published by the build, under the 64 hex of its BLAKE3 label.
async function putObject(content) {
  await mkdir(at("./dist/kappa"), { recursive: true });
  const name = `blake3:${blake3Hex(new Uint8Array(content))}`;
  await writeFile(at(`./dist/kappa/${name.slice(7)}`), content);
  return name;
}

/**
 * A pinned file's bytes from `from`, or, for a file on an IPFS gateway, from the same CID on any gateway
 * machine/sources.json lists (any gateway serves any CID). A place that refuses for load (429, 5xx), lacks it (404)
 * or does not answer is passed over at once; once every place has, the round is tried again after Retry-After, else
 * 2 s doubling, for six rounds. The caller still holds the bytes to their SHA-256.
 */
export async function fetchPinned(from) {
  const places = [from];
  const ipfs = /^(https?:\/\/[^/]+\/ipfs\/)(.*)$/;
  const own = ipfs.exec(from);
  if (own) {
    const listed = JSON.parse(await readFile(at("./sources.json"), "utf8").catch(() => "{}"));
    for (const source of listed.sources ?? []) {
      const gateway = ipfs.exec(source)?.[1];
      if (gateway && !places.includes(gateway + own[2])) places.push(gateway + own[2]);
    }
  }
  const retry = (status) => status === 404 || status === 429 || status >= 500;
  let last = "no place";
  for (let round = 0; round < 6; round++) {
    let after = 0;
    for (const place of places) {
      const response = await fetch(place, { signal: AbortSignal.timeout(300_000) }).catch((error) => ({ ok: false, status: 0, error }));
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      last = `${place} answered ${response.status || response.error?.message || "nothing"}`;
      if (response.status && !retry(response.status)) throw new Error(last);
      after = Math.max(after, Number(response.headers?.get("retry-after")) || 0);
    }
    if (round < 5) await new Promise((done) => setTimeout(done, after > 0 ? Math.min(after * 1000, 60_000) : 2000 * 2 ** round));
  }
  throw new Error(last);
}

/** Boot the machine, check or pin its snapshot, write its files into machine/dist/, and return its part of the manifest. */
export async function buildX64(base, { pinning = false, variant = "x64" } = {}) {
  // A variant (x64desktop) is the x64 machine with its own differences: its RAM, its packages (added to the
  // mirror), the X server's configuration, and its own pinned snapshot.
  const own = base[variant];
  // A distribution booted from a root disk of its own (debian: `root` names its kernel, initrd and disk),
  // not from Alpine's ISO. It shares x64's emulator and arch; it has no apk mirror.
  const rooted = Boolean(own.root);
  const desktop = variant !== "x64" && !rooted ? own : null;
  // A rooted distribution with a display (debianDesktop): its screen is the app, as an Alpine desktop's is.
  const screened = desktop ?? (rooted && own.display ? { ram: own.ram, width: own.display.width, height: own.display.height } : null);
  // Its mirror is x64's with its packages added, so it is pinned by a list of its own (`mirrorList`).
  const x64 = desktop
    ? { ...base.x64, ...own, mirror: { ...base.x64.mirror, list: own.mirrorList, packages: [...base.x64.mirror.packages, ...own.packages] } }
    : rooted
      ? { ...base.x64, ...own, snapshot: own.snapshot ?? null, mirror: null, files: { ...(own.files ?? base[own.emulatorOf]?.files ?? { "emulator.mjs": base.x64.files["emulator.mjs"], "emulator.wasm": base.x64.files["emulator.wasm"] }), ...own.root } }
      : own;
  await mkdir(at("./cache"), { recursive: true });
  await mkdir(at("./dist"), { recursive: true });
  // An emulator pinned apart from x64's (own.files) is cached under the variant's name, so neither overwrites the other;
  // one that is another variant's (own.emulatorOf) under that one's.
  const prefix = rooted && own.files ? variant : rooted && own.emulatorOf ? own.emulatorOf : "x64";
  const files = {};
  for (const [name, { path, url, sha256: want }] of Object.entries(x64.files)) {
    // The root's files are read from the folder root.sh made (DEBIAN_ROOT), never copied into the cache.
    if (rooted && own.root[name]) {
      const bytes = await readFile(join(process.env.DEBIAN_ROOT ?? at("./debian/out"), name));
      if (pinning) own.root[name].sha256 = sha256(bytes);
      else if (sha256(bytes) !== want) throw new Error(`${name} is ${sha256(bytes)}, not the pinned ${want}: machine/debian/root.sh made other bytes`);
      files[name] = bytes;
      continue;
    }
    const cached = at(`./cache/${prefix}-${name}`);
    let bytes = await readFile(cached).catch(() => null);
    if (!bytes || sha256(bytes) !== want) {
      let local = process.env.HOLOGRAM_PKG && name.startsWith("emulator.")
        ? await readFile(join(process.env.HOLOGRAM_PKG, path.slice(path.lastIndexOf("/") + 1))).catch(() => null)
        : null;
      if (local && name === "emulator.mjs") local = Buffer.from(await inlineSnippets(local.toString("utf8"), process.env.HOLOGRAM_PKG));
      if (local) bytes = local;
      else {
        // A file with a `url` of its own comes from there; the rest from Hologram's site.
        const from = url ?? x64.source + path;
        bytes = await fetchPinned(from);
      }
      if (sha256(bytes) !== want) {
        throw new Error(`${name} is ${sha256(bytes)}, not the pinned ${want}${name.startsWith("emulator.") ? ": the published emulator is not the pinned build; set HOLOGRAM_PKG to a folder that holds it" : ""}`);
      }
      await writeFile(cached, bytes);
    }
    files[name] = bytes;
  }

  // The apk mirror (mirror-x64.mjs): what the machine's network serves the guest's apk from.
  const mirror = x64.mirror ? await buildMirror(x64.mirror, { put: putObject, cache: at("./cache/apk"), pinning }) : null;
  if (mirror) {
    console.log(`x86-64 apk mirror: ${mirror.packages} packages, ${(mirror.bytes / 1e6).toFixed(1)} MB, ${mirror.label}`);
    if (pinning) base.x64.mirror.index = mirror.index;
  }

  const emulator = await import(pathToFileURL(at(`./cache/${prefix}-emulator.mjs`)).href);
  await emulator.default({ module_or_path: files["emulator.wasm"] });
  // REUSE_SNAPSHOT: the snapshot this build pinned, resumed instead of booted again, when only what is
  // made from it (the named form) has changed. It is taken only if it is the pinned one.
  const snapshotFile = `${variant}-snapshot.gz`;
  const kept = process.env.REUSE_SNAPSHOT && !pinning ? await readFile(at(`./dist/${snapshotFile}`)).then((b) => new Uint8Array(gunzipSync(b))).catch(() => null) : null;
  const reuse = kept && sha256(kept) === x64.snapshot?.sha256 ? kept : null;
  let machine;
  if (reuse) {
    machine = emulator.X64Workspace.resume(reuse);
  } else if (rooted) {
    const kernel = vmlinuxOf(new Uint8Array(files.vmlinuz));
    machine = emulator.X64Workspace.bootWithInitrdDisplay(kernel, new Uint8Array(files["initrd.img"]), new Uint8Array(files["disk.img"]), x64.cmdline, x64.ram);
    // Debian's kernel ignores virtio_mmio.device= (CONFIG_VIRTIO_MMIO_CMDLINE_DEVICES is off in every flavour), so
    // the machine describes its devices in ACPI, as firmware does, before its first instruction.
    machine.describeDevicesInAcpi();
  } else {
    const iso = new Uint8Array(files["alpine.iso"]);
    const kernel = vmlinuxOf(isoFile(iso, "boot/vmlinuz-virt"));
    const initrd = isoFile(iso, "boot/initramfs-virt");
    machine = desktop
      ? emulator.X64Workspace.bootWithInitrdDisplay(kernel, initrd, iso, x64.cmdline, desktop.ram)
      : emulator.X64Workspace.bootWithInitrd(kernel, initrd, iso, x64.cmdline);
  }

  const dec = new TextDecoder();
  const enc = new TextEncoder();
  // The machine's network, as a page carries it (machine-net.mjs): the mirror, and otherwise Alpine's
  // own servers, fetched here directly (Node minds no CORS).
  const net = typeof machine.egress_outbound === "function" ? machineNet({
    send: (frame) => machine.egress_inbound(frame),
    mirror: mirror?.label ?? null,
    object: (label) => readFile(at(`./dist/kappa/${label.slice(7)}`)).then((b) => new Uint8Array(b)),
    fetchOut: async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(120_000) }); return { status: r.status, body: new Uint8Array(await r.arrayBuffer()) }; },
  }) : null;
  const pumpNet = async () => {
    if (!net) return;
    for (let f = machine.egress_outbound(); f !== undefined; f = machine.egress_outbound()) net.frame(f);
    await new Promise((done) => setImmediate(done));
    // The guest waits for the answers: the snapshot is then the same however fast the network was.
    while (net.pending > 0) await new Promise((done) => setTimeout(done, 2));
  };
  const started = performance.now();
  let out = "";
  let chunks = 0;
  // What the console printed booting, up to its login prompt and the login typed: kept with a rooted machine's record.
  let boot = null;
  const LIMIT = (screened ? 360 : 90) * 60_000;
  // Run until `seen` holds for what was printed since `from`; the shell's cursor question is answered.
  const until = async (what, from, seen) => {
    for (;;) {
      if (machine.run(CHUNK)) throw new Error(`the machine halted before ${what}:\n` + out.slice(-600));
      await pumpNet();
      chunks++;
      let delta = dec.decode(machine.terminal_delta());
      if (delta.includes("\u001b[6n")) { machine.feed_input(enc.encode("\u001b[1;1R")); delta = delta.replaceAll("\u001b[6n", ""); }
      out += delta;
      if (seen(out.slice(from))) return;
      if (performance.now() - started > LIMIT) throw new Error(`no ${what} after ${LIMIT / 60_000} minutes:\n` + out.slice(-600));
      // With the console's last line, control sequences dropped, so a build waiting on the guest says what it waits on.
      if (chunks % 500 === 0) console.log(`x86-64: ${chunks * CHUNK / 1e9} billion instructions, ${Math.round((performance.now() - started) / 1000)} s, waiting on ${what}; the console's last line: ${JSON.stringify(out.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").split("\n").filter((l) => l.trim()).at(-1)?.slice(-160) ?? "")}`);
    }
  };
  if (reuse) {
    const previous = JSON.parse(await readFile(at("./dist/machine.json"), "utf8").catch(() => "{}"));
    out = "\n" + (previous[variant]?.prompt ?? "");
    chunks = Math.round((x64.snapshot.instructions ?? 0) / CHUNK);
  } else if (own.splash) {
    // Not to a prompt: until plymouthd has drawn its theme in the middle of the screen, then `settle` more
    // instructions of its animation. The rest of the boot is the page's to run.
    for (let i = 1; ; i++) {
      await until("plymouthd's splash", out.length, () => true);
      if (i % 10 === 0 && drawnInMiddle(machine) >= own.splash.drawn) break;
    }
    console.log(`x86-64 splash: drawn after ${(chunks * CHUNK / 1e9).toFixed(1)} billion instructions, ${Math.round((performance.now() - started) / 1000)} s`);
    for (let i = 0; i < own.splash.settle / CHUNK; i++) await until("plymouthd's splash", out.length, () => true);
    await writeFile(at(`./dist/${variant}-splash.png`), screenPng(machine));
  } else {
  await until("Alpine's login prompt", 0, (o) => /login: $/.test(o));
  if (rooted) boot = `${out}root\r\n`;
  let mark = out.length;
  machine.feed_input(enc.encode("root\n"));
  await until("root's shell", mark, (o) => /\n[^\n]*# $/.test(o));
  // The shared workspace: Alpine's own 9p modules, from its modloop, and its own mount.
  mark = out.length;
  machine.feed_input(enc.encode("mkdir -p /workspace && mount -t 9p -o trans=virtio,version=9p2000.L hsworkspace /workspace && cd /workspace; echo workspace-$?\n"));
  await until("the workspace", mark, (o) => /workspace-0[^]*\n[^\n]*# $/.test(o));
  // The network: Alpine's own DHCP client on the card, and apk pointed at Alpine's repositories over
  // HTTP (the page answers HTTP; apk checks every package against Alpine's signature), its index fetched
  // now, so a visitor's `apk add` needs no `apk update` first.
  if (x64.mirror) {
    mark = out.length;
    machine.feed_input(enc.encode("ip link set eth0 up && udhcpc -i eth0 -q -n >/dev/null 2>&1; echo net-$?\n"));
    await until("the network", mark, (o) => /net-0[^]*\n[^\n]*# $/.test(o));
    mark = out.length;
    const http = (r) => `${x64.mirror.base.replace(/^https:/, "http:")}/${r}`;
    // Configured: the repositories apk reads on every run (x64.mirror.configured, main). apk parses every
    // configured index each time, and community's is four times main's, so it is there on request:
    // apk-community runs apk with community added for that one command.
    const configured = x64.mirror.configured ?? x64.mirror.repos;
    const extra = x64.mirror.repos.filter((r) => !configured.includes(r));
    const repos = configured.map(http).join("\\n");
    machine.feed_input(enc.encode(`printf '${repos}\\n' >> /etc/apk/repositories && apk update >/dev/null 2>&1; echo apk-$?\n`));
    await until("apk's index", mark, (o) => /apk-\d+[^]*\n[^\n]*# $/.test(o));
    if (!/apk-0/.test(out.slice(mark))) throw new Error("apk update failed:\n" + out.slice(mark - 200) + "\n" + JSON.stringify(net?.stats));
    if (extra.length) {
      mark = out.length;
      const flags = extra.map((r) => `--repository ${http(r)}`).join(" ");
      machine.feed_input(enc.encode(`printf '#!/bin/sh\\n# apk, with %s added for this one command.\\nexec apk ${flags} "$@"\\n' '${extra.join(" ")}' > /usr/local/bin/apk-community && chmod +x /usr/local/bin/apk-community && apk-community update >/dev/null 2>&1; echo extra-$?\n`));
      await until("the other repositories' index", mark, (o) => /extra-\d+[^]*\n[^\n]*# $/.test(o));
      if (!/extra-0/.test(out.slice(mark))) throw new Error("apk-community update failed:\n" + out.slice(mark - 200));
    }
    console.log(`x86-64: apk's index fetched through the machine's network (${JSON.stringify(net?.stats)})`);
  }
  // The kernel's own notes (a process's stack depth, and the like) would land in the visitor's terminal
  // between their commands: keep only its emergencies on the console. dmesg still has the rest.
  // Debian's console machine waits for systemd to finish starting first (is-system-running --wait), then turns its
  // status off (SIGRTMIN+21 to PID 1): snapshotted at the first login prompt while units were still starting, its
  // "Job … running" and "Reached target" lines, a second getty and the kernel's drm notes printed into the person's
  // shell at every first wake. Only this machine: Alpine's and the desktops' pinned snapshots keep their own line.
  const settle = rooted && !own.display ? "systemctl is-system-running --wait >/dev/null 2>&1; kill -55 1 2>/dev/null; " : "";
  const quiet = out.length;
  machine.feed_input(enc.encode(`${settle}dmesg -n 1; echo console-quiet-$((6*7))\n`));
  for (;;) {
    if (machine.run(CHUNK)) throw new Error("the x86-64 machine halted quieting its console:\n" + out.slice(-400));
    await pumpNet();
    chunks++;
    let delta = dec.decode(machine.terminal_delta());
    if (delta.includes("\u001b[6n")) { machine.feed_input(enc.encode("\u001b[1;1R")); delta = delta.replaceAll("\u001b[6n", ""); }
    out += delta;
    const after = out.slice(quiet);
    if (after.includes("console-quiet-42") && /console-quiet-42[^]*\n[^\n]*[#$] /.test(after)) break;
    if (performance.now() - started > LIMIT) throw new Error("the console was not quieted:\n" + out.slice(-400));
  }
  if (desktop) await startDesktop(desktop, machine, { until, pumpNet, enc, mark: () => out.length, count: () => chunks++, started, limit: LIMIT });
  if (rooted && own.display) await startDebianDesktop(own, machine, { until, pumpNet, enc, mark: () => out.length, count: () => chunks++, output: () => out, started, limit: LIMIT });
  // A little longer, so the snapshot is of a shell waiting at its prompt, not one still drawing it.
  for (let i = 0; i < 4; i++) { machine.run(CHUNK); chunks++; out += dec.decode(machine.terminal_delta()); }
  }
  // A machine published by name only (base.json's `namedOnly`: the desktop, whose RAM and disk together are too large
  // to suspend into one buffer in the emulator's 4 GiB memory) has no whole snapshot: its pin is its named manifest's
  // SHA-256, which names every piece of its state as surely; a page resumes it by name, as it does every machine.
  const namedOnly = Boolean(own.namedOnly) && !reuse;
  const pin = (found) => {
    console.log(`x86-64: booted to a prompt in ${Math.round((performance.now() - started) / 1000)} s; ${namedOnly ? "named manifest" : "snapshot"} ${found.bytes} bytes, sha256 ${found.sha256}`);
    if (pinning) own.snapshot = found;
    else if (found.sha256 !== x64.snapshot?.sha256) {
      throw new Error(`the x86-64 snapshot is ${found.sha256}, not the pinned ${x64.snapshot?.sha256}: the boot is no longer reproducible, or its inputs changed`);
    }
    return found;
  };
  const snapshot = namedOnly ? null : reuse ?? machine.suspend();
  let found = namedOnly ? null : pin({ sha256: sha256(snapshot), bytes: snapshot.length, instructions: chunks * CHUNK });

  const packed = snapshot ? gzipSync(snapshot, { level: 9 }) : null;
  if (packed) await writeFile(at(`./dist/${snapshotFile}`), packed);
  await writeFile(at("./dist/x64-emulator.mjs"), files["emulator.mjs"]);
  await writeFile(at("./dist/x64-emulator.wasm"), files["emulator.wasm"]);
  if (packed) console.log(`machine/dist: ${snapshotFile} ${packed.length} bytes`);
  // A machine snapshotted mid-boot has no prompt yet: a page then types nothing at it (not even the date).
  const prompt = own.splash ? null : (out.match(/\n([^\n]*?# )$/) ?? [, ""])[1];
  // The screen's place in RAM: the display's framebuffer is the top 8 MiB, its first line at `first`.
  const shown = screened ?? (own.splash ? x64 : null);
  const mode = shown ? machine.displayMode() : null;
  const screen = mode ? { from: shown.ram - 8 * 1024 * 1024 + mode[4] * mode[3] * 4, bytes: mode[1] * mode[3] * 4 } : null;
  const named = await namedForm(emulator, machine, dec, enc, mirror, screen, x64.warm, own.splash ? { hot: own.splash.hot / CHUNK, until: /login: $/, limit: LIMIT } : null, own.tasks ?? null);
  if (namedOnly) found = pin({ sha256: sha256(named.manifest), bytes: named.manifest.length, instructions: chunks * CHUNK, named: true });
  if (own.splash) await splashBooted(machine, { until, enc, mark: () => out.length, out: () => out, variant });
  const display = screened ? { width: screened.width, height: screened.height } : own.splash ? { width: mode[0], height: mode[1] } : null;
  // A rooted Debian's apt mirror (debian/apt-mirror.sh and .mjs, run before this build): its list's label, pinned in
  // base.json as `aptMirror`; the build refuses one whose list is not in machine/dist/kappa.
  let aptMirror = null;
  if (rooted && "aptMirror" in own) {
    const made = JSON.parse(await readFile(at("./dist/apt-mirror.json"), "utf8").catch(() => "null"));
    if (pinning && made) own.aptMirror = made.label;
    aptMirror = own.aptMirror ?? null;
    if (aptMirror && !(await readFile(at(`./dist/kappa/${aptMirror.slice(7)}`)).catch(() => null))) throw new Error(`the apt mirror ${aptMirror} is not in machine/dist/kappa: run machine/debian/apt-mirror.sh and .mjs first`);
  }
  const record = await writeMachineRecord({ arch: x64.arch, module: files["emulator.mjs"], wasm: files["emulator.wasm"], packed, sha256: found.sha256, bytes: found.bytes, prompt, named, mirror: mirror?.label ?? aptMirror, display, boot });
  console.log(`machine/dist/kappa: the machine is ${record}`);
  return {
    arch: x64.arch,
    emulator: { module: "x64-emulator.mjs", wasm: "x64-emulator.wasm", sha256: x64.files["emulator.wasm"].sha256 },
    snapshot: packed ? { file: snapshotFile, name: `blake3:${blake3Hex(new Uint8Array(packed))}`, packed: packed.length, sha256: found.sha256, bytes: found.bytes } : { named: true, sha256: found.sha256, bytes: found.bytes },
    prompt,
    machine: record,
  };
}

/**
 * Xfce on the machine's display: its drivers loaded (bochs for the screen, virtio_input and evdev for the
 * keyboard and tablet), Xorg told to use them (base.json's xorg: modesetting on /dev/dri/card0, no
 * acceleration, no GLX), the packages installed from the mirror, and the session started on vt1. It returns
 * once the desktop covers the screen and has run `settle` more instructions to finish drawing: Xfce's first
 * start at this speed takes tens of billions of instructions (GTK reads each icon through glycin's
 * sandboxed loaders).
 */
/** The share of the screen's pixels that are not black. */
function coveredOf(machine) {
  const mode = machine.displayMode();
  if (!mode) return 0;
  const [w, h, , line, first] = mode;
  const fb = new Uint32Array(machine.framebuffer().slice().buffer);
  let lit = 0;
  for (let y = first; y < first + h; y++) for (let x = 0; x < w; x++) if (fb[y * line + x] & 0xffffff) lit++;
  return lit / (w * h);
}

/**
 * Debian's desktop, started from root's shell as a person would: `startx` (root's xinitrc, machine/debian/desktop:
 * a background, Xfce's panel and terminal, its window manager), X known to be up once it answers (xset q), the
 * screen run until half of it is lit and for `settle` more instructions, then Firefox ESR opened and given
 * `browser` instructions to draw its window. Every command's status is checked.
 */
async function startDebianDesktop(own, machine, { until, pumpNet, enc, mark, count, output, started, limit }) {
  const ask = async (command, tag) => {
    const from = mark();
    machine.feed_input(enc.encode(`${command}; echo ${tag}-$?\n`));
    let status = null;
    // Debian's bash turns bracketed paste off and returns the carriage before a command's output (ESC [?2004l, CR),
    // so the marker starts after a CR, not a line feed: either ends the line before it.
    await until(tag, from, (o) => { const m = new RegExp(`[\\r\\n]${tag}-(\\d+)\\r?\\n[^\\n]*# $`).exec(o.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "")); if (m) status = m[1]; return m !== null; });
    if (status !== "0") throw new Error(`${command} ended ${status}:\n${output().slice(from - 200)}`);
  };
  const run = async (instructions, what, done = () => false) => {
    for (let i = 1; i <= instructions / CHUNK; i++) {
      if (machine.run(CHUNK)) throw new Error(`the machine halted ${what}`);
      await pumpNet();
      count();
      machine.terminal_delta();
      if (i % 50 === 0 && done()) return i;
      if (performance.now() - started > limit) throw new Error(`no ${what} in ${limit / 60_000} minutes`);
    }
    return null;
  };
  await ask("(startx >/tmp/x.log 2>&1 &)", "x-started");
  await ask("for i in $(seq 1 600); do DISPLAY=:0 xset q >/dev/null 2>&1 && break; sleep 1; done; DISPLAY=:0 xset q >/dev/null 2>&1", "x-up");
  console.log(`Debian desktop: X answered, ${Math.round((performance.now() - started) / 1000)} s`);
  const drawn = await run(own.desktopLimit ?? 60e9, "drawing the desktop", () => coveredOf(machine) >= 0.5);
  if (drawn === null) throw new Error("the desktop never covered half the screen");
  await run(own.settle ?? 4e9, "settling the desktop");
  console.log(`Debian desktop: drawn, ${Math.round((performance.now() - started) / 1000)} s`);
  if (own.browser) {
    await ask("(DISPLAY=:0 firefox-esr >/tmp/firefox.log 2>&1 &)", "firefox");
    await run(own.browser, "Firefox's start");
    await ask("pgrep -x firefox-esr >/dev/null", "firefox-up");
    console.log(`Debian desktop: Firefox open, ${Math.round((performance.now() - started) / 1000)} s`);
  }
  // What the page cache holds is dropped (init_on_free=1 zeroes each freed page): the snapshot keeps what runs, not
  // every file read on the way, and a visitor fetches that much less; a file read again comes from its disk blocks.
  await ask("sync; echo 3 > /proc/sys/vm/drop_caches", "dropped");
  // Root's shell is the console again, its prompt the last thing printed, as the snapshot of any other machine.
  await ask("clear", "desktop");
}

async function startDesktop(desktop, machine, { until, pumpNet, enc, mark, count, started, limit }) {
  const conf = desktop.xorg.join("\\n");
  let from = mark();
  machine.feed_input(enc.encode(`modprobe bochs; modprobe virtio_input; modprobe evdev; mkdir -p /etc/X11/xorg.conf.d && printf '${conf}\\n' > /etc/X11/xorg.conf.d/10-holospace.conf; echo drivers-$?\n`));
  await until("the display's drivers", from, (o) => /drivers-0[^]*\n[^\n]*# $/.test(o));
  from = mark();
  machine.feed_input(enc.encode(`apk-community add --no-progress ${desktop.packages.join(" ")} >/tmp/apk.log 2>&1; echo desktop-$?\n`));
  let status = null;
  await until("Xfce's packages", from, (o) => { const m = /desktop-(\d+)[^]*\n[^\n]*# $/.exec(o); if (m) status = m[1]; return m !== null; });
  if (status !== "0") throw new Error(`apk could not install Xfce's packages (exit ${status}); /tmp/apk.log in the machine says why`);
  console.log(`x86-64 desktop: packages installed, ${Math.round((performance.now() - started) / 1000)} s`);
  from = mark();
  machine.feed_input(enc.encode(`(${desktop.start} >/tmp/x.log 2>&1 &); echo x-started\n`));
  await until("the X server's start", from, (o) => /x-started[^]*\n[^\n]*# $/.test(o));
  // The share of the screen's pixels that are not black.
  const covered = () => {
    const mode = machine.displayMode();
    if (!mode) return 0;
    const [w, h, , line, first] = mode;
    const fb = new Uint32Array(machine.framebuffer().slice().buffer);
    let lit = 0;
    for (let y = first; y < first + h; y++) for (let x = 0; x < w; x++) if (fb[y * line + x] & 0xffffff) lit++;
    return lit / (w * h);
  };
  let settle = -1;
  for (let i = 1; settle !== 0; i++) {
    if (machine.run(CHUNK)) throw new Error("the machine halted starting Xfce");
    await pumpNet();
    count();
    machine.terminal_delta();
    if (settle > 0) { settle--; continue; }
    if (i % 50 === 0 && covered() > 0.99) {
      settle = Math.round(desktop.settle / CHUNK);
      console.log(`x86-64 desktop: drawn ${i * CHUNK / 1e9} billion instructions after startx, ${Math.round((performance.now() - started) / 1000)} s`);
    }
    if (i % 2500 === 0) console.log(`x86-64 desktop: ${i * CHUNK / 1e9} billion instructions since startx, ${Math.round((performance.now() - started) / 1000)} s`);
    if (performance.now() - started > limit) throw new Error(`Xfce did not draw in ${limit / 60_000} minutes`);
  }
}

/**
 * The emulator module with each wasm-bindgen snippet it imports (`./snippets/…/inline0.js`) put in its
 * place, each in a scope of its own, so the module needs no file beside it: a page loads it from a blob URL.
 */
export async function inlineSnippets(js, pkg) {
  // A snippet also imported whole (`import * as importN from "..."`, which newer wasm-bindgen writes for the wasm's own
  // imports of it): its body runs once, as one object, and each import of it is taken from that object.
  const whole = [...js.matchAll(/^import \* as (\w+) from "(\.\/snippets\/[^"]+)"\n/gm)];
  if (whole.length) {
    let n = 0;
    for (const at of new Set(whole.map((m) => m[2]))) {
      const body = (await readFile(join(pkg, at), "utf8")).replace(/^export (function|const|let|class) /gm, "$1 ");
      const names = [...(await readFile(join(pkg, at), "utf8")).matchAll(/^export (?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
      const object = `__snippet${n++}`;
      let defined = false;
      const define = () => (defined ? "" : ((defined = true), `const ${object} = (() => {\n${body}\nreturn { ${names.join(", ")} };\n})();\n`));
      for (const [line, list, from] of js.matchAll(/^import \{([^}]*)\} from '(\.\/snippets\/[^']+)';\n/gm)) {
        if (from === at) js = js.replace(line, `${define()}const { ${list.split(",").map((s) => s.trim()).filter(Boolean).join(", ")} } = ${object};\n`);
      }
      for (const [line, name, from] of whole) if (from === at) js = js.replace(line, `${define()}const ${name} = ${object};\n`);
    }
  }
  const imports = [...js.matchAll(/^import \{([^}]*)\} from '(\.\/snippets\/[^']+)';\n/gm)];
  for (const [line, names, at] of imports) {
    const body = (await readFile(join(pkg, at), "utf8")).replace(/^export (function|const|let|class) /gm, "$1 ");
    const list = names.split(",").map((n) => n.trim()).filter(Boolean).join(", ");
    js = js.replace(line, `const { ${list} } = (() => {\n${body}\nreturn { ${list} };\n})();\n`);
  }
  return js;
}

/** A file of an ISO 9660 image, by its path (Rock Ridge names). */
export function isoFile(iso, wanted) {
  const S = 2048;
  const view = Buffer.from(iso.buffer, iso.byteOffset, iso.byteLength);
  if (view.toString("ascii", 16 * S + 1, 16 * S + 6) !== "CD001") throw new Error("not an ISO 9660 image");
  const nameOf = (rec) => {
    const len = rec[32];
    let name = rec.toString("ascii", 33, 33 + len).replace(/;1$/, "").replace(/\.$/, "");
    for (let at = 33 + len + ((len & 1) === 0 ? 1 : 0); at + 4 <= rec[0]; ) {
      const l = rec[at + 2];
      if (l < 4) break;
      if (rec.toString("ascii", at, at + 2) === "NM") name = rec.toString("utf8", at + 5, at + l);
      at += l;
    }
    return name;
  };
  const find = (lba, size, path) => {
    const [head, ...rest] = path;
    for (let off = lba * S, end = off + size; off < end; ) {
      const len = view[off];
      if (len === 0) { off = (Math.floor(off / S) + 1) * S; continue; }
      const rec = view.subarray(off, off + len);
      if (!(rec[32] === 1 && rec[33] <= 1) && nameOf(rec) === head) {
        const extent = rec.readUInt32LE(2), length = rec.readUInt32LE(10);
        return rest.length ? find(extent, length, rest) : iso.subarray(extent * S, extent * S + length);
      }
      off += len;
    }
    throw new Error(`${wanted} is not in the ISO`);
  };
  const root = view.subarray(16 * S + 156, 16 * S + 190);
  return find(root.readUInt32LE(2), root.readUInt32LE(10), wanted.split("/"));
}

/** The uncompressed kernel inside a bzImage: its gzip payload, as the x86 boot protocol places it. */
export function vmlinuxOf(bz) {
  const b = Buffer.from(bz.buffer, bz.byteOffset, bz.byteLength);
  const setup = (Math.max(b[0x1f1], 4) + 1) * 512;
  const off = b.readUInt32LE(0x248), len = b.readUInt32LE(0x24c);
  const payload = b.subarray(setup + off, setup + off + len);
  // Alpine packs its kernel with gzip; Debian's may be zstd or xz.
  const tool = (cmd) => {
    const r = spawnSync(cmd, ["-dc"], { input: payload, maxBuffer: 1 << 30 });
    if (!r.stdout?.length) throw new Error(`${cmd} could not unpack the kernel: ${r.stderr}`);
    return r.stdout;
  };
  let elf;
  if (payload[0] === 0x1f && payload[1] === 0x8b) elf = gunzipSync(payload);
  else if (payload.readUInt32LE(0) === 0xfd2fb528) { try { elf = zlib.zstdDecompressSync(payload.subarray(0, len - 4)); } catch { elf = tool("zstd"); } }
  else if (payload.subarray(0, 6).equals(Buffer.from([0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00]))) elf = tool("xz");
  else throw new Error(`the kernel's payload is packed with an unknown method (${payload.subarray(0, 6).toString("hex")})`);
  if (elf.readUInt32BE(0) !== 0x7f454c46) throw new Error("the kernel's payload is not an ELF");
  return new Uint8Array(elf);
}

// The machine as content: every part in machine/dist/kappa/ under the 64 hex of its own BLAKE3 label,
// and one record naming the parts by label. The record's label names the whole machine, so an app that
// names it pins the emulator and the snapshot byte for byte, and a page takes each part only if it is
// its label. Keys are sorted and the JSON has no spacing, so the same machine is always the same label.
const label = (bytes) => `blake3:${blake3Hex(new Uint8Array(bytes))}`;
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const PACK_PIECES = 1024;
// How many times a page of guest code runs, in the training session, before it is compiled for publishing.
const TRAIN_HEAT = Number(process.env.TRAIN_HEAT ?? 64);

/**
 * The machine by name, for a page that fetches only what the machine reaches (holospace/machine/2):
 * the manifest (state, and the BLAKE3 name of every non-zero RAM page and occupied 4 KiB disk block), the hot
 * pack (the pieces the machine reaches idling at its prompt, recorded here by resuming it by name, with
 * the list of their digests in the order they were reached), the warm pack (likewise, the further pieces
 * its first commands reach), and the cold packs (every other
 * piece, in the order the emulator lists names, PACK_PIECES to a pack). The page derives which pack holds
 * a piece from that same order, so no index is published.
 */
// A machine whose page starts the agent's task runner (base.json's `tasks`: the agent's first commands) is woken here as
// the page wakes it: the runner written into the shared folder, its first warm line the page's clock line with the
// runner started in it ({tasks}), run to its prompt before the hot pack ends; then each task through the runner, as
// machine-tasks.mjs runTask gives it, before the other warm lines. The packs are cut in the order that wake reaches.
const CLOCK_SET = /hs-clock-set\r?\n[^\n]*?[#$] /;
async function namedForm(emulator, machine, dec, enc, mirror, screen = null, warmLines = null, boot = null, tasks = null) {
  const [manifest, labels, pieces] = machine.suspendNamed();
  const byLabel = new Map(labels.map((l, i) => [l, pieces[i]]));
  const order = [];
  const seen = new Set();
  const take = (l) => { if (!seen.has(l)) { seen.add(l); order.push(l); } return byLabel.get(l); };
  const probe = emulator.X64Workspace.resumeLazy(manifest, (l) => take(l), (_i, l) => take(l));
  const names = probe.names();
  // Compiled code, made as this session runs: what it compiles is published
  // (compiledModule, below), and a page that resumes the machine starts with it.
  if (typeof probe.enableCompiledBlocks === "function") probe.enableCompiledBlocks(TRAIN_HEAT);
  // Its network, as the build's own (the mirror; Alpine's servers otherwise).
  const net = typeof probe.egress_outbound === "function" ? machineNet({
    send: (frame) => probe.egress_inbound(frame),
    mirror: mirror?.label ?? null,
    object: (label) => readFile(at(`./dist/kappa/${label.slice(7)}`)).then((b) => new Uint8Array(b)),
    fetchOut: async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(120_000) }); return { status: r.status, body: new Uint8Array(await r.arrayBuffer()) }; },
  }) : null;
  let out = "";
  const run = async (n, until = () => false) => {
    for (let i = 0; i < n; i++) {
      probe.run(CHUNK);
      if (net) {
        for (let f = probe.egress_outbound(); f !== undefined; f = probe.egress_outbound()) net.frame(f);
        await new Promise((done) => setImmediate(done));
        while (net.pending > 0) await new Promise((done) => setTimeout(done, 2));
      }
      const text = dec.decode(probe.terminal_delta());
      out += text;
      if (text.includes("\u001b[6n")) probe.feed_input(enc.encode("\u001b[1;1R"));
      if (until(out)) return;
    }
  };
  // A machine snapshotted mid-boot (`boot`): its hot pack is its first `boot.hot` chunks, what the splash needs.
  await run(boot?.hot ?? 25);
  // A machine with a screen: the pages its screen is drawn in are what a visitor sees first, but an idle
  // guest never reads them, so they are put in the hot pack by hand (RAM pages, kind 0, from the display's
  // first line to its last).
  if (screen) {
    const first = Math.floor(screen.from / 4096), last = Math.ceil((screen.from + screen.bytes) / 4096);
    for (let o = 0; o < names.length; o += 37) {
      const index = names[o + 1] | (names[o + 2] << 8) | (names[o + 3] << 16) | (names[o + 4] * 2 ** 24);
      if (names[o] === 0 && index >= first && index < last) take(`blake3:${hex(names.subarray(o + 5, o + 37))}`);
    }
  }
  // The page's clock line, with the runner started in it: what a wake runs before the machine is ready.
  if (tasks) {
    probe.ws_mkdir_path(TASKS);
    probe.ws_write_path(RUNNER, enc.encode(RUNNER_SCRIPT));
    const from = out.length;
    probe.feed_input(enc.encode(warmLines[0].replace("{tasks}", RUNNER_START) + "\n"));
    await run(3000, (o) => CLOCK_SET.test(o.slice(from)));
    if (!CLOCK_SET.test(out.slice(from))) throw new Error("the clock's line did not come back to the prompt:\n" + out.slice(from - 200));
  }
  const idle = order.length;
  // The agent's first commands, through the runner.
  for (const [n, command] of (tasks ?? []).entries()) {
    const at = (ext) => `${TASKS}/build${n}.${ext}`;
    probe.ws_write_path(at("cmd"), enc.encode(command + "\n"));
    let exit;
    for (let i = 0; i < 6000 && exit === undefined; i++) { await run(1); exit = probe.ws_read_path(at("exit")) ?? undefined; }
    if (exit === undefined) throw new Error(`the task runner did not finish ${JSON.stringify(command)}:\n${out.slice(-600)}`);
    console.log(`x86-64 task ${n}: exit ${dec.decode(exit).trim()}, ${JSON.stringify(dec.decode(probe.ws_read_path(at("out")) ?? new Uint8Array()).slice(0, 80))}`);
    for (const ext of ["out", "err", "exit"]) probe.ws_delete_path(at(ext));
  }
  // The first commands a visitor types, the system's own (base.json's `warm`), else Alpine's. A machine
  // snapshotted mid-boot has none: its warm pack is the rest of its boot, to the login prompt.
  if (boot) {
    const begun = performance.now();
    await run(Infinity, (o) => boot.until.test(o) || performance.now() - begun > boot.limit);
    if (!boot.until.test(out)) throw new Error("the machine resumed by name did not finish booting:\n" + out.slice(-600));
  } else for (const line of (tasks ? warmLines.slice(1) : warmLines) ?? ["ls", "cat /etc/alpine-release; uname -m", "apk --version"]) {
    probe.feed_input(enc.encode(line + "\n"));
    await run(150);
  }
  // The warm pack ends here: what follows trains compiled code, not first commands.
  const trained = order.length;
  if (mirror) {
    const from = out.length;
    probe.feed_input(enc.encode("apk add htop >/dev/null 2>&1; echo trained-$?\n"));
    await run(3000, (o) => /trained-\d+/.test(o.slice(from)));
    if (!/trained-0/.test(out.slice(from))) throw new Error("the training session's apk add failed:\n" + out.slice(from - 200));
  }
  if (probe.missingPage() !== undefined) throw new Error(`the machine resumed by name missed page ${probe.missingPage()}`);
  const made = probe.compiledModule?.();
  probe.free();
  const compiled = made ? { wasm: Buffer.from(made[0]), index: Buffer.from(made[1]) } : null;
  if (compiled) console.log(`x86-64 compiled code: ${(compiled.wasm.length / 1e6).toFixed(1)} MB (${(gzipSync(compiled.wasm, { level: 9 }).length / 1e6).toFixed(2)} MB gzipped), index ${(compiled.index.length / 1e6).toFixed(2)} MB`);
  const all = [];
  const listed = new Set();
  for (let o = 0; o < names.length; o += 37) {
    const l = `blake3:${hex(names.subarray(o + 5, o + 37))}`;
    if (!listed.has(l)) { listed.add(l); all.push(l); }
  }
  const hot = order.slice(0, idle).filter((l) => listed.has(l));
  const warm = order.slice(idle, trained).filter((l) => listed.has(l));
  const hotSet = new Set([...hot, ...warm]);
  const cold = all.filter((l) => !hotSet.has(l));
  const pack = (list) => Buffer.concat(list.map((l) => Buffer.from(byLabel.get(l))));
  const coldPacks = [];
  for (let i = 0; i < cold.length; i += PACK_PIECES) coldPacks.push(pack(cold.slice(i, i + PACK_PIECES)));
  console.log(`x86-64 by name: ${all.length} distinct pieces; hot ${hot.length} (${Math.round(pack(hot).length / 1e5) / 10} MB), warm ${warm.length} (${Math.round(pack(warm).length / 1e5) / 10} MB), cold ${coldPacks.length} packs; manifest ${manifest.length} bytes`);
  return {
    manifest: Buffer.from(manifest),
    hotIndex: Buffer.concat(hot.map((l) => Buffer.from(l.slice(7), "hex"))),
    hotPack: pack(hot),
    warmIndex: Buffer.concat(warm.map((l) => Buffer.from(l.slice(7), "hex"))),
    warmPack: pack(warm),
    coldPacks,
    compiled,
  };
}

// The share of the middle ninth of the screen that differs from its bottom-right corner: a splash drawn there,
// where the console's cursor (top left) never reaches.
function drawnInMiddle(machine) {
  const mode = machine.displayMode();
  if (!mode) return 0;
  const [w, h, , line, first] = mode;
  const fb = new Uint32Array(machine.framebuffer().slice().buffer);
  const back = fb[(first + h - 1) * line + w - 1] & 0xffffff;
  let differ = 0, all = 0;
  for (let y = Math.floor(h / 3); y < (2 * h) / 3; y += 2) for (let x = Math.floor(w / 3); x < (2 * w) / 3; x += 2) {
    all++;
    if ((fb[(first + y) * line + x] & 0xffffff) !== back) differ++;
  }
  return differ / all;
}

/** The machine's screen as a PNG (RGB, 8 bits). */
export function screenPng(machine) {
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
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/**
 * The splash machine, after its snapshot: booted on to its login prompt, root logged in on the serial console, and
 * asked whether plymouthd ran the Hologram theme and quit for the console, as the page will see it. The screen at
 * the end is kept beside the splash's as <variant>-booted.png.
 */
async function splashBooted(machine, { until, enc, mark, out, variant }) {
  let from = mark();
  await until("the login prompt after the splash", from, (o) => /login: $/.test(o));
  await writeFile(at(`./dist/${variant}-booted.png`), screenPng(machine));
  from = mark();
  machine.feed_input(enc.encode("root\n"));
  await until("root's shell", from, (o) => /\n[^\n]*# $/.test(o));
  from = mark();
  machine.feed_input(enc.encode("cat /proc/cmdline; plymouth-set-default-theme; systemctl show -p Id -p ActiveState -p Result plymouth-start.service plymouth-quit-wait.service; journalctl -b -o cat -u plymouth-start.service | tail -3; echo splash-asked\n"));
  await until("plymouth's state", from, (o) => /splash-asked\r?\n[^]*# $/.test(o));
  const said = out().slice(from);
  console.log(`x86-64 splash: after the boot\n${said}`);
  if (!/\bsplash\b/.test(said) || !/^hologram\r?$/m.test(said) || !/Id=plymouth-start\.service\r?\nActiveState=(inactive|active)\r?\nResult=success/.test(said)) {
    throw new Error("plymouthd did not run the Hologram theme in this boot:\n" + said);
  }
}

export async function writeMachineRecord({ arch, module, wasm, packed, sha256: whole, bytes, prompt, named, mirror = null, display = null, boot = null }) {
  await mkdir(at("./dist/kappa"), { recursive: true });
  const put = async (content) => { const name = label(content); await writeFile(at(`./dist/kappa/${name.slice(7)}`), content); return name; };
  // What a page fetches whole before the machine runs is also published gzipped (`gz`: the label of each
  // gzipped, beside the label of its bytes): an IPFS gateway serves files as they are, and the emulator and the
  // hot pack shrink to a quarter. A page takes the gzipped one when it can, and checks both labels.
  const gz = async (content) => put(gzipSync(content, { level: 9 }));
  const record = { arch, emulator: { gz: { module: await gz(module), wasm: await gz(wasm) }, module: await put(module), wasm: await put(wasm) }, prompt, schema: "holospace/machine/2", snapshot: { bytes, ...(packed ? { packed: await put(packed) } : { named: true }), sha256: whole } };
  // The apk mirror the machine's network serves from (mirror-x64.mjs).
  if (mirror) record.mirror = mirror;
  // A machine with a screen: the page draws it on a canvas and hands it the keyboard and pointer.
  if (display) record.display = display;
  if (boot) record.boot = await put(Buffer.from(boot, "utf8"));
  if (named) {
    const cold = [];
    for (const p of named.coldPacks) cold.push(await put(p));
    // Compiled code: the module and its index, each gzipped (`module`, `index`: what is fetched), and
    // the labels of each unpacked (`wasm`, `indexRaw`: what they must be then).
    if (named.compiled) {
      record.compiled = {
        module: await put(gzipSync(named.compiled.wasm, { level: 9 })),
        wasm: label(named.compiled.wasm),
        index: await put(gzipSync(named.compiled.index, { level: 9 })),
        indexRaw: label(named.compiled.index),
      };
    }
    record.named = { manifest: await put(named.manifest), hot: { gz: await gz(named.hotPack), index: await put(named.hotIndex), pack: await put(named.hotPack) }, warm: { index: await put(named.warmIndex), pack: await put(named.warmPack) }, cold, piece: 4096, perPack: PACK_PIECES };
  }
  const canonical = (value) => (Array.isArray(value) ? `[${value.map(canonical).join(",")}]` : value !== null && typeof value === "object" ? `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}` : JSON.stringify(value));
  return put(Buffer.from(canonical(record), "utf8"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const pinning = process.argv.includes("--pin");
  const variant = process.argv.includes("--desktop") ? "x64desktop" : process.argv.includes("--debian-desktop") ? "debianDesktop" : process.argv.includes("--debian-splash") ? "debianSplash" : process.argv.includes("--debian") ? "debian" : "x64";
  const base = JSON.parse(await readFile(at("./base.json"), "utf8"));
  const part = await buildX64(base, { pinning, variant });
  if (pinning) {
    await writeFile(at("./base.json"), JSON.stringify(base, null, 2) + "\n");
    console.log("pinned in machine/base.json");
  }
  const manifest = JSON.parse(await readFile(at("./dist/machine.json"), "utf8").catch(() => "{}"));
  manifest[variant] = part;
  await writeFile(at("./dist/machine.json"), JSON.stringify(manifest, null, 2) + "\n");
}
