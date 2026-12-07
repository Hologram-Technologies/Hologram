// "Get the app" in the homepage's top bar: Hologram's desktop app (desktop-tauri/), its installer for the visitor's system.
// The files are the newest release's, under names that do not change: each desktop release puts copies of its
// installers in the release desktop-latest (.github/workflows/desktop-tauri.yml), so the site never names a version.
// Inside the desktop app itself the button is not shown.
const RELEASE = "https://github.com/Hologram-Technologies/holospace/releases/download/desktop-latest/";
export const RELEASE_PAGE = "https://github.com/Hologram-Technologies/holospace/releases/tag/desktop-latest";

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

/** Points the top bar's button at this system's installer, or hides it inside the desktop app. */
export async function startGetApp(button) {
  if (!button) return;
  if (globalThis.hologramBrowser || /Electron\//.test(navigator.userAgent)) { button.hidden = true; return; }
  let arch = "";
  try { arch = (await navigator.userAgentData?.getHighEntropyValues?.(["architecture"]))?.architecture ?? ""; } catch { /* the user agent says enough */ }
  const { href } = appLink({ platform: navigator.userAgentData?.platform ?? navigator.platform ?? "", arch, ua: navigator.userAgent });
  const label = button.querySelector("span");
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
      again.addEventListener("click", () => say(nextStep(href)));
      say("Opening Hologram… If nothing opens, it is not installed on this computer.", again);
    });
    return;
  }
  button.href = href;
  // A file starts downloading at once (no page between); what to do with it is said beside it.
  if (href !== RELEASE_PAGE) { button.removeAttribute("target"); button.setAttribute("download", ""); }
  button.addEventListener("click", () => { if (href !== RELEASE_PAGE) keep(); say(nextStep(button.href)); });
}
