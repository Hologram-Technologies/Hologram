// Builds the index of boot splashes a person can choose from: plymouth/themes.json, and one manifest for each theme
// in plymouth/themes/. Nothing here is drawn or guessed: every entry is read from its repository at one pinned
// commit, with its licence as GitHub reports it, and each file is named by its git blob id, so the bytes a page
// later fetches can be checked before they are shown or kept (plymouth-themes.mjs).
//
//   GITHUB_TOKEN=... node plymouth/index.mjs            adi1090x/plymouth-themes and every repository of the topics
//   GITHUB_TOKEN=... node plymouth/index.mjs --only adi1090x/plymouth-themes
//
// A theme is listed when its folder has a .plymouth file. `plays` says where it can be shown:
//   "page"   the page's player draws it too (plymouth.mjs): a script theme of progress-N frames, or two-step frames
//   "linux"  only plymouthd draws it (any other plugin or script); it is listed for the Linux boot and not previewed
// A repository with no licence GitHub recognises is listed with its themes withheld: nothing of it is offered.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

const TOPICS = ["plymouth", "plymouth-theme", "plymouth-themes"];
const FIRST = "adi1090x/plymouth-themes";
const token = process.env.GITHUB_TOKEN;
const api = async (path) => {
  const answer = await fetch(`https://api.github.com/${path}`, { headers: { accept: "application/vnd.github+json", ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  if (!answer.ok) throw Object.assign(new Error(`${path} answered ${answer.status}`), { status: answer.status });
  return answer.json();
};
const raw = async (repo, commit, path, range) => {
  const answer = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/${path.split("/").map(encodeURIComponent).join("/")}`, range ? { headers: { range } } : {});
  if (!answer.ok) throw new Error(`${repo}/${path} answered ${answer.status}`);
  return new Uint8Array(await answer.arrayBuffer());
};
const keyFile = (text) => { const out = {}; let group = null; for (const line of text.split(/\r?\n/)) { const g = /^\[(.+)\]$/.exec(line.trim()); if (g) { group = out[g[1]] = {}; continue; } const kv = /^([^#=]+?)\s*=\s*(.*)$/.exec(line); if (kv && group) group[kv[1].trim()] = kv[2].trim(); } return out; };
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

/** The themes of one repository at its head commit: [{ id, name, ... }], and what was withheld and why. */
async function themesOf(full) {
  const repo = await api(`repos/${full}`);
  const about = { repo: full, licence: repo.license?.spdx_id && repo.license.spdx_id !== "NOASSERTION" ? repo.license.spdx_id : null, stars: repo.stargazers_count, pushed: repo.pushed_at?.slice(0, 10) ?? null, description: (repo.description ?? "").slice(0, 200) };
  const commit = (await api(`repos/${full}/commits/${encodeURIComponent(repo.default_branch)}`)).sha;
  const tree = await api(`repos/${full}/git/trees/${commit}?recursive=1`);
  if (tree.truncated) return { ...about, commit, themes: [], withheld: "its tree is too large to read whole" };
  const files = tree.tree.filter((e) => e.type === "blob");
  const keyFiles = files.filter((e) => e.path.endsWith(".plymouth"));
  if (!about.licence) return { ...about, commit, themes: [], withheld: keyFiles.length ? "no licence GitHub recognises" : "no theme found" };
  const themes = [];
  for (const key of keyFiles.slice(0, 200)) {
    const dir = key.path.includes("/") ? key.path.slice(0, key.path.lastIndexOf("/")) : "";
    const inside = files.filter((e) => (dir ? e.path.startsWith(`${dir}/`) : true) && !e.path.slice(dir ? dir.length + 1 : 0).includes("/"));
    const named = (e) => e.path.slice(dir ? dir.length + 1 : 0);
    let head;
    try { head = keyFile(new TextDecoder().decode(await raw(full, commit, key.path))); } catch { continue; }
    const theme = head["Plymouth Theme"] ?? {};
    const module = theme.ModuleName ?? "";
    const script = module === "script" ? inside.find((e) => named(e) === String(head.script?.ScriptFile ?? "").split("/").pop()) : null;
    const frames = (prefix) => inside.filter((e) => new RegExp(`^${prefix}-?\\d+\\.png$`).test(named(e))).sort((a, b) => Number(/(\d+)\.png$/.exec(a.path)[1]) - Number(/(\d+)\.png$/.exec(b.path)[1]));
    const progress = frames("progress"), throbber = frames("throbber");
    let plays = "linux";
    if (module === "two-step" && (progress.length || throbber.length)) plays = "page";
    if (module === "script" && script && progress.length) {
      // The page plays one form of script and refuses the rest unread: one sprite cycling progress-N.
      if (/Image\(\s*"progress-"\s*\+/.test(new TextDecoder().decode(await raw(full, commit, script.path)))) plays = "page";
    }
    const shown = plays === "page" ? (progress.length ? progress : throbber) : [];
    let size = null;
    if (shown.length) { try { const h = await raw(full, commit, shown[0].path, "bytes=0-31"); const v = new DataView(h.buffer); if (v.getUint32(12) === 0x49484452) size = [v.getUint32(16), v.getUint32(20)]; } catch { /* left unknown */ } }
    themes.push({
      id: slug(`${full.split("/")[0]}-${dir.split("/").pop() || full.split("/")[1]}`), name: String(theme.Name ?? named(key).replace(/\.plymouth$/, "")).slice(0, 80), dir, module, plays,
      frames: shown.length, size, bytes: inside.reduce((n, e) => n + (e.size ?? 0), 0),
      // Every file of the theme by its git blob id: what plymouthd needs, and what the page checks.
      files: Object.fromEntries(inside.map((e) => [named(e), [e.sha, e.size ?? 0]])),
    });
  }
  return { ...about, commit, themes, ...(themes.length ? {} : { withheld: "no theme found" }) };
}

const only = process.argv.includes("--only") ? [process.argv[process.argv.indexOf("--only") + 1]] : null;
const repos = new Set(only ?? [FIRST]);
if (!only) for (const topic of TOPICS) for (let page = 1; page <= 4; page += 1) {
  const found = await api(`search/repositories?q=topic:${topic}&sort=stars&per_page=100&page=${page}`);
  for (const r of found.items) if (!r.fork && !r.archived) repos.add(r.full_name);
  if (found.items.length < 100) break;
}
const out = new URL("./themes/", import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const sources = [], listed = [], seen = new Set();
for (const full of repos) {
  let source;
  try { source = await themesOf(full); } catch (error) { sources.push({ repo: full, themes: 0, withheld: `not read: ${error.message}` }); continue; }
  for (const theme of source.themes) {
    let id = theme.id; for (let n = 2; seen.has(id); n += 1) id = `${theme.id}-${n}`;
    seen.add(id);
    writeFileSync(new URL(`${id}.json`, out), `${JSON.stringify({ id, name: theme.name, repo: source.repo, commit: source.commit, licence: source.licence, dir: theme.dir, module: theme.module, plays: theme.plays, size: theme.size, files: theme.files })}\n`);
    listed.push({ id, name: theme.name, repo: source.repo, licence: source.licence, module: theme.module, plays: theme.plays, frames: theme.frames, size: theme.size, kb: Math.round(theme.bytes / 1024) });
  }
  sources.push({ repo: source.repo, commit: source.commit, licence: source.licence, stars: source.stars, pushed: source.pushed, themes: source.themes.length, ...(source.withheld ? { withheld: source.withheld } : {}) });
  console.error(`${full}: ${source.themes.length} themes${source.withheld ? ` (${source.withheld})` : ""}`);
}
listed.sort((a, b) => (a.repo === FIRST ? 0 : 1) - (b.repo === FIRST ? 0 : 1) || a.id.localeCompare(b.id));
writeFileSync(new URL("./themes.json", import.meta.url), `${JSON.stringify({ made: new Date().toISOString().slice(0, 10), sources, themes: listed }, null, 1)}\n`);
console.log(`${listed.length} themes from ${sources.filter((s) => s.themes > 0).length} repositories; ${listed.filter((t) => t.plays === "page").length} the page can play; ${sources.filter((s) => s.withheld).length} repositories withheld`);
