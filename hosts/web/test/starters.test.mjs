// The starter suite under Node (STARTERS_WITNESS=1: it installs each framework from the registry; STARTER=<name,...>
// runs only those): each starter of test/starters.mjs through @holospace/api, installed, started, and its page held
// to what the framework must serve. test/starters.browser.test.mjs runs the same in three engines.
import assert from "node:assert/strict";
import test from "node:test";
import { WebContainer } from "../api.mjs";
import { kernels } from "./helpers.mjs";
import { STARTERS, treeOf } from "./starters.mjs";

const witness = Boolean(process.env.STARTERS_WITNESS);
const only = process.env.STARTER ? new Set(process.env.STARTER.split(",")) : null;
const collect = (p) => { let text = ""; const done = p.output.pipeTo(new WritableStream({ write(d) { text += d; } })).catch(() => {}); return { text: () => text, done }; };

for (const starter of STARTERS) {
  if (only && !only.has(starter.name)) continue;
  test(`${starter.name}: installs, starts, and serves its page`, { skip: !witness && "set STARTERS_WITNESS=1 to install from the registry", timeout: 600000 }, async (t) => {
    const c = await WebContainer.boot({ kernels, warm: false });
    let dev = null;
    try {
      await c.mount(treeOf(starter.files));
      let t0 = Date.now();
      const install = await c.spawn("npm", ["install"]);
      const installOut = collect(install);
      const installCode = await install.exit; await installOut.done;
      assert.equal(installCode, 0, installOut.text().slice(-3000));
      const installMs = Date.now() - t0;
      const ready = new Promise((resolve) => c.on("server-ready", (port, url) => resolve({ port, url })));
      t0 = Date.now();
      dev = await c.spawn(starter.run[0], starter.run.slice(1));
      const devOut = collect(dev);
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error(`no server-ready in 180 s:\n${devOut.text().slice(-3000)}`)), 180000));
      const server = await Promise.race([ready, timeout, dev.exit.then((code) => { throw new Error(`${starter.run.join(" ")} ended with ${code}:\n${devOut.text().slice(-3000)}`); })]);
      const readyMs = Date.now() - t0;
      for (const [path, expect] of [[starter.path, starter.expect], ...(starter.then ?? [])]) {
        t0 = Date.now();
        const response = await c.holospace.fetch(server.port, path);
        const body = await response.text();
        assert.equal(response.status, 200, `${path}: ${body.slice(0, 2000)}\n${devOut.text().slice(-2000)}`);
        assert.match(body, expect, `${path}: ${body.slice(0, 2000)}`);
        t.diagnostic(`${starter.name} ${path}: ${Date.now() - t0} ms`);
      }
      t.diagnostic(`${starter.name}: npm install ${installMs} ms; to server-ready ${readyMs} ms (port ${server.port})`);
    } finally {
      dev?.kill();
      c.teardown();
    }
  });
}
