// Writes the two files hosts read that are projections of Hub.Site, never edited: web/agent.txt, the guide the apex
// answers a bare `curl holohub.io` with (HK-33), and deploy/publish/policy.json, the signing policy the server checks
// a site root against (HK-57). With --check it writes nothing and exits 1 when either file differs from the model.
//
//   node tools/model/project.mjs [--check]
import { readFile, writeFile } from "node:fs/promises";

const HUB = new URL("../../../../model/network/hub/app/src/Hub/", import.meta.url);
const ROOT = new URL("../../", import.meta.url);

// The bytes a Bytes body spells: its string and hex literals, joined in order, as the appends join them.
function bytesOf(body) {
  const out = [];
  for (const m of body.matchAll(/"((?:[^"\\]|\\.)*)"|(?<![0-9A-Za-z])0x([0-9a-f]+)/g)) {
    if (m[1] !== undefined) out.push(Buffer.from(JSON.parse(`"${m[1]}"`), "utf8"));
    else out.push(Buffer.from(m[2], "hex"));
  }
  return Buffer.concat(out);
}

export async function screen(name) {
  const site = await readFile(new URL("Site.lex.tex", HUB), "utf8");
  const at = site.indexOf(`  name: ${name},\n`);
  if (at < 0) throw Object.assign(new Error(`Hub.Site has no ${name}`), { code: "model.missing" });
  const line = site.slice(at).split("\n").find((l) => l.startsWith("  body: "));
  return JSON.parse(bytesOf(line).toString("utf8"));
}

// Keys sorted at every depth, non-ASCII escaped, one space of indent: the form the policy file has always had.
const sortedJson = (v) => JSON.stringify(sort(v), null, 1).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
const sort = (v) => Array.isArray(v) ? v.map(sort)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v;

const files = [
  ["web/agent.txt", (await screen("screenHome")).guide.join("\n") + "\n"],
  ["deploy/publish/policy.json", sortedJson((await screen("screenModel")).trust.policy) + "\n"],
];
const check = process.argv.includes("--check");
let stale = 0;
for (const [path, text] of files) {
  const url = new URL(path, ROOT);
  const now = await readFile(url, "utf8").catch(() => null);
  if (now === text) continue;
  if (check) { console.error(`${path} is not the model's projection; run node tools/model/project.mjs`); stale += 1; }
  else await writeFile(url, text);
}
process.exit(stale ? 1 : 0);
