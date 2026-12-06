// Electron apps in a tab: the one decision every window, dialog, file, network request and ipc channel of an app
// goes through.
//
// PENDING KERNEL WORD: this table is a stand-in for the LexLean kernel word `app` (module Kernel.App), to be proved
// and pinned in kernels/kernel.json beside the others. It is shaped to the contract LexLean proposed, so the swap
// changes the body of decide() and nothing that calls it:
//   Request  windowOpen(origin) | dialogOpen | dialogSave | fsRead(path) | fsWrite(path) | netFetch(origin)
//            | shellOpenExternal(url) | ipc(channel) | notSupported(Api)
//   Grant    { roots: [Path], origins: [Origin], channels: [Channel], dialogs: Bool, external: Bool, windows: Nat }
//   Answer   allow | refuse(Reason)
//   Reason   undeclaredRoot | pathEscapesRoot | undeclaredOrigin | undeclaredChannel | dialogsNotDeclared
//            | externalNotDeclared | tooManyWindows | notSupported(Api)
//   Api      sendSync | protocol | autoUpdater | tray | globalShortcut | menu | singleInstance | nativeAddon
//   Picks    the exact paths the person chose in a dialog this run (a folder only from a folder picker)
//   decide : Grant -> Picks -> Nat (windows open) -> Request -> Answer
// The package.json `hologram` block is parsed into a Grant (grantOf); a malformed block is refused before launch. An
// app with no block has the minimal grant (Grant.minimal): windows on its own files (SELF) and nothing else, which the
// launcher shows. The app's own files are a read-only mount, outside this decision.

/** The origin of an app's own files: what a window that loads them opens on. */
export const SELF = "app://self";

/** Each request kind, with its one argument's name (null for none). */
export const REQUESTS = Object.freeze({
  windowOpen: "origin", dialogOpen: null, dialogSave: null, fsRead: "path", fsWrite: "path",
  netFetch: "origin", shellOpenExternal: "url", ipc: "channel", notSupported: "api",
});

/** The features a browser cannot give: each always refused as notSupported(api), with why. */
export const APIS = Object.freeze({
  sendSync: "ipcRenderer.sendSync would block the page; a browser cannot",
  protocol: "a custom protocol needs the browser's network stack",
  autoUpdater: "an app here is a κ-label in the store; it updates by a new label, not by itself",
  tray: "a browser has no system tray",
  globalShortcut: "a page hears keys only while it has focus",
  menu: "a browser has no native application menu",
  singleInstance: "a tab cannot hold a lock over every other tab and device the app runs in",
  nativeAddon: "a native addon (.node) is machine code for a native Node; nothing native runs here",
});

/** Every reason decide() can refuse with, with what it means. notSupported(api) for each api of APIS. */
export const REASONS = Object.freeze({
  undeclaredRoot: "the path is under none of the app's roots",
  pathEscapesRoot: "the path climbs out of the root it names",
  undeclaredOrigin: "the origin is not one of the app's origins",
  undeclaredChannel: "the ipc channel is not one of the app's channels",
  dialogsNotDeclared: "the app did not declare dialogs",
  externalNotDeclared: "the app did not declare external links",
  tooManyWindows: "the app has as many windows open as it declared",
  ...Object.fromEntries(Object.entries(APIS).map(([api, why]) => [`notSupported(${api})`, why])),
});

/** The grant of an app with no `hologram` block. */
export const MINIMAL_GRANT = Object.freeze({ roots: Object.freeze([]), origins: Object.freeze([SELF]), channels: Object.freeze([]), dialogs: false, external: false, windows: 4 });

const malformed = (why) => Object.assign(new Error(`the package.json "hologram" block is malformed: ${why}`), { code: "ERR_HOLOSPACE_GRANT" });
const list = (value, name, check) => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string" && check(v))) throw malformed(`${name} must be a list of ${name === "roots" ? "absolute paths" : name === "origins" ? "origins" : "channel names"}`);
  return [...new Set(value)].sort();
};
const isOrigin = (o) => { try { return new URL(o).origin === o || o === SELF; } catch { return false; } };

/** The Grant of an app from its package.json (parsed). Throws ERR_HOLOSPACE_GRANT for a malformed block. */
export function grantOf(pkg) {
  if (!pkg || pkg.hologram === undefined) return MINIMAL_GRANT;
  const b = pkg.hologram;
  if (typeof b !== "object" || b === null || Array.isArray(b)) throw malformed("it must be an object");
  const known = new Set(["roots", "origins", "channels", "dialogs", "external", "windows"]);
  for (const key of Object.keys(b)) if (!known.has(key)) throw malformed(`${key} is not one of ${[...known].join(", ")}`);
  for (const key of ["dialogs", "external"]) if (b[key] !== undefined && typeof b[key] !== "boolean") throw malformed(`${key} must be true or false`);
  if (b.windows !== undefined && !(Number.isInteger(b.windows) && b.windows >= 0)) throw malformed("windows must be a whole number");
  return Object.freeze({
    roots: Object.freeze(list(b.roots, "roots", (p) => p.startsWith("/"))),
    // The app's own files are always its origin: a block narrows nothing it could not already open.
    origins: Object.freeze([...new Set([SELF, ...list(b.origins, "origins", isOrigin)])].sort()),
    channels: Object.freeze(list(b.channels, "channels", (c) => c.length > 0 && c.length <= 256)),
    dialogs: b.dialogs === true, external: b.external === true,
    windows: b.windows ?? MINIMAL_GRANT.windows,
  });
}

/** `path` with "." and ".." taken out, as HK-21 normalises a path; null when ".." would climb above "/". */
export function normalisePath(path) {
  const out = [];
  for (const part of String(path).split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") { if (out.length === 0) return null; out.pop(); } else out.push(part);
  }
  return `/${out.join("/")}`;
}
const under = (path, root) => { const r = normalisePath(root); return r === "/" || path === r || path.startsWith(`${r}/`); };

/** The origin of a URL, or null. */
export const originOf = (url) => { try { const o = new URL(String(url)).origin; return o === "null" ? null : o; } catch { return null; } };

const allow = Object.freeze({ allow: true });
const refuse = (reason) => Object.freeze({ allow: false, reason });

/**
 * The decision: `grant` (grantOf), `picks` the paths the person chose in a dialog this run, `open` the number of the
 * app's windows open now, `request` { kind, [argument] }. Pure: the same four always give the same answer.
 */
export function decide(grant, picks, open, request) {
  const kind = request?.kind;
  if (typeof kind !== "string" || !Object.hasOwn(REQUESTS, kind)) return refuse(`notSupported(${typeof kind === "string" ? kind : "unknown"})`);
  const g = grant ?? MINIMAL_GRANT;
  switch (kind) {
    case "notSupported": return refuse(`notSupported(${Object.hasOwn(APIS, request.api) ? request.api : "unknown"})`);
    case "windowOpen":
      if (!g.origins.includes(request.origin)) return refuse("undeclaredOrigin");
      return Number.isInteger(open) && open < g.windows ? allow : refuse("tooManyWindows");
    case "dialogOpen": case "dialogSave": return g.dialogs ? allow : refuse("dialogsNotDeclared");
    case "fsRead": case "fsWrite": {
      const path = normalisePath(request.path);
      if (path === null) return refuse("pathEscapesRoot");
      if (g.roots.some((root) => under(path, root))) return allow;
      // A pick is that path and nothing under it; a folder is picked only by a folder picker, which gives the folder.
      if ((picks ?? []).some((p) => normalisePath(p) === path || (String(p).endsWith("/") && under(path, p)))) return allow;
      // Written under a root, but its ".." leaves it: an escape, not a path never declared.
      return g.roots.some((root) => String(request.path).startsWith(`${normalisePath(root)}/`)) ? refuse("pathEscapesRoot") : refuse("undeclaredRoot");
    }
    case "netFetch": return g.origins.includes(request.origin) && request.origin !== SELF ? allow : refuse("undeclaredOrigin");
    case "shellOpenExternal": return g.external && originOf(request.url) !== null ? allow : refuse("externalNotDeclared");
    case "ipc": return g.channels.includes(request.channel) ? allow : refuse("undeclaredChannel");
    default: return refuse(`notSupported(${kind})`);
  }
}

/** The request as one kernel request line: the kind, then its argument ("-" for none). */
export function lineOf(request) {
  const arg = REQUESTS[request?.kind];
  if (arg === undefined) return "?";
  return arg === null ? request.kind : `${request.kind} ${JSON.stringify(String(request[arg] ?? ""))}`;
}

/** An Error carrying a refusal: code ERR_HOLOSPACE_REFUSED, `refusal` the reason's name, as the shim throws it. */
export function refusalError(reason, what = "") {
  return Object.assign(new Error(`${what ? `${what}: ` : ""}refused (${reason}): ${REASONS[reason] ?? "refused"}`), { code: "ERR_HOLOSPACE_REFUSED", refusal: reason });
}
