#!/usr/bin/env python3
"""Writes qhub/app/src/{QHub,QHubProofs,App}.lex.tex: Q on holohub.io as one LexLean kernel.

A writing aid, not a second source: the .lex.tex it writes is the model, and prism-code checks, proves and builds
that. It exists because LexLean takes text only as hex bytes, so Q's sentences are kept here as words and written out
as hex. The acceptance vectors' responses are this script's prediction; `prism-code build` replays each against the
model and refuses the build on any difference, so a wrong prediction fails loudly and never decides anything.

Run from the repository root: python qhub/tools/gen_qhub.py
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1] / "app" / "src"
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
PAGES = ["Home", "Models", "Model", "Storage", "Vault", "Compute", "Other"]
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

IN_RANGE = (f"(((((((({f('intent')} <? 6) && ({f('page')} <? 7)) && ({f('level')} <? 4)) && ({f('signed')} <? 2)) && "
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
    (f"({f('intent')} =? (qIntentVaultNew))", f"(if {PERSON_YES} then (qAnswerDone) else (qAnswerDraft))"),
    (f"({f('intent')} =? (qIntentRun))",
     f"(if {PERSON_YES} then (qAnswerDone) else (if ({f('level')} =? (qLevelOwn)) then (if ({f('amount')} <=? {f('limit')}) then "
     f"(if ({f('tainted')} =? 0) then (qAnswerDone) else (qAnswerDraft)) else (qAnswerOverLimit)) else (qAnswerDraft)))"),
    (f"({f('level')} <? (qLevelOwn))", "(qAnswerAboveLevel)"),
], f"(if {PERSON_YES} then (qAnswerDone) else (qAnswerDraft))")

QHUB = ("\\begin{lexlean}{QHub}\n" + HEAD + "\\title{Text application model}\n\\begin{semanticmodule}\n" + CONSTS_SRC + STRUCT +
        f"definition{{\n  name: qInRange,\n  parameters: [r : QRequest],\n  result: Bool,\n  body: {IN_RANGE}\n}}\n\n"
        f"definition{{\n  name: qWrongPage,\n  parameters: [r : QRequest],\n  result: Bool,\n  body: {WRONG_PAGE}\n}}\n\n"
        f"definition{{\n  name: qJudgeIn,\n  parameters: [r : QRequest],\n  result: Nat,\n  body: {JUDGE_IN}\n}}\n\n"
        "definition{\n  name: qJudge,\n  parameters: [r : QRequest],\n  result: Nat,\n  body: (if (qInRange r) then (qJudgeIn r) else (qAnswerInvalid))\n}\n"
        "\\end{semanticmodule}\n\\end{lexlean}\n")

# ------------------------------------------------------------------ the guarantees: QHubProofs
J = "(QHub::qJudge r)"
ACTS_ = f"({J} =? 2)"
NOT = lambda c: f"(if {c} then false else true)"
BREAKS = {
    "a_question_never_changes_anything": [f"({f('intent')} <? 2)", ACTS_],
    "nothing_acts_without_a_signed_prism_id": [f"({f('signed')} =? 0)", ACTS_],
    "nothing_acts_below_the_write_level": [f"({f('level')} <? 2)", ACTS_],
    "deleting_needs_the_own_level": [f"({f('intent')} =? 4)", f"({f('level')} <? 3)", ACTS_],
    "nothing_spends_past_the_limit_without_a_yes": [f"({f('consent')} =? 0)", f"({f('limit')} <? {f('amount')})", ACTS_],
    "words_from_untrusted_text_never_act_unasked": [f"({f('consent')} =? 0)", f"({f('tainted')} =? 1)", ACTS_],
    "an_agent_acts_alone_only_to_spend_within_its_limit": [f"({f('principal')} =? 1)", f"((({f('intent')} =? 2) || ({f('intent')} =? 4)) || ({f('intent')} =? 5))", ACTS_],
    "a_draft_or_a_deletion_waits_for_the_person": [f"(({f('intent')} =? 2) || ({f('intent')} =? 4))", f"({f('consent')} =? 0)", ACTS_],
}
DEFS = sorted([f"QHub::{c}" for c in consts] + ["QHub::qInRange", "QHub::qWrongPage", "QHub::qJudgeIn", "QHub::qJudge"])
proofs = "\\begin{lexlean}{QHubProofs}\n" + HEAD + "\\importmodule{QHub}\n\\title{Text application model}\n\\begin{semanticmodule}\n"
for name, cond in BREAKS.items():
    br = "breaks_" + name
    proofs += (f"definition{{\n  name: {br},\n  parameters: [r : QHub::QRequest],\n  result: Bool,\n  body: {fold('&&', ['(QHub::qInRange r)'] + cond)}\n}}\n\n"
               f"theorem{{\n  name: {name},\n  parameters: [r : QHub::QRequest],\n  statement: (({br} r) = false),\n"
               f"  proof: linear_arithmetic{{\n    definitions: [\n" + ",\n".join(f"      {d}" for d in DEFS + [br]) +
               "\n    ]\n  },\n  axioms: [Quot.sound, propext]\n}\n\n")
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
LEVEL_PHRASE = ["nothing on your behalf yet", "read and explain only", "draft changes you confirm", "act on their own within the limits you set"]
LEVEL_PHRASE_YOU = ["nothing on your behalf yet", "read and explain only", "draft changes you confirm", "act on my own within the limits you set"]
NEED_PHRASE = {2: "drafting changes", 3: "drafting changes", 4: "acting on its own", 5: "reading your own things"}
EXPLAIN = {
    0: "**HoloHub** is where you find, use and share open AI models, storage and compute.\n\n- **Models:** open models, each checked on this device as you fetch it\n- **Storage:** vaults that hold your files with any provider you choose\n- **Compute:** run a model and pay per use, within the limit you set\n\nOpen any of them and ask me about it.",
    1: "This is the list of **open models**. Each row is one model: its name, who made it, what it does and how often it is downloaded.\n\nType in the search field to narrow it, or open a model and ask me to explain it.",
    2: "**{0}** is a model by {1} for {2}.\n\n- **Size:** {4}\n- **Licence:** {3}\n- **Downloads:** {5}\n\nEvery file of it you fetch is checked on this device against its fingerprint before it is used. Ask me to run it, and I will, within the limit you set.",
    3: "This is **Storage**: vaults that hold your files with any provider you choose.\n\nEvery file is checked on this device when it is read back. Ask me to make you a new vault.",
    4: "**{0}** is a vault owned by {1}.\n\nIt holds {4}. Every file in it is checked on this device as it is read.",
    5: "This is **Compute**: run a model on a machine you choose and pay per use, within the limit you set.\n\nOpen a model and ask me to run it.",
    6: "**HoloHub** is where you find, use and share open AI models, storage and compute. Ask me about any page.",
}
SAY = {  # (intent, answer) -> parts
    (0, 0): ["I'm **Q**. I know what's on this page and what's yours on this device.\n\n- **Explain:** ask what anything here is\n- **Make:** ask me to set up a new vault\n- **Run:** ask me to run a model, within the limit you set\n\nAsk in your own words."],
    (2, 1): ["Here is a draft of a new vault named **", NAME, "**.\n\nIt is private to you and holds no files yet. Nothing is created until you confirm."],
    (2, 2): ["Done. Your vault **", NAME, "** is created and signed with your Prism ID on this device.\n\nYou can undo it below, or later from your changes."],
    (3, 1): ["Running **{0}** once costs **", MONEY_AMOUNT, "**. Confirm and I will approve it."],
    (3, 2): ["Approved: one run of **{0}** for **", MONEY_AMOUNT, "**. You have **", MONEY_AFTER, "** left today to spend without being asked.\n\nThe receipt is signed with your Prism ID and listed under your changes. Running models from this panel is not connected yet, so nothing was charged."],
    (3, 5): ["Running **{0}** costs **", MONEY_AMOUNT, "**, more than the **", MONEY_LEFT, "** you have left today to spend without being asked.\n\nConfirm to approve it once, or raise your limit."],
    (4, 1): ["Delete the vault **{0}**?\n\nI keep its earlier version, so you can undo this. Nothing is deleted until you confirm."],
    (4, 2): ["Deleted **{0}**. Its earlier version is kept, so you can undo this from your changes."],
    (5, 0): ["**Your vaults:** {8}."],
}
WRONG = {3: "Open a model or Compute first, then ask me to run it.", 4: "Open the vault you want to delete first, then ask me again."}
SIGN_IN = "That needs your **Prism ID**. Sign in on this device first: your key never leaves it."
INVALID = "Q could not read that request."
DRAFT = "Here is a draft. Nothing changes until you confirm."
DONE = "Done. It is signed with your Prism ID and listed under your changes."
TITLE = {0: "Getting started", 1: "Page inquiry", 2: "New vault", 3: "Running a model", 4: "Deleting a vault", 5: "Your vaults"}
STEPS = {0: "Read this page", 1: "Read this page, drafted a change", 2: "Checked your level, signed with your Prism ID", 3: "Looked for your Prism ID",
         4: "Checked what you let me do", 5: "Checked your limit", 6: "Read this page", 7: "Could not read the request"}


def parts_expr(parts):
    return app(*[("vname" if p is NAME else "(qMoney amount)" if p is MONEY_AMOUNT else "(qMoney limit)" if p is MONEY_LEFT else "(qMoney (prim subtract limit amount : Nat))" if p is MONEY_AFTER else hx(p)) for p in parts])


say_pairs = []
for (i, a), parts in SAY.items():
    say_pairs.append((f"((intent =? {i}) && (answer =? {a}))", parts_expr(parts)))
say_pairs.append(("(answer =? 1)", hx(DRAFT)))
say_pairs.append(("(answer =? 2)", hx(DONE)))
say_pairs.append(("(answer =? 3)", hx(SIGN_IN)))
above_you = chain([(f"(level =? {l})", hx(p)) for l, p in enumerate(LEVEL_PHRASE_YOU)], hx(LEVEL_PHRASE_YOU[0]))
above_agent = chain([(f"(level =? {l})", hx(p)) for l, p in enumerate(LEVEL_PHRASE)], hx(LEVEL_PHRASE[0]))
need = chain([(f"(intent =? {i})", hx(p)) for i, p in NEED_PHRASE.items()], hx("more"))
say_pairs.append(("((answer =? 4) && (principal =? 1))", app(hx("I can't do that for an agent. Agents have been let **"), above_agent, hx("**; this needs **"), need,
                                       hx("**.\n\nOnly the person can change what agents may do, signed with their Prism ID."))))
say_pairs.append(("(answer =? 4)", app(hx("I can't do that yet. You have let me **"), above_you, hx("**; this needs **"), need,
                                       hx("**.\n\nYou can change that from the level under the message box, signed with your Prism ID."))))
say_pairs.append(("((answer =? 6) && (intent =? 3))", hx(WRONG[3])))
say_pairs.append(("(answer =? 6)", hx(WRONG[4])))
say_pairs.append(("((answer =? 0) && (intent =? 1))", chain([(f"(page =? {p})", hx(t)) for p, t in EXPLAIN.items()], hx(EXPLAIN[6]))))
SAY_BODY = chain(say_pairs, hx(INVALID))
TITLE_BODY = chain([(f"(intent =? {i})", hx(t)) for i, t in TITLE.items()], hx(TITLE[0]))
STEPS_BODY = chain([(f"(answer =? {a})", hx(t)) for a, t in STEPS.items()], hx(STEPS[7]))

# The panel's own words, for the state it is in: the view word. One "key text" line each; the panel draws them as they are.
LEVEL_NAME = ["Off", "Read", "Write", "Own"]
LEVEL_SAY = ["Q answers nothing about your things.", "Q reads and explains. It changes nothing.", "Q drafts changes. You confirm each one.", "Q acts on its own within your limits. Deleting still asks you."]
CHIPS = {0: ["What is HoloHub?"], 1: ["Explain this page"], 2: ["Explain this model", "Run it"], 3: ["Make a new vault called research-notes", "What is in my vaults?"],
         4: ["Explain this vault", "Delete this vault"], 5: ["Explain this page"], 6: ["Explain this page"]}
VIEW_FIXED = ("empty How can I help?\nemptytext I know what's on this page and what's yours on this device. Ask, or ask me to do something.\n"
              "private Private to this device\n"
              "voice Talk to Q\nlistening Listening\nheard Thinking\nspeaking Speaking\nvoiceend End\nvoicehint Speak naturally. Interrupt me any time.\n"
              "voiceloading Getting my voice ready\n"
              "voicelocal I hear and speak on this device. Nothing you say leaves it.\n"
              "voiceinstall My voice runs on this device. It needs a one-time download of **{0} MB**, checked piece by piece, and then works offline.\nvoiceinstallyes Get voice\nvoicenotnow Not now\nvoicetype Type instead\n"
              "novoice My voice didn't open on this device, and I never send your voice anywhere. Type instead.\n")


def view_lines(page, level, signed, left, started):
    out = "placeholder " + ("Reply" if started else "How can I help with this page?") + "\n"
    out += "level " + (LEVEL_NAME[level] if signed else "Not signed in") + "\n"
    if signed and level == 3:
        out += f"levelsub {predict_money(left)} left today\n"
    out += "".join(f"chip {c}\n" for c in CHIPS.get(page, CHIPS[6]))
    out += VIEW_FIXED
    out += "".join(f"levelsay{i} {t}\n" for i, t in enumerate(LEVEL_SAY))
    return out


VIEW_BODY = app(
    "(if (started =? 1) then " + hx("placeholder Reply\n") + " else " + hx("placeholder How can I help with this page?\n") + ")",
    "(if (signed =? 1) then " + app(hx("level "), chain([(f"(level =? {l})", hx(n)) for l, n in enumerate(LEVEL_NAME)], hx("Off")), hx("\n")) + " else " + hx("level Not signed in\n") + ")",
    "(if ((signed =? 1) && (level =? 3)) then " + app(hx("levelsub "), "(qMoney left)", hx(" left today\n")) + " else 0x)",
    chain([(f"(page =? {p})", hx("".join(f"chip {c}\n" for c in cs))) for p, cs in CHIPS.items()], hx("".join(f"chip {c}\n" for c in CHIPS[6]))),
    hx(VIEW_FIXED + "".join(f"levelsay{i} {t}\n" for i, t in enumerate(LEVEL_SAY))),
)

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
          "удали", "удалить", "删除", "刪除", "削除", "삭제", "हटा", "मिटा", "احذف", "حذف"]
W_VAULT = ["vault", "bucket", "storage", "bóveda", "boveda", "almacenamiento", "coffre", "stockage", "tresor", "speicher",
         "cofre", "armazenamento", "caveau", "archiviazione", "хранилищ", "保险库", "保險庫", "保管庫", "보관함", "वॉल्ट", "خزنة", "خزائن"]
W_THIS = ["this", "este", "esta", "esto", "cette", "cet ", "ce ", "dies", "questo", "questa", "это", "этот", "эту", "这", "這",
        "これ", "この", "이것", "이 ", "यह", "इस", "هذا", "هذه"]
W_NEW = ["new", "create", "make", "draft", "add", "set up", "open a", "nuev", "crea", "nouve", "crée", "neu", "erstell",
       "novo", "nova", "cria", "nuov", "нов", "созда", "新", "作成", "作って", "새", "만들", "नया", "बना", "جديد", "أنشئ", "انشئ"]
W_MINE = ["my vault", "my bucket", "my storage", "what do i have", "mi bóveda", "mis bóvedas", "qué tengo", "que tengo",
        "mon coffre", "mes coffres", "qu'est-ce que j'ai", "mein tresor", "meine tresore", "was habe ich", "meu cofre",
        "meus cofres", "o que eu tenho", "mio caveau", "cosa ho", "мои хранилищ", "моё хранилищ", "мое хранилищ",
        "что у меня", "我的保险库", "我的保險庫", "私の保管庫", "내 보관함", "मेरे वॉल्ट", "मेरा वॉल्ट", "خزنتي", "خزائني"]
W_RUN = ["run", "try it", "try this", "use it", "use this", "start a job", "ejecut", "ejecút", "pruéba", "prueba", "lancer", "lance-le",
       "exécute", "essaie", "starte", "ausführ", "probier", "executa", "experimenta", "esegui", "prova", "запусти",
       "попробуй", "运行", "運行", "试", "試", "実行", "실행", "돌려", "चलाओ", "चलाएं", "شغّل", "شغل", "جرّب", "جرب"]
W_EXPLAIN = ["explain", "what", "tell me", "about", "summar", "describe", "how", "?", "explica", "qué es", "que es",
           "cuéntame", "describ", "explique", "qu'est-ce", "c'est quoi", "décri", "erklär", "was ist", "beschreib",
           "o que é", "descrev", "spiega", "cos'è", "cosa è", "descrivi", "объясни", "что это", "что такое", "расскажи",
           "опиши", "解释", "解釋", "是什么", "是什麼", "介绍", "介紹", "説明", "とは", "何", "설명", "뭐", "무엇", "समझा",
           "क्या है", "बताओ", "बताइए", "اشرح", "ما هو", "ما هي", "？", "¿", "؟"]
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
BY_FIRST = {}
for k, g in enumerate(GROUPS):
    for w in g:
        b = w.encode("utf-8")
        BY_FIRST.setdefault(b[0], []).append((b, k))


def seen(k):
    return f"(0 <? (prim remainder (prim quotient m {WEIGHT(k)} 0 : Nat) 65536 0 : Nat))"


def any_of(g):
    return seen(GROUP_OF(g))


INTENT_BODY = chain([(fold("&&", [any_of(g) for g in groups]), str(i)) for i, groups in RULES], "0")
HITS_BODY = chain([(f"(c =? {first})", fold("+", [f"(if (qMatchAt s i {hx(b)} 0 {len(b)}) then {WEIGHT(k)} else 0)" for b, k in words]))
                   for first, words in sorted(BY_FIRST.items())], "0")

FOUND = lambda needle: f"(qFindFrom s start {hx(needle)} (Foundation.Bytes::byteLength s))"
VNAME_BODY = (f"(match {FOUND('called ')} | Option.some i => (qOrDefault (qNameRun s i 0 41)) | Option.none => "
              f"(match {FOUND('named ')} | Option.some i => (qOrDefault (qNameRun s i 0 41)) | Option.none => {hx('new-vault')}))")

# A change record: the bytes the Prism ID signs. act 0 vault.new, 1 model.run, 2 vault.delete.
ACTS = ["vault.new", "model.run", "vault.delete"]
RECORD_BODY = app(hx("hologram.q-change/1\nact "), chain([(f"(act =? {i})", hx(a)) for i, a in enumerate(ACTS)], hx("none")),
                  hx("\nsubject "), "subject", hx("\namount "), "(digitsOf amount 19)", hx("\n"))

APP = "\\begin{lexlean}{App}\n" + HEAD + "\\importmodule{Foundation.View.Text.V1.Model}\n\\importmodule{Foundation.Bytes}\n\\importmodule{QHub}\n\\title{Text application model}\n\\begin{semanticmodule}\n"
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
APP += f"definition{{\n  name: qHitsAt,\n  parameters: [s : Bytes, i : Nat, c : Nat],\n  result: Nat,\n  body: {HITS_BODY}\n}}\n\n"
APP += """definition{
  name: qTally,
  parameters: [s : Bytes, i : Nat, fuel : Nat, m : Nat],
  result: Nat,
  body: (match fuel
    | Nat.zero => m
    | Nat.succ rest => (match (byteAt s i)
      | Option.none => m
      | Option.some c => (qTally s (i + 1) rest (m + (qHitsAt s i (lowerOf c)))))),
  axioms: [Quot.sound, propext],
  recursive_argument: fuel
}

"""
APP += f"definition{{\n  name: qIntentOfTally,\n  parameters: [m : Nat],\n  result: Nat,\n  body: {INTENT_BODY}\n}}\n\n"
APP += "definition{\n  name: qIntentOf,\n  parameters: [s : Bytes, start : Nat],\n  result: Nat,\n  body: (qIntentOfTally (qTally s start (Foundation.Bytes::byteLength s) 0)),\n  axioms: [Quot.sound, propext]\n}\n\n"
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
APP += f"definition{{\n  name: qSay,\n  parameters: [answer : Nat, intent : Nat, page : Nat, level : Nat, principal : Nat, amount : Nat, limit : Nat, vname : Bytes],\n  result: Bytes,\n  body: {SAY_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qTitle,\n  parameters: [intent : Nat],\n  result: Bytes,\n  body: {TITLE_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qSteps,\n  parameters: [answer : Nat],\n  result: Bytes,\n  body: {STEPS_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qView,\n  parameters: [page : Nat, level : Nat, signed : Nat, left : Nat, started : Nat],\n  result: Bytes,\n  body: {VIEW_BODY}\n}}\n\n"
APP += f"definition{{\n  name: qRecord,\n  parameters: [act : Nat, subject : Bytes, amount : Nat],\n  result: Bytes,\n  body: {RECORD_BODY},\n  axioms: [Quot.sound, propext]\n}}\n\n"
APP += """definition{
  name: qRequestOf,
  parameters: [intent : Nat, ns : (List Nat)],
  result: QHub::QRequest,
  body: (record QHub::QRequest {intent := intent, page := (nthN ns 1), level := (nthN ns 2), signed := (nthN ns 3), principal := (nthN ns 4), consent := (nthN ns 5), amount := (nthN ns 6), limit := (nthN ns 7), tainted := (nthN ns 8)})
}

definition{
  name: qAskWith,
  parameters: [s : Bytes, ns : (List Nat), start : Nat, i : Nat, v : Nat, n : Bytes],
  result: Bytes,
  body: (prim append (prim append (prim append (prim append (digitByte v) 0x20 : Bytes) (digitByte i) : Bytes) (prim append 0x0a (prim append n 0x0a : Bytes) : Bytes) : Bytes) (prim append (prim append (prim append (qTitle i) 0x0a : Bytes) (prim append (qSteps v) 0x0a : Bytes) : Bytes) (qSay v i (nthN ns 1) (nthN ns 2) (nthN ns 4) (nthN ns 6) (nthN ns 7) n) : Bytes) : Bytes),
  axioms: [Quot.sound, propext]
}

definition{
  name: qAskI,
  parameters: [s : Bytes, ns : (List Nat), start : Nat, i : Nat],
  result: Bytes,
  body: (qAskWith s ns start i (QHub::qJudge (qRequestOf i ns)) (qVaultName s start)),
  axioms: [Quot.sound, propext]
}

definition{
  name: qAsk,
  parameters: [s : Bytes, ns : (List Nat), start : Nat],
  result: Bytes,
  body: (qAskI s ns start (qIntentOf s start)),
  axioms: [Quot.sound, propext]
}

definition{name: refusal, parameters: [], result: Bytes, body: %s, executable: true}

definition{
  name: qWord,
  parameters: [s : Bytes, ns : (List Nat), start : Nat, len : Nat],
  result: Bytes,
  body: (if (((nthN ns 0) =? 1) && ((countN ns) =? 9)) then (qAsk s ns start) else (if (((((nthN ns 0) =? 2) && ((countN ns) =? 3)) && ((nthN ns 1) <? 3)) && ((start <? len) && (((prim subtract len start : Nat) <=? 96) && (qSubjectOk s start len)))) then (qRecord (nthN ns 1) (qSubjectRun s start len) (nthN ns 2)) else (if (((nthN ns 0) =? 3) && ((countN ns) =? 6)) then (qView (nthN ns 1) (nthN ns 2) (nthN ns 3) (nthN ns 4) (nthN ns 5)) else (refusal)))),
  axioms: [Quot.sound, propext]
}

definition{
  name: dispatch,
  parameters: [request : Bytes],
  result: Bytes,
  body: (if (((Foundation.Bytes::byteLength request) <=? (requestMost)) && (numbersText request 0 0 (lineEnd request 0 (Foundation.Bytes::byteLength request)))) then (qWord request (parseNums request 0 0 false (lineEnd request 0 (Foundation.Bytes::byteLength request))) ((lineEnd request 0 (Foundation.Bytes::byteLength request)) + 1) (Foundation.Bytes::byteLength request)) else (refusal)),
  axioms: [Quot.sound, propext]
}

""" % hx("refused: a request to Q is a line of numbers, a new line, then the words")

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
    if i == 2: return 2 if yes else 1
    if i == 3:
        if yes: return 2
        if level == 3: return (2 if tainted == 0 else 1) if amount <= limit else 5
        return 1
    if level < 3: return 4
    return 2 if yes else 1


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


def predict_say(a, i, page, level, name, principal=0, amount=0, limit=0):
    if (i, a) in SAY:
        return "".join(name if p is NAME else predict_money(amount) if p is MONEY_AMOUNT else predict_money(limit) if p is MONEY_LEFT else predict_money(max(0, limit - amount)) if p is MONEY_AFTER else p for p in SAY[(i, a)])
    if a == 1: return DRAFT
    if a == 2: return DONE
    if a == 3: return SIGN_IN
    if a == 4 and principal == 1: return f"I can't do that for an agent. Agents have been let **{LEVEL_PHRASE[level]}**; this needs **{NEED_PHRASE.get(i, 'more')}**.\n\nOnly the person can change what agents may do, signed with their Prism ID."
    if a == 4: return f"I can't do that yet. You have let me **{LEVEL_PHRASE_YOU[level]}**; this needs **{NEED_PHRASE.get(i, 'more')}**.\n\nYou can change that from the level under the message box, signed with your Prism ID."
    if a == 6: return WRONG[3] if i == 3 else WRONG[4]
    if a == 0 and i == 1: return EXPLAIN.get(page, EXPLAIN[6])
    return INVALID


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
]
vectors = []
for nums, words in ASKS:
    page, level, signed, principal, consent, amount, limit, tainted = nums
    req = "1 " + " ".join(map(str, nums)) + "\n" + words
    i = predict_intent(words)
    a = predict_judge(i, *nums)
    name = predict_name(words)
    vectors.append((req, f"{a} {i}\n{name}\n{TITLE.get(i, TITLE[0])}\n{STEPS[a]}\n" + predict_say(a, i, page, level, name, principal, amount, limit)))
vectors.append(("2 0 0\nresearch-notes", "hologram.q-change/1\nact vault.new\nsubject research-notes\namount 0\n"))
vectors.append(("2 1 250\nQwen/Qwen3-0.6B", "hologram.q-change/1\nact model.run\nsubject Qwen/Qwen3-0.6B\namount 250\n"))
vectors.append(("2 1 250\nbad subject!", REFUSAL))
vectors.append(("x", REFUSAL))
long_words = "please explain " + "this model in detail " * 23
vectors.append(("1 2 1 1 0 0 0 0 0\n" + long_words, f"0 1\nnew-vault\n{TITLE[1]}\n{STEPS[0]}\n" + predict_say(0, 1, 2, 1, "new-vault")))
for v in ((2, 3, 1, 98, 0), (3, 1, 1, 0, 1), (0, 0, 0, 0, 0), (2, 3, 1, 5, 1), (4, 2, 1, 1234567, 0)):
    vectors.append(("3 " + " ".join(map(str, v)) + "\n", view_lines(*v)))
vectors.append(("1 2 1 1 0 0 0 0 0\n" + "a" * 1100, REFUSAL))
vectors.append(("1 2 1 1\nexplain", REFUSAL))

vec_src = "(nil Foundation.View.Text.V1.Model::AcceptanceVector)"
for req, resp in reversed(vectors):
    vec_src = f"(cons (record Foundation.View.Text.V1.Model::AcceptanceVector {{request := {hx(req)}, response := {hx(resp)}}}) {vec_src})"
APP += ("definition{\n  name: application,\n  parameters: [],\n  result: Foundation.View.Text.V1.Model::TextApplication,\n  body: (record Foundation.View.Text.V1.Model::TextApplication "
        "{profile := \"prismpm/text-application/1\", name := \"holohub-q-kernel\", cargoName := \"prism-holohub-q-kernel\", cargoVersion := \"0.1.0\", "
        "cargoDescription := \"Q on holohub.io: what the person asked, whether Q may do it at the level and limits they signed, and the words Q answers with.\", "
        "cargoRepository := \"\", cargoHomepage := \"\", libraryRoots := (cons \"PrismHolohubQ.App.dispatch\" (nil String)), "
        f"acceptanceVectors := {vec_src}, entryRoot := \"PrismHolohubQ.App.dispatch\", coreContract := \"hologram:guest/core-wasm@1\", "
        "requestMaximum := (4096 : UInt32), responseMaximum := (4096 : UInt32), guestAllocationMaximum := (4096 : UInt32), capabilitiesEmpty := true, fatArchive := true, "
        "primaryLayer := (0 : UInt8), viewLayer := (1 : UInt8), view := (record Foundation.View.Text.V1.Model::TextView {title := \"holohub-q-kernel\", heading := \"holohub-q-kernel\", "
        "inputLabel := \"Request\", submitLabel := \"Send\", outputLabel := \"Response\", inputError := \"Invalid request\", responseError := \"Invalid response\"})})\n}\n")
APP += "\\end{semanticmodule}\n\\end{lexlean}\n"

for name, text in (("QHub", QHUB), ("QHubProofs", proofs), ("App", APP)):
    (ROOT / f"{name}.lex.tex").write_text(text, encoding="utf-8", newline="\n")
print("wrote", len(vectors), "vectors")
