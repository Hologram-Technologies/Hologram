"""Writes the agent kernel's rule tables (holospace/kernel-spec/1) into shell/test/specs/, one per word, after checking
on every request that each stated guarantee holds and each example answers as stated. A dev aid: the kernel decides;
this only writes the tables kgen.py renders and Lean's kernel then proves. Usage: agent_specs.py <repo>"""
import itertools, json, sys

def W(field, value): return {"field": field, "op": "is", "value": value}
def rule(i, when, then, why):
    return {"id": f"REQ-{i:03d}", "when": [W(f, v) for f, v in when], "then": then, "why": why,
            "says": "when " + " and ".join(f"{f} is {v}" for f, v in when) + f" then {then}"}
def prop(i, kind, when, then, why):
    return {"id": f"INV-{i:03d}", "kind": kind, "when": [W(f, v) for f, v in when], "then": then, "why": why,
            "says": f"{kind} when " + " and ".join(f"{f} is {v}" for f, v in when) + f" then {then}"}

SPECS = []
def spec(word, hk, title, purpose, fields, outcomes, rules, otherwise, owhy, props, examples, statement):
    SPECS.append(dict(word=word, hk=hk, title=title, purpose=purpose, fields=fields, outcomes=outcomes, rules=rules,
                      otherwise=otherwise, owhy=owhy, props=props, examples=examples, statement=statement))

def write(repo, d):
    s = {"schema": "holospace/kernel-spec/1", "actors": [], "limits": {}, "meanings": {}, "name": f"holospace-{d['word']}",
         "title": f"{d['title']} ({d['hk']})", "word": d["word"], "purpose": d["purpose"], "statement": d["statement"],
         "fields": [{"kind": "choice", "name": n, "values": v, "means": m} for n, v, m in d["fields"]],
         "outcomes": d["outcomes"], "rules": [rule(i + 1, *r) for i, r in enumerate(d["rules"])],
         "otherwise": d["otherwise"], "otherwiseWhy": d["owhy"],
         "properties": [prop(i + 1, *p) for i, p in enumerate(d["props"])],
         "examples": [{"request": q, "response": a} for q, a in d["examples"]]}
    names = [f[0] for f in d["fields"]]
    def judge(vals):
        for r in s["rules"]:
            if all(vals[w["field"]] == w["value"] for w in r["when"]): return r["then"]
        return s["otherwise"]
    for combo in itertools.product(*[f[1] for f in d["fields"]]):
        vals = dict(zip(names, combo)); a = judge(vals)
        for p in s["properties"]:
            if all(vals[w["field"]] == w["value"] for w in p["when"]):
                assert (a == p["then"]) == (p["kind"] == "always"), (d["word"], p["id"], combo, a)
    for q, a in d["examples"]:
        assert judge(dict(zip(names, q.split()))) == a, (d["word"], q)
    with open(f"{repo}/shell/test/specs/{d['word']}.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(s, f, ensure_ascii=False, separators=(",", ":"))
    print(d["word"], len(s["rules"]), "rules", len(s["properties"]), "properties")

# HK-23 egress
spec("egress", "HK-23", "Where a request from the tab may go",
 "decide, for each request the agent surface sends, whether it goes straight to its host, through a relay the person enabled, or nowhere",
 [("host", ["granted", "ungranted", "loopback"], "whether the person granted this host, did not, or it is this machine's loopback"),
  ("scheme", ["https", "http"], "whether the request is over HTTPS"),
  ("cors", ["yes", "no"], "whether the host answers a browser's cross-origin request"),
  ("relay", ["none", "enabled"], "whether the person enabled a relay for this host"),
  ("pack", ["none", "open", "private", "local"], "the most private class of what the request carries: nothing of the person's, open, private, or for this machine only")],
 ["direct", "relay", "refuse"],
 [([("host", "ungranted")], "refuse", "nothing goes to a host the person did not grant"),
  ([("pack", "local"), ("host", "granted")], "refuse", "what is for this machine only never leaves it"),
  ([("scheme", "http"), ("host", "granted")], "refuse", "a remote host is reached only over HTTPS"),
  ([("cors", "no"), ("relay", "enabled")], "relay", "a host that refuses browsers is reached only through the relay the person enabled, labelled"),
  ([("cors", "no")], "refuse", "with no relay, a host that refuses browsers is not reached")],
 "direct", "a granted host over HTTPS that answers browsers, or loopback, is reached directly",
 [("never", [("host", "ungranted")], "direct", "no ungranted host is reached"),
  ("never", [("host", "ungranted")], "relay", "no ungranted host is reached through a relay"),
  ("never", [("pack", "local"), ("host", "granted")], "direct", "local-only content never goes to a remote host"),
  ("never", [("pack", "local"), ("host", "granted")], "relay", "local-only content never goes through a relay"),
  ("never", [("scheme", "http"), ("host", "granted")], "direct", "no remote request without HTTPS"),
  ("never", [("scheme", "http"), ("host", "granted")], "relay", "no remote request without HTTPS, relayed or not"),
  ("never", [("relay", "none")], "relay", "nothing is relayed unless the person enabled the relay"),
  ("never", [("cors", "no")], "direct", "a host that refuses browsers is never reached directly"),
  ("always", [("host", "granted"), ("scheme", "https"), ("cors", "yes"), ("pack", "private")], "direct", "a granted host over HTTPS that answers browsers is reached directly")],
 [("granted https yes none open", "direct"), ("ungranted https yes none none", "refuse"), ("granted https no enabled private", "relay"),
  ("granted https yes none local", "refuse"), ("loopback http yes none local", "direct")],
 "A request from the tab's agent surface goes directly only to a host the person granted, over HTTPS, that answers browsers, or to loopback; through a relay only when the person enabled one for that host; never to an ungranted host, never without HTTPS to a remote host, and never carrying local-only content off this machine")

# HK-24 secret
SECRETLESS = ["page", "ide", "extension", "view", "model", "tool", "mcp"]
spec("secret", "HK-24", "Who may use or see a sealed secret",
 "decide whether a sealed key or token is attached to a request, or revealed, for the principal that asks",
 [("principal", ["worker"] + ["person"] + SECRETLESS, "who asks: the secret worker, the person in the shell's own UI, the page, the IDE frame, an editor extension, an app's View, a model reply, a tool's output, or an MCP client"),
  ("action", ["attach", "reveal"], "attach the secret to a request, or reveal its value"),
  ("host", ["granted", "other"], "whether the request goes to the host its grant names"),
  ("consent", ["none", "fresh"], "whether the person said yes just now, in the shell's own UI")],
 ["allow", "refuse"],
 [([("principal", "worker"), ("action", "attach"), ("host", "granted")], "allow", "only the secret worker attaches a secret, and only to the host its grant names"),
  ([("principal", "person"), ("action", "reveal"), ("consent", "fresh")], "allow", "the person may see their own secret when they ask just now")],
 "refuse", "anyone else, any other host, any reveal without a fresh yes",
 [("never", [("principal", p)], "allow", f"the {p} never attaches or sees a secret") for p in SECRETLESS] +
 [("never", [("action", "attach"), ("host", "other")], "allow", "a secret never goes to a host its grant does not name"),
  ("never", [("action", "reveal"), ("consent", "none")], "allow", "a secret is never revealed without the person's fresh yes"),
  ("never", [("principal", "worker"), ("action", "reveal")], "allow", "the secret worker never reveals a secret"),
  ("always", [("principal", "worker"), ("action", "attach"), ("host", "granted")], "allow", "the secret worker attaches a secret to its granted host")],
 [("worker attach granted none", "allow"), ("ide attach granted fresh", "refuse"), ("model reveal granted fresh", "refuse"),
  ("person reveal other fresh", "allow"), ("worker attach other none", "refuse")],
 "A sealed secret is attached to a request only by the secret worker and only to the host its grant names, and revealed only to the person on a fresh yes; the page, the IDE, an extension, a View, a model reply, a tool's output and an MCP client never attach or see one")

# HK-25 model
spec("model", "HK-25", "Whether a model call is made", "decide whether the agent surface calls a model with a context pack",
 [("grant", ["granted", "none"], "whether the person granted this model for this holospace"),
  ("pack", ["admitted", "refused"], "whether every item of the pack was admitted by the context word"),
  ("privacy", ["open", "private", "local"], "the most private class in the pack"),
  ("provider", ["local", "noretention", "standard"], "where the model runs: in this tab, at a provider that keeps nothing, or at one that may keep requests"),
  ("weights", ["remote", "pinned", "unpinned"], "for a model in the tab, whether its weights are the pinned κ; remote for a provider's model"),
  ("budget", ["within", "over"], "whether the call stays within the person's token and spend budget")],
 ["call", "refuse"],
 [([("grant", "none")], "refuse", "no model the person did not grant"),
  ([("pack", "refused")], "refuse", "no pack with an item the context word refused"),
  ([("budget", "over")], "refuse", "nothing past the person's budget"),
  ([("privacy", "local"), ("provider", "noretention")], "refuse", "local-only content stays in this tab"),
  ([("privacy", "local"), ("provider", "standard")], "refuse", "local-only content stays in this tab"),
  ([("privacy", "private"), ("provider", "standard")], "refuse", "private content goes only to a model that keeps nothing"),
  ([("provider", "local"), ("weights", "unpinned")], "refuse", "a model in the tab runs only pinned weights"),
  ([("provider", "local"), ("weights", "remote")], "refuse", "a model in the tab names its weights"),
  ([("provider", "noretention"), ("weights", "pinned")], "refuse", "a provider's model has no weights here"),
  ([("provider", "noretention"), ("weights", "unpinned")], "refuse", "a provider's model has no weights here"),
  ([("provider", "standard"), ("weights", "pinned")], "refuse", "a provider's model has no weights here"),
  ([("provider", "standard"), ("weights", "unpinned")], "refuse", "a provider's model has no weights here")],
 "call", "a granted model, an admitted pack within its class, pinned weights in the tab, within budget",
 [("never", [("grant", "none")], "call", "no call to a model the person did not grant"),
  ("never", [("pack", "refused")], "call", "no call with a refused item"),
  ("never", [("budget", "over")], "call", "no call past the budget"),
  ("never", [("privacy", "local"), ("provider", "standard")], "call", "local-only content never reaches a provider"),
  ("never", [("privacy", "local"), ("provider", "noretention")], "call", "local-only content never reaches a provider"),
  ("never", [("privacy", "private"), ("provider", "standard")], "call", "private content never reaches a provider that may keep it"),
  ("never", [("provider", "local"), ("weights", "unpinned")], "call", "no unpinned weights run"),
  ("always", [("grant", "granted"), ("pack", "admitted"), ("privacy", "open"), ("provider", "standard"), ("weights", "remote"), ("budget", "within")], "call", "a granted provider model with an admitted open pack is called"),
  ("always", [("grant", "granted"), ("pack", "admitted"), ("privacy", "local"), ("provider", "local"), ("weights", "pinned"), ("budget", "within")], "call", "a granted model in the tab with pinned weights takes local content")],
 [("granted admitted open standard remote within", "call"), ("none admitted open standard remote within", "refuse"),
  ("granted admitted private noretention remote within", "call"), ("granted admitted private standard remote within", "refuse"),
  ("granted admitted local local pinned within", "call")],
 "A model is called only when the person granted it for this holospace, every item of the pack was admitted, the call is within budget, the pack's class is within the provider's (local content only in the tab, private content only where nothing is kept), and a model in the tab runs only pinned weights")

# HK-26 context
spec("context", "HK-26", "What may enter a context pack", "decide whether an item enters a context pack, and whether it enters marked untrusted",
 [("place", ["workspace", "outside"], "whether the item's path is inside the workspace, by the workspace's path rule"),
  ("ignored", ["no", "yes"], "whether an ignore file (.cursorignore, .holoignore, .gitignore) matches it"),
  ("kind", ["plain", "secret"], "whether it is of a secret-bearing class (.env, key files)"),
  ("grant", ["none", "granted"], "whether the person granted that secret-bearing item to models"),
  ("origin", ["local", "remote"], "whether it is the person's own content or fetched from elsewhere (web, docs, a third-party tool)"),
  ("fetch", ["none", "allowed", "refused"], "for a remote item, what the egress word answered for its fetch"),
  ("size", ["within", "over"], "whether it fits the pack's size cap")],
 ["admit", "untrusted", "refuse"],
 [([("place", "outside")], "refuse", "nothing outside the workspace"),
  ([("ignored", "yes")], "refuse", "nothing an ignore file names"),
  ([("size", "over")], "refuse", "nothing over the cap"),
  ([("kind", "secret"), ("grant", "none")], "refuse", "no secret-bearing item without the person's grant"),
  ([("origin", "remote"), ("fetch", "none")], "refuse", "a remote item only with its fetch decided"),
  ([("origin", "remote"), ("fetch", "refused")], "refuse", "a remote item only when its fetch was allowed"),
  ([("origin", "remote")], "untrusted", "remote content enters marked untrusted")],
 "admit", "the person's own content inside the workspace, not ignored, within the cap",
 [("never", [("place", "outside")], "admit", "nothing outside the workspace is admitted"),
  ("never", [("place", "outside")], "untrusted", "nothing outside the workspace enters at all"),
  ("never", [("ignored", "yes")], "admit", "no ignored item is admitted"),
  ("never", [("ignored", "yes")], "untrusted", "no ignored item enters at all"),
  ("never", [("kind", "secret"), ("grant", "none")], "admit", "no ungranted secret-bearing item is admitted"),
  ("never", [("kind", "secret"), ("grant", "none")], "untrusted", "no ungranted secret-bearing item enters at all"),
  ("never", [("origin", "remote")], "admit", "remote content is never admitted as trusted"),
  ("never", [("origin", "remote"), ("fetch", "refused")], "untrusted", "content from a refused fetch never enters"),
  ("always", [("place", "workspace"), ("ignored", "no"), ("kind", "plain"), ("origin", "local"), ("size", "within")], "admit", "the person's own plain file in the workspace is admitted")],
 [("workspace no plain none local none within", "admit"), ("workspace yes plain none local none within", "refuse"),
  ("workspace no secret none local none within", "refuse"), ("workspace no plain none remote allowed within", "untrusted"),
  ("outside no plain none local none within", "refuse")],
 "An item enters a context pack only from inside the workspace, never when an ignore file names it, never over the cap, a secret-bearing item only by the person's grant, and remote content only after its fetch was allowed and always marked untrusted")

# HK-27 tool: Foundry's FA-96 grant word, call kind, with taint and consent
spec("tool", "HK-27", "Whether a tool call runs",
 "decide each tool call by its grant and effect class as Foundry's FA-96 grant word does, with the session's taint and the person's yes",
 [("granted", ["yes", "no"], "a grant exists for the caller's key"),
  ("live", ["yes", "no"], "the grant is not revoked"),
  ("signed", ["yes", "no"], "the call carries a valid signature, or comes over the in-tab agent's own channel"),
  ("bound", ["yes", "no"], "the signing key is the one the grant is bound to"),
  ("scoped", ["yes", "no"], "the tool is in the grant's scope"),
  ("effect", ["read", "write", "network", "other"], "the tool's class: 0 reads nothing outside the call, 1 writes the workspace, 2 reaches the network, 3 any other tool"),
  ("allowed", ["read", "write", "network"], "the highest class the grant allows"),
  ("offline", ["no", "yes"], "whether the browser is offline"),
  ("tainted", ["no", "yes"], "whether the session has read untrusted content"),
  ("consent", ["none", "fresh"], "whether the person said yes to this call just now")],
 ["ok", "ask", "toolNotGranted", "grantRevoked", "callUnsigned", "callKeyNotBound", "toolOutOfScope", "effectBeyondGrant", "networkRefusedOffline"],
 [([("granted", "no")], "toolNotGranted", "no grant, no call"),
  ([("live", "no")], "grantRevoked", "a revoked grant allows nothing"),
  ([("signed", "no")], "callUnsigned", "an unsigned call is refused"),
  ([("bound", "no")], "callKeyNotBound", "a key other than the grant's is refused"),
  ([("scoped", "no")], "toolOutOfScope", "a tool outside the grant's scope is refused"),
  ([("effect", "other")], "effectBeyondGrant", "class 3, which no grant allows"),
  ([("effect", "write"), ("allowed", "read")], "effectBeyondGrant", "a write beyond a read grant"),
  ([("effect", "network"), ("allowed", "read")], "effectBeyondGrant", "the network beyond a read grant"),
  ([("effect", "network"), ("allowed", "write")], "effectBeyondGrant", "the network beyond a write grant"),
  ([("effect", "network"), ("offline", "yes")], "networkRefusedOffline", "no network call while offline"),
  ([("effect", "network"), ("tainted", "yes"), ("consent", "none")], "ask", "a tainted session reaches the network only with the person's yes")],
 "ok", "a granted, live, signed, bound, in-scope call within its class",
 [("never", [("granted", "no")], "ok", "a call only when granted"),
  ("never", [("live", "no")], "ok", "a call only while the grant is live"),
  ("never", [("signed", "no")], "ok", "a call only when signed"),
  ("never", [("bound", "no")], "ok", "a call only by the bound key"),
  ("never", [("scoped", "no")], "ok", "a call only in scope"),
  ("never", [("effect", "other")], "ok", "class 3 never runs"),
  ("never", [("effect", "write"), ("allowed", "read")], "ok", "never beyond the grant: a write over a read grant"),
  ("never", [("effect", "network"), ("allowed", "read")], "ok", "never beyond the grant: the network over a read grant"),
  ("never", [("effect", "network"), ("allowed", "write")], "ok", "never beyond the grant: the network over a write grant"),
  ("never", [("effect", "network"), ("offline", "yes")], "ok", "never the network while offline"),
  ("never", [("effect", "network"), ("tainted", "yes"), ("consent", "none")], "ok", "a tainted session never reaches the network without a yes"),
  ("never", [("granted", "no")], "ask", "with no grant, the person is not even asked"),
  ("always", [("granted", "yes"), ("live", "yes"), ("signed", "yes"), ("bound", "yes"), ("scoped", "yes"), ("effect", "read")], "ok", "a granted read always runs")],
 [("yes yes yes yes yes read read no no none", "ok"), ("no yes yes yes yes read read no no none", "toolNotGranted"),
  ("yes yes yes yes yes network network no yes none", "ask"), ("yes yes yes yes yes network network yes no none", "networkRefusedOffline"),
  ("yes yes yes yes yes write read no no none", "effectBeyondGrant")],
 "A tool call runs only when granted, while the grant is live, signed, by the bound key and in scope, never beyond its grant's effect class (0 read, 1 workspace write, 2 network; class 3 never), never on the network while offline, and a tainted session reaches the network only with the person's yes")

# HK-28 bridge
spec("bridge", "HK-28", "Whether an external agent's call is admitted",
 "decide whether a call from an MCP client over the bridge is taken to the tool word",
 [("key", ["paired", "unknown"], "whether the caller's key is one the person paired, by its full fingerprint"),
  ("signature", ["valid", "invalid"], "whether the call's signature checks under that key"),
  ("nonce", ["fresh", "seen", "malformed"], "whether the call's nonce is well formed and never seen before"),
  ("time", ["within", "stale"], "whether the call's time is within the window"),
  ("session", ["live", "revoked"], "whether the pairing is still live"),
  ("channel", ["loopback", "peer", "other"], "where the call came from: this machine's loopback bridge, a paired peer's channel, or anywhere else"),
  ("frame", ["admitted", "refused"], "what the MCP core answered for the frame (origin, host, headers, order)")],
 ["admit", "refuse"],
 [([("key", "paired"), ("signature", "valid"), ("nonce", "fresh"), ("time", "within"), ("session", "live"), ("channel", "loopback"), ("frame", "admitted")], "admit", "a fresh call signed by a paired key, on a live pairing, from loopback, in an admitted frame"),
  ([("key", "paired"), ("signature", "valid"), ("nonce", "fresh"), ("time", "within"), ("session", "live"), ("channel", "peer"), ("frame", "admitted")], "admit", "the same from a paired peer's channel")],
 "refuse", "anything else",
 [("never", [("key", "unknown")], "admit", "no unpaired key"),
  ("never", [("signature", "invalid")], "admit", "no unsigned or forged call"),
  ("never", [("nonce", "seen")], "admit", "no replay"),
  ("never", [("nonce", "malformed")], "admit", "no malformed nonce"),
  ("never", [("time", "stale")], "admit", "no stale call"),
  ("never", [("session", "revoked")], "admit", "no revoked pairing"),
  ("never", [("channel", "other")], "admit", "no other channel"),
  ("never", [("frame", "refused")], "admit", "no frame the MCP core refused")],
 [("paired valid fresh within live loopback admitted", "admit"), ("paired valid seen within live loopback admitted", "refuse"),
  ("unknown valid fresh within live loopback admitted", "refuse"), ("paired valid fresh within live peer admitted", "admit")],
 "A call from an external agent is admitted only when signed by a key the person paired, with a nonce never seen, within the time window, on a live pairing, from the loopback bridge or a paired peer's channel, in a frame the MCP core admitted; anything else is refused before any tool")

# HK-29 apply
spec("apply", "HK-29", "How an edit lands", "decide whether a write, restore or promote lands, conflicts, waits for the person, or is refused",
 [("principal", ["person", "agent"], "who makes the change"),
  ("action", ["write", "restore", "promote"], "write files, restore a checkpoint, or promote a branch to the live tree"),
  ("target", ["branch", "live"], "the agent's branch tag or the live tree's tag"),
  ("base", ["current", "stale"], "whether the change was made over the target as it is now"),
  ("accept", ["none", "yes"], "whether the person accepted this change"),
  ("grant", ["none", "promote"], "whether the person granted this agent promote")],
 ["apply", "conflict", "ask", "refuse"],
 [([("action", "promote"), ("target", "branch")], "refuse", "promote moves the live tree, nothing else"),
  ([("base", "stale")], "conflict", "a change over a stale base is a conflict, never an overwrite"),
  ([("principal", "agent"), ("action", "write"), ("target", "live")], "refuse", "an agent writes only its branch"),
  ([("principal", "agent"), ("action", "restore"), ("target", "live")], "refuse", "an agent restores only its branch"),
  ([("principal", "agent"), ("action", "promote"), ("accept", "yes")], "apply", "an agent's branch reaches the live tree on the person's accept"),
  ([("principal", "agent"), ("action", "promote"), ("grant", "promote")], "apply", "or with the person's promote grant"),
  ([("principal", "agent"), ("action", "promote")], "ask", "otherwise the person is asked")],
 "apply", "a change over the current base that its maker may make",
 [("never", [("base", "stale")], "apply", "nothing lands over a stale base"),
  ("never", [("principal", "agent"), ("action", "write"), ("target", "live")], "apply", "an agent never writes the live tree"),
  ("never", [("principal", "agent"), ("action", "restore"), ("target", "live")], "apply", "an agent never restores the live tree"),
  ("never", [("principal", "agent"), ("action", "promote"), ("accept", "none"), ("grant", "none")], "apply", "an agent never promotes without the person's accept or grant"),
  ("never", [("action", "promote"), ("target", "branch")], "apply", "promote never targets a branch"),
  ("always", [("principal", "agent"), ("action", "write"), ("target", "branch"), ("base", "current")], "apply", "an agent's write to its own branch lands"),
  ("always", [("action", "write"), ("target", "branch"), ("base", "stale")], "conflict", "a stale write is always a conflict")],
 [("agent write branch current none none", "apply"), ("agent write live current none none", "refuse"),
  ("agent promote live current none none", "ask"), ("agent promote live current yes none", "apply"),
  ("person write live stale none none", "conflict")],
 "An agent writes and restores only its own branch; a change over a stale base is a conflict, never an overwrite; an agent's branch reaches the live tree only on the person's accept or promote grant, and otherwise the person is asked")

# HK-37 memo
spec("memo", "HK-37", "Whether a remembered result is reused",
 "decide whether a result kept under the κ of its inputs is reused or computed again",
 [("inputs", ["match", "differ"], "whether the κ of every input (pack, model, tool and its code, tree, toolchain) matches the kept entry's"),
  ("step", ["pure", "suggestion", "verify", "effect"], "a pure step, a model's suggestion shown again for the same inputs, a verify, or a step with effects"),
  ("source", ["own", "device", "peer"], "who kept the entry: this browser, another of the person's devices, or a peer"),
  ("signed", ["no", "yes"], "whether the entry is signed by one of the person's devices"),
  ("rederived", ["no", "yes"], "whether this browser derived the result again and it matched")],
 ["reuse", "compute"],
 [([("inputs", "differ")], "compute", "different inputs, a different answer"),
  ([("step", "verify")], "compute", "a verify is never remembered: Lean's kernel proves again"),
  ([("step", "effect")], "compute", "a step with effects runs each time"),
  ([("step", "suggestion"), ("source", "device")], "compute", "a sampled suggestion is shown again only where it was made"),
  ([("step", "suggestion"), ("source", "peer")], "compute", "a sampled suggestion is shown again only where it was made"),
  ([("source", "peer"), ("rederived", "no")], "compute", "a peer's entry only once derived again here"),
  ([("source", "device"), ("signed", "no"), ("rederived", "no")], "compute", "another device's entry only signed, or derived again here")],
 "reuse", "the same inputs for a pure step, kept here, by a signed device, or derived again",
 [("never", [("inputs", "differ")], "reuse", "a result is never reused for other inputs"),
  ("never", [("step", "verify")], "reuse", "a verify is never reused"),
  ("never", [("step", "effect")], "reuse", "an effect is never skipped"),
  ("never", [("source", "peer"), ("rederived", "no")], "reuse", "a peer's cache is never trusted as it is"),
  ("never", [("source", "device"), ("signed", "no"), ("rederived", "no")], "reuse", "an unsigned device entry is never trusted as it is"),
  ("never", [("step", "suggestion"), ("source", "peer")], "reuse", "a peer's suggestion is never shown as one's own"),
  ("always", [("inputs", "match"), ("step", "pure"), ("source", "own")], "reuse", "the same pure step kept here is reused")],
 [("match pure own no no", "reuse"), ("differ pure own no no", "compute"), ("match verify own no no", "compute"),
  ("match pure peer no no", "compute"), ("match pure device yes no", "reuse")],
 "A kept result is reused only when the κ of every input matches, never for a verify (Lean's kernel proves again) or a step with effects, a model's suggestion only where it was made, and another device's or a peer's entry only when signed by the person's device or derived again here")

# HK-39 toolchain
AGENTS = ["agent", "model", "mcp"]
spec("toolchain", "HK-39", "Which toolchain may run in the tab",
 "decide whether a prism-code release (or LexLean, Lean's kernel, the Prism skill) runs in the tab",
 [("files", ["match", "differ"], "whether every file matches the pinned listing's BLAKE3 label"),
  ("integrity", ["match", "differ", "none"], "whether the release tarball matches npm's integrity"),
  ("version", ["pinned", "newer", "other"], "the pinned release, a newer one, or any other"),
  ("approval", ["none", "workflow", "person"], "for another release: the pin workflow's or the person's yes"),
  ("chooser", ["shell"] + AGENTS, "who asked for this release"),
  ("pins", ["same", "differ"], "whether the IDE's and the shell's pins name the same prism-code and LexLean")],
 ["run", "refuse"],
 [([("files", "differ")], "refuse", "a file not its label never runs"),
  ([("integrity", "differ")], "refuse", "a tarball that is not npm's never runs"),
  ([("integrity", "none")], "refuse", "a release with no integrity never runs"),
  ([("pins", "differ")], "refuse", "the IDE and the shell run one toolchain")] +
 [([("version", v), ("chooser", c)], "refuse", f"the {c} never chooses the toolchain") for v in ["newer", "other"] for c in AGENTS] +
 [([("version", "newer"), ("approval", "none")], "refuse", "a newer release only through the pin workflow or the person's yes"),
  ([("version", "other"), ("approval", "none")], "refuse", "another release only on the person's yes"),
  ([("version", "other"), ("approval", "workflow")], "refuse", "another release only on the person's yes")],
 "run", "the pinned release, or one the workflow or the person approved, every byte its label",
 [("never", [("files", "differ")], "run", "no file but its label runs"),
  ("never", [("integrity", "differ")], "run", "no tarball but npm's runs"),
  ("never", [("integrity", "none")], "run", "no release without integrity runs"),
  ("never", [("pins", "differ")], "run", "no split toolchain runs")] +
 [("never", [("version", v), ("chooser", c)], "run", f"the {c} never moves the pin") for v in ["newer", "other"] for c in AGENTS] +
 [("never", [("version", "newer"), ("approval", "none")], "run", "no newer release unapproved"),
  ("never", [("version", "other"), ("approval", "workflow")], "run", "no other release on the workflow's word alone"),
  ("always", [("files", "match"), ("integrity", "match"), ("version", "pinned"), ("pins", "same")], "run", "the pinned release, intact, runs for anyone")],
 [("match match pinned none agent same", "run"), ("differ match pinned none shell same", "refuse"),
  ("match match newer workflow shell same", "run"), ("match match newer none agent same", "refuse"),
  ("match match pinned none shell differ", "refuse")],
 "A toolchain runs in the tab only when every file is its pinned BLAKE3 label and the tarball is npm's integrity, with the IDE and the shell on one prism-code and LexLean; a newer release only through the pin workflow or the person's yes, another only on the person's yes, and never one an agent, a model or an MCP client chose")


# HK-60 hunk: the diff review in the IDE (Cursor's per-hunk and per-file Accept and Reject)
spec("hunk", "HK-60", "How a person's review of an agent's change lands",
 "decide what an accept, reject or undo of a hunk (or a whole file) of an agent's change does",
 [("principal", ["person", "agent", "extension"], "who acts: the person at the keyboard or a click, the agent itself, or an editor extension"),
  ("action", ["accept", "reject", "undo"], "keep the hunk, drop it, or take back the last decision on it"),
  ("state", ["pending", "accepted", "rejected"], "where the hunk stands"),
  ("base", ["current", "stale"], "whether the file under the hunk is as it was when the agent wrote it")],
 ["accepted", "rejected", "pending", "conflict", "refuse"],
 [([("principal", "agent")], "refuse", "an agent never decides on its own change"),
  ([("principal", "extension")], "refuse", "an extension never decides for the person"),
  ([("action", "undo"), ("state", "pending")], "refuse", "nothing to take back"),
  ([("action", "undo")], "pending", "taking back a decision makes the hunk pending again"),
  ([("action", "accept"), ("base", "stale")], "conflict", "a hunk over a file that moved is a conflict, never applied"),
  ([("action", "accept")], "accepted", "the person keeps the hunk"),
  ([("action", "reject")], "rejected", "the person drops the hunk")],
 "refuse", "nothing else",
 [("never", [("principal", "agent")], "accepted", "an agent never accepts its own change"),
  ("never", [("principal", "agent")], "rejected", "an agent never rejects for the person"),
  ("never", [("principal", "extension")], "accepted", "an extension never accepts for the person"),
  ("never", [("base", "stale")], "accepted", "nothing is kept over a file that moved"),
  ("never", [("action", "reject")], "accepted", "a reject never keeps"),
  ("never", [("action", "accept")], "rejected", "an accept never drops"),
  ("always", [("principal", "person"), ("action", "accept"), ("base", "current")], "accepted", "the person's accept over the current file keeps the hunk"),
  ("always", [("principal", "person"), ("action", "reject")], "rejected", "the person's reject always drops the hunk")],
 [("person accept pending current", "accepted"), ("agent accept pending current", "refuse"), ("person accept pending stale", "conflict"),
  ("person undo accepted current", "pending"), ("person reject accepted stale", "rejected")],
 "An agent's change is kept or dropped only by the person, hunk by hunk or file by file: an agent or an extension never accepts or rejects it, a hunk over a file that moved is a conflict and never kept, and an undo makes a decided hunk pending again")

# HK-61 ghost: Tab's ghost text
spec("ghost", "HK-61", "Whether a Tab suggestion is shown",
 "decide whether a completion is shown as ghost text, at the moment it arrives",
 [("version", ["same", "moved"], "whether the document is the version the suggestion was asked for"),
  ("cursor", ["same", "moved"], "whether the cursor is where it was asked for"),
  ("cancelled", ["no", "yes"], "whether the request was cancelled (a keystroke came after it)"),
  ("pack", ["admitted", "refused"], "whether the context it was made from was admitted by the context word"),
  ("model", ["call", "refuse"], "what the model word answered for the call that made it")],
 ["show", "drop"],
 [([("version", "same"), ("cursor", "same"), ("cancelled", "no"), ("pack", "admitted"), ("model", "call")], "show", "a suggestion for this very place and version, from an allowed call")],
 "drop", "anything stale, cancelled or not allowed",
 [("never", [("version", "moved")], "show", "never for another version of the document"),
  ("never", [("cursor", "moved")], "show", "never at another place"),
  ("never", [("cancelled", "yes")], "show", "never once cancelled"),
  ("never", [("pack", "refused")], "show", "never from a refused context"),
  ("never", [("model", "refuse")], "show", "never from a call the model word refused"),
  ("always", [("version", "same"), ("cursor", "same"), ("cancelled", "no"), ("pack", "admitted"), ("model", "call")], "show", "a fresh, allowed suggestion is shown")],
 [("same same no admitted call", "show"), ("moved same no admitted call", "drop"), ("same same yes admitted call", "drop")],
 "A Tab suggestion is shown only for the document version and cursor it was asked for, never once cancelled, and only when its context was admitted and its model call allowed")


# HK-33 instruct: which rules enter an agent's standing instructions (Cursor's .cursor/rules, AGENTS.md, CLAUDE.md)
spec("instruct", "HK-33", "Which rules enter an agent's instructions",
 "decide whether a rule (a project rule, AGENTS.md, CLAUDE.md, the Prism skill, the person's own) enters the instructions of a request",
 [("source", ["person", "workspace", "remote", "model"], "where the rule comes from: the person's own settings, a file of the workspace, content fetched from elsewhere, or a model's reply"),
  ("kind", ["always", "glob", "requested", "manual"], "how it applies: always; when a file it names is in context; when its description is asked for; only when mentioned"),
  ("matched", ["no", "yes"], "for a glob rule, whether a file in the request's context matches it"),
  ("mention", ["none", "person", "model"], "who asked for it by name: no one, the person (an @-mention), or the model (by its description)")],
 ["include", "skip", "refuse"],
 [([("source", "remote")], "refuse", "fetched content never becomes an instruction"),
  ([("source", "model")], "refuse", "a model never writes itself an instruction"),
  ([("kind", "always")], "include", "an always rule is in every request"),
  ([("kind", "glob"), ("matched", "yes")], "include", "a glob rule applies when a file it names is in context"),
  ([("kind", "requested"), ("mention", "model")], "include", "a rule whose description the model asked for"),
  ([("kind", "requested"), ("mention", "person")], "include", "or that the person named"),
  ([("kind", "manual"), ("mention", "person")], "include", "a manual rule only when the person names it")],
 "skip", "a rule that does not apply to this request",
 [("never", [("source", "remote")], "include", "fetched content is never an instruction"),
  ("never", [("source", "model")], "include", "a model's text is never an instruction"),
  ("never", [("kind", "manual"), ("mention", "model")], "include", "a model never pulls in a manual rule"),
  ("never", [("kind", "manual"), ("mention", "none")], "include", "a manual rule is never in a request no one named it in"),
  ("never", [("kind", "glob"), ("matched", "no"), ("mention", "none")], "include", "a glob rule with no matching file is not in the request"),
  ("always", [("source", "workspace"), ("kind", "always")], "include", "the workspace's always rules are in every request"),
  ("always", [("source", "person"), ("kind", "always")], "include", "the person's always rules are in every request")],
 [("workspace always no none", "include"), ("remote always no none", "refuse"), ("workspace glob yes none", "include"), ("workspace manual no model", "skip"), ("model always no none", "refuse")],
 "A rule enters an agent's instructions only from the person or the workspace, never from fetched content or a model's reply: always rules in every request, a glob rule when a file it names is in context, a requested rule when the model or the person asks for it, a manual rule only when the person names it")

if __name__ == "__main__":
    for d in SPECS: write(sys.argv[1], d)
