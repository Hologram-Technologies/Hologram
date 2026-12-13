#!/usr/bin/env python3
"""Writes agent/app/src/{HolospaceQ,HolospaceQProofs,HolospaceQText}.lex.tex: Q, Hologram's agent, in the agent kernel.

The same Q answers on holohub.io and in the Hologram app: the agent kernel routes the word "q" to HolospaceQText's
qDispatch, and both hosts open the kernel by its κ (shell/kernels/kernel.json).

A writing aid, not a second source: the .lex.tex it writes is the model, and prism-code checks, proves and builds
that. It exists because LexLean takes text only as hex bytes, so Q's sentences are kept here as words and written out
as hex. The acceptance vectors' responses are this script's prediction; `prism-code build` replays each against the
model and refuses the build on any difference, so a wrong prediction fails loudly and never decides anything.

Run from the repository root: python agent/tools/q/gen_q.py, then build agent/ and pin it (agent/tools/q/pin_q.mjs).
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2] / "app" / "src"
HEAD = "\\useglossary{lexlean.std.bool@1.2.0}\n\\useglossary{lexlean.std.nat@1.2.0}\n\\useglossary{prism.arch@1.0.0}\n"


def hx(s):
    b = s.encode("utf-8") if isinstance(s, str) else s
    return "0x" + b.hex()


def chain(pairs, default):
    """if c1 then v1 else (if c2 then v2 else ... default)"""
    out = default
    for cond, val in reversed(pairs):
        out = f"(if {cond} then {val} else {out})"
    return out


def app(*parts):
    """Bytes concatenation of several Bytes expressions."""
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


# ------------------------------------------------------------------ the rules: QHub
INTENTS = ["Help", "Explain", "VaultNew", "Run", "VaultDelete", "Mine"]
PAGES = ["Home", "Models", "Model", "Storage", "Vault", "Compute", "Other", "App"]
LEVELS = ["None", "Read", "Write", "Own"]
ANSWERS = ["Said", "Draft", "Done", "SignIn", "AboveLevel", "OverLimit", "WrongPage", "Invalid"]
FIELDS = ["intent", "page", "level", "signed", "principal", "consent", "amount", "limit", "tainted"]

consts = []
for group, names in (("qIntent", INTENTS), ("qPage", PAGES), ("qLevel", LEVELS), ("qAnswer", ANSWERS)):
    for i, n in enumerate(names):
        consts.append(f"{group}{n}")
CONSTS_SRC = ""
for group, names in (("qIntent", INTENTS), ("qPage", PAGES), ("qLevel", LEVELS), ("qAnswer", ANSWERS)):
    for i, n in enumerate(names):
        CONSTS_SRC += f"definition{{name: {group}{n}, parameters: [], result: Nat, body: {i}}}\n\n"

f = lambda name: f"(project r {name})"
STRUCT = "structure{\n  name: QRequest,\n  type_parameters: [],\n  parameters: [],\n  fields: [\n" + ",\n".join(
    f"    {{name: {n}, type: Nat}}" for n in FIELDS) + "\n  ]\n}\n\n"

IN_RANGE = (f"(((((((({f('intent')} <? 6) && ({f('page')} <? 8)) && ({f('level')} <? 4)) && ({f('signed')} <? 2)) && "
            f"({f('principal')} <? 2)) && ({f('consent')} <? 2)) && ({f('tainted')} <? 2)) && true)")
WRONG_PAGE = (f"((({f('intent')} =? (qIntentRun)) && ((({f('page')} <? (qPageModel)) || (({f('page')} =? (qPageStorage)) || ({f('page')} =? (qPageVault)))) || ((qPageCompute) <? {f('page')}))) || "
              f"(({f('intent')} =? (qIntentVaultDelete)) && (({f('page')} <? (qPageVault)) || ((qPageVault) <? {f('page')}))))")
PERSON_YES = f"(({f('consent')} =? 1) && ({f('principal')} =? 0))"
JUDGE_IN = chain([
    ("(qWrongPage r)", "(qAnswerWrongPage)"),
    (f"({f('intent')} <? 2)", "(qAnswerSaid)"),
    (f"({f('signed')} =? 0)", "(qAnswerSignIn)"),
    (f"({f('intent')} =? (qIntentMine))", f"(if ((qLevelRead) <=? {f('level')}) then (qAnswerSaid) else (qAnswerAboveLevel))"),
    (f"({f('level')} <? (qLevelWrite))", "(qAnswerAboveLevel)"),
    (PERSON_YES, "(qAnswerDone)"),
    (f"({f('level')} <? (qLevelOwn))", "(qAnswerDraft)"),
    (f"({f('tainted')} =? 1)", "(qAnswerDraft)"),
    (f"({f('intent')} =? (qIntentRun))", f"(if ({f('amount')} <=? {f('limit')}) then (qAnswerDone) else (qAnswerOverLimit))"),
], "(qAnswerDone)")

# A fact Q would keep from a person's file (owner, 2026-12-13): kept only if it names its source by κ, the source is the
# one it was recorded against, its range lies inside the source, and its quote is that range's text exactly. Otherwise
# it is held with one reason from a closed list. The request word below compares the bytes; this judge decides.
FACT_FIELDS = ["source", "same", "begin", "stop", "length", "quote"]
FACT_ANSWERS = ["found_in_source", "no_source", "range_outside_source", "quote_not_found", "source_changed"]
g = lambda name: f"(project x {name})"
FACT_STRUCT = "structure{\n  name: FactRequest,\n  type_parameters: [],\n  parameters: [],\n  fields: [\n" + ",\n".join(
    f"    {{name: {n}, type: Nat}}" for n in FACT_FIELDS) + "\n  ]\n}\n\n"
FACT_JUDGE = chain([
    (f"({g('source')} =? 0)", "1"),
    (f"({g('same')} =? 0)", "4"),
    (f"(({g('length')} <? {g('stop')}) || ({g('stop')} <? {g('begin')}))", "2"),
    (f"({g('quote')} =? 0)", "3"),
], "0")
QFACT = (FACT_STRUCT + f"definition{{\n  name: qFactJudge,\n  parameters: [x : FactRequest],\n  result: Nat,\n  body: {FACT_JUDGE}\n}}\n\n")

QHUB = ("\\begin{lexlean}{HolospaceQ}\n" + HEAD + "\\title{Text application model}\n\\begin{semanticmodule}\n" + CONSTS_SRC + STRUCT + QFACT +
        f"definition{{\n  name: qInRange,\n  parameters: [r : QRequest],\n  result: Bool,\n  body: {IN_RANGE}\n}}\n\n"
        f"definition{{\n  name: qWrongPage,\n  parameters: [r : QRequest],\n  result: Bool,\n  body: {WRONG_PAGE}\n}}\n\n"
        f"definition{{\n  name: qJudgeIn,\n  parameters: [r : QRequest],\n  result: Nat,\n  body: {JUDGE_IN}\n}}\n\n"
        "definition{\n  name: qJudge,\n  parameters: [r : QRequest],\n  result: Nat,\n  body: (if (qInRange r) then (qJudgeIn r) else (qAnswerInvalid))\n}\n"
        "\\end{semanticmodule}\n\\end{lexlean}\n")

# ------------------------------------------------------------------ the guarantees: QHubProofs
J = "(HolospaceQ::qJudge r)"
ACTS_ = f"({J} =? 2)"
NOT = lambda c: f"(if {c} then false else true)"
BREAKS = {
    "a_question_never_changes_anything": [f"({f('intent')} <? 2)", ACTS_],
    "nothing_acts_without_a_signed_prism_id": [f"({f('signed')} =? 0)", ACTS_],
    "nothing_acts_below_the_write_level": [f"({f('level')} <? 2)", ACTS_],
    "the_write_level_acts_only_on_the_persons_yes": [f"({f('level')} =? 2)", f"(({f('consent')} =? 0) || ({f('principal')} =? 1))", ACTS_],
    "nothing_spends_past_the_limit_without_a_yes": [f"({f('intent')} =? 3)", f"(({f('consent')} =? 0) || ({f('principal')} =? 1))", f"({f('limit')} <? {f('amount')})", ACTS_],
    "words_from_untrusted_text_never_act_unasked": [f"(({f('consent')} =? 0) || ({f('principal')} =? 1))", f"({f('tainted')} =? 1)", ACTS_],
}
DEFS = sorted([f"HolospaceQ::{c}" for c in consts] + ["HolospaceQ::qInRange", "HolospaceQ::qWrongPage", "HolospaceQ::qJudgeIn", "HolospaceQ::qJudge"])
proofs = "\\begin{lexlean}{HolospaceQProofs}\n" + HEAD + "\\importmodule{HolospaceQ}\n\\title{Text application model}\n\\begin{semanticmodule}\n"
for name, cond in BREAKS.items():
    br = "breaks_" + name
    proofs += (f"definition{{\n  name: {br},\n  parameters: [r : HolospaceQ::QRequest],\n  result: Bool,\n  body: {fold('&&', ['(HolospaceQ::qInRange r)'] + cond)}\n}}\n\n"
               f"theorem{{\n  name: {name},\n  parameters: [r : HolospaceQ::QRequest],\n  statement: (({br} r) = false),\n"
               f"  proof: linear_arithmetic{{\n    definitions: [\n" + ",\n".join(f"      {d}" for d in DEFS + [br]) +
               "\n    ]\n  },\n  axioms: [Quot.sound, propext]\n}\n\n")
FJ = "(HolospaceQ::qFactJudge x)"
FACT_BREAKS = {
    "nothing_is_kept_without_a_source": [f"({g('source')} =? 0)", f"({FJ} =? 0)"],
    "a_kept_fact_quotes_its_source_exactly": [f"({FJ} =? 0)", f"((({g('quote')} =? 0) || ({g('length')} <? {g('stop')})) || ({g('stop')} <? {g('begin')}))"],
    "a_held_fact_always_has_a_reason": [f"(4 <? {FJ})"],
    "a_changed_source_unbinds_its_facts": [f"({g('same')} =? 0)", f"({FJ} =? 0)"],
}
for name, cond in FACT_BREAKS.items():
    br = "breaks_" + name
    proofs += (f"definition{{\n  name: {br},\n  parameters: [x : HolospaceQ::FactRequest],\n  result: Bool,\n  body: {fold('&&', cond) if len(cond) > 1 else cond[0]}\n}}\n\n"
               f"theorem{{\n  name: {name},\n  parameters: [x : HolospaceQ::FactRequest],\n  statement: (({br} x) = false),\n"
               f"  proof: linear_arithmetic{{\n    definitions: [\n      HolospaceQ::qFactJudge,\n      {br}\n    ]\n  }},\n  axioms: [Quot.sound, propext]\n}}\n\n")
proofs += "\\end{semanticmodule}\n\\end{lexlean}\n"

# ------------------------------------------------------------------ the words: App
# Slots the panel fills from the page's own model, as plain text: {0} name, {1} maker or owner, {2} what it does,
# {3} licence, {4} size, {5} downloads, {6} price, {7} limit. Q's own words, and the vault's name, are the kernel's.
NAME = object()
MONEY_AMOUNT = object()
MONEY_LEFT = object()
MONEY_AFTER = object()
# Q's words are written in a small, familiar markup the panel draws and nothing else: a blank line between paragraphs,
# "- " at the start of a list line, and **bold**. Slots {0}..{5} and {8} are the page's own facts and the person's own
# vault names, filled in by the panel as plain text after the markup is read, so a page's data can never add formatting.
# {6} and {7} are money, which the kernel writes itself.
from q_texts import LANGS, T as OWN, LANG_WORDS, SCRIPT_BYTES, REVIEWED, DECISIVE


def _full(l):
    """A language's texts, each row it has none of in English."""
    en, own = OWN["en"], OWN.get(l, {})
    out = {}
    for k, v in en.items():
        mine = own.get(k)
        out[k] = ({**v, **mine} if isinstance(v, dict) and mine else mine if mine else v)
    return out


def _check_texts(l, own, en, path=""):
    """A language's texts keep every slot of the English ones ({0}..{8}, <NAME>, <AMOUNT>, <LEFT>, <AFTER>) and its shape."""
    slots = lambda x: sorted(re.findall(r"\{\d\}|<NAME>|<AMOUNT>|<LEFT>|<AFTER>", x))
    if isinstance(en, dict):
        assert isinstance(own, dict), (l, path, "must be a dict")
        for k, v in own.items():
            assert k in en, (l, path, k, "is not an English key")
            _check_texts(l, v, en[k], f"{path}.{k}")
    elif isinstance(en, (list, tuple)):
        assert isinstance(own, (list, tuple)) and len(own) == len(en), (l, path, "needs", len(en), "items")
        for k, (a, b) in enumerate(zip(own, en)): _check_texts(l, a, b, f"{path}[{k}]")
    else:
        assert isinstance(own, str) and own.strip(), (l, path, "must be text")
        assert slots(own) == slots(en), (l, path, "slots", slots(own), "must be", slots(en))
        assert "\n\n\n" not in own and not own.startswith(" "), (l, path, "markup")


for _l in LANGS:
    if _l != "en" and _l in OWN: _check_texts(_l, OWN[_l], OWN["en"])
T = {l: _full(l) for l in LANGS}
# An answer is marked machine-translated when its language has texts of its own and no native speaker has read them.
MACHINE = [l for l in LANGS if l in OWN and l not in REVIEWED]
EN = T["en"]
LEVEL_PHRASE, LEVEL_PHRASE_YOU = EN["lp"], EN["lpy"]
NEED_PHRASE = {k: v for k, v in EN["need"].items() if k != "more"}
EXPLAIN, WRONG, TITLE, STEPS = EN["explain"], EN["wrong"], EN["title"], EN["steps"]
SIGN_IN, INVALID, DRAFT, DONE = EN["sign_in"], EN["invalid"], EN["draft"], EN["done"]
MARK = {"<NAME>": NAME, "<AMOUNT>": MONEY_AMOUNT, "<LEFT>": MONEY_LEFT, "<AFTER>": MONEY_AFTER}


def parts_of(text):
    return [MARK.get(x, x) for x in re.split(r"(<NAME>|<AMOUNT>|<LEFT>|<AFTER>)", text) if x]


SAY = {k: parts_of(v) for k, v in EN["say"].items()}


def parts_expr(parts):
    return app(*[("vname" if p is NAME else "(qMoney amount)" if p is MONEY_AMOUNT else "(qMoney limit)" if p is MONEY_LEFT else "(qMoney (prim subtract limit amount : Nat))" if p is MONEY_AFTER else hx(p)) for p in parts])


def say_body(t):
    pairs = [(f"((intent =? {i}) && (answer =? {a}))", parts_expr(parts_of(text))) for (i, a), text in t["say"].items()]
    pairs.append(("(answer =? 1)", hx(t["draft"])))
    pairs.append(("(answer =? 2)", hx(t["done"])))
    pairs.append(("(answer =? 3)", hx(t["sign_in"])))
    above_you = chain([(f"(level =? {l})", hx(x)) for l, x in enumerate(t["lpy"])], hx(t["lpy"][0]))
    above_agent = chain([(f"(level =? {l})", hx(x)) for l, x in enumerate(t["lp"])], hx(t["lp"][0]))
    need = chain([(f"(intent =? {i})", hx(x)) for i, x in t["need"].items() if i != "more"], hx(t["need"]["more"]))
    pairs.append(("((answer =? 4) && (principal =? 1))", app(hx(t["agent"][0]), above_agent, hx(t["agent"][1]), need, hx(t["agent"][2]))))
    pairs.append(("(answer =? 4)", app(hx(t["you"][0]), above_you, hx(t["you"][1]), need, hx(t["you"][2]))))
    pairs.append(("((answer =? 6) && (intent =? 3))", hx(t["wrong"][3])))
    pairs.append(("(answer =? 6)", hx(t["wrong"][4])))
    pairs.append(("((answer =? 0) && (intent =? 1))", chain([(f"(page =? {pg})", hx(x)) for pg, x in t["explain"].items()], hx(t["explain"][6]))))
    return chain(pairs, hx(t["invalid"]))


def by_lang(body):
    return chain([(f"(lang =? {k})", body(T[l])) for k, l in enumerate(LANGS) if k], body(T["en"]))


SAY_BODY = by_lang(say_body)
TITLE_BODY = by_lang(lambda t: chain([(f"(intent =? {i})", hx(x)) for i, x in t["title"].items()], hx(t["title"][0])))
STEPS_BODY = by_lang(lambda t: chain([(f"(answer =? {a})", hx(x)) for a, x in t["steps"].items()], hx(t["steps"][7])))

# The panel's own words, for the state it is in: the view word. One "key text" line each; the panel draws them as they are.
from ui_texts import UI as UI_OWN
VIEW_KEYS = ["empty", "emptytext", "private", "voice", "newchat", "changes", "close", "send", "ask", "whatmay", "machine", "none",
             "family", "speech"]
# What the voice kernel is told of each language (its tongue word): English; one of the European languages Parakeet
# hears (NVIDIA's parakeet-tdt-0.6b-v3 model card); any other spoken one; or one no transcriber was made for.
EUROPEAN = ["es", "fr", "de", "pt", "it", "ru", "uk", "pl", "nl", "sv", "el", "cs", "ro", "hu"]
UNHEARD = ["tlh"]
FAMILY = {l: "english" if l == "en" else "european" if l in EUROPEAN else "unheard" if l in UNHEARD else "other" for l in LANGS}
# The language tags a device's own voice is named by (BCP 47), most usual first: a voice whose tag starts with one speaks.
SPEECH = {l: l for l in LANGS}
SPEECH.update({"zh": "zh-CN zh", "zh-Hant": "zh-TW zh-HK", "fil": "fil tl", "he": "he iw", "id": "id in", "tlh": "tlh", "pt": "pt-BR pt"})


def ui_of(l):
    """The panel's words in a language, each row it has none of in English."""
    en, own = UI_OWN["en"], UI_OWN.get(l, {})
    out = {k: own.get(k, v) for k, v in en.items()}
    out["chips"] = {**en["chips"], **own.get("chips", {})}
    out["family"], out["speech"] = FAMILY[l], SPEECH[l]
    return out


UI = {l: ui_of(l) for l in LANGS}
LEVEL_NAME = UI["en"]["levels"]
# The voice's own words are rows of the panel's words (VOICE_KEYS), English where a language has none yet.
VOICE_KEYS = ["listening", "heard", "speaking", "voiceend", "voicehint", "voiceloading", "voicelocal", "voiceinstall", "voiceinstallyes",
              "voicenotnow", "voicetype", "novoice", "voicetyped", "voiceshown"]
VOICE_FIXED = ""
# The languages, by index, so a host can say which the site is shown in: the same list the kernel reads.
LANGS_LINE = "langs " + " ".join(LANGS) + "\n"
CHIP_PAGES = {p: p for p in range(5)}


def chips_of(u, page):
    return u["chips"].get(page if page in u["chips"] else 1)


# The question card's words (choice_texts.py), asked apart from the view (request 9) as the fact words are (request 8):
# a view in Tamil leaves no room for them. Each a row "<key> <text>", English where a language has none yet.
from choice_texts import CHOICE
CHOICE_KEYS = list(CHOICE["en"])
assert all(set(CHOICE[l]) <= set(CHOICE_KEYS) for l in CHOICE), "a language's card has a word English has not"
assert set(CHOICE) <= set(LANGS), "a card language Q does not speak"


def choice_of(l):
    return {k: CHOICE.get(l, {}).get(k, CHOICE["en"][k]) for k in CHOICE_KEYS}


def fixed_of(u):
    return ("".join(f"{k} {u[k]}\n" for k in VIEW_KEYS + VOICE_KEYS) + "".join(f"levelsay{i} {t}\n" for i, t in enumerate(u["levelsay"])) + LANGS_LINE)


def view_lines(page, level, signed, left, started, lang=0):
    u = UI[LANGS[lang]]
    out = "placeholder " + (u["reply"] if started else u["placeholder"]) + "\n"
    out += "level " + (u["levels"][level] if signed else u["notsigned"]) + "\n"
    if signed and level == 3:
        out += f"levelsub {predict_money(left)}{u['left']}\n"
    out += "".join(f"chip {c}\n" for c in chips_of(u, page))
    return out + fixed_of(u)


def view_body(u):
    return app(
        "(if (started =? 1) then " + hx(f"placeholder {u['reply']}\n") + " else " + hx(f"placeholder {u['placeholder']}\n") + ")",
        "(if (signed =? 1) then " + app(hx("level "), chain([(f"(level =? {l})", hx(n)) for l, n in enumerate(u["levels"])], hx(u["levels"][0])), hx("\n")) + " else " + hx(f"level {u['notsigned']}\n") + ")",
        "(if ((signed =? 1) && (level =? 3)) then " + app(hx("levelsub "), "(qMoney left)", hx(f"{u['left']}\n")) + " else 0x)",
        chain([(f"(page =? {p})", hx("".join(f"chip {c}\n" for c in chips_of(u, p)))) for p in range(5)], hx("".join(f"chip {c}\n" for c in chips_of(u, 1)))),
        hx(fixed_of(u)),
    )


VIEW_BODY = chain([(f"(lang =? {k})", view_body(UI[l])) for k, l in enumerate(LANGS) if k], view_body(UI["en"]))

LOWER = {c: c for c in "abcdefghijklmnopqrstuvwxyz0123456789-"}
LOWER.update({c.upper(): c for c in "abcdefghijklmnopqrstuvwxyz"})
SUBJ = {c: c for c in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._/"}


def byte_table(name, table):
    body = chain([(f"(b =? {ord(k)})", hx(v)) for k, v in table.items()], "0x")
    return f"definition{{\n  name: {name},\n  parameters: [b : Nat],\n  result: Bytes,\n  body: {body}\n}}\n\n"


# Intent: the first rule whose words all appear, case ignored. Each rule is a list of alternatives that must each
# have one hit. Order matters: deleting is checked before making, your own things before running.
# Words in English, Spanish, French, German, Portuguese, Italian, Russian, Chinese, Japanese, Korean, Hindi and Arabic.
# The panel lowercases the words (every script, not only ASCII) before they reach the kernel, so these are lower case.
# Matching is by bytes of UTF-8, so a word is found inside a longer one ("borra" in "bórralo" is not, "elimina" in
# "eliminar" is); words that are parts of common unrelated words were left out.
W_DELETE = ["delete", "remove", "destroy", "elimina", "borra", "supprim", "efface", "lösch", "exclu", "apag", "cancella",
          "удали", "удалить", "видали", "видалити", "efase", "删除", "刪除", "削除", "삭제", "हटा", "मिटा", "احذف", "حذف"]
W_VAULT = ["vault", "bucket", "storage", "bóveda", "boveda", "almacenamiento", "coffre", "stockage", "tresor", "speicher",
         "cofre", "armazenamento", "caveau", "archiviazione", "хранилищ", "сховищ", "保险库", "保險庫", "保管庫", "보관함", "वॉल्ट", "خزنة", "خزائن", "خزنات", "kòf", "bokit"]
W_THIS = ["this", "este", "esta", "esto", "cette", "cet ", "ce ", "dies", "questo", "questa", "это", "этот", "эту", "це ", "цей", "цю ", "vam", "这", "這",
        "これ", "この", "이것", "이 ", "यह", "इस", "هذا", "هذه", "sa a"]
W_NEW = ["new", "create", "make", "draft", "add", "set up", "open a", "nuev", "crea", "nouve", "crée", "neu", "erstell",
       "novo", "nova", "cria", "nuov", "нов", "созда", "створ", "新", "作成", "作って", "새", "만들", "नया", "बना", "جديد", "أنشئ", "انشئ", "nouvo", "kreye"]
W_MINE = ["my vault", "my bucket", "my storage", "what do i have", "mi bóveda", "mis bóvedas", "qué tengo", "que tengo",
        "mon coffre", "mes coffres", "qu'est-ce que j'ai", "mein tresor", "meine tresore", "was habe ich", "meu cofre",
        "meus cofres", "o que eu tenho", "mio caveau", "cosa ho", "мои хранилищ", "моё хранилищ", "мое хранилищ",
        "что у меня", "мої сховищ", "моє сховищ", "моїх сховищ", "що в мене", "що у мене", "我的保险库", "我的保險庫", "私の保管庫", "내 보관함", "मेरे वॉल्ट", "मेरा वॉल्ट", "خزنتي", "خزائني", "خزناتي", "kòf mwen"]
W_RUN = ["run", "try it", "try this", "use it", "use this", "start a job", "ejecut", "ejecút", "pruéba", "prueba", "lancer", "lance-le",
       "exécute", "essaie", "starte", "ausführ", "probier", "executa", "experimenta", "esegui", "prova", "запусти", "yiqapmoh",
       "попробуй", "运行", "運行", "试", "試", "実行", "실행", "돌려", "चलाओ", "चलाएं", "شغّل", "شغل", "جرّب", "جرب", "lanse", "egzekite"]
W_EXPLAIN = ["explain", "what", "tell me", "about", "summar", "describe", "how", "?", "explica", "qué es", "que es",
           "cuéntame", "describ", "explique", "qu'est-ce", "c'est quoi", "décri", "erklär", "was ist", "beschreib",
           "o que é", "descrev", "spiega", "cos'è", "cosa è", "descrivi", "объясни", "что это", "что такое", "расскажи", "поясни", "що це", "що таке", "розкажи", "опиши", "nuq", "yiqij", "he aha", "wehewehe",
           "опиши", "解释", "解釋", "是什么", "是什麼", "介绍", "介紹", "説明", "とは", "何", "설명", "뭐", "무엇", "समझा",
           "क्या है", "बताओ", "बताइए", "اشرح", "ما هو", "ما هي", "？", "¿", "؟", "eksplike", "kisa"]
# Each further language's words for each intent, from its file.
from q_texts import LANG_FILES
for _m in LANG_FILES.values():
    for _key, _list in (("delete", W_DELETE), ("vault", W_VAULT), ("this", W_THIS), ("new", W_NEW), ("mine", W_MINE), ("run", W_RUN), ("explain", W_EXPLAIN)):
        _list.extend(w for w in _m.INTENT.get(_key, []) if w not in _list)
RULES = [
    (4, [W_DELETE, W_VAULT + W_THIS]),
    (2, [W_VAULT, W_NEW]),
    (5, [W_MINE]),
    (3, [W_RUN]),
    (1, [W_EXPLAIN]),
]


# One pass, not one per word: the groups of words, each with a weight; a hit adds the weight to a tally, and a group
# was seen when its place in the tally is not zero. At most 900 bytes of words and a few words per first byte keep each
# place far below 65536.
GROUPS = []          # list of word lists, in the order first met in RULES
for _, groups in RULES:
    for g in groups:
        if not any(g is x for x in GROUPS):
            GROUPS.append(g)
GROUP_OF = lambda g: next(k for k, x in enumerate(GROUPS) if x is g)
WEIGHT = lambda k: 65536 ** k
LANG_AT = len(GROUPS)  # the tally's place of the first language
LANG_NEEDLES = [[w.encode("utf-8") for w in LANG_WORDS.get(l, [])] + SCRIPT_BYTES.get(l, []) for l in LANGS]
BY_FIRST = {}
for k, g in enumerate(GROUPS):
    for w in g:
        b = w.encode("utf-8")
        BY_FIRST.setdefault(b[0], []).append((b, 0, k))
for k, needles in enumerate(LANG_NEEDLES):
    for b in needles:
        BY_FIRST.setdefault(b[0], []).append((b, 1 + k // 6, k % 6))
# Languages decided by any one of their words, in this order, before counting: each of their words is one no other
# language here writes (kana; Ukrainian's own letters; Traditional characters; Urdu's and Persian's own letters...).
FIRST = [LANGS.index(l) for l in DECISIVE]
K = TALLIES_OF = (len(LANGS) + 5) // 6     # language tallies, six languages each
TS = [f"t{k}" for k in range(1, K + 1)]
TP = ", ".join(f"{t} : Nat" for t in TS)
TA = " ".join(TS)


def seen(k):
    return f"(0 <? (prim remainder (prim quotient m {WEIGHT(k)} 0 : Nat) 65536 0 : Nat))"


def any_of(g):
    return seen(GROUP_OF(g))


INTENT_BODY = chain([(fold("&&", [any_of(g) for g in groups]), str(i)) for i, groups in RULES], "0")
def hits_body(tally):
    rows = [(first, [(b, k) for b, t, k in words if t == tally]) for first, words in sorted(BY_FIRST.items())]
    return chain([(f"(c =? {first})", fold("+", [f"(if (qMatchAt s i {hx(b)} 0 {len(b)}) then {WEIGHT(k)} else 0)" for b, k in ws]))
                  for first, ws in rows if ws], "0")


TALLIES = 1 + (len(LANGS) + 5) // 6
assert TALLIES == 1 + K
HITS_BODIES = [hits_body(t) for t in range(TALLIES)]

FOUND = lambda needle: f"(qFindFrom s start {hx(needle)} (Foundation.Bytes::byteLength s))"
VNAME_BODY = (f"(match {FOUND('called ')} | Option.some i => (qOrDefault (qNameRun s i 0 41)) | Option.none => "
              f"(match {FOUND('named ')} | Option.some i => (qOrDefault (qNameRun s i 0 41)) | Option.none => {hx('new-vault')}))")

# A change record: the bytes the Prism ID signs. act 0 vault.new, 1 model.run, 2 vault.delete.
ACTS = ["vault.new", "model.run", "vault.delete"]
RECORD_BODY = app(hx("hologram.q-change/1\nact "), chain([(f"(act =? {i})", hx(a)) for i, a in enumerate(ACTS)], hx("none")),
                  hx("\nsubject "), "subject", hx("\namount "), "(digitsOf amount 19)", hx("\n"))

APP = "\\begin{lexlean}{HolospaceQText}\n" + HEAD + "\\importmodule{Foundation.View.Text.V1.Model}\n\\importmodule{Foundation.Bytes}\n\\importmodule{HolospaceQ}\n\\title{Text application model}\n\\begin{semanticmodule}\n"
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
      | Option.some d => (if (d =? 32) then (numbersText s (i + 1) 0 rest) else ((((48 <=? d) && (d <=? 57)) && (run <? 12)) && (numbersText s (i + 1) (run + 1) rest))))),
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
  name: lowerOf,
  parameters: [b : Nat],
  result: Nat,
  body: (if ((65 <=? b) && (b <=? 90)) then (b + 32) else b)
}

definition{
  name: qMatchAt,
  parameters: [s : Bytes, i : Nat, needle : Bytes, j : Nat, fuel : Nat],
  result: Bool,
  body: (match fuel
    | Nat.zero => true
    | Nat.succ rest => (match (byteAt needle j)
      | Option.none => true
      | Option.some n => (match (byteAt s (i + j))
        | Option.none => false
        | Option.some c => (((lowerOf c) =? n) && (qMatchAt s i needle (j + 1) rest))))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: qFindFrom,
  parameters: [s : Bytes, i : Nat, needle : Bytes, fuel : Nat],
  result: (Option Nat),
  body: (match fuel
    | Nat.zero => (ctor Option.none [Nat])
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => (ctor Option.none [Nat])
      | Option.some c => (if (qMatchAt s i needle 0 (Foundation.Bytes::byteLength needle)) then (ctor Option.some [Nat] (i + (Foundation.Bytes::byteLength needle))) else (qFindFrom s (i + 1) needle rest)))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: qHas,
  parameters: [s : Bytes, start : Nat, needle : Bytes],
  result: Bool,
  body: (match (qFindFrom s start needle (Foundation.Bytes::byteLength s)) | Option.none => false | Option.some i => true),
  axioms: [Quot.sound, propext]
}

"""
APP += byte_table("qNameByte", LOWER) + byte_table("qSubjectByte", SUBJ)
APP += """definition{
  name: qNameRun,
  parameters: [s : Bytes, i : Nat, n : Nat, fuel : Nat],
  result: Bytes,
  body: (match fuel
    | Nat.zero => 0x
    | Nat.succ rest => (if (40 <=? n) then 0x else (match (byteAt s i)
      | Option.none => 0x
      | Option.some c => (if ((Foundation.Bytes::byteLength (qNameByte c)) =? 0) then 0x else (prim append (qNameByte c) (qNameRun s (i + 1) (n + 1) rest) : Bytes))))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: qOrDefault,
  parameters: [name : Bytes],
  result: Bytes,
  body: (if ((Foundation.Bytes::byteLength name) =? 0) then %s else name)
}

definition{
  name: qSubjectOk,
  parameters: [s : Bytes, i : Nat, fuel : Nat],
  result: Bool,
  body: (match fuel
    | Nat.zero => true
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => true
      | Option.some c => (if ((Foundation.Bytes::byteLength (qSubjectByte c)) =? 0) then false else (qSubjectOk s (i + 1) rest)))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: qSubjectRun,
  parameters: [s : Bytes, i : Nat, fuel : Nat],
  result: Bytes,
  body: (match fuel
    | Nat.zero => 0x
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => 0x
      | Option.some c => (prim append (qSubjectByte c) (qSubjectRun s (i + 1) rest) : Bytes))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

""" % hx("new-vault")
for _t in range(TALLIES):
    APP += f"definition{{\n  name: qHitsAt{_t},\n  parameters: [s : Bytes, i : Nat, c : Nat],\n  result: Nat,\n  body: {HITS_BODIES[_t]}\n}}\n\n"
APP += f"definition{{\n  name: qLangWeight,\n  parameters: [k : Nat],\n  result: Nat,\n  body: {chain([(f'(k =? {k})', str(WEIGHT(k % 6))) for k in range(len(LANGS))], '0')}\n}}\n\n"
def _pick(k=0):
    return TS[-1] if k == K - 1 else f"(if (k <? {6 * (k + 1)}) then {TS[k]} else {_pick(k + 1)})"


APP += f"""definition{{
  name: qLangCount,
  parameters: [{TP}, k : Nat],
  result: Nat,
  body: (prim remainder (prim quotient {_pick()} (qLangWeight k) 0 : Nat) 65536 0 : Nat),
  axioms: [Quot.sound, propext]
}}

definition{{
  name: qBestLang,
  parameters: [{TP}, k : Nat, best : Nat, most : Nat, fuel : Nat],
  result: Nat,
  body: (match fuel
    | Nat.zero => best
    | Nat.succ rest => (if (most <? (qLangCount {TA} k)) then (qBestLang {TA} (k + 1) k (qLangCount {TA} k) rest) else (qBestLang {TA} (k + 1) best most rest))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}}

"""
_any = fold("+", TS)
_first = chain([(f"(0 <? (qLangCount {TA} {k}))", str(k)) for k in FIRST], f"(qBestLang {TA} 0 0 0 {len(LANGS)})")
APP += f"definition{{\n  name: qLangOfTally,\n  parameters: [{TP}, hint : Nat],\n  result: Nat,\n  body: (if (0 <? {_any}) then {_first} else (if (hint <? {len(LANGS)}) then hint else 0)),\n  axioms: [Quot.sound, propext]\n}}\n\n"
APP += f"definition{{\n  name: qIntentOfTally,\n  parameters: [m : Nat],\n  result: Nat,\n  body: {INTENT_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qVaultName,\n  parameters: [s : Bytes, start : Nat],\n  result: Bytes,\n  body: {VNAME_BODY},\n  axioms: [Quot.sound, propext]\n}}\n\n"
APP += """definition{
  name: qCents,
  parameters: [c : Nat],
  result: Bytes,
  body: (if (c <? 10) then (prim append 0x30 (digitByte c) : Bytes) else (digitsOf c 3))
}

definition{
  name: qMoney,
  parameters: [c : Nat],
  result: Bytes,
  body: (prim append (prim append (prim append 0x24 (digitsOf (prim quotient c 100 0 : Nat) 19) : Bytes) 0x2e : Bytes) (qCents (prim remainder c 100 0 : Nat)) : Bytes)
}

"""
APP += f"definition{{\n  name: qSay,\n  parameters: [lang : Nat, answer : Nat, intent : Nat, page : Nat, level : Nat, principal : Nat, amount : Nat, limit : Nat, vname : Bytes],\n  result: Bytes,\n  body: {SAY_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qTitle,\n  parameters: [lang : Nat, intent : Nat],\n  result: Bytes,\n  body: {TITLE_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qSteps,\n  parameters: [lang : Nat, answer : Nat],\n  result: Bytes,\n  body: {STEPS_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qView,\n  parameters: [page : Nat, level : Nat, signed : Nat, left : Nat, started : Nat, lang : Nat],\n  result: Bytes,\n  body: {VIEW_BODY}\n}}\n\n"
import style_q
APP += f"definition{{\n  name: qStyle,\n  parameters: [mode : Nat],\n  result: Bytes,\n  body: {chain([(f'(mode =? {k})', hx(style_q.lines(k))) for k in range(1, len(style_q.MODES))], hx(style_q.lines(0)))}\n}}\n\n"
APP += f"definition{{\n  name: qSheet,\n  parameters: [part : Nat],\n  result: Bytes,\n  body: {chain([(f'(part =? {k})', hx(t)) for k, t in enumerate(style_q.parts()) if k], hx(style_q.parts()[0]))}\n}}\n\n"
FACT_ANSWER_BODY = chain([(f"(a =? {k})", hx(f"{k} {t}" + "\n")) for k, t in enumerate(FACT_ANSWERS) if k], hx(f"0 {FACT_ANSWERS[0]}" + "\n"))
APP += f"definition{{\n  name: qFactAnswer,\n  parameters: [a : Nat],\n  result: Bytes,\n  body: {FACT_ANSWER_BODY}\n}}\n\n"
APP += """definition{
  name: qCut,
  parameters: [s : Bytes, i : Nat, n : Nat],
  result: Bytes,
  body: (match (prim slice s i n : (Option Bytes))
    | Option.none => 0x
    | Option.some b => b),
  axioms: [Quot.sound, propext]
}

definition{
  name: qFact,
  parameters: [s : Bytes, ns : (List Nat), b : Nat, len : Nat],
  result: Bytes,
  body: (qFactAnswer (HolospaceQ::qFactJudge (record HolospaceQ::FactRequest {source := (if (((b + 128) <=? len) && (if (prim equal (qCut s b 64) %s : Bool) then false else true)) then 1 else 0), same := (if (prim equal (qCut s b 64) (qCut s (b + 64) 64) : Bool) then 1 else 0), begin := (nthN ns 1), stop := (nthN ns 2), length := (nthN ns 3), quote := (if (((0 <? (nthN ns 4)) && (((b + 128) + (nthN ns 4)) <=? len)) && (prim equal (qCut s (b + 128) (nthN ns 4)) (qCut s ((b + 128) + (nthN ns 4)) (prim subtract len ((b + 128) + (nthN ns 4)) : Nat)) : Bool)) then 1 else 0)}))),
  axioms: [Quot.sound, propext]
}

""" % hx("0" * 64)
# The fact words, in each language, and the phrases that ask why Q thinks something (FACTS, with English where a
# language has none yet): request 8 gives the words, request 7 says whether a question asks why.
import ui_texts as _ui
from q_texts import LANG_FILES as _LF
def facts_of(l):
    en = _ui.FACTS["en"]
    own = getattr(_LF.get(l), "FACTS", None) or _ui.FACTS.get(l) or {}
    return {k: own.get(k, v) for k, v in en.items()}
FACT_KEYS = ["found", "why", "where", "heldtitle", "heldnote", "no_source", "range_outside_source", "quote_not_found", "source_changed", "keep", "discard", "nofact"]
def facts_lines(l):
    t = facts_of(LANGS[l])
    return "".join(f"{k} {t[k]}" + "\n" for k in FACT_KEYS)
def why_phrases(l):
    out = []
    for code in (LANGS[l], "en"):
        for w in facts_of(code)["whywords"].split("|"):
            w = w.strip().lower()
            if len(w.encode()) >= 2 and w not in out: out.append(w)
    return out
for _l in range(len(LANGS)):
    assert all("\n" not in v for v in facts_of(LANGS[_l]).values()) and len(facts_lines(_l).encode()) <= 4096
APP += f"definition{{\n  name: qFactWords,\n  parameters: [l : Nat],\n  result: Bytes,\n  body: {chain([(f'(l =? {k})', hx(facts_lines(k))) for k in range(1, len(LANGS))], hx(facts_lines(0)))}\n}}\n\n"
APP += """definition{
  name: qContains,
  parameters: [s : Bytes, p : Bytes, i : Nat, fuel : Nat],
  result: Bool,
  body: (match fuel
    | Nat.zero => false
    | Nat.succ rest => (if (prim equal (qCut s i (Foundation.Bytes::byteLength p)) p : Bool) then true else (qContains s p (i + 1) rest))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

"""
_why = lambda k: fold("||", [f"(qContains s {hx(w)} start (prim subtract len start : Nat))" for w in why_phrases(k)])
APP += f"definition{{\n  name: qWhy,\n  parameters: [l : Nat, s : Bytes, start : Nat, len : Nat],\n  result: Bytes,\n  body: (if {chain([(f'(l =? {k})', _why(k)) for k in range(1, len(LANGS))], _why(0))} then 0x310a else 0x300a),\n  axioms: [Quot.sound, propext]\n}}\n\n"

def choice_lines(k):
    return "".join(f"{key} {t}\n" for key, t in choice_of(LANGS[k]).items())


for _l in range(len(LANGS)):
    assert all("\n" not in v for v in choice_of(LANGS[_l]).values()) and len(choice_lines(_l).encode()) <= 4096
APP += f"definition{{\n  name: qChoiceWords,\n  parameters: [l : Nat],\n  result: Bytes,\n  body: {chain([(f'(l =? {k})', hx(choice_lines(k))) for k in range(1, len(LANGS))], hx(choice_lines(0)))}\n}}\n\n"
APP += f"definition{{\n  name: qRecord,\n  parameters: [act : Nat, subject : Bytes, amount : Nat],\n  result: Bytes,\n  body: {RECORD_BODY},\n  axioms: [Quot.sound, propext]\n}}\n\n"
APP += f"definition{{\n  name: qMachine,\n  parameters: [l : Nat],\n  result: Nat,\n  body: {chain([(f'(l =? {LANGS.index(x)})', '1') for x in MACHINE], '0')}\n}}\n\n"
APP += """definition{
  name: qRequestOf,
  parameters: [intent : Nat, ns : (List Nat)],
  result: HolospaceQ::QRequest,
  body: (record HolospaceQ::QRequest {intent := intent, page := (nthN ns 1), level := (nthN ns 2), signed := (nthN ns 3), principal := (nthN ns 4), consent := (nthN ns 5), amount := (nthN ns 6), limit := (nthN ns 7), tainted := (nthN ns 8)})
}

definition{
  name: qAskWith,
  parameters: [s : Bytes, ns : (List Nat), start : Nat, l : Nat, i : Nat, v : Nat, n : Bytes],
  result: Bytes,
  body: (prim append (prim append (prim append (prim append (digitByte v) 0x20 : Bytes) (prim append (digitByte i) (prim append (prim append 0x20 (digitByte (qMachine l)) : Bytes) (prim append 0x20 (digitsOf l 3) : Bytes) : Bytes) : Bytes) : Bytes) (prim append 0x0a (prim append n 0x0a : Bytes) : Bytes) : Bytes) (prim append (prim append (prim append (qTitle l i) 0x0a : Bytes) (prim append (qSteps l v) 0x0a : Bytes) : Bytes) (qSay l v i (nthN ns 1) (nthN ns 2) (nthN ns 4) (nthN ns 6) (nthN ns 7) n) : Bytes) : Bytes),
  axioms: [Quot.sound, propext]
}

definition{
  name: qAskI,
  parameters: [s : Bytes, ns : (List Nat), start : Nat, i : Nat, l : Nat],
  result: Bytes,
  body: (qAskWith s ns start l i (HolospaceQ::qJudge (qRequestOf i ns)) (qVaultName s start)),
  axioms: [Quot.sound, propext]
}

definition{
  name: qTally,
  parameters: [s : Bytes, ns : (List Nat), start : Nat, i : Nat, fuel : Nat, a : Nat, %s],
  result: Bytes,
  body: (match fuel
    | Nat.zero => (qAskI s ns start (qIntentOfTally a) (qLangOfTally %s (nthN ns 9)))
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => (qAskI s ns start (qIntentOfTally a) (qLangOfTally %s (nthN ns 9)))
      | Option.some x => (qTally s ns start (i + 1) rest (a + (qHitsAt0 s i (lowerOf x))) %s))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

definition{
  name: qAsk,
  parameters: [s : Bytes, ns : (List Nat), start : Nat],
  result: Bytes,
  body: (qTally s ns start start (Foundation.Bytes::byteLength s) 0 %s),
  axioms: [Quot.sound, propext]
}

definition{name: refusal, parameters: [], result: Bytes, body: %s, executable: true}

definition{
  name: qWord,
  parameters: [s : Bytes, ns : (List Nat), start : Nat, len : Nat],
  result: Bytes,
  body: (if (((nthN ns 0) =? 1) && (((countN ns) =? 9) || (((countN ns) =? 10) && ((nthN ns 9) <? %d)))) then (qAsk s ns start) else (if (((((nthN ns 0) =? 2) && ((countN ns) =? 3)) && ((nthN ns 1) <? 3)) && ((start <? len) && (((prim subtract len start : Nat) <=? 96) && (qSubjectOk s start len)))) then (qRecord (nthN ns 1) (qSubjectRun s start len) (nthN ns 2)) else (if (((nthN ns 0) =? 3) && (((countN ns) =? 6) || (((countN ns) =? 7) && ((nthN ns 6) <? %d)))) then (qView (nthN ns 1) (nthN ns 2) (nthN ns 3) (nthN ns 4) (nthN ns 5) (nthN ns 6)) else (if ((((nthN ns 0) =? 4) && ((countN ns) =? 2)) && ((nthN ns 1) <? %d)) then (qStyle (nthN ns 1)) else (if ((((nthN ns 0) =? 5) && ((countN ns) =? 2)) && ((nthN ns 1) <? %d)) then (qSheet (nthN ns 1)) else (if (((nthN ns 0) =? 6) && ((countN ns) =? 5)) then (qFact s ns start len) else (if ((((nthN ns 0) =? 7) && ((countN ns) =? 2)) && ((nthN ns 1) <? %d)) then (qWhy (nthN ns 1) s start len) else (if ((((nthN ns 0) =? 8) && ((countN ns) =? 2)) && ((nthN ns 1) <? %d)) then (qFactWords (nthN ns 1)) else (if ((((nthN ns 0) =? 9) && ((countN ns) =? 2)) && ((nthN ns 1) <? %d)) then (qChoiceWords (nthN ns 1)) else (refusal)))))))))),
  axioms: [Quot.sound, propext]
}

definition{
  name: qDispatch,
  parameters: [request : Bytes],
  result: Bytes,
  body: (if (((Foundation.Bytes::byteLength request) <=? (requestMost)) && (numbersText request 0 0 (lineEnd request 0 (Foundation.Bytes::byteLength request)))) then (qWord request (parseNums request 0 0 false (lineEnd request 0 (Foundation.Bytes::byteLength request))) ((lineEnd request 0 (Foundation.Bytes::byteLength request)) + 1) (Foundation.Bytes::byteLength request)) else (refusal)),
  axioms: [Quot.sound, propext]
}

""" % (", ".join(f"{t} : Nat" for t in TS), TA, TA, " ".join(f"({t} + (qHitsAt{k + 1} s i (lowerOf x)))" for k, t in enumerate(TS)), " ".join("0" for _ in TS),
       hx("refused: a request to Q is a line of numbers, a new line, then the words"), len(LANGS), len(LANGS), len(style_q.MODES), len(style_q.parts()), len(LANGS), len(LANGS), len(LANGS))

# ------------------------------------------------------------------ acceptance vectors: predicted here, decided by the model
REFUSAL = "refused: a request to Q is a line of numbers, a new line, then the words"


def predict_intent(words):
    w = words.lower()
    for i, groups in RULES:
        if all(any(x in w for x in g) for g in groups):
            return i
    return 0


def predict_judge(i, page, level, signed, principal, consent, amount, limit, tainted):
    yes = consent == 1 and principal == 0
    if (i == 3 and page not in (2, 5)) or (i == 4 and page != 4): return 6
    if i < 2: return 0
    if signed == 0: return 3
    if i == 5: return 0 if level >= 1 else 4
    if level < 2: return 4
    if yes: return 2
    if level < 3: return 1
    if tainted == 1: return 1
    if i == 3: return 2 if amount <= limit else 5
    return 2


def predict_name(words):
    import re
    w = words.lower()
    for k in ("called ", "named "):
        if k in w:
            m = re.match(r"[a-z0-9-]{0,40}", words[w.index(k) + len(k):].lower())
            return m.group(0) or "new-vault"
    return "new-vault"


def predict_money(c):
    return f"${c // 100}.{c % 100:02d}"


def ascii_lower(b):
    return bytes(c + 32 if 65 <= c <= 90 else c for c in b)


def predict_lang(words, hint=0):
    b = ascii_lower(words.encode("utf-8"))
    counts = [sum(b.count(n) if len(n) == 1 else sum(1 for x in range(len(b)) if b.startswith(n, x)) for n in needles) for needles in LANG_NEEDLES]
    if not any(counts): return hint
    for k in FIRST:
        if counts[k]: return k
    best, most = 0, 0
    for k, c in enumerate(counts):
        if most < c: best, most = k, c
    return best


def predict_say(a, i, page, level, name, principal=0, amount=0, limit=0, lang=0):
    t = T[LANGS[lang]]
    money = {NAME: name}
    say = {k: parts_of(v) for k, v in t["say"].items()}
    if (i, a) in say:
        return "".join(name if p is NAME else predict_money(amount) if p is MONEY_AMOUNT else predict_money(limit) if p is MONEY_LEFT else predict_money(max(0, limit - amount)) if p is MONEY_AFTER else p for p in say[(i, a)])
    if a == 1: return t["draft"]
    if a == 2: return t["done"]
    if a == 3: return t["sign_in"]
    need = t["need"].get(i, t["need"]["more"])
    if a == 4 and principal == 1: return t["agent"][0] + t["lp"][level] + t["agent"][1] + need + t["agent"][2]
    if a == 4: return t["you"][0] + t["lpy"][level] + t["you"][1] + need + t["you"][2]
    if a == 6: return t["wrong"][3] if i == 3 else t["wrong"][4]
    if a == 0 and i == 1: return t["explain"].get(page, t["explain"][6])
    return t["invalid"]


ASKS = [  # page level signed principal consent amount limit tainted | words
    ((2, 1, 1, 0, 0, 0, 0, 0), "Explain this model"),
    ((0, 0, 0, 0, 0, 0, 0, 0), "hello"),
    ((3, 2, 1, 0, 0, 0, 0, 0), "Make a new vault called Research-Notes"),
    ((3, 2, 1, 0, 1, 0, 0, 0), "Make a new vault called Research-Notes"),
    ((3, 1, 1, 0, 0, 0, 0, 0), "create a vault"),
    ((3, 2, 0, 0, 0, 0, 0, 0), "create a vault"),
    ((2, 3, 1, 0, 0, 2, 500, 0), "run it"),
    ((2, 3, 1, 0, 0, 900, 500, 0), "run it"),
    ((2, 3, 1, 0, 0, 2, 500, 1), "run it"),
    ((2, 3, 1, 1, 0, 2, 500, 0), "run it"),
    ((1, 3, 1, 0, 0, 2, 500, 0), "run it"),
    ((4, 2, 1, 0, 1, 0, 0, 0), "delete this vault"),
    ((4, 3, 1, 1, 1, 0, 0, 0), "delete this vault"),
    ((4, 3, 1, 0, 1, 0, 0, 0), "delete this vault"),
    ((3, 1, 1, 0, 0, 0, 0, 0), "what is in my vaults"),
    ((4, 1, 1, 1, 0, 0, 0, 0), "delete this vault"),
    ((2, 3, 1, 0, 0, 2, 7, 0), "run it"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "объясни эту модель"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "这是什么模型？"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "¿qué es este modelo?"),
    ((2, 3, 1, 0, 0, 2, 500, 0), "ejecútalo"),
    ((2, 3, 1, 0, 0, 2, 500, 0), "このモデルを実行して"),
    ((3, 2, 1, 0, 0, 0, 0, 0), "crée un nouveau coffre"),
    ((4, 3, 1, 0, 1, 0, 0, 0), "lösche diesen tresor"),
    ((3, 1, 1, 0, 0, 0, 0, 0), "मेरे वॉल्ट दिखाओ"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "اشرح هذا النموذج"),
    ((2, 3, 1, 0, 0, 2, 500, 0), "이 모델 실행해 줘"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "o que é este modelo?"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "spiega questo modello"),
    ((2, 1, 1, 1, 0, 2, 500, 0), "запусти эту модель"),
    ((7, 1, 1, 0, 0, 0, 0, 0), "explain this"),
    ((7, 1, 1, 0, 0, 0, 0, 0), "¿qué es esto?"),
    ((3, 1, 1, 0, 0, 0, 0, 0), "ماذا يوجد في خزناتي؟"),
    ((3, 3, 1, 0, 0, 0, 0, 0), "make a new vault called drafts"),
    ((4, 3, 1, 1, 0, 0, 0, 0), "delete this vault"),
    ((3, 3, 1, 0, 0, 0, 0, 1), "make a new vault called drafts"),
    ((4, 2, 1, 0, 0, 0, 0, 0), "delete this vault"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "поясни цю модель"),
    ((3, 1, 1, 0, 0, 0, 0, 0), "що в моїх сховищах?"),
    ((3, 2, 1, 0, 0, 0, 0, 0), "створи нове сховище"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "что это за модель?"),
    ((0, 1, 1, 0, 0, 0, 0, 0), "nuq 'oh holohub'e'?"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "model vam yiqij"),
    ((0, 1, 1, 0, 0, 0, 0, 0), "he aha kēia?"),
    ((2, 1, 1, 0, 0, 0, 0, 0), "eksplike modèl sa a"),
    ((3, 2, 1, 0, 0, 0, 0, 0), "kreye yon nouvo kòf"),
    ((3, 1, 1, 0, 0, 0, 0, 0), "kisa ki nan kòf mwen yo?"),
    ((4, 3, 1, 0, 1, 0, 0, 0), "efase kòf sa a"),
    # The site's language as a hint: used only when the words themselves show no language.
    ((2, 1, 1, 0, 0, 0, 0, 0), "qwen3-0.6b?", 2),
    ((0, 1, 1, 0, 0, 0, 0, 0), "holohub?", 15),
    ((2, 1, 1, 0, 0, 0, 0, 0), "explain this model", 2),
    ((2, 1, 1, 0, 0, 0, 0, 0), "¿qué es este modelo?", 11),
]
# Every suggested question is read by Q as the same request as the English one, and in its own language.
for l in LANGS:
    for page, chips in UI[l]["chips"].items():
        for k, chip in enumerate(chips):
            en = UI["en"]["chips"][page][k]
            assert predict_intent(chip.lower()) == predict_intent(en.lower()), (l, chip)
            if l in OWN:
                assert predict_lang(chip.lower()) == LANGS.index(l), (l, chip, LANGS[predict_lang(chip.lower())])
# Every language with texts of its own, asked its own "explain this model" and "what is in my vaults?": the kernel
# reads each as that request, in that language, and answers in it.
for _l in LANGS:
    if _l != "en" and _l in OWN:
        ASKS.append(((2, 1, 1, 0, 0, 0, 0, 0), UI[_l]["chips"][2][0].lower()))
        ASKS.append(((3, 1, 1, 0, 0, 0, 0, 0), UI[_l]["chips"][3][1].lower()))
vectors = []
for nums, words, *hint in ASKS:
    page, level, signed, principal, consent, amount, limit, tainted = nums
    req = "1 " + " ".join(map(str, nums + tuple(hint))) + "\n" + words
    i = predict_intent(words)
    a = predict_judge(i, *nums)
    name = predict_name(words)
    lg = predict_lang(words, *hint)
    t = T[LANGS[lg]]
    vectors.append((req, f"{a} {i} {1 if LANGS[lg] in MACHINE else 0} {lg}\n{name}\n{t['title'].get(i, t['title'][0])}\n{t['steps'][a]}\n" + predict_say(a, i, page, level, name, principal, amount, limit, lg)))
vectors.append(("2 0 0\nresearch-notes", "hologram.q-change/1\nact vault.new\nsubject research-notes\namount 0\n"))
vectors.append(("2 1 250\nQwen/Qwen3-0.6B", "hologram.q-change/1\nact model.run\nsubject Qwen/Qwen3-0.6B\namount 250\n"))
vectors.append(("2 1 250\nbad subject!", REFUSAL))
vectors.append(("x", REFUSAL))
long_words = "please explain " + "this model in detail " * 23
vectors.append(("1 2 1 1 0 0 0 0 0\n" + long_words, f"0 1 0 0\nnew-vault\n{TITLE[1]}\n{STEPS[0]}\n" + predict_say(0, 1, 2, 1, "new-vault")))
for v in ((2, 3, 1, 98, 0), (3, 1, 1, 0, 1), (0, 0, 0, 0, 0), (2, 3, 1, 5, 1), (4, 2, 1, 1234567, 0)):
    vectors.append(("3 " + " ".join(map(str, v)) + "\n", view_lines(*v)))
for v in ((2, 3, 1, 98, 0, 2), (3, 1, 1, 0, 1, 11), (4, 2, 0, 0, 0, 15), (2, 3, 1, 500, 0, 7)):
    vectors.append(("3 " + " ".join(map(str, v)) + "\n", view_lines(*v)))
vectors.append((f"3 2 1 1 0 0 {len(LANGS)}\n", REFUSAL))
# Q's look, in each mode; a mode it has not is refused.
for _k in range(len(style_q.MODES)):
    vectors.append((f"4 {_k}\n", style_q.lines(_k)))
vectors.append((f"4 {len(style_q.MODES)}\n", REFUSAL))
vectors.append(("4\n", REFUSAL))
for _k, _t in enumerate(style_q.parts()):
    vectors.append((f"5 {_k}\n", _t))
vectors.append((f"5 {len(style_q.parts())}\n", REFUSAL))
# A fact from a file: kept only when it names its source, the source is unchanged, the range is inside it and the quote
# is that range's text exactly.
_K1, _K2 = "ab" * 32, "cd" * 32
def _fact(begin, stop, length, recorded, current, quote, text):
    return f"6 {begin} {stop} {length} {len(quote.encode())}\n{recorded}{current}{quote}{text}"
for (_args, _a) in [
    ((10, 21, 400, _K1, _K1, "the cat sat", "the cat sat"), 0),     # exact
    ((10, 22, 400, _K1, _K1, "the cat sat", "the cat sat "), 3),    # range one too long: its text differs
    ((10, 20, 400, _K1, _K1, "the cat sat", "the cat sa"), 3),      # range one too short
    ((10, 10, 400, _K1, _K1, "", ""), 3),                           # empty quote
    ((395, 406, 400, _K1, _K1, "the cat sat", "the cat sat"), 2),   # past the end
    ((10, 21, 400, _K1, _K2, "the cat sat", "the cat sat"), 4),     # the source changed
    ((10, 21, 400, "0" * 64, "0" * 64, "the cat sat", "the cat sat"), 1),  # no source
    ((10, 21, 400, _K1, _K1, "the cat sat", "the dog sat"), 3),     # misquoted
    ((10, 21, 400, _K1, _K1, "the Cat sat", "the cat sat"), 3),     # no folding
]:
    vectors.append((_fact(*_args), f"{_a} {FACT_ANSWERS[_a]}\n"))
vectors.append(("6 10 21 400\n", REFUSAL))
# Whether a question asks why Q thinks something, in its language or in English; and the fact words in each language.
for _k, _l in enumerate(LANGS):
    _p = why_phrases(_k)[0]
    vectors.append((f"7 {_k}\n{_p} the meeting is on thursday", "1\n"))
    vectors.append((f"8 {_k}\n", facts_lines(_k)))
vectors.append(("7 0\nwhy is the meeting on thursday", "1\n"))
vectors.append(("7 0\nwhat is on this page", "0\n"))
vectors.append((f"7 {len(LANGS)}\nwhy", REFUSAL))
vectors.append((f"8 {len(LANGS)}\n", REFUSAL))
# The question card's words in each language (request 9), and a language Q does not have refused.
for _k in range(len(LANGS)):
    vectors.append((f"9 {_k}\n", choice_lines(_k)))
vectors.append((f"9 {len(LANGS)}\n", REFUSAL))
vectors.append(("9\n", REFUSAL))
vectors.append((f"1 2 1 1 0 0 0 0 0 {len(LANGS)}\nexplain", REFUSAL))
vectors.append(("1 2 1 1 0 0 0 0 0\n" + "a" * 1100, REFUSAL))
vectors.append(("1 2 1 1\nexplain", REFUSAL))

# Q's acceptance vectors, each request with the word "q" in front: the agent kernel's application lists these first.
vec_src = "rest"
for req, resp in reversed(vectors):
    vec_src = f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := {hx('q ' + req)}, response := {hx(resp)}}}) {vec_src})"
APP += ("definition{\n  name: qWithVectors,\n  parameters: [rest : (List Foundation.View.Text.V1.Model::AcceptanceVector)],\n"
        f"  result: (List Foundation.View.Text.V1.Model::AcceptanceVector),\n  body: {vec_src}\n}}\n\n")
# Whether a request is Q's: it starts with "q ". Only such a request may pass the agent kernel's 112-byte bound.
APP += """definition{
  name: qIsQ,
  parameters: [value : Bytes],
  result: Bool,
  body: (match (byteAt value 0)
    | Option.none => false
    | Option.some c => (if (c =? 113) then (match (byteAt value 1)
      | Option.none => false
      | Option.some d => (d =? 32)) else false)),
  axioms: [Quot.sound, propext]
}

"""
APP += "\\end{semanticmodule}\n\\end{lexlean}\n"

# Every view, in every language, fits the agent kernel's 4,096-byte answer.
for _k, _l in enumerate(LANGS):
    for _page in range(8):
        _n = len(view_lines(_page, 3, 1, 123456789, 0, _k).encode("utf-8"))
        assert _n <= 4096, (_l, "view is", _n, "bytes; at most 4096")
if "--check" in sys.argv:
    print("checked", len(vectors), "vectors; languages with texts:", ", ".join(l for l in LANGS if l in OWN))
    raise SystemExit(0)
for name, text in (("HolospaceQ", QHUB), ("HolospaceQProofs", proofs), ("HolospaceQText", APP)):
    (ROOT / f"{name}.lex.tex").write_text(text, encoding="utf-8", newline="\n")
print("wrote", len(vectors), "vectors")
