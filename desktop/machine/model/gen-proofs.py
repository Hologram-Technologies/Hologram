# Writes src/MachineProofs.lex.tex: each guarantee is stated as what would break it, then proved never to happen.
# Run: python gen-proofs.py src/MachineProofs.lex.tex   (the file is committed; CI checks it is this script's output)
import sys

P = "Machine::"
T = []


def thm(name, params, body, defs):
    T.append((name, params, body, defs))


def n(*xs):
    return [P + x for x in xs]


thm("nativeNeedsAll", "app : Nat, hypervisor : Nat, allowed : Nat",
    "(((Machine::engineFor app hypervisor allowed) =? 1) && (not (((app =? 1) && (hypervisor =? 1)) && (allowed =? 1))))",
    n("engineEmulator", "engineNative", "engineFor"))
callDefs = n("answerAllow", "answerBusy", "answerNoGrant", "answerNotAsleep", "answerNotAwake", "answerUnknownCall", "callAnswer")
thm("otherWindowRefused", "window : Nat, state : Nat, call : Nat",
    "((not (window =? 0)) && ((Machine::callAnswer window state call) =? 0))", callDefs)
for c, nm in [(2, "run"), (3, "type"), (1, "sleep")]:
    thm(f"{nm}OnlyAwake", "window : Nat, state : Nat",
        f"((not (state =? 2)) && ((Machine::callAnswer window state {c}) =? 0))", callDefs)
thm("wakeOnlyAsleep", "window : Nat, state : Nat",
    "((not (state =? 0)) && ((Machine::callAnswer window state 0) =? 0))", callDefs)
thm("filesNotMidway", "window : Nat, state : Nat",
    "(((state =? 1) || (state =? 3)) && ((Machine::callAnswer window state 5) =? 0))", callDefs)
thm("unknownCallRefused", "window : Nat, state : Nat, call : Nat",
    "((5 <? call) && ((Machine::callAnswer window state call) =? 0))", callDefs)
thm("grantOwnWindowOnly", "window : Nat, call : Nat",
    "((Machine::callGranted window call) && (not (window =? 0)))", n("callGranted"))
thm("grantAgreesWithAnswer", "window : Nat, call : Nat",
    "((not (Machine::callGranted window call)) && ((Machine::callAnswer window 2 call) =? 0))", callDefs + n("callGranted"))
lifeDefs = n("lifecycleNext", "stateAsleep", "stateAwake", "stateSleeping", "stateWaking")
thm("statesStayKnown", "state : Nat, event : Nat",
    "((state <? 4) && (3 <? (Machine::lifecycleNext state event)))", lifeDefs)
thm("sleepingOnlyFromAwake", "state : Nat, event : Nat",
    "(((Machine::lifecycleNext state event) =? 3) && (not ((state =? 2) || (state =? 3))))", lifeDefs)
thm("awakeOnlyAfterWaking", "state : Nat, event : Nat",
    "(((Machine::lifecycleNext state event) =? 2) && (not (((state =? 1) || (state =? 2)) || (state =? 3))))", lifeDefs)
thm("asleepOnlyWakes", "event : Nat",
    "(not (((Machine::lifecycleNext 0 event) =? 0) || ((Machine::lifecycleNext 0 event) =? 1)))", lifeDefs)
egDefs = n("egressAllow", "egressInvalid", "egressNotNamed", "egressPort", "egressPrivate", "egressV4", "portAllowed", "privateV4")
thm("egressNeedsName", "named : Nat, port : Nat, a : Nat, b : Nat, c : Nat, d : Nat",
    "((not (named =? 1)) && ((Machine::egressV4 named port a b c d) =? 0))", egDefs)
thm("egressNeverPrivate", "named : Nat, port : Nat, a : Nat, b : Nat, c : Nat, d : Nat",
    "((Machine::privateV4 a b c) && ((Machine::egressV4 named port a b c d) =? 0))", egDefs)
for nm, cond in [("Loopback", "(a =? 127)"), ("Ten", "(a =? 10)"), ("OneSevenTwo", "((a =? 172) && ((15 <? b) && (b <? 32)))"),
                 ("OneNineTwo", "((a =? 192) && (b =? 168))"), ("LinkLocal", "((a =? 169) && (b =? 254))"),
                 ("SharedCgnat", "((a =? 100) && ((63 <? b) && (b <? 128)))"), ("Multicast", "(223 <? a)"), ("ThisNetwork", "(a =? 0)")]:
    thm(f"egressRefuses{nm}", "named : Nat, port : Nat, a : Nat, b : Nat, c : Nat, d : Nat",
        f"({cond} && ((Machine::egressV4 named port a b c d) =? 0))", egDefs)
thm("egressWebPortsOnly", "named : Nat, port : Nat, a : Nat, b : Nat, c : Nat, d : Nat",
    "((not ((port =? 80) || (port =? 443))) && ((Machine::egressV4 named port a b c d) =? 0))", egDefs)
eg6 = n("egressAllow", "egressInvalid", "egressNotNamed", "egressPort", "egressPrivate", "egressV6", "globalV6", "portAllowed")
thm("egress6NeedsName", "named : Nat, port : Nat, h0 : Nat, h1 : Nat",
    "((not (named =? 1)) && ((Machine::egressV6 named port h0 h1) =? 0))", eg6)
thm("egress6GlobalOnly", "named : Nat, port : Nat, h0 : Nat, h1 : Nat",
    "((not ((8191 <? h0) && (h0 <? 16384))) && ((Machine::egressV6 named port h0 h1) =? 0))", eg6)
thm("egress6No6to4", "named : Nat, port : Nat, h1 : Nat",
    "((Machine::egressV6 named port 8194 h1) =? 0)", eg6)
thm("egress6WebPortsOnly", "named : Nat, port : Nat, h0 : Nat, h1 : Nat",
    "((not ((port =? 80) || (port =? 443))) && ((Machine::egressV6 named port h0 h1) =? 0))", eg6)

# Closed statements, decided by evaluation: the allowing paths exist.
GROUND = [("egressPublicNamedAllowed", "((Machine::egressV4 1 443 1 1 1 1) = 0)"),
          ("egressGlobal6Allowed", "((Machine::egressV6 1 443 9729 18528) = 0)"),
          ("nativeWhenAllHold", "((Machine::engineFor 1 1 1) = 1)"),
          ("runWhenAwake", "((Machine::callAnswer 0 2 2) = 0)")]

# The axioms Lean's kernel observed in each proof (LexLean holds every theorem to its exact list).
CHOICE = "Classical.choice, Quot.sound, propext"
AX = {k: CHOICE for k in ("nativeNeedsAll otherWindowRefused grantAgreesWithAnswer egressNeedsName egressNeverPrivate "
                          "egressRefusesLoopback egressRefusesTen egressRefusesOneSevenTwo egressRefusesOneNineTwo "
                          "egressRefusesLinkLocal egressRefusesSharedCgnat egressRefusesThisNetwork egress6NeedsName "
                          "egress6GlobalOnly").split()}
for k, _ in GROUND:
    AX[k] = ""

out = ["\\begin{lexlean}{MachineProofs}", "\\useglossary{lexlean.std.nat@1.2.0}", "\\useglossary{machine.titles@1.0.0}",
       "\\importmodule{Machine}", "\\title{Native machine proofs}", "\\begin{semanticmodule}"]
for name, params, body, defs in T:
    b = "breaks" + name[0].upper() + name[1:]
    out.append(f"definition{{\n  name: {b},\n  parameters: [{params}],\n  result: Bool,\n  body: {body}\n}}\n")
    ds = sorted(set(defs + [b]))
    dl = ",\n      ".join(ds)
    args = " ".join(p.split(" : ")[0] for p in params.split(", "))
    out.append(f"theorem{{\n  name: {name},\n  parameters: [{params}],\n  statement: (({b} {args}) = false),\n  proof: linear_arithmetic{{\n    definitions: [\n      {dl}\n    ]\n  }},\n  axioms: [{AX.get(name, 'Quot.sound, propext')}]\n}}\n")
for name, st in GROUND:
    out.append(f"theorem{{\n  name: {name},\n  parameters: [],\n  statement: {st},\n  proof: decide{{}},\n  axioms: [{AX.get(name, 'Quot.sound, propext')}]\n}}\n")
out += ["\\end{semanticmodule}", "\\end{lexlean}", ""]
open(sys.argv[1], "w", newline="\n").write("\n".join(out))
print(len(T) + len(GROUND), "theorems")
