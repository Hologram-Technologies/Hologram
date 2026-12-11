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
B, N, S, R4 = "TokenRecord::byteOf", "TokenRecord::natAt", "TokenRecord::sliceOr", "TokenRecord::readFour"
dg = lambda e: f"({B} (48 + {e}))"
L = "(Foundation.Bytes::byteLength input)"
n = lambda i: f"({N} input {i})"
def chain(cases, other):
    out = other
    for c, v in reversed(cases): out = f"(if {c} then {v} else {out})"
    return out
def module(name, imports, parts):
    head = "\\begin{lexlean}{%s}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n\\useglossary{prism.arch@1.0.0}\n%s\\title{Text application model}\n\\begin{semanticmodule}\n" % (name, "".join("\\importmodule{%s}\n" % i for i in imports))
    open(f"src/{name}.lex.tex", "w", newline="\n").write(head + "\n\n".join(parts) + "\n\\end{semanticmodule}\n\\end{lexlean}\n")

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
 d("number", "n : Nat", "Bytes", chain([("(n <? 10)", dg("n")), ("(n <? 100)", cat(dg(quo("n", 10)), dg(rem("n", 10))))],
   cat(dg(rem(quo("n", 100), 10)), dg(rem(quo("n", 10), 10)), dg(rem("n", 10))))),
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
 d("own", "", "Bytes", lit('{"id":"stand-in","canonical_slug":"stand-in","name":"Stand-in engine of the loopback test","created":0,"description":"A fixed integer step, not a language model.","context_length":64,"architecture":{"modality":"text->text","input_modalities":["text"],"output_modalities":["text"],"tokenizer":"none","instruct_type":null},"pricing":{"prompt":"0","completion":"0"},"top_provider":{"context_length":64,"max_completion_tokens":64,"is_moderated":false},"per_request_limits":null,"supported_parameters":["max_tokens","stream"],"default_parameters":{},"supported_voices":null,"links":{"details":""},"endpoints":[]}')),
 # a model a program on this machine has: what is known of it is its id, so the rest says so
 d("entry", "named : Bytes", "Bytes", cat(lit(',{"id":"'), "named", lit('","canonical_slug":"'), "named", lit('","name":"'), "named",
   lit('","created":0,"description":"A model a program on this machine has. Its replies are passed on unchecked.","context_length":null,"architecture":{"modality":"text->text","input_modalities":["text"],"output_modalities":["text"],"tokenizer":"unknown","instruct_type":null},"pricing":{"prompt":"0","completion":"0"},"top_provider":{"context_length":null,"max_completion_tokens":null,"is_moderated":false},"per_request_limits":null,"supported_parameters":[],"default_parameters":{},"supported_voices":null,"links":{"details":""},"endpoints":[]}'))),
 d("listing", "count : Nat, entries : Bytes", "Bytes", cat(lit('{"data":['), "(own)", "entries", lit('],"total_count":'), "(number (count + 1))", lit(',"links":{"next":null}}'))),
 d("models", "", "Bytes", "(listing 0 (rest 0x00 1))"),
 root("say", chain([
  (f"(({n(0)} =? 0) && (({L} =? 8) && (labelKnown {n(2)})))", f"(event {n(1)} {n(2)} {n(3)} ({R4} input 4))"),
  (f"(({n(0)} =? 1) && ({L} =? 7))", f"(last {n(1)} ({R4} input 2) {n(6)})"),
  (f"(({n(0)} =? 2) && ((6 <? {L}) && (labelKnown {n(1)})))", f"(whole {n(1)} ({R4} input 2) {n(6)} (rest input 7))"),
  (f"(({n(0)} =? 3) && ({L} =? 2))", f"(refusal {n(1)})"),
  (f"(({n(0)} =? 4) && ({L} =? 2))", f"(piece {n(1)})"),
  (f"(({n(0)} =? 5) && ({L} =? 5))", f"({B} (intake {n(1)} {n(2)} {n(3)} {n(4)}))"),
  (f"(({n(0)} =? 6) && ({L} =? 1))", "(models)"),
  (f"(({n(0)} =? 8) && (1 <? {L}))", "(entry (rest input 1))"),
  (f"(({n(0)} =? 9) && (1 <? {L}))", f"(listing {n(1)} (rest input 2))")], "0xff")),
]
module("Wire", ["Foundation.Bytes", "TokenRecord"], wire)

# ---- Surface
OPS = [tuple(o) for o in json.load(open("tools/specs/openrouter_ops.json"))["operations"]]
# 5, 6 and 7 are served only by passing the request to a program on this machine that has the model
SERVED = {("POST", "/chat/completions"): 1, ("GET", "/models"): 2, ("POST", "/messages"): 5, ("POST", "/responses"): 6, ("POST", "/embeddings"): 7}
FAMILIES = sorted({p.split("/")[1] for _, p in OPS})
eq = lambda a, b: f"(prim equal {a} {b} : Bool)"
is_path = lambda p: f"(({L2} =? {len(p)}) && {eq('path', lit(p))})"
L2 = "(Foundation.Bytes::byteLength path)"
def family(f):
    p = "/" + f
    return f"({eq(f'({S} path 0 {len(p)})', lit(p))} && (({L2} =? {len(p)}) || (({N} path {len(p)}) =? 47)))"
def any_of(tests):
    out = tests[-1]
    for t in reversed(tests[:-1]): out = f"({t} || {out})"
    return out
halves = [FAMILIES[i:i + 7] for i in range(0, len(FAMILIES), 7)]
surface = [d(f"known{i}", "path : Bytes", "Bool", any_of([family(f) for f in h]), ax=True) for i, h in enumerate(halves)] + [
 d("known", "path : Bytes", "Bool", any_of([f"(known{i} path)" for i in range(len(halves))]), ax=True),
 # the address may carry the API's own prefix, or the shorter one most local programs use
 d("inner", "full : Bytes", "Bytes", chain([(eq(f"({S} full 0 8)", lit("/api/v1/")), f"({S} full 7 {sub('(Foundation.Bytes::byteLength full)', 7)})"),
                                           (eq(f"({S} full 0 4)", lit("/v1/")), f"({S} full 3 {sub('(Foundation.Bytes::byteLength full)', 3)})")], "0x00")),
 d("answer", "method : Nat, path : Bytes", "Nat", chain(
   [(f"({is_path(p)} && (method =? {dict(GET=1, POST=2)[m]}))", str(c)) for (m, p), c in SERVED.items()] +
   [(is_path(p), "4") for (m, p), c in SERVED.items() if not any(q == p and (mm, q) not in SERVED for mm, q in OPS)] +
   [("(known path)", "3")], "0"), ax=True),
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
