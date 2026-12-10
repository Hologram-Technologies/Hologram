// Messenger in the frame (window-frame.mjs): its page at an origin of its own, page.<κ>, beside the shell's. The page
// shows strangers' words, so it is never the shell's origin: posts to it name its exact origin, and the frame hears it
// only from the one frame it made, at that origin. κ names the page, not its content: BLAKE3 of
// "hologram/page/messenger", in lowercase base32, one value across releases (the Messenger and Core sessions' choice).

/** The Messenger page's κ: base32(BLAKE3("hologram/page/messenger")). A test recomputes it. */
export const MESSENGER_KAPPA = "awwzs4yavajfu5gwrosr6jtwljcqrt42iicvkwixqqjt5wcy5mca";
const PATH = "/index.html?framed=rows";
/** The one address the page may have in the frame (frame-src names it with this path). */
export const MESSENGER_PAGE = "/index.html";

/**
 * The page's origin and address for the shell at `shellOrigin`, or null where the shell has no Messenger. The app's
 * scheme on macOS and Linux (hologram://localhost), its http form on Windows and Android (http://hologram.localhost),
 * and the development server (http://localhost:4173).
 */
/**
 * Whether Messenger runs under the app's own scheme (macOS and Linux, hologram://). Off until a page there is measured
 * to keep its storage when its origin reads "null" (the coordinator's gate); Windows, Android and development run it.
 */
export const MESSENGER_ON_APP_SCHEME = false;

export function messengerAt(shellOrigin, theme = "dark", { appScheme = MESSENGER_ON_APP_SCHEME } = {}) {
  const origin = shellOrigin === "hologram://localhost" ? (appScheme ? `hologram://page.${MESSENGER_KAPPA}.localhost` : null)
    : shellOrigin === "http://hologram.localhost" ? `http://hologram.page.${MESSENGER_KAPPA}.localhost`
      : shellOrigin === "http://localhost:4173" ? `http://page.${MESSENGER_KAPPA}.localhost:4173`
        : null;
  if (!origin) return null;
  const look = ["light", "dark", "immersive"].includes(theme) ? theme : "dark";
  return { origin, src: `${origin}${PATH}&theme=${look}` };
}

/**
 * Whether a message event is the Messenger page's own. The lock is the window: it must come from the frame made for
 * it. Its origin must be the page's exact one, except under the app's own scheme (hologram://), where a webview may
 * give the page's origin as "null"; there, and only there, "null" is taken, and the window is the one lock (the
 * coordinator's ruling). The frame can be navigated nowhere else (frame-src names the page's one address, and its
 * sandbox has no top navigation).
 */
export const fromMessenger = (event, frame, origin) => Boolean(frame && origin && event?.source && event.source === frame.contentWindow
  && (event.origin === origin || (event.origin === "null" && origin.startsWith("hologram://"))));

/** Where a post to the page may go: its exact origin, or "*" once it has been heard with origin "null" (only then). */
export const messengerTarget = (origin, heardNull) => (heardNull && origin?.startsWith("hologram://") ? "*" : origin);

/**
 * The iframe's sandbox: scripts and its own origin (its storage and its workers), forms, and popups that leave the
 * sandbox, so a message's link opens as a new window, which the app hands to the person's own browser (an https
 * address; anything else is refused by the app's judge). Nothing reaches the top: the frame stays where it is.
 */
export const MESSENGER_SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox";
