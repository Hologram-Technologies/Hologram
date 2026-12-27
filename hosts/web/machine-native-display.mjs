// A machine on the desktop app's native engine as a display attachDisplay draws (machine-display.mjs): the same
// interface the tab's emulator gives, `frame({ full })` and `send(events)`, over the app's machine commands
// (window.hologramMachine, desktop-tauri/src-tauri/src/machine.rs, over hologram-hv).
//
// nativeDisplay(machine, id) with `machine` the app's bridge and `id` the machine's name. The app hands over the 64-pixel
// tiles that changed since its last look (hologram-hv keeps one record of tiles shown per screen, so this display must
// be the machine's only viewer: a new one asks for the whole screen first). `frame` hands those tiles on as they came
// (`tiles`, each with its place in `data`, the look's own bytes, in the guest's layout B, G, R, unused), so drawing
// writes only what changed and copies nothing more. The tiles are also kept in one copy of the screen here, from which
// `pixels` gives the band of whole rows they span, as the emulator's display does, made only if it is read.
// Where the bridge has `watch`, the app pushes each look as the guest finishes a frame, and `frame` hands over what has
// come since it was last asked (for a place pushed twice, the later tile); without it, or if it is refused, each
// `frame` asks for a look as before. Events are evdev tuples [device, type, code, value]; they are sent to the
// machine as one call per batch: keys and buttons as they are, the tablet's two axes as one move when the batch ends,
// the wheel in 120ths of a notch.

const EV_KEY = 1, EV_REL = 2, EV_ABS = 3;
const KEYBOARD = 0;
const REL_WHEEL = 8;
import { isScene, sceneReader } from "./linux-scene.mjs";

const HEADER = 52;

// Linux keeps 64 events for each program that listens to a keyboard and throws them away when more wait; a letter is
// four. So a long line goes over in pieces of eight letters (`PIECE` presses and releases), `REST` ms apart, which
// gives the desktop time to read: that makes a loss rare, it cannot rule one out.
const PIECE = 16, REST = 16;
// Every key and button let go. Linux passes on only those it holds down.
const ALL_UP = [...Array.from({ length: 247 }, (_, i) => ({ kind: "key", code: i + 1, down: false })), ...Array.from({ length: 5 }, (_, i) => ({ kind: "button", code: 0x110 + i, down: false }))];

/** A look as the bytes it is. The app hands an ArrayBuffer; where its channel to the page has fallen back to passing
 * text (a page whose policy does not admit the app's own address), the same bytes come as a list of numbers, which is
 * read too, slower. Anything else is refused by name. */
export function bytesOf(given) {
  // By its tag as well as by instanceof: a buffer made in another realm (the window's top page handing a page it frames
  // the machine's answers) is no instance of this page's ArrayBuffer, and its tag is the same in every realm.
  if (given instanceof ArrayBuffer || Object.prototype.toString.call(given) === "[object ArrayBuffer]") return given;
  if (ArrayBuffer.isView(given)) return given.buffer.slice(given.byteOffset, given.byteOffset + given.byteLength);
  if (Array.isArray(given)) return Uint8Array.from(given).buffer;
  throw new Error("the screen came in a form this page cannot read");
}

/** The app's answer to `look`: a little-endian header, each tile's place, then their pixels in tile order. */
export function readLook(given) {
  const buffer = bytesOf(given);
  if (buffer.byteLength < HEADER) throw new Error(`the look is short: ${buffer.byteLength} bytes for its header`);
  const view = new DataView(buffer);
  const u32 = (i) => view.getUint32(i * 4, true);
  const [width, height, format, count] = [u32(0), u32(1), u32(2), u32(3)];
  const pointer = { visible: u32(4) === 1, x: u32(5), y: u32(6), hotX: u32(7), hotY: u32(8), image: Number(view.getBigUint64(44, true)) };
  const frames = Number(view.getBigUint64(36, true));
  const rects = [];
  let offset = HEADER + count * 16;
  if (offset > buffer.byteLength) throw new Error(`the look is short: ${buffer.byteLength} bytes for ${count} tiles`);
  for (let i = 0; i < count; i++) {
    const at = HEADER + i * 16;
    const [x, y, w, h] = [0, 4, 8, 12].map((d) => view.getUint32(at + d, true));
    rects.push({ x, y, w, h, offset });
    offset += w * h * 4;
  }
  if (offset > buffer.byteLength) throw new Error(`the look is short: ${buffer.byteLength} bytes for ${offset}`);
  return { width, height, format, frames, pointer, rects, pixels: new Uint8Array(buffer) };
}

/** The tiles of a look put into `screen` (width × height × 4 bytes); returns the band of rows they span, or null.
 * A tile past the screen's right or bottom edge is cut to it. */
export function patch(screen, width, look) {
  const height = screen.length / (width * 4);
  let top = Infinity, bottom = -1;
  for (const { x, y, w, h, offset } of look.rects) {
    const [cw, ch] = [Math.min(w, width - x), Math.min(h, height - y)];
    if (cw <= 0 || ch <= 0) continue;
    for (let row = 0; row < ch; row++) {
      const from = offset + row * w * 4;
      screen.set(look.pixels.subarray(from, from + cw * 4), ((y + row) * width + x) * 4);
    }
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + ch);
  }
  return bottom < 0 ? null : { y0: top, rows: bottom - top };
}

/** evdev tuples as the app's input events, in order; the tablet's axes become one move. */
export function eventsOf(tuples, at = { x: 0, y: 0 }) {
  const out = [];
  let moved = false;
  const flush = () => { if (moved) { out.push({ kind: "move", x: at.x, y: at.y }); moved = false; } };
  for (const [device, type, code, value] of tuples) {
    if (type === EV_ABS) { if (code === 0) at.x = value; else if (code === 1) at.y = value; moved = true; continue; }
    flush();
    if (type === EV_KEY) out.push({ kind: device === KEYBOARD ? "key" : "button", code, down: value !== 0 });
    else if (type === EV_REL && code === REL_WHEEL) out.push({ kind: "wheel", dx: 0, dy: value * 120 });
  }
  flush();
  return out;
}

/** A mark in the page's performance record (read it with performance.getEntriesByType("mark")). Never throws. */
export function timed(name, detail) {
  try { return globalThis.performance?.mark?.(name, { detail }) ?? null; } catch { return null; }
}

// A look that cannot be read (not bytes, or short) is told to `onFail`, once, and left: the page that draws this
// display asks for frames and drops what fails, so without it a screen that cannot be read is only a black box.
export function nativeDisplay(machine, id, { onFail = null } = {}) {
  let screen = new Uint8Array(0), width = 0, height = 0;
  const at = { x: 0, y: 0 };
  // What has come and not been handed over: the changed pieces in the order they came, the rows they span, the last look's pointer.
  let tiles = new Map(), top = Infinity, bottom = -1, last = null;
  let waiting = 0;
  // `blank`: the last look had no size (the guest's screen was off, or not up yet), so this viewer has nothing, while
  // the app's record may still hold the screen from before: the next look must be the whole screen. A pushed look that
  // comes with a size first is only what changed, so it is left and the watch begun anew (`renew`).
  let blank = false, renew = false, pushed = false;
  let failed = false;
  let seen = false;
  // What this display has been given, for a page with no console to read: looks taken, how many of them were pushed,
  // how many were asked for because a watch sent nothing, and the last thing that went wrong, in words.
  const counts = { looks: 0, pushed: 0, askedLate: 0, error: "" };
  // The app answers requests in no promised order, so two under way could change places and a word arrive with its
  // letters mixed. So one request is under way at a time, and what comes meanwhile waits in `line` and goes together
  // as the next. `down` is what the machine may still hold down: after a refused request it is let go first.
  let line = [], askers = [], sending = false;
  const down = new Map();
  const post = async () => {
    sending = true;
    for (let again = true; again && line.length;) {
      const [events, asked] = [line, askers];
      [line, askers] = [[], []];
      try {
        await machine.input({ id, events: events.slice(0, PIECE) });
        for (let i = PIECE; i < events.length; i += PIECE) {
          await new Promise((rested) => setTimeout(rested, REST));
          await machine.input({ id, events: events.slice(i, i + PIECE) });
        }
        for (const event of events) down[event.down ? "set" : "delete"](`${event.kind} ${event.code}`, event);
        for (const { taken } of asked) taken();
      } catch (error) {
        for (const event of events.filter((e) => e.down)) down.set(`${event.kind} ${event.code}`, event);
        line = [...[...down.values()].map((event) => ({ ...event, down: false })), ...line];
        for (const { refused } of asked) refused(error);
        // Letting go is tried once by itself; refused too, it waits for the next thing the person does.
        again = asked.length + askers.length > 0;
      }
    }
    sending = false;
  };
  // A screen pushed as a scene of names (linux-scene.mjs), where the app can (`machine.scenes === 1`): every tile is
  // held to its BLAKE3 name and the screen to its root before anything of the frame is drawn. A frame that fails is
  // refused whole, said in counts.error, and the watch is begun anew, so the whole screen comes again. A plain look
  // (the late-watch fallback asks one) is read as before; the two are never put into one frame, since a refusal or
  // a new watch empties what waits.
  // A refusal that repeats must end: after `GIVE_UP` refused frames in a row, with none accepted between, the cause
  // is lasting (an app and a page that disagree), and this display stops asking for scenes. The person then sees the
  // machine by plain looks, and counts says it is unchecked and why (`scenesGivenUp`, `scene.error`).
  // A refused frame adds nothing to the kept screen. (Pixels from plain looks, the late fallback's or after giving
  // up, were never checked.)
  // Not covered, here or before scenes: a plain look asked late and still in flight when a watch's first push lands
  // can arrive second and draw older pixels over newer; the next changed tile repairs it.
  const GIVE_UP = 3;
  let scenes = machine.scenes === 1, refusedInRow = 0;
  const scene = scenes ? sceneReader() : null;
  const take = (given) => {
    let look, buffer = given;
    if (scenes) try { buffer = bytesOf(given); } catch { /* readLook says it below */ }
    if (scenes && isScene(buffer)) {
      try { look = scene.take(buffer); refusedInRow = 0; } catch (error) {
        counts.error = scene.counts.error;
        if (++refusedInRow >= GIVE_UP) { scenes = false; counts.scenesGivenUp = `after ${refusedInRow} refused frames in a row`; }
        [renew, seen, tiles, top, bottom, last, waiting] = [true, false, new Map(), Infinity, -1, null, 0];
        return;
      }
    } else try { look = readLook(buffer); } catch (error) {
      counts.error = String(error?.message ?? error).slice(0, 200);
      if (!failed) { failed = true; onFail?.(error); }
      return;
    }
    counts.looks++;
    if (pushed) counts.pushed++;
    if (!look.width) { blank = true; return; }
    if (blank && pushed) { renew = true; seen = false; return; } // a watch begun anew marks its own first pixels
    blank = false;
    if (look.width !== width || look.height !== height) {
      [width, height] = [look.width, look.height];
      screen = new Uint8Array(width * height * 4);
      tiles = new Map();
      [top, bottom, waiting] = [Infinity, -1, 0];
    }
    const band = patch(screen, width, look);
    if (!band) return;
    // On a wake this is the screen as it slept, arriving: the look's cost, not the desktop redrawn or usable.
    if (!seen) { seen = true; timed("holo:linux:first-pixels", { id }); }
    // Kept in the order they came. A look's pieces are runs of tiles of any width, so one may lie over part of
    // another: only a piece of the very same place and size takes an earlier one's place (and moves to the end), and
    // drawn in this order the later always lands on top. A page that is not drawing (a hidden tab) still takes looks:
    // past two screens of pixels waiting, they become the kept screen, whole, which later pieces then lie over.
    for (const tile of look.rects) {
      const place = (tile.y * width + tile.x) * 65536 + tile.w;
      if (tiles.delete(place)) waiting -= tile.w * tile.h * 4;
      tiles.set(place, { ...tile, data: look.pixels });
      waiting += tile.w * tile.h * 4;
    }
    if (waiting > screen.length * 2) {
      tiles = new Map([[-1, { x: 0, y: 0, w: width, h: height, offset: 0, data: screen }]]);
      waiting = screen.length;
    }
    [top, bottom, last] = [Math.min(top, band.y0), Math.max(bottom, band.y0 + band.rows), look];
  };
  const give = () => {
    if (!last) return null;
    const [y0, count, given, kept, look] = [top, bottom - top, [...tiles.values()], screen, last];
    [tiles, top, bottom, last, waiting] = [new Map(), Infinity, -1, null, 0];
    const start = y0 * width * 4;
    let rows = null;
    return {
      width, height, y0, rows: count, tiles: given,
      bytes: given.reduce((n, { w, h }) => n + w * h * 4, 0),
      get pixels() { return (rows ??= kept.slice(start, start + count * width * 4).buffer); },
      pointer: look.pointer, frames: look.frames,
    };
  };
  // The app's pushed looks. A watch's first look is the whole screen; `given` says a frame of this watch was handed
  // over. Pushed and asked-for looks are never mixed: the app keeps one record of what a screen's viewer has, and two
  // answers in flight could arrive out of order and leave an older tile over a newer one.
  // A watch begun anew waits for the app to have ended the last one (`anew`): the app ends a machine's watch by the
  // machine's name, and its calls are not answered in the order they were made, so an end that arrived after the new
  // watch's beginning would end the new one, and the page would wait on a watch that sends nothing. A look of a watch
  // that is no longer this display's (`turn`) is left.
  let unwatch = null, given = false, stopped = false, turn = 0;
  // A watch's first look is the whole screen and comes at once. One that has sent nothing after `LATE` ms is not
  // feeding this display (the app keeps one watch a machine, and a later one elsewhere ends this one without a word):
  // the whole screen is then asked for, so the page shows the machine and not an empty box.
  const LATE = 3000;
  let began = 0, came = false, askedAt = 0;
  const watch = () => {
    if (typeof machine.watch !== "function") return Promise.resolve(false);
    const mine = ++turn;
    [began, came] = [Date.now(), false];
    // What goes wrong in here would be lost in the app's own callback: it is kept in words.
    return machine.watch(scenes ? { id, scene: 1 } : { id }, (buffer) => {
      if (mine !== turn) return;
      [pushed, came] = [true, true];
      try { take(buffer); } catch (error) { counts.error = String(error?.message ?? error).slice(0, 200); }
    })
      .then((off) => { if (stopped) off(); else unwatch = off; return !stopped; }, () => false);
  };
  const anew = () => {
    const off = unwatch;
    unwatch = null;
    turn++;
    return Promise.resolve().then(() => off?.()).catch(() => null).then(watch);
  };
  let watching = watch();
  return {
    backend: "native",
    async frame({ full = false } = {}) {
      if (!(await watching)) { pushed = false; take(await machine.look({ id, whole: full || blank })); }
      else if ((full && given) || renew) {
        // The whole screen again: the watch is begun anew, and its first look is that.
        [given, tiles, top, bottom, last, blank, renew, waiting] = [false, new Map(), Infinity, -1, null, false, false, 0];
        watching = anew();
        if (!(await watching)) { pushed = false; take(await machine.look({ id, whole: true })); }
      } else if (!came && Date.now() - Math.max(began, askedAt) > LATE) {
        askedAt = Date.now();
        counts.askedLate++;
        pushed = false;
        take(await machine.look({ id, whole: true }));
      }
      const frame = give();
      if (frame) given = true;
      return frame;
    },
    stop() { stopped = true; unwatch?.(); unwatch = null; },
    // With a scene: frames checked against their names, tiles checked, frames refused, the screen's name.
    get counts() { return scene ? { ...counts, scene: { ...scene.counts } } : { ...counts }; },
    /** Keys, buttons, moves and the wheel, to the machine in the order they came. Settles when these were taken or refused. */
    send(tuples) {
      const events = eventsOf(tuples, at);
      if (!events.length) return Promise.resolve();
      for (const event of events) {
        // Of moves still waiting one after another the last is enough; never across a key, a button or the wheel.
        if (event.kind === "move" && line.at(-1)?.kind === "move") line.pop();
        line.push(event);
      }
      return new Promise((taken, refused) => { askers.push({ taken, refused }); if (!sending) post(); });
    },
  };
}

/** The screen asked of the machine, at device pixels: within what hologram-hv accepts (320..7680 by 200..4320), at
 * most 3840 by 2160 for now (7680 by 4320 does not work yet), and rounded down to whole eights (a screen whose size is
 * not a multiple of 8 never comes up, as linux-entry.mjs's screenSize also rounds). */
export function screenFor(width, height) {
  const clamp = (n, low, high) => Math.max(low, Math.min(high, Math.floor((Number(n) || low) / 8) * 8));
  return [clamp(width, 320, 3840), clamp(height, 200, 2160)];
}

/**
 * A machine on the app's native engine, with the interface startMachine (machine-app.mjs) gives for the tab's: for a
 * page that, finding `window.hologramMachine`, starts the machine here instead of fetching the emulator. `machine` is
 * the app's bridge; `id` names the machine, `base` its base κ in the app's store (needed the first time only), `allow`
 * the names its guest may reach, `width` and `height` its screen at device pixels. It wakes from the machine's last
 * sleep when there is one, else boots; `stop()` puts it to sleep, kept by κ, so the next start wakes it.
 * Refusals keep their names (machine.grant, machine.busy, machine.call, machine.failed).
 */
// What a published disk lacks that its first cold boot sets once, before the first sleep, by the disk's κ (the Linux
// desktop session's command for release linux-image-1a0b8a37, run there through hologram-hv's run_cmd): Xfce's
// compositor off, the file manager kept ready at every login, and started now. Run as the guest's root, into holo's
// session once lightdm has logged holo in (its D-Bus socket under /tmp exists only from then). A disk published with
// these settings in it has another κ and no entry here.
export const WARM_UPS = Object.freeze({
  "blake3:ae25c1a393be0c07376bd3af2a4047a54784019eed1af59adc7d7e7a80f1eafb": String.raw`b=$(ls /tmp/dbus-*|head -1);a(){ timeout 6 su holo -c "DISPLAY=:0 XAUTHORITY=/home/holo/.Xauthority DBUS_SESSION_BUS_ADDRESS=unix:path=$b $*" </dev/null >/dev/null 2>&1;};a "xfconf-query -c xfwm4 -p /general/use_compositing -s false";d=/home/holo/.config/autostart;mkdir -p $d;printf '[Desktop Entry]
Type=Application
Name=Files
Exec=thunar --daemon
'>$d/t.desktop;chown -R holo:holo $d;a "setsid -f thunar --daemon";sleep 2;pgrep -c -i thunar`,
});

/** Waits for holo's desktop session, then runs `command` once: { ran, out } or { ran: false, why }. */
export async function warmUp(machine, id, command, { wait = (ms) => new Promise((r) => setTimeout(r, ms)), within = 120_000, every = 2_000 } = {}) {
  for (let waited = 0; waited <= within; waited += every) {
    const seen = await machine.run({ id, command: "ls /tmp/dbus-* 2>/dev/null | head -1", timeout_ms: 10_000 }).catch(() => null);
    if (seen?.stdout?.trim()) {
      const out = await machine.run({ id, command, timeout_ms: 30_000 }).catch((error) => ({ error }));
      return out.error ? { ran: false, why: out.error?.message ?? String(out.error) } : { ran: true, out: (out.stdout ?? "").trim() };
    }
    await wait(every);
  }
  return { ran: false, why: "the desktop session did not start" };
}

export async function startNativeMachine(machine, { id, base, allow = [], width = 1280, height = 800, memory, vcpus, manifest = null, onProgress = null, onFail = null, withoutSleep = false } = {}) {
  // The release's machine/native-base.json, when given: the core fetches and imports the published image once
  // (machine_prepare, held to its κ), telling `onProgress` { stage, done, total } as it goes; after that it answers at
  // once. The machine then wakes by the published base's κ.
  // A machine this device already has opens from its own base, so a release that names another is not fetched for it:
  // the person's own Linux never waits for, or fails on, a download it does not use.
  let own = null;
  if (manifest) try { own = (await machine.list?.({}))?.machines?.[id]?.base ?? null; } catch { /* not told: as a first start */ }
  const kept = own !== null && own !== "" && own !== manifest?.base;
  if (kept) base ??= own;
  else if (manifest && typeof machine.prepare === "function") {
    const off = onProgress ? machine.onProgress?.(onProgress) : null;
    try { await machine.prepare({ manifest }); } finally { off?.(); }
    base ??= manifest.base;
  }
  const listeners = new Set();
  let printed = "";
  const unhear = machine.onConsole?.(id, (text) => {
    printed += text;
    if (printed.length > 1 << 20) printed = printed.slice(-(1 << 19));
    for (const listener of listeners) listener(text);
  });
  const [w, h] = screenFor(width, height);
  let woke;
  try {
    // `memory` (MiB) and `vcpus`, when given, are the machine's size at its first boot; left out, the engine's own.
    const sized = { ...(Number.isSafeInteger(memory) ? { memory } : {}), ...(Number.isSafeInteger(vcpus) ? { vcpus } : {}) };
    timed("holo:linux:wake-asked", { id });
    // On the person's word only, after a refusal that offered it: Linux starts from its disk without its last sleep.
    woke = await machine[withoutSleep ? "start_without_sleep" : "wake"]({ id, base, allow, width: w, height: h, ...sized });
    // The engine's own time for the wake (`ms`) beside the page's clock, so a start can be judged from the page's
    // record with no stopwatch: wake-asked to wake-answered is the call as the page saw it, first-pixels is the
    // first picture of the screen arriving, and `engineMs` says how much of that was the engine restoring or booting.
    timed("holo:linux:wake-answered", { id, restored: woke.restored === true, engineMs: Number.isFinite(woke.ms) ? woke.ms : null, ...(woke.fresh || woke.from_disk ? { fresh: woke.fresh || woke.from_disk } : {}) });
  } catch (error) {
    unhear?.();
    throw error;
  }
  // A machine may have been put to sleep with a key down (its window was closed with one): no key is held at a wake.
  await Promise.resolve().then(() => machine.input({ id, events: ALL_UP })).catch(() => null);
  const display = nativeDisplay(machine, id, { onFail });
  let lastLook = null;
  // A first cold boot of a disk that needs its warm-up gets it, behind the desktop; the first sleep waits for it, so
  // the snapshot every later start wakes carries it.
  const warmCommand = !woke.restored && manifest && !kept ? WARM_UPS[manifest.parts?.disk] : null;
  const warmed = warmCommand ? warmUp(machine, id, warmCommand) : Promise.resolve({ ran: false, why: "nothing to warm" });
  const missing = (error) => (error?.code === "machine.call" ? undefined : Promise.reject(error));
  return {
    warmed,
    native: true,
    /** Why Linux was started from its disk although it had slept here: the engine's words or a sentence's number, else null. */
    fresh: woke.fresh || woke.from_disk || null,
    restored: woke.restored,
    loadMs: woke.ms,
    resumeMs: woke.ms,
    hotBytes: null,
    lazyStatus: async () => ({ native: true, restored: woke.restored }),
    ready: Promise.resolve({ answered: true }),
    shared: Object.freeze({
      list: (path) => machine.files({ id, path }),
      read: (path) => machine.read({ id, path }).then((bytes) => new Uint8Array(bytes), missing),
      write: (path, bytes) => machine.write({ id, path, data: Array.from(new Uint8Array(bytes)) }),
      remove: (path) => machine.remove({ id, path }),
    }),
    run: (command) => machine.run({ id, command }).then((out) => out.stdout + out.stderr),
    output: (listener) => { listeners.add(listener); return () => listeners.delete(listener); },
    terminal: (listener) => {
      listeners.add(listener);
      listener(printed.slice(-65536));
      return {
        write: (text) => machine.type({ id, text: String(text) }),
        resize: () => Promise.resolve(false),
        close: () => listeners.delete(listener),
      };
    },
    display,
    // The screen as it is left, read whole once the display has stopped and before the sleep: linux-last-frame.mjs
    // keeps it to show the moment this machine's tab opens again. A look that fails leaves none.
    frame: () => lastLook,
    stop: async () => {
      unhear?.(); display.stop(); await warmed;
      lastLook = await Promise.resolve().then(() => machine.look({ id, whole: true })).catch(() => null);
      return machine.sleep({ id }).catch(() => null);
    },
  };
}
