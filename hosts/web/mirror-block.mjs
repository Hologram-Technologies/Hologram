// mirror-block.mjs: the mirror's ad stopping, replaying the LexLean model browser/app/src/MirrorBlock.lex.tex
// (stopRequest, with its proved sentences: the page itself is never stopped; nothing is stopped when switched off or
// on a site the person allowed; only requests to a listed host are stopped). It is open about itself: the panel shows
// how many requests were stopped and offers to show the ads on that site. Nothing hides that requests were stopped,
// and nothing here touches a site's own content, paywall or access rules: a stopped request simply is not made.
//
// The list names hosts that serve advertising, written for this file. A host matches itself and its subdomains.
// The answers come from the LexLean model MirrorKind, projected to certified rust-std and compiled into origin.wasm.
// The handwritten classifier this replaces is in git at origin/main.
import { loadModule } from "./wasm-load.mjs";

const module = await loadModule(new URL("./origin.wasm", import.meta.url), "blake3:8f91972c9e0e9822903d5bdea5960c5d5c45c26e2333fa369e609d47d5e391b7");
const encode = new TextEncoder();

export const REQUEST = { page: 0, listed: 1, other: 2 };

export const AD_HOSTS = Object.freeze([
  "doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com", "googletagservices.com",
  "amazon-adsystem.com", "adnxs.com", "adsrvr.org", "criteo.com", "criteo.net", "taboola.com", "outbrain.com",
  "pubmatic.com", "rubiconproject.com", "openx.net", "casalemedia.com", "indexww.com", "moatads.com",
  "smartadserver.com", "teads.tv", "3lift.com", "sharethrough.com", "media.net", "bidswitch.net", "lijit.com",
  "gumgum.com", "adform.net", "serving-sys.com", "yieldmo.com", "adsafeprotected.com", "doubleverify.com",
  "revcontent.com", "mgid.com", "popads.net", "propellerads.com", "adroll.com", "ads-twitter.com", "zedo.com",
  "imasdk.googleapis.com", "brightline.tv",
]);

const listBytes = (list) => encode.encode(list.join("\n"));

/** The model's stopRequest: 1 stop it, 0 let it through. */
export function stopRequest(kind, on, allowed) {
  return module.call("stop_request", module.put(0, Uint8Array.of(kind)), module.put(1, Uint8Array.of(on)), module.put(2, Uint8Array.of(allowed)))[0];
}

/** The kind of a request to `host` from a page on `pageHost`: the page's own (same host or one of its own listed
 * family), to a listed host, or other. */
export function requestKind(host, pageHost, list = AD_HOSTS) {
  const named = String(host).toLowerCase();
  const page = String(pageHost ?? "").toLowerCase();
  return module.call("request_kind", module.put(0, encode.encode(named)), module.put(1, encode.encode(page)), module.put(2, listBytes(list)))[0];
}

/** The engine's blocked-URL patterns for a page on `pageHost` (empty when switched off, allowed, or a listed site). */
export function patternsFor(pageHost, { on = true, allowed = false, list = AD_HOSTS } = {}) {
  return list.filter((h) => stopRequest(requestKind(`x.${h}`, pageHost, list), on ? 1 : 0, allowed ? 1 : 0) === 1)
    .flatMap((h) => [`*://${h}/*`, `*://*.${h}/*`]);
}
