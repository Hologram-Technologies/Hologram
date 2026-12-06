// "Get the app" in the homepage's top bar: Hologram's desktop app (desktop/), its installer for the visitor's system,
// from the release the desktop workflow publishes. The release is named here once; a new one is a new tag and these
// two lines. Inside the desktop app itself the button is not shown.
export const DESKTOP = Object.freeze({ version: "0.1.0", tag: "desktop-v0.1.0" });
const RELEASE = `https://github.com/Hologram-Technologies/holospace/releases/download/${DESKTOP.tag}/`;
export const RELEASE_PAGE = `https://github.com/Hologram-Technologies/holospace/releases/tag/${DESKTOP.tag}`;

/**
 * The installer for a system: `platform` and `arch` as the browser says them (navigator.userAgentData, else the user
 * agent). Gives { href, label }: the file to download, or the release page when the system is not one it is built for.
 */
export function appLink({ platform = "", arch = "", ua = "" } = {}) {
  const p = `${platform} ${ua}`.toLowerCase();
  const arm = /arm|aarch64/i.test(arch) || /aarch64|arm64/i.test(ua);
  const file = (name) => ({ href: RELEASE + name, label: "Get the app" });
  if (/android|iphone|ipad|cros/.test(p)) return { href: RELEASE_PAGE, label: "Get the app" };
  if (/win/.test(p)) return file(`Hologram-${DESKTOP.version}-win-${arm ? "arm64" : "x64"}.exe`);
  if (/mac/.test(p)) return file(`Hologram-${DESKTOP.version}-mac-universal.dmg`);
  if (/linux/.test(p)) return file(`Hologram-${DESKTOP.version}-linux-${arm ? "arm64" : "x86_64"}.AppImage`);
  return { href: RELEASE_PAGE, label: "Get the app" };
}

/** Points the top bar's button at this system's installer, or hides it inside the desktop app. */
export async function startGetApp(button) {
  if (!button) return;
  if (globalThis.hologramBrowser || /Electron\//.test(navigator.userAgent)) { button.hidden = true; return; }
  let arch = "";
  try { arch = (await navigator.userAgentData?.getHighEntropyValues?.(["architecture"]))?.architecture ?? ""; } catch { /* the user agent says enough */ }
  const { href } = appLink({ platform: navigator.userAgentData?.platform ?? navigator.platform ?? "", arch, ua: navigator.userAgent });
  button.href = href;
}
