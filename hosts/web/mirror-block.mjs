// mirror-block.mjs: the mirror's ad stopping, as browser/app/src/MirrorBlock.lex.tex decides it. stopRequest is not
// written here: LIST is its complete list of answers, and openAnswers reads it. LIST is the text of
// mirror-block.answers, which Lean proves is the model's (tools/hub/hosts.py holds that file to the proof);
// test/mirror-block.test.mjs holds LIST to the file. A request the reader refuses is let through, as it was.
// requestKind classifies hosts and is left as it is.
// It is open about itself: the panel shows how many requests were stopped and offers to show the ads on that site.
// Nothing hides that requests were stopped, and nothing here touches a site's own content, paywall or access rules:
// a stopped request simply is not made.
//
// The list names hosts that serve advertising, written for this file. A host matches itself and its subdomains.
import { openAnswers } from "./browser-act.mjs";

export const REQUEST = { page: 0, listed: 1, other: 2 };
export const LIST = "2 2 1\n000000001000000000";
const stopListed = openAnswers(LIST);

export const AD_HOSTS = Object.freeze([
  "doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com", "googletagservices.com",
  "amazon-adsystem.com", "adnxs.com", "adsrvr.org", "criteo.com", "criteo.net", "taboola.com", "outbrain.com",
  "pubmatic.com", "rubiconproject.com", "openx.net", "casalemedia.com", "indexww.com", "moatads.com",
  "smartadserver.com", "teads.tv", "3lift.com", "sharethrough.com", "media.net", "bidswitch.net", "lijit.com",
  "gumgum.com", "adform.net", "serving-sys.com", "yieldmo.com", "adsafeprotected.com", "doubleverify.com",
  "revcontent.com", "mgid.com", "popads.net", "propellerads.com", "adroll.com", "ads-twitter.com", "zedo.com",
  "imasdk.googleapis.com", "brightline.tv",
]);

/** The model's stopRequest: 1 stop it, 0 let it through. */
export function stopRequest(kind, on, allowed) {
  try { return stopListed(kind, on, allowed); }
  catch { return 0; }
}

const listed = (host, list) => list.some((h) => host === h || host.endsWith(`.${h}`));

/** The kind of a request to `host` from a page on `pageHost`: the page's own (same host or one of its own listed
 * family), to a listed host, or other. */
export function requestKind(host, pageHost, list = AD_HOSTS) {
  host = String(host).toLowerCase(); pageHost = String(pageHost ?? "").toLowerCase();
  if (host === pageHost || (pageHost && listed(pageHost, list))) return REQUEST.page;
  return listed(host, list) ? REQUEST.listed : REQUEST.other;
}

/** The engine's blocked-URL patterns for a page on `pageHost` (empty when switched off, allowed, or a listed site). */
export function patternsFor(pageHost, { on = true, allowed = false, list = AD_HOSTS } = {}) {
  return list.filter((h) => stopRequest(requestKind(`x.${h}`, pageHost, list), on ? 1 : 0, allowed ? 1 : 0) === 1)
    .flatMap((h) => [`*://${h}/*`, `*://*.${h}/*`]);
}
