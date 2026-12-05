// One catalogue for Q (docs/Q-HARNESS.md, section 10): the skills, MCP servers and plugins of Skillz and of the
// Hermes Agent marketplace, as one list of records (catalogue.json, written by tools/catalogue/build.py), searched by
// the words of what the person needs. Each record says plainly where it runs:
//   tab       a skill: instructions Q reads, added here in one click, pinned by commit (Skillz's also by its blob)
//   account   a hosted connector (Nous Research's portal): the person's account and key, added as a remote MCP server
//   bridge    a Hermes plugin that serves MCP: through holospace-mcp-bridge on the person's machine
//   machine   a Hermes plugin (Python): it needs the person's machine; it does not run in a tab
//   unplaced  named by the marketplace without where its files are: found, not added
// Adding a skill is the person's: the pinned SKILL.md is fetched (the egress word decides), held to its blob where its
// source gives one, and kept only as the extend word answers. Its text is data the person keeps; scripts in its
// package are never run here.

const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const words = (text) => String(text ?? "").toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*/g) ?? [];
const STOP = new Set(["a", "an", "the", "for", "to", "of", "and", "or", "in", "on", "with", "me", "my", "i", "find", "tool", "tools", "skill", "skills", "that", "can", "use", "want", "need", "something"]);

/** What a record is, said in one line: what it does, and where it runs. */
export function briefOf(r) {
  const where = { tab: "runs here: added in one click", account: "needs your account with its provider", bridge: "runs on your machine, through holospace-mcp-bridge", machine: "needs your machine; not in a tab", unplaced: "its files are not located: found, not added" }[r.runs] ?? r.runs;
  return { kind: r.kind, name: r.name, title: r.title, does: r.does, runs: r.runs, where, source: r.source, licence: r.licence, ...(r.why ? { why: r.why } : {}) };
}

/** The catalogue, its records read once by `load()`. */
export function openCatalogue({ load }) {
  let read = null;
  const all = async () => (read ??= Promise.resolve(load()).then((d) => (d?.schema === "hologram/catalogue/1" ? d : refuse("catalogue.form", "not a catalogue"))));

  /** The records that best fit `query`, best first: [brief]. `kind` narrows to skill, mcp or plugin; ones that run here first among equals. */
  async function search(query, { kind = null, most = 8 } = {}) {
    const want = [...new Set(words(query).filter((w) => !STOP.has(w)))];
    if (!want.length) return [];
    const order = { tab: 0, account: 1, bridge: 2, machine: 3, unplaced: 4 };
    const scored = [];
    for (const r of (await all()).records) {
      if (kind && r.kind !== kind) continue;
      const name = words(`${r.name} ${r.title}`), body = words(`${r.does} ${r.category ?? ""}`);
      let score = 0;
      for (const w of want) score += name.some((x) => x === w) ? 4 : name.some((x) => x.includes(w)) ? 2 : body.some((x) => x === w) ? 1 : body.some((x) => x.startsWith(w)) ? 0.5 : 0;
      if (score > 0) scored.push([score, r]);
    }
    scored.sort((a, b) => b[0] - a[0] || order[a[1].runs] - order[b[1].runs] || (a[1].name < b[1].name ? -1 : 1));
    return scored.slice(0, most).map(([, r]) => briefOf(r));
  }

  /** One record by kind and name. */
  async function find(kind, name) { return (await all()).records.find((r) => r.kind === kind && r.name === name) ?? null; }

  /** How many records, by kind and by where they run. */
  const counts = async () => (await all()).counts;
  return Object.freeze({ search, find, counts });
}

/** A file's git blob name (SHA-1 of "blob <size>\0" and its bytes): what Skillz pins a SKILL.md by. */
export async function gitBlob(bytes) {
  const head = enc.encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head); all.set(bytes, head.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** A SKILL.md's front matter description, folded or plain, in one line. */
export function descriptionOf(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return "";
  const d = /^description:[ \t]*(?:>-?|\|-?)?[ \t]*([\s\S]*?)(?=^\S|$(?![\s\S]))/m.exec(m[1]);
  return (d?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
}

/**
 * Fetches a catalogue skill's SKILL.md at its pinned commit, as the person asked: the egress word decides the request
 * (the person's Add is their grant for this one pinned file), the bytes are held to the record's blob when it names
 * one, and the extend word decides whether it is kept (origin: the person; pin: held, or differs). Gives
 * { answer, skill?: { name, source, commit, path, label, description }, text? }; `store` keeps the text by its label.
 */
export async function addSkill({ kernels, store, record, fetch = globalThis.fetch, privacy = "open", ask }) {
  if (record?.kind !== "skill" || record.runs !== "tab") refuse("catalogue.kind", `${record?.name ?? "this"} is not a skill that runs here: ${briefOf(record ?? {}).where}`);
  const url = `https://raw.githubusercontent.com/${record.repo}/${record.commit}/${record.path}`;
  const said = await ask(kernels, "egress", { host: "granted", scheme: "https", cors: "yes", relay: "none", pack: privacy === "local" ? "local" : "none" });
  if (said !== "direct") return { answer: `egress ${said}` };
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) return { answer: "missing", why: `${url} answered ${response.status}` };
  const bytes = new Uint8Array(await response.arrayBuffer());
  const pin = record.blob ? ((await gitBlob(bytes)) === record.blob ? "held" : "differs") : "held";
  const answer = await ask(kernels, "extend", { kind: "skill", origin: "user", pin, trust: "granted", reach: "within", proof: "unchecked", consent: "fresh" });
  if (answer !== "load") return { answer, why: pin === "differs" ? "the file is not the one its source pins" : null };
  const text = dec.decode(bytes);
  const { label } = await store.putBlob(bytes);
  return { answer, text, skill: { name: record.name, source: record.source, repo: record.repo, commit: record.commit, path: record.path, label, description: descriptionOf(text) || record.does } };
}
