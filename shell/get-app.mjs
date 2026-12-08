// "Get the app" in the homepage's top bar: Hologram's desktop app (desktop-tauri/), its installer for the visitor's system.
// The files are the newest release's, under names that do not change: each desktop release puts copies of its
// installers in the release desktop-latest (.github/workflows/desktop-tauri.yml), so the site never names a version.
// Inside the desktop app itself the button is not shown.
const RELEASE = "https://github.com/Hologram-Technologies/Hologram/releases/download/desktop-latest/";
export const RELEASE_PAGE = "https://github.com/Hologram-Technologies/Hologram/releases/tag/desktop-latest";

/**
 * The installer for a system: `platform` and `arch` as the browser says them (navigator.userAgentData, else the user
 * agent). Gives { href, label }: the file to download, or the release page when the system is not one it is built for.
 */
export function appLink({ platform = "", arch = "", ua = "" } = {}) {
  const p = `${platform} ${ua}`.toLowerCase();
  const arm = /arm|aarch64/i.test(arch) || /aarch64|arm64/i.test(ua);
  const file = (name) => ({ href: RELEASE + name, label: "Get the app" });
  if (/android|iphone|ipad|cros/.test(p)) return { href: RELEASE_PAGE, label: "Get the app" };
  if (/win/.test(p)) return file(`Hologram-win-${arm ? "arm64" : "x64"}.exe`);
  if (/mac/.test(p)) return file("Hologram-mac-universal.dmg");
  if (/linux/.test(p)) return file(`Hologram-linux-${arm ? "arm64" : "x86_64"}.AppImage`);
  return { href: RELEASE_PAGE, label: "Get the app" };
}

/**
 * What to do once the file is downloading, in a line, for the system it was made for: the one step a page cannot take
 * for the person (no browser lets a site install a program), said where they are looking.
 */
export function nextStep(href) {
  if (/\.exe$/.test(href)) return "Open the downloaded file: Hologram installs and opens by itself in a few seconds. If Windows says it protected your PC, choose More info, then Run anyway.";
  if (/\.dmg$/.test(href)) return "Open the downloaded Hologram disk image and drag Hologram into Applications. The first time, right-click Hologram and choose Open.";
  if (/\.AppImage$/.test(href)) return "Make the downloaded AppImage executable (Properties, or chmod +x) and open it: Hologram runs as it is, nothing to install.";
  return "Choose the installer for your system on the release page.";
}
/** Whether the desktop installers carry a publisher's signature yet. While they do not, the steps name the system's warning. */
export const SIGNED = false;

/**
 * The steps between the click and the open app, for the system the file was made for: what the person will see, in
 * the order they see it, each a `{ icon, text }`. Only what the installers do today is said.
 */
export function stepsFor(href, { signed = SIGNED } = {}) {
  const name = decodeURIComponent(String(href).split("/").pop() ?? "");
  if (/\.exe$/.test(href)) return [
    { icon: "file", text: `Open ${name} from your browser's downloads.` },
    ...(signed ? [] : [{ icon: "shield", text: "Windows will say it protected your PC, because Hologram is not signed yet. Choose More info, then Run anyway." }]),
    { icon: "window", text: "Hologram installs for you alone." },
    // The installer turns on Windows Hypervisor Platform where it is off (desktop-tauri/src-tauri/windows/hooks.nsh):
    // one administrator's consent and perhaps a restart. Not on Windows on ARM, where there is no engine to use it.
    ...(/arm64/i.test(name) ? [] : [{ icon: "shield", text: "If Windows asks for an administrator, it is to turn on its Hypervisor Platform, which Hologram's Linux runs on. Windows may then need one restart." }]),
  ];
  if (/\.dmg$/.test(href)) return [
    { icon: "file", text: `Open ${name} from Downloads.` },
    { icon: "window", text: "Drag Hologram into Applications." },
    ...(signed ? [] : [{ icon: "shield", text: "The first time, right-click Hologram and choose Open, because it is not signed yet." }]),
  ];
  if (/\.AppImage$/.test(href)) return [
    { icon: "file", text: `Make ${name} executable: Properties, or chmod +x.` },
    { icon: "window", text: "Open it. Hologram runs as it is, with nothing to install." },
  ];
  return [];
}
export const OPEN_APP = "hologram://open/agents.html";
const KEPT = "hologram.app"; // this browser downloaded the app once: its button opens it from then on
const kept = () => { try { return localStorage.getItem(KEPT) === "downloaded"; } catch { return false; } };
const keep = () => { try { localStorage.setItem(KEPT, "downloaded"); } catch { /* the button stays Download */ } };

function say(text, more = null) {
  document.querySelector(".get-app-note")?.remove();
  const note = document.createElement("div");
  note.className = "get-app-note";
  note.setAttribute("role", "status");
  const words = document.createElement("p");
  words.textContent = text;
  const close = document.createElement("button");
  close.type = "button";
  close.setAttribute("aria-label", "Close");
  close.textContent = "×";
  close.addEventListener("click", () => note.remove());
  note.append(words, ...(more ? [more] : []), close);
  document.body.append(note);
  setTimeout(() => note.remove(), 20000);
}

const SVG = "http://www.w3.org/2000/svg";
// A drawing for each kind of step: what the person will see on their own screen, in the page's own line.
// Each is a list of shapes, [tag, class, attributes], made as nodes: the page takes no markup from a string.
const r = (x, y, width, height, rx, cls) => ["rect", cls, { x, y, width, height, rx }];
const d = (path, cls) => ["path", cls, { d: path }];
const PICTURES = {
  // The browser's corner, its downloads open, the file in them.
  file: [r(14, 16, 212, 118, 6, "pane"), d("M14 38h212", "rule"), ["circle", "lit", { cx: 196, cy: 27, r: 5 }], d("M196 24.4v4.6M194 27.4l2 2 2-2", "ink"), r(116, 48, 98, 34, 5, "card"), d("M127 58h7l4 4v11h-11z", "lit-line"), d("M146 61h54M146 69h34", "rule")],
  // The system's question, one answer leading.
  shield: [r(38, 24, 164, 102, 6, "pane"), d("M120 40l14 5v11c0 9-5.6 15.6-14 18.6-8.4-3-14-9.6-14-18.6V45z", "lit-line"), d("M62 86h116M62 95h76", "rule"), r(62, 104, 54, 13, 3, "lit"), r(124, 104, 54, 13, 3, "card")],
  // Hologram's own window: tabs, a field, a page.
  window: [r(14, 16, 212, 118, 6, "pane"), r(22, 22, 46, 12, 3, "lit"), r(72, 22, 46, 12, 3, "card"), d("M14 40h212", "rule"), r(48, 46, 144, 12, 6, "card"), d("M102 98l12 11 24-25", "ink big")],
};
function picture(name) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 240 150"); svg.setAttribute("aria-hidden", "true");
  for (const [tag, cls, attrs] of PICTURES[name] ?? PICTURES.file) {
    const shape = document.createElementNS(SVG, tag);
    shape.setAttribute("class", cls);
    for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, String(v));
    svg.append(shape);
  }
  return svg;
}

/**
 * The steps, as the whole page while the file arrives and until closed: the page cannot take them for the person
 * (no browser lets a site install a program), so it shows each as they will see it, in order, and offers the way
 * back in. Escape or the close button returns to the page behind, with the focus where it was.
 */
export function showSteps(href) {
  const steps = stepsFor(href);
  if (!steps.length) return say(nextStep(href));
  document.querySelector(".get-app-note, .get-steps")?.remove();
  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const before = document.activeElement;
  const panel = el("section", { className: "get-steps" });
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-label", "Installing Hologram");
  const mark = document.getElementById("mark")?.cloneNode(true);
  if (mark) { mark.removeAttribute("id"); mark.setAttribute("class", "get-steps-mark"); }
  const again = el("a", { href, textContent: "download it again" });
  again.setAttribute("download", "");
  const sub = el("p", { className: "get-steps-sub" });
  sub.append("Your download has started. If it has not, ", again, ".");
  const list = el("ol");
  list.style.setProperty("--steps", String(steps.length));
  steps.forEach((step, i) => {
    const item = el("li");
    item.style.setProperty("--i", String(i));
    item.append(picture(step.icon), el("p", { textContent: step.text }));
    list.append(item);
  });
  const open = el("a", { href: OPEN_APP, className: "get-steps-open", textContent: "Open Hologram" });
  const close = el("button", { type: "button", textContent: "×" });
  close.setAttribute("aria-label", "Close");
  const leave = () => { panel.remove(); document.removeEventListener("keydown", key); before?.focus?.(); };
  const key = (event) => { if (event.key === "Escape") leave(); };
  close.addEventListener("click", leave);
  document.addEventListener("keydown", key);
  panel.append(...(mark ? [mark] : []), el("h2", { textContent: "Almost in. Open the file to finish." }), sub, list, open, close);
  document.body.append(panel);
  close.focus();
}

/** Points the top bar's button at this system's installer, or hides it inside the desktop app. */
export async function startGetApp(button) {
  if (!button) return;
  if (globalThis.hologramBrowser || /Electron\//.test(navigator.userAgent)) { button.hidden = true; return; }
  let arch = "";
  try { arch = (await navigator.userAgentData?.getHighEntropyValues?.(["architecture"]))?.architecture ?? ""; } catch { /* the user agent says enough */ }
  const { href } = appLink({ platform: navigator.userAgentData?.platform ?? navigator.platform ?? "", arch, ua: navigator.userAgent });
  const label = button.querySelector("span");
  // The homepage's lead button: shown only where there is an installer for this system, and then it leads (home.css).
  if (button.dataset.lead !== undefined) {
    if (href === RELEASE_PAGE) return;
    button.hidden = false;
    document.body.classList.add("lead-app");
  }
  // Once this browser has downloaded the app, the button opens it (hologram://, which the installed app answers); the
  // note beside it keeps the way to download it again, for a machine where it is not installed.
  if (kept() && href !== RELEASE_PAGE) {
    button.href = OPEN_APP;
    button.removeAttribute("target"); button.removeAttribute("download");
    if (label) label.textContent = label.textContent === "Download" ? "Open app" : "Open the app";
    button.title = "Open Hologram's desktop app";
    // An arrow out of a box, where the download arrow was: the button opens, now.
    const icon = button.querySelector("svg");
    if (icon) {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M9.5 2.5h4v4M13.5 2.5 7.5 8.5M12 9.5v3.2c0 .5-.4.8-.8.8H3.3c-.5 0-.8-.3-.8-.8V4.8c0-.4.3-.8.8-.8h3.2");
      path.setAttribute("fill", "none"); path.setAttribute("stroke", "currentColor"); path.setAttribute("stroke-width", "1.5");
      path.setAttribute("stroke-linecap", "round"); path.setAttribute("stroke-linejoin", "round");
      icon.setAttribute("viewBox", "0 0 16 16");
      icon.replaceChildren(path);
    }
    button.addEventListener("click", () => {
      const again = document.createElement("a");
      again.href = href; again.setAttribute("download", ""); again.textContent = "Download again";
      again.className = "get-app-again";
      again.addEventListener("click", () => showSteps(href));
      say("Opening Hologram… If nothing opens, it is not installed on this computer.", again);
    });
    return;
  }
  button.href = href;
  // A file starts downloading at once (no page between); what to do with it is said beside it.
  if (href !== RELEASE_PAGE) { button.removeAttribute("target"); button.setAttribute("download", ""); }
  button.addEventListener("click", () => { if (href === RELEASE_PAGE) return say(nextStep(href)); keep(); showSteps(href); });
}
