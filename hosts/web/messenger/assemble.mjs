// Assembles Messenger's page from Hologram-Technologies/holo-messenger (archived; MIT OR Apache-2.0, The UOR Foundation)
// into this folder, so that nothing is fetched from an outside site when the page starts. LOCAL TRIAL: not wired into
// the shell, not under the shell's content policy yet (see README.md, "Not done").
//   node hosts/web/messenger/assemble.mjs <path to a holo-messenger checkout at 7ccd3b2>
// What it carries, each checked as its source checks it:
//   view/            the client page, its style and script split into files, with the changes listed in PATCHES
//   view/emoji/      the emoji graphics
//   worker-runtime/  the prism-code runtime the page imports (prism-code 0.11.14 from npm, unchanged; kept, not refreshed)
//   model/compute/engine/<v>/      the uor-comms engine at the page's pin: every file's BLAKE3 against the manifest
//   app.holo         the proved rules holo, by the BLAKE3 and SHA-256 its publisher names
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// With no argument the page is assembled from the parts carried in this folder: no network and no second checkout.
// With a holo-messenger checkout the carried parts are refreshed from it and from their pins first.
const REFRESH = Boolean(process.argv[2]);
const src = resolve(process.argv[2] ?? "");
const mod = (p) => import(pathToFileURL(join(src, p)).href);
const RELAY = "https://relay.gethologram.ai";            // hosts/web/relay.mjs RELAY_DEFAULT
const STUN = "stun:stun.cloudflare.com:3478";            // hosts/web/relay.mjs STUN_DEFAULT
const HOLO_SITE = "https://hologram-technologies.github.io/holo-messenger/";

// Each change: what to find (exactly once), what to put, and the rule it serves.
// The search rule: a holo built by prism-code 0.11.14 from search-rule/ (model, ledger, scenarios), pinned by the BLAKE3 of its bytes.
const SEARCH_RULE = { blake3: "aa56282b52b29e3c407e04a268edfb784a39e2cea830095b3c9b0d21e5097e5a", built: "prism-code 0.11.14 build, canonical template" };
const SEARCH_JS = (await readFile(join(here, "search-typed.js"), "utf8")).replace("SEARCH_RULE_BLAKE3", SEARCH_RULE.blake3);
const PATCHES = [
  ["function searchDlg(q0 = \"\") {", () => SEARCH_JS + "function searchDlg(q0 = \"\") {", "search takes typed filters (from:, in:, during:, before:, after:, on:, quoted words, -word), worked out on this device"],
  ['placeholder="Words to find"', 'placeholder="Words, or from: in: during: before: after: on:"', "the search field says what it takes"],
  ['<div id="sr" aria-live="polite"></div></div>`', '<div class="sqw"><div id="sr" aria-live="polite"></div><div id="sqp" aria-live="polite"></div></div></div>`', "search shows a live preview of the message found beside the results"],
  ["const q = inp.value.trim().toLowerCase(), rs = scope(); let hits;", "const f = sqParse(inp.value.trim()), rs = scope(); let hits;", "search reads its filters first"],
  ["try { hits = findMsgs(q, rs); }", "try { hits = sqFind(f, rs); }", "each message is kept or not by one decision over five facts"],
  ["box.innerHTML = (cut.length ?", "box.innerHTML = sqBad(f) + (cut.length ?", "a filter not understood is said, not guessed"],
  ['<span class="snip">${snip(e, q, 12)}</span></span></button>', '<span class="snip">${sqSnip(e, f)}</span></span></button>', "a result found by filters alone shows the start of its text"],
  ['if (inp.value.trim().length < 2) { box.innerHTML = sqChips() + `<div class="empty">Type at least two letters.</div>`; return; }', 'if (!sqReady(sqParse(inp.value.trim()))) { box.innerHTML = sqChips() + sqHints(); $("#sqp", sc).innerHTML = ""; return; }', "an empty search shows the filters, each one press away"],
  ['No messages match.</div>`); };', 'No messages match.</div>`); const h0 = box.querySelector("[data-hit]"); if (h0) sqShow(sc, h0); else $("#sqp", sc).innerHTML = ""; };', "the preview starts on the newest message found"],
  ['sc.addEventListener("click", e => { let b = e.target.closest("[data-scope]");', 'sc.addEventListener("focusin", e => sqShow(sc, e.target)); sc.addEventListener("mouseover", e => sqShow(sc, e.target));\n    sc.addEventListener("click", e => { let b = e.target.closest("[data-sqf]"); if (b) { inp.value = (inp.value.trim() + " " + b.dataset.sqf).trimStart(); inp.focus(); lim = 30; draw(); return; }\n      b = e.target.closest("[data-scope]");', "a filter is added by pressing it; the preview follows the pointer and the focus"],
  ["inp.oninput = () => { lim = 30; draw(); }; draw();", "inp.oninput = () => { lim = 30; draw(); }; draw(); if (!SQTABLE) sqLoad().then(draw, draw);", "search waits for the proved rule if it is not read yet, then answers"],
  ['const HOME = HS ? "https://hologram-technologies.github.io/holo-messenger/messenger/" : document.baseURI;', "const HOME = document.baseURI;", "rules, frame and emoji are read from this folder, never an outside site"],
  ['base: "https://uor-foundation.github.io/uor-comms/engine/" };', 'base: new URL("../engine/", document.baseURI).href };', "the engine is carried here, pinned and checked, not fetched from a public site"],
  ["function qRoom() { if (QR) return QR;", "function qRoom() { return null; if (QR) return QR;", "the page's own Q chat posted questions in clear to a server; Q is the frame's"],
  ['const QAPI = "https://q.uor.foundation/ask"', 'const QAPI = ""', "no address for that server is kept"],
  ['QPIC = "https://raw.githubusercontent.com/UOR-Foundation/q/2f4e8d430a4d191485d16988c8d0796a065a8d7c/assets/brand/orb/q-orb-128.png"', 'QPIC = ""', "no picture is fetched from an outside site"],
  ["new URL(`frame/${PRFRAME}/prism-frame.mjs`, HOME)", "new URL(`../../frame/published/${PRFRAME}/prism-frame.mjs`, HOME)", "the identity frame is Hologram's own (hosts/web/frame), whose relay is Hologram's, not the page's pinned copy whose relay is ntfy.sh"],
  ['const PRFRAME = "9dc2d87334821dc739e34545b4a845ffd25987b702987503d1282761a47e5813"', () => `const PRFRAME = ${JSON.stringify(FRAME)}`, "pinned to the frame this checkout built (hosts/web/frame/published/current.json)"],
  ["function welcome() {   // the first screen of a browser with no identity\n", "function welcome() {   // the first screen of a browser with no identity\n  if (hologramPerson()) return engineStart();   // signed in to Hologram on this origin: nothing to create, no screen\n", "signed in to Hologram is signed in to Messenger: no welcome step"],
  ["function askName() {", 'function askName() { const hp = hologramPerson(); if (hp && hp.name && hologramBound() && !S.holoNamed) { S.holoNamed = 1; if (setName("me", hp.name)) return firstRun(); } if (hp && !hologramBound() && !S.holoTold) { S.holoTold = 1; toastMsg("Not your Hologram account yet", "This chat identity was made in this browser and is not the one your Hologram account holds. Your account name is not used.", [["OK", () => {}]], 0); }', "the name is the Hologram account's: no name step"],
  ['if (!EN.meta.get("noticed")) return notice();', 'if (!EN.meta.get("noticed")) engMeta("noticed", 1);', "the limits are not a step: they are said under the empty view, where they stay"],
  ['if (!EN.meta.get("notifAsked") && !S.set.promptOff', 'if (false && !EN.meta.get("notifAsked") && !S.set.promptOff', "notifications are a setting (You, Notifications), not a first-run step"],
  ['"Browsers find each other through ntfy.sh, a public server, and the people you connect to and a public Google server see your network address. Both people must be online at the same time."', '"Browsers find each other through a relay. No message goes through it: it carries only the connection setup, unsealed, so it sees your network address and when you connect. So do the people you connect to, and a server that tells a device its public address. Messages then go device to device, sealed. Both people must be online at the same time."', "the notice says what this build does"],
  ["  dialog(`<header><h3>Start a chat</h3></header>", "  return engReachThen(id, who);   // opening their link is the request: no dialog; they show under the name they publish\n  dialog(`<header><h3>Start a chat</h3></header>", "opening a link starts the chat"],
  ['  toastMsg("Someone opened your invite link"', '  if (false) toastMsg("Someone opened your invite link"', "no prompt to name someone; they show under the name they publish"],
  ["function passOffer() {", "function passOffer() { return;", "passing messages on stays off until turned on in Privacy; no prompt"],
  ["function engSend(r, text, x = {}) {", 'function engSend(r, text, x = {}) { if (r.dm && r.invited && r.invited.length && !(x.files && x.files.length) && !x._go) { const w = m("me", 0, x.label || text, { ts: Date.now(), status: "sending", pend: 1, steps: [], kind: x.kind || 1 }); r.ev.push(w); (r.heldOut = r.heldOut || []).push([text, x, w]); heldKeep(r); engRedraw(); return w; }   // a direct chat the other person has not joined: text is held on this page and sent when they join, so they can open it', "a first message waits for the other person to join"],
  ["r.members = by(2); r.invited = by(1).filter(x => x !== \"me\");", "r.members = by(2); r.invited = by(1).filter(x => x !== \"me\"); if (!r._heldRead) { r._heldRead = 1; for (const t of heldRead(r)) { const w = m(\"me\", 0, t, { ts: Date.now(), status: \"sending\", pend: 1, steps: [], kind: 1 }); r.ev.push(w); (r.heldOut = r.heldOut || []).push([t, {}, w]); } } if (r.heldOut && r.heldOut.length && !r.invited.length) { const h = r.heldOut; r.heldOut = []; heldKeep(r); setTimeout(() => { for (const [t, x, w] of h) { const i = r.ev.indexOf(w); if (i >= 0) r.ev.splice(i, 1); engSend(r, t, Object.assign({}, x, { _go: 1 })); } }, 0); }", "held text is sent once they have joined"],
  ["S.rooms.filter(r => chipOf(S.flt, r)).sort(listOrder), inv =", "S.rooms.filter(r => chipOf(S.flt, r)).sort((x, y) => columnSection(x) - columnSection(y) || listOrder(x, y)), inv =", "the column is ordered by section, then as before"],
  ["i0 = items.length; for (let k = a; k < z; k++) row(rest[k]);", "i0 = items.length; for (let k = a; k < z; k++) { if (!F && !W.big && (k === 0 || columnSection(rest[k]) !== columnSection(rest[k - 1]))) sect(COLUMN[columnSection(rest[k])]); row(rest[k]); }", "a heading before each section that has a row"],
  ['>${rav(r)}\n      <span class="grow"><span class="t"><span class="n">${esc(r.name)}</span>', '>${r.dm ? rav(r) : `<span class="av hash" aria-hidden="true">#</span>`}\n      <span class="grow"><span class="t"><span class="n">${esc(r.name)}</span>', "a group's row carries a mark, a person's row their picture"],
  ["function drawList() { qEnsure();", "function drawList() { qEnsure(); frameTell(); actTell();", "each redraw of the list tells the frame, if framed and changed"],
  ['      <div class="bub${tailShown(firstOf ? 1 : 0) ? " tail" : ""}', '      ${firstOf ? `<div class="by"><b>${slot(own ? "You" : n)}</b>${isAgentMsg(e) ? `<i class="ag" title="Your own note about your own device, kept in this browser only. Nobody else sees it, and nothing checks it.">your note: agent device</i>` : ""}<span>${clock(e.ts)}</span></div>` : ""}<div class="bub${tailShown(firstOf ? 1 : 0) ? " tail" : ""}', "the first message of a run carries one line with its author and time, for your own messages too"],
  ["<button class=\"rxb\" data-rxb aria-label=\"React\" title=\"React\">${I.smile}</button>", "<div class=\"hb\" role=\"group\" aria-label=\"Message actions\"><button data-rxb aria-label=\"React\" title=\"React\">${I.smile}</button>${msgActs([e]).reply ? `<button data-hb=\"reply\" aria-label=\"Reply\" title=\"Reply\">${I.reply}</button>` : \"\"}${msgActs([e]).thread ? `<button data-hb=\"thread\" aria-label=\"Reply in thread\" title=\"Reply in thread\">${I.chat}</button>` : \"\"}<button data-act=\"more\" aria-label=\"More\" title=\"More\">${I.more}</button></div>", "a message's actions sit in one bar over it while the pointer is on it"],
  ["else if ((b = q(\"[data-act]\"))) msgMore(q(\".msg\"), b);", "else if ((b = q(\"[data-hb]\"))) { const ev = evOf(q(\".msg\")); if (ev) doAct(b.dataset.hb, [ev]); }\n  else if ((b = q(\"[data-act]\"))) msgMore(q(\".msg\"), b);", "and the bar's reply and thread buttons run the same actions as the menu"],
  ["<header><h3>Find a chat</h3></header><div class=\"c qs\"><input type=\"text\" id=\"q\" placeholder=\"Name of a person or group\" autocomplete=\"off\" autofocus><div id=\"qr\"></div></div>", "<header><h3>Find a chat</h3></header><div class=\"c qs kq\"><input type=\"text\" id=\"q\" placeholder=\"Search\" aria-label=\"Find a chat or a person\" autocomplete=\"off\" autofocus><div id=\"qr\"></div><div class=\"kh\" aria-hidden=\"true\"><span><b>↑</b><b>↓</b>Move</span><span><b>Enter</b>Open</span><span><b>Esc</b>Close</span></div></div>", "the finder opened by Ctrl+K is one wide overlay: a large field, the results, and the keys that work in it"],
  ["rows = [...F.chats.slice(0, 8).map(r => [r.id, rav(r), r.name, r.dm ? \"Person\" : \"Group\"])", "rows = [...[...F.chats].sort((x, y) => (unread(y) > 0) - (unread(x) > 0)).slice(0, 8).map(r => [r.id, rav(r), r.name, unread(r) > 0 ? \"Unread\" : r.dm ? \"Person\" : \"Group\"])", "in the finder, chats with something unread come first and say so"],
  ["    <nav id=\"rooms\"><div class=\"empty\" role=\"status\">", "    <button id=\"actBtn\" class=\"actrow\" data-activity><svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9\"/><path d=\"M10 20a2 2 0 0 0 4 0\"/></svg><span class=\"grow\">Activity</span><i id=\"actN\"></i></button>\n    <nav id=\"rooms\"><div class=\"empty\" role=\"status\">", "Activity, above the sections: what waits on you, in one list"],
  ["const x = { id, addr: a, status: \"sent\", rx: {} }", "const x = { id, addr: a, status: \"sent\", rx: {}, dev: t.device ? hx(t.device) : \"\" }", "a message keeps the address of the device that signed it, as the engine's event names it"],
  ["class=\"msg${side ? \" own\" : \"\"}", "class=\"msg${isAgentMsg(e) ? \" agent\" : \"\"}${side ? \" own\" : \"\"}", "a message signed by a device you marked as your agent is drawn as the agent's"],
  ["const firstOf = !groupsWith(!!prev && prev.from === e.from,", "const firstOf = !groupsWith(!!prev && prev.from === e.from && isAgentMsg(prev) === isAgentMsg(e),", "your agent's messages never join a run of your own: each run has one author line"],
  ["e.notice ? 1 : 0, e.fwd ? 1 : 0,", "e.notice ? 1 : 0, isAgentMsg(e), e.fwd ? 1 : 0,", "and a message is drawn again when its device is marked or unmarked"],
  ["<hr>${row(1, irow('data-tab=\"account\"', I.key, \"Account\", \"Your identity, sign out\"))}${row(2, irow('data-tab=\"privacy\"', I.lock, \"Privacy\", \"Read receipts, typing, passing messages on\"))}${row(3, irow(\"data-devices\", I.dev, \"Devices\", \"Link, list and remove your devices\"))}", "${row(1, '<div class=\"sect scope\">Your Prism ID, on each of your devices</div>')}${row(1, irow('data-tab=\"account\"', I.key, \"Account\", \"Your identity, sign out\"))}${row(3, irow(\"data-devices\", I.dev, \"Devices\", \"Link, list and remove your devices\"))}${row(2, '<div class=\"sect scope\">Kept in this browser</div>')}${row(2, irow('data-tab=\"privacy\"', I.lock, \"Privacy\", \"Read receipts, typing, passing messages on\"))}", "the settings list is grouped by where a setting applies: your identity on each device, or this browser only"],
  ["${row(0, `<div class=\"pr\">", "${row(0, '<div class=\"sect scope\">Seen by the people in your chats</div>')}${row(0, `<div class=\"pr\">", "your name and picture are under the heading that says who sees them"],
  ["<div class=\"ybody\">${youSub(t)}</div>", "<div class=\"ybody\">${youScope(t)}${youSub(t)}</div>", "each settings screen opens with one line saying where its settings are kept and who sees them"],
  ["localStorage.setItem(\"prism-theme\", S.set.theme === \"dark\" || S.set.theme === \"system\" && matchMedia(\"(prefers-color-scheme: dark)\").matches ? \"dark\" : \"light\");", "localStorage.setItem(\"prism-theme\", document.documentElement.classList.contains(\"prism\") ? (document.documentElement.dataset.theme === \"light\" ? \"light\" : \"dark\") : S.set.theme === \"dark\" || S.set.theme === \"system\" && matchMedia(\"(prefers-color-scheme: dark)\").matches ? \"dark\" : \"light\");", "the identity frame is told the theme the window frame chose, not the system one, so the page is never marked light and dark at once"],
  ["if (mod && !e.shiftKey && k.toLowerCase() === \"k\") { e.preventDefault(); switcher(); return; }", "if (mod && !e.shiftKey && k.toLowerCase() === \"k\") { e.preventDefault(); if (framedHere()) framePalette(); else switcher(); return; }", "inside the window frame, Ctrl+K (Cmd+K) is the frame's Search: the page tells the frame and opens nothing of its own"],
  ["<button class=\"icon\" data-find aria-label=\"Search messages\"", "${framedHere() ? `<button class=\"icon\" data-activity aria-label=\"Activity\" title=\"Activity\">${I.bell}</button>` : \"\"}<button class=\"icon\" data-find aria-label=\"Search messages\"", "inside the window frame the page's own column is hidden, so Activity sits in the conversation's header"],
  ['["files", "Links"], u &&', '["files", "Links"], ["access", "Access record"], u &&', "the room menu offers the access record"],
  ['a === "info" ? (S.panel = true, drawPanel()) :', 'a === "access" ? accessRecord(r) : a === "info" ? (S.panel = true, drawPanel()) :', "and opens it"],
  ['await (await import("../worker-runtime/browser.mjs")).load(new URL("../app.holo", HOME).href);', () => `await (async () => { const b = new Uint8Array(await (await fetch(new URL("../app.holo", HOME), { cache: "no-store" })).arrayBuffer()), h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(x => x.toString(16).padStart(2, "0")).join(""); if (h !== ${JSON.stringify(named.sha256)}) throw new Error("the rules holo is not the one this page pins"); return (await import("../worker-runtime/index.mjs")).loadArchive(b); })();`, "the rules holo is checked against the page's pin before it is opened"],
  ["} catch (e) { RULES.note = String(e && e.message || e); }", "} catch (e) { RULES.note = String(e && e.message || e); rulesRefused(RULES.note); }", "a rules archive that is refused or cannot be read stops the page; it does not run on its built-in copies"],
  ["const esc = s => String(s).replace(", "const esc = s => __noSlot(String(s)).replace(", "the page's escaping removes a typed slot marker"],
  ['return h.replace(/\\u0002(\\d+)\\u0003/g, (all, i) => { const [label, url] = links[+i];', 'return slotRuns(h.replace(/\\u0002(\\d+)\\u0003/g, (all, i) => { const [label, url] = links[+i];', "the message body: every run of a person's text becomes a slot once the formatting is decided"],
  ['>${esc(label)}</a>` : esc(label); });', '>${esc(label)}</a>` : esc(label); }));', "and the call is closed"],
  ['u => schemeAllowed(u) ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>` : u);', 'u => schemeAllowed(u) ? `<a href="${slot(__unesc(u))}" target="_blank" rel="noopener noreferrer">${u}</a>` : u);', "an address typed in a message reaches the link as a slot, and is checked after it is filled"],
  ['on = h !== esc(ta.value);', 'on = __slotOut(h, esc) !== esc(ta.value);', "the preview compares the text, not the markers"],
  ["rendezvous: L.tp.ntfyRendezvous(),", `rendezvous: hologramRendezvous(${JSON.stringify(RELAY)}), iceServers: [{ urls: ${JSON.stringify(STUN)} }],`, "Hologram's relay and STUN setting in place of ntfy.sh and a Google server"],
  ["${e.gone ? \"\" : `<button class=\"chv\" data-act=\"more\" aria-label=\"Message menu\" title=\"Menu\">${I.down}</button>`}", "", "one way to a message's menu: More in the bar over the message (or a long press), not a second arrow in the bubble"],
  ["<p>Pick a chat to read it here.</p><div><button class=\"btn primary\" data-home>New chat</button> <button class=\"btn\" data-homegroup>New group</button></div>", "${S.rooms.some(x => !x.invite) ? \"<p>Pick a chat to read it here.</p>\" : \"\"}<div><button class=\"btn primary\" data-home>New chat</button></div><p class=\"fine\">Messages go device to device, sealed. Both people must be online at the same time. A relay sets up the connection and sees your network address.</p>", "one start: New chat, which already holds a new group, an invite and opening an invite; and the limits said where they stay"],
  ["EN.ready ? '<button class=\"btn primary\" data-nc=\"code\">Invite someone</button><button class=\"btn\" data-nc=\"open\">Open an invite</button>' : \"\"", "\"\"", "the empty chat list does not repeat what New chat holds"],
  ["const all = shownEv(r);", "const all = shownEv(r).filter((e, i, a) => !(e.kind === \"renamed\" && i > 0 && a[i - 1].kind === \"created\" && a[i - 1].from === e.from));", "a new group's name is set as it is made: one line says it was created, not a second that its name changed"],
  ["async function threadSend() {", "document.addEventListener(\"keydown\", e => { if (e.key !== \"Enter\" || !e.target || e.target.id !== \"tta\") return;\n  const a = enterWith(e.isComposing || e.keyCode === 229 ? 1 : 0, touch ? 1 : 0, e.shiftKey ? 1 : 0, (isMac ? e.metaKey : e.ctrlKey) ? 1 : 0, S.set.modSend ? 1 : 0, 0);\n  if (a === 1) { e.preventDefault(); threadSend(); } });\nasync function threadSend() {", "Enter in a thread does what it does in the chat: it sends, by the same rule"],
  ["const f = [...sc.querySelectorAll(\"[autofocus],input,button\")].find(x => x.offsetParent);", "const f = [...sc.querySelectorAll(\"[autofocus]\")].find(x => x.offsetParent) || [...sc.querySelectorAll(\"input,button\")].find(x => x.offsetParent);", "a dialog opens with the cursor where its form asks for it, not on its Close button"],
];
// Hologram's relay takes one topic per stream; the engine's ntfy adapter asks for a comma-joined list.
// The page's own policy, in the shape of the shell's (hosts/web/index.html), as the first element of its head. Differences, each
// because this page needs it: pictures and media it makes itself (blob:, data:), style attributes in its markup
// (style-src-attr), no frames, the relay as the one outside host, and its own Trusted Types policy name.
// For a two-origin trial on one computer only: the frame is built for one host, so the second origin must be let to fetch it.
const TRIAL = process.env.MESSENGER_TRIAL_CONNECT ? " " + process.env.MESSENGER_TRIAL_CONNECT : "";
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' ${RELAY}${TRIAL}; worker-src 'self' blob:; form-action 'none'; base-uri 'none'; object-src 'none'; require-trusted-types-for 'script'; trusted-types messenger-parse">`;
// STOPGAP, said plainly: the carried page sets markup from strings in about 70 places, escaping outside values with its own
// esc(). Until those are rewritten to build nodes, the page's one policy, "messenger", is a filter: every string set as
// markup is parsed into an inert document, cut down to an allowlist of elements and attributes, and written back. Anything
// else is dropped and counted (globalThis.__ttDropped). A second policy, "messenger-parse", exists only to hand the string
// to that inert parser and is used nowhere else. This is a filter on top of the page's own escaping, not the rewrite.
// The window frames this page will speak to, fixed when the page is built and never read from its own address. A release
// build names the app's own two origins; MESSENGER_DEV_FRAMES (comma-separated) adds development origins to a development build.
// The carried sanitiser: a release's own dist/purify.min.js (name, licence and copyright in carried.json and licences/),
// taken from the npm registry's tarball, whose sha512 matched the registry's record. Pinned here by the SHA-256 of the file;
// the build stops if the carried file differs. The page loads it before its own script and stops if it is missing.
const RUNTIME = { version: "0.11.14", npm: "sha512-m5lDKgOtfNY87eweKxReZWE4XT71+X6mfsqGw3miG83bw+anAlC2jSwUBjoch85j9G8MJSQmknT41bxDFV1LXQ==" };
const PURIFY = { version: "3.5.1", npm: "sha512-9fRTM0QJhaSDzR2y4Ym59AW3J3wvNIsQrFQmDilCsExEA/Daks2t5UXh75tE38PB7v8S2/3+JP1UT89Zo9YvEg==", sha256: "a13be6d8a4a810f42894a3112b219d642e403146100afee22d923a0ae9476d64" };
const FRAMES = ["hologram://localhost", "http://hologram.localhost"].concat((process.env.MESSENGER_DEV_FRAMES || "").split(",").map((x) => x.trim()).filter((x) => /^https?:\/\/[a-z0-9.-]+(:[0-9]{1,5})?$/.test(x)));
// Talking to the window frame. Where both origins are real, a post names the frame's exact origin and a message is taken only
// from the parent window at one of those exact origins. Inside the app's own scheme an engine may report an origin as "null";
// there a post goes to "*" but only to the parent window, and a message is taken from the parent window whatever its origin
// reads, because an origin that reads "null" proves nothing. What is sent is names, counts and fixed words, never a key.
const FRAMES_JS = ["var __frames = Object.freeze(" + JSON.stringify(FRAMES) + ");",
  'var __frameNull = location.protocol === "hologram:" && (self.origin === "null" || !!(location.ancestorOrigins && location.ancestorOrigins.length && location.ancestorOrigins[0] === "null"));',
  'function __fromFrame(e) { return e.source === parent && parent !== window && (__frames.includes(e.origin) || (__frameNull && e.origin === "null")); }',
  'function __toFrame(msg) { if (parent === window) return; if (__frameNull) { parent.postMessage(msg, "*"); return; } for (const o of __frames) { try { parent.postMessage(msg, o); } catch (er) {} } }', ""].join(String.fromCharCode(10));
const TRUSTED = `
// ONE DOOR BEGIN: the only code in this page that turns a string into elements. check-carried.mjs fails if any other part names a way to.
const __ttTags = new Set("slot div button span p svg h1 h2 h3 h4 small header footer path b i input hr circle label img rect video a br progress code s textarea del ins li ul ol ellipse mark section form audio u g line polyline polygon strong em".split(" "));
const __ttAttrs = new Set("autofocus popover popovertarget popovertargetaction pattern method autocapitalize autocorrect enterkeyhint focusable fill-opacity class id style role type placeholder autocomplete value maxlength alt title width height tabindex rows max min name spellcheck inputmode preload target rel dir lang hidden disabled checked readonly selected open controls muted loop playsinline for accept multiple download viewbox d cx cy r rx ry x y x1 y1 x2 y2 points fill stroke stroke-width stroke-linecap stroke-linejoin transform opacity fill-rule clip-rule xmlns".split(" "));
globalThis.__ttDropped = [];
const __ttUrl = (name, v) => { const t = v.trim().toLowerCase(), c = t.indexOf(":"), sl = t.search(/[/?#]/);
  if (c < 0 || (sl >= 0 && sl < c)) return !t.startsWith("//");   // relative to this origin; never another host by a leading double slash
  if (name === "href") return /^(https|mailto):/.test(t);   // a link goes to https or mailto only
  return /^blob:/.test(t) || /^data:image[/](png|jpeg|gif|webp);base64,/.test(t); };
// Text slots. slot(text) keeps the text in a table and puts a marker (two private-use characters around a number) in the
// markup string in its place. The parser sees only the marker. After the one parse, each marker in a text node or an
// attribute value is replaced by its text, set as text, never parsed. The same text gets the same marker, so two draws
// of the same thing still compare equal. A marker typed by a person is removed before it can be read as one.
const __sA = String.fromCharCode(0xE000), __sB = String.fromCharCode(0xE001), __slotIds = new Map(), __slotText = [];
const __noSlot = (t) => t.indexOf(__sA) < 0 && t.indexOf(__sB) < 0 ? t : t.split(__sA).join("").split(__sB).join("");
const slot = (v) => { const t = __noSlot(String(v)); if (t === "") return ""; let id = __slotIds.get(t); if (id === undefined) { id = __slotText.length; __slotText.push(t); __slotIds.set(t, id); } return __sA + id.toString(36) + __sB; };
const __slotOut = (str, each) => str.indexOf(__sA) < 0 ? str : str.split(__sA).map((part, i) => { if (!i) return part; const k = part.indexOf(__sB); if (k < 0) return part; const t = __slotText[parseInt(part.slice(0, k), 36)]; return (t === undefined ? "" : each ? each(t) : t) + part.slice(k + 1); }).join("");
// A formatter's finished string is its own tags with a person's escaped text between them. Each run of that text becomes a slot,
// so the parser is given the formatter's tags and markers only. A raw less-than sign in such a string is always the formatter's:
// the person's were escaped before the formatter saw them.
const __unesc = (t) => t.split("&lt;").join("<").split("&gt;").join(">").split("&quot;").join('"').split("&#39;").join("'").split("&amp;").join("&");
const __slotMark = new RegExp("(" + __sA + "[0-9a-z]+" + __sB + ")");
const slotRuns = (h) => h.split(/(<[^>]*>)/).map((part, i) => i & 1 ? part : part.split(__slotMark).map((x, k) => (k & 1) || x === "" ? x : slot(__unesc(x))).join("")).join("");
const __slotFill = (root) => { const w = document.createTreeWalker(root, 5); for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 3) { if (n.data.indexOf(__sA) >= 0) n.data = __slotOut(n.data); continue; }
    for (const a of [...n.attributes]) { if (a.value.indexOf(__sA) < 0) continue; const name = a.name.toLowerCase(), v = __slotOut(a.value);
      if ((name === "href" || name === "src" || name === "poster" || name === "action") ? !__ttUrl(name === "action" ? "href" : name, v) : name === "style") { __ttDropped.push(n.localName + " " + name + " (filled)"); n.removeAttribute(a.name); } else n.setAttribute(a.name, v); } } };
// The cut is the carried sanitiser's (loaded before this script): one parse into an inert document, returned as
// nodes, never as a string read again. The page's lists above are its configuration, and two hooks only take more away:
// a link, picture or media address must pass the page's own rule, and a style holding script or an import is dropped.
// Then the slots are filled and the nodes are moved into the page. If the sanitiser did not load, the page stops here.
// The browser's own rule is the door: the page runs under Trusted Types with one policy name allowed, messenger-parse, made
// here first and kept inside this closure. Its createHTML passes a string only while the sanitiser is parsing it into an inert
// document, and refuses at any other time, so no string reaches a markup sink without going through the sanitiser.
const __ttBuild = (() => {
  const purify = typeof globalThis.DOMPurify === "function" ? globalThis.DOMPurify(window) : null;
  try { delete globalThis.DOMPurify; } catch (e) {}
  if (!purify || !purify.isSupported) throw new Error("the sanitiser did not load; the page does not run without it");
  let parsing = 0;
  const policy = globalThis.trustedTypes && trustedTypes.createPolicy ? trustedTypes.createPolicy("messenger-parse", {
    createHTML: (s) => { if (!parsing) throw new TypeError("markup is made only by the sanitiser"); return s; },
    createScriptURL: () => { throw new TypeError("no script address is made from a string here"); } }) : null;
  const config = Object.freeze({ ALLOWED_TAGS: [...__ttTags], ALLOWED_ATTR: [...__ttAttrs, "href", "src", "poster", "action"], ALLOW_DATA_ATTR: true, ALLOW_ARIA_ATTR: true, KEEP_CONTENT: true,
    ALLOWED_URI_REGEXP: /^(?:https:|mailto:|blob:|data:image|[^a-z]|[a-z+.-]+(?:[^a-z+.:-]|$))/i, RETURN_DOM_FRAGMENT: true,
    TRUSTED_TYPES_POLICY: policy || undefined });
  purify.addHook("uponSanitizeAttribute", (node, d) => { const n = d.attrName;
    if (n === "href" || n === "src" || n === "poster" || n === "action") { if (!__ttUrl(n === "action" ? "href" : n, d.attrValue)) d.keepAttr = false; }
    else if (n === "style" && /expression|javascript:|@import/i.test(d.attrValue)) d.keepAttr = false; });
  purify.addHook("afterSanitizeAttributes", (node) => { if (node.localName === "a" && node.getAttribute("target")) node.setAttribute("rel", "noopener noreferrer"); });
  const inShadowConfig = Object.freeze({ ...config, SANITIZE_DOM: false });
  return (s, inSvg, inShadow) => { let f; parsing++; try { f = purify.sanitize(inSvg ? "<svg>" + s + "</svg>" : s, inShadow ? inShadowConfig : config); } finally { parsing--; }
    for (const r of purify.removed) if (!(r.element && r.element.localName === "body")) __ttDropped.push(r.attribute ? (r.from && r.from.localName) + " " + r.attribute.name : "<" + (r.element && r.element.localName || "?") + ">");
    if (!f) { __ttDropped.push("unparsed"); return document.createDocumentFragment(); }
    __slotFill(f);
    const out = document.createDocumentFragment(), from = inSvg ? f.querySelector("svg") : f;
    if (from) for (const c of [...from.childNodes]) out.append(document.adoptNode(c));
    return out; }; })();
const __svgNs = "http://www.w3.org/2000/svg";
const __inShadow = (node) => !!node && typeof ShadowRoot === "function" && (node instanceof ShadowRoot || node.getRootNode() instanceof ShadowRoot);
const __setMarkup = (node, v) => { const el = node.localName === "template" ? node.content : node; el.replaceChildren(__ttBuild(String(v), node.namespaceURI === __svgNs && node.localName !== "foreignObject", __inShadow(node))); };
const __addMarkup = (node, where, v) => { const w = String(where).toLowerCase(), outside = w === "beforebegin" || w === "afterend", ctx = outside ? node.parentElement : node, f = __ttBuild(String(v), !!ctx && ctx.namespaceURI === __svgNs, __inShadow(node));
  if (w === "beforebegin") node.before(f); else if (w === "afterbegin") node.prepend(f); else if (w === "beforeend") node.append(f); else if (w === "afterend") node.after(f); else throw new SyntaxError("addPageMarkup: " + where); };
// The page's code sets markup only with these two.
Object.defineProperty(Element.prototype, "pageMarkup", { configurable: false, set(v) { __setMarkup(this, v); } });
Object.defineProperty(Element.prototype, "addPageMarkup", { configurable: false, writable: false, value: function (where, v) { __addMarkup(this, where, v); } });
{ const dIn = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML"), dOut = Object.getOwnPropertyDescriptor(Element.prototype, "outerHTML");
  Object.defineProperty(Element.prototype, "innerHTML", { ...dIn, set(v) { if (typeof v !== "string") return dIn.set.call(this, v); __setMarkup(this, v); } });
  { const dSh = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "innerHTML"); Object.defineProperty(ShadowRoot.prototype, "innerHTML", { ...dSh, set(v) { if (typeof v !== "string") return dSh.set.call(this, v); this.replaceChildren(__ttBuild(String(v), false, true)); } }); }
  Object.defineProperty(Element.prototype, "outerHTML", { ...dOut, set(v) { if (typeof v !== "string") return dOut.set.call(this, v); const p = this.parentElement; this.replaceWith(__ttBuild(v, !!p && p.namespaceURI === __svgNs)); } });
  const ins = Element.prototype.insertAdjacentHTML; Element.prototype.insertAdjacentHTML = function (where, v) { if (typeof v !== "string") return ins.call(this, where, v); __addMarkup(this, where, v); };
  // The other ways a browser makes elements from a string go to the same filter, or are refused.
  if (Range.prototype.createContextualFragment) Range.prototype.createContextualFragment = function (v) { const c = this.commonAncestorContainer, el = c && c.nodeType === 1 ? c : c && c.parentElement; return __ttBuild(String(v), !!el && el.namespaceURI === __svgNs); };
  if (Element.prototype.setHTMLUnsafe) Element.prototype.setHTMLUnsafe = function (v) { __setMarkup(this, v); };
  if (ShadowRoot.prototype.setHTMLUnsafe) ShadowRoot.prototype.setHTMLUnsafe = function (v) { this.replaceChildren(__ttBuild(String(v), false)); };
  if (Document.parseHTMLUnsafe) Document.parseHTMLUnsafe = function () { throw new TypeError("this page does not parse a whole document from a string"); };
  Document.prototype.write = Document.prototype.writeln = function () { throw new TypeError("this page does not write markup into the document"); };
  // A marker must never reach a person through a sink that is not markup: these fill it as plain text (or, for a file the page writes, as escaped text).
  const dText = Object.getOwnPropertyDescriptor(Node.prototype, "textContent"); Object.defineProperty(Node.prototype, "textContent", { ...dText, set(v) { dText.set.call(this, typeof v === "string" ? __slotOut(v) : v); } });
  const dInner = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText"); Object.defineProperty(HTMLElement.prototype, "innerText", { ...dInner, set(v) { dInner.set.call(this, typeof v === "string" ? __slotOut(v) : v); } });
  const setA = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { return setA.call(this, n, typeof v === "string" ? __slotOut(v) : v); };
  const dTitle = Object.getOwnPropertyDescriptor(Document.prototype, "title"); Object.defineProperty(Document.prototype, "title", { ...dTitle, set(v) { dTitle.set.call(this, __slotOut(String(v))); } });
  const amp = (t) => t.split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split('"').join("&quot;").split("'").join("&#39;");
  const B = globalThis.Blob; globalThis.Blob = function (parts, opts) { return new B(Array.isArray(parts) ? parts.map((x) => typeof x === "string" ? __slotOut(x, amp) : x) : parts, opts); }; globalThis.Blob.prototype = B.prototype;
  if (navigator.clipboard && navigator.clipboard.writeText) { const wr = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => wr(__slotOut(String(t))); } }
// ONE DOOR END
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-reload]")) location.reload(); });
`;
const RENDEZVOUS = `
// Text held for a direct chat not yet joined, kept across a reload. Plain text only (a reply or a file is not kept), in this browser's storage.
function heldAll() { try { return JSON.parse(localStorage.getItem("messenger.held") || "{}") || {}; } catch (e) { return {}; } }
function heldRead(r) { const v = heldAll()[r.id]; return Array.isArray(v) ? v.filter((t) => typeof t === "string") : []; }
function heldKeep(r) { try { const a = heldAll(), t = (r.heldOut || []).filter((h) => { const x = h[1] || {}; return !(x.reply || x.fwd || x.poll || x.card || x.loc || x.link || (x.kind && x.kind !== 1)); }).map((h) => h[0]); if (t.length) a[r.id] = t; else delete a[r.id]; localStorage.setItem("messenger.held", JSON.stringify(a)); } catch (e) {} }
// The left column's sections, as Messenger.Column states them (hosts/web/messenger/model/column.lex.tex): every conversation is in
// exactly one, by this order of tests. A hand copy of the model until the page asks the built archive.
const COLUMN = ["Invitations", "Favourites", "Groups", "People"];
function columnSection(r) { return r.invite ? 0 : r.fav ? 1 : !r.dm ? 2 : 3; }
// Whether the chat identity is the account's: the account record's Prism ID (a sha256 address) against the engine's own.
function hologramBound() { const p = hologramPerson(); try { return !!(p && EN.me && p.prism === "sha256:" + EN.me.hex); } catch (e) { return false; } }
// Activity: the conversations that wait on you (an invitation, something unread, a new reply in a thread), as one list.
// It reads what the page already counts; it adds no record of its own and nothing leaves the device.
function actWaits() { return S.rooms.filter(function (r) { return r.invite || unread(r) > 0 || (r.uc && r.uc.threads && Object.values(r.uc.threads).some(function (n) { return n > 0; })); }); }
function actTell() { var el = document.getElementById("actN"); if (!el) return; var n = actWaits().length; el.textContent = n ? String(n) : ""; el.hidden = !n; }
function activity() { var l = actWaits(), rows = l.map(function (r) { var u = r.invite ? 0 : unread(r), t = r.uc && r.uc.threads ? Object.values(r.uc.threads).filter(function (n) { return n > 0; }).length : 0;
    var what = r.invite ? "Invitation" : [u ? u + (u === 1 ? " unread message" : " unread messages") : "", t ? t + (t === 1 ? " thread with new replies" : " threads with new replies") : ""].filter(Boolean).join(", ");
    return '<button class="o" data-acgo="' + r.id + '"' + (t && !u ? ' data-th="1"' : "") + ">" + rav(r) + '<span class="grow"><b>' + slot(r.name) + '</b><small style="display:block">' + what + "</small></span></button>"; }).join("");
  choose("Activity", rows || '<p class="ex" style="padding:8px 16px">Nothing waits on you.</p>', onPick("[data-acgo]", function (b) { var id = b.dataset.acgo, th = b.dataset.th; closeOverlay(); openRoom(id); if (th) card("threads"); }), document.getElementById("actBtn")); }
document.addEventListener("click", function (e) { var b = e.target && e.target.closest && e.target.closest("[data-activity]"); if (b) setTimeout(activity, 0); });
// When framed: tell the window frame the conversations as plain facts, and open one when it asks. Only to and from the parent window, at one of the frame origins fixed at build.
// The format is the frame owner's proposal and is not final: { hologramFrame: 1, type: "rooms", total, rooms: [{ id, name, section, unread, muted }] }.
let frameSaid = "";
function frameTell() { if (parent === window || !document.documentElement.classList.contains("framed")) return;
  const all = S.rooms.slice().sort((x, y) => columnSection(x) - columnSection(y) || listOrder(x, y)), ok = (r) => /^[a-z0-9.-]{1,64}$/.test(r.id);
  const rooms = all.filter(ok).slice(0, 50).map((r) => ({ id: r.id, name: String(r.name || "").slice(0, 80), section: columnSection(r) + 1, unread: unread(r), muted: muted(r) }));
  const msg = { hologramFrame: 1, type: "rooms", total: all.reduce((n, r) => n + (muted(r) ? 0 : unread(r)), 0), rooms }, text = JSON.stringify(msg);
  if (text === frameSaid) return; frameSaid = text; __toFrame(msg); }   // an engine may refuse a custom-scheme target as invalid (Chromium does); the others are still tried
addEventListener("message", (e) => { if (!__fromFrame(e)) return; const d = e.data;
  if (d && d.hologramFrame === 1 && d.type === "open" && typeof d.id === "string" && R(d.id)) openRoom(d.id); });
// The access record of a room: who is in it and every decision about who may be, read from the room's own signed events.
// accessDecision is a hand copy of Messenger.Record::accessDecision (model/src/Messenger/Record.lex.tex): joining, leaving,
// inviting, removing, banning, unbanning, a change of power and the room's creation are decisions; a message, a removal of a
// message and a setting are not. Names are plain text. Nothing here decides access: the room kernel did, and this only shows it.
const accessDecision = (a) => (a <= 5 || a === 7 || a === 9) ? 1 : 0;
// Agents, as far as the engine carries them today. Every event names the device that signed it, and a person's later
// device is vouched for by one they already hold. That is all this code reads.
// The engine has no mark saying a device is an agent, so the mark is yours, kept in this browser only, and only for
// your own devices. Other people still see that device's messages under your name. Nothing here checks what an agent reads.
var AGDEV = null;
function agentDevs() { if (AGDEV) return AGDEV; try { var v = JSON.parse(localStorage.getItem("messenger.agents") || "{}"); AGDEV = v && typeof v === "object" ? v : {}; } catch (e) { AGDEV = {}; } return AGDEV; }
function isAgentMsg(e) { return e && e.from === "me" && e.dev && agentDevs()[e.dev] === 1 ? 1 : 0; }
function agentMark(dev, on) { if (!/^[0-9a-f]{8,128}$/.test(dev)) return; var a = agentDevs(); if (on) a[dev] = 1; else delete a[dev]; try { localStorage.setItem("messenger.agents", JSON.stringify(a)); } catch (e) {} S.epoch++; if (S.cur) drawTimeline(); }
function myDevicesHere(r) { var seen = {}, out = []; for (var i = 0; i < r.ev.length; i++) { var e = r.ev[i]; if (e.from === "me" && e.dev && !seen[e.dev]) { seen[e.dev] = 1; out.push(e.dev); } } return out; }
// Where each settings screen's settings apply, as this page keeps them: the page's settings are in this browser's storage;
// a chat's own pin and notification level also go to your other devices over the frame's channel; your name and picture are sent to your chats.
const SCOPE = { profile: "People in your chats see your name and picture.", account: "Your Prism ID is held by your devices. Signing out removes your chats and settings from this browser only.",
  privacy: "Kept in this browser. Read receipts and typing, when on, are seen by the people in your chats.", chats: "Kept in this browser only.", storage: "Kept in this browser only.", keys: "Kept in this browser only.",
  notify: "Kept in this browser. A chat's own level, set in its details, also goes to your other devices." };
function youScope(t) { return SCOPE[t] ? '<p class="scopel">' + SCOPE[t] + "</p>" : ""; }
// Inside the window frame (Hologram's): the page's column is the frame's, and Ctrl+K is the frame's Search.
function framedHere() { return parent !== window && document.documentElement.classList.contains("framed"); }
function framePalette() { __toFrame({ hologramFrame: 1, type: "palette" }); }
function accessRecord(r) { const L = EN.lib, en = EN.me.engine, room = typeof r.room === "string" ? L.ev.unhex(r.room) : r.room;
  const who = (h) => h === EN.me.hex ? "You" : ((Object.values(U).find((u) => u.eid === h) || {}).n || h.slice(0, 8) + "…");
  const STATUS = ["Not in the room", "Invited", "Joined", "Left", "Banned"], DID = ["joined", "left", "invited", "removed", "banned", "lifted the ban on", "", "changed the power of", "", "created the room"];
  let members = [], rows = [];
  try { members = en.members(room); for (const e of en.eventsOf(room)) { const d = L.ev.decode(e.bytes); if (!d || !accessDecision(d.action)) continue;
    const by = L.ev.hex(d.sender), to = L.ev.hex(d.target), self = [0, 1, 9].includes(d.action) || to === by || /^0+$/.test(to);
    rows.push([who(by), DID[d.action] + (self ? "" : " " + who(to)), L.ev.hex(d.device).slice(0, 8)]); } } catch (er) { rows = []; }
  const li = (a) => a.map((x) => "<li>" + x + "</li>").join("");
  dialog("<header><h3>Access record</h3>" + CLOSE + "</header><div class='c access'><h4>In this room</h4><ul>" + li(members.map((m) => esc(who(m.member)) + " <small>" + (STATUS[m.status] || "Listed") + "</small>")) + "</ul>"
    + "<h4>In the path</h4><p>Nothing. Messages go device to device, sealed, each signed by its sender's device. A relay is used only to set up a connection.</p>"
    + "<h4>Every decision, in order</h4><ol>" + li(rows.map((x) => esc(x[0]) + " " + esc(x[1]) + " <small>device " + esc(x[2]) + "</small>")) + "</ol>"
    + "<p><small>" + rows.length + " decisions, each a signed event the room's rules admitted. Refused ones are not kept.</small></p>"
    + "<h4>Your devices that wrote here</h4><ul>" + (li(myDevicesHere(r).map((d) => "device " + esc(d.slice(0, 8)) + " <small>" + (agentDevs()[d] === 1 ? "marked as your agent" : "you") + "</small> <button class='agb' data-agdev='" + esc(d) + "' data-on='" + (agentDevs()[d] === 1 ? 0 : 1) + "'>" + (agentDevs()[d] === 1 ? "This is me" : "Mark as my agent") + "</button>")) || "<li>None yet.</li>") + "</ul>"
    + "<p><small>The mark is kept in this browser only. Other people still see that device's messages under your name: the engine carries no agent mark. What an agent may read is not checked here. Who sent a message is not checked either: any message, under anyone's name, may have come from that person's agent.</small></p></div>",
    (sc) => sc.addEventListener("click", (ev) => { const b = ev.target.closest("[data-agdev]"); if (!b) return; agentMark(b.dataset.agdev, b.dataset.on === "1"); closeOverlay(); accessRecord(r); })); }
// The owner's decision: when the rules archive is refused or cannot be read, the page stops and says why. It does not go on
// with its built-in copies, since whoever can replace the archive could otherwise choose that unverified state.
// Everything on the page is made inert and covered. What is not stopped: the engine, if it had already started, still
// receives in the background until the page is closed or reloaded; nothing can be sent or opened from this page.
function rulesRefused(why) { if (RULES.stopped) return; RULES.stopped = 1;
  const still = () => { for (const el of document.body.children) if (el.id !== "stopped" && !el.inert) el.inert = true; };
  still(); new MutationObserver(still).observe(document.body, { childList: true });   // what the page adds later is made inert too
  const box = document.createElement("div"), h = document.createElement("h2"), p = document.createElement("p"), q = document.createElement("p"), b = document.createElement("button");
  box.id = "stopped"; box.setAttribute("role", "alertdialog"); box.setAttribute("aria-labelledby", "stopped-h");
  h.id = "stopped-h"; h.textContent = "Messenger has stopped";
  p.textContent = "Its rules could not be verified, so it will not run on unverified ones. Nothing can be sent or opened from this page.";
  q.textContent = "Reason: " + String(why).slice(0, 200);
  b.textContent = "Try again"; b.setAttribute("data-reload", ""); b.className = "btn";
  box.append(h, p, q, b); document.body.append(box); b.focus(); }
function hologramPerson() { try { const r = JSON.parse(localStorage.getItem("holo.account") || "null"); return r && r.prism ? r : null; } catch (e) { return null; } }   // hosts/web/account.mjs RECORD

function hologramRendezvous(base) { const root = base.endsWith("/") ? base : base + "/";
  return { publish: (topic, text) => fetch(root + topic, { method: "POST", body: text }).then(r => { if (r.status === 429) throw Object.assign(new Error("rate limited"), { status: 429, retryAfter: Number(r.headers.get("retry-after")) || 0 }); if (!r.ok) throw Object.assign(new Error("the relay answered " + r.status), { status: r.status }); }),
    subscribe(topics, handler) { const open = topics.map(t => { const s = new EventSource(root + t + "/sse"); s.onmessage = e => { try { const d = JSON.parse(e.data); if (d.event === "message" && typeof d.message === "string") handler(d.topic || t, d.message); } catch {} }; return s; }); return () => open.forEach(s => s.close()); } }; }
`;

// The identity frame, published for this page alone with a relative host (./frame/), so it finds its panels and Prism ID
// beside the page at whatever origin serves view/. Built from the same sources as the shell's frame (hosts/web/frame/source),
// whose own copy keeps its absolute host. The page pins this build's SHA-256; the frame pins its panels and the panels pin
// Prism ID, each by SHA-256, so a part swapped by whoever serves the page is refused. Needs hosts/web/frame/build.mjs once (terser).
const FRAME_OUT = join(tmpdir(), "messenger-frame-" + process.pid);
execFileSync(process.execPath, [join(here, "..", "frame", "source", "frame", "publish.mjs"), FRAME_OUT, "cb45b67eb352879e914d54704f6b16ab0c317c98"], { stdio: "ignore", env: { ...process.env, PRISM_FRAME_HOST: "./frame/" } });
const FRAME = JSON.parse(await readFile(join(FRAME_OUT, "current.json"), "utf8")).sha256;
// The frame's theme in place of the page's own: always Hologram's tokens (the page's .prism classes), dark unless told.
// Listens for the window frame's message (hosts/web/window-frame: { hologramFrame: 1, type: "theme", theme }) from its parent at
// one of the frame origins fixed at build only. ?theme=light|dark|immersive is for looking at the page alone.
const THEME = `(() => { const root = document.documentElement, set = (t) => { if (t !== "light" && t !== "dark" && t !== "immersive") return;
    root.classList.add("prism"); root.classList.toggle("light", t === "light"); root.classList.toggle("dark", t !== "light"); root.classList.toggle("immersive", t === "immersive"); root.dataset.theme = t === "light" ? "light" : "dark"; };
  set(new URLSearchParams(location.search).get("theme") || "dark");
  if (new URLSearchParams(location.search).has("framed")) { root.classList.add("framed"); if (new URLSearchParams(location.search).get("framed") === "rows") root.classList.add("rows"); }
  const TONE = { talk: "--bg", column: "--panel", card: "--raise", line: "--line", row: "--sel", rowover: "--hover", box: "--box", boxedge: "--boxedge" };
  const tones = (t, v) => { for (const k in TONE) root.style.removeProperty(TONE[k]); if (t === "light" || !v || typeof v !== "object") return;
    for (const k in TONE) { const x = v[k]; if (typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x)) root.style.setProperty(TONE[k], x); } };
  addEventListener("message", (e) => { if (!__fromFrame(e)) return; const d = e.data; if (d && d.hologramFrame === 1 && d.type === "theme") { set(d.theme); tones(d.theme, d.tones); } });
})();
`;
// Hologram's look over the page's: the window frame's ground, lines, text and accent (hosts/web/window-frame.html at 46722bf).
const LOOK = `
.qs .sqw{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
.qs .o code{font:12px/1.4 ui-monospace,monospace;color:var(--ink2);background:var(--hover);border-radius:6px;padding:2px 6px}
#sqp:empty{display:none} #sqp .pv b,#sqp .pv span{display:inline} #sqp .pv>div{display:block;margin-top:2px;white-space:pre-wrap}
#sqp .pv{display:block;padding:6px 8px;border-radius:8px;overflow-wrap:anywhere;color:var(--ink2)}
#sqp .pv.on{background:var(--sel);color:var(--ink)}
.qs .fine{color:var(--ink2);font-size:.86em;margin:12px 8px 0}
@media (min-width:900px){.dlg:has(.sqw){width:min(940px,94vw);max-width:none} .qs .sqw{grid-template-columns:minmax(0,1fr) 320px} #sqp{position:sticky;top:0}}
.home .fine{color:var(--ink2);font-size:.86em;line-height:1.45;max-width:46ch;margin:20px auto 0;text-align:center}:root.prism{--ui:system-ui,-apple-system,"Segoe UI",sans-serif;--r:12px}
:root.prism.dark{--bg:#191919;--panel:#1f1f1f;--raise:#262626;--ink:#e6e6e6;--ink2:#a6a6a6;--ink3:#8a8a8a;--line:#282828;--hover:#282828;--sel:#2f2f2f;--accent:#5b9dff;--accent-ink:#0d1420;--ok:#3fbf7a;--warn:#e8a33a}
:root.prism.light{--bg:#fbfaf7;--panel:#f1efe9;--raise:#ffffff;--ink:#1b1b19;--ink2:#55534d;--ink3:#6f6c65;--line:#e2dfd6;--hover:#e9e6de;--sel:#dedad0;--accent:#2f6fde;--accent-ink:#ffffff}
:root.prism.immersive{--panel:rgba(10,10,12,.5);--raise:rgba(30,30,34,.94);--line:rgba(255,255,255,.12)}
:root.prism.immersive #list,:root.prism.immersive #panel,:root.prism.immersive #you{backdrop-filter:blur(22px) saturate(1.2)}
:root.prism #demo{display:none}
#stopped{position:fixed;inset:0;z-index:9999;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center}#stopped h2{margin:0;font-size:18px}#stopped p{margin:0;max-width:440px;color:var(--ink2)}#stopped button{margin-top:10px;padding:8px 16px;border-radius:8px;border:1px solid var(--line);background:var(--raise);color:var(--ink);cursor:pointer}
.access h4{margin:14px 0 6px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink2)}.access ul,.access ol{margin:0;padding-left:20px}.access li{padding:3px 0}.access small{color:var(--ink2);margin-left:6px}.access p{margin:0}
/* framed=rows: the frame draws the conversations, so this page shows only the open one. */
:root.framed.rows #nav,:root.framed.rows #list{display:none}
/* One column of sections with one-line rows, as the window frame draws its tree: a heading, then rows of one height. */
:root.prism{--row:40px;--pic:26px;--search:36px;--title:15px;--name:14px;--message:15px;--preview:13px}
:root.prism #flt{display:none}
:root.prism .search{margin:2px 10px 6px} :root.prism .search input{border-radius:8px;padding-left:38px;font-size:13px} :root.prism .search svg{left:12px;width:16px;height:16px;margin-top:-8px}
:root.prism .sect{font-size:12px;font-weight:500;letter-spacing:.01em;color:var(--ink3);padding:16px 16px 6px}
:root.prism #rooms .rw{margin:0 6px;width:calc(100% - 12px);padding:0 10px;border-radius:8px;gap:10px}
:root.prism #rooms .ri .grow{display:flex;align-items:center;gap:8px;min-width:0}
:root.prism #rooms .ri .t{flex:1;min-width:0} :root.prism #rooms .ri .tm,:root.prism #rooms .ri .row2 .p{display:none}
:root.prism #rooms .ri .row2{flex:none;display:flex;align-items:center;gap:6px}
:root.prism #rooms .ri .n{font-weight:500;color:var(--ink2)} :root.prism #rooms .ri.on .n,:root.prism #rooms .ri:hover .n{color:var(--ink)}
:root.prism #rooms .av{font-size:11px;box-shadow:none}
:root.prism #rooms .av.hash{background:none;color:var(--ink3);font-size:16px;font-weight:500;width:var(--pic);height:var(--pic);display:grid;place-items:center} :root.prism #rooms .ri.on .av.hash{color:var(--ink)}
:root.prism #nav{width:52px} :root.prism #nav button{font-size:0;min-height:44px} :root.prism #nav .pl{width:36px;height:36px;border-radius:10px} :root.prism #nav svg{width:20px;height:20px}
:root.prism #list,:root.prism #you{border-right-color:var(--line)}
:root.prism .bub{border-radius:14px}
:root.prism #tl{max-width:920px;margin-inline:auto;width:100%}
/* The look. One scale for corners; panels are cards on a darker ground; the open row is filled with the accent; a run of messages has one line naming its author. */
.by{display:none}
:root.prism{--r-chip:6px;--r-row:8px;--r-ctl:10px;--r-box:12px;--r-panel:14px;--row:34px;--pic:22px;--message:14px;--ui:Geist,Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
:root.prism.dark{--ground:#151312;--bg:#1e1c1b;--panel:#1e1c1b;--raise:#282624;--hover:#282624;--sel:#33302e;--ink:#f6f5f4;--ink2:#a6a4a2;--ink3:#8b8885;--line:#ffffff1a;--accent:#e7e5e3;--accent-ink:#1e1c1b}
:root.prism.light{--ground:#f3f3ee;--bg:#ffffff;--panel:#ffffff;--raise:#ffffff;--hover:#eae9e1;--sel:#e0dfd6;--ink:#302b28;--ink2:#6b6660;--ink3:#7d7872;--line:#deddd4;--accent:#302b28;--accent-ink:#f3f3ee}
:root.prism .by{display:flex;gap:8px;align-items:baseline;padding:0 6px 4px;font-size:12px;line-height:16px;color:var(--ink3)} :root.prism .by b{font-weight:600;color:var(--ink)} :root.prism .own .by{justify-content:flex-end}
:root.prism .bub .nm,:root.prism .msg.first .meta>span:not([class]){display:none}
:root.prism .bub,:root.prism .bub.tail,:root.prism .own .bub.tail{border-radius:var(--r-ctl);padding:8px 14px 6px} :root.prism .bub.tail:before{display:none}
:root.prism:not(.immersive) .own .bub:not(.uns){--b:var(--sel)}
:root.prism #rooms .rw{border-radius:var(--r-row)} :root.prism #rooms .ri{--pic:22px;height:var(--row);min-height:var(--row);margin-bottom:2px} :root.prism #rooms .ri .av,:root.prism #rooms .ri .meimg{width:var(--pic)!important;height:var(--pic)!important;min-width:0;flex:0 0 var(--pic);padding:0;border-radius:50%;box-sizing:border-box} :root.prism #rooms .ri.on{background:var(--sel)} :root.prism #rooms .ri.on .n,:root.prism #rooms .ri.on .av.hash{color:var(--ink)}
:root.prism .sect{font-size:14px;color:var(--ink2);padding:14px 18px 6px}
:root.prism #rooms .ri .n{font-size:14px} :root.prism #rooms .ri.on .n{font-weight:500}
:root.prism #tl .day:not(.new){display:flex;align-items:center;gap:14px;padding:0 24px} :root.prism #tl .day:not(.new):before,:root.prism #tl .day:not(.new):after{content:"";flex:1;height:1px;background:var(--line)} :root.prism #tl .day:not(.new) span{background:none;box-shadow:none;color:var(--ink2);font-size:12px;padding:0}
:root.prism .body a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
:root.prism .cbox{border-radius:var(--r-box)} :root.prism .search input{border-radius:var(--r-row)}
/* The message box is one card: the text on top, its signs in a row under it, send inside at the right. */
:root.prism #comp{padding:4px 16px 14px} :root.prism #comp .crow{position:relative;max-width:920px;margin-inline:auto}
:root.prism .cbox{background:var(--raise);border:1px solid var(--line);padding:6px 8px 4px}
:root.prism .cin{flex-wrap:wrap;align-items:center;min-height:0} :root.prism #ta{order:-1;flex:0 0 100%;padding:6px 6px 8px}
:root.prism .cin .icon{width:30px;height:30px;border-radius:var(--r-row);color:var(--ink2)} :root.prism .cin .icon svg{width:18px;height:18px}
:root.prism #send{position:absolute;right:8px;bottom:6px;width:30px;height:30px;border-radius:var(--r-row)} :root.prism #send svg{width:16px;height:16px} :root.prism #send:disabled{background:none;color:var(--ink3)}
/* The actions of a message, over it while the pointer is on it: react, reply, reply in thread, the rest. Never on touch. */
.hb{position:absolute;top:-14px;right:28px;z-index:2;display:flex;gap:2px;padding:2px;border-radius:var(--r-ctl,10px);background:var(--raise);border:1px solid var(--line);box-shadow:0 4px 14px #00000033;opacity:0;pointer-events:none;transition:opacity var(--t)}
.msg:not(.own) .hb{right:auto;left:64px} .msg:hover .hb,.msg:focus-within .hb{opacity:1;pointer-events:auto} @media (hover:none){.hb{display:none}}
.hb button{width:28px;height:28px;border-radius:var(--r-row,8px);display:grid;place-items:center;color:var(--ink2)} .hb button:hover{background:var(--hover);color:var(--ink)} .hb svg{width:16px;height:16px}
:root.prism .chv{display:none}
/* An agent's message: its own author line, a plain mark, squarer corners. */
.ag{font-style:normal;font-size:11px;line-height:14px;padding:0 6px;border-radius:5px;border:1px solid var(--line);color:var(--ink2)} :root.prism .msg.agent .bub{border-radius:4px}
.agb{margin-left:8px;padding:2px 8px;border-radius:6px;border:1px solid var(--line);font-size:12px;color:var(--ink)} .agb:hover{background:var(--hover)}
/* The message box takes the window frame's box tones when it sends them (dark only); otherwise the page's own. */
:root.prism .cbox{background:var(--box,var(--raise));border-color:var(--boxedge,var(--line))}
/* Inside the window frame its column replaces the page's rail and list: the conversation takes the width, the side panel its own. */
:root.framed.rows #app{grid-template-columns:minmax(0,1fr) auto!important} :root.framed.rows #room{grid-column:1} :root.framed.rows #panel{grid-column:2;width:340px}
/* Light and dark as the browser draws its own controls; the highlight in the shell's muted tone; fields and the thread reply box on the shell's corners. */
:root.prism.dark{color-scheme:dark;--hl:#282624} :root.prism.light{color-scheme:light;--hl:#eae9e1}
:root.prism .dlg input[type=text],:root.prism .pin,:root.prism .pk input,:root.prism .onb input,:root.prism .search input{border-radius:var(--r-ctl)}
:root.prism .tcomp textarea{min-height:40px;padding:9px 12px;border:1px solid var(--line);border-radius:var(--r-ctl);background:var(--bg);color:var(--ink);font:inherit;font-size:var(--message)}
:root.prism .tcomp{align-items:flex-end} :root.prism .tcomp .btn{height:40px}
/* Settings: a heading for where a group applies, and one line atop each screen. */
:root.prism #you .sect.scope{padding:16px 16px 6px;font-size:12px;color:var(--ink3)} :root.prism #you hr+.sect.scope{padding-top:6px}
.scopel{margin:8px 16px 4px;font-size:12px;line-height:16px;color:var(--ink3)}
/* Activity row, and the finder as one wide overlay. */
.actrow{display:none}
:root.prism .actrow{display:flex;align-items:center;gap:10px;margin:2px 6px 0;width:calc(100% - 12px);height:var(--row);padding:0 10px;border-radius:var(--r-row);color:var(--ink2);font-size:14px;font-weight:500;text-align:left} :root.prism .actrow:hover{background:var(--hover);color:var(--ink)} :root.prism .actrow svg{flex:none;margin:0 2px}
:root.prism .actrow i{font-style:normal;font-size:11px;font-weight:600;min-width:18px;height:18px;padding:0 5px;border-radius:9px;display:grid;place-items:center;background:var(--accent);color:var(--accent-ink)}
:root.prism .dlg:has(>.kq){width:min(680px,100%);max-height:min(560px,100%);border-radius:var(--r-panel);border:1px solid var(--line)} :root.prism .dlg:has(>.kq)>header{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
:root.prism .kq{padding:0;display:flex;flex-direction:column;min-height:0} :root.prism .kq #q{border:0;border-bottom:1px solid var(--line);border-radius:0;background:none;font-size:18px;padding:18px 20px;outline:none}
:root.prism .kq #qr{padding:8px;overflow:auto;min-height:120px} :root.prism .kq #qr .o{border-radius:var(--r-row);min-height:40px} :root.prism .kq #qr .o.on{background:var(--hover)} :root.prism .kq #qr .sect{padding:8px 10px 4px}
:root.prism .kh{display:flex;gap:18px;padding:10px 16px;border-top:1px solid var(--line);color:var(--ink3);font-size:12px} :root.prism .kh span{display:flex;align-items:center;gap:6px} :root.prism .kh b{font:inherit;font-weight:500;font-size:11px;min-width:18px;padding:1px 5px;border-radius:5px;border:1px solid var(--line);color:var(--ink2);text-align:center}
@media (min-width:900px){
:root.prism:not(.immersive):not(.framed) body,:root.prism:not(.immersive):not(.framed) #app{background:var(--ground)}
:root.prism:not(.immersive):not(.framed) #nav{background:none;border-right:0}
:root.prism:not(.immersive):not(.framed) #list,:root.prism:not(.immersive):not(.framed) #you,:root.prism:not(.immersive):not(.framed) #room,:root.prism:not(.immersive):not(.framed) #panel{margin:8px 8px 8px 0;height:calc(100% - 16px);border:0;border-radius:var(--r-panel);background:var(--bg);overflow:hidden}
}
`;
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const get = async (u) => { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };

await rm(join(here, "view"), { recursive: true, force: true });
await mkdir(join(here, "view"), { recursive: true });
let pin, named;
if (REFRESH) {
  for (const d of ["engine", "carried"]) await rm(join(here, d), { recursive: true, force: true });

  // 1. the runtime is not refreshed from the checkout: it is prism-code at RUNTIME.version from npm, the files browser.mjs and
  // index.mjs import at load time, copied unchanged (worker-runtime/packaging.json; check-carried.mjs --runtime-tarball).
  const { blake3Hex } = await import(new URL("./worker-runtime/index.mjs", import.meta.url).href);

  // 2. the engine, by the page's own checker
  const { fetchEngine, pinned } = await mod("client/tests/fetch-engine.mjs");
  pin = await pinned();
  await fetchEngine(pin.version, join(here, "engine", pin.version));

  // 3. the rules holo
  named = JSON.parse(new TextDecoder().decode(await get(HOLO_SITE + "holo.json")));
  const holo = await get(named.url);
  if (blake3Hex(holo) !== named.blake3 || sha256(holo) !== named.sha256) throw new Error("the rules holo is not the one its publisher names");
  await writeFile(join(here, "app.holo"), holo);

  // 4. the emoji graphics, as the client packs them (unchanged graphics, CC-BY 4.0; see licences/ and the README)
  await mkdir(join(here, "carried", "emoji"), { recursive: true });
  for (const v of (await readdir(join(src, "client", "emoji"))).filter((n) => /^v/.test(n))) await cp(join(src, "client", "emoji", v), join(here, "carried", "emoji", v), { recursive: true });
  // The client page is carried with a few comment edits, never a code edit: the exact replacements are in a file kept
  // outside the repository and named by CARRIED_EDITS. Each must match once. check-carried.mjs counts the lines that differ.
  let client = await readFile(join(src, "client", "index.html"), "utf8");
  const edits = process.env.CARRIED_EDITS ? JSON.parse(await readFile(process.env.CARRIED_EDITS, "utf8")) : [];
  for (const [find, put] of edits) { if (client.split(find).length !== 2) throw new Error("a carried edit does not match once"); client = client.replace(find, () => put); }
  await writeFile(join(here, "carried", "client.html"), client);
} else {
  const kept = JSON.parse(await readFile(join(here, "carried.json"), "utf8"));
  pin = { version: kept.engine.version, commit: kept.engine.commit }; named = kept.rules;
}

await cp(join(here, "carried", "emoji"), join(here, "view", "emoji"), { recursive: true });

// 5. the page, split
let html = await readFile(join(here, "carried", "client.html"), "utf8");
const applied = [];
for (const [find, put, why] of PATCHES) { const n = html.split(find).length - 1; if (n !== 1) throw new Error(`expected once, found ${n} times: ${find.slice(0, 60)}`); html = html.replace(find, typeof put === "function" ? put : () => put); applied.push({ find, put, why }); }
const style = /<style>([\s\S]*?)<\/style>/.exec(html), scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (!style || scripts.length !== 2) throw new Error("the page is not one style and two scripts any more");
await writeFile(join(here, "view", "messenger.css"), style[1] + String.fromCharCode(10) + LOOK);
await writeFile(join(here, "view", "messenger-theme.js"), FRAMES_JS + THEME);
const __doorRoute = (t) => t.split(".innerHTML = ").join(".pageMarkup = ").split(".insertAdjacentHTML(").join(".addPageMarkup(");
{ const k = TRUSTED.indexOf("// ONE DOOR BEGIN"), e = TRUSTED.indexOf("// ONE DOOR END"); if (k < 0 || e < k) throw new Error("the one door is not marked"); }
await writeFile(join(here, "view", "messenger.js"), FRAMES_JS + TRUSTED.slice(0, TRUSTED.indexOf("// ONE DOOR BEGIN")) + TRUSTED.slice(TRUSTED.indexOf("// ONE DOOR BEGIN"), TRUSTED.indexOf("// ONE DOOR END")) + __doorRoute(TRUSTED.slice(TRUSTED.indexOf("// ONE DOOR END")) + RENDEZVOUS + scripts[1][1].split('onclick="location.reload()"').join("data-reload").split("${" + "esc(").join("${" + "slot(")));   // text put straight into a template goes in as a slot
{ const h = await readFile(join(here, "search-rule", "search-rule.holo")), { blake3Hex } = await import(new URL("./worker-runtime/index.mjs", import.meta.url).href);
  if (blake3Hex(new Uint8Array(h)) !== SEARCH_RULE.blake3) throw new Error("search-rule/search-rule.holo is not the pinned search rule"); await writeFile(join(here, "view", "search-rule.holo"), h); }
{ const p = await readFile(join(here, "dompurify", "purify.min.js")); if (createHash("sha256").update(p).digest("hex") !== PURIFY.sha256) throw new Error("dompurify/purify.min.js is not the pinned sanitiser release " + PURIFY.version); await writeFile(join(here, "view", "purify.min.js"), p); }
html = html.replace(style[0], '<link rel="stylesheet" href="messenger.css">').replace(scripts[0][0], '<script src="messenger-theme.js"></script>').replace(scripts[1][0], '<script src="purify.min.js"></script><script src="messenger.js"></script>');
await writeFile(join(here, "view", "index.html"), html.replace("<head>", "<head>" + String.fromCharCode(10) + CSP).replace("<title>Holo Messenger</title>", "<title>Messenger</title>"));

const outside = [...new Set([...(html + scripts[1][1]).matchAll(/https?:\/\/[a-zA-Z0-9.-]+/g)].map((m) => m[0]))].sort();
await writeFile(join(here, "carried.json"), JSON.stringify({ source: { repository: "Hologram-Technologies/holo-messenger", commit: "7ccd3b28cbfae4148ae02fba3a33a545fdb5e4f1", licence: "MIT OR Apache-2.0" },
  engine: { repository: "UOR-Foundation/uor-comms", ...pin, licence: "MIT OR Apache-2.0", vendored: "@noble/post-quantum 0.7.1, curves 2.4.0, hashes 2.4.0 (MIT)" },
  searchRule: { file: "search-rule/search-rule.holo", ...SEARCH_RULE, model: "search-rule/src/App.lex.tex" }, runtime: { package: "prism-code", ...RUNTIME, licence: "MIT", files: "worker-runtime/packaging.json" }, rules: named, sanitiser: { name: "DOMPurify", repository: "cure53/DOMPurify", file: "dist/purify.min.js", licence: "MPL-2.0 OR Apache-2.0 (taken under Apache-2.0)", copyright: "(c) Cure53 and other contributors", ...PURIFY }, relay: RELAY, stun: STUN, changes: applied.map(({ why }) => why), hostsStillNamedInThePage: outside }, null, 2) + "\n");
console.log("assembled", { engine: pin.version.slice(0, 12), holo: named.blake3.slice(0, 12), hostsStillNamedInThePage: outside });

// The page is served alone at an origin of its own, where only view/ is served. So view/ is made whole: the engine, the
// rules archive, the runtime and the pinned identity frame are copied in beside the page, and the page names them there.
// Each is still checked as before when the page loads them (the engine against its manifest, the archive and the frame
// against their pinned hashes).
{
  const js = join(here, "view", "messenger.js"), moves = [['new URL("../engine/", document.baseURI)', 'new URL("./engine/", document.baseURI)'], ['new URL("../app.holo", HOME)', 'new URL("./app.holo", HOME)'],
    ['import("../worker-runtime/index.mjs")', 'import("./worker-runtime/index.mjs")'], ["new URL(`../../frame/published/${PRFRAME}/prism-frame.mjs`, HOME)", "new URL(`./frame/${PRFRAME}/prism-frame.mjs`, HOME)"]];
  let s = await readFile(js, "utf8");
  for (const [a, b] of moves) { const n = s.split(a).length - 1; if (n < 1) throw new Error("view/ cannot be made whole: not found " + a); s = s.split(a).join(b); }
  await writeFile(js, s);
  for (const d of ["engine", "worker-runtime", "frame"]) await rm(join(here, "view", d), { recursive: true, force: true });
  await cp(join(here, "engine"), join(here, "view", "engine"), { recursive: true });
  await cp(join(here, "worker-runtime"), join(here, "view", "worker-runtime"), { recursive: true });
  await cp(join(here, "app.holo"), join(here, "view", "app.holo"));
  await cp(FRAME_OUT, join(here, "view", "frame"), { recursive: true }); await rm(FRAME_OUT, { recursive: true, force: true });   // the frame built above, its panels, Prism ID and backdrops
  if (/\.\.\/(engine|app\.holo|worker-runtime|\.\.\/frame)/.test(s)) throw new Error("view/ still names a part outside it");
  // Inside Hologram the page is "Messenger", as the frame names it. The licence entry keeps the carried work's own name.
  const keep = "g(\"Holo Messenger\"", held = "\u0000licence\u0000";
  let named = s.split(keep).join(held).split("Holo Messenger").join("Messenger").split(held).join(keep);
  if (named.split(keep).length !== 2) throw new Error("the licence entry was not found once");
  await writeFile(js, named);
  const page = join(here, "view", "index.html"); await writeFile(page, (await readFile(page, "utf8")).split("Holo Messenger").join("Messenger"));
}
