// The webcontainers.io tutorial, unchanged (INSTALL_WITNESS=1: it installs express and nodemon, "latest", from the
// registry): its files as the tutorial gives them, `npm install`, `npm run start` (nodemon watching index.js), the
// server reached once server-ready has fired, then an edit to index.js, which nodemon sees and restarts the server for,
// as the tutorial's textarea does. Through @holospace/api, as the tutorial's page drives WebContainers.
import assert from "node:assert/strict";
import test from "node:test";
import { WebContainer } from "../api.mjs";
import { kernels } from "./helpers.mjs";

// The tutorial's files.js, as written there.
const files = {
  "index.js": { file: { contents: `import express from 'express';\nconst app = express();\nconst port = 3111;\n\napp.get('/', (req, res) => {\n  res.send('Welcome to a WebContainers app! 🥳');\n});\n\napp.listen(port, () => {\n  console.log(\`App is live at http://localhost:\${port}\`);\n});` } },
  "package.json": { file: { contents: `{\n  "name": "example-app",\n  "type": "module",\n  "dependencies": {\n    "express": "latest",\n    "nodemon": "latest"\n  },\n  "scripts": {\n    "start": "nodemon --watch './' index.js"\n  }\n}` } },
};

test("the webcontainers.io tutorial: install, start with nodemon, serve, edit, restart", { skip: !process.env.INSTALL_WITNESS && "set INSTALL_WITNESS=1 to install express and nodemon from the registry", timeout: 300000 }, async (t) => {
  const c = await WebContainer.boot({ kernels, warm: false });
  try {
    await c.mount(files);
    let t0 = Date.now();
    const install = await c.spawn("npm", ["install"]);
    let installed = ""; await install.output.pipeTo(new WritableStream({ write(d) { installed += d; } }));
    assert.equal(await install.exit, 0, installed);
    const installMs = Date.now() - t0;
    const ready = new Promise((resolve) => c.on("server-ready", (port, url) => resolve({ port, url })));
    t0 = Date.now();
    const start = await c.spawn("npm", ["run", "start"]);
    let out = "";
    start.output.pipeTo(new WritableStream({ write(d) { out += d; } })).catch(() => {});
    const server = await Promise.race([ready, start.exit.then((code) => { throw new Error(`npm run start ended with ${code}:\n${out}`); })]);
    const readyMs = Date.now() - t0;
    assert.equal(server.port, 3111);
    assert.equal(await (await c.holospace.fetch(3111, "/")).text(), "Welcome to a WebContainers app! 🥳");
    // The tutorial's textarea writes index.js; nodemon restarts the server.
    t0 = Date.now();
    await c.fs.writeFile("index.js", (await c.fs.readFile("index.js", "utf-8")).replace("Welcome to a WebContainers app!", "Edited, and restarted by nodemon:"));
    let text = "";
    for (let i = 0; i < 150 && !text.startsWith("Edited"); i += 1) { await new Promise((r) => setTimeout(r, 100)); try { text = await (await c.holospace.fetch(3111, "/")).text(); } catch { /* restarting */ } }
    const restartMs = Date.now() - t0;
    assert.equal(text, "Edited, and restarted by nodemon: 🥳", out);
    assert.match(out, /\[nodemon\] restarting due to changes/);
    t.diagnostic(`npm install ${installMs} ms; npm run start to server-ready ${readyMs} ms; edit to the restarted server answering ${restartMs} ms`);
    start.kill();
  } finally { c.teardown(); }
});
