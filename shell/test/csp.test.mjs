// The pages' Content-Security-Policy and Trusted Types (README, "Content Security Policy"). GitHub Pages sends no
// header of ours, so each published page carries its policy as a <meta http-equiv>, the first element of its head:
// a meta policy covers only what comes after it. What each page holds, and that the code hands every script-loading
// sink a value through a named Trusted Types policy, is read here from the files; test/csp.browser.test.mjs shows the
// browsers enforce it.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { listed } from "../precache.mjs";
import { siteFiles } from "./site-files.mjs";
import { VIEW_POLICY } from "../view.mjs";
import { CATALOGUE_HOSTS, PLAYER_ORIGINS } from "../player.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const text = (path) => readFile(join(root, path), "utf8");
const SHELL_PAGES = ["agent.html", "console.html", "space.html", "project.html", "agents.html", "run.html", "window-frame.html"];

/** The pages the site build publishes: the .html files it copies, and any inside the folders it copies. */
async function publishedPages() {
  const workflow = await text("../.github/workflows/pages.yml");
  const copied = [...siteFiles(), ...[...workflow.matchAll(/^\s*(?:mkdir -p \S+ && )?cp -r (.+) _site\/\S*$/gm)].flatMap(([, list]) => list.trim().split(/\s+/))];
  const pages = [];
  const walk = async (path) => {
    for (const entry of await readdir(join(root, path), { withFileTypes: true })) {
      const inner = `${path}/${entry.name}`;
      if (entry.isDirectory()) await walk(inner);
      else if (inner.endsWith(".html")) pages.push(inner);
    }
  };
  for (const entry of copied) {
    if (entry.endsWith(".html")) pages.push(entry);
    else if (existsSync(join(root, entry)) && !/\.[a-z]+$/.test(entry)) await walk(entry);
  }
  return [...new Set(pages)].sort();
}

/** The policy a page's head opens with, as { directive: [sources] }, and the text it was written as. */
function policyOf(html) {
  const head = /<head\b[^>]*>\s*(<[^>]+>)/i.exec(html);
  assert.ok(head, "the page has a head with an element in it");
  const meta = /^<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)">$/i.exec(head[1]);
  assert.ok(meta, `the first element of the head is the policy, not ${head[1].slice(0, 80)}`);
  const directives = {};
  for (const part of meta[1].split(";").map((p) => p.trim()).filter(Boolean)) {
    const [name, ...sources] = part.split(/\s+/);
    assert.equal(Object.hasOwn(directives, name), false, `${name} is given once`);
    directives[name] = sources;
  }
  return { text: meta[1], directives };
}


test("every page the site publishes opens its head with its policy", async () => {
  const pages = await publishedPages();
  assert.deepEqual(pages.filter((page) => !page.includes("/")), ["agent.html", "agents-panel.html", "agents.html", "boot-splash.html", "catalog.html", "console.html", "index.html", "linux-view.html", "machines.html", "names.html", "project.html", "run.html", "space.html", "view.html", "window-frame.html"]);
  for (const page of pages) {
    const html = await text(page);
    policyOf(html);
    // A browser settles the encoding before it parses: from a byte-order mark at the very start of the file (which
    // the HTML standard puts before everything else), or else from a charset in the first 1024 bytes. A page whose
    // policy is too long for the second begins with the first; either way the charset is still written.
    const bytes = await readFile(join(root, page));
    const at = bytes.indexOf(Buffer.from('<meta charset="utf-8">'));
    const marked = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    assert.ok(at >= 0 && (marked || at < 1024), `${page}: its encoding is settled by a byte-order mark, or by a charset within its first 1024 bytes`);
  }
});

for (const page of SHELL_PAGES) {
  test(`${page}: scripts only from its own files, Trusted Types required, and nothing inline that the policy does not name`, async () => {
    const html = await text(page);
    const { directives: d } = policyOf(html);
    assert.deepEqual(d["default-src"], ["'none'"], "what is not named is refused");
    for (const name of ["script-src", "style-src", "img-src", "connect-src", "frame-src", "worker-src", "form-action", "base-uri", "object-src", "require-trusted-types-for", "trusted-types"]) assert.ok(d[name], `${name} is given`);
    assert.ok(d["script-src"].includes("'self'"));
    for (const loose of ["'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'", "'strict-dynamic'", "data:", "*", "https:", "http:"]) assert.ok(!d["script-src"].includes(loose), `script-src has no ${loose}`);
    assert.ok(!d["script-src"].some((source) => /^'(nonce|sha\d+)-/.test(source)), "and no nonce or hash: no script is inline");
    // Styles inline: xterm (terminal.mjs, on both pages) writes <style> elements of its own as it draws, which no hash
    // can name ahead. So style-src has 'unsafe-inline', and therefore no hash or nonce, which would switch it off.
    assert.ok(d["style-src"].includes("'unsafe-inline'"), "style-src lets xterm's own <style> elements apply");
    assert.ok(!d["style-src"].some((source) => /^'(nonce|sha\d+)-/.test(source)), "and names no hash or nonce, which would switch 'unsafe-inline' off");
    assert.match(await text("terminal.mjs"), /document\.createElement\("style"\)/, "the terminal is why");
    for (const [name, sources] of Object.entries(d)) assert.ok(!sources.includes("*"), `${name} has no *`);
    assert.deepEqual(d["object-src"], ["'none'"]);
    assert.deepEqual(d["base-uri"], ["'none'"]);
    assert.deepEqual(d["require-trusted-types-for"], ["'script'"]);
    assert.ok(d["trusted-types"].includes("holospace"), "the shell's own policy is named");
    assert.ok(!d["trusted-types"].some((name) => name === "'allow-duplicates'" || name === "default" || name === "*"), "and only named policies, each once");
    // Nothing inline runs: every script is a file, and no element carries a handler.
    for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      assert.match(attributes, /\bsrc="\.\/[^"]+"/, `a script of ${page} is a file of the site`);
      assert.equal(body.trim(), "", "and has no text of its own");
    }
    assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i, "no inline event handler");
    assert.doesNotMatch(html, /javascript:/i, "no javascript: address");
    // Each inline style is named by its hash, so an edit to it that is not named again is refused, and fails here.
    assert.doesNotMatch(html, /\sstyle="/, "no style attribute");
  });
}

test("project.html: the page @holospace/sdk runs a project in reaches HTTPS and the loopback's preview zones, and nothing else outside", async () => {
  const { directives: d } = policyOf(await text("project.html"));
  // A project installs from the npm registry and imports from GitHub's API and raw content, which may be any HTTPS host
  // a registry or a mirror names; previews are framed from whichever preview zones the page is given (any host
  // serving the pinned preview site, held to its hashes first, or one on this machine). Its scripts, workers and
  // images are still the site's own files.
  assert.deepEqual(d["connect-src"], ["'self'", "https:", "http://*.localhost:*"]);
  assert.deepEqual(d["frame-src"], ["'self'", "https:", "http://*.localhost:*"]);
  assert.deepEqual(d["script-src"], ["'self'", "blob:"]);
  for (const name of ["worker-src", "img-src"]) assert.deepEqual(d[name], ["'self'"], name);
  assert.deepEqual(d["trusted-types"], ["holospace"]);
  assert.doesNotMatch(await text("project.mjs"), /\.innerHTML\s*=|insertAdjacentHTML|document\.write/, "its DOM is built by DOM calls, never from markup");
});

test("window-frame.html: Hologram's window frame holds only the site's own pages and reaches three outside hosts: two for the wallpaper's pictures and clips, and the relay that finds the person's own devices", async () => {
  const { directives: d } = policyOf(await text("window-frame.html"));
  // The frame is the site's own module, its kernel worker (blob: is the Trusted Types policy's script address for a
  // worker made from held bytes) and the kernels it compiles ('wasm-unsafe-eval'). Every page it holds is a page of
  // the site, but one: Messenger's page, at its own origin and only there (window-frame-messenger.mjs), in the app's
  // scheme, its http form and the development server. A web page is shown by the page it holds (agents.html), under
  // that page's own policy, never here.
  assert.deepEqual(d["script-src"], ["'self'", "blob:", "'wasm-unsafe-eval'"]);
  const { MESSENGER_KAPPA: k } = await import("../window-frame-messenger.mjs");
  // Its one address, path and all, so a link pressed in the page cannot take the frame anywhere else.
  assert.deepEqual(d["frame-src"], ["'self'", `hologram://page.${k}.localhost/index.html`, `http://hologram.page.${k}.localhost/index.html`, `http://page.${k}.localhost:4173/index.html`]);
  assert.deepEqual(d["worker-src"], ["'self'", "blob:"]);
  // The one outside host is the wallpaper's (wallpaper.mjs), for the immersive look: its list and its pictures.
  // The other is the moving backdrop's clip host (window-frame-welcome.mjs, window-frame-theme.mjs; owner 2026-12-13):
  // its clips and their still pictures, and nothing else. It is never fetched from, framed or run.
  assert.deepEqual(d["img-src"], ["'self'", "data:", "https://assets.mixkit.co", "https://prism-unsplash.trinity-03d.workers.dev"]);
  assert.deepEqual(d["media-src"], ["'self'", "https://assets.mixkit.co"]);
  // The relay (owner 2026-12-13): the Linux tab in a browser finds the person's own computer through it (window-frame-linux.mjs).
  assert.deepEqual(d["connect-src"], ["'self'", "blob:", "https://prism-unsplash.trinity-03d.workers.dev", "https://relay.gethologram.ai"]);
  assert.deepEqual(d["form-action"], ["'none'"]);
  assert.deepEqual(d["trusted-types"], ["holospace"]);
});

test("agents.html: the agent-first home reaches the person's model provider and the toolchain over HTTPS, an outside agent on the loopback, and frames only its own pages", async () => {
  const { directives: d } = policyOf(await text("agents.html"));
  // The library, the toolchain's jobs (LexLean and Lean's kernel, WebAssembly the page compiles: 'wasm-unsafe-eval')
  // and the secret worker are the site's own files; blob: is the Trusted Types policy's script address for a worker
  // made from held bytes. The provider and the toolchain's κ folder are any HTTPS host the person's grants and the pin
  // name; the kernels decide which (HK-23), the policy only bounds it. ws://127.0.0.1 is the bridge to an outside agent.
  assert.deepEqual(d["script-src"], ["'self'", "blob:", "'wasm-unsafe-eval'"]);
  // blob: is the page's own: the model in the tab is handed to its engine as a blob address it reads with fetch
  // (agent-local-chat.mjs); without it the 1 GB download ended in "Failed to fetch" (found in the built-in browser).
  // ipc: and http://ipc.localhost: the desktop app's own channel to its core (Tauri), refused before, so every call
  // took the postMessage fallback and raw bytes came as lists of numbers (the installed Windows app, 2026-12-08).
  assert.deepEqual(d["connect-src"], ["'self'", "blob:", "https:", "ws://127.0.0.1:*", "ipc:", "http://ipc.localhost"]);
  // https: is the Browser tab's live view: a web page shown as Chrome draws it, in a sandboxed frame that cannot reach
  // the page or navigate it (agents-aside.mjs); 'self' is the chat panel's page.
  assert.deepEqual(d["frame-src"], ["'self'", "https:"], "the chat panel's page, and a web page shown live");
  assert.deepEqual(d["worker-src"], ["'self'", "blob:"]);
  assert.deepEqual(d["img-src"], ["'self'", "data:"]);
  assert.deepEqual(d["form-action"], ["'none'"]);
  assert.deepEqual(d["trusted-types"], ["holospace"]);
  assert.doesNotMatch(await text("agents.mjs"), /\.innerHTML\s*=|insertAdjacentHTML|document\.write/, "its DOM is built by DOM calls, never from markup");
});

test("agents-panel.html: the chat panel the home frames loads the editor extension's own panel files, reaches no host, and speaks to its parent's origin alone", async () => {
  const html = await text("agents-panel.html");
  const { directives: d } = policyOf(html);
  assert.deepEqual(d, { "default-src": ["'none'"], "style-src": ["'self'"], "script-src": ["'self'"], "img-src": ["'self'", "data:"], "font-src": ["'self'"], "base-uri": ["'none'"], "form-action": ["'none'"] });
  assert.deepEqual([...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map(([, attributes, body]) => [attributes.trim(), body]), [['src="./agents-panel-shim.js"', ""], ['src="./ide-extension/media/panel.js"', ""]]);
  const shim = await text("agents-panel-shim.js");
  assert.match(shim, /event\.source !== host \|\| event\.origin !== location\.origin\) event\.stopImmediatePropagation\(\)/, "a message from any other window or origin is stopped");
  assert.match(shim, /host\.postMessage\(\{ holospacePanel: 1, message \}, location\.origin\)/, "and it posts to its own origin only");
});

test("console.html: the shell page fetches, frames and starts workers from its own origin only, and runs no WebAssembly itself", async () => {
  const { directives: d } = policyOf(await text("console.html"));
  // The shell's worker (worker.bundle.mjs) and the machine's (machine-worker.mjs) are files of the site: started by
  // address, each is under its own response's policy (GitHub Pages sends none), not this page's. They fetch the
  // registry and the snapshot, and run the guests and the emulator's WebAssembly; the page itself does none of it.
  // blob: for the terminal (terminal.mjs): xterm's modules are imported from the bytes held to their pins, the Linux
  // machine's console being drawn by it.
  assert.deepEqual(d["script-src"], ["'self'", "blob:"]);
  for (const name of ["connect-src", "worker-src", "frame-src", "img-src"]) assert.deepEqual(d[name], ["'self'"], name);
  assert.deepEqual(d["style-src"], ["'self'", "'unsafe-inline'"]);
  assert.deepEqual(d["form-action"], ["'none'"]);
  assert.deepEqual(d["trusted-types"], ["holospace"]);
});

test("space.html: the frame, the containers, the IDE and the players, and nothing wider than they need", async () => {
  const { directives: d } = policyOf(await text("space.html"));
  // blob: for the modules it holds to their hashes before it imports them (frame/mount.mjs, the frame's panels and
  // Prism ID) and for the workers it starts from a line (backing.mjs, hologram.mjs's containers); WebAssembly for the
  // hashing and kernels this page runs itself.
  assert.deepEqual(d["script-src"], ["'self'", "blob:", "'wasm-unsafe-eval'"]);
  assert.deepEqual(d["worker-src"], ["'self'", "blob:"]);
  // Prism IDE, framed from its own site: the origin ide.json pins, and this machine's loopback for development.
  const ide = JSON.parse(await text("ide.json"));
  const frames = d["frame-src"];
  assert.ok(frames.includes(new URL(ide.source).origin), "the pinned IDE's origin");
  for (const loopback of ["http://localhost:*", "http://*.localhost:*", "http://127.0.0.1:*"]) assert.ok(frames.includes(loopback), loopback);
  for (const origin of PLAYER_ORIGINS) assert.ok(frames.includes(origin), `the player ${origin} (player.mjs)`);
  assert.ok(frames.includes("'self'"), "the View's page, view.html");
  for (const source of frames) assert.ok(source === "'self'" || source === new URL(ide.source).origin || PLAYER_ORIGINS.includes(source) || /^http:\/\/(localhost|\*\.localhost|127\.0\.0\.\d+):\*$/.test(source), `${source} is framed for no reason`);
  // An app's bytes, its proofs and its source come from wherever its link says it is published (any https address, or
  // a store on GitHub), so https: as a scheme; and the origins the frame checks for by name before it uses them.
  const connect = d["connect-src"];
  // blob: is the page's own, for the models in the tab, read by their engine through a blob address (agent-local.mjs).
  assert.deepEqual(connect.slice(0, 3), ["'self'", "blob:", "https:"]);
  for (const origin of ["https://registry.uor.foundation", "https://prism-unsplash.trinity-03d.workers.dev"]) assert.ok(connect.includes(origin), origin);
  // The relay is listened to by server-sent events over https: no wss: source is in the policy, for any host.
  assert.ok(!connect.some((source) => source.startsWith("wss:")), "no secure socket source");
  for (const host of CATALOGUE_HOSTS) assert.ok(connect.includes("https:") || connect.includes(`https://${host}`), `the catalogue ${host}`);
  const frame = await text("frame/source/frame/frame.mjs");
  for (const [, origin] of frame.matchAll(/^(?:export )?const (?:REGISTRY|UNSPLASH_PROXY|PRISM_RELAY) = "([^"]+)"/gm)) assert.ok(connect.includes(new URL(origin).origin), `the frame's ${origin}`);
  assert.deepEqual(d["trusted-types"], ["holospace", "prism-frame", "prism-panels"]);
  assert.match(frame, /createPolicy\?\.\("prism-frame"/, "the frame makes the policy the page names");
  assert.match(await text("frame/source/frame/panels.mjs"), /createPolicy\?\.\("prism-panels"/, "and so do its panels");
});

test("view.html: the View's page is under the View's policy alone, and makes the View's sandboxed frame only for a page of its origin", async () => {
  const html = await text("view.html");
  assert.equal(policyOf(html).text, VIEW_POLICY);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, body]) => body);
  assert.equal(scripts.length, 1);
  assert.match(scripts[0], /^\s*\(\(\) => \{\n\s*if \(parent === self \|\| window\.frameElement === null\) return;/, "it does nothing unless framed by a page of its own origin");
  assert.match(scripts[0], /if \(event\.source !== parent\) return;/, "it takes a View from the window that frames it only");
  assert.match(scripts[0], /data\.holospaceView === token/, "and only for the token its address was given");
  assert.match(scripts[0], /if \(view !== null \|\| typeof data\.html !== "string"\) return;/, "once");
  assert.match(scripts[0], /view\.setAttribute\("sandbox", "allow-scripts allow-forms"\);/, "the View's frame is sandboxed, with no origin of its own");
  assert.match(scripts[0], /view\.srcdoc = data\.html;/, "and the View is its srcdoc, under this page's policy");
  assert.doesNotMatch(scripts[0], /innerHTML|document\.write|insertAdjacentHTML/, "it writes nothing into itself");
});

// The sinks that load or write script, wherever the shell's code (and the frame's) uses one: each hands the sink a
// value from a named policy (trusted-types.mjs's scriptURL, the frame's trusted), or is not a browser's sink at all.
const SINKS = /\.innerHTML\s*\+?=|\.outerHTML\s*=|insertAdjacentHTML\(|\.srcdoc\s*=|setAttribute\(\s*["']srcdoc|document\.write(ln)?\(|parseFromString\(|createContextualFragment\(|setHTMLUnsafe\(|\bnew (Shared)?Worker\(|serviceWorker\.register\(|importScripts\(|\beval\(|new Function\(/;
const HANDLED = /\b(scriptURL|trusted)\(/;
// Sinks left plain on purpose, each with its reason.
const PLAIN = new Map([
  // holospace.preview without `page`: for a page with no policy. Under Trusted Types the plain srcdoc is refused, as it
  // should be: such a page passes `page` and the preview is mounted through view.html.
  ["holospace.mjs", /^\s*if \(page === null\) frame\.srcdoc = html;$/],
]);

test("every sink that loads or writes script is handed its value through a named Trusted Types policy", async () => {
  const files = [...(await listed()).filter((file) => /\.m?js$/.test(file) && !file.includes(".bundle.") && !file.startsWith("frame/published/")), "sw.js", "frame/source/frame/frame.mjs", "frame/source/frame/panels.mjs", "frame/source/identity/prism-id.mjs", "frame/mount.mjs", "space-start.mjs", "wasi.mjs", "wasi-worker.mjs", "wasi-jco.mjs", "wasi-http.mjs", "http.mjs", "process.mjs", "prism-shell.mjs", "terminal.mjs", "dev.mjs", "events.mjs", "signatures.mjs", "holospace.mjs"];
  const seen = [];
  for (const file of [...new Set(files)]) {
    if (!existsSync(join(root, file))) continue;
    const lines = (await text(file)).split("\n");
    lines.forEach((line, i) => {
      if (!SINKS.test(line) || /^\s*(\/\/|\*)/.test(line)) return;
      seen.push(`${file}:${i + 1}`);
      if (PLAIN.get(file)?.test(line)) return;
      assert.match(line, HANDLED, `${file}:${i + 1} hands a sink a plain value: ${line.trim().slice(0, 160)}`);
    });
  }
  // The sinks as they stand: a new one is added here once it is handled.
  for (const where of ["shell.mjs", "space.mjs", "hologram.mjs", "backing.mjs", "wasi.mjs", "frame/source/frame/frame.mjs", "frame/source/frame/panels.mjs"]) assert.ok(seen.some((at) => at.startsWith(`${where}:`)), `${where}'s sinks were found`);
});
