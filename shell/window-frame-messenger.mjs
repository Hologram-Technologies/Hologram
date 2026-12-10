// Messenger in the frame (window-frame.mjs): its page at an origin of its own, page.<κ>, beside the shell's. The page
// shows strangers' words, so it is never the shell's origin: posts to it name its exact origin, and the frame hears it
// only from the one frame it made, at that origin. κ names the page, not its content: BLAKE3 of
// "hologram/page/messenger", in lowercase base32, one value across releases (the Messenger and Core sessions' choice).

/** The Messenger page's κ: base32(BLAKE3("hologram/page/messenger")). A test recomputes it. */
export const MESSENGER_KAPPA = "awwzs4yavajfu5gwrosr6jtwljcqrt42iicvkwixqqjt5wcy5mca";
const PATH = "/index.html?framed=rows";

/**
 * The page's origin and address for the shell at `shellOrigin`, or null where the shell has no Messenger. The app's
 * scheme on macOS and Linux (hologram://localhost), its http form on Windows and Android (http://hologram.localhost),
 * and the development server (http://localhost:4173).
 */
export function messengerAt(shellOrigin, theme = "dark") {
  const origin = shellOrigin === "hologram://localhost" ? `hologram://page.${MESSENGER_KAPPA}.localhost`
    : shellOrigin === "http://hologram.localhost" ? `http://hologram.page.${MESSENGER_KAPPA}.localhost`
      : shellOrigin === "http://localhost:4173" ? `http://page.${MESSENGER_KAPPA}.localhost:4173`
        : null;
  if (!origin) return null;
  const look = ["light", "dark", "immersive"].includes(theme) ? theme : "dark";
  return { origin, src: `${origin}${PATH}&theme=${look}` };
}

/** Whether a message event is the Messenger page's own: from the frame's window, at its exact origin. */
export const fromMessenger = (event, frame, origin) => Boolean(frame && origin && event?.source && event.source === frame.contentWindow && event.origin === origin);
