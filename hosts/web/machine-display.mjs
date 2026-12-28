// A machine's display on a canvas: what its framebuffer shows, drawn as it changes, and the canvas's
// keyboard and pointer handed to the machine as its virtio keyboard and tablet (evdev events).
//
// attachDisplay(canvas, display, { onFrame }) with `display` from startMachine (machine-app.mjs); onFrame(frame)
// is told of each frame drawn ({ width, height, y0, rows, pixels }: the rows that changed, pixels as drawn). A frame
// may instead name the tiles that changed ({ tiles: [{ x, y, w, h, offset }], data, bytes }, each tile's pixels at its
// offset in data, or in the tile's own `data` when it has one): then only those tiles are written, and `pixels` is not read here. Gives
// { stop(), backend, frames, bytes, requests, bytesPerFrame, canvas }: how it draws ("webgpu" or "2d"), the frames
// drawn, the bytes of pixels they brought, the frames asked for, and the canvas it draws on now.
// The canvas takes keys while it has focus; the pointer's place is scaled to the tablet's 0..32767.
//
// Only the rows that changed come from the machine's worker, in the guest's own layout (B, G, R, unused). With
// WebGPU they are written into a texture of that layout as they are and drawn by one triangle that covers the
// canvas; without it (no adapter, a failure, a lost device, or #display=2d in the link) they are converted to
// RGBA and put on a 2D canvas at their row. A frame is asked for once a display refresh, one at a time.

const EV_SYN = 0, EV_KEY = 1, EV_REL = 2, EV_ABS = 3;
const KEYBOARD = 0, TABLET = 1;
const TABLET_MAX = 0x7fff;
const REL_WHEEL = 8;
const BUTTONS = [0x110, 0x112, 0x111]; // BTN_LEFT, BTN_MIDDLE, BTN_RIGHT by MouseEvent.button

// KeyboardEvent.code to Linux's key codes (input-event-codes.h).
const row = (codes, first) => Object.fromEntries(codes.map((c, i) => [c, first + i]));
export const KEYCODES = {
  Escape: 1, ...row(["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal", "Backspace", "Tab"], 2),
  ...row(["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight", "Enter", "ControlLeft"], 16),
  ...row(["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "Backquote", "ShiftLeft", "Backslash"], 30),
  ...row(["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "ShiftRight", "NumpadMultiply", "AltLeft", "Space", "CapsLock"], 44),
  ...row(["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "NumLock", "ScrollLock"], 59),
  ...row(["Numpad7", "Numpad8", "Numpad9", "NumpadSubtract", "Numpad4", "Numpad5", "Numpad6", "NumpadAdd", "Numpad1", "Numpad2", "Numpad3", "Numpad0", "NumpadDecimal"], 71),
  IntlBackslash: 86, F11: 87, F12: 88, NumpadEnter: 96, ControlRight: 97, NumpadDivide: 98, PrintScreen: 99, AltRight: 100,
  Home: 102, ArrowUp: 103, PageUp: 104, ArrowLeft: 105, ArrowRight: 106, End: 107, ArrowDown: 108, PageDown: 109, Insert: 110, Delete: 111,
  Pause: 119, MetaLeft: 125, MetaRight: 126, ContextMenu: 127,
};

// A key event without a code (some on-screen and remote keyboards send only the key): its US key by what it types.
const CODE_OF_KEY = {
  ...Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz"].flatMap((c) => [[c, `Key${c.toUpperCase()}`], [c.toUpperCase(), `Key${c.toUpperCase()}`]])),
  ...Object.fromEntries([..."0123456789"].map((c) => [c, `Digit${c}`])),
  " ": "Space", "-": "Minus", _: "Minus", "=": "Equal", "+": "Equal", "[": "BracketLeft", "{": "BracketLeft", "]": "BracketRight", "}": "BracketRight",
  ";": "Semicolon", ":": "Semicolon", "'": "Quote", '"': "Quote", "`": "Backquote", "~": "Backquote", "\\": "Backslash", "|": "Backslash",
  ",": "Comma", "<": "Comma", ".": "Period", ">": "Period", "/": "Slash", "?": "Slash",
  "!": "Digit1", "@": "Digit2", "#": "Digit3", $: "Digit4", "%": "Digit5", "^": "Digit6", "&": "Digit7", "*": "Digit8", "(": "Digit9", ")": "Digit0",
  Enter: "Enter", Backspace: "Backspace", Tab: "Tab", Escape: "Escape", Shift: "ShiftLeft", Control: "ControlLeft", Alt: "AltLeft",
};

const SHIFTED = new Set([..."_+{}:\"~|<>?!@#$%^&*()"]);
const codeOfKey = (key) => CODE_OF_KEY[key] ?? (/^[A-Z][A-Za-z0-9]+$/.test(key) ? key : "");
/**
 * Keys from a keyboard that is not the canvas's (a phone's on-screen keyboard relayed from an input): items of
 * { key, code, text, down }. An item with `text` is typed whole, each character a press and release, with Shift held
 * where a US keyboard needs it; any other is one key going down or up, by its `code` or else its `key`. Gives
 * { events, skipped }: the machine's key events, and the characters a US keyboard cannot type (left out, never guessed).
 */
export function keyEventsOf(items = []) {
  const events = [];
  let skipped = "";
  const press = (code, shift) => {
    if (shift) events.push({ kind: "key", code: KEYCODES.ShiftLeft, down: true });
    events.push({ kind: "key", code, down: true }, { kind: "key", code, down: false });
    if (shift) events.push({ kind: "key", code: KEYCODES.ShiftLeft, down: false });
  };
  for (const item of items) {
    if (typeof item?.text === "string" && item.text) {
      for (const ch of item.text) {
        const code = KEYCODES[codeOfKey(ch === "\n" ? "Enter" : ch === "\t" ? "Tab" : ch)];
        if (code === undefined) { skipped += ch; continue; }
        press(code, SHIFTED.has(ch) || /^[A-Z]$/.test(ch));
      }
      continue;
    }
    const code = KEYCODES[item?.code] ?? KEYCODES[codeOfKey(item?.key ?? "")];
    if (code !== undefined && typeof item.down === "boolean") events.push({ kind: "key", code, down: item.down });
  }
  return { events, skipped };
}

// One triangle that covers the canvas. The canvas has the device's own pixels for the box it is shown in (its CSS size
// times devicePixelRatio, the guest's shape kept), so nothing is stretched after this: each pixel is the guest's screen
// scaled "sharp bilinear", by the largest whole factor as whole pixels and only the rest blended between neighbours,
// so text stays sharp at any size and edges are not stair-stepped at a scale like 1.5. The guest's fourth byte is
// unused, so alpha is 1.
const SHADER = `
struct View { size: vec2f, unused: vec2f };
@group(0) @binding(0) var screen: texture_2d<f32>;
@group(0) @binding(1) var blend: sampler;
@group(0) @binding(2) var<uniform> view: View;
@vertex fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn fragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let guest = vec2f(textureDimensions(screen));
  let texel = at.xy / view.size * guest;
  let scale = max(floor(view.size / guest), vec2f(1.0));
  let edge = 0.5 - 0.5 / scale;
  let off = fract(texel) - 0.5;
  let within = (off - clamp(off, -edge, edge)) * scale + 0.5;
  return vec4f(textureSampleLevel(screen, blend, (floor(texel) + within) / guest, 0.0).rgb, 1.0);
}`;

/** The canvas's pixels for a guest screen of `width` by `height`: the box it is shown in, in device pixels, its shape kept. */
export function devicePixelsFor(box, ratio, width, height, most = 8192) {
  if (!(box.width > 0 && box.height > 0)) return [width, height];
  const s = Math.min((box.width * ratio) / width, (box.height * ratio) / height, most / width, most / height);
  return [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))];
}

/** The tiles that lie on a screen of `width` by `height`, each with `cw` by `ch`, its part within the screen. */
export function tilesWithin(tiles, width, height) {
  return tiles.map((t) => ({ ...t, cw: Math.min(t.w, width - t.x), ch: Math.min(t.h, height - t.y) })).filter((t) => t.cw > 0 && t.ch > 0);
}

/** B, G, R, unused to R, G, B, opaque, in place. */
function toRgba(words) {
  for (let i = 0; i < words.length; i++) {
    const p = words[i];
    words[i] = 0xff000000 | ((p & 0xff) << 16) | (p & 0xff00) | ((p >>> 16) & 0xff);
  }
}

/** Drawing with WebGPU, or null where it cannot. `lost()` is called if the device is lost or fails after this. */
async function gpuDrawer(canvas, lost) {
  // A device with two graphics processors gives its weaker one unless asked; the browser may still decide otherwise.
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }).catch(() => null);
  const device = await adapter?.requestDevice().catch(() => null);
  if (!device) return null;
  try {
    const format = navigator.gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({ code: SHADER });
    const pipeline = await device.createRenderPipelineAsync({ layout: "auto", vertex: { module, entryPoint: "vertex" }, fragment: { module, entryPoint: "fragment", targets: [{ format }] }, primitive: { topology: "triangle-list" } });
    // The canvas is given to WebGPU last: once it is, it can never be a 2D canvas.
    const context = canvas.getContext("webgpu");
    if (!context) throw new Error("the canvas has another context");
    context.configure({ device, format, alphaMode: "opaque" });
    device.lost.then((info) => { if (info.reason !== "destroyed") lost(); });
    device.addEventListener("uncapturederror", () => lost());
    let texture = null;
    let group = null;
    const blend = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    const sized = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const most = device.limits.maxTextureDimension2D;
    // The whole screen drawn from the texture, at the canvas's device pixels (sized again first, if its box changed).
    const render = () => {
      if (!texture) return;
      const [w, h] = devicePixelsFor({ width: canvas.clientWidth, height: canvas.clientHeight }, globalThis.devicePixelRatio || 1, texture.width, texture.height, most);
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
      device.queue.writeBuffer(sized, 0, new Float32Array([w, h, 0, 0]));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: "clear", clearValue: [0, 0, 0, 1], storeOp: "store" }] });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
      device.queue.submit([encoder.finish()]);
    };
    return {
      // The canvas is sized here, to device pixels, not to the guest's screen.
      sizesCanvas: true,
      draw({ width, height, y0, rows, tiles, data, ...rest }) {
        if (texture?.width !== width || texture?.height !== height) {
          texture?.destroy();
          texture = device.createTexture({ size: [width, height], format: "bgra8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
          group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }, { binding: 1, resource: blend }, { binding: 2, resource: { buffer: sized } }] });
        }
        if (tiles) {
          for (const { x, y, w, cw, ch, offset, data: own } of tilesWithin(tiles, width, height)) device.queue.writeTexture({ texture, origin: [x, y] }, own ?? data, { offset, bytesPerRow: w * 4, rowsPerImage: ch }, [cw, ch]);
        } else device.queue.writeTexture({ texture, origin: [0, y0] }, rest.pixels, { bytesPerRow: width * 4, rowsPerImage: rows }, [width, rows]);
        render();
      },
      redraw: render,
      destroy() { texture?.destroy(); sized.destroy(); device.destroy(); },
    };
  } catch {
    device.destroy();
    return null;
  }
}

/** Drawing on a 2D canvas, or null if the canvas already has another context. */
function flatDrawer(canvas) {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return null;
  return {
    draw({ width, y0, rows, tiles, data, ...rest }) {
      // Converted in the buffer handed over: it is this page's now. The canvas cuts a tile past its edge.
      if (tiles) {
        for (const { x, y, w, h, offset, data: own = data } of tiles) {
          const at = own.byteOffset + offset;
          toRgba(new Uint32Array(own.buffer, at, w * h));
          context.putImageData(new ImageData(new Uint8ClampedArray(own.buffer, at, w * h * 4), w, h), x, y);
        }
        return;
      }
      const pixels = rest.pixels;
      toRgba(new Uint32Array(pixels));
      context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, rows), 0, y0);
    },
    destroy() {},
  };
}

export function attachDisplay(canvas, display, { onFrame = null } = {}) {
  let stopped = false;
  const send = (events) => display.send(events).catch(() => {});
  // The keys and buttons pressed and not yet released: Linux's code, and the device it is on.
  const held = new Map();
  // Keys let go elsewhere are never told to this canvas: Alt+Tab leaves Alt down in Linux, and a closed window would
  // be kept asleep so. So whatever is held is let go, in the order it was pressed, when the canvas loses the focus
  // (the window losing it included) or stops showing the machine. Each device's batch ends with EV_SYN: until then a
  // Linux in the tab tells its programs nothing. A key still held on coming back repeats, and so comes down again.
  const letGo = () => {
    if (!held.size) return;
    send([...[...held].map(([code, device]) => [device, EV_KEY, code, 0]), ...[...new Set(held.values())].map((device) => [device, EV_SYN, 0, 0])]);
    held.clear();
  };
  const key = (down) => (event) => {
    const code = KEYCODES[event.code] ?? KEYCODES[codeOfKey(event.key)];
    if (code === undefined) return;
    // Alt+F4 closes the window that shows Linux, never a program in Linux: what is held is let go, and the key is left
    // to the window. With Ctrl it is Linux's own (Ctrl+Alt+F4, and AltGr, which Windows tells as Ctrl and Alt).
    if (down && code === KEYCODES.F4 && event.altKey && !event.ctrlKey) return letGo();
    event.preventDefault();
    // A key that says Shift, Ctrl or Alt is held, without that key's own press having come (on-screen and
    // some mobile keyboards, typed-in text), is sent inside a press and release of it, so "(" is not "9".
    const wrap = down ? [["shiftKey", 42, 54], ["ctrlKey", 29, 97], ["altKey", 56, 100]].filter(([flag, left, right]) => event[flag] && !held.has(left) && !held.has(right) && code !== left && code !== right).map(([, left]) => left) : [];
    // A repeat (2) only of a key that is down in Linux, else a press (1): one let go meanwhile has to come down first.
    const value = down ? 1 + Number(held.has(code)) : 0;
    if (down) held.set(code, KEYBOARD); else held.delete(code);
    send([...wrap.map((k) => [KEYBOARD, EV_KEY, k, 1]), [KEYBOARD, EV_KEY, code, value], ...wrap.map((k) => [KEYBOARD, EV_KEY, k, 0]), [KEYBOARD, EV_SYN, 0, 0]]);
  };
  const place = (event) => {
    const box = canvas.getBoundingClientRect();
    const x = Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * TABLET_MAX);
    const y = Math.round(Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)) * TABLET_MAX);
    return [[TABLET, EV_ABS, 0, x], [TABLET, EV_ABS, 1, y]];
  };
  const listeners = {
    keydown: key(true),
    keyup: key(false),
    pointermove: (event) => send([...place(event), [TABLET, EV_SYN, 0, 0]]),
    pointerdown: (event) => {
      canvas.focus();
      canvas.setPointerCapture(event.pointerId);
      const button = BUTTONS[event.button];
      if (button) { held.set(button, TABLET); send([...place(event), [TABLET, EV_KEY, button, 1], [TABLET, EV_SYN, 0, 0]]); }
      event.preventDefault();
    },
    pointerup: (event) => {
      const button = BUTTONS[event.button];
      if (button) { held.delete(button); send([...place(event), [TABLET, EV_KEY, button, 0], [TABLET, EV_SYN, 0, 0]]); }
    },
    wheel: (event) => {
      event.preventDefault();
      send([[TABLET, EV_REL, REL_WHEEL, event.deltaY < 0 ? 1 : -1], [TABLET, EV_SYN, 0, 0]]);
    },
    contextmenu: (event) => event.preventDefault(),
    blur: letGo,
  };
  canvas.tabIndex = 0;
  // Only the pointer's moves and releases never cancel what the browser would do; the rest may.
  const listen = () => { for (const [name, listener] of Object.entries(listeners)) canvas.addEventListener(name, listener, { passive: name === "pointermove" || name === "pointerup" }); };
  const unlisten = () => { for (const [name, listener] of Object.entries(listeners)) canvas.removeEventListener(name, listener); };
  listen();

  // How it draws: WebGPU when it can, else a 2D canvas. A canvas WebGPU drew on cannot become a 2D one, so it is
  // replaced by a copy of itself (its id, classes and attributes, its focus and these listeners).
  let drawer = null;
  let backend = null;
  // The next frame asked for is the whole screen: the first, and the first after the way of drawing changed.
  let whole = true;
  const stats = { frames: 0, bytes: 0, requests: 0, failures: 0, error: "" };
  // A frame that could not be had or drawn is dropped, and counted with its reason, for a page with no console.
  const lost = (error) => { stats.failures++; stats.error = String(error?.message ?? error).slice(0, 200); return null; };
  const flat = () => {
    drawer?.destroy();
    drawer = flatDrawer(canvas);
    if (!drawer) {
      const fresh = canvas.cloneNode(false);
      const focused = document.activeElement === canvas;
      unlisten();
      canvas.replaceWith(fresh);
      canvas = fresh;
      listen();
      if (focused) canvas.focus();
      drawer = flatDrawer(canvas);
    }
    backend = "2d";
    whole = true;
  };
  const asked = new URLSearchParams(globalThis.location?.hash.slice(1) ?? "").get("display");
  const ready = (async () => {
    if (asked !== "2d" && globalThis.navigator?.gpu) {
      const gpu = await gpuDrawer(canvas, () => { if (!stopped && backend === "webgpu") flat(); }).catch(() => null);
      if (gpu && stopped) gpu.destroy();
      if (gpu && !stopped) return void ([drawer, backend] = [gpu, "webgpu"]);
    }
    if (!stopped) flat();
  })();

  // Once a display refresh, a frame is asked for, unless one asked for has not come yet; it is drawn as it comes.
  let tick = 0;
  let waiting = false;
  // The machine's screen as its frames give it: what the canvas shows, whatever size the drawer gives the canvas
  // itself (the WebGPU one sizes it from its box). Told to each `onScreen` when it changes.
  let screen = null;
  const screenWatchers = new Set();
  const ask = () => {
    tick = 0;
    if (stopped) return;
    if (!waiting && drawer) {
      waiting = true;
      stats.requests++;
      const full = whole;
      whole = false;
      display.frame(full ? { full } : undefined).catch(lost).then((frame) => {
        waiting = false;
        if (!frame || stopped) return;
        if (!screen || screen.width !== frame.width || screen.height !== frame.height) {
          screen = Object.freeze({ width: frame.width, height: frame.height });
          for (const fn of screenWatchers) { try { fn(screen); } catch { /* a watcher's own */ } }
        }
        if (!drawer.sizesCanvas && (canvas.width !== frame.width || canvas.height !== frame.height)) [canvas.width, canvas.height] = [frame.width, frame.height];
        try {
          drawer.draw(frame);
        } catch (error) {
          lost(error);
          // What this frame changed is drawn by the whole screen the 2D canvas asks for first.
          if (backend === "webgpu") flat();
          return;
        }
        stats.frames++;
        stats.bytes += frame.bytes ?? frame.pixels.byteLength;
        onFrame?.(frame);
      });
    }
    tick = requestAnimationFrame(ask);
  };
  ready.then(ask);
  // Its box resized (the window, the IDE's split, a phone turned): drawn again at the new device pixels, from what the
  // texture already holds, without asking the machine for anything.
  const boxed = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (!stopped) drawer?.redraw?.(); }) : null;
  boxed?.observe(canvas);

  return {
    get backend() { return backend; },
    get frames() { return stats.frames; },
    get bytes() { return stats.bytes; },
    get requests() { return stats.requests; },
    get failures() { return stats.failures; },
    get error() { return stats.error; },
    get bytesPerFrame() { return stats.frames ? Math.round(stats.bytes / stats.frames) : 0; },
    get canvas() { return canvas; },
    /** The machine's screen, { width, height }, from the last frame; null before the first. */
    get screen() { return screen; },
    /** `fn(screen)` each time the screen's size changes; gives back the call that stops it. */
    onScreen(fn) { screenWatchers.add(fn); return () => screenWatchers.delete(fn); },
    stop() {
      letGo();
      stopped = true;
      cancelAnimationFrame(tick);
      boxed?.disconnect();
      unlisten();
      drawer?.destroy();
    },
  };
}
