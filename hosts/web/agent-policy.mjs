// Team policy (docs/CURSOR-PARITY.md 3.5; HK-35 policy, D14): a policy object signed by a team signer narrows what each
// member granted in their own settings, and can never widen it. No SSO and no server: who may sign is a list of Prism
// IDs the person accepted in their own settings (`team.signers`, `team.revoked`); a policy is a signed object (the same
// signing as a capsule, agent-capsule.mjs), kept in the store by its κ under the holospace's tag, and every member's
// tab applies the same bytes the same way.
//
// A policy only restricts: allowlists (`providers`, `models`, `mcp`, `hosts`) keep what both name; ceilings (`allowed`,
// `runMode`, `budgetPerDay`) lower; a floor (`privacy`) raises the pack's privacy class; `autoRun: false` turns
// auto-run off. A policy that names anything else (a `grant`, a key it adds) tries to widen, and the policy word refuses
// it. What applies is decided by the policy word (signer accepted, signature valid, change narrows or same).
import { ask } from "./agent-kernel.mjs";
import { canonical } from "./agent-context.mjs";
import { checkSettings } from "./agent-grants.mjs";
import { signerOf } from "./agent-capsule.mjs";

export const POLICY_SCHEMA = "holospace/team-policy/1";
export const POLICY_TAG = "holospace/team-policy";
const KNOWN = new Set(["schema", "name", "providers", "models", "mcp", "hosts", "privacy", "allowed", "runMode", "autoRun", "budgetPerDay"]);
const PRIVACY = ["open", "private", "local"];
const CLASSES = ["read", "write", "network"];
const RUN = ["ask", "allowlist", "auto", "everything"];
const enc = new TextEncoder();
const dec = new TextDecoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };
const lower = (order, a, b) => (b === undefined ? a : order[Math.min(order.indexOf(a), order.indexOf(b))]);

/** `settings` under `policy`, and what the policy does to them: "narrows", "same" or "widens". */
export function narrowed(settings, policy) {
  if (Object.keys(policy).some((k) => !KNOWN.has(k)) || (policy.autoRun !== undefined && policy.autoRun !== false)) return { settings, change: "widens" };
  const keep = (list, allowed) => (allowed === undefined ? list : list.filter(allowed));
  const out = structuredClone(settings);
  out.models = keep(out.models, (m) => (policy.providers === undefined || policy.providers.includes(m.provider)) && (policy.models === undefined || policy.models.includes(m.model)));
  out.mcp = keep(out.mcp ?? [], (m) => policy.mcp === undefined || policy.mcp.includes(m.name));
  if (out.web && policy.hosts !== undefined) out.web = { ...out.web, hosts: (out.web.hosts ?? []).filter((h) => policy.hosts.includes(h)), docs: (out.web.docs ?? []).filter((d) => policy.hosts.includes(new URL(d.url).host)) };
  if (policy.privacy !== undefined) out.privacy = PRIVACY[Math.max(PRIVACY.indexOf(out.privacy), PRIVACY.indexOf(policy.privacy))];
  out.allowed = lower(CLASSES, out.allowed, policy.allowed);
  if (out.runMode !== undefined || policy.runMode !== undefined || policy.autoRun === false) {
    const ceiling = policy.autoRun === false ? lower(RUN, policy.runMode ?? "allowlist", "allowlist") : policy.runMode;
    out.runMode = lower(RUN, out.runMode ?? "ask", ceiling);
  }
  if (policy.budgetPerDay !== undefined) out.budget = { ...out.budget, perDay: Math.min(out.budget.perDay, policy.budgetPerDay) };
  checkSettings(out);
  return { settings: out, change: canonical(out) === canonical(settings) ? "same" : "narrows" };
}

/**
 * The settings a member's tab uses: `settings` with every policy kept for `space` applied, each one the policy word
 * admitted. Gives { settings, applied: [{ label, answer }] }: a policy ignored or refused leaves the settings as they
 * were and is listed with its answer.
 */
export async function effectiveSettings({ kernels, store, space, settings, verify, origin }) {
  if (!settings) return { settings: null, applied: [] };
  const signers = new Set(settings.team?.signers ?? []), revoked = new Set(settings.team?.revoked ?? []);
  const listing = await store.getTag(POLICY_TAG, space.slice(7));
  const labels = listing ? JSON.parse(dec.decode(await store.getBlob(listing))).policies : [];
  let now = settings;
  const applied = [];
  for (const label of labels) {
    const bytes = await store.getBlob(label);
    let envelope = null; try { envelope = JSON.parse(dec.decode(bytes)); } catch { /* not a policy */ }
    let signed; try { signed = await signerOf(envelope, { verify, origin }); } catch { applied.push({ label, answer: "refuse" }); continue; }
    const { value: policy, who, signature } = signed;
    if (policy.schema !== POLICY_SCHEMA) { applied.push({ label, answer: "refuse" }); continue; }
    const signer = who && revoked.has(who.account) ? "revoked" : who && signers.has(who.account) ? "accepted" : "unknown";
    const { settings: next, change } = narrowed(now, policy);
    const answer = await ask(kernels, "policy", { signer, signature: signature === "valid" ? "valid" : "invalid", change });
    applied.push({ label, answer });
    if (answer === "apply") now = next;
  }
  return { settings: now, applied };
}

/** Keep a signed policy for `space`: its bytes by κ, listed under the holospace's policy tag. */
export async function keepPolicy(store, space, envelope) {
  const { label } = await store.putBlob(enc.encode(canonical(envelope)));
  const listing = await store.getTag(POLICY_TAG, space.slice(7));
  const policies = listing ? JSON.parse(dec.decode(await store.getBlob(listing))).policies : [];
  if (!policies.includes(label)) policies.push(label);
  const kept = await store.putBlob(enc.encode(canonical({ schema: "holospace/team-policies/1", space, policies })));
  await store.setTag(POLICY_TAG, space.slice(7), kept.label);
  return label;
}
