// Electron apps in a tab: the one decision every window, dialog, file, network request and ipc channel of an app
// goes through.
//
// The decision is the runtime kernel's proved words (HK-984 to HK-990, pinned in kernels/kernel.json; see decisionOf
// below). It follows the contract LexLean proposed:
//   Request  windowOpen(origin) | dialogOpen | dialogSave | fsRead(path) | fsWrite(path) | netFetch(origin)
//            | shellOpenExternal(url) | ipc(channel) | notSupported(Api)
//   Grant    { roots: [Path], origins: [Origin], channels: [Channel], dialogs: Bool, external: Bool, windows: Nat,
//              denyRoots: [Path], windowChannels: { [window]: [Channel] } | null }
//            denyRoots and windowChannels come from a Tauri app's capabilities (hosts/web/app/tauri-grant.mjs); an Electron
//            app's block has neither, so its channels hold for every window and no path is denied.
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
  remoteInvoke: "only an app's own pages may call its commands, never a page from elsewhere",
  nativeCommand: "an app's own Rust command is machine code; it runs here only rebuilt to WebAssembly",
  sidecar: "a sidecar is a native program; nothing native runs here",
  sql: "a native SQL engine is not part of this browser",
  autostart: "a tab is not started with the computer",
  deepLink: "a browser does not hand an app its own URL scheme",
  positioner: "a page does not place windows on the screen",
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
  deniedRoot: "the path is under a scope the app's grant denies",
  notGrantedToWindow: "the channel is granted to other windows of the app, not this one",
  ...Object.fromEntries(Object.entries(APIS).map(([api, why]) => [`notSupported(${api})`, why])),
});

/** The grant of an app with no `hologram` block. */
export const MINIMAL_GRANT = Object.freeze({ roots: Object.freeze([]), origins: Object.freeze([SELF]), channels: Object.freeze([]), dialogs: false, external: false, windows: 4, denyRoots: Object.freeze([]), windowChannels: null });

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

// ---- The decision, and the host's one unproved step ----
//
// The decision is the runtime kernel's seven words, HK-984 to HK-990 (model/compute/runtime/app/src/HolospaceApp*.lex.tex), each
// proved by Lean's kernel: appwindow, appdialog, appfile, appfetch, appexternal, appipc and appapi. Their answers come
// from one closed list (HolospaceAppReasons), the REASONS here. What the words decide on are labels. Turning the grant,
// the picks, the windows open and the request into those labels (factsOf), and choosing the word that answers
// (DISPATCH), is this module's, in JavaScript, and not proved:
//   - DISPATCH must equal hosts/web/test/specs/app-dispatch.json, which tools/kernel-words/app_specs.py holds, with the
//     seven words, to the one wide table on all 7,680 requests (test/electron.test.mjs checks the two are equal);
//   - under the minimal grant the labels are MINIMAL_FACTS (no roots or picks, no dialogs, no links out, no channels,
//     only the app's own origin), and app_specs.py checks that the words then allow only the app's own window.
// The words' answers are gathered once per launch (appAnswers, as resolve.mjs's decisionTable gathers the resolve
// word's), so a decision is answered synchronously from them, and from nothing else.

/** Which word answers each act, and its facts in that word's order ("=x" a fixed fact). As app-dispatch.json. */
export const DISPATCH = Object.freeze({
  windowOpen: ["appwindow", "origin", "room"], dialogOpen: ["appdialog", "=open", "dialogs"], dialogSave: ["appdialog", "=save", "dialogs"],
  fsRead: ["appfile", "=read", "path"], fsWrite: ["appfile", "=write", "path"], netFetch: ["appfetch", "origin"],
  shellOpenExternal: ["appexternal", "external"], ipc: ["appipc", "channel"],
  ...Object.fromEntries(Object.keys(APIS).map((api) => [api, ["appapi", `=${api}`]])),
});
/** The labels under the minimal grant, as app-dispatch.json's "minimal". */
export const MINIMAL_FACTS = Object.freeze({ origin: ["self", "undeclared", "none"], path: ["escape", "outside", "none"], dialogs: ["no"], external: ["no"], channel: ["undeclared", "none"] });
/** Each word's facts and their values, in its request's order. */
export const WORDS = Object.freeze({
  appwindow: [["origin", ["self", "declared", "undeclared", "none"]], ["room", ["yes", "no"]]],
  appdialog: [["op", ["open", "save"]], ["dialogs", ["yes", "no"]]],
  appfile: [["op", ["read", "write"]], ["path", ["root", "pick", "escape", "denied", "outside", "none"]]],
  appfetch: [["origin", ["self", "declared", "undeclared", "none"]]],
  appexternal: [["external", ["yes", "no"]]],
  appipc: [["channel", ["declared", "otherWindow", "undeclared", "none"]]],
  appapi: [["api", Object.keys(APIS)]],
});
/** Every request of every word: [word, line]. */
export const WORD_LINES = Object.freeze(Object.entries(WORDS).flatMap(([word, fields]) => fields.reduce((acc, [, values]) => acc.flatMap((head) => values.map((v) => [...head, v])), [[]]).map((facts) => [word, facts.join(" ")])));

/** The words' answers to every request, asked once: `ask(word, line)` is the kernel's (kernels[word].decide(line)). */
export async function appAnswers(ask) {
  const answers = await Promise.all(WORD_LINES.map(async ([word, line]) => [`${word} ${line}`, String(await ask(word, line)).trim()]));
  for (const [line, answer] of answers) if (!Object.hasOwn(REASONS, answer) && answer !== "allow" && answer !== "notSupported") throw Object.assign(new Error(`the kernel answered ${JSON.stringify(answer)} to "${line}"`), { code: "ERR_HOLOSPACE_KERNEL" });
  return new Map(answers);
}

const originLabel = (g, origin) => (origin == null || origin === "" ? "none" : origin === SELF ? (g.origins.includes(SELF) ? "self" : "undeclared") : g.origins.includes(origin) ? "declared" : "undeclared");
function pathLabel(g, picks, raw) {
  if (raw == null || raw === "") return "none";
  const path = normalisePath(raw);
  if (path === null) return "escape";
  // A denied scope holds before any root or pick allows (Tauri's deny precedence; the appfile word refuses it first).
  if ((g.denyRoots ?? []).some((root) => under(path, root))) return "denied";
  if (g.roots.some((root) => under(path, root))) return "root";
  // A pick is that path and nothing under it; a folder is picked only by a folder picker, which gives the folder.
  if ((picks ?? []).some((p) => normalisePath(p) === path || (String(p).endsWith("/") && under(path, p)))) return "pick";
  // Written under a root, but its ".." leaves it: an escape, not a path never declared.
  return g.roots.some((root) => String(raw).startsWith(`${normalisePath(root)}/`)) ? "escape" : "outside";
}

// A channel the grant declares is this window's when the grant names no windows (an Electron app's) or the window's
// own capability names it; one granted to other windows only is labelled so, and refused by the appipc word.
function channelLabel(g, channel, win) {
  if (channel == null || channel === "") return "none";
  if (!g.channels.includes(channel)) return "undeclared";
  if (g.windowChannels == null) return "declared";
  return (g.windowChannels[win] ?? []).includes(channel) ? "declared" : "otherWindow";
}

/** The request's labels (the wide table's facts), or null for a request outside the list. */
export function factsOf(grant, picks, open, request) {
  const g = grant ?? MINIMAL_GRANT;
  const act = request?.kind === "notSupported" ? request.api : request?.kind;
  if (typeof act !== "string" || !Object.hasOwn(DISPATCH, act)) return null;
  return {
    act,
    origin: originLabel(g, request.origin),
    room: Number.isInteger(open) && open < g.windows ? "yes" : "no",
    path: pathLabel(g, picks, request.path),
    dialogs: g.dialogs ? "yes" : "no",
    external: g.external && originOf(request.url) !== null ? "yes" : "no",
    channel: channelLabel(g, request.channel, request.window),
  };
}

/** The word and its request line for `facts` (factsOf). */
export function wordLineOf(facts) {
  const [word, ...fields] = DISPATCH[facts.act];
  return [word, fields.map((f) => (f.startsWith("=") ? f.slice(1) : facts[f])).join(" ")];
}

/**
 * The decision, answered from the words' `answers` (appAnswers): a function of `grant` (grantOf), `picks` the paths the
 * person chose in a dialog this run, `open` the number of the app's windows open now and `request` { kind, [argument] }.
 * It gives { allow: true, line } or { allow: false, reason, line }, `line` the word's request line.
 */
export function decisionOf(answers) {
  return (grant, picks, open, request) => {
    const facts = factsOf(grant, picks, open, request);
    if (!facts) {
      const named = request?.kind === "notSupported" ? request.api : request?.kind;
      return Object.freeze({ allow: false, reason: `notSupported(${typeof named === "string" ? named : "unknown"})`, line: "?" });
    }
    const [word, line] = wordLineOf(facts);
    const answer = answers.get(`${word} ${line}`);
    if (answer === undefined) throw Object.assign(new Error(`no answer of the kernel for "${word} ${line}"`), { code: "ERR_HOLOSPACE_KERNEL" });
    const at = `${word} ${line}`;
    if (answer === "allow") return Object.freeze({ allow: true, line: at });
    return Object.freeze({ allow: false, reason: answer === "notSupported" ? `notSupported(${facts.act})` : answer, line: at });
  };
}

/** An Error carrying a refusal: code ERR_HOLOSPACE_REFUSED, `refusal` the reason's name, as the shim throws it. */
export function refusalError(reason, what = "") {
  return Object.assign(new Error(`${what ? `${what}: ` : ""}refused (${reason}): ${REASONS[reason] ?? "refused"}`), { code: "ERR_HOLOSPACE_REFUSED", refusal: reason });
}
