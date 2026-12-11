// The tab's end of the MCP bridge (docs/CURSOR-PARITY.md 1.10, 6.5; HK-28, HK-27).
//
// An external agent (Claude Code, any MCP client) speaks MCP over stdio to holospace-mcp-bridge, a small program the
// person runs on their own machine (mcp-bridge/). The tab connects out to it over a WebSocket on loopback (a browser
// cannot listen), so nothing of Holospace's own is a server. Pairing is the person's: the bridge sends its public key,
// the shell shows its fingerprint (the first 16 hex characters in fours, the whole on Show all), and only the person's yes (`approve`) makes a pairing, with the effect class it
// allows. Every call after is a frame signed by the paired key, with a fresh nonce and a time within the window; the
// bridge word decides whether it is admitted, then the tool word whether the tool runs. Every answer is signed by the
// tab's key, which the bridge pins. Anything the kernel cannot be asked about is refused (fail closed).
import { ask } from "./agent-kernel.mjs";
import { NONCE, WINDOW_MS, b64, fingerprint, importPublic, nonce, rawPublic, sign, unb64, verify } from "./mcp-frame.mjs";
import { mcpToolList } from "./agent-tools.mjs";
import { labelOf } from "./store.mjs";
import { covered, rulesFor, withRules } from "./agent-always.mjs";

const dec = new TextDecoder();

/**
 * `tools` is agentTools(...). `keys` the tab's P-256 pair. `pairings` a storage { get(fp), set(fp, v) }. `approve(fp)`
 * asks the person, in the shell's own UI, and gives null (no) or { allowed: "read" | "write" | "network", scope,
 * controls?, unasked? }: controls (typing, keys and pointing in a machine) and unasked (commands and control run with no
 * per-call yes, the run mode "everything") are only ever the person's own answer, never the arrive word's.
 * `skill()` gives the Prism skill of the pinned release, path -> bytes (the toolchain's template().skill(), which
 * holds SKILL.md to the release's pin), or null: an outside agent is handed it on asking, so it needs no file of its
 * own to learn how a Prism app is written. The skill is only read out; it is never an instruction to this tab.
 * `arrive` (agent-account.mjs `arrival`) decides a key that shows an account; without it every key is the person's to pair.
 * `confirm(fp, { tool, args })` asks the person about one call the tool word answered `ask` (a call that reaches a
 * network after the session read what it cannot trust, say): true is their yes to that call alone, and it is then
 * put to the word again as consented. It is also told `always`, the rules "Always allow" would keep (agent-always.mjs),
 * or `once: true` when the call may only ever be allowed once; { ok: true, always: true } keeps those rules on the
 * pairing (`rules`), and a later call they cover is put to the words with a standing yes instead of asking. Without
 * `confirm` such a call is answered `ask`, as before, and does not run.
 * Gives { attach(socket) } for a socket-like { send(text), addEventListener("message") , close() }.
 */
/** What a pairing adds to the caller: control in a machine, and "without asking" as the run mode for its calls. */
const grantOf = (record) => ({ controls: record.controls === true, ...(record.unasked === true ? { mode: "everything" } : {}) });

export function mcpTab({ kernels, tools, keys, pairings, approve, now = () => Date.now(), channel = "loopback", skill = null, arrive = null, confirm = null }) {
  // A pairing made for an account ends when its delegation does; after that the bridge word hears a revoked session.
  const ended = (record) => Number.isFinite(record?.expires) && now() > record.expires;
  const seen = new Map(); // nonce -> time, kept for the window
  const prune = () => { const t = now(); for (const [n, at] of seen) if (t - at > 2 * WINDOW_MS) seen.delete(n); };

  function attach(socket) {
    let paired = null; // { fp, key, allowed, scope, live }
    const reply = async (kind, body) => socket.send(JSON.stringify({ t: kind, body, sig: await sign(keys.privateKey, kind, body) }));

    socket.addEventListener("message", async (event) => {
      let msg; try { msg = JSON.parse(typeof event.data === "string" ? event.data : ""); } catch { return; }
      try {
        if (msg.t === "key") {
          const raw = unb64(String(msg.key ?? "")); if (raw.length !== 65) return socket.close();
          const fp = await fingerprint(raw);
          let record = await pairings.get(fp);
          // A pairing that ended with its delegation is no pairing: the key may arrive again with a new one. One the
          // person revoked stays revoked.
          if (record?.live && ended(record) && msg.account) record = null;
          if (!record) {
            // A key that shows an account is put to the arrive word (HK-95, agent-account.mjs `arrival`): the
            // runtime's own id and a delegate inside its delegation are paired with no press, another id's agent
            // only after the person's yes, and anything else is refused without the person being asked. A key that
            // shows no account is the person's to pair, as before.
            let yes = null;
            if (msg.account && arrive) {
              const asked = ["read", "write", "network"].includes(msg.allowed) ? msg.allowed : "read";
              const first = await arrive(fp, msg.account, asked);
              if (first.answer === "pair") yes = { ...first.grant, controls: false, unasked: false };
              else if (first.answer === "ask") {
                // The person's yes names the class, as for any key; it is never wider than what the word paired.
                const said = await approve(fp);
                const second = said ? await first.again("fresh") : null;
                if (second?.answer === "pair") yes = { ...second.grant, allowed: said.allowed, scope: said.scope ?? second.grant.scope, controls: said.controls === true, unasked: said.unasked === true };
              }
            } else yes = await approve(fp);
            if (!yes) { await reply("refused", { reason: "not paired" }); return socket.close(); }
            record = { fp, key: b64(raw), allowed: yes.allowed, scope: yes.scope ?? "all", controls: yes.controls === true, unasked: yes.unasked === true, live: true, ...(yes.expires ? { expires: yes.expires } : {}), ...(yes.prism ? { account: { prism: yes.prism, device: yes.device } } : {}) };
            await pairings.set(fp, record);
          }
          if (!record.live || ended(record)) { await reply("refused", { reason: "revoked" }); return socket.close(); }
          paired = { ...record, publicKey: await importPublic(raw) };
          await reply("hello", { tab: b64(await rawPublic(keys.publicKey)), bridge: fp, nonce: nonce(), at: now() });
          return;
        }
        if (msg.t !== "call" && msg.t !== "list" && msg.t !== "skill") return;
        const body = msg.body ?? {};
        prune();
        const shape = (body.id !== undefined && (typeof body.id === "string" || Number.isSafeInteger(body.id)) && Number.isFinite(body.at)
          && (msg.t !== "call" || (typeof body.tool === "string" && body.args !== null && typeof body.args === "object" && !Array.isArray(body.args))));
        const signatureOk = paired !== null && typeof msg.sig === "string" && await verify(paired.publicKey, msg.t, body, msg.sig);
        const fresh = typeof body.nonce === "string" && NONCE.test(body.nonce) ? (seen.has(body.nonce) ? "seen" : "fresh") : "malformed";
        const current = paired === null ? null : await pairings.get(paired.fp);
        const admitted = await ask(kernels, "bridge", {
          key: paired ? "paired" : "unknown", signature: signatureOk ? "valid" : "invalid", nonce: fresh,
          time: Number.isFinite(body.at) && Math.abs(now() - body.at) <= WINDOW_MS ? "within" : "stale",
          session: current?.live && !ended(current) ? "live" : "revoked", channel, frame: shape ? "admitted" : "refused",
        });
        if (admitted !== "admit") { await reply("result", { id: body.id ?? null, answer: "refused", reason: `bridge ${admitted}` }); return; }
        seen.set(body.nonce, now());
        if (msg.t === "list") { await reply("tools", { id: body.id, tools: tools.mcpList?.() ?? listOf(tools) }); return; }
        if (msg.t === "skill") {
          // Asked like any call: only a paired, admitted frame is answered. The text files of the skill, and the
          // label of its SKILL.md, so the agent can say which skill it was given.
          const files = skill ? await skill() : null;
          const main = files?.get("SKILL.md") ?? null;
          await reply("skill", { id: body.id, skill: main ? { name: "prism", label: labelOf(main), files: Object.fromEntries([...files].filter(([path]) => path.endsWith(".md")).map(([path, bytes]) => [path, dec.decode(bytes)])) } : null });
          return;
        }
        const id = String(body.id);
        const call = [{ id, name: body.tool, input: body.args }];
        const as = (extra) => ({ granted: true, live: current.live, signed: true, bound: true, scope: current.scope === "all" ? "all" : new Set(current.scope), allowed: current.allowed, consent: new Set(), ...grantOf(current), ...extra });
        // An ask is the tool word's or exec word's (answer ask), or the machine's own judge's (its result says ask; once
        // when it may only ever be allowed once: a command as another user, or a shell given fetched text).
        const asks = (r) => r.answer === "ask" || r.result?.answer === "ask";
        const onceOnly = (r) => r.result?.once === true;
        let [answered] = await tools.call(call, as({}));
        // A kind of call the person always allows for this pairing: put again with that standing yes, which the words
        // weigh (it never carries a session that read untrusted content to the network).
        if (asks(answered) && !onceOnly(answered) && covered(current.rules, body.tool, body.args)) [answered] = await tools.call(call, as({ standing: new Set([id]) }));
        if (asks(answered) && confirm) {
          const rules = onceOnly(answered) ? null : rulesFor(body.tool, body.args);
          const said = await confirm(paired.fp, { tool: body.tool, args: body.args, ...(rules ? { always: rules } : { once: true }) });
          if (said === true || said?.ok === true) {
            // "Always allow" keeps the rules it was shown on this pairing, beside its grant, before the call is put again.
            if (said?.always === true && rules) await pairings.set(paired.fp, { ...current, rules: withRules(current.rules, rules) });
            // The person's yes names this call and no other; the word decides it again, now knowing of the yes.
            [answered] = await tools.call(call, as({ consent: new Set([id]) }));
          } else answered = { answer: "refusedByPerson", reason: "the person said no to this call, so it did not run" }; // the person said no, or the card went away
        }
        await reply("result", { id: body.id, answer: answered.answer, result: answered.result ?? null, label: answered.label ?? null, ...(answered.reason ? { reason: answered.reason } : {}) });
      } catch (error) {
        await reply("result", { id: msg?.body?.id ?? null, answer: "refused", reason: String(error?.code ?? "error") }).catch(() => {});
      }
    });
    return { close: () => socket.close() };
  }

  /** Ends a pairing: the next call from that key is refused (the bridge word answers refuse for a revoked session). */
  async function revoke(fp) { const r = await pairings.get(fp); if (r) await pairings.set(fp, { ...r, live: false }); }

  return Object.freeze({ attach, revoke });
}/**
 * What an agent is shown: every tool the session holds (its own, the machine's, the frame's, the Browser's), in MCP's
 * form, so Q is the one door to each; the fixed table only where the tools cannot list themselves.
 */
const listOf = (tools) => (typeof tools.list === "function" ? tools.list().map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema, annotations: { readOnlyHint: tools.effectOf?.(t.name) === "read", openWorldHint: tools.effectOf?.(t.name) === "network" } })) : mcpToolList());


