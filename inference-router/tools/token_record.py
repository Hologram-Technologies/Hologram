"""Renders hub/app/src/Router/TokenRecord.lex.tex (through hubpath.py): the token record's bytes as a LexLean model.

A record is one wrapped containers block, canonical DAG-CBOR, keys in canonical order:
kind, prev, rule, model, position, token_in, token_out, state_after, state_before.
The model's two roots take and give a fixed layout of 140 bytes:
prev(32) model(32) state_before(32) state_after(32) position(4, big-endian) token_in(4) token_out(4).
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import hubpath
A = "Foundation.Bytes::appendBytes"
def cat(*p):
    out = p[0]
    for x in p[1:]: out = f"({A} {out} {x})"
    return out
def lit(b): return "0x" + b.hex()
def text(s): b = s.encode(); assert len(b) < 24; return bytes([0x60 + len(b)]) + b
LINK = bytes.fromhex("d82a58250001711e20")
KIND = "hologram.token/1"
def d(name, params, result, body): return f"definition{{\n  name: {name},\n  parameters: [{params}],\n  result: {result},\n  body: {body},\n  executable: true\n}}"
def root(name, params, result, body): return f"definition{{\n  name: {name},\n  parameters: [{params}],\n  result: {result},\n  body: {body},\n  executable: true,\n  production: {{effects: [allocation, overflow, recursion], targets: [rust-std]}}\n}}"
rem = lambda a, b: f"(prim remainder {a} {b} 0 : Nat)"
quo = lambda a, b: f"(prim quotient {a} {b} 0 : Nat)"
mul = lambda a, b: f"(prim multiply {a} {b} : Nat)"
sub = lambda a, b: f"(prim subtract {a} {b} : Nat)"
parts = [
 d("byteTable", "", "Bytes", lit(bytes(range(256)))),
 d("byteOf", "n : Nat", "Bytes", f"(match (prim slice (byteTable) {rem('n', 256)} 1 : (Option Bytes))\n    | Option.none => 0x00\n    | Option.some b => b)"),
 d("natAt", "s : Bytes, i : Nat", "Nat", "(match (prim index s i : (Option UInt8))\n    | Option.none => 0\n    | Option.some p => (prim to_nat p : Nat))"),
 d("sliceOr", "s : Bytes, start : Nat, count : Nat", "Bytes", "(match (prim slice s start count : (Option Bytes))\n    | Option.none => 0x00\n    | Option.some b => b)"),
 d("four", "n : Nat", "Bytes", cat(f"(byteOf {quo(quo(quo('n',256),256),256)})", f"(byteOf {quo(quo('n',256),256)})", f"(byteOf {quo('n',256)})", "(byteOf n)")),
 d("readFour", "s : Bytes, i : Nat", "Nat", "(" + mul("(" + mul("(" + mul("(natAt s i)", 256) + " + (natAt s (i + 1)))", 256) + " + (natAt s (i + 2)))", 256) + " + (natAt s (i + 3)))"),
 d("readTwo", "s : Bytes, i : Nat", "Nat", f"({mul('(natAt s i)', 256)} + (natAt s (i + 1)))"),
 # canonical CBOR unsigned number, for values below 2^32
 d("number", "n : Nat", "Bytes", f"(if (n <? 24) then (byteOf n) else (if (n <? 256) then {cat('0x18', '(byteOf n)')} else (if ({quo('n',256)} <? 256) then {cat('0x19', '(byteOf ' + quo('n',256) + ')', '(byteOf n)')} else {cat('0x1a', '(four n)')})))"),
 d("numberWidth", "s : Bytes, i : Nat", "Nat", "(if ((natAt s i) <? 24) then 1 else (if ((natAt s i) =? 24) then 2 else (if ((natAt s i) =? 25) then 3 else (if ((natAt s i) =? 26) then 5 else 0))))"),
 d("numberValue", "s : Bytes, i : Nat", "Nat", "(if ((natAt s i) <? 24) then (natAt s i) else (if ((natAt s i) =? 24) then (natAt s (i + 1)) else (if ((natAt s i) =? 25) then (readTwo s (i + 1)) else (readFour s (i + 1)))))"),
 d("payload", "prev : Bytes, model : Bytes, before : Bytes, after : Bytes, position : Nat, tokenIn : Nat, tokenOut : Nat", "Bytes", cat(
   lit(b"\xa9" + text("kind") + text(KIND) + text("prev") + LINK), "prev",
   lit(text("rule") + text("greedy") + text("model") + LINK), "model",
   lit(text("position")), "(number position)", lit(text("token_in")), "(number tokenIn)", lit(text("token_out")), "(number tokenOut)",
   lit(text("state_after") + LINK), "after", lit(text("state_before") + LINK), "before")),
 # the block: { data: payload }. A record's payload is always between 256 and 65535 bytes.
 d("wrapBlock", "body : Bytes", "Bytes", cat(lit(b"\xa1" + text("data") + b"\x59"), f"(byteOf {quo('(Foundation.Bytes::byteLength body)',256)})", "(byteOf (Foundation.Bytes::byteLength body))", "body")),
 d("blockOf", "layout : Bytes", "Bytes", "(wrapBlock (payload (sliceOr layout 0 32) (sliceOr layout 32 32) (sliceOr layout 64 32) (sliceOr layout 96 32) (readFour layout 128) (readFour layout 132) (readFour layout 136)))"),
 root("encode", "layout : Bytes", "Bytes", "(if ((Foundation.Bytes::byteLength layout) =? 140) then (blockOf layout) else 0x00)"),
]
# decode: read the fields where a canonical record has them, then accept only a block that encodes back to itself
P = 9 + 1 + len(text("kind") + text(KIND)) + len(text("prev")) + len(LINK)           # prev digest
M = P + 32 + len(text("rule") + text("greedy") + text("model")) + len(LINK)          # model digest
N1 = M + 32 + len(text("position"))                                                  # position number
k2, k3 = len(text("token_in")), len(text("token_out"))
ka, kb = len(text("state_after")) + len(LINK), len(text("state_before")) + len(LINK)
parts += [
 d("layoutOf", "s : Bytes", "Bytes",
   f"(let a : Nat := (({N1} + (numberWidth s {N1})) + {k2}); (let b : Nat := ((a + (numberWidth s a)) + {k3}); (let c : Nat := ((b + (numberWidth s b)) + {ka}); "
   + cat(f"(sliceOr s {P} 32)", f"(sliceOr s {M} 32)", f"(sliceOr s ((c + 32) + {kb}) 32)", "(sliceOr s c 32)", f"(four (numberValue s {N1}))", "(four (numberValue s a))", "(four (numberValue s b))") + ")))"),
 root("decode", "block : Bytes", "Bytes", "(if ((Foundation.Bytes::byteLength (layoutOf block)) =? 140) then (if (prim equal (blockOf (layoutOf block)) block : Bool) then (layoutOf block) else 0x00) else 0x00)"),
]
# the other objects a reply names: a stand-in state, the stand-in model, and the request
def text_long(s): b = s.encode(); return (bytes([0x60 + len(b)]) if len(b) < 24 else bytes([0x78, len(b)])) + b
MODEL = b"\xa2" + text("kind") + text("draft.inference.model/0") + text("name") + text("stand-in")
MODEL_BLOCK = b"\xa1" + text("data") + bytes([0x58, len(MODEL)]) + MODEL
parts += [
 d("wrapSmall", "body : Bytes", "Bytes", cat(lit(b"\xa1" + text("data") + b"\x58"), "(byteOf (Foundation.Bytes::byteLength body))", "body")),
 d("requestPayload", "model : Bytes, seed : Nat, count : Nat", "Bytes", cat(
   lit(b"\xa4" + text("kind") + text_long("draft.inference.request/0") + text("seed")), "(number seed)", lit(text("count")), "(number count)", lit(text("model") + LINK), "model")),
 # input: 00 then 8 state bytes | 01 | 02 then model link (32), seed (4), count (4)
 root("object", "input : Bytes", "Bytes",
   "(if (((natAt input 0) =? 0) && ((Foundation.Bytes::byteLength input) =? 9)) then " + cat(lit(b"\xa1" + text("data") + b"\x48"), "(sliceOr input 1 8)")
   + " else (if (((natAt input 0) =? 1) && ((Foundation.Bytes::byteLength input) =? 1)) then " + lit(MODEL_BLOCK)
   + " else (if (((natAt input 0) =? 2) && ((Foundation.Bytes::byteLength input) =? 41)) then (wrapSmall (requestPayload (sliceOr input 1 32) (readFour input 33) (readFour input 37))) else 0x00)))"),
]
head = "\\begin{lexlean}{TokenRecord}\n\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n\\useglossary{prism.arch@1.0.0}\n\\importmodule{Foundation.Bytes}\n\\title{Text application model}\n\\begin{semanticmodule}\n"
hubpath.place("TokenRecord", head + "\n\n".join(parts) + "\n\\end{semanticmodule}\n\\end{lexlean}\n")
