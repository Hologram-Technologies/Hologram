// usage: node stress-read.mjs            (writes stress/apps.json and stress/kappa/<hex>)
// For the stress test only. Reads many public repositories over the git route (git-read.mjs: no API limit, every
// byte fixed by the commit id), applies the kept rules to each (decide.mjs, as the engine does), and keeps the ones
// the rules call a static web app with a sound plan, as pieces named by address. stress.html then hands those pieces
// to the app origin and runs each app. Nothing here is used by the card or the engine.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readRepositoryGit } from "./git-read.mjs";
import { facts } from "./import.mjs";
import { openRules } from "./decide.mjs";
const here = (p) => fileURLToPath(new URL(p, import.meta.url)), load = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const pinned = JSON.parse(readFileSync(here("./example/rules-once.json"), "utf8")), decide = await openRules(new Uint8Array(readFileSync(here("./rules.projected.mjs"))), pinned.code, load);
const KINDS = ["not recognised", "static web app", "Node app with a build", "Node server", "Rust program", "Go program", "Python program", "Dockerfile", "compose file", "C or make program", "shell program"];
const CANDIDATES = process.argv.length > 2 ? process.argv.slice(2) : `gabrielecirulli/2048 hextris/hextris ellisonleao/clumsy-bird jakesgordon/javascript-tetris jakesgordon/javascript-pong
jakesgordon/javascript-breakout jakesgordon/javascript-snakes jakesgordon/javascript-racer jakesgordon/javascript-boulderdash jakesgordon/javascript-gauntlet jakesgordon/javascript-tower-platformer jakesgordon/javascript-tiny-platformer
daleharvey/pacman mumuy/pacman platzhersh/pacman-canvas doublespeakgames/adarkroom nebez/floppybird lostdecade/simple_canvas_game dionyziz/canvas-tetris
CodeExplainedRepo/Tetris-JavaScript CodeExplainedRepo/Snake-JavaScript CodeExplainedRepo/Ping-Pong-Game-JavaScript CodeExplainedRepo/FlappyBird-JavaScript CodeExplainedRepo/Multiple-Choice-Quiz-JavaScript
cykod/AlienInvasion end3r/Cyber-Orb end3r/Captain-Rogers Couchfriends/breakout IceCreamYou/HTML5-Canvas-Game-Boilerplate
bartaz/impress.js tholman/elevator.js ondras/custom-tetris ondras/rri maryrosecook/retro-games? skidding/dragdealer
kubowania/space-invaders kubowania/Frogger kubowania/memory-game kubowania/tetris kubowania/candy-crush kubowania/snake kubowania/2048
bradtraversy/vanillawebprojects bradtraversy/50projects50days WebDevSimplified/JavaScript-Calculator WebDevSimplified/Vanilla-JavaScript-Calculator WebDevSimplified/chess-clock
ahfarmer/calculator michalsnik/aos straker/endless-runner-html5-game leereilly/games KilledByAPixel/OS13k xem/mini2Dphysics
chvin/react-tetris taylorhakes/fecha zz85/space-globe mohd-akram/jawa aerolab/blockrain.js Aerolab/blockrain.js
Darkempire78/Typing-Game iamkun/tower_game vaakash/jquery-easy-ticker ZaneH/flappy-2048 0hh1/0hh1 Q42/0hh1 nicolas-van/sonant-x
hakimel/sketch-toy hakimel/Radar lionleaf/lionleaf.github.io epidemian/snake zenorocha/voice-elements luruke/barba-demos
Hextris/hextris adamsmith/pong-html5 gamedolphin/ld28 mdn/web-dictaphone mdn/voice-change-o-matic mdn/dom-examples mdn/violent-theremin
alexnisnevich/untrusted mikolalysenko/voxel-mipmap-demo fregante/GhostText sindresorhus/screenfull tobiasahlin/SpinKit nostalgic-css/NES.css`.split(/\s+/).filter((a) => /^[\w.-]+\/[\w.-]+$/.test(a));
const CAP = { files: 600, bytes: Number(process.env.CAP_MB ?? 12) * 1024 * 1024, total: 250 * 1024 * 1024 };
mkdirSync(here("./stress/kappa/"), { recursive: true });
const apps = [], skipped = []; let total = 0;
const within = (promise, ms) => Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error(`no answer in ${ms / 1000} s`)), ms))]);
for (const address of [...new Set(CANDIDATES.map((a) => a.toLowerCase()))]) {
  const t = performance.now();
  try {
    const got = await within(readRepositoryGit(address), 45000), bytes = got.files.reduce((n, f) => n + f.bytes.length, 0), ms = Math.round(performance.now() - t);
    const f = facts(got.files, got.repo), read = decide(f, { ...got, manifest: got.manifestKappa, entry: f.shellEntry ?? f.entry ?? "index.html", memory: 2048, disk: 1536 }), kind = KINDS[read.app.kind];
    if (read.app.lane !== 1 || !read.sound) { skipped.push({ address, why: kind, ms }); console.log(`skip  ${address}: ${kind}`); continue; }
    if (got.files.length > CAP.files || bytes > CAP.bytes || total + bytes > CAP.total) { skipped.push({ address, why: `too large for this test (${got.files.length} files, ${bytes} bytes)`, ms }); console.log(`skip  ${address}: too large`); continue; }
    for (const [k, b] of [...got.files.map((x) => [x.kappa, x.bytes]), [got.manifestKappa, got.manifestBytes]]) { const p = here(`./stress/kappa/${k.slice(7)}`); if (!existsSync(p)) writeFileSync(p, b); }
    total += bytes; apps.push({ address: `${got.owner}/${got.repo}`, commit: got.commit, manifest: got.manifestKappa, entry: read.app.entry, hosts: read.hosts, files: got.files.length, bytes, readMs: ms, pieces: [...new Set(got.files.map((x) => x.kappa))] });
    console.log(`keep  ${address}: ${got.files.length} files, ${bytes} bytes, read in ${ms} ms`);
  } catch (error) { skipped.push({ address, why: String(error?.message ?? error).slice(0, 100) }); console.log(`fail  ${address}: ${String(error?.message ?? error).slice(0, 100)}`); }
}
writeFileSync(here("./stress/apps.json"), JSON.stringify({ made: new Date().toISOString(), apps, skipped }, null, 1));
console.log(`${apps.length} kept, ${skipped.length} skipped, ${total} bytes of app files`);
