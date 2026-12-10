// film-rule.mjs: when the home page's film starts by itself, and with what sound. The owner chose that it plays on its
// own; it starts without sound in a new tab (the page opens in every one), and not at all for a person whose system
// asks for reduced motion: they press play. The player's own pause and sound buttons stay on the film.

/** Whether the film starts by itself. */
export const filmStarts = ({ reducedMotion }) => !reducedMotion;

/** Whether a film that starts by itself starts with sound: only when the model asks for it and the page is not a new tab. */
export const filmLoud = ({ loud, framed }) => Boolean(loud) && !framed;

/** The person's system setting, read once per call. */
export const reducedMotion = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
