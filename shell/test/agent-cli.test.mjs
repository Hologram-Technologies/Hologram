// The headless agent (docs/CURSOR-PARITY.md 2.8): `holospace-agent "<goal>"` in a terminal starts the person's bridge,
// the tab connects and pairs, and the in-tab agent runs the goal on its branch. The CLI prints the answer, the
// branch's checkpoint and the transcript by their BLAKE3 labels; the checkpoint is a manifest in the tab's store
// that names the tree; the live tree is never written.
import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { openBranch } from "../agent-branch.mjs";
import { agentTools } from "../agent-tools.mjs";
import { mcpTab } from "../agent-mcp.mjs";
import { newKeyPair } from "../mcp-frame.mjs";
import { createVault, memoryStorage } from "../agent-vault.mjs";
import { anthropic } from "../agent-providers.mjs";
import { createMemo } from "../agent-memo.mjs";
import { agentSession } from "../agent-session.mjs";
import { withAgentRun } from "../agent-headless.mjs";
import { kernels } from "./helpers.mjs";

const PORT = 18358 + Math.floor(Math.random() * 1000);
const cliPath = fileURLToPath(new URL("../mcp-bridge/agent-cli.mjs", import.meta.url));
const dec = new TextDecoder();
const sse = (events) => events.map((d) => `event: ${d.type}
data: ${JSON.stringify(d)}

`).join("");
const start = { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } };
const text = (t) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 2 } }]);
const write = (path, content) => sse([start, { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "w", name: "write_file" } }, { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify({ path, content }) } }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 2 } }]);

/** A WebSocket client end over node:http, with the Origin a browser page would send. */
function connect(origin) {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: PORT, headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": randomBytes(16).toString("base64"), Origin: origin } });
    // `head` is what came after the 101's headers in the same read: the bridge sends its key at once, and a client that
    // drops it never pairs, so the CLI asks again and again (agent-mcp-process.test.mjs has the same client).
    req.on("upgrade", (_, socket, head) => {
      const target = new EventTarget();
      socket.on("error", () => {});
      let buf = Buffer.alloc(0);
      const take = (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        while (buf.length >= 2) {
          let len = buf[1] & 0x7f, at = 2;
          if (len === 126) { len = buf.readUInt16BE(2); at = 4; } else if (len === 127) { len = Number(buf.readBigUInt64BE(2)); at = 10; }
          if (buf.length < at + len) break;
          const text = buf.subarray(at, at + len).toString("utf8"); buf = buf.subarray(at + len);
          target.dispatchEvent(Object.assign(new Event("message"), { data: text }));
        }
      };
      socket.on("data", take);
      if (head?.length) setTimeout(() => take(head), 0);
      resolve(Object.assign(target, {
        send(text) {
          const data = Buffer.from(text, "utf8"), mask = randomBytes(4);
          const head = data.length < 126 ? Buffer.from([0x81, 0x80 | data.length]) : (() => { const h = Buffer.alloc(4); h[0] = 0x81; h[1] = 0x80 | 126; h.writeUInt16BE(data.length, 2); return h; })();
          for (let i = 0; i < data.length; i += 1) data[i] ^= mask[i % 4];
          socket.write(Buffer.concat([head, mask, data]));
        },
        close() { socket.end(); },
      }));
    });
    req.on("response", (res) => resolve({ refused: res.statusCode }));
    req.on("error", (e) => reject(e));
    req.on("socket", (s) => s.on("error", () => {}));
    req.end();
  });
}


test("2.8: holospace-agent runs the tab's agent on a goal and prints the branch and transcript by κ; the live tree is untouched", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hs-cli-"));
  const child = spawn(process.execPath, [cliPath, "Make the check pass", "--port", String(PORT), "--origin", "https://hologram-technologies.github.io", "--key", join(dir, "key.json"), "--json"], { stdio: ["ignore", "pipe", "pipe"] });
  let err = "", out = "";
  child.stderr.on("data", (d) => { err += d; });
  child.stdout.on("data", (d) => { out += d; });
  const exited = new Promise((resolve) => child.on("exit", resolve));
  try {
    await new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error(`bridge did not start: ${err}`)), 15000); const check = () => { if (err.includes("waiting for your holospace")) { clearTimeout(t); resolve(); } else setTimeout(check, 50); }; check(); });
    const live = createVfs();
    // A Prism project, the person's: an agent writes only its LexLean modules (HK-71).
    live.fs.mkdir("/workspace/app/src", { recursive: true });
    live.fs.writeFile("/workspace/prism.toml", "[app]\nname = \"check\"\n");
    live.fs.writeFile("/workspace/app/src/Check.lex.tex", "export const ok = false;\n");
    const store = openStore(memoryBacking(new Map()), kernels);
    const branch = await openBranch({ kernels, store, live, session: "cli-1" });
    const replies = [write("app/src/Check.lex.tex", "export const ok = true;\n"), text("The check passes now.")];
    const fetch = async () => new Response(replies.shift() ?? text("(done)"), { status: 200 });
    const vault = createVault({ kernels, storage: memoryStorage(), fetch });
    await vault.grant({ name: "anthropic", host: "api.anthropic.com", route: "/v1/", header: "x-api-key", value: "sk-test" });
    const tools = agentTools({ kernels, branch, store });
    const session = agentSession({ kernels, vault, store, live, branch, tools, memo: createMemo({ kernels }), session: "cli-1", model: { provider: anthropic, grant: { model: "m", secret: "anthropic", providerClass: "standard" } }, settings: { allowed: "write" } });
    const tab = mcpTab({ kernels, tools: withAgentRun(tools, session, { kernels }), keys: await newKeyPair(), pairings: (() => { const m = new Map(); return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } }; })(), approve: async (fp) => (err.includes(fp) ? { allowed: "write" } : null) });
    const socket = await connect("https://hologram-technologies.github.io");
    tab.attach(socket);
    assert.equal(await exited, 0, err);
    const result = JSON.parse(out);
    assert.equal(result.answer, "The check passes now.");
    assert.match(result.branch, /^blake3:[0-9a-f]{64}$/);
    assert.deepEqual(result.changed, ["app/src/Check.lex.tex"]);
    const manifest = JSON.parse(dec.decode(await store.getBlob(result.branch)));
    assert.equal(manifest.tree, result.tree, "the checkpoint in the tab's store names the tree");
    assert.equal(dec.decode(await store.getBlob(manifest.files["app/src/Check.lex.tex"])), "export const ok = true;\n");
    assert.match(result.transcript, /^blake3:[0-9a-f]{64}$/);
    assert.equal(dec.decode(live.fs.readFile("/workspace/app/src/Check.lex.tex")), "export const ok = false;\n", "the live tree is untouched");
    socket.close();
  } finally { child.kill(); }
});
