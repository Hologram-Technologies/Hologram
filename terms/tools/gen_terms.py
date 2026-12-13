#!/usr/bin/env python3
"""Writes terms/app/src/{Terms,TermsProofs,App}.lex.tex: "Your terms" on holohub.io as one LexLean kernel.

A writing aid, not a second source: the .lex.tex it writes is the model, and prism-code checks, proves and builds
that. LexLean takes text only as hex bytes, so the plain-language sentences are kept here as words and written out as
hex. The acceptance vectors' responses are this script's prediction; `prism-code build` replays each against the
model and refuses the build on any difference, so a wrong prediction fails loudly and never decides anything.

Modelled on IEEE 7012-2025 (machine-readable personal privacy terms) as MyTerms presents it: the person is the first
party and proffers terms; an app or provider is the second party and agrees to them; both keep the same signed record.
The standard's and MyTerms' texts are not reproduced (no licence was found); the choices below are holohub's own words.

Run from the repository root: python terms/tools/gen_terms.py
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1] / "app" / "src"
HEAD = "\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n\\useglossary{prism.arch@1.0.0}\n"


def hx(s):
    b = s.encode("utf-8") if isinstance(s, str) else s
    return "0x" + b.hex()


def chain(pairs, default):
    out = default
    for cond, val in reversed(pairs):
        out = f"(if {cond} then {val} else {out})"
    return out


def cat(*parts):
    parts = [p for p in parts if p != "0x"]
    if not parts:
        return "0x"
    out = parts[-1]
    for p in reversed(parts[:-1]):
        out = f"(prim append {p} {out} : Bytes)"
    return out


def fold(op, items):
    out = items[0]
    for x in items[1:]:
        out = f"({out} {op} {x})"
    return out


# ------------------------------------------------------------------ the rules: Terms
# Who is about to act for the person.
KINDS = ["Pay", "Store", "Infer", "QRead", "QAct"]
# How a party came to agree: not at all; holohub matched the party's published policy to the terms (and signed that
# match); the party itself signed the person's terms.
BASES = ["None", "Published", "Signed"]
ANSWERS = ["Go", "Withdrawn", "Unsigned", "NoAgreement", "Unchecked", "Older", "Other", "NotAccepted",
           "Trains", "Keeps", "Logs", "Shares", "Tracks", "NoCopy", "Invalid", "Unstated"]
# The check's facts, in the order a request lists them. Practices are what the agreement says the party does;
# allow* are the person's own choices in their current signed terms.
FIELDS = ["kind", "withdrawn", "termsSigned", "version", "current", "basis", "valid", "agreedVersion", "agreed",
          "keeps", "logs", "trains", "shares", "tracks", "copy",
          "allowKeep", "allowLog", "allowTrain", "allowShare", "allowTrack", "wantCopy", "acceptPublished", "allowUnstated", "saved"]
REQUEST = FIELDS
FLAGS = ["withdrawn", "termsSigned", "valid", "keeps", "logs", "trains", "shares", "tracks", "copy",
         "allowKeep", "allowLog", "allowTrain", "allowShare", "allowTrack", "wantCopy", "acceptPublished", "allowUnstated", "saved"]

# The owner's word (2026-12-12, relayed by the Inference router): "Use default terms". A person who has never saved
# terms (saved 0) is judged on these defaults, held here in the model, whatever the request lists for the allow* facts.
# saved in the request: 0 never saved (the defaults apply); 1 saved (termsSigned says whether it is confirmed); 2 saved
# but not confirmable yet by this verifier (agreed with the Inference router, 2026-12-13): such a record may only
# tighten, each choice the stricter of it and the default. The App reads 2 as saved, held to those choices; the judge
# itself only ever sees 0 or 1. Each choice is the stricter of the record and the default; for wantCopy, 1 is the stricter value.
STRICT_HIGH = {"wantCopy"}
DEFAULT_ALLOW = {"allowKeep": 0, "allowLog": 0, "allowTrain": 0, "allowShare": 0, "allowTrack": 0, "wantCopy": 1, "acceptPublished": 1, "allowUnstated": 1}

consts = []
CONSTS_SRC = ""
for group, names in (("tKind", KINDS), ("tBasis", BASES), ("tAnswer", ANSWERS)):
    for i, n in enumerate(names):
        consts.append(f"{group}{n}")
        CONSTS_SRC += f"definition{{name: {group}{n}, parameters: [], result: Nat, body: {i}}}\n\n"

f = lambda name: f"(project r {name})"
STRUCT = "structure{\n  name: Check,\n  type_parameters: [],\n  parameters: [],\n  fields: [\n" + ",\n".join(
    f"    {{name: {n}, type: Nat}}" for n in FIELDS) + "\n  ]\n}\n\n"

IN_RANGE = fold("&&", [f"({f('kind')} <? 5)", f"({f('basis')} <? 3)"] + [f"({f(x)} <? 2)" for x in FLAGS])
# The person's choice as it applies: their saved terms, or the defaults when none were ever saved.
# The judge reads the person's choices as given. When no terms were ever saved, the App puts the defaults in their
# place as it reads the request (tCheckOf), so the request's own allow* numbers never count then.
def g(name, proj=None):
    return (proj or f)(name)
# A practice the terms forbid: the party does it and the person did not allow it.
def forbids(practice, allow):
    return f"(({f(practice)} =? 1) && ({g(allow)} =? 0))"
SAME = f"({f('agreed')} =? {f('current')})"
JUDGE_IN = chain([
    (f"({f('withdrawn')} =? 1)", "(tAnswerWithdrawn)"),
    (f"(({f('saved')} =? 1) && ({f('termsSigned')} =? 0))", "(tAnswerUnsigned)"),
    # The owner's word (2026-12-12, relayed by the Inference router): a provider that states no terms is "allowed and
    # labelled until they state terms". Here that is the person's own choice, on by default, and the answer is its own
    # (Unstated), never Go, so such a provider is never shown as having agreed.
    (f"({f('basis')} =? (tBasisNone))", f"(if ({g('allowUnstated')} =? 1) then (tAnswerUnstated) else (tAnswerNoAgreement))"),
    (f"({f('valid')} =? 0)", "(tAnswerUnchecked)"),
    (f"({f('agreedVersion')} <? {f('version')})", "(tAnswerOlder)"),
    (f"(({f('agreed')} <? {f('current')}) || ({f('current')} <? {f('agreed')}))", "(tAnswerOther)"),
    (f"(({f('basis')} =? (tBasisPublished)) && ({g('acceptPublished')} =? 0))", "(tAnswerNotAccepted)"),
    (forbids("trains", "allowTrain"), "(tAnswerTrains)"),
    (forbids("keeps", "allowKeep"), "(tAnswerKeeps)"),
    (forbids("logs", "allowLog"), "(tAnswerLogs)"),
    (forbids("shares", "allowShare"), "(tAnswerShares)"),
    (forbids("tracks", "allowTrack"), "(tAnswerTracks)"),
    (f"(({g('wantCopy')} =? 1) && ({f('copy')} =? 0))", "(tAnswerNoCopy)"),
], "(tAnswerGo)")

TERMS = ("\\begin{lexlean}{Terms}\n" + HEAD + "\\title{Text application model}\n\\begin{semanticmodule}\n" + CONSTS_SRC + STRUCT +
         f"definition{{\n  name: tInRange,\n  parameters: [r : Check],\n  result: Bool,\n  body: {IN_RANGE}\n}}\n\n"
         f"definition{{\n  name: tJudgeIn,\n  parameters: [r : Check],\n  result: Nat,\n  body: {JUDGE_IN}\n}}\n\n"
         "definition{\n  name: tJudge,\n  parameters: [r : Check],\n  result: Nat,\n  body: (if (tInRange r) then (tJudgeIn r) else (tAnswerInvalid))\n}\n"
         "\\end{semanticmodule}\n\\end{lexlean}\n")

# ------------------------------------------------------------------ the guarantees: TermsProofs
J = "(Terms::tJudge r)"
GOES = f"(({J} =? 0) || ({J} =? 15))"  # acts: agreed (0) or allowed with no stated terms (15)
fp = lambda name: f"(project r {name})"
gp = lambda name: g(name, fp)
def forb(p, a):
    return f"(({fp(p)} =? 1) && ({gp(a)} =? 0))"
BREAKS = {
    # T1..T8: each says a bad case never goes. The ninth says the good case always goes, so the check never
    # refuses a party that agreed to exactly the person's terms and does nothing they forbid.
    "nothing_acts_without_an_agreement_unless_the_person_allows_unstated_terms": [f"({fp('basis')} =? 0)", f"({gp('allowUnstated')} =? 0)", GOES],
    "a_party_with_no_stated_terms_is_never_shown_as_agreed": [f"({fp('basis')} =? 0)", f"({J} =? 0)"],
    "nothing_acts_on_an_agreement_that_does_not_check": [f"(0 <? {fp('basis')})", f"({fp('valid')} =? 0)", GOES],
    "an_agreement_covers_only_the_terms_it_names": [f"(0 <? {fp('basis')})", f"(({fp('agreed')} <? {fp('current')}) || ({fp('current')} <? {fp('agreed')}))", GOES],
    "an_agreement_to_an_older_version_never_covers_a_newer_one": [f"(0 <? {fp('basis')})", f"({fp('agreedVersion')} <? {fp('version')})", GOES],
    "withdrawn_terms_stop_every_action": [f"({fp('withdrawn')} =? 1)", GOES],
    "nothing_acts_on_terms_the_person_did_not_sign": [f"({fp('saved')} =? 1)", f"({fp('termsSigned')} =? 0)", GOES],
    "under_the_default_terms_nothing_is_trained_kept_logged_shared_or_tracked": [f"(0 <? {fp('basis')})",
        fold("&&", [f"({fp(x)} =? {v})" for x, v in DEFAULT_ALLOW.items() if x not in ("wantCopy", "acceptPublished", "allowUnstated")]),
        fold("||", [f"({fp(x)} =? 1)" for x in ("trains", "keeps", "logs", "shares", "tracks")]), GOES],
    "a_party_never_does_what_the_terms_forbid": [f"(0 <? {fp('basis')})",
        fold("||", [forb("trains", "allowTrain"), forb("keeps", "allowKeep"), forb("logs", "allowLog"),
                    forb("shares", "allowShare"), forb("tracks", "allowTrack"), f"(({gp('wantCopy')} =? 1) && ({fp('copy')} =? 0))"]),
        GOES],
    "a_published_policy_counts_only_if_the_person_accepts_it": [f"(({fp('basis')} =? 1) && ({gp('acceptPublished')} =? 0))", GOES],
}
LIVE = fold("&&", [f"({fp('saved')} =? 1)", f"({fp('withdrawn')} =? 0)", f"({fp('termsSigned')} =? 1)", f"(0 <? {fp('basis')})", f"({fp('valid')} =? 1)",
                   f"({fp('agreed')} <=? {fp('current')})", f"({fp('current')} <=? {fp('agreed')})", f"({fp('version')} <=? {fp('agreedVersion')})",
                   f"(({fp('basis')} =? 2) || ({fp('acceptPublished')} =? 1))",
                   f"(({fp('trains')} =? 0) || ({fp('allowTrain')} =? 1))", f"(({fp('keeps')} =? 0) || ({fp('allowKeep')} =? 1))",
                   f"(({fp('logs')} =? 0) || ({fp('allowLog')} =? 1))", f"(({fp('shares')} =? 0) || ({fp('allowShare')} =? 1))",
                   f"(({fp('tracks')} =? 0) || ({fp('allowTrack')} =? 1))", f"(({fp('wantCopy')} =? 0) || ({fp('copy')} =? 1))"])
DEFS = sorted([f"Terms::{c}" for c in consts] + ["Terms::tInRange", "Terms::tJudgeIn", "Terms::tJudge"])
proofs = "\\begin{lexlean}{TermsProofs}\n" + HEAD + "\\importmodule{Terms}\n\\title{Text application model}\n\\begin{semanticmodule}\n"
def theorem(name, body):
    br = "breaks_" + name
    return (f"definition{{\n  name: {br},\n  parameters: [r : Terms::Check],\n  result: Bool,\n  body: {body}\n}}\n\n"
            f"theorem{{\n  name: {name},\n  parameters: [r : Terms::Check],\n  statement: (({br} r) = false),\n"
            f"  proof: linear_arithmetic{{\n    definitions: [\n" + ",\n".join(f"      {d}" for d in DEFS + [br]) +
            "\n    ]\n  },\n  axioms: [Quot.sound, propext]\n}\n\n")
for name, cond in BREAKS.items():
    proofs += theorem(name, fold("&&", ["(Terms::tInRange r)"] + cond))
proofs += theorem("a_check_that_cannot_be_read_never_goes",
                  fold("&&", [fold("||", [f"(5 <=? {fp('kind')})", f"(3 <=? {fp('basis')})"] + [f"(2 <=? {fp(x)})" for x in FLAGS]), GOES]))
proofs += theorem("a_party_that_agreed_to_exactly_these_terms_is_never_refused",
                  fold("&&", ["(Terms::tInRange r)", LIVE, f"(0 <? {J})"]))
def nat_theorem(name, body, defs):
    br = "breaks_" + name
    return (f"definition{{\n  name: {br},\n  parameters: [d : Nat, x : Nat],\n  result: Bool,\n  body: {body}\n}}\n\n"
            f"theorem{{\n  name: {name},\n  parameters: [d : Nat, x : Nat],\n  statement: (({br} d x) = false),\n"
            f"  proof: linear_arithmetic{{\n    definitions: [\n" + ",\n".join(f"      {x}" for x in defs + [br]) +
            "\n    ]\n  },\n  axioms: [Quot.sound, propext]\n}\n\n")
# An unconfirmed record never allows more than the default: the choice used is never above the default where 1
# allows more, and never below it where 1 asks more (wantCopy).
proofs += "\\end{semanticmodule}\n\\end{lexlean}\n"

# ------------------------------------------------------------------ the words: App
# The sentence shown when a party is refused. {name} is the party's name, filled in by the page as plain text.
SAY = {
    0: "{name} agreed to your terms.",
    1: "You withdrew your terms, so nothing acts for you until you set them again.",
    2: "Your saved terms could not be confirmed as yours, so nothing acts for you.",
    3: "{name} has not agreed to your terms.",
    4: "{name}'s agreement to your terms could not be confirmed.",
    5: "{name} agreed to an earlier version of your terms, not the one you have now.",
    6: "{name} agreed to different terms from yours.",
    7: "{name} has only a stated policy that matches your terms, and you asked for providers that agree to them directly.",
    8: "{name} trains AI on what you send it. Your terms say it may not.",
    9: "{name} keeps what you send it after the job is done. Your terms say it may not.",
    10: "{name} keeps a log of what you send it. Your terms say it may not.",
    11: "{name} shares what you send it with others. Your terms say it may not.",
    12: "{name} tracks you beyond this use. Your terms say it may not.",
    13: "{name} does not give you a copy of what it holds about you. Your terms ask that it does.",
    14: "That check could not be read.",
    15: "{name} has not stated any terms. Your terms allow that, so it is marked as such.",
}
# What did not happen, by who was about to act.
NOT_DONE = {0: "Nothing was paid.", 1: "Nothing was stored with it.", 2: "Your words were not sent to it.",
            3: "Q did not read it.", 4: "Q did not do it."}
DONE = {0: "Paying is allowed.", 1: "Storing is allowed.", 2: "Sending your words is allowed.", 3: "Q may read it.", 4: "Q may do it."}

say_body = chain([(f"(answer =? {a})", hx(t)) for a, t in SAY.items() if a != 14], hx(SAY[14]))
next_body = chain([(f"(kind =? {k})", f"(if ((answer =? 0) || (answer =? 15)) then {hx(DONE[k])} else {hx(NOT_DONE[k])})") for k in range(4)],
                  f"(if ((answer =? 0) || (answer =? 15)) then {hx(DONE[4])} else {hx(NOT_DONE[4])})")

# The person's terms as plain-language choices: name, the sentence shown, the record's word, and the default.
CHOICES = [
    ("train", "Train AI on what I send", 0),
    ("keep", "Keep what I send after the job is done", 0),
    ("log", "Keep a log of what I send", 0),
    ("share", "Share what I send with anyone else", 0),
    ("track", "Track me beyond what I asked for", 0),
    ("copy", "Give me a copy of what they hold about me, when I ask", 1),
    ("published", "Accept a provider's stated policy when it matches my terms", 1),
    ("unstated", "Allow providers that have not stated any terms", 1),
]
YN = lambda v: f"(if ({v} =? 1) then {hx('yes')} else {hx('no')})"

APP = "\\begin{lexlean}{App}\n" + HEAD + "\\importmodule{Foundation.View.Text.V1.Model}\n\\importmodule{Foundation.Bytes}\n\\importmodule{Terms}\n\\title{Text application model}\n\\begin{semanticmodule}\n"
APP += """definition{
  name: byteAt,
  parameters: [s : Bytes, i : Nat],
  result: (Option Nat),
  body: (match (prim index s i : (Option UInt8))
    | Option.none => (ctor Option.none [Nat])
    | Option.some b => (ctor Option.some [Nat] (prim to_nat b : Nat))),
  axioms: [Quot.sound, propext]
}

definition{name: requestMost, parameters: [], result: Nat, body: 1024, executable: true}

definition{
  name: lineEnd,
  parameters: [s : Bytes, i : Nat, fuel : Nat],
  result: Nat,
  body: (match fuel
    | Nat.zero => i
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => i
      | Option.some d => (if (d =? 10) then i else (lineEnd s (i + 1) rest)))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: numbersText,
  parameters: [s : Bytes, i : Nat, run : Nat, fuel : Nat],
  result: Bool,
  body: (match fuel
    | Nat.zero => true
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => true
      | Option.some d => (if (d =? 32) then (numbersText s (i + 1) 0 rest) else ((((48 <=? d) && (d <=? 57)) && (run <? 16)) && (numbersText s (i + 1) (run + 1) rest))))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: parseNums,
  parameters: [s : Bytes, i : Nat, acc : Nat, inNumber : Bool, fuel : Nat],
  result: (List Nat),
  body: (match fuel
    | Nat.zero => (if inNumber then (cons acc (nil Nat)) else (nil Nat))
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => (if inNumber then (cons acc (nil Nat)) else (nil Nat))
      | Option.some d => (if (d =? 32) then (if inNumber then (cons acc (parseNums s (i + 1) 0 false rest)) else (parseNums s (i + 1) 0 false rest)) else (parseNums s (i + 1) ((prim multiply acc 10 : Nat) + (prim subtract d 48 : Nat)) true rest)))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: nthN,
  parameters: [ns : (List Nat), i : Nat],
  result: Nat,
  body: (match ns | List.nil => 0 | List.cons h r => (match i | Nat.zero => h | Nat.succ j => (nthN r j))),
  recursive_argument: ns,
  executable: true
}

definition{
  name: countN,
  parameters: [ns : (List Nat)],
  result: Nat,
  body: (match ns | List.nil => 0 | List.cons h r => (1 + (countN r))),
  recursive_argument: ns,
  executable: true
}

definition{
  name: digitByte,
  parameters: [d : Nat],
  result: Bytes,
  body: (if (d =? 0) then 0x30 else (if (d =? 1) then 0x31 else (if (d =? 2) then 0x32 else (if (d =? 3) then 0x33 else (if (d =? 4) then 0x34 else (if (d =? 5) then 0x35 else (if (d =? 6) then 0x36 else (if (d =? 7) then 0x37 else (if (d =? 8) then 0x38 else 0x39)))))))))
}

definition{
  name: digitsOf,
  parameters: [n : Nat, fuel : Nat],
  result: Bytes,
  body: (match fuel
    | Nat.zero => 0x
    | Nat.succ rest => (if (n <? 10) then (digitByte n) else (prim append (digitsOf (prim quotient n 10 0 : Nat) rest) (digitByte (prim remainder n 10 0 : Nat)) : Bytes))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: num,
  parameters: [n : Nat],
  result: Bytes,
  body: (digitsOf n 20)
}

definition{
  name: wordByte,
  parameters: [c : Nat],
  result: Bool,
  body: ((((97 <=? c) && (c <=? 122)) || ((48 <=? c) && (c <=? 57))) || (((c =? 45) || (c =? 46)) || ((c =? 58) || (c =? 32))))
}

definition{
  name: wordOk,
  parameters: [s : Bytes, i : Nat, fuel : Nat],
  result: Bool,
  body: (match fuel
    | Nat.zero => true
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => true
      | Option.some c => ((wordByte c) && (wordOk s (i + 1) rest)))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

"""
WORD_TABLE = chain([(f"(b =? {ord(k)})", hx(k)) for k in "abcdefghijklmnopqrstuvwxyz0123456789-.: "], "0x")
APP += f"definition{{\n  name: wordByteOf,\n  parameters: [b : Nat],\n  result: Bytes,\n  body: {WORD_TABLE}\n}}\n\n"
APP += """definition{
  name: copyRun,
  parameters: [s : Bytes, i : Nat, fuel : Nat],
  result: Bytes,
  body: (match fuel
    | Nat.zero => 0x
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => 0x
      | Option.some c => (prim append (wordByteOf c) (copyRun s (i + 1) rest) : Bytes))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

"""
APP += f"definition{{\n  name: tSay,\n  parameters: [answer : Nat],\n  result: Bytes,\n  body: {say_body}\n}}\n\n"
APP += f"definition{{\n  name: tNext,\n  parameters: [answer : Nat, kind : Nat],\n  result: Bytes,\n  body: {next_body}\n}}\n\n"
SAVED_AT = FIELDS.index("saved") + 1
TIGHTEN_AT = SAVED_AT
def check_field(i, n):
    raw = f"(nthN ns {i + 1})"
    never = f"((nthN ns {SAVED_AT}) =? 0)"
    tighten = f"((nthN ns {TIGHTEN_AT}) =? 2)"
    # saved 2: the record counts as the person's (termsSigned), but only as the stricter of it and the defaults.
    if n == "termsSigned": return f"(if {tighten} then 1 else {raw})"
    if n == "saved": return f"(if {tighten} then 1 else {raw})"
    if n not in DEFAULT_ALLOW: return raw
    # A default of 0 (or wantCopy's 1) is already the strictest value: it holds when never saved or tighten-only.
    # A default of 1 that allows more yields to the record when tighten-only (the record can only be stricter or equal).
    if DEFAULT_ALLOW[n] == 0 or n in STRICT_HIGH: return f"(if ({never} || {tighten}) then {DEFAULT_ALLOW[n]} else {raw})"
    return f"(if {never} then {DEFAULT_ALLOW[n]} else {raw})"
CHECK_FIELDS = ", ".join(f"{n} := {check_field(i, n)}" for i, n in enumerate(FIELDS))
APP += f"definition{{\n  name: tCheckOf,\n  parameters: [ns : (List Nat)],\n  result: Terms::Check,\n  body: (record Terms::Check {{{CHECK_FIELDS}}})\n}}\n\n"
APP += ("definition{\n  name: tAnswer,\n  parameters: [ns : (List Nat)],\n  result: Bytes,\n  body: "
        + cat("(num (Terms::tJudge (tCheckOf ns)))", "0x0a", "(tSay (Terms::tJudge (tCheckOf ns)))", "0x20",
              "(tNext (Terms::tJudge (tCheckOf ns)) (nthN ns 1))") + "\n}\n\n")

# Mode 2: the person's terms record. "2 version train keep log share track copy published at" -> canonical text.
TERMS_REC = cat(hx("hologram.terms/1\nversion "), "(num (nthN ns 1))",
                *[cat(hx(f"\n{name} "), YN(f"(nthN ns {i + 2})")) for i, (name, _, _) in enumerate(CHOICES)],
                hx("\nat "), "(num (nthN ns 10))", "0x0a")
APP += f"definition{{\n  name: tTermsRecord,\n  parameters: [ns : (List Nat)],\n  result: Bytes,\n  body: {TERMS_REC}\n}}\n\n"
# Mode 3: withdrawing. "3 version at" -> canonical text.
WD_REC = cat(hx("hologram.terms-withdrawn/1\nversion "), "(num (nthN ns 1))", hx("\nat "), "(num (nthN ns 2))", "0x0a")
APP += f"definition{{\n  name: tWithdrawRecord,\n  parameters: [ns : (List Nat)],\n  result: Bytes,\n  body: {WD_REC}\n}}\n\n"
# Mode 4: an agreement. "4 basis version train keep log share track copy at\n<terms record id> <party>" -> canonical text.
PRACTICES = ["train", "keep", "log", "share", "track", "copy"]
AG_REC = cat(hx("hologram.terms-agreement/1\nterms and party "), "words", hx("\nbasis "),
             f"(if ((nthN ns 1) =? 2) then {hx('signed')} else {hx('published')})", hx("\nversion "), "(num (nthN ns 2))",
             *[cat(hx(f"\n{p} "), YN(f"(nthN ns {i + 3})")) for i, p in enumerate(PRACTICES)],
             hx("\nat "), "(num (nthN ns 9))", "0x0a")
APP += f"definition{{\n  name: tAgreementRecord,\n  parameters: [ns : (List Nat), words : Bytes],\n  result: Bytes,\n  body: {AG_REC}\n}}\n\n"
# Mode 5: every English sentence of Your terms, one "key text" per line, for the screen and for translation.
# Slots ({name}, {version}) are filled by the page as plain text, after translation.
VIEW = [
    ("title", "Your terms"),
    ("sub", "What every app and provider must agree to before it acts for you"),
    ("intro", "Apps and providers on holohub act for you only after they agree to these terms. Change them any time: the next request follows the new terms."),
    ("group", "What they may do with what you send"),
] + [(f"choice.{n}", t) for n, t, _ in CHOICES] + [
    ("hint.train", "Whether your prompts, files and replies may become training data."),
    ("hint.keep", "Whether they may hold on to what you send once your request is done."),
    ("hint.log", "Whether they may keep any record of what you sent, even briefly."),
    ("hint.share", "Whether they may pass what you send to anyone else."),
    ("hint.track", "Whether they may build a profile of you across sites or apps."),
    ("hint.copy", "When on, they must give you what they hold about you if you ask."),
    ("hint.unstated", "Some providers have not said what they do with your data. When on, they can still be used, and are marked so you can tell."),
    ("hint.published", "Most providers have not agreed to terms like these yet. Turn this off to allow only providers that agree to your terms directly."),
    ("yes", "Yes"),
    ("no", "No"),
    ("defaults", "Your default terms apply until you save: nothing is kept, logged, trained on, shared or tracked, and you can ask for a copy."),
    ("save", "Save"),
    ("saved", "Saved. Version {version}, confirmed by you on this device."),
    ("unsaved", "You have changes that are not saved yet."),
    ("withdraw", "Withdraw my terms"),
    ("withdrawn", "You withdrew your terms. Nothing acts for you until you set them again."),
    ("restore", "Set my terms again"),
    ("agreed", "Who agreed"),
    ("agreed.sub", "Every app and provider that can act for you, and whether it may right now"),
    ("col.party", "App or provider"),
    ("col.how", "How it agreed"),
    ("col.when", "When"),
    ("col.now", "Right now"),
    ("how.signed", "Agreed directly"),
    ("how.published", "By its stated policy"),
    ("how.none", "No terms stated"),
    ("now.ok", "Can act for you"),
    ("now.no", "Can't act for you"),
    ("now.unstated", "Allowed, no terms stated"),
    ("more", "More about this"),
    ("ask", "Ask it to agree"),
    ("empty", "No app or provider has asked to act for you yet."),
    ("source", "Checked on this device before every request. You and each provider keep the same record of what was agreed."),
]
VIEW += [(f"say.{a}", t) for a, t in SAY.items()] + [(f"done.{k}", t) for k, t in DONE.items()] + [(f"notdone.{k}", t) for k, t in NOT_DONE.items()]
VIEW_TEXT = "".join(f"{k} {t}\n" for k, t in VIEW)
APP += f"definition{{name: tView, parameters: [], result: Bytes, body: {hx(VIEW_TEXT)}, executable: true}}\n\n"
APP += f"definition{{name: refusal, parameters: [], result: Bytes, body: {hx('refused: a request to Your terms is a line of numbers, then for an agreement a new line with its words')}, executable: true}}\n\n"

ALL_FLAGS = lambda lo, hi: fold("&&", [f"((nthN ns {i}) <? 2)" for i in range(lo, hi + 1)])
APP += ("definition{\n  name: tWord,\n  parameters: [s : Bytes, ns : (List Nat), start : Nat, len : Nat],\n  result: Bytes,\n  body: "
        + chain([
            (f"((((nthN ns 0) =? 1) && ((countN ns) =? {len(REQUEST) + 1})) && ((nthN ns {SAVED_AT}) <? 3))", "(tAnswer ns)"),
            (f"((((nthN ns 0) =? 2) && ((countN ns) =? 11)) && {ALL_FLAGS(2, 9)})", "(tTermsRecord ns)"),
            ("(((nthN ns 0) =? 3) && ((countN ns) =? 3))", "(tWithdrawRecord ns)"),
            ("(((nthN ns 0) =? 5) && ((countN ns) =? 1))", "(tView)"),
            (f"(((((nthN ns 0) =? 4) && ((countN ns) =? 10)) && (((nthN ns 1) =? 1) || ((nthN ns 1) =? 2))) && ({ALL_FLAGS(3, 8)} && ((start <? len) && (((prim subtract len start : Nat) <=? 160) && (wordOk s start len)))))",
             "(tAgreementRecord ns (copyRun s start len))"),
        ], "(refusal)")
        + ",\n  axioms: [Quot.sound, propext]\n}\n\n")
APP += """definition{
  name: dispatch,
  parameters: [request : Bytes],
  result: Bytes,
  body: (if (((Foundation.Bytes::byteLength request) <=? (requestMost)) && (numbersText request 0 0 (lineEnd request 0 (Foundation.Bytes::byteLength request)))) then (tWord request (parseNums request 0 0 false (lineEnd request 0 (Foundation.Bytes::byteLength request))) ((lineEnd request 0 (Foundation.Bytes::byteLength request)) + 1) (Foundation.Bytes::byteLength request)) else (refusal)),
  axioms: [Quot.sound, propext]
}

"""
REFUSAL = "refused: a request to Your terms is a line of numbers, then for an agreement a new line with its words"


# ------------------------------------------------------------------ acceptance vectors: predicted here, decided by the model
def predict(v):
    d = dict(zip(REQUEST, v))
    d["tightenOnly"] = 1 if d["saved"] == 2 else 0
    if d["saved"] == 2: d["saved"], d["termsSigned"] = 1, 1
    if d.get("saved") == 0: d.update(DEFAULT_ALLOW)  # as the App reads the request
    elif d.get("tightenOnly") == 1:
        for k, dv in DEFAULT_ALLOW.items(): d[k] = max(dv, d[k]) if k in STRICT_HIGH else min(dv, d[k])
    if d["kind"] >= 5 or d["basis"] >= 3 or any(d[x] >= 2 for x in FLAGS): return 14
    if d["withdrawn"]: return 1
    if d["saved"] and not d["termsSigned"]: return 2
    if d["basis"] == 0: return 15 if d["allowUnstated"] else 3
    if not d["valid"]: return 4
    if d["agreedVersion"] < d["version"]: return 5
    if d["agreed"] != d["current"]: return 6
    if d["basis"] == 1 and not d["acceptPublished"]: return 7
    for code, p, a in ((8, "trains", "allowTrain"), (9, "keeps", "allowKeep"), (10, "logs", "allowLog"), (11, "shares", "allowShare"), (12, "tracks", "allowTrack")):
        if d[p] and not d[a]: return code
    if d["wantCopy"] and not d["copy"]: return 13
    return 0


def answer(v):
    a = predict(v)
    kind = v[0]
    nxt = (DONE if a in (0, 15) else NOT_DONE)[min(kind, 4)]
    return f"{a}\n{SAY[a]} {nxt}"


#            kind wd sg ver cur bas val av agreed | keeps logs trains shares tracks copy | aK aL aT aS aTr wC aP
CUR = 734001122334455
GOOD = [2, 0, 1, 3, CUR, 2, 1, 3, CUR, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1]
# Never saved: no terms version, no κ, and the allow* facts the request lists are ignored for the defaults.
NEVER = dict(saved=0, termsSigned=0, version=0, current=0, agreedVersion=0, agreed=0, allowTrain=1, allowKeep=1, allowLog=1, allowShare=1, allowTrack=1, wantCopy=0, acceptPublished=0, allowUnstated=0)
def vary(**kw):
    v = list(GOOD)
    for k, x in kw.items():
        v[REQUEST.index(k)] = x
    return v
CHECKS = [GOOD, vary(kind=0), vary(kind=1), vary(kind=3), vary(kind=4),
          vary(withdrawn=1), vary(termsSigned=0), vary(basis=0), vary(basis=0, allowUnstated=0), vary(basis=0, withdrawn=1), vary(valid=0), vary(agreedVersion=2, agreed=CUR - 1),
          vary(agreed=CUR - 1), vary(basis=1, acceptPublished=0), vary(basis=1), vary(trains=1), vary(trains=1, allowTrain=1),
          vary(keeps=1), vary(logs=1), vary(shares=1), vary(tracks=1), vary(copy=0), vary(copy=0, wantCopy=0),
          vary(keeps=1, allowKeep=1, logs=1, allowLog=1), vary(valid=2), vary(kind=5),
          vary(**NEVER, basis=0), vary(**NEVER, basis=1), vary(**NEVER, basis=1, trains=1), vary(**NEVER, basis=1, copy=0),
          vary(**NEVER, basis=1, withdrawn=1), vary(**{**NEVER, "basis": 2, "agreed": CUR}), vary(saved=2),
          # saved 2: an unconfirmed record, loose where it tries to loosen and strict where it tightens
          vary(termsSigned=0, saved=2), vary(termsSigned=0, saved=2, logs=1, allowLog=1),
          vary(termsSigned=0, saved=2, basis=0, allowUnstated=0), vary(termsSigned=0, saved=2, basis=1, acceptPublished=0),
          vary(termsSigned=0, saved=2, copy=0, wantCopy=0), vary(termsSigned=0, saved=2, withdrawn=1), vary(saved=3)]
vectors = [("1 " + " ".join(map(str, v)), answer(v) if v[FIELDS.index("saved")] < 3 else REFUSAL) for v in CHECKS]
vectors.append(("2 3 0 0 0 0 0 1 1 1 1765540800", "hologram.terms/1\nversion 3\ntrain no\nkeep no\nlog no\nshare no\ntrack no\ncopy yes\npublished yes\nunstated yes\nat 1765540800\n"))
vectors.append(("2 4 1 0 0 0 0 1 0 0 1765540900", "hologram.terms/1\nversion 4\ntrain yes\nkeep no\nlog no\nshare no\ntrack no\ncopy yes\npublished no\nunstated no\nat 1765540900\n"))
vectors.append(("2 4 2 0 0 0 0 1 0 0 1765540900", REFUSAL))
vectors.append(("3 4 1765541000", "hologram.terms-withdrawn/1\nversion 4\nat 1765541000\n"))
vectors.append(("4 2 3 0 0 0 0 0 1 1765540860\nbafkr4ibterms feather.example", "hologram.terms-agreement/1\nterms and party bafkr4ibterms feather.example\nbasis signed\nversion 3\ntrain no\nkeep no\nlog no\nshare no\ntrack no\ncopy yes\nat 1765540860\n"))
vectors.append(("4 1 3 1 1 1 0 0 0 1765540860\nbafkr4ibterms bulk.example", "hologram.terms-agreement/1\nterms and party bafkr4ibterms bulk.example\nbasis published\nversion 3\ntrain yes\nkeep yes\nlog yes\nshare no\ntrack no\ncopy no\nat 1765540860\n"))
vectors.append(("4 2 3 0 0 0 0 0 1 1765540860\n<script>", REFUSAL))
vectors.append(("4 0 3 0 0 0 0 0 1 1765540860\nbafkr4ibterms x", REFUSAL))
vectors.append(("5", VIEW_TEXT))
vectors.append(("1 2 0 1", REFUSAL))
vectors.append(("x", REFUSAL))
vectors.append(("1 " + "9" * 17, REFUSAL))

vec_src = "(nil Foundation.View.Text.V1.Model::AcceptanceVector)"
for req, resp in reversed(vectors):
    vec_src = f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := {hx(req)}, response := {hx(resp)}}}) {vec_src})"
APP += ("definition{\n  name: application,\n  parameters: [],\n  result: Foundation.View.Text.V1.Model::TextApplication,\n  body: (record Foundation.View.Text.V1.Model::TextApplication "
        "{profile := \"prismpm/text-application/1\", name := \"holohub-terms\", cargoName := \"prism-holohub-terms\", cargoVersion := \"0.1.0\", "
        "cargoDescription := \"Your terms on holohub.io: the terms each person sets, the agreements apps and providers make to them, and the check before anything acts for the person.\", "
        "cargoRepository := \"\", cargoHomepage := \"\", libraryRoots := (cons \"PrismHolohubTerms.App.dispatch\" (nil String)), "
        f"acceptanceVectors := {vec_src}, entryRoot := \"PrismHolohubTerms.App.dispatch\", coreContract := \"hologram:guest/core-wasm@1\", "
        "requestMaximum := (4096 : UInt32), responseMaximum := (4096 : UInt32), guestAllocationMaximum := (4096 : UInt32), capabilitiesEmpty := true, fatArchive := true, "
        "primaryLayer := (0 : UInt8), viewLayer := (1 : UInt8), view := (record Foundation.View.Text.V1.Model::TextView {title := \"holohub-terms\", heading := \"Your terms\", "
        "inputLabel := \"Request\", submitLabel := \"Send\", outputLabel := \"Response\", inputError := \"Invalid request\", responseError := \"Invalid response\"})})\n}\n")
APP += "\\end{semanticmodule}\n\\end{lexlean}\n"


# ------------------------------------------------------------------ the hub: Terms.Rules, Terms.Proofs, Terms.Route
# The same rules and proofs inside the one hub LexLean project (hub/app), kept by Payments. Route passes every request
# whose first byte is "t" (116) to Terms.Route::dispatch. Byte 1 is the mode.
#   mode 1, the check: exactly 42 bytes, big-endian, in FIELDS order; version and agreedVersion are 4 bytes, current
#     and agreed (the 48-bit terms tags) 6 bytes, every other fact 1 byte. The answer is the code as one byte, then
#     the sentence and what did or did not happen, as UTF-8.
#   modes 2 to 5: the text line the standalone app reads, without its leading mode number: "t", the mode byte, then
#     numbers separated by spaces and, for an agreement, a new line with its words. The answer is the record as UTF-8;
#     mode 5 (just "t" and 5) answers every sentence of the screen.
#   Anything else is refused as HUB_MALFORMED.
HUB_MALFORMED = "terms: malformed"
WIDTH = {"version": 4, "current": 6, "agreedVersion": 4, "agreed": 6}
HUB_SIZE = 2 + sum(WIDTH.get(n, 1) for n in FIELDS)
assert HUB_SIZE == 42, HUB_SIZE
ID_OF = {}  # theorem -> hub ID, from the TERMS-0n rows in terms/model/ids.toml
for i, names in enumerate([
        ["nothing_acts_without_an_agreement_unless_the_person_allows_unstated_terms", "nothing_acts_on_an_agreement_that_does_not_check",
         "a_party_with_no_stated_terms_is_never_shown_as_agreed"],
        ["an_agreement_covers_only_the_terms_it_names", "an_agreement_to_an_older_version_never_covers_a_newer_one"],
        ["withdrawn_terms_stop_every_action", "nothing_acts_on_terms_the_person_did_not_sign", "under_the_default_terms_nothing_is_trained_kept_logged_shared_or_tracked"],
        ["a_party_never_does_what_the_terms_forbid", "a_published_policy_counts_only_if_the_person_accepts_it"],
        ["a_party_that_agreed_to_exactly_these_terms_is_never_refused"],
        ["a_check_that_cannot_be_read_never_goes"]], 1):
    for n in names:
        ID_OF[n] = f"TRM_0{i}_{n}"

HUB_RULES = TERMS.replace("\\begin{lexlean}{Terms}", "\\begin{lexlean}{Terms.Rules}")
HUB_PROOFS = proofs.replace("\\begin{lexlean}{TermsProofs}", "\\begin{lexlean}{Terms.Proofs}").replace("\\importmodule{Terms}", "\\importmodule{Terms.Rules}").replace("Terms::", "Terms.Rules::")
for n, hub_n in sorted(ID_OF.items(), key=lambda kv: -len(kv[0])):
    HUB_PROOFS = HUB_PROOFS.replace(f"name: {n},", f"name: {hub_n},").replace(f"breaks_{n}", f"breaks_{hub_n}")
assert all(f"name: {v}," in HUB_PROOFS for v in ID_OF.values())

# Route: the standalone App's readers and words, then the byte check and the dispatch.
core = APP[APP.index("\\begin{semanticmodule}\n") + len("\\begin{semanticmodule}\n"):APP.index("definition{name: refusal,")]
core = core.replace("Terms::", "Terms.Rules::")
ROUTE = ("\\begin{lexlean}{Terms.Route}\n" + HEAD + "\\importmodule{Foundation.View.Text.V1.Model}\n\\importmodule{Foundation.Bytes}\n\\importmodule{Terms.Rules}\n"
         "\\title{Text application model}\n\\begin{semanticmodule}\n" + core)
ROUTE += """definition{
  name: byteN,
  parameters: [s : Bytes, i : Nat],
  result: Nat,
  body: (match (byteAt s i) | Option.none => 0 | Option.some b => b),
  axioms: [Quot.sound, propext]
}

"""
def be(at, width):
    out = f"(byteN s {at})"
    for k in range(1, width):
        out = f"((prim multiply {out} 256 : Nat) + (byteN s {at + k}))"
    return out
at, items = 2, []
for n in FIELDS:
    items.append(be(at, WIDTH.get(n, 1)))
    at += WIDTH.get(n, 1)
BIN = "(nil Nat)"
for x in reversed(["1"] + items):
    BIN = f"(cons {x} {BIN})"
ROUTE += f"definition{{\n  name: tBin,\n  parameters: [s : Bytes],\n  result: (List Nat),\n  body: {BIN},\n  axioms: [Quot.sound, propext]\n}}\n\n"
CODE_BYTE = chain([(f"(n =? {a})", hx(bytes([a]))) for a in range(len(ANSWERS) - 1)], hx(bytes([len(ANSWERS) - 1])))
ROUTE += f"definition{{\n  name: codeByte,\n  parameters: [n : Nat],\n  result: Bytes,\n  body: {CODE_BYTE}\n}}\n\n"
ROUTE += ("definition{\n  name: tBinAnswer,\n  parameters: [ns : (List Nat)],\n  result: Bytes,\n  body: "
          + cat("(codeByte (Terms.Rules::tJudge (tCheckOf ns)))", "(tSay (Terms.Rules::tJudge (tCheckOf ns)))", "0x20",
                "(tNext (Terms.Rules::tJudge (tCheckOf ns)) (nthN ns 1))") + "\n}\n\n")
ROUTE += f"definition{{name: malformed, parameters: [], result: Bytes, body: {hx(HUB_MALFORMED)}, executable: true}}\n\n"
ROUTE += ("definition{\n  name: tText,\n  parameters: [s : Bytes, ns : (List Nat), start : Nat, len : Nat],\n  result: Bytes,\n  body: "
          + chain([
              (f"((((nthN ns 0) =? 2) && ((countN ns) =? 11)) && {ALL_FLAGS(2, 9)})", "(tTermsRecord ns)"),
              ("(((nthN ns 0) =? 3) && ((countN ns) =? 3))", "(tWithdrawRecord ns)"),
              ("(((nthN ns 0) =? 5) && ((countN ns) =? 1))", "(tView)"),
              (f"(((((nthN ns 0) =? 4) && ((countN ns) =? 10)) && (((nthN ns 1) =? 1) || ((nthN ns 1) =? 2))) && ({ALL_FLAGS(3, 8)} && ((start <? len) && (((prim subtract len start : Nat) <=? 160) && (wordOk s start len)))))",
               "(tAgreementRecord ns (copyRun s start len))"),
          ], "(malformed)")
          + ",\n  axioms: [Quot.sound, propext]\n}\n\n")
LEN = "(Foundation.Bytes::byteLength request)"
END = f"(lineEnd request 2 {LEN})"
FUEL = f"(prim subtract {END} 2 : Nat)"  # the numbers run from byte 2 up to the line's end
ROUTE += ("definition{\n  name: dispatch,\n  parameters: [request : Bytes],\n  result: Bytes,\n  body: "
          + "(if ((byteN request 0) =? 116) then " + chain([
              ("((byteN request 1) =? 1)", f"(if (({LEN} =? {HUB_SIZE}) && ((byteN request {HUB_SIZE - 1}) <? 3)) then (tBinAnswer (tBin request)) else (malformed))"),
              (f"((((2 <=? (byteN request 1)) && ((byteN request 1) <=? 5)) && ({LEN} <=? (requestMost))) && (numbersText request 2 0 {FUEL}))",
               f"(tText request (cons (byteN request 1) (parseNums request 2 0 false {FUEL})) ({END} + 1) {LEN})"),
          ], "(malformed)") + " else (malformed))"
          + ",\n  axioms: [Quot.sound, propext]\n}\n\n")

def hub_check(v):
    out = bytes([116, 1])
    for n, x in zip(FIELDS, v):
        out += x.to_bytes(WIDTH.get(n, 1), "big")
    return out
def hub_answer(v):
    a = predict(v)
    nxt = (DONE if a in (0, 15) else NOT_DONE)[min(v[0], 4)]
    return bytes([a]) + f"{SAY[a]} {nxt}".encode()
HUB_CUR = 0x0a0b0c0d0e0f  # a 48-bit terms tag
def hub_fit(v):
    return [HUB_CUR if x == CUR else HUB_CUR - 1 if x == CUR - 1 else x for x in v]
hub_vectors = [(hub_check(hub_fit(v)), hub_answer(hub_fit(v)) if v[FIELDS.index("saved")] < 3 else HUB_MALFORMED.encode()) for v in CHECKS]
def text_req(line):
    mode, _, rest = line.partition(" ")
    return bytes([116, int(mode)]) + rest.encode()
for req, resp in vectors[len(CHECKS):]:
    if req.split(" ")[0].split("\n")[0] in ("2", "3", "4", "5"):
        hub_vectors.append((text_req(req), (HUB_MALFORMED if resp == REFUSAL else resp).encode()))
hub_vectors += [(hub_check(hub_fit(GOOD))[:-1], HUB_MALFORMED.encode()), (hub_check(hub_fit(GOOD)) + b"\x00", HUB_MALFORMED.encode()),
                (b"t", HUB_MALFORMED.encode()), (b"t\x06", HUB_MALFORMED.encode()), (b"t\x00" + hub_check(hub_fit(GOOD))[2:], HUB_MALFORMED.encode()),
                (b"t\x02x", HUB_MALFORMED.encode()), (b"u\x05", HUB_MALFORMED.encode())]
hv = "(nil Foundation.View.Text.V1.Model::AcceptanceVector)"
for req, resp in reversed(hub_vectors):
    hv = f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := {hx(req)}, response := {hx(resp)}}}) {hv})"
ROUTE += f"definition{{\n  name: vectors,\n  parameters: [],\n  result: (List Foundation.View.Text.V1.Model::AcceptanceVector),\n  body: {hv}\n}}\n"
ROUTE += "\\end{semanticmodule}\n\\end{lexlean}\n"

# The hub's ID rows and scenarios: the standalone TERMS-0n rows, as TRM-0n, proved by Terms.Proofs.
HUB_ROWS = [
    ("TRM-01", "Nothing acts for a person without an agreement to their terms that checks, and a provider with no stated terms is never shown as agreed", 1),
    ("TRM-02", "An agreement covers only the terms and the version it names; a changed term needs a new agreement", 2),
    ("TRM-03", "Withdrawn or unconfirmed terms stop every action, and the default terms forbid training, keeping, logging, sharing and tracking", 3),
    ("TRM-04", "An app or provider never does what the person's terms forbid, and a published policy counts only if the person accepts it", 4),
    ("TRM-05", "A party that agreed to exactly the person's current terms is never refused", 5),
    ("TRM-06", "A request that is not a well-formed check or record is refused, and a check that cannot be read never lets anything act", 6),
]
def hub_ids():
    out = ""
    for rid, statement, k in HUB_ROWS:
        thms = [f"Terms.Proofs.{v}" for v in ID_OF.values() if v.startswith(f"TRM_0{k}_")]
        out += f'\n[[id]]\nid = "{rid}"\nlevel = "build"\nsuite = "terms"\nstatement = "{statement}"\ntheorems = [' + ", ".join(f'"{t}"' for t in thms) + "]\n"
        if rid == "TRM-06":
            out += f'failure = "{HUB_MALFORMED}"\nnegative = "TRM-06"\n'
    return out
def hub_feature():
    out = ("Feature: terms\n\n  Your terms (written by MyTerms, kept by Payments): the terms each person sets, the agreements apps and providers make to them,"
           " and the check before anything acts for the person.\n")
    for rid, statement, k in HUB_ROWS:
        thm = next(v for v in ID_OF.values() if v.startswith(f"TRM_0{k}_"))
        tags = f"@{rid} @build" + (" @rejects" if rid == "TRM-06" else "")
        out += (f"\n  {tags}\n  Scenario: {statement}\n    Given the model in app/src/Terms/\n"
                f"    When prism-code check has Lean's kernel prove Terms.Proofs.{thm}\n    Then prism-code build replays the terms vectors\n")
    return out


if __name__ == "__main__":
    import sys
    if "--hub" in sys.argv:
        hub = pathlib.Path(sys.argv[sys.argv.index("--hub") + 1])
        (hub / "app" / "src" / "Terms").mkdir(parents=True, exist_ok=True)
        for name, text in (("Rules", HUB_RULES), ("Proofs", HUB_PROOFS), ("Route", ROUTE)):
            (hub / "app" / "src" / "Terms" / f"{name}.lex.tex").write_text(text, encoding="utf-8", newline="\n")
        (hub / "features" / "suites").mkdir(parents=True, exist_ok=True)
        (hub / "features" / "suites" / "terms.feature").write_text(hub_feature(), encoding="utf-8", newline="\n")
        ids = hub / "model" / "ids.toml"
        if ids.exists():
            t = ids.read_text(encoding="utf-8")
            if 'id = "TRM-01"' in t:
                t = t[:t.index('\n[[id]]\nid = "TRM-01"')]
                t = t.rstrip("\n") + "\n"
            ids.write_text(t + hub_ids(), encoding="utf-8", newline="\n")
        print("wrote the hub's Terms modules,", len(hub_vectors), "vectors")
    else:
        for name, text in (("Terms", TERMS), ("TermsProofs", proofs), ("App", APP)):
            (ROOT / f"{name}.lex.tex").write_text(text, encoding="utf-8", newline="\n")
        print("wrote", len(vectors), "vectors")
