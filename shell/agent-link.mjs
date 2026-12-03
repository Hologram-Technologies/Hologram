// Deeplinks (docs/HOLO-BUILD-PLAN.md, step 2.3; Cursor's reference/deeplinks): a link that carries a prompt, a rule,
// a command, an MCP server or a plugin, and what following one may add.
//
// The decision is not made here. `decide({ kind, source, size, consent })` gives add, ask or refuse: the `link`
// word's answer (HK-78, provisional; its rule table is written and waits to be placed in the agent kernel, and
// `linkTable` below is that table until it is). This file is the body:
//   - a link is read from the page's own address only; text a model or a tool produced is never followed as a link
//   - what it carries is at most 10,000 characters, counted after decoding
//   - nothing is added before the person says yes in the shell's own UI, and they are shown exactly what would be
//     added. A link the word refuses is never put to them at all.
//   - a prompt link fills the message box and sends nothing: sending stays the person's own act
// The link is read from the fragment (after #), which a browser does not send to the server.
export const LINK_MOST = 10000;
export const LINK_KINDS = Object.freeze(["prompt", "rule", "command", "server", "plugin"]);
const NAME = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$/;

/** The link word's rule table as written (HK-78, provisional): four rules, otherwise add. */
export const linkTable = async ({ source, size, consent }) => (source === "model" || source === "tool" ? "refuse" : size === "over" ? "refuse" : consent === "no" ? "ask" : "add");

/**
 * A link, read from an address: this page's own form, `#link=<kind>&name=…&text=…&config=…`, or Cursor's
 * (`cursor://anysphere.cursor-deeplink/prompt?text=…`, `/command?name=…&text=…`, `/rule?name=…&text=…`,
 * `/mcp/install?name=…&config=<base64 JSON>`, and the same paths under https://cursor.com/link/).
 * Gives null where the address carries no link, { invalid: why } where it carries one that cannot be read, or
 * { kind, name, text, config, chars }: `config` is a server's settings as an object, `chars` what the link carries.
 */
export function parseLink(address) {
  const given = String(address ?? "");
  let kind = null, q = null;
  const hash = given.includes("#") ? given.slice(given.indexOf("#") + 1) : given.startsWith("link=") ? given : null;
  if (hash !== null && /(^|&)link=/.test(hash)) {
    q = new URLSearchParams(hash);
    kind = q.get("link");
  } else {
    const cursor = /^(?:cursor:\/\/anysphere\.cursor-deeplink|https:\/\/(?:www\.)?cursor\.com\/link)\/(prompt|command|rule|mcp\/install)\?(.*)$/.exec(given);
    if (!cursor) return null;
    kind = cursor[1] === "mcp/install" ? "server" : cursor[1];
    q = new URLSearchParams(cursor[2]);
  }
  if (!LINK_KINDS.includes(kind)) return { invalid: "not a kind of link this holospace knows" };
  const name = (q.get("name") ?? "").trim();
  const text = q.get("text") ?? "";
  const raw = q.get("config") ?? "";
  const chars = name.length + text.length + raw.length;
  // Counted before anything else is done with it: a link over the limit is not decoded further.
  if (chars > LINK_MOST) return { kind, name: "", text: "", config: null, chars };
  if (kind !== "prompt" && !NAME.test(name)) return { invalid: "a link of this kind needs a plain name" };
  if ((kind === "prompt" || kind === "rule" || kind === "command") && text.trim() === "") return { invalid: "the link carries no text" };
  let config = null;
  if (kind === "server") {
    // JSON as it is, or Cursor's form: the same JSON in base64.
    const json = (text) => { try { return { value: JSON.parse(text) }; } catch { return null; } };
    let read = json(raw);
    if (!read) { try { read = json(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(raw.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))); } catch { read = null; } }
    if (!read) return { invalid: "the server's settings are not readable" };
    config = read.value;
    if (config === null || typeof config !== "object" || Array.isArray(config)) return { invalid: "the server's settings are not an object" };
  }
  return { kind, name, text, config, chars };
}

/** What following a link would add, in words for the person to read before they say yes. */
export function describeLink(link) {
  if (link.kind === "prompt") return { title: "Put this text in the message box?", detail: link.text, note: "Nothing is sent until you send it." };
  if (link.kind === "rule") return { title: `Add the rule "${link.name}" to this project?`, detail: link.text, note: "A rule is read by the agent on every request." };
  if (link.kind === "command") return { title: `Add the command /${link.name} to this project?`, detail: link.text, note: "A command is a prompt you run by its name." };
  if (link.kind === "server") return { title: `Add the MCP server "${link.name}"?`, detail: JSON.stringify(link.config, null, 2), note: "It is added with no permission: each of its tools asks until you class it." };
  return { title: `Add the plugin "${link.name}"?`, detail: link.text, note: "" };
}

/**
 * Follow a link. `source` is where it was read ("address": this page's own; "model" or "tool": text one produced).
 * `consent(link, words)` asks the person in the shell's own UI and gives true or false. `add` maps a kind to the
 * function that adds it; a kind with none is not offered. Gives { outcome, kind }: added, declined, refused (and
 * why), invalid, or unsupported.
 */
export async function followLink({ link, source = "address", decide = linkTable, consent, add = {} }) {
  if (link === null || link === undefined) return { outcome: "none" };
  if (link.invalid) return { outcome: "invalid", why: link.invalid };
  const size = link.chars > LINK_MOST ? "over" : "within";
  const facts = { kind: link.kind, source, size };
  // Asked first as the person has not said yes: a link the word refuses outright is never put to them.
  const first = await decide({ ...facts, consent: "no" });
  if (first === "refuse") return { outcome: "refused", kind: link.kind, why: source !== "address" ? "a link is followed only from the page's own address" : `a link carries at most ${LINK_MOST.toLocaleString("en-US")} characters` };
  if (typeof add[link.kind] !== "function") return { outcome: "unsupported", kind: link.kind };
  if (first !== "ask" && first !== "add") return { outcome: "refused", kind: link.kind, why: `the link word answered ${first}` };
  const yes = first === "add" ? true : (await consent(link, describeLink(link))) === true;
  if (!yes) return { outcome: "declined", kind: link.kind };
  if ((await decide({ ...facts, consent: "yes" })) !== "add") return { outcome: "refused", kind: link.kind, why: "the link word did not answer add" };
  await add[link.kind](link);
  return { outcome: "added", kind: link.kind };
}
