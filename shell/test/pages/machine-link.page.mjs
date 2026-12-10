// Two of a person's devices in one page: the holder shares a machine (machine-link.mjs), the viewer draws it with the
// same nativeDisplay the app uses. Between them is a real WebRTC data channel (DTLS, SCTP), the link (link.mjs) on it,
// and the net kernel built from the pinned kernels deciding serve and flow. The machine is a stand-in for the app's
// bridge that paints a desktop-like screen and pushes the 64-pixel tiles that changed, as hologram-hv does; there is
// no Linux in a browser, by design. What this shows is the path a phone's view takes: the size the viewer asks for,
// the frames a second it draws, the bytes the link carries, and touches going back.
import { kappa, ready } from "../../hash.mjs";
import { onDemandOf, openKernels } from "../../kernel.mjs";
import { link } from "../../link.mjs";
import { netKernel } from "../../net-kernel.mjs";
import { nativeDisplay } from "../../machine-native-display.mjs";
import { attachDisplay } from "../../machine-display.mjs";
import { remoteMachine } from "../../machine-link.mjs";
import { machineSharing } from "../../machine-share.mjs";

const $ = (id) => document.getElementById(id);
const said = (words) => { $("said").textContent = words; };
const fetchBytes = async (path) => new Uint8Array(await (await fetch(path)).arrayBuffer());

// --- the net kernel, as a page opens it -------------------------------------------------------------------------
await ready;
const pinned = await (await fetch("../../kernels/kernel.json")).json();
const kernels = await openKernels({ holoBytes: await fetchBytes(`../../${pinned.holo}`), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, (p) => fetchBytes(`../../${p}`)) });
const net = netKernel(kernels);
const admit = async (bytes, label) => (await kernels.admission.decide(`${kappa(bytes) === label ? "matches" : "differs"} blake3 import none`)) === "accept";

// --- two peers and a data channel between them --------------------------------------------------------------------
const wire = { bytes: 0 };
async function channels() {
  const [one, two] = [new RTCPeerConnection(), new RTCPeerConnection()];
  one.onicecandidate = (e) => e.candidate && two.addIceCandidate(e.candidate);
  two.onicecandidate = (e) => e.candidate && one.addIceCandidate(e.candidate);
  const [a, b] = [one.createDataChannel("link", { negotiated: true, id: 0 }), two.createDataChannel("link", { negotiated: true, id: 0 })];
  for (const c of [a, b]) c.binaryType = "arraybuffer";
  await one.setLocalDescription(await one.createOffer());
  await two.setRemoteDescription(one.localDescription);
  await two.setLocalDescription(await two.createAnswer());
  await one.setRemoteDescription(two.localDescription);
  await Promise.all([a, b].map((c) => new Promise((done) => (c.readyState === "open" ? done() : c.addEventListener("open", done, { once: true })))));
  return [a, b];
}
const pipeOf = (c) => ({
  send: (bytes) => { wire.bytes += bytes.length; c.send(bytes); },
  buffered: () => c.bufferedAmount,
  drained: (low) => new Promise((done) => {
    if (c.bufferedAmount <= low) return done();
    c.bufferedAmountLowThreshold = low;
    c.addEventListener("bufferedamountlow", () => done(), { once: true });
  }),
  close() {},
});
const [ca, cb] = await channels();
const ports = new Map();
const shared = async ({ port }) => ({ within: port === "machine.ubuntu" || port === "machine.ubuntu.input" ? "yes" : "no", privacy: "open", secret: "no", mode: "write" });
const viewerLink = link({ pipe: pipeOf(ca), first: true, party: "device", net, object: async () => null, admit });
// As device-sync.mjs gives a device's link its ports: each stream's handler is told which device opened it.
const viewerDevice = "phone";
const portsSeen = { get: (name) => { const h = ports.get(name); return h ? (duplex) => h(duplex, { device: viewerDevice }) : undefined; }, has: (name) => ports.has(name), get size() { return ports.size; } };
const holderLink = link({ pipe: pipeOf(cb), first: false, party: "device", net, object: async () => null, admit, shared, ports: portsSeen });
ca.onmessage = (e) => viewerLink.heard(new Uint8Array(e.data));
cb.onmessage = (e) => holderLink.heard(new Uint8Array(e.data));

// --- the holder's machine: a stand-in for the app's bridge ------------------------------------------------------
function standIn() {
  let W = 432, H = 960, listener = null, whole = true, n = 0, raw = 0;
  let canvas = new OffscreenCanvas(W, H), g = canvas.getContext("2d", { willReadFrequently: true });
  let before = null;
  const pointer = { x: 0.5, y: 0.5 };
  const lines = [];
  const paint = (t) => {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#14233a"); grad.addColorStop(1, "#05070b");
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // status bar with a clock, as Plasma Mobile's top panel
    g.fillStyle = "#000"; g.fillRect(0, 0, W, 28);
    g.fillStyle = "#e8e8ea"; g.font = "14px system-ui"; g.fillText(new Date().toLocaleTimeString(), 12, 19);
    // a terminal whose text scrolls
    if (n % 3 === 0) lines.push(`${String(n).padStart(6, "0")} blake3:${Math.random().toString(16).slice(2, 12)} ok`);
    if (lines.length > 30) lines.shift();
    const tx = 16, ty = 60, tw = W - 32, th = Math.min(420, H * 0.45);
    g.fillStyle = "#101114"; g.fillRect(tx, ty, tw, th);
    g.fillStyle = "#24262b"; g.fillRect(tx, ty, tw, 26);
    g.fillStyle = "#cfd2d8"; g.font = "13px system-ui"; g.fillText("Konsole", tx + 10, ty + 17);
    g.fillStyle = "#7ee787"; g.font = "12px ui-monospace, monospace";
    lines.slice(-Math.floor((th - 36) / 15)).forEach((l, i) => g.fillText(l, tx + 10, ty + 44 + i * 15));
    // a card that slides round a loop
    const cx = W / 2 + Math.cos(t / 900) * W * 0.25 - 80, cy = ty + th + 40 + (Math.sin(t / 900) + 1) * (H - ty - th - 220) / 2;
    g.fillStyle = "#2b3a55"; g.fillRect(cx, cy, 160, 110);
    g.fillStyle = "#e8e8ea"; g.font = "13px system-ui"; g.fillText("Moving window", cx + 12, cy + 24);
    // where the viewer last touched
    g.fillStyle = "#ffcc33"; g.beginPath(); g.arc(pointer.x * W, pointer.y * H, 10, 0, Math.PI * 2); g.fill();
  };
  // The changed 64-pixel tiles of this frame as a look (machine.rs's layout: B, G, R, unused).
  const lookOf = () => {
    const rgba = g.getImageData(0, 0, W, H).data, now = new Uint32Array(rgba.buffer);
    const rects = [];
    for (let y = 0; y < H; y += 64) for (let x = 0; x < W; x += 64) {
      const w = Math.min(64, W - x), h = Math.min(64, H - y);
      let changed = whole || !before;
      for (let r = 0; !changed && r < h; r++) { const at = (y + r) * W + x; for (let c = 0; c < w; c++) if (now[at + c] !== before[at + c]) { changed = true; break; } }
      if (changed) rects.push({ x, y, w, h });
    }
    before = now.slice();
    whole = false;
    const pixels = rects.reduce((s, r) => s + r.w * r.h * 4, 0);
    const buffer = new ArrayBuffer(52 + rects.length * 16 + pixels), view = new DataView(buffer), out = new Uint8Array(buffer);
    [W, H, 2, rects.length, 0, 0, 0, 0, 0].forEach((v, i) => view.setUint32(i * 4, v, true));
    view.setBigUint64(36, BigInt(n), true);
    let at = 52 + rects.length * 16;
    rects.forEach((r, i) => {
      [r.x, r.y, r.w, r.h].forEach((v, j) => view.setUint32(52 + i * 16 + j * 4, v, true));
      for (let row = 0; row < r.h; row++) for (let c = 0; c < r.w; c++) {
        const s = ((r.y + row) * W + r.x + c) * 4;
        out[at++] = rgba[s + 2]; out[at++] = rgba[s + 1]; out[at++] = rgba[s]; out[at++] = 0;
      }
    });
    raw += buffer.byteLength;
    return buffer;
  };
  // Paced by ?hz= (default 120), not by this page's refresh, as the guest's compositor is paced by its own.
  const hz = Number(new URLSearchParams(location.search).get("hz")) || 120;
  let due = performance.now();
  // ?bench=<tiles>: no painting; prebuilt looks of that many changed 64-pixel tiles, half flat like text on a
  // plain background and half noise like video, handed over as fast as the link takes them. What this measures is
  // the path alone: packing, WebRTC, the link's BLAKE3 check of every frame, unpacking, reading the look.
  const bench = Number(new URLSearchParams(location.search).get("bench")) || 0;
  const prebuilt = bench ? Array.from({ length: 8 }, (_, k) => {
    const buffer = new ArrayBuffer(52 + bench * 16 + bench * 64 * 64 * 4), view = new DataView(buffer), out = new Uint8Array(buffer);
    [W, H, 2, bench, 0, 0, 0, 0, 0].forEach((v, i) => view.setUint32(i * 4, v, true));
    for (let i = 0; i < bench; i++) {
      [(i * 64) % (W - 64), Math.floor((i * 64) / (W - 64)) * 64 % (H - 64), 64, 64].forEach((v, j) => view.setUint32(52 + i * 16 + j * 4, v, true));
      const px = out.subarray(52 + bench * 16 + i * 16384, 52 + bench * 16 + (i + 1) * 16384);
      if (i % 2) for (let o = 0; o < px.length; o += 65536) crypto.getRandomValues(px.subarray(o, Math.min(px.length, o + 65536))); else px.fill(20 + k);
    }
    return buffer;
  }) : null;
  const loop = () => {
    const t = performance.now();
    if (prebuilt) { n++; if (listener) { raw += prebuilt[n % 8].byteLength; listener(prebuilt[n % 8].slice(0)); } setTimeout(loop, 0); return; }
    n++; paint(t); if (listener) listener(lookOf());
    due = Math.max(due + 1000 / hz, performance.now());
    setTimeout(loop, Math.max(0, due - performance.now()));
  };
  setTimeout(loop, 0);
  return {
    scenes: 0,
    get size() { return [W, H]; },
    get raw() { return raw; },
    async watch(_args, fn) { listener = fn; whole = true; return () => { if (listener === fn) listener = null; }; },
    async look() { whole = true; return lookOf(); },
    async input({ events }) { for (const e of events) if (e.kind === "move") { pointer.x = e.x / 32767; pointer.y = e.y / 32767; } },
    async screen({ width, height }) { [W, H] = [width, height]; canvas = new OffscreenCanvas(W, H); g = canvas.getContext("2d", { willReadFrequently: true }); before = null; whole = true; },
  };
}
const machine = standIn();
// The computer's own switches (machine-share.mjs), as its Your devices panel presses them: shared, and control for
// this phone off until the switch at the top (standing in for the press on the computer) is turned on.
const memory = new Map();
const sharing = machineSharing({ ports, machine, id: "ubuntu", keep: { get: (k) => memory.get(k) ?? null, set: (k, v) => memory.set(k, v) } });
sharing.share(true);
$("control").checked = false;
$("control").addEventListener("change", () => { sharing.control(viewerDevice, $("control").checked); paintBar(); });
const paintBar = () => { $("mode").textContent = sharing.state().control.includes(viewerDevice) ? "Seeing and controlling" : "Seeing only: touches stay here"; };
paintBar();

// --- the viewer: the phone's side ---------------------------------------------------------------------------------
const remote = await remoteMachine(viewerLink, "ubuntu");
const screen = $("screen");
const ratio = () => globalThis.devicePixelRatio || 1;
const sizeAsked = () => { const box = $("view").getBoundingClientRect(); return [Math.floor(box.width * ratio() / 8) * 8, Math.floor(box.height * ratio() / 8) * 8]; };
let asked = sizeAsked();
await remote.screen({ width: asked[0], height: asked[1] });
addEventListener("resize", () => { const now = sizeAsked(); if (now[0] !== asked[0] || now[1] !== asked[1]) { asked = now; remote.screen({ width: now[0], height: now[1] }); } });
// Drawn and touched exactly as the app's own page does it: attachDisplay (WebGL where there is one, else 2D), its
// pointer and keys sent back as the tablet's and keyboard's events.
const stats = { frames: 0, tiles: 0, pushed: 0, since: performance.now(), wire0: 0, raw0: 0 };
const counted = remote.watch.bind(remote);
remote.watch = (args, fn) => counted(args, (bytes) => { stats.pushed++; fn(bytes); });
const display = nativeDisplay(remote, "ubuntu");
const attached = attachDisplay(screen, display, { onFrame: (f) => { stats.frames++; stats.tiles += f?.tiles?.length ?? 0; } });
globalThis.machineLink = { machine, remote, display, attached, sharing };

const row = (name, value) => { const d = document.createElement("div"); d.append(Object.assign(document.createElement("span"), { textContent: name }), Object.assign(document.createElement("span"), { textContent: value })); return d; };
setInterval(() => {
  const s = (performance.now() - stats.since) / 1000, carried = wire.bytes - stats.wire0, raw = machine.raw - stats.raw0;
  globalThis.linkStats = { screen: machine.size.join("x"), fps: +(stats.frames / s).toFixed(1), pushedFps: +(stats.pushed / s).toFixed(1), tilesPerFrame: +(stats.tiles / Math.max(1, stats.frames)).toFixed(1), wireMBs: +(carried / s / 1e6).toFixed(2), rawMBs: +(raw / s / 1e6).toFixed(2), packedTo: raw ? +(carried / raw).toFixed(2) : null, linkFrames: viewerLink.stats.frames, refused: remote.refused.code || "" };
  const st = globalThis.linkStats;
  $("stats").replaceChildren(row("Screen asked", st.screen), row("Frames drawn a second", st.fps), row("Frames carried a second", st.pushedFps), row("Tiles a frame", st.tilesPerFrame), row("On the link, MB/s", st.wireMBs), row("Unpacked, MB/s", st.rawMBs), row("Packed to", st.packedTo ?? "-"), Object.assign(document.createElement("p"), { id: "said", textContent: `WebRTC data channel, every frame BLAKE3-checked by the link; serve and flow decided by the net kernel.${st.refused ? ` Refused: ${st.refused}` : ""}` }));
  Object.assign(stats, { frames: 0, tiles: 0, pushed: 0, since: performance.now(), wire0: wire.bytes, raw0: machine.raw });
}, 1000);
said("Linked.");
