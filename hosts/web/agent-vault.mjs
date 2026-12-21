// The vault (docs/CURSOR-PARITY.md 1.2, HK-23, HK-24): a person's provider keys and tokens, sealed, used only by the
// code that holds them, for the host each was granted for.
//
// This module runs inside the secret worker (secret-worker.mjs), on the shell's origin (D9), where no IDE, extension,
// View or app code runs. A secret is sealed under an AES-GCM key the worker makes once, non-extractable, so not even
// this code can export it; the sealed bytes and the key are kept in `storage` (IndexedDB in the worker). A secret is
// opened only inside `fetch`, after the agent kernel's egress word chose the path and its secret word allowed the
// attach, and goes straight into the request's header. Nothing here returns a secret except `reveal`, which the
// secret word allows only to the person, on a yes given just now in the shell's own UI.

const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;
const HOST = /^[a-z0-9.-]+(?::\d{1,5})?$/;
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/;
const PRINCIPALS = ["worker", "person", "page", "ide", "extension", "view", "model", "tool", "mcp"];

import { ask, settle } from "./agent-kernel.mjs";

/**
 * `storage`: { get(key), set(key, value), delete(key) } holding structured-cloneable values (a CryptoKey included).
 * `fetch`: the worker's fetch. `relays`: { host: relay URL prefix } the person enabled.
 */
export function createVault({ kernels, storage, crypto = globalThis.crypto, fetch = globalThis.fetch, relays = {} }) {
  async function sealKey() {
    let key = await storage.get("vault/key");
    if (!key) {
      key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      await storage.set("vault/key", key);
    }
    return key;
  }

  /**
   * Keeps a secret for `host` (and paths starting with `route`), sent in `header` (with `prefix`, e.g. "Bearer ").
   * Only the shell's own grant UI calls this, on the person's word. `cors` records whether the host answers browsers.
   */
  async function grant({ name, host, route = "/", header, prefix = "", value, cors = true }) {
    if (!NAME.test(name ?? "")) refuse("vault.name", `${JSON.stringify(name)} is not a secret's name`);
    if (!HOST.test(host ?? "")) refuse("vault.host", `${JSON.stringify(host)} is not a host`);
    if (typeof header !== "string" || !/^[A-Za-z0-9-]+$/.test(header)) refuse("vault.header", "a secret goes in one named header");
    if (typeof value !== "string" || value === "") refuse("vault.value", "a secret has a value");
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(`${name}\n${host}`) }, await sealKey(), enc.encode(value)));
    await storage.set(`vault/secret/${name}`, { name, host, route, header, prefix, iv, sealed, cors: Boolean(cors) });
    return { name, host, route, header };
  }

  /**
   * Grants a host with no secret (an MCP server or docs site the person allows): `send` reaches it, decided by the
   * egress word, with nothing attached.
   */
  async function grantHost({ name, host, route = "/", cors = true }) {
    if (!NAME.test(name ?? "")) refuse("vault.name", `${JSON.stringify(name)} is not a grant's name`);
    if (!HOST.test(host ?? "")) refuse("vault.host", `${JSON.stringify(host)} is not a host`);
    await storage.set(`vault/secret/${name}`, { name, host, route, header: null, prefix: "", iv: null, sealed: null, cors: Boolean(cors) });
    return { name, host, route, header: null };
  }

  async function revoke(name) { await storage.delete(`vault/secret/${name}`); }

  /** What is held: names, hosts, routes and headers; never a value. */
  async function list(names) {
    const out = [];
    for (const name of names) { const s = await storage.get(`vault/secret/${name}`); if (s) out.push({ name: s.name, host: s.host, route: s.route, header: s.header }); }
    return out;
  }

  async function open(record) {
    return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: record.iv, additionalData: enc.encode(`${record.name}\n${record.host}`) }, await sealKey(), record.sealed));
  }

  /** The value, only when the secret word allows it: to the person, on a fresh yes. */
  async function reveal(name, { principal, consent = false }) {
    const record = await storage.get(`vault/secret/${name}`) ?? refuse("vault.missing", `no secret ${name}`);
    if (record.sealed === null) refuse("vault.missing", `${name} holds no secret`);
    const answer = await ask(kernels, "secret", { principal: PRINCIPALS.includes(principal) ? principal : "?", action: "reveal", host: "granted", consent: consent ? "fresh" : "none" });
    await settle(answer, ["allow"], () => ["vault.refused", `the secret word answered ${answer} to a reveal for ${principal}`, { answer }]);
    return open(record);
  }

  /**
   * Sends `url` with `init`, secret `name` in its header, when both words allow it. `principal` is who asks the worker
   * to send it ("worker" for the shell's own agent loop; anything relayed from elsewhere names its own). `pack` is the
   * most private class the body carries ("none", "open", "private", "local"). Gives { response, path } where path is
   * "direct" or "relay".
   */
  async function send(name, url, init = {}, { principal = "worker", pack = "none" } = {}) {
    const record = await storage.get(`vault/secret/${name}`) ?? refuse("vault.missing", `no secret ${name}`);
    const target = new URL(url);
    const loopback = LOOPBACK.test(target.host);
    const matches = target.host === record.host && target.pathname.startsWith(record.route);
    const egress = await ask(kernels, "egress", {
      host: loopback ? "loopback" : matches ? "granted" : "ungranted",
      scheme: target.protocol === "https:" ? "https" : target.protocol === "http:" ? "http" : "?",
      cors: record.cors ? "yes" : "no", relay: relays[target.host] ? "enabled" : "none", pack,
    });
    if (egress !== "direct" && egress !== "relay") refuse("vault.egress", `the egress word answered ${egress} for ${target.host}`, { answer: egress });
    if (record.sealed === null) {
      const headers = new Headers(init.headers ?? {});
      for (const h of ["authorization", "x-api-key", "x-goog-api-key"]) if (headers.has(h)) refuse("vault.header", `${h} is set by the vault only`);
      const sent = egress === "relay" ? `${relays[target.host]}${target.host}${target.pathname}${target.search}` : target.href;
      return { response: await fetch(sent, { ...init, headers, credentials: "omit", referrerPolicy: "no-referrer" }), path: egress };
    }
    const attach = await ask(kernels, "secret", { principal: PRINCIPALS.includes(principal) ? principal : "?", action: "attach", host: matches ? "granted" : "other", consent: "none" });
    if (attach !== "allow") refuse("vault.refused", `the secret word answered ${attach} to an attach for ${principal}`, { answer: attach });
    const headers = new Headers(init.headers ?? {});
    for (const h of ["authorization", "x-api-key", "x-goog-api-key", record.header.toLowerCase()]) if (headers.has(h)) refuse("vault.header", `${h} is set by the vault only`);
    headers.set(record.header, record.prefix + await open(record));
    const sent = egress === "relay" ? `${relays[target.host]}${target.host}${target.pathname}${target.search}` : target.href;
    const response = await fetch(sent, { ...init, headers, credentials: "omit", referrerPolicy: "no-referrer" });
    return { response, path: egress };
  }

  return Object.freeze({ grant, grantHost, revoke, list, reveal, send });
}

/** A storage over a Map, for tests and a worker without IndexedDB (nothing kept across a reload). */
export function memoryStorage(map = new Map()) {
  return { get: async (k) => map.get(k), set: async (k, v) => { map.set(k, v); }, delete: async (k) => { map.delete(k); }, map };
}
