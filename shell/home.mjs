// index.html's script: the site's root boots like an operating system. The mark appears and stays (Plymouth's
// flicker-free handoff); behind the splash the page checks what this browser can do, and each check is a line of the
// boot log, which Esc shows (as Plymouth's details view does). When the checks are done the mark glides into the
// greeter, whose buttons open the agent-first home (agents.html) and the editor (space.html#new). Every log line is
// the result of a real check in this tab; none is decoration. A file, not inline: the page's policy runs no inline script.
//
// A link that names an app after # is carried as it is. One written for the kernel console, which the root once was
// ("#blake3:…" or "#sha256:…@https://…", console.html's openLink), still opens there; anything else that names
// something is space.html's to read, and it refuses what it does not know.
import { loadTheme, play } from "./plymouth.mjs";

const CONSOLE_LINK = /^#(blake3:[0-9a-f]{64}|sha256:[0-9a-f]{64}@https:\/\/[^\s@]{1,2000})$/;

/** Where the root sends a visit that names something, with its query and fragment unchanged; null boots the homepage. */
export function home({ search = "", hash = "" } = {}) {
  let name = hash;
  try { name = decodeURIComponent(hash); } catch { /* not a console link */ }
  if (hash === "" || hash === "#") return null;
  return `./${CONSOLE_LINK.test(name) ? "console.html" : "space.html"}${search}${hash}`;
}

/** Each dot of the mark: when it surfaces (by its distance from the centre) and when the sweep passes it (by height). */
export function markTiming(cx, cy) {
  return { d: `${(Math.hypot(cx, cy) / 104 * 0.9).toFixed(3)}s`, y: `${((cy + 104) / 208 * 0.9).toFixed(3)}s` };
}

/** A boot log line: the time since the page began, in the kernel's form, then systemd's status column. */
export function logLine(ms, status, text) {
  const t = `[${(ms / 1000).toFixed(6).padStart(12)}]`;
  const tag = { ok: "[  OK  ]", fail: "[FAILED]", info: "[ INFO ]" }[status] ?? "";
  return { t, tag, text };
}

const gb = (bytes) => `${(bytes / 1e9).toFixed(bytes >= 1e10 ? 0 : 1)} GB`;

/** The checks, in boot order. Each answers [status, text]; one that throws is a FAILED line. */
export const CHECKS = [
  async () => ["ok", `Detected ${navigator.hardwareConcurrency || 1} logical CPU${navigator.hardwareConcurrency === 1 ? "" : "s"}.`],
  async () => (navigator.deviceMemory ? ["ok", `Detected at least ${navigator.deviceMemory} GB of memory.`] : ["info", "This browser does not report its memory."]),
  async () => {
    const empty = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    if (!WebAssembly.validate(empty)) throw new Error("WebAssembly did not validate an empty module.");
    await WebAssembly.compile(empty);
    return ["ok", "Started WebAssembly engine."];
  },
  async () => {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("hologram")));
    return ["ok", `Started SHA-256 (Web Crypto): ${[...digest.slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("")}….`];
  },
  async () => ("Worker" in globalThis ? ["ok", "Found Web Workers."] : ["fail", "Web Workers are not available."]),
  async () => {
    const { quota = 0, usage = 0 } = (await navigator.storage?.estimate?.()) ?? {};
    if (!quota) return ["info", "This browser does not report its storage."];
    return ["ok", `Mounted storage: ${gb(quota - usage)} available.`];
  },
  async () => {
    if (!navigator.storage?.getDirectory) return ["fail", "No origin private file system."];
    await navigator.storage.getDirectory();
    return ["ok", "Mounted origin private file system."];
  },
  async () => (navigator.serviceWorker?.controller ? ["ok", "Started offline cache (service worker)."] : ["info", "Offline cache not installed on this device yet."]),
  async () => {
    const answer = await fetch("./kernels/kernel.json", { cache: "no-cache" });
    if (!answer.ok) throw new Error(`kernels/kernel.json answered ${answer.status}.`);
    const kernel = await answer.json();
    const more = (kernel.onDemand ?? []).map((k) => k.name);
    return ["ok", `Found Holospace kernel ${String(kernel.blake3).slice(0, 19)}… (${kernel.vectors} examples)${more.length ? `; ${more.length} on demand: ${more.join(", ")}` : ""}.`];
  },
  async () => ("gpu" in navigator ? ["ok", "Found WebGPU."] : ["info", "No WebGPU in this browser."]),
  async () => (navigator.onLine ? ["ok", "Reached target Network."] : ["info", "Offline."]),
];

function boot() {
  const body = document.body;
  const log = document.getElementById("log");
  const details = document.getElementById("details");
  const mark = document.getElementById("mark");
  const slot = document.getElementById("slot");
  const t0 = performance.timeOrigin ? 0 : performance.now();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let seen = false;
  try { seen = sessionStorage.getItem("holo.booted") === "1"; } catch { /* storage refused: boot in full */ }
  const quick = seen || reduced;
  if (quick) body.classList.add("quick");

  for (const dot of mark.querySelectorAll("circle")) {
    const { d, y } = markTiming(Number(dot.getAttribute("cx")), Number(dot.getAttribute("cy")));
    dot.style.setProperty("--d", d);
    dot.style.setProperty("--y2", y);
  }

  const write = (status, text, cls) => {
    const { t, tag } = logLine(performance.now() - t0, status, text);
    const line = document.createElement("span");
    const time = Object.assign(document.createElement("span"), { className: "t", textContent: `${t} ` });
    line.append(time);
    if (tag) line.append(Object.assign(document.createElement("span"), { className: status === "ok" ? "ok" : status === "fail" ? "fail" : "note", textContent: tag }), " ");
    line.append(Object.assign(document.createElement("span"), { className: cls ?? "", textContent: text }), "\n");
    log.append(line);
    if (!details.hidden) details.scrollTop = details.scrollHeight;
  };
  const brand = navigator.userAgentData?.brands?.find((b) => !/Not.?A.?Brand|Chromium/i.test(b.brand));
  write("", `Booting Hologram in ${brand ? `${brand.brand} ${brand.version}` : "this browser"} at ${location.host || "a local file"}.`);

  const toggle = (show = details.hidden) => {
    details.hidden = !show;
    if (show) details.scrollTop = details.scrollHeight;
  };
  addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); toggle(); } });
  document.getElementById("show-log").addEventListener("click", () => toggle(true));
  details.addEventListener("click", () => toggle(false));

  // The splash: a Plymouth theme (./plymouth/<name>/<name>.plymouth; ?theme=<name> picks another), its progress the
  // share of checks done. Without one, the vector mark draws its own entrance instead.
  const asked = new URLSearchParams(location.search).get("theme");
  const themeName = /^[a-z0-9_-]{1,64}$/.test(asked ?? "") ? asked : "hologram";
  let done = 0;
  const started = performance.now();
  const least = quick ? 450 : 2600;
  let skipAt = Infinity;
  addEventListener("pointerdown", () => { skipAt = performance.now(); }, { once: true });
  // What the splash shows: never ahead of the checks, and paced so the theme is seen (a click hurries it).
  const target = () => Math.min(done / CHECKS.length, (performance.now() - started) / (performance.now() > skipAt ? 1 : least));
  let shown = 0;
  const progress = () => shown;
  let player = null;
  const splash = (async () => {
    try {
      const theme = await loadTheme(new URL(`./plymouth/${themeName}/${themeName}.plymouth`, location.href));
      body.classList.add("player");
      player = play(theme, document.getElementById("screen"), { progress });
      const frames = theme.progress.length || theme.loop.length || theme.throbber.length;
      write("ok", `Started Plymouth boot splash: theme ${theme.name}, ${theme.module}, ${frames} frames of ${theme.progress[0]?.width ?? theme.loop[0]?.width ?? theme.throbber[0]?.width}px.`);
      return theme;
    } catch (error) {
      write("fail", `Plymouth boot splash: ${error?.message ?? error}`);
      return null;
    }
  })();

  const checks = (async () => {
    for (const check of CHECKS) {
      try { const [status, text] = await check(); write(status, text); }
      catch (error) { write("fail", String(error?.message ?? error)); }
      done += 1;
    }
  })();

  const place = () => {
    const box = slot.getBoundingClientRect();
    mark.style.setProperty("--x", `${box.left + box.width / 2 - innerWidth / 2}px`);
    mark.style.setProperty("--y", `${box.top + box.height / 2 - innerHeight / 2}px`);
    mark.style.setProperty("--size", `${box.width}px`);
  };
  const finished = new Promise((resolve) => {
    const step = () => {
      const goal = target();
      shown = goal >= 1 && shown > 0.97 ? 1 : shown + (goal - shown) * 0.14;
      if (shown >= 1 && done === CHECKS.length) return resolve();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  Promise.all([splash, checks, finished]).then(async ([theme]) => {
    write("ok", "Reached target Greeter.");
    log.append(Object.assign(document.createElement("span"), { className: "tip", textContent: "Esc or click to return." }));
    try { sessionStorage.setItem("holo.booted", "1"); } catch { /* the next visit boots in full again */ }
    // The theme's last frame is the whole mark, so the vector mark takes its place in the same frame, then glides.
    if (theme) body.classList.add("settled");
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    body.classList.remove("booting");
    player?.stop();
    requestAnimationFrame(() => {
      place();
      body.classList.add("up");
    });
    addEventListener("resize", place);
  });

  const clock = document.getElementById("clock");
  const format = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const tick = () => { clock.textContent = format.format(new Date()).replace(",", ""); };
  tick();
  setInterval(tick, 15_000);
  const net = document.getElementById("net");
  const online = () => { net.classList.toggle("on", navigator.onLine); net.title = navigator.onLine ? "Online" : "Offline"; };
  addEventListener("online", online);
  addEventListener("offline", online);
  online();
}

if (typeof location === "object" && typeof document === "object") {
  const to = home(location);
  if (to) location.replace(to);
  else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
}
