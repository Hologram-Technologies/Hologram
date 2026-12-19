// A Tauri v2 app's capabilities (src-tauri/capabilities/*.json), read as the one Grant every app in Hologram has
// (hosts/web/electron/decide.mjs; docs/prompts/TAURI-GPUI-PROMPT.md 6.2). So a Tauri app, an Electron app and Hologram's
// own windows are decided by the same seven proved words, never by a second policy:
//
//   fs scopes            allow paths -> roots; deny paths -> denyRoots (deny before allow, as Tauri's scopes are)
//   http scopes          their URLs' origins -> origins
//   dialog permissions   -> dialogs
//   opener / shell open  -> external
//   window creation      -> windows (the count of the windows the capabilities name, at least one)
//   every permission     -> a channel: an app's own command `cmd:<name>`, a plugin's `plugin:<p>|<command>`, held
//                           per window (windowChannels), since a capability names the windows it holds for
//
// A capability that names remote URLs grants them nothing here: only an app's own pages call its commands
// (appapi refuses remoteInvoke). Anything this reader cannot read is refused as malformed, never guessed.

const refuse = (why) => { throw Object.assign(new Error(`the Tauri capabilities are malformed: ${why}`), { code: "ERR_HOLOSPACE_GRANT" }); };

/**
 * Where Tauri's path variables lie in Hologram: an app's own folders under its container, and the person's own
 * folders where the person keeps them. A variable not listed is refused.
 */
export const PATH_VARIABLES = Object.freeze({
  $APPDATA: "/app-data", $APPCONFIG: "/app-config", $APPLOCALDATA: "/app-local-data", $APPCACHE: "/app-cache", $APPLOG: "/app-log",
  $HOME: "/files", $DOCUMENT: "/files/Documents", $DOWNLOAD: "/files/Downloads", $DESKTOP: "/files/Desktop",
  $PICTURE: "/files/Pictures", $VIDEO: "/files/Videos", $AUDIO: "/files/Music", $TEMP: "/tmp",
});

/** A scope's path as a root: its variable put in its place, a trailing glob (`/*`, `/**`) meaning the folder. */
export function rootOf(path) {
  if (typeof path !== "string" || path === "") refuse("a scope's path must be text");
  const m = /^(\$[A-Z]+)(\/.*)?$/.exec(path);
  let p = path;
  if (m) {
    if (!Object.hasOwn(PATH_VARIABLES, m[1])) refuse(`${m[1]} is not a path variable this reader knows`);
    p = PATH_VARIABLES[m[1]] + (m[2] ?? "");
  }
  if (!p.startsWith("/")) refuse(`${path} is not an absolute path or a known variable`);
  p = p.replace(/\/\*\*?$/, "");
  if (p.includes("*")) refuse(`${path}: only a trailing glob is read`);
  return p === "" ? "/" : p;
}

/** A permission's identifier and its scopes: a string, or { identifier, allow?, deny? }. */
function permissionOf(entry) {
  if (typeof entry === "string") return { id: entry, allow: [], deny: [] };
  if (entry && typeof entry === "object" && typeof entry.identifier === "string") return { id: entry.identifier, allow: entry.allow ?? [], deny: entry.deny ?? [] };
  refuse("a permission is an identifier or { identifier, allow, deny }");
}

/** The channel a permission opens: its plugin and command, or the app's own command. */
function channelOf(id) {
  const [plugin, rest] = id.includes(":") ? id.split(/:(.*)/s) : [null, id];
  const command = rest.replace(/^allow-/, "").replace(/-/g, "_");
  return plugin === null ? `cmd:${command}` : `plugin:${plugin}|${command}`;
}

/** The Grant of an app with these capabilities (each one parsed JSON). */
export function grantOfTauri(capabilities) {
  if (!Array.isArray(capabilities) || capabilities.length === 0) refuse("at least one capability is needed");
  const roots = new Set(), denyRoots = new Set(), origins = new Set(["app://self"]), channels = new Set(), windows = new Set();
  const windowChannels = {};
  let dialogs = false, external = false;
  for (const cap of capabilities) {
    if (!cap || typeof cap !== "object" || typeof cap.identifier !== "string") refuse("a capability has an identifier");
    const named = Array.isArray(cap.windows) && cap.windows.length ? cap.windows : ["main"];
    for (const w of named) { if (typeof w !== "string") refuse("a window is named by its label"); windows.add(w); windowChannels[w] ??= new Set(); }
    for (const entry of cap.permissions ?? []) {
      const { id, allow, deny } = permissionOf(entry);
      if (id.startsWith("deny-") || id.includes(":deny-")) continue; // a denied command opens no channel
      const plugin = id.includes(":") ? id.split(":")[0] : null;
      for (const scope of allow) {
        if (plugin === "fs" && scope?.path !== undefined) roots.add(rootOf(scope.path));
        if (plugin === "http" && typeof scope?.url === "string") { try { origins.add(new URL(scope.url.replace(/\*+/g, "x")).origin); } catch { refuse(`${scope.url} is not a URL`); } }
      }
      for (const scope of deny) if (plugin === "fs" && scope?.path !== undefined) denyRoots.add(rootOf(scope.path));
      if (plugin === "dialog") dialogs = true;
      if (plugin === "opener" || id === "shell:allow-open") external = true;
      // A plugin's default set names no single command: its channel is the plugin's own.
      const channel = /:default$/.test(id) ? `plugin:${plugin}|*` : channelOf(id);
      channels.add(channel);
      for (const w of named) windowChannels[w].add(channel);
    }
  }
  return Object.freeze({
    roots: Object.freeze([...roots].sort()), origins: Object.freeze([...origins].sort()), channels: Object.freeze([...channels].sort()),
    dialogs, external, windows: Math.max(1, windows.has("*") ? 4 : windows.size),
    denyRoots: Object.freeze([...denyRoots].sort()),
    windowChannels: Object.freeze(Object.fromEntries(Object.entries(windowChannels).map(([w, set]) => [w, Object.freeze([...set].sort())]))),
  });
}
