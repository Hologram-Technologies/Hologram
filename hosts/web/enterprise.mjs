// Enterprise requests, private through a public place. A person's request is sealed in their browser to the Hologram
// team's public key, then opened as a GitHub issue that holds only the sealed text: anyone can see a request was made,
// only the team can read it. The team answers by inviting the person to a private repository, where onboarding goes
// on. Nothing reaches a server of ours; the browser's own Web Crypto does the sealing.
//
// Sealing (an ECIES): a fresh P-256 key pair for each request, ECDH with the team's key, HKDF-SHA-256 to an AES-GCM
// key, the request encrypted with a random nonce. The sealed text is `hologram-sealed:1:` and the base64url of
// { epk, iv, ct }. The team opens it with `node hosts/web/enterprise/open.mjs <private key file> <issue text>`.

/** The Hologram team's public key for enterprise requests. Its private half never enters this repository. */
export const TEAM_KEY = Object.freeze({ kty: "EC", crv: "P-256", x: "6r6sqr62ar56nbmQTF85GTN-3fueh4U2dw_KnWdWYts", y: "N0fLwdTnlGG7cHJoyWkD_RCI69bJUjsrXRwLnk6LAPI" });
export const REPOSITORY = "Hologram-Technologies/holospace";
const PREFIX = "hologram-sealed:1:";
const INFO = new TextEncoder().encode("hologram/enterprise-request/1");
const subtle = globalThis.crypto.subtle;

const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (text) => Uint8Array.from(atob(String(text).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function aesKey(privateKey, publicKey, salt) {
  const shared = await subtle.deriveBits({ name: "ECDH", public: publicKey }, privateKey, 256);
  const base = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: INFO }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

/** Seal `text` to `teamKey` (a P-256 public JWK). Gives the sealed text. */
export async function seal(text, teamKey = TEAM_KEY) {
  const team = await subtle.importKey("jwk", { ...teamKey, ext: true }, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const mine = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const epk = await subtle.exportKey("jwk", mine.publicKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const salt = new TextEncoder().encode(`${epk.x}.${epk.y}`);
  const key = await aesKey(mine.privateKey, team, salt);
  const ct = await subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  return PREFIX + b64u(new TextEncoder().encode(JSON.stringify({ epk: { x: epk.x, y: epk.y }, iv: b64u(iv), ct: b64u(ct) })));
}

/** Open sealed text with the team's private JWK. Throws when it was not sealed to that key, or was changed. */
export async function open(sealed, privateJwk) {
  const at = String(sealed).indexOf(PREFIX);
  if (at < 0) throw new Error("no sealed request in that text");
  const body = String(sealed).slice(at + PREFIX.length).match(/^[\w-]+/)?.[0] ?? "";
  const { epk, iv, ct } = JSON.parse(new TextDecoder().decode(unb64u(body)));
  const team = await subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: privateJwk.x, y: privateJwk.y, d: privateJwk.d, ext: true }, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const theirs = await subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: epk.x, y: epk.y, ext: true }, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const key = await aesKey(team, theirs, new TextEncoder().encode(`${epk.x}.${epk.y}`));
  return new TextDecoder().decode(await subtle.decrypt({ name: "AES-GCM", iv: unb64u(iv) }, key, unb64u(ct)));
}

/** The request as the team reads it, from the form's fields. */
export function requestText({ organisation, name, contact, size, needs, github }) {
  return [
    `Organisation: ${organisation}`,
    `Name: ${name}`,
    `Contact: ${contact}`,
    `Team size: ${size || "not given"}`,
    `GitHub: ${github || "not given"}`,
    "",
    String(needs ?? "").trim(),
  ].join("\n");
}

/** The GitHub address that opens a new issue holding the sealed request, and nothing readable. */
export function issueAddress(sealed, repository = REPOSITORY) {
  const url = new URL(`https://github.com/${repository}/issues/new`);
  url.searchParams.set("title", "Enterprise request (sealed)");
  url.searchParams.set("labels", "enterprise");
  url.searchParams.set("body", [
    "This request is sealed to the Hologram team's key: only the team can read it. Press **Submit new issue** to send it.",
    "The team will reply here and invite you to a private repository, where onboarding continues privately.",
    "",
    "```",
    sealed,
    "```",
  ].join("\n"));
  return url.href;
}

/** The form on the page: seal the fields and open GitHub with the sealed request. */
export function startEnterprise() {
  const $ = (id) => document.getElementById(id);
  const form = $("enterprise-form");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form).entries());
    $("enterprise-status").textContent = "Sealing…";
    try {
      const address = issueAddress(await seal(requestText(fields)));
      window.open(address, "_blank", "noopener");
      $("enterprise-status").textContent = "Sealed. On GitHub, press Submit new issue to send it.";
      form.reset();
    } catch {
      $("enterprise-status").textContent = "This browser couldn't seal the request. Try another browser.";
    }
  });
}
