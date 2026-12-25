"""Write a Holospace kernel word (model and proofs) from a holospace/kernel-spec/1 rule table.

A dev aid, trusted only because it reproduces the modules it wrote byte for byte (check.py). It does not merge rules;
each REQ is one rule. Usage: kgen.py <spec.json> <out-dir>
"""
import json, sys

def cap(s): return s[0].upper() + s[1:]
def hexb(s): return "0x" + s.encode().hex()

HEAD = "\\begin{{lexlean}}{{{m}}}\n\\useglossary{{lexlean.std.bool@1.2.0}}\n\\useglossary{{lexlean.std.nat@1.2.0}}\n\\useglossary{{prism.arch@1.0.0}}\n{imports}\\title{{Text application model}}\n\\begin{{semanticmodule}}\n"
TAIL = "\\end{semanticmodule}\n\\end{lexlean}\n"

class K:
    def __init__(self, spec):
        self.s = spec
        self.p = spec["word"]
        self.mod = "Holospace" + cap(self.p)
        self.req = cap(self.p) + "Request"
        self.fields = spec["fields"]
    def c(self, field, value): return f"{self.p}{cap(field)}{cap(value)}"
    def a(self, outcome): return f"{self.p}Answer{cap(outcome)}"
    def cond(self, w, q=""):
        return f"((project request {w['field']}) =? ({q}{self.c(w['field'], w['value'])}))"
    def conj(self, parts):
        out = parts[0]
        for x in parts[1:]: out = f"({out} && {x})"
        return out
    def reasons(self):
        # The import of the shared list of answers a word's spec names ("reasons"), for its model and its proofs alike.
        shared = self.s.get("reasons")
        return f"\\importmodule{{{shared['module']}}}\n" if shared else ""

    def model(self):
        p, R, L = self.p, self.req, "(Foundation.Bytes::byteLength s)"
        shared = self.s.get("reasons")
        out = [HEAD.format(m=self.mod, imports="\\importmodule{Foundation.Bytes}\n\\importmodule{Foundation.View.Text.V1.Model}\n" + self.reasons())]
        defs = []
        for f in self.fields:
            for i, v in enumerate(f["values"]):
                defs.append(f"definition{{name: {self.c(f['name'], v)}, parameters: [], result: Nat, body: {i}}}")
        # A word whose answers come from a shared closed list (the spec's "reasons") codes each answer as that list does.
        shared = self.s.get("reasons")
        for i, o in enumerate(self.s["outcomes"]):
            code = shared["codes"].index(o) if shared else i
            defs.append(f"definition{{name: {self.a(o)}, parameters: [], result: Nat, body: {code}}}")
        fl = ",\n".join(f"    {{name: {f['name']}, type: Nat}}" for f in self.fields)
        defs.append(f"structure{{\n  name: {R},\n  type_parameters: [],\n  parameters: [],\n  fields: [\n{fl}\n  ]\n}}")
        at = len(defs)
        defs.append(f"definition{{\n  name: {p}ByteAt,\n  parameters: [s : Bytes, i : Nat],\n  result: (Option Nat),\n  body: (match (prim index s i : (Option UInt8))\n    | Option.none => (ctor Option.none [Nat])\n    | Option.some b => (ctor Option.some [Nat] (prim to_nat b : Nat))),\n  axioms: [Quot.sound, propext]\n}}")
        for f in self.fields:
            body = "(ctor Option.none [Nat])"
            for v in reversed(f["values"]):
                body = f"(if (prim equal value {hexb(v)} : Bool) then (ctor Option.some [Nat] ({self.c(f['name'], v)})) else {body})"
            defs.append(f"definition{{\n  name: {p}Parse{cap(f['name'])},\n  parameters: [value : Bytes],\n  result: (Option Nat),\n  body: {body}\n}}")
        defs.append(f"definition{{\n  name: {p}SliceOf,\n  parameters: [s : Bytes, start : Nat, count : Nat],\n  result: Bytes,\n  body: (match (prim slice s start count : (Option Bytes))\n    | Option.none => 0x\n    | Option.some part => part)\n}}")
        defs.append(f"definition{{\n  name: {p}FieldEnd,\n  parameters: [s : Bytes, i : Nat, fuel : Nat],\n  result: Nat,\n  body: (match fuel\n    | Nat.zero => i\n    | Nat.succ rest => (match ({p}ByteAt s i)\n      | Option.none => i\n      | Option.some d => (if (d =? 32) then i else ({p}FieldEnd s (i + 1) rest)))),\n  axioms: [Quot.sound, propext],\n  recursive_argument: fuel\n}}")
        n = len(self.fields)
        for k in range(n, 0, -1):
            f = self.fields[k - 1]
            params = ", ".join(["s : Bytes", "start : Nat"] + [f"v{j} : Nat" for j in range(1, k)])
            if k == n:
                rec = ", ".join(f"{g['name']} := v{j+1}" for j, g in enumerate(self.fields))
                some = f"(if (e =? {L}) then (ctor Option.some [{R}] (record {R} {{{rec}}})) else (ctor Option.none [{R}]))"
            else:
                args = " ".join(f"v{j}" for j in range(1, k + 1))
                some = f"(if (e <? {L}) then ({p}DecodeField{k+1} s (e + 1) {args}) else (ctor Option.none [{R}]))"
            body = f"(let e : Nat := ({p}FieldEnd s start {L}); (match ({p}Parse{cap(f['name'])} ({p}SliceOf s start (prim subtract e start : Nat)))\n    | Option.none => (ctor Option.none [{R}])\n    | Option.some v{k} => {some}))"
            defs.append(f"definition{{\n  name: {p}DecodeField{k},\n  parameters: [{params}],\n  result: (Option {R}),\n  body: {body},\n  axioms: [Quot.sound, propext]\n}}")
        for i, r in enumerate(self.s["rules"], 1):
            defs.append(f"definition{{\n  name: {p}Rule{i},\n  parameters: [request : {R}],\n  result: Bool,\n  body: {self.conj([self.cond(w) for w in r['when']])}\n}}")
        body = f"({self.a(self.s['otherwise'])})"
        for i, r in reversed(list(enumerate(self.s["rules"], 1))):
            body = f"(if ({p}Rule{i} request) then ({self.a(r['then'])}) else {body})"
        # A word whose spec names `production` is a root LexLean projects to Rust (docs/prompts/TAURI-GPUI-PROMPT.md 6.3):
        # its judge (labels in, a Nat out) and its dispatch (the request line in, the answer out), each for the targets named.
        prod = self.s.get("production")
        def root(part): return f",\n  executable: true,\n  production: {{effects: [{', '.join(prod[part]['effects'])}], targets: [{', '.join(prod[part]['targets'])}]}}" if prod else ""
        defs.append(f"definition{{\n  name: {p}Judge,\n  parameters: [request : {R}],\n  result: Nat,\n  body: {body}{root('judge')}\n}}")
        body = "0x696e76616c6964"
        for o in reversed(self.s["outcomes"]):
            body = f"(if (code =? ({self.a(o)})) then {hexb(o)} else {body})"
        # A word of a shared list answers in that list's one encoding: its wire names are written once, there.
        if shared: body = f"({shared['module']}::{shared['prefix']}Encode code)"
        defs.append(f"definition{{\n  name: {p}EncodeAnswer,\n  parameters: [code : Nat],\n  result: Bytes,\n  body: {body}\n}}")
        lim = self.s.get("limits", {}).get("request", 112)
        defs.append(f"definition{{\n  name: {p}Dispatch,\n  parameters: [value : Bytes],\n  result: Bytes,\n  body: (if ({lim} <? (Foundation.Bytes::byteLength value)) then 0x696e76616c6964 else (match ({p}DecodeField1 value 0)\n    | Option.none => 0x696e76616c6964\n    | Option.some request => ({p}EncodeAnswer ({p}Judge request)))),\n  axioms: [Quot.sound, propext]{root('dispatch')}\n}}")
        # A production word measures its request with its own length, so what it marks executable stays in its own
        # kernel and Foundation is the one shared copy (no kernel edits Foundation to make a root reach it).
        # A root runs only what is itself executable, so a production word's every definition is (LLT4001).
        if prod:
            defs = [d.replace("(Foundation.Bytes::byteLength ", f"({p}Length ") for d in defs]
            defs.insert(at, f"definition{{\n  name: {p}Length,\n  parameters: [value : Bytes],\n  result: Nat,\n  body: (prim length value : Nat)\n}}")
            defs = [d if "executable: true" in d or not d.startswith("definition{") else (d[:-1] + ", executable: true}" if "\n" not in d else d[:-2] + ",\n  executable: true\n}") for d in defs]
        return out[0] + "\n\n".join(defs) + "\n" + TAIL

    def proofs(self):
        p, q = self.p, self.mod + "::"
        shared = self.s.get("reasons")
        out = HEAD.format(m=self.mod + "Proofs", imports=f"\\importmodule{{{self.mod}}}\n" + self.reasons())
        names = [self.a(o) for o in self.s["outcomes"]] + [self.c(f["name"], v) for f in self.fields for v in f["values"]]
        names += [f"{p}Judge"] + [f"{p}Rule{i}" for i in range(1, len(self.s["rules"]) + 1)]
        names = sorted(names)
        parts = []
        for prop in self.s["properties"]:
            num = prop["id"].split("-")[1]
            bounds = [f"((project request {f['name']}) <? {len(f['values'])})" for f in self.fields]
            conds = [self.cond(w, q) for w in prop["when"]]
            judged = f"(({q}{p}Judge request) =? ({q}{self.a(prop['then'])}))"
            last = judged if prop["kind"] == "never" else f"(not {judged})"
            body = self.conj(bounds + conds + [last])
            if self.s.get("proofs") == "closed":
                # The closed form: the guarantee over every request the fields define, each written out, so `decide`
                # evaluates the judge on each and nothing is split. It says nothing of a request whose field is outside
                # its values; the word's decoder yields none (each Parse answers only a listed value).
                combos = [[]]
                for f in self.fields: combos = [c + [(f["name"], i)] for c in combos for i in range(len(f["values"]))]
                asks = [f"({p}BreaksInv{num} (record {q}{self.req} {{{', '.join(f'{n} := {i}' for n, i in c)}}}))" for c in combos]
                some = asks[0]
                for x in asks[1:]: some = f"({some} || {x})"
                parts.append(f"definition{{\n  name: {p}BreaksInv{num},\n  parameters: [request : {q}{self.req}],\n  result: Bool,\n  body: {body}\n}}\n\ndefinition{{\n  name: {p}SomeBreaksInv{num},\n  parameters: [],\n  result: Bool,\n  body: {some}\n}}\n\ntheorem{{\n  name: {p}Inv{num}Holds,\n  parameters: [],\n  statement: (({p}SomeBreaksInv{num}) = false),\n  proof: decide{{}},\n  axioms: []\n}}\n\n")
                continue
            dl = ",\n".join(f"      {q}{n}" for n in names) + f",\n      {p}BreaksInv{num}"
            parts.append(f"definition{{\n  name: {p}BreaksInv{num},\n  parameters: [request : {q}{self.req}],\n  result: Bool,\n  body: {body}\n}}\n\ntheorem{{\n  name: {p}Inv{num}Holds,\n  parameters: [request : {q}{self.req}],\n  statement: (({p}BreaksInv{num} request) = false),\n  proof: linear_arithmetic{{\n    definitions: [\n{dl}\n    ]\n  }},\n  axioms: [Quot.sound, propext]\n}}\n\n")
        # Each answer is the shared list's own code, proved, so the word and the list cannot drift apart.
        if shared:
            for o in self.s["outcomes"]:
                own, theirs, breaks = f"{q}{self.a(o)}", f"{shared['module']}::{shared['prefix']}{cap(o)}", f"{p}BreaksAgrees{cap(o)}"
                # A closed fact about two constants, so `decide` evaluates it. `omega` finds no linear fact in this Bool
                # goal: Lean refuses that proof (lexlean verify, LLV7002) though prism-code's in-process check passed it.
                parts.append(f"definition{{\n  name: {breaks},\n  parameters: [],\n  result: Bool,\n  body: (not (({own}) =? ({theirs})))\n}}\n\ntheorem{{\n  name: {p}Agrees{cap(o)}Holds,\n  parameters: [],\n  statement: (({breaks}) = false),\n  proof: decide{{}},\n  axioms: []\n}}\n\n")  # Lean's kernel observes none: declared exactly
        return out + "".join(parts) + TAIL

    def judge(self, values):
        for r in self.s["rules"]:
            if all(values[w["field"]] == w["value"] for w in r["when"]): return r["then"]
        return self.s["otherwise"]

if __name__ == "__main__":
    spec, outdir = json.load(open(sys.argv[1], encoding="utf-8")), sys.argv[2]
    k = K(spec)
    open(f"{outdir}/{k.mod}.lex.tex", "w", encoding="utf-8", newline="\n").write(k.model())
    open(f"{outdir}/{k.mod}Proofs.lex.tex", "w", encoding="utf-8", newline="\n").write(k.proofs())
    print(k.mod)
