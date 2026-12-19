// freshness.mjs: what a live part of the page may honestly say about how fresh it is, and how long a source that did
// not answer is left alone. The rule is Hologram's own, carried over from `hosts/web/freshness.mjs` of the Internet OS
// work (Hologram pull request 174, itself following the rule VerdantUI publishes): a source that did not answer is
// never shown as current, and the wait doubles with each failure in a row, up to a quarter of an hour, moved a
// quarter either way by chance so that pages do not all ask again at once.
export const HOLD_MAXIMUM = 900000;
export function holdAfter(failures, span = 60000, random = Math.random) {
  if (!(failures > 0) || !(span > 0)) return 0;
  return Math.round(Math.min(HOLD_MAXIMUM, span * 2 ** Math.min(failures - 1, 16)) * (0.75 + random() * 0.5));
}
/** An age in plain words. */
export const ago = (ms) => (ms < 45000 ? "just now" : ms < 3600000 ? `${Math.max(1, Math.round(ms / 60000))} min ago` : ms < 86400000 ? `${Math.round(ms / 3600000)} h ago` : `${Math.round(ms / 86400000)} d ago`);
