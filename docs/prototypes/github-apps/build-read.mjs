// usage: node build-read.mjs [owner/repo ...]     (writes stress/tobuild.json and stress/kappa/<hex>)
// For the build stress test. READS ONLY: each repository's files over git (no API limit), the rules applied to its
// facts. Nothing of a repository is run here. An app the rules call "web app with a build" has its source pieces kept
// by address, with the plan the rules give; build-stress.html then builds each one in the tab's builder origin.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { readRepositoryGit } from "./git-read.mjs";
import { facts } from "./import.mjs";
import { openRules } from "./decide.mjs";
import { KINDS } from "./model.mjs";
const here = (p) => new URL(p, import.meta.url), load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const pinned = JSON.parse(readFileSync(here("./example/rules-once.json"), "utf8")), decide = await openRules(new Uint8Array(readFileSync(here("./rules.projected.mjs"))), pinned.code, load);
const CANDIDATES = process.argv.length > 2 ? process.argv.slice(2) : `mdn/todo-react mdn/todo-vue ahfarmer/calculator chvin/react-tetris sveltejs/template solidjs/solid-todomvc
adrianhajdin/project_3D_developer_portfolio adrianhajdin/project_hoobank adrianhajdin/project_modern_ui_ux_restaurant adrianhajdin/project_modern_ui_ux_gpt3 adrianhajdin/project_crypto_app adrianhajdin/project_travel_advisor
michalsnik/aos antfu/vitesse-lite bradtraversy/react-crash-2021 bradtraversy/vue-crash-2021 bradtraversy/github-finder-app bradtraversy/feedback-app bradtraversy/house-marketplace bradtraversy/expense-tracker-react
gitname/react-gh-pages reduxjs/redux-essentials-example-app sveltejs/svelte-todomvc gothinkster/react-redux-realworld-example-app gothinkster/vue-realworld-example-app mutoe/vue3-realworld-example-app
gothinkster/angular-realworld-example-app solidjs/solid-realworld ed-roh/react-admin-dashboard cwackerfuss/react-wordle lynn/hello-wordl maciekt07/TodoApp satnaing/shadcn-admin
jgudo/ecommerce-react coreui/coreui-free-react-admin-template creativetimofficial/material-dashboard-react creativetimofficial/argon-dashboard-react drawdb-io/drawdb
alan2207/bulletproof-react excalidraw/excalidraw vuejs/create-vue-templates safak/react-admin-ui piotrwitek/react-redux-typescript-guide
vitejs/vite-plugin-vue ElMassimo/vite-plugin-image-presets tastejs/todomvc-app-template codesandbox/sandpack lukasbach/react-complex-tree
nicolaslopezj/simple-react-form themesberg/volt-react-dashboard devias-io/material-kit-react minimal-ui-kit/material-kit-react flatlogic/react-material-admin
dunky11/react-saas-template soumyajit4419/Portfolio saadpasta/developerFolio bchiang7/v4 tailwindtoolbox/Landing-Page`.split(/\s+/).filter((a) => /^[\w.-]+\/[\w.-]+$/.test(a));
const CAP = { files: 800, bytes: 30 * 1024 * 1024 };
mkdirSync(here("./stress/kappa/"), { recursive: true });
const apps = [], skipped = [], within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms))]);
for (const address of [...new Set(CANDIDATES.map((a) => a.toLowerCase()))]) {
  try {
    const t = performance.now(), got = await within(readRepositoryGit(address), 45000), bytes = got.files.reduce((n, f) => n + f.bytes.length, 0), ms = Math.round(performance.now() - t);
    const f = facts(got.files, got.repo), read = decide(f, { ...got, manifest: got.manifestKappa, entry: f.entry ?? "index.html", memory: 2048, disk: 1536 }), kind = KINDS[read.app.kind];
    if (read.app.lane !== 4 || !read.sound) { skipped.push({ address, why: kind }); console.log(`skip  ${address}: ${kind}`); continue; }
    if (got.files.length > CAP.files || bytes > CAP.bytes) { skipped.push({ address, why: `too large for this test (${got.files.length} files, ${bytes} bytes)` }); console.log(`skip  ${address}: too large (${got.files.length} files)`); continue; }
    for (const x of got.files) { const p = here(`./stress/kappa/${x.kappa.slice(7)}`); if (!existsSync(p)) writeFileSync(p, x.bytes); }
    let pack = {}; try { pack = JSON.parse(new TextDecoder().decode(got.files.find((x) => x.path === "package.json").bytes)); } catch { /* none */ }
    const deps = { ...pack.dependencies, ...pack.devDependencies }, tool = ["vite", "react-scripts", "@vue/cli-service", "@angular/cli", "webpack", "parcel", "rollup", "gulp"].filter((n) => deps[n]).map((n) => `${n} ${deps[n]}`).join(", ");
    apps.push({ address: `${got.owner}/${got.repo}`, commit: got.commit, source: got.manifestKappa, files: got.files.map((x) => [x.path, x.kappa]), bytes, readMs: ms, tool, lock: ["package-lock.json", "yarn.lock", "pnpm-lock.yaml"].filter((p) => got.files.some((x) => x.path === p)).join(", "), licence: got.files.find((x) => /^licen[sc]e(\.|$)/i.test(x.path))?.path ?? null,
      read: { sound: read.sound, app: { lane: read.app.lane, kind: read.app.kind }, hosts: read.hosts, plan: read.plan } });
    console.log(`keep  ${address}: ${got.files.length} files, ${bytes} bytes; ${tool}`);
  } catch (error) { skipped.push({ address, why: String(error?.message ?? error).slice(0, 100) }); console.log(`fail  ${address}: ${String(error?.message ?? error).slice(0, 100)}`); }
}
writeFileSync(here("./stress/tobuild.json"), JSON.stringify({ made: new Date().toISOString(), rules: pinned.code, apps, skipped }, null, 1));
console.log(`${apps.length} kept, ${skipped.length} skipped`);
