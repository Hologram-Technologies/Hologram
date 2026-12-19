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
 * `/services/mcp/install?name=…&config=<base64 JSON>`, and the same paths under https://cursor.com/link/).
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
    kind = cursor[1] === "services/mcp/install" ? "server" : cursor[1];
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

const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message) => { throw Object.assign(new Error(message), { code }); };
/** A link's name as a file's: lower case, spaces as hyphens, nothing that names a folder. */
export const slugOf = (name) => String(name).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 48);
export const RULES_DIR = ".cursor/rules";
export const COMMANDS_DIR = ".cursor/commands";

/** The commands a project carries (`.cursor/commands/<name>.md`, Cursor's own place), as [{ name: "/name", text }]. */
export async function projectCommands(workspace) {
  const entries = await workspace.readDirectory(COMMANDS_DIR).catch(() => []);
  const out = [];
  for (const entry of entries) {
    if (entry.dir || !/^[a-z0-9][a-z0-9._-]{0,47}\.md$/.test(entry.name)) continue;
    const text = dec.decode(await workspace.readFile(`${COMMANDS_DIR}/${entry.name}`)).trim();
    if (text) out.push({ name: `/${entry.name.slice(0, -3)}`, text: text.slice(0, LINK_MOST) });
  }
  return out;
}

/**
 * What adds each kind of link, for followLink's `add`. Nothing here is reached before the person's yes.
 *   fill(text)        puts a prompt in the message box
 *   workspace()       the open project's files as the person writes them, or null when no project is open
 *   settings          { read(), write(next), empty }: the agent's settings for the project, or the person's own
 *   changed(kind)     told after a rule, a command or a server was added
 * A rule and a command are files of the project, in Cursor's own places, written as the person; one that exists is
 * never overwritten. A server is added to the settings with no grant and no tool classed, so each of its tools is
 * refused or asked until the person classes it; a header a link carries is never kept (it may hold a secret someone
 * else chose), and a server that is a command to start cannot run in a browser.
 */
export function linkAdders({ fill, workspace = () => null, settings = null, changed = () => {} }) {
  const fileFor = async (dir, name, ext, text) => {
    const ws = workspace();
    if (!ws) refuse("link.project", "open a project first: this is added to a project's own files");
    const slug = slugOf(name);
    if (!slug) refuse("link.name", "the link's name is not one a file can carry");
    const path = `${dir}/${slug}${ext}`;
    if (await ws.stat(path).then(() => true, () => false)) refuse("link.exists", `this project already has ${path}`);
    await ws.writeFile(path, enc.encode(text), { create: true, overwrite: false });
    return path;
  };
  return {
    prompt: async (link) => { await fill(link.text); },
    rule: async (link) => { await fileFor(RULES_DIR, link.name, ".mdc", `---\ndescription: ${link.name.replace(/[\r\n]+/g, " ")} (added by a link)\nalwaysApply: true\n---\n\n${link.text.trim()}\n`); await changed("rule"); },
    command: async (link) => { await fileFor(COMMANDS_DIR, link.name, ".md", `${link.text.trim()}\n`); await changed("command"); },
    server: async (link) => {
      if (!settings) refuse("link.settings", "this page keeps no agent settings");
      const name = slugOf(link.name).replace(/[._]/g, "-").slice(0, 30);
      if (!name) refuse("link.name", "the link's name is not one a server can carry");
      if (typeof link.config?.command === "string") refuse("link.local", "this server is a command to start, which a browser cannot run; reach it through holospace-mcp-bridge");
      let url = null;
      try { url = new URL(String(link.config?.url ?? "")); } catch { refuse("link.server", "the server's settings name no address"); }
      if (url.protocol !== "https:") refuse("link.server", "only HTTPS servers are reached from a browser");
      if (url.username !== "" || url.password !== "") refuse("link.server", "a server's address from a link carries no name or password");
      url.search = ""; url.hash = ""; // a query or a fragment may hold a token someone else chose, as a header may
      const now = (await settings.read()) ?? settings.empty;
      if (!now) refuse("link.settings", "set up the agent's settings first");
      if ((now.mcp ?? []).some((m) => m.name === name)) refuse("link.exists", `a server named ${name} is already there`);
      await settings.write({ ...now, mcp: [...(now.mcp ?? []), { name, url: url.href, grant: "", classes: {}, tools: [] }] });
      await changed("server");
    },
  };
}
