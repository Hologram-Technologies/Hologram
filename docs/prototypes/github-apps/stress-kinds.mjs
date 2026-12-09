// usage: node stress-kinds.mjs [owner/repo ...]     (writes stress/kinds.json)
// For the gap survey only. Reads complex public repositories over the git route and applies the kept rules to each:
// what kind the rules call it, which lane the model sends it to, whether its own plan check holds, and for the ones
// no rule recognises, what is in the repository that a rule could have used. Runs nothing from any repository.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readRepositoryGit } from "./git-read.mjs";
import { facts } from "./import.mjs";
import { openRules } from "./decide.mjs";
const here = (p) => fileURLToPath(new URL(p, import.meta.url)), load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const pinned = JSON.parse(readFileSync(here("./example/rules-once.json"), "utf8")), decide = await openRules(new Uint8Array(readFileSync(here("./rules.projected.mjs"))), pinned.code, load);
const KINDS = ["not recognised", "static web app", "Node app with a build", "Node server", "Rust program", "Go program", "Python program", "Dockerfile", "compose file", "C or make program", "shell program"], LANES = ["refused", "tab", "Node in the tab", "Linux machine"];
const LIST = process.argv.length > 2 ? process.argv.slice(2) : `chvin/react-tetris ahfarmer/calculator gothinkster/react-redux-realworld-example-app vuejs/vue-hackernews-2.0 sveltejs/realworld
excalidraw/excalidraw usememos/memos louislam/uptime-kuma heroku/node-js-getting-started typicode/json-server http-party/http-server vercel/serve
expressjs/express lodash/lodash prettier/prettier electron/electron-quick-start mozilla/pdf.js jgraph/drawio tastejs/todomvc
ohmyzsh/ohmyzsh pallets/flask tiangolo/full-stack-fastapi-template streamlit/streamlit-example httpie/cli psf/black ytdl-org/youtube-dl pygame/pygame jupyter/notebook
gogs/gogs caddyserver/caddy golang/example BurntSushi/ripgrep sharkdp/bat denoland/deno tauri-apps/tauri
nginx/nginx redis/redis jqlang/jq sqlite/sqlite docker/awesome-compose nextcloud/all-in-one n8n-io/n8n
WordPress/WordPress laravel/laravel rails/rails spring-projects/spring-petclinic dotnet/eShop flutter/gallery
bradtraversy/vanillawebprojects bradtraversy/50projects50days tholman/elevator.js mdn/dom-examples mdn/web-dictaphone leereilly/games tobiasahlin/SpinKit Couchfriends/breakout straker/endless-runner-html5-game mdn/violent-theremin
bartaz/impress.js hakimel/reveal.js alexnisnevich/untrusted doublespeakgames/adarkroom`.split(/\s+/).filter((a) => /^[\w.-]+\/[\w.-]+$/.test(a));
const within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms))]);
const hint = (files) => { const has = (re) => files.filter((f) => re.test(f.path)).length, top = [...new Set(files.map((f) => f.path.split("/")[0]))].slice(0, 14);
  return { indexHtml: files.filter((f) => /(^|\/)index\.html$/.test(f.path)).map((f) => f.path).slice(0, 5), html: has(/\.html?$/), php: has(/\.php$/), ruby: has(/\.rb$|(^|\/)Gemfile$/), java: has(/\.java$|pom\.xml$|build\.gradle/), csharp: has(/\.cs$|\.csproj$/), dart: has(/\.dart$|pubspec\.yaml$/), cpp: has(/\.(cpp|cc|cxx)$|CMakeLists\.txt$/), top }; };
mkdirSync(here("./stress/"), { recursive: true }); const rows = [];
for (const address of [...new Set(LIST.map((a) => a.toLowerCase()))]) {
  const t = performance.now();
  try {
    const got = await within(readRepositoryGit(address), 60000), bytes = got.files.reduce((n, f) => n + f.bytes.length, 0);
    const f = facts(got.files, got.repo), read = decide(f, { ...got, manifest: got.manifestKappa, entry: f.shellEntry ?? f.entry ?? "index.html", memory: 2048, disk: 1536 });
    const row = { address, kind: KINDS[read.app.kind], lane: LANES[read.app.lane], sound: read.sound, hosts: read.hosts, steps: read.plan.map((s) => `${s.step} ${s.fields.join(" ")}`.trim()), files: got.files.length, bytes, readMs: Math.round(performance.now() - t) };
    if (read.app.kind === 0) row.hint = hint(got.files);
    rows.push(row); console.log(`${address}: ${row.kind} -> ${row.lane}${row.sound ? "" : " (plan not sound)"}; ${row.files} files, ${(bytes / 1048576).toFixed(1)} MB, ${row.readMs} ms`);
  } catch (error) { rows.push({ address, failed: String(error?.message ?? error).slice(0, 120), readMs: Math.round(performance.now() - t) }); console.log(`${address}: failed: ${String(error?.message ?? error).slice(0, 120)}`); }
}
writeFileSync(here("./stress/kinds.json"), JSON.stringify({ made: new Date().toISOString(), rows }, null, 1));
const count = {}; for (const r of rows) { const k = r.failed ? "could not be read" : `${r.kind} -> ${r.lane}`; count[k] = (count[k] ?? 0) + 1; } console.log(JSON.stringify(count, null, 1));
process.exit(0);
