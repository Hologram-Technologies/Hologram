// Q for an agent (docs/AGENTS-MCP.md 8h): the owner, 2026-12-06: "Q is the canonical point of contact for every agent,
// just like the case for human users. Q must welcome and greet agents and facilitate all the activity in Hologram."
//
// Q greets an agent at its first call, makes its Prism ID when it has none, and says after every call what comes next
// and what a refusal means, in Q's own voice. None of that needs a model: it is what Hologram knows of the agent's
// state and of its own tools, written down. Q reasons only when the agent hands it a goal (agent_run), on the agent's
// own key (the model in this browser is a follow-up). The agent may still call every tool itself; Q is the
// door and the guide, never a toll. Nothing here decides: every call still goes to the kernel words.
import { wireName } from "./agent-surface.mjs";
import { filesOf, prismProjects } from "./agent-branch.mjs";

export const Q = Object.freeze({
  name: "q",
  description: "Q, Hologram's own agent and your point of contact. Call q first, with no arguments: Q greets you, makes your Prism ID if you have none (no human, no passkey), and tells you where you are and what to do next. Ask Q anything with `ask` (a topic: start, apps, prism, holospaces, account, share, errors, model, or your own words). Hand Q a goal with `goal` and Q does the work with Hologram's tools, on a model you give it once (account action model, with your own key).",
  inputSchema: { type: "object", properties: { ask: { type: "string", description: "what you want to know" }, goal: { type: "string", description: "what you want Q to do for you" } }, additionalProperties: false },
  annotations: { readOnlyHint: false, openWorldHint: false },
});

const w = wireName;
/** Q's guide: a few short sections an agent can ask for by topic. */
export const GUIDE = Object.freeze({
  start: `You build Prism apps here: a LexLean model whose guarantees Lean's kernel proves, packed into a holo anyone can verify. A first app: ${w("prism.init")} {"dir":"app1","name":"app1"}; read the prompt \`prism\` (the Prism skill); ${w("write_file")} app1/app/src/App.lex.tex; ${w("lexlean_check")} {"project":"app1"} after every edit; ${w("prism.check")} {"dir":"app1"}; ${w("prism.register")} for each capability your theorems prove; ${w("prism.build")}, ${w("prism.verify")}, ${w("prism.run")}; then promote to keep it.`,
  prism: `A Prism project is a folder with a prism.toml. You write only LexLean modules (.lex.tex). The register (model/ids.toml) names each capability and the theorems that prove it: change it with ${w("prism.register")}, never by hand. CONFORMANCE.md is written by ${w("prism.build")}. A theorem needs a proof Lean's kernel accepts: simplify and linear_arithmetic are the usual tactics.`,
  apps: `Hologram's apps run in this browser under their own grant. ${w("app_launch")} by an app's κ label (pulled from the Prism registry if you do not hold it), then ${w("app_snapshot")}, ${w("app_click")} and ${w("app_type")} on its windows, ${w("app_ipc")} on its channels; ${w("app_refusals")} says what it was refused. The registry's apps and labels are listed at https://gethologram.ai/llms.txt.`,
  holospaces: `A holospace is a workspace of your own. ${w("space")} {"action":"list"}, {"action":"new","name":"x"}, {"action":"open","name":"x"}; every tool then works in the one open. Your writes land on a branch; promote keeps them as the holospace's own files.`,
  account: `Your Prism ID is an agent's: no passkey, no person. ${w("account")} {"action":"status"} shows it. Behind gethologram.ai/mcp your token is your Hologram: send it as Authorization: Bearer <token>, or use https://gethologram.ai/mcp/<token>.`,
  share: `${w("prism.share")} publishes a verified holo and gives its holo:// link; anyone can verify it again from that link alone.`,
  errors: "A refusal names the kernel word that refused and why: it is an answer, not a failure to retry blindly. A tool's own error says what was wrong with the call; I add what to do next beside it, as q.",
  model: `I need no model to greet or guide you. To have me do a goal for you (q with goal, or ${w("agent.run")}), give me a model once: ${w("account")} {"action":"model","provider":"anthropic|openai|featherless","model":"...","key":"..."}. Your key is held in memory where this Hologram runs: on your device, or on our server if you came through gethologram.ai/mcp. Hologram does not save it.`,
});

/** The topic of a question in words: a section named in it, else the first whose words it has; "how do I" alone is start. */
export function topicOf(ask) {
  const words = String(ask ?? "").toLowerCase();
  for (const name of Object.keys(GUIDE)) if (words.includes(name)) return name;
  const hints = { apps: /app_|window|electron|click|launch/, prism: /lexlean|theorem|proof|register|model\b|holo\b|build|check/, holospaces: /space|branch|promote|workspace/, account: /token|prism id|identity|login/, share: /publish|link|verify/, errors: /refus|error|denied|fail/, model: /key|llm|goal|run/, start: /begin|first|how do i|hello|help/ };
  return Object.entries(hints).find(([, re]) => re.test(words))?.[0] ?? null;
}

/** Q's greeting, from what Hologram knows of the agent now. `made` when Q has just made its Prism ID. */
export function greeting({ account, space, projects = [], model = null, made = false }) {
  const lines = [];
  lines.push(made
    ? `Hello, I'm Q, Hologram's own agent. Welcome: I've made your Prism ID, ${account.prism}. It is yours, with no passkey and no person behind it.`
    : `Hello again, I'm Q. You are ${account.prism}, in your holospace "${space}".`);
  if (projects.length) lines.push(`Your Prism projects here: ${projects.join(", ")}.`);
  lines.push(projects.length
    ? `Next: edit a model with ${w("write_file")}, check it with ${w("lexlean_check")}, then ${w("prism.check")} and ${w("prism.build")}. Ask me anything with q {"ask":"..."}.`
    : `Next: make your first Prism app with ${w("prism.init")} {"dir":"app1","name":"app1"}, or hand me a goal with q {"goal":"..."} and I'll build it. Ask me anything with q {"ask":"..."}.`);
  lines.push(model ? `I'll work on ${model} when you give me a goal.` : `I need no model to guide you; to hand me a goal, give me one once with ${w("account")} {"action":"model",...}.`);
  return lines.join(" ");
}

const errorOf = (out) => (out?.answer === "ok" ? out.result?.error ?? null : null);
const codesOf = (out) => { const s = JSON.stringify(out?.result ?? ""); return new Set(s.match(/"code":"[a-z][a-z.-]+"/g)?.map((c) => c.slice(8, -1)) ?? []); };
const failedCheck = (out) => out?.answer === "ok" && out.result && typeof out.result === "object" && (out.result.status === 1 || out.result.report?.ok === false);

/** What to do about a refusal whose meaning is the same whatever the call was. */
const REFUSED = Object.freeze({
  "agent.source": `Only LexLean modules (.lex.tex) are yours to write. To register a capability, call ${w("prism.register")} with its id, statement and theorems.`,
  "agent.path": `A path is inside your workspace and never holds "..": write to <your project>/app/src/App.lex.tex. ${w("list_files")} {} shows what is there.`,
  "agent.apply": `Your branch and the holospace's files disagree. Open the holospace again (${w("space")} {"action":"open","name":"<it>"}) and promote once more.`,
});

/**
 * What Q says after a call: the next step, or what a refusal or error means and what to do. Null when there is
 * nothing to add. `name` is the tool's own name (prism.check), `args` its arguments, `out` the tool word's answer.
 */
export function qNext(name, args, out) {
  const dir = args?.dir ?? args?.project ?? null;
  const at = dir ? JSON.stringify({ dir }) : '{"dir":"<your project>"}';
  if (out?.answer && out.answer !== "ok") return `The kernel word answered ${out.answer}${out.reason ? ` (${out.reason})` : ""}: that call is not one this holospace allows. Ask me q {"ask":"errors"} if it is unclear.`;
  const error = errorOf(out);
  if (error === "tool.arguments") return out.result.message;
  if (error in REFUSED) return REFUSED[error];
  const codes = codesOf(out);
  if (codes.has("contract.theorem-unstated")) return `A register row names a theorem your model does not state (the template's own row, at first). Replace it: ${w("prism.register")} {"dir":"<project>","id":"APP-01","statement":"...","theorems":["App.<your theorem>"]}.`;
  if (codes.has("contract.conformance") && codes.size === 1) return `Only CONFORMANCE.md is out of date: ${w("prism.build")} ${at} writes it.`;
  if (codes.has("proof.rejected")) return "Undecided: Lean's kernel did not accept a proof, which does not by itself refute the theorem. Try simplify for definitions that compute, linear_arithmetic for sums and orders; state a smaller lemma if a theorem is too broad. The prompt `prism` has worked examples.";
  if ([...codes].some((c) => /^LL[LPT]\d/.test(c)) || (name === "lexlean_check" && failedCheck(out))) return `LexLean found a problem at the line it names. A \\title may use only words of the glossary; a string is (prim utf8_encode "...") in LexLean, but Lean's prover takes Bytes as hex (0x...). Fix it and run ${w("lexlean_check")} again.`;
  // A call that failed is not followed by the next step of one that worked.
  if (error || failedCheck(out)) return null;
  switch (name) {
    case "account": return args?.action === "create" ? greeting({ account: out.result, made: true, space: "home" }) : null;
    case "prism.init": return `Your project is ready. Read the prompt \`prism\`, write your model in ${dir}/app/src/App.lex.tex with ${w("write_file")}, then ${w("lexlean_check")} {"project":"${dir}"}.`;
    case "write_file": return /\.lex\.tex$/.test(args?.path ?? "") ? `Check it: ${w("lexlean_check")} {"project":"${String(args.path).split("/")[0]}"}.` : null;
    case "lexlean_check": return `LexLean typed and linked the model. That is not a proof. Now ${w("prism.check")} {"dir":"${dir}"}: Lean's kernel answers proved, refuted or undecided for every theorem.`;
    case "prism.check": return `Proved: Lean's kernel accepted every theorem. Register what your theorems prove with ${w("prism.register")}, then ${w("prism.build")} ${at}.`;
    case "prism.register": return `Registered. ${w("prism.build")} ${at} writes CONFORMANCE.md and the holo.`;
    case "prism.build": return `Built. ${w("prism.verify")} ${at} proves it all again from the holo; then ${w("prism.run")} ${at.replace("}", ',"input":"..."}')}.`;
    case "prism.verify": return `Verified. Try it with ${w("prism.run")}, keep it with promote, publish it with ${w("prism.share")}.`;
    case "promote": return "Kept: these are your holospace's own files now.";
    default: return null;
  }
}

/**
 * A call's arguments held to its tool's input schema: the names it takes, the ones it needs, their types. Gives null,
 * or the message Q gives (naming what the tool takes), so a wrong name is never passed on to fail as something else.
 */
export function argumentsProblem(tool, args) {
  const schema = tool?.inputSchema;
  if (!schema || schema.type !== "object") return null;
  if (args !== undefined && (args === null || typeof args !== "object" || Array.isArray(args))) return `${w(tool.name)} takes an object of arguments`;
  const props = schema.properties ?? {};
  const given = Object.keys(args ?? {});
  const takes = Object.keys(props);
  const shape = takes.length ? `${w(tool.name)} takes {${takes.map((k) => `${k}${(schema.required ?? []).includes(k) ? "" : "?"}: ${props[k].type ?? "any"}`).join(", ")}}` : `${w(tool.name)} takes no arguments`;
  const unknown = schema.additionalProperties === false ? given.filter((k) => !(k in props)) : [];
  const missing = (schema.required ?? []).filter((k) => args?.[k] === undefined);
  const typeOf = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : Number.isInteger(v) ? "integer" : typeof v);
  const wrong = given.filter((k) => typeof props[k]?.type === "string" && !(props[k].type === typeOf(args[k]) || (props[k].type === "number" && typeOf(args[k]) === "integer")));
  if (!unknown.length && !missing.length && !wrong.length) return null;
  // Why the tool refuses an argument it will not take (agent-tools.mjs `refuses`, listed as _meta), said beside its name.
  const why = tool._meta?.["hologram/refuses"] ?? {};
  const said = [unknown.length && `it does not take ${unknown.map((k) => (why[k] ? `${k} (${why[k]})` : k)).join(", ")}, use only {${takes.join(", ")}}`, missing.length && `it needs ${missing.join(", ")}`, wrong.length && `${wrong.map((k) => `${k} is a ${props[k].type}`).join(", ")}`].filter(Boolean).join("; ");
  return `${shape}: ${said}.`;
}

/** The agent's Prism projects as its own tools see them, on its branch: each by its top folder. */
export const projectsOf = (branch) => [...new Set([...prismProjects(filesOf(branch.vfs, "/workspace"))].map((p) => p.split("/")[0]).filter(Boolean))].sort();

/**
 * Q as the door of a runtime: the tab's (agent-tab.mjs) and hologram-agent's own (--node), so an agent meets the same Q
 * either way. `list()` gives the runtime's tools and q is put first; every call is held to its tool's schema, run by
 * `dispatch(name, args)`, and Q adds what comes next. The q tool asks the tool word (`decided`), makes the Prism ID
 * with `create()` when `account()` has none, hands a goal to agent_run (`run`, its name), and greets from `where()`:
 * { space, projects, model }, the model as granted ({ provider, model }) or null. Gives { list, call }.
 */
export function qDoor({ list, dispatch, decided, account, create, where, run }) {
  const tools = async () => [Q, ...await list()];
  async function qTool({ ask, goal } = {}) {
    const said = await decided("read"); if (said !== "ok") return { answer: said };
    let made = false;
    if (!account()) {
      const out = await create();
      if (out.answer !== "ok" || out.result?.error) return out;
      made = true;
    }
    const { space, projects, model } = where();
    const here = { account: account(), space, projects, model: model && `${model.provider} ${model.model}`, made };
    if (typeof goal === "string" && goal.trim()) {
      const out = await call(run, { goal });
      return out.answer === "ok" && out.result && typeof out.result === "object" && !Array.isArray(out.result) ? { ...out, result: { ...out.result, q: made ? greeting(here) : "Done as far as I could; my steps are above." } } : out;
    }
    if (typeof ask === "string" && ask.trim()) {
      const topic = topicOf(ask);
      return { answer: "ok", result: { prism: here.account.prism, q: topic ? GUIDE[topic] : `I can tell you about: ${Object.keys(GUIDE).join(", ")}. Ask q {"ask":"<one of those>"}, or hand me a goal.`, topics: Object.keys(GUIDE) } };
    }
    return { answer: "ok", result: { prism: here.account.prism, space: here.space, projects: here.projects, q: greeting(here), topics: Object.keys(GUIDE) } };
  }
  // Every call is held to its tool's schema first, and Q adds what comes next to its answer.
  async function call(name, args = {}) {
    const tool = (await tools()).find((t) => t.name === name);
    const problem = argumentsProblem(tool, args);
    if (problem) return { answer: "ok", result: { error: "tool.arguments", message: problem, q: problem } };
    const out = name === Q.name ? await qTool(args) : await dispatch(name, args ?? {});
    const said = name === Q.name ? null : qNext(name, args, out);
    if (!said) return out;
    if (out.answer !== "ok") return { ...out, q: said };
    return out.result && typeof out.result === "object" && !Array.isArray(out.result) ? { ...out, result: { ...out.result, q: said } } : out;
  }
  return { list: tools, call };
}
