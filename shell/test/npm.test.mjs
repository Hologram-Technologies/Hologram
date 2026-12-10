// npm and npx through @holospace/api (npm.mjs), as a WebContainers app runs them: npm install from a registry made
// here (install.mjs decides it, by the runtime kernel's words), npm run with pre and post scripts and a package's
// command from node_modules/.bin, npx, npm install <name> saved as ^version, and the quickstart's own flow: install,
// then `npm start` serving HTTP that the page reaches once server-ready has fired.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { WebContainer } from "../api.mjs";
import { kernels } from "./helpers.mjs";

const enc = new TextEncoder();
function tar(entries) {
  const blocks = [];
  for (const [name, body] of entries) {
    const header = new Uint8Array(512);
    const put = (text, at, length) => header.set(enc.encode(text).subarray(0, length), at);
    put(name, 0, 100); put("0000644\0", 100, 8); put(`${body.length.toString(8).padStart(11, "0")}\0`, 124, 12); put("00000000000\0", 136, 12);
    put("        ", 148, 8); put("0", 156, 1); put("ustar\0", 257, 6); put("00", 263, 2);
    let sum = 0; for (const b of header) sum += b;
    put(`${sum.toString(8).padStart(6, "0")}\0 `, 148, 8);
    blocks.push(header, body, new Uint8Array((512 - (body.length % 512)) % 512));
  }
  blocks.push(new Uint8Array(1024));
  const out = new Uint8Array(blocks.reduce((n, b) => n + b.length, 0));
  let at = 0; for (const b of blocks) { out.set(b, at); at += b.length; }
  return out;
}
const gzip = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());

// A registry of two packages: greet (with a command, greet-cli) and tiny.
async function registry() {
  const spec = {
    greet: { "1.0.0": { bin: { "greet-cli": "cli.js" }, files: { "index.js": "module.exports = { x: 'one' };", "cli.js": "#!/usr/bin/env node\nconsole.log('greet says', process.argv[2], require('./').x);" } },
             "1.1.0": { bin: { "greet-cli": "cli.js" }, files: { "index.js": "module.exports = { x: 'one-one' };", "cli.js": "#!/usr/bin/env node\nconsole.log('greet says', process.argv[2], require('./').x);" } } },
    tiny: { "2.3.0": { files: { "index.js": "module.exports = 'tiny';" } } },
  };
  const tarballs = new Map(), packuments = {};
  for (const [name, versions] of Object.entries(spec)) {
    packuments[name] = { name, "dist-tags": { latest: Object.keys(versions).at(-1) }, versions: {} };
    for (const [version, { files, ...meta }] of Object.entries(versions)) {
      const manifest = { name, version, ...meta };
      const bytes = await gzip(tar([["package/package.json", enc.encode(JSON.stringify(manifest))], ...Object.entries(files).map(([p, body]) => [`package/${p}`, enc.encode(body)])]));
      const url = `https://registry.test/${name}/-/${name}-${version}.tgz`;
      tarballs.set(url, bytes);
      packuments[name].versions[version] = { ...manifest, dist: { tarball: url, integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}` } };
    }
  }
  const fetch = async (url) => {
    const path = decodeURIComponent(new URL(url).pathname.slice(1));
    if (tarballs.has(url)) return new Response(tarballs.get(url));
    if (packuments[path]) return Response.json(packuments[path]);
    return new Response("not found", { status: 404 });
  };
  return { registry: "https://registry.test/", fetch };
}

const text = async (stream) => { let out = ""; await stream.pipeTo(new WritableStream({ write(chunk) { out += chunk; } })); return out.replace(/\r\n/g, "\n"); };
const run = async (c, command, args) => { const p = await c.spawn(command, args); const [out, code] = await Promise.all([text(p.output), p.exit]); return { out, code }; };

test("npm install, npm run (pre and post, a package's command), npx, npm install <name>", async () => {
  const c = await WebContainer.boot({ kernels, warm: false, install: await registry() });
  try {
    await c.mount({
      "package.json": { file: { contents: JSON.stringify({ name: "app", version: "1.0.0", dependencies: { greet: "^1.0.0" }, scripts: { prebuild: "echo before", build: "greet-cli hi && node -e \"console.log(process.env.npm_lifecycle_event)\"", postbuild: "echo after", fails: "node -e \"process.exit(4)\" && echo never", piped: "echo a | cat" } }) } },
    });
    assert.equal((await run(c, "npm", ["-v"])).out, "10.9.4\n");
    const installed = await run(c, "npm", ["install"]);
    assert.equal(installed.code, 0, installed.out);
    assert.match(installed.out, /^\nadded 1 package in/);
    assert.equal(JSON.parse(await c.fs.readFile("node_modules/greet/package.json", "utf-8")).version, "1.1.0");
    assert.ok(JSON.parse(await c.fs.readFile("package-lock.json", "utf-8")).packages["node_modules/greet"]);
    const built = await run(c, "npm", ["run", "build"]);
    assert.equal(built.code, 0, built.out);
    assert.equal(built.out, [
      "", "> app@1.0.0 prebuild", "> echo before", "", "before",
      "", "> app@1.0.0 build", `> greet-cli hi && node -e "console.log(process.env.npm_lifecycle_event)"`, "", "greet says hi one-one", "build",
      "", "> app@1.0.0 postbuild", "> echo after", "", "after", "",
    ].join("\n"));
    assert.equal((await run(c, "npx", ["greet-cli", "yo"])).out, "greet says yo one-one\n");
    const failed = await run(c, "npm", ["run", "fails"]);
    assert.equal(failed.code, 4);
    assert.doesNotMatch(failed.out, /^never$/m, "&& stops at a failure");
    // A script's line is jsh's: a pipe runs as one.
    const piped = await run(c, "npm", ["run", "piped"]);
    assert.equal(piped.code, 0, piped.out);
    assert.match(piped.out, /\n\na\n$/);
    const missing = await run(c, "npm", ["run", "nope"]);
    assert.equal(missing.code, 1);
    assert.match(missing.out, /Missing script: "nope"/);
    const added = await run(c, "npm", ["install", "tiny"]);
    assert.equal(added.code, 0, added.out);
    assert.deepEqual(JSON.parse(await c.fs.readFile("package.json", "utf-8")).dependencies, { greet: "^1.0.0", tiny: "^2.3.0" }, "saved as ^ the version installed, as npm saves it");
    assert.deepEqual(JSON.parse(await c.fs.readFile("package-lock.json", "utf-8")).packages[""].dependencies, { greet: "^1.0.0", tiny: "^2.3.0" });
    const again = await run(c, "npm", ["ci"]);
    assert.equal(again.code, 0, again.out);
    const notThere = await run(c, "npx", ["nothing-here"]);
    assert.equal(notThere.code, 1);
    assert.match(notThere.out, /nothing-here is not in the registry/, "npx fetches what is not installed, and the registry has no such package");
    assert.match((await run(c, "npx", ["--no-install", "nothing-here"])).out, /not installed here, and --no-install was given/);
    // A version named: fetched into ~/.npm/_npx (named by the spec's BLAKE3), then run; again, run from there.
    const fetched = await run(c, "npx", ["greet@1.0.0", "fetched"]);
    assert.equal(fetched.out, "greet says fetched one\n", "1.0.0 itself, not the 1.1.0 installed in the project");
    assert.equal((await c.fs.readdir(".npm/_npx")).length, 1, "one install, and nothing left by the fetch that failed");
    assert.equal((await run(c, "npx", ["greet@1.0.0", "again"])).out, "greet says again one\n");
    assert.equal((await c.fs.readdir(".npm/_npx")).length, 1, "the same spec, the same install");
    const refused = await run(c, "npm", ["publish"]);
    assert.equal(refused.code, 1);
    assert.match(refused.out, /npm publish is not provided here/);
  } finally { c.teardown(); }
});

test("the quickstart: npm install, then npm start serving HTTP, reached by the page after server-ready", async () => {
  const c = await WebContainer.boot({ kernels, warm: false, install: await registry() });
  try {
    await c.mount({
      "package.json": { file: { contents: JSON.stringify({ name: "example-app", type: "module", dependencies: { tiny: "latest" }, scripts: { start: "node index.js" } }) } },
      "index.js": { file: { contents: `import http from "node:http"; import { createRequire } from "node:module"; const tiny = createRequire(import.meta.url)("tiny"); http.createServer((req, res) => { res.setHeader("content-type", "text/html"); res.end("<h1>Welcome to a " + tiny + " app!</h1>"); }).listen(3111, () => console.log("App is live at http://localhost:3111"));` } },
    });
    const install = await run(c, "npm", ["install"]);
    assert.equal(install.code, 0, install.out);
    const ready = new Promise((resolve) => c.on("server-ready", (port, url) => resolve({ port, url })));
    const server = await c.spawn("npm", ["run", "start"]);
    let out = "";
    server.output.pipeTo(new WritableStream({ write(chunk) { out += chunk; } })).catch(() => {});
    assert.deepEqual(await ready, { port: 3111, url: "http://localhost:3111" });
    const page = await c.holospace.fetch(3111, "/");
    assert.equal(page.headers.get("content-type"), "text/html");
    assert.equal(await page.text(), "<h1>Welcome to a tiny app!</h1>");
    server.kill();
    assert.equal(await server.exit, 143);
    assert.match(out, /App is live at http:\/\/localhost:3111/);
    assert.deepEqual(c.holospace.ports(), [], "the port is let go when its process is killed");
  } finally { c.teardown(); }
});

test("pnpm and yarn: their verbs over the same installer and runner; and npm from jsh, piped", async () => {
  const c = await WebContainer.boot({ kernels, warm: false, install: await registry() });
  try {
    await c.mount({ "package.json": { file: { contents: JSON.stringify({ name: "app", version: "1.0.0", dependencies: { greet: "^1.0.0" }, scripts: { hello: "greet-cli from-a-script" } }) } } });
    assert.equal((await run(c, "pnpm", ["-v"])).out, "9.15.9\n");
    assert.equal((await run(c, "yarn", ["--version"])).out, "1.22.22\n");
    const installed = await run(c, "pnpm", ["install"]);
    assert.equal(installed.code, 0, installed.out);
    assert.ok(await c.fs.readFile("node_modules/greet/package.json", "utf-8"));
    const added = await run(c, "yarn", ["add", "tiny", "--dev"]);
    assert.equal(added.code, 0, added.out);
    assert.deepEqual(JSON.parse(await c.fs.readFile("package.json", "utf-8")).devDependencies, { tiny: "^2.3.0" });
    assert.match((await run(c, "yarn", ["hello"])).out, /greet says from-a-script one-one\n$/, "a script by its name");
    assert.match((await run(c, "pnpm", ["run", "hello"])).out, /greet says from-a-script one-one\n$/);
    assert.equal((await run(c, "pnpm", ["greet-cli", "direct"])).out, "greet says direct one-one\n", "a package's command by its name");
    const refused = await run(c, "yarn", ["upgrade-interactive"]);
    assert.equal(refused.code, 1);
    assert.match(refused.out, /yarn upgrade-interactive is not provided here/);
    // npm started by jsh, its output piped to node.
    const piped = await run(c, "jsh", ["-c", `npm run hello | node -e "process.stdin.on('data', (d) => process.stdout.write(String(d).toUpperCase()))"`]);
    assert.equal(piped.code, 0, piped.out);
    assert.match(piped.out, /GREET SAYS FROM-A-SCRIPT ONE-ONE\n$/);
  } finally { c.teardown(); }
});

test("the page's package cache: a second container's install takes every tarball from the store, by BLAKE3", async () => {
  const reg = await registry();
  const first = await WebContainer.boot({ kernels, warm: false, install: reg });
  await first.mount({ "package.json": { file: { contents: JSON.stringify({ name: "a", version: "1.0.0", dependencies: { greet: "^1.0.0", tiny: "^2.0.0" } }) } } });
  const one = await first.holospace.install();
  // Fetched now, or already in the page's cache from an earlier test: either way, both are there after.
  assert.equal(one.fetched + one.fromStore, 2);
  first.teardown();
  const second = await WebContainer.boot({ kernels, warm: false, install: reg });
  try {
    await second.mount({ "package.json": { file: { contents: JSON.stringify({ name: "b", version: "1.0.0", dependencies: { greet: "^1.0.0", tiny: "^2.0.0" } }) } } });
    const two = await second.holospace.install();
    assert.deepEqual([two.fetched, two.fromStore], [0, 2], "no tarball fetched again");
    assert.equal(JSON.parse(await second.fs.readFile("node_modules/tiny/package.json", "utf-8")).version, "2.3.0");
  } finally { second.teardown(); }
  const off = await WebContainer.boot({ kernels, warm: false, install: { ...reg, cache: false } });
  try {
    await off.mount({ "package.json": { file: { contents: JSON.stringify({ name: "c", version: "1.0.0", dependencies: { tiny: "^2.0.0" } }) } } });
    assert.deepEqual([(await off.holospace.install()).fetched], [1], "cache: false keeps none and uses none");
  } finally { off.teardown(); }
});

test("npm run with npm's own options before the script's name: -s, --silent, --if-present", async () => {
  const c = await WebContainer.boot({ kernels, warm: false, install: await registry() });
  try {
    await c.mount({ "package.json": { file: { contents: JSON.stringify({ name: "app", version: "1.0.0", scripts: { hello: "echo hello" } }) } } });
    for (const options of [["-s"], ["--silent"], ["--if-present"]]) {
      const ran = await run(c, "npm", ["run", ...options, "hello"]);
      assert.equal(ran.code, 0, `${options}: ${ran.out}`);
      assert.match(ran.out, /hello\n/, String(options));
    }
    const absent = await run(c, "npm", ["run", "--if-present", "nothing-by-this-name"]);
    assert.deepEqual([absent.code, absent.out], [0, ""], "a missing script is no failure when --if-present is given");
    assert.notEqual((await run(c, "npm", ["run", "nothing-by-this-name"])).code, 0, "and is one without it");
  } finally { c.teardown(); }
});
