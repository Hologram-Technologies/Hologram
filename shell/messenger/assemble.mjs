// Assembles Messenger's page from Hologram-Technologies/holo-messenger (archived; MIT OR Apache-2.0, The UOR Foundation)
// into this folder, so that nothing is fetched from an outside site when the page starts. LOCAL TRIAL: not wired into
// the shell, not under the shell's content policy yet (see README.md, "Not done").
//   node shell/messenger/assemble.mjs <path to a holo-messenger checkout at 7ccd3b2>
// What it carries, each checked as its source checks it:
//   view/            the client page, its style and script split into files, with the changes listed in PATCHES
//   view/emoji/      the emoji graphics
//   worker-runtime/  the locked prism-code runtime the page imports (holo-messenger's bootstrap/worker-runtime.mjs)
//   engine/<v>/      the uor-comms engine at the page's pin: every file's BLAKE3 against the manifest
//   app.holo         the proved rules holo, by the BLAKE3 and SHA-256 its publisher names
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// With no argument the page is assembled from the parts carried in this folder: no network and no second checkout.
// With a holo-messenger checkout the carried parts are refreshed from it and from their pins first.
const REFRESH = Boolean(process.argv[2]);
const src = resolve(process.argv[2] ?? "");
const mod = (p) => import(pathToFileURL(join(src, p)).href);
const RELAY = "https://relay.gethologram.ai";            // shell/relay.mjs RELAY_DEFAULT
const STUN = "stun:stun.cloudflare.com:3478";            // shell/relay.mjs STUN_DEFAULT
const HOLO_SITE = "https://hologram-technologies.github.io/holo-messenger/";

// Each change: what to find (exactly once), what to put, and the rule it serves.
const PATCHES = [
  ['const HOME = HS ? "https://hologram-technologies.github.io/holo-messenger/messenger/" : document.baseURI;', "const HOME = document.baseURI;", "rules, frame and emoji are read from this folder, never an outside site"],
  ['base: "https://uor-foundation.github.io/uor-comms/engine/" };', 'base: new URL("../engine/", document.baseURI).href };', "the engine is carried here, pinned and checked, not fetched from a public site"],
  ["function qRoom() { if (QR) return QR;", "function qRoom() { return null; if (QR) return QR;", "the page's own Q chat posted questions in clear to a server; Q is the frame's"],
  ['const QAPI = "https://q.uor.foundation/ask"', 'const QAPI = ""', "no address for that server is kept"],
  ['QPIC = "https://raw.githubusercontent.com/UOR-Foundation/q/2f4e8d430a4d191485d16988c8d0796a065a8d7c/assets/brand/orb/q-orb-128.png"', 'QPIC = ""', "no picture is fetched from an outside site"],
  ["new URL(`frame/${PRFRAME}/prism-frame.mjs`, HOME)", "new URL(`../../frame/published/${PRFRAME}/prism-frame.mjs`, HOME)", "the identity frame is Hologram's own (shell/frame), whose relay is Hologram's, not the page's pinned copy whose relay is ntfy.sh"],
  ['const PRFRAME = "9dc2d87334821dc739e34545b4a845ffd25987b702987503d1282761a47e5813"', () => `const PRFRAME = ${JSON.stringify(FRAME)}`, "pinned to the frame this checkout built (shell/frame/published/current.json)"],
  ["function welcome() {   // the first screen of a browser with no identity\n", "function welcome() {   // the first screen of a browser with no identity\n  if (hologramPerson()) return engineStart();   // signed in to Hologram on this origin: nothing to create, no screen\n", "signed in to Hologram is signed in to Messenger: no welcome step"],
  ["function askName() {", 'function askName() { const hp = hologramPerson(); if (hp && hp.name && hologramBound() && !S.holoNamed) { S.holoNamed = 1; if (setName("me", hp.name)) return firstRun(); } if (hp && !hologramBound() && !S.holoTold) { S.holoTold = 1; toastMsg("Not your Hologram account yet", "This chat identity was made in this browser and is not the one your Hologram account holds. Your account name is not used.", [["OK", () => {}]], 0); }', "the name is the Hologram account's: no name step"],
  ['if (!EN.meta.get("noticed")) return notice();', 'if (!EN.meta.get("noticed")) { engMeta("noticed", 1); toastMsg("Before you start", "Messages go device to device, sealed. Both people must be online at the same time. A relay sets up the connection and sees your network address.", [["OK", () => {}]], 0); }', "the limits are still said once, without a screen that must be pressed through"],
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
  ["function drawList() { qEnsure();", "function drawList() { qEnsure(); frameTell();", "each redraw of the list tells the frame, if framed and changed"],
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
];
// Hologram's relay takes one topic per stream; the engine's ntfy adapter asks for a comma-joined list.
// The page's own policy, in the shape of the shell's (shell/index.html), as the first element of its head. Differences, each
// because this page needs it: pictures and media it makes itself (blob:, data:), style attributes in its markup
// (style-src-attr), no frames, the relay as the one outside host, and its own Trusted Types policy name.
// For a two-origin trial on one computer only: the frame is built for one host, so the second origin must be let to fetch it.
const TRIAL = process.env.MESSENGER_TRIAL_CONNECT ? " " + process.env.MESSENGER_TRIAL_CONNECT : "";
const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' ${RELAY}${TRIAL}; worker-src 'self' blob:; form-action 'none'; base-uri 'none'; object-src 'none'; require-trusted-types-for 'script'; trusted-types messenger-parse prism-frame prism-panels">`;
// STOPGAP, said plainly: the carried page sets markup from strings in about 70 places, escaping outside values with its own
// esc(). Until those are rewritten to build nodes, the page's one policy, "messenger", is a filter: every string set as
// markup is parsed into an inert document, cut down to an allowlist of elements and attributes, and written back. Anything
// else is dropped and counted (globalThis.__ttDropped). A second policy, "messenger-parse", exists only to hand the string
// to that inert parser and is used nowhere else. This is a filter on top of the page's own escaping, not the rewrite.
const TRUSTED = `
const __ttTags = new Set("div button span p svg h1 h2 h3 h4 small header footer path b i input hr circle label img rect video a br progress code s textarea del ins li ul ol ellipse mark section form audio u g line polyline polygon strong em".split(" "));
const __ttShapes = new Set("path circle rect ellipse line polyline polygon g".split(" "));   // all an svg may hold here: no title, desc or foreign object, where markup could change meaning
const __ttGone = new Set("script iframe object embed style link meta base template noscript foreignobject math frame frameset applet".split(" "));
const __ttAttrs = new Set("class id style role type placeholder autocomplete value maxlength alt title width height tabindex rows max min name spellcheck inputmode preload target rel dir lang hidden disabled checked readonly selected open controls muted loop playsinline for accept multiple download viewbox d cx cy r rx ry x y x1 y1 x2 y2 points fill stroke stroke-width stroke-linecap stroke-linejoin transform opacity fill-rule clip-rule xmlns".split(" "));
globalThis.__ttDropped = [];
const __ttUrl = (name, v) => { const t = v.trim().toLowerCase(), c = t.indexOf(":"), sl = t.search(/[/?#]/);
  if (c < 0 || (sl >= 0 && sl < c)) return !t.startsWith("//");   // relative to this origin; never another host by a leading double slash
  if (name === "href") return /^(https|mailto):/.test(t);   // a link goes to https or mailto only
  return /^blob:/.test(t) || /^data:image[/](png|jpeg|gif|webp);base64,/.test(t); };
const __ttClean = (node) => { for (const el of [...node.children]) { const tag = el.localName.toLowerCase();
    if (!__ttTags.has(tag)) { __ttDropped.push("<" + tag + ">"); if (__ttGone.has(tag)) el.remove(); else el.replaceWith(document.createTextNode(el.textContent)); continue; }
    for (const a of [...el.attributes]) { const n = a.name.toLowerCase(), url = n === "href" || n === "src" || n === "poster";
      const ok = url ? __ttUrl(n, a.value) : (__ttAttrs.has(n) || /^(aria|data)-[a-z0-9-]+$/.test(n)) && !(n === "style" && /expression|javascript:|@import/i.test(a.value));
      if (!ok) { __ttDropped.push(tag + " " + n); el.removeAttribute(a.name); } }
    if (tag === "a" && el.getAttribute("target")) el.setAttribute("rel", "noopener noreferrer");
    if (tag === "svg") for (const inner of [...el.querySelectorAll("*")]) if (!__ttShapes.has(inner.localName.toLowerCase())) { __ttDropped.push("svg <" + inner.localName + ">"); inner.remove(); }
    __ttClean(el); } };
const __ttParse = globalThis.trustedTypes && trustedTypes.createPolicy ? trustedTypes.createPolicy("messenger-parse", { createHTML: (s) => s }) : null;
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
      if ((name === "href" || name === "src" || name === "poster") ? !__ttUrl(name, v) : name === "style") { __ttDropped.push(n.localName + " " + name + " (filled)"); n.removeAttribute(a.name); } else n.setAttribute(a.name, v); } } };
// One parse, no second one: the string is parsed into an inert document, cut to the allowlist, its slots filled, and the
// nodes themselves are moved into the page. Nothing is written back to a string and read again.
const __ttBuild = (s, inSvg) => { const html = "<template>" + (inSvg ? "<svg>" + s + "</svg>" : s) + "</template>";
  const doc = new DOMParser().parseFromString(__ttParse ? __ttParse.createHTML(html) : html, "text/html"), t = doc.querySelector("template");
  if (!t) { __ttDropped.push("unparsed"); return document.createDocumentFragment(); }
  __ttClean(t.content); __slotFill(t.content);
  const out = document.createDocumentFragment(), from = inSvg ? t.content.querySelector("svg") : t.content;
  if (from) for (const c of [...from.childNodes]) out.append(document.adoptNode(c));
  return out; };
const __svgNs = "http://www.w3.org/2000/svg";
{ const dIn = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML"), dOut = Object.getOwnPropertyDescriptor(Element.prototype, "outerHTML");
  Object.defineProperty(Element.prototype, "innerHTML", { ...dIn, set(v) { if (typeof v !== "string") return dIn.set.call(this, v); const el = this.localName === "template" ? this.content : this; el.replaceChildren(__ttBuild(v, this.namespaceURI === __svgNs && this.localName !== "foreignObject")); } });
  Object.defineProperty(Element.prototype, "outerHTML", { ...dOut, set(v) { if (typeof v !== "string") return dOut.set.call(this, v); const p = this.parentElement; this.replaceWith(__ttBuild(v, !!p && p.namespaceURI === __svgNs)); } });
  const ins = Element.prototype.insertAdjacentHTML; Element.prototype.insertAdjacentHTML = function (where, v) { if (typeof v !== "string") return ins.call(this, where, v);
    const w = String(where).toLowerCase(), outside = w === "beforebegin" || w === "afterend", ctx = outside ? this.parentElement : this, f = __ttBuild(v, !!ctx && ctx.namespaceURI === __svgNs);
    if (w === "beforebegin") this.before(f); else if (w === "afterbegin") this.prepend(f); else if (w === "beforeend") this.append(f); else if (w === "afterend") this.after(f); else throw new SyntaxError("insertAdjacentHTML: " + where); };
  // A marker must never reach a person through a sink that is not markup: these fill it as plain text (or, for a file the page writes, as escaped text).
  const dText = Object.getOwnPropertyDescriptor(Node.prototype, "textContent"); Object.defineProperty(Node.prototype, "textContent", { ...dText, set(v) { dText.set.call(this, typeof v === "string" ? __slotOut(v) : v); } });
  const dInner = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText"); Object.defineProperty(HTMLElement.prototype, "innerText", { ...dInner, set(v) { dInner.set.call(this, typeof v === "string" ? __slotOut(v) : v); } });
  const setA = Element.prototype.setAttribute; Element.prototype.setAttribute = function (n, v) { return setA.call(this, n, typeof v === "string" ? __slotOut(v) : v); };
  const dTitle = Object.getOwnPropertyDescriptor(Document.prototype, "title"); Object.defineProperty(Document.prototype, "title", { ...dTitle, set(v) { dTitle.set.call(this, __slotOut(String(v))); } });
  const amp = (t) => t.split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;").split('"').join("&quot;").split("'").join("&#39;");
  const B = globalThis.Blob; globalThis.Blob = function (parts, opts) { return new B(Array.isArray(parts) ? parts.map((x) => typeof x === "string" ? __slotOut(x, amp) : x) : parts, opts); }; globalThis.Blob.prototype = B.prototype;
  if (navigator.clipboard && navigator.clipboard.writeText) { const wr = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = (t) => wr(__slotOut(String(t))); } }
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-reload]")) location.reload(); });
`;
const RENDEZVOUS = `
// Text held for a direct chat not yet joined, kept across a reload. Plain text only (a reply or a file is not kept), in this browser's storage.
function heldAll() { try { return JSON.parse(localStorage.getItem("messenger.held") || "{}") || {}; } catch (e) { return {}; } }
function heldRead(r) { const v = heldAll()[r.id]; return Array.isArray(v) ? v.filter((t) => typeof t === "string") : []; }
function heldKeep(r) { try { const a = heldAll(), t = (r.heldOut || []).filter((h) => { const x = h[1] || {}; return !(x.reply || x.fwd || x.poll || x.card || x.loc || x.link || (x.kind && x.kind !== 1)); }).map((h) => h[0]); if (t.length) a[r.id] = t; else delete a[r.id]; localStorage.setItem("messenger.held", JSON.stringify(a)); } catch (e) {} }
// The left column's sections, as Messenger.Column states them (shell/messenger/model/column.lex.tex): every conversation is in
// exactly one, by this order of tests. A hand copy of the model until the page asks the built archive.
const COLUMN = ["Invitations", "Favourites", "Groups", "People"];
function columnSection(r) { return r.invite ? 0 : r.fav ? 1 : !r.dm ? 2 : 3; }
// Whether the chat identity is the account's: the account record's Prism ID (a sha256 address) against the engine's own.
function hologramBound() { const p = hologramPerson(); try { return !!(p && EN.me && p.prism === "sha256:" + EN.me.hex); } catch (e) { return false; } }
// When framed: tell the window frame the conversations as plain facts, and open one when it asks. Same origin, parent only.
// The format is the frame owner's proposal and is not final: { hologramFrame: 1, type: "rooms", total, rooms: [{ id, name, section, unread, muted }] }.
let frameSaid = "";
function frameTell() { if (parent === window || !document.documentElement.classList.contains("framed")) return;
  const all = S.rooms.slice().sort((x, y) => columnSection(x) - columnSection(y) || listOrder(x, y)), ok = (r) => /^[a-z0-9.-]{1,64}$/.test(r.id);
  const rooms = all.filter(ok).slice(0, 50).map((r) => ({ id: r.id, name: String(r.name || "").slice(0, 80), section: columnSection(r) + 1, unread: unread(r), muted: muted(r) }));
  const msg = { hologramFrame: 1, type: "rooms", total: all.reduce((n, r) => n + (muted(r) ? 0 : unread(r)), 0), rooms }, text = JSON.stringify(msg);
  if (text === frameSaid) return; frameSaid = text; parent.postMessage(msg, location.origin); }
addEventListener("message", (e) => { if (e.source !== parent || parent === window || e.origin !== location.origin) return; const d = e.data;
  if (d && d.hologramFrame === 1 && d.type === "open" && typeof d.id === "string" && R(d.id)) openRoom(d.id); });
// The access record of a room: who is in it and every decision about who may be, read from the room's own signed events.
// accessDecision is a hand copy of Messenger.Record::accessDecision (model/src/Messenger/Record.lex.tex): joining, leaving,
// inviting, removing, banning, unbanning, a change of power and the room's creation are decisions; a message, a removal of a
// message and a setting are not. Names are plain text. Nothing here decides access: the room kernel did, and this only shows it.
const accessDecision = (a) => (a <= 5 || a === 7 || a === 9) ? 1 : 0;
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
    + "<p><small>" + rows.length + " decisions, each a signed event the room's rules admitted. Refused ones are not kept.</small></p></div>"); }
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
function hologramPerson() { try { const r = JSON.parse(localStorage.getItem("holo.account") || "null"); return r && r.prism ? r : null; } catch (e) { return null; } }   // shell/account.mjs RECORD

function hologramRendezvous(base) { const root = base.endsWith("/") ? base : base + "/";
  return { publish: (topic, text) => fetch(root + topic, { method: "POST", body: text }).then(r => { if (r.status === 429) throw Object.assign(new Error("rate limited"), { status: 429, retryAfter: Number(r.headers.get("retry-after")) || 0 }); if (!r.ok) throw Object.assign(new Error("the relay answered " + r.status), { status: r.status }); }),
    subscribe(topics, handler) { const open = topics.map(t => { const s = new EventSource(root + t + "/sse"); s.onmessage = e => { try { const d = JSON.parse(e.data); if (d.event === "message" && typeof d.message === "string") handler(d.topic || t, d.message); } catch {} }; return s; }); return () => open.forEach(s => s.close()); } }; }
`;

const FRAME = JSON.parse(await readFile(join(here, "..", "frame", "published", "current.json"), "utf8")).sha256;   // node shell/frame/build.mjs first
// The frame's theme in place of the page's own: always Hologram's tokens (the page's .prism classes), dark unless told.
// Listens for the window frame's message (shell/window-frame: { hologramFrame: 1, type: "theme", theme }) from its parent at
// this origin only. ?theme=light|dark|immersive is for looking at the page alone.
const THEME = `(() => { const root = document.documentElement, set = (t) => { if (t !== "light" && t !== "dark" && t !== "immersive") return;
    root.classList.add("prism"); root.classList.toggle("light", t === "light"); root.classList.toggle("dark", t !== "light"); root.classList.toggle("immersive", t === "immersive"); root.dataset.theme = t === "light" ? "light" : "dark"; };
  set(new URLSearchParams(location.search).get("theme") || "dark");
  if (new URLSearchParams(location.search).has("framed")) { root.classList.add("framed"); if (new URLSearchParams(location.search).get("framed") === "rows") root.classList.add("rows"); }
  addEventListener("message", (e) => { if (e.source !== parent || e.origin !== location.origin) return; const d = e.data; if (d && d.hologramFrame === 1 && d.type === "theme") set(d.theme); });
})();
`;
// Hologram's look over the page's: the window frame's ground, lines, text and accent (shell/window-frame.html at 46722bf).
const LOOK = `:root.prism{--ui:system-ui,-apple-system,"Segoe UI",sans-serif;--r:12px}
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
`;
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const get = async (u) => { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };

await rm(join(here, "view"), { recursive: true, force: true });
await mkdir(join(here, "view"), { recursive: true });
let pin, named;
if (REFRESH) {
  for (const d of ["worker-runtime", "engine", "carried"]) await rm(join(here, d), { recursive: true, force: true });

  // 1. the runtime
  const { prepareWorkerRuntime } = await mod("bootstrap/worker-runtime.mjs");
  await prepareWorkerRuntime(here, join(src, "try", "vendor"));
  const { blake3Hex } = await mod("try/vendor/prism-code/src/index.mjs");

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
await writeFile(join(here, "view", "messenger-theme.js"), THEME);
await writeFile(join(here, "view", "messenger.js"), TRUSTED + RENDEZVOUS + scripts[1][1].split('onclick="location.reload()"').join("data-reload").split("${" + "esc(").join("${" + "slot("));   // text put straight into a template goes in as a slot
html = html.replace(style[0], '<link rel="stylesheet" href="messenger.css">').replace(scripts[0][0], '<script src="messenger-theme.js"></script>').replace(scripts[1][0], '<script src="messenger.js"></script>');
await writeFile(join(here, "view", "index.html"), html.replace("<head>", "<head>" + String.fromCharCode(10) + CSP).replace("<title>Holo Messenger</title>", "<title>Messenger</title>"));

const outside = [...new Set([...(html + scripts[1][1]).matchAll(/https?:\/\/[a-zA-Z0-9.-]+/g)].map((m) => m[0]))].sort();
await writeFile(join(here, "carried.json"), JSON.stringify({ source: { repository: "Hologram-Technologies/holo-messenger", commit: "7ccd3b28cbfae4148ae02fba3a33a545fdb5e4f1", licence: "MIT OR Apache-2.0" },
  engine: { repository: "UOR-Foundation/uor-comms", ...pin, licence: "MIT OR Apache-2.0", vendored: "@noble/post-quantum 0.7.1, curves 2.4.0, hashes 2.4.0 (MIT)" },
  rules: named, relay: RELAY, stun: STUN, changes: applied.map(({ why }) => why), hostsStillNamedInThePage: outside }, null, 2) + "\n");
console.log("assembled", { engine: pin.version.slice(0, 12), holo: named.blake3.slice(0, 12), hostsStillNamedInThePage: outside });
