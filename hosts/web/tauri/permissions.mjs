// A Tauri app in a tab: what each of its calls asks of the one grant (hosts/web/app/tauri-grant.mjs, decided by
// hosts/web/electron/decide.mjs's proved words). Pure: no DOM, no store.
//
// An app's capabilities name permissions; a plugin's `default` names a set of them. expandDefaults puts each set's
// members in its place, as the plugin's own permissions/default.toml lists them at the version hosts/web/tauri/vendor
// pins, so grantOfTauri reads only single permissions and their scopes. A set this shim does not know is left as it is:
// grantOfTauri gives it the plugin's own channel, which no command here is asked on, so nothing is granted by it.
//
// Each call (`invoke(cmd, args)`) is then asked twice, both of the same words:
//   1. ipc(channel): the channel the app's capabilities must name for this window. A plugin command is
//      `plugin:<p>|<command>`; an app's own command is `cmd:<name>`, which is refused before this as
//      notSupported(nativeCommand): it is Rust, and nothing native runs here.
//   2. the effect the command has, where it has one: fsRead / fsWrite (path), dialogOpen / dialogSave,
//      netFetch (origin), shellOpenExternal (url).
// A plugin that has no web form is refused as notSupported(<its Api name>), never stubbed.

/** Where Tauri's BaseDirectory numbers (@tauri-apps/api path.ts) lie, by tauri-grant.mjs's PATH_VARIABLES names. */
export const BASE_DIRECTORIES = Object.freeze({
  1: "$AUDIO", 6: "$DOCUMENT", 7: "$DOWNLOAD", 8: "$PICTURE", 10: "$VIDEO", 12: "$TEMP",
  13: "$APPCONFIG", 14: "$APPDATA", 15: "$APPLOCALDATA", 16: "$APPCACHE", 17: "$APPLOG", 18: "$DESKTOP", 21: "$HOME",
});

const APP_DIRS = ["$APPCONFIG", "$APPDATA", "$APPLOCALDATA", "$APPCACHE", "$APPLOG"];
const FS_READ = ["read_dir", "read_file", "read_text_file", "read_text_file_lines", "read_text_file_lines_next", "exists", "stat", "lstat", "size"];
const FS_WRITE = ["write_file", "write_text_file", "mkdir", "remove", "rename", "copy_file", "truncate", "create"];

/** Each default set this shim knows, as its plugin's permissions/default.toml gives it (fs: read and create the app's
 * own folders; core: the getters and events every app has). */
const SETS = {
  "fs:default": [
    ...FS_READ.map((c) => ({ identifier: `fs:allow-${c.replace(/_/g, "-")}`, allow: APP_DIRS.flatMap((d) => [{ path: d }, { path: `${d}/**` }]) })),
    { identifier: "fs:allow-mkdir", allow: APP_DIRS.map((d) => ({ path: d })) },
  ],
  "dialog:default": ["dialog:allow-message", "dialog:allow-save", "dialog:allow-open"],
  "http:default": ["http:allow-fetch", "http:allow-fetch-cancel", "http:allow-fetch-send", "http:allow-fetch-read-body", "http:allow-fetch-cancel-body"],
  "opener:default": ["opener:allow-open-url", "opener:allow-reveal-item-in-dir", "opener:allow-default-urls"],
  "core:default": [
    ...["listen", "unlisten", "emit", "emit_to"].map((c) => `event:allow-${c.replace(/_/g, "-")}`),
    ...["version", "name", "tauri_version", "identifier", "bundle_type"].map((c) => `app:allow-${c.replace(/_/g, "-")}`),
    ...["resolve_directory", "resolve", "normalize", "join", "dirname", "extname", "basename", "is_absolute"].map((c) => `path:allow-${c.replace(/_/g, "-")}`),
    ...["title", "inner_size", "outer_size", "scale_factor", "is_visible", "is_focused", "is_maximized", "is_minimized", "is_fullscreen", "theme"].map((c) => `window:allow-${c.replace(/_/g, "-")}`),
    ...["resources:allow-close"],
  ],
};
SETS["core:event:default"] = SETS["core:default"].filter((p) => p.startsWith("event:"));
SETS["core:app:default"] = SETS["core:default"].filter((p) => p.startsWith("app:"));
SETS["core:path:default"] = SETS["core:default"].filter((p) => p.startsWith("path:"));
SETS["core:window:default"] = SETS["core:default"].filter((p) => p.startsWith("window:"));
export const DEFAULT_SETS = Object.freeze(SETS);

/** The capabilities with each known default set put in as its members; `core:<plugin>:allow-x` read as `<plugin>:allow-x`. */
export function expandDefaults(capabilities) {
  return capabilities.map((cap) => {
    if (!cap || typeof cap !== "object" || !Array.isArray(cap.permissions)) return cap;
    const permissions = cap.permissions.flatMap((entry) => {
      const id = typeof entry === "string" ? entry : entry?.identifier;
      if (typeof id === "string" && Object.hasOwn(DEFAULT_SETS, id)) {
        // A set given with scopes of its own (http:default with the URLs it may fetch) gives them to each member.
        if (typeof entry === "string" || (!entry.allow && !entry.deny)) return DEFAULT_SETS[id];
        return DEFAULT_SETS[id].map((m) => {
          const member = typeof m === "string" ? { identifier: m } : m;
          return { identifier: member.identifier, allow: [...(member.allow ?? []), ...(entry.allow ?? [])], deny: [...(member.deny ?? []), ...(entry.deny ?? [])] };
        });
      }
      if (typeof id === "string" && /^core:[a-z-]+:/.test(id)) {
        const plain = id.replace(/^core:/, "");
        return [typeof entry === "string" ? plain : { ...entry, identifier: plain }];
      }
      return [entry];
    });
    return { ...cap, permissions };
  });
}

/** Plugins with no web form, each refused as notSupported(<Api>) (decide.mjs APIS). */
export const REFUSED_PLUGINS = Object.freeze({
  tray: "tray", "global-shortcut": "globalShortcut", updater: "autoUpdater", autostart: "autostart",
  "single-instance": "singleInstance", "deep-link": "deepLink", positioner: "positioner", sql: "sql", menu: "menu",
});

/** The plugin and command of `cmd`, or null for an app's own command. */
export function commandOf(cmd) {
  const m = /^plugin:([a-z0-9-]+)\|([a-z0-9_]+)$/.exec(String(cmd));
  return m ? { plugin: m[1], command: m[2] } : null;
}

/** The path a fs call names, as a Hologram path: its base directory's place joined to it. Null when it names none. */
export function fsPathOf(args, roots) {
  const path = args?.path ?? null;
  if (typeof path !== "string") return null;
  let p = path.startsWith("file://") ? decodeURIComponent(new URL(path).pathname) : path;
  const base = args?.options?.baseDir;
  if (base !== undefined && base !== null) {
    const variable = BASE_DIRECTORIES[base];
    if (!variable) return { refused: `BaseDirectory ${base} has no place here` };
    p = `${roots[variable]}/${p}`;
  }
  return { path: p };
}

/**
 * What a call asks of the words, in order: the ipc channel, then its effect when it has one. `args` is the call's
 * arguments as the plugin's script sends them (for fs writes and http fetch, the bytes beside headers: `headers`).
 * Gives { requests: [request...], what } or { refuse: Api } for a plugin with no web form.
 */
export function requestsOf(cmd, args, { roots, windowLabel = "main" } = {}) {
  const named = commandOf(cmd);
  if (!named) return { refuse: "nativeCommand", what: `the app's own command ${cmd}` };
  const { plugin, command } = named;
  if (Object.hasOwn(REFUSED_PLUGINS, plugin)) return { refuse: REFUSED_PLUGINS[plugin], what: cmd };
  if (plugin === "shell" && command !== "open") return { refuse: "sidecar", what: cmd };
  const requests = [{ kind: "ipc", channel: `plugin:${plugin}|${command}`, window: windowLabel }];
  if (plugin === "fs") {
    const at = fsPathOf(args, roots);
    if (at?.refused) return { requests, what: cmd, invalid: at.refused };
    if (at && FS_READ.includes(command)) requests.push({ kind: "fsRead", path: at.path });
    else if (at && FS_WRITE.includes(command)) requests.push({ kind: "fsWrite", path: at.path });
    if (command === "rename" || command === "copy_file") {
      const to = fsPathOf({ path: args?.newPath, options: args?.options?.newPathBaseDir === undefined ? undefined : { baseDir: args.options.newPathBaseDir } }, roots);
      if (to?.path) requests.push({ kind: "fsWrite", path: to.path });
    }
  } else if (plugin === "dialog" && command === "open") requests.push({ kind: "dialogOpen" });
  else if (plugin === "dialog" && command === "save") requests.push({ kind: "dialogSave" });
  else if (plugin === "http" && command === "fetch") {
    let origin = null;
    try { origin = new URL(args?.url).origin; } catch {}
    requests.push({ kind: "netFetch", origin });
  } else if ((plugin === "opener" && command === "open_url") || (plugin === "shell" && command === "open")) requests.push({ kind: "shellOpenExternal", url: args?.url ?? args?.path });
  return { requests, what: cmd };
}
