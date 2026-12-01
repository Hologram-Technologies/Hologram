// Team policy (docs/CURSOR-PARITY.md 3.5; HK-35 policy, D14). A policy signed by an accepted team signer denies a
// provider: for two members with their own settings, that provider's models are gone and a call to one is refused by
// the model word. A policy that tries to widen is refused; one signed by an unknown or a revoked id is ignored; a forged
// signature is refused; each leaves the settings as they were.
import assert from "node:assert/strict";
import test from "node:test";
import { memoryBacking, openStore } from "../store.mjs";
import { SETTINGS_SCHEMA, grantFor } from "../agent-grants.mjs";
import { callModel } from "../agent-model.mjs";
import { signObject } from "../agent-capsule.mjs";
import { canonical } from "../agent-context.mjs";
import { POLICY_SCHEMA, effectiveSettings, keepPolicy, narrowed } from "../agent-policy.mjs";
import { ORIGIN, sessionOf, stranger } from "./devices-kit.mjs";
import { kernels } from "./helpers.mjs";

const space = `blake3:${"7".repeat(64)}`;
const lead = await sessionOf(await stranger());
const outsider = await sessionOf(await stranger());
const leadId = lead.account().id;
const verify = lead.verify;
const member = (extra = {}) => ({
  schema: SETTINGS_SCHEMA, privacy: "open", allowed: "network", budget: { perDay: 100000 }, runMode: "everything", mcp: [{ name: "linear", url: "https://mcp.linear.app/mcp", grant: "mcp-linear", classes: {} }],
  models: [{ model: "gpt-x", provider: "openai", secret: "openai", providerClass: "standard" }, { model: "claude-opus-5-5", provider: "anthropic", secret: "anthropic", providerClass: "noretention" }],
  team: { signers: [leadId], revoked: [] }, ...extra,
});
const DENY_OPENAI = { schema: POLICY_SCHEMA, name: "no-openai", providers: ["anthropic"], privacy: "private", allowed: "write", autoRun: false };

test("3.5: a signed policy denying a provider blocks it for every member, and the model word refuses the call", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  await keepPolicy(store, space, await signObject(lead, DENY_OPENAI));
  for (const settings of [member(), member({ allowed: "read", runMode: "ask", privacy: "local" })]) {
    const { settings: now, applied } = await effectiveSettings({ kernels, store, space, settings, verify, origin: ORIGIN });
    assert.deepEqual(applied.map((a) => a.answer), ["apply"]);
    assert.equal(grantFor(now, "gpt-x"), null, "the denied provider's model is not granted");
    assert.ok(grantFor(now, "claude-opus-5-5"), "the allowed provider's model still is");
    assert.ok(["private", "local"].includes(now.privacy) && now.allowed !== "network" && ["ask", "allowlist"].includes(now.runMode), "the floor and ceilings hold");
    await assert.rejects(callModel({ kernels, vault: null, store, provider: null, grant: grantFor(now, "gpt-x")?.grant ?? null, pack: { pack: { items: [], privacy: "open" }, text: "" }, messages: [] }), (e) => e.code === "agent.model" && e.answer !== "call");
  }
});

test("a widening policy is refused; an unknown or revoked signer is ignored; a forged signature is refused; none changes anything", async () => {
  const store = openStore(memoryBacking(new Map()), kernels);
  await keepPolicy(store, space, await signObject(lead, { schema: POLICY_SCHEMA, name: "widen", grant: { models: ["gpt-5"] } }));
  await keepPolicy(store, space, await signObject(lead, { ...DENY_OPENAI, autoRun: true }));
  await keepPolicy(store, space, await signObject(outsider, DENY_OPENAI));
  const forged = await signObject(lead, DENY_OPENAI);
  await keepPolicy(store, space, { ...forged, text: canonical({ ...DENY_OPENAI, name: "edited" }) });
  const settings = member();
  const { settings: now, applied } = await effectiveSettings({ kernels, store, space, settings, verify, origin: ORIGIN });
  assert.deepEqual(applied.map((a) => a.answer), ["refuse", "refuse", "ignore", "refuse"]);
  assert.equal(canonical(now), canonical(settings), "the member's settings are as they were");
  const revoked = await effectiveSettings({ kernels, store: await (async () => { const s = openStore(memoryBacking(new Map()), kernels); await keepPolicy(s, space, await signObject(lead, DENY_OPENAI)); return s; })(), space, settings: member({ team: { signers: [leadId], revoked: [leadId] } }), verify, origin: ORIGIN });
  assert.deepEqual(revoked.applied.map((a) => a.answer), ["ignore"]);
});

test("a policy only narrows: what it allows beyond the settings is not added", () => {
  const settings = member({ models: [{ model: "claude-opus-5-5", provider: "anthropic", secret: "anthropic", providerClass: "noretention" }], allowed: "read" });
  const { settings: now, change } = narrowed(settings, { schema: POLICY_SCHEMA, providers: ["anthropic", "openai"], models: ["claude-opus-5-5", "gpt-x"], allowed: "network" });
  assert.equal(change, "same");
  assert.deepEqual([now.models.length, now.allowed], [1, "read"]);
});
