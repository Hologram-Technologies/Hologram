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

const ICONS = {
  file: "M4 1.8h5.2L12.5 5v9.2H4zM9 1.8V5.2h3.5M8.2 7.4v4M6.4 9.8l1.8 1.8L10 9.8",
  shield: "M8 1.8l5 1.9v3.9c0 3.1-2 5.5-5 6.6-3-1.1-5-3.5-5-6.6V3.7zM8 5.4v3.2M8 10.6v.2",
  window: "M2.2 3.2h11.6v9.6H2.2zM2.2 5.8h11.6M6.2 8.6l1.6 1.4 2.4-2.6",
};
const SVG = "http://www.w3.org/2000/svg";
function glyph(name) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", ICONS[name] ?? ICONS.file);
  svg.append(path);
  return svg;
}

/**
 * The steps, shown in place while the file arrives and kept until closed: the page cannot take them for the person
 * (no browser lets a site install a program), so it says each where they are looking, and offers the way back in.
 */
export function showSteps(href) {
  const steps = stepsFor(href);
  if (!steps.length) return say(nextStep(href));
  document.querySelector(".get-app-note, .get-steps")?.remove();
  const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
  const panel = el("section", { className: "get-steps" });
  panel.setAttribute("role", "status");
  panel.setAttribute("aria-label", "Installing Hologram");
  const list = el("ol");
  for (const step of steps) {
    const item = el("li");
    item.append(glyph(step.icon), el("p", { textContent: step.text }));
    list.append(item);
  }
  const row = el("div", { className: "get-steps-row" });
  const open = el("a", { href: OPEN_APP, className: "get-steps-open", textContent: "Open Hologram" });
  const again = el("a", { href, textContent: "Download again" });
  again.setAttribute("download", "");
  row.append(open, again);
  const close = el("button", { type: "button", textContent: "×" });
  close.setAttribute("aria-label", "Close");
  close.addEventListener("click", () => panel.remove());
  panel.append(el("h2", { textContent: "Hologram is downloading" }), list, row, close);
  document.body.append(panel);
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
