// An agent's branch outlives its tab. Behind gethologram.ai/mcp a hosted tab sleeps after ten idle minutes; an agent's
// writes, not yet promoted, were lost with it, though its Prism ID was kept (found by an outside agent, 2026-12-14).
// The branch is now kept after every call that is not a read, and a tab opened again on the same store has it back.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { openAgentTab } from "../agent-tab.mjs";
import { openHolospace, memoryBacking } from "../holospace.mjs";

const base = new URL("../", import.meta.url);
const fetchBytes = async (url) => new Uint8Array(await readFile(fileURLToPath(url)));
const enc = new TextEncoder();
const memoryKeep = () => { const m = new Map(); return { get: async (k) => m.get(k), set: async (k, v) => void m.set(k, v) }; };

test("an agent's branch, not promoted, is there again in a tab opened after its tab closed", { timeout: 300_000 }, async () => {
  const backing = memoryBacking(), keep = memoryKeep();
  const open = { base, fetchBytes, backing };
  // The holospace "home" holds a Prism project, as prism_init would leave it promoted.
  const { store } = await openHolospace({ reprove: "pinned", ...open });
  const toml = await store.putBlob(enc.encode('[app]\nname = "app"\n'));
  const record = await store.putBlob(enc.encode(JSON.stringify({ files: { "app/prism.toml": toml.label } })));
  await store.setTag("agent-tab/space", "home", record.label);

  const first = await openAgentTab({ open, keep, fetch: async () => assert.fail("no network") });
  const wrote = await first.call("write_file", { path: "app/app/src/A.lex.tex", content: "% kept\n" });
  assert.equal(wrote.result.written, "app/app/src/A.lex.tex");
  // The tab closes (a hosted tab asleep); another opens on the same store.
  const again = await openAgentTab({ open, keep, fetch: async () => assert.fail("no network") });
  const read = await again.call("read_file", { path: "app/app/src/A.lex.tex" });
  assert.equal(read.result, "% kept\n", JSON.stringify(read.result));
  // Still the branch, not the holospace's own files: promote has not run.
  assert.equal(JSON.parse(new TextDecoder().decode(await store.getBlob(await store.getTag("agent-tab/space", "home")))).files["app/app/src/A.lex.tex"], undefined);
});

test("planted: a damaged branch leaves the branch as the space's files, so keeping the space loses none of them (KN-53)", { timeout: 300_000 }, async () => {
  const map = new Map();
  const backing = memoryBacking(map), keep = memoryKeep();
  const open = { base, fetchBytes, backing };
  const { store } = await openHolospace({ reprove: "pinned", ...open });
  const toml = await store.putBlob(enc.encode('[app]\nname = "app"\n'));
  const record = await store.putBlob(enc.encode(JSON.stringify({ files: { "app/prism.toml": toml.label } })));
  await store.setTag("agent-tab/space", "home", record.label);
  // The branch's name is damaged: its bytes are not a label.
  map.set("tags/agent-tab/branch/home", enc.encode("not a label"));
  const tab = await openAgentTab({ open, keep, fetch: async () => assert.fail("no network") });
  assert.equal(tab.kept, "Your earlier work could not be read. It is kept aside, and you are starting fresh.", "the person is told");
  // New work outside the Prism project, so keeping it asks no check of a build; had the damage emptied the branch,
  // keeping it would take the space's own file away.
  const wrote = await tab.call("write_file", { path: "loose.lex.tex", content: "% new\n" });
  assert.equal(wrote.result?.written, "loose.lex.tex", JSON.stringify(wrote));
  const promoted = await tab.call("promote", {});
  assert.equal(promoted.answer, "ok", JSON.stringify(promoted));
  const files = JSON.parse(new TextDecoder().decode(await store.getBlob(await store.getTag("agent-tab/space", "home")))).files;
  assert.equal(files["app/prism.toml"], toml.label, "the space's own file is still there");
  assert.ok(files["loose.lex.tex"], "and the new one is kept beside it");
});
