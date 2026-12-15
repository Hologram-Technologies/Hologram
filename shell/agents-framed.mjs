// The chat page inside Hologram's window frame (window-frame.html frames agents.html as agents.html?framed). The frame
// draws the column and the strip, so the page shows the chat alone, tells the frame which projects this browser
// remembers and which is open, and opens the one the frame names. Only the page that frames it, of this same origin, is
// told or heard, and it may name only a project remembered here, or none (a new chat). Anywhere else, in a tab of its
// own or framed by another page of the site, every call here does nothing and the chat is the one it always was.
import { addressOf } from "./web-page.mjs";

// A chat begun by a message is named, for a person, by that first message's first words (to 40 characters, cut at a
// word, with an ellipsis); a project not begun so keeps its own name. The id stays the project's own.
function readableName(p) {
  const first = String((p.chats ?? []).at(-1)?.title ?? "").replace(/\s+/g, " ").trim();
  // Only a project named from its first message (its name that message as a slug) is renamed; any other keeps its own.
  const bare = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "");
  const name = bare(p.name ?? "");
  if (!first || !name || !bare(first).startsWith(name)) return String(p.name ?? "");
  if (first.length <= 40) return first;
  const cut = first.slice(0, 40); const at = cut.lastIndexOf(" ");
  return `${(at > 20 ? cut.slice(0, at) : cut).replace(/[\s,.;:!?]+$/, "")}…`;
}

const nothing = () => {};
const ALONE = Object.freeze({ chat: "./agents-panel.html", chats: nothing, chosen: nothing, placed: nothing, begun: nothing, address: nothing, viewed: nothing, settings: nothing });

/**
 * What agents.mjs calls: `chat` is the address of the page that draws the conversation; `chats()` says the list again;
 * `chosen()` after another chat is chosen; `placed(m)` where the pickers were put; `begun()` at a first message;
 * `address(url, words)` what the panel's tab shows; `viewed()` when the panel changed; `settings(open)`. `panel` and
 * `find` are asked for when used, since the page makes them later.
 */
export function framedChat({ $, state, remembered, choose, place, post, panel, find }) {
  if (window.parent === window || !new URLSearchParams(location.search).has("framed")) return ALONE;
  document.body.classList.add("framed");
  const tellFrame = () => {
    window.parent.postMessage({ hologramFrame: 1, type: "chats", current: state.open?.id ?? "", list: remembered().map((p) => ({ id: p.id, name: readableName(p), agent: Boolean(p.agent), chats: (p.chats ?? []).length, changed: Number(state.changed.get(p.id) ?? 0), working: state.working.has(p.id), unread: state.unread.has(p.id) })) }, location.origin);
  };
  let subject = { name: "", text: "", beside: false, hint: "" };
  const showSubject = () => {
    const inner = $("chat").contentDocument, box = inner?.querySelector(".composer");
    // Beside a page being browsed the chat is that page's assistant: its box at the foot, the page named over it.
    document.documentElement.classList.toggle("beside", subject.beside);
    inner?.documentElement?.classList.toggle("beside", subject.beside);
    if (!box) return;
    const words = box.querySelector("textarea");
    // The panel writes its own hint in the box as its mode changes: beside a page the frame's hint is kept over it.
    if (words) {
      const hint = () => { const want = subject.beside && subject.hint ? subject.hint : (words.dataset.own ?? words.placeholder); if (words.placeholder !== want) { if (!subject.beside) return; words.dataset.own = words.placeholder; words.placeholder = want; } };
      if (subject.beside) hint(); else if (words.dataset.own !== undefined && words.placeholder === subject.hint) words.placeholder = words.dataset.own;
      if (!words.dataset.watched) { words.dataset.watched = "1"; new inner.defaultView.MutationObserver(hint).observe(words, { attributes: true, attributeFilter: ["placeholder"] }); }
    }
    let chip = box.querySelector(":scope > .subject");
    if (!chip) {
      chip = inner.createElement("button"); chip.type = "button"; chip.className = "subject";
      chip.addEventListener("click", () => { const t = box.querySelector("textarea"); if (t && subject.text) { t.value = subject.text; t.dispatchEvent(new Event("input", { bubbles: true })); t.focus(); } });
      box.append(chip);
    }
    chip.hidden = !subject.name; chip.textContent = subject.name; chip.title = subject.text;
  };
  let atHome = false;
  // Says again what the conversation shows, changed or not: the frame asks for a new chat or Home and may have guessed.
  let retell = () => {};
  // The frame draws Home over this page only while the conversation shows nothing: it is told whenever that changes,
  // whatever put something there (a message, the talk card, an approval).
  $("chat").addEventListener("load", () => {
    const thread = $("chat").contentDocument?.querySelector(".thread");
    if (!thread) return;
    let was = null;
    const tell = () => { const some = thread.childElementCount > 0; document.documentElement.classList.toggle("chatting", some); if (phone) showPhone(); if (some === was) return; was = some; window.parent.postMessage({ hologramFrame: 1, type: some ? "begun" : "empty" }, location.origin); };
    new MutationObserver(tell).observe(thread, { childList: true });
    retell = () => { was = null; tell(); };
    tell();
  });
  // The frame's "over" height, kept for a reload of the chat (below, the frame's messages).
  let overTop = null;
  // On a phone the page draws its own floating header (agents.html #phone-head), so it knows how far it floats over the
  // chat and tells the chat that, in place of the frame's "over".
  let phone = false;
  const phoneOver = () => `${Math.max(0, Math.round($("phone-head").getBoundingClientRect().bottom - $("chat").getBoundingClientRect().top))}px`;
  function showPhone() {
    document.documentElement.classList.toggle("phone", phone);
    const inner = $("chat").contentDocument?.documentElement;
    inner?.classList.toggle("phone", phone);
    // The header's height is measured only while it is drawn; until then the chat keeps its own phone default (56px).
    const drawn = phone && getComputedStyle($("phone-head")).display !== "none";
    const top = drawn ? phoneOver() : phone ? null : overTop;
    if (top) inner?.style.setProperty("--chat-over-top", top); else inner?.style.removeProperty("--chat-over-top");
  }
  $("chat").addEventListener("load", showPhone);
  window.addEventListener("resize", () => { if (phone) showPhone(); });
  // The left button opens the frame's side drawer (chats and the menu), as in the owner's reference; its badge counts unread chats.
  $("ph-menu-open").addEventListener("click", () => window.parent.postMessage({ hologramFrame: 1, type: "menu" }, location.origin));
  $("ph-menu").addEventListener("click", () => find().open());
  $("chat").addEventListener("load", () => { showSubject(); $("chat").contentDocument?.documentElement?.classList.toggle("athome", atHome); });
  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== location.origin || event.data?.hologramFrame !== 1) return;
    // The frame's theme: this page and the chat it frames take its name; their style sheets have the colours.
    if (event.data.type === "theme" && /^(dark|light|immersive)$/.test(event.data.theme)) { document.documentElement.dataset.theme = event.data.theme; kept = event.data; paint(document.documentElement); const inner = $("chat").contentDocument?.documentElement; if (inner) { inner.dataset.theme = event.data.theme; paint(inner); } return; }
    // "Keys and models" in the frame: this page's own settings (keys, models, MCP servers, outside agents), which the
    // frame cannot reach by the Customize button, since the column that holds it is not shown when framed.
    if (event.data.type === "keys") { $("customize").click(); return; }
    // Q's mark pressed in the frame: the person's own press, so the panel presses its microphone button as they would.
    // How far the frame's own controls float over the top of this chat, in CSS pixels: the thread fades out under them
    // (agents-panel.css, phones). A number from 0 to 200 only.
    if (event.data.type === "over") {
      const top = Number(event.data.top);
      if (Number.isFinite(top) && top >= 0 && top <= 200) { overTop = `${Math.round(top)}px`; showPhone(); }
      return;
    }
    // The frame's size class: on a phone this page draws its floating header and the chat its phone look.
    if (event.data.type === "phone") { phone = event.data.on === true; showPhone(); return; }
    // How many chats are unread, from the rows this page posts: the back button's badge, drawn only above 0.
    if (event.data.type === "unread") {
      const n = Number(event.data.count), badge = $("ph-unread");
      const shown = Number.isInteger(n) && n > 0;
      badge.hidden = !shown; badge.textContent = shown ? (n > 99 ? "99+" : String(n)) : "";
      return;
    }
    if (event.data.type === "talk") { post({ type: "talk" }); return; }
    if (event.data.type === "home") {
      atHome = event.data.on === true;
      document.documentElement.classList.toggle("athome", atHome); // the phone's floating header is not drawn on Home
      // Going Home closes the voice's card, as Not now does; nothing else in the chat is touched.
      if (atHome) post({ type: "dismiss" });
      $("chat").contentDocument?.documentElement?.classList.toggle("athome", atHome); retell(); return;
    }
    if (event.data.type === "newAgent") { $("new-agent")?.click(); return; }
    // A tab of the frame whose view this page has (changes, files, the terminal): this page's own panel shows it
    // beside the chat, or instead of it; no kind, and the panel is put away. The frame's strip is the one tab strip.
    if (event.data.type === "panel") { const kind = event.data.kind; frameKind = ["changes", "file", "terminal", "session", "preview", "web"].includes(kind) ? kind : null; if (["changes", "file", "terminal", "session", "preview", "web"].includes(kind)) showKind(kind, event.data.wide === true); else hide(); return; }
    // The frame's address bar is the one address bar: what was typed there is gone to in the Browser tab.
    if (event.data.type === "nav" && typeof event.data.what === "string") { nav(event.data.what); return; }
    if (event.data.type === "go" && typeof event.data.text === "string") { frameKind = "web"; go(event.data.text.slice(0, 2000)); return; }
    // "Ask Q" in the frame: the matter is put in the chat's box, for the person to read and send. Text only, bounded.
    if (event.data.type === "ask" && typeof event.data.text === "string") {
      const box = $("chat").contentDocument?.querySelector(".composer textarea");
      if (box) { box.value = event.data.text.slice(0, 600); box.dispatchEvent(new Event("input", { bubbles: true })); box.focus(); }
      retell();
      return;
    }
    // The page in view beside the chat: named on a chip over the box, which puts the ask about it in the box when
    // pressed. The name is that page's own text: set as text, never as markup, and bounded.
    if (event.data.type === "subject" && typeof event.data.name === "string" && typeof event.data.text === "string") { subject = { name: event.data.name.slice(0, 120), text: event.data.text.slice(0, 600), beside: event.data.beside === true, hint: String(event.data.hint ?? "").slice(0, 60) }; showSubject(); return; }
    if (event.data.type !== "open") return;
    const id = String(event.data.id ?? "");
    if (id === "" || remembered().some((p) => p.id === id)) choose(id).catch(() => {});
  });
  // The frame's dark grounds, as it sent them: only six-digit colours are taken.
  let kept = null;
  function paint(rootEl) { for (const [k, v] of Object.entries(kept?.tones ?? {})) if (/^[a-z]{1,12}$/.test(k) && /^#[0-9a-f]{6}$/.test(String(v))) rootEl.style.setProperty(`--tone-${k}`, v); }
  $("chat").addEventListener("load", () => { const inner = $("chat").contentDocument?.documentElement; if (inner && document.documentElement.dataset.theme) { inner.dataset.theme = document.documentElement.dataset.theme; paint(inner); } });
  // This page's panel as the frame asks for it: what shows, shown or put away, gone to.
  const kindNow = () => (panel().isOpen() ? panel().inView()?.kind ?? null : null);
  const hide = () => { if (panel().isOpen()) panel().toggle(); };
  const showKind = (kind, wide) => { panel().openKind(kind, { quiet: true }); panel().widen(wide); };
  // The frame's back, forward and reload act on the tab in view here, as this panel's own buttons did.
  const nav = (what) => { if (["back", "forward", "reload"].includes(what)) panel().act(`panel ${what}`); };
  // What was typed in the one address bar (the frame's): an address is gone to, words show Hologram's page for them.
  const go = (typed) => { panel().openKind("web", { quiet: true }); const tab = panel().inView(); if (tab?.kind !== "web") return; const to = addressOf(typed, null); if (to) panel().navigate(tab, to); else panel().showWords(tab, typed); };
  // The frame's strip is the one tab strip: a view this page opens or closes by itself (a link in the chat, a tile) is
  // told to the frame, which makes it its tab. What the frame asked for is never told back.
  let frameKind = null;
  function tellPanel() {
    const now = kindNow();
    if (now === frameKind || now === "new") return;
    // A project's own view that this page opened by itself (a skill's run) with no project open is closed again, not told:
    // in the frame it would stand beside Home saying "No project". What the frame asked for is left as it asked.
    if (!state.open && ["changes", "file", "terminal"].includes(now)) { hide(); return; }
    frameKind = now;
    window.parent.postMessage({ hologramFrame: 1, type: "panel", kind: now }, location.origin);
  }
  // The chat's frame moves when the window is sized though the composer inside it does not: the pickers are placed again.
  let placed = null;
  window.addEventListener("resize", () => { if (placed) place(placed); });
  return {
    chat: "./agents-panel.html?framed",
    chats: tellFrame,
    // With no project open, a project's own view (its changes, files or terminal) has nothing to show: it is closed, and
    // the frame told (viewed), whoever opened it, so Home is never split beside "No project".
    chosen: () => { if (!state.open && ["changes", "file", "terminal"].includes(kindNow())) hide(); },
    placed: (m) => { placed = m; },
    // A first message begins a conversation before its project is made: the frame is told at once, so it takes Home away now.
    begun: () => { if (!state.open) window.parent.postMessage({ hologramFrame: 1, type: "begun" }, location.origin); },
    address: (url, words) => window.parent.postMessage({ hologramFrame: 1, type: "address", text: String(url ?? words ?? "").slice(0, 2000) }, location.origin),
    viewed: tellPanel,
    // While the settings are shown nothing of the frame's own is drawn over them.
    settings: (open) => window.parent.postMessage({ hologramFrame: 1, type: "keys", open }, location.origin),
  };
}
