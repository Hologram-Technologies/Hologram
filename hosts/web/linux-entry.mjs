// The front door's way straight into Linux, inside the Hologram app: someone who comes in (logged in, or a guest) sees
// the machine's own screen over the whole page, at the display's own pixels, with no step between. The machine is the
// app's (window.hologramMachine, hologram-hv on the computer's own hypervisor); nothing here runs Linux in the page.
//
//   in the app, the machine starts   its screen fills the page under the top bar; keys and pointer are its own
//   in the app, the machine refuses  one sentence saying why, with "Try again" and "Use Hologram's desktop"
//   in a browser                     nothing here: front-app.mjs hands over to the app
//
// Leaving (log out) puts the machine to sleep, kept by its name, so the next coming in wakes it where it was.
import { attachDisplay } from "./machine-display.mjs";
import { startNativeMachine } from "./machine-native-display.mjs";
import { forgetFrames, frameCache, keepFrame, keptFrame, paintFrame, snapshotOf } from "./linux-last-frame.mjs";

/** The machine the front door opens: one per person's app, by this name. */
export const MACHINE = "desktop";
const LATER = "holo.linux-later"; // this tab chose Hologram's own desktop
const IMAGE = "holo.linux-image"; // the image this person chose, kept on this device
// Whether this person lets Ubuntu reach its update sites: "yes", or anything else for no. A tap kept on this device,
// not the signed yes in the machine's record that HCI-113 and SPC-08 require, which is to replace it.
const UPDATES = "holo.linux-ubuntu-updates";
const IMAGE_AUTO = "holo.linux-image-auto"; // the image decided for this device when the person chose none

/**
 * The Linux images a person can choose, Alpine first and the one used when nothing is chosen. Each is its own machine
 * (`id`), so one's sleep is never woken as the other; `manifest` is the release's record of its published image,
 * `allow` the names its guest may reach, `scale` whether the image draws larger on a dense display by its own
 * `holo-scale` (Ubuntu's Plasma; KWin does the scaling), and `sized` whether its processors and memory are the fleet
 * kernel's choice for this device (Alpine keeps the engine's own size, as its sleeping machines have).
 */
export const IMAGES = Object.freeze({
  alpine: Object.freeze({ id: MACHINE, name: "Alpine", manifest: "./machine/native-base.json", allow: Object.freeze([]), scale: false, sized: false }),
  ubuntu: Object.freeze({
    id: "ubuntu", name: "Ubuntu", manifest: "./machine/ubuntu-base.json", scale: true, sized: true,
    // What apt and snap need, each host by name (shell/machine/ubuntu, measured in its workflow).
    allow: Object.freeze(["archive.ubuntu.com", "security.ubuntu.com", "api.snapcraft.io", "dashboard.snapcraft.io", "login.ubuntu.com", "snapcraftcontent.com"]),
  }),
});

const HERE = "What Linux had saved on its disk is here. The shared folder is as it was at the last sleep. Programs that were open have closed.";
/** What a person is told when Linux was started from its disk though it had slept: by the engine's words, or a number. */
export const FROM_DISK = Object.freeze({
  "disk changed": "Linux was started fresh. Files already on its disk are here. Programs that were open have closed, and files Linux had not finished writing are lost.",
  "last sleep lost": "Linux was started without its last sleep, which could not be read. The files on its disk are here. Files in the shared folder from that sleep cannot be opened now.",
  "sleep incomplete": "Linux was started without its last sleep. Files on its disk and in the shared folder are here. Programs that were open have closed.",
  20: `Linux was started from its disk, because its last sleep was made by another version of Hologram. ${HERE}`,
  21: `Linux was started from its disk, because this computer was restarted after its last sleep. ${HERE}`,
  22: `Linux was started from its disk, because Hologram could not tell whether this computer was restarted after its last sleep. ${HERE}`,
});
/** The refusals by number (hologram-hv's `hvSay`), each with what is added only when "Start without it" is offered. */
export const REFUSED = Object.freeze([
  ["Linux could not start on this computer. If it happens again, restart Hologram."],
  ["This window may not use the Linux machine."],
  ["Linux is still starting or going to sleep. Try again in a moment."],
  [], // the app's own words: each system's setting has its own name
  ["Your Linux files could not be opened. Nothing was changed."],
  ["Hologram could not write to its folder on this computer. Check that there is free space."],
  ["The Linux that was downloaded is not the one this version of Hologram names, so it was not used."],
  ["This Linux runs without Hologram's helper, so this is not available here."],
  ["Linux was not started, because files it had saved on its disk are missing. Trying again will not bring them back. You can make another Linux; nothing of this one is deleted."],
  ["The last save of Linux's disk is damaged or was removed, so it was not started. Nothing was changed."],
  ["Linux could not save its last changes. Free some space on this computer."],
  ["This Linux was made from another version, so it was not opened. Nothing was changed, and your files are still stored on this computer."],
  ["Linux's last sleep cannot be read, so it was not started. Nothing was changed.", "If you start without it, the files on Linux's disk are used. Open programs are lost, and files in the shared folder from that sleep cannot be opened now. What is left of that sleep is kept."],
  ["A part of Linux's last sleep is missing, so it was not started. Nothing was changed.", "If you start without it, your files on its disk and in the shared folder are used. Open programs are lost. The old sleep is kept."],
  ["Linux stopped, because a part of its last sleep is missing.", "If you start without it, your files on its disk and in the shared folder are used. Open programs are lost, and so are files Linux had not finished writing. The old sleep is kept."],
  ["Linux's last sleep cannot be read right now, so it was not started. Nothing was changed."],
  ["Linux's last sleep still cannot be read.", "You can try again, or start without it. Open programs are then lost, and files in the shared folder may be. The sleep is kept."],
  ["This Linux went to sleep with another version of Hologram, so it was not woken."],
  ["Linux could not be downloaded. Check the connection."],
  ["This Linux was last used with a newer Hologram, so it was not started. Nothing was changed. Update Hologram to open it."],
]);

/** The image for what was kept: the one named, when it is one of IMAGES; otherwise Alpine. */
export function imageOf(chosen) {
  return typeof chosen === "string" && Object.hasOwn(IMAGES, chosen) ? chosen : "alpine";
}

/** The free storage, in GB, a device needs before Ubuntu is chosen for it: its disk as published, room to grow, and a sleep. */
export const UBUNTU_ROOM_GIB = 16;
/** The processors the published Ubuntu image runs on, as an app may name them. */
const UBUNTU_ARCH = Object.freeze(["x86_64", "x64", "amd64"]);

/**
 * The image a device starts when its person has chosen none: a name of IMAGES. First match wins:
 *   chosen   the person's own choice, always;
 *   held     a machine this device has had (the ids the app lists, whether or not one is asleep now): its image,
 *            Alpine's first, so a person who ran one stays on it and is never moved to one nobody asked for;
 *   size     the fleet kernel's `size` word's answer for this device ({ name }), and storageFreeGiB its free storage:
 *            Ubuntu when the size is medium or large, at least UBUNTU_ROOM_GIB are free and the processor is
 *            x86-64 (`arch`: the Ubuntu image is published for that one only); otherwise Alpine.
 * A fact that was not read counts on the small side: an unknown size, free storage or processor gives Alpine.
 */
export function imageFor({ chosen, held, size, storageFreeGiB, arch } = {}) {
  if (typeof chosen === "string" && Object.hasOwn(IMAGES, chosen)) return chosen;
  const ids = Array.isArray(held) ? held : [];
  for (const name of Object.keys(IMAGES)) if (ids.includes(IMAGES[name].id)) return name;
  const roomy = size?.name === "medium" || size?.name === "large";
  return roomy && UBUNTU_ARCH.includes(arch) && Number.isFinite(storageFreeGiB) && storageFreeGiB >= UBUNTU_ROOM_GIB ? "ubuntu" : "alpine";
}

/**
 * The ids of the machines the app's list names, or undefined when it names none readably. The app answers
 * { backend, available, engine, why, machines } with `machines` an object keyed by machine id (machine.rs, machine_list);
 * an array of ids or of { id } is read too.
 */
export function machinesHeld(listed) {
  const of = (list) => list.map((m) => (typeof m === "string" ? m : m?.id)).filter((id) => typeof id === "string");
  if (Array.isArray(listed)) return of(listed);
  const machines = listed?.machines;
  if (Array.isArray(machines)) return of(machines);
  return machines && typeof machines === "object" ? Object.keys(machines) : undefined;
}

/**
 * The image for this device, decided once and kept (`store` is localStorage's shape): the person's choice when there
 * is one, else what was decided before, else imageFor's answer from the app's facts, kept so it never changes by
 * itself afterwards. `bridge.list()` names the machines held and `bridge.device()` the device; `sizeOf(bridge)` is
 * sizeHere. Anything that cannot be read is left unread, which gives Alpine; that answer is not kept, so a later
 * start with the facts present decides properly.
 */
export async function imageHere(bridge, sizeOf, store) {
  const read = (key) => { try { const v = store?.getItem(key); return typeof v === "string" && Object.hasOwn(IMAGES, v) ? v : null; } catch { return null; } };
  const before = read(IMAGE) ?? read(IMAGE_AUTO);
  if (before) return before;
  const quiet = async (ask) => { try { return await ask(); } catch { return undefined; } };
  const [listed, device, size] = await Promise.all([quiet(() => bridge?.list?.()), quiet(() => bridge?.device?.()), quiet(() => sizeOf?.(bridge))]);
  const held = machinesHeld(listed);
  // The machines held could not be read: nothing is decided, since one may be sleeping here.
  if (held === undefined) return "alpine";
  const told = device && typeof device === "object";
  const name = imageFor({ held, size: told ? size : undefined, storageFreeGiB: told ? device.storageFreeGiB : undefined, arch: told ? device.arch : undefined });
  if (name !== "alpine" || held.length > 0 || (told && Number.isFinite(device.storageFreeGiB) && typeof device.arch === "string" && size?.name)) { try { store?.setItem(IMAGE_AUTO, name); } catch { /* decided again next time */ } }
  return name;
}

/** How much larger an image that scales draws for a display of `ratio` device pixels each: quarters, from 1 to 3. */
export function scaleFor(ratio) {
  const r = Number(ratio);
  return Number.isFinite(r) ? Math.min(3, Math.max(1, Math.round(r * 4) / 4)) : 1;
}

/**
 * The door's rule: the one thing the front page shows, from five facts. It is the LexLean model `door` written out
 * (proved for every input; test/door-table.json is the model's own table, and the test holds this to all 32 rows):
 *   who     someone is in (signed in or guest)
 *   later   this tab chose Hologram's own desktop
 *   bridge  the app's machine bridge is here (the page is inside the app)
 *   peer    another device of the same Prism ID offers its machine   (never true yet: not built)
 *   wasm    Linux compiled to WebAssembly can start in this tab      (never true yet: not built)
 * First match wins: nobody in, welcome; later, web; bridge, here; peer, mine; wasm, tab; otherwise web. A fact counts
 * only when it is exactly true, so an unknown value never opens a source.
 */
export function doorPlan({ who, later, bridge, peer, wasm } = {}) {
  if (who !== true) return "welcome";
  if (later === true) return "web";
  if (bridge === true) return "here";
  if (peer === true) return "mine";
  if (wasm === true) return "tab";
  return "web";
}

/** What the front door does for someone who is in: `bridge` is the app's machine bridge (absent in a browser). */
export function entryPlan({ bridge, later }) {
  return doorPlan({ who: true, later: Boolean(later), bridge: Boolean(bridge) }) === "here" ? "linux" : "nothing";
}

/**
 * The screen asked of the machine for a box of `width` by `height` CSS pixels at `ratio` device pixels each: every
 * device pixel the box has, rounded down to a multiple of 8 each way (hologram-hv's screen does not come up at a size
 * that is not), and never under 320 by 200.
 */
export function screenSize(width, height, ratio = 1) {
  const whole = (n, least) => Math.max(least, Math.floor((Number(n) || 0) * ratio / 8) * 8);
  return [whole(width, 320), whole(height, 200)];
}

/**
 * What this device has, for the size word: the app's own answer when its bridge gives one, else what the page can
 * see. A page sees at most 8 GB of memory whatever the device has, so without the app's answer the size is small.
 */
export async function deviceHere(bridge, nav = globalThis.navigator) {
  try { const told = await bridge?.device?.(); if (told && typeof told === "object") return told; } catch { /* the page's view */ }
  return { memoryGiB: nav?.deviceMemory, processors: nav?.hardwareConcurrency };
}

/**
 * The size of a desktop machine on this device, { name, processors, memoryMiB }: the fleet kernel's `size` word
 * (fleet.mjs, proved), asked with use "desktop", which never answers under 2 processors and 2048 MiB.
 */
export async function sizeHere(bridge = globalThis.hologramMachine) {
  const [{ openPinnedKernels }, { fleetKernel, sizeFor }] = await Promise.all([import("./api.mjs"), import("./fleet.mjs")]);
  return sizeFor(fleetKernel(await openPinnedKernels()), await deviceHere(bridge), "desktop");
}

/**
 * The size a machine is started with, { processors, memoryMiB }: `ask`'s answer, asked at every start, so a machine
 * follows the device as it is now and the word as it is now. Nothing is kept here: a start that wakes a sleep takes the
 * sleep's own processors and memory whatever is asked (hologram-hv's wake reads them from the sleep), so the answer
 * only ever sizes a cold start. Null when the word cannot be asked or answers nothing usable: the engine's own size is
 * used then.
 */
export async function sizeAsked(ask) {
  let size = null;
  try { size = await ask(); } catch { return null; }
  const whole = Number.isSafeInteger(size?.processors) && Number.isSafeInteger(size?.memoryMiB) && size.processors > 0 && size.memoryMiB > 0;
  return whole ? { processors: size.processors, memoryMiB: size.memoryMiB } : null;
}

/** The steps (`hvSayStep`) that offer another try, and those that offer a start without the sleep. */
const AGAIN = Object.freeze([1, 2]), WITHOUT = Object.freeze([2, 4]);
/** The plain words for a refusal: by its number where the app gives one (`said`), else by its name. */
export function refusalWords(error) {
  const code = error?.code ?? "";
  if (error?.said) {
    const [number, step] = error.said, [words, without] = REFUSED[number] ?? REFUSED[0];
    return [words ?? error.message, WITHOUT.includes(step) ? without : null, `(Code: ${code})`].filter(Boolean).join(" ");
  }
  if (code === "machine.grant") return "This window may not use the Linux machine.";
  if (code === "machine.busy") return "Linux is still starting or going to sleep. Try again in a moment.";
  const why = typeof error === "string" ? error : error?.message ?? error?.reason ?? "";
  return why ? `Linux could not start on this computer: ${why}` : "Linux could not start on this computer.";
}

/** One plain sentence for a machine that runs while its screen cannot be read here. */
export function screenWords(error) {
  const why = typeof error === "string" ? error : error?.message ?? "";
  return why ? `Linux started, but its screen could not be shown: ${why}` : "Linux started, but its screen could not be shown.";
}

/** The image the machine is made from, as the release names it (`file`, Alpine's when none is given), or null when it names none. */
export async function manifestHere(get = fetch, file = IMAGES.alpine.manifest) {
  try {
    const answer = await get(new URL(file, import.meta.url));
    return answer.ok ? await answer.json() : null;
  } catch { return null; }
}

/** What is said while the app gets the image, the first time only: `progress` is the app's { stage, done, total }. */
export function progressWords({ stage, done = 0, total = 0 } = {}) {
  if (stage === "import") return "Getting Linux ready. This happens once.";
  if (stage !== "boot" && stage !== "disk") return "Starting Linux";
  const mb = (n) => Math.round(n / 1e6);
  return total > 0 ? `Getting Linux, this once: ${mb(done)} of ${mb(total)} MB` : "Getting Linux, this once";
}

/** Said over a machine's last screen while it wakes: the picture is not the machine yet. */
export const STILL_WORDS = "Waking Linux. This is how you left it; it will answer in a moment.";
/** Drop every machine's kept last screen on this device: the person signed out. */
export const forgetLastFrames = () => forgetFrames(Object.values(IMAGES).map((image) => image.id), (() => { try { return localStorage; } catch { return null; } })(), frameCache());
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const kept = (key) => { try { return sessionStorage.getItem(key) === "1"; } catch { return false; } };
const keep = (key) => { try { sessionStorage.setItem(key, "1"); } catch { /* a browser that keeps nothing */ } };
const updates = () => { try { return localStorage.getItem(UPDATES) === "yes"; } catch { return false; } };
const keepUpdates = (yes) => { try { localStorage.setItem(UPDATES, yes ? "yes" : "no"); } catch { /* counts for this start only */ } };
const sizes = () => { try { return localStorage; } catch { return null; } };
const chosen = () => { try { const own = localStorage.getItem(IMAGE); return typeof own === "string" && Object.hasOwn(IMAGES, own) ? own : null; } catch { return null; } };

/**
 * Start the entry in `layer` (an empty element over the page, under the top bar). Gives { state, can, enter(), leave() }.
 * state.phase: idle | waking | linux | refused; state.image: the image in use (a name of IMAGES). `start` and `attach`
 * are the machine's and the display's (given for tests). `size`, when given (sizeHere), answers { processors, memoryMiB } for
 * the first start of an image that is `sized`; the answer is kept and used for that machine from then on.
 * `splash`, when given, draws over the wait: splash(box, words, progress) is called each time the wait's sentence or its
 * numbers change, with box the wait's `div.linux-note` (the same element through one wait, its sentence in a <p>),
 * words the sentence and progress 0..1, or null when it is not known. It may return a function, called once when the
 * wait ends (the screen is shown, a refusal is said, or the person leaves); the last one returned is the one called.
 * A splash that throws changes nothing: the plain sentence stays.
 * `image` null (no choice kept) has the image decided from the device at the first start (imageHere); `onImage`, when
 * given, is told the image then, so a menu can mark it.
 * `onState`, when given, is told each phase as it begins, with the reason when it is a refusal. When the page goes
 * away its watch of the screen is ended and the machine left running.
 */
export function startLinuxEntry({ layer, bridge = globalThis.hologramMachine, manifest = manifestHere, start = startNativeMachine, attach = attachDisplay, size: sizeOf = null, image: first = chosen(), splash = null, onImage = null, onState = null, frames = frameCache(), paint = paintFrame }) {
  // `first` null means the person chose none: the image is decided from the device at the first start (imageHere).
  const state = { phase: "idle", reason: "", image: imageOf(first) };
  // Every change of phase goes through here, so a page that holds this entry (`onState`) hears each one as it happens.
  const phase = (next) => { state.phase = next; try { onState?.(next, state.reason); } catch { /* the holder's own concern */ } };
  let decided = first !== null && first !== undefined;
  let machine = null, view = null, resizing = 0;
  const ratio = () => globalThis.devicePixelRatio || 1;
  // An image that scales (Ubuntu) is given every device pixel and told the ratio, so it is sharp at its own size. One
  // that does not (Alpine: nothing in its desktop scales) is given CSS pixels and drawn larger by the ratio: softer,
  // but never half-size and unreadable on a dense display.
  const density = () => (IMAGES[state.image]?.scale ? ratio() : 1);
  const size = () => { const box = layer.getBoundingClientRect(); return screenSize(box.width, box.height, density()); };
  // The canvas shows the machine's whole screen, never cut: one device pixel for each of its pixels when it fits,
  // drawn smaller (its shape kept) while it is larger than the view, as when the view has just narrowed and the
  // machine has not yet taken its new size. The screen's size is the one its frames give (the display's `screen`),
  // never the canvas's own, which a drawer may set from its box; before the first frame, the size asked. It sits on
  // whole device pixels too: half a pixel off and every edge is smeared over two.
  let asked = [0, 0];
  const fit = (canvas) => {
    const box = layer.getBoundingClientRect(), r = ratio();
    const shown = view?.screen, width = shown?.width || asked[0], height = shown?.height || asked[1];
    if (!width || !height) return;
    const scale = Math.min(r / density(), (box.width * r) / width, (box.height * r) / height);
    const wide = Math.max(1, Math.floor(width * scale)), high = Math.max(1, Math.floor(height * scale));
    const edge = (room, used) => `${Math.max(0, Math.floor((room * r - used) / 2)) / r}px`;
    Object.assign(canvas.style, { width: `${wide / r}px`, height: `${high / r}px`, marginLeft: edge(box.width, wide), marginTop: edge(box.height, high) });
  };
  const shownCanvas = () => view?.canvas ?? layer.querySelector("canvas");
  // The view's own size is watched, not only the window's: the frame's panel narrows and widens (the chat shown or
  // hidden, the tab made whole) with no window resize at all. A screen that changes size is fitted again.
  let watchers = [];
  const watch = () => {
    unwatch();
    addEventListener("resize", resize);
    if (typeof ResizeObserver === "function") { const o = new ResizeObserver(() => resize()); o.observe(layer); watchers.push(() => o.disconnect()); }
    if (typeof view?.onScreen === "function") watchers.push(view.onScreen(() => resize()));
    // The window moved to a display of another density (or the page was zoomed): the scale and the size follow.
    const dense = () => {
      const media = globalThis.matchMedia?.(`(resolution: ${ratio()}dppx)`);
      if (!media?.addEventListener) return;
      const changed = () => { media.removeEventListener("change", changed); rescale(); resize(); dense(); };
      media.addEventListener("change", changed);
      watchers.push(() => media.removeEventListener("change", changed));
    };
    dense();
  };
  const unwatch = () => { removeEventListener("resize", resize); for (const stop of watchers) stop(); watchers = []; };
  let waitBox = null, waitEnd = null, still = null;
  const waitOver = () => { const end = waitEnd; waitBox = null; waitEnd = null; still = null; if (end) { try { end(); } catch { /* the splash's own */ } } };
  const listed = async () => { try { return await bridge?.list?.(); } catch { return null; } };
  // The machine's last screen as it slept, shown under the wait's words while it wakes (linux-last-frame.mjs): a
  // picture, so it takes no input and the words over it say the machine is waking. None kept, the plain wait.
  const showStill = async (id, size) => {
    const kept = await keptFrame({ id, snapshot: snapshotOf(await listed(), id), store: sizes(), cache: frames }).catch(() => null);
    if (!kept || state.phase !== "waking") return false;
    const canvas = el("canvas", { className: "linux-still", width: kept.width, height: kept.height });
    canvas.setAttribute("aria-hidden", "true");
    try { await paint(canvas, kept.bytes); } catch { return false; }
    if (state.phase !== "waking") return false;
    asked = size; fit(canvas);
    waitOver(); // a splash begun for the plain wait is ended: the picture takes its place
    still = canvas;
    return true;
  };
  // Kept after the sleep, for the sleep it made. A sleep that failed answers nothing and leaves the record's older
  // sleep in place while the machine may still run: the picture is kept only when this sleep answered its own κ and
  // the app's record names that same one; otherwise nothing is kept and what was kept before is dropped.
  let keeping = Promise.resolve();
  const keepStill = async (id, asleep, slept) => {
    const look = asleep?.frame?.();
    const own = typeof slept?.snapshot === "string" && slept.snapshot ? slept.snapshot : null;
    const snapshot = look && own && snapshotOf(await listed(), id) === own ? own : null;
    await keepFrame({ id, look, snapshot, store: sizes(), cache: frames });
  };
  const hide = () => { waitOver(); layer.hidden = true; layer.replaceChildren(); };
  // The picture is fitted at once; the machine is asked for the view's size when the view has stopped changing, unless
  // that size was asked last and the machine has it (one that woke at the size it slept with is asked again).
  let askedSize = "";
  const rescale = () => { if (IMAGES[state.image]?.scale && typeof machine?.run === "function") Promise.resolve(machine.run(`holo-scale ${scaleFor(ratio())}`)).catch(() => {}); };
  const resize = () => {
    const canvas = shownCanvas();
    if (canvas && state.phase === "linux") fit(canvas);
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      if (state.phase !== "linux") return;
      const [width, height] = size(), said = `${width}x${height}`;
      const shown = view?.screen, has = shown ? `${shown.width}x${shown.height}` : said;
      if (said === askedSize && has === said) return;
      askedSize = said;
      bridge.screen({ id: IMAGES[state.image].id, width, height }).catch(() => {});
    }, 150);
  };
  const note = (words, ...rest) => {
    const box = el("div", { className: "linux-note" });
    box.append(el("p", { textContent: words }), ...rest);
    waitOver();
    layer.replaceChildren(box);
  };
  // The wait's sentence, in one box for the whole wait, so what a splash draws there is not thrown away at each number.
  const waiting = (words, progress = null) => {
    if (!waitBox) { waitBox = el("div", { className: "linux-note" }); waitBox.append(el("p", {})); layer.replaceChildren(...(still ? [still] : []), waitBox); }
    waitBox.children[0].textContent = words;
    if (!splash || still) return;
    try { const end = splash(waitBox, words, progress); if (typeof end === "function") waitEnd = end; } catch { /* the plain sentence stays */ }
  };
  const share = ({ stage, done = 0, total = 0 } = {}) => ((stage === "boot" || stage === "disk") && total > 0 ? Math.min(1, Math.max(0, done / total)) : null);

  const refuse = (words, step = 1) => {
    state.reason = words;
    phase("refused");
    const row = el("div", { className: "linux-row" });
    row.append(
      ...(AGAIN.includes(step) ? [el("button", { type: "button", textContent: "Try again", onclick: () => enter() })] : []),
      ...(WITHOUT.includes(step) ? [el("button", { type: "button", textContent: "Start without it", onclick: () => enter({ withoutSleep: true }) })] : []),
      el("button", { type: "button", textContent: "Use Hologram's desktop", onclick: () => { keep(LATER); phase("idle"); hide(); } }),
    );
    note(words, row);
  };
  // The machine's screen came in a form that cannot be read: said in words, the machine put to sleep, in place of a
  // black box. It may come before the canvas is up (`broken` is kept until then).
  let broken = null;
  const unseen = (error) => {
    broken = error;
    if (state.phase !== "linux") return;
    unwatch();
    clearTimeout(resizing);
    view?.stop();
    machine?.stop();
    [view, machine] = [null, null];
    refuse(screenWords(error));
  };

  // An image with names to reach gets them only on the person's yes, asked before it starts: the app holds a machine to
  // the names it was started with. "Not now" gives none, and the next start asks again.
  const namesFor = async (image) => {
    if (!image.allow.length || updates()) return [...image.allow];
    const yes = await new Promise((said) => {
      const row = el("div", { className: "linux-row" });
      row.append(el("button", { type: "button", textContent: "Allow updates", onclick: () => said(true) }), el("button", { type: "button", textContent: "Not now", onclick: () => said(false) }));
      note(`May ${image.name} go online for updates and apps? It can reach only its own update and app sites.`, row);
    });
    keepUpdates(yes);
    waiting("Starting Linux");
    try { onImage?.(state.image); } catch { /* the menu's mark only */ }
    return yes ? [...image.allow] : [];
  };

  const enter = async ({ withoutSleep = false } = {}) => {
    if (state.phase === "waking" || state.phase === "linux") return;
    state.reason = "";
    phase("waking");
    broken = null;
    layer.hidden = false;
    waiting("Starting Linux");
    try {
      const [width, height] = size();
      if (!decided) { state.image = await imageHere(bridge, sizeOf, sizes()); decided = true; try { onImage?.(state.image); } catch { /* the menu's mark only */ } }
      if (state.phase !== "waking") return;
      const image = IMAGES[state.image];
      const allow = await namesFor(image);
      if (state.phase !== "waking") return;
      await keeping; // a frame still being kept from the last leave is kept first, so this start neither misses nor drops it
      if (await showStill(image.id, [width, height])) waiting(STILL_WORDS);
      if (state.phase !== "waking") return;
      // The first time, the app gets the image the release names and holds it to its names; it tells how far it is.
      const onProgress = (progress) => { if (state.phase === "waking" && !still) waiting(progressWords(progress), share(progress)); };
      // The machine's size is asked before every start; it sizes a cold start only (a sleep wakes with its own).
      const sized = sizeOf && image.sized ? await sizeAsked(() => sizeOf(bridge)) : null;
      // Only Alpine may start with no record here (the app holds its own): any other image started without its record
      // would come up as whatever the app has, under the wrong name.
      const record = await manifest(undefined, image.manifest);
      if (!record && state.image !== "alpine") throw Object.assign(new Error(`the record of the ${image.name} image is not here`), { code: "machine.failed" });
      machine = await start(bridge, { id: image.id, manifest: record, onProgress, onFail: unseen, withoutSleep, width, height, allow, memory: sized?.memoryMiB, vcpus: sized?.processors });
      if (state.phase !== "waking") { machine.stop(); machine = null; return; }
      // A machine that was already running keeps the screen it had: it is asked for this page's, so a screen sized
      // for another page (a narrower pane) is never drawn stretched over this one.
      try { Promise.resolve(bridge.screen?.({ id: image.id, width, height })).catch(() => {}); } catch { /* the size it has */ }
      // An image that scales is told the display's ratio, so every device pixel is used and text stays readable.
      rescale();
      const canvas = el("canvas", { className: "linux-screen" });
      canvas.setAttribute("aria-label", "Linux desktop");
      asked = [width, height];
      fit(canvas);
      waitOver();
      layer.replaceChildren(canvas);
      view = attach(canvas, machine.display);
      (view.canvas ?? canvas).focus();
      askedSize = `${width}x${height}`;
      watch();
      phase("linux");
      // Linux had slept here and was not woken: said over its starting screen, and gone at a click or after a while.
      if (machine.fresh) {
        const told = el("div", { className: "linux-note", onclick: () => told.remove() });
        told.append(el("p", { textContent: FROM_DISK[machine.fresh] ?? FROM_DISK["disk changed"] }));
        layer.append(told);
        setTimeout(() => told.remove(), 12_000);
      }
      if (broken) unseen(broken);
    } catch (error) {
      if (state.phase !== "waking") return;
      refuse(refusalWords(error), error?.said?.[1]);
    }
  };

  // The page going away (closed, reloaded, or moved by a frame that holds it) ends this page's watch of the screen and
  // nothing else: the machine runs on. The app keeps one record of what a screen's viewer has and ends a watch only
  // when told, so a watch left behind would go on taking the looks the next page then never sees as changed. A page
  // kept and shown again starts its view afresh, which begins with the whole screen.
  const gone = () => {
    if (state.phase !== "linux") return;
    unwatch();
    clearTimeout(resizing);
    view?.stop();
    machine?.display?.stop?.();
  };
  const back = (event) => {
    if (!event?.persisted || state.phase !== "linux") return;
    [view, machine] = [null, null];
    phase("idle");
    enter();
  };
  globalThis.addEventListener?.("pagehide", gone);
  globalThis.addEventListener?.("pageshow", back);

  return {
    state,
    /** How the screen is being drawn and fed, for a page with no console: the view's way of drawing, frames drawn and
     * asked for, frames lost and why, and the display's looks (taken, pushed, asked for late, last error). */
    stats() {
      const counts = machine?.display?.counts ?? {};
      return { phase: state.phase, backend: view?.backend ?? null, frames: view?.frames ?? 0, requests: view?.requests ?? 0, failures: view?.failures ?? 0, drawError: view?.error ?? "", looks: counts.looks ?? 0, pushed: counts.pushed ?? 0, askedLate: counts.askedLate ?? 0, lookError: counts.error ?? "" };
    },
    /** Whether coming in leads to Linux here: in the app, unless this tab chose Hologram's own desktop. */
    get can() { return entryPlan({ bridge, later: kept(LATER) }) === "linux"; },
    /** Whether Ubuntu may reach its update sites; set from the View menu, it counts from the app's next start. */
    get updates() { return updates(); },
    set updates(yes) { keepUpdates(yes); },
    enter,
    leave() {
      unwatch();
      clearTimeout(resizing);
      view?.stop();
      const asleep = machine, id = IMAGES[state.image].id;
      const slept = machine?.stop();
      if (asleep) keeping = Promise.resolve(slept).then((answer) => keepStill(id, asleep, answer)).catch(() => {});
      [view, machine] = [null, null];
      phase("idle");
      hide();
      return slept;
    },
    /**
     * Use another image from now on (a name of IMAGES), kept on this device. The machine on screen is put to sleep
     * first and the chosen one started; anything else leaves things as they are.
     */
    async choose(name) {
      if (!Object.hasOwn(IMAGES, name)) return state.image;
      // Choosing the image already in use changes nothing on screen, but it is now the person's choice and is kept.
      if (name === state.image) { decided = true; try { localStorage.setItem(IMAGE, name); } catch { /* kept for this page only */ } return state.image; }
      const shown = state.phase === "linux" || state.phase === "waking";
      if (shown) await Promise.resolve(this.leave()).catch(() => {});
      state.image = name;
      decided = true;
      try { localStorage.setItem(IMAGE, name); } catch { /* kept for this page only */ }
      if (shown) await enter();
      return state.image;
    },
  };
}
