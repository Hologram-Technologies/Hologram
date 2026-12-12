"""Renders three LexLean models for the loopback endpoint, which takes requests in the shape OpenRouter's API uses.

Wire: every byte the endpoint answers with. One root, `say`, reads a first byte:
  00 token label opening created(4)        one streamed event; opening=1 adds the role
  01 how created(4) count                  the end of a stream: how=0 a stop event with usage and the done line; how=1 an error event
  02 label created(4) count text...        a whole reply, not streamed, around text the host joined from pieces
  03 code                                  a refusal body, see REFUSALS
  04 token                                 one token as text: its number and a space (the stand-in model has no vocabulary)
  05 json model messages stream            what to do with a chat request: 00 stream, 01 whole, 02 refuse (400), 03 refuse (no such model)
                                           model: 0 another model, 1 the model served, 2 none named
  06                                       the list of models, this endpoint's own alone
  08 id...                                 one more entry of that list, for a model a local program has (led by a comma)
  09 count entries...                      the list with those entries after its own
Surface: `route` takes a method byte (1 GET 2 POST 3 PUT 4 PATCH 5 DELETE) and a path, and answers one byte:
  1 chat, 2 models, 3 an operation of that API this endpoint does not offer, 4 a served path asked with another method, 0 unknown,
  5 messages, 6 responses, 7 embeddings: taken only when a program on this machine has the model, and passed to it.
  The table of operations is tools/specs/openrouter_ops.json, facts read from OpenRouter's published OpenAPI document.
LocalTools: the AI programs a person may run on their own machine, as a table. `tool`: 00 i gives row i
  (port(2) base stays speaks, then its name) or ff past the end; 01 base what gives a path (what: 0 the model list, 1 chat, 2 messages, 3 responses, 4 embeddings).
Labels: 0 recomputed, 1 checkable, 2 unchecked. Anything not understood answers the single byte ff.
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import hubpath
import json, os
A = "Foundation.Bytes::appendBytes"
def cat(*p):
    out = p[0]
    for x in p[1:]: out = f"({A} {out} {x})"
    return out
def lit(s): return "0x" + (s if isinstance(s, bytes) else s.encode()).hex()
AX = "  axioms: [Quot.sound, propext],\n"
def d(name, params, result, body, ax=False): return f"definition{{\n  name: {name},\n  parameters: [{params}],\n  result: {result},\n  body: {body},\n{AX if ax else ''}  executable: true\n}}"
def root(name, body): return f"definition{{\n  name: {name},\n  parameters: [input : Bytes],\n  result: Bytes,\n  body: {body},\n{AX}  executable: true,\n  production: {{effects: [allocation, overflow, recursion], targets: [rust-std]}}\n}}"
rem = lambda a, b: f"(prim remainder {a} {b} 0 : Nat)"
quo = lambda a, b: f"(prim quotient {a} {b} 0 : Nat)"
sub = lambda a, b: f"(prim subtract {a} {b} : Nat)"
B, N, S, R4, R2 = "TokenRecord::byteOf", "TokenRecord::natAt", "TokenRecord::sliceOr", "TokenRecord::readFour", "TokenRecord::readTwo"
dg = lambda e: f"({B} (48 + {e}))"
L = "(Foundation.Bytes::byteLength input)"
n = lambda i: f"({N} input {i})"
def rec(name, params, result, zero, body):
    return f"definition{{\n  name: {name},\n  parameters: [{params}],\n  result: {result},\n  body: (match fuel\n    | Nat.zero => {zero}\n    | Nat.succ more => {body}),\n{AX}  executable: true,\n  recursive_argument: fuel\n}}"
def chain(cases, other):
    out = other
    for c, v in reversed(cases): out = f"(if {c} then {v} else {out})"
    return out
def module(name, imports, parts):
    head = "\\begin{lexlean}{%s}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n\\useglossary{prism.arch@1.0.0}\n%s\\title{Text application model}\n\\begin{semanticmodule}\n" % (name, "".join("\\importmodule{%s}\n" % i for i in imports))
    hubpath.place(name, head + "\n\n".join(parts) + "\n\\end{semanticmodule}\n\\end{lexlean}\n")

# ---- Wire
ID, MODEL = '"id":"gen-loopback"', '"model":"stand-in"'
def tenth(k):
    e = "n"
    for _ in range(k): e = quo(e, 10)
    return dg(rem(e, 10))
REFUSALS = [(1, 400, "the request is not understood"), (2, 404, "the model is not served here"), (3, 404, "no such operation"),
            (4, 501, "this operation is not offered here"), (5, 502, "the reply could not be completed"),
            (6, 503, "nothing allowed by this request can compute it"), (7, 405, "this path does not take this method")]
def refusal(code, status, message): return lit('{"error":{"code":%d,"message":"%s"}}' % (status, message))
usage = lambda: cat(lit(',"usage":{"prompt_tokens":0,"completion_tokens":'), "(number count)", lit(',"total_tokens":'), "(number count)", lit("}"))
wire = [
 d("rest", "input : Bytes, start : Nat", "Bytes", f"({S} input start {sub('(Foundation.Bytes::byteLength input)', 'start')})"),
 d("number", "n : Nat", "Bytes", chain([("(n <? 10)", dg("n")), ("(n <? 100)", cat(dg(quo("n", 10)), dg(rem("n", 10)))),
   ("(n <? 1000)", cat(dg(rem(quo("n", 100), 10)), dg(rem(quo("n", 10), 10)), dg(rem("n", 10))))],
   cat(dg(rem(quo("n", 1000), 10)), dg(rem(quo("n", 100), 10)), dg(rem(quo("n", 10), 10)), dg(rem("n", 10))))),
 # where the byte b next occurs in s from i on, or the length of s
 rec("upTo", "s : Bytes, i : Nat, b : Nat, fuel : Nat", "Nat", "i", f"(if (i <? (Foundation.Bytes::byteLength s)) then (if (({N} s i) =? b) then i else (upTo s (i + 1) b more)) else i)"),
 # the field k of s, fields parted by a zero byte
 d("field", "s : Bytes, start : Nat", "Bytes", f"({S} s start {sub('(upTo s start 0 (Foundation.Bytes::byteLength s))', 'start')})", ax=True),
 d("after", "s : Bytes, start : Nat", "Nat", "((upTo s start 0 (Foundation.Bytes::byteLength s)) + 1)", ax=True),
 # a time in seconds, always ten digits
 d("stamp", "n : Nat", "Bytes", cat(*[tenth(k) for k in range(9, -1, -1)])),
 d("piece", "token : Nat", "Bytes", cat("(number token)", lit(" "))),
 d("labelKnown", "label : Nat", "Bool", "(label <? 3)"),
 d("labelName", "label : Nat", "Bytes", chain([("(label =? 0)", lit("recomputed")), ("(label =? 1)", lit("checkable"))], lit("unchecked"))),
 d("opener", "kind : Bytes, created : Nat", "Bytes", cat(lit('{' + ID + ',"object":"'), "kind", lit('","created":'), "(stamp created)", lit(',' + MODEL + ',"system_fingerprint":null,"choices":[{"index":0,'))),
 d("event", "token : Nat, label : Nat, opening : Nat, created : Nat", "Bytes", cat(
   lit("data: "), f"(opener {lit('chat.completion.chunk')} created)", lit('"delta":{'),
   "(if (opening =? 1) then " + lit('"role":"assistant",') + " else (rest 0x00 1))",
   lit('"content":"'), "(piece token)", lit('"},"finish_reason":null}],"evidence":"'), "(labelName label)", lit('"}\n\n'))),
 d("last", "how : Nat, created : Nat, count : Nat", "Bytes", "(if (how =? 0) then " + cat(
   lit("data: "), f"(opener {lit('chat.completion.chunk')} created)", lit('"delta":{},"finish_reason":"stop"}]'), usage(), lit('}\n\ndata: [DONE]\n\n'))
   + " else " + cat(lit("data: "), refusal(*REFUSALS[4]), lit("\n\n")) + ")"),
 d("whole", "label : Nat, created : Nat, count : Nat, text : Bytes", "Bytes", cat(
   f"(opener {lit('chat.completion')} created)", lit('"message":{"role":"assistant","content":"'), "text",
   lit('","refusal":null},"finish_reason":"stop"}]'), usage(), lit(',"evidence":"'), "(labelName label)", lit('"}'))),
 d("refusal", "code : Nat", "Bytes", chain([(f"(code =? {c})", refusal(c, s, m)) for c, s, m in REFUSALS[1:]], refusal(*REFUSALS[0]))),
 d("intake", "json : Nat, model : Nat, messages : Nat, stream : Nat", "Nat", "(if (json =? 1) then (if (messages =? 1) then (if (model =? 0) then 3 else (if (stream =? 1) then 0 else 1)) else 2) else 2)"),
 d("own", "", "Bytes", lit('{"id":"stand-in","canonical_slug":"stand-in","name":"Stand-in engine of the loopback test","created":0,"description":"A fixed integer step, not a language model.","context_length":64,"architecture":{"modality":"text->text","input_modalities":["text"],"output_modalities":["text"],"tokenizer":"Other","instruct_type":null},"pricing":{"prompt":"0","completion":"0"},"top_provider":{"context_length":64,"max_completion_tokens":64,"is_moderated":false},"per_request_limits":null,"supported_parameters":["max_tokens"],"default_parameters":{},"supported_voices":null,"links":{"details":""},"endpoints":[]}')),
 # a model a program on this machine has: what is known of it is its id, so the rest says so
 d("entry", "named : Bytes", "Bytes", cat(lit(',{"id":"'), "named", lit('","canonical_slug":"'), "named", lit('","name":"'), "named",
   lit('","created":0,"description":"A model a program on this machine has. Its replies are passed on unchecked.","context_length":null,"architecture":{"modality":"text->text","input_modalities":["text"],"output_modalities":["text"],"tokenizer":"Other","instruct_type":null},"pricing":{"prompt":"0","completion":"0"},"top_provider":{"context_length":null,"max_completion_tokens":null,"is_moderated":false},"per_request_limits":null,"supported_parameters":[],"default_parameters":{},"supported_voices":null,"links":{"details":""},"endpoints":[]}'))),
 d("listing", "count : Nat, entries : Bytes", "Bytes", cat(lit('{"data":['), "(own)", "entries", lit('],"total_count":'), "(number (count + 1))", lit(',"links":{"next":null}}'))),
 d("models", "", "Bytes", "(listing 0 (rest 0x00 1))"),
 # the list of providers: every entry led by a comma but the first
 d("provider", "lead : Nat, s : Bytes", "Bytes", cat("(if (lead =? 1) then (rest 0x00 1) else 0x2c)", lit('{"name":"'), "(field s 0)", lit('","slug":"'), "(field s (after s 0))",
   lit('","privacy_policy_url":null,"terms_of_service_url":null,"status_page_url":null}')), ax=True),
 d("providers", "entries : Bytes", "Bytes", cat(lit('{"data":['), "entries", lit("]}"))),
 # one provider of one model: provider, model id at the provider, tag; free says it runs on this device
 d("price", "free : Nat", "Bytes", "(if (free =? 1) then " + lit('"0"') + " else " + lit('"-1"') + ")"),
 d("endpoint", "lead : Nat, free : Nat, s : Bytes", "Bytes", (lambda pv, md, tg: cat("(if (lead =? 1) then (rest 0x00 1) else 0x2c)",
   lit('{"name":"'), pv, lit(" | "), md, lit('","model_id":"'), md, lit('","model_name":"'), md, lit('","context_length":0,"pricing":{"prompt":'), "(price free)", lit(',"completion":'), "(price free)",
   lit('},"provider_name":"'), pv, lit('","tag":"'), tg, lit('","service_tier":null,"quantization":null,"max_completion_tokens":null,"max_prompt_tokens":null,"supported_parameters":'),
   "(if (free =? 1) then " + lit('["max_tokens"]') + " else " + lit("[]") + ")",
   lit(',"supports_tool_choice":{"none":false,"auto":false,"required":false,"function":false},"uptime_last_30m":null,"uptime_last_5m":null,"uptime_last_1d":null,"supports_implicit_caching":false,"native_tools":{},"supports_diarization":false,"latency_last_30m":null,"throughput_last_30m":null}')))
   ("(field s 0)", "(field s (after s 0))", "(field s (after s (after s 0)))"), ax=True),
 d("endpoints", "s : Bytes", "Bytes", cat(lit('{"data":{"id":"'), "(field s 0)", lit('","name":"'), "(field s 0)",
   lit('","created":0,"description":"Every provider this device knows for the model, in the order of its catalogue. A price of -1 is one the provider did not state in its public list.","architecture":{"modality":"text->text","input_modalities":["text"],"output_modalities":["text"],"tokenizer":"Other","instruct_type":null},"endpoints":['),
   f"(rest s (after s 0))", lit("]}}")), ax=True),
 # no account and no central balance: the key is this device's, and nothing is owed
 d("key", "", "Bytes", lit('{"data":{"label":"this device","limit":null,"usage":0,"usage_daily":0,"usage_weekly":0,"usage_monthly":0,"byok_usage":0,"byok_usage_daily":0,"byok_usage_weekly":0,"byok_usage_monthly":0,"is_free_tier":false,"is_management_key":false,"is_provisioning_key":false,"limit_remaining":null,"limit_reset":null,"include_byok_in_limit":false,"budgets":[],"effective_budget":null,"creator_user_id":null,"organization_id":null,"workspace_id":null,"allowed_data_regions":["global"],"free_model_daily_requests":{"used":0,"limit":0,"remaining":0},"rate_limit":{"requests":0,"interval":"none","note":"No account and no limit: requests are answered on this device, and providers are called with the person\'s own keys."}}}')),
 d("credits", "", "Bytes", lit('{"data":{"total_credits":0,"total_usage":0}}')),
 # a model a provider lists, as the entry of the model list
 d("listed", "named : Bytes", "Bytes", cat(lit(',{"id":"'), "named", lit('","canonical_slug":"'), "named", lit('","name":"'), "named",
   lit('","created":0,"description":"A model providers list publicly. It is called at a provider with the person\'s own key, and its replies are passed on unchecked.","context_length":null,"architecture":{"modality":"text->text","input_modalities":["text"],"output_modalities":["text"],"tokenizer":"Other","instruct_type":null},"pricing":{"prompt":"-1","completion":"-1"},"top_provider":{"context_length":null,"max_completion_tokens":null,"is_moderated":false},"per_request_limits":null,"supported_parameters":[],"default_parameters":{},"supported_voices":null,"links":{"details":""},"endpoints":[]}'))),

 root("say", chain([
  (f"(({n(0)} =? 0) && (({L} =? 8) && (labelKnown {n(2)})))", f"(event {n(1)} {n(2)} {n(3)} ({R4} input 4))"),
  (f"(({n(0)} =? 1) && ({L} =? 7))", f"(last {n(1)} ({R4} input 2) {n(6)})"),
  (f"(({n(0)} =? 2) && ((6 <? {L}) && (labelKnown {n(1)})))", f"(whole {n(1)} ({R4} input 2) {n(6)} (rest input 7))"),
  (f"(({n(0)} =? 3) && ({L} =? 2))", f"(refusal {n(1)})"),
  (f"(({n(0)} =? 4) && ({L} =? 2))", f"(piece {n(1)})"),
  (f"(({n(0)} =? 5) && ({L} =? 5))", f"({B} (intake {n(1)} {n(2)} {n(3)} {n(4)}))"),
  (f"(({n(0)} =? 6) && ({L} =? 1))", "(models)"),
  (f"(({n(0)} =? 8) && (1 <? {L}))", "(entry (rest input 1))"),
  (f"(({n(0)} =? 9) && (2 <? {L}))", f"(listing ({R2} input 1) (rest input 3))"),
  (f"(({n(0)} =? 10) && (0 <? {L}))", "(providers (rest input 1))"),
  (f"(({n(0)} =? 11) && (2 <? {L}))", f"(provider {n(1)} (rest input 2))"),
  (f"(({n(0)} =? 12) && (3 <? {L}))", f"(endpoint {n(1)} {n(2)} (rest input 3))"),
  (f"(({n(0)} =? 13) && (1 <? {L}))", "(endpoints (rest input 1))"),
  (f"(({n(0)} =? 14) && ({L} =? 1))", "(key)"),
  (f"(({n(0)} =? 15) && ({L} =? 1))", "(credits)"),
  (f"(({n(0)} =? 16) && (1 <? {L}))", "(listed (rest input 1))")], "0xff")),
]
module("Wire", ["Foundation.Bytes", "TokenRecord"], wire)

# ---- Surface
import re
OPS = [tuple(o) for o in json.load(open("tools/specs/openrouter_ops.json"))["operations"]]
# 5, 6 and 7 are served only by passing the request to a program on this machine that has the model
SERVED = {("POST", "/chat/completions"): 1, ("GET", "/models"): 2, ("POST", "/messages"): 5, ("POST", "/responses"): 6, ("POST", "/embeddings"): 7,
          ("GET", "/models/{author}/{slug}/endpoints"): 8, ("GET", "/providers"): 9, ("GET", "/key"): 10, ("GET", "/credits"): 11,
          ("GET", "/keys"): 12, ("POST", "/keys"): 12, ("GET", "/keys/{hash}"): 13, ("PATCH", "/keys/{hash}"): 13, ("DELETE", "/keys/{hash}"): 13}
METHOD = dict(GET=1, POST=2, PUT=3, PATCH=4, DELETE=5)
tpl = lambda p: re.sub(r"\{[^}]*\}", "*", p)
# a path with no named part first, so a fixed path is never taken for a named part
ORDERED = sorted(OPS, key=lambda o: (tpl(o[1]).count("*"), o[1], o[0]))
L2 = "(Foundation.Bytes::byteLength path)"
def any_of(tests):
    out = tests[-1]
    for t in reversed(tests[:-1]): out = f"({t} || {out})"
    return out
fit = lambda p: f"(fits path {lit(tpl(p))})"
groups = [ORDERED[i:i + 24] for i in range(0, len(ORDERED), 24)]
paths = sorted({tpl(p) for _, p in OPS})
pgroups = [paths[i:i + 24] for i in range(0, len(paths), 24)]
surface = [
 # the path from i on against the template from j on; a star stands for one named part, which is never empty and holds no slash
 rec("fitsFrom", "p : Bytes, i : Nat, t : Bytes, j : Nat, fuel : Nat", "Bool", "false",
   f"(if (j =? (Foundation.Bytes::byteLength t)) then (i =? (Foundation.Bytes::byteLength p)) else (if (({N} t j) =? 42) then (let e : Nat := (Wire::upTo p i 47 (Foundation.Bytes::byteLength p)); ((i <? e) && (fitsFrom p e t (j + 1) more))) else ((i <? (Foundation.Bytes::byteLength p)) && ((({N} p i) =? ({N} t j)) && (fitsFrom p (i + 1) t (j + 1) more)))))"),
 d("fits", "path : Bytes, t : Bytes", "Bool", "(fitsFrom path 0 t 0 ((Foundation.Bytes::byteLength path) + ((Foundation.Bytes::byteLength t) + 1)))", ax=True),
] + [d(f"operation{k}", "method : Nat, path : Bytes", "Nat", chain([(f"((method =? {METHOD[m]}) && {fit(p)})", str(SERVED.get((m, p), 3))) for m, p in g], "0"), ax=True) for k, g in enumerate(groups)] + [
 d(f"known{k}", "path : Bytes", "Bool", any_of([f"(fits path {lit(p)})" for p in g]), ax=True) for k, g in enumerate(pgroups)] + [
 d("known", "path : Bytes", "Bool", any_of([f"(known{k} path)" for k in range(len(pgroups))]), ax=True),
 d("operation", "method : Nat, path : Bytes", "Nat", chain([(f"(0 <? (operation{k} method path))", f"(operation{k} method path)") for k in range(len(groups))], "0"), ax=True),
 # the address may carry the API's own prefix, or the shorter one most local programs use
 d("inner", "full : Bytes", "Bytes", chain([(f"(prim equal ({S} full 0 8) {lit('/api/v1/')} : Bool)", f"({S} full 7 {sub('(Foundation.Bytes::byteLength full)', 7)})"),
                                           (f"(prim equal ({S} full 0 4) {lit('/v1/')} : Bool)", f"({S} full 3 {sub('(Foundation.Bytes::byteLength full)', 3)})")], "0x00")),
 # an operation of the API: what it is answered with; a path of the API asked with another method: 4; anything else: 0
 d("answer", "method : Nat, path : Bytes", "Nat", "(if (0 <? (operation method path)) then (operation method path) else (if (known path) then 4 else 0))", ax=True),
 root("route", f"(if (0 <? {L}) then ({B} (answer {n(0)} (inner (Wire::rest input 1)))) else 0xff)"),
]
module("Surface", ["Foundation.Bytes", "TokenRecord", "Wire"], surface)

# ---- LocalTools: name, port, base (0 /v1, 1 /engines/v1), stays (0 device, 1 own, 2 shared), speaks (0 chat)
TOOLS = [("Ollama", 11434, 0, 0), ("LM Studio", 1234, 0, 0), ("llama.cpp", 8080, 0, 0), ("Jan", 1337, 0, 0), ("GPT4All", 4891, 0, 0),
         ("vLLM", 8000, 0, 0), ("text-generation-webui", 5000, 0, 0), ("KoboldCpp", 5001, 0, 0), ("Lemonade", 13305, 0, 0),
         ("Docker Model Runner", 12434, 1, 0), ("EXO", 52415, 0, 1), ("Mesh LLM", 9337, 0, 2)]
BASES = ["/v1", "/engines/v1"]
row = lambda name, port, base, stays: lit(bytes([port >> 8, port & 255, base, stays, 0]) + name.encode())
local = [
 d("row", "i : Nat", "Bytes", chain([(f"(i =? {i})", row(*t)) for i, t in enumerate(TOOLS)], "0xff")),
 d("base", "code : Nat", "Bytes", chain([(f"(code =? {i})", lit(b)) for i, b in enumerate(BASES[1:], 1)], lit(BASES[0]))),
 d("path", "code : Nat, what : Nat", "Bytes", cat("(base code)", chain([("(what =? 1)", lit("/chat/completions")), ("(what =? 2)", lit("/messages")), ("(what =? 3)", lit("/responses")), ("(what =? 4)", lit("/embeddings"))], lit("/models")))),
 root("tool", chain([(f"(({n(0)} =? 0) && ({L} =? 2))", f"(row {n(1)})"), (f"(({n(0)} =? 1) && ({L} =? 3))", f"(path {n(1)} {n(2)})")], "0xff")),
]
module("LocalTools", ["Foundation.Bytes", "TokenRecord"], local)
json.dump({"about": "The rows of the LocalTools model, for pages that list them. Default addresses as each program's own documents give them, read 2026-12-11; a person may have changed theirs.",
           "tools": [{"name": t[0], "port": t[1], "base": BASES[t[2]], "stays": ["device", "own", "shared"][t[3]], "speaks": "chat"} for t in TOOLS]},
          open("tools/specs/local_tools.json", "w", newline="\n"), indent=1)

# ---- Keys: the one HoloHub key. Who pays is the hubKey word's; this module answers the bytes around it. `keys` reads a first byte:
#   00 text...                                  "1" when the text has the shape of a HoloHub key (hh_sk_ and 64 lowercase hex digits), else "0"
#   01 in(4) out(4) inprice(4) outprice(4)      what a request cost, in millionths of a dollar, rounded up; prices per million tokens in millionths
#   02 answer                                   a refusal of the hubKey word as its status (three digits), then its body; ff for an answer that is no refusal
#   03 set amount(8)                            a sum of millionths as dollars, or null when not set
#   04 k                                        fixed part k of the key routes' answers (KEY_PIECES)
#   05 flag                                     true or false
KEY_REFUSALS = [(3, 401, "No key. Send your HoloHub key as: Authorization: Bearer hh_sk_..."),
                (4, 401, "This is not a HoloHub key. A HoloHub key starts with hh_sk_."),
                (5, 401, "This key is not known here. It may have been deleted: make a new one."),
                (6, 403, "This key is switched off. Its owner can switch it on again."),
                (7, 401, "This key has expired. Make a new one."),
                (8, 402, "This key has reached its spending limit. Raise the limit, or add your own key for this provider."),
                (9, 402, "This provider takes no payment through HoloHub, and you hold no key for it. Add your own key for it, or choose another provider."),
                (10, 402, "Your wallet has no funds for this provider. Add funds, add your own key for it, or run on this device, which is free.")]
# the key object: piece 0, label, 1, limit, 2, usage, 3, day, 4, week, 5, month, 6, byok, 7, day, 8, week, 9, month, 10, remaining, 11, disabled, 12;
# the credit: 13, total, 14, used, 15
KEY_PIECES = ['{"label":"', '","limit":', ',"usage":', ',"usage_daily":', ',"usage_weekly":', ',"usage_monthly":', ',"byok_usage":', ',"byok_usage_daily":',
  ',"byok_usage_weekly":', ',"byok_usage_monthly":', ',"is_free_tier":false,"is_management_key":false,"is_provisioning_key":false,"limit_remaining":',
  ',"limit_reset":null,"include_byok_in_limit":false,"budgets":[],"effective_budget":null,"creator_user_id":null,"organization_id":null,"workspace_id":null,"allowed_data_regions":["global"],"free_model_daily_requests":{"used":0,"limit":0,"remaining":0},"rate_limit":{"requests":-1,"interval":"none","note":"One HoloHub key for every provider: this device is free, your own provider keys are used first, then your wallet."},"disabled":',
  '}', '{"data":{"total_credits":', ',"total_usage":', '}}']
E8 = lambda i: f"((prim multiply (TokenRecord::readFour input {i}) 4294967296 : Nat) + (TokenRecord::readFour input {i + 4}))"
keys = [
 d("hexAt", "s : Bytes, i : Nat", "Bool", f"(((47 <? ({N} s i)) && (({N} s i) <? 58)) || ((96 <? ({N} s i)) && (({N} s i) <? 103)))", ax=True),
 rec("hexFrom", "s : Bytes, i : Nat, fuel : Nat", "Bool", "false", "(if (i =? (Foundation.Bytes::byteLength s)) then true else ((hexAt s i) && (hexFrom s (i + 1) more)))"),
 d("shaped", "s : Bytes", "Bool", f"(((Foundation.Bytes::byteLength s) =? 70) && ((prim equal ({S} s 0 6) {lit('hh_sk_')} : Bool) && (hexFrom s 6 71)))", ax=True),
 # a whole number as decimal digits, without recursion: sixteen digits, then the leading zeros cut off
 d("padded", "n : Nat", "Bytes", cat(*[dg(rem(quo("n", 10 ** (15 - k)), 10)) for k in range(16)])),
 d("lead", "n : Nat", "Nat", chain([(f"(n <? {10 ** k})", str(16 - k)) for k in range(1, 16)], "0")),
 d("whole", "n : Nat", "Bytes", f"({S} (padded n) (lead n) {sub('16', '(lead n)')})"),
 # a sum of millionths as dollars: the whole part, a point, six digits
 d("dollars", "m : Nat", "Bytes", cat(f"(whole {quo('m', 1000000)})", lit("."), f"({S} (whole ({rem('m', 1000000)} + 1000000)) 1 6)")),
 d("cost", "i : Nat, o : Nat, pi : Nat, po : Nat", "Nat", quo("(((prim multiply i pi : Nat) + (prim multiply o po : Nat)) + 999999)", 1000000)),
 d("refused", "answer : Nat", "Bytes", chain([(f"(answer =? {a})", lit(f'{s}{{"error":{{"code":{s},"message":"{m}"}}}}')) for a, s, m in KEY_REFUSALS], "0xff")),
 # the fixed parts of the key routes' answers; the host puts each value the model gives between them
 d("piece", "k : Nat", "Bytes", chain([(f"(k =? {k})", lit(s)) for k, s in enumerate(KEY_PIECES)], "0xff")),
 root("keys", chain([(f"(({n(0)} =? 0) && (0 <? {L}))", f"(if (shaped (Wire::rest input 1)) then {lit('1')} else {lit('0')})"),
                     (f"(({n(0)} =? 1) && ({L} =? 17))", "(whole (cost (TokenRecord::readFour input 1) (TokenRecord::readFour input 5) (TokenRecord::readFour input 9) (TokenRecord::readFour input 13)))"),
                     (f"(({n(0)} =? 2) && ({L} =? 2))", f"(refused {n(1)})"),
                     (f"(({n(0)} =? 3) && ({L} =? 10))", f"(if ({n(1)} =? 1) then (dollars {E8(2)}) else {lit('null')})"),
                     (f"(({n(0)} =? 4) && ({L} =? 2))", f"(piece {n(1)})"),
                     (f"(({n(0)} =? 5) && ({L} =? 2))", f"(if ({n(1)} =? 1) then {lit('true')} else {lit('false')})")], "0xff")),
]
module("Keys", ["Foundation.Bytes", "TokenRecord", "Wire"], keys)

# ---- Page: the Compute page of the one address, every byte of it. `view` reads a first byte:
#   00                 the page up to the model count
#   01 count(2)        the count, then the page up to the cards
#   02 kind id...      one model's card; kind 0 this device's own model, 1 a program on this machine has it, 2 a provider lists it
#   03                 the rest of the page
# What a card says (where it runs, how its replies are checked, how it is paid) is decided here from the kind alone.
HTML = open("tools/specs/compute.html", encoding="utf-8").read()
def big(s):
    # a long text as a balanced join of pieces of at most 1024 bytes, so no one literal or chain grows deep
    b = s.encode()
    parts = [lit(b[i:i + 1024]) for i in range(0, len(b), 1024)] or [lit(b"")]
    while len(parts) > 1: parts = [f"({A} {parts[i]} {parts[i + 1]})" if i + 1 < len(parts) else parts[i] for i in range(0, len(parts), 2)]
    return parts[0]
head, rest_ = HTML.split("<!--COUNT-->")
mid, tail = rest_.split("<!--CARDS-->")
KINDS = [("This device", "verified", "Verified", "Free", "Recomputed on this device"),
         ("This device", "skipped", "Unchecked", "Free", "A program on this machine"),
         ("Network", "skipped", "Unchecked", "Your key", "At the provider, with your key")]
ICON_RUNS = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"></rect><path d="M10 10h4v4h-4z"></path></svg>'
ICON_WIRE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="2.5"></circle><circle cx="18" cy="6" r="2.5"></circle><circle cx="12" cy="18" r="2.5"></circle><path d="M8.5 6h7M7.3 8.2l3.4 7.6M16.7 8.2l-3.4 7.6"></path></svg>'
def label(i): return chain([(f"(kind =? {k})", lit(v[i])) for k, v in enumerate(KINDS[:2])], lit(KINDS[2][i]))
page = [
 d("runs", "kind : Nat", "Bytes", label(0)), d("look", "kind : Nat", "Bytes", label(1)), d("evidence", "kind : Nat", "Bytes", label(2)),
 d("paid", "kind : Nat", "Bytes", label(3)), d("note", "kind : Nat", "Bytes", label(4)),
 d("card", "kind : Nat, named : Bytes", "Bytes", cat(lit('<a class="card" href="#" data-id="'), "named", lit('" data-k="'), dg("kind"), lit('" title="'), "named",
   lit('"><svg class="art" viewBox="0 0 260 200" preserveAspectRatio="xMaxYMin slice" aria-hidden="true"><use href="#art"></use></svg><span class="tags"><span class="tag">'), "(runs kind)",
   lit('</span><span class="tag state '), "(look kind)", lit('">'), "(evidence kind)", lit('</span><span class="tag">'), "(paid kind)", lit('</span></span> <span class="title">'), "named",
   lit('</span><span class="meta"><span>' + ICON_RUNS), "(note kind)", lit('</span><span>' + ICON_WIRE + 'OpenAI shape</span></span> <span class="avatar initials" aria-hidden="true">'),
   f"({S} named 0 2)", lit("</span></a>"))),
 d("head", "", "Bytes", big(head)), d("middle", "", "Bytes", big(mid)), d("tail", "", "Bytes", big(tail)),
 root("view", chain([(f"(({n(0)} =? 0) && ({L} =? 1))", "(head)"),
                     (f"(({n(0)} =? 1) && ({L} =? 3))", cat(f"(Wire::number ({R2} input 1))", "(middle)")),
                     (f"(({n(0)} =? 2) && (({n(1)} <? 3) && (2 <? {L})))", f"(card {n(1)} (Wire::rest input 2))"),
                     (f"(({n(0)} =? 3) && ({L} =? 1))", "(tail)")], "0xff")),
]
module("Page", ["Foundation.Bytes", "TokenRecord", "Wire"], page)
