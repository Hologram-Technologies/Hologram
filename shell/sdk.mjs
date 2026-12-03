// @holospace/sdk: @stackblitz/sdk's API (1.11.1, read from its published types on 2026-12-01) over Holospace, so a
// page that embeds or opens projects with StackBlitz's SDK does the same by changing its import. A project runs in
// project.html, served by the holospace this module was loaded from (or `options.origin`), entirely in the visitor's
// tab: no server runs it, and nothing is sent anywhere but to that page.
//
// embedProject and embedGithubProject put the page in a frame where the element was, and connect to it: a
// MessageChannel offered every CONNECT_INTERVAL ms, CONNECT_MAX_ATTEMPTS times, until the page takes one; the VM's
// calls go over that port. openProject and openGithubProject open the page in a new tab (or this one). A project id
// names a project kept on StackBlitz's servers; Holospace keeps none, so embedProjectId and openProjectId are refused
// (sdk.projectid), never answered by a stand-in.
export const PROTOCOL = "holospace-sdk/1";
export const CONNECT_INTERVAL = 500;
export const CONNECT_MAX_ATTEMPTS = 20;
export const DEFAULT_FRAME_HEIGHT = 300;
export const PROJECT_TEMPLATES = Object.freeze(["angular-cli", "create-react-app", "html", "javascript", "node", "polymer", "typescript", "vue"]);
export const UI_SIDEBAR_VIEWS = Object.freeze(["project", "search", "ports", "settings"]);
export const UI_THEMES = Object.freeze(["light", "dark"]);
export const UI_VIEWS = Object.freeze(["editor", "preview"]);
/** The holospace this module was served from: its project.html runs a project. */
export const DEFAULT_ORIGIN = new URL("./", import.meta.url).href;
const PAGE = "project.html";

const failure = (code, message) => Object.assign(new Error(message), { code });

/** The page's URL for `route` ({ github } or nothing: a project given by message), with the options as parameters. */
export function projectUrl(route = {}, options = {}, { embed = false } = {}) {
  const base = options.origin ? new URL(PAGE, String(options.origin).replace(/\/?$/, "/")) : new URL(PAGE, DEFAULT_ORIGIN);
  const params = new URLSearchParams();
  if (embed) params.set("embed", "1");
  if (route.github) params.set("github", route.github);
  const files = options.openFile === undefined ? [] : Array.isArray(options.openFile) ? options.openFile : [options.openFile];
  for (const file of files) if (typeof file === "string" && file) params.append("file", file);
  if (UI_VIEWS.includes(options.view)) params.set("view", options.view);
  if (UI_THEMES.includes(options.theme)) params.set("theme", options.theme);
  if (UI_SIDEBAR_VIEWS.includes(options.sidebarView)) params.set("sidebarView", options.sidebarView);
  for (const name of ["hideExplorer", "hideNavigation", "clickToLoad", "zenMode", "hideDevTools", "forceEmbedLayout"]) if (options[name] === true) params.set(name, "1");
  if (typeof options.showSidebar === "boolean") params.set("showSidebar", options.showSidebar ? "1" : "0");
  if (typeof options.startScript === "string" && options.startScript) params.set("startScript", options.startScript);
  for (const name of ["terminalHeight", "devToolsHeight"]) if (Number.isFinite(options[name])) params.set(name, String(Math.max(0, Math.min(100, Math.round(options[name])))));
  // Holospace's own: the preview zones the project's servers are drawn from (the pinned default when none are given).
  if (Array.isArray(options.previewZones) && options.previewZones.length) params.set("zones", options.previewZones.map(String).join(","));
  base.search = params.toString();
  return base.href;
}

/** A project as the SDK takes it, checked before anything is opened. */
function checked(project) {
  if (!project || typeof project !== "object") throw failure("sdk.project", "a project is an object: { title, template, files }");
  if (!PROJECT_TEMPLATES.includes(project.template)) throw failure("sdk.project", `${JSON.stringify(project.template)} is not a project template (${PROJECT_TEMPLATES.join(", ")})`);
  if (!project.files || typeof project.files !== "object" || Object.values(project.files).some((v) => typeof v !== "string")) throw failure("sdk.project", "a project's files are { path: text }");
  const { title = "", description = "", template, files, dependencies = {}, settings = {} } = project;
  return { title: String(title), description: String(description), template, files: { ...files }, dependencies: { ...dependencies }, settings: { ...settings } };
}

// ---- the VM: calls over a port ----
class RDC {
  #port; #pending = new Map(); #next = 0;
  constructor(port) {
    this.#port = port;
    port.onmessage = (event) => {
      const { id, result, error } = event.data ?? {};
      const waiting = this.#pending.get(id);
      if (!waiting) return;
      this.#pending.delete(id);
      if (error) waiting.reject(Object.assign(new Error(error.message), { code: error.code })); else waiting.resolve(result ?? null);
    };
  }
  request(type, payload = {}) {
    const id = `${PROTOCOL}:${(this.#next += 1)}`;
    return new Promise((resolve, reject) => { this.#pending.set(id, { resolve, reject }); this.#port.postMessage({ id, type, payload }); });
  }
}

export class VM {
  #rdc;
  constructor(port, config = {}) {
    this.#rdc = new RDC(port);
    const rdc = this.#rdc;
    this.editor = Object.freeze({
      openFile: (path) => rdc.request("editor.openFile", { path }),
      setCurrentFile: (path) => rdc.request("editor.setCurrentFile", { path }),
      setTheme: (theme) => rdc.request("editor.setTheme", { theme }),
      setView: (view) => rdc.request("editor.setView", { view }),
      showSidebar: (visible = true) => rdc.request("editor.showSidebar", { visible }),
    });
    // As in StackBlitz's WebContainers-based projects, the preview has no fixed origin: getUrl() says where it is.
    this.preview = { origin: config.previewOrigin ?? null, getUrl: () => rdc.request("preview.getUrl"), setUrl: (path = "/") => rdc.request("preview.setUrl", { path }) };
  }
  /** Writes and removes files in one call: { create: { path: text }, destroy: [path] }. */
  applyFsDiff(diff) {
    if (!diff || typeof diff !== "object" || typeof diff.create !== "object" || !Array.isArray(diff.destroy)) return Promise.reject(failure("sdk.diff", "a diff is { create: { path: text }, destroy: [path] }"));
    return this.#rdc.request("vm.applyFsDiff", { create: diff.create, destroy: diff.destroy });
  }
  /** The project's dependencies as its package.json states them, as in a WebContainers-based project. */
  getDependencies() { return this.#rdc.request("vm.getDependencies"); }
  /** The project's files and their text (node_modules left out). */
  getFsSnapshot() { return this.#rdc.request("vm.getFsSnapshot"); }
}

// ---- connecting to a frame ----
const connections = new WeakMap();
/** Offers the page in `frame` a port until it takes one; `project` goes with the offer when the page needs one. */
function handshake(frame, project = null) {
  const target = new URL(frame.src, location.href).origin;
  return new Promise((resolve, reject) => {
    let attempts = 0, done = false;
    const offer = () => {
      if (done) return;
      if (attempts >= CONNECT_MAX_ATTEMPTS) { done = true; clearInterval(timer); reject(failure("sdk.timeout", "Timeout: Unable to establish a connection with the Holospace frame")); return; }
      attempts += 1;
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => {
        if (done || event.data?.type !== "ready") return;
        done = true;
        clearInterval(timer);
        channel.port1.onmessage = null;
        resolve(new VM(channel.port1, { previewOrigin: event.data.previewOrigin ?? null }));
      };
      try { frame.contentWindow?.postMessage({ protocol: PROTOCOL, type: "init", project }, target, [channel.port2]); } catch { /* not loaded yet */ }
    };
    const timer = setInterval(offer, CONNECT_INTERVAL);
    offer();
  });
}

/** A VM for a frame showing a Holospace project already. */
export function connect(frameEl) {
  if (!frameEl || typeof frameEl.contentWindow === "undefined") return Promise.reject(failure("sdk.frame", "Provided element is not an iframe."));
  if (!connections.has(frameEl)) connections.set(frameEl, handshake(frameEl));
  return connections.get(frameEl);
}

function findElement(elementOrId) {
  if (typeof elementOrId === "string") {
    const found = document.getElementById(elementOrId);
    if (!found) throw failure("sdk.element", `Could not find element with id '${elementOrId}'`);
    return found;
  }
  if (elementOrId instanceof HTMLElement) return elementOrId;
  throw failure("sdk.element", `Invalid element: ${elementOrId}`);
}

// The frame takes the element's place, its id and its size; it may use what a running app may need.
function embedFrame(target, src, options) {
  const frame = document.createElement("iframe");
  frame.src = src;
  frame.title = "Holospace project";
  if (target.id) frame.id = target.id;
  if (target.className) frame.className = target.className;
  frame.setAttribute("allow", ["clipboard-read", "clipboard-write", "fullscreen", "web-share", "cross-origin-isolated"].join("; "));
  const size = (value, fallback) => (value === undefined ? fallback : typeof value === "number" ? `${value}` : String(value));
  frame.setAttribute("height", size(options.height, String(DEFAULT_FRAME_HEIGHT)));
  frame.setAttribute("width", size(options.width, "100%"));
  frame.style.border = "0";
  target.replaceWith(frame);
  return frame;
}

/** Embeds a project (given whole) where the element is; gives its VM. */
export function embedProject(elementOrId, project, options = {}) {
  try {
    const given = checked(project);
    const frame = embedFrame(findElement(elementOrId), projectUrl({}, options, { embed: true }), options);
    const pending = handshake(frame, given);
    connections.set(frame, pending);
    return pending;
  } catch (error) { return Promise.reject(error); }
}

/** Embeds a GitHub repository ("owner/repo", or "owner/repo/tree/<ref>/<path>") where the element is; gives its VM. */
export function embedGithubProject(elementOrId, repoSlug, options = {}) {
  try {
    const frame = embedFrame(findElement(elementOrId), projectUrl({ github: String(repoSlug) }, options, { embed: true }), options);
    const pending = handshake(frame);
    connections.set(frame, pending);
    return pending;
  } catch (error) { return Promise.reject(error); }
}

const NO_PROJECT_IDS = "a project id names a project kept on StackBlitz's servers; Holospace keeps none: give the project itself (embedProject, openProject) or a GitHub repository";
export function embedProjectId(_elementOrId, _projectId, _options) { return Promise.reject(failure("sdk.projectid", NO_PROJECT_IDS)); }
export function openProjectId(_projectId, _options) { throw failure("sdk.projectid", NO_PROJECT_IDS); }

/**
 * Opens a project in a new tab (or this one, `newWindow: false`). A new tab says hello to this page and is given the
 * project; this tab, navigating away, carries it in the URL's fragment, which never reaches a server.
 */
export function openProject(project, options = {}) {
  const given = checked(project);
  const url = projectUrl({}, options);
  if (options.newWindow === false) { location.assign(`${url}#project=${encodeProject(given)}`); return; }
  const opened = window.open(url, "_blank");
  if (!opened) throw failure("sdk.popup", "the browser did not open a tab for the project (a popup blocker?)");
  const origin = new URL(url).origin;
  const hello = (event) => {
    if (event.source !== opened || event.origin !== origin || event.data?.protocol !== PROTOCOL || event.data.type !== "hello") return;
    window.removeEventListener("message", hello);
    opened.postMessage({ protocol: PROTOCOL, type: "init", project: given }, origin);
  };
  window.addEventListener("message", hello);
}

/** Opens a GitHub repository in a new tab (or this one). */
export function openGithubProject(repoSlug, options = {}) {
  const url = projectUrl({ github: String(repoSlug) }, options);
  if (options.newWindow === false) location.assign(url); else window.open(url, "_blank");
}

/** A project as text for a URL's fragment (base64url of its JSON), and back. */
export function encodeProject(project) {
  const bytes = new TextEncoder().encode(JSON.stringify(project));
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decodeProject(text) {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0))));
}

const HolospaceSDK = Object.freeze({ connect, embedGithubProject, embedProject, embedProjectId, openGithubProject, openProject, openProjectId });
export default HolospaceSDK;
