// Tauri v2 apps in a tab, the tab's side (docs/prompts/TAURI-GPUI-PROMPT.md 6.5, step 3b): the counterpart of
// hosts/web/electron/host.mjs. An app is its project as Tauri builds it: `src-tauri/tauri.conf.json`, its
// `src-tauri/capabilities/*.json`, and its built frontend (`build.frontendDist`), stored under one κ (a folder manifest,
// as storeApp writes it) or given as files.
//
// Each window is a sandboxed frame (window.html) in Hologram's window manager. In it, Tauri's own scripts run unchanged
// (hosts/web/tauri/vendor: core.js, @tauri-apps/api's global bundle, each plugin's own script), over the one thing this
// shim supplies, window.__TAURI_INTERNALS__.ipc, which posts each call here (frame.js). Here every call is decided before
// it runs, by the same seven proved words every Electron app and Hologram window is decided by: the app's capabilities
// read as one Grant (hosts/web/app/tauri-grant.mjs, defaults expanded by permissions.mjs), the channel asked first, then the
// call's effect. Only then is the plugin's web form run: fs over the person's files (a vfs), dialog over Hologram's
// file picker, http through `fetch`, opener in the person's browser, event, path, app and window from what a tab has.
//
// What is not here, said by name: an app's own Rust commands (notSupported(nativeCommand): Rust runs only rebuilt to
// WebAssembly, a separate step), the plugins with no web form (tray, global-shortcut, updater, autostart,
// single-instance, deep-link, positioner, sql, menu, shell spawn), and a plugin command with no web form here, refused
// as tauri.unavailable naming it. Nothing native runs and nothing leaves the browser except what the words allow.
import { appAnswers, decisionOf, REASONS, refusalError } from "../electron/decide.mjs";
import { filePicker, mountApp } from "../electron/host.mjs";
import { grantOfTauri, PATH_VARIABLES } from "../app/tauri-grant.mjs";
import { BASE_DIRECTORIES, commandOf, expandDefaults, fsPathOf, requestsOf } from "./permissions.mjs";
import { createVfs, normalize } from "../vfs.mjs";

/** The Tauri version the shim's scripts come from (vendor/SOURCES.json). */
export const TAURI_VERSION = "2.13.0";
const enc = new TextEncoder();
const dec = new TextDecoder();
const failure = (code, message) => Object.assign(new Error(message), { code });
const PLUGIN_SCRIPTS = { fs: "plugin-fs.js", dialog: "plugin-dialog.js", http: "plugin-http.js", opener: "plugin-opener.js" };

async function vendorText(name) {
  const url = new URL(`./vendor/${name}`, import.meta.url);
  if (url.protocol === "file:") { const { readFile } = await import("node:fs/promises"); return readFile(url, "utf8"); }
  return (await fetch(url)).text();
}
async function ownText(name) {
  const url = new URL(`./${name}`, import.meta.url);
  if (url.protocol === "file:") { const { readFile } = await import("node:fs/promises"); return readFile(url, "utf8"); }
  return (await fetch(url)).text();
}

/** An app's project read from its files (Map path -> bytes): its config, capabilities and frontend. */
export function readProject(appFiles) {
  const conf = appFiles.get("/src-tauri/tauri.conf.json");
  if (!conf) throw failure("tauri.app", "the app has no src-tauri/tauri.conf.json");
  let config;
  try { config = JSON.parse(dec.decode(conf)); } catch (e) { throw failure("tauri.app", `src-tauri/tauri.conf.json is not JSON: ${e.message}`); }
  const dist = config?.build?.frontendDist;
  if (typeof dist !== "string") throw failure("tauri.app", "the app names no build.frontendDist folder");
  if (/^[a-z][a-z0-9+.-]*:/i.test(dist)) throw failure("tauri.app", `build.frontendDist is a URL (${dist}); only a built folder runs here`);
  const root = normalize(`/src-tauri/${dist}`);
  const frontend = {};
  for (const [path, bytes] of appFiles) if (path.startsWith(`${root}/`)) frontend[path.slice(root.length)] = bytes;
  if (!frontend["/index.html"]) throw failure("tauri.app", `${root}/index.html is missing`);
  const capabilities = [];
  for (const [path, bytes] of [...appFiles].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!path.startsWith("/src-tauri/capabilities/")) continue;
    if (!path.endsWith(".json")) throw failure("tauri.app", `${path}: only JSON capabilities are read`);
    capabilities.push(JSON.parse(dec.decode(bytes)));
  }
  for (const inline of config?.app?.security?.capabilities ?? []) if (inline && typeof inline === "object") capabilities.push(inline);
  return { config, frontend, capabilities };
}

/** The plugins whose scripts a window gets: those the capabilities name, as a Tauri app registers the plugins it uses. */
export function pluginsOf(capabilities) {
  const named = new Set();
  for (const cap of capabilities) for (const p of cap?.permissions ?? []) {
    const id = typeof p === "string" ? p : p?.identifier;
    if (typeof id === "string" && id.includes(":")) named.add(id.split(":")[0]);
  }
  return Object.keys(PLUGIN_SCRIPTS).filter((p) => named.has(p));
}

let KERNELS = null;
async function pinnedAnswers() {
  KERNELS ??= import("../api.mjs").then(({ openPinnedKernels }) => openPinnedKernels()).catch((e) => { KERNELS = null; throw e; });
  const kernels = await KERNELS;
  return appAnswers((word, line) => kernels[word].decide(line));
}

/** A message box in the host's page: the text and its buttons, answered by the one pressed. */
function messageBox(parent, { message, title, buttons }) {
  return new Promise((done) => {
    const labels = typeof buttons === "string" ? { Ok: ["Ok"], OkCancel: ["Ok", "Cancel"], YesNo: ["Yes", "No"], YesNoCancel: ["Yes", "No", "Cancel"] }[buttons] ?? ["Ok"]
      : buttons?.OkCustom ? [buttons.OkCustom] : buttons?.OkCancelCustom ?? buttons?.YesNoCancelCustom ?? ["Ok"];
    const dialog = document.createElement("dialog");
    dialog.className = "tauri-message";
    dialog.setAttribute("aria-label", title ?? "Message");
    if (title) dialog.append(Object.assign(document.createElement("h2"), { textContent: title }));
    dialog.append(Object.assign(document.createElement("p"), { textContent: String(message ?? "") }));
    for (const label of labels) {
      const b = Object.assign(document.createElement("button"), { type: "button", textContent: label });
      b.addEventListener("click", () => { dialog.close(); dialog.remove(); done(label); });
      dialog.append(b);
    }
    parent().append(dialog);
    dialog.showModal();
  });
}

/**
 * Starts the Tauri app `label` in `store` (or `files`, a Map or { path: bytes|text }). `windows` is the window manager
 * (wm.mjs's startWindows) or null, with `container` the element windows go in then. `userFiles` is the person's files
 * and the app's own folders (a vfs fs; the app's folders are where tauri-grant.mjs's PATH_VARIABLES put them).
 * `picker`, `openExternal(url)` and `fetch(url, init)` are the dialogs and the network once decided; `answers` the words'
 * answers (appAnswers), else the shell's pinned kernels are opened. `onRefusal({ kind, refusal, what, line })` hears each
 * refusal. Gives { grant, config, refusals, windows(), call(label, cmd, args), close() }.
 */
export async function launchTauri({ store = null, label = null, files = null, windows = null, container = null, userFiles = createVfs().fs, picker = null, openExternal = (url) => globalThis.open?.(url, "_blank", "noopener"), fetch: doFetch = (url, init) => globalThis.fetch(url, init), answers = null, onRefusal = () => {}, windowPage = new URL("./window.html", import.meta.url) }) {
  const appFiles = files ? new Map([...(files instanceof Map ? files : Object.entries(files))].map(([p, b]) => [normalize(p), typeof b === "string" ? enc.encode(b) : b])) : await mountApp(store, label);
  const { config, frontend, capabilities } = readProject(appFiles);
  const expanded = expandDefaults(capabilities);
  const grant = grantOfTauri(expanded);
  const decide = decisionOf(answers ?? (await pinnedAnswers()));
  const picks = [];
  const refusals = [];
  const open = new Map(); // label -> window
  const ask = (request, what) => {
    const answer = decide(grant, picks, open.size, request);
    if (!answer.allow) { const r = { kind: request.kind, refusal: answer.reason, what, line: answer.line }; refusals.push(r); onRefusal(r); }
    return answer;
  };
  picker ??= filePicker(userFiles);

  const scripts = [(await vendorText("core.js")).replace("__TEMPLATE_os_name__", JSON.stringify("linux")).replace("__TEMPLATE_protocol_scheme__", JSON.stringify("http"))];
  if (config?.app?.withGlobalTauri) {
    scripts.push(await vendorText("bundle.global.js"));
    for (const plugin of pluginsOf(expanded)) scripts.push(await vendorText(PLUGIN_SCRIPTS[plugin]));
  }
  const frameText = await ownText("frame.js");

  // ---- the plugins' web forms, each run only after its call was allowed ----
  const listeners = new Map(); // event -> Map(id -> { window, handlerId })
  let nextListener = 1;
  const requests = new Map(); // http rid -> { init, response, body, sent }
  let nextRid = 1;
  const fsPath = (input) => fsPathOf(input, PATH_VARIABLES).path;
  const statOf = (path) => {
    const s = userFiles.lstat(path);
    const t = s.mtimeMs ?? null;
    return { isFile: s.isFile(), isDirectory: s.isDirectory(), isSymlink: s.isSymbolicLink?.() ?? false, size: s.size ?? 0, mtime: t, atime: t, birthtime: t, readonly: false };
  };
  const toBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const write = (input) => {
    const path = fsPath(input);
    const options = input.options ?? {};
    if (options.create === false && !userFiles.exists(path)) throw failure("tauri.fs", `${path} does not exist`);
    const bytes = input.data instanceof Uint8Array ? input.data : enc.encode(String(input.data ?? ""));
    const before = options.append && userFiles.exists(path) ? userFiles.readFile(path) : new Uint8Array(0);
    const all = new Uint8Array(before.length + bytes.length);
    all.set(before); all.set(bytes, before.length);
    userFiles.writeFile(path, all);
    return null;
  };
  const emit = (event, payload, only = null) => {
    for (const [id, l] of listeners.get(event) ?? []) if (!only || l.window === only) open.get(l.window)?.post({ event: { event, payload, ids: [id] } });
    return null;
  };
  const sizeOf = (w) => ({ width: Math.round(w.frame.clientWidth * devicePixelRatio), height: Math.round(w.frame.clientHeight * devicePixelRatio) });
  const PLUGINS = {
    fs: {
      read_text_file: (i) => toBuffer(userFiles.readFile(fsPath(i))),
      read_file: (i) => toBuffer(userFiles.readFile(fsPath(i))),
      write_text_file: write,
      write_file: write,
      exists: (i) => userFiles.exists(fsPath(i)),
      mkdir: (i) => { userFiles.mkdir(fsPath(i), { recursive: !!i.options?.recursive }); return null; },
      remove: (i) => { userFiles.rm(fsPath(i), { recursive: !!i.options?.recursive }); return null; },
      rename: (i) => { userFiles.rename(fsPath(i), fsPathOf({ path: i.newPath, options: i.options?.newPathBaseDir === undefined ? undefined : { baseDir: i.options.newPathBaseDir } }, PATH_VARIABLES).path); return null; },
      read_dir: (i) => { const dir = fsPath(i); return userFiles.readdir(dir).map((name) => { const s = statOf(`${dir}/${name}`); return { name, isDirectory: s.isDirectory, isFile: s.isFile, isSymlink: s.isSymlink }; }); },
      stat: (i) => statOf(fsPath(i)),
      lstat: (i) => statOf(fsPath(i)),
      size: (i) => statOf(fsPath(i)).size,
    },
    dialog: {
      open: async (i) => {
        const chosen = await picker.open(i.options ?? {});
        if (!chosen?.length) return null;
        picks.push(...chosen);
        return i.options?.multiple ? chosen : chosen[0];
      },
      save: async (i) => {
        const chosen = await picker.save(i.options ?? {});
        if (!chosen) return null;
        picks.push(chosen);
        return chosen;
      },
      message: (i) => messageBox(() => container ?? document.body, i),
    },
    http: {
      fetch: (i) => { const rid = nextRid++; requests.set(rid, { init: { method: i.method, headers: i.headers, body: i.body?.byteLength ? i.body : undefined }, url: i.url }); return rid; },
      fetch_send: async (i) => {
        const r = requests.get(i.rid);
        if (!r) throw failure("tauri.http", "no such request");
        const response = await doFetch(r.url, r.init);
        const rid = nextRid++;
        requests.set(rid, { body: new Uint8Array(await response.arrayBuffer()), sent: false });
        requests.delete(i.rid);
        return { status: response.status, statusText: response.statusText, url: response.url || r.url, headers: [...response.headers], rid };
      },
      // The body in one piece, then the end: the last byte of each answer says whether the body has ended (1).
      fetch_read_body: (i) => {
        const r = requests.get(i.rid);
        if (!r || r.sent) { requests.delete(i.rid); return toBuffer(new Uint8Array([1])); }
        r.sent = true;
        const out = new Uint8Array(r.body.length + 1);
        out.set(r.body);
        return toBuffer(out);
      },
      fetch_cancel: (i) => { requests.delete(i.rid); return null; },
      fetch_cancel_body: (i) => { requests.delete(i.rid); return null; },
    },
    opener: {
      open_url: (i) => { openExternal(i.url); return null; },
    },
    event: {
      listen: (i, w) => {
        const id = nextListener++;
        if (!listeners.has(i.event)) listeners.set(i.event, new Map());
        listeners.get(i.event).set(id, { window: w.label, handlerId: i.handler });
        w.post({ listening: { event: i.event, id, handlerId: i.handler } });
        return id;
      },
      unlisten: (i) => { listeners.get(i.event)?.delete(i.eventId); return null; },
      emit: (i) => emit(i.event, i.payload),
      emit_to: (i) => emit(i.event, i.payload, typeof i.target === "string" ? i.target : i.target?.label ?? null),
    },
    app: {
      version: () => config.version ?? "0.0.0",
      name: () => config.productName ?? "app",
      tauri_version: () => TAURI_VERSION,
      identifier: () => config.identifier ?? "",
      bundle_type: () => null,
    },
    path: {
      resolve_directory: (i) => { const v = BASE_DIRECTORIES[i.directory]; if (!v) throw failure("tauri.unavailable", `BaseDirectory ${i.directory} has no place here`); return normalize(`${PATH_VARIABLES[v]}/${i.path ?? ""}`); },
      join: (i) => normalize(i.paths.join("/")),
      resolve: (i) => normalize(i.paths.reduce((at, p) => (p.startsWith("/") ? p : `${at}/${p}`), "/")),
      normalize: (i) => normalize(i.path),
      dirname: (i) => normalize(i.path).replace(/\/[^/]*$/, "") || "/",
      basename: (i) => { const b = normalize(i.path).split("/").pop(); return i.ext && b.endsWith(i.ext) ? b.slice(0, -i.ext.length) : b; },
      extname: (i) => { const m = /\.([^./]+)$/.exec(i.path); if (!m) throw failure("tauri.path", "the path has no extension"); return m[1]; },
      is_absolute: (i) => String(i.path).startsWith("/"),
    },
    window: {
      title: (_i, w) => w.title,
      inner_size: (_i, w) => sizeOf(w),
      outer_size: (_i, w) => sizeOf(w),
      scale_factor: () => devicePixelRatio,
      is_visible: () => true,
      is_focused: (_i, w) => document.activeElement === w.frame,
      is_maximized: () => false,
      is_minimized: () => false,
      is_fullscreen: () => false,
      theme: () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
    },
    resources: { close: () => null },
  };

  /** One call, decided then run: the answer, or an Error naming its refusal. */
  async function call(w, cmd, input) {
    const asked = requestsOf(cmd, input, { roots: PATH_VARIABLES, windowLabel: w.label });
    if (asked.refuse) {
      const answer = ask({ kind: "notSupported", api: asked.refuse }, asked.what);
      throw refusalError(answer.reason, asked.what);
    }
    for (const request of asked.requests) {
      const answer = ask(request, asked.what);
      if (!answer.allow) throw refusalError(answer.reason, asked.what);
    }
    if (asked.invalid) throw failure("tauri.call", `${cmd}: ${asked.invalid}`);
    const { plugin, command } = commandOf(cmd);
    const run = PLUGINS[plugin]?.[command];
    if (!run) throw failure("tauri.unavailable", `${cmd} has no web form here`);
    return run(input, w);
  }

  /** A call's arguments: as sent, or for a call that sends bytes (fs writes, http fetch), read from its headers. */
  const inputOf = ({ args, bytes, headers }) => {
    if (!bytes) return args ?? {};
    if (headers.path !== undefined) return { path: decodeURIComponent(headers.path), options: headers.options ? JSON.parse(headers.options) : undefined, data: bytes };
    if (headers["client-config"] !== undefined) return { ...JSON.parse(decodeURIComponent(headers["client-config"])), body: bytes };
    return { data: bytes };
  };

  const openWindow = (options) => {
    const winLabel = options.label ?? "main";
    if (open.has(winLabel)) throw failure("tauri.window", `a window ${winLabel} is already open`);
    const answer = ask({ kind: "windowOpen", origin: "app://self" }, `window ${winLabel}`);
    if (!answer.allow) throw refusalError(answer.reason, `window ${winLabel}`);
    const frame = document.createElement("iframe");
    // Scripts, and forms' submit events (without allow-forms, Chromium and Firefox fire none); window.html's policy
    // has form-action 'none', so no form leaves the frame.
    frame.setAttribute("sandbox", "allow-scripts allow-forms");
    frame.className = "tauri-window";
    const title = options.title ?? config.productName ?? "Tauri app";
    frame.setAttribute("title", title);
    Object.assign(frame.style, { border: "0", width: "100%", height: "100%", display: "block", background: "#fff" });
    const w = { label: winLabel, frame, title, port: null, queue: [], loaded: null };
    w.loaded = new Promise((done) => { w.onLoaded = done; });
    w.post = (m) => { if (w.port) w.port.postMessage(m); else w.queue.push(m); };
    open.set(winLabel, w);
    w.hello = (event) => {
      if (event.source !== frame.contentWindow || event.data?.holospaceTauriWindow !== 1) return;
      const { port1, port2 } = new MessageChannel();
      w.port?.close();
      w.port = port1;
      port1.onmessage = ({ data }) => fromWindow(w, data);
      frame.contentWindow.postMessage({ holospaceTauri: 1, frame: frameText }, "*", [port2]);
    };
    addEventListener("message", w.hello);
    frame.src = String(windowPage);
    const size = { w: options.width ?? 800, h: (options.height ?? 600) + 34 };
    if (windows) windows.openView({ id: `tauri:${winLabel}`, title, body: frame, size, onClose: () => close(winLabel) });
    else { Object.assign(frame.style, { width: `${size.w}px`, height: `${options.height ?? 600}px` }); (container ?? document.body).append(frame); }
    return w;
  };
  const fromWindow = (w, data) => {
    if (data.ready) {
      w.port.postMessage({ load: { label: w.label, html: dec.decode(frontend["/index.html"]), file: "/index.html", files: frontend, scripts } });
      for (const m of w.queue.splice(0)) w.port.postMessage(m);
    } else if (data.ipc) {
      const { callback, error } = data.ipc;
      Promise.resolve()
        .then(() => call(w, data.ipc.cmd, inputOf(data.ipc)))
        .then((value) => w.post({ answer: { id: callback, value: value === undefined ? null : value } }),
          (e) => w.post({ answer: { id: error, value: e?.message ?? String(e) } }));
    } else if (data.loaded) {
      if (data.loaded.title && !w.titled) { w.title = data.loaded.title; windows?.retitle?.(`tauri:${w.label}`, data.loaded.title); }
      w.onLoaded();
    }
  };
  const close = (winLabel) => {
    const w = open.get(winLabel);
    if (!w) return;
    open.delete(winLabel);
    removeEventListener("message", w.hello);
    w.port?.close();
    if (windows) windows.close(`tauri:${winLabel}`); else w.frame.remove();
  };

  for (const options of config?.app?.windows?.length ? config.app.windows : [{}]) if (options.create !== false) openWindow(options);
  return {
    grant, config, refusals, reasons: REASONS,
    windows: () => [...open.values()].map((w) => ({ label: w.label, title: w.title, frame: w.frame, loaded: w.loaded })),
    call: (winLabel, cmd, args) => call(open.get(winLabel) ?? (() => { throw failure("tauri.window", `no window ${winLabel}`); })(), cmd, args),
    close: () => { for (const l of [...open.keys()]) close(l); },
  };
}
