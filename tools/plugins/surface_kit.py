# Writes the surface-kit plugin's model: model/network/hub/app/src/SurfaceKit/Plugin.lex.tex, part of the one model, holds its manifest
# and tool answers as LexLean byte literals and its acceptance vectors from the same table; model/foundation/ui-kit/app/src/
# App.lex.tex holds only the application record, which names them (prism-code builds one application per project:
# UOR-Foundation/PrismPM issue 974). A dev aid trusted only for reproducing the modules Lean's kernel then proves.
# Usage: surface_kit.py <path to Plugin.lex.tex> <path to App.lex.tex>
import sys
def u(s): return '0x' + s.encode('utf-8').hex()
def cat(*parts):
    out=parts[-1]
    for p in reversed(parts[:-1]): out=f"(prim append {p} {out} : Bytes)"
    return out
ID,TX="ident","words"
card=cat(u('[{"add":{"id":"'),ID,u('","parent":"$parent","slot":"card"}},{"add":{"id":"'),ID,u('-header","parent":"'),ID,u('","slot":"card-header"}},{"add":{"id":"'),ID,u('-title","parent":"'),ID,u('-header","slot":"card-title","text":"'),TX,u('"}},{"add":{"id":"'),ID,u('-content","parent":"'),ID,u('","slot":"card-content"}},{"add":{"id":"'),ID,u('-body","parent":"'),ID,u('-content","slot":"text","text":"Nothing here yet."}}]'))
stat=cat(u('[{"add":{"id":"'),ID,u('","parent":"$parent","slot":"stat"}},{"add":{"id":"'),ID,u('-label","parent":"'),ID,u('","slot":"stat-label","text":"'),TX,u('"}},{"add":{"id":"'),ID,u('-value","parent":"'),ID,u('","slot":"stat-value","text":"0"}}]'))
tools=[("kit.card",1,"Add a titled card to a surface: give path (the surface module), parent (an element that holds children), id (a new element id) and text (the card's title). The card gets a header, a title and a content area."),
       ("kit.stat",1,"Add a stat to a surface: give path, parent, id and text (the stat's label); its value starts at 0."),
       ("kit.guide",0,"Read how the kit's pieces fit Prism's catalogue: which parents hold a card or a stat.")]
guide="A card goes in a page, group, card-content or list-item; a stat goes in a page, group or card-content. Give each piece a new id: its parts take that id with -header, -title, -content, -label and -value after it."
def tool(n,e,a): return f'(record PluginTool {{name := {u(n)}, effect := {e}, about := {u(a)}}})'
toolsList="".join(f"(cons {tool(*t)} " for t in tools)+"(nil PluginTool)"+")"*len(tools)
M=f'''\\begin{{lexlean}}{{SurfaceKit.Plugin}}
\\useglossary{{lexlean.std.bool@1.2.0}}
\\useglossary{{lexlean.std.nat@1.2.0}}
\\useglossary{{prism.arch@1.0.0}}
\\importmodule{{Foundation.View.Text.V1.Model}}
\\title{{Text application model}}
\\begin{{semanticmodule}}
definition{{name: effectRead, parameters: [], result: Nat, body: 0}}

definition{{name: effectWrite, parameters: [], result: Nat, body: 1}}

definition{{name: effectNetwork, parameters: [], result: Nat, body: 2}}

structure{{
  name: PluginTool,
  type_parameters: [],
  parameters: [],
  fields: [
    {{name: name, type: Bytes}},
    {{name: effect, type: Nat}},
    {{name: about, type: Bytes}}
  ]
}}

definition{{
  name: tools,
  parameters: [],
  result: (List PluginTool),
  body: {toolsList}
}}

definition{{
  name: reachesNetwork,
  parameters: [list : (List PluginTool)],
  result: Bool,
  body: (match list
    | List.nil => false
    | List.cons head rest => (((project head effect) =? (effectNetwork)) || (reachesNetwork rest))),
  recursive_argument: list
}}

definition{{
  name: effectName,
  parameters: [effect : Nat],
  result: Bytes,
  body: (if (effect =? (effectRead)) then {u("read")} else (if (effect =? (effectWrite)) then {u("write")} else {u("network")}))
}}

definition{{
  name: toolJson,
  parameters: [tool : PluginTool],
  result: Bytes,
  body: {cat(u('{"name":"'),'(project tool name)',u('","class":"'),'(effectName (project tool effect))',u('","description":"'),'(project tool about)',u('"}'))}
}}

definition{{
  name: toolsJson,
  parameters: [list : (List PluginTool), lead : Nat],
  result: Bytes,
  body: (match list
    | List.nil => 0x
    | List.cons head rest => (prim append (if (lead =? 1) then 0x else {u(",")}) (prim append (toolJson head) (toolsJson rest 0) : Bytes) : Bytes)),
  recursive_argument: list
}}

definition{{
  name: manifest,
  parameters: [],
  result: Bytes,
  body: {cat(u('{"name":"surface-kit","version":"0.1.0","description":"Ready-made pieces of Prism surfaces: a card and a stat, added by patches","tools":['),'(toolsJson (tools) 1)',u('],"hosts":[],"surfaces":["card","stat"]}'))}
}}

definition{{
  name: guide,
  parameters: [],
  result: Bytes,
  body: {u(guide)}
}}

definition{{
  name: invalid,
  parameters: [],
  result: Bytes,
  body: {u("invalid")}
}}

definition{{
  name: card,
  parameters: [{ID} : Bytes, {TX} : Bytes],
  result: Bytes,
  body: {card}
}}

definition{{
  name: stat,
  parameters: [{ID} : Bytes, {TX} : Bytes],
  result: Bytes,
  body: {stat}
}}

definition{{
  name: spaceAt,
  parameters: [value : Bytes, offset : Nat, fuel : Nat],
  result: Nat,
  body: (match fuel
    | Nat.zero => offset
    | Nat.succ rest => (match (prim index value offset : (Option UInt8))
      | Option.none => offset
      | Option.some byte => (if ((prim to_nat byte : Nat) =? 32) then offset else (spaceAt value (offset + 1) rest)))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}}

definition{{
  name: part,
  parameters: [value : Bytes, start : Nat, count : Nat],
  result: Bytes,
  body: (match (prim slice value start count : (Option Bytes))
    | Option.none => 0x
    | Option.some chunk => chunk)
}}

definition{{
  name: toolOf,
  parameters: [word : Nat],
  result: Nat,
  body: (if (word =? 1) then 1 else (if (word =? 2) then 2 else 0))
}}

definition{{
  name: piece,
  parameters: [word : Nat, {ID} : Bytes, {TX} : Bytes],
  result: Bytes,
  body: (if (((prim length {ID} : Nat) =? 0) || ((prim length {TX} : Nat) =? 0)) then (invalid) else (if ((toolOf word) =? 1) then (card {ID} {TX}) else (if ((toolOf word) =? 2) then (stat {ID} {TX}) else (invalid))))
}}

definition{{
  name: wordOf,
  parameters: [word : Bytes],
  result: Nat,
  body: (if (prim equal word {u("kit.card")} : Bool) then 1 else (if (prim equal word {u("kit.stat")} : Bool) then 2 else 0))
}}

definition{{
  name: withArguments,
  parameters: [request : Bytes],
  result: Bytes,
  body: (let size : Nat := (prim length request : Nat); (let gap : Nat := (spaceAt request 0 size); (let rest : Bytes := (part request (gap + 1) (prim subtract (prim subtract size gap : Nat) 1 : Nat)); (let split : Nat := (spaceAt rest 0 (prim length rest : Nat)); (piece (wordOf (part request 0 gap)) (part rest 0 split) (part rest (split + 1) (prim subtract (prim subtract (prim length rest : Nat) split : Nat) 1 : Nat)))))))
}}

definition{{
  name: dispatch,
  parameters: [request : Bytes],
  result: Bytes,
  body: (if (prim equal request {u("manifest")} : Bool) then (manifest) else (if (prim equal request {u("kit.guide")} : Bool) then (guide) else (withArguments request)))
}}

theorem{{
  name: no_tool_reaches_the_network,
  parameters: [],
  statement: ((reachesNetwork (tools)) = false),
  proof: decide{{}},
  axioms: [Quot.sound, propext]
}}

definition{{
  name: breaksUnknownRefused,
  parameters: [word : Nat],
  result: Bool,
  body: (((word =? 0) || (2 <? word)) && (not ((toolOf word) =? 0)))
}}

theorem{{
  name: an_unknown_tool_is_refused,
  parameters: [word : Nat],
  statement: ((breaksUnknownRefused word) = false),
  proof: linear_arithmetic{{
    definitions: [breaksUnknownRefused, toolOf]
  }},
  axioms: [Quot.sound, propext]
}}

definition{{
  name: vectors,
  parameters: [],
  result: (List Foundation.View.Text.V1.Model::AcceptanceVector),
  body: VECTORS
}}
\\end{{semanticmodule}}
\\end{{lexlean}}
'''
vec=[("manifest",None),("kit.guide",None),("kit.card habits Habits",None),("kit.stat streak Streak",None),("kit.paint x y","invalid"),("kit.card habits","invalid")]
import json
def manifest():
    return json.dumps({"name":"surface-kit","version":"0.1.0","description":"Ready-made pieces of Prism surfaces: a card and a stat, added by patches","tools":[{"name":n,"class":["read","write","network"][e],"description":a} for n,e,a in tools],"hosts":[],"surfaces":["card","stat"]},separators=(",",":"))
def answer(q):
    if q=="manifest": return manifest()
    if q=="kit.guide": return guide
    w,_,rest=q.partition(" "); i,_,t=rest.partition(" ")
    if not i or not t: return "invalid"
    fill=lambda s: s
    if w=="kit.card": return f'[{{"add":{{"id":"{i}","parent":"$parent","slot":"card"}}}},{{"add":{{"id":"{i}-header","parent":"{i}","slot":"card-header"}}}},{{"add":{{"id":"{i}-title","parent":"{i}-header","slot":"card-title","text":"{t}"}}}},{{"add":{{"id":"{i}-content","parent":"{i}","slot":"card-content"}}}},{{"add":{{"id":"{i}-body","parent":"{i}-content","slot":"text","text":"Nothing here yet."}}}}]'
    if w=="kit.stat": return f'[{{"add":{{"id":"{i}","parent":"$parent","slot":"stat"}}}},{{"add":{{"id":"{i}-label","parent":"{i}","slot":"stat-label","text":"{t}"}}}},{{"add":{{"id":"{i}-value","parent":"{i}","slot":"stat-value","text":"0"}}}}]'
    return "invalid"
vs="".join(f'(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := {u(q)}, response := {u(answer(q))}}}) ' for q,_ in vec)+"(nil Foundation.View.Text.V1.Model::AcceptanceVector)"+")"*len(vec)
app=('(record Foundation.View.Text.V1.Model::TextApplication {profile := "prismpm/text-application/1", name := "surface-kit", cargoName := "prism-surface-kit", cargoVersion := "0.1.0", cargoDescription := "A Q plugin: ready-made pieces of Prism surfaces.", cargoRepository := "https://github.com/Hologram-Technologies/holospace", cargoHomepage := "", libraryRoots := (cons "PrismSurfaceKit.SurfaceKit.Plugin.dispatch" (nil String)), acceptanceVectors := (SurfaceKit.Plugin::vectors), entryRoot := "PrismSurfaceKit.SurfaceKit.Plugin.dispatch", coreContract := "hologram:guest/core-wasm@1", requestMaximum := (160 : UInt32), responseMaximum := (2048 : UInt32), guestAllocationMaximum := (512 : UInt32), capabilitiesEmpty := true, fatArchive := true, primaryLayer := (0 : UInt8), viewLayer := (1 : UInt8), view := (record Foundation.View.Text.V1.Model::TextView {title := "surface-kit", heading := "surface-kit", inputLabel := "Request", submitLabel := "Send", outputLabel := "Response", inputError := "Invalid request", responseError := "Invalid response"})})')
A=f'''\\begin{{lexlean}}{{App}}
\\useglossary{{lexlean.std.bool@1.2.0}}
\\useglossary{{lexlean.std.nat@1.2.0}}
\\useglossary{{prism.arch@1.0.0}}
\\importmodule{{SurfaceKit.Plugin}}
\\importmodule{{Foundation.View.Text.V1.Model}}
\\title{{Text application model}}
\\begin{{semanticmodule}}
definition{{
  name: application,
  parameters: [],
  result: Foundation.View.Text.V1.Model::TextApplication,
  body: {app}
}}
\\end{{semanticmodule}}
\\end{{lexlean}}
'''
open(sys.argv[1],"w",encoding="utf-8",newline="\n").write(M.replace("VECTORS",vs))
open(sys.argv[2],"w",encoding="utf-8",newline="\n").write(A)
