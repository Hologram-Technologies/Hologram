// One origin per holospace (the owner's decision, 2026-11-22): a holospace's page runs at its own origin,
// so the browser itself keeps one holospace's storage, IDE and app from another's.
//
// The origin is the app's BLAKE3 label as a DNS name: its 32 bytes in lowercase base32 (RFC 4648, no
// padding), 52 characters, which fits a DNS label (at most 63; the hex form is 64), under the domain the
// shell is published at. The domain must not be on the Public Suffix List and must serve every subdomain
// the same files. It is a setting (origin.json at the shell's root, { domain }); with none, every holospace
// shares the shell's origin, as before.
//
// The answers come from the LexLean model, projected to certified rust-std and compiled to origin.wasm.
// This file maps strings, null and throws. Unicode toLowerCase and the browser URL parser stay here, so
// callers keep the same answers. The handwritten encoding that this replaces is in git at origin/main.
import { loadModule } from "./wasm-load.mjs";

const module = await loadModule(new URL("./origin.wasm", import.meta.url), "blake3:84bd5e167e95cd9aa5d1b00242f3e23fbf1dadbbd85d7c7cf71c663c8e6a6896");
const encode = new TextEncoder();
const decode = new TextDecoder();
const bytesOf = (value) => (value instanceof Uint8Array ? value : encode.encode(String(value ?? "")));
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
const tagged = (out) => ({ tag: out[0], rest: out.subarray(1) });

/** Lowercase base32 of bytes, unpadded. */
export function base32(bytes) {
  return decode.decode(module.call("origin_base32", module.put(0, bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes))));
}

/** The bytes of a lowercase, unpadded base32 string, or null when it is not one. */
export function fromBase32(text) {
  if (typeof text !== "string") return null;
  const answer = tagged(module.call("origin_from_base32", module.put(0, encode.encode(text))));
  return answer.tag === 0 ? answer.rest : null;
}

/** A domain as a host name takes it: lowercase letters, digits, hyphens and dots, at least one label. */
export function domainOf(domain) {
  const name = String(domain ?? "").toLowerCase();
  const answer = tagged(module.call("origin_domain_of", module.put(0, encode.encode(name))));
  if (answer.tag !== 0) refuse("origin.domain", `${JSON.stringify(domain)} is not a domain`);
  return decode.decode(answer.rest);
}

/** The host name of an app's holospace under `domain`: base32 of the label's bytes, then the domain. */
export function hostOf(label, domain) {
  const probe = tagged(module.call("origin_host_of", module.put(0, bytesOf(label)), module.put(1, encode.encode("localhost"))));
  if (probe.tag !== 0) refuse("origin.label", `${JSON.stringify(label)} is not a BLAKE3 label`);
  const named = domainOf(domain);
  const answer = tagged(module.call("origin_host_of", module.put(0, bytesOf(label)), module.put(1, encode.encode(named))));
  if (answer.tag !== 0) refuse(decode.decode(answer.rest), `${JSON.stringify(domain)} is not a domain`);
  return decode.decode(answer.rest);
}

/** The label a host name names under `domain`, or null when it names none (the domain itself, or another name). */
export function labelOfHost(hostname, domain) {
  const named = domainOf(domain);
  const answer = tagged(module.call("origin_label_of_host", module.put(0, encode.encode(String(hostname).toLowerCase())), module.put(1, encode.encode(named))));
  return answer.tag === 0 ? decode.decode(answer.rest) : null;
}

/**
 * Where this page should be, given the shell's setting: null when it is already at the app's own origin
 * (or no domain is set), else the address to go to. `here` is the page's URL; `label` the app's.
 */
export function placeOf(here, label, domain) {
  if (!domain) return null;
  const url = new URL(here);
  const host = hostOf(label, domain);
  if (url.hostname === host) return null;
  url.hostname = host;
  return url.href;
}
