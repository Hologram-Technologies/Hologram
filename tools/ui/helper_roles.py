# Writes model/foundation/interface/app/src/HelperRoles.lex.tex: the roles Q may start helpers in (docs/Q-HARNESS.md, feature 3), each a
# record the shell reads (hosts/web/helper-roles.mjs readRoles, projected by ui-sync.mjs), and the guarantee Lean's kernel
# proves of them. A dev aid trusted only for reproducing the module. Usage: helper_roles.py <path>
import sys
ROLES = [
  # name, effect (0 read, 1 write), model (fast | strong), tools, about
  ("explorer", 0, "fast", "read_file list_files search codebase_search diff surface.read", "Reads the project and reports what it found: where things are, what they do. Changes nothing."),
  ("modeller", 1, "strong", "read_file list_files search codebase_search write_file surface.read lexlean_check prism.check diff", "Writes the LexLean model: modules of app/src and their proofs. Writes nothing else."),
  ("reviewer", 1, "strong", "read_file list_files search diff lexlean_check prism.check", "Runs the checks and reads the diff, and reports what fails and why. Changes nothing of the model."),
  ("designer", 1, "fast", "surface.read surface.patch read_file list_files", "Changes interfaces only by surface patches: words, order, components."),
]
def lit(s): return chr(34) + s.replace(chr(92), chr(92) * 2).replace(chr(34), chr(92) + chr(34)) + chr(34)
rec = lambda r: f"(record HelperRole {{name := {lit(r[0])}, effect := {r[1]}, model := {lit(r[2])}, tools := {lit(r[3])}, about := {lit(r[4])}}})"
body = "".join(f"(cons {rec(r)} " for r in ROLES) + "(nil HelperRole)" + ")" * len(ROLES)
M = rf"""\begin{{lexlean}}{{HelperRoles}}
\useglossary{{lexlean.std.bool@1.2.0}}
\useglossary{{lexlean.std.nat@1.2.0}}
\useglossary{{prism.arch@1.0.0}}
\title{{Text application model}}
\begin{{semanticmodule}}
definition{{name: effectRead, parameters: [], result: Nat, body: 0}}

definition{{name: effectWrite, parameters: [], result: Nat, body: 1}}

structure{{
  name: HelperRole,
  type_parameters: [],
  parameters: [],
  fields: [
    {{name: name, type: String}},
    {{name: effect, type: Nat}},
    {{name: model, type: String}},
    {{name: tools, type: String}},
    {{name: about, type: String}}
  ]
}}

definition{{
  name: roles,
  parameters: [],
  result: (List HelperRole),
  body: {body}
}}

definition{{
  name: reachesBeyondWrite,
  parameters: [list : (List HelperRole)],
  result: Bool,
  body: (match list
    | List.nil => false
    | List.cons head rest => (((effectWrite) <? (project head effect)) || (reachesBeyondWrite rest))),
  recursive_argument: list
}}

theorem{{
  name: no_helper_reaches_the_network,
  parameters: [],
  statement: ((reachesBeyondWrite (roles)) = false),
  proof: decide{{}},
  axioms: [Quot.sound, propext]
}}
\end{{semanticmodule}}
\end{{lexlean}}
"""
open(sys.argv[1], "w", encoding="utf-8", newline="\n").write(M)
