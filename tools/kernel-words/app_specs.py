"""Writes the seven words of an Electron app's grant (HK-984 to HK-990) and checks them before anything is rendered.

An app's grant was first one wide rule table (`app <act> <origin> <room> <path> <dialogs> <external> <channel>`). Its
proofs did not finish: `linear_arithmetic` splits every branch left in the goal, so its work grows with the product of
the field sizes (7,680 requests). The capabilities are independent, so it is seven narrow words, each stating only the
facts its answer depends on (agreed with the LexLean coordinator, 2026-12-06):

  appwindow <origin> <room>        appdialog <op> <dialogs>       appfile <op> <path>
  appfetch <origin>                appexternal <external>         appipc <channel>
  appapi <api>

Their answers are one closed list, the reasons of HolospaceAppReasons.lex.tex, and each word proves its codes are that
list's. The host's step from a request to its word is the one step not proved: it is a table here (DISPATCH, written to
hosts/web/test/specs/app-dispatch.json for electron/decide.mjs), held to the wide table on all 7,680 requests below.
Usage: app_specs.py <repo> (writes hosts/web/test/specs/app*.json)
"""
import itertools, json, sys
from kgen import K

REASONS = ["allow", "undeclaredRoot", "pathEscapesRoot", "undeclaredOrigin", "undeclaredChannel", "dialogsNotDeclared", "externalNotDeclared", "tooManyWindows", "notSupported", "deniedRoot", "notGrantedToWindow"]
APIS = ["sendSync", "protocol", "autoUpdater", "tray", "globalShortcut", "menu", "singleInstance", "nativeAddon", "remoteInvoke", "nativeCommand", "sidecar", "sql", "autostart", "deepLink", "positioner"]
ORIGIN = ["self", "declared", "undeclared", "none"]
PATH = ["root", "pick", "escape", "denied", "outside", "none"]

# Each word is a root LexLean projects to Rust (docs/prompts/TAURI-GPUI-PROMPT.md 6.3), so a native host links the proved
# decision instead of a copy of it: the judge, labels in and a reason's code out, needs no heap; the dispatch reads the
# request line, so it allocates, and counts past a field, so it may overflow.
PRODUCTION = {"judge": {"effects": [], "targets": ["rust-core", "rust-std"]}, "dispatch": {"effects": ["allocation", "overflow"], "targets": ["rust-std"]}}

def w(**kv): return [{"field": f, "op": "is", "value": v} for f, v in kv.items()]
def says(kind, when, then): return f"{kind} when " + " and ".join(f"{c['field']} is {c['value']}" for c in when) + f" then {then}"

def word(name, hk, title, purpose, fields, rules, otherwise, otherwise_why, props, examples):
    used = sorted({r[1] for r in rules} | {otherwise}, key=REASONS.index)
    return {"schema": "holospace/kernel-spec/1", "actors": [], "limits": {}, "meanings": {}, "name": f"holospace-{name}", "title": f"{title} ({hk})", "word": name, "purpose": purpose,
            "reasons": {"module": "HolospaceAppReasons", "prefix": "appReason", "codes": REASONS}, "vectors": "all",
            "fields": fields, "outcomes": used,
            "rules": [{"id": f"REQ-{i:03d}", "says": says("when", c, t)[5:], "then": t, "when": c, "why": why} for i, (c, t, why) in enumerate(rules, 1)],
            "otherwise": otherwise, "otherwiseWhy": otherwise_why,
            "properties": [{"id": f"INV-{i:03d}", "kind": k, "says": says(k, c, t), "then": t, "when": c, "why": why} for i, (k, c, t, why) in enumerate(props, 1)],
            "examples": [{"request": q, "response": a} for q, a in examples], "production": PRODUCTION}

F = lambda name, values, means: {"kind": "choice", "name": name, "values": values, "means": means}
WORDS = [
    word("appwindow", "HK-984", "Electron app window", "given the host's labels for the window's origin (self, declared, undeclared or none, from the grant's origins) and its room (from the count of open windows against the grant's windows), both computed by hosts/web/electron/decide.mjs, decide whether an Electron app in a tab may open the window: only on its own files or a declared origin, and only with room",
         [F("origin", ORIGIN, "the origin the window would load: the app's own files, one its grant declares, one it does not, or none"), F("room", ["yes", "no"], "whether fewer of the app's windows are open than its grant allows")],
         [(w(origin="undeclared"), "undeclaredOrigin", "a window only on the app's own files or a declared origin"), (w(origin="none"), "undeclaredOrigin", "a window with no origin is not one the grant declares"), (w(room="no"), "tooManyWindows", "no more windows than the grant allows")],
         "allow", "a window on its own files or a declared origin, with room, opens",
         [("never", w(room="no"), "allow", "never more windows than the grant allows"), ("never", w(origin="undeclared"), "allow", "never a window on an undeclared origin"), ("never", w(origin="none"), "allow", "never a window with no origin"),
          ("always", w(origin="self", room="yes"), "allow", "the minimal grant reaches this word: an app's own window, with room, always opens, so an app with no grant runs unchanged"),
          ("always", w(origin="declared", room="yes"), "allow", "a window on a declared origin, with room, always opens")],
         [("self yes", "allow"), ("undeclared yes", "undeclaredOrigin"), ("self no", "tooManyWindows")]),
    word("appdialog", "HK-985", "Electron app dialog", "given the host's label for whether the grant declares dialogs (from the grant, by hosts/web/electron/decide.mjs), decide whether an Electron app in a tab may show an open or save dialog: only when it does",
         [F("op", ["open", "save"], "the dialog: open or save"), F("dialogs", ["yes", "no"], "whether the grant declares dialogs")],
         [(w(dialogs="no"), "dialogsNotDeclared", "no dialog without the grant's dialogs")], "allow", "a dialog, when the grant declares dialogs",
         [("never", w(dialogs="no"), "allow", "the minimal grant reaches this word: with no dialogs declared, no dialog is ever shown"), ("always", w(op="save", dialogs="yes"), "allow", "a declared save dialog always shows"), ("always", w(op="open", dialogs="yes"), "allow", "a declared open dialog always shows")],
         [("open yes", "allow"), ("save no", "dialogsNotDeclared")]),
    word("appfile", "HK-986", "Electron app file", "given the host's label for a path (root, pick, escape, outside or none), computed by hosts/web/electron/decide.mjs's normalisePath and the grant's roots and the person's picks in JavaScript, not proved here, decide whether an Electron app in a tab may read or write a file of the person's: only for a path labelled root or pick, never one labelled escape",
         [F("op", ["read", "write"], "a read or a write"), F("path", PATH, "the path, normalised as HK-21 does: under a declared root, picked by the person in a dialog this run, climbing out of a root, under a denied scope, under neither, or none")],
         [(w(path="escape"), "pathEscapesRoot", "a path that climbs out of its root is refused as such"), (w(path="denied"), "deniedRoot", "a path under a denied scope is refused, whatever root or pick holds it (deny before allow, as Tauri's scopes are)"), (w(path="root"), "allow", "a declared root"), (w(path="pick"), "allow", "a path the person picked")],
         "undeclaredRoot", "anywhere else is refused",
         [("never", w(path="outside"), "allow", "the minimal grant reaches this word: with no root and no pick, no file is ever read or written"), ("never", w(path="none"), "allow", "never a file with no path"), ("never", w(path="escape"), "allow", "never a path that climbs out of its root"), ("never", w(path="denied"), "allow", "never a path under a denied scope"),
          ("always", w(op="write", path="pick"), "allow", "a path the person picked can always be written"), ("always", w(op="read", path="root"), "allow", "a declared root can always be read")],
         [("read root", "allow"), ("write outside", "undeclaredRoot"), ("write escape", "pathEscapesRoot"), ("read denied", "deniedRoot")]),
    word("appfetch", "HK-987", "Electron app fetch", "given the host's label for an origin (self, declared, undeclared or none, from the grant's origins, by hosts/web/electron/decide.mjs), decide whether an Electron app's main process in a tab may fetch from it: only one labelled declared",
         [F("origin", ORIGIN, "the origin fetched from: the app's own files, one its grant declares, one it does not, or none")],
         [(w(origin="declared"), "allow", "a declared origin")], "undeclaredOrigin", "any other origin, the app's own files included, is refused",
         [("never", w(origin="self"), "allow", "the minimal grant reaches this word: its own origin is for windows, never for fetches"), ("never", w(origin="undeclared"), "allow", "never an undeclared origin"), ("never", w(origin="none"), "allow", "never a fetch with no origin"), ("always", w(origin="declared"), "allow", "a declared origin can always be fetched")],
         [("declared", "allow"), ("self", "undeclaredOrigin")]),
    word("appexternal", "HK-988", "Electron app link out", "given the host's label for whether the grant declares links out (by hosts/web/electron/decide.mjs), decide whether an Electron app in a tab may open a link outside it: only when it does",
         [F("external", ["yes", "no"], "whether the grant declares links out")],
         [(w(external="yes"), "allow", "a declared link out")], "externalNotDeclared", "no link out without the grant's external",
         [("never", w(external="no"), "allow", "the minimal grant reaches this word: with no links out declared, none is ever opened"), ("always", w(external="yes"), "allow", "a declared link out always opens")],
         [("yes", "allow"), ("no", "externalNotDeclared")]),
    word("appipc", "HK-989", "Electron app ipc", "given the host's label for an ipc channel (declared, undeclared or none, from the grant's channels, by hosts/web/electron/decide.mjs), decide whether a message between an Electron app's windows and its main process in a tab may pass: only on one labelled declared",
         [F("channel", ["declared", "otherWindow", "undeclared", "none"], "the channel: one the grant declares for this window, one it declares only for other windows, one it does not, or none")],
         [(w(channel="declared"), "allow", "a declared channel"), (w(channel="otherWindow"), "notGrantedToWindow", "a channel the grant gives other windows only is refused to this one")], "undeclaredChannel", "any other channel is refused",
         [("never", w(channel="undeclared"), "allow", "the minimal grant reaches this word: with no channels declared, no ipc message ever passes"), ("never", w(channel="none"), "allow", "never ipc on no channel"), ("never", w(channel="otherWindow"), "allow", "never a channel the window's capability does not name"), ("always", w(channel="declared"), "allow", "a declared channel always passes")],
         [("declared", "allow"), ("undeclared", "undeclaredChannel"), ("otherWindow", "notGrantedToWindow")]),
    word("appapi", "HK-990", "Electron app feature a browser cannot give", "refuse by name each Electron or Tauri feature a browser cannot give: sendSync, custom protocols, autoUpdater, Tray, globalShortcut, native menus, the single-instance lock, native addons, a remote page invoking commands, an app's own native commands, sidecars, SQL, autostart, deep links and the positioner",
         [F("api", APIS, "the feature asked for")],
         [(w(api=a), "notSupported", f"{a} cannot be given in a browser") for a in APIS[:8]], "notSupported", "every other listed feature, Tauri's native-only ones, is refused by name as well. They have no rule of their own: LexLean 0.4.3's linear_arithmetic proves a judge of at most twelve branches, and Electron's eight are kept as main certified them",
         [("always", w(api=a), "notSupported", f"{a} is always refused by name, under any grant, the minimal one included") for a in APIS],
         [("tray", "notSupported"), ("nativeAddon", "notSupported")]),
]

# The wide table, the reference the seven words are held to.
WIDE_FIELDS = [("act", ["windowOpen", "dialogOpen", "dialogSave", "fsRead", "fsWrite", "netFetch", "shellOpenExternal", "ipc"] + APIS), ("origin", ORIGIN), ("room", ["yes", "no"]), ("path", PATH), ("dialogs", ["yes", "no"]), ("external", ["yes", "no"]), ("channel", ["declared", "otherWindow", "undeclared", "none"])]
def wide(v):
    a = v["act"]
    if a == "windowOpen": return "undeclaredOrigin" if v["origin"] in ("undeclared", "none") else "tooManyWindows" if v["room"] == "no" else "allow"
    if a in ("dialogOpen", "dialogSave"): return "allow" if v["dialogs"] == "yes" else "dialogsNotDeclared"
    if a in ("fsRead", "fsWrite"): return {"escape": "pathEscapesRoot", "denied": "deniedRoot", "root": "allow", "pick": "allow"}.get(v["path"], "undeclaredRoot")
    if a == "netFetch": return "allow" if v["origin"] == "declared" else "undeclaredOrigin"
    if a == "shellOpenExternal": return "allow" if v["external"] == "yes" else "externalNotDeclared"
    if a == "ipc": return "allow" if v["channel"] == "declared" else "notGrantedToWindow" if v["channel"] == "otherWindow" else "undeclaredChannel"
    return "notSupported"

# The host's one unproved step: which word a request is put to, and with which facts in which order.
DISPATCH = {
    "windowOpen": ["appwindow", "origin", "room"], "dialogOpen": ["appdialog", "=open", "dialogs"], "dialogSave": ["appdialog", "=save", "dialogs"],
    "fsRead": ["appfile", "=read", "path"], "fsWrite": ["appfile", "=write", "path"], "netFetch": ["appfetch", "origin"],
    "shellOpenExternal": ["appexternal", "external"], "ipc": ["appipc", "channel"], **{a: ["appapi", f"={a}"] for a in APIS},
}
# What the minimal grant (an app with no `hologram` block) is, as facts: the host's other unproved step. No roots and
# no picks (picks need dialogs), no dialogs, no links out, no channels, and only the app's own origin declared.
MINIMAL = {"origin": ["self", "undeclared", "none"], "path": ["escape", "outside", "none"], "dialogs": ["no"], "external": ["no"], "channel": ["undeclared", "none"]}

def line(v):
    name, *facts = DISPATCH[v["act"]]
    return name, [f[1:] if f.startswith("=") else v[f] for f in facts]

if __name__ == "__main__":
    repo = sys.argv[1]
    ks = {s["word"]: K(s) for s in WORDS}
    for k in ks.values():
        names = [f["name"] for f in k.fields]
        assert set(k.s["outcomes"]) <= set(REASONS)
        for combo in itertools.product(*[f["values"] for f in k.fields]):
            v = dict(zip(names, combo)); a = k.judge(v)
            for p in k.s["properties"]:
                if all(v[c["field"]] == c["value"] for c in p["when"]):
                    assert (a != p["then"]) if p["kind"] == "never" else (a == p["then"]), (k.p, p["id"], combo, a)
        for e in k.s["examples"]: assert k.judge(dict(zip(names, e["request"].split()))) == e["response"], (k.p, e)
    n = 0
    for combo in itertools.product(*[vals for _, vals in WIDE_FIELDS]):
        v = dict(zip([f for f, _ in WIDE_FIELDS], combo)); name, facts = line(v); k = ks[name]
        got = k.judge(dict(zip([f["name"] for f in k.fields], facts)))
        assert got == wide(v), (combo, name, facts, got, wide(v)); n += 1
        # Under the minimal grant the words allow one thing only: the app's own window, with room.
        if all(v[f] in vals for f, vals in MINIMAL.items()):
            assert (got == "allow") == (v["act"] == "windowOpen" and v["origin"] == "self" and v["room"] == "yes"), ("minimal", combo, got)
    for s in WORDS: open(f"{repo}/hosts/web/test/specs/{s['word']}.json", "w", encoding="utf-8", newline="\n").write(json.dumps(s, separators=(",", ":"), ensure_ascii=False))
    open(f"{repo}/hosts/web/test/specs/app-dispatch.json", "w", encoding="utf-8", newline="\n").write(json.dumps({"schema": "holospace/app-dispatch/1", "reasons": REASONS, "dispatch": DISPATCH, "minimal": MINIMAL}, indent=1) + "\n")
    print(f"7 words; every guarantee holds on every request of its word; dispatch plus the words equal the wide table on all {n} requests")
